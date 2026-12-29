import test from 'node:test';
import assert from 'node:assert/strict';
import visuals from '../js/alert-visuals.js';
import bulletins from '../js/live-bulletins.js';

test('pictograms use the event field across catalogs and keep unknown types neutral', () => {
  for (const [event,kind] of Object.entries({
    EQ:'EQ', 'Wildfire':'WF', 'Tsunami Advisory':'TS', 'Tropical Storm':'TC', 'Flash Flood Warning':'FL',
    '大雾':'fog', '暴雨':'rain', '雷电':'storm', '大风':'wind', '高温':'heat', '暴雪':'snow',
    'Dense Fog':'fog','Wind and Snow':'snow','Strong Winds':'wind','Small Craft Advisory':'marine',
    '津波警報':'TS', '土砂災害':'landslide', 'High Waves':'FL', 'Dry Air':'dry',
    'Traffic Notice':'notice', 'Urgent Warning':'notice', 'toString':'notice'
  })) {
    assert.equal(visuals.symbolFor(event), kind, event);
    assert.match(visuals.hazard(event), /aria-hidden="true"/);
  }
  assert.equal(visuals.hazard('<unknown>'),visuals.icon('notice'));
});

test('source states use distinct icons with localized visible text and default to unavailable', () => {
  const states = ['current','delayed','partial','unavailable','archived','awaiting'];
  assert.equal(new Set(states.map(visuals.icon)).size, states.length);
  for (const lang of ['en','zh','es','fr','it','ja']) {
    for (const state of states) {
      const html = visuals.status(state,lang,'A & B');
      assert.ok(html.includes('data-source-state="' + state + '"'));
      assert.ok(html.includes('A &amp; B · ' + visuals.text(state,lang)));
    }
    assert.notEqual(visuals.text('current',lang),visuals.text('partial',lang));
  }
  assert.equal(visuals.stateKey('available'),'current');
  assert.equal(visuals.stateKey('outdated'),'delayed');
  assert.equal(visuals.stateKey('previous'),'delayed');
  for (const value of [null, false, '', 'unknown', 'invalid']) assert.equal(visuals.stateKey(value),'unavailable');
});

test('product badges keep agency notices and model estimates distinct in each language', () => {
  for (const lang of ['en','zh','es','fr','it','ja']) {
    const kinds = ['official','observation','event','model','agencyForecast','replay','example','simulation','fictional'];
    const badges = kinds.map(kind => visuals.kindBadge(kind,lang));
    const labels = badges.map(html => html.replace(/<[^>]*>/g,''));
    assert.ok(labels.every(Boolean));
    assert.equal(new Set(labels).size,kinds.length);
    assert.ok(badges[0].includes(visuals.icon('shield')));
    assert.ok(badges[3].includes(visuals.icon('model')));
  }
  assert.equal(visuals.kindBadge('unknown','en'),'');
});

test('verified urgent NWS instructions are available without opening the detail disclosure', () => {
  const row = {id:'fixture', event:'Flood Warning', severity:'extreme', area:'Test county',
    instruction:'Test instruction & details', sent:100};
  for (const [verified, cancelled, upcoming] of [[true,false,false],[false,false,false],[true,true,false],[true,false,true]]) {
    const html = bulletins.rowHtml({...row,cancelled},bulletins.messages.en,()=> 'time','en',verified,upcoming);
    const summary = html.split('</summary>')[0];
    assert.equal(summary.includes('Test instruction &amp; details'),verified && !cancelled && !upcoming);
    assert.equal((html.match(/Test instruction &amp; details/g) || []).length,cancelled ? 0 : 1);
  }
});
