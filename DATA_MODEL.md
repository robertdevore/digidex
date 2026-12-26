# Data model v1

SQLite is authoritative. `records` stores indexed ID, kind, workspace, name, notes, revision and a validated versioned JSON document. `model.rs` defines the allowed entity kinds, classifications, supported fields and boundary types. Unknown fields are rejected; `custom_fields` is the explicit extensibility object. Dates use YYYY-MM-DD; timestamps use RFC3339; confidence is 0–100. Future schema versions fail closed.

Existing dossier date fields retain their original spelling, including
unpadded dates and signed years accepted by earlier versions. Briefings
display the parsed date in canonical form. Stored review timestamps retain
their original spelling. Review ordering uses the instant and fractional
precision, including historical offsets and leap seconds. New timestamps
use UTC with a `+00:00` offset.

Entity fields include professional context, integration maintenance, distribution stages, task scheduling, scenario assumptions and strategic move constraints. All kinds share revision history, evidence, notes and tags. Dedicated reference tables enforce source/dependency/link identity; changes are atomic with audit history.

`edges` has directed source/target identity, relationship, status, verified/hypothetical classification, confidence, evidence, observation/review metadata, notes and revision. Neighborhood traversal defaults to undirected connectivity for access-path exploration; the directed filter follows source-to-target edges. Confidence, entity type, relationship and date filters also constrain path exploration. Paths distinguish evidence-only from hypothetical exploration. Centrality is not influence.

`record_refs` and `edge_evidence` are indexed foreign-key references. `history` contains before/after snapshots, actor, sequence and timestamp. `proposals` stores immutable proposed mutations, captured before state, pending/approved/rejected status and resolution time. `reviews` stores operational snapshots with underlying record IDs and revisions. `settings` stores application preferences and hashed API token registrations.

Classification chain: verified_fact / reported_claim / inference / hypothesis / intention / decision / outcome. Verified facts require evidence IDs; evidence requires a claim and source URL/document. References must remain within the workspace. No personal relationships or endorsements are inferred from seed candidates.

FTS5 indexes names/notes using triggers. Queries quote user terms so raw FTS syntax is not executed. Updates require expected revision. Task/move dependency cycles are rejected. Task completion requires completed prerequisites; recurring tasks generate the next dated record while retaining completion history.

JSON exports use `format: digidex-v1`, stable record/edge IDs, history, proposals and reviews. Import is one transaction and rejects ID collisions. Settings/credentials are excluded from portable JSON; SQLite backup preserves the complete local profile database.

Schema migration 2 adds indexed due/follow-up/review dates and status without altering record IDs or revision history. JSON portable format remains digidex-v1. Tests explicitly simulate a schema-1 profile and verify the upgrade preserves exported state.

Portable imports accept history only for records and edges present in that import.
When an imported object has no supplied history, an explicit `portable-import`
origin event records its received snapshot and import time; earlier revisions are
not fabricated. Existing history is preserved without duplicate origin events.
Archived dossiers remain directly inspectable but do not bridge active graph paths.


Dossiers can store multiple `contact_channels` and `interactions` under `fields`.
A channel has a `kind` of `email`, `social`, `website`, `phone`, or `other`,
a `value`, and optional `label` and `notes`. An interaction has a `date`
in YYYY-MM-DD, a free-form `channel`, a `direction` of `outbound`, `inbound`,
or `two_way`, and a `summary`. Each entry can also have a `subject` and its own
`status` of `attempted`, `no_reply`, or `communicated`. The dossier-level
`contact_status` accepts `unknown`,
`not_contacted`, `attempted`, or `communicated`. These fields use the
same revision-checked JSON record contract as relationship stage and follow-up.
Existing contact fields remain editable. Portable JSON includes the structured
fields along with the rest of the record.

The read action `dossier_conversations` takes `{"id":"…"}` and returns conversation
dossiers linked to the given record through an explicit entity ID.
