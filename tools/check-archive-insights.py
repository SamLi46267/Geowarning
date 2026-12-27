"""Exercise saved and shared archive views, matching dates and exports against local fixtures."""
import csv
import io
import os
import struct
import sys
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3974').rstrip('/')
source = '/#/home?category=analytics&source=us&view=trends&trendMonth=2024-01'
alerts = {}

def reported(day, n):
    month = day[:7]
    alerts.setdefault(month,{})[day] = [
        [f'{day}-{i}', day+'T12:00:00Z', 'Test storm', 'Moderate', ['NY','PA'], 'Alert']
        for i in range(n)
    ]

reported('2023-01-01',2)
for d in range(1,30):
    reported(f'2024-01-{d:02}',8 if d==29 else 1)
reported('2024-02-01',3)

def intercept(route):
    url = urlsplit(route.request.url)
    if url.netloc!=urlsplit(base).netloc:
        return route.abort()
    path = url.path.removeprefix('/public-data/').removesuffix('.json')
    if path=='nws-history/index':
        return route.fulfill(json={
            'months':{k:sum(len(v) for v in days.values()) for k,days in alerts.items()},
            'windows':[['2023-01-01T00:00:00Z','2024-03-01T00:00:00Z']]
        })
    if path.startswith('nws-history/') and path.split('/')[-1] in alerts:
        return route.fulfill(json=alerts[path.split('/')[-1]])
    if path.startswith('history-catalog/'):
        return route.fulfill(json={'version':1,'files':[],'months':[],'places':[],'rows':[]})
    return route.continue_()

def download(page, action, extension):
    with page.expect_download(timeout=10000) as saved:
        page.locator(f'[data-hist="{action}"]').click()
    assert saved.value.suggested_filename.endswith('.'+extension)
    return Path(saved.value.path()).read_bytes()

def check(browser,lang,width):
    ctx = browser.new_context(service_workers='block',accept_downloads=True,has_touch=width<600,
        viewport={'width':width,'height':860},reduced_motion='reduce')
    ctx.route('**/*',intercept)
    page = ctx.new_page()
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.add_init_script(f"localStorage.setItem('app_lang',JSON.stringify('{lang}'));")
    page.add_init_script("""
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedChart=value;}}});
    """)
    page.goto(base+source)
    decline = page.locator('#analyticsPrompt[open] [data-value=decline]')
    if decline.count():
        decline.click()
    expect(page.locator('.archive-dates')).to_contain_text('NWS')
    expect(page.locator('.archive-dates')).not_to_contain_text('GDACS')
    expect(page.locator('.archive-check button[value="2024-01-29"]')).to_be_visible()
    expect(page.locator('.archive-pairs')).to_have_count(2)
    for table in page.locator('.archive-pairs').all():
        assert table.evaluate('el=>el.scrollWidth<=el.clientWidth+1'),(lang,width)
    expect(page.locator('.archive-pairs').first.locator('tbody tr')).to_contain_text('2024-01 → 2024-02')
    expect(page.locator('.archive-pairs').last.locator('tbody tr')).to_contain_text('2023 → 2024')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if lang in ('en','ja'):
        page.locator('[data-filter=place]').select_option('NY')
        expect(page.locator('.archive-profile')).to_contain_text('Test storm')
        page.locator('[data-hist=view][value=plot]').click()
        page.locator('[data-filter=mode]').select_option('percent')
        page.locator('[data-filter=chart][value=area]').locator('..').click()
        page.locator('.archive-saved > summary').click()
        field=page.locator('[data-view-name]')
        field.fill('NY <storm> & 雨')
        field.press('Enter')
        expect(page.locator('[data-hist=open-view]')).to_have_text('NY <storm> & 雨')
        page.locator('[data-hist=reset]').click()
        expect(page.locator('[data-filter=place]')).to_have_value('')
        page.locator('[data-hist=open-view]').click()
        expect(page.locator('[data-filter=place]')).to_have_value('NY')
        expect(page.locator('[data-filter=mode]')).to_have_value('percent')
        expect(page.locator('[data-filter=chart][value=area]')).to_be_checked()
        page.locator('[data-hist=share]').click()
        url = page.evaluate('window.copiedChart')
        params = parse_qs(urlsplit(url).fragment.split('?',1)[1])
        assert params['location']==['NY'] and params['mode']==['percent'] and params['locale']==[lang]
        assert 'storm' not in url
        page.goto(url)
        expect(page.locator('[data-filter=mode]')).to_have_value('percent')
        expect(page.locator('[data-filter=place]')).to_have_value('NY')
        svg = ElementTree.fromstring(download(page,'image','svg'))
        assert 'NWS' in ''.join(svg.itertext()) and 'GeoWarning' in ''.join(svg.itertext())
        assert svg.attrib.get('width') and svg.attrib.get('height')
        png = download(page,'png','png')
        assert png.startswith(b'\x89PNG\r\n\x1a\n') and len(png)>5000
        assert all(size>250 for size in struct.unpack('>II',png[16:24]))
        rows = list(csv.reader(io.StringIO(download(page,'export','csv').decode('utf-8-sig'))))
        assert len(rows)==42, len(rows)
        assert all(row[1]=='NWS' and row[2]=='Test storm' for row in rows[1:])
        page.locator('.archive-saved > summary').click()
        page.locator('[data-hist=remove-view]').click()
        expect(page.locator('[data-hist=open-view]')).to_have_count(0)
        page.goto(base+'/#/home?category=analytics&source=us&view=compare&place0=NY&place1=PA')
        expect(page.locator('.hist-comparison')).to_be_visible()
        # The same messages cover both states. Never duplicate rows in the export.
        compared = list(csv.reader(io.StringIO(download(page,'export','csv').decode('utf-8-sig'))))
        assert compared==rows
    if lang=='en':
        # An empty healthy catalog alongside a failed archive has no usable count.
        for path in ['history-catalog/gdacs','global-history/index','gdacs-disaster-history']:
            page.route('**/public-data/'+path+'.json',lambda route:route.fulfill(status=503,body=''))
        page.goto(base+'/#/home?category=analytics&source=global')
        expect(page.locator('#mainHistory p[role=status]')).to_contain_text('Some archives could not be loaded')
        expect(page.locator('.hist-result-header strong')).to_have_text('Matching records · —')
        expect(page.locator('.hist-hazard-overview strong')).to_have_text('—')
        expect(page.locator('.hist-delta')).to_have_text('—')
        expect(page.locator('[data-hist=export]')).to_have_count(0)
    assert not errors,errors
    ctx.close()
    print('PASS',lang,width,'archive dates, matched periods, anomaly review and layout',
        '+ saved/shared settings, SVG, PNG, record and comparison CSV' if lang in ('en','ja') else '')

if __name__=='__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),args=['--disable-webgl'])
        try:
            for locale,w in [('en',1366),('ja',320),('zh',390),('es',390),('fr',390),('it',390)]:
                check(browser,locale,w)
        finally:
            browser.close()
