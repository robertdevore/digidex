# Backup and recovery

```sh
digidex doctor
digidex backup create
digidex backup verify /absolute/path/snapshot.db
```

Backup uses SQLite's online backup API and checks database, foreign-key, and search-index integrity. Daily backups run at startup and while the desktop app remains open, with a default retention of seven. Retention only considers regular files named `automatic-YYYY-MM-DD.db`. It keeps today's snapshot and retries pruning on later runs that day. Disable scheduling in Settings. Backups remain local under the profile's `backups/` directory.

Close Digidex and any CLI/API processes using the destination profile:

```sh
digidex backup restore /absolute/path/snapshot.db
digidex backup restore /absolute/path/snapshot.db --confirm
```

Verification and restore preview check the schema, foreign keys, database integrity, and agreement between the full-text index and its records. These checks use a private, disk-backed staging copy. Verification stages under the system temporary directory. Restore stages under the destination profile and requires free disk space for that copy. Normal exit removes staging. Restore obtains an exclusive maintenance lock and creates an owner-only recovery point when a destination database exists. A fresh profile returns a null `recovery_point`. SQLite's online backup API applies the validated replacement atomically. An active cooperating process causes a busy error.

Verify a clean profile:

```sh
digidex --profile /tmp/digidex-clean backup restore /absolute/path/snapshot.db --confirm
digidex --profile /tmp/digidex-clean doctor
digidex --profile /tmp/digidex-clean status
```

Portable alternative: export JSON and import into an empty profile. Existing IDs cause atomic rejection. Complete SQLite backup is preferred for exact local recovery including settings. Keep a copy outside the machine using an explicitly user-selected backup method; Digidex does not upload backups.

Restoring disables the API and removes token verifiers; issue fresh credentials before enabling it. Portable JSON excludes credentials entirely.

Desktop JSON and graph exports are written to `~/Downloads/Digidex/` with unique filenames, and the app displays the exact saved path. Existing files are never overwritten. The export writer uses mode 0600 and removes incomplete output on a write failure. This native path avoids a WebKit download callback hang observed during packaged macOS testing. CLI exports continue to support an explicit `--out` destination.

Restoration deliberately clears all API token verifiers and disables the local API in the isolated source copy before atomic replacement. An old backup therefore cannot reactivate a previously revoked credential. Issue fresh credentials after restoring. The backup file itself is unchanged; records and revision history are preserved.

Backup destinations are reserved atomically with owner-only permissions; existing files are never overwritten. Scheduled backup publication and retention are serialized by a separate profile lock across cooperating processes. A pending file from an interrupted scheduler is cleaned only while holding that lock.

Portable JSON preserves repeated source/dependency references in dossier arrays;
the relational reference index deduplicates identical links on import, matching
ordinary writes. Exporting and importing these valid dossiers is lossless.
Records or edges at the maximum signed 64-bit revision remain readable and
exportable; further updates fail with `validation` rather than overflowing.

Third-pass recovery checks validate the persisted SQLite schema against the
shipped v1/v2 migrations before credential sanitization or destination changes.
Unrelated databases, missing application objects and modified/additional triggers
are rejected even when SQLite integrity and user_version look valid. SQLite-owned
statistics and autoindexes are allowed. Custom SQLite schema extensions are not
supported backups; recover authorized records through validated portable JSON
into a clean profile instead. Normal v1 backups remain restorable and upgrade on
open. Backup creation now verifies foreign keys as well as SQLite integrity and
removes an output that fails either check.

Failed writes (including failed COMMIT and SQLite-triggered rollback) leave the
connection usable, with records, history and proposal status rolled back together.

Portable imports now add an explicit import-origin history event to each object
that has no supplied history. Restoring older exports can therefore increase the
history count without changing dossier/relationship content; subsequent round
trips preserve those events. Local files referenced by `source_document` (including
research ZIP/PDF/XLSX originals) are not embedded in database backups. Back up the
profile's `research` directory alongside the database to preserve those originals.
