import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {createRange} from '../public/range.mjs';
import {getWeapon} from '../public/content.mjs';
import {TARGET_TYPES,MAX_TARGET_HOLES} from '../public/target-response.mjs';
import {CompatibilityRenderer} from '../public/compat-renderer.mjs';

function canvasDouble(){
  const stack=[],gradient={addColorStop(){}};
  const context=new Proxy({
    fillCount:0,cuts:[],draws:[],path:[],clipPaths:[],transforms:[],globalCompositeOperation:'source-over',globalAlpha:1,
    imageSmoothingEnabled:true,imageSmoothingQuality:'low',ellipseArgs:null,
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,createPattern:()=>({}),
    measureText:text=>({width:String(text).length*8}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    save(){stack.push({globalCompositeOperation:this.globalCompositeOperation,globalAlpha:this.globalAlpha,imageSmoothingEnabled:this.imageSmoothingEnabled,imageSmoothingQuality:this.imageSmoothingQuality});},
    restore(){Object.assign(this,stack.pop()||{});},
    ellipse(...args){this.ellipseArgs=args;},
    beginPath(){this.path=[];},moveTo(x,y){this.path.push([x,y]);},lineTo(x,y){this.path.push([x,y]);},
    clip(){this.clipPaths.push(this.path.slice());},transform(...values){this.transforms.push(values);},
    fill(){this.fillCount++;if(this.globalCompositeOperation==='destination-out')this.cuts.push(this.ellipseArgs);},
    drawImage(image){this.draws.push({image,smoothing:this.imageSmoothingEnabled,quality:this.imageSmoothingQuality});},
  },{get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>(target[key]=value,true)});
  return {width:800,height:600,style:{},getContext:()=>context,context};
}
function withCanvas(work){
  const old=globalThis.document;globalThis.document={createElement:()=>canvasDouble()};
  try{return work();}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
}
function withRange(work){return withCanvas(()=>{const scene=new THREE.Scene(),world=createRange(scene);try{return work(world,scene);}finally{world.dispose();}});}
function contact(target,x=0,y=0){
  const angle=target.swingAngle||0,normal=new THREE.Vector3(0,-Math.sin(angle),Math.cos(angle));
  const point=target.center.clone().add(new THREE.Vector3(x,y*Math.cos(angle),y*Math.sin(angle)));
  return {target,point,normal,localX:x,localY:y,score:10,material:target.material};
}
function strike(world,target,id,x=0,y=0,context={}){const hit=contact(target,x,y);return world.impact(hit,getWeapon(id),context);}
function trace(world,target,x=0,y=0){const hit=contact(target,x,y);return world.hitTest(hit.point.clone().addScaledVector(hit.normal,2),hit.point.clone().addScaledVector(hit.normal,-2));}
function middle(world){return world.targets[Math.floor(world.targets.length/2)];}

test('all nine target sets have distinct materials, stable counts and collision planes at their visible faces',()=>withRange((world,scene)=>{
  assert.equal(TARGET_TYPES.length,9);world.setDistance(125);
  for(const definition of TARGET_TYPES){
    world.setTargetType(definition.id);scene.updateMatrixWorld(true);
    assert.equal(world.targets.length,definition.count,definition.id);
    assert.equal(world.targetStatus.type,definition.id);assert.equal(world.targetStatus.material,definition.material);
    for(const target of world.targets){
      assert.equal(target.material,definition.material);assert.ok(target.width>0&&target.height>0);
      const visibleFace=target.overlay||target.mesh,position=visibleFace.getWorldPosition(new THREE.Vector3());
      assert.ok(position.distanceTo(target.center)<1e-8,`${target.id} collision plane differs from its artwork`);
      const hit=trace(world,target);assert.equal(hit?.target,target,target.id);assert.ok(hit.score>=0&&hit.score<=10);
      assert.equal(visibleFace.userData.compatCutout,true);assert.ok(visibleFace.material.alphaTest>0);
    }
  }
  scene.traverse(object=>{if(object.geometry)for(const attr of Object.values(object.geometry.attributes))for(const number of attr.array)assert.ok(Number.isFinite(number));});
}));

test('steel BB marks, heavy perforations and thick plate dents produce different persistent results',()=>withRange(world=>{
  world.setTargetType('steel');world.setTargetOptions({steelThickness:3,steelGrade:'mild'});const target=middle(world);
  const bb=strike(world,target,'red-ryder');assert.equal(bb.response.outcome,'plink');assert.equal(target.damage.holes.length,0);
  assert.equal(target.damage.scuffs,1);const lightSwing=target.swingVelocity;
  const heavy=strike(world,target,'barrett',.08,.03);assert.equal(heavy.response.outcome,'perforate');assert.ok(heavy.response.holeRadius>.005);
  assert.ok(target.swingVelocity>lightSwing*5);assert.equal(target.damage.perforations,1);assert.equal(target.damage.holes.length,1);
  assert.equal(trace(world,target,.08,.03),null,'an existing hole still scores a new target hit');
  assert.equal(trace(world,target,-.08,.03)?.target,target,'an intact part of the plate stopped colliding');
  const hits=target.damage.hits,events=world.drainEvents().length,again=strike(world,target,'barrett',.08,.03);
  assert.equal(again.score,0);assert.equal(again.response.contact,false);assert.equal(target.damage.hits,hits);assert.equal(world.drainEvents().length,0);assert.equal(events,2);
  const cut=target.art.ctx.cuts.at(-1),hole=target.damage.holes[0];
  assert.ok(Math.abs(cut[0]-(hole.x/target.width+.5)*512)<1e-8);assert.ok(Math.abs(cut[1]-(.5-hole.y/target.height)*512)<1e-8);
  assert.ok(Math.abs(cut[2]-hole.radius/target.width*512)<1e-8,'visual opening and collision opening disagree');
  world.setTargetOptions({steelThickness:16,steelGrade:'hardened'});
  assert.equal(target.damage.hits,0);assert.equal(target.damage.holes.length,0);assert.equal(target.swingVelocity,0);
  assert.equal(strike(world,target,'barrett').response.outcome,'dent');assert.equal(target.damage.holes.length,0);
  assert.ok(Math.abs(target.rim.scale.y*.035-.016)<1e-10);
}));

test('front and rear target UVs align off-center holes in world space',()=>withRange((world,scene)=>{
  for(const type of ['steel','wood','concrete']){
    world.setTargetType(type);scene.updateMatrixWorld(true);const target=middle(world),front=target.mesh,back=target.back;
    assert.equal(front.material.map,back.material.map);assert.equal(back.userData.compatCutout,true);
    for(const face of [front,back]){
      const position=face.geometry.attributes.position,uv=face.geometry.attributes.uv,p=new THREE.Vector3();
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i).applyMatrix4(face.matrixWorld);
        const expected=(p.x-target.center.x)/target.width+.5;
        assert.ok(Math.abs(uv.getX(i)-expected)<2e-7,`${type} rear UV mirrored the perforation to the wrong world-space position`);
      }
    }
  }
}));

