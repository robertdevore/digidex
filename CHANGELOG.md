# Changelog

## 0.1.0 — first macOS release

- Track people, organizations, products, and communication history in local dossiers.
- Find introductions in the network view and connect claims to their sources.
- Review proposed changes and use briefings to track follow-ups.
- Work through the desktop, native CLI, or authenticated local API.
- Export your records and restore them from a backup.

## Hardening — 2026-11-11

- Reject invalid portable references, relationships, historical snapshots and saved graph views.
- Coordinate scheduled backups and reserve backup/export files privately without overwrites.
- Return complete shortest-path endpoints and disclose connection truncation.
- Fix CLI alias isolation and complete Markdown/CSV exports.
- Reject unauthorized HTTP headers before body reads and ignore stale UI completions.
- Add regression ratchets.

## Native V1 milestone

- Shared Rust domain store, standalone native CLI and optional authenticated loopback API.
- Local dossiers, provenance, relationship graph, strategic records, distribution board and proposal review.
- SQLite FTS, revisions, audit history, transactional import, export, backups and maintenance coordination.
- Tauri desktop packaging, native window-state persistence and theme controls.

## Second hardening pass
- Preserve repeated dossier references across portable export/import.
- Reject exhausted revisions and malformed CLI entity inputs without panic or partial writes.
- Bind editor field authorization to the exact optimistic write revision.
- Keep desktop credential previews inert and honor validated API port configuration.
- Deliver structured HTTP rejection responses before closing unread request input.

## 2026-11-12 — third hardening pass

- Roll back failed commits without hiding original errors; atomically capture proposal revisions.
- Reject foreign-key-damaged backups and unexpected restore schemas.
- Keep local dossiers available when optional API or backups fail; show bounded warnings.
- Center graph edge labels away from node panels.
- Verified 57 tests, installed Intel acceptance, and Intel/ARM DMG integrity.

## 2026-11-12 — fourth hardening pass

- Record explicit origin history for historyless portable imports; reject history targeting unrelated objects.
- Exclude archived dossiers from active graph traversal.
- Show actual stored revisions in partial/long timelines and distinguish unverified from hypothetical connections.
- Verified a portable export and import in an isolated profile.

## 2026-11-12 — offline operator help

- Added searchable Help in the sidebar and command palette, with Markdown export.
- Bundled the same guide for `digidex guide` and read-only authenticated API access.
- Narrowed scrollbars to half the approximate previous visible width and softened their colors.

### Desktop controls and network refinement — 2026-11-12

- Integrated hover/focus window controls, app-styled dropdowns, compact empty
  dashboard/editor spacing and full-width connection cards with local Tabler icons.
- Replaced the expanding-ring graph with a lazy-loaded React Flow canvas,
  background compact layout, attached directional edges, draggable records,
  readable focus zoom, overview/minimap, and collapsible advanced controls.

### UI hardening — 2026-11-12

- Fixed stale graph results, layout-worker failure/cancellation handling, selection
  cleanup, saved-view lens/viewport restoration, and directed-path/edge semantics.
- Cached parallel-edge routing offsets; serialized native window actions with
  recoverable errors. Added component and failure-path regression tests.

### Saved-view hardening — 2026-11-12

- Added atomic conditional settings writes and protected saved catalogs from
  stale loads, concurrent writers, malformed drafts and duplicate names.
- Preserved saved-view extension fields; refreshed restored graphs; aligned
  filters/export, zoom bounds and connection selection; corrected dropdown defaults.

## Path and list-view hardening — 2026-11-12

- Save and restore path-search targets; explicitly switch to neighborhoods and explain bounded no-path results.
- Validate saved list-view catalogs and workspace keys; preserve storage on malformed data or write failure, merge latest entries and reject workspace key collisions.
- Separate self-connections and place selected labels on their actual curves.
- Eight frontend regression tests added.

## Viewport readiness hardening — 2026-11-12

- Prevent saving a graph viewport before layout and positioning finish.
- Handle failed positioning and ignore obsolete completions; preserve restored viewport intent.
- Add lifecycle regressions.
