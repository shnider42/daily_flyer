/** Physical, resource-backed damage work by the people actually aboard a hull. */
import { cabinLayout, isCabinWalkable, nearestCabinPoint } from './interior-layouts.mjs';
import { DAMAGE_CONTROL_ACTIONS, repairDamageSection } from './interior-damage.mjs';

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const living = member => member && finite(member.health) > 0 && member.status !== 'dead' && !member.dead;
const capable = member => living(member) && !member.compromised && !member.down && !member.incapacitated && !['incapacitated', 'unconscious', 'captured', 'missing', 'released', 'reserve', 'ashore'].includes(member.status);
const engineer = member => capable(member) && (member.serviceCrew ? member.department === 'Engineering' : member.role === 'engineer');
const layouts = new Map(), routes = new WeakMap(), runtimes = new WeakMap(), normalizedJobs = new WeakMap();
const verbs = { suppress: 'Suppressing fire', patch: 'Patching breach', repair: 'Repairing compartment' };
const nouns = { suppress: 'fire', patch: 'breach', repair: 'compartment damage' };
const priorities = { suppress: 3, patch: 2, repair: 1 };
export const CREW_DAMAGE_CONTROL_RULES = Object.freeze({
  speed: 44, scanInterval: .75, reportInterval: 4,
  workSeconds: Object.freeze({ suppress: 3, patch: 4, repair: 5 })
});

function layoutFor(ship) {
  const key = ship?.classId || 'sparrow';
  if (!layouts.has(key)) layouts.set(key, cabinLayout(key));
  return layouts.get(key);
}

/** Only an absent/invalid legacy pose is initialized; valid deck coordinates stay put. */
export function initializeCrewPosition(member, ship, index = 0) {
  if (!member || !ship) return member;
  const layout = layoutFor(ship);
  if (Number.isFinite(member.x) && Number.isFinite(member.y) && isCabinWalkable(layout, member.x, member.y, 6)) return member;
  const fallback = layout.crewSpawns[Math.max(0, Math.floor(finite(index))) % layout.crewSpawns.length] || layout.spawn;
  const point = nearestCabinPoint(layout, finite(member.x, fallback.x), finite(member.y, fallback.y), 6);
  Object.assign(member, point); routes.delete(member); return member;
}

function openWorkPath(layout, from, to) {
  const steps = Math.ceil(distance(from, to) / 6);
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    const x = Math.floor((from.x + (to.x - from.x) * t) / layout.tile), y = Math.floor((from.y + (to.y - from.y) * t) / layout.tile);
    if (x < 0 || y < 0 || x >= layout.cols || y >= layout.rows || !layout.floor[y * layout.cols + x]) return false;
  }
  return true;
}
const reached = (layout, member, target, range) => distance(member, target) <= range + .001 && openWorkPath(layout, member, target);

function findRoute(layout, from, destination, range) {
  const start = Math.floor(from.y / layout.tile) * layout.cols + Math.floor(from.x / layout.tile);
  if (start < 0 || start >= layout.walkable.length || !layout.walkable[start]) return null;
  const previous = new Int32Array(layout.walkable.length).fill(-1), queue = new Int32Array(layout.walkable.length);
  previous[start] = start; queue[0] = start; let length = 1, goal = -1;
  for (let cursor = 0; cursor < length; cursor++) {
    const cell = queue[cursor], x = cell % layout.cols, y = Math.floor(cell / layout.cols);
    const point = { x: (x + .5) * layout.tile, y: (y + .5) * layout.tile };
    if (reached(layout, point, destination, range)) { goal = cell; break; }
    for (const next of [x > 0 ? cell - 1 : -1, x + 1 < layout.cols ? cell + 1 : -1, y > 0 ? cell - layout.cols : -1, y + 1 < layout.rows ? cell + layout.cols : -1]) {
      if (next < 0 || previous[next] !== -1 || !layout.walkable[next]) continue;
      const candidate = { x: (next % layout.cols + .5) * layout.tile, y: (Math.floor(next / layout.cols) + .5) * layout.tile };
      if (!isCabinWalkable(layout, candidate.x, candidate.y, 6)) continue;
      previous[next] = cell; queue[length++] = next;
    }
  }
  if (goal < 0) return null;
  const path = [];
  for (let cell = goal; ; cell = previous[cell]) {
    path.push({ x: (cell % layout.cols + .5) * layout.tile, y: (Math.floor(cell / layout.cols) + .5) * layout.tile });
    if (cell === start) break;
  }
  return path.reverse();
}

