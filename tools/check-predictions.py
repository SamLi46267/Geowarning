"""Test point routing, source separation and the Predictions UI on a local build."""
from datetime import datetime, timezone
import json
import os
import sys
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
points = json.load(urlopen(base + '/public-data/forecasts.json'))['points']
stamp = max(p['at'] for p in points)
# Regional snapshots can be several hours newer than the forecast publication.
checked = [json.load(urlopen(base + '/public-data/'+region+'-alerts.json'))['checkedAt']
           for region in ('europe','japan')]
now = max([datetime.fromtimestamp(stamp / 1000, timezone.utc)] +
          [datetime.fromisoformat(s.replace('Z','+00:00')) for s in checked])


def run(browser, width, lang):
    mobile = width < 800
    page = browser.new_page(viewport={'width': width, 'height': 880}, has_touch=mobile,
                            service_workers='block', reduced_motion='reduce')
    page.set_default_timeout(18000)
    page.clock.set_fixed_time(now)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('app_lang',JSON.stringify(" + json.dumps(lang) + "))")

    def local(route):
        url = route.request.url
        if url.startswith(base + '/') and 'three.min.js' not in url:
            return route.continue_()
        requests.append(url)
        route.abort()

    page.route('**/*', local)

    def visit(route):
        page.goto(base + '/#/' + route, wait_until='domcontentloaded')
        decline = page.locator('#analyticsPrompt[open] [data-value=decline]')
        if decline.count():
            decline.click()

    def tap(selector):
        target = page.locator(selector)
        target.tap() if mobile else target.click()

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert page.locator('.pred-page .fc-tabs button').evaluate_all(
            '(els)=>els.every(b=>b.clientWidth+1>=b.scrollWidth)')

    visit('regional?region=europe')
    panel = page.locator('[data-reg-forecast]')
    tap('.rm-rows [data-name=France]')
    expect(panel).to_contain_text('Paris')
    tap('[data-reg-forecast] .pred-open')
    expect(page.locator('.pred-point h2')).to_have_text('Paris')
    expect(page.locator('#view')).not_to_be_visible()
    assert 'place=world%3Aparis' in page.url
    page.go_back()
    expect(page.locator('select[name=countries]')).to_have_value('France')
    visit('regional?region=japan')
    tap('.rm-rows [data-name=Hokkaido]')
    expect(panel).to_contain_text('Sapporo')
    tap('[data-reg-forecast] .pred-other')
    expect(page.locator('#predictionForecast input[type=search]')).to_be_focused()
    expect(page.locator('.fc-output')).to_contain_text('Sapporo')
    assert not any('43.067' in url for url in requests)
    page.go_back()
    expect(page.locator('select[name=prefectures]')).to_have_value('Hokkaido')

    visit('map')
    page.locator('.ch-city[data-city="110100"]').first.dispatch_event('click')
    tap('#cityInspection .pred-open')
    expect(page.locator('.fc-row select').first).to_have_value('cn:110100')
    page.go_back()
    expect(page.locator('#cityInspection .pred-open')).to_be_visible()
    visit('bulletins')
    page.locator('.bulletin-state[data-state=NC]').first.dispatch_event('click')
    tap('[data-us-forecast] .pred-open')
    expect(page.locator('.pred-point')).to_contain_text('Albemarle')
    page.go_back()
    expect(page.locator('.bulletin-actions select')).to_have_value('NC')

    visit('global')
    page.locator('.global-map-options').wait_for()
    if not page.locator('.global-map-options').evaluate('e=>e.open'):
        tap('.global-map-options>summary')
    page.locator('[data-g=country-select]').select_option('France')
    expect(page.locator('[data-global-forecast]')).to_contain_text('Paris')
    tap('[data-country-outlook]')
    expect(page.locator('.pred-point h2')).to_have_text('Paris')
    page.go_back()
    expect(page.locator('[data-g=country-select]')).to_have_value('France')
    page.locator('[data-g=country-select]').select_option('Norway')
    expect(page.locator('[data-global-forecast]')).to_contain_text('Oslo')
    tap('#navbar a[href="#/predictions"]:visible')
    expect(page.locator('.pred-point')).to_be_visible()
    for hours in (6, 12, 24, 48, 72, 168):
        tap('#predictionForecast [data-hours="%d"]' % hours)
        expect(page.locator('.pred-sample')).to_have_count(7 if hours == 168 else hours)
        expect(page.locator('.fc-details tbody tr')).to_have_count(hours)
        if hours != 24:
            expect(page.locator('#predictionForecast .wx-panel')).to_be_hidden()
        fits()
    assert page.locator('.pred-temp .pred-symbol').evaluate("e=>getComputedStyle(e).animationName") == 'none'
    tap('.pred-jump button:nth-child(2)')
    expect(page.locator('.pred-world circle')).to_have_count(len(points))
    tap('#predictionMap [data-scope=earth]')
    expect(page.locator('#predictionMap [data-scope=world]')).to_have_attribute('aria-pressed','true',timeout=18000)
    expect(page.locator('.pred-world circle')).to_have_count(len(points))
    tap('#predictionMap [data-scope=cn]')
    page.locator('#predictionMap [data-metric]').select_option('gust')
    page.locator('#predictionMap [data-ref="cn:110100"]').first.dispatch_event('click')
    expect(page.locator('.fc-row select').first).to_have_value('cn:110100')
    expect(page.locator('#predictionMap [data-metric]')).to_have_value('gust')
    expect(page.locator('#predictionMap [data-scope=cn]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('.pred-sample')).to_have_count(7)
    page.locator('#predictionForecast input[type=search]').fill('11.123, 23.456')
    tap('#predictionForecast form button')
    expect(page.locator('[data-fetch]')).to_be_visible()
    assert '11.123' not in page.url and not any('11.123' in url for url in requests)
    page.locator('#predictionForecast .fc-row select').first.select_option('world:tokyo')
    page.clock.set_fixed_time(datetime.fromtimestamp((stamp + 13*3600000)/1000, timezone.utc))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(page.locator('.pred-sample')).to_have_count(0)
    expect(page.locator('#predictionMap circle[data-ref]')).to_have_count(0)
    assert not errors, errors
    print('PASS Predictions', width, lang, 'regions, map return, controls, fallback, privacy, expiry', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.webkit.launch() if os.getenv('NDW_WEBKIT') else pw.chromium.launch(
        executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'))
    for w, language in [(390, 'ja'), (1320, 'en')]:
        run(browser, w, language)
    browser.close()
