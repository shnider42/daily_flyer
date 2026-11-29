import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createGame } from '../public/sim.mjs';
import { roleProfile, canObserve, observationBlocksFire } from '../public/squad-roles.mjs';
import { HAND_GRENADES } from '../public/hand-grenades.mjs';
import { GroundOrderTap, ThrowableDrag, touchGroundAction } from '../public/touch-input.mjs';
import { createDefaultBindings, rebindControl, eventToken, bindingLabel, actionsForToken, actionHeld } from '../public/control-bindings.mjs';
import { DesktopWheelZoom } from '../public/desktop-input.mjs';
import { equipmentFor, normalizeEquipment, EquipmentSelection, EquipmentWheelSteps } from '../public/equipment.mjs';

// Run the production gesture, dispatch and controls functions together. The
// fixture replaces rendering/storage/transport, not equipment routing logic.
const app = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
function block(first, after) {
  const start = app.indexOf(first), end = app.indexOf(after, start + first.length);
  assert.ok(start > 0 && end > start, `production block ${first} must be available`);
  return app.slice(start, end);
}
function declaration(name) {
  const line = app.match(new RegExp(`^const ${name} = .*`, 'm'))?.[0];
  assert.ok(line, `production ${name} declaration must be available`);
  return line;
}
const production = [
  declaration('neutralInput'), declaration('orderConfirmButton'),
  block('function clearInput()', 'function startMission('),
  block('function toggleMap()', 'async function selectCoopSoldier('),
  block('function toggleObservation()', 'function assistAction('),
  block("canvas.addEventListener('wheel'", 'function pingLocation('),
  block('function dispatchControl(', 'function updateHUD()'),
].join('\n');

class Surface {
  handlers = new Map();
  hidden = false;
  attributes = {};
  style = { removeProperty(name) { delete this[name]; } };
  constructor() {
    const classes = new Set();
    this.classList = { contains: name => classes.has(name), add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)), toggle: (name, on) => on ? classes.add(name) : classes.delete(name) };
  }
  addEventListener(type, handler) { this.handlers.set(type, [...this.handlers.get(type) || [], handler]); }
  setPointerCapture(id) { this.captured = id; }
  releasePointerCapture() { this.captured = null; }
  getBoundingClientRect() { return { width: 432, height: 244 }; }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() {}
  emit(type, options = {}) {
    const event = { type, target: this, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 240, clientY: 180,
      timeStamp: 100, prevented: false, defaultPrevented: false,
      preventDefault() { this.prevented = true; this.defaultPrevented = true; }, ...options };
    for (const handler of this.handlers.get(type) || []) handler(event);
    return event;
  }
}

