// All desktop game actions share this table. Browser/OS shortcuts remain browser-owned.
// Bindings use KeyboardEvent.code, Mouse0..Mouse4, or WheelUp/WheelDown.
const define = (id, label, group, hold, first, second = null) =>
  Object.freeze({id, label, group, hold, defaults: Object.freeze([first, second])});

export const BINDING_ACTIONS = Object.freeze([
  define('forward', 'Move forward', 'Movement', true, 'KeyW', 'ArrowUp'),
  define('back', 'Move backward', 'Movement', true, 'KeyS', 'ArrowDown'),
  define('left', 'Move left', 'Movement', true, 'KeyA', 'ArrowLeft'),
  define('right', 'Move right', 'Movement', true, 'KeyD', 'ArrowRight'),
  define('sprint', 'Sprint / flight boost', 'Movement', true, 'ShiftLeft', 'ShiftRight'),
  define('jump', 'Jump / ascend', 'Movement', true, 'Space'),
  define('descend', 'Descend', 'Movement', true, 'KeyX'),
  define('fly', 'Take flight / land', 'Movement', false, 'KeyF'),
  define('attack', 'Melee attack', 'Combat', true, 'Mouse0', 'KeyJ'),
  define('blast', 'Ki blast', 'Combat', false, 'KeyK'),
  define('dodge', 'Dodge', 'Combat', false, 'KeyL'),
  define('charge', 'Hold to charge ki', 'Combat', true, 'KeyQ'),
  define('block', 'Hold to guard', 'Combat', true, 'KeyC'),
  define('lock', 'Lock / release target', 'Combat', false, 'KeyR', 'Tab'),
  define('beam', 'Kamehameha', 'Combat', false, 'KeyV'),
  define('disc', 'Destructo Disc', 'Combat', false, 'KeyG'),
  define('senzu', 'Use Senzu bean', 'Combat', false, 'KeyH'),
  define('interact', 'Interact / advance dialogue', 'Menus', false, 'KeyE', 'Enter'),
  define('journal', 'Journey & map', 'Menus', false, 'KeyM'),
  define('radar', 'Open / close Dragon Radar', 'Exploration', false, 'KeyT'),
  define('requests', 'People & field requests', 'Exploration', false, 'KeyN'),
  define('pause', 'Pause / resume', 'Menus', false, 'Escape', 'KeyP'),
  define('actions', 'Actions menu', 'Menus', false, 'KeyB'),
  define('camera', 'Capture / release camera', 'Camera', false, 'Backquote'),
  define('cameraDrag', 'Hold to look in drag mode', 'Camera', true, 'Mouse2'),
  define('zoomIn', 'Move camera closer', 'Camera', false, 'WheelUp'),
  define('zoomOut', 'Move camera farther', 'Camera', false, 'WheelDown'),
]);

export const DEFAULT_BINDINGS = Object.freeze(Object.fromEntries(
  BINDING_ACTIONS.map(action => [action.id, action.defaults])
));
export const ACTION_LABELS = Object.freeze(Object.fromEntries(
  BINDING_ACTIONS.map(action => [action.id, action.label])
));
const IDS = new Set(BINDING_ACTIONS.map(action => action.id));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const LEGACY_KEYS = Object.freeze({
  forward:'KeyW', back:'KeyS', left:'KeyA', right:'KeyD', sprint:'ShiftLeft',
  attack:'KeyJ', blast:'KeyK', dodge:'KeyL', charge:'KeyQ', block:'KeyC', lock:'KeyR',
  jump:'Space', fly:'KeyF', interact:'KeyE', beam:'KeyV', senzu:'KeyH', journal:'KeyM',
  descend:'ControlLeft',
});
const NAMED_CODES = new Set([
  'Escape','Tab','Enter','Space','Backspace','Delete','Insert','Home','End','PageUp','PageDown',
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight',
  'ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight',
  'CapsLock','NumLock','ScrollLock','Pause','PrintScreen','ContextMenu',
  'Backquote','Minus','Equal','BracketLeft','BracketRight','Backslash','Semicolon',
  'Quote','Comma','Period','Slash','IntlBackslash','IntlRo','IntlYen',
  'NumpadAdd','NumpadSubtract','NumpadMultiply','NumpadDivide','NumpadDecimal',
  'NumpadEnter','NumpadEqual','NumpadComma','NumpadParenLeft','NumpadParenRight',
  'Convert','NonConvert','KanaMode','Lang1','Lang2','Lang3','Lang4','Lang5',
  'WheelUp','WheelDown',
]);
const BROWSER_KEYS = new Set(['F1','F5','F6','F11','F12','PrintScreen','MetaLeft','MetaRight']);
const MODIFIERS = new Set(['ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight']);

