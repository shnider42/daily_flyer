// Run with npm test. No browser or renderer needed.
import assert from 'node:assert/strict';
import {goals,earnedGold} from '../site/challenges.js';
import { courses, crosswind, brakeStrip, mountainMarker, laneAt, lanes, road, start, step, recover } from '../site/physics.js';

const [plunge, alpine] = courses;
assert.equal(plunge.id, 'plunge');
assert.equal(alpine.id, 'alpine');
const close = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);

assert.equal(new Set(courses.map(c => c.id)).size, 17);
for (const c of courses) {
  let descent = 0, bearing = 0;
  assert.equal(road(c, -10).curve, 0);
  assert.equal(road(c, c.length + 10).curve, 0);
  for (let i = 0; i < c.length; i++) {
    const { grade, curve, bank } = road(c, i + .5);
    assert.ok(grade > 0 && Math.abs(curve) < 1 / 30);
    assert.ok(c.drops ? grade <= c.peakGrade/100 : c === plunge && i < 178 ? grade <= .5 : grade < .2);
    assert.ok(Math.sign(curve) === Math.sign(bank));
    bearing += curve;
    descent += grade;
    // Positive progress on the world Z axis, including through hairpins.
    assert.ok(Math.abs(bearing) < Math.PI / 2);
  }
  close(descent, c.drop, .501);
  for (const { to } of c.sections) {
    const a = road(c, to - .001), b = road(c, to + .001);
    for (const k of ['curve', 'grade', 'bank']) close(a[k], b[k]);
  }
}

// A fast but recoverable approach. Even with the default steering help,
// coasting or staying tucked without turning should miss the first left.
assert.equal(road(plunge, 0).grade, .5);
assert.equal(road(plunge, 250).curve, 0);
assert.ok(road(plunge, 293).curve < -.02);
const poles=[];
for(let s=0;s<plunge.length;s+=2)if(brakeStrip(s))poles.push(s+1);
assert.deepEqual(poles,Array.from({length:12},(_,i)=>145+10*i));
for (const tuck of [false, true]) {
  const r = start(plunge);
  step(r, plunge, { tuck }, {}, 8.2);
  assert.ok(!r.crashed && r.v > (tuck ? 29 : 24) && r.v < 32);
  step(r, plunge, { tuck }, {}, 10);
  assert.ok(r.crashed && r.s > 260 && r.s < 349 && !r.finished);
  const top = r.topSpeed;
  recover(r, plunge);
  assert.ok(!r.crashed && r.s > 260 && r.topSpeed === top && r.crashes === 1);
}

function simulate(seconds, input, settings = {}, initial = {}, hz = 60) {
  const r = { ...start(alpine), ...initial };
  for (let i = 0; i < Math.round(seconds * hz); i++) step(r, alpine, input, settings, 1 / hz);
  return r;
}

// The same stick held on phones with different refresh rates.
const reference = simulate(6, { tuck: true, steer: .09 });
for (const hz of [24, 30, 75, 90, 120, 144]) {
  const r = simulate(6, { tuck: true, steer: .09 }, {}, {}, hz);
  for (const k of ['s', 'x', 'v', 'vx', 'time', 'lean', 'heading']) close(r[k], reference[k]);
}

const coast = simulate(3, {});
assert.ok(coast.v > 4 && coast.v < simulate(3, { tuck: true }).v);
assert.ok(simulate(.35, { tuck: true }).push > .95);
assert.equal(simulate(3, { brake: true }).v, 0);
assert.ok(simulate(1, { tuck: true }, {}, { v: 0 }).v > 2);
assert.ok(simulate(.5, { steer: 1 }, { trucks: 1 }).x > simulate(.5, { steer: 1 }, { trucks: 0 }).x);
const gravel = simulate(.4, {}, {}, { v: 12, x: alpine.width / 2 });
assert.ok(gravel.offroad && gravel.v < simulate(.4, {}, {}, { v: 12 }).v);

