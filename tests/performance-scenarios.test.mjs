import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { withTestDatabase } from './helpers.mjs';
import { getWorkloadMarketCoverage, getOrganizationPriceExposure, getWorkloadSummary } from '../server/routes-workloads.mjs';
import { getSpotComparison, getBudgetAllocation } from '../server/routes-scenarios.mjs';

const scenarios=[
  ['07',getWorkloadMarketCoverage,[null,100,0]],
  ['08',getOrganizationPriceExposure,[null,100,0]],
  ['09',getSpotComparison,[null,100,0]],
  ['10',getBudgetAllocation,['1000.00','0.25',500,100,0]],
];

test('quote scopes preserve default SQL, bindings and eligibility predicates',async t=>{
  for (const [id,handler,expected] of scenarios) await t.test('Q'+id,async()=>{
    const calls=[];
    const db={query:async(sql,params)=>{calls.push({sql,params});return {rows:[]};}};
    await handler(db,new URLSearchParams(),100,0);
    const original=calls.at(-1);
    assert.match(original.sql,/AND r\.available IS TRUE/);
    assert.deepEqual(original.params,expected);
    await handler(db,new URLSearchParams('quote_scope=available'),100,0);
    assert.deepEqual(calls.at(-1),original);
    await handler(db,new URLSearchParams('quote_scope=recorded'),100,0);
    const recorded=calls.at(-1);
    assert.equal(recorded.sql,original.sql.replace(/\n[ \t]+AND r\.available IS TRUE\b/,''));
    assert.deepEqual(recorded.params,original.params);
    assert.match(recorded.sql,/r\.currency = 'USD'/);
    assert.match(recorded.sql,/r\.price_per_gpu_hour IS NOT NULL/);
    assert.match(recorded.sql,/o\.gpu_model_id IS NOT NULL/);
    assert.match(recorded.sql,/c\.observed_at = r\.observed_at/);
    assert.match(recorded.sql,/o\.revision = \(/);
    for(const value of ['quote_scope=', 'quote_scope=unknown', 'quote_scope=recorded&quote_scope=available',
      'quote_scope=recorded%27%20OR%201%3D1']) {
      const count=calls.length;
      await assert.rejects(handler(db,new URLSearchParams(value),100,0),error=>error.status===400);
      assert.equal(calls.length,count);
    }
  });
  await assert.rejects(getWorkloadSummary({query(){throw new Error('must not query');}},
    new URLSearchParams('quote_scope=recorded'),100,0),error=>error.status===400);
});

test('recorded-price scenarios retain gaps and enforce budget decisions without claiming availability',
  {skip:!process.env.TEST_DATABASE_URL},async()=>{
    await withTestDatabase(async db=>{
      // These are isolated correctness fixtures, not application/demo data.
      await db.query(`
        INSERT INTO providers(name) VALUES ('Fixture');
        INSERT INTO gpu_models(name,vram_gb) VALUES ('Exact GPU',80);
        INSERT INTO workload_gpu_types(native_gpu_name,gpu_model_id,mapping_source_url)
          VALUES ('exact',1,'https://example.invalid'),('unmapped',NULL,NULL);
        INSERT INTO rental_offers(provider_id,gpu_model_id,source_name,source_offer_id,source_url,native_gpu_name,rental_mode)
          VALUES (1,1,'fixture','spot','https://example.invalid','exact','spot'),
                 (1,1,'fixture','demand','https://example.invalid','exact','on-demand');
        INSERT INTO rental_observations(offer_id,observed_at,price_per_gpu_hour,currency,available)
          VALUES (1,'2026-12-11T00:00:00Z',1,'USD',FALSE),
                 (2,'2026-12-11T00:00:00Z',2,'USD',FALSE);
        INSERT INTO workload_jobs(job_id,native_gpu_name,organization_id,gpu_request,worker_count,submit_time_seconds,duration_seconds,job_type)
          VALUES ('a1','exact','A',1,1,0,21600,'HP'),
                 ('a2','exact','A',1,1,1,7200,'Spot'),
                 ('b1','exact','B',1,1,0,3600,'HP'),
                 ('b2','exact','B',1,1,1,18000,'Spot'),
                 ('c1','unmapped','C',1,1,0,3600,'HP');
      `);
      const available=new URLSearchParams();
      const recorded=new URLSearchParams('quote_scope=recorded');
      const noCapacity=(await getBudgetAllocation(db,available,100,0)).rows;
      assert.deepEqual(noCapacity,[]);
      const strictCoverage=(await getWorkloadMarketCoverage(db,available,100,0)).rows;
      assert.equal(strictCoverage.every(r=>r.matched_jobs==='0'),true);
      const coverage=(await getWorkloadMarketCoverage(db,recorded,100,0)).rows;
      assert.equal(coverage.find(r=>r.organization_id==='A').matched_job_pct,'100.00');
      assert.equal(coverage.find(r=>r.organization_id==='C').matched_job_pct,'0.00');
      const exposure=(await getOrganizationPriceExposure(db,recorded,100,0)).rows;
      assert.equal(exposure.find(r=>r.organization_id==='A').lowest_quote_scenario_usd,'8.00');
      assert.equal(exposure.find(r=>r.organization_id==='C').lowest_quote_scenario_usd,null);
      const spot=(await getSpotComparison(db,recorded,100,0)).rows;
      assert.equal(spot.find(r=>r.organization_id==='A').spot_savings_pct,'50.00');
      assert.equal(spot.find(r=>r.organization_id==='C').spot_savings_pct,null);
      const budgetParams=new URLSearchParams('quote_scope=recorded&budget_usd=10&organization_budget_fraction=0.6&candidate_limit=4');
      const rows=(await getBudgetAllocation(db,budgetParams,100,0)).rows;
      assert.deepEqual(rows.map(r=>r.job_id),['a1','b1','a2','b2']);
      assert.deepEqual(rows.map(r=>r.decision),['selected','selected','organization_cap','total_budget']);
      assert.deepEqual(rows.map(r=>r.cumulative_selected_cost_usd),['6.00','7.00','7.00','7.00']);
      assert.deepEqual(rows.map(r=>r.remaining_budget_usd),['4.00','3.00','3.00','3.00']);
      const budgetFixtureSql=sql=>sql.replace(/\n[ \t]+AND r\.available IS TRUE\b/,'')
        .replace('1000.00::numeric AS budget_usd','10.00::numeric AS budget_usd')
        .replace('0.25::numeric AS organization_budget_fraction','0.60::numeric AS organization_budget_fraction')
        .replace('500::bigint AS candidate_limit','4::bigint AS candidate_limit');
      const baselineSql=await readFile(new URL('../performance/baseline/10_budget_allocation_scenario.sql',import.meta.url),'utf8');
      const optimizedSql=await readFile(new URL('../performance/optimized/10_budget_allocation_scenario.sql',import.meta.url),'utf8');
      assert.deepEqual((await db.query(budgetFixtureSql(baselineSql))).rows,rows);
      assert.deepEqual((await db.query(budgetFixtureSql(optimizedSql))).rows,rows);
      // Pagination is applied after all earlier budget decisions.
      assert.deepEqual((await getBudgetAllocation(db,budgetParams,2,2)).rows,rows.slice(2));
      // A real zero-dollar quote is different from an absent quote. Zero-cost
      // jobs fit even a zero total budget and zero per-organization cap.
      await db.query('UPDATE rental_observations SET price_per_gpu_hour=0');
      const free=(await getBudgetAllocation(db,new URLSearchParams('quote_scope=recorded&budget_usd=0&organization_budget_fraction=0&candidate_limit=4'),100,0)).rows;
      assert.equal(free.length,4);
      assert.equal(free.every(row=>row.selected&&row.scenario_cost_usd==='0.00'&&row.remaining_budget_usd==='0.00'),true);
    });
  });
