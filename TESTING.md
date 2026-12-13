# Testing

```sh
python3 scripts/build-workflow.py cargo test --release --workspace
npm test
npm run build
./scripts/verify.sh
```

Rust integration tests cover CRUD/FTS/restart/history, evidence and graph integrity, stale proposals, observer/editor restrictions, API credentials/origins/rotation, concurrent lost-update rejection, task cycles, import rollback, backup restore exclusion, future-schema refusal, portable import and scoring/reviews. Frontend Vitest tests cover boundary validation, typed fields and inert text.

For packaged application acceptance, exercise desktop-created person/org/product/edge, close/reopen and CLI reads, CLI proposal/UI approval, graph evidence, linked distribution opportunity, strategic move branches, weekly report, clean restoration, unauthorized API access, revision conflicts and offline installed execution.

Performance example uses synthetic isolated data only:

```sh
cargo run --release -p digidex-core --example benchmark -- /tmp/digidex-benchmark-1 1
cargo run --release -p digidex-core --example benchmark -- /tmp/digidex-benchmark-2 2
```

The benchmark refuses an existing profile. Fixtures never enter the user's workspace. Results are actual measurements, not guaranteed hardware-independent budgets.

Packaged GUI verification uses macOS Computer Use accessibility actions and screenshots against `/Applications/Digidex.app`, with an isolated profile. It covers persisted CRUD, connection creation, native CLI interoperability, proposal diff/approval, graph provenance, distribution links/board, move dependencies/contingencies, review snapshots, integrity, backup, theme switching and keyboard palette.

```sh
python3 scripts/acceptance-cli.py ~/.local/bin/digidex
python3 scripts/acceptance-api.py ~/.local/bin/digidex
python3 scripts/benchmark-desktop.py
```

The hardening ratchet is `python3 scripts/acceptance-hardening.py target/release/digidex`: malformed import rejection, complete graph endpoints, 1,001-record Markdown export and profile-name/alias isolation. `scripts/verify.sh` builds the CLI and runs all three black-box suites alongside Rust and frontend tests. Core regressions cover concurrent schedulers, non-overwriting private backups, incomplete-body authorization rejection and dry-run/apply parity. Deferred frontend promises test obsolete response/error rejection.

Second hardening regressions are included in `scripts/verify.sh`: portable
round-trip equality with duplicate references, i64 revision exhaustion, editor
revision authorization, API port validation, inert desktop token previews and
complete HTTP rejection delivery with absent/large unread bodies. Native CLI
acceptance also rejects scalar/array entity input with JSON errors and exit 1.

After installing a packaged build on the Intel Mac, run
`python3 scripts/acceptance-desktop.py`. It uses an isolated temporary profile,
starts the installed app with system-only PATH, observes React readiness and
checks that its configured loopback port rejects an unauthenticated command.
It closes only the process it starts. The check covers frontend readiness and
loopback authorization. To exercise specific binaries before installation, pass
`--app /path/to/digidex-desktop --cli /path/to/digidex` to this script or
`scripts/acceptance-desktop-failures.py`. Use an executable inside a macOS app
bundle with embedded frontend assets.

Third-pass fault injection uses deferred foreign-key failures at COMMIT and
SQLite RAISE(ROLLBACK) to check atomicity, diagnostics and subsequent connection
usability. It covers mutations, proposal insertion/approval, research ingestion
and portable import. Recovery tests reject impostor schemas/extra triggers,
verify foreign-key damage detection and preserve supported v1 migration behavior.
Native startup tests occupy the configured API port and block the backup folder;
core database operations must remain usable while service warnings are retained.

Fourth-pass regression tests cover imported research origin history and reversible
archival, rejection/rollback of unrelated history injection, history-preserving
round trips, and exclusion of archived dossiers from explicit and derived graph
paths. Run `python3 scripts/build-workflow.py cargo test --release -p digidex-core --test domain`.

UI hardening adds jsdom component tests to `npm test`: real Radix keyboard/Escape
behavior and controlled saved-view lens restoration, stale graph failures, canvas selection,
worker lifecycle/failure injection, undirected edge markers, and native window
request serialization. Native APIs and the canvas host are mocked only where the
test exercises their caller's state transitions; these do not replace packaged
macOS verification. `jsdom` is development-only.

Cleanup regression tests: `python3 scripts/test-cleanup.py` (standard library only).
The managed Cargo test helper and verify script remove their private build outputs;
they do not publish a CLI. Run `npm run package` to produce installable artifacts.

## Dependency verification

Run `cargo audit` and `npm audit` against the checked-in lockfiles. After a
Tauri upgrade, check the Linux desktop dependency graph with this command.

```sh
cargo tree --locked -p digidex-desktop --target x86_64-unknown-linux-gnu -i glib
```

The expected result is a single `glib` release at 0.20.0 or newer. Run the
same command with `x86_64-apple-darwin` and `aarch64-apple-darwin` to check
that the two macOS graphs exclude GTK.