// Manual push never turns into a tuck. A very short tap (even between
// fixed ticks) finishes one stroke. Tapping faster cannot stack impulses.
function tap(speed, pressSeconds = .002) {
  const r = { ...start(alpine), v: speed };
  step(r, alpine, {push:true}, {}, pressSeconds);
  step(r, alpine, {}, {}, .35 - pressSeconds);
  assert.ok(r.push > .98);
  step(r, alpine, {}, {}, .45);
  assert.ok(!r.pushClock && !r.push && !r.tuck);
  return r.v;
}
let lastGain = Infinity;
for (const v of [0, 4, 7, 10, 14, 20, 25]) {
  const fullKick = tap(v);
  close(tap(v,.28),fullKick);
  const gain = fullKick - simulate(.8, {}, {}, {v}).v;
  assert.ok(gain > 0 && gain < lastGain);
  lastGain = gain;
}
for (const hz of [24, 60, 144]) {
  const held = simulate(1, {push:true}, {}, {v:14}, hz);
  assert.ok(held.push > .7 && !held.tuck);
  close(held.v,simulate(1,{push:true},{},{v:14}).v);
}
assert.ok(simulate(1,{tuck:true},{},{v:18}).v > simulate(1,{push:true},{},{v:18}).v);
const interrupted = simulate(.35, {push:true,tuck:true}, {}, {v:13,tuck:1});
assert.ok(interrupted.push > .95 && interrupted.tuck < .2);
step(interrupted,alpine,{tuck:true},{},.9);
assert.ok(!interrupted.push && interrupted.tuck > .9);
for(const stop of ['brake','slide']){
  const r=simulate(.3,{push:true},{},{v:11});
  const before=r.v;
  step(r,alpine,{push:true,[stop]:true},{},.25);
  assert.ok(!r.push && !r.pushClock);
  if(stop==='brake') assert.ok(r.v<before && r.brake>.85);
  else assert.ok(Math.abs(r.v-before)<.25 && Math.abs(r.slide)>.35);
}
const gravelKick=simulate(.62,{push:true},{},{v:9,x:alpine.width/2});
assert.ok(gravelKick.v<simulate(.62,{push:true},{},{v:9}).v);

for (const stance of ['regular', 'goofy']) {
  for (const steer of [-1, 1]) {
    const r = simulate(.7, { slide: true, steer }, { stance }, { v: 14 });
    assert.ok(r.slide * steer > .55 && r.slideMeters > 6 && Math.abs(r.v-14)<.25);
    assert.equal(r.slideType, (steer === 1) === (stance === 'regular') ? 'Toeside' : 'Heelside');
    assert.ok(r.x * steer > 0);
    step(r, alpine, {}, { stance }, .65);
    assert.ok(Math.abs(r.slide) < .02 && r.bestSlide > 6 && !r.currentSlide);
  }
}
const skid = wheels => simulate(.22, { slide: true }, { wheels }, { v: 14 });
assert.ok(Math.abs(skid('slide').slide) > Math.abs(skid('grip').slide));

// Regression: full left plus the steering guide once triggered a fall
// near the centreline on The Plunge, even as the required force eased.
const corner = start(plunge);
step(corner,plunge,{tuck:true},{},8);
step(corner,plunge,{},{},4.75);
step(corner,plunge,{steer:-1},{},2.3);
assert.ok(!corner.crashed && corner.s>309 && Math.abs(corner.x)<1.5 && corner.skid<.1);
step(corner,plunge,{steer:-.6},{},1.7);
step(corner,plunge,{},{},.8);
assert.ok(!corner.crashed && corner.s>349);
// An over-fast entry still travels wide, warns, and hits the barrier.
const wide = start(plunge);
let worstSlip=0;
for(let i=0;i<1800&&!wide.crashed;i++){
  step(wide,plunge,{tuck:true,steer:wide.s>=260?-1:0},{},1/120);
  if(!wide.offroad)worstSlip=Math.max(worstSlip,wide.skid);
}
assert.ok(worstSlip>.35 && wide.crashed && wide.reason==='Hit the rail');

