import { terrainHeight, surfaceHeight, runwayAt, lineOfSight } from './terrain.mjs';

// The battlefield is a small host-owned simulation, updated at ten fixed ticks
// per second. Rendering and client frame rate never decide its damage/outcomes.
export const BATTLEFIELD_TICK = .1;
export const BATTLEFIELD_UNIT_LIMIT = 32;
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const copy = value => JSON.parse(JSON.stringify(value));
const alive = unit => !!unit && unit.health > 0 && unit.alive !== false && !unit.escaped;
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const point = unit => ({ x: finite(unit.x), y: finite(unit.y), z: finite(unit.z) });
const getUnit = (sim, id) => sim.targets.find(unit => unit.id === id);
const getAir = (sim, id) => sim.enemies.find(unit => unit.id === id);
const pilots = sim => typeof sim._missionPilots === 'function' ? sim._missionPilots() : [sim.player].filter(alive);
const groundUnits = sim => sim.targets.filter(unit => unit.battlefield).slice(0, BATTLEFIELD_UNIT_LIMIT);

function report(sim, text, kind = 'info') {
  const state = sim.battlefield;
  state.events.push({ at: state.elapsed, text });
  if (state.events.length > 18) state.events.splice(0, state.events.length - 18);
  sim._event?.(kind, text);
}

function changePhase(sim, phase, label, message) {
  const state = sim.battlefield;
  if (state.phase === phase) return;
  state.phase = phase; state.phaseLabel = label; state.phaseStartedAt = state.elapsed;
  state.checkpointRequested++;
  if (message) report(sim, message, 'mission');
}

function spawnAir(sim, definitions) {
  for (const definition of (definitions || []).slice(0, 6)) {
    if (sim.enemies.some(unit => unit.id === definition.id)) continue;
    const unit = { ...copy(definition), initialHealth: definition.health, alive: true, active: true,
      pitch: 0, roll: 0, age: 0, fireTimer: 3, missileTimer: 12 };
    unit.y = Math.max(unit.y, surfaceHeight(unit.x, unit.z, sim.mission) + 400);
    sim.enemies.push(unit);
  }
  sim._chooseTarget?.();
}

function damageFromBattle(sim, target, amount, source) {
  if (!alive(target) || amount <= 0) return;
  target.health = Math.max(0, target.health - amount);
  target.lastGroundDamageAt = sim.battlefield.elapsed;
  if (target.health > 0) {
    sim._effect?.('impact', target.x, target.y + 3, target.z, 8, .35);
    return;
  }
  target.alive = false; target.active = false; target.order = 'destroyed';
  sim._effect?.('explosion', target.x, target.y + 4, target.z, target.naval ? 95 : 32, 3);
  // NPC victories have no pilot owner and deliberately award no pilot score.
  report(sim, `${target.label || 'Ground unit'} lost${source?.label ? ` to ${source.label}` : ''}`, target.friendly ? 'warning' : 'info');
}

function groundWeapon(unit) {
  if (unit.role !== 'armor' && unit.role !== 'artillery') return null;
  return { range: finite(unit.groundRange, unit.role === 'artillery' ? 4200 : 1300),
    damage: finite(unit.groundDamage, unit.role === 'artillery' ? 7 : 6),
    cooldown: finite(unit.groundCooldown, unit.role === 'artillery' ? 10 : 5) };
}

function canGroundEngage(sim, source, target, range) {
  if (!alive(target) || source.faction === target.faction || target.naval || target.role === 'base') return false;
  if (flatDistance(source, target) > range) return false;
  return source.indirect || lineOfSight({ ...source, y: source.y + 10 }, { ...target, y: target.y + 10 }, sim.mission, 0);
}

