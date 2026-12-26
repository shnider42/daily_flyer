import test from 'node:test';
import assert from 'node:assert/strict';
import { Realm } from '../../server/realm.mjs';
import { cabinLayout, getShipClass, enemyHullProfile } from '../../dist/fleet.mjs';

const ok = result => assert.equal(result?.ok, true, result?.reason);
const step = (realm,count) => {
  for(let i=0;i<count;i++){const now=Date.now();realm.step(.1,realm.tick+1,now,now);}
};

async function attackedCarrier({ashore=false}={}){
  const persistence={kind:'memory',async save(_id,version){return {version:version+1};}};
  const realm=new Realm({id:'DECKAID',seed:'deck-first-aid',persistence});
  const players=[];
  for (const name of ['Owner','Guest']){
    const {captain}=await realm.createCaptain(name);
    ok(realm.attach(captain,{close(){}}));players.push(captain);
    Object.assign(realm.vessels.get(captain.ownedVesselId).ship,{x:2000+players.length*30,y:2000,vx:0,vy:0});
  }
  const [owner,guest]=players;
  const vessel=realm.vessels.get(owner.ownedVesselId), hull=getShipClass('osprey'), layout=cabinLayout('osprey');
  Object.assign(vessel.ship,hull.stats,{classId:'osprey',berths:hull.berths,hull:hull.stats.maxHull,shield:0,energy:hull.stats.maxEnergy,angle:0});
  owner.game.state.crew=[['navigator',layout.stations.helm],['medic',layout.stations.navigation],['security',layout.combatSpawns[0]]]
    .map(([role,point])=>({id:'npc-'+role,name:'Duty '+role,role,x:point.x,y:point.y,health:100,maxHealth:100,status:'active'}));
  owner.game._updateStats(false);
  const room=realm._room(vessel.systemId);
  for(const key of ['enemies','bullets','asteroids','pickups','signals','traffic','bodies'])room.runtime[key]=[];
  vessel.allowCrew=true;ok(realm._command(guest,'boardShip',{vesselId:vessel.id}));
  if(ashore)realm._landCharacter(owner,vessel.systemId,'kettle');
  const raider={...enemyHullProfile('frigate'),id:'grapple',name:'Pirate',faction:'cinder',x:vessel.ship.x-100,y:vessel.ship.y,
    vx:0,vy:0,hp:500,maxHp:500,active:true,speed:0,damage:0,cooldown:900,targetId:owner.id,targetVesselId:vessel.id};
  room.runtime.enemies.push(raider);
  vessel.ship.shield=0;
  const actor=realm._actor(vessel);
  ok(actor.startBoarding(raider.id));realm._syncActor(vessel);
  for(const e of vessel.boarding.enemies)e.cooldown=30;
  const {x,y}=layout.stations.navigation;
  Object.assign(guest.game.state.person,{x,y,health:25});
  return {realm,owner,guest,vessel};
}

test('a shared defense treats the guest on the carrier once and shows both players the same live watch',async()=>{
  const {realm,owner,guest,vessel}=await attackedCarrier();
  step(realm,19);
  assert.equal(guest.game.state.person.health,25);
  step(realm,2);
  assert.equal(guest.game.state.person.health,35);
  assert.equal(vessel.helmOwner,null);assert.equal(vessel.ship.crewWatch.npcHelm,true);
  const shared=realm.snapshotFor(guest).state, host=realm.snapshotFor(owner).state;
  assert.equal(shared.person.health,35);
  assert.equal(host.boarding.phase,'active');
  assert.deepEqual(host.boarding.allies,shared.boarding.allies);
  assert.equal(shared.boarding.allies.find(a=>a.role==='medic').treating,true);
  assert.ok(shared.boarding.enemies.some(e=>e.health<e.maxHealth));
  assert.equal(guest.game.state.crew.some(m=>m.id==='npc-medic'),false);
  assert.equal(owner.game.state.person.health,owner.game.state.person.maxHealth||100);
});

test('the ashore captain receives no aid or authority and the watch stops if its only occupant disconnects',async()=>{
  const {realm,owner,guest,vessel}=await attackedCarrier({ashore:true});
  assert.equal(owner.aboard,null);
  owner.game.state.person.health=5;
  step(realm,21);
  assert.equal(vessel.boarding.phase,'active');
  assert.equal(vessel.ship.crewWatch.npcHelm,true);
  assert.equal(owner.game.state.person.health,5);
  assert.equal(guest.game.state.person.health,35);
  assert.equal(realm._command(owner,'setCrewOrders',{helm:'withdraw',vesselId:vessel.id}).ok,false);
  assert.equal(realm._command(guest,'setCrewOrders',{helm:'withdraw',vesselId:vessel.id}).ok,false);
  const internal=realm.snapshotFor(owner).events.filter(event=>event.type==='crew-duty'&&event.vesselId===vessel.id);
  assert.deepEqual(internal,[]);
  realm.detach(guest,guest.session);
  step(realm,21);
  assert.equal(vessel.ship.crewWatch.npcHelm,false);
  assert.equal(vessel.actor._activeCrewContext.crewPresent,false);
  assert.equal(vessel.boarding.allies.some(actor=>actor.treating||actor.post),false);
  assert.equal(guest.game.state.person.health,35);
});
