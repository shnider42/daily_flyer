// Resolve contact in the local frame of each wagon. A roof acts as moving
// ground only when descended onto from above, so side impacts still eject.
import {step, trainHit} from './physics.js'
import {railDistance,trainAt} from './rail.js'
const {abs,cos,sin}=Math
function inside(x,z,car,pad=0){
  const dx=x-car.x,dz=z-car.z
  return abs(dx*cos(car.yaw)+dz*sin(car.yaw))<=1.58+pad &&
         abs(dx*sin(car.yaw)-dz*cos(car.yaw))<=8.38+pad
}
function rideFrame(s,prev,car){
  const dx=s.x-prev.x,dz=s.z-prev.z,a=car.yaw-prev.yaw
  s.x=car.x+dx*cos(a)-dz*sin(a)
  s.z=car.z+dx*sin(a)+dz*cos(a)
  s.yaw+=a
  const vx=s.vx
  s.vx=vx*cos(a)-s.vz*sin(a)
  s.vz=vx*sin(a)+s.vz*cos(a)
}
function momentum(s,car,direction){
  s.vx+=direction*car.speed*sin(car.yaw)
  s.vz-=direction*car.speed*cos(car.yaw)
  s.speed=s.vx*sin(s.yaw)-s.vz*cos(s.yaw)
  s.slip=s.vx*cos(s.yaw)+s.vz*sin(s.yaw)
}
const decks=new WeakMap()
function deckSurface(w,h){
  if(!decks.has(w))decks.set(w,new Map())
  const surfaces=decks.get(w)
  if(!surfaces.has(h))surfaces.set(h,{...w,height:()=>h,surface:()=> 'dirt'})
  return surfaces.get(h)
}
export function yardStep(s,input,w,dt,emit,seconds){
  if(s.crash||(!s.deck&&abs(railDistance(s.x,s.z))>8)){
    s.deck=null
    step(s,input,w,dt,emit)
    return
  }
  const cars=trainAt(seconds)
  if(s.deck){
    const car=cars[s.deck.index]
    rideFrame(s,s.deck,car)
    step(s,input,deckSurface(w,car.height),dt,emit)
    if(!s.air&&!s.crash&&inside(s.x,s.z,car)){
      s.deck=car
      return
    }
    if(!s.crash) {
      momentum(s,car,1)
      if(!s.air){
        s.air=dt;s.vy=0;s.startPitch=s.pitch;s.stunts=s.spin=s.pose=s.rate=0
      }
      s.offDeckUntil=seconds+.35
    }
    s.deck=null
    return
  }
  const x=s.x+s.vx*dt,z=s.z+s.vz*dt
  const car=cars.find(c=>inside(x,z,c,.66))
  if(car&&s.air&&s.y>=car.height-.015&&s.y+(s.vy-18.5*dt)*dt<=car.height&&inside(x,z,car)){
    momentum(s,car,-1)
    step(s,input,deckSurface(w,car.height),dt,emit)
    if(!s.crash&&!s.air){
      s.deck=car
      emit('deck','On board')
    }else if(!s.crash)momentum(s,car,1)
    return
  }
  step(s,input,w,dt,emit)
  if(!s.crash&&!s.safety&&car&&s.y<car.height-.05&&seconds>=(s.offDeckUntil||0))trainHit(s,car,emit)
}
