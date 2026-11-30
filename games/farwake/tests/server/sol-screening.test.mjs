import test from 'node:test';
import assert from 'node:assert/strict';
import {Realm} from '../../server/realm.mjs';
import {Game} from '../../dist/engine.mjs';
import {mergeSnapshot} from '../../dist/network.mjs';
import {markSolExposure} from '../../dist/sol-screening.mjs';
import {recordSolCordonIncident,solCordonReview} from '../../dist/sol-conduct.mjs';
import {findFactionSupercapital} from '../../dist/faction-supercapitals.mjs';
import {personalSolClearance} from '../../dist/sol-access.mjs';

const ok=result=>{assert.equal(result?.ok,true,result?.reason);return result;};
const persistence=()=>({kind:'memory',async save(_id,version){return{version:version+1};}});
const session=()=>({close(){},send(){}});
async function fixture({cleared=true,classId='hauler',seed='screening-authority'}={}){
 const realm=new Realm({id:'SOLSCREEN',seed,persistence:persistence()}),{captain}=await realm.createCaptain('Pilot',{startMode:'casual'});ok(realm.attach(captain,session()));
 const vessel=realm.vessels.get(captain.ownedVesselId);captain.game._activateClass(classId,true);captain.game.state.upgrades.fold_3=1;captain.game._updateStats();vessel.ship=captain.game.state.ship;vessel.ship.fuel=vessel.ship.maxFuel;
 vessel.systemId='witness';vessel.dockedAt=null;vessel.helmOwner=captain.id;vessel.actor=null;captain.aboard=vessel.id;captain.crewRole='helm';
 Object.assign(captain.game.state,{systemId:'witness',mode:'ship',locationId:null,interior:null,pendingEncounter:null});realm._room('witness').runtime.enemies=[];realm._bindCaptain(captain);
 if(cleared)for(const flag of ['vault_recovered','homeward_signal','threshold_answered'])captain.game._flag(flag);
 ok(realm._command(captain,'travel',{id:'sol'}));captain.game.state.pendingEncounter=null;return{realm,captain,vessel};
}
function tick(realm,seconds){for(let count=0;count<Math.ceil(seconds*10);count++)realm.step(.1,realm.tick+1,Date.now());}
function dock(realm,captain,vessel,id){const body=realm._room(vessel.systemId).runtime.bodies.find(body=>body.id===id);assert.ok(body);Object.assign(vessel.ship,{x:body.x,y:body.y+body.radius+40,vx:0,vy:0});ok(realm._command(captain,'dock',{id}));}
function approach(realm,captain,type){const entity=realm._surface(captain).entities.find(entity=>!entity.hidden&&entity.type===type);assert.ok(entity,`Missing ${type}`);Object.assign(captain.game.state.person,{x:entity.x,y:entity.y});}
function launch(realm,captain){approach(realm,captain,'exit');ok(realm._command(captain,'launch',{leaveCrewBehind:true}));}
function knowledge(captain){return{flags:[...captain.game.state.flags],lore:[...captain.game.state.knownLore],clearance:personalSolClearance(captain.game)};}
function capture(realm,captain,vessel){for(let count=0;count<500&&!vessel.impound;count++)realm.step(.1,realm.tick+1,Date.now());assert.equal(captain.game.state.custody?.phase,'detained');assert.ok(vessel.impound);}
function clientView(realm,captain,{compact=false,baseline=null}={}){const latest=realm.snapshotFor(captain,{compact,drainEvents:false}),snapshot=compact?mergeSnapshot(baseline,latest):latest,client=Game.fromSave(snapshot.state);client.state=snapshot.state;return{snapshot,client};}