function fixture({ role = 'grenadier', bindings = createDefaultBindings(), online = false } = {}) {
  const canvas = new Surface(), window = new Surface(), document = new Surface(), elements = new Map(), calls = [];
  const element = id => { if (!elements.has(id)) elements.set(id, new Surface()); return elements.get(id); };
  for (const id of ['coopOverlay', 'pauseOverlay', 'resultOverlay', 'equipmentSelector']) element(id).hidden = true;
  const game = createGame({ seed: 41, squadRoles: [role, 'rifleman', 'medic', 'support'] });
  const state = {
    canvas, window, document, game, keys: new Set(),
    preferences: { keyBindings: bindings, cameraZoom: 1, mobileCameraZoom: .75, guidance: 'expert', autoReload: false },
    mode: 'playing', paused: false, showMap: false, placingOrder: false, placingPing: false, gearOpen: false,
    touch: false, soldierSelectionPending: false, storyCardOpen: false, dialogOpen: false, isOnline: online,
    pointer: { x: 240, y: 180, valid: true, fire: false }, desktopPointerId: null,
    desktopWheelZoom: new DesktopWheelZoom(), equipmentWheelSteps: new EquipmentWheelSteps(), equipmentSelection: new EquipmentSelection(),
    equippedItem: 'primary', equipmentOwnerKey: '', equipmentFireBlocked: false, equipmentBlockedFireTokens: new Set(), equipmentWasObserving: false,
    equipmentUiKey: '', equipmentPanelSize: { width: 432, height: 244 }, observing: false,
    selectedThrowable: 'frag', throwableTypes: ['frag', 'flashbang', 'smoke'], throwAim: null, touchAim: null,
    actions: { reload: false, smoke: false, grenade: false, frag: false, flashbang: false },
    touchInput: { moveX: 0, moveY: 0, aimX: 0, aimY: 0, aimStrength: 0, wasFiring: false, interact: false },
    activeSticks: new Map(), interactionPointer: null, groundOrderTap: new GroundOrderTap(), throwableDrag: new ThrowableDrag(),
    equipmentFor, normalizeEquipment, roleProfile, canObserve, observationBlocksFire, HAND_GRENADES,
    eventToken, actionsForToken, touchGroundAction,
    renderer: { width: 1280, height: 720, screenToWorld: (x, y) => ({ x: x + 400, y: y + 500 }), worldToScreen: (x, y) => ({ x: x - 400, y: y - 500 }) },
    screenPoint: event => ({ x: event.clientX, y: event.clientY, inside: true }),
    $: element, text: (id, value) => { element(id).textContent = String(value); },
    attr: (target, name, value) => { target.attributes[name] = String(value); },
    style: (target, name, value) => { target.style[name] = value; },
    flag: (target, name, value) => target.classList.toggle(name, value),
    escape: value => String(value ?? ''), clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    audio: { click: () => calls.push('click') }, coop: { connected: true, clearInput: () => calls.push('cancel-coop-input') },
    updateHUD() {}, updateGuidance() {}, updateStoryUI() {}, measureSafeInsets() {}, recordGuidance() {}, syncMapUI() {},
    updateTouchIntent: () => ({ moveX: 0, moveY: 0, aiming: false, firing: false, sprint: false }),
    assistAction: () => ({ label: 'Bandage' }),
    closeOrders() { document.body.classList.remove('orders-open'); }, closeGear() { state.gearOpen = false; },
    pause(value = true) { state.paused = value; state.clearInput(); },
    doOrder: (...args) => calls.push(['order', ...args]), pingLocation: point => calls.push(['ping', point]),
    toast: message => calls.push(['toast', message]),
    framePacer: { reset() {} }, frameMeter: { reset() {} }, flushCameraZoomSave() {},
    setDesktopCameraZoom(value) { state.preferences.cameraZoom = value; calls.push(['zoom', value]); },
  };
  document.body = new Surface();
  document.querySelector = () => state.dialogOpen ? element('dialog') : null;
  state.player = () => state.game.squad.find(actor => actor.id === state.game.playerId);
  state.held = action => actionHeld(action, state.keys, state.preferences.keyBindings);
  state.bind = action => bindingLabel(state.preferences.keyBindings[action]?.find(Boolean));
  state.online = () => state.isOnline;
  vm.runInNewContext(production, state);
  state.ensureEquipmentActor();
  calls.length = 0;
  const keydown = (code, options) => window.emit('keydown', { code, ...options });
  const keyup = (code, options) => window.emit('keyup', { code, ...options });
  const mouseDown = (button = 0, options) => canvas.emit('mousedown', { button, ...options });
  const mouseUp = (button = 0, options) => window.emit('mouseup', { button, ...options });
  // The game/network loop consumes one-shot action flags after each input frame.
  const frame = () => { const input = { ...state.controls() }; for (const action of Object.keys(state.actions)) state.actions[action] = false; state.throwAim = null; return input; };
  function choose(id) {
    keydown('KeyV');
    for (let step = 0; state.equipmentSelection.highlightedId !== id && step < 10; step++) canvas.emit('wheel', { deltaY: 100 });
    assert.equal(state.equipmentSelection.highlightedId, id, `${id} must be reachable from this actor’s loadout`);
    keyup('KeyV');
    assert.equal(state.equippedItem, id);
  }
  return { state, canvas, window, elements, calls, keydown, keyup, mouseDown, mouseUp, frame, choose };
}

const useFields = ['fire', 'interact', 'reload', 'smoke', 'grenade', 'frag', 'flashbang', 'observe'];
function assertNoUse(input, message = 'no equipment activates') {
  for (const field of useFields) assert.equal(input[field], false, `${message}: ${field}`);
}

