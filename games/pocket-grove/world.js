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
  for(let [s,a] of [[0,.87],[.42,.63],[.78,.14],[1,0]])g.addColorStop(s,'rgba(35,58,30,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);shade=new T.CanvasTexture(canvas);
 }
 const m=new T.Mesh(new T.PlaneGeometry(r*2,r*1.58),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,opacity:.5}));
 m.rotation.x=-PI/2;parent.add(m);return m;
}
export const inPond=(x,z)=>((x+5.45)/3.15)**2+((z+2.8)/2.53)**2<.90;
function ground(parent){
 let canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
 const g=canvas.getContext('2d');g.translate(1024,1024);g.scale(64,64);
 g.fillStyle='#a3d858';g.fillRect(-16,-16,32,32);
 function spot(x,z,w,h,c){
  g.fillStyle=c;g.beginPath();g.ellipse(x,z,w,h,0,0,tau);g.fill()
 }
 for(let i=0;i<1900;i++)spot(rnd()*32-16,rnd()*32-16,.18+rnd()*1.7,.15+rnd(),pick(['#70b8371e','#5eaf2820','#d6ed5b26','#ffc94b12']));
 function path(x,z,a,b,c,d,e,f,w) {
  g.lineCap='round';g.beginPath();g.moveTo(x,z);g.bezierCurveTo(a,b,c,d,e,f);
  for(const [c0,w0] of [['#caba68',w+.16],['#ffdf94',w],['#fbd089',w-.16]]){g.lineWidth=w0;g.strokeStyle=c0;g.stroke()}
 }
 path(5.6,-6,5,-2,-2,-2.7,-1.4,-9,1.65);path(2.6,-3.4,4,-1,7.5,1.7,13.2,1.75,1.75);
 path(4,-1.25,6,2,1,6,-2,10,1.35);
 for(let i=0;i<18000;i++){let x=rnd()*28-14,z=rnd()*28-14;spot(x,z,.014+rnd()*.08,.012+rnd()*.05,pick(['#fff99756','#fff4b957','#a58d4e2d','#82a63638']))}
 for(let [x,z,w,h] of [[-5.45,-2.8,3.5,2.8],[5.6,-6,3.5,2.3],[-7,1,2.6,2],[-1.4,-8.8,2.2,1.6],[6.7,2,2.6,2],[-1,3.2,1.6,1.1],[1,3.2,1.6,1.1]]){
  g.save();g.translate(x,z);g.scale(w,h);
  let rad=g.createRadialGradient(0,0,0,0,0,1);rad.addColorStop(0,'#3e7c37a6');rad.addColorStop(.65,'#43863f48');rad.addColorStop(1,'#45874200');spot(0,0,1,1,rad);g.restore();
 }
 let map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 let floor=put(parent,new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshLambertMaterial({map})));floor.rotation.x=-PI/2;floor.receiveShadow=true;
}
function patch(p,x,z,n,w,colors,scale=1){
 const bloom=pick(colors);
 for(let i=0;i<n;i++){
  const a=rnd()*tau,r=Math.sqrt(rnd())*w,X=x+cos(a)*r,Z=z+sin(a)*r*.62;
  const s=(rnd()*.7+.65)*scale,y=.22*s;
  let flower=put(p,new T.Group(),X,y,Z,s);flower.rotation.x=-.7-rnd()*.7;flower.rotation.z=rnd()*2;flower.rotation.y=(rnd()-.5)*1.1;
  let col=rnd()<.73?bloom:pick(colors);
  for(let j=0;j<5;j++){let t=j*tau/5;let m=lump(flower,col,.095*sin(t),.095*cos(t),0,.058,.083,.04);m.rotation.z=-t}
  lump(flower,0xffaa19,0,0,.035,.077,.077,.055);
  lump(p,0x5aa643,X,y*.47,Z,.025*s,y*.6,.025*s);
  for(const k of [-1,1])lump(p,0x5ba535,X+.064*s*k,y*.33,Z,.11*s,.046*s,.06*s).rotation.z=k*.39;
 }
}
const petals=[0xfffdee,0xffdb32,0xff8a95,0xfffbee,0xffb3d7,0xffab46];
function meadow(p){
 const blades=new T.ConeGeometry(1,1,4);
 let group=new T.Group();
 for(let i=0;i<1250;i++){
  let x=rnd()*24-12,z=rnd()*21-11;
  if(inPond(x,z)||Math.abs(x)<1.85&&Math.abs(z-3.2)<1.1||x>1&&x<6&&z<6&&z>-5||Math.abs(x)<2.5&&z<-3)continue;
  const s=rnd()*.17+.07;
  for(let j=-1;j<=1;j++)shape(group,blades,pick([0x7fc342,0x96ce49,0xc5e954,0x6cb845,0xc7e855]),x+j*.057,s*.39,z+.03*j,.04,s*(1.15-.24*Math.abs(j)),.03).rotation.z=-j*.46;
 }
 p.add(bake(group,false));
 for(let b=0;b<4;b++){
  const bed=new T.Group();
  for(let i=0;i<8;i++){let x=rnd()*24-12,z=rnd()*18-11;if(Math.abs(x)<4.5&&z>-.5||inPond(x,z)||Math.abs(x)<2.3&&z<-3)continue;patch(bed,x,z,6,1,petals,.78)}
  if(b<2){
   const k=b*2-1;patch(bed,k*2.53,3.7,10,.83,[0xfffceb,0xffb324,0xff9ab7],.95);
   patch(bed,k*1.7,4.73,6,.6,[0xffcc2a,0xfffdf5,0xff8db4],.89);
   patch(bed,k*3.57,.36,8,.78,petals);
   patch(bed,k*1.8,1.15,5,.6,petals,.7);
  }
  p.add(bake(bed,false));
 }
}
export function sky(scene){
 let top=new T.Color(0x61c7fa),horizon=new T.Color(0xfff8cb);
 let dome=new T.Mesh(new T.SphereGeometry(95,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
 uniforms:{top:{value:top},horizon:{value:horizon}},vertexShader:'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform vec3 top; uniform vec3 horizon; varying vec3 p;
 void main(){gl_FragColor=vec4(mix(horizon,top,smoothstep(-.1,.34,normalize(p).y)),1.);
 #include <colorspace_fragment>
 }`}));
 scene.add(dome);
 let clouds=new T.Group(),hills=new T.Group();
 for(let i=0;i<24;i++){
  let a=i*2.4,y=5+rnd()*8,r=35+rnd()*9;
  let q=put(clouds,new T.Group(),cos(a)*r,y,sin(a)*r,.65+rnd(),PI/2-a);
  for(let j=-2;j<=2;j++)lump(q,0xfffef3,j*1.15,0,0,1.7,.67+rnd()*(2.1-Math.abs(j)*.94),1.55);
  for(let k=0;k<2;k++){
   let r=21+k*10+rnd()*6;
   lump(hills,k?0x74b5bc:pick([0x7ac463,0x75be78,0x62b892]),sin(a)*r,-3,cos(a)*r,7+rnd()*6,6+rnd()*5+k*4,9);
  }
 }
 const cloud=bake(clouds,false);cloud.material=new T.MeshBasicMaterial({vertexColors:true,fog:false});
 const hill=bake(hills,false);scene.add(cloud,hill);
 return (t,night,cam,racing)=>{
  hill.scale.set(racing?1.5:1,1,racing?2.65:1);cloud.visible=!racing;
  dome.position.copy(cam.position);cloud.rotation.y=t*.003;
  top.copy(day).lerp(nightTop,night);horizon.copy(gold).lerp(nightLow,night);
  cloud.material.color.copy(white).lerp(nightLow,night);
 };
}
const day=new T.Color(0x54c7ff),nightTop=new T.Color(0x252957),gold=new T.Color(0xfff8d7),nightLow=new T.Color(0x847ab2),white=new T.Color(0xffffff);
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
   lump(line,pick([0x75b944,0x409a55,0x519c35,0x88c844]),cos(a)*r,.22,sin(a)*r,s,s*rnd()+.6,s)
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
 for(let i=0;i<13;i++)lump(lake,i%2?0x83e6f7:0x4cccee,-7+i*.138,1.58,-4.86,.167,1.57,.27);
 for(let i=0;i<17;i++)lump(lake,0xe7ffff,-7.2+rnd()*2.2,.14,-4.62+rnd()*.45,.25+rnd()*.17,.12+rnd()*.16,.32)
 const water=lump(lake,0x4edbd6,-5.45,.009,-2.8,3.32,.06,2.63);
 water.geometry=new T.SphereGeometry(1,48,10);
 for(let i=0;i<13;i++){
  let a=i*2.4,r=1.45+rnd()*.64,x=-5.45+cos(a)*r*1.35,z=-2.8+sin(a)*r;
  lump(lake,0x62b746,x,.085,z,.24,.022,.2);
  if(i%3===1)lump(lake,0xffb8cf,x,.14,z,.095,.085,.095)
 }
 parent.add(bake(lake));meadow(parent);
 const ripples=[],drops=[],flies=[];
 for(let i=0;i<26;i++){
  let m=lump(parent,0xd4ffff,-7+rnd()*1.65,0,-4.55,.036,.15+rnd()*.35,.031);drops.push(m);
  let a=rnd()*tau,r=rnd()*2.35;
  ripples.push(lump(parent,i%2?0xd3ffff:0x84efe7,-5.45+cos(a)*r*1.2,.078,-2.8+sin(a)*r,.11,.008,.035));
 }
 for(let i=0;i<8;i++){
  let b=put(parent,new T.Group());
  for(let k of [-1,1]){let w=put(b,new T.Group());for(let j of [-1,1])lump(w,i%2?0xffc012:0xf795c7,k*.09,0,j*.047,.093,.019,j===1?.061:.089)}
  flies.push(b)
 }
 return (t,title)=>{
  south.visible=!title;
  if(rotor)rotor.rotation.z=t*.43;
  drops.forEach((e,i)=>e.position.y=2.68-((t*3.16+i*2.14)%2.6));
  ripples.forEach((e,i)=>{e.scale.x=.14+.105*sin(t*2+i)});
  flies.forEach((b,i)=>{
   b.position.set(5*sin(i*12.5+t*.2)+2*cos(t*.47+i),.65+.27*sin(i*17+t*2)+i*.13,2.6*cos(i*37.9+t*.23)-1.7+1.2*sin(i+t*.5));
   b.rotation.y=t*.55+i; b.children.forEach((w,k)=>w.rotation.z=(k*2-1)*(.68+.67*cos(t*23+i)));
  })
 }
}
export function course(parent){
 let terrain=new T.Group();
 block(terrain,0x9bd550,0,-.25,0,38,.5,74);
 block(terrain,0xf7cf8d,0,-.08,0,8,.18,54);
 for(let k=-1;k<=1;k++)for(let j=-25;j<26;j++)block(terrain,0xffecbb,k*2,.018,j,.052,.01,.63);
 for(let x=-4;x<4;x+=.4)for(let j=0;j<2;j++)block(terrain,(Math.round(x*2.5)+j)%2===0?0x233e42:0xfff9df,x+.2,.024,-20+j*.4,.4,.014,.4);
 block(terrain,0xffffe7,0,.02,20,8,.018,.12);
 block(terrain,0x52d4dd,0,.032,2,8,.038,9);
 for(let j=0;j<68;j++)block(terrain,0xafeeee,rnd()*7.6-3.8,.054,6.2-rnd()*8.5,.08+rnd()*.54,.009,.052);
 for(let k of [-1,1]){
  for(let j=-9;j<=9;j++){
   put(terrain,props.fence(),k*4.52,0,j*3,1,PI/2);
   if(j%2===0)put(terrain,props.tree(2),k*(7+rnd()*4),0,j*3,.74+rnd()*.55);
   if(j%2!==0)patch(terrain,k*4.3,j*3,6,.68,petals,.9);
   block(terrain,j%2?0xff7c4e:0xffffe3,k*3.99,.05,j*3,.15,.1,3);
  }
 }
 for(let d of [7,26,34])for(let i=0;i<4;i++){
  const x=-3+2*i,z=20-d;
  for(let k of [-1,1])block(terrain,0xb55835,x+.79*k,.34,z,.11,.68,.11);
  for(let j=-2;j<=2;j++)block(terrain,j%2?0xfffaf1:0xf6784f,x+j*.36,.49,z,.36,.19,.16)
 }
 const finish=put(terrain,props.gate(),0,0,-20,2.44,PI);
 parent.add(bake(terrain,false));
}
