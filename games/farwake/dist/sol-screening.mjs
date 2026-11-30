/** A departure inspection belongs to the physical hull, not its captain's story. */
import {solCordonReview,completeSolCordonReview} from './sol-conduct.mjs';

export const SOL_CONTAINMENT_SECONDS=15;
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const vesselId=game=>game.netVesselId||game.state.multiplayer?.aboardVesselId||game.state.multiplayer?.portVesselId||game.state.ship.id;
const fail=reason=>({ok:false,code:'sol-screening',reason});

export function normalizeSolScreening(raw){
 if(!raw||raw.version!==1)return null;
 return{version:1,pending:raw.pending===true,contained:raw.pending===true&&raw.contained===true,
  phase:raw.pending===true?(raw.phase==='processing'?'processing':'pending'):'clear',
  remainingSeconds:Math.max(0,Math.min(SOL_CONTAINMENT_SECONDS,finite(raw.remainingSeconds))),
  inspections:Math.max(0,Math.floor(finite(raw.inspections))),
  reasons:Array.isArray(raw.reasons)?raw.reasons.filter(value=>typeof value==='string').slice(-4).map(value=>value.slice(0,80)):[]};
}

/** Call only after physical contact or transfer, never after a radio/evidence read. */
export function markSolExposure(game,{contained=false,reason='Earth surface contact'}={}){
 if(game?.state?.systemId!=='sol'||!game.state.ship||game.state.ship.unowned)return false;
 const ship=game.state.ship,previous=normalizeSolScreening(ship.solScreening);
 ship.solScreening={version:1,pending:true,contained:contained||previous?.contained===true,phase:'pending',remainingSeconds:0,
  inspections:previous?.inspections||0,reasons:[...new Set([...(previous?.reasons||[]),reason])].slice(-4)};
 game._event?.('sol-screening-required',{targetVesselId:vesselId(game),text:contained?'A physical transfer needs containment checks. Visit Threshold before leaving Sol.':'Earth surface contact recorded. Threshold can complete a quick departure check.'});
 return true;
}

export function solBatteryScreenDestroyed(world){
 const destroyed=world?.solCordon?.destroyedBatteryIds||[];
 return Array.from({length:6},(_,index)=>`sol:cordon:battery:${index+2}`).every(id=>destroyed.includes(id));
}

export function solDepartureAccess(game,destinationId){
 if(game.state.systemId!=='sol'||destinationId==='sol'||!game.state.ship.solScreening?.pending)return{ok:true};
 if(solBatteryScreenDestroyed(game.system))return{ok:true,unscreened:true,warning:'The physical screen is down. This departure will remain unscreened; destroying defenses does not complete an inspection.'};
 return fail('This ship needs a departure inspection. Dock at Threshold and use Departure screening at a port service counter. Route permission does not cover new surface contact or transferred passengers.');
}

/** A real completed inspection may also close this hull's outstanding conduct review. */
export function completeSolDepartureScreen(game){
 const ship=game.state.ship,previous=normalizeSolScreening(ship.solScreening);
 ship.solScreening={version:1,pending:false,contained:false,phase:'clear',remainingSeconds:0,inspections:(previous?.inspections||0)+1,reasons:[]};
 const review=completeSolCordonReview(game.system,vesselId(game));
 return{screening:ship.solScreening,review};
}

/** The authority advances this once per physical hull while it stays at Threshold. */
export function stepSolDepartureScreen(ship,delta,{atThreshold=false}={}){
 const record=ship?.solScreening;
 if(!atThreshold||!record?.pending||record.phase!=='processing'||!(record.remainingSeconds>0))return false;
 record.remainingSeconds=Math.max(0,record.remainingSeconds-Math.max(0,Math.min(.1,finite(delta))));
 return record.remainingSeconds===0;
}

