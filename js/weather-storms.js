/* NOAA ProbSevere 3.0 predictions describe storm objects, never a local warning.
   The browser fetches the same national feed for everyone. No coordinates leave the page. */
(function(root) {
  'use strict';
  const base='https://noaa-mrms-pds.s3.amazonaws.com/';
  const minute=60000, lifetime=10*minute;
  const permitted=p=>Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
    p.lat>=24 && p.lat<=50 && p.lon>=-125 && p.lon<=-66;
  const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace('T','_').slice(0,15);
  function check(test) {
    if(!test) throw Error('Missing or expired storm guidance');
  }
  function parse(s) {
    check(/^\d{8}_\d{6}$/.test(s));
    const ms=Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8),+s.slice(9,11),+s.slice(11,13),+s.slice(13));
    check(stamp(ms)===s);
    return ms;
  }
  function recent(ms,now) {return Number.isFinite(ms) && ms<=now && now-ms<lifetime;}
  function newest(contents,now) {
    let at=-1,key;
    for(const match of contents.matchAll(/<Key>(ProbSevere\/(\d{8})\/MRMS_PROBSEVERE_(\d{8}_\d{6})\.json)<\/Key>/g)) {
      if(!match[3].startsWith(match[2])) continue;
      const ms=parse(match[3]);
      if(recent(ms,now) && ms>at) {at=ms;key=match[1];}
    }
    return key?{key,at}:null;
  }
  async function read(url,signal,limit,asJSON=false) {
    const res=await fetch(url,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    check(res.ok && Number(res.headers.get('content-length')||0)<=limit);
    const body=await res.text();
    check(body.length<=limit);
    return asJSON?JSON.parse(body):body;
  }
  async function request(now=Date.now) {
    const ctrl=new AbortController(),handle=setTimeout(()=>ctrl.abort(),11000);
    try {
      const time=now();
      const from=stamp(time-lifetime);
      // A UTC day has fewer than 1,000 two-minute products. Limit the listing to the last ten minutes.
      const url=base+'?list-type=2&prefix=ProbSevere/&max-keys=20&start-after=ProbSevere/'+from.slice(0,8)+'/MRMS_PROBSEVERE_'+from+'.json';
      const item=newest(await read(url,ctrl.signal,100000),time);
      check(item);
      const data=await read(base+item.key,ctrl.signal,12000000,true);
      check(recent(item.at,now()) && data?.product==='ProbSevere 3.0' && data.validTime===stamp(item.at)+' UTC' &&
        data.source==='NOAA/NCEP Central Operations' && data.type==='FeatureCollection' && Array.isArray(data.features));
      return {at:item.at,features:data.features};
    } finally {clearTimeout(handle);}
  }
  function contains(ring,p) {
    check(Array.isArray(ring) && ring.length>=4 && ring[0]?.[0]===ring.at(-1)?.[0] && ring[0]?.[1]===ring.at(-1)?.[1]);
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const [x,y]=ring[i], [prevX,prevY]=ring[j];
      check(Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)<=180 && Math.abs(y)<=90);
      if((y>p.lat)!==(prevY>p.lat) && p.lon<(prevX-x)*(p.lat-y)/(prevY-y)+x) inside=!inside;
    }
    return inside;
  }
  function select(doc,p,now) {
    check(permitted(p) && recent(doc.at,now) && Array.isArray(doc.features));
    const hits=[];
    for(const item of doc.features) {
      const shape=item?.geometry, rings=shape?.coordinates;
      check(shape?.type==='Polygon' && Array.isArray(rings) && rings.length);
      if(!contains(rings[0],p) || rings.slice(1).some(r=>contains(r,p))) continue;
      const probs=['probsevere','probhail','probwind','probtor'].map(k=>{
        const v=item.models?.[k]?.PROB;
        check(['string','number'].includes(typeof v) && /^(?:100|[1-9]?[0-9])$/.test(String(v)));
        return Number(v);
      });
      hits.push(probs);
    }
    return hits;
  }
  const api={permitted,request,select,newest,recent,lifetime};
  if(typeof module==='object') module.exports=api;
  else root.NDWeatherStorms=api;
})(globalThis);
