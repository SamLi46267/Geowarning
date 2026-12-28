"""Regressions for the published forecast snapshot. No provider requests."""
import json
import os
import sys
from datetime import datetime, timezone
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
snapshot = json.load(urlopen(base+'/public-data/disaster-outlook.json'))
now = datetime.fromtimestamp(max(feed['checked'] for feed in snapshot['feeds'].values())/1000, timezone.utc)


def run(browser, width, lang, missing=False):
    p = browser.new_page(viewport={'width':width, 'height':850}, has_touch=width<750,
                         service_workers='block', reduced_motion='reduce' if width < 750 else 'no-preference')
    p.set_default_timeout(15000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.clock.set_fixed_time(now)
    p.add_init_script(f"localStorage.setItem('app_lang',JSON.stringify('{lang}'))")
    p.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    if missing:
        p.route('**/disaster-outlook.json',lambda r:r.fulfill(status=503))
    p.goto(base+'/#/predictions',wait_until='domcontentloaded')
    decline = p.locator('#analyticsPrompt[open] [data-value=decline]')
    if decline.count():
        decline.click()
    p.locator('.pred-jump button').nth(2).click()
    for kind in ('river','drought','cyclone','quake'):
        p.locator(f'[data-hz={kind}]').click()
        root = p.locator('#predictionHazards')
        expect(root).to_have_attribute('data-hazard',kind)
        expect(root.locator('footer a').first).to_be_visible()
        if missing or kind not in snapshot['feeds']:
            expect(root.locator('[role=status]')).to_be_visible()
            expect(root.locator('.hz-earth button')).to_have_count(0)
            continue
        sites = root.locator('[data-hz-site]')
        expect(sites).to_be_visible()
        sites.select_option(index=0)
        times = root.locator('[data-time]')
        if times.count()>1:
            times.nth(1).click()
            expect(times.nth(1)).to_have_attribute('aria-pressed','true')
        assert root.locator('.hz-series [aria-pressed=true]').count()==1
        assert root.locator('[data-site][aria-pressed=true]').count()==1
        assert root.locator('.hz-readout strong').inner_text().split(' ')[0]==root.locator('.hz-series [aria-pressed=true] b').inner_text()
        if sites.locator('option').count()>1:
            sites.select_option(index=1)
            expect(times.first).to_have_attribute('aria-pressed','true')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), (lang,kind)
        assert 'UTC' in root.locator('.hz-readout').inner_text()
    assert not errors,errors
    print('PASS hazard outlooks',width,lang,'unavailable' if missing else 'published at check time')
    p.close()


with sync_playwright() as pw:
    b = pw.webkit.launch() if os.getenv('NDW_WEBKIT') else pw.chromium.launch(
        executable_path='/usr/bin/chromium', args=['--disable-webgl'])
    for size, language in [(390,'zh'), (1366,'en'), (360,'fr'), (820,'ja'), (412,'it'), (375,'es')]:
        run(b,size,language)
    run(b,390,'en',True)
    b.close()
