import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotion} from '../public/motion.mjs';

function harness(reduced = false) {
  const calls = [], preference = {matches: reduced, addEventListener(type, fn) {this.change = fn;}};
  function element(name, extra = {}) {
    return {name, isConnected: true, dataset: {}, style: {}, parentElement: {closest: () => null},
      animate(frames, options) {
        const listeners = {}, animation = {cancelled: false, addEventListener(type, fn) {listeners[type] = fn;}, cancel() {this.cancelled = true;listeners.cancel?.();}};
        calls.push({name, frames, options, animation});return animation;
      }, ...extra};
  }
  const heading = element('heading'), surface = element('surface'), bar = element('bar', {dataset: {motionBar: 'goal'}, style: {width: '50%'}}), badge = element('badge');
  const completed = element('goal', {dataset: {motionKey: 'goal', motionComplete: 'false'}, querySelector: () => badge});
  const root = {querySelectorAll(selector) {
    if (selector === '[data-motion-bar]') return [bar];
    if (selector === '[data-motion-complete]') return [completed];
    return [surface];
  }};
  const controller = createMotion({}, {matchMedia: () => preference});
  return {calls, preference, heading, bar, completed, root, controller};
}

test('view entrances run once per view key; saving changes only animates changed progress and a newly completed goal', () => {
  const h = harness();
  h.controller.render('example:goals:simple', h.root, h.heading);
  assert.deepEqual(h.calls.map(c => c.name), ['heading', 'surface', 'bar']);
  assert.equal(h.bar.style.width, '50%', 'the final number and bar value are not rewritten by motion');
  h.calls.length = 0;
  h.controller.render('example:goals:simple', h.root, h.heading);
  assert.equal(h.calls.length, 0, 'unchanged render does not replay entrances');
  h.bar.style.width = '100%';h.completed.dataset.motionComplete = 'true';
  h.controller.render('example:goals:simple', h.root, h.heading);
  assert.deepEqual(h.calls.map(c => c.name), ['bar', 'badge']);
  assert.deepEqual(h.calls[0].frames, [{width: '50%'}, {width: '100%'}]);
  assert.ok(h.calls.every(c => c.options.duration <= 450 && (c.options.iterations || 1) === 1));
  h.calls.length = 0;
  h.controller.render('example:goals:expert', h.root, h.heading);
  assert.deepEqual(h.calls.map(c => c.name), ['heading', 'surface', 'bar']);
});

test('reduced motion prevents all scripted motion and enabling it cancels running animations immediately', () => {
  const h = harness(true);
  h.controller.render('example:overview:simple', h.root, h.heading);
  h.controller.feedback(h.heading);h.controller.dialog(h.heading, true);
  assert.equal(h.calls.length, 0);
  h.preference.matches = false;
  h.controller.render('example:goals:simple', h.root, h.heading);
  assert.ok(h.calls.length > 0);
  h.preference.matches = true;h.preference.change({matches: true});
  assert.ok(h.calls.every(c => c.animation.cancelled));
  h.calls.length = 0;h.controller.feedback(h.heading);
  assert.equal(h.calls.length, 0);
});

test('clearing a workspace cancels animation handles and drops the previous view and progress snapshot', () => {
  const h = harness();
  h.controller.render('cloud:goals:simple', h.root, h.heading);
  h.controller.clear();
  assert.ok(h.calls.every(c => c.animation.cancelled));
  h.calls.length = 0;h.bar.style.width = '20%';
  h.controller.render('cloud:goals:simple', h.root, h.heading);
  assert.deepEqual(h.calls.map(c => c.name), ['heading', 'surface', 'bar']);
  assert.deepEqual(h.calls.find(c => c.name === 'bar').frames, [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}]);
});
