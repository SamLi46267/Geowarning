"""Check the actual forecast UI with the saved reference data and local network fixtures."""
import json
import os
import re
import sys
from datetime import datetime,timezone
from urllib.parse import urlsplit,parse_qs
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect

base=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8776').rstrip('/')
saved=json.load(urlopen(base+'/public-data/weather-outlook.json'))
extra=json.load(urlopen(base+'/public-data/weather-fusion-live.json'))
guidance=json.load(urlopen(base+'/public-data/weather-guidance.json'))
native=json.load(urlopen(base+'/public-data/weather-ecmwf.json'))
mix=json.load(urlopen(base+'/public-data/weather-fusion.json'))
clock=datetime.fromtimestamp(max(saved['at'],extra['at'],native['at'],guidance['at'])/1000,timezone.utc)
hour=3600000


def response(url,missing=False):
    args=parse_qs(urlsplit(url).query)
    keys=args['hourly'][0].split(',')
    start=int(datetime.fromisoformat(args['start_hour'][0]).replace(tzinfo=timezone.utc).timestamp())
    h=dict(time=[start+3600*i for i in range(24)])
    units=dict(time='unixtime')
    for i,key in enumerate(keys):
        h[key]=[[10,1,30,300,72][i%5]]*24
        units[key]=['°C','mm','km/h','J/kg','%'][i%5]
    if missing:
        h[keys[0]][5]=None
    return dict(latitude=float(args['latitude'][0]),longitude=float(args['longitude'][0]),
                utc_offset_seconds=0,hourly=h,hourly_units=units)


