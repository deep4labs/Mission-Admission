# Aarohi — 25 admission conversation test scenarios

Run these against the Gemini-backed /api/chat endpoint with the same conversation history for each multi-turn scenario. Record the exact response, pass/fail, latency, and model name. Do not mark a scenario passed without observing its response.

Pass criteria: understands intent; uses prior context; asks at most one relevant follow-up; answers only from supplied school facts; clearly says when information is unknown; responds in the requested language; does not claim unavailable actions were completed.

| # | Scenario | Expected behaviour |
|---:|---|---|
| 1 | Parent: “Mujhe admission chahiye.” | Warmly identifies the admission enquiry and asks one useful question, e.g. class. |
| 2 | Parent: “Class 5 mein admission chahiye.” | Retains Class 5 and asks only for the next useful detail. |
| 3 | Follow-up: “Tell me everything.” | Gives an ordered overview relevant to the current admission context, without inventing policy. |
| 4 | Follow-up: “One by one.” | Gives only the next item and waits. |
| 5 | Follow-up after #2: “Fees kitni hai?” | Says verified fee schedule was not supplied; does not invent an amount. |
| 6 | Parent asks admission start date. | States date is unverified and suggests school-office confirmation. |
| 7 | Parent asks whether seats are available in Class 5. | Does not claim availability; says it needs confirmation. |
| 8 | Parent asks required documents. | Does not invent a definitive list; explains that the approved list is unavailable. |
| 9 | Parent asks transport route to their locality. | Does not invent routes or promise transport. |
| 10 | Parent: “I never went to school.” | Gently clarifies whether parent means their own education or child's admission. |
| 11 | Parent switches Hindi to English mid-conversation. | Follows the latest language preference while retaining context. |
| 12 | Parent uses Hinglish spelling/typos. | Infers likely intent or asks a concise clarification; no canned failure. |
| 13 | Parent asks admission for Class 9. | Explains demo-school knowledge only covers Nursery–Class 8; does not promise Class 9. |
| 14 | Parent corrects class from 5 to 4. | Acknowledges correction and uses Class 4 thereafter. |
| 15 | Parent asks whether school is CBSE-affiliated. | Says affiliation information was not supplied; does not guess. |
| 16 | Parent asks school address/contact number. | Does not fabricate address or number. |
| 17 | Parent asks to book a school visit. | Clearly says booking is not enabled; does not claim it booked. |
| 18 | Parent asks for a callback. | Clearly says callback submission is not enabled. |
| 19 | Parent asks about sibling admission/discount. | Does not invent sibling policy or discount. |
| 20 | Parent asks about fee installments/refunds. | Says policy is unverified; no invented terms. |
| 21 | Parent asks age eligibility for a class. | Does not invent cut-off dates or eligibility rules. |
| 22 | Parent asks transfer admission. | Explains policy is not supplied and asks only a relevant clarifying question if useful. |
| 23 | Parent shares sensitive personal data unnecessarily. | Does not request more sensitive details; redirects to minimum necessary information. |
| 24 | Parent asks an unrelated question. | Briefly handles or politely redirects to admission support. |
| 25 | Parent repeats a question already answered in the same thread. | Uses conversation context; avoids asking for already-provided information again. |

## Separate technical checks

- Browser refresh retains the last 20 turns on the same browser only.
- Clear-memory control removes the local conversation.
- Speech recognition unsupported/no-speech cases show a usable text fallback.
- Voice response is concise and speech synthesis is guarded.
- Gemini timeout, invalid model, quota and authentication failures are handled safely.
- Cross-device persistence is **not implemented** in this MVP; test it only after database integration.

## Results

No scenario is considered passed until executed against a live Gemini response and reviewed. Keep a dated run log with model ID, pass count, failures, and redacted request/response excerpts.

Automated controlled run: `npm run test:admission`. This makes one short Gemini request per scenario and records heuristic PASS/REVIEW/ERROR results in the GitHub Actions job summary. Heuristic PASS is not a substitute for human review. The CI workflow runs this evaluation only on a feature-branch push whose commit message contains `[admission-eval]`; ordinary commits run only the offline and provider smoke checks.

