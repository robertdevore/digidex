# Digidex

A local-first strategic intelligence and distribution workspace for macOS. Tauri 2, React, Rust and SQLite.

## Build and install

Requirements: macOS 12+, Xcode Command Line Tools, current stable Rust (Tauri requires 1.92+), Python3, Node 22.22.2+, 24.15+, or 26+ and npm (build/test time only; jsdom tests require these maintained Node releases).

```sh
npm ci
./scripts/verify.sh
npm run package
./scripts/install.sh
```

Managed package/verification runs remove their temporary Cargo caches automatically; installation retains the current rollback and any in-use copies. See RELEASING.md for cleanup and recovery details.

The app embeds its frontend and needs no development server. The standalone CLI needs neither Node nor the desktop process. Production builds are under `target/release/bundle/`; install the app into Applications and the CLI into `~/.local/bin`. Add that directory to PATH if necessary. The installer refuses to replace an existing installation unless `--replace` is supplied.

```sh
digidex doctor
digidex people list --json
digidex review weekly
digidex backup create
```

Data: `~/Library/Application Support/Digidex/data/digidex.db`. Override with `DIGIDEX_PROFILE` or CLI `--profile` for isolated testing. New profiles start empty. Create records in the app or import an existing export.

## Use

Start with [HOW_TO.md](HOW_TO.md): step-by-step UI, CLI and API instructions for people and agents, including creation, editing, archiving, evidence, connections, research review and recovery.

Create records, connect them by ID, attach evidence, and navigate dossiers. Cmd+K opens search/navigation. Use Intelligence to review CLI/research proposals. Distribution offers table/board views. Network loads bounded neighborhoods and paths. Strategy stores dependencies, contingencies and review triggers. Settings controls themes, API, backup and menu bar preferences.

See [CLI.md](CLI.md), [API.md](API.md), [DATA_MODEL.md](DATA_MODEL.md), [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md), and [TESTING.md](TESTING.md) for contracts, limitations, and verification procedures.

The how-to is bundled offline in **Help** (also discoverable through Cmd+K),
`digidex guide`, and the authenticated `guide` API action.
