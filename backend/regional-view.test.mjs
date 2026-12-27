import test from 'node:test';
import assert from 'node:assert/strict';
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
