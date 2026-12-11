import test from 'node:test';
import assert from 'node:assert/strict';
import { InterwarScene } from '../public/interwar-scene.mjs';
import { CivilianWorld, INTERWAR_MAP } from '../public/interwar-model.mjs';

// Only the browser surface is replaced. The scene constructor, panel handlers,
// input controller, movement, dialogue and repair all use their real classes.
class Element {
  constructor(tag, ownerDocument) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = ownerDocument;
    this.dataset = {}; this.attributes = new Map(); this.children = []; this.buttons = [];
    this.named = new Map(); this.textContent = ''; this.open = false; this.disabled = false;
    const properties = new Map();
    this.style = { getPropertyValue: key => properties.get(key) || '', setProperty: (key, value) => properties.set(key, value), removeProperty: key => properties.delete(key) };
    const classes = new Set();
    this.classList = { add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)), toggle: (name, force) => force ? classes.add(name) : classes.delete(name) };
  }
  set innerHTML(markup) {
    this.markup = markup; this.buttons = []; this.named.clear();
    for (const match of markup.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const id = match[2].match(/\bid="([^"]+)"/);
      if (id) this.named.set(id[1], new Element(match[1], this.ownerDocument));
    }
    for (const match of markup.matchAll(/<button\b([^>]*)>/gi)) {
      const button = new Element('button', this.ownerDocument);
      button.parentElement = this; button.disabled = /\bdisabled\b/.test(match[1]);
      for (const attribute of match[1].matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
        const key = attribute[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        button.dataset[key] = attribute[2];
      }
      this.buttons.push(button);
    }
  }
  get innerHTML() { return this.markup || ''; }
  querySelector(selector) {
    if (selector.startsWith('#')) return this.named.get(selector.slice(1)) || null;
    if (selector === 'button:not([disabled])') return this.buttons.find(button => !button.disabled) || null;
    const data = selector.match(/^\[data-([a-z-]+)="([^"]*)"\]$/);
    if (data) {
      const key = data[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      return this.buttons.find(button => button.dataset[key] === data[2]) || null;
    }
    return null;
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener() {}
  removeEventListener() {}
  append(...children) { children.forEach(child => { child.parentElement = this; this.children.push(child); }); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
  contains(node) { return node === this || node?.parentElement === this; }
  closest(selector) { return selector === 'button' && this.tagName === 'BUTTON' ? this : null; }
  focus() { this.ownerDocument.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  getBoundingClientRect() { return { width: 640, height: 480, left: 0, top: 0 }; }
  getContext() { return {}; }
}

function fixture(t, phase = 'order', point = INTERWAR_MAP.points.spawn) {
  const previousDocument = globalThis.document;
  const document = { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {}, createElement(tag) { return new Element(tag, this); } };
  globalThis.document = document;
  const root = new Element('section', document);
  const completions = [], saves = [];
  const checkpoint = { ...new CivilianWorld({ seed: 1926 }).serialize(), phase, player: { ...point, facing: 0 } };
  const scene = new InterwarScene(root, { checkpoint, onComplete: () => completions.push(scene.checkpoint()), onSave: value => saves.push(value) });
  // Activate simulation and panels without asking the canvas shim to draw.
  scene.active = true; scene.refresh();
  t.after(() => { scene.destroy(); if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument; });
  const button = selector => {
    const found = scene.$('civilian-panel').querySelector(selector);
    assert.ok(found, `The visible panel must provide ${selector}`);
    return found;
  };
  const click = selector => scene.panelAction({ target: button(selector) });
  return { scene, button, click, completions, saves };
}

const position = scene => ({ x: scene.world.snapshot().player.x, y: scene.world.snapshot().player.y });

test('an NPC choice advances the real visit while the dialogue prevents walking', t => {
  const { scene, click } = fixture(t, 'customer', INTERWAR_MAP.points.customer);
  scene.input.heldKeys.add('KeyD');
  scene.interact();
  assert.equal(scene.dialog.open, true);
  assert.equal(scene.input.enabled, false);
  assert.equal(scene.world.snapshot().dialogue.speaker, 'Frau Keller');
  const before = position(scene);
  scene.update(0.1);
  assert.deepEqual(position(scene), before);
  click('[data-choice="inspect-lamp"]');
  assert.equal(scene.world.snapshot().phase, 'inspect');
  assert.equal(scene.dialog.open, false);
  assert.equal(scene.input.enabled, true);
  assert.deepEqual(scene.input.sample(), { moveX: 0, moveY: 0 }, 'Dismissal does not restore a key held before the dialogue');
});

test('the visible repair buttons rotate real links and explicitly switch on the completed lamp', t => {
  const { scene, button, click } = fixture(t, 'inspect', INTERWAR_MAP.points.lamp);
  scene.interact();
  assert.equal(scene.dialog.open, true);
  assert.equal(scene.input.enabled, false);
  assert.equal(button('[data-scene-action="test-lamp"]').disabled, true);
  click('[data-scene-action="test-lamp"]');
  assert.equal(scene.world.snapshot().lampOn, false);
  const before = position(scene);
  const solved = [2, 0, 0, 3, 1];
  solved.forEach((rotation, index) => {
    for (let turns = 0; scene.world.snapshot().repair.tiles[index].rotation !== rotation && turns < 4; turns++) click(`[data-rotate="${index}"]`);
    assert.equal(scene.world.snapshot().repair.tiles[index].rotation, rotation, 'Panel input reaches the active repair');
  });
  assert.equal(scene.world.snapshot().repair.connected, true);
  assert.equal(scene.world.snapshot().lampOn, false, 'The connected board remains visible for the player to inspect');
  assert.equal(button('[data-scene-action="test-lamp"]').disabled, false);
  scene.update(0.1); assert.deepEqual(position(scene), before);
  click('[data-scene-action="test-lamp"]');
  assert.equal(scene.world.snapshot().lampOn, true);
  assert.equal(scene.world.snapshot().phase, 'return-1926');
  assert.equal(scene.world.snapshot().dialogue.speaker, 'Frau Keller');
  assert.equal(scene.dialog.open, true);
  click('[data-choice="leave-customer"]');
  assert.equal(scene.dialog.open, false);
});

test('work notes and pause stop an active route and resume without held keys or touch movement', t => {
  const { scene, click } = fixture(t);
  for (const open of ['openNote', 'openPause']) {
    assert.equal(scene.world.setDestination(INTERWAR_MAP.points.kit), true);
    scene.update(0.05);
    scene.input.heldKeys.add('KeyD'); scene.input.heldPointers.set(7, 'moveRight');
    scene.input.stick.x = 0.6; scene.input.stick.y = -0.4;
    const before = position(scene);
    scene[open]();
    scene.update(0.1);
    assert.deepEqual(position(scene), before);
    assert.equal(scene.world.snapshot().destination, null);
    assert.equal(scene.input.enabled, false);
    click('[data-scene-action="resume"]');
    assert.equal(scene.input.enabled, true);
    assert.deepEqual(scene.input.sample(), { moveX: 0, moveY: 0 });
    scene.update(0.1);
    assert.deepEqual(position(scene), before, 'Closing a panel cannot restart old movement');
  }
});

test('ordinary HUD refreshes preserve an ongoing point walk and its moving state', t => {
  const { scene } = fixture(t);
  const target = INTERWAR_MAP.points.kit;
  assert.equal(scene.world.setDestination(target), true);
  const start = position(scene);
  for (let i = 0; i < 5; i++) { scene.refresh(); scene.update(0.05); }
  assert.ok(Math.hypot(position(scene).x - start.x, position(scene).y - start.y) > 30);
  assert.ok(scene.world.snapshot().destination, 'The route survives consecutive refreshes');
  assert.equal(scene.world.snapshot().player.moving, true, 'The refresh does not stop the actor each frame');
  for (let i = 0; i < 100 && scene.world.snapshot().destination; i++) scene.update(0.05);
  assert.equal(scene.world.snapshot().destination, null);
  assert.ok(Math.hypot(position(scene).x - target.x, position(scene).y - target.y) < 2.1);
});

test('finishing the ledger records the episode but only the continuation button leaves the scene', t => {
  const { scene, click, completions, saves } = fixture(t, 'return-1930', INTERWAR_MAP.points.ledger);
  scene.interact();
  click('[data-choice="finish-visit"]');
  assert.equal(scene.world.snapshot().complete, true);
  assert.equal(scene.dialog.open, true);
  assert.equal(saves.at(-1).phase, 'complete');
  for (let i = 0; i < 3; i++) { scene.refresh(); scene.update(0.1); }
  assert.deepEqual(completions, [], 'Model completion and panel refresh do not advance the campaign');
  click('[data-scene-action="complete"]');
  assert.equal(completions.length, 1);
  assert.equal(completions[0].phase, 'complete');
});
