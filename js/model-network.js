/* View for the original and supplemental branches. Geometry follows the buttons,
   including after a font change, so the SVG can stay out of the focus order. */
(function(root) {
  'use strict';
  const paths={
    play:'M6 4l13 8L6 20Z', zoomIn:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M15 15l6 6M7 10h6m-3-3v6',
    zoomOut:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6',
    fit:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',
    close:'M5 5l14 14M19 5 5 19',reset:'M4 10a8 8 0 1 1 .3 5M4 4v6h6',
    checked:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7',
    block:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h10',
    clock:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20ZM12 6v6l4 2',
    place:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18',
    history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
    what:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
    hazards:'M5 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM22 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5 6c8 0 5 6 13 6M5 18c8 0 5-6 13-6',
    precip:'M6 14a4 4 0 1 1 .5-8A6 6 0 0 1 18 8a3.5 3.5 0 0 1 .5 7M9 13l-2 5m6-3-2 6m6-8-2 5',
    gust:'M3 8h11a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2-5M4 16h8a3 3 0 1 1-3 3',
    heat:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
    cold:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M21 14l-4 1 1 4M18 5l-1 4 4 1M6 19l1-4-4-1',
    info:'M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0ZM12 11v6m0-10h.01'
  };
  const icon=k=>'<svg class="mx-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[k]+'"/></svg>';
  // Small contour illustration, independent of the data path.
  function terrain() {
    let contours='';
    for(let i=0;i<19;i++) {
      const n=i*4;
      contours+='<path d="M-20 '+(24+n)+' C32 '+(20+n)+' '+(24+n*.45)+' '+(90+n)+' '+(44+n*.7)+' '+(12+n*.43)+' S130 46 126 -20"/>';
    }
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="xMinYMid slice" aria-hidden="true" class="mx-terrain"><g fill="none" stroke="currentColor" stroke-width=".85">'+contours+'</g></svg>';
  }
  const layers='<svg class="mx-layers" viewBox="0 0 64 60" aria-hidden="true" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">'+[20,10,0].map((v,i)=>'<path transform="translate(0 '+v+')" d="M3 19 32 4 61 19 32 34Z" fill="currentColor" fill-opacity="'+[.12,.28,.85][i]+'"/>').join('')+'</svg>';
  const arc='<svg class="mx-gauge" viewBox="0 0 124 72" aria-hidden="true"><path d="M9 62a53 53 0 0 1 106 0"/><path pathLength="100" d="M9 62a53 53 0 0 1 106 0"/></svg>';
  const number=value=>!Number.isFinite(value)?'—':value<.01?'<1%':value>.99?'>99%':Math.round(value*100)+'%';
  function board(host,t,select) {
    const btn=k=>'<button type="button" data-zoom="'+k+'" title="'+t(k)+'" aria-label="'+t(k)+'">'+icon(k)+'</button>';
    const node=(key,html)=>'<button type="button" data-node="'+key+'" aria-haspopup="dialog">'+html+'</button>';
    host.innerHTML='<div class="mx-stage"><div class="mx-canvas">'+
      '<svg aria-hidden="true" class="mx-paths"></svg>'+
      node('gfs',terrain()+'<span><b>'+t('gfs')+'</b><small>'+t('inputs',17)+'</small></span>')+
      node('original','<b>'+t('original')+'</b><strong></strong>')+
      node('extra',layers+'<span><b>'+t('extra')+'</b><small></small></span>')+
      node('clock','<span class="mx-timeIcon"></span><span><b>'+t('clock')+'</b><small></small></span>')+
      node('final','<b></b><strong></strong>'+arc+'<small></small>')+
      '</div></div><div class="mx-transport"><button type="button" class="mx-play">'+icon('play')+t('path')+'</button>'+
      '<span class="mx-key">'+t('legend')+'</span><div class="mx-zooms">'+btn('zoomOut')+btn('fit')+btn('zoomIn')+'</div></div>';
    const stage=host.querySelector('.mx-stage'), plane=host.querySelector('.mx-canvas');
    const svg=plane.querySelector('.mx-paths');
    const nodes=Object.fromEntries(Array.from(plane.querySelectorAll('[data-node]'),b=>[b.dataset.node,b]));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const ac=new AbortController(), on=(el,type,fn)=>el.addEventListener(type,fn,{signal:ac.signal});
    let current,zoom=1,x=0,y=0,drag=null,suppress=false,visible=true,anim=[];
    const motion=()=>!reduced.matches&&!document.documentElement.matches('.reduce-motion,.crisis-mode');
    function position() {
      const clamp=(v,size)=>Math.min(size,Math.max(-size,v));
      x=clamp(x,stage.clientWidth*Math.max(0,zoom-1)/2);
      y=clamp(y,stage.clientHeight*Math.max(0,zoom-1)/2);
      plane.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+zoom+')';
      stage.classList.toggle('zoomed',zoom>1);
      host.querySelector('[data-zoom="zoomOut"]').disabled=zoom<=.75;
      host.querySelector('[data-zoom="zoomIn"]').disabled=zoom>=1.75;
    }
    function edge(a,b,slot,mobile,extra,enabled) {
      const A=nodes[a], B=nodes[b];
      const fromX=A.offsetLeft+A.offsetWidth*(mobile?.5:1),fromY=A.offsetTop+A.offsetHeight*(mobile?1:.5);
      const toX=B.offsetLeft+B.offsetWidth*(mobile?slot:.0),toY=B.offsetTop+B.offsetHeight*(mobile?0:slot);
      const mx=(toX+fromX)/2, my=(toY+fromY)/2;
      const d='M'+fromX+' '+fromY+' C'+(mobile?[fromX,my,toX,my]:[mx,fromY,mx,toY]).join(' ')+' '+toX+' '+toY;
      const stop=mobile?'M-5 -9 L0 -2 5 -9':'M-9 -5 L-2 0 -9 5';
      const paint='<path d="'+d+'"/>';
      return '<g class="mx-link '+(extra?'second':'')+(enabled?'':' stopped')+'">'+paint+
        '<circle cx="'+fromX+'" cy="'+fromY+'" r="5"/><path d="'+stop+'" transform="translate('+toX+' '+toY+')"/>'+
        (enabled && motion()?'<circle class="mx-particle" r="3.6"><animateMotion dur="'+(extra?'2.4s':'2s')+'" begin="'+(a==='gfs'||a==='extra'?'0s':'-1s')+'" repeatCount="indefinite" path="'+d+'"/></circle>':'')+'</g>';
    }
    function running() {
      if(visible && !document.hidden && motion() && !host.classList.contains('mg-paused'))svg.unpauseAnimations?.();
      else svg.pauseAnimations?.();
    }
    function measure() {
      if(!current || !plane.clientWidth)return;
      const mobile=nodes.extra.offsetTop===nodes.gfs.offsetTop, {ok,base,checked}=current;
      svg.innerHTML=edge('gfs','original',.5,mobile,false,base)+edge('extra','clock',.5,mobile,true,checked)+
        edge('original','final',mobile?.28:.43,mobile,false,base)+edge('clock','final',mobile?.72:.57,mobile,true,ok);
      // The adjusted score takes the base probability as well as the other forecasts.
      if(host.classList.contains('mg'))svg.insertAdjacentHTML('beforeend',
        edge('original','clock',.5,!mobile,true,ok).replace('class="mx-link ','class="mx-link mg-bridge '));
      position();running();
    }
    function bounce() {
      for(const a of anim)a.cancel();
      anim=[];
      if(!motion()||!plane.animate)return;
      for(const [key,delay] of [['gfs',0],['extra',80],['original',370],['clock',460],['final',850]]) {
        const b=nodes[key];
        anim.push(b.animate([{transform:'scale(.95) translateY(5px)',opacity:.58},
          {transform:'scale(1.045) translateY(-3px)',opacity:1,offset:.48},
          {transform:'scale(.99)',offset:.78},{transform:'scale(1)'}],
          {delay,duration:590,easing:'ease-in-out',fill:'backwards'}));
      }
      for(const [i,line] of [...svg.querySelectorAll('.mx-link')].entries()) {
        if(line.classList.contains('stopped'))continue;
        const path=line.firstElementChild;
        const len=path.getTotalLength();
        anim.push(path.animate([{strokeDasharray:len,strokeDashoffset:len},{strokeDasharray:len,strokeDashoffset:0}],
          {duration:530,delay:i<2?95:500,easing:'cubic-bezier(.4,0,.2,1)',fill:'backwards'}));
      }
      svg.setCurrentTime?.(0);
    }
    function update(trace,result,options={},play=true) {
      const ok=result.combined,base=trace?.original!=null&&!options.noGfs;
      const reason=result.reason,checked=ok||reason==='off'||reason==='base'&&trace?.combined!=null;
      current={ok,base,checked};
      nodes.gfs.classList.toggle('lost',!!options.noGfs);
      nodes.extra.classList.toggle('lost',reason==='disabled'||reason==='unpaired');
      nodes.original.classList.toggle('lost',!base);
      nodes.clock.classList.toggle('lost',!checked);
      nodes.final.classList.toggle('lost',!base);
      nodes.original.querySelector('strong').textContent=number(base?trace.original:null);
      nodes.extra.querySelector('small').textContent=t('inputs',trace?.inputs?.length??0)+' ›';
      nodes.clock.querySelector('small').textContent=checked?t('match'):t(reason==='base'?'none':reason||'unpaired');
      nodes.clock.querySelector('.mx-timeIcon').innerHTML=icon(checked?'checked':'block');
      nodes.final.querySelector('b').textContent=t(!base?'none':ok?(reason==='rain'?'simResult':'final'):'fallback');
      nodes.final.querySelector('strong').textContent=number(result.value);
      nodes.final.querySelector('small').textContent=ok?'':t(reason||'none');
      const ring=nodes.final.querySelector('.mx-gauge path:last-child');
      ring.style.strokeDashoffset=100-(result.value??0)*100;
      ring.style.opacity=result.value>0?1:0;
      measure();
      if(play)bounce();
    }
    for(const [key,b] of Object.entries(nodes)) {
      b.onclick=()=>{if(!suppress)select(key,b);};
      b.onfocus=()=>{if(zoom>1&&b.matches(':focus-visible')){zoom=1;position();}};
    }
    for(const b of host.querySelectorAll('[data-zoom]'))b.onclick=()=>{
      zoom=b.dataset.zoom==='fit'?1:zoom+(b.dataset.zoom==='zoomIn'?.25:-.25);
      position();
    };
    on(stage,'pointerdown',e=>{
      suppress=false;
      if(zoom<=1||e.button!==0)return;
      drag={x:e.clientX,y:e.clientY,ox:x,oy:y};
    });
    on(stage,'pointermove',e=>{
      if(!drag)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!suppress&&Math.hypot(dx,dy)<5)return;
      suppress=true;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('dragging');
      x=drag.ox+dx;y=drag.oy+dy;position();
    });
    const end=()=>{drag=null;stage.classList.remove('dragging');};
    on(root,'pointerup',end);on(root,'pointercancel',end);
    on(stage,'keydown',()=>{suppress=false;});
    host.querySelector('.mx-play').onclick=()=>{zoom=1;measure();bounce();};
    on(document,'visibilitychange',running);
    let animated=motion();
    function motionChanged() {
      if(animated===motion())return;
      animated=motion();
      if(!animated)anim.forEach(a=>a.cancel());
      measure();
    }
    on(reduced,'change',motionChanged);
    const preference=new MutationObserver(motionChanged);
    preference.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    const resize=new ResizeObserver(measure);resize.observe(plane);
    const seen=new IntersectionObserver(es=>{visible=es[0].isIntersecting;running();});seen.observe(host);
    return {update,destroy(){ac.abort();preference.disconnect();resize.disconnect();seen.disconnect();anim.forEach(a=>a.cancel());svg.pauseAnimations?.();}};
  }
  root.NDModelNetwork={icon,number,board};
})(window);
