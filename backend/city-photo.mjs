import fs from 'node:fs';
import path from 'node:path';
import cityOfDay from '../js/city-of-day.js';
import reports from '../js/reports.js';

const headers = {'User-Agent':'GeoWarning/1.0 (https://geowarning.cn/; featured city image)'};
const filename = 'featured-city-photo.json';
const normal = s => String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const text = s => String(s||'').replace(/<[^>]+>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi,entity=>{
  const key=entity.slice(1,-1).toLowerCase();
  const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  if(Object.hasOwn(named,key))return named[key];
  const code=key.startsWith('#x')?parseInt(key.slice(2),16):Number(key.slice(1));
  return code>0&&code<=0x10ffff?String.fromCodePoint(code):' ';
}).replace(/\s+/g,' ').trim();

async function query(host, args, request) {
  const url=new URL('https://'+host+'/w/api.php');
  url.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',...args});
  const response=await request(url,{headers,signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('City photograph lookup unavailable');
  return (await response.json()).query?.pages||[];
}

function trustedImage(url) {
  try {
    const u=new URL(url);
    return u.protocol==='https:'&&['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.host)&&
      !u.username&&!u.password&&u.pathname.includes('/wikipedia/commons/');
  }catch{return false;}
}

async function jpeg(url,request) {
  if(!trustedImage(url))return null;
  const response=await request(url,{headers,signal:AbortSignal.timeout(10000)});
  if(!response.ok||response.url&&!trustedImage(response.url)||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||
    Number(response.headers.get('content-length'))>cityOfDay.photoLimit||!response.body) {
    await response.body?.cancel();
    return null;
  }
  const chunks=[];
  let size=0;
  for await(const chunk of response.body) {
    size+=chunk.length;
    if(size>cityOfDay.photoLimit)return null;
    chunks.push(chunk);
  }
  const data=Buffer.concat(chunks,size);
  return data.length>4&&data[0]===255&&data[1]===216&&data[2]===255&&data.at(-2)===255&&data.at(-1)===217?data.toString('base64'):null;
}

export async function findCityPhoto(point,request=fetch) {
  const name=point.name.replace(/\s+/g,' ').trim();
  const articles=await query('en.wikipedia.org',{
    titles:[name,name+' (city)'].join('|'),redirects:'1',prop:'coordinates|pageimages|images|pageprops',
    coprimary:'primary',piprop:'name',pilicense:'free',imlimit:'100',ppprop:'disambiguation'
  },request);
  // A title match alone can describe a different city with the same name.
  const article=articles.find(p=>!p.missing&&!Object.hasOwn(p.pageprops||{},'disambiguation')&&
    p.coordinates?.some(c=>c.globe==='earth'&&reports.distance(point,{lat:c.lat,lon:c.lon})<=75));
  if(!article)return null;
  const views=(article.images||[]).map(i=>i.title).filter(title=>/\.jpe?g$/i.test(title)&&
    normal(title).includes(normal(name))&&/\b(skyline|cityscape|panorama|aerial|view|from|with)\b/i.test(title));
  const names=[...new Set([...views.slice(0,4),...(article.pageimage?['File:'+article.pageimage]:[])])].filter(s=>/\.jpe?g$/i.test(s));
  if(!names.length)return null;
  const files=await query('commons.wikimedia.org',{
    titles:names.join('|'),redirects:'1',prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'960',
    iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|Attribution|Restrictions'
  },request);
  for(const title of names) {
    const info=files.find(f=>normal(f.title)===normal(title))?.imageinfo?.[0];
    const meta=info?.extmetadata||{}, get=key=>meta[key]?.value;
    if(info?.mime!=='image/jpeg'||!(info.thumbwidth>=600&&info.thumbheight>0&&info.thumbwidth/info.thumbheight>=1.2)||text(get('Restrictions')))continue;
    let license=text(get('LicenseShortName')), licenseUrl=get('LicenseUrl');
    if(/^CC0(?: 1\.0)?$/.test(license)) {license='CC0';licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/';}
    else if(license==='Public domain')licenseUrl='https://creativecommons.org/publicdomain/mark/1.0/';
    else if(!/^CC BY(?:-SA)? \d\.\d$/.test(license))continue;
    const credit=text(get('Attribution')||get('Artist'))||(['CC0','Public domain'].includes(license)?'Wikimedia Commons':'');
    if(!credit||credit.length>240||typeof licenseUrl!=='string')continue;
    licenseUrl=licenseUrl.replace(/^http:\/\//,'https://').replace(/\/?$/,'/');
    if(!licenseUrl.startsWith('https://creativecommons.org/'))continue;
    const image=await jpeg(info.thumburl,request).catch(()=>null);
    const doc={version:1,id:point.id,source:info.descriptionurl,credit,license,licenseUrl,jpeg:image};
    if(cityOfDay.photoFor(doc,point.id))return doc;
  }
  return null;
}

export async function publishCityPhoto(root,point,now=Date.now(),request=fetch) {
  const day=new Date(now).toISOString().slice(0,10), file=path.join(root,'public-data',filename);
  let previous;
  try {previous=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}
  if(cityOfDay.photoFor(previous,point.id))return previous;
  if(previous?.id===point.id&&previous.day===day)return null;
  const photo=await findCityPhoto(point,request).catch(()=>null);
  // Publish one bounded, self-contained image with its city ID and credits.
  const doc=photo?{...photo,day}:{version:1,id:point.id,day};
  try {
    fs.writeFileSync(file+'.tmp',JSON.stringify(doc));
    fs.renameSync(file+'.tmp',file);
  }finally {if(fs.existsSync(file+'.tmp'))fs.unlinkSync(file+'.tmp');}
  return photo;
}
