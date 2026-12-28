/* Separate from alert issuance. Only complete, paired, validated weather estimates can replace a base value. */
(function(root) {
  'use strict';
  const core=typeof module==='object'?require('./weather-model.js'):root.NDWeatherModel;
  const {hour,keys,startAt}=core;
  const providers={aifs:'ecmwf_aifs025_single',aifsEns:'ecmwf_aifs025_ensemble_mean',ifs:'ecmwf_ifs025',
    icon:'icon_global',gem:'gem_global',cma:'cma_grapes_global'};
  const labels={aifs:'ECMWF AIFS',aifsEns:'ECMWF AIFS ENS μ',ifs:'ECMWF IFS',icon:'DWD ICON',gem:'ECCC GEM',cma:'CMA GRAPES'};
  const all=Object.keys(providers), groups=[all,['icon','gem','cma'],all,['aifs','ifs','icon','gem']];
  // Additional guidance has not passed the frozen training protocol. No weights.
  const references={nativeIFS:'ecmwf_ifs',ifsEns:'ecmwf_ifs025_ensemble_mean',gsm:'jma_gsm',
    ukmo:'ukmo_global_deterministic_10km',arpege:'meteofrance_arpege_world'};
  const referenceNames={nativeIFS:'ECMWF IFS 9 km',ifsEns:'ECMWF IFS ENS μ',gsm:'JMA GSM',
    ukmo:'UK Met Office',arpege:'Météo-France ARPEGE'};
  const refKeys=Object.keys(references),refGroups=[refKeys,['ukmo','arpege'],refKeys,refKeys];
  const model='weather-combination-v1';
  const variables=['temperature_2m','precipitation','wind_gusts_10m'];
  const units=['°C','mm','km/h'];
  const fields=[1,2].flatMap(d=>variables.map(k=>k+'_previous_day'+d));
  const bounds=[[-100,70],[0,1000],[0,600]];
  const valid=(v,lo,hi)=>Number.isFinite(v) && lo<=v && v<=hi;
  const point=p=>valid(p?.lat,-90,90) && valid(p.lon,-180,180);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function check(ok) {
    if(!ok) throw Error('Unmatched multi-model forecast');
  }
  function nearby(p,coords,tolerance=.60) {
    if(!point(p) || !Array.isArray(coords) || coords.length!==2) return false;
    const [lat,lon]=coords;
    if(!point({lat,lon})) return false;
    const d=Math.abs(p.lon-lon);
    return Math.hypot(p.lat-lat,Math.min(d,360-d)*Math.cos(lat*Math.PI/180))<=tolerance;
  }
  function endpoint(points,start,count=1,reference=false) {
    check(Array.isArray(points) && points.length>0 && points.length<=10 && points.every(point));
    check(Number.isSafeInteger(start) && start%hour===0 && Number.isInteger(count) && count>=1 && count<=6);
    const stamp=ms=>new Date(ms).toISOString().slice(0,16);
    const params=new URLSearchParams({
      latitude:points.map(p=>p.lat.toFixed(3)).join(','),longitude:points.map(p=>p.lon.toFixed(3)).join(','),
      models:Object.values(reference?references:providers).join(','),hourly:fields.join(','),timeformat:'unixtime',timezone:'GMT',
      start_hour:stamp(start+hour),end_hour:stamp(start+(23+count)*hour)
    });
    return 'https://previous-runs-api.open-meteo.com/v1/forecast?'+params;
  }
  function extract(response,p,start,count=1,reference=false) {
    const h=response?.hourly, u=response?.hourly_units, length=count+23;
    check(Number.isInteger(count) && count>=1 && count<=6 && Number.isSafeInteger(start) && start%hour===0 &&
      nearby(p,[response?.latitude,response?.longitude]) && response.utc_offset_seconds===0 &&
      u?.time==='unixtime' && Array.isArray(h?.time) && h.time.length===length &&
      h.time.every((v,i)=>Number.isSafeInteger(v) && v*1000===start+(i+1)*hour));
    return Array.from({length:count},(_,offset)=>{
      const values={};
      for(const key of reference?refKeys:all) {
        function hours(i) {
          const row=[];
          for(let d=0;d<2;d++) {
            const f=fields[i+3*d]+'_'+(reference?references:providers)[key];
            const series=h[f];
            if(u[f]!==units[i] || !Array.isArray(series) || series.length!==length) return null;
            for(let j=0;j<12;j++) {
              const v=series[offset+12*d+j];
              if(!valid(v,...bounds[i])) return null;
              row.push(v);
            }
          }
          return row;
        }
        const t=hours(0),rain=hours(1),gust=(reference?refGroups:groups)[1].includes(key)?hours(2):null;
        values[key]=[rain?Number(rain.reduce((a,v)=>a+v,0).toFixed(4)):null,
          gust?Math.max(...gust):null,t?Math.max(...t):null,t?Math.min(...t):null];
      }
      return values;
    });
  }
  function rowOK(values,reference=false) {
    return (reference?refKeys:all).every(k=>{
      const row=values?.[k];
      return Array.isArray(row) && row.length===4 &&
        row.every((v,i)=>v===null || valid(v,...[[0,24000],[0,600],[-100,70],[-100,70]][i])) &&
        (row[2]==null || row[3]==null || row[2]>=row[3]);
    });
  }
  function snapshot(doc,p,now,reference=false) {
    if(!p?.id || !point(p) || doc?.model!==model || doc.version!==1 || !same(doc.providers,reference?references:providers) ||
       !Number.isSafeInteger(doc.at) || doc.at>now+60000 || now-doc.at>=6*hour || doc.start!==startAt(doc.at) ||
       !Array.isArray(doc.points)) return null;
    const rows=doc.points.filter(row=>row?.id===p.id);
    const row=rows[0],start=startAt(now),slot=(start-doc.start)/hour;
    if(rows.length!==1 || row.lat!==p.lat || row.lon!==p.lon || !nearby(p,row.grid) || slot<0 || slot>=6 ||
        !Array.isArray(row.values) || !rowOK(row.values[slot],reference)) return null;
    return {start,at:doc.at,values:row.values[slot]};
  }
  function paired(s) {
    return Number.isInteger(s?.n) && s.n>0 && Number.isInteger(s.events) && s.events>=0 && s.events<=s.n &&
      valid(s.before,0,1) && valid(s.after,0,1) && valid(s.originalECE,0,1) && valid(s.ece,0,1) &&
      (s.before===0?s.skill===null:Number.isFinite(s.skill) && Math.abs(s.skill-1+s.after/s.before)<1e-7);
  }
  function qualified(r,i) {
    return r?.released===true && same(r.group,groups[i]) && paired(r) && r.events>=40 &&
      Number.isInteger(r.fitEvents) && r.fitEvents>=20 && r.fitEvents<=r.windows && Number.isInteger(r.eligible) &&
      r.n<=r.eligible && r.n>=.9*r.eligible && r.skill>0 && r.ece<=r.originalECE+.01 &&
      Array.isArray(r.ci) && r.ci.length===2 && valid(r.ci[0],Number.MIN_VALUE,1) && valid(r.ci[1],r.ci[0],1) &&
      paired(r.unseen) && r.unseen.n<=r.n && r.unseen.skill>0 && validWeights(r,i);
  }
  function validWeights(r,i) {
    const w=r?.weights;
    return Array.isArray(w) && w.length===groups[i].length+2 && w.every(Number.isFinite) &&
      valid(w[1],.35,1.2) && w.slice(2).every(v=>v>=0);
  }
  function validate(bundle,base) {
    check(bundle?.version===1 && bundle.model===model && same(bundle.providers,providers) &&
      bundle.baseDigest===base.weightsDigest && /^[a-f0-9]{64}$/.test(bundle.sourceDigest) &&
      keys.every((k,i)=>{
        const r=bundle.results?.[k];
        return same(r?.group,groups[i]) && (r.released===false || qualified(r,i));
      }));
    return bundle;
  }
  function calculate(r,i,p,values,inspect) {
    if(inspect) inspect.fusion=null;
    if(!valid(p,0,1) || !rowOK(values) || !validWeights(r,i) || !same(r.group,groups[i])) return null;
    const original=Math.min(1-1e-6,Math.max(1e-6,p));
    const baseLogit=Math.log(original/(1-original)),baseContribution=r.weights[1]*baseLogit;
    const terms=inspect && [];
    let z=r.weights[0]+baseContribution;
    for(const [j,k] of groups[i].entries()) {
      const v=values[k][i];
      if(!Number.isFinite(v)) return null;
      const x=i===0?Math.log1p(v)-Math.log1p(25):i===1?(v-60)/10:i===2?(v-35)/5:(-v-10)/5;
      const contribution=r.weights[j+2]*x;
      z+=contribution;
      if(terms) terms.push({provider:k,value:v,transformed:x,weight:r.weights[j+2],contribution});
    }
    if(!Number.isFinite(z)) return null;
    const denominator=1+Math.exp(-z),combined=.2*p+.8/denominator;
    if(inspect) inspect.fusion={bias:r.weights[0],baseLogit,baseWeight:r.weights[1],
      baseContribution,terms,z,probability:1/denominator,combined};
    return combined;
  }
  function predict(bundle,base,input,extra,inspect) {
    const original=core.predict(base,input.x,inspect), probabilities={...original}, used={};
    if(!bundle || extra?.start!==input.start || !rowOK(extra?.values)) return {original,probabilities,used};
    try { validate(bundle,base); } catch { return {original,probabilities,used}; }
    keys.forEach((k,i)=>{
      const r=bundle.results[k];
      if(!qualified(r,i)) return;
      const v=calculate(r,i,original[k],extra.values,inspect?.key===k?inspect:null);
      if(v!=null) {probabilities[k]=v;used[k]=true;}
    });
    return {original,probabilities,used};
  }
  function native(doc,p,now) {
    if(!p?.id || doc?.version!==1 || doc.product!=='tpg25' || !same(doc.models,['aifs-ens','ifs']) ||
        !Array.isArray(doc.points) || !Number.isSafeInteger(doc.start) || doc.start%(12*hour)!==0 ||
        doc.cycle!==doc.start-12*hour || now<doc.start || now>=doc.start+12*hour ||
        !Number.isSafeInteger(doc.at) || doc.at<doc.start || doc.at>now+60000) return null;
    const matches=doc.points.filter(row=>row?.id===p.id);
    const row=matches[0];
    if(matches.length!==1 || row.lat!==p.lat || row.lon!==p.lon || !nearby(p,row.grid,.19) ||
       !Array.isArray(row.percent) || row.percent.length!==2 || !row.percent.every(v=>valid(v,0,100))) return null;
    return {percent:row.percent,grid:row.grid,cycle:doc.cycle,start:doc.start};
  }
  const api={model,providers,labels,groups,references,referenceNames,refGroups,endpoint,extract,snapshot,validate,calculate,predict,qualified,paired,native};
  if(typeof module==='object') module.exports=api;
  else root.NDWeatherFusion=api;
})(globalThis);
