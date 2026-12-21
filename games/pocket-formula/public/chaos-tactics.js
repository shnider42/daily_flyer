'use strict'

// The room and solo simulation own all decisions. Drivers make occasional
// requests through the same trigger, hit test and trap rules as players.
const ChaosTactics=(()=>{
  const {abs,min,max,floor,cos,sin}=Math
  const guns=['pistol','machine'],drops=['oil','spikes','mine']
  let dispatchAt=0
  // Use the start hold and grid slot, independently of the fault RNG.
  function draw(a){
    a.seed=(Math.imul(1664525,a.seed)+1013904223)>>>0
    return a.seed/4294967296
  }
  function reset(cars,hold){
    dispatchAt=12
    for(const c of cars)if(!c.human&&c.kind){
      const a=c.tactics={seed:(floor(hold*1e7)^Math.imul(c.id+1,0x9e3779b9))>>>0,
        next:0,ready:0,burst:0,input:null,aim:null}
      const {attack,care,defend}=c.style
      a.ready=5.5+draw(a)*6
      a.next=a.ready
      a.bold=.18+.38*attack+.21*(1-care)+.2*draw(a)
      a.defensive=draw(a)<.22+.5*defend
      // One driver in each group prioritizes the race unless provoked.
      a.reserved=(c.id+floor(hold*100))%5===0
      a.favorite=drops[floor(draw(a)*drops.length)]
      a.gun=guns[draw(a)<.2+.55*attack?1:0]
      // Independent timing keeps the existing combat sequence intact.
      a.soundCheck=35+(a.seed%2300)/100
      a.danceDelay=.16+(a.seed%74)/100
    }
  }

  // Give each target breathing room. Never chase a runner, rescue crew,
  // stopped, spinning or recently re-entered vehicle with a burst.
  function driver(b,cars,now){
    if(!b||b.isPolice||b.isMedic||b.finished||b.pit||b.walk||b.d.out||
      b.engineOff||b.skating||b.reverse||b.v<7||b.impact>.35||b.slick||b.z>.4||
      b.isKart&&(!b.occupied||b.stopping||b.park||b.burst))return
    const owner=b.isKart?cars[b.ownerId]:b
    if(owner&&!owner.finished&&!owner.rescue?.absent&&!(owner.protectedUntil>now))return owner
  }
  function clear(c,bodies){
    return !bodies.some(b=>{
      const w=b.walk||b.medic||b.officer
      if(w&&!w.kart&&!w.safe&&w.ride==null&&abs(roadGap(w,c))<34)return true
      return (b.isMedic||b.isPolice||b.d.fire)&&abs(roadGap(b,c))<24
    })
  }
  function pursuer(c,cars,bodies,now){
    const scale=clamp(1-c.t*at(c.s).k,.55,1.45)
    let best=null,soon=2.15
    for(const b of bodies){
      const gap=-roadGap(b,c)*scale
      if(gap<14||gap>95)continue
      const target=driver(b,cars,now)
      if(!target||target.relief>now||target===c)continue
      // The trap is stationary. Compare time to the drop, not time to
      // catch the leader. Leave enough room for arming and evasion.
      const arrival=(gap-contactHull(c).length-contactHull(b).length-1.35)/max(1,b.v*cos(b.yaw))
      if(arrival<(target.human?1.25:.88)||arrival>=soon||b.v<c.v*.65)continue
      if(abs(b.t+clamp(b.u*arrival,-3,3)-c.t)>2.45)continue
      soon=arrival;best=target
    }
    return best
  }
  function drop(c,cars,bodies,a,now){
    if(c.combat.traps.length||c.v<12||c.v>83||abs(c.yaw)>.14||abs(c.t)>6||
      c.yellowGap<120||c.doubleGap<180||abs(at(c.s).k)>.006||!clear(c,bodies))return
    let active=0,mines=0
    for(const b of cars)for(const trap of b.combat.traps){
      if(trap.pop>=0)continue
      if(abs(roadGap(trap,c))<115)return
      if(!b.human){active++;if(trap.type==='mine')mines++}
    }
    if(active>=Math.ceil(cars.length/7))return
    const target=pursuer(c,cars,bodies,now)
    if(!target)return
    let weapon=draw(a)<.63?a.favorite:drops[floor(draw(a)*drops.length)]
    // Only one live AI mine per field. Save the more punishing tools
    // for wide stretches after the field has had a chance to spread.
    if(weapon==='mine'&&(mines||now<16||target.human&&now<30||
      (at(c.s).halfWidth??8.6)<7.5||draw(a)>.4))weapon='oil'
    target.relief=now+(target.human?9:5)
    a.ready=now+13+draw(a)*9
    return {weapon,fire:true}
  }
  function aim(c,cars,bodies,a,now){
    const {victim,person,dist}=Combat.trace(c,cars,bodies,a.gun)
    const target=!person&&driver(victim,cars,now)
    if(!target||target===c||dist<4||dist>50||target.relief>now)return
    a.aim={id:target.id,fireAt:now+.17+.15*(1-a.bold)+.15*draw(a)}
  }
  // Aim once and keep driving. A rider changing lines before the trigger
  // pull can make the shot miss. Abort if someone else crosses its path.
  function fire(c,cars,bodies,a,now,burst){
    const weapon=burst?'machine':a.gun
    const id=burst?a.target:a.aim.id
    a.aim=null
    const target=cars[id],b=target.walk?.kart?target.kart:target
    if(!driver(b,cars,now)||!burst&&target.relief>now||!clear(c,bodies))return
    const gap=roadGap(b,c)
    if(gap<4||gap>60||abs(b.t-c.t-gap*sin(c.yaw))>5)return
    const {victim,person}=Combat.trace(c,cars,bodies,weapon)
    if(person||victim&&victim!==b)return
    if(!burst){
      a.target=id
      a.burst=weapon==='machine'?now+.19+.15*draw(a):0
      a.ready=now+5.5+6*(1-a.bold)+draw(a)*5
      target.relief=now+(target.human?6:3.5)
      if(draw(a)<.3)a.gun=weapon==='machine'?'pistol':'machine'
    }
    return {weapon,fire:true}
  }
  function decide(c,cars,bodies,now){
    const a=c.tactics
    if(c.walk||c.finished||c.pit||c.d.out||c.engineOff||c.reverse||
      c.skating||c.slick||c.v<8||abs(c.steer)>.75||c.pedal<-.22||
      c.doubleGap<65||c.gravel||c.impact>.32||!Combat.ready(c)){
      a.burst=0;a.aim=null
      return
    }
    if(typeof Ritmo!=='undefined'){
      const live=Ritmo.show(cars)
      if(live&&live.age>a.danceDelay&&Ritmo.near(c,live)&&!c.temper?.provoked&&
        (live.owner===c.id||a.defensive||a.bold<.6)){
        // Ease off the trigger, never the steering. An attack breaks the truce.
        a.burst=0;a.aim=null
        return
      }
      if(now>=a.soundCheck&&!cars[0].ritmo&&now>=(cars[0].nextRitmoAI||0)){
        a.soundCheck=now+12+(a.seed%1700)/100
        // A showboat trying to catch a rival can share a boost. Keep the
        // circuit quiet under yellow, around crews and on difficult bends.
        if(!a.reserved&&a.bold>.53&&!a.aim&&a.burst<=now&&!c.temper?.provoked&&!c.law?.stars&&
          !c.order&&c.pedal>.55&&c.v>14&&abs(c.steer)<.18&&abs(at(c.s).k)<.005&&
          !(c.yellowGap<100)&&clear(c,bodies)&&!Ritmo.reason(c,cars)&&cars.some(b=>
            b!==c&&driver(b,cars,now)&&roadGap(b,c)>4&&Ritmo.near(b,c))){
          a.ready=now+8
          return {action:'ritmo'}
        }
      }
    }
    if(c.combat.wait>1e-6)return
    if(a.burst>now){
      const shot=fire(c,cars,bodies,a,now,true)
      if(!shot)a.burst=0
      return shot
    }
    if(a.aim)return now>=a.aim.fireAt?fire(c,cars,bodies,a,now,false):undefined
    if(now<a.next||now<a.ready)return
    a.next=now+.31+.36*draw(a)
    const angry=c.temper?.provoked
    // After a witnessed attack a cautious driver may report it. Bound
    // AI radio traffic across the room independently of human callers.
    if(angry&&now>dispatchAt&&(a.reserved||a.defensive)&&c.law&&!c.law.stars&&Police.canCall(c)&&
      !Police.vehicles(cars).length&&draw(a)<.38){
      dispatchAt=now+32
      a.ready=now+4
      return {police:true}
    }
    if(a.reserved&&!angry)return
    if(c.law?.stars&&(!angry||c.law.stars>=2)||draw(a)>(angry?.92:a.bold*.64))return
    const defend=draw(a)<(a.defensive?.78:.26)
    if(defend){
      const trap=drop(c,cars,bodies,a,now)
      if(trap)return trap
    }
    if(!clear(c,bodies))return
    aim(c,cars,bodies,a,now)
    if(!a.aim&&!defend)return drop(c,cars,bodies,a,now)
  }
  function step(cars,bodies){
    const now=clock+retireTime
    for(const c of cars)if(c.tactics){
      const a=c.tactics
      a.input=decide(c,cars,bodies,now)
      // A determined owner can repel one attempted ejection. The thief
      // sees the same progress as against a player holding the door.
      if(!c.walk&&c.v<.5&&!c.d.out&&!c.finished&&!a.resisted){
        const job=Theft.threat(c,cars)?.walk.theft
        if(job?.phase==='pull'&&job.age>.55&&!a.responded){
          a.responded=true
          a.resist=draw(a)<.16+.46*c.style.defend
        }
        c.resisting=!!(job&&a.resist)
        if(!job&&a.responded)a.resisted=true
      }else c.resisting=false
    }
  }
  return {reset,step,guns,drops}
})()
