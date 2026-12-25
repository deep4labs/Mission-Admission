# CRM automation inspection and staging evidence

Inspection scope: `feature/mission-school-agyan360`, Render staging service `agyan360-mission-school-staging`, existing n8n service, Supabase projects visible to the connected account. Read-only cloud inspection; no actual guardian communications or production changes.

## Existing CRM: preserve, do not rebuild

The API already owns intake validation, request-id replay protection, counsellor handoff, visit booking, complaint categorization, opt-out, retention/erase, reporting and provider sync. The n8n exports are thin authenticated HTTP orchestration over the API, not independent business logic or a second CRM. Keep PostgreSQL as the authority and Sheets as a mirror.

## WF01–WF10 purpose and observed status

All ten repository exports have `active:false`, one webhook/schedule trigger, one Code preparation node, one HTTP Request to `/api/wf/NN`, and a sticky-note fixture. Their individual API routes are the source of behavior.

| Workflow | Actual export purpose / API operation | Evidence & status |
|---|---|---|
| WF01 | Lead intake, `/api/wf/01` → intake | Export + isolated API regression exists; n8n execution not verified |
| WF02 | Aarohi counselling, `/api/wf/02` → chat | Synthetic demo dialogue route; not real guardian CRM messages |
| WF03 | Due reminders, `/api/wf/03` → due | Schedule trigger; API fixture/manual execution only |
| WF04 | Counsellor handoff, `/api/wf/04` → handoff | Synthetic lead assignment; outbound alert simulated |
| WF05 | Visit booking, `/api/wf/05` → book | Local demo slot, no Calendar booking |
| WF06 | Missed call, `/api/wf/06` → call | Normalized sample only; no Exotel/telephony provider |
| WF07 | Retry sync, `/api/wf/07` → retry | API-owned outbox retry; export fixture forces mock failure |
| WF08 | Management report, `/api/wf/08` → report | Demo report from API state |
| WF09 | Stop contact, `/api/wf/09` → optout | API opt-out; not an external messaging provider unsubscribe |
| WF10 | Reconciliation, `/api/wf/10` → reconcile | API reconciliation over local/mirror versions; fixture-only |

**Runtime evidence:** live n8n Render service is running the floating Docker image `n8nio/n8n:latest` (image reported as n8n 3.7.6 in the existing runtime note). Its Postgres-related environment keys are present. Repository workflow exports were authored against target import test 1.123.0; live runtime compatibility is not established. The n8n live database was documented as zero workflows, zero API keys, zero executions. Current Render deployment is live, but no authenticated n8n API session/credential exists to safely import or activate workflows.

**API integration evidence:** Mission School Render service environment key list has no `AUTOMATION_TOKEN`, `N8N_API_KEY`, `SUPABASE_URL`, or `SUPABASE_SECRET_KEY`. It has `N8N_IMPORT_ON_STARTUP`, `N8N_DEMO_API_ORIGIN`, `N8N_API_URL`, and `SUPABASE_SCHOOL_ID` keys only. Environment values are intentionally not exposed in this report. Therefore API-to-live-n8n automation and live Supabase CRM sync are not proven configured.

**Supabase inspection:** connected projects `phwkupxviibbgahnrtae` (Agyan360 Property Comparison) and `lyvqhtjnvbkdnteeddzt` (deep4labs's Project) were inspected read-only. The latter's public schema contains shared-access/property tables, not Mission School CRM leads. Do not attach the school CRM to either project without explicit school staging project confirmation and schema authorization. No Supabase DDL or data mutation performed.

## Free-resource reliability diagnosis

- Render free web services can sleep; in-process 30-second retry and hourly retention timers are not a dependable always-on scheduler. They run only while the service is alive and after a request wakes it. Do not represent them as guaranteed punctual follow-up.
- PostgreSQL store code exists and is required when `MISSION_STORAGE=postgres`, with school/environment binding and transaction locking. Render staging key list has `MISSION_DATABASE_URL`, but this read-only tool returns key names only, not values. Live DB binding cannot be proven here.
- The SQLite staging store is local disk and can be ephemeral on Render redeploy/sleep. Use the dedicated school staging PostgreSQL store, not SQLite/file state, for durability.
- Supabase REST mirror requires a server-only staging secret, and Sheets sync requires a dedicated Google identity + approved staging Sheet. Presence of key names is not proof of successful read/write.
- n8n remains optional orchestration. For free-first reliability, keep business rules and idempotency in the API/Postgres, use a persisted ID-only outbox with independent provider retry and reconciliation, and use n8n only as a scheduler/webhook adapter. A free sleeping service cannot guarantee time-sensitive job delivery; require a separately approved always-on scheduler or explicitly label reminders best-effort.
- The server's existing retry/retention sweeps and outbox are the low-cost fallback while service is awake. No external messaging, email, WhatsApp or notifications were sent during inspection.

## Existing safety controls to preserve

- School-scoped PostgreSQL binding and runtime role validation.
- Session/request UUID replay fingerprints; erased enquiries reject replay with HTTP 409.
- ID-only retry/erase queue entries; provider deletion is checked by readback where supported.
- Retention/erase API path and opt-out state.
- Separate provider outbox targets and reconciliation.
- Synthetic-only tests and no real guardian outbound actions.

## Verification status

- Repository test `tests/workflows.test.mjs`: parses each inactive export and exercises WF01–WF10 against an isolated local demo API; this is not live n8n runtime execution.
- `tests/outbox.test.mjs`, `tests/replay.test.mjs`, `tests/supabase-crm.test.mjs`, `tests/google-crm-integration.test.mjs`: isolated synthetic tests for replay, ID-only deletion retry, provider idempotency and Google/Supabase adapter behavior.
- Local disposable PostgreSQL test `tests/postgres.local.mjs` provisions a fresh local database and is not a test of the live Supabase school database.
- No real messages sent. No paid services activated. Production untouched.
- Remaining gates: bind/verify the authorized school staging Postgres; verify staging Google Sheet sync by synthetic row readback and cleanup; import n8n exports into a disposable matching runtime, test credentials and each workflow, then decide activation; measure retry/retention under sleeping-service scenarios and configure an approved reliable scheduler if punctual delivery is required.
