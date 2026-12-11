/** Reckoning battle co-op wire contract, adapted from CHALK/Farwake.
 * create {protocol,name,battleId,difficulty}; join {protocol,code,name};
 * resume {protocol,code,playerId,token}. joined returns {session,room}.
 * Snapshot-delta packets decode to {state,room,init,selfId,actorId,ack,tick,
 * serverTime,events}; init={battleId,difficulty,epoch,roundId,spec}.
 * epoch advances on ownership and battle changes; roundId advances only when
 * physical battle state is recreated. Joining a room must not reset its renderer.
 * input {seq,epoch,input,cancelActions?}; ready {id,epoch,ready};
 * configure {id,epoch,battleId?,difficulty?}; start/restart/return_lobby {id,epoch};
 * select_soldier {id,epoch,actorId}; order {id,epoch,order,point?}.
 * Commands receive result {id,ok,reason?}. leave, resync and ping are unsequenced.
 * The server owns battle outcomes. Opening a local menu sends cancelActions and
 * neutral controls; it does not pause other players. No campaign save is changed.
 */
export const PROTOCOL = 1;
export const SIMULATION_HZ = 30;
export const INPUT_HZ = 30;
export const SNAPSHOT_HZ = 10;
export const INPUT_TIMEOUT_MS = 500;
export const DISCONNECT_GRACE_MS = 30000;
export const HOST_PROMOTION_MS = 5000;
export const MAX_HUMANS = 3;
export const ACTOR_IDS = Object.freeze(['leader','squad-0','squad-1']);
export const ONE_SHOT_ACTIONS = Object.freeze(['reload','smoke']);
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
export const normalizeRoomCode = code => String(code || '').trim().toUpperCase().replace(/[\s-]/g,'');
export const validRoomCode = code => ROOM_CODE_PATTERN.test(normalizeRoomCode(code));
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const number = n => Number.isFinite(n) ? n : 0;
export function cleanInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  let moveX=clamp(number(raw.moveX),-1,1),moveY=clamp(number(raw.moveY),-1,1);
  const length=Math.hypot(moveX,moveY);if(length>1){moveX/=length;moveY/=length;}
  const angle=number(raw.aimAngle);
  return {moveX,moveY,aimAngle:Math.atan2(Math.sin(angle),Math.cos(angle)),
    aimActive:raw.aimActive===true&&Number.isFinite(raw.aimAngle),
    fire:raw.fire===true,interact:raw.interact===true,reload:raw.reload===true,
    smoke:raw.smoke===true,crouch:raw.crouch===true,sprint:raw.sprint===true,autoReload:raw.autoReload!==false};
}
export const EMPTY_INPUT = Object.freeze(cleanInput({autoReload:false}));
