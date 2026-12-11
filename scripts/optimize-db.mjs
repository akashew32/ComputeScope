import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { withDatabase, fail } from '../lib/database.mjs';

try {
  const refreshOnly = process.argv.includes('--refresh');
  const receiptIndex = process.argv.indexOf('--receipt');
  if (receiptIndex >= 0 && !process.argv[receiptIndex + 1]) throw new Error('--receipt needs a file path.');
  const receipt = { recorded_at: new Date().toISOString(), refresh_only: refreshOnly, steps: [] };
  await withDatabase(async client => {
    await client.query('BEGIN');
    try {
      // Serialize setup/refresh commands; readers see either the old or new summary.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('computescope-query-optimization'))");
      if (!refreshOnly) {
        const start = performance.now();
        await client.query(await readFile(new URL('../sql_queries/optimized/setup.sql', import.meta.url), 'utf8'));
        receipt.steps.push({ step: 'create_summary_and_indexes', milliseconds: performance.now() - start });
      }
      const start = performance.now();
      await client.query(await readFile(new URL('../sql_queries/optimized/refresh.sql', import.meta.url), 'utf8'));
      receipt.steps.push({ step: 'refresh_and_analyze', milliseconds: performance.now() - start });
      // The existing API guest needs SELECT on the new summary as well.
      const guest = await client.query("SELECT 1 FROM pg_roles WHERE rolname='computescope_guest'");
      if (guest.rowCount) await client.query('GRANT SELECT ON workload_demand_summary TO computescope_guest');
      receipt.storage = (await client.query(`SELECT
        (SELECT COUNT(*)::int FROM workload_demand_summary) AS summary_rows,
        pg_total_relation_size('workload_demand_summary')::text AS summary_bytes_including_index,
        pg_relation_size('workload_jobs_allocation_queue_idx')::text AS allocation_index_bytes`)).rows[0];
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
  });
  console.log(JSON.stringify(receipt));
  if (receiptIndex >= 0) {
    const path = resolve(process.argv[receiptIndex + 1]);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(receipt, null, 2) + '\n');
  }
} catch (error) { fail(error); }
