import test from 'node:test';
import assert from 'node:assert/strict';
import { appFixture } from './helpers/app-fixture.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { getCrewMission } from '../public/crew-missions.mjs';
import { getCrewSeat } from '../public/crew-aircraft.mjs';

function crewMember(id, seat, isHost = false) {
  return { id, name: id, aircraft: 'b17', seat, role: getCrewSeat('b17', seat).role, isHost, ready: true, connected: true };
}
function crewStart(players, pilotMode = 'ai') {
  return { missionId: 'crew-b17', mode: 'crew', hostId: players[0].id, players,
    config: { mode: 'crew', crewAircraft: 'b17', pilotMode } };
}
function launchLocal(app, seat = 'b17-tail') {
  const players = [crewMember('local', seat, true)];
  app.startMission(getCrewMission('crew-b17'), { role: players[0].role, startData: crewStart(players, seat === 'pilot' ? 'human' : 'ai') });
}
function mouse(document, type, fields = {}) {
  return document.dispatch(type, { target: document.getElementById('gunner-aim-surface'), button: 0,
    buttons: type === 'mousedown' ? 1 : 0, ...fields });
}
async function capture(fixture) {
  const { app, document, pointerLock } = fixture;
  document.getElementById('gunner-capture').onclick({ detail: 1 });
  assert.equal(app.gunnerControls.pointerLockState, 'requesting');
  await pointerLock.grant();
  assert.equal(document.pointerLockElement, pointerLock.surface);
  assert.equal(app.gunnerControls.pointerLockState, 'locked');
}

test('tail-gunner entry click captures the mouse without firing; a fresh click fires the real turret', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  launchLocal(app);
  const ammo = app.sim.crew.stations['b17-tail'].ammo, surface = pointerLock.surface;
  assert.equal(pointerLock.requests.length, 0, 'starting a sortie does not request mouse capture');
  assert.equal(app.gunnerControls.pointerLockState, 'unlocked');
  assert.equal(document.getElementById('gunner-mouse-prompt').hidden, false);

  surface.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 50, clientY: 50 });
  mouse(document, 'mousedown');
  assert.equal(pointerLock.requests.length, 1);
  assert.equal(app.gunnerControls.pointerLockState, 'requesting');
  await pointerLock.grant();
  mouse(document, 'mouseup');
  surface.dispatch('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0 });
  frame();
  assert.equal(app.sim.crew.stations['b17-tail'].ammo, ammo, 'the acquisition gesture cannot become a pending shot');
  assert.equal(app.gunnerControls.read(0).fire, false);

  mouse(document, 'mousemove', { movementX: 20, movementY: -10, clientX: 50, clientY: 50 });
  assert.ok(app.gunnerControls.yaw > 0 && app.gunnerControls.pitch > 0, 'relative movement reaches the active station');
  mouse(document, 'mousedown'); mouse(document, 'mouseup'); frame();
  assert.equal(app.sim.crew.stations['b17-tail'].ammo, ammo - 1);
  assert.equal(document.pointerLockElement, surface, 'releasing the trigger does not release mouse capture');
});

test('browser Escape unlock cancels a pending turret shot and pauses without automatically recapturing on resume', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  launchLocal(app); await capture(fixture);
  const ammo = app.sim.crew.stations['b17-tail'].ammo, requests = pointerLock.requests.length;
  mouse(document, 'mousedown');
  assert.equal(app.gunnerControls.read(0).fire, true, 'the capture button does not consume the next fresh trigger');
  // Escape can release the browser lock without delivering a keyboard event.
  await pointerLock.lose();
  assert.equal(app.paused, true); assert.equal(document.getElementById('pause-dialog').open, true);
  assert.equal(app.gunnerControls.active, false); assert.equal(app.gunnerControls.read(0).fire, false);
  assert.equal(document.pointerLockElement, null);

  document.getElementById('resume-button').onclick(); frame(); await pointerLock.flush();
  assert.equal(app.paused, false); assert.equal(app.gunnerControls.active, true);
  assert.equal(document.pointerLockElement, null); assert.equal(pointerLock.requests.length, requests);
  assert.equal(app.sim.crew.stations['b17-tail'].ammo, ammo, 'resume cannot replay the shot pending when Escape released capture');
});