test('hold and scroll previews real equipment without zooming or using it, while movement continues', () => {
  const f = fixture(), actor = f.state.player(), stock = actor.grenades;
  f.keydown('KeyW'); f.keydown('ShiftLeft'); f.keydown('KeyV');
  assert.equal(f.state.equipmentSelection.active, true);
  assert.equal(f.elements.get('equipmentSelector').hidden, false);
  assert.equal(f.canvas.emit('wheel', { deltaY: 100 }).prevented, true);
  assert.equal(f.state.equipmentSelection.highlightedId, 'launcher');
  assert.equal(f.state.equippedItem, 'primary');
  assert.equal(f.elements.get('equipmentSelectionName').textContent, '40 mm launcher');
  assert.equal(f.elements.get('equipmentChoices').attributes['aria-activedescendant'], 'equipment-option-launcher');
  f.keydown('KeyV', { repeat: true });
  for (const key of ['KeyR', 'KeyG', 'KeyN', 'KeyB', 'KeyE']) f.keydown(key);
  f.mouseDown();
  const selecting = f.frame();
  assert.equal(selecting.moveY, -1); assert.equal(selecting.sprint, true); assertNoUse(selecting);
  assert.equal(f.state.preferences.cameraZoom, 1);
  assert.equal(actor.grenades, stock, 'previewing never spends ammunition');
  f.mouseUp(); f.keyup('KeyE'); f.keyup('KeyV');
  assert.equal(f.state.equippedItem, 'launcher');
  assert.equal(f.elements.get('equipmentSelector').hidden, true);
  assertNoUse(f.frame(), 'releasing the selector only equips');
  f.canvas.emit('wheel', { deltaY: -100 });
  assert.equal(f.state.preferences.cameraZoom, 1.05, 'normal wheel zoom resumes after selection');
});

test('the final alternate key or mouse release commits once before normal capture loss', () => {
  const bindings = rebindControl(createDefaultBindings(), 'equipmentSelect', 1, 'Mouse4').bindings;
  const f = fixture({ bindings });
  f.keydown('KeyW'); f.keydown('KeyV');
  f.canvas.emit('pointerdown', { button: 4, pointerId: 7 }); f.mouseDown(4);
  f.canvas.emit('wheel', { deltaY: 200 });
  f.keyup('KeyV', { ctrlKey: true });
  assert.equal(f.state.equipmentSelection.active, true, 'another selector binding remains held');
  assert.equal(f.state.equippedItem, 'primary');
  f.window.emit('pointerup', { button: 4, pointerId: 7 });
  f.canvas.emit('lostpointercapture', { button: 4, pointerId: 7 });
  f.mouseUp(4, { altKey: true });
  assert.equal(f.state.equippedItem, 'frag');
  assert.equal(f.state.equipmentSelection.active, false);
  assert.equal(f.calls.filter(call => call === 'click').length, 1);
  assert.equal(f.state.keys.has('KeyW'), true);
  assertNoUse(f.frame());
});

test('a mouse-bound selector cancels on abnormal capture loss without issuing a ground order', () => {
  const bindings = rebindControl(createDefaultBindings(), 'equipmentSelect', 0, 'Mouse2', { resolveConflict: true }).bindings;
  for (const type of ['pointercancel', 'lostpointercapture']) {
    const f = fixture({ bindings }); f.keydown('KeyW');
    f.canvas.emit('pointerdown', { button: 2 }); f.mouseDown(2);
    f.canvas.emit('wheel', { deltaY: 100 });
    f.canvas.emit(type, { button: 2 });
    assert.equal(f.state.equipmentSelection.active, false);
    assert.equal(f.state.equippedItem, 'primary');
    assert.equal(f.state.keys.has('KeyW'), true);
    assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'order'), false);
    assertNoUse(f.frame());
  }
});

test('switching away from a held gun requires release and a fresh use press, and launch never also fires the gun', () => {
  const f = fixture(); f.mouseDown();
  assert.equal(f.frame().fire, true);
  f.choose('launcher');
  assert.equal(f.state.equipmentFireBlocked, true);
  assertNoUse(f.frame(), 'a held trigger cannot activate newly equipped ordnance');
  assertNoUse(f.frame());
  f.mouseUp(); f.mouseDown();
  const launched = f.frame();
  assert.equal(launched.grenade, true); assert.equal(launched.fire, false);
  assert.deepEqual([launched.aimX, launched.aimY], [640, 680], 'use retains the cursor’s world-space aim');
  assertNoUse(f.frame(), 'holding the trigger cannot repeat a launcher shot');
});