export function isInputCode(code) {
  return typeof code === 'string' && (NAMED_CODES.has(code) || /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Mouse[0-4])$/.test(code));
}

export function inputCode(event) {
  if (!event || typeof event !== 'object') return null;
  if (typeof event.code === 'string' && event.code) return event.code;
  if (Number.isFinite(event.deltaY) && event.deltaY !== 0) return event.deltaY < 0 ? 'WheelUp' : 'WheelDown';
  if (Number.isInteger(event.button) && event.button >= 0 && event.button <= 4) return 'Mouse' + event.button;
  return null;
}

// Call this before dispatching a game action. Shift + movement remains usable;
// Control/Alt/Meta combinations are never silently converted into plain keys.
export function isBrowserShortcut(event) {
  const code = inputCode(event);
  if (!code) return false;
  if (BROWSER_KEYS.has(code)) return true;
  if (event.metaKey) return true;
  return !!((event.ctrlKey || event.altKey) && !MODIFIERS.has(code));
}

export function bindingIssue(input) {
  const code = typeof input === 'string' ? input : inputCode(input);
  if (!isInputCode(code)) return 'Choose a keyboard key, mouse button, or mouse-wheel direction.';
  if (BROWSER_KEYS.has(code)) return keyName(code) + ' is reserved by the browser or operating system.';
  if (typeof input === 'object' && isBrowserShortcut(input)) return 'Choose one key without a Control, Alt, or Command shortcut.';
  return null;
}

export function bindingWarning(code) {
  if (/^(Control|Alt)/.test(code || '')) return 'Holding this modifier with another key can trigger a browser shortcut. X is the default descent key.';
  if (code === 'Mouse3' || code === 'Mouse4') return 'Some browsers reserve side mouse buttons for Back and Forward.';
  if (code === 'Escape') return 'Escape always releases captured mouse control in the browser, even if Pause uses another key.';
  return null;
}

const cleanCode = code => typeof code === 'string' && !bindingIssue(code) ? code : null;

/**
 * Accept a settings object {bindings, keys}, a modern action-to-pair map, or the
 * previous action-to-key map. Optional legacyKeys supplies the v0.1 keys when
 * the first argument is a new map. A saved null is deliberate, never a default.
 */
export function normalizeBindings(raw, legacyKeys) {
  const wrapper = object(raw);
  let source, legacy = false;
  if (has(wrapper, 'bindings') && wrapper.bindings && typeof wrapper.bindings === 'object' && !Array.isArray(wrapper.bindings)) {
    source = wrapper.bindings;
  } else if (has(wrapper, 'keys') && wrapper.keys && typeof wrapper.keys === 'object' && !Array.isArray(wrapper.keys)) {
    source = wrapper.keys; legacy = true;
  } else if (BINDING_ACTIONS.some(({id}) => has(wrapper, id))) {
    source = wrapper;
    legacy = !BINDING_ACTIONS.some(({id}) => has(source, id) && (Array.isArray(source[id]) || source[id] === null));
  } else if (legacyKeys && typeof legacyKeys === 'object' && !Array.isArray(legacyKeys)) {
    source = legacyKeys; legacy = true;
  } else source = {};

  const result = {}, explicit = new Set();
  for (const {id, defaults} of BINDING_ACTIONS) {
    if (!has(source, id)) { result[id] = [...defaults]; continue; }
    explicit.add(id);
    const value = source[id];
    if (Array.isArray(value)) result[id] = [cleanCode(value[0]), cleanCode(value[1])];
    else if (value === null || value === '') result[id] = [null, null];
    else if (legacy && typeof value === 'string') {
      const code = cleanCode(value);
      // Upgrade unchanged v0.1 controls, including the unsafe Ctrl descent.
      if (value === LEGACY_KEYS[id]) result[id] = [...defaults];
      else result[id] = [code, defaults.find(defaultCode => defaultCode && defaultCode !== code) || null];
    } else result[id] = [cleanCode(value), null];
  }

  // User choices win over defaults for newly added actions. Duplicate saved
  // inputs keep their first explicit owner; a key can trigger only one action.
  const used = new Set();
  const priority = [...BINDING_ACTIONS.filter(({id}) => explicit.has(id)), ...BINDING_ACTIONS.filter(({id}) => !explicit.has(id))];
  for (const {id} of priority) for (let slot = 0; slot < 2; slot++) {
    const code = result[id][slot];
    if (!code) continue;
    if (used.has(code)) result[id][slot] = null;
    else used.add(code);
  }
  return result;
}

