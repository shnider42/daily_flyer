import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../public/network.mjs';
import {FishingGame} from '../public/sim.mjs';
import {RODS,SPECIES,COMPETITIONS} from '../public/data.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const TOKEN='a'.repeat(64);
const RESUME_KEY='dfe.tight-lines.room.v1';

class MemoryStorage {
  constructor(){this.data=new Map();}
  getItem(key){return this.data.get(key)??null;}
  setItem(key,value){this.data.set(key,String(value));}
  removeItem(key){this.data.delete(key);}
}

class Clock {
  now=100000;nextId=1;timers=new Map();
  setTimeout=(fn,delay)=>{const id=this.nextId++;this.timers.set(id,{at:this.now+delay,fn});return id;};
  clearTimeout=id=>this.timers.delete(id);
  advance(milliseconds){
    const end=this.now+milliseconds;let ticks=0;
    while(true){
      const next=[...this.timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end)break;
      if(++ticks>10000)throw new Error('Timer loop did not settle.');
      this.now=next[1].at;this.timers.delete(next[0]);next[1].fn();
    }
    this.now=end;
  }
}

function environment(options={}){
  const sockets=[],clock=options.clock||new Clock(),storage=options.storage||new MemoryStorage();
  class Socket {
    constructor(url){this.url=url;this.readyState=0;this.listeners=new Map();this.messages=[];sockets.push(this);}
    addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);}
    emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn(event);}
    open(){this.readyState=1;this.emit('open');}
    send(raw){if(this.readyState!==1)throw new Error('Socket is closed.');this.messages.push({at:clock.now,...JSON.parse(raw)});}
    receive(packet){this.emit('message',{data:JSON.stringify(packet)});}
    close(code=1000){if(this.readyState===3)return;this.readyState=3;this.emit('close',{code});}
    lost(){this.close(1006);}
  }
  const game=new GameSession({serverUrl:'https://fish.example/game',WebSocketImpl:Socket,storage,now:()=>clock.now,setTimeoutFn:clock.setTimeout,clearTimeoutFn:clock.clearTimeout,connectTimeout:1000,...options});
  return{game,sockets,clock,storage};
}

function packet(overrides={}){
  const simulation=new FishingGame({save:{ownedRods:RODS.map(r=>r.id)},rng:()=>.27});
  return{
    type:'welcome',playerId:'angler-one',token:TOKEN,ack:-1,
    room:{code:'ABC234',hostId:'angler-one',locationId:'lake',maxPlayers:6,players:[{id:'angler-one',name:'Henri',color:'#efca83',connected:true,host:true,eligible:true}],competition:null,feed:[],revision:1},
    state:clone(simulation.state),save:simulation.serialize(),players:[],events:[],...overrides,
  };
}

async function enter(env,overrides={}){
  const joining=env.game.createRoom({name:'Henri',locationId:'lake'});
  const socket=env.sockets.at(-1);socket.open();socket.receive(packet(overrides));await joining;
  return socket;
}

function snapshot(env,overrides={}){
  return packet({type:'snapshot',state:clone(env.game.state),room:clone(env.game.room),players:clone(env.game.peers),...overrides});
}

function catchEntry(id='room/player/catch/1'){
  return{id,speciesId:SPECIES[0].id,weight:2.25,length:37,value:41,locationId:'lake',methodId:'spin',rodId:'creek-spin',baitId:'spinner',caughtAt:'2026-12-02T18:00:00.000Z'};
}

test('solo uses the existing simulation without creating a network connection',()=>{
  const env=environment({save:{credits:432}}),{game}=env;
  assert.equal(game.online,false);assert.equal(game.connected,false);assert.equal(game.connectionStatus,'solo');
  assert.equal(game.state,game.solo.state);assert.equal(game.save,game.solo.save);
  game.beginPrimary();game.step(.2);game.endPrimary();
  assert.equal(game.state.phase,'waiting');assert.ok(game.state.bobber);
  game.neutralControls();game.setSuspended(true);env.clock.advance(100000);
  assert.equal(env.sockets.length,0);assert.equal(env.clock.timers.size,0);assert.equal(game.serialize().credits,432);
});

