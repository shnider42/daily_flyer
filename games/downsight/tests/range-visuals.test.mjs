import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {getWeapon} from '../public/content.mjs';
import {RangeEffects,EFFECT_BUDGETS,getShotVisualProfile} from '../public/effects.mjs';
import {createRange,TARGET_FACE_DEPTH} from '../public/range.mjs';
import {CompatibilityRenderer} from '../public/compat-renderer.mjs';

function canvasDouble(){
  const counts={drawImage:0},gradient={addColorStop(){}};
  const context=new Proxy({counts,createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,createPattern:()=>({}),measureText:text=>({width:String(text).length*8}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),drawImage(){counts.drawImage++;}}, {get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>(target[key]=value,true)});
  return {width:800,height:600,style:{},getContext:()=>context,context};
}
function withCanvas(work){const old=globalThis.document;globalThis.document={createElement:()=>canvasDouble()};try{return work();}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}}

test('black-powder and heavy shots have broader longer smoke while air rifles have no combustion cloud',()=>withCanvas(()=>{
  const rimfire=getShotVisualProfile(getWeapon('cz457')),heavy=getShotVisualProfile(getWeapon('barrett')),musket=getShotVisualProfile(getWeapon('brown-bess'));
  assert.equal(getShotVisualProfile(getWeapon('red-ryder')).count,0);
  assert.ok(heavy.count>rimfire.count&&heavy.life>rimfire.life);
  const compact=getShotVisualProfile(getWeapon('mp5')),magnum=getShotVisualProfile(getWeapon('trg42'));
  assert.ok(magnum.count>compact.count&&magnum.life>compact.life&&magnum.count<heavy.count);
  assert.equal(magnum.kind,'heavy');
  assert.ok(musket.count>heavy.count&&musket.life>heavy.life&&musket.density>heavy.density);
  const scene=new THREE.Scene(),fx=new RangeEffects(scene),position=new THREE.Vector3(0,1.5,-1.2),direction=new THREE.Vector3(0,0,-1);
  fx.shot(position,direction,getWeapon('brown-bess'));assert.equal(fx.snapshot.smoke,musket.count+1,'main plume plus the separate receiver vent');
  fx.update(.05);const sizes=fx.smoke.sizes.slice(),positions=fx.smoke.position.slice();
  for(let i=0;i<30;i++)fx.update(1/60);
  assert.ok(fx.smoke.sizes.some((v,i)=>v>sizes[i]));assert.ok(fx.smoke.position.some((v,i)=>Math.abs(v-positions[i])>.01));
  assert.ok(fx.smoke.alphas.some(v=>v>.05));
  for(let i=0;i<500;i++)fx.update(1/60);assert.equal(fx.snapshot.smoke,0);assert.equal(fx.snapshot.flashes,0);
  fx.dispose();
}));

test('sustained effects reuse fixed pools and distinguish live ejection without creating casings for BBs or muskets',()=>withCanvas(()=>{
  const scene=new THREE.Scene(),fx=new RangeEffects(scene),position=new THREE.Vector3(0,1.5,-1),direction=new THREE.Vector3(0,0,-1),weapon=getWeapon('m249');
  const geometry=fx.smoke.geometry,array=fx.smoke.position,children=fx.group.children.length;
  for(let i=0;i<250;i++){fx.shot(position,direction,weapon);fx.eject(position,direction,weapon);fx.update(1/60);}
  assert.equal(fx.smoke.geometry,geometry);assert.equal(fx.smoke.position,array);assert.equal(fx.group.children.length,children);
  for(const key of ['smoke','sparks','casings','flashes'])assert.ok(fx.snapshot[key]<=EFFECT_BUDGETS[key]);
  for(const p of [fx.smoke,fx.sparks])for(const data of [p.position,p.sizes,p.alphas,p.velocity])for(const value of data)assert.ok(Number.isFinite(value));
  fx.reset();fx.eject(position,direction,getWeapon('red-ryder'));fx.eject(position,direction,getWeapon('brown-bess'));assert.equal(fx.snapshot.casings,0);
  fx.eject(position,direction,getWeapon('remington700'),{kind:'live'});assert.ok(fx.casings.some(c=>c.mesh.visible&&c.tip.visible));
  fx.eject(position,direction,getWeapon('garand'),{kind:'clip'});const clip=fx.casings.find(c=>c.mesh.visible&&c.clip.visible);assert.ok(clip);assert.equal(clip.body.visible,false);assert.ok(clip.velocity.y>2);
  fx.reset();assert.equal(fx.snapshot.smoke,0);assert.equal(fx.snapshot.casings,0);
  fx.dispose();fx.dispose();assert.equal(scene.children.length,0);
}));

