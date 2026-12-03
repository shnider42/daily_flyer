import { terrainHeight, surfaceHeight, runwayAt, lineOfSight } from './terrain.mjs';
import { basis, orientationFromEuler } from './orientation.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const alive = target => target && target.health > 0 && target.alive !== false;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const copy = value => JSON.parse(JSON.stringify(value));
const part = (key, label, role, x, y, z, health = 160, hitRadius = 42) => ({ key, label, role, local: { x, y, z }, health, maxHealth: health, hitRadius });
export const BOSS_PROFILES = Object.freeze({
  fortress: { label: 'ANVIL · airborne fortress', speed: 82, span: 640, length: 420, parts: [
    part('radar', 'Radar spine', 'radar', 0, 48, 95, 140),
    part('turret-left', 'Port battery', 'turret', 135, -22, 30, 120),
    part('turret-right', 'Starboard battery', 'turret', -135, -22, 30, 120),
    part('engine-left', 'Port engine group', 'engine', 195, 0, -65, 200, 58),
    part('engine-right', 'Starboard engine group', 'engine', -195, 0, -65, 200, 58),
    part('payload', 'Attack payload assembly', 'payload', 0, -28, 105, 230, 52),
  ] },
  carrier: { label: 'UNDERTOW · airborne carrier', speed: 68, span: 920, length: 620, parts: [
    part('radar', 'Fleet-control radar', 'radar', 0, 65, 175, 140),
    part('turret-left', 'Port defense battery', 'turret', 280, -25, 80, 135),
    part('turret-right', 'Starboard defense battery', 'turret', -280, -25, 80, 135),
    part('bay-left', 'Port fighter bay', 'bay', 160, -40, -25, 180, 65),
    part('bay-right', 'Starboard fighter bay', 'bay', -160, -40, -25, 180, 65),
    part('engine-left', 'Port propulsion bank', 'engine', 330, 0, -100, 230, 65),
    part('engine-right', 'Starboard propulsion bank', 'engine', -330, 0, -100, 230, 65),
    part('controls', 'Flight-control assembly', 'controls', 0, 70, -215, 140, 52),
  ] },
  jammer: { label: 'VEIL · command aircraft', speed: 104, span: 460, length: 300, parts: [
    part('antenna-left', 'Port interference array', 'antenna', 130, 35, 0, 190, 55),
    part('antenna-right', 'Starboard coordination array', 'antenna', -130, 35, 0, 190, 55),
    part('radar', 'Command radar', 'radar', 0, 45, 70, 130),
    part('engine-left', 'Port engine group', 'engine', 90, 0, -75, 170, 45),
    part('engine-right', 'Starboard engine group', 'engine', -90, 0, -75, 170, 45),
  ] },
});

export function initializeBosses(sim) {
  sim.bosses = []; sim.bossState = null;
  const encounter = sim.mission.bossEncounter, profile = BOSS_PROFILES[encounter?.type];
  if (!profile) return;
  const boss = { id: `boss-${encounter.type}`, type: encounter.type, label: profile.label,
    x: encounter.x || 0, y: encounter.y || 3000, z: encounter.z || 5000,
    heading: encounter.heading ?? Math.PI, pitch: 0, roll: 0, speed: profile.speed,
    span: profile.span, length: profile.length, phase: 'engage', age: 0, attackTimer: 24, turretTimer: 5, launchTimer: 18,
    escortReserve: encounter.type === 'carrier' ? 6 : encounter.type === 'jammer' ? 4 : 2,
    components: profile.parts.map(item => ({ ...copy(item), id: `boss-${encounter.type}-${item.key}`, disabled: false })) };
  boss.maxHealth = boss.components.reduce((sum, component) => sum + component.maxHealth, 0); boss.health = boss.maxHealth;
  sim.bosses.push(boss);
  for (const component of boss.components) sim.targets.push({ ...copy(component), bossId: boss.id, componentId: component.id,
    type: 'boss-component', airborne: true, friendly: false, health: component.health, initialHealth: component.health, alive: true, active: true, x: 0, y: 0, z: 0 });
  sim.bossState = { stage: 'engage', defense: 100, defenseName: encounter.defenseName || 'allied objective',
    jamming: encounter.type === 'jammer' ? .65 : 0, escapeProgress: 0, redirected: false, outcome: null,
    checkpointRequested: 1, phaseStarted: 0, attackWarning: false, recoveryLandings: {}, recoveryDwell: {},
    message: `${profile.label} identified. Select an individual system.` };
  positionComponents(sim, boss);
  sim._event('warning', sim.bossState.message);
}