function moveGround(sim, unit, dt) {
  const route = unit.route || [];
  if (!route.length || !finite(unit.speed) || !alive(unit)) return;
  let index = Math.max(0, Math.floor(finite(unit.routeIndex)));
  if (index >= route.length) {
    if (unit.patrol) index = 0;
    else { unit.order = 'arrived'; unit.routeIndex = route.length; return; }
  }
  const goal = route[index], dx = goal.x - unit.x, dz = goal.z - unit.z, length = Math.hypot(dx, dz);
  const step = Math.min(length, unit.speed * dt);
  if (length > .001) {
    unit.heading = Math.atan2(dx, dz);
    unit.x += dx / length * step; unit.z += dz / length * step;
  }
  unit.y = Math.max(0, terrainHeight(unit.x, unit.z, sim.mission)) + 5;
  unit.order = 'advance';
  if (length <= step + .01) { index++; unit.routeIndex = index; if (index >= route.length && !unit.patrol) unit.order = 'arrived'; }
  else unit.routeIndex = index;
}

function advanceUnits(sim, dt) {
  const units = groundUnits(sim);
  for (const unit of units) {
    if (!alive(unit)) { unit.order = 'destroyed'; unit.active = false; continue; }
    if (unit.radarId) {
      const linkedRadar = getUnit(sim, unit.radarId), disabled = !alive(linkedRadar);
      if (disabled && !unit.hazardDisabled) report(sim, `${unit.label} has lost its radar link`);
      unit.hazardDisabled = disabled; unit.radarLinked = !disabled;
    }
    const weapon = groundWeapon(unit);
    let victim = null;
    if (weapon) {
      const candidates = units.filter(target => canGroundEngage(sim, unit, target, weapon.range));
      candidates.sort((a, b) => {
        // Escort armor engages actual weapons first. Artillery seeks convoy
        // traffic, so removing the battery visibly releases the supply column.
        const priority = target => unit.indirect ? target.role === 'convoy' ? 0 : 1 : groundWeapon(target) ? 0 : 1;
        return priority(a) - priority(b) || flatDistance(unit, a) - flatDistance(unit, b);
      });
      victim = candidates[0] || null;
      unit.attackTargetId = victim?.id || null;
      unit.groundFireClock = Math.max(0, finite(unit.groundFireClock) - dt);
      if (victim && unit.groundFireClock <= 0) {
        unit.groundFireClock = weapon.cooldown;
        unit.lastShot = { at: sim.time, from: { x: unit.x, y: unit.y + 8, z: unit.z }, to: { x: victim.x, y: victim.y + 5, z: victim.z } };
        damageFromBattle(sim, victim, weapon.damage, unit);
      }
    }
    const coveringThreat = unit.role === 'convoy' && unit.friendly
      ? units.find(enemy => enemy.blocksRoute && alive(enemy) && enemy.faction !== unit.faction
        && canGroundEngage(sim, enemy, unit, groundWeapon(enemy)?.range || 1000)) : null;
    if (coveringThreat) { unit.order = 'pinned'; unit.pinnedBy = coveringThreat.id; }
    else if (victim && unit.role === 'armor') { unit.order = 'engage'; unit.pinnedBy = null; }
    else { unit.pinnedBy = null; moveGround(sim, unit, dt); }
  }
}

function advanceAir(sim, dt) {
  for (const unit of sim.enemies.filter(unit => unit.theaterControlled).slice(0, 12)) {
    if (!alive(unit)) continue;
    unit.age = finite(unit.age) + dt;
    let destination = unit.destination;
    if (!destination) {
      const route = unit.route || [];
      if (!route.length) continue;
      const index = Math.max(0, Math.floor(finite(unit.routeIndex)));
      if (index >= route.length) {
        if (unit.patrol) unit.routeIndex = 0;
        else { unit.escaped = true; unit.active = false; continue; }
      }
      destination = route[unit.routeIndex];
    }
    const dx = destination.x - unit.x, dz = destination.z - unit.z, length = Math.hypot(dx, dz);
    const step = Math.min(length, finite(unit.speed, 100) * dt);
    const old = point(unit);
    if (length > .001) {
      unit.heading = Math.atan2(dx, dz);
      unit.x += dx / length * step; unit.z += dz / length * step;
    }
    const targetHeight = Math.max(finite(destination.y, unit.y), surfaceHeight(unit.x, unit.z, sim.mission) + 360);
    unit.y += clamp(targetHeight - unit.y, -35 * dt, 35 * dt);
    unit.pitch = Math.atan2(unit.y - old.y, Math.max(.001, step));
    unit.vx = (unit.x - old.x) / dt; unit.vy = (unit.y - old.y) / dt; unit.vz = (unit.z - old.z) / dt;
    if (length <= Math.max(step, 100)) {
      if (unit.destination) {
        const target = getUnit(sim, unit.attackTargetId);
        if (alive(target)) {
          damageFromBattle(sim, target, finite(unit.attackDamage, 200), unit);
          sim._effect?.('explosion', target.x, target.y + 5, target.z, 110, 4);
          report(sim, `${unit.label} reached ${target.label}`, 'warning');
        }
        unit.escaped = true; unit.active = false; unit.alive = false;
      } else unit.routeIndex = Math.max(0, Math.floor(finite(unit.routeIndex))) + 1;
    }
  }
}