test('pause, settings, control help and home release capture without reopening menus or relocking', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  const menus = [
    { open: () => document.getElementById('pause-button').onclick(), close: () => document.getElementById('resume-button').onclick(), dialog: 'pause-dialog' },
    { open: () => document.querySelector('[data-open-settings]').onclick(), close: () => document.getElementById('close-settings').onclick(), dialog: 'settings-dialog' },
    { open: () => document.querySelector('[data-open-controls]').onclick(), close: () => document.getElementById('close-controls').onclick(), dialog: 'controls-dialog' },
  ];
  for (const menu of menus) {
    launchLocal(app); await capture(fixture);
    const requests = pointerLock.requests.length;
    mouse(document, 'mousedown'); menu.open();
    assert.equal(document.getElementById(menu.dialog).open, true);
    assert.equal(document.pointerLockElement, null); assert.equal(app.gunnerControls.active, false);
    assert.equal(app.gunnerControls.read(0).fire, false);
    // Close before the queued pointerlockchange event to exercise intentional
    // release racing with reactivation of the flight controls.
    menu.close(); await pointerLock.flush(); frame();
    assert.equal(app.paused, false); assert.equal(document.getElementById('pause-dialog').open, false);
    assert.equal(app.gunnerControls.active, true); assert.equal(document.pointerLockElement, null);
    assert.equal(pointerLock.requests.length, requests);
  }
  await capture(fixture);
  const requests = pointerLock.requests.length;
  document.getElementById('home-button').onclick(); await pointerLock.flush(); frame();
  assert.equal(app.screen, 'home'); assert.equal(app.sim, null); assert.equal(app.gunnerControls.active, false);
  assert.equal(document.pointerLockElement, null); assert.equal(pointerLock.requests.length, requests);
  assert.equal(document.getElementById('pause-dialog').open, false);
});

test('host pause, network interruption and paused roster release a guest cursor immediately without automatic recapture', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  const players = [crewMember('host', 'pilot', true), crewMember('guest', 'b17-tail')], start = crewStart(players, 'human'), team = app.team;
  Object.assign(team, { code: 'ABC234', id: 'guest', hostId: 'host', connected: true, isHost: false, roomState: 'flying',
    mode: 'crew', config: start.config, role: 'gunner', seat: 'b17-tail', maxPlayers: 4, roster: players, missionId: start.missionId });
  team.callbacks.onStart({ ...start, role: 'gunner', seat: 'b17-tail' });
  const host = new FlightSimulation(getCrewMission(start.missionId), { playerId: 'host' });
  host.configureCrew({ players, playerId: 'host', hostId: 'host', pilotMode: 'human' });
  const world = teamPaused => ({ ...host.getSnapshot(), teamPaused });
  team.callbacks.onWorld(world(false));
  const interruptions = [
    { stop: () => team.callbacks.onWorld(world(true)), resume: () => team.callbacks.onWorld(world(false)), cancellation: true },
    { stop: () => { team.connected = false; team.callbacks.onStatus('reconnecting', 'Reconnecting'); }, resume: () => { team.connected = true; team.callbacks.onStatus('flying', 'Connected'); } },
    { stop: () => { team.hostStale = true; team.callbacks.onStatus('waiting', 'Waiting for host'); }, resume: () => { team.hostStale = false; team.callbacks.onStatus('flying', 'Connected'); } },
    { stop: () => { team.paused = true; team.callbacks.onRoster(players); }, resume: () => { team.paused = false; team.callbacks.onRoster(players); } },
  ];
  for (const interruption of interruptions) {
    await capture(fixture); mouse(document, 'mousedown');
    const requests = pointerLock.requests.length;
    assert.equal(team.sent.at(-1).fire, true);
    interruption.stop();
    assert.equal(app.gunnerControls.active, false, 'network callbacks release capture before another animation frame');
    assert.equal(document.pointerLockElement, null); assert.equal(app.gunnerControls.read(0).fire, false);
    if (interruption.cancellation) assert.equal(team.sent.at(-1).reset, true);
    interruption.resume(); await pointerLock.flush(); frame();
    assert.equal(app.paused, false, 'intentional network release must not open the local pause menu');
    assert.equal(app.gunnerControls.active, true); assert.equal(document.pointerLockElement, null);
    assert.equal(pointerLock.requests.length, requests); assert.equal(team.sent.at(-1).fire, false);
  }
});

