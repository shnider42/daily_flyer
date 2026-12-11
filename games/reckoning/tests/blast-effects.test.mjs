import test from 'node:test';
import assert from 'node:assert/strict';
import {BLAST_LIMITS,createBlast,drawBlastGround,drawBlastAir} from '../public/blast-effects.mjs';

function recorder(){
  const calls=[];
  const context=new Proxy({}, {
    get:(_,key)=>(...args)=>calls.push([key,...args]),
    set:(_,key,value)=>{calls.push(['set',key,value]);return true;},
  });
  return{calls,context};
}

test('impact variation is deterministic and distant plumes use fewer visual elements',()=>{
  const near=createBlast({x:300,y:250,seed:812}),same=createBlast({x:300,y:250,seed:812});
  const distant=createBlast({x:300,y:250,seed:812,distant:true});
  assert.deepEqual(near,same,'drawing variation must not consume the combat RNG or change between frames');
  assert.notDeepEqual(near.clouds,createBlast({x:300,y:250,seed:813}).clouds);
  assert.ok(near.clouds.length<=BLAST_LIMITS.nearClouds&&near.debris.length<=BLAST_LIMITS.nearDebris);
  assert.ok(distant.clouds.length<near.clouds.length&&distant.debris.length<near.debris.length);
  assert.ok(distant.scale<near.scale);
  assert.ok(near.max>8,'dust and smoke should persist after the brief impact flash');
});

test('reduced motion retains the impact without its bright flash or flying debris',()=>{
  const blast=createBlast({x:0,y:0,seed:12});blast.life=blast.max-.08;
  const normal=recorder(),reduced=recorder();
  drawBlastGround(normal.context,blast);drawBlastAir(normal.context,blast);
  drawBlastGround(reduced.context,blast,{reducedMotion:true});drawBlastAir(reduced.context,blast,{reducedMotion:true});
  assert.ok(normal.calls.some(call=>call[0]==='set'&&call[1]==='fillStyle'&&call[2]==='#fff0be'));
  assert.equal(reduced.calls.some(call=>call[0]==='set'&&call[1]==='fillStyle'&&['#fff0be','#e6bd72'].includes(call[2])),false);
  assert.ok(reduced.calls.some(call=>call[0]==='fill'),'the crater and subdued plume remain visible');
  assert.ok(reduced.calls.length<normal.calls.length);
});

test('impact rendering does not age or mutate effects and ignores expired effects',()=>{
  const blast=createBlast({x:20,y:30,seed:42});blast.life=blast.max-2;
  const before=structuredClone(blast),a=recorder(),b=recorder();
  drawBlastGround(a.context,blast);drawBlastAir(a.context,blast);
  drawBlastGround(b.context,blast);drawBlastAir(b.context,blast);
  assert.deepEqual(blast,before,'only the simulation clock may advance an impact');
  assert.deepEqual(a.calls,b.calls,'paused frames should not jitter or allocate new random shapes');
  blast.life=0;const ended=recorder();drawBlastGround(ended.context,blast);drawBlastAir(ended.context,blast);
  assert.equal(ended.calls.length,0);
});
