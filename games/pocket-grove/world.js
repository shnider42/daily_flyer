import * as T from 'three';
import * as props from './props.js';
const {sin,cos,PI}=Math, tau=PI*2;
let seed=7544;const rnd=()=>((seed=seed*16807%2147483647)/2147483647),pick=a=>a[Math.floor(rnd()*a.length)];
const tiny=new T.SphereGeometry(1,6,4),round=new T.SphereGeometry(1,9,6), rock=new T.DodecahedronGeometry(1), box=new T.BoxGeometry(), mats=new Map();
function paint(color){
 if(!mats.has(color)) mats.set(color,new T.MeshLambertMaterial({color}));
 return mats.get(color);
}
export function put(parent,obj,x=0,y=0,z=0,s=1,angle=0){
 parent.add(obj);obj.position.set(x,y,z);obj.scale.setScalar(s);obj.rotation.y=angle;return obj;
}
function shape(parent,geo,color,x,y,z,a,b=a,c=a){let m=put(parent,new T.Mesh(geo,paint(color)),x,y,z);m.scale.set(a,b,c);return m}
function lump(...a){return shape(a.shift(),a[4]<.19?tiny:round,...a)}
function block(...a){return shape(a.shift(),box,...a)}
// Collapse scenery into vertex-coloured batches. Coordinates are local to the source's parent.
export function bake(root,shadows=true){
 let n=0,ni=0,all=[];root.updateMatrixWorld(true);
 root.traverse(m=>{if(m.isMesh){let g=m.geometry;n+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count;all.push(m)}});
 let v=new Float32Array(n*3),nv=new Float32Array(n*3),c=new Float32Array(n*3),ix=new (n>65535?Uint32Array:Uint16Array)(ni),i=0,j=0;
 const p=new T.Vector3(),normal=new T.Matrix3();
 for(const m of all){
  let g=m.geometry,a=g.attributes,k=i;normal.getNormalMatrix(m.matrixWorld);
  for(let l=0;l<a.position.count;l++,i++){
   p.fromBufferAttribute(a.position,l).applyMatrix4(m.matrixWorld).toArray(v,i*3);
   p.fromBufferAttribute(a.normal,l).applyNormalMatrix(normal).toArray(nv,i*3);
   m.material.color.toArray(c,i*3);
  }
  if(g.index){for(const e of g.index.array)ix[j++]=e+k}else{for(let l=k;l<i;l++)ix[j++]=l}
 }
 let g=new T.BufferGeometry();for(const [key,attr] of [['position',v],['normal',nv],['color',c]])g.setAttribute(key,new T.BufferAttribute(attr,3));
 g.setIndex(new T.BufferAttribute(ix,1));let mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));
 mesh.castShadow=shadows;mesh.receiveShadow=shadows;return mesh;
}
let shade;
export function shadow(parent,r=.85){
 if(!shade){
  let canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  let ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  for(let [s,a] of [[0,.96],[.58,.9],[.72,.69],[.8,.12],[1,0]])g.addColorStop(s,'rgba(9,17,50,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);shade=new T.CanvasTexture(canvas);
 }
 const m=new T.Mesh(new T.PlaneGeometry(r*2,r*1.58),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,opacity:.72}));
 m.rotation.x=-PI/2;parent.add(m);return m;
}
export const inPond=(x,z)=>((x+5.45)/3.15)**2+((z+2.8)/2.53)**2<.90;
function ground(parent){
 let canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const g=canvas.getContext('2d');g.translate(512,512);g.scale(32,32);
 g.fillStyle='#71c83d';g.fillRect(-16,-16,32,32);
 function spot(x,z,w,h,c){
  g.fillStyle=c;g.beginPath();g.ellipse(x,z,w,h,0,0,tau);g.fill()
 }
 for(let i=0;i<1900;i++)spot(rnd()*32-16,rnd()*32-16,.14+rnd()*1.2,.12+rnd()*.72,pick(['#40862425','#00712928','#e2f84719','#ffe32c10']));
 function path(x,z,a,b,c,d,e,f,w) {
  g.lineCap='round';g.beginPath();g.moveTo(x,z);g.bezierCurveTo(a,b,c,d,e,f);
  for(const [c0,w0] of [['#448225',w+.16],['#ffe699',w],['#db9744',w-.16]]){g.lineWidth=w0;g.strokeStyle=c0;g.stroke()}
 }
 path(5.6,-6,5,-2,-2,-2.7,-1.4,-9,1.65);path(2.6,-3.4,4,-1,7.5,1.7,13.2,1.75,1.75);
 path(4,-1.25,6,2,1,6,-2,10,1.35);
 for(let i=0;i<34000;i++){let x=rnd()*28-14,z=rnd()*28-14;spot(x,z,.014+rnd()*.08,.012+rnd()*.05,pick(['#efe8734c','#d5e76366','#26481d30','#0348212b']))}
 for(let [x,z,w,h] of [[-5.45,-2.8,3.5,2.8],[5.6,-6,3.5,2.3],[-7,1,2.6,2],[-1.4,-8.8,2.2,1.6],[6.7,2,2.6,2],[-1,3.2,1.6,1.1],[1,3.2,1.6,1.1]]){
  g.save();g.translate(x,z);g.scale(w,h);
  let rad=g.createRadialGradient(0,0,0,0,0,1);rad.addColorStop(0,'#3e7c37a6');rad.addColorStop(.65,'#43863f48');rad.addColorStop(1,'#45874200');spot(0,0,1,1,rad);g.restore();
 }
 let map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
 let floor=put(parent,new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshLambertMaterial({map})));floor.rotation.x=-PI/2;floor.receiveShadow=true;
}
// Crossed, cut-out sprites retain the tiny patches of flowers, even on the narrow screen.
function meadow(parent){
 const cv=document.createElement('canvas');cv.width=128;cv.height=32;
 const g=cv.getContext('2d');
 for(let i=0;i<4;i++){
  g.save();g.translate(i*32+16,31);
  for(let j=-3;j<=3;j++){
   g.fillStyle=j%2?'#115f32':'#298b23';
   g.beginPath();g.moveTo(j,-1);g.lineTo(j*4,-5-rnd()*8);g.lineTo(j*2+2,-1);g.fill();
   g.fillStyle=j%2?'#6db72e':'#94da2e';
   g.beginPath();g.moveTo(j,-1);g.lineTo(j*4,-5-rnd()*9);g.lineTo(j*3,-3);g.fill()
  }
  if(i)for(let j=-1;j<=1;j++){
   const y=j===0?-23:-15;
   g.fillStyle='#136924';g.fillRect(j*8-1,y,2,-y-3);
   g.fillStyle=['','#fcfcf5','#ff4c4c','#ffcc16'][i];g.fillRect(j*8-5,y-2,10,5);g.fillRect(j*8-2,y-5,5,10);
   g.fillStyle=i===1?'#ffd838':'#fffedd';g.fillRect(j*8-1,y-1,3,3)
  }
  g.restore()
 }
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;
 const pos=[],uv=[];
 for(let i=0;i<510;i++){
  let x=rnd()*23-11.5,z=rnd()*18-9;
  if(inPond(x,z)||Math.abs(x)<2&&z>2||x>1&&x<6&&z<5&&z>-5||Math.abs(x)<2.5&&z<-3)continue;
  const kind=i<460?0:1+i%3,clr=kind*.25;
  for(let j=0;j<(kind?5:1);j++){
   const xx=x+(rnd()-.5)*.86,zz=z+(rnd()-.5)*.63,r=kind?.18+rnd()*.09:.16+rnd()*.09;
   for(let a of [.54,2.11]){
    const dx=r*cos(a),dz=r*sin(a);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
     pos.push(xx+dx*(2*u-1),v*2*r+.014,zz+dz*(2*u-1));uv.push(clr+.003+u*.244,v*.98)
    }
   }
  }
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 parent.add(new T.Mesh(mesh,new T.MeshBasicMaterial({map,alphaTest:.47,side:T.DoubleSide})))
}
// A scrolling, painted sky strip around the horizon, like the backgrounds on a console cartridge.
export function sky(scene){
 const cv=document.createElement('canvas');cv.width=1024;cv.height=256;
 const g=cv.getContext('2d');
 const grad=g.createLinearGradient(0,0,0,256);
 for(let [t,c] of [[0,'#163bc2'],[.29,'#125fe2'],[.52,'#218ff3'],[.69,'#65c8ff'],[.88,'#cefaff'],[1,'#c0f7ff']])grad.addColorStop(t,c);
 g.fillStyle=grad;g.fillRect(0,0,1024,256);
 // Interleaved turquoise and white banks of cumulus.
 function bank(x,y,s){
  const parts=[[0,2,80,5],[-37,-6,21,9],[-20,-8,21,14],[0,-12,28,19],[7,-15,17,22],[26,-8,17,13],[45,-2,18,6]];
  for(let k=0;k<3;k++){
   g.fillStyle=['#74bdff','#c2ecff','#fffef4'][k];g.beginPath();
   for(const [a,b,w,h] of parts){
    const u=x+s*(a+3*k),v=y+s*(b-3*k),r=s*w*(1-.13*k),q=h*s*(1-.1*k);
    g.moveTo(u+r,v);g.ellipse(u,v,r,q,0,0,tau)
   }
   g.fill()
  }
 }
 for(let i=0;i<14;i++)bank(67+i*68,160+rnd()*28,.46+rnd()*.74);
 for(let i=0;i<8;i++)bank(64+i*123,195+rnd()*8,1.43);
 for(let i=0;i<90;i++){
  g.fillStyle='#e4faff66';g.beginPath();g.ellipse(rnd()*1024,103+rnd()*96,9+rnd()*43,.48+rnd()*.61,0,0,tau);g.fill()
 }
 const map=new T.CanvasTexture(cv);map.wrapS=T.RepeatWrapping;map.repeat.set(3,1);map.colorSpace=T.SRGBColorSpace;
 const mat=new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false});
 const dusk=new T.Color(0x312658),noon=new T.Color(0xffffff);
 const vault=put(scene,new T.Mesh(new T.CylinderGeometry(60,60,59,64,1,true),mat));vault.renderOrder=-1;
 const lid=put(scene,new T.Mesh(new T.SphereGeometry(80,16,8),new T.MeshBasicMaterial({color:0x163bc2,side:T.BackSide,depthWrite:false,fog:false})));
 lid.renderOrder=-2;
 const hills=new T.Group();
 for(let j=0;j<2;j++)for(let i=0;i<24;i++){
  const a=(i+j*.44)*tau/24,r=j?23:35,ht=4+rnd()*(j?4:11),w=6+rnd()*4;
  const m=shape(hills,rock,j?pick([0x129556,0x41b853,0x218c66]):pick([0x507db0,0x497fc2,0x3c80ac]),sin(a)*r,-3,cos(a)*r,w,ht+3,w*.92);m.rotation.y=rnd()*tau;
  if(!j&&ht>10)shape(hills,rock,0xf5fcff,sin(a)*r,ht*.7,cos(a)*r,3,ht*.27,3);
 }
 const peaks=bake(hills,false);scene.add(peaks);
 return (t,night,cam,mode)=>{
  peaks.visible=mode==='garden';map.offset.x=.319+t*.001;
  vault.position.copy(cam.position);vault.position.y+=20;
  lid.position.copy(cam.position);mat.color.copy(noon).lerp(dusk,night);
 };
}
export function makeGrove(parent){
 ground(parent);
 const scenery=new T.Group(),lake=new T.Group(),wood=new T.Group(),nearFence=new T.Group();
 put(scenery,props.cottage(),5.85,0,-6.4,1.02,-.44);
 const mill=put(parent,props.windmill(),-4.85,.3,-11,.95,.22);
 const rotor=mill.getObjectByName('rotor');
 // Batch the static tower separately from its spinning blades.
 if(rotor){
  mill.updateMatrixWorld(true);parent.attach(rotor);
  const blades=new T.Group();
  while(rotor.children.length)blades.add(rotor.children[0]);
  rotor.add(bake(blades,false));
 }
 parent.remove(mill);scenery.add(mill);
 put(scenery,props.gate(),-1.4,0,-8,1.14);
 for(let i=-4;i<=4;i++){
  if(i!==0&&i!==-1)put(wood,props.fence(),i*3,0,-9.1,1,(rnd()-.5)*.09);
  for(let k of [-1,1])if(i<3)put(wood,props.fence(),k*10.7,0,i*3,1,PI/2);
  put(nearFence,props.fence(),i*3,0,9.2)
 }
 const south=bake(nearFence);parent.add(south);parent.add(bake(wood));parent.add(bake(scenery));
 const trees=[[-6.25,1,0,1.23],[7.4,1.9,1,1.28],[-9,-4.8,1,1.15],[9,-4.9,0,1.1],[2.55,-8,0,.93],[-9,6.3,1,1.18],[9,7,0,1],[-5,9,0,1.1],[4.9,9,1,1.2]];
 let grove=new T.Group();
 trees.forEach(([x,z,k,s])=>{put(grove,props.tree(k),x,0,z,s,rnd()*1.8);let m=shadow(parent,s*2.6);m.position.set(x,.01,z)});
 parent.add(bake(grove));
 for(let i=0;i<4;i++){
  const line=new T.Group();
  for(let j=0;j<15;j++){
   let a=(i*15+j)*tau/60,r=13+rnd()*4;
   let x=cos(a)*r,z=sin(a)*r;
   if(x>-7&&x<-2&&z<-8)continue;
   put(line,props.tree(2),x,-.45,z,.65+rnd()*.85,rnd()*tau)
  }
  for(let j=0;j<42;j++){
   let a=(i*42+j)*tau/168,r=11+rnd()*2;
   let s=.5+rnd()*1.35;
   lump(line,pick([0x247e34,0x1b7750,0x12572c,0x47992c]),cos(a)*r,.22,sin(a)*r,s,s*rnd()+.6,s)
  }
  parent.add(bake(line,false));
 }
 for(let i=0;i<46;i++){
  const t=i*tau/46,x=-5.45+cos(t)*3.25,z=-2.8+sin(t)*2.57,s=.19+rnd()*.33;
  if(i%5!==1)shape(lake,rock,pick([0xcbb998,0xaca18d,0xf6e1bd,0xf3d4a5]),x,.025,z,s,s*.55,s*.85).rotation.y=rnd()*3;
  if(i%6===3)for(let j=-2;j<3;j++)lump(lake,0x489c68,x+j*.09,.26,z,.06,.31+rnd()*.28,.08).rotation.z=-j*.26
 }
 for(let i=-2;i<=2;i++){
  let s=1.2+rnd()*.45;
  shape(lake,rock,0x9b9889,-6.19+i*1.05,.38,-6.2+Math.abs(i)*.21,s*.87,s*1.52,s);
  lump(lake,0x77b648,-6.19+i*1.05, .38+s*1.32,-6.2+Math.abs(i)*.21,1.21,.55,1.25)
 }
 for(let i=0;i<13;i++)lump(lake,i%2?0x72d3ff:0x239bfa,-7+i*.138,1.58,-4.86,.167,1.57,.27);
 for(let i=0;i<17;i++)lump(lake,0xe7ffff,-7.2+rnd()*2.2,.14,-4.62+rnd()*.45,.25+rnd()*.17,.12+rnd()*.16,.32)
 const water=lump(lake,0x228fee,-5.45,.009,-2.8,3.32,.06,2.63);
 water.geometry=new T.SphereGeometry(1,48,10);
 for(let i=0;i<13;i++){
  let a=i*2.4,r=1.45+rnd()*.64,x=-5.45+cos(a)*r*1.35,z=-2.8+sin(a)*r;
  lump(lake,0x62b746,x,.085,z,.24,.022,.2);
  if(i%3===1)lump(lake,0xffb8cf,x,.14,z,.095,.085,.095)
 }
 parent.add(bake(lake));meadow(parent);
 const ripples=[],drops=[],flies=[];
 for(let i=0;i<15;i++){
  let m=lump(parent,0xd4ffff,-7+rnd()*1.65,0,-4.55,.036,.15+rnd()*.35,.031);drops.push(m);
  let a=rnd()*tau,r=rnd()*2.35;
  ripples.push(lump(parent,i%2?0xd3ffff:0x84efe7,-5.45+cos(a)*r*1.2,.078,-2.8+sin(a)*r,.11,.008,.035));
 }
 for(let i=0;i<4;i++){
  let b=put(parent,new T.Group());
  for(let k of [-1,1]){let w=put(b,new T.Group());for(let j of [-1,1])lump(w,i%2?0xffc012:0xf795c7,k*.09,0,j*.047,.093,.019,j===1?.061:.089)}
  flies.push(b)
 }
 return (t,cam,focus)=>{
  south.visible=cam.position.z<9.18;
  if(rotor)rotor.rotation.z=t*.43;
  drops.forEach((e,i)=>e.position.y=2.68-((t*3.16+i*2.14)%2.6));
  ripples.forEach((e,i)=>{e.scale.x=.14+.105*sin(t*2+i)});
  flies.forEach((b,i)=>{
   b.position.set(5*sin(i*12.5+t*.2)+2*cos(t*.47+i),.65+.27*sin(i*17+t*2)+i*.13,2.6*cos(i*37.9+t*.23)-1.7+1.2*sin(i+t*.5));
   b.rotation.y=t*.55+i; b.children.forEach((w,k)=>w.rotation.z=(k*2-1)*(.68+.67*cos(t*23+i)));
  })
 }
}
