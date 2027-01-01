/* Forecasts are point estimates. Only a public inventory key may enter a shared URL. */
(function(root) {
  'use strict';
  const languages=['en','zh','es','fr','it','ja'];
  const words={
    explorer:'Model Explorer|模型探索|Explorar modelos|Explorer les modèles|Esplora modelli|モデルを探索',
    explorerDesc:'See how forecasts are calculated.|了解预报是如何计算的。|Descubre cómo se calculan los pronósticos.|Découvrez comment les prévisions sont calculées.|Scopri come si calcolano le previsioni.|予報の計算過程を確認できます。',
    trace:'How was this calculated?|如何计算？|¿Cómo se calculó?|Comment est-ce calculé ?|Come si calcola?|計算の仕組み',
    archive:'History|历史|Historial|Historique|Storico|履歴',
    charts:'Map|地图|Mapa|Carte|Mappa|地図',
    danger:'Risks|风险|Riesgos|Risques|Rischi|リスク',
    nav:'Predictions|预测|Pronósticos|Prévisions|Previsioni|予測',
    city:'Change city|切换城市|Cambiar ciudad|Changer de ville|Cambia città|都市を変更',
    search:'Find a city|搜索城市|Buscar ciudad|Chercher une ville|Cerca città|都市を検索',
    open:'Full outlook|完整预测|Ver pronóstico|Voir les prévisions|Vedi previsioni|詳しい予報',
    back:'Back to map|返回地图|Volver al mapa|Retour à la carte|Torna alla mappa|地図に戻る',
    reference:'Reference|参考点|Referencia|Repère|Riferimento|代表地点',
    near:'Near|附近|Cerca de|Près de|Vicino a|付近',
    now:'Next hour|下小时|Próxima hora|Prochaine heure|Prossima ora|次の1時間',
    day:'24 h periods|每24小时|Intervalos de 24 h|Par 24 h|Periodi di 24 h|24時間ごと',
    hourly:'Hourly|逐小时|Por hora|Par heure|Ogni ora|1時間ごと',
    details:'Details & ranges|详情与范围|Datos y rangos|Détails et plages|Dettagli e intervalli|詳細と範囲',
    map:'Forecast map|预报地图|Mapa de previsión|Carte météo|Mappa meteo|予報マップ',
    globe:'World|全球|Mundo|Monde|Mondo|世界',
    cn:'China|中国|China|Chine|Cina|中国',
    us:'U.S.|美国|EE. UU.|É.-U.|USA|米国',
    info:'Model estimates · Check official alerts|模型估算 · 请查看官方预警|Estimaciones · Ver alertas oficiales|Estimations · Voir les alertes officielles|Stime · Consulta gli avvisi ufficiali|モデル推定 · 公式警報を確認',
    risk:'Risk outlook|风险展望|Riesgos|Risques|Rischi|リスク予測',
    unknown:'Weather outlook|天气展望|Pronóstico|Météo|Meteo|天気予報',
    clear:'Clear|晴|Despejado|Dégagé|Sereno|晴れ',
    partly:'Partly cloudy|多云|Algo nublado|Éclaircies|Poco nuvoloso|晴れ時々曇り',
    cloudy:'Overcast|阴|Cubierto|Couvert|Coperto|曇り',
    fog:'Fog|雾|Niebla|Brouillard|Nebbia|霧',
    drizzle:'Drizzle|毛毛雨|Llovizna|Bruine|Pioviggine|霧雨',
    wet:'Rain|雨|Lluvia|Pluie|Pioggia|雨',
    showers:'Showers|阵雨|Chubascos|Averses|Rovesci|にわか雨',
    peak:'Max precip. chance|最大小时降水概率|Máx. precipitación (%)|Prob. précip. max.|Prob. precipit. max.|最大降水確率',
    next:'Later|后移|Siguiente|Suivant|Avanti|次へ',
    prev:'Earlier|前移|Anterior|Précédent|Indietro|前へ',
    model:'Model forecast|模型预报|Pronóstico del modelo|Prévision du modèle|Previsione del modello|モデル予報',
    live:'Current outlook|当前预报|Pronóstico actual|Prévisions actuelles|Previsioni attuali|最新の予報',
    prompt:'Select a place|选择地点|Elegir lugar|Choisir un lieu|Scegli località|地点を選択',
    paused:'3D unavailable · 2D map|3D不可用 · 二维地图|3D no disponible · Mapa 2D|3D indisponible · Carte 2D|3D non disponibile · Mappa 2D|3D利用不可 · 2D地図',
    layers:'Map area|地图区域|Zona del mapa|Zone de carte|Area mappa|地図の地域',
    station:'Forecast point|预报点|Punto previsto|Point de prévision|Punto di previsione|予報地点',
    summary:'Period summary|时段概览|Resumen del periodo|Bilan de la période|Riepilogo periodo|期間の概要',
    cityOfDay:'City of the day|今日关注城市|Ciudad del día|Ville du jour|Città del giorno|今日の注目都市',
    forecastSpotlight:'Forecast spotlight|预报关注城市|Ciudad en foco|Ville à suivre|Città in evidenza|注目の予報地点',
    selectedAt:'Selected|选出时间|Selección|Sélection|Selezione|選出日時',
    nearbyReports:'Reports within 300 km|300 公里内的报告|Informes a menos de 300 km|Rapports dans un rayon de 300 km|Segnalazioni entro 300 km|300 km 以内の報告',
    forecast24:'24 h model outlook|未来 24 小时模型预报|Pronóstico del modelo a 24 h|Prévisions du modèle sur 24 h|Previsione del modello a 24 h|24 時間のモデル予報',
    availableCity:'Selected from available 24 h forecasts.|从可用的 24 小时预报中选出。|Selección entre las previsiones disponibles a 24 h.|Sélection parmi les prévisions à 24 h disponibles.|Scelta tra le previsioni a 24 h disponibili.|利用可能な24時間予報から選択。',
    photoCredit:'City photo (cropped reference image)|城市照片（参考图，已裁剪）|Foto de la ciudad (referencia recortada)|Photo de la ville (image de référence recadrée)|Foto della città (immagine di riferimento ritagliata)|都市写真（参考画像・トリミング）',
    mapCredit:'Location map|位置地图|Mapa de ubicación|Carte de localisation|Mappa di localizzazione|位置地図',
    range:'High / low|最高 / 最低|Máx. / mín.|Max. / min.|Max / min|最高 / 最低',
    all:'All points|所有预报点|Todos los puntos|Tous les points|Tutti i punti|全地点',
    geo:'Places|地点|Lugares|Lieux|Località|地名',
    points:'Individual points only|仅代表各预报点|Solo puntos concretos|Points individuels|Solo singoli punti|各地点の予測',
    locate:'View outlook|查看预报|Ver previsión|Voir la météo|Vedi meteo|予報を表示'
  };
  const fc=()=>root.NDForecast, core=()=>root.NDForecastCore;
  const t=(l,k)=>words[k]?.split('|')[languages.indexOf(l)]||fc().translator(l)(k);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const utc=(value,l,opts={month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})=>
    new Intl.DateTimeFormat(l,{timeZone:'UTC',hourCycle:'h23',...opts}).format(value);
  const compactTime=value=>new Date(value).toISOString().slice(11,16);
  const atPoint=p=>p.lat.toFixed(2)+'°, '+p.lon.toFixed(2)+'°';
  const period=(h,l)=>h===168?t(l,'days'):h+' h';
  const validHours=h=>core().windows.includes(Number(h))?Number(h):24;
  const codeType=n=>n===0?'clear':n===1||n===2?'partly':n===3?'cloudy':
    [45,48].includes(n)?'fog':[51,53,55].includes(n)?'drizzle':[56,57,66,67].includes(n)?'ice':
    [61,63,65].includes(n)?'wet':[71,73,75,77,85,86].includes(n)?'snow':
    [80,81,82].includes(n)?'showers':[95,96,97,99].includes(n)?'storm':'unknown';
  function symbol(kind,night=false) {
    const sun=night?'<path fill="#e7f4ff" d="M42 40a20 20 0 0 1-17-30 19 19 0 1 0 17 30"/>':
      '<circle cx="32" cy="32" r="15" fill="#ffd17a"/><path d="M32 4v6m0 44v6M4 32h6m44 0h6M12 12l5 5m30 30 5 5m0-40-5 5M17 47l-5 5" stroke="#ffd17a" stroke-width="4"/>';
    const cloud='<path d="M16 43a11 11 0 1 1 1-22 17 17 0 0 1 32 4 9 9 0 1 1 1 18Z" fill="#e6f5ff"/><path d="M10 41q5-8 15-6 10-11 22-4 9-1 12 4-1 8-10 8H16Z" fill="#a2ccec"/>';
    return '<svg class="pred-symbol" viewBox="0 0 64 64" stroke-linecap="round" fill="none" aria-hidden="true">'+
      (kind==='unknown'?'<path d="M32 9v30a10 10 0 1 1-10 0V9a5 5 0 1 1 10 0M42 18h10m-10 9h6" stroke="currentColor" stroke-width="4"/>':
      kind==='clear'?sun:kind==='partly'?'<g transform="translate(21,-3) scale(.7)">'+sun+'</g><g transform="translate(0 15) scale(.86)">'+cloud+'</g>':
      cloud+(kind==='storm'?'<path fill="#ffd17a" d="m32 34-9 15h8l-4 14 17-20h-9l6-9Z"/>':
        kind==='fog'?'<path d="M12 49h34M22 57h32" stroke="#d6ecff" stroke-width="4"/>':
        kind==='ice'||kind==='snow'?'<path d="M16 53h1m14 4h1m14-4h1" stroke="#d6ecff" stroke-width="7"/>':
        kind==='cloudy'?'':'<path d="m19 49-3 7m16-7-4 11m17-11-3 7" stroke="#62dcff" stroke-width="4"/>'))+'</svg>';
  }
  function glyph(k) {
    const paths={
      network:'M6 6h1c5 0 5 6 10 6h1M6 18h1c5 0 5-6 10-6M6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM22 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
      rain:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z M9 15q0 3 3 3',
      gust:'M2 8h11a3 3 0 1 0-3-3 M2 12h17a2.5 2.5 0 1 0-2.5-2.5 M4 16h9a3 3 0 1 1-3 3',
      peak:'M6 9a4 4 0 0 0 0 8h12a4 4 0 0 0 0-8A6 6 0 0 0 6 9 M8 20l-1 2m7-2-1 2',
      range:'M6 20V4m-4 4 4-4 4 4m8-4v16m-4-4 4 4 4-4',
      place:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0 M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
      chart:'M3 4v16h18 M6 15l4-5 4 3 6-8',
      clock:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0 M12 6v6l4 2'
    };
    return '<svg class="pred-glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
  }
  // Select only the icon's day/night variant using the approximate solar hour angle.
  function darkAt(p,ms) {
    const d=new Date(ms), toRad=Math.PI/180;
    const day=(ms-Date.UTC(d.getUTCFullYear(),0,1))/86400000;
    const dec=23.44*toRad*Math.sin(2*Math.PI*(day-80)/365.25);
    const lat=p.lat*toRad, angle=(15*(d.getUTCHours()-12)+p.lon)*toRad;
    return Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(angle)<0;
  }
  let references={},cityHistory=[],lastPublic='',lastHours=24,selected=null,dispose=null;
  const inventory=async()=>{
    const [publication,doc]=await Promise.all([fc().publication().catch(()=>({points:[]})),
      fc().cached('forecast-places',()=>fc().json('assets/forecast-places.json'),86400000).catch(()=>null)]);
    if(doc?.points) references=doc.points;
    cityHistory=publication.featuredCities||[];
    return publication.points.filter(p=>core().validPoint(p)&&typeof p.id==='string');
  };
  function pointName(p,l) {
    if(!p) return '';
    if(l==='zh'&&p.id?.startsWith('cn:'))return root.__modules?.districts?.getCityGeo(p.id.slice(3))?.name||p.name;
    const near=references[p.id]?.[0];
    if(/^us:[A-Z]{2}$/.test(p.id)&&near) return p.name+' · '+(l==='ja'?near+'付近':l==='zh'?near+'附近':t(l,'near')+' '+near);
    return p.name;
  }
  // A few Natural Earth features have no two-letter code. Map those
  // features to a named city without treating the shared '-99' as a place.
  function areaKey(name,iso) {
    if(/^[A-Z]{2}$/.test(iso))return 'iso:'+iso;
    const other=new Map([['France','iso:FR'],['Norway','iso:NO'],['Taiwan','iso:TW'],
      ['Kosovo','iso:XK'],['Northern Cyprus','area:famagusta'],['Somaliland','area:hargeysa']]);
    return other.get(name)||'';
  }
  function resolve(key,points) {
    if(typeof key==='object'&&key) {
      if(key.id) return points.find(p=>p.id===key.id)||key;
      return key;
    }
    const existing=points.find(p=>p.id===key);
    if(existing)return existing;
    const v=Object.hasOwn(references,key)?references[key]:null;
    if(!v)return null;
    const [name,lat,lon]=v;
    const match=points.find(p=>Math.abs(p.lat-lat)<.14&&Math.abs(p.lon-lon)<.14&&
      (p.name.split(',')[0]===name||p.name.normalize('NFD').replace(/\p{M}/gu,'')===name));
    if(match)return match;
    // Don't attach a state model ID to a different city when the public file is missing.
    return {id:/^(jp|iso|area):/.test(key)?key:undefined,lat,lon,name};
  }
  const publicKey=id=>/^(?:world:[\w-]+|us:[A-Z]{2}(?::[\w-]+)?|cn:\d{6}|jp:\d{2}|iso:[A-Z]{2}|area:(?:hargeysa|famagusta))$/.test(id||'')?id:'';
  function url(id,hours) {
    const q=new URLSearchParams();
    if(publicKey(id))q.set('place',id);
    if(hours!==24)q.set('hours',hours);
    return '#/predictions'+(q.size?'?'+q:'');
  }
  // Only the public place key goes in a URL. On-demand city coordinates remain in memory.
  let captured=null;
  function explorerURL(mode,id,key,date) {
    const q=new URLSearchParams({explore:mode});
    if(publicKey(id))q.set('place',id);
    if(key)q.set('key',key);
    if(date)q.set('date',date);
    return '#/predictions?'+q;
  }
  function explorerLink(l,home=false) {
    return '<a class="mx-entry'+(home?' mx-home':'')+'" href="'+explorerURL('guide')+'">'+glyph('network')+esc(t(l,'explorer'))+' <span aria-hidden="true">↗</span></a>';
  }
  function featuredExplorerLink(l) {
    return '<a class="mx-entry pred-explorer-link" href="'+explorerURL('guide')+'" aria-labelledby="predExplorerTitle" aria-describedby="predExplorerDesc">'+
      '<span class="pred-explorer-icon">'+glyph('network')+'</span><span class="pred-explorer-copy">'+
      '<strong id="predExplorerTitle">'+esc(t(l,'explorer'))+'</strong><small id="predExplorerDesc">'+esc(t(l,'explorerDesc'))+'</small></span>'+
      '<span class="pred-explorer-arrow" aria-hidden="true">→</span></a>';
  }
  function traceLink(l,point,key,date) {
    return '<a class="mx-trace" href="'+esc(explorerURL(date?'replay':'live',point.id,key,date))+'">'+
      (date?esc(date.slice(5))+' ↗':glyph('network')+esc(t(l,'trace'))+' →')+'</a>';
  }
  function capture(point,bundle,mix,input,extra) {
    captured={point,bundle,mix,input,extra};
  }
  function link(a,p,h,focus=false,featured=false) {
    a.href=url(p?.id,h);
    a.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      selected={p,h,focus,featured};
    };
  }
  const featuredCity=(points,rows=root.NDHomeMonitors?.currentReports?.()||[],now=Date.now())=>
    root.NDCityOfDay.select(points,root.navigator?.onLine===false?[]:rows,cityHistory,now);
  function featuredReasons(city,l) {
    if(!city)return [];
    const sources=[city.gdacs?'GDACS '+city.gdacs:'',city.usgs?'USGS '+city.usgs:''].filter(Boolean);
    const facts=[];
    if(sources.length)facts.push(t(l,'nearbyReports')+' · '+sources.join(' · '));
    if(city.weather)facts.push(t(l,'forecast24')+' · '+t(l,city.weather[0])+
      (city.weather[1]?' '+city.weather[1]:'')+' · Open-Meteo');
    if(!facts.length)facts.push(t(l,'availableCity'));
    if(city.selectedAt)facts.push(t(l,'selectedAt')+' '+utc(city.selectedAt,l)+' UTC');
    return facts;
  }
  const firstSaved=()=>root.ndwPlaces?.mapPlaces('global')?.[0];
  function home(host,l) {
    let previous;
    const refresh=()=>{
      const p=firstSaved();
      const key=p?{...p,id:p.id.replace(/^(cn|us)-/,'$1:')}:lastPublic;
      const signature=JSON.stringify([key,lastHours]);
      if(signature===previous){host.recheck?.();return;}
      previous=signature;
      compact(host,l,key,lastHours,'',!p&&!lastPublic);
    };
    host.chooseSaved=id=>{
      const p=root.ndwPlaces.mapPlaces('global').find(p=>p.id===id);
      if(!p)return;
      const place={...p,id:p.id.replace(/^(cn|us)-/,'$1:')};
      selected={p:place,h:lastHours};
      root.location.hash=url(place.id,lastHours);
    };
    host.refreshSaved=refresh;
    refresh();
  }
  function compact(host,l,key,h=lastHours,area='',featured=false) {
    if(!host)return;
    const hours=validHours(h||lastHours);
    const token=host.predToken=Symbol();
    const modelLabel=root.NDAlertVisuals.kindBadge('model',l);
    const anonymous=!key&&!area&&!featured;
    host.featuredRecheck=null;
    host.classList.add('pred-compact');
    if(anonymous){
      host.innerHTML='<div class="pred-mini-title">'+modelLabel+'<small>'+glyph('place')+t(l,'live')+'</small><b>'+t(l,'prompt')+'</b></div>'+
        '<div class="pred-mini-actions"><a class="pred-open">'+t(l,'nav')+' →</a></div>';
      link(host.querySelector('.pred-open'),null,hours,true);
      host.recheck=null;
      return;
    }
    if(host.id!=='homeForecast'||!host.querySelector('.pred-open')) {
      host.innerHTML='<div class="pred-mini-title">'+modelLabel+'<span role="status">'+t(l,'waiting')+'</span></div>';
    }
    const render=async()=>{
      const pts=await inventory();
      if(host.predToken!==token||!host.isConnected)return;
      const now=Date.now(), city=featured?featuredCity(pts,undefined,now):null;
      const p=featured?city?.point:resolve(key,pts),r=p&&core().summarize(p,hours,now);
      const name=p?pointName(p,l):area||t(l,'prompt');
      const shown=area&&area!==name&&p?area+' · ':'';
      const spotlight=featured?t(l,city?.selectedAt?'cityOfDay':'forecastSpotlight'):'';
      const kind=r?codeType(r.rows[0][4]):'unknown';
      if (host.id==='homeForecast') {
        host.dataset.sky = r ? (darkAt(p,r.from+core().hour)?'night':'day') : 'unknown';
        host.dataset.weather = kind;
        const glimpse = host.closest('.main-landing')?.querySelector('.hero-outlook');
        if(glimpse) {
          // Never label the sample city as the visitor's location.
          glimpse.hidden = !r;
          if(r) {
            const hour = r.from + core().hour;
            glimpse.innerHTML = symbol(kind,darkAt(p,hour)) + '<span>' +
              esc((spotlight?spotlight+' · ':shown)+name) + ' · <b>' + Math.round(r.rows[0][0]) + '°C</b></span>' +
              '<small>' + esc(t(l,'nav')) + ' · ' + compactTime(hour) + ' UTC ↓</small>';
            glimpse.title = 'Open-Meteo · '+utc(p.at,l)+' UTC';
          }
        }
      }
      const info=r?symbol(kind,darkAt(p,r.from+core().hour))+
        '<div><strong>'+Math.round(r.rows[0][0])+'°C</strong> '+t(l,kind)+'<small>'+t(l,'now')+' · '+compactTime(r.from+core().hour)+' UTC</small></div>':'';
      const cityArt=featured&&p&&host.id==='homeForecast';
      const markup=(cityArt?cityPicture(p):r&&host.id==='homeForecast'?landscape():'')+'<div class="pred-mini-title">'+modelLabel+'<small>'+glyph('place')+(spotlight||t(l,'live'))+(p?' · '+t(l,'reference'):'')+'</small><b>'+esc(shown+name)+'</b>'+
        featuredReasons(city,l).map(reason=>'<small class="pred-city-reason">'+esc(reason)+'</small>').join('')+
        (r?'<small>Open-Meteo · '+utc(p.at,l)+' UTC</small>':p?'<small>'+atPoint(p)+' · '+(p.at?t(l,'fail'):t(l,'model'))+'</small>':featured?'<small>'+t(l,'fail')+'</small>':'')+'</div>'+
        (r?'<div class="pred-mini-now">'+info+'</div><div class="pred-mini-range"><b>'+r.high+'° / '+r.low+'°</b><small>'+period(hours,l)+' · '+r.rain+' mm</small></div>':'')+
        '<div class="pred-mini-actions"><a class="pred-open">'+esc(r?t(l,'open'):p?t(l,'load'):t(l,'search'))+' →</a>'+
        (p?'<a class="pred-other">'+t(l,'city')+'</a>':'')+(host.id==='homeForecast'?explorerLink(l,true):'')+'</div>'+
        (cityArt?'<small class="pred-city-credit">'+t(l,'mapCredit')+' · '+esc(atPoint(p))+'</small>':'');
      const updateArt=()=>{if(cityArt)loadCityPhoto(host,p,l,token);};
      if(host.predText===markup&&host.querySelector('.pred-open')){updateArt();return;}
      const focused=host.contains(document.activeElement)?document.activeElement:null;
      const focus=focused?.matches('.pred-open,.pred-other,.mx-entry')?'.'+focused.classList[0]:focused?.closest('.pred-city-credit')?'.pred-open':'';
      host.predText=markup;
      host.innerHTML=markup;
      link(host.querySelector('.pred-open'),p,hours,!p,featured);
      if(p)link(host.querySelector('.pred-other'),p,hours,true,featured);
      if(focus)(host.querySelector(focus)||host.querySelector('.pred-open')).focus({preventScroll:true});
      updateArt();
    };
    host.recheck=render;
    if(featured)host.featuredRecheck=render;
    render();
  }
  async function historyPoint(host,l,source,key,name) {
    if(!host)return;
    if(source==='us'||source==='ipaws')return compact(host,l,'us:'+key);
    if(source==='china')return compact(host,l,'cn:'+key,lastHours,name);
    let area;
    try {
      const world=await borders();
      const names=new Intl.DisplayNames([l],{type:'region'});
      area=world.features.map(f=>f.properties).find(p=>{
        const code=areaKey(p.name,p.iso2).split(':')[1];
        return p.name===name||(/^[A-Z]{2}$/.test(code)&&names.of(code)===name);
      });
    } catch {}
    compact(host,l,area?areaKey(area.name,area.iso2):'',lastHours,name);
  }
  // The first sample is the end of the first forecast interval. In seven-day
  // mode each column covers a consecutive 24 hours, not a partial calendar day.
  function timeline(r,l) {
    const daily=r.rows.length===168, stride=daily?24:1;
    const items=[];
    for(let i=0;i<r.rows.length;i+=stride) {
      const rows=r.rows.slice(i,i+stride), at=r.from+(daily?i:i+1)*core().hour;
      const high=Math.max(...rows.map(v=>v[0])),low=Math.min(...rows.map(v=>v[0]));
      const prob=rows.every(v=>Number.isFinite(v[3])&&v[3]>=0&&v[3]<=100)?Math.max(...rows.map(v=>v[3])):null;
      const kinds=rows.map(v=>codeType(v[4]));
      const mode=new Map();
      for(const k of kinds)mode.set(k,1+(mode.get(k)||0));
      const kind=[...mode].sort((a,b)=>b[1]-a[1])[0][0];
      items.push({at,kind,high,low,prob});
    }
    const y=v=>42-32*(v-r.low)/(r.high-r.low||1);
    const trace=items.map(({high},i)=>[i*90+45,y(high)]);
    // Straight segments keep the line between the actual samples.
    const line=trace.map(v=>v.join(',')).join(' ');
    const width=90*items.length;
    const label=daily?t(l,'day')+' · '+compactTime(r.from):t(l,'hourly');
    return '<section class="pred-hours"><div class="pred-section"><h3>'+glyph('clock')+label+' <small>UTC</small></h3>'+
      '<div><button type="button" data-shift="-1" aria-label="'+t(l,'prev')+'">‹</button><button type="button" data-shift="1" aria-label="'+t(l,'next')+'">›</button></div></div>'+
      '<div class="pred-scroll" tabindex="0" role="region" aria-label="'+label+'"><div class="pred-series" style="--n:'+items.length+'">'+
      '<svg class="pred-line" aria-hidden="true" viewBox="0 0 '+width+' 55" preserveAspectRatio="none"><defs><linearGradient id="predArea" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>'+
      '<polygon fill="url(#predArea)" points="45,55 '+line+' '+(width-45)+',55"/><polyline fill="none" stroke="currentColor" stroke-width="2" points="'+line+'"/>'+
      trace.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.7" fill="currentColor" stroke="var(--card-solid)" stroke-width="1.5"/>').join('')+'</svg>'+
      items.map(({at,kind,high,low,prob},i)=>{
        const day=utc(at,l,{month:'short',day:'numeric'}), stamp=daily?day:compactTime(at);
        const range=daily?Math.round(high)+'° / '+Math.round(low)+'°':high+'°C';
        const details=[utc(at,l)+' UTC',t(l,kind),range,prob===null?'':t(l,daily?'peak':'hourlyChance')+' '+prob+'%'].filter(Boolean).join(' · ');
        return '<button type="button" class="pred-sample" aria-label="'+esc(details)+'" title="'+esc(details)+'" data-at="'+i+'" aria-pressed="'+(i===0)+'">'+
          '<span>'+stamp+'</span>'+symbol(kind,!daily&&darkAt(r,at))+'<b>'+range+'</b>'+
          '<small>'+glyph('rain')+(prob===null?'—':prob+'%')+'</small></button>';
      }).join('')+'</div></div><output></output></section>';
  }
  function landscape() {
    return '<svg class="pred-land" viewBox="0 0 750 230" preserveAspectRatio="none" aria-hidden="true">'+
      '<path d="M0 187Q145 207 281 151T489 120Q602 144 750 30V230H0" fill="#6bafd5" opacity=".16"/>'+
      '<path d="M0 206Q160 191 270 170C465 105 460 215 646 117L750 73V230H0" fill="#60bfda" opacity=".19"/>'+
      '<path d="M0 218Q175 225 318 176C455 130 453 246 750 125V230H0" fill="#132d4d" opacity=".53"/>'+
      Array.from({length:9},(_,i)=>'<path d="M0 '+(237+i*3)+'Q195 '+(235+i*2)+' 300 '+(176+i*5)+'C480 '+(87+i*11)+' 481 '+(270+i*3)+' 750 '+(99+i*10)+'" fill="none" stroke="#85edde" stroke-opacity=".18"/>').join('')+'</svg>';
  }
  function cityPicture(p) {
    const x=p.lon+180,y=90-p.lat,w=45,h=30,left=x-w*.5,top=Math.min(180-h,Math.max(0,y-h*.5));
    const wraps=[0,...(left<0?[-360]:left+w>360?[360]:[])];
    return '<div class="pred-city-picture" aria-hidden="true"><svg class="pred-land pred-city-map" viewBox="'+[left,top,w,h].join(' ')+'" preserveAspectRatio="xMidYMid slice">'+
      wraps.map(offset=>'<image href="assets/world-satellite.webp" x="'+offset+'" width="360" height="180" preserveAspectRatio="none"/>').join('')+
      '<circle cx="'+x+'" cy="'+y+'" r="1.1" fill="none" stroke="#9de8ff" stroke-width=".12"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r=".35" fill="#c5f3ff" stroke="#12384f" stroke-width=".10"/></svg><img alt="" decoding="async"></div>';
  }
  async function loadCityPhoto(host,p,l,token) {
    const art=host.querySelector('.pred-city-picture'), credit=host.querySelector('.pred-city-credit');
    const img=art?.querySelector('img');
    if(!img||!credit)return;
    const doc=await fc().cached('featured-city-photo',()=>fc().json('public-data/featured-city-photo.json').catch(()=>null),core().hour/4);
    if(!art.isConnected||host.predToken!==token)return;
    const photo=root.NDCityOfDay.photoFor(doc,p.id);
    const reset=()=>{
      art.classList.remove('has-photo');
      img.removeAttribute('src');
      credit.textContent=t(l,'mapCredit')+' · '+atPoint(p);
    };
    if(!photo){reset();return;}
    const src='data:image/jpeg;base64,'+photo.jpeg;
    if(img.getAttribute('src')===src)return;
    img.src=src;
    try {await img.decode();}catch{if(art.isConnected&&img.getAttribute('src')===src)reset();return;}
    if(!art.isConnected||img.getAttribute('src')!==src)return;
    art.classList.add('has-photo');
    const creditLink=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
    credit.innerHTML=esc(t(l,'photoCredit'))+' · '+creditLink(photo.source,photo.credit)+' · '+creditLink(photo.licenseUrl,photo.license);
  }
  function overview(p,h,l,details) {
    const r=core().summarize(p,h);
    if(!r)return details;
    const kind=codeType(r.rows[0][4]), at=r.from+core().hour;
    const metrics=[['range',r.high+'° / '+r.low+'°'],['rain',r.rain+' mm'],['gust',r.gust+' km/h'],['peak',r.chance===null?'—':r.chance+'%']];
    return '<div class="pred-overview"><section class="pred-sky" data-weather="'+kind+'" data-sky="'+(darkAt(p,at)?'night':'day')+'">'+landscape()+
      '<div class="pred-point"><div><span>'+glyph('place')+t(l,'reference')+' · '+atPoint(p)+'</span><h2>'+esc(p.name)+'</h2></div>'+
      '<a data-change href="#/predictions">'+t(l,'city')+' →</a></div>'+
      '<div class="pred-temp">'+symbol(kind,darkAt(p,at))+'<strong>'+Math.round(r.rows[0][0])+'<sup>°C</sup></strong><div><b>'+t(l,kind)+'</b><span>'+t(l,'now')+' · '+compactTime(at)+' UTC</span></div></div>'+
      '<div class="pred-credit"><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo →</a> · '+t(l,'fetched')+' '+utc(r.at,l)+' UTC</div></section>'+
      '<section class="pred-summary"><div class="pred-section"><h3>'+glyph('chart')+t(l,'summary')+'</h3><b>'+period(h,l)+'</b></div>'+
      '<div class="pred-metrics">'+metrics.map(([k,v])=>'<div><span>'+glyph(k)+t(l,k)+'</span><b>'+v+'</b></div>').join('')+'</div>'+
      '<small>'+utc(r.from,l)+' → '+utc(r.to,l)+' UTC</small></section></div>'+
      timeline(r,l)+'<details class="pred-details"><summary>'+t(l,'details')+' · '+period(h,l)+'</summary>'+details+'</details>';
  }
  function wireTimeline(host) {
    const strip=host.querySelector('.pred-scroll');
    if(!strip||strip.dataset.ready)return;
    strip.dataset.ready='1';
    const section=strip.parentElement;
    const arrows=section.querySelectorAll('[data-shift]');
    const update=()=>{
      const max=strip.scrollWidth-strip.clientWidth;
      arrows.forEach((a,i)=>{a.hidden=max<2;a.disabled=i?strip.scrollLeft>=max-2:strip.scrollLeft<2;});
    };
    arrows.forEach(a=>a.onclick=()=>strip.scrollBy({left:Number(a.dataset.shift)*strip.clientWidth*.76,behavior:motion()?'smooth':'instant'}));
    strip.onscroll=update;
    const select=b=>{
      if(!b)return;
      for(const sample of strip.querySelectorAll('.pred-sample'))sample.setAttribute('aria-pressed',String(b===sample));
      section.querySelector('output').textContent=b.title;
    };
    strip.onclick=e=>select(e.target.closest('button'));
    strip.onfocusin=e=>select(e.target.closest('button'));
    strip.onpointerover=e=>{if(e.pointerType==='mouse')select(e.target.closest('button'));};
    strip.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      const b=e.target.closest('button');
      if(!b)return;
      e.preventDefault();
      const next=e.key==='ArrowLeft'?b.previousElementSibling:b.nextElementSibling;
      if(next?.matches('button'))next.focus();
    };
    select(strip.querySelector('button'));
    requestAnimationFrame(update);
    return update;
  }
  const motion=()=>!document.documentElement.matches('.reduce-motion,.crisis-mode') && !root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const borders=()=>fc().cached('boundaries',()=>fc().json('assets/world-countries.geojson'));
  function cleanup() {
    dispose?.();
    dispose=null;
  }
  function render(host,l,params={},back='') {
    cleanup();
    const pending=selected;
    selected=null;
    const key=publicKey(params.place)||(pending?pending.p?.id||'':lastPublic);
    const hours=validHours(params.hours||(params.place?24:pending?.h||lastHours));
    if(params.explore && root.NDModelExplorer) {
      dispose=root.NDModelExplorer.mount(host,l,params,{
        captured:params.explore==='live' && captured && publicKey(captured.point.id)===publicKey(params.place)?captured:null,
        back:url(key,hours),returnTo:id=>url(id,hours),pointName,publicKey,esc
      });
      return;
    }
    const tr=k=>t(l,k);
    root.NDCore.setTitle(tr('nav'));
    host.innerHTML='<section class="pred-page container">'+
      '<header class="pred-title"><div class="pred-heading"><h1>'+tr('nav')+'</h1><div class="pred-title-meta"><span class="pred-trust">'+root.NDAlertVisuals.icon('model')+tr('info')+'</span>'+
      (back?'<a class="pred-back" href="'+esc(back)+'">← '+tr('back')+'</a>':'')+'</div></div>'+
      featuredExplorerLink(l)+'</header>'+
      '<section id="predictionForecast"><p role="status">'+tr('waiting')+'</p></section>'+
      '<section id="predictionHazards"></section>'+
      '<section id="predictionMap" class="fc"></section><section id="forecastSkill"></section>'+
      '<small class="pred-sources">'+tr('geo')+' · <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · Natural Earth</small></section>';
    const panel=host.querySelector('#predictionForecast'),map=host.querySelector('#predictionMap');
    const controller=new AbortController();
    const hazards=root.NDDisasterOutlook?.mount(host.querySelector('#predictionHazards'),l,controller.signal);
    let view=null,resizeTimeline;
    const observer=new MutationObserver(()=>{
      const update=wireTimeline(panel);
      if(update)resizeTimeline=update;
    });
    dispose=()=>{
      controller.abort();
      observer.disconnect();
      view?.destroy();
      panel.fcInstance=null;
    };
    root.addEventListener('resize',()=>resizeTimeline?.(),{signal:controller.signal});
    fc().performancePanel(host.querySelector('#forecastSkill'),l);
    inventory().then(points=>{
      if(controller.signal.aborted||!panel.isConnected)return;
      const point=resolve(key,points)||(core().validPoint(pending?.p)?pending.p:null);
      const defaultCity=!key&&!point&&!firstSaved()?featuredCity(points):null;
      let automaticId=pending?.featured?pending.p?.id:defaultCity?.point.id;
      const toSearch=()=>{
        const input=panel.querySelector('input[type="search"]');
        input.focus({preventScroll:true});
        input.scrollIntoView({block:'center',behavior:motion()?'smooth':'instant'});
      };
      const changed=(p,h)=>{
        if(controller.signal.aborted)return;
        lastHours=h;
        const id=publicKey(p?.id);
        if(id!==automaticId)automaticId=null;
        lastPublic=id===automaticId?'':id;
        if(root.location.hash.startsWith('#/predictions')&&!new URLSearchParams(root.location.hash.split('?')[1]).has('explore')) {
          const hash=url(id,h);
          if(hash!==root.location.hash)history.replaceState(history.state,'',hash);
        }
        view?.update(p,h);
        hazards?.update(p);
      };
      fc().mount(panel,l,'',key,null,{hub:true,point,hours,defaultId:defaultCity?.point.id,overview,changed,label:p=>pointName(p,l)});
      const search=panel.querySelector('input[type=search]');
      search.placeholder=tr('search');
      panel.querySelector('.fc-head>div').innerHTML='<h2>'+tr('title')+'</h2>';
      const jump=document.createElement('nav');
      jump.className='pred-jump';
      jump.setAttribute('aria-label',tr('nav'));
      const jumpTo=target=>{
        if(!target||target.hidden)return;
        const control=target.querySelector('button,summary,select');
        control?.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:motion()?'smooth':'instant'});
      };
      for(const [name,target,icon] of [['risk','.wx-panel','chart'],['map','#predictionMap','place'],['hazards','#predictionHazards','chart'],['history','#forecastSkill','clock']]){
        const button=document.createElement('button');
        button.type='button';
        button.innerHTML=glyph(icon)+(name==='hazards'?root.NDDisasterOutlook.text(l,'title'):name==='risk'?tr('danger')+' · 24 h':name==='history'?tr('archive'):tr('charts'));
        button.onclick=()=>{
          if(name==='risk')panel.querySelector('[data-hours="24"]').click();
          jumpTo(host.querySelector(target));
        };
        jump.append(button);
      }
      host.querySelector('.pred-title').append(jump);
      const output=panel.querySelector('.fc-output');
      panel.querySelector('.wx-panel').before(output);
      observer.observe(output,{childList:true});
      panel.addEventListener('click',e=>{
        if(e.target.closest('[data-change]')) {e.preventDefault();toSearch();}
      });
      if(pending?.focus)toSearch();
      view=mapView(map,l,points,hours,p=>{
        panel.selectPoint(p);
        panel.scrollIntoView({block:'start',behavior:motion()?'smooth':'instant'});
      });
    });
  }
  function mapView(el,l,points,hours,pick) {
    const tr=k=>t(l,k), symbols=root.NDHazardMarkers;
    const units={rain:'mm',gust:'km/h',high:'°C',low:'°C'};
    let scope='world',metric='rain',current=null,earth=null,world=null,markers=[];
    let alive=true,ready=false,view={};
    const list=items=>items.map(([id,text])=>'<button type="button" data-scope="'+id+'" aria-pressed="'+(scope===id)+'">'+text+'</button>').join('');
    el.innerHTML='<div class="pred-section"><h2>'+tr('map')+'</h2><div class="fc-tabs" role="group" aria-label="'+tr('layers')+'">'+
      list([['world',tr('globe')+' 2D'],['earth','3D'],['cn',tr('cn')],['us',tr('us')]])+'</div></div>'+
      '<div class="pred-map-controls"><select data-metric aria-label="'+tr('map')+'">'+
      Object.entries(units).map(([m,u])=>'<option value="'+m+'">'+tr(m)+' · '+u+'</option>').join('')+
      '</select><select data-map-point aria-label="'+tr('station')+'"></select><span class="pred-scale"></span></div>'+
      '<div class="pred-map-value" role="status"></div><div class="pred-canvas"></div><small class="pred-map-credit"></small><div class="pred-rank"></div>';
    const canvas=el.querySelector('.pred-canvas'), info=el.querySelector('.pred-map-value');
    const picker=el.querySelector('[data-map-point]'), range=el.querySelector('.pred-scale');
    const label=p=>pointName(p,l);
    function dispatch(id) {
      const p=points.find(p=>p.id===id);
      if(p)pick(p);
    }
    function sample(row,group) {
      if(group?.length>1) symbols.picker(group,l,row=>dispatch(row.id));
      else dispatch(row.id);
    }
    function draw(ctx,rows) {
      const groups=symbols.group(rows,19);
      ctx.save();
      for(const {x,y,rows:[p]} of groups) {
        ctx.beginPath();
        ctx.arc(x,y,6,0,2*Math.PI);
        ctx.fillStyle=p.tint;
        ctx.fill();
        ctx.strokeStyle=p.id===current?.id?'white':'#0d2633';
        ctx.lineWidth=2;
        ctx.stroke();
      }
      ctx.restore();
      return groups;
    }
    function stop(){earth?.destroy();earth=null;}
    function fallback(){
      if(!alive||scope!=='earth')return;
      change('world');
      info.textContent=tr('paused');
    }
    async function globe() {
      if(earth) {earth.setSamples(markers);return;}
      if(canvas.querySelector('.hazard-globe'))return;
      canvas.innerHTML='<div class="hazard-globe"></div>';
      const host=canvas.firstChild;
      try {
        if(!root.THREE)await root.NDCore.loadScript('js/three.min.js?v=20261114n',{check:()=>!!root.THREE,timeout:15000});
        if(!alive||!host.isConnected||scope!=='earth')return;
        earth=root.NDHazardGlobe.mount(host,{countries:world,lang:l,lat:current?.lat,lon:current?.lon,...view,
          samples:markers,drawSamples:draw,onSample:sample,onView:v=>{view=v;},onFailure:fallback,
          onCountry(name){
            const iso=world.features.find(f=>f.properties.name===name)?.properties.iso2;
            const p=resolve(areaKey(name,iso),points);
            if(p)pick(p);
          }});
        if(!earth)fallback();
      } catch {if(host.isConnected)fallback();}
    }
    let land='';
    function flatWorld() {
      if(!land)land=world.features.map(f=>{
        const geo=f.geometry;
        const polys=geo.type==='MultiPolygon'?geo.coordinates:[geo.coordinates];
        const path=polys.flatMap(p=>p.map(r=>'M'+r.map(([x,y])=>[(x*3+540).toFixed(1),(270-y*3).toFixed(1)].join(',')).join(' ')+'Z')).join('');
        return '<path fill-rule="evenodd" data-iso="'+esc(areaKey(f.properties.name,f.properties.iso2))+'" d="'+path+'"/>';
      }).join('');
      if(!canvas.querySelector('svg'))canvas.innerHTML='<svg class="pred-world" viewBox="0 0 1080 540" aria-label="'+tr('map')+'">'+land+'<g></g></svg>';
      canvas.querySelector('g').innerHTML=markers.slice().sort((a,b)=>Number(a.id===current?.id)-Number(b.id===current?.id)).map(p=>
        '<circle cx="'+(540+3*p.lon)+'" cy="'+(270-3*p.lat)+'" r="'+(p.id===current?.id?8:5)+'" fill="'+p.tint+'" stroke="'+(p.id===current?.id?'white':'#071b29')+'" stroke-width="1.6" data-ref="'+esc(p.id)+'"><title>'+esc(p.label)+'</title></circle>').join('');
    }
    function paint() {
      if(!alive||!ready)return;
      const rows=points.filter(p=>scope==='world'||scope==='earth'||p.id.startsWith(scope+':')).map(p=>core().summarize(p,hours)).filter(Boolean);
      picker.innerHTML='<option value="">'+tr('places')+' · '+rows.length+'</option>'+rows.slice().sort((a,b)=>label(a).localeCompare(label(b),l)).map(p=>
        '<option value="'+esc(p.id)+'">'+esc(label(p))+' · '+p[metric]+' '+units[metric]+'</option>').join('');
      picker.value=rows.some(p=>p.id===current?.id)?current.id:'';
      const credit=el.querySelector('.pred-map-credit'), rank=el.querySelector('.pred-rank');
      const expanded=rank.querySelector('details')?.open;
      rank.innerHTML='';
      range.textContent='';
      if(!rows.length||!world) {
        stop();
        canvas.replaceChildren();
        info.textContent=tr('fail');
        credit.textContent='';
        return;
      }
      const lo=Math.min(...rows.map(p=>p[metric])),hi=Math.max(...rows.map(p=>p[metric]));
      range.innerHTML=lo+' <i></i> '+hi+' '+units[metric];
      markers=rows.map(p=>({...p,source:'Open-Meteo',kind:'forecast',type:'forecast',key:'forecast:'+p.id,
        label:label(p)+' · '+tr(metric)+' · '+p[metric]+' '+units[metric],groupLabel:tr('map'),timeLabel:tr('fetched'),
        tint:'hsl('+(185+93*(p[metric]-lo)/(hi-lo||1))+',95%,72%)'}));
      const active=markers.find(p=>p.id===current?.id);
      info.textContent=active?.label||tr('coverage');
      credit.textContent='Open-Meteo · '+tr('fetched')+' '+utc(Math.min(...rows.map(p=>p.at)),l)+' UTC · '+period(hours,l)+' · '+tr('points');
      if(scope==='earth')globe();
      else if(scope==='world')flatWorld();
      else {
        const country=world.features.find(f=>f.properties.iso2===scope.toUpperCase())?.geometry;
        canvas.innerHTML=fc().regionalMap(country,rows,scope,metric,label,tr,current?.id);
        const regionalScale=canvas.querySelector('.fc-scale span');
        if(regionalScale)range.replaceChildren(...regionalScale.childNodes);
        canvas.querySelector('.fc-mini>div.fc-scale')?.remove();
        canvas.querySelector('.fc-map-value')?.remove();
        canvas.querySelector('.fc-mini>small')?.remove();
        const order=metric==='low'?1:-1;
        rank.innerHTML='<details'+(expanded?' open':'')+'><summary>'+tr('places')+' · '+tr(metric)+'</summary><div class="fc-leaders">'+
          rows.slice().sort((a,b)=>order*(a[metric]-b[metric])).slice(0,5).map(p=>'<button type="button" data-ref="'+esc(p.id)+'">'+esc(label(p))+' <b>'+p[metric]+' '+units[metric]+'</b></button>').join('')+'</div></details>';
      }
    }
    function change(id) {
      if(scope!==id) {stop();canvas.replaceChildren();}
      scope=id;
      el.querySelectorAll('[data-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===id)));
      paint();
    }
    el.onclick=e=>{
      const d=e.target.closest('[data-scope],[data-ref],[data-iso]')?.dataset;
      if(d?.scope)change(d.scope);
      if(d?.ref)dispatch(d.ref);
      if(d?.iso) {
        const p=resolve(d.iso,points);
        if(p)pick(p);
      }
    };
    picker.onchange=()=>dispatch(picker.value);
    el.querySelector('[data-metric]').onchange=e=>{metric=e.target.value;paint();};
    el.onpointerover=e=>{
      const id=e.target.closest('[data-ref]')?.dataset.ref;
      const row=id&&markers.find(p=>p.id===id);
      if(row)info.textContent=row.label;
    };
    async function start() {
      observer?.disconnect();
      info.textContent=tr('waiting');
      try {world=await borders();}catch {}
      ready=true;
      paint();
    }
    const observer=root.IntersectionObserver&&new IntersectionObserver(es=>{if(es[0].isIntersecting)start();},{rootMargin:'450px'});
    if(observer)observer.observe(el);else start();
    el.recheck=async()=>{
      const currentPoints=await inventory();
      if(!alive)return;
      if(currentPoints.length) points=currentPoints;
      paint();
    };
    return {update(p,h){current=p;hours=h;paint();},destroy(){alive=false;observer?.disconnect();stop();}};
  }
  root.NDPredictions={t,areaKey,home,compact,historyPoint,link,render,cleanup,codeType,explorerLink,traceLink,capture,featuredCity};
})(window);
