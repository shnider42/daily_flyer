import { getAircraft } from './campaign.mjs';
import { terrainHeight, surfaceHeight } from './terrain.mjs';
import { getNuclearPayload } from './payloads.mjs';

// A bounded, host-owned mission director. All clocks and damage live here;
// renderer quality and the camera never decide missile or mission outcomes.
export const CRISIS_TICK = .1;
export const CRISIS_LIMITS = Object.freeze({ launches: 4, hazards: 2, events: 12, aircraft: 10 });
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const copy = value => JSON.parse(JSON.stringify(value));
const intact = unit => !!unit && unit.health > 0 && unit.alive !== false;
const alive = unit => intact(unit) && !unit.escaped;
const point = unit => ({ x: finite(unit.x), y: finite(unit.y), z: finite(unit.z) });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const entity = (sim, id) => sim.targets.find(unit => unit.id === id) || sim.enemies.find(unit => unit.id === id);
const pilots = sim => (sim._missionPilots?.() || [sim.player]).filter(alive);
const launchDefinition = (sim, id) => sim.mission.crisis.launches.find(launch => launch.id === id);

function report(sim, text, kind = 'mission') {
  const state = sim.crisisState;
  state.events.push({ at: state.elapsed, text });
  if (state.events.length > CRISIS_LIMITS.events) state.events.splice(0, state.events.length - CRISIS_LIMITS.events);
  sim._event?.(kind, text);
}

function phase(sim, name, label, message) {
  const state = sim.crisisState;
  if (state.phase === name) return;
  state.phase = name; state.phaseLabel = label; state.phaseStartedAt = state.elapsed;
  state.checkpointRequested++;
  if (message) report(sim, message);
}

function impactPoint(sim, definition) {
  const source = definition.impact || definition;
  return { x: source.x, y: definition.burst === 'airburst' ? source.y : Math.max(0, terrainHeight(source.x, source.z, sim.mission)) + 8, z: source.z };
}

function damagePilot(sim, pilot, amount, weapon, source) {
  const participant = sim.participants?.get(pilot.id);
  if (participant) sim._damageParticipant?.(participant, amount, null, weapon, source);
  else if (pilot === sim.player) sim._damagePlayer?.(amount, weapon, source);
}

function damageNpc(sim, target, amount, source) {
  if (!alive(target)) return;
  target.health = Math.max(0, target.health - amount);
  if (!target.health) { target.alive = false; target.active = false; }
  sim._effect?.('explosion', target.x, target.y + 15, target.z, 170, 4);
  report(sim, `${target.label} ${target.health ? 'hit by a conventional strike' : 'lost'}.`, 'warning');
  // This deliberately does not call _damage: an NPC strike is not a pilot kill.
  target.lastCrisisHit = { at: sim.crisisState.elapsed, source: source.id };
}

function moveAircraft(sim, dt) {
  for (const unit of sim.enemies.filter(unit => unit.crisisControlled).slice(0, CRISIS_LIMITS.aircraft)) {
    if (!alive(unit) || unit.arrived) continue;
    const route = unit.route || [];
    const destination = unit.destination || route[Math.floor(finite(unit.routeIndex))];
    if (!destination) continue;
    const dx = destination.x - unit.x, dy = destination.y - unit.y, dz = destination.z - unit.z;
    const length = Math.hypot(dx, dy, dz), step = Math.min(length, finite(unit.speed, 100) * dt);
    if (length > .001) {
      unit.heading = Math.atan2(dx, dz); unit.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      unit.vx = dx / length * unit.speed; unit.vy = dy / length * unit.speed; unit.vz = dz / length * unit.speed;
      unit.x += dx / length * step; unit.y += dy / length * step; unit.z += dz / length * step;
    }
    unit.y = Math.max(unit.y, surfaceHeight(unit.x, unit.z, sim.mission) + 350);
    if (length > step + .01) continue;
    if (!unit.destination && unit.routeIndex < route.length - 1) { unit.routeIndex++; continue; }
    unit.arrived = true; unit.escaped = true; unit.active = false;
    if (unit.attackTargetId) damageNpc(sim, entity(sim, unit.attackTargetId), unit.attackDamage || 200, unit);
    else if (unit.friendly) report(sim, `${unit.label} reached friendly airspace.`);
  }
}

