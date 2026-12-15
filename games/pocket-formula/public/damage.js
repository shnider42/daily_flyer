'use strict'

// Distances in metres. Damage stays with the car until the next grid.
const Damage = (() => {
  const wheels = ['FL', 'FR', 'RL', 'RR']
  const clip = x => Math.max(0, Math.min(1, x))
  const modes = {
    basic:    {scale: .32, wingCap: .34, tireCap: .18, bodyCap: .35},
    medium:   {scale: .65, wingCap: 1,   tireCap: .92, bodyCap: .85},
    hardcore: {scale: 1,   wingCap: 1,   tireCap: .98, bodyCap: 1}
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
      fire: false, blast: false, out: '', cut: false, phase: 0, events: [],
      remaining: level === 'hardcore' ? distanceToFault(random) : Infinity
    }
    return c.d
  }

  function shutdown(d, cause, fire = false) {
    d.fire = fire
    d.blast = fire && d.random() < .025
    d.out = d.blast ? 'Engine explosion' : fire ? 'Engine fire' : cause
  }

  // Hardcore wall and car impacts use the same per-hit fire roll.
  // At .83 to 1.00 severity, fire odds rise from .2–1% at the front,
  // .6–2% at the side and 2–6% at the rear. 1 in 40 fires includes a blast.
  function fireChance(zone, severity) {
    const t = (severity - .83) / .17
    if (zone === 'rear') return .02 + .04 * t
    if (zone === 'side') return .006 + .014 * t
    return .002 + .008 * t
  }

  // Called once per contact onset. Normalized severity measures closing
  // speed into the surface, independent of speed parallel to it.
  function impact(c, zone, side, severity) {
    const d = c.d
    const s = clip(severity)
    if (d.out || s < .04) return
    const rules = modes[d.level]
    const full = d.level === 'hardcore'
    const lateral = zone === 'side'
    const rear = zone === 'rear' || (lateral && d.random() < .5)
    const index = (rear ? 2 : 0) + (side > 0 ? 1 : 0)
    const emit = type => d.events.push({type, side, zone, index})
    const force = rules.scale * s
    d.bodySide = side
    d.body = Math.min(rules.bodyCap, d.body + force * (lateral ? .3 + .54 * s : .22 + .26 * s))
    emit('spark')
    if (s >= .26) emit('shard')
    if (d.level !== 'basic') {
      // Use the same corner as the tire strike, without an extra random draw.
      const bend = Math.max(0, s - (lateral ? .19 : .34)) * (lateral ? 1.34 : .82)
      d.suspension[index] = Math.min(full ? 1 : .55, d.suspension[index] + rules.scale*bend)
      const floorHit = Math.max(0, s - .28) * (lateral ? .89 : .52)
      d.floor = Math.min(full ? 1 : .55, d.floor + rules.scale*floorHit)
      if (full && (lateral || rear) && s > .54) {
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
    if (!full) return

    // Wheel detachment and fire can occur in the same impact.
    if (s >= .83 && d.random() < fireChance(zone, s)) {
      d.engine = 1
      shutdown(d, 'Engine failure', true)
    }
    if (d.out) return

    if (zone === 'rear') {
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
    const bias = (bendFR-bendFL)*2.2 + (bendRR-bendRL)*1.25
    const pull = ((fr - fl + .68 * (rr - rl)) * 2.1 + bias) * clip(c.v / 24)
    const gripLoss = aero * (.49 * d.front + .32 * d.rear + .38*d.floor) +
      .13 * wear + .25 * flats + .13*bent
    const brakeLoss = aero * (.08 * d.front + .25 * d.rear + .17*d.floor) +
      .13 * (fl + fr) + .12 * flats + .11*(bendFL+bendFR) + .045*(bendRL+bendRR)
    // Rolling resistance goes to zero at rest so a damaged car can restart.
    const drag = speed * speed * (2.8 * d.body + .9 * d.front + 1.65*d.floor) +
      clip(c.v / 35) * (.72 * wear + 7.6 * flats + 1.8 * d.drive + .81*bent)
    return {power, grip: Math.max(.32, 1 - gripLoss), drag, pull, braking: Math.max(.36, 1 - brakeLoss)}
  }

  function report(c) {
    const d = c.d
    const issues = d.out ? [d.out] : []
    if (!d.out && (d.engine > .5 || d.heat >= .6)) issues.push('Overheating · lift')
    d.tires.forEach((v, i) => {
      if (v === 1 && d.fire) issues.push(wheels[i] + ' wheel lost')
      if (v >= .75 && v < 1) issues.push(wheels[i] + ' puncture')
    })
    if (d.front === 1) issues.push('Front wing lost')
    if (d.rear === 1) issues.push('Rear wing lost')
    if (d.leak > 0) issues.push('Coolant leak')
    d.suspension.forEach((v,i) => {
      if (v > 0 && d.tires[i] < 1) issues.push(wheels[i] + (v >= .45 ? ' suspension bent' : ' misalignment'))
    })
    if (d.floor > 0) issues.push(d.floor >= .4 ? 'Floor cracked' : 'Floor scraped')
    if (d.electric >= .18 && d.electric < 1) issues.push('Electrical cuts')
    if (d.drive > 0 && d.drive < 1) issues.push('Powertrain loss')
    if (d.engine > 0 && d.engine <= .5) issues.push('Engine power loss')
    if (d.front > 0 && d.front < 1) issues.push(d.front > .32 ? 'Front wing bent' : 'Front wing chip')
    if (d.rear > 0 && d.rear < 1) issues.push(d.rear > .32 ? 'Rear wing bent' : 'Rear wing chip')
    d.tires.forEach((v, i) => {
      if (v >= .2 && v < .75) issues.push(wheels[i] + ' tire wear')
    })
    if (d.body > 0) issues.push(d.body > .35 ? 'Bodywork cracked' : 'Bodywork scuffed')
    return issues
  }
  const status = c => report(c)[0] || ''
  return {init, impact, step, report, status}
})()
if (typeof module !== 'undefined') module.exports = Damage
