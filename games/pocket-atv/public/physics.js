import {moves,stunt,stuntBits} from './stunts.js'
// The quad is a sprung contact patch with independent longitudinal and lateral
// grip. In flight its heading and momentum are independent. Units: m, s, rad.
const {sin, cos, atan2, atan, hypot, abs, sign, round, min, max, PI} = Math
const TAU = PI * 2, GRAVITY = 18.5, CRASH_TIME = 2.4
const clamp = (n, lo, hi) => min(hi, max(lo,n))
const toward = (v,t,d) => v + clamp(t-v,-d,d)
const wrap = a => a - TAU * round(a / TAU)
const quiet = () => {}
const surfaces = {
  // grip, rolling resistance, engine multiplier
  dirt:  [10, .95, 1],
  grass: [8.2, 1.5, .97],
  sand:  [6.6, 2.25, .96],
  mud:   [4.2, 4, .88]
}

function slope(s, w) {
  const {x,z,yaw} = s, r=.76
  const dx = (w.height(x+r,z) - w.height(x-r,z))/(2*r)
  const dz = (w.height(x,z+r) - w.height(x,z-r))/(2*r)
  s.grade = dx*sin(yaw)-dz*cos(yaw)
  s.bank = -dx*cos(yaw)-dz*sin(yaw)
}

function grid(w,slot,gateIndex) {
  const g=w.gates[gateIndex] || w.gates[0], yaw=g.yaw || 0
  const lane=[0,-3.8,3.8][slot%3], back=5*Math.floor(slot/3) + (lane ? 1.5 : 0)
  const x=g.x+lane*cos(yaw)-back*sin(yaw)
  const z=g.z+lane*sin(yaw)+back*cos(yaw)
  const s={
    x, y:w.height(x,z), z, yaw, slot, pitch:0, roll:0, speed:0, steer:0, lean:0,
    vx:0, vy:0, vz:0, slip:0, turn:0, grade:0, bank:0, rate:0,
    boost:0, nitro:1, empty:false, compression:0, charge:0, drifting:false,
    preload:0, flickTime:0, spring:0, kick:0, crossUp:0, clutch:0,
    air:0, trick:'', pose:0, stunts:0, spin:0, startPitch:0, launched:false,
    crash:0, crashAge:0, hitYaw:0, impact:0, ragX:x, ragY:0, ragZ:z,
    ragSpin:0, ragRoll:0, flight:null, deck:null, offDeckUntil:0,
    hp:100,fire:0,boom:0,down:false,foot:null,ghost:0,service:0,delivery:0,repairWait:0,
    score:0, brakeTime:0, braking:0, safety:0, contact:0, surface:w.surface(x,z),
    aiGate:-1, aiDistance:Infinity, aiStuck:0
  }
  slope(s,w)
  s.pitch=atan(s.grade)
  s.roll=atan(s.bank)
  return s
}

export function createRider(world,slot=0) {
  return grid(world,slot,0)
}

export function respawn(s,world,gateIndex=0) {
  Object.assign(s,grid(world,s.slot,gateIndex),{score:s.score,nitro:s.nitro,safety:1.5})
}

function velocity(s) {
  s.speed=s.vx*sin(s.yaw)-s.vz*cos(s.yaw)
  s.slip=s.vx*cos(s.yaw)+s.vz*sin(s.yaw)
}

// A cracked frame cuts power. Once the tank lights, there is a short
// window to bail before the shockwave. The fire clock also runs when down.
export function damage(s,amount,emit=quiet){
  if(!s.hp||amount<=0)return
  s.hp=max(0,s.hp-Math.ceil(amount*(s.chaos?1.22:1)))
  if(s.hp===0){
    s.fire=2.8
    s.service=0
    emit('ignite','Bail out!')
  }else emit('damage','ATV '+s.hp+'%')
}

function wipeout(s,why,emit,lift=5,side=0) {
  if(s.crash) return
  const v=hypot(s.vx,s.vz)
  s.crash=CRASH_TIME
  s.crashAge=0
  s.impact=clamp(max(v,lift*1.6),5,48)
  s.hitYaw=v>2 ? atan2(s.vx,-s.vz) : s.yaw
  s.ragX=s.x; s.ragY=s.y; s.ragZ=s.z
  s.ragSide=side || (s.slip<0?-1:1)*min(5,s.impact*.24)
  s.recoverYaw=s.yaw
  s.hitPitch=wrap(s.pitch)
  s.hitRoll=wrap(s.roll)
  s.vx=s.vx*.68+s.ragSide*cos(s.yaw)
  s.vz=s.vz*.68+s.ragSide*sin(s.yaw)
  s.vy=lift
  s.air=s.spin=s.stunts=s.turn=s.rate=s.charge=s.boost=s.compression=0
  s.trick=''; s.launched=s.drifting=false
  velocity(s)
  if(why!=='Tank burst'&&why!=='Shunted'&&why!=='Mine blast'&&why!=='Blast wave')
    damage(s,why==='Hard landing'?37:why==='Held too long'?10:12+v*.55,emit)
  emit('crash',why,0)
}

