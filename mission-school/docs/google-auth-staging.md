# अGyan360 Mission School — Render ↔ Google Sheets identity

Status: **code and mock tests verified; real Render-to-Google authentication NOT yet verified**.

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

**Free-plan alternative:** create a dedicated service account in a Google Cloud project with the Google Sheets API enabled, **without project-wide editor or Drive permissions**, then share only the synthetic spreadsheet as Editor to that service account's email. Store the service-account JSON in **Render's staging-only secret environment variable** `STAGING_GOOGLE_ACCOUNT`; never paste it into GitHub, chat, workflows or logs. Rotate and delete the key after the demo. Set `STAGING_SHEET_ID` on staging only. Do not use your personal Google OAuth token.

The app supports either mode, but it cannot create Google Cloud identities through the available Google Drive/Sheets connection. It also cannot extract an OAuth token from your connected Chrome session. Browser tabs in Chat are read-only; Google Cloud setup requires an authorized interactive Work session or a Google Cloud IAM connector. Do not treat the ordinary Google Sheets connector's successful read/write as proof of Render credentials.

## Acceptance verification (one synthetic lead, not a school family)
Run `node integrations/verify-render-google.mjs` once in an authorized staging environment after the identity is installed. It must:
1. Authenticate the dedicated service identity.
2. Create exactly one fictional Class 5 lead on the pinned sheet.
3. Replay the same lead and confirm no duplicate row.
4. Update its status and read it back.
5. Delete the synthetic row and confirm its absence.

The script does not print credentials, spreadsheet content, token values or student details. On a failed write, inspect and clean up the synthetic sheet before repeating the test. The program will refuse to run without staging credentials.

## Important limitations
This adapter is not yet invoked automatically by the live parent API. Do not claim automatic CRM synchronization until that application wiring and corresponding error-recovery checks have been deployed and tested. Existing staging SQLite CRM remains the source of the live synthetic demo. The Google sheet experiment is isolated from it. Production must remain untouched.

Documentation:
- https://render.com/docs/oidc
- https://developers.google.com/workspace/guides/create-credentials
