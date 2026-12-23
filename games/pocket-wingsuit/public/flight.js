// x east, y altitude, d downrange (-world z). All distances in meters.
export const runs=[
 {name:'White Divide',region:'ALPINE RANGE',kind:'Open valley',note:'Follow the glacier through the railway span.',level:1,rad:79,amp:97,phase:.0022,seed:212},
 {name:'Red Meridian',region:'CANYONLANDS',kind:'Rock needles',note:'Cut the bends. Thread two sandstone windows.',level:2,rad:63,amp:111,phase:.0027,seed:437},
 {name:'Neon Sound',region:'PACIFIC COAST',kind:'Skyline',note:'Dive between the towers to a harbor landing.',level:3,rad:53,amp:132,phase:.0032,seed:907}
]
export const clamp=(a,l,h)=>Math.max(l,Math.min(h,a))
export const mix=(a,b,t)=>a+(b-a)*t
export function smooth(a,b,v){const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
export function random(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
export function center(i,d){
  const r=runs[i]
  return r.amp*(Math.sin(r.phase*d-.75)+.26*Math.sin(.005*d))*smooth(140,880,d)*(1-smooth(3590,4330,d))
}
export const glide=d=>1420-d*.3
const sq=Math.hypot
export const pad={x:0,y:32,d:4440,r:156}
export const fixed=1/120
export function makeCourse(i){
  const rng=random(runs[i].seed)
  const gates=[300,675,1060,1460,1860,2270,2650,3020,3390,3750].map((d,n)=>({
    d,x:center(i,d),y:glide(d)+((i?[0,-4,-24,-15,-22,-32,-20,-27,-29,-25]:[0,0,-3,-3,-5,-6,-12,-9,-8,-10])[n]),
    r:runs[i].rad-(n>5?5:0),n
  }))
  const solids=[]
  function box(type,x,y,d,w,h,l,tag=0){solids.push({type,x,y,d,w,h,l,tag})}
  if(i===2){
    for(let n=0;n<380;n++){
      const d=330+rng()*3700,side=n%2?1:-1,offset=110+rng()**1.5*1050
      const w=32+rng()*92,l=35+rng()*78
      const x=center(i,d)+side*(offset+w/2)
      const top=(glide(d)+150)*(.16+.87*rng())+rng()*90
      box('tower',x,(top-100)/2,d,w,top+100,l,n%5)
    }
    for(const k of [2,4,7,9]){
      const {x,y,d}=gates[k]
      for(const side of [-1,1])box('tower',x+side*119,(y+25)/2,d,78,y+225,86,side===1?2:3)
    }
  }
  for(const k of (i===0?[4]:i===1?[3,7]:[6])){
    const {x,y,d}=gates[k]
    const gap=i===0?162:i===1?113:108
    const top=y+(i===0?115:i===1?96:86)
    const type=i===1?'arch':'bridge'
    const base=i===1?57:16
    box(type,x,top+base/2,d, i===1?725:1130,base,i===1?62:27,1)
    for(let side of [-1,1]){
      const w=i===1?96:23
      box(type,x+side*(gap+w/2),top-360,d,w,720,i===1?90:31,0)
    }
  }
  return {i,gates,solids}
}
export function spawn(course,world){
  return {course,world,x:0,d:0,y:1420,yaw:0,bank:0,pitch:-Math.atan(.3),speed:52,vy:-14.94,
    phase:'fly',time:0,open:0,canopyTime:0,tuck:0,flare:0,gates:0,next:0,chain:0,bestChain:0,
    score:0,low:0,closest:9999,peak:52,fall:0,clearance:1420-world.height(0,0),
    reason:'',miss:0,landing:0,distance:Infinity,progress:0,lock:0}
}
export const distanceToPad=s=>sq(s.x,s.d-pad.d)
export function deploy(s){
  if(s.phase!=='fly')return false
  s.phase='chute';s.canopyTime=0;s.deploySpeed=s.speed;s.deployVy=s.vy;s.deployPitch=s.pitch
  return true
}
export function predict(s){
  const alt=Math.max(0,s.y-pad.y)
  const glideTime=Math.max(0,alt+s.vy*.69-5)/6
  const travel=glideTime*13.5+s.speed*Math.cos(s.pitch)*.72+12
  return {range:travel,x:s.x+Math.sin(s.yaw)*travel,d:s.d+Math.cos(s.yaw)*travel}
}
function impact(s,kind,emit){
  s.reason=kind;s.phase='crash';s.fall=0
  const v=Math.cos(s.pitch)*s.speed
  s.impulse={x:Math.sin(s.yaw)*v*.28,y:Math.min(13,s.speed*.3),d:Math.cos(s.yaw)*v*.28}
  if(kind!=='Terrain'&&kind!=='Late pull'){s.impulse.x*=-1;s.impulse.d*=-1}
  emit('impact',kind)
}
export function tumble(s,dt){
  s.fall+=dt
  const v=s.impulse
  v.y-=22*dt
  s.x+=v.x*dt;s.d+=v.d*dt;s.y+=v.y*dt
  const y=s.world.height(s.x,s.d)+.52
  if(s.y<y){
    v.y=Math.abs(v.y)*.35;v.x*=.73;v.d*=.73;s.y=y
  }
}
export function step(s,c,dt=fixed,emit=()=>{}){
  if(s.phase==='crash'){tumble(s,dt);return}
  if(s.phase==='land'||s.phase==='out')return
  s.time+=dt
  const bank=clamp(c.bank||0,-1,1),p=clamp(c.pitch||0,-1,1)
  s.tuck=mix(s.tuck,Math.max(0,-p),dt*6);s.flare=mix(s.flare,Math.max(0,p),dt*6)
  let horizontal
  if(s.phase==='fly'){
    s.bank=mix(s.bank,bank*1.17,dt*4.4)
    // Gravity supplies speed in a dive. Lift fades as the pilot trades airspeed for height.
    const stall=smooth(35,23,s.speed)
    const trim=-Math.atan(.3)-.047*(1-Math.cos(s.bank))-.35*stall
    const demand=trim-(.53*s.tuck)+s.flare*(.23+.36*smooth(33,66,s.speed))
    s.pitch=mix(s.pitch,demand,dt*(1.95+stall))
    const drag=(.001043+.00098*s.flare-.00042*s.tuck+.00011*Math.abs(s.bank))*s.speed*s.speed
    s.speed=clamp(s.speed+dt*(-9.81*Math.sin(s.pitch)-drag),21,102)
    s.yaw+=dt*Math.sin(s.bank)*clamp(20/s.speed,.24,.55)
    s.vy=Math.sin(s.pitch)*s.speed
    horizontal=Math.cos(s.pitch)*s.speed
  }else{
    s.canopyTime+=dt;s.open=smooth(.18,1.55,s.canopyTime)
    s.bank=mix(s.bank,bank*.54,dt*3.3)
    s.yaw+=dt*s.bank*1.62
    const v=13.5+6*s.tuck-8*s.flare
    horizontal=mix(Math.cos(s.deployPitch)*s.deploySpeed,v,s.open)
    s.vy=mix(s.deployVy,-6-7*s.tuck+3.1*s.flare,s.open)
    s.speed=sq(horizontal,s.vy)
    s.pitch=mix(s.deployPitch,0,s.open)
  }
  s.x+=Math.sin(s.yaw)*horizontal*dt
  s.d+=Math.cos(s.yaw)*horizontal*dt
  s.y+=s.vy*dt
  s.peak=Math.max(s.peak,s.speed)
  s.progress=Math.max(s.progress,s.d)
  const ground=s.world.height(s.x,s.d)
  s.clearance=s.y-ground
  const inside=distanceToPad(s)
  if(Math.abs(s.x)>2950||s.d< -620||s.d>5530||s.time>290){
    s.phase='out';s.reason=s.time>290?'Time limit':'Outside sector';emit('out');return
  }
  let near=s.clearance
  for(const a of s.course.solids){
    const dz=Math.abs(s.d-a.d)-a.l*.5
    if(dz>65)continue
    const dx=Math.abs(s.x-a.x)-a.w*.5
    if(dx>65)continue
    const dy=Math.abs(s.y-a.y)-a.h*.5
    if(dy>65)continue
    if(dz<.55&&dx<.8&&dy<.55){
      impact(s,a.type==='arch'?'Rock arch':a.type==='bridge'?'Viaduct':'Tower',emit);return
    }
    near=Math.min(near,Math.max(dz,dx,dy))
  }
  if(s.clearance<1){
    if(s.open<.93){impact(s,s.phase==='chute'?'Late pull':'Terrain',emit);return}
    s.phase='land';s.y=ground+1;s.distance=inside
    s.landing=(inside<=pad.r?Math.round(1300-750*(inside/pad.r)):100)+(s.vy> -4?150:0)
    s.score+=s.landing;emit('land',inside);return
  }
  if(s.phase==='fly'){
    s.closest=Math.min(near,s.closest)
    if(near<60){
      s.low+=dt
      s.score+=dt*(60-near)*1.26*(s.speed/45)
    }
    const gate=s.course.gates[s.next]
    if(gate&&s.d>=gate.d){
      const delta=sq(gate.x-s.x,gate.y-s.y)
      if(delta<=gate.r){
        s.chain++;s.bestChain=Math.max(s.bestChain,s.chain)
        const pts=Math.round(180+120*(1-delta/gate.r))+45*(s.chain-1)
        s.score+=pts;s.gates++;emit('gate',pts)
      }else{s.chain=0;s.miss++;emit('miss')}
      s.next++
    }
  }
}
