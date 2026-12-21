import assert from 'node:assert/strict';
import {courses,start,recover,laneAt} from '../site/physics.js';
import {grid,raceStep} from '../site/race.js';

const dt=1/120;
const setup=(course,rivals=0,traffic=true)=>{
  const p=start(course),settings={rivals,traffic,seed:14121,skill:'sport'};
  const pack=grid(course,p,settings);
  // Isolate traffic from the random chance of a prolonged ejection.
  for(const r of [p,...pack])r.wreckOverride={};
  const advance=(t,input={})=>raceStep(p,pack,course,input,settings,t);
  return {p,settings,pack,advance};
};
const [plunge,alpine]=courses;

// Switching from pause in either mode creates the stream a safe distance
// beyond the leader. Switching it off removes collision bodies immediately.
for(const rivals of [0,4]){
  const {p,pack,settings,advance}=setup(alpine,rivals,false);
  advance(1);
  assert.equal(p.cars,undefined);
  settings.traffic=true;
  advance(dt);
  assert.ok(p.cars[0].s>Math.max(...[p,...pack].map(r=>r.s))+82);
  p.cars[0].s=p.s+1;p.x=p.cars[0].x;
  settings.traffic=false;
  advance(dt);
  assert.ok(!p.crashed&&!p.cars);
}

// A player behind the pack still gets cars promptly after enabling the
// switch. Nothing can appear too close to a racer on the final straight.
{
  const {p,pack,settings,advance}=setup(alpine,2,false);
  Object.assign(pack[0],{s:alpine.length-6,v:29});
  Object.assign(pack[1],{s:310,v:16});
  settings.traffic=true;
  advance(dt);
  assert.ok(p.cars[0].s<105);
  for(const r of pack)for(const car of p.cars){
    const gap=car.s-r.s;
    assert.ok(gap< -23||gap>2*(r.v+car.v)-1);
  }
}

// Head-on closure includes both speeds. Car and board travel the same
// distance to contact at all display rates, including sub-tick refreshes.
function collide(rate){
  const {p,advance}=setup(plunge);
  const car=p.cars[0];
  Object.assign(p,{x:car.x+.09,v:15});
  let count=0;
  while(!p.crashed&&count++<rate*6)advance(1/rate,{tuck:true});
  assert.equal(p.impact?.kind,'car');
  assert.ok(p.impact.normal>p.v+5&&car.brake>0);
  assert.equal(p.impact.side,-1);
  const result=[p.s,p.v,p.impact.normal];
  recover(p,plunge);
  advance(dt);
  assert.ok(p.clearUntil>p.time&&!p.crashed&&p.cars.includes(car));
  return result;
}
const reference=collide(60);
for(const rate of [24,30,75,120,144])assert.deepEqual(collide(rate),reference);

// A close mirror brush causes a single kick outward. Straight down the
// middle remains clear on open road. Riders hit in the other lane fall.
{
  const {p,advance}=setup(alpine);
  const car=p.cars[0];
  Object.assign(car,{s:car.length*.5+.2});
  Object.assign(p,{x:car.x+car.width*.5+.22,v:18});
  advance(dt);
  assert.ok(p.contact>.9&&p.vx>.5&&p.v<17&&!p.crashed);
  advance(.1);
  assert.ok(p.v>15&&!p.crashed);
}
{
  const {p,pack,advance}=setup(alpine,2);
  const car=p.cars[0];
  car.s=8;
  Object.assign(pack[0],{s:6,x:car.x,v:20});
  advance(dt);
  assert.equal(pack[0].impact?.kind,'car');
  advance(.65);
  assert.ok(!p.crashed&&car.s<p.s);
}

// The blue road has a safe passing lane. No car may enter a narrow cut,
// leave the paved road, reverse, or overtake a slower car in front.
for(const c of courses){
  const {p,pack,advance}=setup(c,6);
  assert.ok(new Set(p.cars.map(car=>car.type)).size>=2);
  assert.ok(Math.max(...p.cars.map(car=>car.v))-Math.min(...p.cars.map(car=>car.v))>5);
  if(!c.forks&&c!==plunge)continue;
  const routes=new Set(),first=new Map();
  for(let i=0;i<1200&&!pack.every(b=>b.finished);i++){
    advance(.25,{brake:true});
    let last=-Infinity;
    for(const car of p.cars){
      const lane=laneAt(c,car.s,car.lane);
      if(car.lane)routes.add(car.lane);
      assert.ok(!lane.cut&&Math.abs(car.x-lane.center)+car.width*.5<lane.width*.5);
      assert.ok(car.v>0&&Math.abs(car.yaw)<.32);
      assert.ok(car.s-last>=8-1e-6);
      if(first.has(car))assert.ok(car.s<first.get(car));
      first.set(car,car.s);
      last=car.s;
    }
  }
  if(c.forks?.length)assert.equal(routes.size,2);
  assert.ok(pack.every(r=>r.finished),c.name);
  assert.ok(pack.some(r=>!r.crashes),c.name);
}
console.log('Verified traffic switches, closure speed, mirror contact, AI avoidance, vehicle spacing and blue-only routes.');
