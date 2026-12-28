"""Isolated map interaction tests. Uses only the local published snapshots."""
from datetime import datetime, timezone
from urllib.request import urlopen
import json, os, sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
snap = json.load(urlopen(base+'/public-data/forecasts.json'))
now = datetime.fromtimestamp(max(p['at'] for p in snap['points'])/1000, timezone.utc)


def check(browser, width):
    small = width < 870
    page = browser.new_page(viewport={'width': width, 'height': 870}, has_touch=small,
                            reduced_motion='reduce' if small else 'no-preference', service_workers='block')
    page.set_default_timeout(10000)
    page.clock.set_fixed_time(now)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith((base+'/', 'blob:', 'data:')) else r.abort())
    page.goto(base+'/#/bulletins')
    find = page.locator
    decline = find('#analyticsPrompt[open] [data-value=decline]')
    if decline.count():
        decline.click()
    viewport = find('#nwsMapViewport')
    expect(viewport.locator('path.bulletin-state')).to_have_count(51)
    width_before = viewport.bounding_box()['width']
    for code, selector in [('CA','[data-state-label=CA]'), ('VT','.bulletin-state-callout[data-state=VT] rect'),
                           ('GU','.bulletin-territory-tile[data-state=GU]')]:
        item = find(selector)
        item.tap() if small else item.click()
        expect(find('.bulletin-actions select')).to_have_value(code)
        assert viewport.get_attribute('data-map-active') is None
        assert viewport.evaluate('el => el.scrollWidth <= el.clientWidth')
        assert abs(width_before - viewport.bounding_box()['width']) < 1
        expect(find(('.bulletin-state-alerts' if small else '.bulletin-dashboard')+' > .bulletin-records')).to_be_visible()
    toggle = find('[aria-controls=nwsMapViewport]')
    toggle.click()
    expect(viewport).to_have_attribute('data-map-active', '')
    toggle.click()
    assert viewport.get_attribute('data-map-active') is None
    print(width, 'state, callout, territory and pan controls passed')

    page.goto(base+'/#/global')
    find('[data-g=mode][data-v=forecast]').wait_for()
    page.evaluate("""() => {
      const api = NDHazardMarkers, group = api.group, draw = api.draw;
      window.samples = []; window.events = []; window.motion = [];
      api.group = function(rows, distance) {
        const g = group(rows,distance);
        if (distance === 24) window.samples = g.flatMap(item=>item.rows.map(r=>(r.to-r.from)/3600000));
        return g;
      };
      api.draw = function(ctx, groups, compact, progress) {
        if (ctx.canvas.matches('.hazard-points,.flat-points')) {
          window.events = groups.flatMap(g=>g.rows.map(r=>r.kind));
          if(progress<1) window.motion.push(progress);
        }
        return draw(ctx, groups, compact, progress);
      };
      const original = NDForecast.points;
      NDForecast.points = h=> h===48 ? new Promise(resolve=>window.deliver=()=>resolve(original(h))) : original(h);
    }""")
    find('[data-g=mode][data-v=forecast]').click()
    for projection in ('2d','3d'):
        find('[data-g=projection][data-v="'+projection+'"]').click()
        expect(find('.flat-points' if projection=='2d' else '.hazard-points')).to_be_visible()
        bar = '.map-outlook-times [data-v='
        find(bar+'"48"]').click()
        expect(find('[data-outlook-point]')).to_have_count(0)
        find(bar+'"12"]').click()
        expect(find('[data-outlook-point]')).to_be_visible()
        page.evaluate('deliver()')
        page.wait_for_timeout(500)
        expect(find(bar+'"12"]')).to_have_attribute('aria-pressed','true')
        assert page.evaluate('events.length===0 && samples.length && samples.every(h=>h===12)'), page.evaluate('[events.length,samples.slice(0,2)]')
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        expect(find('.global-side')).to_be_hidden()
        assert page.evaluate('motion.length>0') != small
        print(width, projection, 'forecast-only, out-of-order response and motion checks passed')

    player = find('[data-g=outlook-play]')
    player.click()
    expect(find(bar+'"6"]')).to_have_attribute('aria-pressed','true')
    expect(find(bar+'"12"]')).to_have_attribute('aria-pressed','true', timeout=7000)
    player.click()
    page.wait_for_timeout(2700)
    expect(find(bar+'"12"]')).to_have_attribute('aria-pressed','true')
    find('[data-g=mode][data-v=history]').click()
    expect(find('.map-playback')).to_be_visible(timeout=15000)
    expect(find('[data-outlook-point]')).to_have_count(0)
    find('[data-g=mode][data-v=live]').click()
    expect(find('[data-map-layer=live]')).to_be_visible()
    expect(find('[data-outlook-point]')).to_have_count(0)
    assert not errors,errors
    print(width, 'play, stop, history and live passed')
    page.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'), args=['--enable-unsafe-swiftshader'])
    for width in (390,1320):
        check(b,width)
    b.close()
