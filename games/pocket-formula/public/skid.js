'use strict'

// Rubber, scorches and hoofprints share a capped pool of world-space
// segments. Old marks stay on the ground as the camera turns.
const Skid=(()=>{
  const {min,max,abs,sin,cos}=Math
  const unit=n=>max(0,min(1,n))
  const rubber='#090c10',scorch='#321811',hoof='#141017'
  const tracks=Array.from({length:1536},()=>({a:{},b:{}}))
  const strokeBudget=384
  const glow=Array.from({length:strokeBudget/3},()=>({}))
  let cursor=0,count=0,now=0,trails=new WeakMap()
  function reset(){
    cursor=count=now=0
    trails=new WeakMap()
  }
  function record(x0,y0,x,y,s,width,opacity,ink){
    const line=tracks[cursor]
    line.a.x=x0;line.a.y=y0;line.b.x=x;line.b.y=y
    line.width=width;line.opacity=opacity;line.ink=ink
    line.s=s;line.time=now
    cursor=(cursor+1)%tracks.length
    count=min(count+1,tracks.length)
  }
  function trace(w,x,y,level,width,s,limit,ink=rubber){
    if(w.active){
      const d2=(x-w.x)**2+(y-w.y)**2
      if(d2<1.2)return
      if(d2<limit)record(w.x,w.y,x,y,s,width,.16+level*.6,ink)
    }
    w.x=x;w.y=y;w.active=true
  }
  function step(c,dt,throttle,time){
    now=time
    c.tireSlip=0
    // A network seat can change vehicles in place.
    let trail=trails.get(c)
    if(!trail||trail.id!==c.vehicleId||trail.kind!==c.kind){
      trail={id:c.vehicleId,kind:c.kind,wheels:[{},{},{},{}]}
      trails.set(c,trail)
    }
    if(c.kind==='chariot'){
      const previous=trail.s
      trail.s=c.s
      if(typeof CircusTeams==='undefined'||c.v<3||c.finished||c.d.out||c.skating||c.slide)return
      const id=(c.teamIndex??c.id??0)%8
      CircusTeams.hoofprints(c.s,previous,id,c.rig?.horses??15,(side,z,lag)=>{
        const p=point(c.s-lag,c.t),a=p.a+c.yaw,dx=cos(a),dy=sin(a)
        // Match the centred circuit hull to the arena's axle origin.
        const along=(z-2.2)*1.12
        const x=p.x+along*dx-side*dy,y=p.y+along*dy+side*dx
        record(x,y,x+.11*dx,y+.11*dy,c.s-lag,0,.68,hoof)
      })
      return
    }
    const wheels=trail.wheels
    const speed=unit((c.v-3)/12)
    if(!speed||c.jumpZ>0||c.z>0||c.gravel||abs(c.t)>9.5||c.finished||c.pit){
      for(const wheel of wheels)wheel.active=false
      return
    }
    // Motion across the road while pointing into a corner is normal.
    // Only the sideways component in excess of that heading is sliding.
    const spin=c.skating
    const lateral=spin?c.u*cos(c.yaw)-spin.along*sin(c.yaw):c.u-(c.reverse?-1:1)*c.v*sin(c.yaw)
    const brake=c.d.out?0:unit((-throttle-.72)/.28)*unit((c.v-19)/34)
    const overload=unit((abs(c.steer||0)-.86)/.14)*unit((c.v-38)/28)
    // At 22.5 snapshots/sec a boosted pod moves over 5 m per update.
    // Accept normal travel at that cadence, still break on teleports.
    const limit=max(10,(.5+min(.075,dt)*c.v*1.35)**2)
    const p=point(c.s,c.t),a=p.a+c.yaw,dx=cos(a),dy=sin(a)
    if(c.kind==='pod'){
      const engines=c.d.out||c.engineOff||c.walk?0:c.rig?.engines??3
      const heat=speed*max(c.boosting?1:0,.76*brake,.67*overload,unit((abs(lateral)-4)/12))
      for(let i=0;i<2;i++){
        const w=wheels[i],side=i?1.15:-1.15
        const along=c.boosting?-1.86:-1.4
        if(!(engines&(1<<i))||heat<.09||abs(c.t+side*cos(c.yaw)+along*sin(c.yaw))>8.15){
          w.active=false
          continue
        }
        const width=.46+heat*.37+.11*sin(.75*c.s+i)+.054*sin(2.23*c.s+i)
        trace(w,p.x+along*dx-side*dy,p.y+along*dy+side*dx,heat,width,c.s,limit,scorch)
      }
      return
    }
    const bike=c.kind==='bike',quad=c.kind==='atv',road=c.kind==='tuner'?Roster.tuner(c.tunerModel):null
    const moto=bike&&c.moto
    const earth=c.surface&&c.surface!=='asphalt'
    const ink=earth?(c.surface==='sand'?'#874820':c.surface==='gravel'?'#392d28':'#502b1d'):rubber
    // A locked rear axle scrubs even when sliding straight. A powered
    // drift on dirt starts leaving ruts well below the spin threshold.
    const angle=abs(c.slipAngle||0)
    const drift=unit((angle-.034)/.31)*unit(c.v/19)
    const rearSlip=c.handbrake?min(1,.74+.38*drift):drift
    // A bike on its side drags the fairing instead of both wheels.
    // Only the physical slide, never an airborne wheel, makes a scrape.
    if(moto?.down>.55){
      const side=.51*moto.side,slip=speed*moto.down
      if(trail.patch!==0)wheels[0].active=false
      trail.patch=0
      c.tireSlip=slip
      trace(wheels[0],p.x-side*dy,p.y+side*dx,slip,.36,c.s,limit,ink)
      return
    }
    let patch,strongest=0
    for(let i=0;i<4;i+=bike?2:1){
      const w=wheels[i],rear=i>=2,side=bike?0:(i%2?1:-1)*(road?road.width*.43:quad?.59:c.kind==='rally'?.85:c.isKart?.61:1)
      const along=road?road.wheelbase*(rear?-.5:.5):bike?(rear?-.815:.815):quad?(rear?-.72:.7):c.isKart?(rear?-.68:.65):c.kind==='rally'?(rear?-1.23:1.26):rear?-1.51:1.56
      // At the start of a fishtail, the rear contact patches can scrub
      // the road before the front tires lose their line.
      const sliding=unit((abs(lateral+along*(spin?.rate||0))-3.5)/9)
      const wear=bike?max(c.d.tires[i],c.d.tires[i+1]):c.d.tires[i]
      const defect=.64*unit((wear-.57)/.18)
      // Stronger front marks during braking, rear marks during a spin.
      const scrub=moto?(rear?abs(moto.slip||0):moto.front||0):0
      const slip=speed*max(scrub,rear?rearSlip:0,sliding*(rear?1:.85),defect,
        brake*(rear?.41:.8),overload*(rear?.24:.55))
      const offset=c.t+side*cos(c.yaw)+along*sin(c.yaw)
      if(wear>=1||abs(offset)>8.15||bike&&!rear&&c.boosting){
        if(!bike)w.active=false
        continue
      }
      if(bike&&slip>=strongest){strongest=slip;patch=along}
      if(slip<.09&&!(earth&&rear&&speed>.5)){
        if(!bike)w.active=false
        continue
      }
      c.tireSlip=max(c.tireSlip,slip)
      if(!bike){
        const width=quad?.32:c.isKart?.2:rear?.42+(earth?.18:.08)*rearSlip:.35
        trace(w,p.x+along*dx-side*dy,p.y+along*dy+side*dx,slip,width,c.s,limit,ink)
      }
    }
    // The two bike tires run in line. Even when sliding sideways, leave
    // only one track, anchored at the rear contact patch during wheelies.
    if(bike){
      if(trail.patch!==patch)wheels[0].active=false
      trail.patch=patch
      if(patch==null||!c.tireSlip&&!(earth&&speed>.5))wheels[0].active=false
      else trace(wheels[0],p.x+patch*dx,p.y+patch*dy,c.tireSlip,.225,c.s,limit,ink)
    }
  }
  function draw(g,cam){
    if(!count)return
    g.save()
    let budget=strokeBudget,hot=0
    for(let i=0;i<count&&budget;i++){
      const line=tracks[(cursor+tracks.length-1-i)%tracks.length]
      const age=now-line.time
      if(age>32)break
      if(line.ink===hoof&&age>5)continue
      if((line.a.x-cam.p.x)**2+(line.a.y-cam.p.y)**2>(cam.radius+3)**2)continue
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,line.s))continue
      const a=ground(cam,line.a),b=ground(cam,line.b)
      if(!a||!b)continue
      if(max(a.x,b.x)<-8||max(a.y,b.y)<-8||min(a.x,b.x)>W+8||min(a.y,b.y)>H+8)continue
      g.strokeStyle=line.ink
      if(line.ink===hoof){
        g.lineCap='round'
        g.globalAlpha=line.opacity*unit((5-age)/2)
        CircusTeams.horseshoe(g,a,b)
        budget--
        continue
      }
      const alpha=line.opacity*unit((32-age)/10)
      const width=max(.75,.5*(a.k+b.k)*line.width)
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y)
      g.lineCap=line.ink===scorch?'round':'butt'
      budget--
      if(line.ink===scorch&&budget){
        g.lineWidth=width*1.55
        g.globalAlpha=alpha*.28
        g.strokeStyle='#462117';g.stroke()
        g.strokeStyle=scorch
        budget--
        if(age<.55&&budget){
          // Finish the soot before adding hot embers so overlapping
          // rounded ends can't stamp dark spots along a glowing trail.
          const spark=glow[hot++]
          spark.a=a;spark.b=b;spark.width=width
          spark.heat=(1-age/.55)*(.84+.16*sin(line.a.x+line.a.y))
          spark.alpha=alpha
          budget--
        }
      }
      g.globalAlpha=line.ink===scorch?alpha*.58:alpha
      g.lineWidth=width;g.stroke()
    }
    for(let i=0;i<hot;i++){
      const {a,b,width,heat,alpha}=glow[i]
      g.lineCap='round'
      g.strokeStyle=heat>.65?'#ffb347':'#ff5c24'
      g.lineWidth=width*(.04+.32*heat)
      g.globalAlpha=alpha*heat*.89
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()
    }
    g.restore()
  }
  return {step,draw,reset}
})()
