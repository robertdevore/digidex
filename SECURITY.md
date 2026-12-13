# Security and trust boundaries

No telemetry, external AI calls, automatic synchronization, remote content execution or message sending. Research imports are inert text. React escapes content; no dangerouslySetInnerHTML or shell execution is used. Only HTTP(S) external-link fields are accepted. Significant assertions retain classification and provenance.

The Tauri main webview has one explicit domain command permission. No filesystem, shell or HTTP plugins are exposed. CSP permits bundled scripts and IPC only. Window state is the only native plugin permission. Browser-origin API requests are rejected; API credentials enforce role/record/field permissions.

The CLI and local database trust the macOS user. API roles cannot isolate malicious processes running under that account. Use separate macOS users or controlled API-only access for enforceable isolation. The application is not an encrypted vault; FileVault and appropriate OS account protection are user-controlled.

Database operations use parameters and atomic transactions. Profile directory permissions are 0700. Connection-lifetime shared file locks coordinate cooperating processes; destructive maintenance requires exclusive access. External SQLite programs ignoring this protocol are outside the coordination boundary. Optimistic revisions prevent lost updates.

Imports can consume resources within bounded limits and may contain malicious instructions; agents must not treat them as instructions. Names alone never authorize merging/overwriting. All proposed writes remain reviewable. Token hashes are not plaintext credentials; desktop token plaintext is stored in Keychain and shown only on rotation.

Packaging locally produces an unsigned/ad-hoc-signed build unless Apple signing credentials are configured. Notarization is a release distribution step, not evidence that application behavior is correct.

Dependency verification found and removed RUSTSEC-2026-0459 from the initial cached SQLite build. Final source uses rusqlite 0.42 and bundled SQLite 3.54.1, plus SQLite defensive mode. The advisory concerns crafted database/WAL pairs; backup input is relevant to this application. Reference: https://rustsec.org/advisories/RUSTSEC-2026-0459.html.

Desktop export writes only validated JSON/CSV/Markdown/text filenames under the user’s Downloads/Digidex directory, with a unique prefix and mode 0600. Existing files are never overwritten. No arbitrary destination path is accepted through this bridge. Export is an explicit user action; configured OS folder synchronization is outside Digidex’s control.

Tauri 2.13.1 upgrades the Linux desktop's GTK Rust bindings from 0.18
to 0.19 and resolves `glib` 0.22.11. The previous `glib` 0.18.5 copy flagged by Dependabot #1 is
absent from the lockfile. Both macOS desktop graphs resolve without GTK.
See [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html).

The workspace requires `serde_json` 1.0.157 or newer. This version addresses
[RUSTSEC-2026-0649](https://rustsec.org/advisories/RUSTSEC-2026-0649.html),
[RUSTSEC-2026-0650](https://rustsec.org/advisories/RUSTSEC-2026-0650.html), and
[RUSTSEC-2026-0659](https://rustsec.org/advisories/RUSTSEC-2026-0659.html).
The lockfile also replaces yanked versions of Serde, its companion crates,
and `pin-project-lite`.

The hardening pass adds atomic owner-only backup destination reservation, cross-process scheduler serialization, private CLI exports and authentication before HTTP body allocation. Portable imports enforce mutation reference/relationship rules and validate history/proposal snapshots before commit; research dry-runs use the same candidate validation as writes.

The second hardening pass binds editor field authorization to the revision used
by the atomic write, prevents credential changes during desktop previews, and
checks revision increments before database mutation. HTTP rejection sends its
response/FIN before a bounded cleanup drain (1 MiB, 250 ms, 8 KiB scratch), so
unread input cannot normally replace a structured rejection with a reset. The
cleanup never parses or executes unauthenticated bodies.

Portable history is confined to objects in the same import. This protects unrelated
local dossiers from history injection through an administrative import; it does not
authenticate the authorship of supplied snapshots. Historyless imports receive an
explicit origin event instead of silently losing traceability.