export function blast(s,emit=quiet) {
  if(s.crash || s.safety>0) return
  damage(s,44,emit)
  wipeout(s,'Mine blast',emit,12,cos(s.x+s.z)>0?13:-13)
}

export function blastWave(s,force,yaw,emit=quiet,own=false){
  if(s.crash||(!own&&s.safety>0))return
  s.vx+=sin(yaw)*force
  s.vz-=cos(yaw)*force
  s.ghost=0
  wipeout(s,own?'Tank burst':'Blast wave',emit,7+force*.54,force*.52)
}

function tumble(s,w,dt) {
  const t=s.crashAge+=dt
  s.crash=max(0,CRASH_TIME-t)
  const drag=Math.exp(-dt*(s.vy===0?4:.78))
  s.vx*=drag; s.vz*=drag
  s.x=clamp(s.x+s.vx*dt,-w.limit,w.limit)
  s.z=clamp(s.z+s.vz*dt,-w.limit,w.limit)
  const h=w.height(s.x,s.z)
  s.vy-=23*dt
  s.y+=s.vy*dt
  if(s.y<h) {
    s.y=h
    s.vy=s.vy < -4 ? -.26*s.vy : 0
  }
  // A rider slides farther than the quad; the rig articulates around this point.
  const d=dt*Math.exp(-t*1.68)
  s.ragX=clamp(s.ragX+(s.impact*sin(s.hitYaw)-s.ragSide*cos(s.hitYaw)*.7)*d,-w.limit,w.limit)
  s.ragZ=clamp(s.ragZ-(s.impact*cos(s.hitYaw)+s.ragSide*sin(s.hitYaw)*.7)*d,-w.limit,w.limit)
  s.ragY=w.height(s.ragX,s.ragZ)
  const f=1-Math.pow(1-min(1,t/1.6),2.5)
  s.roll=s.hitRoll*(1-f)+sign(s.ragSide)*f*(s.impact>24?2.54:.53)*PI
  s.pitch=s.hitPitch*(1-f)-(s.impact>17?TAU*f:1.2*sin(f*PI))
  velocity(s)
  if(!s.crash) {
    if(s.human&&!s.foot) {
      // A timer can finish the slide, but only the rider can end the crash.
      s.crash=.1;s.down=true
      s.speed=s.slip=s.vx=s.vy=s.vz=0
      return
    }
    s.y=h; s.yaw=s.recoverYaw
    slope(s,w)
    s.pitch=atan(s.grade); s.roll=atan(s.bank)
    s.speed=s.slip=s.vx=s.vy=s.vz=s.steer=s.crashAge=0
    s.safety=1.35
  }
}

// The rail and the edge of the world throw two independent bodies. Their
// angular velocities, impact damping, rebound heights and skid lengths differ.
function eject(s,yaw,speed,lift,side,boundary) {
  const fx=sin(yaw), fz=-cos(yaw), rx=-fz*side, rz=fx*side
  const spread=boundary?1.95:3.65
  s.yaw=s.hitYaw=yaw
  s.deck=null
  s.launched=true
  s.crashAge=s.air=1/60
  s.crash=2*lift/GRAVITY+3
  s.impact=min(48,hypot(speed,lift))
  s.turn=s.spin=s.stunts=s.boost=s.charge=s.rate=s.compression=s.steer=s.lean=0
  s.trick=''; s.drifting=false
  s.vx=fx*speed; s.vz=fz*speed; s.vy=lift
  s.pitch=wrap(s.pitch); s.roll=wrap(s.roll)
  s.ragX=s.x+.62*rx; s.ragY=s.y+1.28; s.ragZ=s.z+.62*rz
  s.ragSpin=-.35; s.ragRoll=-side*.16
  const spin={bounces:0,rest:false}
  s.flight={
    boundary, still:0,
    quad:{...spin,spinRate:-5.2,rollRate:side*3.5},
    rider:{...spin,spinRate:7.55,rollRate:-side*4.7,
      x:s.ragX,y:s.ragY,z:s.ragZ,
      vx:fx*(speed-1.1)+rx*spread,vy:lift+2,vz:fz*(speed-1.1)+rz*spread}
  }
  velocity(s)
}

