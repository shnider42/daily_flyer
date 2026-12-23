// Exercise the public wire protocol against a listening server. A controllable
// monotonic clock keeps tests fast, with ordinary 120 Hz physics on each tick.
import {test} from 'node:test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {createRaceServer} from './server.mjs';

async function setup(t,options={}) {
  let now=0;
  const app=createRaceServer({automatic:false,clock:()=>now,...options});
  const {server}=app;
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>app.close());
  const address='127.0.0.1:'+server.address().port;
  const url='ws://'+address+'/ws';
  const health=async()=>await (await fetch('http://'+address+'/healthz')).json();
  const advance=ms=>{while(ms>0){const dt=Math.min(ms,125);ms-=dt;now+=dt;app.tick()}};
  async function connect(origin) {
    const ws=new WebSocket(url,{origin});
    const messages=[];
    const listeners=new Set();
    ws.on('message',data=>{
      const frame=JSON.parse(data.toString());
      messages.push(frame);
      for(const wake of listeners)wake();
    });
    await once(ws,'open');
    const send=(type,fields={})=>ws.send(JSON.stringify({type,...fields}));
    const read=(type,match=()=>true)=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{
        listeners.delete(wake);
        reject(Error('No '+type+' received. Latest messages: '+messages.slice(-5).map(m=>m.type+' '+(m.phase||m.message||'')+' '+(m.time||0)).join(', ')));
      },3000);
      const wake=()=>{
        const index=messages.findIndex(m=>m.type===type&&match(m));
        if(index<0)return;
        listeners.delete(wake);
        clearTimeout(timer);
        const frame=messages[index];
        messages.splice(0,index+1);
        resolve(frame);
      };
      listeners.add(wake);wake();
    });
    // Confirm that the server has processed all of this client's prior packets.
    let tag=0;
    const flush=async()=>{send('ping',{t:++tag});await read('pong',m=>m.t===tag)};
    const disconnect=async()=>{ws.close();await once(ws,'close')};
    return {send,read,flush,disconnect};
  }
  async function pair(settings={}) {
    const a=await connect('https://dfe-c4-cup.onrender.com');
    const b=await connect('http://localhost:8000');
    a.send('create',{name:'Alex',car:0,settings});
    const host=await a.read('welcome');
    b.send('join',{name:'Blake',car:0,code:host.code.toLowerCase(),manual:true});
    const guest=await b.read('welcome');
    const room=await a.read('room',r=>r.players.length===2);
    assert.equal(room.code,host.code);
    assert.equal(room.host,host.id);
    assert.equal(room.round,0);
    assert.notEqual(room.players[0].car,room.players[1].car);
    assert(!JSON.stringify(room).includes(host.token));
    assert(!JSON.stringify(room).includes(guest.token));
    return {a,b,host,guest,room,instance:app.rooms.get(room.code)};
  }
  return {...app,url,health,advance,connect,pair};
}

test('Health, origin policy, host permissions, lobby capacity and eight-car grid',async t=>{
  const {health,connect,pair,advance}=await setup(t);
  assert.deepEqual(await health(),{ok:true,rooms:0,racing:0,connections:0});
  await assert.rejects(connect('https://unrelated.example'),/403/);
  const {a,b,room}=await pair({track:1,damage:false,laps:3});
  assert.equal(room.settings.damage,false);
  b.send('settings',{settings:{laps:1}});
  assert.equal((await b.read('error')).reason,'host_only');
  a.send('settings',{settings:{track:500,laps:-3,ai:100,difficulty:-4,damage:true}});
  assert.deepEqual((await b.read('room',m=>m.settings.ai===6)).settings,
    {track:4,laps:1,ai:6,difficulty:0,damage:true});
  b.send('driver',{name:'<fake> & Blake',car:5,assist:false});
  const changed=await a.read('room',m=>m.players[1].car===5);
  assert(!changed.players[1].name.includes('<'));
  assert.equal(changed.players[1].manual,true);
  const c=await connect(),d=await connect(),extra=await connect();
  for(const peer of [c,d]){
    peer.send('join',{code:room.code,name:'Driver',car:0});
    await peer.read('welcome');
  }
  extra.send('join',{code:room.code});
  assert.equal((await extra.read('error')).reason,'full');
  a.send('start');
  const race=await d.read('room',m=>m.phase==='countdown');
  assert.equal(race.grid.length,8);
  assert.equal(new Set(race.grid.map(g=>g.car)).size,8);
  assert.equal(race.grid.filter(g=>g.bot).length,4);
  assert.equal((await a.read('state')).countdown,7);
  a.send('start');
  assert.equal((await a.read('error')).reason,'in_progress');
  extra.send('join',{code:room.code});
  assert.equal((await extra.read('error')).reason,'in_progress');
  advance(125);
  const frames=await Promise.all([a,b,c,d].map(peer=>peer.read('state',m=>m.countdown<7)));
  for(const frame of frames)assert.deepEqual(frame,frames[0]);
  assert.equal((await health()).racing,1);
});

