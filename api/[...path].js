import { neon } from '@neondatabase/serverless';

const COLLECTIONS = new Set(['articles','customers','suppliers','stock','purchaseOrders','purchaseLines','salesOrders','salesLines','invoices','payments']);
const ALLOWED_ORIGINS = new Set(['https://verdiep.vercel.app','http://localhost:3000','http://localhost:5173']);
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

export default async function handler(req, res) {
  try {
    const path = new URL(req.url, 'https://verdiep.vercel.app').pathname;
    if (path !== '/api/data') return send(res, 404, { error:'Route not found.' });
    if (req.method !== 'GET' && req.method !== 'PUT') return send(res, 405, { error:'Method not allowed.' });
    if (req.method === 'PUT' && !ALLOWED_ORIGINS.has(req.headers.origin)) return send(res, 403, { error:'Origin is not allowed.' });

    if (!process.env.DATABASE_URL) return send(res, 503, { error:'Neon database is not configured on the server.' });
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