/** Shared by crew jobs. Routes are transient, and survive ordinary animation ticks. */
export function moveCrewMember(member, ship, destination, delta, { range = 24, speed = CREW_DAMAGE_CONTROL_RULES.speed } = {}) {
  if (!member || !ship || !destination || !Number.isFinite(destination.x) || !Number.isFinite(destination.y)) return false;
  initializeCrewPosition(member, ship);
  const layout = layoutFor(ship), reach = clamp(finite(range, 24), .01, 100), dt = clamp(finite(delta), 0, 1);
  member.moving = false;
  const key = `${ship.id}:${layout.shipClass}:${layout.revision || 1}:${destination.x}:${destination.y}:${reach}`;
  let route = routes.get(member);
  if (!route || route.key !== key || distance(member, route.last) > .01) {
    route = { key, path: null, index: 0, last: { x: member.x, y: member.y }, status: 'traveling' };
    if (reached(layout, member, destination, reach)) route.status = 'arrived';
    else { route.path = findRoute(layout, member, destination, reach); if (!route.path) route.status = 'blocked'; }
    routes.set(member, route);
  }
  if (reached(layout, member, destination, reach)) { route.status = 'arrived'; return true; }
  if (route.status === 'blocked' || !dt) return false;
  let remaining = clamp(finite(speed, 44), 0, 100) * dt;
  const old = { x: member.x, y: member.y };
  while (remaining > .0001 && route.index < (route.path?.length || 0)) {
    const point = route.path[route.index], d = distance(member, point);
    if (d < .001) { route.index++; continue; }
    // Short steps preserve the body's collision radius at turns and doorways.
    const step = Math.min(d, remaining, 4), x = member.x + (point.x - member.x) * step / d, y = member.y + (point.y - member.y) * step / d;
    if (!isCabinWalkable(layout, x, y, 6)) { route.status = 'blocked'; break; }
    member.x = x; member.y = y; remaining -= step;
    if (reached(layout, member, destination, reach)) { route.status = 'arrived'; break; }
  }
  member.moving = distance(old, member) > .01;
  if (member.moving) member.facing = Math.abs(member.x - old.x) > Math.abs(member.y - old.y) ? member.x > old.x ? 'right' : 'left' : member.y > old.y ? 'down' : 'up';
  route.last = { x: member.x, y: member.y };
  if (reached(layout, member, destination, reach)) { route.status = 'arrived'; return true; }
  if (route.index >= (route.path?.length || 0)) route.status = 'blocked';
  return false;
}

export const crewMovementStatus = member => routes.get(member)?.status || 'idle';

