import test from 'node:test';
import assert from 'node:assert/strict';
import {OnlineDriving,PARKED_INPUT} from '../public/online-driving.mjs';
import {createCar,stepCar,resolveObstacles} from '../public/physics.mjs';
import {createCity,createCircuit,surfaceAt} from '../public/world.mjs';

const fields=['x','y','heading','vx','vy','speed','slip','rpm','gear','damage','steering','yawRate','skidding','braking','reversing','throttle','reverseTimer','collisionCooldown'];
const stateOf=car=>Object.fromEntries(fields.map(key=>[key,car[key]]));
const progress={target:1,passed:0,laps:0,finished:false,lastGate:0};
const entry=(id,car,extra={})=>({id,car:car.spec.id,color:car.spec.color,name:id,connected:true,ack:0,state:stateOf(car),progress:{...progress},position:id==='self'?1:2,finishedAt:null,penalty:0,...extra});
const snapshot=(car,overrides={})=>({type:'snapshot',roundId:'round-one',serverTime:10000,elapsed:0,countdown:0,phase:'racing',mode:'cruise',track:'city',laps:3,cars:[entry('self',car)],traffic:[],finishRemaining:null,...overrides});
const step=(car,input,dt,world)=>{stepCar(car,input,dt,surfaceAt(world,car.x,car.y));resolveObstacles(car,world.obstacles,world);};
const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<1e-8,`${message}: expected ${expected}, received ${actual}`);
function setup(world=createCity()){
  let time=1000;const car=createCar('metro',1100,1980,0),driving=new OnlineDriving(world,'self',{now:()=>time});
  return{world,car,driving,setTime:value=>time=value,advanceTime:delta=>time+=delta};
}

test('prediction waits for the server countdown and never manufactures lap progress',()=>{
  const h=setup();h.driving.ingest(snapshot(h.car,{phase:'countdown',countdown:3}));
  h.driving.advance({throttle:1},1/60,1);near(h.driving.physical.x,h.car.x,'countdown position');assert.equal(h.driving.pending.length,0);
  h.setTime(1100);const authoritative=snapshot(h.car,{serverTime:10100});h.driving.ingest(authoritative);
  for(let i=0;i<12;i++){h.advanceTime(1000/60);h.driving.advance({throttle:1},1/60,i+2);}
  assert.ok(h.driving.physical.x>h.car.x);assert.equal(h.driving.latest.cars[0].progress.laps,0);assert.equal(h.driving.latest.cars[0].progress.passed,0);
});

test('delayed authority replays only unacknowledged inputs using the actual car physics',()=>{
  for(const world of [createCity(),...['harbor','ridge','airfield'].map(createCircuit)]){
    const h=setup(world),spawn=world.spawn;h.car.x=spawn.x;h.car.y=spawn.y;h.car.heading=spawn.heading;
    h.driving.ingest(snapshot(h.car));const reference=createCar('metro',spawn.x,spawn.y,spawn.heading);
    const controls=[{throttle:1,steer:.2},{throttle:1,steer:.4},{throttle:1,steer:-.1}];let serverState;
    for(let i=0;i<3;i++){
      h.advanceTime(1000/60);h.driving.advance(controls[i],1/60,i+1);step(reference,controls[i],1/60,world);
      if(i===1)serverState=stateOf(reference);
    }
    const before={x:h.driving.player.x,y:h.driving.player.y};
    h.driving.ingest(snapshot(h.car,{serverTime:10000+1000/30,cars:[entry('self',h.car,{ack:2,state:serverState})]}));
    near(h.driving.physical.x,reference.x,`${world.id} replay x`);near(h.driving.physical.y,reference.y,`${world.id} replay y`);near(h.driving.physical.heading,reference.heading,`${world.id} replay heading`);
    assert.deepEqual(h.driving.pending.map(frame=>frame.seq),[3]);near(h.driving.player.x,before.x,'visual x remains continuous');near(h.driving.player.y,before.y,'visual y remains continuous');
  }
});