function slingshot(s,w,emit) {
  const inward=atan2(-s.x,s.z), speed=53, lift=46
  // Prefer the direct route back. If a tall bluff blocks the arc, aim a few
  // degrees to either side rather than launching straight through the rock.
  let yaw=inward, best=Infinity
  for(const delta of [0,.08,-.08,.16,-.16,.24,-.24,.34,-.34,.44,-.44]) {
    const a=inward+delta, dx=sin(a), dz=-cos(a)
    let cost=abs(delta)
    for(const o of w.obstacles || []) {
      const x=o.x-s.x, z=o.z-s.z, along=x*dx+z*dz
      if(along<0 || along>350) continue
      const clearance=abs(x*dz-z*dx)-o.r-min(12,2+along*.04)
      if(clearance>=0) continue
      const t=(along+(along>130?o.r:-o.r))/speed
      if(s.y+t*(lift-.5*GRAVITY*t)<w.height(o.x,o.z)+(o.h || 2*o.r)+2) cost+=1-clearance
    }
    if(cost<best) {best=cost; yaw=a}
    if(cost<1) break
  }
  eject(s,yaw,speed,lift,s.slip<0?-1:1,true)
  if(!s.foot)emit('launch','Out of bounds',0)
}

export function trainHit(s,car,emit=quiet) {
  if(s.crash || s.safety>0) return
  const yaw=car.yaw+(car.speed<0?PI:0)
  const side=sign((s.x-car.x)*cos(yaw)+(s.z-car.z)*sin(yaw)) || 1
  const relative=hypot(s.vx-sin(yaw)*abs(car.speed),s.vz+cos(yaw)*abs(car.speed))
  const along=clamp(abs(car.speed)*.92+6,16,43), across=clamp(9+relative*.15,10,19)
  const lift=clamp(12+relative*.27+(car.height || 4)*.4,16,28)
  eject(s,wrap(yaw+side*atan2(across,along)),hypot(along,across),lift,side,false)
  damage(s,38+min(50,relative),emit)
  emit('crash','Train strike',0)
}

function fly(p,b,w,dt,rider) {
  p.x=clamp(p.x+p.vx*dt,-w.limit,w.limit)
  p.z=clamp(p.z+p.vz*dt,-w.limit,w.limit)
  const h=w.height(p.x,p.z)
  if(!b.rest) {
    p.y+=dt*(p.vy-.5*GRAVITY*dt)
    p.vy-=GRAVITY*dt
    if(p.y>h) return
    b.bounces++
    p.vy=max(0,-p.vy*(rider?.22:.265))
    b.rest=p.vy<3.2 || b.bounces>=3
    const grip=rider?.39:.51
    p.vx*=grip; p.vz*=grip
    b.spinRate*=-.59; b.rollRate*=.67
  }
  p.y=h
  if(b.rest) {
    p.vy=0
    const friction=Math.exp(-dt*(rider?5.75:4.75))
    p.vx*=friction; p.vz*=friction
  }
}

// Damp excess separation along its own axis. This only matters when one
// projectile hits a slope much earlier than the other.
function limitSeparation(s,r,w) {
  const dx=r.x-s.x,dz=r.z-s.z,d=hypot(dx,dz)
  if(d<=13.25) return
  const nx=dx/d,nz=dz/d
  r.x-=nx*(d-13.25); r.z-=nz*(d-13.25)
  const speed=max(0,(r.vx-s.vx)*nx+(r.vz-s.vz)*nz)
  r.vx-=nx*speed; r.vz-=nz*speed
  const h=w.height(r.x,r.z)
  r.y=r.rest?h:max(h,r.y)
}

