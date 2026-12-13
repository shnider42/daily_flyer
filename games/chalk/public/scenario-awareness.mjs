// Random Operations AI knowledge. Nothing in this module is attached to an
// actor, a public snapshot, or a radio message: authority owns the WeakMap.
// A remembered point is a copy of an observation, never a live enemy reference.
import { squadCanSeePoint } from './visibility.mjs';
import { getVehicleProfile, vehicleSeats } from './vehicle-profiles.mjs';
import { vehicleSeatVision } from './vehicle-operation.mjs';

export const SCENARIO_AWARENESS_LIMITS = Object.freeze({
  observers: 64, subjects: 64, scansPerStep: 6, interval: .28,
  visible: 12, contacts: 16, contactSeconds: 14, visibleSeconds: .8,
  reports: 192, reportSeconds: 2.8, squadDelay: .65, squadRange: 680,
  nearbyDelay: 1.2, nearbyRange: 360,
  cues: 5, cueSeconds: 5, soundCell: 192, hearingRange: 760,
  eventsPerScan: 32, eventSeconds: 1.1,
  hazards: 20, hazardCell: 128, hazardRadius: 176,
  hazardHalfLife: 14, hazardSeconds: 45,
});

const L = SCENARIO_AWARENESS_LIMITS;
const stores = new WeakMap();
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const armored = a => a?.kind === 'tank' || a?.kind === 'apc';
const active = a => !!a && a.active !== false && (armored(a) ? !a.wreck && !a.destroyed && finite(a.hp, 1) > 0 : a.alive !== false && !a.downed) && point(a);
const identity = a => String(a.id);
const group = a => a.squadId || (armored(a) ? `${a.faction}:vehicle:${a.id}` : a.independent ? `${a.faction}:field:${Math.floor(finite(a.slot) / 3)}` : `${a.faction}:main`);
const nowOf = s => finite(s?.time);

