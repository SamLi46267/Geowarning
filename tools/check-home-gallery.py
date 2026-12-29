"""Check automatic homepage map controls, keyboard access and the scroll seam.

Requires Playwright and Pillow. Run python tools/check-home-gallery.py http://127.0.0.1:8743
Set NDW_WEBKIT=1 to use Playwright WebKit with touch enabled.
"""
import io
import os
import sys
from PIL import Image
from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1].rstrip('/')
WEBKIT = os.getenv('NDW_WEBKIT') == '1'

# Check real glyph/button bounds and hit targets in each layout. The wave
# is the only part of the illustration allowed beneath the expanded picker.
CHECK = """() => {
    const slot=document.querySelector('.orbit-layers'), r=slot.getBoundingClientRect();
    const errors=[], box=e=>e.getBoundingClientRect();
    const mode=slot.dataset.layout||'compact';
    if (document.documentElement.scrollWidth>innerWidth) errors.push('page overflow');
    const hero=box(document.querySelector('.main-hero')), dock=document.querySelector('.site-bottom-nav');
    const viewport=dock?.offsetHeight ? box(dock).top : innerHeight;
    if (hero.bottom < viewport-1 || box(document.querySelector('.orbit-wave')).width < innerWidth-1)
        errors.push('short opening or wave');
    // User zoom scales the disc. Check the underlying layout size here and
    // use the rendered bounds below for collision tests at every zoom level.
    const earth=document.querySelector('.orbit-earth');
    if (earth.offsetWidth>Math.min(innerWidth,1360)*(innerWidth<=760 ? .57 : .46)+1) errors.push('oversized globe');
    const zoom=box(document.querySelector('.orbit-zoom'));
    if (mode==='compact') {
        if (Math.max(zoom.left-r.right,r.top-zoom.bottom)<7.5) errors.push('picker touches zoom');
        if (slot.querySelector('.mt-quick').getClientRects().length) errors.push('exposed shortcuts');
        return {mode, errors};
    }
    if (r.width<166 || r.width>196) errors.push('rail width');
    const scene = box(document.querySelector('.orbit-scene'));
    if (mode!=='rail' || Math.abs(scene.right-r.right-20)>1) errors.push('not right aligned');
    if (Math.abs((scene.top+Math.min(innerHeight,scene.bottom))-(r.top+r.bottom))>2) errors.push('not centered');
    const floor=box(document.querySelector('.main-hero')).bottom;
    if (r.left<0 || r.right>innerWidth || r.bottom>Math.min(floor,innerHeight)-11.5) errors.push('clipping');
    for (const el of document.querySelectorAll('.main-copy > *, .orbit-earth, .orbit-tag, .orbit-reports, .orbit-zoom, .orbit-cloud-credit, .orbit-toggle, .hero-scroll, .orbit-detail')) {
        const b=box(el);
        if (!b.width || !b.height) continue;
        const gap=Math.max(b.left-r.right,r.left-b.right,b.top-r.bottom,r.top-b.bottom);
        if (gap<11.5) errors.push([el.className,gap]);
    }
    let previousBottom = r.top;
    for (const el of slot.querySelectorAll('.mt-quick,.mt-toggle')) {
        const b=box(el);
        if (b.top<previousBottom || Math.abs(b.left-r.left)>1 || Math.abs(b.width-r.width)>1)
            errors.push(['not a single column',el.dataset.layer]);
        previousBottom=b.bottom;
        if (!el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))) errors.push(['covered',el.dataset.layer]);
        if (b.height<44 || el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1) errors.push(['overflow',el.dataset.layer]);
    }
    return {mode, errors};
}"""


