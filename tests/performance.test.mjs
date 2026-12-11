import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withTestDatabase } from './helpers.mjs';

test('Q8 inlining preserves costs, unavailable quotes, unknown mappings and unpriced organizations',
  {skip:!process.env.TEST_DATABASE_URL},async()=>{
    await withTestDatabase(async db=>{
      // Explicit test-only fixtures; never imported into the application data.
      await db.query(`
        INSERT INTO providers(name) VALUES ('Fixture');
        INSERT INTO gpu_models(name,vram_gb) VALUES ('Exact GPU',80),('Unavailable GPU',80),('Free GPU',24);
        INSERT INTO workload_gpu_types(native_gpu_name,gpu_model_id,mapping_source_url)
          VALUES ('exact',1,'https://example.invalid'),('unavailable',2,'https://example.invalid'),
                 ('free',3,'https://example.invalid'),('unmapped',NULL,NULL);
        INSERT INTO rental_offers(provider_id,gpu_model_id,source_name,source_offer_id,source_url,native_gpu_name)
          VALUES (1,1,'fixture','one','https://example.invalid','exact'),
                 (1,1,'fixture','two','https://example.invalid','exact'),
                 (1,2,'fixture','three','https://example.invalid','unavailable'),
                 (1,3,'fixture','four','https://example.invalid','free');
        INSERT INTO rental_observations(offer_id,observed_at,price_per_gpu_hour,currency,available)
          VALUES (1,'2026-11-12T00:00:00Z',1,'USD',TRUE),
                 (2,'2026-11-12T00:00:00Z',3,'USD',TRUE),
                 (3,'2026-11-12T00:00:00Z',2,'USD',FALSE),
                 (4,'2026-11-12T00:00:00Z',0,'USD',TRUE);
        INSERT INTO workload_jobs(job_id,native_gpu_name,organization_id,gpu_request,worker_count,submit_time_seconds,duration_seconds,job_type)
          VALUES ('a','exact','mixed',1,2,0,3600,'HP'),
                 ('b','exact','mixed',2,1,1,7200,'Spot'),
                 ('c','unmapped','mixed',1,1,2,3600,'HP'),
                 ('d','unavailable','unpriced',1,1,3,3600,'HP'),
                 ('e','free','zero-cost',1,1,4,3600,'HP');
      `);
      const baseline=await readFile(new URL('../performance/baseline/08_organization_price_exposure.sql',import.meta.url),'utf8');
      const optimized=await readFile(new URL('../performance/optimized/08_organization_price_exposure.sql',import.meta.url),'utf8');
      const before=(await db.query(baseline)).rows;
      const after=(await db.query(optimized)).rows;
      assert.deepEqual(after,before);
      assert.equal(after.length,3);
      const mixed=after.find(row=>row.organization_id==='mixed');
      assert.equal(mixed.priced_jobs,'2');
      assert.equal(mixed.unpriced_jobs,'1');
      assert.equal(mixed.lowest_quote_scenario_usd,'5.00');
      assert.equal(mixed.median_quote_scenario_usd,'10.00');
      assert.equal(mixed.highest_quote_scenario_usd,'15.00');
      const unpriced=after.find(row=>row.organization_id==='unpriced');
      assert.equal(unpriced.priced_jobs,'0');
      assert.equal(unpriced.lowest_quote_scenario_usd,null);
      const zero=after.find(row=>row.organization_id==='zero-cost');
      assert.equal(zero.lowest_quote_scenario_usd,'0.00');
      assert.equal(zero.top_10_pct_jobs_share_of_scenario_spend_pct,null);
      await db.query('UPDATE rental_observations SET available = FALSE');
      assert.deepEqual((await db.query(optimized)).rows,(await db.query(baseline)).rows);
      assert.equal((await db.query(optimized)).rows.every(row=>row.priced_jobs==='0'),true);
    });
  });
