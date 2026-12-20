'use strict'

// The park is a flat world in metres. s and t are its long and short
// axes, independent of the current circuit, its curvature or lap seam.
const Freeride=(()=>{
  const {sin,cos,abs,min,max,sign,PI,exp}=Math
  const limit=(a,n)=>max(-n,min(a,n))
  const parkS=240,parkT=165,ramps=[],rings=[]
  // Each jump and its gate share a local forward axis. A straight launch
  // from any starting bay clears the first gate without a boost.
  function jump(s,t,yaw,length,width,h,reach,z,r){
    ramps.push({s,t,yaw,length,width,h})
    rings.push({s:s+reach*cos(yaw),t:t+reach*sin(yaw),z,r,yaw})
  }
  jump(-130,0,0,24,36,6,40,9.5,9.25)
  jump(52,0,0,28,24,6,44,10.5,7.4)
  jump(167,42,PI/2,20,20,4,34,7,6)
  jump(76,116,PI,26,22,6,42,10,7)
  jump(-72,116,PI,28,24,7,44,12,7)
  jump(-151,65,-PI/2,22,20,5,39,9,6)
  jump(-90,-108,0,28,24,6,42,11,7)
  jump(103,-86,PI/4,24,22,6,38,10,6)
  // Quarter charges line the taxiways. The four big refills reward
  // routing out to the corners between jumps.
  const pads=[
    [-171,-5],[-167,5],[-40,4],[24,-5],[145,5],[167,-12],
    [0,54],[0,-58],[-43,116],[67,-108],[-151,103],[-132,-108],
    [-196,-126,1],[192,-126,1],[192,126,1],[-196,126,1]
  ].map(([s,t,charge=.25])=>({s,t,charge,r:charge===1?3.6:2.4}))
  function recharge(k,dt){
    // The mask is the only cooldown state the camera needs. Each pilot
    // has a separate set, even when the same pad is crossed together.
    const collect=k.grounded&&k.occupied&&!k.stopping&&!k.blaze&&k.boost<1
    if(!collect&&!k.padMask)return
    for(let i=0;i<pads.length;i++){
      const bit=1<<i
      if(k.padMask&bit){
        if((k.padWait[i]-=dt)>1e-8)continue
        k.padMask&=~bit
      }
      if(!collect)continue
      const {s,t,r,charge}=pads[i],x=k.s-s,y=k.t-t
      if(x*x+y*y>r*r)continue
      k.boost=min(1,k.boost+charge);k.empty=false
      k.padWait??=[]
      k.padWait[i]=6
      k.padMask|=bit
    }
  }
  function spawn(k){
    k.s=-190;k.t=((k.slot||0)-1.5)*4
    k.yaw=k.z=k.vz=k.v=k.u=k.pitch=k.bank=k.pedal=k.steer=0
    k.grounded=true;k.reverse=k.boosting=false
    k.rings??=0;k.nextRing??=0
    k.padMask??=0
  }
  function ramp(s,t){
    for(const a of ramps){
      const x=s-a.s,y=t-a.t
      if(abs(x)+abs(y)>a.length+a.width)continue
      const c=cos(a.yaw),d=sin(a.yaw)
      if(abs(c*x+d*y)<=a.length*.5&&abs(c*y-d*x)<=a.width*.5)return a
    }
  }
  function level(a,s,t){
    return a?a.h*(.5+((s-a.s)*cos(a.yaw)+(t-a.t)*sin(a.yaw))/a.length):0
  }
  const floor=(s,t)=>level(ramp(s,t),s,t)
  function gate(k,s,t,z){
    const g=rings[k.nextRing],c=cos(g.yaw),d=sin(g.yaw)
    const x=(s-g.s)*c+(t-g.t)*d,y=(k.s-g.s)*c+(k.t-g.t)*d
    if(x===0||x*y>0)return
    // Sample the crossing of the hoop plane, not just the end of a tick.
    const f=x/(x-y)
    const across=(t-g.t+f*(k.t-t))*c-(s-g.s+f*(k.s-s))*d
    const height=z+.56+f*(k.z-z)-g.z
    if(across*across+height*height>(g.r-.5)**2)return
    k.rings++
    k.nextRing=(k.nextRing+1)%rings.length
    k.boost=1;k.empty=false
  }
  const forward=k=>k.reverse?-k.v:k.v
  function speed(k,v){
    k.reverse=v<0;k.v=abs(v)
  }
  function hit(k,force){
    if(force<1)return
    k.impact=max(k.impact,min(1,force/30))
    if(force>=14)Kart.crash(k,force)
  }
  function normal(k,x,y){
    const c=cos(k.yaw),d=sin(k.yaw)
    return forward(k)*(x*c+y*d)+k.u*(y*c-x*d)
  }
  function impulse(k,x,y,amount){
    const c=cos(k.yaw),d=sin(k.yaw)
    speed(k,forward(k)+amount*(x*c+y*d))
    k.u+=amount*(y*c-x*d)
  }
  function wall(k,x,y,depth){
    k.s+=x*depth;k.t+=y*depth
    const approach=-normal(k,x,y)
    if(approach<=0)return
    impulse(k,x,y,approach*1.36)
    hit(k,approach)
  }
  function fence(k){
    const c=abs(cos(k.yaw)),d=abs(sin(k.yaw))
    const a=abs(k.s)+1.6*c+.85*d-parkS,b=abs(k.t)+1.6*d+.85*c-parkT
    if(a>0)wall(k,-sign(k.s),0,a)
    if(b>0&&!k.burst)wall(k,0,-sign(k.t),b)
  }
  function surface(k,dt,s,t,z){
    const from=ramp(s,t)
    let to=ramp(k.s,k.t),h=level(to,k.s,k.t)
    // A solid wedge can be approached from its low end or landed on.
    // Entering a side or back below the deck hits that face instead.
    if(to&&to!==from&&h>z+.3){
      const c=cos(to.yaw),d=sin(to.yaw),x=k.s-to.s,y=k.t-to.t
      const rear=to.length*.5-(x*c+y*d),side=y*c-x*d
      if(rear<to.width*.5-abs(side))wall(k,c,d,rear+.01)
      else wall(k,-d*sign(side),c*sign(side),to.width*.5-abs(side)+.01)
      if(k.burst)return
      to=null;h=0
    }
    if(k.grounded&&from&&!to&&z>.08){
      // Carry the vertical component of the takeoff vector over the lip.
      const along=(k.s-s)*cos(from.yaw)+(k.t-t)*sin(from.yaw)
      k.vz=min(11,max(0,along*from.h/(dt*from.length)))
      k.grounded=false
    }
    if(!k.grounded){
      const target=limit(1.7*(15-k.z),11)
      const thrust=k.jet?23*sin(k.pitch):k.boosting?max(0,min(26,9.81+4.5*(target-k.vz))):0
      const a=thrust-9.81
      k.z+=dt*(k.vz+.5*dt*a)
      k.vz+=dt*a
      if(k.z>25){k.z=25;k.vz=min(k.vz,0)}
      if(k.z<=h){
        const drop=max(0,-k.vz)
        k.vz=0;k.z=h;k.grounded=true;k.boosting=false
        k.impact=max(k.impact,min(.32,drop*.019))
        if(drop>(k.flip?14:18))hit(k,drop)
      }
    }else k.z=h
    const tilt=to&&k.grounded?Math.atan(to.h/to.length):0
    const pitch=k.grounded?tilt*cos(k.yaw-(to?.yaw||0)):limit(k.vz*.04,.48)
    const bank=k.grounded?tilt*sin(k.yaw-(to?.yaw||0)):k.steer*.52
    if(k.grounded)k.pitch+=(pitch-k.pitch)*(1-exp(-dt*14))
    k.bank+=(bank-k.bank)*(1-exp(-dt*12))
  }
  function step(k,dt,input){
    if(!k.park||k.burst||dt<=0)return
    const s=k.s,t=k.t,z=k.z,control=k.occupied&&!k.stopping
    cometThrust(k,dt,input,control&&!k.blaze)
    const turn=control?limit(input.turn||0,1):0
    k.pedal=control?limit(input.throttle||0,1):0
    // Steering still works at rest. Carry momentum through a turn in
    // the air, and let the tires progressively recover grip on landing.
    k.steer+=(turn*(.5+.5*abs(turn))-k.steer)*(1-exp(-22*dt))
    const rate=k.grounded?2.9/(1+.024*k.v):2.25
    const yaw=dt*k.steer*rate*(k.reverse&&k.grounded&&k.v>1?-1:1)
    k.yaw+=yaw
    if(abs(k.yaw)>PI)k.yaw-=2*PI*sign(k.yaw)
    const slip=yaw*(k.grounded?.33:k.boosting?.54:.86),v=forward(k)
    let drive=v*cos(slip)+k.u*sin(slip)
    k.u=(k.u*cos(slip)-v*sin(slip))*exp(-dt*(k.flip?1.3:k.grounded?7.5:.54))
    const braking=k.pedal*drive<0
    const power=k.jet?23*cos(k.pitch):k.boosting?19+12*max(0,1-k.v/20):0
    drive+=dt*(power+(k.jet?max(0,k.pedal)*5:k.pedal*(braking?25:k.grounded?k.pedal<0?10:16:8)))
    const drag=dt*((k.grounded?1.35:.26)+.0031*drive*drive)
    drive=sign(drive)*max(0,abs(drive)-drag)
    // Backwards dodges and rebounds can briefly exceed reverse speed.
    speed(k,max(min(-13,v+dt*12),min(max(58,v-dt*12),drive)))
    const c=cos(k.yaw),d=sin(k.yaw)
    k.s+=dt*(forward(k)*c-k.u*d)
    k.t+=dt*(forward(k)*d+k.u*c)
    k.tireSlip=k.grounded?min(1,abs(k.u)*.1):0
    fence(k)
    if(!k.burst)surface(k,dt,s,t,z)
    if(control&&!k.burst)gate(k,s,t,z)
    if(!k.burst)recharge(k,dt)
  }
  function collide(cars){
    for(let i=0;i<cars.length;i++){
      const a=cars[i].kart
      if(!a?.park||a.burst)continue
      for(let j=i+1;j<cars.length&&!a.burst;j++){
        const b=cars[j].kart
        if(!b?.park||b.burst||abs(a.z-b.z)>1.12)continue
        const x=b.s-a.s,y=b.t-a.t
        if(x*x+y*y>14)continue
        // Reuse the circuit's oriented hull test, without its projection,
        // race damage model, spin states or contact latches.
        const box=k=>({x:cos(k.yaw),y:sin(k.yaw),h:Kart.shape(k)})
        const {depth,nx,ny}=overlap(box(a),box(b),x,y)
        if(depth<=0)continue
        const push=.5*depth+.005
        a.s-=nx*push;a.t-=ny*push;b.s+=nx*push;b.t+=ny*push
        const closing=normal(a,nx,ny)-normal(b,nx,ny)
        if(closing>0){
          impulse(a,nx,ny,-.69*closing);impulse(b,nx,ny,.69*closing)
          hit(a,.68*closing);hit(b,.68*closing)
        }
        if(!a.burst)fence(a)
        if(!b.burst)fence(b)
      }
    }
  }
  return {step,collide,floor,rings,ramps,pads,spawn,parkS,parkT,ramp,level}
})()