def check_title(page, label):
    page.evaluate("document.fonts.ready")
    result = page.evaluate("""() => {
        const title = document.querySelector('.main-copy h1');
        const accent = title.querySelector('span');
        const first = getComputedStyle(title), second = getComputedStyle(accent);
        const lang = document.documentElement.lang.split('-')[0];
        return {lang, face:first.fontFamily, weight:first.fontWeight, accentWeight:second.fontWeight,
            ratio:parseFloat(second.fontSize)/parseFloat(first.fontSize), different:first.color!==second.color,
            extra:title.offsetHeight-parseFloat(first.lineHeight)-parseFloat(second.lineHeight),
            overflow:title.scrollWidth-title.clientWidth,
            icons:[...document.querySelectorAll('.main-actions svg')].filter(el=>el.getClientRects().length).length};
    }""")
    assert result['icons'] == 4 and result['overflow'] <= 1, (label,result)
    assert result['weight'] == '700' and result['accentWeight'] == '800', (label,result)
    assert 1.17 < result['ratio'] < 1.19 and result['different'], (label,result)
    if result['lang'] not in ('ja','zh'):
        assert 'Orbitron' in result['face'], (label,result)
    assert result['extra'] <= 2, (label,result)


def inspect(page, label, expected=None):
    # Wait for layout and the following ResizeObserver delivery, including
    # on software-rendered WebKit where a fixed sleep can precede paint.
    page.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done()))))')
    check_title(page, label)
    result = page.evaluate(CHECK)
    assert not result['errors'], (label, result)
    if expected:
        assert result['mode'] == expected, (label, result)
    return result['mode']


def resize(page, width, height, expected=None):
    page.set_viewport_size({'width': width, 'height': height})
    inspect(page, (width, height), expected)


def check_globe_edge(page):
    # A clipped screenshot bypasses Chromium's sticky-header occlusion.
    # Inspect the full viewport for exposed background inside the lower limb.
    marker = page.add_style_tag(content='.orbit-earth{background:#ff00ff!important}')
    try:
        earth = page.locator('.orbit-earth').bounding_box()
        x = round(earth['x'] + earth['width'] / 2)
        y = round(earth['y'] + earth['height'])
        assert earth['y'] < page.locator('#navbar').bounding_box()['height'] < y-22
        image = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
        band = image.crop((x-45, y-22, x+45, y-10))
        colors = band.getcolors(band.width * band.height)
        assert all(rgb != (255, 0, 255) for _, rgb in colors), 'WebGL surface cut off below the sticky header'
    finally:
        marker.evaluate('el=>el.remove()')


