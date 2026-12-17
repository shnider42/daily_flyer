'use strict'

// The circuit supplies its own steering, wheel-to-wall contacts and race
// clock. Guest machines replace the standard drivetrain.
const ChaosDrive=(()=>{
  const {abs,min,max,cos,sin,sign,hypot,round}=Math
  const {harness}=CircusRace
  // A full team covers 18.4 m/s at a gallop and 25.9 m/s at a sprint.
  // Effort, recovery and lunge timing still use the arena's clock.
  const strideScale=1.115
  const teamPace=[0,.45,.66,.85,1]
  const special=c=>c.kind==='chariot'||c.kind==='pod'||c.kind==='bike'
  const free=c=>!c.walk&&!c.finished&&!c.pit&&!c.d?.out
  function init(c){
    if(!special(c))return
    c.energy=1
    c.drift=c.bash=c.cooldown=0
    c.boosting=c.winded=false
    c.chaos={stamina:100,winded:false,bash:0,cooldown:0,stun:0,
      left:0,right:0,think:0,rush:false}
  }

  // Racecraft still sets both axes. Use the next stretch of road to spend
  // a burst, saving a reserve for later. A team can only lunge at a car
  // alongside it. Avoid drawing from the race's mechanical-fault RNG.
  function decide(c,r,dt){
    if((r.think-=dt)>0)return 0
    const attack=c.style?.attack??.5
    r.think=.24-.07*attack+.013*(c.id%5)
    const ahead=at(c.s+max(18,c.v*.85))
    const clear=!(c.doubleGap<130||c.yellowGap<95||c.gravel)
    r.rush=clear&&ahead.safe>max(34,c.v+3)&&
      c.energy>(r.rush?.15:.77-.23*attack)
    if(clear&&c.kind==='bike'&&!c.cooldown&&c.v>9)return Bike.rival(c,cars)
    if(!clear||c.kind!=='chariot'||r.cooldown||c.v<13||abs(c.t)>6.5)return 0
    for(const b of cars){
      if(b===c||!free(b)||b.v<8||abs(roadGap(b,c))>3.2)continue
      const d=b.t-c.t
      if(abs(d)>2.8&&abs(d)<4.5+1.6*attack&&abs(b.t)<8)return sign(d)
    }
    return 0
  }

  function team(c,r,dt,turn,gas,brake,power,grip,surge,bash){
    // Outer horses have more leverage than the centre pair. The missing
    // side pulls the cart off line; a missing wheel also drags on the road.
    const horses=c.rig?.horses??15,wheels=c.rig?.wheels??3
    const left=horses&1,midLeft=horses>>1&1,midRight=horses>>2&1,right=horses>>3&1
    const strength=teamPace[left+midLeft+midRight+right]
    const wheel=wheels===3?1:wheels?.6:0
    const lean=left-right+.6*(midLeft-midRight)
    const pull=clamp(.16*lean+.38*((wheels&1)-(wheels>>1&1)),-.58,.58)
    if(!strength||!wheel){power=0;surge=false;bash=0}
    r.speed=c.v/strideScale
    r.vx=c.u/strideScale
    r.hp=100*(1-(c.d?.body||0))
    // Rein to a full stop on slopes. The last fractional metre per
    // second would otherwise be restored by gravity on the next step.
    r.stopping=brake>.7&&c.v<5
    if(!power)r.bash=0
    if(harness.effort(r,dt,surge&&!bash?1:0,brake,bash)){
      // The sideways lunge follows the driver's heading. It adds to
      // existing slip and never advances the scoring coordinate directly.
      c.u+=r.vx*cos(c.yaw)
    }
    const pace=harness.gallop(r,!c.human,strength*wheel)
    const drive=max(gas,r.push)*power*strength*wheel
    const coast=max(0,r.speed-.65-.05*r.speed)
    const aim=brake?max(0,coast-8*brake):drive?pace*(.65+.35*power):coast
    harness.stride(r,dt,aim,brake,(1-wheel)*min(10,r.speed),drive)
    c.v=r.speed*strideScale
    c.energy=r.stamina*.01
    c.winded=r.winded
    c.boosting=!!r.push&&!r.winded
    c.cooldown=r.cooldown
    c.bash=r.bash
    // AI drivers rein against most of the imbalance, but still lose
    // turning authority and speed with the same damaged running gear.
    turn=clamp(turn+pull*min(1,c.v/6)*(c.human?1:.25),-1,1)
    return {turn,grip:grip*(c.human?1.08:1)*(.55+.45*wheel)}
  }

  function pod(c,r,dt,turn,gas,brake,power,grip,boost){
    c.cooldown=max(0,c.cooldown-dt)
    const mask=c.rig?.engines??3,health=c.rig?.integrity
    const left=mask&1?clamp(health?.[0]??1,0,1):0
    const right=mask&2?clamp(health?.[1]??1,0,1):0
    const pair=left>0&&right>0
    c.boosting=pair&&boost&&!c.winded&&c.energy>0
    if(c.boosting){
      c.energy=max(0,c.energy-dt*.28)
      c.cooldown=.7
      if(!c.energy){c.boosting=false;c.winded=true}
    }else if(!c.cooldown){
      c.energy=min(1,c.energy+dt*(brake?.23:.13))
      if(c.energy>=.28)c.winded=false
    }
    // Differential thrust banks into turns. The inside turbine spins
    // down first, leaving residual yaw and outward drift on release.
    const demand=c.boosting?1:gas
    if(!power||brake)r.left=r.right=0
    const spool=min(1,dt*(c.human?5:10))
    r.left=left?r.left+(demand*left*(1-.35*max(0,-turn))-r.left)*spool:0
    r.right=right?r.right+(demand*right*(1-.35*max(0,turn))-r.right)*spool:0
    // Two intact turbines balance drag at 105 m/s. One turbine loses
    // the boost circuit and spends part of its thrust countering yaw.
    const thrust=power*(9.55*(r.left+r.right)*(pair?1:.65)+(c.boosting?12*min(left,right):0))
    const drag=.82+(pair?.00165:.00201)*c.v*c.v
    c.v=clamp(c.v+dt*(thrust-drag-23*brake),0,125)
    const bias=.33*(left-right)*min(1,(r.left+r.right)*power)
    const bank=clamp(turn+bias,-1,1)
    c.drift+=(bank-c.drift)*min(1,dt*(brake?14:5))
    if(c.human&&!c.skating){
      // Carry the sideways velocity through the existing slip integrator.
      c.u-=dt*27*c.drift*min(1,c.v/40)*cos(c.yaw)
      turn=clamp(.64*bank+.36*c.drift+.26*(r.left-r.right),-1,1)
    }else turn=clamp(turn+.25*bias,-1,1)
    return {turn,grip:grip*(!pair?.83:c.boosting?.91:1.03)}
  }

  function step(c,dt,turn,throttle,power,grip,ability){
    if(!special(c))return {turn,grip}
    if(!c.chaos)init(c)
    const r=c.chaos
    const brake=max(0,-throttle)
    if(!free(c)||c.engineOff||c.skating)power=0
    const gas=power?max(0,throttle):0
    const ready=power>0&&!brake
    const side=c.human?(ability&&abs(turn)>.3?sign(turn):0):decide(c,r,dt)
    const press=ready&&(c.human?!!ability:r.rush&&gas>.6&&abs(turn)<.5)
    if(c.kind==='bike')return Bike.step(c,dt,turn,gas,brake,power,grip,press,ready?side:0)
    if(c.kind==='chariot')return team(c,r,dt,turn,gas,brake,power,grip,press,ready?side:0)
    return pod(c,r,dt,turn,gas,brake,power,grip,press)
  }

  function transfer(a,b,nx,ny){
    if(a.kind!=='chariot'||!a.bash||a.engineOff||!free(a)||!free(b))return
    const heading=point(a.s).a+a.yaw
    // Front and rear taps cannot spend a sideways bash.
    if((ny*cos(heading)-nx*sin(heading))*sign(a.bash)<.65)return
    const angle=point(b.s).a
    const kick=harness.BASH_KICK
    b.u+=kick*(ny*cos(angle)-nx*sin(angle))
    if(b.skating){
      b.skating.along+=kick*(nx*cos(angle)+ny*sin(angle))
      b.v=hypot(b.skating.along,b.u)
    }
    a.bash=a.chaos.bash=0
  }
  function contact(a,b,nx,ny){
    if(a.bash)transfer(a,b,nx,ny)
    if(b.bash)transfer(b,a,-nx,-ny)
  }
  function snapshot(c){
    if(!special(c))return {}
    const active=free(c)&&!c.engineOff
    return {energy:round(c.energy*1000)/1000,winded:c.winded,
      cooldown:round(c.cooldown*100)/100,drift:round(c.drift*100)/100,
      boosting:active&&c.boosting,bash:active?round(c.bash*100)/100:0}
  }
  return {init,step,contact,snapshot}
})()
