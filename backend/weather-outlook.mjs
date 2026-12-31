// Opt-in, fixed public points only. Does not run on a scheduler or touch existing feeds.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalog} from './forecast.mjs';
import model from '../js/weather-model.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const previewFile=path.join(root,'public-data/weather-outlook.json');
const modelFile=path.join(root,'public-data/weather-model.json');
const snapshotSlots=6;

export async function collect(points,{request=fetch,now=Date.now}={}) {
  const at=now(), start=model.startAt(at);
  if(!points.length || points.length>210 || new Set(points.map(p=>p.id)).size!==points.length)
    throw Error('Missing or duplicate weather reference');
  const results=[];
  for(let i=0;i<points.length;i+=16) {
    const batch=points.slice(i,i+16);
    const response=await request(model.endpoint(batch,start,snapshotSlots),{
      signal:AbortSignal.timeout(30000),redirect:'error',credentials:'omit',
      headers:{'User-Agent':'GeoWarning-model/1.0 (https://github.com/SamLi46267/Geowarning)'}
    });
    if(response.status!==200) throw Error('Weather provider returned '+response.status);
    const payload=await response.json();
    const records=Array.isArray(payload)?payload:[payload];
    if(records.length!==batch.length) throw Error('Incomplete GFS batch');
    batch.forEach(({id,lat,lon},i)=>{
      const data=records[i];
      if((data?.location_id??0)!==i) throw Error('Unmatched GFS response');
      // Preserve full precision around tree splits. A partial batch must not replace a valid one.
      const x=model.extract(data,{lat,lon},start,snapshotSlots);
      results.push({id,lat,lon,grid:[data.latitude,data.longitude],x});
    });
  }
  if(start!==model.startAt(now())) throw Error('Hour rolled over during preparation');
  return {version:1,model:model.version,at,start,points:results};
}

export function save(bundle,outlook,file=previewFile) {
  if(!outlook.points.length || outlook.points.some(p=>!model.snapshot(outlook,p,outlook.at)))
    throw Error('Invalid public forecast');
  for(const row of outlook.points) {
    if(row.x.length!==snapshotSlots) throw Error('Incomplete hourly forecasts');
    row.x.forEach(x=>model.predict(bundle,x));
  }
  if(fs.existsSync(file) && JSON.parse(fs.readFileSync(file)).at>=outlook.at)
    throw Error('Existing forecast is newer');
  fs.writeFileSync(file+'.tmp',JSON.stringify(outlook)+'\n');
  fs.renameSync(file+'.tmp',file);
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(!process.argv.includes('--fetch')) {
    console.log('Use --fetch for the 26 evaluation points. Add --all for every eligible public point.');
  } else {
    const bundle=model.validate(JSON.parse(fs.readFileSync(modelFile)));
    const points=catalog();
    const evaluated=points.filter(p=>bundle.results.precip.places.includes(p.id));
    if(evaluated.length!==bundle.results.precip.places.length || evaluated.length>26) throw Error('Reference sites changed');
    const selected=process.argv.includes('--all')?points.filter(p=>model.supportedLatitude(p.lat)):evaluated;
    // Reserve free research capacity before the first request. A failed batch still counts.
    const ledger=path.join(root,'backend/data/gfs24/requests.jsonl');
    fs.mkdirSync(path.dirname(ledger),{recursive:true});
    const now=Date.now()/1000;
    const requests=fs.existsSync(ledger)?fs.readFileSync(ledger,'utf8').split('\n').filter(Boolean).map(v=>JSON.parse(v)):[];
    for(const [span,limit] of [[60,360],[3600,4300],[86400,8200]]) {
      const recent=requests.filter(([t])=>now-t<span).reduce((n,[,count])=>n+count,0);
      if(recent+selected.length>limit) throw Error('Insufficient free research capacity. Keep the previous snapshot.');
    }
    fs.appendFileSync(ledger,JSON.stringify([now,selected.length])+'\n');
    const outlook=await collect(selected);
    save(bundle,outlook);
    console.log('Prepared',outlook.points.length,'public reference points for',new Date(outlook.start).toISOString());
  }
}
