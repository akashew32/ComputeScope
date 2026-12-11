// Make an exact local copy using the existing guest's SELECT access. No source writes.
import pg from 'pg';
import { from as copyFrom, to as copyTo } from 'pg-copy-streams';
import { pipeline } from 'node:stream/promises';
import { readFile } from 'node:fs/promises';
import { assertTeamSchema, fail } from '../lib/database.mjs';

const sourceUrl = process.env.DATABASE_URL;
const targetUrl = process.env.BENCHMARK_DATABASE_URL;
const tables = ['providers', 'gpu_models', 'rental_offers', 'rental_observations', 'workload_gpu_types', 'workload_jobs'];
let source, target, sourceConnected = false, targetConnected = false;
try {
  if (!sourceUrl || !targetUrl) throw new Error('Set DATABASE_URL (source) and BENCHMARK_DATABASE_URL (empty local target).');
  if (sourceUrl === targetUrl || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(targetUrl).hostname)) {
    throw new Error('The benchmark target must be a different, local PostgreSQL database.');
  }
  source = new pg.Client({ connectionString: sourceUrl, connectionTimeoutMillis: 10000,
    options: '-c default_transaction_read_only=on' });
  target = new pg.Client({ connectionString: targetUrl, connectionTimeoutMillis: 10000 });
  await source.connect();
  sourceConnected = true;
  await target.connect();
  targetConnected = true;
  await assertTeamSchema(source);
  const existing = await target.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relkind IN ('r','p','m','v') LIMIT 1");
  if (existing.rowCount) throw new Error('The target schema must be empty. No existing tables will be replaced.');
  await target.query(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await target.query('BEGIN');
  for (const table of tables) {
    await pipeline(source.query(copyTo(`COPY ${table} TO STDOUT WITH (FORMAT CSV)`)),
      target.query(copyFrom(`COPY ${table} FROM STDIN WITH (FORMAT CSV)`)));
    const before = (await source.query(`SELECT COUNT(*)::text AS rows FROM ${table}`)).rows[0].rows;
    const after = (await target.query(`SELECT COUNT(*)::text AS rows FROM ${table}`)).rows[0].rows;
    if (before !== after) throw new Error('Row count mismatch for ' + table);
    console.log(JSON.stringify({ table, copied_rows: after }));
  }
  for (const [table, column] of [['providers', 'provider_id'], ['gpu_models', 'gpu_model_id'], ['rental_offers', 'offer_id']]) {
    await target.query(`SELECT setval(pg_get_serial_sequence('${table}','${column}'), COALESCE(MAX(${column}),1), COUNT(*)>0) FROM ${table}`);
  }
  await target.query('COMMIT');
  await source.query('COMMIT');
  await target.query('ANALYZE');
} catch (error) {
  if (sourceConnected) await source.query('ROLLBACK').catch(() => {});
  if (targetConnected) await target.query('ROLLBACK').catch(() => {});
  fail(error);
} finally {
  if (source) await source.end();
  if (target) await target.end();
}