function moveCommand(sim, dt) {
  const id = sim.mission.crisis.commandId, unit = id && entity(sim, id);
  if (!alive(unit) || !unit.route?.length || !unit.speed) return;
  const destination = unit.route[Math.floor(finite(unit.routeIndex))];
  if (!destination) return;
  const dx = destination.x - unit.x, dz = destination.z - unit.z, length = Math.hypot(dx, dz), step = Math.min(length, unit.speed * dt);
  if (length > .001) {
    unit.heading = Math.atan2(dx, dz); unit.x += dx / length * step; unit.z += dz / length * step;
  }
  unit.y = Math.max(0, terrainHeight(unit.x, unit.z, sim.mission)) + 5;
  if (length <= step + .01) {
    unit.routeIndex++;
    if (unit.routeIndex >= unit.route.length) {
      unit.escaped = true; unit.active = false;
      report(sim, 'The command convoy crossed the northern boundary. Recover the identification if you have it.', 'warning');
    }
  }
}

function disableLinkedDefenses(sim) {
  for (const target of sim.targets) {
    if (target.crisisRole === 'array-gun') target.hazardDisabled = !alive(target) || !alive(entity(sim, target.powerId));
    else if (target.radarId) target.hazardDisabled = !alive(entity(sim, target.radarId));
  }
}

function arrayTick(sim) {
  const state = sim.crisisState, config = sim.mission.crisis.array;
  if (!config) return;
  const guns = config.gunIds.map(id => entity(sim, id));
  const activeGuns = guns.filter(gun => alive(gun) && !gun.hazardDisabled);
  state.arrayDisabled = guns.length - activeGuns.length;
  for (const hazard of state.hazards) {
    hazard.age = state.elapsed - hazard.createdAt;
    hazard.remaining = Math.max(0, hazard.fireAt - state.elapsed);
    const source = entity(sim, hazard.sourceId);
    if (hazard.phase === 'charging' && (!alive(source) || source.hazardDisabled)) {
      hazard.cancelled = true; report(sim, 'Crown shot cancelled · its battery lost power.'); continue;
    }
    if (hazard.phase !== 'charging' || state.elapsed + 1e-8 < hazard.fireAt) continue;
    hazard.phase = 'burst'; hazard.burstAt = state.elapsed;
    sim._effect?.('explosion', hazard.x, hazard.y, hazard.z, hazard.radius * .72, 2.1);
    sim._effect?.('smoke', hazard.x, hazard.y, hazard.z, hazard.radius, 5);
    for (const pilot of pilots(sim)) {
      const separation = distance(pilot, hazard);
      if (separation < hazard.radius) damagePilot(sim, pilot, hazard.damage * (.45 + .55 * (1 - separation / hazard.radius)), 'flak', hazard);
    }
    report(sim, 'Crown air burst · keep moving between salvos.', 'warning');
  }
  state.hazards = state.hazards.filter(hazard => !hazard.cancelled && (hazard.phase === 'charging' || state.elapsed - hazard.burstAt < 2.4));
  if (!activeGuns.length || state.phase === 'egress' || state.elapsed + 1e-8 < state.nextArrayAt || state.hazards.length >= CRISIS_LIMITS.hazards) return;
  const candidates = pilots(sim).filter(pilot => !pilot.onGround);
  if (!candidates.length) return;
  const gun = activeGuns[state.salvoSerial % activeGuns.length], pilot = candidates[state.salvoSerial % candidates.length];
  if (flatDistance(pilot, gun) > 30000) { state.nextArrayAt = state.elapsed + 4; return; }
  const radarWorks = alive(entity(sim, gun.radarId));
  const warningSeconds = config.warningSeconds + (radarWorks ? 0 : 3);
  // A steady course should pass through the marked volume at the shot time.
  // The center is fixed after acquisition, so an early turn or climb evades it.
  const ahead = warningSeconds * .88;
  const moving = Math.hypot(finite(pilot.vx), finite(pilot.vz)) > 10;
  const vx = moving ? pilot.vx : Math.sin(pilot.heading || 0) * finite(pilot.speed);
  const vz = moving ? pilot.vz : Math.cos(pilot.heading || 0) * finite(pilot.speed);
  const hazard = { id: `crisis-salvo-${++state.salvoSerial}`, sourceId: gun.id,
    x: pilot.x + vx * ahead, y: pilot.y + clamp(finite(pilot.verticalSpeed) * ahead, -220, 220), z: pilot.z + vz * ahead,
    radius: config.radius * (radarWorks ? 1 : .72), damage: config.damage * (radarWorks ? 1 : .7),
    phase: 'charging', remaining: warningSeconds, warningSeconds, age: 0, createdAt: state.elapsed, fireAt: state.elapsed + warningSeconds };
  state.hazards.push(hazard); state.nextArrayAt = state.elapsed + config.interval * (radarWorks ? 1 : 1.35);
  report(sim, `Crown tracking · leave the marked air-burst volume within ${warningSeconds} seconds.`, 'warning');
}

