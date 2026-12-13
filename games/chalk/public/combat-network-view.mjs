// Packet projection only. Authoritative acoustics, suppression and damage keep
// their original exact event records; receiving a sound never grants sight.
const sourceKeys = Object.freeze(['owner','actorId','sourceActorId','sourceId','victimId','vehicleId']);
const privateFlightKeys = Object.freeze(['originX','originY','firedAt','travelled','rangeRemaining','maxRange',
  'directionX','directionY','segmentStart','segmentEnd','bulletId','nearPassIds','targetId']);
const heardTypes = new Set(['shot','explosion','grenade_launch','grenade_throw','smoke','flashbang','impact','vehicle_engine','tank_damage','hostile_shout','civilian_fear']);
const localPassKeys = Object.freeze(['id','type','time','sourceTime','x','y','team','faction','weapon','victimId',
  'actorId','speedMps','missDistance','closestX','closestY']);
const has = (ids, id) => id != null && ids?.has?.(id) === true;
const roundTime = value => Math.round(value * 10) / 10;

/** A visible flash/throw cannot disclose an unseen muzzle through metadata. */
export function publicCombatVisualView(event,{owned=false,visible=false,knownSourceIds=null,grenade=false}={}) {
  if(!event||!owned&&!visible)return null;
  const out={...event};
  for(const key of sourceKeys)if(!has(knownSourceIds,out[key]))delete out[key];
  for(const key of privateFlightKeys)delete out[key];
  if(grenade&&!owned){
    for(const key of ['startX','startY','targetX','targetY','duration'])delete out[key];
    const dx=out.x-out.px,dy=out.y-out.py,length=Math.hypot(dx,dy);
    if(length>48){out.px=out.x-dx/length*48;out.py=out.y-dy/length*48;}
  }
  return out;
}

/** Exact sound positions require an owned or visible event. Other audible
 * combat reports use anonymous 160-unit cells and 0.1-second timestamps.
 * The caller/client retains its hearing limits; this helper adds no range cap.
 */
export function publicCombatSoundView(event, { owned = false, visible = false, knownSourceIds = null, ownedIds = null } = {}) {
  if (!event) return null;
  const known = id => has(knownSourceIds, id) || has(ownedIds, id);
  if (event.type === 'near_pass') {
    // The crack belongs at the listener, not at the hidden rifle muzzle.
    if (!has(ownedIds, event.victimId)) return null;
    const out = Object.fromEntries(localPassKeys.filter(key => event[key] !== undefined).map(key => [key, event[key]]));
    if (!has(ownedIds, out.actorId)) delete out.actorId;
    return out;
  }
  // An owned shot hitting an unseen opponent must not disclose that casualty.
  const ownSubject = has(ownedIds, event.victimId ?? event.actorId);
  const exact = visible || owned && (event.type !== 'victim_hit' || ownSubject);
  if (exact) {
    const out = { ...event };
    for (const key of privateFlightKeys) delete out[key];
    for (const key of sourceKeys) if (!known(out[key])) delete out[key];
    if (out.tankEventId != null && !known(event.vehicleId ?? event.actorId)) out.tankEventId = `heard:${event.id}`;
    return out;
  }
  if (!heardTypes.has(event.type) || !Number.isFinite(event.x) || !Number.isFinite(event.y) || !Number.isFinite(event.time)) return null;
  if (['hostile_shout','civilian_fear'].includes(event.type) && (event.alive !== true || event.downed)) return null;
  const out = { id: event.id, type: event.type, time: roundTime(event.time),
    sourceTime: roundTime(Number.isFinite(event.sourceTime) ? event.sourceTime : event.time),
    x: Math.round(event.x / 160) * 160, y: Math.round(event.y / 160) * 160,
    team: event.team, ...(event.faction ? { faction: event.faction } : {}), weapon: event.weapon, coarse: true };
  if (event.type === 'impact' && event.material) out.material = event.material;
  if (event.type === 'tank_damage') { out.tankEventType = event.tankEventType; out.tankEventId = `heard:${event.id}`; }
  if (event.type === 'hostile_shout' || event.type === 'civilian_fear') {
    out.alive = true; out.downed = false;
    if (event.type === 'hostile_shout') out.variant = event.variant === 1 ? 1 : 0;
  }
  return out;
}
