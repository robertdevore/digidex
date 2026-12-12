use crate::*;
use fs2::FileExt;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    borrow::Cow,
    collections::{HashMap, HashSet, VecDeque},
    fs::{File, OpenOptions},
    path::{Path, PathBuf},
    time::Duration,
};

pub struct Store {
    pub(crate) conn: Connection,
    pub profile: PathBuf,
    _lock: File,
}
fn lock(profile: &Path) -> Result<File> {
    std::fs::create_dir_all(profile)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(profile, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(profile.join("maintenance.lock"))?)
}
impl Store {
    pub fn open(profile: impl AsRef<Path>) -> Result<Self> {
        let profile = profile.as_ref();
        let guard = lock(profile)?;
        FileExt::try_lock_shared(&guard).map_err(|_| Error::Busy)?;
        let path = profile.join("digidex.db");
        let conn = Connection::open(&path)?;
        conn.busy_timeout(Duration::from_secs(5))?;
        conn.set_db_config(rusqlite::config::DbConfig::SQLITE_DBCONFIG_DEFENSIVE, true)?;
        let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if version > 2 {
            return Err(Error::Invalid("Database requires a newer Digidex".into()));
        }
        if version < 2 {
            FileExt::unlock(&guard)?;
            FileExt::try_lock_exclusive(&guard).map_err(|_| Error::Busy)?;
            conn.execute_batch("BEGIN EXCLUSIVE;")?;
            let v: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
            if v == 0 {
                conn.execute_batch(include_str!("schema.sql"))?;
            }
            if v < 2 {
                conn.execute_batch(include_str!("migration-002.sql"))?;
            }
            conn.execute_batch("COMMIT;")?;
            FileExt::unlock(&guard)?;
            FileExt::try_lock_shared(&guard).map_err(|_| Error::Busy)?;
        }
        conn.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;",
        )?;
        Ok(Self {
            conn,
            profile: std::fs::canonicalize(profile)?,
            _lock: guard,
        })
    }
    pub fn get(&self, id: &str) -> Result<Record> {
        let s: Option<String> = self
            .conn
            .prepare_cached("SELECT data FROM records WHERE id=?")?
            .query_row([id], |r| r.get(0))
            .optional()?;
        Ok(serde_json::from_str(&s.ok_or(Error::NotFound)?)?)
    }
    pub fn edge(&self, id: &str) -> Result<Edge> {
        let s: Option<String> = self
            .conn
            .query_row("SELECT data FROM edges WHERE id=?", [id], |r| r.get(0))
            .optional()?;
        Ok(serde_json::from_str(&s.ok_or(Error::NotFound)?)?)
    }
    pub fn list(
        &self,
        kind: &str,
        workspace: &str,
        q: &str,
        limit: usize,
        offset: usize,
    ) -> Result<Vec<Record>> {
        let query = q
            .split_whitespace()
            .map(|s| format!("\"{}\"", s.replace('"', "\"\"")))
            .collect::<Vec<_>>()
            .join(" AND ");
        let sql = if query.is_empty() {
            "SELECT data FROM records WHERE (?1='' OR kind=?1) AND (?2='' OR workspace=?2) ORDER BY name,id LIMIT ?4 OFFSET ?5"
        } else {
            "SELECT data FROM records WHERE (?1='' OR kind=?1) AND (?2='' OR workspace=?2) AND rowid IN (SELECT rowid FROM records_fts WHERE records_fts MATCH ?3) ORDER BY name,id LIMIT ?4 OFFSET ?5"
        };
        let mut stmt = self.conn.prepare(sql)?;
        let rows = stmt.query_map(
            params![
                kind,
                workspace,
                query,
                limit.min(1000) as i64,
                i64::try_from(offset).unwrap_or(i64::MAX)
            ],
            |r| r.get::<_, String>(0),
        )?;
        rows.map(|s| Ok(serde_json::from_str(&s?)?)).collect()
    }
    pub fn edges(&self, id: &str, limit: usize) -> Result<Vec<Edge>> {
        let sql = if id.is_empty() {
            "SELECT data FROM edges WHERE ?1='' ORDER BY id LIMIT ?2"
        } else {
            "SELECT data FROM edges WHERE source=?1 OR target=?1 ORDER BY id LIMIT ?2"
        };
        let mut s = self.conn.prepare_cached(sql)?;
        let rows = s.query_map(params![id, limit.min(2000) as i64], |r| {
            r.get::<_, String>(0)
        })?;
        rows.map(|s| Ok(serde_json::from_str(&s?)?)).collect()
    }
    pub fn mutate(&mut self, m: Mutation, dry: bool, actor: &str) -> Result<Value> {
        let transaction = rusqlite::Transaction::new_unchecked(
            &self.conn,
            rusqlite::TransactionBehavior::Immediate,
        )?;
        let result = self.apply(m, actor);
        finish_write(transaction, result, dry)
    }
    pub(crate) fn apply(&self, m: Mutation, actor: &str) -> Result<Value> {
        if m.record.is_some() == m.edge.is_some() {
            return Err(Error::Invalid("Exactly one record or edge required".into()));
        }
        if let Some(mut r) = m.record {
            validate_record(&r)?;
            let old = if r.id.is_empty() {
                None
            } else {
                Some(self.get(&r.id)?)
            };
            if old.as_ref().map(|r| r.revision) != m.expected_revision {
                return Err(Error::Conflict);
            }
            if old
                .as_ref()
                .is_some_and(|o| o.kind != r.kind || o.workspace != r.workspace)
            {
                return Err(Error::Invalid("Kind and workspace are immutable".into()));
            }
            if r.id.is_empty() {
                r.id = uuid::Uuid::new_v4().to_string();
            }
            r.revision = next_revision(old.as_ref().map(|r| r.revision))?;
            r.created_at = old.as_ref().map_or_else(now, |r| r.created_at.clone());
            r.updated_at = now();
            let refs = self.record_references(&r)?;
            for &(id, key) in &refs {
                if key == "dependencies" && self.depends_on(id, &r.id)? {
                    return Err(Error::Invalid("Dependency cycle".into()));
                }
            }
            if old.as_ref().is_some_and(|r| r.status == "completed")
                && r.status != "completed"
                && self.has_completed_dependents(&r.id)?
            {
                return Err(Error::Invalid(
                    "Reopen completed dependent tasks first".into(),
                ));
            }
            let data = serde_json::to_string(&r)?;
            self.conn.execute("INSERT INTO records(id,kind,workspace,name,notes,revision,data) VALUES(?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(id) DO UPDATE SET name=excluded.name,notes=excluded.notes,revision=excluded.revision,data=excluded.data",params![r.id,r.kind,r.workspace,r.name,r.notes,r.revision,data])?;
            self.conn
                .execute("DELETE FROM record_refs WHERE owner=?", [&r.id])?;
            self.insert_record_references(&r.id, &refs)?;
            let old_status = old.as_ref().map(|r| r.status.clone());
            self.history(
                &r.id,
                "record",
                old.map(|r| serde_json::to_value(r).unwrap()),
                &serde_json::to_value(&r)?,
                actor,
            )?;
            if r.kind == "task"
                && r.status == "completed"
                && old_status.as_deref() != Some("completed")
            {
                if let Some(days) = r
                    .fields
                    .get("recurrence_days")
                    .and_then(Value::as_u64)
                    .filter(|d| *d > 0 && *d <= 3650)
                {
                    let mut next = r.clone();
                    next.id = String::new();
                    next.status = "active".into();
                    next.revision = 0;
                    next.fields.remove("completed_at");
                    next.fields.insert(
                        "due_date".into(),
                        json!((chrono::Utc::now().date_naive()
                            + chrono::Duration::days(days as i64))
                        .format("%Y-%m-%d")
                        .to_string()),
                    );
                    self.apply(
                        Mutation {
                            record: Some(next),
                            edge: None,
                            expected_revision: None,
                        },
                        actor,
                    )?;
                }
            }
            Ok(serde_json::to_value(r)?)
        } else {
            let mut e = m.edge.unwrap();
            validate_edge(&e)?;
            let source = self.get(&e.source)?;
            let target = self.get(&e.target)?;
            if source.workspace != target.workspace {
                return Err(Error::Invalid("Cross-workspace edge".into()));
            }
            if e.verified && e.evidence.is_empty() {
                return Err(Error::Invalid("Verified edges require evidence".into()));
            }
            for id in &e.evidence {
                let r = self.get(id)?;
                if r.kind != "evidence" || r.workspace != source.workspace {
                    return Err(Error::Invalid("Invalid edge evidence".into()));
                }
            }
            let old = if e.id.is_empty() {
                None
            } else {
                Some(self.edge(&e.id)?)
            };
            if old.as_ref().map(|e| e.revision) != m.expected_revision {
                return Err(Error::Conflict);
            }
            if e.id.is_empty() {
                e.id = uuid::Uuid::new_v4().to_string();
            }
            e.revision = next_revision(old.as_ref().map(|e| e.revision))?;
            if e.first_observed.is_empty() {
                e.first_observed = now();
            }
            self.conn.execute("INSERT INTO edges VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET source=excluded.source,target=excluded.target,revision=excluded.revision,data=excluded.data",params![e.id,e.source,e.target,e.revision,serde_json::to_string(&e)?])?;
            self.conn
                .execute("DELETE FROM edge_evidence WHERE edge=?", [&e.id])?;
            for id in &e.evidence {
                self.conn.execute(
                    "INSERT INTO edge_evidence VALUES(?,?) ON CONFLICT(edge,evidence) DO NOTHING",
                    params![e.id, id],
                )?;
            }
            self.history(
                &e.id,
                "edge",
                old.map(|e| serde_json::to_value(e).unwrap()),
                &serde_json::to_value(&e)?,
                actor,
            )?;
            Ok(serde_json::to_value(e)?)
        }
    }
    pub(crate) fn record_references<'a>(
        &self,
        record: &'a Record,
    ) -> Result<Vec<(&'a str, &'a str)>> {
        let mut references = Vec::new();
        for id in &record.sources {
            let evidence = self.get(id)?;
            if evidence.kind != "evidence" || evidence.workspace != record.workspace {
                return Err(Error::Invalid(
                    "Source must reference evidence in this workspace".into(),
                ));
            }
            references.push((id.as_str(), "evidence"));
        }
        for (key, value) in &record.fields {
            let ids: Vec<_> = match key.as_str() {
                "dependencies" | "contradictions" => value
                    .as_array()
                    .unwrap()
                    .iter()
                    .filter_map(Value::as_str)
                    .collect(),
                key if key.ends_with("_id") => value
                    .as_str()
                    .filter(|id| !id.is_empty())
                    .into_iter()
                    .collect(),
                _ => continue,
            };
            for id in ids {
                if id.is_empty() {
                    continue;
                }
                let target = self.get(id)?;
                validate_reference(record, key, &target)?;
                references.push((id, key.as_str()));
            }
        }
        Ok(references)
    }
    pub(crate) fn insert_record_references(
        &self,
        owner: &str,
        references: &[(&str, &str)],
    ) -> Result<()> {
        for &(target, relation) in references {
            self.conn.execute(
                "INSERT INTO record_refs VALUES(?,?,?) ON CONFLICT(owner,target,relation) DO NOTHING",
                params![owner, target, relation],
            )?;
        }
        Ok(())
    }
    fn has_completed_dependents(&self, id: &str) -> Result<bool> {
        let found = self
            .conn
            .query_row(
                "SELECT 1 FROM record_refs ref JOIN records owner ON owner.id=ref.owner
             WHERE ref.target=?1 AND ref.relation='dependencies' AND owner.kind='task'
               AND json_extract(owner.data,'$.status')='completed' LIMIT 1",
                [id],
                |_| Ok(()),
            )
            .optional()?;
        Ok(found.is_some())
    }
    fn depends_on(&self, start: &str, target: &str) -> Result<bool> {
        let mut s=self.conn.prepare("WITH RECURSIVE deps(id) AS (SELECT target FROM record_refs WHERE owner=?1 AND relation='dependencies' UNION SELECT r.target FROM record_refs r JOIN deps d ON r.owner=d.id WHERE r.relation='dependencies') SELECT 1 FROM deps WHERE id=?2 LIMIT 1")?;
        Ok(s.query_row(params![start, target], |_| Ok(()))
            .optional()?
            .is_some())
    }
    pub(crate) fn history(
        &self,
        id: &str,
        operation: &str,
        before: Option<Value>,
        after: &Value,
        actor: &str,
    ) -> Result<()> {
        self.conn.execute("INSERT INTO history(entity_id,operation,before_json,after_json,actor,timestamp) VALUES(?,?,?,?,?,?)",params![id,operation,before.map(|v|v.to_string()),after.to_string(),actor,now()])?;
        Ok(())
    }
    pub fn integrity(&self) -> Result<Value> {
        let result: String = self
            .conn
            .query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
        let fk: i64 =
            self.conn
                .query_row("SELECT count(*) FROM pragma_foreign_key_check", [], |r| {
                    r.get(0)
                })?;
        if result != "ok" || fk != 0 {
            return Err(Error::Invalid("Integrity check failed".into()));
        }
        Ok(json!({"integrity":"ok","foreign_key_errors":fk,"schema":2}))
    }
    pub fn backup(&self, path: &Path) -> Result<Value> {
        crate::recovery::write_backup(&self.conn, path)?;
        Ok(json!({"path":path,"integrity":"ok"}))
    }
    /// One SQLite statement gives CSV/Markdown exports a consistent, complete snapshot.
    pub fn export_records(&self, kind: &str) -> Result<Vec<Record>> {
        let mut records = Vec::new();
        self.visit_export_records(kind, |record| {
            records.push(record);
            Ok(())
        })?;
        Ok(records)
    }

    /// Visit one record at a time from the ordered export snapshot.
    pub fn visit_export_records(
        &self,
        kind: &str,
        mut visit: impl FnMut(Record) -> Result<()>,
    ) -> Result<()> {
        let mut statement = self
            .conn
            .prepare("SELECT data FROM records WHERE ?1='' OR kind=?1 ORDER BY name,id")?;
        let rows = statement.query_map([kind], |r| r.get::<_, String>(0))?;
        for row in rows {
            visit(serde_json::from_str(&row?)?)?;
        }
        Ok(())
    }
    pub fn graph(
        &self,
        start: &str,
        target: Option<&str>,
        depth: usize,
        verified: bool,
        exclude: &str,
    ) -> Result<Value> {
        self.graph_filtered(
            start,
            target,
            depth,
            verified,
            exclude,
            &GraphFilter::default(),
        )
    }
    pub fn graph_filtered(
        &self,
        start: &str,
        target: Option<&str>,
        depth: usize,
        verified: bool,
        exclude: &str,
        filter: &GraphFilter,
    ) -> Result<Value> {
        // A traversal spans multiple SQL statements. Pin them to one WAL snapshot.
        let transaction = self.conn.unchecked_transaction()?;
        let result = self.read_graph(start, target, depth, verified, exclude, filter);
        transaction.finish()?;
        result
    }

    fn read_graph(
        &self,
        start: &str,
        target: Option<&str>,
        depth: usize,
        verified: bool,
        exclude: &str,
        filter: &GraphFilter,
    ) -> Result<Value> {
        let first = self.get(start)?;
        if filter.min_confidence > 100 {
            return Err(Error::Invalid("Graph confidence exceeds 100".into()));
        }
        let has_reference_ids: bool = self.conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM edges WHERE id GLOB 'reference:*')",
            [],
            |row| row.get(0),
        )?;
        let mut records = HashMap::from([(start.to_owned(), first)]);
        let mut queue = VecDeque::from([(start.to_owned(), vec![start.to_owned()], 0)]);
        let mut nodes = vec![];
        let mut edges = vec![];
        let mut edge_ids = HashSet::new();
        let mut truncated = false;
        let mut found_path = None;
        while let Some((id, path, d)) = queue.pop_front() {
            if target == Some(id.as_str()) {
                // Return the same frontier so every already emitted edge still has both endpoints.
                nodes.push(id);
                nodes.extend(queue.drain(..).map(|(id, _, _)| id));
                found_path = Some(path);
                break;
            }
            let expandable = records[&id].status != "archived" && d < depth.min(6);
            nodes.push(id.clone());
            if !expandable {
                continue;
            }
            let mut neighborhood = self.edges(&id, 1001)?;
            if neighborhood.len() > 1000 {
                truncated = true;
                neighborhood.truncate(1000);
            }
            let mut stmt=self.conn.prepare_cached("SELECT owner,target,relation FROM record_refs WHERE owner=?1 OR target=?1 ORDER BY owner,target,relation LIMIT 1001")?;
            let references = stmt.query_map([&id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })?;
            for (index, pair) in references.enumerate() {
                if index == 1000 {
                    truncated = true;
                    break;
                }
                let (source, target, relation) = pair?;
                let owner = self.graph_record(&records, &source)?;
                let is_evidence = relation == "evidence";
                neighborhood.push(Edge {
                    id: self.reference_id(&source, &target, &relation, has_reference_ids)?,
                    source,
                    evidence: if is_evidence { vec![target.clone()] } else { vec![] },
                    target,
                    relationship: match relation.as_str() {
                        "dependencies" => "depends_on".into(),
                        "evidence" => "supported_by".into(),
                        _ => relation,
                    },
                    direction: "directed".into(),
                    status: "active".into(),
                    verified: is_evidence && owner.classification == "verified_fact",
                    confidence: owner.confidence,
                    revision: owner.revision,
                    notes: "Derived from an explicit dossier reference; not an inferred personal relationship".into(),
                    first_observed: String::new(),
                    last_confirmed: String::new(),
                    review_date: String::new(),
                });
            }
            for e in neighborhood {
                if ["archived", "inactive", "rejected"].contains(&e.status.as_str()) {
                    continue;
                }

                if verified && !e.verified {
                    continue;
                }
                if filter.directed && e.direction == "directed" && e.source != id {
                    continue;
                }
                if e.confidence < filter.min_confidence
                    || filter
                        .relationship
                        .as_ref()
                        .is_some_and(|r| !e.relationship.contains(r))
                {
                    continue;
                }

                let next = if e.source == id {
                    e.target.clone()
                } else {
                    e.source.clone()
                };
                if next == exclude {
                    continue;
                }
                let record = self.graph_record(&records, &next)?;
                if record.status == "archived"
                    || filter.kind.as_ref().is_some_and(|k| k != &record.kind)
                    || filter
                        .since
                        .as_ref()
                        .is_some_and(|date| record.updated_at < *date)
                {
                    continue;
                }
                if let Cow::Owned(record) = record {
                    if records.len() >= 500 {
                        truncated = true;
                        continue;
                    }
                    records.insert(next.clone(), record);
                    let mut next_path = path.clone();
                    next_path.push(next.clone());
                    queue.push_back((next, next_path, d + 1));
                }
                if edge_ids.insert(e.id.clone()) {
                    edges.push(e);
                }
            }
        }
        let nodes: Vec<_> = nodes.iter().map(|id| &records[id]).collect();
        Ok(
            json!({"nodes":nodes,"edges":edges,"path":found_path,"verified_only":verified,"truncated":truncated}),
        )
    }

    fn reference_id(
        &self,
        source: &str,
        target: &str,
        relation: &str,
        check_stored: bool,
    ) -> Result<String> {
        fn component(value: &str) -> Cow<'_, str> {
            if value.contains(['%', ':']) {
                Cow::Owned(value.replace('%', "%25").replace(':', "%3A"))
            } else {
                Cow::Borrowed(value)
            }
        }
        let mut id = format!(
            "reference:{}:{}:{}",
            component(source),
            component(target),
            component(relation)
        );
        if check_stored {
            let mut lookup = self.conn.prepare_cached("SELECT 1 FROM edges WHERE id=?")?;
            while lookup.exists([&id])? {
                id.push(':');
            }
        }
        Ok(id)
    }

    fn graph_record<'a>(
        &self,
        records: &'a HashMap<String, Record>,
        id: &str,
    ) -> Result<Cow<'a, Record>> {
        match records.get(id) {
            Some(record) => Ok(Cow::Borrowed(record)),
            None => Ok(Cow::Owned(self.get(id)?)),
        }
    }
}

