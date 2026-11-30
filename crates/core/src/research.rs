use crate::*;
use rusqlite::params;
use serde_json::{json, Value};
impl Store {
    pub fn ingest(&mut self, args: &Value, dry: bool) -> Result<Value> {
        let text = args["text"]
            .as_str()
            .ok_or_else(|| Error::Invalid("text required".into()))?;
        if text.len() > 8_000_000 {
            return Err(Error::Invalid("Research exceeds 8 MB".into()));
        }
        let kind = args["kind"].as_str().unwrap_or("source");
        let workspace = args["workspace"].as_str().unwrap_or("default");
        let mut candidates = vec![];
        if args["format"] == "csv" {
            let mut reader = csv::ReaderBuilder::new().from_reader(text.as_bytes());
            let headers = reader
                .headers()
                .map_err(|e| Error::Invalid(e.to_string()))?
                .clone();
            let mapping = args["mapping"].as_object();
            for row in reader.records() {
                let row = row.map_err(|e| Error::Invalid(e.to_string()))?;
                let mut record = json!({"kind":kind,"workspace":workspace,"name":"","classification":"reported_claim","notes":"","fields":{}});
                for (i, header) in headers.iter().enumerate() {
                    let dest = mapping
                        .and_then(|m| m.get(header))
                        .and_then(Value::as_str)
                        .unwrap_or(header);
                    let value = row.get(i).unwrap_or("");
                    if value.is_empty() {
                        continue;
                    }
                    match dest {
                        "name" | "notes" | "kind" => record[dest] = json!(value),
                        "ignore" => {}
                        _ => {
                            record["fields"][dest] = json!(value);
                        }
                    }
                }
                let r: Record = serde_json::from_value(record)?;
                candidates.push(r);
                if candidates.len() > 5000 {
                    return Err(Error::Invalid(
                        "CSV limited to 5000 candidates per batch".into(),
                    ));
                }
            }
        } else {
            candidates.push(serde_json::from_value(json!({"kind":"source","workspace":workspace,"name":args["name"].as_str().unwrap_or("Research capture"),"classification":"reported_claim","status":"captured","notes":text,"fields":{"source_document":args["name"].as_str().unwrap_or("User capture")}}))?);
        }
        let behavior = if dry {
            rusqlite::TransactionBehavior::Deferred
        } else {
            rusqlite::TransactionBehavior::Immediate
        };
        let transaction = rusqlite::Transaction::new_unchecked(&self.conn, behavior)?;
        let result = (|| {
            let mut duplicates = vec![];
            let mut lookup = self.conn.prepare(
                "SELECT id FROM records WHERE lower(trim(name))=lower(trim(?)) AND kind=? AND workspace=? ORDER BY id",
            )?;
            for record in &candidates {
                validate_record(record)?;
                // Imported research creates new records, so only existing targets can be referenced.
                self.record_references(record)?;
                let ids: Vec<String> = lookup
                    .query_map(params![record.name, record.kind, record.workspace], |row| {
                        row.get(0)
                    })?
                    .collect::<std::result::Result<_, _>>()?;
                if !ids.is_empty() {
                    duplicates.push(json!({"name":record.name,"existing_ids":ids}));
                }
            }
            if dry {
                return Ok(
                    json!({"candidates":candidates,"duplicates":duplicates,"untrusted":true,"dry_run":true}),
                );
            }
            let mut ids = vec![];
            for record in &candidates {
                let id = uuid::Uuid::new_v4().to_string();
                let mutation = Mutation {
                    record: Some(record.clone()),
                    edge: None,
                    expected_revision: None,
                };
                self.conn.execute(
                    "INSERT INTO proposals VALUES(?,'pending',?,NULL,?,NULL)",
                    params![id, serde_json::to_string(&mutation)?, now()],
                )?;
                ids.push(id);
            }
            Ok(json!({"proposal_ids":ids,"duplicates":duplicates,"untrusted":true}))
        })();
        crate::store::finish_write(transaction, result, dry)
    }
    pub fn scheduled_backup(&mut self) -> Result<Value> {
        let setting = |s: &mut Self, key: &str| {
            s.execute(
                Request {
                    action: "settings_get".into(),
                    args: json!({"key":key}),
                    dry_run: false,
                },
                &Principal::admin(),
            )
        };
        if setting(self, "backup_daily")? == false {
            return Ok(json!({"disabled":true}));
        }
        let retention = setting(self, "backup_retention")?
            .as_u64()
            .unwrap_or(7)
            .clamp(1, 365) as usize;
        let dir = self.profile.join("backups");
        std::fs::create_dir_all(&dir)?;
        // Serialize publication and retention across desktop processes. Crash releases the lock.
        let guard = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.profile.join("scheduled-backup.lock"))?;
        fs2::FileExt::lock_exclusive(&guard)?;
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        let path = dir.join(format!("automatic-{today}.db"));
        let already_backed_up = match std::fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.is_file() => true,
            Ok(_) => {
                return Err(Error::Invalid(
                    "Scheduled backup path is not a regular file".into(),
                ))
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => false,
            Err(error) => return Err(error.into()),
        };
        let pending = dir.join(format!("automatic-{today}.pending"));
        match std::fs::remove_file(&pending) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        if !already_backed_up {
            self.backup(&pending)?;
            std::fs::rename(&pending, &path)?;
        }

        // Retry retention even when publication already succeeded on a previous run.
        let mut previous = Vec::new();
        for entry in std::fs::read_dir(&dir)? {
            let entry = entry?;
            let name = entry.file_name();
            let date = name
                .to_str()
                .and_then(|name| name.strip_prefix("automatic-"))
                .and_then(|name| name.strip_suffix(".db"))
                .filter(|date| *date != today)
                .and_then(|text| {
                    chrono::NaiveDate::parse_from_str(text, "%Y-%m-%d")
                        .ok()
                        .filter(|date| date.format("%Y-%m-%d").to_string() == text)
                });
            if let Some(date) = date {
                if entry.file_type()?.is_file() {
                    previous.push((date, entry.path()));
                }
            }
        }
        previous.sort_unstable();
        let remove = previous.len().saturating_sub(retention - 1);
        for (_, path) in previous.into_iter().take(remove) {
            std::fs::remove_file(path)?;
        }
        if already_backed_up {
            Ok(json!({"already_backed_up":today}))
        } else {
            Ok(json!({"path":path,"retention":retention}))
        }
    }
}
