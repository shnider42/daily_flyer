import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {CoopRooms} from '../server/rooms.mjs';
import {createCoopServer,allowedOrigin} from '../server/index.mjs';
import {PROTOCOL,ACTOR_IDS,EMPTY_INPUT,cleanInput,newSecret,secretHash,verifySecret,RateLimit} from '../server/protocol.mjs';
import {SnapshotDeltaDecoder} from '../public/snapshot-delta.mjs';

class Peer {
  constructor(){this.messages=[];this.states=[];this.wire=[];this.bufferedAmount=0;this.decoder=new SnapshotDeltaDecoder();}
  send(packet){this.messages.push(structuredClone(packet));return true;}
  sendRaw(data){const packet=JSON.parse(data);this.wire.push(packet);const state=this.decoder.decode(packet);assert.ok(state,'sent snapshots share a valid baseline');this.states.push(state);return true;}
  close(code,reason){this.closed={code,reason};}
  get session(){return this.messages.find(packet=>packet.type==='joined')?.session;}
  get latest(){return this.states.at(-1);}
}
function setup({count=3,battleId='field:squad-spacing',...options}={}) {
  let time=100000;
  const rooms=new CoopRooms({now:()=>time,...options}),peers=Array.from({length:count},()=>new Peer()),host=peers[0];
  rooms.handle(host,{type:'create',protocol:PROTOCOL,name:'Host',battleId,difficulty:'standard'});
  const room=rooms.rooms.get(host.session.code);
  for(let index=1;index<count;index++)rooms.handle(peers[index],{type:'join',protocol:PROTOCOL,code:room.code,name:`Guest ${index}`});
  let sequence=0;
  const command=(peer,type,extra={})=>rooms.handle(peer,{type,id:`cmd-${++sequence}`,epoch:room.epoch,...extra});
  const step=(count=1)=>{for(let index=0;index<count;index++){time+=1000/30;rooms.step();}};
  const advance=ms=>{time+=ms;rooms.step();};
  const start=()=>{for(const peer of peers)command(peer,'ready',{ready:true});command(host,'start');assert.equal(room.status,'playing');};
  return {rooms,room,peers,host,guest:peers[1],command,step,advance,start};
}

test('three-player readiness, host permission and physical soldier ownership are enforced',()=>{
  const {rooms,room,peers,host,guest,command,start}=setup();
  assert.equal(room.players.length,3);assert.deepEqual(room.game.roster.map(actor=>actor.id),ACTOR_IDS);
  assert.equal(host.latest.room.capacity,3);assert.ok(host.latest.room.players.every(player=>!player.ready));
  command(host,'start');assert.equal(host.messages.at(-1).ok,false);
  command(guest,'configure',{battleId:'berlin-1945'});assert.equal(guest.messages.at(-1).ok,false);
  const fourth=new Peer();rooms.handle(fourth,{type:'join',protocol:PROTOCOL,code:room.code});
  assert.equal(fourth.messages.at(-1).code,'room-full');
  command(guest,'select_soldier',{actorId:'leader'});assert.equal(guest.messages.at(-1).ok,false);
  start();command(guest,'order',{order:'hold'});assert.equal(guest.messages.at(-1).ok,false);
  command(host,'order',{order:'hold'});assert.equal(host.messages.at(-1).ok,true);
  command(peers[2],'restart');assert.equal(peers[2].messages.at(-1).ok,false);
});

test('independent controls move assigned actors only; stale and old-epoch inputs stop',()=>{
  const {rooms,room,host,guest,start,step,advance}=setup();start();
  const [leader,second,third]=room.game.roster,before=room.game.roster.map(actor=>({x:actor.x,y:actor.y}));
  rooms.handle(host,{type:'input',seq:1,epoch:room.epoch,actorId:second.id,input:{moveX:100,health:9999}});
  rooms.handle(guest,{type:'input',seq:1,epoch:room.epoch,actorId:leader.id,input:{moveY:-1}});step(3);
  assert.ok(leader.x>before[0].x);assert.equal(leader.y,before[0].y);
  assert.equal(second.x,before[1].x);assert.ok(second.y<before[1].y);
  assert.equal(third.x,before[2].x);assert.equal(third.y,before[2].y);
  assert.equal(leader.health,100);
  const stopped={x:leader.x,y:leader.y};advance(600);assert.deepEqual({x:leader.x,y:leader.y},stopped);
  rooms.handle(host,{type:'input',seq:2,epoch:room.epoch-1,input:{moveY:1}});step();
  assert.deepEqual({x:leader.x,y:leader.y},stopped);assert.equal(room.players[0].seq,1);
});

