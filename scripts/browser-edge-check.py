"""Browser error/empty/validation checks against the actual web UI and API server.

Requires the normal .env / populated PostgreSQL database, Node 24, and Python
Playwright. Run beside the database: python scripts/browser-edge-check.py
Optional BROWSER_EXECUTABLE and JSON BROWSER_ARGS select a local Chromium.

The temporary localhost server uses the production createApiServer. Normal
requests reach the real database. Fault checks use an actually unreachable
PostgreSQL connection, a real read-only statement timeout, and one test-only
WHERE FALSE wrapper for the budget view's no-candidate case. The wrapper is
necessary because Q10 has no arbitrary organization/GPU filter. No rows are
inserted, changed, or deleted. Network failure is injected only in Playwright.
"""
import json
import os
import pathlib
import subprocess
import time
from datetime import datetime, timezone
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'testing' / 'edge-screenshots'
OUT.mkdir(parents=True, exist_ok=True)
REPORT = ROOT / 'docs' / 'testing' / 'browser-edge-check.json'
report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'checks': [], 'errors': [], 'passed': False}

HARNESS = r"""
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { createDatabase } from './server/database.mjs';
import { createApiServer } from './server/app.mjs';
const real = createDatabase();
const unavailable = createDatabase('postgresql://computescope:unused@127.0.0.1:1/computescope');
let mode = 'normal';
const errors = [];
const db = {
  async query(sql, params) {
    const selected = mode;
    if (selected === 'offline') return unavailable.query(sql, params);
    if (selected === 'empty') return real.query('SELECT * FROM (' + sql + ') AS edge_empty WHERE FALSE', params);
    if (selected === 'delay') await pause(350);
    if (selected === 'timeout') {
      const client = await real.connect();
      try {
        await client.query('BEGIN READ ONLY');
        await client.query("SET LOCAL statement_timeout = '15ms'");
        return await client.query('SELECT pg_sleep(1)');
      } finally { await client.query('ROLLBACK'); client.release(); }
    }
    return real.query(sql, params);
  },
};
const history = await real.query('SELECT offer_id, COUNT(*) AS observations FROM rental_observations GROUP BY offer_id HAVING COUNT(*) > 1 ORDER BY COUNT(*) DESC, offer_id LIMIT 1');
const server = createApiServer({ db, cacheTtlMs: 0, logger: { error(_message, details) { errors.push(details.code); } } });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
console.log(JSON.stringify({ url: 'http://127.0.0.1:' + server.address().port, history: history.rows[0] ?? null }));
const input = createInterface({ input: process.stdin });
input.on('line', async line => {
  const command = JSON.parse(line);
  if (command.mode) {
    mode = command.mode;
    console.log(JSON.stringify({ mode, errors }));
  } else if (command.stop) {
    input.close();
    await new Promise(resolve => server.close(resolve));
    await Promise.all([real.end(), unavailable.end()]);
  }
});
"""

