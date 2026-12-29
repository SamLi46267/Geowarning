// One read of the globe feeds drives both the first-screen markers and this
// bulletin. No independent network requests, auto-advancing carousel or timers.
(function (root) {
  'use strict';
  const R = root.NDReports;
  const {esc, web} = root.NDCore;
  const typeNames = {EQ:'earthquakeType', TC:'gdacsCyclone', WF:'gdacsWildfire', FL:'gdacsFlood', DR:'gdacsDrought'};
  function coordinates(row) {
    return Math.abs(row.lat).toFixed(2) + '°' + (row.lat < 0 ? 'S' : 'N') + '  ' +
      Math.abs(row.lon).toFixed(2) + '°' + (row.lon < 0 ? 'W' : 'E');
  }
  function typeLabel(row) {
    if (row.source === 'nws' || row.source === 'jma' || row.source === 'meteoalarm') return row.title;
    if (Number.isFinite(row.mag)) return 'M' + (Number.isInteger(row.mag) ? row.mag.toFixed(1) : row.mag);
    return Object.hasOwn(typeNames, row.type) ? web(typeNames[row.type]) : row.type;
  }
  function stamp(at, lang, short) {
    if (!R.validTime(at)) return '—';
    const iso = new Date(at).toISOString();
    const date = new Intl.DateTimeFormat(lang, {day:'numeric', month:'short', year:short ? undefined : 'numeric', timeZone:'UTC'}).format(at);
    const showDay = !short || iso.slice(0,10) !== new Date().toISOString().slice(0,10);
    return '<time datetime="' + iso + '" title="' + iso + '">' + (showDay ? esc(date) + ' · ' : '') + iso.slice(11,16) + ' UTC</time>';
  }
  function arrow() {
    return '<svg class="brief-arrow" width="18" height="18" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>';
  }

  // Orthographic locator from the existing Natural Earth samples. The marker is
  // exactly at the projection origin. Rings are a reticle, never a radius of risk.
  function drawLocator(canvas, row) {
    if (!canvas || !R.hasPoint(row)) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rad = Math.PI / 180, center = row.lat * rad;
    const sin = Math.sin(center), cos = Math.cos(center);
    const size = 300, r = size - 12;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,600,600);
    ctx.translate(size,size);
    const shade = ctx.createRadialGradient(-85,-135,5,0,0,r);
    shade.addColorStop(0,'#154761'); shade.addColorStop(.8,'#0c2d44'); shade.addColorStop(1,'#0b2339');
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.fill();
    ctx.save();
    ctx.clip();
    function project(lon,lat) {
      const l = (lon - row.lon)*rad, p = lat * rad;
      const z = sin * Math.sin(p) + cos * Math.cos(p) * Math.cos(l);
      if (z < 0) return null;
      return [r * Math.cos(p) * Math.sin(l), -r * (cos * Math.sin(p) - sin * Math.cos(p) * Math.cos(l))];
    }
    ctx.strokeStyle = '#9acaec32'; ctx.lineWidth = 1.2;
    for (let n=-180;n<180;n+=15) {
      for (const latLine of (Math.abs(n) < 90 ? [true,false] : [false])) {
        ctx.beginPath();
        let prev = false;
        for (let a=-180;a<=180;a+=2) {
          const p = latLine ? project(a,n) : project(n,a/2);
          if (p) prev ? ctx.lineTo(...p) : ctx.moveTo(...p);
          prev = !!p;
        }
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#7bc9ccbf';
    for (const [lon,lat] of root.GLOBE_LAND || []) {
      const p = project(lon,lat);
      if (p) ctx.fillRect(p[0]-1.9,p[1]-1.9,3.8,3.8);
    }
    ctx.restore();
    ctx.strokeStyle = '#71cace8c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.stroke();
    const tint = row.type === 'EQ' ? '#ffda87' : row.level === 'red' ? '#ff8592' : row.level === 'orange' ? '#ffac64' : '#7df8e6';
    ctx.strokeStyle = tint; ctx.lineWidth = 3;
    for (const radius of [26,52,80]) {
      ctx.globalAlpha = 24 / radius;
      ctx.beginPath(); ctx.arc(0,0,radius,0,Math.PI*2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = tint; ctx.strokeStyle = '#051322'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0,0,14,0,Math.PI*2); ctx.fill(); ctx.stroke();
  }
  function locator(row) {
    return R.hasPoint(row) ? '<canvas class="brief-locator" width="600" height="600" aria-hidden="true"></canvas>' : '';
  }
  function reportStatus(row, lang) {
    const state = row.archived ? 'archived' : root.navigator.onLine === false ? 'unavailable' : row.fresh ? 'current' : 'delayed';
    return root.NDAlertVisuals.status(state,lang,row.source.toUpperCase());
  }
  function agencyLevel(row) {
    if (row.source !== 'gdacs' || !['green','orange','red'].includes(row.level)) return '';
    return ' · ' + web('gdacs' + row.level[0].toUpperCase() + row.level.slice(1));
  }
  function reportKind(row, lang) {
    return root.NDAlertVisuals.kindBadge(row.source === 'usgs' ? 'observation' : row.source === 'gdacs' ? 'event' : 'official',lang);
  }
  function itemHtml(row, l, distance) {
    const value = typeLabel(row);
    const second = row.area || row.title || '';
    return '<a class="brief-item" href="' + esc(R.href(row)) + '">' + root.NDAlertVisuals.hazard(row.type === 'EQ' ? 'EQ' : row.raw?.event || row.type) +
      '<span class="brief-item-copy"><strong>' + esc(value + agencyLevel(row)) + '</strong> ' + esc(second === value ? '' : second) +
      '<small>' + reportKind(row,l) + ' ' + reportStatus(row,l) + ' · ' + stamp(row.at,l,true) +
      (Number.isFinite(distance) ? ' · ' + (distance < 1 ? '&lt;1' : Math.round(distance)) + ' km' : '') + '</small></span>' + arrow() + '</a>';
  }
  function leadHtml(row, lang) {
    const priority = row.source === 'gdacs' && ['orange','red'].includes(row.level);
    const priorityText = agencyLevel(row);
    const tag = row.source === 'usgs' ? row.fresh ? 'latestQuake' : 'largest' : 'featured';
    return '<a class="brief-feature" href="' + esc(R.href(row)) + '"' +
      (row.fresh && priority ? ' data-level="' + row.level + '"' : '') + '>' + locator(row) +
      '<span class="brief-tag">' + esc(R.t(tag,lang) + priorityText) + '</span>' +
      reportKind(row,lang) +
      '<span class="brief-headline">' + root.NDHazardMarkers.symbol(row.type) + esc(typeLabel(row)) + '</span>' +
      '<strong class="brief-place">' + esc(row.title) + '</strong>' +
      '<span class="brief-byline">' + reportStatus(row,lang) + ' · ' + stamp(row.at,lang,true) + '</span>' +
      '<span class="brief-cta">' + esc(R.t('open',lang)) + arrow() + '</span>' +
      '<span class="brief-fix">' + esc(coordinates(row)) + '</span></a>';
  }
  function skeleton(l) {
    return '<section class="briefing" aria-labelledby="homeActivityTitle" id="homeActivity">' +
      '<div class="brief-select" role="group" aria-label="' + esc(R.t('recent',l)) + '">' +
      [['all',R.t('all',l)],['usgs','USGS'],['gdacs','GDACS']].map(([id,name]) =>
        '<button type="button" aria-pressed="' + (id === 'all') + '" data-brief-source="' + id + '">' + esc(name) + '</button>').join('') +
      '<a href="#/disasters">' + esc(R.t('allReports',l)) + arrow() + '</a></div>' +
      '<div class="brief-content" aria-busy="true"><div role="status" class="brief-empty">' + esc(R.t('loading',l)) + '</div></div></section>';
  }
  function paint(host, l, data) {
    if (!host?.isConnected) return;
    const content = host.querySelector('.brief-content');
    const previous = host.briefData;
    host.briefData = data;
    if (!previous) host.addEventListener('click', e => {
      const pill = e.target.closest('[data-brief-source]');
      if (!pill || pill.getAttribute('aria-pressed') === 'true') return;
      host.querySelectorAll('[data-brief-source]').forEach(el => el.setAttribute('aria-pressed', el === pill));
      render(host,l);
    });
    render(host,l);
    function render(host, l) {
      const input = host.briefData;
      const selection = host.querySelector('[aria-pressed="true"]').dataset.briefSource;
      const all = selection === 'all';
      const loading = (all || selection === 'usgs') && input.quakePending || (all || selection === 'gdacs') && input.eventPending;
      const rows = R.latest([...(all || selection === 'usgs' ? input.quakes : []), ...(all || selection === 'gdacs' ? input.events : [])]);
      const lead = R.featured(rows);
      const shown = R.headlines(rows, lead);
      const empty = (all && !input.quakeAvailable && !input.eventAvailable) || (selection === 'usgs' && !input.quakeAvailable) ||
        (selection === 'gdacs' && !input.eventAvailable) ? web('dataUnavailable') : R.t('noReports',l);
      let html = lead ? leadHtml(lead,l) + (shown.length ? '<div class="brief-list">' + shown.map(row => itemHtml(row,l)).join('') + '</div>' : '') :
        '<div class="brief-empty" role="status">' + esc(loading ? R.t('loading',l) : empty) + '</div>';
      content.setAttribute('aria-busy', !!loading);
      if (content.rendered === html) return;
      // A periodic refresh must not steal keyboard focus from a chosen report.
      const active = content.contains(document.activeElement) && document.activeElement.getAttribute('href');
      content.innerHTML = html;
      content.rendered = html;
      if (lead) drawLocator(content.querySelector('canvas'), lead);
      if (active) (Array.from(content.querySelectorAll('a')).find(link => link.getAttribute('href') === active) ||
        host.querySelector('[aria-pressed=true]')).focus({preventScroll:true});
    }
  }
  root.NDBriefing = {skeleton, paint, drawLocator, locator, coordinates, typeLabel, itemHtml, stamp, arrow};
})(window);
