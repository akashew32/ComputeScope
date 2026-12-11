import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import pg from 'pg';

const db=new pg.Client({connectionString:process.env.DATABASE_URL,statement_timeout:30000});
const load=async path=>(await readFile(new URL('../'+path,import.meta.url),'utf8')).trim().replace(/;$/,'');
const before=await load('performance/baseline/10_budget_allocation_scenario.sql');
const after=await load('performance/optimized/10_budget_allocation_scenario.sql');
const recorded=sql=>sql.replace(/\n[ \t]+AND r\.available IS TRUE\b/,'');
const hash=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const med=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)];
const round=n=>Math.round(n*1000)/1000;
const output=new URL('../performance/results/',import.meta.url);
await mkdir(output,{recursive:true});
const report={measured_at:new Date().toISOString(),query_id:'10',quote_scope:'recorded',
  parameters:{budget_usd:'1000.00',organization_budget_fraction:'0.25',candidate_limit:500},
  optimization:'Explicitly MATERIALIZED candidates: evaluate the sorted 500-candidate shortlist once and reuse it across recursive iterations.',
  method:'Original plan without ANALYZE; original/optimized equality on three candidates; optimized 500 candidates checked against an independent exact-decimal BigInt simulation. One warmup plus seven timed optimized SELECTs.',
  limitations:['Original500-candidate available-scope timing is not comparable: it returned zero rows.',
    'The original recorded500 query hit the existing 30000ms application SQL timeout. No completed original500 median is claimed.',
    'These timings cover a cost-only recorded-price scenario, not available GPU capacity or an optimal scheduler.']};
await db.connect();
try{
  report.database=(await db.query('SELECT version() AS version')).rows[0];
  try{
    const log=await readFile(new URL('../data/http-benchmark.log',import.meta.url),'utf8');
    if(log.includes('recorded-price budget scenario (500 candidates)')&&log.includes('HTTP 504 QUERY_TIMEOUT')){
      await copyFile(new URL('../data/http-benchmark.log',import.meta.url),new URL('recorded-budget-original-timeout.log',output));
      report.original_500={completed:false,sqlstate:'57014',http_status:504,statement_timeout_ms:30000,
        evidence_file:'recorded-budget-original-timeout.log',note:'Observed in the earlier HTTP benchmark; not rerun to manufacture or duplicate the failure.'};
    }
  }catch{}
  console.log('Explain original recorded500 (no execution)');
  report.original_plan=(await db.query('EXPLAIN (FORMAT JSON) '+recorded(before))).rows[0]['QUERY PLAN'][0];
  console.log('Check original/optimized recorded3 equality');
  const small=sql=>recorded(sql).replace('500::bigint AS candidate_limit','3::bigint AS candidate_limit');
  const smallBefore=(await db.query(small(before))).rows;
  const smallAfter=(await db.query(small(after))).rows;
  report.three_candidate_equivalence={before_sha256:hash(smallBefore),after_sha256:hash(smallAfter),rows:smallBefore.length,equivalent:hash(smallBefore)===hash(smallAfter)};
  if(!report.three_candidate_equivalence.equivalent)throw new Error('Small original/optimized result mismatch.');
  console.log('Compute independent recorded500 reference');
  const source=recorded(before);
  const split=source.indexOf('), allocation AS (');
  if(split<0)throw new Error('Allocation CTE marker not found.');
  const candidates=(await db.query(source.slice(0,split)+') SELECT * FROM candidates ORDER BY position')).rows;
  const scale=Math.max(2,...candidates.map(row=>(row.scenario_cost.split('.')[1]??'').length));
  const unit=10n**BigInt(scale);
  const fixed=value=>{const [whole,fraction='']=String(value).split('.');return BigInt(whole)*unit+BigInt(fraction.padEnd(scale,'0'));};
  const centsDivisor=10n**BigInt(scale-2);
  const money=value=>{const cents=(value+centsDivisor/2n)/centsDivisor;return String(cents/100n)+'.'+String(cents%100n).padStart(2,'0');};
  let spent=0n;const byOrg=new Map();const budget=fixed('1000'),cap=fixed('250');
  const reference=candidates.map(row=>{
    const cost=fixed(row.scenario_cost),previous=byOrg.get(row.organization_id)??0n;
    const decision=spent+cost>budget?'total_budget':previous+cost>cap?'organization_cap':'selected';
    if(decision==='selected'){spent+=cost;byOrg.set(row.organization_id,previous+cost);}
    return{position:row.position,job_id:row.job_id,organization_id:row.organization_id,gpu_model:row.gpu_model,
      scenario_cost_usd:money(cost),selected:decision==='selected',decision,
      cumulative_selected_cost_usd:money(spent),remaining_budget_usd:money(budget-spent),
      organization_selected_cost_so_far_usd:money(byOrg.get(row.organization_id)??0n),organization_cap_usd:money(cap)};
  });
  console.log('Warm optimized recorded500');
  let rows=(await db.query(recorded(after))).rows;
  report.independent_reference={rows:reference.length,reference_sha256:hash(reference),optimized_sha256:hash(rows),equivalent:hash(reference)===hash(rows),numeric_arithmetic:'Exact decimal BigInt; no floating-point budget decisions'};
  if(!report.independent_reference.equivalent)throw new Error('Optimized allocation disagrees with exact reference simulation.');
  const timings=[];
  for(let i=0;i<7;i++){
    const start=performance.now();rows=(await db.query(recorded(after))).rows;timings.push(performance.now()-start);
    if(hash(rows)!==hash(reference))throw new Error('Allocation output changed during measurement.');
  }
  report.optimized_500={warmups:1,repetitions:7,median_ms:round(med(timings)),durations_ms:timings.map(round),returned_rows:rows.length,
    selected_rows:rows.filter(row=>row.selected).length,decisions:Object.fromEntries([...new Set(rows.map(row=>row.decision))].map(key=>[key,rows.filter(row=>row.decision===key).length])),result_sha256:hash(rows)};
  if(report.original_500)report.speedup_lower_bound=round(30000/report.optimized_500.median_ms);
  report.optimized_plan=(await db.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+recorded(after))).rows[0]['QUERY PLAN'][0];
  console.log('Optimized recorded500 median '+report.optimized_500.median_ms+'ms; rows '+rows.length);
}catch(error){report.error={code:error.code,message:error.message};throw error;}
finally{
  await writeFile(new URL('budget-benchmark.json',output),JSON.stringify(report,null,2)+'\n');
  if(report.optimized_500)await writeFile(new URL('budget-benchmark.md',output),`# Recorded-price budget allocation performance\n\nMeasured ${report.measured_at}. Same default budget $1000, organization fraction 0.25 and 500 candidate jobs.\n\n- Original recorded500: ${report.original_500?'HTTP 504 at the 30,000 ms SQL timeout; no completed median.':'Original failure evidence not found; inspect the original benchmark log.'}\n- Explicitly materialized shortlist: **${report.optimized_500.median_ms} ms median**, seven runs after one warmup, ${report.optimized_500.returned_rows} returned decisions (${report.optimized_500.selected_rows} selected).\n- ${report.speedup_lower_bound?'Speedup lower bound: greater than '+report.speedup_lower_bound+'× against the timeout threshold.':'No speedup ratio claimed.'}\n- Original/optimized three-candidate results match; all 500 optimized decisions match an independent exact-decimal BigInt simulation.\n\n${report.limitations.map(t=>'- '+t).join('\n')}\n\nPlans, per-run timings and hashes are retained in the JSON companion; the original HTTP error is retained separately.\n`);
  await db.end();
}
