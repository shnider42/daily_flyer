import * as T from 'three';
import {animals} from './life.js';
import {wild} from './wild.js';
const {sin,cos,PI,atan2,hypot}=Math,tau=2*PI;
let shade;
export function shadow(scene,size){
 if(!shade){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;const c=canvas.getContext('2d'),g=c.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,'#17273fb5');g.addColorStop(.66,'#12203480');g.addColorStop(.82,'#12203438');g.addColorStop(1,'#10293000');c.fillStyle=g;c.fillRect(0,0,96,96);shade=new T.CanvasTexture(canvas);
 }
 const b=new T.Mesh(new T.PlaneGeometry(size*2,size*1.8),new T.MeshBasicMaterial({transparent:true,map:shade,depthWrite:false,opacity:.84}));
 b.rotation.x=-PI/2;scene.add(b);return b;
}
export function light(scene){
 const sun=new T.DirectionalLight(0xfff1cf,2.1);sun.position.set(-6,10,5);
 scene.add(sun,new T.HemisphereLight(0xfffaff,0xd9d3ed,2))
}

// The first point opens onto the central trail. The other six form a circuit,
// with one spur out to a cache on the coast beyond each landmark.
const regions=[
 [['Fern Crossing',0,4],['Acorn Mill',-15,-40],['Honey Hollow',25,-35],['Toadstool Ring',43,3],['Poppy Knoll',21,36],['Old Stone Gate',-23,38],['Giant Oak',-45,-5]],
 [['Sandbar',0,4],['Shell Light',7,-46],['Pearl Banks',39,-19],['Twin Palms',37,26],['Castaway Camp',-2,41],['Coral Crown',-40,21],['Sailor’s Arch',-38,-22]],
 [['Flurry Pass',0,4],['North Bell',-6,-48],['Amethyst Hill',34,-27],['Snowman Ridge',46,10],['Pine Lodge',16,43],['Star Gate',-33,30],['Blue Spires',-41,-10]]
];
const landColors=[
 ['#9cd849','#70b838','#d5dc47','#ce954c','#ffda85','#f1ca66'],
 ['#ffe191','#ffcc73','#b5d968','#e8b060','#fff2be','#ffe9a5'],
 ['#e4f7ff','#b4d9ff','#faf8ff','#95c8f5','#c7eaff','#b9ddff']
];
const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
const distance=(o,x,z)=>hypot(o.x-x,o.z-z);
export function outing(id){
 const scene=new T.Scene();light(scene);
 let seed=19821+id*107;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const beach=id===1,snow=id===2;
 const landmarks=regions[id].map(([name,x,z])=>({name,x,z}));
 const paths=[],links=[],spots=[],obstacles=[];
 const hill=(x,z)=>beach?
   1.18*sin(x*.088-1)*cos(z*.065)+.5*cos(x*.124+z*.125):
   1.8*sin(x*.073+z*.018)*cos(z*.079)+.65*sin(x*.109+z*.077)+.24*cos(x*.19-z*.076);
 const center=hill(0,4);
 function ground(x,z){
  const r=hypot(x,z),d=hill(x,z)-center;
  if(beach)return (d<0?.48*d:d)*(1-smooth((r-43)/18))-smooth((r-60)/5)*1.8;
  const y=d+(snow?3.4:1.2)*smooth((r-8)/48);
  return y-smooth((r-61)/5)*10
 }
 function trail(a,b,bend){
  const dx=b.x-a.x,dz=b.z-a.z,len=hypot(dx,dz),n=Math.ceil(len);
  const pts=[];
  for(let j=0;j<=n;j++){
   const t=j/n,f=(sin(t*PI)*bend+sin(t*tau)*1.55)/len;
   pts.push([a.x+dx*t-dz*f,a.z+dz*t+dx*f])
  }
  paths.push(pts);return pts
 }
 const turns=[[2,-4,-2,3,6,-5],[-6,4,-6,5,-3,5],[6,-6,6,-7,6,-7]][id];
 for(let j=0;j<6;j++){
  const o=landmarks[j+1],a=atan2(o.x,-o.z)+(j%2?-.15:.14);
  const cache={x:sin(a)*56,z:-cos(a)*56};
  links.push(trail(landmarks[0],o,turns[j]),trail(o,landmarks[1+(j+1)%6],j%2?4:-4));
  trail(o,cache,j%2?2:-2);
  spots.push({...cache,i:4})
 }
 // Space animals along the trails and at the clearings. Indices identify
 // species within a biome, independent of each encounter's found flag.
 function animal(x,z,k){spots.push({x,z,i:k%4})}
 animal(-1,-1,0);
 let number=1;
 for(const [j,route] of links.entries()){
  const [x,z]=route[Math.floor(route.length*(j%2?.5:.42))];
  animal(x,z,number++)
 }
 for(let j=1;j<=6;j++){
  const {x,z}=landmarks[j];animal(x,z,number++);
  if(j!==1){
   const a=atan2(x,-z)-.31,r=52+(j%2)*4;
   animal(r*sin(a),-r*cos(a),number++)
  }
 }
 spots.sort((a,b)=>a.i-b.i);
 const onTrail=(x,z,pad)=>paths.some(line=>line.some(([u,v])=>(x-u)**2+(z-v)**2<pad*pad));
 const haze=[0xd7f9bf,0xb4f8ff,0xffedff][id];
 scene.background=new T.Color([0x84dafa,0x71daff,0x95b9ff][id]);scene.fog=new T.Fog(haze,17,66);
 const colors=landColors[id];
 const canvas=document.createElement('canvas'),size=1536,span=132;
 canvas.height=canvas.width=size;
 const ctx=canvas.getContext('2d');ctx.translate(size/2,size/2);ctx.scale(size/span,size/span);
 ctx.fillStyle=colors[0];ctx.fillRect(-66,-66,span,span);
 function dot(x,z,w,h,color,angle=0){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,z,w,h,angle,0,tau);ctx.fill()
 }
 for(let j=0;j<700;j++){
  const x=rand()*132-66,z=rand()*132-66;
  dot(x,z,2+rand()*7,1+rand()*3,colors[1]+'30',sin(z*.2))
 }
 for(let j=0;j<landmarks.length;j++){
  const {x,z}=landmarks[j];
  const gradient=ctx.createRadialGradient(x,z,2,x,z,13);
  gradient.addColorStop(0,colors[j%2+1]+'cf');gradient.addColorStop(1,colors[j%2+1]+'00');
  ctx.fillStyle=gradient;ctx.fillRect(x-13,z-13,26,26)
 }
 for(let j=0;j<6200;j++)dot(rand()*128-64,rand()*128-64,.16+rand()*.84,.06+rand()*.5,
   j%2?'#fffde532':colors[1]+'55',rand()*PI);
 for(let layer=0;layer<3;layer++){
  ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle=colors[3+layer];ctx.lineWidth=[2.54,2.32,1.45][layer];
  for(const path of paths){
   ctx.beginPath();for(const [x,z] of path)ctx.lineTo(x,z);ctx.stroke()
  }
 }
 for(const {x,z} of landmarks)dot(x,z,3.2,3,colors[4]);
 for(let j=0;j<26000;j++){
  ctx.fillStyle=j%2?'#fffffe6e':['#39770f44','#da803239','#699de330'][id];
  ctx.fillRect(rand()*124-62,rand()*124-62,.05+rand()*.19,.06+rand()*.09)
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 // A one metre grid keeps the ground under the keeper's feet in phase
 // with the rolling hills. The rim drops into the sea or a bank of clouds.
 const geom=new T.PlaneGeometry(span,span,span,span);geom.rotateX(-PI/2);
 const pos=geom.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);pos.setY(i,ground(x,z))
 }
 geom.computeVertexNormals();
 scene.add(new T.Mesh(geom,new T.MeshLambertMaterial({map:tex})));
 const sea=new T.Mesh(new T.CircleGeometry(160,84),new T.MeshLambertMaterial({color:[0x6cc99a,0x13cfdb,0xa6b8ed][id]}));
 sea.rotation.x=-PI/2;sea.position.y=beach?-.63:-4;scene.add(sea);
 if(beach)for(let j=0;j<3;j++){
  const ring=new T.Mesh(new T.RingGeometry(60,[63,66,75][j],140),new T.MeshBasicMaterial({color:[0xeafff4,0x6affed,0x35ebea][j]}));
  ring.rotation.x=-PI/2;ring.position.y=-.57-.017*j;scene.add(ring)
 }
 // One instanced draw per geometric primitive. A prop is a group of parts
 // with one visibility decision. Upload only changes to the active set.
 const geos=[new T.SphereGeometry(1,8,5),new T.ConeGeometry(1,1,9),new T.CylinderGeometry(.78,1,1,8),new T.DodecahedronGeometry(1),new T.BoxGeometry(),new T.OctahedronGeometry(1),new T.CylinderGeometry(1,1,1,10)];
 const tr=new T.Object3D(),props=[],counts=geos.map(()=>0),palette=new Map();
 let prop;
 function cluster(x,z,r,far=54){
  prop={x,z,r,far,parts:[]};props.push(prop)
 }
 function add(k,c,x,y,z,w,h=w,d=w,rz=0,ry=0,rx=0){
  tr.position.set(x,y,z);tr.scale.set(w,h,d);tr.rotation.set(rx,ry,rz,'YXZ');tr.updateMatrix();
  if(!palette.has(c))palette.set(c,new T.Color(c));
  prop.parts.push({k,m:tr.matrix.clone(),color:palette.get(c)});counts[k]++
 }
 function reserve(x,z,r){
  if(hypot(x,z)>60-r||spots.some(o=>distance(o,x,z)<r+1.94)||obstacles.some(o=>distance(o,x,z)<o.r+r+1.5))return false;
  obstacles.push({x,z,r});dot(x+.32,z-.17,r*1.86+.55,r*1.5+.6,'#29254e2b');
  dot(x,z,r*1.25+.24,r+.17,'#2a284b2a');return true
 }
 const brass=0xffbb24,cream=0xfff4cd,red=0xfa552e,wood=0x984831,dark=0x663846,white=0xfffffc;
 function pine(x,z,h){
  const y=ground(x,z);
  add(2,wood,x,y+h*.2,z,h*.078,h*.61,h*.078);
  for(let j=0;j<3;j++){
   const w=h*(.36-.06*j),v=y+h*(.47+.19*j);
   add(1,j%2?0x21899b:0x247e88,x,v,z,w,h*.58,w);
   add(1,0xfaffff,x,v+h*.066,z,w*.94,h*.5,w*.94)
  }
 }
 function palm(x,z,h){
  const y=ground(x,z);
  add(2,0xae673c,x,y+h*.41,z,h*.077,h*1.18,h*.077);
  for(let j=0;j<8;j++){
   const a=tau*j/8,w=h*(j%2?.26:.33);
   add(0,j%2?0x29ad58:0x84d731,x+w*sin(a),y+h,z+w*cos(a),w*1.21,h*.058,h*.149,.21,a-PI/2);
   if(j%3===0)add(0,0xa75423,x+.38*sin(a),y+h-.35,z+.38*cos(a),.27,.33,.27)
  }
 }
 function oak(x,z,h,color){
  const y=ground(x,z);
  add(2,wood,x,y+h*.36,z,h*.102,h*1.05,h*.102);
  for(const k of [-1,1]){
   add(2,wood,x+k*h*.127,y+h*.56,z,h*.057,h*.53,h*.057,-k*.64);
   add(3,color,x+k*h*.24,y+h*.82,z,h*.346,h*.317,h*.39)
  }
  add(3,color,x,y+h*1.1,z,h*.416,h*.414,h*.43);
  add(3,0x549528,x,y+.13,z,h*.19,h*.123,h*.19)
 }
 function crystal(x,z,h,color){
  const y=ground(x,z);
  for(let j=-1;j<=1;j++){
   add(5,j?color:0xb9faff,x+j*h*.16,y+h*.39,z,h*.2,h*(j?.48:.63),h*.196,-j*.37,j)
  }
 }
 function mushroom(x,z,h){
  const y=ground(x,z);
  add(2,cream,x,y+h*.34,z,h*.22,h*.85,h*.22);
  add(0,0xffe0b6,x,y+h*.67,z,h*.61,h*.14,h*.6);
  add(0,red,x,y+h*.81,z,h*.65,h*.36,h*.65);
  for(let j=0;j<6;j++)add(0,cream,x+h*.42*sin(j*1.047),y+h*1.05,z+h*.42*cos(j*1.047),h*.09,h*.036,h*.09)
 }
 function coral(x,z,h){
  const y=ground(x,z);
  for(let j=-1;j<=1;j++){
   add(0,0xf65c65,x+j*h*.23,y+h*(j?.27:.42),z,h*.123,h*(j?.42:.57),h*.127,-j*.45);
   add(0,0xff9d8c,x+j*h*.34,y+h*(j?.61:.92),z,h*.136,h*.15,h*.124)
  }
 }
 function arch(x,z){
  const c=snow?0x67cbed:beach?0xc4875e:0x889386,y=ground(x,z);
  for(let k of [-1,1]){
   if(!reserve(x+2.8*k,z,.94))return;
   for(let j=0;j<4;j++)add(4,c,x+2.8*k,y+.35+j*1.12,z,1.26,j?1.08:2,1.8);
   add(4,cream,x+2.8*k,y+4.36,z,1.72,.49,2);
  }
  add(4,c,x,y+4.94,z,7.45,.76,1.73);
  add(4,snow?white:cream,x,y+5.37,z,7.85,.18,1.93);
  add(5,brass,x,y+5.35,z+1.03,.75,1.23,.46)
 }
 // Set large silhouettes a few strides behind each clearing so the trail
 // and the animal in front of it both remain accessible.
 const woodColors=[0xff7223,0xffae23,0x81be25,0xe44532,0xf4d634,0x69aa29];
 for(let j=1;j<7;j++){
  const loc=landmarks[j],x=loc.x,z=loc.z-5,y=ground(x,z);
  cluster(x,z,3.55,75);
  if(j===(beach?6:5)){arch(x,z);continue}
  if(j===1&&reserve(x,z,1.94)){
   if(beach){
    for(let k=0;k<6;k++)add(2,k%2?red:white,x,y+.33+k*1.39,z,2-.197*k,k?1.48:2.45,2-.197*k);
    add(6,dark,x,y+8.04,z,1.46,.32,1.46);
    add(6,0xffdf46,x,y+8.93,z,.93,1.63,.93);
    for(let k=0;k<6;k++)add(6,dark,x+.95*sin(k*1.047),y+8.91,z+.95*cos(k*1.047),.069,1.75,.069);
    add(1,red,x,y+10.6,z,1.65,1.92,1.65)
   }else{
    add(2,cream,x,y+2.46,z,2.04,6.65,2.04);
    add(1,snow?0x388bba:red,x,y+7.55,z,2.51,3.69,2.51);
    add(4,wood,x,y+1,z+1.79,1.15,2.4,.44);
    if(snow){
     add(6,0xe76c30,x,y+5.04,z+1.75,1.18,1.35,1.18);
     add(2,brass,x,y+4.88,z+2.52,.76,1.4,.78);
     add(0,brass,x,y+4.08,z+2.52,.31)
    }else{
     for(let a=.71;a<tau;a+=PI/2){
      add(4,wood,x+sin(a)*2,y+5.8+cos(a)*2,z+2.05,.16,4.55,.16,-a);
      add(4,cream,x+sin(a)*2.67,y+5.8+cos(a)*2.67,z+2.16,.87,2.8,.081,-a)
     }
     add(0,brass,x,y+5.8,z+2.35,.54)
    }
   }
   add(0,brass,x,y+(beach?11.6:9.4),z,.26);continue
  }
  if(j===4&&(beach||snow)&&reserve(x,z,2.13)){
   add(4,beach?0xffc76d:wood,x,y+.92,z,3.14,3.18,3.02);
   for(let k of [-1,1])add(4,snow?white:0xef3a27,x+k*.95,y+3.37,z,2.92,.34,3.88,-k*.79);
   add(4,dark,x,y+1.06,z+1.54,1.16,2.12,.22);
   add(4,brass,x+1.07,y+1.48,z+1.57,.67,.78,.17);continue
  }
  if(j===6&&!snow&&!beach&&reserve(x,z,1.8)){oak(x,z,10.7,0xb3c62d);continue}
  if(j===3&&snow&&reserve(x,z,1.86)){
   add(0,white,x,y+1,z,2.04);add(0,white,x,y+3.66,z,1.62);
   add(6,red,x,y+2.53,z,1.61,.43,1.61);add(6,dark,x,y+5.12,z,1.76,.19,1.76);add(6,dark,x,y+5.71,z,1.11,1.32,1.11);
   for(let k of [-1,1])add(0,dark,x+k*.56,y+3.94,z+1.49,.18);
   add(1,0xff7125,x,y+3.64,z+2.09,.27,1.4,.27,0,0,PI/2);continue
  }
  for(let k=-1;k<=1;k++){
   const u=x+k*4.65,v=z+Math.abs(k)*1.86,b=ground(u,v),h=k?2.7:4.9;
   if(!reserve(u,v,1.24))continue;
   if(snow)crystal(u,v,h*1.56,j===6?0x3aafff:0xa050f3);
   else if(beach){
    if(j===2){add(0,0xffadb6,u,b+.38,v,1.9,.5,1.66);add(0,white,u,b+1.25,v,1.05)}
    else if(j===3)palm(u,v,h*1.48);
    else coral(u,v,h)
   }else if(j===2){
    for(let s=0;s<5;s++)add(0,s%2?0xffb506:0xffce38,u,b+.49+s*.61,v,1.39-s*.13,.76,1.39-s*.13);
    add(0,dark,u,b+1.19,v+1.17,.4,.46,.18)
   }else if(j===3)mushroom(u,v,h);
   else oak(u,v,h*1.4,0xf74734)
  }
 }
 // Frame the first view, preserving the open lane to the nearest animal.
 const density=beach?162:snow?245:310;
 for(let i=0;i<density;i++){
  const a=rand()*tau,r=Math.sqrt(rand())*59;
  const x=i<4?[-5,6,8,-8][i]:r*sin(a),z=i<4?[-4,-6,-11,-14][i]:r*cos(a);
  if((Math.abs(x)<4&&z>-10&&z<15)||onTrail(x,z,2.95))continue;
  const y=ground(x,z),h=3.3+rand()*2.95,rock=rand()<.22;
  const radius=rock?.76+rand()*.55:h*.121;
  if(!reserve(x,z,radius))continue;
  cluster(x,z,rock?radius:h*.51,rock?42:65);
  if(rock){
   add(3,snow?0x91b3da:beach?0xdc9868:0x969c6d,x,y+.31,z,radius*1.2,radius*1.31,radius,-.3,a);
   if(snow)add(3,white,x,y+radius*1.06,z,radius,.68*radius,radius)
  }else if(beach)palm(x,z,h);
  else if(snow)pine(x,z,h);
  else oak(x,z,h,woodColors[Math.floor((x+60)/24+rand()*1.2)%6])
 }
 for(let i=0;i<1820;i++){
  const a=rand()*tau,r=Math.sqrt(rand())*61,x=r*sin(a),z=r*cos(a),y=ground(x,z);
  if(onTrail(x,z,1.34)||spots.some(o=>distance(o,x,z)<1.18))continue;
  cluster(x,z,0,22);
  if(snow){
   if(i%4===0)crystal(x,z,.42+rand()*.87,i%8?0x73cfff:0xbd82ff);
   else add(3,white,x,y-.06,z,.24+rand()*.33,.12+rand()*.23,.4)
  }else if(beach){
   if(i%13===0)coral(x,z,.62);
   else if(i%4===0)for(let j=0;j<5;j++)add(5,0xff8c56,x+sin(j*tau/5)*.15,y+.06,z+cos(j*tau/5)*.15,.1,.062,.219,0,j*tau/5);
   else add(0,i%3?0xffb791:0xfffce2,x,y+.04,z,.13+rand()*.16,.125,.173,0,a)
  }else if(i%12===0)mushroom(x,z,.53+rand()*.46);
  else{
   for(let j=-1;j<=1;j++)add(5,j?0x509e23:0x82c121,x+j*.082,y+.12,z,.1,.317,.07,-j*.61,a);
   if(i%4===0){
    add(0,i%8?white:0xff5679,x,y+.43,z,.23,.16,.23);
    add(0,brass,x,y+.55,z,.1,.074,.1)
   }
  }
 }
 for(let j=0;j<96;j++){
  const a=j*tau/96,r=71+rand()*11,x=r*sin(a),z=r*cos(a),h=6+rand()*13;
  cluster(x,z,0,86);
  if(!beach||j%7===0){
   add(1,[0x63b077,0x43bf83,0x6884ca][id],x,-.4,z,7.7,h+14,7.7);
   if(snow)add(1,white,x,h*.31+3.94,z,3.04,(h+14)*.39,3.04)
  }
  if(!beach||j%4===0)for(let k=-1;k<=1;k++)add(0,white,x*.9+3*k,snow?1:9+3*sin(j),z*.9,4.36,1.89+rand(),4.51)
 }
 if(beach)for(let j=0;j<420;j++){
  const a=rand()*tau,r=63+rand()*26,x=sin(a)*r,z=cos(a)*r;
  cluster(x,z,0,45);add(0,0xb1fffa,x,-.52,z,rand()*1.27,.061,.112,0,-a)
 }
 const mat=new T.MeshLambertMaterial(),batches=geos.map((geometry,i)=>{
  const mesh=new T.InstancedMesh(geometry,mat,counts[i]);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if(counts[i]){mesh.setColorAt(0,new T.Color());mesh.instanceColor.setUsage(T.DynamicDrawUsage)}
  mesh.count=0;scene.add(mesh);return mesh
 });
 let lastX=Infinity,lastZ=Infinity,lastCamX=Infinity,lastCamZ=Infinity;
 function scenery(viewer,camera){
  const eye=camera.position;
  if(distance(viewer,lastX,lastZ)<.36&&distance(eye,lastCamX,lastCamZ)<.36)return;
  lastX=viewer.x;lastZ=viewer.z;lastCamX=eye.x;lastCamZ=eye.z;
  const dx=eye.x-viewer.x,dz=eye.z-viewer.z,d2=dx*dx+dz*dz||1;
  for(const m of batches)m.count=0;
  for(const o of props){
   const x=o.x-viewer.x,z=o.z-viewer.z;
   if(x*x+z*z>o.far*o.far)continue;
   if(o.r){
    const t=(x*dx+z*dz)/d2;
    if(t>0&&t<1.2&&(x-t*dx)**2+(z-t*dz)**2<o.r*o.r)continue
   }
   for(const part of o.parts){
    const m=batches[part.k],n=m.count++;
    m.setMatrixAt(n,part.m);m.setColorAt(n,part.color)
   }
  }
  for(const m of batches)if(m.count){
   for(const [att,stride] of [[m.instanceMatrix,16],[m.instanceColor,3]]){
    att.clearUpdateRanges();att.addUpdateRange(0,m.count*stride);att.needsUpdate=true
   }
  }
 }
 const templates=new Map();
 const things=spots.map(({x,z,i})=>{
  let model,root;
  if(i<4){
   // All copies of one species share limb geometry and a single pose update.
   if(!templates.has(i))templates.set(i,wild(animals[id*4+i].id));
   model=templates.get(i);root=model.root.clone()
  }else{
   root=new T.Group();
   function piece(k,color,x,y,z,w,h,d){const o=new T.Mesh(geos[k],new T.MeshLambertMaterial({color}));o.position.set(x,y,z);o.scale.set(w,h,d);root.add(o)}
   piece(4,0x773442,0,.38,0,1.12,.67,.72);
   piece(4,0xfe6135,0,.71,0,1.15,.26,.79);
   for(let sign of [-1,1])piece(4,0xffc025,sign*.39,.44,0,.14,.83,.812);
   piece(4,0xffcf36,0,.5,.415,.28,.34,.12);piece(5,0x23ceea,0,.53,.509,.15,.19,.074);
   piece(5,0xffea62,0,1.27,0,.19,.37,.19)
  }
  scene.add(root);const shade=shadow(scene,.81),y=ground(x,z);
  shade.position.set(x,y+.04,z);
  shade.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(ground(x-.5,z)-ground(x+.5,z),1,ground(x,z-.5)-ground(x,z+.5)).normalize());
  root.position.set(x,y,z);
  return {x,z,i,model,root,shade,found:false}
 });
 function copyPose(src,dst){
  for(let i=0;i<src.children.length;i++){
   const v=src.children[i],u=dst.children[i];
   if(!v.isGroup)continue;
   u.position.copy(v.position);u.quaternion.copy(v.quaternion);u.scale.copy(v.scale);copyPose(v,u)
  }
 }
 function update(t,dt,camera,avatar=camera.position){
  scenery(avatar,camera);
  for(let [i,m] of templates)m.update(t+i,dt);
  for(const o of things){
   const d=distance(avatar,o.x,o.z);
   o.shade.visible=o.root.visible=!o.found&&d<27;
   if(!o.root.visible)continue;
   o.root.rotation.y=atan2(camera.position.x-o.x,camera.position.z-o.z)+.29*sin(t*1.9+o.i);
   if(o.model)copyPose(o.model.root,o.root);
   else o.root.children.at(-1).position.y=1.36+.14*sin(t*3)
  }
 }
 return {scene,things,obstacles,update,pond:()=>false,ground,paths,landmarks}
}
