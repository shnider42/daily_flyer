import assert from 'node:assert/strict';
import {Course,Run} from '../dist/run.js';

const dt=1/120;
function start(board=false,seed=0){
 const events=[];
 const r=new Run(new Course(0,true,true),board,(name,value)=>events.push({name,value}),seed);
 r.events=events;
 return r;
}
function tick(r,count=1,input={}){
 for(let i=0;i<count;i++)r.step(dt,input);
}
function until(r,condition,seconds,input={}){
 for(let n=0;n<seconds*120&&!r.done&&!condition();n++)r.step(dt,input);
 assert(condition(),'Timed out after '+seconds+'s at '+r.s.toFixed(1)+'m, '+r.reason);
}
const events=(r,name)=>r.events.filter(e=>e.name===name);
const count=(r,type)=>r.traffic.filter(o=>o.type===type&&!o.hidden&&!o.hit).length;

// On a real run use only button presses. Wait for a landing between
// hijacks so the eject button must be released and pressed again.
for(const board of [false,true]){
 const r=start(board),w=r.wild;
 tick(r,5);tick(r,1,{fire:true});
 assert(w.heat===1&&w.shots[0].kind==='rocket'&&w.ammo===4);
 until(r,()=>w.findRide(r)?.type==='patrol',3);
 assert(events(r,'wreck').some(e=>e.value.name==='Rival'));
 tick(r,8,{take:true});
 assert(w.mount==='ride'&&w.ride.player&&w.steals===1);
 assert(w.heat>=3&&count(r,'heli')===1);
 const first=w.ride;
 tick(r,233);
 assert(!r.crash&&r.s>35&&first.x===r.x&&first.s===r.s);
 tick(r,1,{take:true});
 assert(!w.mount&&r.air>0&&first.hit&&!first.player);
 until(r,()=>!r.air,3);
 assert(!r.crash&&events(r,'land').length===1);
 until(r,()=>w.findRide(r)?.type==='heli',2);
 tick(r,1,{take:true});
 assert(w.mount==='chopper'&&w.steals===2&&w.peak===5);
 tick(r,1,{fire:true,jump:true});
 assert(w.shots.some(s=>s.kind==='bomb'));
 tick(r,240,{jump:true});
 assert(r.air>10&&w.ride.air===r.air&&w.bestChain>=2);
 tick(r,1,{take:true});
 until(r,()=>!r.air,4);
 assert(!r.crash&&r.s>160&&!w.mount&&w.ride===null);
 assert.equal(events(r,'hijack').length,2);
 assert.equal(events(r,'eject').length,2);
 assert.equal(events(r,'land').length,2);
 assert(!r.traffic.some(o=>o.player));
}

// Flat, empty test lane for repeatable arrival times. Re-enable only the
// encounter under test, keeping movement, collisions and scoring intact.
function lane(){
 const r=start();
 Object.assign(r.c,{center:()=>0,height:s=>-.25*s,bank:()=>0,hazards:[],structures:[],pads:[],ramps:[]});
 r.traffic=[];r.speed=20;
 Object.assign(r.wild,{nextRival:999,nextBlock:999,nextHeli:999,nextPatrol:999});
 return r;
}

{
 const r=lane(),w=r.wild;
 tick(r,18,{fire:true});
 assert.equal(events(r,'rocket').length,1,'Cooldown should prevent a second shot');
 tick(r,240,{fire:true});
 assert(w.ammo<1&&w.ammo>=0);
 const fired=events(r,'rocket').length;
 tick(r,780);
 assert.equal(w.shots.length,0);
 assert.equal(w.ammo,5);
 assert.equal(events(r,'rocket').length,fired);
 w.wanted(r,8);assert.equal(w.heat,5);
 tick(r,1190,{brake:1});assert.equal(w.heat,5);
 tick(r,25,{brake:1});assert.equal(w.heat,4);
 until(r,()=>w.heat===0,17,{brake:1});
 assert(w.peak===5&&w.evaded===1&&r.score===750);
 tick(r,240,{brake:1});assert.equal(r.score,750);
}

// Holding fire alone cannot reach the top multiplier. A clean grab
// loads exactly one spread shot and opens the higher scoring window.
{
 const r=lane(),w=r.wild;
 const crashLine=()=>{for(let i=0;i<5;i++)w.strike(r,{type:'sled',x:r.x+5,s:r.s+5,air:0},true)};
 crashLine();assert.equal(w.chain,3);
 tick(r,123,{jump:true});
 assert(!r.crash&&r.bestTrick>0&&w.volleyReady);
 tick(r,1,{fire:true});
 assert.equal(w.shots.length,3);assert(!w.volleyReady);
 assert(w.shots.some(o=>o.vx<0)&&w.shots.some(o=>o.vx>0));
 crashLine();assert.equal(w.chain,8);
 tick(r,42);tick(r,1,{fire:true});
 assert.equal(w.shots.length,4);
 tick(r,1,{bail:true});assert.equal(w.chain,0);assert.equal(w.bestChain,8);
}

