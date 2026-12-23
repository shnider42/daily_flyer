// Browser-side checks only. No sockets, renderer or server dependencies.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localSlots, RaceFeed, RoomClient, savedRoom} from '../public/network.js';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';

const grid=[{id:'host'},{id:'guest'},{id:'bot-3'}];
function setup(){
  const race=new Race(tracks[0],{count:grid.length});
  const feed=new RaceFeed(race,localSlots(grid,'guest'));
  // Straight road with a known velocity so projected motion can be checked in meters.
  race.track={at:s=>({x:0,z:-s,y:0,curve:0,heading:0,bank:0})};
  const frame=(time,changes={})=>({
    phase:'race',time,limit:240,countdown:0,
    cars:grid.map((_,id)=>({id,position:id+1,s:100-id*5,d:0,speed:20,sideSpeed:0,
      angle:0,steer:0,started:true,lapTime:time,finishTime:0,impact:0,ghost:0,
      dnf:false,serviceTime:0,...changes[id]}))
  });
  return {race,feed,frame};
}

test('Local driver stays at index zero across grid rotations and position changes',()=>{
  assert.deepEqual(localSlots(grid,'host'),[0,1,2]);
  assert.deepEqual(localSlots(grid,'guest'),[1,0,2]);
  assert.deepEqual(localSlots([grid[2],grid[1],grid[0]],'host'),[2,0,1]);
  assert.deepEqual(localSlots(grid,'absent'),[]);
  const {feed,race,frame}=setup();
  assert.equal(feed.sample(1000),null);
  feed.push(frame(1),1000);
  feed.sample(1000);
  assert.deepEqual(race.order.map(c=>c.id),[1,0,2]);
  assert.equal(race.cars[0].s,95);
  feed.push(frame(2,{0:{position:2},1:{position:1}}),2000);
  feed.sample(2000);
  assert.equal(race.order[0],race.cars[0]);
  assert.equal(race.cars[0].id,0);
  feed.push(frame(1),2100);
  feed.push({...frame(3),cars:[]},2200);
  assert.equal(feed.latest.time,2);
});

test('Countdown waits for green, motion accounts for latency and stops extrapolating on stalls',()=>{
  const {feed,race,frame}=setup();
  feed.push({...frame(0),phase:'countdown',countdown:2},1000);
  assert.equal(feed.sample(1500).countdown,1.5);
  assert.ok(feed.sample(3100).countdown>0);
  assert.equal(race.time,0);
  feed.push(frame(5),4000);
  const status=feed.sample(4040,80,{steer:1});
  assert.deepEqual(status,{countdown:0,stale:false});
  assert.equal(race.time,5.08);
  assert.equal(race.cars[0].lapTime,5.08);
  assert.equal(race.cars[0].s,96.6);
  assert.ok(race.cars[0].angle>0);
  assert.equal(race.cars[1].angle,0);
  assert.equal(feed.sample(6500,900).stale,true);
  assert.ok(race.time<5.15 && race.cars[0].s<98);
  feed.push({...frame(6),phase:'results'},7000);
  feed.sample(7400,100);
  assert.equal(race.time,6);
  assert.equal(race.cars[0].s,95);
});

test('Heading follows the short arc across ±π and only local contact triggers feedback',()=>{
  const {feed,race,frame}=setup(),hits=[];
  race.onImpact=impact=>hits.push(impact);
  feed.push(frame(1,{0:{impact:.8},1:{angle:Math.PI-.01}}),1000);
  feed.sample(1000);
  assert.deepEqual(hits,[]);
  feed.push(frame(1.1,{1:{angle:-Math.PI+.01}}),1100);
  feed.sample(1150);
  assert.ok(Math.abs(Math.abs(race.cars[0].angle)-Math.PI)<.05);
  feed.push(frame(1.2,{1:{impact:.7}}),1200);
  feed.sample(1200);feed.sample(1210);
  feed.push(frame(1.3,{1:{impact:.4,serviceTime:8},0:{dnf:true}}),1300);
  feed.sample(1390,100);
  assert.deepEqual(hits,[.7]);
  assert.equal(race.cars[0].s,95);
  assert.equal(race.cars[1].s,100);
});

