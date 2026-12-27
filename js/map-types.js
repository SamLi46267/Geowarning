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
    close:['关闭','Close','Cerrar','Fermer','Chiudi','閉じる'],
    static:['静态参考图层，预警独立更新。','Static reference layers. Alerts update separately.','Capas estáticas. Los avisos se actualizan por separado.','Fonds statiques. Les alertes sont actualisées séparément.','Mappe statiche. Gli avvisi si aggiornano separatamente.','背景は静的な参考図です。警報は別途更新されます。'],
    failed:['图层不可用，已显示边界。','Layer unavailable. Showing borders.','Capa no disponible. Se muestran las fronteras.','Couche indisponible. Frontières affichées.','Livello non disponibile. Mostro i confini.','レイヤーを取得できないため境界を表示中。'],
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
  function mount(host,region,lang,apply) {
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
      borders:region==='us'?'US Atlas':region==='china'?t('borders'):'Natural Earth'
    };
    const button = add(host,'button','mt-toggle');
    button.setAttribute('aria-haspopup','dialog');
    button.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="m2 7 10-5 10 5-10 5Z M2 12l10 5 10-5 M2 17l10 5 10-5"/></svg>';
    add(button,'b','',t('title'));
    const value=add(button,'em','');
    const key=add(host,'small','mt-key');
    key.setAttribute('role','status');
    const dialog=add(host,'dialog','mt-dialog');
    dialog.setAttribute('aria-label',t('title'));
    const top=add(dialog,'div','mt-top');
    add(top,'strong','',t('title'));
    const close=add(top,'button','mt-close','×');
    close.setAttribute('aria-label',t('close'));
    close.onclick=()=>dialog.close();
    const grid=add(dialog,'div','mt-grid');
    add(dialog,'p','mt-foot',t('static'));
    const options=types.map((id,i)=>{
      const tile=add(grid,'button','mt-tile');
      tile.dataset.type=id;
      const thumb=add(tile,'div','mt-thumb');
      thumb.style.backgroundPosition=regions.indexOf(region)*25+'% '+i*100/9+'%';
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
      choices.set(region,type);
      const token=++sequence;
      const path=url(region,type);
      button.setAttribute('aria-busy','true');
      function show(id,bitmap,failed=false) {
        if (!host.isConnected || sequence!==token) return;
        if (failed) choices.set(region,id);
        value.textContent=t(id);
        button.setAttribute('aria-busy','false');
        host.dataset.mapType=id;
        for (const tile of options) tile.setAttribute('aria-pressed',String(tile.dataset.type===id));
        key.replaceChildren();
        if (failed) key.textContent=t('failed');
        else if (id!=='borders') {
          if (ranges[id]) {
            add(key,'b','',ranges[id][0]);
            add(key,'i','mt-ramp');
            add(key,'b','',ranges[id][1]);
          }
          const label = id==='contours'?'500 m · '+t('approximate'):id==='slope'?t('approximate'):
            id==='density'?t('densityKey'):id==='cover'?t('coverKey'):'';
          add(key,'span','',[label, credits[id] || 'SRTM15+ · GMT'].filter(Boolean).join(' · '));
        }
        apply(id,url(region,id),bitmap,credits[id] || 'SRTM15+ · GMT');
      }
      if (!path) return show('borders',null);
      const image=new Image();
      image.onload=()=>show(type,image);
      image.onerror=()=>show('borders',null,true);
      image.src=path;
    }
    choose(choices.get(region) || (['us','china'].includes(region)?'borders':'satellite'));
  }
  root.NDMapTypes={mount};
})(window);
