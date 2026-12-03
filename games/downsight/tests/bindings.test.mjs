import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreBindings} from '../public/bindings.mjs';

const defaults = {fire:'Mouse0',cycle:'KeyR',steady:'ShiftLeft',hearing:'KeyH',binoculars:'KeyZ'};
test('new equipment controls never steal saved firearm keys', () => {
  const restored = restoreBindings(defaults,{fire:'KeyH',cycle:'KeyZ',steady:'ControlLeft'});
  assert.equal(restored.fire,'KeyH');assert.equal(restored.cycle,'KeyZ');assert.equal(restored.steady,'ControlLeft');
  assert.equal(new Set(Object.values(restored)).size,Object.keys(defaults).length);
  assert.notEqual(restored.hearing,'KeyH');assert.notEqual(restored.binoculars,'KeyZ');
});
test('binding restoration preserves a complete valid customization and repairs malformed duplicates', () => {
  const saved={fire:'Mouse1',cycle:'KeyF',steady:'ControlLeft',hearing:'KeyJ',binoculars:'KeyU'};
  assert.deepEqual(restoreBindings(defaults,saved),saved);
  const repaired=restoreBindings(defaults,{fire:'Mouse1',cycle:'Mouse1',steady:null,hearing:'KeyW',binoculars:'<script>'});
  assert.equal(repaired.fire,'Mouse1');assert.equal(repaired.cycle,'KeyR');
  assert.equal(new Set(Object.values(repaired)).size,Object.keys(defaults).length);
  assert.ok(!Object.values(repaired).includes('KeyW'));
  assert.equal(restoreBindings(defaults,{hearing:'ArrowLeft'}).hearing,'KeyH');
});
