// Local coordinates are used for race positions and rendering. Detached parts
// travel in world space. Track curvature is never a steering input to a wreck.
const {abs,sign,min,max,sin,cos,PI,round,hypot,sqrt,exp}=Math
const clamp=(v,l,h)=>min(h,max(l,v))
const unit=v=>clamp(v,0,1)
const gravity=9.81
const bikeMass=9

function piece(bike,r,w,closing,noise) {
  const {side,severity,kind,steer}=w
  const flip=kind==='highside', slide=kind==='slide'
  const run=unit((r.v-1.5)/11), strike=unit(closing/13)
  // A front-wheel catch stops the fork while the pelvis keeps moving.
  // A low-side, by contrast, carries both parts down the original line.
  const brake=bike?(flip?.32+.32*strike:slide?.095:.17):(flip?.045+.09*strike:slide?.015:.036)
  const u=r.v*(1-brake),splay=run*side*(slide?1.17:flip?2.35+strike:1.85)
  const vx=clamp(r.vx*(1-brake)+splay*(bike?-1:.38),-u,u)
  const vy=run*(bike?(slide?.12:flip?.86+strike*1.48:.95):
    (slide?-.75:flip?.88+1.65*strike:.68+.36*severity))
  const speed=sqrt(max(0,u*u-vx*vx-(vy>0?vy*vy:0)))
  return {
    bike,mass:bike?bikeMass:max(45,(r.mass||76)-bikeMass),
    s:r.s,x:r.x,y:bike?.20:.77-.10*(r.tuck||0),
    v:speed,vx,vy,pitch:0,roll:r.lean,yaw:steer,turn:0,
    spinPitch:run*(bike?(flip?-4.1-2.1*strike:slide?noise:.74+noise*2):
      (flip?-3.35-2.18*strike:slide?-.31:-1.34-severity*1.35)),
    spinRoll:side*run*(bike?-(slide?3.65:3.1+1.8*severity):slide?3.15:flip?1.53+noise:3.65+noise),
    spinYaw:side*run*(bike?1.55+severity*2.25+noise:noise*1.31-.48),
    hits:0,impulse:0,lastHit:-1,lastKick:-1,settled:false
  }
}
export function release(r,reason,side,closing,incident,depth,noise,speed=r.v){
  const severity=unit((speed-3)/24+min(.39,closing*.034)+abs(r.vx)*.035)
  const kind=reason==='Lost grip'||speed<6?'slide':
    closing>4.5||reason==='Bike strike'||(reason==='Off road'&&speed>16)?'highside':'tumble'
  const w={age:0,severity,side,kind,incident,depth,speed,
    lean:r.lean,tuck:r.tuck||0,sprint:!!r.sprinting,steer:Math.atan2(r.vx,max(9,r.v))}
  w.body=piece(false,r,w,closing,noise)
  w.bike=piece(true,r,w,closing,-noise)
  return w
}
function hit(p,age,strength){
  if(age-p.lastHit<.066&&strength<p.impulse)return
  p.hits++
  p.impulse=unit(strength)
  p.lastHit=age
}

// Re-project the endpoint of a Cartesian displacement onto the nearby road
// section. Two Newton corrections suffice over a 1/60 s or 1/30 s step.
function translate(p,road,a,dt) {
  const arc=max(.75,1-a.curve*p.x)
  const ds=p.v*dt/arc
  if(a.heading===undefined) {
    p.s+=ds;p.x+=p.vx*dt
    return road.at(p.s)
  }
  const f=sin(a.heading),c=cos(a.heading),lateral=p.x+p.vx*dt
  const x=a.x+c*lateral+f*p.v*dt,z=a.z+f*lateral-c*p.v*dt
  p.s+=ds
  let b=road.at(p.s)
  for(let i=0;i<2;i++){
    const sx=sin(b.heading),cz=cos(b.heading)
    p.x=(x-b.x)*cz+(z-b.z)*sx
    const correction=((x-b.x)*sx-(z-b.z)*cz)/max(.75,1-b.curve*p.x)
    if(i||abs(correction)<.000001)break
    p.s+=correction
    b=road.at(p.s)
  }
  return b
}