function convoyProgress(sim) {
  const ids = sim.mission.theater.convoyIds || [];
  const convoy = ids.map(id => getUnit(sim, id)).filter(Boolean);
  return Math.max(0, ...convoy.filter(alive).map(unit => {
    const route = unit.route || [], index = finite(unit.routeIndex);
    if (!route.length) return 0;
    if (index >= route.length) return 1;
    if (index < 1) return 0;
    const before = route[index - 1], after = route[index];
    const segment = Math.max(1, flatDistance(before, after));
    const progress = clamp(1 - flatDistance(unit, after) / segment, 0, 1);
    return (index - 1 + progress) / Math.max(1, route.length - 1);
  }));
}

function beginRecovery(sim, outcome, message, runwayIndices) {
  const state = sim.battlefield;
  if (state.phase === 'recovery' || state.phase === 'complete') return;
  changePhase(sim, 'recovery', 'Recover the aircraft', message);
  state.outcome = outcome;
  state.outcomeText = message;
  state.recoveryRunways = [...new Set(runwayIndices)].filter(index => sim.mission.runways[index]);
  state.recoveryLandingCounts = {}; state.recoveryDwell = {}; state.recoveryHold = 0;
  for (const pilot of pilots(sim)) {
    state.recoveryLandingCounts[pilot.id] = finite(pilot.landings);
  }
  if (sim.operationState) {
    sim.operationState.stage = 'return'; sim.operationState.taskCompletedAt = sim.time;
    sim.operationState.returnLandingCount = finite(sim.player.landings);
  }
}

function breakwaterTick(sim) {
  const state = sim.battlefield, config = sim.mission.theater;
  const convoy = config.convoyIds.map(id => getUnit(sim, id));
  state.convoyProgress = convoyProgress(sim);
  state.convoySurvivors = convoy.filter(alive).length;
  if (!state.counterattackWarning && state.elapsed >= config.warningAt) {
    state.counterattackWarning = true;
    report(sim, 'Resolute reports bomber engines beyond the northern coast. Enemy reserve aircraft are preparing to launch.', 'warning');
  }
  if (!state.counterattackLaunched && (state.elapsed >= config.counterattackAt || state.convoyProgress >= .48)) {
    state.counterattackLaunched = true; spawnAir(sim, config.reinforcements);
    changePhase(sim, 'counterattack', 'Two fronts', 'MISSION UPDATE · Bombers inbound to Resolute. Continue supporting the column, defend the carrier, or divide the squadron.');
  }
  if (!state.airfieldCaptured && convoy.some(unit => alive(unit) && unit.route?.length
    && unit.routeIndex >= unit.route.length && flatDistance(unit, unit.route.at(-1)) < 150)
    && config.captureIds.every(id => !alive(getUnit(sim, id)))) {
    state.airfieldCaptured = true; state.serviceRunway = config.captureRunway;
    report(sim, 'Breakwater airfield captured. Ground crew are ready: land, idle and brake for service.', 'mission');
  }
  const raiders = config.reinforcements.map(unit => getAir(sim, unit.id));
  const raidResolved = state.counterattackLaunched && raiders.every(unit => unit && !alive(unit));
  const carrierAlive = alive(getUnit(sim, config.carrierId));
  state.carrierHealth = Math.max(0, finite(getUnit(sim, config.carrierId)?.health));
  state.carrierSaved = raidResolved && carrierAlive;
  state.closedRunways = [!state.airfieldCaptured ? config.captureRunway : null, !carrierAlive ? config.carrierRunway : null].filter(index => index !== null);
  const groundResolved = state.airfieldCaptured || state.convoySurvivors === 0 || state.elapsed >= config.deadline;
  if (groundResolved && raidResolved) {
    const available = [state.airfieldCaptured ? config.captureRunway : null, carrierAlive ? config.carrierRunway : null].filter(index => index !== null);
    if (!available.length) {
      state.outcome = 'failed'; sim._finish(false, 'Breakwater lost · the column and carrier could not be saved.'); return;
    }
    const outcome = state.airfieldCaptured && carrierAlive ? 'decisive' : 'partial';
    const message = state.airfieldCaptured && carrierAlive ? 'Airfield secured and carrier saved. Recover at Breakwater or Resolute.'
        : state.airfieldCaptured ? 'Airfield secured; Resolute was lost. Recover at Breakwater.'
          : 'Resolute saved; the airfield remains hostile. Recover aboard the carrier.';
    if (state.phase !== 'recovery') beginRecovery(sim, outcome, message, available);
    else {
      // The battle continues during return: a late capture can add a field,
      // and a lost carrier must never leave the pilot chasing a closed deck.
      state.recoveryRunways = available;
      if (state.outcome !== outcome || state.outcomeText !== message) {
        state.outcome = outcome; state.outcomeText = message; report(sim, message, 'mission');
      }
    }
  }
}

