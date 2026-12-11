import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBudget, AutoResolution, FrameTelemetry} from '../public/render-budget.js';

test('1440p defaults keep game pixels and lighting bounded while leaving CSS geometry independent', () => {
  const budget = renderBudget(2560, 1440, 1);
  assert.deepEqual([budget.width, budget.height], [1600, 900]);
  assert.ok(budget.width * budget.height <= 1440000);
  assert.ok(budget.lightWidth * budget.lightHeight <= 420000);
  assert.equal(budget.quality, 'auto');
});

test('quality modes bound extreme displays and invalid preferences normalize safely', () => {
  for (const quality of ['auto', 'performance', 'balanced', 'high']) for (const [w, h, dpr] of [[2560, 1440, 1], [3840, 2160, 2], [390, 844, 3], [844, 390, 3]]) {
    const budget = renderBudget(w, h, dpr, quality);
    assert.ok(budget.width * budget.height <= budget.pixels);
    assert.ok(budget.lightWidth * budget.lightHeight <= budget.lightPixels);
    assert.ok(budget.width > 0 && budget.height > 0);
  }
  const invalid = renderBudget(NaN, Infinity, -1, 'corrupt', NaN);
  assert.equal(invalid.quality, 'auto');
  assert.deepEqual([invalid.width, invalid.height], [1, 1]);
  assert.ok(renderBudget(2560,1440,1,'high').width > renderBudget(2560,1440,1,'balanced').width);
});

test('Auto requires sustained slow foreground work and holds each resolution through isolated spikes', () => {
  const adaptive = new AutoResolution();
  for (let i = 1; i <= 200; i++) adaptive.observe(5, 16.67, i * 16.67);
  adaptive.observe(80, 100, 3400);
  assert.equal(adaptive.tier, 0);
  for (let i = 201; i <= 440; i++) adaptive.observe(18, 33.33, i * 16.67);
  assert.equal(adaptive.tier, 1);
  const changedAt = adaptive.lastChange;
  for (let i = 1; i <= 200; i++) adaptive.observe(18, 33.33, changedAt + i * 16.67);
  assert.equal(adaptive.tier, 1, '4-second hold prevents repeated resolution changes');
});

test('Auto notices sustained cadence pressure and ignores browser scheduling gaps without draw pressure', () => {
  const compositor = new AutoResolution(), scheduling = new AutoResolution();
  for (let i = 1; i <= 360; i++) {
    compositor.observe(8, 33.3, i * 33.3);
    scheduling.observe(1, i % 2 ? 250 : 70, i * 33.3);
  }
  assert.ok(compositor.tier > 0);
  assert.equal(scheduling.tier, 0);
});

test('Auto recovers only after sustained spare capacity and a long hold', () => {
  const adaptive = new AutoResolution(); adaptive.tier = 2; adaptive.reset(1000);
  for (let i = 1; i <= 400; i++) adaptive.observe(3, 16.67, 1000 + i * 16.67);
  assert.equal(adaptive.tier, 2);
  for (let i = 401; i <= 1200; i++) adaptive.observe(3, 16.67, 1000 + i * 16.67);
  assert.equal(adaptive.tier, 1);
});

test('telemetry computes elapsed-time FPS and a bounded count of long frames', () => {
  const telemetry = new FrameTelemetry(6), stats = {};
  for (const interval of [10, 10, 10, 30, 30, 30]) telemetry.record(interval, stats);
  assert.equal(stats.fps, 50);
  assert.equal(stats.frameP95Ms, 30);
  assert.equal(stats.longFrames, 3);
  for (let i = 0; i < 6; i++) telemetry.record(10, stats);
  assert.equal(stats.fps, 100);
  assert.equal(stats.longFrames, 0);
  telemetry.record(3000, stats);
  assert.equal(stats.fps, 100);
});
