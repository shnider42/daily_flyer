import {moveWorld,rail} from './movement.js';
import {simpleCircuit,liteShow} from './lite.js';
import * as T from './vendor/three.module.js';
import {circuit,xyz,clamp} from './course.js';
import {createCar,liveries} from './car.js';
import {createRider} from './rider.js';
import {wallDistance} from './landmarks.js';
import {WreckFX} from './wreck.js';

function environment(){
 const cv=document.createElement('canvas');cv.width=512;cv.height=256;
 const c=cv.getContext('2d'),g=c.createLinearGradient(0,0,0,256);
 for(const [d,a] of [[0,'#84909c'],[.28,'#8a9eb3'],[.45,'#f7fcff'],[.5,'#8c97a0'],[.53,'#34393e'],[1,'#898584']])g.addColorStop(d,a);
 c.fillStyle=g;c.fillRect(0,0,512,256);
 for(let j=0;j<7;j++){
  c.fillStyle='#f9ffff';c.fillRect(84*j,59,70,22); c.fillRect(j*85+13,90,2,39);
  c.fillStyle='#313a43';c.fillRect(j*85+22,116,40,14);
 }
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.mapping=T.EquirectangularReflectionMapping;return tex;
}
function dispose(obj){
 if(!obj)return;
 const done=new Set();
 obj.traverse(o=>{
  if(o.isInstancedMesh)o.dispose();
  if(o.geometry)o.geometry.dispose();
  for(const m of [].concat(o.material||[])){
   if(done.has(m))continue;done.add(m);m.map?.dispose();m.alphaMap?.dispose();m.dispose();
  }
 });
 obj.clear();
}
const diff=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const front=-2.205;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function onRoad(t,s,d,h=0){
 const p=t.at(s),q=t.at(s+1.45),r=t.at(s-1.45);
 return {point:xyz(p,d,h),yaw:p.heading,pitch:Math.atan((q.y-r.y+d*(q.bank-r.bank))/2.9),bank:Math.atan(p.bank)};
}

// The camera and the contact patch stay on the road frame as the shell tumbles.
// Roll is around the long axis, pitch around the transverse axis. The simulation
// gives us the vertical displacement of the pivot half a metre above the floor.
const roadQ=new T.Quaternion(),localQ=new T.Quaternion();
const floorQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
function resetShadow(o){
 const patch=o.userData.contactShadow;
 if(patch){
  patch.position.set(0,.017,0);patch.quaternion.copy(floorQ);
  patch.material.opacity=1;patch.scale.set(1,o.userData.shadowLength??1,1)
 }
 o.userData.ground=null
}
function place(o,c,p){
 o.position.set(...p.point);o.rotation.set(p.pitch,-p.yaw,p.bank,'YXZ');o.rotateY(-c.angle);
 if(!c.lift&&!c.pitch&&!c.roll){
  if(o.userData.ground)resetShadow(o);
  o.rotateZ(clamp(c.steer*Math.abs(c.speed)*.0011,-.033,.033));
  if(c.braking&&c.speed>4)o.rotateX(-.013);
  return
 }
 const lift=c.lift||0;
 roadQ.copy(o.quaternion);
 o.translateY(.5);o.position.y+=lift;o.rotateX(c.pitch||0);o.rotateZ(c.roll||0);o.translateY(-.5);
 const ground=o.userData.ground??={position:new T.Vector3(),quaternion:new T.Quaternion()};
 ground.position.set(...p.point);ground.position.y+=.018;
 ground.quaternion.copy(roadQ);
 ground.fade=1/(1+.58*Math.max(0,lift));
 const ends=c.wear?.collapse;
 const length=ends?1-.188*(ends[0]+ends[1]):1;
 ground.length=(1-.4*Math.abs(Math.sin(c.pitch||0)))*length;
 const patch=o.userData.contactShadow;
 if(patch){
  localQ.copy(o.quaternion).invert();
  patch.position.copy(ground.position).sub(o.position).applyQuaternion(localQ);
  patch.quaternion.copy(localQ).multiply(roadQ).multiply(floorQ);
  patch.material.opacity=ground.fade;patch.scale.y=ground.length
 }
}

