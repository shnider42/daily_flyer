import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createGame, requestVehicleAction, selectSquadMember } from '../public/sim.mjs';
import { getVehicleCrewStatus } from '../public/vehicle-crew.mjs';
import { roleProfile, canObserve, canUseNightVision, observationBlocksFire, isSquadCommander } from '../public/squad-roles.mjs';
import { HAND_GRENADES } from '../public/hand-grenades.mjs';
import { GroundOrderTap, ThrowableDrag, touchGroundAction, touchIntent, touchFireThresholds } from '../public/touch-input.mjs';
import { createDefaultBindings, rebindControl, eventToken, bindingLabel, actionsForToken, actionHeld } from '../public/control-bindings.mjs';
import { normalizeScopeZoom } from '../public/specialist-optics.mjs';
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
  block('async function selectCoopSoldier(', 'function toggleObservation('),
  block('function toggleObservation()', 'function assistAction('),
  block("$('switchRole').addEventListener(", "$('restart').addEventListener("),
  block('function updateTouchIntent()', 'function bindStick('),
  block("canvas.addEventListener('wheel'", 'function pingLocation('),
  block('function dispatchControl(', 'function updateHUD()'),
  block('function updatePauseUI()', 'function coopMessage('),
  block('function updateCoopStatus(', 'function openCoop('),
  block('function renderCoopRoom(', 'function receiveCoopState('),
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
  setAttribute(name, value) { this.attributes[name] = String(value); }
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

