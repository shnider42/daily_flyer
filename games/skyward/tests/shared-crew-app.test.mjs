import test from 'node:test';
import assert from 'node:assert/strict';
import { appFixture } from './helpers/app-fixture.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { getCrewMission } from '../public/crew-missions.mjs';
import { getCrewSeat } from '../public/crew-aircraft.mjs';
import { availableCrewSeats, crewSeatOptions, crewPrimaryLabel } from '../public/crew-ui.mjs';

function flightData(aircraft, players, pilotMode = 'ai', hostId = players[0].id) {
  return { missionId: `crew-${aircraft}`, mode: 'crew', hostId, players,
    config: { mode: 'crew', crewAircraft: aircraft, pilotMode } };
}
function member(id, aircraft, seat, host = false) {
  return { id, name: id, aircraft, seat, role: getCrewSeat(aircraft, seat).role, ready: true, connected: true, isHost: host };
}

test('Crew Flight menu launches a local B17 gunner with a moving AI pilot and no network dependency', async t => {
  const { app, document, window, frame } = await appFixture(t);
  document.getElementById('crew-button').onclick();
  assert.equal(app.screen, 'crew');
  assert.match(document.getElementById('crew-solo-seat').innerHTML, /b17-tail/);
  assert.doesNotMatch(document.getElementById('crew-solo-seat').innerHTML, /value="pilot"/);
  document.getElementById('launch-crew-solo').onclick();
  assert.equal(app.screen, 'flight'); assert.equal(app.sim.crew.pilotMode, 'ai');
  assert.equal(app.sim.worldAuthority, true); assert.equal(app.controls.active, false); assert.equal(app.gunnerControls.active, true);
  assert.equal(app.gunnerControls.seat, 'b17-top');
  const initial = { x: app.sim.player.x, z: app.sim.player.z }, ammo = app.sim.crew.stations['b17-top'].ammo;
  window.dispatch('keydown', { code: 'Space' }); window.dispatch('keyup', { code: 'Space' });
  for (let i = 0; i < 60; i++) frame();
  assert.ok(app.sim.time > .8); assert.ok(Math.hypot(app.sim.player.x - initial.x, app.sim.player.z - initial.z) > 40);
  assert.equal(app.sim.crew.stations['b17-top'].ammo, ammo - 1);
  assert.equal(app.renderer.lastRender.options.camera, 'gunner'); assert.equal(app.team.sent.length, 0);
  assert.equal(app.team.worlds.length, 0); assert.equal(app.team.poses.length, 0);
  document.getElementById('pause-button').onclick();
  const time = app.sim.time; frame(100); assert.equal(app.sim.time, time);
  document.getElementById('pause-restart').onclick();
  assert.equal(app.gunnerControls.seat, 'b17-top'); assert.equal(app.sim.crew.pilotMode, 'ai');
  frame(); assert.equal(app.gunnerControls.active, true);
});

test('each new nonpilot role exposes its own action and keeps all pilot controls inactive', async t => {
  const { app, document, frame } = await appFixture(t);
  for (const [aircraft, seat, label] of [['b17','b17-bombardier','DROP BOMB'],['c47','c47-loadmaster','DROP'],['f14','f14-rio','MISSILE'],['ac130','ac130-observer','MARK']]) {
    const players = [member('local', aircraft, seat, true)], startData = flightData(aircraft, players);
    app.startMission(getCrewMission(startData.missionId), { role: players[0].role, startData }); frame(100);
    assert.equal(app.gunnerControls.seat, seat); assert.equal(app.controls.active, false);
    assert.equal(document.getElementById('gunner-fire').querySelector('span').textContent, label);
    assert.equal(document.getElementById('crew-task-readout').hidden, false);
    assert.equal(document.getElementById('crew-radar-action').hidden, aircraft !== 'f14');
    assert.equal(app.renderer.lastRender.options.gunner.seat, seat);
    app.gunnerControls.selectSeat('25mm'); assert.equal(app.gunnerControls.seat, seat, 'keys cannot steal another station');
    assert.match(document.getElementById('gunner-fire').title, new RegExp(label));
    document.querySelector('[data-open-controls]').onclick();
    const guide=document.getElementById('control-guide').innerHTML;
    assert.match(guide,new RegExp(label)); assert.doesNotMatch(guide,/Change gun|select a gun/);
    if(aircraft==='f14')assert.match(guide,/Countermeasures/);
    document.getElementById('close-controls').onclick();
  }
});

