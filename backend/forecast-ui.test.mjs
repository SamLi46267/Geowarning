import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import core from '../js/forecast-core.js';
import nws from '../js/live-bulletins.js';
import cityOfDay from '../js/city-of-day.js';
const {hour,parse,fields,summarize,eligible,sampleCountry}=core;
const start=Date.UTC(2026,11,20,10);
const at=start+20*60000;
const p={lat:31,lon:121};

const featuredCity=cityOfDay.rank;
function city(id,lat,lon,row=[15,10,0,10,1],now=at){
  return {id,name:id,lat,lon,at:now,start:Math.floor(now/hour)*hour,
    values:Array.from({length:30},()=>row.slice())};
}
function nearbyReport(id,lat,lon,changes={}){
  return {id,lat,lon,source:'gdacs',type:'FL',episode:1,at,checked:at,fresh:true,level:'green',...changes};
}
test('city of the day prefers distinct nearby reports, with severity and magnitude weights',()=>{
  const a=city('world:a',0,0), b=city('world:b',20,20);
  const rows=[
    nearbyReport('one',0,0,{level:'orange'}),
    nearbyReport('one',0,0,{level:'orange',episode:2}),
    nearbyReport('two',.5,0,{source:'usgs',type:'EQ',mag:5.5}),
    nearbyReport('three',20,20,{level:'green'}),
    ...Array.from({length:12},(_,i)=>nearbyReport('three',20,20,{episode:i+2}))
  ];
  const result=featuredCity([b,a],rows,at);
  assert.equal(result.point.id,a.id);
  assert.equal(result.gdacs,1);
  assert.equal(result.usgs,1);
  assert.equal(result.weather,null);
  assert.ok(featuredCity([a,b],[nearbyReport('red',20,20,{level:'red'}), ...rows],at).point===b);
  assert.equal(featuredCity([a,b],[
    nearbyReport('same',0,4,{level:'orange'}),
    nearbyReport('close',20,20)
  ],at).point.id,b.id);
});
test('city of the day uses an unusual 24-hour forecast and excludes stale points and state references',()=>{
  const fair=city('cn:110100',40,116);
  const wet=city('us:FL:miami',25,-80,[27,25,2,70,65]);
  const storm=city('world:storm',-1,20,[18,100,8,90,95]);
  const state=city('us:TX',30,-100,[44,160,20,90,95]);
  const old={...storm,id:'world:old',at:at-12*hour,values:state.values};
  const incomplete={...storm,id:'world:incomplete',values:storm.values.slice(0,8)};
  const result=featuredCity([fair,wet,storm,state,old,incomplete],[],at);
  assert.equal(result.point.id,storm.id);
  assert.equal(result.weather[0],'rain');
  assert.equal(result.weather[1],'192 mm');
  assert.equal(result.gdacs,0);
  assert.equal(featuredCity([fair,wet],[],at).point.id,wet.id);
  const ice=city('world:ice',0,0,[1,10,0,40,66]);
  assert.equal(featuredCity([fair,ice],[],at).weather[0],'ice');
});
test('city ranking excludes old reports, not-current reports and weak earthquakes',()=>{
  const quiet=city('world:quiet',0,0), special=city('world:hot',20,20,[36,8,0,0,0]);
  const invalid=[
    nearbyReport('unverified',0,0,{fresh:false,level:'red'}),
    nearbyReport('old-check',0,0,{checked:at-31*60000,level:'red'}),
    nearbyReport('future-check',0,0,{checked:at+360000,level:'red'}),
    nearbyReport('old-quake',0,0,{source:'usgs',type:'EQ',mag:7,at:at-24*hour}),
    nearbyReport('weak-quake',0,0,{source:'usgs',type:'EQ',mag:4.4}),
    nearbyReport('bad-location',NaN,NaN,{level:'red'})
  ];
  assert.equal(featuredCity([quiet,special],invalid,at).point.id,special.id);
  assert.equal(featuredCity([quiet],invalid,at).score,0);
  assert.equal(featuredCity([quiet],invalid,at).gdacs,0);
});
test('quiet days rotate valid forecast cities deterministically by UTC day; no forecast is no selection',()=>{
  const a=city('world:a',0,0), b=city('world:b',20,20);
  const result=featuredCity([a,b],[],at);
  assert.equal(result.score,0);
  assert.equal(featuredCity([b,a],[],at).point.id,result.point.id);
  const tomorrow=at+24*hour;
  assert.notEqual(featuredCity([city(a.id,0,0,undefined,tomorrow),city(b.id,20,20,undefined,tomorrow)],[],tomorrow).point.id,result.point.id);
  assert.equal(featuredCity([a,b],[],tomorrow),null);
  assert.equal(featuredCity([],[],at),null);
});


