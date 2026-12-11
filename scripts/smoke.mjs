import assert from 'node:assert/strict';
import { createApiServer } from '../server/app.mjs';
import { createDatabase } from '../server/database.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
const db = createDatabase();
const server = createApiServer({ db, cacheTtlMs: 30000 });
const receipt = { checked_at: new Date().toISOString(), node: process.version, platform: process.platform, checks: [] };
try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const routes = [
    ['/api/rentals?limit=5','01'], ['/api/gpus?limit=5','02'], ['/api/providers?limit=5','03'],
    ['/api/offers/1/history','04'], ['/api/workloads/summary','05'], ['/api/organizations/demand','06'],
    ['/api/organizations/market-coverage','07'], ['/api/organizations/price-exposure','08'],
    ['/api/organizations/spot-comparison','09'], ['/api/budget-allocation?candidate_limit=20','10'],
  ];
  for (const [path, id] of routes) {
    const started = performance.now();
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const body = await response.json();
    assert.equal(body.meta.query_id, id, path);
    assert.ok(Array.isArray(body.data), path);
    receipt.checks.push({ query: id, status: response.status, rows: body.data.length,
      response_ms: +(performance.now() - started).toFixed(3), cache: response.headers.get('x-cache') });
    console.log(`Q${id}: OK (${body.data.length} rows)`);
  }
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/.env')).status, 404);
  assert.equal((await fetch(base + '/api/rentals?limit=0')).status, 400);
  assert.equal((await fetch(base + '/api/rentals', { method: 'POST' })).status, 405);
  // Prime immediately before measuring a hit: a slower laptop may take longer
  // than the cache TTL to finish the ten distinct queries above.
  await fetch(base + routes[0][0]);
  const hit = await fetch(base + routes[0][0]);
  assert.equal(hit.headers.get('x-cache'), 'HIT');
  const bypass = await fetch(base + routes[0][0], { headers: { 'Cache-Control': 'no-cache' } });
  assert.equal(bypass.headers.get('x-cache'), 'BYPASS');
  receipt.passed = true;
  await mkdir(new URL('../docs/testing/', import.meta.url), { recursive: true });
  await writeFile(new URL('../docs/testing/local-smoke.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
  console.log('All ten API features, web root, cache behavior, and request validation passed.');
} catch (error) {
  console.error('Smoke test failed:', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await new Promise(resolve => server.close(resolve));
  await db.end();
}
