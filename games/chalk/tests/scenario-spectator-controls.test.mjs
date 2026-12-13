import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createScenarioGame, scenarioCommand, scenarioView, stepScenario } from '../public/scenario-combat.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { createScenarioSpectator, scenarioSpectatorView } from '../public/scenario-spectator.mjs';

// Execute the app's real authority boundary. The world on the other side is the
// actual deterministic scenario engine, so observing must leave the battle as
// it would have evolved without a user's attempted combat input.
const app = readFileSync(new URL('../public/app.mjs', import.meta.url), 'utf8');
function section(first, after) {
  const start = app.indexOf(first), end = app.indexOf(after, start);
  assert.ok(start >= 0 && end > start, `production section ${first} is present`);
  return app.slice(start, end);
}
function declaration(name) {
  const found = app.match(new RegExp(`^const ${name} = .*;$`, 'm'))?.[0];
  assert.ok(found, `production declaration ${name} is present`);
  return found;
}
const authority = [declaration('scenarioSettings'), declaration('isSpectating'),
  section('function dispatchScenarioAction(', 'function issueOrder(')].join('\n');
const input = [declaration('scenarioSettings'), declaration('isSpectating'), declaration('neutralInput'),
  section('function canAct()', '\nfunction '), section('function controls()', 'function updateHUD()')].join('\n');
const base = { seed: 1791, mapSeed: 1791, mapSize: 1800, mapType: 'rural',
  playMode: 'spectate', team: 'blue', alliedSquads: 0, enemySquads: 0,
  civilians: false, vehicles: false, dynamicEvents: false, reinforcements: false,
  artillery: false, airSupport: false, gameType: 'sectors', timeLimit: 600,
  scoreLimit: 300, fogOfWar: true, revives: false, tickets: 0 };
const snapshot = value => JSON.stringify(value);
const attemptedInput = { moveX: 1, moveY: -1, aimX: 900, aimY: 900, fire: true,
  interact: true, reload: true, smoke: true, grenade: true, rocket: true,
  frag: true, flashbang: true, observe: true, nightVision: true, sprint: true };

function authorityFixture(config = {}) {
  const soloScenario = createScenarioGame({ config: { ...base, ...config } }), calls = [], inputs = [], refreshes = [], campaign = [];
  const spectatorWatch = soloScenario.scenarioConfig.playMode === 'spectate' ? createScenarioSpectator() : null;
  const game = spectatorWatch ? scenarioSpectatorView(soloScenario, spectatorWatch) : scenarioView(soloScenario, 'blue');
  game.coop = false;
  const context = { soloScenario, game, spectatorWatch, spectatorUI: null, online: () => false,
    refreshScenarioView: id => refreshes.push(id),
    scenarioCommand: (world, id, command) => { calls.push({ id, command }); return scenarioCommand(world, id, command); },
    stepScenario: (world, value, dt) => { inputs.push(value); return stepScenario(world, value, dt); },
    campaignStep: (...args) => { campaign.push(args); return 'campaign step'; } };
  vm.createContext(context); vm.runInContext(authority, context);
  return { context, world: soloScenario, calls, inputs, refreshes, campaign };
}

test('spectator authority rejects orders, pings, support and vehicle commands without mutating the battle', () => {
  const f = authorityFixture({ vehicles: true, vehicleCount: 1, artillery: true }), before = snapshot(f.world);
  const point = { x: f.world.squad[0].x, y: f.world.squad[0].y };
  const commands = [{ type: 'order', order: 'hold' }, { type: 'order', order: 'move', point },
    { type: 'tactical_ping', point }, { type: 'callin', kind: 'smoke', point },
    { type: 'callin', kind: 'artillery', point }, { type: 'armor_order', order: 'hold' },
    { type: 'vehicle_action', action: 'board', vehicleId: f.world.vehicles[0].id, seat: 'driver' },
    { type: 'vehicle_action', action: 'switch', seat: 'gunner' }, { type: 'vehicle_action', action: 'exit' }];
  for (const command of commands) assert.equal(f.context.dispatchScenarioAction(command).ok, false, command.type);
  assert.equal(f.calls.length, 0, 'viewer input never reaches the command authority');
  assert.equal(f.refreshes.length, 0);
  assert.equal(snapshot(f.world), before, 'including orders, stock, ownership, ammunition and all actor state');
  assert.deepEqual(f.world.humanIds, []);
});

