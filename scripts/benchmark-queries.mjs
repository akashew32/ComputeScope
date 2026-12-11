import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

// This benchmark changes only indexes, inside a transaction which is rolled
// back even on failure. It must target an isolated local/disposable database.
// The explicit environment switch prevents an accidental run against a shared
// read-only database URL. No existing index is removed by this program.
if (process.env.BENCHMARK_ISOLATED_DATABASE !== '1') {
  throw new Error('Set BENCHMARK_ISOLATED_DATABASE=1 only for a disposable local database.');
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const repetitions = Number(process.env.BENCHMARK_REPETITIONS ?? 7);
if (!Number.isInteger(repetitions) || repetitions < 3 || repetitions > 30) {
  throw new Error('BENCHMARK_REPETITIONS must be an integer from 3 to 30.');
}
const outputDir = path.resolve(process.argv[2] ?? 'performance/results');
const root = new URL('../', import.meta.url);
const load = async file => (await readFile(new URL(file, root), 'utf8')).trim().replace(/;$/, '');
const median = numbers => {
  const s = [...numbers].sort((a,b) => a-b), m = Math.floor(s.length/2);
  return s.length % 2 ? s[m] : (s[m-1]+s[m])/2;
};
const rounded = n => Math.round(n*1000)/1000;
const hashRows = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const db = new pg.Client({connectionString:process.env.DATABASE_URL,
  statement_timeout:120000, connectionTimeoutMillis:10000});
const report = {
  measured_at: new Date().toISOString(), repetitions, warmups:1,
  method:'One warmup, then repeated SELECTs on a stable transaction snapshot; medians of client-observed database query duration. EXPLAIN ANALYZE is measured separately. Index changes are rolled back.',
  runtime:{node:process.version, platform:process.platform, arch:process.arch,
    cpu:os.cpus()[0]?.model, logical_cpus:os.cpus().length}, cases:[],
  limitations:[
    'Local PostgreSQL measurements, not hosted latency or guaranteed Windows/macOS performance.',
    'Warm-cache measurements; PostgreSQL and OS caches are not flushed.',
    'Scenario queries preserve missing quotes and may return null costs or no candidates.',
    'Rows are compared in the original deterministic query order. Result hashes must match.'
  ]
};
await db.connect();
try {
  // Populate planner statistics and the visibility map before BOTH phases.
  // Otherwise a fresh bulk import could unfairly disadvantage the baseline.
  await db.query('VACUUM (ANALYZE) workload_jobs');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  await db.query("SET LOCAL timezone = 'UTC'");
  const existing = await db.query("SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND indexname LIKE 'computescope_workload_%_cover_idx'");
  if (existing.rowCount) throw new Error('Benchmark requires a baseline database without the ComputeScope covering indexes; use a fresh disposable database. No indexes were removed.');
  report.database = (await db.query("SELECT version() AS version, current_setting('shared_buffers') AS shared_buffers, current_setting('work_mem') AS work_mem, current_setting('max_parallel_workers_per_gather') AS max_parallel_workers_per_gather")).rows[0];
  report.counts = (await db.query(`SELECT
    (SELECT COUNT(*) FROM workload_jobs)::int AS workload_jobs,
    (SELECT COUNT(DISTINCT organization_id) FROM workload_jobs)::int AS organizations,
    (SELECT COUNT(*) FROM rental_offers)::int AS rental_offers,
    (SELECT COUNT(*) FROM rental_observations)::int AS rental_observations,
    (SELECT COUNT(DISTINCT observed_at) FROM rental_observations)::int AS captures`)).rows[0];
  const organization = (await db.query(`WITH counts AS (
    SELECT organization_id, COUNT(*) AS jobs FROM workload_jobs GROUP BY organization_id
  ) SELECT organization_id, jobs FROM counts ORDER BY jobs, organization_id
    OFFSET (SELECT COUNT(*)/2 FROM counts) LIMIT 1`)).rows[0];
  report.organization_filter = { ...organization, selection:'organization at the median position when ordered by job count, then ID'};
  const files = {
    '05':'05_workload_summary.sql','06':'06_organization_demand.sql',
    '07':'07_workload_market_coverage.sql','08':'08_organization_price_exposure.sql',
    '09':'09_spot_on_demand_comparison.sql','10':'10_budget_allocation_scenario.sql'
  };
  const sql = {};
  // Q10's later materialization fix is measured separately by benchmark-budget.
  // Keep both phases here on the preserved original Q10 so this experiment
  // continues to isolate the original available-scope index comparison.
  for (const [id,file] of Object.entries(files)) sql[id] = await load((['08','10'].includes(id) ? 'performance/baseline/' : 'sql_queries/')+file);
  const q8Optimized = await load('performance/optimized/08_organization_price_exposure.sql');
  if (q8Optimized === sql['08']) throw new Error('Q8 baseline no longer matches expected optimization marker.');
  const cases = [];
  for (const id of ['05','06','07','08','09','10']) {
    cases.push({id:'Q'+id+'-all',query_id:id,scope:'all organizations/types',
      baseline:sql[id],optimized:id==='08'?q8Optimized:sql[id],params:[]});
  }
  for (const id of ['06','07','08','09']) {
    cases.push({id:'Q'+id+'-organization',query_id:id,scope:'one median-size organization',
      baseline:`SELECT q.* FROM (${sql[id]}) q WHERE q.organization_id = $1`,
      optimized:`SELECT q.* FROM (${id==='08'?q8Optimized:sql[id]}) q WHERE q.organization_id = $1`,
      params:[organization.organization_id]});
  }
  async function measure(c,stage) {
    const query = c[stage];
    await db.query(query,c.params);
    const durations=[]; let rows;
    for (let i=0;i<repetitions;i++) {
      const started=performance.now();
      rows=(await db.query(query,c.params)).rows;
      durations.push(performance.now()-started);
    }
    const explained=(await db.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+query,c.params)).rows[0]['QUERY PLAN'][0];
    return {durations_ms:durations.map(rounded),median_ms:rounded(median(durations)),
      min_ms:rounded(Math.min(...durations)),max_ms:rounded(Math.max(...durations)),
      returned_rows:rows.length,result_sha256:hashRows(rows),
      explain_execution_ms:explained['Execution Time'],explain_planning_ms:explained['Planning Time'],
      plan:explained.Plan};
  }
  for (const c of cases) {
    console.log('Baseline '+c.id);
    c.before=await measure(c,'baseline');
  }
  await db.query(await readFile(new URL('performance/001-query-indexes.sql',root),'utf8'));
  report.index_sizes=(await db.query(`SELECT indexrelname,pg_relation_size(indexrelid) AS bytes
    FROM pg_stat_user_indexes WHERE indexrelname LIKE 'computescope_workload_%_cover_idx'
    ORDER BY indexrelname`)).rows;
  for (const c of cases) {
    console.log('Optimized '+c.id);
    const after=await measure(c,'optimized');
    const same=c.before.result_sha256===after.result_sha256;
    const item={id:c.id,query_id:c.query_id,scope:c.scope,parameters:c.params,
      baseline_sql_sha256:createHash('sha256').update(c.baseline).digest('hex'),
      optimized_sql_sha256:createHash('sha256').update(c.optimized).digest('hex'),
      optimization:c.query_id==='08'?'covering workload indexes + NOT MATERIALIZED job_scenarios':'covering workload indexes',
      before:c.before,after,equivalent:same,
      speedup:rounded(c.before.median_ms/after.median_ms),
      latency_reduction_pct:rounded(100*(1-after.median_ms/c.before.median_ms))};
    report.cases.push(item);
    if (!same) throw new Error('Result mismatch for '+c.id+'; optimized results must not be used.');
  }
  await mkdir(outputDir,{recursive:true});
  await writeFile(path.join(outputDir,'query-benchmark.json'),JSON.stringify(report,null,2)+'\n');
  const rows=report.cases.map(c=>`| ${c.id} | ${c.before.returned_rows} | ${c.before.median_ms.toFixed(3)} | ${c.after.median_ms.toFixed(3)} | ${c.speedup.toFixed(2)}× | ${c.latency_reduction_pct.toFixed(1)}% | ${c.equivalent?'yes':'NO'} |`).join('\n');
  await writeFile(path.join(outputDir,'query-benchmark.md'),`# ComputeScope measured query performance\n\nMeasured ${report.measured_at}; ${repetitions} measured runs after one warmup. Node ${process.version}; ${report.database.version}.\n\n${JSON.stringify(report.counts)}\n\n| Query | Rows | Before median ms | After median ms | Speedup | Latency reduction | Equal results |\n|---|---:|---:|---:|---:|---:|:---:|\n${rows}\n\nOrganization filter: ${organization.organization_id} (${organization.jobs} jobs), chosen as the median-size organization.\n\n${report.limitations.map(t=>'- '+t).join('\n')}\n\nFull execution plans, per-run measurements, hashes and index sizes are in the JSON companion. Negative reductions are regressions and are not hidden. Index changes from this benchmark are rolled back.\n`);
  console.log('Saved benchmark evidence to '+outputDir);
} finally {
  await db.query('ROLLBACK').catch(()=>{});
  await db.end();
}
