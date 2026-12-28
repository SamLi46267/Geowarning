/* A small build-time summary plus checks already made in the current browser. */
(function (root) {
  'use strict';
  const labels = {
    current: ['近期已查', 'Recent', 'Reciente', 'Récent', 'Recente', '最近確認済み'],
    stale: ['查询已延迟', 'Overdue', 'Con retraso', 'En retard', 'In ritardo', '確認が遅延'],
    unknown: ['查询时间未知', 'No verified check', 'Sin consulta verificada', 'Aucune vérification confirmée', 'Nessun controllo verificato', '確認記録なし'],
    partial: ['部分数据', 'Partial coverage', 'Cobertura parcial', 'Couverture partielle', 'Copertura parziale', '一部のデータのみ'],
    awaiting: ['等待首次核查', 'Awaiting first check', 'Sin consulta inicial', 'Première vérification en attente', 'In attesa del primo controllo', '初回の確認待ち'],
    title: ['数据源状态', 'Source status', 'Estado de las fuentes', 'État des sources', 'Stato delle fonti', 'データソースの状態'],
    details: ['查看全部核查记录', 'View check history', 'Ver historial', 'Voir l’historique', 'Vedi cronologia', '確認履歴'],
    homeNote: ['最近发布的核查时间（UTC）', 'Latest published checks (UTC)', 'Últimas consultas publicadas (UTC)', 'Dernières vérifications publiées (UTC)', 'Ultimi controlli pubblicati (UTC)', '公開済みの最終確認時刻（UTC）'],
    noStatus: ['无法获取已发布的核查记录。', 'Published checks unavailable.', 'Consultas publicadas no disponibles.', 'Vérifications publiées indisponibles.', 'Controlli pubblicati non disponibili.', '公開済みの確認記録を取得できません。'],
    forecast: ['模式预报', 'Model forecast', 'Pronóstico del modelo', 'Prévision du modèle', 'Previsione del modello', 'モデル予報'],
    points: ['12小时内更新的预报点', 'Forecast points checked in 12 h', 'Puntos de pronóstico consultados en 12 h', 'Points de prévision vérifiés en 12 h', 'Punti di previsione verificati in 12 ore', '12時間以内に確認した予報地点'],
    device: ['本机最近核查', 'Latest check on this device', 'Última consulta en este dispositivo', 'Dernière vérification sur cet appareil', 'Ultimo controllo su questo dispositivo', 'この端末での最終確認'],
    published: ['已发布的核查', 'Published check', 'Consulta publicada', 'Vérification publiée', 'Controllo pubblicato', '公開済みの確認'],
    japan: ['日本气象、地震和海啸','Japan weather, earthquakes and tsunamis','Tiempo, sismos y tsunamis en Japón','Météo, séismes et tsunamis au Japon','Meteo, terremoti e tsunami in Giappone','日本の気象・地震・津波情報'],
    europe: ['欧洲气象预警', 'European weather warnings', 'Avisos meteorológicos europeos', 'Alertes météo européennes', 'Allerte meteo europee', '欧州の気象警報'],
    demand: ['按需查询', 'On demand', 'Bajo demanda', 'À la demande', 'Su richiesta', 'オンデマンド'],
    checks: ['有记录的小时数（UTC）', 'Hours with observations (UTC)', 'Horas con observaciones (UTC)', 'Heures avec relevés (UTC)', 'Ore con rilevazioni (UTC)', '観測記録のある時間数（UTC）'],
    gap: ['无记录', 'No observation', 'Sin observaciones', 'Aucun relevé', 'Nessuna rilevazione', '記録なし'],
    coverage: ['近期已查城市', 'Cities checked in 6 h', 'Ciudades consultadas en 6 h', 'Villes vérifiées en 6 h', 'Città verificate in 6 ore', '6時間以内に確認済みの都市'],
    quakes: ['地震', 'Earthquakes', 'Sismos', 'Séismes', 'Terremoti', '地震'],
    catalog: ['近期地震目录', 'Recent earthquake catalog', 'Catálogo sísmico reciente', 'Catalogue sismique récent', 'Catalogo sismico recente', '最近の地震カタログ'],
    browser: ['浏览器最近请求耗时', 'Last browser request', 'Última petición del navegador', 'Dernière requête du navigateur', 'Ultima richiesta del browser', 'ブラウザーの直近リクエスト時間'],
    note: ['每天最多记录 24 个小时。空档表示缺少观测，无法据此判断有无预警。耗时仅反映本设备加载数据的时间。', 'Each day shows up to 24 observed hours. Gaps mean missing observations. Request times measure loading on this device.', 'Cada día muestra hasta 24 horas observadas. Los huecos indican falta de datos. Los tiempos miden la carga en este dispositivo.', 'Chaque jour compte jusqu’à 24 heures observées. Les lacunes signalent des relevés manquants. Les durées mesurent le chargement sur cet appareil.', 'Ogni giorno mostra fino a 24 ore osservate. Gli intervalli vuoti indicano dati mancanti. I tempi misurano il caricamento su questo dispositivo.', '1日あたり最大24時間分の観測を記録します。空白は観測データがない時間帯を示します。所要時間はこの端末での読み込み時間です。'],
    retry: ['刷新状态', 'Refresh status', 'Actualizar estado', 'Actualiser l’état', 'Aggiorna stato', '状態を更新'],
    offline: ['无法读取发布状态，仅显示本机已有记录。', 'Published status unavailable. Showing checks saved on this device.', 'Estado publicado no disponible. Se muestran las consultas locales.', 'État publié indisponible. Seules les vérifications locales sont affichées.', 'Stato pubblicato non disponibile. Vengono mostrati i controlli locali.', '公開状態を取得できません。この端末に保存された確認記録を表示しています。'],
    loading: ['正在读取状态…', 'Loading status…', 'Cargando estado…', 'Chargement de l’état…', 'Caricamento dello stato…', '状態を読み込み中…'],
    summary: ['状态文件加载耗时', 'Status file loaded in', 'Tiempo de carga del estado', 'Chargement de l’état', 'Caricamento dello stato', '状態ファイルの読み込み時間']
  };
  const minute = 60000;
  const day = 86400000;
  let activePanel;
  let timer;
  let recent;
  let pending;
  let homeObserver;
  let homeTimer;
  let homeHost;

  function words(lang) {
    const index = ['zh', 'en', 'es', 'fr', 'it', 'ja'].indexOf(lang);
    return key => labels[key][index] || labels[key][1];
  }
  function verifiedTime(at, now) {
    return Number.isSafeInteger(at) && at > 0 && at <= now + 300000 ? at : 0;
  }
  function status(info, limit, now) {
    const at = verifiedTime(info?.at, now);
    if (!at) return info?.awaiting === true ? 'awaiting' : 'unknown';
    if (now - at >= limit * minute) return 'stale';
    return info.partial === true ? 'partial' : 'current';
  }

  // Coverage is counted against all monitored locations. The newest check
  // alone cannot certify the rest of a rotation or a mixed forecast batch.
  function coverage(data, model, now) {
    const limit = (model ? 720 : 360) * minute;
    const cities = root.__modules?.districts?.allCityGeo?.();
    const rows = model ? data?.forecast?.batches : cities?.length
      ? cities.map(({ adcode }) => data?.cities?.[adcode]) : Object.values(data?.cities || {});
    const total = model ? data?.forecast?.total : Math.max(rows.length, data?.cityTotal || 0);
    if (!Array.isArray(rows) || !Number.isSafeInteger(total) || total <= 0) return null;
    let at = 0, seen = 0, fresh = 0, partial = false;
    for (const row of rows) {
      const count = model ? row?.count : 1;
      if (!Number.isSafeInteger(count) || count <= 0 || (seen += count) > total) return null;
      const checked = verifiedTime(row?.at, now);
      if (!checked) continue;
      at = Math.max(at, checked);
      if (now - checked < limit) fresh += count;
      if (row.partial) partial = true;
    }
    return { at, fresh, total, partial: partial || fresh < total };
  }

  function regionalStatus(key, archive) {
    const provider = key === 'japan' ? 'JMA' : 'MeteoAlarm';
    if (archive?.source !== provider || !Array.isArray(archive.alerts)) return;
    if (archive.checkedAt === null && !archive.alerts.length) return { at:null, awaiting:true };
    const view = root.NDRegionalFeeds?.regionalView(key,archive,Date.now());
    if (view && view.state !== 'unavailable') {
      return { at:Date.parse(archive.checkedAt), partial:view.state === 'partial' };
    }
  }

  // A branch-based Pages rebuild can serve the raw observations without
  // the generated health summary. Reconstruct only checks we can verify.
  async function observationStatus() {
    const until = Math.floor(Date.now()/day)*day;
    const data = {version:1,until,cities:{}};
    function summary(points) {
      const hours = Array.from({length:7},()=>new Set());
      let at = null;
      for (const row of Array.isArray(points) ? points : []) {
        if (!Number.isSafeInteger(row?.at) || row.at<=0 || row.at>Date.now()+300000 ||
            !Number.isSafeInteger(row.count) || row.count<0) continue;
        at = Math.max(at || 0,row.at);
        const index = 7+Math.floor((row.at-until)/day);
        if (hours[index]) hours[index].add(Math.floor(row.at/3600000));
      }
      return {at,hours:hours.map(h=>h.size)};
    }
    await Promise.allSettled([['china','WeatherCN'],['global','GDACS'],['us','NWS'],['global-earthquakes'],['europe-alerts'],['japan-alerts']].map(async ([key,source])=>{
      const name = source ? 'alert-observations/'+key : key;
      const regional = key === 'japan-alerts' || key === 'europe-alerts';
      let archive;
      if (regional && root.NDRegionalFeeds?.preview) {
        archive = await root.NDRegionalFeeds.loadSnapshot(key.split('-')[0]);
      } else {
        const response = await fetch('public-data/'+name+'.json',{cache:'no-cache',signal:AbortSignal.timeout(8000)});
        if (response.status !== 200) return;
        archive = await response.json();
      }
      if (regional) {
        const provider = key === 'japan-alerts' ? 'JMA' : 'MeteoAlarm';
        data[provider] = regionalStatus(key.split('-')[0], archive);
      } else if (!source) {
        const checked = root.GdacsStatus.quakeWindow(archive, Date.now());
        const generated = Date.parse(archive.generatedAt);
        if (checked && ['USGS', 'APIZERO'].includes(archive.source) && archive.earthquakes.length &&
            generated <= checked.checkedAt + 300000 && checked.checkedAt - generated < 3600000 &&
            archive.earthquakes.length === archive.summary?.count &&
            new Set(archive.earthquakes.map(q => q.id)).size === archive.earthquakes.length) {
          data.quakes = {at:checked.checkedAt,source:archive.source,partial:archive.summary.total > archive.summary.count};
        }
      } else if (archive.version===1 && archive.source===source) {
        if (key==='china') {
          for (const [code,points] of Object.entries(archive.cities || {})) {
            if (/^\d{6}$/.test(code)) data.cities[code]=summary(points);
          }
        } else data[source] = summary(archive.observations);
      }
    }));
    if (!data.GDACS && !data.NWS && !data.quakes && !data.JMA && !data.MeteoAlarm && !Object.keys(data.cities).length) throw Error('Missing observations');
    return data;
  }

  async function readStatus() {
    const start = performance.now();
    const response = await fetch('public-data/source-health.json', { cache: 'no-cache', signal: AbortSignal.timeout(9000) });
    if (response.status !== 200 && response.status !== 404) throw Error('Missing status');
    const data = response.status === 200 ? await response.json() : await observationStatus();
    if (data?.version !== 1 || !Number.isSafeInteger(data.until) || data.until <= 0 ||
        data.until > Date.now() + 300000 || !data.cities || typeof data.cities !== 'object' || Array.isArray(data.cities)) throw Error('Invalid status');
    if (response.status === 200 && root.NDRegionalFeeds?.preview) {
      // The generated health summary was frozen alongside the preview shell.
      await Promise.all(['europe','japan'].map(async key => {
        const archive = await root.NDRegionalFeeds.loadSnapshot(key);
        data[key === 'japan' ? 'JMA' : 'MeteoAlarm'] = regionalStatus(key,archive);
      }));
    }
    return { data, elapsed: Math.round(performance.now() - start), loaded: Date.now() };
  }

  async function getStatus(force = false) {
    if (!force && recent && Date.now() - recent.loaded < minute) return recent;
    pending ??= readStatus().catch(() => null).finally(() => { pending = null; });
    recent = await pending;
    return recent;
  }

  function requestTime(paths) {
    const entries = root.performance?.getEntriesByType?.('resource') || [];
    const match = entries.filter(entry => paths.some(path => entry.name.split('?')[0].endsWith(path)) &&
      entry.duration > 0 && (!entry.responseStatus || entry.responseStatus < 400)).at(-1);
    return match ? Math.round(match.duration) : null;
  }

  function render(panel, lang, region, result) {
    const t = words(lang);
    const { esc, formatLocalDate, dataChecks } = root.NDCore;
    const data = result?.data;
    const now = Date.now();
    const valid = at => verifiedTime(at, now);
    const cityName = region.city || region.name;
    const city = data?.cities[region.adcode];
    const cityAt = root.__modules.api.getLastKnownCityWarnings({ ...region, city: cityName })?.checkedAt;
    const china = coverage(data, false, now);
    const model = coverage(data, true, now);
    const describe = (item, label) => item?.at ? t(label) + ' · ' + item.fresh + ' / ' + item.total : '';
    const quakeSource = data?.quakes?.source;
    const quakeName = ['APIZERO', 'USGS'].includes(quakeSource) && valid(dataChecks.USGS) <= valid(data.quakes.at)
      ? quakeSource : 'USGS / APIZERO';
    const range = data?.quakeRange;
    const catalog = Array.isArray(range) && range.length === 2 && range.every(valid) && range[0] <= range[1]
      ? t('catalog') + ' · ' + range.map(at => formatLocalDate(at, lang, true)).join(' – ') : '';

    function series(hours) {
      if (!Array.isArray(hours) || hours.length !== 7 || hours.some(n => !Number.isInteger(n) || n < 0 || n > 24)) return '';
      return '<div class="health-week">' + hours.map((count, index) => {
        const date = new Date(data.until - (7 - index) * day).toISOString().slice(0, 10);
        const label = date + ' · ' + (count ? count + ' h' : t('gap'));
        return '<div title="' + label + '" aria-label="' + label + '" role="img">' +
          '<span>' + date.slice(5) + '</span><strong>' + (count || '—') + '</strong></div>';
      }).join('') + '</div>';
    }

    function row(name, info, local, limit, paths, detail = '') {
      const published = valid(info?.at);
      const at = Math.max(published, valid(local));
      const phase = !at && name === 'Open-Meteo' ? 'demand' :
        status(at > published ? { at } : info, limit, now);
      const time = (value, key) => '<time datetime="' + new Date(value).toISOString() + '">' +
        t(key) + ' · ' + esc(formatLocalDate(value, lang)) + '</time>';
      const ms = requestTime(paths);
      return '<article class="health-item"><header><strong>' + esc(name) + '</strong>' +
        '<span data-health="' + phase + '">' + t(phase) + '</span></header>' +
        (at > published ? time(at, 'device') : '') + (published ? time(published, 'published') : '') +
        (detail ? '<p>' + esc(detail) + '</p>' : '') +
        (ms !== null ? '<p>' + t('browser') + ' · ' + ms + ' ms</p>' : '') +
        series(info?.hours) + '</article>';
    }

    panel.innerHTML = '<div class="health-summary"><strong>' + t('checks') + '</strong>' +
      '<button type="button" class="btn btn-outline" data-refresh-health>' + t('retry') + '</button></div>' +
      '<p class="health-note">' + (data ? t('note') : t('offline')) + '</p>' +
      row('WeatherCN · ' + root.__modules.i18n.placeName(cityName, lang), city, cityAt, 360, ['/public-data/warnings.json'], describe(china, 'coverage')) +
      row('GDACS', data?.GDACS, dataChecks.GDACS, 30, ['/public-data/gdacs-events.json', '/xml/rss.xml']) +
      row('NWS', data?.NWS, dataChecks.NWS, 30, ['/public-data/nws-active-alerts.json', '/alerts/active']) +
      row(t('quakes') + ' · ' + quakeName, data?.quakes, dataChecks.USGS, 60, ['/public-data/global-earthquakes.json', '/all_day.geojson'], catalog) +
      row('JMA', data?.JMA, null, 120, ['/public-data/japan-alerts.json'], t('japan')) +
      row('MeteoAlarm', data?.MeteoAlarm, null, 120, ['/public-data/europe-alerts.json'], t('europe')) +
      row(t('forecast') + ' · Open-Meteo', model, null, 720, ['/public-data/forecasts.json'], describe(model, 'points')) +
      row('Open-Meteo', null, dataChecks['Open-Meteo'], 60, ['/v1/forecast']) +
      (result ? '<p class="health-note">' + t('summary') + ' · ' + result.elapsed + ' ms</p>' : '');
  }

  async function mount(panel, lang, region, force = false) {
    clearTimeout(timer);
    activePanel = panel;
    panel.setAttribute('aria-busy', 'true');
    const button = panel.querySelector('[data-refresh-health]');
    if (button) button.disabled = true;
    else panel.textContent = words(lang)('loading');
    const result = await getStatus(force);
    if (panel !== activePanel || !panel.isConnected) return;
    panel.removeAttribute('aria-busy');
    function update() {
      if (!panel.isConnected || panel !== activePanel) return;
      const focused = panel.contains(document.activeElement) && document.activeElement.matches('[data-refresh-health]');
      render(panel, lang, region, result);
      const refresh = panel.querySelector('[data-refresh-health]');
      refresh.onclick = () => mount(panel, lang, region, true);
      if (focused || force) refresh.focus({ preventScroll: true });
      force = false;
      timer = setTimeout(update, minute);
    }
    update();
  }

  function renderHome(panel, lang, result) {
    const t = words(lang);
    const now = Date.now();
    const data = result?.data;
    const quakeName = ['USGS', 'APIZERO'].includes(data?.quakes?.source) ? data.quakes.source : t('quakes');
    const entries = [
      ['GDACS', data?.GDACS, 30], [quakeName, data?.quakes, 60],
      ['NWS', data?.NWS, 30], ['WeatherCN', coverage(data, false, now), 360, 'coverage'],
      ['JMA', data?.JMA, 120], ['MeteoAlarm', data?.MeteoAlarm, 120],
      ['Open-Meteo', coverage(data, true, now), 720, 'points']
    ];
    const cells = data ? entries.map(([name, info, limit, label]) => {
      const at = verifiedTime(info?.at, now);
      const iso = at ? new Date(at).toISOString() : '';
      const phase = status(info, limit, now);
      const stamp = iso && '<time datetime="' + iso + '" title="' + iso + '">' +
        iso.slice(5, 10) + ' · ' + iso.slice(11, 16) + '</time>';
      const detail = label && info && at ? '<small>' + t(label) + ' · ' + info.fresh + '/' + info.total + '</small>' : '';
      return '<li data-health="' + phase + '"><strong>' + name + '</strong>' +
        '<span>' + t(phase) + '</span>' + stamp + detail + '</li>';
    }).join('') : '';
    const list = panel.querySelector('.health-strip-body');
    const content = data ? '<ul class="health-strip-list">' + cells + '</ul>' : '<p class="health-note">' + t('noStatus') + '</p>';
    if (list.innerHTML !== content) list.innerHTML = content;
    panel.removeAttribute('aria-busy');
  }

  // The homepage never polls providers or requests location. Share the small
  // publication summary with Settings. Age the labels locally while visible.
  function mountHome(panel, lang = 'en') {
    homeObserver?.disconnect();
    clearTimeout(homeTimer);
    const host = homeHost = { panel };
    if (!panel) return;
    const t = words(lang);
    panel.setAttribute('aria-busy', 'true');
    panel.innerHTML = '<div class="health-strip"><div class="health-strip-header">' +
      '<h2>' + t('title') + '</h2><span>' + t('homeNote') + '</span>' +
      '<a href="#/settings?section=data-checks">' + t('details') + ' <span aria-hidden="true">→</span></a></div>' +
      '<div class="health-strip-body"><p class="health-note">' + t('loading') + '</p></div></div>';
    let visible = true;
    async function show() {
      const result = await getStatus();
      function update() {
        clearTimeout(homeTimer);
        if (!panel.isConnected || homeHost !== host || !visible) return;
        renderHome(panel, lang, result);
        homeTimer = setTimeout(update, minute);
      }
      if (homeHost === host) update();
    }
    if (typeof IntersectionObserver === 'undefined') return show();
    homeObserver = new IntersectionObserver(([entry]) => {
      if (homeHost !== host) return;
      visible = entry.isIntersecting;
      if (!panel.isConnected) homeObserver.disconnect();
      else if (visible) show();
      else clearTimeout(homeTimer);
    }, { rootMargin: '240px 0px' });
    homeObserver.observe(panel);
  }

  root.NDSourceHealth = { mount, mountHome };
})(window);
