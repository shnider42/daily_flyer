// A local observer may inhabit one real, unarmed civilian. Ownership and
// orders remain with the computer teams; losing this life never ends a match.
import { getMovementSolids } from './building-geometry.mjs';
import { pointBlockedByVehicle } from './armored-vehicles.mjs';
import { squadCanSeePoint } from './visibility.mjs';
import { acousticHearingRange } from './acoustics.mjs';
import { tankAudioProfile } from './tank-audio.mjs';

const controls = new WeakMap(), sightStates = new WeakMap();
const idle = Object.freeze({ moveX: 0, moveY: 0, sprint: false });
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const point = a => Number.isFinite(a?.x) && Number.isFinite(a?.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fighters = s => [...(s.squad || []), ...(s.allies || [])];

function eligible(s) {
  return !!s?.scenario && s.scenarioConfig?.playMode === 'spectate' &&
    s.scenarioConfig?.observerMode === 'civilian' && Array.isArray(s.civilians) &&
    !!s.teams?.blue && !!s.teams?.red && !!s.spawns && Number.isFinite(s.nextId) &&
    !(s.humanIds?.length) && !(s.reservedHumanIds?.length) &&
    !fighters(s).some(a => a.human);
}

function freePoint(s, p, solids, radius = 11) {
  return point(p) && p.x >= radius && p.y >= radius &&
    p.x <= s.world.width - radius && p.y <= s.world.height - radius &&
    !solids.some(w => p.x >= w.x - radius && p.x <= w.x + (w.w ?? w.width) + radius &&
      p.y >= w.y - radius && p.y <= w.y + (w.h ?? w.height) + radius) &&
    !pointBlockedByVehicle(s, p.x, p.y, radius);
}

function civilianSpawn(s) {
  const solids = getMovementSolids(s.world), roster = fighters(s),
    start = { x: s.world.width * .5 + ((s.seed >>> 0) % 7 - 3) * 24, y: s.world.height * .68 },
    safe = p => freePoint(s, p, solids) && !roster.some(a => a.alive && distance(a, p) < 80) &&
      [[28, 0], [-28, 0], [0, 28], [0, -28]].some(([dx, dy]) => freePoint(s, { x: p.x + dx, y: p.y + dy }, solids));
  if (safe(start)) return start;
  // Bounded, deterministic placement uses no combat random numbers. Generated
  // districts have connected roads/doorways; the exit probe avoids tiny gaps.
  for (let ring = 1; ring <= 28; ring++) for (let i = 0; i < ring * 8; i++) {
    const angle = i / (ring * 8) * Math.PI * 2,
      p = { x: start.x + Math.cos(angle) * ring * 28, y: start.y + Math.sin(angle) * ring * 28 };
    if (safe(p)) return p;
  }
  return null;
}

/** Call once for a local computers-only source. Calling again cannot grant a
 * second life, claim a soldier, or reset the simulation's random stream. */
export function initializeScenarioCivilianObserver(s) {
  if (!eligible(s)) return null;
  if (controls.has(s)) return getScenarioCivilianObserver(s);
  if (s.status !== 'playing') return null;
  const center = { x: s.world.width / 2, y: s.world.height * .68 };
  let actor = s.civilians.filter(a => a.alive && a.active !== false && !a.downed && point(a))
    .sort((a, b) => distance(a, center) - distance(b, center) || a.id - b.id)[0];
  if (!actor) {
    const p = civilianSpawn(s);
    if (!p) { controls.set(s, { actorId: null, ended: true, input: idle }); return null; }
    actor = { id: ++s.nextId, name: 'Civilian', team: 'civilian', kind: 'civilian',
      ...p, home: { ...p }, shelter: { ...p }, path: [], pathTimer: 0,
      angle: -Math.PI / 2, radius: 11, hp: 45, maxHp: 45,
      alive: true, active: true, downed: false, moving: false, panic: 0, visible: true };
    s.civilians.push(actor);
  }
  actor.civilianObserver = true;
  actor.path = []; actor.pathTimer = 0; actor.moving = false;
  actor.bleed = finite(actor.bleed); actor.suppression = finite(actor.suppression);
  controls.set(s, { actorId: actor.id, ended: false, input: idle });
  return actor;
}

/** The living body remains the listener while downed. A real death, removal or
 * ownership change ends this one observer life permanently. */
export function getScenarioCivilianObserver(s) {
  const control = s && controls.get(s);
  if (!control || control.ended) return null;
  const actor = eligible(s) && s.civilians.find(a => a.id === control.actorId);
  if (!actor?.alive || actor.active === false) { control.ended = true; control.input = idle; return null; }
  return actor;
}

/** No fire, interaction, camera aim, inventory or command input crosses this
 * boundary. Each fixed simulation step consumes one bounded movement sample. */
export function setScenarioCivilianInput(s, input = {}) {
  const actor = getScenarioCivilianObserver(s);
  if (!actor || s.status !== 'playing') return false;
  let moveX = clamp(finite(input?.moveX), -1, 1), moveY = clamp(finite(input?.moveY), -1, 1);
  const length = Math.hypot(moveX, moveY);
  if (length > 1) { moveX /= length; moveY /= length; }
  controls.get(s).input = { moveX, moveY, sprint: input?.sprint === true };
  return true;
}

/** Internal scenario-combat hook: reuse its swept collision movement. The
 * native civilian stays in civilian collision/casualty arrays, never a squad. */
export function updateScenarioCivilianControl(s, actor, dt, move) {
  const control = controls.get(s);
  if (!control || control.actorId !== actor.id || getScenarioCivilianObserver(s) !== actor) return false;
  const input = control.input; control.input = idle;
  actor.suppression = Math.max(0, finite(actor.suppression) - Math.max(0, finite(dt)) * .18);
  if (actor.downed || actor.draggedById != null || s.status !== 'playing') { actor.moving = false; return true; }
  if (input.moveX || input.moveY) actor.angle = Math.atan2(input.moveY, input.moveX);
  move(s, actor, input, dt);
  return true;
}

/** Shared presentation physics for projection and renderer. A conscious,
 * downed observer can still see as perception fades, but cannot move/scout for
 * a team. Cached wrappers never change source actors or share squad eyes. */
export function civilianObserverSightState(s, actor = s?.civilianObserver) {
  if (!s || !actor) return s;
  let cached = sightStates.get(s);
  if (!cached || cached.actor !== actor) {
    cached = { actor, eye: {}, view: { ...s, squad: [] } }; sightStates.set(s, cached);
    cached.view.squad = [cached.eye];
  }
  Object.assign(cached.eye, { id: actor.id, x: actor.x, y: actor.y, angle: actor.angle,
    alive: actor.alive, active: actor.active, downed: false, role: 'civilian',
    observing: false, nightVision: false, flashUntil: actor.flashUntil,
    flashStartedAt: actor.flashStartedAt, flashStrength: actor.flashStrength });
  Object.assign(cached.view, { time: s.time, world: s.world, missionIndex: s.missionIndex,
    smokes: s.smokes, vehicles: s.vehicles });
  return cached.view;
}

const actorFields = ['id', 'name', 'kind', 'role', 'team', 'x', 'y', 'angle', 'alive', 'active', 'downed',
  'hp', 'maxHp', 'radius', 'moving', 'suppression', 'bleed', 'bleedDuration', 'draggedById',
  'flashUntil', 'flashStartedAt', 'flashStrength', 'deathTime', 'vehicleId', 'vehicleSeat',
  'draggingId', 'sidearmAmmo', 'sidearmCooldown'];
function visibleActor(actor) {
  const copy = { visible: true };
  for (const key of actorFields) if (actor[key] !== undefined) copy[key] = actor[key];
  if (actor.injury) copy.injury = { ...actor.injury };
  return copy;
}

function hearingRange(event, world) {
  if (event.type === 'tank_damage') return tankAudioProfile(event)?.range || 0;
  if (event.type === 'victim_hit') return 200;
  if (event.type === 'reload_start' || event.type === 'reload_end') return 85;
  if (['shot', 'explosion', 'flashbang', 'near_pass', 'grenade_launch', 'grenade_throw',
    'smoke', 'impact', 'field_voice', 'hostile_shout'].includes(event.type)) return acousticHearingRange(event.type, world);
  return 0;
}

/** Filter an already public local observer projection. Remote squad vision,
 * scores, orders and call-in markers never become a civilian's knowledge. */
export function scenarioCivilianObserverView(s, omniView) {
  const actor = getScenarioCivilianObserver(s);
  if (!actor || !omniView?.scenario || omniView.coop || omniView.spectatorOmniscient !== true) return null;
  const sight = civilianObserverSightState(s, actor), visible = p => squadCanSeePoint(sight, p),
    observer = { ...visibleActor(actor), civilianObserver: true };
  const view = { ...omniView, scenarioConfig: { ...omniView.scenarioConfig, fogOfWar: true },
    civilianObserverView: true, civilianObserver: observer, cleanView: true,
    spectatorView: false, spectatorOmniscient: false, spectatorTarget: null,
    spectatorRoster: [], spectatorSummary: null, spectatorState: null, humanIds: [],
    radio: [], pings: [], order: null, leaderOrder: '', scenarioInteraction: null,
    interactionPrompt: '', interactionPrompts: {}, scenarioSupport: null,
    support: { available: false, text: '' }, stats: {}, progress: 0,
    objective: { id: 'civilian-observer', x: actor.x, y: actor.y, radius: 0,
      title: 'Civilian observer', description: 'Move and run to shelter. The battle continues if you are lost.',
      detail: '', kind: 'observe', progress: 0, interaction: false, interactionLabel: '' },
    scenarioState: { team: null, deployments: {}, recoveryCase: null, scores: {},
      timeLimit: s.scenarioConfig.timeLimit, tickets: 0, revives: 0, support: null, sectors: [], pendingSupport: [] } };
  for (const key of ['squad', 'allies', 'enemies', 'civilians', 'survivors']) {
    view[key] = (omniView[key] || []).filter(a => a.id === actor.id || visible(a)).map(visibleActor);
  }
  view.vehicles = (omniView.vehicles || []).filter(visible).map(v => ({ ...v, crew: undefined }));
  const known = new Set([actor.id, ...['squad', 'allies', 'enemies', 'civilians', 'survivors', 'vehicles']
    .flatMap(key => view[key].map(a => a.id))]);
  const eventView = event => {
    const out = { ...event };
    delete out.faction; delete out.targetId; delete out.nearPassIds;
    for (const key of ['owner', 'actorId', 'sourceActorId', 'sourceId', 'victimId']) if (!known.has(out[key])) delete out[key];
    for (const key of ['originX', 'originY', 'startX', 'startY', 'targetX', 'targetY']) delete out[key];
    return out;
  };
  for (const key of ['bullets', 'grenades', 'effects', 'smokes', 'bodies', 'bloodstains']) {
    view[key] = (omniView[key] || []).filter(visible).map(eventView);
  }
  // Thick smoke hides its own center. Keep a visible rim (or the cloud the
  // observer is inside) so the renderer uses the same occlusion as projection.
  view.smokes = (omniView.smokes || []).filter(smoke => {
    const d = distance(actor, smoke), radius = Math.max(0, finite(smoke.radius));
    if (d <= radius) return true;
    const angle = Math.atan2(actor.y - smoke.y, actor.x - smoke.x);
    return [0, -.6, .6].some(offset => visible({
      x: smoke.x + Math.cos(angle + offset) * Math.max(0, radius - 8),
      y: smoke.y + Math.sin(angle + offset) * Math.max(0, radius - 8) }));
  }).map(eventView);
  // Audible reports do not reveal their shooter or bypass personal sight.
  // Hidden reports use the same coarse localization convention as team fog.
  view.soundEvents = (s.soundEvents || []).flatMap(event => {
    if (!point(event) || distance(actor, event) > hearingRange(event, s.world)) return [];
    if (event.type === 'near_pass' && event.victimId !== actor.id) return [];
    if (event.actorId === actor.id || event.victimId === actor.id || visible(event)) return [eventView(event)];
    const out = { id: event.id, type: event.type, time: event.time, sourceTime: event.sourceTime,
      x: Math.round(event.x / 160) * 160, y: Math.round(event.y / 160) * 160,
      weapon: event.weapon, team: 'unknown', coarse: true };
    // Audible mechanical/voice variants carry no actor identity or combat plan.
    for (const key of ['tankEventType', 'component', 'voiceKind', 'variant', 'speedMps']) {
      if (event[key] !== undefined) out[key] = event[key];
    }
    return [out];
  });
  view.destruction = structuredClone(omniView.destruction);
  for (const record of view.destruction?.structural?.buildings || []) { delete record.sourceId; delete record.sourceTeam; }
  return view;
}
