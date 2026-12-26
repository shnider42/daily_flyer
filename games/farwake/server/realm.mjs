import { Game, buildGalaxy, distance, seededRandom } from '../dist/engine.mjs';
import { GALAXY_EPOCH, requireCurrentGalaxy } from '../dist/galaxy-epoch.mjs';
import { personalSolClearance } from '../dist/sol-access.mjs';
import { beginSolVisit, solCordonRetreat } from '../dist/sol-cordon.mjs';
import {solCordonReview} from '../dist/sol-conduct.mjs';
import {normalizeSolScreening,markSolExposure,stepSolDepartureScreen} from '../dist/sol-screening.mjs';
import { bossMusicContext } from '../dist/ship-bosses.mjs';
import { advanceWorldDirector, syncDirectorWorld, recordDirectorDamage } from '../dist/world-director.mjs';
import { questThread } from '../dist/quest-content.mjs';
import { getShipClass, SHIP_CLASSES, STATION_ROLES, cabinLayout } from '../dist/fleet.mjs';
import { generateSurface, movePerson, nearestEntity, repairSolution, isWalkable } from '../dist/surface.mjs';
import { reconcileSurfacePosition } from '../dist/surface-position.mjs';
import { ENCOUNTERS, DIALOGUE, UPGRADES, LORE } from '../dist/content.mjs';
import { PersistenceConflict } from './persistence.mjs';
import { BoardingAuthority } from './boarding.mjs';
import { LivelihoodAuthority } from './livelihoods.mjs';
import { MilitaryOperationsAuthority } from './military-operations.mjs';
import { MilitaryRecoveryAuthority } from './military-recovery.mjs';
import {SolCustodyAuthority} from './sol-custody.mjs';
import {EarthSurvivorAuthority} from './earth-survivors.mjs';
import { normalizeCameraPreferences } from '../dist/camera-preferences.mjs';
import { explorationLocation, createSiteState, stepSiteEncounter, isBellwether, resetSiteBoss } from '../dist/exploration.mjs';
import { militarySiteLocation } from '../dist/military-sites.mjs';
import { fieldSurfaceView } from '../dist/floodworks.mjs';
import { storySurfaceView } from '../dist/expedition-story-rules.mjs';
import { clone, clamp, finite, cleanName, newCaptainId, newSecret, secretHash, verifySecret, MAX_ONLINE, DISCONNECT_GRACE_MS, INPUT_TIMEOUT_MS, SURFACE_RANGE, EMPTY_INPUT, cleanInput, fail, ok, MOTION_STATE_FIELDS, MOTION_WORLD_FIELDS } from './protocol.mjs';
import { rescueOccupants, rescuedBerthCount, normalizeRescueShip } from '../dist/rescue-rules.mjs';
import { ensureDamageControl, safeCabinPoint, relocateHullOccupants, DAMAGE_CONTROL_RULES } from '../dist/interior-damage.mjs';
import { updateNpcLife, makeNpcHold } from '../dist/npc-life.mjs';
import { interactionInRange } from '../dist/live-surface.mjs';
import { normalizeSpecies } from '../dist/species.mjs';
import { captureTraffic, restoreTraffic, catchUpTraffic } from '../dist/traffic.mjs';
import { groupLaunchChoices } from '../dist/group-start.mjs';
import { migrateRealmSpace } from '../dist/space-migration.mjs';
import { migrateRealmPlaceSizes, migrateRealmPlanetLayouts, PLANET_LAYOUT_MIGRATION_VERSION } from './place-migration.mjs';
import { STATION_GEOGRAPHY_VERSION } from '../dist/station-geography.mjs';
import { legacyStationGeography, migrateRealmStationGeography } from '../dist/station-geography-migration.mjs';
import { WORLD_TYPES_VERSION } from '../dist/world-types.mjs';
import { SYSTEM_SPACE_VERSION } from '../dist/system-space.mjs';
import { pendingSourceAvailable } from '../dist/encounter-rules.mjs';
import { settleNpcContract } from '../dist/npc-contracts.mjs';
import { routeShipPower } from '../dist/ship-power.mjs';
import { applyGunneryAim } from '../dist/gunnery.mjs';
import { navyDutyAccess, navyDutyRoles } from '../dist/navy-duty.mjs';
import { syncNavyCrewSurface } from '../dist/navy-crew.mjs';
import { syncActiveCrewSurface } from '../dist/active-crew.mjs';
import { occupiedVesselThreats } from '../dist/music-context.mjs';
import { CASUAL_START_UPGRADES, publicStartingPort } from '../dist/livelihoods.mjs';
import { discardGamblingReplay } from '../dist/gambling.mjs';
import { CROSSWIND_SYSTEM_ID, CROSSWIND_BODY_IDS } from '../dist/warzone-content.mjs';
import { catchUpWarzoneSpace, warzoneSpaceView, notifyWarzoneDestroyed } from '../dist/warzone-space.mjs';
import { warzoneGroundSurfaceView, warzoneGroundView, catchUpWarzoneGround } from '../dist/warzone-ground.mjs';
import { isCasualCrew, reconcileCasualCrew } from '../dist/casual-crew.mjs';
import { syncRecoveredCrewSurface } from '../dist/survivor-surface.mjs';

const HOST_FIELDS = ['cargo', 'upgrades', 'fleet', 'crew', 'formerCrew', 'memorial', 'boarding', 'boardingHistory', 'flags', 'rep', 'stats', 'knownLore', 'completedChapters', 'missions', 'completedJobs', 'abandonedJobs', 'activityTokens', 'journal'];
const ROLE_ALIASES = { engineer: 'engineering', medic: 'medical', gunner: 'weapons', navigator: 'navigation', scientist: 'scanner' };
const roleName = value => ROLE_ALIASES[value] || value;
const now = () => Date.now();
const starterHome = () => ({ kind: 'port', systemId: 'hearth', locationId: 'kettle' });
const untouchedStarterUpgrades = state => {
  const expected = state.startMode === 'casual' ? CASUAL_START_UPGRADES : {};
  return Object.keys(state.upgrades).length === Object.keys(expected).length && Object.entries(expected).every(([id, level]) => state.upgrades[id] === level);
};
const usable = result => result && result.ok !== false;
const smallId = value => typeof value === 'string' && value.length > 0 && value.length < 160;
const solCordonView = (cordon, vesselId) => {
  if (!cordon) return null;
  const { visits, incidents, ...geometry } = cordon;
  return { ...clone(geometry), visits: vesselId && visits?.[vesselId] ? { [vesselId]: clone(visits[vesselId]) } : {}, incidents:vesselId&&incidents?.[vesselId]?{[vesselId]:clone(incidents[vesselId])}:{} };
};
const DOCK_EXIT_ALIASES = new Set(['leaveCrew', 'leaveInterior', 'exitCabin', 'leaveDerelict', 'returnToOwnShip', 'retreatBoarding']);
const helmPoints = new Map();
const helmPoint = vessel => {
  const key = vessel.ship.classId;
  if (!helmPoints.has(key)) { const point = cabinLayout(key).stations.helm; helmPoints.set(key, { x: point.x, y: point.y }); }
  return helmPoints.get(key);
};

/** One authority for an invitation realm. Simulation never awaits a network client. */
export class Realm extends BoardingAuthority {
  constructor({ id, name, seed, settings = {}, persistence, version = 0, snapshot = null, onConflict = () => {} }) {
    super();
    if (snapshot) requireCurrentGalaxy(snapshot, 'realm');
    this.id = id; this.name = snapshot?.name || cleanName(name, 'Farwake friends'); this.seed = snapshot?.seed || seed || `realm-${id}`;
    this.galaxy = buildGalaxy(this.seed);
    if (snapshot) {
      const priorSystems = Number(snapshot.stationGeographyVersion) >= STATION_GEOGRAPHY_VERSION ? this.galaxy : legacyStationGeography(this.galaxy);
      snapshot = migrateRealmPlaceSizes(migrateRealmSpace(clone(snapshot), { systems: priorSystems }), { systems: priorSystems });
      snapshot = migrateRealmStationGeography(snapshot, { systems: this.galaxy });
      snapshot = migrateRealmPlanetLayouts(snapshot, { systems: this.galaxy });
    }
    // This creation preference applies only to new captains. Loading an old
    // galaxy or resuming an existing passport never starts a new opening.
    this.settings = Object.freeze({ peopleSeedVersion: snapshot && snapshot.settings?.peopleSeedVersion !== 2 ? 1 : 2, openingMission: (snapshot ? snapshot.settings?.openingMission : settings?.openingMission) === true, startTogether: (snapshot ? snapshot.settings?.startTogether : settings?.startTogether) === true });
    // Only explicitly created crew lobbies receive a one-time departure grant.
    // Missing metadata on an established realm never opens a new lobby.
    this.groupStart = snapshot ? (snapshot.groupStart ? clone(snapshot.groupStart) : null) : this.settings.startTogether ? { version: 1, status: 'assembling', selectedClassId: null, selectionRevision: 0, launchedAt: null, participants: [], vesselId: null } : null;
    if (this.groupStart && (!Number.isSafeInteger(this.groupStart.selectionRevision) || this.groupStart.selectionRevision < 0)) this.groupStart.selectionRevision = 0;
    this.persistence = persistence; this.version = version; this.onConflict = onConflict;
    this.createdAt = snapshot?.createdAt || now(); this.ownerId = snapshot?.ownerId || null;
    // New social projects begin when this feature reaches a realm, including
    // older galaxies. Keep that shared epoch through empty periods and restarts.
    const socialEpoch = snapshot?.socialEpochAt, loadedAt = now();
    this.socialEpochAt = Number.isFinite(socialEpoch) && socialEpoch >= 0 && socialEpoch <= loadedAt ? socialEpoch : loadedAt;
    // A realm clock keeps one resident's day consistent for every captain,
    // including late arrivals and server restarts. Only short conversation
    // pauses need storage; unvisited ports do not run an NPC simulation.
    this.npcHolds = new Map();
    const npcTime = this._npcTime();
    for (const [roomId, entries] of Object.entries(snapshot?.npcHolds || {}).slice(0, 128)) {
      if (!roomId.startsWith(`${this.id}:`) || !Array.isArray(entries)) continue;
      const holds = entries.filter(hold => smallId(hold?.id) && ['at', 'until', 'phaseAt', 'resumeAt', 'x', 'y'].every(key => Number.isFinite(hold[key])) && hold.at >= 0 && hold.at <= npcTime + 1 && hold.until >= hold.at && hold.until - hold.at <= 90 && hold.phaseAt <= hold.at && hold.phaseAt >= hold.at - 120 && hold.resumeAt >= hold.until && hold.resumeAt <= hold.until + 150 && hold.resumeAt > npcTime).slice(0, 96).map(clone);
      if (holds.length) this.npcHolds.set(roomId, holds);
    }
    this.captains = new Map(); this.vessels = new Map(); this.rooms = new Map(); this.worlds = snapshot?.worlds || {}; this.leases = snapshot?.leases || {}; this.sites = snapshot?.sites || {}; this.normalizedSites = new Set();
    this.revision = 0; this.persistedRevision = 0; this.flushing = null; this.storageError = null; this.conflicted = false; this.tick = 0; this.simulatedAt = now();
    this.director=advanceWorldDirector(snapshot?.director,now()/1000,{seed:this.seed,systems:this.galaxy}).state;
    const savedPerspectives=new Map(), savedEncounters=new Map();
    for (const data of Object.values(snapshot?.captains || {})) {
      const { cameraPreferences: localCameraPreferences, cameraRevision: localCameraRevision, openingMissionAvailability, npcLife, militaryOperationsView, earthCampaignView, voyageView, ...savedGame } = data.game || {};
      savedPerspectives.set(data.id,savedGame.mode);
      if (savedGame.pendingEncounter) savedEncounters.set(data.id, savedGame.pendingEncounter);
      const game = Game.fromSave({ ...savedGame, seed: this.seed, worlds: {} });
      // A guest's saved ship field is their owned hull. Revalidate their pose
      // against the actual occupied hull after all vessels have been restored.
      if(data.aboard&&savedGame.person)Object.assign(game.state.person,{x:finite(savedGame.person.x,game.state.person.x),y:finite(savedGame.person.y,game.state.person.y)});
      game._directorShared=this.director;
      const disconnectUntil = data.aboard && (data.crewRole !== 'passenger' || game.state.mode === 'ship') ? Math.max(now(), (data.lastSeen || now()) + DISCONNECT_GRACE_MS) : 0;
      this.captains.set(data.id, { ...data, game, cameraPreferences: normalizeCameraPreferences(data.cameraPreferences), cameraRevision: Number.isSafeInteger(data.cameraRevision) && data.cameraRevision >= 0 ? data.cameraRevision : 0, session: null, input: { ...EMPTY_INPUT }, inputSeq: 0, ack: 0, inputAt: 0, disconnectUntil, events: [], recentCommands: data.recentCommands || [], surfaceCache: null, needsRestoration: true });
    }
    for (const data of Object.values(snapshot?.vessels || {})) {
      const owner = this.captains.get(data.ownerId); if (!owner) continue;
      const vessel = { ...data, actor: null, grants: data.grants || {}, bunks: data.bunks || {}, installedBunks: data.installedBunks ?? 1 };
      vessel.ship = data.ship || (data.id === owner.ownedVesselId ? owner.game.state.ship : null); if (!vessel.ship) continue;
      if(vessel.destroyed||vessel.ship.destroyed||vessel.ship.hull<=0){vessel.destroyed=true;vessel.ship.destroyed=true;vessel.ship.hull=0;vessel.ship.shield=0;vessel.helmOwner=null;}
      vessel.ship.id = vessel.id; vessel.boarding = data.boarding ?? (data.id === owner.ownedVesselId ? owner.game.state.boarding : null);
      const screening=normalizeSolScreening(vessel.ship.solScreening);if(screening)vessel.ship.solScreening=screening;else{delete vessel.ship.solScreening;if(vessel.systemId==='sol'&&vessel.dockedAt==='earth')markSolExposure({state:{ship:vessel.ship,systemId:'sol'},netVesselId:vessel.id});}
      if (vessel.ship.rescueGroups !== undefined || vessel.ship.rescueHistory !== undefined) normalizeRescueShip(vessel.ship);
      ensureDamageControl(vessel.ship);
      relocateHullOccupants(vessel.ship);
      if(vessel.boarding||vessel.pvp){const layout=cabinLayout(vessel.ship.classId);for(const person of [...(vessel.boarding?.enemies||[]),...(vessel.boarding?.allies||[]),...(vessel.pvp?.crewActors||[])])Object.assign(person,safeCabinPoint(layout,person));}
      if (data.id === owner.ownedVesselId) owner.game.state.ship = vessel.ship;
      vessel.inventory ||= { crew: [], formerCrew: [], memorial: [], boardingHistory: [] };
      // A parked/employer vessel does not pass through Game.fromSave. Restore
      // its people's explicit identities once here, never by rolling again.
      for (const collection of [vessel.inventory.crew, vessel.inventory.formerCrew, vessel.inventory.memorial, vessel.boarding?.enemies, vessel.boarding?.allies, vessel.pvp?.crewActors])
        if (Array.isArray(collection)) for (const member of collection) if (member && typeof member === 'object') member.species = normalizeSpecies(member.species);
      this.vessels.set(vessel.id, vessel);
    }
    for (const captain of this.captains.values()) if (captain.game.ownsShip && !this.vessels.has(captain.ownedVesselId)) this._createVessel(captain);
    this._migrateLegacyBoarding();
    this._initializeMilitaryOperations(snapshot?.militaryOperations);
    this._initializeEarthSurvivors(snapshot?.earthSurvivors);
    for (const captain of this.captains.values()) {
      captain.game.openingOwnShipHere = () => this._openingOwnShipHere(captain);
      captain.game._surfaceForInteraction = () => this._surface(captain);
      captain.game._gamblingAuthority = true;
      captain.game._gamblingSeed = newSecret;
      captain.game._npcTime = () => this._npcTime();
      captain.game._socialTime = () => this._socialTime();
      captain.game._npcHoldsForInteraction = () => this._npcHoldsFor(captain);
      captain.game._militaryOperationsView = () => this._militaryOperationsView(captain);
      captain.game._militaryReturnTransport = () => this._returnMilitaryTransport(captain);
    }
    for(const captain of this.captains.values())if(captain.aboard){
      const vessel=this.vessels.get(captain.aboard),state=captain.game.state;
      if(vessel&&savedPerspectives.get(captain.id)==='ship'&&vessel.helmOwner===captain.id&&this._canRole(captain,vessel,'helm')){state.mode='ship';state.interior=null;state.locationId=null;state.systemId=vessel.systemId;}
      if(vessel&&state.mode==='person'){
        if(state.interior?.kind==='eva'){
          state.interior.location=this._location(captain);state.locationId=`eva:${vessel.id}`;state.systemId=vessel.systemId;
          const exterior=this._surface(captain);if(exterior&&!isWalkable(exterior,state.person.x,state.person.y))Object.assign(state.person,exterior.spawn);
        }else Object.assign(state.person,safeCabinPoint(cabinLayout(vessel.ship.classId),state.person));
        if(['ship','enemy'].includes(state.interior?.kind)){state.interior.location={...state.interior.location,...this._locationForVessel(vessel,captain)};state.locationId=`ship:${vessel.id}`;state.systemId=vessel.systemId;}
      }
    }
    // A guest's persisted ship is their owned hull, possibly in another
    // system. Validate saved radio contact against the occupied hull and the
    // canonical room only after both have been restored.
    for (const [id, pending] of savedEncounters) {
      const captain = this.captains.get(id), vessel = this.vessels.get(captain.aboard);
      this._bindCaptain(captain);
      const available = vessel ? this._withShip(captain, vessel, () => pendingSourceAvailable(captain.game, pending)) : pendingSourceAvailable(captain.game, pending);
      captain.game.state.pendingEncounter = available ? clone(pending) : null;
    }
    // Finish an interrupted destruction transaction from older saves before
    // an immediate reconnect can resume a nonexistent cockpit or free hull.
    for(const captain of this.captains.values()){
      const occupied=this.vessels.get(captain.aboard),owned=this.vessels.get(captain.ownedVesselId);
      if(occupied?.destroyed)this._recoverCaptain(captain,'Station rescue recovered the survivors of your destroyed vessel.');
      else if(owned?.destroyed)this._detachLostVessel(captain,owned);
    }
    this.markDirty();
  }

