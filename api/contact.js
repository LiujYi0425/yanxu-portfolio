import { processContact } from './_core.js';

/** Vercel serverless endpoint: POST /api/contact */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, code: 'METHOD_NOT_ALLOWED' }));
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, code: 'BAD_REQUEST' }));
    return;
  }

  const forwarded = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '');
  const ip = forwarded.split(',')[0].trim() || 'unknown';

  const result = await processContact(body, { ip });
  res.statusCode = result.status;
  res.end(JSON.stringify(result.body));
}
