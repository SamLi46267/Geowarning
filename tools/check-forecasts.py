"""Local staged Chromium smoke tests with external APIs blocked."""
from playwright.sync_api import sync_playwright, expect
from datetime import datetime, timezone
import sys, json, os
from urllib.request import urlopen

base = (sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3846').rstrip('/')
points = json.load(urlopen(base+'/public-data/forecasts.json'))['points']
now = datetime.fromtimestamp(max(p['at'] for p in points)/1000,timezone.utc)

def check(browser,width):
    errors, requests = [], []
    page = browser.new_page(viewport={'width':width,'height':850},has_touch=width<900,service_workers='block')
    page.set_default_timeout(15000)
    page.clock.set_fixed_time(now)
    page.on('pageerror',lambda e: errors.append(str(e)))
    def local(route):
        if route.request.url.startswith((base+'/', 'blob:', 'data:')):
            return route.continue_()
        requests.append(route.request.url)
        route.abort()
    page.route('**/*',local)
    def visit(route):
        page.goto(base+'/#/'+route)
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    visit('home')
    consent=page.locator('#analyticsPrompt[open] [data-value=decline]')
    if consent.count():
        consent.click()
    expect(page.locator('#homeForecast .wx-panel')).to_have_count(0)
    page.locator('#homeForecast .pred-open').click()
    home=page.locator('#predictionForecast')
    home.locator('input').fill('Tokyo')
    home.locator('form button').click()
    home.locator('.fc-results button').first.click()
    expect(home.locator('.pred-point h2')).to_contain_text('Tokyo')
    home.locator('[data-hours="168"]').click()
    expect(home.locator('.fc-details tbody tr')).to_have_count(168)
    fits()
    home.locator('input').fill('France')
    home.locator('form button').click()
    expect(home.locator('.fc-results')).to_contain_text('× 5')
    home.locator('input').fill('11.123, 22.234')
    home.locator('form button').click()
    expect(home.locator('[data-fetch]')).to_be_visible()
    assert not any('11.123' in u for u in requests)
    home.locator('[data-fetch]').click()
    expect(home.locator('.fc-output')).to_contain_text('unavailable')
    home.locator('.fc-row select').select_option('cn:110100')
    expect(home.locator('.pred-point h2')).to_contain_text('Beijing')
    replay=page.locator('#forecastSkill details').last
    replay.locator('summary').click()
    expect(replay.locator('[role=status]')).to_contain_text('UTC')
    visit('china')
    page.locator('#cnForecast .pred-open').click()
    page.locator('#predictionMap [data-scope=cn]').click()
    expect(page.locator('#predictionMap .fc-mini circle').first).to_be_attached()
    page.locator('#predictionMap [data-metric]').select_option('gust')
    fits()
    visit('bulletins?state=CA')
    expect(page.locator('[data-us-forecast] .pred-mini-title')).to_contain_text('California')
    page.locator('[data-us-forecast] .pred-open').click()
    page.locator('#predictionMap [data-scope=us]').click()
    expect(page.locator('#predictionMap .fc-mini svg')).to_be_visible()
    fits()
    visit('global')
    page.locator('[data-g=outlook-time][data-v="48"]').click()
    for projection in ('3d','2d'):
        page.locator('[data-g=projection][data-v="'+projection+'"]').click()
        page.locator('[data-outlook-point]').select_option('0')
        modal=page.locator('dialog.fc-modal')
        modal.locator('.pred-open').click()
        expect(home.locator('.fc-details tbody tr')).to_have_count(48)
        page.go_back()
        expect(page.locator('[data-outlook-point]')).to_be_visible()
        fits()
    page.locator('[data-g=outlook-time][data-v="0"]').click()
    expect(page.locator('[data-outlook-point]')).to_have_count(0)
    assert not errors,errors
    print('Passed',width,flush=True)
    page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
    for width in (390,1320):
        check(b,width)
    b.close()
