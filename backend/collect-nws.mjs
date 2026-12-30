import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkNws, providerTime } from './snapshot-integrity.mjs';

const endpoint = 'https://api.weather.gov/alerts/active';
const fields = ['id', 'status', 'messageType', 'event', 'severity', 'urgency', 'certainty', 'response', 'category',
  'areaDesc', 'effective', 'sent', 'expires', 'senderName', 'headline', 'description', 'instruction', 'references', 'geocode'];

function simplifyRing(ring, maxPoints = 48) {
  if (!Array.isArray(ring) || ring.length < 4) return null;
  const step = ring.length > maxPoints ? (ring.length - 1) / (maxPoints - 1) : 1;
  const out = [];
  if (step === 1) {
    for (const pt of ring) {
      if (!Array.isArray(pt) || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
      out.push([Math.round(pt[0] * 1000) / 1000, Math.round(pt[1] * 1000) / 1000]);
    }
  } else {
    for (let i = 0; i < maxPoints - 1; i++) {
      const pt = ring[Math.round(i * step)];
      if (!Array.isArray(pt) || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
      out.push([Math.round(pt[0] * 1000) / 1000, Math.round(pt[1] * 1000) / 1000]);
    }
    const last = ring[ring.length - 1];
    out.push([Math.round(last[0] * 1000) / 1000, Math.round(last[1] * 1000) / 1000]);
  }
  return out.length >= 4 ? out : null;
}

export function simplifyGeometry(geom) {
  if (!geom || typeof geom !== 'object' || !Array.isArray(geom.coordinates)) return null;
  if (geom.type === 'Polygon') {
    const outer = simplifyRing(geom.coordinates[0]);
    return outer ? { type: 'Polygon', coordinates: [outer] } : null;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates.slice(0, 4).map(poly => {
      const outer = Array.isArray(poly) ? simplifyRing(poly[0], 32) : null;
      return outer ? [outer] : null;
    }).filter(Boolean);
    return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
  }
  return null;
}

function validPolygon(polygon) {
  return Array.isArray(polygon) && polygon.length > 0 && polygon.every(ring =>
    Array.isArray(ring) && ring.length >= 4 && ring.every(point => Array.isArray(point) &&
      Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 &&
      Number.isFinite(point[1]) && Math.abs(point[1]) <= 90) &&
      ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]);
}

export async function collectNws(fetcher = fetch, now = Date.now) {
  const features = [];
  const seen = new Set();
  let next = endpoint;
  let updated = null;
  let matched = null;
  while (next) {
    const url = new URL(next, endpoint);
    if (url.origin !== 'https://api.weather.gov' || url.pathname !== '/alerts/active' || url.username || url.password || url.hash ||
        seen.has(url.href) || seen.size >= 20) {
      throw Error('Unexpected NWS pagination link');
    }
    seen.add(url.href);
    const res = await fetcher(url.href, {
      headers: { Accept: 'application/geo+json', 'User-Agent': 'GeoWarning (https://geowarning.cn)' },
      signal: AbortSignal.timeout(15000), redirect: 'error'
    });
    if (!res.ok || res.status !== 200) {
      const problem = await res.json().catch(() => null);
      const detail = typeof problem?.detail === 'string' ? ' · ' + problem.detail.slice(0, 350) : '';
      throw Error('NWS active alerts HTTP ' + res.status + detail);
    }
    if (Number(res.headers?.get?.('age')) >= 1800) throw Error('Overdue NWS cached response');
    const page = await res.json();
    if (page?.type !== 'FeatureCollection' || !Array.isArray(page.features)) {
      throw Error('Unexpected NWS active alerts response');
    }
    // Check pagination metadata before flattening it out of the public file.
    if (page.pagination != null && (typeof page.pagination !== 'object' || Array.isArray(page.pagination) ||
        (page.pagination.next != null && (typeof page.pagination.next !== 'string' || !page.pagination.next.trim())))) {
      throw Error('Unexpected NWS pagination metadata');
    }
    if ([page.count, page.numberReturned].some(n => n != null && n !== page.features.length) ||
        (matched != null && page.numberMatched != null && matched !== page.numberMatched)) {
      throw Error('Incomplete NWS page');
    }
    matched ??= page.numberMatched;
    if (seen.size === 1) updated = page.updated || null;
    else if (providerTime(updated) !== providerTime(page.updated)) {
      throw Error('NWS feed changed during pagination');
    }
    for (const feature of page.features) {
      const source = feature?.properties;
      if (!source || typeof source !== 'object') throw Error('Invalid NWS alert properties');
      const properties = Object.fromEntries(fields.filter(key => Object.hasOwn(source, key)).map(key => [key, source[key]]));
      const codes = source.parameters?.VTEC;
      if (Array.isArray(codes)) {
        const identifiers = codes.flatMap(code => typeof code === 'string' ? code.split(/\r?\n/) : [])
          .map(code => code.trim()).filter(code => /^\/O\.[A-Z]{3}\.[A-Z]{4}\.[A-Z]{2}\.[A-Z]\.\d{4}\.\d{6}T\d{4}Z-\d{6}T\d{4}Z\/$/.test(code));
        if (identifiers.length) properties.parameters = { VTEC: identifiers };
      }
      const geometry = feature.geometry;
      if (geometry != null) {
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
          geometry.type === 'MultiPolygon' ? geometry.coordinates : null;
        if (!Array.isArray(polygons) || !polygons.length || !polygons.every(validPolygon)) {
          throw Error('Invalid NWS boundary');
        }
      }
      features.push(geometry ? { type: 'Feature', properties, geometry } : { type: 'Feature', properties });
    }
    next = page.pagination?.next;
  }
  if (matched != null && matched !== features.length) throw Error('Incomplete NWS collection');
  const checked = now();
  const snapshot = { type: 'FeatureCollection', checkedAt: new Date(checked).toISOString(), updated, features };
  checkNws(snapshot, checked);
  return snapshot;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dest = process.argv[2] || fileURLToPath(new URL('../public-data/nws-active-alerts.json', import.meta.url));
  try {
    const snapshot = await collectNws();
    const previous = await readFile(dest, 'utf8').then(JSON.parse).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (providerTime(previous?.updated) > providerTime(snapshot.updated) ||
        providerTime(previous?.checkedAt) >= providerTime(snapshot.checkedAt)) {
      throw Error('Older NWS snapshot, retaining the last successful check');
    }
    await writeFile(dest + '.tmp', JSON.stringify(snapshot) + '\n');
    await rename(dest + '.tmp', dest);
    console.log('NWS snapshot collected at ' + snapshot.checkedAt + ' with ' + snapshot.features.length + ' messages');
  } catch (error) {
    const message = [error.message, error.cause?.code].filter(Boolean).join(' · ');
    const annotation = message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error(process.env.GITHUB_ACTIONS ? '::error title=NWS collection failed::' + annotation : message);
    process.exitCode = 1;
  }
}