test('Driver controls are independent, shifts are per-car and stale throttle is released',async t=>{
  const {pair,advance}=await setup(t,{countdown:.05});
  const {a,b}=await pair();
  a.send('start');
  await b.read('state');
  advance(125);
  a.send('input',{gas:90,steer:'invalid',s:9000,dnf:true});
  b.send('action',{action:'up'});
  await Promise.all([a.flush(),b.flush()]);
  advance(500);
  const m=await b.read('state',s=>s.time>.5);
  assert(m.cars[0].speed>1 && m.cars[0].speed<8);
  assert.equal(m.cars[0].steer,0);
  assert.equal(m.cars[0].gear,1);
  assert.equal(m.cars[0].dnf,false);
  assert.equal(m.cars[1].gear,2);
  assert.equal(m.cars[1].speed,0);
  advance(500);await Promise.all([a.flush(),b.flush()]);advance(500);
  const stale=await a.read('state',s=>s.time>1.5);
  assert.equal(stale.cars[0].braking,true);
  assert.equal(stale.cars[0].throttle,0);
  b.send('input',{away:true});
  await b.flush();
  advance(500);
  assert((await b.read('state',s=>s.time>2)).cars[1].speed>0);
  b.send('input',{brake:1});
  await b.flush();
  advance(125);
  assert.equal((await b.read('state',s=>s.time>2.1)).cars[1].braking,true);
});

test('Clients agree on impact, service, fire, DNF, result rejoin and rematch',async t=>{
  const {pair,advance,connect}=await setup(t,{countdown:.05});
  const {a,b,host,guest,instance}=await pair({laps:1});
  a.send('start');await b.read('state');advance(125);
  const [lead,chaser]=instance.race.cars;
  // Seed a bumper-to-bumper approach. Only the server resolves the contact.
  Object.assign(lead,{s:10,d:0,speed:6});
  Object.assign(chaser,{s:5,d:0,speed:29});
  advance(125);
  const [x,y]=await Promise.all([a,b].map(peer=>peer.read('state',m=>m.time>.15)));
  assert.deepEqual(x,y);
  assert(x.cars[0].wear.rear>0);
  assert(x.cars[1].wear.front>0 && x.cars[1].wear.radiator>0);
  b.send('action',{action:'service'});await b.flush();advance(125);
  const service=await a.read('state',m=>m.cars[1].serviceTime>0);
  assert(service.cars[1].ghost>0 && service.cars[1].speed===0);
  b.send('action',{action:'reset'});await b.flush();advance(125);
  assert((await b.read('state',s=>s.time>.4)).cars[1].serviceTime>0);
  Object.assign(lead,{s:150,d:instance.race.wall-2.3,angle:Math.PI/2,speed:54,sideSpeed:0});
  advance(125);
  const crash=await b.read('state',m=>m.cars[0].dnf);
  assert(crash.cars[0].wear.fire);
  assert.equal(crash.cars[0].position,2);
  advance(16000);
  assert.equal(chaser.serviceTime,0);
  assert.equal(chaser.wear.radiator,0);
  assert(chaser.wear.front>0);
  Object.assign(chaser,{s:instance.race.track.length-.05,started:true,speed:15,angle:0});
  advance(125);
  const end=await a.read('state',m=>m.phase==='results');
  assert.equal(end.cars[1].position,1);
  assert(end.cars[1].finishTime>0);
  await b.disconnect();
  await a.read('room',r=>r.players.some(p=>!p.connected));
  const b2=await connect();
  b2.send('resume',{code:host.code,token:guest.token});
  assert.equal((await b2.read('welcome')).id,guest.id);
  assert.deepEqual(await b2.read('state'),end);
  a.send('start');
  const rematch=await b2.read('room',m=>m.round===2);
  assert.equal(rematch.grid[0].id,guest.id);
  const restart=await b2.read('state',m=>m.round===2);
  assert(restart.cars.every(c=>!c.dnf && !c.damage));
  assert.equal(restart.time,0);
  advance(125);
  instance.limit=.1;
  advance(125);
  assert((await b2.read('state',m=>m.phase==='results')).cars.every(c=>c.dnf));
  a.send('lobby');
  assert.equal((await b2.read('room',m=>m.phase==='lobby')).grid.length,0);
});