test('a shared daily choice lasts no more than three consecutive UTC days',()=>{
  const strong=(now)=>city('world:a',0,0,[40,100,3,90,95],now);
  const alternative=(now)=>city('world:b',20,20,[15,10,0,0,1],now);
  let history=[];
  for(let d=0;d<4;d++){
    const now=at+d*24*hour,points=[strong(now),alternative(now)];
    history=cityOfDay.daily(points,[],history,now);
    const today=history.at(-1);
    assert.equal(today.id,d===3?'world:b':'world:a');
    assert.equal(cityOfDay.select(points,[],history,now).point.id,today.id);
    // Even a new report or a changed forecast cannot reassign today's choice.
    assert.deepEqual(cityOfDay.daily(points,[nearbyReport('new',20,20,{level:'red',at:now,checked:now})],history,now+60000),history);
  }
  const fifth=at+4*24*hour;
  assert.equal(cityOfDay.daily([strong(fifth),alternative(fifth)],[],history,fifth).at(-1).id,'world:a');
});
test('no alternative after three days means no fourth selection; a calendar gap resets the streak',()=>{
  let history=[];
  for(let d=0;d<3;d++){
    const now=at+d*24*hour;
    history=cityOfDay.daily([city('world:a',0,0,undefined,now)],[],history,now);
  }
  const fourth=at+3*24*hour, only=city('world:a',0,0,undefined,fourth);
  assert.equal(cityOfDay.daily([only],[],history,fourth).length,3);
  assert.equal(cityOfDay.select([only],[],history,fourth),null);
  const fifth=fourth+24*hour;
  assert.equal(cityOfDay.daily([city(only.id,0,0,undefined,fifth)],[],history,fifth).at(-1).id,only.id);
});

