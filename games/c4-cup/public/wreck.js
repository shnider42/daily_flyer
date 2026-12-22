// Damage poses use the same metre coordinates in the WebGL mesh and the
// simplified renderer. Rebuild from factory geometry, never from the last dent.
import * as T from './vendor/three.module.js';
const {min,max,abs,sin,cos}=Math;
const sat=x=>min(1,max(0,x));
const ease=x=>{x=sat(x);return x*x*(3-2*x)};
const side=(w,x)=>x<0?w.left:w.right;
export const flatDrop=x=>x>=.98?.164:x>=.6?.072+.047*(x-.6):x*.016;
export function brokenLight(w,x){
 if(!w)return false;
 const near=w.left>w.right?x<0:x>0;
 return w.rear+side(w,x)*.45>(abs(x)>.546?(near?.17:.53):(near?.46:.82));
}
export function dent(w,x,y,z){
 const t=abs(x),f=w.front,r=w.rear,b=side(w,x),u=sat((z+1.23)/2.46),l=sat(.5+.59*x);
 const a=w.wheels;
 const drop=flatDrop(a[0])*(1-u)*(1-l)+flatDrop(a[1])*(1-u)*l+flatDrop(a[2])*u*(1-l)+flatDrop(a[3])*u*l;
 const sill=ease((t-.35)/.5)*ease((.97-y)/.36);
 const blow=b*sill*(.29+.71*ease((1.38-abs(z))/1.25));
 const hood=ease((-z-.49)/1.77)*f,tail=ease((z-1.1)/1.19)*r;
 const skew=z<0?a[1]-a[0]:a[3]-a[2];
 const dentSide=(w.right-w.left+.45*skew)*x,fold=(hood+tail)*(.93+.22*dentSide);
 const ripple=sin(x*17+z*7)*cos(y*14-z*3)+.45*sin(x*33+z*15+y*8);
 // The clamshell folds along two raised creases. Keep the cowl and cabin fixed.
 const bow=ease((y-.30)/.31)*(1-.53*t)*
  (f*ease((-z-.52)/.89)*ease((2.21+z)/.83)*(.29+.076*sin(11*z+4*x))+
   r*ease((z-1.38)/.39)*ease((2.26-z)/.41)*.16);
 return [
  x-Math.sign(x)*blow*(.193+.05*sin(z*8+y*14)+.026*ripple)+fold*(.019*sin(z*14+x*19)+.034*x),
  max(.02,y-drop+bow+fold*(ripple*.051+.07*x-.024)+blow*.042*sin(z*19-y*6)),
  z+(.59*hood-.47*tail)*(.9+dentSide*.26+.08*x+.06*sin(x*12))+fold*.057*ripple+.046*blow*sin(y*16+z*7)
 ];
}

// Normalized impact fracture paths for the front screen and glass hatch.
export function cracks(level,left,right,draw){
 if(level<.3)return;
 const s=left>right?-1:1;
 const cx=.45*s, cy=.56;
 for(let i=0;i<9;i++){
  const a=i*.698+.2,rx=cos(a),ry=sin(a);
  let x=cx,y=cy;
  const len=(.12+level*.4)*(.78+.18*sin(13*i));
  for(let j=1;j<=4;j++){
   const X=x+rx*len*.25+.046*sin(i*57+j),Y=y+ry*len*.25+.031*sin(i+j*21);
   if(abs(X)>.93||Y>.95||Y<.05)break;
   draw(x,y,X,Y,j===1?.009:.004);
   if(j===2&&level>.5)draw(X,Y,X-.07*ry,Y+.064*rx,.003);
   x=X;y=Y;
  }
 }
}