test('create and join normalize names, codes, and the private WebSocket endpoint',async()=>{
  const env=environment({serverUrl:'https://user:secret@fish.example/nested?token=public#anchor'});
  const joining=env.game.createRoom({name:'  Henri\n  Boats   ',locationId:'river'});
  const socket=env.sockets[0];assert.equal(socket.url,'wss://fish.example/ws');socket.open();
  assert.deepEqual(socket.messages[0],{at:env.clock.now,type:'create',name:'Henri Boats',locationId:'river'});
  socket.receive(packet());await joining;
  assert.equal(env.game.connected,true);assert.equal(env.game.isHost,true);assert.equal(env.game.state.multiplayer.playerId,'angler-one');
  assert.equal(env.game.canResume,true);assert.deepEqual(env.game.resumeInfo,{code:'ABC234',name:'Henri Boats'});
  const stored=JSON.parse(env.storage.getItem(RESUME_KEY));assert.equal(stored.token,TOKEN);
  assert.equal(JSON.stringify(env.game.serialize()).includes(TOKEN),false);
  assert.equal(JSON.stringify(env.game.room).includes(TOKEN),false);
  env.game.leaveRoom();
  const next=env.game.joinRoom({name:'Guest',code:' abc-234 '});const other=env.sockets[1];other.open();
  assert.equal(other.messages[0].code,'ABC234');assert.equal(other.messages[0].type,'join');
  other.receive(packet({playerId:'guest'}));await next;
});

test('invalid room requests reject without opening a socket',async()=>{
  const {game,sockets}=environment();
  await assert.rejects(game.joinRoom({code:'ABC'}),/six-character/);
  await assert.rejects(game.createRoom({locationId:'missing'}),/known fishing water/);
  await assert.rejects(game.resumeRoom(),/expired/);
  assert.equal(sockets.length,0);assert.equal(game.online,false);
});

test('missing WebSocket support and handshake timeouts reject cleanly',async()=>{
  const missing=environment({WebSocketImpl:null});
  await assert.rejects(missing.game.createRoom(),/support online/);assert.equal(missing.game.online,false);
  const env=environment(),joining=env.game.createRoom();const rejection=assert.rejects(joining,/did not answer/);
  env.sockets[0].open();env.clock.advance(1000);await rejection;
  assert.equal(env.game.online,false);assert.equal(env.game.connectionStatus,'error');assert.equal(env.sockets[0].readyState,3);
  env.clock.advance(10000);assert.equal(env.sockets.length,1);assert.equal(env.clock.timers.size,0);
});

test('server join errors are actionable and never create a replacement room',async()=>{
  const env=environment(),joining=env.game.joinRoom({code:'ABC234'}),rejection=assert.rejects(joining,error=>error.code==='ROOM_FULL'&&/six anglers/.test(error.message));
  env.sockets[0].open();env.sockets[0].receive({type:'error',code:'ROOM_FULL',message:'This room already has six anglers.'});await rejection;
  env.clock.advance(10000);assert.equal(env.sockets.length,1);assert.equal(env.game.online,false);
  assert.deepEqual(env.sockets[0].messages.map(m=>m.type),['join']);
});

test('rapid movement and sliders coalesce to 20Hz while action edges remain ordered',async()=>{
  const env=environment(),socket=await enter(env);socket.messages=[];
  env.game.aimDirection(3,4);env.game.setMove(9,12);env.game.beginPrimary();env.game.endPrimary();env.game.technique();
  assert.equal(socket.messages.length,0);
  for(let i=1;i<=200;i++){
    env.game.setMove(i,200-i);env.game.setDrag(.2+i/1000);env.clock.advance(5);env.game.step(.005);
  }
  const inputs=socket.messages.filter(m=>m.type==='input'),actions=socket.messages.filter(m=>m.type==='action');
  assert.equal(inputs.length,20);assert.equal(actions.filter(m=>m.action==='setDrag').length,20);
  assert.deepEqual(actions.filter(m=>m.action!=='setDrag').map(m=>m.action),['beginPrimary','endPrimary','technique']);
  assert.equal(actions.find(m=>m.action==='endPrimary').cancelled,false);
  assert.ok(inputs.every((m,i)=>Math.hypot(m.moveX,m.moveY)<=1.000001&&(!i||m.at-inputs[i-1].at>=50)));
  assert.equal(inputs[0].aimX,.6);assert.equal(inputs[0].aimY,.8);
  assert.equal(socket.messages[0].type,'input');assert.equal(actions.at(-1).value,.4);
});

