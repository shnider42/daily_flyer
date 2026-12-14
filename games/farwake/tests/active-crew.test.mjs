import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { cabinLayout, enemyHullProfile } from '../dist/fleet.mjs';
import { crewThreats, syncActiveCrewSurface } from '../dist/active-crew.mjs';
import { ensureDamageControl, registerShipImpact } from '../dist/interior-damage.mjs';

const ok = result => { assert.equal(result?.ok, true, result?.reason); return result; };
function clearWorld(game) { for (const key of ['enemies', 'bullets', 'asteroids', 'pickups', 'signals', 'traffic', 'bodies']) game.system[key] = []; }
function fixture(roles = ['gunner', 'navigator', 'engineer'], classId = 'frigate') {
  const game = new Game('active-crew-solo'); ok(game._activateClass(classId)); clearWorld(game);
  Object.assign(game.state.ship, { x: 1800, y: 1800, vx: 0, vy: 0, angle: 0, angularVelocity: 0 });
  const layout = cabinLayout(classId);
  game.state.crew = roles.map((role, index) => ({ ...layout.stations[({ gunner: 'security', navigator: 'navigation', engineer: 'engineering' })[role]],
    id: `worker-${role}-${index}`, name: `Crew ${role}`, role, health: 100, maxHealth: 100, status: 'active' }));
  game._updateStats(false); game.state.ship.energy = game.state.ship.maxEnergy; game.drainEvents();
  return { game, ship: game.state.ship, layout };
}
function threat(game, changes = {}) {
  const ship = game.state.ship, enemy = { ...enemyHullProfile('frigate'), id: 'known-attacker', name: 'Known attacker', faction: 'cinder',
    x: ship.x + 340, y: ship.y, vx: 0, vy: 0, angle: Math.PI, hp: 1000, maxHp: 1000, active: true, speed: 0, damage: 0, cooldown: 999,
    boardingCooldown: 999, targetId: game.playerId, targetVesselId: ship.id, ...changes };
  game.system.enemies.push(enemy); return enemy;
}
function tick(game, seconds, input = {}) {
  const events = []; for (let i = 0; i < Math.ceil(seconds * 10); i++) { game.step(.1, input); events.push(...game.drainEvents()); } return events;
}
const npcShots = events => events.filter(event => event.type === 'shot' && event.shooterId?.startsWith('npc:'));

test('a living gunner fires actual damaging projectiles while the player pilots without firing', () => {
  const { game, ship } = fixture(['gunner']), enemy = threat(game), before = enemy.hp;
  const events = tick(game, 3);
  assert.ok(npcShots(events).length >= 3, 'The NPC operates the real battery.');
  assert.ok(enemy.hp < before, 'The projectiles damage the actual attacking hull.');
  assert.ok(ship.energy < ship.maxEnergy); assert.equal(game.state.mode, 'ship');
  assert.ok(game.crewDutyStatus().gunners[0].status.includes('Engaging'));
});

test('hold fire stops NPC shots, but a human still controls the trigger and canonical cooldown', () => {
  const { game, ship } = fixture(['gunner']); threat(game);
  ok(game.setCrewOrders({ weapons: 'hold' }));
  assert.equal(npcShots(tick(game, 1)).length, 0);
  const events = tick(game, 1, { fire: true });
  assert.ok(events.some(event => event.type === 'shot' && event.shooterId === game.playerId));
  assert.equal(npcShots(events).length, 0);
  assert.ok(ship.gunneryCooldowns.fore > 0);
  ok(game.setCrewOrders({ weapons: 'defend' }));
  const manual = tick(game, 1, { fire: true });
  assert.equal(npcShots(manual).length, 0, 'The human trigger reserves the fore bank.');
  assert.ok(manual.filter(event => event.type === 'shot').length <= 4, 'Handoff does not bypass reload.');
});

test('an occupied human gun station reserves its bank until the player returns to the deck', () => {
  const { game, ship, layout } = fixture(['gunner']); threat(game);
  ok(game.enterCabin()); Object.assign(game.state.person, { x: layout.stations.security.x, y: layout.stations.security.y });
  ok(game.enterGunnery());
  assert.equal(npcShots(tick(game, 2)).length, 0, 'An idle human gunner keeps control.');
  const shots = tick(game, .1, { fire: true, aiming: true, aimX: 1, aimY: 0 });
  assert.equal(shots.filter(event => event.type === 'shot').length, 1);
  const cooldown = ship.gunneryCooldowns.fore;
  ok(game.leaveGunnery()); game.step(.05, {});
  assert.ok(ship.gunneryCooldowns.fore < cooldown && ship.gunneryCooldowns.fore > 0);
  assert.equal(npcShots(game.drainEvents()).length, 0, 'The NPC inherits the human reload.');
  assert.ok(npcShots(tick(game, 1)).length > 0, 'The NPC resumes after leaving the station.');
});

test('a navigator physically reaches the empty helm, flies, and yields to a conscious human', () => {
  const { game, ship, layout } = fixture(['navigator']); threat(game, { x: 1800, y: 2200 });
  ok(game.enterCabin());
  const navigator = game.state.crew[0], start = { x: navigator.x, y: navigator.y };
  game.step(.1, {});
  assert.ok(Math.hypot(navigator.x - start.x, navigator.y - start.y) <= 4.5, 'No teleport to the helm.');
  tick(game, 24);
  assert.equal(ship.crewWatch.npcHelm, true);
  assert.ok(Math.abs(ship.angle) > .1, 'The relief pilot turns toward a useful engagement.');
  const speed = Math.hypot(ship.vx, ship.vy); assert.ok(Number.isFinite(speed));
  Object.assign(game.state.person, { x: layout.stations.helm.x, y: layout.stations.helm.y }); ok(game.quickHelm());
  game.step(.1, { brake: true }); assert.equal(ship.crewWatch.npcHelm, false); assert.equal(game.state.mode, 'ship');
});

