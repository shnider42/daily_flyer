'use strict'
const $=id=>document.getElementById(id),canvas=$('scene'),g=canvas.getContext('2d')
let W,H,D,autoBudget=1750000,frameSum=0,samples=0,dirty=true
// A preference in projection space, independent of device pixel ratio,
// graphics quality, controls, physics and the circuit map.
let cameraZoom=.75
function setCameraZoom(percent){
  cameraZoom=Cockpit.magnification(percent)
  dirty=true
}
function sizeScreen(){
  W=$('gameRoot')?.clientWidth||innerWidth;H=$('gameRoot')?.clientHeight||innerHeight
  const pixels=quality==='High'?4500000:quality==='Low'?690000:autoBudget
  D=min(devicePixelRatio||1,sqrt(pixels/(W*H)))
  canvas.width=Math.round(W*D);canvas.height=Math.round(H*D)
  dirty=true
}
function sampleFrame(seconds){
  if(quality!=='Auto'||seconds>1.5||document.hidden)return
  frameSum+=min(seconds,.2);samples++
  if(frameSum>=2){
    const fps=samples/frameSum,old=autoBudget
    if(fps<36)autoBudget=max(680000,Math.round(autoBudget*.75))
    else if(fps>55&&autoBudget<1750000)autoBudget=min(1750000,Math.round(autoBudget*1.13))
    samples=frameSum=0
    if(autoBudget!==old)sizeScreen()
  }
}
// All sprites, debris and tire marks share the road's perspective division.
let followedCar,followHeading,followTime
function chaseHeading(target,subject=me){
  // Rendered online poses advance between server snapshots. Use the same
  // frame cadence for the camera as for the sliding car on screen.
  const time=typeof Online!=='undefined'&&Online.active?performance.now()/1000:clock+(subject.isKart&&typeof retireTime!=='undefined'?retireTime:0)
  // Follow the car only. A short response time filters small corrections.
  // Limit sudden swings after contact and take the short arc across ±π.
  if(followedCar!==subject){
    followedCar=subject
    followHeading=target
  }else if(!subject.d.out){
    const dt=max(0,time-followTime)
    const delta=angle(target-followHeading)
    if(smoothing===0)followHeading=target
    else if(dt>0){
      const response=1-Math.exp(-dt/(.0045*smoothing))
      const limit=(2.25+40/smoothing)*dt
      followHeading+=clamp(delta*response,-limit,limit)
    }
  }
  followTime=time
  return followHeading
}
// Keep the right stick's angle separate from the chase filter. A retired
// car freezes its chase heading and race clock, but can still look around.
let lookCar,lookTime,lookYaw=0,lookRate=0
function lookAround(){
  const stick=typeof Controller!=='undefined'&&Controller?.look
  if(!stick||state!=='run'||me.walk||(typeof Garage!=='undefined'&&Garage.sheet)){
    lookCar=null
    return 0
  }
  const now=performance.now()/1000
  if(lookCar!==me){
    lookCar=me
    lookTime=now
    lookYaw=lookRate=0
  }
  const dt=max(0,now-lookTime)
  lookTime=now
  const {x,y}=stick
  // Light deflections glance partway to either side. Beyond half travel
  // the stick points directly into the scene, including straight back.
  const target=atan2(x,max(0,.5-hypot(x,y))-y)
  // Exact critically damped spring step. Wrap only the error so crossing
  // the rear seam preserves both the camera's angle and its turning rate.
  const error=angle(lookYaw-target),omega=25
  if(!target&&abs(error)<.0001&&abs(lookRate)<.002){
    lookYaw=lookRate=0
    return 0
  }
  const decay=Math.exp(-omega*dt),drift=(lookRate+omega*error)*dt
  lookYaw+=(error+drift)*decay-error
  lookRate=(lookRate-omega*drift)*decay
  return lookYaw
}
// Measure the visible controls in game coordinates, including Safari's safe
// insets and visual viewport scale. No layout reads on steady-state frames.
let padSpace
const tracksidePads=['footButtons','runPad','goFun','getKart','actionBtn']
if(typeof ResizeObserver!=='undefined'){
  const observer=new ResizeObserver(()=>{padSpace=null})
  for(const id of ['gameRoot','crewInfo',...tracksidePads]){
    if($(id))observer.observe($(id))
  }
}
function tracksideSpace(){
  const layout=$('hud').className,preset=document.documentElement?.dataset?.layout
  if(padSpace&&padSpace.layout===layout&&padSpace.preset===preset&&padSpace.w===W&&padSpace.h===H)return padSpace
  const root=$('gameRoot').getBoundingClientRect()
  const info=$('crewInfo').getBoundingClientRect()
  const sx=W/(root.width||W),sy=H/(root.height||H)
  let left=0,right=W,bottom=H
  for(const id of tracksidePads){
    const rect=$(id)?.getBoundingClientRect?.()
    if(!rect?.width||!rect.height||id==='actionBtn'&&rect.top<root.top+root.height*.33)continue
    // The thumb clusters can swap sides without changing dimensions.
    if(rect.left+rect.width/2<root.left+root.width/2)left=max(left,(rect.right-root.left)*sx)
    else right=min(right,(rect.left-root.left)*sx)
    bottom=min(bottom,(rect.top-root.top)*sy)
  }
  return padSpace={layout,preset,w:W,h:H,left,right,bottom,top:info.height?(info.bottom-root.top)*sy:0}
}
// A trackside view stays local to the driver. Forward on the stick is
// always up the circuit. Offset the framing to keep passing cars in view.
function walkingCamera(w,mode){
  const s=w.s,side=Math.sign(w.t)
  let k=w.camera?min(W/(abs(w.t)+19),H/26):w.ride!=null?min(W/22,H/36):
    w.scoot?min(W/22,H/24):min(W/(16+min(12,abs(w.t)*.77)),H/17)
  if(mode==='chase')k*=1.22
  if(mode==='flat')k*=.9
  const match=typeof Football!=='undefined'&&!w.hit&&Football.state(cars)?.match
  const playingBall=match&&match.players.includes(me.id)
  if(playingBall)k=min(k,W/(2*match.width+6),H/((mode?mode!=='flat':angled)?30:38))
  k*=cameraZoom
  // On small phones the music pads would cover the musician. Leave
  // room for the whole kit between the thumb controls.
  const playing=w.instrument&&typeof gearOpen!=='undefined'&&gearOpen
  const x=W*.5,tilted=mode?mode!=='flat':angled
  let y=playing&&H>=W?min(H*.52,H-283):H*(w.ride!=null?.69:w.scoot?.60:.52)
  // Follow the shadow and the airborne driver together, including on
  // narrow screens. Ease back into the selected view during the bounces.
  const gust=w.gust
  const u=gust?clamp(min(gust.age/.45,(gust.air+1-gust.age)/.85),0,1):0
  const lift=u*u*(3-2*u)
  const pitch=tilted?(mode==='chase'?1.01:.84):.69*lift,cr=cos(pitch),sr=sin(pitch),f=H*2.25
  // The scanline renderer projects around the screen centre. Bias the
  // camera in world space so feet and helmets stay aligned with the wall.
  const offset=side*min(W*.265/k,abs(w.t)*.55)
  const bias=!mode&&playing&&W>H?min(offset,(W*.5-min(W*.46,H<=500?300:400)-85)/k):offset
  let shift=playingBall?(w.t-match.t)*.8:w.camera?w.t*.65:w.ride!=null?0:bias
  if(mode){
    const space=tracksideSpace()
    const pad=max(18,k*(w.instrument?1.65:1.05))
    if(H>=W){
      // Above the tool tray, with a clear sightline below the task card.
      const floor=space.bottom-max(22,pad)
      const roof=space.top+max(32,k*2)
      y=min(y,max(floor,(roof+floor)*.5))
      shift=clamp(shift,-W*.20/k,W*.20/k)
    }else if(y+pad>space.bottom){
      // The two thumb clusters leave an asymmetric gap in landscape.
      const lo=space.left+pad,hi=space.right-pad
      const target=lo<=hi?clamp(x+shift*k,lo,hi):(lo+hi)*.5
      shift=(target-x)/k
    }
  }
  if(playingBall&&W>H)y+=clamp(roadGap(match,w)*k*.36,-H*.1,H*.1)
  if(gust){
    const across=1-min(1,gust.age/gust.air)
    k+=lift*(min(W/24,H/33)*cameraZoom-k)
    shift+=lift*(gust.side*across*min(W*.15/k,5)-shift)
    y+=lift*(H*.69-y)
  }
  // Frame the service car and patient together while the medic approaches.
  if(w.chute){k=min(k,W/23,H/32);shift*=.25;y=H*.65}
  const truck=w.hit&&me.recovery?.truck
  if(truck&&truck.stage!=='leave'){
    const blend=truck.stage==='drive'?min(1,truck.time*1.7):1
    k+=blend*(min(k,W/(abs(truck.t-w.t)+11),H/(tilted?27:34))-k)
    shift+=blend*((w.t-truck.t)*.45-shift)
    y+=blend*(H*.37-y)
  }
  const p=point(s,w.t-shift),rot=-p.a-PI/2
  const radius=hypot(max(x,W-x)*cr,y)/(cr-y*sr/f)/k
  const cam={x,y,p,s,k,rot,co:cos(rot),si:sin(rot),f,cr,sr,pitch,radius,walking:true}
  if(pitch){
    cam.hill=roadProfile(cam)
    if(at(s).bank)cam.bank=-.56*Math.tan(at(s).bank)*sr/cr
  }
  return cam
}
function camera(){
  const look=lookAround()
  const focus=typeof RolesUI!=='undefined'&&state==='run'&&RolesUI.focus(me,cars)
  const sideMode=focus?.mode||typeof tracksideMode==='function'&&tracksideMode()
  if(!focus&&me.walk&&!me.walk.kart&&state!=='grid'){
    followedCar=null
    return walkingCamera(me.walk,sideMode)
  }
  const portrait=H>W,grid=state==='grid'
  const jp=grid&&circuit==='suzuka',it=grid&&circuit==='imola'
  const car=focus?.car||(me.walk?.kart&&me.kart&&!grid?me.kart:me)
  const s=grid?(jp?-155:it?-89:car.s+20):car.s
  const helicopter=car.fleet==='helicopter'&&!grid
  const comet=car.comet&&!grid
  const speed=clamp(car.v/(helicopter?62:comet?58:car.isKart?38:90),0,1)
  // Look mostly along the car's travel during a slide. The body can
  // swing across the frame without swinging the road out of view.
  // The onboard mount below still follows the nose more closely.
  const p=point(s,grid?0:car.t)
  const fallen=grid?0:car.moto?.down||0
  const heading=grid?p.a-.31:chaseHeading(p.a+(car.yaw-.8*(car.slipAngle||0))*(1-fallen),car)
  const mode=sideMode||(car.isKart&&angled?'chase':typeof cameraMode==='string'?cameraMode:angled?'angled':'flat')
  const tilted=sideMode?mode!=='flat':angled
  const wreck=car.d.broken&&!grid?min(1,car.retired*1.65):0
  const pullback=!grid&&car.d.out?clamp((car.retired||0)*2.6,0,1):0
  const close=grid||!tilted?0:(1-pullback)*(1-fallen)
  // A low over-the-shoulder mount keeps the team or turbines visible.
  const riding=car.kind==='chariot'||car.kind==='pod'||car.kind==='bike'
  const chase=mode==='chase'?close*(car.isKart?.65:riding?.78:1):mode==='onboard'&&riding?close:0
  const onboard=mode==='onboard'&&!riding?close:0
  const pitch=grid?(cars.length>6?.63:.24):tilted?(helicopter?42+8*chase:sideMode?57+9*chase:comet?55:60-16*wreck+10*chase+(portrait?15:18)*onboard)*PI/180:0
  let y=H*(grid?(portrait?.188:.48):(portrait?.643-.12*wreck:.695-.17*wreck)+
    chase*(portrait?.092:.05)+onboard*(portrait?.196:.19)-.12*fallen)
  const x=W*(grid&&!portrait?(jp?.83:it?.669:.74):.5)
  const cr=cos(pitch),sr=sin(pitch)
  const normal=tilted?min(W/(23+6*speed),H/(29+28*speed)):min(W/29,H/(55+speed*51),W/(20+speed*12))
  let scale=grid?(portrait?min(W/32,H/111):H/65):
    normal*(1-chase-onboard)+chase*min(W/(10+speed*2),H/(12+speed*3))+
    onboard*min(W/(portrait?8.2+speed:5.5+speed),H/(4.6+.48*speed))
  let room=0
  if(comet){
    // Follow the ground point below the car. Ease out as a nearby ball
    // climbs so the driver can judge the gap and time the next boost.
    room=(car.z||0)*.9
    for(const owner of cars){
      const ball=owner.midway?.ball
      if(ball?.z>4&&!ball.park){
        const distance=hypot(roadGap(ball,car),ball.t-car.t)
        room=max(room,1.85*(ball.z-4)*clamp(2-distance/16,0,1))
      }
    }
    scale=min(W/(13+speed*4+room*.26),H/(18+speed*4+room))
    if(!tilted)scale*=.82
  }
  if(sideMode){
    // Both karts use the same lens. Only airborne play needs more headroom.
    const closeUp=mode==='chase'
    scale=min(W/((closeUp?13:18)+speed*5+room*.3),H/((closeUp?14:18)+speed*6+room))
    if(!tilted)scale*=.82
    y=H*(portrait?.60:focus?.54:.66)
    if(portrait){
      const space=tracksideSpace()
      const clearance=space.top+scale*(2+1.12*sr*(car.z||0))
      y=min(y,max(clearance,H*.43,space.bottom-scale*1.35-10))
    }
  }
  if(helicopter){
    // Frame the rotor disc and its footprint together. A tall hover still
    // leaves room for the next bend and for the controls on narrow phones.
    y=H*(portrait?.64:.7)
    scale=min(W/(18+speed*6+car.z*.28),H/(22+speed*13+car.z*1.65))*(1+chase*.14)
  }
  // Leave enough visible track to brake at top speed, with the vanishing
  // point safely past the top scanline in either screen orientation.
  const range=car.isKart?116:car.stock?165:circuit==='indy'?175:200
  const target=car.isKart?84+speed*19:(110+speed*30)*chase+(range-10)*(1-chase)
  const ratio=hypot(max(x,W-x)*cr,y)/(scale*target)
  const weight=clamp((chase+onboard)*2,0,1)
  let f=grid?H*1.32:comet||sideMode?H*3.2:H*2.38*(1-weight)+weight*y*sr/max(.025,cr-min(cr*.83,ratio))
  const diagonal=hypot(max(x,W-x)*cr,y)
  let corner=diagonal/(cr-y*sr/f)
  let k=max(corner/range,sideMode?scale:scale*(1+.43*wreck)*(car.isKart&&!comet?1.21-.12*speed:1))
  if(!grid&&cameraZoom!==1){
    k*=cameraZoom
    if(helicopter)k=min(k,W/11,H/(13+car.z*1.9))
    // A wider lens can push the far corners off the cached road tile.
    // Relax perspective at the far end before limiting the local scale.
    const reach=car.isKart?116:200
    if(corner>k*reach){
      if(sr){
        f=max(f,y*sr/max(.01,cr-diagonal/(k*reach)))
        corner=diagonal/(cr-y*sr/f)
      }
      k=max(k,corner/reach)
    }
  }
  const bearing=heading+onboard*angle(p.a+car.yaw-heading)*.84
  const rot=-bearing-PI/2-look
  const cam={x,y,k,pitch,f,rot,p,s,co:cos(rot),si:sin(rot),cr,sr,radius:corner/k,
    onboard,chase,look,kart:!!car.isKart,slip:angle(p.a+car.yaw-bearing)}
  if(!grid&&tilted){
    cam.hill=roadProfile(cam)
    // Project the raised outer side of the oval into the same plane as
    // the tires. Let the camera lean partway with the car on the banking.
    if(at(s).bank)cam.bank=-.56*Math.tan(at(s).bank)*min(sr/cr,1.74)*cos(rot+p.a+PI/2)
  }
  return cam
}
// Elevation in the plane of sight. Curved scanlines keep the original
// track texture, its kerbs and every ground contact on the same surface.
// Fade the vertical offset at the frame edges to bound the terrain cache.
function roadProfile(cam){
  const top=-cam.y/(cam.cr-cam.y*cam.sr/cam.f)
  const bottom=(H-cam.y)/(cam.cr+(H-cam.y)*cam.sr/cam.f)
  const facing=cos(cam.rot+cam.p.a+PI/2)
  const slope=cam.k*cam.sr/cam.cr
  const n=64,step=-top/n,end=bottom/n
  const rows=new Float64Array(2*n+1)
  function depth(i){return (i-n)*(i<n?step:end)}
  for(let i=0;i<=2*n;i++){
    const y=depth(i),s=cam.s-y*facing/cam.k
    const f=Math.floor(s),u=s-f
    const rise=at(f).height*(1-u)+at(f+1).height*u-cam.p.height
    rows[i]=y-slope*rise*(1-((i-n)/n)**2)
  }
  // Use the exact same tangent either side of the player's front and
  // rear contact patches, despite the unequal sampling intervals.
  const tangent=1+facing*(at(cam.s+1).height-at(cam.s-1).height)*.5*cam.sr/cam.cr
  rows[n]=0;rows[n+1]=end*tangent;rows[n-1]=-step*tangent
  // Samples are monotonic at both circuits' grades. Terrain requests
  // their inverse in order from the top of the screen to the bottom.
  let cursor=0
  function inverse(y){
    while(cursor<2*n-1&&rows[cursor+1]<y)cursor++
    while(cursor>0&&rows[cursor]>y)cursor--
    return depth(cursor)+(y-rows[cursor])*(cursor<n?step:end)/(rows[cursor+1]-rows[cursor])
  }
  function projectRow(y){
    if(y<=top||y>=bottom)return y
    const u=n+y/(y<0?step:end),i=Math.floor(u)
    return rows[i]+(u-i)*(rows[i+1]-rows[i])
  }
  return {projectRow,inverse}
}
function ground(cam,p){
  const x=(p.x-cam.p.x)*cam.k,y=(p.y-cam.p.y)*cam.k
  const dx=x*cam.co-y*cam.si,row=x*cam.si+y*cam.co+(cam.bank||0)*dx
  const dy=cam.hill?cam.hill.projectRow(row):row
  const z=1-dy*cam.sr/cam.f
  if(z<=.2)return null
  return {x:cam.x+dx/z,y:cam.y+dy*cam.cr/z,k:cam.k/z,z,row}
}
function project(cam,p,yaw,lift=0,headroom=0){
  const center=ground(cam,p)
  if(!center)return false
  if(lift)center.y-=lift*center.k*cam.sr
  const {x:u,y:v,k,z}=center
  if(u< -k*10||v< -k*14||u>W+k*10||v>H+k*(10+headroom))return false
  // Local derivatives of the road projection. Both axes, including shear
  // near the edges, must match the metre-sized hitbox even on small screens.
  const hill=cam.hill
  const stretch=hill?(hill.projectRow(center.row+.02)-hill.projectRow(center.row-.02))/.04:1
  g.setTransform(D*k,0,D*k*(u-cam.x)*cam.sr/cam.f*stretch,D*k*cam.cr/z*stretch,u*D,v*D)
  if(cam.bank)g.transform(1,cam.bank,0,1,0,0)
  g.rotate(yaw+cam.rot)
  return true
}
function pitCrew(c,t){
  // The four wheel crews work beside the car while the jack crew holds it.
  g.save()
  for(let i=0;i<6;i++){
    const side=i%2?1:-1
    g.save()
    if(i<4)g.translate(side*1.98,i<2?-1.56:1.51)
    else {g.translate(0,side*3.63);g.rotate(PI/2)}
    g.scale(side,1)
    g.fillStyle='#08101b';g.fillRect(-.72,-.09,.83,.18)
    g.fillStyle='#a5aab0';g.fillRect(-.65,-.06,.24,.12)
    g.translate(.07*cos(17*t+i),.06*sin(12*t+i))
    g.fillStyle='#17191f';g.fillRect(-.2,-.4,.57,.8)
    g.fillStyle=c.color;g.fillRect(-.25,-.36,.49,.72)
    g.fillStyle='#111722';g.beginPath();g.arc(-.14,0,.245,0,7);g.fill()
    g.fillStyle='#e9f0f3';g.beginPath();g.arc(-.1,0,.175,0,7);g.fill()
    g.fillStyle=c.accent;g.fillRect(-.18,-.145,.08,.29)
    g.restore()
  }
  g.restore()
}
// Bikes and pods also run in single-class races. Only the mixed grid
// uses combat, police and hijacking, including when joining by invitation.
const chaosActive=()=>typeof mixedSeries!=='undefined'&&mixedSeries
// Bake one soft, irregular dust cloud per material. Its orientation and
// projected size come from the particle, never from a screen-space blur.
const plumes=new Map()
function dustCloud(colour){
  if(plumes.has(colour))return plumes.get(colour)
  const image=document.createElement('canvas')
  image.width=image.height=48
  const ctx=image.getContext('2d')
  for(const [x,y,r] of [[22,22,22],[31,30,16],[15,33,11]]){
    const shade=ctx.createRadialGradient(x,y,0,x,y,r)
    shade.addColorStop(0,colour+'a8')
    shade.addColorStop(.5,colour+'65')
    shade.addColorStop(1,colour+'00')
    ctx.fillStyle=shade
    ctx.fillRect(0,0,48,48)
  }
  plumes.set(colour,image)
  return image
}
function drawWorld(t,cam){
  g.resetTransform();g.clearRect(0,0,canvas.width,canvas.height)
  if(state!=='grid'&&me.walk?.kart&&me.kart?.park){
    g.setTransform(D,0,0,D,0,0)
    const mode=typeof tracksideMode==='function'&&tracksideMode()
    return StuntPark.draw(g,me.kart,cars,t,mode,cameraZoom)
  }
  cam??=camera()
  Terrain.move(cam,g,state!=='grid'&&(quality==='Low'||(quality==='Auto'&&autoBudget<1050000)))
  g.setTransform(D,0,0,D,0,0)
  Skid.draw(g,cam)
  if(typeof EventArt!=='undefined')EventArt.gate(g,cam)
  const art=typeof CircuitArt!=='undefined'
  const mounted=cam.onboard>.52&&typeof Onboard!=='undefined'
  if(art)CircuitArt.draw(cam,t)
  if(me.kind&&typeof ChaosArt!=='undefined')ChaosArt.loose?.(g,cars,me,t,cam)
  if(chaosActive()&&typeof FootballArt!=='undefined')FootballArt.field(g,cars,me,t,cam)
  if(chaosActive()&&typeof CombatArt!=='undefined')CombatArt.road(g,cars,me,t,cam)
  if(me.walk)DriverArt.trackside(g,cars,me,t,cam)
  if(typeof Ghosts!=='undefined'&&timed)Ghosts.draw(g,t,cam)
  const visible=[],flying=[],field=typeof Kart==='undefined'?cars:Kart.field(cars,true)
  for(const c of field)if(c.breaks&&!(art&&CircuitArt.otherDeck(cam,c.s)))Wreckage.draw(g,cam,c,t,flying)
  for(const c of field){
    if(c===me&&mounted)continue
    if(c.stageSplits&&c!==me&&abs(c.s-me.s)<5&&abs(c.t-me.t)<2.8)continue
    if(c.finished&&c!==me||art&&CircuitArt.otherDeck(cam,c.s))continue
    const p=point(c.s,c.t),center=ground(cam,p)
    if(!center)continue
    // Paint the shadow under traffic before sorting the flying chassis.
    if(c.comet&&project(cam,p,p.a+PI/2+c.yaw))CarArt.cometShadow(g,c,t)
    const aircraft=c.fleet==='helicopter'
    if(aircraft&&project(cam,p,p.a+PI/2+c.yaw))FleetArt.shadow(g,c,t)
    const depth=(c.comet||aircraft)&&c.z?center.z-c.z*cam.k*cam.cr/cam.f:center.z
    visible.push({c,p,center,depth})
  }
  visible.sort((a,b)=>b.depth-a.depth)
  for(const {c,p,center} of visible){
    const yaw=p.a+PI/2+c.yaw
    if(!project(cam,p,yaw,0,c.fleet==='helicopter'?c.z:0))continue
    if(c.kind==='chariot'||c.kind==='pod'||c.kind==='bike'){
      ChaosArt.draw(g,c,t,{cam,center,rotation:yaw+cam.rot})
      continue
    }
    if(c.stageSplits&&c!==me){
      g.save();g.globalAlpha=.34
      CarArt.draw(g,c,t,{cam,center,rotation:yaw+cam.rot})
      g.restore()
      continue
    }
    CarArt.draw(g,c,t,{cam,center,rotation:yaw+cam.rot})
    // Two drivers can pick identical paint and hardware. Keep a small,
    // screen-sized pointer off the local car's bodywork in traffic.
    if(c===me&&c.kind==='tuner'&&cars.length>1&&state==='run'&&!c.walk&&!c.d.out){
      const m=Roster.tuner(c.tunerModel),a=yaw+cam.rot
      const span=(m.length*abs(cos(a))+m.width*abs(sin(a)))*.5
      const y=center.y+span*center.k*cam.cr/center.z+5
      g.save()
      g.setTransform(D,0,0,D,D*center.x,D*y)
      g.beginPath();g.moveTo(-5,4);g.lineTo(0,0);g.lineTo(5,4)
      g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#08101c';g.stroke()
      g.lineWidth=2.5;g.strokeStyle='#dcff39';g.stroke()
      g.restore()
    }
    if(c.pit?.phase==='service'&&c.pit.remaining>0)pitCrew(c,t)
    CarArt.effects(g,c,t,{cam,center,rotation:yaw+cam.rot})
  }
  for(const part of flying)Wreckage.drawPart(g,cam,part)
  if(typeof RecoveryArt!=='undefined')RecoveryArt.vehicles(g,cars,me,t,cam)
  if(chaosActive()&&typeof PoliceArt!=='undefined')PoliceArt.vehicles(g,cars,me,t,cam)
  if(typeof GustArt!=='undefined')GustArt.draw(g,cars,me,t,cam)
  for(const c of cars){
    if(c.walk?.gear)LooseGear.draw(g,c,cam)
    if(c.helmet&&!(art&&CircuitArt.otherDeck(cam,c.helmet.s)))DriverArt.debris(g,c,t,cam)
    if(c.walk&&!c.walk.kart&&!(art&&CircuitArt.otherDeck(cam,c.walk.s)))DriverArt.draw(g,c,t,cam,typeof RecoveryArt==='undefined'?c.walk:RecoveryArt.pose(c,cars),cars)
  }
  if(typeof DriverArt!=='undefined')DriverArt.actions?.(g,cars,me,t,cam)
  if(chaosActive()&&typeof FootballArt!=='undefined')FootballArt.draw(g,cars,me,t,cam)
  if(typeof RecoveryArt!=='undefined')RecoveryArt.actions(g,cars,me,t,cam)
  if(typeof StuntArt!=='undefined')StuntArt.draw(g,cars,me,t,cam)
  if(typeof RocketArt!=='undefined')RocketArt.draw(g,cars,me,t,cam)
  if(chaosActive()&&typeof CombatArt!=='undefined')CombatArt.draw(g,cars,me,t,cam)
  if(chaosActive()&&typeof PoliceArt!=='undefined')PoliceArt.actions(g,cars,me,t,cam)
  if(chaosActive()&&typeof RitmoArt!=='undefined')RitmoArt.draw(g,cars,me,t,cam)
  if(chaosActive()&&typeof TheftArt!=='undefined')TheftArt.draw(g,cars,me,t,cam)
  if(typeof Midway!=='undefined')Midway.draw(g,cars,me,t,cam)
  // Mark only the local driver's loose helmet, at a constant screen size.
  if(me.walk&&!me.walk.kart&&!me.walk.hit&&me.helmet&&Helmet.ready(me.helmet)&&!(art&&CircuitArt.otherDeck(cam,me.helmet.s))){
    const h=ground(cam,point(me.helmet.s,me.helmet.t))
    if(h&&h.x>0&&h.x<W&&h.y>0&&h.y<H){
      g.save()
      g.setTransform(D,0,0,D,D*h.x,D*(h.y-.54*h.k-7))
      g.beginPath();g.moveTo(-6,-5);g.lineTo(0,0);g.lineTo(6,-5)
      g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#08101c';g.stroke()
      g.lineWidth=2.5;g.strokeStyle=Helmet.canPickup(me)?'#dcff39':'#ffad7d';g.stroke()
      g.restore()
    }
  }
  for(const p of particles){
    if(art&&CircuitArt.otherDeck(cam,p.s))continue
    if(!project(cam,p,p.angle))continue
    g.globalAlpha=clamp(2*(1-p.age/p.life),0,1)
    if(p.type==='sand'){
      const scrub=p.spray||0,stones=p.surface==='gravel',soil=p.surface==='dirt'
      // Drift widens the plume and throws coarse material near the axle.
      // Keep its original colour after the car has crossed onto pavement.
      g.globalAlpha*=.56+.44*scrub
      const cloud=dustCloud(stones?'#cfc8b4':soil?'#e6b887':'#f0d4a3')
      const r=.62+.32*scrub+p.age*(2.2+1.75*scrub)
      g.drawImage(cloud,-r,-r,2*r,2*r)
      if(p.age<.37){
        g.fillStyle=stones?'#554e46':soil?'#744126':'#b67a45'
        g.fillRect(-.37,-.47,.13,.16)
        if(scrub>.42){
          g.fillRect(.18+p.age*2,.52,.11,.14)
          g.fillRect(-.56-p.age*2,.27,.08,.12)
        }
      }
    }else CarArt.debris(g,p)
    g.globalAlpha=1
  }
  // The horizon fades the distant traffic too. Drawing sky directly on
  // the road texture places the leading vehicles above the skyline.
  const horizon=state!=='grid'&&cam.pitch&&!cam.walking&&(circuit==='canyon'||circuit==='foundry')
  if((mounted||horizon)&&typeof Onboard!=='undefined'){
    g.save();g.setTransform(D,0,0,D,0,0)
    Onboard.distance(g,cam)
    g.restore()
  }
  if(mounted)Onboard.draw(g,cam,me,t)
  if(art)CircuitArt.foreground(cam,t)
  if(typeof DriverArt!=='undefined')DriverArt.photo(g,cars,me,t,cam)
  if(typeof EventArt!=='undefined')EventArt.draw(g,W,H)
}
const mini=$('map').getContext('2d')
let outline,outlineTrack
function mapFrame(ctx){
  ctx.translate(130,150)
  // Allow space for the outside wall, the runner and the tip of the arrow.
  ctx.scale(.91,.91)
  ctx.lineJoin='round'
  return mapTransform(ctx)
}
function mapPlayer(x,y,a,unit){
  mini.translate(x,y)
  mini.rotate(a)
  mini.scale(unit,unit)
  mini.beginPath()
  mini.moveTo(17,0);mini.lineTo(-11,-12);mini.lineTo(-6,0);mini.lineTo(-11,12);mini.closePath()
  mini.strokeStyle='#07111c';mini.lineWidth=6;mini.lineJoin='round';mini.stroke()
  mini.fillStyle='#dcff39';mini.fill()
}
function parkMap(k){
  // The airfield has a separate coordinate system. Its long axis runs up
  // this map, with the next gate in gold and other pilots in team colors.
  const unit=130/Kart.parkS,side=Kart.parkT*unit
  mini.translate(130,150)
  mini.fillStyle='#07111cbf';mini.fillRect(-side,-130,side*2,260)
  mini.strokeStyle='#f4f6f5';mini.lineWidth=4;mini.strokeRect(-side,-130,side*2,260)
  mini.fillStyle='#9caec45c';mini.fillRect(-9,-128,18,256)
  for(const [i,ring] of Kart.rings.entries()){
    const next=i===k.nextRing
    mini.beginPath();mini.arc(ring.t*unit,-ring.s*unit,next?11:6,0,7)
    mini.strokeStyle=next?'#ffcf43':'#aee7f6';mini.lineWidth=next?6:3;mini.stroke()
  }
  for(const c of cars)if(c!==me&&c.kart?.park){
    mini.beginPath();mini.arc(c.kart.t*unit,-c.kart.s*unit,8,0,7)
    mini.fillStyle=c.color;mini.fill();mini.lineWidth=2;mini.strokeStyle='#fff';mini.stroke()
  }
  mapPlayer(k.t*unit,-k.s*unit,k.yaw-PI/2,1)
}
function drawMap(){
  mini.resetTransform();mini.clearRect(0,0,260,300)
  const self=typeof RolesUI!=='undefined'&&RolesUI.focus(me,cars)?.car||me.walk?.kart&&me.kart||me.walk||me
  if(self.park)return parkMap(self)
  // Rasterize the static circuit once. Only moving markers and live flags
  // have to be redrawn as the pack moves.
  if(outlineTrack!==circuit||!outline){
    outlineTrack=circuit
    outline=document.createElement('canvas')
    outline.width=260;outline.height=300
    const ctx=outline.getContext('2d'),scale=mapFrame(ctx)
    ctx.beginPath()
    for(let i=0;i<L;i+=6)ctx.lineTo(at(i).x,at(i).y)
    if(me.stageSplits)ctx.lineTo(at(L).x,at(L).y)
    else ctx.closePath()
    ctx.strokeStyle='#07111ce0';ctx.lineWidth=101*scale;ctx.stroke()
    ctx.strokeStyle='#f4f6f5';ctx.lineWidth=38*scale;ctx.stroke()
    if(me.stageSplits)for(let j=0;j<=3;j++){
      const p=at(j*L/3)
      ctx.fillStyle=['#c9ff43','#60d6ff','#60d6ff','#ff7052'][j]
      ctx.beginPath();ctx.arc(p.x,p.y,(j===0||j===3?104:72)*scale,0,7)
      ctx.strokeStyle='#07111c';ctx.lineWidth=32*scale;ctx.stroke();ctx.fill()
    }
  }
  mini.drawImage(outline,0,0)
  const scale=mapFrame(mini)
  if(typeof Ghosts!=='undefined'&&timed)Ghosts.map(mini,scale)
  for(const c of cars)if(c.hazard){
    mini.beginPath()
    for(let j=Flags.range(c.hazard);j>=0;j-=6){
      const p=at(c.s-j)
      mini.lineTo(p.x,p.y)
    }
    mini.lineWidth=72*scale;mini.strokeStyle='#ffce22';mini.stroke()
    const p=at(c.s)
    mini.beginPath();mini.arc(p.x,p.y,122*scale,0,7)
    mini.fillStyle='#ffda35';mini.fill()
    mini.strokeStyle='#1a2024';mini.lineWidth=16*scale;mini.stroke()
  }
  for(const c of cars){
    if(c===self||c.finished&&c!==me)continue
    const p=at(c.s)
    mini.fillStyle=c.d.out?'#888':c.color;mini.lineWidth=19*scale;mini.strokeStyle=c.human?'#fff':'#09131c'
    mini.beginPath();mini.arc(p.x,p.y,(c.human?85:65)*scale,0,7);mini.fill();mini.stroke()
    if(c!==me&&c.walk){
      const driver=c.walk.kart&&c.kart||c.walk
      if(driver.park||c.walk.safe&&!c.human)continue
      const w=point(driver.s,driver.t),r=76*scale
      mini.fillStyle=c.walk.safe?'#83dcff':'#ffda35'
      mini.fillRect(w.x-r,w.y-r,2*r,2*r)
      mini.strokeStyle='#09131c';mini.strokeRect(w.x-r,w.y-r,2*r,2*r)
    }
  }
  if(self.fleet){
    const call=Fleet.dispatch(me,cars)
    if(call){
      const p=point(call.where.s,call.where.t)
      mini.beginPath();mini.arc(p.x,p.y,158*scale,0,7)
      mini.lineWidth=79*scale;mini.strokeStyle='#07111c';mini.stroke()
      mini.lineWidth=44*scale;mini.strokeStyle='#63f9fc';mini.stroke()
    }
  }
  // The active driver stays above the pack. Their parked machine keeps
  // its smaller team dot until they get back in.
  const p=point(self.s,self.t)
  mapPlayer(p.x,p.y,p.a+(self.yaw||0),scale/.118)
}
const profile=$('climb').getContext('2d')
let skyline,profileTrack,peak
function drawProfile(){
  const oval=circuit==='indy'||circuit==='talladega'
  const value=p=>oval?p.bank:p.height
  if(profileTrack!==circuit){
    profileTrack=circuit;peak=.01
    for(const p of road)peak=max(peak,value(p))
    skyline=new Path2D()
    for(let x=0;x<=200;x++)skyline.lineTo(8+x,40-32*value(at(x*L/200))/peak)
  }
  const p=at(me.s),slope=Math.round(p.grade*100)
  const x=8+200*wrap(me.s)/L,y=40-32*value(p)/peak
  profile.clearRect(0,0,216,48)
  profile.lineWidth=4;profile.strokeStyle='#c3d0db';profile.stroke(skyline)
  profile.beginPath();profile.arc(x,y,7.5,0,7)
  profile.fillStyle=slope<-4?'#ffaf59':'#dcff39'
  profile.fill();profile.lineWidth=2;profile.strokeStyle='#0c1116';profile.stroke()
  const terrain=p.surface&&me.kind!=='pod'
  textAt('sector',terrain?(me.jumpZ>0?'Airborne':p.surface[0].toUpperCase()+p.surface.slice(1))+' · '+p.section:p.section||'')
  textAt('grade',oval&&me.stock?(p.bank*180/PI).toFixed(1)+'°':oval?(p.turn?'T'+p.turn+' · '+(p.bank*180/PI).toFixed(1)+'°':'Flat'):
    (slope>0?'↗ +':slope<0?'↘ −':'→ ')+abs(slope)+'%')
}
function monitor(d){
  const ctx=$('monitor').getContext('2d')
  ctx.clearRect(0,0,90,144)
  function bar(x,y,w,h,v){
    ctx.fillStyle=v>=.75?'#f94b32':v>.01?'#ffc145':'#cbdfdc'
    ctx.fillRect(x,y,w,h)
    if(v===1){ctx.fillStyle='#291c1a';ctx.fillRect(x+4,y+4,w-8,h-8)}
  }
  // The schematic faces up. Empty outlines mark a missing component.
  if(me.kind==='chariot'){
    const {horses=15,wheels=3}=me.rig||{}
    for(let i=0;i<4;i++){
      const x=3+i*22,loose=!(horses&(1<<i))
      bar(x,17,17,44,loose?1:0)
      if(!loose){bar(x+4,4,9,14,0);bar(x+6,61,5,12,d.front)}
    }
    bar(4,73,82,9,d.front)
    bar(37,83,16,17,d.drive)
    bar(19,101,52,35,max(d.body,d.floor,d.rear))
    for(let i=0;i<2;i++)bar(i?73:1,97,15,42,wheels&(1<<i)?0:1)
    return
  }
  if(me.kind==='pod'){
    const {engines=3,integrity=[1,1]}=me.rig||{}
    for(let i=0;i<2;i++){
      const x=i?56:4
      bar(x,5,30,64,engines&(1<<i)?1-integrity[i]:1)
      if(engines&(1<<i))bar(x+9,71,12,26,d.drive)
    }
    bar(29,88,32,47,max(d.body,d.floor,d.electric))
    bar(22,125,46,11,d.rear)
    return
  }
  if(me.kind==='bike'){
    bar(34,3,22,32,max(d.tires[0],d.tires[1]))
    bar(14,37,62,10,max(d.front,d.suspension[0],d.suspension[1]))
    bar(28,49,34,35,max(d.engine,d.body,d.electric))
    bar(32,86,26,23,max(d.drive,d.rear,d.suspension[2],d.suspension[3]))
    bar(34,111,22,31,max(d.tires[2],d.tires[3]))
    return
  }
  if(me.stock||me.kind==='tuner'){
    const [fl,fr,l,r,rl,rr]=d.crush
    bar(8,5,74,9,d.front)
    bar(12,16,32,25,max(d.engine,fl));bar(46,16,32,25,max(d.engine,fr))
    bar(12,43,14,58,max(d.body,l));bar(64,43,14,58,max(d.body,r))
    bar(28,43,34,58,max(d.floor,d.electric))
    bar(12,103,32,24,max(d.drive,rl));bar(46,103,32,24,max(d.drive,rr))
    bar(8,129,74,9,d.rear)
    for(let i=0;i<4;i++)bar(i%2?78:1,i>1?93:21,11,28,max(d.tires[i],d.suspension[i]))
    return
  }
  bar(6,2,78,12,d.front);bar(7,127,76,13,d.rear)
  const [fl,fr,l,r,rl,rr]=d.crush||[0,0,0,0,0,0]
  bar(38,14,14,44,max(d.front,fl,fr));bar(26,53,38,37,max(d.body,l,r))
  bar(34,92,22,33,max(d.engine,d.drive,d.electric,d.broken&8?1:0))
  for(let i=0;i<4;i++){
    bar(i%2?68:2,i>1?90:22,20,31,d.tires[i])
    bar(i%2?52:22,i>1?101:32,16,7,d.suspension[i])
  }
  bar(14,58,8,28,max(d.floor,l));bar(68,58,8,28,max(d.floor,r))
  if(rl>0||rr>0){bar(28,92,5,30,rl);bar(57,92,5,30,rr)}
  if(d.leak>0)bar(48,92,12,30,max(d.leak,d.heat))
}
function textAt(id,value){if($(id).textContent!==value)$(id).textContent=value}
function showLights(){
  const gantry=$('gantry')
  gantry.hidden=!!me.stock&&!me.kind||count<-.45
  if(gantry.hidden)return
  const lit=litPairs(),stage=count<=0?'out':String(lit)
  if(gantry.dataset.stage===stage)return
  gantry.dataset.stage=stage
  gantry.setAttribute('aria-label',count<=0?'Lights out':lit+' of 5 starting lights')
  for(let i=0;i<5;i++)gantry.children[i].classList.toggle('lit',i<lit)
}
// Spotter calls use longitudinal separation including the timing seam.
// Hold a clear call long enough to read, but never hide a new overlap.
function stockSpotter(){
  const strip=$('spotter')
  if(!me.stock){strip.hidden=true;return}
  me.spotter=''
  strip.hidden=true
  if(me.walk||me.finished||me.d.out||me.pit)return
  const today=clock+retireTime
  let left=0,right=0,minLeft=Infinity,minRight=Infinity
  for(const b of cars){
    if(b===me||b.finished||b.pit||abs(roadGap(b,me))>5.6||abs(b.t-me.t)>7.6)continue
    const d=b.t-me.t
    if(d< -1.1){left=max(left,-d);minLeft=min(minLeft,-d)}
    if(d>1.1){right=max(right,d);minRight=min(minRight,d)}
  }
  const oval=circuit==='indy'||circuit==='talladega'
  // A pair nose-to-tail in one lane is not a three-wide pack. Only
  // call a high/low line when two distinct inside/outside lanes overlap.
  const near=left&&right?'Three wide':oval&&left-minLeft>1.95?'Three wide high':
    oval&&right-minRight>1.95?'Three wide low':left?(oval?'Inside':'Car left'):
    right?(oval?'Outside':'Car right'):''
  if(near)me.wasBeside=today
  const side=near||(today-me.wasBeside<.85?'Clear':'')
  const lapsLeft=raceLaps-me.completed
  const lapCall=me.completed&&today-me.lapStart<2.4?
    (lapsLeft===1?'Final lap':lapsLeft===2?'Two to go':''):''
  const call=count>0?'Get ready':caution?.phase==='yellow'?'Caution':caution?.phase==='restart'?'Get ready':
    today<1.2||caution?.phase==='green'?'Green flag':''
  me.spotter=call||side||lapCall
  const tow=me.tow>=20?'Draft '+me.tow+'%':me.pushed?'Push':''
  const line=count>0?'Hold accelerate':[(side||lapCall),tow].filter(Boolean).join(' · ')
  if(line){
    strip.hidden=false
    textAt('spotter',line)
  }
}
function showFlag(){
  const flag=Flags.local(me,typeof Kart==='undefined'?cars:Kart.field(cars),clock+retireTime,L),panel=$('caution')
  if(me.stock&&!me.kind&&!me.walk&&(caution||count>0||clock+retireTime<1.3)){
    const green=count<=0&&(!caution||caution.phase==='green')
    panel.hidden=false
    panel.classList.toggle('clear',green)
    panel.classList.toggle('double',false)
    textAt('cautionText',count>0?(typeof timed!=='undefined'&&timed?'Ready · ':'Rolling start · ')+Math.ceil(count):green?'Green flag':
      caution.phase==='restart'?'Restart · '+Math.ceil(caution.remaining):'Caution · 100 mph')
    return
  }
  panel.hidden=!flag||!!me.walk
  if(!flag)return
  panel.classList.toggle('clear',!flag.level)
  panel.classList.toggle('double',flag.level===2)
  textAt('cautionText',flag.level===0?'Green · Clear':
    (flag.marshal?'Marshal slowing traffic':flag.level===2?'Double yellow':'Yellow')+' · '+(flag.distance>4?5*Math.round(flag.distance/5)+' m':'Here'))
}
function flightHud(k,key,speed){
  const hint=(name,kb,what)=>[key(name)||(touch?'':kb),what].filter(Boolean).join(' · ')
  const park=!!k.park,air=park?!k.grounded:!!(k.z||k.vz),canFlip=k.canFlip&&!k.stopping&&!k.blaze
  const targetLabel=(target,label)=>{
    const s=park?target.s-k.s:roadGap(target,k),t=target.t-k.t
    const arrow='→↗↑↖←↙↓↘'[(Math.round((atan2(s,t)+k.yaw)*4/PI)%8+8)%8]
    return arrow+' '+label+' · '+Math.ceil(hypot(s,t))+' m'
  }
  const lost=!!(k.burst||k.pilot||k.reboot)
  textAt('where',(lost?'Comet':k.stopping?'Braking':k.reverse?'Reverse':park?'Stunt Park':'Comet')+' · '+speed)
  if(park){
    const n=cars.filter(b=>b.kart?.park).length
    textAt('crewScore',k.rings+(k.rings===1?' ring':' rings')+' · '+n+(n===1?' pilot':' pilots'))
    $('crewScore').hidden=false
  }
  $('crewBar').hidden=lost
  $('crewInfo').classList.toggle('ready',!lost&&k.boosting&&!k.blaze)
  if(lost){
    textAt('carDistance',park?'Stunt Park':'On circuit')
    textAt('crewTask',k.pilot?.z>0&&!k.burst?'Ejected · '+k.pilot.z.toFixed(1)+' m':k.burst?'Comet destroyed':'Ejected')
    textAt('crewHint',k.reboot?'Respawn in '+k.reboot.toFixed(1)+' s':'Auto respawn')
    return
  }
  let ball,nearest=Infinity
  for(const b of cars){
    const target=b.midway?.ball
    if(!target||!!target.park!==park)continue
    const dist=park?hypot(k.s-target.s,k.t-target.t):TrackCrew.distance(k,target)
    if(dist<nearest){ball=target;nearest=dist}
  }
  const ring=park&&Kart.rings[k.nextRing]
  if(ring)textAt('carDistance',targetLabel(ring,'Ring '+(k.nextRing+1)))
  else if(ball)textAt('carDistance',targetLabel(ball,'Ball'))
  else if(!park){
    let friend
    for(const b of cars){
      if(b===me||!b.kart?.occupied||b.kart.park)continue
      const dist=TrackCrew.distance(k,b.kart)
      if(dist<nearest){friend=b;nearest=dist}
    }
    if(friend)textAt('carDistance',targetLabel(friend.kart,(friend.kart.fleet?Fleet.name(friend.kart)+' ':friend.kart.comet?'Comet ':'Kart ')+friend.number))
  }
  const side=k.t<0?-1:1
  const outside=!park&&air&&abs(k.t)>barrier(k.s,side)
  const margin=outside?Math.ceil(Kart.airLimit(k.s,side)-abs(k.t)):0
  const score=k.hits+(k.hits===1?' hit · ':' hits · ')+k.aerials+(k.aerials===1?' aerial':' aerials')
  textAt('crewTask',k.blaze?'On fire · '+k.blaze.toFixed(1)+' s':k.z.toFixed(1)+' m · Boost '+Math.round(k.boost*100)+'%')
  const notice=park&&me.walk.ttl&&me.walk.notice
  textAt('crewHint',k.blaze?'Eject now · Auto respawn':outside?'Return over rail · '+max(0,margin)+' m left':notice?notice:k.cancelFlip?'Leveling out':k.flip?'Flipping':k.empty?'Release boost to rearm':
    air&&canFlip&&k.dodgeTime>0?'Double jump or flip · '+k.dodgeTime.toFixed(1)+' s':ring?
    (ball?targetLabel(ball,'Ball'):'Ring height '+ring.z.toFixed(1)+' m'):
    k.hits?score:ball?'Boost to volley':air&&canFlip?'Jump again or flip':air?'Land to reset':k.jet?'Boosting':'Jump, then aim and flip')
  $('crewBar').firstElementChild.style.transform='scaleX('+k.boost+')'
  $('serveBall').disabled=!!(k.serveWait||k.stopping||k.blaze)
  textAt('serveTip',hint('fun','T',k.serveWait?k.serveWait.toFixed(1)+'s':touch?'Ready':'Toss ahead'))
  $('fly').disabled=!!(k.stopping||k.blaze)
  $('fly').classList.toggle('inUse',!!k.boosting&&!k.jet)
  textAt('flyText',air&&canFlip?'Jump ×2':'Jump')
  textAt('flyTip',hint('jump','Space',air&&canFlip?'Aim to flip':air?'Land first':'Hold to fly'))
  $('jetComet').disabled=!!(k.stopping||k.blaze)
  $('jetComet').classList.toggle('inUse',!!k.jet)
  textAt('jetTip',hint('engine','Shift',k.empty?'Release':air?touch?'Slide ↑ ↓':key('engine')?'Stick ↓ to lift':'S to lift':'Hold · '+Math.round(k.boost*100)+'%'))
  $('flipComet').disabled=!canFlip
  textAt('flipTip',hint('pit','X',k.flip?'Flipping':air&&!canFlip?'Land first':touch?'Steer or swipe':'Steer to aim'))
  textAt('parkText',park?'To circuit':'Stunt Park')
  textAt('parkTip',hint('park','G',park?'Return':'Free drive'))
  $('stuntPark').disabled=!!k.blaze
  textAt('ejectTip',hint('eject','Q',touch?'Auto respawn':'Respawn'))
  textAt('useText','Honk')
  textAt('useTip',k.hornWait?'Wait':key('gear')?'Actions → Stunts':touch?'Beep':'E · Beep')
  $('useKit').disabled=!!(k.hornWait||k.blaze)
  textAt('kartText',park?'To circuit':k.stopping?'Cancel exit':Kart.stopped(k)?'Hop out':'Brake & exit')
  textAt('kartTip',hint('car','F / K',park?'Return':k.stopping?'Braking':Kart.stopped(k)?'On foot':'Auto stop'))
  $('getKart').disabled=!!k.blaze
}
function gearHud(w,key,locked){
  const comet=w.kart&&me.kart?.comet
  const heli=w.kart&&me.kart?.fleet==='helicopter'
  $('flightActions').hidden=!(comet||heli)||locked
  if(heli)textAt('flyText','Climb')
  const available=!locked&&w.post&&!w.kart&&!w.scoot&&!w.camera&&w.ride==null
  $('openGear').hidden=!available
  const open=typeof gearOpen!=='undefined'&&gearOpen
  const dragging=me.rescue?.drag!=null,helped=me.rescue?.by!=null
  const reviving=me.rescue?.reviving!=null
  $('hud').classList.toggle('rescuing',dragging||helped||reviving)
  if(!available){
    if(open)setGear(false)
    return
  }
  const pad=key('gear')
  const label=(button,kb,extra)=>[pad?button:touch?'':kb,extra].filter(Boolean).join(' · ')
  textAt('gearTitle',label(pad,'Z',open?'Back':w.instrument?'Jam':'Gear'))
  const info=typeof Rescue!=='undefined'?Rescue.prompt(me,cars):null
  const patient=reviving&&Recovery.find(cars,me.rescue.reviving)
  const care=patient&&Recovery.tumbling(patient)?'Waiting for landing':patient?'Reviving #'+patient.number+' · '+Math.floor((patient.recovery?.progress||0)*100)+'%':'Reviving'
  textAt('gearTip',reviving?care:info?.revive?'Revive '+info.rescue:dragging?'Release driver':helped?'Stand up':w.instrument?
    open?'Tap a pad or hold':'Solos & fills':open?w.ttl?w.notice:'Trackside tools':touch?'Comet · Rescue · Rocket':'Rescue · Stunts · Music')
  if(!open||!info)return info
  const solo=canDrill()
  $('gearTray').classList.toggle('soloOff',!solo)
  $('startDrill').hidden=!solo
  const busy=Rescue.busy(me),blocked=w.jump||w.kit||busy
  $('startDrill').disabled=!!(w.safe||blocked)
  const waiting=me.kart&&(me.kart.burst||me.kart.blaze||!Kart.stopped(me.kart))
  $('getComet').disabled=!!(w.safe||blocked||waiting)
  $('sprayFire').disabled=!!(w.safe||blocked)
  $('dragDriver').disabled=!!(w.safe||w.kit||w.jump||me.rescue?.spray)
  textAt('rescueText',reviving?'Cancel':info.revive?'Revive':dragging?'Release':helped?'Stand up':'Rescue')
  if(typeof Rockets!=='undefined'){
    $('fireRocket').disabled=!Rockets.ready(me)
    textAt('rocketTip',label(key('gas'),'L',Rockets.prompt(me)))
  }
  textAt('cometTip',label(key('comet'),'1',w.safe?'Jump back':w.kit?'Hands full':waiting?'Wait':'Fly · Stunt Park'))
  textAt('drillTip',label(key('drill'),'6','Solo practice'))
  textAt('sprayTip',label(key('spray'),'2',info.spray))
  textAt('rescueTip',label(key('rescue'),'3',reviving?'Stop aid':dragging||helped?'Let go':info.rescue))
  for(const id of ['guitar','drums']){
    const playing=w.instrument===id
    $(id).disabled=!!blocked
    $(id).classList.toggle('inUse',playing)
    $(id).setAttribute('aria-pressed',String(playing))
    textAt(id+'Tip',label(key(id==='guitar'?'jump':'engine'),id==='guitar'?'4':'5',playing?'Stop':'Play'))
  }
  $('gearTray').classList.toggle('performing',!!w.instrument)
  $('gearTray').classList.toggle('percussion',w.instrument==='drums')
  $('playFill').hidden=$('jamPads').hidden=!w.instrument
  if(w.instrument){
    const guitar=w.instrument==='guitar'
    const styles=Jam.styles[w.instrument],pads=['comet','rescue','drill','spray']
    const tips=guitar?['Vibrato','Glide','Fast run','Twin lead']:['Around kit','Build','Rapid fire','Cymbals']
    for(let i=0;i<4;i++){
      const id='lead'+(i+1),active=w.phrase===i+1
      textAt('style'+(i+1),styles[i])
      textAt('leadTip'+(i+1),label(key(pads[i]),'7890'[i],active&&w.chaining?'Looping':tips[i]))
      $(id).classList.toggle('inUse',active)
    }
    textAt('fillText',guitar?'Guitar solo':'Drum fill')
    textAt('fillTip',label(key('fun'),'E',w.chaining&&w.autoSolo?'Chaining':'Hold to chain'))
    const elapsed=w.phrase?Math.max(0,w.beat-w.soloAt):w.beat%2
    const beat=Math.min(16,1+Math.floor(elapsed*8))
    const strip=$('beatStrip')
    if(strip.step!==beat){
      strip.step=beat
      strip.style.setProperty('--step',(beat*6.25)+'%')
    }
  }
  return info
}
function crewHud(w,key,locked,steal){
  const assist=gearHud(w,key,locked)
  const live=!locked&&!!w.post
  for(const id of ['crewInfo','footExtras','waveFlag','dashFoot','useKit','returnFoot'])$(id).hidden=!live
  $('crewScore').hidden=!me.crew
  const rivals=cars.filter(b=>b.human&&b!==me&&!b.finished)
  if(me.crew){
    let points='Crew '+me.crew.points+' pts'
    rivals.forEach((b,i)=>{points+=(i===1?'\n':' · ')+'#'+b.number+' '+TrackCrew.points(b)})
    textAt('crewScore',points)
  }
  if(!live)return
  const label=(action,keyboard)=>key(action)||(touch?'':keyboard)
  const hint=(action,keyboard,extra)=>[label(action,keyboard),extra].filter(Boolean).join(' · ')
  const dir=(from,to)=>{
    const x=to.t-from.t,y=roadGap(to,from)
    const arrow='→↗↑↖←↙↓↘'[(Math.round(atan2(y,x)*4/PI)+8)%8]
    return arrow+' '+Math.ceil(hypot(x,y))+' m'
  }
  function closest(locate){
    let driver,nearest=Infinity
    for(const b of rivals){
      const target=locate(b)
      if(!target)continue
      const distance=TrackCrew.distance(w,target)
      if(distance<nearest){nearest=distance;driver=b}
    }
    return driver
  }
  const fastest=key=>rivals.reduce((best,b)=>
    b.crew?.[key]&&(!best?.crew?.[key]||b.crew[key]<best.crew[key])?b:best,rivals[0])
  if(typeof Kart!=='undefined'){
    const k=me.kart,exit=w.kart,wait=Kart.waitForKart(me)
    const nearby=k&&!k.comet&&!k.fleet&&!k.d.out&&TrackCrew.distance(w,k)<2.8
    const still=k&&!k.blaze&&!k.burst&&Kart.stopped(k)
    const label=exit?k.stopping?'Cancel exit':still?'Hop out':'Brake & exit':nearby?'Get back in':k?'Call kart':'Go-kart'
    const tip=w.safe?'Jump back':w.kit?'Hands full':wait?Math.ceil(wait)+'s':k&&!still?'Moving':nearby?'Kart':k?'Bring here':'Spawn'
    textAt('kartText',label)
    if(!exit)textAt('kartTip',hint('kart','K',tip))
    $('getKart').disabled=!exit&&!!(w.safe||w.jump||w.kit||wait||k&&!still)
    if(exit){
      const speed=me.stock?Math.round(k.v/.44704)+' mph':Math.round(k.v*3.6)+' km/h'
      if(k.comet)return flightHud(k,key,speed)
      if(k.fleet==='helicopter'){
        const exitKey=hint('car','F / K','')
        textAt('kartText',k.stopping?'Cancel':still?'Hop out':'Land & exit')
        textAt('kartTip',exitKey||(k.stopping?'Hover':still?'On foot':'Auto'))
        $('fly').disabled=!!(k.stopping||k.d.out)
        $('fly').classList.toggle('inUse',k.vz>.1)
        textAt('flyTip',hint('jump','Space',k.z>=Helicopter.ceiling?'Max':'Hold'))
        textAt('useText',Helicopter.hud(k).action)
        textAt('useTip',hint('engine','E',k.z.toFixed(1)+' m'))
        $('useKit').disabled=!!k.d.out||!!k.stopping
        $('crewInfo').classList.toggle('ready',k.z>0&&!k.blocked&&!k.d.out)
        return
      }
      const seconds=n=>n?(n/1000).toFixed(2)+'s':'—'
      const left=clamp(Kart.distance-(k.s-k.start),0,Kart.distance)
      const roll=Damage.roll(k)
      const trouble=k.d.out||k.d.tires.some(t=>t>=.75)&&'Flat tire'||k.d.engine>.2&&'Engine trouble'||
        k.gravel&&'Gravel'||k.d.body>.32&&'Bent frame'||!k.clean&&'Contact'
      const name=k.d.out?(roll?.inverted&&k.retired>roll.land?'Upside down':roll?'Rollover':'Wrecked'):
        k.stopping?'Braking':k.reverse?'Reverse':'Kart'
      textAt('where',name+' · '+speed)
      // A phone in portrait can fit only one lane in the chase view.
      // Rotate the arrow with the kart, not the road.
      const call=k.fleet&&Fleet.dispatch(me,cars)
      const other=!call&&closest(b=>b.kart?.occupied&&!b.kart.park&&b.kart)
      if(call||other){
        const dest=call?call.where:other.kart
        const x=dest.t-k.t,y=roadGap(dest,k)
        const bearing=atan2(y,x)+k.yaw
        const arrow='→↗↑↖←↙↓↘'[(Math.round(bearing*4/PI)+8)%8]
        const label=call?call.label:(other.kart.fleet?Fleet.name(other.kart):other.kart.comet?'Comet':'Kart')+' '+other.number
        textAt('carDistance',arrow+' '+label+' · '+Math.ceil(hypot(x,y))+' m')
      }
      textAt('kartTip',hint('kart','K',k.d.out&&!still?'Wait for stop':k.stopping?'Braking':still?'On foot':'Auto stop'))
      textAt('crewTask',k.d.out?k.d.out:k.result?'200 m · '+seconds(k.result):'Kart dash · '+Math.ceil(left)+' m left')
      const rival=fastest('kartBest')
      textAt('crewHint',k.d.out?still?'Hop out to call a spare':'Wait for the kart to stop':
        k.result?'Best '+seconds(me.crew.kartBest)+(rival?' · #'+rival.number+' '+seconds(rival.crew?.kartBest):k.clean?' · Clean!':''):
        (k.time?k.time.toFixed(2)+'s · ':'')+(trouble||'Finish clean +5'))
      $('crewBar').hidden=!!k.d.out
      $('crewBar').firstElementChild.style.transform='scaleX('+(k.result?1:1-left/Kart.distance)+')'
      $('crewInfo').classList.toggle('ready',!!k.result&&!k.d.out)
      textAt('useText','Honk!')
      textAt('useTip',hint('engine','E',k.d.out?'Out':k.hornWait?'Wait':'Beep beep'))
      $('useKit').disabled=!!k.hornWait||!!k.d.out
      return
    }
  }
  if(typeof Midway!=='undefined'){
    const fun=Midway.prompt(me,cars)
    textAt('funText',fun.label)
    textAt('funTip',hint('fun','T',fun.tip))
    $('goFun').disabled=!fun.ready
  }
  textAt('scootText',w.scoot?'Dismount':me.stock?'Cooler':'Pit stool')
  textAt('scootTip',hint('scoot','G',w.scoot?'Stop':w.kit?'Hands full':w.safe?'On track':'60 m'))
  textAt('photoText',w.camera?'Snap!':'Camera')
  textAt('photoTip',hint('radio','V',w.shutter?'Reload':w.kit?'Hands full':!w.safe?'Vault first':w.camera?'Shoot':'Equip'))
  textAt('rideText',w.ride!=null?'Hop off':w.hail?'Cancel ride':'Hail ride')
  const pickup=closest(b=>TrackCrew.vacant(b,cars)&&b),friends=rivals.some(b=>!b.d.out)
  textAt('rideTip',hint('ride','J',w.ride!=null?'To rail':pickup?'#'+pickup.number:friends?'Friends':'AI'))
  $('getRide').disabled=!!w.jump
  $('goScoot').disabled=!!(w.safe||w.kit||w.jump)
  $('takePhoto').disabled=!!(!w.safe||w.kit||w.jump||w.shutter)
  $('goScoot').classList.toggle('inUse',!!w.scoot)
  $('takePhoto').classList.toggle('inUse',!!w.camera)
  $('getRide').classList.toggle('inUse',!!w.hail||w.ride!=null)
  textAt('dashText',w.scoot?'Boost':'Dash')
  if(w.ride!=null){
    const b=cars[w.ride]
    textAt('crewTask','Riding with #'+b.number+' · P'+position(b))
    textAt('crewHint',(me.stock?Math.round(b.v/.44704)+' mph':Math.round(b.v*3.6)+' km/h')+' · Hop off at any rail')
    $('crewBar').hidden=true
    return
  }
  const post=TrackCrew.nearestPost(w,cars),target=TrackCrew.target(w,cars)
  const supply=me.stock?'Tire':'Kit'
  const ready=w.kit?TrackCrew.near(w,target):TrackCrew.distance(w,post)<=2.4
  const atPost=ready&&!w.safe&&!w.jump
  const task=w.kit?TrackCrew.service(target):'Take '+supply.toLowerCase()
  $('useKit').disabled=!atPost
  textAt('useText',w.work?'Cancel work':w.kit?task:ready?task:supply+' post')
  textAt('useTip',hint('engine','E',w.safe?'Vault back':w.work?Math.floor(w.work*100)+'%':
    atPost?w.kit?'#'+target.number:'Collect':dir(w,w.kit?target:post)))
  if(w.scoot||w.camera){
    $('useKit').disabled=!!(w.hornWait&&w.scoot)
    textAt('useText',w.scoot?'Honk!':'Put away')
    textAt('useTip',hint('engine','E',w.scoot?(w.hornWait?'Wait':'Beep beep'):'Camera'))
  }
  for(const [name,id,tip,binding,keyboard] of [['dash','dashFoot','dashTip','gas','Shift'],['flag','waveFlag','flagTip','camera','Q']]){
    const wait=w[name+'Wait']
    $(id).disabled=wait>0||!!w.jump
    $(id).classList.toggle('inUse',!!w[name])
    textAt(tip,w[name]?'Active '+w[name].toFixed(1)+'s':wait?'Ready in '+Math.ceil(wait)+'s':
      hint(binding,keyboard,name==='flag'?(cars.some(c=>!c.human)?'Slow AI':'Warn drivers'):'1.25s'))
  }
  $('returnFoot').hidden=!$('enterCar').hidden
  $('returnFoot').disabled=!!w.jump
  textAt('returnText',w.returning?'Cancel':'Return')
  textAt('returnTip',hint('brake','R',w.returning?w.returning.toFixed(1)+'s':'Stand still'))
  const aim=TrackCrew.aim(w,cars)
  const dispute=typeof Temper!=='undefined'&&Temper.challenger(me,cars)
  let title,detail,progress=0
  if(steal){
    const attempt=w.theft,parked=steal.isKart?!cars[steal.ownerId]?.walk?.kart:!!steal.walk
    const off=steal.engineOff,team=steal.kind==='chariot',pod=steal.kind==='pod'
    const machine=steal.isKart?(steal.fleet?Fleet.name(steal):steal.comet?'Comet':'Kart'):steal.kind==='bike'?'Bike':team?'Chariot':pod?'Pod':steal.stock?'Stock':steal.kind==='atv'?'ATV':steal.kind==='prototype'?'Prototype':steal.kind==='rally'?'Rally':steal.kind==='tuner'?Roster.tuner(steal.tunerModel).name:'Formula'
    const stage=attempt?.phase
    const wire=team?'Take reins':pod?'Sync pod':'Hotwire'
    const step=stage==='wire'?wire:stage==='pull'?'Pull driver':stage?'Take ride':!parked?'Hijack':off?wire:'Steal'
    const bind=label('car','F')
    const hold='Hold'+(bind?' '+bind:'')
    const wait=attempt?Math.max(0,attempt.duration-attempt.age).toFixed(1)+'s':''
    textAt('theftText',step)
    textAt('theftTip',hold+(wait?' · '+wait:''))
    title=machine+' #'+steal.number+' · '+(attempt?step:parked?'Vacant':'Occupied')
    detail=attempt?(stage==='pull'&&off?wire+' next · Keep holding':'Release to cancel')+
      ' · '+wait:off?'Off · '+wire+' required':team?'Ready to run':pod?'Powered up':'Running · No hotwire'
    if(attempt)progress=clamp(attempt.age/attempt.duration,0,1)
  }else if(w.instrument){
    const name=w.instrument==='guitar'?'Guitar':'Drums'
    const action=w.instrument==='guitar'?'Guitar solo':'Drum fill'
    const style=Jam.styles[w.instrument][w.phrase-1]
    title=name+' '+(w.part+1)+' · '+(style||'120 BPM')
    detail=!sfx?'Sound off · Open Actions':style?(w.chaining?'Chaining':'Playing')+' · Take '+(w.take+1)+'/4':
      (typeof gearOpen!=='undefined'&&gearOpen?'Tap for a bar · Hold to chain':hint('engine','E',action))
    progress=style?clamp((w.beat-w.soloAt)/2,0,1):w.beat%2/2
    $('useKit').disabled=false
    textAt('useText',action)
    textAt('useTip',hint('engine','E',w.chaining?'Chaining':'Hold to chain'))
  }else if(dispute){
    title='#'+dispute.number+' wants a word'
    const open=typeof gearOpen!=='undefined'&&gearOpen
    detail=open?'Close Gear to shove back':'Shove back or run'
    $('useKit').disabled=false
    textAt('useText','Shove back')
    textAt('useTip',hint('engine','E','#'+dispute.number))
  }else if(assist?.hint||assist&&typeof gearOpen!=='undefined'&&gearOpen&&!w.work&&!w.returning){
    title=w.ttl?w.notice:assist.hint||(w.kit?'Deliver supplies first':w.safe?'Jump back for vehicles & rescue':'Trackside gear')
    detail=w.ttl&&assist.hint?assist.hint:me.rescue?.drag!=null?'Clear wreck by 4 m':me.rescue?.by!=null?'Move to stand up':
      assist.spray==='Refill'?'Refill at post · '+dir(w,post):assist.hint?'Gear · Spray or rescue':'Spray within 7 m · Pull within 3.6 m'
  }else if(w.work){
    title=task+' · #'+target.number
    detail='Stay still · '+(w.elapsed||0).toFixed(1)+'s'
    progress=w.work
  }else if(w.returning){
    title='Returning to #'+me.number
    detail='Move to cancel'
    progress=1-w.returning/2.25
  }else if(w.scoot){
    const racing=w.toyDistance<60,name=me.stock?'Cooler Cup':'Stool GP'
    const other=(racing&&closest(b=>b.walk?.scoot&&b.walk))||fastest('sprint')
    const best=n=>n?(n/1000).toFixed(2)+'s':'—'
    title=w.ttl?w.notice:racing?name+' · '+Math.ceil(60-w.toyDistance)+' m left':name+' · '+w.toyTime.toFixed(2)+'s'
    if(racing){
      const opponent=other?'#'+other.number+' '+(other.walk?.scoot?Math.ceil(60-other.walk.toyDistance)+' m left':best(other.crew?.sprint)):'Cat · 5.00s'
      detail=w.toyTime?w.toyTime.toFixed(2)+'s  /  '+opponent:other?'Run forward · Best time wins':'Beat the cat · 5.00s'
    }else if(other){
      detail='Best '+best(me.crew.sprint)+' · #'+other.number+' '+best(other.crew?.sprint)
    }else{
      detail=(w.toyTime<5?'You beat the cat!':'Outpaced by a cat.')+' · Best '+best(me.crew.sprint)
    }
    progress=w.toyDistance/60
  }else if(w.camera){
    const targets=TrackCrew.photoTargets(w,cars)
    title=w.ttl?w.notice:targets.length?'In frame · '+targets.map(b=>'#'+b.number).join(' '):'Waiting for a car'
    detail=me.crew.photos+(me.crew.photos===1?' photo':' photos')+' · Catch a new car or pack'
  }else if(w.hail){
    title=pickup?'Pickup requested · #'+pickup.number:'Catching a ride'
    detail=pickup?dir(w,pickup)+' · They must slow and accept':
      friends?'Waiting for an available driver':'Joining the nearest moving car'
  }else if(w.ttl){
    title=w.notice
    detail=w.kit?'Deliver to #'+target.number+' · '+dir(w,target):'Runs '+me.crew.runs+' · Hits '+me.crew.hits+' · Flags '+me.crew.flags
  }else if(w.safe){
    title='Behind the wall'
    detail='Take photos or flag down traffic'
  }else if(w.kit){
    title=ready?task+' · #'+target.number:'To #'+target.number+' · '+dir(w,target)
    detail=(ready?'Stop and use supplies':'Help any parked driver')+' · '+(w.elapsed||0).toFixed(1)+'s'
  }else if(aim){
    title=(aim.d>=8?'Long shot':'Target lined up')+' · '+(aim.d>=8?5:3)+' pts'
    detail=hint('pit','H','Throw helmet')
  }else{
    title=ready?'Collect supplies':supply+' post · '+dir(w,post)
    detail=ready?'Bring them to a parked car':w.thrown?'Grab supplies or find helmet':'Face target from 4–11 m to throw'
  }
  if(me.rescue?.reviving!=null){
    const patient=Recovery.find(cars,me.rescue.reviving)
    title=patient?'Reviving #'+patient.number:'Reviving'
    detail=patient&&Recovery.tumbling(patient)?'Waiting for landing':'Stay still · Move to cancel'
    progress=patient?.recovery?.progress||0
  }else if(assist?.revive&&!w.instrument&&!w.theft){
    title=w.ttl&&w.notice==='Revive cancelled'?w.notice:assist.hint
    const revive=key(typeof gearOpen!=='undefined'&&gearOpen?'rescue':'ride')
    detail=revive?revive+' · Stay still':touch?'Gear · Revive':'Press 3 · Stay still'
    progress=0
  }
  textAt('crewTask',title)
  textAt('crewHint',detail)
  $('crewBar').hidden=!progress
  $('crewBar').firstElementChild.style.transform='scaleX('+progress+')'
  $('crewInfo').classList.toggle('ready',!!aim||!!w.work||!!w.returning||!!atPost)
}
function trackside(){
  const w=me.walk
  if(!w)$('hud').classList.toggle('fiveOn',false)
  $('hud').classList.toggle('karting',!!w?.kart)
  $('hud').classList.toggle('passenger',w?.ride!=null)
  $('hud').classList.toggle('shooting',!!w?.camera)
  $('hud').classList.toggle('scooting',!!w?.scoot)
  const rider=Online.active&&!Online.ended&&TrackCrew.hail(me,cars)
  $('giveRide').hidden=!rider
  if(rider){
    const d=TrackCrew.distance(rider.walk,me),can=TrackCrew.canCollect(me,rider.walk)
    $('giveRide').disabled=!can
    const key=Controller.key('ride')||(touch?'Tap':'J')
    textAt('giveRide','#'+rider.number+(can?' · '+key+' to pick up':d>12?' needs a ride · '+Math.ceil(d)+' m':' · Slow for pickup'))
  }
  const option=chaosActive()&&typeof theftOption==='function'&&theftOption()
  const defend=option&&(!w||w.kart)&&option.walk?.theft
  const steal=!defend&&option
  $('stealRide').hidden=!steal
  $('resistTheft').hidden=!defend
  if(defend){
    const key=typeof Controller!=='undefined'&&Controller.key?.('car')||(touch?'':'F')
    const left=Math.max(0,defend.duration-defend.age).toFixed(1)
    textAt('resistText','Hijack! · '+left+'s')
    textAt('resistTip','Drive away or hold'+(key?' '+key:'')+' to resist')
    $('resistTheft').style.setProperty('--resist',Math.round(100*(defend.resist||0)/.9)+'%')
  }
  $('leaveCar').hidden=!!defend||count>0||Online.ended||!Foot.canExit(me)
  $('leaveTip').hidden=!chaosActive()||me.d.out
  if(!$('leaveCar').hidden&&chaosActive()&&!me.d.out){
    textAt('leaveTip',me.engineOff?'Off · Slower to steal':me.kind==='chariot'?'Ready · Easy to steal':'Running · Easy to steal')
  }
  $('hud').classList.toggle('walking',!!w)
  $('spectator').hidden=!w
  if(!w)return
  const hit=w.hit,locked=hit||!!w.gust||Online.ended
  $('hud').classList.toggle('safe',w.safe)
  $('hud').classList.toggle('struck',locked)
  const ds=roadGap(me,w),dt=me.t-w.t
  const distance=Math.round(hypot(ds,dt))
  const arrow=abs(ds)>abs(dt)?(ds>0?'↑':'↓'):(dt>0?'→':'←')
  const rescue=me.recovery,v=rescue?.truck,helper=cars[rescue?.by]
  const called=v&&!['return','leave'].includes(v.stage)
  const progress=Math.floor((rescue?.progress||0)*100)
  $('callMedic').hidden=!hit||Online.ended
  if(hit&&!Online.ended){
    const key=typeof Controller!=='undefined'&&Controller.key?.('jump')||(touch?'':'R')
    const status=helper?'#'+helper.number+' helping · '+progress+'%':
      v?.stage==='wreck'?'Medic down · Backup coming':rescue?.queued?'Medic requested':
      !called?'Call AI medic'+(key?' · '+key:''):
      v.stage==='drive'?'Medic en route · '+Math.ceil(TrackCrew.distance(w,v))+' m':
      v.stage==='park'?'Medic parking':v.stage==='walk'?(v.stretcher?'Stretcher approaching':'Medic approaching'):
      v.stage==='carry'?'Carrying to safety · '+progress+'%':
      v.stage==='aid'&&v.stretcher?'Preparing stretcher · '+progress+'%':
      v.stage==='aid'?'Getting you up · '+progress+'%':'Medic returning'
    textAt('medicStatus',status)
    textAt('medicHint',helper||v?.stage==='aid'||v?.stage==='carry'?'3 s protection after revival':
      called&&v.stretcher?'Two paramedics will carry you clear':called?'The medic will reach you on foot':
      rescue?.queued?'Waiting for a clear lane':Online.active?'Another player can revive you':'A rescue car will pull over')
    $('callMedic').disabled=!!(helper||called||rescue?.queued)
    $('callMedic').style.setProperty('--aid',progress+'%')
  }
  const runaway=me.rig?.runaway
  const ride=me.kind==='chariot'?'Team':me.kind==='pod'?'Pod':me.kind==='bike'?'Bike':'Car'
  textAt('where',hit?'Driver down':Online.ended?'Session ended':w.gust?'Out of bounds':runaway>0?'Runaway · '+runaway.toFixed(1)+'s':w.ride!=null?'Passenger':w.jump?'Jumping':w.safe?'Behind wall':'Live track')
  const down=runaway>0?'Runaway · '+runaway.toFixed(1)+'s':me.rig&&me.d.out&&me.d.out!=='Driver hit'?
    Damage.status(me):called||helper||rescue?.queued?'Help on the way':'Awaiting help'
  textAt('carDistance',Online.ended?'Race over':w.gust?(w.gust.age<w.gust.air?'↑ '+Math.round(w.z)+' m':'Touchdown!'):hit?down:arrow+' '+ride+' '+me.number+' · '+distance+' m')
  $('enterCar').hidden=locked||!Foot.canEnter(me)
  $('jumpWall').disabled=!Foot.canJump(me)
  textAt('jumpText',w.safe?'Jump back':'Jump wall')
  const key=name=>typeof Controller!=='undefined'?Controller.key?.(name):''
  textAt('jumpTip',w.jump?'In air':$('jumpWall').disabled?'Get closer':key('jump')||(touch?'Vault':'Space'))
  const h=me.helmet,get=w.thrown&&Helmet.canPickup(me)
  $('throwHelmet').disabled=locked||!(get||Helmet.canThrow(me))
  textAt('throwText',w.thrown?'Pick up':'Throw helmet')
  let tip=key('pit')||(touch?'Face to aim':'H')
  if(w.thrown&&h){
    const along=roadGap(h,w),across=h.t-w.t
    const dir=abs(along)>abs(across)?(along>0?'↑':'↓'):(across>0?'→':'←')
    const otherSide=h.safe!==w.safe||w.safe&&h.t*w.t<0
    tip=get?(key('pit')?key('pit')+' · Wear':touch?'Wear helmet':'H · Wear'):dir+' '+Math.ceil(hypot(along,across))+' m'+(otherSide?' · Wall':'')
  }
  if(!w.thrown&&w.post&&TrackCrew.aim(w,cars))tip=[key('pit')||(touch?'':'H'),'On target'].filter(Boolean).join(' · ')
  textAt('throwTip',tip)
  crewHud(w,key,locked,steal)
  if(typeof Football!=='undefined')footballHud(w,key,locked)
  if(typeof Recovery!=='undefined'&&Recovery.witness){
    const patient=!locked&&Recovery.witness(me,cars)
    $('reportInjury').hidden=!patient
    if(patient)textAt('injuryTip',(touch?'':'⇧R · ')+'#'+patient.number+' · '+Math.ceil(TrackCrew.distance(w,patient.walk))+' m')
  }
}
function footballHud(w,key,locked){
  const pass=$('footballPass'),next=$('footballTarget'),score=$('fiveScore')
  const f=Football.state(cars),m=f?.match,b=f?.ball
  const side=Football.team(m,me.id),joined=side>=0,own=b?.owner===me.id
  const ready=!locked&&Football.ready(me),onField=joined&&ready
  const binding=key('fun')||(touch?'':'B')
  const tip=(button,text)=>[button,text].filter(Boolean).join(' · ')
  pass.hidden=next.hidden=true
  score.hidden=!onField
  $('hud').classList.toggle('fiveOn',onField)
  if(joined&&!onField)return
  if(joined){
    const live=m.phase==='live',set=m.phase==='set',final=m.phase==='final'
    const offense=m.possession===side,caller=live&&m.call>0&&m.ask===me.id
    const action=Football.command(me,cars),qb=own&&m.qb===me.id&&!m.passed
    const target=qb&&Football.target(cars,me),to=target?'#'+target.number:''
    const down=['Return','1st down','2nd down','3rd down','4th down'][m.down]
    const seconds=Math.max(0,Math.ceil(14-m.age))
    const team=Football.names[m.possession],dir=m.possession?' ↓':' ↑'
    const carrier=Football.actor(cars,b?.owner)
    const result=carrier&&m.note!=='Snap!'?m.note+' · #'+carrier.number:m.note
    const hint=final?m.note:m.phase==='break'?m.note+' · '+team+dir+' next':
      set?own?tip(binding,'Snap when ready'):m.cadence?
        'Snap in '+Math.max(1,Math.ceil(m.cadence-m.age)):'Waiting for snap':
      m.flash>0?result:b?.flight?m.note:b?.owner==null?'Recover the loose ball':
      !offense?'Tag the ball carrier':own?m.passed?'Run to the end zone':m.call>0?
        '#'+Football.actor(cars,m.ask)?.number+' calls for a pass':target?'Run or throw to '+to:'Choose a receiver':
      caller?'Calling for the ball':m.passed?'Follow the runner':'Get open for a pass'
    textAt('fiveHome',String(m.score[0]))
    textAt('fiveAway',String(m.score[1]))
    textAt('fiveCyan',side===0?'Cyan · You':'Cyan')
    textAt('fiveOrange',side===1?'You · Orange':'Orange')
    textAt('fiveDown',final?'Final':down)
    textAt('fiveClock',live?seconds+'s left':final?'5 on 5':set?'First to 2':'Regroup')
    textAt('fiveStatus',(final||m.phase==='break'?'':team+dir+'  ·  ')+hint)
    score.classList.toggle('orangeBall',m.possession===1)
    score.classList.toggle('whistle',final||m.phase==='break')
    score.classList.toggle('urgent',live&&seconds<=4)
    if(!live){$('dashFoot').disabled=true;textAt('dashTip',final?'Final':'After snap')}
    if(qb&&(set||live)){
      next.hidden=false
      textAt('targetTip',tip(key('pit')||(touch?'':'V'),to||'Choose'))
    }
    if(action){
      pass.hidden=false
      pass.disabled=action==='football'&&(own?!target:m.call>0)
      textAt('footballText',set?'Snap':own?'Throw':caller?'Called':'Call')
      textAt('footballTip',tip(binding,set?'Start play':own?to||'Pick WR':'For pass'))
    }else textAt('footballText','Football')
    return
  }
  if(!f||!ready)return
  const canHelp=Recovery.inReach(me,cars)
  if(m){
    if(!canHelp&&TrackCrew.distance(w,m)<25&&!w.ttl){
      textAt('crewTask','5v5 · Cyan '+m.score[0]+' – '+m.score[1]+' Orange')
      textAt('crewHint',touch||key('gear')?'Actions → Activities → Join 5v5':'Join 5v5 · X')
    }
    return
  }
  if(!b||TrackCrew.distance(b,w)>36)return
  if(own){
    const receiver=Football.target(cars,me)
    pass.hidden=pass.disabled=false
    textAt('footballText','Throw')
    textAt('footballTip',tip(binding,receiver?'#'+receiver.number:'Aim to lob'))
  }
  if(canHelp)return
  textAt('crewTask',own?'Football · Your ball':b.flight?'Pass in the air':b.owner==null?'Loose ball':'Football · #'+Football.actor(cars,b.owner).number)
  textAt('crewHint',own?'Face a runner and throw':b.owner==null&&!b.flight?'Run over it to pick up':'Move under the ball to catch')
  $('crewBar').hidden=true
}
function machineHud(){
  const active=(me.kind==='chariot'||me.kind==='pod'||me.kind==='bike')&&!me.walk&&!me.d.out
  $('chaosPower').hidden=!active
  $('chaosBoost').hidden=!active||!touch
  if(!active)return false
  const team=me.kind==='chariot',bike=me.kind==='bike',move=team?'Surge':bike?'Wheelie':'Boost'
  const contact=team&&!(typeof timed!=='undefined'&&timed)&&!(typeof raceRules!=='undefined'&&raceRules==='competitive')?'Bash':bike&&chaosActive()?'Kick':''
  const moves=contact?move+' / '+contact:move
  const name=me.bash&&contact?contact:me.winded?'Rest':touch||me.boosting?move:moves
  const key=typeof Controller!=='undefined'&&Controller.key?.('jump')||(touch?'':'Space')
  textAt('chaosPower',bike&&me.moto?.crash?'Auto recovery':name+' '+Math.round(100*me.energy)+'%'+(key?' · '+key:''))
  textAt('chaosBoost',moves)
  return true
}
const unitNames={patrol:'Patrol',interceptor:'Interceptor',tank:'Tank',block:'Roadblock',heli:'Helicopter'}
function policeHud(){
  const law=chaosActive()&&me.law,button=$('callPolice')
  button.hidden=!law||count>0||Online.ended||typeof Police==='undefined'
  if(button.hidden)return
  const stars=law.stars,wait=Math.ceil(law.wait)
  const pad=typeof Controller!=='undefined'&&Controller.key?.(gearOpen?'gear':'radio')
  const key=pad?(gearOpen?' · Close Gear':' · Hold '+pad):touch?'':' · O'
  const title=wait?'Call again · '+wait+'s':'Call Police'+key
  let active=0,closest=Infinity,role=''
  const self=me.walk?.kart&&me.kart||me.walk||me
  for(const unit of law.units){
    if(unit.wreck>=0)continue
    active++
    const d=TrackCrew.distance(self,unit)
    if(d<closest){closest=d;role=unit.role}
  }
  const nearby=active?(unitNames[role]||'Patrol')+' '+Math.ceil(closest)+' m':''
  const status=law.ttl>0&&law.notice?law.notice:
    stars&&law.fade>0&&(!law.seen||law.fade<Police.fadeSeconds)?'Lose 1 star in '+Math.ceil(law.fade)+'s':
    stars&&law.seen?'Spotted'+(nearby?' · '+nearby:''):nearby||(stars?'Searching':'')
  textAt('litStars','★'.repeat(stars))
  textAt('emptyStars','☆'.repeat(6-stars))
  textAt('dispatch',title)
  textAt('radioStatus',status)
  button.disabled=!Police.canCall(me)
  button.classList.toggle('pursuit',!!stars)
  const description=title+'. Wanted level '+stars+' of 6. '+status
  if(button.getAttribute('aria-label')!==description)button.setAttribute('aria-label',description)
}
function loadoutHud(){
  const tray=$('loadout')
  tray.hidden=!(chaosActive()&&typeof canUseWeapon==='function'&&canUseWeapon())
  if(tray.hidden)return
  const gun=selectedWeapon==='pistol'||selectedWeapon==='machine'
  const wait=me.combat?.wait||0
  const key=(name,defaultKey)=>typeof Controller!=='undefined'&&Controller.key?.(name)||(touch?'':defaultKey)
  const next=key('weapon','N'),fire=key('fire','U')
  textAt('weaponName',chaosWeapons[selectedWeapon])
  textAt('weaponTip',next?next+' · Switch':'Tap to switch')
  textAt('fireName',gun?'Fire':'Drop')
  textAt('fireTip',!gun&&wait>0?wait.toFixed(1)+'s':(gun?'Hold':fire?'Press':'Tap')+(fire?' '+fire:''))
  $('useWeapon').classList.toggle('cooling',!gun&&wait>0)
}
function drawHud(throttle=0){
  const comet=me.walk?.kart&&me.kart?.comet&&me.kart
  $('hud').classList.toggle('helicopter',!!me.walk?.kart&&me.kart?.fleet==='helicopter')
  $('hud').classList.toggle('comet',!!comet)
  $('hud').classList.toggle('inPark',!!comet?.park)
  $('hud').classList.toggle('blazing',!!comet?.blaze)
  $('hud').classList.toggle('rebuilding',!!(comet?.pilot||comet?.burst||comet?.reboot))
  trackside()
  policeHud()
  loadoutHud()
  if(typeof RolesUI!=='undefined')RolesUI.draw(me,cars)
  if(typeof RaceDesk!=='undefined')RaceDesk.hud()
  $('hud').classList.toggle('mounted',typeof cameraMode==='string'&&cameraMode==='onboard'&&!me.d.out&&!me.walk)
  if(!$('map').hidden)drawMap()
  $('profile').hidden=count>-.45||!!me.d.out||!!me.walk
  if(!$('profile').hidden)drawProfile()
  if(!me.stageSplits&&(typeof timed==='undefined'||!timed)){
    textAt('fieldSize',me.d.out?'':'/'+cars.length)
    textAt('place','P'+position());textAt('timer',time())
  }
  textAt('speedUnit',me.stock?'mph':'km/h')
  textAt('speedNum',String(Math.round(me.stock?me.v/.44704:me.v*3.6)))
  const active=machineHud()
  // The center line is upright. The bar follows the bike, even when
  // countersteer has already moved the thumbstick in the other direction.
  const moto=active&&me.kind==='bike'&&!me.pit&&!me.reverse&&me.moto
  let advice='',meter=$('bikeLean')
  if(moto){
    if(!meter){
      $('chaosPower').insertAdjacentHTML('afterend','<div id="bikeLean">Lean<i></i></div>')
      meter=$('bikeLean')
    }
    meter.style.setProperty('--bank',Math.round(moto.lean*100)/100)
    const risk=max(moto.risk,moto.wobble,moto.front,abs(moto.slip))
    meter.classList.toggle('close',risk>.37)
    meter.classList.toggle('lost',!!moto.crash||risk>.72)
    if(moto.crash)advice=moto.age>.4&&moto.down<1?'Remounting':moto.crash==='high'?'Highside':'Lowside'
    else if(moto.wobble>.22)advice='Wobble · Steady bars'
    else if(abs(moto.slip)>max(.28,moto.front))advice='Rear slide · Ease off slowly'
    else if(moto.front>.28)advice=throttle<-.15?'Front slip · Ease brake':'Front slip · Lean less'
    else if(moto.risk>.58)advice='Grip limit · Lean less'
  }
  if(meter&&meter.hidden===!!moto)meter.hidden=!moto
  $('hud').classList.toggle('ridingBike',!!moto)
  textAt('gear',me.d.out?'–':me.reverse?'R':me.engineOff?'N':me.trans?String(me.trans.gear):active?(me.boosting?'▲':''):String(me.gear||1))
  const powerBar=active&&!me.trans
  const revs=me.trans?me.trans.rev:powerBar?me.energy:me.rpm?clamp(me.rpm/RaceAudio.limitFor(me.kind,me.stock,me.tunerModel),0,1):0
  $('rpm').style.transform='scaleX('+revs+')'
  $('rpm').style.background=(powerBar?revs<.18:revs>(me.trans?.98:.95))?'#ff7351':'var(--lime)'
  const msg=Damage.status(me),condition=me.rig&&Damage.condition(me)
  $('status').hidden=!(msg||condition)||!!me.walk||!!condition&&count>0
  $('status').classList.toggle('rig',!!condition||me.kind==='bike')
  $('status').classList.toggle('soundRig',!!condition&&!msg)
  if(!$('status').hidden){
    monitor(me.d)
    const heat=me.kind!=='chariot'&&me.d.heat>.05&&!me.d.out?' · '+Math.round(me.d.heat*100)+'% heat':''
    textAt('fault',(condition?condition+(msg?'\n':''):'')+msg+heat)
  }
  const p=at(me.s)
  const pit=Garage.hud()
  const off=circuit==='talladega'?me.t< -7.4:circuit==='indy'?me.t<-(p.halfWidth+1):abs(me.t)>(p.halfWidth??8.6)
  const warn=pit|| (me.d.out?'Retired':me.engineOff&&throttle>0?(me.kind==='chariot'?'Tap TEAM to go':'Engine off · Tap '+(me.kind==='pod'?'POD':me.kind==='bike'?'BIKE':me.kind==='atv'?'ATV':me.kind==='prototype'?'V6':me.kind==='rally'?'I4':me.kind==='tuner'?Roster.tuner(me.tunerModel).motor:me.stock?'V8':'V10')):cos(me.yaw)<-.25?'Wrong way':me.gravel?'Gravel · low grip':off?(circuit==='talladega'?'Apron':'Off track'):
    me.v>p.safe-2&&p.safe<85?'Brake':'')
  showLights()
  stockSpotter()
  if(me.stageSplits)$('caution').hidden=true
  else showFlag()
  $('warning').classList.toggle('bikeAdvice',!!advice)
  $('warning').classList.toggle('bikeFall',!!moto?.crash)
  textAt('warning',count>0?'':advice||warn)
  if(typeof Timing!=='undefined')Timing.hud()
  if(typeof StageUI!=='undefined')StageUI.hud()
}
function carReport(){
  const list=Damage.report(me)
  const visitor=me.kind==='chariot'||me.kind==='pod'||me.kind==='bike'
  const crash=me.breaks?.[0]
  const historic=me.stock&&Roster.legend(me.livery)
  textAt('damageHead','#'+me.number+' · '+(historic?historic.team:me.team)+' / '+me.d.level)
  $('stint').style.textTransform=crash?.wall?'none':''
  const stint=crash?.wall?Math.round(hypot(crash.along,crash.across)/.44704)+' mph · Wall impact':visitor?Math.round(me.energy*100)+(me.kind==='chariot'?'% stamina':me.kind==='bike'?'% energy':'% boost'):me.compound+' · '+Math.round(Strategy.life(me)*100)+'% left'+(me.stageSplits?'':' · '+me.stops+' stop'+(me.stops===1?'':'s'))+
    (me.bestLap?' · Best '+time(me.bestLap):'')
  textAt('stint',me.rig?stint+' · '+Damage.condition(me):stint)
  textAt('condition',list.shift()||'No damage')
  const carry=visitor?[]:Strategy.persistent(me)
  const repair=Strategy.serviceTime(me,true)
  const severe=me.d.out||me.finished
  const assessment=me.d.broken?'':carry.length?'Lasting damage · '+carry.join(', '):''
  const repairable=!severe&&canBox(me)&&(repair>(me.stock?9.5:2.5)||me.d.tires.some(x=>x>.01))
  const crew=me.crew
  const stat=(n,word)=>n+' '+word+(n===1?'':'s')
  const note=crew?['Crew '+stat(crew.points,'pt'),stat(crew.runs,'run'),stat(crew.assists,'assist'),stat(crew.hits,'hit'),stat(crew.photos,'photo')].join(' · ')+(crew.sprint?' · 60 m '+(crew.sprint/1000).toFixed(2)+'s':'')+
    (crew.kartBest?' · Kart 200 m '+(crew.kartBest/1000).toFixed(2)+'s':'')+
    (crew.best?' · Best delivery '+(crew.best/1000).toFixed(2)+'s':''):''
  const steals=chaosActive()&&me.steals?stat(me.steals,'ride')+' stolen':''
  textAt('repairReport',[steals,note,repairable?'Tires + repairs · '+repair.toFixed(1)+' s':'',assessment].filter(Boolean).join('\n'))
  $('condition').style.color=me.d.out?'#ff8c58':list.length?'#ffce7b':''
  $('issues').replaceChildren(...list.map(s=>{
    const item=document.createElement('li');item.textContent=s;return item
  }))
}
function inspectCar(t){
  const ctx=$('closeup').getContext('2d')
  ctx.resetTransform();ctx.clearRect(0,0,360,620)
  if(me.kind==='chariot'||me.kind==='pod'||me.kind==='bike'){
    ctx.translate(180,310)
    ChaosArt.preview(ctx,me,t,me.kind==='chariot'?69:me.kind==='bike'?115:75)
    return
  }
  const lost=me.d.broken||0,both=(lost&9)===9
  const k=me.kind==='atv'?185:both?154:lost&9?110:96
  ctx.translate(180,310+(both?0:lost&1?-82:lost&8?82:0));ctx.scale(k,k);ctx.rotate(.08)
  CarArt.draw(ctx,me,t)
  if(!lost)CarArt.effects(ctx,me,t)
}
