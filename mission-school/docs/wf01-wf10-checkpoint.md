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


### 30 December 2026 — verified source deployed and isolated live WF01

- Render staging deployed exact verified source `b643131bee665a12dac6ecc7b9ad6717a4a406f2`; initial deploy `dep-dcq8cuajnfac73eld820` Live. After the isolated run was removed, the final redeployment was Live and independent `/healthz` returned `{"ok":true,"mode":"synthetic","storage":"postgres","revision":"b643131bee66"}`. Existing CI [52530927827](https://github.com/deep4labs/Mission-Admission/actions/runs/52530927827) still provides 519 regression and 12 disposable PostgreSQL passes, not ten hosted n8n end-to-end passes.
- Existing WF01 `4Lki4XHkFgoEmoVR` only, no duplicate workflows. Isolated run `b9a61d24-922f-4b5d-89bc-28c13ae7b8ce`; synthetic lead `52833647-5280-4043-b919-7fb50e0fae26`, session `970b038f-6337-458f-ab86-f4e03ca2ce26`, original request `bd45a00a-82e3-4b4f-a810-c057ea80b908`, fresh duplicate request `744be805-6d45-45e9-b761-e5c658c11a0f`. Channel none; no parent contacted.
- [WF01 execution 60](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/60), 9.8s, deliberately dropped first HTTP acknowledgement using the verified staging flag; existing retry recovered with duplicate:false. [63](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/63), 875ms, exact request replay returned the same lead and cached duplicate:false. [65](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/65), 3.214s, fresh request returned same lead and duplicate:true. These ran from temporarily pinned synthetic Receive output, not the external inbound webhook authentication handshake.
- Separate authenticated exact PostgreSQL readback using existing temporary probe [61](https://agyan24x7.app.n8n.cloud/workflow/lFtVGmL3MU3GmRyz/executions/61): records:1, retryJobs:0. Independent Google Sheets ID-column readback: exact demo-prefixed lead count 1, seven distinct nonempty IDs. Exact scoped erasure [66](https://agyan24x7.app.n8n.cloud/workflow/lFtVGmL3MU3GmRyz/executions/66): removed:1, pendingDeletes:0. PostgreSQL re-read [67](https://agyan24x7.app.n8n.cloud/workflow/lFtVGmL3MU3GmRyz/executions/67): records:0, retryJobs:0. Independent Google Sheets: exact demo-prefixed lead count 0; six distinct IDs remain. WF01 input unpinned, execution panel cleared; existing temporary probe restored to original test webhook URL, incoming credential and empty JSON; no new workflow or published schedule.
- The historical WF01 record is distinct: [33](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/33) original lead `f9ffb805-1902-4017-b9a1-bb9c66b6b0f4`, session `af8844fa-7c1f-4fc7-81f5-00cdab21d4e7`, request `59a35afd-2bdf-445d-8708-9dd189c5d833`, duplicate:false; replay [34](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/34) same request/lead; [35](https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR/executions/35) request `3a02f629-2561-42a2-a248-3d98f1be6d6b`, duplicate:true. Exact independent Sheet readback confirms one legacy demo-prefixed row remains; PostgreSQL legacy status is not independently established. Do not erase it with the new run-specific route; requires separately scoped legacy cleanup.
- WF08 hosted execution #57 succeeded post exact-source deployment with historical synthetic fixture. WF02 #43 and WF08 #44 remain historical evidence. Current rotated inbound header auth valid/missing/invalid matrix, remaining hosted WF02–WF07/WF09–WF10 operations, live Calendar synthetic booking/cleanup, post-erasure replay and mobile/security browser regression remain pending. No overall staging sign-off.
- Removed `STAGING_AUTOMATION_TEST_RUN` after both independent cleanups; redeployed with startup Gemini verification temporarily disabled to avoid repeating an external call, then restored original `GEMINI_VERIFY_ON_STARTUP=true` using Save only (running deployment retains false until next deploy). Initial deploy's pre-existing automatic startup smoke test had reported PASS; no manually requested paid calls. Production activation remains OFF.


### 30 December 2026 — final-gate read-only continuation

- Independently reread the pinned synthetic-only staging CRM metadata and Admission_Leads B1:B1000. Six nonempty distinct IDs; zero duplicates. Legacy exact demo-prefixed lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4 remains once at B7. Previously erased isolated lead 52833647-5280-4043-b919-7fb50e0fae26 remains absent. No Sheet edits. Legacy PostgreSQL readback and scoped erasure with replay tombstone still required; do not delete the Sheet row alone.
- Calendar connector confirmed owner access to existing agyan360_Admission_Tours_Pilot_001 with no default reminders. WF05 runtime mapping and synthetic-only isolation not established; no event created or deleted, no invitations sent.
- Secure source inspection confirms staging erasure/readback require an exact isolated test run, and production HTTP startup remains disabled pending approved staff authentication. No use of the isolated erase endpoint for the legacy record.
- Authenticated interactive n8n/Render controls and PostgreSQL runtime access were unavailable for this continuation. No new workflow executions, deployment, credential changes, test gate changes or production activation performed. Last verified deployed revision remains b643131bee66 from prior evidence, not a new health probe. All remaining hosted gates and final sign-off remain pending. Existing CI and successful WF01/WF08 evidence preserved; no completed execution repeated.


## HANDOVER NOW — 30 December 2026

### Continuous work and limit protocol (operator instruction)
After each meaningful milestone, immediately commit a short evidence checkpoint on the existing feature branch or persist in project notes. At a usage-limit warning or likely loss of execution capacity, persist HANDOVER NOW before further work. Include exact branch/base commit/deployed revision, completed evidence, unfinished gates, blockers and exact next action, synthetic IDs and cleanup, safe resume links and access/approvals, and a copy-paste prompt. Record partial external actions and any uncommitted changes; do not commit credentials or sensitive data. If quota is unknown, checkpoint proactively rather than guessing reset time. Stop only blocked actions, continue independent authorized work, respect limits, do not bypass them, rebuild, duplicate workflows/tests or fabricate results.

### Resume state
- Repository deep4labs/Mission-Admission; branch feature/mission-school-agyan360; parent evidence commit 24cc97e3385b690ddfd5dc5b57761fb2481f6a7e. The commit containing this handover is the new evidence checkpoint (resolve branch HEAD; this document cannot contain its own commit hash).
- Last verified deployed source b643131bee665a12dac6ecc7b9ad6717a4a406f2; healthz revision b643131bee66, synthetic, postgres. Not a new health probe. CI 52530927827: 519+12=531 PASS. Production OFF in last verified state.
- WF01 existing 4Lki4XHkFgoEmoVR: #60 retry recovery, #63 replay, #65 dedupe PASS; #61 direct readback 1 record/0 retry jobs, #66 erase 1/0 pending, #67 readback 0/0. New isolated lead 52833647-5280-4043-b919-7fb50e0fae26, session 970b038f-6337-458f-ab86-f4e03ca2ce26, request bd45a00a-82e3-4b4f-a810-c057ea80b908, run b9a61d24-922f-4b5d-89bc-28c13ae7b8ce. Independent Sheets count 0 after cleanup; six unique IDs, zero duplicates at last readback.
- WF08 #57 PASS; WF02 #43 historical only. Calendar agyan360_Admission_Tours_Pilot_001 owner access verified; mapping and booking untested.
- Legacy lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4, session af8844fa-7c1f-4fc7-81f5-00cdab21d4e7, request 59a35afd-2bdf-445d-8708-9dd189c5d833, #33/#34/#35; exact demo-prefixed Sheet match B7 once at last readback. PostgreSQL state/dependencies not independently verified; no legacy deletion. Do not delete Sheet alone or use new-run erase endpoint for legacy record.
- Last verified temporary run gate removed and redeployed; original GEMINI_VERIFY_ON_STARTUP=true restored save-only, running revision had false until next deploy. Verify current settings before any deployment; no paid/external AI calls for tests.
- Latest source review confirmed timing-safe bearer auth, exact isolated readback/erase and production startup guard. No new hosted tests or external writes in that review. No known uncommitted changes or incomplete external actions from this handover turn; current live draft state not independently inspected.
- BLOCKED: authenticated interactive n8n/Render/PostgreSQL access due to execution capacity; reset time unknown. No login or new approval requested at present. Ask only if a specific access prompt appears. No new hosted execution IDs.

### Next actions in order
1. Open existing WF01 https://agyan24x7.app.n8n.cloud/workflow/4Lki4XHkFgoEmoVR and verify rotated incoming credential valid/missing/invalid with synthetic test-mode requests, without persisting secrets in execution data. Restore any temporary settings and document exact outcomes.
2. Reuse existing WF02–WF07 and WF09–WF10; isolated synthetic hosted runs, exact IDs, no duplicate workflows/schedules. Use existing scoped cleanup procedure above for any new test records; do not repeat passed WF01 outgoing/retry/dedupe or WF08.
3. Verify WF05 mapping and synthetic-only Calendar isolation; one booking, independent exact readback and deletion, no invitations.
4. Verify legacy PostgreSQL scope/dependencies, implement or use authorized exact scoped erasure with replay tombstone/outbox safeguards; independent PostgreSQL and Sheets zero-match readback and post-erasure replay rejection. Preserve other records.
5. Hosted mobile/security/consent/access regression, verify temporary gates removed and external calls disabled. Check https://agyan360-mission-school-staging.onrender.com/healthz; Render dashboard https://dashboard.render.com/; CRM https://docs.google.com/spreadsheets/d/18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU/edit. Do not redeploy unless necessary; no production activation without separate approval.
6. Persist evidence after each milestone, final PASS/PENDING/BLOCKED register and production-readiness checklist. NO-GO until hosted gates pass.

### Copy-paste continuation prompt
Resume Mission School – Aarohi from the latest HANDOVER NOW in mission-school/docs/wf01-wf10-checkpoint.md on deep4labs/Mission-Admission branch feature/mission-school-agyan360. Resolve HEAD and read the handover; deployed source b643131bee665a12dac6ecc7b9ad6717a4a406f2. Execute remaining gates in order, starting rotated WF01 inbound auth. Do not repeat completed tests. Reuse ten workflows; verify WF02–WF07/WF09–WF10, WF05 Calendar exact synthetic booking/cleanup, legacy lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4 scoped PostgreSQL/Sheets erasure and replay rejection, mobile/security and final readiness. Persist exact evidence after each milestone and HANDOVER NOW before capacity ends. Cloud-only, free-first, synthetic only; no real contact, paid calls, secret exposure, duplicate workflows or production activation. Continue independent safe work if blocked; ask only for specific access/approval. Report actual PASS/PENDING/BLOCKED with readbacks; never invent progress.

## Resume checkpoint — 30 December 2026 (IST), inbound auth
- Resolved feature branch HEAD against 5e4bcd1386628f2f6c6239bc0c55ea062d1c0b71: identical (0 ahead/behind). Last verified deployed revision remains b643131bee66 from prior evidence; no new Render health/deploy verification yet.
- Reopened n8n Cloud and independently inventoried all ten Aarohi WF01–WF10; all inactive/unpublished, existing IDs preserved. WF01 draft f775b037-eeba-4021-a9a5-a80c45dda070 has the existing dedicated inbound Header Auth credential and separate outgoing staging API credential, retry-on-fail enabled. No workflow configuration modified or created.
- Manual connector execution #80 on WF01 with empty body and no header was rejected by Prepare request (Request ID required). This manual invocation bypasses the webhook authentication boundary and is NOT a missing-credential auth PASS; it reached no staging HTTP node and created no synthetic lead.
- Real test listener opened on WF01, then existing unpublished temporary probe lFtVGmL3MU3GmRyz sent a deliberately invalid header + empty body to its test URL. Probe execution #81 independent execution readback: HTTP 403, Authorization data is wrong, last node Authenticated WF01 test. WF01 remained waiting, proving invalid token rejected before intake. Stopped listener and verified editor returned to Execute workflow. No new data, no secret sent or persisted; no publication.
- Next: actual missing-token test, valid rotated credential test only with persistence disabled and secure credential handling (no plaintext token), then remaining hosted gates in the preceding handover in order. Render workspace selection absent; requested confirmation of sole listed My Workspace, pending. No deployment or paid service/AI calls. Previous synthetic IDs and legacy cleanup state unchanged; no new records or events from this checkpoint. No pending external mutations.

### WF01 missing-token gate — verified
- Existing temporary probe only: temporarily set HTTP sendHeaders=false, opened real WF01 test listener, and manually executed probe. Execution #82 independent node readback confirms sendHeaders=false, HTTP 403 Authorization data is wrong, and the WF01 listener remained waiting. No downstream intake or data creation. Stopped listener and verified editor returned to Execute workflow.
- Restored sendHeaders=true immediately; connector readback confirms exact original node parameters and connections restored, unpublished, restored draft version f759aa22-fd9e-4bba-bda1-f35ca6b7c783. No lingering listener, temporary config, secret use, or partial external action. WF01 missing + invalid now verified; rotated valid credential remains pending. Prior checkpoint ed1b22104d674cb4911673530c3d6fc9e31d5ace.

### WF10 cloud draft configuration repair — verified readback
- Inspected remaining eight pending flows WF02–WF07/WF09–WF10. All inactive, no pinned inputs. All stayed pointed at existing staging API. WF10 alone had no outgoing staging credential assigned and 30,000 ms timeout; seven other inspected HTTP nodes had existing staging Header Auth and 120,000 ms timeout.
- Fixed existing WF10 jrAcbNS159colzg9 only: assigned existing staging API Header Auth credential (same credential ID as WF01, no secret retrieval) and changed timeout to 120000 ms. First atomic request rejected due to invalid pointer; readback showed no partial change. Second atomic request succeeded, 2 operations, zero validation warnings. Independent workflow readback draft 28988d10-e87f-4c9f-8b62-924ff88166f9 confirms credential bound, 120000 ms, unchanged staging /api/wf/10 URL, Schedule retained but inactive. No scheduled execution or publication; hosted WF10 remains pending.
- Identified additional privacy mismatch: inspected cloud workflows have default execution retention, not explicit disabled persistence as expected by repository exports. Address before valid rotated auth and release. No claims of hosted test PASS for WF10. No new synthetic data.

### Cloud execution privacy hardening — 10/10 readbacks verified
- Explicitly set saveManualExecutions=false, saveExecutionProgress=false, saveDataErrorExecution=none, saveDataSuccessExecution=none on the TEN existing unpublished Aarohi workflows, matching source policy. No changes to nodes, triggers or credentials in this batch. All ten operations applied with zero validation warnings.
- Independently read back each draft: all 10/10 settings correct, 10/10 inactive, 10/10 staging outbound Header Auth configured, 10/10 timeout 120000 ms, 0 pinned nodes. This is settings/readback evidence, not actual hosted execution test. For future live tests, capture redacted results/IDs when available, without enabling raw credential or payload retention. Existing previous execution records unchanged. No new runs or data.
- Valid rotated WF01 auth still pending; one-time scoped credential-domain approval requested, do not widen domain without it. Render workspace confirmation also requested; do not change service/workspace until confirmed. No production activation.

### Live staging read-only health and mobile checks
- Fresh browser GET /healthz returned {"ok":true,"mode":"synthetic","storage":"postgres","revision":"b643131bee66"}. Deployed revision matches previous verified source; no deploy triggered.
- Fresh unauthenticated GET /staff rendered only Staff access token field + Staff sign in and synthetic disclaimer; no dashboard or lead data displayed. UI-only verification, not full privileged API test.
- Browser 360x800 viewport: both public landing / and full staging /?source=github loaded. Readback window.innerWidth=360, documentElement.scrollWidth=345, body.scrollWidth=345 on both: no horizontal overflow; full demo shows language selector, single primary voice CTA, text fallback, enquiry, visit booking, demo warning and permission messaging. Attempt to open consent UI timed out and unchanged page confirmed; consent UI functionality and physical Android mic/audio remain unverified. Restored original viewport. No microphone access, form submission, AI calls, or records created.
- Render admin workspace selection and valid-header temporary credential scope approval requested but not yet received. Keep production OFF, no redeploy or external contacts, no paid services. No incomplete external write or synthetic cleanup from this turn. Pending remaining hosted WF02–07/WF09–10, WF05 Calendar mapping/exact event cleanup, legacy record scoped PostgreSQL/Sheets cleanup, full API security/consent and final sign-off. Previous exact data IDs remain tracked above.

### Legacy exact PostgreSQL readback — previously blocked gate now verified
- Supabase Mission school connector identified active Tokyo project agyan360-mission-school-staging (kvvwkgsjwqawppzpkgcw); read-only queries only. Schema discovery verified the thirteen mission.* tables have RLS enabled; separate public.mission_school_leads is not the runtime enquiry store (legacy ID count 0 there). Actual runtime is mission.enquiries.
- Direct SELECT joined mission.enquiries to mission.runtime_schools with login mission_school_staging and environment staging, filtering exact legacy lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4 and matching session af8844fa-7c1f-4fc7-81f5-00cdab21d4e7. Independent result: exact_staging_records=1, matched_session_count=1, scope=[automation], appointment_count=0, consent_count=1, events_count=0, retry_count=0, pending_delete_count=0. No payload/private record fields read or emitted. Target confirmed but not erased; preserve replay tombstone + transactional CRM outbox/ID-only deletion. Do not delete public mirror or Sheets alone. Prior known Sheets exact match B7 still historical pending fresh readback. No database write, no unrelated record affected.

### Existing legacy cleanup implementation located; no rebuild needed
- Source HEAD mission-school/apps/api/server.mjs already contains /api/staging/legacy/readback and /api/staging/legacy/erase, gated by exact STAGING_AUTOMATION_TEST_RUN + STAGING_LEGACY_CLEANUP_ID + STAGING_LEGACY_CLEANUP_SESSION, staging PostgreSQL and Sheets provider, bearer auth, exact body fields, synthetic-only sheetRow validation, sole session lead and unrelated-state equality guard. Existing erase mutation creates replay safeguards/outbox, then drains target ID only. The deployed b643131bee665a12dac6ecc7b9ad6717a4a406f2 server source does NOT contain legacy routes. No code rebuild, no deployment, no endpoint call performed.
- Read existing GitHub Actions push run 52699624870 for user handover commit 5e4bcd1386628f2f6c6239bc0c55ea062d1c0b71. Both completed success. Independent job-log readback offline 163095595816: 519/519; disposable PostgreSQL 163095595613: 13/13 (new legacy cleanup is opt-in, exact-pair, synthetic-only and preserves other automation records). Total 532/532, zero failures/skips. Historical CI result newly read, not a new test execution. Earlier deployed revision had 531 tests; do not conflate source CI with hosted sign-off.
- Next safe legacy action after workspace confirmation: inspect Render service/auto-deploy and env keys, verify staging-only service; provision one scoped run and exact legacy pair using saved secrets and avoid external AI calls; deploy tested branch revision to staging only; verify health; exact readback/erase via staging auth, independent PostgreSQL+Sheets zero-match and replay rejection; remove all temporary gate settings and verify normal staging afterward. Never erase by raw SQL or Sheet alone. No production approval implied.

### Fresh independent Sheets ID-only readback
- Exact dedicated synthetic Staging CRM spreadsheet 18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU metadata confirmed Admission_Leads, sheetId 246079375, 1000 rows. Read only B1:B1000 (Call_ID); 6 nonempty, 6 distinct, duplicates=0. Exact legacy demo-f9ffb805-1902-4017-b9a1-bb9c66b6b0f4 occurs once at B7. Previously erased demo-52833647-5280-4043-b919-7fb50e0fae26 occurs 0 times. No sheet edit, no record contents/PII read. Together with direct staging PostgreSQL count of 1 for matching legacy lead/session, target is independently confirmed in both stores. Legacy deletion and replay rejection remain pending; use existing protected path only.

### WF05 Calendar integration gap and handover
- Verified existing WF05 NHpPXPAfcAbD8wOD graph consists of webhook, request UUID validation, POST staging /api/wf/05 and setup note; no Google Calendar node. Backend jobs[5]=book; flow.mjs validates/reserves a demo slot and updates the lead, but does not create a Google Calendar event. Google integration service account uses Sheets-only OAuth scope. n8n credential searches by Calendar name and googleCalendarOAuth2Api type both returned 0. Owner-accessible pilot Calendar is historical evidence, not evidence of a WF05 connection. Do not invent event ID, send invite, or create disconnected Calendar event as a supposed workflow pass. Existing WF05 remains unpublished. Required: authorize dedicated Google Calendar credential, establish synthetic-only target, implement exact idempotent event mapping and deletion/readback workflow for WF05 without duplicate workflows or real contact.

## HANDOVER NOW — continuation after resumed verification
- Branch feature/mission-school-agyan360; latest prior checkpoint bdf968970bf2b00946584703703ebbd61c7e506b (resolve actual HEAD after this commit). Current live staging revision b643131bee66 freshly verified synthetic/postgres. Production OFF; 10/10 workflows inactive, explicit payload persistence off; all staging outgoing credentials assigned and timeouts 120000; WF10 draft repaired. No new workflow/schedule, no paid AI or deploy. No incomplete external mutations; test listener stopped and temp probe restored, browser viewport restored.
- New hosted WF01 inbound negative auth PASS: invalid #81 HTTP 403, missing #82 HTTP 403 with sendHeaders=false readback; #80 manual connector empty body error is not auth evidence. Rotated valid auth remains pending; need approval to temporarily allow only own n8n domain on existing inbound credential, with manual/progress/error/success payload retention off on both WF01 and probe and restore domain None immediately. No token recorded or sent in these negative tests.
- Existing CI run 52699624870 at 5e4bcd1386628: 519 offline + 13 postgres=532 PASS, zero failed/skipped; no rerun. Existing historical WF01 outgoing/retry/dedupe and WF08 PASS preserved. New mobile viewport/layout and unauth staff UI observations recorded; no full hosted API security or physical Android voice/consent pass.
- Exact legacy synthetic lead, session, request IDs above: independently verified PostgreSQL 1 exact/1 matching session automation, 1 consent, 0 appointment/event/retry/pending deletion; Sheets exact row B7 once, six unique IDs, zero duplicates. Earlier erased isolated ID absent in Sheets. Zero new synthetic leads or Calendar events; no cleanup necessary for new tests. Legacy target still present, not deleted, replay test pending. Existing safe legacy route is tested in source but not on current live deployment.
- Blockers/required access: Render connector no selected workspace; sole My Workspace confirmation requested; valid rotated credential domain change approval requested; WF05 dedicated Google Calendar OAuth credential not connected. Continue independent work without these approvals but do not bypass workspace selection or credential scope. Remaining hosted gates WF02–07/WF09–10 require isolated run and controlled cleanup; no sign-off until verified. Continue with the existing tested exact legacy route after staging deploy/gate confirmation, then remaining hosted gates, gate removal and security/mobile regression. Source commits, readback evidence, data state and cleanup tracked in this document. Production requires separate approval.
- Resume prompt: Continue from latest branch HEAD and this HANDOVER NOW. Preserve new negative-auth PASS #81/#82 and 10/10 verified cloud draft settings; do not repeat. Confirm Render workspace, secure rotated valid inbound credential test, deploy existing tested staging-only legacy route with exact isolated gate and approved legacy ID/session, verify cleanup+replay, hosted remaining original workflows, Calendar integration only after dedicated credential and synthetic isolation, final staging sign-off. No production activation, unsafe secret use, duplication, paid services or fabricated progress.

### Resume after operator approvals — verified Render baseline
- Operator explicitly approved Render My Workspace and the one-time scoped valid credential test; no production approval. Feature branch HEAD matched 9c4512323b3859c65c0b8147ce5167b4ad80968f. Render service srv-dcmb5se1egvs73dsk5l0 is exact free agyan360-mission-school-staging, correct repo/branch/root, auto-deploy OFF; latest live deploy dep-dcq8ho59el5s7387jtlg, source b643131bee665a12dac6ecc7b9ad6717a4a406f2. Environment keys only (no values): no isolated/legacy test-run keys present. Verified WF01 privacy settings remain off and original temporary probe remains inactive with its prior invalid-header draft. No mutations yet in resumed turn.

- IN-PROGRESS approved valid-auth test: existing temp probe lFtVGmL3MU3GmRyz changed from original version f759aa22-fd9e-4bba-bda1-f35ca6b7c783 to 45fb1ce8-bc39-4c6e-a4ff-7aefce03c561. Readback: saved inbound credential reference only, exact n8n test URL, empty JSON body, no literal header, no execution payload persistence. Inactive. Restore probe to original node params/credential absence after test (retain privacy setting if appropriate); no secret exposed. Credential domain remains unchanged at this checkpoint; next open credential editor, restrict allowed scope exactly to own n8n hostname, test, restore None. No listener active yet.

### WF01 rotated valid inbound authentication — PASS; temporary scope cleaned
- Operator-approved one-time actual webhook test, not connector simulation. Credential original Allowed HTTP Request Domains=None observed. Saved Specific Domains exactly agyan24x7.app.n8n.cloud (not wildcard/All), only long enough for one empty-body probe using existing credential reference. Live WF01 test listener accepted Receive (Success 1ms at 16:48:45.550 IST, 30 Dec); Prepare request failed as expected on empty input; outgoing Lead intake was not reached. Probe's HTTP step error (2.007 s, 16:48:45.319 IST) reflects intentionally invalid request body after authentication, not invalid header. No data created, no token copied/read into evidence.
- Immediately restored domain None and verified Credential saved. Cleared both transient editor executions; visible Nothing to display. Execution metadata connector readback shows no new saved history: latest probe #82, WF01 #80. No new execution ID retained by design because privacy settings OFF; redacted live node readback is evidence. Restored probe original node params, credentials (no inbound credential bound), connections exactly via version restore, new version 9ebbf69e-d172-4c4d-b167-af38596a2c23, retained explicit no-payload persistence for safety. All inactive, no listener, no partial external mutation. Missing #82 + invalid #81 + rotated valid gate PASS, no repeat needed.

- Render dashboard opened but sign-in required. Connector can merge env vars and deploy, but does not expose exact-key removal, so do NOT enable isolated/legacy gate until Dashboard sign-in and cleanup capability confirmed. Operator asked to sign in. No Render changes. Source comparison against 5e4bcd1386628 confirms documentation-only changes; no rebuild needed.
- IN-PROGRESS independent WF02 hosted read-only test: existing ceHehxCLwAvllKol temporarily pinned Receive synthetic body request_id 6f25e68d-05fc-41d0-9c3e-f4af915a0082, Hindi fictional class 6 fee concern, allowAI=false, syntheticAdult=true, no auth headers. Verified inactive, one pin and payload persistence OFF. Live deployed code has explicit AI consent gate and WF02 chat path is read-only. Execute manually in existing editor, capture redacted response and unpin/clear immediately. No new lead expected.

### WF02 new hosted read-only attempt — PENDING response evidence, restored draft
- Browser editor loaded but two click attempts timed out; checked no displayed execution. Closed stalled tab. Connector then accepted one manual execution #85 (synthetic request 6f25e68d-05fc-41d0-9c3e-f4af915a0082, allowAI=false); independent immediate readback running at 11:27:19.844 UTC. Next readback returned Execution '85' not found, consistent with disabled manual persistence; no final response captured. Targeted Render request-log lookup for POST /api/wf/02 in that timeframe returned zero logs. Do not claim PASS or invent response; historical #43 remains prior evidence. No auth headers supplied or saved, no external AI enabled, chat route read-only.
- Removed temporary Receive pin and verified zero pins, exact original node parameters/credentials/connections, inactive, four explicit privacy settings unchanged, zero validation warnings. No incomplete workflow mutation. Future hosted evidence requires a reliable editor or safe redacted readback; do not re-enable raw auth-bearing execution history. Render Dashboard still sign-in required, no env changes or deploy. No new synthetic leads/events.

### Live GET access and consent UI, newly verified
- On current staging revision, unauthenticated browser GETs to /api/report, /api/knowledge/list and /api/wf/08 each displayed only {"error":"Missing route"}. No private data displayed. Browser page body evidence only, not full POST auth or session-isolation sign-off. Avoid repeating these direct GET checks absent change.
- Opened full staging /?source=github, clicked primary Talk to Aarohi. Actual Live voice modal opened: private pilot code field, explicit unchecked 18+ and Google mic-sharing consent checkbox, three-minute session guidance, Talk start button disabled, text fallback available. Closed modal successfully without code, consent, microphone permission or external AI. UI consent gate PASS; physical Android voice and actual Gemini session remain pending. No submissions or synthetic writes.

## HANDOVER NOW — approved continuation checkpoint
- Feature branch HEAD before this record 3cd64a60dd44ab4f880509aa7fa1418fd2c6ec79. No code changes since previously verified CI 52699624870 (532/532); documentation-only commits. Render approved workspace service srv-dcmb5se1egvs73dsk5l0, live dep-dcq8ho59el5s7387jtlg, last source b643131bee665a12dac6ecc7b9ad6717a4a406f2, free and Auto-Deploy OFF. No Render env edits/deploy this continuation; production OFF, no paid AI.
- New verified milestone: WF01 rotated valid authentication PASS (actual Receive success, empty-body Prepare request error, no lead intake); missing and invalid historical #81/#82 preserved. No new saved execution ID deliberately, metadata readback confirms no new saved run. Original credential restriction None restored, temporary probe original graph/params/credential absence restored, privacy OFF retained, both transient outputs cleared. Checkpoint 1452fe0c4421d3ea1059e8b906197913a54568cd. No temporary auth scope or listener outstanding.
- Independent WF02 new read-only attempt #85, no final response available because manual execution persistence off; targeted Render log query no result. Pending, NOT PASS. Synthetic request 6f25e68d-05fc-41d0-9c3e-f4af915a0082; allowAI=false; zero pins after verified restoration. No synthetic lead or event created. Checkpoint 49fe7b9841d36cd5b0c4ef3d4b798619dd8d2a64. Historical WF02 #43 prior evidence unchanged.
- New live representative GET denial evidence and consent modal: /api/report, /api/knowledge/list, /api/wf/08 return Missing route, no data; primary voice CTA opens pilot code + unchecked explicit consent + disabled start + text fallback + three-minute guidance; closed without consent or mic. Full API tests, physical Android and external Gemini session remain unverified. Checkpoint 3cd64a60dd44ab4f880509aa7fa1418fd2c6ec79.
- BLOCKER: Render dashboard login page remains visible. Connector supports merge env vars/deploy but cannot remove exact gate keys; do not activate isolated/legacy keys without secure rollback/removal capability. Operator requested to sign in at https://dashboard.render.com/web/srv-dcmb5se1egvs73dsk5l0. No temporary Render settings active. Once login works, inspect non-secret exact startup flags, disable Gemini, Google synthetic startup verification and n8n import during isolated test as needed, record original values without exposing secrets. Temporarily set one UUID run and exact legacy pair, deploy existing tested staging source, verify terminal deployment and health, run exact legacy readback/erase through saved staging auth, verify PostgreSQL+Sheets zero-match and replay tombstone rejection, then execute isolated remaining workflows; remove all temporary gate keys and restore original saved startup flags without triggering unapproved paid AI calls. Keep original workflow IDs/unpublished status. Do not bypass Dashboard login, recreate workflows, raw SQL delete or publish schedules. Calendar OAuth credential still absent; separate dedicated credential authorization and mapping needed.
- Data state unchanged: previous exact legacy lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4/session af8844fa-7c1f-4fc7-81f5-00cdab21d4e7 independently verified in automation scope (one record/one consent/zero appointments/events/jobs) and Sheets B7 once in prior checkpoint; not deleted, replay test pending. Earlier erased isolated record remains historical zero-match. No new synthetic data requiring deletion. No incomplete mutations; only Render sign-in pending.
- Continuation prompt: Resume from latest HEAD and this handover. Do not repeat WF01 all three auth checks, 10/10 verified privacy/configuration, existing CI, previous exact readbacks unless required after cleanup, representative GET or consent UI. After Render sign-in, verify exact gate cleanup capability and run staging-only legacy route plus isolated pending hosted gates. Preserve privacy evidence, record actual results/readbacks, remove gate, verify final live revision, complete dedicated Calendar mapping with authorization, no production activation. Checkpoint after each milestone; no automatic resume claim.

### Render sign-in resolved; isolated run preparation
- Operator completed sign-in. Authenticated browser exact staging service Environment page; per-row Delete and Save only controls verified then canceled without edits. Original non-secret values independently read with masks restored: APP_ENV=staging, MISSION_STORAGE=postgres, GEMINI_VERIFY_ON_STARTUP=true, STAGING_GOOGLE_VERIFY_ON_STARTUP=false, N8N_IMPORT_ON_STARTUP=true. Connector confirms no test-run/legacy keys, previous live dep-dcq8ho59el5s7387jtlg b643131bee66; HEAD initially 01f0f0535fd90e11c260771d8e90fbc090d1afcc.
- Planned run: aa2009f3-7ec5-4ff6-ac69-1d41c385ced7; exact legacy synthetic lead f9ffb805-1902-4017-b9a1-bb9c66b6b0f4, exact session af8844fa-7c1f-4fc7-81f5-00cdab21d4e7. Stage only the 3 temporary gate keys; disable GEMINI_VERIFY_ON_STARTUP and N8N_IMPORT_ON_STARTUP during test (Google verification already false). No settings changed yet. Next merge exact keys (no replacement), deploy existing tested feature source, verify health, exact legacy cleanup and remaining isolated operations, remove gates via Dashboard and redeploy with startup calls disabled; restore original saved flags save-only after verification, noting running vs saved state. No production change.

- IN-PROGRESS: Render merge (replace=false) accepted; temporary run aa2009f3-7ec5-4ff6-ac69-1d41c385ced7, legacy exact pair and startup false flags saved, queued deployment dep-dcqes9vlk1mc73b21eig at source b1d1ed1af99dbec98c696b6535daa0440f10acb6, initially build_in_progress. Do not queue duplicate. Prior live revision still b643131bee66 until new health confirmed. No hosted tests or data mutation yet. Cleanup obligation: exact three gate keys removed via Dashboard, then redeploy and verify final health; original Gemini and n8n startup flags restored save-only afterward.


### Isolated deployment live / temporary probe readback (30 Dec 2026)
- Render deploy `dep-dcqes9vlk1mc73b21eig` reached `live`, revision `b1d1ed1af99dbec98c696b6535daa0440f10acb6`; temporary test run `aa2009f3-7ec5-4ff6-ac69-1d41c385ced7` and exact legacy scope enabled; startup Gemini and n8n import temporarily disabled.
- Existing inactive test probe `lFtVGmL3MU3GmRyz` draft changed to authenticated POST `/api/staging/legacy/readback`, readback verified version `025b601d-f1ef-4687-949a-c627d24aa7c1`; exact target pair only; save settings remain off. Restore original `9ebbf69e-d172-4c4d-b167-af38596a2c23` after exact cleanup tests. No execution claimed yet.

- Hosted protected legacy readback executed once at 17:16:28 IST, editor log node `Authenticated WF01 test` **Success in 904 ms**, visible output `records=1`, `retryJobs=0`. Manual execution ID not exposed by editor/privacy retention; no ID fabricated. This is endpoint readback evidence, not WF02–WF10 sign-off.
- Next: exact legacy erase with confirmation, independent DB/Sheets verification, probe restore, staging gate cleanup.

- Temporary probe version `9ac27cc5-0f25-4170-8ee1-4dd14c94b566` independently read back: inactive, privacy saves off, authenticated POST exact `/api/staging/legacy/erase`, same configured lead/session/run plus `confirm=erase-synthetic-test-lead`. Prepared only; erase not yet executed. No unrelated data targeted.

- Exact synthetic legacy erase sent once via n8n manual execution **87** (started). Retention-off execution details subsequently unavailable; no fabricated HTTP response. Independent Supabase staging readback: target lead 0, session leads 0, consents 0, appointments 0, events 0, retry jobs 0. Google Sheets ID column independently read: target 0, five remaining distinct IDs, zero duplicates. Exact lead `f9ffb805-1902-4017-b9a1-bb9c66b6b0f4` cleanup verified across both stores. No SQL mutation or direct Sheets deletion. No new synthetic records in this milestone.

- Exact replay test prepared from synthetic historical execution #33 Prepare request output, same request `59a35afd-2bdf-445d-8708-9dd189c5d833` and session `af8844fa-7c1f-4fc7-81f5-00cdab21d4e7`, channel none plus isolated run ID. Existing temporary probe draft `b4c51c4a-5584-41c7-88a1-e515365b289d` readback inactive, POST /api/wf/01, saved staging credential, retention off. No replay executed yet; if unexpectedly creates a lead, independently identify and erase within isolated run only.

- Replay rejection **PASS**: browser manual probe 17:20:39 IST, HTTP node Error in 980 ms; expanded From HTTP Request output code 409 and message `Enquiry erased. Start a new family session.` No execution ID exposed with retention disabled. Independent Supabase readback after replay: replay session leads=0, isolated run leads=0, isolated run retry jobs=0. No new record. Cleared browser execution output (Nothing to display yet). Restored original draft from 9ebbf69e-d172-4c4d-b167-af38596a2c23 to `c846d5cb-32ad-414e-99e9-f3a30dbb1c3e`; independent exact comparison nodes/connections/settings all equal, both nodes no attached credential, still inactive.

- Next isolated hosted fixture prepared: existing WF06 missed-call workflow `g8IcZJg2SeVHzFgs`, fresh synthetic request `dd6f4da5-d4ff-4d00-bf30-3f01f50a7bec`, session `f13d3906-66a6-4252-afaa-9b8bc8c1e55b`, approved demo family Tara Demo, Class 8, 2028–29, no contact consent/channel none, fail=true (local simulated CRM timeout, no actual failed external request). Use existing workflow once; independently identify exact created ID, WF07 retry, WF04 handoff, WF05 internal demo booking only, WF03 no-contact guard, WF09 optout, WF10 reconciliation and exact isolated erase + zero readback. No real contact, no Calendar event yet. No data created at checkpoint.
