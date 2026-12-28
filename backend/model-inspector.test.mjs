import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import core from '../js/weather-model.js';
import fusion from '../js/weather-fusion.js';
import tracer from '../js/model-trace.js';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const load = name => JSON.parse(read('public-data/weather-'+name+'.json'));
const model=load('model'), mix=load('fusion'), sample=load('example');
const sandbox={ NDWeatherModel:core, NDWeatherFusion:fusion };
sandbox.window=sandbox;
for (const s of ['copy','inspector']) runInNewContext(read('js/model-'+s+'.js'),sandbox);

function view({ key='gust', lang='en', node='final', level='simple', opts={}, sim=false, place=sample.point }={}) {
  const trace=tracer.example(sample,model,mix,key);
  const result=tracer.simulate(trace,opts);
  const host={querySelectorAll:()=>[]};
  sandbox.NDModelInspector.render(host,{node,level,model,mix,trace,result,opts,sim,place,lang});
  return host.innerHTML;
}

test('Inspector describes every hazard and node in all six languages without invalid values',()=>{
  for (const lang of ['en','zh','ja','it','es','fr']) {
    for (const key of core.keys) {
      for (const node of ['gfs','original','extra','clock','final']) {
        for (const level of ['simple','tech','math']) {
          const html=view({lang,key,node,level});
          assert.match(html,/mxi-top/);
          assert.doesNotMatch(html,/undefined|NaN|Infinity|\[object Object\]/);
          if (lang!=='en') assert.doesNotMatch(html,/Worked example|Humidity|Run difference|Logistic regression/);
        }
      }
    }
  }
});
test('The data inspector distinguishes 17 physical and derived feature values',()=>{
  const html=view({node:'gfs',level:'tech'});
  assert.equal((html.match(/scope="row"/g)||[]).length,17);
  for (const expected of ['Peak gust','km/h','24 h precipitation','mm','°C','CAPE','Seasonal index','Unitless']) {
    assert.ok(html.includes(expected));
  }
});
test('Math includes every decision tree and contributions from the actual fitted components',()=>{
  const html=view({level:'math',node:'final'});
  assert.equal((html.match(/data-tree="/g)||[]).length,75);
  assert.match(html,/Logistic regression/);
  assert.match(html,/DWD ICON/);
  assert.match(html,/61.56%/);
  assert.doesNotMatch(view({key:'heat',node:'original',level:'math'}),/Logistic regression/);
});
test('Simulation reflects changed weather inputs, suppressed fusion and loss of the base input',()=>{
  const adjusted={sim:true,opts:{overrides:{icon:80}}};
  assert.match(view({...adjusted,node:'extra',level:'math'}),/80 km\/h/);
  assert.match(view({...adjusted,level:'math'}),/77.79%/);
  assert.match(view({sim:true,opts:{disabled:['icon']},node:'extra'}),/Excluded/);
  assert.match(view({sim:true,opts:{delay:true},node:'clock'}),/Time mismatch/);
  const disconnected=view({sim:true,opts:{noGfs:true},level:'math'});
  assert.doesNotMatch(disconnected,/61.56%|36.65%|0%/);
  assert.match(disconnected,/GFS estimate unavailable/);
});
test('Arbitrary point names are rendered as text',()=>{
  const html=view({place:{name:'A < B & C > D'}});
  assert.ok(html.includes('A &lt; B &amp; C &gt; D'));
});
