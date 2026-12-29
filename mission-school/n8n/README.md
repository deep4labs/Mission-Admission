# अGyan360 demo workflows

> **29 December 2026 checkpoint:** the ten Aarohi workflows already exist in the
> authenticated agyan24x7 n8n Cloud workspace, all unpublished. Do not import
> them again or enable the separate Render n8n importer. See
> [WF01–WF10 continuation evidence](../docs/wf01-wf10-checkpoint.md).

Target import test version n8n 1.123.0 in an isolated disposable environment. Runtime import and node compatibility are unverified. Do not expose the test instance. Run a separately maintained n8n service with persistent storage and protected credentials for any later deployment.

For a disposable new runtime only, import each JSON independently as inactive. For the existing cloud workspace, configure the already-created workflows in place. Replace demo.invalid with the approved demo HTTPS origin. Configure outgoing HTTP Header Auth with Authorization and Bearer followed by the server AUTOMATION_TOKEN. Use a different incoming Header Auth credential for each webhook. Do not publish these endpoints to browsers. Test using the sticky note JSON and a fresh UUID per operation. Reuse that UUID only for the same retry. For 03, 07 and 10 execute manually in test mode. Failed API calls retry once and stop. The checked-in HTTP timeout is 120 seconds to accommodate the confirmed staging cold start behavior. Review failures without recording payloads.

|WF|Exercise|Expected|
|---|---|---|
|01|Submit then replay|Same demo lead ID|
|02|Submit Hindi history|Class 5 answer|
|03|Use a due fixture|One eligible reminder|
|04|Use 01 ID and same session|Assignment and simulated alert|
|05|Use 01 ID and free /api/options slot|Local appointment|
|06|Send normalized sample|Missed call record|
|07|Use 01 with fail true|Mock sync repair|
|08|Run after intake|Counts and simulated activity|
|09|Use 01 ID|No further contact|
|10|Remove a mirror entry in an isolated test fixture|Queue mismatch|

The API owns validation and all business rules. WF09 only stops contact. Erasure and retention are separate server actions. WF10 compares local versions only. The automated test parses exports, runs preparation code and exercises API examples. It cannot establish actual importability.


## Historical separate Render n8n runtime status (24 December 2026)

The existing free Render n8n service is `https://n8n-service-tztm.onrender.com` and its current image reports n8n **3.7.6**. The workflow exports above were authored against a target import test of **1.123.0**. They have **not** been imported into the live 3.7.6 runtime. The live n8n Postgres database currently reports zero workflows, zero API keys and zero executions. Do not claim workflow execution or activate these exports until node compatibility has been tested against a disposable copy of the current runtime and an authenticated n8n API session is available. The 10 exported examples are tested against the demo API by repository regression tests only; this is not n8n execution.


The Mission School staging API currently has no `AUTOMATION_TOKEN` environment variable, and the live n8n database has zero credentials. The workflow exports require a dedicated staging-only Bearer token in an n8n HTTP Header Auth credential. Do not reuse a production token or place a token in a workflow JSON. Until an authenticated n8n API session is available to create the credential and import compatible workflow versions, the live workflows remain unconfigured.


## Opt-in staging import

The Mission School API includes a staging-only importer. It reads the ten JSON exports, replaces the placeholder API host with the approved staging origin, and creates missing workflows through the n8n public API. It never activates workflows or creates credentials. To enable it, create an n8n API key in **Instance settings → n8n API** with only workflow read/create access, add it to the Mission School Render service as the secret `N8N_API_KEY`, set `N8N_IMPORT_ON_STARTUP=true`, and deploy. The importer is idempotent by workflow name and uses the n8n API idempotency header. It is disabled by default.

Before activation, create the credentials in the n8n UI: one outgoing HTTP Header Auth credential using the staging API's `AUTOMATION_TOKEN` secret (Authorization: `Bearer <token>`), plus a separate incoming Header Auth credential for each webhook. Do not paste API keys or tokens into chat or workflow JSON. The app's importer does not create credentials or activate flows. Import compatibility with the live 3.7.6 instance must be verified before activation; the exports were authored for target 1.123.0.