export const SolScreeningRules={
 initializeSolScreening(){
  const record=normalizeSolScreening(this.state.ship.solScreening);
  if(record)this.state.ship.solScreening=record;else delete this.state.ship.solScreening;
  // Existing compatible voyages currently on Earth's surface need one current
  // check; historical visits do not invent exposure on a replacement hull.
  if(!record&&this.state.systemId==='sol'&&(this.state.ship.dockedAt==='earth'||this.state.mode==='person'&&this.state.locationId==='earth'&&!this.state.interior))markSolExposure(this);
 },
 solScreeningStatus(){
  if(this.state.systemId!=='sol'||!this.state.ship||this.state.ship.unowned)return null;
  const record=normalizeSolScreening(this.state.ship.solScreening),review=solCordonReview(this.system,vesselId(this));
  if(!record?.pending&&!review.required)return null;
  const access=this._permittedVessel===this.state.ship?this.ownShipAccess({atPort:true}):this.state.multiplayer?.serverAuthoritative?{ok:this.state.multiplayer.solScreeningAllowed===true}:this.ownShipAccess({atPort:true});
  const atThreshold=this.state.mode==='person'&&!this.state.interior&&this.state.locationId==='threshold'&&access.ok;
  const processing=record?.pending&&record.phase==='processing',seconds=processing?Math.ceil(record.remainingSeconds):0;
  const runHint=this._sharedWorld||this.state.multiplayer?.serverAuthoritative?'':' Return to the world while the inspection runs; solo menus pause it.';
  const title=processing?(seconds?'Departure inspection in progress':'Departure result ready'):record?.pending?'Departure screening needed':'Cordon conduct review needed';
  const detail=processing?(seconds?`The sealed transfer is under inspection: ${seconds}s remain. Keep this ship at Threshold.${runHint} Collect the result from a port service counter.`:'The checks are complete. Collect the departure result from a Threshold port service counter.'):
   record?.contained?'Threshold must isolate the transferred people or material, verify containment, then release this ship. The procedure takes 15 seconds and grants no new landing permission.':
   record?.pending?'Earth surface contact needs a quick hull, cargo and passenger check at Threshold. This is separate from your route and landing permission.':
   'This hull has an unresolved attack record. Threshold can review the incident once you reach the refuge. Review closes the current restriction and retains the history.';
  return{required:true,phase:processing?'processing':'pending',title,detail,remainingSeconds:seconds,atThreshold,contained:record?.contained===true,reviewRequired:review.required,
   actionLabel:processing?'Collect departure result':record?.contained?'Begin containment inspection':review.required&&!record?.pending?'Complete conduct review':'Complete departure check',
   enabled:atThreshold&&(!processing||seconds===0),reason:!atThreshold?'Bring your controlled ship to a Threshold port service counter.':seconds?`${seconds} seconds remain.`:''};
 },
 solScreeningService(){
  if(this.state.systemId!=='sol'||this.state.locationId!=='threshold'||this.state.mode!=='person'||this.state.interior)return fail('Departure screening is available at Threshold’s port service counters.');
  const access=this.ownShipAccess({atPort:true});if(!access.ok)return access;
  const status=this.solScreeningStatus();if(!status)return fail('This ship has no pending departure check or conduct review.');
  if(!status.enabled)return fail(status.reason);
  const record=this.state.ship.solScreening;
  if(record?.pending&&record.contained&&record.phase!=='processing'){
   record.phase='processing';record.remainingSeconds=SOL_CONTAINMENT_SECONDS;
   const text='Transfer isolated. Threshold is checking containment for 15 seconds. Keep the ship here, then collect the departure result.';
   this._event('service',{text});return{ok:true,processing:true,text};
  }
  completeSolDepartureScreen(this);
  const text='Departure inspection complete. This ship, its cargo and its people may leave Sol. Any outstanding conduct review is closed; the history and existing landing permissions remain.';
  this._log('Threshold departure inspection',text,'activity');this._event('service',{text});return{ok:true,text};
 },
 stepSolScreening(delta){
  if(this._sharedWorld)return false;
  const ready=stepSolDepartureScreen(this.state.ship,delta,{atThreshold:this.state.systemId==='sol'&&this.state.ship.dockedAt==='threshold'});
  if(ready)this._event('sol-screening-ready',{targetVesselId:vesselId(this),text:'Threshold checks are complete. Collect your departure result at a port service counter.'});
  return ready;
 }
};
