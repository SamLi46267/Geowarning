import fs from 'node:fs/promises';
import { mergeQuakeRows } from './alert-history.mjs';
import { checkQuakes, providerTime } from './snapshot-integrity.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'public-data', 'global-earthquakes.json');

function iso(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

const measurement = value => typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;

export async function fromApizero(key, fetcher = fetch, now = Date.now) {
  const res = await fetcher('https://v1.apizero.cn/api/earthquake', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ period: 'day', level: 'all', min_magnitude: 2.5, order: 'time', limit: 300 })
  });
  if (res.status !== 200) throw Error('APIZERO unavailable');
  const body = await res.json();
  if (body.code !== 0 || JSON.stringify(body.data || {}).includes(key)) throw Error('APIZERO request failed');
  const checked = now();
  const summary = body.data.summary || {};
  const generated = providerTime(summary.generated_at);
  if (!(generated <= checked + 300000) || checked - generated >= 3600000) throw Error('Unverified APIZERO timestamp');
  const list = (body.data.earthquakes || []).map((e) => {
    const ts = Number(e.timestamp) || Date.parse(String(e.time || '').replace(' ', 'T') + 'Z');
    return {
      id: typeof e.id === 'string' || Number.isSafeInteger(e.id) ? String(e.id).trim() : '',
      magnitude: measurement(e.magnitude),
      magnitude_type: e.magnitude_type || '',
      place: e.place || '',
      time: iso(ts),
      timestamp: ts,
      updated: e.updated ? iso(Date.parse(String(e.updated).replace(' ', 'T') + 'Z')) : '',
      longitude: measurement(e.longitude),
      latitude: measurement(e.latitude),
      depth_km: Number.isFinite(measurement(e.depth_km)) ? Number(e.depth_km) : null,
      alert: e.alert || null,
      tsunami: !!e.tsunami,
      felt: e.felt == null ? null : Number(e.felt),
      intensity_cdi: e.intensity_cdi == null ? null : Number(e.intensity_cdi),
      intensity_mmi: e.intensity_mmi == null ? null : Number(e.intensity_mmi),
      significance: e.significance == null ? null : Number(e.significance),
      status: e.status || '',
      event_type: e.event_type || 'earthquake',
      url: ''
    };
  });
  const total = summary.total == null ? list.length : measurement(summary.total);
  if (!list.length || !Number.isSafeInteger(total) || total < list.length ||
      (summary.count != null && measurement(summary.count) !== list.length) ||
      list.some(q => !q.id || !Number.isFinite(q.magnitude) ||
      !Number.isSafeInteger(q.timestamp) || q.timestamp > checked + 300000 ||
      q.timestamp < generated - 86700000 || !Number.isFinite(q.longitude) || Math.abs(q.longitude) > 180 ||
      !Number.isFinite(q.latitude) || Math.abs(q.latitude) > 90) ||
      new Set(list.map(q => String(q.id))).size !== list.length) throw Error('Invalid APIZERO response');
  list.sort((a, b) => b.timestamp - a.timestamp);
  return {
    source: 'APIZERO',
    sourceName: '极数本源 · 全球地震速报',
    sourceUrl: 'https://apizero.cn/',
    period: 'day',
    generatedAt: iso(generated),
    fetchedAt: iso(checked),
    summary: {
      count: list.length,
      total,
      max_magnitude: Number(summary.max_magnitude) || list.reduce((m, q) => Math.max(m, q.magnitude), 0),
      period: summary.period || 'day',
      level: summary.level || 'all'
    },
    earthquakes: list
  };
}

