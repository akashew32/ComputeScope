import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withTestDatabase } from './helpers.mjs';

const files = ['07_workload_market_coverage.sql', '08_organization_price_exposure.sql',
  '09_spot_on_demand_comparison.sql', '10_budget_allocation_scenario.sql'];
const sql = path => readFile(new URL('../sql_queries/' + path, import.meta.url), 'utf8');

test('optimized queries preserve results with priced fixtures, missing prices, revisions and allocation limits',
  { skip: !process.env.TEST_DATABASE_URL }, async () => withTestDatabase(async client => {
    await client.query(`
      INSERT INTO providers(name) VALUES ('fixture provider');
      INSERT INTO gpu_models(name) VALUES ('fixture A'), ('fixture B'), ('fixture C');
      INSERT INTO workload_gpu_types(native_gpu_name,gpu_model_id,mapping_source_url)
        VALUES ('A',1,'https://example.com/fixture'), ('B',2,'https://example.com/fixture'),
               ('C',3,'https://example.com/fixture'), ('unmapped',NULL,NULL);
      INSERT INTO rental_offers(provider_id,gpu_model_id,source_name,source_offer_id,
        source_url,native_gpu_name,rental_mode,revision) VALUES
        (1,1,'fixture','spot','https://example.com/fixture','A','spot',1),
        (1,1,'fixture','demand','https://example.com/fixture','A','on-demand',1),
        (1,2,'fixture','bspot','https://example.com/fixture','B','spot',1),
        (1,3,'fixture','eur','https://example.com/fixture','C','on-demand',1),
        (1,1,'fixture','revised','https://example.com/fixture','A','spot',1),
        (1,1,'fixture','revised','https://example.com/fixture','A','spot',2),
        (1,1,'fixture','old','https://example.com/fixture','A','spot',1),
        (1,3,'fixture','unknown','https://example.com/fixture','C','on-demand',1),
        (1,3,'fixture','unpriced','https://example.com/fixture','C','spot',1);
      INSERT INTO rental_observations(offer_id,observed_at,price_per_gpu_hour,currency,available)
        VALUES (1,'2026-01-02',1,'USD',true), (2,'2026-01-02',3,'USD',true),
               (3,'2026-01-02',2,'USD',true), (4,'2026-01-02',0.5,'EUR',true),
               (5,'2026-01-02',0.01,'USD',true), (6,'2026-01-02',5,'USD',false),
               (7,'2026-01-01',0.01,'USD',true), (8,'2026-01-02',1,'USD',NULL),
               (9,'2026-01-02',NULL,NULL,true);
      INSERT INTO workload_jobs(job_id,native_gpu_name,organization_id,gpu_request,
        worker_count,submit_time_seconds,duration_seconds,job_type)
        SELECT 'fixture-'||n, (ARRAY['A','B','C','unmapped'])[1+n%4],
               'org-'||(n%3), 0.5+(n%3), 1+n%3, (n%5)*10, 3600+n*100,
               CASE WHEN n%3=0 THEN 'HP' ELSE 'Spot' END
        FROM generate_series(1,48) n;
    `);
    await client.query(await sql('optimized/setup.sql'));
    await client.query(await sql('optimized/refresh.sql'));

    async function compare(file, parameters) {
      let before = await sql(file), after = await sql('optimized/' + file);
      if (parameters) {
        const parameterize = value => value.replace(/1000\.00::numeric AS budget_usd/, '$1::numeric AS budget_usd')
          .replace(/0\.25::numeric AS organization_budget_fraction/, '$2::numeric AS organization_budget_fraction')
          .replace(/500::bigint AS candidate_limit/, '$3::bigint AS candidate_limit');
        before = parameterize(before); after = parameterize(after);
      }
      const a = await client.query(before, parameters), b = await client.query(after, parameters);
      assert.deepEqual(b.rows, a.rows, file + ' ' + JSON.stringify(parameters));
      assert.deepEqual(b.fields.map(f => [f.name, f.dataTypeID]), a.fields.map(f => [f.name, f.dataTypeID]));
      return b.rows;
    }
    for (const file of files.slice(0,3)) await compare(file);
    const coverage = await compare(files[0]);
    assert.ok(coverage.some(row => Number(row.matched_jobs) > 0));
    assert.ok(coverage.some(row => row.unmapped_native_gpu_types?.includes('unmapped')));
    const exposure = await compare(files[1]);
    assert.ok(exposure.some(row => Number(row.lowest_quote_scenario_usd) > 0));
    const comparison = await compare(files[2]);
    assert.ok(comparison.some(row => Number(row.comparable_jobs) > 0 && Number(row.spot_only_jobs) > 0));
    const decisions = new Set();
    for (const budget of ['0','4','12','10000']) {
      for (const limit of [1,5,50]) {
        const rows = await compare(files[3], [budget,'0.25',limit]);
        for (const row of rows) decisions.add(row.decision);
      }
    }
    assert.deepEqual([...decisions].sort(), ['organization_cap','selected','total_budget']);

    // Exercise the real API SQL, including bound filters and post-allocation pagination.
    const previousVariant = process.env.SQL_VARIANT;
    process.env.SQL_VARIANT = 'optimized';
    let createApiServer;
    try { ({ createApiServer } = await import('../server/app.mjs')); }
    finally {
      if (previousVariant === undefined) delete process.env.SQL_VARIANT;
      else process.env.SQL_VARIANT = previousVariant;
    }
    const server = createApiServer({ db: client, logger: { error() {} } });
    const request = path => new Promise(resolve => server.emit('request', { method: 'GET', url: path }, {
      writeHead(status) { this.status = status; },
      end(body) { resolve({ status: this.status, ...JSON.parse(body) }); },
    }));
    for (const [file, route] of [
      [files[0], '/api/organizations/market-coverage'],
      [files[1], '/api/organizations/price-exposure'],
      [files[2], '/api/organizations/spot-comparison'],
    ]) {
      const response = await request(route + '?organization_id=org-1&limit=1');
      assert.equal(response.status, 200);
      assert.deepEqual(response.data, (await compare(file)).filter(row => row.organization_id === 'org-1'));
    }
    const page = await request('/api/budget-allocation?budget_usd=4&candidate_limit=5&limit=2&offset=1');
    assert.equal(page.status, 200);
    assert.deepEqual(page.data, (await compare(files[3], ['4','0.25',5])).slice(1,3));

    // Zero-dollar quotes, zero/full per-organization caps, and fractional requests.
    await client.query('UPDATE rental_observations SET price_per_gpu_hour=0 WHERE offer_id=1');
    for (const file of files.slice(0,3)) await compare(file);
    for (const fraction of ['0','1']) await compare(files[3], ['4',fraction,50]);

    // New workload rows need an explicit refresh; mappings are resolved live.
    await client.query("UPDATE workload_gpu_types SET gpu_model_id=1,mapping_source_url='https://example.com/fixture' WHERE native_gpu_name='C'");
    for (const file of files) await compare(file);
    await client.query("INSERT INTO workload_jobs VALUES ('new','A','new-org',NULL,1,1,0,3600,'HP')");
    await client.query(await sql('optimized/refresh.sql'));
    for (const file of files) await compare(file);

    // Empty market and empty workload remain valid results, not fabricated prices.
    await client.query('UPDATE rental_observations SET available=false');
    for (const file of files) await compare(file);
    await client.query('DELETE FROM workload_jobs');
    await client.query(await sql('optimized/refresh.sql'));
    for (const file of files) assert.equal((await compare(file)).length, 0);
  }));
