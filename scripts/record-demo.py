"""Record the current 3m40s silent walkthrough for a group member's narration.

Requires Python Playwright + its Chromium/ffmpeg installation and a running app.
Use the paired docs/demo/RECORDING_SCRIPT.md. The submitted video needs human
narration; this script records only the actual application screen.
The frozen three-capture fixture matches the verified Neon data. Set DEMO_FAST=1
to check this walkthrough without timed pauses before making a real recording.
"""
import json
import os
import pathlib
import time
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(os.getenv('DEMO_OUTPUT_DIR', str(ROOT / 'output' / 'demo')))
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.getenv('COMPUTESCOPE_URL', 'http://127.0.0.1:3000')
FAST = os.getenv('DEMO_FAST') == '1'
HISTORY_ID = os.getenv('DEMO_HISTORY_OFFER_ID', '3')
timeline = []
errors = []
with sync_playwright() as p:
    options = {'headless': True, 'args': ['--disable-dev-shm-usage'] + json.loads(os.getenv('BROWSER_ARGS', '[]'))}
    if os.getenv('BROWSER_EXECUTABLE'): options['executable_path'] = os.environ['BROWSER_EXECUTABLE']
    browser = p.chromium.launch(**options)
    context = browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1,
        record_video_dir=str(OUT / 'raw'), record_video_size={'width':1440,'height':900})
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    started = time.monotonic()
    def mark(name):
        seconds = round(time.monotonic()-started, 3)
        timeline.append({'seconds':seconds,'view':name})
        print(f'{seconds:.1f}s: {name}', flush=True)
    def until(seconds):
        if FAST: return
        remaining = seconds - (time.monotonic()-started)
        if remaining > 0: page.wait_for_timeout(remaining*1000)
    def ready():
        page.wait_for_selector('#view[aria-busy="false"]', timeout=45000)
        if page.locator('.error-state').count(): raise RuntimeError(page.locator('.error-state').inner_text())
    def nav(name):
        page.evaluate('(name)=>location.hash=name', name)
        ids = {'rentals':'01','gpus':'02','providers':'03','history':'04','workloads':'05','organizations':'06','coverage':'07','exposure':'08','spot':'09','budget':'10'}
        expected = 'COMPUTE' if name=='overview' else 'QUERY '+ids[name]
        page.wait_for_function('(v)=>location.hash==="#"+v.name && document.querySelector("#eyebrow").textContent.includes(v.expected) && document.querySelector("#view").getAttribute("aria-busy")==="false"', arg={'name':name,'expected':expected}, timeout=45000)
        ready(); page.evaluate('window.scrollTo(0,0)'); mark(name)
    def submit():
        page.locator('#filter-form button[type="submit"]').click(); ready()
    def recorded():
        page.locator('#field-quote_scope').select_option('recorded'); submit()
    def rows(count):
        page.locator('#page-size').select_option(str(count)); ready()
        page.evaluate('window.scrollTo(0,0)')
    def capture(name):
        page.screenshot(path=str(OUT / (name + '.png')))
    page.goto(BASE, wait_until='domcontentloaded'); ready(); mark('overview')
    assert '466,867' in page.locator('#view').inner_text()
    capture('01-overview')
    until(18); nav('rentals')
    page.locator('#field-gpu').fill('A100'); submit()
    until(25)
    page.locator('#field-available').select_option('true'); submit()
    assert page.locator('#results tbody tr').count() > 0
    mark('A100 saved-available rental offers')
    until(32); nav('history')
    # In the packaged fixture, revision 3 has real quotes $0.22 -> $0.20 -> $0.20.
    # IDs are database-local; override DEMO_HISTORY_OFFER_ID for another import.
    page.locator('#field-offer_id').fill(HISTORY_ID); submit()
    assert page.locator('#results tbody tr').count() == 3
    assert '-9.09%' in page.locator('#results').inner_text()
    capture('02-history')
    until(48); nav('gpus')
    until(58); nav('providers')
    until(68); nav('workloads')
    page.locator('#field-trace_priority').select_option('HP'); submit()
    until(84); nav('organizations')
    page.locator('#field-organization_id').fill('14'); submit()
    until(99); nav('coverage')
    assert page.locator('#field-quote_scope').input_value() == 'available'
    assert '169,020' in page.locator('#feature-summary').inner_text()
    assert page.locator('#results tbody tr').count() == 84
    capture('03-coverage-available')
    until(117); nav('exposure'); rows(100)
    assert page.locator('#field-quote_scope').input_value() == 'available'
    capture('04-cost-exposure')
    until(135); nav('spot')
    assert page.locator('#compare-recorded').count() == 1
    until(140)
    page.locator('#compare-recorded').click(); ready(); rows(100)
    assert 'Uses recorded prices regardless of availability' in page.locator('#view').inner_text()
    mark('Q9 explicitly labeled recorded-price comparison')
    capture('05-recorded-spot-comparison')
    until(155); nav('budget'); rows(500)
    assert page.locator('#field-quote_scope').input_value() == 'available'
    assert page.locator('#results tbody tr').count() == 500
    decisions = [x.strip() for x in page.locator('#results tbody tr td:nth-child(6)').all_text_contents()]
    assert decisions.count('Selected') == 69, decisions.count('Selected')
    mark('500 available-price budget decisions; 69 selected')
    capture('06-budget-available')
    until(169)
    page.locator('#results').scroll_into_view_if_needed()
    until(174); page.evaluate('window.scrollTo(0,0)')
    until(177)
    page.locator('#field-budget_usd').fill('500')
    page.locator('#field-organization_budget_fraction').fill('0.20'); submit()
    page.evaluate('window.scrollTo(0,0)')
    mark('budget changed to $500 with 20% organization cap')
    until(185)
    page.locator('#query-info').click()
    until(188)
    page.locator('#run-uncached').click(); ready()
    with page.expect_download() as export:
        page.locator('#export-csv').click()
    export.value.save_as(str(OUT / 'available-budget-demo.csv'))
    until(192)
    page.goto((ROOT / 'docs' / 'demo' / 'performance-recording.html').as_uri(), wait_until='load')
    mark('earlier controlled two-capture performance evidence')
    capture('07-performance-evidence')
    until(212)
    page.goto(BASE, wait_until='domcontentloaded'); ready(); mark('overview close')
    until(220)
    assert not errors, errors
    video = page.video
    context.close()
    video.save_as(str(OUT / 'ComputeScope-Demo-Updated-Silent.webm'))
    browser.close()
receipt = {'recorded_at':datetime.now(timezone.utc).isoformat(),'target_duration_seconds':220,'fast_check':FAST,
    'audio':'none; add a group member narration before submission','timeline':timeline,
    'source':'Actual local ComputeScope UI with the same three public captures verified in the existing Neon database.',
    'fixture':{'workload_jobs':466867,'rental_observations':2077,'rental_captures':3,
        'q7_available_matched_jobs':169020,'q10_available_candidates':500,'q10_available_selected':69},
    'performance_note':'The separate performance card uses the earlier frozen 1,335-observation, two-capture fixture. These are not new Neon measurements.',
    'page_errors':errors}
(OUT / 'recording-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
print('Screen recording complete. Group member narration still required.',flush=True)