function spawnMissile(sim, launch, definition) {
  const source = entity(sim, definition.launcherId);
  launch.status = 'in-flight'; launch.launchedAt = sim.crisisState.elapsed;
  launch.impactAt = launch.launchedAt + definition.flightSeconds;
  launch.origin = { x: source.x, y: Math.max(source.y + 90, 120), z: source.z };
  const target = { id: launch.missileId, type: 'strategic-missile', crisisTarget: true, crisisMissile: true, launchStateId: launch.id,
    airborne: true, hitRadius: 70, ...launch.origin, health: definition.health || 80, initialHealth: definition.health || 80,
    alive: true, active: true, detected: true, label: `${launch.label} · ICBM INTERCEPT`, heading: 0, pitch: 1.3, roll: 0,
    vx: 0, vy: 0, vz: 0, speed: 0, flightPhase: 'boost', age: 0 };
  if (!sim.targets.some(unit => unit.id === target.id)) sim.targets.push(target);
  report(sim, `${launch.label} launched. Select the airborne missile and intercept; the empty launcher is no longer the objective.`, 'warning');
  sim._chooseTarget?.();
}

function detonate(sim, definition) {
  const state = sim.crisisState, center = impactPoint(sim, definition), profile = getNuclearPayload(definition.payload);
  if (profile) {
    sim.detonateNuclearAt?.({ ...center, payload: definition.payload, burst: definition.burst || 'surface', owner: 'crisis' });
    state.safeAfter = Math.max(state.safeAfter, state.elapsed + profile.blastRadius / profile.waveSpeed + 5);
    state.nuclearDetonations++;
    report(sim, `${definition.burst === 'airburst' ? 'High-altitude' : 'Surface'} detonation. Turn clear of the flash and leave the marked danger area.`, 'warning');
  } else {
    sim._effect?.('explosion', center.x, center.y + 20, center.z, 360, 7);
    sim._effect?.('smoke', center.x, center.y + 140, center.z, 520, 20);
    for (const pilot of pilots(sim)) {
      const separation = distance(pilot, center);
      if (separation < 700) damagePilot(sim, pilot, 95 * (1 - separation / 700), 'bomb', center);
    }
    state.safeAfter = Math.max(state.safeAfter, state.elapsed + 4);
    report(sim, 'Conventional impact confirmed. Other launch and intercept windows remain active.', 'warning');
  }
  state.lastImpact = { ...center, at: state.elapsed, payload: definition.payload, burst: definition.burst || 'surface' };
}

