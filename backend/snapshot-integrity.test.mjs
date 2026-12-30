import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { archiveWarnings } from './alert-history.mjs';
import { mergeAlertObservations } from './alert-observations.mjs';
import { newerSnapshot } from './apply-current-alerts.mjs';
import { collectNws } from './collect-nws.mjs';
import { fromUsgs, fromApizero } from './collect-global.mjs';
import { verifiedUsgsRows, gdacsMonth } from './collect-history.mjs';
import { mergeEvents, enrichCurrentReports } from './collect-gdacs.mjs';
import { cities, reserve, runWarningCollection } from './collect.mjs';
import { providerTime, checkNws } from './snapshot-integrity.mjs';

const minute = 60000;
const now = Date.parse('2026-12-26T08:04:00Z');
const iso = (offset = 0) => new Date(now + offset * minute).toISOString();
const clock = () => now;
const reply = (data, options) => async () => Response.json(data, options);
const notice = (id, fields = {}) => ({ properties: {
  id, event: 'Fixture', areaDesc: 'Test county', status: 'Actual', messageType: 'Alert',
  sent: iso(-5), effective: iso(-5), expires: iso(10), ...fields
} });
const feed = (features = []) => ({ type: 'FeatureCollection', checkedAt: iso(), updated: iso(-1), features });
const usgsItem = (id, mag = 3) => ({
  id, geometry: { type: 'Point', coordinates: [0, 0, null] },
  properties: { time: now - 10 * minute, updated: now - 2 * minute, mag }
});
const catalog = (...features) => ({
  type: 'FeatureCollection', metadata: { count: features.length, generated: now - minute }, features
});

test('provider clocks need an explicit zone, time of day and a valid calendar date', () => {
  assert.equal(providerTime('Sat, 26 Dec 2026 08:04:00 GMT'), now);
  assert.equal(providerTime('2026-12-26T16:04:00+08:00'), now);
  for (const value of [null, now, '2026-12-26', '2026-12-26T08:04:00', '2026-02-30T08:04:00Z']) {
    assert.ok(Number.isNaN(providerTime(value)), String(value));
  }
});

test('NWS preserves exclusions, all polygons, precision and event identifiers', async () => {
  const ring = [[0,0],[3.123456,0],[3,3],[0,3],[0,0]];
  const hole = [[1,1],[1,2],[2,2],[2,1],[1,1]];
  const geometry = {type:'MultiPolygon', coordinates: [[ring,hole],[ring],[ring],[ring],[ring]]};
  const code = '/O.EXT.KMQT.WW.Y.0003.000000T0000Z-270101T0100Z/';
  const item = {...notice('new', {parameters:{VTEC:[code, 'invalid'], other:'ignored'}}), geometry};
  const { features } = await collectNws(reply(feed([item])), clock);
  assert.deepEqual(features[0].geometry, geometry);
  assert.deepEqual(features[0].properties.parameters, {VTEC:[code]});
  hole.pop();
  await assert.rejects(collectNws(reply(feed([item])), clock), /boundary/);
});

test('NWS rejects stale and partial deliveries even when there are no alerts', async () => {
  assert.equal((await collectNws(reply(feed()), clock)).features.length, 0);
  for (const updated of [null, '', iso(-30), iso(6), iso().slice(0, -1)]) {
    await assert.rejects(collectNws(reply({ ...feed(), updated }), clock), /timestamp/);
  }
  await assert.rejects(collectNws(reply(feed(), { status: 206 }), clock), /206/);
  await assert.rejects(collectNws(reply(feed(), { headers: { Age: '1800' } }), clock), /Overdue/);
  for (const pagination of [{ next: '' }, { next: 123 }, [], 'bad',
    { next: 'https://person@api.weather.gov/alerts/active?cursor=more' }]) {
    await assert.rejects(collectNws(reply({ ...feed(), pagination }), clock), /pagination/);
  }
  const page = { ...feed([notice('one')]), numberMatched: 2, pagination: { next: '?cursor=2' } };
  await assert.rejects(collectNws(async url => Response.json(url.includes('cursor=') ?
    { ...feed([notice(' one ')]), numberMatched: 2 } : page), clock), /duplicate/);
  await assert.rejects(collectNws(async url => Response.json(url.includes('cursor=') ?
    { ...feed([notice('two')]), updated: null } : page), clock), /changed/);
});