test('host mouse capture preserves guest pilot and turret intent while an explicit host pause clears the whole crew', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  const players = [crewMember('host', 'b17-tail', true), crewMember('pilot', 'pilot'), crewMember('top', 'b17-top')];
  const start = crewStart(players, 'human'), team = app.team;
  Object.assign(team, { code: 'ABC234', id: 'host', hostId: 'host', connected: true, isHost: true, roomState: 'flying',
    mode: 'crew', config: start.config, role: 'gunner', seat: 'b17-tail', maxPlayers: 4, roster: players, missionId: start.missionId });
  team.callbacks.onStart({ ...start, role: 'gunner', seat: 'b17-tail' });
  team.callbacks.onCrewInput({ playerId: 'pilot', input: { seat: 'pilot', roll: .8, pitch: 0, yaw: 0, throttle: .7, fire: false } });
  team.callbacks.onCrewInput({ playerId: 'top', input: { seat: 'b17-top', yaw: 0, pitch: 0, fire: true } });
  frame();
  const ammunition = app.sim.crew.stations['b17-top'].ammo, bank = Math.abs(app.sim.player.roll);
  assert.ok(ammunition < 1500); assert.equal(app.sim.crew.pilotStatus, 'pilot piloting');

  await capture(fixture); frame(120);
  assert.equal(app.sim.crew.pilotStatus, 'pilot piloting', 'capturing the host cursor cannot expire the guest pilot input lease');
  assert.ok(Math.abs(app.sim.player.roll) > bank, 'the guest pilot continues banking the shared aircraft');
  assert.equal(app.sim.crew.seats['b17-top'].fire, true);
  assert.ok(app.sim.crew.stations['b17-top'].ammo < ammunition, 'the other occupied turret keeps firing through host capture');

  document.getElementById('pause-button').onclick(); await pointerLock.flush();
  assert.equal(team.worlds.at(-1).teamPaused, true);
  assert.ok(Object.values(app.sim.crew.seats).every(seat => !seat.fire));
  const stoppedAmmo = app.sim.crew.stations['b17-top'].ammo;
  document.getElementById('resume-button').onclick(); frame(100);
  assert.equal(app.sim.crew.stations['b17-top'].ammo, stoppedAmmo, 'host pause still cancels every crew member’s held trigger');
  assert.match(app.sim.crew.pilotStatus, /^AI pilot · .*holding for pilot$/, 'human pilot input must also be renewed after the whole-crew pause');
});

test('late browser capture grants cannot lock a new pilot role or the hangar', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, pointerLock, frame } = fixture;
  for (const destination of ['pilot', 'home']) {
    launchLocal(app);
    document.getElementById('gunner-capture').onclick({ detail: 1 });
    assert.equal(app.gunnerControls.pointerLockState, 'requesting');
    const requests = pointerLock.requests.length;
    if (destination === 'pilot') launchLocal(app, 'pilot');
    else document.getElementById('home-button').onclick();
    await pointerLock.grant(); frame();
    assert.equal(document.pointerLockElement, null, 'a grant for the old station is immediately relinquished');
    assert.equal(app.gunnerControls.active, false); assert.equal(app.paused, false);
    assert.equal(pointerLock.requests.length, requests); assert.equal(document.getElementById('pause-dialog').open, false);
    if (destination === 'pilot') assert.equal(app.controls.active, true);
    else assert.equal(app.screen, 'home');
  }
});

test('browser blur and document hiding release captured fire and returning focus does not recapture', async t => {
  const fixture = await appFixture(t, { pointerLock: true }), { app, document, window, pointerLock, frame } = fixture;
  launchLocal(app); await capture(fixture); mouse(document, 'mousedown');
  let requests = pointerLock.requests.length;
  window.dispatch('blur'); await pointerLock.flush();
  assert.equal(document.pointerLockElement, null); assert.equal(app.gunnerControls.read(0).fire, false);
  window.dispatch('focus'); frame();
  assert.equal(document.pointerLockElement, null); assert.equal(pointerLock.requests.length, requests);

  await capture(fixture); mouse(document, 'mousedown'); requests = pointerLock.requests.length;
  document.hidden = true; document.dispatch('visibilitychange'); await pointerLock.flush();
  assert.equal(document.pointerLockElement, null); assert.equal(app.gunnerControls.active, false);
  document.hidden = false; document.dispatch('visibilitychange');
  document.getElementById('resume-button').onclick(); frame(); await pointerLock.flush();
  assert.equal(app.gunnerControls.read(0).fire, false); assert.equal(document.pointerLockElement, null);
  assert.equal(pointerLock.requests.length, requests);
});
