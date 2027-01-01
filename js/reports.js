// Canonical report identities used by the homepage, map and shareable links.
// A measurement, a GDACS listing and an official warning are different products.
(function (root) {
  'use strict';
  const languages = ['zh', 'en', 'es', 'fr', 'it', 'ja'];
  const copy = {
    activity: ['全球动态', 'Global activity', 'Actividad mundial', 'Activité mondiale', 'Attività globale', '世界の動き'],
    regions: ['区域概览', 'Regional overview', 'Resumen regional', 'Aperçu régional', 'Panoramica regionale', '地域別の状況'],
    open: ['查看报告', 'View report', 'Ver informe', 'Voir le rapport', 'Vedi rapporto', '詳細を見る'],
    recent: ['近期报告', 'Recent reports', 'Informes recientes', 'Rapports récents', 'Rapporti recenti', '最近の報告'],
    featured: ['重点报告', 'In focus', 'Destacado', 'À la une', 'In evidenza', '注目の報告'],
    delayed: ['数据延迟', 'Delayed', 'Con retraso', 'En retard', 'In ritardo', '更新遅延'],
    latestQuake: ['24 小时内最大震级', 'Largest quake · 24h', 'Mayor sismo · 24 h', 'Séisme maximal · 24 h', 'Sisma maggiore · 24 h', '最大規模の地震 · 24時間'],
    largest: ['本期最大震级', 'Largest recorded magnitude', 'Mayor magnitud registrada', 'Magnitude maximale relevée', 'Magnitudo massima registrata', '期間内の最大マグニチュード'],
    all: ['所有来源', 'All sources', 'Todas las fuentes', 'Toutes les sources', 'Tutte le fonti', 'すべての情報源'],
    allReports: ['全部全球报告', 'All global reports', 'Ver todos los informes', 'Tous les rapports', 'Tutti i rapporti', '世界の全報告'],
    updated: ['更新时间', 'Updated', 'Actualizado', 'Mis à jour', 'Aggiornato', '更新'],
    occurred: ['发生时间', 'Occurred', 'Ocurrió', 'Survenu le', 'Data evento', '発生'],
    checked: ['上次核查', 'Last checked', 'Última consulta', 'Dernière vérification', 'Ultima verifica', '最終確認'],
    start: ['开始时间', 'Start', 'Inicio', 'Début', 'Inizio', '開始'],
    previous: ['上次记录', 'Last reported', 'Último registro', 'Dernier relevé', 'Ultima rilevazione', '前回の報告'],
    past: ['历史记录', 'Archive record', 'Registro histórico', 'Archive', 'Archivio', '過去の記録'],
    observed: ['地震观测', 'Seismic observation', 'Observación sísmica', 'Observation sismique', 'Osservazione sismica', '地震観測'],
    listed: ['GDACS 收录事件', 'Listed by GDACS', 'Evento de GDACS', 'Signalé par GDACS', 'Segnalato da GDACS', 'GDACS 掲載'],
    unavailable: ['未能核实报告。请查看原始来源。', 'Report unavailable. Check the original source.', 'Informe no disponible. Consulta la fuente.', 'Rapport indisponible. Consultez la source.', 'Rapporto non disponibile. Consulta la fonte.', '報告を確認できません。発表元をご確認ください。'],
    noReports: ['此来源暂时没有可显示的报告。', 'No reports to display from this source.', 'No hay informes de esta fuente.', 'Aucun rapport à afficher pour cette source.', 'Nessun rapporto da questa fonte.', 'この情報源の表示可能な報告はありません。'],
    stale: ['可能已过时，请核实最新信息。', 'This check is out of date. Confirm the latest status with the source.', 'Datos atrasados. Confirma el estado con la fuente.', 'Données anciennes. Vérifiez la situation auprès de la source.', 'Dati non aggiornati. Verifica con la fonte.', '情報が古くなっています。最新の状況は発表元でご確認ください。'],
    original: ['查看原文', 'Original report', 'Informe original', 'Rapport original', 'Rapporto originale', '発表元の報告'],
    provider: ['官方来源', 'Official source', 'Fuente oficial', 'Source officielle', 'Fonte ufficiale', '公式情報'],
    map: ['报告位置', 'Reported location', 'Ubicación indicada', 'Position signalée', 'Posizione indicata', '報告地点'],
    boundary: ['标记为参考点，并非影响范围。', 'The marker shows a reference point, not the affected area.', 'El marcador indica un punto de referencia, no la zona afectada.', 'Le repère indique un point de référence et non la zone touchée.', 'Il simbolo indica un punto di riferimento, non l’area interessata.', '印は参考地点です。影響範囲を表すものではありません。'],
    shape: ['NWS 通告范围', 'Area reported by NWS', 'Área indicada por NWS', 'Zone indiquée par le NWS', 'Area indicata da NWS', 'NWS が示す対象区域'],
    timeline: ['报告时间线', 'Report timeline', 'Cronología del informe', 'Chronologie du rapport', 'Cronologia del rapporto', '報告の履歴'],
    nearby: ['500 公里内的同源报告', 'Same source within 500 km', 'Misma fuente a menos de 500 km', 'Même source dans un rayon de 500 km', 'Stessa fonte entro 500 km', '同じ情報源の報告（500 km 以内）'],
    other: ['同一区域的其他通告', 'Other notices for this area', 'Otros avisos de esta zona', 'Autres avis pour cette zone', 'Altri avvisi per la zona', 'この地域の他のお知らせ'],
    depth: ['震源深度', 'Depth', 'Profundidad', 'Profondeur', 'Profondità', '深さ'],
    coords: ['坐标', 'Coordinates', 'Coordenadas', 'Coordonnées', 'Coordinate', '座標'],
    issuer: ['发布机构', 'Issued by', 'Emitido por', 'Émis par', 'Emesso da', '発表機関'],
    pending: ['尚未生效', 'Not yet effective', 'Aún no vigente', 'Pas encore en vigueur', 'Non ancora in vigore', '発効前'],
    valid: ['有效通告', 'In effect', 'En vigor', 'En vigueur', 'In vigore', '発効中'],
    unknown: ['状态未确认', 'Status unconfirmed', 'Estado sin confirmar', 'État non confirmé', 'Stato non confermato', '状況未確認'],
    replaced: ['已被更新取代', 'Superseded', 'Reemplazado', 'Remplacé', 'Sostituito', '更新済み'],
    next: ['查看后续通告', 'View follow-up notice', 'Ver el aviso posterior', 'Voir le bulletin suivant', 'Vedi avviso successivo', '続報を見る'],
    concise: ['档案摘要。请查阅官方来源以了解当前状况。', 'Archive summary only. Check the source for current conditions.', 'Resumen del archivo. Consulta la fuente para conocer la situación actual.', 'Résumé archivé. Consultez la source pour la situation actuelle.', 'Sintesi d’archivio. Verifica la situazione attuale alla fonte.', '過去の概要です。現在の状況は発表元でご確認ください。'],
    episodeMissing: ['本次更新未归档，显示同一事件的其他记录。', 'The requested update is unavailable. Showing another record of this event.', 'Actualización no disponible. Se muestra otro registro del evento.', 'Mise à jour indisponible. Un autre rapport du même événement est affiché.', 'Aggiornamento non disponibile. È mostrato un altro record dello stesso evento.', '指定の更新がないため、同じ事象の別の記録を表示します。'],
    link: ['复制链接', 'Copy link', 'Copiar enlace', 'Copier le lien', 'Copia link', 'リンクをコピー'],
    copied: ['已复制链接', 'Link copied', 'Enlace copiado', 'Lien copié', 'Link copiato', 'コピーしました'],
    back: ['返回', 'Back', 'Volver', 'Retour', 'Indietro', '戻る'],
    loading: ['正在加载报告…', 'Loading report…', 'Cargando informe…', 'Chargement du rapport…', 'Caricamento rapporto…', '報告を読み込み中…'],
    episode: ['更新编号', 'Episode', 'Episodio', 'Épisode', 'Episodio', 'エピソード'],
    sourceTime: ['来源与核查时间', 'Sources and check times', 'Fuentes y horas de consulta', 'Sources et heures de vérification', 'Fonti e orari di verifica', '情報源と確認時刻']
  };
  const t = (key, lang) => copy[key]?.[languages.indexOf(lang)] || copy[key]?.[1] || '';
  const providers = {
    usgs: 'https://earthquake.usgs.gov/earthquakes/map/',
    gdacs: 'https://www.gdacs.org/',
    nws: 'https://www.weather.gov/',
    jma: 'https://www.jma.go.jp/',
    meteoalarm: 'https://www.meteoalarm.org/',
    weathercn: 'https://www.nmc.cn/publish/alarm.html'
  };
  const hasPoint = p => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
  const validTime = n => Number.isFinite(n) && n > 0 && n < 8640000000000000;
  const month = n => validTime(n) ? new Date(n).toISOString().slice(0, 7) : '';
  function href(row) {
    if (!row || !Object.hasOwn(providers, row.source) || !row.id || String(row.id).length > 512) return '';
    if (row.source === 'weathercn') return '#/detail?id=' + encodeURIComponent(row.id);
    const query = new URLSearchParams({source: row.source, id: String(row.id)});
    if (row.source === 'gdacs') {
      if (row.type) query.set('type', row.type);
      if (row.episode != null && row.episode !== '') query.set('episode', row.episode);
    }
    if (month(row.at) && ['usgs', 'nws'].includes(row.source)) query.set('month', month(row.at));
    return '#/event?' + query;
  }
  function agencyLink(raw, source) {
    if (!raw) return '';
    try {
      const u = new URL(raw);
      const hosts = { usgs: 'usgs.gov', nws: 'weather.gov', gdacs: 'gdacs.org', jma: 'jma.go.jp', meteoalarm: 'meteoalarm.org' };
      const host = hosts[source];
      if (!host || (u.hostname !== host && !u.hostname.endsWith('.' + host)) || u.username || u.password || u.port) return '';
      if (u.protocol === 'http:') u.protocol = 'https:';
      return u.protocol === 'https:' ? u.href : '';
    } catch (_) { return ''; }
  }
  function distance(a, b) {
    if (!hasPoint(a) || !hasPoint(b)) return Infinity;
    const rad = Math.PI / 180;
    const h = Math.sin((a.lat - b.lat) * rad / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lon - b.lon) * rad / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  }
  function quake(item, snapshot, fresh) {
    // Do not attribute other catalogs or an unidentified origin to USGS.
    if (!item?.id || !/^usgs$/i.test(snapshot?.source) || !validTime(item.timestamp) || !Number.isFinite(item.magnitude)) return null;
    const row = {source:'usgs', id:String(item.id), type:'EQ', at:item.timestamp, updated:validTime(item.updated) ? item.updated : Date.parse(item.updated),
      checked: Date.parse(snapshot.fetchedAt), fresh, title:item.place, mag:item.magnitude, depth:item.depth_km,
      lat:item.latitude, lon:item.longitude, original:agencyLink(item.url, 'usgs'), raw:item};
    return hasPoint(row) ? row : null;
  }
  function disaster(feature, checked, fresh, status = root.GdacsStatus) {
    const p = feature?.properties, coords = feature?.geometry?.coordinates;
    if (!p?.eventid || !p.eventtype || feature.geometry?.type !== 'Point') return null;
    const at = status.reportTime(p);
    const row = {source:'gdacs', id:String(p.eventid), type:p.eventtype, episode:p.episodeid, checked, fresh, at,
      title:p.eventname || p.country || p.name, level:String(p.alertlevel || '').toLowerCase(),
      lat:coords?.[1], lon:coords?.[0], started:status.time(p.fromdate),
      original:agencyLink(p.url?.report, 'gdacs'), raw:p};
    return hasPoint(row) && validTime(at) ? row : null;
  }
  function bulletin(item, feed, now) {
    if (!item?.id || !validTime(item.sent)) return null;
    const status = root.NDLiveBulletins.status(feed, now);
    const replacements = [...feed.reports.values(), ...feed.cancellations]
      .filter(r => (r.cancelled || r.revised) && r.references.includes(item.id) && r.effective <= now && r.sent >= item.sent)
      .sort((a, b) => b.sent - a.sent);
    const replaced = feed.replacements.some(r => r.at <= now && r.references.includes(item.id));
    const next = replacements[0];
    const state = item.cancelled || next?.cancelled ? 'cancelled' : replaced ? 'replaced' :
      item.expires <= now ? 'expired' : !status?.fresh ? 'unknown' : item.effective > now ? 'pending' : 'valid';
    return {source:'nws', id:item.id, title:item.event, type:'CN', area:item.area, checked:feed.checkedAt, at:item.sent,
      fresh:!!status?.fresh, state, level:item.severity, started:item.effective, expires:item.expires, next,
      original:'https://api.weather.gov/alerts/' + encodeURIComponent(item.id), raw:item};
  }
  function latest(rows) {
    const unique = new Map();
    for (const row of rows) {
      if (!row) continue;
      const key = JSON.stringify([row.source, row.type, row.id]);
      const before = unique.get(key);
      if (!before || (row.updated || row.at) > (before.updated || before.at) ||
          (row.at === before.at && Number(row.episode) > Number(before.episode))) unique.set(key, row);
    }
    return Array.from(unique.values()).sort((a,b) => b.at - a.at);
  }
  function nearby(item, rows) {
    return latest(rows).filter(row => row.source === item.source && (row.id !== item.id || row.type !== item.type))
      .map(row => ({row, km:distance(item, row)})).filter(entry => entry.km <= 500)
      .sort((a,b) => a.km - b.km || b.row.at - a.row.at).slice(0, 3);
  }
  function featured(rows) {
    // Choose a single publisher-priority report or a measured maximum. Never
    // translate a magnitude into an official warning level.
    const current = rows.filter(r => r.fresh);
    const pool = current.length ? current : rows;
    return pool.find(r => r.level === 'red') || pool.find(r => r.level === 'orange') ||
      pool.filter(r => r.source === 'usgs').sort((a,b) => b.mag - a.mag || b.at - a.at)[0] || pool[0];
  }
  function headlines(rows, lead, count = 4) {
    // Reserve a spot for the latest report per available category, then fill
    // unused places chronologically. The datetime stays visible on each row.
    const others = rows.filter(row => row !== lead);
    const seen = new Set();
    const picks = [];
    for (const row of others) {
      if (seen.has(row.type)) continue;
      seen.add(row.type);
      picks.push(row);
      if (picks.length === count) break;
    }
    for (const row of others) {
      if (picks.length === count) break;
      if (!picks.includes(row)) picks.push(row);
    }
    return picks.sort((a,b) => b.at - a.at);
  }
  const api = {headlines, t, providers, hasPoint, validTime, month, href, agencyLink, distance, quake, disaster, bulletin, latest, nearby, featured};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NDReports = api;
})(typeof window === 'object' ? window : globalThis);
