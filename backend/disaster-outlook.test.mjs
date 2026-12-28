import {test} from 'node:test';
import assert from 'node:assert/strict';
import outlook from '../js/disaster-outlook.js';

const now=Date.UTC(2026,11,27,16);
const h=3600000, at=now+h;
const row={name:'Reference',lat:42,lon:5,issued:now-h,until:at};
const data=(series,attrs={})=>({checked:now,until:at,rows:[{...row,series,...attrs}]});

test('gaps, invalid units and expired guidance are never projected as zero',()=>{
  for(const key of ['river','drought','cyclone','quake']){
    assert.deepEqual(outlook.records(key,null,now),[]);
    assert.deepEqual(outlook.records(key,data([[now,null]]),now),[]);
    assert.deepEqual(outlook.records(key,data([[now,0,at,30]]),at),[]);
    assert.deepEqual(outlook.records(key,data([[now,0,at,30]]),now-h),[]);
  }
  const rows=outlook.records('river',data([[at,0,2],[at,-2,50],[at,34,null],[now-24*h,22,56]]),now);
  assert.deepEqual(rows[0].series,[[at,0,2]]);
  assert.equal(outlook.records('drought',data([[at,-4.7]]),now)[0].series[0][1],-4.7);
});

test('aftershocks retain original interval and reject superseded periods',()=>{
  const rows=outlook.records('quake',data([[now-h,.008,at],[now,.8,now],[now,20,at]]),now);
  assert.deepEqual(rows[0].series,[[now-h,.008,at]]);
  assert.deepEqual(outlook.records('quake',data([[now,.8,at]],{until:now}),now),[]);
});

test('track is anchored to first still-future forecast centre',()=>{
  const rows=outlook.records('cyclone',data([[now,60,20,20],[at,86,6,48],[at,2,120,4]]),now);
  assert.equal(rows[0].series.length,1);
  assert.deepEqual([rows[0].lat,rows[0].lon],[6,48]);
  for (const l of ['en','zh','es','fr','it','ja']) {
    for (const k of ['infoQuake','infoCyclone','infoRiver','infoDrought']) assert.ok(outlook.text(l,k));
  }
});
