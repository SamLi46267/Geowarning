import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

function preview() {
  const context = createContext({
    URL, URLSearchParams, matchMedia: () => ({matches: true}),
    NDCore: { web: key => key, magnitudeColor: () => '#fc3' }
  });
  context.window = context;
  for (const name of ['gdacs-status', 'reports', 'global', 'hazard-globe']) {
    const text = readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8');
    runInContext(text, context, {filename:name + '.js'});
  }
  return context;
}

test('globe pins and activity use the same source identity, episode and UTC month', () => {
  const { NDGlobal, NDReports } = preview();
  const now = Date.parse('2026-12-01T00:05Z');
  const stamp = new Date(now - 600000).toISOString();
  const snapshot = { source:'USGS', fetchedAt:stamp };
  const quake = { id:'q/1', latitude:66, longitude:178, magnitude:4.1, timestamp:Date.parse(stamp) };
  const event = { geometry:{type:'Point', coordinates:[-179, -65]}, properties:{
    eventid:'42', eventtype:'FL', episodeid:3, datemodified:stamp, _verifiedAt:stamp
  }};
  const [q, g] = NDGlobal.liveMarkers(snapshot, {quakes:[quake],fresh:false}, {events:[event],fresh:false}, now);
  assert.equal(q.href, NDReports.href(NDReports.quake(quake,snapshot,false)));
  assert.equal(g.href, NDReports.href(NDReports.disaster(event,now,false)));
  assert.equal(q.href, '#/event?source=usgs&id=q%2F1&month=2026-11');
  assert.equal(g.href, '#/event?source=gdacs&id=42&type=FL&episode=3');
  assert.ok(q.overdue && g.overdue);
  assert.deepEqual([q.lat,q.lon,g.lat,g.lon],[66,178,-65,-179]);
});

test('other quake catalogs and older bundles retain the existing disaster-list route', () => {
  const context = preview();
  const now = Date.parse('2026-12-01T00:05Z');
  const quakes = [{id:'demo', latitude:0, longitude:10, magnitude:4.1, timestamp:now}];
  const url = source => context.NDGlobal.liveMarkers({source}, {quakes,fresh:true}, null, now)[0].href;
  assert.equal(url('Other'), '#/disasters?mode=live&source=quake&event=demo');
  context.NDReports = undefined;
  assert.equal(url('USGS'), '#/disasters?mode=live&source=quake&event=demo');
});

test('UTC sunlight crosses hemispheres and each locale dates the illustrative clouds separately', () => {
  const {NDHazardGlobe:globe} = preview();
  const noon = Date.parse('2026-06-21T12:00Z');
  const summer = globe.subsolar(noon);
  const winter = globe.subsolar(Date.parse('2026-12-21T12:00Z'));
  assert.ok(Math.abs(summer.lat - 23.44) < .1 && Math.abs(winter.lat + 23.44) < .1);
  assert.ok(Math.abs(summer.lon) < 1 && Math.abs(winter.lon) < 1);
  assert.ok(Math.abs(globe.subsolar(noon + 6 * 3600000).lon + 90) < 1);
  for (const locale of ['zh','en','es','fr','it','ja']) {
    assert.match(globe.caption(locale,noon,true), /2026-06-21 12:00 UTC.*NASA 2002/);
    assert.doesNotMatch(globe.caption(locale,noon,false), /NASA/);
  }
});