test('contact velocity and angle drive target response and zero-speed contacts do not add damage',()=>withRange(world=>{
  world.setTargetType('steel');world.setTargetOptions({steelThickness:3,steelGrade:'mild'});const target=middle(world);
  const slow=strike(world,target,'barrett',0,0,{velocity:new THREE.Vector3(0,0,-10)});assert.equal(slow.response.outcome,'plink');assert.ok(slow.response.speedRatio<.02);
  const grazing=strike(world,target,'barrett',.05,0,{velocity:new THREE.Vector3(849,0,-1)});assert.equal(grazing.response.perforated,false);assert.ok(grazing.response.incidence<.01);
  const before=target.damage.hits,still=strike(world,target,'barrett',0,0,{velocity:new THREE.Vector3()});assert.equal(still.score,0);assert.equal(still.response.contact,false);assert.equal(target.damage.hits,before);
  const direct=strike(world,target,'barrett',-.05,0,{velocity:new THREE.Vector3(0,0,-850)});assert.equal(direct.response.perforated,true);
}));

test('paper and cardboard holes scale with projectile response and reset to an intact surface',()=>withRange(world=>{
  for(const type of ['paper','cardboard']){
    world.setTargetType(type);const target=middle(world),bb=strike(world,target,'red-ryder',-.10,0),heavy=strike(world,target,'boys',.10,0);
    assert.equal(bb.response.outcome,'puncture');assert.equal(heavy.response.outcome,'tear');assert.ok(heavy.response.holeRadius>bb.response.holeRadius*3);
    assert.equal(trace(world,target,-.10,0),null);assert.equal(trace(world,target,.10,0),null);assert.equal(target.damage.holes.length,2);
    assert.equal(target.art.ctx.globalCompositeOperation,'source-over','damage compositing leaked into later artwork');
    const copies=target.art.ctx.draws.length;world.resetTargets();assert.equal(target.damage.holes.length,0);assert.equal(trace(world,target,-.10,0)?.target,target);assert.ok(target.art.ctx.draws.length>copies);
  }
}));

