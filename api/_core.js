import { validateContact } from '../shared/contact-schema.js';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;
const MAX_BODY_CHARS = 12000;
const TOPIC_LABELS = {
  work: 'Commission & licensing',
  project: 'Project collaboration',
  hello: 'Just saying hi',
  press: 'Press / sharing',
};

/** In-memory, best-effort rate limiting (per warm serverless instance). */
const hits = new Map();

export function resetRateLimit() {
  hits.clear();
}

function isRateLimited(ip, now = Date.now()) {
  if (hits.size > 5000) hits.clear();
  const cutoff = now - RATE_WINDOW_MS;
  const recent = (hits.get(ip) ?? []).filter((t) => t > cutoff);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailText(value) {
  const label = TOPIC_LABELS[value.topic] ?? value.topic;
  return [
    'New letter from the portfolio',
    '',
    `Name:    ${value.name}`,
    `Email:   ${value.email}`,
    `Topic:   ${label}`,
    '',
    'Message:',
    value.message,
  ].join('\n');
}

function buildEmailHtml(value) {
  const label = TOPIC_LABELS[value.topic] ?? value.topic;
  return `
  <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#f4f6ff;background:#0a0e22;padding:28px;border-radius:16px">
    <p style="margin:0 0 16px;letter-spacing:.18em;font-size:11px;text-transform:uppercase;color:#9aa3c6">PRISM · Portfolio letter</p>
    <h2 style="margin:0 0 20px;font-size:24px;font-weight:600">${escapeHtml(label)}</h2>
    <p style="margin:0 0 6px"><strong>From</strong> ${escapeHtml(value.name)} &lt;${escapeHtml(value.email)}&gt;</p>
    <hr style="border:none;border-top:1px solid rgba(244,246,255,.2);margin:18px 0" />
    <p style="white-space:pre-wrap;line-height:1.8;margin:0">${escapeHtml(value.message)}</p>
  </div>`.trim();
}

/**
 * Core contact pipeline used by both Vercel and Netlify adapters.
 * Returns a plain { status, body } pair so adapters stay tiny and testable.
 */
export async function processContact(payload, meta = {}) {
  if (!payload || typeof payload !== 'object' || JSON.stringify(payload).length > MAX_BODY_CHARS) {
    return { status: 400, body: { ok: false, code: 'BAD_REQUEST' } };
  }

  const checked = validateContact(payload);

  // Honeypot / too-fast submissions: pretend success so bots learn nothing.
  if (checked.spam) return { status: 200, body: { ok: true } };
  if (!checked.ok) {
    return { status: 400, body: { ok: false, code: 'VALIDATION', errors: checked.errors } };
  }

  const ip = String(meta.ip || 'unknown');
  if (isRateLimited(ip)) {
    return { status: 429, body: { ok: false, code: 'RATE_LIMITED' } };
  }

  const env = meta.env ?? process.env;
  const apiKey = env.RESEND_API_KEY;
  const to = env.CONTACT_TO_EMAIL;
  const from = env.CONTACT_FROM_EMAIL || 'PRISM Portfolio <onboarding@resend.dev>';

  if (!apiKey || !to) {
    return { status: 503, body: { ok: false, code: 'MAIL_NOT_CONFIGURED' } };
  }

  const fetchImpl = meta.fetchImpl ?? fetch;
  const value = checked.value;
  const label = TOPIC_LABELS[value.topic] ?? value.topic;

  try {
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: value.email,
        subject: `[Portfolio] ${label} — ${value.name}`,
        text: buildEmailText(value),
        html: buildEmailHtml(value),
      }),
    });
    if (!response.ok) {
      return { status: 502, body: { ok: false, code: 'MAIL_FAILED' } };
    }
    return { status: 200, body: { ok: true, delivered: true } };
  } catch {
    return { status: 502, body: { ok: false, code: 'MAIL_FAILED' } };
  }
}
