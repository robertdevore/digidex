use crate::{Error, Result};
use rusqlite::Connection;
use std::{path::Path, time::Duration};

pub(crate) fn staging_directory(prefix: &str, parent: &Path) -> Result<tempfile::TempDir> {
    let mut builder = tempfile::Builder::new();
    builder.prefix(prefix);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(std::fs::Permissions::from_mode(0o700));
    }
    Ok(builder.tempdir_in(parent)?)
}

/// SQLite integrity alone does not identify an application database. Compare
/// persisted schema definitions against the supported, shipped migrations before
/// running any mutation against an untrusted backup (including credential reset).
pub(crate) fn validate_backup_schema(source: &Connection) -> Result<()> {
    let version: i64 = source.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if !(1..=2).contains(&version) {
        return Err(Error::Invalid("Unsupported backup schema version".into()));
    }
    let reference = Connection::open_in_memory()?;
    reference.execute_batch(include_str!("schema.sql"))?;
    if version == 2 {
        reference.execute_batch(include_str!("migration-002.sql"))?;
    }
    if schema(source)? != schema(&reference)? {
        return Err(Error::Invalid(
            "Backup schema differs from the supported Digidex schema; restore refused".into(),
        ));
    }
    Ok(())
}

type SchemaObject = (String, String, String, Option<String>);
fn schema(connection: &Connection) -> Result<Vec<SchemaObject>> {
    // Internal autoindexes/statistics are SQLite-owned; all application objects,
    // including FTS shadow tables and triggers, must match exactly.
    let mut statement = connection.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE substr(name,1,7) != 'sqlite_' ORDER BY type,name")?;
    let rows = statement.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
    })?;
    Ok(rows.collect::<std::result::Result<_, _>>()?)
}

pub(crate) fn copy_database(
    source: &Connection,
    destination: &mut Connection,
    pause: Duration,
) -> Result<()> {
    let backup = rusqlite::backup::Backup::new(source, destination)?;
    backup.run_to_completion(128, pause, None)?;
    Ok(())
}

pub(crate) fn stage_backup(path: &Path, directory: &Path) -> Result<Connection> {
    let input = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let mut staged = Connection::open(directory.join("snapshot.db"))?;
    staged.set_db_config(rusqlite::config::DbConfig::SQLITE_DBCONFIG_DEFENSIVE, true)?;
    copy_database(&input, &mut staged, Duration::from_millis(1))?;
    Ok(staged)
}

pub(crate) fn validate_backup(source: &Connection) -> Result<i64> {
    validate_backup_schema(source)?;
    check_integrity(source)?;
    Ok(source.query_row("SELECT count(*) FROM records", [], |row| row.get(0))?)
}

fn check_integrity(source: &Connection) -> Result<()> {
    let check: String = source.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    let foreign_keys: i64 =
        source.query_row("SELECT count(*) FROM pragma_foreign_key_check", [], |row| {
            row.get(0)
        })?;
    if check != "ok" || foreign_keys != 0 {
        return Err(Error::Invalid(format!(
            "Backup integrity or foreign-key check failed: integrity={check}, foreign_keys={foreign_keys}"
        )));
    }
    // FTS5 uses external content. Rank 1 compares the index to the records table.
    source
        .execute(
            "INSERT INTO records_fts(records_fts,rank) VALUES('integrity-check',1)",
            [],
        )
        .map_err(|error| match &error {
            rusqlite::Error::SqliteFailure(code, _)
                if code.code == rusqlite::ErrorCode::DatabaseCorrupt =>
            {
                Error::Invalid("Backup search index does not match its records".into())
            }
            _ => error.into(),
        })?;
    Ok(())
}

pub(crate) fn write_backup(source: &Connection, path: &Path) -> Result<()> {
    write_new_copy(source, path, check_integrity)
}

// Preserve even an unhealthy old database as a recovery point, when SQLite can copy it.
pub(crate) fn write_recovery_point(source: &Connection, path: &Path) -> Result<()> {
    write_new_copy(source, path, |_| Ok(()))
}

fn write_new_copy(
    source: &Connection,
    path: &Path,
    verify: impl FnOnce(&Connection) -> Result<()>,
) -> Result<()> {
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let reserved = options.open(path).map_err(|error| {
        if error.kind() == std::io::ErrorKind::AlreadyExists {
            Error::Invalid("Backup destination exists".into())
        } else {
            error.into()
        }
    })?;
    let result = (|| {
        let mut destination = Connection::open(path)?;
        copy_database(source, &mut destination, Duration::from_millis(10))?;
        verify(&destination)?;
        destination.close().map_err(|(_, error)| error)?;
        reserved.sync_all()?;
        Ok(())
    })();
    drop(reserved);
    if result.is_err() {
        std::fs::remove_file(path)?;
    }
    result
}

#[cfg(all(test, unix))]
#[test]
fn staging_directory_is_private_and_removed_on_drop() {
    use std::os::unix::fs::PermissionsExt;
    let parent = tempfile::tempdir().unwrap();
    let staging = staging_directory("test-recovery-", parent.path()).unwrap();
    let path = staging.path().to_owned();
    assert_eq!(
        std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o700
    );
    drop(staging);
    assert!(!path.exists());
}