test('small corrections blend visually while an actual recovery teleport snaps immediately',()=>{
  const h=setup();h.driving.ingest(snapshot(h.car));
  h.setTime(1067);const corrected=entry('self',h.car);corrected.state.x-=30;
  h.driving.ingest(snapshot(h.car,{serverTime:10067,cars:[corrected]}));
  near(h.driving.physical.x,h.car.x-30,'authority position');near(h.driving.player.x,h.car.x,'visual correction starts at old position');
  h.driving.updateVisual(.5);assert.ok(Math.abs(h.driving.player.x-h.driving.physical.x)<.03,'correction converges instead of preserving a drift');
  h.setTime(1134);corrected.state.x-=300;h.driving.ingest(snapshot(h.car,{serverTime:10134,cars:[corrected]}));
  near(h.driving.player.x,corrected.state.x,'recovery snap');near(h.driving.correction.x,0,'recovery clears blending');
});

test('remote interpolation absorbs snapshot jitter and rotates across the angle wrap',()=>{
  const h=setup(),other=createCar('kestrel',1100,1900,Math.PI-.1);
  h.driving.ingest(snapshot(h.car,{cars:[entry('self',h.car),entry('other',other)]}));
  h.setTime(1100);other.x=1200;other.heading=-Math.PI+.1;
  h.driving.ingest(snapshot(h.car,{serverTime:10100,cars:[entry('self',h.car),entry('other',other)]}));
  h.setTime(1150);h.driving.updateVisual(0);const remote=h.driving.racers[0];
  near(remote.x,1150,'100ms interpolation lag');near(Math.abs(remote.heading),Math.PI,'angle takes short path across ±π');
  h.setTime(1500);h.driving.updateVisual(0);near(h.driving.racers[0].x,1200,'remote extrapolation stops at latest authority');
});

test('a large remote recovery does not interpolate a car through buildings',()=>{
  const h=setup(),other=createCar('vector',1100,1900,0);
  h.driving.ingest(snapshot(h.car,{cars:[entry('self',h.car),entry('other',other)]}));
  h.setTime(1100);other.x=1800;h.driving.ingest(snapshot(h.car,{serverTime:10100,cars:[entry('self',h.car),entry('other',other)]}));
  h.setTime(1150);h.driving.updateVisual(0);near(h.driving.racers[0].x,1800,'remote teleport snap');
});

test('link loss discards held controls before a stale-ack reconnect snapshot arrives',()=>{
  const h=setup();h.driving.ingest(snapshot(h.car));
  for(let i=0;i<8;i++){h.advanceTime(1000/60);h.driving.advance({throttle:1},1/60,i+1);}
  assert.ok(h.driving.pending.length>0);h.driving.advance(PARKED_INPUT,1/60,null,{predict:false});assert.equal(h.driving.pending.length,0);
  h.setTime(1500);h.driving.ingest(snapshot(h.car,{serverTime:10500,cars:[entry('self',h.car,{ack:0})]}));
  near(h.driving.physical.x,h.car.x,'pre-disconnect gas was not replayed');near(h.driving.physical.speed,0,'reconnected authority remains parked');
  h.driving.advance({throttle:1},1/60,9);assert.ok(h.driving.pending.length>0);h.driving.resetPrediction();assert.equal(h.driving.pending.length,0,'status loss can clear prediction even when animation frames are suspended');
});

test('stale snapshots stop prediction and finished cars stay under server authority',()=>{
  const h=setup();h.driving.ingest(snapshot(h.car));h.setTime(1800);h.driving.advance({throttle:1},1/60,1);
  near(h.driving.physical.x,h.car.x,'no unlimited prediction on a lost connection');assert.equal(h.driving.pending.length,0);
  h.driving.ingest(snapshot(h.car,{serverTime:10800,cars:[entry('self',h.car,{progress:{...progress,finished:true,laps:3}})]}));
  h.driving.advance({throttle:1},1/60,2);near(h.driving.physical.x,h.car.x,'finished racer must not drive through the result grid');assert.equal(h.driving.pending.length,0);
});

test('snapshots without this driver are ignored and a fresh round clears earlier prediction',()=>{
  const h=setup();assert.equal(h.driving.ingest(snapshot(h.car,{cars:[]})),false);assert.equal(h.driving.player,null);
  h.driving.ingest(snapshot(h.car));h.driving.advance({throttle:1},1/60,10);assert.equal(h.driving.pending.length,1);
  h.setTime(1100);h.driving.ingest(snapshot(h.car,{roundId:'round-two',serverTime:10100,phase:'countdown',countdown:3}));
  assert.equal(h.driving.pending.length,0);assert.equal(h.driving.frames.length,1);assert.equal(h.driving.latest.roundId,'round-two');
});
