import assert from 'node:assert/strict';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';
import {courseKey,upcoming} from '../public/track-walk.js';
import {wallDistance} from '../public/landmarks.js';

const dt=1/120;
// Test-only steering controller. A rider now needs to turn through a bend.
// Aim at a point ahead and compute the steering to intercept that line.
function pilot(t,b,throttle={}){
 const p=t.at(b.s),look=t.at(b.s+Math.max(5,b.speed*.78+2.8));
 const dx=look.x-p.x-b.d*Math.cos(p.heading),dz=look.z-p.z-b.d*Math.sin(p.heading);
 const error=Math.atan2(dx,-dz)-p.heading-b.angle;
 const steer=Math.sin(error)*2*(4.6+b.speed*b.speed/16.4)/Math.max(.5,Math.hypot(dx,dz));
 return {...throttle,steer:Math.max(-1,Math.min(1,steer))}
}
function step(r,t,controls={}){
 for(let i=0;i<Math.round(t*120);i++)r.step(dt,typeof controls==='function'?controls():controls)
}
for(const track of tracks){
 const race=new Race(track,{count:1,manual:true}),c=race.cars[0];
 const action=a=>race.driverAction(a);
 assert(!action('bike'));
 c.speed=3;assert(!action('exit'));c.speed=0;
 c.serviceTime=2;assert(!action('exit'));c.serviceTime=0;
 Object.assign(c,{s:track.length-2,started:true});
 const start=c.s;
 race.hit(c,8,1,0);
 const damage=structuredClone(c.wear);
 assert(action('exit'));assert(!action('exit'));assert(!race.resetCar()&&!race.service());
 race.shift(1);assert.equal(c.gear,1);
 step(race,1.5,{gas:1,steer:.016});
 assert(c.rider.s>track.length&&c.rider.side>0);
 assert(action('bike'));
 step(race,6,()=>pilot(track,c.rider,{handbrake:true}));
 const cyclist=c.rider;
 assert(cyclist.sprint&&cyclist.energy<.6&&cyclist.speed>8&&cyclist.cadence>90);
 assert(!action('walk'));
 step(race,2,()=>pilot(track,c.rider,{tuck:true}));
 assert(cyclist.tuck&&!cyclist.sprint&&cyclist.cadence<.01&&cyclist.energy>.58);
 step(race,10,()=>pilot(track,c.rider,{handbrake:true}));assert(cyclist.spent&&!cyclist.sprint);
 step(race,5,{brake:1});assert(cyclist.speed<.1);assert(action('walk'));
 assert.equal(c.completed,0);assert.equal(c.s,start);assert(c.lapTime>24);
 assert.deepEqual(c.wear,damage);assert(action('return'));assert(!c.rider);
 assert(c.ghost>0&&c.s===start&&!c.finishTime);
 step(race,2,{gas:1});assert(c.completed===1&&c.lastInterrupted&&!c.bestLap&&!c.interrupted);
 assert(!action('exit'));
 // Rider and car remain independent even over a full circuit.
 const r=new Race(track,{count:1});r.driverAction('exit');r.driverAction('bike');
 const b=r.cars[0].rider;
 for(let i=0;i<120*580&&b.s<track.length;i++){
  r.step(dt,pilot(track,b,{gas:1}));
  assert(!b.fall,track.name+' fell at '+b.s);
  assert(Math.abs(b.d)<=wallDistance(track,b.s,b.d));
  assert(Number.isFinite(b.cycle)&&Number.isFinite(b.lean)&&b.speed>=0)
 }
 assert(b.s>=track.length,track.name+' could not complete bicycle lap');
 assert(!r.cars[0].started&&!r.cars[0].completed);
 r.driverAction('return');
 r.hit(r.cars[0],62);assert(!r.driverAction('exit'));step(r,7);
 assert(r.driverAction('exit'));assert(r.driverAction('bike'));step(r,1,{gas:1});
 assert(r.driverAction('return')&&r.cars[0].dnf&&!r.resetCar());
}
{
 const race=new Race(tracks[3],{count:2}),parked=race.cars[0].s;
 for(const c of race.cars){race.driverAction('exit',c);race.driverAction('bike',c);Object.assign(c.rider,{s:90-c.id*4,speed:13,d:.2})}
 const [lead,behind]=race.cars.map(c=>c.rider);
 step(race,2,[{gas:1},{gas:1}]);
 assert(lead.draft===0&&behind.draft>.5&&behind.speed>lead.speed);
 step(race,.5,[null,null]);assert(!lead.sprint&&lead.effort===0);
 assert.equal(race.cars[0].s,parked);
}
for(const track of [tracks[1],tracks[3]]){
 assert.notEqual(courseKey(track),String(track.id));
 for(const t of track.turns)assert(upcoming(track,t.s-65,200),t.name)
}
console.log('Track walks, bicycle laps, timing, drafting, dismounts, energy, parked cars and DNF passed.');

