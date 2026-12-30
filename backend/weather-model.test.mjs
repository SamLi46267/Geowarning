import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import core from '../js/weather-model.js';
import {collect,save} from './weather-outlook.mjs';

const file=name=>JSON.parse(readFileSync(new URL('../public-data/weather-'+name+'.json',import.meta.url)));
const bundle=file('model');
const sample=file('outlook');
const example=sample.points[0];
const time=Date.UTC(2026,4,1,5);
const p={id:'cn:110100',lat:39.905,lon:116.405};

function fixture(point=p,n=24,start=time) {
  const hourly={time:Array.from({length:n},(_,i)=>start/1000+(i+1)*3600)};
  const hourly_units={time:'unixtime'};
  for(const [i,field] of core.fields.entries()) {
    hourly_units[field]=core.units[i%5];
    hourly[field]=Array(n).fill([10,1,30,300,72,8,2,60,200,45][i]);
  }
  return {latitude:point.lat,longitude:point.lon,utc_offset_seconds:0,hourly,hourly_units};
}

test('fixed UTC window aligns with the hourly forecast, without place names or IDs in the request',()=>{
  assert.equal(core.startAt(time+core.hour-1),time);
  const url=new URL(core.endpoint([p],time));
  assert.equal(url.hostname,'previous-runs-api.open-meteo.com');
  assert.equal(url.searchParams.get('start_hour'),'2026-05-01T06:00');
  assert.equal(url.searchParams.get('end_hour'),'2026-05-02T05:00');
  assert.equal(url.searchParams.get('models'),'gfs_global');
  assert.equal(url.searchParams.has('id'),false);
  assert.throws(()=>core.endpoint([{...p,lat:91}],time));
});

test('feature calculation uses older forecasts in the second half, preserving disagreement',()=>{
  const f=fixture(), [x]=core.extract(f,p,time);
  assert.equal(x.length,17);
  assert.deepEqual(x.slice(1,4),[60,10,-8]);
  assert.deepEqual(x.slice(6,8),[24,45]);
  assert.deepEqual(x.slice(-2),[30,2]);
  assert.ok(Math.abs(x[0]-Math.log1p(36))<1e-9);
  f.hourly[core.fields[1]][14]=100;
  assert.deepEqual(core.extract(f,p,time)[0],x);
});

test('missing, shifted and non-physical data never imply low risk',()=>{
  for(const damage of [
    d=>d.hourly.time.splice(7,1),d=>d.hourly.time[2]++,d=>d.hourly_units.time='iso8601',
    d=>d.hourly_units[core.fields[1]]='cm',d=>d.hourly[core.fields[0]][0]=null,
    d=>d.hourly[core.fields[2]][8]=-1,d=>d.hourly[core.fields[4]][5]=101,
    d=>d.utc_offset_seconds=3600,d=>d.latitude+=1,d=>d.longitude=NaN
  ]) {
    const d=fixture();damage(d);
    assert.throws(()=>core.extract(d,p,time));
  }
  assert.throws(()=>core.predict(bundle,Array(17).fill(null)));
  const bad=example.x[0].slice();bad[1]=-5;
  assert.throws(()=>core.predict(bundle,bad));
});

test('an exact place match and an unexpired issued hour are required',()=>{
  assert.deepEqual(core.snapshot(sample,example,sample.at).x,example.x[0]);
  assert.equal(core.snapshot(sample,{...example,lat:example.lat+.001},sample.at),null);
  assert.equal(core.snapshot(sample,{...example,id:'unknown'},sample.at),null);
  assert.equal(core.snapshot(sample,example,sample.at-70000),null);
  assert.equal(core.snapshot(sample,example,sample.start+6*core.hour),null);
  assert.equal(core.snapshot({...sample,model:'obsolete'},example,sample.at),null);
  const changed=structuredClone(sample);
  changed.points[0].x[0][3]=NaN;
  assert.equal(core.snapshot(changed,example,sample.at),null);
});

test('every reference snapshot scores all six hours without including a warning model',()=>{
  assert.equal(new Set(sample.points.map(row=>row.id)).size,sample.points.length);
  for(const row of sample.points) {
    for(let i=0;i<6;i++) {
      const point=core.snapshot(sample,row,sample.at+i*core.hour);
      const scores=core.predict(bundle,point.x);
      assert.deepEqual(Object.keys(scores),core.keys);
      assert.ok(Object.values(scores).every(n=>n===null || (Number.isFinite(n) && n>0 && n<1)));
    }
  }
  assert.throws(()=>core.predict({...bundle,models:{...bundle.models,TO:{}}},example.x[0]));
});

