// The player owns both bodies. Leaving the seat never transfers the rider's
// momentum back into the vehicle. A wreck can coast into another rider.
import {damage,blastWave,respawn,recover} from './physics.js'
import {dismount,mount,getUp,hitFoot} from './foot.js'
const {abs,hypot,min,max,sin,cos,atan2}=Math
const quiet=()=>{}
const range=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
export const fallen=s=>!!(s.down||s.foot?.down)
export const explosive=mode=>mode==='mayhem'||mode==='chaos'

export function rise(s,w,walk,emit=quiet){
  if(!fallen(s))return false
  if(s.down)recover(s,w,walk)
  if(s.foot)getUp(s)
  emit(s.foot?'stand':'mount',s.foot?'Back up':'Back on board')
  return true
}
export function swap(s,w,gas,emit=quiet){
  if(fallen(s))return rise(s,w,true,emit)
  if(s.foot){
    if(!mount(s,w,emit))return false
    s.service=s.ghost=0
    return true
  }
  if(!dismount(s,w,emit))return false
  s.ghost=gas&&s.speed>4?2.15:0
  return true
}
export function arm(s,emit=quiet){
  if(!s.hp||s.down||s.foot?.down||s.foot?.tumble)return false
  damage(s,100,emit)
  return true
}
export function job(s){
  if(!s.foot||s.foot.down||s.foot.tumble||s.fire||s.boom)return ''
  if(!s.hp||s.crash||range(s.foot,s)>3.8)return 'Call'
  return s.hp<100?'Repair':''
}
export function service(s,emit=quiet){
  const task=job(s)
  if(!task||s.service||s.repairWait||s.foot.air)return false
  s.delivery=task==='Call'
  s.service=s.delivery?2:1.5
  s.ghost=0
  emit('work',task==='Call'?'ATV inbound':'Repairing')
  return true
}

function airDrop(s,w,emit){
  const f=s.foot
  for(let i=0;i<28;i++){
    const a=f.yaw+i*2.4,d=5+Math.floor(i/7)*2
    const x=f.x+d*sin(a),z=f.z-d*cos(a)
    if(max(abs(x),abs(z))>w.limit-3||w.obstacles?.some(o=>hypot(x-o.x,z-o.z)<o.r+2))continue
    const h=w.height(x,z)
    if(abs(h-f.y)>10)continue
    respawn(s,w)
    // A replacement drops ahead with real fall time and collision response.
    Object.assign(s,{foot:f,x,z,y:h+14,air:1/60,yaw:f.yaw,grade:0,bank:0,pitch:0,roll:0,
      startPitch:0,safety:1.6,repairWait:6,railTime:undefined})
    emit('repair','Incoming!')
    return
  }
  emit('blocked','Find open ground')
}

export function upkeep(s,w,dt,emit=quiet){
  s.repairWait=max(0,s.repairWait-dt)
  s.ghost=max(0,s.ghost-dt)
  s.boom=max(0,s.boom-dt)
  if(s.fire){
    s.fire=max(0,s.fire-dt)
    if(!s.fire){
      s.boom=1.8;s.ghost=0
      blastWave(s,14,s.yaw,emit,true)
      emit('explode','ATV exploded')
    }
  }
  if(s.service){
    const f=s.foot
    if(!f||f.tumble||f.down||f.air||abs(f.speed)>1||!s.delivery&&range(f,s)>3.8){
      s.service=0
      emit('blocked','Stand still to finish')
    }else{
      s.service=max(0,s.service-dt)
      if(!s.service){
        if(s.delivery)airDrop(s,w,emit)
        else{s.hp=100;s.repairWait=1;emit('repair','ATV repaired')}
      }
    }
  }
}
export function riderless(s){
  if(s.foot&&s.ghost>0)return {gas:1,classic:true}
  return {classic:true,brake:abs(s.speed)<1.5&&!s.air?1:0}
}

// Apply the shock once at ignition. A late snapshot may deliver the first
// burst partway through the effect, but standing in the smoke cannot re-hit.
export function shock(source,target,emit=quiet){
  const f=target.foot
  if(f){
    const d=range(source,f),a=atan2(f.x-source.x,source.z-f.z)
    if(d<12)hitFoot(target,sin(a)*(25-d),-cos(a)*(25-d),max(6,21-d),emit)
  }
  if(source===target||target.safety||!target.hp)return
  const d=range(source,target)
  if(d>=12)return
  const force=1-d/12
  damage(target,95*force,emit)
  if(force>.2)blastWave(target,18*force,atan2(target.x-source.x,source.z-target.z),emit)
}

export function runOver(s,car,emit=quiet){
  const f=s.foot
  if(!f||f.down||f.tumble||car.safety||abs(f.y-car.y-.04)>1.28||
    hypot(f.x-car.x,f.z-car.z)>1.41)return
  const v=hypot(car.vx,car.vz)
  if(v<4)return
  const k=min(.92,36/v)
  hitFoot(s,car.vx*k,car.vz*k,min(24,5+v*.44),emit)
}

// The solo free-for-all mixes chase passes with stunt runs. Riders aim
// past the player and peel away instead of continuously pinning them.
export function chaseBot(s,target,w,time,slot){
  const phase=time+slot*8
  if(s.crash)return {}
  if(s.air)return {gas:1,action:s.air>.07&&s.vy>2,steer:slot===2?.3:0}
  const d=hypot(s.x-target.x,s.z-target.z)
  if(d<7||!s.pass||phase>s.pass.until){
    const attack=phase%16<5&&d>12
    const a=slot*2.4+phase*.54,r=attack?1:24+21*(slot%3)
    const lead=min(1.25,d/42)
    const x=target.x+sin(a)*r+target.vx*lead,z=target.z-cos(a)*r+target.vz*lead
    const limit=w.limit-8
    s.pass={x:max(-limit,min(limit,x)),z:max(-limit,min(limit,z)),until:phase+(attack?2.2:3.5)}
  }
  const a=atan2(s.pass.x-s.x,s.z-s.pass.z)-s.yaw
  const turn=atan2(sin(a),cos(a))
  const pace=31-min(21,abs(turn)*12)+slot
  return {steer:max(-1,min(1,turn*1.9)),gas:s.speed<pace,brake:s.speed>pace+4,
    lean:s.grade>.10&&s.grade<.3?-1:s.grade>=.3?1:0,boost:d>68&&abs(turn)<.12}
}
