// Shareable detail route. Resolve only known feeds and local catalog months.
// Never use the URL to provide a title, severity, status or source URL.
(function (root) {
  'use strict';
  const R = root.NDReports, B = root.NDBriefing, C = root.NDCore;
  const {esc,web} = C;
  const rev = root.NDAlertRevisions;
  const intel = root.NDAlertIntel;
  const guidance = {EQ:'earthquake', DR:'drought', WF:'forestfire', FL:'flood', TC:'typhoon'};
  const monthPattern = /^20\d{2}-(?:0[1-9]|1[0-2])$/;
  let dispose;
  function unmount() { dispose?.(); dispose = null; }

  async function local(path, signal) {
    const timer = new AbortController();
    const abort = () => timer.abort();
    if (signal.aborted) return;
    signal.addEventListener('abort', abort, {once:true});
    const handle = setTimeout(abort, 12000);
    try {
      const response = await fetch('public-data/' + path + '.json', {cache:'no-cache', signal:timer.signal});
      if (response.ok) return await response.json();
    } catch (_) { /* A missing archive is not evidence of cancellation. */ }
    finally {
      clearTimeout(handle);
      signal.removeEventListener('abort', abort);
    }
  }

  async function archive(q, signal) {
    if (q.source === 'gdacs') {
      // The compact index stores events, not all their individual episodes.
      const data = await local('history-catalog/gdacs', signal);
      const rec = data?.rows?.find(r => r[0] === q.type && String(r[1]) === q.id);
      if (!rec) return;
      const row = R.disaster({geometry:{type:'Point',coordinates:rec[5]},
        properties:{eventid:q.id, eventtype:q.type, alertlevel:rec[2], name:rec[3], fromdate:rec[4],
          datemodified:rec[9], country:rec[6]?.map(place => place.countryname).join(', ')}}, null, false);
      if (!row) return;
      return {...row, archived:true, episodeMissing:!!q.episode, original:'https://www.gdacs.org/report.aspx?' +
        new URLSearchParams({eventtype:row.type, eventid:row.id})};
    }
    if (!monthPattern.test(q.month || '') || q.month > R.month(Date.now())) return;
    if (q.source === 'usgs') {
      const data = await local('history-catalog/quake-' + q.month, signal);
      const rec = data?.rows?.find(r => String(r[7]) === q.id && R.month(r[0]) === q.month &&
        root.GdacsStatus.isEarthquakeType(r[6]));
      if (!rec) return;
      const row = R.quake({id:q.id, timestamp:rec[0], longitude:rec[1], latitude:rec[2],
        depth_km:rec[3], magnitude:rec[4], place:rec[5]}, {source:'USGS'}, false);
      if (!row) return;
      // Legacy monthly rows combine catalogs and have no per-row publisher.
      // Never infer a USGS origin or bulletin URL just from the requested ID.
      return {...row, archived:true, archiveSource:'USGS / APIZERO', original:''};
    }
    if (q.source === 'nws') {
      const data = await local('nws-history/' + q.month, signal);
      if (!data) return;
      const rec = Object.values(data).flat().find(r => Array.isArray(r) && r[0] === q.id &&
        R.month(Date.parse(r[1])) === q.month && Array.isArray(r[4]) && ['Alert','Update','Cancel'].includes(r[5]));
      if (!rec) return;
      return {id:q.id, source:'nws', type:'CN', title:rec[2], area:rec[4].join(', '), at:Date.parse(rec[1]),
        level:String(rec[3]).toLowerCase(), raw:{}, archived:true, original:'https://api.weather.gov/alerts/' + encodeURIComponent(q.id)};
    }
  }
  function fromGlobal(q, data) {
    const now = Date.now();
    if (q.source === 'usgs') {
      const window = root.GdacsStatus.quakeWindow(data, now);
      if (!window) return {};
      const rows = window.quakes.map(quake => R.quake(quake, data, window.fresh && navigator.onLine !== false)).filter(Boolean);
      const item = rows.find(r => r.id === q.id);
      return {item, related:item && R.nearby(item,rows)};
    }
    const window = root.NDGlobalFeeds.gdacsWindow(data, now);
    if (!window) return {};
    const rows = window.events.map(f => R.disaster(f, window.checkedAt, window.fresh && navigator.onLine !== false)).filter(Boolean);
    const records = rows.filter(row => row.id === q.id && row.type === q.type).sort((a,b) => b.at-a.at);
    const exact = records.find(r => String(r.episode) === q.episode);
    const item = exact || records[0];
    if (item && q.episode && !exact) item.episodeMissing = true;
    return {item, related:item && R.nearby(item,rows), records};
  }
  function fromNws(q, feed) {
    const now = Date.now();
    if (!feed) return {};
    const message = feed.reports.get(q.id) || feed.cancellations.find(r => r.id === q.id);
    if (!message) return {};
    const item = R.bulletin(message,feed,now);
    const related = [];
    if (item?.fresh && message.zones.length) {
      const zones = new Set(message.zones);
      for (const other of root.NDLiveBulletins.activeRows(feed,now)) {
        if (other.id === message.id || !other.zones.some(zone => zones.has(zone))) continue;
        related.push({row:R.bulletin(other,feed,now)});
        if (related.length === 3) break;
      }
    }
    const previous = message.references.map(id => feed.reports.get(id)).filter(r => r && r.sent < message.sent);
    return {item,related,previous};
  }
  function fromRegional(q, data) {
    const japan = q.source === 'jma';
    const view = root.NDRegionalFeeds.regionalView(japan ? 'japan' : 'europe',data);
    if (!['current','outdated','partial'].includes(view.state) || !japan && data.source !== 'MeteoAlarm') return {};
    const active = view.alerts.find(a => a.id === q.id);
    const raw = active || view.reports.find(a => a.id === q.id) || (!japan && data.alerts.find(a => a.id === q.id));
    if (!raw) return {};
    const country = view.countries?.get(raw.country);
    const fresh = navigator.onLine !== false && (view.state === 'current' ||
      view.state === 'partial' && (japan ? !!active : country?.fresh));
    const start = Date.parse(raw.effective), expires = Date.parse(raw.expires);
    const state = raw.category === 'cancelled' ? 'cancelled' : expires <= Date.now() ? 'expired' :
      raw.category === 'upcoming' ? 'upcoming' :
      fresh && active && (raw.kind === 'weather' || start <= Date.now() && expires > Date.now()) ? 'valid' :
      raw.category === 'observation' ? 'observed' : raw.category === 'forecast' ? 'forecast' : 'unknown';
    return {item:{id:raw.id,source:q.source,type:raw.kind === 'earthquake' ? 'EQ' : raw.kind === 'tsunami' ? 'TS' : 'CN',
      fresh,checked:Date.parse(country?.checkedAt || data.checkedAt),state,at:Date.parse(raw.issued || raw.effective),
      lat:raw.lat,lon:raw.lon,started:start,expires,area:raw.area,level:raw.level || raw.severity,title:raw.headline || raw.event,
      original:R.agencyLink(raw.url,q.source),raw}};
  }
  async function resolve(q,signal,session) {
    if (!Object.hasOwn(R.providers,q.source) || typeof q.id !== 'string' || !q.id.trim() || q.id.length > 512 ||
        /[\u0000-\u001f]/.test(q.id) || (q.source === 'gdacs' && !/^[A-Z]{2,4}$/.test(q.type))) return {};
    let result = {};
    if (q.source === 'usgs' || q.source === 'gdacs') {
      const load = q.source === 'gdacs' ? root.NDGlobalFeeds.gdacs : root.NDGlobalFeeds.quakes;
      // Reuse the chosen report immediately, including a previous check if stale.
      result = fromGlobal(q,load.latest());
      if (!result.item) {
        try { result = fromGlobal(q,(await load({publishedOnly:q.source === 'gdacs'})).data); }
        catch (_) { /* Try the provider-qualified archive next. */ }
      }
    } else if (q.source === 'nws') {
      result = fromNws(q,root.NDLiveBulletins.latest());
      if (!result.item) {
        try { result = fromNws(q,await root.NDLiveBulletins.loadCurrentBulletins(signal)); }
        catch (_) { /* The current CAP feed need not contain past alerts. */ }
      }
    } else if (q.source === 'jma' || q.source === 'meteoalarm') {
      // Re-evaluate the loaded regional publication locally as it ages.
      const region = q.source === 'jma' ? 'japan' : 'europe';
      session.regional ??= root.NDRegionalFeeds.preview
        ? root.NDRegionalFeeds.loadSnapshot(region) : local(region + '-alerts',signal);
      const data = await session.regional;
      if (!data) session.regional = null;
      result = fromRegional(q,data);
    }
    if (!result.item && !signal.aborted) result.item = await archive(q,signal);
    return result;
  }
  function stateText(item,l) {
    if (item.archived) return R.t('past',l);
    if (item.state === 'cancelled') return rev.text('cancelled', l);
    if (item.state === 'expired') return intel.t('expired', l);
    if (item.state === 'upcoming') return root.NDRegionalFeeds.t('upcoming',l);
    if (item.state === 'forecast') return root.NDRegionalFeeds.t('forecast',l);
    if (item.source === 'usgs') return R.t('observed',l);
    if (item.source === 'gdacs') return R.t(item.fresh ? 'listed' : 'previous',l);
    return R.t(item.state,l);
  }
  function scheduleChanges(item,result,l) {
    const notes = [];
    function add(label, at) {
      if (R.validTime(at) && !notes.some(r => r.at === at && r.label === label)) notes.push({at, label});
    }
    if (item.source === 'usgs') {
      add(R.t('occurred',l), item.at);
      if (item.updated > item.at) add(R.t('updated',l),item.updated);
    } else if (item.source === 'gdacs') {
      add(R.t('start',l),item.started);
      for (const row of (result.records || [item])) {
        if (row.raw.datemodified) add(R.t('updated',l) + (row.episode != null ? ' · ' + R.t('episode',l) + ' ' + row.episode : ''),row.at);
      }
    } else {
      for (const old of result.previous || []) add(old.event + ' · ' + intel.t('issued',l),old.sent);
      add(item.raw.cancelled ? rev.text('cancelled',l) : intel.t('issued',l), item.at);
      if (!item.raw.cancelled) {
        add(item.state === 'observed' ? R.t('occurred',l) : rev.text('starts',l), item.started);
        if (!item.next || item.expires < item.next.effective) add(rev.text('expires',l),item.expires);
        if (item.next) add(rev.text(item.next.cancelled ? 'cancelled' : 'revised',l),item.next.effective);
      }
    }
    notes.sort((a,b) => a.at - b.at);
    if (!notes.length) return '';
    return '<section class="report-timeline"><h2>' + esc(R.t('timeline',l)) + '</h2><ol>' +
      notes.map(n => '<li><span>' + esc(n.label) + '</span>' + B.stamp(n.at,l) + '</li>').join('') + '</ol></section>';
  }

  // Only the NWS-supplied boundary is drawn. Never substitute the state outline.
  function geometry(geometry, l) {
    const polygons = geometry?.type === 'MultiPolygon' ? geometry.coordinates :
      geometry?.type === 'Polygon' ? [geometry.coordinates] : null;
    if (!Array.isArray(polygons) || !polygons.length || polygons.some(p => !Array.isArray(p))) return '';
    const rings = polygons.flat();
    if (!rings.length || rings.some(r => !Array.isArray(r) || r.length < 4)) return '';
    const points = rings.flat();
    if (points.length > 50000 || points.some(p => !Array.isArray(p) || !R.hasPoint({lat:p[1],lon:p[0]}))) return '';
    // Keep boundaries crossing 180 degrees contiguous.
    const anchor = points[0][0], lon = x => (x - anchor + 540) % 360 - 180;
    const lat = points.reduce((sum,p) => sum + p[1],0) / points.length;
    const cos = Math.cos(lat * Math.PI/180);
    const xs = points.map(p => lon(p[0]) * cos), ys = points.map(p => -p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    if (left === right || top === bottom) return '';
    const scale = Math.min(300/(right-left),160/(bottom-top));
    const xy = p => [((lon(p[0])*cos-(left+right)/2)*scale+170).toFixed(2),((-p[1]-(top+bottom)/2)*scale+100).toFixed(2)].join(',');
    return '<figure class="report-shape"><svg viewBox="0 0 340 200" aria-hidden="true">' +
      polygons.map(poly => '<path fill-rule="evenodd" d="' + poly.map(ring => 'M' + ring.map(xy).join('L') + 'Z').join('') + '"/>').join('') +
      '</svg><figcaption>' + esc(R.t('shape',l)) + '</figcaption></figure>';
  }
  function facts(item,l) {
    const rows = [];
    function add(key,value) { if (value != null && value !== '') rows.push([key,value]); }
    if (item.area) add(rev.text('area',l),item.area);
    if (item.source === 'usgs') {
      add(web('magnitude'),'M' + item.mag + (item.raw.magnitude_type ? ' ' + item.raw.magnitude_type : ''));
      if (Number.isFinite(item.depth)) add(R.t('depth',l),item.depth + ' km');
    } else if (item.source === 'gdacs') {
      if (['green','orange','red'].includes(item.level)) {
        add(intel.t('severity',l),'GDACS · ' + web('gdacs' + item.level[0].toUpperCase() + item.level.slice(1)));
      }
      if (item.raw.country !== item.title) add(web('countryLabel'),item.raw.country);
      add(R.t('episode',l),item.episode);
    } else if (item.source === 'nws' || item.source === 'meteoalarm') {
      add(intel.t('severity',l),root.NDLiveBulletins.severityLabel(item.level,l));
    }
    if (item.source === 'jma' && item.state === 'valid' && item.level) {
      add(intel.t('severity',l),root.NDRegionalFeeds.t(item.raw.kind === 'weather' ? 'weather'+(item.raw.grade === 4 ? 'urgent' : item.level) : item.level,l));
    }
    if (R.hasPoint(item)) add(R.t('coords',l),B.coordinates(item));
    add(R.t('issuer',l),item.raw.issuer || item.raw.office || item.raw.source || item.archiveSource || item.source.toUpperCase());
    add('ID',item.id);
    return '<dl class="report-facts">' + rows.map(([key,v]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>';
  }
  function detail(item, result, l) {
    const source = item.archiveSource || item.source.toUpperCase();
    const raw = item.raw;
    const active = item.state === 'valid' && item.fresh;
    const quake = item.source === 'usgs';
    const global = quake || item.source === 'gdacs';
    const kind = quake || raw.category === 'observation' ? 'observation' : item.source === 'gdacs' ? 'event' :
      raw.category === 'forecast' ? 'agencyForecast' : item.source === 'jma' && raw.category === 'unknown' ? 'event' : 'official';
    const title = (global ? B.typeLabel(item) + ' · ' : '') + (item.title || source);
    const impact = raw.severitydata?.severitytext;
    // GDACS returns “Magnitude 0” for some non-seismic events without impact data.
    const text = item.source === 'gdacs' ? [impact,raw.description].find(s => typeof s === 'string' &&
      s.trim() && !/^magnitude\b/i.test(s.trim()) && !/^event in rss format$/i.test(s.trim())) : raw.description;
    const note = item.archived ? 'concise' : !item.fresh ? 'stale' : '';
    const link = item.original || R.providers[item.source];
    const guidanceTopic = Object.hasOwn(guidance,item.type) ? guidance[item.type] : '';
    const details = item.source === 'nws' ? rev.html(raw.changes,l) :
      item.source === 'gdacs' ? rev.html(rev.gdacsChanges(raw,new Map(),root.GdacsStatus.time),l) : '';
    const shape = R.hasPoint(item) ? '<figure class="report-locator">' + B.locator(item) +
      '<figcaption>' + esc(R.t('boundary',l)) + '</figcaption></figure>' : geometry(raw.geometry,l);
    C.setTitle(title);
    const label = (global ? web('globalTab') : item.source === 'nws' ? web('bulletinsNav') : source);
    const listing = global ? '#/global' : item.source === 'nws' ? '#/bulletins' :
      '#/regional?region=' + (item.source === 'jma' ? 'japan' : 'europe');
    const urgent = active && ['severe','extreme','major','warning'].includes(item.level) ||
      item.source === 'gdacs' && item.fresh && ['orange','red'].includes(item.level);
    const topic = guidanceTopic ? '#/guide?topic=' + guidanceTopic : '#/guide';
    return '<div class="report-nav"><a href="' + listing + '">← ' + esc(label) + '</a>' +
      '<button type="button" data-copy-report>' + esc(R.t('link',l)) + '</button></div>' +
      '<div class="report-copy" role="status"></div>' +
      '<header class="report-head"' + (urgent ? ' data-urgent="true"' : '') + '>' +
        '<div class="report-source">' + root.NDAlertVisuals.kindBadge(kind,l) + esc(source) + '<span>' + esc(stateText(item,l)) + '</span></div>' +
        '<h1 class="report-name">' + root.NDHazardMarkers.symbol(item.type) + '<span>' + esc(title) + '</span></h1>' +
        '<div class="report-stamps"><span>' + esc(quake ? R.t('occurred',l) : item.source === 'gdacs' ?
          R.t(raw.datemodified ? 'updated' : 'start',l) : intel.t('issued',l)) + ' · ' + B.stamp(item.at,l) + '</span>' +
          (R.validTime(item.checked) ? '<span>' + esc(R.t('checked',l)) + ' · ' + B.stamp(item.checked,l) + '</span>' : '') + '</div>' +
        (note ? '<p class="report-caution">' + esc(R.t(note,l)) + '</p>' : '') +
        (item.episodeMissing ? '<p class="report-caution">' + esc(R.t('episodeMissing',l)) + '</p>' : '') +
        (item.next ? '<a class="report-next" href="' + esc(R.href({source:'nws', id:item.next.id, at:item.next.sent})) + '">' +
          esc(R.t('next',l)) + ' →</a>' : '') +
      '</header>' +
      '<div class="report-grid"><div class="report-main">' +
        (active ? intel.capBadgesHtml(raw,l) : '') +
        (active && raw.instruction ? '<section class="report-instructions"><h2>' + esc(rev.text('instructions',l)) + '</h2><p>' +
          esc(raw.instruction) + '</p></section>' : '') +
        (quake ? intel.quakeImpactHtml({mmi:raw.intensity_mmi, felt:raw.felt, tsunami:item.fresh && raw.tsunami},l) : '') +
        facts(item,l) + details +
        '<div class="report-links"><a class="btn btn-green" target="_blank" rel="noopener noreferrer" href="' + esc(link) + '">' +
          esc(R.t(item.original && item.source !== 'jma' ? 'original' : 'provider',l)) + '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 13 13 3H5M13 3v8"/></svg></a>' +
          '<a class="btn btn-outline" href="' + topic + '">' + esc(intel.t('openGuide',l)) + '</a>' +
          '<a class="btn btn-outline" href="#/rescue">' + esc(web('rescueNav')) + '</a></div>' +
        (text && text !== item.title ? '<div class="report-narrative"><p>' + esc(text) + '</p></div>' : '') +
      '</div><aside>' + shape + scheduleChanges(item,result,l) + '</aside></div>' +
      (result.related?.length ? '<section class="report-related"><h2>' + esc(R.t(item.source === 'nws' ? 'other' : 'nearby',l)) +
        '</h2>' + result.related.map(e => B.itemHtml(e.row,l,e.km)).join('') + '</section>' : '');
  }
  function unavailable(q,l) {
    const url = Object.hasOwn(R.providers,q.source) && R.providers[q.source];
    return '<h1>' + esc(R.t('unavailable',l)) + '</h1><div class="report-links">' +
      (url ? '<a class="btn btn-green" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' +
        esc(R.t('provider',l)) + '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 13 13 3H5M13 3v8"/></svg></a>' : '') + '<a class="btn btn-outline" href="#/home">' + esc(web('backHome')) + '</a></div>';
  }
  function mount(view,q,l) {
    unmount();
    C.setTitle(R.t('open',l));
    const panel = document.createElement('article');
    panel.className = 'report-page container';
    panel.innerHTML = '<p role="status">' + esc(R.t('loading',l)) + '</p>';
    view.replaceChildren(panel);
    const controller = new AbortController();
    const {signal} = controller;
    const session = {};
    let statusTimer, revision, sequence = 0;
    async function show() {
      clearTimeout(statusTimer);
      const run = ++sequence;
      const result = await resolve(q,signal,session).catch(() => ({}));
      if (run !== sequence || signal.aborted || !panel.isConnected) return;
      const item = result.item;
      if (!item) {
        revision = null;
        panel.innerHTML = unavailable(q,l);
        C.setTitle(web('dataUnavailable'));
        return;
      }
      const signature = JSON.stringify([item.source,item.id,item.state,item.checked,item.episode,item.fresh,item.updated]);
      if (revision !== signature) {
        const focusIndex = Array.from(panel.querySelectorAll('a,button')).indexOf(document.activeElement);
        revision = signature;
        panel.innerHTML = detail(item,result,l);
        B.drawLocator(panel.querySelector('canvas'),item);
        panel.querySelectorAll('a,button')[focusIndex]?.focus({preventScroll:true});
        panel.querySelector('[data-copy-report]').onclick = async function () {
          const box = panel.querySelector('.report-copy');
          const url = new URL(R.href(item),location.href);
          url.search = '';
          try {
            await navigator.clipboard.writeText(url.href);
            box.textContent = R.t('copied',l);
          } catch (_) {
            const field = document.createElement('input');
            field.setAttribute('aria-label', R.t('link',l));
            field.readOnly = true;
            field.value = url.href;
            box.replaceChildren(field);
            field.select();
          }
        };
      }
      // Re-evaluate validity while the page is open, even without another poll.
      // Existing feed caches avoid another request for the same selection.
      if (!document.hidden && !item.archived) {
        const now = Date.now();
        const deadline = Math.min(now+60000,...[item.started,item.expires,
          item.source === 'nws' && root.NDLiveBulletins.status()?.nextChange].filter(t => t > now));
        statusTimer = setTimeout(show,deadline-now+5);
      }
    }
    function visible() { if (!document.hidden) show(); }
    document.addEventListener('visibilitychange',visible);
    root.addEventListener('offline',show);
    root.addEventListener('online',show);
    dispose = () => {
      controller.abort();
      clearTimeout(statusTimer);
      document.removeEventListener('visibilitychange',visible);
      root.removeEventListener('offline',show);
      root.removeEventListener('online',show);
    };
    show();
  }
  root.NDReportView = {mount,unmount};
})(window);