function launchTick(sim) {
  const state = sim.crisisState, config = sim.mission.crisis;
  if (config.commandId && !state.commandDelayApplied && !alive(entity(sim, config.commandId))) {
    state.commandDelayApplied = true;
    for (const launch of state.launches) if (launch.status === 'waiting') launch.launchAt += config.launchDelay || 0;
    report(sim, `Command link destroyed · every remaining launch delayed by ${config.launchDelay} seconds.`);
  }
  for (const launch of state.launches) {
    const definition = launchDefinition(sim, launch.id);
    if (!launch.payloadKnown && state.elapsed + 1e-8 >= definition.knownAt) {
      launch.payloadKnown = true; launch.payload = definition.payload;
      report(sim, `Payload confirmed · ${launch.label}: ${definition.payload === 'conventional' ? 'conventional' : 'nuclear'}.`, 'warning');
    }
    if (launch.status === 'waiting') {
      if (!alive(entity(sim, definition.launcherId))) {
        launch.status = 'prevented'; launch.resolvedAt = state.elapsed;
        report(sim, `${launch.label} prevented · launcher disabled before departure.`);
      } else if (state.elapsed + 1e-8 >= launch.launchAt) spawnMissile(sim, launch, definition);
    }
    if (launch.status === 'in-flight') {
      const target = entity(sim, launch.missileId);
      if (!alive(target)) {
        launch.status = 'intercepted'; launch.resolvedAt = state.elapsed;
        report(sim, `${launch.label} intercepted · warhead neutralized.`);
      } else {
        const t = clamp((state.elapsed - launch.launchedAt) / definition.flightSeconds, 0, 1);
        const end = impactPoint(sim, definition), before = point(target), origin = launch.origin;
        target.x = origin.x + (end.x - origin.x) * t;
        target.z = origin.z + (end.z - origin.z) * t;
        target.y = origin.y + (end.y - origin.y) * t + Math.sin(Math.PI * t) * definition.arcHeight;
        target.vx = (target.x - before.x) / CRISIS_TICK; target.vy = (target.y - before.y) / CRISIS_TICK; target.vz = (target.z - before.z) / CRISIS_TICK;
        target.speed = Math.hypot(target.vx, target.vy, target.vz);
        target.heading = Math.atan2(target.vx, target.vz); target.pitch = Math.atan2(target.vy, Math.hypot(target.vx, target.vz));
        target.age = state.elapsed - launch.launchedAt; target.flightPhase = t < .25 ? 'boost' : t > .73 ? 'terminal' : 'cruise';
        if (t >= 1 - 1e-8) {
          launch.status = 'detonated'; launch.resolvedAt = state.elapsed;
          target.health = 0; target.alive = false; target.active = false; target.escaped = true;
          detonate(sim, definition); sim._chooseTarget?.();
        }
      }
    }
    launch.launchIn = launch.status === 'waiting' ? Math.max(0, launch.launchAt - state.elapsed) : 0;
    launch.impactIn = launch.status === 'in-flight' ? Math.max(0, launch.impactAt - state.elapsed) : null;
  }
  if (state.launches.some(launch => launch.status === 'in-flight')) phase(sim, 'intercept', 'Intercept airborne missiles');
  else if (state.launches.some(launch => launch.status === 'waiting')) phase(sim, 'launch', 'Prevent the remaining launches');
  else if (state.launches.length) beginEgress(sim, state.launches.some(launch => launch.status === 'detonated') ? 'partial' : 'full',
    state.launches.some(launch => launch.status === 'detonated') ? 'All launch windows resolved. Leave the impact areas and take the safe corridor.' : 'Every strike stopped. Take the safe corridor and bring the flight home.');
}

function scanTick(sim, dt) {
  const state = sim.crisisState, config = sim.mission.crisis;
  for (const scan of state.scans) {
    if (scan.identified) continue;
    const target = entity(sim, scan.id);
    if (target && pilots(sim).some(pilot => distance(pilot, target) < config.scanRadius)) scan.progress = Math.min(config.scanSeconds, scan.progress + dt);
    if (scan.progress + 1e-8 < config.scanSeconds) continue;
    scan.identified = true;
    const real = scan.id === config.commandId;
    target.label = real ? 'Strategic shipment · command transport' : 'Inert training hardware · decoy';
    report(sim, real ? 'Positive identification: this convoy carries strategic-weapon control hardware. Disable the command transport.' : 'Site one is a decoy: inert training hardware. Continue the identification pass.');
  }
  state.identified = state.scans.every(scan => scan.identified);
  if (!state.identified) return;
  phase(sim, 'strike', 'Stop the identified convoy');
  const command = entity(sim, config.commandId);
  if (!intact(command)) beginEgress(sim, 'full', 'Convoy identified and disabled. Strategic activity confirmed; recover through the safe corridor.');
  else if (command.escaped) beginEgress(sim, 'partial', 'Identification recovered, but the convoy escaped. Leave the sector with the intelligence.');
}

