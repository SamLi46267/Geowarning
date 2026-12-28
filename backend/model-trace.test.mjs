import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import trace from '../js/model-trace.js';
import core from '../js/weather-model.js';
import fusion from '../js/weather-fusion.js';

const read=name=>JSON.parse(readFileSync(new URL('../public-data/weather-'+name+'.json',import.meta.url)));
const [history,replay,bundle,mix]=['history','fusion-replay','model','fusion'].map(read);
const archive=trace.archive(history,replay,bundle,mix);
const id='world:tokyo', day='2026-08-11';
const tokyo=archive.get(id,'precip',day);

test('Tokyo replay pairs the saved original, combination, GFS total and ERA5 result',()=>{
  assert.equal(archive.places.find(p=>p.id===id).name,'Tokyo');
  assert.equal(tokyo.start,Date.UTC(2026,7,11));
  assert.deepEqual([tokyo.original,tokyo.combined,tokyo.gfs,tokyo.era],[.2234,.6685,15.9,36.3]);
  assert.equal(tokyo.values,null);
  assert.equal(tokyo.n,bundle.results.precip.n);
  assert.equal(tokyo.skill,bundle.results.precip.skill);
  assert.deepEqual(tokyo.inputs,fusion.groups[0]);
  assert.deepEqual(tokyo.weights,mix.results.precip.weights);
  const counterexample=archive.get(id,'precip','2026-09-25');
  assert.ok(counterexample.combined>counterexample.original && counterexample.era<25);
});

test('all four conditions reproduce the published base and paired evaluation sample counts',()=>{
  for(const key of core.keys) {
    let samples=0, paired=0;
    for(const p of archive.places) {
      const days=archive.days(p.id,key);
      assert.equal(days.length,bundle.results[key].local[p.id].n);
      samples+=days.length;
      for(const iso of days) {
        const t=archive.get(p.id,key,iso);
        if(t.combined!==null) {
          assert.notEqual(t.original,null);
          paired++;
        }
      }
    }
    assert.equal(samples,bundle.results[key].n);
    assert.equal(paired,mix.results[key].n);
  }
});

test('invalid archive metadata, unknown locations, dates and invalid keys never yield a score',()=>{
  assert.deepEqual(archive.days('world:unknown','heat'),[]);
  assert.equal(archive.get(id,'heat','2026-02-29'),null);
  assert.equal(archive.get(id,'hail',day),null);
  const point=history.points.find(p=>p.id===id);
  for(const edit of [{sourceDigest:'old'},{weightsDigest:'bad'},{start:history.start+1},
    {points:[point,point]}, {points:[{...point,days:point.days.slice(1)}]}]) {
    assert.equal(trace.archive({...history,...edit},replay,bundle,mix).get(id,'precip',day),null);
  }
});

test('invalid combinations leave only the original probability and never invent a paired value',()=>{
  const point=replay.points[id];
  const broken=structuredClone(mix);
  broken.results.precip.skill=-1;
  const wrongDay={...point.days,222:[10001,0,0,0]};
  for(const [other,model] of [[null,mix],[{...replay,baseDigest:'old'},mix],
    [{...replay,sourceDigest:'old'},mix],[replay,broken],
    [{...replay,points:{[id]:{...point,lon:100}}},mix],
    [{...replay,points:{[id]:{...point,days:wrongDay}}},mix]]) {
    const t=trace.archive(history,other,bundle,model).get(id,'precip',day);
    assert.equal(t.combined,null);
    assert.deepEqual(trace.simulate(t,{rain:90}),{value:tokyo.original,reason:'unpaired',combined:false});
  }
  const jan=archive.get(id,'precip','2026-01-01');
  assert.equal(jan.combined,null);
  assert.equal(archive.get(id,'cold',day).combined,0);
  assert.equal(trace.simulate(archive.get(id,'cold',day)).value,0);
});

test('What If follows required input groups, including zero-weight members',()=>{
  assert.deepEqual(trace.simulate(tokyo),{value:.6685,combined:true,reason:''});
  for(const provider of tokyo.inputs) assert.equal(trace.simulate(tokyo,{disabled:[provider]}).value,.2234);
  const gust=archive.get(id,'gust',day);
  assert.equal(trace.simulate(gust,{disabled:['aifs']}).value,gust.combined);
  assert.equal(trace.simulate(gust,{disabled:['icon']}).value,gust.original);
  assert.equal(trace.simulate(tokyo,{noGfs:true}).value,null);
  assert.equal(trace.simulate(tokyo,{delay:true}).value,tokyo.original);
  assert.equal(trace.simulate(tokyo,{noFusion:true}).value,tokyo.original);
});

test('a uniform rain assumption recomputes the production formula without altering archive values',()=>{
  const before=structuredClone(tokyo);
  for(const rain of [0,25,75]) {
    const values=Object.fromEntries(tokyo.inputs.map(k=>[k,[rain,null,null,null]]));
    const simulated=trace.simulate(tokyo,{rain});
    assert.equal(simulated.value,fusion.calculate(mix.results.precip,0,tokyo.original,values));
    assert.equal(simulated.reason,'rain');
  }
  for(const rain of [-1,Infinity,'25',NaN,24001]) assert.equal(trace.simulate(tokyo,{rain}).value,null);
  assert.deepEqual(tokyo,before);
});

