'use strict'

// Remember the other seat, not its car position. A driver can stop, climb
// out or leave in a kart while the wreck is still sliding to a halt.
const Temper=(()=>{
  const {abs,min,max,hypot,atan2,cos,sin,PI}=Math
  const distance=(a,b)=>TrackCrew.distance(a,b)
  function remember(c,target,force,provoked=false){
    if(c.human||c.walk||c.finished||c.pit||c.d.out||c.id===target)return
    const prev=c.temper
    if(prev?.stopping)return
    const repeat=prev?.target===target
    if(repeat)force=min(1.8,max(prev.force,force)+.28)
    else if(prev?.force>force&&prev.age<.7)return
    c.temper={target,force,age:0,provoked:repeat||provoked}
    // A runner can remember the instigator briefly even if they chose
    // not to leave the car to argue immediately after the incident.
    if(c.kind&&c.temper.provoked)c.lastProvocation={target,expires:clock+retireTime+9}
  }
  function contact(a,b,speed){
    // Ignore drafting, unoccupied vehicles and pile-ups into old wrecks.
    if(speed<12||a.pit||b.pit||a.d.out||b.d.out||a.walk||b.walk||
      a.isKart&&!a.occupied||b.isKart&&!b.occupied)return
    const force=min(1.1,.4+speed/60)
    remember(a,b.ownerId??b.id,force)
    remember(b,a.ownerId??a.id,force)
  }
  function provoke(victim,owner){
    remember(victim,owner.id,1.7,true)
  }
  function cancel(c){
    if(c.temper.stopping&&!c.d.out)c.engineOff=false
    delete c.temper
  }
  function consider(c,a,cars,dt){
    a.age+=dt
    if(c.finished||c.pit||c.walk||c.d.fire||c.d.blast||c.d.out==='Engine fire'||
      c.d.broken===31||Damage.roll(c)?.inverted||c.rescue?.body||c.rescue?.safe)
      return cancel(c)
    if(c.d.out){
      // Allow a spin into the wall shortly after the triggering contact.
      if(c.retired>8)return cancel(c)
      if(!Foot.canExit(c)||c.retired<1.2+.95*c.style.care)return
    }else{
      // Basic and Medium can leave both cars intact. A repeat offender
      // or a direct arcade hit can tempt a stopped rival out once per race.
      // Never brake a racing car for this or strand a passenger.
      if(a.age>3||c.order||c.walkedOut)return cancel(c)
      if(!a.provoked)return
      // Match drive()'s low-speed steering. At rest c.u is a steering
      // request, not continuing sideways motion.
      if(c.skating||hypot(c.v,c.u*min(1,c.v/10))>=.5){
        if(a.stopping)cancel(c)
        return
      }
      const b=cars[a.target]
      if(!b||b.finished||b.rescue?.absent||distance(c,b.walk||b)>18||
        (b.walk?!available(b):b.v>4)||cars.some(v=>v.walk?.ride===c.id))return cancel(c)
    }
    // Only one decision per incident. Driver style and impact strength
    // affect the odds, with a higher bar for walking out of a running car.
    if(!a.stopping){
      const odds=(c.stock?.18:.045)*a.force*(.75+.5*c.style.attack)
      const roll=c.d.random()
      a.willing=roll<odds*(c.stock?.72:.4)
      if(roll>=odds||!c.d.out&&!a.willing)return cancel(c)
      if(!c.d.out){
        a.stopping=true
        c.engineOff=true
        a.yaw=c.yaw
        a.delay=.6+.5*c.style.care
      }
    }
    if(!c.d.out){
      c.v=c.u=c.steer=0
      c.yaw=a.yaw
      if((a.delay-=dt)>0)return
    }
    if(cars.filter(b=>b.temper?.phase&&b.temper.phase!=='cool').length>=2||
      !Foot.startOnFoot(c,cars))return cancel(c)
    // An AI leaving a wreck doesn't create a new player supply station.
    c.walk.post=null
    c.walkedOut=true
    c.engineOff=true
    c.slide=c.skating=null
    Object.assign(a,{age:0,phase:'argue',swing:0,wait:0,swings:0,turn:c.id%2?1:-1})
  }

  function available(b){
    const w=b.walk
    return w&&!w.hit&&!w.safe&&!w.jump&&!w.shield&&!w.kart&&!w.scoot&&w.ride==null&&
      !w.work&&!w.reviving&&!w.returning&&!w.kit&&b.temper?.phase!=='cool'&&
      b.rescue?.reviving==null&&!(typeof Rescue!=='undefined'&&Rescue.busy(b))
  }
  // The same contextual Use action works on a phone or a gamepad.
  // It can only stop a dispute that this AI already started with you.
  function challenger(c,cars){
    const w=c.walk
    if(!c.human||!available(c)||w.instrument||w.hail||w.camera||w.reply||c.finished)return
    let rival,reach=1.85
    for(const b of cars){
      const a=b.temper
      if(!a||a.target!==c.id||b.human||!available(b)||
        !(a.phase==='chase'||a.phase==='shove'||a.phase==='argue'&&a.swings))continue
      const p=b.walk,d=distance(w,p)
      if(d<=reach&&!Foot.contact(w.s+roadGap(p,w)*.5,(w.t+p.t)*.5,cars)){
        rival=b;reach=d
      }
    }
    return rival
  }
  function reply(c,cars){
    const b=challenger(c,cars)
    if(!b)return false
    const w=c.walk
    w.yaw=face(w,b.walk);w.reply=.42;w.flag=w.dash=0
    delete c.stagger
    b.temper.phase='cool';b.temper.swing=0;b.temper.think=0
    b.stagger={yaw:w.yaw,time:.24,back:true}
    TrackCrew.tell(w,'#'+b.number+' backed off',1.5)
    return true
  }
  // A shove only moves the other runner, briefly and without a knockdown.
  // A wall, a parked chassis or starting a rescue cancels the remaining push.
  function stagger(b,cars,dt){
    const p=b.stagger,w=b.walk
    if(available(b)||p.back&&w&&!w.hit&&!w.jump&&!w.safe){
      const step=6*p.time/.24*min(dt,p.time)
      const s=w.s+step*cos(p.yaw)/max(.55,1-at(w.s).k*w.t),t=w.t+step*sin(p.yaw)
      if(abs(t)<Foot.wall(s,t<0?-1:1)-.9&&!Foot.contact(s,t,cars)){
        w.s=s;w.t=t
        if((p.time-=dt)>0)return
      }
    }
    delete b.stagger
  }
  function face(w,target){
    return atan2(target.t-w.t,roadGap(target,w)*max(.55,1-at(w.s).k*w.t))
  }
  function shove(c,a,b,cars,dt){
    a.punch+=dt
    a.swing=max(0,sin(PI*min(1,a.punch/.46)))
    const w=c.walk,r=b.walk
    if(available(b)){
      w.yaw=face(w,r)
      if(a.punch>=.23&&a.punch-dt<.23&&distance(w,r)<1.25&&
        !Foot.contact(w.s+roadGap(r,w)*.5,(w.t+r.t)*.5,cars)){
        delete r.theft
        b.stagger={yaw:w.yaw,time:.24}
        if(b.human)TrackCrew.tell(r,'#'+c.number+' shoved you!',1.3)
      }
    }
    if(a.punch>=.46){
      a.swing=0
      a.wait=1.15
      a.phase=++a.swings>=2?'cool':'argue'
    }
  }
  // Follow a blocked chassis around one end rather than oscillating between
  // left and right every frame. Foot.step owns actual contacts and vaults.
  function steer(w,a,yaw,pace,cars,dt){
    a.think=(a.think||0)-dt
    if(a.think<=0){
      const scale=max(.55,1-at(w.s).k*w.t)
      a.think=.11
      const stride=dt*pace*(w.scoot?12:w.dash?11:7.4)
      for(const angle of [0,1,1.65,2.2,-1,-1.65,-2.2]){
        const heading=yaw+a.turn*angle
        const ds=cos(heading)/scale,dx=sin(heading)
        const s=w.s+.68*ds,t=w.t+.68*dx
        if(abs(t)>Foot.wall(s,t<0?-1:1)-.9||Foot.contact(s,t,cars)||
          Foot.contact(w.s+.14*ds,w.t+.14*dx,cars)||
          Foot.contact(w.s+stride*ds,w.t+stride*dx,cars))continue
        if(angle<0)a.turn=-a.turn
        a.heading=heading
        break
      }
    }
    return {walkX:pace*sin(a.heading??yaw),walkY:pace*cos(a.heading??yaw)}
  }
  // A rider with a mechanical retirement stays down. An intact bike
  // remains on the road while its AI rider tumbles, then gets back up.
  function down(c){
    c.walk.post=null
    c.temper={phase:'cool',target:c.id,age:0,wait:0,swing:0,turn:1,stopping:true,fallen:5}
  }
  function act(c,a,cars,dt){
    const w=c.walk,b=cars[a.target]
    if(a.fallen&&w.hit&&!w.motion&&c.d.out==='Driver hit'&&(a.fallen-=dt)<=0){
      c.d.out='';c.retired=c.finishTime=0
      c.walk={s:w.s,t:w.t,yaw:w.yaw,speed:0,stride:0,z:0,jump:0,safe:false,hit:false,shield:2}
      return
    }
    if(w.hit||w.jump||w.safe){
      a.phase='cool';a.swing=0
      if(w.hit||w.jump)Foot.step(c,dt,{},cars)
      else w.yaw=w.t<0?PI/2:-PI/2
      return
    }
    a.age+=dt
    a.wait=max(0,a.wait-dt)
    if(!b||b.finished||b.rescue?.absent||a.age>9||c.d.fire){
      a.phase='cool';a.swing=0
    }
    let input={}
    if(a.loss&&TheftAI.step(c,cars,dt))input.steal=true
    else if(a.seek!=null){
      const target=cars[a.seek]
      input=steer(w,a,face(w,target),.77,cars,dt)
    }else if(a.phase==='cool'){
      if(!c.d.out){
        // Fall back to the ordinary Return action if a pile-up pins the
        // driver outside. The car's timing, damage and position stay put.
        if(Foot.canEnter(c)||a.age>18){
          TrackCrew.leave(c)
          return cancel(c)
        }
        input=steer(w,a,face(w,c),.85,cars,dt)
      }else{
        let side=w.t<0?-1:1
        if(!Foot.refuge(w.s,side))side=-side
        input=Foot.canJump(c)?{action:'jump',actionSeq:(c.actionSeq||0)+1}:
          steer(w,a,side*PI/2,.66,cars,dt)
      }
    }else if(a.phase==='shove')shove(c,a,b,cars,dt)
    else{
      const rival=b.walk||b,gap=distance(w,rival)
      w.yaw=face(w,rival)
      a.phase='argue'
      if(!a.willing||gap>24||!b.walk&&b.v>3){
        if(a.age>2.8)a.phase='cool'
      }else if(a.age>.9&&!a.wait&&!w.shield){
        // Give a stopped rival time to get out, but don't pick a fight
        // with someone else just because the other driver has gone.
        if(!b.walk||available(b)){
          if(gap>(b.walk?1.02:3.4)){
            a.phase='chase'
            input=steer(w,a,w.yaw,.78,cars,dt)
          }else if(b.walk){
            a.phase='shove';a.punch=0
          }
          if(b.human&&b.walk&&!a.warned){
            a.warned=true
            if(!b.walk.ttl)TrackCrew.tell(b.walk,'#'+c.number+' wants a word!',1.8)
          }
        }
      }
    }
    if(Foot.step(c,dt,input,cars)==='hit'&&!c.d.out){
      c.d.out='Driver hit'
      c.finishTime=clock
    }
  }
  function step(cars,dt){
    if(typeof ChaosAI!=='undefined'&&mixedSeries)ChaosAI.step(cars,dt)
    for(const c of cars){
      if(c.walk?.reply)c.walk.reply=max(0,c.walk.reply-dt)
      if(c.stagger)stagger(c,cars,dt)
      const a=c.temper
      if(!a||c.outing)continue
      if(c.stagger?.back)continue
      if(a.phase)act(c,a,cars,dt)
      else consider(c,a,cars,dt)
    }
  }
  function snapshot(c){
    const a=c.temper
    return a?.phase?{phase:a.phase,target:a.target,...(a.swings?{swings:a.swings}:{}),swing:Math.round(a.swing*100)/100}:null
  }
  return {contact,provoke,steer,step,snapshot,challenger,reply,down}
})()
