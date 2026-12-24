# अGyan360 Mission School
Synthetic demonstration only. Select a fictional family, use a demo question and open Staff desk to see the journey. No school has approved real admissions information. No external CRM, calendar, messaging or telephony action is enabled.

## Staging
[Open the isolated demo](https://agyan360-mission-school-staging.onrender.com). The initial deployment was approved for staging only. Production is unchanged. The feature branch uses Node 24, an isolated SQLite file on ephemeral storage and a separate synthetic workspace per browser cookie. Staff desk opens only the current workspace. This is a demo affordance, unsuitable for school staff authentication. The older JSON-only instructions in docs apply to the default local mode. Set STAGING_DB to a writable SQLite path to test staging mode locally. The database includes admission_leads and appointments. It is not the original Google Sheet. A service restart or redeploy can reset the free staging filesystem. No real personal data, provider credentials or production access belong here.

Open a new tab in the same browser to inspect the dashboard. Use a private window for an independent workspace. Visit times use IST. The .ics link exports a 30-minute fictional visit without writing to Google Calendar. Automation calls require an independent bearer credential and use an isolated partition. No public n8n routes are enabled by default. The in-app test failure switch skips sync at intake and Retry sync writes the missing CRM row.

## Local run
Use Node 24. From the repository root run

    cd mission-school
    npm run check
    npm test
    npm start

Open http://127.0.0.1:3000 and use the temporary access token printed in the private local terminal for Staff desk. No package installation is needed. A blank server token disables that role on Render. Supply independent random secrets of at least 24 characters using environment variables. Never put them in the browser bundle. Node does not load .env automatically. Use node --env-file=.env apps/api/server.mjs if needed.

## Demo walkthrough
1. Click the Class 5 Hindi question. Ask about fees in English. Verify that Aarohi keeps the grade and admits uncertainty. The default is a rules-based FAQ. The optional Gemini path needs a valid key and model and explicit chat consent.
2. Select Mira Demo and school visit, allow demo email and consent. Submit. Check the time and assignment in Staff desk. Move the lead through the stages. Only simulated activity is recorded.
3. Return to Admissions and resubmit to see duplicate handling. Stop contact and run reminders in the desk. Start a new family and choose Meera Demo to exercise shared-phone rejection. Erase from the original session before switching families if desired.
4. Select Dev Demo, general enquiry, phone permission and simulate timeout. Inspect pending sync, retry twice and simulate reminders. Only the first retry should process the failure. The time jump changes reminder state.
5. Clear chat removes local text. Erase enquiry removes the current demo record and synced mirror. A new family resets the session and leaves the previous record for the staff demo.

The offline HTML uses the same state transitions with local browser storage and an openly simulated staff view. Use a regular browser with storage enabled. It needs no login. It has no Gemini connection. Never enter personal data. Clear browser site data after presenting. offline.py builds the file under /mnt/data on the development host.

See docs/architecture.md, docs/operations.md and n8n/README.md for the integration boundaries.
