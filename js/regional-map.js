/* Local, co-registered Natural Earth outlines and NASA Blue Marble mosaics.
 * Only the regional dashboard classifies notices. No alert fetching here. */
(function (root) {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const colors = {
    major:'#ff629a', urgent:'#ff6355', extreme:'#ff5375', severe:'#ff913c',
    warning:'#ff8653', moderate:'#ffcf50', advisory:'#51bcff', minor:'#51bcff',
    unknown:'#c7b2ed', missing:'#a5acba', clear:'#85b1ae'
  };
  const copy = {
    europe:['各国预警','Alerts by country','Avisos por país','Alertes par pays','Allerte per paese','国別の警報'],
    japan:['各都道府县天气预警','Weather alerts by prefecture','Avisos por prefectura','Météo par préfecture','Avvisi meteo per prefettura','都道府県別の気象警報'],
    satellite:['卫星影像','Satellite','Satélite','Satellite','Satellite','衛星画像'],
    outline:['边界','Borders','Fronteras','Frontières','Confini','境界'],
    fit:['显示全图','Fit map','Ver todo','Vue complète','Mappa intera','全体表示'],
    closer:['放大','Zoom in','Acercar','Agrandir','Ingrandisci','拡大'],
    farther:['缩小','Zoom out','Alejar','Réduire','Riduci','縮小'],
    key:['最高匹配级别','Highest matching level','Máximo nivel coincidente','Niveau maximal filtré','Livello massimo filtrato','該当する最高レベル'],
    static:['静态卫星底图','Static imagery','Imagen estática','Image statique','Immagine statica','静止衛星画像'],
    missing:['地图不可用，请使用列表。','Map unavailable. Use the list below.','Mapa no disponible. Usa la lista.','Carte indisponible. Utilisez la liste.','Mappa non disponibile. Usa la lista.','地図を表示できません。リストをご利用ください。'],
    hint:['选择区域查看预警，颜色不代表整个区域受影响。','Select an area to filter alerts. Color shows the highest local level, not the area affected.','Selecciona una zona. El color indica el nivel local máximo, no la extensión.','Sélectionnez une zone. La couleur indique le niveau local maximal, pas l’étendue.','Seleziona una zona. Il colore indica il massimo livello locale, non l’estensione.','地域を選んで絞り込み。色は地域内の最高レベルを示し、対象範囲とは異なります。']
  };
  function mount(host,{region,lang,t,severity,select,results,rank}) {
    const index = ['zh','en','es','fr','it','ja'].indexOf(lang);
    const txt = key => copy[key]?.[index] || copy[key]?.[1] || t(key,lang);
    const all = txt(region === 'japan' ? 'prefectures' : 'countries');
    const node = (tag,parent,cls,text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      parent.append(el);
      return el;
    };
    function svg(tag,parent,attrs) {
      const el = document.createElementNS(ns,tag);
      for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
      parent.append(el);
      return el;
    }
    function button(parent,title,action,text=title) {
      const el = node('button',parent,'',text);
      el.type = 'button';
      el.title = title;
      el.setAttribute('aria-label',title);
      el.onclick = action;
      return el;
    }
    host.className = 'rm-panel';
    host.dataset.region = region;
    const head = node('div',host,'rm-head');
    node('h2',head,'',txt(region));
    const modes = node('div',head,'rm-modes');
    const satellite = button(modes,txt('satellite'),()=>layer(true));
    const borders = button(modes,txt('outline'),()=>layer(false));
    const body = node('div',host,'rm-body');
    const stage = node('div',body,'rm-stage');
    const map = svg('svg',stage,{viewBox:'0 0 1000 800','aria-hidden':'true'});
    const photo = svg('image',map,{width:1000,height:800,preserveAspectRatio:'none'});
    const stripes = svg('pattern',svg('defs',map,{}),{id:'rm-missing',width:10,height:10,patternUnits:'userSpaceOnUse'});
    svg('rect',stripes,{width:10,height:10,fill:'#3c4756'});
    svg('path',stripes,{d:'M0 10L10 0',stroke:colors.missing,'stroke-width':3});
    const shapes = svg('g',map,{'fill-rule':'evenodd'});
    const pins = svg('g',map,{});
    const controls = node('div',stage,'rm-controls');
    const plus = button(controls,txt('closer'),()=>zoom(1.6),'+');
    const minus = button(controls,txt('farther'),()=>zoom(1/1.6),'−');
    button(controls,txt('fit'),()=>setView(1,500,400),'⛶');
    const credit = node('div',stage,'rm-credit');
    const imagery = node('span',credit,'',txt('static')+' · NASA Blue Marble / ');
    node('span',credit,'','Natural Earth');
    const tip = node('div',stage,'rm-tip');
    const sidebar = node('div',body,'rm-side');
    const selected = node('div',sidebar,'rm-selected');
    const reset = button(selected,all,()=>select(''));
    const go = button(selected,txt('matches'),()=>{
      results.tabIndex = -1;
      results.focus({preventScroll:true});
      results.scrollIntoView({block:'start'});
    });
    const rows = node('div',sidebar,'rm-rows');
    const legend = node('div',host,'rm-legend');
    node('small',host,'rm-hint',txt('hint'));
    let items = [], current = '', geometry, scale=1, x=500, y=400, drag;
    const clamp = (value,low,high)=>Math.max(low,Math.min(high,value));
    function layer(show) {
      photo.style.display = show ? '' : 'none';
      imagery.hidden = !show;
      satellite.setAttribute('aria-pressed',show);
      borders.setAttribute('aria-pressed',!show);
      stage.classList.toggle('rm-plain',!show);
    }
    layer(true);
    photo.addEventListener('error',()=>{layer(false);satellite.disabled=true;});
    photo.setAttribute('href','assets/'+region+'-map.jpg');
    const base = () => Math.min(stage.clientWidth/1000,stage.clientHeight/800) || 1;
    function setView(k,cx,cy) {
      scale = clamp(k,1,8);
      x = clamp(cx,500/scale,1000-500/scale);
      y = clamp(cy,400/scale,800-400/scale);
      map.setAttribute('viewBox',[x-500/scale,y-400/scale,1000/scale,800/scale].join(' '));
      stage.classList.toggle('rm-zoomed',scale>1);
      plus.disabled = scale>=8;
      minus.disabled = scale<=1;
      tip.hidden=true;
      drawPins();
    }
    function zoom(factor) {
      const center = scale===1 && geometry?.[items.find(i=>i.name===current)?.code];
      setView(scale*factor,center ? center[0] : x,center ? center[1] : y);
    }
    // Keep counts in screen pixels. Suppress colliding labels only, never areas or list entries.
    function drawPins() {
      pins.replaceChildren();
      if (!geometry) return;
      const ratio=base()*scale, used=[];
      for (const i of items.slice().sort((a,b)=>Number(b.name===current)-Number(a.name===current) ||
          rank.indexOf(a.level)-rank.indexOf(b.level) || b.count-a.count)) {
        if (!Object.hasOwn(geometry,i.code) || (!i.count && i.name!==current)) continue;
        const [px,py]=geometry[i.code], radius=i.count>99 ? 15 : 12;
        if (Math.abs(px-x)>500/scale || Math.abs(py-y)>400/scale ||
          used.some(([a,b,r])=>Math.hypot(px-a,py-b)*ratio<radius+r+4)) continue;
        used.push([px,py,radius]);
        const group=svg('g',pins,{transform:'translate('+px+' '+py+') scale('+1/ratio+')','data-area':i.code});
        svg('circle',group,{r:radius,fill:'#071925',stroke:i.name===current?'white':i.color,'stroke-width':2});
        svg('text',group,{y:4,'text-anchor':'middle',fill:'white','font-size':12,'font-weight':700}).textContent=i.total;
      }
    }
    let highlighted;
    function highlight(i) {
      if (highlighted===i) return;
      highlighted=i;
      for (const area of shapes.children) area.classList.toggle('rm-hover',area.dataset.area===i?.code);
      tip.hidden=!i;
      if (i) tip.textContent = i.title;
    }
    function pick(i) {
      if (!i) return;
      highlight(null);
      const next=current===i.name?'':i.name;
      select(next);
    }
    const hit = e => items.find(i=>i.code===e.target.closest('[data-area]')?.dataset.area);
    map.addEventListener('pointerdown',e=>{
      if (!e.isPrimary || e.button!==0) return;
      drag={px:e.clientX,py:e.clientY,x,y,item:hit(e),id:e.pointerId};
      if (scale>1) map.setPointerCapture(e.pointerId);
    });
    map.addEventListener('pointermove',e=>{
      if (!drag) {
        if (e.pointerType==='mouse') highlight(hit(e));
        return;
      }
      if (drag.id!==e.pointerId) return;
      const dx=e.clientX-drag.px, dy=e.clientY-drag.py;
      if (Math.hypot(dx,dy)>6) drag.moved=true;
      if (drag.moved && scale>1) setView(scale,drag.x-dx/(base()*scale),drag.y-dy/(base()*scale));
    });
    map.addEventListener('pointerup',e=>{
      if (drag?.id!==e.pointerId) return;
      const end=drag;
      drag=null;
      if (!end.moved) pick(end.item);
    });
    map.addEventListener('pointercancel',()=>{drag=null;});
    map.addEventListener('pointerleave',()=>{highlight(null); if (scale===1) drag=null;});
    function paint() {
      if (!geometry) return;
      shapes.replaceChildren();
      for (const i of items) {
        if (!Object.hasOwn(geometry,i.code)) continue;
        const path=svg('path',shapes,{d:geometry[i.code][2],'data-area':i.code,fill:i.fresh?i.color:'url(#rm-missing)',
          'fill-opacity':!i.fresh?0.8:i.count?0.44:0.16,stroke:i.count?i.color:'#b4cdd1','vector-effect':'non-scaling-stroke'});
        if (current===i.name) path.classList.add('rm-active');
      }
      const active = shapes.querySelector('.rm-active');
      if (active) shapes.append(active);
      drawPins();
    }
    setView(1,x,y);
    if (root.ResizeObserver) {
      const observer=new ResizeObserver(()=>{if (!host.isConnected) observer.disconnect(); else drawPins();});
      observer.observe(stage);
    }
    fetch('assets/'+region+'-map.json').then(r=>{if (!r.ok) throw Error();return r.json();}).then(data=>{
      if (!host.isConnected) return;
      geometry=data;
      paint();
    }).catch(()=>{
      stage.replaceChildren();
      node('p',stage,'rm-error',txt('missing'));
      modes.hidden=true;
    });
    const update = (places,chosen,filtered)=>{
      const changed = current!==chosen;
      current=chosen;
      items=places.map(item=>{
        const level=item.level || (item.fresh?'clear':'missing');
        const total=item.count || (item.fresh?'0':'—');
        return {...item,total,color:colors[level],title:item.label+' · '+total+
          (item.level?' · '+severity(item.level):item.fresh?'':' · '+txt('unavailable'))};
      }).sort((a,b)=>b.count-a.count || a.label.localeCompare(b.label,lang));
      const active=items.find(i=>i.name===chosen);
      if (changed && scale>1) {
        if (!active) setView(1,500,400);
        else if (geometry?.[active.code]) setView(scale,...geometry[active.code].slice(0,2));
      }
      reset.textContent=active?'× '+all:all;
      reset.disabled=!active;
      go.textContent=(active?active.label:txt('matches'))+' · '+filtered+' ↓';
      go.setAttribute('aria-label',go.textContent);
      go.setAttribute('aria-live','polite');
      const focus = rows.contains(document.activeElement) ? document.activeElement.dataset.name : null;
      const scroll = [rows.scrollLeft,rows.scrollTop];
      rows.replaceChildren();
      for(const i of items) {
        const row=button(rows,i.title,()=>pick(i),'');
        row.dataset.name=i.name;
        if (i.name===focus) row.focus({preventScroll:true});
        row.setAttribute('aria-pressed',current===i.name);
        row.style.setProperty('--rm-color',i.color);
        node('span',row,'',i.label);
        node('strong',row,'',i.total);
        row.onmouseenter=row.onfocus=()=>highlight(i);
        row.onmouseleave=row.onblur=()=>highlight(null);
      }
      rows.scrollTo(...scroll);
      legend.replaceChildren();
      node('b',legend,'',txt('key'));
      for (const key of [...rank,'missing']) {
        if (!items.some(i=>key==='missing'?!i.fresh:i.level===key)) continue;
        const tag=node('span',legend,'',key==='missing'?txt('unavailable'):severity(key));
        tag.style.setProperty('--rm-color',colors[key]);
      }
      highlight(null);
      paint();
    };
    update.fit = ()=>setView(1,500,400);
    return update;
  }
  root.NDRegionalMap={mount};
})(window);