function signalTick(sim, dt) {
  const state = sim.battlefield, config = sim.mission.theater, command = getUnit(sim, config.commandId);
  const returning = state.phase === 'recovery';
  if (!returning && !state.jammerWarning && state.elapsed >= config.jammerAt - 15) {
    state.jammerWarning = true;
    report(sim, 'Recon reports an unfamiliar electronic signal beyond the eastern ridge. A second large aircraft is approaching.', 'warning');
  }
  if (!returning && !state.jammerLaunched && state.elapsed >= config.jammerAt) {
    state.jammerLaunched = true; spawnAir(sim, [config.jammer]);
    changePhase(sim, 'interference', 'Broken signal', 'MISSION UPDATE · Enemy jammer on station. Distant tracking is degraded; close visual identification and basic instruments remain available.');
  }
  if (!returning && state.jammerLaunched && !state.relayLaunched && state.elapsed >= config.relayAt) {
    state.relayLaunched = true; spawnAir(sim, [config.relay]);
    report(sim, 'Relay aircraft entering from the west. Protect it while it establishes a replacement link.', 'mission');
  }
  const jammer = getAir(sim, config.jammer.id), relay = getAir(sim, config.relay.id), recon = getAir(sim, config.reconId);
  if (alive(relay)) state.relayProgress = Math.min(1, state.relayProgress + dt / 45);
  else if (state.relayLaunched) state.relayProgress = 0;
  const jammed = alive(jammer) && state.relayProgress < 1;
  if (state.signalJammed && !jammed) report(sim, alive(jammer) ? 'Relay link established. Shared targeting is available again.' : 'Jammer disabled. Shared targeting restored.', 'mission');
  state.signalJammed = jammed;
  state.jamming = jammed ? .68 * (1 - state.relayProgress * .5) : 0;
  if (returning) return;
  if (alive(command) && !state.commandIdentified) {
    const reconPass = alive(recon) && flatDistance(recon, command) < 3800 && lineOfSight(recon, command, sim.mission, 0);
    const visualPass = pilots(sim).some(pilot => distance(pilot, command) < 2600 && flatDistance(pilot, command) < 1500 && lineOfSight(pilot, command, sim.mission, 0));
    const rate = Math.max(reconPass ? jammed ? .22 : 1 : 0, visualPass ? .8 : 0);
    state.scanProgress = Math.min(1, state.scanProgress + rate * dt / config.scanSeconds);
    if (state.scanProgress >= 1) {
      state.commandIdentified = true; command.label = 'CONFIRMED · Mobile command vehicle';
      changePhase(sim, 'intercept', 'Command vehicle identified', 'Command vehicle positively identified. Disable it before the northern pass, then return to Aster.');
      sim._chooseTarget?.();
    }
  }
  if (!alive(command) && command && !command.escaped) {
    beginRecovery(sim, state.commandIdentified ? 'decisive' : 'partial', state.commandIdentified
      ? 'Command vehicle disabled and reconnaissance secured. Return to Aster.'
      : 'Command vehicle disabled before full identification. Recover with the incomplete reconnaissance record.', [0]);
  } else if (command?.order === 'arrived' || state.elapsed >= config.deadline) {
    command.escaped = true; command.active = false;
    beginRecovery(sim, state.commandIdentified ? 'partial' : 'failed', state.commandIdentified
      ? 'Command vehicle escaped, but its identity and route are confirmed. Return with the reconnaissance.'
      : 'Command vehicle escaped before identification. Return to Aster; the primary objective was not completed.', [0]);
  }
}