  get onlineCount() { return [...this.captains.values()].filter(c => c.session).length; }
  markDirty() { return ++this.revision; }
  _isGroupWaiting(captain) { return this.groupStart?.status === 'assembling' && captain.launchStatus === 'waiting'; }
  _groupStartCaptains(onlineOnly = false) {
    return [...this.captains.values()].filter(c => this._isGroupWaiting(c) && (!onlineOnly || c.session));
  }
  _stageGroupCaptain(captain, vessel) {
    captain.launchStatus = 'waiting'; captain.launchReady = false;
    vessel.systemId = 'hearth'; vessel.dockedAt = 'kettle'; vessel.helmOwner = null; vessel.actor = null;
    const port = captain.game.system.bodies.find(body => body.id === 'kettle');
    Object.assign(vessel.ship, { x: port.x, y: port.y + port.radius + 75, vx: 0, vy: 0, angularVelocity: 0 });
    captain.home = starterHome(); this._landCharacter(captain, 'hearth', 'kettle');
    if (captain.id === this.ownerId && !this.groupStart.selectedClassId) this.groupStart.selectedClassId = vessel.ship.classId;
  }
  _groupStartView(viewer) {
    if (!this.groupStart) return null;
    const waiting = this._isGroupWaiting(viewer), isHost = viewer.id === this.ownerId;
    const members = this._groupStartCaptains(), online = members.filter(c => c.session), host = this.captains.get(this.ownerId);
    const choices = groupLaunchChoices(online.length), selected = choices.find(hull => hull.id === this.groupStart.selectedClassId);
    const unready = online.filter(c => c.id !== this.ownerId && !c.launchReady);
    let reason = '';
    if (this.groupStart.status !== 'assembling') reason = 'This departure has already been settled.';
    else if (!host?.session || !this._isGroupWaiting(host)) reason = 'Waiting for the host to return.';
    else if (!selected?.eligible) reason = selected?.reason || 'The host needs to choose a ship.';
    else if (unready.length) reason = `Waiting for ${unready.map(c => c.name).join(', ')} to be ready.`;
    const preview = host?.game.state.ship.casualCrew && selected ? { ...host.game.state, crew: clone(host.game.state.crew), ship: { ...host.game.state.ship, classId: selected.id, berths: selected.berths, casualCrew: clone(host.game.state.ship.casualCrew) } } : null;
    const casualCrew = preview ? reconcileCasualCrew(preview, { humanCount: Math.max(1, online.length), humanRoles: [], reservedBerths: 0 }) : null;
    return { status: this.groupStart.status, waiting, isHost, hostId: this.ownerId, hostName: host?.name || 'Host',
      hostStartMode: host?.game.state.startMode || 'regular',
      ...(casualCrew ? { casualCrew: { requestedCount: casualCrew.requestedCount, activeCount: casualCrew.activeCount, reserveCount: casualCrew.reserveCount, lostCount: casualCrew.lostCount } } : {}),
      selectedClassId: this.groupStart.selectedClassId, selectionRevision: this.groupStart.selectionRevision, onlineCount: online.length,
      roster: members.map(c => ({ captainId: c.id, name: c.name, online: !!c.session, ready: c.id === this.ownerId || c.launchReady === true, host: c.id === this.ownerId })),
      choices, canLaunch: waiting && isHost && !reason, reason,
      vesselId: this.groupStart.vesselId || null };
  }
  _groupStartCommand(captain, name, args) {
    if (!captain.session || !this._isGroupWaiting(captain)) return fail('This captain is not waiting in a departure lobby.', 'group-start-closed');
    const host = captain.id === this.ownerId;
    if (name === 'leaveGroupStart') {
      const departing = host ? this._groupStartCaptains() : [captain];
      for (const member of departing) {
        member.launchStatus = 'left'; member.launchReady = false;
        member.events.push({ type: 'crew', text: host ? 'The shared departure was closed. Your own ship is waiting at Kettle.' : 'You leave the departure crew. Your own ship is waiting at Kettle.' });
      }
      if (host) this.groupStart.status = 'closed';
      return ok({ text: 'Your compact ship remains docked at Kettle. You can begin independently.' });
    }
    if (name === 'groupStartReady') {
      if (typeof args.ready !== 'boolean') return fail('Choose ready or not ready.', 'protocol');
      if (args.ready && (args.classId !== this.groupStart.selectedClassId || !Number.isSafeInteger(args.selectionRevision) || args.selectionRevision !== this.groupStart.selectionRevision)) return fail('The departure ship changed. Review the current choice before marking yourself ready.', 'group-start-choice-changed');
      captain.launchReady = args.ready; return ok({ ready: captain.launchReady });
    }
    if (!host) return fail('Only the galaxy host chooses the departure ship.', 'ownership');
    const members = this._groupStartCaptains(true), choices = groupLaunchChoices(members.length);
    if (name === 'chooseGroupShip') {
      const choice = choices.find(hull => hull.id === args.classId);
      if (!choice?.eligible) return fail(choice?.reason || 'That hull is not a departure choice.', 'group-start-hull');
      if (this.groupStart.selectedClassId !== choice.id) {
        this.groupStart.selectionRevision++;
        for (const member of this._groupStartCaptains()) if (member.id !== captain.id) member.launchReady = false;
      }
      this.groupStart.selectedClassId = choice.id;
      return ok({ classId: choice.id, selectionRevision: this.groupStart.selectionRevision });
    }
    if (name !== 'startGroupVoyage') return fail('Unknown departure action.', 'command');
    const view = this._groupStartView(captain);
    if (!view.canLaunch) return fail(view.reason, 'group-start-not-ready');
    // All participating captains are held at this one departure point until
    // they explicitly leave. No other saved or progressed captain can be moved.
    for (const member of members) {
      const s = member.game.state, own = this.vessels.get(member.ownedVesselId);
      if (!own || own.destroyed || own.ship.hull <= 0 || own.ownerId !== member.id || own.dockedAt !== 'kettle' || own.systemId !== 'hearth' || member.aboard || s.mode !== 'person' || s.systemId !== 'hearth' || s.locationId !== 'kettle' || s.interior || s.pendingEncounter || s.person.health <= 0 || s.stats.time > 0 || !untouchedStarterUpgrades(s)) return fail('A captain has already left the departure state. Begin independently instead.', 'group-start-progressed');
    }
    const vessel = this.vessels.get(captain.ownedVesselId), shipClass = this.groupStart.selectedClassId;
    // Exactly one physical ship is commissioned. Guests keep their compact
    // personal hulls at Kettle; another login cannot repeat this realm's grant.
    if (!captain.game.state.fleet.owned.includes(shipClass)) captain.game.state.fleet.owned.push(shipClass);
    if (vessel.ship.classId !== shipClass) captain.game._activateClass(shipClass, true);
    vessel.actor = null; vessel.ship = captain.game.state.ship;
    vessel.ship.humanOccupants = members.length;
    this.groupStart.status = 'launched'; this.groupStart.launchedAt = now();
    this.groupStart.participants = members.map(member => member.id); this.groupStart.vesselId = vessel.id;
    const deck = cabinLayout(shipClass), standing = deck.walkable.flatMap((walkable, index) => walkable ? [{ x: (index % deck.cols + .5) * deck.tile, y: (Math.floor(index / deck.cols) + .5) * deck.tile }] : [])
      .sort((a, b) => distance(a, deck.spawn) - distance(b, deck.spawn)).slice(0, members.length);
    for (const member of this.captains.values()) if (member.launchStatus === 'waiting') {
      member.launchStatus = members.includes(member) ? 'launched' : 'missed'; member.launchReady = false;
      member.input = { ...EMPTY_INPUT }; member.appliedInput = { ...EMPTY_INPUT };
    }
    for (const [index, member] of members.entries()) {
      if (member.id !== captain.id) vessel.grants[member.id] = { allowed: true, roles: ['helm', 'weapons', 'engineering', 'scanner', 'navigation', 'medical', 'security'], allowBunk: true };
      vessel.bunks[index] = member.id;
      // A parked compact hull stays at the station rather than becoming an
      // in-space return tether to a ship the group has never launched.
      member.returnVesselId = null; member.surfaceCache = null; this._cabin(member, vessel);
      Object.assign(member.game.state.person, safeCabinPoint(deck, standing[index] || deck.spawn));
      member.events.push({ type: 'crew', text: `${members.length} ${members.length === 1 ? 'captain' : 'captains'} aboard ${getShipClass(shipClass).name}. The ship is docked at Kettle; take the helm when everyone is ready.` });
    }
    vessel.installedBunks = Math.max(vessel.installedBunks, members.length);
    return ok({ vesselId: vessel.id, classId: shipClass, participants: members.length, text: 'Your crew is aboard. Take the helm when you are ready to leave Kettle.' });
  }
  _advanceDirector(timestamp) {
    const advanced=advanceWorldDirector(this.director,timestamp/1000,{seed:this.seed,systems:this.galaxy});
    if(advanced.state===this.director)return;
    this.director=advanced.state;
    for(const captain of this.captains.values())captain.game._directorShared=this.director;
    for(const vessel of this.vessels.values())if(vessel.actor)vessel.actor._directorShared=this.director;
    for(const room of this.rooms.values()){
      room.coordinator._directorShared=this.director;if(room.systemId!==CROSSWIND_SYSTEM_ID)syncDirectorWorld(room.coordinator,this.director);
    }
    for(const event of advanced.transitions)for(const captain of this.captains.values())if(captain.session&&captain.game.state.systemId===event.systemId)captain.events.push(event);
    this.markDirty();
  }
  _createVessel(captain) {
    if (!captain.game.ownsShip) { captain.ownedVesselId = null; return null; }
    let id = captain.ownedVesselId || `vessel_${captain.id}`;
    if(!captain.ownedVesselId){let serial=1;while(this.vessels.has(id))id=`vessel_${captain.id}:${++serial}`;}
    captain.ownedVesselId = id;
    const vessel = { id, ownerId: captain.id, name: 'Cinder', systemId: captain.game.state.systemId, dockedAt: captain.game.state.mode === 'person' && !captain.game.state.interior ? captain.game.state.locationId : null, ship: captain.game.state.ship, allowCrew: false, grants: {}, helmOwner: captain.game.state.mode === 'ship' ? captain.id : null, bunks: { 0: captain.id }, installedBunks: 1, actor: null, flightAssist: true, boarding: null, hostileTo: [] };
    vessel.ship.id = id; this.vessels.set(id, vessel); return vessel;
  }
  async createCaptain(name, options = {}) {
    if (this.conflicted || this.storageError) throw new Error('Realm persistence is temporarily unavailable.');
    if (this.onlineCount >= MAX_ONLINE) throw new Error('This realm already has ten online captains.');
    if (this.captains.size >= 256) throw new Error('This realm has reached its saved-passport limit.');
    const id = newCaptainId(), token = newSecret(), game = new Game(this.seed, {...options, peopleSeedVersion:this.settings.peopleSeedVersion, startContext:'shared', casualCrewIdentity:id, name:cleanName(name), openingMission:this.settings.openingMission});
    game._directorShared=this.director;
    const atPort = game.state.mode === 'person' && !game.state.interior && !!game.state.locationId;
    if (!atPort && game.state.startMode !== 'casual') { const angle = this.captains.size * 2.399963; game.state.ship.x = Math.sin(angle) * 155; game.state.ship.y = Math.cos(angle) * 155; }
    const startingPort = game.state.startMode === 'casual' ? publicStartingPort(game.system) : null;
    if (!atPort && startingPort) {
      const angle = this.captains.size * 2.399963, radius = startingPort.radius + 95;
      Object.assign(game.state.ship, { x: startingPort.x + Math.sin(angle) * radius, y: startingPort.y + Math.cos(angle) * radius, angle: Math.PI / 2 - angle });
    }
    const home = atPort ? { kind:'port', systemId:game.state.systemId, locationId:game.state.locationId } : startingPort ? { kind:'port', systemId:game.state.systemId, locationId:startingPort.id } : starterHome();
    const ownedVesselId = game.ownsShip ? `vessel_${id}` : null;
    const captain = { id, name: cleanName(name), tokenHash: secretHash(token), createdAt: now(), lastSeen: now(), home, game, cameraPreferences: normalizeCameraPreferences(), cameraRevision: 0, ownedVesselId, aboard: atPort ? null : ownedVesselId, portVesselId: atPort ? ownedVesselId : null, crewRole: ownedVesselId && !atPort ? 'helm' : 'passenger', session: null, input: { ...EMPTY_INPUT }, inputSeq: 0, ack: 0, inputAt: 0, disconnectUntil: 0, events: [], recentCommands: [], surfaceCache: null };
    this.captains.set(id, captain); const vessel = this._createVessel(captain); if (!this.ownerId) { this.ownerId = id; if ((!vessel || game.state.systemId !== 'hearth') && this.groupStart?.status === 'assembling') this.groupStart.status = 'closed'; }
    game.openingOwnShipHere = () => this._openingOwnShipHere(captain);
    game._surfaceForInteraction = () => this._surface(captain);
    game._gamblingAuthority = true;
    game._gamblingSeed = newSecret;
    game._npcTime = () => this._npcTime();
    game._socialTime = () => this._socialTime();
    game._npcHoldsForInteraction = () => this._npcHoldsFor(captain);
    game._militaryOperationsView = () => this._militaryOperationsView(captain);
    game._militaryReturnTransport = () => this._returnMilitaryTransport(captain);
    if (vessel && atPort && game.state.livelihoods?.parkedShip) Object.assign(game.state.livelihoods.parkedShip, { id: vessel.id, vesselId: vessel.id });
    if (vessel && game.state.startMode !== 'hardcore' && game.state.systemId === 'hearth' && this.groupStart?.status === 'assembling') this._stageGroupCaptain(captain, vessel);
    const revision = this.markDirty(); await this.flush(revision);
    return { captain, passport: { realmCode: this.id, captainId: id, token } };
  }
  _openingOwnShipHere(captain) {
    const state = captain.game.state, vessel = this.vessels.get(captain.ownedVesselId);
    return !!vessel && vessel.ownerId === captain.id && !vessel.destroyed && !vessel.ship.destroyed && vessel.ship.hull > 0 && !this._hostileOccupied(vessel) && !vessel.occupation?.contested && vessel.systemId === 'hearth' && vessel.dockedAt === 'kettle' && !captain.aboard && state.mode === 'person' && state.systemId === 'hearth' && state.locationId === 'kettle' && !state.interior && !state.exploration;
  }
  _canResumeOpeningAtPort(captain) {
    const game = captain.game, state = game.state;
    return state.openingMission?.status === 'active' && !captain.aboard && state.mode === 'person' && !state.interior && !state.exploration && !state.npcContract?.active && state.boarding?.phase !== 'active' && state.person.health > 0 && !state.person.down && game.atInhabitedPort && !captain.combatAtDisconnect && !this._inCombat(this.vessels.get(captain.ownedVesselId));
  }
  authenticate(passport) {
    const captain = this.captains.get(passport?.captainId);
    if (!captain || !verifySecret(passport.token, captain.tokenHash)) return null;
    return captain;
  }
  attach(captain, session) {
    if (!captain.session && this.onlineCount >= MAX_ONLINE) return fail('Ten captains are already online in this realm.', 'realm-full');
    if (this.conflicted || this.storageError) return fail('This realm is waiting for durable storage to recover.', 'storage');
    if (captain.session && captain.session !== session) captain.session.close(4009, 'This passport connected in another window.');
    captain.session = session; captain.disconnectUntil = 0; captain.input = { ...EMPTY_INPUT }; captain.inputAt = 0; captain.inputSeq = 0; captain.ack = 0;
    captain.game.state.stationView=null;
    if (captain.needsRestoration) {
      captain.needsRestoration = false;
      if (now() - (captain.lastSeen || this.createdAt) > DISCONNECT_GRACE_MS && !this._isGroupWaiting(captain) && !this._canResumeOpeningAtPort(captain)) this._restoreAtHome(captain);
    }
    captain.lastSeen = now(); this._bindCaptain(captain);
    if (captain.game.state.mode === 'person') this._ensurePersonPosition(captain);
    this.markDirty(); return ok();
  }
  detach(captain, session) {
    if (captain.session !== session) return;
    captain.session = null; captain.lastSeen = now(); captain.disconnectUntil = now() + DISCONNECT_GRACE_MS; captain.input = { ...EMPTY_INPUT };
    captain.game.state.stationView=null;
    captain.combatAtDisconnect = this._inCombat(this.vessels.get(captain.aboard || captain.ownedVesselId));
    this._resetAbandonedSite(captain.game.state.exploration?.key);
    this.markDirty(); this.flush().catch(() => {});
  }
  acceptInput(captain, seq, input) {
    if (!Number.isSafeInteger(seq) || seq <= captain.inputSeq || seq > captain.inputSeq + 2000) return false;
    captain.inputSeq = seq; captain.input = cleanInput(input); captain.inputAt = now(); return true;
  }