export function recover(s,w,walk=false) {
  if(!s.down)return false
  const {ragX:x,ragZ:z}=s
  if(!s.launched)s.yaw=s.recoverYaw
  remount(s,w)
  s.down=false
  s.trick='';s.stunts=s.pose=s.charge=s.turn=s.rate=s.lean=s.steer=0
  if(walk||!s.hp){
    const f=s.foot={x,y:w.height(x,z),z,yaw:s.yaw,vx:0,vy:0,vz:0,speed:0,air:0,tumble:0,dive:0,down:true}
    for(let i=0;i<120;i++){
      const d=1.4*Math.sqrt(i),a=i*2.39996323
      const px=clamp(x+sin(a)*d,1-w.limit,w.limit-1),pz=clamp(z+cos(a)*d,1-w.limit,w.limit-1)
      if(hypot(px-s.x,pz-s.z)<1.5||objects(w,px,pz)?.some(o=>hypot(o.x-px,o.z-pz)<o.r+.55))continue
      Object.assign(f,{x:px,y:w.height(px,pz),z:pz,yaw:atan2(s.x-px,pz-s.z)})
      break
    }
  }
  return true
}

function remount(s,w) {
  // A projectile can come down inside a solid prop. Search outward from its
  // resting spot for a clear patch with room for all four wheels.
  const x=s.x,z=s.z
  for(let i=0;i<1600;i++) {
    const radius=1.55*Math.sqrt(i), angle=i*2.39996323
    const px=clamp(x+radius*sin(angle),1-w.limit,w.limit-1)
    const pz=clamp(z+radius*cos(angle),1-w.limit,w.limit-1)
    if(objects(w,px,pz)?.some(o=>hypot(o.x-px,o.z-pz)<o.r+1)) continue
    s.x=px; s.z=pz; break
  }
  s.y=w.height(s.x,s.z)
  slope(s,w)
  s.pitch=atan(s.grade); s.roll=atan(s.bank)
  s.speed=s.slip=s.vx=s.vy=s.vz=s.air=s.crash=s.crashAge=0
  s.launched=false; s.flight=null; s.safety=1.5
}

function ejectionStep(s,w,dt,emit) {
  const f=s.flight, q=f.quad, r=f.rider, hits=q.bounces
  s.crashAge+=dt; s.crash=max(.1,s.crash-dt)
  fly(s,q,w,dt,false)
  fly(r,r,w,dt,true)
  limitSeparation(s,r,w)
  s.ragX=r.x; s.ragY=r.y; s.ragZ=r.z
  s.air=q.rest?0:s.crashAge
  const settle=(a,target)=>a+wrap(target-a)*min(1,dt*12)
  s.pitch=q.rest?settle(s.pitch,0):s.pitch+q.spinRate*dt
  s.roll=q.rest?settle(s.roll,sign(s.roll)*PI*.5):s.roll+q.rollRate*dt
  s.ragSpin=r.rest?settle(s.ragSpin,-PI*.5):s.ragSpin+r.spinRate*dt
  s.ragRoll=r.rest?settle(s.ragRoll,0):s.ragRoll+r.rollRate*dt
  velocity(s)
  if(!hits && q.bounces && f.boundary) emit('crash','Return to sender',0)
  if(q.rest && r.rest) f.still+=dt
  if(f.still>=.62){
    if(s.human&&!s.foot){s.down=true;s.speed=s.vx=s.vy=s.vz=0}
    else remount(s,w)
  }
}