test('invalid CAP entries cannot create a false zero or replace a verified observation', () => {
  const prior = { version: 1, source: 'NWS', observations: [{ at: now - minute, count: 3 }] };
  const invalid = [
    feed([notice('a', { status: 'Unknown' })]), feed([notice('a', { messageType: 'Other' })]),
    feed([notice('a', { sent: iso(10) })]), feed([notice('a', { expires: iso(-5) })]),
    feed([notice('a'), notice('a', { event: 'Conflicting revision' })]),
    { ...feed(), numberMatched: 1 }, { ...feed(), updated: iso(-31) }, { ...feed(), updated: null }
  ];
  for (const payload of invalid) assert.throws(() => checkNws(payload, now));
  assert.deepEqual(mergeAlertObservations('us', prior, invalid, now), prior);
  const checked = mergeAlertObservations('us', prior, [feed()], now);
  assert.deepEqual(checked.observations, [{ at: now, count: 0 }]);
  assert.deepEqual(mergeAlertObservations('us', checked, [feed([notice('a')])], now), checked);
  const legacy = feed([notice('a'), notice('a')]);
  delete legacy.updated;
  assert.throws(() => checkNws(legacy, now));
  assert.equal(mergeAlertObservations('us', null, [legacy], now).observations[0].count, 1);
});

test('USGS distinguishes missing magnitude and depth from real zero values', async () => {
  const result = await fromUsgs(reply(catalog(usgsItem('a', 0), usgsItem('b', null))), clock);
  assert.deepEqual(result.earthquakes.map(q => [q.id, q.longitude, q.latitude, q.depth_km, q.magnitude]),
    [['a', 0, 0, null, 0]]);
  assert.deepEqual([result.summary.count, result.summary.total, result.summary.withoutMagnitude], [1, 2, 1]);
  assert.equal(newerSnapshot('quake', result, { fetchedAt: iso(-3), generatedAt: iso(-4) }, now), true);
  await assert.rejects(fromUsgs(reply(catalog(usgsItem('a', null))), clock), /No usable/);
});

test('USGS protects newer per-event revisions and rejects duplicate, stale and incomplete catalogs', async () => {
  const raw = catalog(usgsItem('a'));
  assert.equal(verifiedUsgsRows(raw)[0][7], 'a');
  for (const payload of [catalog(usgsItem('a'), usgsItem(' a ')),
    { ...raw, metadata: { ...raw.metadata, count: 2 } }, { ...raw, pagination: { next: '?page=2' } }]) {
    assert.throws(() => verifiedUsgsRows(payload));
    await assert.rejects(fromUsgs(reply(payload), clock));
  }
  await assert.rejects(fromUsgs(reply(raw, { status: 206 }), clock), /206/);
  await assert.rejects(fromUsgs(reply({ ...raw, metadata: { count: 1, generated: now - 60 * minute } }), clock), /stale/);
  const previous = await fromUsgs(reply(raw), clock);
  const newerFeed = { ...previous, fetchedAt: iso(1), generatedAt: iso(),
    earthquakes: [{ ...previous.earthquakes[0], updated: iso(-5) }] };
  assert.throws(() => newerSnapshot('quake', newerFeed, previous, now + minute), /revision/);
  assert.equal(previous.earthquakes[0].updated, iso(-2));
});

test('optional APIZERO input must have a real source clock and cannot echo credentials or coerce null to zero', async () => {
  const key = 'fixture-only-key';
  const event = { id: 7, timestamp: now - 2 * minute, latitude: '0', longitude: 0, magnitude: '3.2' };
  const fetcher = (change, summary) => reply({ code: 0, data: {
    summary: { generated_at: iso(-1), ...summary }, earthquakes: [{ ...event, ...change }]
  } });
  const result = await fromApizero(key, fetcher(), clock);
  assert.equal(result.earthquakes[0].latitude, 0);
  assert.equal(result.earthquakes[0].depth_km, null);
  for (const patch of [{ latitude: null }, { longitude: '' }, { magnitude: null }, { place: key }]) {
    await assert.rejects(fromApizero(key, fetcher(patch), clock), error => !error.message.includes(key));
  }
  await assert.rejects(fromApizero(key, fetcher({}, { generated_at: null }), clock), /timestamp/);
});

