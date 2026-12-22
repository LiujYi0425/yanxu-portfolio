import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContact, CONTACT_LIMITS } from '../../shared/contact-schema.js';
import { processContact, resetRateLimit } from '../../api/_core.js';
import * as netlifyModule from '../../netlify/functions/contact.mjs';

const netlifyHandler = netlifyModule.default;

function validPayload(overrides = {}) {
  return {
    name: '林小砚',
    email: 'Lin@Example.com',
    topic: 'project',
    message: '你好，想和你聊聊一个品牌官网的设计与开发合作，预计下个月启动。',
    consent: true,
    website: '',
    startedAt: Date.now() - 10_000,
    ...overrides,
  };
}

test('validateContact accepts a well-formed letter and normalises fields', () => {
  const result = validateContact(validPayload());
  assert.equal(result.ok, true);
  assert.equal(result.spam, false);
  assert.deepEqual(result.errors, {});
  assert.equal(result.value.email, 'lin@example.com');
  assert.equal(result.value.name, '林小砚');
});

test('validateContact reports field-level errors', () => {
  const empty = validateContact({});
  assert.equal(empty.ok, false);
  assert.deepEqual(Object.keys(empty.errors).sort(), ['consent', 'email', 'message', 'name', 'topic']);
  assert.equal(empty.errors.name, 'name_required');
  assert.equal(empty.errors.email, 'email_required');
  assert.equal(empty.errors.topic, 'topic_invalid');
  assert.equal(empty.errors.message, 'message_required');
  assert.equal(empty.errors.consent, 'consent_required');

  assert.equal(validateContact(validPayload({ name: 'A' })).errors.name, 'name_length');
  assert.equal(validateContact(validPayload({ name: '字'.repeat(41) })).errors.name, 'name_length');
  assert.equal(validateContact(validPayload({ email: 'not-an-email' })).errors.email, 'email_invalid');
  assert.equal(validateContact(validPayload({ topic: 'unknown' })).errors.topic, 'topic_invalid');
  assert.equal(validateContact(validPayload({ message: '太短了' })).errors.message, 'message_required');
  assert.equal(
    validateContact(validPayload({ message: '字'.repeat(CONTACT_LIMITS.messageMax + 1) })).errors.message,
    'message_length',
  );
  assert.equal(validateContact(validPayload({ consent: false })).errors.consent, 'consent_required');
});

test('honeypot, too-fast and stale submissions are flagged as spam', () => {
  assert.equal(validateContact(validPayload({ website: 'https://spam.example' })).spam, true);
  assert.equal(validateContact(validPayload({ startedAt: Date.now() })).spam, true);
  assert.equal(validateContact(validPayload({ startedAt: Date.now() - 8 * 24 * 3600 * 1000 })).spam, true);
  assert.equal(validateContact(validPayload({ startedAt: undefined })).spam, true);
  assert.equal(validateContact({ name: 'A' }, { checkSpam: false }).spam, false);
});

test('processContact: validation, spam trap, mail config and delivery', async () => {
  resetRateLimit();

  const bad = await processContact(validPayload({ name: 'A' }), { ip: '198.51.100.1', env: {} });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, 'VALIDATION');
  assert.equal(bad.body.errors.name, 'name_length');

  const tooBig = await processContact(
    { message: 'x'.repeat(13_000) },
    { ip: '198.51.100.1', env: {} },
  );
  assert.equal(tooBig.status, 400);
  assert.equal(tooBig.body.code, 'BAD_REQUEST');

  const spam = await processContact(validPayload({ website: 'bot' }), { ip: '198.51.100.2', env: {} });
  assert.equal(spam.status, 200);
  assert.deepEqual(spam.body, { ok: true });

  const unconfigured = await processContact(validPayload(), { ip: '198.51.100.3', env: {} });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.body.code, 'MAIL_NOT_CONFIGURED');

  let captured;
  const env = {
    RESEND_API_KEY: 're_test_key',
    CONTACT_TO_EMAIL: 'owner@example.com',
    CONTACT_FROM_EMAIL: 'PRISM <letters@example.com>',
  };
  const ok = await processContact(validPayload({ email: 'guest@example.com' }), {
    ip: '198.51.100.4',
    env,
    fetchImpl: async (url, init) => {
      captured = { url, init };
      return { ok: true, status: 200 };
    },
  });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, { ok: true, delivered: true });
  assert.equal(captured.url, 'https://api.resend.com/emails');
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers.Authorization, 'Bearer re_test_key');
  const sent = JSON.parse(captured.init.body);
  assert.deepEqual(sent.to, ['owner@example.com']);
  assert.equal(sent.reply_to, 'guest@example.com');
  assert.equal(sent.from, 'PRISM <letters@example.com>');
  assert.match(sent.subject, /林小砚/);
  assert.match(sent.text, /品牌官网/);
  assert.match(sent.html, /林小砚/);

  const failed = await processContact(validPayload(), {
    ip: '198.51.100.5',
    env,
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  assert.equal(failed.status, 502);
  assert.equal(failed.body.code, 'MAIL_FAILED');

  const thrown = await processContact(validPayload(), {
    ip: '198.51.100.6',
    env,
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  assert.equal(thrown.status, 502);
  assert.equal(thrown.body.code, 'MAIL_FAILED');
});

test('processContact rate-limits one IP after five attempts', async () => {
  resetRateLimit();
  const ip = '203.0.113.77';
  for (let i = 0; i < 5; i += 1) {
    const res = await processContact(validPayload(), { ip, env: {} });
    assert.equal(res.status, 503);
  }
  const blocked = await processContact(validPayload(), { ip, env: {} });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.code, 'RATE_LIMITED');
});

test('netlify adapter shares the same contract at /api/contact', async () => {
  resetRateLimit();
  assert.equal(netlifyModule.config.path, '/api/contact');

  const getRes = await netlifyHandler(new Request('https://example.test/api/contact', { method: 'GET' }));
  assert.equal(getRes.status, 405);

  const badJson = await netlifyHandler(
    new Request('https://example.test/api/contact', { method: 'POST', body: '{oops' }),
  );
  assert.equal(badJson.status, 400);

  const validRes = await netlifyHandler(
    new Request('https://example.test/api/contact', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-nf-client-connection-ip': '192.0.2.44',
      },
      body: JSON.stringify(validPayload()),
    }),
  );
  // No RESEND_API_KEY in the test environment → graceful "not configured"
  assert.equal(validRes.status, 503);
  assert.equal((await validRes.json()).code, 'MAIL_NOT_CONFIGURED');
});