// A shallow check must carry speed through the bend and the release.
// A long slide rotates farther across the road and builds a braking force.
for (const wheels of ['balanced','slide','grip']) {
  const config={wheels};
  const quick=simulate(.5,{slide:true,steer:.6},config,{v:16,s:70});
  assert.ok(quick.slideMeters>4 && Math.abs(quick.v-16)<.3 && !quick.scrub);
  step(quick,alpine,{},config,.75);
  assert.ok(quick.v>15.45 && Math.abs(quick.slide)<.02 && !quick.slideTime && !quick.crashed);
  const held=simulate(.7,{slide:true},config,{v:16});
  assert.ok(Math.abs(held.v-16)<.25 && !held.scrub);
  step(held,alpine,{slide:true},config,.45);
  assert.ok(held.scrub>.4 && held.scrub<.7);
  step(held,alpine,{slide:true},config,1.35);
  assert.ok(held.v<12.1 && Math.abs(held.slide)>.77 && held.scrub===1);
  step(held,alpine,{},config,1.2);
  assert.ok(!held.scrub && !held.slideTime);
}
// A tap between ticks is visible. Switching sides and tiny gaps don't
// refresh the free part of a slide before grip returns.
const flick={...start(alpine),v:16};
step(flick,alpine,{slide:true},{},.002);
step(flick,alpine,{},{},.17);
assert.ok(flick.slideMeters>.4 && flick.v>15.8);
step(flick,alpine,{},{},.8);
assert.ok(!flick.slide && !flick.slidePulse);
const linked=simulate(.65,{slide:true,steer:.5},{},{v:16});
step(linked,alpine,{},{},.07);
step(linked,alpine,{slide:true,steer:-.5},{},.6);
assert.ok(linked.scrub>.5 && linked.slide<-.5);
const fixed=simulate(2,{slide:true},{},{v:16});
for(const hz of [24,30,60,90,120,144]){
  const held=simulate(2,{slide:true},{},{v:16},hz);
  for(const key of ['v','s','slide','slideMeters','scrub'])close(held[key],fixed[key]);
}
const crash = simulate(3, { tuck: true, steer: -1 });
assert.equal(crash.crashed, true);
assert.ok(crash.s > 4 && crash.v > 4 && crash.vx < 0 && crash.crashes === 1);
const before = { ...crash };
step(crash, alpine, {}, {}, 2);
close(crash.s, before.s);
close(crash.time, before.time + 2);
recover(crash, alpine);
assert.ok(!crash.crashed && !crash.x && crash.s < before.s && crash.crashes === 1);
close(crash.topSpeed, before.topSpeed);
close(crash.time, before.time + 2);

// A rider gets an update every quarter second, reacting to the previous
// quarter's position and steering only in 25% increments. Brake or slide
// before the apex if an upcoming bend would need >6 m/s² lateral grip.
function descend(c, options, slowdown) {
  const r = start(c);
  r.cuts=new Set();
  let input = { tuck: true };
  for (let i = 0; i < 1400 && !r.finished && !r.crashed; i++) {
    const { s, x, v, vx } = r;
    const near = road(c, s + Math.max(2, .5 * v));
    const fork=c.forks?.find(f=>s>=f.from-65 && s<f.to);
    let target=0;
    if(fork) {
      if(r.lane===fork.cut)r.cuts.add(fork.from);
      const side=r.lane || fork.cut*(options.outside?-1:1);
      target=s<fork.from?side*c.width*.25:laneAt(c,s,side).center;
    }
    const requested = .1 * near.curve * v * v - .18 * (x-target) - .19 * vx;
    let sharpest = 0;
    for (let ds = 0; ds < 1.8 * v; ds += 3) {
      sharpest = Math.max(sharpest, Math.abs(road(c, s + ds).curve));
    }
    step(r, c, input, options, .25);
    input = { tuck: true, steer: Math.round(requested * 4) / 4 };
    // The orange poles can appear before the corner comes into sight.
    if (slowdown) input[slowdown] = sharpest * v * v > 6 ||
      (c === plunge && s >= 145 && s < 260 && v > 14) ||
      c.drops?.some(d=>s>=d.poles && s<d.turn && v>d.entrySpeed);
  }
  return r;
}

const mountains=courses.filter(c=>c.level==='Extreme');
assert.deepEqual(mountains.map(c=>c.id),['everest','vesuvius','olympus','dam','storm']);
for(const c of mountains){
  assert.ok(c.width<plunge.width && c.peakGrade>=65 && c.drop>plunge.drop*1.9);
  assert.equal(road(c,0).grade,c.peakGrade/100);
  assert.ok(c.drops.length>=3);
  const poles=[];
  let from=0;
  for(const {turn,exit,curve,entrySpeed,poles:first} of c.drops){
    // Every individual drop needs an approach and a reachable entry speed.
    assert.ok(first>from && turn-first>=115 && exit>turn);
    assert.ok(c.sections.some(t=>t.from>=from && t.from<first && Math.max(t.g,t.grade)>.45));
    assert.ok(road(c,first).curve===0 && curve===road(c,(turn+exit)/2).curve);
    assert.ok(entrySpeed>10 && entrySpeed**2*Math.abs(curve)<=5);
    for(let p=first;p<turn;p+=10)poles.push(p);
    from=exit;
  }
  const markers=[];
  for(let s=0;s<c.length;s+=2)if(mountainMarker(c,s))markers.push(s+1);
  assert.deepEqual(markers,poles);
  assert.ok(descend(c,{},null).crashed);
}
for (const c of courses) {
  const r = descend(c, { stance: 'goofy' }, 'slide');
  if(c.series==='beyond'){
    assert.ok(earnedGold(c,r),c.name+' clean gold line');
    assert.ok(!earnedGold(c,{...r,crashes:1}));
    assert.ok(!earnedGold(c,{...r,test:true}));
    assert.ok(!earnedGold(c,{...r,finished:false}));
  }
  if(c.level==='Extreme')assert.ok(r.topSpeed>32);
  const manual = descend(c, { assist: 0, outside:true }, 'brake');
  for (const run of [r, manual]) {
    assert.ok(run.finished && !run.crashes, c.name + ' ' + run.reason + ' at ' + [run.s,run.x,run.lane,run.v]);
    assert.equal(run.s, c.length);
    const time = run.time;
    step(run, c, {}, {}, .11);
    assert.equal(run.time, time);
  }
  const unattended = start(c);
  step(unattended, c, { tuck: true }, {}, 60);
  assert.ok(unattended.crashed && !unattended.finished);
  console.log(`${c.name} — ${r.time.toFixed(2)}s, ${(r.topSpeed * 2.236936).toFixed(1)} mph, ${Math.round(r.slideMeters * 3.28084)} ft sliding`);
}
assert.ok(descend(plunge, {}, null).crashed);
const night = courses.find(c => c.id === 'night');
assert.ok(descend(night, {}, null).crashed);
assert.ok(descend(night, {}, 'slide').slideMeters > 100);

