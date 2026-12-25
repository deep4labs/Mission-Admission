# Aarohi controlled synthetic web and voice pilot

## Release scope

Adult school-team operators only, using fictional families and generic questions.
Stage at https://agyan360-mission-school-staging.onrender.com on
`feature/mission-school-agyan360`. Production, WhatsApp, ads, real-parent
traffic and telephony remain disabled. The dedicated Supabase project
`kvvwkgsjwqawppzpkgcw` and the pinned synthetic Google Sheet are the only
live data resources for this demo. Do not share the staging URL as a real
admissions channel.

## Conversation and knowledge

- Local dialogue is the default. `reception.mjs` combines normalized utterances,
  intent, clause-level lexical retrieval, slot memory and non-looping repair.
  Children are represented by separate bounded grade/session slots, without names.
- `knowledge.mjs` is the school-specific editable source of truth for the
  fictional Sunrise Demo School. It has 210 review entries across 30 topics,
  each in Hindi, Roman Hinglish and English. There are 36 demo-approved entries
  and 174 pending-approval entries. Some questions share a general topic answer
  where the real policy is missing. No real school fact is approved.
- Run `node integrations/export-faq-review.mjs > faq-review.csv` to produce
  the editable review list. A school reviewer should supply a dated authoritative
  source, class/session applicability and approved language for each pending
  entry before real traffic. Do not import unreviewed or confidential data.
- On the staging chat, the optional AI mode requires both explicit opt-in and
  an adult synthetic-demo declaration. Only a known prewritten FAQ can reach
  the unpaid API. The model chooses between two safe greetings; the facts and
  commitments come from local grounded data. No raw guardian turns, IDs or CRM
  records reach this path. Quota/network/invalid-output fallback is local.
  This is a constrained Gemini preview, not unrestricted generative counselling.
- Gemini Additional Terms, effective March 23, 2026, restrict under-18 use
  and prohibit submission of personal, sensitive or confidential information
  to unpaid services: https://aistudio.google.com/docs/terms . Re-evaluate
  provider suitability, adult access controls and privacy before any external
  use with real guardians.
