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
    c.boosting=!!press&&!side&&!c.bash&&!c.winded&&c.v>6&&abs(turn)<.3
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
      if(b===c||b.finished||b.walk||b.moto?.crash||b.pit||b.d.out||b.isKart&&!b.occupied||b.z>1.5)continue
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
    if((c.kind!=='bike'&&c.kind!=='atv')||c.walk||c.finished||c.pit||c.moto?.crash)return
    if(speed<(c.kind==='atv'?22:c.boosting?13:20))return
    const rider=c.kind==='atv'?c:c.chaos
    rider.fall={yaw:c.yaw,tries:0}
  }
  function dismount(c,field,r){
    const p=r.fall
    if(c.moto)Moto.clear(c)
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

// Two contact patches share lateral and longitudinal work. The old lean
// doubles as the ghost recorder's bank. Slip rotates the chassis relative
// to its velocity. The rider can still unload a tire before it lets go.
const Moto=(()=>{
  const {min,max,abs,sign,sin,cos,hypot,round}=Math
  const unit=x=>clamp(x,0,1)
  const blend=(x,y,k,dt)=>x+(y-x)*(1-Math.exp(-k*dt))
  function clear(c){
    if(c.moto?.crash)c.skating=null
    c.moto=null
    c.drift=c.slipAngle=0
  }
  function fall(c,m,high){
    const side=sign(m.slip||m.lean||m.shake)||1
    const a=Drift.heading(c)
    // Let go of the motorcycle at its actual travel velocity. An abrupt
    // catch throws the rider to the outside, a washout tucks them inside.
    const shove=(high?-3.9:1.65)*side
    const along=c.v*cos(a)
    m.rider={s:c.s,t:c.t,yaw:c.yaw,z:high?.62:.32,
      vx:along*.97-shove*sin(a),vy:c.u*.97+shove*cos(a),
      vz:high?min(6.4,3.6+c.v*.043):.15,spin:side*(high?-6.2:2.5),bounced:false}
    m.crash=high?'high':'low';m.side=side;m.age=m.rest=0;m.down=.01
    m.risk=1;m.wobble=m.shake=0
    c.skating={along,rate:side*(high?-1:1)*min(3.5,.9+c.v*.045),age:0}
    c.v=hypot(along,c.u)
    c.boosting=false;c.bash=c.steer=c.pedal=0
    c.impact=max(c.impact,high?.68:.46)
    c.chaos.rush=false;c.chaos.rest=1.2
    if(c===me)impactPulse=max(impactPulse,c.impact)
  }
  function balance(c,dt,input,gas,brake,grip,control){
    if(c.skating){clear(c);return}
    const m=c.moto??={risk:0,lean:0,front:0,slip:0,wobble:0,shake:0,
      down:0,age:0,phase:0,drive:0,last:0,stress:0,peak:0,release:0}
    if(c.jumpZ>0){
      m.air=true;c.drift=m.lean
      control.turn=0
      return
    }
    const v=c.v,rolling=unit((v-7)/17),speed=unit((v-18)/37)
    const fast=unit((v-44)/30),power=unit(gas),stop=unit(brake)
    const rough=c.gravel?1:c.surface==='sand'?.9:c.surface==='gravel'?.67:
      c.surface==='dirt'?.47:abs(c.t)>8.65?.27:0
    const unloaded=!!c.boosting
    const landing=!!m.air||m.lift&&!unloaded
    m.air=false
    // A lane-following AI supplies an offset command. Include the road's
    // curvature in the lean it needs, without adding any steering assist
    // to a human rider. Late braking and swerving use the same tire budget.
    if(!c.human){
      const k=at(c.s).k
      const target=clamp(k*v/max(.15,steeringRate(v,grip*1.17))+.34*input,-1,1)
      c.drift=blend(m.lean,target*unit(v/14),8.5,dt)
    }
    const lean=m.lean=c.drift,bank=abs(lean)
    // Steering reversals pump a damped fork oscillation. Speed alone is
    // stable on smooth pavement. A crooked wheelie landing or rough edge
    // can seed a wobble, which grows if the rider continues fighting it.
    const change=abs(input-m.last),across=input*m.last<0
    const disturbance=fast*(max(0,change-.035)*(across?.32:.16)+
      (landing?.14+.52*abs(input)+.26*bank:0)+
      max(0,rough-(m.rough??rough))*.38)
    const shaky=abs(input)>.38||unloaded
    m.wobble=unit(m.wobble+disturbance+dt*(fast*(.72*rough+.17*power*unloaded)-
      m.wobble*(shaky?.94:2.35)-.38*(1-fast)))
    m.phase+=dt*(29+v*.22)
    m.shake=sin(m.phase)*m.wobble
    m.last=input;m.lift=unloaded;m.rough=rough
    // On an unsealed road the lower cornering force is already reflected
    // in the steering limit. Reserve the sharp penalty for a gravel trap.
    const capacity=clamp(Math.pow(max(.01,grip),c.gravel||c.slick>0?.44:.27),.44,1.13)
    const load=bank*rolling
    const front=rolling*(bank*(.72+.295*speed+.22*fast)+stop*(.34+.44*bank)*(c.gravel?1:1-.45*rough)+
      .1*rough+.19*m.wobble+(unloaded?.19:0))/capacity
    const rear=rolling*(bank*(.66+.15*speed)+power*(.11+.24*bank)+
      rough*(.06+.07*power)+.13*m.wobble)/capacity
    const wash=unit((front-.91)*2.35)
    m.front=blend(m.front,wash,wash>m.front?6:11,dt)
    const opposite=sign(m.slip)*input<-.08
    const tail=sign(lean)*unit((rear-.88)*2.75)*unit(bank*2.2)
    const old=m.slip
    m.slip=blend(m.slip,tail,opposite?12:abs(tail)>abs(old)?4.6:6.2,dt)
    // The rear can snap back when a fully spinning tire abruptly hooks
    // up. A smooth roll-off or early opposite lock keeps this recoverable.
    m.drive=blend(m.drive,power,8,dt)
    if(abs(old)>.62&&m.drive>.68)m.peak=abs(old)
    else m.peak=max(0,m.peak-dt*1.55)
    if(m.peak>.61&&m.drive-power>.53&&bank>.49&&!opposite)m.release=.19
    else m.release=max(0,m.release-dt)
    const catchRear=m.release>0&&abs(old)>.34&&abs(old)-abs(m.slip)>dt*1.52&&v>24
    const demand=max(front,rear)
    const overload=max(0,front-.98,rear-1.005)+.18*max(m.front,abs(m.slip))+
      max(0,m.wobble-.57)*1.5+.21*fast*unit((load-.92)/.08)
    // Sustained load matters. A tap can go over budget without causing
    // a fall. Reducing lean bleeds the accumulated instability quickly.
    const gain=overload>.04?min(3.65,overload*3.65):-(1.62+1.6*(1-load))
    m.stress=unit(m.stress+dt*gain)
    m.risk=unit(max((demand-.67)*1.7,m.stress,m.wobble))
    if(v>10&&(catchRear||m.stress>=1)){
      fall(c,m,catchRear)
      return
    }
    const slip=m.slip*.31
    if(c.human)c.yaw=angle(c.yaw+slip-(c.slipAngle||0))
    c.slipAngle=slip
    control.grip*=max(.32,1-.53*m.front-.25*abs(m.slip)-.19*m.wobble)
    control.turn=clamp(control.turn+.37*m.shake,-1,1)
    c.v=max(0,v-dt*(m.front*3.4+abs(m.slip)*5.6+m.wobble*1.7))
  }

  // Integrate in the road's moving coordinate frame. The motorcycle and
  // rider carry independent heading, momentum and friction through bends.
  function move(b,vx,vy,spin,dt){
    const p=point(b.s)
    b.s+=dt*vx/max(.48,1-b.t*at(b.s).k)
    b.t+=dt*vy
    const delta=angle(p.a-point(b.s).a)
    b.yaw=angle(b.yaw+dt*spin+delta)
    return delta
  }
  function rider(c,m,dt){
    const w=m.rider
    w.z+=dt*(w.vz-7.5*dt);w.vz-=15*dt
    if(w.z<=0){
      w.z=0
      w.vz=!w.bounced&&w.vz< -4?-w.vz*.24:0
      w.bounced=true
    }
    const speed=hypot(w.vx,w.vy)
    const drag=w.z>0?1:unit(1-dt*(.34+12/max(.01,speed)))
    const dx=w.s-c.s,dy=w.t-c.t
    const behind=max(0,hypot(dx,dy)-4)
    // Sliding fabric slows faster than metal. Keep the automatic return
    // short by walking toward the stopped bike once the rider settles.
    const pull=w.z>0?0:min(1,behind*.36)
    const vx=drag*w.vx*(1-pull)+c.skating.along*pull
    const vy=drag*w.vy*(1-pull)+c.u*pull
    const delta=move(w,vx,vy,w.spin,dt)
    w.vx=vx*cos(delta)-vy*sin(delta);w.vy=vx*sin(delta)+vy*cos(delta)
    w.spin*=Math.exp(-dt*(w.z>0?.48:1.65))
    const side=w.t>0?1:-1,edge=barrier(w.s,side)-.48
    if(abs(w.t)>edge){w.t=side*edge;w.vy=-side*abs(w.vy)*.18}
    if(m.rest>0){
      const f=unit(dt/max(dt,.69-m.rest))
      w.s+=(c.s-w.s)*f;w.t+=(c.t-w.t)*f
      w.yaw=angle(w.yaw+angle(c.yaw-w.yaw)*f)
    }
  }
  function slide(c,dt){
    const m=c.moto,k=c.skating
    if(!k||c.d.out){clear(c);return}
    m.age+=dt;k.age=m.age
    c.pedal=c.steer=c.bash=0;c.boosting=false
    c.wallLock=max(0,c.wallLock-dt)
    c.surface=trackSurface(c.s)
    c.gravel=gravel(c.s,c.t)
    const dirt=c.gravel||c.surface!=='asphalt'
    const drag=unit(1-dt*(dirt?.52:.31)-dt*(dirt?15:11)/max(.01,c.v))
    const vx=k.along*drag,vy=c.u*drag
    const delta=move(c,vx,vy,k.rate,dt)
    k.along=vx*cos(delta)-vy*sin(delta)
    c.u=vx*sin(delta)+vy*cos(delta)
    k.rate*=Math.exp(-dt*(dirt?1.75:1.13))
    c.v=hypot(k.along,c.u)
    const side=c.t>0?1:-1,limit=barrier(c.s,side)-stockSpan(c,side)
    if(abs(c.t)>=limit)wallContact(c,side,limit)
    if(c.d.out){clear(c);return}
    if(c.v<.08&&m.age>.55){
      m.rest+=dt
      c.yaw=angle(c.yaw*(1-unit(dt/max(dt,.69-m.rest))))
      k.rate=0
    }else m.rest=0
    rider(c,m,dt)
    m.down=unit(m.age/(m.crash==='high'?.34:.24))*unit((.97-m.rest)/.65)
    c.drift=m.lean=m.side*m.down
    c.slipAngle=0
    if(m.rest>=.97){
      clear(c)
      c.yaw=c.v=c.u=c.back=0
      c.cooldown=max(.45,c.cooldown)
    }
  }
  function snapshot(c){
    const m=c.moto
    if(!m)return null
    const q=x=>round(x*100)/100
    const out={lean:q(m.lean),risk:q(m.risk),front:q(m.front),slip:q(m.slip),wobble:q(m.wobble),shake:q(m.shake)}
    if(m.crash){
      const w=m.rider
      Object.assign(out,{crash:m.crash,side:m.side,age:q(m.age),down:q(m.down),
        rider:{s:q(w.s),t:q(w.t),yaw:q(w.yaw),z:q(w.z)}})
    }
    return out
  }
  return {balance,slide,clear,snapshot}
})()