function snapshot() {
  const now=Date.UTC(2026,7,11,15,10), start=core.startAt(now);
  const rows=[12,1,25,20,60,14,.5,20,15,75].map(n=>Array(24).fill(n));
  const input={start,at:now,x:core.transform(rows,35.69,start)};
  const values=Object.fromEntries(Object.keys(fusion.providers).map(k=>[k,[30,25,14,12]]));
  const extra={start,at:now,values};
  return {bundle,mix,now,input,extra};
}

test('live traces match the production calculation and expose only eligible provider values',()=>{
  const data=snapshot();
  const out=fusion.predict(mix,bundle,data.input,data.extra);
  for(const [i,key] of core.keys.entries()) {
    const t=trace.live(data,key);
    assert.equal(t.original,out.original[key]);
    assert.equal(t.combined,out.probabilities[key]);
    assert.deepEqual(Object.keys(t.values),fusion.groups[i]);
    assert.equal(t.values.icon,data.extra.values.icon[i]);
    assert.ok(Math.abs(t.gfs-[18,25,14,12][i])<1e-6);
    assert.equal(t.era,null);
  }
});

test('stale, mismatched or unqualified guidance cannot replace a valid live base',()=>{
  const data=snapshot();
  const original=core.predict(bundle,data.input.x).precip;
  const partial=structuredClone(data.extra);
  partial.values.ifs[0]=null;
  for(const extra of [null,partial,{...data.extra,start:data.extra.start-core.hour},
    {...data.extra,at:data.now-6*core.hour},{...data.extra,at:data.now+60001}]) {
    const t=trace.live({...data,extra},'precip');
    assert.equal(t.original,original);
    assert.equal(t.combined,null);
    assert.equal(t.values,null);
  }
});

test('unknown, unsupported or expired GFS inputs cannot create any probability',()=>{
  const data=snapshot();
  const polar=structuredClone(data.input);
  polar.x[12]=76;
  for(const input of [null,polar,{...data.input,x:[0]},
    {...data.input,at:data.now-6*core.hour},{...data.input,start:data.input.start-core.hour}]) {
    const t=trace.live({...data,input},'precip');
    assert.equal(t.original,null);
    assert.equal(t.combined,null);
    assert.equal(trace.simulate(t,{rain:100}).value,null);
  }
});

const example=read('example');
const worked=key=>trace.example(example,bundle,mix,key);

test('Baghdad inputs at the archived instant yield the same 61.56% as ordinary inference',()=>{
  const {at,point}=example;
  const input=core.snapshot(example.outlook,point,at);
  const extra=fusion.snapshot(example.extra,point,at);
  const production=fusion.predict(mix,bundle,input,extra);
  for(const key of core.keys) {
    const inspect={key};
    assert.deepEqual(fusion.predict(mix,bundle,input,extra,inspect),production);
    const t=worked(key);
    assert.deepEqual(t.calculation,inspect);
    assert.equal(t.source,'example');
    assert.equal(t.original,production.original[key]);
    assert.equal(t.combined,production.probabilities[key]);
    assert.equal(t.start,input.start);
    assert.equal(t.at,input.at);
    assert.equal(t.extraAt,extra.at);
    assert.deepEqual(t.x,input.x);
    assert.deepEqual(t.grid,input.grid);
    assert.deepEqual(t.support,bundle.models[key].support);
  }
  const gust=worked('gust');
  assert.equal(gust.original,0.36647680884861633);
  assert.equal(gust.combined,0.6155743855233128);
  assert.equal((100*gust.combined).toFixed(2),'61.56');
  assert.deepEqual(gust.values,{icon:62.3,gem:71.6,cma:68.4});
});

test('term contributions and all 75 decision paths reproduce the full-precision calibrated scores',()=>{
  for(const key of core.keys) {
    const {calculation:c,x}=worked(key);
    assert.equal(c.parts.length,bundle.models[key].parts.length);
    for(const [i,part] of c.parts.entries()) {
      const spec=bundle.models[key].parts[i];
      let raw=spec.bias;
      if(spec.weights) {
        assert.equal(part.type,'linear');
        assert.equal(part.terms.length,17);
        for(const [index,term] of part.terms.entries()) {
          assert.equal(term.index,index);
          assert.equal(term.name,core.features[index]);
          assert.equal(term.value,x[index]);
          assert.equal(term.weight,spec.weights[index]);
          assert.equal(term.contribution,x[index]*term.weight);
          raw+=term.contribution;
        }
      } else {
        assert.equal(part.type,'trees');
        assert.equal(part.trees.length,75);
        for(const [index,tree] of part.trees.entries()) {
          assert.equal(tree.index,index);
          const nodes=spec.trees[index];
          let n=0;
          for(const d of tree.path) {
            assert.equal(d.node,n);
            assert.deepEqual([d.feature,d.threshold,d.left,d.right],nodes[n]);
            assert.equal(d.value,x[d.feature]);
            assert.equal(d.name,core.features[d.feature]);
            n=d.value<=d.threshold?d.left:d.right;
            assert.equal(d.next,n);
          }
          assert.equal(tree.leaf,n);
          assert.equal(tree.contribution,nodes[n]);
          raw+=tree.contribution;
        }
      }
      assert.equal(part.raw,raw);
      assert.equal(part.z,raw*spec.slope+spec.offset);
      assert.equal(part.probability,1/(1+Math.exp(-part.z)));
    }
    assert.equal(c.original,c.parts.reduce((sum,p)=>sum+p.probability,0)/c.parts.length);
  }
});

