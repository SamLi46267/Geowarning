import test from 'node:test';
import assert from 'node:assert/strict';
import reports from '../js/reports.js';
import bulletins from '../js/live-bulletins.js';
import regional from '../js/regional-feeds.js';

const now = Date.parse('2026-12-26T18:00:00Z');
const iso = delta => new Date(now + delta).toISOString();
globalThis.NDLiveBulletins = bulletins;

test('only revisions or cancellations can replace a notice, and only on taking effect', () => {
  const props = {status:'Actual', messageType:'Alert', event:'Test record', areaDesc:'Area',
    sent:iso(-2000), effective:iso(-2000), expires:iso(60000)};
  const link = {references:[{identifier:'item'}], sent:iso(-1000), effective:iso(-1000)};
  const features = [{id:'item'}, {id:'same-area',...link},
    {id:'update',...link,messageType:'Update',effective:iso(100)},
    {id:'cleared',...link,messageType:'Cancel',effective:iso(200),sent:iso(-500)}]
    .map(item => ({type:'Feature',properties:{...props, ...item}}));
  const feed = {...bulletins.readFeed({type:'FeatureCollection',features,updated:iso(-200)},now),checkedAt:now};
  const at = offset => reports.bulletin(feed.reports.get('item'),feed,now+offset);
  assert.equal(at(0).state,'valid');
  assert.equal(at(0).next,undefined);
  assert.equal(at(100).next.id,'update');
  assert.equal(at(100).state,'replaced');
  assert.equal(at(200).state,'cancelled');
  assert.equal(reports.bulletin(feed.reports.get('same-area'),feed,now+60000).state,'expired');
});

test('freshness ends at the provider deadline even when receipt was recent', async () => {
  const nowFn = () => now;
  const feed = await bulletins.loadBulletins('',new AbortController().signal, async () =>
    Response.json({type:'FeatureCollection',features:[],updated:iso(-1799000)}),nowFn);
  assert.equal(bulletins.status(feed,now).fresh,true);
  assert.equal(bulletins.status(feed,now).nextChange,now+1000);
  assert.equal(bulletins.status(feed,now+1000).fresh,false);
  assert.doesNotMatch(bulletins.summaryHtml([],bulletins.messages.en,false),/<dd>0/);
});

test('old, partial or duplicate live feed cannot displace a valid published snapshot', async () => {
  const one = {properties:{id:'n1',status:'Actual',messageType:'Alert',event:'Test',areaDesc:'Area',
    sent:iso(-10000),effective:iso(-10000),expires:iso(120000)}};
  const base = {type:'FeatureCollection',features:[],updated:iso(-1000)};
  for (const patch of [{updated:iso(-1800000)}, {updated:null}, {features:[one,one]}, {numberMatched:1},
    {pagination:{next:'second page'}}, {features:[{properties:{...one.properties,expires:iso(-20000)}}]}]) {
    const feed = await bulletins.loadBulletins('',new AbortController().signal,async url =>
      Response.json(url.startsWith('https:') ? {...base,...patch} : {...base,checkedAt:iso(-500),features:[one]}),()=>now);
    assert.equal(feed.published,true);
    assert.deepEqual(feed.rows.map(r => r.id),['n1']);
  }
});

test('regional snapshots cannot silently age into a checked zero', () => {
  const row = {id:'n1',event:'Test record',expires:iso(1000)};
  const europe = {source:'MeteoAlarm',alerts:[row],checkedAt:iso(-1000)};
  assert.equal(regional.regionalView('europe',europe,now).state,'current');
  assert.equal(regional.regionalView('europe',europe,now+1000).state,'partial');
  assert.equal(regional.regionalView('europe',europe,now+7200000).state,'outdated');
  assert.equal(regional.regionalView('europe',{...europe,source:'unknown'},now).state,'unavailable');
  assert.equal(regional.regionalView('europe',{...europe,checkedAt:null},now).state,'awaiting');
  const japan = {version:2,source:'JMA',coverage:{quake:true,tsunami:true},alerts:[],checkedAt:iso(-20000),
    reports:[{id:'eq',kind:'earthquake',event:'Earthquake Information',effective:iso(-40000)}]};
  const classified = regional.regionalView('japan',japan,now);
  assert.equal(classified.alerts.length,0);
  assert.equal(classified.reports[0].category,'observation');
});

test('nearby entries respect publisher, distance, and the antimeridian', () => {
  const row = {id:'1',source:'gdacs',type:'FL',lat:0,lon:179.8,at:now};
  const found = reports.nearby(row,[row,{...row,id:'2',source:'usgs'},
    {...row,id:'3',lon:0},{...row,id:'4',lon:-179.8},{...row,id:'5',lat:null}]);
  assert.deepEqual(found.map(r=>r.row.id),['4']);
  assert(Math.abs(found[0].km-44.48)<0.1);
});

test('recent download of an old earthquake publication is delayed', async () => {
  const {default:status} = await import('../js/gdacs-status.js');
  const feed = {earthquakes:[],fetchedAt:iso(-500),generatedAt:iso(-3600000)};
  assert.equal(status.quakeWindow(feed,now).fresh,false);
  assert.equal(status.quakeWindow({...feed,generatedAt:iso(-10000)},now).fresh,true);
  assert.equal(status.quakeWindow({...feed,generatedAt:'unknown'},now).fresh,false);
});