test('A full spin in either direction clears the wrong-way heading when the car straightens',()=>{
  for(const direction of [-1,1]){
    const {feed,race,frame}=setup();
    for(let i=0;i<=45;i++){
      const yaw=direction*i*2*Math.PI/45;
      const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
      const now=1000+i*1000/15;
      feed.push(frame(i/15,{1:{angle}}),now);
      feed.sample(now);
    }
    assert.ok(Math.abs(race.cars[0].angle)<.05);
  }
});

test('Client keeps resume credentials out of controls, skips stale rounds and clears the seat on leave',t=>{
  const storage=new Map();
  class Socket{
    readyState=1;bufferedAmount=0;sent=[];
    send(text){this.sent.push(JSON.parse(text))}
    receive(msg){this.onmessage({data:JSON.stringify(msg)})}
    close(){this.readyState=3;this.onclose()}
  }
  for(const [key,value] of Object.entries({
    WebSocket:Socket,
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  })){
    const saved=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key]);
  }
  const states=[],links=[];
  const client=new RoomClient('ws://localhost/ws',{
    link:v=>links.push(v),room(){},state:m=>states.push(m.round),error:assert.fail
  });
  t.after(()=>client.leave());
  client.connect({type:'join',code:'ABCDE'});
  const socket=client.socket;
  socket.onopen();
  assert.deepEqual(socket.sent[0],{type:'join',code:'ABCDE'});
  socket.receive({type:'welcome',code:'ABCDE',token:'private',id:'guest'});
  assert.deepEqual(links,['connecting','online']);
  assert.deepEqual(savedRoom(),{code:'ABCDE',token:'private'});
  socket.receive({type:'room',round:2,host:'host'});
  socket.receive({type:'state',round:1});
  socket.receive({type:'state',round:2});
  assert.deepEqual(states,[2]);
  assert.equal(client.host,false);
  client.controls({gas:.81236,steer:-.43254,handbrake:true});
  assert.deepEqual(socket.sent.at(-1),{type:'input',steer:-.433,gas:.812,brake:0,handbrake:true,away:false,seq:1});
  socket.bufferedAmount=100000;
  const count=socket.sent.length;
  client.controls({gas:1},false,true);
  assert.equal(socket.sent.length,count);
  socket.bufferedAmount=0;
  client.controls({},true,true);
  assert.equal(socket.sent.at(-1).away,true);
  client.leave();
  assert.equal(socket.sent.at(-1).type,'leave');
  assert.equal(savedRoom(),null);
});

