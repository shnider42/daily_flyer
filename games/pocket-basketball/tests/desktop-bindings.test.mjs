import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY_ACTIONS, KEY_PRESETS, normalizeBindings, assignBinding, keyLabel,
  bindingLabel, eventCode, isBindableCode } from '../public/desktop-bindings.js';

test('both complete presets give every key exactly one action', () => {
  for (const preset of ['desktop', 'classic']) {
    const bindings = normalizeBindings(undefined, preset);
    assert.deepEqual(Object.keys(bindings), KEY_ACTIONS.map(action => action.id));
    const codes = Object.values(bindings).flat();
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(KEY_ACTIONS.every(({ id }) => bindings[id].length > 0));
    assert.deepEqual(bindings, KEY_PRESETS[preset]);
    assert.ok(!codes.includes('Escape'), 'Escape remains a fixed way back to pause');
  }
  assert.ok(!Object.values(KEY_PRESETS.desktop).flat().includes('Tab'), 'desktop tab navigation stays native');
  assert.ok(KEY_PRESETS.classic.switch.includes('Tab'));
});

test('malformed storage falls back while explicit unbound actions stay unbound', () => {
  for (const raw of [undefined, null, false, 45, 'keys', []])
    assert.deepEqual(normalizeBindings(raw), normalizeBindings());
  const result = normalizeBindings({ shoot: [], pass: null, up: 'KeyI', down: ['KeyI', 'KeyM', 'Escape'],
    help: ['F5', 'MetaLeft', 'not-a-key'] });
  assert.deepEqual(result.shoot, []);
  assert.deepEqual(result.pass, KEY_PRESETS.desktop.pass);
  assert.deepEqual(result.up, ['KeyI']);
  assert.deepEqual(result.down, ['KeyM']);
  assert.deepEqual(result.help, []);
});

test('custom keys take precedence over missing default assignments', () => {
  const result = normalizeBindings({ shoot: ['KeyW'] });
  assert.deepEqual(result.shoot, ['KeyW']);
  assert.deepEqual(result.up, ['ArrowUp'], 'fallback movement retains its other key without stealing the custom one');
});

test('reassignment removes only the conflicting key and does not mutate saved data', () => {
  const original = normalizeBindings(), result = assignBinding(original, 'shoot', 'KeyE');
  assert.deepEqual(result.shoot, ['KeyE']);
  assert.deepEqual(result.pass, ['KeyJ']);
  assert.deepEqual(original.shoot, ['Space']);
  assert.deepEqual(original.pass, ['KeyE', 'KeyJ']);
  assert.deepEqual(assignBinding(original, 'shoot', 'Escape'), original);
  assert.deepEqual(assignBinding(original, 'unknown', 'KeyZ'), original);
  assert.equal(bindingLabel(result, 'shoot'), 'E');
});

test('each keyboard binding survives JSON round trips including deliberate empty mappings', () => {
  const bindings = assignBinding(assignBinding(normalizeBindings(), 'up', 'KeyI'), 'shoot', 'KeyF');
  assert.deepEqual(bindings.block, []);
  assert.deepEqual(normalizeBindings(JSON.parse(JSON.stringify(bindings))), bindings);
  assert.equal(bindingLabel(bindings, 'block'), 'Unbound');
});

test('labels are human readable and key fallback preserves old browsers and tests', () => {
  assert.equal(keyLabel('KeyE'), 'E'); assert.equal(keyLabel('Digit3'), '3');
  assert.equal(keyLabel('ShiftLeft'), 'Shift'); assert.equal(keyLabel('Numpad2'), 'Num 2');
  assert.equal(eventCode({ code: 'KeyW', key: 'z' }), 'KeyW');
  assert.equal(eventCode({ key: 'J' }), 'KeyJ');
  assert.equal(eventCode({ key: 'Spacebar' }), 'Space');
  assert.equal(eventCode({ key: 'Shift', location: 2 }), 'ShiftRight');
  assert.equal(eventCode({ key: ';' }), 'Semicolon');
  for (const reserved of ['Escape', 'F5', 'F11', 'MetaLeft', 'AltLeft', 'Unidentified'])
    assert.equal(isBindableCode(reserved), false);
});