test('spectator app steps discard attempted combat input and preserve the exact AI simulation', () => {
  const f = authorityFixture(), expected = createScenarioGame({ config: base });
  const positions = f.world.squad.map(a => ({ id: a.id, x: a.x, y: a.y }));
  for (let frame = 0; frame < 90; frame++) {
    f.context.step(f.context.game, attemptedInput, 1 / 30);
    stepScenario(expected, {}, 1 / 30);
  }
  assert.equal(f.inputs.length, 90);
  assert.ok(f.inputs.every(value => Object.keys(value).length === 0));
  assert.equal(snapshot(f.world), snapshot(expected), 'camera-side attempted inputs cannot change any world state');
  assert.deepEqual(f.world.humanIds, []);
  assert.ok(f.world.squad.some(a => {
    const before = positions.find(p => p.id === a.id);
    return Math.hypot(a.x - before.x, a.y - before.y) > 5;
  }), 'the comparison advances a moving battle, not an inert fixture');
});

test('solo scenario controls still forward input and commands to the selected human', () => {
  const f = authorityFixture({ playMode: 'solo' }), actor = f.world.squad.find(a => a.id === f.context.game.playerId);
  assert.equal(f.context.dispatchScenarioAction({ type: 'order', order: 'hold' }).ok, true);
  assert.equal(f.calls.length, 1); assert.equal(f.world.teams.blue.order.type, 'hold');
  f.context.step(f.context.game, { fire: true, aimX: actor.x + 500, aimY: actor.y }, 1 / 30);
  assert.equal(f.inputs[0][actor.id].fire, true);
  assert.deepEqual(f.world.humanIds, [actor.id]);
  assert.ok(actor.ammo < actor.magSize, 'ordinary player fire remains active');
  assert.equal(f.refreshes.length, 2);
});

test('campaign stepping retains the ordinary simulation path', () => {
  const f = authorityFixture(), campaign = { scenario: false, playerId: 71 }, value = { moveX: 1 };
  assert.equal(f.context.step(campaign, value, 1 / 60), 'campaign step');
  assert.equal(f.campaign.length, 1);
  assert.equal(f.campaign[0][0], campaign); assert.equal(f.campaign[0][1], value);
  assert.equal(f.inputs.length, 0);
});

function inputFixture({ spectate = true, touch = false } = {}) {
  const actor = { id: 1, alive: true, downed: false }, calls = [];
  const context = { game: { scenario: true, scenarioConfig: { playMode: spectate ? 'spectate' : 'solo' }, squad: [actor], playerId: 1 },
    soloScenario: null, mode: 'playing', paused: false, touch,
    soldierSelectionPending: false, vehicleActionPending: false, showMap: false,
    placingOrder: false, placingPing: false, coop: { connected: true },
    document: { querySelector: () => null, body: { classList: { contains: () => false } } },
    player: () => actor, online: () => false, ensureEquipmentActor() {}, syncTankWeaponInput: () => null,
    activeSticks: new Map(touch ? [['move', {}], ['aim', {}]] : []),
    touchInput: { moveX: 1, moveY: -1, aimX: 1, aimY: 0, aimStrength: 1, wasFiring: touch, interact: touch },
    touchAim: { x: 800, y: 800 },
    clearInput: () => calls.push('clear'),
    updateTouchIntent: () => ({ moveX: 1, moveY: -1, aiming: true, firing: true, sprint: true }) };
  vm.createContext(context); vm.runInContext(input, context);
  return { context, calls };
}

test('held keyboard, mouse and touchscreen input produce only neutral spectator controls', () => {
  for (const touch of [false, true]) {
    const f = inputFixture({ touch });
    assert.equal(f.context.canAct(), false);
    const actual = f.context.controls();
    const expected = vm.runInContext('neutralInput()', f.context);
    assert.equal(snapshot(actual), snapshot(expected));
    assert.equal(f.context.touchAim, null);
    assert.equal(f.calls.length, touch ? 1 : 0, 'an active touch gesture is discarded before it can fire');
  }
});

test('normal control eligibility still respects pause, map and disconnection', () => {
  const f = inputFixture({ spectate: false });
  assert.equal(f.context.canAct(), true);
  for (const key of ['paused', 'showMap', 'placingOrder', 'placingPing', 'soldierSelectionPending', 'vehicleActionPending']) {
    f.context[key] = true; assert.equal(f.context.canAct(), false, key); f.context[key] = false;
  }
  f.context.online = () => true; f.context.coop.connected = false;
  assert.equal(f.context.canAct(), false);
  f.context.coop.connected = true; assert.equal(f.context.canAct(), true);
});

