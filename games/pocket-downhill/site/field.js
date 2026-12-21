// Chase-view actors share the survey, impact model and animated rider rig.
import * as T from './three.module.min.js';
import {Rider,launch} from './rider.js';
import {laneAt,road} from './physics.js';
import {Motors} from './motors.js';
import {Blast} from './stunts.js';
const V=T.Vector3, clamp=T.MathUtils.clamp, up=new V(0,1,0);
const deckBones=['board','wheelFL','wheelFR','wheelRL','wheelRR','truck-1','truck1'];

// The deck can slide away round a corner after a fall. Use two local
// pavement planes for the shadow, while still sharing the animated skin.
export function castShadow(rider,color){
  const body=rider.mesh;
  const shade=new T.MeshBasicMaterial({color,side:T.DoubleSide});
  const sun=new V(),plane=new T.Vector4(0,1,0,0);
  const deckId=body.skeleton.bones.indexOf(rider.bones.board);
  shade.onBeforeCompile=shader=>{
    shader.uniforms.localSun={value:sun};
    shader.uniforms.deckPlane={value:plane};
    shader.vertexShader='uniform vec3 localSun; uniform vec4 deckPlane;\n'+shader.vertexShader.replace('#include <project_vertex>',
      `vec4 floorPlane=skinIndex.x >= ${deckId}.0 ? deckPlane : vec4(0.,1.,0.,0.);
      float height=dot(floorPlane.xyz,transformed)-floorPlane.w-0.004;
      transformed-=localSun*height/max(0.45,dot(floorPlane.xyz,localSun));
      #include <project_vertex>`);
  };
  const cast=new T.SkinnedMesh(body.geometry,shade);
  cast.bind(body.skeleton,body.bindMatrix);
  cast.frustumCulled=false;
  rider.group.add(cast);
  rider.light=(visible=true)=>{
    cast.visible=visible;
    if(visible)sun.set(.72,1,.3).applyQuaternion(rider.group.quaternion.clone().invert());
    if(!rider.fall)plane.set(0,1,0,0);
  };
  rider.deckPlane=plane;
}

export function frame(course,layout,s,x,side){
  const {grade,bank,curve}=road(course,s),lane=laneAt(course,s,side);
  // A lane fans sideways as well as curving around the surveyed centre.
  const tangent=1-curve*x, stretch=Math.hypot(tangent,lane.slope);
  const h=layout.axis(s).h+Math.atan2(lane.slope,tangent);
  // Near a banking transition, the outer edge also rises/falls with
  // respect to the centreline. Account for the actual wheelbase here.
  const bankRate=road(course,s+.5).bank-road(course,s-.5).bank;
  const pitch=(grade+bank*lane.slope+bankRate*x)/stretch;
  const roll=(bank*stretch-pitch*lane.slope)/(tangent*Math.hypot(1,pitch));
  const yawPitchBank=new T.Euler(-Math.atan(pitch),-h,-Math.atan(roll),'YXZ');
  return {lane,curve,h,pitch,bank,stretch,orient:new T.Quaternion().setFromEuler(yawPitchBank)};
}

// During a crash the rig runs its constraints in local metres. Sample the
// road separately under the body and the loose deck so they follow the bend
// even when one of them comes to rest well before the other.
function landing(course,layout,r,start,p){
  const s=Math.min(course.length+80,r.s-p.z/Math.hypot(start.stretch,start.pitch*start.stretch));
  // A fall can start just above a fork and carry on into it, or finish
  // after the lanes have rejoined. Preserve the side of the initial hit.
  const split=course.forks?.find(f=>s>=f.from&&s<=f.to);
  const side=split?(r.lane||Math.sign(r.x||r.vx)||1):0;
  const lane=laneAt(course,s,side);
  const shift=lane.center-start.lane.center+course.width*.25*(start.lane.side-side);
  const x=clamp(r.x+p.x+shift,lane.center-lane.width*.5-.38,lane.center+lane.width*.5+.38);
  const surface=frame(course,layout,s,x,side);
  return {...surface,s,x,base:layout.point(s,x,.022),local:new V(p.x,0,p.z)};
}

export function beginFall(rider,state,course){
  rider.crash(launch(state,course));
}

