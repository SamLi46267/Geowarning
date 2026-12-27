import { prefectures } from './jma-weather.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newerRegion } from './apply-regional.mjs';

const now = Date.parse('2026-12-27T01:00:00Z');
const at = minutes => new Date(now + minutes * 60000).toISOString();
const common = { version: 2, checkedAt: at(0), alerts: [] };
const europe = { ...common, source: 'MeteoAlarm', countries: [
  { name: 'France', code: 'FR', ok: true, checkedAt: at(0), updatedAt: at(-1) },
  { name: 'Germany', code: 'DE', ok: false, checkedAt: at(-20), updatedAt: at(-25) }
] };
const japan = { ...common, source: 'JMA', prefectures, weatherAsOf:at(-10), coverage: { quake: true, tsunami: false, weather: true }, reports: [] };

test('partial regional checks can replace placeholders, never newer or equal checks', () => {
  for (const [key, next] of Object.entries({ japan, europe })) {
    assert.equal(newerRegion(key, next, { source: next.source, checkedAt: null }, now), true);
    assert.equal(newerRegion(key, next, { ...next, checkedAt: at(-1) }, now), true);
    assert.equal(newerRegion(key, next, { ...next, checkedAt: at(1) }, now), false);
    assert.equal(newerRegion(key, next, next, now), false);
    for (const bad of [{ alerts: null }, { checkedAt: at(12) }, { checkedAt: at(-90) }, { source: 'unknown' }]) {
      assert.throws(() => newerRegion(key, { ...next, ...bad }, { ...next, checkedAt: at(-120) }, now));
    }
  }
});

test('invalid coverage or older retained country data fails closed', () => {
  const old = { ...europe, checkedAt: at(-10) };
  const german = europe.countries[1];
  for (const row of [{ checkedAt: at(-21) }, { updatedAt: at(-26) }]) {
    const countries = [europe.countries[0], { ...german, ...row }];
    assert.throws(() => newerRegion('europe', { ...europe, countries }, old, now));
  }
  assert.throws(() => newerRegion('europe', { ...europe, countries: [german] }, old, now));
  assert.throws(() => newerRegion('japan', { ...japan, coverage: { quake: true } }, { ...japan, checkedAt: null }, now));
});

test('regional jobs preserve cadences and publish saved snapshots from latest main under Pages lock', () => {
  for (const [provider, region, schedule] of [['jma','japan','7,27,47'],['meteoalarm','europe','13,43']]) {
    const yaml = readFileSync(new URL('../.github/workflows/collect-' + provider + '.yml', import.meta.url), 'utf8');
    const [collect, publish] = yaml.split('\n  publish:');
    assert.ok(collect.includes("cron: '" + schedule + " * * * *'"));
    assert.doesNotMatch(collect, /group: pages|publish-pages/);
    assert.ok(collect.includes('backend/save-regional.sh ' + region));
    assert.match(publish, /needs.collect.outputs.saved == 'true'[\s\S]*group: pages[\s\S]*ref: main[\s\S]*publish-pages/);
  }
});

test('reject incomplete or regressed JMA weather inventories before saving', () => {
  const previous = {...japan,checkedAt:at(-3)};
  for (const change of [{prefectures:prefectures.slice(1)}, {weatherAsOf:at(-11)}, {weatherAsOf:null}]) {
    assert.throws(() => newerRegion('japan',{...japan,...change},previous,now));
  }
});

test('regional catch-up runs only when due and late cron checks do not skip the next slot', async () => {
  const { isRegionalDue } = await import('./regional-due.mjs');
  for (const [region, source, interval, offset] of [['japan', 'JMA', 20, 7], ['europe', 'MeteoAlarm', 30, 13]]) {
    const nextSlot = now + (offset + interval) * 60_000;
    const late = { source, checkedAt: at(offset + 3) };
    assert.equal(isRegionalDue(region, late, 'schedule', nextSlot), true);
    assert.equal(isRegionalDue(region, late, 'workflow_run', nextSlot), false);
    assert.equal(isRegionalDue(region, late, 'workflow_run', nextSlot + 180_000), true);
    assert.equal(isRegionalDue(region, { source, checkedAt: at(offset + interval - 1) }, 'schedule', nextSlot), false);
    assert.equal(isRegionalDue(region, late, 'workflow_dispatch', nextSlot), true);
    assert.equal(isRegionalDue(region, { source, checkedAt: null }, 'workflow_run', nextSlot), true);
  }
});
