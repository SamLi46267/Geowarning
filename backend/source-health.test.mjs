import regional from '../js/regional-feeds.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { buildSourceHealth } from './source-health.mjs';
import { cities } from './china-cities.mjs';
import { catalog, steps } from './forecast.mjs';
import jma from '../js/jma.js';
import gdacs from '../js/gdacs-status.js';

const hour = 3600000;
const now = Date.parse('2026-12-26T08:00:00Z');
const until = now - 8 * hour;
const iso = time => new Date(time).toISOString();
const route = index => '/alerts/v1/' + cities[index].key + '.json';
const manifest = { version: 1, until, cities: {} };
const emptyFeed = { type: 'FeatureCollection', features: [], checkedAt: iso(now) };
const japan = { version: 2, source: 'JMA', checkedAt: iso(now), alerts: [], reports: [],
  coverage: { quake: true, tsunami: false } };
const europe = { version: 1, source: 'MeteoAlarm', alerts: [], checkedAt: null };

function fixtures(t) {
  const folder = mkdtempSync(join(tmpdir(), 'geowarning-health-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, 'alert-observations'));
  return {
    save: (name, value) => writeFileSync(join(folder, name + '.json'), JSON.stringify(value)),
    build: () => buildSourceHealth(folder, now)
  };
}

test('published checks stay independent when another provider is delayed, incomplete or awaiting its first check', t => {
  const { save, build } = fixtures(t);
  save('nws-active-alerts', { ...emptyFeed, updated: iso(now - 60000) });
  save('gdacs-events', { ...emptyFeed, source: 'GDACS', currentFeed: 'https://www.gdacs.org/xml/rss.xml',
    feedPublishedAt: iso(now - hour), count: 0 });
  save('global-earthquakes', { source: 'USGS', period: 'day', fetchedAt: iso(now), generatedAt: iso(now),
    summary: { total: 2, count: 1, withoutMagnitude: 1 },
    earthquakes: [{ id: 'test', timestamp: now - hour, latitude: 0, longitude: 0, magnitude: 0 }] });
  save('europe-alerts', europe);
  save('japan-alerts', japan);
  save('alert-observations/us', { version: 1, source: 'NWS', observations: [
    { at: until - hour, count: 0 }, { at: until - hour + 1, count: 1 }, { at: until - 2 * hour, count: null },
    { at: until - 3 * hour, count: 4 }, { at: until, count: 2 }, { at: until - 8 * 24 * hour, count: 2 }
  ] });
  const data = build();
  assert.deepEqual(data.NWS, { at: now, hours: [0, 0, 0, 0, 0, 0, 2] });
  assert.equal(data.GDACS.at, null);
  assert.deepEqual(data.quakes, { at: now, source: 'USGS', partial: true });
  assert.deepEqual(data.MeteoAlarm, { at: null, awaiting: true });
  assert.deepEqual(data.JMA, { at: now, partial: true });
  save('nws-active-alerts', { ...emptyFeed, updated: iso(now), numberMatched: 1 });
  save('europe-alerts', { ...europe, checkedAt: iso(now), partial: true });
  save('japan-alerts', { ...japan, checkedAt: null });
  const changed = build();
  assert.equal(changed.NWS.at, null);
  assert.deepEqual(changed.NWS.hours, data.NWS.hours);
  assert.deepEqual(changed.MeteoAlarm, { at: now, partial: true });
  assert.deepEqual(changed.JMA, { at: null, awaiting: true });
});

test('health keeps the monitored city denominator, flags ambiguous reports and withholds future checks', t => {
  const { save, build } = fixtures(t);
  save('warnings', { version: 1, generatedAt: now, entries: {
    [route(0)]: { checkedAt: now, data: [] },
    [route(1)]: { checkedAt: now, data: [{ AlertID: 'no-interval' }] },
    [route(2)]: { checkedAt: now + hour, data: [] },
    [route(3)]: { checkedAt: now - 7 * hour, data: [] },
    [route(4)]: { checkedAt: now, data: [{ unexpected: true }] }
  } });
  const data = build();
  assert.equal(data.cityTotal, 77);
  assert.equal(Object.keys(data.cities).length, cities.length);
  assert.equal(data.cities[cities[0].adcode].partial, false);
  assert.equal(data.cities[cities[1].adcode].partial, true);
  assert.equal(data.cities[cities[3].adcode].at, now - 7 * hour);
  for (const i of [2, 4, 5]) assert.equal(data.cities[cities[i].adcode].at, null);
});

test('forecast coverage groups valid points once by original collection time without publishing personal data', t => {
  const { save, build } = fixtures(t);
  const points = catalog();
  const example = (i, at) => ({ ...points[i], at, start: at, values: Array(steps).fill([15, 20, 2, 50, 1]) });
  const broken = example(2, now);
  broken.values[steps - 1] = [15, 0, 0, null, 1];
  save('forecasts', { version: 1, points: [
    example(0, now), example(0, now - hour), example(1, now - 13 * hour), broken,
    { ...example(3, now), lat: 999 }, { ...example(4, now), id: 'unrecognized' }, example(5, now + hour)
  ] });
  assert.deepEqual(build().forecast, { total: points.length,
    batches: [{ at: now, count: 1 }, { at: now - 13 * hour, count: 1 }] });
});

// Render the production status module with a controllable browser clock.
// All responses are local synthetic publications and timers never sleep.
function browser(respond) {
  const requests = [];
  let time = now;
  let tick;
  const window = {
    NDJma: jma, NDRegionalFeeds: regional, GdacsStatus: gdacs,
    NDCore: { esc: String, formatLocalDate: iso, dataChecks: {} },
    __modules: {
      districts: { allCityGeo: () => cities },
      api: { getLastKnownCityWarnings: () => null },
      i18n: { placeName: name => name }
    }
  };
  runInNewContext(readFileSync(new URL('../js/source-health.js', import.meta.url), 'utf8'), {
    window, performance, AbortSignal, document: { activeElement: null },
    Date: class extends Date { static now() { return time; } },
    fetch: async path => { requests.push(path); return respond(path); },
    setTimeout: callback => { tick = callback; }, clearTimeout: () => {}
  });
  const body = {};
  const button = { focus() {} };
  const panel = {
    isConnected: true, setAttribute() {}, removeAttribute() {}, contains: () => false,
    querySelector: selector => selector === '.health-strip-body' ? body : button
  };
  return {
    requests, window, panel, body,
    home: lang => window.NDSourceHealth.mountHome(panel, lang),
    settings: () => window.NDSourceHealth.mount(panel, 'en', cities[0]),
    advance: ms => { time += ms; tick(); }
  };
}

const phases = body => Array.from(body.innerHTML.matchAll(/<li data-health="(\w+)"/g), match => match[1]);
test('home ages all seven sources locally, preserving partial and missing states in all six locales', async () => {
  const data = { ...manifest, cities: { [cities[0].adcode]: { at: now } }, GDACS: { at: now },
    quakes: { at: now - hour, source: 'USGS' }, NWS: { at: now + hour },
    JMA: { at: now, partial: true }, MeteoAlarm: { at: null, awaiting: true },
    forecast: { total: 5, batches: [{ at: now, count: 3 }, { at: now - 12 * hour, count: 2 }] } };
  const ui = browser(() => Response.json(data));
  for (const lang of ['zh', 'en', 'es', 'fr', 'it', 'ja']) {
    await ui.home(lang);
    assert.deepEqual(phases(ui.body), ['current', 'stale', 'unknown', 'partial', 'partial', 'awaiting', 'partial']);
    assert.match(ui.body.innerHTML, /1\/77/);
    assert.match(ui.body.innerHTML, /3\/5/);
    assert.doesNotMatch(ui.body.innerHTML, /undefined|NaN|Invalid Date/);
    assert.match(ui.panel.innerHTML, /#\/settings\?section=data-checks/);
  }
  ui.advance(30 * 60000);
  assert.equal(phases(ui.body)[0], 'stale');
  ui.advance(12 * hour);
  assert.equal(phases(ui.body)[3], 'stale');
  assert.equal(phases(ui.body)[6], 'stale');
  assert.deepEqual(ui.requests, ['public-data/source-health.json']);
});

test('raw observation fallback uses verified records only and keeps missing cities in the denominator', async () => {
  const files = {
    'alert-observations/china': { version: 1, source: 'WeatherCN', cities: {
      [cities[0].adcode]: [{ at: now, count: 0 }], [cities[1].adcode]: [{ at: now, count: null }]
    } },
    'alert-observations/us': { version: 1, source: 'NWS', observations: [{ at: now - hour, count: 1 }] },
    'europe-alerts': europe, 'japan-alerts': japan
  };
  const ui = browser(path => {
    const value = files[path.slice('public-data/'.length, -5)];
    return value ? Response.json(value) : new Response(null, { status: 404 });
  });
  await ui.home('en');
  assert.deepEqual(phases(ui.body), ['unknown', 'unknown', 'stale', 'partial', 'partial', 'awaiting', 'unknown']);
  assert.match(ui.body.innerHTML, /1\/77/);
  assert.ok(ui.requests.every(path => path.startsWith('public-data/')));
});

test('Settings separates device and published clocks and displays a dash for an unobserved hour series', async () => {
  const ui = browser(() => Response.json({ ...manifest, NWS: { at: now - hour, hours: [1, 0, 0, 0, 0, 0, 0] } }));
  ui.window.NDCore.dataChecks.NWS = now;
  await ui.settings();
  assert.match(ui.panel.innerHTML, /Latest check on this device/);
  assert.match(ui.panel.innerHTML, /Published check/);
  assert.match(ui.panel.innerHTML, /No observation/);
  assert.match(ui.panel.innerHTML, /<strong>—<\/strong>/);
  assert.doesNotMatch(ui.panel.innerHTML, /<strong>0<\/strong>/);
});

test('failed, partial and malformed status responses cannot produce checked or all-clear labels', async () => {
  for (const result of [new Response(null, { status: 503 }), Response.json(manifest, { status: 206 }),
    Response.json({ ...manifest, until: now + hour }), Response.json({ ...manifest, cities: [] })]) {
    const ui = browser(() => result);
    await ui.home('en');
    assert.match(ui.body.innerHTML, /Published checks unavailable/);
    assert.deepEqual(phases(ui.body), []);
  }
});
