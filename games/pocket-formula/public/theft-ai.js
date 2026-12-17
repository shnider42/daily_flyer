'use strict'

// A dispossessed driver gets one decision per incident, never one roll
// per tick. Only the simulation runs it, with the same holds as a player.
const TheftAI=(()=>{
  function react(c,by,vehicle){
    if(c.human||!c.kind||!c.walk)return
    delete c.outing
    c.walk.post=null
    c.walkedOut=true
    const roll=vehicle.d.random(),nerve=.7+.5*(c.style?.attack??.5)
    c.temper={target:by.id,phase:'argue',age:0,swing:0,wait:0,swings:0,
      stopping:true,turn:c.id%2?1:-1,willing:roll<(vehicle.stock?.68:.19)*nerve,
      loss:{returnAt:2.4+7*roll,opportunist:roll<(vehicle.stock?.37:.1)*nerve}}
  }

  function ejected(c,by){
    react(c,by,c)
  }

  function taken(c,by){
    if(c.human||!c.kind||!c.walk)return
    // A replacement car may arrive while its new driver is still helping
    // someone or piloting a kart. Finish that interaction before returning.
    if(c.outing){c.outing.foe=by.id;return}
    // The owner may have already been out of the car before the theft.
    // Preserve the decision made at ejection, including its driver style.
    if(c.temper?.target!==by.id||!c.temper.loss||c.temper.loss.taken)react(c,by,by)
    const a=c.temper
    a.age=0
    a.loss.taken=true
  }

  // Consider only the culprit or a genuinely unattended chassis nearby.
  // The ordinary interaction still checks reach, locks and protection.
  function prospect(c,cars){
    const w=c.walk
    let closest,gap=15
    for(const b of cars){
      if(b===c||b.finished||b.pit||b.d.out||b.v>=.5||b.d.fire||
        (!b.walk&&b.id!==c.temper.target)||b.walk?.hit||b.walk?.reviving||
        b.rescue?.drag!=null||b.rescue?.reviving!=null)continue
      const d=TrackCrew.distance(w,b)
      if(d<gap){gap=d;closest=b}
    }
    return closest
  }

  // A retired racer can salvage an unattended car. Human owners must be
  // away in a toy or already behind the rail, never working at the car.
  function unattended(b){
    const w=b.walk
    return w&&!b.finished&&!b.pit&&!b.d.out&&!b.d.fire&&!b.d.blast&&!b.rig?.runaway&&
      !w.hit&&!w.shield&&!w.returning&&!w.kit&&!w.theft&&!w.work&&!Rescue.busy(b)&&
      !b.rescue?.absent&&b.v<.5&&(!b.human||w.kart||w.safe)&&TrackCrew.distance(w,b)>8
  }
  function abandoned(c,cars){
    let best,range=14
    for(const b of cars)if(b!==c&&(!b.human||b.id===c.outing?.foe)&&unattended(b)&&!Theft.threat(b,cars,false)&&
        !cars.some(r=>r.outing?.seek===b.id)){
      const gap=TrackCrew.distance(c.walk,b)
      if(gap<range){range=gap;best=b}
    }
    return best
  }

  function step(c,cars,dt){
    const a=c.temper,h=a.loss,w=c.walk
    if(!h.taken){
      // During a long start the owner can climb straight back in. A
      // startled driver may take too long to react before it drives away.
      if(a.age>h.returnAt&&!w.shield&&a.phase!=='shove')a.phase='cool'
      return false
    }
    if(w.theft)return true
    delete a.seek
    if(!h.opportunist||c.triedTheft||a.age<2.3||a.age>7||a.phase==='shove'||
      w.shield||c.stagger||c.finished||c.rescue?.absent)return false

    // Recheck the route at most five times a second. A failed attempt
    // sends the driver back to the spare car or to safety, never a loop
    // of AI drivers repeatedly throwing each other out.
    if((h.scan=(h.scan||0)-dt)<=0){
      h.scan=.2
      const next=prospect(c,cars)
      h.next=next?.id
      if(next&&Theft.target(c,cars)===next){
        c.triedTheft=true
        a.phase='cool'
        a.swing=0
        return true
      }
    }
    if(h.next!=null)a.seek=h.next
    return false
  }
  return {ejected,taken,step,unattended,abandoned}
})()
