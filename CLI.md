# Native CLI

All successful commands print `{ "ok": true, "data": ... }`; errors print structured JSON to stderr and exit 1. Parser errors exit 2. `--json` is accepted globally; JSON is always the default. Use `digidex --help` and subcommand `--help` for exact flags.

```sh
digidex status --json
digidex capabilities
digidex people list --limit 100 --offset 0 --workspace default
digidex people search "developer"
digidex people show ENTITY_ID
digidex people create --input person.json --dry-run
digidex people create --input person.json
digidex people update ENTITY_ID --patch patch.json --expected-revision 1
digidex relationships create --input edge.json
digidex graph neighbors ENTITY_ID --depth 2
digidex graph path SOURCE TARGET --depth 6 --verified
digidex opportunities rank
digidex strategy moves
digidex research ingest research.md --dry-run
digidex research ingest research.md --propose
digidex proposals create --input mutation.json
digidex proposals list
digidex proposals show PROPOSAL_ID
digidex proposals approve PROPOSAL_ID --confirm
digidex proposals reject PROPOSAL_ID --confirm
digidex review weekly --workspace default
digidex export --format json --out export.json
digidex export --format csv --kind person --out people.csv
digidex import export.json --dry-run
digidex backup create
digidex backup verify SNAPSHOT.db
digidex backup restore SNAPSHOT.db
digidex backup restore SNAPSHOT.db --confirm
```

`person.json`: `{"name":"User-supplied contact","workspace":"default","classification":"hypothesis","notes":"Awaiting research"}`. `patch.json`: `{"notes":"Updated user observation"}`. `edge.json`: `{"source":"ID","target":"ID","relationship":"maintains","verified":false}`. `mutation.json`: `{"record":{"kind":"person","name":"Proposed contact","classification":"hypothesis"}}`.

Aliases cover all entity collections (organizations, products, platforms, integrations, evidence, tasks, moves, scenarios, sources, conversations, campaigns, resources, risks, decisions, experiments, communities, events, channels, milestones, outcomes and problems).

Advanced actions use the same contract as desktop/API:

```sh
digidex command --input request.json --dry-run
```

`request.json`: `{"action":"mutate","args":{"record":{...complete record...},"expected_revision":3},"dry_run":false}`. Partial CLI updates merge top-level fields only; a `fields` patch replaces the fields object. Read current state before modifying it. Unknown fields are rejected. `revert` uses a history sequence plus expected current revision. Direct CLI access has administrator privileges because it is an OS-user-local tool; no role flag pretends to isolate that user.

CSV research ingestion creates review proposals, never silently overwrites matching names. JSON portable imports preserve stable IDs and reject collisions. File export refuses occupied output paths.

Reverting an initial creation archives the record/connection instead of erasing evidence or audit history. Reverting an update restores its prior snapshot as a new revision. Both require the expected current revision.

Install the CLI alone with `./scripts/install-cli.sh /path/to/native/digidex` (or `--replace` before the path for an existing installation). It copies a genuine native binary into `~/.local/bin` and creates an unoccupied `/usr/local/bin/digidex` symlink when that directory is writable. It never overwrites an unrelated command there. No Node process or application window is required.

CSV and Markdown exports write all matching records incrementally from one ordered SQLite statement snapshot, including datasets larger than 1,000 dossiers. Graph exports read the stored edges directly and include every edge. Global option values (including profile directory names) do not select the entity alias.

CSV prefixes formula-like text cells with an apostrophe to reduce spreadsheet formula execution. Use JSON export for exact text values. JSON input and the `research ingest` shortcut accept regular UTF-8 files and enforce their documented byte limits while reading.
Exports create owner-readable/writable files (0600 on Unix), never overwrite an existing destination, and remove their incomplete output on write failure.

Entity create/add input must be a JSON object. Arrays and scalar inputs return a
structured `validation` error and exit 1, without creating a record or panicking.

Portable JSON history cannot target unrelated existing objects. Objects imported
without history receive a `portable-import` origin event, allowing timeline
inspection and archival revert. This does not recreate missing pre-import history.

`digidex guide` returns the bundled how-to chapter index without opening a database.
Use `digidex guide --section 5` for a chapter or `digidex guide --full` for all
Markdown. No network, app window, or repository checkout is needed.