test('brittle targets crack before breaking, cans deform, boards split and concrete keeps its crater until destroyed',()=>withRange(world=>{
  for(const type of ['bottles','clays']){
    world.setTargetType(type);const target=middle(world),light=strike(world,target,'red-ryder');assert.equal(light.response.outcome,'crack');assert.equal(target.active,true);assert.equal(target.damage.cracks,1);
    const heavy=strike(world,target,'barrett');assert.equal(heavy.response.outcome,'shatter');assert.equal(target.group.visible,false);assert.equal(trace(world,target),null);
  }
  world.setTargetType('cans');let target=middle(world);assert.equal(strike(world,target,'red-ryder').response.outcome,'dent');world.update(.06,1);
  assert.ok(target.group.scale.y<1);assert.notEqual(target.group.rotation.z,0);assert.ok(target.active);
  assert.equal(strike(world,target,'boys').response.outcome,'split');assert.equal(target.active,false);assert.equal(target.group.visible,true);assert.ok(target.group.scale.y<.5);
  world.setTargetType('wood');target=middle(world);assert.equal(strike(world,target,'boys').response.outcome,'split');assert.equal(target.group.visible,false);assert.equal(target.breakGroup.visible,true);
  world.setTargetType('concrete');target=middle(world);assert.equal(strike(world,target,'barrett').response.outcome,'crack');assert.equal(target.group.visible,true);
  assert.equal(strike(world,target,'barrett').response.outcome,'shatter');assert.equal(target.group.visible,false);assert.equal(target.breakGroup.visible,true);
  world.resetTargets();for(const type of ['bottles','clays','cans','wood','concrete']){world.setTargetType(type);for(const target of world.targets){assert.equal(target.active,true);assert.equal(target.damage.hits,0);assert.equal(target.group.visible,true);if(target.breakGroup)assert.equal(target.breakGroup.visible,false);}}
}));

test('water jugs leak and drain after small punctures, then burst on a heavy contact',()=>withRange(world=>{
  world.setTargetType('jugs');const target=middle(world),light=strike(world,target,'red-ryder',-.04,-.04);
  assert.equal(light.response.outcome,'leak');assert.equal(target.damage.leaks,1);assert.equal(target.active,true);
  for(let i=0;i<30;i++)world.update(.05,i*.05);assert.ok(target.water<1);assert.ok(target.waterFill.scale.y<.36);assert.equal(trace(world,target,-.04,-.04),null);
  const heavy=strike(world,target,'barrett',.06,0);assert.equal(heavy.response.outcome,'burst');assert.equal(target.group.visible,false);assert.equal(target.active,false);
  world.resetTargets();assert.equal(target.water,1);assert.equal(target.waterFill.scale.y,.36);assert.equal(target.damage.leaks,0);assert.equal(target.group.visible,true);
}));