test('one-shot actions latch through coalesced controls, cancel in menus and cannot be retried twice',()=>{
  const {rooms,room,host,start,step,command}=setup({count:1});start();
  const actor=room.game.roster[0],smokes=actor.smokes;actor.ammo=1;
  rooms.handle(host,{type:'input',seq:1,epoch:room.epoch,input:{smoke:true,reload:true}});
  rooms.handle(host,{type:'input',seq:2,epoch:room.epoch,input:{}});step();
  assert.equal(actor.smokes,smokes-1);assert.ok(actor.reload>0||actor.reloadTimer>0||actor.reloading>0);
  rooms.handle(host,{type:'input',seq:3,epoch:room.epoch,input:{smoke:true}});
  rooms.handle(host,{type:'input',seq:4,epoch:room.epoch,cancelActions:true,input:{}});step();
  assert.equal(actor.smokes,smokes-1);
  command(host,'restart');const epoch=room.epoch,id=host.messages.at(-1).id;
  rooms.handle(host,{type:'restart',id,epoch:epoch-1});assert.equal(room.epoch,epoch,'a command acknowledgement is idempotent');
});

test('menu cancellation preserves only sanitized crouch and cancels queued actions in the shared simulation',()=>{
  const {rooms,room,host,start,step,advance}=setup({count:1});start();
  const actor=room.game.roster[0],before={x:actor.x,y:actor.y,ammo:actor.ammo,smokes:actor.smokes};
  rooms.handle(host,{type:'input',seq:1,epoch:room.epoch,input:{smoke:true,reload:true,fire:true,moveX:1}});
  rooms.handle(host,{type:'input',seq:2,epoch:room.epoch,cancelActions:true,input:{
    crouch:true,moveX:1,moveY:-1,aimAngle:1,aimActive:true,fire:true,interact:true,sprint:true,reload:true,smoke:true,autoReload:true,
  }});
  assert.deepEqual(room.players[0].input,{...EMPTY_INPUT,crouch:true});
  assert.deepEqual(room.players[0].actions,{reload:false,smoke:false});step(3);
  assert.equal(actor.crouch,true);assert.equal(actor.sprinting,false);assert.equal(actor.reload,0);
  assert.deepEqual({x:actor.x,y:actor.y,ammo:actor.ammo,smokes:actor.smokes},before);
  rooms.handle(host,{type:'input',seq:3,epoch:room.epoch,cancelActions:true,input:{crouch:'true'}});step();
  assert.equal(actor.crouch,false,'string values cannot latch stance');
  rooms.handle(host,{type:'input',seq:4,epoch:room.epoch,cancelActions:true,input:{crouch:true}});step();
  assert.equal(actor.crouch,true);advance(600);assert.equal(actor.crouch,false,'server input timeout still releases posture if the socket stops sending');
});

test('reconnect credentials are hashed, preserve physical state and reserve a disconnected slot',()=>{
  const {rooms,room,host,guest,command,start,step}=setup({count:2});start();
  const session=guest.session,actor=room.game.roster[1];actor.health=53;actor.ammo=2;actor.x+=12;
  const position={x:actor.x,y:actor.y};rooms.disconnect(guest);
  assert.equal(room.players[1].token,undefined);assert.notEqual(room.players[1].tokenHash,session.token);
  command(host,'select_soldier',{actorId:'squad-0'});assert.equal(host.messages.at(-1).ok,false);
  const invalid=new Peer();rooms.handle(invalid,{type:'resume',protocol:PROTOCOL,...session,token:newSecret()});
  assert.equal(invalid.messages.at(-1).code,'invalid-session');
  const returned=new Peer();rooms.handle(returned,{type:'resume',protocol:PROTOCOL,...session});
  assert.equal(returned.session.playerId,session.playerId);assert.equal(returned.latest.actorId,'squad-0');
  assert.equal(actor.health,53);assert.equal(actor.ammo,2);assert.deepEqual({x:actor.x,y:actor.y},position);
  step();assert.equal(room.players[1].peer,returned);
});