test('cleared held fire stays blocked through unrelated releases and repeats until its own physical release', () => {
  const bindings = rebindControl(createDefaultBindings(), 'fire', 0, 'KeyF', { resolveConflict: true }).bindings;
  const f = fixture({ bindings }); f.keydown('KeyF'); assert.equal(f.frame().fire, true);
  f.state.clearInput();
  f.keyup('KeyV'); f.keydown('KeyF', { repeat: true });
  assertNoUse(f.frame(), 'an unrelated keyup cannot re-arm a cleared keyboard trigger');
  f.canvas.emit('lostpointercapture');
  assertNoUse(f.frame(), 'losing mouse capture cannot release a keyboard trigger');
  f.keyup('KeyF', { ctrlKey: true }); f.keydown('KeyF');
  assert.equal(f.frame().fire, true, 'the actual fire release permits a new press');

  const dual = rebindControl(createDefaultBindings(), 'fire', 1, 'KeyF', { resolveConflict: true }).bindings;
  const both = fixture({ bindings: dual }); both.mouseDown(); both.keydown('KeyF'); both.state.clearInput();
  both.mouseUp(); both.keyup('KeyV'); both.keydown('KeyF', { repeat: true });
  assertNoUse(both.frame(), 'releasing one fire binding does not release another still-held trigger');
  both.keyup('KeyF'); both.mouseDown(); assert.equal(both.frame().fire, true);
});

test('each ordnance item uses one fresh remapped press and an empty item never falls back to a gun', () => {
  const bindings = rebindControl(createDefaultBindings(), 'fire', 0, 'KeyL').bindings;
  for (const [id, action, inventory] of [['frag', 'frag', 'frags'], ['flashbang', 'flashbang', 'flashbangs'], ['smoke', 'smoke', 'smokes'], ['launcher', 'grenade', 'grenades']]) {
    const f = fixture({ bindings }); f.choose(id); f.keydown('KeyL');
    const input = f.frame();
    for (const field of useFields) assert.equal(input[field], field === action, `${id}: only its own action is sent`);
    f.keydown('KeyL', { repeat: true }); assertNoUse(f.frame(), `${id}: key repeat is not another use`);
    f.keyup('KeyL', { metaKey: true }); f.keydown('KeyL');
    assert.equal(f.frame()[action], true, `${id}: a fresh physical press can use it again`);
    f.state.player()[inventory] = 0; f.keyup('KeyL'); f.keydown('KeyL');
    assertNoUse(f.frame(), `${id}: empty selection stays inert`);
    assert.equal(f.state.equippedItem, id);
  }
});

test('primary and scope use held fire, medical supplies use held aid, and binoculars toggle only on press', () => {
  for (const [role, item] of [['grenadier', 'primary'], ['sniper', 'scope']]) {
    const f = fixture({ role }); f.choose(item); f.mouseDown();
    for (let frame = 0; frame < 2; frame++) {
      const input = f.frame(); assert.equal(input.fire, true); assert.equal(input.observe, item === 'scope'); assert.equal(input.interact, false);
    }
    f.mouseUp(); assert.equal(f.frame().fire, false);
  }
  const aid = fixture({ role: 'medic' }); aid.choose('medkit'); aid.mouseDown();
  for (let frame = 0; frame < 2; frame++) { const input = aid.frame(); assert.equal(input.interact, true); assert.equal(input.fire, false); }
  aid.state.player().medkits = 0;
  assertNoUse(aid.frame(), 'depleted medical supplies never become gunfire');
  assert.equal(aid.state.equippedItem, 'medkit');
  const optics = fixture(); optics.choose('binoculars');
  const raised = optics.state.observing;
  optics.mouseDown(); const toggled = optics.frame();
  assert.equal(toggled.observe, !raised); assert.equal(toggled.fire, false);
  assert.equal(optics.frame().observe, !raised, 'holding use does not repeatedly toggle binoculars');
  optics.mouseUp(); optics.mouseDown();
  assert.equal(optics.frame().observe, raised);
});

