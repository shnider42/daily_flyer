'use strict'

// Short, self-ending effects. No vibration is needed to drive or to detect a
// collision. The browser may expose buttons and axes without any actuators.
const Rumble=(()=>{
  const {abs,min,max,sin,cos}=Math
  const unit=v=>Number.isFinite(v)?min(1,max(0,v)):0
  let session
  function actuator(pad){
    if(!pad||pad.connected===false)return null
    try{
      for(const motor of [pad.vibrationActuator,pad.hapticActuators?.[0]]){
        if(!motor)continue
        if(typeof motor.playEffect==='function'&&
          (!motor.effects?.length||motor.effects.includes('dual-rumble')))return motor
        if(typeof motor.pulse==='function')return motor
      }
    }catch{} // Device detached or hidden by a browser permission setting.
    return null
  }
  function supported(pad){return !!actuator(pad)}
  function stop(){
    const old=session
    session=null
    if(!old?.played)return
    const motor=old.motor
    try{
      const end=typeof motor.reset==='function'?motor.reset():
        old.dual?motor.playEffect('dual-rumble',{duration:0,startDelay:0,strongMagnitude:0,weakMagnitude:0}):
          motor.pulse(0,0)
      end?.catch?.(()=>{})
    }catch{}
  }
  function select(pad,strength){
    const motor=unit(strength)>0&&actuator(pad)
    if(!motor){stop();return}
    // Browsers can return fresh Gamepad objects on each poll.
    if(session&&(session.index!==pad.index||session.id!==pad.id))stop()
    if(!session)session={index:pad.index,id:pad.id,wait:0,last:0,pending:0,
      tire:0,shock:0,miss:0,cut:false,played:false,failed:false}
    if(session.failed)return
    session.motor=motor
    return session
  }
  function play(s,strong,weak,duration,strength){
    const motor=s.motor,low=unit(strong)*unit(strength),high=unit(weak)*unit(strength)
    try{
      s.dual=typeof motor.playEffect==='function'&&
        (!motor.effects?.length||motor.effects.includes('dual-rumble'))
      const result=s.dual?motor.playEffect('dual-rumble',{
        duration,startDelay:0,strongMagnitude:low,weakMagnitude:high
      }):motor.pulse(max(low,high),duration)
      s.played=true
      // Some browsers advertise a motor but reject output at runtime.
      // Stop retrying until a new connection or a manual settings test.
      result?.catch?.(()=>{s.failed=true})
      return true
    }catch{s.failed=true;return false}
  }
  function test(pad,strength=1){
    stop()
    const s=select(pad,strength)
    return !!s&&play(s,.65,.38,170,strength)
  }

  // Match the drawn striped band, including a tire just crossing the
  // white line. Neither oval has raised curbs on the apron.
  function kerb(c){
    if(typeof circuit!=='undefined'&&(circuit==='indy'||circuit==='talladega'))return false
    if(typeof Pit!=='undefined'&&typeof L==='number'&&c.t*Pit.side>0){
      const offset=c.s-L*Math.round(c.s/L)
      if(offset>=Pit.open&&offset<=Pit.exit)return false
    }
    const yaw=c.yaw||0,track=cos(yaw),axle=1.54*sin(yaw)
    // Monaco only has narrow striped kerbs at the apex. Keep the
    // drains and ordinary edge lines quiet.
    const street=typeof circuit!=='undefined'&&circuit==='monaco'?at(c.s):null
    if(street&&(street.wall>=9.25||Math.sign(c.t)*street.k<=.002))return false
    const edge=street?street.halfWidth+.32:8.8,span=street?.55:.78
    for(const side of [-1,1]){
      const t=c.t+side*track
      if(abs(abs(t+axle)-edge)<span||abs(abs(t-axle)-edge)<span)return true
    }
    return false
  }

  function update(pad,c,impactPulse,dt,strength=1){
    if(!c||c.finished||c.walk||c.pit){stop();return}
    const s=select(pad,strength)
    if(!s)return
    const d=c.d||{},step=min(.25,unit(dt))
    // Catch the leading edge of a collision, including a retirement. A
    // compact online snapshot can repeat the same fading pulse for frames.
    const impact=max(unit(impactPulse),unit(c.impact))
    if(impact>.055&&impact>s.last+.025)s.pending=max(s.pending,impact)
    s.last=impact
    s.wait-=step;s.tire-=step;s.shock-=step;s.miss-=step
    if(s.wait>0)return
    if(s.pending){
      const hit=s.pending,ms=Math.round(48+176*hit)
      s.pending=0;s.wait=max(.084,ms/1000)
      play(s,.15+.85*hit,.11+.64*hit,ms,strength)
      return
    }
    if(d.out||!(c.v>3))return
    const speed=unit((c.v-3)/36),load=unit(c.pedal),turn=unit(abs(c.steer))
    const brake=unit((-c.pedal-.63)/.37)*unit((c.v-13)/30)
    const slide=unit(c.tireSlip)
    const flat=d.tires?.some(t=>t>=.75&&t<1)
    const suspension=max(...(d.suspension||[]),0)
    const rough=max(unit(d.engine),unit(d.drive),unit(d.electric))
    const curb=!c.gravel&&kerb(c)
    let low=0,high=0,ms=38,spacing=.12
    if(c.gravel){low=.21;high=.3;ms=61;spacing=.116}
    else if(curb){low=.22;high=.46;ms=44;spacing=min(.22,6/c.v)}
    if(c.moto){
      const m=c.moto
      if(m.crash){low=max(low,.32*speed);high=max(high,.44*speed)}
      else if(m.risk>.36||m.wobble>.12){
        low=max(low,.29*abs(m.slip))
        high=max(high,.45*m.front,.58*m.wobble)
        spacing=.085
      }
    }
    if(brake>.06)low=max(low,.26*brake)
    if(slide>.08&&!c.gravel){
      high=max(high,.4*slide)
      if(c.skating||c.sliding)low=max(low,.16*slide)
    }
    // A flat thumps at a speed-related cadence. The normal skid signal
    // also includes puncture wear, so avoid doubling it on a straight.
    if(flat&&!c.gravel&&!curb&&!c.skating&&!c.sliding&&brake<.06&&slide<=.65)high=0
    if(flat&&s.tire<=0){
      s.tire=.34-.21*unit(c.v/74)
      low=max(low,.37);high=max(high,.12);ms=max(ms,52)
    }
    if(suspension>.32&&s.shock<=0&&(turn>.16||curb||c.gravel)){
      s.shock=.32-.13*turn
      low=max(low,.15+.20*suspension);high=max(high,.2*turn)
    }
    if(!c.engineOff&&((d.cut&&!s.cut)||(rough>.35&&load>.25&&s.miss<=0))){
      s.miss=.66-.28*rough
      low=max(low,d.cut?.29:.08+.13*rough);high=max(high,.23*rough)
    }
    s.cut=!!d.cut
    if(max(low,high)*speed<.04)return
    // Limit traffic to twelve requests per second, leaving a gap even
    // during a long lockup. Pure acceleration and cruising stay quiet.
    s.wait=max(.084,spacing)
    play(s,low*speed,high*speed,ms,strength)
  }
  return {supported,update,stop,test}
})()
if(typeof module!=='undefined')module.exports=Rumble
