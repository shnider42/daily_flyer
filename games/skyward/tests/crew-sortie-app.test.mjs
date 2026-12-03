import test from 'node:test';
import assert from 'node:assert/strict';
import { appFixture } from './helpers/app-fixture.mjs';
import { getCrewSeat } from '../public/crew-aircraft.mjs';

const settingsKey = 'dfe.skyward.settings.v1';
const element = (fixture, id) => fixture.document.getElementById(id);
const click = (fixture, id) => element(fixture, id).onclick();
function choose(fixture, id, value) {
  const control = element(fixture, id); control.value = value; control.onchange();
}
const savedSettings = fixture => JSON.parse(fixture.stored.get(settingsKey) || '{}');

function setupSolo(fixture, { difficulty = 'veteran', style = 'safe', seat = 'b17-tail' } = {}) {
  click(fixture, 'crew-button');
  choose(fixture, 'crew-difficulty', difficulty);
  choose(fixture, 'crew-pilot-style', style);
  choose(fixture, 'crew-solo-seat', seat);
}

function multiplayerCrew(fixture, { host = true, state = 'flying', difficulty = 'veteran', style = 'safe' } = {}) {
  const team = fixture.app.team;
  const players = [['host', 'b17-tail'], ['guest', 'b17-observer']].map(([id, seat]) => ({ id, name: id,
    aircraft: 'b17', seat, role: getCrewSeat('b17', seat).role, isHost: id === 'host', ready: true, connected: true }));
  const own = players[host ? 0 : 1];
  const config = { mode: 'crew', crewAircraft: 'b17', pilotMode: 'ai', crewDifficulty: difficulty,
    pilotStyle: style, mapId: 'canyon', durationSeconds: 0, lives: 3 };
  const data = { missionId: 'crew-b17', mode: 'crew', hostId: 'host', players, config, role: own.role, seat: own.seat };
  Object.assign(team, { code: 'ABC234', id: own.id, hostId: 'host', connected: true, isHost: host,
    roomState: state, mode: 'crew', config, role: own.role, seat: own.seat, roster: players, missionId: data.missionId });
  if (state === 'flying') team.callbacks.onStart(data);
  else team.callbacks.onRoster(players);
  return { team, data };
}

test('solo crew briefing saves difficulty and pilot behavior and launches the selected station with those rules', async t => {
  const fixture = await appFixture(t), { app } = fixture;
  for (const [difficulty, style] of [['rookie', 'safe'], ['veteran', 'reckless']]) {
    setupSolo(fixture, { difficulty, style, seat: 'b17-bombardier' });
    assert.equal(app.screen, 'crew');
    assert.equal(savedSettings(fixture).crewDifficulty, difficulty);
    assert.equal(savedSettings(fixture).pilotStyle, style);
    assert.match(element(fixture, 'crew-style-tradeoffs').innerHTML, /Benefit/);
    assert.match(element(fixture, 'crew-style-tradeoffs').innerHTML, /Tradeoff/);
    assert.ok(element(fixture, 'crew-mission-plan').innerHTML.length > 100);
    click(fixture, 'launch-crew-solo');
    assert.equal(app.screen, 'flight');
    assert.equal(app.sim.mission.crewDifficulty, difficulty);
    assert.equal(app.sim.mission.pilotStyle, style);
    assert.equal(app.sim.crew.difficulty, difficulty);
    assert.equal(app.sim.crew.pilotStyle, style);
    assert.equal(app.sim.crew.pilotMode, 'ai');
    assert.equal(app.gunnerControls.seat, 'b17-bombardier');
    assert.equal(app.controls.active, false);
    assert.equal(app.sim.crew.members.length, 1);
    click(fixture, 'pause-button'); click(fixture, 'pause-home');
  }
  click(fixture, 'crew-button');
  assert.equal(element(fixture, 'crew-difficulty').value, 'veteran');
  assert.equal(element(fixture, 'crew-pilot-style').value, 'reckless');
});

