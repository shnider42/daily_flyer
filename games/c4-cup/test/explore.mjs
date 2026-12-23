import assert from 'node:assert/strict';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';
import {courseKey,upcoming} from '../public/track-walk.js';
import {wallDistance} from '../public/landmarks.js';

const dt=1/120;
function step(r,t,controls={}){
 for(let i=0;i<Math.round(t*120);i++)r.step(dt,controls)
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
 step(race,1.5,{gas:1,steer:.33});
 assert(c.rider.s>track.length&&c.rider.side>0);
 assert(action('bike'));
 step(race,6,{handbrake:true});
 const cyclist=c.rider;
 assert(cyclist.sprint&&cyclist.energy<.6&&cyclist.speed>8&&cyclist.cadence>90);
 assert(!action('walk'));
 step(race,2,{tuck:true});
 assert(cyclist.tuck&&!cyclist.sprint&&cyclist.cadence<.01&&cyclist.energy>.58);
 step(race,10,{handbrake:true});assert(cyclist.spent&&!cyclist.sprint);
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
  r.step(dt,{gas:1,steer:Math.max(-1,Math.min(1,-.28*b.d))});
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