function scope(game, context) {
  const state = game?.state || {};
  return { state, ship: context.ship || state.ship, crew: context.crew || state.crew || [], cargo: context.cargo || state.cargo || {},
    contract: context.contract === undefined ? state.npcContract : context.contract };
}
function pausedReason(game, context, { state, ship, contract }) {
  if (!ship || context.present === false) return 'Crew not aboard';
  if (ship.unowned) return 'No working ship';
  if (ship.destroyed || finite(ship.hull, finite(ship.hp, 1)) <= 0) return 'Ship disabled';
  if (ship.impoundedBy || ship.impounded) return 'Ship impounded';
  if (state.boarding?.phase === 'active' && !context.defending || game._navyCrewInCombat) return 'Boarding action';
  if (state.boarding?.kind === 'assault' || state.interior?.kind === 'enemy' && ship.id === state.ship?.id) return 'Crew on another deck';
  if (ship.dockedAt || contract?.active && contract.vesselId === ship.id && contract.dockedAt) return 'Ship docked';
  if (context.enabled === false) return 'Engineering standing by';
  if (contract?.active && contract.vesselId === ship.id && (!contract.navy || contract.navy.training)) return 'Training work reserved';
  return null;
}
function activeSections(ship) {
  return (Array.isArray(ship?.damageControl?.sections) ? ship.damageControl.sections : []).filter(section => section && typeof section.id === 'string' && Number.isFinite(section.x) && Number.isFinite(section.y));
}
function actionFor(section) {
  if (finite(section.fire) > .1) return 'suppress';
  if (finite(section.breach) > .1) return 'patch';
  if (finite(section.damage) > 1) return 'repair';
  return null;
}
function jobFor(member, ship) {
  const value = member.damageControlJob;
  if (!value || typeof value !== 'object' || value.vesselId !== ship.id || !Object.hasOwn(DAMAGE_CONTROL_ACTIONS, value.action) || typeof value.sectionId !== 'string') return null;
  if (normalizedJobs.get(member) === value) return value;
  const job = { version: 1, vesselId: ship.id, sectionId: value.sectionId.slice(0, 96), action: value.action,
    phase: ['traveling', 'working', 'supplies', 'blocked', 'paused'].includes(value.phase) ? value.phase : 'traveling',
    progress: clamp(finite(value.progress), 0, CREW_DAMAGE_CONTROL_RULES.workSeconds[value.action]),
    notice: typeof value.notice === 'string' ? value.notice.slice(0, 80) : '', reason: typeof value.reason === 'string' ? value.reason.slice(0, 120) : '' };
  member.damageControlJob = job; normalizedJobs.set(member, job); return job;
}
function release(member) {
  if (!member.damageControlJob) return;
  delete member.damageControlJob; normalizedJobs.delete(member); routes.delete(member); member.moving = false;
  if (member.serviceCrew && member.serviceWatch) member.serviceWatch.interrupted = true;
  if (member.life?.duty === 'damage-control') { delete member.life; member.activity = 'Damage control complete'; }
}
function runtimeFor(ship) {
  let runtime = runtimes.get(ship);
  if (!runtime) { runtime = { clock: 0, nextScan: 0, serial: -1, lastReport: -Infinity }; runtimes.set(ship, runtime); }
  return runtime;
}
function reportChange(game, context, runtime, member, job, kind, text) {
  if (job.notice === kind) return;
  job.notice = kind;
  if (runtime.clock - runtime.lastReport < CREW_DAMAGE_CONTROL_RULES.reportInterval) return;
  runtime.lastReport = runtime.clock;
  const event = { vesselId: job.vesselId, crewId: member.id, sectionId: job.sectionId, action: job.action, phase: job.phase, text };
  if (typeof context.report === 'function') context.report(event);
  else game._event?.('crew-damage-control', event);
}
function describe(member, job, section) {
  const place = section?.name || section?.id || 'damaged compartment';
  const text = job.phase === 'working' ? `${verbs[job.action]} · ${place}` : job.phase === 'traveling' ? `Responding to ${nouns[job.action]} · ${place}` : job.reason || `Damage control · ${place}`;
  member.activity = text;
  member.life = { activity: member.moving ? 'walking' : job.phase === 'working' ? 'working' : 'waiting', label: text, item: 'tool', carrying: member.moving ? 'tool' : null, duty: 'damage-control' };
  if (member.serviceCrew) member.greeting = text;
  return text;
}
function publishPositions(game, ship, crew) {
  const layout = layoutFor(ship);
  game._damageCrewPositions = crew.filter(living).map(member => {
    const index = crew.indexOf(member), fallback = layout.crewSpawns[index % layout.crewSpawns.length] || layout.spawn;
    return { crewId: member.id, x: finite(member.x, fallback.x), y: finite(member.y, fallback.y) };
  });
}