// One small vertex-colored mesh for all scratches and glass chips.
function scratches(w,body){
 let verts=[],cols=[];
 const color=new T.Color();
 const tri=(a,b,c)=>{verts.push(...a,...b,...c);for(let i=0;i<3;i++)cols.push(color.r,color.g,color.b)};
 function brush(map,x,y,u,v,h,hex){
  const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1;
  const px=-dy*h/len,py=dx*h/len;
  color.set(hex);
  let l=map(x,y),r=l;
  const n=abs(dx)>.45?12:4;
  for(let i=1;i<=n;i++){
   const t=i/n,amp=sin(Math.PI*t),X=x+dx*t,Y=y+dy*t+.008*sin(t*15+x+y)*amp;
   const a=map(X+px*amp,Y+py*amp),b=map(X-px*amp,Y-py*amp);
   tri(l,r,a);tri(r,b,a);l=a;r=b;
  }
 }
 for(const sign of [-1,1]){
  const level=side(w,sign);
  const panel=(z,y)=>{
   const p=body.face(sign,z,y);return dent(w,p[0]+sign*.012,y,p[2])
  };
  if(level>.032)for(let j=0;j<2+level*13;j++){
   const y=.44+.18*sin(j*46+sign)*(.27+level*.7),z=-.28+.23*cos(j*7);
   const len=.23+.44*level+.20*sin(j*4);
   brush(panel,z-len*.53,y,z+len,y+sin(54*j+1)*.047,.006+.009*level,j%3===0?'#beb9ac':'#252326');
  }
  // If the hub has torn free, the inner wheel well and bare disc remain.
  for(let i=sign<0?0:1;i<4;i+=2){
   if(w.wheels[i]<.98)continue;
   const z=i<2?-1.235:1.22,y=.335-flatDrop(1);
   for(const [r,depth,shade] of [[.164,.79,'#303338'],[.144,.801,'#9e9991'],[.08,.812,'#575558'],[.038,.822,'#12141c']]){
    color.set(shade);
    const point=a=>[depth*sign,y+sin(a)*r,z+cos(a)*r];
    for(let j=0;j<20;j++)tri([depth*sign,y,z],point(j*Math.PI/10),point((j+1)*Math.PI/10))
   }
   const part=(p,q)=>[sign*.828,y+p,z+q];
   color.set('#922715');
   tri(part(-.056,.084),part(.09,.084),part(.08,.146));
   tri(part(-.056,.084),part(-.064,.141),part(.08,.146))
  }
  const power=sign>0?w.rear:w.front;
  if(power>.08){
   const skin=(x,y)=>dent(w,...body.end(sign,x,y,.024));
   const hand=w.left>w.right?-1:1;
   for(let j=0;j<4+power*11;j++){
    const y=.36+.104*sin(j*13+2*sign);
    const x=hand*(.54+.175*cos(j*19));
    brush(skin,x,y,x-hand*(.09+power*.38*(1+sin(j*75))),y+.06*sin(j*9),.009+.004*power,j%4?'#292829':'#c1bcae');
   }
  }
  if(power>.36){
   const deck=(x,z)=>{
    const p=body.top(x,z);
    return dent(w,p[0],p[1]+.019,p[2])
   };
   const x=w.left>w.right?-.65:.65,z=sign<0?-1.68:1.91;
   brush(deck,x,z,x*.63,z+.12,.021,'#502e30');
   brush(deck,x*.63,z+.12,x*(.65-.5*power),z+.15,.031*power,'#282327');
   brush(deck,x*.6,z+.1,x*.25,z+.14,.009,'#cdcbc0')
  }
  const glass=(u,v)=>{
   const p=sign>0?body.far(u,v):body.near(u,v);
   return dent(w,p[0],p[1]+.012,p[2]+.006*sign)
  };
  cracks(power,w.left,w.right,(x,y,u,v,h)=>brush(glass,x,y,u,v,h,'#b4c6d4'));
 }
 if(!verts.length)return null;
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));geom.setAttribute('color',new T.Float32BufferAttribute(cols,3));
 const layer=new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 layer.name='Abrasion';return layer;
}

// Only a flat tire needs a private copy of the rim/tire mesh. Apply the
// contact patch opposite gravity as it rotates and preserve the alloy rim.
function puncture(wheel,stock,drop){
 if(!drop){
  if(wheel.geometry!==stock){wheel.geometry.dispose();wheel.geometry=stock}
  return
 }
 if(wheel.geometry===stock){
  wheel.geometry=stock.clone();
  wheel.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
 }
 const source=stock.attributes.position.array,attr=wheel.geometry.attributes.position;
 const p=attr.array,cs=cos(wheel.rotation.x),sn=sin(wheel.rotation.x),limit=.335-drop;
 p.set(source);
 for(let i=0;i<p.length;i+=3){
  const y=cs*p[i+1]-sn*p[i+2];
  if(y>-.225)continue;
  const offset=max(0,-limit-y);
  p[i]+=Math.sign(p[i])*.035*ease((-.225-y)/.087);
  p[i+1]+=cs*offset;p[i+2]-=sn*offset;
 }
 attr.needsUpdate=true;
}

