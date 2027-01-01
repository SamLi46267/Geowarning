(function (root) {
  'use strict';
  const {ensemble,flow,sampleCountry,hour,windows,fields,validPoint,parse,summarize,eligible} = root.NDForecastCore;
  const cache = new Map();
  async function json(url,signal) {
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),12000);
    const stop=()=>ctrl.abort();
    if(signal?.aborted) stop();
    else signal?.addEventListener('abort',stop,{once:true});
    try {
      const response=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache'});
      if(response.status!==200) throw Error('Forecast unavailable');
      return await response.json();
    } finally {clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  function peek(key) {
    const hit=cache.get(key);
    if(hit && Date.now()<hit.until) return hit.value;
  }
  function cached(key,load,ttl=hour) {
    const hit=peek(key);
    if(hit) return hit;
    if(cache.size>=36) cache.delete(cache.keys().next().value);
    const value=load().catch(e=>{if(cache.get(key)?.value===value) cache.delete(key);throw e;});
    cache.set(key,{value,until:Date.now()+ttl});
    return value;
  }
  function weatherDocument(name) {
    const url = 'public-data/weather-' + name + '.json';
    return cached(url, () => json(url), hour / 4);
  }
  async function file(name,field) {
    return cached(name,async()=>{
      const data=await json('public-data/'+name+'.json');
      if(data.version!==1 || !Array.isArray(data[field])) throw Error('Invalid forecast file');
      return data[field];
    },hour/4);
  }
  const forecastDocument=()=>cached('forecasts',async()=>{
    const doc=await json('public-data/forecasts.json');
    if(doc.version!==1||!Array.isArray(doc.points))throw Error('Invalid forecast file');
    return doc;
  },hour/4);
  const publication=()=>{
    if(root.location?.origin!=='https://samli46267.github.io' ||
       !root.location.pathname.startsWith('/Geowarning-preview/')) return forecastDocument();
    return cached('preview-points',async()=>{
      const [local,remote]=await Promise.all([
        forecastDocument().catch(()=>({points:[]})),
        json('https://raw.githubusercontent.com/SamLi46267/Geowarning/main/public-data/forecasts.json',
          AbortSignal.timeout(4000)).catch(()=>null)
      ]);
      // Resolve matching point IDs separately when only some batches succeed.
      const base=new Map(local.points.map(p=>[p.id,p]));
      if(remote?.version===1 && Array.isArray(remote.points)){
        for(const p of remote.points){
          if(typeof p?.id!=='string'||typeof p.name!=='string'||!validPoint(p)||!summarize(p,6))continue;
          const old=base.get(p.id);
          if(!old || (p.lat===old.lat && p.lon===old.lon && p.at>old.at))base.set(p.id,p);
        }
      }
      if(!base.size)throw Error('Forecast unavailable');
      return {version:1,points:[...base.values()],featuredCities:remote?.version===1&&Array.isArray(remote.featuredCities)?remote.featuredCities:local.featuredCities};
    },hour/4);
  };
  const snapshot=async()=> (await publication()).points;
  const skill=()=>file('forecast-skill','groups').then(validationGroups).catch(()=>null);
  async function points(hours) {
    const now=Date.now();
    return (await snapshot()).map(p=>summarize(p,hours,now)).filter(Boolean);
  }
  async function query(place) {
    if(!validPoint(place)) throw Error('Invalid point');
    const params=new URLSearchParams({latitude:place.lat.toFixed(3),longitude:place.lon.toFixed(3),
      hourly:fields.join(','),forecast_hours:186,timeformat:'unixtime',timezone:'GMT'});
    const data=await cached(String(params),async()=>{
      const at=Date.now();
      const parsed=parse(await json('https://api.open-meteo.com/v1/forecast?'+params),place,at);
      if(!summarize(parsed,168,at)) throw Error('Incomplete seven day forecast');
      return parsed;
    });
    return {...data,...place,at:data.at,start:data.start,values:data.values};
  }
  const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dict = {
    range:'Forecast range|预报范围|Rango de previsión|Plage de prévisions|Intervallo previsto|予測範囲',
    rangeNote:'Share of 31 model runs meeting your threshold. This is not an official warning probability.|达到自设阈值的 31 个模式成员占比，并非官方预警概率。|Proporción de 31 simulaciones que alcanzan el umbral, sin valor de aviso oficial.|Part des 31 simulations atteignant le seuil, sans valeur d’alerte officielle.|Quota di 31 simulazioni che raggiungono la soglia, senza valore di allerta ufficiale.|設定した基準を満たす31予測の割合。警報発表確率ではありません。',
    threshold:'Your threshold|自设阈值|Tu umbral|Votre seuil|Soglia|しきい値',
    river:'River discharge|河流流量|Caudal del río|Débit fluvial|Portata fluviale|河川流量',
    riverNote:'Daily flow at the model grid cell. Local flooding cannot be inferred from this alone.|模型网格日流量，不能单独据此判断当地洪水。|Caudal diario modelado. No indica por sí solo inundación local.|Débit journalier modélisé. Ne suffit pas à prévoir une inondation.|Portata giornaliera modellata. Non indica da sola allagamenti locali.|モデル格子の日流量。これだけで洪水を判断できません。',
    model:'Open-Meteo · Model data|Open-Meteo · 模式数据|Open-Meteo · Modelo|Open-Meteo · Modèle|Open-Meteo · Modello|Open-Meteo · モデルデータ',
    hourly:'Hourly details|逐小时详情|Detalle por hora|Détail horaire|Dettagli orari|時間ごとの詳細',
    coverage:'Select a point on the map or from the list.|点击地图上的点或从列表中选择。|Elige un punto en el mapa o la lista.|Sélectionnez un point sur la carte ou dans la liste.|Scegli un punto sulla mappa o nella lista.|地図または一覧から地点を選択してください。',
    pilot:'Each group covers one place, hazard and forecast period. U.S. tests compare a reference point with new NWS warnings anywhere in its state or territory. Gaps are excluded.|每组对应一个地点、一种灾害和一个预报时段。美国试验将参考点的预报与州或属地全境内新增的 NWS 预警对照。缺测时段不计入。|Cada grupo corresponde a un lugar, un riesgo y un plazo. En EE. UU. se compara un punto con los nuevos avisos del NWS en todo el estado o territorio. Se excluyen los periodos sin datos.|Chaque groupe correspond à un lieu, un risque et une échéance. Aux États-Unis, on compare un point aux nouvelles alertes du NWS dans tout l’État ou territoire. Les périodes sans données sont exclues.|Ogni gruppo comprende un luogo, un rischio e un periodo. Negli USA si confronta un punto con le nuove allerte NWS in tutto lo stato o territorio. I periodi senza dati sono esclusi.|地点・災害の種類・予報期間ごとに検証します。米国では代表地点の予報と、州・準州全域で新たに発表された NWS 警報を照合します。欠測期間は除外します。',
    criteria:'Publication requires at least 100 test periods with warnings, a better Brier score than the seasonal baseline, calibration checks and at least 30 days of forward testing.|发布前须至少有 100 个出现预警的独立测试时段，布里尔评分优于季节基准，通过校准检验，并完成至少 30 天的前瞻验证。|Para publicar se requieren al menos 100 periodos de prueba con avisos, una puntuación de Brier mejor que la referencia estacional, controles de calibración y al menos 30 días de pruebas prospectivas.|La publication exige au moins 100 périodes de test avec alerte, un score de Brier meilleur que la référence saisonnière, des contrôles de calibration et au moins 30 jours de tests prospectifs.|Per pubblicare occorrono almeno 100 periodi di prova con allerte, un punteggio di Brier migliore del riferimento stagionale, controlli di calibrazione e almeno 30 giorni di prove prospettiche.|公開には、警報のあったテスト期間が100件以上、季節別の基準を上回る精度のブライアスコア、較正の確認、30日以上の事前予測による検証が必要です。',
    history:'Archived 24-hour forecasts|历史 24 小时预报|Previsiones archivadas de 24 h|Prévisions archivées sur 24 h|Previsioni archiviate di 24 ore|過去の24時間予報',
    title:'Weather outlook|天气展望|Previsión meteorológica|Prévisions météo|Previsioni meteo|気象予報',
    point:'Reference point|参考点|Punto de referencia|Point de référence|Punto di riferimento|代表地点',
    search:'Search|搜索|Buscar|Rechercher|Cerca|検索',
    city:'City or latitude, longitude|城市或纬度, 经度|Ciudad o latitud, longitud|Ville ou latitude, longitude|Città o latitudine, longitudine|都市または緯度, 経度',
    rain:'Rain total|累计降雨|Lluvia acumulada|Cumul de pluie|Pioggia totale|総雨量',
    gust:'Peak gust|最大阵风|Racha máxima|Rafale maximale|Raffica massima|最大瞬間風速',
    high:'High|最高气温|Máxima|Maximale|Massima|最高気温',
    low:'Low|最低气温|Mínima|Minimale|Minima|最低気温',
    chance:'Peak hourly precipitation chance|最大小时降水概率|Probabilidad horaria máxima de precipitación|Probabilité horaire maximale de précipitations|Probabilità oraria massima di precipitazioni|最大1時間降水確率',
    hourlyChance:'Precipitation chance|降水概率|Probabilidad de precipitación|Probabilité de précipitations|Probabilità di precipitazioni|降水確率',
    storm:'Thunderstorm|雷暴|Tormenta|Orage|Temporale|雷雨',
    snow:'Snow|降雪|Nieve|Neige|Neve|降雪',
    ice:'Freezing rain or drizzle|冻雨或冻毛毛雨|Lluvia helada|Pluie verglaçante|Pioggia gelata|着氷性の雨',
    heavy:'Heavy rain|强降雨|Lluvia intensa|Forte pluie|Pioggia forte|大雨',
    outlook:'Model forecast · Check official warnings separately|模式预报 · 请另行查看官方预警|Previsión del modelo · Consulte los avisos oficiales|Prévision du modèle · Consultez les alertes officielles|Previsione del modello · Consultare le allerte ufficiali|モデル予報 · 公式警報は別途ご確認ください',
    probability:'Chance of a new official warning|新增官方预警概率|Probabilidad de un nuevo aviso oficial|Probabilité de nouvelle alerte officielle|Probabilità di una nuova allerta ufficiale|新規公式警報の確率',
    insufficient:'Insufficient validated data|暂无足够的验证数据|Datos validados insuficientes|Données validées insuffisantes|Dati convalidati insufficienti|検証済みデータ不足',
    fail:'Forecast unavailable or incomplete|预报不可用或不完整|Previsión no disponible o incompleta|Prévision indisponible ou incomplète|Previsione non disponibile o incompleta|予報が不完全または利用できません',
    fetched:'Retrieved|获取时间|Consultado|Récupéré|Acquisito|取得日時',
    load:'Load forecast|获取预报|Cargar previsión|Charger la prévision|Carica previsione|予報を取得',
    privacy:'Send this point to Open-Meteo for a forecast?|是否将该坐标发送至 Open-Meteo 获取预报？|¿Enviar el punto a Open-Meteo?|Envoyer ce point à Open-Meteo ?|Inviare il punto a Open-Meteo?|この地点を Open-Meteo に送信しますか？',
    no:'No matching places|未找到匹配地点|Sin resultados|Aucun résultat|Nessun risultato|該当する地点なし',
    places:'Monitored points|监测点|Puntos monitorizados|Points suivis|Punti monitorati|観測地点',
    performance:'Warning model validation|预警模型验证|Validación del modelo de avisos|Validation du modèle d’alerte|Validazione del modello di allerta|警報予測モデルの検証',
    withheld:'Warning estimate withheld|暂不提供预警概率|Estimación de avisos no publicada|Estimation d’alerte non publiée|Stima di allerta non pubblicata|警報の予測確率は非公開',
    unavailable:'Validation records unavailable|无法获取验证记录|Registros de validación no disponibles|Résultats de validation indisponibles|Risultati di validazione non disponibili|検証記録を取得できません',
    historical:'Historical tests only|仅显示历史检验结果|Solo pruebas históricas|Tests historiques uniquement|Solo test storici|過去の検証結果のみ',
    groups:'Test groups|测试组数|Grupos de prueba|Groupes de test|Gruppi di prova|検証グループ数',
    scored:'Groups with scores|已有评分的组|Grupos con puntuación|Groupes évalués|Gruppi con punteggio|スコアのあるグループ',
    evaluated:'Passed validation|通过验证的组|Validación superada|Validation réussie|Validazione superata|検証合格グループ',
    latestInput:'Latest forecast in this test|本次检验所用的最新预报|Última previsión de la prueba|Dernière prévision du test|Ultima previsione del test|検証に使った最新の予報',
    holdout:'Independent test|独立测试|Prueba independiente|Test indépendant|Test indipendente|独立テスト',
    positives:'Periods with warnings|出现预警的时段|Periodos con avisos|Périodes avec alerte|Periodi con allerte|警報のあった期間',
    brier:'Brier score|布里尔评分|Puntuación de Brier|Score de Brier|Punteggio di Brier|ブライアスコア',
    baseline:'Seasonal baseline|季节基准|Referencia estacional|Référence saisonnière|Riferimento stagionale|季節別基準',
    lower:'Lower Brier scores indicate smaller prediction errors.|布里尔评分越低，预测误差越小。|Una puntuación de Brier menor indica menos error.|Un score de Brier plus faible indique une erreur moindre.|Un punteggio di Brier inferiore indica un errore minore.|ブライアスコアが低いほど予測誤差が小さくなります。',
    precision:'Precision|精确率|Precisión|Précision|Precisione|適合率',
    recall:'Recall|召回率|Sensibilidad|Rappel|Sensibilità|再現率',
    missed:'Missed warnings|漏报次数|Avisos omitidos|Alertes manquées|Allerte mancate|見逃し',
    falseAlarms:'False alarms|误报次数|Falsas alarmas|Fausses alertes|Falsi allarmi|空振り',
    leadHours:'Mean lead time|平均提前时间|Antelación media|Délai moyen|Anticipo medio|平均リードタイム',
    prospective:'Forward testing|前瞻验证|Prueba prospectiva|Test prospectif|Test prospettico|事前予測による検証',
    daysChecked:'Days checked|已验证天数|Días verificados|Jours vérifiés|Giorni verificati|検証日数',
    calibration:'Calibration by historical test group|历史测试分组校准|Calibración por grupo histórico|Calibration par groupe historique|Calibrazione per gruppo storico|過去の検証データの較正',
    predicted:'Mean predicted rate|平均预测比例|Tasa media prevista|Taux moyen prévu|Tasso medio previsto|平均予測率',
    observed:'Observed rate|实际发生比例|Tasa observada|Taux observé|Tasso osservato|実測率',
    cases:'Cases|样本数|Casos|Cas|Casi|件数',
    cold:'Extreme cold|极寒|Frío extremo|Froid extrême|Freddo estremo|極端な低温',
    heat:'Extreme heat|高温|Calor extremo|Chaleur extrême|Caldo estremo|猛暑',
    wind:'High wind|大风|Viento fuerte|Vent violent|Vento forte|強風',
    flashFlood:'Flash flood|山洪|Inundación repentina|Crue soudaine|Alluvione improvvisa|鉄砲水',
    rainHazard:'Rain|降雨|Lluvia|Pluie|Pioggia|雨',
    statewide:'State or territory|州或属地|Estado o territorio|État ou territoire|Stato o territorio|州・準州',
    close:'Close|关闭|Cerrar|Fermer|Chiudi|閉じる',
    select:'Choose a place|选择地点|Elegir lugar|Choisir un lieu|Scegli luogo|地点を選択',
    days:'7 days|7 天|7 días|7 jours|7 giorni|7 日',
    peak:'Peak hourly rain|最大小时降雨量|Máxima lluvia horaria|Pluie horaire maximale|Pioggia oraria massima|最大時間雨量',
    waiting:'Loading forecast…|正在获取预报…|Cargando…|Chargement…|Caricamento…|読み込み中…'
  };
  const translator=lang=>key=>dict[key]?.split('|')[['en','zh','es','fr','it','ja'].indexOf(lang)] || dict[key]?.split('|')[0] || key;
  const rate=n=>Number.isFinite(n) && n>=0 && n<=1;
  const hazard=(key,t)=>t(key==='rain'?'rainHazard':key);
  // The pilot publishes one result per place, hazard and lead time. An
  // ambiguous or malformed group must never supply a point estimate.
  function validationGroups(groups) {
    const unique=new Map();
    for(const g of groups) {
      if(typeof g?.id!=='string') continue;
      const us=/^us:[A-Z]{2}$/.test(g.id);
      if((!us && !/^cn:\d{6}$/.test(g.id)) || !Number.isSafeInteger(g.at) || g.at<=0 ||
         g.at>Date.now()+300000 || ![24,48,72].includes(g.hours) ||
         !['cold','heat','wind',us?'flashFlood':'rain'].includes(g.hazard)) continue;
      const key=g.id+'|'+g.hazard+'|'+g.hours;
      unique.set(key,unique.has(key)?null:g);
    }
    const rows=[...unique.values()].filter(Boolean);
    return groups.length && !rows.length ? null : rows;
  }
  const clocks = new Map();
  function date(ms,l) {
    if (!clocks.has(l)) clocks.set(l,new Intl.DateTimeFormat(l,{
      month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'
    }));
    return clocks.get(l).format(ms);
  }
  const option=(v,s)=>'<option value="'+esc(v)+'">'+esc(s)+'</option>';
  function dated(ms,l) {
    const stamp=new Intl.DateTimeFormat(l,{year:'numeric',month:'short',day:'numeric',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(ms);
    return '<time datetime="'+new Date(ms).toISOString()+'">'+esc(stamp)+' UTC</time>';
  }
  function plot(values,color,low) {
    const min=Math.min(...values),span=Math.max(.1,Math.max(...values)-min);
    const line=values.map((n,i)=>(i*180/(values.length-1)).toFixed(1)+','+(36-31*(n-min)/span).toFixed(1)).join(' ');
    const peak=values.indexOf(low?min:Math.max(...values));
    const marker='<circle fill="currentColor" cx="'+(peak*180/(values.length-1))+'" cy="'+(36-31*(values[peak]-min)/span)+'" r="3.6"/>';
    return '<svg viewBox="-4 0 188 41"  aria-hidden="true" style="color:'+color+'"><polyline points="'+line+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'+marker+'</svg>';
  }

  function report(p,hours,groups,l) {
    const r=summarize(p,hours), t=translator(l), stamp=ms=>date(ms,l);
    if(!r) return '<p>'+t('fail')+'</p>';
    const metrics=[
      ['rain', r.rain+' mm',2,'var(--fc-blue)',t('peak')+' · '+r.peakRain+' mm'+(r.peakRain?' · '+stamp(r.rainAt):'')],
      ['gust', r.gust+' km/h',1,'var(--fc-green)',stamp(r.gustAt)],
      ['high', r.high+' °C',0,'var(--fc-orange)',stamp(r.highAt)],
      ['low', r.low+' °C',0,'var(--fc-purple)',stamp(r.lowAt)]
    ];
    const valid=groups.filter(g=>g.id===p.id && g.at===p.at && eligible(g) && g.hours===hours &&
      g.at<=Date.now() && Date.now()-g.at<hour*6);
    return '<h3>'+esc(p.name)+' <small>'+t('point')+' · '+p.lat.toFixed(3)+'°, '+p.lon.toFixed(3)+'°</small></h3>'+
      '<p>'+stamp(r.from)+' – '+stamp(r.to)+' UTC</p>'+
      (r.conditions.length?'<p class="fc-events">'+r.conditions.map(c=>'<b>'+t(c.key)+' · '+stamp(c.at)+'</b>').join('')+'</p>':'')+
      '<div class="fc-cards">'+metrics.map(([key,value,i,color,sub])=>
        '<div><span>'+t(key)+'</span><strong>'+value+'</strong>'+
        plot(r.rows.map(v=>v[i]),color,key==='low')+'<small>'+sub+'</small></div>').join('')+'</div>'+
      (r.chance===null?'':'<p>'+t('chance')+' · <b>'+r.chance+'%</b>'+(r.chance?' · '+stamp(r.chanceAt):'')+'</p>')+
      '<details class="fc-details"><summary>'+t('hourly')+' · '+hours+' h</summary><div class="fc-table" tabindex="0" role="region" aria-label="'+t('hourly')+'"><table><thead><tr><th>UTC</th><th>°C</th><th>'+t('gust')+' (km/h)</th><th>'+t('rain')+' (mm)</th><th>'+t('hourlyChance')+'</th></tr></thead><tbody>'+
      r.rows.map((v,i)=>'<tr><td>'+stamp(r.from+(i+1)*hour)+'</td><td>'+v[0]+'</td><td>'+v[1]+'</td><td>'+v[2]+'</td><td>'+(Number.isFinite(v[3])&&v[3]>=0&&v[3]<=100?v[3]+'%':'—')+'</td></tr>').join('')+'</tbody></table></div></details>'+
      ([24,48,72].includes(hours)?'<div class="fc-prob">'+(valid.length?t('probability')+
        valid.map(g=>'<strong>'+esc(g.id.startsWith('us:')?'NWS · '+g.id.slice(3)+' ('+t('statewide')+')':'WeatherCN · '+p.name)+' · '+hazard(g.hazard,t)+' · '+(100*g.probability).toFixed(1)+'% · '+stamp(g.at)+' – '+stamp(g.at+g.hours*hour)+' UTC</strong>').join(' '):
        t('withheld')+' · '+t('insufficient'))+'</div>':'')+
      '<small><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · '+t('fetched')+' '+dated(p.at,l)+' · '+t('outlook')+'</small>';
  }

  function extras(out,p,hours,l) {
    const t=translator(l);
    const box=document.createElement('div');
    out.append(box);
    for(const key of ['range','river']){
      const details=document.createElement('details');
      box.append(details);
      details.innerHTML='<summary>'+t(key)+' · '+(key==='range'?hours+' h':t('days'))+'</summary><div role="status"></div>';
      const body=details.lastChild;
      details.ontoggle=async()=>{
        if(!details.open) return;
        body.textContent=t('waiting');
        const isFlow=key==='river';
        const params=new URLSearchParams({latitude:p.lat.toFixed(3),longitude:p.lon.toFixed(3),timeformat:'unixtime',
          ...(isFlow?{daily:'river_discharge,river_discharge_p25,river_discharge_p75',past_days:0,forecast_days:7}:
            {hourly:'temperature_2m,wind_gusts_10m,rain',models:'gfs_seamless',forecast_days:8})});
        const service=isFlow?'flood':'ensemble';
        const url='https://'+service+'-api.open-meteo.com/v1/'+service+'?'+params;
        try {
          const {data,at}=await cached(url,async()=>({at:Date.now(),data:await json(url)}));
          const source='<small><a href="https://open-meteo.com/en/docs/'+service+'-api" target="_blank" rel="noreferrer">Open-Meteo</a> · '+t('fetched')+' '+date(at,l)+' UTC</small>';
          if(isFlow) {
            const rows=flow(data,p,Date.now());
            body.innerHTML='<small>'+t('riverNote')+' · '+data.latitude.toFixed(3)+'°, '+data.longitude.toFixed(3)+'°</small>'+
              '<table><thead><tr><th>UTC</th><th>m³/s</th><th>P25 – P75</th></tr></thead><tbody>'+
              rows.map(([day,value,a,b])=>'<tr><td>'+new Date(day).toISOString().slice(0,10)+'</td><td>'+value+'</td><td>'+a+' – '+b+'</td></tr>').join('')+'</tbody></table>'+source;
            return;
          }
          const runs=ensemble(data,p,hours,Date.now());
          const vars={rain:'mm',gust:'km/h',high:'°C',low:'°C'};
          body.innerHTML='<small>GFS · '+t('rangeNote')+'</small><table><thead><tr><th></th><th>P10</th><th>P50</th><th>P90</th></tr></thead><tbody>'+
            Object.keys(vars).map(k=>{
              const xs=runs.map(r=>r[k]).sort((a,b)=>a-b);
              return '<tr><th>'+t(k)+' · '+vars[k]+'</th>'+[3,15,27].map(i=>'<td>'+xs[i]+'</td>').join('')+'</tr>';
            }).join('')+'</tbody></table><div class="fc-row"><select aria-label="'+t('range')+'">'+
            Object.keys(vars).map(k=>option(k,t(k)+(k==='low'?' ≤ ':' ≥ ')+vars[k])).join('')+
            '</select><input type="number" step="any" placeholder="'+t('threshold')+'" aria-label="'+t('threshold')+'"><output></output></div>'+source;
          const input=body.querySelector('input'), metric=body.querySelector('select');
          input.oninput=metric.onchange=()=>{
            const x=input.valueAsNumber,k=metric.value;
            const n=runs.filter(r=>k==='low'?r[k]<=x:r[k]>=x).length;
            body.querySelector('output').textContent=Number.isFinite(x)?n+' / 31 · '+Math.round(n/31*100)+'%':'';
          };
        } catch {body.textContent=t('fail');}
      };
    }
  }
  function regionalMap(country,rows,scope,metric,label,t,selected) {
    if(!country || !rows.length) return '';
    const us=scope==='us';
    // Continental viewport only. Island and Alaska forecasts stay in the picker.
    const bounds=us?[-126,24,-66,50]:[73,17,136,54];
    const project=(lon,lat)=>[(lon-bounds[0])*600/(bounds[2]-bounds[0]),(bounds[3]-lat)*320/(bounds[3]-bounds[1])];
    const polys=country.type==='MultiPolygon'?country.coordinates:[country.coordinates];
    const path=polys.flatMap(p=>p.map(r=>'M'+r.map(([x,y])=>project(x,y).map(Math.round).join(',')).join(' ')+'Z')).join('');
    const visible=rows.filter(p=>{const [x,y]=project(p.lon,p.lat);return x>=0 && x<=600 && y>=0 && y<=320;});
    if(!visible.length) return '';
    const values=visible.map(p=>p[metric]),min=Math.min(...values),max=Math.max(...values);
    const units={rain:'mm',gust:'km/h',high:'°C',low:'°C'};
    const dots=visible.sort((a,b)=>Number(a.id===selected)-Number(b.id===selected)).map(p=>{
      const [x,y]=project(p.lon,p.lat);
      if(x<0||x>600||y<0||y>320) return '';
      const frac=(p[metric]-min)/(max-min||1);
      return (p.id===selected?'<circle cx="'+x+'" cy="'+y+'" r="14" fill="none" stroke="var(--text)" stroke-width="2.5" pointer-events="none"/>':'') +
        '<circle data-ref="'+esc(p.id)+'" cx="'+x+'" cy="'+y+'" r="'+(6+frac*4)+'" fill="hsl('+(185+93*frac)+',95%,72%)" stroke="#10242e"><title>'+
        esc(label(p))+' · '+p[metric]+' '+units[metric]+'</title></circle>';
    }).join('');
    const active=rows.find(p=>p.id===selected);
    return '<div class="fc-mini"><div class="fc-scale"><select data-metric aria-label="'+t('title')+'">'+Object.entries(units).map(([key,unit])=>
      '<option value="'+key+'"'+(key===metric?' selected':'')+'>'+t(key)+' · '+unit+'</option>').join('')+
      '</select><span>'+min+' <i></i> '+max+' '+units[metric]+'</span></div>'+
      '<div class="fc-map-value" role="status">'+(active?esc(label(active))+' · '+active[metric]+' '+units[metric]:t('coverage'))+'</div>'+
      '<svg viewBox="0 0 600 320" aria-label="'+t('places')+'"><path d="'+path+'" fill="var(--holo-soft)" stroke="var(--text-mid)" fill-rule="evenodd"/>'+dots+'</svg><small>Open-Meteo · '+t('fetched')+' '+new Date(Math.min(...visible.map(p=>p.at))).toISOString().slice(0,16).replace('T',' ')+' UTC · Natural Earth</small></div>';
  }
  function mount(host,l,scope='',initial='',custom=null,options={}) {
    if(!host || (!options.hub && !custom && root.NDCrisisMode?.enabled?.())) return;
    const t=translator(l);
    host.classList.add('fc');
    const home=!scope && !custom;
    let hours=windows.includes(options.hours)?options.hours:24;
    const instance=host.fcInstance=Symbol();
    const saved=()=>home?(root.ndwPlaces?.mapPlaces('global')||[]).map(p=>({...p,id:p.id.replace(/^(cn|us)-/,'$1:')})):[];
    host.innerHTML='<div class="fc-head"><div><span class="fc-kicker">'+t('model')+'</span><h2>'+t('title')+'</h2></div><div class="fc-tabs" role="group" aria-label="'+t('title')+'">'+windows.map(h=>
      '<button type="button" data-hours="'+h+'" aria-pressed="'+(h===hours)+'">'+(h===168?t('days'):h+' h')+'</button>').join('')+'</div></div>'+
      (custom?'':'<div class="fc-row"><select aria-label="'+t('select')+'"></select>'+
        (home?'<form><input autocomplete="off" enterkeyhint="search" type="search" required maxlength="90" aria-label="'+t('city')+'" placeholder="'+t('city')+'"><button>'+t('search')+'</button></form>':'')+'</div>')+
      (home?'<small><a href="https://open-meteo.com/en/docs/geocoding-api" rel="noreferrer" target="_blank">'+t('search')+' · Open-Meteo / GeoNames</a></small><div class="fc-results" role="status"></div>':'')+
      '<div class="wx-panel" hidden></div><div class="fc-output" aria-live="polite"></div><div class="fc-rank"></div>';
    const out=host.querySelector('.fc-output'),select=host.querySelector('select'),results=host.querySelector('.fc-results');
    const risks=root.NDWeatherPanel?.attach(host.querySelector('.wx-panel'),l,{t,esc,json,cached,peek});
    let geometry=null,metric='rain';
    let current=null, list=[],groups=[],request=0,search=0,personal=saved();
    const compare=new Intl.Collator(l,{sensitivity:'base',numeric:true});
    const label=p=>options.label?.(p)||(l==='zh' && p.id?.startsWith('cn:')?root.__modules.districts.getCityGeo(p.id.slice(3))?.name||p.name:p.name);
    function choices() {
      if(!select) return;
      personal=saved();
      const options=new Map([...personal,...[...list].sort((a,b)=>compare.compare(label(a),label(b)))].map(p=>[p.id,p]));
      select.innerHTML=option('',t('select'))+[...options.values()].map(p=>option(p.id,label(p))).join('');
      select.value=current?.id||'';
    }
    function weather(direct=false) {
      if(!risks) return;
      const samples=home && !current?['cn:110100','world:tokyo','world:london','us:NC']
        .map(id=>list.find(p=>p.id===id)).filter(Boolean).map(p=>({id:p.id,name:label(p)})):[];
      risks(current?{id:current.id,name:label(current),lat:current.lat,lon:current.lon}:null,hours,samples,direct);
    }
    function draw() {
      weather();
      if(current?.values) {
        const point={...current,name:label(current)};
        const details=report(point,hours,groups,l);
        const markup=options.overview ? options.overview(point,hours,l,details) : details;
        if(out.lastReport!==markup || !out.querySelector('.fc-details')) {
          out.innerHTML=markup;
          out.lastReport=markup;
          if(out.querySelector('.fc-details')) extras(out.querySelector('.pred-details')||out,current,hours,l);
        }
      }
      const rank=host.querySelector('.fc-rank');
      if(!scope) return;
      const rows=list.map(p=>summarize(p,hours)).filter(Boolean);
      const expanded=rank.querySelector('details')?.open;
      rank.innerHTML=regionalMap(geometry,rows,scope,metric,label,t,current?.id)+(rows.length?'<details><summary>'+t('places')+' · '+rows.length+' / '+list.length+'</summary><div class="fc-leaders">'+
        [['rain','mm'],['gust','km/h'],['high','°C'],['low','°C']].map(([key,unit])=>'<div><b>'+t(key)+'</b>'+
        [...rows].sort((a,b)=>(key==='low'?1:-1)*(a[key]-b[key])).slice(0,5).map(p=>
          '<button type="button" data-ref="'+esc(p.id)+'">'+esc(label(p))+' <b>'+p[key]+' '+unit+'</b></button>').join('')+'</div>').join('')+'</div></details>':'');
      if(expanded && rank.querySelector('details')) rank.querySelector('details').open=true;
      const variable=rank.querySelector('[data-metric]');
      if(variable) variable.onchange=()=>{metric=variable.value;draw();rank.querySelector('[data-metric]')?.focus({preventScroll:true});};
    }
    async function choose(p,consent=false,direct=false) {
      const rev=++request;
      current=p;
      options.changed?.(p,hours);
      weather(direct);
      if(select) select.value=p?.id||'';
      if(home && p && p.id) host.querySelector('input[type=search]').value='';
      if(!p){
        out.textContent=scope && list.length && !list.some(row=>summarize(row,hours))?t('fail'):'';
        draw();
        return;
      }
      if(!summarize(p,hours)) {
        current={...p,values:null};
        if(!consent) {
          const checked=Number.isSafeInteger(p.at) && p.at>0 && p.at<=Date.now()+300000;
          out.innerHTML='<p>'+esc(p.name)+(p.at?' · '+t('fail'):'')+'</p>'+
            (checked?'<small>Open-Meteo · '+t('fetched')+' '+dated(p.at,l)+'</small>':'')+
            '<p>'+t('privacy')+'</p><button type="button" data-fetch>'+t('load')+'</button>';
          if(scope) draw(); // Expired points must also leave the map and rankings.
          return;
        }
        out.textContent=t('waiting');
        try {
          const loaded=await query(p);
          if(rev!==request || host.fcInstance!==instance) return;
          current=loaded;
        } catch {
          if(rev===request && host.fcInstance===instance) out.innerHTML='<p>'+t('fail')+'</p><button type="button" data-fetch>'+t('load')+'</button>';
          return;
        }
      }
      draw();
    }
    const byId=id=>list.find(p=>p.id===id)||personal.find(p=>p.id===id);
    host.onclick=e=>{
      const b=e.target.closest('button,[data-ref]');
      if(!b) return;
      if(b.dataset.hours) {
        hours=Number(b.dataset.hours);
        options.changed?.(current,hours);
        host.querySelectorAll('[data-hours]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
        if(current?.values && !summarize(current,hours)) choose(current);
        else draw();
      }
      if(b.dataset.ref) choose(byId(b.dataset.ref));
      if(b.hasAttribute('data-fetch')) choose(current,true);
    };
    if(select) select.onchange=()=>{
      ++search;
      results?.replaceChildren();
      choose(byId(select.value));
    };
    async function searchPlaces(q,rev) {
      const fold=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
      const term=fold(q);
      const [cities,world]=await Promise.all([
        cached('cities',()=>json('assets/world-cities.json')).catch(()=>[]),
        cached('boundaries',()=>json('assets/world-countries.geojson')).catch(()=>null)
      ]);
      if(rev!==search) return;
      const country=world?.features.find(f=>{
        const {name,iso2,iso3}=f.properties;
        let local;
        try {local=new Intl.DisplayNames([l],{type:'region'}).of(iso2);} catch {}
        return [name,iso2,iso3,local].some(s=>fold(s)===term);
      });
      results.replaceChildren();
      const add=(name,callback)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=name;b.onclick=callback;
        results.append(b);
      };
      if(country) {
        const samples=sampleCountry(country.geometry);
        if(samples.length) add(country.properties.name+' · '+t('load')+' × '+samples.length, async()=>{
          const run=++search;
          results.textContent=t('waiting');
          const loaded=await Promise.allSettled(samples.map(({lat,lon})=>query({
            lat,lon,name:country.properties.name+' · '+lat.toFixed(2)+'°, '+lon.toFixed(2)+'°'
          })));
          if(run!==search) return;
          const usable=loaded.filter(r=>r.status==='fulfilled' && summarize(r.value,hours)).map(r=>r.value);
          results.textContent=(usable.length?t('point'):t('fail'))+' · '+usable.length+' / '+samples.length;
          for(const p of usable) add(p.name,()=>choose(p));
          if(usable.length) choose(usable[0]);
        });
      }
      const matches=new Set();
      const offer=p=>{
        if(!validPoint(p) || matches.size>=10) return;
        const key=p.lat.toFixed(1)+','+p.lon.toFixed(1);
        if(matches.has(key)) return;
        matches.add(key);
        add(label(p),()=>{
          ++search;
          results.replaceChildren();
          choose(p,Boolean(p.fromSearch));
          const input=host.querySelector('input[type=search]');
          input.value=p.id?'':p.name;
          input.focus({preventScroll:true});
        });
      };
      const priority=p=>Math.min(...[label(p),p.name].map(n=>{
        const name=fold(n);
        return name===term?0:name.startsWith(term)?1:name.includes(term)?2:3;
      }));
      for(const p of list.filter(p=>priority(p)<3).sort((a,b)=>priority(a)-priority(b))) offer(p);
      for(const c of cities) if(fold(c.name).includes(term)||fold(c.country)===term) {
        offer({...c,name:c.name+', '+c.country,fromSearch:true});
      }
      if(country && results.children.length) return;
      try {
        const url='https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:q,language:l,count:8});
        const data=await cached(url,()=>json(url));
        if(rev!==search) return;
        for(const item of (data.results||[]).slice(0,8)) {
          // Administrative centroids cannot stand for the entire area.
          if(/^PCL|^ADM/.test(item.feature_code)) continue;
          offer({lat:item.latitude,lon:item.longitude,name:[item.name,item.admin1,item.country].filter(Boolean).join(', '),fromSearch:true});
        }
        if(!matches.size) results.textContent=t('no');
      } catch {if(rev===search && !matches.size) results.textContent=t('fail');}
    }
    if(home) {
      const form=host.querySelector('form');
      form.onkeydown=e=>{
        if(e.key==='Escape'){++search;results.replaceChildren();}
        if(e.key==='ArrowDown' && results.firstElementChild){e.preventDefault();results.firstElementChild.focus();}
      };
      results.onkeydown=e=>{
        if(e.key==='Escape'){++search;results.replaceChildren();form.querySelector('input').focus();}
        const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.key==='ArrowUp'?e.target.previousElementSibling:null;
        if(next){e.preventDefault();next.focus();}
      };
      form.oninput=()=>{++search; results.replaceChildren();};
      form.onsubmit=async e=>{
        e.preventDefault();
        const q=form.querySelector('input').value.trim(),rev=++search;
        results.textContent=t('waiting');
        const match=q.match(/^([+-]?\d+(?:\.\d+)?)\s*[,，]\s*([+-]?\d+(?:\.\d+)?)$/);
        if(match) {
          const p={lat:Number(match[1]),lon:Number(match[2]),name:q};
          results.textContent=validPoint(p)?'':t('no');
          if(validPoint(p)) choose(p);
          return;
        }
        if(q.length<2 || /^[+0-9.,，\s-]+$/.test(q)){results.textContent=t('no');return;}
        await searchPlaces(q,rev);
      };
      host.refreshSaved=choices;
    }
    if(scope) cached('boundaries',()=>json('assets/world-countries.geojson')).then(world=>{
      geometry=world.features.find(f=>f.properties.iso2===scope.toUpperCase())?.geometry;
      draw();
    }).catch(()=>{ /* Text and place selector remain available. */ });
    choices();
    out.textContent=t('waiting');
    snapshot().then(data=>{
      if(host.fcInstance!==instance) return;
      list=data.filter(p=>validPoint(p) && typeof p.id==='string' && (!scope||p.id.startsWith(scope+':')));
      choices();
      if(request) return draw();
      const active=custom?list.find(p=>p.lat===custom.lat && p.lon===custom.lon)||custom:
        byId(initial)||options.point||(!initial && (byId(personal[0]?.id)||byId(options.defaultId)));
      const direct=Boolean(home && initial && active && list.includes(active) && active.id===initial);
      choose(active,false,direct);
      if(!active && initial) out.textContent=t('fail');
      if(home && initial) host.dispatchEvent(new Event('forecast-ready'));
    }).catch(()=>{
      if(request) return;
      const code=initial.slice(3);
      const c=scope==='cn'?root.__modules.districts.getCityGeo(code):null;
      const us=scope==='us'?root.NDSavedPlaces.usPoints[code]:null;
      const fallback=custom||options.point||(!initial && personal[0])||(c?{name:c.name,lat:c.lat,lon:c.lng}:us?{name:code,lat:us[0],lon:us[1]}:null);
      if(fallback) choose(fallback);
      else out.textContent=t('fail');
      if(home && initial) host.dispatchEvent(new Event('forecast-ready'));
    });
    skill().then(data=>{if(host.fcInstance===instance){groups=data||[];draw();}});
    host.selectPoint=p=>choose(byId(p.id)||p);
    host.chooseSaved=id=>{
      host.querySelector('[data-hours="24"]').click();
      choose(byId(id.replace(/^(cn|us)-/,'$1:')));
    };
    let checkedHour=Math.floor(Date.now()/hour);
    host.recheck=async()=>{
      weather();
      const now=Date.now();
      if(checkedHour===Math.floor(now/hour) && (!current?.values || now-current.at<6*hour)) return;
      checkedHour=Math.floor(now/hour);
      const selected=current;
      if(!selected || (selected.id && !selected.id.startsWith('point:') && selected.id!=='nearby')) {
        try {
          const data=await snapshot();
          if(!host.isConnected || host.fcInstance!==instance || current!==selected) return;
          list=data.filter(p=>validPoint(p) && typeof p.id==='string' && (!scope||p.id.startsWith(scope+':')));
          groups=(await skill())||[];
          if(host.fcInstance!==instance || current!==selected) return;
          const candidate=selected && list.find(p=>p.id===selected.id);
          if(candidate && (!selected.values || candidate.at>=selected.at) && summarize(candidate,hours)) current=candidate;
          choices();
        } catch { /* The old data retains its original expiry. */ }
      }
      if(current?.values && !summarize(current,hours)) choose(current);
      else draw();
    };
  }
  function playback(host,l) {
    const t=translator(l);
    const box=document.createElement('details');
    box.innerHTML='<summary>'+t('history')+'</summary><div></div>';
    host.append(box);
    box.ontoggle=async()=>{
      if(!box.open) return;
      const body=box.lastChild;
      body.textContent=t('waiting');
      try {
        const saved=await file('forecast-replay','frames');
        const frames=saved.map(frame=>Array.isArray(frame)?frame.filter(row=>Array.isArray(row) &&
          typeof row[0]==='string' && row[0] && typeof row[1]==='string' && row[1] &&
          Number.isSafeInteger(row[2]) && row[2]>0 && row[2]<=Date.now()+300000 &&
          row[3]===Math.floor(row[2]/hour)*hour && row.length>=8 && row.slice(4,8).every(Number.isFinite) &&
          row[4]>=0 && row[5]>=0 && row[6]<=row[7]):[]);
        const places=new Map(frames.flat().map(row=>[row[0],row[1]]));
        if(!places.size) throw Error('No archive');
        body.innerHTML='<div class="fc-replay"><select aria-label="'+t('select')+'">'+Array.from(places,([id,n])=>option(id,n)).join('')+'</select>'+
          '<input type="range" aria-label="'+t('history')+'" min="0" max="'+(frames.length-1)+'" value="'+(frames.length-1)+'"'+(frames.length===1?' disabled':'')+'></div><div role="status"></div>';
        const picker=body.querySelector('select'), slider=body.querySelector('input');
        picker.onchange=slider.oninput=()=>{
          const rows=frames[Number(slider.value)].filter(v=>v[0]===picker.value);
          if(rows.length!==1) {
            slider.setAttribute('aria-valuetext',t('fail'));
            body.lastChild.textContent=t('fail');
            return;
          }
          const row=rows[0];
          slider.setAttribute('aria-valuetext',date(row[2],l)+' UTC');
          body.lastChild.innerHTML='<p>Open-Meteo · '+t('fetched')+' '+dated(row[2],l)+'</p>'+
            '<p>'+dated(row[3],l)+' – '+dated(row[3]+24*hour,l)+'</p><p>'+t('rain')+' '+row[4]+' mm · '+t('gust')+' '+row[5]+' km/h · '+row[6]+' – '+row[7]+' °C</p>';
        };
        picker.onchange();
      } catch {body.textContent=t('fail');}
    };
  }
  function metrics(items,t) {
    return '<dl class="fc-scores">'+items.map(([key,value])=>
      '<div><dt>'+t(key)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
  }
  function testScores(g,l) {
    const t=translator(l);
    const count=n=>Number.isSafeInteger(n) && n>=0?n.toLocaleString(l):'—';
    const score=n=>rate(n)?n.toLocaleString(l,{minimumFractionDigits:3,maximumFractionDigits:3}):'—';
    const pct=n=>rate(n)?n.toLocaleString(l,{style:'percent',maximumFractionDigits:1,minimumFractionDigits:1}):'—';
    const lead=Number.isFinite(g.leadHours) && g.leadHours>=0?g.leadHours.toLocaleString(l,{maximumFractionDigits:1})+' h':'—';
    const bins=Array.isArray(g.bins)?g.bins.filter(b=>rate(b?.expected) && rate(b.observed) &&
      Number.isSafeInteger(b.count) && b.count>0):[];
    const meter=n=>'<meter aria-hidden="true" min="0" max="1" value="'+n+'"></meter> '+pct(n);
    return '<h3>'+t('holdout')+'</h3>'+
      metrics([['positives',count(g.positives)],['brier',score(g.brier)],['baseline',score(g.baseline)],
        ['leadHours',lead],['precision',pct(g.precision)],['recall',pct(g.recall)],
        ['missed',count(g.missed)],['falseAlarms',count(g.falseAlarms)]],t)+
      '<small>'+t('lower')+'</small><h3>'+t('prospective')+'</h3>'+
      metrics([['daysChecked',count(g.shadowDays)],['positives',count(g.shadow?.positives)],
        ['brier',score(g.shadow?.brier)],['baseline',score(g.shadow?.baseline)]],t)+
      (bins.length?'<table class="fc-calibration"><caption>'+t('calibration')+'</caption><thead><tr>'+
        ['predicted','observed','cases'].map(k=>'<th scope="col">'+t(k)+'</th>').join('')+'</tr></thead><tbody>'+
        bins.map(b=>'<tr><td>'+meter(b.expected)+'</td><td>'+meter(b.observed)+'</td><td>'+count(b.count)+'</td></tr>').join('')+
        '</tbody></table>':'');
  }
  function performancePanel(host,l) {
    if(!host) return;
    const t=translator(l);
    host.classList.add('fc');
    host.innerHTML='<details><summary>'+t('performance')+'</summary><div class="fc-validation"></div></details>';
    playback(host,l);
    const body=host.querySelector('div');
    const details=host.firstChild;
    details.ontoggle=async()=>{
      if(!details.open) return;
      body.textContent=t('waiting');
      const all=await skill();
      if(!details.open || host.firstChild!==details) return;
      const rows=(all||[]).filter(g=>rate(g.brier) && rate(g.baseline));
      const passed=rows.filter(eligible).length;
      const name=g=>(g.id.startsWith('us:')?'NWS':'WeatherCN')+' · '+g.id.slice(3)+' · '+hazard(g.hazard,t)+' · '+g.hours+' h';
      const summary=all?.length?metrics([['groups',all.length.toLocaleString(l)],
        ['scored',rows.length.toLocaleString(l)],['evaluated',passed.toLocaleString(l)]],t):'';
      const latest=all?.length?'<small>'+t('latestInput')+' · '+dated(Math.max(...all.map(g=>g.at)),l)+'</small>':'';
      body.innerHTML='<div class="fc-validation-state" role="status"><strong>'+
        (passed?t('historical'):all?t('insufficient'):t('unavailable'))+'</strong>'+
        (passed?'':'<span>'+t('withheld')+'</span>')+'</div>'+
        summary+latest+'<p>'+t('pilot')+'</p><p>'+t('criteria')+'</p>'+
        (rows.length?'<label>'+t('historical')+'<select>'+rows.map((g,i)=>option(i,name(g))).join('')+
          '</select></label><div class="fc-test-results" aria-live="polite"></div>':'');
      if(!rows.length) return;
      const pick=body.querySelector('select');
      const result=body.querySelector('.fc-test-results');
      pick.onchange=()=>{
        const g=rows[pick.value];
        result.innerHTML='<small>'+dated(g.at,l)+' · '+(eligible(g)?t('evaluated'):t('insufficient'))+'</small>'+
          testScores(g,l);
      };
      pick.onchange();
    };
  }
  function open(lat,lon,name,hours=24,id) {
    if(!validPoint({lat,lon})) return;
    const l=root.NDCore.lang(), dialog=document.createElement('dialog');
    dialog.className='fc-modal';
    dialog.setAttribute('aria-label',name);
    dialog.innerHTML='<button type="button">'+translator(l)('close')+' ×</button><section></section>';
    dialog.firstChild.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    root.NDPredictions.compact(dialog.lastChild,l,{id,lat,lon,name},hours);
    dialog.lastChild.addEventListener('click',e=>{if(e.target.closest('a[href^="#/predictions"]')) dialog.close();});
    dialog.showModal();
  }
  root.addEventListener('ndw-saved-places-changed',()=>{
    document.getElementById('predictionForecast')?.refreshSaved?.();
    document.getElementById('homeForecast')?.refreshSaved?.();
  });
  const refresh=()=>{if(!document.hidden) document.querySelectorAll('.fc,.pred-compact').forEach(el=>el.recheck?.());};
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,5*60000);
  // One boundary timer for every view. Never retain a detached forecast dialog.
  if(root.NDWeatherPanel) {
    const rollover=()=>setTimeout(()=>{refresh();rollover();},hour-Date.now()%hour+10);
    rollover();
  }
  root.NDForecast={mount,points,open,performancePanel,snapshot,publication,regionalMap,translator,json,cached,weatherDocument};
})(window);