test('An invite carries only a room code and the join screen does not show local track settings',async t=>{
  const {inviteCode,roomForms}=await import('../public/rooms.js');
  const els={alias:{value:'Driver'},joinCode:{value:'47LQ3'},joinRoom:{querySelector:()=>({focus(){}})}};
  let clean,markup,title,packet;
  for(const [key,value] of Object.entries({
    document:{getElementById:id=>els[id]},
    location:{href:'https://dfe-c4-cup.onrender.com/?room=47lq3'},
    history:{replaceState(a,b,url){clean=url.href}}
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const code=inviteCode();
  assert.equal(code,'47LQ3');
  assert.equal(clean,'https://dfe-c4-cup.onrender.com/');
  const forms=roomForms({cfg:{car:2,track:1,laps:3,manual:false,assist:true},
    open:(which,heading,body)=>{title=heading;markup=body},load:()=>'<unsafe>',store(){},connect:m=>packet=m});
  forms.entry(code);
  assert.match(title,/47LQ3/);
  assert.doesNotMatch(markup,/Laguna Seca|Create room|<unsafe>/);
  els.joinRoom.onsubmit({preventDefault(){}});
  assert.deepEqual(packet,{type:'join',code,name:'Driver',car:2,manual:false,assist:true});
  els.hostRoom={};forms.entry();
  assert.match(markup,/Laguna Seca/);
});

test('A wreck crosses a full rotation without spinning backwards between packets',()=>{
  const {feed,race,frame}=setup();
  const shell={dnf:true,roll:6,pitch:.2,lift:1.4,angle:3,ghost:1,wreckAge:1};
  feed.push(frame(1,{1:shell}),1000);
  feed.sample(1000);
  feed.push(frame(1.08,{1:{...shell,roll:6.8,pitch:0,lift:1,angle:-3,wreckAge:1.08}}),1080);
  feed.sample(1120);
  const car=race.cars[0];
  assert.ok(Math.abs(car.roll-6.4)<1e-7 && Math.abs(car.angle-Math.PI)<1e-7);
  assert.ok(Math.abs(car.lift-1.2)<1e-7 && Math.abs(car.pitch-.1)<1e-7);
  feed.sample(1240);
  assert.equal(car.roll,6.8);
  assert.equal(car.lift,1);
});

test('Riders interpolate independently and disappear on returning to a parked car',()=>{
  const {race,feed,frame}=setup();
  const rider={mode:'bike',s:150,d:0,cycle:5,wheel:24,lean:0,angle:0,steer:0};
  const car={ghost:1,s:95,speed:0};
  feed.push(frame(1,{1:{...car,rider}}),1000);
  feed.sample(1000);
  feed.push(frame(1.08,{1:{...car,rider:{...rider,s:151,cycle:6}}}),1080);
  feed.sample(1120);
  assert.ok(Math.abs(race.cars[0].rider.s-150.5)<1e-7);
  assert.equal(race.cars[0].s,95);
  feed.push(frame(1.16,{1:{...car,rider:null}}),1160);
  feed.sample(1160);
  assert.equal(race.cars[0].rider,null);
});

test('A fall has its own timeline, and a new fall never blends with a previous one',()=>{
  const {race,feed,frame}=setup();
  function publish(time,seed,age,travel,stamp){
    const rider={mode:'bike',electric:true,s:20+travel,d:0,cycle:0,wheel:1,angle:age>1?-3.13:3.13,lean:0,steer:0,
      fall:{seed,age,travel,height:2-age,kind:'bail',lift:4,speed:21,side:3}};
    feed.push(frame(time,{1:{rider,s:0,speed:0}}),stamp)
  }
  publish(1,30,1,17,1000);feed.sample(1000);
  publish(1.08,30,1.08,18,1080);feed.sample(1120);
  assert(Math.abs(race.cars[0].rider.fall.age-1.04)<.0001);
  assert.equal(race.cars[0].rider.fall.travel,17.5);
  assert(Math.abs(race.cars[0].rider.fall.height-.96)<1e-6);
  assert(Math.abs(Math.abs(race.cars[0].rider.angle)-Math.PI)<1e-6);
  publish(1.16,31,.01,.2,1160);feed.sample(1160);
  assert.equal(race.cars[0].rider.fall.age,.01);
  assert.equal(race.cars[0].rider.s,20.2)
});

test('A delayed snapshot through the Corkscrew cannot bend a rider or steer a coasting car',()=>{
 const {race,feed,frame}=setup(),t=race.track=tracks[1];
 const s=2449,p=t.at(s),h=p.heading;
 const distance=a=>{
  const q=t.at(a.s),x=q.x+a.d*Math.cos(q.heading)-p.x,z=q.z+a.d*Math.sin(q.heading)-p.z;
  assert(Math.abs(x*Math.cos(h)+z*Math.sin(h))<.001);
  assert(Math.abs(Math.sin(q.heading+a.angle-h))<1e-6);
  return x*Math.sin(h)-z*Math.cos(h)
 };
 const testRace=new Race(t,{count:1});
 testRace.driverAction('exit');testRace.driverAction('ebike');
 const rider=testRace.cars[0].rider;
 Object.assign(rider,{s,d:0,speed:24});
 testRace.driverAction('bail');
 const packet=(age)=>frame(2+age,{1:{s,speed:0,rider:structuredClone(rider)},0:{s,speed:24,ghost:1}});
 feed.push(packet(0),1000);feed.sample(1000);feed.sample(1100);
 for(let i=0;i<20;i++)testRace.step(1/120,{});
 feed.push(packet(1/6),1000+1000/6);feed.sample(1250);
 assert(Math.abs(distance(race.cars[0].rider)-distance(rider)/2)<.001);
 assert(Math.abs(distance(race.cars[1])-2)<.001);
});
