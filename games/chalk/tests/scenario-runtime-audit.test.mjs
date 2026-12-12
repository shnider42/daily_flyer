import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioView, scenarioCommand } from '../public/scenario-combat.mjs';
import { missionLighting } from '../public/renderer.mjs';

const active = a => a.active !== false && a.alive && !a.downed;
const team = (s, faction) => s.squad.filter(a => a.faction === faction);
function controlled(extra = {}) {
  const s = createScenarioGame({ config: { seed: 42, mapSeed: 42, mapSize: 1800, playMode: 'versus',
    gameType: 'elimination', timeLimit: 0, alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
    dynamicEvents: false, artillery: false, reinforcements: false, revives: false, ...extra } });
  setScenarioHumans(s, s.squad.map(a => a.id));
  return s;
}
function advance(s, seconds, inputs = {}) { for (let i = 0; i < Math.ceil(seconds / .05) && s.status === 'playing'; i++) stepScenario(s, inputs, .05); }
function standAt(a, p) { a.x = p.x; a.y = p.y; a.hp = a.maxHp; a.alive = true; a.downed = false; }

test('red solo without friendly AI fill still receives an active blue opposition', () => {
  const s = createScenarioGame({ config: { playMode: 'solo', team: 'red', aiFill: false, alliedSquads: 0, enemySquads: 0, civilians: false } });
  assert.equal(team(s, 'blue').filter(active).length, 4);
  assert.equal(team(s, 'red').filter(active).length, 1);
  assert.equal(team(s, 'red').filter(a => a.human).length, 1);
});

test('red and blue projections preserve own equipment and do not serialize hidden opposing actors', () => {
  const s = controlled({ fogOfWar: true, loadoutPreset: 'custom', loadouts: { blue: ['rifleman', 'grenadier', 'medic', 'support'], red: ['sniper', 'anti_tank', 'night', 'heavy'] } });
  for (const faction of ['blue', 'red']) {
    const own = team(s, faction), view = scenarioView(s, faction, own[0].id);
    assert.equal(view.playerId, own[0].id);
    assert.deepEqual(view.squad.map(a => a.id), own.map(a => a.id));
    assert.equal(view.squad[0].role, faction === 'red' ? 'sniper' : 'rifleman');
    assert.equal(view.enemies.length, 0);
    assert.ok(view.squad.every(a => a.team === 'squad' && !Object.hasOwn(a, 'path') && !Object.hasOwn(a, 'targetId')));
  }
});

test('visible enemy projectiles never reveal an unseen shooter or throw origin', () => {
  const s = controlled({ fogOfWar: true }), blue = team(s, 'blue')[0], red = team(s, 'red')[0];
  s.bullets = [{ id: 8001, x: blue.x + 40, y: blue.y, px: blue.x + 30, py: blue.y,
    originX: red.x, originY: red.y, owner: red.id, faction: 'red', weapon: 'rifle', ttl: .1 }];
  s.grenades = [{ id: 8002, x: blue.x + 45, y: blue.y + 10, px: blue.x + 40, py: blue.y + 10,
    startX: red.x, startY: red.y, targetX: blue.x + 45, targetY: blue.y + 10, owner: red.id, faction: 'red', weapon: 'frag', ttl: .5 }];
  const view = scenarioView(s, 'blue', blue.id);
  assert.equal(view.bullets.length, 1); assert.equal(view.grenades.length, 1);
  for (const item of [...view.bullets, ...view.grenades]) for (const key of ['owner', 'originX', 'originY', 'startX', 'startY']) assert.equal(Object.hasOwn(item, key), false, `Hidden ${key}`);
});

test('a nearby independent medic can recover a downed main squad before defeat', () => {
  const s = controlled({ revives: true, alliedSquads: 1 });
  for (const a of team(s, 'blue')) { a.hp = 0; a.downed = true; a.bleed = 0; }
  const casualty = team(s, 'blue')[0], medic = s.allies.find(a => a.faction === 'blue' && a.role === 'medic');
  Object.assign(medic, { x: casualty.x + 28, y: casualty.y }); s.time = 3;
  advance(s, .1);
  assert.equal(s.status, 'playing');
  assert.ok(team(s, 'blue').some(a => a.reviveProgress > 0));
  advance(s, 4);
  assert.equal(s.status, 'playing'); assert.ok(team(s, 'blue').some(active));
});

