// Distances in yards. Ball flight and roll share one fixed-step clock.
export const clubs = ['DR','3W','5W','4I','5I','6I','7I','8I','9I','PW','GW','SW','LW','PT']
export const names = ['Driver','3 Wood','5 Wood','4 Iron','5 Iron','6 Iron','7 Iron','8 Iron','9 Iron','Pitching wedge','Gap wedge','Sand wedge','Lob wedge','Putter']
const carries = [295,260,237,217,204,190,177,163,150,136,117,99,79,18]
const launch = [11,13.5,15,16,18,20,22,24.5,27,30,33,36,41,0]
const rpm = [2450,3100,3800,4200,4900,5550,6450,7350,8300,9000,9800,10050,10100,0]
const rad = Math.PI/180, dt = 1/90, gravity = 10.72
// A yard of putter pace is the work to roll one yard on a level normal green.
// The same rolling resistance and slope acceleration drive the caddie and ball.
const resistance={green:.375,fringe:1.4,fairway:1.95,tee:1.85,sand:14,rough:5.3}
const rollGravity=8.3
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
export const dist=(a,b)=>Math.hypot(b.x-a.x,b.d-a.d)
export const heading=(a,b)=>Math.atan2(b.x-a.x,b.d-a.d)
export const origin={x:0,d:0}
export function slope(h,x,d) {
  return {x:(h.height(x+.12,d)-h.height(x-.12,d))/.24,d:(h.height(x,d+.12)-h.height(x,d-.12))/.24}
}
function slopeScale(lie,drag,g){
  // Reserve stopping force on steep downhill putts even on the firm preset.
  return lie==='green'?Math.min(rollGravity,.72*drag/(Math.hypot(g.x,g.d)||1e-9)):rollGravity
}
export function puttPace(h,from,target,firm=1){
  // Sample the intended line so even a short strip of collar affects pace.
  // Players still have to read lateral break and aim above the hole.
  const n=dist(from,target),steps=clamp(Math.ceil(n*12),1,480)
  const dx=(target.x-from.x)/steps,dd=(target.d-from.d)/steps
  let work=0
  for(let i=0;i<steps;i++){
    const x=from.x+(i+.5)*dx,d=from.d+(i+.5)*dd
    const l=h.lie(x,d),drag=(resistance[l]??resistance.green)*firm,g=slope(h,x,d)
    work+=n/steps*drag+slopeScale(l,drag,g)*(g.x*dx+g.d*dd)
  }
  return Math.max(.03,work/resistance.green+.18)
}
export function modes(club) {
  return club===13?['Putt']:club>=9?['Full','Pitch','Chip','Flop','Punch']:club>2?['Full','Punch','Chip']:['Full','Punch']
}
export function maxDistance({club:c,pro:p,lie,mode,puttMax=18}){
  if(c===13)return puttMax
  const lieFactor=lie==='sand'?(c>=10?.78:c>=7?.58:.36):lie==='rough'?(c>=8?.93:c>=3?.86:.75):1
  return carries[c]*(1+(p.power-88)*(c<4?.0044:.003))*lieFactor*({Pitch:.56,Chip:.24,Flop:.43,Punch:.78}[mode]||1)*(c===0&&lie!=='tee'?.88:1)
}
function dynamics(c,mode){
  if(mode==='Punch')return [Math.max(7,launch[c]*.55),rpm[c]*.5]
  if(mode==='Chip')return [launch[c]*.58,rpm[c]*.45]
  if(mode==='Pitch')return [launch[c]+4,rpm[c]*.78]
  if(mode==='Flop')return [launch[c]+15,rpm[c]*.89]
  return [launch[c],rpm[c]]
}
function liftRate(revs) {return .125*Math.pow(revs/2500,.62)}
// Invert the still-air differential model so the yardages on the bag are useful.
function speedFor(carry,angle,spin){
  let low=0, high=115
  const lift=liftRate(spin),step=.025
  for(let i=0;i<14;i++){
    let v=(low+high)/2, vz=v*Math.cos(angle),vy=v*Math.sin(angle),z=0,y=0
    for(let t=0;t<16;t+=step){
      const drag=.00272*Math.hypot(vz,vy),l=lift/(1+t*.105)
      const az=-drag*vz-l*vy,ay=-gravity-drag*vy+l*vz
      let dy=(vy+ay*step*.5)*step,dz=(vz+az*step*.5)*step
      if(y+dy<=0){z+=dz*(-y/dy);break}
      z+=dz;y+=dy;vz+=az*step;vy+=ay*step
    }
    if(z<carry)low=v;else high=v
  }
  return (low+high)/2
}
// shape -1 draw to +1 fade. spin positive for check, negative for run.
export function simulate(h,s,trees=[]){
  const {club,pro,mode,lie,from,aim,power,spin,shape,left,wind,miss=0,firm=1}=s
  const putt=club===13, max=maxDistance(s)
  const fraction=clamp(power,.012,1.06), bad=Math.abs(miss)
  const stroke=max*fraction*(1-bad*(putt?.07:.14))
  const [loft,r]=dynamics(club,mode)
  const potential=pro.spin/90*(lie==='rough'?.61:1)
  const baseRpm=r*Math.sqrt(fraction)
  const revs=baseRpm*(1+spin*.32*potential)*(1-bad*.22)*(lie==='rough'?.72:1)
  const theta=putt?0:(loft+spin*2.6+(lie==='sand'?4:0))*rad
  const speed=putt?Math.sqrt(2*resistance.green*stroke):speedFor(stroke,rad*(loft+spin*(club<3?2:1.35)),baseRpm*(1+spin*.215*potential)*(lie==='rough'?.72:1))
  const bend=putt?0:shape*(left?-1:1)*potential+miss*.65
  const error=miss*rad*(putt?1.7*(125-pro.putting)/30:4.6*(135-pro.accuracy)/44)
  const angle=aim+error-bend*Math.min(.029,stroke*.00043)
  const cos=Math.cos(angle),sin=Math.sin(angle),v=speed*Math.cos(theta)
  let x=from.x,d=from.d,y=h.height(x,d),vx=v*sin,vd=v*cos,vy=speed*Math.sin(theta)
  const start=y, path=[],lift=liftRate(revs),wx=wind.x*.489,wd=wind.d*.489
  let rolling=putt,carry=0,apex=0,bounces=0,lieNow=lie,cup=false,hitTree=false,hazard=false,land=0
  const impacts=[]
  let rollStart=putt?0:null
  let lastSafe={...from}, rollDist=0
  const save=t=>path.push({x,d,y,t})
  save(0)
  for(let i=1;i<=3600;i++){
    const t=i*dt, oldX=x,oldD=d,oldY=y
    if(!rolling){
      const rx=vx-wx,rd=vd-wd,drag=.00272*Math.hypot(rx,rd,vy), l=lift/(1+t*.105)*(bounces?.1:1)
      const side=.036*bend*Math.hypot(rx,rd)
      const ax=-drag*rx-l*vy*sin+side*cos,ad=-drag*rd-l*vy*cos-side*sin,ay=-gravity-drag*vy+l*(rx*sin+rd*cos)
      x+=dt*(vx+ax*dt*.5);d+=dt*(vd+ad*dt*.5);y+=dt*(vy+ay*dt*.5)
      vx+=dt*ax;vd+=dt*ad;vy+=dt*ay;apex=Math.max(y-start,apex)
    }else{
      const speed0=Math.hypot(vx,vd)
      if(speed0<.03)break
      const g=slope(h,x,d), drag=(resistance[lieNow]??3)*firm
      const accel=slopeScale(lieNow,drag,g)
      const ux=vx-accel*g.x*dt, ud=vd-accel*g.d*dt
      const k=Math.max(0,1-drag*dt/(Math.hypot(ux,ud)||1e-9))
      // Midpoint integration preserves the power meter distance even at low speed.
      x+=dt*(vx+k*ux)*.5;d+=dt*(vd+k*ud)*.5
      vx=k*ux;vd=k*ud
      rollDist+=Math.hypot(x-oldX,d-oldD)
    }
    const ground=h.height(x,d),surface=h.lie(x,d)
    if(!hitTree&&y-ground<24)for(const tr of trees){
      if(Math.abs(tr.d-d)>tr.r+1||Math.abs(tr.x-x)>tr.r+1)continue
      const dx=x-oldX,dd=d-oldD
      const u=clamp(((tr.x-oldX)*dx+(tr.d-oldD)*dd)/(dx*dx+dd*dd||1),0,1)
      const ht=oldY+(y-oldY)*u-h.height(tr.x,tr.d)
      if(ht<tr.h&&Math.hypot(tr.x-oldX-u*dx,tr.d-oldD-u*dd)<(ht>tr.h*.52?tr.r:.24)){
        impacts.push({t,lie:'tree',speed:Math.hypot(vx,vd)})
        hitTree=true;vx*=-.12;vd*=-.12;vy=Math.min(vy,0);break
      }
    }
    if(rolling||y<=ground){
      if(surface!=='ob'&&(!rolling||((surface==='sand'||surface==='water')&&surface!==lieNow))){
        impacts.push({t,lie:surface,speed:Math.max(0,rolling?(oldY-ground)/dt:-vy)})
      }
      y=ground;lieNow=surface
      if(!rolling&&!bounces){carry=dist(from,{x,d});land=t}
      if(surface==='water'||surface==='ob'){hazard=surface;save(t);break}
      if(h.ci!==-1&&Math.abs(d-h.pin.d)<1&&Math.abs(x-h.pin.x)<1){
        const dx=x-oldX,dd=d-oldD,u=clamp(((h.pin.x-oldX)*dx+(h.pin.d-oldD)*dd)/(dx*dx+dd*dd||1),0,1)
        const offset=Math.hypot(oldX+dx*u-h.pin.x,oldD+dd*u-h.pin.d)
        const mag=Math.hypot(vx,vd)
        // A putt with more than about six yards of energy left can skip the cup.
        if(offset<(.09+(s.assist?.045:0))&&mag<2.05-offset*7&&(rolling||oldY-ground<.05)){
          x=h.pin.x;d=h.pin.d;y=h.height(x,d);cup=true;save(t);break
        }
      }
      if(!rolling){
        const green=surface==='green'||surface==='fringe',sand=surface==='sand'
        const check=clamp((revs-2000)/9000,0,1.25)
        const coeff=sand?.11:surface==='rough'?.21:green?.34:.37
        const retain=Math.max(.035,coeff-.17*check)*(1-.19*spin)/Math.sqrt(firm)
        const g=slope(h,x,d), normalKick=Math.abs(vy)*.72
        vx=vx*retain-g.x*normalKick;vd=vd*retain-g.d*normalKick
        vy=Math.abs(vy)*(sand?.025:surface==='rough'?.063:.145-.06*check)/firm
        if(green&&!bounces&&spin>.1){
          const kick=spin*check*6.8
          vx-=sin*kick;vd-=cos*kick
        }
        if(++bounces>=3||vy<.85||sand){rolling=true;rollStart=t;vy=0}
      }
    }
    if(i%2===0||y===ground)save(t)
  }
  const end={x,d},total=dist(from,end)
  // Walk back to a dry, playable shelf without moving closer to the cup.
  if(hazard==='water'){
    for(let i=path.length-1;i>=0;i--){
      const p=path[i],l=h.lie(p.x,p.d)
      if(l==='water'||l==='ob'||dist(end,p)<3||dist(p,h.pin)<dist(end,h.pin))continue
      const sl=slope(h,p.x,p.d)
      if(Math.hypot(sl.x,sl.d)>.18)continue
      lastSafe={x:p.x,d:p.d};break
    }
  }
  return {path,end,cup,lie:lieNow,carry,total,apex,land,bounces,impacts,rollStart,hitTree,hazard,drop:hazard==='water'?lastSafe:from,
    speed:speed/.489,spin:Math.round(revs),duration:path.at(-1).t,launch:theta/rad,rollDist}
}
export function sample(path,t){
  let lo=0,hi=path.length-1
  if(t>=path[hi].t)return path[hi]
  while(hi-lo>1){const m=(lo+hi)>>1;if(path[m].t<t)lo=m;else hi=m}
  const a=path[lo],b=path[hi],f=clamp((t-a.t)/(b.t-a.t||1),0,1)
  return {x:a.x+(b.x-a.x)*f,d:a.d+(b.d-a.d)*f,y:a.y+(b.y-a.y)*f}
}