test('spectator keyboard dispatch permits map and view selection while blocking every combat and crew action', () => {
  const f = authorityFixture(), calls = [], before = snapshot(f.world);
  Object.assign(f.context, { mode: 'playing', paused: false,
    spectatorUI: { followSlot: index => calls.push(['follow', index]) },
    toggleMap: () => calls.push(['map']) });
  for (const name of ['pingLocation', 'doOrder', 'switchSoldier', 'toggleCrewPanel',
    'interactWithVehicle', 'chooseVehicleStation', 'orderVehicleDriver', 'beginEquipmentSelection',
    'useEquippedItem', 'selectThrowable', 'throwSelected', 'toggleObservation', 'selectStoryOption']) {
    f.context[name] = () => { throw new Error(`${name} must not run for an observer`); };
  }
  vm.runInContext(section('function dispatchControl(', "canvas.addEventListener('pointerdown'"), f.context);
  for (const action of ['fire', 'interact', 'reload', 'smoke', 'cycleThrowable', 'throwThrowable', 'observe',
    'equipmentSelect', 'ping', 'moveOrder', 'regroup', 'hold', 'assist', 'crewPanel', 'crewInteract',
    'crewDriver', 'crewGunner', 'crewHold', 'radio', 'reply1', 'reply2']) f.context.dispatchControl(action);
  assert.deepEqual(calls, []);
  f.context.dispatchControl('map');
  for (let slot = 1; slot <= 4; slot++) f.context.dispatchControl(`soldier${slot}`);
  assert.deepEqual(calls, [['map'], ['follow', 0], ['follow', 1], ['follow', 2], ['follow', 3]]);
  assert.equal(snapshot(f.world), before);
  assert.deepEqual(f.world.humanIds, []);
});

function frameFixture({ speed = 1, battlePaused = false, menuPaused = false, delta = 1 / 60 } = {}) {
  const steps = [], pans = [], listeners = [], listener = { x: 900, y: 700, id: 'follow:12' }, context = { mode: 'playing', paused: menuPaused,
    game: { scenario: true, coop: false, time: 0, playerId: 1, status: 'playing' },
    spectatorWatch: { speed, battlePaused }, spectatorUI: { tick: (...args) => pans.push(args), audioListener: () => listener },
    isSpectating: () => true, requestAnimationFrame() {}, ensureEquipmentActor() {},
    document: { hidden: false, querySelector: () => null }, online: () => false,
    audio: { scene: 'mission', setScene(value) { this.scene = value; }, tick(_state, _dt, timing) { listeners.push(timing?.observerListener); } },
    preferences: { frameLimit: 60, graphicsQuality: 'standard' }, framePacer: { next: () => delta },
    performance: { now: () => 0 }, statsMode: '', statsAt: 0, frameMeter: { reset() {}, record() {} },
    canvas: { width: 430, height: 932 }, held: action => action === 'moveRight',
    renderView: () => ({}), renderer: { updateCamera() {}, render() {} }, positionEquipmentSelector() {},
    menuScene: {}, accumulator: 0, hudTimer: 0, actions: {}, throwAim: null, touchAim: null,
    updateHUD() {}, updatePerformance() {}, controls: () => { throw new Error('spectator frames must not read combat controls'); },
    step: (_state, _input, dt) => { steps.push(dt); context.game.time += dt; },
    finishMission: () => { throw new Error('the fixture must remain in play'); } };
  vm.createContext(context);
  vm.runInContext(declaration('neutralInput') + '\n' + section('function frame(now)', '\ncontrolsEditor = '), context);
  return { context, steps, pans, listeners, listener };
}

test('frame audio follows the observer camera only in spectator play and stops on battle pause', () => {
  const observer = frameFixture(); observer.context.frame(0);
  assert.deepEqual(observer.listeners, [observer.listener]);
  assert.equal(observer.context.game.playerId, 1, 'listening does not change actor ownership');
  const paused = frameFixture({ battlePaused: true }); paused.context.frame(0);
  assert.equal(paused.listeners.length, 0);
  const ordinary = frameFixture(); ordinary.context.isSpectating = () => false; ordinary.context.controls = () => ({});
  ordinary.context.frame(0); assert.deepEqual(ordinary.listeners, [undefined]);
});

test('spectator playback speed changes fixed-step count without stretching the simulation timestep', () => {
  for (const [speed, count] of [[.5, 6], [1, 12], [2, 24]]) {
    const f = frameFixture({ speed });
    for (let frame = 0; frame < 12; frame++) f.context.frame(frame * 1000 / 60);
    assert.equal(f.steps.length, count, `${speed}× playback`);
    assert.ok(f.steps.every(dt => dt === 1 / 60));
    assert.equal(f.pans.length, 12, 'camera remains tied to display cadence');
  }
  const stalled = frameFixture({ speed: 2, delta: 10 }); stalled.context.frame(0);
  assert.ok(stalled.steps.length <= 12, 'a stall cannot create an unlimited catch-up loop');
  assert.ok(stalled.steps.every(dt => dt === 1 / 60));
});