  _room(systemId) {
    let room = this.rooms.get(systemId); if (room) return room;
    const saved = this.worlds[systemId] || {}, coordinator = new Game(this.seed);
    coordinator._directorShared=this.director;
    coordinator.state.systemId = systemId; coordinator.state.worlds = { [systemId]: saved.record || {} }; coordinator._loadSystem(systemId);
    const record = coordinator.state.worlds[systemId], runtime = coordinator.system;
    record.spaceVersion = SYSTEM_SPACE_VERSION;
    for (const key of ['enemies']) if (Array.isArray(saved[key])) {
      const positions = new Map(saved[key].map(e => [e.id, e]));
      for (const entity of runtime[key]) {
        const prior = positions.get(entity.id); if (!prior) continue;
        for (const field of ['x', 'y', 'angle', 'vx', 'vy', 'hp', 'cooldown']) if (Number.isFinite(prior[field])) entity[field] = prior[field];
        if (entity.solCordon && prior.solCordon) {
          if (prior.cordonState && typeof prior.cordonState === 'object') entity.cordonState = clone(prior.cordonState);
          entity.active = prior.active === true;
          entity.targetId = smallId(prior.targetId) ? prior.targetId : null;
          entity.targetVesselId = smallId(prior.targetVesselId) ? prior.targetVesselId : null;
        }
      }
    }
    // Empty rooms do not run combat. Only a bounded amount of harmless traffic motion catches up.
    const elapsed = Math.min(15, Math.max(0, (now() - (saved.savedAt || now())) / 1000));
    restoreTraffic(runtime.traffic,saved.traffic);
    catchUpTraffic(runtime.traffic,elapsed,{radius:runtime.radius});
    if(runtime.warzone)catchUpWarzoneSpace(runtime,Math.max(0,(now()-(saved.savedAt||now()))/1000));
    coordinator.bindSharedWorld(runtime, record, `world:${systemId}`); coordinator.netTargetEligible = false;
    if(systemId!==CROSSWIND_SYSTEM_ID)syncDirectorWorld(coordinator,this.director);
    room = { systemId, coordinator, runtime, record, lastActive: now(), ticks: 0 }; this.rooms.set(systemId, room);
    for (const vessel of this.vessels.values()) if (vessel.systemId === systemId && vessel.npcEnemyId) this._linkNpcVessel(vessel);
    return room;
  }
  _captureRoom(room) {
    room.coordinator._persistRuntime();
    const fields = entity => Object.fromEntries(['id', 'x', 'y', 'angle', 'vx', 'vy', 'hp', 'cooldown', ...(entity.solCordon ? ['solCordon', 'cordonState', 'active', 'targetId', 'targetVesselId'] : [])].filter(key => entity[key] !== undefined).map(key => [key, key==='cordonState'?clone(entity[key]):entity[key]]));
    this.worlds[room.systemId] = { spaceVersion: SYSTEM_SPACE_VERSION, record: clone(room.record), enemies: room.runtime.enemies.map(fields), traffic: captureTraffic(room.runtime.traffic), savedAt: now() };
  }
  _bindCaptain(captain) {
    captain.game._earthSurvivors=this.earthSurvivors;
    captain.game._quarantineAction=action=>this._quarantineAction(captain,action);
    captain.game._solInterceptionContext=()=>this._quarantineContext(this.vessels.get(captain.aboard));
    captain.game._solExpeditionClearance=()=>this._solClearanceFor(captain);
    captain.game._solConductReview=()=>solCordonReview(this.rooms.get('sol')?.runtime||this.worlds.sol?.record,captain.game.state.ship.id);
    captain.game._directorShared=this.director;
    captain.game._warzoneCeasefireContext=()=>this._warzoneCeasefireContext(captain);
    captain.game._voyagePersonalContext=()=>{
      const owned=this.vessels.get(captain.ownedVesselId);
      return owned?{ship:owned.ship,crew:this._crewFor(owned),systemId:owned.systemId,bodyId:owned.dockedAt||null,aboard:captain.aboard===owned.id}:null;
    };
    captain.game._voyageOccupiedContext=()=>{
      const occupied=this.vessels.get(captain.aboard);
      return occupied?{ship:occupied.ship,crew:this._crewFor(occupied),systemId:occupied.systemId,bodyId:occupied.dockedAt||null,personal:occupied.id===captain.ownedVesselId,aboard:true}:null;
    };
    captain.game._earthFlightContext = shipId => {
      const physical = this.vessels.get(shipId || captain.aboard);
      return { ship: physical?.ship || null, systemId:physical?.systemId, dockedAt:physical?.dockedAt||null, operating: !!physical && captain.aboard === physical.id && this._helm(captain, physical) && physical.systemId === captain.game.state.systemId };
    };
    captain.game._warzoneDutyContext = () => {
      const physical=this.vessels.get(captain.aboard);
      return {ship:physical?.ship||captain.game.state.ship,eligible:!!captain.session&&!!physical&&!physical.dockedAt&&!physical.destroyed&&physical.systemId===CROSSWIND_SYSTEM_ID};
    };
    const vessel = captain.aboard && this.vessels.get(captain.aboard);
    if (vessel) {
      this._syncCasualCrew(vessel);
      captain.game.state.systemId = vessel.systemId;
      // Taking a ship perspective leaves the same physical person at its helm.
      // Interior damage and other crew must see the same authored deck position.
      if (this._helm(captain, vessel)) Object.assign(captain.game.state.person, helmPoint(vessel), { vx: 0, vy: 0, moving: false, facing: 'up', weaponDrawn: false, aimManual: false, lastShot: null, attackUntil: 0 });
    }
    const room = this._room(captain.game.state.systemId);
    captain.game.bindSharedWorld(room.runtime, room.record, captain.id); this._bindExploration(captain); captain.game._playerName = captain.name; room.lastActive = now(); return room;
  }
  _prepareExploration(captain, bodyId, siteId, {arriving=false}={}) {
    const game=captain.game, body=game.system.bodies.find(value=>value.id===bodyId), candidate=body&&explorationLocation(body,siteId,this.seed),context=candidate&&militarySiteLocation(game,body,candidate,{allowPaused:true});
    if(!context?.ok)return null;
    const {location,key}=context;
    const firstBind=!this.normalizedSites.has(key);
    if(firstBind){
      this.sites[key]=createSiteState(location.site,this.sites[key]||game.state.exploration?.encounter);
      this.normalizedSites.add(key);
    }
    const ground=this.sites[key]?.warzoneGround;
    if(ground&&(firstBind||arriving||game.state.exploration?.key!==key)&&![...this.captains.values()].some(other=>other!==captain&&other.session&&other.game.state.exploration?.key===key)){
      const elapsed=ground.lastActiveAt?Math.max(0,(now()-ground.lastActiveAt)/1000):0;
      if(elapsed>.25)catchUpWarzoneGround(this.sites[key],elapsed,generateSurface(location.site.outdoor?body:location,this.seed,game.state.flags));
      ground.lastActiveAt=now();
    }
    // An arriving explorer starts a fresh unfinished attempt when nobody is
    // still fighting inside. Active reloads keep the saved creature wounds.
    if(game.state.exploration?.key!==key)this._resetAbandonedSite(key);
    game.state.explorationRecords=this.sites;
    return this.sites[key];
  }
  _resetAbandonedSite(key) {
    const encounter=key&&this.sites[key];
    if(!encounter?.monsters?.some(isBellwether)&&!encounter?.field?.foreman)return false;
    if([...this.captains.values()].some(c=>c.session&&c.game.state.exploration?.key===key&&c.game.state.person.health>0&&!c.game.state.person.down))return false;
    const changed=resetSiteBoss(encounter);
    // A disconnected client must not replay an earlier attempt's boss cues when
    // it reconnects after the creature has already gone dormant again.
    for(const captain of this.captains.values()){
      captain.events=captain.events.filter(event=>!['monster-revealed','bellwether-attack'].includes(event.type)||event.siteId!==encounter.id);
      captain.game.events=captain.game.events.filter(event=>!['monster-revealed','bellwether-attack'].includes(event.type)||event.siteId!==encounter.id);
    }
    return changed;
  }
  _bindExploration(captain) {
    captain.game.state.explorationRecords=this.sites;
    captain.game.activateWarzoneSurface();
    const active=captain.game.state.exploration;
    const previous=captain._boundSiteKey;captain._boundSiteKey=active?.key||null;
    if(previous&&previous!==captain._boundSiteKey)this._resetAbandonedSite(previous);
    if(!active)return;
    const encounter=this._prepareExploration(captain,active.bodyId,active.siteId,{arriving:previous!==active.key});
    if(encounter){active.encounter=encounter;if(encounter.field&&captain.game.state.interior?.kind==='site')captain.game.state.interior.location.field=encounter.field;}
  }
  _stepExplorations(captains,dt) {
    const groups=new Map();
    for(const captain of captains){const active=captain.game.state.exploration;if(!active)continue;if(!groups.has(active.key))groups.set(active.key,[]);groups.get(active.key).push(captain);}
    for(const [key,crew] of groups){
      const leader=crew[0],encounter=leader.game.state.exploration.encounter,surface=this._surface(leader);
      const boss=encounter.monsters.some(isBellwether)||!!encounter.field?.foreman,military=leader.game.state.interior?.location?.site?.military,participants=boss||military||encounter.field||encounter.warzoneGround||surface.site?.expedition?crew.filter(c=>c.session):crew;
      const events=stepSiteEncounter(encounter,participants.map(c=>c.game.explorationParticipant(c.appliedInput||EMPTY_INPUT)),dt,surface);
      if(encounter.warzoneGround)encounter.warzoneGround.lastActiveAt=now();
      for(const captain of crew){
        const game=captain.game;game.recordExplorationEvents(captain.session?events:events.filter(event=>!['monster-revealed','bellwether-attack','quiet-earth-beat'].includes(event.type)));
        if(military&&captain.session&&game.state.person.health>0&&!game.state.person.down){
          game.recordMilitaryFieldPresence?.(dt);
          const operation=this._militaryOperation(captain),site=game.state.interior?.location?.site;
          if(operation?.phase==='active'&&site?.operationId===operation.id){
            for(const event of events)if(event.type==='person-hit'&&event.siteId===encounter.id&&operation.members[event.attackerId]&&encounter.monsters.some(enemy=>enemy.id===event.targetId))game.observeMilitaryEvent('ground-hit',{operationId:operation.id,siteId:site.id,objectiveId:site.training?'hits':'damage',amount:site.training?1:event.damage,token:site.training?event.targetId:event.id,team:true});
            if(site.training)for(const enemy of encounter.monsters)if(enemy.health<=0)game.observeMilitaryEvent('ground-hit',{operationId:operation.id,siteId:site.id,objectiveId:'hits',amount:1,token:enemy.id,team:true});
            if(encounter.cleared)game.observeMilitaryEvent('ground-clear',{operationId:operation.id,siteId:site.id,objectiveId:'clear',token:`${operation.id}:clear`,team:true});
            if(encounter.objectives?.[site.objectiveId])game.observeMilitaryEvent('ground-objective',{operationId:operation.id,siteId:site.id,objectiveId:site.objectiveId,token:`${operation.id}:objective:${site.objectiveId}`,team:true});
          }
        }
        if(game.state.person.health<=0){game._siteDownTime=(game._siteDownTime||0)+dt;if(game._siteDownTime>=2.5){game._returnFromSite(true);captain.surfaceCache=null;}}
        else game._siteDownTime=0;
      }
      if(boss)this._resetAbandonedSite(key);
    }
  }
  _actor(vessel) {
    this._syncCasualCrew(vessel);
    const owner = this.captains.get(vessel.ownerId), beneficiary = this.captains.get(vessel.occupation?.controllerId) || this.captains.get(vessel.boardingLeaderId) || owner, room = this._room(vessel.systemId), primary = vessel.id === owner.ownedVesselId;
    if (!vessel.actor) vessel.actor = Game.fromSave({ ...owner.game.save(), multiplayer:{serverAuthoritative:true,ownedVesselId:owner.ownedVesselId,aboardVesselId:vessel.id}, systemId: vessel.systemId, mode: 'ship', locationId: null, interior: null, boarding: null, ship: vessel.ship, worlds: {} });
    const actor = vessel.actor;
    actor.state.custody=null;
    actor._solInterceptionContext=()=>this._quarantineContext(vessel);
    actor.netOnCordonCapture=details=>this._captureSolVessel(vessel,actor,details);
    actor.state.stationView=null;
    const commander=this.captains.get(vessel.helmOwner)||this.captains.get(vessel.occupation?.controllerId)||beneficiary;
    // Private knowledge used in the decision stays on the actual captain.
    actor._watchCaptain=commander.aboard===vessel.id&&commander.session?commander.game:null;
    actor.state.warzone=commander.game.state.warzone;
    actor.warzoneFaction=()=>vessel.npcEnemyId&&!vessel.captured?this._enemyFor(vessel)?.faction||null:commander.game.warzoneFaction();
    actor.warzoneHostilities=()=>[...new Set([...(vessel.warzoneHostileFactions||[]),...commander.game.warzoneHostilities()])];
    actor.recordWarzoneAggression=(factionId,details)=>{
      vessel.warzoneHostileFactions=[...new Set([...(vessel.warzoneHostileFactions||[]),factionId])].filter(id=>['freewake','meridian'].includes(id));
      return commander.game.recordWarzoneAggression(factionId,details);
    };
    actor.recordWarzoneDamage=(factionId,damage)=>{if(commander.session&&commander.aboard===vessel.id)commander.game.recordWarzoneDamage(factionId,damage);};
    actor.stepWarzoneDuty=(dt,context)=>commander.game.stepWarzoneDuty(dt,{...context,eligible:context.eligible&&!!commander.session&&commander.aboard===vessel.id});
    actor.state.openingMission = null;
    actor.recordOpeningMining = (ore, rock) => {
      const miner = this.captains.get(vessel.helmOwner);
      if (miner?.session && this._helm(miner, vessel) && miner.ownedVesselId === vessel.id && !vessel.destroyed && vessel.ship.hull > 0 && miner.game.state.person.health > 0 && !miner.game.state.person.down) miner.game.recordOpeningMining(ore, rock);
    };
    actor.state.multiplayer={serverAuthoritative:true,ownedVesselId:owner.ownedVesselId,aboardVesselId:vessel.id};
    // A physical hull is screened using its own permit and people actually
    // aboard. An absent owner's personal investigation cannot clear it.
    actor._solExpeditionClearance=()=>({...this._solClearanceForVessel(vessel),authoritative:true});
    actor._solConductReview=()=>solCordonReview(this.rooms.get('sol')?.runtime||this.worlds.sol?.record,vessel.id);
    actor.state.npcContract = this._militaryContract(vessel) || (vessel.npcContractId === owner.game.state.npcContract?.id ? owner.game.state.npcContract : null);
    actor.state.npcContractHistory = owner.game.state.npcContractHistory;
    actor._directorShared=this.director;
    actor.state.narrative=owner.game.state.narrative;actor.state.professions=owner.game.state.professions;
    actor.recordPassengerDamage=amount=>{if(primary)owner.game.recordPassengerDamage(amount);};
    for (const field of HOST_FIELDS) if (!['cargo', 'upgrades', 'crew', 'formerCrew', 'memorial', 'boarding', 'boardingHistory'].includes(field)) actor.state[field] = beneficiary.game.state[field];
    const inventory = this._inventoryFor(vessel);
    for (const field of ['cargo', 'upgrades', 'crew', 'formerCrew', 'memorial', 'boardingHistory']) actor.state[field] = inventory[field];
    actor.state.boarding = vessel.pvp ? null : vessel.boarding || null;
    actor.state.ship = vessel.ship; actor.state.credits = beneficiary.game.state.credits; actor._creditBaseline = beneficiary.game.state.credits; actor._economyCaptainId = beneficiary.id;
    ensureDamageControl(vessel.ship);
    actor._damageHullOverride=vessel.ship;
    actor._npcWorkers=[...this.captains.values()].filter(c=>c.aboard===vessel.id).map(c=>c.game);
    actor._navyOnlineWorkers=[...this.captains.values()].filter(c=>c.session&&c.aboard===vessel.id&&c.game.state.person.health>0&&!c.game.state.person.down&&['weapons','scanner','engineering'].some(role=>this._canRole(c,vessel,role))).map(c=>c.game);
    actor._navyCanDuty=(worker,role)=>{const captain=this.captains.get(worker.playerId);return !!captain?.session&&captain.aboard===vessel.id&&this._canRole(captain,vessel,role);};
    actor._navyTransfer=(systemId,point)=>this._transferNavyVessel(vessel,actor,systemId,point);
    // Exterior suit coordinates are not compartment coordinates. Interior
    // fire and impact exposure must never damage a worker through that map.
    actor._damageHumans=actor._npcWorkers.filter(game=>game.state.interior?.kind!=='eva');
    actor._damageCrewPositions=vessel.pvp?.crewActors||inventory.crew.filter(member=>Number.isFinite(member.x)&&Number.isFinite(member.y)).map(member=>({crewId:member.id,x:member.x,y:member.y}));
    actor._navyCrewInCombat=vessel.pvp?.phase==='active';
    actor.netOnInteriorCasualty=game=>{
      const captain=[...this.captains.values()].find(c=>c.game===game&&c.aboard===vessel.id);
      if(captain)this._recoverCaptain(captain,`Your emergency medical beacon brought you to a safe berth. ${vessel.name} remains damaged where you left it.`,{sourceKind:'interior-casualty'});
    };
    actor.state.character = (this.captains.get(vessel.helmOwner)||beneficiary).game.state.character;
    actor.state.exploration=null; actor.state.explorationRecords={};
    actor.state.systemId = vessel.systemId; actor.state.mode = vessel.dockedAt ? 'person' : 'ship'; actor.state.locationId = vessel.dockedAt || null;
    actor.state.interior = null; actor.state.person = owner.aboard === vessel.id ? owner.game.state.person : { x: 0, y: 0, health: 100, facing: 'up' };
    if(vessel.npcContractId&&actor.state.npcContract?.active){actor.state.mode='person';actor.state.locationId=`ship:${vessel.id}`;actor.state.interior={kind:'ship',location:this._locationForVessel(vessel,owner)};}
    const leader = this.captains.get(vessel.boardingLeaderId), assaultPresent = leader?.aboard === vessel.id && leader.game.state.mode === 'person' && leader.game.state.interior?.kind === 'enemy';
    if (vessel.combatInterior && vessel.boarding?.kind === 'assault' && assaultPresent) { actor.state.interior = clone(vessel.combatInterior); actor.state.mode = 'person'; actor.state.locationId = `ship:${vessel.id}`; actor.state.person = leader.game.state.person; }
    actor.state.pendingEncounter = null; actor.state.nextEncounterAt = Infinity;
    actor.state.ship.humanOccupants = [...this.captains.values()].filter(c => c.aboard === vessel.id).length;
    actor.bindSharedWorld(room.runtime, room.record, beneficiary.id); actor.netVesselId = vessel.id; actor.netTargetEligible = !vessel.dockedAt && !vessel.destroyed;
    actor._boardingLeaderId = vessel.boardingLeaderId || vessel.helmOwner || owner.id; actor._playerName = this.captains.get(actor._boardingLeaderId)?.name || owner.name;
    actor.startBoarding = enemyId => {
      if (vessel.pvp?.phase === 'active' || vessel.npcOccupied) return fail('A boarding party already contests this deck.', 'boarding');
      const result = Game.prototype.startBoarding.call(actor, enemyId);
      if (result.ok) { vessel.pvp = null; vessel.boardingLeaderId = vessel.helmOwner || actor._boardingLeaderId; }
      return result;
    };
    actor.netCanDamage = other => this._shipsHostile(vessel, this.vessels.get(other.netVesselId || other.state.ship.id));
    actor._damageShip = (amount, details = {}) => {
      if(vessel.systemId!=='sol')return Game.prototype._damageShip.call(actor,amount,details);
      const ship = actor.state.ship, before = finite(ship.hull) + finite(ship.shield);
      const cordon = details.solCordon === true || details.bullet?.solCordon === true || room.runtime.enemies.some(enemy => enemy.solCordon && [details.sourceId, details.sourceVesselId].includes(enemy.id));
      const result = Game.prototype._damageShip.call(actor, amount, details);
      if (before > finite(ship.hull) + finite(ship.shield)) {
        const field = cordon ? 'solCordonHitRemaining' : 'solIndependentHitRemaining';
        vessel[field] = Math.max(finite(vessel[field]), finite(actor._hitTimer));
      }
      return result;
    };
    actor.netOnShipDestroyed = details => this._destroyVessel(vessel, details);
    actor.netOnHullDamaged = details => {
      if(!vessel.npcEnemyId||vessel.captured)return;
      const enemy=this._enemyFor(vessel);if(!enemy)return;
      enemy.hp=vessel.ship.hull;enemy.maxHp=vessel.ship.maxHull;
      recordDirectorDamage(this.director,enemy,details.sourceId,details.hullDamage);
      if(enemy.warzone){
        const gunner=this.captains.get(details.sourceId),source=this.vessels.get(details.sourceVesselId);
        if(gunner){
          const helm=source&&(this.captains.get(source.helmOwner)||this.captains.get(source.ownerId));
          for(const worker of new Set([gunner,helm?.session&&helm.aboard===source?.id?helm:null].filter(Boolean))){worker.game.recordWarzoneAggression(enemy.faction,{targetId:enemy.id});worker.game.recordWarzoneDamage(enemy.faction,details.hullDamage);}
          if(source)source.warzoneHostileFactions=[...new Set([...(source.warzoneHostileFactions||[]),enemy.faction])];
        }
      }
      if(enemy.warzone&&enemy.hp<=0)notifyWarzoneDestroyed(room.runtime,enemy,{sourceId:details.sourceId,byPlayer:!!this.captains.get(details.sourceId)});
    };
    actor.netOnBoardedTargetDestroyed = () => this._destroyVessel(vessel);
    actor.netOnBoardingLost = boarding => {
      if (boarding.kind === 'defense') { vessel.npcOccupied = true; vessel.npcHostile = true; vessel.occupation = { boarderId: boarding.targetId, controllerId: null, contested: true }; }
      const occupants=[...this.captains.values()].filter(captain=>captain.aboard===vessel.id),owners=[...this.captains.values()].filter(captain=>captain.ownedVesselId===vessel.id&&this._hostileOccupied(vessel));
      const contexts=this._vesselRecoveryContexts(vessel,[...new Set([...occupants,...owners])],{sourceKind:'deck-defeat'});
      for(const captain of occupants)this._recoverCaptain(captain, `Your escape capsule reached a safe port. ${vessel.name} remains damaged and occupied in space.`,{context:contexts.get(captain.id)});
      for(const captain of owners)this._detachLostVessel(captain,vessel,{context:contexts.get(captain.id)});
      return true;
    };
    return actor;
  }
  _syncActor(vessel) {
    const owner = this.captains.get(vessel.ownerId), actor = vessel.actor; if (!actor || !owner) return;
    const previousDock = vessel.dockedAt;
    const beneficiary = this.captains.get(actor._economyCaptainId) || owner;
    beneficiary.game.state.credits += actor.state.credits - (actor._creditBaseline ?? actor.state.credits); actor.state.credits = beneficiary.game.state.credits; actor._creditBaseline = actor.state.credits;
    vessel.ship = actor.state.ship;
    if(vessel.npcContractId&&actor.state.npcContract){
      vessel.dockedAt=actor.state.npcContract.dockedAt;
      const operation=this.militaryOperations.operations[vessel.militaryOperationId];
      if(operation){
        operation.contract=actor.state.npcContract;
        for(const id of Object.keys(operation.members)){
          const member=this.captains.get(id);
          if(member&&!operation.members[id].settled&&!operation.contract.military?.participants?.[id]?.settled&&member.game.state.militaryCareer?.active?.operationId===operation.id)member.game.state.npcContract=operation.contract;
        }
      }else{owner.game.state.npcContract=actor.state.npcContract.active?actor.state.npcContract:null;owner.game.state.npcContractHistory=actor.state.npcContractHistory;}
    }
    const primary = vessel.id === owner.ownedVesselId, inventory = this._inventoryFor(vessel);
    if (primary) owner.game.state.ship = vessel.ship;
    for(const captain of this.captains.values())if(captain.aboard===vessel.id)captain.game.state.cosmicWarning=actor.state.cosmicWarning||null;
    for (const key of ['cargo', 'upgrades', 'crew', 'formerCrew', 'boardingHistory', 'memorial']) if (actor.state[key] !== undefined) inventory[key] = actor.state[key];
    if (!vessel.pvp) vessel.boarding = actor.state.boarding;
    if (primary) owner.game.state.boarding = owner.aboard === vessel.id ? vessel.boarding : null;
    if (vessel.boarding?.phase === 'active' && vessel.boarding.kind === 'defense' && vessel.lastBoardingId !== vessel.boarding.id) {
      vessel.lastBoardingId = vessel.boarding.id;
      const helm = this.captains.get(vessel.helmOwner);
      if (helm?.aboard === vessel.id) this._cabin(helm, vessel);
      vessel.helmOwner = null;
    }
    const boarding = vessel.boarding;
    if (boarding && boarding.phase !== 'active' && vessel.lastBoardingOutcome !== `${boarding.id}:${boarding.phase}`) {
      vessel.lastBoardingOutcome = `${boarding.id}:${boarding.phase}`;
      if (boarding.phase === 'won') {
        vessel.npcOccupied = false; vessel.npcHostile = false;
        if (vessel.npcEnemyId && boarding.kind === 'assault') {
          const leader = this.captains.get(vessel.boardingLeaderId), team = this._captainTeam(leader, vessel);
          const allies = [...this.captains.values()].filter(captain => captain.aboard === vessel.id && this._captainTeam(captain, vessel) === team);
          vessel.captured = true; if (leader) vessel.ownerId = leader.id;
          for (const captain of allies) {
            captain.boardingTeam = vessel.ownerId;
            if (captain.id !== vessel.ownerId && !Object.hasOwn(vessel.grants, captain.id)) vessel.grants[captain.id] = { allowed: true, roles: ['security'], allowBunk: false };
          }
          vessel.occupation = { boarderId: vessel.boardingLeaderId, controllerId: vessel.boardingLeaderId, controllerTeam: vessel.ownerId, contested: false };
        }
        for (const captain of this.captains.values()) if (captain.aboard === vessel.id && (captain.game.state.person.health <= 0 || captain.game.state.person.down)) { this._recoverCaptain(captain,'Your crew secured the deck while medics evacuated you.'); }
      }
    }
    this._linkNpcVessel(vessel);
    const events = actor.drainEvents();
    for (const captain of this.captains.values()) {
      if (captain.aboard === vessel.id) captain.events.push(...events);
      // Internal station reports stay aboard. Legacy contract announcements
      // and other ownership events retain their absent-owner delivery.
      else if (captain.id === owner.id) captain.events.push(...events.filter(event => event.type !== 'crew-duty' || !event.vesselId));
    }
    if (vessel.dockedAt && vessel.dockedAt !== previousDock) this._notifyDockedCrew(vessel);
  }
  _solClearanceForVessel(vessel) {
    if(!vessel||vessel.destroyed||!(vessel.ship?.hull>0))return {entry:false,landing:false};
    const permits=[vessel.solClearance||{},...([...this.captains.values()].filter(other=>other.aboard===vessel.id).map(other=>personalSolClearance(other.game)))];
    const entry=permits.some(value=>value.entry===true);
    return {entry,landing:entry&&permits.some(value=>value.landing===true)};
  }
  _solClearanceFor(captain, vessel = this.vessels.get(captain.aboard || captain.portVesselId)) {
    const state=captain.game.state;
    if(!vessel||vessel.destroyed||!(vessel.ship?.hull>0)||vessel.systemId!==state.systemId)return {entry:false,landing:false};
    if(captain.aboard!==vessel.id&&(captain.portVesselId!==vessel.id||!vessel.dockedAt||vessel.dockedAt!==state.locationId||state.interior||!this._canBoard(captain,vessel)))return {entry:false,landing:false};
    return this._solClearanceForVessel(vessel);
  }
  _withShip(captain, vessel, callback, { forceShip = false } = {}) {
    this._syncCasualCrew(vessel);
    const fields = ['cargo', 'upgrades', 'crew', 'formerCrew', 'memorial', 'boardingHistory'], inventory = this._inventoryFor(vessel), game = captain.game, state = game.state;
    const original = Object.fromEntries(['ship', ...fields].map(key => [key, state[key]])), mode = state.mode, multiplayer=state.multiplayer, permittedVessel=game._permittedVessel;
    const berthMethods = ['narrativeBerths', 'professionBerths'].map(key => [key, Object.getOwnPropertyDescriptor(game, key)]);
    const primary = captain.id === vessel.ownerId && captain.ownedVesselId === vessel.id;
    vessel.ship.humanOccupants = Math.max(1, [...this.captains.values()].filter(other => other.aboard === vessel.id).length);
    state.ship = vessel.ship; for (const field of fields) state[field] = inventory[field];
    state.multiplayer={serverAuthoritative:true,ownedVesselId:captain.ownedVesselId,aboardVesselId:vessel.id,crewRole:captain.crewRole,weaponsAllowed:this._canRole(captain,vessel,'weapons'),crewOrdersAllowed:this._crewOrdersAllowed(captain,vessel),dockedAt:vessel.dockedAt||null,solClearance:this._solClearanceFor(captain,vessel)};game._permittedVessel=vessel.ship;
    // Reservations belong to their physical carrier; the underlying quests and
    // patients remain on the captain who accepted them, including a visiting pilot.
    game.narrativeBerths = () => this._passengerBerths(vessel).narrative;
    game.professionBerths = () => this._passengerBerths(vessel).professions;
    if (forceShip) state.mode = 'ship';
    try { return callback(); } finally {
      vessel.ship = state.ship; for (const field of fields) inventory[field] = state[field];
      if (!primary) for (const [key, value] of Object.entries(original)) state[key] = value;
      if(multiplayer===undefined)delete state.multiplayer;else state.multiplayer=multiplayer;game._permittedVessel=permittedVessel;
      for (const [key, descriptor] of berthMethods) { if (descriptor) Object.defineProperty(game, key, descriptor); else delete game[key]; }
      if (forceShip) state.mode = mode;
    }
  }
  _inCombat(vessel, { ignoreSolCordon = false } = {}) {
    if (!vessel || vessel.dockedAt) return false;
    const room = this.rooms.get(vessel.systemId);
    if(vessel.boarding?.phase==='active'||vessel.pvp?.phase==='active')return true;
    if(ignoreSolCordon&&(vessel.occupation?.contested||this._hostileOccupied(vessel)||finite(vessel.solIndependentHitRemaining)>0))return true;
    if(vessel.actor?._hitTimer>0&&(!ignoreSolCordon||finite(vessel.solCordonHitRemaining)<=0))return true;
    return !!room?.runtime.enemies.some(enemy=>enemy.hp>0&&enemy.active&&distance(enemy,vessel.ship)<700&&
      (!enemy.solCordon||!ignoreSolCordon&&enemy.targetVesselId===vessel.id)&&
      (!enemy.warzone||enemy.warzoneTargetKind==='player'&&enemy.targetVesselId===vessel.id));
  }
  _warzoneCeasefireContext(captain) {
    const vessels = [...new Set([captain.portVesselId, captain.ownedVesselId])].map(id => this.vessels.get(id)).filter(vessel =>
      vessel && vessel.systemId === CROSSWIND_SYSTEM_ID && vessel.dockedAt === CROSSWIND_BODY_IDS.orsa && !vessel.destroyed &&
      (vessel.ownerId === captain.id || vessel.occupation?.controllerId === captain.id || this._canRole(captain, vessel, 'helm')));
    const contested = vessels.some(vessel => vessel.boarding?.phase === 'active' || vessel.pvp?.phase === 'active' || vessel.occupation?.contested || vessel.npcOccupied || vessel.actor?._hitTimer > 0);
    return { vessels, hostileFactions: [...new Set(vessels.flatMap(vessel => vessel.warzoneHostileFactions || []))], reason: contested ? 'Resolve the boarding action or immediate attack on your ship before requesting a ceasefire.' : null };
  }
  _canBoard(captain, vessel) { if(vessel?.impound||captain.game.state.custody?.phase==='detained')return false; if(vessel?.npcContractId){const member=this._militaryContract(vessel)?.military?.participants?.[captain.id];return !vessel.destroyed&&!this._hostileOccupied(vessel)&&captain.game.state.npcContract?.active&&captain.game.state.npcContract.id===vessel.npcContractId&&(!vessel.militaryOperationId||!!member&&!member.settled&&!member.withdrawn&&vessel.grants[captain.id]?.allowed===true);} if (vessel && !vessel.destroyed && !vessel.npcOccupied && vessel.occupation?.controllerId === captain.id && !vessel.occupation.contested) return true; return !!vessel && !vessel.destroyed && !this._hostileOccupied(vessel) && (vessel.ownerId === captain.id || (vessel.grants[captain.id] ? vessel.grants[captain.id].allowed === true : vessel.allowCrew)); }
  _friendlyBoardingCheck(captain, vessel) {
    const game = captain.game, source = this.vessels.get(captain.aboard);
    if (game.state.npcContract?.active) return fail('Complete your crew watch or request a return to port through Crew duty before changing vessels.', 'contract');
    if (!vessel || !this._canBoard(captain, vessel)) return fail('The owner must allow you aboard this vessel.', 'permission');
    if (vessel.systemId !== game.state.systemId) return fail('Travel to the same system before boarding.', 'location');
    if (captain.aboard === vessel.id && game.state.interior?.kind === 'ship') return fail('You are already aboard.', 'duplicate');
    if (this._inCombat(vessel) || this._inCombat(source)) return fail('Finish the immediate fight before transferring between ships.', 'combat');
    const samePort = vessel.dockedAt && game.state.mode === 'person' && !game.state.interior && game.state.locationId === vessel.dockedAt;
    if(samePort&&game.state.exploration?.outdoor&&!this._nearTypes(captain,['exit']))return fail('Return to the landing shuttle before boarding a ship.','distance');
    if (!samePort) {
      const departure = this._boardingDeparture(captain, source); if (departure) return departure;
      if (vessel.dockedAt || distance(vessel.ship, source.ship) >= 220 + Math.max(vessel.ship.radius || 0, source.ship.radius || 0)) return fail('Meet at the same port or approach within tether range.', 'distance');
      if (Math.hypot(vessel.ship.vx || 0, vessel.ship.vy || 0) >= 90) return fail('Wait for the target to slow before crossing the tether.', 'speed');
    }
    if (!this._hasBerth(captain, vessel)) return fail('This vessel has no free berth. Human and hired crew share its capacity.', 'capacity');
    return null;
  }
  _passengerBerths(vessel) {
    const counts = { narrative: 0, professions: 0 };
    for (const captain of this.captains.values()) {
      const view = { _earthSurvivors:this.earthSurvivors, state: { ship: vessel.ship, narrative: captain.game.state.narrative, professions: captain.game.state.professions } };
      // Use the unbound rules so an active _withShip scope cannot count the
      // aggregate again for another captain or move passengers between hulls.
      counts.narrative += Game.prototype.narrativeBerths.call(view);
      counts.professions += Game.prototype.professionBerths.call(view);
    }
    counts.narrative+=this._earthSurvivorBerths(vessel);
    return counts;
  }
  _syncCasualCrew(vessel) {
    if (!vessel?.ship?.casualCrew || vessel.destroyed || vessel.ship.destroyed || vessel.boarding?.phase === 'active' || vessel.pvp?.phase === 'active') return null;
    const inventory = this._inventoryFor(vessel), humans = [...this.captains.values()].filter(c => c.aboard === vessel.id);
    const humanRoles = humans.filter(c => (c.session || c.disconnectUntil > now()) && this._canRole(c, vessel, c.crewRole)).map(c => roleName(c.crewRole));
    const passengers = this._passengerBerths(vessel), humanCount = Math.max(1, humans.length);
    const state = { ...inventory, ship: vessel.ship };
    const result = reconcileCasualCrew(state, { humanCount, humanRoles, reservedBerths: rescuedBerthCount(vessel.ship) + passengers.narrative + passengers.professions });
    vessel.ship.humanOccupants = humanCount;
    inventory.crew = state.crew;
    if (result.changed) {
      // A roster handover changes bonuses without repairing damage or charging
      // another captain's parked hull. Reserve crew stay with this exact ship.
      Game.prototype._updateStats.call({ state }, false);
      if (vessel.actor) { vessel.actor.state.crew = inventory.crew; vessel.actor.state.ship = vessel.ship; }
      for (const captain of humans) captain.surfaceCache = null;
      this.markDirty();
    }
    return result;
  }
  _berthsUsed(vessel) {
    const humans = [...this.captains.values()].filter(other => other.aboard === vessel.id).length;
    const hired = this._crewFor(vessel).filter(member => !member.serviceCrew && !member.dead && (member.health ?? 100) > 0).length;
    const passengers = this._passengerBerths(vessel), reserved = rescuedBerthCount(vessel.ship) + passengers.narrative + passengers.professions;
    return humans + hired + reserved;
  }
  _casualBerths(vessel) { return this._crewFor(vessel).filter(member => isCasualCrew(member) && !member.dead && member.status !== 'dead' && (member.health ?? 100) > 0).length; }
  _hasBerth(captain, vessel) { return this._berthsUsed(vessel) - this._casualBerths(vessel) + (captain.aboard === vessel.id ? 0 : 1) <= getShipClass(vessel.ship.classId).berths; }
  _crewAshore(vessel, departingCaptainId = null) {
    if (!vessel?.dockedAt) return [];
    return [...this.captains.values()].filter(c => c.id !== departingCaptainId && c.session && !c.aboard && c.portVesselId === vessel.id && c.game.state.mode === 'person' && c.game.state.systemId === vessel.systemId && (c.game.state.exploration?.bodyId || c.game.state.locationId) === vessel.dockedAt && c.game.state.person.health > 0 && !c.game.state.person.down && this._canBoard(c, vessel)).map(c => ({ captainId: c.id, name: c.name }));
  }
  _departureCheck(captain, vessel, args = {}) {
    const crewAshore = this._crewAshore(vessel, captain.id);
    if (crewAshore.length && args.leaveCrewBehind !== true) return { ...fail(`${crewAshore.map(c => c.name).join(', ')} ${crewAshore.length === 1 ? 'is' : 'are'} still ashore. Wait for your crew to board, or explicitly depart without them.`, 'crew-ashore'), vesselId: vessel.id, crewAshore };
    return null;
  }
  _refreshCrewPermission(vessel, guest) {
    const allowed = this._canBoard(guest, vessel);
    if (!allowed && guest.portVesselId === vessel.id) guest.portVesselId = null;
    if (guest.aboard !== vessel.id || this._captainTeam(guest, vessel) !== vessel.ownerId) return;
    if (allowed && this._canRole(guest, vessel, guest.crewRole)) return;
    if (vessel.helmOwner === guest.id) vessel.helmOwner = null;
    const point = { x: guest.game.state.person.x, y: guest.game.state.person.y };
    if (!allowed && vessel.dockedAt) this._landCharacter(guest, vessel.systemId, vessel.dockedAt);
    else if (guest.game.state.mode === 'ship' || !allowed) { this._cabin(guest, vessel); Object.assign(guest.game.state.person, safeCabinPoint(cabinLayout(vessel.ship.classId), point)); }
    guest.crewRole = 'passenger'; guest.input = { ...EMPTY_INPUT }; guest.appliedInput = { ...EMPTY_INPUT };
    guest.events.push({ type: 'crew', text: allowed ? 'The owner changed your station access. You are still aboard as crew.' : 'The owner withdrew station access. You may disembark at the next port.' });
  }
  _canRole(captain, vessel, role) {
    if (!vessel || vessel.destroyed) return false;
    if (vessel.npcContractId) {
      const contract = captain.game.state.npcContract;
      const roles = contract?.military?.branchId === 'navy' && contract.id === vessel.npcContractId
        ? navyDutyRoles(captain.game, contract).filter(role => vessel.grants[captain.id]?.roles?.includes(role)) : vessel.grants[captain.id]?.roles || [];
      return this._canBoard(captain, vessel) && (role === 'passenger' || roles.includes(role));
    }
    if (vessel.occupation?.controllerId === captain.id && !vessel.occupation.contested) return true;
    if (this._hostileOccupied(vessel)) return false;
    return vessel.ownerId === captain.id || this._canBoard(captain, vessel) && (role === 'passenger' || (vessel.grants[captain.id] ? vessel.grants[captain.id].roles?.includes(role) : vessel.allowCrew && ['weapons', 'engineering', 'scanner', 'medical', 'security'].includes(role)));
  }
  _helm(captain, vessel) { return !!vessel && vessel.helmOwner === captain.id && captain.aboard === vessel.id && captain.game.state.mode === 'ship'; }
  _canIsolateBypass(c,v){
    const state=c?.game?.state;
    return !!(v && c?.session && c.aboard===v.id && v.systemId===state.systemId && !v.destroyed && !v.dockedAt && !v.npcContractId &&
      !v.impound && !v.occupation?.contested && v.pvp?.phase!=='active' && !v.npcOccupied && state.person.health>0 && !state.person.down &&
      (this._helm(c,v)||state.interior?.kind==='ship'&&state.interior.location?.vesselId===v.id) && this._canRole(c,v,'helm'));
  }
  _crewOrdersAllowed(captain, vessel = this.vessels.get(captain?.aboard)) {
    const state=captain?.game?.state;
    return !!(state&&captain.session&&vessel&&!vessel.npcContractId&&!vessel.destroyed&&vessel.ship.hull>0&&!vessel.impound&&!vessel.ship.impoundedBy&&
      captain.aboard===vessel.id&&state.systemId===vessel.systemId&&state.person.health>0&&!state.person.down&&!captain.game.medicalRecoveryActive()&&
      !state.npcContract?.active&&!vessel.occupation?.contested&&vessel.boarding?.phase!=='active'&&vessel.pvp?.phase!=='active'&&
      (this._helm(captain,vessel)||state.mode==='person'&&state.interior?.kind==='ship'&&state.interior.location?.vesselId===vessel.id)&&
      this._canRole(captain,vessel,'helm'));
  }
  _location(captain) {
    if(captain.game.state.interior?.kind==='eva'&&captain.aboard){
      const vessel=this.vessels.get(captain.aboard);
      if(vessel)return {...captain.game.state.interior.location,id:`eva:${vessel.id}`,vesselId:vessel.id,kind:'eva',name:`${vessel.name} · hull walk`,classId:vessel.ship.classId,shipClass:vessel.ship.classId,shipClassId:vessel.ship.classId,hull:vessel.ship.hull,maxHull:vessel.ship.maxHull};
    }
    if (['ship', 'enemy'].includes(captain.game.state.interior?.kind) && captain.aboard) {
      const vessel = this.vessels.get(captain.aboard);
      return { ...captain.game.state.interior.location, ...this._locationForVessel(vessel, captain) };
    }
    return captain.game.currentBody;
  }
  _npcTime(timestamp = now()) { return Math.max(0, (timestamp - this.createdAt) / 1000); }
  _socialTime(timestamp = now()) { return Math.max(0, (timestamp - this.socialEpochAt) / 1000); }
  _npcHoldsFor(captain, time = this._npcTime()) {
    const roomId = this.roomInfo(captain).id;
    for (const [key, entries] of this.npcHolds) {
      const active = entries.filter(hold => hold.resumeAt > time);
      if (active.length) this.npcHolds.set(key, active);
      else this.npcHolds.delete(key);
    }
    return this.npcHolds.get(roomId) || [];
  }
  _holdNpc(captain, entity, time = this._npcTime(), duration = ['mechanic', 'medic'].includes(entity.type) ? 60 : 24) {
    const surface = this._surface(captain, time), roomId = this.roomInfo(captain).id;
    const holds = this._npcHoldsFor(captain, time);
    // Repeated clicks do not keep an NPC frozen indefinitely. The next
    // conversation can stop their route again after they have caught up.
    if (holds.some(hold => hold.id === entity.id && hold.resumeAt > time)) return;
    const hold = makeNpcHold(surface, entity.id, time, duration);
    if (!hold) return;
    const next = holds.filter(value => value.id !== entity.id);
    next.push(hold);
    this.npcHolds.set(roomId, next.slice(-96));
    while (this.npcHolds.size > 128) this.npcHolds.delete(this.npcHolds.keys().next().value);
    updateNpcLife(surface, time, { holds: next });
    this.markDirty();
  }
  _npcView(captain, timestamp = now()) {
    const time = this._npcTime(timestamp), surface = captain.game.state.mode === 'person' ? this._surface(captain, time) : null;
    return { time, socialTime: this._socialTime(timestamp), sampledAt: timestamp, surfaceId: surface?.id || null, holds: surface ? clone(this._npcHoldsFor(captain, time)) : [] };
  }
  _surface(captain, time = this._npcTime()) {
    const location = this._location(captain); if (!location) return null;
    const encounter=captain.game.state.exploration?.encounter;
    if(encounter?.field&&captain.game.state.interior?.kind==='site')location.field=encounter.field;
    // Working crews move on their authoritative watch clock. Dynamic poses,
    // wounds and job progress are projected below, not used to rebuild the
    // whole cabin every time a navigator or repair team takes another step.
    const crewKey = (location.crew || []).map(member => member.serviceCrew
      ? { id: member.id, species: member.species, alive: !member.dead && member.status !== 'dead' && member.health > 0 }
      : member.crewDuty || member.damageControlJob
        ? { id: member.id, name: member.name, role: member.role, species: member.species, color: member.color, bunkIndex: member.bunkIndex, berthIndex: member.berthIndex, alive: !member.dead && member.status !== 'dead' && member.health > 0 }
        : member);
    const key = `${location.id}:${location.classId || ''}:${location.dockedAt || ''}:${!!location.evacuated}:${location.field?.revision||0}:${JSON.stringify(crewKey)}:${JSON.stringify(location.guests || [])}:${JSON.stringify(location.bunkAssignments || {})}`;
    if (captain.surfaceCache?.key !== key) captain.surfaceCache = { key, value: generateSurface(location, this.seed, captain.game.state.flags) };
    const surface = updateNpcLife(captain.surfaceCache.value, time, { holds: this._npcHoldsFor(captain, time) });
    syncNavyCrewSurface(surface, location.crew || []);
    syncActiveCrewSurface(surface, location.crew || []);
    const view=warzoneGroundSurfaceView(storySurfaceView(fieldSurfaceView(surface,encounter),encounter),captain.game.state.warzoneStories);
    syncRecoveredCrewSurface(view,captain.game);
    return view;
  }
  _ensurePersonPosition(captain, reset = false) {
    const surface = this._surface(captain); if (!surface) return;
    const vessel = this.vessels.get(captain.aboard);
    reconcileSurfacePosition(captain.game.state.person, surface, {
      reset,
      fallback: point => vessel && ['ship', 'enemy'].includes(captain.game.state.interior?.kind)
        ? safeCabinPoint(cabinLayout(vessel.ship.classId), point) : surface.spawn
    });
  }
  _entity(captain, entityId, types) {
    if (captain.game.state.mode !== 'person') return null;
    const surface = this._surface(captain); if (!surface) return null;
    const entity = entityId ? surface.entities.find(e => e.id === entityId) : nearestEntity(surface, captain.game.state.person, SURFACE_RANGE);
    if (!entity || entity.hidden || types && !types.includes(entity.type) || !interactionInRange(captain.game, surface, entity, SURFACE_RANGE)) return null;
    return entity;
  }
  _nearTypes(captain, types) {
    if (captain.game.state.mode !== 'person') return false;
    const surface = this._surface(captain);
    return !!surface?.entities.some(e => !e.hidden && types.includes(e.type) && interactionInRange(captain.game, surface, e, SURFACE_RANGE));
  }
  _atStation(captain, role) {
    if (captain.game.state.mode !== 'person' || captain.game.state.person.health <= 0 || captain.game.state.interior?.kind !== 'ship') return false;
    const wanted = ['weapons', 'security'].includes(role) ? 'security' : ['scanner', 'navigation'].includes(role) ? 'navigation' : role;
    return !!this._surface(captain)?.entities.some(entity => entity.data?.stationRole === wanted && distance(entity, captain.game.state.person) <= SURFACE_RANGE);
  }
  _gunneryActive(captain,vessel=this.vessels.get(captain.aboard)) {
    const game=captain.game;if(game.state.stationView!=='gunnery')return false;
    if(!vessel||vessel.dockedAt||captain.crewRole!=='weapons'||!this._canRole(captain,vessel,'weapons')||vessel.boarding?.phase==='active'||vessel.pvp?.phase==='active'){
      game.state.stationView=null;return false;
    }
    return this._withShip(captain,vessel,()=>game.validateGunnery());
  }
  _onBoardingDeck(captain, vessel) {
    return !!(vessel && (vessel.boarding || vessel.pvp) && captain.aboard === vessel.id && captain.game.state.mode === 'person' && ['ship', 'enemy'].includes(captain.game.state.interior?.kind));
  }
  _cabin(captain, vessel) {
    captain.game.state.stationView=null;
    captain.game.releaseWarzoneSurface();
    captain.game.state.exploration=null; captain.game.state.person.weaponDrawn=false;
    captain.aboard = vessel.id; captain.portVesselId = null; captain.game.state.systemId = vessel.systemId; captain.game.state.mode = 'person';
    captain.game.state.locationId = `ship:${vessel.id}`; captain.crewRole = 'passenger';
    this._syncCasualCrew(vessel);
    captain.game.state.interior = { kind: 'ship', location: this._locationForVessel(vessel, captain), returnLocation: null, returnShip: { x: vessel.ship.x, y: vessel.ship.y, vx: vessel.ship.vx, vy: vessel.ship.vy, angle: vessel.ship.angle } };
    this._bindCaptain(captain); this._ensurePersonPosition(captain, true); captain.game._flag('entered_cabin');
  }
  _locationForVessel(vessel, viewer = null) {
    this._syncCasualCrew(vessel);
    const owner = this.captains.get(vessel.ownerId), pirate = vessel.npcOccupied || vessel.npcHostile && !vessel.captured;
    const source = viewer && this.vessels.get(viewer.aboard || viewer.ownedVesselId), hostile = !!(pirate || viewer && (source?.id === vessel.id ? this._captainTeam(viewer, vessel) !== vessel.ownerId && vessel.occupation?.controllerId !== viewer.id : this._shipsHostile(source, vessel)));
    const ownerName = vessel.npcContractId?(this._crewFor(vessel).find(member=>member.role==='pilot')?.name||'Service captain'):pirate ? 'Pirate crew' : owner?.name || 'Independent crew', ownership = vessel.npcContractId?'crew':pirate ? 'hostile' : viewer?.id === vessel.ownerId ? 'owned' : viewer?.id === vessel.occupation?.controllerId ? 'commandeered' : hostile ? 'hostile' : 'crew';
    const dock = this._dockedBody(vessel);
    return { id: `ship:${vessel.id}`, vesselId: vessel.id, vesselName: vessel.name, ownerName, ownerId: vessel.ownerId, ownership, hostile,
      dockedAt: dock?.id || null, dockedName: dock?.name || null, dockedKind: dock?.kind || null,
      name: pirate ? `${vessel.name} · pirate deck` : `${vessel.name} · ${ownerName}’s deck`, kind: 'ship', biome: 'ship', classId: vessel.ship.classId, shipClass: vessel.ship.classId, shipClassId: vessel.ship.classId,
      crew: this._crewFor(vessel), guests:rescueOccupants(vessel.ship),bunkAssignments: vessel.bunks, systemId: vessel.systemId, npcContractId:vessel.npcContractId||null, faction: pirate ? this._enemyFor(vessel)?.faction || 'covenant' : 'freewake' };
  }
  _dockedBody(vessel) {
    if (!vessel?.dockedAt || !this.galaxy.some(system => system.id === vessel.systemId)) return null;
    return this._room(vessel.systemId).runtime.bodies.find(body => body.id === vessel.dockedAt && body.landable !== false && body.kind !== 'blackhole') || null;
  }
  _notifyDockedCrew(vessel) {
    const body = this._dockedBody(vessel); if (!body) return;
    for(const captain of this.captains.values())if(captain.aboard===vessel.id)captain.game.state.stationView=null;
    for (const captain of this.captains.values()) if (captain.aboard === vessel.id) captain.events.push({ type: 'crew', vesselId: vessel.id, dockedAt: body.id, text: `${vessel.name} is docked at ${body.name}. Use the entry airlock to go ashore.` });
  }
  _disembark(captain) {
    const game = captain.game, vessel = this.vessels.get(captain.aboard);
    if (!vessel || game.state.mode !== 'person' || !['ship', 'enemy'].includes(game.state.interior?.kind)) return fail('Step into the ship’s cabin and use its entry airlock to disembark.', 'mode');
    if (game.state.person.health <= 0 || game.state.person.down) return fail('You must be conscious to use the airlock.', 'incapacitated');
    const body = this._dockedBody(vessel);
    if (!body) return fail('The vessel must be docked at a station or landing before you can go ashore.', 'location');
    const airlock = cabinLayout(vessel.ship.classId).spawn;
    if (!Number.isFinite(game.state.person.x) || !Number.isFinite(game.state.person.y) || distance(game.state.person, airlock) > 70) return fail('Walk to the entry airlock to disembark.', 'distance');
    // The occupied physical hull supplies the destination. Leaving it never
    // needs its owner’s permission, a helm grant, or a surviving return tether.
    this._bindCaptain(captain);
    let settlement = null;
    const contract = game.state.npcContract;
    if (contract?.active) {
      if(vessel.militaryOperationId&&contract.vesselId===vessel.id){
        settlement=this._settleMilitaryParticipant(captain,vessel,{disembarkingAt:body});
        if(!settlement.ok)settlement=this._settleMilitaryParticipant(captain,vessel,{interrupted:true,disembarkingAt:body});
        game.state.npcContract=null;
      }else if (contract.vesselId === vessel.id && contract.employeeId === captain.id) {
        settlement = this._withShip(captain,vessel,()=>settleNpcContract(game, { ship: vessel.ship, disembarkingAt: body }));
        // Old or damaged accounting must not lock an otherwise usable airlock.
        // An invalid watch can end without minting wages or completion credit.
        if (!settlement.ok) settlement = this._withShip(captain,vessel,()=>settleNpcContract(game, { ship: vessel.ship, interrupted: true }));
        game.state.npcContract = null; vessel.actor = null;
      } else this._interruptNpcContract(captain);
    }
    if (vessel.helmOwner === captain.id) vessel.helmOwner = null;
    game.state.boarding = null;
    this._landCharacter(captain, vessel.systemId, body.id);
    const personalReturn = captain.portVesselId;
    // Remember this carrier even if boarding access has since been withdrawn.
    // That reference never grants permission to enter or pilot it again.
    captain.portVesselId = vessel.id; captain.surfaceCache = null;
    captain.input = { ...EMPTY_INPUT }; captain.appliedInput = { ...EMPTY_INPUT };
    Object.assign(game.state.person, { vx: 0, vy: 0, moving: false, weaponDrawn: false, aimTargetId: null, aimManual: false, lastShot: null, attackUntil: 0 });
    game.state.lastBodyId = body.id;
    this._refreshOccupation(vessel); this._linkNpcVessel(vessel);
    // A finished, empty employer leaves just as it does after collecting pay
    // through Crew duty. Ordinary carriers and occupied/contested hulls stay.
    const employerOwner = this.captains.get(vessel.ownerId), employerWatch = this._militaryContract(vessel)||employerOwner?.game.state.npcContract;
    const finishedEmployer = !!vessel.npcContractId && !(employerWatch?.active && employerWatch.id === vessel.npcContractId) && (vessel.militaryOperationId?Object.values(this.militaryOperations.operations[vessel.militaryOperationId]?.members||{}).every(member=>member.settled):employerOwner?.game.state.npcContractHistory?.some(entry => entry.id === vessel.npcContractId));
    const retained = [...this.captains.values()].some(other => other.aboard === vessel.id || other.ownedVesselId === vessel.id || other.home?.vesselId === vessel.id || other.returnVesselId === vessel.id);
    if (finishedEmployer && !retained && !vessel.destroyed && vessel.ship.hull > 0 && !vessel.npcEnemyId && !vessel.captured && !vessel.occupation?.controllerId && !this._hostileOccupied(vessel) && vessel.boarding?.phase !== 'active' && vessel.pvp?.phase !== 'active') {
      this.vessels.delete(vessel.id);
      for (const other of this.captains.values()) if (other.portVesselId === vessel.id) other.portVesselId = other === captain ? personalReturn : null;
    }
    return ok({ body, bodyId: body.id, systemId: vessel.systemId, vesselId: vessel.id, ...(settlement?.ok ? { wages: settlement.wages } : {}), text: `You disembark at ${body.name}.${settlement?.ok ? ` ${settlement.text}` : ''}` });
  }
  _landCharacter(captain, systemId, bodyId, position) {
    captain.game.state.stationView=null;
    captain.game.releaseWarzoneSurface();
    const previous = this.vessels.get(captain.aboard), remembered = this.vessels.get(captain.portVesselId), owned = this.vessels.get(captain.ownedVesselId);
    // A return berth belongs to passengers as well as permitted pilots.
    captain.portVesselId = [previous, remembered, owned].find(vessel => vessel?.dockedAt === bodyId && vessel.systemId === systemId && this._canBoard(captain, vessel))?.id || null;
    captain.game.state.exploration=null; captain.game.state.person.weaponDrawn=false;
    captain.aboard = null; captain.boardingTeam = null; captain.returnVesselId = null; captain.crewRole = 'passenger'; captain.game.state.systemId = systemId; captain.game.state.locationId = bodyId; captain.game.state.mode = 'person'; captain.game.state.interior = null;
    if (previous) {
      // A settlement reads the occupied hull before the person leaves. Refresh
      // that count after landing even when this ship has no Casual roster.
      previous.ship.humanOccupants = Math.max(1, [...this.captains.values()].filter(other => other.aboard === previous.id).length);
      this._syncCasualCrew(previous);
    }
    this._bindCaptain(captain); this._ensurePersonPosition(captain, true);
    if (position && isWalkable(this._surface(captain), position.x, position.y)) Object.assign(captain.game.state.person, position);
    captain.game.syncRecoveryReturn();
  }