test('AI fills empty slots, host ownership promotes and empty battles stop ticking',()=>{
  const {rooms,room,host,guest,start,step,advance}=setup({count:2,hostPromotionMs:100,graceMs:200});start();
  const physical=room.game.roster[0];rooms.disconnect(host);step();
  assert.equal(room.game.roster.find(actor=>actor.id==='leader'),physical);
  advance(110);assert.equal(room.hostId,guest.session.playerId);
  advance(210);assert.equal(room.players.length,1);assert.equal(room.game.roster.length,3);
  rooms.disconnect(guest);const time=room.game.time;step(10);assert.equal(room.game.time,time);
  advance(61000);assert.equal(rooms.rooms.size,0);
});

test('selection changes ownership without reviving, rearming or moving a physical actor',()=>{
  const {room,host,command,start}=setup({count:1});start();
  const actor=room.game.roster[2];actor.health=44;actor.ammo=1;
  const original={x:actor.x,y:actor.y};command(host,'select_soldier',{actorId:'squad-1'});
  assert.equal(host.messages.at(-1).ok,true);assert.equal(host.latest.actorId,'squad-1');
  assert.equal(actor.health,44);assert.equal(actor.ammo,1);assert.deepEqual({x:actor.x,y:actor.y},original);
  command(host,'order',{order:'hold'});assert.equal(host.messages.at(-1).ok,false,'hosting does not grant squad-leader orders');
  room.game.roster[1].health=0;command(host,'select_soldier',{actorId:'squad-0'});assert.equal(host.messages.at(-1).ok,false);
});

test('WWI first two missions retain their NPC command authority',()=>{
  for(const battleId of ['wire-1918','amiens-runner']) {
    const {room,host,command,start}=setup({count:1,battleId});
    start();assert.equal(room.game.commandAvailable,false);command(host,'order',{order:'hold'});
    assert.equal(host.messages.at(-1).ok,false);assert.equal(room.game.roster.length,3);
  }
});

test('backpressure does not advance snapshot baseline; events and mission results are shared once',()=>{
  const {rooms,room,host,guest,start,step}=setup({count:2});start();
  const baseline=host.deltaEncoder.sequence;host.bufferedAmount=100;step(6);assert.equal(host.deltaEncoder.sequence,baseline);
  host.bufferedAmount=0;rooms.snapshot(room);assert.ok(host.latest.state.world);assert.ok(host.deltaEncoder.sequence>baseline);
  const before=room.eventSequence;room.game.sound('explosion',.7,{sourceX:400,sourceY:500});rooms.snapshot(room);
  const sound=host.latest.events.find(event=>event.id===before+1);assert.equal(sound.type,'sound');assert.equal(sound.volume,.7);
  assert.deepEqual(sound,guest.latest.events.find(event=>event.id===sound.id));
  room.game.finish(true,'The section reached shelter.');rooms.snapshot(room);
  assert.equal(host.latest.room.status,'won');assert.equal(guest.latest.room.status,'won');assert.equal(host.latest.state.result.success,true);
  rooms.handle(host,{type:'resync'});assert.equal(host.wire.at(-1).baseSnapshotId,undefined);
});

