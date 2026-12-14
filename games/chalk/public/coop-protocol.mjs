/** CHALK co-op wire contract, adapted from Farwake's authoritative transport.
 * First C -> S: create {protocol,name,mission,difficulty,role,squadRoles}; join {protocol,code,name};
 *   resume {protocol,code,playerId,token}. S -> C: joined {session:{code,playerId,token},room}.
 * Then Farwake snapshot-delta packets decode to snapshot {state,room,init,worldProps,
 *   selfId,actorId,ack,tick,serverTime}. init={seed,mission,difficulty,epoch,campaign,squadRoles}.
 * Preserve a locally generated world's identity; merge state and worldProps in place.
 * C -> S input {seq,epoch,input}; order {id,epoch,order,point?}; start/restart/
 *   swap_roles/return_lobby/continue_operation {id,epoch}; configure {id,epoch,mission,difficulty,squadRoles};
 *   squadRoles contains four canonical loadout IDs; only the host configures them
 *   in the lobby. The chosen equipment does not change Hale's command identity.
 *   story_choice {id,epoch,decisionId,optionId}; members recommend, leaders decide.
 *   tactical_ping {id,epoch,point}; any live assigned soldier may mark a location.
 *   field_support {id,epoch,point}; request the one finite relief commitment.
 *   select_soldier {id,epoch,actorId}; either player chooses any unclaimed soldier.
 *   vehicle_action {id,epoch,action,vehicleId?,seat?,withCompanion?}; the authenticated player
 *   acts through their assigned soldier. Crew changes advance the input epoch.
 *   Driver movement and gunner aim/fire reuse ordinary controls; each station
 *   accepts only its occupant's input. A station change requires a fresh trigger.
 * Room soldiers=[{id,slot,slotId,name,role,commander,alive,downed,claimedBy,connected}] includes all
 * four actors even in the briefing. Disconnected players reserve their selection
 * during reconnect grace. Changing selection advances the epoch without resetting
 * the squad's physical state. Capacity remains two humans, in any of four slots.
 *   leave; ping {sentAt}; resync. Commands optionally receive result {id,ok,reason}.
 * Shared play has no global pause: opening a local menu sends neutral input.
 * Explicit neutral frames carry cancelActions:true to discard pending one-shots.
 */
// Version 17 adds explicit team-owned Random Operations and 4v4 room seats.
// Campaign rooms retain their two-player behavior. Version 16 added tank components, repair identity and timed
// damage events. Private fire deadlines and burst schedules stay on the server.
// Both ends refresh together; combat statistics remain server authoritative.
// Version 19 shares six seeded non-grid layouts, exact polygon banks and longer
// projectile flight. Reload both ends so terrain reconstruction stays identical.
// Version 20 separates a Random Operation participant from a soldier slot.
// create/join accept participantRole:'combatant'|'civilian'|'spectator' and an
// optional combat team. choose_participation changes this choice in the lobby.
// Scenario rooms have eight total people; humansPerTeam caps combatants only.
// Civilian snapshots contain their own sight/hearing; lost civilians become
// observers until the next deployment. A spectator has no controllable actor.
export const PROTOCOL = 20;
export const SIMULATION_HZ = 30;
export const INPUT_HZ = 30;
export const SNAPSHOT_HZ = 10;
export const INPUT_TIMEOUT_MS = 500;
export const DISCONNECT_GRACE_MS = 30000;
export const HOST_PROMOTION_MS = 5000;
export const MAX_HUMANS = 2;
export const MAX_SCENARIO_HUMANS = 8;
export const MAX_TEAM_HUMANS = 4;
export const THROW_ACTIONS = Object.freeze(['frag','flashbang','grenade','smoke','rocket']);
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
export const normalizeRoomCode = code => String(code || '').trim().toUpperCase().replace(/[\s-]/g, '');
export const validRoomCode = code => ROOM_CODE_PATTERN.test(normalizeRoomCode(code));
/** Discrete intent only: never accept an actor override or client vehicle stats. */
export function cleanVehicleAction(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw) || Object.hasOwn(raw,'actorId') ||
      !['board','exit','seat','engine','gear_up','gear_down','ammo','load','reload','unload','service','extinguish'].includes(raw.action)) return null;
  if (raw.vehicleId!==undefined && (!Number.isSafeInteger(raw.vehicleId) || raw.vehicleId<1)) return null;
  if (raw.seat!==undefined && !['driver','gunner','spotter',...Array.from({length:8},(_,i)=>`passenger${i+1}`)].includes(raw.seat)) return null;
  if (raw.withCompanion!==undefined && typeof raw.withCompanion!=='boolean') return null;
  if (raw.action==='ammo' && !['AP','HE','SMOKE','FLARE'].includes(String(raw.ammoType||'').toUpperCase())) return null;
  return {action:raw.action,...(raw.vehicleId!==undefined?{vehicleId:raw.vehicleId}:{}),
    ...(raw.action==='ammo'?{ammoType:String(raw.ammoType).toUpperCase()}:{}),
    ...(raw.seat!==undefined?{seat:raw.seat}:{}),...(raw.action==='board'&&raw.withCompanion!==undefined?{withCompanion:raw.withCompanion}:{})};
}
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const number = n => Number.isFinite(n) ? n : 0;
export function cleanInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  let moveX=clamp(number(raw.moveX),-1,1),moveY=clamp(number(raw.moveY),-1,1);
  const length=Math.hypot(moveX,moveY);if(length>1){moveX/=length;moveY/=length;}
  const throwTargets={};
  for(const type of THROW_ACTIONS){
    const point=raw.throwTargets?.[type];
    if(Number.isFinite(point?.x)&&Number.isFinite(point?.y))throwTargets[type]={x:clamp(point.x,-2400,9600),y:clamp(point.y,-2400,9600)};
  }
  return {moveX,moveY,...(Number.isFinite(raw.vehicleThrottle)?{vehicleThrottle:clamp(raw.vehicleThrottle,-1,1)}:{}),
    ...(Number.isFinite(raw.vehicleSteer)?{vehicleSteer:clamp(raw.vehicleSteer,-1,1)}:{}),aimX:Number.isFinite(raw.aimX)?clamp(raw.aimX,-2400,9600):null,
    aimY:Number.isFinite(raw.aimY)?clamp(raw.aimY,-2400,9600):null,
    throwAimX:Number.isFinite(raw.throwAimX)?clamp(raw.throwAimX,-2400,9600):null,
    throwAimY:Number.isFinite(raw.throwAimY)?clamp(raw.throwAimY,-2400,9600):null,
    throwTargets,
    fire:raw.fire===true,interact:raw.interact===true,reload:raw.reload===true,
    smoke:raw.smoke===true,sprint:raw.sprint===true,grenade:raw.grenade===true,observe:raw.observe===true,
    rocket:raw.rocket===true,nightVision:raw.nightVision===true,
    scopeZoom:[2,4,6].includes(raw.scopeZoom)?raw.scopeZoom:null,
    frag:raw.frag===true,flashbang:raw.flashbang===true};
}
export const EMPTY_INPUT = Object.freeze(cleanInput());