function longWayTick(sim) {
  const state = sim.battlefield, config = sim.mission.theater;
  const strikeComplete = config.strikeIds.every(id => !alive(getUnit(sim, id)));
  if (!state.raidLaunched && strikeComplete) {
    state.raidLaunched = true; spawnAir(sim, config.reinforcements);
    beginRecovery(sim, 'partial', 'MISSION UPDATE · Strike complete. Raiders threaten Meridian; divert to Westhaven or intercept the bombers to reopen the home field.', [config.alternateRunway]);
  }
  if (!state.raidLaunched) return;
  const homeAlive = alive(getUnit(sim, config.homeId));
  const raiders = config.reinforcements.map(definition => getAir(sim, definition.id));
  const resolved = raiders.every(unit => unit && !alive(unit));
  const reopened = resolved && homeAlive;
  state.homeSaved = reopened;
  state.closedRunways = reopened ? [] : [config.primaryRunway];
  state.recoveryRunways = reopened ? [config.primaryRunway, config.alternateRunway] : [config.alternateRunway];
  if (reopened && !state.homeReported) {
    state.homeReported = true; state.outcome = 'decisive'; state.outcomeText = 'Strike complete and Meridian saved.';
    report(sim, 'Raid defeated. Meridian runway is open; either field accepts your recovery.', 'mission');
  } else if (!homeAlive && !state.homeLostReported) {
    state.homeLostReported = true; state.outcomeText = 'Strike complete; Meridian lost. Aircraft safely diverted.';
    report(sim, 'Meridian runway is destroyed. Westhaven remains available for recovery.', 'warning');
  }
}

export function initializeBattlefield(sim) {
  if (!sim.mission.theater || !['breakwater', 'broken-signal', 'long-way-home'].includes(sim.mission.theater.scenario)) return null;
  const config = sim.mission.theater;
  sim.battlefield = {
    version: 1, scenario: config.scenario, elapsed: 0, tickDebt: 0,
    phase: config.scenario === 'long-way-home' ? 'strike' : 'opening',
    phaseLabel: config.scenario === 'breakwater' ? 'Support the column' : config.scenario === 'broken-signal' ? 'Protect reconnaissance' : 'Complete the strike',
    phaseStartedAt: 0, checkpointRequested: 0, events: [], convoyProgress: 0,
    convoySurvivors: (config.convoyIds || []).length, airfieldCaptured: false,
    carrierSaved: false, signalJammed: false, jamming: 0, commandIdentified: false, scanProgress: 0,
    relayProgress: 0, outcome: null, outcomeText: '', serviceRunway: -1,
    closedRunways: config.scenario === 'breakwater' ? [config.captureRunway] : [],
    recoveryRunways: [], recoveryLandingCounts: {}, recoveryDwell: {}, recoveryHold: 0,
  };
  for (const unit of groundUnits(sim)) {
    unit.initialHealth = finite(unit.initialHealth, unit.health);
    unit.faction = unit.faction || (unit.friendly ? 'allied' : 'hostile');
    unit.order = unit.route?.length ? 'advance' : 'hold';
    unit.routeIndex = finite(unit.routeIndex);
    unit.groundFireClock = 3 + (unit.id.length % 4);
    if (unit.naval) unit.y = 5;
  }
  if (Number.isFinite(config.initialFuel)) sim.player.fuel = clamp(config.initialFuel, 1, 100);
  if (Number.isFinite(config.initialHealthFraction)) sim.player.health = Math.max(1, sim.aircraft.health * clamp(config.initialHealthFraction, .4, 1));
  report(sim, config.scenario === 'breakwater' ? 'Vanguard column moving. Artillery and armor control the road ahead.'
    : config.scenario === 'broken-signal' ? 'Reconnaissance aircraft beginning its first pass. Keep the valley route covered.'
      : 'Two strike objectives remain. Fuel is reduced and the aircraft has preexisting wear; preserve a safe recovery option.');
  return sim.battlefield;
}