test('sound event cursors advance only after successful sends and do not retransmit old sounds',()=>{
  const {rooms,room,host,start}=setup({count:1});start();
  rooms.snapshot(room);const cursor=host.eventCursor;
  host.bufferedAmount=1;room.game.sound('player-shot',.8,{sourceX:400,sourceY:500});rooms.snapshot(room);
  assert.equal(host.eventCursor,cursor);
  host.bufferedAmount=0;rooms.snapshot(room);assert.equal(host.latest.events.length,1);
  assert.equal(host.latest.events[0].name,'player-shot');assert.ok(host.eventCursor>cursor);
  rooms.snapshot(room);assert.deepEqual(host.latest.events,[]);
  rooms.handle(host,{type:'resync'});assert.deepEqual(host.latest.events,[]);
});

test('catalog validation and protocol reject client-created missions and unsafe input',()=>{
  const rooms=new CoopRooms(),peer=new Peer();
  rooms.handle(peer,{type:'create',protocol:PROTOCOL,battleId:'unlisted',mission:{enemyCount:1000000}});assert.equal(rooms.rooms.size,0);
  assert.equal(peer.messages.at(-1).code,'configuration');
  rooms.handle(peer,{type:'create',protocol:999});assert.equal(peer.messages.at(-1).code,'protocol');
  const input=cleanInput({moveX:Infinity,moveY:-999,aimAngle:NaN,aimActive:true,fire:'true',reload:true,smoke:true,health:999});
  assert.equal(input.moveX,0);assert.equal(input.moveY,-1);assert.equal(input.aimActive,false);assert.equal(input.fire,false);assert.equal(input.health,undefined);
  const token=newSecret();assert.equal(verifySecret(token,secretHash(token)),true);assert.equal(verifySecret(newSecret(),secretHash(token)),false);
  const rate=new RateLimit(1,2,0);assert.equal(rate.take(0),true);assert.equal(rate.take(0),true);assert.equal(rate.take(0),false);assert.equal(rate.take(1000),true);
});

test('a late join receives the authoritative destroyed bridge, casualties and objective state',()=>{
  const {rooms,room,host,start}=setup({count:1,battleId:'ardennes-1944'});start();
  for(const task of room.game.world.tasks.slice(0,3)) {
    Object.assign(room.game.player,{x:task.x,y:task.y});assert.equal(room.game.completeTask(task),true);
  }
  assert.equal(room.game.world.bridges.find(bridge=>bridge.id==='main-bridge').state,'destroyed');
  room.game.world.enemies=[];
  const casualty={id:'late-join-casualty',x:700,y:500,r:12,health:40,angle:.3,side:'enemy',nation:'american',down:false};
  room.game.world.enemies.push(casualty);room.game.world.obstacles=room.game.world.obstacles.filter(item=>!(item.x<710&&item.x+item.w>690&&item.y<510&&item.y+item.h>490));
  room.game.explode({x:700,y:500,radius:76});rooms.snapshot(room);
  const joined=new Peer();rooms.handle(joined,{type:'join',protocol:PROTOCOL,code:room.code,name:'Late arrival'});
  assert.equal(joined.latest.state.world.bridges.find(bridge=>bridge.id==='main-bridge').state,'destroyed');
  assert.equal(joined.latest.state.taskIndex,room.game.taskIndex);
  assert.deepEqual(joined.latest.state.effects.corpses,host.latest.state.effects.corpses);
  assert.ok(joined.latest.state.effects.corpses.length>0);
});

test('room codes in ordinary controls cannot move a soldier in another room',()=>{
  let time=100000;const rooms=new CoopRooms({now:()=>time}),a=new Peer(),b=new Peer();
  for(const peer of [a,b])rooms.handle(peer,{type:'create',protocol:PROTOCOL,battleId:'field:squad-spacing'});
  const first=rooms.rooms.get(a.session.code),second=rooms.rooms.get(b.session.code);
  for(const [peer,room] of [[a,first],[b,second]]) {
    rooms.handle(peer,{type:'ready',id:'ready',epoch:room.epoch,ready:true});
    rooms.handle(peer,{type:'start',id:'start',epoch:room.epoch});
  }
  const before={x:second.game.roster[0].x,y:second.game.roster[0].y};
  rooms.handle(a,{type:'input',seq:1,epoch:first.epoch,code:second.code,playerId:b.session.playerId,input:{moveX:1}});
  time+=34;rooms.step();
  assert.deepEqual({x:second.game.roster[0].x,y:second.game.roster[0].y},before);
  assert.ok(first.game.roster[0].x>before.x);
});

