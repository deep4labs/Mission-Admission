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


## Live n8n continuation — 29 December 2026 (IST)

- At start, feature branch head was `f830b93d3bbbef30cdba84c4a8ed51dbfd46e62d`.
- All ten existing Aarohi workflows were checked in the n8n Cloud inventory and remained unpublished. No duplicate workflows or schedules were created.
- The operator's manual inbound WF01 tests observed HTTP 403 for missing and invalid header credentials.
- New live valid-auth test: the existing temporary probe (`lFtVGmL3MU3GmRyz`) initially failed before sending any request because the shared inbound credential had Allowed HTTP Request Domains set to None. Following explicit operator approval, temporarily allowed only `agyan24x7.app.n8n.cloud`. A POST with an empty JSON body using the saved credential reached the WF01 Receive node successfully (1.402 s; probe 1.114 s). This proves inbound authentication, not full lead intake. No lead was created. Reverted allowed domains to None and verified the credential save.
- n8n displayed the inbound authentication header in its transient test output. Cleared both displayed probe and WF01 execution outputs. The history initially displayed no executions while loading, but later populated. Saved records #41 (probe, 361 ms server-side) and #42 (WF01 Receive, 62 ms server-side) contain the authentication header; consider the credential exposed and request exact-run cleanup and rotation. Do not include secrets or raw headers in test evidence. Rotate the shared incoming secret before any publication and keep execution payload persistence disabled.
- WF02 (`ceHehxCLwAvllKol`): manually executed the existing workflow with a temporary synthetic pinned Receive input, Hindi Class 5 enquiry, `allowAI:false`. The real staging HTTP node completed successfully (745 ms; full test 3.182 s), returned Class 5 and an appropriate Hindi academic-year question, engine Aarohi, and external AI consent false. Unpinned the temporary data and cleared the displayed execution. This did not independently exercise the WF02 webhook.
- WF08 (`oQn8w6XsZhPkz6xB`): executed the existing workflow using a temporary synthetic pinned request ID. The actual staging report HTTP node completed successfully (940 ms; full test 3.37 s) and returned PostgreSQL storage, one automation lead, one CRM mirror row, zero pending sync and zero pending deletions. Unpinned the temporary input and cleared displayed execution.
- Independently read Admission_Leads B1:B1000 through the Google Sheets connector. Six nonempty synthetic call IDs, six distinct, zero duplicates. The exact automation lead ID returned by WF08 has exactly one matching Sheets row. The five other synthetic IDs were not modified or attributed to the automation partition. This is exact API-report-to-Sheets ID readback, not an independent SQL query, and not proof of a newly created WF01 lead.
- After the execution histories finished loading, verified saved execution IDs: probe #41, WF01 Receive #42, WF02 #43 (2.489 s server-side) and WF08 #44 (2.589 s server-side). Editor timings above include additional overhead. Live tests were real n8n test-mode executions, not production schedule runs.

### Remaining release blockers

The current source routes WF01–WF10 to the dedicated automation partition, but the ordinary /api/erase operation is scoped to a browser workspace, and no automation erasure workflow is exposed among WF01–WF10. Before creating fresh automation-partition test leads, establish a verified, bounded staging-only cleanup route or authorized exact-ID SQL/CRM cleanup that respects the existing erasure/audit and replay protections. Do not delete unrelated pre-existing synthetic records. The prior verified erasure of an API synthetic record does not prove that automation-partition cleanup works.

Direct PostgreSQL readback, complete WF01 intake/replay via the webhook, controlled live network or CRM retry recovery, other workflow executions, isolated Calendar event integration, Stitch review, final regression/security verification and authorized production deployment remain pending. Existing source rejects production HTTP startup pending approved staff authentication. Do not activate or deploy production from this evidence.

- Live Render HTTPS health endpoint independently returned ok:true, mode:synthetic, storage:postgres, revision:2655c4259ff3. The explicit existing /?source=github staging UI opened and displayed the synthetic school welcome, reception, Hindi language selector, enquiries and visit booking. No new frontend was created, no user data entered, and mobile responsiveness and new Stitch changes were not verified.
- Google Calendar connector lists an owner-accessible Admission Tours Pilot calendar; it is not independently confirmed as dedicated synthetic staging or connected to WF05. No event created and no invite sent.

- GitHub Actions run 52526727970 (offline job 162509587168) completed successfully; logs confirm 517/517 tests, zero failed, zero skipped. The subsequent documentation correction run 52527133002 also completed successfully.
- WF01 negative consent regression via existing real n8n workflow, synthetic pinned Receive body with consent explicitly false and channel none: execution #47 reached the actual staging Lead intake HTTP node, which rejected it with “Forbidden — Storage consent required”. Editor completed the expected negative test in 4.906 s; persisted server history recorded error in 4.255 s. The test data was unpinned and display cleared. Independent Sheet ID readback afterward stayed at six distinct synthetic rows, zero duplicates, exactly one match for the previously reported automation ID. No newly-created lead was observed. This does not prove direct PostgreSQL absence independently.
- Browser walkthrough confirmed the existing booking UI's three stages (family/class, visit/contact, consent/review) and an unchecked 30-day demo-storage consent box. Stopped before submission. No real Calendar event was created.

### Approved credential security cleanup — 29 December 2026

