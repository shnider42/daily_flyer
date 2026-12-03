import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {RangeEffects,EFFECT_BUDGETS} from '../public/effects.mjs';
import {getWeapon} from '../public/content.mjs';
import {resolveTargetImpact} from '../public/target-response.mjs';

function withEffects(work){
  const previous=globalThis.document,gradient={addColorStop(){}};
  const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient},{get:(target,key)=>key in target?target[key]:()=>{}});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context})};
  const fx=new RangeEffects(new THREE.Scene());
  try{return work(fx);}finally{fx.dispose();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
}
const point=new THREE.Vector3(0,1.55,-25),normal=new THREE.Vector3(0,0,1);
const contact=(material,weapon,extra={})=>({point,normal,material,response:resolveTargetImpact(getWeapon(weapon),{material,...extra})});

test('a BB scuff avoids heavy impact sparks while a steel perforation has a stronger bounded spray',()=>withEffects(fx=>{
  const bb=contact('steel','red-ryder',{thicknessMm:8,grade:'mild'}),heavy=contact('steel','barrett',{thicknessMm:8,grade:'mild'});
  fx.impact(bb,getWeapon('red-ryder'));const light=fx.snapshot;assert.equal(light.sparks,0);
  fx.reset();fx.impact(heavy,getWeapon('barrett'));assert.ok(fx.snapshot.sparks>light.sparks);assert.ok(fx.snapshot.smoke>light.smoke);
  const before=fx.snapshot;fx.impact({...heavy,response:{...heavy.response,outcome:'pass-through',strength:0,contact:false}});assert.deepEqual(fx.snapshot,before);
}));

test('jug spray is blue mist while concrete and wood retain different dust colors',()=>withEffects(fx=>{
  const colors={};
  for(const material of ['water','concrete','wood']){
    fx.reset();const start=fx.smoke.cursor%fx.smoke.count;fx.impact(contact(material,'barrett'),getWeapon('barrett'));
    assert.ok(fx.snapshot.smoke>0);colors[material]=Array.from(fx.smoke.colors.slice(start*3,start*3+3));
  }
  assert.ok(colors.water[2]>colors.water[0]);assert.ok(colors.wood[0]>colors.wood[2]);assert.notDeepEqual(colors.concrete,colors.wood);
}));

test('sustained material destruction reuses smoke and spark pools without unbounded objects',()=>withEffects(fx=>{
  const smoke=fx.smoke.position,sparks=fx.sparks.position,children=fx.group.children.length;
  const materials=['steel','glass','ceramic','water','concrete','wood','paper','tin','cardboard'];
  for(let i=0;i<300;i++){fx.impact(contact(materials[i%materials.length],'barrett'),getWeapon('barrett'));fx.update(1/120);}
  assert.equal(fx.smoke.position,smoke);assert.equal(fx.sparks.position,sparks);assert.equal(fx.group.children.length,children);
  assert.ok(fx.snapshot.smoke<=EFFECT_BUDGETS.smoke);assert.ok(fx.snapshot.sparks<=EFFECT_BUDGETS.sparks);
  for(const pool of [fx.smoke,fx.sparks])for(const values of [pool.position,pool.velocity,pool.sizes,pool.alphas])for(const value of values)assert.ok(Number.isFinite(value));
}));
