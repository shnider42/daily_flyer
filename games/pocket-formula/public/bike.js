'use strict'

// Short wheelbase, high initial acceleration and a small frontal area.
// Wheelies trade steering for speed. A kick spends the same effort meter.
const Bike=(()=>{
  const {abs,min,max,cos,sin,sign}=Math
  const hull={length:1.22,width:.44,offset:0}
  function step(c,dt,turn,gas,brake,power,grip,press,side){
    const r=c.chaos
    c.bash=sign(c.bash)*max(0,abs(c.bash)-dt)
    c.cooldown=max(0,c.cooldown-dt)
    if(side&&c.v>6&&!c.cooldown&&c.energy>=.22){
      c.bash=.5*side
      c.cooldown=1.35
      r.connected=false
      c.energy-=.22
    }
    c.boosting=press&&!side&&!c.bash&&!c.winded&&c.v>6&&abs(turn)<.3
    if(c.boosting){
      c.energy=max(0,c.energy-dt*.34)
      if(!c.energy)c.winded=true
    }else if(!c.bash){
      c.energy=min(1,c.energy+dt*(brake?.25:.14))
      if(c.energy>.32)c.winded=false
    }
    const launch=press&&!side?1:gas
    const thrust=power*(launch*(17.8-.069*c.v)+(c.boosting?6:0))
    c.v=clamp(c.v+dt*(thrust-.95-.00182*c.v*c.v-26*brake),0,Number.isFinite(c.trans?.limit)?max(c.v,c.trans.limit):max(c.v,91))
    // Lean follows steering progressively. Countersteering across an
    // upright bike takes longer than trimming an existing bank.
    const lean=turn*min(1,c.v/14)
    c.drift+=(lean-c.drift)*min(1,dt*(lean*c.drift<0?6:10))
    if(c.human)turn=.78*turn+.22*c.drift
    return {turn,grip:grip*(c.boosting?.66:c.bash?1.02:c.human?1.25:1.08)}
  }

  // Project into the rider's heading so a kick can't hit through the
  // front fork. The same reach applies to people and AI, even at lap seams.
  function opponent(c,field,side){
    const x=cos(c.yaw),y=sin(c.yaw)
    let nearest,gap=1.65
    for(const b of field){
      if(b===c||b.finished||b.walk||b.pit||b.d.out||b.isKart&&!b.occupied||b.z>1.5)continue
      const ds=roadGap(b,c)
      if(abs(ds)>6)continue
      const dt=b.t-c.t,across=dt*x-ds*y
      if(side&&across*side<=0)continue
      const h=contactHull(b)
      if(abs(ds*x+dt*y-h.offset)>h.length+.35)continue
      const d=abs(across)-h.width
      if(d>=0&&d<gap){gap=d;nearest={b,side:sign(across)}}
    }
    return nearest
  }
  function rival(c,field){
    return opponent(c,field,0)?.side||0
  }
  function kick(c,field){
    const strike=opponent(c,field,sign(c.bash))
    if(!strike)return
    const {b,side}=strike
    c.chaos.connected=true
    const shove=(b.kind==='bike'?8:b.isKart?7:4.5)*side
    b.u+=shove*cos(c.yaw)
    b.v=max(0,b.v-abs(shove)*.39)
    b.impact=max(b.impact||0,.36)
    c.u-=.95*side*cos(c.yaw)
    if(b.kind==='bike'){
      if(b.boosting||b.bash||abs(b.drift)>.68)impact(b,23)
      else b.energy=max(0,b.energy-.32)
    }
    Combat.damage(b,.13,c,c)
  }
  // Defer detaching until the entire contact solver has finished. A
  // second impact during the same pile-up cannot throw a second rider.
  function impact(c,speed){
    if((c.kind!=='bike'&&c.kind!=='atv')||c.walk||c.finished||c.pit)return
    if(speed<(c.kind==='atv'?22:c.boosting?13:20))return
    const rider=c.kind==='atv'?c:c.chaos
    rider.fall={yaw:c.yaw,tries:0}
  }
  function dismount(c,field,r){
    const p=r.fall
    if(!Foot.startOnFoot(c,field)){
      if(++p.tries>45)delete r.fall
      return
    }
    delete r.fall
    c.bash=c.drift=0
    c.boosting=false
    c.skating=c.slide=null
    c.engineOff=true
    const w=c.walk
    Foot.knock(c,field,{s:w.s-cos(p.yaw),t:w.t-sin(p.yaw)})
    if(!c.human)Temper.down(c)
  }
  function after(field){
    for(const c of field){
      if(c.kind==='bike'&&!c.walk&&!c.d.out&&!c.engineOff&&
        !c.chaos.connected&&abs(c.bash)>.09&&abs(c.bash)<.4)kick(c,Combat.field(field))
    }
    for(const c of field){
      const rider=c.kind==='atv'?c:c.kind==='bike'?c.chaos:null
      if(!rider?.fall)continue
      if(c.walk||c.finished)delete rider.fall
      else dismount(c,field,rider)
    }
  }
  return {hull,step,rival,impact,after}
})()