export async function fromUsgs(fetcher = fetch, now = Date.now) {
  const res = await fetcher('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson', {
    headers: { 'User-Agent': 'ndw-collector/1.0' }, signal: AbortSignal.timeout(20000)
  });
  if (res.status !== 200) throw new Error(`USGS HTTP ${res.status}`);
  const body = await res.json();
  if (body?.type !== 'FeatureCollection' || !Array.isArray(body.features) ||
      !body.features.length || body.metadata?.count !== body.features.length ||
      !Number.isSafeInteger(body.metadata.generated) || !iso(body.metadata.generated) ||
      body.pagination?.next || [body.count, body.numberReturned, body.numberMatched]
        .some(n => n != null && n !== body.features.length)) {
    throw Error('Incomplete USGS collection');
  }
  const checked = now();
  const seen = new Set();
  const list = body.features.map((f) => {
    const p = f.properties || {};
    const c = (f.geometry && f.geometry.coordinates) || [];
    if (typeof f.id !== 'string' || !f.id.trim() || seen.has(f.id.trim()) || !Array.isArray(c) ||
        (p.updated != null && !Number.isSafeInteger(p.updated)) ||
        (p.mag !== null && !Number.isFinite(p.mag)) || !Number.isSafeInteger(p.time) || !Number.isFinite(c[0]) ||
        !Number.isFinite(c[1]) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) {
      throw Error('Invalid USGS event');
    }
    seen.add(f.id.trim());
    const ts = p.time;
    return {
      id: f.id,
      magnitude: p.mag,
      magnitude_type: p.magType || '',
      place: p.place || '',
      time: iso(ts),
      timestamp: ts,
      updated: iso(p.updated),
      longitude: Number(c[0]),
      latitude: Number(c[1]),
      depth_km: Number.isFinite(c[2]) ? c[2] : null,
      alert: p.alert || null,
      tsunami: !!p.tsunami,
      felt: p.felt == null ? null : Number(p.felt),
      intensity_cdi: p.cdi == null ? null : Number(p.cdi),
      intensity_mmi: p.mmi == null ? null : Number(p.mmi),
      significance: p.sig == null ? null : Number(p.sig),
      status: p.status || '',
      event_type: p.type || 'earthquake',
      url: p.url || ''
    };
  }).filter(q => q.magnitude !== null);
  if (!list.length) throw Error('No usable USGS events');
  list.sort((a, b) => b.timestamp - a.timestamp);
  const snapshot = {
    source: 'USGS',
    sourceName: 'USGS Earthquake Hazards Program',
    sourceUrl: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/',
    period: 'day',
    generatedAt: iso(body.metadata.generated),
    fetchedAt: iso(checked),
    summary: {
      count: list.length,
      total: body.metadata.count,
      withoutMagnitude: body.metadata.count - list.length,
      max_magnitude: list.reduce((m, q) => Math.max(m, q.magnitude), 0),
      period: 'day',
      level: 'all'
    },
    earthquakes: list
  };
  checkQuakes(snapshot, checked);
  return snapshot;
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return fallback; }
}

async function save(file, value, indent) {
  await fs.writeFile(file + '.tmp', JSON.stringify(value, null, indent) + '\n');
  await fs.rename(file + '.tmp', file);
}

async function main() {
  let data;
  const key = process.env.APIZERO_KEY;
  if (key) {
    try { data = await fromApizero(key); }
    catch {
      // A provider error may echo request or authentication details.
      console.warn('APIZERO unavailable, using USGS');
    }
  }
  if (!data) {
    data = await fromUsgs();
    data.note = key ? 'apizero 调用失败，当前使用 USGS 实时源' : 'APIZERO_KEY 未配置，当前使用 USGS 实时源';
  }
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  const previous = await readJson(outFile, null);
  const archiveFile = path.join(root, 'public-data/global-quakes-history.json');
  const archive = await readJson(archiveFile, { rows: [] });
  const checked = providerTime(data.fetchedAt);
  if (providerTime(previous?.fetchedAt) >= checked || providerTime(archive.generatedAt) > checked ||
      (previous?.source === data.source && providerTime(previous.generatedAt) > providerTime(data.generatedAt))) {
    throw Error('Older earthquake snapshot, retaining the last successful check');
  }
  if (data.source === 'USGS' && previous?.source === data.source) checkQuakes(data, checked, previous);
  if (!Array.isArray(archive.rows)) throw Error('Invalid earthquake archive');
  const rows = mergeQuakeRows(archive.rows, data.earthquakes.map(q =>
    [q.timestamp, q.longitude, q.latitude, q.depth_km, q.magnitude, q.place, q.event_type || 'earthquake', q.id]));
  await save(archiveFile, { ...archive, source: 'USGS / apizero', count: rows.length,
    range: [rows.at(-1)?.[0] || 0, rows[0]?.[0] || 0], rows });
  await save(outFile, data, 1);
  console.log('wrote', outFile, '| source', data.source, '| events', data.earthquakes.length);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
