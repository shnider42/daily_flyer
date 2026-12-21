import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { attachRooms } from '../rooms.mjs';
import { Network, packState, readState } from '../public/net.js';
import { createWorld } from '../public/world.js';
import { createRider, step } from '../public/physics.js';

async function until(check, label='condition',timeout=2500) {
  const start=Date.now();
  while (!check()) {
    if (Date.now()-start>timeout) assert.fail('Timed out waiting for '+label);
    await sleep(12);
  }
}
async function setup(t,mode='free',track=0) {
  let now=Date.now();
  const server=createServer();
  const wss=attachRooms(server,{clock:()=>now});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='ws://127.0.0.1:'+server.address().port+'/ws';
  const riders=[];
  const world=createWorld(track);
  function make() {
    const log=[];
    const n=new Network((event,data)=>log.push({event,data}),url);
    riders.push(n);
    n.events=event=>log.filter(e=>e.event===event).map(e=>e.data);
    n.enter=async code=>{
      n.join({name:'Jesse',color:'#23ff32',code});
      await until(()=>n.room,'join');
      return n;
    };
    return n;
  }
  t.after(async()=>{
    for (const n of riders) n.leave();
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    await new Promise(resolve=>server.close(resolve));
  });
  const host=make();
  host.create({name:'Rider 1',color:'#f5ae01',mode,track});
  await until(()=>host.room,'host');
  return {host,code:host.room.code,world,make,wss,url,advance:ms=>now+=ms};
}

test('Six simultaneous seats, no cross-room traffic, shared start and host transfer',async t=>{
  const {host,code,make,world,advance}=await setup(t);
  assert.match(code,/^[A-Z2-9]{5}$/);
  const guests=await Promise.all(Array.from({length:5},()=>make().enter(' '+code.toLowerCase()+' ')));
  await until(()=>host.room.players.length===6);
  assert.equal(new Set(host.room.players.map(p=>p.slot)).size,6);
  const overflow=make();
  overflow.join({code,name:'Over'});
  await until(()=>overflow.events('error').length===1);
  assert.match(overflow.events('error')[0],/six/);
  const other=make();
  other.create({name:'Other',mode:'race'});
  await until(()=>other.room);
  guests[0].start();
  await until(()=>guests[0].events('error').length);
  assert.equal(host.room.phase,'lobby');
  host.start();
  await until(()=>guests.every(g=>g.room.phase==='playing'));
  assert.ok(guests.every(g=>g.room.startAt===host.room.startAt));
  assert.ok(host.elapsed<0);
  assert.equal(other.room.phase,'lobby');
  advance(3200);
  for (const n of [host,...guests]) n.send(createRider(world,n.me.slot));
  await until(()=>guests.every(g=>host.remote(g.id) && g.remote(host.id)));
  for (const g of guests) assert.equal(host.remote(g.id).x,createRider(world,g.me.slot).x);
  assert.equal(other.remote(host.id),null);
  const next=guests.find(g=>g.me.slot===1);
  host.leave();
  await until(()=>next.room.host===next.id,'transfer');
  next.lobby();
  await until(()=>guests.every(g=>g.room.phase==='lobby'));
  next.start();
  await until(()=>guests.every(g=>g.events('start').length===2));
});

test('A dropped socket resumes the same rider without a second start; invalid secret rejected',async t=>{
  const {host,code,make,wss,url}=await setup(t);
  const guest=await make().enter(code);
  host.start();
  await until(()=>guest.events('start').length);
  const id=host.id;
  const bad=new WebSocket(url);
  const reply=once(bad,'message');
  await once(bad,'open');
  bad.send(JSON.stringify({type:'resume',code,id,secret:'not-the-secret'}));
  assert.equal(JSON.parse((await reply)[0]).fatal,true);
  [...wss.clients][0].terminate();
  await until(()=>guest.room.players.some(p=>!p.online));
  await until(()=>host.status==='online' && guest.room.players.every(p=>p.online),'resume');
  assert.equal(host.id,id);
  assert.equal(host.events('start').length,1);
  assert.equal(host.room.host,id);
  assert.equal(host.room.code,code);
  assert.equal(host.room.players.length,2);
});

