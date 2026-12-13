// Physical casualty state shared by the authored and generated simulations.
// Art never rolls an injury, moves a casualty, restores health or spends a kit.
export const CASUALTY_RULES = Object.freeze({
  scenarioBleedDuration:30, campaignBleedDuration:85, civilianBleedDuration:24,
  criticalBleedDuration:18, dragReach:65, dragSpeed:.48,
  sidearmRounds:7, sidearmInterval:.62, sidearmDamage:18, sidearmRange:285,
});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const armed=a=>a?.team!=='civilian'&&a?.kind!=='civilian'&&a?.team!=='survivor';
const hash=value=>{let n=2166136261;for(const c of String(value))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};

export function casualtyEquipment(actor,{bleedDuration=CASUALTY_RULES.scenarioBleedDuration}={}){
  return {injury:null,bleed:0,bleedDuration,draggingId:null,draggedById:null,
    ...(armed(actor)?{sidearmAmmo:CASUALTY_RULES.sidearmRounds,sidearmCooldown:0}:{})};
}

/** Elapsed danger, not time remaining. Stable casualties are no longer bleeding. */
export function bleedFraction(actor,fallbackDuration=CASUALTY_RULES.scenarioBleedDuration){
  if(!actor?.downed||actor.alive===false||actor.injury?.stabilized)return 0;
  return clamp(finite(actor.bleed)/Math.max(1,finite(actor.bleedDuration,fallbackDuration)),0,1);
}
export function bleedRemaining(actor,fallbackDuration=CASUALTY_RULES.scenarioBleedDuration){
  if(actor?.injury?.stabilized)return Infinity;
  return Math.max(0,finite(actor?.bleedDuration,fallbackDuration)-finite(actor?.bleed));
}
export function advanceCasualtyBleeding(actor,dt,fallbackDuration=CASUALTY_RULES.scenarioBleedDuration){
  if(!actor?.alive||!actor.downed||actor.injury?.stabilized)return false;
  actor.bleed=finite(actor.bleed)+Math.max(0,finite(dt));
  return bleedRemaining(actor,fallbackDuration)<=0;
}
export function casualtyLimbMissing(actor,region){
  return actor?.injury?.amputated===true&&actor.injury.region===region;
}
export const canRecoverCasualty=actor=>!!actor?.alive&&!!actor.downed&&!actor.injury?.amputated;
// Extraction still checks the actor's actual position. A stabilized casualty
// may reach the zone through another person's physical dragging movement.
export const canBeEvacuated=actor=>!!actor?.alive&&(!actor.downed||actor.injury?.stabilized===true);

/** Only an actual incapacitating blast can change anatomy. The bounded roll is
 * independent of rendering and deterministic for the same authoritative hit. */
export function recordCasualtyInjury(actor,{cause='bullet',damage=0,weapon='',time=0,angle=0,
  bleedDuration=CASUALTY_RULES.scenarioBleedDuration}={}){
  if(!actor||!(damage>0)||actor.hp>0&&!actor.downed)return actor?.injury||null;
  const seed=hash(`${actor.id}:${actor.life||0}:${Math.floor(time*1000)}:${weapon}`);
  const heavyBlast=cause==='blast'&&['rocket','tank-cannon','artillery','airstrike','frag','grenade','40mm'].includes(weapon)&&
    damage>=Math.max(92,finite(actor.maxHp,100)*.8);
  const amputated=actor.injury?.amputated===true||heavyBlast&&(seed%100)<44;
  const region=actor.injury?.amputated?actor.injury.region:amputated?((seed>>>8)&1?'leftLeg':'rightLeg'):'torso';
  actor.injury={cause:cause==='blast'?'blast':cause==='collapse'?'collapse':'bullet',region,
    severity:amputated?'critical':'wounded',amputated,stabilized:false,
    angle:finite(angle)};
  if(actor.fieldSquadId)actor.fieldTransportComplete=false;
  actor.bleedDuration=amputated?Math.min(bleedDuration,CASUALTY_RULES.criticalBleedDuration):bleedDuration;
  return actor.injury;
}

