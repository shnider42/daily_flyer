import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_SPECS, createCar, stepCar, vehicleStats, resolveObstacles, resolveCarCollision, drivePath } from '../public/physics.mjs';

const run = (car, input, seconds, dt = 1 / 60, surface = 1) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) stepCar(car, input, dt, surface);
  return car;
};

test('all six cars accelerate forward, remain finite, and have distinct character', () => {
  const speeds = CAR_SPECS.map(spec => run(createCar(spec), {throttle:1}, 10).speed);
  assert.equal(new Set(speeds.map(Math.round)).size, 6);
  assert.ok(speeds[0] > 330 && speeds[0] < CAR_SPECS[0].topSpeed * 1.04);
  assert.ok(speeds[5] > speeds[0] * 1.4);
});

test('steer direction is intuitive; reverse steering follows a real car', () => {
  const right = run(createCar(), {throttle:1,steer:1}, .8);
  const left = run(createCar(), {throttle:1,steer:-1}, .8);
  assert.ok(right.heading > 0 && right.y > 0);
  assert.ok(left.heading < 0 && left.y < 0);
  const reverse = run(createCar(), {brake:1,steer:1}, 1.4);
  assert.ok(reverse.speed < -20 && reverse.heading < 0);
});

test('braking stops a moving car and a continued brake press selects reverse', () => {
  const car = run(createCar(), {throttle:1}, 3);
  const initial = car.speed;
  run(car, {brake:1}, .55);
  assert.ok(car.speed < initial * .5);
  run(car, {brake:1}, 2);
  assert.ok(car.speed < -30 && car.reversing);
});

test('fixed substeps preserve behavior across 30 and 60 Hz', () => {
  const a = run(createCar('kestrel'), {throttle:.85,steer:.3}, 6, 1/30);
  const b = run(createCar('kestrel'), {throttle:.85,steer:.3}, 6, 1/60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .001);
  assert.ok(Math.abs(a.speed - b.speed) < .001);
});

test('handbrake creates slip that recovers when released', () => {
  const car = run(createCar('kestrel'), {throttle:1}, 3);
  run(car, {throttle:.5,steer:.8,handbrake:true}, .5);
  const drift = Math.abs(car.slip);
  assert.ok(drift > .16 && car.skidding);
  run(car, {throttle:.5}, 1);
  assert.ok(Math.abs(car.slip) < drift * .3);
});

test('upgrades and off-road surfaces change actual dynamics', () => {
  const base = createCar('metro');
  const upgraded = createCar('metro', 0,0,0,{engine:3,tires:3,brakes:3,weight:3});
  run(base,{throttle:1},4);run(upgraded,{throttle:1},4);
  assert.ok(upgraded.speed > base.speed * 1.12);
  assert.ok(upgraded.stats.grip > base.stats.grip);
  const grass = run(createCar('metro'),{throttle:1},4,1/60,.6);
  assert.ok(grass.speed < base.speed * .9);
  assert.ok(vehicleStats(CAR_SPECS[0],{}, {gearing:.8}).accel > base.stats.accel);
});

test('a wall collision separates a car, reduces speed, and accumulates modest damage', () => {
  const car = createCar('metro',91,100,0);
  car.vx=200;car.speed=200;
  const impact=resolveObstacles(car,[{x:100,y:50,w:50,h:100}],{width:500,height:500});
  assert.ok(impact > 100 && car.x < 90);
  assert.ok(car.vx <= 0 && car.damage > 0 && car.damage < 12);
});

test('colliding vehicles separate and exchange velocity', () => {
  const a=createCar('metro',100,100), b=createCar('metro',125,100);
  a.vx=200;a.speed=200;
  const impact=resolveCarCollision(a,b);
  assert.ok(impact>100 && b.vx>0 && a.vx<200);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius);
});

test('AI completes successive loops of a circuit without stuck corners', () => {
  const path=[{x:200,y:200},{x:900,y:200},{x:1050,y:350},{x:1050,y:700},{x:900,y:850},{x:200,y:850},{x:100,y:700},{x:100,y:350}];
  const car=createCar('metro',200,200,0);
  for(let frame=0;frame<60*60;frame++)stepCar(car,drivePath(car,path,{targetSpeed:330}),1/60);
  assert.ok(car.aiLaps>=2, `only ${car.aiLaps} laps; target=${car.aiTarget}, x=${car.x},y=${car.y}`);
  assert.ok(car.x>-100&&car.x<1250&&car.y>0&&car.y<1050);
});
