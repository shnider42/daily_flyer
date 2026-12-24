'use strict'

// Distances in metres. Damage stays with the car until the next grid.
const Damage = (() => {
  const wheels = ['FL', 'FR', 'RL', 'RR']
  const clip = x => Math.max(0, Math.min(1, x))
  const modes = {
    basic:    {scale: .32, wingCap: .34, tireCap: .18, bodyCap: .35, crushCap: .13},
    medium:   {scale: .65, wingCap: 1,   tireCap: .92, bodyCap: .85, crushCap: .70},
    hardcore: {scale: 1,   wingCap: 1,   tireCap: .98, bodyCap: 1, crushCap: 1}
  }

  // Gameplay tuning, not historical telemetry. One clean 7.004 km lap at
  // maximum load gives ~0.25% chance of a mechanical fault per car. Of
  // those, 12% are instantly terminal. Most impose a performance penalty.
  // Sampling the distance to a fault once avoids a frame-rate-dependent roll.
  function distanceToFault(random) {
    return -Math.log1p(-random()) * 7004 / .0025
  }

  function init(c, level = 'medium', random = Math.random) {
    c.d = {
      level, random,
      front: 0, rear: 0, body: 0,
      frontSide: 1, rearSide: 1, bodySide: 1,
      tires: [0, 0, 0, 0], engine: 0, drive: 0, electric: 0,
      suspension: [0, 0, 0, 0], floor: 0, leak: 0, heat: 0,
      // Left/right pairs for the nose, sidepods and tail respectively.
      // Structural deformation persists even when the crew swaps panels.
      crush: [0, 0, 0, 0, 0, 0], broken: 0,
      fire: false, blast: false, out: '', cut: false, phase: 0, events: [],
      remaining: level === 'hardcore' ? distanceToFault(random) : Infinity
    }
    return c.d
  }

  function shutdown(d, cause, fire = false, blastChance = .025) {
    d.fire = fire
    d.blast = fire && d.random() < blastChance
    d.out = d.blast ? 'Engine explosion' : fire ? 'Engine fire' : cause
  }

  // Hardcore wall and car impacts use the same per-hit fire roll.
  // At .83 to 1.00 severity, fire odds rise from .2–1% at the front,
  // .6–2% at the side and 2–6% at the rear, before the high-energy bonus.
  function fireChance(zone, severity) {
    const t = (severity - .83) / .17
    if (zone === 'rear') return .02 + .04 * t
    if (zone === 'side') return .006 + .014 * t
    return .002 + .008 * t
  }

  // Glancing contacts mark the paint and wings first. Above that threshold
  // additional closing speed progressively folds the structure underneath.
  function deform(d, zone, side, s, emit) {
    if (s <= .32) return
    const {crushCap} = modes[d.level]
    const i = (zone === 'front' ? 0 : zone === 'side' ? 2 : 4) + (side > 0 ? 1 : 0)
    const x = (s - .32) / (1 - .32)
    const depth = crushCap * x * (d.level==='basic' ? .42+.58*x : 1+.38*(1-x))
    const old = d.crush[i]
    d.crush[i] = Math.min(crushCap, old + depth)
    if (old < .42 && d.crush[i] >= .42) emit('panel')
    // A square hit collapses more of the nose or tail than a glancing blow.
    // Keep the opposite sidepod intact on a one-sided strike.
    if (zone !== 'side' && s > .62) {
      const opposite = i ^ 1
      const spread = depth * (s-.62) * (d.level==='basic'?1.35:2.15)
      d.crush[opposite] = Math.min(crushCap, d.crush[opposite] + spread)
    }
  }

  // Equivalent impact speed (m/s) after sharing the load with another
  // vehicle. Buckled rails and a split floor leave less room to absorb
  // the next hit. These are gameplay thresholds, not measured crash data.
  function stockFailure(d,zone,side,speed,frontal,axle) {
    const full=d.level==='hardcore',v=full?speed:.62*speed
    if(v<=6)return 0
    const i=side>0?1:0,door=side>0?4:2
    const lateral=zone==='side',rear=zone==='rear'||(lateral&&axle<0)
    const end=rear?8:1,rail=(rear?4:0)+i,wheel=(rear?2:0)+i
    const bend=clip((v-6)/16)*(full?1:.7)
    const spread=clip((v-11)/19)*(full?1:.7)
    const buckle=(index,amount)=>{d.crush[index]=Math.max(d.crush[index],amount)}
    // A quarter-panel strike folds its fender into the corresponding
    // tire. A broad frontal blow pushes both rails into the firewall.
    if(lateral){
      buckle(rail,.83*bend)
      buckle(2+i,bend)
      buckle((rear?0:4)+i,.56*spread)
    }else{
      buckle(rail,bend)
      buckle(rail^1,bend*frontal)
      buckle(2+i,.85*spread)
      buckle(3-i,.72*frontal*spread)
      d.suspension[wheel^1]=Math.max(d.suspension[wheel^1],bend*frontal*.84)
    }
    d.suspension[wheel]=Math.max(d.suspension[wheel],bend*.94)
    d.floor=Math.max(d.floor,.92*spread)
    d.body=Math.max(d.body,bend)
    if(full&&!d.out){
      if(rear){
        // The rear clip carries the driven axle. A hard rear blow can
        // end the race even if the whole clip remains attached.
        d.drive=clip(d.drive+1.5*spread)
        if(d.drive===1)shutdown(d,'Rear axle failure')
      }else{
        d.leak=Math.max(d.leak,spread)
        d.engine=clip(d.engine+.58*spread)
        if(d.engine===1)shutdown(d,'Engine failure')
      }
    }
    if(v<(lateral?21:24))return 0
    let mask=lateral?door:end
    if(v>=30)mask|=lateral?16:door
    if(v>=35)mask|=16|end
    if(v>=41)mask|=6
    if(v>=(lateral?46:49))mask=31
    return mask
  }

  function formulaFailure(d,zone,side,speed,frontal,energy) {
    // Load spreads from the bulkhead to the floor and both sides. Use
    // the intercepted width to distinguish a direct hit from a wheel clip.
    if(zone==='front'&&frontal>0&&speed>15){
      const load=clip((speed-15)/35)*(d.level==='medium'?.7:1)
      const i=side>0?1:0
      d.crush[i^1]=Math.max(d.crush[i^1],load*frontal)
      d.crush[2+i]=Math.max(d.crush[2+i],load*.95)
      d.crush[3-i]=Math.max(d.crush[3-i],load*frontal*.87)
      d.suspension[i^1]=Math.max(d.suspension[i^1],load*frontal*.76)
      d.body=Math.max(d.body,load)
      d.floor=Math.max(d.floor,load*.78)
    }
    // Medium normally stays driveable. A very high-energy head-on can
    // now separate the front assembly, while Hardcore can shed everything.
    const extreme=d.level==='medium'&&zone==='front'&&frontal>=.35&&speed>=72
    if(!extreme&&(d.level!=='hardcore'||energy<30**2))return 0
    const pod=side<0?2:4
    const end=zone==='rear'?8:zone==='front'?1:0
    let mask=end||pod
    if(energy>=40**2)mask|=end?pod:16
    if(energy>=48**2)mask|=16|(end?0:1)
    if(energy>=57**2)mask|=6
    if(energy>=68**2)mask=31
    return extreme?1|16|pod:mask
  }

  // The kart's little tube frame carries the rear engine in both garages.
  // It uses the same break bits and contact damage as the big cars. A bent
  // bumper, torn pod or missing axle need not take the whole frame with it.
  function kartFailure(d,zone,side,energy){
    const load=Math.sqrt(energy)*(d.level==='medium'?.76:1)
    if(load<18)return 0
    const pod=side<0?2:4
    const end=zone==='front'?1:zone==='rear'?8:0
    if(load>=39)return 31
    let mask=end||pod
    if(load>=24)mask|=pod|16
    if(load>=31)mask|=6|1
    return mask
  }

  // The impact can lever one side up if a wheel catches a wall while
  // carrying enough speed along it, or a crossing car strikes broadside.
  // One draw per initial hit chooses both the trip and the landing pose.
  function trip(c,zone,side,speed,wall,frontal){
    if(c.walk||c.pit||c.isKart&&c.occupied===false)return 0
    const kart=c.isKart,full=c.d.level==='hardcore'
    const threshold=kart?(full?15:18):(full?32:39)
    if(speed<threshold)return 0
    if(wall){
      const along=c.slide?.along??c.skating?.along??c.v*Math.cos(c.yaw)
      const across=c.stock?frontal:Math.abs(Math.sin(c.yaw))
      if(!(Math.abs(along)>(kart?14:51)&&across<(kart?.82:.72)))return 0
    }else if(zone!=='side'||speed<(kart?18:36))return 0
    const risk=kart?Math.min(.65,.32+(speed-threshold)*.016):
      Math.min(.42,.18+(speed-threshold)*.008)
    const draw=c.d.random()
    const chance=risk*(full?1:.62)
    if(draw>=chance)return 0
    const inverted=draw<chance*.36
    return -side*(inverted?(speed>(kart?29:49)?1.5:.5):1)
  }

  // Bits correspond to the nose, left/right side panels, rear and floor.
  // A single shared fracture path detaches only newly separated parts.
  function impact(c,zone,side,severity,speed=0,frontal=0,axle=0,wall=0,timed=false) {
    const d=c.d,prior=d.out
    const area=(zone==='front'?0:zone==='rear'?4:2)+(side>0?1:0)
    const fatigue=(c.stock||c.kind==='tuner'||c.isKart) ? .56*d.crush[area]+.22*d.floor : .28*d.crush[area]
    const energy=speed*speed*(1+fatigue)
    if((c.stock||c.kind==='tuner'||c.isKart)&&zone==='side'&&!prior&&!axle&&severity>=.04)axle=d.random()<.5?-1:1
    damagePanels(c,zone,side,severity,speed,axle,frontal,timed)
    if(speed<=0||d.level==='basic')return
    let mask=c.isKart?kartFailure(d,zone,side,energy):
      (c.stock||c.kind==='tuner')?stockFailure(d,zone,side,Math.sqrt(energy),frontal,axle):
      formulaFailure(d,zone,side,speed,frontal,energy)
    const turns=!prior&&!timed&&severity>=.65&&trip(c,zone,side,speed,wall,frontal)
    // A tripped wheel tears its side panel away, even below the speed
    // required to shear off the front or rear assembly in a flat hit.
    if(turns&&!mask)mask=side<0?2:4
    const lost=mask&~d.broken
    if(!lost)return
    d.broken|=lost
    d.body=1
    if(lost&16)d.floor=1
    for(let i=0;i<6;i++)if(lost&[1,1,2,4,8,8][i])d.crush[i]=1
    if(lost&1)d.front=1
    if(lost&8)d.rear=d.drive=1
    if(lost&((c.stock||c.kind==='tuner')&&!c.isKart?1:8))d.engine=1
    for(let i=0;i<4;i++){
      if(lost&(i<2?1:8))d.tires[i]=d.suspension[i]=1
    }
    if(!prior&&!d.fire)d.out=d.broken===31?(c.isKart?'Kart destroyed':'Car destroyed'):'Chassis failure'
    return turns
  }

  // Normalized damage, including the original single fire roll. A secondary
  // impact can strip a wreck without rerolling the cause of retirement.
  function damagePanels(c, zone, side, severity, speed, axle, frontal, timed) {
    const d = c.d
    const s = clip(severity)
    if (s < .04) return
    const rules = modes[d.level]
    const full = d.level === 'hardcore'
    const lateral = zone === 'side'
    const stock=(c.stock||c.kind==='tuner')&&!c.isKart,engineEnd=stock?'front':'rear'
    const rear = zone === 'rear' || (lateral && !d.out && ((stock||c.isKart)&&axle ? axle<0 : d.random()<.5))
    const index = (rear ? 2 : 0) + (side > 0 ? 1 : 0)
    const emit = type => d.events.push({type, side, zone, index})
    emit('spark')
    if (s >= .26) emit('shard')
    deform(d,zone,side,s,emit)
    // A fresh strike on a wreck can crumple it further. Preserve the
    // original retirement cause, missing wheels, fire and reliability roll.
    if (d.out) return
    const force = rules.scale * s
    d.bodySide = side
    d.body = Math.min(rules.bodyCap, d.body + force * (lateral ? .3 + .54 * s : .22 + .26 * s))
    if (d.level !== 'basic') {
      // Use the same corner as the tire strike, without an extra random draw.
      const bend = Math.max(0, s - (lateral ? .19 : .34)) * (lateral ? 1.34 : .82)
      d.suspension[index] = Math.min(full ? 1 : .55, d.suspension[index] + rules.scale*bend)
      const floorHit = Math.max(0, s - .28) * (lateral ? .89 : .52)
      d.floor = Math.min(full ? 1 : .55, d.floor + rules.scale*floorHit)
      if (full && (lateral || zone===engineEnd) && s > .54) {
        d.leak = clip(d.leak + (s - .54) * (lateral ? 2.25 : 1))
      }
    }

    if (!lateral && d[zone] < 1) {
      d[zone + 'Side'] = side
      d[zone] = Math.min(rules.wingCap, d[zone] + force * (.45 + 1.62 * s))
      if (d[zone] === 1) emit('wing')
    }

    // Rubs can puncture a tire over time. Losing the entire wheel requires
    // a separate high-energy strike, even when driving on an existing flat.
    const before = d.tires[index]
    const detach = full && (lateral ? s >= .86 : zone === 'front' && s >= .96)
    if (detach || (full && before >= .75 && s >= .7)) {
      d.tires[index] = 1
      emit('wheel')
      shutdown(d, wheels[index] + ' wheel lost')
    } else {
      const tireHit = force * (lateral ? .25 + 1.95 * s : .08 + .84 * s)
      d.tires[index] = Math.min(rules.tireCap, before + tireHit)
    }
    // A single fire check, even if an axle and engine separate together.
    // Medium protects ordinary crashes and square front crumple zones.
    // Karts have no long nose. A hard hit can reach the rear-mounted motor.
    const exposed=c.isKart||zone!=='front'||(frontal>0&&frontal<.8)
    const extreme=d.level==='medium'&&!timed&&exposed&&speed>=(c.isKart?20:39)
    if(s>=.83&&(full||extreme)){
      const risk=fireChance(stock&&!lateral?(rear?'front':'rear'):zone,s)
      const energy=clip(c.isKart?(speed-14)/19:(speed-22)/42)**2
      const rupture=energy*(lateral ? .05 : (zone===engineEnd||stock) ? .06 : .025)
      if(d.random()<(risk+rupture)*(full?1:.48)){
        d.engine=1
        shutdown(d,'Engine failure',true,.025+energy*(lateral||rear ? .105 : .055))
      }
    }
    if (!full||d.out) return

    if (zone === engineEnd) {
      d.drive = clip(d.drive + Math.max(0, s - .44) * 1.25)
      d.engine = clip(d.engine + Math.max(0, s - .5) * 1.2)
      if (d.engine === 1) shutdown(d, 'Engine failure')
      else if (d.drive === 1) shutdown(d, 'Powertrain failure')
    } else if (lateral && s > .58) {
      d.electric = clip(d.electric + (s - .58) * 1.65)
      if (d.electric === 1) shutdown(d, 'Electrical failure')
    }
  }

  function fault(d) {
    const draw = d.random()
    const key = draw < .45 ? 'engine' : draw < .75 ? 'drive' : 'electric'
    const severity = d.random()
    d[key] = severity < .12 ? 1 : clip(d[key] + .22 + .45 * severity)
    if (d[key] === 1) {
      const cause = {engine:'Engine failure', drive:'Powertrain failure', electric:'Electrical failure'}
      shutdown(d, cause[key], key === 'engine' && d.random() < .1)
    }
    d.remaining = distanceToFault(d.random)
  }

  function step(c, dt, throttle) {
    const d = c.d
    const speed = clip(c.v / 90)
    const load = clip(throttle)
    if (!d.out && d.level === 'hardcore' && dt > 0 && c.v > 0) {
      const stress = 1 + 8 * (d.engine ** 2 + d.drive ** 2 + d.electric ** 2)
      d.remaining -= c.v * dt * (.25 + .5 * load + .25 * speed) * stress
      if (d.remaining <= 0) fault(d)
      // Heat can dissipate, while the underlying leak persists. Extra
      // airflow and easing off help keep the car below the shutdown limit.
      if (!d.out && d.leak > 0) {
        const heating = .085*d.leak*Math.max(0, load-.7)
        const cooling = (.025+.035*speed)*Math.max(0, .75-load)
        d.heat = clip(d.heat + dt*(heating-cooling))
        if (d.heat === 1) shutdown(d, 'Cooling failure')
      }
      if (!d.out && d.engine > .5 && load > .75) {
        d.engine = clip(d.engine + dt * (load - .75) * (.01 + .08 * (d.engine - .5)))
        if (d.engine === 1) shutdown(d, 'Engine failure', d.random() < .14)
      }
    }
    if (d.out) return {power: 0, grip: .18, braking: .35, drag: 16, pull: 0}

    // Intermittent power cuts differ from a continuous engine derate.
    d.phase = (d.phase + dt) % 3.2
    d.cut = d.electric >= .18 && d.phase < d.electric * 1.1
    const derate = .32 * clip((d.heat-.4)/.6)
    const power = d.cut ? 0 : Math.max(.3, 1 - .64 * d.engine - .46 * d.drive - .18 * d.electric - derate)
    const aero = .22 + .78 * speed * speed
    const [fl, fr, rl, rr] = d.tires
    const flats = (fl >= .75) + (fr >= .75) + (rl >= .75) + (rr >= .75)
    const wear = fl + fr + rl + rr
    const [bendFL,bendFR,bendRL,bendRR] = d.suspension
    const bent = bendFL+bendFR+bendRL+bendRR
    // A shortened nose reduces turn-in, a crumpled tail hurts stability
    // under braking, and asymmetric drag pulls toward the damaged side.
    const [nl,nr,sl,sr,tl,tr] = d.crush
    const nose = Math.max(nl,nr), flank = Math.max(sl,sr), tail = Math.max(tl,tr)
    const imbalance = .45*(nr-nl) + .85*(sr-sl) + .33*(tr-tl)
    const bias = (bendFR-bendFL)*2.2 + (bendRR-bendRL)*1.25 + imbalance*speed
    const pull = ((fr - fl + .68 * (rr - rl)) * 2.1 + bias) * clip(c.v / 24)
    const gripLoss = aero * (.49 * d.front + .32 * d.rear + .38*d.floor) +
      .13 * wear + .25 * flats + .13*bent + aero*(.11*nose + .07*tail)
    const brakeLoss = aero * (.08 * d.front + .25 * d.rear + .17*d.floor) +
      .13 * (fl + fr) + .12 * flats + .11*(bendFL+bendFR) + .045*(bendRL+bendRR) + aero*.09*tail
    // Rolling resistance goes to zero at rest so a damaged car can restart.
    const drag = speed * speed * (2.8 * d.body + .9 * d.front + 1.65*d.floor +
      .65*nose + 1.6*flank + .85*tail) +
      clip(c.v / 35) * (.72 * wear + 7.6 * flats + 1.8 * d.drive + .81*bent)
    return {power, grip: Math.max(.32, 1 - gripLoss), drag, pull, braking: Math.max(.36, 1 - brakeLoss)}
  }

  // The common impact solver has four corners. A bike has two tires,
  // and only the rig knows which horses, wheels or turbines are attached.
  function attached(mask){
    return (mask&1)+(mask>>1&1)+(mask>>2&1)+(mask>>3&1)
  }
  function turbine(r,i){
    if(!(r.engines&(1<<i)))return 'lost'
    return (r.integrity[i]===1?100:Math.max(1,Math.min(99,Math.round(100*r.integrity[i]))))+'%'
  }
  function condition(c){
    const r=c.rig
    if(c.kind==='chariot'&&r)return attached(r.horses)+'/4 horses · '+attached(r.wheels)+'/2 wheels'
    if(c.kind==='pod'&&r)return 'L '+turbine(r,0)+' · R '+turbine(r,1)
    return ''
  }
  function rigReport(c){
    const d=c.d,r=c.rig,team=c.kind==='chariot',bike=c.kind==='bike'
    const issues=[]
    if(d.out){
      let reason=d.out
      if(reason==='Car destroyed')reason=bike?'Bike destroyed':team?'Cart splintered':'Pod ruptured'
      else if(reason==='Chassis failure')reason=bike?'Frame snapped':team?'Cart frame broken':'Hull failure'
      else if(/^[FR][LR] wheel lost$/.test(reason))
        reason=bike?(reason[0]==='F'?'Front':'Rear')+' wheel lost':team?'Axle failure':'Stabilizer failure'
      else if(team&&/engine|powertrain|electrical|cooling/i.test(reason))reason='Harness failure'
      else if(!bike&&!team)reason=reason.replace('Engine','Turbine').replace('Powertrain','Thruster')
      issues.push(reason)
    }
    if(team&&r){
      const lost=4-attached(r.horses)
      if(lost)issues.push(lost===1?'One horse loose':lost+' horses loose')
      if(r.wheels!==3)issues.push(r.wheels?(r.wheels&1?'Right':'Left')+' wheel lost':'Both wheels lost')
      if(r.runaway>0)issues.push('Runaway team · '+r.runaway.toFixed(1)+'s')
    }
    if(c.kind==='pod'&&r){
      const order=r.engines===1||r.engines===3&&r.integrity[1]<r.integrity[0]?[1,0]:[0,1]
      for(const i of order)if(!(r.engines&(1<<i))||r.integrity[i]<1)
        issues.push((i?'Right':'Left')+' turbine '+turbine(r,i))
    }
    if(c.breaks?.[0]?.roll)issues.push('Rollover')
    if(!team){
      if(!d.out&&(d.engine>.5||d.heat>=.6))issues.push('Overheating · lift')
      else if(d.engine>0&&d.engine<1)issues.push(bike?'Engine power loss':'Reduced thrust')
      if(d.leak)issues.push('Coolant leak')
      if(d.electric>=.18&&d.electric<1)issues.push('Electrical cuts')
    }
    if(bike){
      for(const i of [0,2]){
        const end=i?'Rear':'Front',tire=Math.max(d.tires[i],d.tires[i+1])
        if(tire===1){
          const loss=end+' wheel lost'
          if(!issues.includes(loss))issues.push(loss)
        }else{
          if(tire>=.75)issues.push(end+' puncture')
          else if(tire>=.2)issues.push(end+' tire wear')
          if(Math.max(d.suspension[i],d.suspension[i+1])>.1)issues.push(i?'Swingarm bent':'Fork bent')
        }
      }
    }
    if(d.drive>0&&d.drive<1)issues.push(bike?'Chain damage':team?'Axle bent':'Thruster damage')
    const ends=bike?['Front fairing','Tail fairing']:team?['Yoke','Cart rail']:['Stabilizer','Tail fin']
    if(d.front)issues.push(ends[0]+(d.front===1?' lost':d.front>.32?' bent':' scuffed'))
    if(d.rear)issues.push(ends[1]+(d.rear===1?' lost':d.rear>.32?' bent':' scuffed'))
    if(d.floor>.1)issues.push(bike?'Frame damage':team?'Footboard cracked':'Underbody damage')
    if(d.body>0)issues.push((bike?'Fairing':team?'Cart':'Hull')+(d.body>.35?' cracked':' scuffed'))
    return issues
  }
  function report(c) {
    if(c.kind==='chariot'||c.kind==='pod'||c.kind==='bike')return rigReport(c)
    const d = c.d
    const issues = d.out ? [d.out] : []
    if(c.breaks?.[0]?.roll){
      const motion=roll(c)
      issues.push('Rollover')
      if(motion?.inverted&&c.retired>=motion.land)issues.push('Upside down')
    }
    if(d.broken){
      if(d.broken&1)issues.push('Nose torn off')
      if(d.broken&8)issues.push('Rear assembly separated')
      if(d.broken&6)issues.push((d.broken&6)===6?'Both sidepods lost':(d.broken&2?'Left':'Right')+' sidepod lost')
      if(d.broken&16)issues.push('Floor torn away')
      const count=d.tires.filter(v=>v===1).length
      if(count)issues.push(count+(count===1?' wheel lost':' wheels lost'))
    }
    if (!d.out && (d.engine > .5 || d.heat >= .6)) issues.push('Overheating · lift')
    d.tires.forEach((v, i) => {
      if (v === 1 && d.fire && !d.broken) issues.push(wheels[i] + ' wheel lost')
      if (v >= .75 && v < 1) issues.push(wheels[i] + ' puncture')
    })
    if (d.front === 1 && !(d.broken&1)) issues.push('Front wing lost')
    if (d.rear === 1 && !(d.broken&8)) issues.push('Rear wing lost')
    if (d.leak > 0) issues.push('Coolant leak')
    const crush = d.crush || []
    for (let i=0; i<6; i+=2) {
      const severity = Math.max(crush[i],crush[i+1])
      if (!severity || d.broken&[1,0,6,0,8][i]) continue
      const area = i===0 ? 'nose' : i===2 ? 'sidepod' : 'tail'
      const location = crush[i]===crush[i+1] ? ['Nose','Sidepods','Tail'][i/2] :
        (crush[i]>crush[i+1] ? 'Left ' : 'Right ') + area
      issues.push(location + (severity >= .42 ? ' crushed' : ' dented'))
    }
    d.suspension.forEach((v,i) => {
      if (v > 0 && d.tires[i] < 1) issues.push(wheels[i] + (v >= .45 ? ' suspension bent' : ' misalignment'))
    })
    if (d.floor > 0 && !(d.broken&16)) issues.push(d.floor >= .4 ? 'Floor cracked' : 'Floor scraped')
    if (d.electric >= .18 && d.electric < 1) issues.push('Electrical cuts')
    if (d.drive > 0 && d.drive < 1) issues.push('Powertrain loss')
    if (d.engine > 0 && d.engine <= .5) issues.push('Engine power loss')
    if (d.front > 0 && d.front < 1) issues.push(d.front > .32 ? 'Front wing bent' : 'Front wing chip')
    if (d.rear > 0 && d.rear < 1) issues.push(d.rear > .32 ? 'Rear wing bent' : 'Rear wing chip')
    d.tires.forEach((v, i) => {
      if (v >= .2 && v < .75) issues.push(wheels[i] + ' tire wear')
    })
    if (d.body > 0 && !d.broken) issues.push(d.body > .35 ? 'Bodywork cracked' : 'Bodywork scuffed')
    if(c.isKart)return issues.map(issue=>issue.replace('Front wing','Front bumper')
      .replace('Rear wing','Rear bumper').replace('Nose torn off','Front axle lost')
      .replace('Rear assembly separated','Rear axle lost'))
    if(c.stock||c.kind==='tuner')return issues.map(issue=>issue.replace('Front wing','Front bumper')
      .replace('Rear wing',c.kind==='tuner'?'Rear bumper':'Spoiler').replace('front wing','front bumper')
      .replace('Nose torn off','Front clip torn off').replace('Rear assembly separated','Rear clip torn off')
      .replace('sidepod','door').replace('Sidepods','Doors')
      .replace('Nose','Hood').replace('nose','hood').replace('Tail','Trunk').replace('tail','trunk'))
    return issues
  }
  // Reconstruct both ballistic arcs from the same immutable launch event
  // on both clients. Odd half-turns leave a solid overturned wreck.
  function roll(c) {
    const e=c.breaks?.[0]
    if(!e?.roll)return null
    const t=Math.max(0,c.retired||0),inverted=Math.abs(e.roll)%1===.5
    const land=c.isKart ? .93+.28*clip(((e.speed||0)-18)/25) : 1.25
    const settle=land+(inverted ? .22 : .35)
    if(t>=settle&&!inverted)return null
    const lift=4.905*(t<land?t*(land-t):t<settle?(t-land)*(settle-t):0)
    const angle=e.roll*2*Math.PI*Math.min(1,t/land)
    return {angle,lift,land,settle,inverted}
  }
  const status = c => c.d.out&&!c.kind ? c.d.out : report(c)[0] || ''
  return {init, impact, step, roll, report, status, condition}
})()
if (typeof module !== 'undefined') module.exports = Damage
