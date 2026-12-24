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
export function outing(id){
 const scene=new T.Scene();light(scene);
 let seed=19821+id*107;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const beach=id===1,snow=id===2;
 const sky=[0x89daff,0x6cdbff,0x9bbaff][id],haze=[0xffebab,0x90fcff,0xffecff][id];
 scene.background=new T.Color(sky);scene.fog=new T.Fog(haze,13,42);
 const geos=[new T.SphereGeometry(1,10,7), new T.ConeGeometry(1,1,10),new T.CylinderGeometry(.78,1,1,9),new T.DodecahedronGeometry(1),new T.BoxGeometry(),new T.OctahedronGeometry(.85)];
 const batches=geos.map(()=>[]),tr=new T.Object3D();
 function add(k,c,x,y,z,w,h=w,d=w,rz=0,ry=0){
   tr.position.set(x,y,z);tr.scale.set(w,h,d);tr.rotation.set(0,ry,rz,'YXZ');tr.updateMatrix();batches[k].push([tr.matrix.clone(),new T.Color(c)])
 }
 const l=[[[-1.5,2.1],[5,-1.2],[-5,-5.8],[2,-8.3],[-6,4.2]],[[1.7,1.8],[-5,-.5],[6,-4],[-2,-8.5],[6.5,4]],[[0,1.9],[5,-4],[-6,-2.4],[.7,-8.6],[-6.5,4.7]]][id];
 // Draw narrow branching footpaths on each island.
 const c=document.createElement('canvas');c.height=c.width=1024;
 const g=c.getContext('2d');g.translate(512,512);g.scale(42,42);g.fillStyle=['#95cd4e','#ffe39a','#e0f5ff'][id];g.fillRect(-13,-13,26,26);
 function dot(x,z,w,d,color){g.fillStyle=color;g.beginPath();g.ellipse(x,z,w,d,rand()*PI,0,tau);g.fill()}
 for(let i=0;i<500;i++)dot(rand()*24-12,rand()*24-12,.3+rand(),rand()*.53,['#43b12c3a','#ffb53135','#4eadff27'][id]);
 for(let j=0;j<2;j++){
  g.strokeStyle=[['#e0c06e','#facb7a','#acd5ff'],['#ffdf8c','#fff0b8','#c5e9ff']][j][id];
  g.lineWidth=1.45-j*.26;g.lineCap='round';g.beginPath();
  for(const [k,[x,z]] of l.entries()){g.moveTo(...(!k?[0,6.5]:l[0]));g.quadraticCurveTo(x*.82+1.1,z*.4+2,x,z)}g.stroke()
 }
 for(let j=0;j<9700;j++)dot(rand()*24-12,rand()*24-12,.02+rand()*.07,rand()*.03,j%2?'#fffffc79':['#527c1649','#ea5f0a32','#2697bb30'][id]);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const floor=new T.Mesh(new T.CircleGeometry(12.18,100),new T.MeshLambertMaterial({map}));floor.rotation.x=-PI/2;
 scene.add(floor);add(2,beach?0xffbf6a:snow?0xb4d7ec:0xb37c49,0,-1,0,15.6,1.98,15.6);
 if(beach){
  for(let i=0;i<4;i++)add(2,[0xeaffff,0x35eddf,0x06cdd9,0x10b6dc][i],0,-.2-i*.04,0,[16.2,18,22,65][i],.2,[16.2,18,22,65][i]);
  for(let i=0;i<340;i++){let a=rand()*tau,r=13+rand()*19;add(0,0xb1fffa,r*sin(a),-.107,r*cos(a),rand()*.65,.043,.072,0,rand()*.5)}
 }
 for(let i=0;i<25;i++){
  let a=tau*i/25,r=19+rand()*10,x=sin(a)*r,z=cos(a)*r,h=4+rand()*10;
  if(!beach||i%4===0){
   add(1,[0x458852,0x4abd83,0x5578bd][id],x,1,z,7,h+4,7);
   if(snow)add(1,0xfffaff,x,2.5+h*.31,z,2.83,h*.38+1.7,2.83)
  }
  for(let j=-1;j<=1;j++)add(0,0xffffff,x+j*2,6+2*sin(i),z,2.6,1.3+rand(),2.6);
 }
 const obstacles=[];
 for(let i=0;i<37;i++){
  let a=i*tau/37,r=10.85+rand()*1.18,x=r*sin(a),z=r*cos(a),h=2+rand()*2;
  if(i%3===0||beach&&i%4===2){
   let y=rand()*.65+.45;
   add(3,[0x9da17d,0xdc9f6c,0x7da2ce][id],x,.12,z,.9,y,.94);
   if(snow)add(3,0xfdffff,x,.35+y*.52,z,.85,y*.49,.86);
   continue
  }
  if(Math.abs(x)<4&&z>0||beach&&i%4!==1)continue;
  if(r<11.25)obstacles.push({x,z,r:.87});
  dot(x,z,1.8,1.15,'#31395040');add(2,0xac652e,x,h*.5,z,.32,h,.31);
  if(beach){
   for(let j=0;j<8;j++){let b=tau*j/8;
    add(0,j%2?0x26b760:0x79d943,x+1.25*sin(b),h,z+1.25*cos(b),1.69,.19,.53,.27,b-PI/2);
    if(j%3===0)add(0,0xcb7524,x+.37*sin(b),h-.45,z+.37*cos(b),.27,.33,.27)
   }
  }else if(snow){
   for(let j=0;j<3;j++){
    add(1,0x2e8c98,x,1+h*.45+j,z,1.61-j*.3,2.85,1.61-j*.3);
    add(1,0xfaffff,x,1.38+h*.45+j,z,1.42-j*.27,2.35,1.42-j*.27)
   }
  }else{
   let color=[0xff7127,0xf8bc2e,0x8bca2b,0xfb4546][i%4];
   add(3,color,x,h,z,2.1,2,1.97);add(3,color,x+.66,h+1.3,z+.11,1.51);
   add(3,0x519432,x,.19,z,1.24,.8,1.26);
  }
 }
 for(let i=0;i<160;i++){
  let r=2+rand()*9.42,a=rand()*tau,x=r*sin(a),z=r*cos(a);if(l.some(([u,v])=>hypot(u-x,v-z)<1.4))continue;
  if(!snow&&!beach){
   if(i%5===0){add(2,0xffffbe,x,.16,z,.12,.29,.12);add(0,0xff5032,x,.31,z,.29,.2,.29);add(0,0xfff4ce,x+.08,.48,z,.08,.027,.08)}
   else for(let j=-1;j<2;j++)add(0,j?0x469b26:0x88bd19,x+j*.082,.09,z,.07,.23,.04,-j*.66,a);
  }else if(snow&&r>7&&i%2){
   for(let j=0;j<3;j++)add(5,j===1?0x59bef9:0xae7dff,x+j*.19,.15,z,.18,.3+rand()*.65,.24,j*.31)
  }else add(0,beach?(i%3?0xffab8a:0xfdfadc):0xfaffff,x,.035,z,.06+rand()*.13,.071,.114);
 }
 const mat=new T.MeshLambertMaterial();
 batches.forEach((arr,i)=>{
   if(!arr.length)return;
   const m=new T.InstancedMesh(geos[i],mat,arr.length);
   arr.forEach(([matrix,color],j)=>{m.setMatrixAt(j,matrix);m.setColorAt(j,color)});scene.add(m)
 });
 const things=l.map(([x,z],i)=>{
  let model,root;
  if(i<4){model=wild(animals[id*4+i].id);root=model.root}
  else{
   root=new T.Group();
   function piece(k,color,x,y,z,w,h,d){const o=new T.Mesh(geos[k],new T.MeshLambertMaterial({color}));o.position.set(x,y,z);o.scale.set(w,h,d);root.add(o)}
   piece(4,0x773442,0,.38,0,1.12,.67,.72);
   piece(4,0xfe6135,0,.71,0,1.15,.26,.79);
   for(let sign of [-1,1])piece(4,0xffc025,sign*.39,.44,0,.14,.83,.812);
   piece(4,0xffcf36,0,.5,.415,.28,.34,.12);piece(5,0x23ceea,0,.53,.509,.15,.19,.074);
   piece(5,0xffea62,0,1.27,0,.19,.37,.19);
  }
  scene.add(root);const shade=shadow(scene,.81);shade.position.set(x,.019,z);
  return {x,z,i,model,root,shade,found:false}
 });
 function update(t,dt,camera){
   for(let o of things){
    o.shade.visible=o.root.visible=!o.found;if(o.found)continue;
    o.root.position.set(o.x,0,o.z);o.root.rotation.y=atan2(camera.position.x-o.x,camera.position.z-o.z)+.29*sin(t*1.9+o.i);
    if(o.model)o.model.update(t+o.i,dt);
    else o.root.children.at(-1).position.y=1.36+.14*sin(t*3);
   }
 }
 return {scene,things,obstacles,update,pond:()=>false}
}