test('Escape cancels the preview, ignores the remaining held gesture, and permits a later new selection', () => {
  const f = fixture(); f.keydown('KeyV'); f.canvas.emit('wheel', { deltaY: 100 }); f.mouseDown();
  f.keydown('Escape');
  assert.equal(f.state.equipmentSelection.active, false);
  assert.equal(f.state.equippedItem, 'primary');
  assert.equal(f.state.paused, false, 'Escape closes the selector before opening the mission menu');
  assertNoUse(f.frame(), 'cancel cannot restore an already held trigger');
  assert.equal(f.canvas.emit('wheel', { deltaY: -100 }).prevented, false);
  assert.equal(f.state.preferences.cameraZoom, 1);
  f.keydown('KeyV', { repeat: true }); assert.equal(f.state.equipmentSelection.active, false);
  f.keyup('KeyV'); f.mouseUp(); f.keydown('KeyV');
  assert.equal(f.state.equipmentSelection.active, true);
  assert.equal(f.state.equipmentSelection.highlightedId, 'primary');
});

test('blocked mission contexts and actor changes cancel a pending preview rather than committing it', () => {
  const cases = [
    ['dialog', f => { f.state.dialogOpen = true; }], ['pause', f => { f.state.paused = true; }],
    ['map', f => { f.state.showMap = true; }], ['order', f => { f.state.placingOrder = true; }],
    ['ping', f => { f.state.placingPing = true; }], ['touch', f => { f.state.touch = true; }],
    ['disconnected', f => { f.state.isOnline = true; f.state.coop.connected = false; }],
    ['downed', f => { f.state.player().downed = true; }], ['dead', f => { f.state.player().alive = false; }],
    ['soldier', f => { f.state.game.playerId = f.state.game.squad[1].id; }],
    ['role', f => { f.state.player().role = 'rifleman'; }], ['mission', f => { f.state.game.seed++; }],
  ];
  for (const [name, change] of cases) {
    const f = fixture(); f.keydown('KeyV'); f.canvas.emit('wheel', { deltaY: 100 }); change(f);
    assertNoUse(f.frame(), `${name}: pending use is canceled`);
    f.keyup('KeyV');
    assert.equal(f.state.equipmentSelection.active, false, name);
    assert.equal(f.state.equippedItem, 'primary', name);
    assert.equal(f.elements.get('equipmentSelector').hidden, true, name);
  }
  const blurred = fixture(); blurred.keydown('KeyW'); blurred.keydown('KeyV'); blurred.canvas.emit('wheel', { deltaY: 100 });
  blurred.window.emit('blur'); blurred.keyup('KeyV');
  assert.equal(blurred.state.equipmentSelection.active, false); assert.equal(blurred.state.equippedItem, 'primary');
  assert.equal(blurred.state.keys.size, 0); assert.equal(blurred.state.paused, true); assertNoUse(blurred.frame());
});

test('selector transitions cancel queued cooperative actions while keeping physical movement held', () => {
  const f = fixture({ online: true });
  f.keydown('KeyW'); f.mouseDown(); f.state.actions.grenade = true; f.state.actions.smoke = true;
  f.keydown('KeyV');
  assert.deepEqual(f.calls, ['cancel-coop-input']);
  assert.equal(f.state.keys.has('KeyW'), true); assert.equal(f.state.keys.has('Mouse0'), true);
  const selecting = f.frame(); assert.equal(selecting.moveY, -1); assertNoUse(selecting);
  f.canvas.emit('wheel', { deltaY: 100 }); f.keyup('KeyV');
  assert.equal(f.calls.filter(call => call === 'cancel-coop-input').length, 2);
  assert.equal(f.state.equippedItem, 'launcher'); assertNoUse(f.frame());
});

test('browser wheel gestures remain untouched during equipment selection and cannot alter zoom', () => {
  const f = fixture(); f.keydown('KeyV');
  for (const options of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { deltaX: 200, deltaY: 50 }, { defaultPrevented: true }]) {
    assert.equal(f.canvas.emit('wheel', { deltaY: 100, ...options }).prevented, false);
    assert.equal(f.state.equipmentSelection.highlightedId, 'primary'); assert.equal(f.state.preferences.cameraZoom, 1);
  }
  assert.equal(f.canvas.emit('wheel', { deltaY: 100, shiftKey: true }).prevented, true, 'sprinting still permits vertical selection');
  assert.equal(f.state.equipmentSelection.highlightedId, 'launcher');
});