function positionComponents(sim, boss) {
  const frame = basis(orientationFromEuler(boss.heading, boss.pitch, boss.roll));
  for (const component of boss.components) {
    const target = sim.targets.find(t => t.id === component.id);
    if (target) { component.health = target.health; component.disabled = !alive(target); }
    for (const axis of ['x', 'y', 'z']) component[axis] = boss[axis] - frame.right[axis] * component.local.x
      + frame.up[axis] * component.local.y + frame.forward[axis] * component.local.z;
    if (target) Object.assign(target, { x: component.x, y: component.y, z: component.z, heading: boss.heading, disabled: component.disabled });
  }
  boss.health = boss.components.reduce((sum, component) => sum + Math.max(0, component.health), 0);
}

function liveParts(boss, role) { return boss.components.filter(component => component.role === role && component.health > 0); }
function phase(sim, name, message) {
  sim.bossState.stage = name; sim.bossState.phaseStarted = sim.time; sim.bossState.checkpointRequested++;
  sim.bossState.message = message; sim._event(name === 'return' ? 'info' : 'warning', message);
}
function finishEngagement(sim, boss, outcome, message) {
  if (sim.bossState.stage === 'return' || sim.bossState.stage === 'complete') return;
  boss.phase = outcome === 'destroyed' ? 'destroyed' : 'retreat';
  sim.bossState.outcome = outcome;
  sim.bossState.jamming = 0; sim.score += outcome === 'partial' ? 650 : 1000;
  for (const component of boss.components) {
    const target = sim.targets.find(t => t.id === component.id);
    if (target) target.narrative = true;
  }
  const pilots = sim._missionPilots?.() || [sim.player];
  for (const pilot of pilots) sim.bossState.recoveryLandings[pilot.id] = pilot.landings || 0;
  sim.operationState.stage = 'return'; sim.operationState.taskCompletedAt = sim.time;
  sim.operationState.returnLandingCount = sim.player.landings;
  phase(sim, 'return', message);
  sim._chooseTarget();
}

export function damageBossComponent(sim, target, amount, weapon, attackerId = null) {
  if (!target?.bossId) return false;
  if (!sim.worldAuthority || !alive(target) || !(amount > 0) || !Number.isFinite(amount)) return true;
  const boss = sim.bosses.find(item => item.id === target.bossId);
  if (!boss || ['retreat', 'destroyed'].includes(boss.phase)) return true;
  target.health = Math.max(0, target.health - amount);
  const component = boss.components.find(item => item.id === target.componentId);
  if (component) component.health = target.health;
  if (!target.health) {
    Object.assign(target, { alive: false, active: false, disabled: true });
    if (component) component.disabled = true;
    sim.score += 150;
    sim._effect('explosion', target.x, target.y, target.z, target.hitRadius * 1.7, 4);
    sim._event('destroyed', `${target.label} disabled`, { bossId: boss.id, componentId: target.id, attackerId });
    if (sim.targetId === target.id) sim._chooseTarget();
  } else sim._effect('impact', target.x, target.y, target.z, 22, .45);
  positionComponents(sim, boss);
  return true;
}