function fixture(){
  const time=Array.from({length:186},(_,i)=>start/1000+i*3600);
  return {latitude:p.lat,longitude:p.lon,utc_offset_seconds:0,
    hourly_units:{time:'unixtime',temperature_2m:'°C',rain:'mm',wind_gusts_10m:'km/h',precipitation_probability:'%',weather_code:'wmo code'},
    hourly:{time,...Object.fromEntries(fields.map((f,i)=>[f,time.map((_,k)=>[5,k,1,20,k===3?95:1][i])]))}};
}
test('trailing hourly rain, peak time and lead shift together for all horizons',()=>{
  const data=fixture();
  data.hourly.rain[0]=99;
  const point=parse(data,p,at);
  for(const h of core.windows){
    const r=summarize(point,h,at);
    assert.equal(r.rain,h);
    assert.equal(r.gust,h);
    assert.equal(r.gustAt,start+h*hour);
    assert.deepEqual(r.conditions,[{key:'storm',at:start+3*hour}]);
    assert.equal(summarize(point,h,at+5*hour).gust,h+5);
  }
});
test('wrong grid, units, stale or incomplete hours cannot imply zero risk',()=>{
  for(const change of [d=>d.latitude=12,d=>d.hourly_units.rain='inch',d=>d.hourly.time[9]++]){
    const data=fixture();change(data);
    assert.throws(()=>parse(data,p,at));
  }
  const data=parse(fixture(),p,at);
  assert.equal(summarize(data,24,at+12*hour),null);
  data.values[2][3]=null;
  assert.equal(summarize(data,24,at).chance,null);
  data.values[2][2]=null;
  assert.equal(summarize(data,24,at),null);
});
test('warning estimates require evidence and matching skill gates',()=>{
  const good={validated:true,positives:100,brier:.02,baseline:.04,shadowDays:30,probability:.1};
  assert.ok(eligible(good));
  for(const bad of [{validated:false},{positives:99},{brier:.04},{shadowDays:29},{probability:null},{probability:2}])
    assert.ok(!eligible({...good,...bad}));
});
test('multiple country samples exclude interior holes and do not duplicate cells',()=>{
  const ring=(a,b)=>[[a,a],[a,b],[b,b],[b,a],[a,a]];
  const result=sampleCountry({type:'Polygon',coordinates:[ring(0,8),ring(1,7)]});
  assert.equal(result.length,5);
  assert.equal(new Set(result.map(x=>x.lat+','+x.lon)).size,5);
  assert.ok(result.every(({lat,lon})=>lat<1||lon<1||lat>7||lon>7));
});
test('issued future bulletins stay outside active totals and honor replacements',()=>{
  const reports=new Map([['A',{id:'A',effective:at,expires:at+hour}],['B',{id:'B',effective:at+hour,expires:at+2*hour}]]);
  const feed={reports,replacements:[]};
  assert.deepEqual(nws.activeRows(feed,at).map(r=>r.id),['A']);
  assert.deepEqual(nws.upcomingRows(feed,at).map(r=>r.id),['B']);
  feed.replacements.push({references:['B'],at:at+1});
  assert.deepEqual(nws.upcomingRows(feed,at),[]);
});
test('ensemble requires all 31 members, correct time alignment and units',()=>{
  const data=fixture();
  for(let i=1;i<=30;i++) for(const k of fields.slice(0,3)){
    const member=k+'_member'+String(i).padStart(2,'0');
    data.hourly[member]=[...data.hourly[k]];
    data.hourly_units[member]=data.hourly_units[k];
  }
  const runs=core.ensemble(data,p,24,at);
  assert.equal(runs.length,31);
  assert.equal(runs[0].rain,24);
  data.hourly.rain_member19[20]=null;
  assert.throws(()=>core.ensemble(data,p,24,at));
});
test('river guidance rejects missing cells, time gaps and inverted quartiles',()=>{
  const d=fixture(), day=Math.floor(at/86400000)*86400;
  d.daily={time:Array.from({length:7},(_,i)=>day+i*86400)};
  d.daily_units={time:'unixtime'};
  for(const k of ['river_discharge','river_discharge_p25','river_discharge_p75']){
    d.daily[k]=Array(7).fill(4);
    d.daily_units[k]='m³/s';
  }
  assert.equal(core.flow(d,p,at).length,7);
  for(const v of [null,5]){
    d.daily.river_discharge_p25[4]=v;
    assert.throws(()=>core.flow(d,p,at));
  }
  d.daily.river_discharge_p25[4]=4;
  d.daily.time[3]=day;
  assert.throws(()=>core.flow(d,p,at));
});

test('the Predictions header exposes Model Explorer before forecast inventory loads in every language',()=>{
  const loading=new Promise(()=>{});
  const window={
    NDForecastCore:core,
    NDForecast:{publication:()=>loading,cached:()=>loading,translator:()=>k=>k,performancePanel(){}},
    NDCore:{setTitle(){}},NDAlertVisuals:{icon:()=>''},addEventListener(){}
  };
  runInNewContext(readFileSync(new URL('../js/predictions.js',import.meta.url),'utf8'),{
    window,URLSearchParams,AbortController,MutationObserver:class {disconnect(){}}
  });
  const {render,t,explorerLink,cleanup}=window.NDPredictions;
  const host={querySelector:()=>({})};
  for(const lang of ['en','zh','es','fr','it','ja']){
    render(host,lang,{},'#/regional?region=japan');
    const header=host.innerHTML.split('</header>')[0];
    const link=header.match(/<a class="mx-entry pred-explorer-link"[^>]*>[\s\S]*?<\/a>/)?.[0];
    assert.ok(link,lang);
    assert.ok(link.includes('href="#/predictions?explore=guide"'));
    assert.ok(link.includes('aria-labelledby="predExplorerTitle" aria-describedby="predExplorerDesc"'));
    for(const [id,key] of [['predExplorerTitle','explorer'],['predExplorerDesc','explorerDesc']]){
      const copy=t(lang,key);
      assert.notEqual(copy,key);
      assert.ok(link.includes('id="'+id+'">'+copy+'<'),lang);
      if(lang!=='en')assert.notEqual(copy,t('en',key));
    }
    assert.ok(header.includes('class="pred-trust"'));
    assert.ok(header.includes('href="#/regional?region=japan"'));
    assert.ok(explorerLink(lang,true).includes('href="#/predictions?explore=guide"'));
  }
  cleanup();
});
