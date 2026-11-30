/** Shared-world Earth operations. Clients submit intentions; physical state decides progress. */
import { EARTH_CAMPAIGN, EARTH_CAMPAIGN_ID } from './earth-campaign-content.mjs';
import { enemyHullProfile } from './fleet.mjs';
import { systemBodyPosition } from './system-space.mjs';
import { earthAftermathDefinition, earthAftermathDefinitions } from './earth-aftermath-content.mjs';
import { EARTH_EVIDENCE, earthContinuingLives, earthSponsorText } from './earth-investigation.mjs';
import { earthAftermathStatus } from './earth-aftermath-rules.mjs';
import { earthSurvivorDefinition, earthSurvivorReception, sharedEarthSurvivor, writeSharedEarthSurvivor, normalizeEarthRecovery, earthRecoveryLocation } from './earth-survivors.mjs';
import { markSolExposure } from './sol-screening.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const finite=(value,fallback=0)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const integer=(value,max=1e6)=>clamp(Math.floor(finite(value)),0,max);
const object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hash=value=>{let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),c.charCodeAt(0)+16777619);return(h>>>0).toString(36);};
const flightKind=kind=>['earth-scan','earth-rescue','earth-defense'].includes(kind);
const definitions=()=>[EARTH_CAMPAIGN,...earthAftermathDefinitions()];
const definitionFor=id=>!id||id===EARTH_CAMPAIGN_ID?EARTH_CAMPAIGN:earthAftermathDefinition(id);
const definitionForStep=step=>definitionFor(step?.threadId)||EARTH_CAMPAIGN;
const recordFor=(game,id=EARTH_CAMPAIGN_ID)=>game.state.narrative?.quests?.[id];
const currentStep=(record,definition=EARTH_CAMPAIGN)=>record?.status==='active'?definition?.stages[record.stage]:null;
const fail=(reason,code='requirements')=>({ok:false,reason,code});
const conscious=game=>game.state.person?.health>0&&!game.state.person.down;
const operationPrefix=(earth,step)=>`earth:${earth.key}:${step.id}:`;
const operationId=(earth,step)=>`${operationPrefix(earth,step)}${earth.operation?.attempt??earth.attempts[step.id]??0}`;
const enemyId=(earth,step,wave,index)=>`${operationId(earth,step)}:wave:${wave}:${index}`;
const markerId=(earth,step,game)=>game?._earthSurvivors&&step.kind==='earth-rescue'?`earth-survivor:${step.passenger.id}`:`earth-marker:${earth.key}:${step.id}`;
const expectedTargets=(earth,step)=>step.waves.flatMap((wave,w)=>Array.from({length:wave.count},(_,i)=>enemyId(earth,step,w,i)));

export function normalizeEarthCampaignRecord(raw,stage,status='active',definition=EARTH_CAMPAIGN){
 const rescueSteps=definition.stages.filter(step=>step.kind==='earth-rescue'),defenseSteps=definition.stages.filter(step=>step.kind==='earth-defense'),survivorIds=new Set(rescueSteps.map(step=>step.passenger.id));
 const value=object(raw),step=status==='active'?definition.stages[stage]:null,attempts={};
 for(const definition of defenseSteps)attempts[definition.id]=integer(value.attempts?.[definition.id],10000);
 const result={key:typeof value.key==='string'&&/^[a-z0-9-]{1,70}$/.test(value.key)?value.key:null,delivered:[...new Set((Array.isArray(value.delivered)?value.delivered:[]).filter(id=>survivorIds.has(id)))],verified:[...new Set((Array.isArray(value.verified)?value.verified:[]).filter(id=>survivorIds.has(id)))],recovery:normalizeEarthRecovery(value.recovery,definition),failures:integer(value.failures,10000),recoveries:integer(value.recoveries,10000),attempts,passenger:null,operation:null};
 if(result.recovery&&(status!=='active'||step?.kind!=='earth-rescue'||step.passenger.id!==result.recovery.survivorId))result.recovery=null;
 const passenger=object(value.passenger),pickup=rescueSteps.find(s=>s.passenger.id===passenger.id),pickupIndex=definition.stages.findIndex(s=>s.id===pickup?.id),dropIndex=definition.stages.findIndex(s=>s.kind==='earth-deliver'&&s.rescueId===pickup?.id);
 if(status==='active'&&pickup&&stage>pickupIndex&&stage<=dropIndex&&!result.delivered.includes(passenger.id)&&typeof passenger.shipId==='string'&&passenger.shipId.length&&passenger.shipId.length<=160)result.passenger={...pickup.passenger,shipId:passenger.shipId,pickupId:pickup.id,pickupStage:pickupIndex};
 const operation=object(value.operation);
 if(step?.kind==='earth-defense'&&operation.stepId===step.id&&operation.started===true){
  const maxIntegrity=step.integrity+result.delivered.length*24;
  result.operation={stepId:step.id,shipId:typeof operation.shipId==='string'?operation.shipId.slice(0,160):null,started:true,attempt:integer(operation.attempt,10000),elapsed:clamp(finite(operation.elapsed),0,step.deadline),held:clamp(finite(operation.held),0,step.duration),integrity:clamp(finite(operation.integrity,maxIntegrity),0,maxIntegrity),maxIntegrity,waves:[...new Set((Array.isArray(operation.waves)?operation.waves:[]).filter(index=>Number.isInteger(index)&&index>=0&&index<step.waves.length))],failed:['integrity','timeout','ship-loss'].includes(operation.failed)?operation.failed:null};
  result.attempts[step.id]=Math.max(result.attempts[step.id],result.operation.attempt);
 }
 return result;
}
function ensureEarth(game,record=recordFor(game),definition=EARTH_CAMPAIGN){
 if(!record)return null;
 record.earth||=normalizeEarthCampaignRecord(null,record.stage,record.status,definition);
 record.earth.verified||=[];
 record.earth.key||=`${hash(game.playerId||'solo')}-${hash(`${game.state.seed}:${game.state.ship?.id}:${record.startedAt}:${definition.id}`)}`;
 return record.earth;
}
export function earthCampaignBerths(game){return definitions().reduce((count,definition)=>{const passenger=recordFor(game,definition.id)?.earth?.passenger;return count+(passenger&&passenger.shipId===game.state.ship?.id&&!game._earthSurvivors?.people?.[passenger.id]?1:0);},0);}
function currentPassenger(game,earth){const passenger=earth?.passenger,shared=passenger&&game._earthSurvivors?.people?.[passenger.id];return passenger&&(!shared||shared.status==='aboard'&&shared.shipId===passenger.shipId)?passenger:null;}