export function advanceBattlefield(sim, dt) {
  const state = sim.battlefield;
  if (!state || sim.worldAuthority === false || sim.status !== 'flying') return false;
  state.tickDebt = finite(state.tickDebt) + clamp(finite(dt), 0, .25);
  while (state.tickDebt + 1e-9 >= BATTLEFIELD_TICK && sim.status === 'flying') {
    state.tickDebt = Math.max(0, state.tickDebt - BATTLEFIELD_TICK);
    state.elapsed += BATTLEFIELD_TICK;
    advanceUnits(sim, BATTLEFIELD_TICK); advanceAir(sim, BATTLEFIELD_TICK);
    if (state.scenario === 'breakwater') breakwaterTick(sim);
    else if (state.scenario === 'broken-signal') signalTick(sim, BATTLEFIELD_TICK);
    else longWayTick(sim);
  }
  return true;
}

function recoveryComplete(sim, dt) {
  const state = sim.battlefield, available = state.recoveryRunways.filter(index => !state.closedRunways.includes(index));
  const candidates = pilots(sim).filter(alive);
  let longestStop = 0;
  state.recoveryDwell ||= {};
  for (const pilot of candidates) {
    let recovered = false;
    for (const index of available) {
      // Local flight and accepted remote transitions both create host-validated
      // landing receipts. A stopped pose or a landing before this phase is not
      // sufficient to recover the operation.
      recovered ||= pilot.onGround && pilot.gear && pilot.lastLanding?.safe
        && pilot.lastLanding.runwayIndex === index
        && finite(pilot.landings) > finite(state.recoveryLandingCounts[pilot.id])
        && runwayAt(pilot.x, pilot.z, sim.mission, 2) === index
        && Math.abs(pilot.y - surfaceHeight(pilot.x, pilot.z, sim.mission) - 3) < 4
        && pilot.speed < 3 && pilot.throttle <= .15 && pilot.brake;
    }
    state.recoveryDwell[pilot.id] = recovered ? finite(state.recoveryDwell[pilot.id]) + dt : 0;
    longestStop = Math.max(longestStop, state.recoveryDwell[pilot.id]);
  }
  state.recoveryHold = longestStop;
  if (state.recoveryHold < 2) return false;
  state.phase = 'complete'; state.phaseLabel = 'Debrief';
  if (sim.operationState) sim.operationState.stage = 'complete';
  sim._finish(state.outcome !== 'failed', `${sim.mission.title} · ${state.outcome === 'decisive' ? 'all objectives secured' : state.outcome === 'failed' ? 'primary objective incomplete' : 'partial success'} · aircraft recovered`);
  return true;
}

