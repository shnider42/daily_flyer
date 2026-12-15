'use strict'

// One loose helmet per driver. The race owns the object, including after
// re-entry. Collision response uses the same road frame as the cars.
const Helmet=(()=>{
  const canThrow=c=>!!(c.walk&&!c.helmet&&!c.helmetThrown&&!c.walk.hit&&!c.walk.jump&&!c.walk.thrown)
  function launch(c){
    if(!canThrow(c))return false
    const w=c.walk
    c.helmetThrown=w.thrown=true;w.throwTime=0
    c.helmet={s:w.s,t:w.t,z:1.55,angle:w.yaw,age:0,spin:13,
      v:12*cos(w.yaw),u:12*sin(w.yaw),rise:4.6,safe:w.safe,lock:0}
    return true
  }
  function step(c,dt,cars){
    const h=c.helmet
    if(!h)return
    if(c.walk?.thrown)c.walk.throwTime=min(.5,(c.walk.throwTime??.5)+dt)
    h.age+=dt
    if(h.age>90){c.helmet=null;return}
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
    const side=h.t<0?-1:1,wall=barrier(h.s,side)
    if(h.z>1.05)h.safe=abs(h.t)>wall
    else if(h.safe&&abs(h.t)<wall+.2){
      h.t=side*(wall+.2);h.u=side*abs(h.u)*.5
    }else if(!h.safe&&abs(h.t)>wall-.2){
      h.t=side*(wall-.2);h.u=-side*abs(h.u)*.5
    }
    if(h.safe||h.z>1.05||(h.lock-=dt)>0)return
    for(const b of cars){
      if(b.finished||b.pit||b.d.out||b.v<4)continue
      const ds=roadGap(h,b),offset=h.t-b.t
      if(abs(ds)>4||abs(offset)>4)continue
      const ca=cos(b.yaw),sa=sin(b.yaw)
      const across=offset*ca-ds*sa
      if(abs(ds*ca+offset*sa)>3||abs(across)>1.56)continue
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
      break
    }
  }
  return {launch,step,canThrow}
})()