function advance(p,w,road,end,dt){
  if(p.settled)return
  const a=road.at(p.s),grade=a.grade/max(.75,1-a.curve*p.x)
  const flight=p.y>.00001||p.vy>0
  const oldX=p.x,off=abs(p.x)>5.4
  if(!flight)p.v-=gravity*grade/(1+grade*grade)*dt
  // Ground friction opposes sliding in any direction. In flight only air
  // resistance acts horizontally. A slope affects the point of landing.
  const speed=hypot(p.v,p.vx)
  const mu=off?1.01+min(.7,max(0,abs(p.x)-6.4)*.22):p.bike?.51+.095*abs(sin(p.roll)):.66
  const drag=(flight?0:gravity*mu/sqrt(1+grade*grade))+(p.bike?.004:.0025)*speed*speed
  const keep=max(0,1-drag*dt/max(.0001,speed))
  p.v*=keep;p.vx*=keep
  const vertical=p.vy+p.v*grade
  const b=translate(p,road,a,dt)
  const angle=a.heading==null?a.curve*p.v*dt:b.heading-a.heading
  const c=cos(angle),s=sin(angle),forward=p.v
  p.v=forward*c+p.vx*s
  p.vx=p.vx*c-forward*s
  p.yaw-=angle;p.turn+=angle
  if(flight){
    const rise=a.y==null?forward*grade*dt:b.y-a.y
    p.y+=(vertical-.5*gravity*dt)*dt-rise
    p.vy=vertical-gravity*dt-p.v*b.grade/max(.75,1-b.curve*p.x)
  }
  // On an open verge keep the outward velocity and let dirt and grass
  // scrub it away. Only rebound from an actual panel or guardrail.
  if(abs(p.x)>5.95&&(abs(oldX)<=5.95||w.age<=dt)&&(road.railAt?.(p.s,sign(p.x))??true)){
    const side=sign(p.x),impact=max(0,p.vx*side)
    p.x=5.95*side
    if(impact>0){
      p.vx=-side*impact*(p.bike?.34:.18)
      p.spinYaw-=side*min(4,impact*.61)
      p.v-=sign(p.v)*min(abs(p.v),impact*(p.bike?.23:.39))
      if(impact>1.1){
        hit(p,w.age,impact*.14)
        p.vy=max(p.vy,impact*(p.bike?.29:.14))
        p.spinRoll-=side*min(5,impact*.42)
      }
    }
  }
  if(abs(p.x)>12.5){
    p.x=sign(p.x)*12.5;p.vx=0
  }
  if(p.s>end-.05){p.s=end-.05;p.v=0}
  if(p.y<=0){
    const impact=-p.vy
    p.y=0
    if(impact>1.12){
      hit(p,w.age,impact/6)
      const bounce=(p.bike?.37:.16)*(off?.5:1)
      p.vy=impact*bounce
      // A soft landing cannot remove a fixed percentage of race speed.
      const grip=1-min(1,impact*(p.bike?.48:.39)/max(.01,hypot(p.v,p.vx)))
      p.v*=grip;p.vx*=grip
      p.spinPitch*=p.bike?.73:.67
      p.spinRoll*=p.bike?.74:.70
      p.spinYaw+=w.side*impact*(p.bike?-.31:.13)
    }else if(p.vy<0)p.vy=0
  }
  p.roll+=p.spinRoll*dt
  p.pitch+=p.spinPitch*dt
  p.yaw+=p.spinYaw*dt
  if(!p.y){
    const nearPitch=round(p.pitch/PI)*PI
    const nearRoll=(Math.floor(p.roll/PI)+.5)*PI
    const restRoll=nearRoll+(p.bike?0:sin(p.yaw*2.4)*.38)
    const damp=exp(-dt*8)
    p.spinRoll=(p.spinRoll+(restRoll-p.roll)*65*dt)*damp
    p.spinPitch=(p.spinPitch+(nearPitch-p.pitch)*70*dt)*damp
    p.spinYaw*=exp(-dt*(speed<1?6:1.5))
    if(hypot(p.v,p.vx)<.12&&!p.vy&&abs(p.spinYaw)+abs(p.spinRoll)+abs(p.spinPitch)<.09){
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
  // Let the two parts separate before their first possible re-contact.
  if(!w.apart)w.apart=hypot(w.body.s-w.bike.s,w.body.x-w.bike.x)>1.7
  else collide(w.body,w,w.bike,w)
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
// Resolve along the contact normal. A heavy rider can send a loose frame
// spinning, while that same frame only nudges another sliding rider.
function impactSpin(p,w,side,change) {
  if(change<.18)return
  p.settled=false
  if(w.age-p.lastKick<.075)return
  p.lastKick=w.age
  const j=min(7,change)
  p.spinRoll=clamp(p.spinRoll+side*j*.86,-10,10)
  p.spinPitch=clamp(p.spinPitch-j*.45,-9,9)
  p.spinYaw=clamp(p.spinYaw+side*j*.62,-11,11)
  hit(p,w.age,change/(p.bike?10:6))
}

export function strike(r,p,w){
  const ds=p.s-r.s,dx=p.x-r.x
  if(abs(ds)>p.reach||abs(dx)>p.width||p.y>1.53||w.age<.04)return null
  const speed=r.v,forward=sqrt(max(0,speed*speed-r.vx*r.vx))
  const closing=forward-p.v,cut=r.vx-p.vx
  if(ds<-.25&&closing>0&&abs(cut)<1.4)return null
  const overlap=1-abs(dx)/p.width
  const side=sign(dx)||w.side
  const u=ds/p.reach,v=dx/p.width,n=hypot(u,v)||1
  const ns=u/n,nx=v/n
  const normal=closing*ns+cut*nx
  if(normal<-.35&&p.vy>=-.6)return null
  const impact=hypot(max(0,normal),cut*.44,max(0,-p.vy)*.54)
  const shock=impact*(.48+.52*overlap)+(p.y<.6?speed*.13:0)
  if(impact<.35||shock<1.1)return null
  const severe=shock>3.8&&speed>5.2&&overlap>.09
  if(!severe&&w.age-p.lastKick<.13)return null
  const inv=1/r.mass+1/p.mass
  const impulse=max(0,normal)*(p.bike?1.07:1.015)/inv
  const change=impulse/p.mass
  const loss=impulse/r.mass
  p.v+=ns*change;p.vx+=nx*change
  if(change>0)p.settled=false
  if(change>.18)p.vy=max(p.vy,min(p.bike?3.7:1.9,change*(p.bike?.26:.19)))
  impactSpin(p,w,side,change)
  r.vx=clamp(r.vx-nx*loss,-7,7)
  r.v=hypot(max(0,forward-ns*loss),r.vx)
  if(severe)return {speed,side:-side,closing:impact,reason:p.bike?'Bike strike':'Rider down'}
  r.grip=max(.05,r.grip-.19)
  return null
}

// Support of a horizontal capsule along the contact direction. Footprints
// rotate with the frame so a wheel sweeping sideways can clip another wreck.
function reach(p,ns,nx){
  return (p.bike?.23:.29)+(p.bike?.61:.39)*abs(cos(p.pitch)*(ns*cos(p.yaw)+nx*sin(p.yaw)))
}
function collide(p,a,q,b){
  const ds=q.s-p.s,dx=q.x-p.x,dy=q.y-p.y
  if(abs(ds)>1.7||abs(dx)>1.7||abs(dy)>.64)return
  const distance=hypot(ds,dx)||.0001
  const ns=ds/distance,nx=dx/distance
  if(distance>reach(p,ns,nx)+reach(q,ns,nx))return
  const length=hypot(distance,dy)||1
  const forward=ds/length,lateral=dx/length,vertical=dy/length
  const closing=(p.v-q.v)*forward+(p.vx-q.vx)*lateral+(p.vy-q.vy)*vertical
  if(closing<.12)return
  const bounce=p.bike&&q.bike?.31:p.bike||q.bike?.16:.07
  const impulse=(1+bounce)*closing/(1/p.mass+1/q.mass)
  const u=impulse/p.mass,v=impulse/q.mass
  p.v-=forward*u;p.vx-=lateral*u;p.vy-=vertical*u
  q.v+=forward*v;q.vx+=lateral*v;q.vy+=vertical*v
  p.settled=q.settled=false
  const side=sign(dx)||a.side
  impactSpin(p,a,-side,u);impactSpin(q,b,side,v)
}
export function collideDebris(a,b){
  if(a.age<.09||b.age<.09)return
  collide(a.body,a,b.body,b)
  collide(a.body,a,b.bike,b)
  collide(a.bike,a,b.body,b)
  collide(a.bike,a,b.bike,b)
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