export function actionForInput(bindings, code) {
  if (!code) return null;
  for (const {id} of BINDING_ACTIONS) if (Array.isArray(bindings?.[id]) && bindings[id].includes(code)) return id;
  return null;
}

export function isActionHeld(bindings, action, pressed) {
  if (!Array.isArray(bindings?.[action]) || !pressed) return false;
  const held = typeof pressed.has === 'function' ? code => pressed.has(code) : code => Array.isArray(pressed) && pressed.includes(code);
  return bindings[action].some(code => code && held(code));
}

/** Swap the replaced slot with any current owner; null explicitly clears it. */
export function rebind(current, action, slot, code) {
  const bindings = normalizeBindings(current);
  if (!IDS.has(action) || (slot !== 0 && slot !== 1)) return {bindings, changed:false, swapped:[], conflicts:[], error:'Unknown control slot.'};
  const error = code === null ? null : bindingIssue(code);
  if (error) return {bindings, changed:false, swapped:[], conflicts:[], error};
  const old = bindings[action][slot];
  if (old === code) return {bindings, changed:false, swapped:[], conflicts:[], error:null};
  const conflicts = [];
  for (const {id} of BINDING_ACTIONS) for (let otherSlot = 0; otherSlot < 2; otherSlot++) {
    if (code !== null && bindings[id][otherSlot] === code && (id !== action || otherSlot !== slot)) conflicts.push({action:id, slot:otherSlot});
  }
  const swapped = conflicts.map(conflict => ({...conflict, from:code, to:old}));
  for (const conflict of conflicts) bindings[conflict.action][conflict.slot] = old;
  bindings[action][slot] = code;
  return {bindings, changed:true, swapped, conflicts, error:null};
}

const KEY_NAMES = Object.freeze({
  Mouse0:'Left mouse', Mouse1:'Middle mouse', Mouse2:'Right mouse', Mouse3:'Mouse 4', Mouse4:'Mouse 5',
  WheelUp:'Wheel up', WheelDown:'Wheel down', Escape:'Esc', Space:'Space', Backquote:'`',
  ShiftLeft:'Left Shift', ShiftRight:'Right Shift', ControlLeft:'Left Ctrl', ControlRight:'Right Ctrl',
  AltLeft:'Left Alt', AltRight:'Right Alt', MetaLeft:'Left Command / Win', MetaRight:'Right Command / Win',
  ArrowUp:'Up arrow', ArrowDown:'Down arrow', ArrowLeft:'Left arrow', ArrowRight:'Right arrow',
  PageUp:'Page Up', PageDown:'Page Down', CapsLock:'Caps Lock', NumLock:'Num Lock', ScrollLock:'Scroll Lock',
  PrintScreen:'Print Screen', ContextMenu:'Menu key', Minus:'-', Equal:'=', BracketLeft:'[', BracketRight:']',
  Backslash:'\\', Semicolon:';', Quote:"'", Comma:',', Period:'.', Slash:'/',
  NumpadAdd:'Num +', NumpadSubtract:'Num -', NumpadMultiply:'Num *', NumpadDivide:'Num /',
  NumpadDecimal:'Num .', NumpadEnter:'Num Enter', NumpadEqual:'Num =', NumpadComma:'Num ,',
});
export function keyName(code) {
  if (!code) return 'Unbound';
  if (has(KEY_NAMES, code)) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return 'Num ' + code.slice(6);
  return String(code);
}

export function bindingLabel(bindings, action, separator = ' / ') {
  const codes = bindings?.[action];
  return Array.isArray(codes) && codes.some(Boolean) ? codes.filter(Boolean).map(keyName).join(separator) : 'Unbound';
}
