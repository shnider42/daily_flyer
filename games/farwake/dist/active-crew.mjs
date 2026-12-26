/** Working NPCs belong to one physical vessel, under the same controls as humans. */
import { crewMemberAvailable, defenseWatch, prepareDefense, stepDeckWatch, deckWatchReport } from './deck-watch.mjs';
export { crewMemberAvailable };
import { cabinLayout } from './interior-layouts.mjs';
import { getGunneryBatteries, batteryOrigin, batteryCooldown } from './gunnery-batteries.mjs';
import { planShipFlight } from './ship-tactics.mjs';
import { stepCrewDamageControl, crewDamageControlStatus, initializeCrewPosition, moveCrewMember, crewMovementStatus } from './crew-damage-control.mjs';

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const layouts = new Map();
const pilotLabels = { holding: 'Holding position', travel: 'Following the course', closing: 'Closing to combat range', 'holding-range': 'Holding combat range', broadside: 'Presenting a side battery', 'opening-range': 'Opening the range', avoiding: 'Avoiding an obstruction', withdrawing: 'Withdrawing' };
const layoutFor = ship => { if (!layouts.has(ship.classId)) layouts.set(ship.classId, cabinLayout(ship.classId)); return layouts.get(ship.classId); };
const navigator = member => crewMemberAvailable(member) && !member.serviceCrew && ['navigator', 'pilot'].includes(member.role);
const gunner = member => crewMemberAvailable(member) && (member.role === 'gunner' || member.serviceCrew && member.serviceId === 'worker');
export const normalizeCrewOrders = value => ({ version: 1, weapons: value?.weapons === 'hold' ? 'hold' : 'defend',
  helm: ['hold', 'withdraw'].includes(value?.helm) ? value.helm : 'engage', engineering: value?.engineering !== false });

function watchFor(ship) {
  if (!ship.crewWatch || ship.crewWatch.version !== 1) ship.crewWatch = { version: 1, npcHelm: false, gunners: [], pilotMemory: {}, reports: {} };
  ship.crewOrders = normalizeCrewOrders(ship.crewOrders);
  return ship.crewWatch;
}
function crewContext(game, context = {}) {
  const state = game.state, ship = state.ship;
  const aboard = state.mode === 'ship' || ['ship', 'eva'].includes(state.interior?.kind) && (!state.interior.location?.vesselId || state.interior.location.vesselId === ship.id);
  return { crewPresent: aboard, humanHelm: state.mode === 'ship', docked: !!(ship.dockedAt || state.npcContract?.dockedAt || state.multiplayer?.dockedAt),
    contested: state.boarding?.phase === 'active' || ship.pvp?.phase === 'active', humanBatteryIds: state.stationView === 'gunnery' && game.gunneryStatus?.().active ? [state.person.gunneryBatteryId || 'fore'] : [],
    friendlyShips: [], ...context };
}
function operational(game, context) {
  const ship = game.state.ship;
  return context.crewPresent && !context.docked && (!context.contested || defenseWatch(game,context)) && ship.hull > 0 && !ship.destroyed && !ship.impoundedBy && !ship.unowned;
}
function contractAllowsCrew(game) {
  const contract = game.state.npcContract;
  return !contract?.active || contract.vesselId === game.state.ship.id && contract.military?.branchId === 'navy';
}
function report(game, category, event) {
  if (!event?.text) return;
  const watch = watchFor(game.state.ship), time = finite(game.state.stats?.time), signature = String(event.key || event.text), last = watch.reports?.[category];
  watch.reports ||= {};
  if (last?.signature === signature || last && time >= last.at && time - last.at < 8) return;
  watch.reports[category] = { signature, at: time };
  game._event('crew-duty', { ...event, vesselId: game.state.ship.id, category });
}

