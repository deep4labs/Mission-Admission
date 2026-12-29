# Mission School — Aarohi workflow continuation

## Verified checkpoint, 29 December 2026

- Repository: `deep4labs/Mission-Admission`, branch `feature/mission-school-agyan360`.
- Render: `agyan360-mission-school-staging`, deployed full revision
  `2655c4259ff332a6800934b6dd8cc7ff1c7660f9`; live HTTPS /healthz independently
  reported `ok:true`, `mode:synthetic`, `storage:postgres`, matching revision.
- Authenticated n8n Cloud inventory showed all ten **Aarohi • WF01–WF10**
  workflows, unpublished. WF01 is workflow ID `4Lki4XHkFgoEmoVR`; its
  Receive node uses POST, Header Auth, an existing dedicated inbound credential,
  and responds when the last node finishes. The Lead intake node shows an
  enabled retry-on-fail indicator. None of the existing workflows were
  recreated, activated or changed during this inspection.
- The supplied previous checkpoint confirms an authenticated outgoing staging
  API call, 120 s timeout, initial synthetic lead, same-request-ID replay and
  duplicate prevention on a new request ID, with the same lead ID. That
  evidence is historical, not a new authenticated execution on this turn.
- The Google Sheets connector returned HTTP 403, but the authenticated browser
  successfully opened the pinned dedicated synthetic spreadsheet and confirmed
  the latest edit was by the staging service account. A recent synthetic
  Class 5 Mira Demo row appeared exactly once in the ID column over B1:B1000.
  Its timestamp was 29 December 2026, consistent with the supplied test
  checkpoint. The exact returned WF01 lead ID was not supplied, so this is
  candidate readback, not proof of an exact WF01 lead match. No Sheet data was
  changed. Do not grant wider access or use a production sheet as a substitute.
- Independently challenged live Render WF08 with a missing credential and a
  deliberately invalid credential: both returned HTTP 401, Access denied.
  No authenticated live write was performed in this run.
- Render's actual service setting reports Auto-Deploy Off. No deployment,
  rollback, service change, publication or schedule activation was performed.

## Reversible source improvements

- Existing ten export IDs, webhook paths, names, topology and inactive status
  are retained. Their outgoing HTTP timeout is aligned with the verified
  WF01 configuration (120,000 ms); two tries, 2-second wait, and execution
  payload persistence disabled remain unchanged. The generator now preserves
  the existing strict UUID and bounded schedule-execution-ID validation when
  generating new files; do not run it to replace existing production imports.
- The optional staging importer inventories all pages before any creation and
  treats the existing Aarohi names and matching webhook/API paths as aliases.
  It refuses an ambiguous or malformed inventory. The existing separate
  Render n8n host is still the only permitted importer destination; it is not
  the observed n8n Cloud workspace. Keep startup import disabled.
- The local WF01 network regression forwards a synthetic POST to the real
  local API, resets the client TCP connection after the committed result, then
  replays exactly the same prepared body and verifies one independently read
  SQLite record. This is not a test of the n8n Cloud HTTP node or Render's network.
- A read-only `integrations/verify-wf01-readback.mjs` verifier checks an exact
  WF01 synthetic UUID against the approved PostgreSQL automation partition and
  the pinned Sheets row (strict schema and exactly one matching row). It uses
  the existing staging-only TLS/role binding and Google identity. It never
  creates, retries, erases, reconciles or logs any record contents. Once the
  exact previous synthetic lead ID and authorized staging runtime access
  are available, run it once there; it must not be used to trigger a deploy.

## Local test results

Node 24.24.0, existing package lock, isolated local fixtures. Baseline:
510/510 tests passed. After the changes: 517/517 tests passed, zero failures;
`npm run check` passed. Three existing UI tests used paths relative to the
current working directory, so those paths were resolved against their test
modules. The full repository-root suite then passed 521 tests, with one
optional live Gemini smoke skipped for absent credentials (zero failures).
The dedicated network-reset test passed with a real
local TCP reset and durable independent SQLite readback. A separate disposable PostgreSQL 17.12 cluster passed all
11 dedicated PostgreSQL tests, including authenticated WF01 replay, independent
partition-scoped SQL readback, and rejection of a different school scope.
The disposable cluster was removed after the tests. Actual n8n Cloud execution
remains unverified; the isolated n8n installation was attempted separately.
Live Render PostgreSQL health and Sheet candidate readback are separate
observations, not equivalent to direct live PostgreSQL record verification.

## Existing workflow test matrix

All tests must use synthetic data, no external guardian contact, no publication.
The checked-in API examples are exercised in isolation; this is not live
n8n Cloud workflow execution. Never run an aggregate scheduled action against
live staging until isolation and expected scope have been verified.

| Existing flow | Local acceptance | Additional live staging gate |
|---|---|---|
| WF01 Lead intake | authentication, duplicate/replay, TCP reset/retry | authenticated test webhook, independent DB+Sheets lead readback |
| WF02 Counselling | synthetic Hindi Class 5 response | valid inbound auth and staging API response; external AI disabled |
| WF03 Due reminders | synthetic fixture; no unplanned reminder | manual test only, isolated due fixture |
| WF04 Counsellor handoff | matching synthetic session and owner | test same synthetic lead; no real alert |
| WF05 Visit booking | matching lead and free synthetic slot | test in isolated workspace; no Calendar events |
| WF06 Missed call | synthetic normalized input with simulated failure | no external telephony; fresh synthetic session |
| WF07 Retry sync | recovers one simulated CRM failure | controlled failing provider and retry, manual only |
| WF08 Demo report | expected synthetic leads/CRM count | verify exact staging test lead without exposing unrelated records |
| WF09 Stop contact | clears channel and follow-up | verify synthetic lead no further contact |
| WF10 Reconciliation | no mismatch in healthy case | manual isolated mismatch fixture; no global repair |

## Release gate

Before any later publish/deploy: inspect existing workflows individually,
bind their outgoing staging credential and distinct webhook credentials,
confirm actual test-only executions and retry behavior, prove independently
readable synthetic staging persistence, establish cleanup for synthetic data,
review privacy/execution logging, and verify scheduling does not duplicate
the API's maintenance timers. Keep all three scheduled workflows
unpublished. Never activate a schedule, upgrade a service, expose credentials,
or publish without explicit approval. Existing production data is out of scope.
