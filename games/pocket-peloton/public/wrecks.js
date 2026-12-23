// Local track coordinates. Each crash releases two independent moving obstacles.
// The renderer articulates the skeleton around the hip and the frame around its centre.
const {abs,sign,min,max,sin,cos,PI,round,hypot} = Math
const clamp=(v,l,h)=>min(h,max(l,v))
const unit=v=>clamp(v,0,1)

function piece(bike,r,side,energy,kind,noise) {
  const flip=kind==='highside', slide=kind==='slide'
  const shove=(.55+energy*2.4)*side
  const launch=unit((r.v-2)/10)
  const speed=r.v*(bike?(flip?.45:slide?.72:.54):.90)+noise*.25
  return {
    bike,s:r.s+(bike?0:.035),x:r.x,y:bike?.2:.80,
    v:max(0,speed),vx:r.vx*.75+shove*(bike?-1.08:.75)*launch,
    vy:launch*(bike?(slide?.3:1.25+energy*2.25):(slide?-.85:flip?1.45+energy*2.95:.8+energy*1.7)),
    pitch:0,roll:r.lean,yaw:0,
    spinPitch:launch*(bike?(flip?-5.6:1.1+noise*3):(flip?-3.1-energy*3.0:slide?-.6:-1.7-energy*1.9)),
    spinRoll:side*launch*(bike?-3.7-2*energy:slide?4.1:2.6+energy*2.6+noise),
    spinYaw:side*launch*(bike?2.3+energy*3.1+noise:noise*2-.7),
    hits:0, impulse:0, lastHit:-1, lastKick:-1, settled:false,
  }
}
export function release(r,reason,side,closing,incident,depth,noise){
  const severity=unit((r.v-3)/24+min(.39,closing*.034)+abs(r.vx)*.035)
  const kind=reason==='Lost grip'||r.v<6?'slide':
    closing>4.5||reason==='Bike strike'||(reason==='Off road'&&r.v>16)?'highside':'tumble'
  return {
    age:0,severity,side,kind,incident,depth,speed:r.v,
    body:piece(false,r,side,severity,kind,noise),
    bike:piece(true,r,side,severity,kind,-noise)
  }
}
function hit(p,age,strength){
  if(age-p.lastHit<.066&&strength<p.impulse)return
  p.hits++
  p.impulse=unit(strength)
  p.lastHit=age
}
function advance(p,w,road,end,dt){
  if(p.settled)return
  const {curve,grade}=road.at(p.s)
  const airborne=p.y>0||p.vy>0
  p.vx-=curve*p.v*p.v*dt
  // Preserve the tangent when a sliding bike crosses a turning road.
  p.yaw-=curve*p.v*dt
  p.v-=grade*9.81*dt
  const speed=hypot(p.v,p.vx)
  const drag=airborne?.055*speed:(abs(p.x)>5.4?11:p.bike?5.6:6.9)
  const keep=max(0,1-drag*dt/max(.0001,speed))
  p.v*=keep;p.vx*=keep
  p.s+=p.v*dt/max(.8,1-curve*p.x)
  p.x+=p.vx*dt
  if(abs(p.x)>5.95){
    const side=sign(p.x),impact=abs(p.vx)
    p.x=5.95*side
    p.vx=-side*impact*.35
    p.spinYaw-=side*min(4,impact*.64)
    if(impact>1.1){
      hit(p,w.age,impact*.14)
      p.vy=max(p.vy,impact*.25)
      p.v*=.83
    }
  }
  if(p.s>end-.05){p.s=end-.05;p.v=0}
  p.vy-=9.81*dt
  p.y+=p.vy*dt
  if(p.y<=0){
    const impact=-p.vy
    p.y=0
    if(impact>1.3){
      hit(p,w.age,impact/6)
      const restitution=p.bike?.42:.26
      p.vy=impact*restitution
      p.spinPitch*=.62
      p.spinRoll*=.68
      p.spinYaw+=w.side*impact*(p.bike?-.34:.12)
      p.v*=p.bike?.82:.88
      p.vx*=.9
    }else p.vy=0
  }
  p.roll+=p.spinRoll*dt
  p.pitch+=p.spinPitch*dt
  p.yaw+=p.spinYaw*dt
  if(!p.y){
    const nearPitch=round(p.pitch/PI)*PI
    const nearRoll=(Math.floor(p.roll/PI)+.5)*PI
    // Settle the frame on its side. A little residual body rotation keeps
    // adjacent riders from winding up in identical landing poses.
    const restRoll=nearRoll+(p.bike?0:sin(p.yaw*2.4)*.38)
    const damp=Math.exp(-dt*8)
    p.spinRoll=(p.spinRoll+(restRoll-p.roll)*65*dt)*damp
    p.spinPitch=(p.spinPitch+(nearPitch-p.pitch)*70*dt)*damp
    p.spinYaw*=Math.exp(-dt*(speed<1?6:1.5))
    if(speed<.12&&!p.vy&&abs(p.spinYaw)+abs(p.spinRoll)+abs(p.spinPitch)<.09){
      p.settled=true
      p.v=p.vx=p.spinPitch=p.spinRoll=p.spinYaw=0
    }
  }
}
export function moveWreck(r,road,end,dt){
  const w=r.wreck
  w.age+=dt
  advance(w.body,w,road,end,dt)
  advance(w.bike,w,road,end,dt)
  r.s=w.body.s;r.x=w.body.x;r.v=max(0,w.body.v);r.vx=w.body.vx
}

