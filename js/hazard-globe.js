// Orthographic 3D Earth with a screen-space layer for legible, selectable alerts.
(function (root) {
  'use strict';
  const rad = Math.PI / 180;
  const tau = Math.PI * 2;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const instructions = {
    en: '3D alert globe. Drag or use arrow keys to rotate, + and − to zoom, Home to reset. Use the alert list below to select an event.',
    zh: '三维预警地球。拖动或使用方向键旋转，按 + 或 − 缩放，按 Home 复位。可在下方列表中选择预警。',
    es: 'Globo de alertas 3D. Arrastra o usa las flechas para girar, + y − para acercar o alejar e Inicio para restablecer. Selecciona una alerta en la lista.',
    fr: 'Globe des alertes en 3D. Faites glisser ou utilisez les flèches pour tourner, + et − pour zoomer, Début pour réinitialiser. Sélectionnez une alerte dans la liste.',
    it: 'Globo 3D delle allerte. Trascina o usa le frecce per ruotare, + e − per lo zoom e Home per ripristinare. Scegli un evento nell’elenco.',
    ja: '3D警報地球儀。ドラッグまたは矢印キーで回転、+ と − で拡大・縮小、Home キーでリセットできます。下のリストから警報を選択してください。'
  };

  // Illustrative sky, kept separate from geographic markers and redrawn only on resize.
  function drawSpace(sky, width, height, ratio) {
    const ctx = sky.getContext('2d');
    if (!ctx) return;
    sky.width = Math.round(width * ratio);
    sky.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    let seed = 87211;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function haze(x, y, r, color) {
      const fog = ctx.createRadialGradient(x, y, 0, x, y, r);
      fog.addColorStop(0, color);
      fog.addColorStop(1, 'transparent');
      ctx.fillStyle = fog;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const size = Math.min(width, height);
    const band = x => height * (.82 - .66 * x / width);
    for (let i = 0; i < 45; i++) {
      const x = width * random();
      haze(x, band(x) + size * .28 * (random() - .5), (.08 + random() * .36) * size,
        ['#273a791a', '#446a951a', '#75549710'][i % 3]);
    }
    const count = Math.min(3900, Math.floor(width * height / 240));
    for (let i = 0; i < count; i++) {
      const x = random() * width;
      const y = i % 2 ? random() * height : band(x) + size * (random() + random() - 1) * .33;
      const glow = random() ** 5;
      if (glow > .91) haze(x, y, 5, '#93c9ff5c');
      ctx.fillStyle = ['#93c2ff', '#ffdfbe', '#fff', '#b5d4ee'][i % 4];
      ctx.globalAlpha = .18 + .7 * glow + .12 * random();
      ctx.beginPath();
      ctx.arc(x, y, .35 + .72 * glow, 0, tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const motion = root.matchMedia('(prefers-reduced-motion: reduce)');
  const rotateLabels = {
    en: ['Pause rotation', 'Start rotation'],
    zh: ['暂停自转', '开始自转'],
    es: ['Pausar rotación', 'Iniciar rotación'],
    fr: ['Suspendre la rotation', 'Lancer la rotation'],
    it: ['Pausa rotazione', 'Avvia rotazione'],
    ja: ['回転を一時停止', '回転を開始']
  };
  const scenery = {
    en: ['Sunlight', 'Illustrative clouds'],
    zh: ['太阳光照', '示意云层'],
    es: ['Luz solar', 'Nubes ilustrativas'],
    fr: ['Lumière solaire', 'Nuages illustratifs'],
    it: ['Luce solare', 'Nuvole illustrative'],
    ja: ['太陽光', '雲はイメージ']
  };
  function caption(lang, utc, clouds) {
    const [light, cloud] = scenery[lang] || scenery.en;
    return [utc && light + ' · ' + new Date(utc).toISOString().slice(0,16).replace('T', ' ') + ' UTC',
      clouds && 'NASA 2002 · ' + cloud].filter(Boolean).join('   /   ');
  }
  let rotateChoice;

  // The dashboard rebuilds its DOM on filter changes. Reuse the GPU resources
  // across these synchronous repaints and release them on navigation.
  let idleEarth;
  const longitude = degrees => ((degrees + 180) % 360 + 360) % 360 - 180;
  // Approximate subsolar point from UTC and the equation of time. The Sun
  // follows the map's coordinates, independent of camera position and spin.
  // US Naval Observatory https://aa.usno.navy.mil/faq/sun_approx
  function subsolar(utc) {
    const days = utc / 86400000 - 10957.5; // J2000.0 = 2000-01-01 12:00 UTC
    const anomaly = (357.529 + .98560028 * days) * rad;
    const mean = (280.459 + .98564736 * days) % 360;
    const ecliptic = (mean + 1.915 * Math.sin(anomaly) + .020 * Math.sin(2 * anomaly)) * rad;
    const tilt = (23.439 - .00000036 * days) * rad;
    const ra = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / rad;
    return {
      lat: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)) / rad,
      lon: longitude(180 - (utc % 86400000) / 240000 + ra - mean)
    };
  }

  // Camera-facing limb and Earth-fixed daylight use separate normals. The
  // cloud layer moves in texture space. It never affects positions or picks.
  function surfaceMaterial(THREE, hero, sky, cap = false) {
    const material = new THREE.MeshBasicMaterial({ color: 0x153550 });
    const clouds = material.userData.clouds = { value: null };
    const previous = material.userData.previous = { value: null };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, sky);
      shader.uniforms.cloudMap = clouds;
      shader.uniforms.previousMap = previous;
      shader.uniforms.polar = { value: cap };
      shader.uniforms.artwork = { value: hero ? 1 : 0 };
      shader.vertexShader = 'varying vec3 sphereNormal;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n sphereNormal = normalMatrix * normal;');
      shader.fragmentShader = `
        varying vec3 sphereNormal;
        uniform float artwork, cloudOpacity, referenceMap, mapMix;
        uniform bool polar;
        uniform vec3 sunDirection, cloudOffset;
        uniform sampler2D cloudMap, previousMap;
      ` +
        shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          #ifdef USE_MAP
          if (mapMix < 1.0) {
            vec3 prior = mapTexelToLinear(texture2D(previousMap, vUv)).rgb;
            diffuseColor.rgb = mix(prior, diffuseColor.rgb, mapMix);
          }
          #endif
          vec3 n = normalize(sphereNormal);
          float sun = dot(n, sunDirection);
          float day = smoothstep(-0.18, 0.20, sun);
          float lit = day * (0.65 + 0.35 * max(sun, 0.0));
          float twilight = 1.0 - smoothstep(0.0, 0.16, abs(sun + 0.055));
          float edge = 1.0 - clamp(n.z, 0.0, 1.0);
          float rim = 0.29 + 0.71 * day;
          vec3 color = diffuseColor.rgb;
          float sea = smoothstep(0.018, 0.14, color.b - color.r) * (1.0 - smoothstep(0.24, 0.65, color.r));
          vec3 ocean = vec3(0.015, 0.065, 0.105) + vec3(0.01, 0.085, 0.15) * lit;
          color = mix(color, color * vec3(0.76, 0.76, 0.68) + ocean, sea);
          #ifdef USE_MAP
          if (cloudOpacity > 0.0) {
            vec2 p = vUv - vec2(cloudOffset.x, 0.0);
            if (polar) {
              // At the poles rotate the pre-projected mask, avoiding a
              // singular longitude and blurred mipmaps at the center.
              float c = cloudOffset.y, s = cloudOffset.z;
              p = mat2(c, -s, s, c) * (vUv - 0.5) + 0.5;
            }
            float clouds = texture2D(cloudMap, p).r * cloudOpacity;
            color = mix(color, vec3(1.0), clouds);
            sea *= 1.0 - clouds;
          }
          #endif
          vec3 night = mix(vec3(0.63, 0.69, 0.80), vec3(0.14, 0.23, 0.38), artwork);
          color *= mix(night, vec3(1.18, 1.18, 1.15), lit);
          vec3 reflection = reflect(-sunDirection, n);
          float glint = pow(max(reflection.z, 0.0), 32.0);
          color += sea * vec3(0.46, 0.72, 0.9) * glint * (0.22 + artwork * 0.22) * day;
          color += vec3(0.21, 0.086, 0.035) * twilight * (0.37 + edge);
          color += vec3(0.06, 0.36, 0.68) * pow(edge, 2.6) * rim;
          color += vec3(0.63, 0.88, 1.0) * pow(edge, 12.0) * rim;
          diffuseColor.rgb = mix(color, diffuseColor.rgb * (1.0 - 0.22 * edge), referenceMap);
        `);
    };
    return material;
  }

  // Equirectangular mipmaps blur both axes when longitude converges at
  // a pole. Sample each cap on its own polar plane instead. The cap rims
  // coincide with existing sphere rings, keeping positions and picks intact.
  function polarCap(THREE, north, edge, hero, sky) {
    const size = 256;
    const radius = Math.sin(edge);
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    const ctx = surface.getContext('2d');
    const pixels = ctx.createImageData(size, size);
    const texture = new THREE.CanvasTexture(surface);
    const geometry = new THREE.SphereGeometry(1, 192, 16, 0, tau,
      north ? 0 : Math.PI - edge, edge);
    const { uv, position } = geometry.attributes;
    for (let i = 0; i < position.count; ++i) {
      uv.setXY(i, .5 + position.getX(i) / (2 * radius), .5 - position.getZ(i) / (2 * radius));
    }
    const material = surfaceMaterial(THREE, hero, sky, true);
    const mesh = new THREE.Mesh(geometry, material);
    function refresh(map, cloudMask = false) {
      const { width, height } = map.canvas;
      const rows = Math.ceil(height * edge / Math.PI) + 12;
      const source = map.getImageData(0, north ? 0 : height - rows, width, rows).data;
      const step = 2 * radius / size;
      const out = pixels.data;
      for (let y = 0; y < size; y++) {
        const z = (y + .5 - size / 2) * step;
        for (let x = 0; x < size; x++) {
          const u = (x + .5 - size / 2) * step;
          const r = Math.sqrt(u * u + z * z);
          if (r > radius + 8 * step) continue; // pad the rim for mip filtering
          const d = Math.max(0, Math.asin(r) * height / Math.PI - .5);
          const sy = north ? d : rows - 1 - d;
          const row = Math.floor(sy) * width;
          const fy = sy - Math.floor(sy);
          const sx = (.5 + Math.atan2(-z, u) / tau) * width - .5;
          // Average over the longitude footprint only. Preserve the actual
          // latitude and wrap both neighboring samples at the date line.
          const span = width * step / (tau * r);
          const count = Math.min(32, Math.ceil(span));
          let red = 0, green = 0, blue = 0;
          for (let i = 0; i < count; i++) {
            const point = sx + ((i + .5) / count - .5) * span;
            const left = Math.floor(point);
            const fx = point - left;
            const a = (row + (left + width) % width) * 4;
            const b = (row + (left + width + 1) % width) * 4;
            const c = a + 4 * width, e = b + 4 * width;
            const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
            red += w0 * source[a] + w1 * source[b] + w2 * source[c] + w3 * source[e];
            green += w0 * source[a + 1] + w1 * source[b + 1] + w2 * source[c + 1] + w3 * source[e + 1];
            blue += w0 * source[a + 2] + w1 * source[b + 2] + w2 * source[c + 2] + w3 * source[e + 2];
          }
          const offset = (y * size + x) * 4;
          out[offset] = red / count;
          out[offset + 1] = green / count;
          out[offset + 2] = blue / count;
          out[offset + 3] = 255;
        }
      }
      if (cloudMask) {
        const mask = document.createElement('canvas');
        mask.width = mask.height = size;
        mask.getContext('2d').putImageData(pixels, 0, 0);
        material.userData.clouds.value = new THREE.CanvasTexture(mask);
        return;
      }
      ctx.putImageData(pixels, 0, 0);
      texture.needsUpdate = true;
      if (!material.map) {
        material.map = texture;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
      }
    }
    return { mesh, refresh, dispose() {
      material.userData.clouds.value?.dispose();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    } };
  }

  function createEarth(THREE, hero = false) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 5);
    camera.position.z = 3;
    const edge = Math.PI / 8;
    const geometry = new THREE.SphereGeometry(1, 192, 96, 0, tau, edge, Math.PI - 2 * edge);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, .125 + .75 * uv.getY(i));
    const sky = {
      sunDirection: { value: new THREE.Vector3(1, 0, 0) },
      cloudOffset: { value: new THREE.Vector3(0, 1, 0) },
      cloudOpacity: { value: 0 },
      referenceMap: { value: 0 },
      mapMix: { value: 1 }
    };
    const caps = [polarCap(THREE, true, edge, hero, sky), polarCap(THREE, false, edge, hero, sky)];
    const material = surfaceMaterial(THREE, hero, sky);
    const globe = new THREE.Mesh(geometry, material);
    for (const cap of caps) globe.add(cap.mesh);
    scene.add(globe);
    const image = new Image();
    const clouds = !root.navigator.connection?.saveData ? new Image() : null;
    const sun = new THREE.Vector3();
    let minute, viewWidth, viewHeight, viewRatio, lastFrame, frames = 0, sampled = 0;
    let quality = 1;
    // Only the satellite layer adapts. Labels, tap targets and country picks
    // use the unchanged CSS geometry and the full-resolution overlay.
    const constrained = root.navigator.deviceMemory <= 2 || root.navigator.hardwareConcurrency <= 2;
    const budget = constrained ? 600000 : hero ? 1200000 : 2200000;
    function size(w, h, ratio) {
      viewWidth = w;
      viewHeight = h;
      viewRatio = ratio;
      const scale = Math.min(ratio, Math.sqrt(budget / (w * h))) * quality;
      const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
      if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
        renderer.setSize(width, height, false);
      }
    }
    function render(utc, elapsed, tick) {
      if (tick && lastFrame && tick > lastFrame && tick - lastFrame < 250) {
        sampled += tick - lastFrame;
        if (++frames >= 32) {
          if (sampled / frames > 46 && quality > .65 && viewWidth) {
            quality = Math.max(.65, quality * .8);
            size(viewWidth, viewHeight, viewRatio);
          }
          frames = sampled = 0;
        }
      }
      lastFrame = tick;
      if (Math.floor(utc / 60000) !== minute) {
        minute = Math.floor(utc / 60000);
        const { lat, lon } = subsolar(utc);
        const r = Math.cos(lat * rad);
        sun.set(r * Math.cos(lon * rad), Math.sin(lat * rad), -r * Math.sin(lon * rad));
      }
      sky.sunDirection.value.copy(sun).applyQuaternion(globe.quaternion);
      const drift = (elapsed * .00000045) % 1;
      sky.cloudOffset.value.set(drift, Math.cos(drift * tau), Math.sin(drift * tau));
      renderer.render(scene, camera);
    }
    // Draw the same country geometry used by the 2D view directly into
    // equirectangular texture space, so boundaries follow Earth's curvature.
    const surface = document.createElement('canvas');
    surface.width = 2048;
    surface.height = 1024;
    const map = surface.getContext('2d', { willReadFrequently: true });
    const texture = new THREE.CanvasTexture(surface);
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const boundaries = new Map();
    const outlines = new Map();
    function updateBorders(countries, selectedCountry, force = false, plates = null) {
      // A preloaded image can report its dimensions while it is still loading.
      // Keep the fallback until the complete satellite surface can be drawn;
      // otherwise the next load event can mistake an empty texture for a ready one.
      if (!earth.basemap && (!image.complete || !image.naturalWidth)) return;
      if (countries !== earth.countries) {
        earth.countries = countries;
        boundaries.clear();
        outlines.clear();
        for (const feature of countries?.features || []) {
          const geo = feature.geometry;
          if (!geo || !['Polygon', 'MultiPolygon'].includes(geo.type)) continue;
          const polygons = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
          const path = new Path2D();
          const outline = new Path2D();
          for (const polygon of polygons) {
            for (const ring of polygon) {
              ring.forEach(([lon, lat], index) => {
                const x = (.5 + lon / 360) * surface.width;
                const y = (.5 - lat / 180) * surface.height;
                if (!index) path.moveTo(x, y);
                else path.lineTo(x, y);
                // The artificial closing edges of dateline-clipped shapes
                // belong to the fill and hit test, never the visible border.
                const previous = ring[index - 1];
                if (!previous || (Math.abs(lon) === 180 && Math.abs(previous[0]) === 180)) outline.moveTo(x, y);
                else outline.lineTo(x, y);
              });
              path.closePath();
            }
          }
          boundaries.set(feature.properties.name, path);
          outlines.set(feature.properties.name, outline);
        }
      } else if (!force && material.map && selectedCountry === earth.selection && plates === earth.plates) return;
      earth.selection = selectedCountry;
      earth.plates = plates;
      if (earth.basemap === 'borders') {
        map.fillStyle = '#0b2133';
        map.fillRect(0,0,surface.width,surface.height);
        map.fillStyle = '#235061';
        for (const path of boundaries.values()) map.fill(path,'evenodd');
      } else map.drawImage(earth.basemap || image, 0, 0, surface.width, surface.height);
      map.lineJoin = 'round';
      map.lineWidth = .8;
      map.strokeStyle = 'rgba(190,231,255,.55)';
      for (const path of outlines.values()) map.stroke(path);
      if (plates?.features?.length) {
        map.save();
        map.strokeStyle = 'rgba(255,154,60,.82)';
        map.lineWidth = 1.6;
        map.beginPath();
        for (const feature of plates.features) {
          const coords = feature?.geometry?.coordinates || [];
          coords.forEach(([lon, lat], idx) => {
            const x = (.5 + lon / 360) * surface.width;
            const y = (.5 - lat / 180) * surface.height;
            const prev = coords[idx - 1];
            if (!prev || Math.abs(lon - prev[0]) > 180) map.moveTo(x, y);
            else map.lineTo(x, y);
          });
        }
        map.stroke();
        map.restore();
      }
      const selected = boundaries.get(selectedCountry);
      if (selected) {
        map.fillStyle = 'rgba(61,211,200,.20)';
        map.fill(selected, 'evenodd');
        map.strokeStyle = '#7effe7';
        map.lineWidth = 2;
        map.stroke(outlines.get(selectedCountry));
      }
      for (const cap of caps) cap.refresh(map);
      texture.needsUpdate = true;
      if (!material.map) {
        material.map = texture;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
      }
      earth.redraw?.();
    }
    // Snapshot only the three registered surface textures (body and polar caps).
    // A new choice mid-fade starts at the current mix, even on a spinning globe.
    const surfaces = [material,...caps.map(cap=>cap.mesh.material)];
    let fromStyle = 0, toStyle = 0, blendFrame = 0;
    function updateClouds() {
      sky.cloudOpacity.value = material.userData.clouds.value ?
        (hero ? .78 : .22) * (1 - sky.referenceMap.value) : 0;
    }
    function keepSurface(layer) {
      const previous = layer.userData.previous;
      const source = layer.map.image;
      if (!previous.value) {
        const copy = document.createElement('canvas');
        copy.width = source.width;
        copy.height = source.height;
        previous.value = new THREE.CanvasTexture(copy);
        previous.value.wrapS = layer.map.wrapS;
        previous.value.anisotropy = layer.map.anisotropy;
      }
      const ctx = previous.value.image.getContext('2d');
      ctx.globalAlpha = sky.mapMix.value;
      ctx.drawImage(source,0,0);
      previous.value.needsUpdate = true;
    }
    function blend(progress) {
      sky.mapMix.value = progress;
      sky.referenceMap.value = fromStyle + progress * (toStyle - fromStyle);
      updateClouds();
      if (progress===1) {
        for (const layer of surfaces) {
          layer.userData.previous.value?.dispose();
          layer.userData.previous.value = null;
        }
      }
    }
    image.onload = () => earth.ready?.();
    image.onerror = () => earth.fail?.();
    const earth = {
      renderer, globe, scene, camera, updateBorders, size, render, elapsed: 0,
      satelliteImage: image,
      finishBlend() {
        if (!blendFrame) return;
        cancelAnimationFrame(blendFrame);
        blendFrame = 0;
        blend(1);
      },
      // Blend only the registered textures. Each viewer owns its own camera,
      // refresh loop and alert overlay, even when the globe is paused.
      setBasemap(type,bitmap,duration,{countries,selectedCountry,plates},redraw) {
        if (!duration && bitmap && earth.basemap?.src === bitmap.src) return;
        if (!earth.basemap && type === 'satellite' && material.map) return;
        cancelAnimationFrame(blendFrame);
        blendFrame = 0;
        const animate = duration > 0 && material.map && root.NDMapTypes.motionAllowed();
        if (animate) surfaces.forEach(keepSurface);
        earth.basemap = bitmap || 'borders';
        fromStyle = sky.referenceMap.value;
        toStyle = type === 'satellite' ? 0 : 1;
        blend(animate ? 0 : 1);
        updateBorders(countries,selectedCountry,true,plates || null);
        if (!animate) return;
        let previous, elapsed = 0;
        function advance(time) {
          // A slow first texture upload must not consume the entire fade.
          const delta = time - (previous ?? time);
          previous = time;
          elapsed += Math.min(delta, 80);
          const t = !root.NDMapTypes.motionAllowed() || delta>1000 ? 1 : Math.min(1,elapsed/duration);
          blend(t*t*(3-2*t));
          redraw();
          blendFrame = t<1 ? requestAnimationFrame(advance) : 0;
        }
        blendFrame = requestAnimationFrame(advance);
      },
      get referenceMap() { return Boolean(toStyle); },
      get cloudLayer() { return !toStyle && Boolean(material.userData.clouds.value); },
      sky: document.createElement('canvas'),
      countryAt(x, y) {
        const z2 = 1 - x * x - y * y;
        if (z2 <= 0) return;
        const p = new THREE.Vector3(x, y, Math.sqrt(z2)).applyQuaternion(globe.quaternion.clone().invert());
        const u = (.5 + Math.atan2(-p.z, p.x) / tau) * surface.width;
        const v = (.5 - Math.asin(clamp(p.y, -1, 1)) / Math.PI) * surface.height;
        for (const [name, path] of boundaries) {
          if (map.isPointInPath(path, u, v, 'evenodd')) return name;
        }
      },
      dispose() {
        earth.finishBlend();
        image.onload = image.onerror = null;
        if (clouds) clouds.onload = null;
        material.userData.clouds.value?.dispose();
        for (const cap of caps) cap.dispose();
        geometry.dispose();
        material.dispose();
        texture.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      }
    };
    image.src = 'assets/world-satellite.webp';
    if (clouds) {
      // NASA Blue Marble composite. Separate textures avoid repainting
      // borders or clearing the selected country when this image arrives.
      clouds.onload = () => {
        const mask = document.createElement('canvas');
        mask.width = surface.width;
        mask.height = surface.height;
        const source = mask.getContext('2d', { willReadFrequently: true });
        if (!source) return;
        source.drawImage(clouds, 0, 0, mask.width, mask.height);
        for (const cap of caps) cap.refresh(source, true);
        const texture = new THREE.Texture(clouds);
        texture.wrapS = THREE.RepeatWrapping;
        texture.needsUpdate = true;
        material.userData.clouds.value = texture;
        updateClouds();
        if (material.map) earth.redraw?.();
      };
      clouds.fetchPriority = 'low';
      clouds.src = 'assets/earth-clouds.webp';
    }
    return earth;
  }

  function mount(host, options) {
    if (!root.THREE) return null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    let earth;
    try {
      earth = idleEarth || createEarth(root.THREE);
      idleEarth = null;
    } catch {
      return null;
    }
    const { renderer, globe, camera } = earth;
    const tooltip = document.createElement('div');
    tooltip.className = 'hazard-globe-label';
    tooltip.hidden = true;
    canvas.className = 'hazard-points';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', instructions[options.lang] || instructions.en);
    canvas.setAttribute('data-map-surface', '');
    renderer.domElement.setAttribute('aria-hidden', 'true');
    const spin = document.createElement('button');
    spin.type = 'button';
    spin.className = 'hazard-spin';
    spin.setAttribute('data-map-engage', '');
    const sky = earth.sky;
    sky.setAttribute('aria-hidden', 'true');
    const note = host.closest('.global-page')?.querySelector('[data-earth-note]');
    let solarDay = options.day;
    const lightingTime = () => solarDay ? Date.parse(solarDay + 'T12:00:00Z') : Date.now();
    let captionKey;
    host.replaceChildren(sky, renderer.domElement, canvas, spin, tooltip);

    const pointers = new Map();
    const projected = new Map();
    const symbols = root.NDHazardMarkers;
    let groups = [];
    const vector = new root.THREE.Vector3();
    let width, height, baseRadius, radius, frame, moved, gesture, destroyed, failed;
    let lat = options.lat ?? 15;
    let lon = options.lon ?? 115;
    let zoom = clamp(options.zoom || 1, 1, 12);
    let markers;
    let visible = !root.IntersectionObserver;
    let spinning, spinFrame, lastTick;
    let flight, flightFrame;
    const reduced = () => motion.matches || document.documentElement.classList.contains('reduce-motion') ||
      document.documentElement.classList.contains('crisis-mode');
    function rotate(time) {
      spinFrame = 0;
      if (!spinning || destroyed || failed) return;
      if (!lastTick) lastTick = time;
      const elapsed = time - lastTick;
      const minStep = 1000 / (width > 760 ? 60 : 30) - 1;
      if (elapsed >= minStep && !frame) {
        const step = Math.min(elapsed, 120);
        lon = longitude(lon - step * .004);
        earth.elapsed += step;
        lastTick = time;
        draw(true, time);
      }
      spinFrame = requestAnimationFrame(rotate);
    }
    function updateSpin() {
      const enabled = rotateChoice ?? !reduced();
      const label = (rotateLabels[options.lang] || rotateLabels.en)[enabled ? 0 : 1];
      if (spin.title !== label) {
        spin.title = label;
        spin.setAttribute('aria-label', label);
        spin.setAttribute('data-rotating', String(enabled));
      }
      spinning = enabled && visible && !document.hidden && !pointers.size && !destroyed && !failed;
      if (spinning && !spinFrame) {
        lastTick = 0;
        spinFrame = requestAnimationFrame(rotate);
      } else if (!spinning && spinFrame) {
        cancelAnimationFrame(spinFrame);
        spinFrame = 0;
      }
    }
    function pause() {
      rotateChoice = false;
      updateSpin();
    }
    function motionChange() {
      if (reduced()) {
        pause();
        if (flight) move(flight.lat, flight.lon, flight.zoom);
      }
    }
    spin.addEventListener('click', () => {
      cancelFlight();
      rotateChoice = spin.dataset.rotating !== 'true';
      updateSpin();
    });
    const visibility = root.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateSpin();
    });
    visibility?.observe(host);
    function refreshLight() {
      if (!destroyed && visible && !document.hidden && !solarDay && !spinning && !flight) schedule();
    }
    function visibilityChanged() { updateSpin(); refreshLight(); }
    const lightTimer = setInterval(refreshLight, 60000);
    const preferences = new MutationObserver(motionChange);
    preferences.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', visibilityChanged);
    motion.addEventListener('change', motionChange);
    updateSpin();
    const cities = (options.cities || []).map(toPoint);
    let samples = (options.samples || []).map(toPoint), sampleHits = [];
    let reveal = symbols.entrance();
    let revealFrame;
    function newLayer() {
      reveal = symbols.entrance();
      groups = [];
      sampleHits = [];
      projected.clear();
      tooltip.hidden = true;
      canvas.removeAttribute('data-hover');
      ctx.clearRect(0, 0, width || 0, height || 0);
    }
    function setSamples(rows) {
      samples = rows.map(toPoint);
      newLayer();
      schedule();
    }
    function toPoint(marker) {
      // SphereGeometry places longitude zero on +X, east at −Z and north at +Y.
      const north = marker.lat * rad;
      const east = marker.lon * rad;
      return { ...marker, position: new root.THREE.Vector3(
        Math.cos(north) * Math.cos(east), Math.sin(north), -Math.cos(north) * Math.sin(east)
      ) };
    }
    function setMarkers(rows, day = solarDay) {
      solarDay = day;
      markers = symbols.prepare(rows).map(toPoint);
      newLayer();
      if (markers.some(row => row.selected)) pause();
      schedule();
    }
    function project(row) {
      vector.copy(row.position).applyQuaternion(globe.quaternion);
      if (vector.z < 0) return false;
      row.x = width / 2 + vector.x * radius;
      row.y = height / 2 - vector.y * radius;
      return row.x >= 0 && row.x <= width && row.y >= 0 && row.y <= height;
    }
    function draw(automatic, tick) {
      frame = 0;
      if (destroyed || failed || !width || !height) return;
      radius = baseRadius * zoom;
      camera.left = -width / (2 * radius);
      camera.right = -camera.left;
      camera.top = height / (2 * radius);
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      globe.rotation.set(lat * rad, -(lon + 90) * rad, 0);
      // A daily playback bin has no single report time. Use its UTC noon
      // and display that exact lighting time separately from alert times.
      const utc = lightingTime();
      earth.render(utc, earth.elapsed, tick);
      const key = Math.floor(utc / 60000) * 3 + Number(earth.cloudLayer) + 2 * Number(earth.referenceMap);
      if (note && key !== captionKey) {
        captionKey = key;
        note.textContent = earth.referenceMap ? '' : caption(options.lang, utc, earth.cloudLayer);
      }
      drawPoints();
      options.onView?.({ lat, lon, zoom }, automatic === true, !!flight);
    }
    function drawPoints() {
      if (destroyed || failed || !width || !height || !radius) return;
      const progress = reveal();
      ctx.clearRect(0, 0, width, height);
      const x = width / 2, y = height / 2;
      const atmosphere = ctx.createRadialGradient(x, y, radius * .99, x, y, radius * 1.13);
      atmosphere.addColorStop(0, '#5698ff00');
      atmosphere.addColorStop(.07, '#c5edff9c');
      atmosphere.addColorStop(.12, '#5bacff54');
      atmosphere.addColorStop(.4, '#368bff22');
      atmosphere.addColorStop(1, '#237cff00');
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, width, height);
      if (cities.length) {
        ctx.font = '12px system-ui';
        ctx.fillStyle = '#d6faff';
        ctx.strokeStyle = '#07151a';
        ctx.lineWidth = 3;
        cities.forEach((city, index) => {
          if (!project(city)) return;
          ctx.fillRect(city.x - 1, city.y - 1, 2, 2);
          if (index < 45 && zoom >= 3) {
            ctx.strokeText(city.name, city.x + 4, city.y);
            ctx.fillText(city.name, city.x + 4, city.y);
          }
        });
      }
      // Draw and pick the exact same diamonds, including grouped stations.
      sampleHits = samples.length ? options.drawSamples(ctx, samples.filter(project), progress) : [];
      projected.clear();
      for (const marker of markers) {
        if (!project(marker)) continue;
        projected.set(marker.key, marker);
      }
      const compact = width < 500;
      groups = symbols.group(projected.values(), compact ? 34 : 32);
      symbols.draw(ctx, groups, compact, progress);
      // When rotation is paused, animate the 2D marker overlay only.
      if (progress < 1 && !revealFrame && !spinning && !flight && (samples.length || markers.length)) {
        revealFrame = requestAnimationFrame(() => {
          revealFrame = 0;
          if (!frame && !spinning && !flight) drawPoints();
        });
      }
    }
    function schedule() {
      if (!tooltip.hidden) { tooltip.hidden = true; updateSpin(); }
      canvas.removeAttribute('data-hover');
      if (!frame && !destroyed && !failed) frame = requestAnimationFrame(() => draw(false));
    }
    function resize() {
      width = host.clientWidth;
      height = host.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(root.devicePixelRatio || 1, 2, Math.sqrt(4000000 / (width * height)));
      // Leave room for the fullscreen status strip and collapsed report list.
      const inset = Math.min(height * .26, host.parentElement.querySelector('.hazard-monitor')?.offsetHeight || 0);
      baseRadius = Math.min(width, height - inset * 2) * .455;
      const backdropKey = [width, height, ratio, inset].join('/');
      if (earth.backdropKey !== backdropKey) {
        drawSpace(sky, width, height, ratio);
        earth.backdropKey = backdropKey;
      }
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      earth.size(width, height, ratio);
      schedule();
    }
    function cancelFlight() {
      if (flightFrame) cancelAnimationFrame(flightFrame);
      flightFrame = flight = null;
    }
    function move(latitude, east, scale) {
      cancelFlight();
      pause();
      lat = clamp(latitude, -90, 90);
      lon = longitude(east);
      zoom = clamp(scale, 1, 12);
      schedule();
    }
    // The shortest longitude arc avoids a full spin across the date line.
    // User input always wins and the last frame snaps to the exact point.
    function focus(latitude, east, scale = zoom) {
      if (![latitude, east, scale].every(Number.isFinite)) return;
      const target = { lat: clamp(latitude, -90, 90), lon: longitude(east), zoom: clamp(scale, 1, 12) };
      const origin = { lat, lon, zoom };
      const delta = longitude(target.lon - lon);
      const degrees = Math.hypot(target.lat - lat, delta);
      if (reduced() || document.hidden || (degrees < .2 && scale === zoom)) {
        return move(target.lat, target.lon, target.zoom);
      }
      cancelFlight();
      pause();
      flight = target;
      const duration = Math.min(900, 330 + degrees * 3.5);
      let start;
      function fly(time) {
        if (destroyed || failed || !flight) return;
        start ??= time;
        const t = Math.min(1, (time - start) / duration);
        if (t >= 1 || reduced() || document.hidden) return move(target.lat, target.lon, target.zoom);
        const ease = t * t * (3 - 2 * t);
        lat = origin.lat + (target.lat - origin.lat) * ease;
        lon = longitude(origin.lon + delta * ease);
        zoom = origin.zoom + (target.zoom - origin.zoom) * ease;
        schedule();
        flightFrame = requestAnimationFrame(fly);
      }
      flightFrame = requestAnimationFrame(fly);
    }
    function reset() { focus(15, 115, 1); }
    function zoomBy(factor) { move(lat, lon, zoom * factor); }
    function geometry() {
      const [first, second] = pointers.values();
      if (!second) return { x: first.clientX, y: first.clientY, distance: 1 };
      return {
        x: (first.clientX + second.clientX) / 2,
        y: (first.clientY + second.clientY) / 2,
        distance: Math.max(1, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY))
      };
    }
    function begin() {
      gesture = { ...geometry(), lat, lon, zoom, radius };
    }
    function down(event) {
      if (event.button !== 0 || pointers.size >= 2 || !radius) return;
      cancelFlight();
      pause();
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, event);
      moved = pointers.size > 1;
      begin();
    }
    function hover(event) {
      const group = symbols.hit(groups, event, canvas) || symbols.hit(sampleHits, event, canvas);
      canvas.toggleAttribute('data-hover', !!group);
      symbols.hover(tooltip, group, options.lang, width, height);
    }
    function drag(event) {
      if (!pointers.has(event.pointerId)) {
        if (event.pointerType === 'mouse' && !pointers.size) hover(event);
        return;
      }
      pointers.set(event.pointerId, event);
      const current = geometry();
      const dx = current.x - gesture.x, dy = current.y - gesture.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      const sensitivity = 1 / (rad * gesture.radius);
      move(gesture.lat + dy * sensitivity, gesture.lon - dx * sensitivity, gesture.zoom * current.distance / gesture.distance);
    }
    function end(event) {
      if (!pointers.delete(event.pointerId)) return;
      if (pointers.size) begin();
      else if (!moved && event.type === 'pointerup') {
        const group = symbols.hit(groups, event, canvas);
        const sample = !group && symbols.hit(sampleHits, event, canvas);
        if (sample) options.onSample?.(sample.rows[0], sample.rows);
        else if (group?.rows.length > 1) {
          symbols.picker(group.rows, options.lang, row => options.onSelect?.(row.key));
        } else if (group) options.onSelect?.(group.rows[0].key);
        else if (options.onCountry) {
          const box = canvas.getBoundingClientRect();
          const country = earth.countryAt((event.clientX - box.left - width / 2) / radius,
            (height / 2 - event.clientY + box.top) / radius);
          if (country) options.onCountry(country);
        }
      }
    }
    function wheel(event) {
      if (!host.closest('[data-map-active], .gfull')) return;
      event.preventDefault();
      zoomBy(Math.exp(-clamp(event.deltaY, -200, 200) * .003));
    }
    function keydown(event) {
      const step = 12 / zoom;
      switch (event.key) {
        case 'ArrowLeft': move(lat, lon - step, zoom); break;
        case 'ArrowRight': move(lat, lon + step, zoom); break;
        case 'ArrowUp': move(lat + step, lon, zoom); break;
        case 'ArrowDown': move(lat - step, lon, zoom); break;
        case '+': case '=': zoomBy(1.4); break;
        case '-': zoomBy(1 / 1.4); break;
        case 'Home': reset(); break;
        case 'Enter':
          pause();
          if (sampleHits.length && !markers.length) {
            symbols.picker(sampleHits.flatMap(group => group.rows), options.lang, row => options.onSample?.(row));
          } else symbols.picker([...projected.values()], options.lang, row => options.onSelect?.(row.key, true));
          break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
    }
    function fail() {
      if (destroyed || failed) return;
      failed = true;
      options.onFailure?.();
    }
    earth.redraw = schedule;
    earth.fail = fail;
    earth.ready = () => earth.updateBorders(options.countries, options.selectedCountry, false, options.plates || null);
    earth.ready();
    renderer.domElement.addEventListener('webglcontextlost', fail);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('pointerleave', () => { tooltip.hidden = true; updateSpin(); });
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('keydown', keydown);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    setMarkers(options.markers || []);
    resize();
    return {
      visible: key => projected.has(key),
      point: key => projected.get(key) || null,
      focus,
      zoomBy, reset, setMarkers, setSamples, pause,
      setBasemap(type,bitmap,duration) {
        if (destroyed || failed) return;
        earth.setBasemap(type,bitmap,duration,options,() => {
          if (!spinning && !frame) earth.render(lightingTime(),earth.elapsed);
        });
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        earth.finishBlend();
        cancelFlight();
        clearInterval(lightTimer);
        preferences.disconnect();
        cancelAnimationFrame(frame);
        cancelAnimationFrame(revealFrame);
        observer.disconnect();
        visibility?.disconnect();
        document.removeEventListener('visibilitychange', visibilityChanged);
        motion.removeEventListener('change', motionChange);
        cancelAnimationFrame(spinFrame);
        sky.remove();
        spin.remove();
        earth.redraw = earth.fail = earth.ready = null;
        renderer.domElement.removeEventListener('webglcontextlost', fail);
        renderer.domElement.remove();
        canvas.remove();
        tooltip.remove();
        if (failed || idleEarth) return earth.dispose();
        idleEarth = earth;
        queueMicrotask(() => {
          if (idleEarth === earth) {
            idleEarth = null;
            earth.dispose();
          }
        });
      }
    };
  }
  root.NDHazardGlobe = { mount, createEarth, drawSpace, rotateLabels, caption, subsolar };
})(window);
