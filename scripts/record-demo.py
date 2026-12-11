"""Record a 3m40s silent screen walkthrough for a group member's narration.

Requires Python Playwright + its Chromium/ffmpeg installation and a running app.
Use the paired docs/demo/RECORDING_SCRIPT.md. The submitted video needs human
narration; this script records only the actual application screen.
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
timeline = []
with sync_playwright() as p:
    options = {'headless': True, 'args': ['--disable-dev-shm-usage'] + json.loads(os.getenv('BROWSER_ARGS', '[]'))}
    if os.getenv('BROWSER_EXECUTABLE'): options['executable_path'] = os.environ['BROWSER_EXECUTABLE']
    browser = p.chromium.launch(**options)
    context = browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1,
        record_video_dir=str(OUT / 'raw'), record_video_size={'width':1440,'height':900})
    page = context.new_page()
    started = time.monotonic()
    def mark(name):
        seconds = round(time.monotonic()-started, 3)
        timeline.append({'seconds':seconds,'view':name})
        print(f'{seconds:.1f}s: {name}', flush=True)
    def until(seconds):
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
        ready(); mark(name)
    def submit():
        page.locator('#filter-form button[type="submit"]').click(); ready()
    def recorded():
        page.locator('#field-quote_scope').select_option('recorded'); submit()
    page.goto(BASE, wait_until='domcontentloaded'); ready(); mark('overview')
    until(20); nav('rentals')
    page.locator('#field-gpu').fill('A100'); submit()
    until(30); nav('history')
    # Revision 2 is verified to have two observations in the included snapshots.
    page.locator('#field-offer_id').fill('2'); submit()
    until(44); nav('gpus')
    until(52); nav('providers')
    until(60); nav('workloads')
    page.locator('#field-trace_priority').select_option('HP'); submit()
    until(76); nav('organizations')
    page.locator('#field-organization_id').fill('14'); submit()
    until(90); nav('coverage')
    until(101); recorded(); mark('coverage recorded-price scenario')
    until(111); nav('exposure'); recorded()
    until(130); nav('spot'); recorded()
    until(145); nav('budget')
    page.locator('#explore-recorded').click(); ready()
    page.locator('#page-size').select_option('500'); ready(); mark('500 recorded-price budget decisions')
    until(155)
    page.locator('#field-budget_usd').fill('500')
    page.locator('#field-organization_budget_fraction').fill('0.20'); submit()
    until(158)
    page.locator('#query-info').click()
    until(162)
    page.locator('#run-uncached').click(); ready()
    with page.expect_download() as export:
        page.locator('#export-csv').click()
    export.value.save_as(str(OUT / 'recorded-budget-demo.csv'))
    until(165)
    page.goto((ROOT / 'docs' / 'demo' / 'performance-recording.html').as_uri(), wait_until='load')
    mark('verified performance evidence')
    until(205)
    page.goto(BASE, wait_until='domcontentloaded'); ready(); mark('overview close')
    until(220)
    video = page.video
    context.close()
    video.save_as(str(OUT / 'ComputeScope-Screen-Demo-Silent.webm'))
    browser.close()
receipt = {'recorded_at':datetime.now(timezone.utc).isoformat(),'target_duration_seconds':220,
    'audio':'none; add a group member narration before submission','timeline':timeline,
    'source':'Actual local ComputeScope UI and measured performance evidence; no fabricated app data.'}
(OUT / 'recording-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
print('Screen recording complete. Group member narration still required.',flush=True)
