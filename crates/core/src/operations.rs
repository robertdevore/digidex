use crate::*;
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use std::collections::HashMap;

// Compare parsed calendar days; i32::MAX sorts after every valid day.
const RECORD_DEADLINE: &str = "nullif(min(
    coalesce(digidex_date(json_extract(data,'$.fields.due_date')),2147483647),
    coalesce(digidex_date(json_extract(data,'$.fields.follow_up')),2147483647),
    coalesce(digidex_date(json_extract(data,'$.fields.review_date')),2147483647),
    coalesce(digidex_date(json_extract(data,'$.fields.maintenance_review')),2147483647)
),2147483647)";
fn string<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or("")
}
fn number(v: &Value, k: &str, default: usize) -> usize {
    v.get(k)
        .and_then(Value::as_u64)
        .map(|v| usize::try_from(v).unwrap_or(usize::MAX))
        .unwrap_or(default)
}

// Imported IDs cannot already be referenced by existing rows. Check only
// dependencies between incoming records, visiting each dependency once.
fn validate_import_dependencies(mut counts: Vec<usize>, dependents: &[Vec<usize>]) -> Result<()> {
    let mut ready: Vec<_> = counts
        .iter()
        .enumerate()
        .filter_map(|(index, count)| (*count == 0).then_some(index))
        .collect();
    let mut visited = 0;
    while let Some(index) = ready.pop() {
        visited += 1;
        for &dependent in &dependents[index] {
            counts[dependent] -= 1;
            if counts[dependent] == 0 {
                ready.push(dependent);
            }
        }
    }
    if visited != counts.len() {
        return Err(Error::Invalid("Dependency cycle".into()));
    }
    Ok(())
}
// JSON clients may serialize 1.0 as 1. Compare integral floats exactly,
// without rounding distinct large integers through f64.
fn same_setting(a: &Value, b: &Value) -> bool {
    if a == b {
        return true;
    }
    match (a, b) {
        (Value::Array(a), Value::Array(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(a, b)| same_setting(a, b))
        }
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len()
                && a.iter()
                    .all(|(key, a)| b.get(key).is_some_and(|b| same_setting(a, b)))
        }
        (Value::Number(a), Value::Number(b)) => {
            let integer_float = |integer: &serde_json::Number, float: &serde_json::Number| {
                if !float.is_f64() {
                    return false;
                }
                let Some(integer) = integer
                    .as_i64()
                    .map(|v| v.to_string())
                    .or_else(|| integer.as_u64().map(|v| v.to_string()))
                else {
                    return false;
                };
                let f = float.as_f64().unwrap();
                f.fract() == 0.0 && (format!("{f:.0}") == integer || (f == 0.0 && integer == "0"))
            };
            integer_float(a, b) || integer_float(b, a)
        }
        _ => false,
    }
}
impl Store {
    pub fn execute(&mut self, req: Request, principal: &Principal) -> Result<Value> {
        let a = &req.args;
        let action = req.action.as_str();
        let reads = [
            "guide",
            "status",
            "doctor",
            "capabilities",
            "list",
            "show",
            "edges",
            "dossier_conversations",
            "graph",
            "history",
            "proposals",
            "proposal",
            "reviews",
            "settings_get",
            "duplicates",
            "rank",
            "dashboard",
        ];
        if !reads.contains(&action) {
            match principal.role {
                Role::Observer => return Err(Error::Forbidden),
                Role::Researcher if action != "propose" => return Err(Error::Forbidden),
                Role::Editor if action != "mutate" && action != "propose" => {
                    return Err(Error::Forbidden)
                }
                _ => {}
            }
        }
        match action {
   "dashboard"=>self.dashboard(string(a,"workspace")),
   "capabilities"=>Ok(json!({"version":1,"kinds":KINDS,"classifications":CLASSES,"roles":["observer","researcher","editor","administrator"],"actions":["guide","list","show","mutate","propose","approve","reject","revert","edges","dossier_conversations","graph","history","review","reviews","export","import","backup","doctor"],"trust_boundary":"CLI roles are advisory; same-user filesystem access is trusted"})),
   "guide"=>crate::guide::guide(a),
   "doctor"=>self.integrity(),
   "status"=>{let count:i64=self.conn.query_row("SELECT count(*) FROM records",[],|r|r.get(0))?;let edges:i64=self.conn.query_row("SELECT count(*) FROM edges",[],|r|r.get(0))?;Ok(json!({"records":count,"relationships":edges,"schema":2,"profile":self.profile}))},
   "list"=>Ok(serde_json::to_value(self.list(string(a,"kind"),string(a,"workspace"),string(a,"query"),number(a,"limit",100),number(a,"offset",0))?)?),
   "show"=>Ok(serde_json::to_value(self.get(string(a,"id"))?)?),
   "dossier_conversations"=>self.json_rows(
       "SELECT r.data FROM records r WHERE r.kind='conversation' AND r.id IN (SELECT owner FROM record_refs WHERE target=?1 AND relation IN ('person_id','target_person_id','organization_id','product_id','platform_id','integration_id')) ORDER BY nullif(json_extract(r.data,'$.fields.last_contact'),'') DESC,r.name,r.id",
       string(a,"id")),
   "edges"=>Ok(serde_json::to_value(self.edges(string(a,"id"),number(a,"limit",500))?)?),
   "graph"=>self.graph_filtered(string(a,"id"),a.get("target").and_then(Value::as_str),number(a,"depth",2),a.get("verified").and_then(Value::as_bool).unwrap_or(false),string(a,"exclude"),&serde_json::from_value(a.get("filter").cloned().unwrap_or(json!({})))?),
   "mutate"=>{let m:Mutation=serde_json::from_value(a.clone())?;if principal.role==Role::Editor {let r=m.record.as_ref().ok_or(Error::Forbidden)?;if !principal.records.contains(&r.id){return Err(Error::Forbidden);}let old=self.get(&r.id)?;if m.expected_revision!=Some(old.revision){return Err(Error::Conflict);}let old=serde_json::to_value(old)?;let new=serde_json::to_value(r)?;for(k,v)in new.as_object().unwrap(){if old.get(k)!=Some(v)&&!principal.fields.contains(k){return Err(Error::Forbidden);}}}self.mutate(m,req.dry_run,&format!("{:?}",principal.role))},
   "history"=>self.read_history(a),
   "propose"=>self.propose(serde_json::from_value(a.clone())?,req.dry_run),
   "proposals"=>{
       let sql = if a.get("summary")==Some(&Value::Bool(true)) {
           "SELECT json_object('id',id,'status',status,'created_at',created_at) FROM proposals WHERE ?1='' OR status=?1 ORDER BY created_at DESC LIMIT 500"
       } else {
           "SELECT json_object('id',id,'status',status,'mutation',json(mutation),'before',json(before_json),'created_at',created_at) FROM proposals WHERE ?1='' OR status=?1 ORDER BY created_at DESC LIMIT 500"
       };
       self.json_rows(sql,string(a,"status"))
   },
   "proposal"=>{let rows=self.json_rows("SELECT json_object('id',id,'status',status,'mutation',json(mutation),'before',json(before_json),'created_at',created_at) FROM proposals WHERE id=?",string(a,"id"))?;rows.as_array().and_then(|v|v.first()).cloned().ok_or(Error::NotFound)},
   "approve"|"reject"=>{if principal.role!=Role::Administrator{return Err(Error::Forbidden);}if a.get("confirm")!=Some(&Value::Bool(true))&&!req.dry_run{return Err(Error::Invalid("Explicit confirmation required".into()));}let transaction=rusqlite::Transaction::new_unchecked(&self.conn,rusqlite::TransactionBehavior::Immediate)?;let result=(||{let row:Option<(String,String)>=self.conn.query_row("SELECT mutation,status FROM proposals WHERE id=?",[string(a,"id")],|r|Ok((r.get(0)?,r.get(1)?))).optional()?;let(m,status)=row.ok_or(Error::NotFound)?;if status!="pending"{return Err(Error::Conflict);}let value=if action=="approve"{self.apply(serde_json::from_str(&m)?,"proposal-approval")?}else{json!({"rejected":true})};self.conn.execute("UPDATE proposals SET status=?,resolved_at=? WHERE id=?",params![if action=="approve"{"approved"}else{"rejected"},now(),string(a,"id")])?;Ok(value)})();crate::store::finish_write(transaction,result,req.dry_run)},
   "revert"=>{
       let row:(String,Option<String>,String)=self.conn.query_row("SELECT operation,before_json,after_json FROM history WHERE seq=?",[number(a,"seq",0) as i64],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))?;
       let created=row.1.is_none();let data=row.1.as_deref().unwrap_or(&row.2);
       let mut mutation=Mutation{record:None,edge:None,expected_revision:a.get("expected_revision").and_then(Value::as_i64)};
       match row.0.as_str(){"record"=>{let mut record:Record=serde_json::from_str(data)?;if created{record.status="archived".into();}mutation.record=Some(record);},"edge"=>{let mut edge:Edge=serde_json::from_str(data)?;if created{edge.status="archived".into();}mutation.edge=Some(edge);},_=>return Err(Error::Invalid("Unsupported history operation".into()))}
       self.mutate(mutation,req.dry_run,"revert")
   },
   "duplicates"=>self.json_rows("SELECT json_object('name',name,'kind',kind,'count',count(*),'ids',group_concat(id)) FROM records WHERE ?1='' OR workspace=?1 GROUP BY lower(trim(name)),kind,workspace HAVING count(*)>1",string(a,"workspace")),
   "rank"=>{let mut stmt=self.conn.prepare("SELECT data FROM records WHERE kind='opportunity' AND (?1='' OR workspace=?1)")?;let records:Result<Vec<Record>>=stmt.query_map([string(a,"workspace")],|r|r.get::<_,String>(0))?.map(|r|Ok(serde_json::from_str(&r?)?)).collect();let mut items:Vec<Value>=records?.iter().map(|r|json!({"record":r,"strategic":score(r,"strategic_scores"),"commercial":score(r,"commercial_scores")})).collect();items.sort_by(|a,b|b["strategic"]["value"].as_f64().unwrap_or(0.).total_cmp(&a["strategic"]["value"].as_f64().unwrap_or(0.)));Ok(json!(items))},
   "review"=>self.review(string(a,"period"),string(a,"workspace"),req.dry_run),
   "reviews"=>self.json_rows("SELECT data FROM reviews WHERE ?1='' OR period=?1 ORDER BY digidex_review_time(created_at) DESC,rowid DESC LIMIT 100",string(a,"period")),
   "ingest"=>self.ingest(a,req.dry_run),
   "export"=>self.export(),
   "import"=>self.import(a,req.dry_run),
   "backup"=>{if req.dry_run{return Ok(json!({"valid":true}));}let dir=self.profile.join("backups");std::fs::create_dir_all(&dir)?;self.backup(&dir.join(format!("{}.db",uuid::Uuid::new_v4())))},
   "settings_get"=>{if string(a,"key").starts_with("token:"){return Err(Error::Forbidden);}let text:Option<String>=self.conn.query_row("SELECT value FROM settings WHERE key=?",[string(a,"key")],|r|r.get(0)).optional()?;Ok(text.map(|s|serde_json::from_str(&s)).transpose()?.unwrap_or(Value::Null))},
   "settings_set"=>{let key=string(a,"key");if !["theme","saved_views","api_enabled","api_port","tray_enabled","backup_retention","backup_daily"].contains(&key){return Err(Error::Invalid("Unknown setting".into()));}let value=a.get("value").ok_or_else(||Error::Invalid("value required".into()))?;if ["api_enabled","tray_enabled","backup_daily"].contains(&key)&&!value.is_boolean(){return Err(Error::Invalid("Boolean setting required".into()));}if key=="backup_retention"&&!value.as_u64().is_some_and(|n|(1..=365).contains(&n)){return Err(Error::Invalid("Retention requires 1–365".into()));}if key=="api_port"&&!value.as_u64().is_some_and(|n|(1..=65535).contains(&n)){return Err(Error::Invalid("API port requires 1–65535".into()));}if key=="theme"&&!value.as_str().is_some_and(|v|["system","light","dark"].contains(&v)){return Err(Error::Invalid("Unknown theme".into()));}let transaction=rusqlite::Transaction::new_unchecked(&self.conn,rusqlite::TransactionBehavior::Immediate)?;let result=(||{if let Some(expected)=a.get("expected_value"){let current:Option<String>=self.conn.query_row("SELECT value FROM settings WHERE key=?",[key],|r|r.get(0)).optional()?;let current:Value=current.map(|v|serde_json::from_str(&v)).transpose()?.unwrap_or(Value::Null);if !same_setting(&current,expected){return Err(Error::Conflict);}}self.conn.execute("INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![key,value.to_string()])?;Ok(value.clone())})();crate::store::finish_write(transaction,result,req.dry_run)},
   _=>Err(Error::Invalid(format!("Unknown action {action}")))
  }
    }
    fn propose(&mut self, mutation: Mutation, dry: bool) -> Result<Value> {
        let transaction = rusqlite::Transaction::new_unchecked(
            &self.conn,
            rusqlite::TransactionBehavior::Immediate,
        )?;
        let result = (|| {
            // Roll back validation writes while keeping the outer write lock. The
            // before snapshot and proposal are based on the same validated state.
            self.conn.execute_batch("SAVEPOINT proposal_validation")?;
            self.apply(mutation.clone(), "proposal-validation")?;
            self.conn
                .execute_batch("ROLLBACK TO proposal_validation; RELEASE proposal_validation")?;
            let before = if let Some(record) = &mutation.record {
                if record.id.is_empty() {
                    None
                } else {
                    Some(serde_json::to_value(self.get(&record.id)?)?)
                }
            } else if let Some(edge) = &mutation.edge {
                if edge.id.is_empty() {
                    None
                } else {
                    Some(serde_json::to_value(self.edge(&edge.id)?)?)
                }
            } else {
                None
            };
            if before.as_ref().and_then(|value| value["revision"].as_i64())
                != mutation.expected_revision
            {
                return Err(Error::Conflict);
            }
            if dry {
                return Ok(json!({"valid":true,"before":before,"after":mutation}));
            }
            let id = uuid::Uuid::new_v4().to_string();
            self.conn.execute(
                "INSERT INTO proposals VALUES(?,'pending',?,?,?,NULL)",
                params![
                    id,
                    serde_json::to_string(&mutation)?,
                    before.map(|value| value.to_string()),
                    now()
                ],
            )?;
            Ok(json!({"id":id,"status":"pending","mutation":mutation}))
        })();
        crate::store::finish_write(transaction, result, dry)
    }
    fn read_history(&self, args: &Value) -> Result<Value> {
        let id = string(args, "id");
        let operation = string(args, "operation");
        if !matches!(operation, "" | "record" | "edge") {
            return Err(Error::Invalid(
                "History operation must be record or edge".into(),
            ));
        }
        const FULL: &str = "json_object('seq',seq,'operation',operation,'before',json(before_json),
             'after',json(after_json),'actor',actor,'timestamp',timestamp)";
        const SUMMARY: &str = "json_object('seq',seq,'operation',operation,
             'after',json_object('revision',json_extract(after_json,'$.revision')),
             'actor',actor,'timestamp',timestamp)";
        if let Some(seq) = args.get("seq") {
            let seq = seq.as_i64().filter(|value| *value > 0).ok_or_else(|| {
                Error::Invalid("History sequence must be a positive integer".into())
            })?;
            let sql = format!(
                "SELECT {FULL} FROM history
                WHERE seq=?3 AND entity_id=?1 AND (?2='' OR operation=?2)"
            );
            let event: String = self
                .conn
                .prepare_cached(&sql)?
                .query_row(params![id, operation, seq], |row| row.get(0))
                .optional()?
                .ok_or(Error::NotFound)?;
            return Ok(Value::Array(vec![serde_json::from_str(&event)?]));
        }
        let projection = if args["summary"] == true {
            SUMMARY
        } else {
            FULL
        };
        let sql = format!(
            "SELECT {projection} FROM history
            WHERE entity_id=?1 AND (?2='' OR operation=?2) ORDER BY seq DESC LIMIT 200"
        );
        let mut statement = self.conn.prepare_cached(&sql)?;
        let rows = statement.query_map(params![id, operation], |row| row.get::<_, String>(0))?;
        let events: Result<Vec<Value>> = rows.map(|row| Ok(serde_json::from_str(&row?)?)).collect();
        Ok(Value::Array(events?))
    }

    fn json_rows(&self, sql: &str, arg: &str) -> Result<Value> {
        let mut stmt = self.conn.prepare(sql)?;
        let rows = stmt.query_map([arg], |r| r.get::<_, String>(0))?;
        let out: Result<Vec<Value>> = rows.map(|s| Ok(serde_json::from_str(&s?)?)).collect();
        Ok(json!(out?))
    }
    pub fn export(&self) -> Result<Value> {
        self.conn.execute_batch("SAVEPOINT export_snapshot")?;
        let result = self.export_snapshot();
        self.conn.execute_batch("RELEASE export_snapshot")?;
        result
    }
    fn export_snapshot(&self) -> Result<Value> {
        let mut out = serde_json::Map::new();
        out.insert("format".into(), json!("digidex-v1"));
        for table in ["records", "edges", "history", "proposals", "reviews"] {
            let sql=match table{"records"|"edges"|"reviews"=>format!("SELECT data FROM {table}"),"history"=>"SELECT json_object('seq',seq,'entity_id',entity_id,'operation',operation,'before_json',before_json,'after_json',after_json,'actor',actor,'timestamp',timestamp) FROM history".into(),_=>"SELECT json_object('id',id,'status',status,'mutation',mutation,'before_json',before_json,'created_at',created_at,'resolved_at',resolved_at) FROM proposals".into()};
            out.insert(table.into(), Value::Array(self.export_rows(&sql)?));
        }
        Ok(Value::Object(out))
    }

    fn export_rows(&self, sql: &str) -> Result<Vec<Value>> {
        let mut statement = self.conn.prepare(sql)?;
        let rows = statement.query_map([], |row| row.get::<_, String>(0))?;
        rows.map(|row| Ok(serde_json::from_str(&row?)?)).collect()
    }

    /// Return the same stored edges as a portable export without reading other tables.
    pub fn export_edges(&self) -> Result<Vec<Value>> {
        self.export_rows("SELECT data FROM edges")
    }

    fn import(&mut self, a: &Value, dry: bool) -> Result<Value> {
        if a.get("format").is_some_and(|format| format != "digidex-v1") {
            return Err(Error::Invalid("Unsupported portable export format".into()));
        }
        for key in ["history", "proposals", "reviews"] {
            if a.get(key).is_some_and(|value| !value.is_array()) {
                return Err(Error::Invalid(format!("{key} must be an array")));
            }
        }
        let records: Vec<Record> = serde_json::from_value(
            a.get("records")
                .cloned()
                .ok_or_else(|| Error::Invalid("records array required".into()))?,
        )?;
        let edges: Vec<Edge> =
            serde_json::from_value(a.get("edges").cloned().unwrap_or(json!([])))?;
        if records.len() > 500_000 || edges.len() > 200_000 {
            return Err(Error::Invalid("Import too large".into()));
        }
        let imported_records: HashMap<_, _> = records
            .iter()
            .enumerate()
            .map(|(index, record)| (record.id.as_str(), index))
            .collect();
        let imported_edges: std::collections::HashSet<_> =
            edges.iter().map(|e| e.id.as_str()).collect();
        let transaction = rusqlite::Transaction::new_unchecked(
            &self.conn,
            rusqlite::TransactionBehavior::Immediate,
        )?;
        self.conn.execute_batch("PRAGMA defer_foreign_keys=ON;")?;
        let result = (|| {
            for r in &records {
                validate_record(r)?;
                if r.id.is_empty() || r.revision < 1 {
                    return Err(Error::Invalid("Portable imports require stable IDs/revisions; use proposals for new material".into()));
                }
                self.conn.execute(
                    "INSERT INTO records VALUES(?,?,?,?,?,?,?)",
                    params![
                        r.id,
                        r.kind,
                        r.workspace,
                        r.name,
                        r.notes,
                        r.revision,
                        serde_json::to_string(r)?
                    ],
                )?;
            }
            let mut dependency_counts = vec![0; records.len()];
            let mut dependents = vec![Vec::new(); records.len()];
            for (index, r) in records.iter().enumerate() {
                let references = self.record_references(r)?;
                for &(target, relation) in &references {
                    if relation == "dependencies" {
                        if let Some(&target_index) = imported_records.get(target) {
                            dependency_counts[index] += 1;
                            dependents[target_index].push(index);
                        }
                    }
                }
                self.insert_record_references(&r.id, &references)?;
            }
            validate_import_dependencies(dependency_counts, &dependents)?;
            for e in &edges {
                validate_edge(e)?;
                if e.id.is_empty() || e.revision < 1 {
                    return Err(Error::Invalid(
                        "Invalid imported edge identity/revision".into(),
                    ));
                }
                let s = self.get(&e.source)?;
                if s.workspace != self.get(&e.target)?.workspace {
                    return Err(Error::Invalid("Cross-workspace edge".into()));
                }
                self.conn.execute(
                    "INSERT INTO edges VALUES(?,?,?,?,?)",
                    params![
                        e.id,
                        e.source,
                        e.target,
                        e.revision,
                        serde_json::to_string(e)?
                    ],
                )?;
                for id in &e.evidence {
                    let ev = self.get(id)?;
                    if ev.kind != "evidence" || ev.workspace != s.workspace {
                        return Err(Error::Invalid("Invalid evidence".into()));
                    }
                    self.conn
                        .execute("INSERT INTO edge_evidence VALUES(?,?) ON CONFLICT(edge,evidence) DO NOTHING", params![e.id, id])?;
                }
            }
            if let Some(items) = a.get("history").and_then(Value::as_array) {
                for h in items {
                    let operation = string(h, "operation");
                    let entity_id = string(h, "entity_id");
                    let belongs_to_import = match operation {
                        "record" => imported_records.contains_key(entity_id),
                        "edge" => imported_edges.contains(entity_id),
                        _ => false,
                    };
                    if !belongs_to_import {
                        return Err(Error::Invalid(
                            "History must belong to an imported record or edge".into(),
                        ));
                    }
                    for snapshot in [h.get("before_json"), h.get("after_json")] {
                        if let Some(value) = snapshot.filter(|v| !v.is_null()) {
                            let text = value.as_str().ok_or_else(|| {
                                Error::Invalid("History snapshots must be JSON strings".into())
                            })?;
                            validate_snapshot(operation, entity_id, text)?;
                        }
                    }
                    if !h.get("after_json").is_some_and(Value::is_string) {
                        return Err(Error::Invalid("History requires an after snapshot".into()));
                    }
                    match operation {
                        "record" => {
                            self.get(entity_id)?;
                        }
                        "edge" => {
                            self.edge(entity_id)?;
                        }
                        _ => return Err(Error::Invalid("Invalid history operation".into())),
                    }
                    self.conn.execute("INSERT INTO history(entity_id,operation,before_json,after_json,actor,timestamp) VALUES(?,?,?,?,?,?)",params![string(h,"entity_id"),string(h,"operation"),h.get("before_json").and_then(Value::as_str),string(h,"after_json"),string(h,"actor"),string(h,"timestamp")])?;
                }
            }
            // An import without historical snapshots still needs an honest origin
            // event. Preserve supplied history; never invent earlier revisions.
            for item in records
                .iter()
                .map(|r| serde_json::to_value(r).map(|v| (r.id.as_str(), "record", v)))
                .chain(
                    edges
                        .iter()
                        .map(|e| serde_json::to_value(e).map(|v| (e.id.as_str(), "edge", v))),
                )
            {
                let (id, operation, snapshot) = item?;
                let present: bool = self.conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM history WHERE entity_id=? AND operation=?)",
                    params![id, operation],
                    |r| r.get(0),
                )?;
                if !present {
                    self.history(id, operation, None, &snapshot, "portable-import")?;
                }
            }
            if let Some(items) = a.get("proposals").and_then(Value::as_array) {
                for p in items {
                    let mutation: Mutation = serde_json::from_str(string(p, "mutation"))?;
                    if mutation.record.is_some() == mutation.edge.is_some() {
                        return Err(Error::Invalid("Exactly one record or edge required".into()));
                    }
                    if let Some(r) = &mutation.record {
                        validate_record(r)?;
                    }
                    if let Some(e) = &mutation.edge {
                        validate_edge(e)?;
                    }
                    if let Some(before) = p.get("before_json").filter(|v| !v.is_null()) {
                        let text = before.as_str().ok_or_else(|| {
                            Error::Invalid("Proposal before snapshot must be JSON text".into())
                        })?;
                        let (operation, id) = if let Some(r) = &mutation.record {
                            ("record", r.id.as_str())
                        } else {
                            ("edge", mutation.edge.as_ref().unwrap().id.as_str())
                        };
                        validate_snapshot(operation, id, text)?;
                    }
                    if !["pending", "approved", "rejected"].contains(&string(p, "status")) {
                        return Err(Error::Invalid("Invalid proposal status".into()));
                    }
                    self.conn.execute(
                        "INSERT INTO proposals VALUES(?,?,?,?,?,?)",
                        params![
                            string(p, "id"),
                            string(p, "status"),
                            string(p, "mutation"),
                            p["before_json"].as_str(),
                            string(p, "created_at"),
                            p["resolved_at"].as_str()
                        ],
                    )?;
                }
            }
            if let Some(items) = a.get("reviews").and_then(Value::as_array) {
                for r in items {
                    self.conn.execute(
                        "INSERT INTO reviews VALUES(?,?,?,?)",
                        params![
                            string(r, "id"),
                            string(r, "created_at"),
                            string(r, "period"),
                            r.to_string()
                        ],
                    )?;
                }
            }
            Ok(json!({"records":records.len(),"edges":edges.len(),"dry_run":dry}))
        })();
        crate::store::finish_write(transaction, result, dry)
    }

    fn dashboard(&self, workspace: &str) -> Result<Value> {
        let transaction = self.conn.unchecked_transaction()?;
        let today = time::UtcDateTime::now().date().to_julian_day();
        let mut counts = serde_json::Map::new();
        let mut statement = self
            .conn
            .prepare("SELECT kind,count(*) FROM records WHERE workspace=? GROUP BY kind")?;
        let rows = statement.query_map([workspace], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })?;
        for row in rows {
            let (kind, count) = row?;
            counts.insert(kind, json!(count));
        }
        let sql = format!(
            "SELECT data FROM (
                SELECT data,kind,name,id,json_extract(data,'$.status') AS status,
                       {RECORD_DEADLINE} AS deadline
                FROM records WHERE workspace=?1
             ) WHERE status NOT IN ('completed','archived')
                 AND (status='blocked' OR kind='risk' OR deadline<=?2)
             ORDER BY deadline IS NULL,deadline,name,id LIMIT 200"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let rows = statement.query_map(params![workspace, today], |row| row.get::<_, String>(0))?;
        let attention: Result<Vec<Value>> =
            rows.map(|row| Ok(serde_json::from_str(&row?)?)).collect();
        transaction.finish()?;
        Ok(json!({"counts":counts,"attention":attention?,"limit":200}))
    }

    fn review(&self, period: &str, workspace: &str, dry: bool) -> Result<Value> {
        if !["daily", "weekly"].contains(&period) {
            return Err(Error::Invalid(
                "Review period must be daily or weekly".into(),
            ));
        }
        let behavior = if dry {
            rusqlite::TransactionBehavior::Deferred
        } else {
            rusqlite::TransactionBehavior::Immediate
        };
        let transaction = rusqlite::Transaction::new_unchecked(&self.conn, behavior)?;
        let result = (|| {
            let timestamp = time::UtcDateTime::now();
            let created_at = calendar::format_utc(timestamp);
            let today = timestamp.date().to_julian_day();
            let sql = format!(
                "SELECT id,name,kind,revision,status,deadline,next_action FROM (
                     SELECT id,name,kind,revision,
                            coalesce(json_extract(data,'$.status'),'active') AS status,
                            data -> '$.fields.next_action' AS next_action,
                            {RECORD_DEADLINE} AS deadline
                     FROM records WHERE (?1='' OR workspace=?1)
                 ) WHERE kind IN ('task','opportunity','risk','signal','move','integration')
                     OR deadline<=?2
                 ORDER BY name,id"
            );
            let mut statement = self.conn.prepare(&sql)?;
            let rows = statement.query_map(params![workspace, today], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, Option<i32>>(5)?,
                    row.get::<_, Option<String>>(6)?,
                ))
            })?;
            let previous: Option<String> = if period == "daily" {
                self.conn
                    .query_row(
                        "SELECT data -> '$.observed_revisions'
                     FROM reviews WHERE period='daily' AND json_extract(data,'$.workspace')=?
                     ORDER BY digidex_review_time(created_at) DESC,rowid DESC LIMIT 1",
                        [workspace],
                        |row| row.get::<_, Option<String>>(0),
                    )
                    .optional()?
                    .flatten()
            } else {
                None
            };
            let previous: Value = previous
                .map(|text| serde_json::from_str(&text))
                .transpose()?
                .unwrap_or(Value::Null);
            let mut observed_revisions = std::collections::BTreeMap::new();
            let mut items = Vec::new();
            for row in rows {
                let (id, name, kind, revision, status, deadline, next_action) = row?;
                let due = deadline.is_some_and(|date| date <= today);
                let closed = matches!(status.as_str(), "completed" | "archived");
                let urgent = !closed && (due || status == "blocked");
                let unchanged = previous[&id] == revision;
                if period == "weekly" || urgent || !unchanged {
                    let reason = if due && urgent {
                        "Due or requires revalidation"
                    } else if status == "blocked" {
                        "Blocked"
                    } else if closed {
                        "Closed strategic record"
                    } else {
                        "Active strategic record"
                    };
                    let next_action: Option<Value> = next_action
                        .as_deref()
                        .map(serde_json::from_str)
                        .transpose()?;
                    let date = deadline
                        .and_then(|day| time::Date::from_julian_day(day).ok())
                        .map(|date| date.to_string());
                    items.push(json!({
                        "id":id,"name":name,"kind":kind,"status":status,
                        "due":date,"reason":reason,"next_action":next_action,
                        "revision":revision
                    }));
                }
                observed_revisions.insert(id, revision);
            }
            let id = uuid::Uuid::new_v4().to_string();
            let review = json!({"id":id,"created_at":created_at,"period":period,"workspace":workspace,"items":items,"observed_revisions":observed_revisions,"bounded":false});
            if !dry {
                self.conn.execute(
                    "INSERT INTO reviews VALUES(?,?,?,?)",
                    params![id, created_at, period, review.to_string()],
                )?;
            }
            Ok(review)
        })();
        crate::store::finish_write(transaction, result, dry)
    }
}

fn validate_snapshot(operation: &str, id: &str, text: &str) -> Result<()> {
    let (snapshot_id, revision) = match operation {
        "record" => {
            let r: Record = serde_json::from_str(text)?;
            validate_record(&r)?;
            (r.id, r.revision)
        }
        "edge" => {
            let e: Edge = serde_json::from_str(text)?;
            validate_edge(&e)?;
            (e.id, e.revision)
        }
        _ => return Err(Error::Invalid("Invalid history operation".into())),
    };
    if id.is_empty() || snapshot_id != id || revision < 1 {
        return Err(Error::Invalid("Invalid history identity/revision".into()));
    }
    Ok(())
}
