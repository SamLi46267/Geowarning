import test from 'node:test';
import assert from 'node:assert/strict';
import jma from '../js/jma.js';
import { collectJma, normalizeJmaFeeds } from './collect-jma.mjs';
import { weatherFeed, prefectures } from './jma-weather.mjs';

const stamp = '2026-12-27T02:21:26Z';
const now = Date.parse(stamp);
const clock = { latestControlDatetime:stamp };
const directory = { class20s:{'0121400':{name:'稚内市', enName:'Wakkanai City'}} };
function row(type, kinds, time = stamp) {
  return { dataTypeCode:type, controlDatetime:time, reportDatetime:time, publishingOffice:'稚内地方気象台',
    infoType:'発表', warning:{class20Items:[{areaCode:'0121400', kinds}]} };
}
const rest = [55,56,57,58,60,61].map(n => row('VPWW'+n,[{status:'発表警報・注意報はなし'}]));
const warning = row('VPWW59',[{code:'07',status:'発表'}], '2026-12-27T02:15:00Z');
const advisory = row('VPWW59',[{code:'16',status:'警報から注意報'}]);
const feed = (...rows) => weatherFeed([...rest,...rows],clock,directory,now);

test('latest R8 inventory replaces prior product, including downgrade and cancellation', () => {
  assert.equal(prefectures.length,47);
  for (const rows of [[warning,advisory],[advisory,warning,advisory]]) {
    const result = feed(...rows);
    assert.equal(result.complete,true);
    assert.equal(result.alerts.length,1);
    const [a] = result.alerts;
    assert.equal(a.prefecture,'Hokkaido');
    assert.equal(a.level,'advisory');
    assert.equal(a.event,'High Waves');
    assert.equal(a.issued,stamp);
    assert.equal(a.url,jma.links.weather);
  }
  const cleared = feed(row('VPWW59',[{code:'07',status:'解除'}]), warning);
  assert.equal(cleared.complete,true);
  assert.equal(cleared.alerts.length,0);
  assert.equal(feed(advisory,{...advisory,infoType:'取消'}).alerts.length,0);
});

test('missing sectors, malformed codes, stale, regressed and conflicting inventories fail closed', () => {
  assert.equal(feed().complete,false);
  assert.equal(feed(row('VPWW59',[{code:'07',status:'発表'},{code:'07',status:'解除'}])).complete,false);
  assert.equal(weatherFeed([...rest,warning],clock,directory,now,feed(advisory)).complete,false);
  assert.equal(feed(row('VPWW59',[{code:'22',status:'発表'}])).complete,false);
  assert.equal(feed(row('VPWW59',[{code:'07',status:'不明'}])).complete,false);
  assert.equal(feed(row('VPWW59',[{code:'07',status:'継続'}]),advisory).complete,false);
  for (const at of [now-1000,now+7200001]) {
    assert.equal(weatherFeed([...rest,warning],clock,directory,at).complete,false);
  }
  assert.equal(weatherFeed([...rest,warning],clock,directory,now,{weatherAsOf:'2026-12-27T02:30:00Z'}).complete,false);
});

test('weather coverage does not manufacture active or current alerts for missing, offline, old or expired data', () => {
  const snapshot = normalizeJmaFeeds(null,null,now,new Map(),null,feed(warning));
  assert.equal(jma.view(snapshot,now).alerts.length,1);
  assert.equal(jma.view(snapshot,now).state,'partial');
  assert.equal(jma.view(snapshot,now+7200001).alerts.length,0);
  assert.equal(jma.view({...snapshot,coverage:{}},now).alerts.length,0);
  snapshot.alerts[0].expires=stamp;
  assert.equal(jma.view(snapshot,now).alerts.length,0);
});

test('collector retries a torn map and preserves verified observations during a later weather outage', async () => {
  let count=0;
  const fetcher = async url => ({ok:true, json:async () => {
    if (url.endsWith('/map.json')) return [...rest,warning];
    if (url.endsWith('/map_time.json')) return count++ ? clock : {latestControlDatetime:'2026-12-27T02:20:26Z'};
    if (url.endsWith('/area.json')) return directory;
    if (url.includes('/quake/')) return [{eid:'1',rdt:stamp,at:stamp,ttl:'震源・震度情報'}];
    return [];
  }});
  const snap = await collectJma(fetcher,()=>now);
  assert.equal(count,2);
  assert.equal(jma.view(snap,now).state,'current');
  assert.equal(snap.alerts.length,1);
  const partial = await collectJma(url => url.includes('/warning/') ? {ok:false,status:404} : fetcher(url),()=>now+1000,snap);
  assert.equal(jma.view(partial,now+1000).state,'partial');
  assert.equal(partial.coverage.weather,false);
  assert.equal(partial.alerts.length,0);
  assert.equal(partial.reports[0].category,'observation');
  assert.equal(partial.reports[0].issued,stamp);
});
