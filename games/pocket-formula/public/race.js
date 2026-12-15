'use strict'
const colors=['#ff3b33','#32ddff','#ff9324','#a287ff','#eeeeef','#d7ff20']
let cars,me,clock,count,startDuration,particles,contacts,retireTime,impactPulse
function reset(level,random=Math.random){
  cars=colors.map((color,id)=>{
    const c={color,id,s:-7-id*8,t:id%2?3:-3,v:0,u:0,wallLock:0,
      gravel:false,gravelTime:0,dust:0,finished:false,retired:0,yaw:0,steer:0}
    Damage.init(c,level,random)
    return c
  })
  me=cars[5];clock=retireTime=impactPulse=0;particles=[];contacts=new Set()
  // Half a second to settle on the grid. Five pairs come on one second
  // apart, then hold for 0.5–2.5 seconds before going out together.
  count=startDuration=5+random()*2
  Skid.reset()
}
function litPairs(){
  return count<=0?0:clamp(Math.floor(startDuration-count+.5000001),0,5)
}
function position(){return 1+cars.filter(c=>!c.d.out&&c.s>me.s).length}
function scatter(c,type,side,index=0,zone='side'){
  const wheel=type==='wheel',spark=type==='spark',sand=type==='sand'
  const n=spark?9:type==='shard'?4:1
  const p=point(c.s+(zone==='front'?2:zone==='rear'?-2:index<2?1.5:-1.5),c.t+side)
  for(let j=0;j<n && particles.length<180;j++){
    const v=c.v*(sand?.08:wheel?.8:.48)+Math.random()*4
    const u=(Math.random()-.5)*(spark?14:7)+side*(wheel?6:2)
    particles.push({type,color:c.color,x:p.x,y:p.y,age:0,angle:Math.random()*6,
      life:sand?.85:wheel?4:spark?.15+Math.random()*.32:2.6,
      vx:cos(p.a)*v-sin(p.a)*u,vy:sin(p.a)*v+cos(p.a)*u})
  }
}
function particlesStep(dt){
  for(let c of cars){
    for(const e of c.d.events) scatter(c,e.type,e.side,e.index,e.zone)
    c.d.events.length=0
    if(c.gravel&&c.v>3&&(c.dust-=dt)<=0){
      scatter(c,'sand',1,3);scatter(c,'sand',-1,2);c.dust=.045
    }
  }
  for(let p of particles){
    p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt
    const decay=1-dt*(p.type==='wheel'?.56:2.3)
    p.vx*=decay;p.vy*=decay;p.angle+=dt*(p.type==='wheel'?7:12)
  }
  if(particles.length)particles=particles.filter(p=>p.age<p.life)
}
function hit(c,zone,side,severity){
  Damage.impact(c,zone,side,severity)
  if(c===me)impactPulse=max(impactPulse,severity)
}
// Turn input produces a yaw rate in world space. Tire grip limits how
// quickly the car can rotate at speed. The road never supplies steering.
function steeringRate(v,grip=1){
  return min(v*.155,1.92, (25+.0022*v*v)/max(1,v))*grip
}
function advancePlayer(c,dt,turn,grip,loose,pull,prevSpeed){
  const origin=point(c.s,c.t)
  // Higher precision near center on the stick. Release centers the front
  // tires without turning the body back toward the circuit.
  const demand=turn*(.55+.45*abs(turn))
  if(!demand)c.steer=0
  else c.steer+=(demand-c.steer)*(1-Math.exp(-dt*14))
  if(abs(c.steer)<.0001)c.steer=0
  const delta=dt*(c.steer*steeringRate(c.v,grip)+pull*.033)
  const heading=origin.a+c.yaw
  const direction=heading+.5*delta
  const slip=(c.u-prevSpeed*sin(c.yaw))*Math.exp(-dt*(9-6*loose))
  const drift=slip+loose*1.4*sin(16*clock)
  const x=origin.x+dt*(cos(direction)*c.v-sin(origin.a)*drift)
  const y=origin.y+dt*(sin(direction)*c.v+cos(origin.a)*drift)
  // Convert the new world position back to race distance and offset.
  // Use the local tangent scale (inside and outside lines differ in length).
  for(let i=0;i<3;i++){
    const p=point(c.s,c.t)
    const dx=x-p.x,dy=y-p.y
    if(abs(dx)+abs(dy)<1e-7)break
    const q=point(c.s+.05,c.t)
    const ca=cos(p.a),sa=sin(p.a)
    const scale=((q.x-p.x)*ca+(q.y-p.y)*sa)/.05
    c.s+=clamp((dx*ca+dy*sa)/max(.1,scale),-4,4)
    c.t+=dy*ca-dx*sa
  }
  c.yaw=angle(heading+delta-point(c.s).a)
  c.u=c.v*sin(c.yaw)+slip
}
function wallContact(c,side,limit){
  // Positive normal speed means driving into the barrier. Measure the
  // slope where the gravel runoff rejoins the track.
  const slope=(barrier(c.s+2,side)-barrier(c.s-2,side))/4
  const along=c.v*cos(c.yaw)
  const normal=max(0,(side*c.u-along*slope)/hypot(1,slope))
  const severity=clamp((normal+.035*c.v)/23,0,1)
  if(c.wallLock<=0&&severity>.05){
    hit(c,normal>14&&abs(sin(c.yaw))>.26?'front':'side',side,severity)
    c.wallLock=.85
    c.v*=1-.58*severity
  }
  c.t=side*(limit-.07)
  if(c===me&&normal>0){
    const wallAngle=side*Math.atan(slope)
    const incidence=angle(c.yaw-wallAngle)
    // Oblique impacts glance off. A near-head-on hit sheds most of
    // its speed, leaving the driver to steer back onto the circuit.
    if(side*sin(incidence)>0){
      c.v*=max(.22,abs(cos(incidence)))
      const rebound=clamp(abs(sin(incidence))*.44,.045,.44)
      c.yaw=angle(wallAngle+(cos(incidence)<0?PI+side*rebound:-side*rebound))
    }
    c.u=c.v*sin(c.yaw)-side*min(4,.17*normal)
  }else c.u=-side*min(12,normal*.42)
}
function drive(c,dt,turn,throttle){
  if(c.finished)return
  const p=at(c.s),ai=c!==me
  if(c.d.out){
    c.retired+=dt
    c.v=max(0,c.v-dt*(15+c.v*.92))
    c.u*=1-dt*3
    c.s+=dt*c.v
    c.t=clamp(c.t+dt*c.u,1.5-barrier(c.s,-1),barrier(c.s,1)-1.5)
    c.yaw+=Math.sign(c.t||1)*dt*min(1.4,c.v*.042)
    Skid.step(c,dt,0,clock+retireTime)
    return
  }
  if(ai){
    let target=p.safe*(.895-c.id*.026)
    let lane=sin(c.s*.008+c.id*2)*2.7+clamp(at(c.s+18).k*250,-3,3)
    for(const b of cars)if(!b.finished&&!b.d.out&&b.s>c.s&&b.s-c.s<22&&abs(b.t-c.t)<3.8){
      lane=b.t>0?-4:4
      if(b.s-c.s<10)target=min(target,b.v)
    }
    // Avoid turning into a car that is still alongside.
    for(const b of cars)if(b!==c&&!b.finished&&!b.d.out&&abs(c.s-b.s)<7){
      lane=c.t<b.t?min(lane,b.t-3.25):max(lane,b.t+3.25)
    }
    lane=clamp(lane,-6,6)
    turn=clamp((lane-c.t)*.42,-1,1)
    throttle=clamp((target-c.v)*.5,-1,.85-c.id*.045)
  }
  const health=Damage.step(c,dt,throttle)
  if(c.d.out)return
  c.wallLock=max(0,c.wallLock-dt)
  const off=abs(c.t)>8.6
  c.gravel=gravel(c.s,c.t)
  c.gravelTime=c.gravel?c.gravelTime+dt:0
  // Let a slow car crawl out of gravel. A fast car retains its lateral
  // momentum while longitudinal drag builds and braking effectiveness falls.
  const loose=c.gravel?clamp(c.v/32,.18,1):0
  const grip=health.grip*(1-.8*loose)
  const drag=c.gravel?min(41,c.v*1.05):off?c.v*.76:0
  const force=throttle>0?12*health.power*(1-.65*loose):20*health.braking*(1-.6*loose)
  const prevSpeed=c.v
  c.v=clamp(c.v+dt*(force*throttle-1.1-.00132*c.v*c.v-health.drag-drag),0,91)
  if(ai){
    const lateral=turn*11*grip+health.pull-(off?c.t*.49:0)+loose*2*sin(clock*16)
    c.u+=(lateral-c.u)*min(1,dt*(1+5*grip))
    c.steer=turn
    c.yaw=clamp(c.u/(c.v+15),-.34,.34)+loose*.13*sin(c.gravelTime*9)
    c.t+=c.u*dt*min(1,c.v/10)
    c.s+=c.v*dt*clamp(1+c.t*p.k,.85,1.15)
  }else advancePlayer(c,dt,turn,grip,loose,health.pull,prevSpeed)
  const side=c.t>0?1:-1,limit=barrier(c.s,side)-1.35
  if(abs(c.t)>=limit)wallContact(c,side,limit)
  Skid.step(c,dt,throttle,clock+retireTime)
}
// CarArt spans 5.6 m wing to wing and up to 2.78 m at full steering lock.
// Use the same world pose as the renderer, including on the inside of bends.
const carHalfLength=2.88,carHalfWidth=1.43
function footprint(c){
  const p=point(c.s,c.t),heading=p.a+c.yaw
  return {c,p,heading,x:cos(heading),y:sin(heading)}
}
function moveFootprint(body,dx,dy){
  const {c,p,heading}=body
  const slip=c.u-c.v*sin(c.yaw)
  // Race distance isn't world distance. Invert the road projection locally,
  // keeping unwrapped lap progress and the car's original world heading.
  for(let i=0;i<5;i++){
    const r=body.p,x=p.x+dx-r.x,y=p.y+dy-r.y
    if(abs(x)+abs(y)<1e-6)break
    const q=point(c.s+.05,c.t),ca=cos(r.a),sa=sin(r.a)
    const scale=((q.x-r.x)*ca+(q.y-r.y)*sa)/.05
    c.s+=clamp((x*ca+y*sa)/max(.1,scale),-5,5)
    c.t+=y*ca-x*sa
    body.p=point(c.s,c.t)
  }
  const t=clamp(c.t,1.35-barrier(c.s,-1),barrier(c.s,1)-1.35)
  if(t!==c.t){c.t=t;body.p=point(c.s,c.t)}
  c.yaw=angle(heading-body.p.a)
  if(c===me&&!c.d.out)c.u=c.v*sin(c.yaw)+slip
}
function contactSpeed({c,p},nx,ny){
  const along=c===me&&!c.d.out?c.v*cos(c.yaw):c.v
  return (nx*cos(p.a)+ny*sin(p.a))*along+(ny*cos(p.a)-nx*sin(p.a))*c.u
}
function bump(body,nx,ny,dx,dy,speed,fresh){
  const {c,p,x,y}=body
  const forward=x*nx+y*ny
  if(fresh){
    const zone=abs(forward)<.71?'side':forward>0?'front':'rear'
    hit(c,zone,x*dy-y*dx>0?1:-1,min(1,speed/(zone==='side'?21:34)))
  }
  const impulse=.56*speed
  c.v=clamp(c.v-impulse*forward,0,91)
  c.u-=impulse*(ny*cos(p.a)-nx*sin(p.a))
}
function collide(){
  // Retired cars are still visible, so they remain solid. Revisit pairs
  // after a correction in case another car or a barrier blocked the push.
  const boxes=cars.map(c=>c.finished?null:footprint(c))
  for(let pass=0;pass<48;pass++){
    let changed=false
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j],key=i*boxes.length+j
      if(!a||!b)continue
      const dx=b.p.x-a.p.x,dy=b.p.y-a.p.y
      if(dx*dx+dy*dy>64){
        if(!pass)contacts.delete(key)
        continue
      }
      // Separating axis test. Project both rectangles onto each car's
      // forward and right axes and resolve along the shallowest overlap.
      const dot=abs(a.x*b.x+a.y*b.y),cross=abs(a.x*b.y-a.y*b.x)
      const length=carHalfLength*(1+dot)+carHalfWidth*cross
      const width=carHalfWidth*(1+dot)+carHalfLength*cross
      let depth=Infinity,nx,ny
      for(const {x,y} of [a,b]){
        const f=x*dx+y*dy,r=x*dy-y*dx
        if(length-abs(f)<depth){
          depth=length-abs(f);nx=f<0?-x:x;ny=f<0?-y:y
        }
        if(width-abs(r)<depth){
          depth=width-abs(r);nx=r<0?y:-y;ny=r<0?-x:x
        }
      }
      if(!pass&&depth<-.45)contacts.delete(key)
      if(depth<=0)continue
      const closing=max(0,contactSpeed(a,nx,ny)-contactSpeed(b,nx,ny))
      const fresh=!contacts.has(key)
      bump(a,nx,ny,dx,dy,closing,fresh)
      bump(b,-nx,-ny,-dx,-dy,closing,fresh)
      contacts.add(key)
      // A following car yields the lost distance in a rear-end hit.
      // Otherwise share the correction, including head-on collisions.
      const fa=a.x*nx+a.y*ny,fb=b.x*nx+b.y*ny
      let share=.5
      if(!pass&&fa>.71&&fb>.71)share=1
      if(!pass&&fa<-.71&&fb<-.71)share=0
      // Over-relax on repeat passes to free a queue against a wall.
      const push=depth*(pass?1.45:1)+.012
      if(share)moveFootprint(a,-nx*push*share,-ny*push*share)
      if(share<1)moveFootprint(b,nx*push*(1-share),ny*push*(1-share))
      changed=true
    }
    if(!changed)break
  }
}
function simulate(dt,turn,throttle){
  count-=dt
  if(count>0)return
  if(!me.d.out)clock+=dt
  impactPulse=max(0,impactPulse-dt*2)
  for(const c of cars)drive(c,dt,turn,throttle)
  collide();particlesStep(dt)
  for(const c of cars)if(c!==me&&!c.d.out&&c.s>=L){c.finished=true;c.s=L+10}
  if(me.d.out){retireTime+=dt;return retireTime>3.2?'retired':null}
  if(me.s>=L)return 'done'
}