/** Only revealed contacts actively threatening this hull, never a faction-wide hunt. */
export function crewThreats(game) {
  const ship = game.state.ship, id = game.netVesselId || ship.id, contract = game.state.npcContract;
  const navyIds = contract?.active && contract.navy?.spawned && !contract.navy.training ? new Set(contract.navy.targetIds) : new Set();
  const reach = Math.max(650, finite(ship.scanRange));
  return (game.system?.enemies || []).filter(enemy => {
    if (!enemy || !(enemy.hp > 0) || enemy.disabled || enemy.destroyed || enemy.trainingTarget || enemy.capturedBy || enemy.promotedVesselId || enemy.canonicalVesselId || enemy.boardingTargetId) return false;
    if (!Number.isFinite(enemy.x) || !Number.isFinite(enemy.y) || distance(ship, enemy) > reach + finite(enemy.radius)) return false;
    if (navyIds.has(enemy.id) && enemy.active) return true;
    if (enemy.warzone) return enemy.warzoneTargetKind === 'player' && enemy.targetVesselId === id && !enemy.warzoneRetreating && game.warzoneRelation?.(enemy.faction) !== 'ally';
    return !!enemy.active && (enemy.targetVesselId ? enemy.targetVesselId === id : enemy.targetId === game.playerId);
  }).sort((a, b) => distance(ship, a) - distance(ship, b)).slice(0, 8);
}
function segmentDistance(point, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length)) : 0;
  return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
}
function obstaclesFor(game, context) {
  return [...(game.system?.bodies || []), ...(game.system?.asteroids || []).filter(body => body.hp > 0),
    ...(game.system?.traffic || []).filter(ship => !ship.destroyed && ship.hp !== 0), ...(game.system?.parkedShips || []), ...(context.friendlyShips || [])];
}
function firingSolution(game, battery, target, context) {
  const ship = game.state.ship, origin = batteryOrigin(ship, battery), d = distance(origin, target);
  if (d > battery.range || !target || d < finite(ship.radius) * .6) return null;
  const flight = Math.min(2, d / 650), aim = { x: target.x + (finite(target.vx) - finite(ship.vx) * .3) * flight, y: target.y + (finite(target.vy) - finite(ship.vy) * .3) * flight };
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  if (Math.abs(angleDelta(angle, ship.angle + battery.bearing)) > battery.arcHalfAngle - .025) return null;
  const others = [...obstaclesFor(game, context), ...(game.system?.enemies || []).filter(other => other !== target && other.hp > 0 && !other.destroyed)];
  for (const other of others) {
    if (other.id === ship.id || other.id === target.id || !Number.isFinite(other.x) || !Number.isFinite(other.y)) continue;
    if (segmentDistance(other, origin, aim) < Math.max(8, finite(other.radius, 24)) + 6) return null;
  }
  return { manual: true, batteryId: battery.id, angle, target };
}
function reservedBatteries(context) {
  return new Set([...(context.humanBatteryIds || []), ...(context.humanPrimaryFire ? ['fore'] : [])]);
}
function stopDuty(member) {
  if (member.crewDuty?.active) { member.crewDuty.active = false; member.moving = false; }
}

export function crewDutyStatus(game) {
  const ship = game?.state?.ship;
  if (!ship) return null;
  const watch = ship.crewWatch || {}, crew = game.state.interior?.kind === 'ship' && game.state.interior.location?.crew || game.state.crew || [];
  const orders = normalizeCrewOrders(ship.crewOrders), shared = !!game.state.multiplayer?.serverAuthoritative, employer = !!game.state.npcContract?.active;
  const aboard = game.state.mode === 'ship' || game.state.interior?.kind === 'ship' && (!game.state.interior.location?.vesselId || game.state.interior.location.vesselId === ship.id);
  const allowed = shared ? game.state.multiplayer.crewOrdersAllowed === true : aboard && !employer && game.ownsShip && game.state.person.health > 0 && !game.state.person.down;
  return { vesselId: ship.id, shipName: ship.name || 'Your ship', orders, allowed: !!allowed, employer,
    reason: employer ? 'The service captain commands this ship.' : !aboard ? 'Board your ship to give standing orders.' : !allowed ? 'The owner or an authorized helmsman gives standing orders.' : '',
    pilot: watch.pilot || (game.state.mode === 'ship' ? 'Human at the helm' : 'No relief pilot; ship coasting'), npcHelm: !!watch.npcHelm,
    gunners: Array.isArray(watch.gunners) ? watch.gunners.map(item => ({ ...item })) : [],
    engineering: crewDamageControlStatus(game, { crew, enabled: orders.engineering, defending: defenseWatch(game,{}) }),
    deck: deckWatchReport(game, crew),
    members: crew.filter(crewMemberAvailable).filter(member => member.crewDuty || member.damageControlJob).map(member => ({ id: member.id, name: member.name,
      activity: member.activity || member.crewDuty?.label || member.damageControlJob?.phase || 'Standing by' })) };
}

export function syncActiveCrewSurface(surface, crew = []) {
  if (surface?.kind !== 'ship') return;
  const people = new Map(crew.map(member => [member.id, member]));
  for (const entity of surface.entities || []) {
    const member = people.get(entity.data?.crewId);
    if (!member) continue;
    entity.hidden = member.health <= 0 || member.dead || ['dead', 'reserve', 'released', 'missing', 'ashore'].includes(member.status);
    if (Number.isFinite(member.x) && Number.isFinite(member.y)) { entity.x = member.x; entity.y = member.y; }
    entity.moving = !!member.moving; entity.facing = member.facing || entity.facing;
    entity.life = member.life ? { ...member.life } : null;
    Object.assign(entity.data, { health: member.health, maxHealth: member.maxHealth, status: member.status, dutyActivity: member.activity, hurtUntil: member.hurtUntil || member.hitUntil || 0 });
  }
}