// Load the suspension with a backward pull. Neutral is allowed briefly
// during the sweep. Measure the command before smoothing the rider's pose.
function spring(s,c,dt) {
  const lean=c.lean||0
  if(s.spring>0)return
  if(lean<-.48&&!s.air){
    s.preload=min(1,s.preload+dt*2.65*abs(lean))
    s.flickTime=.24
  }else if(s.flickTime>0){
    s.flickTime=max(0,s.flickTime-dt)
    if((lean>.48||c.flick)&&s.preload>=.14){
      s.spring=.28
      s.flickTime=0
    }else if(!s.flickTime)s.preload=0
  }
}
function releaseSpring(s,speed,up,emit) {
  const load=s.preload
  const timing=clamp(.52+s.spring*3.5,.52,1)
  const lip=clamp(up/10,0,1)
  const lift=(3+5.7*load+lip*2.8)*timing*(s.deck?1:clamp(speed/12,.30,1))
  s.spring=s.flickTime=s.preload=0
  s.kick=lift
  emit('preload',lip>.35&&load>.75&&timing>.94?'Perfect preload':'Preload',lift)
  return lift
}
function ground(s,c,w,dt,emit) {
  const av=abs(s.speed)
  const [grip,drag,power]=surfaces[s.surface] || surfaces.sand
  spring(s,c,dt)
  const throttle=clamp(Number(c.gas)||0,0,1), brake=clamp(Number(c.brake)||0,0,1)
  const clutchKick=!c.clutch&&s.clutch>.11&&throttle&&!brake?min(1,s.clutch*2):0
  s.clutch=c.clutch?min(.65,s.clutch+dt*throttle):0
  s.drifting=!!((c.drift || (c.clutch&&abs(s.steer)>.25) || (!c.classic&&throttle&&brake)) && av>5)
  s.braking=s.drifting?1:brake
  // A held trigger brakes to a stop first. Feathering the brake at a
  // standstill should hold the quad without unexpectedly backing up.
  s.brakeTime=c.analogBrake && brake>.1 && s.speed<.35 && !s.drifting?s.brakeTime+dt:0
  if(s.nitro>.21) s.empty=false
  if(c.boost && !c.clutch && s.nitro>0 && !s.empty && !c.brake) {
    if(!s.boost) emit('boost','Nitro',0)
    s.boost=.15
    s.nitro=max(0,s.nitro-dt*.46)
    if(!s.nitro) s.empty=true
  } else if(av>5) {
    s.nitro=min(1,s.nitro+dt*(s.drifting && abs(s.slip)>4 ? .18 : .024))
  }
  const yawRate=sign(s.speed)*min(av*.28, 2.08-.019*min(38,av))
  const steer= s.steer * yawRate * (s.drifting?1.25:1)
  s.turn=toward(s.turn,steer,dt*11)
  s.yaw=wrap(s.yaw+s.turn*dt)
  // Reproject momentum into the new wheel frame before applying side grip.
  velocity(s)
  s.slip*=Math.exp(-dt*grip*(s.drifting?.28:1))
  if(s.drifting) {
    s.speed=toward(s.speed,0,dt*3.2)
  } else if(c.brake) {
    const reverse=c.classic?c.reverse:!c.analogBrake||s.brakeTime>=.55
    s.speed=toward(s.speed,reverse?-9*brake:0,dt*(s.speed>0?21:9)*brake)
  } else if(!c.clutch && (c.gas || s.boost)) {
    if(clutchKick)s.speed+=clutchKick*clamp((29-s.speed)*.11,0,3.4)
    const thrust=(.48+.52*s.hp/100)*power*15.9*(1-.28*clamp(s.speed/35,0,1))
    s.speed+=(thrust*(s.boost?1:throttle)+(s.boost?18:0))*dt
  }
  if(((c.classic&&!c.reverse)||(c.analogBrake&&s.brakeTime<.55))&&av<.35&&brake>.1)s.speed=0
  else if(av>1 || c.gas || c.brake) s.speed-=dt*13*clamp(s.grade,-1,1)
  s.speed=toward(s.speed,0,dt*(drag+.0081*s.speed*s.speed+(!c.gas&&!c.brake&&!s.boost?2.4:0)))
  s.speed=clamp(s.speed,-35,49)
  s.vx=s.speed*sin(s.yaw)+s.slip*cos(s.yaw)
  s.vz=-s.speed*cos(s.yaw)+s.slip*sin(s.yaw)
  s.x+=dt*s.vx; s.z+=dt*s.vz
  const h=w.height(s.x,s.z), rise=(h-s.y)/dt
  slope(s,w)
  // Store upward momentum over convex crests, but ignore the small discontinuities
  // that would otherwise make a spring chatter on short ripples.
  // A stationary suspension bounce cannot yield the same lift as a moving quad.
  let pop=!c.action && s.charge>=.14 ? (3.7+5*s.charge)*clamp(av/12,.3,1) : 0
  s.charge=c.action ? min(1,s.charge+dt*1.75) : 0
  s.compression=max(s.preload,s.charge,toward(s.compression,0,dt*3.4))
  const up=max(s.vy-dt*GRAVITY,rise)
  const crest=av>3&&up>rise+.75
  if(s.spring>0){
    // Keep the impulse loaded on an upslope until the lip. Flick too
    // early and only a fraction of the extra lift survives.
    if(crest||rise<.6||s.spring<=dt)pop=max(pop,releaseSpring(s,av,up,emit))
    else s.spring-=dt
  }
  const wheelie=max(0,-s.lean)*clamp((av-3)/10,0,1)*(.1+.26*throttle)
  const load=s.boost?.095:brake&&s.speed>0?-.105*brake:0
  s.pitch+=(atan(s.grade)+wheelie+load-.09*s.compression-s.pitch)*min(1,dt*16)
  s.roll+=(atan(s.bank)-s.turn*s.speed*.0036-s.roll)*min(1,dt*14)
  s.vy=up
  s.y=h
  if(pop || crest) {
    s.vy=clamp(up+pop,-30,40)
    if(pop) s.pitch+=s.kick?.045:.13
    s.clutch=0
    s.y+=max(0,s.vy-rise)*dt
    s.air=dt; s.startPitch=s.pitch; s.spin=0; s.stunts=0; s.pose=0
    s.rate=0; s.trick=''; s.charge=s.compression=0; s.drifting=false
    if(pop || s.vy>3) emit('jump','',0)
  }
}

