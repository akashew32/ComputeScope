// Isolated local parity gate for the SQL-editor export. Never targets a hosted DB.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import pg from 'pg';
import {readCapture} from '../lib/acquisition.mjs';
import {importLium} from '../lib/lium.mjs';

const connectionString=process.env.DATABASE_URL;
if (!connectionString || !['127.0.0.1','localhost'].includes(new URL(connectionString).hostname)) throw new Error('Validation requires a disposable local PostgreSQL connection.');
const db=new pg.Client({connectionString});
await db.connect();
const suffix=randomBytes(5).toString('hex');
const schemas=['cs_node_'+suffix,'cs_sql_'+suffix];
const report={checked_at:new Date().toISOString(),method:'Independent Node importer versus generated SQL in isolated local schemas',checks:[],passed:false};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const schemaSql=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
const files=['lium-2026-11-12.json.gz','lium-2026-12-11.json.gz','lium-2026-12-11T17-50.json.gz'];
const captures=await Promise.all(files.map(name=>readCapture(new URL('../datasets/'+name,import.meta.url).pathname)));
const exported=await readFile('/workspace/shared/computescope-neon-import.sql','utf8');
const naturalSql=`SELECT p.name AS provider,g.name AS gpu,o.source_name,o.source_offer_id,o.source_url,
  o.native_gpu_name,o.gpu_count,o.rental_mode,o.region,o.revision,
  r.observed_at::text,r.source_updated_at::text,r.price_per_gpu_hour::text,r.currency,r.available
  FROM rental_offers o JOIN providers p USING(provider_id)
  LEFT JOIN gpu_models g USING(gpu_model_id) JOIN rental_observations r USING(offer_id)
  ORDER BY o.source_name,o.source_offer_id,o.revision,r.observed_at`;
const workSql='SELECT * FROM workload_jobs ORDER BY job_id';
let publicJobs;
try {
  publicJobs=(await db.query('SELECT COUNT(*)::int AS n FROM public.workload_jobs')).rows[0].n;
  for (const schema of schemas) {
    await db.query('CREATE SCHEMA '+schema);
    await db.query('SET search_path TO '+schema);
    await db.query(schemaSql);
    await importLium(db,captures[0].payload,{observedAt:captures[0].metadata.observedAt});
    await db.query("INSERT INTO workload_gpu_types(native_gpu_name) VALUES ('validation-type')");
    await db.query("INSERT INTO workload_jobs(job_id,native_gpu_name,organization_id,gpu_request,worker_count,submit_time_seconds,duration_seconds,job_type) VALUES('validation-job','validation-type','validation-org',1,1,0,60,'HP')");
  }
  await db.query('SET search_path TO '+schemas[0]);
  for(const capture of captures.slice(1)) await importLium(db,capture.payload,{observedAt:capture.metadata.observedAt});
  const expected=(await db.query(naturalSql)).rows;
  const expectedWork=(await db.query(workSql)).rows;
  await db.query('SET search_path TO '+schemas[1]);
  await db.query(exported);
  const actual=(await db.query(naturalSql)).rows;
  assert.deepEqual(actual,expected);
  assert.equal(actual.length,2077);
  assert.deepEqual((await db.query(workSql)).rows,expectedWork);
  report.checks.push({case:'All 2077 normalized observations, identities, revisions, microseconds, prices and availability match Node importer exactly',sha256:digest(actual),passed:true});
  await db.query(exported);
  assert.deepEqual((await db.query(naturalSql)).rows,actual);
  report.checks.push({case:'Replay is idempotent across all revisions',passed:true});
  // Alter one isolated test record; immutable replay must reject it atomically.
  await db.query("UPDATE rental_observations SET price_per_gpu_hour=price_per_gpu_hour+1 WHERE offer_id=(SELECT MIN(offer_id) FROM rental_observations WHERE observed_at=$1) AND observed_at=$1",[captures[2].metadata.observedAt]);
  const beforeConflict=(await db.query(naturalSql)).rows;
  await assert.rejects(db.query(exported),/Conflicting replay/);
  assert.deepEqual((await db.query(naturalSql)).rows,beforeConflict);
  report.checks.push({case:'Conflicting replay is rejected without changing other rows',passed:true});
  await db.query("UPDATE rental_observations SET price_per_gpu_hour=price_per_gpu_hour-1 WHERE offer_id=(SELECT MIN(offer_id) FROM rental_observations WHERE observed_at=$1) AND observed_at=$1",[captures[2].metadata.observedAt]);
  // Remove only an earlier test observation that has a later observation.
  // The importer must reject filling this hole out of chronological order.
  await db.query(`DELETE FROM rental_observations WHERE (offer_id,observed_at) IN (
    SELECT r.offer_id,r.observed_at FROM rental_observations r
    WHERE r.observed_at=$1 AND EXISTS(SELECT 1 FROM rental_observations newer
      WHERE newer.offer_id=r.offer_id AND newer.observed_at>r.observed_at)
    ORDER BY r.offer_id LIMIT 1)`,[captures[1].metadata.observedAt]);
  const beforeOutOfOrder=(await db.query(naturalSql)).rows;
  await assert.rejects(db.query(exported),/Out-of-order new capture/);
  assert.deepEqual((await db.query(naturalSql)).rows,beforeOutOfOrder);
  report.checks.push({case:'Older missing observation is rejected without changing other rows',passed:true});
  assert.deepEqual((await db.query(workSql)).rows,expectedWork);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM public.workload_jobs')).rows[0].n,publicJobs);
  report.checks.push({case:'Isolated workload sentinel and public workload count remain unchanged',public_workload_jobs:publicJobs,passed:true});
  report.passed=true;
} finally {
  await db.query('SET search_path TO public');
  // These uniquely named schemas were created solely for this validation.
  for(const schema of schemas) await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
  await db.end();
  await writeFile(new URL('../docs/testing/neon-sql-import-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
