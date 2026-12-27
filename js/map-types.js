/* Shared basemap picker. Reference rasters never supply or reclassify warnings. */
(function(root) {
  'use strict';
  const names = {
    title:['地图类型','Map type','Tipo de mapa','Type de carte','Tipo di mappa','地図の種類'],
    satellite:['卫星影像','Satellite','Satélite','Satellite','Satellite','衛星画像'],
    topo:['地形图','Topography','Topografía','Topographie','Topografia','地形図'],
    relief:['地形阴影','Hillshade','Relieve','Relief ombré','Ombreggiatura','陰影起伏'],
    elevation:['海拔','Elevation','Altitud','Altitude','Altitudine','標高'],
    contours:['等高线','Contours','Curvas de nivel','Courbes de niveau','Curve di livello','等高線'],
    slope:['坡度','Slope','Pendiente','Pente','Pendenza','傾斜'],
    depth:['海底地形','Ocean depth','Profundidad marina','Profondeur marine','Profondità marina','海底地形'],
    night:['夜间灯光','Night lights','Luces nocturnas','Lumières nocturnes','Luci notturne','夜間光'],
    cover:['土地覆盖','Land cover','Cobertura del suelo','Occupation du sol','Copertura del suolo','土地被覆'],
    density:['人口密度','Population density','Densidad de población','Densité de population','Densità di popolazione','人口密度'],
    borders:['边界','Borders','Fronteras','Frontières','Confini','境界'],
    legend:['图例','Map key','Leyenda','Légende','Legenda','凡例'],
    close:['关闭','Close','Cerrar','Fermer','Chiudi','閉じる'],
    static:['静态参考图层，预警独立更新。','Static reference layers. Alerts update separately.','Capas estáticas. Los avisos se actualizan por separado.','Fonds statiques. Les alertes sont actualisées séparément.','Mappe statiche. Gli avvisi si aggiornano separatamente.','背景は静的な参考図です。警報は別途更新されます。'],
    failed:['图层不可用，已显示边界。','Layer unavailable. Showing borders.','Capa no disponible. Se muestran las fronteras.','Couche indisponible. Frontières affichées.','Livello non disponibile. Mostro i confini.','レイヤーを取得できないため境界を表示中。'],
    unchanged:['图层不可用，已保留当前视图。','Layer unavailable. Current view retained.','Capa no disponible. Se mantiene la vista actual.','Couche indisponible. Vue actuelle conservée.','Livello non disponibile. Vista attuale mantenuta.','このレイヤーは表示できません。現在の表示を維持します。'],
    approximate:['近似值','Approximate','Aproximado','Approximatif','Indicativo','概算'],
    coverKey:['绿色为森林，红色为城区','Green forest · Red urban','Verde bosque · Rojo urbano','Vert forêt · Rouge urbain','Verde bosco · Rosso urbano','緑は森林・赤は市街地'],
    densityKey:['深红色表示人口密集','Deep red · Higher density','Rojo intenso · Mayor densidad','Rouge foncé · Densité élevée','Rosso scuro · Alta densità','濃い赤ほど高密度']
  };
  // Matches the row and column order in tools/map-layers.py.
  const types = ['satellite','topo','relief','elevation','contours','slope','depth','night','cover','density','borders'];
  const regions = ['global','china','europe','japan','us'];
  const satellite = {global:'world-satellite.webp',china:'china-nasa.webp',japan:'japan-map.jpg',europe:'europe-map.jpg'};
  const choices = new Map();
  const ranges = {
    topo:['0','5,500+ m'],elevation:['0','5,500+ m'],slope:['0°','25°+'],depth:['−7,000','0 m']
  };
  function url(region,type) {
    if (type==='borders') return '';
    return 'assets/'+(type==='satellite' && satellite[region] || 'layers/'+region+'-'+type+'.webp');
  }
  const duration = 440;
  const motionAllowed = () => !document.hidden &&
    !document.documentElement.matches('.reduce-motion,.crisis-mode') &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Keep the outgoing pixels in map coordinates, below every label and hit target.
  // This also keeps an in-progress fade registered while the user pans or zooms.
  function swapRasters(images,change,from,to) {
    const [base] = images;
    if (!base?.animate) return change();
    const options = {duration,easing:'cubic-bezier(.333,0,.667,1)'};
    const svg = base.ownerSVGElement;
    const old = document.createElementNS(svg.namespaceURI,'g');
    old.setAttribute('aria-hidden','true');
    old.setAttribute('pointer-events','none');
    old.classList.add('mt-outgoing');
    if (from!=='borders') {
      for (const image of images) {
        if (image.style.display==='none' || !image.getAttribute('href')) continue;
        const copy = image.cloneNode(false);
        copy.removeAttribute('id');
        copy.removeAttribute('class');
        // Preserve the current blend on a rapid second selection.
        copy.style.opacity = getComputedStyle(image).opacity;
        old.append(copy);
      }
    }
    // Keep higher-detail satellite tiles with their base until the handoff.
    images.at(-1).after(old);
    change();
    const incoming = from==='borders' || (to==='depth' && base.classList.contains('ch-nasa'));
    if (incoming) base.before(old); // China depth expands beyond the coastline clip.
    if (incoming) {
      for (const tile of images.slice(1)) tile.animate({opacity:[0,1]},options);
    }
    const target = incoming ? base : old;
    const fade = target.animate({opacity:incoming?[0,1]:[1,0]},options);
    const cleanup = () => old.remove();
    fade.oncancel = fade.onfinish = cleanup;
  }

  function mount(host,region,lang,apply,rasters,{scope=region,satelliteImage,loadBorders}={}) {
    if (!host) return;
    const ix = ['zh','en','es','fr','it','ja'].indexOf(lang);
    const t = key => names[key][ix] || names[key][1];
    const add = (parent,tag,cls,label)=>{
      const el = document.createElement(tag);
      el.className=cls;
      if (label) el.textContent=label;
      if (tag==='button') el.type='button';
      parent.append(el);
      return el;
    };
    const credits = {
      satellite:'NASA Blue Marble', night:'NASA VIIRS · 2016',cover:'MODIS IGBP · 2024',density:'CIESIN GPWv4 · 2020',
      borders:region==='us'?'US Atlas':region==='china'?'DataV':'Natural Earth'
    };
    // Inline shortcuts and the full legend dialog share one selection and
    // loading sequence. Only the homepage can opt into the expanded layout.
    const shortcuts = scope==='home' ? add(host,'div','mt-shortcuts') : null;
    const button = add(host,'button','mt-toggle');
    button.setAttribute('aria-haspopup','dialog');
    const preview = add(button,'span','mt-preview');
    preview.setAttribute('aria-hidden','true');
    const panel = add(button,'span','mt-info');
    panel.setAttribute('aria-live','polite');
    const sample = (thumb,i) => {
      thumb.style.backgroundPosition=regions.indexOf(region)*25+'% '+i*100/9+'%';
    };

    const quickOptions = [];
    if (shortcuts) {
      host.setAttribute('role','group');
      host.setAttribute('aria-label',t('title'));
      add(button,'span','mt-key-label',t('legend'));
      types.forEach((id,i)=>{
        const tile=add(shortcuts,'button','mt-quick');
        tile.dataset.layer=id;
        const thumb=add(tile,'span','mt-thumb');
        thumb.setAttribute('aria-hidden','true');
        if (id==='borders') thumb.classList.add('mt-outline');
        else sample(thumb,i);
        add(tile,'span','mt-name',t(id));
        tile.onclick=()=>choose(id);
        quickOptions.push(tile);
      });
    }

    // Stack the localized captions in one grid cell. Even a two-line legend
    // reserves its height before the first choice, so the map never shifts.
    const captions=types.map((id,i)=>{
      const thumb = add(preview,'span','mt-thumb');
      if (id==='borders') thumb.classList.add('mt-outline');
      else sample(thumb,i);
      const caption = add(panel,'span','mt-caption');
      const title = add(caption,'span','mt-title');
      add(title,'b','',t('title'));
      add(title,'em','',t(id));
      const key = add(caption,'small','mt-legend');
      if (ranges[id]) {
        const scale=add(key,'span','mt-scale');
        add(scale,'b','',ranges[id][0]);
        add(scale,'i','mt-ramp');
        add(scale,'b','',ranges[id][1]);
      }
      const label = id==='contours'?'500 m · '+t('approximate'):id==='slope'?t('approximate'):
        id==='density'?t('densityKey'):id==='cover'?t('coverKey'):'';
      add(key,'span','',[label, credits[id] || 'SRTM15+ · GMT'].filter(Boolean).join(' · '));
      return {id,caption,thumb,key};
    });
    const failure=add(host,'small','mt-error');
    failure.setAttribute('role','status');
    function captionFor(type,failed) {
      if (satelliteImage) {
        button.title = t('title')+' · '+t(type);
        button.setAttribute('aria-label',button.title+' · '+t('legend'));
        const details=captions.find(item=>item.id===type).key.cloneNode(true);
        const name=document.createElement('strong');
        name.textContent=t(type);
        details.prepend(name);
        legend.replaceChildren(details);
      }
      for (const {id,caption,thumb,key} of captions) {
        caption.setAttribute('aria-hidden',String(id!==type));
        thumb.classList.toggle('mt-current',id===type);
        key.classList.toggle('mt-key',id===type && !failed);
      }
      failure.classList.toggle('mt-key',failed);
      failure.textContent=failed?t('failed'):'';
    }
    const dialog=add(host,'dialog','mt-dialog');
    dialog.setAttribute('aria-label',t('title'));
    const top=add(dialog,'div','mt-top');
    add(top,'strong','',t('title'));
    const close=add(top,'button','mt-close','×');
    close.setAttribute('aria-label',t('close'));
    close.onclick=()=>dialog.close();
    const legend=satelliteImage && add(dialog,'div','mt-active-key');
    const grid=add(dialog,'div','mt-grid');
    add(dialog,'p','mt-foot',t('static'));
    const options=types.map((id,i)=>{
      const tile=add(grid,'button','mt-tile');
      tile.dataset.type=id;
      const thumb=add(tile,'div','mt-thumb');
      sample(thumb,i);
      add(tile,'b','',t(id));
      add(tile,'small','',id==='contours'?'500 m':credits[id] || 'SRTM15+');
      tile.onclick=()=>{dialog.close();choose(id);};
      return tile;
    });
    button.onclick=()=>{
      dialog.showModal();
      dialog.querySelector('[aria-pressed=true]')?.focus();
    };
    dialog.addEventListener('click',event=>{
      if (event.target!==dialog) return;
      const b=dialog.getBoundingClientRect();
      if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom) dialog.close();
    });
    let sequence=0;
    function choose(type) {
      // A feed refresh can remount the map before the requested image decodes.
      // Keep the request across remounts. Only the current host may commit a fallback.
      choices.set(scope,type);
      const token=++sequence;
      const path=url(region,type);
      button.setAttribute('aria-busy','true');
      if (shortcuts) shortcuts.setAttribute('aria-busy','true');
      const current=()=>host.isConnected && sequence===token;
      function show(id,bitmap,failed=false,countries) {
        if (!current()) return;
        if (failed) choices.set(scope,id);
        const from=host.dataset.mapType;
        const animate=from && from!==id && !failed && motionAllowed();
        const change=()=>apply({type:id,path:url(region,id),bitmap,countries,label:t(id),source:credits[id] || 'SRTM15+ · GMT',
          duration:animate?duration:0});
        if (animate && rasters) swapRasters(rasters(),change,from,id);
        else change();
        captionFor(id,failed);
        button.setAttribute('aria-busy','false');
        if (shortcuts) shortcuts.setAttribute('aria-busy','false');
        host.dataset.mapType=id;
        for (const tile of quickOptions) tile.setAttribute('aria-pressed',String(tile.dataset.layer===id));
        for (const tile of options) tile.setAttribute('aria-pressed',String(tile.dataset.type===id));
      }
      function unavailable() {
        if (!current()) return;
        if (!satelliteImage) return show('borders',null,true);
        // A homepage globe has no preloaded boundaries. Keep a working
        // layer on screen even when both imagery and borders are offline.
        choices.set(scope,host.dataset.mapType);
        button.setAttribute('aria-busy','false');
        if (shortcuts) shortcuts.setAttribute('aria-busy','false');
        failure.textContent=t('unchanged');
      }
      if (satelliteImage && type==='satellite') return show(type,satelliteImage);
      if (!path && loadBorders) {
        loadBorders().then(data=>show(type,null,false,data),unavailable);
        return;
      }
      if (!path) return show('borders',null);
      const image=new Image();
      image.onload=async ()=>{
        if (image.decode) {
          try { await image.decode(); }
          catch { if (!image.naturalWidth) return unavailable(); }
        }
        show(type,image);
      };
      image.onerror=unavailable;
      image.src=path;
    }
    const initial=choices.get(scope) || (['us','china'].includes(region)?'borders':'satellite');
    if (satelliteImage && initial!=='satellite') choose('satellite');
    captionFor(host.dataset.mapType || initial,false);
    choose(initial);
  }
  root.NDMapTypes={mount,motionAllowed};
})(window);
