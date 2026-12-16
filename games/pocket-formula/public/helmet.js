'use strict'

// One loose helmet per driver. The race owns the object, including after
// re-entry. Collision response uses the same road frame as the cars.
const Helmet=(()=>{
  const canThrow=c=>!!(c.walk&&!c.helmet&&!c.helmetThrown&&!c.walk.hit&&!c.walk.kart&&!c.walk.jump&&!c.walk.thrown)
  // The server can send one bit instead of the three velocity components.
  const ready=h=>h.ready??(h.z===0&&h.rise===0&&hypot(h.v,h.u)<=2.5)
  function canPickup(c){
    const w=c.walk,h=c.helmet
    if(!w||!h||c.finished||!w.thrown||w.hit||w.kart||w.jump||!ready(h))return false
    if(w.safe!==h.safe||(w.safe&&w.t*h.t<0)||abs(roadGap(h,w))>5)return false
    const a=point(w.s,w.t),b=point(h.s,h.t)
    return hypot(a.x-b.x,a.y-b.y)<=2
  }
  function pickup(c){
    if(!canPickup(c))return false
    c.helmet=null
    c.helmetThrown=c.walk.thrown=false
    c.walk.throwTime=.5
    return true
  }
  function launch(c,aim){
    if(!canThrow(c))return false
    const w=c.walk
    if(aim)w.yaw=aim.yaw
    c.helmetThrown=w.thrown=true;w.throwTime=0
    c.helmet={s:w.s,t:w.t,z:1.55,angle:w.yaw,age:0,spin:13,
      v:12*cos(w.yaw),u:12*sin(w.yaw),rise:aim?7*aim.d/12+1.2/aim.d:4.6,safe:w.safe,lock:0,shot:aim?.d||0}
    return true
  }
  function bounds(h){
    const side=h.t<0?-1:1,wall=Foot.wall(h.s,side),width=Foot.refuge(h.s,side)
    // A throw can clear the wall. Keep the landing on the walkable apron,
    // including the narrow ledge by pit lane and the gaps at its ends.
    if(!width)h.safe=false
    else if(h.z>1.05)h.safe=abs(h.t)>wall
    if(h.safe&&abs(h.t)>wall+width){
      h.t=side*(wall+width);h.u=-side*abs(h.u)*.12
    }else if(h.safe&&h.z<=1.05&&abs(h.t)<wall+.2){
      h.t=side*(wall+.2);h.u=side*abs(h.u)*.5
    }else if(!h.safe&&(!width||h.z<=1.05)&&abs(h.t)>wall-.2){
      h.t=side*(wall-.2);h.u=-side*abs(h.u)*.5
    }
  }
  // A loose helmet can land on a parked wreck or be covered by one
  // later. Roll it off toward the nearest clear spot the driver can reach.
  function dislodge(h,cars){
    if(Foot.contact(h.s,h.t,cars)!=='blocked')return
    const scale=max(.55,1-at(h.s).k*h.t)
    for(let r=.4;r<=8;r+=.4)for(let i=0;i<16;i++){
      const x=cos(i*PI/8),y=sin(i*PI/8)
      const s=h.s+r*x/scale,t=h.t+r*y
      if(abs(t)>Foot.wall(s,t<0?-1:1)-.9||Foot.contact(s,t,cars))continue
      const speed=min(3,hypot(h.v,h.u)*.45)
      h.s=s;h.t=t;h.v=x*speed;h.u=y*speed
      return
    }
  }
  function step(c,dt,cars){
    const h=c.helmet
    if(!h)return
    if(c.walk?.thrown)c.walk.throwTime=min(.5,(c.walk.throwTime??.5)+dt)
    h.age+=dt
    h.s+=h.v*dt;h.t+=h.u*dt
    h.angle+=h.spin*dt
    if(h.z>0||h.rise>0){
      h.rise-=14*dt
      h.z+=h.rise*dt
      if(h.z<=0){
        h.z=0;h.rise=h.rise< -1.3?-h.rise*.44:0
        h.u*=.68;h.v*=.68;h.spin*=.68
      }
    }else{
      const drag=max(0,1-2.1*dt)
      h.u*=drag;h.v*=drag;h.spin*=drag
      if(abs(h.v)+abs(h.u)<.05)h.u=h.v=h.spin=0
    }
    bounds(h)
    if(h.shot)TrackCrew.strike(c,cars)
    if(h.safe||h.z>1.05||(h.lock-=dt)>0)return
    let parked=false
    for(const b of (typeof Kart==='undefined'?cars:Kart.field(cars))){
      if(b.comet&&b.z>h.z+.18)continue
      if(!b.finished&&b.v<.5&&abs(roadGap(h,b))<9&&abs(h.t-b.t)<4)parked=true
      if(b.finished||b.pit||b.d.out||b.v<4)continue
      const ds=roadGap(h,b),offset=h.t-b.t
      if(abs(ds)>4||abs(offset)>4)continue
      const ca=cos(b.yaw),sa=sin(b.yaw)
      const across=offset*ca-ds*sa
      const along=abs(ds*ca+offset*sa)
      if(b.isKart?along>1.26||abs(across)>.89:along>3||abs(across)>1.56)continue
      // A light front-wing scuff. Never go through the crash/retirement
      // rolls or cause an intact wing to separate from loose debris.
      const damage=.012+.038*min(1,b.v/85)
      if(b.d.front<.95){
        b.d.front=min(.95,b.d.front+damage*(b.d.level==='basic'?.3:1))
        b.d.frontSide=across<0?-1:1
      }
      b.impact=max(b.impact,.12)
      if(b===me)impactPulse=max(impactPulse,.12)
      h.lock=.65;h.rise=3.4;h.v=6+min(10,b.v*.12)
      h.u=across<0?-8:8;h.spin=19
      return
    }
    if(parked&&h.z<.5)dislodge(h,cars)
  }
  return {launch,step,canThrow,ready,canPickup,pickup}
})()
