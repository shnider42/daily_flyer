// Pocket Racing's standard layout and response curve, adapted for ATV steering.
// The quad takes steering demand directly, without a second physics curve.
export const actions={gas:'Throttle',brake:'Brake / reverse',action:'Pop / trick',boost:'Nitro',
  drift:'Drift',camera:'Cycle camera',mine:'Bail / ride',map:'Train Yard map',reset:'Reset · hold',pause:'Pause'}
export const classicActions={gas:'Throttle',brake:'Brake',trick1:'Stunts 1',trick2:'Stunts 2',clutch:'Clutch / dolly',
  zoom:'Zoom modifier',rear:'Rear view',thrill:'Air camera',camera:'Cycle camera',boost:'Nitro',mine:'Bail / ride',pause:'Pause'}
const original={gas:0,brake:2,trick1:3,trick2:1,clutch:4,zoom:5,rear:6,thrill:7,camera:8,boost:10,mine:11,pause:9}
export const limits={dead:[0,30],trigger:[0,25],sensitivity:[55,150],curve:[0,80],speed:[0,60],rumble:[0,100]}
const standard={gas:7,brake:6,action:0,boost:2,drift:4,camera:5,mine:11,map:8,reset:3,pause:9}
const xbox=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS']
const ps=['×','○','□','△','L1','R1','L2','R2','Share','Options','L3','R3']
const clip=(v,a=0,b=1)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):0
const trim=(v,dead)=>clip((v-dead)/(1-dead))
export const axis=(p,i)=>clip(p?.axes?.[i],-1,1)
export const sony=p=>/dualshock|dualsense|playstation|sony|054c|wireless controller/i.test(p?.id)&&!/xbox/i.test(p.id)
export const family=p=>p&&p.mapping!=='standard'?'raw':sony(p)?'ps':'xbox'
export const label=(p,k)=>typeof k==='string'?'Axis '+(+k.slice(1)+1)+k[0]:(sony(p)?ps:xbox)[k]||'Btn '+(k+1)
export function profile(saved){
  const p={dead:7,trigger:3,sensitivity:105,curve:38,speed:24,rumble:65}
  for(const k of Object.keys(p)){
    const [min,max]=limits[k],v=saved?.[k]
    if(Number.isInteger(v)&&v>=min&&v<=max)p[k]=v
  }
  return p
}
export function layout(saved,classic=false){
  const defaults=classic?original:standard
  const clean={swap:saved?.swap===true},used=new Set()
  for(const name of Object.keys(defaults)){
    const k=saved?.[name]
    const button=Number.isInteger(k)&&k>=0&&(k<12||k>16&&k<32)
    const extra=typeof k==='string'&&/^[+-]([4-9]|1[0-5])$/.test(k)
    if(used.has(k)||!(button||extra))return {...defaults,swap:false}
    clean[name]=k;used.add(k)
  }
  return clean
}
export function assign(map,name,key){
  const prior=Object.keys(map).find(k=>k!=='swap'&&map[k]===key)
  if(prior)map[prior]=map[name]
  map[name]=key
}
export function value(p,k){
  if(typeof k==='string'){
    const i=+k.slice(1)
    return Number.isFinite(p.axes?.[i])?(1+axis(p,i)*(k[0]==='-'?-1:1))*.5:0
  }
  const b=p.buttons[k]
  return clip(typeof b==='number'?b:b?.value??+!!b?.pressed)
}
export function steering(raw,t,speed,sliding){
  const u=trim(Math.abs(raw),t.dead/100)
  if(!u)return 0
  const fast=clip((Math.abs(speed)-8)/29)
  const gain=t.sensitivity/100*(1-t.speed/100*fast*(sliding?.18:1))
  const bend=u*gain/(1+(gain-1)*u)
  return Math.sign(raw)*clip(bend*(1-t.curve/100*(1-bend)))
}
export function read(p,map,t,speed=0,sliding=false){
  const left=map.swap?2:0,right=2-left
  const classic='trick1' in map
  const dx=classic&&(value(p,15)-value(p,14)),dy=classic&&(value(p,12)-value(p,13))
  const turn=dx||axis(p,left),lean=dy||-axis(p,left+1)
  const x=axis(p,right),y=axis(p,right+1),len=Math.hypot(x,y)
  const gain=len?trim(len,Math.max(.13,t.dead/100))/len:0
  const pedal=k=>trim(value(p,map[k]),t.trigger/100)
  const held=k=>value(p,map[k])>.5
  if(classic){
    const clutch=held('clutch'),zoom=held('zoom')
    return {classic,steer:steering(turn,t,speed,sliding),stickX:turn,
      lean:Math.sign(lean)*trim(Math.abs(lean),Math.max(.1,t.dead/100)),
      look:{x:x*gain,y:clutch||zoom?0:y*gain,zoom:zoom?y*gain:0,dolly:clutch?y*gain:0,rear:held('rear'),thrill:held('thrill')},
      clutch:clutch&&!zoom,gas:pedal('gas'),brake:pedal('brake'),trick1:held('trick1'),trick2:held('trick2'),boost:held('boost')}
  }
  return {steer:steering(turn,t,speed,sliding),
    lean:Math.sign(lean)*trim(Math.abs(lean),Math.max(.1,t.dead/100)),
    look:{x:x*gain,y:y*gain},gas:pedal('gas'),brake:pedal('brake'),
    drift:held('drift'),action:held('action'),boost:held('boost')}
}
export function combine(base,pad,auto,classic=!!pad?.classic){
  const brake=Math.max(+base.brake,pad?.brake||0)
  if(classic){
    const throttle=Math.max(+base.gas,pad?.gas||0)
    return {classic,gas:brake?0:Math.max(throttle,+!!auto),brake,reverse:!!(throttle&&brake),
      steer:base.steer||pad?.steer||0,stickX:base.steer||pad?.stickX||0,lean:base.lean||pad?.lean||0,
      flick:!!base.flick,clutch:!!(base.clutch||pad?.clutch),boost:!!(base.boost||pad?.boost),
      trick1:!!(base.trick1||pad?.trick1),trick2:!!(base.trick2||pad?.trick2),look:base.look||pad?.look}
  }
  // Retain touch's two-pedal slide. On a controller LT wins and LB drifts.
  const both=base.gas&&base.brake
  const gas=brake&&!both?0:Math.max(+base.gas,pad?.gas||0,auto?1:0)
  return {gas,brake,analogBrake:!!pad?.brake&&!base.brake,steer:base.steer||pad?.steer||0,
    lean:base.lean||pad?.lean||0,action:base.action||!!pad?.action,
    boost:base.boost||!!pad?.boost,drift:!!pad?.drift,look:pad?.look}
}