test('Canvas compatibility now draws and reuses the same bounded smoke-particle records',()=>withCanvas(()=>{
  const canvas=canvasDouble(),renderer=new CompatibilityRenderer({canvas}),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(65,4/3,.12,800),fx=new RangeEffects(scene);
  fx.shot(new THREE.Vector3(0,0,-1.5),new THREE.Vector3(0,0,-1),getWeapon('brown-bess'));fx.update(.05);
  renderer.render(scene,camera);assert.ok(renderer._sprites.length>5,'shader-only smoke was silently omitted');assert.ok(canvas.context.counts.drawImage>5);
  const records=renderer._particles.get(fx.smoke.points);assert.ok(records.length<=128);
  fx.update(.05);renderer.render(scene,camera);assert.equal(renderer._particles.get(fx.smoke.points),records);
  for(const s of renderer._sprites){assert.ok(Number.isFinite(s.x)&&Number.isFinite(s.y));assert.ok(s.width<=240&&s.height<=240);}
  fx.dispose();renderer.dispose();
}));

test('target artwork has a stable depth bias and physics uses its actual face plane',()=>withCanvas(()=>{
  const scene=new THREE.Scene(),world=createRange(scene);world.setDistance(500);
  const paper=world.targets[0];scene.updateMatrixWorld(true);
  assert.equal(paper.mesh.receiveShadow,false);assert.equal(paper.mesh.material.polygonOffset,true);assert.ok(paper.mesh.material.polygonOffsetUnits<0);
  const location=paper.mesh.getWorldPosition(new THREE.Vector3());assert.ok(Math.abs(location.z-paper.center.z)<1e-10);assert.equal(paper.mesh.position.z,TARGET_FACE_DEPTH.paper);
  const hit=world.hitTest(new THREE.Vector3(0,1.55,3.5),new THREE.Vector3(0,1.55,-501));assert.equal(hit?.target,paper);assert.ok(Math.abs(hit.point.z-location.z)<1e-8);
  world.setTargetType('steel');const target=world.targets[2];
  const rim=target.plate.children.find(c=>c.geometry?.type==='CylinderGeometry'&&c.geometry.parameters?.radiusTop===target.radius);
  assert.equal(rim.geometry.parameters.openEnded,true,'steel texture still competes with a coincident cylinder cap');
  target.swingVelocity=1;world.update(.05,1);scene.updateMatrixWorld(true);const center=target.mesh.getWorldPosition(new THREE.Vector3());
  assert.ok(center.distanceTo(target.center)<1e-9,'swinging target hit plane drifted away from artwork');
  world.dispose();
}));

test('small target artwork survives Canvas LOD and stays in front of its backing through camera sway',()=>withCanvas(()=>{
  const scene=new THREE.Scene(),world=createRange(scene);world.setDistance(500);const paper=world.targets[0],rig=paper.mesh.parent;
  const isolated=new THREE.Scene();isolated.add(rig);
  const renderer=new CompatibilityRenderer({canvas:canvasDouble()}),camera=new THREE.PerspectiveCamera(65,4/3,.12,800);camera.position.set(0,1.55,3.5);
  for(const yaw of [-.004,-.001,0,.001,.004]){
    camera.rotation.y=yaw;renderer.render(isolated,camera);
    const faces=renderer._triangles.filter(t=>t.rangeTarget);assert.equal(faces.length,2,'target face disappeared at a tiny-pixel threshold');
    assert.ok(faces.every(t=>t.texture),'target artwork switched to flat color');
    const firstFace=renderer._triangles.findIndex(t=>t.rangeTarget),lastBacking=renderer._triangles.findLastIndex(t=>t.targetLayer===0);
    assert.ok(firstFace>lastBacking,'backing triangles reordered over target face');
  }
  renderer.dispose();world.dispose();
}));
