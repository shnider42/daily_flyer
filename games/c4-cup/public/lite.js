// Use the same centreline, sight lines and body frames as the WebGL renderer.
// On graphics-limited devices paint only the track in the driver's vicinity.
import {liveries} from './car.js';
import {liteCar} from './lite-car.js';
import {drawRider} from './rider.js';
import {backdrop,roadside,venueStrip} from './lite-scenery.js';
import {xyz} from './course.js';
import * as T from './vendor/three.module.js';
const shadowMatrix=new T.Matrix4(),shadowScale=new T.Vector3();
const CameraSpace=new T.Matrix4(),clip=new T.Matrix4();
function projector(camera,w,h,matrix=null){
 camera.updateMatrixWorld();
 CameraSpace.copy(camera.matrixWorldInverse);
 if(matrix)CameraSpace.multiply(matrix);
 const e=clip.multiplyMatrices(camera.projectionMatrix,CameraSpace).elements.slice();
 return (x,y,z)=>{
  const d=e[3]*x+e[7]*y+e[11]*z+e[15],k=.5/Math.max(.01,d);
  return [w*(.5+k*(e[0]*x+e[4]*y+e[8]*z+e[12])),h*(.5-k*(e[1]*x+e[5]*y+e[9]*z+e[13])),d]
 }
}
function quad(ctx,a,b,c,d,fill){
 if(Math.max(a[2],b[2],c[2],d[2])<.14)return;
 ctx.fillStyle=fill;ctx.beginPath();
 let prev=d;
 for(const p of [a,b,c,d]){
  if((prev[2]>.13)!==(p[2]>.13)){
   const t=(.13-prev[2])/(p[2]-prev[2]);
   ctx.lineTo((prev[0]*Math.max(prev[2],.01)*(1-t)+p[0]*Math.max(p[2],.01)*t)/.13,(prev[1]*Math.max(prev[2],.01)*(1-t)+p[1]*Math.max(p[2],.01)*t)/.13);
  }
  if(p[2]>.13)ctx.lineTo(p[0],p[1]);prev=p
 }
 ctx.closePath();ctx.fill()
}
export function liteShow(canvas,camera,index,wear=null){
 const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
 ctx.clearRect(0,0,w,h);liteCar(ctx,projector(camera,w,h),liveries[index],false,wear)
}
export function simpleCircuit(canvas,camera,t,s,models=[],race=null,ids=[],hood=false,ghost=null,effects=null,watching=0,riders=[]){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const project=projector(camera,w,h);
 const forward=camera.getWorldDirection(new T.Vector3());
 const yaw=Math.atan2(forward.x,-forward.z),wp=camera.position;
 const horizon=project(wp.x+Math.sin(yaw)*100,wp.y,wp.z-Math.cos(yaw)*100)[1];
 const dir=Math.cos(yaw-t.at(s).heading)<0?-1:1,W=t.width/2;
 backdrop(ctx,t,w,h,yaw,horizon);
 s=((s+t.length*.5)%t.length+t.length)%t.length-t.length*.5;
 const base=Math.floor(s/6)*6;
 const visible=models.map((m,i)=>[m,i]).filter(([o,i])=>o.visible&&(!hood||i!==watching)&&Math.abs(race.distance(s,race.cars[i].s))<270)
  .map(([o,i])=>({obj:o,delta:race.distance(s,race.cars[i].s)*dir,l:liveries[ids[i]],brake:race.cars[i].braking,wear:race.cars[i].wear}));
 for(let i=0;i<riders.length;i++){
  const obj=riders[i],r=race.cars[i]?.rider;
  if(!obj?.visible||!r||hood&&i===watching)continue;
  const delta=race.distance(s,r.s)*dir;
  if(Math.abs(delta)<180)visible.push({obj,delta:delta-.3,l:liveries[ids[i]],rider:obj.userData.rider||r})
 }
 if(ghost)visible.push({obj:ghost,delta:race.distance(s,ghost.userData.s)*dir,l:liveries[ids[0]],ghost:true});
 visible.sort((a,b)=>b.delta-a.delta);
 // At a side-on crash angle longitudinal painter order is ambiguous. Keep the
 // subject until after the road so a nearer strip cannot erase the tumble.
 const subject=race?.cars[watching];
 const special=!!subject?.rider?.fall||Math.abs(Math.cos(yaw-t.at(s).heading))<.74||!subject?.rider&&(subject?.wallRun||subject?.dnf&&Math.max(...(subject.wear?.collapse||[0]))>.27);
 const paintCars=limit=>{
  while(visible.length&&visible[0].delta>=limit){
   const car=visible.shift(),o=car.obj;o.updateMatrix();
   ctx.save();if(car.ghost)ctx.globalAlpha=.28;
   if(car.rider){
    if(project(o.position.x,o.position.y,o.position.z)[2]>.95)
     drawRider(ctx,projector(camera,w,h,o.matrix),car.l,car.rider);
    ctx.restore();continue
   }
   const ground=o.userData.ground;
   if(ground){
    shadowMatrix.compose(ground.position,ground.quaternion,shadowScale.set(1,1,ground.length));
    const footprint=projector(camera,w,h,shadowMatrix);
    const fill=ctx.globalAlpha;
    for(let k=0;k<3;k++){
     const x=1.03-.1*k,z=2.27-.15*k;
     ctx.globalAlpha=fill*ground.fade*(.09+.055*k);
     quad(ctx,footprint(-x,0,-z),footprint(x,0,-z),footprint(x,0,z),footprint(-x,0,z),'#0b0e15')
    }
    ctx.globalAlpha=fill
   }
   liteCar(ctx,projector(camera,w,h,o.matrix),car.l,car.brake,car.wear,!!ground);ctx.restore()
  }
 };
 let a=base+dir*276,p=t.at(a);
 for(let i=45;i>=-4;i--){
  const b=base+i*6*dir,q=t.at(b);
  const P=(d,y=0)=>project(...xyz(p,d,y)),Q=(d,y=0)=>project(...xyz(q,d,y));
  const strip=(u,v,h1,h2,c)=>quad(ctx,P(u,h1),P(v,h2),Q(v,h2),Q(u,h1),c);
  // A broadside view can see the shoulder even with the centreline behind it.
  if(special||P(0)[2]>0||Q(0)[2]>0){
   if(t.turns)venueStrip(ctx,t,project,b,dir,strip,P,Q,quad);
   else{
   if(b%12===0)for(let side of [-1,1])roadside(ctx,t,project,b,side*(W+6.5));
   strip(-W-4.7,W+4.7,0,0,t.id===1?'#c9ae79':t.id===2?'#959697':'#86a34e');
   strip(-W,W,0,0,b%12?'#636365':'#606163');
   for(let side of [-1,1]){
    const d=side*W,x=side*(W+4.5);
    strip(d-side*.22,d,0,0,'#f6f5ed');
    if(t.id!==2&&p.curve*side>.0025)strip(d,d+side,0,.045,b%12?'#f4f3ed':'#da3730');
    if(t.id===2&&b%18===0)strip(side*W*.55,side*(W*.55+.12),0,0,'#eee');
    strip(x,x,0,.9,t.id===3?'#4b8acd':b%12?'#c3c6c9':'#b9bdc3');
    strip(x,x,.37,.48,t.id===3?'#325a9b':'#7a8088');
    if(Math.abs(q.curve)>.006&&side*q.curve<0)strip(x,x,.05,.85,b%12?'#dd3929':'#fff');
   }
   }
   if(Math.abs(race?race.distance(b,0):b)<.01){
    const post=(d,y)=>project(...xyz(q,d,t.id===2&&y>0?y-d*q.bank:y));
    for(let j=0;j<22;j++){
     const u=W*(j/11-1),v=u+W/11,r=t.at(b+.92);
     quad(ctx,Q(u),Q(v),project(...xyz(r,v)),project(...xyz(r,u)),j%2?'#fff':'#171717')
    }
    const x=W+(t.turns?4.95:2.9);
    for(let side of [-1,1])quad(ctx,post(x*side,0),post(x*side-.32,0),post(x*side-.32,7),post(x*side,7),'#1e2026');
    const left=post(-x,7.8),right=post(x,7.8);
    quad(ctx,left,right,post(x,5.95),post(-x,5.95),'#141b24');
    if(left[2]>3&&right[2]>3){
     const a=post(0,6.8),span=Math.abs(right[0]-left[0]);
     ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white';ctx.font='italic 700 '+Math.max(4,span/15)+'px Barlow';
     ctx.fillText('DFE    /    C4 CUP      '+t.name.toUpperCase(),a[0],a[1],span*.87)
    }
   }
  }
  if(!special)paintCars((b-s)*dir+2.55);
  a=b;p=q
 }
 if(special){
  for(const item of visible)item.delta=project(item.obj.position.x,item.obj.position.y,item.obj.position.z)[2];
  visible.sort((a,b)=>b.delta-a.delta);
  paintCars(0)
 }
 if(hood&&!subject?.rider){
  const l=liveries[ids[watching]];ctx.fillStyle=l.base;ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(w*.12,h*.89);ctx.lineTo(w*.92,h*.89);ctx.lineTo(w,h);ctx.fill();
  ctx.fillStyle=l.accent;ctx.fillRect(w*.55,h*.89,w*.045,h*.11);ctx.fillRect(w*.61,h*.89,w*.045,h*.11);
  const wear=race.cars[watching].wear?.front||0;
  if(wear>.08){
   ctx.fillStyle='#1010147c';ctx.beginPath();ctx.moveTo(.17*w,.908*h);ctx.lineTo(.34*w,h*(.917-.129*wear));
   ctx.lineTo(.51*w,.942*h);ctx.lineTo(.69*w,.935*h);ctx.lineTo(.93*w,h*(.927-.071*wear));ctx.lineTo(.47*w,.98*h);ctx.fill()
  }
 }
 effects?.drawLite(ctx,project,h*.5/Math.tan(camera.fov*Math.PI/360));
}