test('GDACS selects the latest episode revision regardless of response order and retains archived geometry', async () => {
  const feature = (time, name) => ({ geometry: { type: 'Point', coordinates: [1, 2] }, properties: {
    eventtype: 'WF', eventid: '7', episodeid: 3, name, datemodified: iso(time), _currentFeed: true,
    _verifiedAt: iso(), iscurrent: true, _active: true
  } });
  const newer = feature(-1, 'Revised');
  const older = feature(-5, 'Old');
  const empty = { features: [] };
  for (const features of [[newer, older], [older, newer]]) {
    const { live, history } = mergeEvents(empty, { features }, empty, now);
    assert.deepEqual(live, [newer]);
    assert.deepEqual(history, [newer]);
    assert.deepEqual(await gdacsMonth('2026-12-01', '2026-12-26', async () => ({ features })), [newer]);
    assert.equal(enrichCurrentReports({ features: [older] }, features, [], iso())[0].properties.name, 'Revised');
  }
  const unrelated = feature(-2, 'Another fire');
  unrelated.properties.eventid = '8';
  const mixed = mergeEvents(empty, { features: [older, unrelated] }, { features: [newer] }, now);
  assert.deepEqual(mixed.unverified, ['WF:7:3']);
  assert.equal(mixed.unverifiedRevisions['WF:7:3'], Date.parse(iso(-1)));
  assert.deepEqual(mixed.live, [unrelated]);
  assert.equal(mixed.history[0].properties.name, 'Revised');
  assert.equal(mixed.history[0].properties._active, false);
  const oldRss = { ...feed(), source: 'GDACS', currentFeed: 'https://www.gdacs.org/xml/rss.xml',
    count: 0, feedPublishedAt: iso(-31) };
  assert.deepEqual(mergeAlertObservations('global', null, [oldRss], now).observations, []);
});

test('GDACS corrects legacy RSS publication timestamps without discarding real newer revisions', () => {
  const report = (date, extra = {}) => ({ geometry: {type:'Point',coordinates:[1,2]}, properties: {
    eventtype:'FL',eventid:'7',episodeid:'3',datemodified:iso(date),iscurrent:true,_currentFeed:true,
    _verifiedAt:iso(),...extra
  }});
  const legacy = report(-1);
  const actual = report(-5,{_revisionSource:'datemodified',_rssPublishedAt:iso(-1)});
  const empty = {features:[]};
  assert.equal(mergeEvents(empty,{features:[actual]},{features:[legacy]},now).live.length,1);
  const genuine = report(-3,{_currentFeed:false});
  const conflict = mergeEvents(empty,{features:[actual]},{features:[legacy,genuine]},now);
  assert.deepEqual(conflict.unverified,['FL:7:3']);
  assert.equal(conflict.history[0].properties.datemodified,iso(-3));
  const changedPublication = report(-5,{_revisionSource:'datemodified',_rssPublishedAt:iso()});
  assert.equal(mergeEvents(empty,{features:[changedPublication]},{features:[legacy]},now).live.length,0);
  const corroborated = enrichCurrentReports({features:[changedPublication]},[report(-5,{_currentFeed:false})],[legacy],iso());
  assert.equal(corroborated[0].properties._revisionConfirmed,true);
  assert.equal(mergeEvents(empty,{features:corroborated},{features:[legacy]},now).live.length,1);
  const documented = report(-1,{_revisionSource:'datemodified'});
  assert.equal(mergeEvents(empty,{features:corroborated},{features:[documented]},now).live.length,0);
});

test('a missing GDACS event type, missing identity or ambiguous current flag cannot silently clear live events', () => {
  const parser = fileURLToPath(new URL('./parse-gdacs-feed.py', import.meta.url));
  for (const item of ['<eventid>8</eventid>', '<eventtype>WF</eventtype><eventid>0</eventid>',
    '<eventtype>WF</eventtype><eventid>8</eventid><iscurrent>unknown</iscurrent>']) {
    const input = '<rss><channel><item>' + item + '<lat>0</lat><long>0</long></item></channel></rss>';
    assert.throws(() => execFileSync('python3', [parser], { input, stdio: 'pipe' }));
  }
});