def exercise(page):
    slot = page.locator('.orbit-layers')
    shorts = slot.locator('.mt-quick')
    expect(shorts).to_have_count(11)
    expect(page.locator('.main-hero .brief-feature,.main-hero [data-activity-jump]')).to_have_count(0)
    assert page.locator('.main-actions a').evaluate_all("els=>els.map(a=>a.getAttribute('href'))") == [
        '#/china', '#/global', '#/bulletins', '#/home?category=analytics']
    expect(page.locator('#homeActivity [data-brief-source]')).to_have_count(3)
    expect(page.locator('#homeFeatures .highlight-card')).to_have_count(4)
    for tile in shorts.all():
        kind = tile.get_attribute('data-layer')
        tile.tap() if WEBKIT else tile.click()
        expect(slot).to_have_attribute('data-map-type', kind, timeout=12000)
        expect(tile).to_have_attribute('aria-pressed', 'true')
        expect(slot.locator('dialog')).not_to_be_visible()
    target = slot.locator('[data-layer=topo]')
    target.focus()
    page.keyboard.press('Enter')
    expect(slot).to_have_attribute('data-map-type', 'topo')
    slot.locator('.mt-toggle').click()
    expect(slot.locator('dialog')).to_be_visible()
    expect(slot.locator('[data-type=topo]')).to_be_focused()
    page.keyboard.press('Escape')
    target.focus()
    resize(page, 390, 844, 'compact')
    expect(slot.locator('.mt-toggle')).to_be_focused()
    expect(shorts.first).not_to_be_visible()
    slot.locator('.mt-toggle').click()
    expect(slot.locator('[data-type=topo]')).to_have_attribute('aria-pressed','true')
    page.keyboard.press('Escape')
    resize(page, 1920, 732, 'rail')
    resize(page, 2560, 1080, 'rail')
    resize(page, 1920, 640, 'compact')
    resize(page, 1920, 685, 'rail')
    resize(page, 1366, 768, 'compact')
    resize(page, 1920, 1080, 'rail')
    for direction in (1,1,0,0):
        page.locator('.orbit-zoom button').nth(direction).click()
        inspect(page, 'globe zoom')
    inspect(page, 'restored zoom', 'rail')
    for width,height in [(1440,900),(1280,650),(992,710),(820,1180),(375,667),(1536,960)]:
        page.set_viewport_size({'width':width,'height':height})
    inspect(page, 'rapid resize', 'compact')
    expect(target).to_have_attribute('aria-pressed', 'true')
    # The contour strip must not move with reduced motion enabled.
    wave=page.locator('.orbit-wave')
    expect(wave).to_have_css('transform','none')
    expect(wave).to_have_css('pointer-events','none')
    page.emulate_media(reduced_motion='no-preference')
    page.locator('.orbit-toggle').click()
    for width, height in ((1440,900),(390,844)):
        resize(page, width, height)
        frames=[]
        for fraction in (0,.3,.68,.3,0):
            page.evaluate("""p=>scrollTo({top:Math.round(document.querySelector('.main-hero').offsetHeight*p),behavior:'instant'})""",fraction)
            page.wait_for_timeout(780)
            # The smaller globe passes behind the header later in the scroll.
            if width==1440 and fraction==.68:
                check_globe_edge(page)
            frames.append(page.evaluate("""() => {
              const bounds=s=>document.querySelector(s).getBoundingClientRect();
              return [Number(getComputedStyle(document.querySelector('.orbit-wave')).opacity),
                      bounds('.orbit-wave').bottom-bounds('.main-hero').bottom,
                      bounds('.briefing').top+scrollY,
                      bounds('.orbit-scene').bottom-bounds('.orbit-earth').bottom];
            }"""))
        a,b,c,d,e=frames
        assert a[0]>b[0]>c[0] and c[0]==0 and a[1]<b[1]<c[1],frames
        assert abs(a[0]-e[0])<.01 and abs(b[1]-d[1])<1,frames
        assert all(abs(f[2]-a[2])<1 and f[3]>=0 for f in frames),frames
        page.locator('.hero-scroll').click()
        expect(page.locator('#homeOverview')).to_be_focused()
        page.evaluate("scrollTo({top:0,behavior:'instant'})")
        page.wait_for_timeout(800)
    print('PASS 11 shortcuts, legend, focus transfer, zoom, resize, scroll and reverse',flush=True)


with sync_playwright() as pw:
    browser = pw.webkit.launch() if WEBKIT else pw.chromium.launch(
        executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
    for lang in ('en','fr','it','zh','es','ja'):
        page=browser.new_page(viewport={'width':1920,'height':1080},reduced_motion='reduce',
                              has_touch=WEBKIT,service_workers='block')
        errors=[]
        page.on('pageerror', lambda err:errors.append(str(err)))
        page.route('**/*', lambda r:r.continue_() if r.request.url.startswith((BASE+'/','blob:','data:')) else r.abort())
        theme='light' if lang in ('fr','zh','ja') else 'dark'
        page.add_init_script(f"localStorage.setItem('app_lang',JSON.stringify('{lang}'));localStorage.setItem('ndw-theme','{theme}')")
        page.goto(BASE+'/#/home',wait_until='domcontentloaded')
        decline=page.locator('#analyticsPrompt[open] [data-value=decline]')
        if decline.count():
            decline.click()
        page.wait_for_selector('.orbit-layers[data-map-type]',timeout=30000)
        expect(page.locator('.orbit-reports')).to_be_visible(timeout=20000)
        assert page.evaluate('document.documentElement.lang').startswith(lang)
        inspect(page, lang, 'rail')
        if lang=='en':
            exercise(page)
        else:
            resize(page, 1440, 900, 'compact')
            resize(page, 1024, 768, 'compact')
            resize(page, 320, 640, 'compact')
        assert not errors, errors
        page.close()
        print('PASS',browser.browser_type.name,lang,theme,flush=True)
    browser.close()
