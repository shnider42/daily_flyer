import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {WEAPONS,getWeapon} from '../public/content.mjs';
import {WEAPON_VISUAL_PROFILES,MATERIAL_VISUAL_PROFILES,getShotVisualProfile} from '../public/visual-profiles.mjs';
import {RangeEffects,EFFECT_BUDGETS} from '../public/effects.mjs';
import {TARGET_TYPES,createTargetDamage,resolveTargetImpact,applyTargetDamage} from '../public/target-response.mjs';
import {ShotSimulation,advance,zeroAngle} from '../public/ballistics.mjs';
import {createRange} from '../public/range.mjs';

function canvasDouble(){
  const gradient={addColorStop(){}};
  const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,createPattern:()=>({}),measureText:text=>({width:String(text).length*8}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>(target[key]=value,true)});
  return {width:800,height:600,style:{},getContext:()=>context};
}
function withScene(work){
  const previous=globalThis.document;globalThis.document={createElement:()=>canvasDouble()};
  const scene=new THREE.Scene();
  try{return work(scene);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
}
function withEffects(work){return withScene(scene=>{const fx=new RangeEffects(scene);try{return work(fx,scene);}finally{fx.dispose();}});}
const materials=Object.keys(MATERIAL_VISUAL_PROFILES);
const point=new THREE.Vector3(0,1.55,-25),normal=new THREE.Vector3(0,0,1),forward=new THREE.Vector3(0,0,-1);
const effectKind=w=>({coil:'coil',plasma:'plasma',sonic:'resonance'})[w.energyMode]||'ballistic';
const contact=(weapon,material)=>({point,normal,material,response:resolveTargetImpact(weapon,{material,thicknessMm:8,grade:'mild'})});

function finiteTransforms(root,label){
  root.traverse(node=>{for(const value of [...node.position.toArray(),...node.quaternion.toArray(),...node.scale.toArray()])assert.ok(Number.isFinite(value),label);if(node.instanceMatrix)for(const value of node.instanceMatrix.array)assert.ok(Number.isFinite(value),label);});
}

test('each of 25 weapons has a distinct finite authored visual profile and every target material has fragment behavior',()=>{
  assert.deepEqual(Object.keys(WEAPON_VISUAL_PROFILES).sort(),WEAPONS.map(w=>w.id).sort());
  const signatures=new Set();
  for(const weapon of WEAPONS){
    const profile=getShotVisualProfile(weapon);assert.ok(Object.isFrozen(profile));signatures.add(JSON.stringify(profile));
    for(const [key,value] of Object.entries(profile))if(typeof value==='number')assert.ok(Number.isFinite(value)&&value>=0,`${weapon.id}/${key}`);
    assert.ok(profile.count<=EFFECT_BUDGETS.smoke&&profile.ports<=profile.count);assert.equal(profile.energyMode,weapon.energyMode);
    for(const key of ['flashColor','smokeColor','sparkColor'])assert.ok(profile[key].length===3&&profile[key].every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  }
  assert.equal(signatures.size,25);
  for(const material of [...TARGET_TYPES.map(t=>t.material),'earth']){
    const profile=MATERIAL_VISUAL_PROFILES[material];assert.ok(profile,material);assert.ok(profile.shape.every(n=>n>0&&Number.isFinite(n)));
    for(const key of ['gravity','drag','life','size','spin'])assert.ok(Number.isFinite(profile[key])&&profile[key]>0,`${material}/${key}`);
  }
});

test('all weapons retain finite material responses and fictional energy modes produce their distinct contact behaviors',()=>{
  for(const weapon of WEAPONS)for(const material of materials){
    const state=createTargetDamage(),response=contact(weapon,material).response;
    assert.equal(response.weaponId,weapon.id);assert.equal(response.effectKind,effectKind(weapon));
    for(const key of ['heat','resonance','shock','fragmentation','strength','debris','impulse','damage'])assert.ok(Number.isFinite(response[key])&&response[key]>=0&&response[key]<=1,`${weapon.id}/${material}/${key}`);
    applyTargetDamage(state,response,{x:0,y:0});assert.ok(state.integrity>=0&&state.integrity<=1);assert.ok(state.holes.every(h=>Number.isFinite(h.radius)&&h.radius>0));
  }
  const plasma=contact(getWeapon('helios-plasma'),'steel').response,resonance=contact(getWeapon('vesper-sonic'),'steel').response;
  assert.equal(plasma.outcome,'scorch');assert.ok(plasma.heat>.2);assert.equal(plasma.perforated,false);
  assert.equal(resonance.outcome,'resonate');assert.ok(resonance.resonance>.2);assert.equal(resonance.perforated,false);assert.ok(resonance.ring>plasma.ring);
  assert.equal(contact(getWeapon('helios-plasma'),'water').response.outcome,'steam');
  assert.equal(contact(getWeapon('vesper-sonic'),'wood').response.outcome,'fracture');
  const steel={material:'steel',thicknessMm:3,grade:'mild'};
  assert.ok(resolveTargetImpact(getWeapon('kestrel-coil'),steel).perforated);
  const oldHeavy=resolveTargetImpact(getWeapon('boys'),steel);
  for(const id of ['lahti-l39','xm109'])assert.ok(resolveTargetImpact(getWeapon(id),steel).holeRadius>oldHeavy.holeRadius);
});

test('all 250 weapon/material effects reuse bounded render pools and reset without particles or light',()=>withEffects(fx=>{
  const childCount=fx.group.children.length,smokePositions=fx.smoke.position,sparkPositions=fx.sparks.position;
  for(const weapon of WEAPONS)for(const material of materials){
    fx.shot(point,forward,weapon);fx.travel(point,point.clone().addScaledVector(forward,3),weapon);fx.eject(point,forward,weapon);fx.impact(contact(weapon,material),weapon);fx.update(1/120);
    const state=fx.snapshot;assert.equal(state.lastShot.weaponId,weapon.id);assert.equal(state.lastImpact.effectKind,effectKind(weapon));
    for(const key of ['smoke','sparks','casings','flashes','rings','trails'])assert.ok(state[key]>=0&&state[key]<=EFFECT_BUDGETS[key],`${weapon.id}/${material}/${key}`);
    for(const pool of [fx.smoke,fx.sparks])for(const values of [pool.position,pool.velocity,pool.sizes,pool.alphas])for(const value of values)assert.ok(Number.isFinite(value),`${weapon.id}/${material}`);
    finiteTransforms(fx.group,`${weapon.id}/${material}`);assert.equal(fx.group.children.length,childCount);
    fx.reset();
    for(const key of ['smoke','sparks','casings','flashes','rings','trails'])assert.equal(fx.snapshot[key],0,`reset ${key}`);
    assert.equal(fx.light.intensity,0);assert.equal(fx.snapshot.lastShot,null);assert.equal(fx.snapshot.lastImpact,null);
    assert.ok(fx.smoke.alphas.every(v=>v===0)&&fx.sparks.alphas.every(v=>v===0));
  }
  assert.equal(fx.smoke.position,smokePositions);assert.equal(fx.sparks.position,sparkPositions);
}));

test('powered travel geometry expires and disposing twice releases resources once',()=>withEffects((fx,scene)=>{
  for(let i=0;i<160;i++){
    const weapon=getWeapon(['kestrel-coil','helios-plasma','vesper-sonic'][i%3]);fx.travel(point,point.clone().addScaledVector(forward,2),weapon);fx.shot(point,forward,weapon);fx.update(1/120);
  }
  assert.ok(fx.snapshot.rings>0&&fx.snapshot.trails>0);
  for(let i=0;i<400;i++)fx.update(.05);
  for(const key of ['smoke','sparks','flashes','rings','trails'])assert.equal(fx.snapshot[key],0,`${key} never expired`);
  const resources=new Set();fx.group.traverse(node=>{if(node.geometry)resources.add(node.geometry);if(node.material)resources.add(node.material);});let disposed=0;
  for(const resource of resources)resource.addEventListener('dispose',()=>disposed++);
  fx.dispose();const count=disposed;assert.ok(count>20);assert.equal(fx.group.parent,null);assert.ok(!scene.children.includes(fx.group));
  fx.dispose();assert.equal(disposed,count);
}));

test('plasma and resonance remain level through flight and zeroing, while coil still follows ballistic gravity',()=>{
  for(const id of ['helios-plasma','vesper-sonic']){
    const weapon=getWeapon(id);assert.equal(weapon.gravityScale,0);assert.ok(Math.abs(zeroAngle(100,weapon.velocity,weapon.drag,weapon.gravityScale))<1e-15);
    const result=advance({x:0,y:2,z:0},{x:0,y:0,z:-weapon.velocity},.5,weapon.drag,weapon.gravityScale);assert.equal(result.position.y,2);assert.equal(result.velocity.y,0);
    const sim=new ShotSimulation();sim.fire({x:0,y:2,z:0},{x:0,y:0,z:-1},weapon,{zero:100,rng:()=>0});sim.step(.5,{hitTest:()=>null});assert.ok(Math.abs(sim.projectiles[0].position.y-2)<1e-12);
  }
  const coil=getWeapon('kestrel-coil');assert.ok(zeroAngle(100,coil.velocity,coil.drag)>0);assert.ok(advance({x:0,y:2,z:0},{x:0,y:0,z:-coil.velocity},.5,coil.drag).position.y<2);
});

test('flight trails remain contiguous across a stale target contact rejected as an existing opening',()=>{
  const paths=[],weapon={...getWeapon('kestrel-coil'),dispersion:0,gravityScale:0};
  const world={hitTest(start,end){if(start.z>-3&&end.z<=-3){const u=(-3-start.z)/(end.z-start.z),point={x:0,y:2,z:-3};return {point,distance:Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z)*u,target:{},normal:{x:0,y:0,z:1}};}return null;},impact:()=>({score:0,response:{contact:false,outcome:'pass-through'}})};
  const sim=new ShotSimulation({onTravel:(start,end)=>paths.push({start:{...start},end:{...end}})});sim.fire({x:0,y:2,z:0},{x:0,y:0,z:-1},weapon,{zero:0,rng:()=>0});sim.step(1/30,world);
  assert.ok(paths.length>=4);assert.equal(paths[0].start.z,0);
  for(let i=1;i<paths.length;i++)assert.ok(Math.hypot(paths[i].start.x-paths[i-1].end.x,paths[i].start.y-paths[i-1].end.y,paths[i].start.z-paths[i-1].end.z)<1e-9,'a rejected collision left a visible gap');
  assert.ok(Math.abs(paths.at(-1).end.z-sim.projectiles[0].position.z)<1e-9);assert.equal(sim.shots.size,1);
});

test('the real range accepts every weapon/material response without growing scene objects and clears debris on reset',()=>withScene(scene=>{
  const world=createRange(scene,{quality:'low'});const baseline=world.root.children.length;
  try{
    for(const definition of TARGET_TYPES){
      world.setTargetType(definition.id);world.setTargetOptions({steelThickness:8,steelGrade:'mild'});
      for(const weapon of WEAPONS){
        world.resetTargets();const target=world.targets[Math.floor(world.targets.length/2)],hit={target,point:target.center.clone(),normal:target.normal.clone(),localX:0,localY:0,score:10,material:target.material};
        const result=world.impact(hit,weapon,{velocity:target.normal.clone().multiplyScalar(-weapon.velocity)});world.update(1/120,0);
        assert.equal(result.response.effectKind,effectKind(weapon));assert.equal(result.response.weaponId,weapon.id);assert.ok(result.response.contact);
        assert.ok(world.debrisStatus.active<=world.debrisStatus.budget);assert.equal(world.root.children.length,baseline);finiteTransforms(world.root,`${weapon.id}/${target.material}`);
      }
    }
    for(const weapon of WEAPONS.filter(w=>w.fictional)){
      const result=world.impact({point:point.clone(),normal:normal.clone(),material:'earth',score:0},weapon);assert.equal(result.response.effectKind,effectKind(weapon));assert.equal(result.score,0);
    }
    assert.ok(world.debrisStatus.active>0);world.resetTargets();assert.equal(world.debrisStatus.active,0,'old material fragments survived a range reset');
    for(const target of world.targets){assert.equal(target.damage.hits,0);assert.equal(target.damage.integrity,1);assert.equal(target.damage.holes.length,0);}
    world.update(1/60,1);assert.equal(world.debrisStatus.active,0);finiteTransforms(world.root,'reset range');
  }finally{world.dispose();world.dispose();}
}));