test('changing a solo station updates its assignment and a shared-room setup carries the briefing choices', async t => {
  const fixture = await appFixture(t), { app } = fixture;
  setupSolo(fixture, { difficulty: 'rookie', style: 'reckless', seat: 'b17-tail' });
  const gunnerDuty = element(fixture, 'crew-duty-title').textContent;
  choose(fixture, 'crew-solo-seat', 'b17-observer');
  const observerDuty = element(fixture, 'crew-duty-title').textContent;
  assert.notEqual(observerDuty, gunnerDuty, 'the observer receives a spotting assignment rather than the turret assignment');
  assert.match(element(fixture, 'crew-solo-seat-note').textContent, /mark/i);
  choose(fixture, 'crew-solo-seat', 'b17-bombardier');
  assert.notEqual(element(fixture, 'crew-duty-title').textContent, observerDuty);
  assert.match(element(fixture, 'crew-solo-seat-note').textContent, /bomb|release/i);
  click(fixture, 'crew-with-friends');
  assert.equal(app.screen, 'squadron');
  assert.equal(element(fixture, 'room-mode').value, 'crew');
  assert.equal(element(fixture, 'room-crew-aircraft').value, 'b17');
  assert.equal(element(fixture, 'room-crew-pilot').value, 'ai');
  assert.equal(element(fixture, 'room-crew-seat').value, 'b17-bombardier');
  assert.equal(element(fixture, 'room-crew-difficulty').value, 'rookie');
  assert.equal(element(fixture, 'room-crew-style').value, 'reckless');
});

test('the host can edit room difficulty and behavior while guests see the accepted choices read-only', async t => {
  const fixture = await appFixture(t), { app } = fixture;
  const { team } = multiplayerCrew(fixture, { state: 'lobby', difficulty: 'standard', style: 'balanced' });
  assert.equal(element(fixture, 'room-crew-difficulty').disabled, false);
  assert.equal(element(fixture, 'room-crew-style').disabled, false);
  choose(fixture, 'room-crew-difficulty', 'veteran');
  assert.equal(team.config.crewDifficulty, 'veteran');
  choose(fixture, 'room-crew-style', 'safe');
  assert.equal(team.config.pilotStyle, 'safe');
  assert.equal(team.config.crewDifficulty, 'veteran');
  team.callbacks.onRoster(team.roster);
  assert.equal(element(fixture, 'room-crew-difficulty').value, 'veteran');
  assert.equal(element(fixture, 'room-crew-style').value, 'safe');
  Object.assign(team, { id: 'guest', isHost: false, seat: 'b17-observer', role: 'observer' });
  team.callbacks.onRoster(team.roster);
  assert.equal(element(fixture, 'room-crew-difficulty').disabled, true);
  assert.equal(element(fixture, 'room-crew-style').disabled, true);
  choose(fixture, 'room-crew-difficulty', 'rookie');
  choose(fixture, 'room-crew-style', 'reckless');
  assert.equal(team.config.crewDifficulty, 'veteran');
  assert.equal(team.config.pilotStyle, 'safe');
  assert.equal(app.sim, null);
});

test('pause-menu pilot orders affect this solo sortie, remain paused, and restart restores briefing rules and progress', async t => {
  const fixture = await appFixture(t), { app, frame } = fixture;
  setupSolo(fixture, { difficulty: 'rookie', style: 'safe' }); click(fixture, 'launch-crew-solo');
  for (let i = 0; i < 12; i++) frame();
  click(fixture, 'pause-button');
  assert.equal(element(fixture, 'crew-command-panel').hidden, false);
  assert.equal(element(fixture, 'crew-flight-style').disabled, false);
  assert.match(element(fixture, 'crew-pause-difficulty').textContent, /Rookie.*fixed/);
  choose(fixture, 'crew-flight-style', 'reckless');
  assert.equal(app.sim.crew.pilotStyle, 'reckless');
  assert.equal(app.sim.crew.difficulty, 'rookie');
  assert.equal(savedSettings(fixture).pilotStyle, 'safe');
  assert.equal(app.sim.mission.pilotStyle, 'safe');
  assert.equal(app.paused, true);
  assert.equal(element(fixture, 'pause-dialog').open, true);
  const before = app.sim, time = before.time;
  frame(100); assert.equal(before.time, time);
  click(fixture, 'crew-withdraw');
  assert.equal(before.crew.sortie.flightMode, 'egress');
  assert.equal(before.status, 'flying', 'withdrawal schedules a return, it does not end the mission');
  assert.equal(app.screen, 'flight'); assert.equal(app.paused, true);
  assert.equal(element(fixture, 'crew-withdraw').disabled, true);
  assert.ok(Math.hypot(before.player.x - before.crew.sortie.nav.x, before.player.z - before.crew.sortie.nav.z) > 100);
  frame(100); assert.equal(before.time, time);
  click(fixture, 'pause-restart');
  assert.notEqual(app.sim, before);
  assert.equal(app.sim.crew.pilotStyle, 'safe'); assert.equal(app.sim.crew.difficulty, 'rookie');
  assert.equal(app.sim.crew.sortie.taskCount, 0);
  assert.notEqual(app.sim.crew.sortie.flightMode, 'egress');
  assert.equal(app.sim.crew.ai.leg, 0);
  assert.equal(app.sim.time, 0); assert.equal(app.paused, false);
  assert.equal(app.gunnerControls.seat, 'b17-tail');
});

