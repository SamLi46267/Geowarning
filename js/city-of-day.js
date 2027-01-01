/* A daily editorial selection from public reports and model forecasts. */
(function (root) {
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const core=node?require('./forecast-core.js'):root.NDForecastCore;
  const reports=node?require('./reports.js'):root.NDReports;
  const day=24*core.hour, radius=300;
  const cityId=id=>typeof id==='string'&&/^(?:cn:\d{6}|world:[\w-]+|us:[A-Z]{2}:[\w-]+)$/.test(id);
  const date=at=>new Date(at).toISOString().slice(0,10);
  const photoLimit=256*1024;
  function photoFor(doc,id) {
    if(doc?.version!==1||!cityId(id)||doc.id!==id||typeof doc.jpeg!=='string'||
      doc.jpeg.length>Math.ceil(photoLimit/3)*4||!doc.jpeg.startsWith('/9j/')||
      doc.jpeg.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(doc.jpeg)||typeof doc.credit!=='string'||!doc.credit.trim()||doc.credit.length>240||
      typeof doc.license!=='string'||typeof doc.source!=='string'||typeof doc.licenseUrl!=='string')return null;
    try {
      const source=new URL(doc.source), license=new URL(doc.licenseUrl);
      if(source.protocol!=='https:'||source.host!=='commons.wikimedia.org'||source.username||source.password||
        !source.pathname.startsWith('/wiki/File:')||license.protocol!=='https:'||license.host!=='creativecommons.org'||
        license.username||license.password)return null;
      const cc=/^CC (BY(?:-SA)?) (\d\.\d)$/.exec(doc.license);
      if(!(cc&&license.pathname==='/licenses/'+cc[1].toLowerCase()+'/'+cc[2]+'/'||
        doc.license==='CC0'&&license.pathname==='/publicdomain/zero/1.0/'||
        doc.license==='Public domain'&&license.pathname==='/publicdomain/mark/1.0/'))return null;
    }catch{return null;}
    return doc;
  }
  function history(rows,now) {
    const valid=new Map(), first=Math.floor(now/day)*day-3*day;
    for(const row of Array.isArray(rows)?rows:[]) {
      if(!row||!cityId(row.id)||!Number.isSafeInteger(row.selectedAt)||row.selectedAt<first||row.selectedAt>now||
        row.day!==date(row.selectedAt)||!['gdacs','usgs'].every(k=>Number.isSafeInteger(row[k])&&row[k]>=0))continue;
      const w=row.weather;
      if(w!==null&&(!Array.isArray(w)||!['rain','gust','high','low','storm','ice','snow','heavy'].includes(w[0])||
        typeof w[1]!=='string'||w[1].length>32||!Number.isFinite(w[2])||w[2]<=0))continue;
      const before=valid.get(row.day);
      if(!before||before.selectedAt>row.selectedAt)valid.set(row.day,row);
    }
    return [...valid.values()].sort((a,b)=>a.selectedAt-b.selectedAt);
  }
  function blocked(rows,now) {
    const recent=[1,2,3].map(n=>rows.find(row=>row.day===date(now-n*day))?.id);
    return recent[0]&&recent.every(id=>id===recent[0])?recent[0]:null;
  }
  function rank(points,rows=[],now=Date.now(),previous=[]) {
    const exclude=blocked(history(previous,now),now);
    const nearby=reports.latest(rows).filter(r=>
      r.fresh===true && r.id && Number.isFinite(r.at) && r.at<=now+300000 &&
      Number.isFinite(r.checked) && r.checked<=now+300000 &&
      (r.source==='gdacs'?now-r.checked<30*60000:
        r.source==='usgs' && Number.isFinite(r.mag) && r.mag>=4.5 && now-r.at<day && now-r.checked<core.hour));
    const candidates=[];
    for(const point of points) {
      if(!cityId(point.id)||point.id===exclude)continue;
      const r=core.summarize(point,24,now);
      if(!r)continue;
      const weather=[
        ['rain',r.rain+' mm',r.rain>=25?2*r.rain/25:0],
        ['gust',r.gust+' km/h',r.gust>=60?2*r.gust/60:0],
        ['high',r.high+'°C',r.high>=35?2+(r.high-35)/5:0],
        ['low',r.low+'°C',r.low<=-10?2+(-10-r.low)/10:0],
        ...r.conditions.map(({key})=>[key,'',key==='snow'?1:2])
      ].sort((a,b)=>b[2]-a[2])[0];
      // Use the strongest weather signal so related forecast fields do not
      // count as several separate disasters.
      let score=Math.min(8,weather[2]), gdacs=0, usgs=0;
      for(const report of nearby) {
        const km=reports.distance(point,report);
        if(km>radius)continue;
        const weight=report.source==='usgs'?Math.min(6,1+2*(report.mag-4.5)):
          report.level==='red'?6:report.level==='orange'?3:1;
        score+=weight*(1-km/(2*radius));
        if(report.source==='usgs')usgs++;else gdacs++;
      }
      candidates.push({point,score,gdacs,usgs,weather:weather[2]>0?weather:null});
    }
    candidates.sort((a,b)=>b.score-a.score||a.point.id.localeCompare(b.point.id,'en'));
    if(!candidates.length)return null;
    const ties=candidates.filter(c=>c.score===candidates[0].score);
    return ties[Math.floor(now/day)%ties.length];
  }
  function daily(points,reports,previous,now=Date.now()) {
    const rows=history(previous,now), today=date(now), exclude=blocked(rows,now);
    // Once published, today's choice is shared by all visitors. Only an
    // invalid fourth consecutive selection can be replaced.
    const existing=rows.find(row=>row.day===today);
    if(existing&&existing.id!==exclude)return rows;
    const chosen=rank(points,reports,now,rows);
    const prior=rows.filter(row=>row.day!==today);
    if(!chosen)return prior;
    return [...prior,{day:today,id:chosen.point.id,selectedAt:now,gdacs:chosen.gdacs,usgs:chosen.usgs,weather:chosen.weather}];
  }
  function select(points,reports,previous,now=Date.now()) {
    const rows=history(previous,now), record=rows.find(row=>row.day===date(now)&&row.id!==blocked(rows,now));
    const point=record&&points.find(p=>p.id===record.id&&core.validPoint(p));
    if(point)return {...record,point};
    return rank(points,reports,now,rows);
  }
  const api={rank,daily,select,photoFor,photoLimit};
  if(node)module.exports=api;
  else root.NDCityOfDay=api;
})(globalThis);