  async command(captain, name, args = {}, requestId = '') {
    if (this.failed || this.conflicted || this.storageError) return fail('Durable storage is unavailable. No new action has been accepted.', 'storage');
    if (requestId) { const previous = captain.recentCommands.find(c => c.id === requestId); if (previous) { try { await this.flush(); return clone(previous.result); } catch { return fail('Storage has not confirmed this action yet.', 'storage-unconfirmed'); } } }
    if (!args || typeof args !== 'object' || Array.isArray(args)) return fail('Invalid action arguments.', 'protocol');
    let result;
    try { result = this._command(captain, name, args); if (result?.ok) captain.game.observeOpeningAction(name, args, result); } catch (error) { this.failed = true; this.onConflict(this, error); return fail('This realm must reload its last durable revision before continuing.', 'invalid-action'); }
    result ||= fail('Unknown action.', 'command');
    if (!result.ok) return result;
    captain.lastSeen = now();
    if (name !== 'setCameraPreferences') {
      this._bindCaptain(captain);
      captain.events.push(...captain.game.drainEvents()); if (captain.events.length > 80) captain.events.splice(0, captain.events.length - 80);
    }
    if (requestId) {
      const remembered = clone(result);
      if (name === 'gamblingAction') discardGamblingReplay(remembered.session);
      captain.recentCommands.push({ id: requestId, result: remembered });
      if (captain.recentCommands.length > 80) captain.recentCommands.shift();
    }
    const revision = this.markDirty();
    try { await this.flush(revision); } catch { return fail('The storage service has not confirmed this action. Reconnect before retrying.', 'storage-unconfirmed'); }
    return result;
  }

