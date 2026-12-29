/* Motion belongs to the view. Sources, map coordinates and reporting clocks
 * are independent of these effects, including during an interrupted route. */
(function(root, doc) {
  'use strict';
  const html = doc.documentElement;
  const os = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => os.matches || html.matches('.reduce-motion,.crisis-mode');
  const playing = new Map();
  const ease = 'cubic-bezier(.16,.82,.28,1)';
  const spring = 'cubic-bezier(.2,.92,.29,1.19)';
  function animate(el, frames, duration, easing= ease, delay=0) {
    if (!el?.animate || still() || !el.isConnected || doc.hidden) return;
    playing.get(el)?.cancel();
    const effect = el.animate(frames,{duration,easing,delay,fill:'backwards'});
    playing.set(el,effect);
    effect.onfinish = effect.oncancel = () => {
      if (playing.get(el) === effect) playing.delete(el);
    };
  }
  function stop() {
    for (const effect of playing.values()) effect.cancel();
    playing.clear();
  }
  function preference() {
    if (still() || doc.hidden) stop();
  }
  os.addEventListener?.('change',preference);
  doc.addEventListener('visibilitychange',preference);
  new MutationObserver(preference).observe(html,{attributes:true,attributeFilter:['class']});

  function enter(view) {
    // Transform the heading, never the page that contains fixed map controls.
    const title = view.querySelector('h1');
    if (!title || title.closest('.main-hero,.rescue-page,.report-page')) return;
    animate(title,[{translate:'-16px 0',opacity:.52},{translate:'0 0',opacity:1}],450,spring);
  }
  const sections = [
    '.outlook-stage','.activity-title','.home-region-title',
    '.highlight-card','.hist-heading','.hist-plot-marks',
    '.pred-overview','.pred-hours','#predictionMap .pred-section','#forecastSkill',
    '.real-time-region > header','.real-time-chart','.product-card','.hist-month-cards'
  ].join(',');
  const enrolled = new WeakSet();
  const reveal = 'IntersectionObserver' in root ? new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      reveal.unobserve(el);
      if(!el.isConnected || el.closest('[inert]') || el.contains(doc.activeElement)) continue;
      if(el.matches('.hist-plot-marks')) {
        // Reveal each observed run separately. No interpolated data or moving hit targets.
        for (const line of el.querySelectorAll('polyline')) {
          const len=line.getTotalLength?.();
          if (len>0) animate(line,[{strokeDasharray:len+' '+len,strokeDashoffset:len},
            {strokeDasharray:len+' '+len,strokeDashoffset:0}],550);
        }
        continue;
      }
      if(el.matches('.highlight-card')) {
        const i=Array.from(el.parentElement.children).indexOf(el);
        // The actionable title stays stable while its decorative illustration arrives.
        animate(el.querySelector('.highlight-art'),[{translate:'0 14px',opacity:.3},{translate:'0 0',opacity:1}],480,ease,Math.min(i,3)*85);
        continue;
      }
      const tile = el.matches('.product-card');
      const stagger = tile && el.offsetWidth < el.parentElement.offsetWidth*.8 ?
        Array.from(el.parentElement.children).indexOf(el)*65 : 0;
      animate(el,[
        {translate:'0 38px',opacity:.45},
        {translate:'0 -3px',opacity:1,offset:.7},
        {translate:'0 0',opacity:1}
      ],650,'cubic-bezier(.22,.65,.23,1)',stagger);
    }
  },{rootMargin:'0px 0px -3% 0px'}) : null;
  function register(el) {
    if(!reveal || enrolled.has(el)) return;
    enrolled.add(el);
    reveal.observe(el);
  }
  let barX, syncId;
  function navSync() {
    syncId=0;
    const nav=doc.getElementById('navbar');
    const active=nav && [...nav.querySelectorAll('.site-nav-link[aria-current="page"]')].find(el=>el.offsetWidth);
    if(!active) {barX=undefined;return;}
    const r=active.getBoundingClientRect();
    const next=r.left+r.width/2;
    if(barX!=null && Math.abs(barX-next)>1) {
      const bar=active.querySelector('.cinema-indicator');
      if(bar) animate(bar,[{translate:barX-next+'px 0'},{translate:'0 0'}],350,spring);
    }
    barX=next;
  }
  function navChanged() {
    const nav=doc.getElementById('navbar');
    nav?.querySelectorAll('.site-nav-link[aria-current="page"]').forEach(el=>{
      if(el.querySelector('.cinema-indicator')) return;
      const line=doc.createElement('i');
      line.className='cinema-indicator';
      line.ariaHidden='true';
      el.append(line);
    });
    if(!syncId)syncId=requestAnimationFrame(navSync);
  }
  const nav=doc.getElementById('navbar');
  if(nav) new MutationObserver(navChanged).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current']});
  root.addEventListener('resize',()=>{barX=undefined;navChanged();},{passive:true});
  navChanged();

  // Observe inserted view sections once, including lazy charts. Frame-by-frame
  // Earth positions and marker text updates never schedule a layout pass here.
  const watch=new MutationObserver(records=>{
    for (const record of records) {
      if (record.target.closest?.('.orbit-scene,#navbar,.hist-plot-marks')) continue;
      for(const node of record.removedNodes) {
        if (node.nodeType!==1 || !reveal || node.isConnected) continue;
        if(enrolled.has(node)) reveal.unobserve(node);
        node.querySelectorAll(sections).forEach(el=>reveal.unobserve(el));
      }
      for (const node of record.addedNodes) {
        if(node.nodeType!==1) continue;
        if (node.matches(sections)) register(node);
        node.querySelectorAll(sections).forEach(register);
      }
    }
  });
  watch.observe(doc.getElementById('app')||doc.body,{childList:true,subtree:true});
  doc.querySelectorAll(sections).forEach(register);
  doc.addEventListener('click',event=>{
    if (still() || !event.target.isConnected) return;
    const target=event.target.closest?.('.btn,.site-nav-link,.hero-jumps button,.pred-jump button,.pred-open,.saved-places-actions button,.mt-toggle,.search-close');
    if (!target || target.matches(':disabled') || target.closest('.emergency-action,.rescue-page')) return;
    animate(target,[{scale:'1'},{scale:'.95',offset:.19},{scale:'1.04',offset:.5},{scale:'.99',offset:.79},{scale:'1'}],300,'ease-out');
  },true);
  // Reuse the live elements so a responsive change keeps their handlers,
  // current values, focus and accessible labels. No secondary feed requests.
  const phone=matchMedia('(max-width:720px)');
  function arrangeChina(view) {
    const map=view?.querySelector('.home-dashboard .china-map-main');
    if(!map) return;
    const stats=view.querySelector('.stat-row'), action=map.querySelector('.map-scan-btn');
    const header=view.querySelector('.home-dashboard .hero > .container');
    const panel=map.querySelector('.section-head');
    if(!stats || !action || !header || !panel) return;
    const focused = doc.activeElement;
    if(phone.matches && !map.contains(stats)) {
      map.querySelector('.map-preview').after(stats,action);
    } else if(!phone.matches && map.contains(stats)) {
      header.querySelector('.city-status-line').after(stats);
      panel.append(action);
    }
    if (focused===action || stats.contains(focused)) focused.focus({preventScroll:true});
  }
  phone.addEventListener?.('change',()=>arrangeChina(doc.getElementById('view')));
  // The native summary remains the visible close control. Do not capture
  // gestures inside the scrollable list or over the interactive map.
  let drag;
  const selector='.map-alert-sheet[open]:not(.gfull *)';
  function closeSheet(el,restore) {
    if (!el?.isConnected) return;
    el.open=false;
    if(restore) el.querySelector('summary')?.focus({preventScroll:true});
  }
  doc.addEventListener('keydown',e=>{
    if (phone.matches && e.key==='Escape' && !doc.querySelector('dialog[open]')) {
      const sheet=doc.querySelector('#view:not([inert]) '+selector);
      closeSheet(sheet, sheet?.contains(doc.activeElement));
    }
  });
  doc.addEventListener('pointerdown',e=>{
    if (!phone.matches) return;
    const sheet=doc.querySelector('#view:not([inert]) '+selector);
    if (!sheet) return;
    if(!sheet.contains(e.target)) closeSheet(sheet,false);
    else if(e.target.closest('summary')===sheet.firstElementChild && e.pointerType==='touch')
      drag={sheet,id:e.pointerId,y:e.clientY};
  },{passive:true});
  doc.addEventListener('pointercancel',()=>{drag=null;});
  doc.addEventListener('pointerup',e=>{
    if (!drag || drag.id!==e.pointerId) return;
    if (e.clientY-drag.y>56) {
      // A synthesized tap on the summary must not reopen the dismissed sheet.
      const summary=drag.sheet.firstElementChild;
      const suppress=event=>event.preventDefault();
      summary.addEventListener('click',suppress,{once:true});
      setTimeout(()=>summary.removeEventListener('click',suppress),320);
      closeSheet(drag.sheet,true);
    }
    drag=null;
  });
  root.NDCinema={enter,still,arrangeChina};
})(window,document);
