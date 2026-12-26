# Aarohi — Stage 1 staging-only keep-warm Worker

Baseline: `3f3f2bc086ce174725e946a90bef6704d35f09a6`; staging deploy `dep-dcnqppnlk1mc73cv5m60`. Prior rollback targets `5c6874e`, `f9e2ed7`. This code does not require or trigger a Render deployment. It does not change app code, CRM, secrets or production. The existing `/healthz` endpoint checks staging PostgreSQL readiness; no new endpoint is necessary.

Cron `*/10 2-16 * * *` UTC = 07:30 to 22:20 IST, 90 scheduled probes/day. The last ping may keep the service active until about 22:35 IST. Approximate scheduled awake window 15h05min/day, ~467h35min in a 31-day month, leaving ~282h25min from the shared 750-hour Render allowance for all other free web services, before any out-of-window traffic. Other services must not receive keep-warm traffic. Render's actual measured workspace free hours must be checked regularly. The free tier does not guarantee uninterrupted availability.

Deploy on Cloudflare Workers Free, using the existing account with authorized access. No DNS route, no paid binding, no secret. Only the cron trigger may issue a GET to one fixed staging endpoint. Logs contain status, timing and safe failure category only. No retry loop. No HTTP route triggers a ping. Roll back by deleting/disabling this Worker cron schedule (do not delete other resources). Cloudflare cron propagation may take up to 15 minutes. To accept, confirm at least 30 minutes of consecutive scheduled pings, no human page requests during the window, then one measured staged page load; report actual response time and health. Do not release or begin Stage 2 without owner instruction.

Local validation: `node --test keepwarm.test.mjs` and `node --check keepwarm.mjs`.
