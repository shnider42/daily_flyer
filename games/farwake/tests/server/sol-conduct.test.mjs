import test from 'node:test';
import assert from 'node:assert/strict';
import {Realm} from '../../server/realm.mjs';
import {solCordonReview} from '../../dist/sol-conduct.mjs';
import {findFactionSupercapital} from '../../dist/faction-supercapitals.mjs';

const ok=result=>{assert.equal(result?.ok,true,result?.reason);return result;};
const persistence=()=>({kind:'memory',async save(_id,version){return{version:version+1};}});
const session=()=>({close(){},send(){}});

async function pilot(realm,name,classId='capital'){
 const {captain}=await realm.createCaptain(name,{startMode:'casual'});ok(realm.attach(captain,session()));
 const vessel=realm.vessels.get(captain.ownedVesselId);captain.game.state.fleet.owned.push(classId);captain.game._activateClass(classId,true);
 captain.game.state.upgrades.fold_3=1;captain.game._updateStats();vessel.ship=captain.game.state.ship;vessel.ship.fuel=vessel.ship.maxFuel;
 vessel.systemId='witness';vessel.dockedAt=null;vessel.helmOwner=captain.id;vessel.actor=null;captain.aboard=vessel.id;captain.crewRole='helm';
 Object.assign(captain.game.state,{systemId:'witness',mode:'ship',locationId:null,interior:null,pendingEncounter:null});
 realm._room('witness').runtime.enemies=[];realm._bindCaptain(captain);
 for(const flag of ['vault_recovered','homeward_signal','threshold_answered'])captain.game._flag(flag);
 ok(realm._command(captain,'travel',{id:'sol'}));captain.game.state.pendingEncounter=null;return{captain,vessel};
}
function attack(realm,captain,vessel,target){
 const room=realm._room('sol'),actor=realm._actor(vessel);room.coordinator._worldGames=[actor];
 room.runtime.bullets.push({id:`conduct:${vessel.id}`,x:target.x,y:target.y,vx:0,vy:0,ttl:1,radius:4,damage:2,owner:'player',ownerId:captain.id,vesselId:vessel.id,team:'player'});
 room.coordinator._updateBullets(.01,[actor]);
}

test('large-hull inspection resolves only its durable assault record through the real port service',async()=>{
 let realm=new Realm({id:'SOLCONDUCT',seed:'conduct-authority',persistence:persistence()});
 const first=await pilot(realm,'Reviewed captain'),second=await pilot(realm,'Other captain'),room=realm._room('sol'),guard=room.runtime.enemies.find(enemy=>enemy.cordonRole==='battery');
 attack(realm,first.captain,first.vessel,guard);attack(realm,second.captain,second.vessel,findFactionSupercapital(room.runtime,'concord'));
 for(const {captain,vessel} of [first,second])assert.equal(solCordonReview(room.runtime,vessel.id).required,true,captain.name);
 const firstId=first.captain.id,vesselId=first.vessel.id,otherVesselId=second.vessel.id;
 const projection=realm.snapshotFor(first.captain,{drainEvents:false});
 assert.ok(projection.world.solCordon.incidents[vesselId]);assert.equal(projection.world.solCordon.incidents[otherVesselId],undefined,'Another hull’s conduct file remains private.');
 assert.equal(realm._command(first.captain,'service',{action:'sol-screen',complete:true,remainingSeconds:0}).ok,false,'The service cannot be completed in flight.');
 assert.equal(realm._command(first.captain,'completeSolCordonReview',{vesselId}).ok,false,'A client cannot invoke the completion hook.');
 const threshold=room.runtime.bodies.find(body=>body.id==='threshold');Object.assign(first.vessel.ship,{x:threshold.x,y:threshold.y+threshold.radius+40,vx:0,vy:0});
 ok(realm._command(first.captain,'dock',{id:'threshold'}));
 realm=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});const captain=realm.captains.get(firstId),vessel=realm.vessels.get(vesselId);ok(realm.attach(captain,session()));
 const runtime=realm._room('sol').runtime,before=solCordonReview(runtime,vesselId);assert.equal(before.required,true);assert.equal(captain.game.state.locationId,'threshold');
 const flags=[...captain.game.state.flags],cargo=structuredClone(captain.game.state.cargo),credits=captain.game.state.credits;
 const desk=realm._surface(captain).entities.find(entity=>!entity.hidden&&entity.type==='mechanic');assert.ok(desk);Object.assign(captain.game.state.person,{x:desk.x,y:desk.y});
 ok(realm._command(captain,'service',{action:'sol-screen'}));
 assert.equal(solCordonReview(runtime,vesselId).required,false);assert.equal(solCordonReview(runtime,vesselId).attacks,before.attacks);assert.equal(solCordonReview(runtime,otherVesselId).required,true);
 assert.deepEqual(captain.game.state.flags,flags);assert.deepEqual(captain.game.state.cargo,cargo);assert.equal(captain.game.state.credits,credits);assert.equal(vessel.id,captain.ownedVesselId);
 assert.deepEqual(vessel.solClearance,{entry:true,landing:true},'Review restores use of the existing permit without replacing its source.');
 const restored=new Realm({id:realm.id,snapshot:realm.document(),persistence:persistence()});assert.equal(solCordonReview(restored._room('sol').runtime,vesselId).required,false);assert.equal(solCordonReview(restored._room('sol').runtime,otherVesselId).required,true);
});