function land(s,w,emit) {
  slope(s,w)
  const pitch=atan(s.grade), roll=atan(s.bank)
  const hard=(s.speed*s.grade-s.slip*s.bank-s.vy)/Math.sqrt(1+s.grade*s.grade+s.bank*s.bank)
  const miss=abs(wrap(s.pitch-pitch))
  if(s.air>.22 && !s.safety) {
    if(miss>1.03) return wipeout(s,wrap(s.pitch-pitch)>0?'Over backwards':'Nose dive',emit)
    if(abs(wrap(s.roll-roll))>1.06 || (abs(s.slip)>12 && abs(s.slip)>.98*abs(s.speed)))
      return wipeout(s,'Caught an edge',emit)
    if(hard>29+min(8,s.kick*.76)) return wipeout(s,'Hard landing',emit,7)
    if(s.trick && s.pose>.16) return wipeout(s,'Held too long',emit)
  }
  const flips=round((s.pitch-s.startPitch)/TAU)
  const spins=round(abs(s.spin)/PI)
  const tricks=[]
  if(flips) tricks.push((abs(flips)>1?abs(flips)+'× ':'')+(flips>0?'Backflip':'Frontflip'))
  if(spins) tricks.push((spins*180)+'°')
  let pts=abs(flips)*500+spins*200
  for(const [id,title,points] of moves){
    if(s.stunts&stuntBits[id]){tricks.push(title);pts+=points}
  }
  const n=tricks.length
  if(s.air>.7) pts+=round(60*s.air)
  if(pts && !s.foot && s.air>.22 && hypot(s.vx,s.vz)>6) {
    pts=5*round(pts*(1+.24*max(0,n-1))/5)
    s.score+=pts
    s.nitro=min(1,s.nitro+pts/1050)
    emit('land',n?tricks.join(' + '):s.air.toFixed(1)+'s air',pts)
  } else if(s.air>.22) emit('land','',0)
  const drag=clamp(.03*(hard-16)+.3*(miss-.51),0,.52)
  s.vx*=1-drag; s.vz*=1-drag
  velocity(s)
  s.pitch=clamp(wrap(s.pitch),pitch-.37,pitch+.37)
  s.roll=clamp(wrap(s.roll),roll-.28,roll+.28)
  s.compression=clamp(hard/21,0,1)
  s.vy=s.speed*s.grade-s.slip*s.bank
  s.air=s.turn=s.pose=s.rate=s.spin=s.stunts=0; s.trick=''
  s.crossUp=s.kick=s.spring=s.preload=s.flickTime=0
}

function airborne(s,c,w,dt,emit) {
  s.air+=dt
  // A few frames of tolerance after losing contact keep a captured
  // flick useful on phones. No fresh charging once the wheels lift.
  if(s.air<=.11&&!s.kick&&s.preload){
    spring(s,c,dt)
    if(s.spring)s.vy=min(40,s.vy+releaseSpring(s,hypot(s.vx,s.vz),s.vy,emit))
  }else if(s.air>.11)s.preload=s.flickTime=s.spring=0
  const trick=stunt(c)||(c.action&& !s.launched ? s.lean<-.5 ? 'superman' : abs(s.steer)>.46 ? 'nac' : 'nohands' : '')
  s.crossUp=trick?0:s.steer
  if(trick!==s.trick) s.pose=0
  s.trick=trick
  if(trick) {
    s.pose+=dt
    if(s.pose>.16) s.stunts|=stuntBits[trick]
  }
  // A loose stick recenters toward the nearest upright orientation. A held
  // stick carries the rotation through; the rider has to time the release.
  const lean=trick || (s.kick&&s.air<.28) ? 0 : sign(s.lean)*max(0,abs(s.lean)-.32)/.68
  const neutral=atan2(s.vy,22+hypot(s.vx,s.vz))*.75
  const desired=lean ? -lean*6.3 : clamp(wrap(neutral-s.pitch)*4.6,-4,4)
  s.rate=toward(s.rate,desired,dt*(lean?26:32))
  s.pitch+=s.rate*dt
  const steer=trick ? 0 : s.steer
  s.turn=toward(s.turn,steer*(1.3+4.4*steer*steer),dt*19)
  s.spin+=s.turn*dt; s.yaw=wrap(s.yaw+s.turn*dt)
  s.roll+=(-steer*.49-s.roll)*dt*4
  s.vy-=dt*GRAVITY
  s.x+=dt*s.vx; s.z+=dt*s.vz; s.y+=dt*s.vy
  velocity(s)
  const h=w.height(s.x,s.z)
  if(s.y<=h) {
    s.y=h
    land(s,w,emit)
  }
}

