import test from 'node:test';
import assert from 'node:assert/strict';
import {OnlineClient,ONLINE_SESSION_KEY} from '../public/online-client.mjs';

class Clock {
  constructor(){this.time=1000;this.next=1;this.timers=new Map();}
  now=()=>this.time;
  set=(callback,delay)=>{const id=this.next++;this.timers.set(id,{at:this.time+delay,callback});return id;};
  clear=id=>this.timers.delete(id);
  tick(ms){const end=this.time+ms;for(let i=0;i<10000;i++){const due=[...this.timers.entries()].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];if(!due){this.time=end;return;}this.time=due[1].at;this.timers.delete(due[0]);due[1].callback();}throw new Error('Timer loop');}
}
const session={id:'driver-one',code:'ABC234',token:'test-resume-token-0000000000000001'};
const room={code:'ABC234',hostId:'driver-one',phase:'lobby',options:{mode:'race',track:'harbor',laps:3},players:[{id:'driver-one',name:'Driver',car:'metro',ready:true,connected:true}],roundId:null};
function harness(extra={}){
  const clock=new Clock(),sockets=[],values=new Map(),events={room:[],snapshot:[],status:[],error:[],results:[],session:[]};
  class Socket {
    constructor(url){this.url=url;this.readyState=0;this.sent=[];this.bufferedAmount=0;sockets.push(this);}
    send(text){if(this.readyState!==1)throw new Error('closed');this.sent.push(JSON.parse(text));}
    close(code=1000){this.readyState=3;this.closeCode=code;}
    open(){this.readyState=1;this.onopen?.({});}
    message(value){this.onmessage?.({data:typeof value==='string'?value:JSON.stringify(value)});}
    fail(code=1006){this.readyState=3;this.onclose?.({code});}
  }
  const storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  if(extra.savedSession)values.set(ONLINE_SESSION_KEY,JSON.stringify(extra.savedSession));
  const client=new OnlineClient({url:'wss://northline.test/ws',WebSocketImpl:Socket,storage,now:clock.now,setTimeoutFn:clock.set,clearTimeoutFn:clock.clear,
    ...Object.fromEntries(Object.keys(events).map(key=>[`on${key[0].toUpperCase()}${key.slice(1)}`,value=>events[key].push(value)])),...extra});
  const connect=()=>{client.create({name:'Test Driver',car:'metro'});const socket=sockets.at(-1);socket.open();socket.message({type:'welcome',...session});socket.message({type:'room',room});return socket;};
  return{client,clock,sockets,events,storage,values,connect};
}

test('construction is offline and a stored per-tab room resumes only on explicit request',()=>{
  const h=harness({savedSession:session});
  assert.equal(h.sockets.length,0);assert.equal(h.clock.timers.size,0);assert.deepEqual(h.client.session,session);
  assert.equal(h.events.status.length,0,'constructor callbacks must not access uninitialized app bindings');
  h.client.resume();assert.equal(h.sockets.length,1);assert.equal(h.client.connected,false);
  const s=h.sockets[0];assert.equal(s.url,'wss://northline.test/ws');assert.ok(!s.url.includes(session.token));s.open();
  assert.deepEqual(s.sent[0],{type:'resume',code:session.code,token:session.token});
  s.message({type:'welcome',...session});s.message({type:'room',room});assert.equal(h.client.connected,true);
  h.client.resume();assert.equal(h.sockets.length,1,'already-connected resume must not leave its room');h.client.leave();
});

test('create and room controls send only normalized user choices, never authority fields',()=>{
  const h=harness();h.client.create({name:'  Test\n Driver <abc> xyz ',car:'hack',color:'url(attack)',options:{mode:'bad',track:'injected',laps:999}});
  const s=h.sockets[0];s.open();
  assert.deepEqual(s.sent[0],{type:'create',name:'Test Driver <abc> ',car:'metro',options:{mode:'race',track:'harbor',laps:3}});
  s.message({type:'welcome',...session});s.message({type:'room',room});
  h.client.configure({mode:'cruise',track:'ridge',laps:'5'});h.client.selectCar({car:'aurora',color:'#AABBcc'});h.client.ready(true);h.client.start();h.client.returnLobby();h.client.recover();
  assert.deepEqual(s.sent.filter(x=>!['create','ping'].includes(x.type)),[
    {type:'configure',options:{mode:'cruise',track:'ridge',laps:5}},
    {type:'car',car:'aurora',color:'#AABBcc'}, {type:'ready',ready:true},{type:'start'},{type:'lobby'},{type:'recover'}
  ]);h.client.leave();
});

test('bad room codes do not start a socket and valid codes normalize casing',()=>{
  const h=harness();assert.equal(h.client.join({code:'a!'}),false);assert.equal(h.sockets.length,0);assert.equal(h.events.error.at(-1).code,'INVALID_CODE');
  assert.equal(h.client.join({code:' abc234 ',name:'Guest',car:'sprite'}),true);h.sockets[0].open();assert.deepEqual(h.sockets[0].sent[0],{type:'join',code:'ABC234',name:'Guest',car:'sprite'});h.client.leave();
});