  _setCameraPreferences(c, args) {
    const values = () => ({ cameraPreferences: clone(c.cameraPreferences), cameraRevision: c.cameraRevision });
    const keys = Object.keys(args), zoomKeys = keys.filter(key => key === 'shipZoom' || key === 'personZoom');
    if (!zoomKeys.length || keys.some(key => !['shipZoom', 'personZoom', 'expectedRevision'].includes(key)) ||
        !Number.isSafeInteger(args.expectedRevision) || args.expectedRevision < 0 ||
        zoomKeys.some(key => typeof args[key] !== 'number' || !Number.isFinite(args[key]))) {
      return { ...fail('Send a finite camera zoom and its current revision.', 'camera-invalid'), ...values() };
    }
    if (args.expectedRevision !== c.cameraRevision) {
      return { ...fail('Camera settings changed on another connection. Use the saved settings before changing them again.', 'camera-conflict'), ...values() };
    }
    if (c.cameraRevision >= Number.MAX_SAFE_INTEGER) return { ...fail('Camera settings cannot be revised further.', 'camera-invalid'), ...values() };
    c.cameraPreferences = normalizeCameraPreferences(args, c.cameraPreferences);
    // Revision zero also means that an older captain has not imported local preferences yet.
    c.cameraRevision++;
    return ok({ ...values() });
  }

  _quickHelm(c, args = {}) {
    const game=c.game,s=game.state,person=s.person,vessel=this.vessels.get(c.aboard);
    if(s.mode!=='person'||s.exploration||!['ship','enemy'].includes(s.interior?.kind)||!vessel||vessel.systemId!==s.systemId)return fail('You must be aboard this ship’s crew deck to take its helm.','mode');
    if(person.health<=0||person.down)return fail('You are incapacitated and cannot take the helm.','incapacitated');
    if(s.pendingEncounter)return fail('Finish this conversation before taking the helm.','encounter');
    if(vessel.destroyed||vessel.ship.destroyed||vessel.ship.hull<=0)return fail('The ship you are aboard is no longer intact.','destroyed');
    if(s.interior.location?.vesselId&&s.interior.location.vesselId!==vessel.id)return fail('This helm belongs to a different vessel.','vessel');
    if(vessel.boarding?.phase==='active'||vessel.pvp?.phase==='active'||vessel.occupation?.contested)return fail('Resolve the boarding action before taking the helm.','boarding');
    const captured=s.interior.kind==='enemy'||!!(c.boardingTeam&&this._captainTeam(c,vessel)!==vessel.ownerId);
    if(captured?!this._canTakeCapturedHelm(c,vessel):!this._canRole(c,vessel,'helm'))return fail(captured?'Clear this vessel’s defenders before claiming its helm.':'The owner has not granted you the helm.',captured?'boarding':'permission');
    const previous=this.captains.get(vessel.helmOwner);
    if(vessel.helmOwner&&vessel.helmOwner!==c.id&&(captured||!previous||previous.session||previous.disconnectUntil>now()))return fail('Another captain holds the helm.','station-occupied');
    const helm=this._surface(c)?.entities.find(entity=>!entity.hidden&&entity.data?.stationRole==='helm');
    if(!helm)return fail('This deck has no usable helm.','location');
    const pose={x:person.x,y:person.y};
    Object.assign(person,{x:helm.x,y:helm.y});
    // An already controlled prize at a port must use the normal departure path.
    const claim=captured&&!(vessel.dockedAt&&vessel.occupation?.controllerId===c.id);
    const result=claim?this._takeCapturedHelm(c):this._crewCommand(c,'takeStation',{role:'helm',entityId:helm.id,leaveCrewBehind:args.leaveCrewBehind===true});
    if(!result.ok)Object.assign(person,pose);
    else{person.moving=false;c.input={...EMPTY_INPUT};c.appliedInput={...EMPTY_INPUT};}
    return result;
  }

  _quickLaunch(c, args = {}) {
    const game=c.game,s=game.state,person=s.person,body=game.system.bodies.find(value=>value.id===s.locationId);
    if(s.mode!=='person'||s.interior||s.exploration&&!s.exploration.outdoor||c.aboard||!body)return fail('Return outside to your ship’s landing before launching.','location');
    if(s.exploration?.outdoor&&!this._nearTypes(c,['exit']))return fail('Return to the landing shuttle before leaving the battlefield.','distance');
    if(person.health<=0||person.down)return fail('You are incapacitated and cannot launch.','incapacitated');
    if(s.pendingEncounter)return fail('Finish this conversation before launching.','encounter');
    const vessel=this.vessels.get(c.portVesselId||c.ownedVesselId);
    if(!vessel||vessel.systemId!==s.systemId||vessel.dockedAt!==body.id||body.landable===false||distance(vessel.ship,body)>body.radius+155)return fail('Your permitted vessel must be parked at this landing.','location');
    if(vessel.destroyed||vessel.ship.destroyed||vessel.ship.hull<=0)return fail('Your ship is no longer intact.','destroyed');
    if(!this._canRole(c,vessel,'helm'))return fail('The owner has not granted you the helm.','permission');
    if(vessel.helmOwner&&vessel.helmOwner!==c.id)return fail('Another captain holds the helm.','station-occupied');
    if(vessel.boarding?.phase==='active'||vessel.pvp?.phase==='active'||vessel.occupation?.contested||vessel.npcOccupied||this._hostileOccupied(vessel)&&vessel.occupation?.controllerId!==c.id||this._inCombat(vessel)||vessel.actor?._hitTimer>0||game.system.enemies.some(enemy=>enemy.hp>0&&enemy.active&&(!enemy.warzone||enemy.warzoneTargetKind==='player'&&enemy.targetVesselId===vessel.id)&&distance(enemy,vessel.ship)<700))return fail('Resolve the immediate attack before using the departure shortcut.','combat');
    const exit=this._surface(c)?.entities.find(entity=>!entity.hidden&&entity.type==='exit'&&!entity.data?.stationRole);
    if(!exit)return fail('There is no departure point at this landing.','location');
    const pose={x:person.x,y:person.y};
    Object.assign(person,{x:exit.x,y:exit.y});
    const result=this._command(c,'launch',{vesselId:vessel.id,leaveCrewBehind:args.leaveCrewBehind===true});
    if(!result.ok)Object.assign(person,pose);
    else{person.moving=false;c.input={...EMPTY_INPUT};c.appliedInput={...EMPTY_INPUT};}
    return result;
  }