// Populate spatial cells once per course, including objects straddling edges.
const grids=new WeakMap()
function objects(w,x,z) {
  let cells=grids.get(w)
  if(!cells) {
    cells=new Map()
    for(const o of w.obstacles || []) {
      const r=o.r+1
      for(let i=Math.floor((o.x-r)/24);i<=Math.floor((o.x+r)/24);i++)
        for(let j=Math.floor((o.z-r)/24);j<=Math.floor((o.z+r)/24);j++) {
          const key=i+128*j
          if(!cells.has(key)) cells.set(key,[])
          cells.get(key).push(o)
        }
    }
    grids.set(w,cells)
  }
  return cells.get(Math.floor(x/24)+128*Math.floor(z/24))
}

function obstacles(s,w,emit) {
  const near=objects(w,s.x,s.z)
  if(!near) return
  for(const o of near) {
    const dx=s.x-o.x, dz=s.z-o.z, r=o.r+.88
    if(dx*dx+dz*dz>=r*r || s.y>w.height(o.x,o.z)+(o.h || 2*o.r+1)) continue
    const d=hypot(dx,dz), nx=d?dx/d:1, nz=d?dz/d:0
    s.x=o.x+nx*r; s.z=o.z+nz*r
    const groundY=w.height(s.x,s.z)
    s.y=s.air?max(s.y,groundY):groundY
    const approach=-s.vx*nx-s.vz*nz
    if(approach<=0) continue
    s.vx+=1.28*approach*nx; s.vz+=1.28*approach*nz
    velocity(s)
    if(approach>6&&!s.safety&&!s.contact)damage(s,(approach-6)*1.65,emit)
    if(approach>11 && !s.safety) {
      // Stop the quad at the wall and turn it out so recovery isn't a loop.
      s.yaw=atan2(nx,-nz)
      const reason=o.type==='fir'||o.type==='tree'?'Timber!':o.type==='rock'?'Rock strike':
        o.type==='hay'?'Hay bale':o.type==='container'?'Container hit':'Hard impact'
      wipeout(s,reason,emit,6)
      s.impact=max(s.impact,approach*.82)
      return
    }
    if(approach>4 && !s.contact) emit('bump','Scrape',0)
    s.contact=.35
  }
}

// Apply only the local rider's half of an impact. When both riders are
// simulated here, the second half must see the original closing speed too.
const impacts=new WeakMap()
export function bump(s,other,chaos=false,emit=quiet) {
  const hit=impacts.get(other)
  const mirror=hit?.peer===s
  if(mirror) {
    impacts.delete(other)
    other=hit
  }
  if(!other || s===other || s.crash || s.safety>0 || other.crash || other.safety>0 ||
     s.launched || abs(s.y-other.y)>1.48) return
  const dx=s.x-other.x, dz=s.z-other.z, d2=dx*dx+dz*dz
  if(d2>=1.86*1.86) return
  if(!mirror) impacts.set(s,{x:s.x,y:s.y,z:s.z,vx:s.vx,vz:s.vz,peer:other})
  const d=Math.sqrt(d2), nx=d?dx/d:mirror?-1:1, nz=d?dz/d:0
  const approach=(other.vx-s.vx)*nx+(other.vz-s.vz)*nz
  s.x+=nx*(1.86-d)*.52; s.z+=nz*(1.86-d)*.52
  if(approach<=0 || s.contact>0) return
  s.contact=.19
  const impulse=min(chaos?26:15,approach*(chaos?.83:.52)+.8)
  s.vx+=nx*impulse; s.vz+=nz*impulse
  velocity(s)
  if(approach>6)damage(s,(approach-5)*(chaos?1.9:1.24),emit)
  if(approach>(chaos?11:24)) return wipeout(s,'Shunted',emit,chaos?9:5)
  if(approach>3.5) emit('bump','Shunt',0)
}

