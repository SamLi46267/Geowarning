/* Independent, deterministic, single-day fixture. All times are UTC minutes. */
(function (root, build) {
  'use strict';
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NDModelLab = api;
})(globalThis, function () {
  'use strict';
  const maxAge = 5;
  const clock = minute => String(Math.floor(minute / 60)).padStart(2, '0')
    + ':' + String(minute % 60).padStart(2, '0');
  const isTime = n => Number.isInteger(n) && n >= 0 && n < 1440;
  const bulletin = Object.freeze({
    id: 'NB-01', hazard: 'Flood warning', area: 'Northbank Basin',
    issued: 485, expires: 500
  });
  const events = Object.freeze([
    { at: 480, kind: 'snapshot', observed: 480, complete: true, warnings: Object.freeze([]) },
    { at: 485, kind: 'snapshot', observed: 485, complete: true, warnings: Object.freeze([bulletin]) },
    { at: 491, kind: 'tick' },
    { at: 495, kind: 'failure', reason: 'Request timed out' },
    { at: 500, kind: 'tick' },
    { at: 505, kind: 'snapshot', observed: 505, complete: true, warnings: Object.freeze([]) }
  ].map(Object.freeze));

  function readSnapshot(event, good) {
    if (event.kind !== 'snapshot' || event.complete !== true ||
        !Array.isArray(event.warnings) || !isTime(event.observed) ||
        event.observed > event.at) return { error: 'Invalid or incomplete snapshot' };
    if (good && event.observed < good.observed) return { error: 'Older observation' };
    const byId = new Map();
    for (const item of event.warnings) {
      if (!item || ![item.id, item.area, item.hazard].every(v => typeof v === 'string' && v.trim())
        || !isTime(item.issued) || !isTime(item.expires) || item.issued > event.observed
        || item.expires <= item.issued) return { error: 'Invalid warning' };
      // Identical retransmissions are harmless. Conflicting revisions require a fresh check.
      const record = { id: item.id, area: item.area, hazard: item.hazard,
        issued: item.issued, expires: item.expires };
      const previous = byId.get(item.id);
      if (previous && JSON.stringify(previous) !== JSON.stringify(record)) {
        return { error: 'Conflicting warning records' };
      }
      byId.set(item.id, record);
    }
    // Two contradictory lists for one source time cannot establish a reliable revision.
    if (good && event.observed === good.observed &&
        (byId.size !== good.warnings.length || good.warnings.some(w =>
          JSON.stringify(byId.get(w.id)) !== JSON.stringify(w)))) {
      return { error: 'Conflicting observations at one source time' };
    }
    return { at: event.at, observed: event.observed, warnings: Array.from(byId.values()) };
  }

  // Replay only the observed prefix. A tick can expire a record, never verify the feed.
  function evaluate(history, now) {
    if (!isTime(now)) throw new RangeError('Expected a UTC minute in this simulation day');
    let good = null, failure = null, lastAttempt = null, previousAt = -1;
    for (const event of history) {
      if (!isTime(event.at) || event.at < previousAt) throw new RangeError('Invalid event order');
      previousAt = event.at;
      if (event.at > now || event.kind === 'tick') continue;
      lastAttempt = event.at;
      const result = readSnapshot(event, good);
      if (result.error) {
        failure = { at: event.at, reason: event.kind === 'failure' ? event.reason : result.error };
        continue;
      }
      good = result;
      failure = null;
    }
    const age = good ? now - good.observed : null;
    const health = failure ? 'failed' : !good ? 'unchecked' : age > maxAge ? 'delayed' : 'healthy';
    const records = good ? good.warnings : [];
    const valid = records.filter(w => w.issued <= now && now < w.expires);
    const expired = records.filter(w => w.expires <= now);
    return {
      now, health, lastAttempt, failure, good, age, valid, expired,
      count: health === 'healthy' ? valid.length : null,
      // Counterexample for the comparison strip only. Never used as the trusted count.
      naiveCount: valid.length
    };
  }

  function frame(index) {
    if (!Number.isInteger(index) || !events[index]) throw new RangeError('Unknown event');
    return evaluate(events.slice(0, index + 1), events[index].at);
  }


  const languages = ['en', 'zh', 'es', 'fr', 'it', 'ja'];
  const strings = {
    title: 'Reliability Lab|可靠性实验室|Laboratorio de fiabilidad|Laboratoire de fiabilité|Laboratorio di affidabilità|信頼性ラボ',
    intro: 'Fictional feed for Northbank Basin. Your forecast stays unchanged.|北岸流域的虚拟预警数据，不影响实际预测。|Avisos ficticios en la cuenca Northbank. El pronóstico no cambia.|Alertes fictives du bassin Northbank. Vos prévisions restent inchangées.|Avvisi simulati per il bacino Northbank. La previsione resta invariata.|架空のノースバンク流域の警報です。実際の予測には影響しません。',
    play: 'Play from start|从头播放|Desde el inicio|Lire du début|Riproduci da capo|最初から再生',
    pause: 'Pause|暂停|Pausa|Pause|Pausa|一時停止',
    resume: 'Resume|继续|Continuar|Reprendre|Riprendi|再開',
    reset: 'Reset to 08:00|重置至 08:00|Volver a las 08:00|Retour à 08:00|Torna alle 08:00|08:00 に戻す',
    steps: 'Replay events in UTC|事件回放（UTC）|Eventos en UTC|Événements en UTC|Eventi in UTC|イベント（UTC）',
    healthy: 'Feed current|数据正常|Datos al día|Données à jour|Dati aggiornati|最新データ',
    delayed: 'Feed delayed|数据延迟|Datos con retraso|Données en retard|Dati in ritardo|データ遅延',
    failed: 'Feed unavailable|数据中断|Sin conexión|Flux indisponible|Dati non disponibili|データ取得不可',
    cache: 'Cached count|缓存数量|Total en caché|Total en cache|Totale in memoria|保存件数',
    verified: 'Verified count|已核实数量|Total verificado|Total vérifié|Totale verificato|確認済み件数',
    unknown: 'Unknown|未知|Sin datos|Inconnu|Ignoto|不明',
    question: 'What if the feed goes offline?|数据中断会怎样？|¿Y si se interrumpe el servicio?|Et si le flux s’interrompt ?|E se il flusso si interrompe?|配信が止まったら？',
    fictional: 'Fictional map|虚构地图|Mapa ficticio|Carte fictive|Mappa fittizia|架空の地図',
    zoom: 'Zoom map|缩放地图|Ampliar mapa|Agrandir la carte|Ingrandisci mappa|地図を拡大',
    lastArea: 'Last known area|上次预警范围|Última zona conocida|Dernière zone connue|Ultima area nota|直近の対象区域',
    flood: 'Flood warning|洪水预警|Aviso de inundación|Alerte de crue|Allerta alluvione|洪水警報',
    last: 'Last good check|上次成功获取|Última consulta válida|Dernier succès|Ultima verifica riuscita|最終取得',
    age: 'Data age|数据时长|Antigüedad|Ancienneté|Età dei dati|経過時間',
    min: 'min|分钟|min|min|min|分',
    stage0: 'Checked|已核实|Verificado|Vérifié|Verificato|確認済み',
    stage1: 'Warning|预警发布|Aviso|Alerte|Avviso|警報発表',
    stage2: 'Delayed|延迟|Retraso|Retard|Ritardo|遅延',
    stage3: 'Outage|中断|Fallo|Panne|Guasto|障害',
    stage4: 'Expired|已过期|Caducado|Expirée|Scaduto|期限切れ',
    stage5: 'Restored|已恢复|Restablecido|Rétabli|Ripristino|復旧',
    note0: 'A complete check confirms zero active warnings.|完整查询确认当前有效预警为零。|Una consulta completa confirma que no hay avisos activos.|Une vérification complète confirme l’absence d’alerte active.|Una verifica completa conferma che non ci sono avvisi attivi.|全件の取得に成功し、有効な警報は 0 件と確認できました。',
    note1: 'One flood warning is in effect until 08:20 UTC.|一条洪水预警生效，有效期至 08:20 UTC。|Un aviso de inundación está vigente hasta las 08:20 UTC.|Une alerte de crue est en vigueur jusqu’à 08:20 UTC.|Un avviso di piena è in vigore fino alle 08:20 UTC.|洪水警報が 1 件発表されました。期限は 08:20 UTC です。',
    note2: 'The last check is over 5 minutes old. The flood warning is still on file, but the total is unknown.|上次成功获取数据已超过 5 分钟。洪水预警仍在缓存中，当前总数未知。|Han pasado más de 5 minutos. El aviso de inundación sigue en caché, pero el total actual se desconoce.|Les données ont plus de 5 minutes. L’alerte de crue reste en cache, le total est inconnu.|I dati risalgono a oltre 5 minuti fa. Resta l’avviso di piena, ma il totale attuale è ignoto.|最終取得から 5 分を超えました。洪水警報は保存されていますが、現在の総数は不明です。',
    note3: 'The request timed out. The saved warning keeps its original expiry time of 08:20 UTC.|请求超时。已保存预警的到期时间仍为 08:20 UTC。|La consulta agotó el tiempo de espera. El aviso guardado sigue vigente hasta las 08:20 UTC según su fecha original.|La requête a expiré. L’échéance de l’alerte enregistrée reste fixée à 08:20 UTC.|La richiesta è scaduta. La scadenza originale dell’avviso resta alle 08:20 UTC.|応答がありません。保存済みの警報の期限は 08:20 UTC のままです。',
    note4: 'The flood warning expired. Without a new check, we can’t tell whether another warning replaced it.|洪水预警已过期。未能重新获取数据，无法确认是否有新预警。|El aviso de inundación caducó. Sin una nueva consulta no sabemos si otro lo sustituyó.|L’alerte de crue a expiré. Sans nouvelle vérification, on ignore si une autre l’a remplacée.|L’avviso di piena è scaduto. Senza una nuova verifica non sappiamo se sia stato sostituito.|洪水警報は期限切れです。再取得できないため、新しい警報の有無は不明です。',
    note5: 'A fresh check confirms zero warnings now. The outage period remains unknown.|最新查询确认当前预警为零。中断期间的情况仍不明确。|Una consulta confirma cero avisos ahora. Se desconoce qué ocurrió durante el corte.|Une vérification confirme zéro alerte maintenant. La période de panne reste incertaine.|Una nuova verifica conferma zero avvisi ora. Il periodo di interruzione resta incerto.|再取得に成功し、現在の警報は 0 件と確認できました。障害中の状況は不明です。'
  };

  function text(key, lang) {
    const variants = strings[key].split('|');
    return variants[languages.indexOf(lang)] || variants[0];
  }

  const figures = {
    play: '<path fill="currentColor" stroke="none" d="M5 3q0-1.6 1.6-.6l15 8.6q1.3 1 0 2l-15 8.6Q5 22.6 5 21Z"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    reset: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/>',
    lab: '<path d="M8 3h8m-6 0v6l-7 11q0 1 2 1h14q2 0 2-1L14 9V3M8 14q2 2 4 0t5 0"/>'
  };
  const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24">' + figures[key] + '</svg>';

  function mount(host, lang = 'en') {
    const t = key => text(key, lang);
    const el = document.createElement('section');
    el.className = 'mxl';
    el.setAttribute('aria-label', t('title'));
    const steps = events.map(({ at }, i) =>
      '<button type="button" data-index="' + i + '"><time>' + clock(at) + '</time><span>' +
      t('stage' + i) + '</span></button>').join('');
    // All interpolated text comes from the fixed local exercise.
    el.innerHTML =
      '<div class="mxl-header"><div><strong>' + icon('lab') + t('question') + '</strong><p>' + t('intro') + '</p></div>' +
      '<div class="mxl-controls"><button type="button" class="mxl-toggle"></button>' +
      '<button type="button" class="mxl-reset" aria-label="' + t('reset') + '" title="' + t('reset') + '">' + icon('reset') + '</button></div></div>' +
      '<div class="mxl-scene"><div class="mxl-map">' +
      '<div class="mxl-land" aria-hidden="true"><img src="assets/model-basin.svg" alt="" draggable="false">' +
      '<svg viewBox="0 0 910 480" preserveAspectRatio="none"><path d="M285 246 315 193 379 165 423 124 505 130 599 113 671 197 641 314 552 351 474 340 425 306 365 304Z"/></svg></div>' +
      '<b>Northbank Basin</b><small>' + t('fictional') + '</small><span></span>' +
      '<button type="button" aria-pressed="false" aria-label="'+t('zoom')+'">+</button></div>' +
      '<div class="mxl-live" role="status" aria-atomic="true">' +
      '<div class="mxl-row"><div class="mxl-feed"><strong></strong>' +
      '<svg aria-hidden="true" viewBox="0 0 188 32" preserveAspectRatio="none">' +
      '<path d="M2 17H21L26 9 33 28 41 4 48 17H62L68 13 74 17H90"/>' +
      '<path class="mxl-tail" d="M90 17H106L111 9 118 28 126 4 133 17H147L153 13 159 17H185"/>' +
      '<path class="mxl-gap" d="M90 17H185" stroke-dasharray="3 6"/>' +
      '<circle cx="90" cy="17" r="3.2"/></svg></div>' +
      '<div class="mxl-cache"><span>' + t('cache') + '</span><strong></strong></div>' +
      '<div class="mxl-verified"><span>' + t('verified') + '</span><strong></strong></div></div>' +
      '<div class="mxl-info"><time></time><div class="mxl-notes">' +
      events.map((_,i) => '<span aria-hidden="true">' + t('note' + i) + '</span>').join('') + '</div></div>' +
      '<div class="mxl-time"><span>' + t('last') + ' <b></b></span><span>' + t('age') + ' <b></b></span></div></div>' +
      '</div><div class="mxl-steps" role="group" aria-label="' + t('steps') + '">' + steps + '</div>';
    host.replaceChildren(el);

    const $ = selector => el.querySelector(selector);
    const toggle = $('.mxl-toggle');
    toggle.dataset.label = t('play');
    const controls = [...el.querySelectorAll('[data-index]')];
    const notes = [...el.querySelectorAll('.mxl-notes span')];
    const abort = new AbortController();
    const listen = (node, action, fn) => node.addEventListener(action, fn, { signal: abort.signal });
    const zoom=$('.mxl-map button');
    listen(zoom,'click',()=>{
      const enlarged=$('.mxl-map').classList.toggle('mxl-close');
      zoom.setAttribute('aria-pressed',String(enlarged));
      zoom.textContent=enlarged?'−':'+';
    });
    let index = 4, running = false, timer = null, firstPlay = true;
    function button() {
      const action = running ? 'pause' : firstPlay || !index || index === events.length - 1 ? 'play' : 'resume';
      toggle.innerHTML = icon(running ? 'pause' : 'play') + '<span>' + t(action) + '</span>';
    }
    function show(next) {
      index = next;
      const state = frame(index);
      el.dataset.health = state.health;
      // Once coverage lapses, only the last known extent can be drawn.
      el.dataset.coverage=state.count===null?'unknown':state.count?'warning':'clear';
      $('.mxl-map span').textContent=state.count===null
        ? t('lastArea')+(state.naiveCount===0?' · '+t('stage4'):'')
        : state.count?t('flood'):'';
      $('.mxl-feed strong').textContent = t(state.health);
      $('.mxl-cache strong').textContent = state.naiveCount;
      $('.mxl-verified strong').textContent = state.count === null ? t('unknown') : state.count;
      $('.mxl-info time').textContent = clock(state.now) + ' UTC';
      notes.forEach((note, i) => note.setAttribute('aria-hidden', String(i !== index)));
      $('.mxl-time span:first-child b').textContent = clock(state.good.at) + ' UTC';
      $('.mxl-time span:last-child b').textContent = state.age + ' ' + t('min');
      controls.forEach((node, i) => {
        if (i === index) node.setAttribute('aria-current', 'step');
        else node.removeAttribute('aria-current');
      });
      const number = $('.mxl-verified strong');
      number.getAnimations?.().forEach(a => a.cancel());
      if (number.animate && !document.documentElement.matches('.reduce-motion,.crisis-mode') &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        number.animate([{transform:'translateY(5px) scale(.94)',opacity:.55}, {transform:'none',opacity:1}],
          {duration:440,easing:'cubic-bezier(.18,1.75,.35,1)'});
      }
      button();
    }
    function pause() {
      clearInterval(timer);
      timer = null;
      running = false;
      button();
    }
    function select(next) {
      firstPlay = false;
      pause();
      show(next);
    }
    listen(toggle, 'click', () => {
      if (running) return pause();
      if (firstPlay || index === events.length - 1) show(0);
      firstPlay = false;
      running = true;
      button();
      timer = setInterval(() => {
        if (!el.isConnected) return destroy();
        show(index + 1);
        if (index === events.length - 1) pause();
      }, 4200);
    });
    listen($('.mxl-reset'), 'click', () => select(0));
    controls.forEach((node,i) => {
      listen(node, 'click', () => select(i));
      listen(node, 'keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: events.length - 1 }[e.key];
        if (!Number.isInteger(next)) return;
        e.preventDefault();
        e.stopPropagation();
        if (controls[next]) {
          select(next);
          controls[next].focus();
        }
      });
    });
    listen(document, 'visibilitychange', () => { if (document.hidden && running) pause(); });
    listen(window, 'pagehide', pause);
    function destroy() {
      clearInterval(timer);
      abort.abort();
      el.remove();
    }
    show(index);
    return destroy;
  }
  return Object.freeze({ mount, events, maxAge, clock, evaluate, frame, text });
});