  _command(c, name, a) {
    if (name === 'setCameraPreferences') return this._setCameraPreferences(c, a);
    if(name==='custodyAction'){
      if(typeof a.action!=='string')return fail('Choose an available quarantine action.','custody');
      if(c.game.state.custody?.phase==='detained')return c.game.custodyAction(a.action);
      const vessel=this.vessels.get(c.aboard);
      if(!this._helm(c,vessel))return fail('The current helmsman must operate tractor countermeasures.','helm');
      return this._withShip(c,vessel,()=>c.game.custodyAction(a.action));
    }
    const custodyAccess=c.game.custodyAccess(name);if(!custodyAccess.ok)return custodyAccess;
    // Recovery receipts belong to the authenticated person, including while
    // detained. No supplied captain, vessel, or report body is trusted here.
    if(name==='acknowledgeRecoveryReport'){
      if(a.id!==undefined&&!smallId(a.id))return fail('Choose a recovery report from your own record.','recovery-report');
      return c.game.acknowledgeRecoveryReport(a.id);
    }
    const recoveryAccess=c.game.militaryRecoveryAccess(name);if(!recoveryAccess.ok)return recoveryAccess;
    if (['chooseGroupShip', 'groupStartReady', 'startGroupVoyage', 'leaveGroupStart'].includes(name)) return this._groupStartCommand(c, name, a);
    const game = c.game, active = this.vessels.get(c.aboard), owned = this.vessels.get(c.ownedVesselId);
    if(name==='rejoinRecoveredCrew'){
      if(game.state.person.health<=0||game.state.person.down||game.medicalRecoveryActive())return fail('Finish medical recovery before bringing the crew aboard.','incapacitated');
      if(c.aboard||game.state.interior||game.state.npcContract?.active||!owned||owned.ownerId!==c.id||owned.destroyed||this._hostileOccupied(owned)||owned.systemId!==game.state.systemId||owned.dockedAt!==game.state.locationId)return fail('Bring your own intact ship to the recovered crew’s port before inviting them aboard.','vessel');
      const groupId=a.groupId??a.id;
      if(groupId!==undefined&&!smallId(groupId))return fail('Choose a recovered party from your own record.','recovery-crew');
      owned.ship.humanOccupants=1+[...this.captains.values()].filter(other=>other.id!==c.id&&other.aboard===owned.id).length;
      const result=game.rejoinRecoveredCrew(groupId);
      if(result.ok){owned.actor=null;this._syncCasualCrew(owned);c.surfaceCache=null;}
      return result;
    }
    if(name==='startMilitaryPassage')return this._startMilitaryPassage(c,a);
    // A real docked airlock wins over stale lobby, watch, combat and tether
    // state. The exit itself still verifies the actual captain and location.
    if (name === 'disembark' || active?.dockedAt && DOCK_EXIT_ALIASES.has(name)) return this._disembark(c);
    if (active?.dockedAt && name === 'surfaceAction' && (!a.action || ['interact', 'leave'].includes(a.action)) && this._surface(c)?.entities.some(entity => entity.id === a.entityId && entity.type === 'exit' && entity.data?.airlock)) return this._disembark(c);
    if (this._isGroupWaiting(c) && !['renameCaptain', 'customizeCharacter'].includes(name)) return fail('Your crew is gathering at Kettle. Begin together or leave the departure lobby first.', 'group-start');
    if(owned)owned.ship.humanOccupants=Math.max(1,[...this.captains.values()].filter(other=>other.aboard===owned.id).length);
    const id = a.id ?? a.systemId ?? a.bodyId ?? a.signalId;
    if (name === 'openingAction' && a.action === 'skip') return game.openingAction('skip', { entityId: a.entityId });
    if (game.state.person.health <= 0 && !['renameCaptain', 'setCrewAccess'].includes(name)) return fail('You are incapacitated. Your crew can still clear the deck.', 'incapacitated');
    if (name === 'openingAction') return game.openingAction(a.action, { entityId: a.entityId });
    if(name==='leaveGunnery'){
      c.input={...EMPTY_INPUT};c.appliedInput={...EMPTY_INPUT};return game.leaveGunnery();
    }
    if(name==='isolateBypass'){
      if(!this._canIsolateBypass(c,active))return fail('Only the active captain or a cleared helm officer aboard can isolate this circuit.','permission');
      return this._withShip(c,active,()=>game.isolateBypass());
    }
    if(name==='setCrewOrders'){
      if(!this._crewOrdersAllowed(c,active))return fail('Crew orders require the owner or a captain with helm permission aboard this ship.','permission');
      // Use only the authenticated captain's occupied hull. Supplied vessel,
      // captain, crew and station state cannot redirect these orders.
      return this._withShip(c,active,()=>game.setCrewOrders(a));
    }
    if(name==='setShipPower'){
      if(!active||game.state.person.down||game.medicalRecoveryActive()||this._hostileOccupied(active))return fail('Board a safe operational vessel before routing power.','location');
      const helm=game.state.mode==='ship'&&active.helmOwner===c.id&&this._canRole(c,active,'helm');
      const engineer=game.state.interior?.kind==='ship'&&this._canRole(c,active,'engineering')&&this._atStation(c,'engineering');
      if(!helm&&!engineer)return fail('Power routing requires the active helm or a permitted engineering console.','permission');
      if(game.state.npcContract?.military?.branchId==='navy'){
        const access=navyDutyAccess(this._actor(active),'engineering',{worker:game});if(!access.ok)return access;
      }
      const actor=this._actor(active),result=routeShipPower(actor.state.ship,a.mode);if(result.ok)this._syncActor(active);return result;
    }
    if(name==='selectGunneryBattery'){
      if(!active||!this._gunneryActive(c,active))return fail('Use the permitted gunnery display before selecting a battery.','station');
      const result=this._withShip(c,active,()=>game.selectGunneryBattery(a));
      if(result.ok){c.input={...EMPTY_INPUT};c.appliedInput={...EMPTY_INPUT};}return result;
    }
    if(name==='enterGunnery'){
      if(!active||!this._canRole(c,active,'weapons')||!this._atStation(c,'weapons')||active.boarding?.phase==='active'||active.pvp?.phase==='active')return fail('Use the permitted gunnery console aboard your assigned vessel.','station');
      const result=this._withShip(c,active,()=>game.enterGunnery());
      if(result.ok){c.crewRole='weapons';c.input={...EMPTY_INPUT};c.appliedInput={...EMPTY_INPUT};}return result;
    }
    if(name==='takePassengerTransit')return this._passengerTransit(c,a);
    if(name==='acceptNpcContract')return this._startNpcContract(c,a);
    if(['npcContractAction','completeNpcContract','cancelNpcContract'].includes(name))return this._npcContractCommand(c,name,a);
    if(game.state.npcContract?.active&&['boardShip','setCrewAccess','installBunk','setHome','renameShip','buyShip','selectShip','buyUpgrade','recruitCrew','dismissCrew','returnToShip','leaveCrew','leaveInterior','exitCabin'].includes(name))return fail('Complete your crew watch or request a return to port through Crew duty before changing vessels.','contract');
    if (name === 'quickHelm') return this._quickHelm(c, a);
    if (name === 'quickLaunch') return this._quickLaunch(c, a);
    if(name==='damageControl'){
      if(!active||active.destroyed||game.state.mode!=='person'||!['ship','enemy'].includes(game.state.interior?.kind))return fail('Work from inside the actual damaged ship.','vessel');
      const permitted=this._canRole(c,active,'engineering')||this._canRole(c,active,'helm')||this._canTakeCapturedHelm(c,active);
      if(a.action!=='suppress'&&!permitted)return fail('The owner must grant engineering or helm access before you use repair supplies.','permission');
      if(c.damageControlUntil>now())return fail('Let the damage-control tool recharge.','cooldown');
      const previous=game._damageHullOverride;game._damageHullOverride=active.ship;game._damageControlTimer=0;
      let result;
      try{result=this._withShip(c,active,()=>game.damageControl(a.sectionId,a.action));}
      finally{game._damageHullOverride=previous;game._damageControlTimer=0;}
      if(result.ok)c.damageControlUntil=now()+DAMAGE_CONTROL_RULES.cooldown*1000;
      return result;
    }
    if (name === 'declareHostility') return this._declareHostility(c, a);
    if (name === 'boardHostileShip') return this._boardHostileShip(c, a);
    if (name === 'takeCapturedHelm') return this._takeCapturedHelm(c);
    if (name === 'returnToOwnShip' || name === 'retreatBoarding') return this._returnToOwnShip(c);
    if (name === 'surfaceAction') return this._surfaceAction(c, a);
    if (name === 'inspectContact' || name === 'inspectQuestObject') {
      const result = game[name](a.entityId);
      if (result.ok && name === 'inspectContact') {
        const entity = this._entity(c, a.entityId, ['npc', 'crew', 'mechanic', 'medic']);
        if (entity) this._holdNpc(c, entity, this._npcTime(), 60);
      }
      return result;
    }
    if (name === 'threadAction') {
      if(a.threadId==='paper_bounty'&&game.state.narrative?.quests?.paper_bounty?.stage===3&&game.state.narrative.quests.paper_bounty.huntOutcome==='captured'&&(!owned||owned.destroyed||owned.systemId!==game.state.systemId||owned.dockedAt!==game.state.locationId||game.state.interior))return fail('Dock the ship carrying the prisoner at this port before the hearing.','vessel');
      if(a.threadId==='last_fare'&&(a.action==='accept'||game.state.narrative?.quests?.last_fare?.stage===2)&&(!owned||owned.destroyed||owned.systemId!==game.state.systemId||owned.dockedAt!==game.state.locationId||game.state.interior))return fail('Bring your own ship to this port so your passenger can travel with you.','vessel');
      if (a.action === 'capture') {
        if (!this._helm(c, active)||active.id!==owned?.id) return fail('Take the helm of your own ship to negotiate a surrender and carry the prisoner.', 'helm');
        return this._withShip(c, active, () => game.threadAction(a));
      }
      const definition=questThread(a.threadId),quest=game.state.narrative?.quests?.[a.threadId],step=quest&&definition?.stages[quest.stage];
      const survivorAction=this._earthSurvivorThreadAction(c,definition,quest,step,a);if(survivorAction)return survivorAction;
      const supplyCost=definition?.localCampaign&&a.action==='choose'&&step?.kind==='choice'?step.options?.find(option=>option.id===a.choiceId)?.cost:null;
      if((supplyCost?.ore>0||supplyCost?.fuel>0)&&(!owned||owned.destroyed||owned.systemId!==game.state.systemId||owned.dockedAt!==game.state.locationId||game.state.interior))return fail('Dock your own supply ship at this port before committing its ore or fuel to the repair. A nearby or borrowed vessel cannot supply your personal cargo.','vessel');
      if ((definition?.earthOperations === true || a.threadId === 'earth_long_silence') && ['earth-scan', 'earth-rescue', 'earth-defense'].includes(step?.kind)) {
        if (!this._helm(c, active)) return fail('Take the helm of a vessel you are permitted to fly for this mission.', 'helm');
        return this._withShip(c, active, () => game.threadAction(a));
      }
      if ((definition?.earthOperations === true || a.threadId === 'earth_long_silence') && step?.kind === 'earth-deliver') {
        const carrier = this.vessels.get(quest.earth?.passenger?.shipId);
        if (!carrier || carrier.destroyed || carrier.systemId !== game.state.systemId || carrier.dockedAt !== game.state.locationId || game.state.interior || !this._canBoard(c, carrier))
          return fail('Dock the ship carrying your survivors at this port, then meet the receiving contact on foot.', 'vessel');
        return this._withShip(c, carrier, () => game.threadAction(a));
      }
      if(step?.kind==='ship-scan'){
        if(!this._helm(c,active))return fail('Take the helm of this vessel to collect the flight reading.','helm');
        return this._withShip(c,active,()=>game.threadAction(a));
      }
      return game.threadAction(a);
    }
    if (name === 'pledgeFaction') return game.pledgeFaction(a.factionId,a.entityId);
    if (name === 'acceptPassenger' || name === 'deliverPassenger') {
      if (!owned || owned.destroyed || owned.systemId !== game.state.systemId || owned.dockedAt !== game.state.locationId || game.state.interior) return fail('Passenger fares travel in your own ship. Dock it here first.', 'vessel');
      return name === 'acceptPassenger' ? game.acceptPassenger(a.offerId,a.entityId) : game.deliverPassenger(a.entityId);
    }
    if (name === 'abandonPassenger') return game.abandonPassenger(a.entityId);
    if (name === 'enlistProfession') return game.enlistProfession(a);
    if (name === 'militaryCareerAction') {
      if(['createOperation','joinOperation','leaveOperation','launchOperation'].includes(a.action))return this._militaryCommand(c,a);
      const previous=game._startMilitaryMission;
      game._startMilitaryMission=(mission,operation)=>{
        if(mission.branchId==='navy')return this._startNavySortie(c,mission,operation);
        const destination=mission.deployment||mission;
        if(destination.systemId!==game.state.systemId||destination.bodyId!==game.state.locationId)this._landCharacter(c,destination.systemId,destination.bodyId);
        return ok({text:mission.objective});
      };
      try{const result=game.militaryCareerAction(a);if(result.ok)this._refreshMilitaryOperations();return result;}finally{game._startMilitaryMission=previous;}
    }
    if (name === 'professionAction') {
      if(a.action==='claimServiceShip')return this._claimMilitaryShip(c,a);
      if(['pickupPatient','admitPatient'].includes(a.action)&&(!owned||owned.destroyed||owned.systemId!==game.state.systemId||owned.dockedAt!==game.state.locationId||game.state.interior))return fail('Dock your own ambulance ship at this port before moving a patient.','vessel');
      if(['demandSurrender','confirmPatrol'].includes(a.action)){
        if(!this._helm(c,active))return fail('Take the helm to resolve this ship assignment.','helm');
        return this._withShip(c,active,()=>game.professionAction(a));
      }
      return game.professionAction(a);
    }
    if (name === 'customizeCharacter') { const result=game.customizeCharacter(a);if(result.ok&&owned)owned.actor=null;return result; }
    if (name === 'enterSite') {
      if(this._militaryOperation(c)?.phase==='muster')return fail('Wait for your operation leader to authorize departure.','military-muster');
      this._prepareExploration(c,game.state.locationId,a.siteId||id);
      const result=game.enterSite(a.siteId||id);if(result.ok){c.surfaceCache=null;this._bindExploration(c);}return result;
    }
    if (name === 'exitSite') {const result=game.exitSite();if(result.ok)c.surfaceCache=null;return result;}
    if (name === 'warzoneAction') {
      const result = game.warzoneAction(a);
      if (result.ok && a.action === 'ceasefire') for (const vessel of this._warzoneCeasefireContext(c).vessels) {
        vessel.warzoneHostileFactions = (vessel.warzoneHostileFactions || []).filter(id => id !== result.factionId);
        vessel.actor = null;
      }
      return result;
    }
    if (name === 'siteAction') return game.siteAction(a.entityId,a.action,a.optionId);
    if (name === 'fieldWorkAction') {
      this._bindExploration(c);
      const result=game.fieldWorkAction(a);
      if(result.ok)c.surfaceCache=null;
      return result;
    }
    if (name === 'medicalFromStation') return this._crewCommand(c, 'crewAction', { action: 'heal' });
    if (name === 'repairFromStation') return this._crewCommand(c, 'crewAction', { action: 'repair' });
    if (name === 'setCrewAccess' || name === 'boardShip' || name === 'takeStation' || name === 'leaveCrew' || name === 'returnToShip' || name === 'crewAction') return this._crewCommand(c, name, a);
    if (name === 'setHome' || name === 'installBunk') return this._homeCommand(c, name, a);
    if (name === 'renameShip') { if (!owned) return fail('Ship unavailable.'); owned.name = cleanName(a.name, 'Cinder'); owned.ship.name = owned.name; return ok({ text: `Your ship is now ${owned.name}.` }); }
    if (name === 'renameCaptain') { c.name = cleanName(a.name); return ok({ text: 'Captain name updated.' }); }
    if (name === 'dock') {
      if (!this._helm(c, active)) return fail('Only the current helmsman may dock this vessel.', 'helm');
      if(active.boarding?.phase==='active'||active.pvp?.phase==='active')return fail('Clear the boarders before docking this ship.','boarding');
      const expeditionClearance=this._solClearanceFor(c,active);
      const result = this._withShip(c, active, () => game.dock(id));
      if (result.ok && !result.approach) { if(id==='earth'&&expeditionClearance.entry)active.solClearance=expeditionClearance;active.dockedAt = id; active.helmOwner = null; this._landCharacter(c, active.systemId, id); this._notifyDockedCrew(active); }
      else if(game.state.boarding?.source==='rescued-pirates'&&game.state.boarding.phase==='active'){active.boarding=game.state.boarding;active.actor=null;this._cabin(c,active);active.helmOwner=null;}
      return result;
    }
    if (name === 'launch') {
      const vessel = active || this.vessels.get(a.vesselId || c.portVesselId || c.ownedVesselId);
      if (!vessel || !this._canRole(c, vessel, 'helm')) return fail('The owner has not granted you the helm.', 'permission');
      if (vessel.systemId !== game.state.systemId || !vessel.dockedAt || !active && vessel.dockedAt !== game.state.locationId) return fail('Your vessel is not docked here. Return to its port or board it first.', 'location');
      if (!active && !this._nearTypes(c, ['exit'])) return fail('Walk to the departure shuttle or airlock first.', 'distance');
      if (vessel.helmOwner && vessel.helmOwner !== c.id) return fail('Another captain holds the helm.', 'station-occupied');
      if (!active && !this._hasBerth(c, vessel)) return fail('This vessel has no free berth. Human and hired crew share its capacity.', 'capacity');
      const departure = this._departureCheck(c, vessel, a); if (departure) return departure;
      const actor = this._actor(vessel); actor.state.mode = 'person'; actor.state.locationId = vessel.dockedAt; actor.state.interior = null;
      // Helm clearance belongs to the controlled physical hull even when its
      // former owner no longer owns any ship after defeat or destruction.
      const priorPermit=actor._permittedVessel;actor._permittedVessel=vessel.ship;
      let result;try{result=actor.launch();}finally{actor._permittedVessel=priorPermit;}
      this._syncActor(vessel);
      if (result.ok) { game.releaseWarzoneSurface(); vessel.dockedAt = null; vessel.helmOwner = c.id; c.aboard = vessel.id; c.portVesselId = null; c.crewRole = 'helm'; game.state.mode = 'ship'; game.state.locationId = null; game.state.interior = null; }
      return result;
    }
    if (name === 'travel') {
      if (!this._helm(c, active)) return fail('Only the current helmsman may engage the fold drive.', 'helm');
      const expeditionClearance=this._solClearanceFor(c,active),originSystemId=active.systemId;
      const result = this._withShip(c, active, () => {
        if (this._inCombat(active,{ignoreSolCordon:solCordonRetreat(game,id)})) return fail('Clear the immediate attack before engaging the fold drive.', 'combat');
        return game.travel(id);
      });
      if (result.ok) {
        if(id==='sol'&&expeditionClearance.entry)active.solClearance=expeditionClearance;
        active.systemId = game.state.systemId; active.dockedAt = null;
        for (const other of this.captains.values()) if (other.aboard === active.id) { other.game.state.systemId = active.systemId; other.game._flag(`visited_${active.systemId}`); other.game._flag(`jumped_to_${active.systemId}`); if (!other.game.state.visited.includes(active.systemId)) other.game.state.visited.push(active.systemId); this._bindCaptain(other); if(other!==c)other.game.warzoneArrival(); }
        if(id==='sol')this._withShip(c,active,()=>beginSolVisit(game,originSystemId));
        active.actor = null;
      }
      return result;
    }
    if (name === 'hailTraffic') {
      if (!active || !(this._helm(c, active) || ['scanner', 'navigation'].includes(c.crewRole) && this._canRole(c, active, c.crewRole) && this._atStation(c, c.crewRole))) return fail('Hail from the helm or a permitted navigation/scanner station.', 'station');
      return this._withShip(c, active, () => game.hailTraffic(id));
    }
    if (name === 'scan' || name === 'salvage') {
      if (name === 'scan' && game.state.npcContract?.military?.branchId === 'navy') return this._crewCommand(c, 'crewAction', { action: 'scan', signalId: id });
      if (!active || !(this._helm(c, active) || ['scanner', 'navigation'].includes(c.crewRole))) return fail('Operate the helm or scanner station first.', 'station');
      if (!this._helm(c, active) && (!this._canRole(c, active, c.crewRole) || !this._atStation(c, c.crewRole))) return fail('Remain at the permitted navigation console to operate the scanner.', 'distance');
      const campaignSignal = name === 'scan' && game.system.signals.find(signal => signal.id === id && signal.earthCampaign);
      if (campaignSignal && ['scan', 'rescue'].includes(campaignSignal.missionRole) && !this._helm(c, active)) return fail('Take the helm to complete this Earth mission flight action.', 'helm');
      if (name === 'scan' && id === 'hearth:story:tinbell' && !game.hasFlag('belt_signal_scanned')) { const signal = game.system.signals.find(s => s.id === id); if (signal) { signal.resolved = false; signal.scanned = false; } }
      return this._withShip(c, active, () => game[name](id), { forceShip: true });
    }
    if (name === 'enterCabin') {
      if (!active || game.state.mode !== 'ship') return fail('Take the helm before entering this cabin.', 'mode');
      this._cabin(c, active); if (active.helmOwner === c.id) active.helmOwner = null; return ok({ body: this._location(c), text: 'You step away from the helm.' });
    }
    if (name === 'leaveInterior' || name === 'exitCabin' || name === 'leaveDerelict') {
      if(game.state.interior?.kind==='site')return this._command(c,'exitSite',a);
      if (game.state.interior?.kind === 'enemy') return this._command(c, 'retreatBoarding', a);
      if (game.state.interior?.kind === 'derelict') { const result = game.leaveDerelict(); if (result.ok) { c.aboard = owned.id; c.crewRole = 'helm'; owned.helmOwner = c.id; } return result; }
      if (!active) return fail('There is no ship interior to leave.', 'mode');
      if (active.dockedAt) return this._crewCommand(c, 'leaveCrew', {});
      return this._crewCommand(c, 'takeStation', { role: 'helm', entityId: a.entityId });
    }
    if (name === 'boardDerelict') {
      if (!this._helm(c, active) || active.ownerId !== c.id) return fail('Board from your own ship while at its helm.', 'helm');
      if (this._inCombat(active)) return fail('Clear the attack before boarding.', 'combat');
      const result = game.boardDerelict(id); if (result.ok) { active.helmOwner = null; c.crewRole = 'passenger'; c.aboard = null; this._ensurePersonPosition(c, true); } return result;
    }
    if (name === 'boardEnemy') return this._boardEnemy(c, { ...a, id });
    if (name === 'acceptJob' || name === 'turnInJob') { if (!this._nearTypes(c, ['jobboard'])) return fail('Visit the contract exchange in person.', 'distance'); return game[name](id); }
    if (name === 'abandonJob') return game.abandonJob(id);
    if (name === 'startGambling' || name === 'gamblingAction' || name === 'leaveGambling') {
      const result = name === 'startGambling' ? game.startGambling(a.entityId, a.gameId, a.stake) : game[name](a);
      if (result.ok) { c.input = { ...EMPTY_INPUT }; c.appliedInput = { ...EMPTY_INPUT }; }
      return result;
    }
    if (name === 'buyPersonalWeapon' || name === 'equipPersonalWeapon') {
      return game[name](id);
    }
    if (name === 'buyUpgrade' || name === 'buyShip' || name === 'selectShip') {
      if(name==='buyShip'&&!owned)return this._buyFirstShip(c,id);
      const vessel = this.vessels.get(c.portVesselId || c.ownedVesselId);
      if (!this._nearTypes(c, ['mechanic']) || game.state.interior || !vessel || vessel.npcContractId || vessel.ownerId !== c.id || vessel.dockedAt !== game.state.locationId || vessel.systemId !== game.state.systemId || this._hostileOccupied(vessel) || vessel.destroyed) return fail('Bring your permitted vessel to this port shipwright before fitting equipment or changing hulls.', 'distance');
      const result = this._withShip(c, vessel, () => game[name](id)); if (result.ok) { vessel.actor = null; this._linkNpcVessel(vessel); } return result;
    }
    if (name === 'service') {
      if (!this._nearTypes(c, a.action === 'rest' ? ['medic'] : ['mechanic', 'merchant', 'jobboard', 'npc'])) return fail('Visit the appropriate port service in person.', 'distance');
      if (a.action === 'rest') return game.service(a.action);
      const vessel = this.vessels.get(c.portVesselId || c.ownedVesselId);
      if (!vessel || vessel.dockedAt !== game.state.locationId || vessel.systemId !== game.state.systemId || !this._canRole(c, vessel, 'helm')) return fail('This service needs your controlled vessel at the same port.', 'location');
      return this._withShip(c, vessel, () => game.service(a.action));
    }
    if (name === 'recruitCrew') {
      const vessel = this.vessels.get(c.portVesselId || c.ownedVesselId);
      if (!this._nearTypes(c, ['npc', 'crew', 'medic', 'mechanic']) || !vessel || vessel.ownerId !== c.id || vessel.dockedAt !== game.state.locationId || vessel.systemId !== game.state.systemId || this._hostileOccupied(vessel)) return fail('Meet potential crew at the same port as your permitted vessel.', 'distance');
      const result = this._withShip(c, vessel, () => game.recruitCrew(a.role, { name: cleanName(a.name, ''), species: game.crewCandidate(a.role)?.species })); if (result.ok) vessel.actor = null; return result;
    }
    if (name === 'dismissCrew') {
      if (game.state.mode !== 'person' || game.state.interior || !owned || owned.systemId !== game.state.systemId || owned.dockedAt !== game.state.locationId) return fail('Bring your vessel to the same inhabited port before dismissing hired crew.', 'location');
      const result = game.dismissCrew(a.crewId || id); if (result.ok) { owned.actor = null; c.surfaceCache = null; } return result;
    }
    if (name === 'triggerEncounter' || name === 'beginEncounter') {
      let entity=null;
      if (game.state.mode === 'person') { entity=this._entity(c, a.entityId, ['npc', 'crew', 'mechanic', 'medic', 'terminal']);if (!entity) return fail('Approach a person or archive before starting this conversation.', 'distance'); }
      else if(!this._helm(c,active))return fail('Take the helm or use the scanner console before hailing a ship.','helm');
      const source={sourceId:a.sourceId,sourceType:a.sourceType,entityId:entity?.id};
      return active?this._withShip(c,active,()=>game.triggerEncounter(id,source)):game.triggerEncounter(id,source);
    }
    if (name === 'applyChoice') return active ? this._withShip(c, active, () => game.applyChoice(a.encounterId, a.choice ?? a.index)) : game.applyChoice(a.encounterId, a.choice ?? a.index);
    if (name === 'dismissEncounter') return game.dismissEncounter();
    if (name === 'attackBoarder') return this._attackDeck(c, a.enemyId || id);
    return fail('This action is not accepted by the multiplayer authority.', 'command');
  }

  _surfaceAction(c, a) {
    const game = c.game, entity = this._entity(c, a.entityId);
    if (!entity) return fail('Move closer to that person or workstation.', 'distance');
    if(entity.data?.custodyAction)return game.custodyAction(entity.data.custodyAction);
    if(entity.data?.custodyDialogue)return ok({text:entity.text});
    if(game.state.custody?.phase==='detained')return fail('Use a workstation in this holding deck.','custody');
    const action = a.action === 'interact' || !a.action ? ({ npc: 'talk', crew: 'talk', terminal: 'read', work: 'repair', crate: 'pickup', delivery: 'deliver', sample: 'collect', bunk: 'bunk', station: 'station', exit: 'leave' })[entity.type] : a.action;
    const surface = this._surface(c), flag = value => game._flag(value);
    if (action === 'talk' && ['npc', 'crew', 'mechanic', 'medic'].includes(entity.type)) {
      const aliases = { Shipwright: 'mechanic', scientist: 'archivist', settler: 'governor', survivor: 'refugee', 'Field archivist': 'archivist' };
      const role = DIALOGUE[entity.role] ? entity.role : aliases[entity.role] || (entity.type === 'mechanic' ? 'mechanic' : 'refugee');
      const time = this._npcTime();
      const dialogue = game.conversation(entity, { record: true, time });
      this._holdNpc(c, entity, time);
      return { ...game.recordActivity('talk', { role, token: entity.id }), entity: { id: entity.id, role, name: entity.name, species: normalizeSpecies(entity.species || entity.data?.species) }, dialogue };
    }
    if (action === 'read' && entity.type === 'terminal') { game.recordActivity('explore', { token: entity.id }); if (LORE.some(l => l.id === entity.data?.loreId) && !game.state.knownLore.includes(entity.data.loreId)) game.state.knownLore.push(entity.data.loreId); return ok({ text: entity.text, loreId: entity.data?.loreId }); }
    if (action === 'repair' && entity.type === 'work') {
      const solution = typeof repairSolution === 'function' ? repairSolution(entity.id) : (() => { const r = seededRandom(entity.id); return [0, 1, 2].map(() => Math.floor(r() * 4)); })();
      if (!Array.isArray(a.solution) || a.solution.length !== 3 || a.solution.some((v, i) => v !== solution[i])) return fail('The relay conductors are not aligned.', 'puzzle');
      const work = game.state.missions.find(m => m.type === 'work' && m.targetSystem === game.state.systemId && m.targetBody === game.state.locationId && m.status !== 'completed');
      const token = `${entity.id}:${work?.id || 'local'}`;
      const result = game.recordActivity('work', { token, role: game.state.locationId === 'listening' ? 'archive' : 'repair', kind: 'repair' });
      if (result.first) { game.state.credits += 12; flag(entity.data?.flag || `done:${entity.id}`); }
      return { ...result, text: result.first ? 'Relay calibrated · +12 credits.' : 'This relay is already recorded for the current shift.' };
    }
    if (action === 'pickup' && entity.type === 'crate') { if (game.hasFlag(`delivered:${surface.id}`) || game.hasFlag(`carrying:${surface.id}`)) return fail('This shipment is already collected.', 'duplicate'); flag(`carrying:${surface.id}`); game.state.person.carrying = true; return ok({ text: 'Carry the crate to the marked loading pad.' }); }
    if (action === 'deliver' && entity.type === 'delivery') {
      if (!game.hasFlag(`carrying:${surface.id}`) || game.hasFlag(`delivered:${surface.id}`)) return fail('Collect this location’s freight crate first.', 'cargo');
      game.state.flags = game.state.flags.filter(f => f !== `carrying:${surface.id}`); flag(`delivered:${surface.id}`); if (entity.data?.flag) flag(entity.data.flag); game.state.person.carrying = false;
      const result = game.recordActivity('freight', { token: `${entity.id}:cargo`, kind: 'cargo' });
      if (result.first) { game.state.credits += 35; game.state.rep.freewake = Math.min(100, game.state.rep.freewake + 2); }
      return { ...result, text: 'Freight delivered · +35 credits.' };
    }
    if (action === 'collect' && entity.type === 'sample') {
      if (game.hasFlag(`done:${entity.id}`)) return fail('This sample has already been collected.', 'duplicate');
      flag(`done:${entity.id}`); if (entity.data?.flag) flag(entity.data.flag); const result = game.recordActivity('sample', { token: entity.id, kind: 'sample' });
      if (result.first) { game.state.credits += 15; game.state.rep.lantern = Math.min(100, game.state.rep.lantern + 2); }
      return { ...result, text: 'Sample catalogued · +15 credits.' };
    }
    if (action === 'bunk' && entity.type === 'bunk') return this._homeCommand(c, 'setHome', { kind: 'bunk', entityId: entity.id, bunkIndex: entity.data.bunkIndex });
    if (action === 'station' && (entity.type === 'station' || entity.type === 'exit' && entity.data?.stationRole === 'helm')) return this._crewCommand(c, 'takeStation', { role: entity.data.stationRole || entity.data.role, entityId: entity.id });
    if (action === 'leave' && entity.type === 'exit') return this._command(c, c.game.state.interior ? 'leaveInterior' : 'launch', { entityId: entity.id });
    return fail('That action does not belong to this workstation.', 'entity-type');
  }