test('Disconnect hands car to AI, migrates host and allows a limited rejoin window',async t=>{
  const {pair,connect,advance,health}=await setup(t,{countdown:.05,reconnectMs:1500});
  const {a,b,host,guest}=await pair();
  a.send('start');await b.read('state');
  advance(125);
  await a.disconnect();
  const migrated=await b.read('room',m=>m.host===guest.id);
  assert(!migrated.players[0].connected);
  advance(750);
  const moving=await b.read('state',m=>m.time>.8);
  assert(moving.cars[0].speed>2);
  const other=await connect();
  other.send('resume',{code:host.code,token:'fake-token'});
  assert.equal((await other.read('error')).reason,'invalid_session');
  other.send('resume',{code:host.code,token:host.token});
  assert.equal((await other.read('welcome')).id,host.id);
  assert.equal((await other.read('room')).host,guest.id);
  assert.equal((await other.read('state')).time,moving.time);
  await other.disconnect();
  await b.read('room',m=>m.players.some(p=>!p.connected));
  advance(1600);
  const expired=await connect();
  expired.send('resume',{code:host.code,token:host.token});
  assert.equal((await expired.read('error')).reason,'invalid_session');
  b.send('leave');
  await b.read('left');
  assert.equal((await health()).rooms,0);
});

test('Ordinary wall clock startup sends snapshots without a test clock',async t=>{
  const {pair}=await setup(t,{countdown:.05,clock:()=>performance.now(),automatic:true});
  const {a,b}=await pair();
  a.send('start');
  await b.read('room',r=>r.phase==='countdown');
  b.send('input',{gas:1});
  const frame=await a.read('state',m=>m.time>.1);
  assert(frame.cars[1].speed>0);
  assert.equal(frame.cars[0].speed,0);
});

test('Both drivers see lasting corner damage across quick and full repairs',async t=>{
  const {pair,advance}=await setup(t,{countdown:.05});
  const {a,b,instance}=await pair();
  a.send('start');await b.read('state');advance(125);
  const [front,rear]=instance.race.cars;
  instance.race.hit(front,18,.54,-.84);
  instance.race.hit(rear,23,-.54,.84);
  async function shared(ms,match){
    // Let both sockets drain as virtual time advances. The server deliberately
    // skips snapshots for peers whose outgoing queues are full.
    while(ms>500){
      advance(500);ms-=500;
      await Promise.all([a.flush(),b.flush()]);
    }
    advance(ms);
    const [host,guest]=await Promise.all([a,b].map(p=>p.read('state',match)));
    assert.deepEqual(host,guest);
    return host.cars[0];
  }
  const {wear:impact}=await shared(125,m=>m.cars[0].wear.hits===1);
  assert(impact.skin[1]>0 && impact.frame[0]>0 && impact.wheels[0]>=.6);
  assert(impact.suspension[0]>0 && impact.oilLeak>0);
  b.send('action',{action:'quick'});
  assert.equal((await b.read('error')).reason,'no_service');
  a.send('input',{away:true});await a.flush();advance(375);
  assert.equal(front.serviceTime,0,'Consulting the damage report must not authorize a full repair');
  a.send('input',{away:false});
  a.send('action',{action:'quick'});await a.flush();
  const quick=await shared(125,m=>m.cars[0].serviceKind==='quick');
  assert(quick.serviceTime>0);
  assert.equal(rear.wear.wheels[3],1);
  assert.equal(rear.serviceTime,0);
  const done=m=>m.cars[0].serviceTime===0;
  const {wear:tireChange}=await shared(Math.ceil(quick.serviceTime*1000)+125,done);
  assert.equal(tireChange.wheels[0],0);
  assert.deepEqual(tireChange.suspension,impact.suspension);
  assert.equal(tireChange.oilLeak,impact.oilLeak);
  a.send('action',{action:'service'});await a.flush();
  const full=await shared(125,m=>m.cars[0].serviceKind==='full');
  assert(full.serviceTime>quick.serviceTime);
  const {wear:repaired}=await shared(Math.ceil(full.serviceTime*1000)+125,done);
  assert.equal(repaired.oilLeak,0);
  assert(repaired.suspension.every(v=>v===0) && repaired.brakes.every(v=>v===0));
  for(const key of ['skin','bumper','glass','frame']){
    assert.deepEqual(tireChange[key],impact[key]);
    assert.deepEqual(repaired[key],impact[key]);
  }
});