export function earthStageTarget(game,step,record=recordFor(game,definitionForStep(step).id)){
 if(!step)return{};
 const reception=earthSurvivorReception(game,step,record);
 if(reception)return reception;
 if(!flightKind(step.kind))return{...step.at};
 const recovery=step.kind==='earth-rescue'&&(sharedEarthSurvivor(game,step)?.recovery||record?.earth?.recovery),at=recovery||step.at;
 const system=game.galaxy.find(system=>system.id===at.systemId),runtime=game.system?.id===at.systemId?game.system:null;
 const index=system?.bodies.findIndex(body=>body.id===at.anchorBody)??-1,definition=system?.bodies[index];
 const anchor=runtime?.bodies.find(body=>body.id===at.anchorBody)||(definition?systemBodyPosition(definition,index,system.id):{x:0,y:0});
 let x=finite(anchor?.x)+finite(at.offsetX),y=finite(anchor?.y)+finite(at.offsetY);
 const operation=record?.earth?.operation;
 if(step.escort&&operation?.stepId===step.id){const travel=Math.min(step.duration,operation.held)/step.duration;x+=travel*1800;y-=travel*760;}
 return{systemId:at.systemId,anchorBody:at.anchorBody,x,y,...(record?.earth?.key?{signalId:markerId(record.earth,step,game)}:{}),label:recovery?`${step.passenger.name} · onward passage from ${definition?.name||at.anchorBody}`:step.title.replace(/^\d+ · /,''),missionRole:step.kind.replace('earth-','')};
}
function missionEnemy(game,id){return game.system.enemies.find(enemy=>enemy.id===id);}
function neutralized(game,id){const enemy=missionEnemy(game,id);return game._record().defeated.includes(id)||!!enemy&&(enemy.hp<=0||enemy.disabled||enemy.capturedBy||enemy.promotedVesselId||enemy.canonicalVesselId);}
function defenseReady(game,earth,step){const op=earth.operation;return!!op&&!op.failed&&op.held+1e-6>=step.duration&&op.waves.length===step.waves.length&&expectedTargets(earth,step).every(id=>neutralized(game,id));}
function flightAccess(game,step,record,{near=420}={}){
 if(game.hasActiveVessel===false||!game.state.ship||game.state.npcContract?.active)return fail('Take the helm of a physical ship with permission to operate it. An assigned NPC-service ship is committed to its own orders.','no-ship');
 if(game.state.mode!=='ship'||!conscious(game)||game.state.ship.hull<=0||game.state.ship.destroyed)return fail('Operate this mission from the ship’s helm while conscious.','mode');
 if(game.state.systemId!==earthStageTarget(game,step,record).systemId)return fail('Travel to the system named in this mission.','location');
 if(distance(game.state.ship,earthStageTarget(game,step,record))>near)return fail(`Approach the marked mission contact within ${Math.round(near)} m.`, 'distance');
 return{ok:true};
}
export function earthStageAccess(game,record,step,action,{nearEntity,capacity},entityId){
 if(step.requiresFlags?.some(flag=>!game.hasFlag(flag)))return fail(step.requirementText||step.objective,'requirements');
 if(['earth-account','earth-allegiance','earth-departure'].includes(step.id)&&!game.hasFlag('thread:earth_truth_verified'))return fail('Read and verify the final survey before deciding what to tell people or whom to serve.','evidence');
 if(!step.kind.startsWith('earth-'))return null;
 const definition=definitionForStep(step),earth=ensureEarth(game,record,definition);
 if(['earth-gate','earth-read'].includes(step.kind))return nearEntity(game,entityId||step.at.entityId,step.at);
 const reception=earthSurvivorReception(game,step,record);
 if(step.kind==='earth-rescue'&&reception)return nearEntity(game,entityId||reception.entityId,reception);
 if(step.kind==='earth-deliver'){
  const access=nearEntity(game,entityId||step.at.entityId,step.at);if(!access.ok)return access;
  const pickup=definition.stages.find(s=>s.kind==='earth-rescue'&&s.id===step.rescueId);
  if(reception)return{ok:true};
  if(!earth.passenger||earth.passenger.id!==pickup?.passenger.id)return fail('The survivor is not aboard. Return to the marked rescue site after recovery.','passenger');
  if(earth.passenger.shipId!==game.state.ship.id)return fail('Bring the actual ship carrying this survivor to the marked receiving bay. Your own passage ticket cannot move a passenger on another ship.','vessel');
  // The solo game exposes a real docked own hull. The authority supplies the
  // permitted carrying hull with _withShip after validating its docking state.
  if(!game.state.multiplayer?.serverAuthoritative&&game.canUseOwnShipHere?.()===false)return fail('Dock the carrying ship at this receiving bay before disembarking the survivor.','vessel');
  return{ok:true};
 }
 const access=flightAccess(game,step,record,{near:step.kind==='earth-defense'?900:step.kind==='earth-rescue'?180:Math.max(140,Math.min(420,game.state.ship.scanRange||235))});if(!access.ok)return access;
 if(step.kind==='earth-rescue'){
  if(earth.passenger)return fail('Deliver the survivor already aboard before another pickup.','capacity');
  if(capacity(game)<1)return fail('This survivor needs one free physical berth, shared with crew, other captains, patients, and passengers.','capacity');
 }
 if(step.kind==='earth-defense'){
  const op=earth.operation;
  if(action==='beginDefense'){if(op?.started)return fail('This defense has already begun. Monitor the current operation or retry after a failure.','duplicate');return{ok:true};}
  if(action==='retryDefense'){if(!op?.failed)return fail('Only a failed defense can be restarted.','action');return{ok:true};}
  if(!op)return fail('Reach the marked point and begin the defense first.','requirements');
  if(op.failed)return fail(op.failed==='integrity'?'The protected contact was lost. Regroup at the marker and retry the defense.':op.failed==='timeout'?'The transfer window closed. Return to the marker to arrange another attempt.':'Your ship was lost. Return with a working ship and retry the defense.','failed');
  if(!defenseReady(game,earth,step))return fail('Keep the protected contact intact, remain on watch, and neutralize every marked attacking wave before confirming success.','requirements');
 }
 return{ok:true};
}
function cleanOperation(game,earth,step){
 const prefix=operationPrefix(earth,step),world=game.state.worlds[step.at.systemId]||(game.state.systemId===step.at.systemId?game._record():null);
 if(!world)return;
 const retain=enemy=>!enemy.id.startsWith(prefix)||enemy.promotedVesselId||enemy.canonicalVesselId;
 if(game.system.id===step.at.systemId)game.system.enemies=game.system.enemies.filter(retain);
 world.spawned=(world.spawned||[]).filter(retain);
 for(const key of Object.keys(world.enemyHealth||{}))if(key.startsWith(prefix))delete world.enemyHealth[key];
 for(const key of Object.keys(world.enemyStates||{}))if(key.startsWith(prefix))delete world.enemyStates[key];
 if(game.system.id===step.at.systemId)game.system.bullets=(game.system.bullets||[]).filter(bullet=>!String(bullet.ownerId||bullet.owner||'').startsWith(prefix));
}
function startDefense(game,record,step,retry){
 const definition=definitionForStep(step),earth=ensureEarth(game,record,definition);cleanOperation(game,earth,step);
 const attempt=(earth.attempts[step.id]||0)+(retry?1:0);earth.attempts[step.id]=attempt;
 const maxIntegrity=step.integrity+earth.delivered.length*24;
 earth.operation={stepId:step.id,shipId:game.state.ship.id,started:true,attempt,elapsed:0,held:0,integrity:maxIntegrity,maxIntegrity,waves:[],failed:null};
 game._event('earth-defense',{threadId:definition.id,stageId:step.id,text:retry?'A fresh relief window is open. Protect the contact and finish the transfer.':'Relief operation begun. Protect the marked contact; attackers are visible to everyone in this system.'});
 syncEarthCampaignWorld(game);
 return game._ok({text:`Operation begun. Keep the marked contact intact and remain within 900 m. Open Stories → ${definition.title} to monitor progress.`,campaign:earthCampaignStatus(game,definition.id)});
}