function hash(value) {
  let n = 2166136261;
  for (const c of String(value)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
function storeFor(s) {
  const now = nowOf(s);
  let db = stores.get(s);
  if (!db || db.world !== s.world || now < db.time - .01) {
    db = { world: s.world, time: now, cursor: 0, records: new Map(), subjects: new Map(), reports: [], reportId: 0 };
    stores.set(s, db);
  }
  return db;
}
function recordFor(db, a, now) {
  const id = identity(a), life = finite(a.life);
  let r = db.records.get(id);
  if (!r || r.life !== life || r.faction !== a.faction || r.group !== group(a)) {
    r = { id, life, faction: a.faction, group: group(a), contacts: new Map(), visible: new Set(),
      cues: new Map(), hazards: new Map(), witnesses: new Map(), cleared: new Map(), eventIds: new Map(), received: new Map(),
      lastReports: new Map(), lastOwnHp: finite(a.hp), nextScan: now + (hash(id) % 7) * .023,
      lastScan: null, hazardReportAt: -Infinity };
    db.records.set(id, r);
  }
  return r;
}

const profiledHull = a => armored(a) && !!getVehicleProfile(a);
function occupiedEyes(s, vehicle) {
  if (!vehicle.operation || !active(vehicle)) return [];
  const roster = [...(s.squad || []), ...(s.allies || [])];
  const occupants = [];
  for (const seat of vehicleSeats(vehicle)) {
    const id = vehicle.crew?.[seat];
    if (id == null || vehicleSeatVision(vehicle, seat)?.blind) continue;
    const actor = roster.find(person => person.id === id && person.alive === true && active(person) &&
      finite(person.hp, 1) > 0 && person.faction === vehicle.faction && person.vehicleId === vehicle.id && person.vehicleSeat === seat);
    if (!actor) continue;
    // A physical crew member supplies the eyes, faction and flash impairment.
    // Hull coordinates stay current even between pose movement and crew sync.
    occupants.push({ id: actor.id, faction: actor.faction, x: vehicle.x, y: vehicle.y,
      angle: seat === 'gunner' ? finite(vehicle.turretAngle, vehicle.angle) : seat === 'spotter' ? finite(vehicle.operation.spotterAngle, vehicle.angle) : finite(vehicle.angle),
      alive: true, active: true, role: actor.role, vehicleId: vehicle.id, vehicleSeat: seat,
      flashStartedAt: actor.flashStartedAt, flashUntil: actor.flashUntil, flashStrength: actor.flashStrength });
  }
  return occupants;
}
function canObserve(s, a) {
  return active(a) && (!profiledHull(a) || occupiedEyes(s, a).length > 0);
}

// Legacy autonomous armor keeps its existing mounted-gunner model. Profiled
// hulls observe only through real, conscious occupants and their actual seats.
function eyes(s, a) {
  if (profiledHull(a)) return occupiedEyes(s, a);
  return armored(a) ? [{ id: a.id, faction: a.faction, x: a.x, y: a.y, angle: finite(a.turretAngle, finite(a.angle)),
    alive: true, active: true, role: 'sniper', observing: true, scopeZoom: 2,
    vehicleId: a.id, vehicleSeat: 'gunner' }] : [a];
}
function sees(s, a, p) {
  if (!active(a) || !point(p)) return false;
  const observers = eyes(s, a);
  if (!observers.length) return false;
  // Deliberately independent of the player's fogOfWar display setting.
  // The shared sight gate handles seat cones, damaged optics and flare range
  // exceptions together; an early range test would incorrectly defeat flares.
  return squadCanSeePoint({ world: s.world, squad: observers, vehicles: s.vehicles || [],
    smokes: s.smokes || [], vehicleRecon:s.vehicleRecon, scenarioState:s.scenarioState, scenarioConfig:s.scenarioConfig, missionIndex: s.missionIndex, time: s.time }, p);
}
function contactFrom(a, now) {
  return { id: a.id, x: a.x, y: a.y, kind: a.kind || a.role || 'rifleman',
    role: armored(a) ? null : a.role || a.kind || 'rifleman', vehicle: armored(a),
    ...(armored(a) ? { angle: finite(a.angle) } : {}),
    lastSeenAt: now, confidence: 1, uncertainty: 0, source: 'sight' };
}
function agedContact(c, now) {
  const age = Math.max(0, now - c.lastSeenAt);
  return { ...c, confidence: clamp(c.confidence * (1 - age / L.contactSeconds), 0, 1),
    uncertainty: Math.min(360, c.uncertainty + age * 26) };
}
function boundMap(map, maximum, rank) {
  while (map.size > maximum) {
    let remove, lowest = Infinity;
    for (const [key, value] of map) { const score = rank(value); if (score < lowest) { lowest = score; remove = key; } }
    map.delete(remove);
  }
}
function prune(r, now) {
  for (const [id, c] of r.contacts) if (now - c.lastSeenAt >= L.contactSeconds) { r.contacts.delete(id); r.visible.delete(id); }
  for (const [id, cue] of r.cues) if (now - cue.lastHeardAt >= L.cueSeconds) r.cues.delete(id);
  for (const [id, h] of r.hazards) if (now - h.observedAt >= L.hazardSeconds || hazardWeight(h, now) < .025) r.hazards.delete(id);
  for (const [id, time] of r.eventIds) if (now - time > 3) r.eventIds.delete(id);
  for (const [id, time] of r.received) if (now - time > L.reportSeconds + .1) r.received.delete(id);
  for (const [id, witness] of r.witnesses) if (now - witness.at > 2) r.witnesses.delete(id);
  for (const [id, time] of r.cleared) if (now - time > L.contactSeconds) r.cleared.delete(id);
  for (const [id, time] of r.lastReports) if (now - time > L.contactSeconds) r.lastReports.delete(id);
}
function hazardWeight(h, now) { return h.weight * 2 ** (-Math.max(0, now - h.observedAt) / L.hazardHalfLife); }
function addHazard(r, p, amount, now) {
  const cx = Math.floor(p.x / L.hazardCell), cy = Math.floor(p.y / L.hazardCell), key = `${cx}:${cy}`;
  const previous = r.hazards.get(key);
  const h = { x: (cx + .5) * L.hazardCell, y: (cy + .5) * L.hazardCell,
    weight: clamp((previous ? hazardWeight(previous, now) : 0) + amount, 0, 3), observedAt: now };
  r.hazards.set(key, h);
  boundMap(r.hazards, L.hazards, value => hazardWeight(value, now));
  return h;
}
function queueReport(db, a, r, kind, value, now) {
  if (kind === 'contact') {
    if (now - (r.lastReports.get(String(value.id)) ?? -Infinity) < .85) return;
    r.lastReports.set(String(value.id), now);
  } else {
    if (now - r.hazardReportAt < .9) return;
    r.hazardReportAt = now;
  }
  db.reports.push({ id: ++db.reportId, from: identity(a), faction: a.faction, group: r.group,
    x: a.x, y: a.y, at: now, kind, value: { ...value } });
  if (db.reports.length > L.reports) db.reports.splice(0, db.reports.length - L.reports);
}
function receiveReports(db, a, r, now) {
  for (const report of db.reports) {
    if (report.from === r.id || report.faction !== a.faction || r.received.has(report.id)) continue;
    const sameSquad = report.group === r.group;
    if (now - report.at < (sameSquad ? L.squadDelay : L.nearbyDelay) ||
      distance(a, report) > (sameSquad ? L.squadRange : L.nearbyRange)) continue;
    r.received.set(report.id, report.at);
    if (report.kind === 'contact') {
      const c = report.value, id = String(c.id), previous = r.contacts.get(id);
      if (now - c.lastSeenAt >= L.contactSeconds || previous && previous.lastSeenAt >= c.lastSeenAt ||
        (r.cleared.get(id) ?? -Infinity) >= c.lastSeenAt) continue;
      r.contacts.set(id, { ...c, confidence: c.confidence * .78, uncertainty: Math.max(24, c.uncertainty), source: 'shared' });
    } else {
      // A delayed report carries its old observation time, never a fresh lease.
      const h = report.value, key = `${Math.floor(h.x / L.hazardCell)}:${Math.floor(h.y / L.hazardCell)}`;
      const old = r.hazards.get(key), weight = hazardWeight(h, now) * .65;
      if (now - h.observedAt < L.hazardSeconds && (!old || hazardWeight(old, now) < weight)) r.hazards.set(key, { ...h, weight: h.weight * .65 });
    }
  }
  boundMap(r.contacts, L.contacts, c => c.lastSeenAt);
  boundMap(r.hazards, L.hazards, h => hazardWeight(h, now));
  boundMap(r.received, L.reports, time => time);
}

function hearAndObserveEvents(s, db, a, r, now) {
  const events = (s.soundEvents || []).slice(-L.eventsPerScan);
  for (const event of events) {
    const at = finite(event.sourceTime, finite(event.time, -Infinity));
    const eventId = event.id ?? `${event.type}:${at}:${event.x}:${event.y}`;
    if (!point(event) || at > now + .01 || now - at > L.eventSeconds || r.eventIds.has(eventId)) continue;
    if (!['shot', 'grenade_launch', 'explosion', 'victim_hit','vehicle_engine','tank_damage'].includes(event.type)) continue;
    const radius = event.type === 'explosion' ? 1000 : event.type==='vehicle_engine'?560:L.hearingRange;
    if (distance(a, event) > radius) continue;
    r.eventIds.set(eventId, at);
    // A squad knows its own firing. Unknown fire never reveals its owner, role,
    // weapon, allegiance, target, or exact origin through a sound cue.
    if ((event.type === 'shot' || event.type === 'grenade_launch' || event.type === 'vehicle_engine' || event.type === 'tank_damage') &&
      (event.faction === a.faction || String(event.actorId) === r.id)) continue;
    if (sees(s, a, event)) {
      const amount = event.type === 'victim_hit' ? .6 : event.type === 'explosion' ? .5 : .2;
      const h = addHazard(r, event, amount, now);
      queueReport(db, a, r, 'hazard', h, now);
    } else if (event.type !== 'victim_hit') {
      const cellX = Math.floor(event.x / L.soundCell), cellY = Math.floor(event.y / L.soundCell), key = `${cellX}:${cellY}`;
      r.cues.set(key, { x: (cellX + .5) * L.soundCell, y: (cellY + .5) * L.soundCell,
        lastHeardAt: at, confidence: .45, uncertainty: L.soundCell / Math.SQRT2, source: 'sound' });
      boundMap(r.cues, L.cues, cue => cue.lastHeardAt);
    }
  }
  boundMap(r.eventIds, 96, time => time);
}

function scan(s, db, a, r, now) {
  prune(r, now);
  receiveReports(db, a, r, now);
  r.visible.clear();
  const seen = [];
  for (const other of db.subjects.values()) {
    if (other.id === a.id || other.active === false || !point(other) || other.vehicleId != null && !armored(other)) continue;
    // Check sight BEFORE reading casualty state. A hidden death or respawn
    // cannot clear a remembered contact or create an unseen hazard.
    if (!sees(s, a, other)) continue;
    const id = identity(other), alive = active(other), prior = r.witnesses.get(id);
    if (prior?.alive && !alive && now - prior.at <= 1.2) {
      const h = addHazard(r, other, .9, now);
      queueReport(db, a, r, 'hazard', h, now);
    }
    r.witnesses.set(id, { alive, at: now });
    if (other.faction === a.faction) continue;
    if (!alive) { r.contacts.delete(id); r.cleared.set(id, now); continue; }
    r.cleared.delete(id);
    seen.push(contactFrom(other, now));
  }
  seen.sort((aContact, bContact) => distance(a, aContact) - distance(a, bContact));
  for (const c of seen.slice(0, L.visible)) { const id = String(c.id); r.contacts.set(id, c); r.visible.add(id); }
  // Two local reports per observation keep large battles from broadcasting
  // an unbounded faction-wide contact list.
  for (const c of seen.slice(0, 2)) queueReport(db, a, r, 'contact', c, now);
  const hp = finite(a.hp);
  if (hp < r.lastOwnHp) {
    const h = addHazard(r, a, clamp((r.lastOwnHp - hp) / 80, .18, .85), now);
    queueReport(db, a, r, 'hazard', h, now);
  }
  r.lastOwnHp = hp;
  hearAndObserveEvents(s, db, a, r, now);
  boundMap(r.contacts, L.contacts, c => c.lastSeenAt);
  boundMap(r.cleared, L.contacts, time => time);
  boundMap(r.witnesses, L.subjects, witness => witness.at);
  r.lastScan = now;
  r.nextScan = now + L.interval + (hash(`${r.id}:${Math.floor(now * 3)}`) % 5) * .011;
}

/** One authority call per simulation tick, before AI decisions. The rotating
 * budget and deterministic offsets spread expensive sight rays across frames. */
export function updateScenarioPerception(s, _dt = 1 / 30) {
  const db = storeFor(s), now = nowOf(s);
  db.time = now;
  const subjects = [...(s.squad || []), ...(s.allies || []), ...(s.vehicles || [])].slice(0, L.subjects);
  db.subjects = new Map(subjects.map(a => [identity(a), a]));
  const observers = subjects.filter(a => canObserve(s, a) && (a.faction === 'blue' || a.faction === 'red')).slice(0, L.observers);
  const ids = new Set(observers.map(identity));
  for (const id of db.records.keys()) if (!ids.has(id)) db.records.delete(id);
  db.reports = db.reports.filter(report => now - report.at <= L.reportSeconds &&
    (!profiledHull(db.subjects.get(report.from)) || ids.has(report.from)));
  for (const a of observers) recordFor(db, a, now);
  let sampled = 0, visited = 0;
  while (visited < observers.length && sampled < L.scansPerStep) {
    const a = observers[db.cursor % observers.length];
    db.cursor = (db.cursor + 1) % observers.length; visited++;
    const r = recordFor(db, a, now);
    if (now + .00001 < r.nextScan) continue;
    scan(s, db, a, r, now); sampled++;
  }
  return { sampled, observers: observers.length };
}

/** Immediate firing gate. Live enemy state is used only to test present sight;
 * it never updates the returned point or cancels an unseen remembered contact.
 * Fresh smoke, moving hulls, and geometryRevision changes therefore need no
 * stale line-of-sight cache invalidation. */
export function scenarioContactVisible(s, a, contact) {
  if (!contact || !canObserve(s, a)) return false;
  const db = storeFor(s), r = recordFor(db, a, nowOf(s)), id = String(contact.id);
  if (!r.visible.has(id) || nowOf(s) - finite(contact.lastSeenAt, -Infinity) > L.visibleSeconds) return false;
  const actual = db.subjects.get(id);
  return !!actual && actual.faction !== a.faction && sees(s, a, actual) && active(actual) &&
    (actual.vehicleId == null || armored(actual));
}

function hazardView(r, now) {
  return [...r.hazards.values()].filter(h => now - h.observedAt < L.hazardSeconds && hazardWeight(h, now) >= .025)
    .map(h => ({ x: h.x, y: h.y, radius: L.hazardRadius, weight: hazardWeight(h, now),
      lastObservedAt: h.observedAt, expiresAt: h.observedAt + L.hazardSeconds }));
}

/** Sanitized observations only. Mutating a returned record cannot change what
 * another soldier knows. Reports and sounds never qualify as visible targets. */
export function scenarioPerception(s, a) {
  const empty = { visible: [], target: null, remembered: [], threat: null, hazards: [], updatedAt: null };
  if (!canObserve(s, a)) return empty;
  const db = storeFor(s), now = nowOf(s), r = recordFor(db, a, now);
  const visible = [], remembered = [];
  for (const c of r.contacts.values()) {
    if (now - c.lastSeenAt >= L.contactSeconds) continue;
    if (r.visible.has(String(c.id)) && scenarioContactVisible(s, a, c)) visible.push({ ...c });
    else remembered.push(agedContact(c, now));
  }
  visible.sort((x, y) => distance(a, x) - distance(a, y));
  remembered.sort((x, y) => y.confidence - x.confidence || distance(a, x) - distance(a, y));
  const cues = [...r.cues.values()].filter(cue => now - cue.lastHeardAt < L.cueSeconds).map(cue => ({ ...cue,
    confidence: cue.confidence * Math.max(0, 1 - (now - cue.lastHeardAt) / L.cueSeconds),
    uncertainty: cue.uncertainty + Math.max(0, now - cue.lastHeardAt) * 20 }));
  cues.sort((x, y) => y.confidence / (1 + distance(a, y) / 400) - x.confidence / (1 + distance(a, x) / 400));
  return { visible, target: visible[0] ? { ...visible[0] } : null, remembered,
    threat: cues[0] || null, hazards: hazardView(r, now), updatedAt: r.lastScan };
}

/** Modest route penalty from witnessed events, not a global enemy heatmap. */
export function scenarioDangerAt(s, a, p) {
  if (!canObserve(s, a) || !point(p)) return 0;
  const now = nowOf(s), r = recordFor(storeFor(s), a, now);
  let danger = 0;
  // Cover scoring can ask about several candidates. Avoid materializing a
  // hazard-view array for every candidate in that inner loop.
  for (const h of r.hazards.values()) {
    if (now - h.observedAt >= L.hazardSeconds) continue;
    const weight = hazardWeight(h, now);
    if (weight < .025) continue;
    const influence = Math.max(0, 1 - distance(p, h) / L.hazardRadius);
    danger += weight * influence * influence;
  }
  return Math.min(3, danger);
}

/** New lives reset automatically. A controller reconnect on the same living
 * soldier preserves that soldier's knowledge; callers may explicitly reset it. */
export function resetScenarioPerception(s, actorId) {
  if (actorId == null) { stores.delete(s); return; }
  const db = stores.get(s);
  if (!db) return;
  db.records.delete(String(actorId));
  db.reports = db.reports.filter(report => report.from !== String(actorId));
}