function scriptedEscapeTick(sim) {
  const state = sim.crisisState, config = sim.mission.crisis;
  if (!state.detonation && state.elapsed + 1e-8 >= config.warningAt) {
    // Aircraft choice cannot silently turn the authored escape into a trap.
    // This is simply route travel time in game units, with generous turn time.
    const routeAllowance = pilots(sim).reduce((seconds, pilot) => Math.max(seconds,
      flatDistance(pilot, state.escape) / Math.max(25, getAircraft(pilot.aircraft || sim.mission.aircraft).cruise * .68) + 22), 0);
    const warning = Math.max(config.warningSeconds, Math.ceil(routeAllowance));
    state.detonation = { ...impactPoint(sim, config.detonation), payload: config.detonation.payload, burst: config.detonation.burst,
      at: state.elapsed + warning, remaining: warning, status: 'incoming' };
    state.impactCenters = [{ id: 'scripted-impact', ...point(state.detonation), burst: state.detonation.burst }];
    phase(sim, 'escape', 'Escape the detonation zone', 'Launch outside our sector. Interception is impossible. Detonation cannot be prevented: follow the safe corridor NOW.');
  }
  if (!state.detonation) return;
  state.detonation.remaining = Math.max(0, state.detonation.at - state.elapsed);
  if (state.detonation.status === 'incoming' && state.elapsed + 1e-8 >= state.detonation.at) {
    state.detonation.status = 'detonated'; detonate(sim, config.detonation);
    beginEgress(sim, 'escaped', 'Detonation confirmed. Survive the wave and continue to the safe corridor; the plume remains dangerous.');
  }
}

function beginEgress(sim, outcome, message) {
  const state = sim.crisisState;
  if (state.phase === 'egress' || state.phase === 'complete') return;
  state.outcome = outcome;
  phase(sim, 'egress', 'Leave through the safe corridor', message);
  if (sim.operationState) { sim.operationState.stage = 'return'; sim.operationState.taskCompletedAt = sim.time; }
}

function finish(sim, success, message) {
  const state = sim.crisisState;
  state.summary = message; state.phase = 'complete'; state.phaseLabel = success ? 'Sortie complete' : 'Sortie lost';
  if (!success) state.outcome = 'failed';
  if (sim.operationState) sim.operationState.stage = 'complete';
  state.alert = null; sim._finish(success, message);
}

function escapeTick(sim, dt) {
  const state = sim.crisisState;
  if (state.phase !== 'egress' || state.elapsed + 1e-8 < state.safeAfter) return;
  const eligible = pilots(sim), keys = new Set(eligible.map(pilot => `${pilot.id}:${pilot.lifeId || 1}`));
  for (const key of Object.keys(state.exitDwell)) if (!keys.has(key)) delete state.exitDwell[key];
  for (const pilot of eligible) {
    const key = `${pilot.id}:${pilot.lifeId || 1}`, gate = state.escape;
    const inside = !pilot.onGround && flatDistance(pilot, gate) <= gate.radius && Math.abs(pilot.y - gate.y) <= gate.altitudeTolerance;
    state.exitDwell[key] = inside ? finite(state.exitDwell[key]) + dt : 0;
    if (state.exitDwell[key] + 1e-8 < 2) continue;
    const suffix = state.launches.length ? ` · ${state.counts.prevented} prevented · ${state.counts.intercepted} intercepted · ${state.counts.detonated} impacts`
      : state.outcome === 'escaped' ? ' · detonation zone escaped' : state.outcome === 'partial' ? ' · partial objectives secured' : ' · all objectives secured';
    finish(sim, true, `${sim.mission.title}${suffix} · safe corridor reached`); return;
  }
}

function updateCounts(state) {
  state.counts = {
    prevented: state.launches.filter(launch => launch.status === 'prevented').length,
    intercepted: state.launches.filter(launch => launch.status === 'intercepted').length,
    detonated: state.launches.filter(launch => launch.status === 'detonated').length + (state.detonation?.status === 'detonated' ? 1 : 0),
    nuclearDetonations: state.nuclearDetonations,
  };
}

