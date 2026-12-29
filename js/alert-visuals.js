// Presentation only. Callers supply the feed state and any agency-reported
// level separately. An event name can choose a pictogram, never a severity.
(function (root) {
  'use strict';
  const languages = ['en','zh','es','fr','it','ja'];
  const labels = {
    current: ['Current','已更新','Al día','À jour','Aggiornato','最新'],
    delayed: ['Delayed','更新延迟','Con retraso','En retard','In ritardo','更新遅延'],
    partial: ['Partial','部分数据','Parcial','Partiel','Parziale','一部のみ'],
    unavailable: ['Unavailable','无法获取','No disponible','Indisponible','Non disponibile','取得不可'],
    archived: ['Archived','历史记录','Archivo','Archive','Archivio','過去の記録'],
    awaiting: ['Pending','等待检查','Pendiente','En attente','In attesa','確認待ち'],
    details: ['Details','详情','Detalles','Détails','Dettagli','詳細']
  };
  function text(key, lang) {
    return labels[key][languages.indexOf(lang)] || labels[key][0];
  }

  const paths = {
    shield: 'M12 2 3.5 5.5V12c0 5 3.5 8 8.5 10 5-2 8.5-5 8.5-10V5.5L12 2ZM12 7v6m0 4h.01',
    model: 'M5 4v16m0-12 14 8M5 16l14-8M19 4v16M3 4h4m10 0h4M3 20h4m10 0h4',
    observation: 'M2 12h4l2-5 4 10 4-12 2 7h4',
    simulation: 'M9 3h6m-5 0v7L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M8 15h8',
    current: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
    delayed: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
    partial: 'M12 3a9 9 0 1 0 0 18ZM16 4l2 1.5M20 9l1 2M21 14l-1 2M18 19l-2 1',
    unavailable: 'M3 3l18 18M3 9a14 14 0 0 1 3-2M10 5a14 14 0 0 1 11 4M6 13a9 9 0 0 1 4-2M9 17a5 5 0 0 1 6 0M12 21h.01',
    awaiting: 'M6 3h12M6 21h12M7 3v4l5 5 5-5V3M7 21v-4l5-5 5 5v4',
    archived: 'M3 4h18v5H3ZM5 9v11h14V9M10 13h4',
    forecast: 'M4 11a5 5 0 1 1 9-4M2 5l1 1M8 1v1M14 4l1-1M8 20a3 3 0 0 1 0-6 5 5 0 0 1 10-1 3.5 3.5 0 0 1 0 7Z',
    storm: 'M6 15a4 4 0 1 1 .3-8 6 6 0 0 1 11.5.7A4 4 0 0 1 18 15M13 10l-4 6h5l-4 6',
    rain: 'M6 14a4 4 0 1 1 .3-8 6 6 0 0 1 11.5.7A4 4 0 0 1 18 14M8 17l-2 4M13 15l-2 4M18 17l-2 4',
    wind: 'M3 8h9a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M5 16h9a3 3 0 1 1-3 3',
    snow: 'M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4M17 18l-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1',
    fog: 'M3 5h11M18 5h3M6 10h15M3 15h5M12 15h8M5 20h12',
    heat: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
    marine: 'M3 15h18l-3 4H6ZM11 3 4 12h7ZM14 5v7h6ZM3 22q2-2 5 0t5 0 5 0',
    dry: 'M3 11h18M6 8a6 6 0 0 1 12 0M9 15h8a3 3 0 1 1-3 3M3 19h6',
    landslide: 'M2 20h20L8 5 2 13ZM14 4l3-2 2 3-3 2ZM20 10h2v2h-2Z',
    notice: 'M4 16h16l-2-3V9a6 6 0 0 0-12 0v4ZM10 20q2 2 4 0M12 3V2'
  };
  function icon(name) {
    const path = Object.hasOwn(paths,name) ? paths[name] : paths.notice;
    return '<svg class="av-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
  }

  // Product identity is independent of freshness and severity. These labels
  // describe the material being displayed, including when its status is unknown.
  const kindsCopy = {
    official: ['Official notice','官方通告','Aviso oficial','Avis officiel','Avviso ufficiale','公式発表'],
    observation: ['Observation','观测记录','Observación','Observation','Osservazione','観測情報'],
    event: ['Event report','事件报告','Informe de evento','Rapport d’événement','Rapporto evento','事象報告'],
    model: ['Model estimate','模型估算','Estimación del modelo','Estimation du modèle','Stima del modello','モデル推定'],
    agencyForecast: ['Agency forecast','机构预报','Pronóstico oficial','Prévision officielle','Previsione ufficiale','機関の予報'],
    replay: ['Historical replay','历史回放','Repetición histórica','Relecture historique','Replay storico','履歴再生'],
    example: ['Saved example','保存的示例','Ejemplo guardado','Exemple enregistré','Esempio salvato','保存済みの例'],
    simulation: ['Simulation','模拟','Simulación','Simulation','Simulazione','シミュレーション'],
    fictional: ['Fictional scenario','虚构场景','Escenario ficticio','Scénario fictif','Scenario fittizio','架空のシナリオ']
  };
  const kindIcons = {official:'shield',observation:'observation',event:'notice',model:'model',agencyForecast:'forecast',
    replay:'archived',example:'archived',simulation:'simulation',fictional:'simulation'};
  function kindBadge(kind, lang) {
    if (!Object.hasOwn(kindsCopy,kind)) return '';
    const words = kindsCopy[kind];
    return '<span class="av-kind" data-kind="' + kind + '">' + icon(kindIcons[kind]) +
      (words[languages.indexOf(lang)] || words[0]) + '</span>';
  }

  const kinds = [
    ['EQ', /earthquake|地震|震源|震度/i], ['TS', /tsunami|津波|海啸/i],
    ['TC', /typhoon|hurricane|cyclone|tropical storm|台风|台風/i],
    ['WF', /fire|wildfire|火险|火災/i], ['VO', /volcan|火山/i],
    ['marine', /small craft|marine|rip current|high surf|high seas|coastalevent/i],
    ['FL', /flood|waves?|coastal|洪水|山洪|波浪|高潮|海浪/i], ['DR', /drought|干旱|干ばつ/i],
    ['landslide', /landslide|avalanche|土砂|滑坡|泥石流|雪崩/i],
    ['snow', /snow|blizzard|freez|frost|cold|\bice\b|icy|icing|low temp|winter|雪|结冰|低温|寒潮|霜|凍|冰冻/i],
    ['storm', /thunder|lightning|hail|tornado|雷|冰雹|ひょう|龙卷/i],
    ['rain', /rain|shower|雨/i], ['wind', /wind|gale|gust|storm|大风|強風|暴風/i],
    ['fog', /fog|smog|dust|visibility|haze|雾|霧|霾|沙尘/i],
    ['dry', /dry air|乾燥|干燥/i],
    ['heat', /heat|high temp|hot weather|高温|猛暑/i]
  ];
  function symbolFor(event) {
    if (/^(EQ|TS|TC|WF|VO|FL|DR)$/.test(event)) return event;
    return kinds.find(([, pattern]) => pattern.test(event))?.[0] || 'notice';
  }
  function hazard(event) {
    const kind = symbolFor(event);
    if (Object.hasOwn(paths,kind)) return icon(kind);
    const markers = root.NDHazardMarkers || (typeof require === 'function' && require('./hazard-markers.js'));
    return markers ? markers.symbol(kind) : icon('notice');
  }

  function stateKey(state) {
    switch (state) {
      case 'current': case 'available': return 'current';
      case 'delayed': case 'previous': case 'outdated': return 'delayed';
      case 'partial': case 'archived': return state;
      case 'awaiting': case 'loading': return 'awaiting';
      default: return 'unavailable';
    }
  }
  function status(state, lang, source) {
    const key = stateKey(state);
    return '<span class="av-status" data-source-state="' + key + '">' + icon(key) +
      (source ? String(source).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + ' · ' : '') + text(key,lang) + '</span>';
  }

  const api = {text, icon, hazard, symbolFor, stateKey, status, kindBadge};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NDAlertVisuals = api;
})(typeof window === 'object' ? window : globalThis);
