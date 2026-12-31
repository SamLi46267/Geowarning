/* Additive official regional feeds viewer (Europe MeteoAlarm & Japan JMA) in 6 languages.
 * Never displays "No alerts" when checkedAt is missing or overdue. */
(function (root) {
  'use strict';

  const visuals = root.NDAlertVisuals || (typeof require === 'function' && require('./alert-visuals.js'));
  const jma = root.NDJma || (typeof require === 'function' && require('./jma.js'));
  const LANGS = ['zh', 'en', 'es', 'fr', 'it', 'ja'];
  const MAX_FRESH_MS = 2 * 3600000;
  const portals = { europe: 'https://meteoalarm.org/', japan: 'https://www.jma.go.jp/' };
  const COPY = {
    refresh: ['刷新', 'Refresh', 'Actualizar', 'Actualiser', 'Aggiorna', '更新'],
    fallback: ['暂时无法更新，显示已保存的数据。', 'Update unavailable. Showing the last saved data.', 'No se pudo actualizar. Últimos datos guardados.', 'Actualisation indisponible. Dernières données enregistrées.', 'Aggiornamento non disponibile. Ultimi dati salvati.', '更新できません。保存済みのデータを表示しています。'],
    directory: ['更多官方预警网站', 'More official warning sites', 'Más sitios oficiales de alertas', 'Autres sites d’alerte officiels', 'Altri siti ufficiali di allerta', 'その他の公式警報サイト'],
    external: ['外部链接，本站不监测这些来源。', 'These links open other agencies’ sites. GeoWarning does not monitor these feeds.', 'Enlaces externos. GeoWarning no supervisa estas fuentes.', 'Liens externes. GeoWarning ne surveille pas ces sources.', 'Link esterni. GeoWarning non monitora queste fonti.', '外部サイトが開きます。GeoWarning はこれらの情報源を監視していません。'],
    worldwide: ['全球', 'Worldwide', 'Mundial', 'Monde', 'Mondo', '全世界'],
    rain: ['强降雨', 'Heavy rain', 'Lluvias fuertes', 'Fortes pluies', 'Piogge intense', '大雨'],
    guidance: ['请前往官方平台查看最新信息。', 'Check the official portal for the latest information.', 'Consulta el portal oficial para ver la información más reciente.', 'Consultez le portail officiel pour les dernières informations.', 'Consulta il portale ufficiale per gli ultimi aggiornamenti.', '最新情報は公式サイトでご確認ください。'],
    title: ['区域官方预警', 'Regional warnings', 'Avisos regionales', 'Alertes régionales', 'Avvisi regionali', '地域の警報'],
    europe: ['欧洲 MeteoAlarm', 'Europe · MeteoAlarm', 'Europa · MeteoAlarm', 'Europe · MeteoAlarm', 'Europa · MeteoAlarm', 'ヨーロッパ · MeteoAlarm'],
    japan: ['日本气象厅 JMA', 'Japan · JMA', 'Japón · JMA', 'Japon · JMA', 'Giappone · JMA', '日本 · 気象庁（JMA）'],
    europeSub: ['30+ 欧洲国家官方气象预警', 'Official warnings across 30+ European agencies', 'Avisos oficiales de más de 30 países europeos', 'Alertes officielles de plus de 30 pays européens', 'Allerte ufficiali di oltre 30 paesi europei', 'ヨーロッパ30か国以上の公式気象警報'],
    japanSub: ['天气、海啸和地震信息','Weather, tsunamis and earthquakes','Tiempo, tsunamis y sismos','Météo, tsunamis et séismes','Meteo, tsunami e terremoti','気象・津波・地震情報'],
    weather:['天气预警与注意报','Weather warnings and advisories','Avisos meteorológicos','Vigilance météo','Avvisi meteo','気象警報・注意報'],
    tsunami:['海啸警报和注意报','Tsunami warnings and advisories','Avisos de tsunami','Alertes tsunami','Avvisi di tsunami','津波警報・注意報'],
    weatherwarning:['警报','Warning','Alerta','Alerte','Allerta','警報'],
    weatherurgent:['危险警报','Urgent warning','Alerta urgente','Alerte urgente','Allerta urgente','危険警報'],
    wind:['大风','Wind','Viento','Vent','Vento','風'],
    fog:['雾','Fog','Niebla','Brouillard','Nebbia','霧'],
    ice:['低温与结冰','Cold and ice','Frío y hielo','Froid et verglas','Freddo e ghiaccio','低温・凍結'],
    snow:['降雪','Snow','Nieve','Neige','Neve','雪'],
    storms:['风暴','Storms','Tormentas','Tempêtes','Tempeste','暴風雨'],
    flood:['洪水','Flooding','Inundaciones','Inondations','Inondazioni','洪水'],
    waves:['沿海和海浪','Coast and waves','Costas y oleaje','Côtes et vagues','Coste e onde','沿岸・波浪'],
    weathermajor:['特别警报','Emergency warning','Alerta de emergencia','Alerte d’urgence','Allerta di emergenza','特別警報'],
    weatheradvisory:['注意报','Advisory','Aviso','Avis','Avviso','注意報'],
    countries:['所有国家','All countries','Todos los países','Tous les pays','Tutti i paesi','すべての国'],
    prefectures:['所有都道府县','All prefectures','Todas las prefecturas','Toutes les préfectures','Tutte le prefetture','すべての都道府県'],
    search:['搜索地点','Search places','Buscar lugares','Rechercher un lieu','Cerca località','地域を検索'],
    types:['所有灾种','All hazards','Todos los riesgos','Tous les risques','Tutti i rischi','全災害種別'],
    levels:['所有级别','All levels','Todos los niveles','Tous les niveaux','Tutti i livelli','全レベル'],
    reset:['重置','Reset','Restablecer','Réinitialiser','Reimposta','リセット'],
    matches:['符合条件的预警','Matching alerts','Alertas coincidentes','Alertes correspondantes','Allerte corrispondenti','該当する警報等'],
    nothing:['无匹配记录','No matching records','Sin coincidencias','Aucun résultat','Nessun risultato','一致する情報なし'],
    more:['显示更多','Show more','Mostrar más','Afficher plus','Mostra altro','さらに表示'],
    upcoming:['即将生效','Upcoming','Próximas','À venir','In arrivo','発効予定'],
    retained:['上次记录 · 未确认','Last known · unconfirmed','Últimos datos sin confirmar','Derniers relevés non confirmés','Ultimi dati non confermati','前回の情報・未確認'],
    coverage:['数据覆盖','Source coverage','Cobertura','Couverture','Copertura','配信状況'],
    nationwide:['全日本 · 不受天气筛选影响','Japan-wide · independent of weather filters','Todo Japón · sin filtros meteorológicos','Japon entier · hors filtres météo','Tutto il Giappone · senza filtri meteo','全国・気象の絞り込み対象外'],
    units:['按地区和灾种计数，同一事件可能涉及多个地区。','Counts are local notices. One event may affect multiple areas.','Se cuentan avisos locales. Un evento puede afectar a varias zonas.','Les avis sont locaux. Un événement peut toucher plusieurs zones.','Si contano gli avvisi locali. Un evento può coinvolgere più zone.','地域ごとの発表件数です。同じ現象が複数の地域に及ぶ場合があります。'],
    tools:['详情和工具','Details and tools','Detalles y herramientas','Détails et outils','Dettagli e strumenti','詳細とツール'],
    partial: ['数据不完整', 'Partial coverage', 'Cobertura parcial', 'Couverture partielle', 'Copertura parziale', '一部のデータのみ'],
    confirmed: ['已确认生效的警报和注意报', 'Confirmed active warnings and advisories', 'Alertas y avisos vigentes confirmados', 'Alertes et avis en vigueur confirmés', 'Allerte e avvisi attivi confermati', '発表中と確認できた警報・注意報'],
    observation: ['地震观测报告', 'Earthquake reports', 'Informes sísmicos', 'Bulletins sismiques', 'Rapporti sismici', '地震観測情報'],
    forecast: ['海啸预报', 'Tsunami forecasts', 'Pronósticos de tsunami', 'Prévisions de tsunami', 'Previsioni di tsunami', '津波予報'],
    unknown: ['状态未确认', 'Status unconfirmed', 'Estado sin confirmar', 'Statut à confirmer', 'Stato da confermare', '状況未確認'],
    cancelled: ['已解除或撤销', 'Lifted or cancelled', 'Retirados o cancelados', 'Levés ou annulés', 'Revocati o annullati', '解除・取消'],
    expired: ['已失效', 'Expired', 'Caducados', 'Expirés', 'Scaduti', '有効期限切れ'],
    major: ['大海啸警报', 'Major tsunami warning', 'Alerta de gran tsunami', 'Alerte au tsunami majeur', 'Allerta per grande tsunami', '大津波警報'],
    warning: ['海啸警报', 'Tsunami warning', 'Alerta de tsunami', 'Alerte au tsunami', 'Allerta tsunami', '津波警報'],
    advisory: ['海啸注意报', 'Tsunami advisory', 'Aviso de tsunami', 'Avis de tsunami', 'Avviso di tsunami', '津波注意報'],
    issued: ['发布', 'Issued', 'Emisión', 'Émission', 'Emissione', '発表'],
    eventTime: ['发生时间', 'Event time', 'Hora del evento', 'Heure du séisme', 'Ora del sisma', '発生時刻'],
    effective: ['生效', 'Effective', 'En vigor', 'En vigueur', 'In vigore', '発効'],
    expires: ['到期', 'Expires', 'Vencimiento', 'Échéance', 'Scadenza', '有効期限'],
    awaiting: ['等待首次定时采集', 'Awaiting first scheduled check', 'Esperando la primera consulta', 'En attente du premier relevé', 'In attesa del primo controllo', '初回の定期取得待ち'],
    outdated: ['数据已延迟', 'Outdated', 'Desactualizado', 'Obsolète', 'Non aggiornato', '更新遅延'],
    current: ['已更新', 'Current', 'Actual', 'À jour', 'Aggiornato', '最新'],
    unavailable: ['暂不可用', 'Unavailable', 'No disponible', 'Indisponible', 'Non disponibile', '利用不可'],
    emptyFresh: ['上次核查时无有效预警', 'No active alerts at last check', 'Sin alertas activas en el último control', 'Aucune alerte active au dernier contrôle', 'Nessuna allerta attiva all’ultimo controllo', '最終確認時点では有効な警報なし'],
    openAll: ['查看区域详情', 'View regional feed', 'Ver fuente regional', 'Voir le flux régional', 'Apri feed regionale', '地域フィードを見る'],
    officialSite: ['官方入口', 'Official portal', 'Portal oficial', 'Portail officiel', 'Portale ufficiale', '公式ポータル'],
    lastCheck: ['最近核查', 'Last checked', 'Última consulta', 'Dernier contrôle', 'Ultimo controllo', '最終確認'],
    backHome: ['返回首页', 'Back to home', 'Volver al inicio', 'Retour à l’accueil', 'Torna alla home', 'ホームに戻る'],
    alertsCount: ['条记录', 'alerts', 'alertas', 'alertes', 'allerte', '件']
  };

  function t(key, lang = 'en') {
    const row = COPY[key];
    return row ? (row[Math.max(0, LANGS.indexOf(lang))] || row[1]) : key;
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function feedState(data, now = Date.now()) {
    if (!data || typeof data !== 'object') return 'unavailable';
    if (!data.checkedAt) return 'awaiting';
    if (!Array.isArray(data.alerts) || data.alerts.some(a => !a || typeof a !== 'object')) return 'unavailable';
    const ms = Date.parse(data.checkedAt);
    if (!Number.isFinite(ms) || ms > now + 300000) return 'unavailable';
    return now - ms <= MAX_FRESH_MS ? 'current' : 'outdated';
  }
  // The separate Pages preview is a frozen build. Only there, read the two
  // published collector outputs as well. Never contact providers from here.
  const preview = root.location?.origin === 'https://samli46267.github.io' &&
    root.location.pathname.startsWith('/Geowarning-preview/');
  const published = 'https://raw.githubusercontent.com/SamLi46267/Geowarning/main/';
  const snapshots = new Map();

  async function loadJson(path) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(path, { cache:'no-cache', credentials:'omit',
        referrerPolicy:'no-referrer', signal:controller.signal });
      return response.status === 200 ? await response.json() : null;
    } catch (_) { return null; }
    finally { clearTimeout(timeout); }
  }

  function validPublication(key, data) {
    if (data?.version !== 2 || !['current','outdated'].includes(feedState(data))) return false;
    // Reject truncated inventories. A failed country stays in the inventory
    // with ok:false, so a genuine partial update can supersede an older one.
    const eu = key === 'europe';
    const areas = eu ? data.countries : data.prefectures;
    if (!Array.isArray(areas) || areas.length < (eu ? 39 : 47) ||
        areas.some(a => !a?.name || !(eu ? /^[A-Z]{2}$/ : /^\d{2}$/).test(a.code) ||
          eu && typeof a.ok !== 'boolean') ||
        new Set(areas.map(a => a.code)).size !== areas.length) return false;
    if (eu) {
      const names = new Set(areas.map(a => a.name));
      if (data.alerts.some(a => !names.has(a.country) ||
          !(Date.parse(a.effective) < Date.parse(a.expires)))) return false;
    }
    return regionalView(key,data).state !== 'unavailable';
  }

  async function loadSnapshot(key, force = false) {
    if (!Object.hasOwn(portals,key)) return null;
    const path = 'public-data/' + key + '-alerts.json';
    if (!snapshots.has(key)) snapshots.set(key, {next:0, data:null});
    const entry = snapshots.get(key);
    if (entry.pending) return entry.pending;
    if (!force && Date.now() < entry.next) return entry.data;
    entry.pending = Promise.all([entry.data || (preview ? loadJson(path) : null), loadJson(preview ? published + path : path)])
      .then(([saved, remote]) => {
        const usable = validPublication(key,remote);
        const local = validPublication(key,saved) ? saved : null;
        entry.data = usable && (!local || Date.parse(remote.checkedAt) >= Date.parse(local.checkedAt))
          ? remote : local;
        entry.fallback = entry.data !== remote && !!entry.data;
        entry.next = Date.now() + (usable && feedState(entry.data) === 'current' ? 300000 : 60000);
        return entry.data;
      }).finally(() => { entry.pending = null; });
    return entry.pending;
  }
  function fmt(val, lang) {
    const ms = Date.parse(val || '');
    if (!Number.isFinite(ms)) return '—';
    try {
      return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(ms);
    } catch (_) { return new Date(ms).toISOString(); }
  }

  // Navigation only. No prefetch, feed status, or implied monitoring coverage.
  function directory(lang) {
    const portals = [
      ['', 'WMO', 'https://severeweather.wmo.int/'],
      ['AU', 'BoM', 'https://www.bom.gov.au/weather-and-climate/warnings-and-alerts'],
      ['CA', 'ECCC', 'https://weather.gc.ca/'],
      ['SG', 'MSS · ' + t('rain',lang), 'https://www.weather.gov.sg/warning-heavy-rain/']
    ];
    const names = typeof Intl.DisplayNames === 'function' && new Intl.DisplayNames([lang], {type:'region'});
    return '<details class="regional-directory"><summary>' + esc(t('directory',lang)) + '</summary><p>' +
      esc(t('external',lang)) + '</p><div>' + portals.map(([code,agency,url]) => {
        const label = code ? (names ? names.of(code) : code) : t('worldwide',lang);
        return '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' +
          esc(label + ' · ' + agency) + '</a>';
      }).join('') + '</div></details>';
  }
  function reportLink(source, id, lang) {
    const href = root.NDReports?.href({source,id});
    return href ? '<a class="regional-detail" href="' + esc(href) + '">' + esc(root.NDReports.t('open',lang)) + ' →</a>' : '';
  }

  function homeRowHtml(lang = 'en') {
    return '<section class="regional-monitor-row" data-regional-home aria-label="' + esc(t('title', lang)) + '">' +
      '<a class="regional-feed-card" href="#/regional?region=europe" data-regional-card="europe">' +
        '<div class="regional-feed-card-top"><strong>' + visuals.icon('storm') + esc(t('europe', lang)) + '</strong><span class="hm-status">' + visuals.icon('awaiting') + '<span data-reg-status="europe">' + esc(t('awaiting', lang)) + '</span></span></div>' +
        '<div class="regional-feed-card-meta">' + esc(t('europeSub', lang)) + ' · <span data-reg-count="europe">—</span></div>' +
        '<div class="regional-feed-card-meta" data-eu-check hidden></div>' +
      '</a>' +
      '<a class="regional-feed-card" href="#/regional?region=japan" data-regional-card="japan">' +
        '<div class="regional-feed-card-top"><strong>' + visuals.icon('notice') + esc(t('japan', lang)) + '</strong><span class="hm-status">' + visuals.icon('awaiting') + '<span data-reg-status="japan">' + esc(t('awaiting', lang)) + '</span></span></div>' +
        '<div class="regional-feed-card-meta">' + esc(t('japanSub', lang)) + ' · <span data-reg-count="japan">—</span></div>' +
        '<div class="regional-feed-card-meta" data-jma-check hidden></div>' +
      '</a>' +
    '</section>' + directory(lang);
  }

  // Expiry, time away and offline mode must never turn an old empty snapshot
  // into a current all-clear. Reclassify locally, with no additional requests.
  function regionalView(key, data, now = Date.now()) {
    const state = feedState(data, now);
    const empty = {state:state === 'awaiting' ? state : 'unavailable', alerts:[], reports:[]};
    if (state !== 'current' && state !== 'outdated') return empty;
    if (key === 'japan') {
      if (!jma) return empty;
      const view = jma.view(data, now);
      if (root.navigator?.onLine !== false || view.state === 'unavailable') return view;
      return {state:'outdated', alerts:[], reports:[...view.reports,
        ...view.alerts.map(item => ({...item, category:'unknown'}))]};
    }
    if (data.source !== 'MeteoAlarm' || data.alerts.some(a => !a.id || !a.event && !a.headline)) return empty;
    if (data.version != null && ![1,2].includes(data.version)) return empty;
    const modern = data.version === 2;
    if (modern && (!Array.isArray(data.countries) || !data.countries.length ||
      data.countries.some(c => !c?.name))) return empty;
    const outdated = state === 'outdated' || root.navigator?.onLine === false;
    const countries = new Map((modern ? data.countries : []).map(c => [c.name, {
      ...c, fresh: !outdated && c.ok === true && Date.parse(c.checkedAt) <= now + 300000 &&
        Date.parse(c.checkedAt) >= now - MAX_FRESH_MS
    }]));
    if (modern && countries.size !== data.countries.length) return empty;
    let incomplete = data.partial === true || (data.version === 1 || !modern && data.alerts.length >= 250) ||
      [...countries.values()].some(c => !c.fresh);
    const alerts = [], reports = [];
    for (const row of data.alerts) {
      const end = Date.parse(row.expires), start = Date.parse(row.effective);
      if (end <= now) { incomplete = true; continue; }
      if (!Number.isFinite(end) || (modern && (!countries.has(row.country) || !Number.isFinite(start) || start >= end))) {
        incomplete = true;
        continue;
      }
      if (outdated || (modern && !countries.get(row.country).fresh)) reports.push({...row, category:'retained'});
      else if (start > now) reports.push({...row, category:'upcoming'});
      else alerts.push(row);
    }
    return {state:outdated ? 'outdated' : incomplete ? 'partial' : 'current', alerts, reports, countries};
  }

  function watchRegion(key, data, connected, update) {
    let timer, signature, refreshing;
    async function refresh(force = false) {
      if (!connected() || refreshing || document.body?.classList.contains('forecast-mode')) return;
      refreshing = true;
      try { data = await loadSnapshot(key,force); }
      finally { refreshing = false; }
      tick();
    }
    function tick(event) {
      clearTimeout(timer);
      if (!connected()) {
        document.removeEventListener('visibilitychange', tick);
        document.removeEventListener('ndw-view-resumed', tick);
        root.removeEventListener('offline', tick);
        root.removeEventListener('online', tick);
        return;
      }
      const now = Date.now();
      const entry = snapshots.get(key);
      if (document.body?.classList.contains('forecast-mode')) return;
      if (entry && !document.hidden && root.navigator?.onLine !== false) {
        if (entry.data !== data) data = entry.data;
        if (event?.type === 'online' || now >= entry.next) refresh(event?.type === 'online');
      }
      const view = regionalView(key,data,now);
      const next = JSON.stringify([data?.checkedAt, entry?.fallback, view.state, view.weatherFresh, view.countries && [...view.countries.values()].map(c => c.fresh), view.alerts.map(a => a.id), view.reports.map(a => [a.id, a.category])]);
      if (signature !== next) {
        update(view,data,entry?.fallback);
        signature = next;
      }
      const deadline = [...view.alerts, ...view.reports].reduce((ms, alert) => {
        const start = Date.parse(alert.effective);
        if (start > now) ms = Math.min(start,ms);
        const expiry = Date.parse(alert.expires);
        return expiry > now ? Math.min(ms, expiry) : ms;
      }, now + 60000);
      const stale = Date.parse(data?.checkedAt) + MAX_FRESH_MS + 1;
      const weatherDeadline = Date.parse(data?.weatherAsOf) + MAX_FRESH_MS + 1;
      timer = setTimeout(tick, Math.max(1,Math.min(deadline,stale > now ? stale : Infinity,weatherDeadline > now ? weatherDeadline : Infinity) - now));
    }
    document.addEventListener('visibilitychange', tick);
    document.addEventListener('ndw-view-resumed', tick);
    root.addEventListener('offline', tick);
    root.addEventListener('online', tick);
    tick();
    return () => refresh(true);
  }

  function jmaCard(a, active, lang, sourceState) {
    const intel = root.NDAlertIntel;
    const url = jma.links[a.kind] || portals.japan;
    const stamp = (label, value) => value ? '<span>' + esc(t(label, lang)) +
      ' <time datetime="' + esc(value) + '">' + esc(fmt(value, lang)) + '</time></span>' : '';
    const kind = active || ['cancelled','expired'].includes(a.category) ? 'official' : a.category === 'observation' ? 'observation' : a.category === 'forecast' ? 'agencyForecast' : 'event';
    return '<article class="regional-alert-card jma-card" data-category="' + esc(a.category) + '">' +
      visuals.kindBadge(kind,lang) +
      '<div class="regional-feed-card-top"><strong class="av-heading">' + visuals.hazard(a.kind === 'earthquake' ? 'EQ' : a.kind === 'tsunami' ? 'TS' : a.event) +
        esc(a.headline || a.event || a.area) + '</strong>' +
        (active ? '<span class="cap-chip" data-cap-tone="' + (a.level === 'advisory' ? 'warn' : 'urgent') + '">' + esc(t(a.level, lang)) + '</span>' :
          '<span class="reg-level">' + esc(t(a.category,lang)) + '</span>') +
      '</div>' +
      (a.area && !(a.headline || '').includes(a.area) ? '<span>' + esc(a.area) + '</span>' : '') +
      '<div class="regional-feed-card-meta">' + visuals.status(sourceState,lang,'JMA') +
        stamp('issued', a.issued) +
        (a.issued === a.effective ? '' : stamp(a.kind === 'earthquake' ? 'eventTime' : a.issued ? 'effective' : 'issued', a.effective)) +
        stamp('expires', a.expires) +
      '</div>' +
      (a.description ? '<p>' + esc(a.description) + '</p>' : '') +
      (active && intel ? intel.actionBarHtml({
        source:'JMA', title:a.headline || a.event, severity:t(a.level, lang), location:a.area,
        issued:a.issued || a.effective, expires:a.expires, instruction:a.description, url
      }, lang) + intel.localRescuePlaceholder('Japan', lang, '#/guide') : '') +
      reportLink('jma', a.id, lang) +
      '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">JMA · ' + esc(t('officialSite', lang)) + '</a>' +
    '</article>';
  }

  function countText(state, n) {
    return n || state === 'current' ? n : '—';
  }

  function hydrateHome(lang = 'en') {
    const host = typeof document !== 'undefined' && document.querySelector('[data-regional-home]');
    if (!host) return;
    for (const key of Object.keys(portals)) {
      loadSnapshot(key).then(data => {
        if (!host.isConnected) return;
        const card = host.querySelector('[data-regional-card="' + key + '"]');
        const checked = card.querySelector('[data-jma-check],[data-eu-check]');
        watchRegion(key, data, () => card.isConnected, ({state,alerts},snapshot) => {
          checked.hidden = ['unavailable','awaiting'].includes(state);
          if (!checked.hidden) checked.innerHTML = root.ND_ICONS.iClock + esc(t('lastCheck',lang) + ' · ' + fmt(snapshot.checkedAt,lang));
          card.dataset.state = state;
          card.querySelector('.hm-status').innerHTML = visuals.icon(visuals.stateKey(state)) +
            '<span data-reg-status="' + key + '">' + esc(t(state,lang)) + '</span>';
          const count = countText(state,alerts.length);
          card.querySelector('[data-reg-count]').textContent = count === '—' ? count : count + ' ' + t('alertsCount',lang);
        });
      });
    }
  }

  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function dashboard(key,data,list,meta,lang) {
    const jp = key === 'japan';
    const tr = k => esc(t(k,lang));
    const level = a => a.grade === 4 ? 'urgent' : a.level || a.severity;
    const severity = v => jp ? t('weather'+v,lang) : root.NDLiveBulletins.severityLabel(v,lang);
    const event = a => lang === 'ja' && a.eventJa || a.event;
    // Group common multilingual-feed variants for filtering only. Keep source text on cards.
    const hazards = {storms:/thunderstorm|^storm$/i, snow:/snow/i, wind:/wind|gust|gale/i,
      fog:/fog/i, ice:/frost|icy|ice|icing|low.temperature/i, rain:/rain/i, flood:/flood/i, waves:/coastal|wave/i};
    const hazard = a => jp ? event(a) : Object.keys(hazards).find(k=>hazards[k].test(a.event)) || a.event;
    const place = a => jp ? a.prefecture : a.country;
    const names = !jp && typeof Intl.DisplayNames === 'function' && new Intl.DisplayNames([lang],{type:'region'});
    const label = c => jp ? lang === 'ja' && c.ja || c.name :
      names && /^[A-Z]{2}$/.test(c.code) ? names.of(c.code) : c.name;
    const regionKey = jp ? 'prefectures' : 'countries';
    const rank = ['major','urgent','extreme','warning','severe','moderate','advisory','minor','unknown'];
    const option = (value,text) => '<option value="'+esc(value)+'">'+esc(text)+'</option>';
    const select = (name,options) => '<select aria-label="'+tr(name)+'" name="'+name+'">'+option('',t(name,lang))+options+'</select>';
    const locations = new Map();
    let view, rows, filters, updateMap, limit = 12;
    function card(a) {
      const loc = locations.get(place(a));
      const where = [loc ? label(loc) : place(a), lang === 'ja' && a.areaJa || a.area].filter(Boolean).join(' · ');
      const source = jp ? 'jma' : 'meteoalarm';
      const url = root.NDReports?.agencyLink(a.url,source) || portals[key];
      const status = severity(level(a));
      const intel = root.NDAlertIntel;
      const active = !a.category || a.category === 'active';
      // Feed coverage can differ by country or JMA product within one snapshot.
      const sourceState = view.state === 'outdated' ? 'outdated' : a.category === 'retained' ? 'unavailable' :
        (jp ? view.weatherFresh : loc?.fresh) ? 'current' : view.state;
      const important = active && sourceState === 'current' && ['extreme','severe','warning','urgent','major'].includes(level(a));
      const primary = a.category === 'upcoming' ? 'effective' : a.expires ? 'expires' : a.issued ? 'issued' : 'effective';
      const stamp = k => '<span>'+tr(k)+' · '+esc(fmt(a[k],lang))+'</span>';
      const times = ['issued','effective','expires'].filter(k => a[k] && (k !== 'effective' || a[k] !== a.issued)).map(stamp).join('');
      const validity = a.category === 'upcoming' ? tr('upcoming') : a.category === 'retained' ? tr('retained') :
        esc(root.NDReports.t(sourceState === 'current' ? 'valid' : 'unknown',lang));
      const issuer = a.issuer || (lang === 'ja' && a.office) || data.source;
      return '<article class="regional-alert-card reg-item" data-notice="'+esc(a.id)+'" data-category="'+esc(a.category || 'active')+'" data-level="'+esc(active && sourceState === 'current' ? level(a) : '')+'">'+
        '<div class="reg-card-label">'+visuals.kindBadge('official',lang)+'<span class="reg-level">'+esc(status)+'</span></div>'+
        '<div class="regional-feed-card-top"><strong class="av-heading">'+visuals.hazard(a.event)+
        '<span>'+esc(event(a) || a.headline)+'</span></strong></div>'+
        '<div class="reg-where">'+root.ND_ICONS.iPin+esc(where)+'</div>'+
        '<div class="reg-validity reg-time"><strong>'+validity+'</strong>'+(a[primary] ? '<span>'+root.ND_ICONS.iClock+stamp(primary)+'</span>' : '')+'</div>'+
        '<div class="reg-time"><span class="reg-issuer">'+esc(root.NDReports.t('issuer',lang))+' · '+esc(issuer)+'</span>'+
          visuals.status(sourceState,lang,data.source)+'</div>'+
        (important && a.description ? '<p class="av-instructions">'+esc(a.description)+'</p>' : '')+
        '<div class="reg-links">'+reportLink(source,a.id,lang)+'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+
          esc(issuer)+'</a></div>'+
        '<details class="av-details"><summary>'+visuals.text('details',lang)+'</summary><p>'+esc([where,a.office].filter(Boolean).join(' · '))+'</p>'+
        '<div class="reg-time">'+times+'</div>'+
        (!important && a.description ? '<p>'+esc(a.description)+'</p>' : '')+
        (intel && active ? (jp ? '' : intel.capBadgesHtml(a,lang)) + intel.actionBarHtml({
          source:data.source,title:a.headline || event(a),severity:status,location:where,
          issued:a.issued || a.effective,expires:a.expires,instruction:a.description,url
        },lang)+intel.localRescuePlaceholder(jp ? 'Japan' : a.country,lang,'#/guide') : '')+'</details></article>';
    }
    function draw() {
      const f = filters.elements;
      const query = fold(f.search.value);
      const chosen = f[regionKey].value;
      const matchesFilters = a => {
        const c = locations.get(place(a));
        return (!f.types.value || hazard(a) === f.types.value) &&
          (!f.levels.value || level(a) === f.levels.value) &&
          (!query || [place(a),c && label(c),c?.ja,a.area,a.areaJa].some(v => fold(v).includes(query)));
      };
      const matches = a => (!chosen || chosen === place(a)) && matchesFilters(a);
      const matching = rows.filter(matchesFilters);
      const results = chosen ? matching.filter(a=>place(a)===chosen) : matching;
      const state = view.state;
      const missing = jp ? !view.weatherFresh : chosen && !locations.get(chosen)?.fresh;
      const status = missing && state !== 'outdated' ? 'unavailable' :
        (jp && view.weatherFresh || chosen && locations.get(chosen)?.fresh) && state === 'partial' ? 'current' : state;
      const empty = status === 'current' ? (query || chosen || f.types.value || f.levels.value ? 'nothing' : 'emptyFresh') : status;
      const output = list.querySelector('[data-results]');
      const filtered = countText(status,results.length);
      // Selecting a place narrows the cards only. Keep other locations available.
      const areas = new Map([...locations].map(([name,c])=>[name,{
        name,code:c.code,label:label(c),count:0,fresh:jp ? !!view.weatherFresh : c.fresh
      }]));
      for (const a of matching) {
        const item = areas.get(place(a));
        if (!item) continue;
        item.count++;
        const key = rank.includes(level(a)) ? level(a) : 'unknown';
        if (!item.level || rank.indexOf(key)<rank.indexOf(item.level)) item.level=key;
      }
      updateMap?.([...areas.values()],chosen,filtered);
      const area=locations.get(chosen);
      const panel=filters.parentElement.querySelector('[data-reg-forecast]');
      if(panel && panel.dataset.area!==chosen) {
        panel.dataset.area=chosen;
        root.NDPredictions.compact(panel,lang,area?(jp?'jp:':'iso:')+area.code:'',undefined,area?label(area):'');
      }
      const checked = jp ? data.weatherAsOf : area ? area.checkedAt : data.checkedAt;
      const caption = area ? label(area) : t(regionKey,lang);
      const clear = area ? '<button type="button" data-clear-area aria-label="'+tr(regionKey)+'">× '+tr(regionKey)+'</button>' : '';
      const rail = output.closest('.reg-rail');
      const selection = [chosen,query,f.types.value,f.levels.value].join('|');
      const same = rail.dataset.selection === selection;
      const scroll = same ? rail.scrollTop : 0;
      rail.dataset.selection = selection;
      output.innerHTML = '<header class="reg-context"><div><span>'+root.ND_ICONS.iPin+esc(caption)+'</span>'+clear+'</div>'+
        '<h2 aria-live="polite">'+tr('matches')+' <strong>'+filtered+'</strong></h2>'+
        '<small>'+visuals.status(status,lang,data.source)+(checked ? ' · '+tr('lastCheck')+' · '+esc(fmt(checked,lang)) : '')+'</small></header>'+
        (results.length ? '<div class="reg-grid">'+results.slice(0,limit).map(card).join('')+'</div>' :
          '<p class="state-box">'+tr(empty)+'</p>')+
        (results.length > limit ? '<button class="urgent-filter-chip" data-more>'+tr('more')+' · '+limit+' / '+results.length+'</button>' : '');
      output.querySelector('[data-clear-area]')?.addEventListener('click', () => {
        filters.elements[regionKey].value = '';
        filters.oninput();
        output.querySelector('h2').tabIndex = -1;
        output.querySelector('h2').focus({preventScroll:true});
      });
      output.querySelector('[data-more]')?.addEventListener('click', () => {
        const first = limit;
        limit += 12;
        draw();
        output.querySelectorAll('article')[first]?.querySelector('a')?.focus({preventScroll:true});
      });
      if (!jp) {
        for (const group of ['upcoming','retained']) {
          const items = view.reports.filter(a => a.category === group && matches(a));
          if (!items.length) continue;
          const details = document.createElement('details');
          details.innerHTML = '<summary>'+tr(group)+' · '+items.length+'</summary><div class="reg-grid"></div>';
          details.ontoggle = () => {
            if (details.open && !details.querySelector('article')) details.lastChild.innerHTML = items.map(card).join('');
          };
          output.append(details);
        }
      }
      rail.scrollTop = scroll;
    }
    return (next,snapshot,fallback) => {
      data = snapshot;
      view = next;
      const {state,alerts,reports} = view;
      const valid = !['unavailable','awaiting'].includes(state);
      meta.innerHTML = '<strong>'+visuals.icon(visuals.stateKey(state))+tr(state)+'</strong> · '+tr('lastCheck')+' · '+(valid ? esc(fmt(data.checkedAt,lang)) : '—');
      if (valid && fallback) meta.append(' · ' + t('fallback',lang));
      if (!valid) { list.replaceChildren(); return; }
      const expanded = [...list.querySelectorAll('[data-jma-group][open]')].map(el=>el.dataset.jmaGroup);
      const rail = list.querySelector('.reg-rail');
      const scroll = rail?.scrollTop;
      const expandedAlerts = [...list.querySelectorAll('.reg-item:has(details[open])')].map(n=>n.dataset.notice);
      const prev = filters && Object.fromEntries(new FormData(filters));
      const viewport = updateMap?.viewport?.();
      const coverageOpen = !!list.querySelector('.reg-coverage[open]');
      const focused = filters?.contains(document.activeElement) && document.activeElement;
      const places = (jp ? [...(data.prefectures || [])] : [...view.countries.values()])
        .sort((a,b) => label(a).localeCompare(label(b),lang));
      locations.clear();
      for (const c of places) locations.set(c.name,c);
      rows = alerts.filter(a => !jp || a.kind === 'weather').sort((a,b) =>
        rank.indexOf(level(a)) - rank.indexOf(level(b)) || Date.parse(b.issued) - Date.parse(a.issued));
      const all = jp ? rows : [...rows,...reports];
      const types = [...new Set(all.map(hazard).filter(Boolean))].sort((a,b)=>a.localeCompare(b,lang));
      const layers = jp ? [['weather','weather'],['tsunami','tsunami'],['quake','observation']] : [];
      const sources = jp ? layers.map(([id,k]) => [t(k,lang),id === 'weather' ? view.weatherFresh : data.coverage?.[id],
        id === 'weather' ? data.weatherAsOf : data.checkedAt]) :
        places.map(c => [label(c),c.fresh,c.checkedAt]);
      const coverage = '<details class="reg-coverage"><summary>'+tr('coverage')+' · '+
        sources.filter(s=>s[1] && state !== 'outdated').length+' / '+sources.length+'</summary>'+
        sources.map(([name,ok,date]) => '<div><b>'+esc(name)+'</b><span>'+
          tr(state === 'outdated' ? state : ok ? 'current' : 'unavailable')+' · '+esc(fmt(date,lang))+'</span></div>').join('')+'</details>';
      const jmaState = a => state === 'outdated' ? state :
        data.coverage?.[a.kind === 'earthquake' ? 'quake' : a.kind] === true ? 'current' : 'unavailable';
      const tsunami = alerts.filter(a => a.kind === 'tsunami');
      const national = jp ? '<div class="reg-national jma-active"><small>'+tr('nationwide')+'</small>'+
        '<h2>'+tr('tsunami')+' · '+countText(state,tsunami.length)+'</h2>'+
        tsunami.map(a=>jmaCard(a,true,lang,jmaState(a))).join('')+
        ['observation','forecast','unknown','cancelled','expired'].map(group => {
          const items = reports.filter(a=>a.category === group);
          if (!items.length && group !== 'observation') return '';
          return '<details data-jma-group="'+group+'"><summary>'+tr(group)+' · '+countText(state,items.length)+'</summary>'+
            items.map(a=>jmaCard(a,false,lang,jmaState(a))).join('')+'</details>';
        }).join('')+'</div>' : '';
      list.innerHTML = '<div class="reg-summary"><div><strong data-total>'+countText(state,alerts.length)+'</strong><span>'+
        tr('confirmed')+'</span></div>'+coverage+'<button type="button" class="reg-notices-jump" data-notices-jump>'+visuals.icon('shield')+tr('matches')+' ↓</button></div><small>'+tr('units')+'</small>'+national+
        (jp ? '<h2 class="reg-weather">'+tr('weather')+'<a href="'+jma.links.weather+
          '" target="_blank" rel="noopener noreferrer">JMA</a></h2>' : '')+
        '<form class="reg-filter"><input type="search" name="search" aria-label="'+tr('search')+'" placeholder="'+tr('search')+'">'+
        select(regionKey,places.map(c=>option(c.name,label(c))).join(''))+
        select('types',types.map(v=>option(v,Object.hasOwn(hazards,v) ? t(v,lang) : v)).join(''))+
        select('levels',rank.filter(v=>all.some(a=>level(a)===v)).map(v=>option(v,severity(v))).join(''))+
        '<button type="reset">'+tr('reset')+'</button><button type="button" class="reg-outlook-jump" data-outlook-jump>'+visuals.icon('model')+esc(root.NDPredictions.t(lang,'live'))+' ↓</button></form>'+
        '<div class="reg-workspace"><div data-reg-map></div>'+
        '<section class="reg-rail" tabindex="0" aria-label="'+tr('matches')+'">'+
        '<div data-results></div></section><section class="reg-model-slot" aria-label="'+esc(root.NDPredictions.t(lang,'live'))+'" tabindex="-1"><div data-reg-forecast></div></section></div>';
      for (const el of list.querySelectorAll('[data-jma-group]')) el.open = expanded.includes(el.dataset.jmaGroup);
      list.querySelector('.reg-coverage').open = coverageOpen;
      filters = list.querySelector('form');
      if (prev) for (const [k,v] of Object.entries(prev)) filters.elements[k].value = v;
      filters.onsubmit = e => e.preventDefault();
      filters.oninput = () => { limit = 12; draw(); };
      const jumpTo = selector => {
        const panel = list.querySelector(selector);
        panel.focus({preventScroll:true});
        panel.scrollIntoView({block:'start',behavior:root.NDCinema?.still?.() ? 'instant' : 'smooth'});
      };
      filters.querySelector('[data-outlook-jump]').onclick = () => jumpTo('.reg-model-slot');
      list.querySelector('[data-notices-jump]').onclick = () => jumpTo('.reg-rail');
      filters.onreset = e => {
        e.preventDefault();
        for (const field of filters.querySelectorAll('input,select')) field.value = '';
        filters.oninput();
        updateMap?.fit();
      };
      updateMap = root.NDRegionalMap?.mount(list.querySelector('[data-reg-map]'), {
        region:key,lang,t,severity,rank,results:list.querySelector('[data-results]'),
        select(name) {
          filters.elements[regionKey].value = name;
          filters.oninput();
        }
      });
      draw();
      for (const item of list.querySelectorAll('.reg-item')) {
        if (expandedAlerts.includes(item.dataset.notice)) item.querySelector('details').open = true;
      }
      if (scroll) list.querySelector('.reg-rail').scrollTop = scroll;
      if (viewport && viewport[0] > 1) updateMap?.restore?.(...viewport);
      if (focused?.name) {
        const field = filters.elements[focused.name];
        field.focus({preventScroll:true});
        if (field.type === 'search') field.setSelectionRange(focused.selectionStart,focused.selectionEnd);
      }
    };
  }

  function render(el, query = {}, lang = 'en') {
    let activeRegion = query.region === 'japan' ? 'japan' : 'europe';
    el.innerHTML = '<section class="section reg-page"><div class="container">' +
      '<a class="back-link" href="#/home">← ' + esc(t('backHome', lang)) + '</a>' +
      '<div class="section-head"><h1>' + esc(t('title', lang)) + '</h1></div>' +
      '<div class="regional-tabs">' +
        '<button type="button" class="urgent-filter-chip" data-reg-tab="europe" aria-pressed="' + (activeRegion === 'europe') + '">' + esc(t('europe', lang)) + '</button>' +
        '<button type="button" class="urgent-filter-chip" data-reg-tab="japan" aria-pressed="' + (activeRegion === 'japan') + '">' + esc(t('japan', lang)) + '</button>' +
      '</div>' +
      '<aside class="regional-notice"><span>' + esc(t('guidance', lang)) + '</span>' +
        '<a data-reg-portal target="_blank" rel="noopener noreferrer">' + esc(t('officialSite', lang)) + '</a></aside>' +
      '<div class="reg-status"><p class="global-meta" data-reg-meta role="status">…</p>' +
      '<button type="button" class="urgent-filter-chip" data-reg-refresh disabled>' + esc(t('refresh',lang)) + '</button></div>' +
      '<div class="regional-alert-list" data-reg-list></div>' + directory(lang) +
    '</div></section>';

    const tabs = el.querySelector('.regional-tabs');
    const meta = el.querySelector('[data-reg-meta]');
    const listEl = el.querySelector('[data-reg-list]');
    const portal = el.querySelector('[data-reg-portal]');
    const retry = el.querySelector('[data-reg-refresh]');
    let sequence = 0;
    async function paint() {
      const request = ++sequence;
      const key = activeRegion;
      tabs.querySelectorAll('[data-reg-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.regTab === key)));
      portal.href = portals[key];
      portal.textContent = (key === 'japan' ? 'JMA' : 'MeteoAlarm') + ' · ' + t('officialSite', lang);
      listEl.replaceChildren();
      if (retry) retry.disabled = true;
      meta.textContent = '…';
      const data = await loadSnapshot(key);
      if (!tabs.isConnected || request !== sequence) return;
      const display = dashboard(key,data,listEl,meta,lang);
      const reload = watchRegion(key, data, () => tabs.isConnected && request === sequence, display);
      if (retry) {
        retry.disabled = false;
        retry.onclick = async () => {
          retry.disabled = true;
          await reload();
          if (request === sequence) retry.disabled = false;
        };
      }
    }
    tabs.addEventListener('click', event => {
      const btn = event.target.closest('[data-reg-tab]');
      if (btn && Object.hasOwn(portals, btn.dataset.regTab)) {
        activeRegion = btn.dataset.regTab;
        history.replaceState(history.state, '', '#/regional?region=' + activeRegion);
        paint();
      }
    });
    paint();
  }

  const api = { t, feedState, regionalView, preview, loadSnapshot, homeRowHtml, hydrateHome, render };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NDRegionalFeeds = api;
})(typeof window === 'object' ? window : globalThis);