test('collision shapes reject empty silhouette corners, bottle shoulders and the jug handle opening',()=>withRange(world=>{
  world.setTargetType('cardboard');let target=middle(world);assert.equal(trace(world,target,.33,.48),null);assert.equal(trace(world,target,0,.48)?.target,target);
  world.setTargetType('bottles');target=middle(world);assert.equal(trace(world,target,.07,.16),null);assert.equal(trace(world,target,.07,.07),null);assert.equal(trace(world,target,0,.16)?.target,target);
  world.setTargetType('jugs');target=middle(world);assert.equal(trace(world,target,.12,.23),null);assert.equal(trace(world,target,-.055,.23)?.target,target);
  for(const type of ['steel','clays']){world.setTargetType(type);target=middle(world);assert.equal(trace(world,target,target.radius*.9,target.radius*.9),null);}
}));

test('steel option changes reset only steel and target status is a detached summary',()=>withRange(world=>{
  const paper=world.targets[0];strike(world,paper,'red-ryder');world.setTargetType('steel');strike(world,middle(world),'red-ryder');
  world.setTargetOptions({steelThickness:16,steelGrade:'mild'});assert.equal(middle(world).damage.hits,0);assert.equal(paper.damage.hits,1);
  const options=world.targetOptions;options.steelThickness=3;assert.equal(world.targetOptions.steelThickness,16);
  const summary=world.targetStatus;summary.targets[0].integrity=0;summary.options.steelGrade='hardened';summary.totals.standing=0;
  assert.equal(world.targetStatus.targets[0].integrity,1);assert.equal(world.targetStatus.options.steelGrade,'mild');assert.equal(world.targetStatus.totals.standing,5);
  assert.deepEqual(world.setTargetOptions({steelThickness:-10,steelGrade:'unknown'}),{steelThickness:16,steelGrade:'mild'});
}));

test('repeated mixed material impacts reuse finite geometry and fixed dust/debris pools',()=>withRange((world,scene)=>{
  const objects=[],geometries=new Set();scene.traverse(object=>{objects.push(object);if(object.geometry)geometries.add(object.geometry);});
  const debris=objects.find(object=>object.isInstancedMesh&&object.count===140);assert.ok(debris);
  const matrices=debris.instanceMatrix.array,colors=debris.instanceColor.array;
  for(let turn=0;turn<90;turn++){
    world.setTargetType(TARGET_TYPES[turn%TARGET_TYPES.length].id);const target=middle(world);
    if(!target.active||target.damage.holes.length>4)world.resetTargets();
    strike(world,target,turn%3===0?'red-ryder':turn%3===1?'barrett':'ruger-1022',(turn%3-1)*Math.min(.03,target.width/5),0);
    world.update(.05,turn*.05);world.drainEvents();assert.ok(target.damage.holes.length<=MAX_TARGET_HOLES);
  }
  const after=[];scene.traverse(object=>after.push(object));assert.deepEqual(after,objects);assert.equal(debris.instanceMatrix.array,matrices);assert.equal(debris.instanceColor.array,colors);
  for(const number of matrices)assert.ok(Number.isFinite(number));for(const number of colors)assert.ok(Number.isFinite(number));
  assert.equal(new Set(after.filter(object=>object.geometry).map(object=>object.geometry)).size,geometries.size);
}));

