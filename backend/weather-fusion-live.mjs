// Opt-in preview snapshot for the 26 public evaluation points. No scheduler or visitor data.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalog} from './forecast.mjs';
import fusion from '../js/weather-fusion.js';
import core from '../js/weather-model.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dest=path.join(root,'public-data/weather-fusion-live.json');
const count=6;

export async function collect(points,{request=fetch,now=Date.now,reference=false}={}) {
  if(!points.length || points.length>26 || new Set(points.map(p=>p.id)).size!==points.length)
    throw Error('Unexpected reference points');
  const at=now(),start=core.startAt(at);
  const rows=[];
  for(let begin=0;begin<points.length;begin+=5) {
    const batch=points.slice(begin,begin+5);
    const response=await request(fusion.endpoint(batch,start,count,reference),{
      signal:AbortSignal.timeout(35000),redirect:'error',credentials:'omit',
      headers:{'User-Agent':'GeoWarning-model/1.0 (https://github.com/SamLi46267/Geowarning)'}
    });
    if(response.status!==200) throw Error('Forecast provider returned '+response.status);
    const payload=await response.json(),items=Array.isArray(payload)?payload:[payload];
    if(items.length!==batch.length) throw Error('Incomplete multi-model batch');
    batch.forEach(({id,lat,lon},i)=>{
      const item=items[i];
      if((item?.location_id??0)!==i) throw Error('Forecast points out of order');
      const values=fusion.extract(item,{lat,lon},start,count,reference);
      rows.push({id,lat,lon,grid:[item.latitude,item.longitude],values});
    });
  }
  if(start!==core.startAt(now())) throw Error('Preview must be refreshed after the hour changes');
  return {version:1,model:fusion.model,providers:reference?fusion.references:fusion.providers,at,start,points:rows};
}

export function save(doc,file=dest,reference=false) {
  // Weighted groups require every contributing forecast. For side-by-side
  // guidance, record gaps explicitly, never carry an amount across hours.
  const groups=reference?fusion.refGroups:fusion.groups;
  if(!doc?.points?.length || doc.points.some(row=>!fusion.snapshot(doc,row,doc.at,reference) ||
    row.values.length!==count || row.values.some((values,h)=>{
      if(!fusion.snapshot(doc,row,doc.start+h*core.hour+doc.at%core.hour,reference)) return true;
      return groups.some((group,i)=>{
        const missing=key=>!Number.isFinite(values?.[key]?.[i]);
        return reference?group.every(missing):group.some(missing);
      });
    }))) throw Error('Missing model inputs');
  if(fs.existsSync(file)) {
    const existing=JSON.parse(fs.readFileSync(file));
    if(existing.at>=doc.at || existing.points.some(p=>!fusion.snapshot(doc,p,doc.at,reference)))
      throw Error('Keep existing preview data');
  }
  fs.writeFileSync(file+'.tmp',JSON.stringify(doc)+'\n');
  fs.renameSync(file+'.tmp',file);
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(!process.argv.includes('--fetch')) {
    console.log('Use --fetch to reserve research budget and fetch the public evaluation points.');
  } else {
    const model=core.validate(JSON.parse(fs.readFileSync(path.join(root,'public-data/weather-model.json'))));
    const ids=model.results.precip.places;
    const evaluated=catalog().filter(p=>ids.includes(p.id));
    if(evaluated.length!==26 || evaluated.length!==ids.length) throw Error('Reference sites changed');
    const ledger=path.join(root,'backend/data/gfs24/requests.jsonl');
    const requests=fs.readFileSync(ledger,'utf8').split('\n').filter(Boolean).map(v=>JSON.parse(v));
    const reference=process.argv.includes('--references');
    const examples=['cn:110100','world:tokyo','world:london','us:NC'];
    const points=reference && !process.argv.includes('--all')?evaluated.filter(p=>examples.includes(p.id)):evaluated;
    const at=Date.now()/1000,units=points.length*Object.keys(reference?fusion.references:fusion.providers).length;
    for(const [span,limit] of [[60,360],[3600,4300],[86400,8200]]) {
      if(requests.reduce((n,[t,c])=>at-t<span?n+c:n,0)+units>limit)
        throw Error('Insufficient free research capacity. Keep the previous snapshot.');
    }
    fs.appendFileSync(ledger,JSON.stringify([at,units])+'\n');
    const doc=await collect(points,{reference});
    for(const [i,group] of (reference?fusion.refGroups:fusion.groups).entries()) {
      console.log(core.keys[i],group.map(k=>[k,doc.points.filter(p=>p.values.every(v=>Number.isFinite(v[k][i]))).length]));
    }
    save(doc,reference?path.join(root,'public-data/weather-guidance.json'):dest,reference);
    console.log('Prepared',doc.points.length,'locations at',new Date(doc.start).toISOString());
  }
}
