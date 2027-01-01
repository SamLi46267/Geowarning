import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cityOfDay from '../js/city-of-day.js';
import { findCityPhoto, publishCityPhoto } from './city-photo.mjs';

const point={id:'world:london',name:'London',lat:51.507,lon:-.128};
const at=Date.UTC(2027,0,1), jpeg=Buffer.from([255,216,255,224,0,255,217]);
const url='https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/London.jpg/960px-London.jpg';
const page={title:'London',coordinates:[{lat:51.5,lon:-.12,globe:'earth'}],pageimage:'London.jpg',
  images:[{title:'File:London skyline.jpg'}]};
const info={mime:'image/jpeg',thumbwidth:960,thumbheight:540,thumburl:url,
  descriptionurl:'https://commons.wikimedia.org/wiki/File:London.jpg',extmetadata:{
    Artist:{value:'<a href="https://example.com">Jane &amp; Lee</a>'},
    LicenseShortName:{value:'CC BY-SA 4.0'}, LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}}};
const response=pages=>Response.json({query:{pages}});
function fixture(calls,{article=page,image=info,bytes=jpeg}={}) {
  return async resource=>{
    const u=new URL(resource);calls.push(u.host);
    if(u.host==='en.wikipedia.org')return response([article]);
    if(u.host==='commons.wikimedia.org')return response([
      {title:'File:London skyline.jpg',imageinfo:[{...image,extmetadata:{...image.extmetadata,Restrictions:{value:'restricted'}}}]},
      {title:'File:London.jpg',imageinfo:[image]}
    ]);
    return new Response(bytes,{headers:{'Content-Type':'image/jpeg'}});
  };
}

test('city photo verifies the article coordinates, free photo license, attribution and JPEG',async()=>{
  const calls=[],photo=await findCityPhoto(point,fixture(calls));
  assert.deepEqual(calls,['en.wikipedia.org','commons.wikimedia.org','upload.wikimedia.org']);
  assert.equal(photo.id,point.id);
  assert.equal(photo.credit,'Jane & Lee');
  assert.equal(photo.license,'CC BY-SA 4.0');
  assert.equal(photo.jpeg,jpeg.toString('base64'));
  assert.equal(cityOfDay.photoFor(photo,point.id),photo);
  assert.equal(cityOfDay.photoFor(photo,'world:mumbai'),null);
  assert.equal(cityOfDay.photoFor({...photo,source:'https://example.com/File:London.jpg'},point.id),null);
  assert.equal(cityOfDay.photoFor({...photo,licenseUrl:'https://creativecommons.org/licenses/by/4.0/'},point.id),null);
});

test('city photograph lookup rejects the wrong geography, restricted media and oversized or invalid image data',async()=>{
  const calls=[];
  assert.equal(await findCityPhoto(point,fixture(calls,{article:{...page,coordinates:[{lat:42,lon:-81,globe:'earth'}]}})),null);
  assert.deepEqual(calls,['en.wikipedia.org']);
  assert.equal(await findCityPhoto(point,fixture([],{image:{...info,extmetadata:{...info.extmetadata,Restrictions:{value:'restricted'}}}})),null);
  assert.equal(await findCityPhoto(point,fixture([],{image:{...info,thumburl:'https://example.com/photo.jpg'}})),null);
  assert.equal(await findCityPhoto(point,fixture([],{bytes:Buffer.alloc(cityOfDay.photoLimit+1)})),null);
  assert.equal(await findCityPhoto(point,fixture([],{bytes:Buffer.from('not a photo')})),null);
});

test('publication reuses a licensed photo for the same city, limits failed attempts and leaves no stale matching image',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forecast-photo-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const folder=path.join(root,'public-data'),file=path.join(folder,'featured-city-photo.json');
  fs.mkdirSync(folder);
  const calls=[],photo=await publishCityPhoto(root,point,at,fixture(calls));
  assert.ok(photo);
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(saved.id,point.id);
  assert.equal((await publishCityPhoto(root,point,at+86400000,fixture(calls))).jpeg,photo.jpeg);
  assert.equal(calls.length,3);
  const next={...point,id:'world:paris',name:'Paris',lat:48.85,lon:2.35};
  assert.equal(await publishCityPhoto(root,next,at+86400000,fixture(calls)),null);
  assert.equal(await publishCityPhoto(root,next,at+86400000+3600000,fixture(calls)),null);
  assert.equal(calls.length,4);
  assert.equal(cityOfDay.photoFor(JSON.parse(fs.readFileSync(file,'utf8')),point.id),null);
  assert.deepEqual(fs.readdirSync(folder),['featured-city-photo.json']);
});
