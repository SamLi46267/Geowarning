"""Exercise all reference layers against a staged GeoWarning build in Chromium."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
layers = 'topo relief elevation contours slope depth night cover density borders satellite'.split()
routes = {
    'regional?region=europe': '.rm-stage image',
    'regional?region=japan': '.rm-stage image',
    'bulletins': '.bulletin-state-map image',
    'china': '.ch-nasa',
    'map': '.ch-nasa',
    'global': '#gmapBase',
}

def switch(page, kind):
    slot = page.locator('.mt-slot')
    slot.locator('.mt-toggle').click()
    expect(slot.locator('.mt-tile')).to_have_count(len(layers))
    slot.locator('[data-type="'+kind+'"]').click()
    expect(slot).to_have_attribute('data-map-type', kind, timeout=12000)
    expect(slot.locator('[aria-pressed=true]')).to_have_attribute('data-type', kind)
    expect(slot.locator('dialog')).not_to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    for width in (1280,390):
        for route,selector in routes.items():
            errors = []
            page = browser.new_page(viewport={'width':width,'height':860}, reduced_motion='reduce',
                                    has_touch=width<500, service_workers='block')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/', 'blob:', 'data:')) else r.abort())
            page.on('pageerror',lambda exc:errors.append(str(exc)))
            page.on('console',lambda msg:errors.append(msg.text) if 'Shader Error' in msg.text else None)
            page.set_default_timeout(12000)
            page.goto(base+'/#/'+route)
            decline = page.locator('#analyticsPrompt[open] [data-value=decline]')
            if decline.count():
                decline.click()
            slot = page.locator('.mt-slot')
            if route=='global':
                expect(page.locator('.hazard-globe canvas').first).to_be_visible()
                switch(page,'topo')
                page.locator('[data-g=projection][data-v="2d"]').click()
                expect(slot).to_have_attribute('data-map-type','topo')
                expect(page.locator(selector)).to_have_attribute('href','assets/layers/global-topo.webp')
            for kind in layers if width>500 else ('topo','borders'):
                switch(page,kind)
                if kind!='borders':
                    image = page.locator(selector).first
                    expect(image).to_be_visible()
                    if kind!='satellite':
                        assert image.get_attribute('href').endswith('-'+kind+'.webp')
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,width,kind)
            if route=='global':
                page.locator('[data-g=projection][data-v="3d"]').click()
                expect(page.locator('.hazard-globe canvas').first).to_be_visible()
                for kind in layers if width>500 else ('night','satellite'):
                    switch(page,kind)
            if route=='china':
                # Refresh the dashboard with the dialog open, then again in the
                # same task as a choice, before the image load event can fire.
                slot.locator('.mt-toggle').click()
                slot.locator('[data-type=night]').focus()
                page.evaluate("window.dispatchEvent(new Event('offline'))")
                expect(slot.locator('dialog')).to_be_visible()
                expect(slot.locator('[data-type=night]')).to_be_focused()
                slot.locator('[data-type=night]').evaluate("""el=>{
                    el.click();
                    window.dispatchEvent(new Event('offline'));
                }""")
                expect(slot).to_have_attribute('data-map-type','night')
                expect(page.locator(selector)).to_have_attribute('href','assets/layers/china-night.webp')
            if route=='bulletins':
                # A decoded image can be reused without a request. Start a fresh document.
                page.goto('about:blank')
                page.route('**/assets/layers/us-topo.webp',lambda r:r.abort())
                page.goto(base+'/#/'+route)
                if decline.count():
                    decline.click()
                slot.locator('.mt-toggle').click()
                slot.locator('[data-type=topo]').click()
                expect(slot.locator('.mt-key')).to_contain_text('unavailable')
                expect(slot).to_have_attribute('data-map-type','borders')
                expect(page.locator('.bulletin-state').first).to_be_visible()
            assert not errors,errors
            page.close()
            print('PASS',width,route,flush=True)
    browser.close()
