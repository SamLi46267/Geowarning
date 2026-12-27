import fs from 'node:fs';
import path from 'node:path';
import { cities } from './china-cities.mjs';
import { chinaPoint, mergeAlertObservations } from './alert-observations.mjs';
import { validateSnapshot } from './publish-snapshot.mjs';
import { catalog as forecastCatalog, steps } from './forecast.mjs';
import { checkNws, checkQuakes, providerTime } from './snapshot-integrity.mjs';
import forecasts from '../js/forecast-core.js';
import jma from '../js/jma.js';
import gdacs from '../js/gdacs-status.js';

const day = 86400000;

function read(folder, name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(folder, name + '.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Cannot read optional feed', name);
    return null;
  }
}

// A recorded zero is a successful observation. Missing hours remain unobserved.
function history(points, until) {
  const hours = new Set();
  const start = until - 7 * day;
  for (const row of points || []) {
    if (!Number.isSafeInteger(row?.at) || row.at < start || row.at >= until ||
        !Number.isSafeInteger(row.count) || row.count < 0) continue;
    hours.add(Math.floor((row.at - start) / 3600000));
  }
  const counts = Array(7).fill(0);
  for (const hour of hours) counts[Math.floor(hour / 24)]++;
  return counts;
}

// Publish only aggregate model-point coverage. A mixed run can retain earlier
// batches, which must still age out individually when a page is left open.
function forecastChecks(snapshot, now) {
  if (snapshot?.version !== 1 || !Array.isArray(snapshot.points)) return null;
  const catalog = new Map(forecastCatalog().map(p => [p.id, p]));
  const valid = new Map();
  for (const point of snapshot.points) {
    const expected = catalog.get(point?.id);
    if (!expected || point.lat !== expected.lat || point.lon !== expected.lon ||
        !Number.isSafeInteger(point.at) || point.at <= 0 || point.at > now + 300000 ||
        point.start !== Math.floor(point.at / 3600000) * 3600000 ||
        !Array.isArray(point.values) || point.values.length !== steps || !point.values.every(row =>
          Array.isArray(row) && row.length === 5 && row.every(Number.isFinite) &&
          row[3] >= 0 && row[3] <= 100 && Number.isInteger(row[4]) && row[4] >= 0 && row[4] <= 99) ||
        !forecasts.summarize(point, 168, point.at)) continue;
    valid.set(point.id, Math.max(valid.get(point.id) || 0, point.at));
  }
  const groups = new Map();
  for (const at of valid.values()) groups.set(at, (groups.get(at) || 0) + 1);
  return { total: catalog.size, batches: [...groups].map(([at, count]) => ({ at, count })) };
}

function regionalCheck(snapshot, source, now) {
  if (snapshot?.source !== source || !Array.isArray(snapshot.alerts)) return null;
  if (snapshot.checkedAt === null && !snapshot.alerts.length) return { at: null, awaiting: true };
  const at = providerTime(snapshot.checkedAt);
  if (!Number.isFinite(at) || at > now + 300000) return null;
  if (source === 'JMA') {
    const { state } = jma.view(snapshot, now);
    return state === 'unavailable' ? null : { at, partial: state === 'partial' };
  }
  if (snapshot.version !== 1 || snapshot.alerts.some(item => !item?.id)) return null;
  return { at, partial: snapshot.partial === true || snapshot.alerts.length >= 250 };
}

function currentCheck(region, snapshot, now) {
  const point = mergeAlertObservations(region, null, [snapshot], now).observations[0];
  if (!point) return null;
  if (region === 'us') {
    checkNws(snapshot, point.at);
  } else {
    const issued = providerTime(snapshot.feedPublishedAt);
    if (!Number.isFinite(issued) || issued > point.at + 300000 || point.at - issued > 1800000 ||
        point.count !== snapshot.features.length) return null;
  }
  return point.at;
}

// An invalid optional source must not remove verified checks for other feeds.
function optional(get) {
  try { return get(); } catch { return null; }
}

export function buildSourceHealth(folder, now = Date.now()) {
  const until = Math.floor(now / day) * day;
  const manifest = { version: 1, builtAt: now, until, cityTotal: cities.length, cities: {} };
  const alerts = read(folder, 'warnings');
  const checks = read(folder, 'alert-observations/china');
  for (const { adcode, key } of cities) {
    const route = '/alerts/v1/' + key + '.json';
    const entry = alerts?.entries?.[route];
    const points = checks?.version === 1 && checks.source === 'WeatherCN' ? checks.cities?.[adcode] : null;
    const checked = optional(() => {
      validateSnapshot({ version: alerts.version, generatedAt: alerts.generatedAt, entries: { [route]: entry } });
      if (!Number.isSafeInteger(entry.checkedAt) || entry.checkedAt > now + 300000 ||
          entry.checkedAt > alerts.generatedAt + 300000 || alerts.generatedAt > now + 300000) return null;
      return { at: entry.checkedAt, partial: !chinaPoint(entry) };
    });
    manifest.cities[adcode] = { at: null, ...checked, hours: history(Array.isArray(points) ? points : [], until) };
  }
  for (const [region, name, source] of [['global', 'gdacs-events', 'GDACS'], ['us', 'nws-active-alerts', 'NWS']]) {
    const snapshot = read(folder, name);
    const archive = read(folder, 'alert-observations/' + region);
    const at = optional(() => currentCheck(region, snapshot, now));
    const points = archive?.version === 1 && archive.source === source ? archive.observations : null;
    manifest[source] = { at, hours: history(Array.isArray(points) ? points : [], until) };
  }
  const quakes = read(folder, 'global-earthquakes');
  manifest.quakes = optional(() => {
    const at = providerTime(quakes?.fetchedAt);
    if (!Number.isFinite(at) || at > now + 300000) return null;
    if (quakes.source === 'USGS') checkQuakes(quakes, at);
    else if (quakes.source !== 'APIZERO' || !quakes.earthquakes?.length ||
        !(providerTime(quakes.generatedAt) <= at + 300000) || at - providerTime(quakes.generatedAt) >= 3600000 ||
        quakes.earthquakes.length !== quakes.summary?.count || !gdacs.recentQuakes(quakes, at).length) return null;
    return { at, source: quakes.source, partial: quakes.summary.total > quakes.summary.count };
  });
  manifest.JMA = optional(() => regionalCheck(read(folder, 'japan-alerts'), 'JMA', now));
  manifest.MeteoAlarm = optional(() => regionalCheck(read(folder, 'europe-alerts'), 'MeteoAlarm', now));
  manifest.forecast = optional(() => forecastChecks(read(folder, 'forecasts'), now));
  const catalog = read(folder, 'global-quakes-history');
  if (Array.isArray(catalog?.range) && catalog.range.length === 2 && catalog.range.every(Number.isSafeInteger)) {
    manifest.quakeRange = catalog.range;
  }
  return manifest;
}

export function writeRecentGdacs(folder, now = Date.now()) {
  const archive = read(folder, 'gdacs-disaster-history');
  const filename = path.join(folder, 'gdacs-map-recent.json');
  if (!Array.isArray(archive?.features)) {
    fs.rmSync(filename, { force: true });
    return;
  }
  const start = now - 32 * day;
  const features = archive.features.filter(feature => {
    const p = feature?.properties;
    return p && [p.fromdate, p.todate, p.datemodified].some(value => gdacs.time(value) >= start);
  });
  const range = [start, now].map(at => new Date(at).toISOString().slice(0, 10));
  fs.writeFileSync(filename, JSON.stringify({ ...archive, count: features.length, range, features }));
}
