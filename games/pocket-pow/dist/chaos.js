// All mayhem is simulated in the same metres and 120 Hz steps as the rider.
// Randomness belongs to the run, never to the render path.
const {sin,cos,abs,min,max,hypot,atan2,PI}=Math;
const limit=(v,lo,hi)=>min(hi,max(lo,v));
const toward=(v,target,k,dt)=>target+(v-target)*Math.exp(-k*dt);
const distance=(a,b)=>hypot(a.x-b.x,a.s-b.s);
const actor=(type,x,s,radius,props)=>({type,x,s,radius,air:0,angle:0,spin:0,v:0,vx:0,vy:0,hit:false,special:true,...props});
const labels={patrol:'Ski patrol',rival:'Rival',snowcat:'Snowcat',mascot:'Penguin',sled:'Sled',ball:'Snow boulder',barricade:'Roadblock',heli:'Helicopter'};
const valid=o=>!o.hidden&&!o.hit&&!o.player&&o.type!=='crate';

export class Chaos{
 constructor(r,random){
  Object.assign(this,{random,heat:0,peak:0,nextCool:0,shots:[],bursts:[],marks:[],shake:0,
   heliDistance:Infinity,patrolDistance:Infinity,gap:Infinity,triggered:false,escaped:false,
   mount:'',ride:null,steals:0,fuel:0,ammo:5,cool:0,chain:0,chainUntil:0,bestChain:0,
   pursuit:0,evaded:0,nextPatrol:0,nextHeli:0,nextBlock:0,nextRival:4.7,
   nextAttack:5.5,scoreHits:0,repairs:0,volleyReady:false,styleUntil:0,alert:'',alertTo:0});
  // Rivals have different tempos. One cruises across the piste, another
  // cuts in front and drops powder, the third chases the leader.
  for(let i=0;i<3;i++)this.rival(r,24+i*43,i);
  for(let s=125;s<r.c.length-45;s+=183+random()*45){
   const x=r.c.center(s)+(random()-.5)*11;
   r.traffic.push(actor('crate',x,s,1.45));
  }
 }
 rival(r,s,style){
  const offset=(style===0?1:-1)*(2+this.random()*4);
  r.traffic.push(actor('rival',r.c.center(s)+offset,s,.81,{style,phase:this.random()*6.28,v:8+style*2,attack:r.time+4+this.random()*3}));
 }
 notify(r,text,duration=1.75){
  this.alert=text;this.alertTo=r.time+duration;
 }
 flash(r,kind,x,s,air=.65,life=.76){
  if(this.bursts.length<24)this.bursts.push({kind,x,s,air,life,seed:this.random()*1000,age:0});
  if(kind==='blast'||kind==='wreck'){
   const power=limit(1-hypot(x-r.x,s-r.s)/48,0,1);
   this.shake=max(this.shake,power*.8);
   if(power>.05&&r.time>=(this.soundAt||0)){r.event('blast',power);this.soundAt=r.time+.095}
  }
 }
 wanted(r,stars=1){
  const old=this.heat;
  this.heat=min(5,this.heat+stars);this.peak=max(this.peak,this.heat);
  this.nextCool=r.time+10;
  if(!old){r.event('siren');this.notify(r,'Patrol inbound')}
  else if(old<3&&this.heat>=3){r.event('siren');this.notify(r,'Air patrol inbound')}
  else if(old<5&&this.heat===5){r.event('warning');this.notify(r,'Five stars · double patrol')}
 }
 deploy(r,dt){
  const t=r.time,remaining=r.c.length-r.s;
  let n=0,heli=false,rivals=0;
  this.patrolDistance=Infinity;this.heliDistance=Infinity;
  for(const o of r.traffic){
   if(o.hidden||o.hit)continue;
   if(o.type==='patrol'){this.patrolDistance=min(this.patrolDistance,distance(o,r));n++}
   if(o.type==='heli'){this.heliDistance=distance(o,r);heli=true}
   if(o.type==='rival')rivals++;
  }
  if(this.heat){
   this.pursuit+=dt;
   if(t>this.nextCool){
    this.heat--;this.nextCool=t+3.75;
    if(!this.heat){
     this.evaded++;r.score+=750;this.notify(r,'Lost patrol  +750');r.event('escape');
    }
   }
  }
  if(r.crash||remaining<80)return;
  if(rivals<3&&t>this.nextRival){
   this.rival(r,r.s+min(remaining-12,56+this.random()*33),Math.floor(this.random()*3));this.nextRival=t+3.7;
  }
  if(this.heat&&n<(this.heat===5?2:1)&&t>=this.nextPatrol){
   const side=(n?1:-1)*(r.x<r.c.center(r.s)?-1:1);
   r.traffic.push(actor('patrol',r.x+side*13,r.s+24,1,{v:max(8,r.speed*.67),phase:this.random()*6,side,born:t}));
   this.nextPatrol=t+3.5;
  }
  if(this.heat>=3&&!heli&&this.mount!=='chopper'&&t>=this.nextHeli){
   r.traffic.push(actor('heli',r.x-14,r.s+42,1.4,{v:r.speed,air:9,attack:t+3.1,born:t}));
   this.nextHeli=t+8;
  }
  if(this.heat>=2&&t>=this.nextBlock&&remaining>146){
   const s=r.s+max(75,r.speed*3.2),x=r.c.center(s);
   if(!r.c.ramps.some(q=>abs(q.s-s)<16&&!q.side)&&s<r.c.length-30){
    const side=this.random()>.5?-1:1;
    // One open lane, always. At five stars it's a slalom.
    for(let j=0;j<(this.heat===5?2:1);j++)for(let i=0;i<3;i++){
     const dir=side*(j?-1:1);
     r.traffic.push(actor('barricade',x+dir*(i*3.7-.6),s+j*28,1.85,{dir}));
    }
    this.nextBlock=t+7.5;this.notify(r,'Barricade · jump or fire');r.event('warning',.57);
   }
  }
 }
 findRide(r){
  if(this.mount||r.crash||r.c.length-r.s<105)return null;
  let best=null,d=Infinity;
  for(const o of r.traffic){
   if(!valid(o)||o.s<r.s-5)continue;
   if(o.type==='heli'&&distance(r,o)<34)return o;
   if(o.type==='patrol'&&distance(r,o)<min(d,20)){
    d=distance(r,o);best=o;
   }
  }
  return best;
 }
 steal(r,o){
  o.hidden=true;
  const air=o.type==='heli';
  this.mount=air?'chopper':'ride';this.steals++;this.fuel=air?9:11;
  this.ride=actor(this.mount,r.x,r.s,1,{player:true,air:r.air+r.lift,angle:r.angle});
  r.traffic.push(this.ride);
  this.flash(r,'take',o.x,o.s,o.air+.6);
  this.flash(r,'take',r.x,r.s,r.air+.5);
  r.invuln=max(r.invuln,.8);r.switched=false;
  r.spin=r.flip=r.spinV=r.flipV=r.grab=r.grabTime=r.vy=0;
  r.speed=max(19,r.speed);r.charge=min(100,r.charge+35);
  r.score+=air?1250:750;
  if(air){r.air=max(1,this.ride.air);r.lift=0}
  this.wanted(r,air?2:1);r.event('hijack');
  this.notify(r,air?'Chopper! Hold jump to climb':'Snowmobile! Ram the patrol',2);
 }
 drop(r,crash=false){
  if(crash){this.chain=this.chainUntil=this.styleUntil=0;this.volleyReady=false}
  if(!this.ride)return;
  const o=this.ride;
  o.player=false;o.hit=true;o.air=r.air+r.lift+.1;o.angle=r.angle;
  o.v=r.speed*1.18*cos(r.angle);o.vx=sin(r.angle)*r.speed+(r.steer>0?6:-6);o.vy=2;
  o.owner=true;o.flying=true;o.explode=r.time+(this.mount==='chopper'?.84:.72);
  this.flash(r,'wreck',r.x,r.s,o.air);
  this.mount='';this.ride=null;this.fuel=0;
  if(crash)return;
  const h=r.air+r.lift;r.lift=0;
  r.jump(5.8,false);r.air+=h;r.angle*=.6;r.invuln=max(.35,r.invuln);
  r.event('eject');this.notify(r,'Ejected · stick the landing',1.15);
 }
 // Give a vehicle its own throttle, steering, suspension and fuel supply.
 // Snowmobiles use the same lips as the skier. Aircraft follow the slope
 // at the chosen clearance and can still clip trees and lift supports.
 drive(r,dt,input,press){
  const flying=this.mount==='chopper',o=this.ride;
  this.fuel=max(0,this.fuel-dt);
  if(this.fuel<=0||r.c.length-r.s<98){this.drop(r);return}
  const steer=limit(input.steer||0,-1,1);
  r.steer=toward(r.steer,steer,7,dt);
  r.angle=toward(r.angle,r.steer*(flying?.92:.73),flying?4.7:6.7,dt);
  r.boost=!!input.boost&&r.charge>0;
  if(r.boost)r.charge=max(0,r.charge-23*dt);
  r.brake=limit(+input.brake||0,0,1);r.tuck=limit(+input.tuck||0,0,1);
  const target=(flying?29:26)+9*r.tuck-14*r.brake+(r.boost?16:0)-r.powder*(flying?0:2);
  r.speed=toward(r.speed,target,1.7,dt);
  const last=r.s;
  r.s+=dt*r.speed*cos(r.angle);r.x+=dt*r.speed*sin(r.angle);
  if(flying){
   r.air=toward(r.air,input.jump?12:r.brake>.35?3.3:6.3,2.8,dt);r.lift=0;
  }else{
   while(r.lip<r.c.ramps.length&&r.c.ramps[r.lip].s<last)r.lip++;
   const q=r.c.ramps[r.lip],on=q&&r.s>=q.s-q.len&&abs(r.x-q.x)<q.w;
   r.lift=!r.air&&on?q.h*limit(1+(r.s-q.s)/q.len,0,1):0;
   if(!r.air&&((on&&r.s>=q.s)||press)){r.air=r.lift+.05;r.vy=on?7.9:4.5;r.lift=0}
   if(r.air){r.vy-=12*dt;r.air=max(0,r.air+r.vy*dt);if(!r.air)r.vy=0}
  }
  o.s=r.s;o.x=r.x;o.angle=r.angle;o.air=r.lift+r.air;
  if(abs(r.x-r.c.center(r.s))>r.c.limit)r.fall('Out of bounds',0,0,true);
  else if(!r.invuln)r.collide();
 }
 fire(r){
  if(this.cool>0||this.ammo<1||r.crash)return;
  this.cool=this.mount==='chopper'?.51:.32;this.ammo-=1;
  const bomb=this.mount==='chopper';
  let target=null,best=Infinity;
  for(const o of r.traffic){
   if(!valid(o)||o.s<r.s-1||o.s-r.s>(bomb?56:85))continue;
   const d=o.s-r.s,dx=abs(o.x-r.x-sin(r.angle)*d*.63);
   if(dx>7+d*.38)continue;
   const score=dx*1.7+d+(o.type==='heli'?6:0);
   if(score<best){best=score;target=o}
  }
  const angle=r.angle;
  // A clean trick loads a single spread shot. Let the rider aim the
  // two outside rockets by carving, while the centre one keeps its lock.
  if(this.volleyReady&&!bomb){
   this.volleyReady=false;
   for(const side of [-1,1]){
    const a=angle+side*.23;
    this.shots.push({kind:'rocket',target:null,x:r.x,s:r.s+.55,air:r.air+r.lift+.94,angle:a,
     vx:sin(a)*66,v:cos(a)*66+r.speed,life:.73});
   }
   this.notify(r,'Triple shot!',.78);
  }
  this.shots.push({kind:bomb?'bomb':'rocket',target,x:r.x,s:r.s+.7,air:r.air+r.lift+1.1,angle,
   vx:sin(angle)*60,v:cos(angle)*60+r.speed,life:bomb?.6:1.35});
  this.shake=max(this.shake,.19);
  if(!this.heat||r.time>=(this.noiseAt||0)){
   this.wanted(r);this.noiseAt=r.time+4;
  }
  r.event('rocket');
 }
 mark(r,o,air){
  const life=air?1.65:1.22;
  const x=r.x+sin(r.angle)*r.speed*life*.6,s=r.s+r.speed*cos(r.angle)*life;
  if(s>r.c.length-6)return;
  const mark={x,s,life,left:life,radius:air?4.4:2.7,air};
  this.marks.push(mark);
  this.shots.push({kind:'enemy',x:o.x,s:o.s,air:o.air+1.18,mark,life,
   v:(s-o.s)/life,vx:(x-o.x)/life,angle:atan2(x-o.x,s-o.s),origin:o.air+1.18});
  this.nextAttack=r.time+(air?2.65:3.6);
  r.event('warning',air?.94:.54);
 }
 // One bounded blast can start a chain when wreckage reaches another actor.
 strike(r,o,owner,side=0){
  if(!valid(o))return;
  if(o.type==='snowcat'&&!o.dented){
   o.dented=true;o.v*=.36;o.spin+=.23;this.flash(r,'blast',o.x,o.s);
   if(owner)this.notify(r,'Snowcat · hit it again',.8);
   return;
  }
  o.hit=true;o.owner=owner;o.flying=true;
  o.vy=o.type==='heli'?1:7+this.random()*4;o.air+=.08;
  o.vx=(side||Math.sign(o.x-r.x)||1)*(4+this.random()*6);
  o.v=max(r.speed+6,21)+this.random()*9;
  this.flash(r,'wreck',o.x,o.s,o.air+.5);
  if(!owner)return;
  const ceiling=this.mount||r.boost||r.switched||r.time<this.styleUntil?8:3;
  this.chain=r.time<this.chainUntil?min(this.chain+1,ceiling):1;this.chainUntil=r.time+2.6;
  this.bestChain=max(this.bestChain,this.chain);r.smashes++;this.scoreHits++;
  const police=o.type==='patrol'||o.type==='heli',points=(police?600:o.type==='snowcat'?500:250)*this.chain;
  r.score+=points;
  if(o.type!=='ball')this.wanted(r,police?2:1);
  r.event('wreck',{name:labels[o.type]||'Smash',points,chain:this.chain});
 }
 blast(r,x,s,radius,owner,height=0){
  this.flash(r,'blast',x,s,height+.65,.91);
  for(const o of r.traffic){
   if(valid(o)&&abs(o.air-height)<4.8&&hypot(o.x-x,o.s-s)<radius+o.radius)this.strike(r,o,owner,Math.sign(o.x-x));
  }
 }
 stepShots(r,dt){
  for(let i=this.shots.length-1;i>=0;i--){
   const b=this.shots[i];b.life-=dt;
   if(b.mark){
    const m=b.mark;m.left=b.life;
    b.x+=dt*b.vx;b.s+=dt*b.v;
    const u=limit(b.life/m.life,0,1);
    b.air=b.origin*u+13*u*(1-u);
    if(b.life>0)continue;
    this.blast(r,m.x,m.s,m.radius,false);
    if(!r.crash&&!r.invuln&&r.air+r.lift<.82&&distance(r,m)<m.radius){
     // Rival powder hits sap speed. A direct air strike can dismount or
     // bowl a rider over. Turbo, jumping and leaving the ring all counter it.
     if(r.boost){r.score+=225;this.notify(r,'Blast dodge  +225',1)}
     else if(m.air&&distance(r,m)<m.radius*.66)r.fall('Patrol air strike');
     else{
      r.speed*=.64;r.charge=max(0,r.charge-14);r.angle+=r.x>m.x?.23:-.23;
      this.shake=.62;r.invuln=.38;this.notify(r,'Powder hit · boost drained',1.05);
     }
    }
   }else{
    const target=b.target&&valid(b.target)?b.target:null;
    if(target){
     const dx=target.x-b.x,ds=target.s-b.s,dist=max(.001,hypot(dx,ds));
     const speed=r.speed+68;
     b.vx=speed*dx/dist;b.v=speed*ds/dist;b.angle=atan2(dx,ds);
     b.air=toward(b.air,target.air+.87,max(6,2*speed/dist),dt);
    }else b.air=max(.65,b.air-dt*(b.kind==='bomb'?17:4));
    b.x+=b.vx*dt;b.s+=b.v*dt;
    let victim=null;
    for(const o of r.traffic)if(valid(o)&&abs(o.air+.9-b.air)<2&&distance(b,o)<o.radius+.55){victim=o;break}
    if(b.life>0&&!victim)continue;
    this.blast(r,b.x,b.s,b.kind==='bomb'?8.4:5.3,true,victim?.air||0);
   }
   this.shots.splice(i,1);
  }
  for(let i=this.marks.length-1;i>=0;i--)if(this.marks[i].left<=0)this.marks.splice(i,1);
 }
 // Actors keep moving during a rider's fall. A wreck can take out one
 // more actor, but a settled object can't keep farming points.
 move(r,dt){
  const t=r.time;
  for(let i=r.traffic.length-1;i>=0;i--){
   const o=r.traffic[i];
   if(o.player)continue;
   if(o.hidden||o.s<r.s-44||o.s>r.c.length+105){r.traffic.splice(i,1);continue}
   if(o.hit){
    if(o.explode&&t>=o.explode){
     this.blast(r,o.x,o.s,6.8,true);o.hidden=true;
    }else if(o.flying&&o.air<2.75){
     for(const b of r.traffic)if(valid(b)&&abs(b.air-o.air)<2&&distance(b,o)<b.radius+.84){
      o.flying=false;this.strike(r,b,o.owner,Math.sign(b.x-o.x));break;
     }
     if(o.vy===0&&o.air===0)o.flying=false;
    }
    continue;
   }
   if(!o.special)continue;
   const dx=o.x-r.x,ds=o.s-r.s;
   if(o.type==='rival'){
    const pace=13+o.style*2+r.c.index*1.5+3*sin(.58*t+o.phase);
    o.v=toward(o.v,pace+.15*limit(17-ds,-16,25),1.6,dt);
    const chase=o.style===2&&ds>7&&ds<34;
    const want=chase?r.x+sin(t*1.9)*3:r.c.center(o.s+11)+(5+o.style)*sin(t*(.9+.13*o.style)+o.phase);
    o.vx=toward(o.vx,limit((want-o.x)*2,-9,9),5,dt);
    if(t>o.attack&&ds>9&&ds<36&&abs(dx)<14&&t>this.nextAttack&&!r.crash){
     this.mark(r,o,false);o.attack=t+5+this.random()*2;
    }
    // A driver who sees a blocked lane tries to dodge. Other vehicles
    // can still sideswipe them or get punted by their skis.
    const threat=r.traffic.find(b=>b!==o&&valid(b)&&b.s>o.s&&b.s-o.s<8&&abs(b.x-o.x)<2.35&&b.air<1.3);
    if(threat){
     o.vx+=(o.x>threat.x?1:-1)*dt*24;
     if(threat.type!=='rival'&&distance(threat,o)<threat.radius+.54){
      this.strike(r,o,false);
      if(threat.type!=='snowcat')this.strike(r,threat,false);
     }
    }
   }else if(o.type==='patrol'||o.type==='heli'){
    const heli=o.type==='heli',retire=this.heat<(heli?3:1);
    const phase=t-o.born;
    const flank=heli?6*sin(phase*1.37):o.side*(5+1.9*sin(t*1.5+o.phase));
    const ram=!heli&&this.heat>=2&&phase>2&&phase%5.8>4.15;
    const targetX=retire?o.side*40||-42:ram?0:flank;
    const ahead=retire?-26:heli?19+5*cos(t):ram?-2:10+3*sin(phase);
    o.v=toward(o.v,limit(r.speed*cos(r.angle)+(ahead-ds)*1.3,-6,43),3.7,dt);
    o.vx=toward(o.vx,limit((targetX-dx)*1.65,-13,13),5.2,dt);
    if(heli){
     o.air=toward(o.air,retire?38:5.7+1.65*sin(phase*1.56),2.4,dt);
     if(!retire&&t>o.attack&&t>this.nextAttack&&ds<41&&abs(dx)<15&&!r.crash){
      this.mark(r,o,true);o.attack=t+4.2;
     }
    }
    if(retire&&ds< -10)o.hidden=true;
   }else if(o.type==='ball'){
    o.vy-=14*dt;o.air+=dt*o.vy;
    if(o.air<=0){o.air=0;o.vy=3.5}
    o.spin=0;
    for(const b of r.traffic)if(valid(b)&&b.type!=='ball'&&b.air<2&&distance(o,b)<1.25+b.radius)this.strike(r,b,false);
   }else if(o.type==='crate'){
    o.spin=t*1.9;o.air=.18+.14*cos(4*t+o.s);
    if(!r.crash&&r.air+r.lift<2.65&&distance(o,r)<2.1){
     o.hidden=true;this.repairs++;r.gear=min(100,r.gear+32);r.charge=min(100,r.charge+46);
     this.ammo=5;r.score+=175;r.event('repair');this.notify(r,'Repair & reload  +175');
     this.flash(r,'repair',o.x,o.s,.86);
    }
    continue;
   }else continue;
   o.x+=o.vx*dt;o.s+=o.v*dt;o.angle=atan2(o.vx,o.v);
  }
 }
 avalanche(r,dt){
  if(!this.triggered&&!r.crash&&r.s>=r.c.length*.36){
   this.triggered=true;this.edge=r.s-56;this.gap=56;this.started=r.time;
   this.volley=0;this.rollAt=r.time+.35;r.event('warning');this.notify(r,'Avalanche! Outrun it',2.1);
  }
  if(!Number.isFinite(this.gap))return;
  const age=r.time-this.started;
  this.edge+=dt*(16+r.c.index+min(7,age*.6));this.gap=r.s-this.edge;
  if(r.time>=this.rollAt&&this.volley<4&&r.c.length-r.s>94){
   const side=this.volley%2?1:-1,s=r.s+58+this.random()*18;
   r.traffic.push(actor('ball',r.c.center(s)+side*16,s,1.45,{vx:-side*(7+this.random()*3),v:5.4,vy:3}));
   this.rollAt=r.time+2.27;this.volley++;
  }
  if(this.gap<=0&&r.air<3){
   this.gap=Infinity;this.flash(r,'powder',r.x,r.s,1.4,1.5);
   if(!r.crash)r.fall('Buried in powder');
  }else if(this.gap>131||age>14){
   this.gap=Infinity;this.escaped=true;r.score+=1200;r.event('escape');
   this.notify(r,'Avalanche escaped  +1,200',2.2);
  }else if(this.gap<24)this.shake=max(this.shake,.22);
 }
 before(r,dt,input){
  this.shake*=Math.exp(-6*dt);this.ammo=min(5,this.ammo+dt*.88);
  this.cool=max(0,this.cool-dt);
  for(let i=this.bursts.length-1;i>=0;i--){
   const b=this.bursts[i];b.age+=dt;if(b.age>=b.life)this.bursts.splice(i,1);
  }
  this.deploy(r,dt);this.move(r,dt);this.stepShots(r,dt);this.avalanche(r,dt);
  if(input.take&&!this.takeHeld&&!r.crash){
   const target=this.findRide(r);
   if(this.mount)this.drop(r);
   else if(target)this.steal(r,target);
   else this.notify(r,'Fire to draw patrol · get close',1.2);
  }
  this.takeHeld=!!input.take;
  if(input.fire)this.fire(r);
 }
 // Preserve the original snowcat rule. Disable it with two shots or steer clear.
 collision(r,o,dx,ds,d){
  const airborne=r.air+r.lift;
  if(o.type==='patrol'&&r.time-o.born<1)return;
  if(o.type!=='snowcat'&&(this.mount==='ride'||(r.boost&&r.speed>=17))){
   if(o.type==='mascot'||o.type==='sled'){
    o.hit=true;o.owner=true;o.flying=true;o.vx=(dx<0?1:-1)*11;
    o.v=r.speed*.85;o.vy=8;o.air=.2;r.score+=500;r.smashes++;
    this.wanted(r);this.flash(r,'powder',o.x,o.s);r.event('smash',o.type);
   }else this.strike(r,o,true,dx<0?1:-1);
   r.speed*=.88;return;
  }
  if(o.type==='rival'&&airborne<.55){
   // Low speed shoulder checks throw both racers off line.
   if(abs(r.speed-o.v)<9){
    o.vx=dx>0?-11:11;r.angle+=dx>0?.26:-.26;
    r.speed*=.87;r.invuln=.6;this.shake=.5;this.notify(r,'Shoulder check',.85);return;
   }
  }
  if(o.type!=='snowcat'&&o.type!=='ball')this.strike(r,o,false);
  r.fall(labels[o.type]||'Collision',dx/(d||1),ds/(d||1));
 }
}
