import assert from 'node:assert/strict';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';
import {runs} from '../public/wall-test.js';
import {canService,wallLoad} from '../public/damage.js';

const dt=1/120;
function run(track,mode,mph,damage=true){
 const r=new Race(track,{count:1,damage}),c=r.cars[0];
 r.stageWall(mph,mode);
 let height=0,landed=false,peakRoll=0;
 for(let i=0;i<850;i++){
  r.step(dt);
  height=Math.max(height,c.lift);
  peakRoll=Math.max(peakRoll,Math.abs(c.roll));
  if(c.landing>.25)landed=true;
  for(const n of [c.d,c.s,c.angle,c.speed,c.lift,c.roll,c.pitch,c.vy,c.yawRate])assert(Number.isFinite(n));
  assert(c.lift>=0&&Math.abs(c.d)<=r.wall+.001);
  if(!c.wallRun&&!c.dnf)break
 }
 assert(!c.wallRun);
 return {r,c,w:c.wear,height,landed,peakRoll}
}

for(const track of tracks){
 const head=run(track,'nose',140),{w,c,r}=head;
 assert.equal(w.entry,140);assert.equal(w.mph,140);
 assert(w.fire&&w.failure==='Car destroyed'&&w.wheels.every(x=>x===1));
 assert(c.dnf && !canService(c) && !r.resetCar(c) && !r.service(c));
 assert(w.glass.every(x=>x===1) && w.collapse[0]===1 && w.collapse[1]>.5);
 assert(head.height>1&&head.landed&&!c.wreckActive&&!c.finishTime);
 const low=run(track,'nose',60),medium=run(track,'nose',95);
 assert(low.w.collapse[0]<medium.w.collapse[0] && medium.w.collapse[0]<w.collapse[0]);
 assert(low.w.wheels[0]===1&&low.w.wheels[1]===1&&!low.w.fire);
 const trip=run(track,'trip',140);
 assert(trip.w.entry===140&&trip.w.mph===48&&trip.w.snag&&trip.w.load>90);
 assert(trip.peakRoll>Math.PI*1.9&&trip.height>1&&trip.landed&&trip.c.dnf);
 const side=run(track,'side',140);
 assert(side.w.collapse[3]===1 && Math.cos(side.c.roll)<-.99 && !side.c.wreckActive);
 const back=run(track,'rear',140);
 assert(back.w.collapse[1]===1 && back.w.collapse[0]<1 && back.c.dnf);
 const brush=run(track,'brush',140);
 assert(!brush.c.dnf&&!brush.w.snag&&brush.w.wheels.every(x=>x<.1));
 const practice=run(track,'nose',140,false);
 assert(!practice.c.dnf && !practice.c.damage && !practice.w.hits);
 // Normal driving path. No preset, manual orientation, or direct strike call.
 const live=new Race(track,{count:1}),driver=live.cars[0];
 Object.assign(driver,{s:0,speed:140/2.23694,gear:5});
 for(let i=0;i<3/dt&&!driver.wear.hits;i++)live.step(dt,{gas:1,steer:1});
 assert(driver.dnf&&driver.wear.entry>134&&driver.wear.snag&&driver.wear.wheels.slice(0,2).every(x=>x===1),track.name);
}
for(const [mode] of runs)for(let mph=10;mph<=200;mph+=5){
 const {c,w}=run(tracks[0],mode,mph);
 assert(w.collapse.every(x=>x>=0&&x<=1));
 assert(!c.wreckActive && Math.abs(Math.sin(c.roll))<.001);
 if(w.wheels.every(x=>x>=.98))assert(c.dnf)
}
for(let normal=0;normal<=80;normal++)for(let tangent=0;tangent<=90;tangent+=5){
 const v=wallLoad(normal,tangent);
 assert(v>=normal-1e-8 && v<=Math.hypot(normal,tangent)+1e-8);
 assert.equal(v,wallLoad(normal,-tangent))
}
console.log('All tracks passed racing-speed wall strikes, 234 wall-test runs and impact energy bounds.');
