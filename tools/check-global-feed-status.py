"""Offline Chromium check of independent USGS/GDACS empty states on the 2D fallback.

Run with a local GeoWarning preview URL as the first argument. All public feed
requests are intercepted, and each scenario gets a new browser context.
"""
from datetime import datetime, timedelta, timezone
import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect


BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3973').rstrip('/')
AS_OF = datetime(2026, 12, 26, 8, tzinfo=timezone.utc)
USGS = '/public-data/global-earthquakes.json'
GDACS = '/public-data/gdacs-events.json'


def check(browser, quake_minutes, gdacs_minutes, quake_count, gdacs_count, advance=False):
    p = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce',
                         has_touch=True, is_mobile=True, service_workers='block')
    if advance:
        p.clock.install(time=AS_OF)
    else:
        p.clock.set_fixed_time(AS_OF)
    p.add_init_script('localStorage.setItem("app_lang",JSON.stringify("en"))')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))

    def fixture(route):
        url = route.request.url
        if not url.startswith((BASE + '/', 'data:', 'blob:')):
            return route.abort()
        path = urlparse(url).path
        if path not in (USGS, GDACS):
            return route.continue_()
        age = quake_minutes if path == USGS else gdacs_minutes
        if age is None:
            return route.fulfill(status=503, body='Unavailable')
        stamp = (AS_OF - timedelta(minutes=age)).isoformat()
        if path == USGS:
            return route.fulfill(json={'fetchedAt': stamp, 'source': 'USGS',
                                       'earthquakes': [], 'summary': {'count': 0}})
        return route.fulfill(json={'checkedAt': stamp, 'source': 'GDACS',
                                   'currentFeed': 'https://www.gdacs.org/xml/rss.xml',
                                   'count': 0, 'features': []})

    p.route('**/*', fixture)
    p.goto(BASE + '/#/global', wait_until='domcontentloaded')
    close = p.locator('#analyticsPrompt[open] [data-value=decline]')
    if close.count():
        close.click()
    expect(p.locator('.flat-points')).to_be_visible()
    verified = quake_count == gdacs_count == '0'
    expect(p.locator('.gkpi b')).to_have_text([quake_count, gdacs_count, '—', quake_count, quake_count])
    expect(p.locator('[data-g=list-source] strong')).to_have_text([gdacs_count, quake_count])
    expect(p.locator('[data-map-count]')).to_have_text('0' if verified else '—')
    p.locator('.map-projection [data-v=fullscreen]').tap()
    expect(p.locator('.watch-counts b')).to_have_text([quake_count, gdacs_count])
    expect(p.locator('.watch-head strong')).to_have_attribute('data-status', 'live' if verified else 'stale')
    if advance:
        # An open map ages out GDACS and USGS independently without navigation.
        p.clock.fast_forward(30 * 60000 + 5)
        expect(p.locator('.watch-counts b')).to_have_text(['0', '—'])
        expect(p.locator('.watch-head strong')).to_have_attribute('data-status', 'stale')
        p.clock.fast_forward(30 * 60000 + 5)
        expect(p.locator('.watch-counts b')).to_have_text(['—', '—'])
    elif verified:
        p.context.set_offline(True)
        expect(p.locator('.watch-counts b')).to_have_text(['—', '—'])
        expect(p.locator('.watch-head strong')).to_have_attribute('data-status', 'stale')
    assert not errors, errors
    print('PASS fallback counts and fullscreen status, feed ages in minutes',
          quake_minutes, gdacs_minutes, '(advancing clock)' if advance else '')
    p.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN', '/usr/bin/chromium'),
                                     args=['--disable-webgl'])
        expect.set_options(timeout=18000)
        for case in [(0, 0, '0', '0'), (60, 30, '—', '—'), (None, None, '—', '—'),
                     (None, 0, '—', '0'), (0, 30, '0', '—')]:
            check(browser, *case)
        check(browser, 0, 0, '0', '0', advance=True)
        browser.close()
