/* Identical GFS weather predictors for the offline snapshot and in-browser calculation.
   This module has no alert/notification interface. Unknown never becomes a probability. */
(function (root) {
  'use strict';
  const hour=3600000, version='gfs-grid-24h-v1';
  const keys=['precip','gust','heat','cold'];
  const variables=['temperature_2m','precipitation','wind_gusts_10m','cape','relative_humidity_2m'];
  const units=['°C','mm','km/h','J/kg','%'];
  const limits=[[-100,70],[0,1000],[0,600],[0,30000],[0,100]];
  const fields=[1,2].flatMap(d=>variables.map(k=>k+'_previous_day'+d));
  const features=['logTotal','peakGust','high','negativeLow','logPeakPrecip','logSixHour',
    'wetHours','meanGust','logCape','humidity','lowHumidity','logCapeGust',
    'absoluteLatitude','season','runPrecip','runGust','runTemperature'];
  const valid=p=>p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180;
  const supportedLatitude=lat=>Number.isFinite(lat) && Math.abs(lat)<=60;
  const between=(v,[lo,hi])=>Number.isFinite(v) && v>=lo && v<=hi;
  const vector=(v,n)=>Array.isArray(v) && v.length===n && v.every(Number.isFinite);
  const round=v=>Math.round(v*1e9)/1e9;
  function inputs(x) {
    if(!vector(x,features.length)) return false;
    const bounds=[[0,11],[0,600],[-100,70],[-70,100],[0,7],[0,9],[0,24],[0,600],
      [0,11],[0,100],[0,100],[0,17],[0,90],[-1,1],[0,10],[0,600],[0,170]];
    return x.every((v,i)=>between(v,bounds[i])) && x[2]>=-x[3] && Number.isInteger(x[6]) &&
      x[0]>=x[5] && x[5]>=x[4] && x[1]>=x[7] && x[9]>=x[10];
  }
  const sum=a=>a.reduce((s,x)=>s+x,0);
  const stamp=ms=>new Date(ms).toISOString().slice(0,16);
  // Match forecast-core. The first rain/gust interval ends at the next full hour.
  const startAt=ms=>Math.floor(ms/hour)*hour;
  function check(ok) {
    if(!ok) throw Error('Incomplete 24 h model input');
  }
  function endpoint(points,start,count=1) {
    check(Array.isArray(points) && points.length>0 && points.length<=20 && points.every(valid));
    check(Number.isSafeInteger(start) && start%hour===0 && Number.isInteger(count) && count>=1 && count<=6);
    const params=new URLSearchParams({
      latitude:points.map(p=>p.lat.toFixed(3)).join(','),longitude:points.map(p=>p.lon.toFixed(3)).join(','),
      models:'gfs_global',hourly:fields.join(','),timeformat:'unixtime',timezone:'GMT',
      start_hour:stamp(start+hour),end_hour:stamp(start+(23+count)*hour)
    });
    return 'https://previous-runs-api.open-meteo.com/v1/forecast?'+params;
  }
  function grid(point,lat,lon) {
    if(!valid(point) || !valid({lat,lon})) return false;
    const d=Math.abs(point.lon-lon);
    return Math.hypot(point.lat-lat,Math.min(d,360-d)*Math.cos(lat*Math.PI/180))<=.60;
  }
  function transform(rows,lat,start) {
    check(Array.isArray(rows) && rows.length===10 && rows.every((a,i)=>vector(a,24) && a.every(v=>between(v,limits[i%5]))));
    check(Number.isFinite(lat) && Math.abs(lat)<=90 && Number.isSafeInteger(start) && start%hour===0);
    const near=rows.slice(0,5).map(v=>v.slice(0,12));
    const prior=rows.slice(5).map(v=>v.slice(0,12));
    const [t,p,g,c,r]=near.map((v,i)=>v.concat(rows[i+5].slice(12)));
    let heavy=0;
    for(let i=0;i<=18;i++) heavy=Math.max(heavy,sum(p.slice(i,i+6)));
    return [Math.log1p(sum(p)),Math.max(...g),Math.max(...t),-Math.min(...t),
      Math.log1p(Math.max(...p)),Math.log1p(heavy),p.filter(v=>v>=.1).length,
      sum(g)/24,Math.log1p(Math.max(...c)),sum(r)/24,Math.min(...r),
      Math.log1p(Math.max(...c.map((v,i)=>v*g[i]))),Math.abs(lat),
      Math.cos((new Date(start).getUTCMonth()-6)*Math.PI/6)*Math.sign(lat),
      Math.abs(Math.log1p(sum(near[1]))-Math.log1p(sum(prior[1]))),
      Math.abs(Math.max(...near[2])-Math.max(...prior[2])),
      sum(near[0].map((v,i)=>Math.abs(v-prior[0][i])))/12].map(round);
  }
  function extract(data,point,start,count=1) {
    const h=data?.hourly, u=data?.hourly_units, n=count+23;
    check(Number.isInteger(count) && count>=1 && count<=6 && grid(point,data?.latitude,data?.longitude));
    check(data.utc_offset_seconds===0 && u?.time==='unixtime' && vector(h?.time,n) &&
      h.time.every((v,i)=>v*1000===start+(i+1)*hour));
    const rows=fields.map((f,i)=>{
      check(u[f]===units[i%5] && Array.isArray(h[f]) && h[f].length===n);
      return h[f];
    });
    return Array.from({length:count},(_,i)=>transform(rows.map(v=>v.slice(i,i+24)),point.lat,start+i*hour));
  }
  function term(tree,x,decision) {
    check(Array.isArray(tree) && tree.length>=1 && tree.length<=13);
    for(let i=0;i<tree.length;) {
      const node=tree[i];
      if(Number.isFinite(node)) {
        if(decision) decision.leaf=i;
        return node;
      }
      check(vector(node,4));
      const [variable,cut,left,right]=node;
      check(Number.isInteger(variable) && variable>=0 && variable<x.length &&
        [left,right].every(j=>Number.isInteger(j) && j>i && j<tree.length));
      const next=x[variable]<=cut?left:right;
      if(decision) decision.path.push({node:i,feature:variable,name:features[variable],
        value:x[variable],threshold:cut,left,right,next});
      i=next;
    }
    throw Error('Bad decision tree');
  }
  function component(part,x,parts) {
    check(Number.isFinite(part?.bias) && Number.isFinite(part.offset) && Number.isFinite(part.slope) && part.slope>0);
    const detail=parts && {type:part.weights?'linear':'trees',bias:part.bias,terms:[],trees:[]};
    let raw=part.bias;
    if(part.weights) {
      check(!part.trees && vector(part.weights,features.length));
      part.weights.forEach((weight,index)=>{
        const contribution=weight*x[index];
        raw+=contribution;
        if(detail) detail.terms.push({index,name:features[index],value:x[index],weight,contribution});
      });
    } else {
      check(Array.isArray(part.trees) && part.trees.length===75);
      for(const tree of part.trees) {
        const decision=detail && {index:detail.trees.length,path:[]};
        const contribution=term(tree,x,decision);
        raw+=contribution;
        if(detail) detail.trees.push({...decision,contribution});
      }
    }
    const z=raw*part.slope+part.offset;
    check(Number.isFinite(z));
    const probability=1/(1+Math.exp(-z));
    if(detail) parts.push({...detail,raw,slope:part.slope,offset:part.offset,z,probability});
    return probability;
  }
  function qualified(m) {
    const score=r=>Number.isInteger(r?.n) && Number.isInteger(r.events) && r.events<=r.n &&
      between(r.brier,[0,1]) && between(r.seasonal,[0,1]) && r.brier<r.seasonal &&
      r.skill>0 && Math.abs(1-r.brier/r.seasonal-r.skill)<1e-7;
    return m?.released===true && score(m) && score(m.spatial) && m.events>=100 &&
      m.spatial.events>=20 && vector(m.skillCI,2) && m.skillCI[0]>0 && m.skillCI[0]<=m.skillCI[1] &&
      between(m.ece,[0,.05]) && between(m.direct,[0,1]) && m.brier<m.direct;
  }
  function validate(bundle) {
    check(bundle?.version===1 && bundle.model===version && /^[a-f0-9]{64}$/.test(bundle.sourceDigest) &&
      /^[a-f0-9]{64}$/.test(bundle.weightsDigest) &&
      JSON.stringify(bundle.features)===JSON.stringify(features) && bundle.results && bundle.models &&
      Object.keys(bundle.models).every(k=>keys.includes(k)));
    return bundle;
  }
  // A caller may supply {key} to capture that target's actual decisions.
  // Other targets and ordinary forecast requests allocate no trace arrays.
  function predict(bundle,x,inspect) {
    if(inspect) Object.assign(inspect,{parts:[],original:null,fusion:null});
    validate(bundle);
    check(inputs(x));
    const answers={};
    for(const [i,key] of keys.entries()) {
      const spec=bundle.models[key];
      answers[key]=null;
      if(!qualified(bundle.results[key]) || !spec) continue;
      check(spec.primary===i && vector(spec.support,2) && spec.support[0]<=spec.support[1] &&
        Array.isArray(spec.parts) && [1,2].includes(spec.parts.length));
      if(!supportedLatitude(x[12]) || x[i]<spec.support[0]-1e-7 || x[i]>spec.support[1]+1e-7) continue;
      const log=inspect?.key===key?inspect.parts:null;
      const parts=spec.parts.map(p=>component(p,x,log));
      answers[key]=sum(parts)/parts.length;
      if(log) inspect.original=answers[key];
    }
    return answers;
  }
  function snapshot(data,p,now) {
    if(!valid(p) || !p.id || data?.model!==version || data.version!==1 || !Array.isArray(data.points) ||
        !Number.isSafeInteger(data.at) || data.at>now+60000 || now-data.at>=6*hour ||
        data.start!==startAt(data.at)) return null;
    const row=data.points.find(r=>r?.id===p.id && r.lat===p.lat && r.lon===p.lon);
    if(!Array.isArray(row?.grid) || !grid(p,...row.grid)) return null;
    const start=startAt(now), offset=(start-data.start)/hour;
    const x=row.x?.[offset];
    if(offset<0 || offset>=6 || !inputs(x) || Math.abs(x[12]-Math.abs(p.lat))>1e-9) return null;
    return {at:data.at,start,x:x.map(round),grid:row.grid};
  }
  function replay(data,bundle,p,k) {
    const i=keys.indexOf(k), score=bundle.results[k];
    check(i>=0 && qualified(score) && bundle.models[k] && valid(p) && p.id &&
      data?.version===1 && data.model===version && data.sourceDigest===bundle.sourceDigest &&
      data.weightsDigest===bundle.weightsDigest && JSON.stringify(data.fields)===JSON.stringify(keys) &&
      data.start===Date.parse(bundle.begin+'T00:00:00Z') && Array.isArray(data.points));
    const matches=data.points.filter(row=>row?.id===p.id && row.lat===p.lat && row.lon===p.lon);
    const days=matches[0]?.days;
    check(matches.length===1 && Array.isArray(days) && days.length===score.local?.[p.id]?.n && days.length<=366);
    const thresholds=[25,60,35,-10];
    let last=-1;
    const results=days.map(row=>{
      check(Array.isArray(row) && row.length===4);
      const [day,probabilities,raw,outcome]=row;
      const time=data.start+day*24*hour;
      check(Number.isInteger(day) && day>last && time+24*hour<=Date.parse(bundle.end+'T00:00:00Z'));
      last=day;
      check(Array.isArray(probabilities) && probabilities.length===4 && vector(raw,4) && vector(outcome,4));
      const n=probabilities[i];
      check(n===null || (Number.isInteger(n) && n>=0 && n<=10000));
      const event=i===3?outcome[i]<=thresholds[i]:outcome[i]>=thresholds[i];
      return {time,probability:n===null?null:n/10000,gfs:raw[i],era:outcome[i],event};
    });
    check(results.filter(r=>r.event).length===score.local[p.id].events);
    return results;
  }
  const core={hour,version,keys,fields,units,features,supportedLatitude,startAt,endpoint,transform,extract,qualified,validate,predict,snapshot,replay};
  if(typeof module==='object') module.exports=core;
  else root.NDWeatherModel=core;
})(globalThis);
