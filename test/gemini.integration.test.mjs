import { test } from 'node:test';
import assert from 'node:assert/strict';

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

test('Gemini generateContent responds to a minimal smoke prompt', {
  skip: !apiKey && 'Set GEMINI_API_KEY in the CI secret store to enable the live provider check'
}, async () => {
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with exactly AAROHI_OK.' }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 16 }
      }),
      signal: AbortSignal.timeout(20000)
    }
  );

  const payload = await response.json().catch(() => ({}));
  assert.equal(
    response.ok,
    true,
    'Gemini HTTP ' + response.status + ': ' +
      (payload.error?.status || payload.error?.message || 'No provider diagnostic')
  );
  const reply = payload.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '').join('').trim();
  assert.ok(reply, 'Gemini returned no text candidate');
  assert.match(reply, /AAROHI_OK/i);
});
