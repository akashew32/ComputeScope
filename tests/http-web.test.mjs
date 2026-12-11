import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiServer } from '../server/app.mjs';
import { createResponseCache } from '../server/response-cache.mjs';

test('response cache expires, limits memory, and evicts the least recently used entry', () => {
  let clock = 0;
  const cache = createResponseCache({ ttlMs: 100, maxEntries: 2, maxBytes: 1000, now: () => clock });
  cache.set('a', { rows: [1] }); cache.set('b', { rows: [2] });
  assert.deepEqual(cache.get('a').body, { rows: [1] });
  cache.set('c', { rows: [3] });
  assert.equal(cache.get('b'), null);
  assert.ok(cache.get('a')); assert.ok(cache.get('c'));
  clock = 100;
  assert.equal(cache.get('a'), null); assert.equal(cache.get('c'), null);
  cache.set('huge', 'x'.repeat(2000));
  assert.equal(cache.get('huge'), null);
});

test('web/API HTTP boundary serves assets, protects files, caches only successful analytics, and refreshes', async () => {
  let queries = 0;
  const db = { async query() { queries++; return { rows: [{ actual: queries }] }; } };
  const server = createApiServer({ db, cacheTtlMs: 30000, logger: { error() {} } });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(await page.text(), /ComputeScope/);
    for (const path of ['/app.js', '/styles.css']) assert.equal((await fetch(base + path)).status, 200);
    for (const path of ['/.env', '/schema.sql', '/server/database.mjs', '/%2e%2e/.env']) assert.equal((await fetch(base + path)).status, 404, path);
    const head = await fetch(base + '/', { method: 'HEAD' });
    assert.equal(head.status, 200); assert.equal(await head.text(), '');
    const miss = await fetch(base + '/api/rentals');
    const original = await miss.json();
    assert.equal(miss.headers.get('x-cache'), 'MISS'); assert.equal(queries, 1);
    const hit = await fetch(base + '/api/rentals');
    assert.equal(hit.headers.get('x-cache'), 'HIT'); assert.deepEqual(await hit.json(), original); assert.equal(queries, 1);
    const fresh = await fetch(base + '/api/rentals', { headers: { 'Cache-Control': 'no-cache' } });
    assert.equal(fresh.headers.get('x-cache'), 'BYPASS'); assert.equal(queries, 2);
    assert.notDeepEqual(await fresh.json(), original);
    assert.equal((await fetch(base + '/api/rentals?limit=0')).status, 400);
    assert.equal((await fetch(base + '/api/rentals', { method: 'POST' })).status, 405);
    const after = queries;
    await fetch(base + '/api/health'); await fetch(base + '/api/health');
    assert.equal(queries, after + 2, 'health must always check the database');
    db.query = async () => { throw Object.assign(new Error('private credentials'), { code: 'ECONNREFUSED' }); };
    const error = await fetch(base + '/api/providers');
    assert.equal(error.status, 503); assert.ok(!(await error.text()).includes('private credentials'));
    const again = await fetch(base + '/api/providers');
    assert.equal(again.status, 503); assert.notEqual(again.headers.get('x-cache'), 'HIT');
  } finally { await new Promise(resolve => server.close(resolve)); }
});
