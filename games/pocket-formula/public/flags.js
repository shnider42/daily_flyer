'use strict'

// The simulation owns each car's hazard. Only that small integer needs to
// cross the wire. Each driver sees the flag for their own stretch of road.
const Flags=(()=>{
  const {abs,min,max,round,sqrt}=Math
  const green={level:0}
  const range=level=>level===2?330:level===1?240:0
  // A retired driver's body still occupies its own stretch of road.
  // Its location may change again while the car stays at the first stop.
  const exposed=w=>w&&!w.safe&&!w.kart
  function classify(c,now){
    if(c.finished||c.pit||abs(c.t)>12.6){
      c.slowSince=c.holdUntil=undefined
      return 0
    }
    // Ignore the launch, brief stops in traffic and momentary wheel lock.
    // Crashes and spins still warrant an immediate signal on lap one.
    if(c.v<4)c.slowSince??=now
    else c.slowSince=undefined
    const stopped=now>2.5&&c.slowSince!=null&&now-c.slowSince>=.65
    const sideways=abs(c.yaw)>1.05||abs(c.u)>10&&abs(c.yaw)>.45
    const obstacle=c.d.out||stopped||sideways||!!c.moto?.crash
    const hazard=obstacle||c.impact>=.45
    if(!hazard)return now<c.holdUntil?c.hazard:0
    c.holdUntil=now+.65
    // A car against the wall deserves a warning. A blocked racing lane
    // or fire calls for a much larger reduction in speed.
    const blocking=obstacle&&abs(c.t)<(c.hazard===2?9:8.6)
    return c.d.fire||blocking?2:1
  }
  function gap(c,b,lap,level=b.hazard){
    const diff=b.s-c.s
    const metres=diff-lap*round(diff/lap)
    if(metres< -12||metres>range(level))return Infinity
    return max(0,metres)
  }
  function step(cars,now,lap){
    for(const c of cars){
      c.hazard=classify(c,now)
      c.yellowGap=c.doubleGap=c.marshalGap=Infinity
    }
    // Only scan the field for active incidents, never once per AI car
    // on a clear circuit. All drivers use the same pre-movement distances.
    for(const b of cars){
      const onTrack=exposed(b.walk)
      const waving=b.walk?.flag>0
      if(!b.hazard&&!onTrack&&!waving)continue
      for(const c of cars){
        if(c===b||c.human||c.pit||c.finished||c.d.out)continue
        if(waving){
          c.marshalGap=min(c.marshalGap,gap(c,b.walk,lap,2))
          c.doubleGap=min(c.doubleGap,c.marshalGap)
        }
        if(onTrack)c.doubleGap=min(c.doubleGap,gap(c,b.walk,lap,2))
        if(!b.hazard)continue
        const d=gap(c,b,lap)
        if(b.hazard===2)c.doubleGap=min(c.doubleGap,d)
        else c.yellowGap=min(c.yellowGap,d)
      }
    }
  }
  function approach(speed,metres,cap,factor){
    if(!(metres<Infinity))return speed
    // Brake progressively at 11 m/s², allowing the normal traffic logic
    // to demand more braking or to steer around a stationary obstruction.
    const limit=min(speed*factor,cap)
    return sqrt(limit*limit+22*max(0,metres-18))
  }
  function pace(c,speed){
    return min(speed,approach(speed,c.yellowGap,44,.85),approach(speed,c.doubleGap,25,.68),approach(speed,c.marshalGap,14,.52))
  }
  function local(c,cars,now,lap){
    if(c.finished||c.pit||c.d.out||now<=0){
      c.lastYellow=undefined
      return null
    }
    let nearest=null,distance=Infinity,level=0,marshal=false
    for(const b of cars){
      if(b.id===c.id)continue
      if(exposed(b.walk)||b.walk?.flag>0){
        const d=gap(c,b.walk,lap,2)
        if(d<distance){nearest=b;distance=d;level=2;marshal=b.walk.flag>0}
      }
      if(!b.hazard)continue
      const d=gap(c,b,lap)
      if(d<distance||nearest&&d===distance&&b.hazard>level){
        nearest=b;distance=d;level=b.hazard;marshal=false
      }
    }
    if(!nearest)return c.lastYellow!=null&&now-c.lastYellow<1.6?green:null
    c.lastYellow=now
    return {level,distance:round(distance),id:nearest.id,...(marshal?{marshal:true}:{})}
  }
  return {step,pace,local,range}
})()
if(typeof module!=='undefined')module.exports=Flags