test('authority records actual Earth docking and requires a real Threshold service before outward travel',async()=>{
 const {realm,captain,vessel}=await fixture();assert.equal(vessel.ship.solScreening,undefined);dock(realm,captain,vessel,'earth');assert.equal(vessel.ship.solScreening.pending,true);
 launch(realm,captain);assert.equal(realm._command(captain,'travel',{id:'witness'}).code,'sol-screening');dock(realm,captain,vessel,'threshold');
 const before=knowledge(captain),cargo=structuredClone(captain.game.state.cargo),credits=captain.game.state.credits;approach(realm,captain,'mechanic');
 ok(realm._command(captain,'service',{action:'sol-screen'}));assert.equal(vessel.ship.solScreening.pending,false);assert.equal(vessel.ship.solScreening.inspections,1);assert.deepEqual(knowledge(captain),before);assert.deepEqual(captain.game.state.cargo,cargo);assert.equal(captain.game.state.credits,credits);
 launch(realm,captain);ok(realm._command(captain,'travel',{id:'witness'}));
 const restored=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});assert.equal(restored.vessels.get(vessel.id).ship.solScreening.pending,false);assert.equal(restored.vessels.get(vessel.id).ship.solScreening.inspections,1);
});

test('one contained inspection clock belongs to the docked hull, survives authority restart and rejects forged completion',async()=>{
 let {realm,captain,vessel}=await fixture({seed:'contained-screen-authority'});const {captain:crew}=await realm.createCaptain('Crew',{startMode:'hardcore'});ok(realm.attach(crew,session()));vessel.grants[crew.id]={allowed:true,roles:['helm','engineering']};realm._cabin(crew,vessel);
 dock(realm,captain,vessel,'earth');realm._withShip(captain,vessel,()=>markSolExposure(captain.game,{contained:true,reason:'Sealed passenger transfer'}));launch(realm,captain);dock(realm,captain,vessel,'threshold');approach(realm,captain,'mechanic');
 assert.equal(ok(realm._command(captain,'service',{action:'sol-screen'})).processing,true);tick(realm,2);
 assert.ok(Math.abs(vessel.ship.solScreening.remainingSeconds-13)<1e-8,'Two connected people advance one hull clock once.');
 const clock=vessel.ship.solScreening.remainingSeconds;
 assert.equal(realm._command(captain,'service',{action:'sol-screen',remainingSeconds:0,complete:true,contained:false}).ok,false);assert.equal(vessel.ship.solScreening.remainingSeconds,clock);
 assert.equal(realm._command(captain,'completeSolDepartureScreen',{vesselId:vessel.id}).ok,false);assert.equal(realm._command(captain,'stepSolDepartureScreen',{seconds:999}).ok,false);
 const captainId=captain.id,vesselId=vessel.id,crewId=crew.id;realm=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});captain=realm.captains.get(captainId);vessel=realm.vessels.get(vesselId);ok(realm.attach(captain,session()));ok(realm.attach(realm.captains.get(crewId),session()));assert.equal(vessel.ship.solScreening.remainingSeconds,clock);
 launch(realm,captain);const paused=vessel.ship.solScreening.remainingSeconds;tick(realm,1);assert.equal(vessel.ship.solScreening.remainingSeconds,paused);assert.equal(realm._command(captain,'travel',{id:'witness'}).code,'sol-screening');dock(realm,captain,vessel,'threshold');
 tick(realm,paused+.1);assert.equal(vessel.ship.solScreening.remainingSeconds,0);assert.equal(vessel.ship.solScreening.pending,true);assert.equal(vessel.ship.solScreening.inspections,0);
 const {captain:outsider}=await realm.createCaptain('Outsider',{startMode:'casual'});ok(realm.attach(outsider,session()));realm._landCharacter(outsider,'sol','threshold');approach(realm,outsider,'mechanic');
 assert.equal(realm._command(outsider,'service',{action:'sol-screen',vesselId,remainingSeconds:0,solScreeningAllowed:true}).ok,false);assert.equal(vessel.ship.solScreening.pending,true,'Naming another vessel does not select its inspection.');
 approach(realm,captain,'mechanic');const baseline=realm.snapshotFor(captain,{drainEvents:false}),view=clientView(realm,captain,{compact:true,baseline});assert.equal(view.client.solScreeningStatus().enabled,true);
 const before=knowledge(captain);ok(realm._command(captain,'service',{action:'sol-screen'}));assert.equal(vessel.ship.solScreening.pending,false);assert.equal(vessel.ship.solScreening.inspections,1);assert.deepEqual(knowledge(captain),before);
 assert.equal(realm._command(captain,'service',{action:'sol-screen'}).ok,false);
});

