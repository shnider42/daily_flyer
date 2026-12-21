// Resolve contact in the local frame of each wagon. A roof acts as moving
// ground only when descended onto from above, so side impacts still eject.
import {step, trainHit} from './physics.js'
import {railDistance,trainAt,deckHeight,trainSpeed,wagonSpacing} from './rail.js'
const {abs,cos,sin}=Math
function inside(x,z,car,pad=0){
  const dx=x-car.x,dz=z-car.z
  // The axles span a coupler. Let the tyres support the quad up to the
  // midpoint between cars, even when its centre is just past the metal.
  return abs(dx*cos(car.yaw)+dz*sin(car.yaw))<=1.7+pad &&
         abs(dx*sin(car.yaw)-dz*cos(car.yaw))<=wagonSpacing*.5+pad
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
function deckSurface(w,car){
  let surface=decks.get(w)
  if(!surface){
    surface={...w,height:(x,z)=>deckHeight(surface.car,x,z),surface:()=> 'dirt'}
    decks.set(w,surface)
  }
  surface.car=car
  return surface
}
export function yardStep(s,input,w,dt,emit,seconds){
  if(s.crash||(!s.deck&&abs(railDistance(s.x,s.z))>8)){
    s.deck=null
    step(s,input,w,dt,emit)
    return
  }
  // The deck moves during the tick that catches the tyres, too. Integrate
  // that displacement once when converting the rider to relative velocity.
  const travel=trainSpeed*Math.max(0,Math.min(dt,seconds-(s.railTime??seconds)))
  s.railTime=seconds
  const cars=trainAt(seconds)
  if(s.deck){
    const car=cars[s.deck.index]
    rideFrame(s,s.deck,car)
    step(s,input,deckSurface(w,car),dt,emit)
    if(!s.air&&!s.crash&&inside(s.x,s.z,car)){
      s.deck=car
      return
    }
    if(!s.crash) {
      momentum(s,car,1)
      if(!s.air){
        s.air=dt;s.vy=Math.max(0,s.vy);s.startPitch=s.pitch;s.stunts=s.spin=s.pose=s.rate=0
      }
      s.offDeckUntil=seconds+.35
      s.lastDeck=car.index
    }
    s.deck=null
    return
  }
  const x=s.x+s.vx*dt,z=s.z+s.vz*dt
  // Resolve the actual landing patch before the wider strike zone.
  // At a coupler, the previous car's bumper can overlap the next roof.
  const deck=cars.find(c=>inside(x,z,c))
  const pad=s.air&&s.vy>0 ? .07 : .54
  const car=deck||cars.find(c=>inside(x,z,c,pad))
  const h=car?deckHeight(car,x,z):0
  if(deck&&s.air&&s.y>=h-.015&&s.y+(s.vy-18.5*dt)*dt<=h){
    s.x+=travel*sin(car.yaw)
    s.z-=travel*cos(car.yaw)
    momentum(s,car,-1)
    step(s,input,deckSurface(w,car),dt,emit)
    if(!s.crash&&!s.air){
      s.deck=car
      emit('deck','On board')
    }else if(!s.crash)momentum(s,car,1)
    return
  }
  step(s,input,w,dt,emit)
  // Give only the departing wagon clearance. A jump that's too short to
  // clear the next boxcar should still pitch the rider off the quad.
  if(!s.crash&&!s.safety&&car&&s.y<h-.05&&
     (s.lastDeck!==car.index||seconds>=s.offDeckUntil))trainHit(s,car,emit)
}
