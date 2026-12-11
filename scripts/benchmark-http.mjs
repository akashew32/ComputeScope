import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import path from 'node:path';
import { createApiServer } from '../server/app.mjs';
import { createDatabase } from '../server/database.mjs';

const repetitions=Number(process.env.BENCHMARK_REPETITIONS??7);
if(!Number.isInteger(repetitions)||repetitions<3||repetitions>30)throw new Error('BENCHMARK_REPETITIONS must be an integer from 3 to 30.');
const outputDir=path.resolve(process.argv[2]??'performance/results');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const round=value=>Math.round(value*1000)/1000;
const median=values=>{const s=[...values].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const db=createDatabase();
const uncachedServer=createApiServer({db,cacheTtlMs:0});
const cachedServer=createApiServer({db,cacheTtlMs:30000});
const servers=[uncachedServer,cachedServer];
const listen=server=>new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port));
});
const close=server=>new Promise(resolve=>server.listening?server.close(resolve):resolve());
const report={measured_at:new Date().toISOString(),repetitions,warmups:1,
  completed:false,
  runtime:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model},
  method:'Two local HTTP servers share the same database pool and optimized SQL. One has caching disabled; one has a 30-second response cache. Each case gets one warmup plus measured repetitions. Duration includes localhost HTTP response and JSON parsing, excludes browser rendering and external network latency.',
  comparison:'optimized-SQL uncached HTTP versus response-cache HIT; not original SQL versus optimized SQL',
  cases:[],limitations:[
    'The before column already includes the applied SQL/index optimizations.',
    'Repeated identical requests measure a warmed response cache; changed filters, a restart or an expired TTL require SQL again.',
    'Available mode restricts quotes to listings explicitly available in the latest stored capture, which still is not live stock.',
    'Recorded mode uses the latest stored exact-hardware USD quote regardless of availability. It is a price scenario, not available capacity.',
    'Localhost measurements exclude remote-hosting network delay and browser rendering. Native Windows/macOS timings are not measured here.'
  ]};
