import * as T from './vendor/three.module.js';
import {makeRider,placeRider} from './rider.js';
import {addResort,addTraffic} from './resort.js';
import {clamp,mix,damp,rng} from './run.js';

const {sin,cos,PI,abs}=Math;
const snow=[
 [0xe7f5ff,0xfffdf4,0xc1daef,0x9dbed9,0x6396be,0x164770,0x225a79,0xf6ffff],
 [0xf6dfdc,0xfff0dc,0xd2c4d6,0xb0a6cb,0x807bac,0x34315c,0x564670,0xfff1e6],
 [0xabcae6,0xd1e9fa,0x789bc7,0x587fbc,0x3b68a2,0x0a2045,0x153a64,0xc7e6f6]
];
// Bake the static slopes, trees, gate posts and their shadows into one draw per section.
const palette=new Map();
class Batch{
 constructor(){
  this.used=0;
  this.pos=new Float32Array(8192*9);
  this.col=new Uint16Array(this.pos.length);
 }
 tri(a,b,c,rgb){
  const i=this.used;
  if(i===this.pos.length){
   const p=new Float32Array(i*2),t=new Uint16Array(i*2);
   p.set(this.pos);t.set(this.col);this.pos=p;this.col=t;
  }
  const p=this.pos,t=this.col;
  p[i]=a[0];p[i+1]=a[1];p[i+2]=a[2];
  p[i+3]=b[0];p[i+4]=b[1];p[i+5]=b[2];
  p[i+6]=c[0];p[i+7]=c[1];p[i+8]=c[2];
  let color=rgb;
  if(typeof rgb==='number'){
   color=palette.get(rgb);
   if(!color){color=new T.Color(rgb);palette.set(rgb,color)}
  }
  t[i]=t[i+3]=t[i+6]=color.r*65535;
  t[i+1]=t[i+4]=t[i+7]=color.g*65535;
  t[i+2]=t[i+5]=t[i+8]=color.b*65535;
  this.used+=9;
 }
 quad(a,b,c,d,color,other=color){this.tri(a,b,c,color);this.tri(c,d,a,other)}
 mesh(material){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(this.pos.slice(0,this.used),3));
  g.setAttribute('color',new T.BufferAttribute(this.col.slice(0,this.used),3,true));
  return new T.Mesh(g,material);
 }
}
function section(c,start,objects,material){
 const b=new Batch(),p=snow[c.index],rand=rng(12595+start*67),w=c.width;
 const point=(x,s,h=0)=>[x,c.y(x,s)+h,-s];
 const ground=(d,s,h=0)=>[c.center(s)+d,c.height(s)+c.bank(d,s)+h,-s];
 function ribbon(a,z,d1,d2,y,width,color){
  b.quad(ground(d1-width,a,y),ground(d1+width,a,y),ground(d2+width,z,y),ground(d2-width,z,y),color);
 }
 const sideCuts=[4,7,w-3,w-1.2,w,w+2,19,22,25,28,31,34,37,40,43,46,48,51,54,58,62,74,97,136,186];
 const cuts=[...sideCuts.map(d=>-d).reverse(),0,...sideCuts];
 const lanes=d=>[.61*w*sin(d/27)-1.3*sin(d/8),-.64*w*cos(d/23+1)+sin(d/10)];
 const ice=new T.Color(p[0]),blues=new T.Color(p[2]),highlight=new T.Color(p[1]);
 const color1=new T.Color(),color2=new T.Color();
 const row=s=>cuts.map(d=>ground(d,s));
 let near=row(start);
 for(let s=start;s<start+60;s+=2){
  const far=row(s+2);
  for(let k=0;k<cuts.length-1;k++){
   const l=cuts[k],r=cuts[k+1],a=abs((l+r)*.5);
   // Soft, directional facets on the banks make shallow dips readable at speed.
   const cross=a>w?(near[k+1][1]-near[k][1])/(r-l):0;
   const shade=a>w?clamp(.47+rand()*.27+cross*1.4,.14,.97):a>w-1.4?.38:a>w-3?.18:0;
   const light=a>w?.22:.135;
   color1.copy(ice).lerp(blues,shade);
   color2.copy(color1);
   b.quad(near[k],near[k+1],far[k+1],far[k],color1.lerp(highlight,rand()*light),color2.lerp(highlight,rand()*light));
  }
  near=far;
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
   const d=(rand()-.5)*(j<17?w*2:106),t=s+rand()*2,h=j<17?.018:.043;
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
 // The out-of-bounds line follows the simulation's lateral limit, not
 // the much narrower blue groomed-run markings. One warning per 12 m.
 if(c.limit)for(const sign of [-1,1]){
  const edge=c.limit*sign;
  for(let s=start;s<start+60&&s<c.length;s+=2){
   if(s < -12)continue;
   const here=ground(edge,s),there=ground(edge,s+2);
   const sag=t=>.94-.17*sin(PI*((t+12)%12)/12);
   const tape=(q,h)=>[q[0],q[1]+h,q[2]];
   const h=sag(s),k=sag(s+2);
   b.quad(tape(here,h),tape(there,k),tape(there,k+.122),tape(here,h+.122),s%4===0?0xf13b21:0x34283c);
   ribbon(s,s+2,edge,edge,.059,.134,s%4===0?0xd73425:0x633546);
   if(s%12!==0)continue;
   const [x,y]=here;
   taper(x,s,y-.15,.079,1.79,[0x2c2542,0x19223c],6,.073);
   taper(x,s,y+1,.089,.38,[0xe92b1c,0xff6446],6,.091);
   taper(x,s,y+1.57,.061,.19,[0xef3521],6,.054);
   // Tilt the sign toward the interior so a cross-slope rider sees it.
   const v=(a,b,n=.09)=>[x+sign*(a*.72-n*.69),y+b,-s+a*.69+n*.72];
   b.tri(v(0,2.25),v(-.585,1.28),v(.585,1.28),0xf12a16);
   b.tri(v(0,2.046,.104),v(-.407,1.376,.104),v(.407,1.376,.104),0xffefbe);
   b.quad(v(-.057,1.83,.118),v(.057,1.83,.118),v(.04,1.583,.118),v(-.04,1.583,.118),0x142335);
   b.quad(v(-.054,1.535,.118),v(.054,1.535,.118),v(.054,1.43,.118),v(-.054,1.43,.118),0x142335);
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
 for(const o of c.pads||[]){
  const {s,x,w,len}=o;if(s<start||s>=start+60)continue;
  const pad=(u,t,h)=>point(x+u*w,s+len*(t-1),h);
  // Frozen blue strips with cyan rails and a triple forward chevron.
  const strip=(l,r,a,b0,h,col)=>b.quad(pad(l,a,h),pad(r,a,h),pad(r,b0,h),pad(l,b0,h),col);
  for(let i=0;i<8;i++)for(const d of [-1,1]){
   const a=i/8,z=(i+1)/8;
   strip(0,d,a,z,.064,0x005aa8);
   strip(.80*d,.98*d,a,z,.077,0x0aa6d6);
   strip(.843*d,.924*d,a,z,.09,0x45fff4);
  }
  for(const t of [.05,.349,.648])for(const d of [-1,1]){
   for(const [inc,col,y] of [[0,0x03dbd6,.097],[.035,0xdcffff,.116]]){
    b.quad(pad(0,t+.133+inc,y),pad(.68*d,t+inc,y),pad(.68*d,t+.133-inc,y),pad(0,t+.266-inc,y),col);
   }
  }
  for(const d of [-1,1]){
   const q=x+d*w,sy=c.y(q,s);
   taper(q,s,sy,.069,.89,[0x0084c4,0x033a72],6,.066);
   taper(q,s,sy+.76,.096,.34,[0x39ffeb,0x9ffffb],6,.094);
  }
 }
 for(const o of c.ramps){
  const {s,x,w,h,len}=o;if(s<start||s>=start+60)continue;
  const a=(q,t,u=0)=>point(x+q,s+t,h*(1+t/len)+u);
  const stripe=(q,r,i,j,y,k)=>b.quad(a(q,i,y),a(r,i,y),a(r,j,y),a(q,j,y),k);
  for(let t=-len;t<0;t++){
   const end=Math.min(0,t+1);
   stripe(-w,0,t,end,.028,p[1]);stripe(0,w,t,end,.028,p[1]);
   for(const d of [-1,1]){
    stripe(w*d,(w-.28)*d,t,end,.048,0x0983d1);
    const l=w*d;
    b.quad(point(x+l,s+t),point(x+l,s+end),a(l,end,.02),a(l,t,.02),p[4]);
   }
  }
  for(const t of [-9.7,-6.3,-2.9])for(const d of [-1,1]){
   for(const [y,inc,col] of [[.044,0,0x0c5f98],[.062,.17,0xffcb13]])
    b.quad(a(0,(t+inc)*len/12,y),a(.59*w*d,(t-1.54+inc)*len/12,y),a(.59*w*d,(t-.29-inc)*len/12,y),a(0,(t+1.25-inc)*len/12,y),col);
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
 const mesh=body.clone(false),plane={value:new T.Vector4()};
 mesh.frustumCulled=false;
 mesh.material=new T.MeshBasicMaterial({color:snow[c.index][3],side:T.DoubleSide});
 mesh.material.onBeforeCompile=shader=>{
  shader.uniforms.localSnow=plane;
  shader.vertexShader='uniform vec4 localSnow;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 pp = modelMatrix * vec4(transformed,1.0);
    float elevation = pp.y - localSnow.x - pp.z * localSnow.z - pp.x * localSnow.w;
    pp.x -= .97 * elevation;
    pp.z += .35 * elevation;
    pp.y = localSnow.x + pp.z * localSnow.z + pp.x * localSnow.w;
    vec4 mvPosition = viewMatrix * pp;
    gl_Position = projectionMatrix * mvPosition;`);
 };
 body.parent.add(mesh);
 return (y,s,grade,x,cant)=>plane.value.set(y+.05+s*grade-x*cant,0,grade,cant);
}
// One fixed particle pool for powder puffs, ice chips and snow sparkles.
// Radius is specified in metres and projected onto the current render buffer.
function makeSnow(scene){
 const max=430,capacity=max+96;
 const g=new T.BufferGeometry(),particles=Array.from({length:max},()=>({ttl:0}));
 const coords=new Float32Array(capacity*3),data=new Float32Array(capacity*3);
 g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('effect',new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
 const size={value:720};
 const m=new T.ShaderMaterial({
  uniforms:{screenHeight:size},transparent:true,depthWrite:false,
  vertexShader:`
   uniform float screenHeight;
   attribute vec3 effect;
   varying vec2 particle;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(screenHeight*effect.x*projectionMatrix[1][1]/max(.4,-p.z),1.,58.);
    particle=effect.yz;
   }`,
  fragmentShader:`
   varying vec2 particle;
   void main(){
    vec2 uv=abs(2.*gl_PointCoord-1.);
    float radius=dot(uv,uv);
    float mask=1.-smoothstep(.15,.99,radius);
    if(particle.y<.5)mask=pow(max(0.,1.-radius),2.);
    if(particle.y>1.5)mask*=1.-smoothstep(0.,.08,uv.x*uv.y);
    vec3 tint=particle.y>2.5?vec3(.28,1.,1.):vec3(.97,.99,1.);
    gl_FragColor=vec4(tint,particle.x*mask);
   }`
 });
 const obj=new T.Points(g,m);
 obj.frustumCulled=false;scene.add(obj);
 let prevCrash=0,prevLand=0,head=0,balance=0,station=-1;
 const glints=[];
 return (r,dt,y,height)=>{
  size.value=height;
  if(!r.time){head=balance=prevLand=prevCrash=0;for(const q of particles)q.ttl=0}
  const edge=abs(r.steer),speed=clamp(r.speed/32);
  const power=.048+speed*(edge*.67+r.brake*.98+r.powder*.72+(r.boost?.24:0));
  const crash=r.crash&&!prevCrash;
  const impact=crash||(!r.wild?.mount&&r.land>.24&&prevLand<=.24);
  balance+=dt*(r.air||!r.time||r.wild?.mount?0:r.crash?300*speed:power*535);
  const count=(impact?(crash?154:93):0)+Math.floor(balance);
  balance%=1;
  prevCrash=r.crash;prevLand=r.land;
  const dx=sin(r.angle),dz=cos(r.angle);
  for(let i=0;i<count;i++){
   const p=particles[head];head=(head+1)%max;
   const side=edge>.18&&!impact&&!r.crash&&i%5?-Math.sign(r.steer):Math.random()>.5?1:-1;
   const force=impact?(crash?2.05:1.64):r.crash?1.32:Math.min(1.55,.37+power);
   const off=(Math.random()*.28+.03)*side,tail=impact?0:.47;
   const lateral=(Math.random()*4.6+.6)*side*force;
   const travel=r.speed*(impact?.28:.59)+Math.random()*2;
   const cloud=i%4===0;
   p.x=r.x+dz*off-tail*dx;p.y=y+.085;p.z=-r.s+dx*off+tail*dz;
   p.vx=lateral*dz+travel*dx;p.vy=(Math.random()*3.7+.42)*force-travel*.104;p.vz=lateral*dx-travel*dz;
   p.total=p.ttl=(cloud?.31:.175)+Math.random()*.26;
   p.type=cloud?0:r.boost&&i%3===0?3:1;
   p.radius=(cloud?.14+Math.random()*.22:.019+Math.random()*.034)*(impact?1.26:1);
  }
  let j=0;
  function push(x,y,z,radius,alpha,type){
   coords[j]=x;coords[j+1]=y;coords[j+2]=z;
   data[j]=radius;data[j+1]=alpha;data[j+2]=type;j+=3;
  }
  for(const a of particles){
   if(a.ttl<=0||(a.ttl-=dt)<=0)continue;
   a.x+=a.vx*dt;a.y+=a.vy*dt;a.z+=a.vz*dt;a.vy-=15*dt;
   const life=a.ttl/a.total;
   push(a.x,a.y,a.z,a.radius*(a.type===0?1.67-life:1),life*(a.type===0?.49:1),a.type);
  }
  // A deterministic 48 m stretch. Reuse the same positions as it scrolls.
  const row=Math.floor(r.s/8)*8;
  if(station!==row){
   station=row;glints.length=0;
   for(let d=row;d<row+48;d+=8){
    const random=rng(412331+d*93811);
    for(let k=0;k<16;k++){
     const s=d+8*random(),x=r.c.center(s)+(random()-.5)*96;
     glints.push({x,s,y:r.c.y(x,s)+.071,p:random()*6.28});
    }
   }
  }
  for(const a of glints){
   const light=sin(r.time*3.8+a.p);
   if(light>.66&&a.s>r.s-2)push(a.x,a.y,-a.s,.043+.005*(a.s-r.s),2.1*(light-.66),2);
  }
  g.setDrawRange(0,j/3);
  g.attributes.position.needsUpdate=g.attributes.effect.needsUpdate=true;
 };
}

// A few tapered streaks at the periphery instead of a full-screen blur pass.
function makeStreaks(scene){
 const n=34,coords=new Float32Array(n*9),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
 const m=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthTest:false,depthWrite:false,fog:false});
 m.forceSinglePass=true;
 const obj=new T.Mesh(g,m);
 obj.frustumCulled=false;obj.renderOrder=4;scene.add(obj);
 return (r,camera,turbo)=>{
  const intensity=clamp((r.speed-26)*.019+turbo*.72);
  obj.visible=intensity>.02&&!r.crash;
  if(!obj.visible)return;
  m.opacity=intensity*.34;
  m.color.setRGB(1-turbo*.67,1,1);
  obj.position.copy(camera.position);obj.quaternion.copy(camera.quaternion);
  const f=Math.tan(camera.fov*PI/360),w=f*camera.aspect;
  let j=0;
  for(let i=0;i<n;i++){
   const side=i%2?-1:1,ray=sin(i*9.9)*1.13;
   const t=(i*.618+r.time*(2.15+.85*cos(i)))%1;
   const a=.77+.44*t-.21*intensity,b=a+.21*intensity;
   const thickness=.0008+.0014*intensity;
   coords[j++]=side*w*a;coords[j++]=f*(ray*a+.09);coords[j++]=-1;
   coords[j++]=side*w*b;coords[j++]=f*(ray*b+.09+thickness);coords[j++]=-1;
   coords[j++]=side*w*b;coords[j++]=f*(ray*b+.09-thickness);coords[j++]=-1;
  }
  g.attributes.position.needsUpdate=true;
 };
}
function makeTracks(scene,board){
 const store=[],g=new T.BufferGeometry(),positions=new Float32Array(130*6*3*2);
 g.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 const obj=new T.Mesh(g,new T.MeshBasicMaterial({color:0x346298,side:T.DoubleSide,transparent:true,opacity:.48,depthWrite:false}));
 obj.frustumCulled=false;scene.add(obj);
 return r=>{
  const pos={x:r.x,s:r.s,a:r.angle,y:r.c.y(r.x,r.s)+.048+r.lift,up:r.air||r.crash||r.wild?.mount};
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
  this.sky=sky;this.viewPoint=new T.Vector3();
  this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(60,1,.15,324);
  this.quality='auto';this.autoScale=1;this.slow=this.stable=0;
  this.renderer.localClippingEnabled=true;
  this.cut=[new T.Plane(),new T.Plane()];
  this.resize();
 }
 setQuality(mode){
  const quality=mode==='low'||mode==='high'?mode:'auto';
  if(quality===this.quality)return;
  this.quality=quality;this.autoScale=1;this.resize();
 }
 stats(){
  const cv=this.renderer.domElement;
  return {backend:this.renderer.capabilities.isWebGL2?'WebGL 2':'WebGL 1',
    width:cv.width,height:cv.height,quality:this.quality,scale:this.renderer.getPixelRatio()};
 }
 resize(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);this.cam.aspect=w/h;
  const budget=this.quality==='high'?4000000:this.quality==='low'?920000:2150000;
  const dpr=Math.min(2,devicePixelRatio,Math.sqrt(budget/(w*h)));
  this.slow=this.stable=0;
  const scale=this.quality==='auto'?this.autoScale:this.quality==='low'?.9:1;
  this.renderer.setDrawingBufferSize(w,h,dpr*scale);
  this.cam.updateProjectionMatrix();
 }
 adapt(frameDt){
  // Only foreground delivery times drive this controller. Do not count setup, pause or resume gaps.
  if(this.quality!=='auto'||!(frameDt>0&&frameDt<.16))return;
  this.slow=Math.max(0,this.slow+(frameDt>.023?frameDt:-frameDt*.86));
  this.stable=Math.max(0,this.stable+(frameDt<.019?frameDt:-frameDt*4));
  if(this.slow>1.1&&this.autoScale>.56){
   this.autoScale=Math.max(.56,this.autoScale*.83);
   this.resize();
  }else if(this.stable>7&&this.autoScale<1){
   this.autoScale=Math.min(1,this.autoScale+.075);
   this.resize();
  }
 }
 // Map a local snow-relative effect into the overlay's own pixel budget.
 // Use camera space for the near-plane check and projected metre scale.
 project(x,s,h=0,W=innerWidth,H=innerHeight){
  const cam=this.cam;
  const p=this.viewPoint.set(x,this.course.y(x,s)+h,-s).applyMatrix4(cam.matrixWorldInverse);
  if(p.z>=-cam.near)return null;
  const k=H*.5*cam.projectionMatrix.elements[5]/-p.z;
  p.applyMatrix4(cam.projectionMatrix);
  return {x:W*.5*(1+p.x),y:H*.5*(1-p.y),k};
 }
 setCourse(c,board){
  this.course=c;
  const scene=this.scene;clear3d(scene);
  const i=c.index,mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  scene.fog=new T.Fog(c.fog,35,195);
  const trees=Array.from(new Set([...c.trees,...c.hazards]));
  this.sections=[];
  for(let k=-60;k<c.length+238;k+=60){
   const mesh=section(c,k,trees.filter(o=>o.s>=k&&o.s<k+60),mat);
   scene.add(mesh);this.sections.push({k,mesh});
  }
  scene.add(new T.HemisphereLight([0xffffff,0xffeaff,0xd0ecff][i],0xbacbee,1.87));
  const key=new T.DirectionalLight([0xfff6df,0xffd5a3,0xb1dafe][i],2.1);key.position.set(8,9,-1);
  scene.add(key);
  this.updateResort=addResort(scene,c);
  // Clip uprights and tree branches behind the rider when the chase camera
  // crosses them. Keep the track and the rider's own gear visible.
  scene.traverse(o=>{
   if(o.material){o.material.clippingPlanes=this.cut;o.material.clipIntersection=true}
  });
  this.updateTraffic=addTraffic(scene,c,this.cut);
  this.rider=makeRider(board);this.ghost=makeRider(board);
  this.ghost.root.traverse(o=>{
   if(o.material){o.material=o.material.clone();o.material.color.set(0x93ffff);o.material.transparent=true;o.material.depthWrite=false;o.material.opacity=.325}
  });
  scene.add(this.rider.root,this.ghost.root);
  this.shadow=mark(this.rider,c);this.spray=makeSnow(scene);this.tracks=makeTracks(scene,board);this.streaks=makeStreaks(scene);
  this.flight=this.machine=this.yaw=this.air=this.bank=this.turbo=this.crash=0;
  this.pitch=c.gradeAt(0);
 }
 draw(r,dt,ghost,frameDt=dt){
  const {scene,cam}=this,c=r.c,x=r.x,s=r.s,y=c.y(x,s),h=r.crash?0:r.lift+r.air;
  const grade=c.y(x,s-.5)-c.y(x,s+.5),cant=c.y(x+.5,s)-c.y(x-.5,s);
  if(!r.time){this.air=this.turbo=this.crash=this.yaw=this.bank=0;this.pitch=grade}
  const mount=!r.crash&&r.wild?.mount;
  if(!r.time)this.flight=this.machine=0;
  // Open the camera immediately for the tail boom. Ease inward after ejection.
  this.flight=mount==='chopper'?1:damp(this.flight,0,4,dt);
  this.machine=mount?1:damp(this.machine,0,5,dt);
  const flight=this.flight,machine=this.machine;
  for(const a of this.sections)a.mesh.visible=s>a.k-202&&s<a.k+88;
  this.updateResort(r.time,s);this.updateTraffic(r);
  const ramp=r.lift>0?c.ramps[r.lip]:null;
  const rampSlope=ramp?ramp.h/ramp.len:0;
  const pitch=-Math.atan(grade)+rampSlope+clamp(r.air)*r.vy*.019;
  const root=this.rider.root;
  root.visible=!mount;
  if(root.visible){
   root.position.set(x,y+h+.041,-s);
   placeRider(root,r,pitch);
   this.rider.pose(r);
   this.shadow(y+r.lift,s,grade-rampSlope,x,cant);
  }
  this.ghost.root.visible=!!ghost&&abs(ghost.s-s)<125&&Math.hypot(ghost.s-s,ghost.x-x)>1.15;
  if(this.ghost.root.visible){
   const g=this.ghost;
   g.root.position.set(ghost.x,c.y(ghost.x,ghost.s)+ghost.air+.052,-ghost.s);
   placeRider(g.root,ghost,-Math.atan(c.gradeAt(ghost.s)));
   g.pose({...ghost,time:r.time,speed:24});
  }
  this.tracks(r);this.spray(r,dt,y+r.lift,this.renderer.domElement.height);
  const portrait=clamp((1.12-cam.aspect)*1.65);
  const outside=clamp((abs(x-c.center(s))-c.width+5)/5);
  const look=clamp((c.center(s+28)-x)*.016,-.26,.26);
  const next=c.gates[r.next];
  const toGate=next?clamp((next.x-x)/Math.max(17,next.s-s),-.36,.36):0;
  const yaw=mix(look*.69+r.angle*.28+toGate*(.13+.31*portrait),r.angle*.65,outside);
  this.yaw=damp(this.yaw,r.crash?this.yaw*.94:yaw,4.2,dt);
  this.turbo=damp(this.turbo,r.boost&&!r.crash?1:0,r.boost?7:4,dt);
  this.crash=damp(this.crash,r.crash?1:0,r.crash?7:4,dt);
  const focusHeight=r.doll&&r.crash?Math.max(0,r.doll.pelvis.y-y-.28):h;
  this.air=mount?focusHeight:damp(this.air,focusHeight,10,dt);
  this.pitch=damp(this.pitch,(c.height(s)-c.height(s+23))/23,4.5,dt);
  this.bank=damp(this.bank,r.steer*(.037+.026*flight),4,dt);
  const airborne=clamp(this.air*.3);
  const back=4.9+.024*r.speed+.65*portrait+.63*airborne+.4*this.turbo+1.05*this.crash+1.72*machine+(4.12+1.65*portrait)*flight;
  cam.fov=57.5+r.speed*.19+portrait*12.5+6*this.turbo+5*this.crash+2.3*airborne+2.2*machine+3*flight;
  const slope=Math.atan(this.pitch);
  const dip=slope+.065+.012*portrait+.12*this.crash+.02*airborne+.198*flight;
  const framing=.301-.06*portrait-.115*this.crash-.036*airborne-.018*this.turbo-.043*machine-.051*flight;
  const rise=back*Math.tan(dip+Math.atan(2*Math.tan(cam.fov*PI/360)*framing));
  const right=sin(this.yaw),front=cos(this.yaw);
  const altitude=this.air*(.74+.26*machine)+.48*flight;
  cam.position.set(x-right*back,y+rise+altitude,-s+front*back);
  cam.rotation.set(-dip,-this.yaw,-this.bank,'YXZ');
  // A shoulder view clears the downhill firing line beside the helicopter.
  if(flight>.001){
   const shoulder=flight*Math.min(4,cam.aspect*4.5);
   cam.translateX(shoulder);cam.rotateY(shoulder*.017);
  }
  const shake=r.wild?.shake||0;
  if(shake>0){
   cam.translateX(.077*shake*sin(r.time*86));
   cam.translateY(.056*shake*sin(r.time*101));
   cam.rotateZ(.019*shake*sin(r.time*69));
  }
  cam.updateProjectionMatrix();
  this.cut[0].normal.set(right,0,-front);
  this.cut[0].constant=.7-x*right-s*front;
  this.cut[1].normal.set(cant,-1,grade);
  this.cut[1].constant=y+.53-x*cant+s*grade;
  this.cut[1].normalize();
  this.sky.style.transform='translateX(calc(-50% - '+(this.yaw*17)+'%))';
  this.streaks(r,cam,this.turbo);
  this.renderer.render(scene,cam);
  if(r.time>1)this.adapt(frameDt);
 }
 dispose(){clear3d(this.scene);this.renderer.dispose()}
}
