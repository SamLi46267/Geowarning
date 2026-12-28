/* Source-specific horizons are independent of the weather map time picker. */
(function (root) {
  'use strict';
  const H=3600000, D=24*H;
  const order=['river','drought','cyclone','quake'];
  const words={
    title:'Hazard outlooks|灾害展望|Perspectivas de riesgos|Risques à venir|Scenari di rischio|災害の見通し',
    guidance:'Model guidance · Check official warnings|模型参考 · 以官方预警为准|Modelos · Consulta avisos oficiales|Modèles · Consultez les alertes officielles|Modelli · Consulta gli avvisi ufficiali|モデル予測 · 公式警報を確認',
    river:'River floods|河流洪水|Inundaciones|Crues|Piene|河川の増水',
    drought:'Drought|干旱|Sequía|Sécheresse|Siccità|干ばつ',
    cyclone:'Cyclones|热带气旋|Ciclones|Cyclones|Cicloni|熱帯低気圧',
    quake:'Aftershocks|余震|Réplicas|Répliques|Repliche|余震',
    station:'Reference point|参考地点|Punto de referencia|Point de référence|Punto di riferimento|参照地点',
    usgs:'Mainshock area|主震区域|Zona del sismo|Zone du séisme|Area del sisma|本震の地域',
    storm:'Model track|模拟路径|Trayectoria simulada|Trajectoire simulée|Traiettoria simulata|予測経路',
    from:'from|距|de|de|da|基準',
    issued:'Issued|发布|Emisión|Émission|Emissione|発表',
    read:'Retrieved|获取|Consulta|Relevé|Recupero|取得',
    wait:'Loading outlooks…|加载中…|Cargando…|Chargement…|Caricamento…|読み込み中…',
    gap:'No current forecast available. Risk is unknown.|暂无有效预测，风险未知。|Sin previsión vigente. Riesgo desconocido.|Prévision indisponible. Risque inconnu.|Previsione non disponibile. Rischio sconosciuto.|有効な予測がなく、リスクは不明です。',
    flow:'Daily flow|日流量|Caudal diario|Débit journalier|Portata giornaliera|日流量',
    departure:'Weekly rainfall anomaly|周降水距平|Anomalía de lluvia semanal|Écart de pluie hebdomadaire|Anomalia piogge settimanali|週降水量の平年差',
    wind:'Peak wind near centre|中心附近最大风速|Viento máximo cerca del centro|Vent maximal près du centre|Vento massimo vicino al centro|中心付近の最大風速',
    chance:'Chance of ≥1 aftershock, M3+|至少一次 M3+ 余震概率|Probabilidad de ≥1 réplica M3+|Probabilité de ≥1 réplique M3+|Probabilità di ≥1 replica M3+|M3以上の余震が1回以上起こる確率',
    weeks:'Drier weeks|偏干周数|Semanas más secas|Semaines plus sèches|Settimane più secche|少雨の週',
    days:'Days above P95|高于 P95 天数|Días sobre P95|Jours au-dessus du P95|Giorni sopra P95|P95を超える日',
    high:'Above seasonal P95|超过同期 P95|Supera P95|Dépasse P95|Supera P95|平年のP95超',
    dry:'Below normal|低于常年|Inferior a lo normal|Sous la normale|Sotto la norma|平年より少ない',
    wet:'Above normal|高于常年|Superior a lo normal|Au-dessus de la normale|Sopra la norma|平年より多い',
    infoRiver:'P95 is the 95th percentile for this month at the model grid cell, 2011–20. High flow alone cannot confirm flooding.|P95 为该网格 2011–20 年同期月份的第 95 百分位。高流量不能确定洪灾。|P95 es el percentil 95 del mes en esta celda (2011–20). Un caudal alto no confirma inundaciones.|P95 est le 95e percentile mensuel de cette maille (2011–20). Un fort débit ne confirme pas une inondation.|P95 è il 95° percentile del mese nella cella (2011–20). La portata alta non conferma allagamenti.|P95はこの格子の同月の95パーセンタイル（2011～20年）。流量だけでは洪水を判断できません。',
    infoDrought:'Repeated dry weeks can increase drought stress. Rainfall alone cannot establish drought.|连续少雨可能加重干旱，仅凭降水不能确定旱情。|Varias semanas secas pueden agravar la sequía. La lluvia por sí sola no la confirma.|Plusieurs semaines sèches peuvent accentuer la sécheresse. La pluie seule ne suffit pas pour la confirmer.|Più settimane secche possono aggravare la siccità. La sola pioggia non basta per confermarla.|少雨が続くと干ばつが悪化する可能性があります。降水量だけでは判断できません。',
    infoCyclone:'One ECMWF model run. A candidate track may never become a cyclone. Check official local forecasts.|单次 ECMWF 模拟。候选路径可能不会形成气旋，请查看当地官方预报。|Una simulación de ECMWF. El ciclón podría no formarse. Consulta el pronóstico oficial.|Une simulation du CEPMMT. Le cyclone pourrait ne pas se former. Consultez les bulletins officiels.|Una simulazione ECMWF. Il ciclone potrebbe non formarsi. Consulta le previsioni ufficiali.|ECMWFの単一予測です。熱帯低気圧が発生しない場合もあります。公式情報をご確認ください。',
    infoQuake:'USGS probability for the entire interval near a known earthquake. The next earthquake cannot be predicted.|USGS 给出的已发生地震附近整个时段的余震概率。无法预测下一次地震。|Probabilidad USGS para todo el intervalo cerca del sismo registrado. No se puede predecir el próximo sismo.|Probabilité USGS pour toute la période près du séisme observé. Le prochain séisme reste imprévisible.|Probabilità USGS nell’intero periodo vicino al sisma osservato. Il prossimo terremoto non è prevedibile.|本震付近での対象期間全体のUSGS確率です。次の地震の予知はできません。'
  };
  const source={
    river:['GloFAS · Open-Meteo','https://open-meteo.com/en/docs/flood-api','flow','m³/s'],
    drought:['ECMWF EC46 · Open-Meteo','https://open-meteo.com/en/docs/seasonal-forecast-api','departure','mm'],
    cyclone:['ECMWF IFS · Open Data','https://www.ecmwf.int/en/forecasts/datasets/open-data','wind','km/h'],
    quake:['USGS · OAF','https://earthquake.usgs.gov/data/oaf/overview.php','chance','%']
  };
  const paths=[
    'M2 10q3 3 5 0t5 0 5 0 5 0M2 16q3 3 5 0t5 0 5 0 5 0M6 5l3-3 3 3M9 2v5',
    'M4 12a8 8 0 0 1 16 0M2 12h20M4 17h8l-2 4M12 17l2-5M12 17l4 4M18 16h3',
    'M11 8a4.1 4.1 0 1 0 2 8 4.1 4.1 0 1 0-2-8M3 12a9 9 0 0 1 17-4M21 12a9 9 0 0 1-17 4',
    'M2 12h4l2-6 4 14 4-17 2 9h4'
  ];
  const text=(l,key)=>words[key].split('|')[Math.max(0,['en','zh','es','fr','it','ja'].indexOf(l))];
  const ok=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
  const point=p=>ok(p?.lat,-90,90)&&ok(p?.lon,-180,180);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rad=Math.PI/180;
  const distance=(a,b)=>Math.round(6371*Math.acos(Math.min(1,Math.max(-1,Math.sin(a.lat*rad)*Math.sin(b.lat*rad)+
    Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos((a.lon-b.lon)*rad)))));
  function records(key,feed,now) {
    if(!Array.isArray(feed?.rows)||!ok(feed.checked,now-({river:36,drought:72,cyclone:36,quake:12}[key])*H,now+300000)||
      !Number.isFinite(feed.until)||feed.until<=now)return [];
    const out=[];
    for(const r of feed.rows){
      if(!point(r)||!Array.isArray(r.series)||typeof r.name!=='string'||!r.name.trim())continue;
      if(['quake','cyclone'].includes(key)&&(!ok(r.issued,1,now)||!Number.isFinite(r.until)||r.until<=now))continue;
      const series=r.series.filter(v=>{
        if(!Array.isArray(v)||!Number.isSafeInteger(v[0])||!Number.isFinite(v[1]))return false;
        switch(key) {
          case 'river': return v[0]+D>now&&v[0]<=now+7*D&&ok(v[1],0,500000)&&ok(v[2],0,500000);
          case 'drought': return v[0]+7*D>now&&v[0]<=now+28*D&&ok(v[1],-5000,5000);
          case 'cyclone': return v[0]>now&&v[0]<=r.issued+120*H&&ok(v[1],0,576)&&ok(v[2],-90,90)&&ok(v[3],-180,180);
          case 'quake': return ok(v[1],0,1)&&Number.isSafeInteger(v[2])&&v[2]>Math.max(now,v[0])&&v[0]>=r.issued-D;
        }
      });
      if(series.length)out.push({...r,series,...(key==='cyclone'?{lat:series[0][2],lon:series[0][3]}:{})});
    }
    return out;
  }
  function mount(host,l,signal){
    const t=k=>text(l,k);
    const format=(n,d=1)=>n.toLocaleString(l,{maximumFractionDigits:d});
    const stamp=(ms,clock=true)=>new Date(ms).toLocaleString(l,{month:'short',day:'numeric',...(clock?{year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}:{}),timeZone:'UTC'});
    let feeds,place,key='river',rows=[],row=0,index=0;
    host.innerHTML='<header><h2>'+t('title')+'</h2><small>'+t('guidance')+'</small></header>'+
      '<div class="hz-choices" role="group" aria-label="'+t('title')+'">'+order.map((k,i)=>
      '<button data-hz="'+k+'" type="button" aria-pressed="'+(k===key)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[i]+'"/></svg>'+t(k)+'</button>').join('')+
      '</div><div class="hz-display"><p role="status">'+t('wait')+'</p></div>';
    const panel=host.querySelector('.hz-display');
    function draw(){
      const feed=feeds[key],r=rows[row];
      const [credit,link,measure,unit]=source[key];
      const url=key==='quake'&&/^[a-z0-9_-]+$/i.test(r?.id||'')?'https://earthquake.usgs.gov/earthquakes/eventpage/'+r.id+'/oaf/overview':link;
      const sourceLine='<footer><a target="_blank" rel="noopener noreferrer" href="'+url+'">'+credit+' ↗</a>'+
        (key==='quake'?'':'<a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>')+
        (Number.isFinite(feed?.checked)?'<span>'+t('read')+' · '+stamp(feed.checked)+' UTC</span>':'')+'</footer>';
      if(!r){
        panel.innerHTML='<p role="status">'+t('gap')+'</p>'+sourceLine;
        return;
      }
      const v=r.series[index],storm=key==='cyclone',quake=key==='quake',dry=key==='drought';
      const amount=n=>quake?(n>0&&n<.0001?'&lt;0.01':n<1&&n>.9999?'&gt;99.99':format(100*n,2)):(dry&&n>0?'+':'')+format(n,2);
      const end=quake?v[2]:storm?null:v[0]+(dry?7:1)*D-1;
      const when=stamp(v[0],true)+(end?' – '+stamp(end,true):'')+' UTC';
      const coord=storm?[v[2],v[3]]:[r.lat,r.lon];
      const position=(y,x)=>'left:'+((x+180)/3.6)+'%;top:'+((90-y)/1.8)+'%';
      const max=Math.max(.01,...r.series.map(d=>Math.abs(d[1])));
      const reference=k=>k.name+(point(place)?' · '+format(distance(place,k))+' km':'');
      const include=storm?r.series.map(d=>({lat:d[2],lon:d[3],name:stamp(d[0])})):rows;
      const detail=key==='river'?'P95 · '+format(v[2],2)+(v[1]>v[2]?' · '+t('high'):'')+
        (ok(v[3],0,500000)&&ok(v[4],v[3],500000)?' · P25–75 '+format(v[3])+'–'+format(v[4])+' m³/s':''):
        dry&&v[1]!==0?t(v[1]<0?'dry':'wet'):r.issued?t('issued')+' · '+stamp(r.issued)+' UTC':'';
      const signalCount=key==='river'?r.series.filter(q=>q[1]>q[2]).length:dry?r.series.filter(q=>q[1]<0).length:null;
      const summary=signalCount===null?'':'<span class="hz-summary">'+t(dry?'weeks':'days')+' <b>'+signalCount+' / '+r.series.length+'</b></span>';
      const focusName=t(storm?'storm':quake?'usgs':'station');
      const pointName=point(place)&&place.name?' · '+t('from')+' '+esc(place.name):'';
      panel.innerHTML='<div class="hz-data"><div class="hz-geo"><div class="hz-earth" role="group" aria-label="'+focusName+'">'+
        (storm?'<svg viewBox="0 0 360 180" aria-hidden="true">'+r.series.slice(1).map((d,i)=>{
          const a=r.series[i];
          return d[0]-a[0]===6*H&&Math.abs(a[3]-d[3])<180?'<path d="M'+(a[3]+180)+' '+(90-a[2])+'L'+(d[3]+180)+' '+(90-d[2])+'"/>':'';
        }).join('')+'</svg>':'')+
        include.map((p,i)=>'<button type="button" data-site="'+i+'" style="'+position(p.lat,p.lon)+'" aria-pressed="'+(i===(storm?index:row))+'" title="'+esc(p.name)+'" aria-label="'+esc(p.name)+'"></button>').join('')+
        '<span>'+format(coord[0],2)+'°, '+format(coord[1],2)+'°</span></div></div>'+
        '<div class="hz-readout"><label>'+focusName+pointName+'<select data-hz-site>'+
        rows.map((p,i)=>'<option value="'+i+'"'+(i===row?' selected':'')+'>'+esc(reference(p))+'</option>').join('')+
        '</select></label>'+(quake?'<b class="hz-location">'+esc(reference(r))+'</b>':'')+summary+'<div aria-live="polite"><small>'+t(measure)+'</small><strong>'+amount(v[1])+' <em>'+unit+'</em></strong>'+
        '<div>'+when+'</div><small>'+detail+'</small></div></div></div>'+
        '<div class="hz-series">'+r.series.map((d,i)=>{
          const short=quake?Math.round((d[2]-d[0])/D)+' d':stamp(d[0],false)+(storm?' '+new Date(d[0]).toISOString().slice(11,16):'');
          return '<button type="button" data-time="'+i+'" aria-pressed="'+(index===i)+'"><span>'+short+'</span>'+
          '<b>'+amount(d[1])+'</b><i style="--pct:'+Math.abs(d[1])*100/max+'%" data-negative="'+(d[1]<0)+'"></i></button>';
        }).join('')+'</div><p>'+t('info'+key[0].toUpperCase()+key.slice(1))+'</p>'+sourceLine;
    }
    function switchTo(k,preserve=false){
      const prior=preserve&&rows[row],time=prior&&prior.series[index][0];
      key=k;
      host.dataset.hazard=k;
      for(const b of host.querySelectorAll('[data-hz]'))b.setAttribute('aria-pressed',b.dataset.hz===key);
      if(!feeds)return;
      rows=records(key,feeds[key],Date.now());
      if(point(place))rows.sort((a,b)=>distance(a,place)-distance(b,place));
      row=Math.max(0,rows.findIndex(r=>r.name===prior?.name));
      index=Math.max(0,rows[row]?.series.findIndex(v=>v[0]===time)??0);
      draw();
    }
    function select(i,j,focus){
      row=i;index=j;
      const left=panel.querySelector('.hz-series').scrollLeft;
      draw();
      panel.querySelector('.hz-series').scrollLeft=left;
      panel.querySelector(focus)?.focus({preventScroll:true});
    }
    host.onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      const {hz,site,time}=btn.dataset;
      if(hz)switchTo(hz);
      if(site!==undefined)select(key==='cyclone'?row:+site,key==='cyclone'?+site:0,'[data-site="'+site+'"]');
      if(time!==undefined)select(row,+time,'[data-time="'+time+'"]');
    };
    host.onchange=e=>{if(e.target.matches('[data-hz-site]'))select(+e.target.value,0,'[data-hz-site]');};
    const check=()=>{
      if(!feeds)return;
      const valid=records(key,feeds[key],Date.now());
      if(valid.length!==rows.length||valid.some(v=>v.series.length!==rows.find(a=>a.name===v.name)?.series.length))switchTo(key,true);
    };
    const timer=setInterval(check,60000);
    signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
    root.document.addEventListener('visibilitychange',check,{signal});
    fetch('public-data/disaster-outlook.json',{signal,cache:'no-cache',credentials:'omit'})
      .then(r=>r.ok?r.json():null).catch(()=>null).then(data=>{
        if(signal.aborted)return;
        feeds=data?.version===1&&data.feeds||{};
        switchTo(key);
      });
    return {update(p){
      if(place?.lat===p?.lat&&place?.lon===p?.lon)return;
      place=p;switchTo(key);
    }};
  }
  const api={mount,records,text};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NDDisasterOutlook=api;
})(typeof window==='object'?window:globalThis);