const ledger = () => ({ calls: [], entries: {}, cursor: 0, initialCoverageReserved: true, lastAttempt: now - 15 * minute });
const route = index => '/alerts/v1/' + cities[index].key + '.json';

test('WeatherCN rejects invalid ledger clocks without freeing charges and enforces the hard rolling limit', () => {
  for (const patch of [{ calls: [null] }, { calls: ['1'] }, { cursor: cities.length },
    { providerBackoffUntil: -1 }, { lastAttempt: NaN }, { entries: [] }]) {
    const state = { ...ledger(), ...patch };
    const before = structuredClone(state);
    assert.throws(() => reserve(state, now), /ledger/);
    assert.deepEqual(state, before);
  }
  const state = { ...ledger(), calls: Array(449).fill(now + 15 * minute) };
  reserve(state, now, 1000);
  assert.equal(state.calls.length, 450);
  assert.equal(state.pending.length, 1);
  reserve(state, now + 24 * 60 * minute);
  assert.equal(state.pending.length, 1, 'Only the request stamped at the original start is eligible again');
  reserve(state, now + (24 * 60 + 15) * minute);
  assert.equal(state.pending.length, 4);
});

test('WeatherCN cooldown is shared with recovery and priority runs, then missed slots catch up once', async () => {
  for (const [status, seconds, cooldown] of [[429, '2', 30], [503, '2700', 45]]) {
    const state = ledger();
    const previous = { version: 1, generatedAt: now - minute, entries: {} };
    const phases = [];
    let requests = 0;
    const result = await runWarningCollection(state, previous, 'fixture', {
      now: clock, pause: async () => {}, persist: (entry, _, phase) => phases.push([phase, entry.calls.length]),
      fetcher: async () => { requests++; return new Response(null, { status, headers: { 'retry-after': seconds } }); }
    });
    assert.equal(result, previous);
    assert.equal(requests, 1);
    assert.deepEqual(phases, [['reserve', 4], ['collect', 4]]);
    assert.equal(state.providerBackoffUntil, now + cooldown * minute);
    assert.deepEqual(state.calls, Array(4).fill(now + 15 * minute));
    await runWarningCollection(state, previous, 'fixture', {
      recoveryOnly: true, priority: cities[6].name, now: () => state.providerBackoffUntil - 1,
      persist: () => assert.fail('Cooldown did not block recovery')
    });
    reserve(state, state.providerBackoffUntil, 450, 4, false, cities[6].name);
    assert.equal(state.pending[0].key, cities[6].key);
    assert.equal(new Set(state.pending.map(city => city.key)).size, cooldown / 15 * 4);
    assert.equal(state.calls.length, 4 + cooldown / 15 * 4);
  }
});

test('WeatherCN preserves a newer city through partial failure and records the earliest and latest original sightings', async () => {
  const current = { data: [{ AlertID: 10 }], checkedAt: now - minute };
  const previous = { version: 1, generatedAt: now - minute, entries: { [route(0)]: current } };
  const state = ledger();
  state.entries[route(0)] = { data: [], checkedAt: now - 6 * 60 * minute };
  const seen = [];
  const latest = await runWarningCollection(state, previous, 'fixture', {
    now: clock, pause: async () => {}, persist: () => {},
    fetcher: async url => {
      seen.push(new URL(url).pathname);
      if (seen.length === 1) throw Error('Interrupted');
      return Response.json([]);
    }
  });
  assert.ok(!seen.includes(route(0)));
  assert.deepEqual(latest.entries[route(0)], current);
  assert.equal(latest.entries[seen[0]], undefined);
  assert.equal(latest.entries[seen[1]].checkedAt, now);
  assert.equal(state.calls.length, 4);
  const archive = archiveWarnings(state.alertHistory, { [route(0)]: { ...current, checkedAt: now - 2 * minute } });
  const [record] = Object.values(archive);
  assert.deepEqual([record.firstSeen, record.lastSeen], [now - 2 * minute, now - minute]);
});
