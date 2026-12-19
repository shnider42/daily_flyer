// Projected cues use the same coordinates in the WebGL and Canvas chase views.
// Heights are relative to snow. All animation follows the simulation clock.
const {cos,sin,PI,max,min,abs,sqrt,hypot}=Math;
const TAU=2*PI;
const unit=x=>max(0,min(1,x));
const phase=x=>x-Math.floor(x);
const orbit=Array.from({length:32},(_,i)=>[cos(i*TAU/32),sin(i*TAU/32)]);
const red='#ff2c32',blue='#009aff',mint='#49ffe0',navy='#082e54',white='#ffffff';

function oval(c,x,y,w,h,colour){
 if(w<=0||h<=0)return;
 c.fillStyle=colour;
 c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill();
}
function gleam(c,x,y,w,colour){
 c.fillStyle=colour;
 c.beginPath();c.moveTo(x,y-w);c.lineTo(x+w*.2,y-w*.2);c.lineTo(x+w*.72,y);
 c.lineTo(x+w*.2,y+w*.2);c.lineTo(x,y+w);c.lineTo(x-w*.2,y+w*.2);
 c.lineTo(x-w*.72,y);c.lineTo(x-w*.2,y-w*.2);c.closePath();c.fill();
}
function light(c,x,y,r,colour){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,colour);g.addColorStop(.34,colour+'a6');g.addColorStop(1,colour+'00');
 oval(c,x,y,r,r,g);
 oval(c,x,y,r*.20,r*.15,colour);oval(c,x,y,r*.105,r*.082,white);
}
export class PowFX{
 constructor(canvas){
  this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:true});
  this.wind=0;
 }
 draw(r,project,dt){
  const {width:w,height:h}=this.canvas,c=this.c;
  c.clearRect(0,0,w,h);
  const a=r.wild;
  if(!a||!w||!h)return;
  this.w=w;this.h=h;this.dim=min(w,h);this.u=max(.78,this.dim/660);
  this.project=project;this.time=r.time;this.station=r.s;
  if(!r.time)this.wind=0;
  c.save();c.lineJoin='round';c.lineCap='round';
  const ride=a.findRide?.(r);
  for(const o of r.traffic){
   if(o.hit||o.hidden||o.s-r.s>125||o.s<r.s-2)continue;
   if(o.type==='heli'||o.type==='chopper')this.beam(o,a.marks.find(m=>m.air!==false),r.c);
   else if(o.type==='patrol')this.beacons(o);
   else if(o.type==='crate')this.supply(o);
  }
  for(const m of a.marks)this.warning(m);
  if(ride&&!ride.hidden&&ride.s>r.s-1.7)this.brackets(ride);
  if(!r.crash&&(a.marks.length||ride||a.mount))this.occlude(r);
  for(const o of a.shots)this.round(o);
  // Bound overdraw when a convoy goes up at once.
  for(let i=max(0,a.bursts.length-7);i<a.bursts.length;i++)this.scatter(a.bursts[i]);
  if(a.gap<30)this.squall(unit(1-a.gap/30),dt||0);
  c.restore();
 }
 visible(p,pad){
  return p&&p.k>0&&p.x>-pad&&p.y>-pad&&p.x<this.w+pad&&p.y<this.h+pad;
 }
 // The warning ring can cross the helmet near the horizon. Knock out a
 // feathered silhouette so the rider remains legible in a crowd.
 occlude(r){
  const {c,project}=this,heli=r.wild.mount==='chopper',ride=r.wild.mount==='ride';
  const p=project(r.x,r.s,(r.air||0)+(r.lift||0)+(heli?1.19:.93));
  if(!p||p.k<=0)return;
  c.save();c.translate(p.x,p.y);c.scale(p.k*(heli?1.76:ride?.98:.67),p.k*(heli?2.32:1.16));
  const g=c.createRadialGradient(0,0,.22,0,0,1);
  g.addColorStop(0,'#000');g.addColorStop(.55,'#000000ee');g.addColorStop(1,'#00000000');
  c.globalCompositeOperation='destination-out';c.fillStyle=g;c.fillRect(-1,-1,2,2);
  c.restore();
 }
 brackets(o){
  const heli=o.type==='heli',p=this.project(o.x,o.s,(o.air||0)+(heli?1.47:1.08));
  const {c,u}=this;
  if(!this.visible(p,10*u))return;
  const k=max(11*u,p.k*(heli?1.65:1.32));
  const x=(heli?1.52:.93)*k,y=k,w=min(k*.43,10*u);
  c.beginPath();
  for(const side of [-1,1])for(const sign of [-1,1]){
   c.moveTo(p.x+(x-w)*side,p.y+y*sign);
   c.lineTo(p.x+x*side,p.y+y*sign);
   c.lineTo(p.x+x*side,p.y+(y-w)*sign);
  }
  c.globalAlpha=.9;c.strokeStyle=navy;c.lineWidth=4*u;c.stroke();
  c.strokeStyle='#ffdc34';c.lineWidth=2.3*u;c.stroke();c.globalAlpha=1;
 }
 beacons(o){
  const {c,project,u}=this;
  const a=o.angle||0,s=sin(a),k=cos(a),blink=sin(this.time*13);
  for(const side of [-1,1]){
   const p=project(o.x+side*.32*k-.99*s,o.s-.99*k-side*.32*s,(o.air||0)+1.11);
   if(!this.visible(p,u*64))continue;
   const power=.61+.39*side*blink;
   c.globalAlpha=power*unit((125+this.station-o.s)/45);
   const d=min(this.dim*.1,max(5*u,p.k*(.44+.28*power)));
   light(c,p.x,p.y,d,side===-1?red:blue);
   oval(c,p.x,p.y,d*.87,d*.03,white);
  }
  c.globalAlpha=1;
 }
 beam(o,mark,course){
  const {c,project,u}=this;
  const own=o.type==='chopper',a=o.angle||0,h=o.air||0;
  const x=o.x+2.1*sin(a),s=o.s+2.1*cos(a);
  const offset=course?.y?course.y(o.x,o.s)-course.y(x,s):0;
  const p=project(x,s,h+.4+offset);
  if(!p||p.k<=0||o.s-this.station>88)return;
  const target=!own&&mark;
  const q=target?project(mark.x,mark.s,.08):project(o.x+(own?19:5)*sin(a),o.s+(own?19:5)*cos(a),.08);
  if(q&&q.k>0&&q.k<this.h*.8&&abs(q.x)<this.w*3&&abs(p.x)<this.w*4&&abs(p.y)<this.h*4){
   const radius=min(this.dim*.25,q.k*(target?mark.radius*.82:2.3));
   const width=max(u,p.k*.057);
   const g=c.createLinearGradient(p.x,p.y,q.x,q.y);
   g.addColorStop(0,'#ffffea99');g.addColorStop(.45,'#fff9bc54');g.addColorStop(1,'#ffd96931');
   c.globalAlpha=(own?.64:1)*unit((88+this.station-o.s)/27);
   c.fillStyle=g;c.beginPath();c.moveTo(p.x-width,p.y);
   c.lineTo(q.x-radius,q.y);c.quadraticCurveTo(q.x,q.y+radius*.37,q.x+radius,q.y);
   c.lineTo(p.x+width,p.y);c.closePath();c.fill();
   oval(c,q.x,q.y,radius,radius*.21,'#fff39155');
   oval(c,q.x,q.y,radius*.8,radius*.16,'#ffffdc7a');
   c.globalAlpha=1;
  }
  if(!own&&this.visible(p,48*u))light(c,p.x,p.y,min(32*u,max(4*u,p.k*.53)),'#fff599');
 }
 supply(o){
  const {c,project,u,time}=this;
  const h=o.air||0;
  const p=project(o.x,o.s,h+1.74+.12*sin(time*4.7));
  if(!this.visible(p,52*u))return;
  const scale=min(u*16,max(u*6,p.k*.38));
  c.globalAlpha=unit((110+this.station-o.s)/38);
  c.beginPath();
  c.moveTo(p.x-scale,p.y-scale*.48);c.lineTo(p.x,p.y+scale*.15);
  c.lineTo(p.x+scale,p.y-scale*.48);
  c.strokeStyle='#004452';c.lineWidth=scale*.68;c.stroke();
  c.strokeStyle=mint;c.lineWidth=scale*.39;c.stroke();
  for(let i=0;i<5;i++){
   const t=phase(time*.82+i*.38);
   const x=p.x+(i%2?1:-1)*(.96+.15*sin(t*PI))*p.k;
   const y=p.y+(1.72-2*t)*p.k;
   gleam(c,x,y,scale*.58*sin(t*PI),i%2?white:'#03cbab');
  }
  c.globalAlpha=1;
 }
 warning(o){
  // Sample the circle on the terrain, including bank and perspective.
  // The outer edge marks the actual blast radius. The inner one counts down.
  const {project,c,u}=this,p=project(o.x,o.s,.06);
  if(!p||p.k<=0||o.s<this.station-o.radius||!this.visible(p,p.k*o.radius*1.5))return;
  const t=unit(o.left/o.life),weight=min(3.3*u,max(1.5*u,p.k*.075));
  const circle=(radius)=>{
   c.beginPath();let start=true;
   for(const [x,s] of orbit){
    const q=project(o.x+x*radius,o.s+s*radius,.07);
    if(!q||q.k<=0||q.k>this.h)return false;
    if(start)c.moveTo(q.x,q.y);else c.lineTo(q.x,q.y);
    start=false;
   }
   c.closePath();return true;
  };
  if(circle(o.radius)){
   c.fillStyle=t>.25?'#ff402535':'#ff251b50';c.fill();
   c.lineWidth=weight*1.95;c.strokeStyle='#fffdeaba';c.stroke();
   c.lineWidth=weight;c.strokeStyle='#d32a0e';c.stroke();
   if(t>.025&&circle(o.radius*t)){
    c.lineWidth=weight*.89;c.strokeStyle='#ff4614';c.stroke();
   }
  }
  const w=min(10*u,max(u*4,p.k*.36));
  c.beginPath();c.moveTo(p.x-w,p.y-w*.47);c.lineTo(p.x+w,p.y+w*.47);
  c.moveTo(p.x+w,p.y-w*.47);c.lineTo(p.x-w,p.y+w*.47);
  c.lineWidth=weight;c.strokeStyle='#c6260e';c.stroke();
 }
 round(o){
  const {c,u,project}=this,p=project(o.x,o.s,o.air);
  if(!this.visible(p,60*u)||o.s<this.station-1.2)return;
  const bomb=o.kind==='bomb',hostile=o.kind==='enemy';
  const d=min(this.dim*.053,max(4.2*u,p.k*(bomb?.54:.31)));
  const hue=hostile?'#ff3e23':'#04eaff';
  const shadow=project(o.x,o.s,.08);
  if(shadow)oval(c,shadow.x,shadow.y,d*.93,d*.19,'#00376763');
  const mark=o.mark;
  const u0=mark?unit((mark.left+.082)/mark.life):0;
  const altitude=mark?(o.origin||0)*u0+13*u0*(1-u0):o.air+(bomb?1.36:.07);
  const q=project(o.x-(o.vx||0)*.082,o.s-(o.v||0)*.082,altitude);
  if(q&&q.k>0){
   const vx=q.x-p.x,vy=q.y-p.y,l=hypot(vx,vy);
   if(l>u){
    const dx=vx/l,dy=vy/l,len=min(l,d*10),x=p.x+dx*len,y=p.y+dy*len;
    const tail=c.createLinearGradient(p.x,p.y,x,y);
    tail.addColorStop(0,hue);tail.addColorStop(1,hue+'00');
    c.fillStyle=tail;c.beginPath();c.moveTo(x,y);
    c.lineTo(p.x-dy*d,p.y+dx*d);c.lineTo(p.x+dy*d,p.y-dx*d);
    c.closePath();c.fill();
    c.beginPath();c.moveTo(p.x,p.y);c.lineTo(x,y);
    c.strokeStyle='#ffffffb0';c.lineWidth=d*.23;c.stroke();
   }
  }
  light(c,p.x,p.y,d*2,hue);
  oval(c,p.x,p.y,d*1.05,d*1.05,hostile?'#952210':navy);
  oval(c,p.x,p.y,d*.84,d*.84,hostile?'#ff5b21':'#75eaff');
  oval(c,p.x-d*.09,p.y-d*.14,d*.63,d*.63,hostile?'#ffea8b':white);
  oval(c,p.x-d*.32,p.y-d*.36,d*.25,d*.18,white);
 }
 scatter(o){
  const {c,project,u}=this,t=unit(o.age/o.life),a=o.air||0;
  if(t>=1||o.s<this.station-4)return;
  const p=project(o.x,o.s,a+.26);
  if(!p||!this.visible(p,4.5*p.k+20*u))return;
  const good=o.kind==='repair'||o.kind==='take',snow=o.kind==='powder';
  const hue=good?(o.kind==='repair'?mint:'#ffe237'):snow?'#8dd5fa':'#ff6612';
  const power=1-t,seed=(o.seed||0)*.43;
  const d=min(this.dim*.19,max(10*u,p.k*(good?1.8:3.8)));
  if(!good&&t<.59){
   c.globalAlpha=(1-t/.59)*.74;
   const size=d*(.45+1.33*t);
   light(c,p.x,p.y,size,hue);
   for(let i=0;i<7;i++){
    const angle=seed+i*.898;
    const z=size*(.3+.14*cos(angle*3));
    oval(c,p.x+cos(angle)*z,p.y+sin(angle)*z,size*.29,size*.30,snow?'#ffffffba':'#ffbe349c');
   }
  }
  // Deterministic, gravity-curved shrapnel and snow. No per-frame emitter state.
  const count=good?12:23;
  for(let i=0;i<count;i++){
   const angle=seed+i*2.39996,j=phase(seed+i*.68755);
   const travel=(good?1.35:5.6)*(.28+j*.72)*(1-power*power);
   const h=a+.15+o.age*((good?3:6.1)*(1.1-.72*j)-(good?.52:6.15)*o.age);
   if(h<0)continue;
   const q=project(o.x+cos(angle)*travel,o.s+sin(angle)*travel,h);
   if(!this.visible(q,30*u))continue;
   c.globalAlpha=unit(power*2.3)*.9;
   const size=min(u*15,max(1.5*u,q.k*(good?.18:.11)))*(.5+.56*j)*sqrt(power);
   if(good)gleam(c,q.x,q.y,size*1.7,i%3?hue:white);
   else if(i%3===0||snow){
    c.globalAlpha*=.72;
    oval(c,q.x,q.y,size*1.7,size*1.36,i%2?white:'#a1dcff');
   }else{
    const x=cos(angle)*size,y=sin(angle)*size;
    c.fillStyle=i%4===1?navy:i%4===2?hue:'#fffac5';
    c.beginPath();c.moveTo(q.x-y,q.y+x);c.lineTo(q.x+2*x,q.y+2*y);
    c.lineTo(q.x+y,q.y-x);c.lineTo(q.x-x,q.y-y);c.closePath();c.fill();
   }
  }
  c.globalAlpha=1;
 }
 squall(power,dt){
  const {w,h,c,dim}=this;
  this.wind+=min(.1,max(0,dt))*(.57+power*1.49);
  for(const side of [-1,1]){
   const edge=side===1?w:0,depth=dim*(.07+.17*power);
   const g=c.createLinearGradient(edge,0,edge-side*depth,0);
   g.addColorStop(0,'#e2f7ff');g.addColorStop(.6,'#b9ecff32');g.addColorStop(1,'#e3faff00');
   c.globalAlpha=.70*power;c.fillStyle=g;c.fillRect(min(edge,edge-side*depth),0,depth,h);
   for(let i=0;i<34;i++){
    const f=phase(this.wind*(.75+phase(i*.785))+.644*i);
    const x=edge-side*depth*(1-f)*(.2+phase(i*.241)),y=h*phase(i*.623+side*.16+.28*f);
    const d=(.0016+.012*f*f)*dim;
    c.globalAlpha=power*(.27+.62*phase(i*.382))*sin(PI*f);
    oval(c,x,y,d*1.35,d,i%5?white:'#7bc4ed');
   }
  }
  c.globalAlpha=1;
 }
}
