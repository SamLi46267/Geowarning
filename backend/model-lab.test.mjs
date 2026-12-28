// Mirror the standalone GeoWarning Reliability Lab regression scenarios.
import { test as it } from 'node:test';
import assert from 'node:assert/strict';
import lab from '../js/model-lab.js';

const { events, evaluate, frame, maxAge, text } = lab;
const [empty, warned] = events;
const entry = warned.warnings[0];
const attempt = props => ({ ...empty, at: 486, observed: 486, ...props });
const after = props => evaluate([warned, attempt(props)], 486);
const test = (name, run, expected) => it(name, () => assert.deepEqual(run(), expected));

test('An unchecked feed has no count', () => {
  const v = evaluate([], 480);
  return [v.count, v.health, v.age, v.good];
}, [null, 'unchecked', null, null]);
test('A complete empty response verifies zero', () => [frame(0).health, frame(0).count], ['healthy', 0]);
test('One warning keeps its source identity and times', () => {
  const v = frame(1);
  return [v.count, v.valid[0].id, v.valid[0].issued, v.valid[0].expires];
}, [1, 'NB-01', 485, 500]);
test('A five-minute-old check is still fresh', () => evaluate([warned], 485 + maxAge).count, 1);
test('A delayed feed retains the bulletin without a current total', () => {
  const v = frame(2);
  return [v.health, v.count, v.age, v.valid.length];
}, ['delayed', null, 6, 1]);
test('A timeout preserves the previous successful check', () => {
  const v = frame(3);
  return [v.health, v.good.at, v.lastAttempt, v.count, v.valid[0].expires];
}, ['failed', 485, 495, null, 500]);
test('The last warning stays visible until expiry', () => evaluate(events, 499).valid.length, 1);
test('Expiry during an outage cannot verify zero', () => {
  const v = frame(4);
  return [v.count, v.health, v.valid.length, v.expired.length, v.naiveCount, v.lastAttempt];
}, [null, 'failed', 0, 1, 0, 495]);
test('A fresh recovery can confirm zero again', () => {
  const v = frame(5);
  return [v.health, v.count, v.good.at, v.failure, v.age];
}, ['healthy', 0, 505, null, 0]);
test('A stale empty list cannot confirm zero', () => evaluate([empty], 491).count, null);
test('A failed first request is unknown', () => evaluate([events[3]], 495).count, null);
test('A partial response cannot clear a previous warning', () => {
  const v = after({ complete: false });
  return [v.count, v.good.at, v.valid.length];
}, [null, 485, 1]);
test('Missing records are different from an empty list', () =>
  [undefined, null, {}, Array(1)].map(warnings => after({ warnings }).count), [null, null, null, null]);
test('Future timestamps cannot refresh the feed', () => after({ observed: 487 }).good.at, 485);
test('An older observation cannot overwrite newer evidence', () => {
  const v = after({ observed: 480 });
  return [v.good.at, v.count, v.valid.length];
}, [485, null, 1]);
test('Conflicting lists at one timestamp cannot verify zero', () => {
  const v = after({ observed: 485, warnings: [] });
  return [v.count, v.good.at, v.valid.length];
}, [null, 485, 1]);
test('An old observation delivered late remains stale', () => {
  const v = evaluate([attempt({ at: 497, observed: 486 })], 497);
  return [v.count, v.age, v.health];
}, [null, 11, 'delayed']);
test('Repeated copies of one bulletin count once', () => after({ warnings: [entry, { ...entry }] }).count, 1);
test('Conflicting copies require another check', () => {
  const v = after({ warnings: [entry, { ...entry, expires: 520 }] });
  return [v.count, v.good.at];
}, [null, 485]);
test('A malformed record invalidates the entire response', () =>
  [{ id: '' }, { expires: 481 }, { issued: 510 }, { area: null }].map(change =>
    after({ warnings: [entry, { ...entry, ...change }] }).count), [null, null, null, null]);
test('Recovery never rewrites earlier frames', () => {
  const a = frame(4);
  frame(5);
  const b = evaluate(events, 500);
  return [a.count, b.count, b.lastAttempt, a.good.at];
}, [null, null, 495, 485]);
test('Manual stepping and full replay agree', () => events.map((event, i) => {
  const state = evaluate(events, event.at);
  return JSON.stringify(state) === JSON.stringify(frame(i)) ? state.count : 'mismatch';
}), [0, 1, null, null, null, 0]);

it('Replay labels and explanations are available for all locales', () => {
  const labels = ['title', 'intro', 'play', 'pause', 'resume', 'reset', 'steps',
    'healthy', 'delayed', 'failed', 'cache', 'verified', 'unknown', 'last', 'age', 'min',
    ...events.flatMap((_, i) => ['stage' + i, 'note' + i])];
  for (const language of ['zh', 'en', 'ja', 'fr', 'es', 'it']) {
    for (const label of labels) assert.ok(text(label, language).trim().length > 0);
    if (language !== 'en') {
      for (const label of ['intro', 'play', 'unknown', 'note4']) {
        assert.notEqual(text(label, language), text(label, 'en'));
      }
    }
  }
});

it('Timeline boundaries are precise and invalid seeks are rejected', () => {
  assert.equal(lab.clock(frame(4).now), '08:20');
  assert.throws(() => frame(-1), RangeError);
  assert.throws(() => frame(events.length), RangeError);
  assert.throws(() => evaluate(events, NaN), RangeError);
  assert.throws(() => evaluate(events.slice().reverse(), 505), RangeError);
});
