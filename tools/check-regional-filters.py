"""Check a staged regional dashboard without depending on live alert activity."""
import os
import sys
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
now = datetime.now(timezone.utc)


def stamp(minutes):
    return (now + timedelta(minutes=minutes)).isoformat()


countries = [
    dict(name='Austria', code='AT', checkedAt=stamp(-1), ok=True),
    dict(name='Germany', code='DE', checkedAt=stamp(-5), ok=False),
]
alerts = [dict(id=str(i), country='Austria', area='Test area', event='Wind',
               effective=stamp(-10), expires=stamp(60), severity='moderate') for i in range(14)]
alerts += [dict(alerts[0], id='de', country='Germany'),
           dict(alerts[0], id='future', effective=stamp(30)),
           dict(alerts[0], id='fog', event='Fog', severity='severe')]
eu = dict(source='MeteoAlarm', version=2, alerts=alerts, countries=countries, checkedAt=stamp(0))
jp = dict(source='JMA', version=2, reports=[], coverage=dict(weather=True, quake=True, tsunami=True),
          weatherAsOf=stamp(-3), checkedAt=stamp(0), prefectures=[dict(code='13', name='Tokyo', ja='東京都')],
          alerts=[dict(kind='weather', id='wx:test', prefecture='Tokyo', area='Test area', event='Snow',
                       grade=2, level='advisory', category='active', confirmed=True, issued=stamp(-20))])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'))
    for width in (390, 1320):
        page = browser.new_page(viewport={'width': width, 'height': 880}, service_workers='block', has_touch=width<500)
        page.set_default_timeout(6000)
        page.route('**/*',lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        page.route('**/public-data/europe-alerts.json',lambda r: r.fulfill(json=eu))
        page.route('**/public-data/japan-alerts.json',lambda r: r.fulfill(json=jp))
        page.goto(base+'/#/regional?region=europe')
        prompt = page.locator('#analyticsPrompt[open] [data-value=decline]')
        if prompt.count():
            prompt.click()
        expect(page.locator('[data-total]')).to_have_text('15')
        expect(page.locator('[data-reg-meta]')).to_contain_text('Partial')
        expect(page.locator('.reg-item')).to_have_count(12)
        expect(page.locator('.rm-stage path[data-area]')).to_have_count(2)
        expect(page.locator('.rm-rows [data-name=Germany] strong')).to_have_text('—')
        expect(page.locator('.rm-rows [data-name=Austria] strong')).to_have_text('15')
        pin = page.locator('.rm-stage g[data-area=AT]')
        if width < 500:
            pin.tap()
        else:
            pin.hover()
            expect(page.locator('.rm-tip')).to_contain_text('Austria')
            pin.click()
        expect(page.locator('.reg-filter [name=countries]')).to_have_value('Austria')
        expect(page.locator('.rm-stage path[data-area]')).to_have_count(2)
        page.locator('.rm-controls button').first.click()
        expect(page.locator('.rm-stage svg')).not_to_have_attribute('viewBox','0 0 1000 800')
        page.locator('.mt-toggle').click()
        page.locator('.mt-tile[data-type=borders]').click()
        expect(page.locator('.rm-stage .mt-outgoing')).to_have_count(0)
        expect(page.locator('.rm-stage image')).to_be_hidden()
        page.locator('.reg-filter button').click()
        expect(page.locator('.rm-stage svg')).to_have_attribute('viewBox','0 0 1000 800')
        expect(page.locator('.reg-filter [name=countries]')).to_have_value('')
        page.locator('[data-more]').click()
        expect(page.locator('.reg-item')).to_have_count(15)
        page.locator('.reg-filter [name=types]').select_option('fog')
        expect(page.locator('.reg-item')).to_have_count(1)
        expect(page.locator('.rm-rows [data-name=Austria] strong')).to_have_text('1')
        page.locator('.reg-filter [name=levels]').select_option('moderate')
        expect(page.locator('.reg-item')).to_have_count(0)
        page.locator('.reg-filter button').click()
        page.locator('.reg-filter [name=countries]').select_option('Germany')
        expect(page.locator('[data-results] h2')).to_contain_text('—')
        expect(page.locator('[data-results] summary')).to_contain_text('unconfirmed')
        page.locator('[data-reg-tab=japan]').click()
        expect(page.locator('[data-total]')).to_have_text('1')
        expect(page.locator('.rm-stage g[data-area="13"]')).to_have_count(1)
        page.locator('.rm-rows button').first.press('Enter')
        expect(page.locator('.reg-filter [name=prefectures]')).to_have_value('Tokyo')
        page.locator('.rm-selected button').first.click()
        expect(page.locator('.reg-filter [name=prefectures]')).to_have_value('')
        page.locator('.reg-filter input').fill('東京都')
        expect(page.locator('.reg-item')).to_have_count(1)
        page.locator('.regional-detail').click()
        expect(page.locator('.report-source')).to_contain_text('In effect')
        expect(page.locator('.report-facts')).to_contain_text('Advisory')
        page.goto(base+'/#/home')
        for key, count in [('europe',15),('japan',1)]:
            expect(page.locator('[data-reg-count='+key+']')).to_contain_text(str(count))
        page.route('**/assets/japan-map.jpg',lambda r:r.abort())
        page.route('**/public-data/japan-alerts.json',lambda r:r.fulfill(json=dict(jp,weatherAsOf=stamp(-130))))
        page.goto('about:blank')
        page.goto(base+'/#/regional?region=japan')
        expect(page.locator('.rm-stage path[data-area]')).to_have_count(1)
        expect(page.locator('.mt-slot')).to_have_attribute('data-map-type','borders')
        expect(page.locator('.mt-key')).to_contain_text('unavailable')
        expect(page.locator('.rm-rows button strong')).to_have_text('—')
        expect(page.locator('[data-results] h2')).to_contain_text('—')
        page.route('**/assets/europe-map.json',lambda r:r.abort())
        page.goto('about:blank')
        page.goto(base+'/#/regional?region=europe')
        expect(page.locator('.rm-error')).to_be_visible()
        page.locator('.rm-rows [data-name=Austria]').click()
        expect(page.locator('[data-results] h2')).to_contain_text('15')
        page.close()
        print('PASS regional filters',width)
    browser.close()
