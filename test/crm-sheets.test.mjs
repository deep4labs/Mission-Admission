import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLead, sheetsConfig } from '../crm-sheets.mjs';

test('requires secure Google service account and target sheet config', () => {
  assert.throws(() => sheetsConfig({}), /missing GOOGLE_SERVICE_ACCOUNT_EMAIL/);
  const config = sheetsConfig({
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'crm@example.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'key\\nline',
    GOOGLE_SHEETS_SPREADSHEET_ID: 'sheet-id'
  });
  assert.equal(config.key, 'key\nline');
  assert.equal(config.range, 'Leads!A:H');
});

test('normalizes a lead and constrains user supplied fields', () => {
  const lead = normalizeLead({ name: ' Parent ', phone: '+91 98765 43210', class: 'Class 4', enquiry: 'Fees' });
  assert.equal(lead.name, 'Parent');
  assert.equal(lead.class, 'Class 4');
  assert.equal(lead.source, 'Aarohi Mission School demo');
  assert.ok(lead.createdAt);
  assert.throws(() => normalizeLead({ enquiry: 'hello' }), /name or contact detail/);
  assert.throws(() => normalizeLead({ phone: '123' }), /Invalid phone/);
  assert.throws(() => normalizeLead({ email: 'bad' }), /Invalid email/);
});
