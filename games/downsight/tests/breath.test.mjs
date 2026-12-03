import test from 'node:test';
import assert from 'node:assert/strict';
import {BreathControl} from '../public/breath.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);

test('breath starts full and settles gradually without ever locking aim perfectly',()=>{
  const breath=new BreathControl();assert.equal(breath.snapshot.reserve,1);assert.equal(breath.snapshot.phase,'idle');
  breath.setRequested(true);assert.equal(breath.snapshot.holding,true);assert.equal(breath.snapshot.swayMultiplier,1);
  breath.tick(.15,{aiming:true});const first=breath.snapshot;
  breath.tick(.35,{aiming:true});const settled=breath.snapshot;
  assert.ok(first.swayMultiplier<1&&first.swayMultiplier>settled.swayMultiplier);
  assert.ok(settled.swayMultiplier>.1&&settled.swayMultiplier<.4);
  assert.ok(settled.reserve<1&&settled.reserve>0);
  assert.deepEqual(breath.drainEvents().map(e=>e.phase),['hold']);
});

test('exhaustion releases the hold and held input cannot repeatedly restart it',()=>{
  const breath=new BreathControl();breath.setRequested(true);breath.tick(5.5,{aiming:true});
  const exhausted=breath.snapshot;
  assert.equal(exhausted.holding,false);assert.equal(exhausted.reserve,0);assert.equal(exhausted.phase,'exhausted');assert.equal(exhausted.requiresRelease,true);assert.ok(exhausted.swayMultiplier>1);
  breath.tick(30,{aiming:true});breath.setRequested(true);breath.tick(3,{aiming:true});
  assert.equal(breath.snapshot.reserve,1);assert.equal(breath.snapshot.holding,false);assert.equal(breath.snapshot.requiresRelease,true);
  assert.deepEqual(breath.drainEvents().map(e=>e.phase),['hold','exhausted','recovered']);
  breath.setRequested(false);breath.setRequested(true);assert.equal(breath.snapshot.holding,true);
});

test('releasing early gives a controlled recovery and replenishes the spent reserve',()=>{
  const breath=new BreathControl();breath.setRequested(true);breath.tick(2,{aiming:true});const reserve=breath.snapshot.reserve;
  breath.release();assert.equal(breath.snapshot.phase,'recovering');assert.equal(breath.snapshot.requested,false);assert.equal(breath.snapshot.holding,false);
  breath.tick(.2,{aiming:true});near(breath.snapshot.reserve,reserve);
  breath.tick(2,{aiming:true});assert.ok(breath.snapshot.reserve>reserve&&breath.snapshot.reserve<1);
  breath.tick(20);assert.equal(breath.snapshot.phase,'idle');assert.equal(breath.snapshot.reserve,1);assert.equal(breath.snapshot.swayMultiplier,1);
  assert.deepEqual(breath.drainEvents().map(e=>e.phase),['hold','release','recovered']);
});

test('movement spends breath faster and leaves more sway than stationary aim',()=>{
  const still=new BreathControl(),moving=new BreathControl();still.setRequested(true);moving.setRequested(true);
  still.tick(1,{aiming:true});moving.tick(1,{aiming:true,moving:true});
  assert.ok(moving.snapshot.reserve<still.snapshot.reserve);assert.ok(moving.snapshot.swayMultiplier>still.snapshot.swayMultiplier);
  moving.tick(3,{moving:true,aiming:true});still.tick(3,{aiming:true});
  assert.equal(moving.snapshot.holding,false);assert.equal(still.snapshot.holding,true);
});

test('breath integration is independent of frame partition across exhaustion and recovery',()=>{
  const coarse=new BreathControl(),fine=new BreathControl();coarse.setRequested(true);fine.setRequested(true);
  coarse.tick(9,{aiming:true});for(let i=0;i<1080;i++)fine.tick(1/120,{aiming:true});
  for(const key of ['reserve','holdSeconds','swayMultiplier','recoveryRemaining'])near(coarse.snapshot[key],fine.snapshot[key]);
  assert.equal(coarse.snapshot.phase,fine.snapshot.phase);assert.equal(coarse.snapshot.requiresRelease,fine.snapshot.requiresRelease);
  assert.deepEqual(coarse.drainEvents().map(e=>e.phase),fine.drainEvents().map(e=>e.phase));
});

test('an early re-hold request waits for recovery and does not erase the reserve cost',()=>{
  const breath=new BreathControl();breath.setRequested(true);breath.tick(4.8,{aiming:true});breath.release();breath.setRequested(true);
  assert.equal(breath.snapshot.holding,false);breath.tick(.3,{aiming:true});assert.equal(breath.snapshot.holding,false);
  breath.tick(1.5,{aiming:true});assert.equal(breath.snapshot.holding,true);assert.ok(breath.snapshot.reserve<.31);
  breath.tick(3,{aiming:true});assert.equal(breath.snapshot.holding,false);assert.equal(breath.snapshot.requiresRelease,true);
});

test('pause-style release produces no further holding until fresh intent',()=>{
  const breath=new BreathControl();breath.setRequested(true);breath.tick(.8,{aiming:true});breath.release();
  const paused=breath.snapshot;
  assert.deepEqual(breath.snapshot,paused);assert.equal(paused.requested,false);
  breath.tick(1,{aiming:true});assert.equal(breath.snapshot.holding,false);
  breath.reset();assert.equal(breath.snapshot.reserve,1);assert.equal(breath.snapshot.phase,'idle');assert.deepEqual(breath.drainEvents(),[]);
});

test('invalid deltas and malformed preferences cannot create unbounded breath state',()=>{
  const breath=new BreathControl({maxHoldSeconds:Infinity,settleSeconds:NaN,recoverySeconds:-4});
  breath.setRequested(true);const before=breath.snapshot;
  for(const dt of [NaN,Infinity,-10,0])breath.tick(dt);assert.deepEqual(breath.snapshot,before);
  breath.tick(1000,{moving:true,aiming:true});const s=breath.snapshot;
  assert.equal(s.holding,false);assert.ok(s.reserve>=0&&s.reserve<=1);assert.ok(Number.isFinite(s.swayMultiplier));
  assert.equal(breath.drainEvents().filter(e=>e.phase==='exhausted').length,1);
});