test('inputs are finite and bounded; throttle updates are capped, but parking and release send immediately',()=>{
  const h=harness(),s=h.connect();
  assert.equal(h.client.sendInput({steer:99,throttle:9,brake:NaN,handbrake:false,automatic:false,x:9999}),1);
  assert.deepEqual(s.sent.at(-1),{type:'input',seq:1,input:{steer:1,throttle:1,brake:0,handbrake:false,automatic:true,gearUp:false,gearDown:false}});
  h.clock.tick(10);assert.equal(h.client.sendInput({throttle:1,steer:-1}),null);
  assert.equal(h.client.sendInput({handbrake:true}),2,'pause must send parking immediately');
  assert.equal(h.client.sendInput({}),3,'release must not be held until the next clock tick');
  assert.equal(h.client.sendInput({}),null);h.clock.tick(34);assert.equal(h.client.sendInput({steer:Infinity,throttle:-5,brake:3,handbrake:'yes'}),4);
  assert.deepEqual(s.sent.at(-1).input,{steer:0,throttle:0,brake:1,handbrake:false,automatic:true,gearUp:false,gearDown:false});
  s.bufferedAmount=65537;h.clock.tick(34);assert.equal(h.client.sendInput({throttle:1}),null);h.client.leave();
});

test('a resumed snapshot advances sequence before its callback can submit more controls',()=>{
  let client,insideSeq;
  const h=harness({savedSession:session,onSnapshot:()=>{insideSeq=client.sendInput({throttle:1});}});client=h.client;
  client.resume();const s=h.sockets[0];s.open();s.message({type:'welcome',...session});s.message({type:'room',room});
  s.message({type:'snapshot',cars:[{id:session.id,ack:241}],roundId:'round-a'});assert.equal(insideSeq,242);
  h.client.leave();
});

test('a lost active socket reconnects with a private token, retains the room, and does not replay held gas',()=>{
  const h=harness(),s=h.connect();h.client.sendInput({throttle:1});s.fail();
  assert.equal(h.client.connected,false);assert.equal(h.client.status.state,'reconnecting');assert.deepEqual(h.client.room,room,'room should remain available while the app shows reconnect status');
  h.clock.tick(500);const resumed=h.sockets.at(-1);assert.notEqual(resumed,s);resumed.open();
  assert.deepEqual(resumed.sent,[{type:'resume',code:session.code,token:session.token}]);
  resumed.message({type:'welcome',...session});resumed.message({type:'room',room});assert.equal(h.client.connected,true);
  assert.equal(resumed.sent.filter(p=>p.type==='input').length,0,'a previously-held input must not be resurrected after reconnect');
  h.client.leave();assert.equal(h.values.has(ONLINE_SESSION_KEY),false);
});

test('cancel stops cold-start retries and stale socket callbacks cannot create a room',()=>{
  const h=harness();h.client.create({name:'Driver'});const s=h.sockets[0],lateOpen=s.onopen,lateMessage=s.onmessage;
  s.fail();assert.ok(h.clock.timers.size>0);h.client.leave();assert.equal(h.clock.timers.size,0);
  s.readyState=1;lateOpen({});lateMessage({data:JSON.stringify({type:'welcome',...session})});h.clock.tick(120000);
  assert.equal(h.sockets.length,1);assert.equal(h.client.connected,false);assert.equal(h.client.session,null);assert.equal(h.client.status.state,'disconnected');
});

test('initial connection retries are bounded and explain an unwoken service',()=>{
  const h=harness({retryWindowMs:4000,connectTimeoutMs:500});h.client.create({});
  h.clock.tick(4001);assert.equal(h.client.status.state,'error');assert.equal(h.events.error.at(-1).code,'CONNECTION_TIMEOUT');assert.match(h.events.error.at(-1).message,/wake up/);
  const attempts=h.sockets.length;assert.ok(attempts>1);assert.equal(h.clock.timers.size,0);h.clock.tick(20000);assert.equal(h.sockets.length,attempts);
});

test('terminal room errors and session takeover clear the token and do not reconnect',()=>{
  for(const kind of ['missing','takeover']){
    const h=harness(),s=h.connect();
    if(kind==='missing')s.message({type:'error',code:'SESSION_EXPIRED',message:'Room expired. Create another room.',recoverable:false});
    else s.fail(4001);
    assert.equal(h.client.status.state,'error');assert.equal(h.client.connected,false);assert.equal(h.client.session,null);assert.equal(h.client.room,null);assert.equal(h.values.size,0);
    assert.equal(h.clock.timers.size,0);h.clock.tick(30000);assert.equal(h.sockets.length,1);
  }
});

test('recoverable server errors leave the room alive and malformed messages do not crash it',()=>{
  const h=harness(),s=h.connect();
  for(const packet of ['invalid JSON','null','[]','{"type":"snapshot"}','{"type":"results"}'])s.message(packet);
  s.message({type:'error',code:'NOT_READY',message:'Wait for everyone to be ready.',recoverable:true});
  assert.equal(h.client.connected,true);assert.equal(h.client.room.code,room.code);assert.equal(h.events.error.at(-1).code,'NOT_READY');
  s.message({type:'results',roundId:'r1',results:[{id:session.id,position:1,finished:true,time:63.2}]});assert.equal(h.events.results[0].roundId,'r1');
  h.client.leave();
});

test('ping measures round-trip latency and a silent connection becomes a reconnect',()=>{
  const h=harness({heartbeatMs:1000,staleConnectionMs:2500}),s=h.connect();
  const ping=s.sent.find(p=>p.type==='ping');h.clock.tick(73);s.message({type:'pong',sent:ping.sent});assert.equal(h.client.ping,73);
  h.clock.tick(3000);assert.equal(h.client.connected,false);assert.equal(h.client.status.state,'reconnecting');h.client.leave();assert.equal(h.clock.timers.size,0);
});

test('blocked session storage and throwing view callbacks cannot break the room lifecycle',()=>{
  const h=harness({storage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}},onRoom(){throw Error('view bug');},onSession(){throw Error('view bug');},onStatus(){throw Error('view bug');}});
  const s=h.connect();assert.equal(h.client.connected,true);s.fail();h.clock.tick(500);assert.equal(h.sockets.length,2);h.client.leave();assert.equal(h.clock.timers.size,0);assert.equal(h.client.connected,false);
});
