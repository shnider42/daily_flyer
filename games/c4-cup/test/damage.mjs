// Run with node test/damage.mjs. Tests operate on the same deterministic
// vehicle code used by the race server and local player.
import assert from 'node:assert/strict';
import { Race } from '../public/sim.js';
import { advanceHeat, canService, repair, repairSeconds, strike } from '../public/damage.js';
import { tracks } from '../public/tracks.js';

const dt=1/120, straight={
  width:14,length:20000,at:s=>({x:0,y:0,z:-s,heading:0,curve:0,bank:0})
};
const race=(count=1,options={})=>new Race(straight,{count,laps:1,...options});
function run(r,t,input={}) {
  for(let k=0;k<Math.round(t/dt);k++)r.step(dt,input);
  return r.cars[0];
}

// Same approach velocity into a wall, but with different contact normals.
// The driver viewing a scrape at speed should take less damage than in a T-bone.
function wall(angle,damage=true){
  const r=race(1,{damage}),c=r.cars[0];
  Object.assign(c,{d:r.wall-.01,speed:angle<0?-32:32,angle,s:100});
  r.step(dt);return c;
}
{
  const scrape=wall(.15),nose=wall(Math.PI/2),tail=wall(-Math.PI/2);
  assert(scrape.wear.right>scrape.wear.front && scrape.wear.left===0);
  assert(nose.wear.front>0 && nose.wear.front>nose.wear.rear && nose.wear.engine>.5);
  assert(tail.wear.rear>tail.wear.front && tail.wear.rear>0 && tail.wear.radiator===0);
  assert(nose.damage>scrape.damage && tail.damage>scrape.damage);
  const disabled=wall(Math.PI/2,false);
  assert.equal(disabled.damage,0);
  assert.deepEqual(disabled.wear,race().cars[0].wear);
  assert(disabled.impact>0 && disabled.speed<32);
}
{
  const r=race(2), [a,b]=r.cars;
  Object.assign(a,{d:0,s:0,speed:45});
  Object.assign(b,{d:.82,s:4.4,speed:18});
  r.step(dt,[{},{}]);
  assert(a.wear.front>0 && b.wear.rear>0 && !a.wear.rear && !b.wear.front);
  assert(a.wear.wheels[1]>a.wear.wheels[0]);
  assert(b.wear.wheels[2]>b.wear.wheels[3]);
  assert(a.wear.radiator>0 && b.wear.radiator===0);
  assert(a.speed<b.speed);
}
{
  function testCorner(side,brake){
    const r=race(),c=r.cars[0];
    r.hit(c,18,.5,side*.866);
    c.speed=25;run(r,.3,{brake});
    return c;
  }
  const left=testCorner(-1,0),right=testCorner(1,0),underBrakes=testCorner(-1,1);
  assert(left.wear.wheels[0]>=.6 && left.wear.wheels[0]<.98);
  assert(left.wear.wheels[1]<.6 && !left.dnf);
  assert(left.angle<0 && right.angle>0 && Math.abs(left.angle+right.angle)<1e-6);
  assert(underBrakes.angle>0);
  const undamaged=race();
  undamaged.cars[0].speed=25;
  assert(run(undamaged,.3,{brake:1}).speed<underBrakes.speed);
}
{
  const r=race(),c=r.cars[0];c.s=80;c.started=true;
  assert(!canService(c) && !r.service());
  r.hit(c,25,.5,-.866);
  assert(c.wear.wheels[0]===1 && !c.dnf);
  const scar=c.wear.left,healthLoss=c.damage;
  assert(r.resetCar());
  assert(!r.resetCar(),'Repeated resets must not prolong ghost state');
  assert(c.wear.wheels[0]===1 && c.wear.left===scar);
  assert(canService(c) && r.service(c));
  const wait=repairSeconds(c),s=c.s;
  assert.equal(c.serviceTime,wait);
  assert(wait>=30 && wait<=60,'A missing wheel requires a tow and suspension work');
  assert(!r.resetCar() && !r.service());
  run(r,wait-.2,{gas:1});
  assert(c.serviceTime>0 && c.ghost>0 && c.speed===0 && c.s===s && c.lapTime>wait-.3);
  run(r,.25);
  assert(c.serviceTime===0 && c.ghost>0 && !canService(c));
  assert(c.wear.wheels.every(v=>v===0) && c.wear.engine>0 && !c.wear.radiator);
  assert(c.damage<healthLoss && c.wear.left===scar && c.s<=80);
  assert(run(r,2,{gas:1}).speed>9 && c.ghost===0);
}
{
  const r=race(),c=r.cars[0],intact=race();
  r.hit(c,22);
  const initial=c.wear.engine;
  run(r,7,{gas:1});
  assert(c.wear.temp>.35 && c.speed<run(intact,7,{gas:1}).speed && !c.dnf);
  run(r,22,{gas:1});
  assert(c.wear.engine>initial && c.dnf && c.rpm===0 && !c.wear.fire);
  const cool=race(),other=cool.cars[0];cool.hit(other,22);
  run(cool,7,{gas:1});
  const hot=other.wear.temp;
  run(cool,15,{brake:0});
  assert(!other.dnf && other.wear.temp<hot);
}
{
  const r=race(3),[a,b,c]=r.cars;
  a.s=100;b.s=70;c.s=0;
  r.hit(a,42);r.hit(b,36);run(r,.1,[{gas:1},{gas:1},{gas:1}]);
  assert(a.dnf && a.wear.fire && b.dnf && !b.wear.fire);
  assert(!r.resetCar(a) && !r.service(a));
  assert.equal(c.position,1);
  assert(c.speed>0 && a.speed===0 && b.speed===0);
  c.s=straight.length-.01;c.speed=20;c.started=true;
  run(r,.1,[{},null,{gas:1}]);
  assert(c.finishTime>0 && !a.finishTime && !b.finishTime);
}
{
  // Test independent transmission settings, steering, null-slot AI and service.
  const r=race(3),[a,b,c]=r.cars;
  b.manual=true;b.assist=false;
  run(r,4,[{gas:1},{gas:1},null]);
  assert(a.gear>1 && b.gear===1 && c.speed>5);
  r.shift(1,b);assert.equal(b.gear,2);
  r.hit(b,18,.5,.866);
  assert(r.service(b));run(r,1,[{gas:1},{gas:1},null]);
  assert(a.speed>0 && b.speed===0 && c.speed>0);
}
{
  const r=new Race(tracks[0],{count:3,laps:1});
  const [human,bot]=r.cars;
  r.hit(human,44);r.hit(bot,22,.6,.8);
  r.step(dt);
  assert(human.dnf && bot.serviceTime>0);
  while(!bot.finishTime && r.time<200) r.step(dt);
  assert(bot.finishTime>0 && !bot.dnf && human.position===3);
}