export function earthThreadAction(game,record,step,{action,entityId},helpers){
 if(!step.kind.startsWith('earth-'))return null;
 const valid=step.kind==='earth-defense'?['beginDefense','advance','retryDefense']:['advance'];
 if(!valid.includes(action))return game._fail('That action does not belong to the current Earth mission.','action');
 const access=earthStageAccess(game,record,step,action,helpers,entityId);if(!access.ok)return game._fail(access.reason,access.code);
 const definition=definitionForStep(step),earth=ensureEarth(game,record,definition);
 if(step.kind==='earth-defense'&&action!=='advance')return startDefense(game,record,step,action==='retryDefense');
 let response=null;
 if(step.kind==='earth-rescue'){
  const reception=earthSurvivorReception(game,step,record);
  if(reception){
   if(!earth.verified.includes(step.passenger.id))earth.verified.push(step.passenger.id);
   response=`The receiving contact verifies ${step.passenger.name}’s ${reception.status==='delivered'?'signed arrival':'current custody aboard the recorded vessel'}. The original rescue remains credited to its crew. Your visit records an independent check of the statement.`;
   game._event('earth-verification',{threadId:definition.id,text:response});
  }else{
   response=earthStageText(game,record,step);
   earth.passenger={...step.passenger,shipId:game.state.ship.id,pickupId:step.id,pickupStage:record.stage};
   if(step.containedTransfer)markSolExposure(game,{contained:true,reason:'External capsule transfer'});
   writeSharedEarthSurvivor(game,step,{status:'aboard',shipId:game.state.ship.id,captainId:game.playerId,deliveredBy:null,recovery:null});
   game._event('earth-rescue',{threadId:definition.id,text:`${step.passenger.name} is aboard ${game.state.ship.name||'this ship'}. One berth is occupied until the named drop zone.`});
  }
  const resumeStage=earth.recovery?.resumeStage;
  earth.recovery=null;
  if(Number.isInteger(resumeStage)&&resumeStage>record.stage+1)earth.resumeAfterPickup=resumeStage;
 }
 if(step.kind==='earth-deliver'){
  const entry=earthSurvivorDefinition(step),shared=sharedEarthSurvivor(game,step);
  const actual=!shared||shared.status==='aboard'&&shared.shipId===game.state.ship.id&&(!game.state.multiplayer?.serverAuthoritative||game._permittedVessel?.id===shared.shipId);
  if(actual){
   const passenger=earth.passenger||entry.pickup.passenger;
   if(!earth.delivered.includes(passenger.id)){earth.delivered.push(passenger.id);game.state.credits+=100;game._flag(`thread:earth_rescued:${passenger.id}`);}
   writeSharedEarthSurvivor(game,step,{status:'delivered',shipId:null,captainId:null,deliveredBy:game.playerId,recovery:null});
   earth.passenger=null;
   response=`${passenger.name} reaches the receiving bay from the actual carrying hull. The signed arrival and your relief delivery are recorded separately from anyone else’s investigation.`;
   game._event('earth-delivery',{threadId:definition.id,text:`${passenger.name} is safely ashore. Relief stipend +100 cr. Survivor support improves later defense integrity.`});
  }else{
   if(!earth.verified.includes(entry.pickup.passenger.id))earth.verified.push(entry.pickup.passenger.id);
   earth.passenger=null;
   response=shared.status==='delivered'?`The receiving contact checks ${entry.pickup.passenger.name}’s arrival and testimony with you. The original rescue remains credited to its crew; your own investigation can continue.`:`The receiving contact checks ${entry.pickup.passenger.name}’s signed statement and confirms that the person remains aboard the recorded carrier. This verifies testimony, not an arrival. Your investigation continues without claiming a rescue or its stipend.`;
   game._event('earth-verification',{threadId:definition.id,text:response});
  }
 }
 if(step.kind==='earth-scan'){
  if(game.state.ship.energy<8)return game._fail('Wait for at least 8 scanner energy before recording this evidence.','energy');
  game.state.ship.energy-=8;game._event('scan',{x:game.state.ship.x,y:game.state.ship.y,text:'Earth campaign evidence verified'});
 }
 return helpers.finish(response||earthStageResult(game,record,step));
}
export function finishEarthCampaignStage(game,record,step,definition=definitionForStep(step)){
 const earth=ensureEarth(game,record,definition);if(!earth)return;
 if(step.evidenceLore&&EARTH_EVIDENCE[step.evidenceLore]){
  game.state.knownLore||=[];if(!game.state.knownLore.includes(step.evidenceLore))game.state.knownLore.push(step.evidenceLore);
  game._log(EARTH_EVIDENCE[step.evidenceLore].title,EARTH_EVIDENCE[step.evidenceLore].text,'lore');
 }
 if(step.id==='earth-contact'&&['earth-deep-observation','earth-breakwater-order','earth-cartridge-route','earth-limits-of-repair','earth-reservoir-account'].every(id=>game.state.knownLore?.includes(id)))game._flag('thread:earth_truth_verified');
 if(step.id==='earth-allegiance'){
  const allegiance=record.choices['earth-allegiance'];game.state.narrative.pledge=['concord','freewake','meridian','lantern','cinder'].includes(allegiance)?allegiance:null;
  game.state.narrative.pledgeAt=game.state.stats.time;
 }
 if(step.kind==='earth-defense'){cleanOperation(game,earth,step);earth.operation=null;}
 game.system.signals=(game.system.signals||[]).filter(signal=>signal.id!==markerId(earth,step,game));
 if(definition.id===EARTH_CAMPAIGN_ID&&record.stage===definition.stages.length-1){const status=earthAftermathStatus(game),verified=earth.verified.filter(id=>!earth.delivered.includes(id)).length;record.outcome=`Earth cannot be restored as the home people hoped to recover. ${earth.delivered.length} named survivors reached their receiving bays through your deliveries; those rescues remain real. ${verified?`${verified} other custody or arrival records were checked independently. `:''}Your account: ${status.account?.label||'recorded'}. Your commitment: ${status.allegiance?.label||'independent'}. The voyage continues. New work is available through Stories & campaigns; unfinished campaigns remain available.`;game._flag('thread:earth_long_silence_resolved');}
 const resume=step.kind==='earth-rescue'?earth.resumeAfterPickup:null;
 delete earth.resumeAfterPickup;
 return resume;
}