test('opening a menu clears unsent cast edges but preserves selected tackle',async()=>{
  const env=environment(),socket=await enter(env);socket.messages=[];
  const upgrade=RODS.find(r=>!r.starter&&r.methodId===env.game.state.methodId);
  assert.equal(env.game.equipRod(upgrade.id),true);env.game.beginPrimary();env.game.technique();env.game.setMove(1,0);
  env.game.neutralControls();env.clock.advance(50);env.game.step(.05);
  assert.deepEqual(socket.messages.filter(m=>m.type==='action').map(m=>m.action),['neutral','equipRod']);
  assert.equal(socket.messages.find(m=>m.type==='input').moveX,0);
  assert.equal(env.game.endPrimary(),false);
});

test('cancelled casts are neutral immediately and are never replayed later',async()=>{
  const env=environment(),socket=await enter(env);socket.messages=[];
  env.game.beginPrimary();env.game.endPrimary(true);env.clock.advance(500);env.game.step(.05);
  assert.equal(socket.messages.filter(m=>m.type==='action').length,1);
  assert.equal(socket.messages.find(m=>m.type==='action').action,'neutral');
});

test('server snapshots own fish physics, preserve state identity, and smoothly place other anglers',async()=>{
  const env=environment(),base=packet(),peer={id:'angler-two',name:'River',color:'#81d4d6',connected:true,locationId:'lake',player:{x:300,y:400,angle:3.1,boat:false},phase:'waiting',bobber:{x:450,y:380},fish:null,castTarget:{x:450,y:380},castPower:.5,tension:.2,rodId:'creek-spin',methodId:'spin'};
  const socket=await enter(env,{players:[peer]});const stableState=env.game.state;
  const nextState={...clone(stableState),phase:'fighting',elapsed:13,tension:.52,fish:{x:500,y:350,energy:.8},bobber:{x:500,y:350},player:{...stableState.player,x:stableState.player.x+60}};
  const moved={...clone(peer),player:{...peer.player,x:360,angle:-3.1},bobber:{x:510,y:380}};
  socket.receive(snapshot(env,{state:nextState,players:[moved,{...peer,id:env.game.playerId}]}));
  assert.equal(env.game.state,stableState);assert.equal(env.game.peers.length,1);assert.equal(env.game.state.peers,env.game.peers);
  assert.equal(env.game.peers[0].player.x,300);assert.equal(env.game.state.player.x,base.state.player.x);
  env.game.step(.05);
  assert.ok(env.game.peers[0].player.x>300&&env.game.peers[0].player.x<360);
  assert.ok(env.game.peers[0].bobber.x>450&&env.game.peers[0].bobber.x<510);
  assert.ok(env.game.peers[0].player.angle>3.1);
  assert.equal(env.game.state.elapsed,13);assert.equal(env.game.state.tension,.52);assert.equal(env.game.state.fish.energy,.8);
});

test('room travel accepts the server spawn angle and discards old input',async()=>{
  const env=environment(),socket=await enter(env);env.game.aimDirection(-1,0);env.game.setMove(1,0);env.game.beginPrimary();
  const river=new FishingGame({save:{locationId:'river'}});
  socket.receive(snapshot(env,{state:clone(river.state),room:{...env.game.room,locationId:'river'}}));
  assert.equal(env.game.state.player.angle,river.state.player.angle);
  env.clock.advance(50);env.game.step(.05);
  const last=socket.messages.filter(m=>m.type==='input').at(-1);
  assert.equal(last.moveX,0);assert.equal(last.aimX,Math.cos(river.state.player.angle));
  assert.equal(socket.messages.some(m=>m.action==='beginPrimary'),false);
});