function updateAlert(sim) {
  const state = sim.crisisState;
  if (state.phase === 'complete') { state.alert = null; return; }
  if (state.detonation?.status === 'incoming') {
    state.alert = { title: 'Escape the detonation zone', detail: 'Interception impossible · follow the safe corridor', seconds: state.detonation.remaining, kind: 'escape' }; return;
  }
  const salvo = state.hazards.filter(hazard => hazard.phase === 'charging').sort((a, b) => a.remaining - b.remaining)[0];
  if (salvo) {
    state.alert = { title: 'Crown Array tracking', detail: 'Leave the amber burst volume · change heading or altitude', seconds: salvo.remaining, kind: 'array' }; return;
  }
  const incoming = state.launches.filter(launch => launch.status === 'in-flight').sort((a, b) => a.impactIn - b.impactIn)[0];
  if (incoming) {
    state.alert = { title: `Intercept ${incoming.label}`, detail: incoming.payloadKnown ? `${incoming.payload === 'conventional' ? 'Conventional' : 'Nuclear'} payload · airborne target` : 'Payload unconfirmed · airborne target', seconds: incoming.impactIn, kind: incoming.impactIn < 25 ? 'impact' : 'launch' }; return;
  }
  const waiting = state.launches.filter(launch => launch.status === 'waiting').sort((a, b) => a.launchIn - b.launchIn)[0];
  if (waiting) {
    state.alert = { title: `Prevent ${waiting.label}`, detail: 'Destroy the launcher before departure', seconds: waiting.launchIn, kind: 'launch' }; return;
  }
  state.alert = state.phase === 'egress' ? { title: 'Safe corridor marked', detail: state.nuclearDetonations ? 'Avoid the plume · keep flying beyond the shockwave' : 'Fly through the exit gate to finish', seconds: null, kind: 'escape' } : null;
}

export function initializeCrisis(sim) {
  const config = sim.mission.crisis;
  if (!config || sim.mission.goal?.task !== 'crisis') return null;
  sim.crisisState = {
    version: 1, scenario: config.scenario, chapter: config.chapter, campaign: config.campaign,
    elapsed: 0, tickDebt: 0, phase: 'opening', phaseLabel: 'Begin the sortie', phaseStartedAt: 0, checkpointRequested: 0,
    events: [], hazards: [], salvoSerial: 0, nextArrayAt: config.array?.firstFireAt || 1e9, arrayDisabled: 0,
    escape: copy(config.escape), impactCenters: (config.launches || []).map(def => ({ id: def.id, ...impactPoint(sim, def), burst: def.burst })),
    launches: (config.launches || []).slice(0, CRISIS_LIMITS.launches).map(def => ({ id: def.id, label: def.label,
      launcherId: def.launcherId, missileId: `${def.id}-missile`, status: 'waiting', launchAt: def.launchAt, launchIn: def.launchAt,
      impactIn: null, payloadKnown: !def.knownAt, payload: def.knownAt ? 'unknown' : def.payload })),
    scans: (config.scanIds || []).map(id => ({ id, progress: 0, identified: false })), identified: false,
    commandDelayApplied: false, detonation: null, seededAftermath: false, nuclearDetonations: 0,
    safeAfter: 0, exitDwell: {}, outcome: null, summary: '', counts: { prevented: 0, intercepted: 0, detonated: 0, nuclearDetonations: 0 }, alert: null,
  };
  for (const unit of sim.enemies.filter(unit => unit.crisisControlled)) {
    unit.y = Math.max(unit.y, surfaceHeight(unit.x, unit.z, sim.mission) + 350);
  }
  report(sim, config.opening);
  disableLinkedDefenses(sim); updateAlert(sim);
  return sim.crisisState;
}