- Operator explicitly approved rotating the shared `Aarohi - WF01 Incoming Auth` credential and deleting only token-bearing synthetic executions #41 and #42. A new 256-bit cryptographically random token was generated and saved in the same existing credential; no plaintext token is recorded here. The credential dialog showed Saved and Allowed HTTP Request Domains remained None. The outgoing Render staging credential was not modified.
- Permanently deleted only probe execution #41 and WF01 Receive execution #42. Refreshed their respective execution histories and confirmed the selected exact IDs disappeared while other execution links remained. Earlier documented redacted timings and authentication observations are historical evidence, not live links to those deleted runs.
- No new authentication execution was attempted with the rotated token, to avoid persisting the new header in retained execution data. Revalidate securely before any activation; existing authorized callers using the old token must be updated through secure credential handling. Keep workflows unpublished and external schedulers disabled. No database records, calendar events, or unrelated workflows were changed during cleanup.


## Isolated automation cleanup and test run gate

The next source revision introduces an opt-in staging-only test run. It is **disabled by default**. Do not enable it on a production service, and do not enable a second run until the first is independently cleaned up.

1. In the existing Render staging service only, set `STAGING_AUTOMATION_TEST_RUN` to a newly generated UUIDv4. Keep all existing database, Sheets, runtime role, and automation credentials unchanged. The service refuses this configuration without staging PostgreSQL and the configured Sheets provider. While set, every WF01–WF10 call must include exactly that `test_run_id` in its JSON body; missing/wrong IDs fail closed, including scheduled aggregate actions. All ten existing n8n workflows stay unpublished. Normal browser workspaces and old automation records are not part of the test partition.
2. Use fresh synthetic session/request UUIDs. Add the run ID temporarily to each existing workflow test payload/HTTP body, then restore the original configuration. Do not place credentials in request bodies or pin authentication headers. External AI is disallowed for isolated test calls. No real contact, telephony or Calendar event is implied by these operations.
3. On WF01 only, `test_drop_response:true` deliberately closes the first HTTP socket **after** the committed intake and queued provider delivery, simulating a lost acknowledgement. The exact retry body/request ID returns the cached result without a second write. A fresh ID with the same identity must report duplicate. Exercise this only in the configured run; never against normal automation.
4. The same existing automation Bearer credential can POST `/api/staging/automation/readback` with exactly `{test_run_id,id,session_id}`. It performs a direct, separate PostgreSQL transaction filtering school, test partition and exact UUID. The response contains record and retry counts only. Compare independently with the dedicated Sheets ID column; the readback route is not proof by itself of a Google row.
5. For each newly created test record, POST `/api/staging/automation/erase` with exactly `{test_run_id,id,session_id,confirm:"erase-synthetic-test-lead"}` using the existing automation Bearer credential. It requires the exact session/lead pair in the isolated partition, verifies one matching synthetic lead, invokes the existing transaction/replay tombstone/outbox erasure, and returns `removed:1` plus exact pending deletion count. A 202 or positive pending count is **not** complete; leave the run enabled until retry recovery and direct SQL/independent Sheets absence are verified. Never use this to remove prior automation records. A lost cleanup acknowledgement can be checked through the exact readback route; the route does not erase arbitrary IDs or sessions.
6. Once every new exact ID shows zero records, zero retry jobs and zero matching Sheets rows, remove the staging run environment variable, redeploy the verified revision, and restore any temporary n8n test changes. Leave all workflows and schedules unpublished. Do not use Run ID as a credential; the distinct automation bearer remains required, and should never be displayed.

The additional disposable PostgreSQL CI test runs all ten API operations within the new partition, deliberately resets a committed WF01 HTTP connection, tests duplicate requests, wrong/missing authentication/run ID, wrong erase session/ID, synthetic CRM retry, appointment/consent cascade, exact SQL absence, provider readback and post-erasure replay. The Sheets provider in that CI test is a fixture exercising the actual Sheets row/sync implementation, **not** live Google Sheets. Live deploy and n8n execution evidence must be recorded separately.


### Executed cloud CI evidence — 29 December 2026

- Source commit `9a0fc4ebc8ec030ddc5907e78708519ccb212b56`, CI run [52530601209](https://github.com/deep4labs/Mission-Admission/actions/runs/52530601209): ordinary offline suite 519/519 passed; disposable PostgreSQL 11/12 passed. All newly tested exact-ID erasure, SQL count, and first-record provider checks reached completion, but the last fixture assertion counted an unrelated disposable workspace's row mirrored by the pre-existing background maintenance sweep. Corrected the test to check both exact new IDs only rather than assert the shared fixture is empty.
- Corrected and verified source commit `b643131bee665a12dac6ecc7b9ad6717a4a406f2`: [CI run 52530927827](https://github.com/deep4labs/Mission-Admission/actions/runs/52530927827) succeeded. Offline job [162523912010](https://github.com/deep4labs/Mission-Admission/actions/runs/52530927827/job/162523912010) logged 519 tests passed, zero failures/skips. Disposable PostgreSQL job [162523912907](https://github.com/deep4labs/Mission-Admission/actions/runs/52530927827/job/162523912907) logged 12 tests passed, zero failures/skips, including the new isolated ten-operation HTTP test with an actual TCP reset and direct SQL counts. It used a disposable PostgreSQL instance and a fake Sheet provider implementing real row/sync semantics. No live CRM writes.
- Render dashboard redirected the connected browser to authentication; operator asked to sign in to the existing staging service. No Render deploy/configuration was performed in this continuation. n8n remained accessible; the existing WF01 draft displayed a separate-tab update warning, so no stale draft was overwritten. No new workflows, schedules, published changes, synthetic live CRM records or tokens were created. Live n8n execution IDs for this revision remain pending.
