// Distances are measured clockwise from the north crossing. Each wagon samples
// the same centreline by distance so the consist doesn't stretch on bends.
const radius=260, straight=930, edge=straight+radius
const quarter=straight*2+Math.PI*radius/2
export const railLength=4*quarter
export const trainSpeed=23
export const wagonSpacing=17.5
// The low loaders carry a steel launch wedge. Distances increase toward
// the locomotive, from the centre of the wagon. The short top is level.
export const wedge={base:1.3,start:3,lip:6.5,rise:2.4,end:8.38}
export function deckHeight(car,x,z){
  if(car.height!==wedge.base)return car.height
  const along=(x-car.x)*Math.sin(car.yaw)-(z-car.z)*Math.cos(car.yaw)
  return wedge.base+wedge.rise*Math.max(0,Math.min(1,(along-wedge.start)/(wedge.lip-wedge.start)))
}
export function railAt(s){
  const u=((s+straight)%railLength+railLength)%railLength
  const turn=Math.floor(u/quarter),d=u-turn*quarter
  const a=Math.max(0,(d-2*straight)/radius)
  const x=d<2*straight?d-straight:straight+radius*Math.sin(a)
  const z=-straight-radius*Math.cos(a)
  const yaw=(turn+1)*Math.PI/2+a
  if(turn===0)return {x,z,yaw}
  if(turn===1)return {x:-z,z:x,yaw}
  if(turn===2)return {x:-x,z:-z,yaw}
  return {x:z,z:-x,yaw}
}
export function railDistance(x,z){
  const a=Math.abs(x)-straight,b=Math.abs(z)-straight
  return Math.hypot(Math.max(0,a),Math.max(0,b))+Math.min(0,Math.max(a,b))-radius
}
export function trainAt(seconds){
  const lead=(seconds-6)*trainSpeed
  const cars=[]
  for(let i=0;i<9;i++){
    const car=railAt(lead-wagonSpacing*i)
    car.speed=trainSpeed;car.height=(i===3||i===6)?wedge.base:4.6
    car.index=i;cars.push(car)
  }
  return cars
}

// A catch-up point places only the requesting rider near an upcoming crossing.
// It neither moves the train nor changes the room clock.
export function meetTrain(seconds,slot){
  const p=railAt(seconds*trainSpeed+(slot%3-1)*6)
  const inset=19+Math.floor(slot/3)*4
  return {x:p.x+inset*Math.cos(p.yaw),z:p.z+inset*Math.sin(p.yaw),yaw:p.yaw-Math.PI/2}
}

// A flying start alongside a flatbed, aiming along a chord through the
// bend. From here all steering, suspension and contact are up to the rider.
export function chaseTrain(seconds,slot=0){
  const car=slot%2===0?3:6
  const distance=(seconds-6)*trainSpeed-car*wagonSpacing-(slot<4?3.1:6.8)
  const p=railAt(distance),target=railAt(distance+trainSpeed*1.58)
  const side=(slot%4<2?1:-1)*5.0
  const x=p.x+side*Math.cos(p.yaw),z=p.z+side*Math.sin(p.yaw)
  const yaw=Math.atan2(target.x-x,z-target.z)
  return {x,z,yaw,speed:trainSpeed,vx:trainSpeed*Math.sin(yaw),vz:-trainSpeed*Math.cos(yaw),safety:0}
}
