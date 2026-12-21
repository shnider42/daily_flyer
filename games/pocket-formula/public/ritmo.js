'use strict'

// One moving sound system per circuit. Row zero carries only the caller
// and the start time. Everyone follows the same seat, even after a swap.
const Ritmo=(()=>{
  const radius=20,duration=8,cooldown=24
  const now=()=>clock+retireTime
  const source=c=>c.walk?.kart?c.kart:c.walk||c
  function eligible(c){
    if(!c||c.finished||c.rescue?.absent||c.pit||c.moto?.crash||
      c.role&&c.role.kind!=='marshal'||c.walk?.hit||c.walk?.gust)return false
    const body=source(c)
    return !!body&&!body.d?.out&&!body.park&&!body.pilot&&!body.burst&&!body.reboot
  }
  function show(field){
    const event=field?.[0]?.ritmo
    if(!event||event.stopped)return null
    const {owner,start}=event,age=now()-start
    if(age<0||age>=duration||!eligible(field[owner]))return null
    const {s,t}=source(field[owner])
    return {owner,start,age,s,t}
  }
  function reason(c,field){
    if(!mixedSeries||!raceActivities||timed)return 'Total Chaos only'
    if(count>0)return 'Available at lights out'
    if(!eligible(c))return 'Return to the circuit to call'
    const event=field[0].ritmo
    if(event){
      const wait=Math.ceil(cooldown-(now()-event.start))
      if(wait>0)return (show(field)?'On air · Next call in ':'Next call in ')+wait+' s'
    }
    return ''
  }
  function call(c,field){
    if(reason(c,field))return false
    const start=now()
    field[0].ritmo={owner:c.id,start}
    return true
  }
  function near(c,show){
    if(!show||!c)return false
    const p=source(c)
    if(!p||p.park||p.pilot||p.burst)return false
    const ds=roadGap(p,show),dt=p.t-show.t
    return ds*ds+dt*dt<=radius*radius
  }
  // A short accent on the downbeat adds power through the existing motor
  // and gearbox. Never push a coasting driver or bypass the rev limiter.
  function gain(c,field){
    if(!field[0].ritmo||!(c.pedal>0)||c.engineOff||c.pit||c.walk||c.d.out||c.finished||
      c.reverse||c.handbrake||c.skating||c.gravel||c.slick||c.jumpZ>0||c.moto?.crash)return 1
    const event=show(field)
    if(!event||event.age<1)return 1
    const phase=(event.age-1)%2
    if(phase>=.48||!near(c,event))return 1
    return 1+.5*Math.sin(Math.PI*phase/.48)
  }
  // Dance only while idling. Running, tools, football, aid and impacts
  // always take priority. Offsets keep a crowd from moving in lockstep.
  function dance(c,field){
    const event=show(field),w=c.walk
    if(!event||!w||!eligible(c)||!near(c,event)||w.speed>.6||w.jump||w.kart||w.scoot||
      w.kit||w.camera||w.instrument||w.ride!=null||w.flag||w.hail||w.theft||w.chute||w.work||
      w.invasion||w.reply||w.returning||w.reviving||c.footballPlayer||c.temper?.phase||
      c.rescue?.drag!=null||c.rescue?.by!=null||c.rescue?.spray||c.rescue?.reviving!=null||
      field[0].football?.match?.players.includes(c.id)||field[0].football?.ball?.owner===c.id)return 0
    const elapsed=event.age-(event.owner===c.id?0:.15+(c.id*31%50)/100)
    return elapsed>0?Math.sin(elapsed*2*Math.PI):0
  }
  function step(field){
    const row=field[0],event=row.ritmo
    if(event){
      if(now()-event.start>=cooldown)row.ritmo=null
      else if(!event.stopped&&!eligible(field[event.owner]))event.stopped=true
    }
    // AI makes a request through the same eligibility and cooldown check
    // after player requests. Only one DJ and no queues of deferred calls.
    if(row.ritmo||now()<(row.nextRitmoAI||0))return
    for(const c of field)if(!c.human&&c.tactics?.input?.action==='ritmo'&&call(c,field)){
      row.nextRitmoAI=now()+70
      break
    }
  }
  return {actions:['ritmo'],show,near,reason,call,step,gain,dance,radius,duration}
})()
