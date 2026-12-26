// Stage 1: single read-only daytime probe of the approved staging endpoint.
// No arbitrary URL, credentials, retries, CRM actions or paid bindings.
const HEALTH_URL = 'https://agyan360-mission-school-staging.onrender.com/healthz';
const CRON = '*/10 2-16 * * *';
export async function pingStaging(fetcher = fetch, logger = console, now = Date.now) {
  const started = now();
  try {
    const response = await fetcher(HEALTH_URL, {
      method: 'GET',
      redirect: 'error',
      headers: { 'Cache-Control': 'no-cache', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(90_000)
    });
    const latencyMs = Math.max(0, now() - started);
    const status = response.status;
    if (status !== 200) {
      logger.error(JSON.stringify({ event: 'aarohi_health_fail', status, latencyMs }));
      return { ok: false, status, latencyMs };
    }
    // Read only the public, non-secret health signal. Never log response body.
    const health = await response.json();
    if (health?.ok !== true || health?.mode !== 'synthetic') {
      logger.error(JSON.stringify({ event: 'aarohi_health_unexpected', status, latencyMs }));
      return { ok: false, status, latencyMs };
    }
    logger.log(JSON.stringify({ event: 'aarohi_health_pass', status, latencyMs }));
    return { ok: true, status, latencyMs };
  } catch (error) {
    const latencyMs = Math.max(0, now() - started);
    logger.error(JSON.stringify({ event: 'aarohi_health_fail', status: null, latencyMs,
      reason: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network_or_invalid_response' }));
    return { ok: false, status: null, latencyMs };
  }
}
export default {
  async scheduled(controller) {
    // Only the configured scheduled event is permitted; there is no public ping route.
    if (controller.cron !== CRON) {
      console.error(JSON.stringify({ event: 'aarohi_unexpected_cron' }));
      throw new Error('Unexpected keep-warm schedule');
    }
    const result = await pingStaging();
    if (!result.ok) throw new Error('Aarohi staging health check failed');
  },
  fetch() { return new Response('Not found', { status: 404 }); }
};
