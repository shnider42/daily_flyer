// World coordinates are metres. Trail station s increases downhill along -Z.
export const trails = [
 {name:'Sunpeak Pass', length:1240, width:15, grade:.255, level:'Easy', count:13, gate:5.1, gold:54, fog:0xc3e2f6},
 {name:'Ember Ridge', length:1680, width:13.4, grade:.316, level:'Intermediate', count:20, gate:4.5, gold:67, fog:0xf7cfbf},
 {name:'Aurora Bowl', length:2080, width:12, grade:.373, level:'Expert', count:27, gate:3.9, gold:79, fog:0x6082b0}
];
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const damp=(a,b,k,t)=>b+(a-b)*Math.exp(-k*t);
export const mix=(a,b,t)=>a+(b-a)*t;
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function format(sec){
 const n=Math.floor(sec*100+.00001);
 return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');
}
const {sin,cos,abs,PI}=Math;
export class Course{
 constructor(index,free=false){
  Object.assign(this,trails[index]);
  this.index=index;this.free=free;
  const random=rng(89621+index*535);
  this.gates=[];this.ramps=[];this.hazards=[];this.trees=[];
  const spacing=(this.length-119)/(this.count-1);
  for(let i=0;i<this.count;i++){
   const s=53+i*spacing;
   const x=this.center(s)+(i===0?0:((i%2?1:-1)*(.58+.42*random())*(5.7+index*.48)));
   if(!free)this.gates.push({x,s,half:this.gate});
   if(i<this.count-1&&(free||i%3===1)){
    const lip=s+spacing*.47;
    const side=free?Math.sin(i*1.82)*5:(i%2?1:-1)*2.0;
    this.ramps.push({s:lip,x:this.center(lip)+side,w:free?3.85:3.45,h:(free?2:1.55)+.3*random(),len:12});
   }
  }
  for(const sign of [-1,1]){
   for(let s=-28;s<this.length+110;s+=3+random()*6){
    const x=this.center(s)+sign*(this.width+2.4+random()*6);
    const tree={x,s,type:'pine',size:3.8+random()*6.4,radius:.76};
    this.trees.push(tree);
    this.trees.push({x:x+sign*(6+random()*16),s:s+random()*6,type:'pine',size:6+random()*11});
    this.trees.push({x:x+sign*(5+random()*19),s:s-2-random()*5,type:'pine',size:5+random()*10});
    if(s>0&&s<this.length-15)this.hazards.push(tree);
   }
  }
  for(let s=115;s<this.length-65;s+=60+random()*51-index*12){
   const side=random()>.5?1:-1;
   const x=this.center(s)+side*(this.width-.9-random()*(1.9+index*1.65));
   if([...this.gates,...this.ramps].some(o=>abs(o.s-s)<16&&abs(o.x-x)<(o.half||o.w)+2.8))continue;
   const rock=random()<.55;
   this.hazards.push({x,s,type:rock?'rock':'pine',size:rock?1.55+random():3.3+random()*2.4,radius:rock?1.36:.72});
  }
  this.hazards.sort((a,b)=>a.s-b.s);
 }
 center(s){
  const i=this.index;
  return (sin(s/(68-i*5))*(10+2*i)-sin(s/(35-i*3))*(2.95+i*.74))*clamp(s/65);
 }
 height(s){return -this.grade*s+(.74+.25*this.index)*sin(s/24)+.36*sin(s/13)+1.5*sin(s/68)}
 gradeAt(s){return (this.height(s-1)-this.height(s+1))*.5}
 bank(d,s){
  const edge=Math.max(0,abs(d)-this.width);
  return Math.min(20,edge)*(.12+.04*sin(.12*s))+.08*(1-cos(d*.32))*sin(s*.04);
 }
 y(x,s){return this.height(s)+this.bank(x-this.center(s),s)}
}
export class Run{
 constructor(course,board,event=()=>{}){
  Object.assign(this,{c:course,board,event,s:0,x:0,time:0,speed:4,peak:0,angle:0,steer:0,tuck:0,brake:0,air:0,vy:0,grab:0,land:0,powder:0,spin:0,crash:0,invuln:0,falls:0,penalty:0,hits:0,next:0,hazard:0,score:0,combo:0,comboTo:0,airTime:0,maxAir:0,grabTime:0,spinV:0,lip:0,lift:0,done:false,bestTrick:0,trace:[],held:false});
 }
 get total(){return this.time+this.penalty}
 get medal(){
  const c=this.c;
  const n=c.free?this.score/([4500,8000,12000][c.index]):(c.gold+(this.board?2:0))/this.total;
  return n>=1?'Gold':n>=(c.free?.60:.85)?'Silver':n>=(c.free?.30:.70)?'Bronze':'';
 }
 jump(v,fromRamp){
  this.air=.01+this.lift;this.lift=0;this.vy=v;this.airTime=0;this.spin=0;this.spinV=0;
  this.grabTime=0;this.event('jump',fromRamp);
 }
 fall(){
  this.crash=.001;this.falls++;this.speed*=.5;this.air=this.lift=this.vy=this.spin=this.land=this.grab=this.grabTime=0;
  this.combo=0;this.event('crash');
 }
 touchdown(){
  this.air=0;
  const halfTurns=Math.round(this.spin/PI);
  const off=abs(this.spin-halfTurns*PI);
  const impact=clamp(-this.vy/11);
  this.vy=0;this.spin=0;this.grab=0;
  this.maxAir=Math.max(this.maxAir,this.airTime);
  if(off>1.03){this.fall();return}
  const grab=this.grabTime>.16, turns=abs(halfTurns);
  this.land=impact;this.event('land',impact);
  if(turns||grab||this.airTime>1){
   this.combo=this.comboTo>this.time?Math.min(5,this.combo+1):1;
   this.comboTo=this.time+4.6;
   const points=Math.round((100*this.airTime+turns*165+(grab?175+95*this.grabTime:0))*(1+(this.combo-1)*.25)/10)*10;
   this.score+=points;this.bestTrick=Math.max(points,this.bestTrick);
   const trick=[turns?turns*180+'°':'',grab?(this.board?'Indy':'Mute grab'):''].filter(Boolean).join(' ')||'Big air';
   this.event('trick',{points,trick,combo:this.combo});
  }
 }
 step(dt,input){
  if(this.done)return;
  const c=this.c;
  const last=this.s, prevX=this.x, press=input.jump&&!this.held;
  this.held=input.jump;
  this.time+=dt;
  this.invuln=Math.max(0,this.invuln-dt);
  this.land=damp(this.land,0,7,dt);
  const dist=this.x-c.center(this.s);
  this.powder=clamp((abs(dist)-c.width+.85)/2);
  if(this.crash){
   this.crash+=dt/1.42;
   this.speed=damp(this.speed,3,2.1,dt);
   this.s+=this.speed*dt;
   this.x=damp(this.x,c.center(this.s)+clamp(dist,-c.width*.55,c.width*.55),3,dt);
   this.angle=damp(this.angle,0,4,dt);
   this.steer=this.tuck=this.brake=0;
   if(this.crash>=1){this.crash=0;this.invuln=1;this.speed=Math.max(6,this.speed)}
  }else{
   const grounded=this.air<=0;
   const braking=clamp(+input.brake||0);
   const gas=braking>.1?0:clamp(+input.tuck||0);
   this.tuck=damp(this.tuck,gas,6,dt);
   this.brake=damp(this.brake,braking,9,dt);
   const steer=clamp(input.steer||0,-1,1);
   if(grounded){
    this.steer=damp(this.steer,steer,this.board?6.8:10,dt);
    // Edge pressure controls the heading. Snowboards hold the edge longer and bleed less speed in a carve.
    const limit=(this.board?.83:.76)*(1-.28*this.tuck+.26*this.brake);
    const heading=this.steer*limit+clamp(-dist*.062,-1,1)*this.powder*.65;
    this.angle=damp(this.angle,heading,this.board?6.1:9.8,dt);
    const accel=2.1+9.8*c.gradeAt(this.s)+this.tuck*1.92;
    const drag=.0062+(this.board?.00056:0)+.0023*(1-this.tuck)+this.powder*.016;
    const carve=abs(this.angle)*this.speed*(this.board?.105:.14);
    this.speed=clamp(this.speed+dt*(accel-drag*this.speed*this.speed-carve-this.brake*14-this.powder*3.5),3,39);
   }else{
    this.steer=damp(this.steer,0,4,dt);
    this.speed=Math.min(39,this.speed+dt*.7);
   }
   this.x+=this.speed*sin(this.angle)*dt;
   this.s+=this.speed*cos(this.angle)*dt;
   const bound=c.width+3.6;
   const offset=this.x-c.center(this.s);
   if(abs(offset)>bound){
    this.x=c.center(this.s)+Math.sign(offset)*bound;
    if(grounded&&!this.invuln)this.fall();
    this.angle=-Math.sign(offset)*.33;
   }
   while(this.lip<c.ramps.length&&c.ramps[this.lip].s<last-.01)this.lip++;
   const ramp=c.ramps[this.lip];
   this.lift=0;
   if(!this.crash&&grounded){
    const onRamp=ramp&&this.s>=ramp.s-ramp.len&&abs(this.x-ramp.x)<ramp.w;
    if(onRamp)this.lift=ramp.h*clamp(1+(this.s-ramp.s)/ramp.len);
    if(onRamp&&this.s>=ramp.s){
     this.jump(4.5+.124*this.speed+(press||input.jump?1.25:0),true);
    }else if(press&&this.land<.23){
     this.jump((onRamp?5.2:3.68)+this.speed*(onRamp?.135:.03),onRamp);
    }
   }
   if(this.air>0){
    this.airTime+=dt;
    this.vy-=10.9*dt;
    this.air+=this.vy*dt;
    const old=this.spin;
    const spin=abs(steer)>.19?steer:0;
    this.spinV=damp(this.spinV,spin*(this.board?7.15:6.48),13,dt);
    this.spin+=this.spinV*dt;
    if(!spin)this.spin=damp(this.spin,Math.round(this.spin/PI)*PI,9,dt);
    if(Math.floor(abs(old)/PI)<Math.floor(abs(this.spin)/PI))this.event('spin');
    if(input.jump&&this.airTime>.13){
     if(!this.grabTime)this.event('grab');
     this.grabTime+=dt;
     this.grab=damp(this.grab,1,11,dt);
    }else this.grab=damp(this.grab,0,13,dt);
    if(this.air<=0)this.touchdown();
   }
   while(this.hazard<c.hazards.length&&c.hazards[this.hazard].s<this.s-3)this.hazard++;
   for(let i=this.hazard;i<c.hazards.length&&!this.invuln&&!this.crash;i++){
    const h=c.hazards[i];
    if(h.s>this.s+3)break;
    if(this.air<(h.type==='pine'?h.size:h.size*.49)&&((h.x-this.x)**2+(h.s-this.s)**2)<h.radius**2)this.fall();
   }
  }
  const g=c.gates[this.next];
  if(g&&this.s>=g.s){
   this.next++;
   if(!this.crash&&abs(mix(prevX,this.x,clamp((g.s-last)/(this.s-last)))-g.x)<=g.half){
    this.hits++;this.event('gate',this.hits);
   }else{this.penalty+=2;this.event('miss')}
  }
  this.peak=Math.max(this.speed,this.peak);
  if(this.time*10>=this.trace.length)this.trace.push([this.x,this.s,this.air+this.lift,this.angle,this.spin,this.steer].map(x=>+x.toFixed(2)));
  if(this.s>=c.length){
   this.done=true;this.s=c.length;
   this.event('finish');
  }
 }
}