test('Late join, mine immunity and single claim, expiry, reset',async t=>{
  const {host,make,code,world,advance}=await setup(t,'chaos');
  host.start();
  await until(()=>host.room.phase==='playing');
  advance(4000);
  const g=await make().enter(code);
  assert.equal(g.events('start').length,1);
  const position=createRider(world);
  host.send(position); g.send(position);
  await until(()=>host.remote(g.id) && g.remote(host.id));
  host.mine(position);
  await until(()=>g.mines.length===1);
  const id=g.mines[0].id;
  host.hit(id);
  await sleep(40);
  assert.equal(host.mines.length,1);
  g.hit(id); g.hit(id);
  await until(()=>g.mines.length===0 && host.mines.length===0);
  assert.equal(g.events('blast').length,1);
  assert.equal(host.events('blast')[0].victim,g.id);
  advance(5000);
  host.send(position); host.mine(position);
  await until(()=>g.mines.length===1);
  advance(16000);
  await until(()=>g.mines.length===0);
  host.start();
  await until(()=>g.room.round===2);
  assert.equal(g.remote(host.id),null);
});

test('Style scoring stops at 120 seconds; restart clears all scores and positions',async t=>{
  const {host,make,code,world,advance}=await setup(t,'style',1);
  const g=await make().enter(code);
  host.start();
  await until(()=>g.room.phase==='playing');
  advance(3200);
  host.send({...createRider(world),score:500});
  g.send({...createRider(world,1),score:1800});
  await until(()=>host.me.score===500 && g.me.rank===1);
  advance(120000);
  await until(()=>host.room.phase==='ended' && g.room.phase==='ended');
  assert.equal(host.elapsed,120);
  assert.equal(host.me.rank,2);
  assert.equal(host.events('end').length,1);
  host.start();
  await until(()=>g.room.round===2);
  assert.equal(g.me.score,0);
  assert.equal(host.remote(g.id),null);
});

test('Server requires ordered gates, counts two laps and keeps standings until restart',async t=>{
  const {host,make,code,advance,world}=await setup(t,'race');
  const guest=await make().enter(code);
  host.start();
  await until(()=>guest.room.phase==='playing');
  advance(3200);
  const sendGate=(net,i)=>net._post({type:'rider',s:packState({...createRider(world),...world.gates[i]})});
  sendGate(host,3); // skipped gates
  sendGate(guest,1); // too soon to reach gate one
  await until(()=>host.remote(guest.id) && guest.remote(host.id));
  assert.equal(host.me.next,1);
  assert.equal(guest.me.next,1);
  const lap=async net=>{
    for (let i=1;i<=world.gates.length;i++) {
      advance(2500);
      sendGate(net,i%world.gates.length);
      // Ensure the fake clock advances between received rider packets.
      await sleep(3);
    }
  };
  await lap(host);
  await until(()=>host.me.lap===2);
  assert.equal(host.me.next,1);
  await lap(host);
  await until(()=>host.me.finish!=null);
  const time=host.me.finish;
  assert.equal(host.room.phase,'playing');
  await lap(guest);
  await lap(guest);
  await until(()=>guest.room.phase==='ended');
  assert.equal(host.me.finish,time);
  assert.equal(host.me.rank,1);
  assert.equal(guest.me.rank,2);
  guest.leave();
  await until(()=>host.room.players.some(p=>!p.online));
  assert.equal(host.room.players.length,2);
  host.start();
  await until(()=>host.room.round===2);
  assert.equal(host.me.finish,null);
  assert.equal(host.me.lap,1);
  assert.equal(host.room.players.length,1);
});

