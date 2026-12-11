import test from 'node:test';
import assert from 'node:assert/strict';
import { CivilianInput } from '../public/civilian-input.mjs';

class Events {
  constructor() { this.listeners = new Map(); this.parentNode = null; }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(callback);
  }
  removeEventListener(type, callback) { this.listeners.get(type)?.delete(callback); }
  emit(type, properties = {}) {
    const event = { type, target: this, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; }, ...properties };
    this.dispatch(event);
    return event;
  }
  dispatch(event) {
    for (const callback of [...(this.listeners.get(event.type) || [])]) callback(event);
    if (!event.stopped) this.parentNode?.dispatch(event);
  }
  get listenerCount() { return [...this.listeners.values()].reduce((sum, listeners) => sum + listeners.size, 0); }
}

class Classes {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach(name => this.values.add(name)); }
  remove(...names) { names.forEach(name => this.values.delete(name)); }
  contains(name) { return this.values.has(name); }
  toggle(name, active) { if (active ?? !this.contains(name)) this.add(name); else this.remove(name); }
}

class Element extends Events {
  constructor(tag, ownerDocument) {
    super();
    this.tagName = tag.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = new Map();
    this.classList = new Classes();
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.captured = new Set();
    this.style = {
      touchAction: '',
      setProperty(name, value) { this[name] = value; },
      getPropertyValue(name) { return this[name] || ''; },
      removeProperty(name) { delete this[name]; },
    };
    this.rect = { left: 10, top: 20, width: 400, height: 300 };
  }
  set className(value) { this.classList.values = new Set(value.split(/\s+/).filter(Boolean)); }
  get className() { return [...this.classList.values].join(' '); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  remove() {
    if (this.parentNode?.children) this.parentNode.children = this.parentNode.children.filter(child => child !== this);
    this.parentNode = null;
  }
  matches(selector) {
    if (selector === '[contenteditable]:not([contenteditable="false"])') return this.attributes.has('contenteditable') && this.getAttribute('contenteditable') !== 'false';
    if (selector === 'a[href]') return this.tagName === 'A' && this.attributes.has('href');
    if (selector.startsWith('[role=')) return this.getAttribute('role') === selector.match(/"(.*?)"/)[1];
    return this.tagName.toLowerCase() === selector;
  }
  closest(selectors) {
    for (let element = this; element instanceof Element; element = element.parentNode) {
      if (selectors.split(',').some(selector => element.matches(selector.trim()))) return element;
    }
    return null;
  }
  getBoundingClientRect() { return this.rect; }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) {
    if (!this.captured.delete(id)) return;
    this.emit('lostpointercapture', { pointerId: id });
  }
}