function crisisTick(sim, dt) {
  const state = sim.crisisState, config = sim.mission.crisis;
  if (config.aftermath && !state.seededAftermath) {
    state.seededAftermath = true;
    sim.detonateNuclearAt?.({ ...impactPoint(sim, config.aftermath), payload: config.aftermath.payload, burst: config.aftermath.burst,
      owner: 'crisis', age: config.aftermath.age });
  }
  moveAircraft(sim, dt); moveCommand(sim, dt); disableLinkedDefenses(sim);
  for (const id of config.protectIds || []) {
    if (!intact(entity(sim, id))) { finish(sim, false, `${entity(sim, id)?.label || 'Protected objective'} was lost. Prioritize the bombers on the next attempt.`); return; }
  }
  arrayTick(sim);
  if (state.phase !== 'egress') {
    if (config.scenario === 'raid' && config.primaryIds.every(id => !alive(entity(sim, id)))) {
      const damaged = config.protectIds.some(id => entity(sim, id).health < entity(sim, id).initialHealth);
      beginEgress(sim, damaged ? 'partial' : 'full', 'The bomber raid is over and the harbor survives. Exit through the safe corridor.');
    } else if (config.scenario === 'escort' || config.scenario === 'relief') {
      const escorts = config.escortIds.map(id => entity(sim, id)), survivors = escorts.filter(intact), minimum = config.minimumEscorts || escorts.length;
      state.escortSurvivors = survivors.length; state.escortsArrived = survivors.filter(escort => escort.arrived).length;
      if (survivors.length < minimum) { finish(sim, false, 'The relief or reconnaissance flight was lost. Keep the interceptors away from the protected aircraft.'); return; }
      if ((config.strikeIds || []).every(id => !alive(entity(sim, id))) && escorts.every(escort => !intact(escort) || escort.arrived))
        beginEgress(sim, survivors.length === escorts.length ? 'full' : 'partial', 'Protected aircraft reached friendly airspace. Take the safe corridor.');
    } else if (config.scenario === 'array' && state.arrayDisabled === config.array.gunIds.length) {
      beginEgress(sim, 'full', 'Both Crown batteries are disabled. Conventional superweapon silenced; exit the range.');
    } else if (config.scenario === 'intel') scanTick(sim, dt);
    else if (config.scenario === 'launch') launchTick(sim);
    else if (config.scenario === 'escape') scriptedEscapeTick(sim);
  }
  updateCounts(state); escapeTick(sim, dt); updateAlert(sim);
}

export function advanceCrisis(sim, dt) {
  const state = sim.crisisState;
  if (!state || sim.worldAuthority === false || sim.status !== 'flying') return false;
  state.tickDebt = finite(state.tickDebt) + clamp(finite(dt), 0, .25);
  while (state.tickDebt + 1e-9 >= CRISIS_TICK && sim.status === 'flying') {
    state.tickDebt = Math.max(0, state.tickDebt - CRISIS_TICK); state.elapsed += CRISIS_TICK;
    crisisTick(sim, CRISIS_TICK);
  }
  return true;
}