test('round identity changes on battle recreation, while join and assignment change only the input epoch',()=>{
  const {rooms,room,host,command,start}=setup({count:1});start();
  const roundId=room.roundId,epoch=room.epoch;
  const peer=new Peer();rooms.handle(peer,{type:'join',protocol:PROTOCOL,code:room.code});
  assert.equal(room.roundId,roundId);assert.ok(room.epoch>epoch);
  command(host,'select_soldier',{actorId:'squad-1'});assert.equal(room.roundId,roundId);
  assert.equal(host.latest.init.roundId,roundId);assert.equal(host.latest.room.roundId,roundId);
  command(host,'restart');assert.equal(room.roundId,roundId+1);assert.equal(host.latest.init.roundId,roundId+1);
});

test('a failing battle closes its own room while other simulations continue',()=>{
  const errors=[],rooms=new CoopRooms({onError:(error,room)=>errors.push({error,code:room.code})}),a=new Peer(),b=new Peer();
  for(const peer of [a,b])rooms.handle(peer,{type:'create',protocol:PROTOCOL,battleId:'field:squad-spacing'});
  const broken=rooms.rooms.get(a.session.code),healthy=rooms.rooms.get(b.session.code);
  for(const [peer,room] of [[a,broken],[b,healthy]]) {
    rooms.handle(peer,{type:'ready',epoch:room.epoch,ready:true});rooms.handle(peer,{type:'start',epoch:room.epoch});
  }
  broken.sim.step=()=>{throw Error('Controlled test failure');};
  rooms.step();assert.equal(rooms.rooms.has(broken.code),false);assert.equal(errors.length,1);
  assert.equal(errors[0].code,broken.code);assert.equal(a.closed.code,1011);
  assert.equal(healthy.tick,1);assert.equal(rooms.rooms.has(healthy.code),true);
});

async function connect(url,options) {
  const socket=new WebSocket(url,options),decoder=new SnapshotDeltaDecoder(),messages=[],waiters=[];
  socket.on('message',data=>{
    const raw=JSON.parse(data.toString()),packet=raw.type==='snapshot'?decoder.decode(raw):raw;
    assert.ok(packet,'real socket snapshots decode');messages.push(packet);
    for(const waiter of [...waiters])if(waiter.predicate(packet)){waiters.splice(waiters.indexOf(waiter),1);clearTimeout(waiter.timer);waiter.resolve(packet);}
  });
  await once(socket,'open');
  return {socket,messages,send:packet=>socket.send(JSON.stringify(packet)),
    wait(predicate){const previous=messages.find(predicate);if(previous)return Promise.resolve(previous);
      return new Promise((resolve,reject)=>{const waiter={predicate,resolve};waiter.timer=setTimeout(()=>{waiters.splice(waiters.indexOf(waiter),1);reject(Error('Expected socket packet did not arrive.'));},4000);waiters.push(waiter);});},
    get latest(){return messages.findLast(packet=>packet.type==='snapshot');}};
}

