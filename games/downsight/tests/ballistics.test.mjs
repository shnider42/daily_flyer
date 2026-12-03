import test from 'node:test';import assert from 'node:assert/strict';import {advance,zeroAngle,groupSize,ShotSimulation} from '../public/ballistics.mjs';import {bufferSize} from '../public/graphics.mjs';
test('flight advances independently of display frame size',()=>{for(const drag of [0,.07,.3]){const start={x:0,y:1.65,z:0},velocity={x:0,y:2,z:-790};const single=advance(start,velocity,1,drag);let split={position:start,velocity};for(let i=0;i<120;i++)split=advance(split.position,split.velocity,1/120,drag);for(const k of ['x','y','z'])assert.ok(Math.abs(single.position[k]-split.position[k])<1e-8);}});
test('gravity and drag affect every projectile',()=>{const p=advance({x:0,y:0,z:0},{x:0,y:0,z:-800},.5,.1);assert.ok(p.position.y<0);assert.ok(p.position.z>-400);assert.ok(p.velocity.z>-800);});
test('zero correction grows with range and slower projectiles',()=>{assert.ok(zeroAngle(100,800)>zeroAngle(50,800));assert.ok(zeroAngle(50,105)>zeroAngle(50,800));});
test('group measurement finds two most distant impacts',()=>assert.equal(groupSize([{x:0,y:0},{x:.03,y:.04},{x:.01,y:.01}]),.05));
test('1440p and retina buffers stay within explicit budgets',()=>{for(const quality of ['low','auto','high'])for(const [w,h,dpr] of [[2560,1440,1],[390,844,3],[1280,720,2]]){const b=bufferSize(w,h,dpr,quality);const cap={low:650000,auto:1550000,high:3000000}[quality];assert.ok(b.width*b.height<=cap);assert.ok(b.width<=w*dpr);}});
test('a shotgun is one scored shot with multiple impacts',()=>{let completed=0;const sim=new ShotSimulation({onComplete:s=>{completed++;assert.equal(s.impacts.length,9);assert.equal(s.score,10);}});const world={hitTest:(a,b)=>a.z>-.5&&b.z<=-.5?{target:{},point:b,score:10}:null,impact:()=>({score:10})};sim.fire({x:0,y:1,z:0},{x:0,y:0,z:-1},{velocity:370,drag:.2,dispersion:0,pellets:9,pelletSpread:0},{});sim.step(.1,world);assert.equal(completed,1);assert.equal(sim.projectiles.length,0);});

function planeWorld(depth,contacts){return {
  hitTest(a,b){
    if(a.z<=-depth||b.z>-depth)return null;
    const t=(-depth-a.z)/(b.z-a.z),point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:-depth};
    return {target:{},point,normal:{x:0,y:0,z:1},localX:point.x,localY:point.y-1,distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
  },
  impact(hit,weapon,context){contacts.push({hit,weapon,context});return {score:8,response:{material:'steel',outcome:'dent',strength:.4}};}
};}
test('target response receives retained impact velocity and actual contact time within the flight step',()=>{
  const contacts=[],events=[],sim=new ShotSimulation({onImpact:hit=>events.push(hit)}),world=planeWorld(30,contacts);
  sim.fire({x:0,y:1,z:0},{x:0,y:0,z:-1},{velocity:300,drag:.2,dispersion:0},{zero:0});
  sim.step(.2,world);
  const expectedTime=-Math.log(1-.2*30/300)/.2;
  assert.equal(contacts.length,1);assert.equal(events.length,1);
  assert.ok(Math.abs(events[0].flightTime-expectedTime)<.00001,'contact was delayed to the end of the substep');
  assert.ok(Math.abs(contacts[0].context.velocity.z-(-294))<.001);
  assert.ok(Math.hypot(...Object.values(contacts[0].context.velocity))<300);
  assert.deepEqual(contacts[0].context.normal,{x:0,y:0,z:1});
  assert.equal(contacts[0].context.localY,contacts[0].hit.point.y-1);
  assert.ok(Math.abs(contacts[0].context.travel-30)<.001);
  assert.deepEqual(events[0].impactVelocity,contacts[0].context.velocity);
  assert.equal(events[0].response.outcome,'dent');
});
test('impact kinematics stay consistent across display cadence and long frames',()=>{
  const results=[];
  for(const dt of [1/144,1/60,1/30,.2]){
    const contacts=[],sim=new ShotSimulation({onImpact:hit=>results.push(hit)}),world=planeWorld(80,contacts);
    sim.fire({x:0,y:1,z:0},{x:0,y:0,z:-1},{velocity:310,drag:.3,dispersion:0},{zero:0});
    for(let i=0;i<200&&sim.projectiles.length;i++)sim.step(dt,world);
    assert.equal(contacts.length,1);
  }
  for(const hit of results){assert.ok(Math.abs(hit.flightTime-results[0].flightTime)<.00001);assert.ok(Math.abs(hit.impactVelocity.z-results[0].impactVelocity.z)<.001);}
});
test('shotgun contacts carry individual pellet velocity with one completion and one shot score',()=>{
  const contacts=[],completed=[],sim=new ShotSimulation({onComplete:shot=>completed.push(shot)}),world=planeWorld(12,contacts);
  const id=sim.fire({x:0,y:1,z:0},{x:0,y:0,z:-1},{id:'remington870',velocity:370,drag:.2,dispersion:0,pellets:9,pelletSpread:0},{zero:0});
  sim.step(.1,world);
  assert.equal(contacts.length,9);assert.equal(completed.length,1);assert.equal(completed[0].score,8);
  for(const {context}of contacts){assert.equal(context.shotId,id);assert.equal(context.pelletCount,9);assert.ok(Math.abs(context.velocity.z)<370);assert.ok(Math.abs(context.velocity.z)>360);}
});
test('a defensively rejected opening has no phantom score or impact and flight continues',()=>{
  const contacts=[],events=[],completed=[],sim=new ShotSimulation({onImpact:hit=>events.push(hit),onComplete:shot=>completed.push(shot)}),world=planeWorld(.5,contacts);
  world.impact=()=>({score:10,response:{outcome:'pass-through',contact:false}});
  sim.fire({x:0,y:1,z:0},{x:0,y:0,z:-1},{velocity:300,drag:0,dispersion:0},{zero:0});sim.step(.1,world);
  assert.equal(events.length,0);assert.equal(completed.length,0);assert.equal(sim.projectiles.length,1);assert.ok(sim.projectiles[0].position.z<-29.9);
  const pending=[...sim.shots.values()][0];assert.equal(pending.hit,false);assert.equal(pending.score,0);assert.equal(pending.impacts.length,0);
  sim.step(9,{hitTest:()=>null});assert.equal(completed.length,1);assert.equal(completed[0].hit,false);assert.equal(completed[0].score,0);
});
