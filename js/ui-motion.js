/* GPU-composited sliding tab indicator and KPI transition helper (transform/opacity only). */
(function (root) {
  'use strict';

  function reducedMotion() {
    return root.document?.documentElement?.matches('.reduce-motion,.crisis-mode') ||
      Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // The Explorer tabs already have a distinct filled and outlined selection.
  const groups = '.hist-tabs,.global-mode,.regional-tabs,.rm-modes,.pred-page .fc-tabs,.map-projection';
  const selected = new WeakMap();
  // Global map changes recreate the toolbar. Remember only the selected
  // value, then measure both positions in the NEW layout.
  const mapValues = new Map();
  const sizes = root.ResizeObserver && new ResizeObserver(scheduleSync);
  let watched = new Set();

  function position(button) {
    // Offsets stay in the scrolling group's coordinate system. Inset the
    // line to clear pill corners and keep it out of the text and focus ring.
    const width = Math.min(64, Math.round(button.offsetWidth * .48));
    const x = button.offsetLeft + (button.offsetWidth - width) / 2;
    const y = button.offsetTop + button.offsetHeight - 6;
    return 'translate3d(' + x + 'px,' + y + 'px,0) scaleX(' + width / 100 + ')';
  }

  function syncIndicator(group) {
    const projection = group.matches('.map-projection');
    const key = projection ? 'projection' : group.matches('.global-mode') ? 'mode' : '';
    const active = group.querySelector(projection ? ':scope > button[data-g=projection][aria-pressed=true]' :
      ':scope > button[aria-pressed=true], :scope > button.active');
    let bar = group.querySelector(':scope > .rd-tab-indicator');
    if (!active || !active.offsetWidth || !active.offsetHeight) {
      if (bar) bar.hidden = true;
      return;
    }
    if (!bar) {
      // A span here inherits the visibility/width of projection help text.
      bar = document.createElement('i');
      bar.className = 'rd-tab-indicator';
      bar.setAttribute('aria-hidden', 'true');
      group.append(bar);
    }
    let previous = selected.get(group);
    if (key) {
      const value = mapValues.get(key);
      if (!previous && value) previous = group.querySelector(':scope > button[data-v="' + CSS.escape(value) + '"]');
      mapValues.set(key, active.dataset.v);
    }
    const to = position(active);
    const still = reducedMotion() || !bar.getAnimations;
    if (previous === active && bar.dataset.position === to && !bar.hidden) {
      if (still) bar.getAnimations?.().forEach(animation => animation.cancel());
      return;
    }
    const sameRow = previous?.offsetWidth && previous.offsetTop === active.offsetTop;
    const from = sameRow && previous !== active && !bar.hidden && !still ?
      (bar.getAnimations().length ? getComputedStyle(bar).transform : position(previous)) : null;
    bar.getAnimations?.().forEach(animation => animation.cancel());
    bar.hidden = false;
    bar.style.transform = to;
    bar.dataset.position = to;
    selected.set(group, active);
    if (from && from !== to && bar.animate) {
      bar.animate([{ transform: from }, { transform: to }], {
        duration: 300, easing: 'cubic-bezier(.22,.83,.31,1.08)'
      });
    }
  }

  function syncAllIndicators() {
    const next = new Set();
    document.querySelectorAll(groups).forEach(group => {
      if (group.querySelector('.hist-views')) return;
      syncIndicator(group);
      next.add(group);
      group.querySelectorAll(':scope > button').forEach(button => next.add(button));
    });
    const jumps = document.querySelector('.hero-jumps');
    if (jumps) {
      jumps.querySelectorAll('button').forEach(button => next.add(button));
      syncJump(jumps);
    }
    for (const el of watched) if (!next.has(el)) sizes?.unobserve(el);
    for (const el of next) if (!watched.has(el)) sizes?.observe(el);
    watched = next;
  }

  // The home jump strip has no selected mode. Follow the real pointer or
  // keyboard focus and clear the highlight over gaps, on blur and on touch.
  function syncJump(jumps) {
    const hovered = root.matchMedia('(hover:hover)').matches && jumps.querySelector('button:hover');
    const item = jumps.querySelector('button:focus-visible') || hovered;
    jumps.toggleAttribute('data-highlighted', !!item);
    if (!item) return;
    jumps.style.setProperty('--dock-left', item.offsetLeft + 'px');
    jumps.style.setProperty('--dock-width', item.offsetWidth + 'px');
  }
  for (const type of ['pointerover','pointerout','focusin','focusout']) {
    document.addEventListener(type, event => {
      const jumps = event.target.closest?.('.hero-jumps');
      if (jumps) requestAnimationFrame(() => syncJump(jumps));
    });
  }
  root.addEventListener('hashchange', () => mapValues.clear());
  root.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', scheduleSync);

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
    var observer = new MutationObserver(records => {
      // The animated globe updates its labels every frame, independently
      // of the layout of the toolbars and counters.
      if (records.some(record => !record.target.closest?.('.orbit-scene,.rd-tab-indicator'))) scheduleSync();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
  }

  if (document.body) observe();
  else document.addEventListener('DOMContentLoaded', observe, { once: true });

  root.addEventListener('resize', scheduleSync, { passive: true });
  root.addEventListener('DOMContentLoaded', scheduleSync, { once: true });
  if (document.fonts?.ready) document.fonts.ready.then(scheduleSync);

  root.NDUIMotion = { syncAllIndicators: syncAllIndicators, scheduleSync: scheduleSync };
})(window);
