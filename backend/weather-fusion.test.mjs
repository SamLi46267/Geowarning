import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import core from '../js/weather-model.js';
import fusion from '../js/weather-fusion.js';
import storms from '../js/weather-storms.js';
import {collect,save} from './weather-fusion-live.mjs';

const read=k=>JSON.parse(readFileSync(new URL('../public-data/weather-'+k+'.json',import.meta.url)));
const model=read('model'), mix=read('fusion');
const p={id:'us:NC',lat:35.22,lon:-80.39};
const now=Date.UTC(2026,11,27,13);

function fixture(n=24) {
  const hourly={time:Array.from({length:n},(_,i)=>now/1000+(i+1)*3600)};
  const hourly_units={time:'unixtime'};
  for(const provider of Object.values(fusion.providers)) for(const d of [1,2])
    for(const [v,unit,value] of [['temperature_2m','°C',10*d],['precipitation','mm',d],['wind_gusts_10m','km/h',d*30]]) {
      const key=v+'_previous_day'+d+'_'+provider;
      hourly[key]=Array(n).fill(value);
      hourly_units[key]=unit;
    }
  return {latitude:p.lat,longitude:p.lon,utc_offset_seconds:0,hourly,hourly_units};
}

test('six eligible global sources share one UTC request with fixed leads and no private identifier',()=>{
  const url=new URL(fusion.endpoint([p],now));
  assert.equal(url.hostname,'previous-runs-api.open-meteo.com');
  assert.equal(url.searchParams.get('start_hour'),'2026-12-27T14:00');
  assert.equal(url.searchParams.get('end_hour'),'2026-12-28T13:00');
  assert.equal(url.searchParams.get('models').split(',').length,6);
  assert.doesNotMatch(url.href,/weathernext|us%3ANC/i);
  const doc=fixture();
  doc.hourly.temperature_2m_previous_day1_icon_global[12]=55;
  const [values]=fusion.extract(doc,p,now);
  assert.deepEqual(values.icon,[36,60,20,10]);
  assert.deepEqual(values.aifs,[36,null,20,10]);
  assert.throws(()=>fusion.endpoint([{...p,lon:181}],now));
  assert.throws(()=>fusion.extract({...doc,latitude:50},p,now));
  assert.throws(()=>fusion.extract({...doc,utc_offset_seconds:8},p,now));
  doc.hourly.time[2]+=3600;
  assert.throws(()=>fusion.extract(doc,p,now));
});

test('a missing model, bad unit or missing hour never becomes zero or affects unrelated variables',()=>{
  const d=fixture();
  d.hourly.precipitation_previous_day2_ecmwf_ifs025[12]=null;
  d.hourly_units.wind_gusts_10m_previous_day1_cma_grapes_global='m/s';
  d.hourly.temperature_2m_previous_day1_gem_global[0]='32';
  const [values]=fusion.extract(d,p,now);
  assert.deepEqual(values.ifs,[null,null,20,10]);
  assert.deepEqual(values.cma,[36,null,20,10]);
  assert.deepEqual(values.gem,[36,60,null,null]);
  for(const [i,k] of core.keys.entries())
    assert.equal(fusion.calculate(mix.results[k],i,.2,values),null);
});

test('a comparison requires qualified bounds, coverage and skill on unseen sites',()=>{
  assert.equal(fusion.validate(mix,model),mix);
  assert.throws(()=>fusion.validate({...mix,baseDigest:'bad'},model));
  for(const [i,k] of core.keys.entries()) {
    const r=mix.results[k];
    assert.equal(fusion.qualified(r,i),r.released);
    for(const bad of [{ci:[-.001,.25]},{eligible:2*r.n},{events:39},{ece:.9},
         {unseen:{...r.unseen,skill:-.1}},{weights:[0,1]},{group:['aifs']},{released:false}])
      assert.equal(fusion.qualified({...r,...bad},i),false);
  }
});

test('prior is retained with missing values, failed gates, stale inputs and mismatched runs',()=>{
  const doc=read('outlook'),live=read('fusion-live'),at=Math.max(doc.at,live.at);
  const input=core.snapshot(doc,p,at), extra=fusion.snapshot(live,p,at);
  assert.ok(input && extra);
  const original=core.predict(model,input.x);
  const result=fusion.predict(mix,model,input,extra);
  for(const [i,k] of core.keys.entries()) {
    const active=mix.results[k].released && original[k]!=null;
    assert.equal(!!result.used[k],active);
    assert.ok(result.probabilities[k]==null || result.probabilities[k]>=0 && result.probabilities[k]<=1);
    if(!active) assert.equal(result.probabilities[k],original[k]);
    const missing=structuredClone(extra);
    missing.values[fusion.groups[i][0]][i]=null;
    assert.equal(fusion.predict(mix,model,input,missing).probabilities[k],original[k]);
  }
  assert.deepEqual(fusion.predict(mix,model,input,{...extra,start:input.start+core.hour}).probabilities,original);
  assert.deepEqual(fusion.predict({...mix,baseDigest:'bad'},model,input,extra).probabilities,original);
  assert.equal(fusion.snapshot(live,p,live.start+6*core.hour),null);
  assert.equal(fusion.snapshot(live,{...p,lon:p.lon+.01},at),null);
  assert.equal(fusion.snapshot({...live,points:live.points.concat(live.points)},p,at),null);
});

