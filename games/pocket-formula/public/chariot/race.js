'use strict'

// All distances in metres. s follows the centre line, x increases towards
// the stands. The axle marks the team's position and scores the finish.
;(() => {
  const {PI, abs, max, min, round, sign, sqrt} = Math
  const STRAIGHT = 170, RADIUS = 32, HALF = STRAIGHT + PI * RADIUS
  const LENGTH = HALF * 2, LIMIT = 12, WIDTH = 3.95, BODY = 5
  const BASH_TIME = .34, COOLDOWN = 2.2, GRUDGE = 4.5, CREDIT = 1.8
  const teams = [
    {name:'Varro',  color:'#ec4428', aggression:.76, nerve:.72},
    {name:'Cassia', color:'#387cde', aggression:.40, nerve:.85},
    {name:'Silvan', color:'#519542', aggression:.56, nerve:.48},
    {name:'Tullia', color:'#e2a437', aggression:.87, nerve:.67},
    {name:'Valens', color:'#9757be', aggression:.48, nerve:.64},
    {name:'Aelia',  color:'#f5eed9', aggression:.32, nerve:.55},
    {name:'Nerva',  color:'#189d9a', aggression:.69, nerve:.90},
    {name:'Corvin', color:'#38333d', aggression:.96, nerve:.93}
  ]
  const clamp = (v,lo,hi) => min(hi,max(lo,v))
  const gap = d => d - LENGTH * round(d / LENGTH)
  const bend = s => s % HALF >= STRAIGHT
  const ds = (s,x,v) => bend(s) ? v * RADIUS / (RADIUS + x) : v
  // One metre of centre-line travel spans a shorter arc at the inner
  // rail. Use physical length for contacts even when astride a lap seam.
  const arc = (a,b) => 1 + ((bend(a.s) ? a.x : 0) + (bend(b.s) ? b.x : 0))/(2*RADIUS)
  const active = r => !r.out && !r.finished
  function random(g) {
    g.seed = (Math.imul(g.seed,1664525) + 1013904223) >>> 0
    return g.seed / 4294967296
  }
  function create({team=0, laps=3, difficulty='normal', seed=Date.now()} = {}) {
    const g = {
      racers:[], wrecks:[], events:[], time:0, done:false, seed:seed>>>0,
      laps:[1,3,7].includes(laps) ? laps : 3,
      difficulty:['easy','hard'].includes(difficulty) ? difficulty : 'normal',
      // Upper triangle stores live pair cooldowns. Lower triangle stores
      // debris cooldowns so a recent collision cannot mask a fresh wreck.
      contacts:new Float64Array(teams.length**2), retired:0
    }
    if (!Number.isInteger(team) || !teams[team]) team=0
    const grid = teams.map((_,id) => id)
    for (let i=grid.length-1; i>0; --i) {
      const j = Math.floor(random(g) * (i+1))
      ;[grid[i],grid[j]] = [grid[j],grid[i]]
    }
    // Shuffle the field around a fixed player slot in the second row.
    const pick = grid[team]
    grid[grid.indexOf(5)] = pick
    grid[team] = 5
    g.racers = teams.map((team,id) => {
      const slot = grid[id], x = (slot%4 - 1.5)*5.4
      return {
        ...team, id, x, s:slot < 4 ? 7.8 : 0, vx:0, speed:0, stamina:100, hp:100,
        push:0, winded:false, bash:0, cooldown:0, stun:0, wallLock:0,
        place:slot+1, out:false, finished:false, kills:0, finishTime:0,
        bestLap:0, lastLap:0, lapStart:0, rival:null, revenge:0,
        brain:{
          at:0, target:x, rush:false, brake:0, chance:random(g),
          pace: .979 + random(g)*.038, reaction:.06 + random(g)*.25,
          line:-8.8 + 5*random(g), straight:x*.49, boldAt:1.6+random(g)*4.8
        }
      }
    })
    g.player = g.racers[team]
    return g
  }
  function emit(g,type,r,power=1,other) {
    g.events.push({type,id:r.id,other,s:r.s,x:r.x,power:clamp(power,0,1)})
  }

  // Predict lateral clearance at a few future times. Check the path into
  // the chosen lane too, so a pass cannot jump across a neighbouring team.
  function score(r,x,ideal,traffic) {
    const dx = x-r.x
    let cost = abs(x-ideal)*.57 + abs(dx)*.16 + abs(x-r.brain.target)*.13
    for (const other of traffic) {
      const d = gap(other.s-r.s)
      const wreck = other.out
      const relative = (wreck ? 0 : ds(other.s,other.x,other.speed)) - ds(r.s,x,r.speed)
      for (let i=1; i<=4; i++) {
        const t = i*.43, z = d + relative*t
        if (z < -6 || z > 10) continue
        const travel = clamp(dx,-6*t,6*t)
        const offset = other.x + other.vx*min(.46,t)
        const space = abs(r.x + travel - offset)
        const overlap = (wreck ? 4.6 : 4.25) - space
        if (overlap <= 0) continue
        const risk = wreck ? 5 : .92 - .53*r.aggression
        cost += risk * overlap * min(1,(10-z)/5) * (1.42-i*.15)
      }
    }
    return cost
  }

  // Decision intervals, temperament and a brief grudge give rivals room to
  // make mistakes. They still obey the same steering, surge and bash limits.
  function decide(g,r) {
    const b = r.brain, k = g.difficulty==='easy' ? -1 : g.difficulty==='hard' ? 1 : 0
    b.at = g.time + .16 + random(g)*.14 - .04*k
    const phase = r.s % HALF, turn = phase >= STRAIGHT
    const entry = STRAIGHT - phase, exit = HALF - phase
    const final = g.laps*LENGTH - r.s
    const inside = turn ? exit>18 : entry<47
    const traffic = []
    let obstacle = Infinity, target = null, threat = 0, closing = false
    for (const rival of g.racers) {
      if (rival===r || rival.finished) continue
      const d = gap(rival.s - r.s), dx = abs(rival.x - r.x)
      if (d < -14 || d > 44) continue
      traffic.push(rival)
      if (rival.out) {
        if (d > 0 && dx < 3.65) obstacle = min(obstacle,d)
        continue
      }
      const grudge = rival.id===r.rival && g.time < r.revenge
      if (abs(d)<4.6 && dx<6.9) {
        const priority = (grudge ? 1.3 : 0) + (rival.hp<36 ? 1 : 0)
          + (abs(rival.x)>8 ? .72 : 0) + .95 - abs(d)*.14
        if (priority > threat) { target = rival; threat = priority }
      }
      if (d>4.5 && d<18 && dx<5 && rival.speed<r.speed+1) closing = true
    }
    // With daylight behind them, leaders leave margin at the inner
    // wall and hold stamina in reserve. Pursuers cut in progressively.
    const protect = r.place===1 && final>LENGTH && !traffic.some(c => !c.out && c.s<r.s)
    const dive = !protect && r.s>LENGTH && r.place>1
    const line = protect ? -3.5 : dive ? b.line - 2.35 : b.line
    const ideal = inside ? line - r.nerve*1.7 : b.straight
    let best = Infinity, next = b.target
    for (const lane of [r.x,b.target,ideal,-10.4,-7,-3.5,0,3.5,7,10.4]) {
      const x = clamp(lane,-10.6,10.6), penalty = score(r,x,ideal,traffic)
      if (penalty < best) { next = x; best = penalty }
    }
    b.target = next
    // A charging driver may risk a late dive into traffic. More measured
    // drivers save a burst for an escape or the run to the line.
    const launch = b.chance < .72+.13*k
    const save = turn && exit>19 || entry>0 && entry<25 || protect && r.stamina<60
    if (b.rush && (r.stamina < 13 || save)) b.rush = false
    if (g.time < 2.1) b.rush = launch
    else if (!save && (final<65 || r.stamina > 79-r.nerve*20 ||
        closing && r.stamina>37)) b.rush = true
    b.brake = 0
    if (obstacle < 18 && r.speed>10) {
      b.brake = .9
      b.rush = false
    } else if (entry>0 && entry<12 && r.speed>14+r.nerve*1.8) b.brake = .35
    if (target && g.time>b.boldAt && obstacle>12 && !r.cooldown && r.speed>8 && !r.stun &&
        random(g)<(.01+.095*r.aggression+.055*threat)*(1+.32*k)) {
      b.boldAt=g.time+3+random(g)*3
      return sign(target.x-r.x)
    }
    return 0
  }
  function drive(g,r) {
    const b = r.brain
    const bash = g.time>=b.at ? decide(g,r) : 0
    const drift = bend(r.s) ? pull(r)*r.nerve*.83 : 0
    const steer = clamp(((b.target-r.x)*2.25 - drift - r.vx*.19)/6,-1,1)
    return {steer, brake:b.brake, push:b.rush ? 1 : 0, bash}
  }

  function impact(g,r,dmg,type,other) {
    const modifier = r!==g.player ? 1 : g.difficulty==='easy' ? .51 : g.difficulty==='hard' ? .96 : .72
    r.hp = max(0,r.hp-dmg*modifier)
    r.stun = max(r.stun,clamp((dmg-8)*.009,0,.49))
    if (type==='hit') {
      r.rival = other
      r.revenge = g.time + GRUDGE
    }
    emit(g,type,r,dmg/44,other)
    if (r.hp>0) return
    r.x = clamp(r.x,-LIMIT,LIMIT)
    // Credit a shove if the victim immediately hits a wall or debris.
    const killer = g.time < r.revenge-(GRUDGE-CREDIT) ? r.rival : undefined
    if (killer!=null) ++g.racers[killer].kills
    r.wreckTime = g.time
    r.out = true
    r.place = teams.length - g.retired++
    r.speed = r.vx = r.push = r.bash = 0
    g.wrecks.push({s:r.s, x:r.x, id:r.id})
    emit(g,'wreck',r,1,killer)
  }
  // Outward slip grows with lateral acceleration. Taking a tight line
  // shortens the lap, but the team needs room or less speed to hold it.
  const pull = r => clamp((r.speed*r.speed/(RADIUS + r.x)-5.25)*1.65,0,11)
  function advance(g,r,u,dt,ai) {
    r.stun = max(0,r.stun-dt)
    r.cooldown = max(0,r.cooldown-dt)
    r.wallLock = max(0,r.wallLock-dt)
    r.bash = sign(r.bash)*max(0,abs(r.bash)-dt/BASH_TIME)
    if (u.bash && !r.cooldown && !r.stun && r.speed>4) {
      r.bash = sign(u.bash)
      r.cooldown = COOLDOWN
      r.vx = r.bash*10
      emit(g,'bash',r)
    }
    const brake = clamp(u.brake||0,0,1)
    r.push = r.stun || brake || r.winded ? 0 : clamp(u.push||0,0,1)
    const recovery = r.winded ? 5 : 8 + brake*6
    r.stamina = clamp(r.stamina + (r.push ? -15*r.push : recovery)*dt,0,100)
    if (!r.stamina) r.winded = true
    if (r.stamina>=25) r.winded = false

    const steer = clamp(u.steer||0,-1,1)
    const curve = bend(r.s)
    const drift = curve ? pull(r) : 0
    const want = steer*min(7.4,r.speed*1.2) + drift - (1-abs(steer))*max(0,r.x-7)*.92
    const response = r.stun ? 2 : r.bash ? 4.2 : 7.4
    r.vx += (want-r.vx)*min(1,dt*response)
    r.x = clamp(r.x+r.vx*dt,-LIMIT,LIMIT)

    const pace = ai ? r.brain.pace*(g.difficulty==='easy' ? .93 : g.difficulty==='hard' ? 1.035 : .998) : 1
    const start = ai && g.time<r.brain.reaction
    const top = (16.5+(ai ? 5.25 : 6.7)*r.push)*pace - (100-r.hp)*.012
    const safe = sqrt((RADIUS+r.x)*6.25) + 1.42 + r.push*2.8
    const aim = start ? 0 : (curve ? min(top,safe) : top)*(1-.71*brake)
    const accel = clamp((aim-r.speed)*1.62,-7-brake*6,4.75+2.1*r.push)
    r.speed = max(0,r.speed+dt*(accel-drift*.28-abs(r.vx)*.09))
    r.s += dt*ds(r.s,r.x,r.speed)
  }
  function wall(g,r) {
    if (abs(r.x)<LIMIT) return
    const side = sign(r.x)
    r.x = side*LIMIT
    if (side*r.vx<=0) return
    const force = side*r.vx
    r.vx = -side*(1.8+force*.59)
    r.bash = 0
    if (r.wallLock || r.speed<3) return
    r.wallLock = .64
    const dmg = min(72,(3+force*3.7)*min(1,r.speed/12))
    r.speed *= max(.45,.93-.019*force)
    impact(g,r,dmg,'wall')
  }
  function debris(g,r,w) {
    const d = gap(w.s-r.s)*arc(w,r)
    if (d < -1.35 || d > 5.65 || abs(r.x-w.x)>3.6) return
    const i = max(r.id,w.id)*teams.length+min(r.id,w.id)
    if (g.contacts[i]>g.time) return
    g.contacts[i] = g.time+1.4
    const side = abs(w.x)>8.3 ? -sign(w.x) : sign(r.x-w.x) || 1
    const direct = 1-abs(r.x-w.x)/3.6
    r.vx = side*(6+direct*4)
    r.bash = 0
    const dmg = (.95+1.5*direct)*r.speed
    r.speed *= .75-direct*.34
    impact(g,r,dmg,'debris',w.id)
  }

  function contact(g,a,b) {
    const width = WIDTH-abs(b.x-a.x)
    if (width<=0) return
    const scale = arc(a,b), z = gap(b.s-a.s)*scale, depth = BODY-abs(z)
    if (depth<=0) return
    const side = sign(b.x-a.x) || 1
    const key = a.id*teams.length+b.id
    const bashA = sign(a.bash)===side, bashB = sign(b.bash)===-side
    // A broadside transfers the lunge across the two axles. Continuous
    // rubbing does not repeatedly deal fresh impact damage.
    if (width<depth || (bashA || bashB) && width<1.4) {
      const split = width*.5
      a.x -= side*split
      b.x += side*split
      const closing = (a.vx-b.vx)*side
      if (closing<=0) return
      const impulse = closing*.64
      a.vx -= side*impulse
      b.vx += side*impulse
      if (g.contacts[key]>g.time && !bashA && !bashB) return
      g.contacts[key] = g.time+.58
      if (closing<1.2 && !bashA && !bashB) return
      const load = min(1,(a.speed+b.speed)/23)
      const da = load * (closing*(bashA ? .4 : .78) + (bashB ? b===g.player ? 32 : 18 : .6))
      const db = load * (closing*(bashB ? .4 : .78) + (bashA ? a===g.player ? 32 : 18 : .6))
      if (bashA) { b.vx += side*6; a.bash=0 }
      if (bashB) { a.vx -= side*6; b.bash=0 }
      a.speed *= max(.56,1-da*.0055)
      b.speed *= max(.56,1-db*.0055)
      impact(g,a,da,'hit',b.id)
      impact(g,b,db,'hit',a.id)
    } else {
      const front = z>0 ? b : a, back = front===a ? b : a
      const closing = back.speed-front.speed
      back.s = max(back.from,back.s-depth/scale)
      if (closing<=0) return
      front.speed += closing*.32
      back.speed -= closing*.68
      if (closing<1.6 || g.contacts[key]>g.time) return
      g.contacts[key] = g.time+.58
      impact(g,front,closing*1.88,'hit',back.id)
      impact(g,back,closing*1.36,'hit',front.id)
    }
  }
  function classify(g,r,from,dt) {
    const lap = Math.floor(r.s/LENGTH)
    if (lap>Math.floor(from/LENGTH)) {
      const crossing = g.time - dt*(r.s-lap*LENGTH)/(r.s-from)
      r.lastLap = crossing - r.lapStart
      r.lapStart = crossing
      if (!r.bestLap || r.lastLap<r.bestLap) r.bestLap = r.lastLap
      if (lap>=g.laps) {
        r.finished = true
        r.finishTime = crossing
        emit(g,'finish',r)
      } else emit(g,'lap',r)
    }
  }
  // The host advances a fixed 1/90 s per tick, then consumes g.events.
  // Null input delegates the player seat to the same AI for test races.
  function step(g,input,dt,aftermath=false) {
    // Allow the field to keep racing through the player's crash shot.
    // A finished or wrecked team never rejoins the active simulation.
    if ((g.done && !aftermath) || !(dt>0)) return
    g.time += dt
    const field = g.racers
    for (const r of field) {
      if (!active(r)) continue
      const ai = r!==g.player || input==null
      r.from = r.s
      advance(g,r,ai ? drive(g,r) : input,dt,ai)
      wall(g,r)
      for (const w of g.wrecks) {
        if (!active(r)) break
        debris(g,r,w)
      }
    }
    for (let i=0; i<field.length; ++i) {
      const a = field[i]
      for (let j=i+1; j<field.length && active(a); ++j) {
        if (active(field[j])) contact(g,a,field[j])
      }
    }
    for (const r of field) {
      if (active(r)) wall(g,r)
      if (active(r)) classify(g,r,r.from,dt)
    }
    for (const r of field) {
      if (r.out) continue
      r.place = 1
      for (const other of field) {
        if (other===r || other.out) continue
        if (r.finished) {
          if (other.finished && (other.finishTime<r.finishTime ||
            other.finishTime===r.finishTime && other.id<r.id)) ++r.place
        } else if (other.finished || other.s>r.s || other.s===r.s && other.id<r.id) ++r.place
      }
    }
    g.done = !active(g.player)
  }
  const api = {teams, LENGTH, RADIUS, STRAIGHT, COOLDOWN, create, step}
  if (typeof module!=='undefined' && module.exports) module.exports = api
  else globalThis.CircusRace = api
})()