test('Canvas cutout targets preserve texture alpha and high-quality filtering without opaque triangle fills',()=>withCanvas(()=>{
  const scene=new THREE.Scene(),art=canvasDouble(),texture=new THREE.CanvasTexture(art),face=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({map:texture,alphaTest:.035}));
  face.position.z=-50;face.userData.rangeTarget=true;face.userData.compatCutout=true;scene.add(face);
  const canvas=canvasDouble(),renderer=new CompatibilityRenderer({canvas}),camera=new THREE.PerspectiveCamera(30,4/3,.1,800);
  renderer.render(scene,camera);assert.equal(renderer._triangles.length,2);assert.ok(renderer._triangles.every(t=>t.cutout&&t.texture));
  assert.equal(canvas.context.fillCount,0,'an opaque triangle or shading pass filled the opening');assert.equal(canvas.context.draws.length,2);
  assert.ok(canvas.context.draws.every(draw=>draw.smoothing&&draw.quality==='high'));
  face.userData.compatCutout=false;renderer.render(scene,camera);assert.ok(canvas.context.fillCount>=2,'ordinary surfaces lost their opaque base');
  renderer.dispose();texture.dispose();face.geometry.dispose();face.material.dispose();
}));

test('Canvas cutout fan triangles overlap along every edge with bounded clips and unchanged UV transforms',()=>withCanvas(()=>{
  const scene=new THREE.Scene(),texture=new THREE.CanvasTexture(canvasDouble());
  const face=new THREE.Mesh(new THREE.CircleGeometry(.31,40),new THREE.MeshStandardMaterial({map:texture,alphaTest:.035}));
  face.userData.rangeTarget=true;face.userData.compatCutout=true;scene.add(face);
  const canvas=canvasDouble(),ctx=canvas.context,renderer=new CompatibilityRenderer({canvas}),camera=new THREE.PerspectiveCamera(1.7,4/3,.1,800);
  const contains=(polygon,x,y)=>{
    let positive=false,negative=false;
    for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length],cross=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);positive ||= cross>1e-7;negative ||= cross< -1e-7;}
    return !(positive&&negative);
  };
  // Spotting magnification, a grazing plate, and tiny distant fan triangles.
  for(const [distance,yaw,fov] of [[125,0,1.7],[125,1.35,1.7],[500,.3,65]]){
    face.position.z=-distance;face.rotation.y=yaw;camera.fov=fov;camera.updateProjectionMatrix();ctx.clipPaths.length=ctx.transforms.length=ctx.draws.length=0;ctx.fillCount=0;
    renderer.render(scene,camera);assert.ok(renderer._triangles.length>0);assert.equal(ctx.clipPaths.length,renderer._triangles.length);assert.equal(ctx.fillCount,0);
    for(let index=0;index<renderer._triangles.length;index++){
      const t=renderer._triangles[index],polygon=ctx.clipPaths[index],vertices=[[t.x0,t.y0],[t.x1,t.y1],[t.x2,t.y2]],transform=ctx.transforms[index];
      assert.equal(polygon.length,6);assert.ok(polygon.flat().every(Number.isFinite));
      const winding=(t.x1-t.x0)*(t.y2-t.y0)-(t.y1-t.y0)*(t.x2-t.x0)>=0?1:-1;
      for(let vertex=0;vertex<3;vertex++){
        const a=vertices[vertex],b=vertices[(vertex+1)%3],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
        for(const point of polygon.slice(vertex*2,vertex*2+2))assert.ok(Math.hypot(point[0]-a[0],point[1]-a[1])<=.550001,'clip expansion grew an unbounded acute miter');
        assert.ok(contains(polygon,(a[0]+b[0])/2+winding*dy/length*.50,(a[1]+b[1])/2-winding*dx/length*.50),'clip did not cover the half-pixel seam outside an original triangle edge');
        const u=t[`u${vertex}`]*texture.image.width,v=(1-t[`v${vertex}`])*texture.image.height;
        assert.ok(Math.abs(transform[0]*u+transform[2]*v+transform[4]-a[0])<1e-7);
        assert.ok(Math.abs(transform[1]*u+transform[3]*v+transform[5]-a[1])<1e-7,'clip padding moved the texture or its transparent hole');
      }
    }
    assert.ok(ctx.draws.every(draw=>draw.smoothing&&draw.quality==='high'));
  }
  renderer.dispose();texture.dispose();face.geometry.dispose();face.material.dispose();
}));