test('all provider terms and transforms exactly reconstruct each calibrated combination',()=>{
  const transforms={precip:v=>Math.log1p(v)-Math.log1p(25),gust:v=>(v-60)/10,
    heat:v=>(v-35)/5,cold:v=>(-v-10)/5};
  for(const key of core.keys) {
    const t=worked(key),r=t.calculation.fusion;
    const p=Math.min(1-1e-6,Math.max(1e-6,t.original));
    assert.equal(r.baseLogit,Math.log(p/(1-p)));
    assert.equal(r.baseWeight,t.weights[1]);
    assert.equal(r.baseContribution,r.baseLogit*r.baseWeight);
    assert.equal(r.bias,t.weights[0]);
    assert.equal(r.terms.length,t.inputs.length);
    let z=r.bias+r.baseContribution;
    for(const [i,term] of r.terms.entries()) {
      assert.equal(term.provider,t.inputs[i]);
      assert.equal(term.value,t.values[term.provider]);
      assert.equal(term.transformed,transforms[key](term.value));
      assert.equal(term.weight,t.weights[i+2]);
      assert.equal(term.contribution,term.weight*term.transformed);
      z+=term.contribution;
    }
    assert.equal(r.z,z);
    assert.equal(r.probability,1/(1+Math.exp(-z)));
    assert.equal(r.combined,.2*t.original+.8/(1+Math.exp(-z)));
    assert.equal(r.combined,t.combined);
  }
});

test('invalid or mismatched worked example data stays unavailable',()=>{
  for(const change of [{at:example.at+3600000},{extra:null},{outlook:null},{version:2},
    {baseDigest:'different'},{fusionDigest:'different'},{point:{...example.point,lon:0}},
    {point:{...example.point,id:'world:tokyo'}},{extra:{...example.extra,points:[]}},
    {outlook:{...example.outlook,points:example.outlook.points.concat(example.outlook.points)}}]) {
    assert.equal(trace.example({...example,...change},bundle,mix,'gust'),null);
  }
  const missing=structuredClone(example);
  missing.extra.points[0].values[0].icon[1]=null;
  assert.equal(trace.example(missing,bundle,mix,'gust'),null);
  assert.equal(trace.example(example,null,mix,'gust'),null);
  assert.equal(trace.example(example,bundle,null,'gust'),null);
  assert.equal(worked('invalid'),null);
});

test('live and worked overrides rerun the affected forecast only, retaining full precision',()=>{
  const data=snapshot();
  for(const t of [worked('gust'),trace.live(data,'gust')]) {
    const before=structuredClone(t);
    const changed=trace.simulate(t,{overrides:{icon:80}});
    assert.equal(changed.values.icon,80);
    assert.equal(changed.values.gem,t.values.gem);
    assert.deepEqual(changed.calculation.parts,t.calculation.parts);
    const details=changed.calculation.fusion;
    assert.equal(details.terms[0].value,80);
    assert.equal(details.terms[0].transformed,2);
    assert.equal(details.combined,changed.value);
    assert.ok(changed.value>t.combined);
    assert.equal(trace.simulate(t,{overrides:{icon:t.values.icon}}).value,t.combined);
    const disabled=trace.simulate(t,{disabled:['icon'],overrides:{icon:80}});
    assert.equal(disabled.values.icon,null);
    assert.equal(disabled.value,t.original);
    for(const o of [{disabled:['icon']},{delay:true},{noFusion:true}]) {
      const fallback=trace.simulate(t,o);
      assert.equal(fallback.value,t.original);
      assert.equal(fallback.calculation.fusion,null);
      assert.deepEqual(fallback.calculation.parts,t.calculation.parts);
    }
    const lost=trace.simulate(t,{noGfs:true});
    assert.equal(lost.value,null);
    assert.equal(lost.calculation,null);
    for(const icon of [-1,601,null,NaN,'80']) {
      assert.equal(trace.simulate(t,{overrides:{icon}}).value,null);
    }
    assert.deepEqual(t,before);
  }
  assert.equal(trace.simulate(worked('gust'),{overrides:{icon:80}}).value,0.7779041491856821);
  assert.equal(trace.simulate(worked('precip'),{rain:0}).values.icon,0);
  assert.equal(trace.simulate(worked('cold'),{overrides:{aifs:-9}}).values.aifs,-9);
  assert.equal(trace.simulate(worked('heat'),{overrides:{ifs:39}}).values.ifs,39);
});
