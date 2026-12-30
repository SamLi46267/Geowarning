import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyBatch, newerSnapshot } from './apply-current-alerts.mjs';
import { needsRecovery } from './global-due.mjs';
import { collectNws } from './collect-nws.mjs';

const now = Date.parse('2026-12-22T14:00:00Z');
const at = minutes => new Date(now + minutes * 60000).toISOString();
function nws(m) {
  return { type:'FeatureCollection', checkedAt:at(m), updated:at(m - 1), features:[] };
}
function quake(m) {
  return { source:'USGS', fetchedAt:at(m), generatedAt:at(m - 1), period:'day',
    summary:{count:1,total:1}, earthquakes:[{id:'q', latitude:20, longitude:120,
      timestamp:now - 600000, magnitude:3.2, depth_km:11, place:'Test'}] };
}
function gdacs(m) {
  return { type:'FeatureCollection', source:'GDACS', currentFeed:'https://www.gdacs.org/xml/rss.xml',
    feedPublishedAt:at(m - 1), checkedAt:at(m), count:0, features:[] };
}
const providers = [
  ['quake', quake, 'generatedAt'],
  ['gdacs', gdacs, 'feedPublishedAt'],
  ['nws', nws, 'updated']
];
for (const [key, snapshot, field] of providers) {
  test(key + ' rejects out-of-order responses and older provider versions despite newer fetch times', () => {
    const next = snapshot(0), earlier = snapshot(-5);
    assert.equal(newerSnapshot(key, next, earlier, now), true);
    assert.equal(newerSnapshot(key, earlier, next, now), false);
    assert.equal(newerSnapshot(key, next, next, now), false);
    assert.equal(newerSnapshot(key, {...next, [field]:at(-8)}, earlier, now), false);
    assert.equal(newerSnapshot(key, {...next, [field]:earlier[field]}, earlier, now), true);
    for (const bad of ['broken', null, at(20)]) {
      assert.throws(() => newerSnapshot(key, {...next, [field]:bad}, earlier, now));
    }
  });
}

test('incomplete responses do not become all-clear snapshots', async () => {
  assert.throws(() => newerSnapshot('quake', {...quake(0), earthquakes:[]}, quake(-1), now));
  assert.throws(() => newerSnapshot('gdacs', {...gdacs(0), count:2}, gdacs(-1), now));
  assert.throws(() => newerSnapshot('nws', {...nws(0), pagination:{next:'page2'}}, nws(-1), now));
  for (const field of ['numberMatched','numberReturned','count']) {
    await assert.rejects(collectNws(async () => Response.json({...nws(0), [field]:2}), () => now), /Incomplete/);
  }
  const first = {...nws(0), pagination:{next:'?cursor=2'}};
  await assert.rejects(collectNws(async url => Response.json(url.includes('cursor') ? nws(-5) : first),
    () => now), /changed/);
  await assert.rejects(collectNws(async url => {
    if (url.includes('cursor')) throw Error('interrupted');
    return Response.json(first);
  }, () => now), /interrupted/);
});