/** Treatment consumes supplies in the caller. A missing limb never regrows. */
export function finishCasualtyTreatment(actor,{healthFraction=.6}={}){
  if(!actor?.alive||!actor.downed)return false;
  actor.bleed=0;actor.reviveProgress=0;actor.suppression=0;
  if(actor.injury?.amputated){actor.injury={...actor.injury,stabilized:true};actor.hp=Math.max(1,actor.hp||1);}
  else{actor.downed=false;actor.hp=Math.max(1,Math.round(actor.maxHp*healthFraction));if(actor.injury)actor.injury={...actor.injury,stabilized:true};}
  return true;
}

export function canUseDownedSidearm(actor){
  return !!actor?.alive&&!!actor.downed&&armed(actor)&&actor.sidearmAmmo>0&&
    actor.draggedById==null&&bleedFraction(actor)<(actor.injury?.severity==='critical'?.42:.76);
}
export function spendDownedSidearmRound(actor){
  if(!canUseDownedSidearm(actor)||finite(actor.sidearmCooldown)>0)return false;
  actor.sidearmAmmo--;actor.sidearmCooldown=CASUALTY_RULES.sidearmInterval;return true;
}

export function stopCasualtyDrag(helper,roster=[]){
  if(!helper)return;
  const casualty=roster.find(a=>a.id===helper.draggingId);
  if(casualty?.draggedById===helper.id){casualty.draggedById=null;casualty.moving=false;}
  helper.draggingId=null;delete helper.dragDistance;
}
export function releaseCasualtyLinks(actor,roster=[]){
  stopCasualtyDrag(actor,roster);
  const helper=roster.find(a=>a.id===actor?.draggedById);
  if(helper?.draggingId===actor.id)stopCasualtyDrag(helper,roster);
  if(actor)actor.draggedById=null;
}
export function beginCasualtyDrag(helper,casualty,{clear=()=>true}={}){
  if(!helper?.alive||helper.downed||helper.vehicleId!=null||!casualty?.alive||!casualty.downed||
    casualty.vehicleId!=null||helper.id===casualty.id||distance(helper,casualty)>CASUALTY_RULES.dragReach||
    casualty.draggedById!=null&&casualty.draggedById!==helper.id||
    helper.draggingId!=null&&helper.draggingId!==casualty.id||!clear(helper,casualty))return false;
  helper.draggingId=casualty.id;helper.dragDistance=clamp(distance(helper,casualty),28,48);
  casualty.draggedById=helper.id;casualty.reviveProgress=0;return true;
}

/** Both ends use the normal collision predicate in short swept steps. A failed
 * casualty step rejects the helper step too; no teleport through a wall/hull. */
export function moveCasualtyPair(helper,casualty,dx,dy,{free=()=>true,clear=()=>true}={}){
  if(!helper?.alive||helper.downed||!casualty?.alive||!casualty.downed||
    helper.draggingId!==casualty.id||casualty.draggedById!==helper.id)return false;
  const start={x:helper.x,y:helper.y},bodyStart={x:casualty.x,y:casualty.y};
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/4));
  const advance=(x,y)=>{
    const next={x:helper.x+x,y:helper.y+y},d=distance(next,casualty),pull=Math.min(Math.max(0,d-finite(helper.dragDistance,32)),Math.hypot(x,y));
    const body=d>0?{x:casualty.x+(next.x-casualty.x)/d*pull,y:casualty.y+(next.y-casualty.y)/d*pull}:{x:casualty.x,y:casualty.y};
    if(!free(next,helper)||!free(body,casualty)||!clear(casualty,body)||!clear(next,body))return;
    helper.x=next.x;helper.y=next.y;casualty.x=body.x;casualty.y=body.y;
    if(pull>.001)casualty.angle=Math.atan2(helper.y-casualty.y,helper.x-casualty.x);
  };
  for(let i=0;i<steps;i++){if(dx)advance(dx/steps,0);if(dy)advance(0,dy/steps);}
  helper.moving=distance(start,helper)>.01;casualty.moving=distance(bodyStart,casualty)>.01;
  return true;
}
