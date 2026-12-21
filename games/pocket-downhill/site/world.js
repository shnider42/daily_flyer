import * as T from './three.module.min.js';
import {Rider} from './rider.js';
import {Field,castShadow,frame,beginFall,fallPose} from './field.js';
import {survey, buildChunk, roadMaterials, rideLens} from './pass.js';
import {vista} from './vista.js';
import {Runout} from './stunts.js';
import {weather} from './weather.js';

const V=T.Vector3,up=new V(0,1,0),clamp=T.MathUtils.clamp;
const fog={plunge:'#c7c6d3',alpine:'#b4d9e3',coast:'#f3ceb0',forest:'#f4d5ac',desert:'#fdc190',night:'#886d91'};
const summits={
  dam:{fog:'#88bdd6',sky:0xd9efff,ground:0x81aec6,sun:0xfff4e7,shade:0x283c50},
  bazaar:{fog:'#ca6a77',sky:0xffd6ed,ground:0xde806e,sun:0xffce94,shade:0x4c253b},
  glow:{fog:'#0e849b',sky:0xb6fcff,ground:0x59b8d0,sun:0xa3f3ff,shade:0x051c3a},
  orchard:{fog:'#f4aa84',sky:0xffebdf,ground:0xf0b282,sun:0xffdda2,shade:0x4b3238},
  storm:{fog:'#6a69a2',sky:0xcedbff,ground:0xa492be,sun:0xd4d9ff,shade:0x1c192d},
  prism:{fog:'#3a277a',sky:0xdef6ff,ground:0xcb94ff,sun:0xffddc4,shade:0x20162e},
  cable:{fog:'#cb8390',sky:0xffe5e3,ground:0xbb8a88,sun:0xffce91,shade:0x482f43},
  tide:{fog:'#90e4e6',sky:0xf2ffff,ground:0x9ee9db,sun:0xffebbe,shade:0x244452},
  everest:{fog:'#bad6ed',sky:0xe4f3ff,ground:0xaccbed,sun:0xfff7e9,shade:0x2f3950},
  vesuvius:{fog:'#dc947d',sky:0xf7d9ed,ground:0xff9a62,sun:0xffc08a,shade:0x342337},
  olympus:{fog:'#e6d8f2',sky:0xe4e3ff,ground:0xebc2dd,sun:0xffebbf,shade:0x3a3350}
};
// From a high ledge the far end of the streamed road cuts across the
// panorama. Dissolve distant surfaces together without changing draw order.
function valleyFade({map,offset},distance=215){
  return shader=>{
    shader.uniforms.valley={value:map};
    shader.uniforms.valleyOffset={value:offset};
    shader.uniforms.valleyDistance={value:distance};
    shader.vertexShader='varying vec3 ray;\n'+shader.vertexShader.replace('#include <project_vertex>',
      'ray=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;\n#include <project_vertex>');
    shader.fragmentShader='varying vec3 ray; uniform sampler2D valley; uniform float valleyOffset, valleyDistance;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
      #include <fog_fragment>
      if(vFogDepth>valleyDistance*.62){
        vec3 d=normalize(ray);
        // Match the shifted equirectangular UVs of the summit sky in vista.js.
        vec2 uv=vec2(.5+atan(d.x,-d.z)/PI2,1.-valleyOffset+asin(d.y)*2./PI);
        vec3 sky=linearToOutputTexel(texture2D(valley,uv)).rgb;
        gl_FragColor.rgb=mix(gl_FragColor.rgb,sky,smoothstep(valleyDistance*.62,valleyDistance,vFogDepth));
      }
    `);
  };
}
function dispose(group,keep=[]){
  const items=new Set();
  group.traverse(o=>{
    if(o.geometry)items.add(o.geometry);
    if(o.skeleton)items.add(o.skeleton);
    if(o.material&&!keep.includes(o.material)){
      items.add(o.material);
      if(o.material.map)items.add(o.material.map);
    }
  });
  items.forEach(x=>x.dispose());
  group.removeFromParent();
}

// Board contact trails are a rolling world-space ribbon, never a screen filter.
class SlideMarks{
  constructor(scene){
    this.cursor=0;this.last=null;
    this.p=new T.BufferAttribute(new Float32Array(18*300),3);
    this.p.setUsage(T.DynamicDrawUsage);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',this.p);
    this.mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x2b292d,transparent:true,opacity:.52,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
  }
  clear(){this.p.array.fill(0);this.p.needsUpdate=true;this.cursor=0;this.last=null}
  draw(state,point){
    if(Math.abs(state.slide)<.23||state.crashed){this.last=null;return}
    const k=.38*state.slide;
    const pair=[-1,1].map(d=>[point(state.s,state.x+k*d-.047,.025),point(state.s,state.x+k*d+.047,.025)]);
    if(this.last){
      for(let i=0;i<2;i++){
        const [a,b]=this.last[i],[c,d]=pair[i];
        let j=(this.cursor++%300)*6;
        for(const v of [a,b,c,b,d,c])this.p.setXYZ(j++,v.x,v.y,v.z);
      }
      this.p.needsUpdate=true;
    }
    this.last=pair;
  }
}

// Faint wheel dust follows lateral slip. A bounded point pool leaves the
// board free to move away from a plume without allocating individual meshes.
class Scrub{
  constructor(scene){
    const tile=document.createElement('canvas');tile.width=tile.height=32;
    const c=tile.getContext('2d'),fade=c.createRadialGradient(16,16,0,16,16,16);
    fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
    c.fillStyle=fade;c.fillRect(0,0,32,32);
    const geo=new T.BufferGeometry();
    this.coords=new T.BufferAttribute(new Float32Array(24*3),3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',this.coords);
    this.mat=new T.PointsMaterial({size:.22,map:new T.CanvasTexture(tile),transparent:true,opacity:.34,depthWrite:false});
    this.points=new T.Points(geo,this.mat);
    this.points.frustumCulled=false;
    this.dust=Array.from({length:24},()=>({life:0,p:new V(),v:new V()}));
    this.next=0;this.cooldown=0;
    scene.add(this.points);
  }
  burst(body,strength){
    this.mat.color.set(0xf6e1c8);
    for(let i=0;i<strength*17;i++){
      const d=this.dust[this.next++%this.dust.length];
      d.p.copy(body.base);
      d.v.set((Math.random()-.5)*4,.3+Math.random()*1.8,-Math.random()*5);
      d.v.applyQuaternion(body.orient);
      d.p.addScaledVector(d.v,.07);
      d.life=.12+Math.random()*.36;
    }
  }
  draw(state,origin,right,dt,clear){
    this.mat.size=state.crashed?.68:.22;
    const strength=state.offroad?.85:Math.max(Math.abs(state.slide),state.skid);
    this.cooldown=Math.max(0,this.cooldown-dt);
    if(!clear&&!this.cooldown&&strength>.26&&state.v>3&&!state.crashed){
      this.mat.color.set(state.offroad?0xe5cb9c:0xf6eee3);
      this.cooldown=.024;
      for(const k of [-1,1]){
        const d=this.dust[this.next++%this.dust.length];
        d.p.copy(origin).addScaledVector(right,k*.32*strength);
        d.p.y+=.066;
        d.v.copy(right).multiplyScalar(k*(.25+Math.random()*.5));
        d.v.y=.3+Math.random()*.52;
        d.life=.19+Math.random()*.16;
      }
    }
    let n=0;
    for(const d of this.dust){
      if(clear)d.life=0;
      if(d.life<=0)continue;
      d.life-=dt;d.p.addScaledVector(d.v,dt);
      this.coords.setXYZ(n++,d.p.x,d.p.y,d.p.z);
    }
    this.points.visible=n>0;
    this.coords.needsUpdate=true;
    this.points.geometry.setDrawRange(0,n);
  }
}

export class World{
  constructor(canvas,course){
    this.canvas=canvas;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.localClippingEnabled=true;
    this.backend='WebGL 2';
    this.camera=new T.PerspectiveCamera(55,1,.07,950);
    this.budget=1150000;
    this.load(course);
  }
  load(course){
    if(this.scene)dispose(this.scene);
    this.scene=new T.Scene();
    this.course=course;
    this.layout=survey(course);
    this.materials=roadMaterials(course);
    this.chunks=new Map();
    const id=course.id,night=id==='night';
    const summit=this.summit=summits[id];
    const light=new T.HemisphereLight(summit?.sky??(night?0xcccfff:0xfffbef),summit?.ground??(night?0xad80a9:0xe5d4ba),night?.95:1.88);
    const sun=new T.DirectionalLight(summit?.sun??(night?0xc3d4ff:id==='coast'?0xffdcad:id==='plunge'?0xffdfca:0xfff2d7),night?1.2:2.08);
    sun.position.set(.72,1,.3);
    this.scene.fog=new T.Fog(summit?.fog??fog[id],65,215);
    this.sky=vista(course);
    this.fade=summit?valleyFade(this.sky.userData.valley):null;
    this.rider=new Rider();
    const shade=summit?.shade??(night?0x282839:0x353740);
    castShadow(this.rider,shade);
    this.scene.add(light,sun,this.rider.group,this.sky);
    this.field=new Field(this.scene,course,this.layout,shade);
    const horizon=course.series==='beyond'?valleyFade(this.sky.userData.valley,50):null;
    this.runout=new Runout(this.scene,course,horizon);
    this.kick=0;
    this.marks=new SlideMarks(this.scene);
    this.scrub=new Scrub(this.scene);
    this.weather=weather(this.scene,course);
    this.lastMode=null;this.crashed=false;this.roll=0;this.offset=0;this.pan=0;
    this.stream(0,true);
  }
  stream(s,immediate=false){
    const start=Math.max(0,Math.floor((s-22)/96)),end=Math.min(Math.floor((this.course.length+96)/96),Math.floor((s+245)/96));
    for(const [n,g] of this.chunks){
      if(n<start-1||n>end+1){
        dispose(g,Object.values(this.materials));
        this.chunks.delete(n);
      }
    }
    for(let i=start;i<=end;i++){
      if(this.chunks.has(i))continue;
      const group=buildChunk(this.course,this.layout,i===0?-16:i*96,(i+1)*96,this.materials);
      this.runout.include(group);
      if(this.fade)group.traverse(o=>{
        if(o.material?.fog)o.material.onBeforeCompile=this.fade;
      });
      this.scene.add(group);this.chunks.set(i,group);
      if(!immediate)break;
    }
  }
  resize(w,h,dpr){
    this.w=w;this.h=h;this.dpr=dpr;
    this.camera.aspect=w/h;
    this.n=0;this.elapsed=0;
    this.scale();
  }
  scale(){
    const budget=this.quality==='high'?2800000:this.quality==='low'?470000:this.budget;
    const r=Math.min(this.dpr,Math.sqrt(budget/(this.w*this.h)));
    this.renderer.setSize(Math.floor(this.w*r),Math.floor(this.h*r),false);
  }
  adapt(dt,mode,q){
    if(q!==this.quality){this.quality=q;this.scale()}
    if(mode!=='play'||q!=='auto'||dt<=0||dt>.45||this.lastMode!==mode){this.n=this.elapsed=0;return}
    this.n++;this.elapsed+=dt;
    if(this.elapsed>=2){
      const avg=this.elapsed/this.n;
      const b=clamp(this.budget*(avg>.027?.75:avg<.018?1.08:1),355000,1600000);
      if(b!==this.budget){this.budget=b;this.scale()}
      this.n=this.elapsed=0;
    }
  }
  draw(state,settings,dt,mode){
    const {layout,camera,scene,rider,course}=this;
    const menu=mode==='menu',portrait=this.w/this.h<.94;
    this.adapt(dt,mode,settings.quality);
    dt=Math.min(.1,dt);
    const s=menu?3:state.s,x=menu?1.35:state.x;
    const surface=frame(course,layout,s,x,state.lane);
    const {pitch:grade,bank,h,lane,curve}=surface;
    // Ease the visual centre across the flush entry/exit seams. Race
    // coordinates switch from the whole road to a half lane in one tick.
    const blend=T.MathUtils.smoothstep(Math.abs(lane.center)-course.width*.25,0,.92);
    const lateral=x-lane.center*blend;
    const k=1-Math.exp(-dt*5.2),motion=settings.motion??1;
    const active=mode==='play';
    const elapsed=active?dt:0;
    let station=s,reach=5,shake=0,rollHit=0,enter=false;
    const snap=this.lastMode!==mode||this.lastS>s+1;
    this.stream(s,snap);
    if(course.series==='beyond')for(const chunk of this.chunks.values())chunk.userData.animate?.(menu?dt:elapsed,motion);
    const pos=layout.point(s,x,.02);
    const right=new V(Math.cos(h),0,Math.sin(h)), forward=new V(Math.sin(h),0,-Math.cos(h));
    if(!state.crashed||menu){
      this.runout.clear();
      if(this.crashed||this.lastS>s+1||this.lastMode==='menu'&&!menu){
        rider.reset();this.crashed=false;this.marks.clear();
      }
      rider.group.position.copy(pos);
      rider.group.quaternion.copy(surface.orient);
      rider.group.rotateY(menu?-.09:-state.heading);
      if(menu)this.pan+=dt*settings.motion;
      rider.update(dt,menu?
        {...settings,time:this.pan,speed:10,lean:.24+.033*Math.sin(this.pan*1.9),slide:0,tuck:.22+.035*Math.cos(this.pan*1.61),brake:0,push:0}:
        {...settings,...state,speed:state.v});
      if(!menu)this.marks.draw(state,layout.point);
      this.kick=0;
    }else if(this.crashed!==state.impact){
      if(this.crashed){rider.reset();this.runout.clear();this.marks.clear()}
      rider.group.position.copy(pos);
      rider.group.quaternion.copy(surface.orient);
      // Use the actual riding pose even when restoring a renderer mid-fall.
      rider.update(0,{...settings,...state,speed:state.v});
      beginFall(rider,state,course);
      this.crashed=state.impact;
      this.kick=rider.fall.heat*(state.impact.kind==='bail'&&!state.impact.events.blast?.28:1);
      enter=true;
    }
    const set=(dx,dy,dz)=>pos.clone().addScaledVector(right,dx).addScaledVector(forward,dz).addScaledVector(up,dy-grade*dz);
    let eye,look;
    if(menu){
      const steep=portrait&&(this.summit||course.id==='plunge');
      const phi=(steep?.76:portrait?.55:.93)+Math.sin(this.pan*.35)*(steep?.012:.045);
      const dist=(portrait?4.32:3.13)*(this.summit?.92:1);
      const fov=portrait?51:46;
      camera.fov=fov;
      eye=set(-Math.sin(phi)*dist,steep?.53:portrait?.96:.85,-Math.cos(phi)*dist);
      const dir=pos.clone().sub(eye);dir.y=0;dir.normalize();
      const horiz=dir.clone().cross(up);
      const width=2*dist*Math.tan(fov*Math.PI/360)*camera.aspect;
      look=pos.clone().addScaledVector(horiz,-Math.min(1.48,width*(portrait?.14:.18))-(this.summit?.25:0));
      look.y+=steep?.52:portrait?.32:.89;
    }else{
      const far=settings.camera==='wide',low=settings.camera==='low';
      const lens=rideLens(state.v,settings.motion);
      // Keep a constant following distance along the pitched road. At an
      // 86% grade a fixed horizontal gap would pull the camera 32% back.
      const slope=this.summit?Math.hypot(1,grade):1;
      reach=(far?6.5:low?3.8:4.9)*(portrait?1.15:1)*lens.focal/settings.zoom/slope;
      const height=(far?3.25:low?1.05:2.06)*lens.height/Math.sqrt(settings.zoom);
      const baseFov=(portrait?65:56)+(far?5:0);
      camera.fov=Math.atan(Math.tan(baseFov*Math.PI/360)/lens.focal)*360/Math.PI;
      const shift=clamp(-lateral*.24-curve*25,-1.15,1.15);
      this.offset=snap?shift:this.offset+(shift-this.offset)*k;
      eye=set(this.offset,height,-reach);
      const line=x-.31*lateral+9*lane.slope+state.heading*3.1;
      look=layout.point(s+9,line,low?-.48:-.13);
      if(this.summit)look.y+=grade*2.45;
      if(this.crashed){
        const body=fallPose(course,layout,state,rider,surface,elapsed);
        const f=rider.fall;
        const {age,side,heat,strike,events}=f;
        if(enter&&events.blast)this.field.blast.emit(f,surface,pos,motion);
        if(events.eject){
          this.runout.draw(f,body.local,rider.group.position,body.orient);
          if(f.splashPoint&&!f.splashed){
            f.splashed=true;
            this.field.blast.emit(f,body,rider.group.position,motion);
          }
        }
        station=body.s;
        if(active){
          this.field.fragments.collision(state,rider,body,enter,motion);
          if(enter&&state.impact.kind!=='bail'||rider.fall.bodyStrike>.27)this.scrub.burst(body,motion*(enter?heat:rider.fall.bodyStrike));
        }
        // Keep the rider central and widen the shot as the deck escapes.
        // Reframe in the local road direction even after a hairpin.
        forward.set(Math.sin(body.h),0,-Math.cos(body.h));
        right.set(-forward.z,0,forward.x);
        const spread=events.blast?0:body.deck.distanceTo(body.target);
        const edge=body.x-body.lane.center;
        const across=clamp(-edge*.59,-1.62,1.62);
        const pullback=Math.min(spread*.17,1.1);
        const distance=Math.max(3.8,reach)+pullback;
        // Reactions are tied to physical impacts. Reduced motion keeps
        // the tracking shot and cuts all additional jolts and horizon roll.
        const impulse=motion*(.55+.45*heat);
        this.kick=Math.max(this.kick*Math.exp(-elapsed*9.8),strike);
        shake=this.kick*impulse;
        rollHit=side*(.083*shake*Math.cos(age*36)-.065*heat*impulse*Math.sin(Math.min(age*3.7,Math.PI)));
        eye.copy(body.target).addScaledVector(forward,-distance+shake*.29)
          .addScaledVector(right,across+side*shake*.18*Math.cos(age*38));
        eye.y+=height+body.pitch*distance+.63-body.height*.45+shake*.22*Math.sin(age*52);
        look=body.target.clone().lerp(body.deck,events.blast?0:Math.min(.21,.59/(spread+.01))).addScaledVector(forward,.47);
        look.y+=.21+shake*.12*Math.cos(age*57);
        camera.fov+=motion*(2*pullback+4*shake);
        if(events.eject){
          const follow=T.MathUtils.smoothstep(age,.08,1.12);
          const push=T.MathUtils.smoothstep(age,.48,3.8);
          const space=f.terrain==='space',wet=f.terrain==='water';
          const boom=(portrait?5.6:4.65)+follow*.46+push*(space?3.9:1.84);
          const orbit=space?0:push*motion;
          const view=new V(-side*(.83+follow*(space?2.7:1.67)+2.3*orbit),(space?1.46:2.18)+follow*(wet?1.0:.48),boom-orbit*1.7);
          const focus=body.local;
          const floor=f.ground(focus.x+view.x,focus.z+view.z);
          // Keep the camera above the uphill face and outside the rail
          // after landing, even when the rider slides into a hollow.
          if(Number.isFinite(floor))view.y=Math.max(view.y,floor-focus.y+1.14);
          view.x+=side*shake*.11*Math.cos(age*38);
          view.y+=shake*.13*Math.sin(age*52);
          eye.copy(body.target).add(view.applyQuaternion(body.orient));
          look.copy(body.target);
          look.y+=.12+shake*.1*Math.sin(age*37);
          camera.fov+=follow*motion*5;
        }
        if(events.blast&&age<.52){
          // Let the rider fly away from the blast before the chase camera
          // catches up. Account for the steeper vertical sightline on hills.
          const hold=1-T.MathUtils.smoothstep(age,.19,.52);
          const origin=f.blastOrigin.clone().applyQuaternion(surface.orient).add(pos);
          const perch=new V(-side*1.86,3.18,5).applyQuaternion(surface.orient).add(origin);
          eye.lerp(perch,hold);
          look.lerp(origin.addScaledVector(up,.71),.66*hold);
          camera.fov+=hold*4*motion;
        }
      }else if(state.contact>0){
        // A shoulder check feels different from a full separation.
        const bump=clamp(state.contact,0,1)*motion;
        eye.y+=Math.sin(state.time*36)*.036*bump;
        rollHit=Math.sin(state.time*23)*.026*bump;
      }
    }
    this.field.draw(state,menu,elapsed,reach,motion,station);
    camera.position.copy(eye);
    camera.up.copy(up);camera.lookAt(look);
    const roll=menu||state.crashed?0:motion*(.035*state.lean+.44*bank);
    this.roll=snap?roll:this.roll+(roll-this.roll)*k;
    camera.rotateZ(this.roll+rollHit);
    const reset=menu||this.lastS>s+1&&!enter;
    this.field.fragments.draw(camera,elapsed,reset);
    this.field.blast.draw(camera,elapsed,reset);
    camera.updateProjectionMatrix();this.sky.position.copy(eye);
    this.scrub.draw(state,pos,right,elapsed,menu||this.lastS>s+1);
    this.rider.light(!this.rider.fall?.events.eject);
    this.weather?.(eye,right,s,menu?dt:elapsed,motion);
    this.renderer.render(scene,camera);
    this.lastMode=mode;this.lastS=s;
  }
  dispose(){dispose(this.scene);this.renderer.dispose()}
}