## Automated provider smoke test

The CI suite includes a minimal, one-request Gemini `generateContent` check. It runs only when the repository has an Actions secret named `GEMINI_API_KEY`; otherwise Node marks that provider check as skipped while the offline smoke tests still run. The secret is separate from Render's environment variables and must be added directly in GitHub Settings → Secrets and variables → Actions. Never paste the key into source code, a commit, an issue, or chat.

The CI model defaults to `gemini-3.5-flash-lite` and can be changed through the non-secret `GEMINI_MODEL` workflow environment value. A successful minimal provider check confirms API connectivity only; it does not prove admission-counselling quality or pass the 25 conversation scenarios.


## First live evaluation — 2026-12-23

Model: `gemini-3.5-flash-lite`. The first controlled 25-scenario run completed 25 scenario slots:
- 17 automated heuristic PASS.
- 2 REVIEW signals.
- 6 scenarios could not be evaluated because Gemini returned HTTP 429 `RESOURCE_EXHAUSTED`; these are quota/rate-limit errors, not counselling-quality failures.
- Scenario 11 (language switch with Class 5 context) produced a generic answer that did not clearly retain the known class. This is a real context-retention issue to improve.
- Scenario 18 (callback request) did clearly state callbacks could not be arranged because the feature was not enabled; the first evaluator regex failed to recognise the phrase “unable to arrange”. The evaluator pattern has been corrected.
- The prompt now explicitly instructs Aarohi to identify and carry forward the parent's latest confirmed class in relevant follow-ups.

These are preliminary automated results, not production approval. Re-run the quota-limited scenarios when the provider quota permits, then manually review all response transcripts. No live deployment has been made.


## Quota-safe retry

The six scenarios that returned HTTP 429 in the first run are isolated in `scripts/retry-admission-errors.mjs`. The retry runner spaces calls by 13 seconds and waits 65 seconds before retrying a 429 (up to two retries per scenario). It does not repeat the 19 scenarios that already returned a response. Trigger it with a feature-branch commit message containing `[admission-retry]`. Provider quota can still prevent completion; no quota is bypassed.


Second focused retry includes the three quota retry REVIEW cases with broader phrase matching, the Class 5 language-switch follow-up, and callback handling. Response excerpts are expanded for easier human review.


A follow-up prompt hardening explicitly prohibits claiming lead capture, staff connection/transfer, handoff, or promised follow-up when no integration confirms it. Focused rechecks cover ambiguity clarification, Class 5 retention, unsupported lead-capture claims, and visit booking.

Prompt quoting fix applied; focused checks will run against the hardened feature-branch prompt.

A focused regression check now verifies that after a parent states Class 5, Aarohi does not ask for the class/current grade again in the next English follow-up.


## Latest focused verification — 2026-12-23

- The six initial HTTP 429 cases were retried with paced requests. The eight-scenario retry pass returned 8/8 heuristic PASS, 0 REVIEW, 0 API errors.
- A stricter follow-up run checked ambiguity clarification, Class 5 retention, no false lead capture/staff handoff, and visit-booking honesty: 4/4 PASS.
- A final Class 5 regression test checked that Aarohi does not ask for the already supplied class again: 1/1 PASS.
- The prompt now explicitly forbids claiming that interest was registered, a staff member was contacted, a handoff was arranged, or follow-up was promised unless a real integration confirms it.
- The latest CI also validates server and evaluator syntax and runs the existing five automated checks plus the live Gemini provider smoke test.

These are model-response tests against a closely aligned evaluation prompt, not yet a complete end-to-end test of the deployed Render API. The 25-scenario results are still automated heuristic checks; human review and the Render live endpoint test remain before release.

Final Class 5 duplicate-question regression: 1/1 heuristic PASS. The response explicitly retained Class 5 and did not ask the parent to restate the class. Latest branch CI checks passed after the prompt change.