for(const startMode of ['hardcore','casual'])test(`a ${startMode==='hardcore'?'shipless':'ship-owning'} guest screens the actual borrowed hull without moving its absent owner or a parked personal ship`,async()=>{
 const {realm,captain:owner,vessel}=await fixture({seed:`guest-screening-${startMode}`});const {captain:guest}=await realm.createCaptain('Guest pilot',{startMode});ok(realm.attach(guest,session()));
 const guestShipId=guest.ownedVesselId,guestShip=structuredClone(guest.game.state.ship),guestCargo=structuredClone(guest.game.state.cargo);
 vessel.grants[guest.id]={allowed:true,roles:['helm']};realm._cabin(guest,vessel);realm._landCharacter(owner,'witness','stillwater');
 vessel.helmOwner=guest.id;guest.crewRole='helm';Object.assign(guest.game.state,{mode:'ship',locationId:null,interior:null});
 const ownerState={systemId:owner.game.state.systemId,locationId:owner.game.state.locationId,person:structuredClone(owner.game.state.person)},ownerLore=[...owner.game.state.knownLore],ownerClearance=personalSolClearance(owner.game);
 dock(realm,guest,vessel,'earth');assert.equal(vessel.ship.solScreening.pending,true);assert.deepEqual(guest.game.state.ship,guestShip,'Earth contact belongs to the borrowed hull.');
 launch(realm,guest);dock(realm,guest,vessel,'threshold');approach(realm,guest,'mechanic');
 const baseline=realm.snapshotFor(guest,{drainEvents:false});
 for(const compact of [false,true]){
  const {snapshot,client}=clientView(realm,guest,{compact,baseline});assert.equal(snapshot.state.ship.id,vessel.id);assert.equal(snapshot.state.multiplayer.solScreeningAllowed,true);assert.equal(client.ownsShip,startMode==='casual');assert.equal(client.solScreeningStatus().enabled,true,'A permitted guest can act on the projected physical ship.');
 }
 const guestBefore=knowledge(guest),ownerBeforeService=knowledge(owner);assert.equal(realm._command(owner,'service',{action:'sol-screen',vesselId:vessel.id}).ok,false,'Remote ownership cannot perform a physical port check.');
 ok(realm._command(guest,'service',{action:'sol-screen'}));assert.equal(vessel.ship.solScreening.pending,false);assert.equal(vessel.ship.solScreening.inspections,1);
 assert.equal(guest.ownedVesselId,guestShipId);assert.deepEqual(guest.game.state.ship,guestShip);assert.deepEqual(guest.game.state.cargo,guestCargo);assert.deepEqual(knowledge(guest),guestBefore);
 assert.deepEqual({systemId:owner.game.state.systemId,locationId:owner.game.state.locationId,person:owner.game.state.person},ownerState);assert.deepEqual(knowledge(owner),ownerBeforeService);assert.deepEqual(owner.game.state.knownLore,ownerLore);assert.deepEqual(personalSolClearance(owner.game),ownerClearance);assert.equal(owner.game.hasFlag('landed_earth'),false);
 const restored=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});assert.equal(restored.vessels.get(vessel.id).ship.solScreening.pending,false);assert.equal(restored.captains.get(guest.id).game.state.ship.solScreening,guestShip.solScreening);
});

