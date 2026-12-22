// Run with node test/damage.mjs. Tests operate on the same deterministic
// vehicle code used by the race server and local player.
import assert from 'node:assert/strict';
import { Race } from '../public/sim.js';
import { canService, repairSeconds } from '../public/damage.js';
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
  assert(nose.wear.front>0 && nose.wear.rear===0 && nose.wear.engine>.5);
  assert(tail.wear.front===0 && tail.wear.rear>0 && tail.wear.radiator===0);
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
  assert(wait>=6 && wait<=15);
  assert(!r.resetCar() && !r.service());
  run(r,wait-.2,{gas:1});
  assert(c.serviceTime>0 && c.ghost>0 && c.speed===0 && c.s===s && c.lapTime>wait-.3);
  run(r,.25);
  assert(c.serviceTime===0 && c.ghost>0 && !canService(c));
  assert(c.wear.wheels.every(v=>v===0) && !c.wear.engine && !c.wear.radiator);
  assert(c.damage<healthLoss && c.wear.left>0 && c.s<=80);
  assert(run(r,2,{gas:1}).speed>9 && c.ghost===0);
}
{
  const r=race(),c=r.cars[0],intact=race();
  r.hit(c,22);
  const initial=c.wear.engine;
  run(r,7,{gas:1});
  assert(c.wear.temp>.35 && c.speed<run(intact,7,{gas:1}).speed && !c.dnf);
  run(r,22,{gas:1});
  assert(c.wear.engine>initial && c.dnf && c.speed===0 && !c.wear.fire);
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
  r.hit(human,44);r.hit(bot,26,.6,.8);
  r.step(dt);
  assert(human.dnf && bot.serviceTime>0);
  while(!bot.finishTime && r.time<200) r.step(dt);
  assert(bot.finishTime>0 && !bot.dnf && human.position===3);
}
console.log('Crash zones, flats, steering pull, cooling, service, DNF and multiplayer controls passed.');
