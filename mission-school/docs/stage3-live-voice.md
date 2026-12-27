# Aarohi Stage 3 — isolated Live voice candidate

**Release gate: HOLD.** This is an operator-only synthetic-development candidate,
not a public parent voice service. Stage 2 baseline: d2d2fcd7b03842317288241b4679de1c978d8002.
Live staging previously verified at 3f3f2bc086ce174725e946a90bef6704d35f09a6;
do not change staging or its configuration. Existing browser voice and text remain
available. Main, development, PR #3 and PR #4 remain protected.

## Implementation and safeguards

- The existing primary mic is the sole new Live start/stop action. No automatic
  reconnect, session resumption or microphone restart. Existing settings and
  legacy browser voice are preserved; broader visual cleanup belongs to Stage 4.
- Browser activation is separately OFF by default (GEMINI_LIVE_BROWSER_ENABLED).
  The Stage 2 free-tier attestation, model, exact origin and operator gates remain
  required. Three affirmative consents and a short-lived, one-use operator
  pairing grant are necessary. Pair creation/status never activates microphone or
  mints a provider token. Operator approves the identifier via the local CLI
  integrations/approve-live-pair.mjs using an already configured server-side
  secret. Do not put that secret in JavaScript, browser storage, links or logs.
  The operator CLI uses a local loopback URL only; staging would require a
  separately reviewed secure operator process. Pairing code is not authorization.
- After deliberate mic click, the controller requests a constrained one-use
  ephemeral token, establishes the authorized provider WebSocket, waits for
  setup acknowledgement, then requests browser microphone permission. The
  permanent API key is never sent to the client. The browser has only the
  ephemeral token necessary to open the authorized Live session.
- AudioWorklet emits 16kHz 16-bit mono PCM; received 24kHz PCM is played via
  Web Audio. Provider interruption cancels the current and queued playback,
  while capture remains open for deliberate conversational barge-in.
- Stop, consent withdrawal, mute, typing, language change, navigation, page
  hide, network errors and provider/quota errors close local capture, playback,
  socket and timers before the best-effort server stop. No raw audio or Live
  transcript is persisted or written to CRM. No provider tool calls enabled.
  A provider transcription indicating stop or likely sensitive information
  closes the session; this is not an independent raw-audio safety filter.
- The always-visible staff disclosure explicitly states live transfer is
  unavailable. Text chat remains available after failure.
- Direct provider connections cannot be remotely revoked by the application's
  stop route. The browser closes the actual connection; the server refuses
  new grants/tokens for the stopped ID. A short-lived token is bounded, not a
  substitute for a revocation mechanism.

## Tests and limits

Baseline: 500/500 local tests. Added gateway, worklet, controller, and existing
parent flow regression cases without removing or weakening previous tests.
Mocked speech and provider tests cover permission denial, stale async responses,
quota/network/slow socket, interruption, repeated start, exact token/config,
pairing, synthetic consent, cleanup and text fallback. Actual provider
availability/limits, performance and spoken response intelligence are **NOT
VERIFIED**: the Stage 2 real provider credential gate remains pending. The
Stage 2 text fallback blind set was 15/30 strict, not 95%. Local mocked media
does not verify physical Android hardware, acoustics/noise or actual Google
speech. No real personal data, provider calls or external CRM actions used.
Provider audio can already have been transmitted before a speech-transcript
safety detection. A model may hallucinate in audio before a text check; this
candidate must remain disabled pending actual provider safety evaluation.

No deployment, code merge, protected ref changes, new paid services or live
environment changes authorized by this stage. Rollback for the isolated
candidate is its Stage 2 parent. Live rollback targets remain 5c6874e/f9e2ed7.
Before release: approved free account attestation, exact CI run, safe operator
activation, fresh synthetic real provider benchmark with zero false school
facts, explicit physical Android Chrome test and slow-network/acoustic tests.

### Local evidence

Final syntax check: PASS. Full existing and new test suite: **521 passed,
0 failed, 0 skipped, 0 cancelled** (21 added above the Stage 2 baseline).
Local Chromium 158 headless responsive inspection: 320×640, 375×812,
390×844, 768×1024 and 1440×900; one fully visible primary mic, no horizontal
overflow, consent settings OFF on initial load, no script errors. Actual
local Chromium using fake device/media and intercepted provider WebSocket:
390×844 and 1440×900 each emitted PCM frames; interruption cancelled both
queued playback sources, explicit stop closed the socket and stopped the
microphone, and subsequent text fallback did not re-open voice.
390×844 permission-denial test made one permission request, closed the
socket, emitted zero PCM audio frames, then switched to text. No permanent
test credential was included in browser headers. This test is simulated
provider/browser-media evidence, not real provider or real Android evidence.
