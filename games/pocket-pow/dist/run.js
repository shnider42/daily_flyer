import {Chaos} from './chaos.js';
import {Ragdoll} from './ragdoll.js';
import {resortClearing} from './resort.js';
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
 constructor(index,free=false,chaos=false){
  this.chaos=chaos;free=free||chaos;this.limit=51;this.pads=[];this.structures=[];
  Object.assign(this,trails[index]);
  this.index=index;this.free=free;this.goal=(chaos?[125000,175000,225000]:[4500,8000,12000])[index];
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
  for(const first of [18,this.length*.35,this.length*.653]){
   const x=this.center(first)+this.width+7,dx=this.center(first+51)-this.width-7-x;
   for(let i=-1;i<=2;i++)this.structures.push({x:x+dx*i,s:first+51*i,type:'tower',size:16,radius:.8});
  }
  for(const [s,side,size] of [[99,-1,.98],[.235*this.length,1,1.04],[.526*this.length,-1,1.18],[.824*this.length,1,1],[this.length+31,0,1.53]]){
   this.structures.push({x:this.center(s)+side*(this.width+6+5.3*size),s,type:'lodge',radius:8*size,size,yaw:-.69*side});
  }
  // Leave traversable glades on both sides. Side kickers have a clear
  // approach and an escape route. All visible tree trunks are physical.
  for(let i=0;i<this.count-1;i++){
   const sign=i%2?1:-1;
   const s=53+(i+.15)*spacing;
   if(free||i%2===0){
    const x=this.center(s)+sign*(this.width+5);
    const blocked=this.structures.some(o=>o.s>s-25-o.radius&&o.s<s+30+o.radius&&abs(o.x-x)<5.5+o.radius);
    if(!blocked&&!resortClearing(this,x,s)&&!resortClearing(this,x,s-9)){
     this.ramps.push({x,s,w:4,h:3.05,len:15,side:true});
     this.pads.push({x,s:s-17,w:3.1,len:6});
    }
   }
   if(i%3===0||chaos){
    const t=s+6;
    this.pads.push({x:this.center(t)-(i?sign*4:0),s:t,w:2.55,len:6.5});
   }
  }
  this.ramps.sort((a,b)=>a.s-b.s);
  this.pads.sort((a,b)=>a.s-b.s);
  for(const sign of [-1,1]){
   this.structures.push({x:this.center(this.length)+sign*(this.width+4.5),s:this.length,type:'pylon',size:7,radius:1.25});
   for(let lane=0;lane<3;lane++)for(let s=-20;s<this.length+80;s+=6+random()*9){
    const x=this.center(s)+sign*(this.width+2.6+lane*11+random()*7);
    const size=4+random()*(6+lane*3);
    if(resortClearing(this,x,s)||this.ramps.some(o=>abs(o.s-s-2)<24&&abs(o.x-x)<o.w+2.5))continue;
    const tree={x,s,type:'pine',size,radius:clamp(size*.06,.2,.49)+.43};
    this.trees.push(tree);this.hazards.push(tree);
   }
  }
  for(let s=115;s<this.length-65;s+=60+random()*51-index*12){
   const side=random()>.5?1:-1;
   const x=this.center(s)+side*(this.width-.9-random()*(1.9+index*1.65));
   if([...this.gates,...this.ramps,...this.pads].some(o=>abs(o.s-s)<16&&abs(o.x-x)<(o.half||o.w)+2.8))continue;
   const rock=random()<.55,size=rock?1.55+random():3.3+random()*2.4;
   this.hazards.push({x,s,type:rock?'rock':'pine',size,radius:rock?size*.53+.37:.74});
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
  return Math.min(28,edge)*(.13+.055*sin(.085*s)+.021*cos(d*.39+s*.049))+.08*(1-cos(d*.32))*sin(s*.04);
 }
 y(x,s){return this.height(s)+this.bank(x-this.center(s),s)}
}