def check(browser,width,lang):
    touch=width<930
    page=browser.new_page(viewport={'width':width,'height':850},is_mobile=touch,has_touch=touch,
                            reduced_motion='reduce',service_workers='block')
    errors,remote=[],[]
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(clock)
    light='light' if lang in ('ja','es','zh') else 'dark'
    page.add_init_script("localStorage.setItem('app_lang',JSON.stringify('"+lang+"'));localStorage.setItem('ndw-theme','"+light+"')")
    page.on('pageerror',lambda err:errors.append(str(err)))
    requests=[]
    additions=[]
    pending=[]
    def routes(r):
        link=r.request.url
        if link.startswith((base+'/', 'data:', 'blob:')):
            return r.continue_()
        remote.append(link)
        if link.startswith('https://previous-runs-api.open-meteo.com/'):
            if ',' in parse_qs(urlsplit(link).query)['models'][0]:
                additions.append(link)
                # An optional model outage must leave the existing estimates usable.
                return r.abort()
            requests.append(link)
            if len(requests)==1:
                return r.fulfill(json=response(link,True),headers={'access-control-allow-origin':'*'})
            if len(requests)==2:
                return r.fulfill(json=response(link),headers={'access-control-allow-origin':'*'})
            if len(requests)==3:
                pending.append(r)
                return
            if len(requests)==5:
                extreme=response(link)
                for key in extreme['hourly']:
                    if key.startswith('wind_gusts_'):
                        extreme['hourly'][key]=[360]*24
                return r.fulfill(json=extreme,headers={'access-control-allow-origin':'*'})
        return r.abort()
    page.route('**/*',routes)
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert risk.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
    def select(b):
        b.tap() if touch else b.click()
    page.goto(base+'/#/home?forecast=us%3ANC',wait_until='domcontentloaded')
    page.locator('#predictionForecast .wx-cards').wait_for(state='attached')
    consent=page.locator('#analyticsPrompt[open] [data-value=decline]')
    if consent.count():
        consent.click()
    host=page.locator('#predictionForecast')
    risk=host.locator('.wx-panel')
    assert page.locator('html').get_attribute('lang').split('-')[0]==lang
    assert (page.locator('html').get_attribute('data-theme') or 'dark')==light
    assert len(requests)==0
    expect(risk.locator('.wx-cards strong')).to_have_count(4)
    assert not additions
    expect(risk.locator('.wx-native .wx-members b')).to_have_count(2)
    expect(risk.locator('[data-wx-storm]')).to_have_count(1)
    if lang=='en':
        select(risk.locator('[data-wx-storm]'))
        expect(risk.locator('.wx-nowcast [role=status]')).to_contain_text('unavailable')
    for k,r in mix['results'].items():
        chip=risk.locator('[data-wx='+k+'] [data-model]')
        if chip.count():
            expect(chip).to_have_attribute('data-model','blend' if r['released'] else 'original')
    values=risk.locator('.wx-cards strong').all_text_contents()
    assert any('%' in value for value in values)
    assert all(re.fullmatch(r'(?:[1-9][0-9]?%|<1%|>99%|—)',v) for v in values)
    assert risk.locator('h4').text_content().strip()
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('weather-history.json'))")
    fits()
    if touch:
        select(risk.locator('[data-wx=precip]'))
    else:
        risk.locator('[data-wx=precip]').focus()
        page.keyboard.press('Enter')
    expect(risk.locator('.wx-method')).to_have_attribute('open','')
    expect(risk.locator('.wx-scores')).to_contain_text('0.0162')
    expect(risk.locator('.wx-comparison')).to_contain_text('ECMWF AIFS')
    expect(risk.locator('.wx-guidance')).to_contain_text('JMA GSM')
    expect(risk.locator('.wx-guidance .wx-members>div')).to_have_count(5)
    expect(risk.locator('.wx-comparison')).to_contain_text('WeatherNext 2')
    expect(risk.locator('.wx-comparison')).to_contain_text(format(mix['results']['precip']['after'],'.4f'))
    expect(risk.locator('.wx-driver')).to_contain_text(values[0])
    expect(risk.locator('.wx-driver span')).to_contain_text('mm')
    expect(risk.locator('.wx-scores')).to_contain_text('20.8% – 30.3%')
    history=risk.locator('.wx-history')
    select(history.locator('summary'))
    expect(history.locator('tbody tr')).to_have_count(29)
    if mix['results']['precip']['released']:
        expect(history.locator('.wx-paired-value')).to_have_count(29)
        assert any('%' in v for v in history.locator('.wx-paired-value').all_text_contents())
    history.locator('select').select_option('2026-02')
    expect(history.locator('tbody tr')).to_have_count(28)
    expect(history.locator('tbody tr').first).to_contain_text('02-28')
    fits()
    for k in ('gust','heat','cold'):
        button=risk.locator('[data-wx-review='+k+']')
        select(button)
        expect(button).to_have_attribute('aria-pressed','true')
        expect(risk.locator('.wx-driver span')).to_contain_text('km/h' if k=='gust' else '°C')
        expect(history.locator('tbody tr')).to_have_count(28)
        expect(history.locator('tbody tr').last).to_contain_text('02-01')
        fits()
    select(host.locator('[data-hours="48"]'))
    expect(risk).to_be_hidden()
    select(host.locator('[data-hours="24"]'))
    host.locator('select').first.select_option('us:AK')
    expect(risk.locator('[role=status]')).to_contain_text('60')
    expect(risk.locator('[data-wx-fetch],.wx-cards')).to_have_count(0)
    if any(p['id']=='us:CA' for p in saved['points']):
        host.locator('select').first.select_option('us:CA')
        expect(risk.locator('.wx-meta')).to_contain_text('26')
        expect(risk.locator('.wx-history')).to_have_count(0)
    host.locator("select").first.select_option('cn:230100')
    expect(risk.locator('.wx-heading h4')).to_contain_text(host.locator('select').first.locator('option:checked').text_content())
    expect(risk.locator('[data-wx=cold] strong')).to_have_text(re.compile(r'^(?:[1-9][0-9]?%|<1%|>99%|—)$'))
    assert risk.locator('.wx-window').is_visible()
    assert len(requests)==0
    fits()
    if lang in ('en','ja'):
        def custom(coords):
            host.locator('input').fill(coords)
            select(host.locator('form button'))
            risk.locator('[data-wx-fetch]').wait_for()
        custom('11.123, 22.345')
        assert not any('11.123' in u or '22.345' in u for u in remote)
        assert not additions
        select(risk.locator('[data-wx-fetch]'))
        expect(risk.locator('[data-wx-fetch]')).to_be_visible()
        assert len(requests)==1 and '11.123' in requests[0]
        expect(risk.locator('.wx-cards')).to_have_count(0)
        select(risk.locator('[data-wx-fetch]'))
        expect(risk.locator('.wx-cards strong')).to_have_count(4)
        assert len(requests)==2
        if any(r['released'] for r in mix['results'].values()):
            assert len(additions)==1 and '11.123' in additions[0]
            expect(risk.locator('[data-model=blend]')).to_have_count(0)
        # A return to this window reuses only the result explicitly requested for these coordinates.
        select(host.locator('[data-hours="12"]'))
        select(host.locator('[data-hours="24"]'))
        expect(risk.locator('.wx-cards strong')).to_have_count(4)
        assert len(requests)==2
        custom('12.345, 23.456')
        with page.expect_request('https://previous-runs-api.open-meteo.com/**'):
            select(risk.locator('[data-wx-fetch]'))
        host.locator('select').first.select_option('us:NC')
        if pending:
            pending[0].fulfill(json=response(requests[-1]),headers={'access-control-allow-origin':'*'})
        expect(risk.locator('h4')).to_contain_text('North Carolina')
        expect(risk.locator('.wx-cards strong')).to_have_count(4)
        expect(risk.locator('h4')).not_to_contain_text('12.345')
        # Missing or expired inputs never become a synthetic zero.
        page.clock.set_fixed_time(datetime.fromtimestamp((saved['at']+14*hour)/1000,timezone.utc))
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(risk.locator('[data-wx-fetch]')).to_be_visible()
        expect(risk.locator('.wx-cards')).to_have_count(0)
        expect(risk.locator('.wx-native')).to_have_count(0)
        assert len(requests)==3
        select(risk.locator('[data-wx-fetch]'))
        expect(risk.locator('[data-wx-fetch]')).to_be_visible()
        expect(risk.locator('.wx-cards')).to_have_count(0)
        assert len(requests)==4
        page.clock.set_fixed_time(clock)
        page.goto(base+'/#/china?city=110100')
        cn=page.locator('#cnForecast')
        expect(cn.locator('.wx-panel')).to_have_count(0)
        select(cn.locator('.pred-open'))
        expect(host.locator('.fc-row select')).to_have_value('cn:110100')
        expect(risk.locator('.wx-cards strong')).to_have_count(4)
        page.goto(base+'/#/bulletins?state=NC')
        usa=page.locator('[data-us-forecast]')
        select(usa.locator('.pred-open'))
        expect(host.locator('.fc-row select')).to_have_value('us:NC')
        expect(risk.locator('.wx-cards strong')).to_have_count(4)
        scores=risk.locator('.wx-cards strong').all_text_contents()
        page.goto(base+'/#/global')
        select(page.locator('[data-g=outlook-time][data-v="24"]'))
        for projection in ('3d','2d'):
            select(page.locator('[data-g=projection][data-v="'+projection+'"]'))
            opt=page.locator('[data-outlook-point] option',has_text='North Carolina').first
            page.locator('[data-outlook-point]').select_option(opt.get_attribute('value'))
            modal=page.locator('dialog.fc-modal')
            expect(modal.locator('.pred-mini-title')).to_contain_text('North Carolina')
            select(modal.locator('.pred-open'))
            expect(risk.locator('.wx-cards strong')).to_have_count(4)
            assert risk.locator('.wx-cards strong').all_text_contents()==scores
            page.go_back()
            expect(page.locator('[data-outlook-point]')).to_be_visible()
        assert len(requests)==4
        # An explicit deep link to a public point requests fresh data after expiry.
        # Outside the fitted range we retain the input and withhold the probability.
        page.clock.set_fixed_time(datetime.fromtimestamp((saved['at']+14*hour)/1000,timezone.utc))
        page.goto(base+'/#/home?forecast=us%3ANC',wait_until='domcontentloaded')
        gust=risk.locator('[data-wx=gust]')
        expect(gust.locator('strong')).to_have_text('—')
        expect(gust.locator('small')).to_contain_text('360.0 km/h')
        expect(gust.locator('.wx-line')).to_have_count(0)
        assert len(requests)==5
    print('weather:',lang,width,'px',light,'OK',flush=True)
    assert not errors,errors
    page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        webkit=os.getenv('NDW_WEBKIT')
        browser=pw.webkit.launch() if webkit else pw.chromium.launch(
            executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
        sizes={'en':1440,'zh':390,'ja':375,'it':320,'fr':820,'es':1024}
        for language in os.getenv('LANGS','en zh ja it fr es').split():
            check(browser,sizes[language],language)
        browser.close()
