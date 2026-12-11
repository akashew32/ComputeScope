// Warm-cache, server-side timings. Each receipt includes raw EXPLAIN plans.
import pg from 'pg';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { assertTeamSchema, fail } from '../lib/database.mjs';

const files = ['07_workload_market_coverage.sql', '08_organization_price_exposure.sql',
  '09_spot_on_demand_comparison.sql', '10_budget_allocation_scenario.sql'];
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf('--' + name);
  return index < 0 ? fallback : args[index + 1];
}
const variant = option('variant', 'baseline');
const runs = Number(option('runs', '5'));
const output = resolve(option('output', 'docs/performance/' + variant + '.json'));
const baselinePath = option('baseline', null);
const hash = value => createHash('sha256').update(value).digest('hex');
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
let client, connected = false, baseline = null;
try {
  if (!['baseline', 'optimized'].includes(variant) || !Number.isInteger(runs) || runs < 3 || runs > 21 || runs % 2 === 0) {
    throw new Error('Use --variant baseline|optimized and an odd --runs value from 3 to 21.');
  }
  const url = process.env.BENCHMARK_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Set BENCHMARK_DATABASE_URL or DATABASE_URL.');
  client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10000,
    options: '-c default_transaction_read_only=on -c timezone=UTC -c statement_timeout=120000' });
  await client.connect();
  connected = true;
  await assertTeamSchema(client);
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const report = {
    recorded_at: new Date().toISOString(), variant,
    method: 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON); one warm-up/query, then warm-cache samples; not a cold-cache or HTTP benchmark',
    runs, inputs: { organization_filter: null, pagination: 'none', budget_usd: '1000.00', organization_budget_fraction: '0.25', candidate_limit: 500 },
    server: (await client.query('SELECT version() AS version, current_setting(\'server_version\') AS server_version')).rows[0],
    settings: (await client.query("SELECT name,setting,unit FROM pg_settings WHERE name IN ('shared_buffers','work_mem','max_parallel_workers_per_gather','jit','effective_cache_size') ORDER BY name")).rows,
    tables: {},
    rental_snapshot: (await client.query('SELECT COUNT(DISTINCT observed_at)::int AS captures, MAX(observed_at) AS latest_capture FROM rental_observations')).rows[0],
    indexes: (await client.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() ORDER BY tablename,indexname')).rows,
    queries: [],
  };
  for (const [table, key] of [['providers', 'provider_id'], ['gpu_models', 'gpu_model_id'], ['rental_offers', 'offer_id'],
    ['rental_observations', 'offer_id, observed_at'], ['workload_gpu_types', 'native_gpu_name'], ['workload_jobs', 'job_id']]) {
    // Fingerprints are outside the timed queries; no source rows or credentials are saved.
    report.tables[table] = (await client.query(`SELECT COUNT(*)::text AS rows,
      md5(string_agg(md5(row_to_json(t)::text), '' ORDER BY ${key})) AS content_md5 FROM ${table} t`)).rows[0];
  }
  if (baselinePath) {
    const before = baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
    assert.equal(before.variant, 'baseline', '--baseline must point to a baseline receipt.');
    assert.deepEqual(report.tables, before.tables, 'The six base tables must be identical before and after optimization.');
    assert.deepEqual(report.inputs, before.inputs, 'Benchmark inputs changed.');
    assert.deepEqual(report.settings, before.settings, 'PostgreSQL settings changed.');
    assert.deepEqual(report.server, before.server, 'PostgreSQL version changed.');
    report.compared_with = baselinePath;
  }
  const sqls = [];
  for (const file of files) {
    const original = await readFile(new URL('../sql_queries/' + file, import.meta.url), 'utf8');
    const sql = variant === 'baseline' ? original
      : await readFile(new URL('../sql_queries/optimized/' + file, import.meta.url), 'utf8');
    const result = await client.query(sql);
    if (variant === 'optimized') {
      const expected = await client.query(original);
      assert.deepEqual(result.rows, expected.rows, 'Changed query results for ' + file);
      assert.deepEqual(result.fields.map(f => [f.name, f.dataTypeID]), expected.fields.map(f => [f.name, f.dataTypeID]), 'Changed response types for ' + file);
    }
    const entry = { file, sql_sha256: hash(sql), returned_rows: result.rowCount,
      result_sha256: hash(JSON.stringify(result.rows)), equivalent_to_baseline: variant === 'optimized' ? true : null,
      execution_ms: [], planning_ms: [] };
    if (baseline) {
      const before = baseline.queries.find(query => query.file === file);
      assert.equal(hash(original), before?.sql_sha256, 'The baseline SQL changed for ' + file);
      assert.equal(entry.result_sha256, before.result_sha256, 'Results differ from the before receipt for ' + file);
    }
    if (file.startsWith('07')) entry.matched_jobs = result.rows.reduce((n, r) => n + Number(r.matched_jobs), 0);
    if (file.startsWith('10')) entry.note = result.rowCount ? 'Candidates present.' : 'No eligible candidates: this does not measure allocation on a populated queue.';
    sqls.push(sql);
    report.queries.push(entry);
    await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sql); // untimed warm-up
  }
  for (let run = 0; run < runs; run++) {
    const order = run % 2 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    for (const index of order) {
      const plan = (await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sqls[index])).rows[0]['QUERY PLAN'][0];
      const entry = report.queries[index];
      entry.execution_ms.push(plan['Execution Time']);
      entry.planning_ms.push(plan['Planning Time']);
      if (run === 0) entry.plan = plan;
    }
    console.log('Completed ' + variant + ' sample ' + (run + 1) + '/' + runs);
  }
  for (const entry of report.queries) {
    entry.median_execution_ms = median(entry.execution_ms);
    entry.median_planning_ms = median(entry.planning_ms);
    console.log(JSON.stringify({ query: entry.file.slice(0, 2), rows: entry.returned_rows, median_execution_ms: entry.median_execution_ms }));
  }
  await client.query('COMMIT');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log('Saved ' + output);
} catch (error) {
  if (connected) await client.query('ROLLBACK').catch(() => {});
  fail(error);
} finally { if (client) await client.end(); }
