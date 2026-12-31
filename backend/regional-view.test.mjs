import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import regional from '../js/regional-feeds.js';

const now = Date.UTC(2026,11,27);
const stamp = offset => new Date(now + offset).toISOString();
const alert = {country:'Austria',id:'a',event:'Wind',effective:stamp(-1000),expires:stamp(120000)};
const snapshot = {source:'MeteoAlarm',version:2,checkedAt:stamp(0),
  countries:[{name:'Austria',ok:true,checkedAt:stamp(-1)},{name:'Italy',ok:false,checkedAt:stamp(-3600000)}],
  alerts:[alert,{...alert,id:'b',country:'Italy'},{...alert,id:'c',effective:stamp(5000)}]};
const view = (data,offset=0) => regional.regionalView('europe',data,now+offset);

test('failed countries and future bulletins remain accessible outside current totals',()=>{
  const result = view(snapshot);
  assert.equal(result.state,'partial');
  assert.deepEqual(result.alerts.map(a=>a.id),['a']);
  assert.deepEqual(result.reports.map(a=>a.category),['retained','upcoming']);
  assert.deepEqual(view(snapshot,5000).alerts.map(a=>a.id),['a','c']);
  assert.equal(view(snapshot,120000).alerts.length,0);
  assert.equal(view(snapshot,7200001).state,'outdated');
  assert.equal(view({...snapshot,countries:[]}).state,'unavailable');
  assert.equal(view({...snapshot,alerts:[{...alert,expires:null}]}).state,'partial');
});

test('complete Europe snapshots above the former display limit are still current',()=>{
  const data={...snapshot,countries:snapshot.countries.slice(0,1),
    alerts:Array.from({length:301},(_,i)=>({...alert,id:'a'+i}))};
  assert.equal(view(data).state,'current');
  assert.equal(view(data).alerts.length,301);
  assert.equal(view({...data,alerts:[]}).state,'current');
  assert.equal(view({...data,alerts:[],countries:snapshot.countries}).state,'partial');
});


function previewClient(origin='https://samli46267.github.io',pathname='/Geowarning-preview/') {
  const window = {location:{origin,pathname}};
  const requests = [];
  const client = {local:null,remote:null,requests};
  async function fetch(url,options) {
    requests.push({url,options});
    const data = url.startsWith('https:') ? client.remote : client.local;
    if (!data) throw Error('Simulated network outage');
    return {status:200,json:async()=>data};
  }
  runInNewContext(readFileSync(new URL('../js/regional-feeds.js',import.meta.url),'utf8'),
    {window,fetch,setTimeout,clearTimeout,AbortController});
  client.api = window.NDRegionalFeeds;
  return client;
}

function publication(offset=0) {
  const checkedAt = new Date(Date.now()+offset).toISOString();
  const countries = Array.from({length:39},(_,i)=>({
    name:'Country '+i,code:String.fromCharCode(65+Math.floor(i/26),65+i%26),ok:true,checkedAt
  }));
  return {source:'MeteoAlarm',version:2,checkedAt,countries,alerts:[]};
}

test('preview shares one current publication and never regresses to older or broken data',async()=>{
  const c = previewClient();
  c.local = publication(-3*3600000);
  const fresh = c.remote = publication(-1000);
  const [a,b] = await Promise.all([c.api.loadSnapshot('europe'),c.api.loadSnapshot('europe')]);
  assert.equal(a,fresh);
  assert.equal(a,b);
  assert.equal(c.requests.length,2);
  assert.equal(c.requests[1].url,'https://raw.githubusercontent.com/SamLi46267/Geowarning/main/public-data/europe-alerts.json');
  assert.equal(c.requests[1].options.credentials,'omit');
  assert.equal(await c.api.loadSnapshot('europe'),fresh);
  assert.equal(c.requests.length,2);
  for (c.remote of [c.local, null, publication(3600000), {...publication(),source:'JMA'},
    {...publication(),countries:fresh.countries.slice(1)}, {...publication(),alerts:[{id:'invalid'}]}]) {
    assert.equal(await c.api.loadSnapshot('europe',true),fresh);
  }
  const partial = c.remote = publication();
  partial.countries[0].ok = false;
  assert.equal(await c.api.loadSnapshot('europe',true),partial);
  assert.equal(c.api.regionalView('europe',partial).state,'partial');
});

test('preview outage preserves the original check time and never promotes stale coverage to zero',async()=>{
  const c = previewClient();
  c.local = publication(-3*3600000);
  const data = await c.api.loadSnapshot('europe');
  assert.equal(data.checkedAt,c.local.checkedAt);
  const view = c.api.regionalView('europe',data);
  assert.equal(view.state,'outdated');
  assert.equal(view.countries.get('Country 1').fresh,false);
  c.remote = publication();
  assert.equal(await c.api.loadSnapshot('europe',true),c.remote);
});

test('production and unrelated Pages sites keep same-origin snapshots and the preview only accepts known regions',async()=>{
  for (const c of [previewClient('https://geowarning.cn','/'),previewClient(undefined,'/other/')]) {
    c.local = publication();
    assert.equal(await c.api.loadSnapshot('europe'),c.local);
    assert.deepEqual(c.requests.map(req=>req.url),['public-data/europe-alerts.json']);
    const initial = c.local;
    c.local = publication();
    assert.equal(await c.api.loadSnapshot('europe'), initial);
    assert.equal(await c.api.loadSnapshot('europe',true), c.local);
    assert.equal(c.requests.length, 2);
  }
  const c = previewClient();
  assert.equal(await c.api.loadSnapshot('../other'),null);
  assert.equal(c.requests.length,0);
});