test('a host gunner advances a single aircraft flown by a guest and pauses the entire crew safely', async t => {
  const { app, document, frame } = await appFixture(t), team = app.team;
  const players = [member('host','b17','b17-tail',true),member('pilot','b17','pilot'),member('top','b17','b17-top')];
  const start = flightData('b17', players, 'human');
  Object.assign(team, { code: 'ABC234', id: 'host', hostId: 'host', connected: true, isHost: true, roomState: 'flying', mode: 'crew', config: start.config, role: 'gunner', seat: 'b17-tail', roster: players, missionId: start.missionId });
  team.callbacks.onStart({ ...start, role: 'gunner', seat: 'b17-tail' });
  assert.equal(app.sim.player.id, 'host'); assert.equal(app.controls.active, false);
  team.callbacks.onCrewInput({ playerId: 'pilot', input: { seat:'pilot', roll:.7,pitch:0,yaw:0,throttle:.7,fire:false } });
  team.callbacks.onCrewInput({ playerId: 'top', input: { seat:'b17-top', yaw:0,pitch:0,fire:true } });
  frame(100);
  assert.ok(app.sim.player.roll < 0, 'guest right-roll moves the shared aircraft');
  assert.ok(team.poses.length > 0, 'world host publishes the shared pose even from a turret');
  assert.ok(app.sim.crew.stations['b17-top'].ammo < 1500);
  document.getElementById('pause-button').onclick();
  assert.equal(team.worlds.at(-1).teamPaused, true);
  assert.ok(Object.values(app.sim.crew.seats).every(seat => !seat.fire));
  const ammo = app.sim.crew.stations['b17-top'].ammo;
  document.getElementById('resume-button').onclick(); frame(100);
  assert.equal(app.sim.crew.stations['b17-top'].ammo, ammo, 'resume cannot replay another member’s held trigger');
});

test('a guest pilot sends flight intent and discrete actions without predicting or publishing another aircraft', async t => {
  const { app, window, frame } = await appFixture(t), team = app.team;
  const players = [member('host','b17','b17-bombardier',true),member('guest','b17','pilot')], start = flightData('b17', players, 'human');
  Object.assign(team,{code:'ABC234',id:'guest',hostId:'host',connected:true,isHost:false,roomState:'flying',mode:'crew',config:start.config,role:'pilot',seat:'pilot',roster:players,missionId:start.missionId});
  team.callbacks.onStart({...start,role:'pilot',seat:'pilot'});
  const host = new FlightSimulation(getCrewMission(start.missionId), { playerId:'host' });
  host.configureCrew({players,playerId:'host',hostId:'host',pilotMode:'human'});
  team.callbacks.onWorld({...host.getSnapshot(),teamPaused:false});
  assert.equal(app.controls.active,true); assert.equal(app.gunnerControls.active,false); assert.equal(app.sim.player.id,'host');
  const time=app.sim.time,position=[app.sim.player.x,app.sim.player.y,app.sim.player.z];
  window.dispatch('keydown',{code:'ArrowRight'}); frame(100);
  assert.equal(team.sent.at(-1).seat,'pilot'); assert.ok(team.sent.at(-1).roll>0);
  assert.equal(app.sim.time,time); assert.deepEqual([app.sim.player.x,app.sim.player.y,app.sim.player.z],position);
  assert.equal(team.poses.length,0); assert.equal(team.worlds.length,0);
  window.dispatch('keyup',{code:'ArrowRight'}); window.dispatch('keydown',{code:'KeyG'});
  assert.equal(team.actions.at(-1),'gear');
  team.connected=false;frame();assert.equal(app.controls.active,false);
});

test('lobby station lists reserve occupied seats, exclude the AI pilot and escape participant names', () => {
  const roster=[{id:'other',seat:'b17-tail',name:'<img onerror=x>',connected:false}];
  const markup=crewSeatOptions('b17','b17-top',roster,'self','ai');
  assert.doesNotMatch(markup,/value="pilot"/); assert.match(markup,/value="b17-tail" disabled/);
  assert.match(markup,/reserved for &lt;img onerror=x&gt;/); assert.doesNotMatch(markup,/<img/);
  assert.equal(availableCrewSeats('f14','ai').length,1);
  assert.equal(crewPrimaryLabel({kind:'rio'}),'MISSILE');
});
