import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import forecastCore from '../js/forecast-core.js';

const source=readFileSync(new URL('../js/forecast.js',import.meta.url),'utf8');
const hour=forecastCore.hour;
const start=Date.UTC(2026,11,26,8);
const at=start+60000;
const point={id:'us:CA',name:'California',lat:35,lon:-120,start,at,
  values:Array.from({length:186},()=>[12,17,0,26,0])};
const trial={id:point.id,at,hazard:'flashFlood',hours:24,validated:true,probability:.123,positives:101,
  brier:.03,baseline:.08,precision:.7,recall:.6,missed:8,falseAlarms:12,leadHours:3.2,shadowDays:30,
  shadow:{brier:.02,baseline:.07,positives:7},bins:[{expected:.3,observed:.4,count:10}]};

// Simulate only the DOM elements used by the public forecast entry points.
// Every request must be a first-party fixture, including expired point checks.
function fixture({groups=[],frames=[],status=200,now=at}={}) {
  const window={NDForecastCore:{...forecastCore,
    summarize:(p,h,time=now)=>forecastCore.summarize(p,h,time)},addEventListener(){}};
  const result={},pick={value:'0'},slider={setAttribute(){}};
  const replayBody={lastChild:{},querySelector:s=>s==='select'?pick:slider};
  const replay={lastChild:replayBody,open:true};
  const body={querySelector:s=>s==='select'?pick:result};
  const requests=[];
  runInNewContext(source,{
    window,document:{addEventListener(){},createElement:()=>replay},
    setInterval(){},setTimeout(){},clearTimeout(){},AbortController,
    Date:class extends Date {static now(){return now;}},
    fetch:async path=>{
      requests.push(path);
      if(path==='public-data/forecasts.json') return Response.json({version:1,points:[point]});
      if(path==='public-data/forecast-skill.json') return Response.json({version:1,groups},{status});
      if(path==='public-data/forecast-replay.json') return Response.json({version:1,frames});
      if(path==='assets/world-countries.geojson') return Response.json({features:[
        {properties:{iso2:'US'},geometry:{type:'Polygon',coordinates:[
          [[-124,32],[-115,32],[-115,41],[-124,41],[-124,32]]
        ]}}
      ]});
      throw Error('Unexpected request');
    }
  });
  const host={classList:{add(){}},firstChild:{open:true},append(){},querySelector:()=>body};
  return {
    requests,body,pick,result,
    async performance(lang='en'){
      window.NDForecast.performancePanel(host,lang);
      await host.firstChild.ontoggle();
      return body.innerHTML;
    },
    async pointReport(lang='en'){
      const output={querySelector:()=>null};
      const location={classList:{add(){}},querySelector:s=>s==='.fc-output'?output:null};
      window.NDForecast.mount(location,lang,'','',point);
      await new Promise(resolve=>setImmediate(resolve));
      return output.innerHTML;
    },
    async regional(){
      const rank={querySelector:()=>null},output={querySelector:()=>null};
      const nodes={'.fc-rank':rank,'.fc-output':output,select:{}};
      const host={isConnected:true,classList:{add(){}},querySelector:s=>nodes[s]};
      window.NDForecast.mount(host,'en','us',point.id);
      await new Promise(resolve=>setImmediate(resolve));
      return {rank,output,recheck:time=>{now=time;return host.recheck();}};
    },
    async replay(id,index){
      window.NDForecast.performancePanel(host,'en');
      pick.value=id;
      slider.value=String(index);
      await replay.ontoggle();
      return replayBody.lastChild;
    }
  };
}

test('validation distinguishes a missing file from verified unscored groups and never displays a live estimate',async()=>{
  const trialWithoutScores={...trial,probability:null,validated:false,brier:null,baseline:null,positives:0};
  const unscored=await fixture({groups:[trialWithoutScores]}).performance();
  assert.match(unscored,/Insufficient validated data/);
  assert.match(unscored,/Warning estimate withheld/);
  assert.match(unscored,/Test groups<\/dt><dd>1/);
  assert.match(unscored,/2026-12-26T08:01:00.000Z/);
  assert.doesNotMatch(unscored,/%|<select/);
  for(const options of [{status:206,groups:[trial]},{status:503,groups:[trial]},
    {groups:[null,{...trial,id:[trial.id]}]}]){
    const failure=await fixture(options).performance();
    assert.match(failure,/Validation records unavailable/);
    assert.doesNotMatch(failure,/%|<dd>0/);
  }
});

