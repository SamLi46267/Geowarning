import test from 'node:test';
import assert from 'node:assert/strict';
import { collectMeteoAlarm, parseMeteoAlarmAtom } from './collect-meteoalarm.mjs';

const at = Date.parse('2026-12-27T02:00:00Z');
const time = minutes => new Date(at + minutes * 60000).toISOString();
const feed = (inside = '', country = 'DE', minutes = -1) => `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
  <id>tag:meteoalarm.org,2021-02-19:${country}</id><updated>${time(minutes)}</updated>${inside}</feed>`;
function entry(id, extra = {}) {
  const data = {identifier:id, message_type:'Alert', scope:'Public', event:'Fog', status:'Actual',
    severity:'Moderate', sent:time(-20), onset:time(-5), expires:time(120), areaDesc:'Berlin', ...extra};
  return '<entry>' + Object.entries(data).map(([k,v]) => '<cap:'+k+'>'+v+'</cap:'+k+'>').join('') + '</entry>';
}
const read = xml => parseMeteoAlarmAtom(xml, at, 'DE').alerts;

test('CAP identifier collapses repeated areas but preserves separate notices and future starts', () => {
  const notices = read(feed(entry('1') + entry('1') + entry('1',{areaDesc:'Brandenburg'}) +
    entry('2',{onset:time(20)}) + entry('3',{status:'Test'}) + entry('4',{scope:'Private'}) +
    entry('5',{expires:time(0)})));
  assert.equal(notices.length, 2);
  assert.equal(notices[0].id, 'DE:1');
  assert.equal(notices[0].area, 'Berlin, Brandenburg');
  assert.equal(notices[0].issued, time(-20));
  assert.equal(notices[1].effective, time(20));
  assert.equal(read(feed(Array.from({length:300}, (_,i) => entry(i)).join(''))).length, 300);
});

test('CAP supersession and cancellation are order independent', () => {
  const rows = read(feed(entry('c',{message_type:'Cancel',references:'sender,b,'+time(-5)}) +
    entry('a') + entry('b',{message_type:'Update',references:'sender,a,'+time(-10)}) + entry('d')));
  assert.deepEqual(rows.map(r => r.id), ['DE:d']);
});

test('valid empty feed distinct from truncated, stale, malformed or wrong-country response', () => {
  assert.deepEqual(read(feed()), []);
  for (const xml of [feed().slice(0,-2), feed('', 'AT'), feed('', 'DE', -123), feed(entry('a',{expires:''})),
    '<!DOCTYPE feed>'+feed(), feed(entry('a',{status:''})), feed(entry('a',{sent:'2026-02-30T00:00:00Z'}))]) {
    assert.throws(() => read(xml));
  }
});

test('failure retains only nonexpired notices with original country timestamps, recovery clears them', async () => {
  const collect = (fn, minutes, prior) => collectMeteoAlarm(fn, () => at + minutes * 60000, prior, ['DE','AT']);
  const first = await collect(async url => new Response(url.endsWith('germany') ?
    feed(entry('one') + entry('two',{expires:time(5)})) : feed('','AT')), 0);
  const partial = await collect(async url => url.endsWith('germany') ? new Response('',{status:404}) :
    new Response(feed('', 'AT', 10)), 10, first);
  const de = partial.countries.find(c => c.code === 'DE');
  assert.equal(de.ok, false);
  assert.equal(de.checkedAt, time(0));
  assert.equal(partial.alerts.length, 1);
  assert.equal(partial.alerts[0].issued, time(-20));
  const recovery = await collect(async url => new Response(feed('', url.endsWith('germany') ? 'DE' : 'AT', 20)), 20, partial);
  assert.equal(recovery.alerts.length, 0);
  assert.ok(recovery.countries.every(c => c.ok));
  await assert.rejects(collect(async () => new Response(feed('', 'DE', 1)), 30, recovery), /No usable/);
});

test('temporary server failures retry once', async () => {
  let calls = 0;
  const response = await collectMeteoAlarm(async () => ++calls === 1 ? new Response('',{status:503}) :
    new Response(feed()), () => at, null, ['DE']);
  assert.equal(calls, 2);
  assert.equal(response.countries[0].ok, true);
});
