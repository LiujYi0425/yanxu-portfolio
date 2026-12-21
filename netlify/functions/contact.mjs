import { processContact } from '../../api/_core.js';

/** Netlify Functions v2 adapter, mounted at the same /api/contact path. */
export default async (req) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, code: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers,
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, code: 'BAD_REQUEST' }), {
      status: 400,
      headers,
    });
  }

  const forwarded =
    req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0].trim() || 'unknown';

  const result = await processContact(body, { ip });
  return new Response(JSON.stringify(result.body), { status: result.status, headers });
};

export const config = { path: '/api/contact' };