test('gunners do not attack unrevealed, disabled or unrelated contacts or fire through a friendly hull', () => {
  const { game, ship } = fixture(['gunner']);
  const enemy = threat(game, { active: false }); assert.deepEqual(crewThreats(game), []);
  enemy.active = true; enemy.targetVesselId = 'someone-else'; enemy.targetId = 'someone-else'; assert.deepEqual(crewThreats(game), []);
  enemy.targetId = game.playerId; assert.deepEqual(crewThreats(game), [], 'An explicit different hull outranks matching captain identity.');
  enemy.targetVesselId = ship.id; enemy.targetId = game.playerId; enemy.disabled = true; assert.deepEqual(crewThreats(game), []);
  enemy.disabled = false; game.stepActiveCrewDuty(.1);
  const energy = ship.energy;
  game.stepActiveCrewWeapons(.1, { friendlyShips: [{ id: 'friendly', x: ship.x + 170, y: ship.y, radius: 40 }] });
  assert.equal(game.system.bullets.length, 0); assert.equal(ship.energy, energy);
  game.stepActiveCrewWeapons(.1, { friendlyShips: [] }); assert.ok(game.system.bullets.length > 0);
});

test('incapacitated, reserve and absent crew cannot operate weapons or relief controls', () => {
  const { game, ship } = fixture(['gunner', 'navigator']); threat(game);
  for (const member of game.state.crew) member.status = 'unconscious';
  assert.equal(npcShots(tick(game, 1)).length, 0); assert.equal(game.canRelieveHelm(), false);
  for (const member of game.state.crew) member.status = 'active';
  game.stepActiveCrewDuty(.1, { crewPresent: false }); game.stepActiveCrewWeapons(.1, { crewPresent: false });
  assert.equal(npcShots(game.drainEvents()).length, 0); assert.equal(ship.crewWatch.npcHelm, false);
  game.state.crew[0].status = 'reserve'; game.stepActiveCrewDuty(.1); game.stepActiveCrewWeapons(.1);
  assert.equal(npcShots(game.drainEvents()).length, 0);
});

test('standing orders and reload state survive a save without inventing a crew or station grant', () => {
  const { game, ship, layout } = fixture(['gunner', 'navigator']); threat(game);
  ok(game.setCrewOrders({ helm: 'hold', engineering: false }));
  ok(game.enterCabin()); Object.assign(game.state.person, { x: layout.stations.security.x, y: layout.stations.security.y }); ok(game.enterGunnery());
  game.step(.1, { fire: true, aiming: true, aimX: 1, aimY: 0 });
  const cooldown = ship.gunneryCooldowns.fore, ids = game.state.crew.map(member => member.id), restored = Game.fromSave(game.save());
  assert.deepEqual(restored.state.ship.crewOrders, ship.crewOrders); assert.equal(restored.state.ship.gunneryCooldowns.fore, cooldown);
  assert.deepEqual(restored.state.crew.map(member => member.id), ids); assert.equal(restored.state.stationView, null);
  assert.equal(restored.fireWeapons('npc:forged', { manual: true, batteryId: 'fore', angle: 0 }).code, 'cooldown');
});

test('minor shield hits do not manufacture repair emergencies; completed engineers stay visibly in place', () => {
  const { game, ship } = fixture(['engineer']); ensureDamageControl(ship);
  registerShipImpact(ship, { shieldDamage: 5, hullDamage: 0 }); tick(game, 2);
  assert.equal(ship.damageControl.sections.some(section => section.fire || section.breach || section.damage), false);
  const engineer = game.state.crew[0], entity = { data: { crewId: engineer.id }, life: { activity: 'working' }, x: 0, y: 0 };
  delete engineer.damageControlJob; delete engineer.life;
  syncActiveCrewSurface({ kind: 'ship', entities: [entity] }, [engineer]);
  assert.equal(entity.x, engineer.x); assert.equal(entity.y, engineer.y); assert.equal(entity.life, null);
});

test('standing orders reject invalid values, remote changes and employer command authority', () => {
  const { game } = fixture();
  assert.equal(game.setCrewOrders({ weapons: 'attack-all' }).ok, false);
  assert.equal(game.setCrewOrders({ engineering: 'true' }).ok, false);
  game.state.mode = 'person'; game.state.interior = null; assert.equal(game.setCrewOrders({ weapons: 'hold' }).ok, false);
  game.state.mode = 'ship'; game.state.npcContract = { active: true, vesselId: game.state.ship.id }; assert.equal(game.setCrewOrders({ weapons: 'hold' }).ok, false);
});

test('boarding uses the crew’s actual battle positions and returns survivors to duty from there', () => {
  const { game, ship, layout } = fixture(['gunner']);
  const enemy = threat(game, { x: ship.x + 100 }); ship.shield = 0;
  game.stepActiveCrewDuty(.1);
  const member = game.state.crew[0], original = { x: member.x, y: member.y };
  ok(game.startBoarding(enemy.id));
  const actor = game.state.boarding.allies.find(actor => actor.crewId === member.id);
  assert.equal(actor.x, original.x); assert.equal(actor.y, original.y);
  Object.assign(actor, { x: layout.stations.medical.x, y: layout.stations.medical.y });
  const occupant = game._interiorOccupants(ship).find(occupant => occupant.id === `crew:${member.id}`);
  assert.equal(occupant.point.x, actor.x); assert.equal(occupant.point.y, actor.y);
  game._finishBoarding('won'); assert.equal(member.x, actor.x); assert.equal(member.y, actor.y);
});
