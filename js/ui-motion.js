/* GPU-composited sliding tab indicator and KPI transition helper (transform/opacity only). */
(function (root) {
  'use strict';

  function reducedMotion() {
    return root.document?.documentElement?.matches('.reduce-motion,.crisis-mode') ||
      Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function syncIndicator(container, selector) {
    if (!container || !container.isConnected) return;
    var active = container.querySelector(selector);
    var bar = container.querySelector(':scope > .rd-tab-indicator');
    if (!active) {
      if (bar) bar.style.opacity = '0';
      return;
    }
    if (!bar) {
      bar = document.createElement('span');
      bar.className = 'rd-tab-indicator';
      bar.setAttribute('aria-hidden', 'true');
      container.prepend(bar);
    }
    var x = active.offsetLeft;
    var y = active.offsetTop;
    var w = active.offsetWidth;
    var h = active.offsetHeight;
    if (w <= 0 || h <= 0) return;
    bar.style.transition = reducedMotion() ? 'none' : '';
    bar.style.transform = 'translate3d(' + x + 'px, ' + (y + h - 2) + 'px, 0) scaleX(' + (w / 100).toFixed(4) + ')';
    bar.style.opacity = '1';
  }

  function syncAllIndicators() {
    document.querySelectorAll('.hist-tabs').forEach(function (nav) {
      if (nav.querySelector('.hist-views')) return;
      syncIndicator(nav, 'button[aria-pressed="true"]');
    });
    document.querySelectorAll('.global-mode').forEach(function (mode) {
      syncIndicator(mode, 'button.active');
    });
  }

  // Follow the same easing as the Home jump bar. One non-interactive
  // highlight per group, including groups mounted after route changes.
  const groups='.map-projection,.district-chips,.place-hazard-chips,.alert-filters,.hist-period,.real-time-chart-picker,.mx-pills,.mxh-tabs,.mx-toggle,.mxl-steps,.fc-tabs,.db-tabs,.hist-tabs,.hist-views,.global-mode,.regional-tabs,.aid-tabs,.real-time-chart-views,.nav-links,.site-bottom-nav,.pred-mini-range,.hz-choices,.wx-pick,[role=tablist],[role=radiogroup]';
  const option='button,a[href],[role=tab],[role=radio],[role=option]';
  let owner, item, touchEnd;
  function dismiss() {
    if(owner) owner.removeAttribute('data-glide-on');
    owner=item=null;
    clearTimeout(touchEnd);
  }
  function measure() {
    if(!item || !owner) return;
    if(!item.isConnected || !owner.contains(item) || !item.offsetWidth) return dismiss();
    const box=item.getBoundingClientRect(), frame=owner.getBoundingClientRect();
    const sx=frame.width/owner.offsetWidth||1,sy=frame.height/owner.offsetHeight||1;
    const coords=[(box.left-frame.left)/sx+owner.scrollLeft-owner.clientLeft,
      (box.top-frame.top)/sy+owner.scrollTop-owner.clientTop,box.width/sx,box.height/sy];
    ['x','y','w','h'].forEach((key,i)=>owner.style.setProperty('--glide-'+key,coords[i]+'px'));
  }
  function show(e) {
    const target=e.target.closest?.(option);
    if(!target||target.disabled||target.closest('.hero-jumps')||target.matches('[aria-disabled=true]')) return dismiss();
    const group=target.parentElement;
    if(!group || !group.matches(groups) && !(target.matches('[aria-pressed],[aria-selected],[role=radio],[role=tab],[role=option],[data-layer],[data-type],[data-hours],[data-scope],[data-view],[data-mode],[data-wx],[data-lang],[data-range]') &&
       group.querySelectorAll(':scope > :is('+option+')').length>1)) return;
    if(group.namespaceURI!=='http://www.w3.org/1999/xhtml'||getComputedStyle(group).display==='contents') return;
    if(owner!==group) {
      dismiss();
      owner=group;
      group.dataset.glide=getComputedStyle(group).position==='static'?'relative':'fixed';
    }
    item=target;
    measure();
    if(owner)owner.dataset.glideOn='';
    if(e.pointerType==='touch')touchEnd=setTimeout(dismiss,620);
  }
  function leave(e) {
    if(owner && owner.contains(e.target) && !owner.contains(e.relatedTarget) && e.pointerType!=='touch')dismiss();
  }
  document.addEventListener('pointerover',show,true);
  document.addEventListener('pointerout',leave,true);
  document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))show(e);},true);
  document.addEventListener('focusout',leave,true);
  root.addEventListener('blur',dismiss);
  root.addEventListener('hashchange',dismiss);
  root.addEventListener('resize',measure,{passive:true});

  var prevKpis = new WeakMap();
  function animateCounters() {
    if (reducedMotion()) return;
    document.querySelectorAll('.gkpi b, .stat-num, .hist-month-cards strong, [data-home-kpi]').forEach(function (el) {
      var val = (el.textContent || '').trim();
      var prev = prevKpis.get(el);
      prevKpis.set(el, val);
      if (prev !== undefined && prev !== val) {
        el.classList.remove('rd-kpi-tick');
        void el.offsetWidth;
        el.classList.add('rd-kpi-tick');
      }
    });
  }

  var scheduled = 0;
  function scheduleSync() {
    if (scheduled) return;
    scheduled = requestAnimationFrame(function () {
      scheduled = 0;
      syncAllIndicators();
      animateCounters();
    });
  }

  function observe() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    var observer = new MutationObserver(scheduleSync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
  }

  if (document.body) observe();
  else document.addEventListener('DOMContentLoaded', observe, { once: true });

  root.addEventListener('resize', scheduleSync, { passive: true });
  root.addEventListener('DOMContentLoaded', scheduleSync, { once: true });
  if (document.fonts?.ready) document.fonts.ready.then(scheduleSync);

  root.NDUIMotion = { syncAllIndicators: syncAllIndicators, scheduleSync: scheduleSync };
})(window);
