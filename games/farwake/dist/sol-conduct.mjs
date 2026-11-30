/** Recorded attacks outlast pursuit; a completed inspection resolves the open case. */
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const count=value=>Math.max(0,Math.min(Number.MAX_SAFE_INTEGER-1,Math.floor(finite(value))));
const safeId=value=>typeof value==='string'&&value.length>0&&value.length<=160&&!['__proto__','constructor','prototype'].includes(value)?value:null;
const flagship=world=>world?.traffic?.find(actor=>actor.factionSupercapital===true&&actor.faction==='concord');

export function restoreSolIncidents(raw={}){
 const incidents={};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return incidents;
 for(const [vesselId,incident] of Object.entries(raw)){
  if(!safeId(vesselId)||!incident||typeof incident!=='object')continue;
  const attacks=count(incident.attacks);if(!attacks)continue;
  incidents[vesselId]={attacks,reviewedAttacks:Math.min(attacks,count(incident.reviewedAttacks)),lastTargetId:safeId(incident.lastTargetId)};
 }
 return incidents;
}

/** No mutation: callers can check a real hull without granting a story permit. */
export function solCordonReview(world,vesselId){
 const id=safeId(vesselId),incident=id&&world?.solCordon?.incidents?.[id];
 const attacks=count(incident?.attacks),reviewedAttacks=Math.min(attacks,count(incident?.reviewedAttacks));
 // Saves from before the conduct record still retain Last Accord's attacker
 // list. That is enough to require review, never to invent fresh story facts.
 const legacyAttack=!!id&&flagship(world)?.supercapitalState?.hostileVesselIds?.includes(id)===true;
 return{required:attacks>reviewedAttacks||legacyAttack,attacks:attacks||Number(legacyAttack),reviewedAttacks,lastTargetId:incident?.lastTargetId||null};
}

export function recordSolCordonIncident(world,vesselId,targetId=null){
 const id=safeId(vesselId);if(!world?.solCordon||!id)return null;
 const incidents=world.solCordon.incidents||={};
 const incident=incidents[id]||{attacks:0,reviewedAttacks:0,lastTargetId:null};
 incident.attacks=Math.min(Number.MAX_SAFE_INTEGER-1,count(incident.attacks)+1);
 incident.lastTargetId=safeId(targetId)||incident.lastTargetId;
 incidents[id]=incident;return incident;
}

/** Authority-only completion hook after the actual bounded inspection ends. */
export function completeSolCordonReview(world,vesselId){
 const id=safeId(vesselId);if(!world?.solCordon||!id)return false;
 const review=solCordonReview(world,id),incidents=world.solCordon.incidents||={};
 if(review.attacks)incidents[id]={attacks:review.attacks,reviewedAttacks:review.attacks,lastTargetId:review.lastTargetId};
 const visit=world.solCordon.visits?.[id];
 if(visit){visit.aggressive=false;visit.approach=false;visit.tractor=null;visit.tractorSuppressed=0;}
 const actor=flagship(world),state=actor?.supercapitalState;
 if(state){
  state.hostileVesselIds=(state.hostileVesselIds||[]).filter(value=>value!==id);
  if(state.targetVesselId===id){state.phase='idle';state.remaining=0;state.targetVesselId=null;state.targetId=null;actor.active=false;actor.targetVesselId=null;actor.targetId=null;}
 }
 for(const enemy of world.enemies||[]){
  const state=enemy.solCordon&&enemy.cordonState;if(!state||state.targetVesselId!==id)continue;
  state.phase='idle';state.remaining=0;state.targetVesselId=null;state.targetId=null;enemy.active=false;enemy.targetVesselId=null;enemy.targetId=null;
 }
 world.bullets=(world.bullets||[]).filter(bullet=>bullet.targetVesselId!==id||!bullet.solCordon&&!bullet.factionSupercapital);
 return review.required;
}