function environment(t) {
  const windowEvents = new Events(), document = new Events(), media = new Events(), instances = [];
  document.parentNode = windowEvents;
  document.hidden = false;
  document.createElement = tag => new Element(tag, document);
  media.matches = false;
  const replacements = {
    document,
    addEventListener: windowEvents.addEventListener.bind(windowEvents),
    removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    matchMedia: () => media,
  };
  const previous = new Map(Object.keys(replacements).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(replacements)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => {
    instances.forEach(input => input.destroy());
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return {
    window: windowEvents, document, media,
    make(options = {}) {
      const canvas = document.createElement('canvas'), root = document.createElement('div');
      canvas.parentNode = document;
      root.parentNode = document;
      canvas.style.touchAction = 'pan-y';
      root.hidden = true;
      const input = new CivilianInput(canvas, { touchRoot: root, ...options });
      instances.push(input);
      const [stick, button] = root.children;
      if (stick) stick.rect = { left: 0, top: 0, width: 120, height: 120 };
      return { input, canvas, root, stick, button };
    },
  };
}

const press = (target, code, extra = {}) => target.emit('keydown', { code, repeat: false, ...extra });
const release = (target, code) => target.emit('keyup', { code });
const point = (target, type, pointerId, clientX = 60, clientY = 60, extra = {}) => target.emit(type, { pointerId, clientX, clientY, button: 0, pointerType: 'touch', ...extra });
const stopped = input => assert.deepEqual(input.sample(), { moveX: 0, moveY: 0 });

test('disabled civilian controls reject input, and an interaction may safely disable them inside its callback', t => {
  const env = environment(t);
  let controller, interactions = 0, pauses = 0, destinations = 0;
  const { input, canvas, stick, button } = env.make({
    settings: { showTouch: true },
    onInteract: () => { interactions++; controller.setEnabled(false); },
    onPause: () => pauses++, onDestination: () => destinations++,
  });
  controller = input;
  press(env.window, 'KeyW'); press(env.window, 'KeyE'); press(env.window, 'Escape');
  point(stick, 'pointerdown', 1, 110, 60);
  point(button, 'pointerdown', 2);
  point(canvas, 'pointerdown', 3); point(canvas, 'pointerup', 3);
  stopped(input);
  assert.equal(interactions + pauses + destinations, 0);
  input.setEnabled(true);
  press(env.window, 'KeyW');
  point(stick, 'pointerdown', 1, 110, 60);
  assert.ok(input.sample().moveX > 0);
  point(button, 'pointerdown', 2);
  assert.equal(interactions, 1);
  assert.equal(input.enabled, false);
  assert.equal(stick.captured.size + button.captured.size, 0);
  assert.equal(button.classList.contains('is-pressed'), false);
  stopped(input);
  input.setEnabled(true);
  stopped(input);
  press(env.window, 'KeyW', { repeat: true });
  stopped(input);
  button.emit('click', { detail: 1 });
  assert.equal(interactions, 1, 'the pointer compatibility click must not invoke the action again');
});

test('saved civilian bindings replace defaults, actions do not repeat, and Escape and arrows remain usable', t => {
  const env = environment(t), counts = { interact: 0, pause: 0, journal: 0, map: 0 };
  const { input, canvas } = env.make(Object.fromEntries(Object.keys(counts).map(action => [`on${action[0].toUpperCase()}${action.slice(1)}`, () => counts[action]++])));
  input.setEnabled(true);
  press(env.window, 'KeyW');
  assert.equal(input.sample().moveY, -1);
  input.setBindings({ moveUp: 'KeyI', moveRight: 'KeyL', interact: 'KeyF', pause: 'KeyO', journal: 'KeyN', map: 'KeyP' });
  stopped(input);
  assert.equal(press(env.window, 'KeyW').defaultPrevented, false);
  press(env.window, 'KeyI'); press(env.window, 'KeyL');
  assert.ok(Math.abs(Math.hypot(...Object.values(input.sample())) - 1) < 1e-9);
  assert.ok(input.sample().moveY < 0 && input.sample().moveX > 0);
  release(env.window, 'KeyI'); release(env.window, 'KeyL');
  press(env.window, 'ArrowLeft'); assert.equal(input.sample().moveX, -1); release(env.window, 'ArrowLeft');
  press(env.window, 'KeyE');
  press(env.window, 'KeyF'); press(env.window, 'KeyF', { repeat: true }); press(env.window, 'KeyF');
  assert.equal(counts.interact, 1);
  release(env.window, 'KeyF'); press(env.window, 'KeyF');
  press(env.window, 'Escape'); release(env.window, 'Escape'); press(env.window, 'KeyO');
  press(env.window, 'KeyN'); press(env.window, 'KeyP');
  assert.deepEqual(counts, { interact: 2, pause: 2, journal: 1, map: 1 });
  input.setBindings({ interact: 'Mouse2', moveRight: 'Mouse0' });
  point(canvas, 'pointerdown', 10, 60, 60, { pointerType: 'mouse', button: 2 });
  point(canvas, 'pointerdown', 10, 60, 60, { pointerType: 'mouse', button: 2 });
  assert.equal(counts.interact, 3);
  point(env.window, 'pointercancel', 10, 60, 60, { pointerType: 'mouse', button: -1 });
  point(canvas, 'pointerdown', 11, 60, 60, { pointerType: 'mouse' });
  assert.equal(input.sample().moveX, 1);
  point(env.window, 'pointerup', 11, 60, 60, { pointerType: 'mouse', button: -1 });
  stopped(input);
});

test('two-slot civilian controls honor alternates and explicit unbindings from the shared settings',t=>{
  const env=environment(t);let interactions=0;
  const {input,canvas}=env.make({bindings:{moveUp:['KeyI','KeyK'],moveLeft:[null,null],interact:['KeyF','Mouse3']},onInteract:()=>interactions++});
  input.setEnabled(true);
  press(env.window,'KeyK');assert.equal(input.sample().moveY,-1);release(env.window,'KeyK');
  press(env.window,'KeyI');assert.equal(input.sample().moveY,-1);release(env.window,'KeyI');
  press(env.window,'ArrowUp');press(env.window,'ArrowLeft');press(env.window,'KeyA');stopped(input);
  point(canvas,'pointerdown',51,60,60,{pointerType:'mouse',button:3});assert.equal(interactions,1);
  point(env.window,'pointerup',51,60,60,{pointerType:'mouse',button:3});
  press(env.window,'KeyF');assert.equal(interactions,2);release(env.window,'KeyF');
  input.setSettings({keyBindings:{moveUp:['KeyW','ArrowUp'],interact:['KeyE','KeyZ']}});
  press(env.window,'KeyZ');assert.equal(interactions,3);
  press(env.window,'KeyW');assert.equal(input.sample().moveY,-1);
  input.setEnabled(false);stopped(input);
});

test('forms, dialogs, composition, shortcuts and Tab keep their native keyboard behavior', t => {
  const env = environment(t);
  let interactions = 0, pauses = 0;
  const { input, button } = env.make({ onInteract: () => interactions++, onPause: () => pauses++ });
  input.setEnabled(true);
  const editable = env.document.createElement('div'), child = env.document.createElement('span');
  editable.setAttribute('contenteditable', ''); editable.append(child);
  const dialog = env.document.createElement('dialog'), paragraph = env.document.createElement('p');
  dialog.append(paragraph);
  const textbox = env.document.createElement('div'); textbox.setAttribute('role', 'textbox');
  const targets = ['input', 'textarea', 'select', 'button'].map(tag => env.document.createElement(tag));
  targets.push(child, paragraph, textbox, button);
  for (const target of targets) {
    for (const code of ['KeyW', 'KeyE', 'Escape', 'ArrowDown']) assert.equal(press(env.window, code, { target }).defaultPrevented, false);
  }
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }, { defaultPrevented: true }]) {
    press(env.window, 'KeyE', extra); press(env.window, 'KeyW', extra);
  }
  stopped(input);
  assert.equal(interactions + pauses, 0);
  press(env.window, 'KeyW');
  assert.equal(input.sample().moveY, -1);
  env.document.emit('focusin', { target: targets[0] });
  stopped(input);
  input.setBindings({ interact: 'Tab' });
  assert.equal(press(env.window, 'Tab').defaultPrevented, false);
  assert.equal(interactions, 0);
});