export function fallPose(course,layout,state,rider,start,dt){
  const p=rider.tumble(dt),group=rider.group;
  const f=rider.fall;
  // Airborne trajectories stay in the frame at takeoff. Following the
  // road here would preserve its invisible guardrails around the rider.
  if(f.events.eject){
    // The sea stays level even when a board launches off a steep pier.
    const orient=start.orient.clone();
    group.position.copy(layout.point(state.s,state.x,.022));
    if(f.terrain==='water'){
      const align=T.MathUtils.smoothstep(f.age,.44,1.92);
      orient.slerp(new T.Quaternion().setFromAxisAngle(up,-start.h),align);
      // Pivot the shot around the projected point of entry so the pier
      // passes overhead while the splash sits on level water.
      const pivot=new V(0,0,-Math.min(52,Math.max(12,-p.z)));
      group.position.add(pivot.clone().applyQuaternion(start.orient)).sub(pivot.applyQuaternion(orient));
    }
    group.quaternion.copy(orient);
    const world=point=>point.clone().applyQuaternion(orient).add(group.position);
    const height=f.ground(p.x,p.z);
    const base=world(new V(p.x,Number.isFinite(height)?height:0,p.z));
    return {...start,orient,s:state.s-p.z,x:state.x+p.x,base,local:p,
      target:world(p),deck:world(rider.bones.board.position),height:p.y};
  }
  const body=landing(course,layout,state,start,p);
  const board=rider.bones.board;
  const deck=landing(course,layout,state,start,board.position);
  group.quaternion.copy(body.orient);
  group.position.copy(body.base).sub(body.local.applyQuaternion(body.orient));
  const invert=body.orient.clone().invert();
  const relative=invert.clone().multiply(deck.orient);
  const origin=deck.base.clone().sub(group.position).applyQuaternion(invert);
  if(rider.deckPlane){
    const normal=up.clone().applyQuaternion(relative);
    rider.deckPlane.set(normal.x,normal.y,normal.z,origin.dot(normal));
  }
  // Reorient only the rendered bones. Never feed transforms back into the
  // next constraint solve, which works in the rider's local road frame.
  for(const name of [...deckBones,'contact']){
    const bone=name==='contact'?rider.contact:rider.bones[name];
    if(bone.loose)continue;
    bone.position.sub(deck.local).applyQuaternion(relative).add(origin);
    bone.quaternion.premultiply(relative);
  }
  // Detached gear bounces along its own line on the surveyed road.
  for(const bone of rider.looseBones){
    const part=landing(course,layout,state,start,bone.position);
    const rotation=invert.clone().multiply(part.orient);
    bone.position.sub(part.local).applyQuaternion(rotation).add(part.base.sub(group.position).applyQuaternion(invert));
    bone.quaternion.premultiply(rotation);
  }
  body.target=p.clone().applyQuaternion(body.orient).add(group.position);
  body.deck=board.position.clone().applyQuaternion(body.orient).add(group.position);
  body.height=p.y;
  return body;
}

// One dynamic triangle buffer for the whole field, with tiny gravel chips
// and long, bright metal sparks that follow each fragment's velocity.
export class Fragments{
  constructor(scene){
    this.pool=Array.from({length:112},()=>({p:new V(),v:new V(),normal:new V(),base:new V(),age:1,life:0}));
    this.cursor=0;
    const geo=new T.BufferGeometry();
    const attr=()=>new T.BufferAttribute(new Float32Array(this.pool.length*9),3).setUsage(T.DynamicDrawUsage);
    this.xyz=attr();this.rgb=attr();
    geo.setAttribute('position',this.xyz);
    geo.setAttribute('color',this.rgb);
    this.mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
  }
  burst(point,ground,orient,energy,side,metal,count){
    const spray=clamp(energy,.05,1),r=Math.random;
    for(let i=0;i<count;i++){
      const chip=this.pool[this.cursor++%this.pool.length];
      chip.age=0;chip.life=.22+(r()*.52+.06)*spray;
      chip.hot=metal&&i%4!==1;
      chip.size=chip.hot?.012+r()*.022:.018+r()*.042;
      chip.p.copy(point);chip.base.copy(ground);
      chip.normal.copy(up).applyQuaternion(orient);
      chip.v.set((r()-.5-side*.47)*(1.3+spray*9),(.6+r()*5.3)*spray,-(r()*.93-.08)*(3+16*spray));
      chip.v.applyQuaternion(orient);
      chip.spin=r()*6;
    }
  }
  collision(state,rider,surface,enter,amount=1){
    const f=rider.fall,side=state.impact?.side||1;
    if(!f||!amount)return;
    if(enter){
      if(state.impact?.kind==='bail')return;
      const metal=state.impact?.kind!=='rider';
      const spot=surface.base.clone().addScaledVector(up,metal?.53:.15);
      if(metal&&state.impact?.kind!=='car'){
        const rail=surface.lane.center+side*(surface.lane.width*.5+.69);
        const offset=clamp(rail-surface.x,-.88,.88);
        spot.addScaledVector(new V(Math.cos(surface.h),0,Math.sin(surface.h)),offset);
      }
      this.burst(spot,surface.base,surface.orient,f.heat,side,metal,Math.round(amount*(13+31*f.heat)));
    }else if(f.strike>.24&&f.strikePoint){
      const deck=f.strikeKind==='board';
      const spot=deck?surface.deck:f.strikePoint.clone().applyQuaternion(rider.group.quaternion).add(rider.group.position);
      this.burst(spot,surface.base,surface.orient,f.strike,f.strikeKind==='rail'?side:0,
        deck||f.strikeKind==='rail',Math.round(amount*(4+16*f.strike)));
    }else if(f.scrape>.38&&f.age<1.7){
      this.burst(surface.deck,surface.base,surface.orient,.31,0,true,Math.round(amount*2));
    }
  }
  draw(camera,dt,clear){
    const side=new V(1,0,0).applyQuaternion(camera.quaternion);
    const high=new V(0,1,0).applyQuaternion(camera.quaternion);
    const d=new V(),t=new V(),w=new V(),p=new V();
    let n=0;
    for(const chip of this.pool){
      if(clear)chip.life=0;
      if(chip.age>=chip.life)continue;
      const {age,life,hot,normal,v}=chip;
      chip.age+=dt;chip.p.addScaledVector(v,dt);
      v.y-=dt*10.4;
      const h=d.subVectors(chip.p,chip.base).dot(normal);
      if(h<0&&v.dot(normal)<0){
        chip.p.addScaledVector(normal,-h+.006);
        v.addScaledVector(normal,-1.42*v.dot(normal)).multiplyScalar(.66);
      }
      const alpha=1-age/life,k=alpha*chip.size,a=age*21+chip.spin;
      w.copy(side).multiplyScalar(k*Math.cos(a)).addScaledVector(high,k*Math.sin(a));
      t.copy(v).multiplyScalar(hot?-.024*alpha:-.004*alpha);
      t.addScaledVector(high,k*.5);
      p.copy(chip.p);
      this.xyz.setXYZ(n,p.x+w.x,p.y+w.y,p.z+w.z);
      this.xyz.setXYZ(n+1,p.x-w.x,p.y-w.y,p.z-w.z);
      this.xyz.setXYZ(n+2,p.x+t.x,p.y+t.y,p.z+t.z);
      const value=.034+.21*Math.abs(Math.cos(chip.spin));
      for(let i=0;i<3;i++){
        if(hot)this.rgb.setXYZ(n++,1,(i===2?.18:.84)*alpha,i===2?.01:.25*alpha);
        else this.rgb.setXYZ(n++,value,value*.93,value*.91);
      }
    }
    this.mesh.visible=n>0;
    if(n){
      this.mesh.geometry.setDrawRange(0,n);
      this.xyz.needsUpdate=this.rgb.needsUpdate=true;
    }
  }
}