test('a passenger without helm authority cannot screen a hull even at its service counter',async()=>{
 const {realm,captain,vessel}=await fixture({seed:'guest-screen-permission'}),{captain:guest}=await realm.createCaptain('Passenger',{startMode:'hardcore'});ok(realm.attach(guest,session()));vessel.grants[guest.id]={allowed:true,roles:['engineering']};realm._cabin(guest,vessel);
 dock(realm,captain,vessel,'earth');launch(realm,captain);dock(realm,captain,vessel,'threshold');realm._landCharacter(guest,'sol','threshold');approach(realm,guest,'mechanic');
 const view=clientView(realm,guest);assert.equal(view.snapshot.state.ship.id,vessel.id);assert.equal(view.snapshot.state.multiplayer.solScreeningAllowed,false);assert.equal(view.client.solScreeningStatus().enabled,false);
 assert.equal(realm._command(guest,'service',{action:'sol-screen',vesselId:vessel.id,crewRole:'helm',solScreeningAllowed:true}).ok,false);assert.equal(vessel.ship.solScreening.pending,true);
});

for(const emergency of [false,true])test(`shared ${emergency?'emergency evacuation preserves':'completed custody resolves'} pending screening and conduct without granting evidence`,async()=>{
 let {realm,captain,vessel}=await fixture({cleared:false,classId:'sparrow',seed:`shared-screening-release-${emergency}`});
 realm._withShip(captain,vessel,()=>markSolExposure(captain.game,{contained:true,reason:'Previously sealed transfer'}));recordSolCordonIncident(realm._room('sol').runtime,vessel.id,'sol:cordon:battery:2');capture(realm,captain,vessel);
 const captainId=captain.id,vesselId=vessel.id;realm=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});captain=realm.captains.get(captainId);vessel=realm.vessels.get(vesselId);ok(realm.attach(captain,session()));const lore=[...captain.game.state.knownLore];
 if(emergency){findFactionSupercapital(realm._room('sol').runtime,'concord').hp=0;tick(realm,.1);}else tick(realm,vessel.impound.remainingSeconds+.1);
 assert.equal(vessel.impound,null);assert.equal(captain.game.state.custody,null);assert.equal(captain.game.state.locationId,'threshold');assert.equal(captain.ownedVesselId,vesselId);
 assert.equal(vessel.ship.solScreening.pending,emergency);assert.equal(vessel.ship.solScreening.inspections,emergency?0:1);assert.equal(solCordonReview(realm._room('sol').runtime,vesselId).required,emergency);assert.equal(solCordonReview(realm._room('sol').runtime,vesselId).attacks,1);
 assert.deepEqual(personalSolClearance(captain.game),{entry:false,landing:false});assert.deepEqual(captain.game.state.knownLore,lore);for(const flag of ['vault_recovered','homeward_signal','threshold_answered','landed_earth'])assert.equal(captain.game.hasFlag(flag),false,flag);
 launch(realm,captain);const result=realm._command(captain,'travel',{id:'witness'});assert.equal(result.ok,!emergency,result.reason);if(emergency)assert.equal(result.code,'sol-screening');
});

test('an unexposed shared visitor can immediately retreat from cordon fire without a conduct review becoming an exit lock',async()=>{
 const {realm,captain,vessel}=await fixture({cleared:false,seed:'shared-screening-retreat'}),room=realm._room('sol'),guard=room.runtime.enemies.find(enemy=>enemy.solCordon),actor=realm._actor(vessel);
 recordSolCordonIncident(room.runtime,vessel.id,guard.id);Object.assign(guard,{active:true,targetVesselId:vessel.id,x:vessel.ship.x+60,y:vessel.ship.y});actor._damageShip(1,{sourceId:guard.id,solCordon:true});
 assert.equal(vessel.ship.solScreening,undefined);const fuel=vessel.ship.fuel;ok(realm._command(captain,'travel',{id:'witness'}));assert.equal(vessel.systemId,'witness');assert.ok(vessel.ship.fuel<fuel);assert.equal(solCordonReview(room.runtime,vessel.id).required,true);assert.equal(vessel.impound,undefined);
});
