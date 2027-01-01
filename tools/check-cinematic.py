"""Check the cinematic preview, including regional fallback screens, without live requests.
Run with a local staged URL. Set NDW_WEBKIT=1 for the WebKit pass.
"""
import os
import sys
from datetime import datetime, timezone
from json import load
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
webkit = os.getenv('NDW_WEBKIT') == '1'
with urlopen(base + '/public-data/forecasts.json') as handle:
    sample = max(p['at'] for p in load(handle)['points'])
published = datetime.fromtimestamp(sample / 1000, timezone.utc)
# Collectors publish independently. A later snapshot must never be displayed
# before its own check time, including on a historical test clock.
for region in ('europe', 'japan'):
    with urlopen(f'{base}/public-data/{region}-alerts.json') as handle:
        check_time = datetime.fromisoformat(load(handle)['checkedAt'].replace('Z', '+00:00'))
        published = max(published, check_time)


def check_home_reveal(page):
    card = page.locator('.highlight-card').first
    art = card.locator('.highlight-art')
    card.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
    page.wait_for_function("homeEntrances.get(document.querySelector('.highlight-art')) === 1")
    card.focus()
    assert art.evaluate("el => !el.getAnimations().some(a => a.playState === 'running' && !a.animationName)")
    page.evaluate("document.activeElement.blur(); window.scrollTo({top:0,behavior:'instant'})")
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    card.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert art.evaluate("el => homeEntrances.get(el) === 1")
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")


def check(browser, width, height, language, theme):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='no-preference',
                            has_touch=width <= 800, service_workers='block')
    page.set_default_timeout(20000)
    page.clock.set_fixed_time(published)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.add_init_script(f"""localStorage.setItem('app_lang', JSON.stringify('{language}'));
        localStorage.setItem('ndw-theme','{theme}')""")
    page.add_init_script("""window.homeEntrances = new WeakMap();
        const animate = Element.prototype.animate;
        Element.prototype.animate = function(...args) {
            if (this.matches('.highlight-art')) homeEntrances.set(this, (homeEntrances.get(this) || 0) + 1);
            return animate.apply(this, args);
        };""")
    # Deliberately exercise the non-WebGL path. check-home-gallery covers the GPU path.
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base + '/')
               and 'three.min.js' not in r.request.url else r.abort())

    def visit(route, selector):
        page.goto(base + '/#/' + route, wait_until='domcontentloaded')
        consent = page.locator('#analyticsPrompt[open] [data-value=decline]')
        if consent.count():
            consent.click()
        expect(page.locator(selector).first).to_be_visible(timeout=18000)
        assert page.title() and page.url.startswith(base + '/#/')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), (route,width,language)
        assert page.locator('vite-error-overlay,nextjs-portal').count() == 0
        if width <= 980:
            dock = page.locator('#navbar .site-bottom-nav').bounding_box()
            assert dock and height-114 <= dock['y'] < height, (route, dock)

    visit('home', '#homeForecast .pred-open')
    assert page.evaluate("""() => {
        const y = s => document.querySelector(s).getBoundingClientRect().top;
        return y('#homeForecast') < y('#homeActivity') && y('#homeActivity') < y('#homeRegions')
            && y('#homeRegions') < y('#homeFeatures') && y('#homeFeatures') < y('#homeSourceHealth');
    }""")
    check_home_reveal(page)
    if width >= 981:
        expect(page.locator('.hero-outlook')).to_be_visible()
        expect(page.locator('.hero-outlook b')).to_have_text(page.locator('#homeForecast .pred-mini-now strong').inner_text())
        page.locator('.hero-outlook').click()
        expect(page.locator('#homeForecast')).to_be_focused()
    else:
        page.locator('.hero-scroll').click()
        expect(page.locator('#homeOverview')).to_be_focused()
    page.locator('#homeForecast .pred-open').click()
    expect(page.locator('.pred-sky')).to_be_visible()
    page.go_back()
    expect(page.locator('#homeForecast .pred-open')).to_be_visible()
    page.emulate_media(reduced_motion='reduce')
    # WebKit may deliver the media-query change on its next animation frame.
    for _ in range(40):
        if page.evaluate('() => window.NDCinema.still()'):
            break
        page.wait_for_timeout(50)
    assert page.evaluate('() => window.NDCinema.still()')
    assert not page.evaluate("""document.querySelector('.main-hero').getAnimations({subtree:true})
        .some(a=>a.playState==='running' && a.effect?.getTiming().duration>10)""")
    page.emulate_media(reduced_motion='no-preference')
    for preference in ('reduce-motion', 'crisis-mode'):
        page.evaluate("(name) => document.documentElement.classList.add(name)", preference)
        assert page.evaluate('window.NDCinema.still()')
        assert page.locator('.main-hero h1').evaluate("el => getComputedStyle(el).animationName === 'none'")
        page.evaluate("(name) => document.documentElement.classList.remove(name)", preference)
    for name in ('europe','japan'):
        visit('regional?region=' + name, '.rm-stage [data-area]')
        expect(page.locator(f'.rm-panel[data-region="{name}"] .rm-stage')).to_be_visible()
        if height>=840 and width>=390:
            assert page.locator('.rm-stage').bounding_box()['y'] < height-55, (name,width,language)
    if width <= 720:
        for route in ('china','bulletins','global'):
            visit(route, '.map-alert-sheet > summary')
            sheet = page.locator('.map-alert-sheet').first
            sheet.locator(':scope > summary').tap()
            expect(sheet).to_have_attribute('open','')
            box = sheet.bounding_box()
            dock = page.locator('#navbar .site-bottom-nav').bounding_box()
            assert 0 <= box['x'] and box['x'] + box['width'] <= width, (route, box)
            assert box['y'] > 40 and box['y'] + box['height'] <= dock['y'] + 1, (route, box, dock)
            page.keyboard.press('Escape')
            expect(sheet).not_to_have_attribute('open','')
            if route == 'china':
                stats = page.locator('.china-map-main .stat-num')
                expect(stats).to_have_count(4)
                page.set_viewport_size({'width': 1100, 'height': 820})
                expect(page.locator('.hero .stat-num')).to_have_count(4)
                page.set_viewport_size({'width': width, 'height': height})
                expect(stats).to_have_count(4)
    visit('analytics', '#mainHistory .hist-views')
    expect(page.locator('#homeRegions')).to_have_count(0)
    visit('rescue', '[data-rescue-search]')
    first = page.locator('.rescue-range').first
    first.locator('summary').click()
    country = first.locator('.rescue-place strong').first.inner_text()
    page.locator('[data-rescue-search]').fill(country)
    expect(page.locator('.rescue-place').first).to_be_visible()
    expect(page.locator('.rescue-range')).to_have_count(0)
    page.locator('[data-rescue-search]').fill('')
    expect(page.locator('.rescue-range').first).to_be_visible()
    assert not errors, errors
    print('PASS', width, language, theme, 'home, forecast return, motion, region maps, rescue')
    page.close()


with sync_playwright() as pw:
    browser = pw.webkit.launch() if webkit else pw.chromium.launch(
        executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'))
    for config in [(390,844,'en','dark'),(1280,900,'ja','light')]:
        check(browser,*config)
    browser.close()