  _crewCommand(c, name, a) {
    const game = c.game, active = this.vessels.get(c.aboard), owned = this.vessels.get(c.ownedVesselId);
    if (name === 'setCrewAccess') {
      const vessel = this.vessels.get(a.vesselId || c.ownedVesselId);
      if (!vessel || vessel.ownerId !== c.id) return fail('Only the vessel owner can change boarding permissions.', 'ownership');
      if (!a.captainId) { vessel.allowCrew = !!a.allowed; for (const guest of this.captains.values()) if (guest.id !== c.id) this._refreshCrewPermission(vessel, guest); return ok({ text: vessel.allowCrew ? 'Realm friends may board. Helm access still requires a personal grant.' : 'Boarding now requires a personal invitation.' }); }
      if (!this.captains.has(a.captainId) || a.captainId === c.id) return fail('Choose another captain in this realm.', 'captain');
      const roles = Array.isArray(a.roles) ? [...new Set(a.roles.map(roleName).filter(role => STATION_ROLES.includes(role) && role !== 'passenger'))] : ['weapons', 'engineering', 'scanner', 'navigation', 'medical', 'security'];
      vessel.grants[a.captainId] = { allowed: !!a.allowed, roles, allowBunk: a.allowBunk !== false };
      const guest = this.captains.get(a.captainId);
      this._refreshCrewPermission(vessel, guest);
      return ok({ text: a.allowed ? 'Crew permission recorded.' : 'Crew permission withdrawn.' });
    }
    if (name === 'boardShip') {
      const vessel = this.vessels.get(a.vesselId), check = this._friendlyBoardingCheck(c, vessel);
      if (check) return check;
      if (active?.helmOwner === c.id) active.helmOwner = null;
      if (active && active.id !== vessel.id) c.returnVesselId = active.id;
      c.boardingTeam = vessel.occupation?.controllerId === c.id ? vessel.occupation.controllerTeam || c.id : null;
      this._cabin(c, vessel); return ok({ text: `Welcome aboard ${vessel.name}.`, vesselId: vessel.id, body: this._location(c) });
    }
    if (name === 'takeStation') {
      const vessel = active; const role = roleName(a.role || 'helm');
      if (!vessel || !STATION_ROLES.includes(role) || !this._canRole(c, vessel, role)) return fail('The owner has not granted this station role.', 'permission');
      if (role === 'passenger') { if (vessel.helmOwner === c.id) vessel.helmOwner = null; this._cabin(c, vessel); return ok({ text: 'You leave the station.' }); }
      const entity = this._entity(c, a.entityId, ['station', 'exit']);
      const wanted = ['weapons', 'security'].includes(role) ? 'security' : ['scanner', 'navigation'].includes(role) ? 'navigation' : role;
      const actual = entity?.data?.stationRole || (entity?.type === 'station' ? entity?.data?.role : null);
      if (!entity || actual !== wanted) return fail('Walk to that station inside the vessel first.', 'distance');
      const occupied = [...this.captains.values()].find(other => other.id !== c.id && other.aboard === vessel.id && roleName(other.crewRole) === role && (other.session || other.disconnectUntil > now()));
      const sharedBattery=role==='weapons'&&!!vessel.militaryOperationId&&this._militaryOperation(c)?.id===vessel.militaryOperationId;
      if (occupied&&!sharedBattery) return fail(`${occupied.name} is using that station.`, 'station-occupied');
      if (role === 'helm') {
        if (vessel.boarding?.phase === 'active' || vessel.pvp?.phase === 'active') return fail('Resolve the boarding action before taking the helm.', 'boarding');
        const previousHelm = this.captains.get(vessel.helmOwner);
        if (previousHelm && !previousHelm.session && previousHelm.disconnectUntil <= now()) { vessel.helmOwner = null; previousHelm.crewRole = 'passenger'; }
        if (vessel.helmOwner && vessel.helmOwner !== c.id) return fail('Another captain holds the helm.', 'station-occupied');
        // Launch can refuse while someone is ashore. Do not reserve the helm
        // or change this captain's station until that departure succeeds.
        if (vessel.dockedAt) return this._command(c, 'launch', { leaveCrewBehind: a.leaveCrewBehind === true });
        vessel.helmOwner = c.id; c.crewRole = role;
        game.state.mode = 'ship'; game.state.locationId = null; game.state.interior = null;
      } else { if (vessel.helmOwner === c.id) vessel.helmOwner = null; c.crewRole = role; }
      this._syncCasualCrew(vessel);
      return ok({ text: `You take the ${role} station.`, role });
    }
    if (name === 'leaveCrew') {
      return this._disembark(c);
    }
    if (name === 'returnToShip') {
      if(!owned)return fail('You do not own a ship yet. Book passenger passage or board a friend’s permitted vessel.','no-ship');
      if (game.state.mode !== 'person' || game.state.interior || !game.currentBody) return fail('Book passage from an inhabited port or settlement.', 'location');
      if (this._inCombat(owned) || this._hostileOccupied(owned) || owned.destroyed) return fail('Your ship cannot receive a transfer while occupied or damaged beyond recovery.', 'combat');
      if(owned.systemId!==game.state.systemId||owned.dockedAt&&owned.dockedAt!==game.state.locationId)return fail('Your ship is at another port. Pay for passenger passage back to its actual landing before boarding.','location');
      if (!owned.dockedAt) { this._cabin(c, owned); return ok({ text: 'A recovery shuttle brought you to your drifting vessel. Its hull has not moved.', vesselId: owned.id }); }
      const port = this._room(owned.systemId).runtime.bodies.find(b => b.id === owned.dockedAt) || this._room(owned.systemId).runtime.bodies.find(b => b.kind === 'station') || this._room(owned.systemId).runtime.bodies[0];
      owned.dockedAt = port.id; owned.helmOwner = null; Object.assign(owned.ship, { x: port.x, y: port.y + port.radius + 80, vx: 0, vy: 0 });
      this._landCharacter(c, owned.systemId, port.id); return ok({ text: 'A port shuttle brings you back to your parked vessel.' });
    }
    if (name === 'crewAction') {
      if (!active || game.state.interior?.kind !== 'ship') return fail('Operate a station aboard the vessel first.', 'location');
      if (game.state.npcContract?.military?.branchId === 'navy') {
        const role = a.action === 'repair' ? 'engineering' : a.action === 'scan' ? 'scanner' : null;
        if (!role || !this._canRole(c, active, role)) return fail('Your Navy rank does not authorize this duty station.', 'military-rank');
        const actor = this._actor(active), access = navyDutyAccess(actor, role, { worker: game });
        if (!access.ok) return access;
        const result = a.action === 'repair' ? actor.repairFromStation(game)
          : this._withShip(c, active, () => game.navyCrewAction('scan', { signalId: a.signalId }));
        if (result.ok) { c.crewRole = role; game.state.stationView = null; }
        this._syncActor(active); return result;
      }
      if (!this._canRole(c, active, c.crewRole) || !this._atStation(c, c.crewRole)) return fail('Operate this control from its assigned console.', 'distance');
      const actor = this._actor(active);
      if (a.action === 'repair' && c.crewRole === 'engineering') { const result = actor.repairFromStation(game); this._syncActor(active); return result; }
      if (a.action === 'scan' && ['scanner', 'navigation'].includes(c.crewRole)) {
        const signal = a.signalId ? actor.system.signals.find(signal => signal.id === a.signalId) : actor.system.signals.filter(signal => !signal.resolved && distance(signal, active.ship) <= active.ship.scanRange).sort((one, two) => distance(one, active.ship) - distance(two, active.ship))[0];
        if (!signal) return fail('No unresolved signal is within scanner range.', 'target');
        return this._command(c, 'scan', { id: signal.id });
      }
      if (a.action === 'heal' && c.crewRole === 'medical') { const patients = [...this.captains.values()].filter(patient => patient.aboard === active.id).map(patient => patient.game); const result = actor.medicalFromStation(patients, game); this._syncActor(active); return result; }
      return fail('This action requires the matching crew station.', 'station');
    }
    return fail('Unknown crew action.', 'command');
  }

  _homeCommand(c, name, a) {
    const game = c.game, vessel = this.vessels.get(c.aboard || c.ownedVesselId);
    if (name === 'installBunk') {
      if (!vessel || vessel.ownerId !== c.id || game.state.interior?.kind !== 'ship' || c.aboard !== vessel.id) return fail('The owner installs bunks while aboard their vessel.', 'ownership');
      if (vessel.installedBunks >= getShipClass(vessel.ship.classId).berths) return fail('Every available bunk is already fitted.', 'capacity');
      if (game.state.credits < 60 || game.state.cargo.ore < 4) return fail('A fitted bunk requires 60 credits and 4 ore.', 'cost');
      game.state.credits -= 60; game.state.cargo.ore -= 4; const index = vessel.installedBunks++; return ok({ text: `Bunk ${index + 1} is ready for a crew member.`, bunkIndex: index });
    }
    if (a.kind === 'bunk') {
      if (!vessel || c.aboard !== vessel.id || game.state.interior?.kind !== 'ship') return fail('Visit a bunk aboard a permitted vessel.', 'location');
      const entity = this._entity(c, a.entityId, ['bunk']);
      if (!entity || a.bunkIndex !== undefined && a.bunkIndex !== entity.data.bunkIndex) return fail('Stand beside the bunk you want to claim.', 'distance');
      const index = entity.data.bunkIndex;
      if (index >= vessel.installedBunks) return fail('The owner must fit this bunk first (60 credits, 4 ore).', 'bunk-unfitted');
      if (vessel.ownerId !== c.id && !(this._canBoard(c, vessel) && (vessel.grants[c.id] ? vessel.grants[c.id].allowBunk === true : vessel.allowCrew))) return fail('The owner has not granted a home berth.', 'permission');
      if (vessel.bunks[index] && vessel.bunks[index] !== c.id) return fail('Another captain has claimed this bunk.', 'occupied');
      for (const [other, occupant] of Object.entries(vessel.bunks)) if (occupant === c.id && Number(other) !== index) delete vessel.bunks[other];
      vessel.bunks[index] = c.id; c.home = { kind: 'bunk', vesselId: vessel.id, bunkIndex: index, systemId: vessel.systemId, locationId: `ship:${vessel.id}` }; c.surfaceCache = null;
      return ok({ text: `Bunk ${index + 1} is now your home berth.`, home: clone(c.home) });
    }
    if (!['room', 'outpost'].includes(a.kind)) return fail('Choose a port room, a planetary outpost, or an installed bunk.', 'home');
    const body = game.currentBody;
    if (game.state.mode !== 'person' || game.state.interior || !body) return fail('Visit the location in person before making it your home.', 'location');
    const portPermission=game.portAccess(body);if(!portPermission.ok)return portPermission;
    if (a.kind === 'room' && !this._surface(c)?.entities.some(entity => ['npc', 'mechanic', 'medic', 'jobboard'].includes(entity.type))) return fail('A room lease requires an inhabited port or settlement.', 'location');
    if (a.kind === 'outpost' && !['planet', 'moon'].includes(body.kind)) return fail('Build an outpost on a planet or moon.', 'location');
    const credits = a.kind === 'room' ? 50 : 180, ore = a.kind === 'room' ? 0 : 12;
    const leaseId = `${c.id}:${a.kind}:${game.state.systemId}:${body.id}`, existing = this.leases[leaseId];
    if (existing && (!existing.expiresAt || existing.expiresAt > now())) { c.home = clone(existing); return ok({ text: 'Your existing home is active.', home: clone(c.home) }); }
    if (game.state.credits < credits || game.state.cargo.ore < ore) return fail(`${a.kind === 'room' ? 'A standing room lease' : 'An outpost'} costs ${credits} credits${ore ? ` and ${ore} ore` : ''}.`, 'cost');
    game.state.credits -= credits; game.state.cargo.ore -= ore;
    const lease = { id: leaseId, ownerId: c.id, ownerName: c.name, kind: a.kind, systemId: game.state.systemId, locationId: body.id, x: game.state.person.x, y: game.state.person.y, createdAt: now() };
    this.leases[leaseId] = lease; c.home = clone(lease); return ok({ text: a.kind === 'room' ? 'Your room lease is recorded. It does not expire.' : 'Your outpost is established and recorded as your home.', home: clone(c.home) });
  }

  _restoreAtHome(c, { combatPenalty = false, forceSafe = false, preserveShips = false } = {}) {
    if(c.game.state.custody?.phase==='detained'){
      c.aboard=null;c.portVesselId=null;c.returnVesselId=null;c.crewRole='passenger';
      c.game.initializeSolCustody();this._bindCaptain(c);this._ensurePersonPosition(c);return;
    }
    const occupied=this.vessels.get(c.aboard),lost=this.vessels.get(c.ownedVesselId);
    if(occupied?.destroyed||occupied?.ship.destroyed||occupied?.ship.hull<=0){this._recoverCaptain(c,'The destroyed vessel’s survivors were recovered by station rescue.');return;}
    if(lost&&(lost.destroyed||this._hostileOccupied(lost)))this._detachLostVessel(c,lost);
    if(c.game.militaryRecoveryStatus?.()?.detained){
      c.aboard=null;c.portVesselId=null;c.returnVesselId=null;c.crewRole='passenger';
      c.game.initializeMilitaryRecovery();this._bindCaptain(c);this._ensurePersonPosition(c);return;
    }
    // A reconnect does not finish a survivor's journey home for them. Keep
    // the actual ashore location until they book or board real transport.
    if((c.game.state.shipRecovery||c.game.state.medicalRecovery)&&c.game.state.person.health>0&&!c.aboard&&c.game.state.mode==='person'&&!c.game.state.interior&&c.game.galaxy.find(system=>system.id===c.game.state.systemId)?.bodies.some(body=>body.id===c.game.state.locationId)){
      this._bindCaptain(c);return;
    }
    if(c.game.state.npcContract?.active){
      const employer=this.vessels.get(c.game.state.npcContract.vesselId);
      if(employer&&!employer.destroyed&&!forceSafe&&!combatPenalty&&!this._hostileOccupied(employer)){this._cabin(c,employer);c.crewRole=employer.grants[c.id]?.roles?.[0]||'passenger';return;}
      this._interruptNpcContract(c);
    }
    // A restart must finish an already-triggered field rescue before ordinary
    // offline home restoration can move the captain or their parked vessel.
    if (c.game.state.exploration && (c.game.state.person.health <= 0 || c.game.state.person.down)) {
      this._bindCaptain(c);
      const recovered = c.game._returnFromSite(true);
      if (recovered.ok) { c.surfaceCache = null; return; }
    }
    let home = c.home || starterHome();
    if (home.expiresAt && home.expiresAt <= now()) home = starterHome();
    const owned = this.vessels.get(c.ownedVesselId);
    const previousVessel = this.vessels.get(c.aboard);
    if (previousVessel?.helmOwner === c.id) previousVessel.helmOwner = null;
    if (combatPenalty) { c.game.state.credits = Math.floor(c.game.state.credits * .85); c.game.state.cargo.ore = Math.floor(c.game.state.cargo.ore * .8); c.events.push({ type: 'rescue', text: 'Your lost-connection beacon brought a recovery tug. Emergency towing cost 15% of your credits and part of your ore.' }); }
    if (home.kind === 'bunk' && !forceSafe) {
      const vessel = this.vessels.get(home.vesselId);
      if (vessel && !vessel.destroyed && !this._hostileOccupied(vessel) && vessel.bunks[home.bunkIndex] === c.id && this._canBoard(c, vessel) && this._hasBerth(c, vessel)) {
        const otherCrewOnline = [...this.captains.values()].some(other => other.id !== c.id && other.aboard === vessel.id && other.session);
        if (!otherCrewOnline && !vessel.dockedAt) this._park(vessel);
        this._cabin(c, vessel);
        const bunk = this._surface(c)?.entities.find(e => e.type === 'bunk' && e.data.bunkIndex === home.bunkIndex); if (bunk) Object.assign(c.game.state.person, { x: bunk.x, y: bunk.y });
        c.game.state.person.health = Math.max(25, c.game.state.person.health); c.game.state.person.down = false; return;
      }
      home = starterHome();
    }
    if (home.kind === 'bunk') home = starterHome();
    const homeSystem=c.game.galaxy.find(s=>s.id===home.systemId),homeBody=homeSystem?.bodies.find(b=>b.id===home.locationId);
    if (!homeBody||!c.game.portAccess(homeBody,homeSystem).ok) home = starterHome();
    const ownedHasOtherCrew = owned && [...this.captains.values()].some(other => other.id !== c.id && other.aboard === owned.id && other.session);
    if (owned && !forceSafe && !preserveShips && !combatPenalty && !c.game.state.livelihoods?.parkedShip && !c.returnVesselId && !owned.destroyed && !this._hostileOccupied(owned) && !ownedHasOtherCrew) { owned.systemId = home.systemId; owned.dockedAt = home.locationId; owned.helmOwner = null; owned.actor = null; const body = this._room(home.systemId).runtime.bodies.find(b => b.id === home.locationId); Object.assign(owned.ship, { x: body.x, y: body.y + body.radius + 80, vx: 0, vy: 0 }); }
    this._landCharacter(c, home.systemId, home.locationId, home); c.game.state.person.health = Math.max(25, c.game.state.person.health); c.game.state.person.down = false;
  }
  _park(vessel) {
    if (!vessel || vessel.destroyed || this._hostileOccupied(vessel)) return;
    const room = this._room(vessel.systemId), body = room.runtime.bodies.find(b => b.kind === 'station') || room.runtime.bodies[0];
    vessel.dockedAt = body.id; vessel.helmOwner = null; Object.assign(vessel.ship, { x: body.x, y: body.y + body.radius + 80, vx: 0, vy: 0 });
  }

  step(dt, tick, timestamp = now(), simulatedAt = timestamp) {
    if (this.failed || this.conflicted || this.storageError) return;
    this.tick = tick; this.simulatedAt = simulatedAt;
    this._stepSolCustody(dt);
    for(const vessel of this.vessels.values()){
      if(vessel.systemId!=='sol'||vessel.dockedAt!=='threshold'||vessel.destroyed||vessel.impound||!vessel.ship.solScreening?.pending||vessel.ship.solScreening.phase!=='processing'||!(vessel.ship.solScreening.remainingSeconds>0))continue;
      const present=[...this.captains.values()].filter(c=>c.session&&(c.aboard===vessel.id||c.portVesselId===vessel.id&&c.game.state.systemId==='sol'&&c.game.state.locationId==='threshold'));
      if(!present.length)continue;
      if(stepSolDepartureScreen(vessel.ship,dt,{atThreshold:true}))for(const c of present)c.game._event('sol-screening-ready',{targetVesselId:vessel.id,targetCaptainId:c.id,text:'Threshold checks are complete. Collect your departure result at a port service counter.'});
      this.markDirty();
    }
    this._advanceDirector(timestamp);
    const activeCaptains = [...this.captains.values()].filter(c => !this._isGroupWaiting(c) && (c.session || c.disconnectUntil > timestamp));
    const activeVessels = new Map(), occupiedSystems = new Set(), timeBefore = new Map([...this.captains.values()].map(c => [c.id, c.game.state.stats.time]));
    for (const c of activeCaptains) {
      this._bindCaptain(c); occupiedSystems.add(c.game.state.systemId);
      if(c.aboard&&!c.game.state.person.interiorDown&&(c.game.state.person.health<=0||c.game.state.person.down)){c.game._medicalDownTime=(c.game._medicalDownTime||0)+dt;if(c.game._medicalDownTime>=2.5){this._recoverCaptain(c,'Medics evacuated you to a hospital.');c.input={...EMPTY_INPUT};}}else c.game._medicalDownTime=0;
      if(c.session&&c.game.stepMilitaryRecovery(dt)){c.surfaceCache=null;this.markDirty();}
      let input = timestamp - c.inputAt <= INPUT_TIMEOUT_MS && c.session ? c.input : { ...EMPTY_INPUT };
      if(c.game.medicalRecoveryActive())input={...EMPTY_INPUT};
      if(c.game.militaryRecoveryStatus()?.detained||c.game.state.custody?.phase==='detained')input={...input,fire:false,mine:false,boost:false};
      const vessel = this.vessels.get(c.aboard);
      if(this._gunneryActive(c,vessel)){
        input={...input,x:0,y:0,thrust:0,turn:0,strafe:0,boost:false,brake:false,mine:false};
        this._withShip(c,vessel,()=>applyGunneryAim(c.game,c.game,input));
      }
      c.appliedInput = input; c.ack = c.inputSeq;
      if (c.game.state.mode === 'person' && c.game.state.person.health > 0) {
        const surface = this._surface(c); if (surface) { c.game.state.person.speed = (input.boost ? 155 : 112)*c.game.characterEffects.walkSpeed; movePerson(surface, c.game.state.person, input.x, input.y, dt); }
        // A quiet deck or port still accepts a personal trigger. A staffed ship
        // weapon station and an active boarding fight keep their own authority.
        const shipStation = vessel && c.crewRole === 'weapons' && this._canRole(c, vessel, 'weapons') && this._atStation(c, 'weapons');
        if (c.session && !shipStation && !vessel?.pvp && vessel?.boarding?.phase !== 'active') {
          const shot = c.game.stepPersonalFreeFire(dt, input, surface);
          if (shot) for (const other of activeCaptains) if (other !== c && other.session && this.roomInfo(other).id === this.roomInfo(c).id) other.game._event('person-shot', shot);
        }
      }
      if (vessel) { activeVessels.set(vessel.id, vessel); occupiedSystems.add(vessel.systemId); }
    }
    this._stepExplorations(activeCaptains,dt);
    // Physical hulls do not disappear when their last pilot crosses a tether.
    for (const vessel of this.vessels.values()) if (occupiedSystems.has(vessel.systemId) && !vessel.destroyed && !vessel.impound && (!vessel.dockedAt || vessel.npcContractId && this.captains.get(vessel.ownerId)?.game.state.npcContract?.active || vessel.ship.damageControl?.sections.some(section=>section.fire>0||section.breach>0))) activeVessels.set(vessel.id, vessel);
    const actorsBySystem = new Map();
    for (const vessel of activeVessels.values()) {
      for(const field of ['solCordonHitRemaining','solIndependentHitRemaining'])if(vessel[field]>0)vessel[field]=Math.max(0,finite(vessel[field])-dt);
      const actor = this._actor(vessel), helm = this.captains.get(vessel.helmOwner);
      actor.state.stats.time = timeBefore.get(actor._economyCaptainId || vessel.ownerId) || 0;
      const participants = activeCaptains.filter(c => this._onBoardingDeck(c, vessel));
      const humanHelm=!!(helm&&this._helm(helm,vessel)&&helm.session&&helm.game.state.person.health>0&&!helm.game.state.person.down);
      const pilot = humanHelm ? helm.appliedInput || EMPTY_INPUT : { ...EMPTY_INPUT, flightAssist: vessel.flightAssist !== false };
      if (helm?.session) vessel.flightAssist = pilot.flightAssist;
      const stationGunners=activeCaptains.filter(c=>c.session&&c.aboard===vessel.id&&c.game.state.person.health>0&&!c.game.state.person.down&&c.crewRole==='weapons'&&this._canRole(c,vessel,'weapons')&&this._atStation(c,'weapons'));
      const gunners = stationGunners.filter(c=>c.appliedInput?.fire);
      const weapons = gunners.length ? gunners[this.tick % gunners.length] : null;
      // The same selected mount stays in human hands between shots. NPCs use
      // vacant batteries, then yield the primary mount while the helm fires.
      const humanBatteryIds=[...new Set(stationGunners.flatMap(c=>this._gunneryActive(c,vessel)?[c.game.state.person.gunneryBatteryId||'fore']:c.appliedInput?.fire?['fore']:[]))];
      const crewContext={humanHelm,humanPrimaryFire:!!pilot.fire,humanBatteryIds,
        crewPresent:activeCaptains.some(c=>c.session&&c.aboard===vessel.id&&c.game.state.systemId===vessel.systemId),
        externalConflict:!!(vessel.pvp?.phase==='active'||vessel.occupation?.contested||vessel.npcOccupied),
        docked:!!vessel.dockedAt,contested:actor.state.boarding?.phase==='active'||vessel.pvp?.phase==='active'||!!vessel.occupation?.contested||!!vessel.npcOccupied,
        friendlyShips:[...this.vessels.values()].filter(other=>other.id!==vessel.id&&other.systemId===vessel.systemId&&!other.destroyed&&!other.impound).map(other=>other.ship)};
      actor._watchAttended=crewContext.crewPresent&&!crewContext.externalConflict;
      actor.stepPilot(dt, { ...pilot, fire: false }, { operateShip: !vessel.dockedAt, boardingParticipants: participants.map(c => c.game), crewContext });
      occupiedSystems.add(vessel.systemId);
      if (!vessel.dockedAt && actor.state.boarding?.phase !== 'active' && (weapons || pilot.fire)) {
        // Every battery has one physical cycle, shared by all its operators.
        // Rotate priority within a frame, then allow different batteries to
        // fire concurrently without allowing one crew to duplicate a mount.
        const ordered=gunners.length?gunners.slice(this.tick%gunners.length).concat(gunners.slice(0,this.tick%gunners.length)):[];
        let manual=false;
        for(const gunner of ordered){
          if(!this._gunneryActive(gunner,vessel))continue;
          manual=true;
          if(vessel.npcContractId)actor.npcContractAction('fire',{worker:gunner.game,playerId:gunner.id,input:gunner.appliedInput});
          else{
            const control=this._withShip(gunner,vessel,()=>applyGunneryAim(gunner.game,gunner.game,gunner.appliedInput));
            if(control)actor.fireWeapons(gunner.id,control);
          }
        }
        if(!manual){
          if(vessel.npcContractId&&weapons)actor.npcContractAction('fire',{worker:weapons.game,playerId:weapons.id,input:weapons.appliedInput});
          else if(!vessel.npcContractId)actor.fireWeapons(weapons?.id || helm?.id || vessel.ownerId);
        }
      }
      // Human requests consume the real hull's energy/cooldown first. This is
      // once per vessel, irrespective of how many captains are on its deck.
      actor.stepActiveCrewWeapons(dt,crewContext);
      for (const person of participants) if (!vessel.pvp && actor.state.boarding?.phase === 'active') { actor.updatePersonAim(person.game, person.appliedInput || {}); if (person.appliedInput?.fire) actor.attackBoarder(null, person.game, person.appliedInput); }
      if (vessel.pvp) this._stepPvP(vessel, dt, activeCaptains);
      if (!actorsBySystem.has(vessel.systemId)) actorsBySystem.set(vessel.systemId, []); actorsBySystem.get(vessel.systemId).push(actor);
      this._syncActor(vessel);
    }
    for (const systemId of occupiedSystems) {
      const room = this._room(systemId); room.lastActive = timestamp; room.ticks++;
      const actors = actorsBySystem.get(systemId) || [], recipients = activeCaptains.filter(c => c.game.state.systemId === systemId).map(c => c.game);
      room.coordinator.stepWorld(dt, actors, { recipients });
    }
    for (const vessel of activeVessels.values()) this._syncActor(vessel);
    this._refreshMilitaryOperations();
    for (const c of activeCaptains) {
      c.game.state.stats.time = (timeBefore.get(c.id) || 0) + dt;
      c.events.push(...c.game.drainEvents()); if (c.events.length > 80) c.events.splice(0, c.events.length - 80);
      if (c.session) c.lastSeen = timestamp;
    }
    for (const c of this.captains.values()) if (!this._isGroupWaiting(c) && !c.session && c.disconnectUntil && c.disconnectUntil <= timestamp) {
      const vessel = this.vessels.get(c.aboard);
      const otherActive = vessel && [...this.captains.values()].some(other => other.id !== c.id && other.aboard === vessel.id && other.session);
      if (vessel?.helmOwner === c.id) vessel.helmOwner = null;
      if (otherActive) { if (c.game.state.mode === 'ship') this._cabin(c, vessel); c.crewRole = 'passenger'; }
      else if (!this._canResumeOpeningAtPort(c)) this._restoreAtHome(c, { combatPenalty: c.combatAtDisconnect || this._inCombat(vessel) });
      c.disconnectUntil = 0; c.lastSeen = timestamp; this.markDirty();
    }
    for (const [systemId, room] of this.rooms) if (!occupiedSystems.has(systemId) && timestamp - room.lastActive > 10000) { this._captureRoom(room); this.rooms.delete(systemId); for (const vessel of this.vessels.values()) if (vessel.systemId === systemId) vessel.actor = null; }
    if (activeCaptains.length) this.markDirty();
  }