test('one finger can walk while another interacts, with independent releases and no repeated action', t => {
  const env = environment(t);
  let interactions = 0;
  const { input, root, stick, button } = env.make({ settings: { showTouch: true }, onInteract: () => interactions++ });
  input.setEnabled(true);
  assert.equal(root.hidden, false);
  point(stick, 'pointerdown', 1, 110, 60);
  assert.equal(input.sample().moveX, 1);
  point(button, 'pointerdown', 2); point(button, 'pointerdown', 2);
  assert.equal(interactions, 1);
  assert.equal(button.classList.contains('is-pressed'), true);
  assert.equal(input.sample().moveX, 1);
  point(env.window, 'pointermove', 1, 60, 10);
  assert.equal(input.sample().moveY, -1);
  point(env.window, 'pointerup', 2);
  assert.equal(button.classList.contains('is-pressed'), false);
  assert.equal(input.sample().moveY, -1);
  assert.equal(stick.hasPointerCapture(1), true);
  point(env.window, 'pointerup', 1);
  stopped(input);
  assert.equal(stick.captured.size + button.captured.size, 0);
  input.setAction('Speak to the neighbour', true);
  assert.equal(button.getAttribute('aria-label'), 'Speak to the neighbour');
  button.emit('click', { detail: 0 });
  assert.equal(interactions, 2, 'native keyboard or assistive activation remains available');
  assert.equal(button.emit('keydown', { code: 'Enter', repeat: true }).defaultPrevented, true);
  input.setAction('Come closer', false);
  assert.equal(button.disabled, true);
  point(button, 'pointerdown', 3); button.emit('click', { detail: 0 });
  assert.equal(interactions, 2);
});

test('cancel, capture loss, blur and hidden documents never leave movement or action pointers held', t => {
  const env = environment(t);
  let interactions = 0;
  const { input, stick, button } = env.make({ settings: { showTouch: true }, onInteract: () => interactions++ });
  input.setEnabled(true);
  for (const loss of ['cancel', 'capture', 'blur', 'visibility']) {
    point(stick, 'pointerdown', 1, 110, 60);
    point(button, 'pointerdown', 2);
    assert.equal(input.sample().moveX, 1);
    if (loss === 'cancel') {
      point(env.window, 'pointercancel', 1); point(env.window, 'pointercancel', 2);
    } else if (loss === 'capture') {
      stick.releasePointerCapture(1); button.releasePointerCapture(2);
    } else if (loss === 'blur') {
      press(env.window, 'KeyW'); env.window.emit('blur');
    } else {
      press(env.window, 'KeyW'); env.document.hidden = true; env.document.emit('visibilitychange');
      env.document.hidden = false;
    }
    stopped(input);
    assert.equal(button.classList.contains('is-pressed'), false);
    assert.equal(stick.captured.size + button.captured.size, 0);
    point(env.window, 'pointermove', 1, 110, 60);
    point(env.window, 'pointerup', 1); point(env.window, 'pointerup', 2);
    button.emit('click', { detail: 1 });
    stopped(input);
  }
  assert.equal(interactions, 4, 'releases and compatibility clicks cannot retrigger an action');
});

