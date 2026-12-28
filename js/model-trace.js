/* Read-only forecast explanations. Simulations never modify scores, feeds or alerts. */
(function(root) {
  'use strict';
  const common=typeof module==='object';
  const core=common?require('./weather-model.js'):root.NDWeatherModel;
  const fusion=common?require('./weather-fusion.js'):root.NDWeatherFusion;
  const day=24*core.hour;
  const probability=v=>Number.isFinite(v) && v>=0 && v<=1;
  const date=time=>new Date(time).toISOString().slice(0,10);

  // A bad supplemental bundle must never take a validated GFS result down with it.
  function accepted(mix,base) {
    try { return fusion.validate(mix,base); } catch { return null; }
  }
  function trace(base,mix,key,data) {
    const i=core.keys.indexOf(key);
    const m=base?.results?.[key], blend=mix?.results[key];
    const verified=core.qualified(m);
    return {key, inputs:fusion.groups[i].slice(),
      weights:blend?.released?blend.weights.slice():[],
      skill:verified?m.skill:null, n:verified?m.n:null, values:null, calculation:null,
      support:base?.models?.[key]?.support?.slice() || null,
      reason:data.original==null?'base':data.combined==null?'unpaired':'', ...data};
  }

  function archive(history,replay,base,mix) {
    const places=[], cache=new Map();
    const empty={places,days:()=>[],get:()=>null};
    if(!Array.isArray(history?.points)) return empty;
    try { core.validate(base); } catch { return empty; }
    if(history.version!==1 || history.model!==base.model || history.sourceDigest!==base.sourceDigest ||
       history.weightsDigest!==base.weightsDigest || history.start!==Date.parse(base.begin+'T00:00:00Z')) return empty;
    mix=accepted(mix,base);
    const paired=mix && replay?.model===fusion.model &&
      replay.baseDigest===base.weightsDigest && replay.sourceDigest===mix.sourceDigest;
    const points=history.points.filter(p=>typeof p?.id==='string' && p.id);
    for(const {id,lat,lon,name,days} of points) {
      if(points.filter(p=>p.id===id).length!==1 || !core.supportedLatitude(lat) ||
         !Number.isFinite(lon) || Math.abs(lon)>180 || !Array.isArray(days) || !days.length ||
         !core.keys.some(k=>base.results[k]?.local?.[id]?.n===days.length)) continue;
      places.push({id,lat,lon,name:typeof name==='string'?name:id});
      cache.set(id,new Map());
    }

    // Validate only the selected series. Do not materialize a graph for
    // every combination of place, day and weather variable at startup.
    function rows(id,key) {
      const byKey=cache.get(id);
      if(!byKey || !core.keys.includes(key) || !base.results[key]?.places?.includes(id)) return null;
      if(!byKey.has(key)) {
        const place=places.find(p=>p.id===id);
        let observations;
        try { observations=core.replay({...history,points},base,place,key); }
        catch { observations=[]; }
        byKey.set(key,new Map(observations.map(row=>[date(row.time),row])));
      }
      return byKey.get(key);
    }
    function get(id,key,iso) {
      const row=rows(id,key)?.get(iso);
      if(!row) return null;
      const {time:start,probability:original,gfs,era}=row;
      const place=places.find(p=>p.id===id);
      const extra=paired && replay.points?.[id];
      // Day offsets and probabilities in ten-thousandths. Missing does
      // not mean zero. Never infer the individual model inputs from a score.
      const same=extra && extra.lat===place.lat && extra.lon===place.lon;
      const pair=same && extra.days?.[(start-history.start)/day];
      const raw=Array.isArray(pair) && pair.length===core.keys.length ? pair[core.keys.indexOf(key)] : null;
      const combined=original!==null && mix?.results[key].released && Number.isInteger(raw) &&
        raw>=0 && raw<=10000 ? raw/10000 : null;
      return trace(base,mix,key,{source:'archive',start,original,combined,gfs,era});
    }
    return {places, days:(id,key)=>Array.from(rows(id,key)?.keys() || []), get};
  }

  // Inputs come from the selected point's existing weather-panel snapshot or
  // its explicit request. Do not initiate a second fetch for the explorer.
  function live({bundle,mix,input,extra,now=Date.now()},key) {
    const i=core.keys.indexOf(key);
    if(i<0) return null;
    const start=core.startAt(now);
    const recent=v=>v?.start===start && Number.isSafeInteger(v.at) &&
      v.at<=now+60000 && now-v.at<6*core.hour;
    const result={source:'live',start,original:null,combined:null,gfs:null,era:null,values:null};
    mix=accepted(mix,bundle);
    if(recent(input)) {
      const paired=recent(extra)?extra:null;
      let prediction;
      const calculation={key};
      try { prediction=fusion.predict(mix,bundle,input,paired,calculation); }
      catch { return trace(bundle,null,key,result); }
      result.x=input.x.slice();
      result.at=input.at;
      result.extraAt=paired?.at ?? null;
      result.grid=input.grid?.slice() || null;
      result.original=prediction.original[key];
      if(result.original!==null) result.calculation=calculation;
      result.gfs=[Math.expm1(input.x[0]),input.x[1],input.x[2],-input.x[3]][i];
      if(prediction.used[key]) {
        result.combined=prediction.probabilities[key];
        result.values=Object.fromEntries(fusion.groups[i].map(k=>[k,paired.values[k][i]]));
      } else if(extra && !paired && result.original!==null) result.reason='delay';
    }
    return trace(bundle,mix,key,result);
  }

  // A worked example must stand on its own at its saved observation time.
  // A stale, incomplete or mismatched pair cannot be re-labelled as an example.
  function example(doc,bundle,mix,key) {
    if(doc?.version!==1 || !Number.isSafeInteger(doc.at) || doc.at<=0 ||
       doc.outlook?.points?.length!==1 || doc.extra?.points?.length!==1 ||
       doc.at!==Math.max(doc.outlook.at,doc.extra.at) ||
       doc.baseDigest!==bundle?.weightsDigest || doc.fusionDigest!==mix?.sourceDigest ||
       !core.keys.includes(key)) return null;
    const input=core.snapshot(doc.outlook,doc.point,doc.at);
    const extra=fusion.snapshot(doc.extra,doc.point,doc.at);
    if(!input || !extra) return null;
    const result=live({bundle,mix,input,extra,now:doc.at},key);
    if(!result.calculation?.fusion) return null;
    return {...result,source:'example',point:{...doc.point}};
  }

  function simulate(t,{disabled=[],delay=false,noFusion=false,noGfs=false,rain=null,overrides={}}={}) {
    // Archived daily scores lack the original features. Never backfill these
    // with the worked example, or impute missing provider values as zeros.
    const full=!!t?.calculation;
    const values=t?.values?{...t.values}:null;
    const calculation=full?{...t.calculation,fusion:null}:null;
    const answer=(value,reason,combined=false)=>{
      const result={value,reason,combined};
      if(t && t.source!=='archive') {
        result.values=values;
        result.calculation=value===null?null:calculation;
      }
      return result;
    };
    if(values) {
      for(const provider of t.inputs) {
        if(delay || disabled.includes(provider)) values[provider]=null;
        else if(Object.hasOwn(overrides,provider)) values[provider]=overrides[provider];
        else if(t.key==='precip' && rain!==null) values[provider]=rain;
      }
    }
    if(noGfs || !probability(t?.original)) return answer(null,'base');
    if(noFusion) return answer(t.original,'off');
    if(delay) return answer(t.original,'delay');
    if(!probability(t.combined)) return answer(t.original,t.reason || 'unpaired');
    if(t.inputs.some(k=>disabled.includes(k))) return answer(t.original,'disabled');

    const uniform=t.key==='precip' && rain!==null;
    const adjusted=values && t.inputs.some(k=>Object.hasOwn(overrides,k));
    if(!uniform && !adjusted) {
      if(full) calculation.fusion=t.calculation.fusion;
      return answer(t.combined,'',true);
    }

    // Rerun only the selected variable through the real fusion function.
    // Unrelated channels are absent. They are never counted as observations.
    const i=core.keys.indexOf(t.key);
    const rows=Object.fromEntries(Object.keys(fusion.providers).map(k=>[k,Array(4).fill(null)]));
    for(const k of t.inputs) rows[k][i]=values?values[k]:rain;
    const value=fusion.calculate({weights:t.weights,group:t.inputs},i,t.original,rows,calculation);
    return probability(value)?answer(value,uniform?'rain':'',true):answer(null,'invalid');
  }

  const api={archive,live,example,simulate};
  if(common) module.exports=api;
  else root.NDModelTrace=api;
})(globalThis);