export function earthStageText(game,record,step){
 if(!step)return null;
 const reception=earthSurvivorReception(game,step,record);
 if(reception)return `${reception.name} ${reception.status==='delivered'?'has already reached the receiving bay':'is already aboard a recorded rescue vessel'}. Meet the receiving contact on foot to verify the current ${reception.status==='delivered'?'arrival and testimony':'custody and signed statement'}. The original transport remains on the relief record.`;
 const recovery=step.kind==='earth-rescue'&&(sharedEarthSurvivor(game,step)?.recovery||record?.earth?.recovery);
 if(recovery){const system=game.galaxy.find(value=>value.id===recovery.systemId),port=system?.bodies.find(body=>body.id===recovery.anchorBody);return `${step.passenger.name} escaped the lost carrier and is stabilized with the local rescue service at ${port?.name||recovery.anchorBody} in ${system?.name||recovery.systemId}. Collect their capsule at the marked protected rendezvous for onward transport. Your earlier work remains on the relief record.`;}
 if(step.id==='sable-escort'&&(record?.earth?.verified?.includes('witness-sada')||game._earthSurvivors?.people?.['witness-sada']?.status==='delivered'))return 'The relief service has Sada’s current custody record. A separate relief tug now needs an escort through the checkpoint. Its own crew will guide the approach. Stay near the moving tug and clear the pursuing interceptors.';
 const ordinary=step.responses?.[record?.choices?.[step.respondTo]]||step.text;
 if(step.id==='earth-account')return `${ordinary} ${earthSponsorText(game)}`;
 if(step.finalDeparture){const status=earthAftermathStatus(game);return `${ordinary} Your filed account: ${status.account?.label}. Your commitment: ${status.allegiance?.label}.`;}
 return ordinary;
}
export function earthStageResult(game,record,step){
 let text=step.evidenceLore?EARTH_EVIDENCE[step.evidenceLore]?.text:earthStageText(game,record,step);
 if(step.evidenceLore==='earth-cartridge-route'&&game.state.knownLore?.includes('tinbell-layered-sample'))text+=' The sealed Tinbell residue has the same silver, black and amber spacing. It corroborates this cargo route; it does not identify the Bellwether or every animal as part of it.';
 if(step.recognition)text+=`\n\n${earthContinuingLives(game)}`;
 return text||step.text;
}
export function earthEvidenceObjectText(game,id){const step=EARTH_CAMPAIGN.stages.find(step=>step.at?.objectId===id&&step.evidenceLore&&game.state.knownLore?.includes(step.evidenceLore));return step?EARTH_EVIDENCE[step.evidenceLore].text:null;}
function spawnWave(game,earth,step,index){
 const wave=step.waves[index],point=earthStageTarget(game,step,recordFor(game,definitionForStep(step).id)),world=game._record();
 for(let i=0;i<wave.count;i++){
  const id=enemyId(earth,step,index,i);if(world.defeated.includes(id)||missionEnemy(game,id))continue;
  const prior=world.spawned.find(enemy=>enemy.id===id),angle=(index*1.7+i*2.4)+.5;
  const enemy=prior?{...clone(prior),...(world.enemyStates?.[id]||{}),hp:world.enemyHealth?.[id]??prior.hp}:{id,name:`${step.enemyName||'Legacy enforcer'} · ${step.mission}.${index+1}.${i+1}`,faction:step.enemyFaction||'old-earth',...enemyHullProfile('kestrel'),x:point.x+Math.cos(angle)*480,y:point.y+Math.sin(angle)*480,vx:0,vy:0,angle:angle+Math.PI,hp:wave.hp,maxHp:wave.hp,cooldown:1.8,speed:76+step.mission*2,damage:5+Math.floor(step.mission/4),reward:0,noLoot:true,active:false,questTarget:true,questOwner:game.playerId,earthCampaign:true,campaignKey:earth.key,campaignStep:step.id,campaignAttempt:earth.operation.attempt};
  if(!prior)world.spawned.push(clone(enemy));game.system.enemies.push(enemy);
 }
}
export function syncEarthCampaignWorld(game){
 // Custody removes the one physical capsule from every captain's scene. The
 // receiving desk remains available for their separate, explicit verification.
 if(game._earthSurvivors)game.system.signals=(game.system.signals||[]).filter(signal=>{const person=signal.earthSurvivorId&&game._earthSurvivors.people?.[signal.earthSurvivorId];return !person||person.status==='waiting'&&(!person.recovery||person.recovery.systemId===game.system.id);});
 for(const definition of definitions()){
 const record=recordFor(game,definition.id),step=currentStep(record,definition);if(!record)continue;
 const earth=ensureEarth(game,record,definition);
 // Keep other captains’ markers untouched. The same physical battle is shared.
 const point=step&&earthStageTarget(game,step,record);
 game.system.signals=(game.system.signals||[]).filter(signal=>signal.campaignKey!==earth.key||step&&signal.campaignStep===step.id&&game.state.systemId===point.systemId);
 if(!step||!flightKind(step.kind)||point.entityId||game.state.systemId!==point.systemId)continue;
 const id=markerId(earth,step,game),op=earth.operation;
 let marker=game.system.signals.find(signal=>signal.id===id);
 if(!marker){marker={id,kind:'survey',radius:22,resolved:false,scanned:false,earthCampaign:true,threadId:definition.id,campaignOwner:game.playerId,campaignKey:earth.key,campaignStep:step.id,missionRole:step.kind.replace('earth-',''),escort:!!step.escort,...(game._earthSurvivors&&step.kind==='earth-rescue'?{earthSurvivorId:step.passenger.id}:{})};game.system.signals.push(marker);}
 Object.assign(marker,{x:point.x,y:point.y,name:step.kind==='earth-rescue'?(record.earth.recovery||sharedEarthSurvivor(game,step)?.recovery?point.label:`${step.passenger.name} · rescue capsule`):step.escort&&record.earth.verified.includes('witness-sada')?'Next relief tug · escort corridor':step.escort?'Relief tug · escort corridor':step.title.replace(/^\d+ · /,''),...(op?.stepId===step.id?{integrity:op.integrity,maxIntegrity:op.maxIntegrity,failed:!!op.failed}:{})});
 if(step.kind==='earth-defense'&&op?.started&&!op.failed){
  for(let index=0;index<step.waves.length;index++)if(op.elapsed+1e-6>=step.waves[index].at){if(!op.waves.includes(index))op.waves.push(index);spawnWave(game,earth,step,index);}
 }
 }
}
export function stepEarthCampaignWorld(coordinator,delta,participants=[coordinator]){
 const dt=clamp(finite(delta),0,.1);if(!dt)return;
 const seen=new Set();
 for(const game of participants){
  if(!game?.state||game.state.systemId!==coordinator.state.systemId)continue;
  syncEarthCampaignWorld(game);
  for(const definition of definitions()){
  const record=recordFor(game,definition.id),step=currentStep(record,definition);if(!record||!step)continue;
  const earth=ensureEarth(game,record,definition);if(seen.has(earth.key))continue;seen.add(earth.key);
  const op=earth.operation;if(step.kind!=='earth-defense'||step.at.systemId!==game.state.systemId||!op?.started||op.failed)continue;
  const context=game._earthFlightContext?.(op.shipId)||{ship:game.state.ship.id===op.shipId?game.state.ship:null,operating:game.state.mode==='ship'},carrier=context.ship;
  if(!carrier)continue;
  if(carrier.hull<=0||carrier.destroyed){op.failed='ship-loss';earth.failures++;continue;}
  const point=earthStageTarget(game,step,record),ids=expectedTargets(earth,step),threats=game.system.enemies.filter(enemy=>ids.includes(enemy.id)&&enemy.hp>0&&!neutralized(game,enemy.id)&&distance(enemy,point)<720);
  op.elapsed=Math.min(step.deadline,op.elapsed+dt);
  if(context.operating&&conscious(game)&&distance(carrier,point)<=900)op.held=Math.min(step.duration,op.held+dt);
  op.integrity=Math.max(0,op.integrity-threats.length*.9*dt);
  if(op.integrity<=0||op.elapsed>=step.deadline&&!defenseReady(game,earth,step)){
   op.failed=op.integrity<=0?'integrity':'timeout';earth.failures++;cleanOperation(game,earth,step);
   game._event('earth-defense-failed',{threadId:definition.id,stageId:step.id,text:op.failed==='integrity'?'The protected contact was lost. Regroup at the marker and arrange another attempt.':'The relief window closed. Regroup at the marker to retry.'});
  }
  syncEarthCampaignWorld(game);
  }
 }
}
export function earthCampaignStatus(game,threadId=EARTH_CAMPAIGN_ID){
 const definition=definitionFor(threadId)||EARTH_CAMPAIGN,record=recordFor(game,definition.id),step=currentStep(record,definition),earth=record?.earth,op=earth?.operation;
 if(!record)return{threadId:definition.id,aftermath:definition.id!==EARTH_CAMPAIGN_ID,stageId:definition.stages[0].id,missionNumber:1,missionCount:definition.missionCount,status:'available',rescues:0,failures:0,carriedPassenger:null};
 const passenger=currentPassenger(game,earth),status={threadId:definition.id,aftermath:definition.id!==EARTH_CAMPAIGN_ID,stageId:step?.id||null,missionNumber:step?.mission||definition.missionCount,missionCount:definition.missionCount,status:record.status,rescues:earth?.delivered?.length||0,failures:earth?.failures||0,recoveries:earth?.recoveries||0,carriedPassenger:passenger?{name:passenger.name,shipId:passenger.shipId}:null};
 const reception=step&&earthSurvivorReception(game,step,record),recovery=step?.kind==='earth-rescue'&&(sharedEarthSurvivor(game,step)?.recovery||earth?.recovery);
 if(reception)Object.assign(status,{stageTitle:`Verify ${reception.name}’s ${reception.status==='delivered'?'arrival':'custody'}`,objective:`Meet the marked receiving contact on foot and check ${reception.name}’s current record.`,survivorStatus:reception.status,carriedPassenger:null});
 else if(recovery)Object.assign(status,{stageTitle:`Resume ${step.passenger.name}’s passage`,objective:`Collect ${step.passenger.name} at the marked rescue rendezvous in ${game.galaxy.find(system=>system.id===recovery.systemId)?.name||recovery.systemId}, with one free berth.`,survivorStatus:'waiting'});
 if(step?.kind==='earth-defense'){
  const present=game.state.systemId===step.at.systemId,ids=earth?.key?expectedTargets(earth,step):[];
  Object.assign(status,{operationId:earth?.key?operationId(earth,step):null,status:op?.failed?'failed':!op?'waiting':present&&defenseReady(game,earth,step)?'ready':'defending',held:op?.held||0,requiredHold:step.duration,integrity:op?.integrity??step.integrity+(earth?.delivered?.length||0)*24,maxIntegrity:op?.maxIntegrity??step.integrity+(earth?.delivered?.length||0)*24,elapsed:op?.elapsed||0,deadline:step.deadline,waves:op?.waves.length||0,totalWaves:step.waves.length,neutralized:present?ids.filter(id=>neutralized(game,id)).length:0,targets:step.waves.reduce((sum,wave)=>sum+wave.count,0),reason:op?.failed||null});
 }
 return status;
}
/** Compact HUD counters follow a real local operation without changing quest ownership. */
export function earthLiveCampaignStatus(game){
 const active=definitions().map(definition=>({definition,record:recordFor(game,definition.id)})).filter(({definition,record})=>currentStep(record,definition)?.at.systemId===game.state.systemId);
 const selected=active.find(({record})=>record.earth?.operation?.started)||active.find(({record})=>record.earth?.passenger)||active[0];
 return earthCampaignStatus(game,selected?.definition.id||EARTH_CAMPAIGN_ID);
}
export function earthStageActions(game,record,step,helpers){
 if(!step.kind.startsWith('earth-'))return null;
 const earth=ensureEarth(game,record,definitionForStep(step)),action=step.kind==='earth-defense'?earth.operation?.failed?'retryDefense':earth.operation?'advance':'beginDefense':'advance';
 const access=earthStageAccess(game,record,step,action,helpers,step.at.entityId);
 const reception=earthSurvivorReception(game,step,record);
 const label=reception?'Verify the receiving record':action==='retryDefense'?'Regroup and retry this defense':action==='beginDefense'?'Begin the relief defense':step.actionLabel;
 return[{action,label,available:access.ok,reason:access.reason||null}];
}
function carrierLostFor(game,shipId,definition){
 const record=recordFor(game,definition.id);if(record?.status!=='active'||!shipId)return{affected:false};
 const earth=ensureEarth(game,record,definition),step=currentStep(record,definition),candidate=earth.passenger?.shipId===shipId?earth.passenger:null;
 const shared=candidate&&game._earthSurvivors?.people?.[candidate.id],passenger=candidate&&(!shared||shared.status==='aboard'&&shared.shipId===shipId)?candidate:null;
 if(candidate&&!passenger){earth.passenger=null;if(!earth.verified.includes(candidate.id))earth.verified.push(candidate.id);}
 const operationLost=step?.kind==='earth-defense'&&earth.operation?.shipId===shipId;
 if(!passenger&&!operationLost)return{affected:false};
 if(operationLost){cleanOperation(game,earth,step);if(!earth.operation.failed)earth.failures++;earth.operation.failed='ship-loss';}
 if(passenger){
  // The local service stabilizes the capsule in the carrier's loss system.
  // A new pickup resumes this leg; earlier completed escort work stays done.
  const recovery=earthRecoveryLocation(game,shipId,passenger.id,record.stage);
  if(step?.kind==='earth-defense'){earth.attempts[step.id]=Math.max(earth.attempts[step.id]||0,(earth.operation?.attempt||0)+1);earth.operation=null;}
  const pickup=definition.stages[passenger.pickupStage];
  record.stage=passenger.pickupStage;earth.passenger=null;earth.recovery=recovery;earth.recoveries++;
  writeSharedEarthSurvivor(game,pickup,{status:'waiting',shipId:null,captainId:null,recovery});
  const destination=recovery&&game.galaxy.find(system=>system.id===recovery.systemId)?.bodies.find(body=>body.id===recovery.anchorBody);
  game._log('Relief passage interrupted',`${passenger.name} reached a rescue capsule. The local service at ${destination?.name||recovery?.systemId||game.state.systemId} has stabilized them for onward passage. No delivery or stipend has been recorded.`,'thread');
 }
 syncEarthCampaignWorld(game);
 return{affected:true,campaignKey:earth.key,operationStep:operationLost?step.id:null,operationSystemId:operationLost?step.at.systemId:null};
}
export function earthCarrierLost(game,shipId){const losses=definitions().map(definition=>carrierLostFor(game,shipId,definition)).filter(loss=>loss.affected);return losses.length?{...losses[0],operations:losses}:{affected:false};}
export function earthCampaignRescue(game){return game.state.ship?.destroyed||game.state.ship?.hull<=0?earthCarrierLost(game,game.state.ship?.id):{affected:false};}

export function earthSignalAction(game,signalId){
 const signal=game.system.signals.find(signal=>signal.id===signalId),definition=definitionFor(signal?.threadId),record=definition&&recordFor(game,definition.id),step=currentStep(record,definition);
 const sharedRescue=signal?.earthSurvivorId&&step?.kind==='earth-rescue'&&step.passenger.id===signal.earthSurvivorId;
 if(!signal?.earthCampaign||!record||!step||!sharedRescue&&(signal.campaignKey!==record.earth?.key||signal.campaignStep!==step.id))return game._fail('That contact belongs to another captain’s relief operation. You may help protect it, but their investigation remains theirs.','mission');
 if(step.kind==='earth-defense')return game._ok({text:`Open Stories → ${definition.title} to begin, monitor, or confirm this defense. Disable the marked attackers and protect the contact until the transfer is complete.`,threadId:definition.id,campaign:earthCampaignStatus(game,definition.id)});
 return game.threadAction({threadId:definition.id,action:'advance'});
}
