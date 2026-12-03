import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, normalizeInput} from '../server/game.mjs';
import {drivePath} from '../public/physics.mjs';

function harness(limits={}) {
  let now=1_000_000;
  const game=createGame({clock:()=>now,limits});
  const peer=()=>({messages:[],send(data){this.messages.push(structuredClone(data));},close(code){this.closedWith=code;},last(type){return this.messages.filter(m=>m.type===type).at(-1);}});
  const send=(p,data)=>game.receive(p,data);
  const tick=(seconds=1/30)=>{now+=seconds*1000;game.tick(seconds,now);};
  const create=(options={mode:'race',track:'harbor',laps:1})=>{const host=peer();send(host,{type:'create',name:'Host',car:'metro',options});return {host,room:game.rooms.get(host.roomCode)};};
  const join=(room,name='Guest',car='metro')=>{const p=peer();send(p,{type:'join',code:room.code,name,car});return p;};
  const start=(room,host,guests=[])=>{for(const p of guests)send(p,{type:'ready',ready:true});send(host,{type:'start'});for(let i=0;i<91;i++)tick();};
  return {game,peer,send,tick,create,join,start,get now(){return now;},advanceTime(ms){now+=ms;}};
}

test('room starts only with host permission and ready guests; identities never leak resume tokens',()=>{
  const h=harness(),{room,host}=h.create();
  assert.equal(room.players.get(host.playerId).ready,true);
  h.send(host,{type:'start'});assert.equal(host.last('error').code,'NOT_ENOUGH_PLAYERS');
  const guest=h.join(room,'<Friend>\n','aurora');
  assert.equal(room.players.get(guest.playerId).name,'Friend');
  h.send(guest,{type:'start'});assert.equal(guest.last('error').code,'HOST_ONLY');
  h.send(host,{type:'start'});assert.equal(host.last('error').code,'NOT_READY');
  h.send(guest,{type:'ready',ready:true});h.send(host,{type:'configure',options:{track:'ridge'}});
  assert.equal(room.players.get(guest.playerId).ready,false);
  assert.equal(JSON.stringify(host.last('room')).includes(room.players.get(guest.playerId).token),false);
  h.start(room,host,[guest]);assert.equal(room.phase,'racing');assert.equal(room.racers.size,2);
  for(const r of room.racers.values())assert.deepEqual(r.vehicle.upgrades,{});
  const stranger=h.join(room);assert.equal(stranger.last('error').code,'RACE_IN_PROGRESS');
});

test('six seats and global room capacity are enforced; expired empty rooms are reclaimed',()=>{
  const h=harness({maxRooms:1,reconnectMs:100});const {room,host}=h.create();
  const guests=Array.from({length:5},()=>h.join(room));
  const extra=h.join(room);assert.equal(extra.last('error').code,'ROOM_FULL');
  const host2=h.peer();h.send(host2,{type:'create'});assert.equal(host2.last('error').code,'SERVER_FULL');
  for(const p of [host,...guests])h.game.disconnect(p);h.advanceTime(101);h.tick();assert.equal(h.game.rooms.size,0);
  h.send(host2,{type:'create'});assert.ok(host2.last('welcome'));
});

test('disconnect migrates host and resume holds the same car, progress, and private seat',()=>{
  const h=harness(),{room,host}=h.create(),guest=h.join(room);h.start(room,host,[guest]);
  const oldId=host.playerId,token=host.last('welcome').token,racer=room.racers.get(oldId);
  h.send(host,{type:'input',seq:1,input:{throttle:1}});h.tick();
  h.game.disconnect(host);assert.equal(room.hostId,guest.playerId);assert.equal(room.players.get(oldId).peer,null);
  const restored=h.peer();h.send(restored,{type:'resume',code:room.code,token});
  assert.equal(restored.playerId,oldId);assert.equal(room.racers.get(oldId),racer);assert.equal(restored.last('snapshot').cars.length,2);
  const intruder=h.peer();h.send(intruder,{type:'resume',code:room.code,token:'wrong'});assert.equal(intruder.last('error').code,'INVALID_SESSION');
  const newer=h.peer();h.send(newer,{type:'resume',code:room.code,token});assert.equal(restored.closedWith,4001);
  h.game.disconnect(restored);assert.equal(room.players.get(oldId).peer,newer,'old close cannot disconnect new socket');
  h.game.disconnect(newer);h.advanceTime(30_001);h.tick();
  const late=h.peer();h.send(late,{type:'resume',code:room.code,token});assert.equal(late.last('error').code,'INVALID_SESSION');
  assert.equal(racer.retired,true);
});

