import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

const port = 20000 + (process.pid % 20000);
const base = 'http://127.0.0.1:' + port;
let child;

before(async () => {
  child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(port), GEMINI_API_KEY: '' },
    stdio: 'ignore'
  });
  child.once('error', (error) => { throw error; });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('Server exited with code ' + child.exitCode);
    try {
      const response = await fetch(base + '/healthz');
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Server did not become ready within 8 seconds');
});

after(() => {
  if (child && child.exitCode === null) child.kill('SIGTERM');
});

test('health endpoint reports browser-local memory and missing Gemini config', async () => {
  const response = await fetch(base + '/healthz');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    geminiConfigured: false,
    memoryMode: 'browser-local'
  });
});

test('home page exposes the receptionist UI and memory disclosure', async () => {
  const response = await fetch(base);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Mission Admission/);
  assert.match(html, /Clear conversation memory/i);
  assert.match(html, /browser only/i);
});

test('chat endpoint fails safely when Gemini key is not configured', async () => {
  const response = await fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      history: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      sessionId: 'test-session-123',
      language: 'en-IN',
      mode: 'text'
    })
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'Gemini key not configured' });
});

test('unknown routes return 404', async () => {
  const response = await fetch(base + '/not-a-route');
  assert.equal(response.status, 404);
});
