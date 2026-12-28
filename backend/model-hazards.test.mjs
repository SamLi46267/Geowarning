import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import paths from '../js/model-hazards.js';
import outlook from '../js/disaster-outlook.js';

const H=3600000,D=24*H,now=Date.UTC(2026,11,28,6);
const sample=(key,rows,changes={},at=now,name,time)=>paths.sample(
  {version:1,feeds:{[key]:{checked:now,until:now+D,rows,...changes}}},key,at,name,time);
const record=(series,props={})=>({name:'Test area',lat:42,lon:4,series,issued:now-H,until:now+4*D,...props});

test('The Explorer bundle may arrive before the specialist outlook bundle',()=>{
  const window={};
  runInNewContext(readFileSync(new URL('../js/model-hazards.js',import.meta.url),'utf8'),{window});
  window.NDDisasterOutlook=outlook;
  const feed={checked:now,until:now+D,rows:[record([[now,14,7]])]};
  const result=window.NDModelHazards.sample({version:1,feeds:{river:feed}},'river',now);
  assert.deepEqual(result.v,[now,14,7]);
});

test('Specialty windows keep their own hazard horizon and never borrow the weather window',()=>{
  const river=sample('river',[record([[now,8,6]])]);
  assert.equal(river.end,now+D);
  assert.equal(river.v[2],6);
  assert.equal(sample('drought',[record([[now,-4]])]).end,now+7*D);
  const q=sample('quake',[record([[now-H,.42,now+2*D]])]);
  assert.deepEqual(q.v,[now-H,.42,now+2*D]);
  assert.equal(q.end,now+2*D);
  const storm=sample('cyclone',[record([[now+H,98,12,90],[now+2*H,102,13,94]])],{},now,'Test area',now+2*H);
  assert.deepEqual(storm.position,[13,94]);
  assert.equal(storm.end,null);
});

test('The selected location and forecast period agree with Predictions',()=>{
  const rows=[record([[now,11,17]]),record([[now,5,6],[now+D,14,18]],{name:'Second area'})];
  const trace=sample('river',rows,{},now,'Second area',now+D);
  assert.deepEqual(trace.rows,outlook.records('river',{rows,checked:now,until:now+D},now));
  assert.deepEqual(trace.v,[now+D,14,18]);
  assert.equal(trace.row.name,'Second area');
  const sameArea=[record([[now,.3,now+D]],{id:'first'}),record([[now,.2,now+D]],{id:'second'})];
  assert.equal(sample('quake',sameArea,{},now,'second').v[1],.2);
});

test('Missing, malformed or superseded data never appear as zero',()=>{
  for (const key of ['river','cyclone','quake','drought']) {
    assert.equal(paths.sample(null,key,now).v,undefined);
    assert.equal(paths.sample({version:2,feeds:{}},key,now).v,undefined);
    assert.equal(sample(key,[record([[now,null]])]).v,undefined);
    assert.equal(sample(key,[record([[now,1,now+D]])],{checked:now+6*60000}).checked,null);
  }
  const q=sample('quake',[record([[now,0,now+D]])]);
  assert.equal(q.v[1],0);
  assert.equal(sample('quake',[record([[now,.2,now+D]])],{},now+D).v,undefined);
  assert.equal(sample('cyclone',[record([[now,35,-12,4]])]).v,undefined);
});

test('Flow uses the selected monthly P95, including exact equality',()=>{
  for(const [rate,limit,delta,mark] of [[.15,.85,'-0.7','<'],[.85,.85,'0','='],[1.5,.85,'0.65','>']]) {
    const flow=sample('river',[record([[now,rate,limit]])]);
    const {steps,window}=paths.breakdown('river',flow,'en');
    assert.equal(steps[1][0],rate+' − '+limit+' = '+delta+' m³/s');
    assert.equal(steps[2][0],rate+' '+mark+' '+limit+' m³/s');
    assert.equal(window,'2026-12-28 06:00 – 2026-12-29 06:00 UTC');
  }
});

test('The weekly count uses only usable anomalies and keeps a zero anomaly neutral',()=>{
  const dry=sample('drought',[record([[now,-7.1],[now+7*D,0],[now+14*D,null],[now+21*D,4.9]])]);
  const {steps,window}=paths.breakdown('drought',dry,'en');
  assert.deepEqual(steps.map(a=>a[0]),['-7.1 · 0 · +4.9 mm','1 + 0 + 0 = 1','1 / 3']);
  assert.equal(window,'2026-12-28 06:00 – 2027-01-25 06:00 UTC');
});

test('IFS lead times cross midnight while coordinates and wind remain direct outputs',()=>{
  const cyclone=sample('cyclone',[record([[now+23*H,76,-8.2,45.3]])]);
  const {steps,window}=paths.breakdown('cyclone',cyclone,'en');
  assert.equal(steps[1][0],'2026-12-29 05:00 − 2026-12-28 05:00 = 24 h');
  assert.equal(steps[2][0],'-8.2°, 45.3° · 76 km/h');
  assert.equal(window,'2026-12-29 05:00 UTC');
});

test('USGS intervals sharing a start retain the selected end and its probability',()=>{
  const row=record([[now,.1,now+D],[now,.7,now+7*D]]);
  const feeds={quake:{checked:now,until:now+D,rows:[row]}};
  const q=paths.sample({version:1,feeds},'quake',now,null,now,now+7*D);
  assert.equal(q.end,now+7*D);
  assert.equal(paths.breakdown('quake',q,'en').steps[2][0],'70%');
});

test('USGS percentages preserve the original interval and tiny nonzero probabilities',()=>{
  for(const [p,display] of [[0,'0%'],[.000001,'0.0001%'],[.477,'47.7%'],[1,'100%']]) {
    const q=sample('quake',[record([[now-H,p,now+D]])]);
    const {steps,window}=paths.breakdown('quake',q,'en');
    assert.equal(steps[0][0],String(p));
    assert.equal(steps[2][0],display);
    assert.equal(window,'2026-12-28 05:00 – 2026-12-29 06:00 UTC');
  }
});

test('Explanations are localized for all four products and absent for missing data',()=>{
  const rows={river:[[now,1,2]],drought:[[now,3]],quake:[[now,.1,now+D]],cyclone:[[now+H,50,20,30]]};
  for(const [key,series] of Object.entries(rows)) {
    for (const lang of ['en','zh','es','fr','it','ja']) {
      const data=sample(key,[record(series)]);
      assert.equal(paths.breakdown(key,data,lang).steps.every(([value,caption])=>value && !!caption),true);
      assert.equal(paths.breakdown(key,sample(key,[]),lang),null);
      assert.equal(paths.breakdown(key,sample(key,[record(series)],{until:now}),lang),null);
    }
  }
});

test('An old snapshot retains its original retrieval time and is marked stale',()=>{
  const rows=[record([[now,.12,now+2*D]])];
  const expired=sample('quake',rows,{},now+13*H);
  assert.equal(expired.stale,true);
  assert.equal(expired.checked,now);
  assert.equal(expired.row,undefined);
  assert.equal(sample('river',[record([[now,8,6]])],{until:now}).stale,true);
});
