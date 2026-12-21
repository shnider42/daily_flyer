import assert from 'node:assert/strict';
import {Rider,launch} from '../site/rider.js';
import {courses,start,crash,recover,bail,laneAt} from '../site/physics.js';
import {wreckKeys,rollWreck,wreckOdds,terrainFor} from '../site/wreck.js';

const all=Object.fromEntries(wreckKeys.map(key=>[key,true]));
const fast={v:37,vx:12,impact:{kind:'rail',side:1,speed:37,normal:12}};
const odds=wreckOdds(fast);
assert.equal(odds.blast,.0001);
assert.ok(odds.helmet>.4&&odds.helmet<.7);
assert.ok(odds.wheelFR>odds.wheelFL&&odds.wheelFL>0);
assert.ok(odds.shoeR>odds.shoeL&&odds.shoeL>0);
assert.ok(odds.eject>.3&&odds.eject<1);
assert.equal(wreckOdds({...fast,vx:-12}).eject,0);
assert.equal(wreckOdds({v:37,vx:.7}).eject,0);
assert.ok(wreckOdds({impact:{kind:'car',speed:10,normal:36}}).helmet>.3);
assert.ok(Object.values(wreckOdds({v:4,vx:1})).every(x=>!x));

// Bailing cannot reroll an active fall, interfere with the lab, or alter
// a finished time. It counts as one fall and keeps the launch speed.
{
  const c=courses.find(c=>c.id==='glow');
  const {from,to,cut}=c.forks[0],s=(from+to)*.5;
  const {center,width}=laneAt(c,s,cut);
  const state={...start(c),lane:cut,x:center,s,time:41,v:42,topSpeed:46};
  const noRoll=()=>assert.fail('unexpected roll');
  assert.equal(bail({...state,test:true},c,noRoll),false);
  assert.equal(bail({...state,finished:true},c,noRoll),false);
  let calls=0;
  // The five jump samples precede a separate decision per loose part.
  const rolls=[.75,.94,.8,.2,.9,...wreckKeys.map(k=>all[k]&&k!=='helmet'?0:1)];
  assert.ok(bail(state,c,()=>rolls[calls++]));
  assert.equal(calls,rolls.length);
  assert.equal(state.impact.kind,'bail');
  assert.equal(state.impact.speed,42);
  assert.equal(state.impact.events.helmet,false);
  for(const k of wreckKeys)if(k!=='helmet')assert.ok(state.impact.events[k]);
  const opts=launch(state,c);
  assert.equal(opts.terrain,'water');
  assert.ok(Math.abs(opts.right-opts.left-width-1.48)<1e-6);
  assert.equal(bail(state,c,noRoll),false);
  assert.ok(state.crashed&&state.crashes===1&&state.time===41);
  recover(state,c);
  assert.ok(!state.crashed&&!state.impact&&state.crashes===1&&state.topSpeed===46);
  assert.ok(bail(state,c,()=>.99));
  assert.equal(state.crashes,2);
  assert.ok(!Object.values(state.impact.events).some(Boolean));
}

// Every subset of the nine outcomes is possible at the same speed and angle.
// Crossing only one threshold must never change another part's result.
for(let mask=0;mask<2**wreckKeys.length;mask++){
  const forced={};
  for(const [i,key] of wreckKeys.entries())if(mask&(1<<i))forced[key]=true;
  let draws=0;
  const rolled=rollWreck(fast,null,()=>{
    const key=wreckKeys[draws++];
    return odds[key]+(forced[key]?-1:1)*.000001;
  });
  assert.equal(draws,wreckKeys.length);
  assert.deepEqual(rolled,rollWreck({v:0},forced,()=>assert.fail('lab consumed a random roll')));
  for(const key of wreckKeys)assert.equal(rolled[key],Boolean(forced[key]));
}

const rider=new Rider();
function spill(course,events,side,hz=60,kind='rail'){
  const atEdge=kind==='rail';
  const r={...start(course),s:39,x:atEdge?side*(course.width/2+.61):0,v:31,
    heading:side*.26,vx:side*8,lean:side*.6,tuck:.8,wreckOverride:events};
  crash(r,'Test',kind,side,atEdge?8:44);
  const copy=r.impact.events;
  crash(r,'Second hit');
  assert.equal(copy,r.impact.events);
  rider.reset();
  rider.update(1/60,{...r,speed:r.v,stance:side>0?'regular':'goofy'});
  rider.crash(launch(r,course));
  const f=rider.fall;
  assert.equal(f.terrain,terrainFor(course));
  assert.deepEqual(Object.keys(f.gear).sort(),Object.keys(events).filter(k=>events[k]&&k!=='eject'&&k!=='blast').sort());
  let strikes=0,maxFlight=0,landed=false,focus;
  const hits=new Set();
  for(let i=0;i<7*hz;i++){
    focus=rider.tumble(1/hz);
    maxFlight=Math.max(maxFlight,(focus.x-f.edge)*f.side);
    if(f.bodyStrike>.2)strikes++;
    if(f.bodyStrike>.2&&focus.y<-1)landed=true;
    assert.ok(Number.isFinite(focus.length())&&focus.length()<245);
    for(const item of f.pieces){
      assert.ok(Number.isFinite(item.p.length()+item.v.length()));
      assert.ok(Math.abs(item.q.length()-1)<1e-7);
      assert.ok(item.strike>=0&&item.strike<=1);
      if(item.strike>0)hits.add(item.key);
      assert.equal(rider.bones[item.key].loose,true);
    }
    if(f.events.blast)assert.equal(f.boardStrike,0);
  }
  if(f.events.eject){
    assert.ok(f.sleeping&&f.age<=6.27);
    assert.ok(maxFlight>3);
    if(f.terrain==='water'){
      assert.ok(f.splashPoint&&f.splashPoint.y===-7);
      assert.ok(f.splashAt>1&&f.splashAt<3);
    }else if(f.terrain==='space'){
      assert.equal(strikes,0);
      assert.equal(f.ground(focus.x,focus.z),-Infinity);
    }else assert.ok(landed&&strikes>1);
  }else{
    assert.ok(hits.size===f.pieces.length);
    assert.ok(focus.y>0);
  }
  recover(r,course);
  assert.equal(r.impact,null);
  rider.reset();
  rider.update(1/60,{});
  assert.equal(rider.looseBones.length,0);
  assert.equal(rider.bones.board.scale.x,1);
  return focus.toArray();
}

const first=spill(courses[0],all,1,24);
const repeat=spill(courses[0],all,1,120);
assert.deepEqual(first,repeat);
for(const [index,c] of courses.entries())spill(c,{...all,blast:index%2===0},index%2===0?1:-1,30);
spill(courses[0],{...all,eject:false},-1,30);
spill(courses[0],{helmet:true,shoeR:true},1,30);
spill(courses[0],{shoeL:true,wheelRL:true},1,30);
spill(courses[0],all,1,30,'car');
console.log('Verified 512 independent crash combinations, detachable gear, slope impacts, water landings, space flight and recovery.');
