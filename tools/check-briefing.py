"""Exercise the built report links with real publications, no provider calls."""
from pathlib import Path
import os, sys
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/') if len(sys.argv)>1 else 'http://127.0.0.1:3970'
OUT = Path(os.getenv('GEOWARNING_CAPTURE', '.'))
CAPTURE = 'GEOWARNING_CAPTURE' in os.environ

def shot(p,name):
    if CAPTURE:
        OUT.mkdir(exist_ok=True,parents=True)
        p.wait_for_timeout(500)
        p.screenshot(path=str(OUT / (name+'.png')), animations='disabled')

def blank(route):
    url = route.request.url
    if not url.startswith((BASE+'/', 'data:', 'blob:')): return route.abort()
    return route.continue_()

def new(b,w,h,errors,handler=blank,lang='en'):
    page = b.new_page(viewport={'width':w,'height':h}, has_touch=w<800, service_workers='block', reduced_motion='reduce',timezone_id='UTC')
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(25000)
    page.route('**/*',handler)
    page.add_init_script(f"localStorage.setItem('app_lang',JSON.stringify('{lang}'));localStorage.setItem('ndw-theme','dark')")
    return page

def visit(p, path):
    p.goto(BASE + '/#/'+path, wait_until='domcontentloaded')
    btn=p.locator('#analyticsPrompt[open] [data-value=decline]')
    if btn.count():btn.click()

def overflow(p):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),p.url

def target(p,href):
    expect(p.locator('.report-name')).to_be_visible(timeout=18000)
    assert p.url.endswith(href), p.url
    q=parse_qs(href.split('?')[1])
    assert p.locator('.report-facts dd').last.inner_text()==q['id'][0]
    expect(p.locator('.report-source')).to_contain_text(q['source'][0].upper())
    overflow(p)
    return (p.locator('.report-name').inner_text(), p.locator('.report-stamps').inner_text(), p.locator('.report-links a').first.get_attribute('href'))

def check(b,w,h,case):
    errors=[]
    p=new(b,w,h,errors)
    visit(p,'home')
    p.wait_for_selector('.brief-feature')
    p.wait_for_selector('.briefing a[href*="gdacs"]')
    p.wait_for_selector('.home-monitor-card:not([data-state="loading"]):nth-child(3)')
    p.wait_for_selector('.earth-ready')
    p.wait_for_timeout(850)
    overflow(p)
    shot(p,case+'-hero')
    p.locator('.hero-scroll').click()
    p.wait_for_timeout(500)
    expect(p.locator('#homeOverview')).to_be_focused()
    shot(p,case+'-activity')
    for src in ('usgs','gdacs'):
        p.locator('[data-brief-source="'+src+'"]').click()
        link=p.locator('.brief-feature')
        href=link.get_attribute('href')
        q=parse_qs(href.split('?')[1])
        assert q['source']==[src]
        rid=q['id'][0]
        key = 'quake:'+rid if src=='usgs' else 'gdacs:'+'-'.join([q['type'][0],rid,q['episode'][0]])
        if w<800: link.tap()
        else: link.click()
        detail=target(p,href)
        shot(p,case+'-'+src)
        visit(p,'home')
        p.wait_for_selector('.brief-feature')
        p.locator('.orbit-reports').click()
        button=p.locator(f'.hazard-choices button[data-event-key="{key}"]')
        expect(button).to_have_count(1)
        if w<800:button.tap()
        else:button.click()
        assert target(p,href)==detail
        print('PASS',case,'activity and globe selection',href,detail[0][:55])
        p.reload(wait_until='domcontentloaded')
        assert target(p,href)==detail
        visit(p,'home')
        p.wait_for_selector('.brief-feature')
    visit(p,'event?source=usgs&id=missing-record')
    expect(p.locator('.report-page h1')).to_contain_text('unavailable')
    assert not errors,errors
    p.close()

if __name__ == '__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
        for dims in [(1440,900,'desktop'),(390,844,'phone')]:
            check(b,*dims)
        b.close()