export function bodyDamage(car,wheels,body){
 const stock=wheels[0].geometry;
 const parts=car.children.filter(x=>['Clamshell','Trim','Glass','Lamps'].includes(x.name));
 let signature=0,layer=null;
 return (w,speed,steer,brake,dt)=>{
  // Geometry uploads happen on a new impact or repair only.
  let code=0;
  if(w){
   for(const f of [w.front,w.rear,w.left,w.right])code=code*101+Math.round(f*100);
   for(const f of w.wheels)code=code*41+(f>=.98?40:f>=.6?24+Math.floor((f-.6)*40):Math.floor(f*40));
  }
  if(signature!==code){
   signature=code;
   if(layer){layer.removeFromParent();layer.geometry.dispose();layer.material.dispose();layer=null}
   for(const obj of parts){
    const g=obj.geometry,{position,color}=g.attributes;
    const pristine=g.userData.factory??={p:position.array.slice(),c:color.array.slice()};
    const {p,c}=pristine;
    position.array.set(p);color.array.set(c);
    if(code)for(let i=0;i<p.length;i+=3){
     const x=p[i],y=p[i+1],z=p[i+2],b=side(w,x);
     const v=dent(w,x,y,z);position.array.set(v,i);
     let scorch=max(w.front*ease((-z-.8)/1.34),w.rear*ease((z-1.2)/1.05),b*ease((abs(x)-.6)/.24));
     let value=1-scorch*(.31+.27*sin(x*32+y*22+z*12)*cos(z*9+x*19));
     if(z<-2.04&&y>.14&&y<.48&&abs(x)>.46&&w.front+b*.32>(x<0?.26:.5))value*=.065;
     if(obj.name==='Lamps'&&abs(x)>.23&&brokenLight(w,x))value*=.028;
     color.array[i]*=value;color.array[i+1]*=value;color.array[i+2]*=value;
    }
    position.needsUpdate=color.needsUpdate=true;
    g.computeVertexNormals();g.computeBoundingSphere();
   }
   if(code){layer=scratches(w,body);if(layer)car.add(layer)}
  }
  for(let i=0;i<4;i++){
   const wheel=wheels[i],v=w?.wheels[i]||0,drop=flatDrop(v),sign=i%2?1:-1;
   wheel.visible=v<.98;
   wheel.position.y=.335-drop;
   wheel.scale.set(sign,1,1);
   wheel.rotation.y=(i<2?-steer*.465:0)-sign*v*v*.32;
   wheel.rotation.x=!w&&!speed?0:(wheel.rotation.x-speed*dt/(.335-drop))%(Math.PI*2);
   wheel.rotation.z=sign*v*.20;
   puncture(wheel,stock,v>=.6&&v<.98?drop:0);
  }
 };
}

