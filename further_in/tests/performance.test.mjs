import assert from 'node:assert/strict';
import test from 'node:test';
import {FramePacer,FramePerformance} from '../dist/performance.mjs';

function session(options) {
  const frames=new FramePerformance(options);
  let now=0;
  frames.reset(now);
  frames.sample(now);
  return {
    frames,
    advance(duration,fps=60,options) {
      const end=now+duration;
      while(now<end-.001) {
        now+=1000/fps;
        frames.sample(now,options);
      }
      return frames.scale;
    },
    hitch(duration) {now+=duration;return frames.sample(now);},
    time() {return now;},
  };
}

test('warmup and one isolated long frame never lower resolution',()=>{
  const run=session();
  run.advance(1900,25);
  assert.equal(run.frames.scale,1);
  run.frames.reset(run.time());
  run.advance(4000);
  run.hitch(180);
  run.advance(4000);
  assert.equal(run.frames.scale,1);
  assert.equal(run.frames.summary().longFrames,1);
  assert.equal(run.frames.summary().worstMs,180);
});

test('sustained slow rendering lowers resolution with a cooldown and a floor',()=>{
  const run=session();
  run.advance(4200,35);
  assert.equal(run.frames.scale,.85);
  run.advance(2000,35);
  assert.equal(run.frames.scale,.85,'a second window is still inside the cooldown');
  run.advance(2200,35);
  assert.equal(run.frames.scale,.7);
  run.advance(24000,35);
  assert.equal(run.frames.scale,.5);
});

test('recovery requires sustained good pacing and restores quality gradually',()=>{
  const run=session();
  run.advance(4200,35);
  assert.equal(run.frames.scale,.85);
  run.advance(8000);
  assert.equal(run.frames.scale,.85);
  run.advance(5000);
  assert.equal(run.frames.scale,.95);
  run.advance(14000);
  assert.equal(run.frames.scale,1);
});

test('large foreground hitches affect recent FPS without changing quality',()=>{
  const run=session();
  run.advance(4000);
  run.hitch(900);
  const immediately=run.frames.summary();
  assert(immediately.fps<50,'a foreground stall must be included in displayed FPS');
  assert.equal(immediately.samples,240);
  assert.equal(immediately.scale,1);
  run.advance(4000);
  const stats=run.frames.summary();
  assert.equal(stats.gaps,1);
  assert.equal(stats.longFrames,1);
  assert(Math.abs(stats.worstMs-900)<.01);
  assert(Math.abs(stats.fps-60)<.01);
  assert(Math.abs(stats.p95Ms-1000/60)<.01);
  assert.equal(stats.scale,1);
});

test('repeated severe foreground gaps lower resolution after warmup',()=>{
  const run=session();
  for(let i=0;i<6;i++)run.hitch(300);
  assert.equal(run.frames.scale,1,'startup is excluded even with a very slow renderer');
  for(let i=0;i<3;i++)run.hitch(300);
  assert.equal(run.frames.scale,.85);
  for(let i=0;i<9;i++)run.hitch(300);
  assert.equal(run.frames.scale,.85,'cooldown also applies to severe gaps');
  run.hitch(300);
  assert.equal(run.frames.scale,.7);
});

test('one isolated one-second hitch does not lower resolution',()=>{
  const run=session();
  run.advance(5000);
  run.hitch(1000);
  run.advance(5000);
  assert.equal(run.frames.scale,1);
  assert.equal(run.frames.summary().gaps,1);
});

test('three severe gaps within two seconds adapt despite intervening normal frames',()=>{
  const run=session();
  run.advance(4000);
  for(let i=0;i<3;i++) {
    run.hitch(300);
    run.advance(300);
  }
  assert.equal(run.frames.scale,.85);
});

test('severe gaps remain diagnostic only when automatic resolution is disabled',()=>{
  const frames=new FramePerformance();
  frames.sample(0);
  for(let now=300;now<=9000;now+=300)frames.sample(now,{adaptive:false});
  assert.equal(frames.scale,1);
  const stats=frames.summary();
  assert.equal(stats.gaps,30);
  assert.equal(stats.samples,30);
  assert(Math.abs(stats.fps-1000/300)<.01);
  assert.equal(stats.p95Ms,300);
});

