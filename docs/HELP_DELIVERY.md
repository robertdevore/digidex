# Offline help and scrollbar update — 2026-11-12

Product commits: a28cbd4 (shared guide), 5c2c2bb (UI/scrollbars).

- Help appears in sidebar navigation and Cmd+K. It renders the bundled HOW_TO.md
  with searchable chapters, tables and code blocks; Export guide uses the existing
  confined native export flow. Source Markdown is included by the Rust core at
  build time, so installed users need neither a checkout nor a server.
- `digidex guide` returns 19 chapter titles; `--section 5` retrieves one chapter,
  `--full` retrieves all Markdown. This CLI route does not open/create a profile.
- Authenticated `guide` is read-only for every role. No path argument or external
  fetching. Capability discovery includes the action. Chapter requests avoid
  returning the whole manual to agents unnecessarily.
- The Markdown renderer (react-markdown + remark-gfm) loads in a separate Help
  chunk. Raw HTML is skipped. Repository document references render as text with
  a location tooltip rather than broken local navigation or external requests.
- Global WebKit scrollbars use 5.5 CSS pixels, approximately half the previous
  visible native thumb (~11 CSS pixels in the baseline Retina screenshot), with a
  lighter neutral thumb (#c9c9c5 in light mode) and transparent tracks. Dark styling
  uses a subdued gray. Horizontal scrollbars receive the same width reduction.

## Verification

`MACOSX_DEPLOYMENT_TARGET=12.0 CARGO_BUILD_JOBS=2 bash scripts/verify.sh` passed:
47 core + 3 desktop + 11 frontend tests, native CLI/API/hardening acceptance,
formatting, TypeScript and production Vite build. `npm audit --json`: zero
vulnerabilities. No runtime data/schema migration.

Additional isolated CLI/HTTP check passed: all 19 chapters indexed; full guide
exactly equals HOW_TO.md; chapter 5 contains the create recipe; guide on an absent
profile creates no directory; observer-token HTTP chapter equals CLI chapter.
The new Rust test checks observer access, invalid section rejection and unchanged
exported database state.

The Help renderer chunk is 169.48 kB / 51.76 kB gzip and loads on demand. Main JS is
356.28 kB / 108.41 kB gzip. These are artifact sizes, not startup measurements.

## Native delivery

Installed the rebuilt Intel application and standalone CLI using
`bash scripts/install.sh --replace`. The previous application was closed cleanly
and retained by the installer. `python3 scripts/acceptance-desktop.py` passed in
an isolated profile with system-only PATH: frontend ready in 1605.20 ms,
configured port bound, unauthenticated request rejected (403). This is a single
smoke measurement, not a startup benchmark.

Native UI verification on the unlocked Mac: sidebar Help displayed all 19
chapters; searching “remove from active use” selected chapter 6 with matching
UI/CLI/API instructions, tables and code. Cmd+K exposed Help and returned to it.
The rendered vertical and horizontal thumbs were visibly narrow and light.
User records were not edited; the app was left on Help. Export and dark-theme
visuals were not independently exercised in this pass.

Artifact hashes and architecture checks are in verification/help/delivery.json.
Apple Silicon execution requires ARM hardware; public signing/notarization
remains unavailable. These existing release limitations are not claimed resolved.


## Memory handoff

Merged the durable delivery delta into existing Strata project handoff
`c872e82e-172f-4f66-8f2d-7bf9199d0036`, revision 6. Saved Help discovery and
single-source rebuild contract, scrollbar behavior, verification and installed
Intel state, provenance and next-start pointers. Exact and conceptual retrieval
passed; no duplicate atomic note. SignalBox: no captures warranted.

Intel and Apple Silicon app/DMG plus standalone CLI release builds completed.
Both DMGs passed `hdiutil verify`. Installed Intel executable hashes match the
release build. ARM binary architecture is verified as arm64; it was not executed.
