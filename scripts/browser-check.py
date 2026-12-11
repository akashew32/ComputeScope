"""Optional end-to-end check: pip install playwright; playwright install chromium.
Start ComputeScope, then: python scripts/browser-check.py
Set BROWSER_EXECUTABLE only to use a system Chromium installation.
"""
import json
import os
import pathlib
import time
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'testing' / 'screenshots'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.getenv('COMPUTESCOPE_URL', 'http://127.0.0.1:3000')
report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'checks': [], 'errors': []}

with sync_playwright() as p:
    kwargs = {'headless': True, 'args': ['--disable-dev-shm-usage'] + json.loads(os.getenv('BROWSER_ARGS', '[]'))}
    if os.getenv('BROWSER_EXECUTABLE'):
        kwargs['executable_path'] = os.environ['BROWSER_EXECUTABLE']
    browser = p.chromium.launch(**kwargs)
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1)
    page.on('pageerror', lambda error: report['errors'].append(str(error)))
    page.goto(BASE, wait_until='domcontentloaded')
    def ready():
        page.wait_for_selector('#view[aria-busy="false"]', timeout=45000)
        assert page.locator('.error-state').count() == 0, page.locator('body').inner_text()
    def nav(name):
        page.evaluate('(name)=>location.hash=name', name)
        ids = {'rentals':'01','gpus':'02','providers':'03','history':'04','workloads':'05','organizations':'06','coverage':'07','exposure':'08','spot':'09','budget':'10'}
        expected = 'COMPUTE' if name == 'overview' else 'QUERY ' + ids[name]
        page.wait_for_function('(v)=>location.hash==="#"+v.name && document.querySelector("#view").getAttribute("aria-busy")==="false" && document.querySelector("#eyebrow").textContent.includes(v.expected)', arg={'name':name,'expected':expected}, timeout=45000)
        ready()
    def submit():
        page.locator('#filter-form button[type="submit"]').click()
        ready()
    ready()
    assert '466,867' in page.locator('#view').inner_text(), 'Full dataset total missing'
    page.screenshot(path=str(OUT / 'overview-desktop.png'), full_page=True)
    report['checks'].append('Overview renders actual 466,867 workload jobs')
    nav('rentals')
    assert page.locator('#results tbody tr').count() > 0
    page.locator('#field-gpu').fill('A100')
    submit()
    assert page.locator('#results tbody tr').count() > 0
    assert all('A100' in text for text in page.locator('#results tbody tr td:first-child').all_text_contents())
    page.screenshot(path=str(OUT / 'rentals-desktop.png'), full_page=True)
    page.locator('.history-link').first.click()
    nav('history')
    assert page.locator('#results tbody tr').count() > 0
    report['checks'].append('Q1 search filters and Q4 offer-history drilldown')
    for name in ['gpus', 'providers']:
        nav(name)
        assert page.locator('#results tbody tr').count() > 0
        report['checks'].append(name + ' real API data rendered')
    nav('workloads')
    page.locator('#field-trace_priority').select_option('HP')
    submit()
    assert page.locator('#results tbody tr').count() > 0
    assert all(x.strip() == 'HP' for x in page.locator('#results tbody tr td:nth-child(2)').all_text_contents())
    page.screenshot(path=str(OUT / 'workloads-desktop.png'), full_page=True)
    report['checks'].append('Q5 priority filter')
    nav('organizations')
    page.locator('#field-organization_id').fill('14')
    submit()
    assert page.locator('#results tbody tr').count() == 1
    assert page.locator('#results tbody tr td').first.inner_text().strip() == '14'
    report['checks'].append('Q6 exact organization filter')
    for name in ['coverage', 'exposure', 'spot']:
        nav(name)
        assert page.locator('#results tbody tr').count() > 0
        if name == 'coverage':
            assert '169,020' in page.locator('#feature-summary').inner_text(), 'Default coverage page must show actual matched jobs, not only the first unmatched organizations'
            page.screenshot(path=str(OUT / 'coverage-available-desktop.png'), full_page=True)
        page.locator('#field-quote_scope').select_option('recorded')
        submit()
        assert 'Uses recorded prices regardless of availability' in page.locator('#view').inner_text()
        assert page.locator('#results tbody tr').count() > 0
        if name == 'exposure':
            assert page.locator('#results tbody tr td:nth-child(5)').filter(has_text='$').count() > 0
            page.screenshot(path=str(OUT / 'exposure-recorded-desktop.png'), full_page=True)
        report['checks'].append(name + ' available/recorded scopes, disclosure and data')
    nav('budget')
    assert page.locator('#results tbody tr').count() > 0, 'Fresh available quotes must produce real budget candidates'
    assert 'Selected' in '\n'.join(page.locator('#results tbody tr td:nth-child(6)').all_text_contents()), 'Available scope must select jobs under the default budget'
    page.locator('#field-quote_scope').select_option('recorded')
    submit()
    assert page.locator('#results tbody tr').count() > 0
    page.screenshot(path=str(OUT / 'budget-recorded-desktop.png'), full_page=True)
    page.locator('#next-page').click()
    ready()
    assert 'page 2' in page.locator('.table-footer').inner_text()
    page.locator('#previous-page').click()
    ready()
    page.locator('#query-info').click()
    assert page.locator('#detail-dialog').is_visible()
    assert 'query' in page.locator('#dialog-eyebrow').inner_text().lower()
    page.locator('#run-uncached').click()
    ready()
    with page.expect_download() as download:
        page.locator('#export-csv').click()
    download.value.save_as(str(OUT / 'budget-export.csv'))
    page.locator('#field-budget_usd').fill('0')
    submit()
    assert 'Selected' not in '\n'.join(page.locator('#results tbody tr td:nth-child(6)').all_text_contents())
    report['checks'].append('Q10 real available and recorded-price allocations, budget changes, pagination, SQL dialog, uncached query and CSV export')
    page.set_viewport_size({'width': 390, 'height': 844})
    nav('overview')
    ready()
    page.wait_for_function('()=>document.querySelector("#sidebar").getBoundingClientRect().right <= 0')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Mobile page overflows'
    page.screenshot(path=str(OUT / 'overview-mobile.png'), full_page=True)
    page.locator('#menu-button').click()
    assert page.locator('#sidebar').evaluate("e=>e.classList.contains('open')")
    page.locator('.main-nav a[href="#budget"]').click()
    nav('budget')
    page.wait_for_function('()=>document.querySelector("#sidebar").getBoundingClientRect().right <= 0')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Mobile budget page overflows'
    page.screenshot(path=str(OUT / 'budget-mobile.png'), full_page=True)
    report['checks'].append('390px responsive overview, navigation and budget view; no page overflow')
    assert not report['errors'], report['errors']
    report['passed'] = True
    browser.close()
(ROOT / 'docs' / 'testing' / 'browser-check.json').write_text(json.dumps(report, indent=2)+'\n')
print(json.dumps(report, indent=2))
