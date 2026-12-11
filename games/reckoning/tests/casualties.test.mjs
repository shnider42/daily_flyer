import test from 'node:test';
import assert from 'node:assert/strict';
import {CASUALTY_LIMITS,createCasualty,advanceCasualties,drawCasualtyGround,drawCasualtyBody,drawWoundedSoldier} from '../public/casualties.mjs';

const bloodColors=new Set(['#4b2925','#372721']);
function recorder(){
  const calls=[];
  const context=new Proxy({}, {
    get:(_,key)=>(...args)=>calls.push([key,...args]),
    set:(_,key,value)=>{calls.push(['set',key,value]);return true;},
  });
  return {calls,context};
}
function draw(body,options={}){
  const result=recorder();drawCasualtyGround(result.context,body,options);drawCasualtyBody(result.context,body,options);return result.calls;
}
function hasBlood(calls){return calls.some(call=>call[0]==='set'&&bloodColors.has(call[2]));}
function assertFinite(value){
  if(typeof value==='number')assert.ok(Number.isFinite(value),`non-finite art coordinate: ${value}`);
  else if(value&&typeof value==='object')for(const child of Object.values(value))assertFinite(child);
}
function deepFreeze(value){
  if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))deepFreeze(child);}
  return value;
}

test('casualty poses are deterministic and independent of gameplay randomness',()=>{
  const input={x:314,y:281,angle:1.2,nation:'french',cause:'blast',severity:.9,seed:'field-24'};
  const original=Math.random;
  try{
    Math.random=()=>{throw new Error('casualty art must not consume shared randomness');};
    const first=createCasualty(input),second=createCasualty(input);
    assert.deepEqual(first,second);
    assert.notDeepEqual(first.pose,createCasualty({...input,seed:'field-25'}).pose);
    assertFinite(first);
    draw(first);
  }finally{Math.random=original;}
  assertFinite(createCasualty({x:NaN,y:Infinity,angle:-Infinity,severity:NaN,seed:9}));
});

test('wounded, revivable and bullet casualties can never acquire severed limbs',()=>{
  for(let seed=0;seed<120;seed++){
    const bullet=createCasualty({cause:'bullet',severity:1,seed});
    const distant=createCasualty({cause:'blast',severity:.71,seed});
    const wounded=createCasualty({cause:'blast',severity:1,lethal:false,seed});
    const revivable=createCasualty({cause:'blast',severity:1,lethal:true,revivable:true,seed});
    for(const body of [bullet,distant,wounded,revivable])assert.equal(body.detached.length,0);
    for(const body of [wounded,revivable]){
      assert.equal(body.lethal,false);assert.equal(body.revivable,true);
      assert.equal(body.stains.length,0);assert.equal(hasBlood(draw(body)),false);
      assert.equal(body.pose.limbs.length,4);
    }
  }
});

test('severe blast injuries are occasional, bounded and confined to distal limb sections',()=>{
  const counts=new Set();
  for(let seed=0;seed<240;seed++){
    const body=createCasualty({cause:'blast',severity:1,seed});counts.add(body.detached.length);
    assert.ok(body.detached.length<=CASUALTY_LIMITS.maxDetachedSegments);
    assert.equal(new Set(body.detached.map(part=>part.id)).size,body.detached.length);
    for(const part of body.detached){
      const source=body.pose.limbs.find(limb=>limb.id===part.id);
      assert.ok(source,'only existing arms or legs can have a detached segment');
      assert.deepEqual(part.from,source.points[1]);assert.deepEqual(part.to,source.points[2]);
      assert.ok(Math.hypot(part.offset.x,part.offset.y)<=CASUALTY_LIMITS.maxSegmentTravel+.000001);
      assertFinite(part);
    }
  }
  assert.deepEqual([...counts].sort(),[0,1,2],'even close lethal blasts must retain intact alternatives');
  assert.equal(createCasualty({cause:'blast',severity:1,seed:11}).detached.length,1,'stable gallery sample');
});

test('reduced detail restores an intact clothed silhouette and removes all blood and loose anatomy',()=>{
  const severe=createCasualty({cause:'blast',severity:1,seed:0});severe.age=8;
  assert.equal(severe.detached.length,2);
  const full=draw(severe),reduced=draw(severe,{detail:'reduced'});
  const intact=draw({...severe,detached:[]},{detail:'reduced'});
  assert.equal(hasBlood(full),true);assert.equal(hasBlood(reduced),false);
  assert.deepEqual(reduced,intact,'reduced rendering must have no missing extremities or fragment motion');
  assert.ok(reduced.some(call=>call[0]==='stroke'),'the clothed limbs remain visibly articulated');
});

test('rendering is pure, finite and balanced; reduced motion settles fragments without advancing the clock',()=>{
  const early=createCasualty({x:245,y:388,angle:-1.5,cause:'blast',severity:1,seed:0});early.age=.15;
  const frozen=deepFreeze(early),before=structuredClone(frozen),a=draw(frozen),b=draw(frozen);
  assert.deepEqual(a,b);assert.deepEqual(frozen,before);
  assertFinite(a);
  assert.equal(a.filter(call=>call[0]==='save').length,a.filter(call=>call[0]==='restore').length);
  const settled={...frozen,age:5};
  const earlyBody=recorder(),lateBody=recorder();
  drawCasualtyBody(earlyBody.context,frozen,{reducedMotion:true});
  drawCasualtyBody(lateBody.context,settled,{reducedMotion:true});
  assert.deepEqual(earlyBody.calls,lateBody.calls,'reduced-motion bodies have no settling or flying sections');
});

test('only the active update advances visual age and large frame gaps cannot skip the entire settle',()=>{
  const body=createCasualty({cause:'blast',severity:1,seed:10}),unchanged=structuredClone(body);
  advanceCasualties([body],1,{paused:true});advanceCasualties([body],NaN);advanceCasualties([body],-1);
  assert.deepEqual(body,unchanged);
  advanceCasualties([body],.025);assert.equal(body.age,.025);
  advanceCasualties([body],20);assert.equal(body.age,.125);
  assert.deepEqual({...body,age:0},unchanged,'aging cannot alter pose, injury or gameplay position');
  body.age=119.99;advanceCasualties([body],1);assert.equal(body.age,120);
});

test('revivable actor rendering ignores a contradictory lethal blast context and preserves actor state',()=>{
  const actor=deepFreeze({id:'friendly-down',x:100,y:200,angle:.6,side:'squad',cause:'blast',severity:1,lethal:true,down:true});
  const a=recorder(),b=recorder();
  drawWoundedSoldier(a.context,actor,{time:0,reducedMotion:true});
  drawWoundedSoldier(b.context,actor,{time:18,reducedMotion:true});
  assert.equal(hasBlood(a.calls),false);assert.deepEqual(a.calls,b.calls);
  assertFinite(a.calls);assert.equal(actor.down,true);
  assert.equal(a.calls.filter(call=>call[0]==='save').length,a.calls.filter(call=>call[0]==='restore').length);
});