// A following wheel catches the near end of a frame earlier if it lies along
// the road. Turning broadside trades that length for lateral reach.
function footprint(p){
  const projected=abs(cos(p.pitch)), across=abs(sin(p.yaw)),along=abs(cos(p.yaw))
  p.width=(p.bike?.32:.4)+(p.bike?.62:.4)*across*projected
  p.reach=.84+(p.bike?.61:.49)*along*projected
}
export function prepareWreck(w){
  footprint(w.body);footprint(w.bike)
}
function kick(p,w,v,vx,side,impact){
  if(w.age-p.lastKick<.13)return
  p.lastKick=w.age
  const shove=min(7,impact*(p.bike?.61:.21))
  p.settled=false
  p.v=clamp(p.v+(v-p.v)*(p.bike?.44:.17),-5,28)
  p.vx=clamp(p.vx*.74+vx*.24+side*shove*.62,-8,8)
  p.vy=max(p.vy,shove*(p.bike?.57:.41))
  p.spinRoll=side*shove*.94
  p.spinPitch-=.55*shove
  p.spinYaw+=side*shove*.68
  hit(p,w.age,impact/11)
}

// Test contact against the swept width of the falling rider and the bike.
// A glancing contact can cost speed and steer a rider into a different lane.
export function strike(r,p,w){
  const ds=p.s-r.s,dx=p.x-r.x
  if(abs(ds)>p.reach||abs(dx)>p.width||p.y>1.63||w.age<.04)return null
  const closing=r.v-p.v,cut=r.vx-p.vx
  if(ds<-.25&&closing>0&&abs(cut)<1.4)return null
  if(closing*ds+cut*dx<-.35&&p.vy>=-.6)return null
  const overlap=1-abs(dx)/p.width
  const side=sign(dx)||w.side
  const impact=hypot(max(0,closing),cut*.87,max(0,-p.vy)*.54)
  const shock=impact*(.48+.52*overlap)+(p.y<.6?r.v*.13:0)
  if(shock<1.1)return null
  if(shock>3.8&&r.v>5.2&&overlap>.09){
    kick(p,w,r.v,r.vx,side,impact)
    return {side:-side,closing:impact,reason:p.bike?'Bike strike':'Rider down'}
  }
  if(w.age-p.lastKick>=.13){
    kick(p,w,r.v,r.vx,side,impact)
    r.vx=clamp(r.vx-side*min(2.8,.45+shock*.44),-4.8,4.8)
    r.v=max(0,r.v-min(2.4,shock*.4))
    r.grip=max(.05,r.grip-.19)
  }
  return null
}

// Moving wreckage can hit other wreckage. Limit energy transfer so a settled
// group never vibrates or launches itself back into motion without a new hit.
export function collideDebris(a,b){
  if(a.age<.12||b.age<.12)return
  for(const p of [a.body,a.bike])for(const q of [b.body,b.bike]){
    const ds=q.s-p.s,dx=q.x-p.x
    if(abs(ds)>1.05||abs(dx)>.81||abs(p.y-q.y)>.65)continue
    const closing=(p.v-q.v)*ds+(p.vx-q.vx)*dx
    if(closing<1.4)continue
    const side=sign(dx)||a.side,impact=min(10,closing/max(.5,hypot(dx,ds)))
    const v=p.v,vx=p.vx
    kick(p,a,q.v,q.vx,-side,impact)
    kick(q,b,v,vx,side,impact)
  }
}

// Scan ahead in rider coordinates. A short reaction delay lets the closest
// wheels run out of road. Further back, brake first if both escape lanes fill.
export function dangerAhead(r,down,pack){
  let soon=1.42,threat=null,source=null
  for(const b of down){
    const w=b.wreck
    // A human reacts after seeing the warning, bots need a simulated delay.
    if(r.id&&w.age<.27+.23*r.style)continue
    for(const p of [w.body,w.bike]){
      const ds=p.s-r.s
      if(ds<-.3||ds>r.v*1.45+2)continue
      const closing=max(.1,r.v-p.v)
      const t=max(0,(ds-p.reach)/max(closing,r.v*.31))
      if(t>=soon)continue
      const x=p.x+p.vx*min(.45,t)
      if(abs(x-r.x-r.vx*min(t,.24))>p.width+.34)continue
      soon=t;threat=x;source=w
    }
  }
  if(threat===null)return null
  if(!r.id)return {brake:0,steer:0,source}
  let best=-Infinity,steer=0
  for(const dir of [-1,1]){
    const lane=r.x+dir*1.38
    if(abs(lane)>4.85)continue
    let score=abs(lane-threat)
    for(const other of pack){
      if(other===r||other.finish!=null)continue
      const gap=other.s-r.s
      if(other.wreck){
        for(const p of [other.wreck.body,other.wreck.bike]){
          if(p.s>=r.s-1&&p.s<=r.s+max(5,r.v*soon+2)&&abs(p.x-lane)<p.width+.42)score-=4
        }
      }else if(gap>-2&&gap<3.5&&abs(other.x-lane)<.89)score-=4
    }
    if(score>best){best=score;steer=dir}
  }
  const blocked=best<.35
  if(r.v<3)return {steer,brake:0,source}
  return {source,steer:blocked?0:steer,brake:blocked?1:clamp(.92-soon,.13,.88)}
}