test('server accepts bounded controls only, ignores client positions and stale sequences, and parks without reversing',()=>{
  assert.deepEqual(normalizeInput({steer:Infinity,throttle:9,brake:-2,automatic:false,handbrake:'yes'}),{steer:0,throttle:1,brake:0,automatic:true,handbrake:false,gearUp:false,gearDown:false});
  const h=harness(),{room,host}=h.create({mode:'cruise',track:'harbor',laps:1});h.send(host,{type:'start'});
  const racer=room.racers.get(host.playerId),start=racer.vehicle.x;
  h.send(host,{type:'input',seq:1,input:{throttle:0},state:{x:999999},progress:{finished:true}});h.tick();
  assert.ok(Math.abs(racer.vehicle.x-start)<1);assert.equal(racer.progress.finished,false);
  for(let n=2;n<62;n++){h.send(host,{type:'input',seq:n,input:{throttle:1}});h.tick();}
  assert.ok(racer.vehicle.speed>80);
  h.send(host,{type:'input',seq:2,input:{throttle:1,steer:1}});assert.equal(room.players.get(host.playerId).input.steer,0);
  for(let i=0;i<180;i++)h.tick();
  assert.ok(Math.abs(racer.vehicle.speed)<1,'stale throttle brakes to rest');assert.equal(racer.vehicle.reversing,false);
  assert.equal(racer.ack,61);
});

test('recovery retains the previous ordered checkpoint and adds server-side penalty exactly once per cooldown',()=>{
  const h=harness(),{room,host}=h.create(),guest=h.join(room);h.start(room,host,[guest]);
  const r=room.racers.get(host.playerId),path=room.world.racePath;
  let seq=0;
  while(r.progress.passed<12){h.send(host,{type:'input',seq:++seq,input:drivePath(r.vehicle,path)});h.tick();assert.ok(seq<1000);}
  const before={...r.progress};h.send(host,{type:'recover'});
  assert.equal(r.penalty,4);assert.equal(r.ack,seq);assert.equal(r.progress.passed,before.passed);assert.equal(r.progress.target,before.target);
  assert.equal(r.vehicle.x,path[before.lastGate].x);assert.equal(r.vehicle.y,path[before.lastGate].y);
  h.send(host,{type:'recover'});assert.equal(r.penalty,4);assert.equal(host.last('error').code,'RECOVERY_COOLDOWN');
  h.tick();assert.equal(r.progress.passed,before.passed);
});

test('two server-simulated humans complete every authored circuit with matching authoritative results',()=>{
  for(const track of ['harbor','ridge','airfield']){
    const h=harness(),{room,host}=h.create({mode:'race',track,laps:1}),guest=h.join(room,'Second','kestrel');h.start(room,host,[guest]);
    let seq=0;
    while(room.phase==='racing'&&seq<6000){
      seq++;
      for(const peer of [host,guest]){const r=room.racers.get(peer.playerId);if(r.finishedAt===null)h.send(peer,{type:'input',seq,input:drivePath(r.vehicle,room.world.racePath,{targetSpeed:260,laneOffset:peer===host?-18:18})});}
      h.tick();
    }
    assert.equal(room.phase,'results',`${track} completes under live server simulation`);
    const results=host.last('results').results;assert.equal(results.length,2);assert.ok(results.every(r=>r.finished),`${track} both finish`);
    assert.deepEqual(results,guest.last('results').results,'all humans receive the same positions and times');
    assert.ok(results[0].time<=results[1].time);assert.ok(results[0].time>10);
    for(const r of room.racers.values()){assert.equal(r.progress.laps,1);assert.ok(r.progress.passed>=room.world.racePath.length);}
  }
});

test('penalties determine finish order, unfinished racers time out, and host returns all drivers to lobby',()=>{
  const h=harness({finishSeconds:.1}),{room,host}=h.create(),guest=h.join(room);h.start(room,host,[guest]);
  const first=room.racers.get(host.playerId),second=room.racers.get(guest.playerId);
  first.finishedAt=22;first.penalty=4;first.progress.finished=true;second.finishedAt=24;second.progress.finished=true;h.tick();
  assert.equal(room.phase,'results');assert.equal(room.results[0].id,guest.playerId);assert.equal(room.results[1].time,26);
  h.send(guest,{type:'lobby'});assert.equal(guest.last('error').code,'HOST_ONLY');
  h.send(host,{type:'lobby'});assert.equal(room.phase,'lobby');assert.equal(room.racers.size,0);assert.equal(room.players.get(guest.playerId).ready,false);
  h.start(room,host,[guest]);const f=room.racers.get(host.playerId);f.finishedAt=room.elapsed;f.progress.finished=true;room.firstFinish=room.elapsed;
  for(let i=0;i<5;i++)h.tick();
  assert.equal(room.phase,'results');assert.equal(room.results[1].finished,false);assert.equal(room.results[1].reason,'Finish window expired');
});

test('cruise allows late friends, shares traffic and removes departing drivers without ending the session',()=>{
  const h=harness(),{room,host}=h.create({mode:'cruise',track:'harbor',laps:3});h.send(host,{type:'start'});
  assert.equal(room.phase,'racing');assert.equal(room.traffic.length,8);
  const guest=h.join(room);assert.ok(guest.last('welcome'));assert.equal(room.racers.size,2);
  assert.equal(guest.last('snapshot').track,'city');assert.equal(guest.last('snapshot').traffic.length,8);
  const guestId=guest.playerId;h.send(guest,{type:'leave'});h.tick();assert.equal(room.phase,'racing');assert.equal(room.racers.has(guestId),false);
});