test('quick spectator pause freezes combat while camera panning still runs; the full menu pauses both', () => {
  const quick = frameFixture({ speed: 2, battlePaused: true });
  quick.context.accumulator = .1; quick.context.frame(0);
  assert.equal(quick.steps.length, 0); assert.equal(quick.pans.length, 1);
  assert.equal(quick.context.accumulator, 0);
  assert.equal(quick.context.audio.scene, 'paused');
  const menu = frameFixture({ menuPaused: true }); menu.context.frame(0);
  assert.equal(menu.steps.length, 0); assert.equal(menu.pans.length, 0);
});

function orderFixture() {
  const f = authorityFixture({ playMode: 'solo' }), s = f.world, calls = [];
  Object.assign(s.world, { buildings: [], walls: [], streetSolids: [], structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  s.objectives = [{ id: 'distant-sector', x: 1450, y: 1150, radius: 120, owner: null, capture: 0, progress: 0 }];
  for (const [index, a] of s.squad.entries()) Object.assign(a, {
    x: a.faction === 'blue' ? 400 + (index % 4) * 70 : 1600,
    y: a.faction === 'blue' ? 450 + (index % 2) * 70 : 1300,
    active: a.faction === 'blue', alive: a.faction === 'blue', cooldown: 1000
  });
  rebuildNavigationGrid(s);
  Object.assign(f.context, { mode: 'playing', paused: false, onlineEpoch: 1, touch: true,
    soldierSelectionPending: false, placingOrder: false, placingPing: false, showMap: false,
    gearOpen: false, storyCardOpen: false, equipmentSelection: { active: false },
    pointer: { valid: true, x: 500, y: 800 }, renderer: { screenToWorld: (x, y) => ({ x, y }) },
    document: { body: { classList: { contains: () => false } } },
    player: () => s.squad.find(a => a.id === f.context.game.playerId),
    clearInput: () => calls.push('clear'), closeOrders: () => calls.push('close'), syncMapUI: () => calls.push('map'),
    audio: { click: () => calls.push('click') }, updateHUD: () => calls.push('hud'), performance: { now: () => 0 },
    recordGuidance: (...args) => calls.push(args), quickOrder: null });
  vm.runInContext(section('function issueOrder(', 'function placePing(') + '\n' +
    section('function doOrder(', 'function closeGear(') + '\n' +
    section('function dispatchControl(', "canvas.addEventListener('pointerdown'"), f.context);
  const run = seconds => {
    for (let frame = 0; frame < Math.ceil(seconds * 30); frame++) f.context.step(f.context.game, {}, 1 / 30);
  };
  return { ...f, run, uiCalls: calls, leader: s.squad[0], teammates: s.squad.slice(1, 4) };
}

test('solo leader move, hold and regroup handlers produce actual squad movement and preserve player control', () => {
  const f = orderFixture();
  f.context.doOrder('move');
  assert.equal(f.context.placingOrder, true, 'mobile Move waits for a destination');
  assert.equal(f.calls.length, 0);
  f.context.doOrder('move', { x: 1450, y: 500 });
  assert.equal(f.context.placingOrder, false);
  assert.equal(f.world.teams.blue.order.type, 'move');
  f.run(25);
  assert.ok(f.teammates.every(a => Math.hypot(a.x - 1450, a.y - 500) < 155),
    'all three teammates reach a distant requested area while their human commander stays behind');
  f.context.dispatchControl('hold');
  assert.equal(f.world.teams.blue.order.type, 'hold');
  const held = f.teammates.map(a => ({ x: a.x, y: a.y }));
  f.run(3);
  assert.ok(f.teammates.every((a, index) => Math.hypot(a.x - held[index].x, a.y - held[index].y) < 15), 'Hold keeps a quiet squad at its current positions');
  Object.assign(f.leader, { x: 950, y: 1050 });
  f.context.dispatchControl('regroup');
  assert.equal(f.world.teams.blue.order.type, 'follow');
  f.run(10);
  assert.ok(f.teammates.every(a => Math.hypot(a.x - f.leader.x, a.y - f.leader.y) < 160), 'Regroup follows the human commander, not the distant objective');
  assert.deepEqual(f.world.humanIds, [f.leader.id]);
  assert.ok(f.teammates.every(a => !a.human), 'the three teammates remain computer controlled');
});
