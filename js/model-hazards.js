/* Trace the specialist products independently. Each keeps its own clock, unit and coverage. */
(function (root) {
  'use strict';
  // Both route scripts load in parallel. Resolve the provider at use time,
  // once the router has awaited both files, regardless of download order.
  const getOutlook = () => typeof module === 'object' ? require('./disaster-outlook.js') : root.NDDisasterOutlook;
  const day = 86400000;
  const products = {
    river: ['GloFAS', 'Open-Meteo', 'https://open-meteo.com/en/docs/flood-api', 'flow', 'm³/s', 'station'],
    drought: ['ECMWF EC46', 'Open-Meteo', 'https://open-meteo.com/en/docs/seasonal-forecast-api', 'departure', 'mm', 'station'],
    cyclone: ['ECMWF IFS', 'Open Data', 'https://www.ecmwf.int/en/forecasts/datasets/open-data', 'wind', 'km/h', 'storm'],
    quake: ['USGS', 'OAF', 'https://earthquake.usgs.gov/data/oaf/overview.php', 'chance', '%', 'usgs']
  };
  const languages = ['en','zh','es','fr','it','ja'];
  const copy = {
    steps: 'How this result is calculated|计算过程|Cómo se calcula|Détail du calcul|Come si calcola|計算のしくみ',
    inputs: 'Inputs|输入|Datos de entrada|Entrées|Dati in ingresso|入力',
    calculation: 'Calculation|计算|Cálculo|Calcul|Calcolo|計算',
    output: 'Output|输出|Resultado|Résultat|Risultato|結果',
    flowData: 'GloFAS daily flow and the monthly P95 for this cell (2011–20).|GloFAS 日流量和网格同期 P95（2011–20 年）。|Caudal diario GloFAS y P95 mensual de esta celda (2011–20).|Débit quotidien GloFAS et P95 du mois pour cette maille (2011–20).|Portata giornaliera GloFAS e P95 mensile della cella (2011–20).|GloFASの日流量と同じ格子の同月のP95（2011～20年）。',
    flowRule: 'Subtract P95 from the forecast flow. A positive difference exceeds the threshold.|预报流量减去 P95，差值为正代表超出阈值。|Resta el P95 al caudal previsto. Un valor positivo supera el umbral.|Débit prévu moins le P95. Une différence positive indique un dépassement.|Portata prevista meno P95. Un valore positivo indica il superamento della soglia.|予測流量からP95を引きます。正の値なら基準を超えます。',
    weeklyData: 'EC46 supplies one rainfall anomaly per available week.|EC46 提供各可用周的降水距平。|EC46 aporta una anomalía de lluvia por semana disponible.|EC46 fournit un écart de pluie par semaine disponible.|EC46 fornisce uno scarto di pioggia per ogni settimana disponibile.|EC46の週ごとの降水量の平年差です。',
    dryRule: 'Count 1 for each week below 0 mm, otherwise 0.|距平低于 0 毫米的周计 1，否则计 0。|Suma 1 por cada semana con anomalía inferior a 0 mm y 0 en los demás casos.|Compter 1 pour chaque semaine avec un écart inférieur à 0 mm, sinon 0.|Conta 1 per ogni settimana con scarto sotto 0 mm, altrimenti 0.|平年差が0 mm未満の週を1、それ以外を0として合計します。',
    dryShare: 'Drier weeks / available weeks|偏干周数 / 可用周数|Semanas más secas / disponibles|Semaines plus sèches / disponibles|Settimane più secche / disponibili|少雨の週数 / データのある週数',
    trackData: 'ECMWF IFS run and selected forecast time, both in UTC.|ECMWF IFS 起报时间与所选预报时间（UTC）。|Inicio de la simulación ECMWF IFS y hora prevista en UTC.|Départ du calcul ECMWF IFS et heure de prévision en UTC.|Avvio del modello ECMWF IFS e ora di previsione in UTC.|ECMWF IFSの初期時刻と選択した予測時刻（UTC）。',
    trackRule: 'Forecast time minus run time gives the lead time.|预报时间减去起报时间得到预报时效。|Hora prevista menos hora inicial de la simulación.|Échéance de la prévision moins heure de départ du calcul.|Ora prevista meno ora di avvio del modello.|予測時刻と初期時刻の差が予測時間です。',
    trackDirect: 'IFS provides the centre and peak wind. GeoWarning displays wind in km/h.|IFS 提供中心位置和最大风速，风速以千米/小时显示。|IFS aporta el centro y el viento máximo. GeoWarning lo muestra en km/h.|IFS fournit le centre et le vent maximal, affiché en km/h.|IFS fornisce il centro e il vento massimo, mostrato in km/h.|中心位置と最大風速はIFSの値です。風速はkm/hで表示します。',
    quakeData: 'USGS supplies the probability from 0 to 1 for this entire interval.|USGS 提供整个时段的概率，范围为 0 到 1。|USGS proporciona la probabilidad de 0 a 1 para todo el intervalo.|L’USGS fournit une probabilité de 0 à 1 pour tout l’intervalle.|USGS fornisce la probabilità da 0 a 1 per l’intero intervallo.|USGSが全期間の確率を0～1の値で提供します。',
    quakeRule: 'GeoWarning multiplies by 100 to display a percentage.|GeoWarning 乘以 100 转为百分比。|GeoWarning multiplica por 100 para mostrar el porcentaje.|GeoWarning multiplie par 100 pour afficher un pourcentage.|GeoWarning moltiplica per 100 per mostrare la percentuale.|GeoWarningが100倍してパーセントで表示します。',
    source: 'Data source|数据来源|Fuente|Source|Fonte|情報源',
    period: 'Forecast period|预测时段|Período|Période|Periodo|予測期間',
    ref: 'Model grid|模型网格|Celda del modelo|Maille du modèle|Griglia del modello|モデル格子',
    refNote: 'This value describes one model grid cell. Coverage varies by location.|此数值描述一个模型网格，覆盖范围因地而异。|El valor corresponde a una celda. La cobertura varía según la ubicación.|Cette valeur concerne une maille du modèle. La couverture dépend du lieu.|Il valore si riferisce a una cella del modello. La copertura varia in base al luogo.|モデルの格子ごとの値です。対象範囲は場所によって異なります。',
    main: 'Known earthquake|已发生地震|Sismo registrado|Séisme observé|Sisma rilevato|発生済みの地震',
    comparison: 'Seasonal reference|同期基准|Referencia estacional|Référence saisonnière|Riferimento stagionale|季節の基準',
    matched: 'Near normal|与常年持平|En la media|Dans la normale|Nella norma|平年並み',
    notHigh: 'At or below P95|不高于 P95|Igual o inferior al P95|Au niveau du P95 ou moins|Al P95 o inferiore|P95以下',
    center: 'Forecast centre|预报中心位置|Centro previsto|Centre prévu|Centro previsto|予想中心位置',
    result: 'Interpretation|解读|Interpretación|Interprétation|Interpretazione|解釈',
    more: 'At least one M3+|至少一次 M3+|Al menos una M3+|Au moins une M3+|Almeno una M3+|M3以上が1回以上',
    probability: 'Aftershock chance|余震概率|Probabilidad de réplica|Probabilité de réplique|Probabilità di replica|余震の確率',
    stale: 'Outdated snapshot|快照已过期|Datos desactualizados|Données périmées|Dati scaduti|期限切れのデータ',
    noData: 'No current data|暂无有效数据|Sin datos vigentes|Données indisponibles|Dati non disponibili|最新データなし',
    riverSource: 'GeoWarning pairs daily discharge with the historical P95 for the same grid cell and month.|将日流量与同一网格同一月份的历史第 95 百分位对比。|Se compara el caudal diario con el P95 histórico de la misma celda y mes.|Le débit journalier est comparé au P95 historique de la même maille et du même mois.|La portata giornaliera si confronta con il P95 storico della stessa cella e dello stesso mese.|同じ格子と月の過去のP95と日流量を比較します。',
    droughtSource: 'EC46 measures weekly precipitation relative to normal. Negative values indicate a drier week.|EC46 显示周降水量相对常年的偏差。负值代表偏干。|EC46 compara la lluvia semanal con la normal. Un valor negativo indica menos lluvia.|EC46 compare la pluie hebdomadaire à la normale. Une valeur négative indique une semaine plus sèche.|EC46 confronta le piogge settimanali con la norma. Un valore negativo indica una settimana più secca.|EC46は週間降水量の平年差を示します。負の値は平年より少ないことを意味します。',
    cycloneSource: 'IFS supplies a possible track and the peak wind near its centre at each forecast time.|IFS 提供可能的路径及各预报时刻中心附近最大风速。|IFS aporta una trayectoria posible y el viento máximo cerca del centro en cada paso.|IFS fournit une trajectoire possible et le vent maximal près du centre à chaque échéance.|IFS fornisce una traiettoria possibile e il vento massimo vicino al centro a ogni scadenza.|IFSは各予測時刻の進路と中心付近の最大風速を示します。',
    quakeSource: 'USGS estimates the chance of aftershocks near an earthquake that has already occurred.|USGS 估算已发生地震附近的余震概率。|USGS estima la probabilidad de réplicas cerca de un sismo registrado.|L’USGS estime la probabilité de répliques à proximité du séisme observé.|USGS stima la probabilità di repliche vicino al terremoto già avvenuto.|USGSは発生した地震の周辺で余震が起こる確率を推定します。'
  };
  const paths = {
    river:'M2 12q2.5 3 5 0t5 0 5 0 5 0M2 17q2.5 3 5 0t5 0 5 0 5 0M8 7l4-4 4 4m-4-4v6',
    drought:'M5 12a7 7 0 1 1 14 0M2 12h20m-18 5h7l-3 5m3-5 2-5m-2 5 5 4m1-4h4',
    cyclone:'M8.5 12a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0ZM12 2C-2 4 3 20 13 17M12 22C26 20 21 4 11 7',
    quake:'M2 12h4l2-6 4 14 4-17 2 9h4',
    source:'M4 6a8 3.5 0 1 0 16 0A8 3.5 0 1 0 4 6Zm0 0v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
    scope:'M4 10a8 8 0 1 1 16 0q0 5-8 12-8-7-8-12Zm5 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
    result:'M3 3v17h18M7 14l5-5 3 3 6-8m-6 0h6v6'
  };
  const icon = k => '<svg class="mxh-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const validKey = k => Object.hasOwn(products,k) ? k : 'river';
  const validDate = ms => Number.isSafeInteger(ms) && ms>0 && ms<8.64e15;

  // Use the same parser as the Predictions panel. Gaps stay empty, even after expiry in an open tab.
  function sample(doc,key,now,name,start,selectedEnd) {
    const feed=doc?.version===1 ? doc.feeds?.[key] : null;
    const rows=getOutlook().records(key,feed,now);
    const checked=validDate(feed?.checked) && feed.checked<=now+300000 ? feed.checked : null;
    const stale=checked!==null && (feed.until<=now || checked<now-({river:36,drought:72,cyclone:36,quake:12}[key])*3600000);
    const row=rows.find(r=>(r.id || r.name)===name) || rows[0];
    if (!row) return {checked, stale, rows};
    // USGS issues several intervals with the same start but different ends.
    const v=row.series.find(v=>v[0]===start && (key!=='quake' || selectedEnd==null || v[2]===selectedEnd)) || row.series[0];
    const end=key==='quake' ? v[2] : key==='cyclone' ? null : v[0]+(key==='drought'?7:1)*day;
    const position=key==='cyclone'?[v[2],v[3]]:[row.lat,row.lon];
    return {checked,stale,rows,row,v,end,position};
  }

  // Explanations operate on exactly the rows accepted by the shared outlook validator.
  // Keep native provider probabilities and model tracks separate from our derived summaries.
  function breakdown(key,{v,row,end,position},language) {
    if(!v || !row || !Object.hasOwn(products,key)) return null;
    const lang=languages.includes(language)?language:'en';
    const tr=k=>copy[k]?copy[k].split('|')[languages.indexOf(lang)]:getOutlook().text(lang,k);
    const fmt=n=>n.toLocaleString(lang,{maximumSignificantDigits:12});
    const signed=n=>(n>0?'+':'')+fmt(n);
    const clock=ms=>new Date(ms).toISOString().slice(0,16).replace('T',' ');
    const span=(from,to)=>clock(from)+' – '+clock(to)+' UTC';
    const x=v[1];
    let input, calculation, output, window;
    if(key==='river') {
      const ref=v[2];
      input=[fmt(x)+' m³/s · P95 '+fmt(ref)+' m³/s',tr('flowData')];
      calculation=[fmt(x)+' − '+fmt(ref)+' = '+fmt(x-ref)+' m³/s',tr('flowRule')];
      output=[fmt(x)+(x>ref?' > ':x===ref?' = ':' < ')+fmt(ref)+' m³/s',tr(x>ref?'high':'notHigh')];
      window=span(v[0],end);
    } else if(key==='drought') {
      const weeks=row.series.map(a=>a[1]);
      const flags=weeks.map(n=>Number(n<0));
      const count=flags.reduce((sum,n)=>sum+n,0);
      input=[weeks.map(signed).join(' · ')+' mm',tr('weeklyData')];
      calculation=[flags.join(' + ')+' = '+count,tr('dryRule')];
      output=[count+' / '+weeks.length,tr('dryShare')];
      window=span(row.series[0][0],row.series[row.series.length-1][0]+7*day);
    } else if(key==='cyclone') {
      const lead=(v[0]-row.issued)/3600000;
      const part=ms=>clock(ms).slice(clock(v[0]).slice(0,10)===clock(row.issued).slice(0,10)?11:0);
      input=[clock(row.issued)+' → '+clock(v[0]),tr('trackData')];
      calculation=[part(v[0])+' − '+part(row.issued)+' = '+fmt(lead)+' h',tr('trackRule')];
      output=[position.map(n=>fmt(n)+'°').join(', ')+' · '+fmt(x)+' km/h',tr('trackDirect')];
      window=clock(v[0])+' UTC';
    } else {
      input=[fmt(x),tr('quakeData')];
      calculation=[fmt(x)+' × 100 = '+fmt(x*100),tr('quakeRule')];
      output=[fmt(x*100)+'%',tr('chance')];
      window=span(v[0],end);
    }
    return {window,steps:[input,calculation,output]};
  }

  function equation(key,current,lang,text) {
    const path=breakdown(key,current,lang);
    if(!path) return '';
    const labels=['inputs','calculation','output'];
    return '<section class="mxh-math" aria-label="'+text('steps')+'">'+
      '<div class="mxh-heading"><strong>'+text('steps')+'</strong><small>'+esc(path.window)+'</small></div>'+
      '<ol>'+path.steps.map(([value,caption],i)=>'<li><span>'+text(labels[i])+'</span>'+
        '<b>'+esc(value)+'</b><small>'+esc(caption)+'</small></li>').join('')+'</ol></section>';
  }

  // Animate the paths themselves so a signal stays attached during responsive reflow.
  function links(join) {
    const draw=(cls,d)=>'<svg class="'+cls+'" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">'+
      d.map((p,i)=>'<g class="mxh-path'+i+'"><path d="'+p+'"/><path pathLength="100" d="'+p+'"/></g>').join('')+'</svg>';
    return '<span class="mxh-wire '+(join?'mxh-join':'mxh-pass')+'">'+
      draw('mxh-wide',join?['M0 24C60 24 40 50 100 50','M0 76C60 76 40 50 100 50']:['M0 50H100'])+
      draw('mxh-narrow',join?['M24 0C24 60 50 40 50 100','M76 0C76 60 50 40 50 100']:['M50 0V100'])+'</span>';
  }

  function mount(host,language,options={}) {
    const outlook=getOutlook();
    const lang=languages.includes(language)?language:'en';
    const text=k=>copy[k]?copy[k].split('|')[languages.indexOf(lang)]:outlook.text(lang,k);
    const stamp=ms=>new Date(ms).toLocaleString(lang,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
    const period=a=>{
      if(key!=='quake') return stamp(a[0]);
      const short=new Date(a[0]).toLocaleString(lang,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
      const days=(a[2]-a[0])/day;
      return short+' · '+days.toLocaleString(lang,{style:'unit',unit:'day',unitDisplay:'short'});
    };
    const amount=(n,d=2)=>n.toLocaleString(lang,{maximumFractionDigits:d});
    const percent=n=>n>0&&n<.0001?'<0.01%':n<1&&n>.9999?'>99.99%':amount(100*n)+'%';
    const abort=new AbortController();
    const {signal}=abort;
    const box=document.createElement('div');
    box.className='mxh';
    box.innerHTML='<div class="mxh-tabs" role="group" aria-label="'+text('title')+'">'+Object.keys(products).map(k=>
      '<button type="button" data-mxh-key="'+k+'">'+icon(k)+text(k)+'</button>').join('')+'</div>'+
      '<div class="mxh-stage"></div>';
    host.append(box);
    const stage=box.querySelector('.mxh-stage');
    let key=validKey(options.key), name, start, selectedEnd, active=3, doc, loading=true, current, explain;
    const option=(index,label,selected)=>'<option value="'+index+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
    function draw(focus) {
      for(const b of box.querySelectorAll('[data-mxh-key]')) b.setAttribute('aria-pressed',String(b.dataset.mxhKey===key));
      current=sample(doc,key,Date.now(),name,start,selectedEnd);
      const {checked,stale,rows,row,v,end,position}=current;
      const [provider,via,url,measure,unit,place]=products[key];
      const quake=key==='quake', storm=key==='cyclone', river=key==='river', dry=key==='drought';
      const geo=position?.map(n=>amount(n,3)+'°').join(', ');
      const when=v ? stamp(v[0])+(end?' – '+stamp(end):'')+' UTC' : '';
      const quality='info'+key[0].toUpperCase()+key.slice(1);
      const display=v ? quake ? percent(v[1]) : (dry&&v[1]>0?'+':'')+amount(v[1])+' '+unit : '—';
      name=row?.id || row?.name;
      start=v?.[0];
      selectedEnd=key==='quake'?v?.[2]:undefined;
      const location=row?.name || text('noData');
      const summary=!v?'—':river?'P95 · '+amount(v[2])+' '+unit:dry?
        row.series.filter(a=>a[1]<0).length+' / '+row.series.length:storm?geo:display;
      const titles=[text('source'),text(place),text(quake?'probability':measure),
        text(river?'comparison':dry?'weeks':storm?'center':'chance')];
      const cards=[
        [provider,via,'source'],
        [location,v?(quake?text('main'):storm?text('storm'):text('ref')):'','scope'],
        [quake?text('more'):display,when,key],
        [summary,river&&v?text(v[1]>v[2]?'high':'notHigh'):dry&&v?text(v[1]<0?'dry':v[1]>0?'wet':'matched'):'','result']
      ];
      const notes=[text(key+'Source'),[geo,river||dry?text('refNote'):text(key+'Source')].filter(Boolean).join(' · '),
        [text(measure),display,when].join(' · '),text(quality)];
      explain=()=>{
        for(const b of stage.querySelectorAll('[data-mxh-node]')) b.setAttribute('aria-pressed',String(+b.dataset.mxhNode===active));
        stage.querySelector('.mxh-note').innerHTML='<b>'+titles[active]+'</b> '+esc(!v&&active===2?text('noData'):notes[active]);
      };
      const href=quake&&/^[a-z0-9_-]+$/i.test(row?.id||'')?
        'https://earthquake.usgs.gov/earthquakes/eventpage/'+row.id+'/oaf/overview':url;
      const node=i=>'<button type="button" class="mxh-node mxh-node'+i+'" data-mxh-node="'+i+'" aria-pressed="'+(i===active)+'">'+
        '<span>'+icon(cards[i][2])+titles[i]+'</span><strong>'+esc(cards[i][0])+'</strong>'+
        (cards[i][1]?'<small>'+esc(cards[i][1])+'</small>':'')+'</button>';
      const link=(to,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+to+'">'+label+
        ' <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 14 14 2M4 2h10v10"/></svg></a>';
      stage.innerHTML=(row?'<div class="mxh-pick"><label>'+text(place)+'<select data-mxh-site>'+
        rows.map((r,i)=>option(i,r.name,r===row)).join('')+'</select></label>'+
        '<label>'+text('period')+' · UTC<select data-mxh-time>'+row.series.map((a,i)=>
          option(i,period(a),a===v)).join('')+'</select></label></div>':
        '<p class="mxh-gap" role="status">'+(loading?text('wait'):(stale?text('stale')+' · ':'')+text('gap'))+'</p>')+
        '<div class="mxh-graph" data-current="'+!!row+'" role="group" aria-label="'+text(key)+'">'+node(0)+node(1)+links(true)+node(2)+links(false)+node(3)+'</div>'+
        '<p class="mxh-note" aria-live="polite"></p>'+
        equation(key,current,lang,text)+
        '<div class="mxh-footer">'+link(href,provider+' · '+via)+(quake?'':link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'))+
        (row?.issued?'<span>'+text('issued')+' · '+stamp(row.issued)+' UTC</span>':'')+
        (checked?'<span>'+text('read')+' · '+stamp(checked)+' UTC</span>':'')+'</div>'+
        '<p class="mxh-guidance">'+text('guidance')+'</p>';
      explain();
      if(focus) stage.querySelector(focus)?.focus({preventScroll:true});
    }

    box.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(b.hasAttribute('data-mxh-key')){
        key=validKey(b.dataset.mxhKey);
        name=start=selectedEnd=undefined;
        active=3;
        draw();
      } else if (b.hasAttribute('data-mxh-node')) {
        active=+b.dataset.mxhNode;
        explain();
      }
    },{signal});
    box.addEventListener('change',e=>{
      if(e.target.matches('[data-mxh-site]')){
        const selected=current.rows[e.target.value];
        name=selected?.id || selected?.name;
        start=selectedEnd=undefined;
        draw('[data-mxh-site]');
      } else if(e.target.matches('[data-mxh-time]')){
        const period=current.row?.series[e.target.value];
        start=period?.[0];
        selectedEnd=key==='quake'?period?.[2]:undefined;
        draw('[data-mxh-time]');
      }
    },{signal});
    function refresh() {
      if(loading || signal.aborted) return;
      const next=sample(doc,key,Date.now(),name,start,selectedEnd);
      if(next.rows.length!==current.rows.length || next.stale!==current.stale ||
         next.rows.some((r,i)=>r.series.length!==current.rows[i].series.length)) draw();
    }
    draw();
    const timer=setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh,{signal});
    const timeout=setTimeout(()=>{if(loading){loading=false;draw();}},12000);
    Promise.resolve(options.snapshot || fetch('public-data/disaster-outlook.json',{signal,cache:'no-cache',credentials:'omit'}).then(r=>r.ok?r.json():null))
      .catch(()=>null).then(value=>{
        if(signal.aborted)return;
        clearTimeout(timeout);
        doc=value;
        loading=false;
        draw();
      });
    return ()=>{abort.abort();clearTimeout(timeout);clearInterval(timer);box.remove();};
  }
  const api={mount,sample,breakdown};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NDModelHazards=api;
})(typeof window==='object'?window:globalThis);