try{
  await mkdir(outputDir,{recursive:true});
  const [uncachedBase,cachedBase]=await Promise.all(servers.map(listen));
  report.database=(await db.query("SELECT version() AS version")).rows[0];
  report.counts=(await db.query(`SELECT
    (SELECT COUNT(*) FROM workload_jobs)::int AS workload_jobs,
    (SELECT COUNT(*) FROM rental_observations)::int AS rental_observations,
    (SELECT COUNT(DISTINCT observed_at) FROM rental_observations)::int AS captures`)).rows[0];
  report.indexes=(await db.query(`SELECT indexname FROM pg_indexes
    WHERE schemaname=current_schema() AND indexname LIKE 'computescope_workload_%_cover_idx'
    ORDER BY indexname`)).rows.map(row=>row.indexname);
  const offer=(await db.query(`SELECT offer_id,COUNT(*) AS observations FROM rental_observations
    GROUP BY offer_id ORDER BY observations DESC,offer_id LIMIT 1`)).rows[0];
  if(!offer)throw new Error('Import rental observations before benchmarking.');
  report.history_offer={offer_id:offer.offer_id,observations:offer.observations};
  const cases=[
    ['01','/api/rentals','rental market'],
    ['02','/api/gpus','exact GPU catalog'],
    ['03','/api/providers','provider summary'],
    ['04',`/api/offers/${offer.offer_id}/history`,'observed offer history'],
    ['05','/api/workloads/summary','workload summary'],
    ['06','/api/organizations/demand','organization demand'],
    ['07','/api/organizations/market-coverage','available-quote coverage'],
    ['08','/api/organizations/price-exposure','available-quote cost scenario'],
    ['09','/api/organizations/spot-comparison','available-quote mode comparison'],
    ['10','/api/budget-allocation?candidate_limit=500&limit=500','available-quote budget scenario'],
    ['07','/api/organizations/market-coverage?quote_scope=recorded','recorded-price coverage'],
    ['08','/api/organizations/price-exposure?quote_scope=recorded','recorded-price cost scenario'],
    ['09','/api/organizations/spot-comparison?quote_scope=recorded','recorded-price mode comparison'],
    ['10','/api/budget-allocation?quote_scope=recorded&candidate_limit=500&limit=500','recorded-price budget scenario (500 candidates)'],
  ];
  async function request(base,url){
    const start=performance.now();
    const response=await fetch(base+url);
    const body=await response.json();
    const duration=performance.now()-start;
    if(!response.ok)throw new Error(`${url}: HTTP ${response.status} ${body.error?.code??''}`);
    return{body,ms:duration,cache:response.headers.get('x-cache'),server_timing:response.headers.get('server-timing')};
  }
  async function measure(base,url,expectedCache){
    await request(base,url);
    const durations=[],headers=[];let body,expectedHash;
    for(let i=0;i<repetitions;i++){
      const result=await request(base,url);body=result.body;
      const resultHash=hash(body);
      if(expectedHash&&resultHash!==expectedHash)throw new Error('Response changed during measurement: '+url);
      expectedHash=resultHash;
      if(result.cache!==expectedCache)throw new Error(`Expected ${expectedCache}, saw ${result.cache} for ${url}`);
      durations.push(result.ms);headers.push({cache:result.cache,server_timing:result.server_timing});
    }
    return{durations_ms:durations.map(round),median_ms:round(median(durations)),min_ms:round(Math.min(...durations)),max_ms:round(Math.max(...durations)),
      returned_rows:body.data.length,result_sha256:hash(body),headers,
      selected_rows:body.meta.query_id==='10'?body.data.filter(row=>row.selected).length:undefined,
      decisions:body.meta.query_id==='10'?Object.fromEntries([...new Set(body.data.map(row=>row.decision))].map(key=>[key,body.data.filter(row=>row.decision===key).length])):undefined};
  }
  for(const [id,url,label] of cases){
    console.log('HTTP '+label);
    const before=await measure(uncachedBase,url,'BYPASS');
    const after=await measure(cachedBase,url,'HIT');
    const equivalent=before.result_sha256===after.result_sha256;
    if(!equivalent)throw new Error('Cached response differs for '+url);
    report.cases.push({query_id:id,label,path:url,quote_scope:url.includes('quote_scope=recorded')?'recorded':(['07','08','09','10'].includes(id)?'available':null),
      before,after,equivalent,speedup:round(before.median_ms/after.median_ms),latency_reduction_pct:round(100*(1-after.median_ms/before.median_ms))});
    // Preserve completed cases if a later feature fails or the run is stopped.
    await writeFile(path.join(outputDir,'http-benchmark.partial.json'),JSON.stringify(report,null,2)+'\n');
  }
  report.completed=true;
  await writeFile(path.join(outputDir,'http-benchmark.json'),JSON.stringify(report,null,2)+'\n');
  const rows=report.cases.map(c=>`| Q${c.query_id} ${c.label} | ${c.before.returned_rows} | ${c.before.median_ms.toFixed(3)} | ${c.after.median_ms.toFixed(3)} | ${c.speedup.toFixed(2)}× | ${c.equivalent?'yes':'NO'} |`).join('\n');
  await writeFile(path.join(outputDir,'http-benchmark.md'),`# ComputeScope HTTP response-cache benchmark\n\nMeasured ${report.measured_at}; ${repetitions} measured repetitions after one warmup for each configuration.\n\n**Comparison: optimized-SQL uncached HTTP versus cached HTTP.** These are not pre-optimization SQL timings. Both servers query the same database. Every cached measured response was a verified HIT and matched the uncached JSON hash.\n\n| Feature | Rows | Uncached median ms | Cached median ms | Speedup | Equal JSON |\n|---|---:|---:|---:|---:|:---:|\n${rows}\n\n${report.limitations.map(t=>'- '+t).join('\n')}\n\nThe JSON companion includes full per-run timings, cache/server timing headers, counts, PostgreSQL version, index names and response hashes.\n`);
  console.log('Saved HTTP benchmark evidence to '+outputDir);
}catch(error){
  report.error={message:error.message,code:error.code};
  await mkdir(outputDir,{recursive:true});
  await writeFile(path.join(outputDir,'http-benchmark.partial.json'),JSON.stringify(report,null,2)+'\n');
  throw error;
}finally{
  await Promise.all(servers.map(close));
  await db.end();
}
