import * as T from './three.module.min.js';
import {Rider} from './rider.js';
import {road} from './physics.js';
import {survey, buildChunk, roadMaterials, rideLens} from './pass.js';
import {vista} from './vista.js';

const V=T.Vector3,up=new V(0,1,0),clamp=T.MathUtils.clamp;
const fog={plunge:'#c7c6d3',alpine:'#b4d9e3',coast:'#f3ceb0',forest:'#f4d5ac',desert:'#fdc190',night:'#886d91'};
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
  draw(state,origin,right,dt,clear){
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
    this.materials=roadMaterials();
    this.chunks=new Map();
    const id=course.id,night=id==='night';
    const light=new T.HemisphereLight(night?0xcccfff:0xfffbef,night?0xad80a9:0xe5d4ba,night?.95:1.88);
    const sun=new T.DirectionalLight(night?0xc3d4ff:id==='coast'?0xffdcad:id==='plunge'?0xffdfca:0xfff2d7,night?1.2:2.08);
    sun.position.set(.72,1,.3);
    this.scene.fog=new T.Fog(fog[id],65,215);
    this.sky=vista(course);
    this.rider=new Rider();
    // Project the animated rig onto its local pavement plane in the skinning shader.
    const body=this.rider.mesh;
    const shade=new T.MeshBasicMaterial({color:night?0x282839:0x353740,side:T.DoubleSide});
    this.sunLocal=new V();
    shade.onBeforeCompile=shader=>{
      shader.uniforms.localSun={value:this.sunLocal};
      shader.vertexShader='uniform vec3 localSun;\n'+shader.vertexShader.replace('#include <project_vertex>',
        'transformed -= localSun * (transformed.y - 0.004) / max(0.45,localSun.y);\n#include <project_vertex>');
    };
    const cast=new T.SkinnedMesh(body.geometry,shade);
    cast.bind(body.skeleton,body.bindMatrix);
    cast.frustumCulled=false;
    this.rider.group.add(cast);
    this.scene.add(light,sun,this.rider.group,this.sky);
    this.marks=new SlideMarks(this.scene);
    this.scrub=new Scrub(this.scene);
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
    const {grade,bank,curve}=road(course,s),a=layout.axis(s);
    const k=1-Math.exp(-dt*5.2);
    this.stream(s);
    const snap=this.lastMode!==mode||this.lastS>s+1;
    const pos=layout.point(s,x,.02);
    const orient=new T.Euler(-Math.atan(grade),-a.h,-Math.atan(bank),'YXZ');
    if(!state.crashed||menu){
      if(this.crashed||this.lastS>s+1||this.lastMode==='menu'&&!menu){
        rider.reset();this.crashed=false;this.marks.clear();
      }
      rider.group.position.copy(pos);
      rider.group.rotation.copy(orient);
      rider.group.rotateY(menu?-.09:-state.heading);
      if(menu)this.pan+=dt*settings.motion;
      rider.update(dt,menu?
        {...settings,time:this.pan,speed:10,lean:.24+.033*Math.sin(this.pan*1.9),slide:0,tuck:.22+.035*Math.cos(this.pan*1.61),brake:0,push:0}:
        {...settings,...state,speed:state.v});
      if(!menu)this.marks.draw(state,layout.point);
    }else if(!this.crashed){
      rider.group.position.copy(pos);
      rider.group.rotation.copy(orient);
      const hit=Math.sign(x);
      rider.crash({vx:Math.abs(x)>course.width/2?-hit*(1.65+Math.abs(state.vx)*.45):state.vx,vy:Math.min(4,1+.14*state.v),vz:-state.v*.88});
      this.crashed=true;
    }
    const right=new V(Math.cos(a.h),0,Math.sin(a.h)), forward=new V(Math.sin(a.h),0,-Math.cos(a.h));
    const set=(dx,dy,dz)=>pos.clone().addScaledVector(right,dx).addScaledVector(forward,dz).addScaledVector(up,dy-grade*dz);
    let eye,look;
    if(menu){
      const fjord=portrait&&course.id==='plunge';
      const phi=(fjord?.76:portrait?.55:.93)+Math.sin(this.pan*.35)*(fjord?.012:.045);
      const dist=portrait?4.32:3.13;
      const fov=portrait?51:46;
      camera.fov=fov;
      eye=set(-Math.sin(phi)*dist,fjord?.53:portrait?.96:.85,-Math.cos(phi)*dist);
      const dir=pos.clone().sub(eye);dir.y=0;dir.normalize();
      const horiz=dir.clone().cross(up);
      const width=2*dist*Math.tan(fov*Math.PI/360)*camera.aspect;
      look=pos.clone().addScaledVector(horiz,-Math.min(1.48,width*(portrait?.14:.18)));
      look.y+=fjord?.52:portrait?.32:.89;
    }else{
      const far=settings.camera==='wide',low=settings.camera==='low';
      const lens=rideLens(state.v,settings.motion);
      // Travel with the widening view to hold the rider's apparent size.
      const reach=(far?6.5:low?3.8:4.9)*(portrait?1.15:1)*lens.focal/settings.zoom;
      const height=(far?3.25:low?1.05:2.06)*lens.height/Math.sqrt(settings.zoom);
      const baseFov=(portrait?65:56)+(far?5:0);
      camera.fov=Math.atan(Math.tan(baseFov*Math.PI/360)/lens.focal)*360/Math.PI;
      const shift=clamp(-x*.24-curve*25,-1.15,1.15);
      this.offset=snap?shift:this.offset+(shift-this.offset)*k;
      eye=set(this.offset,height,-reach);
      look=layout.point(s+9,x*.69+(state.heading*3.1),low?-.48:-.13);
      if(this.crashed){
        const body=rider.tumble(mode==='play'?dt:0);
        const p=body.clone().applyQuaternion(rider.group.quaternion).add(rider.group.position);
        const over=eye.copy(p).addScaledVector(forward,-reach).addScaledVector(right,-Math.sign(x)*1.45);
        over.y+=height+grade*reach+.55;
        look=p.clone().addScaledVector(forward,1.25);
        look.y+=.12;
      }
      if(!snap&&this.crashed)eye.lerp(camera.position,1-k);
    }
    camera.position.copy(eye);
    camera.up.copy(up);camera.lookAt(look);
    const roll=menu||state.crashed?0:settings.motion*(.035*state.lean+.44*bank);
    this.roll=snap?roll:this.roll+(roll-this.roll)*k;
    camera.rotateZ(this.roll);
    camera.updateProjectionMatrix();this.sky.position.copy(eye);
    this.scrub.draw(state,pos,right,dt,menu||this.lastS>s+1);
    this.sunLocal.set(.72,1,.3).applyQuaternion(rider.group.quaternion.clone().invert());
    this.renderer.render(scene,camera);
    this.lastMode=mode;this.lastS=s;
  }
  dispose(){dispose(this.scene);this.renderer.dispose()}
}
