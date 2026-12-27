"""Exercise normal-motion basemap swaps, independent of provider availability.

python tools/check-map-motion.py http://127.0.0.1:8743
"""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')

# Record the actual uniforms submitted to the GPU, including the two polar
# materials. A changed menu label alone cannot verify a surface transition.
trace = """
window.blends = [];
for (const gl of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!gl) continue;
    const proto = gl.prototype;
    const locations = new WeakSet();
    const lookup = proto.getUniformLocation;
    const upload = proto.uniform1f;
    proto.getUniformLocation = function(program, name) {
        const result = lookup.call(this,program,name);
        if (name==='mapMix' && result) locations.add(result);
        return result;
    };
    proto.uniform1f = function(location,value) {
        if (locations.has(location)) blends.push(value);
        return upload.call(this,location,value);
    };
}
"""

def open_map(browser, route, mobile=False):
    page = browser.new_page(viewport={'width':390 if mobile else 1280,'height':860},
                            reduced_motion='no-preference',has_touch=mobile,service_workers='block')
    errors = []
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','blob:','data:')) else r.abort())
    if route=='global':
        page.add_init_script(trace)
    page.goto(base+'/#/'+route)
    decline = page.locator('#analyticsPrompt[open] [data-value=decline]')
    if decline.count():
        decline.click()
    page.wait_for_selector('.mt-slot[data-map-type]',timeout=20000)
    page.locator('.mt-toggle').scroll_into_view_if_needed()
    return page,errors

def choose(page, kind):
    page.locator('.mt-toggle').click()
    page.locator('.mt-tile[data-type='+kind+']').click()
    expect(page.locator('.mt-slot')).to_have_attribute('data-map-type',kind,timeout=10000)

def check_flat(page, selector):
    # Pause a real outgoing layer midway, then interrupt it with another
    # selection. Only the basemap should be in the animated group.
    check = page.evaluate("""async selector=>{
        const surface=document.querySelector(selector);
        const slot=document.querySelector('.mt-slot');
        const select=id=>slot.querySelector('[data-type='+id+']').click();
        const next = () => new Promise(resolve=>requestAnimationFrame(resolve));
        async function waitFor(id) {
            const deadline=performance.now()+8000;
            while(slot.dataset.mapType!==id && performance.now()<deadline) await next();
            if (slot.dataset.mapType!==id) throw Error('Missing layer '+id);
        }
        function bounds() {
            const r=surface.getBoundingClientRect();
            return [r.x+scrollX,r.y+scrollY,r.width,r.height].map(Math.round);
        }
        const before=bounds();
        select('topo');
        await waitFor('topo');
        await Promise.all(surface.getAnimations({subtree:true}).filter(a=>
          Number.isFinite(a.effect.getTiming().iterations)).map(a=>a.finished.catch(()=>{})));
        select('density');
        await waitFor('density');
        const previous=surface.querySelector('.mt-outgoing');
        const fade=previous.getAnimations()[0];
        fade.pause();
        fade.currentTime=fade.effect.getTiming().duration/2;
        const mid=+getComputedStyle(previous).opacity;
        const pixelsOnly=previous.children.length>0 && [...previous.children].every(node=>
            node.localName==='image' && !node.id) && previous.getAttribute('pointer-events')==='none';
        fade.play();
        select('night');
        await waitFor('night');
        return {before,after:bounds(),mid,pixelsOnly};
    }""",selector)
    assert check['before']==check['after'] and check['pixelsOnly'] and .35<check['mid']<.65,check
    expect(page.locator('.mt-outgoing')).to_have_count(0)
    # Delay decoding of one selection until after a later click.
    page.evaluate("""async ()=>{
        const decode=Image.prototype.decode;
        let release, started;
        const decoding=new Promise(resolve=>started=resolve);
        const pending=new Promise(resolve=>release=resolve);
        window.lateLayer=()=>{
            Image.prototype.decode=decode;
            release();
        };
        Image.prototype.decode=function(){
            if (!this.src.includes('-depth.webp')) return decode.call(this);
            started();
            return pending;
        };
        document.querySelector('.mt-tile[data-type=depth]').click();
        await Promise.race([decoding,new Promise((_,reject)=>setTimeout(()=>reject(Error('decode did not start')),8000))]);
        document.querySelector('.mt-tile[data-type=borders]').click();
    }""")
    page.evaluate('lateLayer()')
    expect(page.locator('.mt-outgoing')).to_have_count(0)
    expect(page.locator('.mt-slot')).to_have_attribute('data-map-type','borders')
    page.evaluate("document.documentElement.classList.add('reduce-motion')")
    choose(page,'relief')
    expect(page.locator('.mt-outgoing')).to_have_count(0)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN','/usr/bin/chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    for route,selector,mobile in [('regional?region=europe','.rm-stage',True),
                                  ('regional?region=japan','.rm-stage',False),
                                  ('china','.china-svg',True),('map','.china-svg',False),
                                  ('bulletins','.bulletin-state-map',True)]:
        page,errors = open_map(browser,route,mobile)
        check_flat(page,selector)
        assert not errors,errors
        page.close()
        print('PASS stable bounds, blend, interruption, reduced motion',route,flush=True)
    page,errors = open_map(browser,'global')
    spin=page.locator('.hazard-spin')
    expect(spin).to_have_attribute('data-rotating','true')
    for kind,auto in [('topo','true'),('night','false'),('satellite','false')]:
        if kind=='night':
            spin.click()
        page.evaluate('blends.length=0')
        choose(page,kind)
        for _ in range(40):
            values = page.evaluate('blends.slice()')
            if values and 0 in values and values[-1]==1:
                break
            page.wait_for_timeout(100)
        print(kind,len(set(values)),'mix levels',flush=True)
        assert values and values[-1]==1 and any(0<v<1 for v in values), (kind,values,errors)
        expect(spin).to_have_attribute('data-rotating',auto)
    print('PASS spinning and paused GPU blends',flush=True)
    choose(page,'elevation')
    page.locator('[data-g=projection][data-v="2d"]').click()
    expect(page.locator('#gmapBase')).to_have_attribute('href','assets/layers/global-elevation.webp')
    check_flat(page,'.gmap')
    page.locator('[data-g=mode][data-v=history]').click()
    page.locator('.playback-bars button').last.click(timeout=45000)
    expect(page.locator('#gmapBase')).to_have_attribute('href','assets/layers/global-relief.webp')
    choose(page,'night')
    expect(page.locator('#gmapBase')).to_have_attribute('href','assets/layers/global-night.webp')
    assert not errors,errors
    print('PASS 2D blend, projection and playback layer continuity')
    browser.close()
