# Architecture decision record — 2026-11-11

## Decisions
Choose rusqlite with bundled SQLite and backup feature over SQLx: synchronous bounded local transactions fit CLI and serialized desktop operations, no asynchronous database runtime or compile-time external database needed. SQLx offers async pooling and typed macros but adds unnecessary operational complexity here. HTTP can run blocking domain operations on its own worker. FTS5 and migrations remain owned by core.
Use one shared Rust library and one database, never renderer SQL. Hold a shared advisory OS file lock for connection lifetime; exclusive lock for migrations and restore, failing with actionable busy errors. All cooperating processes use the same canonical profile. OS same-user access remains trusted.
React escapes text; never render imported HTML or execute imported instructions. Explicit Tauri command allowlist and bundled origin only. HTTP is separate optional loopback surface.

Primary documentation checked: https://v2.tauri.app/security/capabilities/ (explicit command manifest), https://docs.rs/rusqlite/latest/rusqlite/backup/index.html (consistent online backup with separate connections).

Dependency hardening: the initial cached rusqlite 0.31/SQLite 3.45 bootstrap was upgraded to rusqlite 0.42/SQLite 3.54.1 after cargo-audit identified RUSTSEC-2026-0459. Backup APIs now use MAIN_DB and explicitly typed progress callbacks. Defensive database mode is enabled. This supersedes the bootstrap version; do not redistribute earlier intermediate packages.