// Camera bearings increase from straight down the circuit towards its right
// edge. Pick the clearer of two three-quarter views, then hold the horizon as
// the vehicle spins. The final camera slowly comes round to the impact site.
function incidentCamera(view,c,ref,dt,approach){
 const cam=view.cam,track=view.track;
 const age=c.wreckAge||0;
 const [nose,tail,left,right]=c.wear?.collapse||[0,0,0,0];
 const end=nose>=tail?1:-1;
 const severe=Math.max(nose,tail,left,right);
 const survey=reduced ? .5 : clamp((age-1.2)/3.6,0,1);
 const settle=survey*survey*(3-2*survey);
 const depth=approach?8.9:8.65-2.65*settle;
 const sideMax=wallDistance(track,c.s,c.d)-2.05;
 const lo=clamp((-sideMax-c.d)/depth,-1,1),hi=clamp((sideMax-c.d)/depth,-1,1);
 const free=a=>{
  const x=clamp(Math.sin(a),lo,hi);
  return Math.cos(a)<0?Math.PI-Math.asin(x):Math.asin(x)
 };
 const sideHit=Math.max(left,right)>Math.max(nose,tail);
 const theta=sideHit ? 1.23 : end===1 ? .86 : Math.PI-.86;
 const candidate=s=>c.angle+s*theta;
 let shot=view.shot;
 if(!shot||shot.car!==c||approach!==shot.approach){
  const score=s=>{
   const aim=candidate(s),clear=free(aim);
   const damage=s>0?right-left:left-right;
   return Math.abs(diff(aim,clear))-.88*damage+.12*Math.abs(diff(Math.PI,clear))
  };
  const sign=score(1)<score(-1)?1:-1;
  const bearing=approach?Math.PI+.27:shot?.car===c?shot.bearing:candidate(sign);
  shot=view.shot={car:c,bearing:free(bearing),sign,approach,roadYaw:ref.yaw}
 }else{
  shot.bearing-=diff(shot.roadYaw,ref.yaw);
  shot.roadYaw=ref.yaw
 }
 if(!reduced&&age>1.1&&!approach){
  // A damaged door changes sides when the car comes to rest on its roof.
  // If the wall blocks that side, keep the broadside view from the track.
  const opposite=candidate(-shot.sign);
  const flipped=sideHit&&Math.cos(c.roll||0)<0&&Math.abs(diff(opposite,free(opposite)))<.52;
  const side=flipped?-shot.sign:shot.sign;
  const aim=free(candidate(side)-end*side*(sideHit?.28:.21)*settle);
  const step=diff(shot.bearing,aim);
  shot.bearing+=clamp(step*(1-Math.exp(-dt*2.25)),-dt*.92,dt*.92)
 }
 // Don't follow a spinning car through a wall, even on a banked curve.
 shot.bearing=free(shot.bearing);
 const across=Math.sin(shot.bearing)*depth,along=Math.cos(shot.bearing)*depth;
 const [x,y,z]=ref.point,ca=Math.cos(ref.yaw),sa=Math.sin(ref.yaw);
 const shake=reduced?0:view.shake*.22+(c.landing||0)*.09;
 const lift=Math.max(0,c.lift||0);
 const slope=clamp(across*Math.tan(ref.bank)+along*Math.tan(ref.pitch),-1.55,1.55);
 const height=(approach?3.1:4.65-2.24*settle)+slope;
 cam.position.set(x+ca*across+sa*along,
  y+Math.max(2.2,height)+lift*.66+shake*(Math.random()-.5),z+sa*across-ca*along);
 cam.up.set(0,1,0);
 const lead=approach?clamp((track.width/2+3-c.d)*.38,0,1.45):0;
 const focus=.79+lift*.81;
 cam.lookAt(x+ca*lead,y+focus,z+sa*lead);
 // Keep enough space for the whole car in portrait as well as landscape.
 const shortened=clamp((nose+tail-.83)*1.28,0,1);
 const half=approach?3.05:3.65+.36*severe-(1.45+.36*severe+.47*shortened)*settle;
 const span=Math.max(half,(approach?4.55:3.76-(.7+.65*shortened)*settle)/cam.aspect);
 cam.fov=360/Math.PI*Math.atan(span/Math.hypot(depth,cam.position.y-y-focus))
}

