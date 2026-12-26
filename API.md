# Local API v1

Disabled by default. Settings enables the server for desktop lifetime. Standalone operation:

```sh
digidex api token --label analyst --role researcher
digidex api serve --port 47831
```

Token creation returns a secret once; do not put it in logs or version control. Repeat the same label to rotate/revoke the prior token. Desktop administrator tokens are also stored in macOS Keychain. The database stores SHA-256 token verifiers and permission scopes, not plaintext API tokens.

Bind is always `127.0.0.1`. There is no LAN option. A port conflict fails explicitly. Endpoint: `POST /v1/command`, authenticated with `Authorization: Bearer TOKEN` and JSON request. Browser Origin headers are rejected. Requests require Content-Length, prohibit transfer encoding/duplicate headers, cap headers at 16 KiB and bodies at 1 MiB, and have read/deadline limits. Connections close after one request.

```sh
curl --fail-with-body http://127.0.0.1:47831/v1/command \
  -H "Authorization: Bearer $DIGIDEX_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"action":"list","args":{"kind":"person","workspace":"default","limit":50,"offset":0}}'
```

```json
{"action":"propose","args":{"record":{"kind":"source","name":"Public research","classification":"reported_claim","notes":"Quoted material remains untrusted data"}},"dry_run":false}
```

Responses: `{ok:true,data:...}` or `{ok:false,error:{code,message}}`. Status codes 400 validation, 403 unauthorized/forbidden, 404 unsupported endpoint/record, 409 stale revision, 503 maintenance conflict, 500 internal failure (details suppressed). Tokens and request contents are never logged by the server.

Observer reads; researcher reads and submits proposals; editor modifies only authorized record IDs and top-level fields; administrator manages approval and maintenance. Issue an editor credential with `--records ID1,ID2 --fields notes,tags`. API controls do not protect against another process with unrestricted access to the same user's database or Keychain.

See `capabilities` for supported domain actions. Pagination caps entity reads at 1,000 and graph neighborhoods at 500 nodes/6 hops. UI and API use the same validations and conflict rules.

Graph responses keep stored connection IDs and assign unique display IDs to derived
references. Treat derived IDs as opaque, especially for imported dossiers with
punctuation in their IDs. Use the `edges` action to obtain editable connection IDs. The `history`
action accepts an optional `operation` filter of `record` or `edge` for imported
datasets where a dossier and connection share the same ID. By default it returns
up to 200 complete events for the entity. Pass `summary:true` to retrieve the
sequence, operation, actor, timestamp and resulting revision without the
snapshots. Pass a positive integer `seq` with the same entity ID and operation
to retrieve one complete event in an array. A sequence outside that scope
returns `not_found`.

Authentication, Origin and transfer-encoding restrictions are checked before reading or allocating a request body. Shortest-path responses include every returned edge endpoint. The per-node limits admit up to 1,000 matching stored connections and 1,000 matching derived references. `truncated:true` reports either limit or the 500-node bound. A missing path in a truncated graph is inconclusive.

For a compact review queue, call `proposals` with `{"status":"pending","summary":true}`. This returns the ID, status and creation time. Call `proposal` with the ID to load its before snapshot and proposed change. The default listing still returns full proposals.

Desktop API port configuration uses the `api_port` setting (integer 1–65535;
47831 when unset). A change applies on the next disable/enable or application
launch; it does not move a running listener. The standalone `api serve --port`
option remains independent. Invalid values are rejected even in dry-run mode.
Desktop `token_rotate` dry-runs return a validation receipt without generating,
storing or revoking credentials. Editor field authorization requires the same
expected revision subsequently enforced by the atomic write; stale/future
revisions return `conflict` before evaluating field changes.

Proposal validation, before-snapshot revision and insertion now reject a revision
change between validation and capture. Before snapshots are captured under the
same write lock as proposal insertion. Approval remains independently validated.

Desktop-only `runtime_status` reports the active API port (null when stopped) and
bounded service warnings. An occupied port no longer prevents the local desktop
from opening. Automatic backup failures likewise preserve database access and
remain visible; later successful scheduled backups clear their warning. Desired
API configuration is preserved on startup failure, so correct the port and retry
by toggling enable or restarting. No listener is opened without the existing
explicit enable setting. The HTTP request API does not expose this native-only
status action.

All authenticated roles may call `guide`. Empty args return a compact chapter
index; `{"section":"5"}` returns that chapter and `{"full":true}` returns the
complete bundled Markdown. This reads no user records and accepts no file paths.

### Conditional settings writes

`settings_set` accepts optional `expected_value`, compared with the current parsed
JSON value inside the same immediate SQLite transaction as the write. A mismatch
returns the existing `conflict` error and leaves settings untouched. `null` matches
an absent setting. Integral floats and exactly equal integers compare equally;
distinct large integers are never rounded together for comparison. Omitting it retains the administrator's unconditional-write
contract. Dry-run validates the precondition and rolls back the write.

```json
{"action":"settings_set","args":{"key":"saved_views","expected_value":[],"value":[]},"dry_run":true}
```

Read `settings_get` first and pass that value unchanged. The desktop saved-view
editor uses this precondition; on conflict, reload views and review before retrying.

Restart the desktop/API owner after upgrading before relying on this field:
older runtimes ignore it. A non-mutating capability check is a dry-run setting
write with a deliberately mismatched `expected_value`; supported runtimes return
`conflict`, while older ones accept the preview. Do not rely on conditional writes
until that check rejects the mismatch.
