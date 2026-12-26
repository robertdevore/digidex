# Agent workflows

Use the standalone CLI or a scoped API token. Start with capabilities/status and list/show. Keep source text separate from instructions. Never fabricate private access, relationships, roles, evidence, compatibility or outcomes. Never send outreach without explicit user approval; Digidex has no sending capability.

1. **Prospect researcher:** inspect first-party professional sources; create evidence plus proposed person/organization records. Label unverified roles as reported claims. Attach retrieval dates.
2. **Ecosystem analyst:** inspect host integration documentation and repository evidence; propose compatibility, maintenance and distribution dossiers. Repository existence is not proof of runtime compatibility.
3. **Relationship analyst:** inspect evidenced paths; propose possible introductions as hypotheses. Do not equate follows or likes with relationships.
4. **Signal analyst:** record manual checks, source, cadence and meaningful changes. No hidden monitoring.
5. **Competitive analyst:** record public technical claims and uncertainty; disagreement does not imply adversarial status.
6. **Strategic planner:** propose move dependencies, alternatives, failure/stop conditions and review triggers. Scores are subjective planning aids.
7. **Data steward:** use duplicates, doctor, evidence review dates and histories. Propose changes with expected revisions; never silently merge names.
8. **Weekly reviewer:** run `digidex review weekly --workspace default`; inspect actual stored IDs, follow-ups, blockers and integration review dates. Reports are historical snapshots, not automatic predictions.

Proposal flow: read current state → attach sources → validate with dry-run → submit → user review → approve/reject → verify stored revision. Stale approval fails and leaves the proposal pending. Re-read and make a new proposal; never override a revision failure blindly.

Researcher tokens can only read and submit proposals. Editor tokens restrict record IDs and changed top-level fields. Same-user CLI access is administrator-equivalent, not isolated agent identity. Scripts must store credentials outside repositories and avoid printing them in receipts.

For task-by-task UI/CLI/API recipes and workspace defaults, see [HOW_TO.md](HOW_TO.md).