// The car and lap remain intact while falls play out. Ignore all movement
// and refuse a remount until the player explicitly gets up.
for(const t of tracks){
 const r=new Race(t,{count:1}),c=r.cars[0],parked=c.s;
 assert(!r.driverAction('ebike'));
 assert(r.driverAction('exit')&&r.driverAction('ebike'));
 const rider=c.rider;
 assert(rider.electric);
 step(r,6,()=>pilot(t,rider,{gas:1}));
 assert(rider.speed>19.7&&!rider.fall);
 step(r,3,()=>pilot(t,rider,{gas:1,handbrake:true}));
 assert(rider.speed>27&&rider.energy<.65);
 const charge=rider.energy;
 step(r,.45,{brake:1});assert(rider.energy>charge);
 assert(!r.driverAction('walk')&&r.driverAction('bail'));
 const f=rider.fall;
 assert(f.kind==='bail'&&f.mph>45);
 assert(!r.driverAction('stand')&&!r.driverAction('bail')&&!r.driverAction('bike'));
 const cycle=rider.cycle;
 step(r,7,{gas:1,handbrake:true,steer:-1});
 assert.equal(rider.cycle,cycle);assert(rider.fall===f&&f.travel>20&&rider.speed===0);
 assert(!c.started&&!c.completed&&c.s===parked);
 assert(r.driverAction('stand')&&rider.mode==='foot'&&!rider.electric&&!rider.fall);
 assert(r.driverAction('bike')&&!rider.electric);
 assert(r.driverAction('return')&&c.s===parked)
}
{
 // A car at speed strikes a walker across the timing line. A rejoining
 // driver has brief protection. The through-car keeps speed and position.
 const race=new Race(tracks[2],{count:2});
 const [c,other]=race.cars;
 race.driverAction('exit');
 const r=c.rider;
 Object.assign(r,{s:race.track.length+.9,d:0,grace:0});
 Object.assign(other,{s:-1.7,d:0,speed:61,angle:0,gear:5});
 race.step(dt,[{},{}]);
 assert(r.fall?.kind==='traffic'&&r.fall.mph>130&&other.speed>60&&!other.damage);
 step(race,7, [{},{}]);assert(race.driverAction('stand'));
 Object.assign(other,{s:r.s-1,d:r.d,speed:30,angle:0});
 race.step(dt,[{},{}]);assert(!r.fall&&r.grace>0)
}
{
 const race=new Race(tracks[4],{count:2});
 for(const c of race.cars){
  race.driverAction('exit',c);race.driverAction('ebike',c);
  Object.assign(c.rider,{s:250+c.id,d:0,speed:c.id?9:21,grace:0})
 }
 race.step(dt,[{},{}]);
 const riders=race.cars.map(c=>c.rider);
 assert(riders.every(r=>r.fall?.kind==='bike'));
 assert.notEqual(riders[0].fall.seed,riders[1].fall.seed)
}
for(const kind of ['wall','slide']){
 const race=new Race(tracks[1],{count:1});
 race.driverAction('exit');race.driverAction('ebike');
 const r=race.cars[0].rider;
 Object.assign(r,kind==='wall'?{s:34,d:10.4,angle:.17,side:4.8,speed:28}:{s:2449,d:0,side:0,speed:29});
 step(race,.8,{gas:1,steer:kind==='wall'?1:-1});
 assert.equal(r.fall?.kind,kind)
}
console.log('Electric assist, boost, regeneration, manual recovery, slides, traffic and bike collisions passed.');
