import { neon } from '@neondatabase/serverless';

const COLLECTIONS = new Set(['articles','customers','suppliers','stock','purchaseOrders','purchaseLines','salesOrders','salesLines','invoices','payments']);
const AUTH_ROUTES = new Set([
  'GET /get-session',
  'POST /sign-in/email',
  'POST /sign-out',
  'POST /request-password-reset',
  'POST /reset-password'
]);
let sql;

function send(res, status, value) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie');
  res.status(status).json(value);
}

function requestBody(req) {
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  return req.body || {};
}

function appOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const requestHost = String(req.headers.host || '').split(',')[0].trim();
    const deploymentHosts = process.env.VERCEL
      ? [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      : [];
    const hostMatches = [forwardedHost, requestHost, ...deploymentHosts].filter(Boolean).includes(parsedOrigin.host);
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    return hostMatches && (!forwardedProto || parsedOrigin.protocol === `${forwardedProto}:`);
  }
  catch { return false; }
}

function trustedAuthOrigin(req) {
  if (process.env.VERCEL) return 'https://verdiep.vercel.app';
  return String(req.headers.origin || appOrigin(req));
}

function authBaseUrl() {
  const value = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw new Error('NEON_AUTH_BASE_URL must use HTTPS.');
  return value;
}

async function getSession(req) {
  const cookie = req.headers.cookie;
  if (!cookie) return null;
  const baseUrl = authBaseUrl();
  if (!baseUrl) throw new Error('Neon Auth is not configured.');
  const response = await fetch(`${baseUrl}/get-session`, {
    headers:{ Accept:'application/json', Cookie:cookie }
  });
  if (!response.ok) return null;
  const result = await response.json();
  return result?.user?.id ? result : null;
}

async function proxyAuth(req, res, url) {
  if (req.method !== 'GET' && !isSameOrigin(req)) return send(res, 403, { error:'Origin is not allowed.', code:'APP_ORIGIN_REJECTED' });
  const baseUrl = authBaseUrl();
  if (!baseUrl) return send(res, 503, { error:'Neon Auth is not configured on the server.' });

  const authPath = url.pathname.slice('/api/auth/'.length);
  if (!authPath || authPath.includes('..')) return send(res, 404, { error:'Route not found.' });
  if (!AUTH_ROUTES.has(`${req.method} /${authPath}`)) return send(res, 404, { error:'Route not found.' });
  const authOrigin = trustedAuthOrigin(req);
  const headers = new Headers({ Accept:req.headers.accept || 'application/json', Origin:authOrigin });
  if (req.headers['content-type']) headers.set('Content-Type', req.headers['content-type']);
  if (req.headers.cookie) headers.set('Cookie', req.headers.cookie);
  let body = req.method === 'GET' || req.method === 'HEAD'
    ? undefined
    : typeof req.body === 'string' || Buffer.isBuffer(req.body)
      ? req.body
      : JSON.stringify(req.body || {});

  if (authPath === 'request-password-reset' && body) {
    const data = typeof body === 'string' ? JSON.parse(body) : JSON.parse(body.toString('utf8'));
    data.redirectTo = `${authOrigin}/?reset=1`;
    body = JSON.stringify(data);
  }

  const upstream = await fetch(`${baseUrl}/${authPath}${url.search}`, {
    method:req.method,
    headers,
    body,
    redirect:'manual'
  });
  if (!upstream.ok) console.error('Neon Auth request failed:', req.method, authPath, upstream.status);
  res.statusCode = upstream.status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie');
  for (const headerName of ['content-type','cache-control','location']) {
    const value = upstream.headers.get(headerName);
    if (value) res.setHeader(headerName, value);
  }
  const cookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie()
    : (upstream.headers.get('set-cookie') ? [upstream.headers.get('set-cookie')] : []);
  if (cookies.length) res.setHeader('Set-Cookie', cookies.map(cookie => cookie.replace(/;\s*Domain=[^;]+/ig, '')));
  const payload = Buffer.from(await upstream.arrayBuffer());
  res.end(payload);
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'https://verdiep.vercel.app');
    if (url.pathname.startsWith('/api/auth/')) return await proxyAuth(req, res, url);
    if (url.pathname !== '/api/data') return send(res, 404, { error:'Route not found.' });
    if (req.method !== 'GET' && req.method !== 'PUT') return send(res, 405, { error:'Method not allowed.' });
    if (req.method === 'PUT' && !isSameOrigin(req)) return send(res, 403, { error:'Origin is not allowed.' });

    if (!process.env.DATABASE_URL) return send(res, 503, { error:'Neon database is not configured on the server.' });
    const session = await getSession(req);
    if (!session) return send(res, 401, { error:'Log in om de administratie te openen.' });
    sql ||= neon(process.env.DATABASE_URL);

    if (req.method === 'GET') {
      const rows = await sql`select collection, data from public.kompas_collections where user_id='shared' order by collection`;
      return send(res, 200, rows);
    }

    const body = requestBody(req);
    if (!COLLECTIONS.has(body.collection) || !Array.isArray(body.data) || body.data.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
      return send(res, 400, { error:'Ongeldige verzameling of gegevens.' });
    }
    if (Buffer.byteLength(JSON.stringify(body.data), 'utf8') > 2_000_000) return send(res, 413, { error:'De gegevensset is te groot.' });
    await sql`insert into public.kompas_collections (user_id, collection, data) values ('shared', ${body.collection}, ${JSON.stringify(body.data)}::jsonb) on conflict (user_id, collection) do update set data=excluded.data, updated_at=now()`;
    return send(res, 200, { saved:true });
  } catch (error) {
    console.error('Kompas API request failed:', error?.message || 'unknown error');
    return send(res, 500, { error:'De aanvraag is niet gelukt. Probeer opnieuw.' });
  }
}