test('three real WebSocket clients share a battle with independent movement, shots and authenticated reconnect',{timeout:15000},async t=>{
  let time=100000;const app=await createCoopServer({port:0,host:'127.0.0.1',now:()=>time,autoTick:false,logger:null});
  t.after(()=>app.close());const url=`ws://127.0.0.1:${app.address.port}/ws`;
  const host=await connect(url),guest=await connect(url),third=await connect(url);
  host.send({type:'create',protocol:PROTOCOL,battleId:'field:squad-spacing',name:'Karl'});
  const joined=await host.wait(packet=>packet.type==='joined'),room=app.rooms.rooms.get(joined.session.code);
  guest.send({type:'join',protocol:PROTOCOL,code:room.code,name:'Jakob'});const guestSession=(await guest.wait(packet=>packet.type==='joined')).session;
  third.send({type:'join',protocol:PROTOCOL,code:room.code,name:'Ernst'});await third.wait(packet=>packet.type==='joined');
  let commandId=0;
  async function command(client,type,extra={}){const id=`real-${++commandId}`;client.send({type,id,epoch:room.epoch,...extra});return client.wait(packet=>packet.type==='result'&&packet.id===id);}
  for(const client of [host,guest,third])assert.equal((await command(client,'ready',{ready:true})).ok,true);
  assert.equal((await command(host,'start')).ok,true);
  const before=room.game.roster.map(actor=>({x:actor.x,y:actor.y,ammo:actor.ammo}));
  const epoch=room.epoch;
  host.send({type:'input',epoch,seq:1,actorId:'squad-0',input:{moveX:1,aimActive:true,aimAngle:0,fire:true}});
  guest.send({type:'input',epoch,seq:1,input:{moveY:-1}});third.send({type:'input',epoch,seq:1,input:{moveX:-1}});
  for(const [index,client] of [host,guest,third].entries()){client.send({type:'ping',sentAt:100+index});await client.wait(packet=>packet.type==='pong'&&packet.sentAt===100+index);}
  for(let tick=0;tick<6;tick++){time+=1000/30;app.rooms.step();}
  await Promise.all([host,guest,third].map(client=>client.wait(packet=>packet.type==='snapshot'&&packet.tick===6)));
  assert.ok(room.game.roster[0].x>before[0].x);assert.ok(room.game.roster[1].y<before[1].y);assert.ok(room.game.roster[2].x<before[2].x);
  assert.equal(room.game.roster[0].ammo,before[0].ammo-1);assert.equal(room.game.roster[1].ammo,before[1].ammo);
  assert.deepEqual(host.latest.state.roster,guest.latest.state.roster);assert.deepEqual(guest.latest.state.roster,third.latest.state.roster);
  assert.deepEqual([host.latest.actorId,guest.latest.actorId,third.latest.actorId],ACTOR_IDS);
  const preserved=room.game.roster[1];preserved.health=61;preserved.ammo=2;const point={x:preserved.x,y:preserved.y};
  guest.socket.close();await once(guest.socket,'close');
  const resumed=await connect(url);resumed.send({type:'resume',protocol:PROTOCOL,...guestSession});await resumed.wait(packet=>packet.type==='joined');
  await resumed.wait(packet=>packet.type==='snapshot');assert.equal(resumed.latest.actorId,'squad-0');
  assert.equal(preserved.health,61);assert.equal(preserved.ammo,2);assert.deepEqual({x:preserved.x,y:preserved.y},point);
  room.game.finish(true,'Shared extraction');app.rooms.snapshot(room);
  await Promise.all([host,resumed,third].map(client=>client.wait(packet=>packet.type==='snapshot'&&packet.room.status==='won')));
  for(const client of [host,resumed,third])assert.equal(client.latest.state.result.success,true);
});

test('HTTP health, origin rejection, binary payload and handshake deadline are enforced',{timeout:10000},async t=>{
  const app=await createCoopServer({port:0,host:'127.0.0.1',autoTick:false,handshakeTimeoutMs:80,logger:null});t.after(()=>app.close());
  const base=`http://127.0.0.1:${app.address.port}`,url=base.replace('http:','ws:')+'/ws';
  const health=await (await fetch(base+'/health')).json();assert.equal(health.service,'reckoning-coop');assert.equal(health.protocol,PROTOCOL);
  assert.equal(allowedOrigin('https://malicious.example','localhost',[]),false);
  const rejected=new WebSocket(url,{origin:'https://malicious.example'});const [error]=await once(rejected,'error');assert.match(error.message,/403/);
  const binary=await connect(url);binary.socket.send(Buffer.from([1,2,3]));const [binaryCode]=await once(binary.socket,'close');assert.equal(binaryCode,1003);
  const large=await connect(url);large.socket.send('x'.repeat(9000));const [largeCode]=await once(large.socket,'close');assert.equal(largeCode,1009);
  const idle=await connect(url);const [idleCode]=await once(idle.socket,'close');assert.equal(idleCode,4001);
});