test('simultaneous force exhaustion resolves as a draw', () => {
  const s = controlled(); for (const a of s.squad) { a.alive = false; a.hp = 0; } s.time = 3;
  stepScenario(s, {}, .05);
  assert.equal(s.winner, null); assert.equal(s.status, 'draw');
});

test('sector capture, contest and score target operate without killing the other squad', () => {
  const s = controlled({ gameType: 'sectors', scoreLimit: 5 }), blue = team(s, 'blue')[0], red = team(s, 'red')[0], sector = s.objectives[0];
  standAt(blue, sector); advance(s, 8.2);
  assert.equal(sector.owner, 'blue');
  standAt(red, { x: sector.x + 40, y: sector.y }); const score = s.teams.blue.score;
  advance(s, 1); assert.equal(s.teams.blue.score, score);
  standAt(red, s.spawns.red[0]); advance(s, 6);
  assert.equal(s.winner, 'blue'); assert.ok(team(s, 'red').every(active));
});

test('recovery requires pickup and a completed extraction interaction at home', () => {
  const s = controlled({ gameType: 'recovery' }), blue = team(s, 'blue')[0];
  standAt(blue, s.case); advance(s, 2.2, { [blue.id]: { interact: true } });
  assert.equal(s.case.carrierId, blue.id); assert.equal(s.status, 'playing');
  standAt(blue, s.spawns.blue[0]); advance(s, 5);
  assert.equal(s.status, 'playing');
  advance(s, 4.2, { [blue.id]: { interact: true } });
  assert.equal(s.winner, 'blue'); assert.ok(team(s, 'red').every(active));
});

test('survival has both an overrun outcome and a held-until-timer outcome', () => {
  const overrun = controlled({ gameType: 'survival', timeLimit: 60 }), red = team(overrun, 'red')[0];
  standAt(red, overrun.objectives[0]); advance(overrun, 21);
  assert.equal(overrun.winner, 'red');
  const defended = controlled({ gameType: 'survival', timeLimit: 60 }); standAt(team(defended, 'blue')[0], defended.objectives[0]);
  defended.time = 59.9; advance(defended, .2); assert.equal(defended.winner, 'blue');
});

test('demolition supports arming and defending by defusing a live charge', () => {
  const s = controlled({ gameType: 'demolition', timeLimit: 120 }), blue = team(s, 'blue')[0], red = team(s, 'red')[0];
  standAt(blue, s.demolition); advance(s, 6.2, { [blue.id]: { interact: true } });
  assert.equal(s.demolition.planted, true);
  standAt(blue, s.spawns.blue[0]); standAt(red, s.demolition);
  advance(s, 6.2, { [red.id]: { interact: true } });
  assert.equal(s.demolition.planted, false); assert.equal(s.status, 'playing');
  assert.equal(s.world.buildings.find(b => b.id === s.demolition.buildingId).collapsed, undefined);
});

test('disabled and zero-budget call-ins cannot consume a commitment or spawn a strike', () => {
  for (const extra of [{ artillery: false, artilleryBudget: 3 }, { artillery: true, artilleryBudget: 0 }]) {
    const s = controlled({ ...extra, fogOfWar: false }), actor = team(s, 'blue')[0], before = s.teams.blue.artillery;
    const result = scenarioCommand(s, actor.id, { type: 'callin', kind: 'artillery', point: s.objectives[0] });
    assert.equal(result.ok, false); assert.equal(s.pendingSupport.length, 0); assert.equal(s.teams.blue.artillery, before);
  }
});

test('all four configured times select distinct supported renderer treatments', () => {
  for (const [timeOfDay, expected] of [['day', 'day'], ['dawn', 'dawn'], ['dusk', 'late-afternoon'], ['night', 'night']]) {
    const s = controlled({ timeOfDay }); assert.equal(missionLighting(s), expected);
  }
});

test('AI independently leaves both insertion zones and moves toward a generated objective', () => {
  const s = createScenarioGame({ config: { seed: 90, mapSeed: 90, mapType: 'river', mapSize: 2600, playMode: 'spectate',
    gameType: 'recovery', alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false, dynamicEvents: false, timeLimit: 0 } });
  const before = new Map(s.squad.map(a => [a.id, { x: a.x, y: a.y }]));
  advance(s, 2);
  for (const faction of ['blue', 'red']) assert.ok(team(s, faction).every(a => Math.hypot(a.x - before.get(a.id).x, a.y - before.get(a.id).y) > 30));
});
