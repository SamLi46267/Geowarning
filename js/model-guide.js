/* The guided calculation reads the model's trace. It never recomputes a probability. */
(function(root) {
  'use strict';
  const {icon}=root.NDModelNetwork;
  const langs=['en','zh','es','fr','it','ja'];
  const copy={
    saved:'Saved example|已保存示例|Ejemplo guardado|Exemple archivé|Esempio salvato|保存済みの例',
    savedNote:'Saved model inputs · For demonstration only|已存模型输入 · 仅供演示|Datos guardados · Solo demostración|Données archivées · Démonstration|Dati salvati · Dimostrazione|保存済み入力 · 説明用',
    tour:'Worked example|计算示例|Ejemplo guiado|Exemple guidé|Esempio guidato|計算例',
    overview:'Overview|概览|Resumen|Aperçu|Sintesi|概要',
    data:'Data|数据|Datos|Données|Dati|データ',
    question0:'At least 25 mm in 24 hours?|24 小时降水量会达到 25 mm 吗？|¿Al menos 25 mm en 24 h?|Au moins 25 mm en 24 h ?|Almeno 25 mm in 24 ore?|24時間の降水量が25 mm以上になる確率は？',
    question1:'Could gusts reach 60 km/h?|阵风会达到 60 km/h 吗？|¿Rachas de 60 km/h o más?|Des rafales de 60 km/h ou plus ?|Raffiche di almeno 60 km/h?|突風が60 km/hに達する確率は？',
    question2:'Could temperatures reach 35 °C?|气温会达到 35 °C 吗？|¿Se alcanzarán 35 °C?|Le maximum atteindra-t-il 35 °C ?|Si raggiungeranno i 35 °C?|気温が35 °Cに達する確率は？',
    question3:'Could it drop to −10 °C?|气温会降至 −10 °C 吗？|¿Bajará a −10 °C?|Jusqu’à −10 °C ou moins ?|Si scenderà a −10 °C?|気温が−10 °Cまで下がる確率は？',
    hint:'Follow the 24-hour estimate from weather inputs to probability.|从气象数据到概率，逐步了解 24 小时预报。|De los datos meteorológicos a la probabilidad en 24 h.|Des données météo à la probabilité sur 24 h.|Dai dati meteo alla probabilità su 24 ore.|気象データから24時間の確率までをたどります。',
    play:'Play walkthrough|播放演示|Ver recorrido|Lancer le guide|Avvia guida|解説を再生',
    pause:'Pause|暂停|Pausa|Pause|Pausa|一時停止',
    resume:'Resume|继续|Continuar|Reprendre|Riprendi|再開',
    speed:'Speed|速度|Velocidad|Vitesse|Velocità|再生速度',
    step:'Step|步骤|Paso|Étape|Fase|ステップ',
    prev:'Previous step|上一步|Paso anterior|Étape précédente|Fase precedente|前へ',
    next:'Next step|下一步|Paso siguiente|Étape suivante|Fase successiva|次へ',
    s0:'GFS inputs|GFS 输入|Datos GFS|Données GFS|Dati GFS|GFS入力',
    s1:'Base estimate|基础估算|Estimación inicial|Estimation initiale|Stima iniziale|基本推定',
    s2:'Other forecasts|其他预报|Otros modelos|Autres modèles|Altri modelli|他の予報',
    s3:'Adjustment|融合调整|Ajuste|Ajustement|Correzione|補正',
    s4:'Final chance|最终概率|Probabilidad|Probabilité|Probabilità|最終確率',
    adjusted:'Adjusted|调整后|Ajustada|Ajustée|Corretta|補正後',
    regression:'Regression|回归|Regresión|Régression|Regressione|回帰',
    trees:'75 trees|75 棵树|75 árboles|75 arbres|75 alberi|決定木75本',
    peak:'Peak gust|最大阵风|Racha máxima|Rafale max.|Raffica max.|最大突風',
    high:'High|最高温|Máxima|Max.|Massima|最高気温',
    low:'Low|最低温|Mínima|Min.|Minima|最低気温',
    total:'Precipitation|降水|Precipitación|Précipitations|Precipitazioni|降水量',
    hum:'Humidity|湿度|Humedad|Humidité|Umidità|湿度',
    info:'Details|查看详情|Detalles|Détails|Dettagli|詳細',
    points:'percentage points|个百分点|puntos porcentuales|points de pourcentage|punti percentuali|ポイント',
    inputText:'GFS forecasts {v}. GeoWarning uses this with 16 other inputs to estimate a probability.|GFS 预报为 {v}。系统结合另外 16 个输入估算概率。|GFS prevé {v}. GeoWarning usa este valor y otros 16 para estimar la probabilidad.|GFS prévoit {v}. Cette valeur et 16 autres servent à estimer une probabilité.|GFS prevede {v}. Questo valore e altri 16 servono a stimare la probabilità.|GFS予報は{v}。この値と他の16項目から確率を推定します。',
    baseText:'Two models read the same inputs. Their average gives the base probability.|两个模型读取相同的输入。两者的平均值为基础概率。|Dos modelos usan los mismos datos. Su media da la probabilidad inicial.|Deux modèles lisent les mêmes données. Leur moyenne donne la probabilité initiale.|Due modelli leggono gli stessi dati. La media dà la probabilità iniziale.|同じ入力を使う2つのモデルの平均が基本確率です。',
    treeText:'For heat, GeoWarning uses 75 decision trees and calibrates the score.|高温模型使用 75 棵决策树并校准分数。|Para calor se calibra el resultado de 75 árboles de decisión.|Pour la chaleur, le score de 75 arbres est calibré.|Per il caldo si calibra il risultato di 75 alberi.|高温は75本の決定木のスコアを補正します。',
    inputsText:'These {n} forecasts cover the same place and 24 hours. Each model supplies a value in {u}.|这 {n} 个预报对应同一地点、同一 24 小时。每个模型提供以 {u} 为单位的数值。|Estos {n} modelos cubren el mismo lugar y las mismas 24 h. Cada valor está en {u}.|Ces {n} prévisions couvrent le même lieu et les mêmes 24 h. Chaque valeur est en {u}.|Queste {n} previsioni coprono lo stesso luogo e le stesse 24 ore. Valori in {u}.|同じ地点と24時間について、{n}件の予報を{u}で比較します。',
    adjustText:'The trained formula combines the base estimate and the matched forecasts. Each input has its own weight.|训练后的公式将基础概率与匹配的预报按不同权重组合。|La fórmula combina la probabilidad inicial y los pronósticos compatibles con distintos pesos.|La formule combine les prévisions et la probabilité initiale, avec un poids par entrée.|La formula combina stima iniziale e previsioni usando un peso per ogni dato.|学習済みの式が各入力に重みを付けて基本確率と予報を統合します。',
    finalText:'The final estimate uses 20% of the base probability and 80% of the adjusted probability.|最终概率由 20% 基础概率和 80% 调整后概率组成。|Se usa un 20% de la estimación inicial y un 80% de la ajustada.|Le résultat combine 20 % de l’estimation initiale et 80 % de l’estimation ajustée.|Il risultato usa il 20% della stima iniziale e l’80% di quella corretta.|基本確率の20%と補正確率の80%を足した結果です。',
    originalOnly:'Only the original estimate is available.|仅能提供基础概率。|Solo está disponible la estimación inicial.|Seule l’estimation initiale est disponible.|È disponibile solo la stima iniziale.|基本推定のみ利用できます。',
    edit:'Change a forecast|调整预报值|Cambiar un pronóstico|Modifier une prévision|Modifica una previsione|予報値を変更',
    fixed:'GFS stays fixed. Adjust one or more added forecasts.|GFS 保持不变。可单独调整各项附加预报。|GFS se mantiene fijo. Ajusta los otros modelos.|GFS reste fixe. Ajustez les autres prévisions.|GFS resta fisso. Regola le altre previsioni.|GFSは固定したまま、他の予報値を個別に変更できます。',
    from:'Saved input|初始值|Valor inicial|Valeur initiale|Valore iniziale|元の値',
    simulated:'Simulated|模拟|Simulado|Simulé|Simulato|シミュレーション'
  };
  function strings(l) {
    const i=Math.max(0,langs.indexOf(l));
    return (k,p={})=>(copy[k]?.split('|')[i]||k).replace(/\{(\w+)\}/g,(_,v)=>p[v]??'—');
  }
  const keys=['precip','gust','heat','cold'],units=['mm','km/h','°C','°C'];
  const ids=['gfs','original','extra','clock','final'];
  const names={icon:'ICON',gem:'GEM',cma:'CMA',aifs:'AIFS',ifs:'IFS',aifsEns:'AIFS ENS μ'};
  const format=(v,n=2)=>Number.isFinite(v)?String(+v.toFixed(n)):'—';
  const percent=v=>!Number.isFinite(v)?'—':v>0&&v<.0001?'<0.01%':v<1&&v>.9999?'>99.99%':(v*100).toFixed(2)+'%';
  const windowLabel=(start,locale)=>{
    const fmt=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
    const hour=d=>new Date(d).toISOString().slice(11,16);
    const end=start+86400000;
    return fmt.format(start)+' '+hour(start)+' → '+fmt.format(end)+' '+hour(end)+' UTC';
  };
  function tuning(host,trace,l,opts,update) {
    const g=strings(l),i=keys.indexOf(trace.key),u=units[i];
    const group=document.createElement('div');
    group.className='mg-edits';
    group.innerHTML='<div class="mg-edit-label"><b>'+g('edit')+' · '+u+'</b><span>'+g('fixed')+'</span></div>';
    const grid=document.createElement('div');
    grid.className='mg-fields';
    group.append(grid);
    host.querySelector('.mx-delta').before(group);
    for(const id of trace.inputs) {
      const v=trace.values[id];
      if(!Number.isFinite(v))continue;
      const label=document.createElement('label');
      const min=Math.min(i>1?-60:0,Math.floor(v)),max=Math.max([125,175,55,55][i],Math.ceil(v));
      label.innerHTML='<b>'+names[id]+'</b><output></output><small>'+g('from')+' '+format(v)+' '+u+'</small>'+
        '<input type="range" min="'+min+'" max="'+max+'" step="'+(i===0?.0001:.1)+'" data-input="'+id+'" aria-label="'+root.NDWeatherFusion.labels[id]+' · '+u+'">';
      const slider=label.querySelector('input');
      slider.value=opts.overrides?.[id]??v;
      const paint=()=>{
        const val=Number(slider.value);
        slider.setAttribute('aria-valuetext',format(val,4)+' '+u);
        label.querySelector('output').textContent=format(val,4)+' '+u;
        label.classList.toggle('changed',val!==v);
      };
      slider.oninput=()=>{
        opts.overrides ||= {};
        const val=Number(slider.value);
        if(val===v)delete opts.overrides[id];
        else opts.overrides[id]=val;
        paint();update(false);
      };
      slider.onchange=()=>update(true);
      grid.append(label);paint();
    }
  }
  function sync(host,options) {
    for(const el of host.querySelectorAll('[data-input]')){
      el.disabled=options.noGfs||options.noFusion||options.delay||options.disabled.includes(el.dataset.input);
    }
  }

  function setup(host,l) {
    const t=root.NDModelCopy(l),g=strings(l),$=s=>host.querySelector(s);
    const nodes=ids.map(id=>$('[data-node='+id+']'));
    const ac=new AbortController();
    let step=0,speed=1,playing=false,finished=false,started=false,timer,story=[],available=false;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const motion=()=>!reduced.matches&&!document.documentElement.matches('.reduce-motion,.crisis-mode');
    host.classList.add('mg');
    const controls=document.createElement('div');
    controls.className='mg-guide';
    const nav=(dir)=>'<button type="button" data-dir="'+dir+'" aria-label="'+g(dir)+'">'+icon(dir)+'</button>';
    controls.innerHTML='<div class="mg-track">'+nav('prev')+
      ids.map((id,i)=>'<button type="button" data-step="'+i+'" aria-label="'+g('step')+' '+(i+1)+' · '+g('s'+i)+'"><span>'+(i+1)+'</span></button>').join('')+
      nav('next')+'</div><select class="mg-speed" aria-label="'+g('speed')+'">'+[.5,1,1.5,2].map(n=>'<option value="'+n+'"'+(n===1?' selected':'')+'>'+n+'×</option>').join('')+'</select>'+
      '<div class="mg-caption"><div role="status" aria-live="polite"><p></p><b></b></div><button type="button">'+g('info')+icon('next')+'</button></div>';
    const play=$('.mx-play');
    controls.prepend(play);
    host.prepend(controls);
    const tabs=[...controls.querySelectorAll('[data-step]')];
    const caption=$('.mg-caption');
    const playIcon='<svg class="mx-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>';
    function label(){
      play.innerHTML=(playing?playIcon:icon('play'))+g(playing?'pause':started&&!finished?'resume':'play');
      play.disabled=!available;
      $('[data-dir=prev]').disabled=step===0||!available;
      $('[data-dir=next]').disabled=step===4||!available;
      host.classList.toggle('mg-paused',started&&!playing&&!finished);
      if(started&&!playing&&!finished)$('.mx-paths').pauseAnimations?.();
      else if(motion()&&!document.hidden)$('.mx-paths').unpauseAnimations?.();
    }
    // Keep travelling labels in the gutters. The same values stay readable on the nodes.
    function transfer(i) {
      const plane=$('.mx-canvas');
      plane.querySelectorAll('.mg-packet').forEach(el=>el.remove());
      if(!motion()||!plane.animate||!plane.clientWidth)return;
      const [input,base,other,adj]=nodes;
      if(other.offsetTop===input.offsetTop)return;
      const paths=plane.querySelectorAll('.mx-link');
      const send=(index,text)=>{
        const link=paths[index];
        if(!link||link.classList.contains('stopped')||!text||text==='—')return;
        const path=link.firstElementChild,len=path.getTotalLength();
        const packet=document.createElement('span');
        packet.className='mg-packet'+(link.classList.contains('second')?' second':'');
        packet.setAttribute('aria-hidden','true');
        packet.textContent=text;
        plane.append(packet);
        if(index!==4 && packet.offsetWidth+8>Math.abs(path.getPointAtLength(0).x-path.getPointAtLength(len).x)) {
          packet.remove();return;
        }
        const frames=[0,.32,.68,1].map((t,j)=>{
          const point=path.getPointAtLength(t*len);
          return {transform:'translate('+point.x+'px,'+point.y+'px) translate(-50%,-50%) scale('+
            ([.6,1.04,1,.7][j])+')',opacity:j===0||j===3?0:1,offset:t};
        });
        const a=packet.animate(frames,{duration:1750/speed,easing:'cubic-bezier(.13,.61,.87,.39)'});
        a.onfinish=a.oncancel=()=>packet.remove();
      };
      const primary=node=>node.querySelector('.mg-num,strong').textContent;
      if(i===1)send(0,primary(input));
      if(i===3) {
        send(4,primary(base));
        send(1,t('inputs',other.querySelectorAll('em').length));
      }
      if(i===4){send(2,primary(base));send(3,primary(adj));}
    }
    function pause(){
      clearTimeout(timer);playing=false;label();
      host.querySelectorAll('.mg-packet').forEach(el=>el.remove());
    }
    function schedule() {
      clearTimeout(timer);
      if(playing)timer=setTimeout(()=>{
        if(step<4)show(step+1);
        else {finished=true;pause();host.classList.remove('mg-running');}
      },3600/speed);
    }
    function show(i,move=true) {
      step=i;
      host.dataset.position=i;
      host.classList.toggle('mg-running',started);
      tabs.forEach((b,j)=>{
        b.disabled=!available;
        if(j===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
        b.classList.toggle('passed',j<i);
        nodes[j].classList.toggle('mg-active',j===i&&started);
      });
      const [message,equation]=story[i];
      $('.mg-caption p').textContent=message;
      $('.mg-caption b').textContent=equation;
      caption.querySelector('button').setAttribute('aria-label',g('info')+' · '+g('s'+i));
      if(move&&motion()&&nodes[i].animate) {
        transfer(i);
        nodes[i].animate([{transform:'scale(.97)'},{transform:'translateY(-4px) scale(1.04)',offset:.46},
          {transform:'scale(.988)',offset:.75},{transform:'none'}],{duration:630,easing:'ease-in-out'});
        caption.firstChild.animate([{opacity:.15,transform:'translateY(7px)'},{opacity:1,transform:'none'}],
          {duration:450,easing:'cubic-bezier(.2,1.55,.4,1)'});
        const target=nodes[i].querySelector('.mg-num,strong,small');
        if(target)target.animate([{opacity:.33,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
          {duration:460,delay:130,easing:'cubic-bezier(.2,1.65,.4,1)'});
      }
      label();schedule();
    }
    function seek(i) {
      if(i<0||i>4)return;
      started=true;finished=i===4;playing=false;show(i);
    }
    tabs.forEach((b,i)=>b.onclick=()=>seek(i));
    $('[data-dir=prev]').onclick=()=>seek(step-1);
    $('[data-dir=next]').onclick=()=>seek(step+1);
    $('.mg-speed').onchange=e=>{speed=Number(e.target.value);schedule();};
    caption.querySelector('button').onclick=()=>nodes[step].click();
    play.onclick=()=>{
      if(playing)return pause();
      if(finished||!started)step=0;
      started=true;finished=false;playing=true;
      if($('.mx-stage').classList.contains('zoomed'))$('[data-zoom=fit]').click();
      const top=host.getBoundingClientRect().top;
      if(top<55||top+$('.mx-stage').offsetHeight+controls.offsetHeight>innerHeight-50){
        host.scrollIntoView({behavior:motion()?'smooth':'instant',block:'start'});
      }
      show(step);
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause();},{signal:ac.signal});
    const datum=(name,value)=>'<span class="mg-datum"><span>'+name+'</span><em>'+value+'</em></span>';
    const head=(i,title=g('s'+i))=>'<b class="mg-head"><i>0'+(i+1)+'</i>'+title+'</b>';
    function update(trace,result,options,sim,animate) {
      if(!trace)return;
      const i=keys.indexOf(trace.key),u=units[i],x=trace.x;
      const base=options.noGfs?null:trace.original,calc=result.calculation;
      const parts=calc?.parts||[],adj=result.combined?calc?.fusion?.probability:null;
      const vals=result.values||trace.values||{};
      const named=trace.inputs.map(k=>[names[k],options.disabled.includes(k)||options.noFusion?null:vals[k],k]);
      const value=Number.isFinite(trace.gfs)&&!options.noGfs?format(trace.gfs)+' '+u:'—';
      const delta=result.combined?(result.value-base)*100:null;
      const change=delta==null?'':(delta>0?'+':'')+(delta&&Math.abs(delta)<.01?(delta<0?'−':'')+'<0.01':format(delta))+' '+g('points');
      const rows=parts.map(p=>datum(g(p.type==='linear'?'regression':'trees'),percent(p.probability))).join('');
      nodes[0].innerHTML=head(0)+'<span class="mg-primary mg-num">'+value+'</span><small>'+g(['total','peak','high','low'][i])+
        (x&&!options.noGfs?' · '+t('inputs',x.length):'')+'</small>'+
        (x&&!options.noGfs?'<span class="mg-metrics">'+icon('heat')+format(x[2],1)+' °C '+icon('precip')+format(x[9],1)+'%</span>':'');
      nodes[1].innerHTML=head(1)+'<strong>'+percent(base)+'</strong><div class="mg-lines">'+rows+'</div>';
      nodes[2].innerHTML=head(2)+'<small class="mg-providers">'+named.map(([n,v,k])=>
        '<span class="mg-provider'+(options.overrides?.[k]!=null&&v!=null?' changed':'')+'"><span>'+n+'</span><em>'+
        (Number.isFinite(v)?format(v)+' '+u:'—')+'</em></span>').join('')+'</small>';
      nodes[2].classList.toggle('mg-many',named.length>3);
      nodes[3].innerHTML=head(3)+'<span class="mg-primary mg-num">'+percent(adj)+'</span>'+
        '<span class="mg-check"><span class="mx-timeIcon">'+icon(result.combined?'checked':'block')+
        '</span><small>'+t(result.combined?'match':result.reason||'none')+'</small></span>';
      nodes[4].querySelector('b').innerHTML='<i>05</i>'+(!Number.isFinite(result.value)?t('none'):sim?t('simResult'):result.combined?g('s4'):t('fallback'));
      nodes[4].querySelector('b').className='mg-head';
      nodes[4].querySelector('strong').textContent=percent(result.value);
      nodes[4].querySelector('small').textContent=result.combined?change:t(result.reason||'none');
      nodes[4].querySelector('small').classList.toggle('mg-difference',result.combined);
      const reason=t(result.reason||'none');
      const eq=parts.length>1?'('+parts.map(p=>percent(p.probability)).join(' + ')+') ÷ '+parts.length+' ≈ '+percent(base):percent(base);
      const info=named.map(([n,v])=>n+' '+format(v)).join(' · ');
      story=[
        [value==='—'?reason:g('inputText',{v:value}),x&&!options.noGfs?
          g('high')+' '+format(x[2])+' °C · '+g('low')+' '+format(-x[3])+' °C · '+g('hum')+' '+format(x[9],1)+'%':''],
        [parts.length?g(parts.length===1?'treeText':'baseText'):reason,eq],
        [result.combined?g('inputsText',{n:named.length,u}):reason,info+' '+u],
        [result.combined?g('adjustText'):reason,result.combined?percent(base)+' → '+percent(adj):base==null?'—':g('s1')+' · '+percent(base)],
        [result.combined?g('finalText'):base==null?reason:g('originalOnly'),
          result.combined?'0.20 × '+percent(base)+' + 0.80 × '+percent(adj)+' ≈ '+percent(result.value):percent(result.value)]
      ];
      available=!!x;
      host.querySelectorAll('.mg-packet').forEach(el=>el.remove());
      clearTimeout(timer);started=finished=playing=false;
      show(sim?4:0,false);
      if(sim&&animate&&motion()&&nodes[4].animate)nodes[4].querySelector('strong').animate(
        [{transform:'scale(.88)'},{transform:'scale(1.09)',offset:.6},{transform:'scale(1)'}],{duration:500});
    }
    return {update,pause,destroy(){ac.abort();clearTimeout(timer);}};
  }
  root.NDModelGuide={setup,strings,windowLabel,tuning,sync};
})(window);
