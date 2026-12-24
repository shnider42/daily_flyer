import * as T from 'three';
import {crowdTexture,floodlight} from './arena.js';
import {put,bake} from './world.js';

const tau=Math.PI*2;
function painted(size,draw){
 const c=document.createElement('canvas');c.width=c.height=size;
 const g=c.getContext('2d');g.translate(size/2,size/2);draw(g);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=3;
 return map;
}
// A raised exhibition pitch. Its line work and the stadium seats are texture maps.
function pitch(){
 return painted(512,g=>{
  g.fillStyle='#5fbd36';g.fillRect(-256,-256,512,512);
  for(let i=-8;i<8;i++){g.fillStyle=i%2?'#128c3722':'#cdf55233';g.fillRect(i*32,-256,32,512)}
  let seed=19;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let j=0;j<30000;j++){
   g.fillStyle=j%3?'#08552515':'#ebffa239';
   g.fillRect(Math.floor(rand()*512)-256,Math.floor(rand()*512)-256,2,1)
  }
  function circle(r,w,c){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,tau);g.stroke()}
  circle(244,14,'#105637');circle(236,8,'#f3ffe6');circle(223,3,'#ceed99');
  circle(157,4,'#ecfff1');circle(148,2,'#e6ffcf');
  g.setLineDash([6,8]);circle(187,5,'#bde862');g.setLineDash([]);
  g.fillStyle='#ecffe8';g.fillRect(-2,-233,4,466);
  g.fillStyle='#176e43';g.beginPath();g.arc(0,0,53,0,tau);g.fill();
  circle(53,4,'#f3ffde');circle(49,2,'#aadb2d');
  g.beginPath();g.moveTo(-26,24);g.quadraticCurveTo(-28,-27,34,-29);g.quadraticCurveTo(25,22,-26,24);
  g.fillStyle='#bbec1c';g.fill();
  g.fillStyle='#fffbd1';g.beginPath();g.moveTo(-32,32);g.lineTo(20,-18);g.lineTo(-14,27);g.fill();
 })
}
function ads(){
 const c=document.createElement('canvas');c.width=512;c.height=48;
 const g=c.getContext('2d');
 for(let j=0;j<4;j++){
  g.save();g.translate(j*128,0);g.fillStyle=['#14379b','#ef3722','#ffe229','#f3f4e1'][j];g.fillRect(0,0,128,48);
  g.fillStyle=j>1?'#192865':'#fcfaff';
  if(j===0||j===2){
   for(let i=0;i<5;i++){
    let x=6+i*24;g.beginPath();g.moveTo(x,9);g.lineTo(x+11,9);g.lineTo(x+23,24);g.lineTo(x+11,39);g.lineTo(x,39);g.lineTo(x+12,24);g.fill()
   }
  }else{
   g.font='italic 900 39px sans-serif';g.textAlign='center';g.fillText('DFE',64,38,109)
  }
  g.restore()
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;return map
}
export function makeStadium(group){
 const basic=params=>new T.MeshBasicMaterial(params);
 // Each open cylinder faces inward.
 function ring(y0,y1,r0,r1,c,repeat=0){
  const geo=new T.CylinderGeometry(r1,r0,y1-y0,48,1,true);
  let m=repeat?basic({map:c}):basic({color:c});
  if(repeat)c.repeat.x=repeat;
  m.side=T.BackSide;return put(group,new T.Mesh(geo,m),0,(y0+y1)*.5,0);
 }
 ring(-1,1.15,13,13,0x112754);
 ring(.14,.98,12.94,12.94,ads(),-7);
 ring(1,1.16,12.97,12.97,0xf7f5e9);
 ring(1.13,4.43,13,17,crowdTexture(),14);
 ring(4.42,4.83,17,17,0x213489);
 ring(4.71,4.83,16.96,16.96,0xe4faff);
 ring(4.27,4.45,16.78,17,0xb1b8ce);
 const disc=put(group,new T.Mesh(new T.CircleGeometry(3.48,48),basic({map:pitch()})));disc.rotation.x=-Math.PI/2;
 const base=new T.Group();
 for(const [r,y,h,c] of [[3.5,-.05,.09,0xfcfcdf],[3.54,-.145,.12,0x1e4284],[3.55,-.213,.035,0xffce22],[3.57,-.3,.14,0x133166],[14,-.47,.2,0x38952e]]){
  put(base,new T.Mesh(new T.CylinderGeometry(r,r,h,48),new T.MeshLambertMaterial({color:c})),0,y,0)
 }
 const flags=[];
 // Lenses in the upper rows catch light as the viewer pans across the stand.
 const flares=[];
 const flareMap=painted(32,g=>{
  const grad=g.createRadialGradient(0,0,0,0,0,16);
  grad.addColorStop(0,'#fff');grad.addColorStop(.24,'#dbfaffb0');grad.addColorStop(1,'#9deaff00');
  g.fillStyle=grad;g.fillRect(-16,-16,32,32);g.fillStyle='#fff';g.fillRect(-14,-.5,28,1);g.fillRect(-.5,-14,1,28)
 });
 for(let i=0;i<9;i++){
  const a=1.39*Math.sin(i*2.47+.18),y=1.54+i*.31,r=12.8+(y-1.14)*1.18;
  const sprite=put(group,new T.Sprite(new T.SpriteMaterial({map:flareMap,blending:T.AdditiveBlending,depthWrite:false})),Math.sin(a)*r,y,-Math.cos(a)*r);
  flares.push(sprite)
 }
 for(let j=-11;j<=11;j++){
  const a=j*.123,x=16.84*Math.sin(a),z=-16.84*Math.cos(a),y=6+(j%2===0?.36:0);
  put(base,new T.Mesh(new T.CylinderGeometry(.032,.044,2.85,5),new T.MeshLambertMaterial({color:0xe3f1ff})),x,5.58,z);
  const pennant=put(group,new T.Mesh(new T.PlaneGeometry(1.19,.66,5,1),basic({color:[0xe33829,0xffe02c,0xf3faff,0x1642b5][(j+12)%4],side:T.DoubleSide})),x+.58,y+.25,z+.04);
  flags.push(pennant)
 }
 group.add(bake(base,false));
 let lights=[-1,1].map(k=>put(group,floodlight(),k*9,2.26,-14,1,-k*.42));
 return (t,aspect)=>{
  lights.forEach((l,j)=>{
   const k=j*2-1,arc=Math.min(1.20,aspect*.355);
   l.position.x=k*16.7*Math.sin(arc);l.position.z=-16.7*Math.cos(arc);l.rotation.y=-k*arc*.82;
   l.position.y=aspect<1?1.32:.52;
   l.scale.setScalar(aspect<1?.82:.74);
  });
  flares.forEach((s,i)=>{const u=Math.max(0,(Math.sin(t*1.65+i*1.972)-.968)/.032);s.visible=u>.03;s.scale.setScalar(.72*u);s.material.opacity=u*.85});
  flags.forEach((f,j)=>{
   const p=f.geometry.attributes.position;
   for(let n=0;n<p.count;n++){let x=(n%6)*.2;p.setZ(n,x*.27*Math.sin(x*5-t*5.2+j));p.setY(n,(n>5?-.33:.33)+x*.12*Math.cos(t*4-j+x*5))}
   p.needsUpdate=true
  })
 }
}
