import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function archive() {
  const storage = new Map();
  let locale = 'en';
  const window = {
    NDCore:{lang:()=>locale,esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')},
    location:{href:'https://example.org/preview/?unrelated=abc#/home'},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  };
  const context = vm.createContext({window, URL, URLSearchParams,
    navigator:{clipboard:{writeText:async value=>{ window.copied = value; }}}});
  for (const file of ['history-plots','archive-insights']) {
    vm.runInContext(readFileSync(new URL('../js/'+file+'.js',import.meta.url),'utf8'),context);
  }
  return {api:window.NDArchiveInsights,plots:window.NDHistoryPlots,window,storage,language:l=>{locale=l;}};
}

const rows = (day,n=1,feed='quake') => Array.from({length:n},()=>({day,feed,type:'Quake',places:['Japan']}));
const day = i => new Date(Date.UTC(2024,0,i)).toISOString().slice(0,10);
const sample = () => Array.from({length:28},(_,i)=>rows(day(i+1),10)).flat();
const complete = {today:day(30)};

test('matched days require identical source sets and literal previous calendar dates',()=>{
  const {api} = archive();
  const records = [
    ...rows('2023-12-01',3),...rows('2024-01-01',4),
    ...rows('2023-12-02',2,'gdacs'),...rows('2024-01-02',3),
    ...rows('2024-02-29',5),...rows('2024-03-01',1),...rows('2024-03-31',3),
    ...rows('2025-01-01',7),...rows('2025-03-01',9),...rows('2025-03-02',5),...rows('',3)
  ];
  const a = api.summarize(records,{today:'2025-03-01'});
  assert.deepEqual({...a.periods.get('2024-01')},{previous:'2023-12',before:3,after:4,size:1});
  assert.equal(a.periods.has('2024-03'),false);
  assert.deepEqual({...a.years.get(2025)},{previous:2024,before:4,after:7,size:1});
  assert.equal(a.days.has(''),false);
  const partial = api.summarize(records,{complete:false});
  assert.equal(partial.years.size,0);
  assert.equal(partial.periods.size,0);
});

test('rolling averages and seasonal means preserve gaps and count only reporting days',()=>{
  const {api} = archive();
  const {days,seasons} = api.summarize([...sample().filter(r=>r.day!==day(8)),...rows(day(29),20)]);
  assert.equal(days.get(day(7)).average,10);
  assert.equal(days.has(day(8)),false);
  assert.equal(days.get(day(14)).average,undefined);
  assert.equal(days.get(day(15)).average,10);
  assert.equal(seasons[0].size,28);
  assert.equal(seasons[0].count,290);
  assert.equal(seasons[1].size,0);
});

test('record spikes require a consecutive single-feed baseline, a completed day and all archives',()=>{
  const {api} = archive();
  const data = [...sample(),...rows(day(29),16)];
  const check = (records,settings=complete) => api.increases(api.summarize(records).days,'2024-01',settings);
  const result = check(data);
  assert.equal(result.checked,1);
  assert.deepEqual({...result.flags[0]},{day:day(29),count:16,middle:10,threshold:15});
  assert.equal(check([...sample(),...rows(day(29),15)]).flags.length,0);
  assert.equal(check(data,{today:day(29)}).checked,0);
  assert.equal(check(data,{complete:false}).checked,0);
  assert.equal(check(data.filter(row=>row.day!==day(7))).checked,0);
  assert.equal(check([...data,...rows(day(8),2,'gdacs')]).checked,0);
  assert.equal(check([...data,...rows('2023-12-21',1,'gdacs')]).checked,0);
  const noisy = Array.from({length:28},(_,i)=>rows(day(i+1),i%2 ? 4 : 16)).flat();
  assert.equal(check([...noisy,...rows(day(29),20)]).flags.length,0);
});

test('the local view library is bounded, independent per language, escaped and resilient to storage failure',()=>{
  const {api,language,window,storage} = archive();
  const options = {source:'us',view:'plot',mode:'percent',location:'NY'};
  assert.equal(api.storeView('   ',options),'required');
  assert.equal(api.storeView(' <NY> ',options),'stored');
  assert.equal(api.storeView('<NY>',options),'duplicate');
  assert.match(api.library(api.savedViews()),/&lt;NY>/);
  assert.doesNotMatch(api.library(api.savedViews()),/<NY>/);
  assert.equal(new URLSearchParams(api.savedViews()[0].query).get('location'),'NY');
  for (let i=1; i<12; i++) assert.equal(api.storeView('View '+i,options),'stored');
  assert.equal(api.storeView('View 12',options),'full');
  language('ja');
  assert.equal(api.savedViews().length,0);
  language('en');
  assert.equal(api.storeView('<NY>'),'removed');
  assert.equal(api.savedViews().length,11);
  storage.set([...storage.keys()][0],'broken');
  assert.equal(api.savedViews(),null);
  window.localStorage.getItem=()=>{throw Error('unavailable');};
  assert.equal(api.storeView('Test',options),'blocked');
  assert.match(api.library(api.savedViews()),/Copy link/);
});

test('copied chart links carry only chart state and round-trip localized places',async()=>{
  const {api,window,language} = archive();
  const options={source:'quake',view:'plot',location:'日本',locale:'ja',plotType:'area',mode:'percent'};
  language('ja');
  const output={};
  await api.copyLink(output,options);
  const url = new URL(window.copied);
  assert.equal(url.search,'');
  assert.equal(url.pathname,'/preview/');
  assert.equal(url.hash.split('?')[0],'#/analytics');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.hash.split('?')[1])),{category:'analytics',...options});
  assert.equal(output.textContent,api.t('copied'));
});

test('profile, saved views, trends and date comparisons work in every site language',()=>{
  const {api,language} = archive();
  const records = [...sample(),...rows(day(29),100),...rows('2024-02-01'),...rows('2025-01-01')];
  const options = {month:'2024-01',labels:x=>x,sourceNames:{quake:'USGS'},text:x=>x,location:'Japan'};
  const names = new Set();
  for (const locale of ['zh','en','es','fr','it','ja']) {
    language(locale);
    names.add(api.t('saved'));
    const html = api.trends(records,options)+api.library([])+api.profile(records,'Japan',options.sourceNames,options.text,options);
    for (const key of ['matched','season','month','year','save','profile','leadingType','spike']) assert.ok(html.includes(api.t(key)),key);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  }
  assert.equal(names.size,6);
});

test('time and comparison plots omit absent buckets, break lines and retain all numeric ticks',()=>{
  const {plots}=archive();
  const matching=[...rows(day(1),6),...rows(day(2)),...rows(day(4)),...rows(day(5))];
  const chart=plots.draw({rows:matching,x:'time',y:'value',kind:'line',label:(_,key)=>key,measure:'Count',display:String,word:x=>x});
  const comparison=plots.comparison([{name:'Japan',scope:matching.length,matching}],{kind:'line',word:x=>x,mode:'percent',lang:'en'});
  for (const html of [chart,comparison]) {
    assert.equal((html.match(/<polyline/g)||[]).length,2);
    assert.equal((html.match(/data-chart-value=/g)||[]).length,4);
    assert.doesNotMatch(html,/2024-01-03|NaN|Infinity/);
  }
  assert.equal(plots.numericTicks(0).length,0);
  assert.equal(plots.numericTicks(Infinity).length,0);
  assert.ok(plots.numericTicks(100).length>=5);
});
