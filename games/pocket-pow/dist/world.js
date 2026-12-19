import * as T from './vendor/three.module.js';
import {makeRider} from './rider.js';
import {addResort,resortClearing} from './resort.js';
import {clamp,mix,damp,rng} from './run.js';

const {sin,cos,PI,abs}=Math;
const snow=[
 [0xe7f5ff,0xfffdf4,0xc1daef,0x9dbed9,0x6396be,0x164770,0x225a79,0xf6ffff],
 [0xf6dfdc,0xfff0dc,0xd2c4d6,0xb0a6cb,0x807bac,0x34315c,0x564670,0xfff1e6],
 [0xabcae6,0xd1e9fa,0x789bc7,0x587fbc,0x3b68a2,0x0a2045,0x153a64,0xc7e6f6]
];
// Bake the static slopes, trees, gate posts and their shadows into one draw per section.
class Batch{
 constructor(){this.pos=[];this.col=[];this.color=new T.Color()}
 tri(a,b,c,rgb){
  this.pos.push(...a,...b,...c);
  const {r,g,b:z}=this.color.set(rgb);
  this.col.push(r,g,z,r,g,z,r,g,z);
 }
 quad(a,b,c,d,color,other=color){this.tri(a,b,c,color);this.tri(c,d,a,other)}
 mesh(material){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));g.setAttribute('color',new T.Float32BufferAttribute(this.col,3));
  return new T.Mesh(g,material);
 }
}
function section(c,start,objects,material){
 const b=new Batch(),p=snow[c.index],rand=rng(12595+start*67),w=c.width;
 const point=(x,s,h=0)=>[x,c.y(x,s)+h,-s];
 const ground=(d,s,h=0)=>point(c.center(s)+d,s,h);
 function ribbon(a,z,d1,d2,y,width,color){
  b.quad(ground(d1-width,a,y),ground(d1+width,a,y),ground(d2+width,z,y),ground(d2-width,z,y),color);
 }
 const cuts=[-95,-39,-28,-21,-w-2,-w,-w+1.2,-w+3,-7,-4,0,4,7,w-3,w-1.2,w,w+2,21,28,39,95];
 const lanes=d=>[.61*w*sin(d/27)-1.3*sin(d/8),-.64*w*cos(d/23+1)+sin(d/10)];
 const ice=new T.Color(),blues=new T.Color(p[2]),highlight=new T.Color(p[1]);
 for(let s=start;s<start+60;s+=2){
  for(let k=0;k<cuts.length-1;k++){
   const l=cuts[k],r=cuts[k+1],a=abs((l+r)*.5);
   const shade=a>w?(.53+rand()*.4):a>w-1.4?.38:a>w-3?.18:0;
   const col=()=>ice.set(p[0]).lerp(blues,shade).lerp(highlight,rand()*(a>w?.22:.135)).getHex();
   b.quad(ground(l,s),ground(r,s),ground(r,s+2),ground(l,s+2),col(),col());
  }
  for(const sign of [-1,1]){
   const d=sign*(w-.54);
   if(s%12!==0)ribbon(s,s+2,d,d,.025,.073,c.index===2?0x519fec:0x78bbed);
   if(s%20===0){
    const x=c.center(s)+sign*(w+.16),y=c.y(x,s);
    for(const [a,z,co] of [[0,1.1,0x164d77],[1.1,1.3,0xf7f9fe],[1.3,1.6,c.index===2?0xffda59:0xf34b23]]){
     b.quad([x-.043,y+a,-s],[x+.043,y+a,-s],[x+.043,y+z,-s],[x-.043,y+z,-s],co);
    }
   }
  }
  const a=lanes(s),z=lanes(s+2);
  for(let k=0;k<2;k++)for(const d of (k?[0]:[-.17,.17])){
   ribbon(s,s+2,a[k]+d,z[k]+d,.019,k?.1:.047,p[2]);
   ribbon(s,s+2,a[k]+d+.068,z[k]+d+.068,.024,.029,p[1]);
  }
  for(let j=0;j<24;j++){
   const d=(rand()-.5)*w*2,t=s+rand()*2,h=.018;
   b.tri(ground(d,t,h),ground(d+.02+rand()*.11,t+.07,h),ground(d+.03,t+.12+rand()*.44,h),rand()<.65?p[1]:p[2]);
  }
 }
 // A shadow is segmented to follow local rollers in the piste.
 function shadow(x,s,len,wid,depth=0){
  const tip=(t,k)=>point(x-.8*t*len+k*wid*(1-.56*t),s-.43*t*len-k*wid*.65,depth+.036);
  const n=Math.ceil(len/2);
  for(let j=0;j<n;j++)b.quad(tip(j/n,-1),tip(j/n,1),tip((j+1)/n,1),tip((j+1)/n,-1),p[3]);
 }
 function taper(x,s,y,r,h,colors,n=7,top=.001,phase=0){
  const v=(j,d,a)=>[x+sin(j*2*PI/n+phase)*d,y+a,-s+cos(j*2*PI/n+phase)*d];
  for(let j=0;j<n;j++){
   const col=colors[j%colors.length];
   if(top<.003)b.tri(v(j,r,0),v(j+1,r,0),v(0,0,h),col);
   else b.quad(v(j,r,0),v(j+1,r,0),v(j+1,top,h),v(j,top,h),col);
  }
 }
 for(const o of objects){
  const {x,s,size:h}=o,y=c.y(x,s);
  shadow(x,s,h*1.23,h*.153);
  if(o.type==='rock'){
   taper(x,s,y-.16,h*.63,h*.53,[p[5],p[6],p[4],p[5],p[6],p[4],p[5]],7,h*.36);
   taper(x,s,y+.34*h,h*.45,h*.23,[p[2],p[1],p[0],p[7],p[3],p[2],p[0]]);
  }else{
   taper(x,s,y-.5,h*.041,h*.9,[0x3c3340,0x6c5551],5,h*.024);
   const wide=.185+rand()*.064;
   const far=abs(c.center(s)-x)>w+9;
   const levels=far?3:4+Math.floor(rand()*3);
   for(let j=0;j<levels;j++){
    const k=j/levels,base=y+h*(.115+k*.78),r=h*wide*(1-.65*k),high=(j===levels-1?y+h-base:h*(far?.425:.351));
    const ph=rand()*.66;
    const n=far?7:14,top=[x,base+high*1.05,-s],rim=[],frost=[];
    const exposed=.11+rand()*.29;
    for(let k=0;k<n;k++){
     const outer=far||k%2,dist=r*(outer?.91+rand()*.16:.63+rand()*.13);
     const angle=ph+2*PI*k/n,dx=dist*sin(angle),dz=dist*cos(angle);
     const rise=high*(outer?rand()*.044:.12+rand()*.08);
     const cut=exposed+rand()*.105;
     rim.push([x+dx,base+rise,-s+dz]);
     frost.push([x+dx*(1-cut*.47),base+rise+high*cut,-s+dz*(1-cut*.47)]);
    }
    for(let k=0;k<n;k++){
     const next=(k+1)%n,br=sin(ph+2*PI*(k+.5)/n)+rand()*.38;
     b.tri(rim[k],rim[next],top,br<.33?p[5]:p[6]);
     b.tri(frost[k],frost[next],top,br>.62?p[1]:br>.1?p[0]:br>-.5?p[2]:p[3]);
    }
   }
  }
 }
 c.gates.forEach(({s,x,half},idx)=>{
  if(s<start||s>=start+60)return;
  const red=idx%2===0,color=red?0xf53925:0x0560db,shade=red?0xb7252a:0x2148aa;
  const line=(dx,t)=>point(x+dx,s+t,.042);
  b.quad(line(-half,0),line(half,0),line(half,.21),line(-half,.21),red?0xfa9782:0x76b7ed);
  for(const d of [-1,1]){
   const q=x+half*d,y=c.y(q,s);
   shadow(q,s,3.3,.11);
   taper(q,s,y,.072,2.84,[shade,color],6,.067);
   taper(q,s,y+2.83,.097,.13,[0xffe386],6,.097);
   const f=(u,v)=>[q+d*u,y+v-u*.075,-s-u*.13];
   for(const [a,z,col] of [[1.35,1.53,shade],[1.53,1.71,0xffffff],[1.71,2.7,color]]){
    b.quad(f(0,a),f(1.39,a),f(1.39,z),f(0,z),col);
   }
   b.tri(f(.19,2.14),f(.69,2.49),f(.69,1.82),0xfffcde);
   b.tri(f(.64,2.14),f(1.1,2.49),f(1.1,1.82),0xfffcde);
  }
 });
 for(const o of c.ramps){
  const {s,x,w,h,len}=o;if(s<start||s>=start+60)continue;
  const a=(q,t,u=0)=>point(x+q,s+t,h*(1+t/len)+u);
  const stripe=(q,r,i,j,y,k)=>b.quad(a(q,i,y),a(r,i,y),a(r,j,y),a(q,j,y),k);
  for(let t=-len;t<0;t++){
   stripe(-w,w,t,t+1,.028,p[1]);
   for(const d of [-1,1]){
    stripe(w*d,(w-.28)*d,t,t+1,.048,0x0983d1);
    const l=w*d;
    b.quad(point(x+l,s+t),point(x+l,s+t+1),a(l,t+1,.02),a(l,t,.02),p[4]);
   }
  }
  for(const t of [-9.7,-6.3,-2.9])for(const d of [-1,1]){
   for(const [y,inc,col] of [[.044,0,0x0c5f98],[.062,.17,0xffcb13]])
    b.quad(a(0,t+inc,y),a(2.08*d,t-1.54+inc,y),a(2.08*d,t-.29-inc,y),a(0,t+1.25-inc,y),col);
  }
  stripe(-w,w,-.43,0,.066,0xffaf11);
  b.quad(a(-w,0),a(w,0),point(x+w,s),point(x-w,s),p[4]);
 }
 return b.mesh(material);
}
function clear3d(scene){
 const clean=new Set();
 scene.traverse(o=>{
  if(o.geometry)clean.add(o.geometry);
  if(o.skeleton)clean.add(o.skeleton);
  if(o.material)for(const m of [o.material].flat()){clean.add(m);if(m.map)clean.add(m.map)}
  if(o.isInstancedMesh)clean.add(o);
 });
 clean.forEach(o=>o.dispose());scene.clear();
}
// Project the posed rider onto the tangent plane of the snow. The second
// material shares the skinned mesh's bone transforms with the visible rider.
function mark(rider,c){
 let body;
 rider.root.traverse(o=>{if(o.isSkinnedMesh)body=o});
 const mesh=body.clone(false),plane={value:new T.Vector3()};
 mesh.frustumCulled=false;
 mesh.material=new T.MeshBasicMaterial({color:snow[c.index][3],side:T.DoubleSide});
 mesh.material.onBeforeCompile=shader=>{
  shader.uniforms.localSnow=plane;
  shader.vertexShader='uniform vec3 localSnow;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 pp = modelMatrix * vec4(transformed,1.0);
    float elevation = pp.y - localSnow.x - (pp.z + localSnow.y) * localSnow.z;
    pp.x -= .97 * elevation;
    pp.z += .35 * elevation;
    pp.y = localSnow.x + (pp.z + localSnow.y) * localSnow.z;
    vec4 mvPosition = viewMatrix * pp;
    gl_Position = projectionMatrix * mvPosition;`);
 };
 body.parent.add(mesh);
 return (y,s,grade)=>plane.value.set(y+.039,s,grade);
}
function makeSnow(scene){
 const max=230,coords=new Float32Array(max*3),g=new T.BufferGeometry(),particles=[];
 g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
 const m=new T.PointsMaterial({color:0xffffff,size:.083,opacity:.86,transparent:true,depthWrite:false});
 const obj=new T.Points(g,m);
 obj.frustumCulled=false;scene.add(obj);
 let prevCrash=0,prevLand=0;
 return (r,dt,y)=>{
  const edge=abs(r.steer),power=.055+edge*.45+r.brake*.8+r.powder*.52;
  const impact=(r.crash&&!prevCrash)||(r.land>.25&&prevLand<.2);
  const amt=(r.air||!r.time)?0:(impact?95:Math.ceil(power*dt*465));
  prevCrash=r.crash;prevLand=r.land;
  for(let i=0;i<amt;i++){
   const d=edge>.18&&!impact?-Math.sign(r.steer):Math.random()>.5?1:-1;
   const force=impact?1.7:.27+power;
   const off=Math.random()*.34*d;
   particles.push({x:r.x+off,y:y+.05,z:-r.s+.46,vx:(Math.random()*4+.35)*d*force,vy:Math.random()*4*force,vz:r.speed*-.3+Math.random()*4,life:.15+Math.random()*.33});
  }
  if(particles.length>max)particles.splice(0,particles.length-max);
  let j=0;
  for(let i=particles.length-1;i>=0;i--){
   const a=particles[i];if((a.life-=dt)<=0){particles.splice(i,1);continue}
   a.x+=a.vx*dt;a.y+=a.vy*dt;a.z+=a.vz*dt;a.vy-=13*dt;
   coords[j++]=a.x;coords[j++]=a.y;coords[j++]=a.z;
  }
  g.setDrawRange(0,j/3);g.attributes.position.needsUpdate=true;
 };
}
function makeTracks(scene,board){
 const store=[],g=new T.BufferGeometry(),positions=new Float32Array(130*6*3*2);
 g.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 const obj=new T.Mesh(g,new T.MeshBasicMaterial({color:0x346298,side:T.DoubleSide,transparent:true,opacity:.48,depthWrite:false}));
 obj.frustumCulled=false;scene.add(obj);
 return r=>{
  const pos={x:r.x,s:r.s,a:r.angle,y:r.c.y(r.x,r.s)+.048+r.lift,up:r.air||r.crash};
  if(!store.length||r.s<store.at(-1).s)store.length=0;
  if(!store.length||r.s-store.at(-1).s>.135)store.push(pos);
  if(store.length>120)store.shift();
  let j=0;
  function push(q,d){positions[j++]=q.x+d*cos(q.a);positions[j++]=q.y;positions[j++]=-q.s+d*sin(q.a)}
  for(let i=1;i<=store.length;i++){
   const prev=store[i-1],next=store[i]||pos;
   if(prev.up||next.up)continue;
   for(const d of board?[0]:[-.19,.19]){
    const w=board?.125:.044;
    push(prev,d-w);push(prev,d+w);push(next,d-w);push(next,d-w);push(prev,d+w);push(next,d+w);
   }
  }
  g.setDrawRange(0,j/3);g.attributes.position.needsUpdate=true;
 };
}
export class World{
 constructor(canvas,sky){
  this.sky=sky;
  this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(60,1,.15,324);
  this.quality=1;this.slow=0;this.resize();
 }
 resize(){
  const w=innerWidth,h=innerHeight;this.cam.aspect=w/h;
  this.renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(2150000/(w*h)))*this.quality);
  this.renderer.setSize(w,h,false);
  this.cam.updateProjectionMatrix();
 }
 setCourse(c,board){
  const scene=this.scene;clear3d(scene);
  const i=c.index,mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  scene.fog=new T.Fog(c.fog,35,195);
  const trees=new Set([...c.trees,...c.hazards].filter(o=>!resortClearing(c,o.x,o.s)));
  this.sections=[];
  for(let k=-60;k<c.length+238;k+=60){
   const mesh=section(c,k,Array.from(trees).filter(o=>o.s>=k&&o.s<k+60),mat);
   scene.add(mesh);this.sections.push({k,mesh});
  }
  scene.add(new T.HemisphereLight([0xffffff,0xffeaff,0xd0ecff][i],0xbacbee,1.87));
  const key=new T.DirectionalLight([0xfff6df,0xffd5a3,0xb1dafe][i],2.1);key.position.set(8,9,-1);
  scene.add(key);
  this.updateResort=addResort(scene,c);
  this.rider=makeRider(board);this.ghost=makeRider(board);
  this.ghost.root.traverse(o=>{
   if(o.material){o.material=o.material.clone();o.material.color.set(0x93ffff);o.material.transparent=true;o.material.depthWrite=false;o.material.opacity=.325}
  });
  scene.add(this.rider.root,this.ghost.root);
  this.shadow=mark(this.rider,c);this.spray=makeSnow(scene);this.tracks=makeTracks(scene,board);
  this.yaw=this.air=this.bank=this.lift=0;
  this.pitch=c.gradeAt(0);
 }
 draw(r,dt,ghost){
  const {scene,cam}=this,c=r.c,x=r.x,s=r.s,grade=c.gradeAt(s),y=c.y(x,s),h=r.lift+r.air;
  if(!r.time){this.air=this.lift=this.yaw=this.bank=0;this.pitch=grade}
  for(const a of this.sections)a.mesh.visible=s>a.k-202&&s<a.k+74;
  this.updateResort(r.time,s);
  const ramp=r.lift>0?c.ramps[r.lip]:null;
  const pitch=-Math.atan(grade)+(ramp?ramp.h/ramp.len:0)+clamp(r.air)*r.vy*.019;
  this.rider.root.position.set(x,y+h+.041,-s);
  this.rider.root.rotation.set(pitch,-r.angle-r.spin,0,'XYZ');
  this.rider.pose(r);
  this.shadow(y+r.lift,s,grade-(ramp?ramp.h/ramp.len:0));
  this.ghost.root.visible=!!ghost&&abs(ghost.s-s)<125&&Math.hypot(ghost.s-s,ghost.x-x)>1.15;
  if(this.ghost.root.visible){
   const g=this.ghost;
   g.root.position.set(ghost.x,c.y(ghost.x,ghost.s)+ghost.air+.052,-ghost.s);
   g.root.rotation.set(-Math.atan(c.gradeAt(ghost.s)),-ghost.angle-ghost.spin,0,'XYZ');
   g.pose({...ghost,time:r.time,speed:24});
  }
  this.tracks(r);this.spray(r,dt,y+r.lift);
  const portrait=clamp((1.12-cam.aspect)*1.65);
  const look=clamp((c.center(s+28)-x)*.016,-.26,.26);
  const next=c.gates[r.next];
  const toGate=next?clamp((next.x-x)/Math.max(17,next.s-s),-.36,.36):0;
  const yaw=look*.69+r.angle*.28+toGate*(.13+.31*portrait);
  this.yaw=damp(this.yaw,yaw,4.2,dt);
  this.air=damp(this.air,h,10,dt);
  this.pitch=damp(this.pitch,(c.height(s)-c.height(s+23))/23,4.5,dt);
  this.bank=damp(this.bank,r.steer*.037,4,dt);
  const back=4.9+.024*r.speed+.65*portrait;
  cam.fov=57.5+r.speed*.19+portrait*12.5;
  const slope=Math.atan(this.pitch);
  const dip=slope+.065+.012*portrait;
  const rise=back*Math.tan(dip+Math.atan(2*Math.tan(cam.fov*PI/360)*(.301-.06*portrait)));
  cam.position.set(x-sin(this.yaw)*back,y+rise+this.air*.69,-s+cos(this.yaw)*back);
  cam.rotation.set(-dip,-this.yaw,-this.bank,'YXZ');
  cam.updateProjectionMatrix();
  this.sky.style.transform='translateX(calc(-50% - '+(this.yaw*17)+'%))';
  this.renderer.render(scene,cam);
  if(r.time>1&&this.quality>.6){
   this.slow=clamp(this.slow+(dt>.032?1:-.5),0,80);
   if(this.slow>65){this.quality*=.8;this.resize();this.slow=0}
  }
 }
 dispose(){clear3d(this.scene);this.renderer.dispose()}
}
