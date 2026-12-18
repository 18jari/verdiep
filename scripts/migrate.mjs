import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function loadLocalEnvironment(text) {
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    process.env[match[1]] = match[2].trim().replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted);
  }
}

if (!process.env.DATABASE_URL) {
  try { loadLocalEnvironment(await fs.readFile(path.join(root, '.env.local'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be configured for database migrations.');

const sql = neon(process.env.DATABASE_URL);
await sql`CREATE TABLE IF NOT EXISTS public.kompas_schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

const migrationDir = path.join(root, 'migrations');
const files = (await fs.readdir(migrationDir)).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
if (!files.length) throw new Error('No database migrations were found.');

for (const name of files) {
  const version = name.slice(0, -4);
  const contents = (await fs.readFile(path.join(migrationDir, name), 'utf8')).trim();
  const checksum = createHash('sha256').update(contents).digest('hex');
  const [applied] = await sql`SELECT checksum FROM public.kompas_schema_migrations WHERE version = ${version}`;
  if (applied) {
    if (applied.checksum !== checksum) throw new Error(`Applied migration ${version} has changed; add a new migration instead.`);
    continue;
  }

  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(726041819)`,
    sql.query(contents),
    sql`INSERT INTO public.kompas_schema_migrations (version, checksum) VALUES (${version}, ${checksum}) ON CONFLICT (version) DO NOTHING`
  ]);
  console.log(`Applied database migration ${version}`);
}

console.log(`Database migrations complete (${files.length} checked).`);
