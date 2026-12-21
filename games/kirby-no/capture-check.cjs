'use strict';
// Run with node capture-check.cjs. Exercise both escapes and the final catch
// through the same action stream as the browser, one physics tick at a time.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = ['levels.js','game.js'].map(file =>
  fs.readFileSync(path.join(__dirname,'site',file),'utf8')).join('\n');
const sim = vm.runInNewContext(source+';Apartment');
const dt = 1/120;

function advance(g,seconds,dir=0) {
  for(let i=0;i<Math.round(seconds/dt);i++)g.step(dt,dir);
}
function until(g,test,timeout,reason) {
  for(let i=0;i<timeout/dt&&!test()&&!g.ended;i++)g.step(dt);
  assert.ok(test(),reason+' at '+g.t.toFixed(2)+'s, '+g.h.state+', catches '+g.catches);
}
function fresh(level,cat,human) {
  const g=sim.game(level,()=>{},cat,human);
  assert.equal(g.p.cat,cat);
  assert.equal(g.h.name,human);
  assert.equal(g.catches,0);
  assert.equal(g.escapes,0);
  assert.equal(g.score,0);
  assert.equal(g.elapsed,0);
  assert(!g.capture&&!g.ended);
  return g;
}

function catchAndEscape(g,n,high=false) {
  g.input('meow');
  until(g,()=>g.capture,22,'Expected capture '+n);
  assert.equal(g.catches,n);
  assert.equal(g.escapes,n-1);
  assert(!g.bait,'Getting caught cancels the decoy reward');
  const score=g.score,elapsed=g.elapsed,sequence=[];
  assert(score>0);
  assert.equal(g.capture.high,high);
  for(let tick=0;tick<16/dt&&g.capture&&g.capture.stage!=='snuggle';tick++) {
    const phase=g.capture.stage;
    if(sequence.at(-1)!==phase) {
      sequence.push(phase);
      // Action buttons and held movement cannot interrupt the trip to bed.
      for(const key of ['jump','drop','meow','swat','nap','left','right'])g.input(key);
    }
    const px=g.p.x,py=g.p.y,hx=g.h.x;
    g.step(dt,-1,true);
    assert(!g.ended);
    assert(Math.hypot(g.p.x-px,g.p.y-py)<25,'Cat jumped during '+phase);
    assert(Math.abs(g.h.x-hx)<25,'Human jumped during '+phase);
    if(phase==='fall') {
      assert.equal(g.p.pose,'soaked');
      assert(g.p.y>=py,'Stunned cat should fall');
    }
    if(phase==='carry') {
      assert.equal(g.p.pose,'held');
      assert(Math.abs(g.p.x-g.h.x)<=60&&Math.abs(g.p.y-492)<20);
    }
    assert.equal(g.catches,n);
    assert.equal(g.elapsed,elapsed);
    assert.equal(g.score,score);
  }
  assert.deepEqual(sequence,high
    ? ['approach','spray','fall','scoop','carry','settle']
    : ['approach','scoop','carry','settle']);
  const hug=g.capture;
  assert.equal(hug.stage,'snuggle');
  assert.equal(g.p.pose,'hug');
  assert(Math.abs(g.h.x-sim.bedX)<5&&Math.abs(g.p.x-g.h.x)<100);
  assert(Math.abs(g.p.y-418)<30);
  assert.equal(hug.wiggles,0);
  assert(Number.isInteger(hug.needed)&&hug.needed>1);

  // Holding a direction, waiting, or mashing an unrelated button cannot win.
  const now=g.t;
  for(const action of ['jump','nap','meow','drop','swat'])g.input(action);
  advance(g,4,1);
  assert(g.t>now+3.9);
  assert.equal(g.elapsed,elapsed);
  assert.equal(g.score,score);
  assert.equal(hug.wiggles,0);
  assert.equal(hug.stage,'snuggle');

  let dir=n===1?'left':'right';
  for(let i=1;i<=hug.needed;i++) {
    g.input(dir);
    if(i===hug.needed)break;
    advance(g,.18);
    assert.equal(hug.wiggles,i);
    assert.equal(hug.last,dir==='left'?-1:1);
    if(i===1) {
      g.input(dir);
      advance(g,.18);
      assert.equal(hug.wiggles,1,'Repeating the same side must not count twice');
    }
    dir=dir==='left'?'right':'left';
  }
  assert.equal(g.capture.stage,'escape');
  assert.equal(g.p.pose,'free');
  until(g,()=>!g.capture,2,'Expected escape');
  assert(!g.ended);
  assert.equal(g.catches,n);
  assert.equal(g.escapes,n);
  assert.equal(g.grace,3);
  assert(g.score>=score);
  assert.equal(g.elapsed,elapsed);
  advance(g,3.1);
  assert.equal(g.grace,0);
  assert(g.elapsed>elapsed+3);
  assert(!g.capture&&!g.ended);
  assert.equal(g.catches,n);
}

for(const cat of ['Kirby','Panda'])for(const human of ['Tom','Krista']) {
  for(let level=1;level<=7;level++) {
    try {
      const g=fresh(level,cat,human);
      g.input('drop');
      catchAndEscape(g,1);
      catchAndEscape(g,2);
      g.input('meow');
      until(g,()=>g.ended,15,'Third capture should end play');
      assert.equal(g.catches,3);
      assert.equal(g.ended,'caught');
      assert(!g.capture);
      const final=[g.score,g.t,g.elapsed,g.catches,g.ended];
      for(const key of ['left','right','meow','swat','jump','nap'])g.input(key);
      advance(g,1,1);
      assert.deepEqual([g.score,g.t,g.elapsed,g.catches,g.ended],final);
    } catch(e) {
      e.message='Level '+level+', '+cat+' vs '+human+' — '+e.message;
      throw e;
    }
  }
  // Break the first glass, then jump onto a shelf both opponents can see.
  const g=fresh(1,cat,human);
  g.input('swat');g.input('swat');
  advance(g,1.5);
  assert.equal(g.broken,1);
  g.input('jump');
  for(let i=0;i<1.5/dt;i++)g.step(dt,g.p.x<535?1:0,true);
  assert.equal(g.p.on?.y,265);
  catchAndEscape(g,1,true);
  assert.equal(g.broken,1);
}
console.log('28 three-catch runs and 4 elevated spray rescues passed.');