const TAU=PI*2;
const names={pine:'Tree',rock:'Rock',tower:'Lift tower',lodge:'Lodge',pylon:'Finish post',mascot:'Penguin',sled:'Runaway sled',snowcat:'Snowcat'};
function traffic(c){
 const a=[];
 if(c.chaos)for(let i=0,s=95;s<c.length-40;s+=64+17*(i%3),i++){
  const type=['sled','mascot','snowcat','mascot','sled','snowcat'][i%6];
  const v=type==='snowcat'?-3.8:type==='sled'?9:5.2;
  const phase=i*4.19;
  a.push({type,s,x:c.center(s),angle:0,spin:0,air:0,hit:false,phase,v,
   radius:type==='sled'?1:type==='snowcat'?2.1:.7,off:0});
 }
 return a;
}
export class Run{
 constructor(course,board,event=()=>{},seed=0){
  Object.assign(this,{c:course,board,event,s:0,x:0,time:0,speed:4,peak:0,angle:0,steer:0,tuck:0,brake:0,air:0,vy:0,grab:0,land:0,powder:0,spin:0,crash:0,invuln:0,falls:0,penalty:0,hits:0,next:0,hazard:0,score:0,combo:0,comboTo:0,airTime:0,maxAir:0,grabTime:0,spinV:0,lip:0,lift:0,done:false,bestTrick:0,trace:[],held:false,
   switched:false,flip:0,flipV:0,grabStyle:'mute',gear:100,charge:40,boost:false,boostTime:0,terminal:false,reason:'',doll:null,crashTime:0,longestFall:0,traffic:traffic(course),smashes:0,near:0,passed:new Set(),switchMetres:0});
  if(course.chaos)this.wild=new Chaos(this,rng(seed+course.index*9701+382));
 }
 get total(){return this.time+this.penalty}
 get medal(){
  if(this.terminal)return '';
  const c=this.c;
  const n=c.free?this.score/c.goal:(c.gold+(this.board?2:0))/this.total;
  return n>=1?'Gold':n>=(c.free?.60:.85)?'Silver':n>=(c.free?.30:.70)?'Bronze':'';
 }
 get grabName(){return this.grabStyle==='method'?(this.board?'Method':'Japan'):this.grabStyle==='tail'?'Tail grab':this.board?'Indy':'Mute'}
 jump(v,fromRamp,quick=false){
  this.tangent=-this.speed*this.c.gradeAt(this.s);
  this.air=.01+this.lift;this.lift=0;this.vy=v;this.airTime=0;this.spin=0;this.spinV=0;
  this.grabTime=0;this.grabStyle='mute';this.quick=quick;this.pitchReady=false;
  // A switch hop is a committed half-turn. The rider still follows the
  // takeoff vector, and a poorly timed hop can meet a tree or a cliff.
  if(quick){this.speed*=.86;this.event('switch')}
  this.event('jump',fromRamp);
 }
 fall(reason='Bail',nx=0,ns=0,force=false){
  if(this.done||this.crash)return;
  const speed=this.speed;
  const hard=abs(nx*sin(this.angle)+ns*cos(this.angle));
  const severity=clamp((speed*(.79+.38*hard)+Math.max(0,-this.vy)*.66+this.air*.9)/40,.16,1);
  this.damage=force?100:Math.round(9+severity*severity*64+(hard>.78&&speed>34?30:0));
  this.gear=Math.max(0,this.gear-this.damage);
  this.reason=reason;this.terminal=force||this.gear<=0;
  this.wild?.drop(this,true);
  this.doll=new Ragdoll(this,{reason,severity,nx,ns});
  this.crashTime=2.6+severity*1.65;
  this.crash=.001;this.falls++;
  this.air=this.lift=this.vy=this.spin=this.spinV=this.flip=this.flipV=this.land=this.grab=this.grabTime=0;
  this.combo=this.comboTo=this.angle=this.steer=this.tuck=this.brake=this.boostTime=0;
  this.boost=this.switched=false;this.charge*=.4;this.event('crash',severity);
 }
 tumble(dt){
  const d=this.doll;
  d.step(dt);this.x=d.x;this.s=d.s;this.speed=d.speed;
  this.crash+=dt/this.crashTime;
  if(d.bounce>4&&this.time>(this.lastThud||0)){
   this.event('impact',clamp(d.bounce/16));this.lastThud=this.time+.24;
  }
  if(abs(this.x-this.c.center(this.s))>this.c.limit){this.terminal=true;this.reason='Out of bounds'}
  if((this.s>=this.c.length||this.crossed)&&!this.terminal){this.terminal=true;this.reason='Crashed through finish'}
  if(this.crash<1)return;
  this.longestFall=Math.max(this.longestFall,d.distance);
  if(this.terminal){this.crash=1;this.done=true;return}
  if(this.c.chaos){
   const points=Math.round(d.distance*1.8)*10;
   this.score+=points;this.event('yard',{points,distance:Math.round(d.distance)});
  }
  this.crash=0;this.invuln=1.25;this.speed=clamp(d.speed,4,12);this.doll=null;
  // A rebound can carry the rider uphill beyond an earlier ramp.
  this.lip=this.hazard=0;
 }
 touchdown(){
  this.air=0;
  const halfTurns=Math.round(this.spin/PI),flips=Math.round(this.flip/TAU);
  const off=abs(this.spin-halfTurns*PI),pitch=abs(this.flip-flips*TAU);
  this.maxAir=Math.max(this.maxAir,this.airTime);
  if(pitch>.76||off>.71||pitch+off>1.06){this.fall(pitch>.76?'Under-rotated flip':'Caught an edge');return}
  const impact=clamp(-this.vy/11);
  const fromSwitch=this.switched;
  if(abs(halfTurns)%2)this.switched=!this.switched;
  this.vy=this.spin=this.spinV=this.flip=this.flipV=this.grab=0;
  this.speed*=1-.17*off-.09*pitch;
  const grab=this.grabTime>.16, turns=abs(halfTurns);
  this.land=impact;this.event('land',impact);
  if(this.quick){this.event('stance',this.switched);return}
  if(turns||grab||flips||this.airTime>1){
   this.combo=this.comboTo>this.time?Math.min(5,this.combo+1):1;
   this.comboTo=this.time+4.6;
   const base=100*this.airTime+turns*165+abs(flips)*410+(grab?175+95*this.grabTime:0);
   const points=Math.round(base*(1+(this.combo-1)*.25)*(fromSwitch?1.35:this.switched?1.18:1)/10)*10;
   this.score+=points;this.bestTrick=Math.max(points,this.bestTrick);
   this.charge=Math.min(100,this.charge+Math.min(53,points/23));
   const trick=[turns?turns*180+'°':'',flips?(abs(flips)>1?abs(flips)+'× ':'')+(flips>0?'Frontflip':'Backflip'):'',grab?this.grabName:''].filter(Boolean).join(' ')||'Big air';
   if(this.wild&&(grab||turns||flips)){
    this.wild.styleUntil=this.time+4.6;
    this.wild.volleyReady=true;
    this.wild.ammo=Math.min(5,this.wild.ammo+1);
   }
   this.event('trick',{points,trick,combo:this.combo});
  }
 }
 moveTraffic(dt){
  for(const o of this.traffic){
   if(o.hit){
    o.x+=o.vx*dt;o.s+=o.v*dt;o.vy-=12*dt;o.air+=o.vy*dt;
    o.spin+=o.vx*dt*.51;
    if(o.air<0){
     o.air=0;o.vy=Math.max(0,-o.vy*.36-.45);o.vx*=1-3.4*dt;o.v*=1-3.4*dt;
    }
   }else if(!o.special){
    const old=o.x;
    o.s+=o.v*dt;
    const cat=o.type==='snowcat';
    o.x=this.c.center(o.s)+(cat?6:9)*sin(this.time*(cat?.53:o.type==='mascot'?1.65:.9)+o.phase);
    o.angle=Math.atan2((o.x-old)/dt,o.v);
   }
  }
 }
 collide(){
  const c=this.c;
  const circle=(o,radius,top,mobile=false)=>{
   const dx=this.x-o.x,ds=this.s-o.s;
   if(abs(ds)>radius+1.7||abs(dx)>radius+1.7||this.air+this.lift>top)return;
   const d=Math.hypot(dx,ds);
   if(d<radius){
    if(mobile)this.wild.collision(this,o,dx,ds,d);
    else this.fall(names[o.type],dx/(d||1),ds/(d||1));
   }else if(ds>=0&&d<radius+.95&&!this.passed.has(o)&&this.speed>13){
    this.passed.add(o);this.near++;this.charge=Math.min(100,this.charge+12);
    this.score+=125;this.event('near');
   }
  };
  while(this.hazard<c.hazards.length&&c.hazards[this.hazard].s<this.s-5)this.hazard++;
  for(let i=this.hazard;i<c.hazards.length&&!this.crash;i++){
   const h=c.hazards[i];
   if(h.s>this.s+5)break;
   circle(h,h.radius,h.type==='rock'?h.size*.54:h.size);
  }
  for(const h of c.structures){
   if(this.crash||abs(this.s-h.s)>13)continue;
   if(h.type!=='lodge'){circle(h,h.radius+.37,h.size);continue}
   const dx=this.x-h.x,ds=this.s-h.s,co=cos(h.yaw),si=sin(h.yaw);
   const x=dx*co+ds*si,z=dx*si-ds*co;
   const a=5.1*h.size+.31-abs(x),b=(z>0?5.1:3.8)*h.size+.31-abs(z);
   if(a>0&&b>0&&this.air<7*h.size){
    const nx=a<b?Math.sign(x):0,nz=a<b?0:Math.sign(z);
    this.fall('Lodge',nx*co+nz*si,nx*si-nz*co);
   }
  }
  for(const o of this.traffic){
   if(o.hit||o.player||o.hidden||this.crash||this.invuln||o.type==='crate'||o.type==='heli')continue;
   if(o.type==='barricade'&&abs(this.s-o.s)>.81)continue;
   circle(o,o.radius+.35,o.type==='snowcat'?3.1:o.type==='ball'?o.air+2.48:o.type==='barricade'?.79:1.6,true);
  }
 }
 aerial(dt,input,steer,slope){
  this.airTime+=dt;
  // Integrate the takeoff tangent in world space relative to the changing snow height.
  this.vy-=10.9*dt;
  this.air+=(this.vy+this.tangent)*dt-slope;
  const old=this.spin;
  if(this.quick){
   const u=clamp(this.airTime/.57);
   this.spin=PI*u*u*(3-2*u);this.spinV=PI*6*u*(1-u)/.57;
  }else{
   const spin=abs(steer)>.19?steer:0;
   this.spinV=damp(this.spinV,spin*(this.board?7.15:6.48),spin?13:21,dt);
   this.spin+=this.spinV*dt;
   // Edge correction helps a close landing only. Releasing at 90° still hurts.
   const goal=Math.round(this.spin/PI)*PI;
   if(!spin&&abs(this.spin-goal)<.53)this.spin=damp(this.spin,goal,6,dt);
   const tilt=(input.tuck||0)-(input.brake||0);
   if(abs(tilt)<.16)this.pitchReady=true;
   const flip=this.pitchReady&&abs(tilt)>.2?tilt:0;
   this.flipV=damp(this.flipV,flip*7.6,flip?12:20,dt);
   this.flip+=this.flipV*dt;
   const vertical=Math.round(this.flip/TAU)*TAU;
   if(!flip&&abs(this.flip-vertical)<.57)this.flip=damp(this.flip,vertical,7,dt);
   if(input.jump&&this.airTime>.13){
    if(!this.grabTime){
     this.grabStyle=steer<-.3?'method':steer>.3?'tail':'mute';this.event('grab');
    }
    this.grabTime+=dt;
    this.grab=damp(this.grab,1,11,dt);
   }else this.grab=damp(this.grab,0,13,dt);
  }
  if(Math.floor(abs(old)/PI)<Math.floor(abs(this.spin)/PI))this.event('spin');
  if(this.air<=0)this.touchdown();
 }
 ride(dt,input,press,swap){
  const c=this.c,grounded=this.air<=0;
  const braking=clamp(+input.brake||0);
  const gas=braking>.1?0:clamp(+input.tuck||0);
  const steer=clamp(input.steer||0,-1,1);
  const x=this.x,s=this.s;
  this.tuck=damp(this.tuck,grounded?gas:0,6,dt);
  this.brake=damp(this.brake,grounded?braking:0,9,dt);
  this.boostTime=Math.max(0,this.boostTime-dt);
  const turbo=input.boost&&this.charge>0&&!braking;
  if(turbo)this.charge=Math.max(0,this.charge-dt*27);
  if(turbo&&!this.boost)this.event('boost');
  this.boost=!!turbo||this.boostTime>0;
  if(grounded){
   this.steer=damp(this.steer,steer,this.board?6.8:10,dt);
   const limit=(this.board?.89:.82)*(1-.25*this.tuck+.26*this.brake)*(this.switched?.92:1);
   this.angle=damp(this.angle,this.steer*limit,this.board?6.1:9.8,dt);
   const accel=2.1+9.8*c.gradeAt(s)+this.tuck*1.92+(this.boost?13:0);
   const drag=.0062+(this.board?.00056:0)+.0023*(1-this.tuck)+this.powder*.005+(this.switched?.001:0);
   const carve=abs(this.angle)*this.speed*(this.board?.105:.14);
   this.speed=clamp(this.speed+dt*(accel-drag*this.speed*this.speed-carve-this.brake*14-this.powder*1.3),3,48);
   if(this.switched)this.switchMetres+=this.speed*dt;
  }else{
   this.steer=damp(this.steer,0,4,dt);
   this.speed=Math.min(48,this.speed+dt*(this.boost?4:.7));
  }
  this.x+=this.speed*sin(this.angle)*dt;this.s+=this.speed*cos(this.angle)*dt;
  if(abs(this.x-c.center(this.s))>c.limit){this.fall('Out of bounds',0,0,true);return}
  while(this.lip<c.ramps.length&&c.ramps[this.lip].s<s-.001)this.lip++;
  if(grounded){
   for(const p of c.pads)if(this.s>=p.s-p.len&&this.s<=p.s&&abs(this.x-p.x)<p.w&&!this.passed.has(p)){
    this.passed.add(p);this.charge=Math.min(100,this.charge+27);this.boostTime=1.02;this.boost=true;this.event('pad');
   }
   const ramp=c.ramps[this.lip];
   const onRamp=ramp&&this.s>=ramp.s-ramp.len&&abs(this.x-ramp.x)<ramp.w;
   const oldLift=this.lift;
   this.lift=onRamp?ramp.h*clamp(1+(this.s-ramp.s)/ramp.len):0;
   if(onRamp&&this.s>=ramp.s){
    this.jump(4.7+.129*this.speed+(input.jump?1.25:0),true);
   }else if(swap&&this.land<.28)this.jump(4.5,false,true);
   else if(press&&this.land<.25)this.jump((onRamp?5.2:3.95)+this.speed*(onRamp?.135:.033),!!onRamp);
   else if(!onRamp&&oldLift>.27){this.lift=oldLift;this.jump(1,false)}
   if(this.air){
    const dx=sin(this.angle),ds=cos(this.angle);
    this.tangent=(c.y(this.x+dx,this.s+ds)-c.y(this.x,this.s))*this.speed;
    this.pitchReady=gas<.16&&braking<.16;
   }
  }
  if(this.air>0)this.aerial(dt,input,steer,c.y(this.x,this.s)-c.y(x,s));
  if(!this.invuln&&!this.crash)this.collide();
 }
 step(dt,input){
  if(this.done)return;
  const c=this.c;
  const last=this.s,prevX=this.x,press=input.jump&&!this.held,swap=input.swap&&!this.swapHeld;
  const bail=input.bail&&!this.bailHeld;
  this.held=input.jump;this.swapHeld=input.swap;this.bailHeld=input.bail;
  this.time+=dt;
  this.invuln=Math.max(0,this.invuln-dt);
  this.land=damp(this.land,0,7,dt);
  this.powder=clamp((abs(this.x-c.center(this.s))-c.width+.85)/2);
  this.moveTraffic(dt);
  if(bail&&!this.crash)this.fall();
  this.wild?.before(this,dt,input);
  if(this.crash)this.tumble(dt);
  else if(this.wild?.mount)this.wild.drive(this,dt,input,press);
  else this.ride(dt,input,press,swap);
  const g=c.gates[this.next];
  if(g&&this.s>=g.s){
   this.next++;
   if(!this.crash&&abs(mix(prevX,this.x,clamp((g.s-last)/(this.s-last||1)))-g.x)<=g.half){
    this.hits++;this.event('gate',this.hits);
   }else{this.penalty+=2;this.event('miss')}
  }
  if(!this.crash)this.peak=Math.max(this.speed,this.peak);
  if(!c.free&&this.time*10>=this.trace.length)this.trace.push([this.x,this.s,this.air+this.lift,this.angle,this.spin,this.steer,this.flip,+this.switched,+!!this.crash].map(x=>+x.toFixed(2)));
  if(!this.crash&&this.s>=c.length){
   this.crossed=true;
   // Judge the arch on crossing. A last-second aerial only counts after
   // touchdown, including a failed landing beyond the line.
   if(last<c.length&&abs(this.x-c.center(c.length))>c.width+4.5)this.fall('Missed the arch',0,0,true);
   else if(!this.air){this.done=true;if(last<c.length)this.s=c.length}
  }
  if(this.crash&&this.s>=c.length)this.crossed=true;
  if(this.done)this.event('finish');
 }
}
