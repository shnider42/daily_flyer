import assert from 'node:assert/strict';
import {courses,start,step,recover} from '../site/physics.js';
import {grid,raceStep,standings} from '../site/race.js';

const [plunge,alpine]=courses;
const tick=1/120;
const setup={skill:'sport',rivals:4,seed:14121};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

function field(c,config=setup){
  const p=start(c),pack=grid(c,p,config);
  const advance=(dt,input={})=>raceStep(p,pack,c,input,config,dt);
  return {p,pack,advance};
}

// Identical riding behaviour in solo modes, including between-frame taps.
{
  const {p,pack,advance}=field(plunge,{rivals:0});
  assert.equal(pack.length,0);
  const solo=start(plunge);
  for(const [input,dt] of [[{push:true},.002],[{tuck:true},4],[{slide:true},.001],[{},.2]]){
    advance(dt,input);
    step(solo,plunge,input,{},dt);
  }
  assert.deepEqual(p,solo);
}

for(const rivals of [2,4,6]){
  const {pack,p}=field(plunge,{...setup,rivals});
  assert.equal(pack.length,rivals);
  for(const attr of ['id','name','number','suit']){
    assert.equal(new Set(pack.map(r=>r[attr])).size,rivals);
  }
  assert.ok(pack.every(b=>b.s>=-10&&b.s<=15&&Math.abs(b.x)<plunge.width/2));
  const snapshot=pack.slice();
  const [a,b]=pack;
  Object.assign(a,{s:plunge.length,finished:true,time:110});
  Object.assign(b,{s:plunge.length,finished:true,time:103});
  assert.deepEqual(standings(p,pack).slice(0,2),[b,a]);
  assert.deepEqual(pack,snapshot);
}

function run(rate){
  const {p,pack,advance}=field(plunge);
  for(let n=0;n<rate*9;n++)advance(1/rate,{tuck:true});
  return [p,...pack];
}
const reference=run(60);
for(const rate of [24,30,75,144]){
  const riders=run(rate);
  riders.forEach((r,i)=>{
    for(const key of ['s','x','time','v','vx','draft','crashes'])close(r[key],reference[i][key]);
  });
}

// Single tick tucked directly into and then outside a wake.
{
  const {p,pack:[leader],advance}=field(alpine,{...setup,rivals:2});
  p.v=leader.v=16;leader.x=p.x;
  const alone={...p};
  advance(tick,{tuck:true});
  step(alone,alpine,{tuck:true},{},tick);
  assert.ok(p.draft>.5&&p.v>alone.v&&leader.draft===0);
  leader.x=p.x+2;
  advance(tick);
  assert.equal(p.draft,0);
}

// At a split, the decks are close enough to share a wake mathematically
// but are separated by a real divider. No drafting or contact across it.
{
  const split=courses.find(c=>c.forks);
  const {p,pack:[other],advance}=field(split);
  Object.assign(p,{s:split.forks[0].from+1,lane:-1,x:-.23,v:23});
  Object.assign(other,{s:p.s+2,lane:1,x:.23,v:11});
  advance(tick);
  assert.equal(p.draft,0);
  other.s=p.s+.6;
  advance(tick);
  assert.ok(!p.crashed&&!other.crashed&&p.contact===0);
}

// Two riders cross during a single simulation tick. Interpolated time
// determines the placing, independent of integration order.
{
  const {p,pack,advance}=field(alpine);
  Object.assign(p,{s:alpine.length-.09,v:18});
  Object.assign(pack[0],{s:alpine.length-.04,v:18});
  advance(tick);
  assert.ok(p.finished&&pack[0].finished&&pack[0].time<p.time);
  assert.equal(standings(p,pack)[0],pack[0]);
}

// A small contact should produce lateral motion and no knockout. A
// high-speed rear-end contact costs both riders and they can remount.
{
  const {p,pack:[other],advance}=field(alpine);
  Object.assign(other,{s:0,x:.59,v:12});
  Object.assign(p,{v:12,vx:1.3,heading:Math.asin(1.3/12)});
  advance(tick);
  assert.ok(p.contact>0&&other.contact>0&&p.vx<1.3&&other.vx>0);
  assert.ok(!p.crashed&&!other.crashed);
  Object.assign(other,{s:1,x:0,v:9});
  Object.assign(p,{s:0,x:0,v:30});
  advance(tick);
  for(const r of [p,other]){
    assert.ok(r.crashed&&r.impact.kind==='rider'&&r.crashes===1);
  }
  // An over-rail launch takes five seconds to remount. Allow a full
  // second for the rider to start moving again in either outcome.
  advance(6);
  assert.ok(!other.crashed&&other.crashes===1&&other.s>0);
  assert.ok(p.crashed&&p.time>4);
  recover(p,alpine);
  advance(tick);
  assert.ok(!p.crashed&&p.clearUntil>p.time);
}

// Run full packs even when the human stops participating. Check both
// sides of each first fork, rank changes, and independent finish times.
function runPack(c,skill){
  const {p,pack,advance}=field(c,{...setup,rivals:6,skill});
  const starting=pack.slice().sort((a,b)=>b.s-a.s);
  const sides=new Set();
  let exchanged=false;
  for(let i=0;i<1280&&!pack.every(b=>b.finished);i++){
    advance(.25,{brake:true});
    for(const [index,b] of starting.entries()){
      if(b.lane&&b.s<c.forks[0].to)sides.add(b.lane);
      if(index&&b.s>starting[index-1].s+1)exchanged=true;
    }
  }
  assert.ok(pack.every(b=>b.finished&&b.s===c.length&&b.topSpeed>8),c.name);
  assert.ok(exchanged,c.name+' should have passing');
  if(c.forks?.length)assert.equal(sides.size,2,c.name+' split');
  const order=standings(p,pack);
  assert.equal(order.at(-1),p);
  assert.ok(order[0].time<order[5].time);
  return order[0].time;
}
for(const c of courses)runPack(c,'sport');
assert.ok(runPack(plunge,'pro')<runPack(plunge,'easy'));
console.log('Verified rival packs, wake, impacts, remounts, rank changes, branch choices and finishes on '+courses.length+' courses.');