class Trails{
 constructor(scene){
  this.n=380;this.k=0;this.prev=[];
  const geo=new T.BufferGeometry();this.data=new T.BufferAttribute(new Float32Array(this.n*18),3);
  this.data.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',this.data);
  const o=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x272528,transparent:true,opacity:.57,side:T.DoubleSide,depthWrite:false}));
  o.frustumCulled=false;this.mesh=o;scene.add(o);
 }
 clear(){this.data.array.fill(0);this.prev=[];this.data.needsUpdate=true}
 stamp(t,car){
  if(car.slip<.22||Math.abs(car.speed)<5||car.offroad||car.ghost){this.prev[car.id]=null;return}
  const last=this.prev[car.id];if(last&&Math.abs(last.s-car.s)<.8)return;
  const co=Math.cos(car.angle),si=Math.sin(car.angle);
  const edge=x=>xyz(t.at(car.s-1.22*co-x*si),car.d-1.22*si+x*co,.048);
  let points=[edge(-.91),edge(-.69),edge(.69),edge(.91)];
  if(last&&Math.abs(last.s-car.s)<5)for(let j of [0,2]){
   const [a,b,c,d]=[last.points[j],last.points[j+1],points[j+1],points[j]];
   this.data.array.set([...a,...b,...c,...a,...c,...d],(this.k++%this.n)*18);this.data.needsUpdate=true;
  }
  this.prev[car.id]={s:car.s,points};
 }
}

