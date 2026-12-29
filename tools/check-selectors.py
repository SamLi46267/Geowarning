"""Exercise the shared selection indicator with a local build and real snapshots.

Run python tools/check-selectors.py http://127.0.0.1:8743 with CHROME_BIN set.
"""
import os
import sys

from playwright.sync_api import expect, sync_playwright


BASE = sys.argv[1].rstrip('/')


def check_group(page, selector, active, reduced):
    group = page.locator(selector)
    expect(group.locator(active)).to_have_attribute('aria-pressed', 'true')
    bar = group.locator('.rd-tab-indicator')
    expect(bar).to_be_visible()
    # Allow the next layout pass, including after a global map re-render.
    page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
    if reduced:
        assert not bar.evaluate('el=>el.getAnimations().length')
    else:
        bar.evaluate('el=>Promise.allSettled(el.getAnimations().map(a=>a.finished))')
    problems = group.evaluate("""(group, selector) => {
        const bar=group.querySelector('.rd-tab-indicator'), active=group.querySelector(selector);
        const b=bar.getBoundingClientRect(), a=active.getBoundingClientRect(), errors=[];
        if (Math.abs(b.left+b.width/2-a.left-a.width/2)>1 || b.top<a.bottom-8 ||
            b.bottom>a.bottom-2 || b.width>=a.width) errors.push('misaligned selection');
        if (getComputedStyle(bar).pointerEvents!=='none') errors.push('blocked hit target');
        if (group.hasAttribute('data-glide-on') || getComputedStyle(group,'::after').content!=='none')
            errors.push('extra hover overlay');
        if (document.documentElement.scrollWidth>innerWidth+1) errors.push('horizontal overflow');
        return errors;
    }""", active)
    assert not problems, (selector, active, problems)


def run(browser, mobile):
    errors = []
    page = browser.new_page(viewport={'width': 390 if mobile else 1440, 'height': 844 if mobile else 900},
                            reduced_motion='reduce' if mobile else 'no-preference',
                            is_mobile=mobile, has_touch=mobile, service_workers='block')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith((BASE+'/', 'blob:', 'data:')) else r.abort())
    page.add_init_script("localStorage.setItem('app_lang',JSON.stringify('en'))")
    page.set_default_timeout(15000)

    def visit(route):
        page.goto(BASE+'/#/'+route, wait_until='domcontentloaded')
        decline = page.locator('#analyticsPrompt[open] [data-value=decline]')
        if decline.count():
            decline.click()

    def choose(selector):
        button = page.locator(selector)
        if mobile:
            button.tap()
        else:
            button.focus()
            page.keyboard.press('Enter')
            expect(button).to_be_focused()

    visit('regional')
    if not mobile:
        page.locator('[data-reg-tab=japan]').hover()
        check_group(page, '.regional-tabs', '[data-reg-tab=europe]', False)
    choose('[data-reg-tab=japan]')
    check_group(page, '.regional-tabs', '[data-reg-tab=japan]', mobile)
    visit('global')
    for mode in ('forecast', 'live'):
        choose('.global-mode [data-v='+mode+']')
        check_group(page, '.global-mode', '[data-v='+mode+']', mobile)
        check_group(page, '.map-projection', '[data-g=projection][aria-pressed=true]', mobile)
    choose('[data-g=projection][data-v="2d"]')
    check_group(page, '.map-projection', '[data-v="2d"]', mobile)
    visit('predictions')
    periods = '#predictionForecast .fc-tabs'
    if not mobile:
        for hours in (6, 72, 12, 48):
            page.locator(periods+' [data-hours="'+str(hours)+'"]').hover()
        check_group(page, periods, '[data-hours="24"]', False)
        page.mouse.move(1, 1)
    choose(periods+' [data-hours="48"]')
    check_group(page, periods, '[data-hours="48"]', mobile)
    page.set_viewport_size({'width': 320 if mobile else 960, 'height': 740})
    check_group(page, periods, '[data-hours="48"]', mobile)
    choose('#predictionMap [data-scope=cn]')
    check_group(page, '#predictionMap .fc-tabs', '[data-scope=cn]', mobile)
    visit('predictions?explore=guide')
    explorer_tabs = page.locator('.mx-pills[data-tabs]')
    for option in ('whatif', 'hazards', 'path'):
        choose('.mx-pills[data-tabs] [data-option=' + option + ']')
        expect(explorer_tabs.locator('[data-option=' + option + ']')).to_have_attribute('aria-pressed', 'true')
        expect(explorer_tabs.locator('[aria-pressed=true]')).to_have_count(1)
        page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
        expect(explorer_tabs.locator('.rd-tab-indicator')).to_have_count(0)
        if option == 'whatif':
            expect(page.locator('[data-mx-kind] [data-kind=simulation]')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert not errors, errors
    page.close()
    print('PASS selector alignment, selection, hover and focus', 'touch' if mobile else 'desktop', flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    try:
        for touch in (False, True):
            run(browser, touch)
    finally:
        browser.close()
