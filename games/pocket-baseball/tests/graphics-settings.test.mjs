import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RUNNER_OPACITY, normalizeRunnerOpacity, normalizeRunnerPanelOpacity, normalizeGraphicsQuality, graphicsQualityAt, graphicsQualityIndex, runnerVisibilityLabel } from '../public/graphics-settings.mjs';

test('existing picture preferences survive migration to the graphics slider', () => {
  for (const quality of ['low', 'auto', 'high']) {
    assert.equal(graphicsQualityAt(graphicsQualityIndex(quality)), quality);
  }
  for (const absent of [undefined, null, '', 'ultra', {}, NaN]) {
    assert.equal(normalizeGraphicsQuality(absent), 'auto');
    assert.equal(graphicsQualityIndex(absent), 1);
  }
  for (const invalid of [-1, 3, 1.5, 'bad']) assert.equal(graphicsQualityAt(invalid), 'auto');
});

test('missing or invalid runner preferences get a visible translucent default', () => {
  assert.equal(DEFAULT_RUNNER_OPACITY, .25);
  for (const absent of [undefined, null, '', {}, true, false, NaN, Infinity, 'bad']) {
    assert.equal(normalizeRunnerOpacity(absent), .25);
  }
  assert.equal(normalizeRunnerOpacity(-.5), .1);
  assert.equal(normalizeRunnerOpacity(0), .1);
  assert.equal(normalizeRunnerOpacity(2), 1);
  assert.equal(normalizeRunnerOpacity('0.45'), .45);
  assert.equal(runnerVisibilityLabel(.25), '25% · see-through');
  assert.equal(runnerVisibilityLabel(1), '100% · solid');
});

test('running control backgrounds can clear completely without hiding the labels', () => {
  assert.equal(normalizeRunnerPanelOpacity(undefined), .2);
  assert.equal(normalizeRunnerPanelOpacity(null), .2);
  assert.equal(normalizeRunnerPanelOpacity(NaN), .2);
  assert.equal(normalizeRunnerPanelOpacity(0), 0);
  assert.equal(normalizeRunnerPanelOpacity(-1), 0);
  assert.equal(normalizeRunnerPanelOpacity(5), 1);
  assert.equal(normalizeRunnerPanelOpacity('0.35'), .35);
});