/** Call once per canonical vessel, after routine crew movement and before hazards. */
export function stepCrewDamageControl(game, delta, context = {}) {
  const resolved = scope(game, context), { ship, crew, cargo } = resolved;
  if (!ship || !Array.isArray(crew)) return;
  const dt = clamp(finite(delta), 0, .1), runtime = runtimeFor(ship), reason = pausedReason(game, context, resolved);
  runtime.clock += dt;
  for (const member of crew) if (member.damageControlJob && (!engineer(member) || member.damageControlJob.vesselId !== ship.id)) release(member);
  if (reason) {
    for (const member of crew) {
      const job = jobFor(member, ship); if (!job) continue;
      job.phase = 'paused'; job.reason = reason; member.moving = false;
      describe(member, job, activeSections(ship).find(section => section.id === job.sectionId));
    }
    // Boarding owns its own moving actors, whose coordinates must not be overwritten.
    if (context.present !== false && reason !== 'Boarding action' && reason !== 'Crew on another deck') publishPositions(game, ship, crew);
    return;
  }
  const sections = activeSections(ship), engineers = crew.filter(engineer);
  if (!dt) { publishPositions(game, ship, crew); return; }
  for (const member of engineers) {
    if ((!Number.isFinite(member.x) || !Number.isFinite(member.y)) && game._damageCrewPositions) {
      const displayed = game._damageCrewPositions.find(actor => actor.crewId === member.id);
      if (displayed) { member.x = displayed.x; member.y = displayed.y; }
    }
    initializeCrewPosition(member, ship, crew.indexOf(member));
    const job = jobFor(member, ship), section = sections.find(section => section.id === job?.sectionId);
    if (member.damageControlJob && (!job || !section || actionFor(section) !== job.action)) { release(member); runtime.nextScan = 0; }
  }
  if (runtime.clock >= runtime.nextScan || runtime.serial !== finite(ship.damageControl?.serial)) {
    runtime.nextScan = runtime.clock + CREW_DAMAGE_CONTROL_RULES.scanInterval; runtime.serial = finite(ship.damageControl?.serial);
    const candidates = sections.map(section => ({ section, action: actionFor(section) })).filter(value => value.action);
    const reserved = new Set();
    // Preserve ongoing work unless a more urgent hazard needs the same hands.
    for (const member of engineers) {
      const job = jobFor(member, ship); if (!job) continue;
      if (reserved.has(job.sectionId)) release(member); else reserved.add(job.sectionId);
    }
    for (const member of engineers) {
      let job = jobFor(member, ship);
      const best = candidates.filter(value => !reserved.has(value.section.id)).sort((a, b) => priorities[b.action] - priorities[a.action] || finite(b.section[DAMAGE_CONTROL_ACTIONS[b.action].field]) - finite(a.section[DAMAGE_CONTROL_ACTIONS[a.action].field]) || distance(member, a.section) - distance(member, b.section))[0];
      if (!best || job && priorities[job.action] >= priorities[best.action]) continue;
      if (job) { reserved.delete(job.sectionId); release(member); }
      job = { version: 1, vesselId: ship.id, sectionId: best.section.id, action: best.action, phase: 'traveling', progress: 0, notice: '', reason: '' };
      member.damageControlJob = job; normalizedJobs.set(member, job); reserved.add(best.section.id);
      reportChange(game, context, runtime, member, job, 'assigned', `${member.name || 'Engineering'}: responding to ${nouns[job.action]} in ${best.section.name || best.section.id}.`);
    }
  }
  for (const member of engineers) {
    const job = jobFor(member, ship), section = sections.find(section => section.id === job?.sectionId);
    if (!job || !section) continue;
    if (context.released?.has(member.id)) {
      job.phase = 'paused'; job.reason = 'Defending the compartment'; member.moving = false;
      describe(member, job, section); continue;
    }
    const spec = DAMAGE_CONTROL_ACTIONS[job.action];
    // An engineer defending the deck while out of supplies must not turn
    // back toward a stalled job every other frame.
    if (context.defending && job.phase === 'supplies' && (finite(ship.energy) < spec.energy || finite(cargo.ore) < spec.ore)) continue;
    if (!moveCrewMember(member, ship, section, dt, { range: spec.range })) {
      job.phase = crewMovementStatus(member) === 'blocked' ? 'blocked' : 'traveling';
      job.reason = job.phase === 'blocked' ? 'No walkable route to the compartment' : '';
      describe(member, job, section); continue;
    }
    const missing = finite(ship.energy) < spec.energy ? 'reactor charge' : finite(cargo.ore) < spec.ore ? 'repair ore' : null;
    if (missing) {
      job.phase = 'supplies'; job.reason = `Waiting for ${missing}`;
      describe(member, job, section);
      reportChange(game, context, runtime, member, job, `supplies:${missing}`, `${member.name || 'Engineering'}: ${job.reason.toLowerCase()} at ${section.name || section.id}.`);
      continue;
    }
    job.phase = 'working'; job.reason = ''; job.progress = Math.min(CREW_DAMAGE_CONTROL_RULES.workSeconds[job.action], job.progress + dt);
    describe(member, job, section);
    if (job.progress + 1e-6 < CREW_DAMAGE_CONTROL_RULES.workSeconds[job.action]) continue;
    // Validate again at completion: another worker or the player may have acted.
    if (actionFor(section) !== job.action || !reached(layoutFor(ship), member, section, spec.range)) { release(member); runtime.nextScan = 0; continue; }
    if (!repairDamageSection(ship, section.id, job.action)) { release(member); continue; }
    ship.energy -= spec.energy;
    if (spec.ore) cargo.ore -= spec.ore;
    job.progress = 0; runtime.nextScan = 0;
    const current = activeSections(ship).find(value => value.id === section.id) || section;
    if (finite(current[spec.field]) <= (job.action === 'repair' ? 1 : .1)) {
      const result = { suppress: 'Fire suppressed', patch: 'Breach patched', repair: 'Compartment repaired' }[job.action];
      reportChange(game, context, runtime, member, job, 'complete', `${member.name || 'Engineering'}: ${result.toLowerCase()} · ${current.name || current.id}.`);
      release(member);
    }
  }
  publishPositions(game, ship, crew);
}