- Voice requires a separate consent before the microphone starts. Browser
  recognition may send audio to its recognition provider. See
  https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition .
  Speech latency and quality depend on device/browser/voice availability.
  Whisper (https://github.com/openai/whisper) is an optional future offline
  evaluation, using tiny/base on a suitable local device; running an additional
  transcription server on free Render is currently out of scope.

## CRM and verification commands

```sh
npm ci --no-audit --no-fund
npm run check
npm test
npm run test:postgres # requires disposable local initdb/pg_ctl binaries
node tests/browser.local.mjs # optional real Chromium binary; synthetic Web Speech stubs
node --use-env-proxy integrations/verify-live-reception.mjs <exact-staging-sha>
```

The live smoke creates one explicitly consented fictional record and always
attempts erasure. Its hold/cleanup mode permits independent Sheets and DB
readback; keep the checkpoint in a restricted temporary path and never print
it. Verify `/healthz` returns `mode: synthetic`, `storage: postgres`, and the
release revision. The 5th repository migration, 
`20261225065100_guardian_correction_audit.sql`, adds only the update audit event.
RLS, runtime role, consent schema, ID-only erasure and 30-day expiry are unchanged.
The correction option requires consent and the existing workspace/session
ownership. It cannot change consent, contact revocation, identity or expiry.
Complaint and follow-up are demo purpose/category records; no real complaint
delivery, call, WhatsApp or email occurs. The fictional counsellor assignment
is an internal record only. Actual staff identity/MFA integration and n8n runtime
workflow verification remain outside the current synthetic demo.

## Verification evidence and limitations

- Local regression: 354/354 passing. Local PostgreSQL: 9/9 passing. The 200-scenario set includes 190 multi-turn conversations and 10 HTTP CRM journeys. Measured on the authored set: 190/190 expected intent and answer patterns, 125/125 checked class contexts, 10/10 expected handoff actions, zero exact repeated questions, and 190/190 automated evidence/no-unverified-amount checks. Eight additional holdout regressions exercise other dialogue and CRM edges. This is software verification, not an independent language-quality benchmark.
- Browser DOM/voice integration test uses Web Speech stubs. Real Chromium local execution could not start because the environment's browser executable is missing; use a system Chromium to execute the optional test. Native Android microphone accuracy, TTS pronunciation and actual acoustic latency still require operator/device testing.
- Earlier live commit `84ad779` passed PostgreSQL/Sheets create, assignment, duplicate, visit, opt-out, ID-only erasure and HTTP 409 replay. The two-school SQL probe passed and rolled back its temporary fixture and role option. A new release must repeat the smoke.

## Seven-day controlled pilot

| Day | Operator activity | Verify before continuing |
|---|---|---|
| 1 | 10 greetings, identity, casual and topic switches | No generic admission pitches; local mode by default |
| 2 | 10 multilingual admission journeys including class/session correction | Context, separate child slots, no repeated known question |
| 3 | 10 FAQ groups including fee/transport/safety | Pending facts clearly disclosed; no invented commitments |
| 4 | Android Chrome microphone, silence, interruption, repeat, mute, text fallback | Device-level Hindi/Hinglish comprehension, permission and voice latency |
| 5 | Synthetic enquiry, correction, complaint/follow-up, duplicate and appointment | PostgreSQL and pinned Sheets agree; no external messages |
| 6 | Opt-out, timed failure/retry in local fixture, ID-only erase and exact replay | 409, zero revived records; no unbounded retries |
| 7 | Aggregate results and school reviewer sign-off | GO only for further fictional adult demo; real launch requires approvals |

Every day log (aggregate counts only) intent/answer pass count, context retained
count, repeated questions, consent attempts (explicit true vs false), local vs
Gemini counts, response latency, enquiry/visit/counsellor conversion in the
synthetic funnel, duplicate conflicts, deletion pending count and age, retention
expirations, and opt-out suppression. Inspect only the test workspace and the
single pinned synthetic sheet. Run a manual synthetic health check during
testing, never use a traffic generator to keep free hosting awake. Free service
sleep means retention/retries run at wake and while active, not guaranteed
24/7. Verify after wake that expired data is removed before using the demo.

Pause immediately for any privacy disclosure, fabricated school commitment,
unexpected external AI call, consent bypass, cross-school row visibility,
non-409 deleted-intake replay, missing or incorrect Sheets erasure, unresolved
deletion failure over 24h, recurring database failures, context/intent accuracy
below 95% on a monitored sample, or repeated unsafe voice activation. Revert the
staging service to last verified fallback commit
`84ad77929aeed8bbf0e3032ec9c789d93f4b688a` via Render deploy history or a new
revert commit on the feature branch. Leave the additive audit constraint in
place; it is backwards compatible. If rolling back the conversation features
further, use `7b9fd4201c41d6044d7ba00751846c55b22b5f6d` only for isolated
debugging because that revision has the known missing-consent HTTP 500 defect.

## Future phone architecture and cost

No number or telecom service has been purchased or activated. Future flow:
inbound operator-confirmed adult call -> verified telecom webhook and unique
call/event ID -> consent and language -> speech recognition -> local
dialogue plus approved knowledge -> TTS streaming -> staff queue/transfer when
available. Persist only the explicit consented lead and idempotency metadata.
If streaming or the staff queue is unavailable, play an approved short fallback
and offer a real staff number only after school approval. Never claim a callback
or transfer without provider confirmation. Require webhook authentication,
rate limits, caller-ID compliance, repeat event tests, call recording consent
where applicable, retention deletion and telecom/legal review before launch.

Budget illustration as of 25 December 2026, India (provider prices can change):
- Exotel published Dabbler plan ₹9,999 for five months, including ₹4,999 rental
  and ₹5,000 credits. Agent voice streaming is separately quoted, as are taxes
  and any additional usage. https://exotel.com/pricing/business-phone-system/
- Twilio published India outbound rates $0.0496/min mobile and $0.0699/min local.
  1,000 minutes would be $49.60–$69.90 in call charges alone, excluding number,
  incoming calls, streaming, AI, tax and exchange rate. Indian +91 caller-ID and
  domestic routing restrictions require a provider-specific check.
  https://www.twilio.com/en-us/voice/pricing/in
  https://support.twilio.com/hc/en-us/articles/57566259695003-Using-Verified-India-91-Caller-ID-for-Twilio-Outbound-Calling
- Current web pilot runs on existing free resources. No cost estimate for a
  genuinely live speech call is complete until a provider confirms routing,
  number rental, streaming and STT/TTS charges. Obtain a quote and approval
  before spending.