test('Ragdoll details and finite validation survive the wire codec',()=>{
  const s={...createRider(createWorld()),yaw:Math.PI,crash:2,ragX:23.121,trick:'superman'};
  const pack=packState(s),copy=readState(pack);
  assert.equal(copy.ragX,23.12);
  assert.equal(copy.yaw,3.142);
  assert.equal(copy.trick,'superman');
  pack[1]=null;
  assert.equal(readState(pack),null);
});

test('the host can switch mode and terrain without ejecting friends or resetting the code',async t=>{
  const {host,make,code}=await setup(t)
  const other=await make().enter(code)
  other.setup(1,'chaos')
  await until(()=>other.events('error').length)
  assert.equal(host.room.mode,'free')
  host.setup(1,'race')
  await until(()=>other.room.mode==='race' && other.room.track===1)
  assert.equal(other.room.code,code)
  host.start()
  await until(()=>other.room.phase==='playing')
  host.setup(0,'free')
  await until(()=>host.events('error').length)
  assert.equal(other.room.mode,'race')
  host.lobby()
  await until(()=>other.room.phase==='lobby')
  host.setup(0,'chaos')
  await until(()=>other.room.track===0 && other.room.mode==='chaos')
  assert.equal(other.room.code,code)
  assert.equal(host.room.players.length,2)
})

test('Train Yard room shares a start with late riders and sends split launch poses', async t=>{
  const {host,make,code,advance,world}=await setup(t,'race',2)
  assert.equal(host.room.mode,'free')
  host.setup(2,'chaos')
  await until(()=>host.room.mode==='chaos')
  const guest=await make().enter(code)
  host.start()
  await until(()=>guest.room.phase==='playing')
  advance(4200)
  const s=createRider(world)
  Object.assign(s,{z:-1299.9,y:0,vz:-30})
  for(let i=0;i<90;i++)step(s,{gas:true},world,1/60)
  assert.ok(s.launched)
  host.send(s)
  await until(()=>guest.remote(host.id)?.launched,'split launch')
  const pose=guest.remote(host.id)
  assert.ok(Math.abs(s.ragSpin-pose.ragSpin)<.01&&Math.abs(s.ragZ-pose.ragZ)<.01)
  assert.equal(host.me.next,0)
  advance(150000)
  const late=await make().enter(code)
  assert.equal(late.room.startAt,guest.room.startAt)
  assert.equal(late.room.phase,'playing')
  assert.equal(late.room.track,2)
  assert.equal(late.me.finish,null)
})

test('Braking lights travel to other riders and clear on the next ordinary snapshot',async t=>{
  const {host,make,code,world,advance}=await setup(t,'free',2)
  const guest=await make().enter(code)
  host.start()
  await until(()=>guest.room.phase==='playing')
  // Pose snapshots also run during countdown. Keep the client and fake server clocks aligned.
  host.send({...createRider(world),braking:.74})
  await until(()=>guest.remote(host.id)?.braking===.74)
  await sleep(75)
  advance(100)
  host.send(createRider(world))
  await until(()=>guest.remote(host.id)?.braking===0)
})

test('A remote rider sees the classic stunt and then the clean landing score',async t=>{
  const {host,make,code,world,advance}=await setup(t,'free',2)
  const guest=await make().enter(code)
  host.start()
  await until(()=>guest.room.phase==='playing')
  advance(4200)
  const s=createRider(world)
  Object.assign(s,{air:1/60,y:4.8,vz:-22,speed:22})
  for(let i=0;i<14;i++)step(s,{trick2:true,lean:1,steer:-1},world,1/60)
  assert.equal(s.trick,'cliff')
  host.send(s)
  await until(()=>guest.remote(host.id)?.trick==='cliff')
  for(let i=0;i<65&&s.air;i++)step(s,{},world,1/60)
  assert.ok(s.score>=360&&!s.air&&!s.crash)
  await sleep(75)
  advance(550)
  host.send(s)
  await until(()=>guest.remote(host.id)?.score===s.score)
  assert.equal(guest.remote(host.id).trick,'')
})