test('canvas destinations require a completed short click or tap and respect custom mouse actions', t => {
  const env = environment(t), destinations = [];
  let interactions = 0;
  const { input, canvas } = env.make({ onDestination: value => destinations.push(value), onInteract: () => interactions++ });
  input.setEnabled(true);
  point(canvas, 'pointerdown', 1, 210, 95, { pointerType: 'mouse' });
  assert.equal(destinations.length, 0);
  point(env.window, 'pointerup', 1, 210, 95, { pointerType: 'mouse' });
  assert.deepEqual(destinations[0], { x: .5, y: .25, clientX: 210, clientY: 95, pointerType: 'mouse' });
  point(canvas, 'pointerdown', 2, 110, 170); point(env.window, 'pointerup', 2, 110, 170);
  assert.equal(destinations[1].pointerType, 'touch');
  point(canvas, 'pointerdown', 3, 110, 170); point(env.window, 'pointermove', 3, 140, 170); point(env.window, 'pointerup', 3, 110, 170);
  point(canvas, 'pointerdown', 4, 110, 170); point(env.window, 'pointercancel', 4); point(env.window, 'pointerup', 4, 110, 170);
  point(canvas, 'pointerdown', 5, 110, 170); canvas.releasePointerCapture(5); point(env.window, 'pointerup', 5, 110, 170);
  point(canvas, 'pointerdown', 6, 110, 170); point(canvas, 'pointerdown', 7, 110, 170);
  point(env.window, 'pointerup', 6, 110, 170); point(env.window, 'pointerup', 7, 110, 170);
  point(canvas, 'pointerdown', 8, 110, 170); input.setEnabled(false); input.setEnabled(true); point(env.window, 'pointerup', 8, 110, 170);
  assert.equal(destinations.length, 2);
  input.setBindings({ interact: 'Mouse0' });
  point(canvas, 'pointerdown', 9, 110, 170, { pointerType: 'mouse' }); point(env.window, 'pointerup', 9, 110, 170, { pointerType: 'mouse' });
  assert.equal(interactions, 1);
  assert.equal(destinations.length, 2);
  stopped(input);
});

test('touch settings share the existing preferences and hiding forced controls releases their movement', t => {
  const env = environment(t);
  const { input, root, stick, button } = env.make();
  input.setEnabled(true);
  assert.equal(root.hidden, true);
  input.setSettings({ showTouch: true, touchOpacity: .32, touchScale: .7, leftHanded: true });
  assert.equal(root.hidden, false);
  assert.equal(root.classList.contains('is-left-handed'), true);
  assert.equal(root.style.getPropertyValue('--touch-opacity'), '0.32');
  assert.equal(root.style.getPropertyValue('--touch-scale'), '0.7');
  assert.match(button.style.minWidth, /48px/);
  assert.match(stick.style.minWidth, /80px/);
  point(stick, 'pointerdown', 1, 110, 60, { pointerType: 'mouse' });
  assert.equal(input.sample().moveX, 1);
  input.setSettings({ showTouch: false });
  assert.equal(root.hidden, true);
  assert.equal(stick.tabIndex, -1);
  stopped(input);
  env.media.emit('change', { matches: true });
  assert.equal(root.hidden, false);
  assert.equal(stick.tabIndex, 0);
});

test('destroy removes every listener and owned control, releasing captures and restoring canvas behavior', t => {
  const env = environment(t);
  let calls = 0;
  const { input, canvas, root, stick, button } = env.make({ settings: { showTouch: true }, onInteract: () => calls++, onDestination: () => calls++ });
  input.setEnabled(true);
  point(stick, 'pointerdown', 1, 110, 60);
  point(button, 'pointerdown', 2);
  assert.equal(calls, 1);
  input.destroy(); input.destroy();
  assert.equal(canvas.style.touchAction, 'pan-y');
  assert.equal(root.children.length, 0);
  assert.equal(root.hidden, true);
  assert.equal(root.getAttribute('role'), null);
  assert.equal(stick.captured.size + button.captured.size, 0);
  for (const target of [env.window, env.document, env.media, canvas, root, stick, button]) assert.equal(target.listenerCount, 0);
  press(env.window, 'KeyE'); button.emit('click', { detail: 0 });
  point(canvas, 'pointerdown', 3); point(env.window, 'pointerup', 3);
  assert.equal(calls, 1);
  stopped(input);
});