export function step(s,control,w,dt,emit=quiet) {
  impacts.delete(s)
  if(s.down)return
  if(s.crash||s.air||!control.analogBrake)s.brakeTime=0
  if(s.crash||s.air)s.braking=0
  if(s.crash)s.crossUp=s.kick=s.preload=s.flickTime=s.spring=s.clutch=0
  if(s.flight) return ejectionStep(s,w,dt,emit)
  if(s.crash) return tumble(s,w,dt)
  s.safety=max(0,s.safety-dt)
  s.contact=max(0,s.contact-dt)
  s.boost=max(0,s.boost-dt)
  s.steer=toward(s.steer,clamp(control.steer || 0,-1,1),dt*7.2)
  s.lean=toward(s.lean,clamp(control.lean || 0,-1,1),dt*10)
  s.surface=w.surface(s.x,s.z)
  if(s.air) airborne(s,control,w,dt,emit)
  else ground(s,control,w,dt,emit)
  if(!s.crash) {
    if(abs(s.x)>w.limit || abs(s.z)>w.limit) slingshot(s,w,emit)
    if(!s.launched) obstacles(s,w,emit)
  }
}

// Riders follow the road by sampling a look-ahead target on the current gate
// section. Each slot has a lane, a preferred pace and a different risk appetite.
export function botControl(s,w,nextGate,slot=s.slot) {
  if(w.gates.length<2) return {}
  const g=w.gates[nextGate], dx=g.x-s.x, dz=g.z-s.z
  const dist=hypot(dx,dz), v=max(0,s.speed)
  if(s.crash) return {}
  if(s.aiGate!==nextGate || dist<s.aiDistance-.5) {
    s.aiGate=nextGate; s.aiDistance=dist; s.aiStuck=0
  } else if(++s.aiStuck>60*5) {
    respawn(s,w,(nextGate+w.gates.length-1)%w.gates.length)
    return {}
  }
  if(s.air) {
    // A few riders throw tricks on the way up. The fastest commits to a full
    // rotation on the opening straight when there is room to finish it.
    const opening=s.z < -65 && s.z > -150 && abs(s.x)<10 && abs(s.yaw)<.22
    if(slot===2 && opening && s.vy+GRAVITY*s.air>11) {
      return {gas:true,lean:s.air<1?-1:0}
    }
    const style=(nextGate+3*slot)%7
    if(style<3 && s.vy>2 && s.air<.85) {
      return {gas:true,action:true,lean:style===0?-1:0,steer:style===1?.76:0}
    }
    return {gas:true,steer:0}
  }
  const pace=[30,28.5,31.3,26,29.8,28][slot%6]
  let tx=dx,tz=dz, speed=pace, offset=0
  if(w.at && Number.isFinite(g.s)) {
    const gap=w.length/w.gates.length
    // Approximate arc position from the chord, then project onto the tangent.
    let pos=g.s-clamp(dist,0,gap+10)
    for(let j=0;j<2;j++) {
      const q=w.at(pos)
      pos=clamp(pos+(s.x-q.x)*sin(q.yaw)-(s.z-q.z)*cos(q.yaw),g.s-gap-14,g.s)
    }
    const here=w.at(pos), look=clamp(6+v*.58,9,25)
    const target=w.at(pos+look), far=w.at(pos+look*1.7)
    const curve=wrap(far.yaw-here.yaw)
    const lane=[0,-2.8,2.8,.9,-4,4][slot%6]+1.1*sin(pos*.031+slot*6.7)
    offset=(s.x-here.x)*cos(here.yaw)+(s.z-here.z)*sin(here.yaw)
    if(abs(offset)<11 && pos<g.s-.25) {
      tx=target.x+lane*cos(target.yaw)-s.x
      tz=target.z+lane*sin(target.yaw)-s.z
    }
    speed-=min(14,abs(curve)*13)
    if(abs(offset)>8) speed=min(speed,19)
  }
  const angle=wrap(atan2(tx,-tz)-s.yaw)
  const steer=clamp(angle*1.75-s.turn*.09,-1,1)
  speed=min(speed,36-24*min(1,abs(angle)))
  return {steer, gas:v<speed, brake:v>speed+3, lean:0,
    boost:slot%3===2 && abs(angle)<.035 && abs(offset)<4 && speed>29 && s.nitro>.6}
}
