// Local computer-battle viewing state. Selection, playback and filtering never
// issue a command, assign a human controller or alter simulation knowledge.
import { scenarioView } from './scenario-combat.mjs';
import { roleProfile } from './squad-roles.mjs';
import { SCENARIO_TACTICS } from './scenario-tactics.mjs';
import { scenarioRouteProfile } from './scenario-squad-plans.mjs';

export const SCENARIO_SPECTATOR_TEAMS = Object.freeze(['all', 'blue', 'red']);
export const SCENARIO_SPECTATOR_SPEEDS = Object.freeze([.5, 1, 2]);
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const point = a => Number.isFinite(a?.x) && Number.isFinite(a?.y);
const teamName = team => team === 'red' ? 'Red' : 'Blue';
const validTeam = team => team === 'blue' || team === 'red';
const teamFilter = team => SCENARIO_SPECTATOR_TEAMS.includes(team) ? team : 'all';
const speed = value => SCENARIO_SPECTATOR_SPEEDS.includes(Number(value)) ? Number(value) : 1;
const fighters = s => [...(s.squad || []), ...(s.allies || [])];
const selectionMemory = new WeakMap();
function rememberSelection(s, watch, target) {
  selectionMemory.set(watch, { state: s, id: target.id, team: target.team,
    groupId: target.groupId, label: target.label, type: target.type });
}
const objectives = Object.freeze({
  elimination: ['Squad elimination', 'Eliminate the opposing playable squad. Recovery and remaining replacements still count.'],
  sectors: ['Sector control', 'Blue and Red compete for the marked sectors. Uncontested sectors score points.'],
  recovery: ['Case recovery', 'Recover the case and carry it to the owning team’s deployment zone for extraction.'],
  survival: ['Timed defense', 'Blue holds the defense sector. Red tries to break through before the clock ends.'],
  demolition: ['Structural demolition', 'Blue must destroy the marked structure. Red must protect it or defuse a planted charge.'],
});

/** No network or player mode can opt in merely by setting a camera option. */
export function canObserveScenario(s) {
  return !!s?.scenario && s.scenarioConfig?.playMode === 'spectate' &&
    !(s.humanIds?.length) && !(s.reservedHumanIds?.length) &&
    !fighters(s).some(a => a.human);
}

export function createScenarioSpectator(options = {}) {
  return { targetId: options.targetId ?? options.followId ?? null,
    teamFilter: teamFilter(options.teamFilter), speed: speed(options.speed),
    battlePaused: options.battlePaused === true, notice: '' };
}

function infantryEntry(s, a) {
  const role = roleProfile(a), groupIndex = Math.max(0, Math.floor(finite(a.squadIndex,
    a.independent ? Math.floor(finite(a.slot) / 3) + 1 : 0)));
  const alive = a.alive !== false && finite(a.hp, 1) > 0 || a.alive !== false && !!a.downed;
  return { id: a.id, type: 'soldier', team: a.faction, label: a.name || `${teamName(a.faction)} soldier`,
    role: role.id, roleLabel: role.label, groupId: a.squadId || `${a.faction}:${a.independent ? `field:${groupIndex}` : 'main'}`,
    groupLabel: groupIndex ? `${teamName(a.faction)} support squad ${groupIndex}` : `${teamName(a.faction)} main squad`,
    groupIndex, slot: finite(a.squadSlot, finite(a.slot)), status: !alive ? 'lost' : a.downed ? 'downed' : 'active',
    alive, downed: !!a.downed && alive, followable: alive, hp: Math.max(0, finite(a.hp)), maxHp: Math.max(1, finite(a.maxHp, 120)),
    x: a.x, y: a.y, angle: finite(a.angle), vehicleId: a.vehicleId ?? null,
    tactic: SCENARIO_TACTICS.includes(a.tactic) ? a.tactic : '',
    routeApproach: a.vehicleId == null ? scenarioRouteProfile(s, a).strategy : '' };
}

function vehicleEntry(a, index) {
  const alive = !a.wreck && !a.destroyed && finite(a.hp, 1) > 0;
  const burning = a.tankDamage?.fire === 'burning' || a.tankDamage?.fire === 'cookoff';
  return { id: a.id, type: 'vehicle', team: a.faction, label: a.name || `${teamName(a.faction)} ${a.kind || 'vehicle'}`,
    role: a.kind || 'vehicle', roleLabel: a.kind === 'tank' ? 'Tank' : a.kind === 'apc' ? 'APC' : 'Vehicle',
    groupId: `${a.faction}:armor`, groupLabel: `${teamName(a.faction)} armor`, groupIndex: 1000, slot: index,
    status: !alive ? 'wreck' : burning ? 'burning' : a.disabled ? 'disabled' : 'active',
    alive, downed: false, followable: alive, hp: Math.max(0, finite(a.hp)), maxHp: Math.max(1, finite(a.maxHp, 1)),
    x: a.x, y: a.y, angle: finite(a.angle), vehicleId: a.id, tactic: '', routeApproach: '' };
}

