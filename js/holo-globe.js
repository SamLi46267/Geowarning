// The landing globe receives published observations from the same snapshot
// as the monitor cards. It does not depend on global-map playback or filters.
(function (root) {
  'use strict';
  let manuallyPaused = false;
  let boundaries;
  async function loadBorders() {
    if (boundaries) return boundaries;
    const response = await fetch('assets/world-countries.geojson');
    if (!response.ok) throw Error('Boundaries unavailable');
    const data = await response.json();
    if (!data?.features?.length) throw Error('Missing boundaries');
    boundaries = data;
    return boundaries;
  }

  function create(host, lang) {
    const hero = host.closest('.main-hero');
    const intro = hero.parentElement.querySelector('.home-intro');
    const cards = hero.parentElement.querySelector('.home-monitors');
    let openingHeight = 0, targetReveal = 0, smoothReveal = 0, revealTime = 0, targetScroll = 0, scrollTime = 0;
    const smoothstep = v => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x); };
    function applyReveal(r) {
      const dep = smoothstep(r / .64);
      hero.style.setProperty('--title-exit', smoothstep(r/.31).toFixed(4));
      hero.style.setProperty('--departure', dep.toFixed(4));
      // Carry the trailing contours through the seam while the heading rises.
      // These properties also update after the phone globe leaves the screen.
      hero.style.setProperty('--wave-travel', smoothstep(r/.58).toFixed(4));
      hero.style.setProperty('--wave-opacity', (1-smoothstep((r-.12)/.55)).toFixed(4));
      intro?.style.setProperty('--arrival', (1 - smoothstep(r / .40)).toFixed(4));
      cards?.style.setProperty('--lift', (1 - smoothstep(r / .6)).toFixed(4));
    }
    const sky = host.querySelector('#bgGlobe');
    const ctx = sky.getContext('2d');
    if (!ctx) return null;
    const button = host.querySelector('.orbit-toggle');
    const disc = document.createElement('div');
    disc.className = 'orbit-earth';
    disc.setAttribute('aria-hidden', 'true');
    const fallback = document.createElement('canvas');
    disc.append(fallback);
    host.insertBefore(disc, button);
    const globe = root.NDHazardGlobe;
    const symbols = root.NDHazardMarkers;
    const points = document.createElement('canvas');
    const ink = points.getContext('2d');
    const tooltip = document.createElement('div');
    const reports = document.createElement('button');
    const attribution = document.createElement('small');
    attribution.className = 'orbit-cloud-credit';
    attribution.hidden = true;
    points.className = 'orbit-points';
    points.setAttribute('aria-hidden', 'true');
    tooltip.className = 'hazard-globe-label';
    tooltip.hidden = true;
    reports.className = 'orbit-reports';
    reports.type = 'button';
    reports.hidden = true;
    host.insertBefore(points, button);
    host.append(tooltip, reports, attribution);
    const motion = root.matchMedia('(prefers-reduced-motion: reduce)');
    const narrow = root.matchMedia('(max-width: 760px)');
    const radians = Math.PI / 180;
    const tilt = 23 * radians;
    const controls = globe.rotateLabels[lang] || globe.rotateLabels.en;
    let earth, ready = false, disposed = false, frame = 0, last = 0;
    let radius, ratio, centerX, centerY, light, height, sceneWidth;
    let markers = [], groups = [], holding = false, picking = false;
    let renderedLongitude = null;
    let visible = !root.IntersectionObserver;
    let elapsed = 0, scroll = 0, dirty = true, reduced = false;
    let waiting = false, failed = false;
    const paused = () => reduced || manuallyPaused || holding || picking || drag;

    let drag, moved = false, turn = 0, zoom = 1, targetZoom = 1, zoomTime = 0;
    const overlay = root.NDHeroOverlay.create(host,disc,sky,tooltip,lang,choose,frozen => {
      if (holding === frozen) return;
      holding = frozen;
      last = 0;
      schedule();
    },schedule);
    const zoomControls = document.createElement('div');
    zoomControls.className = 'orbit-zoom';
    for (const direction of [-1,1]) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = direction > 0 ? '+' : '−';
      control.setAttribute('aria-label',root.NDCore.web(direction > 0 ? 'zoomIn' : 'zoomOut'));
      control.onclick = () => {
        targetZoom = Math.max(.8,Math.min(1.2,targetZoom + direction * .1));
        fitLayers();
        zoomTime = performance.now();
        overlay.hide();
        schedule();
      };
      zoomControls.append(control);
    }
    host.append(zoomControls);
    const layers = document.createElement('div');
    layers.className = 'mt-slot orbit-layers';
    layers.addEventListener('click', clearHover);
    function repaintSurface() {
      renderedLongitude = null;
      schedule();
    }
    const layerObserver = new ResizeObserver(fitLayers);
    function fitLayers() {
      if (!ready || disposed || !layers.isConnected || !radius) return;
      const focused = document.activeElement?.closest('.mt-quick');
      const gap = 12, inset = 20, w = host.clientWidth, h = host.clientHeight;
      // On rotation WebKit can fire the viewport event before the scene resizes.
      if (w===sceneWidth && h===height && !narrow.matches &&
          (root.visualViewport?.scale ?? 1)<=1) {
        // Reserve the full marker touch radius and label sweep throughout zoom.
        // Use layout offsets so scrolling and rotating never change the fit.
        const r = radius * Math.max(zoom,targetZoom);
        const edge = Math.max(centerX+r+24,overlay.rightEdge(r),
          ...[zoomControls,button,reports,attribution].map(el=>el.offsetLeft+el.offsetWidth));
        const width = Math.min(196,Math.floor(w-edge-gap-inset));
        if (width>=166) {
          layers.dataset.layout='rail';
          layers.style.setProperty('--choice-width',width+'px');
          layers.style.setProperty('--choice-right',inset+'px');
          // offsetTop is relative to the landing container below the header.
          const sceneTop = host.getBoundingClientRect().top + root.scrollY;
          const available = Math.min(h,document.documentElement.clientHeight-sceneTop);
          const listHeight = layers.offsetHeight;
          if (listHeight+2*gap<=available && [...layers.querySelectorAll('.mt-quick,.mt-toggle')].every(
            tile => tile.scrollWidth<=tile.clientWidth && tile.scrollHeight<=tile.clientHeight)) {
            layers.style.setProperty('--choice-top',Math.floor((available-listHeight)/2)+'px');
            return;
          }
        }
      }
      delete layers.dataset.layout;
      if (focused && layers.contains(focused)) layers.querySelector('.mt-toggle').focus({preventScroll:true});
    }
    function mountLayers() {
      if (!root.NDMapTypes) return;
      host.insertBefore(layers, zoomControls);
      // Reuse the already decoded satellite surface. Only Borders needs
      // country geometry, and the homepage has independent view preferences.
      root.NDMapTypes.mount(layers,'global',lang,({type,bitmap,duration,countries,label,source}) => {
        earth.setBasemap(type,bitmap,duration,{countries},repaintSurface);
        if (earth.referenceMap) {
          attribution.hidden = false;
          attribution.textContent = label + ' · ' + source;
        }
      }, null, {scope:'home',satelliteImage:earth.satelliteImage,loadBorders});
      for (const el of [zoomControls,button,reports,attribution,layers.querySelector('.mt-error')]) layerObserver.observe(el);
      document.fonts?.ready.then(fitLayers);
      document.fonts?.addEventListener('loadingdone',fitLayers);
      root.visualViewport?.addEventListener('resize',fitLayers);
    }
    function layout() {
      if (disposed || !host.clientWidth || !host.clientHeight) return;
      const w = host.clientWidth, h = host.clientHeight;
      light = document.documentElement.dataset.theme === 'light';
      height = h;
      sceneWidth = w;
      renderedLongitude = null;
      ratio = Math.min(root.devicePixelRatio || 1, 2, Math.sqrt(2800000 / (w * h)));
      centerX = w / 2 + (narrow.matches ? 0 : Math.min(w, 1360) * .249);
      centerY = h * .495 - (narrow.matches ? 7 : 0);
      const edgeX = narrow.matches ? 12 : 16;
      const edgeTop = narrow.matches ? 10 : 16;
      const edgeBottom = narrow.matches ? 24 : 10;
      const maxRadius = Math.max(64, Math.min(centerX - edgeX, w - centerX - edgeX, centerY - edgeTop, h - centerY - edgeBottom));
      // Size the sphere independently of the full-height sky. Keep the same
      // radius for drawing, marker hit testing and the layer gallery fit check.
      const desiredRadius = narrow.matches
        ? Math.min(h * .405, w * .28)
        : Math.min(h * .405, Math.min(w, 1360) * .224);
      const size = Math.round(2 * Math.min(desiredRadius, maxRadius));
      radius = size / 2;
      points.width = Math.round(w * ratio);
      points.height = Math.round(h * ratio);
      ink?.setTransform(ratio, 0, 0, ratio, 0, 0);
      disc.style.width = disc.style.height = size + 'px';
      disc.style.left = (centerX - radius) + 'px';
      disc.style.top = (centerY - radius) + 'px';
      earth?.size(size, size, ratio);
      if (!light) globe.drawSpace(sky, w, h, ratio);
      else {
        sky.width = Math.round(w * ratio);
        sky.height = Math.round(h * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      }

      // A fixed star field and orbital paths only need redrawing on resize.
      ctx.save();
      ctx.translate(centerX, centerY);
      for (const [a, b, angle] of [[1.32, .69, -.39], [1.48, .77, -.39], [1.13, 1.13, 0]]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * a, radius * b, angle, 0, 2 * Math.PI);
        ctx.strokeStyle = light ? 'rgba(13,95,134,.22)' : 'rgba(127,206,244,.22)';
        ctx.lineWidth = .85;
        ctx.stroke();
      }
      ctx.restore();
      overlay.resize(w,h,centerX,centerY,radius,ratio,light,narrow.matches);
      fitLayers();
      if (!ready) drawFallback();
      updateScroll();
      schedule();
    }

    // A small orthographic land grid is also the permanent no-WebGL and
    // data-saver treatment. It never depends on the network or a render loop.
    function drawFallback() {
      const c = fallback.getContext('2d');
      if (!c) return;
      const size = fallback.width = fallback.height = Math.round(radius * 2 * ratio);
      const r = size / 2;
      const fill = c.createRadialGradient(r * .55, r * .4, 0, r, r, r * 1.3);
      fill.addColorStop(0, '#205f82');
      fill.addColorStop(1, '#041227');
      c.fillStyle = fill;
      c.fillRect(0, 0, size, size);
      for (const [lon, lat] of (root.GLOBE_LAND || [])) {
        const phi = lat * radians, delta = (lon - 108 - turn) * radians;
        const y = Math.sin(phi), z = Math.cos(delta) * Math.cos(phi);
        if (y * Math.sin(tilt) + z * Math.cos(tilt) < 0) continue;
        const x = Math.cos(phi) * Math.sin(delta);
        c.fillStyle = '#8bdeef';
        c.fillRect(r * (1 + x), r * (1 - y * Math.cos(tilt) + z * Math.sin(tilt)), .009 * r, .009 * r);
      }
    }

    // Only the homepage transforms its Earth on scroll. Cache dimensions in
    // ResizeObserver, read scrollY once, and apply disc and marker updates in
    // the same frame. No layout properties are changed by the animation.
    function updateScroll() {
      // On phones the globe leaves the viewport before the copy. Keep
      // the handoff tied to the full opening even after WebGL goes idle.
      const y = Math.max(0, root.scrollY);
      const progressY = !openingHeight ? 0 : Math.min(1, y / openingHeight);
      if (progressY !== targetReveal) {
        if (reduced || !openingHeight) {
          targetReveal = smoothReveal = progressY;
          applyReveal(smoothReveal);
        } else {
          if (smoothReveal === targetReveal) revealTime = performance.now();
          targetReveal = progressY;
          if (!disposed && !document.hidden && !frame) frame = requestAnimationFrame(draw);
        }
      }
      if (!visible || !height) return;
      // Keep the sphere centered in the remaining visible banner while
      // shrinking as the page scrolls down. Once 37% has scrolled away,
      // ease the scale to its minimum size and let the whole scene scroll
      // out. Ease only the presentation, never the actual scroll offset.
      const travel = reduced ? 0 : Math.min(.55, y / height);
      const tail = Math.max(0, travel - .37);
      const progress = travel - tail * tail / .36;
      if (progress !== targetScroll) {
        if (scroll === targetScroll) scrollTime = performance.now();
        targetScroll = progress;
        clearHover();
        schedule();
      }
    }
    function project(lon, scale, dx, dy, rafTime, waveSpan) {
      if (!ink) return;
      const r = radius * scale, sin = Math.sin(tilt), cos = Math.cos(tilt);
      const visibleRows = [];
      for (const row of markers) {
        const delta = (row.lon - lon) * radians;
        const z = row.cosLat * Math.cos(delta);
        if (row.sinLat * sin + z * cos < 0) continue;
        row.x = centerX + dx + r * row.cosLat * Math.sin(delta);
        row.y = centerY + dy - r * (row.sinLat * cos - z * sin);
        visibleRows.push(row);
      }
      ink.clearRect(0, 0, points.width / ratio, points.height / ratio);
      groups = symbols.group(visibleRows, narrow.matches ? 37 : 35);
      overlay.draw(ink,groups,r,centerY+dy,scroll,elapsed,rafTime,waveSpan,centerX+dx);
      symbols.draw(ink, groups, true);
    }
    function draw(time) {
      frame = 0;
      if (disposed || document.hidden) return;
      let revealChanged = false;
      if (smoothReveal !== targetReveal) {
        const dt = Math.max(0, time - revealTime);
        revealTime = time;
        smoothReveal += (targetReveal - smoothReveal) * (1 - Math.exp(-dt / 75));
        if (reduced || Math.abs(targetReveal - smoothReveal) < .0005) smoothReveal = targetReveal;
        applyReveal(smoothReveal);
        revealChanged = true;
      }
      if (!radius || !visible) {
        if (smoothReveal !== targetReveal && !disposed && !document.hidden) frame = requestAnimationFrame(draw);
        return;
      }
      const moving = ready && !paused();
      const minStep = 1000 / (narrow.matches ? 30 : 60) - 1;
      const spin = moving && (!last || time - last >= minStep);
      const cursorActive = overlay.active();
      if (dirty || spin || cursorActive || zoom !== targetZoom || scroll !== targetScroll || revealChanged) {
        // One shared transform for the surface, projected points and labels.
        // Smooth wheel steps with a short, frame-rate-independent tail.
        if (scroll !== targetScroll) {
          const dt = Math.max(0, time - scrollTime);
          scrollTime = time;
          scroll += (targetScroll - scroll) * (1 - Math.exp(-dt / 70));
          if (reduced || Math.abs(targetScroll - scroll) < .0006) scroll = targetScroll;
        }
        if (zoom !== targetZoom) {
          const dt = Math.max(0,time-zoomTime);
          zoomTime = time;
          zoom += (targetZoom-zoom)*(1-Math.exp(-dt/75));
          if (paused() || !ready || Math.abs(targetZoom-zoom)<.001) {
            zoom=targetZoom;
            fitLayers();
          }
        }
        if (spin) {
          if (last) elapsed += Math.min(100, time - last);
          last = time;
        }
        // The static fallback and the satellite surface have the same tilt.
        const approach = reduced ? 0 : Math.exp(-elapsed / 700);
        const lon = 108 + turn + (!ready || reduced ? 0 : 14 * approach + (elapsed * .0025) % 360);
        if (ready && lon !== renderedLongitude) {
          earth.globe.rotation.set(tilt, -(lon + 90) * radians, 0);
          earth.render(Date.now(), elapsed, spin ? time : 0);
          renderedLongitude = lon;
        }
        const dive = reduced ? 0 : scroll;
        // Move down only as far as shrinking the sphere frees space. Keep
        // the lower limb in view after the contours move into the next section.
        const scale = zoom * (1 - .64 * dive);
        const margin = Math.max(0,height-centerY-radius*zoom-16);
        const dy = Math.min(dive * height * .5, radius*(zoom-scale) + dive*margin);
        const waveSpan = reduced ? 1 : 1 - .78 * smoothstep((smoothReveal-.07) / .58);
        // Slide into the space freed by the shrinking radius. The rightmost
        // edge never exceeds its original position or covers the layer picker.
        const dx = narrow.matches ? 0 : (zoom-scale) * radius * .56;
        disc.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + scale + ')';
        project(lon, scale, dx, dy, time, waveSpan);
        dirty = false;
      }
      if (moving || cursorActive || zoom !== targetZoom || scroll !== targetScroll || smoothReveal !== targetReveal) {
        frame = requestAnimationFrame(draw);
      }
    }
    function schedule() {
      dirty = true;
      if (disposed || document.hidden || (!visible && smoothReveal === targetReveal)) {
        cancelAnimationFrame(frame);
        frame = last = 0;
      } else if (!frame) frame = requestAnimationFrame(draw);
    }
    function clearHover() { overlay.hide(); }
    function startDrag(event) {
      if (event.target.closest('button,.orbit-detail,.mt-slot') || !event.isPrimary || event.button !== 0) return;
      moved = false;
      const box = disc.getBoundingClientRect();
      if (Math.hypot(event.clientX-box.left-box.width/2,event.clientY-box.top-box.height/2) > box.width/2) return;
      drag = { x:event.clientX, turn, id:event.pointerId };
    }
    function stopDrag(event) {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      last = 0;
      schedule();
    }
    function hover(event) {
      if (event.pointerId === drag?.id) {
        const dx = event.clientX-drag.x;
        if (Math.abs(dx) < 6 && !moved) return;
        moved = true;
        host.setPointerCapture(event.pointerId);
        turn = drag.turn - dx * 50 / radius;
        if (!ready) drawFallback();
        schedule();
        return;
      }
      if (event.pointerType !== 'mouse' || picking || event.target.closest('.orbit-tag,.orbit-detail,.mt-slot')) return;
      const group = !event.target.closest('button') && symbols.hit(groups, event, points);
      if (group) overlay.show(group);
      else overlay.leave();
    }
    function choose(rows) {
      if (picking || !rows.length) return;
      picking = true;
      clearHover();
      symbols.picker(rows, lang, row => { root.location.hash = row.href; }, () => {
        picking = false;
        last = 0;
        schedule();
      });
    }
    function inspect(event) {
      if (event.target.closest('button,.orbit-detail,.mt-slot') || moved) return;
      const group = symbols.hit(groups, event, points);
      if (!group) return;
      if (group.rows.length > 1) choose(group.rows);
      else overlay.show(group,true);
    }
    reports.addEventListener('click', () => choose(markers));
    host.addEventListener('pointermove', hover);
    host.addEventListener('pointerleave', overlay.leave);
    host.addEventListener('pointerdown', startDrag);
    root.addEventListener('pointerup', stopDrag);
    host.addEventListener('pointercancel', stopDrag);
    host.addEventListener('lostpointercapture', stopDrag);
    host.addEventListener('click', inspect);
    function preference() {
      reduced = motion.matches || document.documentElement.classList.contains('reduce-motion') ||
        document.documentElement.classList.contains('crisis-mode');
      if (reduced) {
        smoothReveal = targetReveal;
        applyReveal(smoothReveal);
      }
      overlay.motion(!reduced && !manuallyPaused && !failed && !root.navigator.connection?.saveData);
      button.hidden = reduced || !ready;
      button.setAttribute('aria-label', controls[manuallyPaused ? 1 : 0]);
      button.title = button.getAttribute('aria-label');
      button.dataset.paused = String(manuallyPaused);
      last = 0;
      updateScroll();
      schedule();
    }
    function release() {
      if (!earth) return;
      layerObserver.disconnect();
      document.fonts?.removeEventListener('loadingdone',fitLayers);
      root.visualViewport?.removeEventListener('resize',fitLayers);
      layers.querySelector('dialog[open]')?.close();
      layers.remove();
      earth.renderer.domElement.removeEventListener('webglcontextlost', fallbackOnly);
      earth.renderer.domElement.remove();
      earth.dispose();
      earth = null;
    }
    function fallbackOnly() {
      failed = true;
      overlay.motion(false);
      ready = false;
      release();
      fallback.hidden = false;
      attribution.hidden = true;
      host.classList.remove('earth-ready');
      button.hidden = true;
      layout();
    }
    function load() {
      if (waiting || earth || disposed || failed || document.hidden || !visible || !radius ||
          root.navigator.connection?.saveData || document.documentElement.classList.contains('high-contrast')) return;
      waiting = true;
      // Fetch the surface alongside the renderer, only for a visible 3D
      // globe. Keep the data-saver and high-contrast paths network-free.
      const surface = document.createElement('link');
      surface.rel = 'preload';
      surface.as = 'image';
      surface.href = 'assets/world-satellite.webp';
      document.head.append(surface);
      root.NDCore.loadScript('js/three.min.js?v=20261114n', {
        check: () => Boolean(root.THREE), timeout: 15000
      }).then(() => {
        if (disposed || !host.isConnected || !visible || document.hidden) return;
        earth = globe.createEarth(root.THREE, true);
        earth.renderer.domElement.addEventListener('webglcontextlost', fallbackOnly);
        earth.fail = fallbackOnly;
        earth.ready = () => earth.updateBorders(null, null);
        earth.redraw = () => {
          if (!earth.referenceMap) {
            attribution.hidden = !earth.cloudLayer;
            attribution.textContent = globe.caption(lang, null, earth.cloudLayer);
          }
          if (ready) return repaintSurface();
          ready = true;
          disc.append(earth.renderer.domElement);
          fallback.hidden = true;
          host.classList.add('earth-ready');
          mountLayers();
          layout();
          preference();
        };
        earth.ready();
      }).catch(() => { if (!disposed) fallbackOnly(); }).finally(() => { surface.remove(); waiting = false; });
    }
    function visibility() {
      if (visible && !document.hidden) {
        renderedLongitude = null;
        updateScroll();
        load();
      }
      schedule();
    }
    const lightTimer = setInterval(() => {
      // Paused and reduced-motion views still show the correct time of day.
      if (!visible || !ready || document.hidden || !paused()) return;
      renderedLongitude = null;
      schedule();
    }, 60000);
    button.addEventListener('click', () => {
      manuallyPaused = !manuallyPaused;
      preference();
    });
    const observer = new ResizeObserver(() => {
      openingHeight = hero.offsetHeight;
      layout();
      load();
    });
    observer.observe(hero);
    observer.observe(host);
    const intersection = root.IntersectionObserver && new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      visibility();
    });
    intersection?.observe(host);
    const settings = new MutationObserver(() => { preference(); layout(); load(); });
    settings.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    motion.addEventListener('change', preference);
    document.addEventListener('visibilitychange', visibility);
    root.addEventListener('scroll', updateScroll, { passive: true });
    preference();
    layout();
    load();
    return {
      resize: layout,
      setMarkers(rows) {
        clearHover();
        markers = symbols.prepare(rows).map(row => ({
          ...row, sinLat: Math.sin(row.lat * radians), cosLat: Math.cos(row.lat * radians)
        }));
        reports.hidden = !markers.length;
        reports.textContent = symbols.title(lang);
        schedule();
      },
      destroy() {
        disposed = true;
        clearInterval(lightTimer);
        cancelAnimationFrame(frame);
        host.removeEventListener('pointermove', hover);
        overlay.destroy();
        host.removeEventListener('pointerleave', overlay.leave);
        host.removeEventListener('pointerdown', startDrag);
        root.removeEventListener('pointerup', stopDrag);
        host.removeEventListener('pointercancel', stopDrag);
        host.removeEventListener('lostpointercapture', stopDrag);
        host.removeEventListener('click', inspect);
        observer.disconnect();
        intersection?.disconnect();
        settings.disconnect();
        motion.removeEventListener('change', preference);
        document.removeEventListener('visibilitychange', visibility);
        root.removeEventListener('scroll', updateScroll);
        release();
      }
    };
  }
  root.__modules['holo-globe'] = { create };
})(window);
