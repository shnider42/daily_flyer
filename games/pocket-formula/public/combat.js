'use strict'

// Chaos tools travel with the player, including when the chassis changes.
// The client requests a tool and holds a trigger. Origins, targets, impact
// results, trap placement and lifetimes all come from the shared simulation.
const Combat=(()=>{
  const {cos,sin,hypot,abs,max,min,round}=Math
  const tools=['pistol','machine','mine','oil','spikes']
  const q=x=>round(x*1000)/1000
  function init(c){
    c.combat={weapon:'pistol',wait:0,serial:0,shot:null,held:false,traps:[]}
  }
  function field(cars){
    const bodies=Kart.field(cars),service=Recovery.vehicles(cars)
    const ground=service.length?bodies.concat(service):bodies
    const patrol=typeof Police!=='undefined'&&Police.vehicles(cars)
    return patrol?.length?ground.concat(patrol):ground
  }
  function ready(c){
    if(!c?.combat||c.finished||c.pit||c.rescue?.absent||Rescue.busy(c))return false
    const w=c.walk
    if(!w)return !c.d.out
    if(w.kart)return !!c.kart&&!c.kart.d.out&&!c.kart.burst&&!c.kart.park&&!c.kart.z
    return !w.hit&&!w.safe&&!w.jump&&!w.gust&&!w.scoot&&!w.camera&&!w.instrument&&
      !w.theft&&!w.kit&&!w.work&&!w.returning&&w.ride==null&&!c.stagger
  }
  const standing=c=>c.walk&&!c.walk.hit&&!c.walk.kart&&!c.walk.safe&&!c.walk.jump&&
    !c.walk.shield&&!c.walk.gust&&c.walk.ride==null&&!c.rescue?.absent
  const origin=c=>c.walk?.kart?c.kart:c.walk||c
  function damage(b,power,owner,from){
    if(b.isPolice)return Police.hurt(b,power,owner)
    if(owner?.law&&power>0)Police.witness(owner,b)
    if(b.isMedic)return Recovery.hurt(b,power,owner)
    if(b.d.out&&b.d.out!=='Driver hit'||b.finished||b.pit||b.burst)return
    if(!b.human&&!b.isKart&&!b.walk)Temper.provoke(b,owner)
    const side=from.t>b.t?1:-1
    if(power>=1){
      hit(b,'side',side,1,45,0,.8)
      if(typeof Feats!=='undefined')Feats.impact(owner,b)
      if(!b.walk){b.u-=side*7;b.v*=.52}
      return
    }
    // A single round chips the body. Sustained fire delivers an ordinary
    // damaging impact, allowing the normal difficulty and wreck rules to run.
    b.pelt=(b.pelt||0)+power
    b.impact=max(b.impact||0,power)
    if(b.pelt>=.55){
      b.pelt-=.55
      hit(b,roadGap(b,from)>0?'rear':'front',side,.66,20,0,.45)
      if(typeof Feats!=='undefined')Feats.impact(owner,b)
    }else b.d.body=min(.97,b.d.body+power*.21)
  }
  // Test the first intersection in the firing lane, including the rounded
  // ends of a vehicle. Never pick a target through a wall or across a bridge.
  function trace(c,cars,bodies,weapon){
    const a=origin(c),yaw=a.yaw||0,x=cos(yaw),y=sin(yaw)
    const machine=weapon==='machine'
    let dist=machine?55:72,victim=null,person=false,target=null
    const scale=max(.55,1-a.t*at(a.s).k)
    for(let step=1;step<=dist;step+=1){
      const t=a.t+y*step
      if(abs(t)>=Foot.wall(a.s+x*step/scale,t<0?-1:1)){dist=step;break}
    }
    function consider(b,p,r,walker){
      const ds=roadGap(p,a)*scale,dt=p.t-a.t
      const along=ds*x+dt*y,across=abs(ds*y-dt*x)
      if(along<=0||along>dist+r||across>r+min(.96,along*.025))return
      const d=max(.05,along-Math.sqrt(max(0,r*r-across*across)))
      if(d<dist){dist=d;victim=b;person=walker;target=p}
    }
    for(const b of bodies){
      if(b===c||b===a||b.finished||b.pit||b.park||b.z>1.5||b.burst)continue
      if(standing(b))consider(b,b.walk,.6,true)
      if(b.isPolice&&b.officer&&!b.officer.hit)consider(b,b.officer,.65,true)
      if(b.isMedic&&b.medic)consider(b,b.medic,.6,true)
      if(b.isMedic&&b.partner)consider(b,b.partner,.6,true)
      if(abs(roadGap(b,a))>155)continue
      const h=contactHull(b),r=h.width,span=max(0,h.length-r)
      for(const offset of [-span,0,span]){
        const d=offset+h.offset
        consider(b,{s:b.s+cos(b.yaw)*d/scale,t:b.t+sin(b.yaw)*d},r,false)
      }
    }
    if(typeof Police!=='undefined')for(const v of Police.air(cars))consider(v,v,1.6,false)
    for(const b of Recovery.extras(cars))if(standing(b))consider(b,b.walk,.6,true)
    return {a,x,y,scale,dist,victim,person,target}
  }
  function shoot(c,cars,bodies,weapon){
    const {a,x,y,scale,dist,victim,person,target}=trace(c,cars,bodies,weapon)
    const machine=weapon==='machine',power=machine?.07:.14
    if(victim){
      if(!person)damage(victim,power,c,a)
      else if(victim.isPolice)Police.hurt(victim,power,c,true)
      else{
        if(c.law)Police.witness(c,victim)
        if(victim.isMedic)Recovery.hurtMedic(victim,power,c,target)
        else Foot.knock(victim,cars,a)
      }
    }
    const m=c.combat
    m.shot={s:q(a.s),t:q(a.t),endS:q(a.s+x*dist/scale),endT:q(a.t+y*dist),
      age:0,serial:++m.serial,type:weapon,hit:!!victim}
    m.wait=machine?.093:.4
  }
  function drop(c,type){
    const a=origin(c),distance=a===c.walk?1.65:contactHull(a).length+1.35
    const s=a.s-distance*cos(a.yaw)/max(.55,1-a.t*at(a.s).k)
    const t=a.t-distance*sin(a.yaw)
    if(abs(t)>Foot.wall(s,t<0?-1:1)-.35)return
    const m=c.combat
    if(m.traps.length>=3)m.traps.shift()
    m.traps.push({type,s:q(s),t:q(t),yaw:0,age:0,pop:-1})
    m.wait=2.3
  }
  function explode(h,c,cars,bodies){
    for(const b of Recovery.extras(cars))if(standing(b)&&TrackCrew.distance(b.walk,h)<4)Foot.knock(b,cars,h)
    for(const b of bodies){
      if(b.finished||b.pit||b.park||b.z>1.5)continue
      if(b.isPolice&&b.officer&&TrackCrew.distance(b.officer,h)<4)Police.hurt(b,1,c,true)
      if(b.isMedic&&b.medic&&TrackCrew.distance(b.medic,h)<4)Recovery.hurtMedic(b,1,c)
      if(b.isMedic&&b.partner&&TrackCrew.distance(b.partner,h)<4)Recovery.hurtMedic(b,1,c,b.partner)
      if(standing(b)&&TrackCrew.distance(b.walk,h)<4)Foot.knock(b,cars,h)
      if(TrackCrew.distance(b,h)<4.8)damage(b,1,c,h)
    }
  }
  function trap(h,c,cars,bodies,dt){
    h.age+=dt
    if(h.pop>=0){h.pop+=dt;return h.pop<.7}
    if(h.age<.8)return true
    if(h.age>24)return false
    const mine=h.type==='mine',oil=h.type==='oil'
    if(mine&&Recovery.extras(cars).some(b=>standing(b)&&TrackCrew.distance(b.walk,h)<1.15)){
      h.pop=0;explode(h,c,cars,bodies);return true
    }
    for(const b of bodies){
      if(b.finished||b.pit||b.park||b.z>.5||b.burst)continue
      if(mine&&(b.isPolice&&b.officer&&TrackCrew.distance(b.officer,h)<1.15||standing(b)&&TrackCrew.distance(b.walk,h)<1.15||
          b.isMedic&&b.medic&&TrackCrew.distance(b.medic,h)<1.15||
          b.isMedic&&b.partner&&TrackCrew.distance(b.partner,h)<1.15)){
        h.pop=0;explode(h,c,cars,bodies);break
      }
      if(b.d.out&&!b.isMedic||abs(roadGap(b,h))>6||abs(b.t-h.t)>4)continue
      const body=contactHull(b)
      if(abs(roadGap(b,h))>body.length+(mine?1.15:oil?2:.36)||abs(b.t-h.t)>body.width+(mine?1.15:2))continue
      if(mine){h.pop=0;explode(h,c,cars,bodies);break}
      if(b.walk||b.v<1||b.kind==='pod'||b.jumpZ>0)continue
      if(b.isPolice&&(!oil||!b.slick))Police.hurt(b,oil?.04:.25,c)
      if(oil){
        if(!b.slick)b.u+=min(9,b.v*.37)*(b.t<h.t?-1:1)
        b.slick=1.65
      }else{
        h.pop=0
        const wheel=b.t<h.t?1:0
        if(b.comet){b.energy=0;b.boost=0;b.v*=.46}
        else if(b.kind==='chariot'){
          hit(b,'side',wheel?1:-1,.62,12);b.v*=.73
          if(typeof Feats!=='undefined')Feats.impact(c,b)
        }
        else{
          b.d.tires[wheel]=max(.93,b.d.tires[wheel])
          b.d.tires[wheel+2]=max(.65,b.d.tires[wheel+2])
          b.v*=.65
        }
        if(b.isMedic)Recovery.hurt(b,.28,c)
        b.impact=max(.35,b.impact||0)
        break
      }
    }
    return true
  }
  function step(cars,dt,inputs,local){
    const bodies=field(cars)
    if(typeof ChaosTactics!=='undefined')ChaosTactics.step(cars,bodies)
    for(const b of bodies)if(b.slick){
      b.slick=max(0,b.slick-dt)
      if(!b.walk&&!b.d.out&&b.v>2){
        b.u+=Math.sign(b.u||1)*min(8,b.v*.4)*dt*b.slick
        b.yaw+=Math.sign(b.u||1)*dt*.65*b.slick
      }
    }
    for(const c of cars){
      const m=c.combat
      if(!m)continue
      const input=c.human?(inputs?inputs[c.slot]:local):c.walk?c.outing?.drive:c.tactics?.input
      if(m.shot&&(m.shot.age+=dt)>.15)m.shot=null
      m.wait=max(0,m.wait-dt)
      if(m.traps.length)m.traps=m.traps.filter(h=>trap(h,c,cars,bodies,dt))
      if(tools.includes(input?.weapon))m.weapon=input.weapon
      const pressed=input?.fire===true,edge=pressed&&!m.held
      m.held=pressed
      if(!pressed||m.wait>1e-6||!ready(c)||input.steal)continue
      if(c.walk?.shield)c.walk.shield=0
      if(m.weapon==='pistol'||m.weapon==='machine')shoot(c,cars,bodies,m.weapon)
      else if(edge)drop(c,m.weapon)
    }
  }
  function snapshot(c){
    const m=c.combat
    return {weapon:m.weapon,wait:q(m.wait),shot:m.shot?{...m.shot,age:q(m.shot.age)}:null,
      traps:m.traps.map(h=>({...h,age:q(h.age),pop:q(h.pop)}))}
  }
  return {field,step,init,ready,snapshot,damage,tools,trace}
})()
