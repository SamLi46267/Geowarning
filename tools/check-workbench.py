"""Preview-only UI checks. Never place calls, visit source links or request remote data."""
from playwright.sync_api import sync_playwright, expect
import json
import sys
from urllib.request import urlopen

base = sys.argv[1].rstrip('/')
with urlopen(base + '/public-data/emergency-directory.json') as handle:
    directory = json.load(handle)
with urlopen(base + '/public-data/europe-alerts.json') as handle:
    sites = {country['code'] for country in json.load(handle)['countries']}
codes = [iso for entry in directory['entries'] for iso in entry['codes']]
assert len(codes) == len(set(codes))
assert sites.union({'CN','JP','US'}) <= set(codes)
assert all(entry['url'].startswith('https://') and entry['authority'] for entry in directory['entries'])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--disable-webgl'])
    for locale, width in [('en', 390), ('ja', 1280), ('zh', 320), ('it', 390), ('es', 390), ('fr', 390)]:
        p = b.new_page(service_workers='block', viewport={'width':width,'height':844}, reduced_motion='reduce')
        p.set_default_timeout(20000)
        errors = []
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.add_init_script("localStorage.setItem('app_lang', JSON.stringify('%s'));" % locale)
        p.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
        if locale == 'en':
            p.route('**/emergency-directory.json', lambda route: route.fulfill(status=503), times=1)
        p.goto(base + '/#/rescue?q=Japan', wait_until='domcontentloaded')
        dismiss = p.locator('#analyticsPrompt[open] [data-value=decline]')
        if dismiss.count():
            dismiss.click()
        expect(p.locator('[data-rescue-search]')).to_have_value('Japan', timeout=15000)
        picker=p.locator('[data-emergency-country]')
        calls=p.locator('.emergency-calls a')
        if locale == 'en':
            expect(p.locator('[data-emergency-picker] [role=status]')).to_be_visible()
            expect(calls).to_have_count(0)
            p.locator('[data-emergency-picker] button').click()
        expect(picker).to_have_value('')
        expect(calls).to_have_count(0)
        for code, numbers in [('JP',['119','110']), ('US',['911']), ('FI',['112']), ('AU',['000']), ('CN',['120','119','110'])]:
            picker.select_option(code)
            assert calls.evaluate_all('links=>links.map(link=>link.getAttribute("href"))') == ['tel:'+n for n in numbers]
            assert p.locator('[data-emergency-links] time').inner_text()==directory['verifiedAt']
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), (locale,width)
        picker.select_option('other')
        expect(calls).to_have_count(0)
        assert not errors,errors
        print('PASS',locale,width,'directory deep link, emergency lines and sources')
        if locale not in ['en','ja']:
            p.close()
            continue
        p.goto(base+'/#/home?category=analytics', wait_until='domcontentloaded')
        chart = p.locator('#mainHistory .hist-overview-chart .hist-plot-scroll')
        chart.wait_for(timeout=45000)
        chart.scroll_into_view_if_needed()
        assert chart.evaluate('e=>e.scrollWidth-e.scrollLeft-e.clientWidth<=2'), 'last date outside visible region'
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), locale
        if width==390:
            p.locator('.archive-scroll-hint button').first.click()
            assert chart.evaluate('e=>e.scrollLeft===0')
            p.locator('.archive-scroll-hint button').last.click()
            assert chart.evaluate('e=>e.scrollLeft>0')
        p.locator('[data-hist=view][value=plot]').click()
        p.locator('[data-filter=chart][value=scatter]').locator('..').click()
        expect(p.locator('.hist-source-key span').first).to_be_visible()
        assert p.locator('.hist-plot-marks [data-chart-value]').count()>0
        # Read the exported chart entirely in memory without saving the download.
        assert p.evaluate("""async () => {
            let xml
            const original = URL.createObjectURL
            URL.createObjectURL = blob => { xml = blob.text(); return original(blob) }
            document.addEventListener('click', e => {
              if (e.target.download) e.preventDefault()
            }, true)
            document.querySelector('[data-hist=image]').click()
            URL.createObjectURL = original
            const doc = new DOMParser().parseFromString(await xml,'image/svg+xml')
            const keys = [...document.querySelectorAll('.hist-source-key span')]
            return keys.every(item=>[...doc.querySelectorAll('text')].some(t=>t.textContent===item.textContent))
        }""")
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), locale
        p.locator('[data-filter=y][value=severity]').locator('..').click()
        expect(p.locator('[data-filter=chart][value=heat]')).to_be_checked()
        assert p.locator('.hist-plot-marks rect').count()>0
        assert not errors,errors
        print('PASS',locale,width,'latest date, scatter, heatmap')
        p.close()
    b.close()