/** Read-only UI view: no routing, assignment, resource use or implicit repairs. */
export function crewDamageControlStatus(game, context = {}) {
  const resolved = scope(game, context), { ship, crew } = resolved, reason = pausedReason(game, context, resolved), sections = activeSections(ship);
  const members = (Array.isArray(crew) ? crew : []).filter(engineer).map(member => {
    const job = member.damageControlJob?.vesselId === ship?.id ? member.damageControlJob : null, section = sections.find(value => value.id === job?.sectionId);
    const phase = reason ? 'paused' : job?.phase || 'ready';
    return { id: member.id, crewId: member.id, name: member.name, phase, status: phase, action: job?.action || null,
      sectionId: section?.id || null, sectionName: section?.name || null, progress: finite(job?.progress), duration: CREW_DAMAGE_CONTROL_RULES.workSeconds[job?.action] || 0,
      text: reason || (job ? member.activity || `${verbs[job.action]} · ${section?.name || 'compartment'}` : 'Ready for damage control') };
  });
  const active = members.filter(member => ['working', 'traveling', 'supplies', 'blocked'].includes(member.phase));
  const status = reason || (!members.length ? 'No engineer aboard' : active.some(member => member.phase === 'working') ? 'Damage control in progress' : active.some(member => member.phase === 'traveling') ? 'Engineering responding' : active.some(member => member.phase === 'supplies') ? 'Repair supplies needed' : active.some(member => member.phase === 'blocked') ? 'Damage-control route blocked' : 'Engineering ready');
  return { status, availableCount: members.length, activeCount: active.length, pendingCount: sections.filter(section => actionFor(section)).length, crew: members };
}