test('all six languages localize hazard names, independent and forward test scores and historical calibration',async()=>{
  const locales={
    en:['Flash flood','Independent test','Forward testing','Observed rate'],
    zh:['山洪','独立测试','前瞻验证','实际发生比例'],
    es:['Inundación repentina','Prueba independiente','Prueba prospectiva','Tasa observada'],
    fr:['Crue soudaine','Test indépendant','Test prospectif','Taux observé'],
    it:['Alluvione improvvisa','Test indipendente','Test prospettico','Tasso osservato'],
    ja:['鉄砲水','独立テスト','事前予測による検証','実測率']
  };
  for(const [lang,labels] of Object.entries(locales)){
    const ui=fixture({groups:[trial]});
    const html=await ui.performance(lang)+ui.result.innerHTML;
    for(const label of labels) assert.ok(html.includes(label),lang+' '+label);
    assert.doesNotMatch(html,/lang="en"|flashFlood|12[.,]3\s*%|undefined|NaN/);
    if(lang!=='en') assert.doesNotMatch(html,/Independent test|Seasonal baseline|Mean lead time|Forward testing/);
  }
});

test('incomplete metrics remain unknown when selecting a group that has not passed validation',async()=>{
  const pending={...trial,hazard:'wind',validated:false,leadHours:null,missed:null,falseAlarms:null,
    precision:null,shadow:null,bins:[null,{expected:2,observed:0,count:0}]};
  const ui=fixture({groups:[trial,pending]});
  await ui.performance();
  ui.pick.value='1';
  ui.pick.onchange();
  assert.match(ui.result.innerHTML,/Insufficient validated data/);
  assert.match(ui.result.innerHTML,/Mean lead time<\/dt><dd>—/);
  assert.doesNotMatch(ui.result.innerHTML,/null|undefined|NaN|<meter/);
});

test('only an eligible, matching, unambiguous and recent group can supply a warning estimate',async()=>{
  const confirmed=await fixture({groups:[trial]}).pointReport('en');
  assert.match(confirmed,/Flash flood · 12.3%/);
  assert.match(confirmed,/2026-12-26T08:01:00.000Z/);
  const invalid=[{validated:false},{at:at-1},{id:'us:TX'},{hazard:'unknown'},{hours:48},
    {positives:99},{shadowDays:29},{baseline:trial.brier},{probability:null}];
  for(const options of [...invalid.map(fields=>({groups:[{...trial,...fields}]})),
    {groups:[trial,trial]},{groups:[trial],now:at+6*hour},{groups:[trial],status:503}]){
    const html=await fixture(options).pointReport();
    assert.match(html,/Peak hourly precipitation chance · <b>26%/);
    assert.match(html,/Warning estimate withheld · Insufficient validated data/);
    assert.doesNotMatch(html,/12.3%|Chance of a new official warning/);
  }
});

test('an expired point preserves its retrieval time and waits for consent before any external call',async()=>{
  const ui=fixture({groups:[trial],now:at+12*hour});
  const html=await ui.pointReport();
  assert.match(html,/Forecast unavailable or incomplete/);
  assert.match(html,/2026-12-26T08:01:00.000Z/);
  assert.match(html,/data-fetch/);
  assert.doesNotMatch(html,/%|fc-cards/);
  assert.ok(ui.requests.every(path=>path.startsWith('public-data/')));
});

test('an open regional outlook drops its map markers and ranking when the selected forecast expires',async()=>{
  const {rank,output,recheck}=await fixture().regional();
  assert.match(rank.innerHTML,/<circle data-ref="us:CA"/);
  assert.match(rank.innerHTML,/fc-leaders/);
  await recheck(at+12*hour);
  assert.match(output.innerHTML,/Forecast unavailable or incomplete/);
  assert.equal(rank.innerHTML,'');
});

test('archive replay never borrows a different point’s timestamp or treats missing values as zero',async()=>{
  const row=['us:CA','California',at,start,0,12,-1,4];
  const other=['us:TX','Texas',at-hour,start-hour,10,15,1,9];
  for(const frame of [[other],[],[row,row],[[...row.slice(0,4),null,12,-1,4]]]){
    const gap=await fixture({frames:[[row],frame]}).replay('us:CA',1);
    assert.equal(gap.textContent,'Forecast unavailable or incomplete');
    assert.equal(gap.innerHTML,undefined);
  }
  const actual=await fixture({frames:[[row],[other]]}).replay('us:CA',0);
  assert.match(actual.innerHTML,/2026-12-26T08:01:00.000Z/);
  assert.match(actual.innerHTML,/Rain total 0 mm/);
});