function fixture({ role = 'grenadier', bindings = createDefaultBindings(), online = false, mission = 0 } = {}) {
  const canvas = new Surface(), window = new Surface(), document = new Surface(), elements = new Map(), calls = [];
  const element = id => { if (!elements.has(id)) elements.set(id, new Surface()); return elements.get(id); };
  for (const id of ['coopOverlay', 'pauseOverlay', 'resultOverlay', 'equipmentSelector']) element(id).hidden = true;
  const game = createGame({ seed: 41, mission, squadRoles: [role, 'rifleman', 'medic', 'support'] });
  const state = {
    canvas, window, document, game, keys: new Set(),
    preferences: { keyBindings: bindings, cameraZoom: 1, mobileCameraZoom: .75, guidance: 'expert', autoReload: false },
    mode: 'playing', paused: false, showMap: false, placingOrder: false, placingPing: false, gearOpen: false,
    touch: false, soldierSelectionPending: false, soldierSelectionCheck: null, vehicleActionPending: false, vehicleTransition: null, vehicleTransitionCheck: null, storyCardOpen: false, dialogOpen: false, isOnline: online,
    requestVehicleAction, getVehicleCrewStatus, selectSquadMember, isSquadCommander, setTimeout, clearTimeout,
    coopCommandEpoch: null, onlineConnection: 'connected', lastRoomRoster: '', coopBusy: false,
    pointer: { x: 240, y: 180, valid: true, fire: false }, desktopPointerId: null,
    desktopWheelZoom: new DesktopWheelZoom(), equipmentWheelSteps: new EquipmentWheelSteps(), scopeWheelSteps: new EquipmentWheelSteps(), equipmentSelection: new EquipmentSelection(),
    equippedItem: 'primary', equipmentOwnerKey: '', equipmentFireBlocked: false, equipmentBlockedFireTokens: new Set(), equipmentWasObserving: false,
    equipmentUiKey: '', equipmentPanelSize: { width: 432, height: 244 }, observing: false, scopeZoom: 2, scopeInputEpoch: 0, nightVision: false, touchRocketLatched: false,
    selectedThrowable: 'frag', throwableTypes: ['frag', 'flashbang', 'smoke'], throwAim: null, touchAim: null,
    actions: { reload: false, smoke: false, grenade: false, rocket: false, frag: false, flashbang: false },
    touchInput: { moveX: 0, moveY: 0, aimX: 0, aimY: 0, aimStrength: 0, wasFiring: false, interact: false },
    activeSticks: new Map(), interactionPointer: null, groundOrderTap: new GroundOrderTap(), throwableDrag: new ThrowableDrag(),
    equipmentFor, normalizeEquipment, roleProfile, canObserve, canUseNightVision, observationBlocksFire, normalizeScopeZoom, HAND_GRENADES,
    eventToken, actionsForToken, touchGroundAction, touchIntent, touchFireThresholds,
    renderer: { width: 1280, height: 720, screenToWorld: (x, y) => ({ x: x + 400, y: y + 500 }), worldToScreen: (x, y) => ({ x: x - 400, y: y - 500 }) },
    screenPoint: event => ({ x: event.clientX, y: event.clientY, inside: true }),
    $: element, text: (id, value) => { element(id).textContent = String(value); },
    attr: (target, name, value) => { target.attributes[name] = String(value); },
    style: (target, name, value) => { target.style[name] = value; },
    flag: (target, name, value) => target.classList.toggle(name, value),
    escape: value => String(value ?? ''), clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    audio: { click: () => calls.push('click') }, coop: { connected: true, clearInput: () => calls.push('cancel-coop-input') },
    updateHUD() {}, updateGuidance() {}, updateStoryUI() {}, measureSafeInsets() {}, recordGuidance() {}, syncMapUI() {},
    updateOrders() {}, renderLoadouts() {}, coopMessage() {}, chooseRole() {},
    runCoopAction: action => action(),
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

const useFields = ['fire', 'interact', 'reload', 'smoke', 'grenade', 'rocket', 'frag', 'flashbang', 'observe'];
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


test('scoped wheel changes only magnification and the held equipment selector retains priority', () => {
  const f = fixture({ role: 'sniper' });
  f.keydown('KeyB'); f.keyup('KeyB');
  assert.equal(f.frame().observe, true);
  assert.equal(f.state.scopeZoom, 2);
  assert.equal(f.canvas.emit('wheel', { deltaY: -100 }).prevented, true);
  assert.equal(f.state.scopeZoom, 4);
  f.canvas.emit('wheel', { deltaY: -100 });
  assert.equal(f.state.scopeZoom, 6);
  f.canvas.emit('wheel', { deltaY: -100 });
  assert.equal(f.state.scopeZoom, 6, 'top magnification is bounded');
  assert.equal(f.state.preferences.cameraZoom, 1, 'normal camera preference is untouched');
  assert.equal(f.frame().fire, false, 'zoom does not fire');
  assert.equal(f.canvas.emit('wheel', { deltaY: 100, ctrlKey: true }).prevented, false);
  assert.equal(f.state.scopeZoom, 6, 'browser pinch gesture remains a browser gesture');
  f.keydown('KeyV'); f.canvas.emit('wheel', { deltaY: 100 });
  assert.notEqual(f.state.equipmentSelection.highlightedId, 'scope');
  assert.equal(f.state.scopeZoom, 6, 'equipment selection takes precedence');
  f.keydown('Escape'); f.keyup('KeyV'); f.keyup('Escape');
  assert.equal(f.state.observing, true, 'cancel restores the scope');
  f.keydown('KeyB'); f.keyup('KeyB');
  f.canvas.emit('wheel', { deltaY: -100 });
  assert.equal(f.state.preferences.cameraZoom, 1.05, 'ordinary wheel zoom returns after lowering the scope');
});

test('mobile scope cycling changes magnification without introducing a use action', () => {
  const f = fixture({ role: 'sniper' }); f.state.touch = true; f.state.ensureEquipmentActor();
  f.state.toggleObservation();
  for (const expected of [4, 6, 2]) {
    f.state.changeScopeZoom(1, true);
    const input = f.frame();
    assert.equal(input.scopeZoom, expected); assert.equal(input.observe, true);
    assert.equal(input.fire, false); assert.equal(input.rocket, false);
  }
  f.state.clearInput(); f.state.changeScopeZoom(1, true);
  assert.equal(f.state.scopeZoom, 2, 'a hidden/lowered scope cannot change magnification');
});

test('desktop rocket selection requires a fresh trigger and empty rockets never become carbine fire', () => {
  const f = fixture({ role: 'anti_tank' });
  f.choose('rocket'); assertNoUse(f.frame());
  f.mouseDown(); let input = f.frame();
  assert.equal(input.rocket, true); assert.equal(input.fire, false);
  assert.equal(f.frame().rocket, false, 'holding the trigger does not spend another rocket');
  f.mouseUp(); f.state.player().rockets = 0; f.mouseDown();
  input = f.frame(); assert.equal(input.rocket, false); assert.equal(input.fire, false);
  assert.equal(f.state.equippedItem, 'rocket');
});

test('mobile rockets launch once per outer-ring crossing and do not resume after a menu', () => {
  const f = fixture({ role: 'anti_tank' }); f.state.touch = true; f.state.ensureEquipmentActor();
  f.state.selectTouchRocket(); assert.equal(f.state.equippedItem, 'rocket');
  assertNoUse(f.frame(), 'equipping the rocket does not use it');
  f.state.touchInput.aimX = 1; f.state.touchInput.aimY = 0; f.state.touchInput.aimStrength = 1;
  let input = f.frame(); assert.equal(input.rocket, true); assert.equal(input.fire, false);
  assert.equal(f.frame().rocket, false, 'one rocket per held gesture');
  f.state.touchInput.aimStrength = .5; f.frame(); f.state.touchInput.aimStrength = 1;
  assert.equal(f.frame().rocket, true, 'a deliberate inward-and-outward gesture rearms');
  f.state.touchInput.aimStrength = .5; f.frame(); f.state.player().rockets = 0; f.state.touchInput.aimStrength = 1;
  input = f.frame(); assert.equal(input.rocket, false); assert.equal(input.fire, false);
  f.state.clearInput();
  assertNoUse(f.frame(), 'menu cancellation is neutral');
});

test('night vision is separately toggled, remains on with the primary, and cannot activate by selection', () => {
  const f = fixture({ role: 'night', mission: 13 });
  f.choose('nightvision'); assert.equal(f.frame().nightVision, false);
  f.mouseDown(); f.mouseUp();
  assert.equal(f.frame().nightVision, true); assert.equal(f.frame().observe, false);
  f.choose('primary'); assert.equal(f.frame().nightVision, true, 'goggles remain on when returning to the carbine');
  f.mouseDown(); assert.equal(f.frame().fire, true, 'night vision does not disarm the soldier');
  f.mouseUp(); f.keydown('KeyB'); f.keyup('KeyB');
  assert.equal(f.frame().nightVision, false);
  const day = fixture({ role: 'night' }); day.keydown('KeyB'); day.keyup('KeyB');
  assert.equal(day.frame().nightVision, false, 'goggles provide no daytime mode');
});


test('ending Aid or a throw cannot rearm a rocket while the right thumb remains outside', () => {
  for (const blockedBy of ['aid', 'key', 'throw']) {
    const f = fixture({ role: 'anti_tank' }); f.state.touch = true; f.state.ensureEquipmentActor(); f.state.selectTouchRocket();
    f.state.touchInput.aimX = 1; f.state.touchInput.aimStrength = 1;
    assert.equal(f.frame().rocket, true);
    if (blockedBy === 'aid') f.state.touchInput.interact = true;
    if (blockedBy === 'key') f.keydown('KeyE');
    if (blockedBy === 'throw') f.state.actions.frag = true;
    assert.equal(f.frame().rocket, false);
    assert.equal(f.state.touchRocketLatched, true, 'suppressed firing is not a physical inward gesture');
    f.state.touchInput.interact = false; f.keyup('KeyE'); f.state.player().rocketCooldown = 0;
    assert.equal(f.frame().rocket, false, 'ending the interruption never launches');
    f.state.touchInput.aimStrength = .82; f.frame(); f.state.touchInput.aimStrength = 1;
    assert.equal(f.frame().rocket, false, 'thumb jitter above the release threshold does not rearm');
    f.state.touchInput.aimStrength = .5; f.frame(); f.state.touchInput.aimStrength = 1;
    assert.equal(f.frame().rocket, true, 'deliberate inward then outward movement does rearm');
  }
  const f = fixture({ role: 'anti_tank' }); f.state.touch = true; f.state.ensureEquipmentActor(); f.state.selectTouchRocket();
  f.state.touchInput.interact = true; f.state.touchInput.aimX = 1; f.state.touchInput.aimStrength = 1;
  assert.equal(f.frame().rocket, false, 'starting an outward gesture while aiding consumes it safely');
  f.state.touchInput.interact = false;
  assert.equal(f.frame().rocket, false);
});


test('scoped shots and pings follow the displayed eased aim on desktop and touch', () => {
  for (const touch of [false,true]) {
    const f=fixture({role:'sniper'}); f.state.touch=touch; f.state.ensureEquipmentActor(); f.state.toggleObservation();
    const p=f.state.player(), target={x:p.x+1600,y:p.y-300};
    f.state.renderer.scopeFrame={actorId:p.id,...target};
    if(touch) Object.assign(f.state.touchInput,{aimX:1,aimY:0,aimStrength:.5});
    let input=f.frame();
    assert.equal(input.aimX,target.x); assert.equal(input.aimY,target.y); assert.equal(input.fire,false);
    f.state.dispatchControl('ping');
    assert.deepEqual(JSON.parse(JSON.stringify(f.calls.find(call=>call[0]==='ping')[1])),target);
    if(touch) f.state.touchInput.aimStrength=.95; else f.mouseDown();
    input=f.frame();assert.equal(input.fire,true);
    assert.equal(input.aimX,target.x);assert.equal(input.aimY,target.y,'physical firing uses the actual reticle, not raw stick/cursor');
    f.state.clearInput(); input=f.frame();assert.equal(input.observe,false);assert.equal(input.fire,false);
    assert.ok(f.state.scopeInputEpoch>0,'clearing held input invalidates old scope context');
  }
});

test('a scope frame from another soldier never redirects aim', () => {
  const f=fixture({role:'sniper'}); f.state.toggleObservation();
  f.state.renderer.scopeFrame={actorId:-1,x:2000,y:1700};
  const input=f.frame(); assert.equal(input.aimX,640);assert.equal(input.aimY,680);
});

test('the shipped boarding action clears held controls and preserves the soldier while driver input excludes every weapon', async () => {
  const f = fixture({ mission: 14 }), p = f.state.player(), status = getVehicleCrewStatus(f.state.game, p.id);
  assert.ok(status.canBoard);
  const supplies = [p.ammo,p.reserve,p.frags,p.smokes,p.grenades,p.medkits];
  f.keydown('KeyW'); f.mouseDown(); assert.equal(f.frame().fire, true);
  await f.state.operateVehicle({ action: 'board', vehicleId: status.vehicle.id, seat: 'driver', withCompanion: true });
  assert.equal(p.vehicleSeat, 'driver'); assert.equal(f.state.vehicleActionPending, false);
  assert.equal(f.frame().moveY, 0, 'boarding discards the old held movement');
  assertNoUse(f.frame(), 'boarding discards carried equipment triggers');
  f.mouseUp(); f.keyup('KeyW'); f.keydown('KeyW'); f.mouseDown();
  for (const key of ['KeyR','KeyG','KeyN','KeyE','KeyB']) f.keydown(key);
  const driving = f.frame();
  assert.equal(driving.moveY, -1); assertNoUse(driving, 'driver has no weapon or infantry assist');
  assert.equal(driving.nightVision, false); assert.equal(driving.sprint, false);
  assert.deepEqual([p.ammo,p.reserve,p.frags,p.smokes,p.grenades,p.medkits], supplies);
});

test('the actual gunner controls require a fresh trigger, cannot steer, and dismount restores the unchanged infantry kit', async () => {
  const f = fixture({ mission: 14 }), p = f.state.player(), status = getVehicleCrewStatus(f.state.game, p.id);
  const kit = equipmentFor(p), supplies = [p.ammo,p.reserve,p.frags,p.smokes,p.grenades,p.medkits];
  f.mouseDown(); await f.state.operateVehicle({ action: 'board', vehicleId: status.vehicle.id, seat: 'gunner', withCompanion: true });
  assert.equal(p.vehicleSeat, 'gunner'); assert.equal(f.frame().fire, false);
  f.keydown('KeyV'); assert.equal(f.state.equipmentSelection.active, false, 'a station cannot open carried explosives');
  f.keyup('KeyV'); f.mouseUp(); f.mouseDown(); f.keydown('KeyW');
  const gunning = f.frame(); assert.equal(gunning.fire, true); assert.equal(gunning.moveX, 0); assert.equal(gunning.moveY, 0);
  assert.equal(gunning.interact, false); assert.equal(gunning.reload, false);
  await f.state.operateVehicle({ action: 'exit', vehicleId: status.vehicle.id });
  assert.equal(p.vehicleId, null); assertNoUse(f.frame(), 'dismount never turns the held mounted trigger into rifle fire');
  assert.deepEqual(equipmentFor(p), kit); assert.deepEqual([p.ammo,p.reserve,p.frags,p.smokes,p.grenades,p.medkits], supplies);
  f.mouseUp(); f.mouseDown(); assert.equal(f.frame().fire, true, 'a new deliberate infantry trigger works');
});

function cooperativeFixture(options = {}) {
  const f=fixture({mission:14,online:true,...options}),game=f.state.game;
  game.coop=true;game.humanIds=game.squad.slice(0,2).map(actor=>actor.id);
  const session={code:'ABCDEF',playerId:'test-host'},players=[
    {id:'test-host',actorId:game.squad[0].id,name:'Host',connected:true,role:'leader'},
    {id:'test-partner',actorId:game.squad[1].id,name:'Partner',connected:true,role:'member'}];
  const room={...session,hostId:session.playerId,epoch:1,mission:14,difficulty:'story',status:'playing',players,squadRoles:game.squadRoles,
    soldiers:game.squad.map((actor,index)=>({...actor,claimedBy:players[index]?.id||null}))};
  f.state.coop={connected:true,isHost:true,game,room,session,localPlayer:players[0],clearInput:()=>f.calls.push('cancel-coop-input'),
    vehicleAction:async payload=>{f.calls.push(['vehicle-action',payload]);return{ok:true};},
    selectSoldier:async id=>{f.calls.push(['select-soldier',id]);return{ok:true};},
    swapRoles:async()=>{f.calls.push('swap-soldiers');return{ok:true};}};
  return f;
}
function confirmStation(f,payload) {
  const state=structuredClone(f.state.game),actor=state.squad.find(actor=>actor.id===state.playerId);
  actor.vehicleId=payload.vehicleId;actor.vehicleSeat=payload.seat;
  const vehicle=state.vehicles.find(vehicle=>vehicle.id===payload.vehicleId);vehicle.crew[payload.seat]=actor.id;
  actor.x=vehicle.x;actor.y=vehicle.y;
  f.state.coop.game=state;
  f.state.vehicleTransitionCheck?.(state);
  // Match receiveCoopState ordering: confirmation first, UI state assignment
  // second, then the promise continuation runs in the microtask queue.
  f.state.game=state;
}

test('the production co-op boarding handler waits for both its receipt and matching new-epoch station before enabling input', async t=>{
  for(const receiptFirst of [true,false]){
    const bindings=rebindControl(createDefaultBindings(),'fire',0,'KeyF',{resolveConflict:true}).bindings;
    const f=cooperativeFixture({bindings});t.after(()=>f.state.cancelVehicleTransition());
    const payload={action:'board',vehicleId:getVehicleCrewStatus(f.state.game).vehicle.id,seat:'gunner'};
    let acknowledge;f.state.coop.vehicleAction=()=>new Promise(resolve=>{acknowledge=resolve;});
    f.keydown('KeyW');f.keydown('KeyF');assert.equal(f.frame().fire,true);
    const pending=f.state.operateVehicle(payload);
    assert.equal(f.state.vehicleActionPending,true);assertNoUse(f.frame());assert.equal(f.frame().moveY,0);
    if(receiptFirst){acknowledge({ok:true});await Promise.resolve();await Promise.resolve();}
    // A matching actor with the old ownership epoch cannot confirm the action.
    confirmStation(f,payload);await Promise.resolve();assert.equal(f.state.vehicleActionPending,true);
    f.state.coop.room.epoch++;
    confirmStation(f,{...payload,seat:'driver'});await Promise.resolve();assert.equal(f.state.vehicleActionPending,true,'a different station cannot satisfy the confirmation');
    confirmStation(f,payload);await Promise.resolve();
    if(!receiptFirst){assert.equal(f.state.vehicleActionPending,true,'a snapshot cannot substitute for the command receipt');acknowledge({ok:true});}
    await pending;
    assert.equal(f.state.vehicleActionPending,false);assert.equal(f.state.vehicleTransition,null);assert.equal(f.state.vehicleTransitionCheck,null);
    assert.equal(f.state.player().vehicleSeat,'gunner');
    f.keydown('KeyF',{repeat:true});assertNoUse(f.frame(),'held keyboard fire remains blocked after the confirmed station change');
    f.keyup('KeyF');f.keydown('KeyF');assert.equal(f.frame().fire,true,'a deliberate fresh trigger can fire');
  }
});

test('disconnect cancels an acknowledged crew wait immediately and its old cleanup cannot cancel a newer transaction', async t=>{
  const f=cooperativeFixture();t.after(()=>f.state.cancelVehicleTransition());
  const payload={action:'board',vehicleId:getVehicleCrewStatus(f.state.game).vehicle.id,seat:'driver'};
  const previous=f.state.operateVehicle(payload),previousCheck=f.state.vehicleTransitionCheck;
  await Promise.resolve();assert.equal(f.state.vehicleActionPending,true,'the receipt arrived without a station snapshot');
  f.state.coop.connected=false;
  f.state.updateCoopStatus({state:'reconnecting'});
  assert.equal(f.state.vehicleActionPending,false,'disconnect releases the UI synchronously, without a six-second timer');
  assert.equal(f.state.vehicleTransitionCheck,null);
  // Start a new session before the cancelled promise reaches its finally.
  f.state.coop={...f.state.coop,connected:true,session:{code:'ABCDFG',playerId:'new-host'},
    room:{...f.state.coop.room,code:'ABCDFG',epoch:10},vehicleAction:async()=>({ok:true})};
  const current=f.state.operateVehicle(payload),currentCheck=f.state.vehicleTransitionCheck,currentTransition=f.state.vehicleTransition;
  assert.equal(f.state.vehicleActionPending,true);assert.notEqual(currentCheck,previousCheck);
  await previous;
  previousCheck(f.state.game);
  assert.equal(f.state.vehicleActionPending,true);assert.equal(f.state.vehicleTransitionCheck,currentCheck);assert.equal(f.state.vehicleTransition,currentTransition);
  f.state.coop.room.epoch++;confirmStation(f,payload);await current;
  assert.equal(f.state.vehicleActionPending,false);
  assert.equal(f.calls.filter(call=>Array.isArray(call)&&call[0]==='toast'&&/Driver/.test(call[1])).length,1,'only the current transaction announces success');
});

test('leaving or replacing a session cancels the actual crew confirmation through the room callback',async t=>{
  for(const replace of [false,true]){
    const f=cooperativeFixture();t.after(()=>f.state.cancelVehicleTransition());
    const payload={action:'board',vehicleId:getVehicleCrewStatus(f.state.game).vehicle.id,seat:'gunner'};
    const pending=f.state.operateVehicle(payload);await Promise.resolve();assert.equal(f.state.vehicleActionPending,true);
    if(replace){f.state.coop.session={code:'ABCDFG',playerId:'replacement'};f.state.coop.room={...f.state.coop.room,code:'ABCDFG'};}
    else {f.state.coop.session=null;f.state.coop.room=null;}
    f.state.renderCoopRoom(f.state.coop.room);
    assert.equal(f.state.vehicleActionPending,false);assert.equal(f.state.vehicleTransitionCheck,null);
    await pending;
    assert.equal(f.calls.some(call=>Array.isArray(call)&&call[0]==='toast'&&/Gunner/.test(call[1])),false,'an abandoned session cannot show boarding success');
  }
});

test('every shipped soldier selection route and both rosters stay locked during a crew transition',async()=>{
  const f=cooperativeFixture(),other=f.state.game.squad[2];
  f.state.vehicleActionPending=true;
  await f.state.selectCoopSoldier(other.id);f.state.switchSoldier(other.id);f.state.dispatchControl('soldier3');
  f.state.chooseVehicleStation('driver');f.state.$('switchRole').emit('click');
  assert.equal(f.calls.some(call=>call==='swap-soldiers'||Array.isArray(call)&&['select-soldier','vehicle-action'].includes(call[0])),false);
  f.state.updatePauseUI();f.state.renderCoopRoom(f.state.coop.room);
  const buttonFor=(element,id)=>[...element.innerHTML.matchAll(/<button\b[^>]*>/g)].map(match=>match[0]).find(tag=>tag.includes(`="${id}"`));
  assert.match(buttonFor(f.state.$('soloSquadPicker'),other.id),/\bdisabled\b/);
  assert.match(buttonFor(f.state.$('coopRoster'),other.id),/\bdisabled\b/);
  assert.equal(f.state.$('switchRole').disabled,true);
  f.state.vehicleActionPending=false;f.state.updatePauseUI();f.state.renderCoopRoom(f.state.coop.room);
  assert.doesNotMatch(buttonFor(f.state.$('soloSquadPicker'),other.id),/\bdisabled\b/);
  assert.doesNotMatch(buttonFor(f.state.$('coopRoster'),other.id),/\bdisabled\b/,'the roster cache must notice that the transition ended');
  assert.equal(f.state.$('switchRole').disabled,false);
});