/** The roster contains copied display fields only. Group IDs are local observer
 * labels; private path, goal, hazard, contact and preference records stay out. */
export function scenarioSpectatorRoster(s, options = {}) {
  return canObserveScenario(s) ? spectatorRoster(s, options) : [];
}

function spectatorRoster(s, { team = 'all', includeCivilians = false } = {}) {
  const filter = teamFilter(team), roster = fighters(s).filter(a => a.active !== false && validTeam(a.faction) && point(a))
    .map(a => infantryEntry(s, a));
  for (const [index, a] of (s.vehicles || []).entries()) {
    if (a.active !== false && validTeam(a.faction) && point(a)) roster.push(vehicleEntry(a, index));
  }
  if (includeCivilians) for (const [index, a] of (s.civilians || []).entries()) {
    if (a.active === false || !point(a)) continue;
    const alive = a.alive !== false;
    roster.push({ id: a.id, type: 'civilian', team: 'civilian', label: a.name || 'Civilian',
      role: 'civilian', roleLabel: 'Civilian', groupId: 'civilians', groupLabel: 'Civilians',
      groupIndex: 2000, slot: index, status: !alive ? 'lost' : a.downed ? 'downed' : 'active',
      alive, downed: alive && !!a.downed, followable: alive, hp: Math.max(0, finite(a.hp)),
      maxHp: Math.max(1, finite(a.maxHp, 45)), x: a.x, y: a.y, angle: finite(a.angle),
      vehicleId: null, tactic: '', routeApproach: '' });
  }
  return roster.filter(a => filter === 'all' || a.team === filter)
    .sort((a, b) => (a.team === 'red') - (b.team === 'red') || a.groupIndex - b.groupIndex ||
      a.groupId.localeCompare(b.groupId) || a.slot - b.slot || a.id - b.id);
}

export function scenarioSpectatorSummary(s) {
  return canObserveScenario(s) ? spectatorSummary(s, spectatorRoster(s)) : null;
}

function spectatorSummary(s, roster) {
  const mode = s.scenarioConfig.gameType;
  const teams = {};
  for (const team of ['blue', 'red']) {
    const own = roster.filter(a => a.team === team), infantry = own.filter(a => a.type === 'soldier');
    teams[team] = { score: Math.max(0, Math.floor(finite(s.teams?.[team]?.score))),
      standing: infantry.filter(a => a.alive && !a.downed).length,
      downed: infantry.filter(a => a.downed).length, lost: infantry.filter(a => !a.alive).length,
      vehicles: own.filter(a => a.type === 'vehicle' && a.alive).length,
      tickets: Math.max(0, finite(s.teams?.[team]?.tickets)) };
  }
  const elapsed = Math.max(0, finite(s.time)), limit = Math.max(0, finite(s.scenarioConfig.timeLimit));
  return { teams, elapsed, timeRemaining: limit ? Math.max(0, limit - elapsed) : null,
    mode, status: s.status, winner: s.winner ?? null, goal: (objectives[mode] || objectives.elimination)[1] };
}

export function setScenarioSpectatorTeam(s, watch, team) {
  if (!canObserveScenario(s) || !watch || typeof watch !== 'object') return false;
  watch.teamFilter = teamFilter(team);
  return true; // Browsing a team does not move the camera or change its target.
}

export function setScenarioSpectatorSpeed(watch, value) {
  if (!watch || typeof watch !== 'object') return false;
  watch.speed = speed(value); return true;
}

export function setScenarioSpectatorPaused(watch, value) {
  if (!watch || typeof watch !== 'object') return false;
  watch.battlePaused = value === true; return true;
}

export function selectScenarioSpectator(s, watch, id) {
  if (!watch || typeof watch !== 'object') return false;
  const target = scenarioSpectatorRoster(s).find(a => String(a.id) === String(id) && a.followable);
  if (!target) return false;
  watch.targetId = target.id; watch.notice = ''; rememberSelection(s, watch, target); return true;
}

export function cycleScenarioSpectator(s, watch, delta = 1) {
  if (!watch || typeof watch !== 'object') return false;
  const candidates = scenarioSpectatorRoster(s, { team: watch.teamFilter }).filter(a => a.followable);
  if (!candidates.length) return false;
  const direction = Number(delta) < 0 ? -1 : 1, found = candidates.findIndex(a => a.id === watch.targetId);
  const index = found < 0 ? (direction > 0 ? -1 : 0) : found;
  return selectScenarioSpectator(s, watch, candidates[(index + direction + candidates.length) % candidates.length].id);
}

/** Downed people stay selected for rescue observation. Actual loss changes the
 * target once, preferring the same group/team; a later respawn never steals
 * focus back from the replacement target. Manual free-camera state is separate. */