test('online catches merge once into lifetime progress without granting room tackle to solo',async()=>{
  const env=environment({save:{credits:700,locationId:'river',settings:{sound:false}}}),soloBefore=env.game.serialize();
  const caught=catchEntry(),catchEvent={id:'room/player/event/1',type:'catch',message:'A catch!',catch:caught};
  const initial=packet();initial.state.phase='landed';initial.state.lastCatch=caught;initial.save.journal=[caught];initial.events=[catchEvent];
  const socket=await enter(env,initial),stableCatch=env.game.state.lastCatch;
  assert.equal(env.game.save.credits,741);assert.equal(env.game.save.totalCaught,1);assert.equal(env.game.save.totalWeight,2.25);
  assert.equal(env.game.save.records[caught.speciesId].count,1);assert.equal(env.game.save.ownedRods.length,RODS.length);
  const persisted=env.game.serialize();assert.deepEqual(persisted.ownedRods,soloBefore.ownedRods);assert.deepEqual(persisted.setups,soloBefore.setups);assert.equal(persisted.locationId,'river');
  assert.equal(persisted.settings.sound,false);assert.equal(persisted.journal.length,1);
  env.game.drainEvents();socket.receive(snapshot(env,{events:[catchEvent],save:initial.save}));
  assert.equal(env.game.state.lastCatch,stableCatch);assert.equal(env.game.save.credits,741);assert.equal(env.game.save.totalCaught,1);assert.equal(env.game.drainEvents().length,0);
  env.game.leaveRoom();assert.equal(env.game.state.locationId,'river');assert.deepEqual(env.game.save.ownedRods,soloBefore.ownedRods);
});

test('catch release closes immediately, survives menu neutral, and ignores stale landed snapshots',async()=>{
  const env=environment(),caught=catchEntry(),initial=packet();initial.state.phase='landed';initial.state.lastCatch=caught;
  const socket=await enter(env,initial);socket.messages=[];
  assert.equal(env.game.releaseCatch(),true);assert.equal(env.game.state.phase,'ready');assert.equal(env.game.save.totalReleased,1);
  env.game.neutralControls();env.clock.advance(50);env.game.step(.05);
  assert.ok(socket.messages.some(m=>m.action==='releaseCatch'));
  socket.receive(snapshot(env,{state:initial.state}));assert.equal(env.game.state.phase,'ready');assert.equal(env.game.releaseCatch(),false);assert.equal(env.game.save.totalReleased,1);
});

test('catch and tournament receipts deduplicate after a page reload',async()=>{
  const env=environment({save:{credits:1000}}),socket=await enter(env),caught=catchEntry();
  const eventId=COMPETITIONS[0].id,events=[{id:'room/p/e/1',type:'catch',catch:caught,message:'Caught.'},{id:'room/p/e/2',type:'competition-end',reward:180,message:'First place.',competition:{id:eventId,rank:1,score:2.25,prize:180,status:'finished',simulated:false}}];
  socket.receive(snapshot(env,{events,save:{...packet().save,journal:[caught]}}));
  assert.equal(env.game.save.credits,1221);assert.equal(env.game.save.competitionBests[eventId].completed,1);
  assert.equal(env.game.drainEvents().filter(e=>e.type==='competition-end').length,1);
  const saved=env.game.serialize(),reloaded=environment({save:saved,storage:env.storage,clock:env.clock});
  assert.equal(reloaded.game.canResume,true);assert.equal(reloaded.sockets.length,0);
  const resuming=reloaded.game.resumeRoom(),resumedSocket=reloaded.sockets[0];resumedSocket.open();
  assert.deepEqual({...resumedSocket.messages[0],at:undefined},{type:'resume',code:'ABC234',playerId:'angler-one',token:TOKEN,at:undefined});
  resumedSocket.receive(packet({events,save:{...packet().save,journal:[caught]}}));await resuming;
  assert.equal(reloaded.game.save.credits,1221);assert.equal(reloaded.game.save.totalCaught,1);assert.equal(reloaded.game.save.competitionBests[eventId].completed,1);
  assert.equal(reloaded.game.drainEvents().some(e=>['catch','competition-end'].includes(e.type)),false);
});

test('reconnect preserves the authenticated seat and clears held or queued attacks',async()=>{
  const env=environment(),first=await enter(env);env.game.setMove(1,0);env.game.beginPrimary();env.game.technique();
  first.lost();assert.equal(env.game.connected,false);assert.equal(env.game.online,true);assert.equal(env.game.connectionStatus,'reconnecting');
  env.clock.advance(499);assert.equal(env.sockets.length,1);env.clock.advance(1);
  const next=env.sockets[1];next.open();assert.equal(next.messages[0].type,'resume');assert.equal(next.messages[0].token,TOKEN);assert.equal(next.messages[0].playerId,'angler-one');
  next.receive(packet());assert.equal(env.game.connected,true);assert.equal(env.game.playerId,'angler-one');
  env.clock.advance(300);env.game.step(.05);
  assert.ok(next.messages.filter(m=>m.type==='input').every(m=>m.moveX===0&&m.moveY===0));
  assert.equal(next.messages.some(m=>['beginPrimary','endPrimary','technique'].includes(m.action)),false);
  first.receive(packet({playerId:'stale-other-player'}));assert.equal(env.game.playerId,'angler-one');
});