export class Field{
  constructor(scene,course,layout,shade){
    this.scene=scene;
    this.course=course;
    this.layout=layout;
    this.shade=shade;
    this.slots=[];
    this.fragments=new Fragments(scene);
    this.cars=new Motors(scene,course);
    this.blast=new Blast(scene,course);
  }
  draw(state,menu,dt,reach,motion,station=state.s){
    const pack=menu?[]:state.pack||[],{course,layout,slots}=this;
    this.cars.draw(menu?[]:state.cars||[],station,layout,frame,state);
    for(let i=0;i<Math.max(slots.length,pack.length);i++){
      const opponent=pack[i];
      let gap=opponent?opponent.s-station:Infinity;
      if(!opponent||gap<(opponent.crashed?-92:-3)||gap>118||opponent.finished){
        if(slots[i])slots[i].group.visible=false;
        continue;
      }
      let rider=slots[i];
      if(!rider||rider.number!==opponent.number){
        if(rider){
          rider.group.removeFromParent();
          rider.mesh.skeleton.dispose();
          rider.group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
        }
        rider=slots[i]=new Rider(opponent.number??(11+i));
        rider.number=opponent.number;
        this.scene.add(rider.group);
        rider.mesh.material.transparent=true;
        castShadow(rider,this.shade);
      }
      const {group,mesh}=rider;
      const start=frame(course,layout,opponent.s,opponent.x,opponent.lane);
      group.quaternion.copy(start.orient);
      group.position.copy(layout.point(opponent.s,opponent.x,.027));
      if(rider.owner!==opponent||rider.fall&&(!opponent.crashed||rider.wipeouts!==opponent.crashes)){
        rider.reset();
        rider.owner=opponent;
      }
      if(!rider.fall)rider.update(dt,{...opponent,speed:opponent.v});
      if(opponent.crashed){
        const enter=!rider.fall;
        if(enter){
          beginFall(rider,opponent,course);
          rider.wipeouts=opponent.crashes;
        }
        const fall=fallPose(course,layout,opponent,rider,start,dt);
        gap=fall.s-station;
        if(enter&&rider.fall.events.blast&&gap>-4&&gap<74)this.blast.emit(rider.fall,start,layout.point(opponent.s,opponent.x,.02),motion);
        if(dt&&gap>-3&&gap<42)this.fragments.collision(opponent,rider,fall,enter,.48*motion);
      }else group.rotateY(-opponent.heading);
      // Rivals passing immediately behind a rider fade before reaching
      // the lens. Side-by-side riders keep their full silhouette.
      const lateral=Math.abs(opponent.x-state.x);
      const appear=clamp((gap+Math.min(2,reach*.56)+Math.min(1,lateral*.42))*.67,0,1);
      group.visible=appear>0;
      mesh.material.opacity=appear*clamp((118-gap)/30,0,1);
      const cast=gap<65&&appear>.5&&!rider.fall?.events.eject;
      rider.shadow.visible=cast;
      rider.contact.visible=cast&&!rider.fall?.events.blast;
      rider.light(cast&&gap<26&&appear>.8);
    }
  }
}
