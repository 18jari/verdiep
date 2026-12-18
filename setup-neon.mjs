import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
import './scripts/migrate.mjs';

const values = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
  const index = line.indexOf('=');
  return [line.slice(0, index), line.slice(index + 1).replace(/^"|"$/g, '')];
}));
if (!values.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
const sql = neon(values.DATABASE_URL);
await sql`update neon_auth.project_config set trusted_origins = '["https://verdiep.vercel.app", "http://localhost:3000", "http://localhost:5173"]'::jsonb, updated_at = now()`;

const result = await sql`select c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced, (select count(*)::int from pg_policies where schemaname='public' and tablename='kompas_collections') as policies, (select count(*)::int from neon_auth.user) as auth_users from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='kompas_collections'`;
console.log(JSON.stringify(result[0]));
