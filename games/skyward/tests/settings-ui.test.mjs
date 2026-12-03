import assert from 'node:assert/strict';
import test from 'node:test';
import { appFixture } from './helpers/app-fixture.mjs';

const saved = stored => JSON.parse(stored.get('dfe.skyward.settings.v1'));
const selectTab = (document, name) => document.querySelector(`[data-settings-tab="${name}"]`).onclick();
function change(document, key, value) {
  const type = typeof value === 'boolean' ? 'checkbox' : typeof value === 'number' ? 'range' : 'select-one';
  document.getElementById('settings-content').dispatch('input', {
    target: { dataset: { setting: key }, type, checked: value, value: String(value) },
  });
}
function resetSection(document, id) {
  document.getElementById('settings-content').dispatch('click', {
    target: { closest: selector => selector === `#${id}` ? {} : null },
  });
}

test('camera preferences expose independent look directions without changing flight controls', async t => {
  const { document, stored } = await appFixture(t);
  selectTab(document, 'camera');
  const content = document.getElementById('settings-content');
  assert.match(content.innerHTML, /data-setting="mouseLookInvertX"/);
  assert.match(content.innerHTML, /data-setting="mouseLookInvertY"/);
  assert.match(content.innerHTML, /aria-describedby="setting-help-mouseLookInvertX"/);
  assert.match(content.innerHTML, /id="setting-help-mouseLookInvertX"/);
  assert.match(content.innerHTML, /data-setting="reducedMotion"/);
  change(document, 'touchPitch', 'push');
  change(document, 'mouseLookInvertX', true);
  assert.equal(saved(stored).mouseLookInvertX, true);
  assert.equal(saved(stored).mouseLookInvertY, false);
  change(document, 'mouseLookInvertY', true);
  change(document, 'mouseLookInvertX', false);
  assert.equal(saved(stored).mouseLookInvertX, false);
  assert.equal(saved(stored).mouseLookInvertY, true);
  assert.equal(saved(stored).touchPitch, 'push');
  assert.equal(saved(stored).keyBindings.pitchUp, 'ArrowDown');
});

test('instrument controls persist display preferences and reset only their section', async t => {
  const { document, stored } = await appFixture(t);
  selectTab(document, 'instruments');
  const content = document.getElementById('settings-content');
  assert.equal(content.getAttribute('aria-label'), 'Instruments settings');
  assert.match(content.innerHTML, /actual climb or descent rate/);
  assert.match(content.innerHTML, /altitude above sea level/);
  assert.match(content.innerHTML, /data-setting="units"/);
  change(document, 'fov', 77);
  change(document, 'mouseLookInvertY', true);
  change(document, 'showAttitude', false);
  change(document, 'showPitchLadder', false);
  change(document, 'showVerticalSpeed', false);
  change(document, 'instrumentScale', 135);
  change(document, 'instrumentOpacity', 50);
  change(document, 'units', 'aviation');
  assert.equal(saved(stored).showAttitude, false);
  assert.equal(saved(stored).showVerticalSpeed, false);
  assert.equal(saved(stored).instrumentScale, 135);
  assert.equal(saved(stored).instrumentOpacity, 50);
  assert.equal(saved(stored).units, 'aviation');
  resetSection(document, 'reset-instruments');
  const values = saved(stored);
  assert.equal(values.showAttitude, true);
  assert.equal(values.showPitchLadder, true);
  assert.equal(values.showVerticalSpeed, true);
  assert.equal(values.instrumentScale, 100);
  assert.equal(values.instrumentOpacity, 90);
  assert.equal(values.units, 'metric');
  assert.equal(values.fov, 77);
  assert.equal(values.mouseLookInvertY, true);
});

test('camera reset restores new drag defaults while preserving instruments and audio', async t => {
  const { document, stored } = await appFixture(t);
  selectTab(document, 'camera');
  change(document, 'mouseLookInvertX', true);
  change(document, 'mouseLookInvertY', true);
  change(document, 'mouseLookSensitivity', 150);
  change(document, 'keepLookAngle', true);
  change(document, 'reducedMotion', true);
  change(document, 'fov', 80);
  change(document, 'showAttitude', false);
  change(document, 'instrumentScale', 120);
  change(document, 'engineVolume', 30);
  resetSection(document, 'reset-camera');
  const values = saved(stored);
  assert.equal(values.mouseLookInvertX, false);
  assert.equal(values.mouseLookInvertY, false);
  assert.equal(values.mouseLookSensitivity, 100);
  assert.equal(values.keepLookAngle, false);
  assert.equal(values.reducedMotion, false);
  assert.equal(values.fov, null);
  assert.equal(values.showAttitude, false);
  assert.equal(values.instrumentScale, 120);
  assert.equal(values.engineVolume, 30);
});