test('reset ignores the first frame after a pause and can preserve or reset scale',()=>{
  const run=session();
  run.advance(4200,35);
  run.frames.reset(run.time());
  assert.equal(run.frames.scale,.85);
  run.hitch(60000);
  assert.equal(run.frames.summary().gaps,0);
  assert.equal(run.frames.summary().worstMs,0);
  run.advance(1000);
  assert.equal(run.frames.summary().longFrames,0);
  run.frames.reset(run.time(),{scale:1});
  assert.equal(run.frames.scale,1);
});

test('disabled adaptation still collects diagnostics but never lowers resolution',()=>{
  const run=session();
  run.advance(20000,20,{adaptive:false});
  assert.equal(run.frames.scale,1);
  assert(Math.abs(run.frames.summary().fps-20)<.01);
});

test('software rendering at 30fps remains stable and adapts to sustained slower draws',()=>{
  const run=session({targetFps:30});
  run.advance(12000,30);
  assert.equal(run.frames.scale,1);
  run.advance(4200,20);
  assert(run.frames.scale<1);
});

test('rolling diagnostics stay bounded and discard old frame durations',()=>{
  const run=session({capacity:32});
  run.advance(3000,30,{adaptive:false});
  run.advance(1000,60,{adaptive:false});
  const stats=run.frames.summary();
  assert.equal(stats.samples,32);
  assert(Math.abs(stats.fps-60)<.01);
  assert(Math.abs(stats.p95Ms-1000/60)<.01);
});

test('invalid timestamps and configuration cannot corrupt subsequent timing',()=>{
  const frames=new FramePerformance({targetFps:NaN,capacity:NaN});
  frames.sample(1000);
  frames.sample(NaN);
  frames.sample(999);
  frames.sample(1000);
  frames.sample(1016);
  assert.equal(frames.summary().samples,1);
  assert.equal(frames.summary().worstMs,16);
  assert.equal(frames.summary().fps,62.5);
  frames.reset(2000,{scale:4});
  assert.equal(frames.scale,1);
  frames.reset(2000,{scale:-2});
  assert.equal(frames.scale,.5);
});

test('30fps drawing remains 30fps across common desktop refresh rates',()=>{
  for(const hz of [60,144,240]) {
    const pacer=new FramePacer();
    let draws=0;
    for(let frame=0;frame<hz;frame++)if(pacer.shouldRender(frame*1000/hz,30))draws++;
    assert.equal(draws,30,`${hz}Hz callbacks`);
  }
});

test('frame pacing carries deadlines without accumulating drift over a minute',()=>{
  const pacer=new FramePacer();
  let draws=0;
  for(let frame=0;frame<144*60;frame++)if(pacer.shouldRender(frame*1000/144,30))draws++;
  assert.equal(draws,30*60);
});

test('a foreground long gap draws once and does not produce catch-up bursts',()=>{
  const pacer=new FramePacer();
  assert.equal(pacer.shouldRender(0,30),true);
  assert.equal(pacer.shouldRender(10,30),false);
  assert.equal(pacer.shouldRender(1000,30),true);
  assert.equal(pacer.shouldRender(1001,30),false);
  assert.equal(pacer.shouldRender(1016,30),false);
  assert.equal(pacer.shouldRender(1034,30),true);
});

test('reset, target changes, and unlimited drawing immediately permit a frame',()=>{
  const pacer=new FramePacer();
  assert.equal(pacer.shouldRender(0,30),true);
  assert.equal(pacer.shouldRender(1,30),false);
  pacer.reset();
  assert.equal(pacer.shouldRender(2,30),true);
  assert.equal(pacer.shouldRender(3,60),true);
  assert.equal(pacer.shouldRender(4,0),true);
  assert.equal(pacer.shouldRender(5,0),true);
  assert.equal(pacer.shouldRender(NaN,0),false);
});
