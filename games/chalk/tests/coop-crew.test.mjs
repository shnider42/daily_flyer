import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { CoopRooms } from '../server/rooms.mjs';
import { createCoopServer } from '../server/index.mjs';
import { PROTOCOL, cleanVehicleAction } from '../public/coop-protocol.mjs';
import { CoopClient, CoopStateHydrator } from '../public/coop-client.mjs';
import { SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { initializeArmoredVehicles } from '../public/armored-vehicles.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';

class Peer {
  messages=[]; states=[]; bufferedAmount=0; decoder=new SnapshotDeltaDecoder();
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw(data) { const packet=this.decoder.decode(JSON.parse(data)); assert.ok(packet); this.states.push(packet); return true; }
  close() {}
  get session() { return this.messages.find(packet=>packet.type==='joined')?.session; }
  get latest() { return this.states.at(-1); }
}

// Isolate transport ownership from mission combat. The real scenario receives
// its own complete board/drive/fire/dismount mission test.
function arena(state) {
  state.enemies=[];state.allies=[];state.civilians=[];state.survivors=[];
  state.maxEnemies=0;state.spawnTimer=1e9;state.convoyVehicleIds=[];
  for(const key of ['walls','buildings','streetSolids','navigationSolids','structuralSolids','props'])state.world[key]=[];
  state.world.geometryRevision=(state.world.geometryRevision||0)+1;rebuildNavigationGrid(state);
  if(state.story)state.story.opportunities=[];
  const positions=[[500,440],[500,560],[430,560],[430,440]];
  state.squad.forEach((actor,index)=>Object.assign(actor,{x:positions[index][0],y:positions[index][1],angle:0,vehicleId:null,vehicleSeat:null,path:[],suppression:0}));
  state.order={type:'hold',x:430,y:560};state.leaderOrder={...state.order};
  const vehicle={id:++state.nextId,kind:'apc',team:'ally',name:'Crew test carrier',x:500,y:500,angle:0,
    hp:260,ammo:{cannon:0,mg:180},crewEnabled:true,crew:{driver:null,gunner:null},holdPosition:true};
  state.vehicles=[vehicle];delete state.armorControl;initializeArmoredVehicles(state);
  return vehicle;
}
function setup() {
  let now=100000,commandId=0;
  const rooms=new CoopRooms({now:()=>now,seed:()=>63}),host=new Peer(),guest=new Peer();
  rooms.handle(host,{type:'create',protocol:PROTOCOL,name:'Driver',mission:0,difficulty:'story'});
  const room=rooms.rooms.get(host.session.code);
  rooms.handle(guest,{type:'join',protocol:PROTOCOL,name:'Gunner',code:room.code});
  const command=(peer,type,fields={})=>rooms.handle(peer,{type,id:`crew-${++commandId}`,epoch:room.epoch,...fields});
  command(host,'start');const vehicle=arena(room.game);rooms.snapshot(room,{reset:true});
  const step=()=>{now+=1000/30;rooms.step();};
  const advance=milliseconds=>{now+=milliseconds;rooms.step();};
  return {rooms,room,host,guest,vehicle,command,step,advance};
}
const inventory=actor=>Object.fromEntries(['id','hp','ammo','reserve','frags','flashbangs','smokes','medkits','rockets'].map(key=>[key,actor[key]]));

test('crew intent accepts only finite station choices and never an actor or combat-stat override',()=>{
  assert.equal(PROTOCOL,16);
  assert.deepEqual(cleanVehicleAction({action:'board',vehicleId:90,seat:'gunner',withCompanion:true,ammo:999,speed:999}),
    {action:'board',vehicleId:90,seat:'gunner',withCompanion:true});
  for(const invalid of [null,[],{action:'teleport'},{action:'board',vehicleId:Infinity},{action:'board',vehicleId:'90'},
    {action:'board',seat:'commander'},{action:'board',actorId:2},{action:'board',withCompanion:1}])assert.equal(cleanVehicleAction(invalid),null);
});

test('room boarding preserves actors, advances the epoch once, rejects forged ownership and clears queued controls',()=>{
  const {rooms,room,host,guest,vehicle,command}=setup(),[driver,gunner]=room.game.squad;
  Object.assign(driver,{hp:81,ammo:17,frags:1});const before=room.game.squad.map(inventory),epoch=room.epoch;
  rooms.handle(host,{type:'input',seq:1,epoch,input:{moveX:1,fire:true,frag:true,reload:true}});
  rooms.handle(guest,{type:'input',seq:1,epoch,input:{moveY:1,fire:true,rocket:true,flashbang:true}});
  const packet={type:'vehicle_action',id:'board-once',epoch,action:'board',vehicleId:vehicle.id,seat:'driver'};
  rooms.handle(host,packet);assert.equal(host.messages.at(-1).ok,true);assert.equal(room.epoch,epoch+1);
  rooms.handle(host,packet);assert.equal(host.messages.at(-1).ok,true);assert.equal(room.epoch,epoch+1,'a retry cannot board twice or advance ownership again');
  assert.equal(driver.vehicleId,vehicle.id);assert.equal(driver.vehicleSeat,'driver');assert.equal(vehicle.crew.driver,driver.id);
  assert.deepEqual(room.game.squad.map(inventory),before);assert.equal(room.game.squad.length,4);
  for(const player of room.players){assert.equal(player.input.fire,false);assert.equal(player.input.moveX,0);assert.equal(player.input.moveY,0);assert.equal(player.actions.frag,false);assert.equal(player.actions.rocket,false);assert.equal(player.fireNeedsRelease,true);}
  rooms.handle(host,{type:'input',seq:2,epoch,input:{fire:true,moveX:1}});assert.equal(room.players[0].seq,1,'late input from before boarding is rejected');
  command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'});assert.equal(guest.messages.at(-1).ok,false);
  command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner',actorId:driver.id});assert.equal(guest.messages.at(-1).ok,false);
  assert.equal(gunner.vehicleId,null);
  command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner'});assert.equal(guest.messages.at(-1).ok,true);
  command(host,'vehicle_action',{action:'seat',seat:'gunner'});assert.equal(host.messages.at(-1).ok,false,'another human station cannot be stolen');
  const snapshot=rooms.snapshotFor(room,room.players[0]),publicVehicle=snapshot.state.vehicles[0];
  assert.deepEqual(publicVehicle.crew,{driver:driver.id,gunner:gunner.id});assert.equal(publicVehicle.crewEnabled,true);
  assert.equal('armorControl' in snapshot.state,false);assert.equal('route' in publicVehicle,false);assert.equal('targetId' in publicVehicle,false);
  const hydrated=new CoopStateHydrator().apply(snapshot,host.session.playerId).game;
  assert.deepEqual(hydrated.vehicles[0].crew,publicVehicle.crew);assert.equal('armorControl' in hydrated,false);
  assert.deepEqual(hydrated.squad.map(inventory),before);
});

test('a seat or soldier transition needs a released trigger and cancellation cannot manufacture a release',()=>{
  const {rooms,room,host,vehicle,command}=setup();
  command(host,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner'});
  const input=(seq,value,fields={})=>rooms.handle(host,{type:'input',seq,epoch:room.epoch,input:value,...fields});
  input(1,{fire:true,aimX:900,aimY:500});assert.equal(room.players[0].input.fire,false);
  input(2,{fire:false},{cancelActions:true});assert.equal(room.players[0].fireNeedsRelease,true);
  input(3,{fire:true});assert.equal(room.players[0].input.fire,false);
  input(4,{fire:false});assert.equal(room.players[0].fireNeedsRelease,false);
  input(5,{fire:true});assert.equal(room.players[0].input.fire,true);
  command(host,'vehicle_action',{action:'exit'});assert.equal(host.messages.at(-1).ok,true);
  input(6,{fire:true});assert.equal(room.players[0].input.fire,false);
  command(host,'select_soldier',{actorId:room.game.squad[2].id});assert.equal(host.messages.at(-1).ok,true);
  input(7,{fire:true});assert.equal(room.players[0].input.fire,false);
});

test('explicit companion boarding recruits one nearby AI and never moves the other connected human',()=>{
  const {room,host,guest,vehicle,command}=setup(),[driver,otherHuman]=room.game.squad;
  const before=room.game.squad.map(inventory),otherPosition={x:otherHuman.x,y:otherHuman.y};
  command(host,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner',withCompanion:true});
  assert.equal(host.messages.at(-1).ok,true);assert.equal(vehicle.crew.gunner,driver.id);
  assert.ok(room.game.squad.slice(2).some(actor=>actor.id===vehicle.crew.driver));
  assert.equal(otherHuman.vehicleId,null);assert.deepEqual({x:otherHuman.x,y:otherHuman.y},otherPosition);
  assert.deepEqual(room.game.squad.map(inventory),before);
  command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'});assert.equal(guest.messages.at(-1).ok,false);
});

test('disconnect transfers the same reserved crew actor to AI and resume restores it without duplication',()=>{
  const {rooms,room,host,guest,vehicle,command}=setup(),[driver,gunner]=room.game.squad;
  command(host,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'});
  command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner'});
  Object.assign(gunner,{hp:74,ammo:12});const before=inventory(gunner),session=guest.session,epoch=room.epoch;
  rooms.disconnect(guest);assert.equal(gunner.human,false);assert.equal(vehicle.crew.gunner,gunner.id);assert.equal(room.epoch,epoch);
  command(host,'select_soldier',{actorId:gunner.id});assert.equal(host.messages.at(-1).ok,false);assert.match(host.messages.at(-1).reason,/reserved/);
  command(host,'vehicle_action',{action:'seat',seat:'gunner'});assert.equal(host.messages.at(-1).ok,false);
  const resumed=new Peer();rooms.handle(resumed,{type:'resume',protocol:PROTOCOL,...session});
  assert.equal(resumed.latest.actorId,gunner.id);assert.equal(gunner.human,true);assert.equal(vehicle.crew.gunner,gunner.id);
  assert.equal(vehicle.crew.driver,driver.id);assert.deepEqual(inventory(gunner),before);assert.equal(room.game.squad.length,4);
  assert.equal(new Set(room.game.humanIds).size,2);assert.equal(room.players[1].fireNeedsRelease,true);
});

test('room regroup protects a disconnected crew station until grace expiry or authenticated leave without publishing private requests',()=>{
  for(const release of ['expiry','leave']){
    const {rooms,room,host,guest,vehicle,command,step,advance}=setup();
    const [commander,gunner]=room.game.squad,ids=room.game.squad.map(actor=>actor.id);
    // A human commander on foot may explicitly recall an AI crew during this
    // infantry task. The held vehicle prevents automatic stranded-crew exit
    // from being mistaken for the command's behavior.
    room.game.stages=[{id:'crew-reservation-footwork',kind:'interact',title:'Infantry work',description:'',x:1100,y:500,radius:70,duration:60}];
    room.game.stageIndex=0;room.game.stageCount=1;room.game.phaseTime=0;
    command(guest,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner'});
    assert.equal(guest.messages.at(-1).ok,true);assert.equal(commander.vehicleId,null);
    assert.equal(vehicle.holdPosition,true);const before=inventory(gunner),session=guest.session;
    rooms.disconnect(guest);
    assert.equal(gunner.human,false);assert.ok(room.game.reservedHumanIds.includes(gunner.id));
    command(host,'order',{order:'follow'});assert.equal(host.messages.at(-1).ok,true);
    for(let i=0;i<12;i++)step();
    assert.equal(vehicle.crew.gunner,gunner.id,`${release}: Regroup cannot dismiss the disconnected partner`);
    assert.equal(gunner.vehicleId,vehicle.id);assert.deepEqual(inventory(gunner),before);
    const privateKeys=['reservedHumanIds','regroupRequests','companionRequests','crewRegroupRequests','armorControl'];
    const publicSnapshot=()=>{
      const snapshot=host.latest;
      for(const key of privateKeys)assert.equal(Object.hasOwn(snapshot.state,key),false,`${key} stays on the authority`);
      assert.doesNotMatch(JSON.stringify(snapshot),/"(?:reservedHumanIds|regroupRequests|companionRequests|crewRegroupRequests)"\s*:/);
      const view=snapshot.state.vehicles.find(item=>item.id===vehicle.id);
      assert.equal(Object.hasOwn(view,'route'),false);assert.equal(Object.hasOwn(view,'driveTarget'),false);
      return snapshot;
    };
    const reserved=publicSnapshot().room.soldiers.find(actor=>actor.id===gunner.id);
    assert.equal(reserved.claimedBy,session.playerId);assert.equal(reserved.connected,false);
    if(release==='expiry'){
      advance(rooms.graceMs-1000);
      assert.ok(room.game.reservedHumanIds.includes(gunner.id),'the station remains reserved before the grace deadline');
      assert.equal(gunner.vehicleId,vehicle.id);
      advance(1100);
    }else{
      const resumed=new Peer();rooms.handle(resumed,{type:'resume',protocol:PROTOCOL,...session});
      assert.equal(resumed.latest.actorId,gunner.id);assert.equal(gunner.vehicleId,vehicle.id);
      rooms.handle(resumed,{type:'leave'});
    }
    assert.equal(room.players.some(player=>player.id===session.playerId),false);
    assert.equal(room.game.reservedHumanIds.includes(gunner.id),false);
    assert.equal(gunner.vehicleId,vehicle.id,'releasing ownership does not itself teleport or dismount the actor');
    command(host,'order',{order:'follow'});assert.equal(host.messages.at(-1).ok,true);
    // This snapshot is sent while the new regroup request is pending, before
    // its real simulation step can move the AI through a clear hatch.
    assert.equal(publicSnapshot().room.soldiers.find(actor=>actor.id===gunner.id).claimedBy,null);
    assert.equal(gunner.vehicleId,vehicle.id);
    step();
    assert.equal(gunner.vehicleId,null,`${release}: released AI can now answer the explicit regroup`);
    assert.equal(vehicle.crew.gunner,null);assert.deepEqual(inventory(gunner),before);
    assert.deepEqual(room.game.squad.map(actor=>actor.id),ids,'ownership changes preserve the original four actors');
  }
});

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate,label,timeout=3500) {
  const deadline=Date.now()+timeout;
  while(!predicate()){if(Date.now()>deadline)throw new Error(`Timed out: ${label}`);await delay(5);}
}

test('two real clients independently drive and gun, reject stale/forged commands, and resume the same crew', {timeout:20000}, async t=>{
  let time=100000;
  const app=await createCoopServer({port:0,host:'127.0.0.1',autoTick:false,now:()=>time,roomOptions:{seed:()=>63,snapshotHz:30}});
  const clients=[],url=`http://127.0.0.1:${app.address.port}`;
  const client=()=>{
    const item=new CoopClient({url,WebSocketImpl:WebSocket,storage:null,autoTimers:false,autoReconnect:false,now:()=>time,wallNow:()=>time,connectTimeoutMs:3000});
    item.sent=[];const send=item._send.bind(item);item._send=packet=>{item.sent.push(structuredClone(packet));return send(packet);};clients.push(item);return item;
  };
  t.after(async()=>{for(const item of clients)item.leave();await app.close();});
  const driverClient=client(),gunnerClient=client();
  await driverClient.create({name:'Driver',mission:0,difficulty:'story'});
  await gunnerClient.join({name:'Gunner',code:driverClient.room.code});
  await driverClient.start();const room=app.rooms.rooms.get(driverClient.room.code),vehicle=arena(room.game);
  app.rooms.snapshot(room,{reset:true});
  await until(()=>clients.every(item=>item.room?.epoch===room.epoch&&item.game?.vehicles.some(v=>v.id===vehicle.id)),'arena snapshot');
  const actorIds=room.game.squad.map(actor=>actor.id),[driver,gunner]=room.game.squad,ammunition=[driver.ammo,gunner.ammo];
  await driverClient.vehicleAction({action:'board',vehicleId:vehicle.id,seat:'driver'});
  const firstBoard=driverClient.sent.findLast(packet=>packet.type==='vehicle_action'),boardEpoch=room.epoch;
  await until(()=>clients.every(item=>item.room.epoch===room.epoch),'driver ownership epoch');
  driverClient._send(firstBoard);await delay(20);assert.equal(room.epoch,boardEpoch);
  await assert.rejects(gunnerClient._command('vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner',actorId:driver.id}),/station/);
  await assert.rejects(gunnerClient._command('vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'gunner',epoch:boardEpoch-1}),/squad changed/);
  await gunnerClient.vehicleAction({action:'board',vehicleId:vehicle.id,seat:'gunner'});
  await until(()=>clients.every(item=>item.room.epoch===room.epoch),'two-station epoch');
  assert.deepEqual(vehicle.crew,{driver:driver.id,gunner:gunner.id});
  const staleSeq=room.players[0].seq;
  driverClient._send({type:'input',seq:staleSeq+1,epoch:room.epoch-1,input:{moveY:1,fire:true}});await delay(15);
  assert.equal(room.players[0].seq,staleSeq);
  async function frames(count,driverInput={},gunnerInput={}) {
    for(let i=0;i<count;i++){
      driverClient.input(driverInput);gunnerClient.input(gunnerInput);driverClient._sendInput();gunnerClient._sendInput();
      await delay(2);time+=1000/30;app.rooms.step();await delay(2);
    }
    await until(()=>clients.every(item=>item._latestTick===room.tick),'current simulation snapshot');
  }
  const origin={x:vehicle.x,y:vehicle.y},magazine=vehicle.ammo.mg;
  await frames(24,{moveX:1,fire:true,frag:true},{moveY:-1,fire:false,aimX:900,aimY:500});
  assert.ok(vehicle.x>origin.x+10,'only the driver moves the hull');assert.ok(Math.abs(vehicle.y-origin.y)<1,'gunner movement cannot steer');
  assert.equal(vehicle.ammo.mg,magazine,'the driver trigger cannot fire the gunner station');
  assert.deepEqual([driver.ammo,gunner.ammo],ammunition);assert.equal(room.game.grenades.length,0);
  await frames(18,{moveX:1},{fire:true,aimX:900,aimY:500});assert.ok(vehicle.ammo.mg<magazine,'the independent gunner consumes vehicle ammunition');
  for(const item of clients){const view=item.getState(1/30),v=view.vehicles.find(v=>v.id===vehicle.id);for(const id of [driver.id,gunner.id]){const actor=view.squad.find(actor=>actor.id===id);assert.equal(actor.x,v.x);assert.equal(actor.y,v.y);}}
  await frames(20,{},{});assert.equal(vehicle.speed,0);
  const heldAmmo=vehicle.ammo.mg,gunnerInventory=inventory(gunner);
  gunnerClient.socket.terminate();await until(()=>!room.players[1].peer,'AI handover');
  assert.equal(gunner.human,false);assert.equal(vehicle.crew.gunner,gunner.id);
  await assert.rejects(driverClient.selectSoldier(gunner.id),/reserved/);
  await gunnerClient.resume();await until(()=>gunnerClient.game?.squad.find(actor=>actor.id===gunner.id)?.vehicleSeat==='gunner'&&gunner.human,'same actor resume');
  assert.deepEqual(inventory(gunner),gunnerInventory);assert.deepEqual(room.game.squad.map(actor=>actor.id),actorIds);
  await frames(8,{}, {fire:true,aimX:900,aimY:500});assert.equal(vehicle.ammo.mg,heldAmmo,'a trigger held across reconnect cannot fire');
  await frames(2,{}, {fire:false});await frames(12,{}, {fire:true,aimX:900,aimY:500});assert.ok(vehicle.ammo.mg<heldAmmo);
  await gunnerClient.vehicleAction({action:'exit'});await until(()=>clients.every(item=>item.room.epoch===room.epoch),'dismount epoch');
  assert.equal(gunner.vehicleId,null);assert.equal(vehicle.crew.gunner,null);
  await driverClient.vehicleAction({action:'seat',seat:'gunner'});await until(()=>clients.every(item=>item.room.epoch===room.epoch),'seat-change epoch');
  assert.equal(vehicle.crew.driver,null);assert.equal(vehicle.crew.gunner,driver.id);assert.equal(driver.vehicleSeat,'gunner');
  assert.deepEqual(room.game.squad.map(actor=>actor.id),actorIds);assert.equal(room.game.humanIds.length,2);
});
