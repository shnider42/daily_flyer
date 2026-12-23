// Deterministic handling tests on a level straight. Isolate individual
// failures rather than using a single health number to infer behavior.
import assert from 'node:assert/strict';
import { Race } from '../public/sim.js';
import { tracks } from '../public/tracks.js';
import { repairSeconds } from '../public/damage.js';

const straight={width:36,length:1000,at:s=>({x:0,z:-s,y:0,curve:0,heading:0,bank:0})};
const dt=1/120;
function advance(r,time,input={}) {
  for(let i=0;i<Math.round(time/dt);i++)r.step(dt,input);
}
function drive(wear,input={},speed=27,assist=true) {
  const r=new Race(straight,{count:1,assist});
  const c=r.cars[0];
  c.speed=speed;
  Object.assign(c.wear,wear);
  advance(r,.5,input);
  return c;
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);

{
  const clean=drive({});
  assert.equal(clean.angle,0);
  for(const assist of [true,false]){
    const right=drive({rack:.55},{},27,assist),left=drive({rack:-.55},{},27,assist);
    assert(right.d>.1 && left.d<-.1);
    near(right.d,-left.d);
  }
  // Equal displacement of both left pickups makes the body dog-track even
  // with almost no rotational motion.
  const frame=drive({frame:[.8,0,.8,0]});
  assert(frame.sideSpeed < -1 && frame.d<-.5 && Math.abs(frame.angle)<.02);
  const bent={suspension:[0,0,.65,0]};
  assert(drive(bent,{gas:1}).yawRate>drive(bent).yawRate*1.7);
  const input={steer:.8,gas:1},base=drive({},input);
  assert(drive({springs:[.7,0]},input).angle<base.angle);
  assert(drive({springs:[0,.7]},input).slip>base.slip+.05);
}

{
  const stop={brake:1};
  const normal=drive({},stop),caliper=drive({brakes:[.6,0,0,0]},stop);
  const fronts=drive({brakes:[.9,0,0,0]},stop),rears=drive({brakes:[0,0,.9,0]},stop);
  assert(caliper.d>.3 && caliper.speed>normal.speed);
  assert(fronts.speed>rears.speed && rears.speed>normal.speed);
  assert(fronts.slip>.6 && Math.abs(fronts.d)<.01);
  // A burst hose cannot take the mechanical handbrake with it.
  const parking={handbrake:true};
  near(drive({},parking).speed,drive({brakes:[1,0,1,0]},parking).speed);

  const gas={gas:1};
  const healthy=drive({},gas,0),weak=drive({axle:[.8,0]},gas,0),broken=drive({axle:[1,0]},gas,0);
  assert(weak.speed<healthy.speed*.7 && weak.rpm>healthy.rpm);
  assert.equal(broken.speed,0);
  assert(broken.rpm>6000);
}

{
  // Equal masses, with the same incoming speed. Aim the nose at three
  // different points on the other car's left side.
  function contact(ds,angle=Math.PI/2,dy=3.17){
    const r=new Race(straight,{count:2});
    const [a,b]=r.cars;
    Object.assign(a,{s:0,d:0,speed:21,angle});
    Object.assign(b,{s:ds,d:dy});
    r.contact(a,b,ds);
    return [a,b];
  }
  const [nose,door]=contact(0);
  assert.equal(nose.wear.zone,0);
  assert.equal(door.wear.zone,3);
  near(door.yawRate,0);
  const [,front]=contact(-1.4),[,rear]=contact(1.4);
  assert.equal(front.wear.zone,1);
  assert.equal(rear.wear.zone,5);
  assert(front.yawRate>1 && rear.yawRate< -1);
  assert(front.wear.mph<door.wear.mph);
  const [one,two]=contact(4.45,.4,.32),[mirror,other]=contact(4.45,-.4,-.32);
  assert.equal(one.wear.zone,1);
  assert.equal(mirror.wear.zone,2);
  near(two.yawRate,-other.yawRate);
  near(one.speed,mirror.speed);

  const r=new Race(straight,{count:1});
  const c=r.cars[0];
  r.hit(c,12,1,0);
  r.hit(c,10,1,0);
  assert.equal(c.wear.hits,1);
  r.hit(c,10,-1,0);
  assert.equal(c.wear.hits,2);
  assert(c.wear.front>0 && c.wear.rear>0);
}

{
  // A broken car still moves, but it cannot score by sliding over the line.
  const r=new Race(straight,{count:2,laps:1});
  const [c,b]=r.cars;
  Object.assign(c,{speed:31,sideSpeed:2,angle:.06,yawRate:.85,s:999.5,d:0,started:true});
  Object.assign(b,{s:999.5,d:0,speed:23,started:true});
  r.hit(c,44);
  const before=Math.hypot(c.speed,c.sideSpeed);
  assert(c.dnf && before>30);
  advance(r,.25,[{gas:1,steer:1},{}]);
  assert(c.s>1000 && c.speed>0 && c.angle>.1 && c.slip>0);
  assert(Math.hypot(c.speed,c.sideSpeed)<before);
  assert.equal(c.retiredS,999.5);
  assert(!c.finishTime && !c.completed && b.finishTime && b.damage===0);
  advance(r,8);
  const stopped=c.s;
  advance(r,.5,{gas:1});
  assert(c.speed===0 && c.sideSpeed===0 && c.yawRate===0 && c.s===stopped);
}

{
  const r=new Race(straight,{count:1}),c=r.cars[0];
  r.hit(c,18,.54,-.84);
  const w=c.wear;
  const time=repairSeconds(c,'quick');
  assert(time<repairSeconds(c));
  assert(!r.service(c,'invalid') && r.service(c,'quick') && c.serviceKind==='quick');
  advance(r,time+.1);
  assert(w.wheels[0]===0 && w.suspension[0]>.38 && Math.abs(w.rack)>.1);
  const bent=w.frame.slice();
  assert(r.service(c) && c.serviceKind==='full');
  advance(r,c.serviceTime+.1);
  assert(!w.suspension[0] && !w.rack && !c.serviceKind);
  assert.deepEqual(w.frame,bent);
  assert(w.frame[0]>0);

  // A fresh full stop does not let the AI drive as though its frame were
  // straight. It must still be able to drive home on each layout.
  for(const t of tracks){
    const race=new Race(t,{count:2,laps:1});
    const bot=race.cars[1];
    race.hit(bot,22.35,.54,.84);
    race.step(dt);
    assert(bot.serviceTime>0);
    while(!bot.finishTime && race.time<210)race.step(dt);
    assert(bot.finishTime && !bot.dnf && bot.wear.frame[1]>0,t.name);
  }
}
console.log('Steering, frame thrust, springs, brake circuits, half-shafts, contact points, retirement and repairs passed.');