export const ActiveCrewRules = {
  initializeActiveCrew() { watchFor(this.state.ship); },
  crewDutyStatus() { return crewDutyStatus(this); },
  canRelieveHelm() { return (this.state.crew || []).some(navigator); },
  setCrewOrders(change = {}) {
    const status = this.crewDutyStatus();
    if (!status?.allowed) return this._fail(status?.reason || 'Board your ship first.', 'permission');
    if (!change || typeof change !== 'object' || Array.isArray(change) || !Object.keys(change).length || Object.keys(change).some(key => !['weapons', 'helm', 'engineering'].includes(key))) return this._fail('Choose a weapons, helm or engineering order.', 'order');
    if ('weapons' in change && !['hold', 'defend'].includes(change.weapons) || 'helm' in change && !['engage', 'hold', 'withdraw'].includes(change.helm) || 'engineering' in change && typeof change.engineering !== 'boolean') return this._fail('That standing order is unavailable.', 'order');
    this.state.ship.crewOrders = normalizeCrewOrders({ ...this.state.ship.crewOrders, ...change });
    return this._ok({ text: 'Crew standing orders updated.', orders: { ...this.state.ship.crewOrders } });
  },
  stepActiveCrewDuty(delta, supplied = {}) {
    const dt = Math.max(0, Math.min(.1, finite(delta))), state = this.state, ship = state.ship, watch = watchFor(ship), context = crewContext(this, supplied);
    this._activeCrewContext = context;
    const crew = state.crew || [], working = operational(this, context) && contractAllowsCrew(this), contract = state.npcContract, layout = layoutFor(ship);
    crew.forEach((member, index) => { if (crewMemberAvailable(member)) initializeCrewPosition(member, ship, index); });
    watch.npcHelm = false; watch.gunners = [];
    const defending = working && defenseWatch(this,context);
    const targets = working && !contract?.navy?.training ? crewThreats(this) : [];
    const released = defending ? prepareDefense(this, layout, targets.length > 0) : null;
    const pilot = crew.find(member => navigator(member) && !released?.has(member.id));
    for (const member of crew) if (!crewMemberAvailable(member) || !working || released?.has(member.id) || member.crewDuty?.kind === 'pilot' && member !== pilot) stopDuty(member);
    if (working && contract?.active) {
      watch.npcHelm = true; watch.pilot = `Service captain · ${pilotLabels[contract.pilotIntent] || 'At the helm'}`;
    } else if (working && pilot) {
      const relief = !context.humanHelm, station = relief ? layout.stations.helm : layout.stations.navigation || layout.stations.helm;
      const arrived = moveCrewMember(pilot, ship, station, dt, { range: 30 });
      pilot.crewDuty = { kind: 'pilot', active: true, ready: arrived, vesselId: ship.id, label: relief ? arrived ? 'Relief helm' : 'Moving to the helm' : 'Navigation watch' };
      pilot.activity = pilot.crewDuty.label; pilot.life = { activity: pilot.moving ? 'walking' : 'working', label: pilot.activity, item: 'scanner' };
      watch.npcHelm = relief && arrived;
      watch.pilot = relief ? `${pilot.name} · ${arrived ? 'Relief helm' : crewMovementStatus(pilot) === 'blocked' ? 'Helm route blocked' : 'Moving to the helm'}` : 'Human at the helm';
      if (relief) report(this, 'pilot', { key: `relief:${pilot.id}:${arrived}`, text: `${pilot.name}: ${arrived ? 'I have the helm.' : 'Moving to relieve the helm.'}` });
    } else watch.pilot = !context.crewPresent ? 'Crew standing by' : context.docked ? 'Ship moored' : context.contested ? 'Boarding emergency' : context.humanHelm ? 'Human at the helm' : 'No relief pilot; ship coasting';

    const training = contract?.active && contract.navy?.training, allowGuns = working && !training;
    const banks = getGunneryBatteries(ship), reserved = reservedBatteries(context), claimed = new Set();
    const solutions = new Map(), solutionFor = bank => {
      if (!solutions.has(bank.id)) solutions.set(bank.id, targets.map(target => firingSolution(this, bank, target, context)).find(Boolean) || null);
      return solutions.get(bank.id);
    };
    for (const member of crew.filter(gunner)) {
      if (!allowGuns || released?.has(member.id)) {
        stopDuty(member);
        if (allowGuns) watch.gunners.push({ id: member.id, name: member.name, status: 'Defending the deck', batteryId: null });
        continue;
      }
      const available = banks.filter(bank => !reserved.has(bank.id) && !claimed.has(bank.id));
      const prior = available.find(bank => bank.id === member.crewDuty?.batteryId);
      const bank = (prior && solutionFor(prior) ? prior : available.find(bank => solutionFor(bank))) || prior || available[0];
      if (!bank) { stopDuty(member); member.activity = defending ? 'Defending the deck' : claimed.size ? 'All batteries staffed' : 'Human has the battery'; watch.gunners.push({ id: member.id, name: member.name, status: member.activity, batteryId: null }); continue; }
      claimed.add(bank.id);
      const arrived = moveCrewMember(member, ship, layout.stations.security, dt, { range: 34 });
      const solution = solutionFor(bank);
      const label = !arrived ? crewMovementStatus(member) === 'blocked' ? 'Gunnery route blocked' : 'Moving to gunnery' : ship.crewOrders.weapons === 'hold' ? 'Holding fire' : !targets.length ? 'Weapons watch' : !solution ? 'No clear shot' : ship.energy < bank.energyCost + 8 ? 'Preserving reactor reserve' : `Engaging ${solution.target.name || 'hostile contact'}`;
      member.crewDuty = { kind: 'gunner', active: true, ready: arrived, vesselId: ship.id, batteryId: bank.id, label };
      member.activity = label; member.life = { activity: member.moving ? 'walking' : 'working', label, item: 'scanner' };
      watch.gunners.push({ id: member.id, name: member.name, batteryId: bank.id, batteryName: bank.name, status: label });
    }
    stepCrewDamageControl(this, dt, { defending, released, present: context.crewPresent && !context.docked && (!context.contested || defending),
      enabled: working && ship.crewOrders.engineering && !training, report: event => report(this, 'engineering', event) });
    stepDeckWatch(this,layout,dt,{ working,defending,released,report:event=>report(this,'medic',event) });
    if (working) this._damageCrewPositions = crew.filter(member => member.health > 0 && Number.isFinite(member.x) && Number.isFinite(member.y)).map(member => ({ crewId: member.id, x: member.x, y: member.y }));
    if (state.interior?.kind === 'ship' && state.interior.location?.vesselId === ship.id) state.interior.location.crew = crew.map(member => ({ ...member }));
  },
  activeCrewPilotInput(supplied = this._activeCrewContext || {}) {
    const context = crewContext(this, supplied), ship = this.state.ship, watch = watchFor(ship);
    if (!operational(this, context) || context.humanHelm || this.state.npcContract?.active || !watch.npcHelm) return null;
    const pilot = (this.state.crew || []).find(member => navigator(member) && member.crewDuty?.active && member.crewDuty?.ready);
    if (!pilot) { watch.npcHelm = false; return null; }
    const plan = planShipFlight(ship, { mode: ship.crewOrders.helm, contacts: crewThreats(this),
      obstacles: [...(this.system?.bodies || []), ...(this.system?.asteroids || []).filter(body => body.hp > 0)], ships: context.friendlyShips || [],
      memory: watch.pilotMemory || {}, time: finite(this.state.stats?.time), batteryId: context.humanBatteryIds?.[0] });
    watch.pilotMemory = plan.memory; watch.pilot = `${pilot.name} · ${pilotLabels[plan.intent] || 'At the helm'}`;
    pilot.activity = pilotLabels[plan.intent] || 'Relief helm'; pilot.crewDuty.label = pilot.activity;
    return plan.input;
  },
  stepActiveCrewWeapons(delta, supplied = this._activeCrewContext || {}) {
    const context = crewContext(this, supplied), ship = this.state.ship, watch = watchFor(ship), contract = this.state.npcContract;
    if (!operational(this, context) || !contractAllowsCrew(this) || ship.crewOrders.weapons === 'hold' || contract?.active && contract.navy?.training) return;
    const reserved = reservedBatteries(context), targets = crewThreats(this), banks = getGunneryBatteries(ship), crew = this.state.crew || [];
    for (const entry of watch.gunners) {
      const member = crew.find(person => person.id === entry.id), bank = banks.find(bank => bank.id === entry.batteryId);
      if (!gunner(member) || !member.crewDuty?.active || !member.crewDuty.ready || !bank || reserved.has(bank.id) || batteryCooldown(ship, bank.id) > 0) continue;
      if (distance(member, layoutFor(ship).stations.security) > 36) continue;
      const solution = targets.map(target => firingSolution(this, bank, target, context)).find(Boolean);
      if (!solution) { entry.status = targets.length ? 'No clear shot' : 'Weapons watch'; continue; }
      if (ship.energy < bank.energyCost + 8) { entry.status = 'Preserving reactor reserve'; continue; }
      const answer = this.fireWeapons(`npc:${member.id}`, solution);
      if (answer?.ok) {
        entry.status = `Engaging ${solution.target.name || 'hostile contact'}`; member.activity = entry.status;
        report(this, 'weapons', { key: `target:${solution.target.id}`, text: `${member.name}: Engaging ${solution.target.name || 'hostile contact'}.` });
      }
    }
  }
};