test('A double DNF still sends the final rollover and landing to both drivers',async t=>{
  const {pair,advance}=await setup(t,{countdown:.05});
  const {a,b,instance}=await pair({damage:true});
  a.send('start');await b.read('state');advance(125);
  const {race}=instance;
  const [one,two]=race.cars;
  Object.assign(one,{s:80,d:race.wall-1.4,speed:140/2.23694,angle:.35});
  Object.assign(two,{s:130,d:race.wall-2.25,speed:140/2.23694,angle:Math.PI/2});
  const shared=async match=>{
    const [m,n]=await Promise.all([a,b].map(p=>p.read('state',match)));
    assert.deepEqual(m,n);return m
  };
  advance(500);
  const airborne=await shared(m=>m.cars[0].wreckAge>.28);
  assert.equal(airborne.phase,'race');
  assert(airborne.cars[0].lift>.6 && Math.abs(airborne.cars[0].roll)>1);
  assert(airborne.cars.every(c=>c.dnf)&&airborne.cars[0].wear.snag);
  assert(airborne.cars[1].wear.wheels.every(x=>x===1));
  assert.equal(airborne.cars[1].wear.collapse[0],1);
  assert.equal(airborne.cars[1].wear.failure,'Car destroyed');
  for(let i=0;i<10;i++){
    advance(450);
    await shared(m=>m.cars[0].wreckAge>.5+.45*i);
  }
  advance(625);
  const end=await shared(m=>m.phase==='results');
  assert(end.cars.every(c=>c.dnf&&!c.finishTime&&c.wreckAge>=5.35&&c.vy===0));
  assert(Math.abs(end.cars[0].roll)>6);
  a.send('start');
  const next=await shared(m=>m.round===2);
  assert(next.cars.every(c=>!c.dnf&&!c.lift&&!c.roll&&c.wear.collapse.every(x=>x===0)))
});

test('Riders move independently, keep their seats across reconnect and cannot move the parked car',async t=>{
  const {pair,advance,connect}=await setup(t,{countdown:.05});
  const {a,b,host,instance}=await pair({track:3,laps:1});
  a.send('start');await a.flush();advance(200);
  const car=instance.race.cars[0],s=car.s;
  a.send('action',{action:'exit'});await a.flush();advance(125);
  const foot=await b.read('state',m=>m.cars[0].rider?.mode==='foot');
  assert.equal(foot.cars[0].s,s);
  a.send('action',{action:'bike',s:900});
  a.send('input',{gas:1,handbrake:true});await a.flush();advance(990);
  const frame=await b.read('state',m=>m.cars[0].rider?.speed>2);
  assert(frame.cars[0].rider.s>s&&frame.cars[0].rider.s<10&&frame.cars[0].rider.cadence>0);
  assert(!frame.cars[0].started&&!frame.cars[0].completed);
  a.send('action',{action:'walk'});await a.read('error',m=>m.reason==='mode');
  a.send('action',{action:'reset'});a.send('input',{tuck:true});await a.flush();advance(110);
  assert(car.rider.tuck&&car.s===s);
  await a.disconnect();advance(310);
  const online=await connect();
  online.send('resume',{code:host.code,token:host.token});
  const state=await online.read('state');
  assert(state.cars[0].rider?.mode==='bike'&&car.s===s);
  online.send('action',{action:'return'});await online.flush();advance(125);
  const returned=await b.read('state',m=>m.time>state.time&&!m.cars[0].rider);
  assert(returned.cars[0].ghost>0&&returned.cars[0].s===s);
  online.send('input',{gas:1});await online.flush();advance(950);
  online.send('action',{action:'exit'});await online.read('error',m=>m.reason==='mode');
  assert(car.speed>3&&!car.rider);
});

test('GP room synchronizes e-bike power, falls, recovery and parked position',async t=>{
  const {pair,advance}=await setup(t,{countdown:.05});
  const {a,b,instance}=await pair({track:4,laps:2,ai:0});
  a.send('start');await a.flush();advance(200);
  assert.equal(instance.race.track.name,'Watkins Glen GP');
  const car=instance.race.cars[0],s=car.s;
  for(const action of ['exit','ebike'])a.send('action',{action});
  for(let j=0;j<7;j++){
    a.send('input',{gas:1,handbrake:true});await a.flush();advance(450)
  }
  const state=await b.read('state',m=>m.cars[0].rider?.electric&&m.cars[0].rider.speed>14);
  assert(state.cars[0].rider.assist>0);
  a.send('action',{action:'bail',speed:100,seed:0,lift:200});
  await a.flush();advance(160);
  const [one,two]=await Promise.all([a,b].map(w=>w.read('state',m=>m.cars[0].rider?.fall)));
  const f=one.cars[0].rider.fall,g=two.cars[0].rider.fall;
  assert.equal(f.seed,g.seed);assert(f.speed<30&&g.lift<=7&&f.kind==='bail');
  a.send('action',{action:'stand'});await a.read('error',m=>m.reason==='mode');
  for(let j=0;j<10;j++){advance(425);await a.flush()}
  assert(car.rider.fall.travel>15);
  a.send('action',{action:'stand'});await a.flush();advance(130);
  const up=await b.read('state',m=>m.time>one.time&&m.cars[0].rider?.mode==='foot');
  assert(!up.cars[0].rider.fall&&!car.rider.electric&&car.s===s&&!car.completed)
});