export function reconcileScenarioSpectator(s, watch) {
  if (!watch || typeof watch !== 'object' || !canObserveScenario(s)) return null;
  const roster = scenarioSpectatorRoster(s), current = roster.find(a => a.id === watch.targetId), remembered = selectionMemory.get(watch),
    previous = current || (remembered?.state === s && remembered.id === watch.targetId ? remembered : null);
  if (current?.followable) { rememberSelection(s, watch, current); return { ...current }; }
  let candidates = roster.filter(a => a.followable);
  if (!previous && watch.targetId == null && watch.teamFilter !== 'all') {
    const filtered = candidates.filter(a => a.team === watch.teamFilter); if (filtered.length) candidates = filtered;
  }
  const rank = a => (previous ? a.groupId === previous.groupId ? 0 : a.team === previous.team ? 20 : 100 : 0) +
    (a.downed ? 10 : 0) + (a.type === 'vehicle' ? 5 : 0);
  candidates.sort((a, b) => rank(a) - rank(b));
  const next = candidates[0] || null;
  if (next) {
    watch.targetId = next.id;
    watch.notice = previous ? `${previous.label} ${previous.type === 'vehicle' ? 'was destroyed' : 'was lost'}. Following ${next.label}.` : '';
    rememberSelection(s, watch, next);
    return { ...next };
  }
  watch.targetId = null; watch.notice = 'No surviving units to follow.'; return null;
}

/** An explicitly local omniscient observer view. It is not an alternative
 * network projection and does not change the state used by AI perception. */
export function scenarioSpectatorView(s, watch) {
  if (!canObserveScenario(s) || !watch || typeof watch !== 'object') return null;
  const target = reconcileScenarioSpectator(s, watch), roster = scenarioSpectatorRoster(s), summary = scenarioSpectatorSummary(s);
  return spectatorView(s, watch, target, roster, summary);
}

/** The room authority invokes this only for an authenticated spectator or a
 * civilian whose assigned life ended. This explicit path keeps player views
 * and the local-computers-only guard separate. It never mutates the game or
 * offers global pause/speed control to a connected observer. */
export function scenarioNetworkSpectatorView(s) {
  if (!s?.scenario || !s.teams?.blue || !s.teams?.red || !s.spawns ||
      !Number.isFinite(s.nextId) || !Array.isArray(s.squad)) return null;
  const roster = spectatorRoster(s, { includeCivilians: true }), summary = spectatorSummary(s, roster),
    watch = { targetId: null, teamFilter: 'all', speed: 1, battlePaused: false, notice: '' };
  const view = spectatorView(s, watch, null, roster, summary);
  view.coop = true; view.networkObserver = true; view.participantRole = 'spectator';
  view.role = 'spectator'; view.playerId = null; view.status = s.status;
  view.civilianObserverView = false; view.civilianObserver = null;
  view.humanIds = []; view.radio = []; view.pings = []; view.order = null;
  view.leaderOrder = ''; view.support = { available: false, text: '' };
  view.scenarioSupport = null; view.scenarioState.team = null;
  view.scenarioState.support = null;
  return view;
}

function spectatorView(s, watch, target, roster, summary) {
  const view = scenarioView(s, 'blue', null, { spectator: true });
  view.coop = false; view.spectatorView = true; view.spectatorOmniscient = true;
  view.spectatorState = { targetId: watch.targetId ?? null, teamFilter: teamFilter(watch.teamFilter), speed: speed(watch.speed),
    battlePaused: watch.battlePaused === true, notice: String(watch.notice || '') };
  view.spectatorTarget = target ? { ...target } : null;
  view.spectatorRoster = roster; view.spectatorSummary = summary;
  for (const effect of view.effects) effect.seen = true;
  const byId = new Map(roster.map(a => [a.id, a]));
  for (const a of [...view.squad, ...view.allies, ...view.enemies]) {
    const row = byId.get(a.id); if (!row) continue;
    a.spectatorTeam = row.team;
    if (row.tactic) a.tactic = row.tactic;
    if (row.routeApproach) a.routeApproach = row.routeApproach;
  }
  if (s.scenarioConfig.gameType === 'recovery') {
    const carrier = fighters(s).find(a => a.id === s.case.carrierId), location = carrier || s.case;
    view.scenarioState.recoveryCase = { x: location.x, y: location.y, carried: !!carrier,
      carrierTeam: carrier?.faction || null, lastKnown: false };
  }
  view.scenarioState.pendingSupport = (s.pendingSupport || []).map(p => ({ kind: p.kind,
    x: p.point.x, y: p.point.y, at: p.at, team: p.faction }));
  const [title, description] = objectives[s.scenarioConfig.gameType] || objectives.elimination;
  view.objective = { ...view.objective, title, description, interaction: false, interactionLabel: '',
    detail: `Blue ${summary.teams.blue.score} · Red ${summary.teams.red.score}` };
  view.scenarioInteraction = null; view.interactionPrompt = ''; view.interactionPrompts = {};
  return view;
}