for(const stars of [1,2]){
 const r=lane(),w=r.wild;
 w.nextPatrol=0;w.wanted(r,stars);
 tick(r,1);const patrol=r.traffic[0];
 assert(patrol.type==='patrol'&&Math.abs(patrol.x)>10);
 tick(r,240);
 assert(Math.abs(patrol.x)<8&&patrol.s-r.s<18&&!r.crash);
 if(stars===1){
  tick(r,600);assert(!r.crash&&r.gear===100);
 }else{
  until(r,()=>r.crash,5);
  assert.equal(r.reason,'Ski patrol');
  assert(patrol.hit&&r.gear<100&&r.doll);
 }
}

// A five-star roadblock has two rows with different open lanes.
{
 const r=lane(),w=r.wild;
 w.nextBlock=0;w.nextPatrol=0;w.wanted(r,5);tick(r);
 const rows=r.traffic.filter(o=>o.type==='barricade');
 assert.equal(rows.length,6);
 const stations=new Set(rows.map(o=>o.s));
 assert.equal(stations.size,2);
 const lanes=[...stations].map(s=>rows.filter(o=>o.s===s).reduce((sum,o)=>sum+o.x,0));
 assert(lanes[0]*lanes[1]<0);
 tick(r,425,{brake:1});
 assert.equal(count(r,'patrol'),2);
 const target=rows[0];
 w.blast(r,target.x,target.s,5,true);
 const score=r.score;
 assert(target.hit&&score>0&&w.bestChain>=2);
 w.blast(r,target.x,target.s,5,true);
 assert.equal(r.score,score,'A wreck cannot score twice');
}

for(const jump of [true,false]){
 const r=lane(),w=r.wild;
 w.nextBlock=0;w.wanted(r,2);tick(r);
 const row=r.traffic.find(o=>o.type==='barricade');
 until(r,()=>row.s-r.s<r.speed*.42,5);
 tick(r,1,{jump});
 tick(r,108);
 if(jump)assert(!r.crash&&r.s>row.s&&events(r,'land').length===1);
 else assert(r.crash&&r.reason==='Roadblock');
}

{
 const r=lane();
 const cat=start().traffic.find(o=>o.type==='snowcat');
 Object.assign(cat,{s:40,x:0,phase:0});
 r.traffic.push(cat);tick(r,1,{fire:true});
 until(r,()=>cat.dented,1);
 assert(!cat.hit&&!r.score);
 tick(r,1,{fire:true});
 until(r,()=>cat.hit,1);
 assert(r.score===500&&r.smashes===1);
}

// Let the helicopter acquire a real strike. Stand in the marked centre,
// jump, boost at the last moment or carve clear of the same impact.
for(const action of ['stay','boost','carve','jump']){
 const r=lane(),w=r.wild;
 w.nextHeli=0;w.wanted(r,3);
 until(r,()=>w.marks.length,7);
 const mark=w.marks[0];
 assert(mark.air&&mark.left>1&&mark.s>r.s&&events(r,'warning').length);
 assert(w.shots.some(s=>s.mark===mark));
 tick(r,120,action==='carve'?{steer:1}:{});
 assert(mark.left>0&&mark.left<1&&!r.crash);
 tick(r,24);
 until(r,()=>!w.marks.length,1,{boost:action==='boost',jump:action==='jump'});
 assert(!w.shots.some(s=>s.mark===mark));
 if(action==='stay')assert(r.crash&&r.reason==='Patrol air strike');
 else{
  assert(!r.crash&&r.gear===100);
  if(action==='carve')assert(Math.abs(r.x-mark.x)>mark.radius);
  else if(action==='boost')assert.equal(r.score,225);
  else assert(r.air>.82);
 }
}

