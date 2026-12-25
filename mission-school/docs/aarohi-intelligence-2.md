# Aarohi Intelligence 2.0 — controlled synthetic staging

Base: `51d36f783c8f1c44d1e4f1b573b68b3144838991`. The previous Render deploy failed to update, but its queued retry became live. `/healthz` matched the base revision with `storage: postgres`. The baseline passed all 354 tests, 9 local PostgreSQL tests, the live admission/visit/duplicate/opt-out/correction/complaint/erasure smoke, and an independent synthetic follow-up with contact disabled. PostgreSQL and the pinned staging Sheet both contained the corrected complaint and then no matching record after deletion. Both exact and fresh-ID replay returned HTTP 409. No production resources were modified.

## Implementation

- `situational-reasoning.mjs` creates a bounded pragmatic frame from the current turn and prior non-personal context: communicative act, explicit priorities, urgency, positive focus after negation/correction, time pressure, indirect visit/follow-up, staff referral, and open/paused conversational posture. It composes practical answers with the existing approved/pending knowledge catalogue. No new school facts or guarantees are introduced.
- `conversation-state.mjs` versions the structured state and applies the latest turn to the previous bounded child slots. This prevents overlapping history replay from moving an old grade to the wrong child when the 20-message window rolls. Up to four anonymous child slots, explicit corrections, tentative answers, sequential class information and group academic-year references are supported. Ambiguous child pronouns prompt one clarification; no gender or name is inferred.
- `reception.mjs` integrates the pragmatic layer with existing intent recognition, FAQ retrieval and privacy/urgency guards; the explicit negation path cannot create a request. Referral buttons only offer a **demo form**, never save or schedule anything without separate storage consent. Adult synthetic Gemini eligibility and grounded prefix selection are unchanged.
- `dialogue-policy.mjs` counts bounded failed repairs independently of language; after repeated repair, offers a demo human-assistance option rather than endlessly asking. `app.js` retains only the bounded enum/slot context with the existing optional tab memory; clearing the chat still resets it. No database schema or queue changes.
- `tests/intelligence-2.test.mjs` tests 51 additional cases including indirect and multi-turn Hindi/Hinglish/English requests, social and emotional responses, urgent vs general safety, no assumed booking, correction, ambiguity, switching children, bounded rolling history, privacy, and API consent isolation. The whole suite passed 405/405 locally. Authored tests are regression evidence, not a blinded human intelligence benchmark.

## Acceptance commands

```sh
npm ci --no-audit --no-fund
npm run check
npm test
npm run test:postgres # disposable local PostgreSQL binaries required
# Only execute deliberately against staging, with the exact deployed SHA.
node --use-env-proxy integrations/verify-intelligence.mjs <12-character-live-revision> dialogue
node --use-env-proxy integrations/verify-live-reception.mjs <12-character-live-revision> all
```

The optional `verify-intelligence.mjs <sha> followup` phase requires a private mode-0600 checkpoint path in `AAROHI_FOLLOWUP_CHECKPOINT`; verify only that matching synthetic record in PostgreSQL and Sheets, and run `cleanup` in the same session afterward. Never print checkpoint contents or credentials. No real callback, staff transfer or contact is performed.

## Boundaries

This is compositional local language heuristics, not a general-purpose reasoning model or proof of human-level intelligence. It cannot infer every novel indirect request, authenticate or notify real staff, or answer unapproved school-specific policies. Child memory is conversation-only; the existing consented CRM form remains one enquiry at a time. Native voice accuracy and real-guardian quality still need operator testing. Free service sleep limits continuous queue processing. Keep the pilot synthetic, adult-only and staging-only. Rollback to the verified base `51d36f783c8f1c44d1e4f1b573b68b3144838991` using Render deploy history or a new revert commit on the feature branch. No migration rollback required.
