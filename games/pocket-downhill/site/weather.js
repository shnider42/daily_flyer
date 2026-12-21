import * as T from './three.module.min.js';
import {crosswind} from './physics.js';

// Only the occupied volume around the camera is populated. The field
// travels in world space, so fast riders pass individual drops and petals.
const climates={
  dam:{count:195,color:0xe9ffff,size:.54,drift:.9,lift:1.25,alpha:.28},
  bazaar:{count:104,color:0xffdd80,size:.15,drift:.42,lift:.6,alpha:.83},
  glow:{count:158,color:0x95ffff,size:.18,drift:.24,lift:1.14,alpha:.68},
  orchard:{count:130,color:0xffb783,size:.13,drift:.87,lift:-.55,alpha:.92},
  storm:{count:295,color:0xc8eaff,drift:0,lift:-9.8,alpha:.56}
};
function sprite(id){
  const tile=document.createElement('canvas');
  tile.width=tile.height=48;
  const c=tile.getContext('2d');
  const soft=c.createRadialGradient(24,24,1,24,24,24);
  soft.addColorStop(0,'#fff');soft.addColorStop(1,'#ffffff00');
  c.fillStyle=soft;c.fillRect(0,0,48,48);
  if(id==='glow'){
    c.clearRect(0,0,48,48);c.strokeStyle='#fff';
    c.lineWidth=2;c.beginPath();c.arc(24,24,21,0,Math.PI*2);c.stroke();
    c.lineWidth=4;c.beginPath();c.arc(24,24,15,3.54,4.54);c.stroke();
  }
  if(id==='orchard'||id==='bazaar'){
    c.fillStyle='#fff';c.beginPath();c.ellipse(24,24,17,9,-.56,0,Math.PI*2);c.fill();
  }
  return new T.CanvasTexture(tile);
}

export function weather(scene,course){
  const {id}=course;
  if(!climates[id])return;
  const {count,color,size,drift,lift,alpha}=climates[id];
  const rain=id==='storm',vertices=rain?count*2:count,span=32;
  const pos=new T.BufferAttribute(new Float32Array(vertices*3),3);
  const colors=new T.BufferAttribute(new Float32Array(vertices*4),4);
  const g=new T.BufferGeometry();
  g.setAttribute('position',pos);g.setAttribute('color',colors);
  const opts={color,vertexColors:true,transparent:true,depthWrite:false};
  const mesh=rain?new T.LineSegments(g,new T.LineBasicMaterial(opts)):
    new T.Points(g,new T.PointsMaterial({...opts,map:sprite(id),size}));
  mesh.frustumCulled=false;
  scene.add(mesh);
  // Seeded positions keep weather independent of the race simulation.
  const cloud=new Float32Array(count*4);
  let seed=2026;
  for(let i=0;i<cloud.length;i++)cloud[i]=(seed=Math.imul(seed,16807)>>>0)/4294967296;
  const wrap=v=>v-span*Math.floor(v/span+.5);
  return (eye,right,s,dt,motion)=>{
    mesh.visible=motion>0;
    if(!mesh.visible)return;
    const wind=rain?crosswind(course,s)*4:0;
    const dx=wind*right.x+drift,dz=wind*right.z;
    mesh.material.opacity=alpha*Math.min(1,motion*1.6);
    mesh.position.copy(eye);
    for(let i=0;i<count;i++){
      const j=i*4,k=rain?2*i:i,speed=.62+.75*cloud[j+3];
      cloud[j]+=dt*dx*speed/span;
      cloud[j+1]+=dt*lift*speed/span;
      cloud[j+2]+=dt*dz*speed/span;
      const x=wrap(cloud[j]*span-eye.x),y=wrap(cloud[j+1]*span-eye.y),z=wrap(cloud[j+2]*span-eye.z);
      // Fade out before crossing the lens and before wrapping at the edge.
      const r=x*x+y*y+z*z,a=Math.max(0,Math.min(1,(r-1.8)/8,(256-r)/64));
      pos.setXYZ(k,x,y,z);
      colors.setXYZW(k,1,1,1,a);
      if(rain){
        const length=.055*speed;
        pos.setXYZ(k+1,x-dx*length,y-lift*length,z-dz*length);
        colors.setXYZW(k+1,1,1,1,0);
      }
    }
    pos.needsUpdate=colors.needsUpdate=true;
  };
}