test('failed release criteria, extreme extrapolation and unknown regions are withheld',()=>{
  const changed=structuredClone(bundle);
  changed.results.precip.ece=.051;
  changed.results.gust.skillCI=[-.05,.29];
  changed.results.cold.spatial.events=19;
  changed.results.heat.released=false;
  assert.deepEqual(Object.values(core.predict(changed,example.x[0])),[null,null,null,null]);
  const polar=example.x[0].slice();polar[12]=70;
  assert.deepEqual(Object.values(core.predict(bundle,polar)),[null,null,null,null]);
  assert.ok([60,0,-60].every(core.supportedLatitude));
  assert.ok(![60.01,-60.01,null,NaN].some(core.supportedLatitude));
  const gust=example.x[0].slice();gust[1]=300;
  assert.equal(core.predict(bundle,gust).gust,null);
});

test('corrupted model schema, coefficients and tree pointers cannot produce a result',()=>{
  assert.throws(()=>core.predict({...bundle,features:[...bundle.features].reverse()},example.x[0]));
  const changed=structuredClone(bundle);
  changed.models.heat.parts[0].trees[0][0]=[0,0,0,1];
  assert.throws(()=>core.predict(changed,example.x[0]));
  const broken=structuredClone(bundle);
  broken.models.cold.parts[0].weights[1]=null;
  assert.throws(()=>core.predict(broken,example.x[0]));
});

test('partial, interrupted and reordered multi-point forecasts fail closed',async()=>{
  const next={...p,id:'nearby',lat:p.lat+.02};
  const run=request=>collect([p,next],{request,now:()=>time});
  const a=fixture(p,29),b={...fixture(next,29),location_id:1};
  assert.equal((await run(async()=>Response.json([a,b]))).points.length,2);
  await assert.rejects(run(async()=>Response.json([a])));
  await assert.rejects(run(async()=>Response.json([b,a])));
  await assert.rejects(run(async()=>new Response('Unavailable',{status:503})));
  await assert.rejects(run(async()=>{throw Error('Interrupted');}));
  let now=time;
  await assert.rejects(collect([p],{request:async()=>Response.json(a),now:()=>{now+=core.hour;return now-core.hour;}}));
});

test('newer public snapshot survives delayed completion',context=>{
  const root=mkdtempSync(path.join(os.tmpdir(),'gw-model-'));
  context.after(()=>rmSync(root,{recursive:true,force:true}));
  const dest=path.join(root,'snap.json');
  save(bundle,sample,dest);
  const previous=readFileSync(dest,'utf8');
  const prior={...sample,at:sample.at-core.hour,start:sample.start-core.hour};
  assert.throws(()=>save(bundle,prior,dest),/newer/);
  assert.equal(readFileSync(dest,'utf8'),previous);
});

test('all reference replays agree with the fixed test periods and local outcomes',()=>{
  const data=file('history');
  const tested=new Set(bundle.results.precip.places);
  assert.equal(tested.size,26);
  assert.deepEqual(new Set(data.points.map(p=>p.id)),tested);
  for(const point of sample.points) {
    if(!tested.has(point.id)) {
      assert.throws(()=>core.replay(data,bundle,point,'precip'));
      continue;
    }
    tested.delete(point.id);
    for(const k of core.keys) {
      const rows=core.replay(data,bundle,point,k);
      assert.equal(rows[0].time,Date.UTC(2026,0,1));
      assert.equal(rows.at(-1).time,Date.UTC(2026,10,29));
      assert.ok(rows.every(r=>r.probability===null || (r.probability>=0 && r.probability<=1)));
    }
  }
  assert.equal(tested.size,0);
  const damaged=structuredClone(data);
  const row=damaged.points.find(r=>r.id===example.id);
  assert.throws(()=>core.replay({...data,weightsDigest:'old'},bundle,example,'gust'));
  assert.throws(()=>core.replay(data,bundle,{...example,lat:8},'gust'));
  assert.throws(()=>core.replay(data,bundle,example,'SV'));
  row.days[1][0]=row.days[0][0];
  assert.throws(()=>core.replay(damaged,bundle,example,'gust'));
});