export function updateTheaterObjective(sim, dt = 0) {
  const state = sim.battlefield;
  if (!state || sim.mission.goal?.task !== 'theater') return false;
  if (sim.status !== 'flying') return true;
  const config = sim.mission.theater;
  if (state.phase === 'recovery') {
    const available = state.recoveryRunways.filter(index => !state.closedRunways.includes(index));
    const pilot = alive(sim.player) ? sim.player : pilots(sim)[0] || sim.player;
    const nearest = available.map(index => ({ index, distance: flatDistance(pilot, sim.mission.runways[index]) })).sort((a, b) => a.distance - b.distance)[0];
    if (nearest) sim._operationRunway?.(nearest.index, 'RECOVER');
    sim.phase = 'landing'; sim.progress = .86;
    sim.objective = available.length > 1 ? `Recover · ${available.map(index => sim.mission.runways[index].label).join(' or ')}`
      : `Recover at ${sim.mission.runways[available[0]]?.label || 'the alternate field'}`;
    sim.hint = state.scenario === 'long-way-home' && !state.homeSaved && alive(getUnit(sim, config.homeId))
      ? 'Westhaven is open. Intercept the runway raiders to reopen Meridian, or divert now. Land, idle, brake and stop.'
      : 'Make a new safe landing at an available field, idle the throttle and brake to a stop. Closed fields do not count.';
    if (sim.worldAuthority !== false) recoveryComplete(sim, clamp(finite(dt), 0, .25));
  } else if (state.scenario === 'breakwater') {
    sim.phase = 'combat'; sim.progress = .1 + state.convoyProgress * .45 + (state.counterattackLaunched ? .1 : 0);
    sim.objective = `${state.phase === 'counterattack' ? 'Two fronts' : 'Support Vanguard'} · convoy ${Math.round(state.convoyProgress * 100)}% · ${state.convoySurvivors}/2 transports`;
    sim.hint = state.phase === 'counterattack' ? 'Bombers threaten Resolute. Protect the carrier, finish clearing the airfield, or divide the squadron.'
      : 'Blue units fight independently. Destroy the artillery and road armor to release the transports; the linked SAM depends on its radar.';
    const lead = config.convoyIds.map(id => getUnit(sim, id)).find(alive);
    sim.navigationTarget = lead ? { ...point(lead), y: lead.y + 120, label: `${lead.order === 'pinned' ? 'PINNED' : 'VANGUARD'} · ${Math.round(state.convoyProgress * 100)}%` } : null;
  } else if (state.scenario === 'broken-signal') {
    sim.phase = 'combat'; sim.progress = .15 + state.scanProgress * .5;
    sim.objective = state.commandIdentified ? 'Command vehicle identified · stop it before the pass' : `Reconnaissance ${Math.round(state.scanProgress * 100)}%${state.signalJammed ? ' · LINK JAMMED' : ''}`;
    sim.hint = state.signalJammed ? 'Hunt the jammer, protect the relay, or fly a close visual pass. Basic instruments and local visual contacts remain available.'
      : state.commandIdentified ? 'The command vehicle is marked. Disable it or bring the reconnaissance back if it escapes.' : 'Protect the reconnaissance aircraft. A close visual pass over the convoy also advances identification.';
    const target = state.commandIdentified ? getUnit(sim, config.commandId) : getAir(sim, config.reconId);
    sim.navigationTarget = target && alive(target) ? { ...point(target), label: state.commandIdentified ? 'COMMAND VEHICLE' : 'RECON · protect' } : null;
  } else {
    const destroyed = config.strikeIds.filter(id => !alive(getUnit(sim, id))).length;
    sim.phase = 'combat'; sim.progress = .15 + destroyed / config.strikeIds.length * .5;
    sim.objective = `Complete the strike · ${destroyed}/${config.strikeIds.length} supply facilities`;
    sim.hint = 'Use the remaining strike weapons and preserve the aircraft. Meridian and Westhaven are marked recovery options.';
    sim.navigationTarget = null;
  }
  state.objective = sim.objective; state.hint = sim.hint; state.progress = sim.progress;
  return true;
}

export function battlefieldSummary(sim) {
  const state = sim.battlefield;
  if (!state) return null;
  const units = groundUnits(sim);
  return {
    phase: state.phase, phaseLabel: state.phaseLabel, outcome: state.outcome, outcomeText: state.outcomeText,
    convoyProgress: state.convoyProgress, convoySurvivors: state.convoySurvivors,
    airfieldCaptured: state.airfieldCaptured, carrierSaved: state.carrierSaved,
    signalJammed: state.signalJammed, scanProgress: state.scanProgress, relayProgress: state.relayProgress,
    alliedRemaining: units.filter(unit => unit.friendly && alive(unit)).length,
    hostileRemaining: units.filter(unit => !unit.friendly && alive(unit)).length,
    events: state.events.slice(-6), closedRunways: [...state.closedRunways],
  };
}