export function advanceBosses(sim, dt) {
  if (!sim.worldAuthority || !sim.bossState || sim.status !== 'flying') return;
  const state = sim.bossState;
  for (const boss of sim.bosses) {
    const profile = BOSS_PROFILES[boss.type];
    if (boss.phase === 'destroyed') continue;
    boss.age += dt;
    const engines = liveParts(boss, 'engine').length;
    boss.speed = state.stage === 'descent' ? 78 : profile.speed * (engines === 2 ? 1 : engines === 1 ? .7 : .4);
    if (state.stage === 'descent' && !liveParts(boss, 'controls').length) {
      state.redirected = true;
      // The authored coast has a navigable channel between the mainland and
      // offshore islands. Follow it instead of continuing into an island.
      const course = boss.x < 3450 ? Math.PI / 2 : Math.atan2((3600 - boss.x) * .5, -boss.speed);
      const turn = ((course - boss.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      boss.heading += clamp(turn, -dt * .55, dt * .55);
    }
    if (boss.phase === 'retreat') boss.heading += Math.min(dt * .12, Math.max(0, Math.PI * 2 - boss.heading));
    else if (Math.hypot(boss.x, boss.z) > 11000) boss.heading += dt * .06;
    boss.x += Math.sin(boss.heading) * boss.speed * dt; boss.z += Math.cos(boss.heading) * boss.speed * dt;
    boss.roll = engines === 1 ? .055 : Math.sin(boss.age * .04) * .015;
    if (state.stage === 'return') { positionComponents(sim, boss); continue; }
    const antennas = liveParts(boss, 'antenna').length;
    state.jamming = boss.type === 'jammer' ? antennas * .325 : 0;
    if (boss.type === 'jammer' && (!antennas || !engines)) {
      finishEngagement(sim, boss, 'withdrawn', 'Interference ended · command aircraft withdrawing. Recover at Northglass.'); continue;
    }
    if (boss.type === 'fortress' && (!liveParts(boss, 'payload').length || !engines)) {
      finishEngagement(sim, boss, 'disabled', 'Attack prevented · the fortress is withdrawing. Return to the forward field.'); continue;
    }
    if (boss.type === 'carrier' && !engines && state.stage !== 'descent') {
      boss.phase = 'descent'; phase(sim, 'descent', 'Carrier losing altitude · disable its flight-control assembly to divert it, or silence both bays for fleet evacuation.');
    }
    if (state.stage === 'descent') {
      if (!liveParts(boss, 'bay').length) state.escapeProgress = clamp(state.escapeProgress + dt / 45, 0, 1);
      boss.y = Math.max(80, boss.y - dt * 30); boss.pitch = -.1;
      const surface = terrainHeight(boss.x, boss.z, sim.mission), ground = Math.max(0, surface);
      if (boss.y <= ground + 90) {
        sim._effect('explosion', boss.x, Math.max(40, ground + 25), boss.z, 500, 8);
        if (state.redirected && surface <= 0) finishEngagement(sim, boss, 'destroyed', 'Carrier diverted to open water · evacuation fleet safe. Return to the shore field.');
        else if (state.escapeProgress >= 1 || state.defense >= 55) {
          state.defense = Math.max(5, state.defense - 45);
          finishEngagement(sim, boss, 'partial', 'Evacuation completed · the harbor took damage in the descent. Recover at the shore field.');
        } else { state.outcome = 'fleet-lost'; sim._finish(false, 'The damaged carrier reached the fleet before a diversion or evacuation corridor was secured.'); }
        boss.phase = 'destroyed';
      }
      positionComponents(sim, boss); continue;
    }
    boss.attackTimer -= dt; boss.turretTimer -= dt; boss.launchTimer -= dt;
    const radar = liveParts(boss, 'radar').length;
    if (boss.attackTimer < 10 && !state.attackWarning && boss.type !== 'jammer') {
      state.attackWarning = true; sim._event('warning', `${state.defenseName} targeted · strike preparing in 10 seconds`);
    }
    if (boss.attackTimer <= 0) {
      boss.attackTimer = 42; state.attackWarning = false;
      if (boss.type !== 'jammer') {
        const loss = radar ? 12 : 5; state.defense = Math.max(0, state.defense - loss);
        sim._event('warning', `${state.defenseName} hit · ${Math.round(state.defense)}% holding`);
        if (!state.defense) { state.outcome = 'objective-lost'; sim._finish(false, `The ${state.defenseName} was lost before the platform was disabled.`); }
      }
    }
    const pilots = (sim._missionPilots?.() || [sim.player]).filter(alive);
    const target = pilots.sort((a, b) => distance(a, boss) - distance(b, boss))[0];
    if (boss.turretTimer <= 0) {
      boss.turretTimer = 7;
      const turrets = liveParts(boss, 'turret');
      for (const turret of turrets) {
        if (!target || distance(turret, target) > 3100 || !lineOfSight(turret, target, sim.mission)) continue;
        // Each battery covers its own side. Disabling it creates an actual approach.
        const across = (target.x - boss.x) * Math.cos(boss.heading) - (target.z - boss.z) * Math.sin(boss.heading);
        if (Math.sign(across) !== Math.sign(turret.local.x)) continue;
        if (radar) sim._enemyMissile(turret, target, 'radar');
        else {
          const d = distance(turret, target);
          sim.projectiles.push({ id: sim._id('boss-tracer'), type: 'bullet', owner: 'enemy', targetId: 'player', targetPlayerId: target.id, targetLifeId: target.lifeId,
            x: turret.x, y: turret.y, z: turret.z, vx: (target.x - turret.x) / d * 700, vy: (target.y - turret.y) / d * 700, vz: (target.z - turret.z) / d * 700, life: 5, damage: 6 });
        }
      }
    }
    const bays = liveParts(boss, 'bay');
    if (boss.launchTimer <= 0 && boss.escortReserve > 0 && (boss.type !== 'carrier' || bays.length) && sim.enemies.filter(alive).length < 6) {
      boss.launchTimer = boss.type === 'carrier' ? 32 : 55; boss.escortReserve--;
      const origin = bays[0] || boss;
      sim.enemies.push({ id: sim._id('boss-escort'), bossEscort: boss.id, type: 'fighter', aircraft: 'mig21', label: 'Platform escort',
        x: origin.x, y: origin.y - 90, z: origin.z - 200, heading: boss.heading, pitch: 0, roll: 0, speed: 220,
        health: 90, initialHealth: 90, alive: true, active: true, age: 0, fireTimer: 5, missileTimer: 20, missiles: true });
      sim._event('warning', `Escort launched · ${boss.escortReserve} aircraft remain aboard`);
    }
    positionComponents(sim, boss);
  }
}

export function updateBossObjective(sim, dt) {
  if (sim.mission.goal?.task !== 'boss' || !sim.bossState) return false;
  const state = sim.bossState, boss = sim.bosses[0];
  if (state.stage === 'return') {
    const index = sim.mission.goal.destinationRunway, runway = sim._operationRunway(index, 'RECOVER');
    sim.phase = 'landing'; sim.progress = .9; sim.objective = `${state.message} Land and stop.`;
    sim.hint = sim._landingHint(runway);
    for (const p of sim._missionPilots?.() || [sim.player]) {
      const landed = (p.landings || 0) > (state.recoveryLandings[p.id] || 0);
      const valid = alive(p) && landed && p.lastLanding?.safe && p.lastLanding.runwayIndex === index
        && p.onGround && p.gear && p.brake && p.throttle <= .15 && p.speed <= 3
        && runwayAt(p.x, p.z, sim.mission, 0) === index && Math.abs(p.y - surfaceHeight(p.x, p.z, sim.mission) - 3) < 4;
      state.recoveryDwell[p.id] = valid ? (state.recoveryDwell[p.id] || 0) + dt : 0;
      if (state.recoveryDwell[p.id] >= 2) { state.stage = 'complete'; sim.operationState.stage = 'complete'; sim._finish(true, `${sim.mission.title} · ${state.defenseName} ${Math.round(state.defense)}% · ${state.outcome}`); break; }
    }
    return true;
  }
  sim.phase = state.stage === 'descent' ? 'evacuation' : 'intercept';
  sim.progress = Math.min(.82, (1 - boss.health / boss.maxHealth) * .85);
  const disabled = boss.components.filter(component => component.disabled).length;
  sim.objective = state.stage === 'descent' ? `Carrier descending · ${state.redirected ? 'diversion set' : `evacuation ${Math.round(state.escapeProgress * 100)}%`}`
    : `${boss.label} · ${disabled}/${boss.components.length} systems disabled · ${state.defenseName} ${Math.round(state.defense)}%`;
  sim.hint = state.stage === 'descent' ? 'Attack the flight-control assembly to divert the wreck. Both bays disabled lets the fleet escape.'
    : boss.type === 'jammer' ? 'Both antenna arrays must be disabled. Local visual targeting and guns remain usable under interference.'
      : boss.type === 'carrier' ? 'Bays stop reinforcements. Both engine groups force a descent; then divert the flight controls.'
        : 'Disable the attack payload OR both engine groups. Radar and batteries are optional openings.';
  sim.navigationTarget = { x: boss.x, y: boss.y, z: boss.z, label: boss.label, radius: 600 };
  return true;
}
