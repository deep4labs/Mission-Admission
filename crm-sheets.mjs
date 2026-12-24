import { createSign } from 'node:crypto';

const required = ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', 'GOOGLE_SHEETS_SPREADSHEET_ID'];
export function sheetsConfig(env = process.env) {
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length) throw new Error('Google Sheets CRM is not configured: missing ' + missing.join(', '));
  return {
    email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL.trim(),
    key: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n'),
    spreadsheetId: env.GOOGLE_SHEETS_SPREADSHEET_ID.trim(),
    range: env.GOOGLE_SHEETS_RANGE || 'Leads!A:H'
  };
}
export function normalizeLead(input = {}) {
  const text = value => typeof value === 'string' ? value.trim().slice(0, 500) : '';
  const lead = {
    createdAt: new Date().toISOString(),
    name: text(input.name),
    phone: text(input.phone),
    email: text(input.email),
    class: text(input.class),
    language: text(input.language),
    enquiry: text(input.enquiry),
    source: 'Aarohi Mission School demo'
  };
  if (!lead.name && !lead.phone && !lead.email) throw new Error('Please provide a name or contact detail to save this enquiry.');
  if (lead.phone && !/^[+0-9() .-]{7,25}$/.test(lead.phone)) throw new Error('Invalid phone number format.');
  if (lead.email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(lead.email)) throw new Error('Invalid email format.');
  return lead;
}
async function accessToken(config) {
  const now = Math.floor(Date.now() / 1000);
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({
    iss: config.email, scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  });
  const signer = createSign('RSA-SHA256'); signer.update(unsigned); signer.end();
  const assertion = unsigned + '.' + signer.sign(config.key, 'base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Google OAuth token exchange failed (' + response.status + ').');
  const data = await response.json();
  if (!data.access_token) throw new Error('Google OAuth did not return an access token.');
  return data.access_token;
}
export async function appendLead(input, env = process.env) {
  const lead = normalizeLead(input);
  const config = sheetsConfig(env);
  const token = await accessToken(config);
  const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(config.spreadsheetId) +
    '/values/' + encodeURIComponent(config.range) + ':append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS';
  const response = await fetch(url, {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ values: [[lead.createdAt, lead.name, lead.phone, lead.email, lead.class, lead.language, lead.enquiry, lead.source]] }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Google Sheets CRM append failed (' + response.status + ').');
  const result = await response.json();
  return { saved: true, updatedRange: result.updates?.updatedRange || null };
}