test('leaving cancels connection attempts, drops the token, and stops all room traffic',async()=>{
  const env=environment(),socket=await enter(env);socket.lost();env.game.leaveRoom();env.clock.advance(180000);
  assert.equal(env.game.online,false);assert.equal(env.game.canResume,false);assert.equal(env.storage.getItem(RESUME_KEY),null);assert.equal(env.sockets.length,1);assert.equal(env.clock.timers.size,0);
  const pendingEnv=environment(),joining=pendingEnv.game.createRoom(),rejection=assert.rejects(joining,/cancelled/);
  pendingEnv.game.leaveRoom();await rejection;pendingEnv.sockets[0].open();pendingEnv.clock.advance(5000);
  assert.equal(pendingEnv.sockets[0].messages.length,0);assert.equal(pendingEnv.game.online,false);
});

test('expired or superseded sessions stop retrying and preserve caught progress',async()=>{
  const env=environment({save:{credits:555}}),socket=await enter(env);socket.lost();env.clock.advance(500);
  env.sockets[1].open();env.sockets[1].receive({type:'error',code:'SESSION_EXPIRED',message:'Your previous fishing session has ended.'});
  await Promise.resolve();env.clock.advance(180000);
  assert.equal(env.game.online,false);assert.equal(env.game.connectionStatus,'expired');assert.equal(env.game.canResume,false);assert.equal(env.sockets.length,2);assert.equal(env.game.save.credits,555);
  const elsewhere=environment(),other=await enter(elsewhere);other.close(4001);elsewhere.clock.advance(10000);
  assert.equal(elsewhere.game.connectionStatus,'expired');assert.equal(elsewhere.sockets.length,1);
});

test('backgrounding neutralizes immediately then disconnects without keeping the server awake',async()=>{
  const env=environment({backgroundGrace:500}),socket=await enter(env);socket.messages=[];env.game.beginPrimary();env.game.setMove(1,0);
  env.game.setSuspended(true);assert.equal(socket.messages[0].action,'neutral');assert.equal(env.game.beginPrimary(),false);
  env.clock.advance(500);assert.equal(socket.readyState,3);assert.equal(env.game.connectionStatus,'background');
  env.clock.advance(30000);assert.equal(env.sockets.length,1);assert.equal(env.clock.timers.size,0);
  env.game.setSuspended(false);env.clock.advance(500);assert.equal(env.sockets.length,2);env.sockets[1].open();env.sockets[1].receive(packet());
  assert.equal(env.game.connected,true);assert.equal(env.sockets[1].messages.some(m=>m.action==='beginPrimary'),false);
});

test('a saved seat is specific to its server and stops being resumable after grace',async()=>{
  const env=environment();await enter(env);
  assert.equal(environment({storage:env.storage,clock:env.clock,serverUrl:'https://different.example'}).game.canResume,false);
  env.clock.now+=90001;
  const later=environment({storage:env.storage,clock:env.clock});assert.equal(later.game.canResume,false);await assert.rejects(later.game.resumeRoom(),/expired/);
});

test('host checks and standings use actual connected room players',async()=>{
  const env=environment(),initial=packet(),competitionId=COMPETITIONS[0].id;
  const socket=await enter(env,initial);assert.equal(env.game.startCompetition(competitionId),false);
  initial.room.players.push({id:'angler-two',name:'River',connected:true});
  const comp={id:competitionId,status:'active',simulated:false,standings:[{id:'angler-two',name:'River',score:4,rank:1},{id:'angler-one',name:'Henri',score:2,rank:2}]};
  socket.receive(snapshot(env,{room:{...initial.room,hostId:'angler-two',competition:comp},state:{...env.game.state,competition:comp}}));
  assert.equal(env.game.isHost,false);assert.equal(env.game.travel('river'),false);assert.equal(env.game.endCompetition(),false);
  const standings=env.game.getCompetitionStandings();assert.equal(standings.length,2);assert.equal(standings[0].player,false);assert.equal(standings[1].player,true);assert.ok(standings.every(row=>!row.simulated));
  assert.ok(env.game.drainEvents().filter(e=>e.type==='blocked').length>=3);
});