{
  const c=race().cars[0],w=c.wear;
  strike(c,8);
  const first=w.skin[0],radiator=w.radiator;
  assert(w.bumper[0]>0 && w.bumper[2]===0);
  strike(c,8);
  assert.equal(w.hits,2);
  assert(w.skin[0]>first*2 && w.radiator>radiator*2);
  assert.equal(w.skin[7],0);
}
{
  const [nose,door,tail]=race(3).cars;
  strike(nose,17);strike(door,17,0,-1);strike(tail,24,-1,0);
  assert(!nose.dnf && nose.wear.radiator>0 && !nose.wear.rear);
  assert(door.dnf && door.wear.failure==='Side intrusion' && !canService(door));
  assert(tail.wear.glass[1]>=.8 && tail.wear.glass[0]<.4 && !tail.wear.radiator);
}
{
  // Garage preset. A tire-only stop leaves both the oil leak and the rub.
  const c=race().cars[0],w=c.wear;
  strike(c,40/2.23694,.54,-.84);
  const panels=structuredClone(w);
  assert(w.wheels[0]>=.6 && w.suspension[0]>.38 && w.frame[0]>.045 && w.oilLeak>.25);
  assert(canService(c,'quick') && repairSeconds(c,'quick')<repairSeconds(c));
  repair(c,'quick');
  assert(!w.wheels[0] && w.suspension[0]>.38 && w.oilLeak>.25);
  Object.assign(c,{speed:30,throttle:0,rpm:1200});
  for(let i=0;i<50/dt;i++)advanceHeat(c,dt);
  assert(w.wheels[0]>=.6 && !w.wheels[1] && w.oil>.1 && !c.dnf);
  repair(c);
  assert(!w.wheels[0] && !w.suspension[0] && !w.oil && !w.oilLeak);
  for(const key of ['skin','bumper','frame','glass'])assert.deepEqual(w[key],panels[key]);
  for(let i=0;i<50/dt;i++)advanceHeat(c,dt);
  assert.equal(w.wheels[0],0);
}
{
  const [hard,easy]=race(2).cars;
  for(const c of [hard,easy]){
    strike(c,20,.54,-.84);
    Object.assign(c,{speed:37,throttle:c===hard?1:0,rpm:c===hard?5800:1200});
    for(let i=0;i<30/dt;i++)advanceHeat(c,dt);
  }
  assert(hard.dnf && hard.wear.failure==='Oil starvation' && !hard.wear.fire);
  assert(!easy.dnf && easy.wear.oil<hard.wear.oil);
}
console.log('Impacts, core fatigue, frame set, steering, tire rub, heat, oil starvation and service passed.');
