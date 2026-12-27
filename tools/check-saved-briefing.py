"""Exercise place profiles, deduplication and overdue versus verified empty UI locally."""
from datetime import datetime, timedelta, timezone
import os
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1].rstrip('/')
NOW = datetime.now(timezone.utc)


def stamp(minutes):
    return (NOW - timedelta(minutes=minutes)).isoformat()


def check(browser, width, scenario):
    mobile = width < 600
    page = browser.new_page(viewport={'width':width, 'height':844}, has_touch=mobile,
                            service_workers='block', reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""localStorage.setItem('app_lang', JSON.stringify('en'));
    if (!localStorage.getItem('ndw-saved-places')) {
      localStorage.setItem('ndw-saved-places', JSON.stringify([{id:'us-CA',threshold:1},{id:'us-NV',threshold:1}]));
    }""")
    feed_age = 45 if scenario == 'old' else 2
    features = []
    if scenario == 'shared':
        features.append({'type':'Feature','properties':{
            'id':'shared-test-item','areaDesc':'Two test zones','event':'Fixture notice','status':'Actual',
            'messageType':'Alert','geocode':{'UGC':['CAZ001','NVZ002']},'severity':'Minor',
            'sent':stamp(10),'effective':stamp(10),'expires':stamp(-10)}})

    def intercept(route):
        url = route.request.url
        if not url.startswith((BASE+'/', 'data:', 'blob:')):
            return route.abort()
        path = urlsplit(url).path
        if path.endswith(('nws-active-alerts.json','global-earthquakes.json','gdacs-events.json')):
            if scenario == 'failed':
                return route.fulfill(status=503,body='unavailable')
            if path.endswith('nws-active-alerts.json'):
                return route.fulfill(json={'type':'FeatureCollection','features':features,
                                           'checkedAt':stamp(feed_age),'updated':stamp(feed_age+1)})
            age = 120 if scenario == 'old' else 2
            if path.endswith('global-earthquakes.json'):
                return route.fulfill(json={'source':'USGS','earthquakes':[],'fetchedAt':stamp(age)})
            return route.fulfill(json={'features':[], 'source':'GDACS','checkedAt':stamp(age),
                                       'currentFeed':'https://www.gdacs.org/xml/rss.xml'})
        return route.continue_()

    page.route('**/*',intercept)
    page.goto(BASE+'/#/home',wait_until='domcontentloaded')
    prompt = page.locator('#analyticsPrompt[open] [data-value=decline]')
    if prompt.count():
        prompt.click()
    us = page.locator('[data-monitor=bulletins]')
    glob = page.locator('[data-monitor=global]')
    state = {'old':'previous','failed':'unavailable'}.get(scenario,'current')
    expect(us).to_have_attribute('data-state',state,timeout=18000)
    expect(glob).to_have_attribute('data-state',state,timeout=18000)
    checked = state == 'current'
    wanted = '1' if features else '0' if checked else '—'
    expect(us.locator('[data-home-kpi]').first).to_have_text(wanted)
    expect(glob.locator('[data-home-kpi]')).to_have_text(['0','0'] if checked else ['—','—'])
    places = page.locator('[data-saved-panel]').first
    stats = places.locator('.places-risk-summary')
    expect(stats).to_contain_text('Places checked ' + ('2' if checked else '0') + ' / 2')
    expect(stats).to_contain_text('Reports at checked places '+wanted)
    if scenario == 'empty':
        expect(places.locator('.saved-report-stats strong')).to_have_text(['0','0'])
        page.context.set_offline(True)
        expect(places.locator('.saved-report-stats strong')).to_have_text(['—','—'])
        expect(stats).to_contain_text('Reports at checked places —')
    if scenario == 'shared':
        for code,profile in [('CA','home'),('NV','travel')]:
            places.locator('[data-watch-profile=us-'+code+']').select_option(profile)
        places.locator('[data-watch-group=travel]').click()
        expect(places.locator('[data-watch-profile]')).to_have_count(1)
        expect(stats).to_contain_text('Places checked 1 / 1')
        expect(places.locator('[data-watch-profile=us-NV]')).to_have_value('travel')
        page.reload(wait_until='domcontentloaded')
        expect(places.locator('[data-watch-profile=us-CA]')).to_have_value('home')
        expect(stats).to_contain_text('Reports at checked places 1')
        places.locator('a[href*="source=nws"]').first.click()
        expect(page.locator('.report-facts dd').last).to_have_text('shared-test-item')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors, errors
    print('PASS',width,scenario,'saved briefing and homepage monitoring')
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),args=['--disable-webgl'])
    try:
        for args in [(390,'shared'),(1366,'shared'),(390,'empty'),(390,'failed'),(390,'old')]:
            check(browser,*args)
    finally:
        browser.close()