test('host tactical orders publish the paused shared world without rewriting lobby or saved briefing choices', async t => {
  const fixture = await appFixture(t), { app } = fixture;
  setupSolo(fixture, { difficulty: 'rookie', style: 'balanced' });
  const storedBefore = fixture.stored.get(settingsKey);
  const { team } = multiplayerCrew(fixture, { difficulty: 'veteran', style: 'safe' });
  assert.equal(app.sim.crew.difficulty, 'veteran'); assert.equal(app.sim.crew.pilotStyle, 'safe');
  click(fixture, 'pause-button');
  const before = team.worlds.length;
  choose(fixture, 'crew-flight-style', 'reckless');
  assert.equal(team.worlds.length, before + 1);
  assert.equal(team.worlds.at(-1).crew.pilotStyle, 'reckless');
  assert.equal(team.worlds.at(-1).crew.difficulty, 'veteran');
  assert.equal(team.worlds.at(-1).teamPaused, true);
  assert.equal(team.config.pilotStyle, 'safe');
  assert.equal(fixture.stored.get(settingsKey), storedBefore);
  click(fixture, 'crew-withdraw');
  assert.equal(team.worlds.at(-1).crew.sortie.flightMode, 'egress');
  assert.equal(team.worlds.at(-1).status, 'flying');
  assert.equal(team.worlds.at(-1).teamPaused, true);
  assert.equal(app.paused, true);
});

test('guest stations cannot issue pilot behavior or withdrawal orders even through synthetic control events', async t => {
  const fixture = await appFixture(t), { app } = fixture;
  const { team } = multiplayerCrew(fixture, { host: false, difficulty: 'veteran', style: 'safe' });
  click(fixture, 'pause-button');
  assert.equal(element(fixture, 'crew-flight-style').disabled, true);
  assert.equal(element(fixture, 'crew-withdraw').disabled, true);
  assert.match(element(fixture, 'crew-command-note').textContent, /flight lead/i);
  const before = JSON.stringify(app.sim.crew), worlds = team.worlds.length;
  choose(fixture, 'crew-flight-style', 'reckless');
  click(fixture, 'crew-withdraw');
  assert.equal(JSON.stringify(app.sim.crew), before);
  assert.equal(team.worlds.length, worlds);
  assert.equal(app.paused, true);
});

test('a physical return after some completed crew work opens a partial debrief with the mission summary', async t => {
  const fixture = await appFixture(t), { app, frame } = fixture;
  setupSolo(fixture, { difficulty: 'veteran', style: 'safe', seat: 'b17-tail' });
  click(fixture, 'launch-crew-solo');
  // This test exercises the application boundary after authoritative combat
  // results. The director tests cover how the turret earns those results.
  app.sim.enemies[0].health = 0;
  click(fixture, 'pause-button'); click(fixture, 'crew-withdraw');
  assert.equal(app.sim.crew.sortie.taskCount, 1);
  assert.equal(app.sim.status, 'flying'); assert.equal(app.screen, 'flight');
  const gate = app.sim.crew.sortie.nav;
  app.sim.time = app.sim.crew.sortie.egressStartedAt + 30;
  Object.assign(app.sim.player, { x: gate.x, y: gate.y, z: gate.z });
  click(fixture, 'resume-button'); frame();
  assert.equal(app.sim.crew.sortie.outcome, 'partial');
  assert.equal(app.screen, 'debrief');
  assert.equal(element(fixture, 'debrief-crew-report').hidden, false);
  assert.match(element(fixture, 'debrief-title').textContent, /partial completion/i);
  assert.match(element(fixture, 'debrief-crew-report').innerHTML, /Veteran difficulty.*Safe AI pilot/);
  assert.match(element(fixture, 'debrief-crew-report').innerHTML, /Raiding aircraft destroyed: 1\/3/);
  assert.match(element(fixture, 'debrief-description').textContent, /partial mission/i);
  assert.equal(app.gunnerControls.active, false);
  assert.equal(savedSettings(fixture).pilotStyle, 'safe');
});
