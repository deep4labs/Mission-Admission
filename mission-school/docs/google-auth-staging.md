# अGyan360 Mission School — Render ↔ Google Sheets identity

Status: **verified on the live free staging service on 24 December 2026**. The one-shot verification created one synthetic lead, read it back, replayed it without a duplicate, updated it, then deleted it and confirmed absence. Render logs recorded a sanitised PASS.

## Protected resources
- Render staging service: `srv-dcmb5se1egvs73dsk5l0`
- Synthetic spreadsheet: `18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU`
- Spreadsheet tab: `Admission_Leads`, exact legacy 26-column schema.
- Production app, original CRM sheet, personal Google Calendar, and unrelated Apps Script projects are out of scope.

The adapter compares SHA-256 against the approved spreadsheet ID, refuses production mode, maps only fictional family selections, and checks both the spreadsheet schema and each write's readback. It has no general Drive API access. `STAGING_SHEET_ID` is stored on Render as a non-secret setting. No Google service identity or credential has yet been provisioned.

## Credential choice
**Recommended for keyless access if Render workspace is Pro or higher:** Google Cloud workload identity federation. Render provides an automatically rotated OIDC token and sets `GOOGLE_APPLICATION_CREDENTIALS`; the app exchanges it for a short-lived access token, impersonates one dedicated staging service account, and requests only the Sheets OAuth scope. Match the exact Render service subject, not the whole workspace. Set these on the staging service only:
- `GCP_WORKLOAD_IDENTITY_PROVIDER`: exact workload identity provider resource name.
- `GCP_SERVICE_ACCOUNT_EMAIL`: dedicated staging service-account address.
- `STAGING_SHEET_ID`: the pinned synthetic file identifier.

This requires Google Cloud IAM project permissions and an eligible Render workspace; do **not** upgrade a plan without approval. No paid service has been authorized.

**Free-plan alternative:** create a dedicated service account in a Google Cloud project with the Google Sheets API enabled, **without project-wide editor or Drive permissions**, then share only the synthetic spreadsheet as Editor to that service account's email. Store the service-account JSON in **Render's staging-only secret environment variable** `STAGING_GOOGLE_ACCOUNT` or named secret file `mission-school-staging-google.json` with `STAGING_GOOGLE_ACCOUNT_FILE=/etc/secrets/mission-school-staging-google.json` (choose one method); never paste it into GitHub, chat, workflows or logs. Rotate and delete the key after the demo. Set `STAGING_SHEET_ID` on staging only. Do not use your personal Google OAuth token.

The app supports either mode, but it cannot create Google Cloud identities through the available Google Drive/Sheets connection. It also cannot extract an OAuth token from your connected Chrome session. Google Cloud setup requires an authorized interactive browser session or a Google Cloud IAM connector. If the first-time Cloud console requires a terms agreement, obtain explicit authorization without starting a billing trial. Do not treat the ordinary Google Sheets connector's successful read/write as proof of Render credentials.

## Acceptance verification (one synthetic lead, not a school family)
Run `npm run verify:google` (which executes `node integrations/verify-render-google.mjs`) once in an authorized staging environment after the identity is installed. On a free Render instance without shell access, a temporary staging start command `npm run verify:google && npm start` can run the test as part of a deployment; confirm the sanitised PASS in logs, then restore the original start command `npm start`. Do not leave the verification command active for future restarts. A verification failure prevents the new instance from starting, so retain the previous live deployment and restore the original start command. It must:
1. Authenticate the dedicated service identity.
2. Create exactly one fictional Class 5 lead on the pinned sheet.
3. Replay the same lead and confirm no duplicate row.
4. Update its status and read it back.
5. Delete the synthetic row and confirm its absence.

The script does not print credentials, spreadsheet content, token values or student details. If a write response or readback fails after the write, the script attempts cleanup using only the generated lead ID. Inspect the isolated synthetic sheet before retrying a failed verification. The program will refuse to run without staging credentials.

## Important limitations
This adapter is not yet invoked automatically by the live parent API. Do not claim automatic CRM synchronization until that application wiring and corresponding error-recovery checks have been deployed and tested. Existing staging SQLite CRM remains the source of the live synthetic demo. The Google sheet experiment is isolated from it. Production must remain untouched.

Documentation:
- https://render.com/docs/oidc
- https://developers.google.com/workspace/guides/create-credentials


## Live verification record
- Render service: `agyan360-mission-school-staging` (free plan), root directory remains `mission-school`.
- Deployment containing the verification hook: `dep-dcmeeuh42hec73ebesv0`.
- Sanitised runtime log: `PASS: staging Sheets identity, synthetic lead readback, duplicate prevention and cleanup verified`.
- The temporary `STAGING_GOOGLE_VERIFY_ON_STARTUP` flag was reset to `false` immediately after the PASS to prevent repeated synthetic writes on restarts.
- The Gemini live smoke remains blocked until a staging-only `GEMINI_API_KEY` is supplied. The service environment currently has no `GEMINI_API_KEY` or `GEMINI_MODEL` entry, so no live Gemini response is claimed.