test('overlapping collections keep each winning feed and history, isolating interrupted writes', t => {
  const dir = mkdtempSync(join(tmpdir(),'gw-current-alerts-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const src = join(dir,'src'), dest = join(dir,'dest');
  const save = (base,name,data) => writeFileSync(join(base,'public-data',name+'.json'),JSON.stringify(data));
  const read = name => JSON.parse(readFileSync(join(dest,'public-data',name+'.json')));
  mkdirSync(join(dest,'public-data/global-history'),{recursive:true});
  mkdirSync(join(dest,'backend'));
  mkdirSync(join(src,'public-data/nws-history'),{recursive:true});
  copyFileSync(new URL('./archive-nws.py',import.meta.url),join(dest,'backend/archive-nws.py'));
  execFileSync('git',['init','-q'],{cwd:dest});
  save(dest,'global-history/index',{quake:[],gdacs:[]});
  save(dest,'global-quakes-history',{rows:[[now - 700000,11,55,2,4,'Old','earthquake','kept']]});
  save(dest,'gdacs-disaster-history',{features:[{properties:{eventtype:'FL',eventid:'1'}}]});
  save(dest,'gdacs-events',gdacs(-5));
  save(dest,'global-earthquakes',quake(-5));
  save(dest,'nws-active-alerts',nws(-5));
  save(src,'global-earthquakes',quake(-3));
  save(src,'gdacs-events',gdacs(-1));
  save(src,'gdacs-disaster-history',{updatedAt:at(-1),count:1,features:[
    {properties:{eventtype:'FL',eventid:'2'}}
  ]});
  save(src,'nws-active-alerts',nws(-1));
  save(src,'nws-history/index',{windows:[['interrupted','ignore']]});
  const first = applyBatch(src,dest,{QUAKE:'success',GDACS:'failure',NWS:'success',HISTORY:'failure'},now);
  assert.deepEqual(first.saved,['quake','nws']);
  const health = read('collection-health');
  assert.equal(needsRecovery(health, now + 60000), false);
  assert.equal(needsRecovery(health, now + 600000), true);
  assert.equal(needsRecovery(undefined, now), true);
  assert.equal(health.checks.gdacs, at(-5));
  assert.equal(read('gdacs-events').checkedAt,at(-5));
  assert.deepEqual(read('nws-history/index').windows,[]);
  assert.deepEqual(read('global-quakes-history').rows.map(r=>r[7]),['q','kept']);
  save(src,'nws-active-alerts',nws(-2));
  save(src,'global-earthquakes',{...quake(0), earthquakes:[]});
  const second = applyBatch(src,dest,{QUAKE:'success',GDACS:'success',NWS:'success'},now);
  assert.deepEqual(second, {saved:['gdacs'],invalid:['quake']});
  assert.deepEqual(read('gdacs-disaster-history').features.map(f=>f.properties.eventid),['1','2']);
  assert.equal(read('global-earthquakes').fetchedAt,at(-3));
  assert.equal(read('nws-active-alerts').checkedAt,at(-1));
  assert.deepEqual(read('alert-observations/us').observations,[{at:Date.parse(at(-1)),count:0}]);
  assert.deepEqual(read('alert-observations/global').observations,[{at:Date.parse(at(-1)),count:0}]);
  const older = {type:'Feature', geometry:{type:'Point', coordinates:[10,20]}, properties:{
    eventtype:'FL', eventid:'3', episodeid:'1', iscurrent:true, _active:true, _currentFeed:true,
    _verifiedAt:at(0), datemodified:at(-10)}};
  const latest = {...older, properties:{...older.properties,datemodified:at(-3),_verifiedAt:at(-2)}};
  const other = {...older, properties:{...older.properties,eventid:'4'}};
  const archive = read('gdacs-disaster-history');
  save(dest,'gdacs-disaster-history',{...archive,features:[...archive.features,latest],count:3});
  save(src,'gdacs-disaster-history',{updatedAt:at(0),count:2,features:[older,other]});
  save(src,'gdacs-events',{...gdacs(0),count:2,features:[older,other]});
  assert.deepEqual(applyBatch(src,dest,{GDACS:'success'},now).saved,['gdacs']);
  const published = read('gdacs-events');
  assert.equal(published.partial,true);
  assert.deepEqual(published.features,[other]);
  assert.equal(published.count,1);
  assert.deepEqual(published.bbox,[10,20,10,20]);
  assert.equal(read('gdacs-disaster-history').features.find(item=>item.properties.eventid==='3').properties.datemodified,at(-3));
  assert.deepEqual(read('alert-observations/global').observations,[{at:Date.parse(at(-1)),count:0}]);
  assert.equal(published.unverifiedRevisions['FL:3:1'],Date.parse(at(-3)));
  // A fresh-main save must not resurrect the corrected legacy RSS clock.
  const corrected = {...latest,properties:{...latest.properties,datemodified:at(-10),
    _revisionSource:'datemodified',_rssPublishedAt:at(-3),_verifiedAt:at(1)}};
  save(src,'gdacs-disaster-history',{updatedAt:at(1),count:1,features:[corrected]});
  save(src,'gdacs-events',{...gdacs(1),count:1,features:[corrected]});
  assert.deepEqual(applyBatch(src,dest,{GDACS:'success'},now+60000).saved,['gdacs']);
  assert.equal(read('gdacs-events').count,1);
  assert.equal(read('gdacs-disaster-history').features.find(item=>item.properties.eventid==='3').properties.datemodified,at(-10));
});

test('only Pages publication can be superseded and partial successes can still publish', () => {
  const workflow = readFileSync(new URL('../.github/workflows/collect-global-us.yml',import.meta.url),'utf8');
  const [collection,publication] = workflow.split('\n  publish:');
  assert.doesNotMatch(collection,/concurrency:|publish-pages/);
  assert.match(collection,/save-current-alerts\.sh/);
  assert.match(collection,/paths:[\s\S]*backend\/parse-gdacs-feed\.py[\s\S]*js\/gdacs-status\.js/);
  const legacy = readFileSync(new URL('../.github/workflows/collect-gdacs.yml',import.meta.url),'utf8');
  assert.doesNotMatch(legacy,/^  push:/m);
  assert.match(legacy,/snapshot\.partial === true/);
  assert.match(publication,/needs\.collect\.outputs\.saved/);
  assert.match(publication,/group: pages[\s\S]*ref: main[\s\S]*publish-pages/);
  const save = readFileSync(new URL('./save-current-alerts.sh',import.meta.url),'utf8');
  assert.match(save,/git fetch[^\n]*refs\/heads\/main[\s\S]*worktree add[\s\S]*apply-current-alerts[\s\S]*push origin HEAD:main/);
  assert.doesNotMatch(save,/--force|git pull/);
});