server = subprocess.Popen(['node', '--env-file-if-exists=.env', '--input-type=module', '-e', HARNESS], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
started = time.perf_counter()
browser = None
try:
    first = server.stdout.readline()
    if not first:
        raise RuntimeError('Test API did not start. Check .env and the running local PostgreSQL database.')
    setup = json.loads(first)
    BASE = setup['url']
    report['method'] = 'Production web assets and API routes; real PostgreSQL data. Fault injection is isolated to this ephemeral test process; no application data writes.'
    report['history_offer'] = setup['history']

    def mode(value):
        server.stdin.write(json.dumps({'mode': value}) + '\n')
        server.stdin.flush()
        ack = json.loads(server.stdout.readline())
        assert ack['mode'] == value
        report['observed_database_error_codes'] = ack['errors']

    with sync_playwright() as p:
        kwargs = {'headless': True, 'args': ['--disable-dev-shm-usage'] + json.loads(os.getenv('BROWSER_ARGS', '[]'))}
        if os.getenv('BROWSER_EXECUTABLE'):
            kwargs['executable_path'] = os.environ['BROWSER_EXECUTABLE']
        browser = p.chromium.launch(**kwargs)
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.on('pageerror', lambda error: report['errors'].append(str(error)))
        requests = []
        page.on('request', lambda request: requests.append(request.url) if '/api/' in request.url else None)
        page.goto(BASE + '/#rentals', wait_until='domcontentloaded')

        ids = {'rentals':'01','gpus':'02','providers':'03','history':'04','workloads':'05','organizations':'06','coverage':'07','exposure':'08','spot':'09','budget':'10'}
        endpoints = {'rentals':'/api/rentals','gpus':'/api/gpus','providers':'/api/providers','history':'/api/offers/','workloads':'/api/workloads/summary','organizations':'/api/organizations/demand','coverage':'/api/organizations/market-coverage','exposure':'/api/organizations/price-exposure','spot':'/api/organizations/spot-comparison','budget':'/api/budget-allocation'}

        def ready(allow_error=False):
            page.wait_for_selector('#view[aria-busy="false"]', timeout=45000)
            if not allow_error:
                assert page.locator('.error-state').count() == 0, page.locator('#view').inner_text()

        def nav(name):
            page.evaluate('(name)=>{location.hash=name;}', name)
            page.wait_for_function('(id)=>document.querySelector("#eyebrow").textContent.includes("QUERY "+id) && document.querySelector("#view").getAttribute("aria-busy")==="false"', arg=ids[name], timeout=45000)
            ready()

        def submit(name, allow_error=False):
            with page.expect_response(lambda response: endpoints[name] in urlparse(response.url).path, timeout=45000) as pending:
                page.locator('#filter-form button[type="submit"]').click()
            response = pending.value
            ready(allow_error)
            return response

        def refresh(name, allow_error=False):
            with page.expect_response(lambda response: endpoints[name] in urlparse(response.url).path, timeout=45000) as pending:
                page.locator('#refresh-button').click()
            ready(allow_error)
            return pending.value

        ready()
        # These empties come from normal UI filters against the real dataset.
        filters = [
            ('rentals','gpu','__COMPUTESCOPE_NO_SUCH_GPU__'),
            ('gpus','name','__COMPUTESCOPE_NO_SUCH_GPU__'),
            ('providers','name','__COMPUTESCOPE_NO_SUCH_PROVIDER__'),
            ('history','offer_id','9223372036854775807'),
            ('workloads','native_gpu_name','__COMPUTESCOPE_NO_SUCH_GPU__'),
            ('organizations','organization_id','__COMPUTESCOPE_NO_SUCH_ORG__'),
            ('coverage','organization_id','__COMPUTESCOPE_NO_SUCH_ORG__'),
            ('exposure','organization_id','__COMPUTESCOPE_NO_SUCH_ORG__'),
            ('spot','organization_id','__COMPUTESCOPE_NO_SUCH_ORG__'),
        ]
        for name, field, value in filters:
            nav(name)
            page.locator('#field-' + field).fill(value)
            response = submit(name)
            assert response.status == 200 and response.json()['data'] == []
            assert page.locator('#results .empty-state').count() == 1
            assert page.locator('#export-csv').is_disabled()
            assert page.locator('#next-page').is_disabled()
            report['checks'].append({'case':name + ' empty result','source':'real API and nonexistent UI filter','passed':True})
        page.screenshot(path=str(OUT / 'empty-results.png'), full_page=True)

        # A real offer with multiple saved timestamps must produce real points.
        assert setup['history'], 'At least two real observations of an offer are required for the demo'
        nav('history')
        page.locator('#field-offer_id').fill(str(setup['history']['offer_id']))
        response = submit('history')
        rows = response.json()['data']
        assert len({row['observed_at'] for row in rows}) >= 2
        assert page.locator('.history-chart circle').count() >= 2
        report['checks'].append({'case':'history has multiple real timestamps and plotted points','offer_id':setup['history']['offer_id'],'observations_shown':len(rows),'passed':True})

        # Date-order validation is executed by the actual form handler.
        page.locator('#field-since').fill('2026-12-12T12:00')
        page.locator('#field-until').fill('2026-12-11T12:00')
        before = len(requests)
        page.locator('#filter-form button[type="submit"]').click()
        page.wait_for_timeout(150)
        assert len(requests) == before
        assert 'start time must be before' in page.locator('#toast').inner_text()
        page.screenshot(path=str(OUT / 'invalid-date-range.png'), full_page=True)
        report['checks'].append({'case':'reversed history dates blocked before request','passed':True})

        nav('budget')
        for field, value in [('budget_usd','-1'),('organization_budget_fraction','1.1'),('candidate_limit','0'),('candidate_limit','1.5')]:
            original = page.locator('#field-' + field).input_value()
            page.locator('#field-' + field).fill(value)
            before = len(requests)
            page.locator('#filter-form button[type="submit"]').click()
            page.wait_for_timeout(150)
            assert not page.locator('#field-' + field).evaluate('(e)=>e.checkValidity()')
            assert len(requests) == before, 'Native validation must stop invalid API requests'
            page.locator('#field-' + field).fill(original)
        report['checks'].append({'case':'negative budget, out-of-range organization cap, zero/fractional candidate limits rejected in the UI','passed':True})

        # This passes HTML validity but exceeds the API decimal size contract.
        page.locator('#field-budget_usd').fill('9999999999999')
        response = submit('budget', allow_error=True)
        assert response.status == 400
        assert 'Check the filter values.' in page.locator('.error-state').inner_text()
        assert page.locator('#field-budget_usd').input_value() == '9999999999999'
        page.screenshot(path=str(OUT / 'invalid-api-input.png'), full_page=True)
        page.locator('#review-filters').click()
        assert page.locator('#filter-form').evaluate('(form)=>form.contains(document.activeElement)')
        page.locator('#field-budget_usd').fill('1000')
        submit('budget')
        assert page.locator('#results tbody tr').count() > 0, 'Available-scope candidates must now exist'
        assert 'Selected' in '\n'.join(page.locator('#results tbody tr td:nth-child(6)').all_text_contents())
        report['checks'].append({'case':'real API 400 explained in UI; input preserved; correcting input recovers available allocation','passed':True})

        mode('empty')
        response = refresh('budget')
        assert response.json()['data'] == []
        assert 'No eligible candidates' in page.locator('#results').inner_text()
        assert page.locator('#export-csv').is_disabled()
        assert page.locator('#explore-recorded').count() == 1
        report['checks'].append({'case':'budget no-candidate state','source':'test-only read-only SQL WHERE FALSE wrapper; no fabricated rows or stored changes','passed':True})
        mode('normal')
        refresh('budget')

        # A real refused PostgreSQL connection, through the production server.
        mode('offline')
        response = refresh('budget', allow_error=True)
        assert response.status == 503
        assert 'database is unavailable' in page.locator('.error-state').inner_text()
        assert page.locator('#field-budget_usd').input_value() == '1000'
        page.wait_for_function('()=>document.querySelector("#health-status").textContent.includes("Connection unavailable")')
        assert page.locator('#results tbody tr').count() == 0
        assert 'unused' not in page.locator('#view').inner_text()
        page.screenshot(path=str(OUT / 'database-unavailable.png'), full_page=True)
        mode('normal')
        with page.expect_response(lambda response: '/api/budget-allocation' in response.url):
            page.locator('#retry-button').click()
        ready()
        assert page.locator('#results tbody tr').count() > 0
        page.wait_for_function('()=>document.querySelector("#health-status").textContent.includes("Database connected")')
        report['checks'].append({'case':'real PostgreSQL ECONNREFUSED becomes UI 503, clears old results, preserves filters, and recovers through Try again','passed':True})

        mode('timeout')
        response = refresh('budget', allow_error=True)
        assert response.status == 504
        assert 'query took too long' in page.locator('.error-state').inner_text()
        page.screenshot(path=str(OUT / 'query-timeout.png'), full_page=True)
        mode('normal')
        with page.expect_response(lambda response: '/api/budget-allocation' in response.url):
            page.locator('#retry-button').click()
        ready()
        assert page.locator('#results tbody tr').count() > 0
        report['checks'].append({'case':'real read-only PostgreSQL statement timeout becomes UI 504 and retry recovers','passed':True})

        # Browser-only transport failure leaves production data untouched.
        page.route('**/api/budget-allocation*', lambda route: route.abort('connectionrefused'))
        page.locator('#refresh-button').click()
        ready(allow_error=True)
        assert 'server could not be reached' in page.locator('.error-state').inner_text()
        page.screenshot(path=str(OUT / 'network-unavailable.png'), full_page=True)
        page.unroute('**/api/budget-allocation*')
        with page.expect_response(lambda response: '/api/budget-allocation' in response.url):
            page.locator('#retry-button').click()
        ready()
        report['checks'].append({'case':'Playwright-injected transport failure gives actionable UI error and retry recovers','passed':True})

        # The newest route must remain on screen after an older slow request.
        mode('delay')
        with page.expect_request('**/api/workloads/summary*'):
            page.evaluate('()=>{location.hash="workloads";}')
        page.evaluate('()=>{location.hash="providers";}')
        page.wait_for_function('()=>document.querySelector("#eyebrow").textContent.includes("QUERY 03") && document.querySelector("#view").getAttribute("aria-busy")==="false"', timeout=45000)
        page.wait_for_timeout(1800)
        assert 'QUERY 03' in page.locator('#eyebrow').inner_text()
        assert page.locator('#results h2').inner_text() == 'Providers'
        mode('normal')
        report['checks'].append({'case':'rapid navigation cancels a slow request and does not overwrite the newest view','passed':True})

        # Verify cost semantics, not merely that organizational rows exist.
        nav('spot')
        page.locator('#field-organization_id').fill('')
        page.locator('#field-quote_scope').select_option('available')
        response = submit('spot')
        available_rows = response.json()['data']
        available_comparable = sum(int(row['comparable_jobs']) for row in available_rows)
        if available_comparable == 0:
            assert 'No available spot/on-demand pairs' in page.locator('#view').inner_text()
            assert page.locator('#compare-recorded').count() == 1
            page.screenshot(path=str(OUT / 'available-spot-mode-gap.png'), full_page=True)
            with page.expect_response(lambda response: '/api/organizations/spot-comparison' in response.url) as pending:
                page.locator('#compare-recorded').click()
            ready()
            response = pending.value
        else:
            page.locator('#field-quote_scope').select_option('recorded')
            response = submit('spot')
        rows = response.json()['data']
        comparable = sum(int(row['comparable_jobs']) for row in rows)
        assert page.locator('#field-quote_scope').input_value() == 'recorded'
        assert 'Uses recorded prices regardless of availability' in page.locator('#view').inner_text()
        for row in available_rows:
            if int(row['comparable_jobs']) == 0:
                assert row['comparable_spot_scenario_usd'] is None
                assert row['comparable_on_demand_scenario_usd'] is None
                assert row['spot_savings_pct'] is None
        for row in rows:
            if int(row['comparable_jobs']) == 0:
                assert row['comparable_spot_scenario_usd'] is None
                assert row['comparable_on_demand_scenario_usd'] is None
                assert row['spot_savings_pct'] is None
        if comparable == 0:
            assert 'No comparable spot/on-demand pairs' in page.locator('#view').inner_text()
        assert comparable > 0, 'Fresh recorded prices must support a real spot/on-demand comparison'
        report['checks'].append({'case':'available spot comparison explains missing modes; recorded-price action returns actual comparisons with scope disclosure','available_comparable_jobs_on_page':available_comparable,'recorded_comparable_jobs_on_page':comparable,'rows_on_page':len(rows),'passed':True})
        assert not report['errors'], report['errors']
        assert 'ECONNREFUSED' in report.get('observed_database_error_codes', [])
        assert '57014' in report.get('observed_database_error_codes', [])
        report['passed'] = True
        browser.close()
        browser = None
except Exception as error:
    report['errors'].append(str(error))
    raise
finally:
    report['duration_seconds'] = round(time.perf_counter() - started, 3)
    REPORT.write_text(json.dumps(report, indent=2) + '\n')
    if server.poll() is None:
        try:
            server.stdin.write(json.dumps({'stop': True}) + '\n')
            server.stdin.flush()
            server.wait(timeout=15)
        except (BrokenPipeError, subprocess.TimeoutExpired):
            server.terminate()
    print(json.dumps(report, indent=2))