/** Presentation-only objective projection; authoritative completion runs above. */
export function updateCrisisObjective(sim) {
  const state = sim.crisisState, config = sim.mission.crisis;
  if (!state || sim.mission.goal?.task !== 'crisis') return false;
  if (sim.status !== 'flying' || state.phase === 'complete') return true;
  sim.phase = state.phase === 'egress' || state.phase === 'escape' ? 'egress' : 'combat';
  sim.navigationTarget = null; sim.progress = .1;
  let primary = null;
  if (state.phase === 'egress' || state.phase === 'escape') {
    sim.navigationTarget = { ...state.escape };
    sim.objective = state.phase === 'escape' ? 'Escape · detonation cannot be prevented' : 'Exit through the safe corridor';
    sim.hint = state.nuclearDetonations || state.phase === 'escape' ? 'Turn toward the exit, keep flying through the shockwave, and avoid the remaining plume. The exit accepts a broad altitude band.' : 'Fly through the marked exit gate. No landing is required for this chapter.';
    sim.progress = state.phase === 'escape' ? .6 : .92;
  } else if (config.scenario === 'raid') {
    const left = config.primaryIds.map(id => entity(sim, id)).filter(alive), protectedUnit = entity(sim, config.protectIds[0]);
    sim.objective = `Defend the harbor · ${left.length} bombers remain · harbor ${Math.round(protectedUnit.health / protectedUnit.initialHealth * 100)}%`;
    sim.hint = 'Prioritize bombers over their fighter escort. One conventional hit is survivable; two can destroy the harbor.';
    primary = left[0]; sim.progress = .15 + (1 - left.length / config.primaryIds.length) * .65;
  } else if (config.scenario === 'escort' || config.scenario === 'relief') {
    const strikes = (config.strikeIds || []).map(id => entity(sim, id)).filter(alive);
    const escorts = config.escortIds.map(id => entity(sim, id)).filter(escort => intact(escort) && !escort.arrived);
    sim.objective = config.scenario === 'relief' ? `Cover relief aircraft · ${state.escortsArrived || 0}/${config.escortIds.length} through` : `Open the corridor · ${strikes.length} relays remain · protect Survey`;
    sim.hint = config.scenario === 'relief' ? 'Stay west with the transports. The old plume is a hazard, and the clear relief route never crosses it.' : 'Destroy the marked radar relays to disable their SAMs, then cover the reconnaissance flight to the end of its route.';
    primary = strikes[0] || escorts[0]; sim.progress = .2 + (state.escortsArrived || 0) / config.escortIds.length * .6;
  } else if (config.scenario === 'array') {
    const guns = config.array.gunIds.map(id => entity(sim, id)).filter(gun => alive(gun) && !gun.hazardDisabled);
    sim.objective = `Silence the Crown Array · ${state.arrayDisabled}/${config.array.gunIds.length} batteries disabled`;
    sim.hint = 'Amber volume = incoming conventional air burst. Leave it before the countdown. A power-feed hit disables the linked gun; radar loss weakens remaining salvos.';
    primary = guns[0] && entity(sim, guns[0].powerId); sim.progress = .15 + state.arrayDisabled / config.array.gunIds.length * .65;
  } else if (config.scenario === 'intel') {
    const scan = state.scans.find(item => !item.identified);
    sim.objective = scan ? `Identify cargo · ${state.scans.filter(item => item.identified).length}/${state.scans.length} sites · scan ${Math.round(scan.progress / config.scanSeconds * 100)}%` : 'Strategic shipment identified · stop the command transport';
    sim.hint = scan ? 'Fly within the marked scan area for six seconds. Identification is automatic; leaving the circle pauses progress.' : 'Disable the moving command transport before the northern boundary. The other cargo was a decoy.';
    primary = entity(sim, scan?.id || config.commandId); sim.progress = .15 + state.scans.reduce((sum, item) => sum + item.progress, 0) / (config.scanSeconds * state.scans.length) * .5;
    if (primary && scan) sim.navigationTarget = { ...point(primary), y: primary.y + 1100, radius: config.scanRadius, label: 'IDENTIFY CARGO · hold near site' };
  } else if (config.scenario === 'launch') {
    const incoming = state.launches.filter(launch => launch.status === 'in-flight').sort((a, b) => a.impactIn - b.impactIn)[0];
    const waiting = state.launches.filter(launch => launch.status === 'waiting').sort((a, b) => a.launchIn - b.launchIn)[0];
    sim.objective = `${state.counts.prevented} prevented · ${state.counts.intercepted} intercepted · ${state.counts.detonated} impacts`;
    sim.hint = incoming ? 'Select the airborne missile, hold a normal lock and fire. Cannon hits also count. An empty launcher cannot stop a missile already in flight.' : config.commandId && !state.commandDelayApplied ? 'Destroy launchers before departure. The command relay buys extra time for every remaining launch.' : 'Destroy the next marked launcher before departure; each surviving missile becomes an intercept target.';
    primary = incoming ? entity(sim, incoming.missileId) : waiting ? entity(sim, waiting.launcherId) : null;
    sim.progress = .15 + state.launches.filter(launch => !['waiting', 'in-flight'].includes(launch.status)).length / state.launches.length * .65;
  } else {
    sim.objective = 'Patrol the city approach · await control';
    sim.hint = 'Cover the western evacuation route and stay ready for changing orders.';
    sim.navigationTarget = { x: -1500, y: 1800, z: 0, radius: 2400, label: 'CITY APPROACH · patrol' };
  }
  if (primary && !sim.navigationTarget) sim.navigationTarget = { ...point(primary), y: primary.y + (primary.airborne || primary.crisisControlled ? 0 : 140), label: primary.label, radius: primary.hitRadius || 200 };
  state.priorityTargetId = primary?.id || null;
  state.objective = sim.objective; state.hint = sim.hint; state.progress = sim.progress;
  return true;
}