pub fn verify_backup(backup: &Path) -> Result<Value> {
    let directory = crate::recovery::staging_directory("digidex-verify-", &std::env::temp_dir())?;
    let source = crate::recovery::stage_backup(backup, directory.path())?;
    let count = crate::recovery::validate_backup(&source)?;
    Ok(backup_preview(count))
}

pub fn restore(profile: &Path, backup: &Path, confirm: bool) -> Result<Value> {
    let guard = lock(profile)?;
    FileExt::try_lock_exclusive(&guard).map_err(|_| Error::Busy)?;
    let directory = crate::recovery::staging_directory(".restore-", profile)?;
    let source = crate::recovery::stage_backup(backup, directory.path())?;
    let count = crate::recovery::validate_backup(&source)?;
    if !confirm {
        return Ok(backup_preview(count));
    }
    // The backup API publishes the entire sanitized copy in one transaction.
    source.execute_batch("BEGIN; DELETE FROM settings WHERE key LIKE 'token:%'; INSERT INTO settings(key,value) VALUES('api_enabled','false') ON CONFLICT(key) DO UPDATE SET value='false'; COMMIT;")?;
    let dest = profile.join("digidex.db");
    let had_database = dest.try_exists()?;
    let mut conn = Connection::open(&dest)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.execute_batch("PRAGMA synchronous=FULL;")?;
    let recovery = if had_database {
        let path = profile.join(format!("pre-restore-{}.db", uuid::Uuid::new_v4()));
        crate::recovery::write_recovery_point(&conn, &path)?;
        Some(path)
    } else {
        None
    };
    crate::recovery::copy_database(&source, &mut conn, Duration::from_millis(10))?;
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)")?;
    File::open(dest)?.sync_all()?;
    Ok(
        json!({"restored":true,"records":count,"recovery_point":recovery,"api_credentials_reset":true}),
    )
}

fn backup_preview(count: i64) -> Value {
    json!({"preview":true,"records":count,"integrity":"ok","will_reset_api_credentials":true})
}

fn next_revision(previous: Option<i64>) -> Result<i64> {
    previous
        .unwrap_or(0)
        .checked_add(1)
        .ok_or_else(|| Error::Invalid("Revision exhausted; record cannot be updated".into()))
}

// The guard rolls back if commit fails. finish() also recognizes SQLite's
// automatic rollback, preserving the original statement error in that case.
pub(crate) fn finish_write<T>(
    transaction: rusqlite::Transaction<'_>,
    result: Result<T>,
    dry: bool,
) -> Result<T> {
    if result.is_ok() && !dry {
        transaction.commit()?;
    } else {
        transaction.finish()?;
    }
    result
}