export class View{
 constructor(host,preview){
  this.host=host;this.preview=preview;
  this.liteCanvas=document.createElement('canvas');this.slow=0;this.compat=false;
  try{
  this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  this.renderer.setClearColor(0x000000,0);
  const gl=this.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
  this.backend=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  this.software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(this.backend);
  }catch{this.backend='Canvas';this.software=true;this.compat=true}
  this.canvas=this.renderer?.domElement||this.liteCanvas;host.append(this.canvas);
  this.cam=new T.PerspectiveCamera(44,1,.09,3200);
  this.env=environment();
  this.shop=new T.Scene();this.shop.environment=this.env;
  const fill=new T.HemisphereLight(0xf6fbff,0xf5e7d9,1.98),sun=new T.DirectionalLight(0xfff8ed,2.22);
  sun.position.set(-5,8,-4);
  const rim=new T.DirectionalLight(0xdfefff,1.5);rim.position.set(3,3,2);this.shop.add(fill,sun,rim);
  this.angle=front;this.upright=.235;this.speed=0;this.models=[];this.shake=0;this.budget=this.software?208000:1760000;this.sample=[];
  this.show=true;this.dirty=true;this.quality='auto';
  const rotate=e=>{
   if(!this.drag||this.drag.id!==e.pointerId)return;
   const x=e.clientX-this.drag.x;
   this.speed=-x*.0022;this.angle-=x*.012;this.upright=clamp(this.upright+(e.clientY-this.drag.y)*.004,.035,.79);
   this.drag={id:e.pointerId,x:e.clientX,y:e.clientY};this.dirty=true;
  };
  host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);this.drag={id:e.pointerId,x:e.clientX,y:e.clientY};this.speed=0};
  host.onlostpointercapture=()=>{this.drag=null};host.onpointermove=rotate;
  host.ondblclick=()=>{this.angle=front;this.upright=.235;this.speed=0;this.dirty=true};
  new ResizeObserver(()=>this.resize()).observe(host);
  window.addEventListener('resize',()=>this.resize());
 }
 get lite(){return !this.renderer||this.quality==='lite'||(this.compat&&this.quality==='auto')}
 resize(){
  const next=this.lite&&(!this.show||!this.renderer)?this.liteCanvas:this.renderer.domElement;
  if(this.canvas!==next){this.canvas.replaceWith(next);this.canvas=next}

  const w=this.canvas.parentElement.clientWidth,h=this.canvas.parentElement.clientHeight;
  if(!w||!h)return;
  this.cam.aspect=w/h;
  const budget=this.canvas===this.liteCanvas?425000:this.show?2500000:this.quality==='low'?(this.software?137000:530000):this.quality==='high'?4600000:this.budget;
  const ratio=Math.min(Math.max(devicePixelRatio,this.show?1.4:1),this.show?2:1.8,Math.sqrt(budget/(w*h)));
  const W=Math.floor(w*ratio),H=Math.floor(h*ratio);
  if(this.canvas.width!==W||this.canvas.height!==H){
   if(this.canvas===this.liteCanvas){this.canvas.width=W;this.canvas.height=H}
   else this.renderer.setSize(W,H,false);
  }
  this.cam.updateProjectionMatrix();this.dirty=true;
 }
 setCar(n){
  if(this.hero&&n===this.n)return;
  if(this.hero){this.hero.userData.update(0,0,false,0);this.hero.removeFromParent();dispose(this.hero)}
  this.previewWear=null;this.n=n;this.hero=createCar(n,true);this.shop.add(this.hero);this.dirty=true
 }
 previewDamage(car,dt=0){
  this.previewWear=car?.wear||null;
  this.hero.userData.update(0,0,false,dt,this.previewWear);
  this.dirty=true;this.showroom(0)
 }
 model(n){return this.models[n]??=createCar(n,false)}
 showroom(dt){
  if(!this.show)return;
  if(!this.drag&&Math.abs(this.speed)>.0003&&!reduced){this.angle+=this.speed*dt*60;this.speed*=Math.pow(.881,dt*60);this.dirty=true}
  if(!this.dirty)return;
  this.dirty=false;
  const radius=8.45,ang=this.angle,elev=this.upright;
  const half=Math.max(1.21+Math.max(0,elev-.23)*1.73,2.66/this.cam.aspect);
  const pos=radius*Math.cos(elev);
  this.cam.position.set(pos*Math.sin(ang),.60+radius*Math.sin(elev),pos*Math.cos(ang));
  this.cam.fov=360/Math.PI*Math.atan(half/radius);
  this.cam.updateProjectionMatrix();this.cam.up.set(0,1,0);this.cam.lookAt(.04,.54,-.22);
  if(this.renderer)this.renderer.render(this.shop,this.cam);else liteShow(this.canvas,this.cam,this.n,this.previewWear);
 }
 setTrack(t){
  if(this.track===t)return;
  if(this.world){dispose(this.world.scene);this.world=null}
  this.track=t;this.world=circuit(t,this.env);
  this.trails=new Trails(this.world.scene);this.effects=new WreckFX(this.world.scene);
  this.chunks=[];
  this.world.scene.traverse(o=>{
   if(o.userData.chunk||o.isMesh&&o.name&&Number.isFinite(+o.name)){
    if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
    this.chunks.push(o)
   }
  });
  // Render the actual course for its selector so the preview follows scenery changes.
  const sample=[['7',71, 4,5.2, 0],['8',9,5,8,0],['1',34,4,4.8,-3],
                ['2',154,-4,5,2],['7',61,4,6.2,0]][t.id];
  const [corner,approach,side,height,target]=sample;
  const sp=t.turns.find(a=>a.number===corner).s-approach,p=t.at(sp),q=t.at(sp+55);
  const ctx=this.preview.getContext('2d');
  this.renderer?.setSize(820,410,false);
  this.cam.aspect=2;this.cam.fov=52;this.cam.updateProjectionMatrix();
  this.cam.position.set(...xyz(p,side,height));this.cam.up.set(0,1,0);
  this.cam.lookAt(...xyz(q,target,t.id===1?1.8:2.9));
  if(this.renderer){this.world.skybox.position.copy(this.cam.position);this.renderer.render(this.world.scene,this.cam);
  ctx.drawImage(this.canvas,0,0,this.preview.width,this.preview.height)}else simpleCircuit(this.preview,this.cam,t,sp);this.resize();this.showroom(0);
 }
 clearRiders(){
  for(const model of this.riders||[])if(model){
   model.removeFromParent();
   if(model.userData.dispose)model.userData.dispose();else dispose(model)
  }
  this.riders=[]
 }
 garage(){
  this.clearRiders();
  this.ghostCar?.removeFromParent();this.show=true;this.host.append(this.canvas);this.hero.removeFromParent();this.shop.add(this.hero);
  resetShadow(this.hero);this.hero.position.set(0,0,0);this.hero.rotation.set(0,0,0);this.hero.visible=true;
  this.previewWear=null;this.effects.clear();
  this.hero.userData.update(0,0,false,0);
  for(const model of this.models)if(model){model.removeFromParent();model.userData.update(0,0,false,0)}
  this.trails.clear();
  this.resize();this.showroom(0)
 }
 grid(race,ids){
  this.clearRiders();
  this.previewWear=null;this.effects.clear();this.show=false;this.gridIds=ids;document.getElementById('road').append(this.canvas);
  this.pack=race.cars.map((car,i)=>{
   const obj=i===0?this.hero:this.model(ids[i]);this.world.scene.add(obj);return obj;
  });
  if(this.ghostCar)this.ghostCar.removeFromParent();
  this.trails.clear();this.shot=null;this.yaw=undefined;this.shake=0;this.kick=0;this.sample=[];this.resize();
 }
 impact(v,wear){
  if(reduced)return;
  this.shake=Math.max(v,this.shake);
  this.kick=(wear?.shock||0)*([0,-1,1,-1,1,-1,1,0][wear?.zone]||0)
 }
 adaptive(elapsed){
  if(this.quality!=='auto'||this.lite||elapsed<.002||document.hidden)return;
  this.slow=elapsed>.097?this.slow+(elapsed>.52?2:1):Math.max(0,this.slow-1);
  if(this.slow>=4){this.compat=true;this.resize();return}
  if(elapsed>2)return;
  this.sample.push(elapsed);if(this.sample.length<(elapsed>.055?12:90))return;
  const mean=this.sample.reduce((a,b)=>a+b,0)/this.sample.length;this.sample.length=0;
  const max=Math.min(this.software?440000:2100000,innerWidth*innerHeight*Math.min(1.8,devicePixelRatio)**2);
  const next=mean>1/38?Math.max(this.software?145000:405000,Math.min(max,this.budget)*.78):mean<1/55?Math.min(max,this.budget*1.13):this.budget;
  if(Math.abs(next-this.budget)>20000){this.budget=next;this.resize()}
 }
 run(race,dt,mode,back,ghost=null,watching=0){
  const car=race.cars[watching],t=this.track,cam=this.cam;
  const rider=car.rider,eye=rider||car;
  this.riders??=[];
  for(const c of race.cars){
   const r=c.rider;
   let body=this.riders[c.id];
   if(!r||Math.abs(race.distance(eye.s,r.s))>175){
    if(body)body.visible=false;
    continue
   }
   if(!body||!this.lite&&!body.userData.update){
    body=this.riders[c.id]=this.lite?new T.Group():createRider(liveries[this.gridIds[c.id]]);
    if(!this.lite)this.world.scene.add(body)
   }
   body.visible=!(c===car&&!r.fall&&!back&&mode===2);
   if(!body.visible)continue;
   const p=onRoad(t,r.s,r.d,.026);
   body.position.set(...p.point);body.rotation.set(p.pitch,-p.yaw,p.bank,'YXZ');
   body.rotateY(-r.angle);
   let pose=r;
   if(r.fall){
    body.updateMatrix();
    pose={...r,bodyMatrix:body.matrix,track:t,leftGap:wallDistance(t,r.s,-1)+r.d,
     rightGap:wallDistance(t,r.s,1)-r.d}
   }
   if(!this.lite)body.userData.update(pose);
   else body.userData.rider=pose
  }
  if(ghost){
   if(!this.ghostCar){
    const m=new T.MeshBasicMaterial({color:0x89efff,transparent:true,opacity:.32,depthWrite:false,blending:T.AdditiveBlending});
    // A replay must never inherit damage from the rival using this paint.
    this.ghostCar=createCar(3,false);
    this.ghostCar.traverse(o=>{
     if(!o.isMesh)return;
     o.material.map?.dispose();o.material.dispose();
     o.material=m;if(o.geometry.type==='PlaneGeometry')o.visible=false
    })
   }
   const g=this.ghostCar;if(!g.parent)this.world.scene.add(g);
   g.visible=true;g.userData.s=ghost.s;const p=onRoad(t,ghost.s,ghost.d,.034);
   g.position.set(...p.point);g.rotation.set(p.pitch,-p.yaw,p.bank,'YXZ');g.rotateY(-ghost.angle);
  }else if(this.ghostCar)this.ghostCar.visible=false;
  let ref;
  this.effects.advance(dt);
  for(let c of race.cars){
   const o=this.pack[c.id];const distance=Math.abs(race.distance(c.s,eye.s));
   o.visible=distance<405;if(!o.visible)continue;
   const p=onRoad(t,c.s,c.d,.032);
   place(o,c,p);
   if(!this.lite)o.userData.update(c.speed,c.steer,c.braking,dt,c.wear);
   this.effects.car(c,o,liveries[this.gridIds[c.id]],dt,distance,t);
   if(c===car)ref=p;
   if(distance<130)this.trails.stamp(t,c);
  }
  const wreck=!rider&&car.dnf&&Math.max(...(car.wear?.collapse||[0]))>.27;
  const approach=!!car.wallRun&&!car.dnf;
  const isHood=!wreck&&!approach&&!rider?.fall&&mode===2&&!back;
  if(rider){
   // Keep the view behind the rider's actual heading. A fall holds the
   // release bearing while the road turns beneath us. Only the rails can
   // constrain the boom. No look-ahead along the centreline.
   this.shot=null;this.yaw=undefined;
   const r=rider,f=r.fall,p=t.at(r.s),[x,y,z]=xyz(p,r.d),sign=back?-1:1;
   const hood=isHood,high=mode===3,close=mode===1;
   const release=f&&Math.hypot(f.vx0,f.vz0)>1?Math.atan2(f.vx0,-f.vz0):p.heading+r.angle;
   const si=Math.sin(release),co=Math.cos(release);
   let side=0,along=sign*(hood?-.12:high?7.3:close?3.68:4.95);
   let rise=hood?(r.mode==='foot'?1.66:r.tuck?1.12:1.43):high?4.45:close?1.92:2.38;
   let aim=hood?rise-.95:1.02,lead=sign*(hood?12:high?5:2.85);
   if(f){
    const settle=reduced?0:clamp((f.age-1.3)*.54,0,1);
    const lift=f.height??Math.max(0,f.lift*f.age-4.905*f.age*f.age);
    if(this.spillSeed!==f.seed){
     this.spillSeed=f.seed;
     this.spillDir=r.d>2?-1:r.d<-2?1:(f.seed&4?1:-1)
    }
    along=sign*(6.15+Math.min(1.3,Math.hypot(f.speed,f.side)*.043)-1.75*settle);
    side=this.spillDir*(1.2+2.3*settle);
    rise=3.15+.68*settle+lift*.56+this.shake*(Math.random()-.5)*.26;
    aim=.53+lift*.78;lead=0
   }
   const eye={s:r.s,d:r.d};
   const floor=moveWorld(t,eye,co*side-si*along,si*side+co*along,p);
   rail(t,eye,floor,.44,wallDistance);
   const [cx,cy,cz]=xyz(floor,eye.d);
   cam.position.set(cx,Math.max(y+rise-.94,cy+rise),cz);
   const grade=f?0:clamp(r.grade||0,-.26,.26);
   cam.up.set(0,1,0);cam.lookAt(x+si*lead,y+aim+grade*lead,z-co*lead);
   cam.fov=f?55+(cam.aspect<1?22:0):(hood?72:close?57:51)+Math.min(8,Math.abs(r.speed)*.34)+(cam.aspect<1?17:0)
  }else if(wreck||approach){
   incidentCamera(this,car,ref,dt,approach);
   this.yaw=undefined
  }else{
   this.shot=null;
   const close=mode===1,wide=mode===3;
   const sp=clamp(Math.abs(car.speed)/73,0,1);
   const dist=back?6.4:isHood?-.49:close?5.95:wide?10:7.65;
   const rise=back?2.45:isHood?1.06:close?1.92:wide?5.15:3.14;
   const h=ref.yaw+car.angle;
   const speedAngle=Math.atan2(car.sideSpeed,Math.max(3,car.speed));
   const targetYaw=h+(isHood?0:clamp(speedAngle,-1.08,1.08)*.64);
   if(this.yaw===undefined||isHood||dt===0)this.yaw=targetYaw;
   this.yaw+=diff(this.yaw,targetYaw)*(1-Math.exp(-dt*12));
   const yaw=this.yaw+(back?Math.PI:0),co=Math.cos(yaw),si=Math.sin(yaw);
   const [x,y,z]=ref.point,bank=ref.bank;
   const flat=!reduced&&car.wear.wheels.some(v=>v>=.6);
   const thud=flat?.034*Math.min(1,sp*5)*Math.sin((car.s%2.06)*3.05):0;
   const bounce=(!reduced&&car.offroad?sp*.08:0)+this.shake*.32;
   const offset=isHood?-.29:0;
   cam.position.set(x-si*dist+co*offset,y+rise+thud-ref.pitch*dist+(Math.random()-.5)*bounce,z+co*dist+si*offset);
   cam.up.set(-co*(bank*.5+this.kick*.14),1,-si*(bank*.5+this.kick*.14));
   const grade=t.turns?clamp((t.at(car.s+(back?-13:13)).y-ref.point[1]+car.d*Math.tan(ref.bank))/13,-.19,.19):0;
   const angle=(back?-.17:isHood?-.075:close?-.119:wide?-.306:-.205)-(innerHeight<500&&!isHood?.04:0)+grade*.86;
   const lead=back||isHood?0:clamp(car.yawRate*.12,-.12,.12)*(1-car.slip);
   cam.lookAt(cam.position.x+si+co*lead,cam.position.y+angle+(back?-1:1)*ref.pitch,cam.position.z-co+si*lead);
   cam.fov=(isHood?63:close?61:wide?53:55)+sp*6+(cam.aspect<1?13:0);
  }
  this.kick*=Math.exp(-dt*7);
  this.shake*=Math.exp(-dt*5);
  cam.updateProjectionMatrix();
  if(this.lite){
   simpleCircuit(this.canvas,cam,t,eye.s,this.pack,race,this.gridIds,isHood,ghost?this.ghostCar:null,this.effects,watching,this.riders);return
  }
  const distLimit=this.quality==='high'?680:this.software?265:this.quality==='low'?390:570;
  for(const o of this.chunks){
   const sphere=o.geometry.boundingSphere;
   o.visible=sphere.center.distanceToSquared(cam.position)<(distLimit+sphere.radius)**2
  }
  this.world.scene.fog.far=distLimit;
  cam.updateMatrixWorld();this.effects.drawGL(cam);
  this.world.skybox.position.copy(cam.position);this.renderer.render(this.world.scene,cam);
 }
}
