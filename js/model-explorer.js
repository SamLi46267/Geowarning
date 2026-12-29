/* A viewer over the same validated data the Predictions cards use.
   What If edits never pass back to the forecast, archive or notification state. */
(function(root) {
  'use strict';
  const {icon,board,number}=root.NDModelNetwork;
  const {archive,live,simulate}=root.NDModelTrace;
  const {keys,hour}=root.NDWeatherModel;
  const {labels}=root.NDWeatherFusion;
  const datePart=time=>new Date(time).toISOString().slice(0,10);
  const utc=time=>new Date(time).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const pct=p=>!Number.isFinite(p)?'—':p>0&&p<.0001?'&lt;0.01%':p<1&&p>.9999?'&gt;99.99%':Number((100*p).toFixed(2))+'%';
  const units=['mm','km/h','°C','°C'];
  const thresholds=['≥ 25 mm','≥ 60 km/h','≥ 35 °C','≤ −10 °C'];
  const button=(k,name,ico,selected)=>'<button type="button" data-option="'+k+'" aria-pressed="'+selected+'">'+(ico?icon(ico):'')+'<span>'+name+'</span></button>';
  const press=(host,val)=>host.querySelectorAll('[data-option]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.option===val));
  const group=(host,fn)=>host.onclick=e=>{const b=e.target.closest('button[data-option]');if(b)fn(b.dataset.option);};
  const fixture='world:tokyo', demoDate='2026-08-11';
  const providers={ECMWF:['aifs','aifsEns','ifs'],ICON:['icon'],GEM:['gem'],CMA:['cma']};
  const fetchDoc=(name,optional=false)=>{
    const fc=root.NDForecast;
    const request=fc.cached('explorer-'+name,()=>fc.json('public-data/weather-'+name+'.json'),hour/4);
    return optional?request.catch(()=>null):request;
  };
  function mount(host,l,params,tools) {
    const t=root.NDModelCopy(l), {captured,back,pointName,publicKey,esc}=tools;
    const direct=params.explore==='live'||params.source==='live';
    const example=!direct&&(params.explore==='guide'||params.source==='guide'||
      (['lab','whatif','hazards'].includes(params.explore)&&!params.place&&!params.date&&!params.source));
    const historical=!example&&!direct;
    const guide=root.NDModelGuide, g=guide.strings(l);
    let key=keys.includes(params.key)?params.key:example?'gust':'precip';
    let pointId=example?'world:baghdad':publicKey(params.place)||(direct?'':fixture);
    let exampleDoc, walkthrough;
    let iso=params.date||demoDate, mode=['lab','whatif','hazards'].includes(params.explore)?params.explore:'path';
    let data,trace,result,context,place,model,mix,destroyPart,network,refresh,listener,shownNode,phase=0,dead=false;
    let opts={}, days=[], archiveTask=null, liveTask=null;
    const isSim=()=>mode==='whatif';
    const page=document.createElement('section');
    page.className='mx';
    root.NDCore.setTitle(t('explore'));
    page.innerHTML='<header class="mx-top"><div class="mx-name"><a href="'+esc(back)+'" aria-label="'+t('back')+'">'+icon('prev')+
      '<span>'+root.NDPredictions.t(l,'nav')+'</span></a><h1>'+t('explore')+'</h1></div><div class="mx-pills" data-tabs>'+
      button('path',t('route'),direct?'clock':'history',mode==='path')+
      button('whatif',t('what'),'what',isSim()||mode==='lab')+button('hazards',t('other'),'hazards',mode==='hazards')+
      '</div></header><div class="mx-scope"><div data-mx-kind></div><span>'+t('outlookScope')+'</span></div><div class="mx-body"></div><dialog class="mx-dialog"></dialog>';
    host.replaceChildren(page);
    const $=s=>page.querySelector(s), body=$('.mx-body'), dialog=$('dialog');
    const row=(k,v)=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>';
    const set=(s,v)=>{$(s).textContent=v;};
    const fmt=(v,u)=>Number.isFinite(v)?v.toFixed(1)+' '+u:'—';
    const field=(name,value)=>'<span>'+name+'</span><b>'+value+'</b>';
    const unit=()=>units[keys.indexOf(key)];
    function stop() {
      clearInterval(refresh);
      if(listener)document.removeEventListener('visibilitychange',listener);
      destroyPart?.();destroyPart=null;
      walkthrough?.destroy();walkthrough=null;
      network?.destroy();network=null;
      if(dialog.open)dialog.close();
      phase++;
    }
    function address() {
      if(!location.hash.startsWith('#/predictions?')||dead)return;
      const q=new URLSearchParams({explore:mode==='path'?(direct?'live':example?'guide':'replay'):mode});
      if(publicKey(pointId))q.set('place',pointId);
      if(example&&mode!=='path')q.set('source','guide');
      if(direct&&mode!=='path')q.set('source','live');
      if(historical&&iso)q.set('date',iso);
      q.set('key',key);
      history.replaceState(history.state,'','#/predictions?'+q);
    }
    function go(next) {
      if(mode===next)return;
      mode=next;opts={};address();display();
    }
    group($('[data-tabs]'),v=>go(v));
    function display(anchor) {
      stop();
      const rev=phase;
      press($('[data-tabs]'),mode==='lab'?'whatif':mode);
      // The scope identifies the product. The existing trace toolbar gives
      // the particular source (saved example, replay, live or simulation).
      $('[data-mx-kind]').innerHTML=root.NDAlertVisuals.kindBadge(mode==='lab'?'fictional':isSim()?'simulation':'model',l);
      body.innerHTML=(isSim()||mode==='lab'?'<div class="mx-sub"><div class="mx-pills" data-variants>'+
        button('whatif',t('tune'),'gust',isSim())+button('lab',t('lab'),'history',mode==='lab')+
        '</div>'+(isSim()?'<small>'+t('untouched')+'</small>':'')+'</div>':'')+'<div class="mx-view"></div>';
      const area=$('.mx-view');
      if($('[data-variants]'))group($('[data-variants]'),v=>go(v));
      if(mode==='lab') {destroyPart=root.NDModelLab.mount(area,l);return;}
      if(mode==='hazards') {destroyPart=root.NDModelHazards.mount(area,l,{key:params.hazard||'river'});return;}
      area.innerHTML='<p class="mx-wait" role="status">'+t('loading')+'</p>';
      prepare().then(()=>{
        if(dead||rev!==phase)return;
        if(historical&&!data.places.some(p=>p.id===pointId))return fail(area,true);
        if(direct&&!context?.point)return fail(area,true);
        render(area);
        if(anchor!=null) {
          const toggle=$('.mx-mismatch');
          // Hold the switch in place as the What If controls unfold above it.
          root.scrollBy({top:toggle.getBoundingClientRect().top-anchor,behavior:'instant'});
          toggle.focus({preventScroll:true});
        }
      }).catch(err=>{
        if(dead||rev!==phase)return;
        console.warn('Model Explorer unavailable',err.name);
        archiveTask=liveTask=null;
        fail(area,false);
      });
    }
    function fail(area,missing) {
      area.innerHTML='<div class="mx-wait" role="status"><p>'+t(missing?'missing':'error')+
        '</p><a href="#/predictions?explore=replay">'+t('replay')+' · Tokyo ↗</a> '+
        '<button type="button">'+t('retry')+'</button></div>';
      area.querySelector('button').onclick=()=>{archiveTask=liveTask=null;display();};
    }
    async function prepare() {
      if(example) {
        [model,mix,exampleDoc]=await Promise.all([fetchDoc('model'),fetchDoc('fusion'),fetchDoc('example')]);
        place=exampleDoc.point;
        if(!root.NDModelTrace.example(exampleDoc,model,mix,key))throw Error('Unverified example');
        return;
      }
      if(direct) {
        if(captured)context=captured;
        else {
          if(!liveTask)liveTask=Promise.all([fetchDoc('model'),fetchDoc('fusion',true),fetchDoc('outlook'),fetchDoc('fusion-live',true)]);
          const [bundle,multi,a,b]=await liveTask;
          const p=a?.points?.find(p=>p.id===pointId&&publicKey(p.id));
          if(!p){context=null;return;}
          const local=await root.NDForecast.cached('forecast-places',()=>root.NDForecast.json('assets/forecast-places.json'),86400000).catch(()=>null);
          const loc={id:p.id,lat:p.lat,lon:p.lon,name:local?.points?.[p.id]?.[0]||p.id};
          context={point:loc,bundle,mix:multi,input:root.NDWeatherModel.snapshot(a,loc,Date.now()),extra:root.NDWeatherFusion.snapshot(b,loc,Date.now())};
        }
        model=context.bundle;mix=context.mix;place=context.point;
      } else {
        if(!archiveTask)archiveTask=Promise.all([fetchDoc('model'),fetchDoc('fusion',true),fetchDoc('history'),fetchDoc('fusion-replay',true)]);
        const [bundle,multi,h,r]=await archiveTask;
        model=bundle;mix=multi;
        if(!data)data=archive(h,r,bundle,multi);
        if(!data.places.length){data=null;throw Error('Archive unavailable');}
      }
    }
    function render(area) {
      const dayButton=k=>'<button type="button" aria-label="'+t('date')+' '+(k==='prev'?'−1':'+1')+'" data-day="'+k+'">'+icon(k)+'</button>';
      const settings=!historical?'<span class="mx-local">'+icon('place')+esc(pointName(place,l))+'</span><small data-hours></small>':
        '<label>'+icon('place')+'<select aria-label="'+t('location')+'" data-city></select></label>'+
        '<div class="mx-day">'+dayButton('prev')+'<label>'+icon('calendar')+'<select aria-label="'+t('date')+'" data-date></select></label>'+
        dayButton('next')+'</div><small>24 h UTC</small>';
      area.innerHTML='<div class="mx-tools"><span class="mx-badge">'+icon(isSim()?'what':direct?'clock':'history')+
        t(isSim()?'simulation':direct?'live':example?g('saved'):'replay')+'</span>'+settings+
        '<a class="mg-switch" href="#/predictions?explore='+(example?'replay':'guide')+'">'+
        (example?t('replay'):g('tour'))+' '+icon('next')+'</a></div>'+
        '<div class="mx-lead"><div><h2></h2><p></p></div><div class="mx-pills mx-keys">'+
        keys.map(k=>button(k,t(k),k,key===k)).join('')+'</div></div>'+
        (isSim()?'<div class="mx-choices"></div>':'')+
        '<div class="mx-board"></div><p class="mx-sr" aria-live="polite"></p><div class="mx-post"></div>'+
        '<footer class="mx-footer"><span>'+t('scope')+'</span><span class="mx-sources">'+
        '<a href="https://open-meteo.com/en/docs/previous-runs-api" target="_blank" rel="noopener noreferrer">GFS · Open-Meteo ↗</a>'+
        (historical?'<a href="https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels" target="_blank" rel="noopener noreferrer">ERA5 · C3S ↗</a>':'')+'</span></footer>';
      if(historical) {
        const city=$('[data-city]');
        for(const p of [...data.places].sort((a,b)=>a.name.localeCompare(b.name,l))) {
          city.add(new Option(pointName(p,l),p.id,false,p.id===pointId));
        }
        city.onchange=()=>{pointId=city.value;choose();};
        $('[data-date]').onchange=e=>{iso=e.target.value;choose();};
        for(const b of page.querySelectorAll('[data-day]'))b.onclick=()=>{
          iso=days[days.indexOf(iso)+(b.dataset.day==='prev'?-1:1)]||iso;choose();
        };
      }
      group($('.mx-keys'),k=>{if(k!==key){key=k;opts={};choose();}});
      network=board($('.mx-board'),t,inspect);
      if(!historical)walkthrough=guide.setup($('.mx-board'),l,example);
      const rail=$('.mx-transport');
      rail.insertAdjacentHTML('beforeend','<button type="button" role="switch" aria-checked="false" class="mx-mismatch">'+
        t('mismatch')+'<i aria-hidden="true"></i></button>');
      $('.mx-mismatch').onclick=()=>{
        const enter=!isSim();
        if(enter) {
          const top=$('.mx-mismatch').getBoundingClientRect().top;
          mode='whatif';opts={delay:true};address();display(top);
        } else {
          opts.delay=!opts.delay;
          update();
        }
      };
      choose();
      if(direct) {
        listener=()=>{
          if(document.hidden||dead)return;
          const latest=live(context,key);
          if(latest?.start!==trace?.start||latest?.original!==trace?.original||latest?.combined!==trace?.combined) {
            if(dialog.open)dialog.close();
            choose();
          }
        };
        document.addEventListener('visibilitychange',listener);
        refresh=setInterval(listener,30000);
      }
    }
    function choose() {
      if(historical) {
        place=data.places.find(p=>p.id===pointId);
        days=data.days(pointId,key);
        const pick=$('[data-date]');
        pick.replaceChildren();
        const format=new Intl.DateTimeFormat(l,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
        for(const date of days) {
          const text=format.format(new Date(date+'T00:00:00Z'));
          pick.add(new Option(text,date,false,date===iso));
        }
        // Never replace a requested day with a different observation.
        if(!days.includes(iso))pick.add(new Option('—', '',true,true));
        $('[data-day=prev]').disabled=days.indexOf(iso)<=0;
        $('[data-day=next]').disabled=days.indexOf(iso)>=days.length-1;
        trace=data.get(pointId,key,iso);
      } else {
        trace=example?root.NDModelTrace.example(exampleDoc,model,mix,key):live(context,key);
        set('[data-hours]',trace?.start?guide.windowLabel(trace.start,l):'—');
      }
      if(publicKey(pointId))$('.mx-name a').href=tools.returnTo(pointId);
      press($('.mx-keys'),key);
      if(isSim())choices();
      address();update();
    }
    function choices() {
      const option=(k,text,disabled=false)=>'<button type="button" data-try="'+k+'" aria-pressed="false"'+(disabled?' disabled':'')+'><i></i>'+text+'</button>';
      const parts=Object.entries(providers).filter(([,group])=>group.some(k=>trace?.inputs.includes(k)));
      const host=$('.mx-choices');
      host.innerHTML='<div class="mx-toggle">'+option('noGfs',t('noGfs'))+option('noFusion',t('noFusion'))+
        parts.map(([k])=>option(k,t('noExtra',k))).join('')+
        '<button type="button" data-clear>'+icon('reset')+t('reset')+'</button></div>'+
        (historical&&key==='precip'&&trace?.combined!=null?'<div class="mx-rain"><label><input type="checkbox" data-enable>'+t('rain')+'</label>'+
        '<input type="range" aria-label="'+t('rain')+'" min="0" max="120" step="1" data-mm><output></output><small>'+t('rainInfo')+'</small></div>':'')+
        '<div class="mx-delta"></div>';
      for(const b of host.querySelectorAll('[data-try]'))b.onclick=()=>{
        const k=b.dataset.try;
        opts[k]=!opts[k];update();
      };
      host.querySelector('[data-clear]').onclick=()=>{opts={};choices();update();};
      if(!historical&&trace?.values)guide.tuning(host,trace,l,opts,update);
      const mm=$('[data-mm]');
      if(mm) {
        mm.value=opts.rain??25;
        $('[data-enable]').onchange=e=>{opts.rain=e.target.checked?Number(mm.value):null;update();};
        mm.oninput=()=>{opts.rain=Number(mm.value);update(false);};
      }
    }
    function update(play=true) {
      const disabled=Object.entries(providers).filter(([k])=>opts[k]).flatMap(([,list])=>list);
      const raw={...opts,disabled};
      result=simulate(trace,raw);
      const ref=trace?.combined??trace?.original;
      const ix=keys.indexOf(key);
      const title=isSim()?t('change'):result.value==null?t('why'):historical?t('title',number(result.value)):g('question'+ix);
      set('.mx-lead h2',title);set('.mx-lead p',historical||isSim()||result.value==null?t('target'+ix):g('hint'));
      $('.mx-mismatch').setAttribute('aria-checked',String(!!opts.delay));
      if(isSim()) {
        for(const b of page.querySelectorAll('[data-try]'))b.setAttribute('aria-pressed',String(!!opts[b.dataset.try]));
        if(!historical)guide.sync($('.mx-choices'),raw);
        if($('[data-mm]')) {
          $('[data-enable]').checked=opts.rain!=null;
          set('.mx-rain output',$('[data-mm]').value+' mm');
        }
        $('.mx-delta').innerHTML='<span>'+t('compare')+' <b>'+pct(ref)+'</b></span> → <span>'+t('simResult')+
          ' <b>'+pct(result.value)+'</b></span>'+(result.reason&&result.reason!=='rain'?'<em>'+t(result.reason)+'</em>':'');
      }
      network.update(trace,result,raw,play);
      if(walkthrough)walkthrough.update(trace,result,raw,isSim(),play);
      set('.mx-sr',t(key)+' · '+pct(result.value).replace('&lt;','<').replace('&gt;','>')+' · '+(result.combined?t('final'):t(result.reason)));
      if(!play)return;
      const post=$('.mx-post');
      post.innerHTML='';
      if(!trace) {post.textContent=t('missing');return;}
      if(example) {
        post.innerHTML='<small>'+g('savedNote')+' · '+t('updated')+' · GFS '+utc(trace.at)+
          ' · '+t('extra')+' '+utc(trace.extraAt)+'</small>';
        return;
      }
      if(direct) {
        if(context.input?.at)post.innerHTML='<small>'+t('updated')+' · GFS '+utc(context.input.at)+
          (context.extra?.at?' · '+t('extra')+' '+utc(context.extra.at):'')+'</small>';
        post.insertAdjacentHTML('beforeend','<a class="mx-entry" href="#/predictions?explore=replay">'+t('replay')+' →</a>');
      } else if(Number.isFinite(trace.era)) {
        const met=ix===3?trace.era<=-10:trace.era>=[25,60,35][ix];
        post.innerHTML='<details><summary>'+icon('history')+t('outcome')+'<span>'+t('reveal')+'</span>'+icon('down')+'</summary>'+
          '<div class="mx-outcome"><div>'+field('GFS',fmt(trace.gfs,unit()))+'</div><div>'+field('ERA5',fmt(trace.era,unit()))+'</div>'+
          '<p><b>'+t(met?'met':'missed')+'</b> · '+t('truth')+' '+t('outcomeNote')+'</p></div></details>';
      }
    }
    function inspect(id,trigger) {
      if(!trace)return;
      walkthrough?.pause();
      shownNode=id;
      const name=trace.x?g('s'+['gfs','original','extra','clock','final'].indexOf(id)):t(id);
      dialog.setAttribute('aria-label',name);
      dialog.innerHTML='<header><h3>'+name+'</h3><button type="button" aria-label="'+t('close')+'">'+icon('close')+'</button></header>'+
        '<div class="mx-pills" data-detail>'+['simple','tech','math'].map(k=>button(k,k==='simple'?g('overview'):k==='tech'?g('data'):t(k),null,k==='simple')).join('')+
        '</div><div class="mx-detail"></div>';
      const close=dialog.querySelector('header button');
      const menu=$('[data-detail]');
      close.onclick=()=>dialog.close();
      dialog.onclose=()=>{if(trigger.isConnected)trigger.focus({preventScroll:true});};
      dialog.onclick=e=>{if(e.target===dialog) {
        const b=dialog.getBoundingClientRect();
        if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
      }};
      const change=level=>{press(menu,level);detail(level);dialog.scrollTop=0;};
      group(menu,change);change('simple');dialog.showModal();
    }
    function detail(level) {
      if(trace.x) {
        const disabled=Object.entries(providers).filter(([k])=>opts[k]).flatMap(([,ids])=>ids);
        return root.NDModelInspector.render($('.mx-detail'),{lang:l,trace,result,place,
          opts:{...opts,disabled},node:shownNode,level,model,mix,sim:isSim()});
      }
      const n=shownNode, i=keys.indexOf(key);
      const T=trace, pair=mix?.results?.[key], original=model?.results?.[key];
      const combined=n==='final'||n==='extra';
      const text={gfs:'inputsNote',original:'baseNote',extra:'extraNote',clock:'clockNote',final:result.combined?'finalNote':result.reason||'unpaired'};
      const modelType=t(key==='heat'?'trees':'formula');
      let out='<p>'+t(text[n])+'</p>';
      const stats=rows=>'<dl>'+rows.join('')+'</dl>';
      const providerRows=()=>T.inputs.map((id,j)=>row(labels[id],level==='math'?T.weights[j+2]?.toFixed(4)??'—':
        opts.noFusion||Object.entries(providers).some(([name,ids])=>opts[name]&&ids.includes(id))?'—':
        fmt(key==='precip'&&opts.rain!=null?opts.rain:T.values?.[id],unit())));
      if(level==='simple') {
        if(n==='extra')out+=stats(providerRows())+(!direct&&opts.rain==null?'<p>'+t('recordNote')+'</p>':'');
        else if(n==='clock')out+=stats([row(t('date'),utc(T.start)),row('24 h',utc(T.start+24*hour)),row(t('clock'),t(opts.delay?'delay':T.combined==null?'unpaired':'match'))]);
        else out+=stats([row(t(key),thresholds[i]),row('GFS · Open-Meteo',fmt(T.gfs,unit())),row(t('original'),pct(T.original)),
          ...(n==='final'?[row(t(isSim()?'simResult':result.combined?'final':'fallback'),pct(result.value))]:[])]);
      } else if(level==='tech') {
        out+=stats([row(t('location'),esc(place.name)),row('UTC',utc(T.start)),row(t('original'),modelType),
          row(t('scored'),T.n?.toLocaleString(l)??'—'),row(t('skill')+' · GFS',pct(T.skill)),
          ...(combined&&T.weights.length?[row(t('scored')+' · '+t('final'),pair.n.toLocaleString(l)),row(t('skill')+' · '+t('final'),pct(pair.skill))]:[])]);
        if(n==='gfs'||n==='original')out+=stats(root.NDWeatherModel.features.map((k,j)=>row(k,Number.isFinite(context?.input?.x?.[j])?context.input.x[j].toFixed(3):'—')));
        if(n==='extra'||n==='final')out+=stats(providerRows());
        if(!direct)out+='<p>'+t('recordNote')+'</p>';
        if(n==='clock')out+='<p>'+t('validate')+' · '+t('tip')+'</p>';
      } else {
        const formula=v=>'<code>'+esc(v)+'</code>';
        if(combined&&T.weights.length) {
          out+=formula('z = b + a × logit(p₀) + Σ wᵢ × xᵢ')+
            formula('p = 0.2 × p₀ + 0.8 × σ(z)')+
            formula('xᵢ = '+['ln((1 + Pᵢ) / 26)','(Vᵢ − 60) / 10','(Tᵢ − 35) / 5','(−Tᵢ − 10) / 5'][i])+
            stats([row('p₀',pct(T.original)),row('p',result.combined?pct(result.value):'—'),row('b',T.weights[0].toFixed(4)),row('a',T.weights[1].toFixed(4)),...providerRows()]);
          if(!direct&&opts.rain==null)out+='<p>'+t('recordNote')+'</p>';
          if(!result.combined)out+='<p>'+t(result.reason||'unpaired')+'</p>';
        } else if(n==='clock') {
          out+=formula('start₀ = startᵢ · Δt = 24 h')+formula('lat ∈ [−60°, 60°]')+'<p>'+t('tip')+'</p>';
        } else {
          out+=formula('x = '+['ln(1 + Σ Pₕ)','max(Vₕ)','max(Tₕ)','−min(Tₕ)'][i])+
            formula('p₀ = mean(σ(slope × score + offset))')+
            formula('σ(z) = 1 / (1 + exp(−z))')+stats([row(t('original'),modelType),row('Brier',original?.brier?.toFixed(4)??'—'),row('p₀',pct(T.original))]);
        }
      }
      $('.mx-detail').innerHTML=out;
    }
    display();
    return ()=>{dead=true;stop();};
  }
  root.NDModelExplorer={mount};
})(window);