for(const type of ['patrol','heli']){
 for(const outcome of ['fuel','collision']){
  const r=lane(),w=r.wild;
  w[type==='heli'?'nextHeli':'nextPatrol']=0;
  w.wanted(r,type==='heli'?3:1);
  until(r,()=>w.findRide(r)?.type===type,3);
  tick(r,1,{take:true});
  const ride=w.ride;
  assert(ride&&ride.player);
  tick(r,119);
  if(outcome==='fuel'){
   w.fuel=dt*.5;tick(r);
   assert(r.air>0&&!w.ride&&!r.crash&&ride.hit);
   until(r,()=>!r.air,3);
   assert(!r.crash&&events(r,'eject').length===1);
  }else{
   r.c.hazards.push({type:'pine',size:15,x:r.x,s:r.s+2.5,radius:.85});
   until(r,()=>r.crash,1);
   assert(r.doll&&r.reason==='Tree'&&ride.hit&&!ride.player&&!w.ride&&!w.mount);
   assert.equal(events(r,'eject').length,0);
   tick(r,135,{fire:true,take:true});
   assert(!r.traffic.includes(ride)&&!w.shots.length&&!w.ride);
  }
 }
}

// Avalanche onset depends on progress. Its boulders cross the course,
// rebound and can trigger uncredited collisions with other objects.
for(const fast of [false,true]){
 const r=lane(),w=r.wild;
 r.s=r.c.length*.36-.5;
 r.speed=fast?46:3;
 const input=fast?{tuck:1,boost:true}:{brake:1};
 tick(r,1,input);assert(!w.triggered);
 until(r,()=>count(r,'ball')>0,1,input);
 const ball=r.traffic.find(o=>o.type==='ball'),x=ball.x,s=ball.s;
 assert(w.triggered&&w.gap>0&&ball.vx>0);
 tick(r,38,input);assert(ball.x>x&&ball.s>s&&ball.vy<0);
 tick(r,22,input);assert(ball.vy>0);
 until(r,()=>!Number.isFinite(w.gap),7,input);
 assert(w.volley>0&&w.volley<=4);
 if(fast)assert(w.escaped&&r.score===1200+r.near*125&&!r.crash);
 else assert(!w.escaped&&r.crash&&r.reason==='Buried in powder');
}
{
 const r=lane(),w=r.wild;
 r.s=.36*r.c.length;
 until(r,()=>count(r,'ball')>0,1);
 const ball=r.traffic[0],other={...ball,type:'barricade',radius:1.8};
 r.traffic.push(other);tick(r);
 assert(other.hit&&!ball.hit&&!r.score);
 Object.assign(ball,{x:r.x,s:r.s+.34});
 tick(r);assert(r.crash&&r.reason==='Snow boulder');
}
{
 const r=lane(),w=r.wild;
 const crate=start().traffic.find(o=>o.type==='crate');
 Object.assign(crate,{x:0,s:1});
 r.traffic.push(crate);r.gear=58;r.charge=77;w.ammo=.7;
 tick(r,30);
 assert(w.repairs===1&&r.gear===90&&r.charge===100&&w.ammo===5);
 assert(r.score===175&&!r.traffic.includes(crate));
}

// Stress the whole pool and check that restarting with a seed replays the
// same action regardless of whether the renderer was ever constructed.
function stress(seed){
 const r=start(false,seed),w=r.wild;
 for(let i=0;i<120*100&&!r.done;i++){
  r.step(dt,{fire:true,boost:i%500<80,tuck:1,take:i%178===0,steer:.22*Math.sin(i*.016)});
  if(i%12)continue;
  assert([r.x,r.s,r.air,r.speed,r.score,w.ammo,w.fuel,w.heat,w.shake].every(Number.isFinite));
  assert(r.traffic.length<=64&&w.bursts.length<=24&&w.shots.length<12&&w.marks.length<=2);
  assert(r.traffic.filter(o=>o.player).length===Number(!!w.mount));
  for(const o of [...r.traffic,...w.bursts,...w.shots,...w.marks]){
   assert(Number.isFinite(o.x)&&Number.isFinite(o.s));
   for(const n of Object.values(o))if(typeof n==='number')assert(Number.isFinite(n));
  }
 }
 assert(r.done&&w.peak>0&&w.scoreHits>0);
 return [r.score,r.s,r.time,w.steals,w.peak,r.falls,r.reason,r.events.map(e=>e.name)];
}
const replay=stress(193);
assert.deepEqual(replay,stress(193));
assert.notDeepEqual(replay,stress(2026));

for(const free of [false,true]){
 const c=new Course(0,free),a=new Run(c,false),b=new Run(c,false);
 tick(a,1500,{take:true,fire:true});tick(b,1500);
 assert(!a.wild&&!a.traffic.length);
 assert.deepEqual([a.x,a.s,a.score,a.gear,a.speed,a.trace],[b.x,b.s,b.score,b.gear,b.speed,b.trace]);
}
console.log('Chaos pursuit, hijacks, strikes, wrecks, repairs and avalanche checks passed.');