  roomInfo(c) {
    const s = c.game.state, vessel = this.vessels.get(c.aboard);
    const kind = s.mode === 'ship' ? 'system' : vessel && s.interior?.kind==='eva' ? 'eva' : vessel && ['ship', 'enemy'].includes(s.interior?.kind) ? vessel.boarding?.kind === 'assault' ? 'boarding' : 'ship' : s.interior?.kind === 'derelict' ? 'derelict' : s.interior?.kind === 'site' ? 'site' : 'surface';
    const suffix = kind === 'system' ? s.systemId : ['ship', 'boarding', 'eva'].includes(kind) ? c.aboard : kind==='site'&&s.interior?.location?.site?.military&&s.exploration?.key?s.exploration.key:`${s.systemId}:${s.locationId}`;
    return { id: `${this.id}:${kind}:${suffix}`, kind, systemId: s.systemId, locationId: s.locationId, vesselId: c.aboard || null };
  }
  _publicCaptain(c, viewer = null) {
    const room = this.roomInfo(c), person = c.game.state.person, vessel = this.vessels.get(c.aboard);
    const hostile = viewer && vessel && viewer.aboard === vessel.id && this._captainTeam(c, vessel) !== this._captainTeam(viewer, vessel);
    return { captainId: c.id, name: c.name, military:this._militaryPublicRecord(c), online: !!c.session, systemId: c.game.state.systemId, roomId: room.id, locationId: room.locationId, roomKind: room.kind, vesselId: c.aboard || null, crewRole: c.crewRole, mode: c.game.state.mode,
      appearance: clone(person.appearance), maxHealth:person.maxHealth||100, x: person.x, y: person.y, vx: person.vx || 0, vy: person.vy || 0, facing: person.facing, health: person.health, down: !!person.down,
      weapon: person.weapon, weaponDrawn: person.weaponDrawn, aimAngle: person.aimAngle, aimManual: person.aimManual, lastShot: clone(person.lastShot || null), aimTargetId: person.aimTargetId, attackUntil: person.attackUntil, hitUntil: person.hitUntil, team: hostile ? 'hostile' : 'friendly',
      sleeping: !c.session, home: c.home ? { kind: c.home.kind, systemId: c.home.systemId, locationId: c.home.locationId, vesselId: c.home.vesselId } : null };
  }
  _publicVessel(vessel, viewer) {
    const casualCrew = this._syncCasualCrew(vessel);
    const owner = this.captains.get(vessel.ownerId), occupants = [...this.captains.values()].filter(c => c.aboard === vessel.id), source = this.vessels.get(viewer.aboard), helmsman = this.captains.get(vessel.helmOwner), occupiedBerths = this._berthsUsed(vessel), humanBerths = occupiedBerths - this._casualBerths(vessel);
    return { id: vessel.id, ownerId: vessel.ownerId, ownerName: vessel.npcContractId?(owner.game.state.npcContract?.military?.branchId==='navy'?'Freewake Navy':'Local service cooperative'):owner.name, name: vessel.name, classId: vessel.ship.classId, systemId: vessel.systemId, dockedAt: vessel.dockedAt,
      ...Object.fromEntries(['x', 'y', 'vx', 'vy', 'angle', 'angularVelocity', 'hull', 'maxHull', 'shield', 'maxShield', 'radius', 'renderLength', 'renderWidth'].map(key => [key, vessel.ship[key]])),
      lastShot: clone(vessel.ship.lastShot || null),
      allowCrew: vessel.allowCrew, helmOwner: vessel.helmOwner, helmName: helmsman?.name || null, helmOccupied: !!vessel.helmOwner && (!helmsman || !!helmsman.session || helmsman.disconnectUntil > now()), berths: getShipClass(vessel.ship.classId).berths, occupants: occupants.length, occupiedBerths, availableBerths: Math.max(0, getShipClass(vessel.ship.classId).berths - humanBerths), installedBunks: vessel.installedBunks,
      ...(casualCrew ? { casualCrew: { requestedCount: casualCrew.requestedCount, activeCount: casualCrew.activeCount, reserveCount: casualCrew.reserveCount, lostCount: casualCrew.lostCount } } : {}),
      crewAshore: this._crewAshore(vessel), canPilot: this._canRole(viewer, vessel, 'helm'),
      bunks: clone(vessel.bunks), canBoard: this._canBoard(viewer, vessel), destroyed: !!vessel.destroyed,
      disabled: this._npcEngineDisabled(vessel) || !vessel.destroyed && vessel.ship.hull <= vessel.ship.maxHull * .48 && vessel.ship.shield <= vessel.ship.maxShield * .2,
      hostile: this._shipsHostile(source, vessel), occupation: clone(vessel.occupation || null), npcHostile: !!vessel.npcHostile, captured: !!vessel.captured,
      canDeclareHostility: this._canDeclareHostility(viewer, vessel), canHostileBoard: this._canHostileBoard(viewer, vessel), canTakeHelm: viewer.aboard === vessel.id && this._canTakeCapturedHelm(viewer, vessel),
      canReturn: viewer.aboard === vessel.id && this._canReturn(viewer), boardingAction: this._boardingAction(viewer, { vessel }),
      npcContractId:vessel.npcContractId||null, grantedRoles: viewer.id === owner.id && !vessel.npcContractId ? [...STATION_ROLES] : vessel.grants[viewer.id]?.roles || [], ...(viewer.id === owner.id && !vessel.npcContractId ? { grants: clone(vessel.grants) } : {}) };
  }
  snapshotFor(c, { drainEvents = true, compact = false, worldViews = null } = {}) {
    const timestamp = now(), room = this.roomInfo(c), vessel = this.vessels.get(c.aboard || c.portVesselId || c.ownedVesselId), ownState = c.game.state;
    if (vessel) this._syncCasualCrew(vessel);
    const exteriorGunnery=this._gunneryActive(c,c.aboard?this.vessels.get(c.aboard):null);
    const aboardOwner = (c.aboard || c.portVesselId && this._canBoard(c, vessel)) && vessel ? this.captains.get(vessel.ownerId) : null;
    const ship = aboardOwner ? vessel.ship : ownState.ship;
    const boarding = aboardOwner && this._onBoardingDeck(c, vessel) ? this._viewBoarding(c, vessel) : null;
    let state;
    if (compact) state = clone({ ...Object.fromEntries(MOTION_STATE_FIELDS.map(key => [key, ownState[key]])), ship, boarding });
    else {
      // Off-system world records live in realm persistence; do not clone them just to discard them.
      const { worlds, explorationRecords, worldDirector, gamblingSession, gamblingView, ship: ownedShip, cameraPreferences: localCameraPreferences, cameraRevision: localCameraRevision, ...personalState } = ownState;
      state = clone(personalState); state.ship = clone(ship); state.boarding = clone(boarding);
      state.worldDirector=clone(this.director);
      const {warzoneSpace,warzoneLastVisit,solCordon,...publicRecord}=this._room(state.systemId).record;
      state.worlds = { [state.systemId]: clone(publicRecord) };
      if (aboardOwner) {
        state.crew = clone(this._crewFor(vessel));
      }

    }
    if (aboardOwner) { state.cargo = clone(this._inventoryFor(vessel).cargo); if (!compact) state.upgrades = clone(this._inventoryFor(vessel).upgrades); }
    state.interior = clone(ownState.interior);
    if (state.interior && c.aboard && ['ship', 'enemy'].includes(state.interior.kind)) state.interior.location = { ...state.interior.location, ...clone(this._locationForVessel(vessel, c)), vesselId: vessel.id, hull: vessel.ship.hull, maxHull: vessel.ship.maxHull };
    else if(state.interior?.kind==='eva'&&c.aboard)state.interior.location=clone(this._location(c));
    else if (state.interior?.kind === 'derelict') state.interior.location = clone(this._location(c));
    const currentDock = c.aboard ? this._dockedBody(vessel) : null;
    state.multiplayer = { groupStartStatus: c.launchStatus || null, waitingForGroupStart: this._isGroupWaiting(c), captainId: c.id, name: c.name, realmCode: this.id, ownedVesselId: c.ownedVesselId, aboardVesselId: c.aboard || null, crewRole: c.crewRole, weaponsAllowed:!!c.aboard&&this._canRole(c,vessel,'weapons'),canIsolateBypass:ship.watchIncident?.phase==='warning'&&this._canIsolateBypass(c,vessel),crewOrdersAllowed:this._crewOrdersAllowed(c,c.aboard?this.vessels.get(c.aboard):null),powerAllowed:!!c.aboard&&((ownState.mode==='ship'&&vessel?.helmOwner===c.id&&this._canRole(c,vessel,'helm'))||(ownState.interior?.kind==='ship'&&this._canRole(c,vessel,'engineering')&&this._atStation(c,'engineering'))), home: clone(c.home), serverAuthoritative: true,
      dockedAt: currentDock?.id || null, dockedName: currentDock?.name || null, dockedKind: currentDock?.kind || null, solClearance:this._solClearanceFor(c),solReview:solCordonReview(this.rooms.get('sol')?.runtime||this.worlds.sol?.record,ship.id),
      solScreeningAllowed:!!vessel&&!vessel.destroyed&&vessel.systemId==='sol'&&vessel.dockedAt==='threshold'&&state.systemId==='sol'&&state.locationId==='threshold'&&!state.interior&&[c.portVesselId,c.ownedVesselId].includes(vessel.id)&&this._canRole(c,vessel,'helm')&&this._nearTypes(c,['mechanic','merchant','jobboard','npc']),
      canUseBoardingAirlock: this._canUseBoardingAirlock(c), boardingTargets: this._boardingTargets(c),
      returnVesselId: c.returnVesselId || null, portVesselId: c.portVesselId || null, hostileBoarding: !!(c.aboard && (vessel.npcHostile || c.boardingTeam && c.boardingTeam !== vessel.ownerId)), canReturn: this._canReturn(c), canTakeHelm: this._canTakeCapturedHelm(c, vessel) };
    const opening = c.game.openingMissionStatus();
    // Person snapshots omit the asteroid field and may display a visited hull.
    // These view-only facts retain the opening's own cargo/berth context.
    state.openingMissionAvailability = opening.active ? { id: opening.id, systemId: 'hearth', oreFieldExhausted: opening.fallbackAvailable, oreAvailable: opening.oreAvailable, ownShipHere: c.game.openingOwnShipHere() } : null;
    state.npcLife = this._npcView(c, timestamp);
    state.gamblingView = c.game.gamblingStatus({ includeReplay: false });
    state.militaryOperationsView = this._militaryOperationsView(c);
    state.earthCampaignView = c.game.earthLiveCampaignStatus?.() || c.game.earthCampaignStatus?.() || null;
    // The visible deck may belong to someone else. This private view retains
    // the authenticated captain's own company and its real physical berth.
    if(!compact)state.voyageView={crewWhereabouts:clone(c.game.crewWhereabouts())};
    state.warzoneView = c.game.warzoneStatus();
    // Encounter rolls stay with the authority. A clear watch is not a promise
    // that nothing will happen, and a client cannot inspect a future alarm.
    if(state.npcContract?.navy){delete state.npcContract.navy.attackPlanned;delete state.npcContract.navy.attackAt;}
    const relevantWorld = this._room(state.systemId).runtime, inSpace = room.kind === 'system'||exteriorGunnery;
    // Crew inside a hull do not receive its full exterior scene. Retain only
    // current, explicitly targeted danger so their score follows the same
    // attack as the pilot's without exposing distant actors or planned events.
    const bossThreat=c.aboard?bossMusicContext(relevantWorld,ship.id):null;
    state.musicThreat = c.aboard ? {...occupiedVesselThreats(relevantWorld, ship, c.id),...(bossThreat?.bossObserved?bossThreat:{})} : null;
    // The broadcaster may reuse neutral world data only within this one
    // synchronous batch. It creates a fresh map after every simulation pass;
    // commands and standalone snapshots do not keep or use this cache.
    const worldViewKey = `${compact}:${inSpace}`;
    let commonWorld = worldViews?.get(relevantWorld)?.get(worldViewKey);
    if (!commonWorld) {
      if (compact) {
        commonWorld = clone(Object.fromEntries(MOTION_WORLD_FIELDS.filter(key=>key!=='warzone'&&key!=='solCordon').map(key => [key, inSpace || key.startsWith('mining') ? relevantWorld[key] : []])));
        commonWorld.asteroidStates = inSpace ? relevantWorld.asteroids.map(rock => [rock.id, Math.round(rock.angle * 1000) / 1000, rock.hp, rock.ore, rock.crystal]) : [];
      } else if (inSpace) {const {warzone,solCordon,...publicWorld}=relevantWorld;commonWorld=clone(publicWorld);}
      else {
        const { asteroids, enemies, bullets, pickups, traffic, signals, warzone, solCordon, ...metadata } = relevantWorld;
        commonWorld = clone({ ...metadata, asteroids: [], enemies: [], bullets: [], pickups: [], traffic: [], signals: [] });
      }
      commonWorld.enemies = (commonWorld.enemies || []).filter(enemy => !enemy.canonicalVesselId && !enemy.promotedVesselId);
      if (worldViews) {
        if (!worldViews.has(relevantWorld)) worldViews.set(relevantWorld, new Map());
        worldViews.get(relevantWorld).set(worldViewKey, commonWorld);
      }
    }
    // Captain-specific signal progress and allegiance never enter the shared
    // projection. The common tree is already detached from authority state.
    const world = { ...commonWorld, signals: commonWorld.signals.map(signal => signal.id === 'hearth:story:tinbell' ? { ...signal, resolved: c.game.hasFlag('belt_signal_scanned') } : signal) };
    world.solCordon=solCordonView(relevantWorld.solCordon,aboardOwner&&vessel?.systemId===state.systemId?vessel.id:null);
    const fleetController=c.aboard&&vessel?(this.captains.get(vessel.helmOwner)||this.captains.get(vessel.occupation?.controllerId)||this.captains.get(vessel.ownerId)):c;
    world.warzone=warzoneSpaceView(relevantWorld,{factionId:fleetController?.game.warzoneFaction(),hostileFactions:[...(vessel?.warzoneHostileFactions||[]),...(fleetController?.game.warzoneHostilities()||[])]});
    if(!inSpace&&world.warzone){world.warzone.projectiles=[];world.warzone.effects=[];}
    if(state.exploration?.encounter?.warzoneGround)state.exploration.encounter=warzoneGroundView(ownState.exploration.encounter,{factionId:c.game.warzoneFaction(),hostileFactions:c.game.warzoneHostilities()});
    const players = room.kind === 'system' ? [] : [...this.captains.values()].filter(other => other.id !== c.id && (other.session || other.aboard || other.home) && (other.game.state.mode === 'person' && this.roomInfo(other).id === room.id || ['ship', 'boarding'].includes(room.kind) && other.aboard === c.aboard && this._helm(other, vessel))).map(other => {
      const person = this._publicCaptain(other, c);
      // The space camera does not remove the pilot's body from this deck.
      // Presence still reports their ship perspective; only this deck view is projected.
      return this._helm(other, vessel) ? { ...person, ...helmPoint(vessel), mode: 'person', perspective: 'ship', station: 'helm', roomId: room.id, vx: 0, vy: 0, facing: 'up', weaponDrawn: false, aimManual: false, lastShot: null, attackUntil: 0 } : person;
    });
    const remoteShips = inSpace ? [...this.vessels.values()].filter(v => v.systemId === state.systemId && v.id !== c.aboard && !v.dockedAt).map(v => ({ ...this._publicVessel(v, c), ...Object.fromEntries(['x', 'y', 'vx', 'vy', 'angle', 'angularVelocity', 'hull', 'maxHull', 'shield', 'maxShield', 'radius'].map(key => [key, v.ship[key]])), mode: 'ship', online: [...this.captains.values()].some(other => other.aboard === v.id && other.session) })) : [];
    const motion = { protocol: 1, tick: this.tick, serverTime: timestamp, simulatedAt: this.simulatedAt, ack: c.ack, state, world, room, players, remoteShips,
      events: drainEvents ? c.events.splice(0, 80) : clone(c.events) };
    if (compact) return { ...motion, partial: true };
    return { ...motion, groupStart: this._groupStartView(c), cameraPreferences: clone(c.cameraPreferences), cameraRevision: c.cameraRevision,
      crew: vessel ? [...this.captains.values()].filter(other => other.aboard === vessel.id).map(other => ({ captainId: other.id, name: other.name, military:this._militaryPublicRecord(other), role: other.crewRole, online: !!other.session })) : [],
      fleet: [...this.vessels.values()].map(v => this._publicVessel(v, c)), presence: [...this.captains.values()].map(other => { const p = this._publicCaptain(other); return { captainId: p.captainId, name: p.name, military:p.military, online: p.online, systemId: p.systemId, roomId: p.roomId, locationId:p.locationId, roomKind:p.roomKind, vesselId: p.vesselId, crewRole: p.crewRole, mode: p.mode, sleeping: p.sleeping, home: p.home }; }),
      homes: Object.values(this.leases).filter(home => home.systemId === state.systemId && home.locationId === state.locationId && (!home.expiresAt || home.expiresAt > now())).map(clone),
      homeOffers: { room: { credits: 50, permanent: true }, outpost: { credits: 180, ore: 12 }, bunk: { credits: 60, ore: 4 } },
      realm: { code: this.id, name: this.name, seed: this.seed, online: this.onlineCount, capacity: MAX_ONLINE, persistence: this.persistence.kind, settings: this.settings } };
  }
  document() {
    for (const room of this.rooms.values()) this._captureRoom(room);
    const captains = {};
    for (const c of this.captains.values()) {
      c.game._persistRuntime(); c.game.state.lastSaveAt = c.game.state.stats.time;
      const { worlds, explorationRecords, worldDirector, cameraPreferences: localCameraPreferences, cameraRevision: localCameraRevision, openingMissionAvailability, npcLife, militaryOperationsView, earthCampaignView, warzoneView, voyageView, ...personalState } = c.game.state;
      const game = clone(personalState); game.worlds = {};
      captains[c.id] = { id: c.id, name: c.name, launchStatus: c.launchStatus || null, launchReady: c.launchReady === true, tokenHash: c.tokenHash, createdAt: c.createdAt, lastSeen: c.lastSeen, home: clone(c.home), cameraPreferences: clone(c.cameraPreferences), cameraRevision: c.cameraRevision, ownedVesselId: c.ownedVesselId, aboard: c.aboard, crewRole: c.crewRole, returnVesselId: c.returnVesselId || null, portVesselId: c.portVesselId || null, boardingTeam: c.boardingTeam || null, combatAtDisconnect: c.combatAtDisconnect || false, recentCommands: clone(c.recentCommands), game };
    }
    const vessels = Object.fromEntries([...this.vessels].map(([id, vessel]) => { const { actor, ...data } = vessel; return [id, clone(data)]; }));
    return { format: 1, galaxyEpoch: GALAXY_EPOCH, spaceVersion: SYSTEM_SPACE_VERSION, worldTypesVersion: WORLD_TYPES_VERSION, stationGeographyVersion: STATION_GEOGRAPHY_VERSION, planetLayoutVersion: PLANET_LAYOUT_MIGRATION_VERSION, realmId: this.id, name: this.name, seed: this.seed, settings: clone(this.settings), groupStart: clone(this.groupStart), militaryOperations:clone(this.militaryOperations),earthSurvivors:clone(this.earthSurvivors), ownerId: this.ownerId, createdAt: this.createdAt, socialEpochAt: this.socialEpochAt, updatedAt: now(), director:clone(this.director), npcHolds: Object.fromEntries([...this.npcHolds].map(([id, holds]) => [id, clone(holds)])), captains, vessels, worlds: clone(this.worlds), sites: clone(this.sites), leases: clone(this.leases) };
  }
  async flush(targetRevision = this.revision) {
    if (this.failed) throw new Error('This realm must be reloaded from its last durable state.');
    if (this.conflicted) throw new PersistenceConflict(this.version);
    while (this.persistedRevision < targetRevision) {
      if (this.flushing) { await this.flushing; continue; }
      const capturedRevision = this.revision, snapshot = this.document();
      this.flushing = (async () => {
        try { const saved = await this.persistence.save(this.id, this.version, snapshot); this.version = saved.version; this.persistedRevision = capturedRevision; this.storageError = null; }
        catch (error) {
          this.storageError = error;
          if (error instanceof PersistenceConflict) { this.conflicted = true; this.onConflict(this, error); }
          throw error;
        } finally { this.flushing = null; }
      })();
      await this.flushing;
    }
  }
  async shutdown() { for (const c of this.captains.values()) if (c.session) { c.lastSeen = now(); c.disconnectUntil = now() + DISCONNECT_GRACE_MS; } this.markDirty(); await this.flush(); }
}
Object.assign(Realm.prototype,LivelihoodAuthority);
Object.assign(Realm.prototype,MilitaryOperationsAuthority);
Object.assign(Realm.prototype,MilitaryRecoveryAuthority);
Object.assign(Realm.prototype,SolCustodyAuthority);
Object.assign(Realm.prototype,EarthSurvivorAuthority);