// Check all split entrances, transitions and exits, including the two
// recovery cases at either end and the actual length around the bend.
const forks=courses.filter(c=>c.forks?.length);
assert.deepEqual(forks.map(c=>c.id),['prism','cable','tide','glow','orchard']);
for(const c of forks){
  for(const f of c.forks){
    const {from,to,cut}=f;
    assert.equal(lanes(c,from-1).length,1);
    assert.equal(lanes(c,from).length,2);
    assert.equal(lanes(c,to).length,1);
    assert.ok(road(c,(from+to)/2).curve*cut>0);
    let saved=0;
    for(let s=from;s<to;s++){
      const [l,r]=lanes(c,s);
      assert.ok(l.center+l.width/2<=r.center-r.width/2+.0001);
      for(const lane of [l,r]){
        const length=Math.hypot(1-road(c,s).curve*lane.center,lane.slope);
        saved+=length*(lane.cut?-1:1);
        assert.ok(lane.width>=4);
      }
    }
    assert.ok(saved>15);
    for(const side of [-1,1]){
      for(const s of [from,to]){
        const l=laneAt(c,s,side);
        close(l.center,side*c.width/4);close(l.width,c.width/2);close(l.slope,0);
      }
      const r={...start(c),x:side*c.width/4,s:from-.5,v:14};
      step(r,c,{},{},.15);
      assert.equal(r.lane,side);
      assert.ok(Math.abs(r.x-side*c.width/4)<.1);
      const mid=(from+to)/2,l=laneAt(c,mid,side);
      Object.assign(r,{s:mid,x:l.center-side*(l.width/2+.66)});
      step(r,c,{},{},.04);
      assert.equal(r.impact.kind,'divider');
      recover(r,c);
      assert.equal(r.lane,side);close(r.x,laneAt(c,r.s,side).center);
      Object.assign(r,{s:to-.5,x:side*c.width/4,v:14});
      step(r,c,{},{},.15);
      assert.equal(r.lane,0);
      assert.ok(Math.abs(r.x-side*c.width/4)<.1);
    }
  }
  const inside=descend(c,{},'slide'),wide=descend(c,{outside:true},'slide');
  assert.ok(inside.finished&&wide.finished&&inside.time<wide.time);
  console.log(c.name+' — shortcuts saved '+(wide.time-inside.time).toFixed(2)+'s in the reference ride.');
}


const recent=courses.filter(c=>c.series==='beyond');
assert.deepEqual(recent.map(c=>c.id),Object.keys(goals));
assert.equal(recent.filter(c=>['Extreme','Expert'].includes(c.level)).length,4);
const storm=recent.find(c=>c.id==='storm');
assert.equal(storm.gusts.length,5);
assert.equal(crosswind(alpine,80),0);
for(const {from,to,force} of storm.gusts){
  close(crosswind(storm,from),0);
  close(crosswind(storm,to),0);
  close(crosswind(storm,(from+to)/2),force);
  close(crosswind(storm,from+14),force*.5);
  const drift=tuck=>{
    const rider={...start(storm),s:from+31,v:14,tuck:+tuck};
    step(rider,storm,{tuck},{assist:0},.6);
    return Math.sign(force)*rider.x;
  };
  assert.ok(drift(false)>drift(true)&&drift(true)>0);
}
assert.equal(earnedGold(recent[2],descend(recent[2],{outside:true},'slide')),false);
console.log('Verified five gold goals, crosswind direction and tuck protection.');