test('incomplete and out-of-order batches cannot replace a successful snapshot',async context=>{
  const folder=mkdtempSync(join(tmpdir(),'mix-'));
  context.after(()=>rmSync(folder,{recursive:true,force:true}));
  const path=join(folder,'points.json');
  const fetch=async()=>({status:200,json:async()=>fixture(29)});
  const data=await collect([p],{now:()=>now,request:fetch});
  save(data,path);
  const bytes=readFileSync(path);
  assert.throws(()=>save(data,path));
  const copy=structuredClone(data);
  copy.at+=1000;
  copy.points[0].values[5].ifs[0]=null;
  assert.throws(()=>save(copy,path));
  await assert.rejects(collect([p],{request:async()=>({status:503})}));
  await assert.rejects(collect([p],{now:()=>now,request:async()=>({status:200,json:async()=>({...fixture(29),location_id:1})})}));
  assert.deepEqual(readFileSync(path),bytes);
});

test('ECMWF probabilities have their own period, exact grid and expiration',()=>{
  const doc=read('ecmwf');
  for(const point of doc.points) {
    assert.ok(fusion.native(doc,point,doc.at));
    assert.equal(fusion.native(doc,point,doc.start+12*core.hour),null);
  }
  assert.equal(fusion.native({...doc,product:'tpg10'},p,doc.at),null);
  assert.equal(fusion.native({...doc,models:doc.models.slice().reverse()},p,doc.at),null);
  assert.equal(fusion.native({...doc,cycle:doc.start},p,doc.at),null);
  assert.equal(fusion.native(doc,{...p,id:'none'},doc.at),null);
});

test('ProbSevere picks actual storm footprints, respects holes, reports unknown and expires after ten minutes',()=>{
  const ring=[[-82,34],[-79,34],[-79,36],[-82,36],[-82,34]];
  const item={geometry:{type:'Polygon',coordinates:[ring]},models:{probsevere:{PROB:'35'},probhail:{PROB:'30'},
    probwind:{PROB:'10'},probtor:{PROB:'0'}}};
  const data={features:[item],at:now};
  assert.deepEqual(storms.select(data,p,now),[[35,30,10,0]]);
  assert.deepEqual(storms.select(data,{lat:40,lon:-80},now),[]);
  assert.throws(()=>storms.select(data,p,now+10*60000));
  item.geometry.coordinates.push(ring);
  assert.deepEqual(storms.select(data,p,now),[]);
  item.geometry.coordinates.pop();
  item.models.probsevere.PROB=null;
  assert.throws(()=>storms.select(data,p,now));
  const key='ProbSevere/20261227/MRMS_PROBSEVERE_20261227_130000.json';
  const xml='<Key>'+key+'</Key><Key>ProbSevere/20261227/MRMS_PROBSEVERE_20261227_130500.json</Key>';
  assert.deepEqual(storms.newest(xml,now),{key,at:now});
  assert.equal(storms.newest(xml,now+20*60000),null);
  assert.equal(storms.newest('<Key>../unexpected</Key>',now),null);
});

test('supplementary models and native ensemble windows cannot enter the trained combination',()=>{
  const refs=read('guidance');
  assert.equal(refs.points.length,4);
  assert.equal(fusion.snapshot(refs,p,refs.at),null);
  const extra=fusion.snapshot(refs,p,refs.at,true);
  assert.ok(extra.values.gsm[1]===null && Number.isFinite(extra.values.gsm[0]));
  assert.ok(!fusion.snapshot(read('fusion-live'),p,refs.at,true));
  const url=new URL(fusion.endpoint([p],now,1,true));
  assert.equal(url.searchParams.get('models').split(',').length,5);
  assert.match(url.searchParams.get('models'),/jma_gsm/);
  const input=core.snapshot(read('outlook'),p,refs.at);
  assert.deepEqual(fusion.predict(mix,model,input,extra).probabilities,core.predict(model,input.x));
});

test('every combined replay entry has a matching, eligible original forecast on a verification day',()=>{
  const replay=read('fusion-replay'),previous=read('history');
  assert.equal(replay.baseDigest,model.weightsDigest);
  assert.equal(replay.sourceDigest,mix.sourceDigest);
  const counts=core.keys.map(()=>0);
  for(const site of previous.points) {
    const compare=replay.points[site.id];
    assert.equal(compare.lat,site.lat);
    assert.equal(compare.lon,site.lon);
    const prior=new Map(site.days.map(([day,values])=>[day,values]));
    for(const [day,prob] of Object.entries(compare.days)) {
      assert.ok(prior.has(Number(day)));
      prob.forEach((v,i)=>{
        if(v===null) return;
        assert.ok(Number.isInteger(v) && v>=0 && v<=10000);
        assert.ok(day>=212 && day<=332 || i===3 && day>=22 && day<=40);
        assert.notEqual(prior.get(Number(day))[i],null);
        counts[i]++;
      });
    }
  }
  assert.deepEqual(counts,core.keys.map(k=>mix.results[k].released?mix.results[k].n:0));
});
