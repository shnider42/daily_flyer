'use strict'

// Service and wear are scaled to short races at Spa. The tire damage array
// holds impact defects separately, so worn rubber never means a lost wheel.
const Strategy = (() => {
  const referenceDistance = 7004
  // L changes when the driver switches circuits. Tire life is measured
  // in distance, even though strategy calls happen only at pit entry.
  const circuitLength = () => typeof L === 'number' && L > 0 ? L : referenceDistance
  // Endurance rubber on very long tracks. A normal soft stint covers
  // one lap of the Nordschleife. AI strategy and UI use this same scale.
  const tireDistance = () => Math.max(referenceDistance, circuitLength()*.56)
  function stint(low, high=low) {
    const scale = tireDistance() / circuitLength()
    const from = Math.max(1, Math.round(low * scale))
    const to = Math.max(1, Math.round(high * scale))
    return (from === to ? from : from + '–' + to) + (to === 1 ? ' lap' : ' laps')
  }
  const {max, min, abs} = Math
  const unit = x => max(0, min(1, x))
  const compounds = {
    soft:   {name:'Soft',   color:'#ff403c', rate:.39,  grip:1.055, get description(){return 'High grip · '+stint(2)}},
    medium: {name:'Medium', color:'#ffd447', rate:.235, grip:1,     get description(){return 'Balanced · '+stint(3,4)}},
    hard:   {name:'Hard',   color:'#f8fafc', rate:.15,  grip:.965,  get description(){return 'Long life · '+stint(5,6)}},
    rally:  {name:'Rally',  color:'#56e4c7', rate:.235, grip:1,     get description(){return 'Easier drift recovery on dirt and gravel, less grip on asphalt · '+stint(3,4)}}
  }

  const available = (c,name) => typeof name==='string' && Object.hasOwn(compounds,name) &&
    (name!=='rally' || c.kind==='rally')
  // Plan for the whole next lap. Pine Ridge's pit straight is paved.
  const terrainTire = c => c.kind==='rally' && typeof worldTracks!=='undefined' &&
    worldTracks[circuit]?.surfaces?.some(([,surface])=>surface!=='asphalt') ? 'rally' : false

  function terminal(c) {
    const d = c.d
    return c.retired || c.finished || d.out || d.fire || d.tires.some(t => t >= 1)
  }

  function fit(c, compound) {
    if (terminal(c)) return false
    c.compound = available(c, compound) ? compound : 'medium'
    c.wear = [0,0,0,0]
    c.tireSlip = 0
    c.d.tires.fill(0)
    return true
  }

  function life(c) {
    if (c.d.tires.some(t => t >= .75)) return 0
    return 1 - max(...c.wear)
  }

  // No penalty for an ordinary first lap on mediums. Beyond the useful
  // window the grip falls away much faster, but the car can reach the pits.
  function loss(wear) {
    return .09 * unit((wear-.30)/.47) ** 2 + .21 * unit((wear-.77)/.23) ** 2
  }

  function step(c, dt, throttle) {
    const tire = compounds[c.compound]
    const distance = max(0, dt) * max(0, c.v)
    if (distance > 0 && !c.finished && !c.d.out) {
      const speed = unit(c.v/85)
      const push = unit(throttle)
      const brake = unit(-throttle)
      const turn = (c.steer || 0) * (.35 + .65*speed)
      const slip = unit(c.tireSlip || 0)
      const lock = unit((brake-.72)/.28) * unit((c.v-20)/32)
      const rolling = .775 + .22*speed + .15*abs(turn)
      const drive=c.kind==='tuner'?Roster.tuner(c.tunerModel).drive:'RWD'
      const split=drive==='FWD'?1:drive==='AWD'?.5:0
      const driveWear=.13*push*(1-.52*speed)
      const front = split*driveWear + .11*brake + .72*lock + .8*slip
      // A locked rear axle scrubs through the corner even on a light
      // throttle. Holding still at the lights costs no tire life.
      const handbrake = c.handbrake ? (.9+.6*slip)*unit((c.v-1)/12) : 0
      const rear = (1-split)*driveWear + (.97-.63*brake)*slip + handbrake
      const perMeter = tire.rate/tireDistance()
      // A car holding its lane on a banked oval still loads the right
      // tires. On road courses either shoulder can be outside the turn.
      const ovalLoad = typeof circuit!=='undefined' && typeof at==='function' &&
        (circuit==='talladega'||circuit==='indy') ? .13*unit(-at(c.s).k*c.v*c.v/15) : 0
      // FL, FR, RL, RR. Right turns load the left shoulders and vice versa.
      for (let i=0; i<4; i++) {
        const load = rolling + (i<2 ? front : rear)
        const side = 1 + (i%2 ? -1 : 1)*(.45*turn-ovalLoad)
        const defect = 1 + .4*c.d.tires[i] + 1.2*c.d.suspension[i]
        c.wear[i] = unit(c.wear[i] + distance * perMeter * load * side * defect)
      }
    }
    const [fl,fr,rl,rr] = c.wear
    const front = loss(max(fl,fr)), rear = loss(max(rl,rr))
    const weather = c.event?.fuel != null ? RaceEvents.grip(c) : 1
    // On pavement the tall tread blocks flex. Loose-surface bite and
    // drift recovery are handled by the same contact model as other cars.
    const grip = c.compound==='rally' && (c.surface??'asphalt')==='asphalt' ? .96 : tire.grip
    const axle=c.kind==='tuner'?Roster.tuner(c.tunerModel).drive:'RWD'
    return {
      grip: weather * (grip - .62*front - .38*rear),
      braking: weather * (1 + .85*(grip-1) - .82*front - .18*rear),
      traction: weather * (1 + .74*(grip-1) - (axle==='FWD'?front:axle==='AWD'?(front+rear)/2:rear))
    }
  }

  const adjustable = bend => bend > 0 && bend < .45
  function persistent(c) {
    const d = c.d, issues = []
    if (d.crush?.some(v => v > 0)) issues.push('Chassis')
    if (d.suspension.some(bend => bend >= .45)) issues.push('Suspension')
    if (d.floor > 0) issues.push('Floor')
    if (d.leak > 0) issues.push('Cooling')
    if (d.engine > 0) issues.push('Engine')
    if (d.drive > 0) issues.push('Powertrain')
    if (d.electric > 0) issues.push('Electrical')
    return issues
  }

  // Time at rest, independent of the speed limit and transit through pit lane.
  function serviceTime(c, repair) {
    if (terminal(c)) return 0
    // Four-tire stop with one stock crew working around the car.
    let seconds = c.stock ? 9.5 : 2.5
    if (c.event) seconds += RaceEvents.stopTime(c)
    if (repair) {
      const d = c.d
      if (c.rig?.integrity) for (const health of c.rig.integrity) seconds += 4*(1-health)
      if (c.rig?.wheels && c.rig.wheels!==3) seconds += 3
      if (c.rig?.horses) for (const bit of [1,2,4,8]) if (!(c.rig.horses&bit)) seconds += 2
      if (d.front > 0) seconds += 2 + 3*d.front
      if (d.rear > 0) seconds += 4 + 7*d.rear
      if (d.body > 0) seconds += 1 + 3*d.body
      for (const bend of d.suspension) if (adjustable(bend)) seconds += 2 + 5*bend
    }
    return Math.round(10*seconds)/10
  }

  function service(c, compound, repair) {
    if (!available(c,compound) || !fit(c, compound)) return false
    if (c.event) RaceEvents.service(c)
    if (c.rig) {
      c.energy=1
      c.winded=c.boosting=false
      if (c.kind==='chariot') {
        c.chaos.stamina=100
        c.chaos.winded=false
        if (repair) {c.rig.wheels=3;c.rig.horses=15}
      } else if (repair) {
        c.rig.engines=3
        c.rig.integrity.fill(1)
      }
    }
    // The crew can change nose, wings and panels. The mechanical state,
    // electrical cut cycle and distance to the next fault stay untouched.
    if (repair) {
      c.d.front = c.d.rear = c.d.body = 0
      c.d.suspension = c.d.suspension.map(bend => adjustable(bend) ? 0 : bend)
    }
    return true
  }

  // Called at pit entry, before crossing the timing line. Estimate whether
  // the weakest tire can run the next lap, including the end of this one.
  function plan(c, laps) {
    if (laps <= 1 || c.s < 0 || terminal(c)) return null
    const lap = circuitLength()
    const remaining = laps - 1 - Math.floor(c.s/lap)
    if (remaining <= 0) return null
    const d = c.d
    const wing = max(d.front, d.rear)
    const repair = wing >= .18 || d.body >= .44 || d.suspension.some(b => adjustable(b) && b >= .12)
    const urgent = wing >= .48 || d.body >= .83 || max(...d.tires) >= .69
    const reserve = c.style ? .14-.11*c.style.care : [.10,.04,.07,.12,.06,.08][c.id%6] ?? .08
    const next = compounds[c.compound].rate * (2*lap - c.s % lap)/tireDistance() *
      (1 + 1.2*max(...d.suspension))
    // Under a full-course caution, use the slower pack to take an
    // otherwise imminent stop one lap earlier. Stay out on fresh tires.
    const yellow = c.stock && remaining >= 2 && typeof caution!=='undefined' && caution?.phase==='yellow'
    const extra = yellow ? compounds[c.compound].rate * lap / tireDistance() : 0
    const refuel = c.event && RaceEvents.needsStop(c)
    // Careful drivers repair smaller bends early. Others nurse the
    // first set until a tire stop unless more than a lap remains.
    const salvage = c.event?.patch === -1 && repair &&
      (wing > .33-.10*(c.style?.care??.5) || c.completed && remaining >= 2)
    if (!urgent && !refuel && !salvage && life(c) >= next + extra + reserve) return null
    // Use a short soft run for the flag. On a longer race some drivers
    // prefer the pace of a medium stint, others run longer on hards.
    const distanceLeft = (laps * lap - c.s)/tireDistance()
    const shortStint = c.style ? c.style.care < .5 : c.id % 2 === 1
    const box = terrainTire(c) || (distanceLeft <= 2.22 ? 'soft' :
      distanceLeft <= 4.22 || (distanceLeft > 6.22 && shortStint) ? 'medium' : 'hard')
    return {box, repair}
  }

  return {compounds, available, terrainTire, fit, step, life, serviceTime, service, plan, persistent}
})()
if (typeof module !== 'undefined') module.exports = Strategy
