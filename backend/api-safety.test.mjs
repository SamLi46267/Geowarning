import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('provider records preserve check time, omit missing issue times, and reject unsafe source links', async () => {
  const modules = {}, saved = new Map();
  let snapshot;
  const context = vm.createContext({
    window: { __modules: modules }, navigator: { onLine: true }, URL, AbortSignal,
    wx: { getStorageSync: key => saved.get(key) || '', setStorageSync: (key, value) => saved.set(key, value), getStorageInfoSync: () => ({ keys: [...saved.keys()] }), removeStorageSync: key => saved.delete(key) },
    __require: name => modules[name],
    fetch: async () => ({ ok: true, json: async () => snapshot })
  });
  for (const name of ['config', 'data', 'cities', 'i18n', 'reliability', 'api']) {
    vm.runInContext(fs.readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
  }
  const key = modules.cities.getLocationKey('广州市');
  const checkedAt = Date.now() - 60000;
  snapshot = { version: 1, entries: { ['/alerts/v1/' + key + '.json']: { checkedAt, data: [
    { AlertID: 'safe', Type: '暴雨', Level: 'orange', HeadlineText: '暴雨橙色预警', MobileLink: 'https://example.com/notice' },
    { AlertID: 'unsafe', Type: '大风', Level: 'blue', HeadlineText: '大风蓝色预警', MobileLink: 'javascript:alert(1)' }
  ] } } };
  const result = await modules.api.fetchAll({ city: '广州市', adcode: '440100' });
  assert.equal(result.ok, true);
  assert.equal(result.fetchedAt, checkedAt);
  assert.equal(result.alerts[0].checkedAt, checkedAt);
  assert.equal(result.alerts[0].time, '');
  assert.equal(result.alerts[0].sourceUrl, 'https://example.com/notice');
  assert.equal(result.alerts[1].sourceUrl, '');
  context.navigator.onLine = false;
  assert.equal((await modules.api.fetchAll({ city: '广州市', adcode: '440100' })).ok, false);
  assert.equal(await modules.api.fetchAlertsOnly({ city: '广州市', adcode: '440100' }), null);
});

test('past city scans retain real counts and timestamps through stale, partial and failed refreshes', async () => {
  const modules = {}, saved = new Map(), urls = [];
  let snapshot, failed = false;
  const context = vm.createContext({
    window: { __modules: modules }, navigator: { onLine: true }, URL, AbortSignal,
    wx: { getStorageSync: key => saved.get(key) || '', setStorageSync: (key, value) => saved.set(key, value), getStorageInfoSync: () => ({ keys: [...saved.keys()] }), removeStorageSync: key => saved.delete(key) },
    __require: name => modules[name],
    fetch: async url => { urls.push(url); if (failed) throw Error('offline'); return { ok: true, json: async () => snapshot }; }
  });
  for (const name of ['config', 'data', 'cities', 'i18n', 'reliability', 'api']) {
    vm.runInContext(fs.readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
  }
  const region = { city: '广州市', adcode: '440100' }, api = modules.api;
  const route = '/alerts/v1/' + modules.cities.getLocationKey(region.city) + '.json';
  const checkedAt = Date.now() - 7 * 3600000;
  snapshot = { version: 1, entries: { [route]: { checkedAt, data: [{ AlertID: 'past', Type: '暴雨', Level: 'red', HeadlineText: '暴雨红色预警' }] } } };
  assert.equal(await api.fetchAlertsOnly(region), null, 'Stale warnings must not become current');
  let status = api.getLastKnownCityStatus(region);
  assert.equal(status.count, 1);
  assert.equal(status.level, 'red');
  assert.equal(status.checkedAt, checkedAt);
  const emptyRegion = { city: '上海市', adcode: '310100' };
  const emptyRoute = '/alerts/v1/' + modules.cities.getLocationKey(emptyRegion.city) + '.json';
  snapshot.entries[emptyRoute] = { checkedAt, data: [] };
  api.refreshSnapshot();
  assert.equal(await api.fetchAlertsOnly(emptyRegion), null);
  assert.equal(api.getLastKnownCityStatus(emptyRegion).count, 0, 'A historical zero is a known result, not missing data');
  snapshot = { version: 1, entries: {} };
  api.refreshSnapshot();
  await api.fetchAlertsOnly(region);
  assert.equal(api.getLastKnownCityStatus(region).count, 1, 'Partial snapshot must retain prior data');
  failed = true;
  api.refreshSnapshot();
  await api.fetchAlertsOnly(region);
  assert.equal(api.getLastKnownCityStatus(region).checkedAt, checkedAt, 'Failure must not renew or erase the check time');
  failed = false;
  const newTime = Date.now() - 60000;
  snapshot.entries[route] = { checkedAt: newTime, data: [] };
  api.refreshSnapshot();
  assert.equal((await api.fetchAlertsOnly(region)).length, 0);
  assert.equal(api.getLastKnownCityStatus(region).count, 0, 'A successful empty scan replaces past warnings');
  assert.equal(api.getLastKnownCityStatus(region).checkedAt, newTime);
  assert.equal(api.getLastKnownCityStatus({ city: '北京市', adcode: '110100' }), null);
  assert(urls.every(url => url === 'public-data/warnings.json'), 'Only the stable shared snapshot URL may be fetched');
});

test('a malformed city payload is unavailable and a shared notice resolves without prior city selection', async () => {
  const modules = {}, saved = new Map();
  let snapshot;
  const context = vm.createContext({
    window: { __modules: modules }, navigator: { onLine: true }, URL, AbortSignal,
    wx: { getStorageSync: key => saved.get(key), setStorageSync: (key, value) => saved.set(key, value) },
    __require: name => modules[name],
    fetch: async () => ({ ok: true, json: async () => snapshot })
  });
  for (const name of ['config', 'data', 'cities', 'i18n', 'reliability', 'api']) {
    vm.runInContext(fs.readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
  }
  const region = { city: '广州市', adcode: '440100' };
  const route = '/alerts/v1/' + modules.cities.getLocationKey(region.city) + '.json';
  const other = '/alerts/v1/' + modules.cities.getLocationKey('北京市') + '.json';
  const checkedAt = Date.now() - 5000;
  snapshot = { version: 1, entries: {
    [route]: { checkedAt, data: { error: 'invalid payload' } },
    [other]: { checkedAt, data: [{ AlertID: 123, Type: '大风', StartTime: '2025-01-01T12:00:00+08:00', EndTime: '2025-01-02T00:00:00+08:00' }] }
  } };
  assert.equal((await modules.api.fetchAll(region)).ok, false);
  assert.equal(modules.api.getSnapshotInfo().checked, 1);
  const alert = await modules.api.loadAlertById('wc_123');
  assert.equal(alert.cityName, '北京市');
  assert.equal(alert.endsAt, Date.parse('2025-01-01T16:00:00Z'));
  assert.equal(alert.level, 'unknown');
  assert.equal(modules.reliability.warningValidity(alert), 'expired');
  assert.equal(modules.api.getAlertById('wc_123'), alert);
});

test('WeatherCN home markers and city lists count the same notices without inferring safety from partial data', async () => {
  const modules = {};
  const snapshot = { version: 1, entries: {} };
  const context = vm.createContext({
    window: { __modules: modules }, navigator: { onLine: true }, URL, AbortSignal,
    wx: { getStorageSync: () => '', setStorageSync() {}, getStorageInfoSync: () => ({ keys: [] }) },
    __require: name => modules[name], fetch: async () => ({ ok: true, json: async () => snapshot })
  });
  for (const name of ['config', 'data', 'cities', 'i18n', 'reliability', 'api']) {
    vm.runInContext(fs.readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8'), context);
  }
  const now = Date.now();
  const iso = offset => new Date(now + offset).toISOString();
  const checkedAt = now - 60000;
  const places = ['广州市', '上海市', '北京市', '深圳市', '杭州市'].map(name => ({ name }));
  const route = i => '/alerts/v1/' + modules.cities.getLocationKey(places[i].name) + '.json';
  const older = { AlertID: 'warning', HeadlineText: '暴雨黄色预警', Type: '暴雨', Level: 'yellow',
    Area: [{ Name: 'A' }], IssueTime: iso(-500000), StartTime: iso(-450000), EndTime: iso(200000) };
  const latest = { ...older, IssueTime: iso(-200000), Level: 'orange', HeadlineText: '暴雨橙色预警' };
  const anotherArea = { ...older, Area: [{ Name: 'B' }] };
  const cancelled = { ...older, AlertID: 'cancelled', Level: 'red', HeadlineText: '暴雨红色预警解除' };
  snapshot.entries[route(0)] = { checkedAt, data: [latest, older, latest, anotherArea, cancelled,
    { ...cancelled, HeadlineText: '暴雨红色预警' }] };
  snapshot.entries[route(1)] = { checkedAt, data: [] };
  snapshot.entries[route(2)] = { checkedAt, data: [{}] };
  snapshot.entries[route(3)] = { checkedAt, data: [{ ...older, EndTime: iso(-100000) }] };
  // The fifth city has no entry at all.
  const overview = modules.api.cityOverview(snapshot, places, now);
  assert.equal(overview.total, 5);
  assert.equal(overview.confirmed, 2);
  assert.equal(overview.warned, 1);
  assert.equal(overview.markers.length, 1);
  assert.equal(overview.markers[0].level, 'orange');
  assert.equal(overview.markers[0].count, 2);
  assert.equal(overview.markers[0].checkedAt, checkedAt);
  const notices = await modules.api.fetchAlertsOnly({ city: places[0].name, adcode: '440100' });
  assert.equal(notices.length, 3);
  assert.equal(notices[0].issuedAt, Date.parse(latest.IssueTime));
  assert.equal(modules.api.cityMapStatus(notices, checkedAt, now).count, overview.markers[0].count);
  assert.equal(modules.api.cityOverview(snapshot, places.slice(2), now).warned, null);
  assert.equal(modules.api.cityOverview(snapshot, places, now + 250000).markers.length, 0);
});

test('isolated Pages preview resolves per-city check times without making provider requests', async () => {
  const modules = {}, seen = [], cache = new Map();
  const location = {origin:'https://samli46267.github.io',pathname:'/Geowarning-preview/'};
  let fallback, published;
  const context = vm.createContext({
    window: { __modules: modules, location }, navigator: { onLine: true }, URL, AbortSignal,
    wx: {getStorageSync:key=>cache.get(key),setStorageSync:(k,v)=>cache.set(k,v),
      getStorageInfoSync:()=>({keys:[...cache.keys()]}),removeStorageSync:k=>cache.delete(k)},
    __require:name=>modules[name],
    fetch:async url=>{
      seen.push(url);
      const body = url.startsWith('https:') ? published : fallback;
      return {ok:!!body,json:async()=>body};
    }
  });
  for (const name of ['config','data','cities','i18n','reliability','api'])
    vm.runInContext(fs.readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8'), context);
  const route=city=>'/alerts/v1/'+modules.cities.getLocationKey(city)+'.json';
  const [a,b,c,d]=['广州市','上海市','北京市','南京市'].map(route);
  const now=Date.now(), old=now-7*3600000;
  const entry=checkedAt=>({checkedAt,data:[]});
  fallback={version:1,generatedAt:now,entries:{[a]:entry(old),[b]:entry(now),[c]:entry(old)}};
  published={version:1,generatedAt:now,entries:{[a]:entry(now),[b]:entry(old),[c]:{checkedAt:now,data:[{}]},[d]:entry(now+1)}};
  const result=await modules.api.loadSnapshot();
  assert.equal(result.entries[a].checkedAt,now);
  assert.equal(result.entries[b].checkedAt,now);
  assert.equal(result.entries[c].checkedAt,old);
  assert.equal(result.entries[d],undefined);
  assert.equal(modules.api.getSnapshotCoverage(result).fresh,2);
  assert.equal(seen.length,2);
  assert.equal(seen[1],'https://raw.githubusercontent.com/SamLi46267/Geowarning/main/public-data/warnings.json');
  published=null;
  modules.api.refreshSnapshot();
  assert.equal((await modules.api.loadSnapshot()).entries[a].checkedAt,old);
  location.origin='https://geowarning.cn';
  modules.api.refreshSnapshot();
  await modules.api.loadSnapshot();
  assert.equal(seen.filter(s=>s.startsWith('https:')).length,2);
});
