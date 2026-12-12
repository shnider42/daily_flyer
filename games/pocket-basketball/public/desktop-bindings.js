/** Physical-key mappings, shared by gameplay, settings and on-screen hints. */
export const KEY_ACTIONS = Object.freeze([
  ['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'],
  ['shoot', 'Shoot / steal'], ['pass', 'Pass / switch'], ['through', 'Lead pass / block'],
  ['sprint', 'Sprint'], ['switch', 'Switch player'], ['contain', 'Contain on defense'],
  ['steal', 'Steal'], ['block', 'Block'], ['play1', 'Play 1'], ['play2', 'Play 2'],
  ['play3', 'Play 3'], ['play4', 'Play 4'], ['timeout', 'Timeout'], ['pause', 'Pause'],
  ['camera', 'Change camera'], ['fullscreen', 'Full screen'], ['help', 'Controls & rules']
].map(([id, label]) => Object.freeze({ id, label })));

const freezeMapping = mapping => Object.freeze(Object.fromEntries(Object.entries(mapping)
  .map(([action, keys]) => [action, Object.freeze(keys)])));
const common = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  shoot: ['Space'], sprint: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  play1: ['Digit1'], play2: ['Digit2'], play3: ['Digit3'], play4: ['Digit4'],
  timeout: ['KeyT'], pause: ['KeyP'], camera: ['KeyV'], fullscreen: ['KeyG'], help: ['KeyH']
};
export const KEY_PRESETS = Object.freeze({
  desktop: freezeMapping({ ...common, pass: ['KeyE', 'KeyJ'], through: ['KeyR', 'KeyL'],
    switch: ['KeyQ'], contain: ['KeyC'], steal: ['KeyX'], block: ['KeyF'] }),
  classic: freezeMapping({ ...common, pass: ['KeyJ'], through: ['KeyL'],
    switch: ['KeyQ', 'Tab'], contain: ['KeyC', 'ControlLeft', 'ControlRight'],
    steal: ['KeyE'], block: ['KeyR'] })
});

const namedCodes = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Enter', 'NumpadEnter',
  'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown',
  'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash',
  'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'NumpadAdd', 'NumpadSubtract',
  'NumpadMultiply', 'NumpadDivide', 'NumpadDecimal']);
export function isBindableCode(code) {
  return typeof code === 'string' && (/^Key[A-Z]$/.test(code) ||
    /^Digit[0-9]$/.test(code) || /^Numpad[0-9]$/.test(code) || namedCodes.has(code));
}

/** Retain explicit empty bindings; only absent or malformed actions get defaults. */
export function normalizeBindings(raw, preset = 'desktop') {
  const defaults = KEY_PRESETS[preset] || KEY_PRESETS.desktop;
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const result = {}, used = new Set();
  const explicit = KEY_ACTIONS.filter(({ id }) => Object.hasOwn(source, id) &&
    (Array.isArray(source[id]) || typeof source[id] === 'string'));
  const pending = KEY_ACTIONS.filter(action => !explicit.includes(action));
  for (const { id } of [...explicit, ...pending]) {
    const supplied = explicit.some(action => action.id === id);
    const value = supplied ? source[id] : defaults[id];
    const candidates = Array.isArray(value) ? value : [value];
    result[id] = [];
    for (const code of candidates) {
      if (!isBindableCode(code) || used.has(code)) continue;
      used.add(code); result[id].push(code);
    }
  }
  return Object.fromEntries(KEY_ACTIONS.map(({ id }) => [id, result[id]]));
}

/** Set an action's primary key and clear only that key's conflicting assignment. */
export function assignBinding(bindings, action, code) {
  const result = normalizeBindings(bindings);
  if (!KEY_ACTIONS.some(item => item.id === action) || !isBindableCode(code)) return result;
  for (const { id } of KEY_ACTIONS) result[id] = result[id].filter(key => key !== code);
  result[action] = [code];
  return result;
}

const keyNames = {
  Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl',
  Backquote: '`', Minus: '−', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×',
  NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter',
  PageUp: 'Page Up', PageDown: 'Page Down'
};
export function keyLabel(code) {
  if (keyNames[code]) return keyNames[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  return isBindableCode(code) ? code : 'Unbound';
}
export function bindingLabel(bindings, action) {
  const codes = normalizeBindings(bindings)[action] || [];
  return codes.length ? codes.map(keyLabel).join(' / ') : 'Unbound';
}

/** event.code follows the physical key; event.key is a compatibility fallback. */
export function eventCode(event) {
  if (event.code && event.code !== 'Unidentified') return event.code;
  const key = String(event.key || '');
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  if (key === ' ' || key.toLowerCase() === 'spacebar') return 'Space';
  if (key === 'Shift' || key === 'Control') return `${key}${event.location === 2 ? 'Right' : 'Left'}`;
  const punctuation = { '`': 'Backquote', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft',
    ']': 'BracketRight', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', ',': 'Comma',
    '.': 'Period', '/': 'Slash' };
  return punctuation[key] || key;
}