// Debris stays in world space after the car moves on. The same limited set of
// particles feeds one indexed WebGL draw and the Canvas fallback.
const CAP=140, MAX_WHEELS=10;
const tireColor=0x23262d,steel=0xb2bdc9;
const rnd=Math.random;
const centered=()=>2*rnd()-1;
const tint=new Map();
function rgb(hex){
 if(!tint.has(hex))tint.set(hex,new T.Color(hex));
 return tint.get(hex)
}
function sprites(scene){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
 for(const [stop,alpha] of [[0,1],[.22,.94],[.52,.68],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
 c.fillStyle=g;c.fillRect(0,0,64,64);
 const geo=new T.BufferGeometry(),idx=[];
 for(let i=0;i<CAP;i++){const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3)}
 geo.setIndex(idx);geo.setDrawRange(0,0);
 for(const [key,n] of [['position',3],['color',4],['uv',2]])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(CAP*4*n),n).setUsage(T.DynamicDrawUsage));
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,map:new T.CanvasTexture(canvas)}));
 mesh.material.forceSinglePass=true;mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;scene.add(mesh);
 const cyl=new T.CylinderGeometry(.33,.33,.235,16);
 const col=new T.Float32BufferAttribute(new Float32Array(cyl.attributes.position.count*3),3);
 for(let j=0;j<col.count;j++){
  let cap=abs(cyl.attributes.normal.getY(j))>.85;
  const color=rgb(cap?0x70797e:tireColor);col.setXYZ(j,color.r,color.g,color.b)
 }
 cyl.setAttribute('color',col);
 const wheels=new T.InstancedMesh(cyl,new T.MeshBasicMaterial({vertexColors:true}),MAX_WHEELS);
 wheels.frustumCulled=false;wheels.count=0;wheels.visible=false;scene.add(wheels);
 return {mesh,wheels}
}
const spin=new T.Object3D();
export class WreckFX{
 constructor(scene){
  this.scene=scene;this.particles=[];this.events=[]
 }
 clear(){
  this.particles.length=0;this.events.length=0;
  if(this.draw){this.draw.mesh.visible=false;this.draw.wheels.visible=false}
 }
 advance(dt){
  const particles=this.particles;
  for(let j=particles.length-1;j>=0;j--){
   const p=particles[j];p.t+=dt;
   if(p.t>=p.life){
    const last=particles.pop();if(j<particles.length)particles[j]=last;continue
   }
   p.position.addScaledVector(p.vel,dt);
   const soft=p.kind==='smoke'||p.kind==='flame';
   if(!soft){
    const floor=p.ground+(p.kind==='wheel'?.32:.05);
    p.vel.y-=dt*11;
    if(p.position.y<floor){p.position.y=floor;p.vel.y=abs(p.vel.y)*.5;p.vel.x*=.89;p.vel.z*=.89}
   }
   p.vel.multiplyScalar(Math.exp(-dt*(soft?.81:p.kind==='wheel'?.29:1.6)));
   if(soft)p.vel.y+=dt*1.9;
  }
 }
 car(c,model,paint,dt,distance){
  const w=c.wear;if(!w)return;
  let old=this.events[c.id];
  if(!old)this.events[c.id]=old={front:0,rear:0,left:0,right:0,missing:0,impact:0,steam:0,flame:0,spark:0};
  const df=w.front-old.front,dr=w.rear-old.rear,dl=w.left-old.left,du=w.right-old.right;
  old.front=w.front;old.rear=w.rear;old.left=w.left;old.right=w.right;
  const sev=max(df,dr,dl,du),hit=(c.impact||0)>old.impact+.04||sev>.025;
  old.impact=c.impact||0;
  const missing=w.wheels.reduce((m,f,i)=>m|(f>=.98?1<<i:0),0);
  const thrown=missing&~old.missing;old.missing=missing;
  const dark=w.fire||w.engine>.6||w.temp>.65,steam=dark||w.radiator>.49||w.temp>.4;
  if(distance>100||(!hit&&!steam&&!missing&&!thrown))return;
  const spd=c.speed||0,parts=this.particles;
  const emit=(kind,x,y,z,vx,vy,vz,color,radius,life)=>{
   if(parts.length>=CAP){
    if(kind!=='wheel'&&kind!=='flame')return;
    parts.shift();
   }
   const position=new T.Vector3(x,y,z).applyQuaternion(model.quaternion).add(model.position);
   const vel=new T.Vector3(vx,vy,vz).applyQuaternion(model.quaternion);
   parts.push({kind,position,ground:model.position.y,vel,color,radius,life,t:0,seed:rnd()*6.28})
  };
  const sparks=(x,z,n)=>{
   for(let j=0;j<n;j++)emit('spark',x,.16,z,centered()*5,1+rnd()*4,-spd*.46+centered()*7,rnd()>.5?0xffb823:0xffeb9e,.017+rnd()*.02,.23+rnd()*.3);
  };
  if(hit&&sev>0&&dt>0){
   const end=max(df,dr)>max(dl,du),x=du>dl?1:-1;
   const z=end?(df>dr?-1.95:2):centered()*.45;
   const force=min(1,max(c.impact||0,sev));
   sparks(end?x*.55:x*.89,z,3+Math.round(9*force));
   for(let i=0;i<3+7*force;i++){
    const col=[paint,0x363034,steel,0x342c2b][i%4];
    emit('chip',end?centered()*.7:x*.93,.39+rnd()*.25,z,centered()*6,1+rnd()*4,-spd*.62+centered()*5,col,.02+rnd()*force*.107,.82+rnd())
   }
  }
  if(missing){
   old.spark+=dt*20;
   for(let i=0;i<4;i++)if(missing&(1<<i)){
    const sign=i%2?1:-1,axle=i<2?-1.235:1.22;
    if(thrown&(1<<i)&&dt>0)emit('wheel',.95*sign,.44,axle,sign*(2+rnd()*3),3.8+rnd()*2,-spd*.78-2,steel,.33,3.4);
    if(old.spark>=1&&abs(spd)>2)sparks(.82*sign,axle,2);
   }
   old.spark%=1
  }
  if(steam&&(!c.serviceTime||w.fire)){
   const side=w.left>w.right?-1:1;
   old.steam+=dt*(dark?9:6);
   if(w.fire&&!old.burning)old.steam+=3;
   while(old.steam>=1){
    old.steam--;
    const vx=side*(.6+rnd()*.6);
    emit('smoke',side*.53+centered()*.18,1+centered()*.12,-1.34+centered()*.21,vx,1.7+rnd()*1.2,-spd*.39+centered()*.8,dark?0x262425:0xecf4f7,.25+rnd()*.22,dark?1.3:.93);
   }
   if(w.fire){
    old.flame+=dt*31+(old.burning?0:11);old.burning=true;
    while(old.flame>=1){
     old.flame--;
     emit('flame',centered()*.52,.87+rnd()*.24,-1.31+centered()*.33,centered()*.7,1.8+rnd()*2.2,centered()*.5,rnd()<.5?0xff5110:0xffcf18,.16+rnd()*.2,.31+rnd()*.22)
    }
   }
  }
 }
 drawGL(camera){
  if(!this.draw&&!this.particles.length)return;
  const {mesh,wheels}=this.draw??=sprites(this.scene);
  const geom=mesh.geometry,{position,color,uv}=geom.attributes;
  const e=camera.matrixWorld.elements;
  let count=0,thrown=0;
  for(const p of this.particles){
   const pos=p.position;
   if(pos.distanceToSquared(camera.position)<1.12)continue;
   if(p.kind==='wheel'){
    if(thrown===MAX_WHEELS)continue;
    spin.position.copy(pos);spin.rotation.set(p.t*7,p.seed+p.t*.4,1.46+.23*sin(p.t*11),'YZX');
    spin.updateMatrix();wheels.setMatrixAt(thrown++,spin.matrix);continue
   }
   const age=p.t/p.life,cloud=p.kind==='smoke',flame=p.kind==='flame',spark=p.kind==='spark';
   const col=rgb(p.color),r=p.radius*(cloud?1+age*2.4:flame?1-age*.72:1);
   const opacity=(cloud?.52:1)*min(1,(1-age)*2.2);
   const angle=spark?p.seed:flame?.18*sin(p.seed+p.t*6):p.seed+p.t*(cloud?.4:6);
   const sn=sin(angle),cs=cos(angle);
   for(let j=0;j<4;j++){
    const x=j===1||j===2?1:-1,y=j>=2?1:-1;
    const U=x*r,V=y*r*(spark?4:flame?1.67:cloud?1:1.6),u=cs*U-sn*V,v=sn*U+cs*V;
    const t=count*4+j;
    position.setXYZ(t,pos.x+u*e[0]+v*e[4],pos.y+u*e[1]+v*e[5],pos.z+u*e[2]+v*e[6]);
    color.setXYZW(t,col.r,col.g,col.b,opacity);
    uv.setXY(t,.5+x*(cloud||flame?.5:.08),.5+y*(cloud||flame?.5:.08))
   }
   count++;
  }
  wheels.count=thrown;wheels.visible=thrown>0;
  if(thrown)wheels.instanceMatrix.needsUpdate=true;
  mesh.visible=count>0;
  if(count){
   geom.setDrawRange(0,count*6);
   position.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
  }
 }
 drawLite(ctx,project,scale){
  if(!this.particles.length)return;
  ctx.save();
  for(let p of this.particles){
   const pos=p.position;
   const [x,y,d]=project(pos.x,pos.y,pos.z);
   if(d<1.05||x< -80||x>ctx.canvas.width+80||y>ctx.canvas.height+80||y< -80)continue;
   const age=p.t/p.life,r=p.radius*scale/d,kind=p.kind;
   ctx.globalAlpha=min(1,(1-age)*2.2);
   if(kind==='smoke'||kind==='flame'){
    const cloud=kind==='smoke',s=cloud?r*(1+age*2.25):r*(1-age*.69);
    const c='#'+rgb(p.color).getHexString();
    const g=ctx.createRadialGradient(x,y,0,x,y,s);
    g.addColorStop(0,c);g.addColorStop(.42,c+'bd');g.addColorStop(1,c+'00');
    ctx.globalAlpha*=cloud?.47:1;ctx.fillStyle=g;
    ctx.fillRect(x-s,y-s,s*2,s*2);
   }else if(kind==='wheel'){
    ctx.fillStyle='#171a20';ctx.beginPath();ctx.ellipse(x,y,r*.82,r,p.t*3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#8a929a';ctx.beginPath();ctx.arc(x,y,.49*r,0,Math.PI*2);ctx.fill();
   }else{
    ctx.save();ctx.translate(x,y);ctx.rotate(p.seed+p.t*5);
    ctx.fillStyle='#'+rgb(p.color).getHexString();
    ctx.fillRect(-r*.6,-r,1.2*r,(kind==='spark'?5:2.6)*r);ctx.restore()
   }
  }
  ctx.restore();
 }
}
