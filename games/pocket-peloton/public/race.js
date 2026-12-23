import {release,moveWreck,prepareWreck,strike,collideDebris,dangerAhead} from './wrecks.js'
// All distances in metres along (s) or across (x) the stage, time in seconds.
// Positive x, steering, lean and curvature all point to the rider's right.
const names = [
  'You', 'R. Costa', 'I. Tanaka', 'T. Bernard', 'N. De Wilde', 'L. Rossi', 'M. Vidal', 'P. Singh',
  'H. Larsen', 'E. Evans', 'D. van Dijk', 'J. Silva', 'O. Laurent', 'B. Wright', 'S. Park', 'K. Otieno',
  'A. Torres', 'C. Martin', 'V. Novak', 'F. Bianchi', 'A. Murphy', 'M. Renard', 'Q. Dubois', 'D. Santos',
  'A. Mensah', 'G. Schmidt', 'N. Petit', 'M. Jensen', 'B. Liu', 'J. Müller', 'L. Kim', 'C. Dupont'
]
const teams = [
  ['#12cabb','#09354b'], ['#f63148','#fff2d9'], ['#2756ed','#8adaff'], ['#faf7ef','#1c2c4e'],
  ['#8c55ec','#feb4f0'], ['#ff591a','#2b2257'], ['#afe641','#004942'], ['#ff77ad','#780b3e']
]
const skins = ['#f1ac7e','#995937','#f7c2a0','#bc774b','#6e422f']
const clamp = (n,low,high) => Math.max(low,Math.min(n,high))
const unit = n => clamp(n,0,1)
const compare = (a,b) => a.finish !== null || b.finish !== null ?
  (a.finish ?? Infinity) - (b.finish ?? Infinity) : b.s - a.s
const edge = 5.4
const maxCorner = 6.5

// Crosswinds displace the wake. In a crosswind the sweet spot is off the
// leader's rear wheel and the most economical formation becomes diagonal.
function shelter(gap,dx) {
  if (gap < 1 || gap > 13) return 0
  const offset = dx / (.83 + .038 * gap)
  return Math.max(0,1 - offset*offset) * Math.min(1,(13-gap)/10)
}

export class Race {
  constructor(stage,road,options={}) {
    this.stage = stage
    this.road = road
    this.options = {assist:.8,autoRemount:true,difficulty:'club',leader:-1,...options}
    this.aiScale = {rookie:.83,club:1,pro:1.12}[this.options.difficulty] ?? 1
    this.time = 0
    this.down = []
    this.incidents = []
    this.biggest = 0
    this.drillStarted = false
    this.seed = stage.seed || 1
    this.sprint = stage.length * .4
    this.riders = names.map((name,id) => {
      const slot = (id+13)%32
      const [color,trim] = teams[id%teams.length]
      const leader = id === this.options.leader
      const kit = leader ? '#ffdd16' : (!id && options.kit) || color
      const accent = leader ? '#232433' : (!id && options.accent) || trim
      const x = (slot%4 - 1.5)*1.68 + (this.random()-.5)*.56
      const speciality = ((id*11)%31)/15 - 1
      return {
        id,name,kit,accent,skin:skins[(id*7)%skins.length],
        s:id ? 3.15*(3-Math.floor(slot/4)) + this.random()-.5 : 0,
        x,v:9.4,vx:0,lean:0,cadence:82,tuck:0,effort:0,brake:0,
        rank:slot+1,finish:null,sprintTime:null,komTime:null,
        crash:0,crashes:0,wreck:null,danger:false,crashReason:'',canRemount:false,immune:0,
        energy:1,exhausted:false,sprinting:false,draft:0,onShoulder:false,grip:1,
        // Riders retain a specialty and general ability across the tour.
        speciality,power:id ? 315+(id*13)%47 : 365,
        mass:id ? 77+speciality*6 : 76, burst:id ? 485+speciality*90 : 551,
        target:x,decision:this.random()*.5,style:this.random(),speedLimit:32,
        kick:100+this.random()*122+speciality*20,escape:0
      }
    })
    // Several riders commit to an early break. The rest tend to wait for points.
    for (let i=0;i<3;i++) this.riders[19+4*i+Math.floor(this.random()*4)].escape = 45+this.random()*95
    this.player = this.riders[0]
    this.order = this.riders.slice()
    if(options.drill){
      // A reproducible, tight approach with room to pass on either shoulder.
      for(const r of this.riders){
        const slot=(r.id+17)%32
        r.s=(4-Math.floor(slot/4))*3.15
        r.x=(slot%4-1.5)*1.73
        r.target=r.x
        r.v=17.5
        r.decision=3.1
        r.escape=0
      }
    }
    this.rank()
  }

  random() {
    this.seed = (Math.imul(1664525,this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  rank() {
    this.order.sort(compare)
    this.order.forEach((r,i) => r.rank = i+1)
  }

  // Score passing lanes and nearby wheels. Avoid crossing another rider to
  // reach a lane, and prefer the inside of an approaching bend when it's clear.
  chooseLine(r) {
    r.decision = .21 + this.random()*.22
    let limit = 32
    let bend = 0
    for (const d of [0,8,18,30,46,65]) {
      const k = this.road.at(r.s+d).curve
      if (d===18) bend = k
      if (k) limit = Math.min(limit,Math.sqrt(maxCorner*(.84+.16*r.style)/Math.abs(k) + d*6.7))
    }
    // A few aggressive descenders overestimate their grip under pressure.
    const risk = r.style>.8 && !r.crashes && r.draft>.2 && r.rank>2
    r.speedLimit = limit*(risk ? 1.22 : 1)
    const options = [r.x,r.x-1.15,r.x+1.15,r.x-2.2,r.x+2.2,bend*155]
    const near = []
    for (const b of this.riders) {
      const gap = b.s-r.s
      if (b===r || b.crash || b.finish!==null || gap < -3 || gap > 14) continue
      near.push(b)
      if (gap > 2 && !b.crash) options.push(b.x + gap*r.wind)
    }
    let best = -Infinity
    for (const lane of options) {
      const x = clamp(lane,-4.55,4.55)
      let score = -.16*Math.abs(x-r.x) - .04*Math.abs(x-bend*155)
      let wake = 0
      for (const b of near) {
        const gap = b.s-r.s
        const dx = b.x-x
        if (Math.abs(gap)<2 && (Math.abs(dx)<.9 || (b.x-r.x)*dx<0)) score -= 8
        if (gap <= 0) continue
        const closing = r.v-b.v + (r.sprinting ? 1 : 0)
        if (Math.abs(dx)<.94 && gap<2.45+Math.max(0,closing)*1.4) score -= 4
        if (!b.crash) wake = Math.max(wake,shelter(gap,dx+gap*r.wind))
      }
      score += wake*(r.sprinting ? .24 : .99)
      if (score>best) { best=score; r.target=x }
    }
  }

  fall(r,reason,side=0,closing=0,source=null,speed=r.v) {
    if (r.crash || r.finish!==null) return
    r.crashes++
    // Use a separate deterministic variation so incidental falls never
    // consume the AI line-selection random stream.
    const noise=Math.sin((this.seed%101+r.id*3.7+r.crashes*13+r.s*.11)*1.83)
    side=side||Math.sign(r.vx)||Math.sign(r.lean)||(noise>0?1:-1)
    const incident=source?.incident??this.incidents.length
    const depth=source?source.depth+1:0
    if(!source)this.incidents.push({start:this.time,ids:[],last:this.time,depth:0})
    const pile=this.incidents[incident]
    pile.last=this.time
    if(!pile.ids.includes(r.id))pile.ids.push(r.id)
    pile.depth=Math.max(pile.depth,depth)
    this.biggest=Math.max(this.biggest,pile.ids.length)
    const w=r.wreck=release(r,reason,side,closing,incident,depth,noise,speed)
    prepareWreck(w)
    r.crash=w.duration=2.1+1.7*w.severity
    r.crashReason=reason
    r.danger=r.canRemount=r.sprinting=false
    r.effort=r.tuck=r.brake=r.cadence=r.draft=r.lean=0
    return w
  }

  slide(r,dt,remount) {
    const w=r.wreck
    moveWreck(r,this.road,this.stage.length,dt)
    prepareWreck(w)
    const automatic=r.id||this.options.autoRemount
    r.crash=Math.max(.05,w.duration-w.age)
    r.canRemount=w.age>=1.05+w.severity*.85&&w.body.y<.08&&
      Math.abs(w.body.vy)<.65&&Math.hypot(w.body.v,w.body.vx)<3.4&&w.age-w.body.lastHit>.26
    if(!r.canRemount||!(remount||(automatic&&w.age>=w.duration)))return

    // Remount in the nearest clear lane. Never teleport forward to the bike.
    let lane=clamp(r.x,-4.3,4.3)
    for(const delta of [0,1,-1,2,-2,3,-3,4,-4]){
      const test=lane+delta
      if(Math.abs(test)>4.7)continue
      if(this.riders.some(b=>b!==r&&b.finish===null&&(
        (Math.abs(b.s-r.s)<2.7&&Math.abs(b.x-test)<.88) ||
        (b.wreck && Math.abs(b.wreck.bike.s-r.s)<2.7 &&
          Math.abs(b.wreck.bike.x-test)<b.wreck.bike.width+.32))))continue
      lane=test
      break
    }
    r.crash=0
    r.wreck=null
    r.canRemount=r.onShoulder=false
    r.immune=1.7
    r.v=Math.max(3,r.v*.58)
    r.vx=0
    r.target=r.x=lane
    r.decision=0
    r.grip=1
  }

  hazards(){
    const down=this.down
    if(!down.length)return
    // Only wrecks present at the start of this step can transfer an impact.
    // Each new fall joins the next step, independent of rider array ordering.
    for(const r of this.riders){
      if(r.wreck||r.immune||r.finish!==null)continue
      for(const b of down){
        const w=b.wreck
        const contact=strike(r,w.bike,w)||strike(r,w.body,w)
        if(!contact)continue
        this.fall(r,contact.reason,contact.side,contact.closing,w,contact.speed)
        break
      }
    }
    for(let i=0;i<down.length;i++)for(let j=i+1;j<down.length;j++){
      collideDebris(down[i].wreck,down[j].wreck)
    }
  }

  ride(r,dt,input) {
    const {grade,curve} = this.road.at(r.s)
    const bot = r.id!==0
    const assist = bot ? 1 : unit(this.options.assist)
    const v = r.v
    r.immune = Math.max(0,r.immune-dt)
    r.wind = clamp((this.stage.wind||0)*.48/Math.max(6,v),-.4,.4)
    let draft = 0, obstruction = 0
    for (const b of this.riders) {
      const gap = b.s-r.s
      if (gap<=0 || gap>13 || b.finish!==null || b.crash) continue
      const dx = r.x-b.x
      if (!b.crash) draft = Math.max(draft,shelter(gap,dx-r.wind*gap))
      if (Math.abs(dx)<.65 && v>b.v) {
        const closing = v-b.v
        obstruction = Math.max(obstruction,unit((2.26+.52*closing-gap)*.8)*Math.min(1,closing*.7))
      }
    }
    r.draft = draft

    let steer = clamp(input.steer||0,-1,1), brake = unit(input.brake||0)
    let pedal = unit(input.pedal??1), sprint = input.sprint, tuck = input.tuck
    if (bot) {
      r.decision -= dt
      if (r.decision<=0) this.chooseLine(r)
      steer = clamp((r.target-r.x)*.78,-1,1)
      const toGo = this.stage.length-r.s
      const points = this.sprint-r.s
      const climb = (this.stage.kom||0)-r.s
      const attacking = r.s<r.escape && !r.crashes
      sprint = toGo < r.kick || attacking ||
        (r.speciality>-.45 && points>0 && points<r.kick*.6) ||
        (r.speciality<.28 && climb>0 && climb<r.kick*.49)
      tuck = !sprint && grade<-.044 && v>14.4
      pedal = tuck ? 0 : 1
      brake = unit((v-r.speedLimit)*.66)
    }
    const risk=this.down.length&&!r.immune&&dangerAhead(r,this.down,this.riders)
    r.danger=!!risk
    if(risk){
      r.swerved={incident:risk.source.incident,depth:risk.source.depth,until:this.time+.46}
    }else if(r.swerved&&r.swerved.until<this.time)r.swerved=null
    if(bot&&risk){
      brake=Math.max(brake,risk.brake)
      steer=risk.steer
      sprint=tuck=false
      r.decision=0
    }
    // Gentle wheel protection. The player still has to avoid hard impacts.
    brake = Math.max(brake,obstruction*(bot ? 1 : assist*.65))
    if (tuck || brake>.05) pedal = 0
    if (r.energy>.15 && (!sprint || bot)) r.exhausted=false
    r.sprinting = !!(sprint && !r.exhausted && brake<.05)
    if (r.sprinting) pedal=1
    r.brake = brake
    r.tuck += ((tuck && !r.sprinting && brake<.05 ? 1:0)-r.tuck)*Math.min(1,dt*7)
    const reserve = r.sprinting ? -.079 : .007+.017*draft+.037*(1-pedal)
    r.energy = unit(r.energy+reserve*dt)
    if (!r.energy) r.exhausted=true
    // Aerodynamic losses grow with speed squared. Sustained climbing raises
    // baseline effort so even a summit stage stays compact on a phone.
    const scale = bot ? this.aiScale : 1
    const effort = (r.power*(1+clamp(grade*6.2,0,.68)) + (r.sprinting ? r.burst : 0)) * pedal
    r.effort = effort*scale*(r.exhausted ? .76 : 1)
    // The verge resists speed, but a slow rider can still pedal back onto the road.
    const rolling = r.onShoulder ? .13 + 1.72*unit((v-2)/5) : .049
    const air = .193*(1-.38*draft)*(1-.35*r.tuck)*v*v/r.mass
    const drive = Math.min(r.sprinting ? 2.65 : 1.56,r.effort/(r.mass*Math.max(3,v)))
    const accel = drive - air - 9.81*grade - rolling - 5.9*brake
    r.v = clamp(v+dt*accel,0,32)
    const cadence = pedal ? (r.sprinting ? 115 : 73+Math.min(24,v*1.55))*Math.min(1,v*.36) : 0
    r.cadence += (cadence-r.cadence)*Math.min(1,dt*8)

    const arc = 1-curve*r.x
    const corner = v*v*curve/arc
    const drift = corner*(bot ? .012 : .02+.23*(1-assist))
    const recovery = assist*Math.sign(r.x)*Math.max(0,Math.abs(r.x)-3.45)*.52
    const lateral = steer*(bot ? 2.55 : 3.95) - drift - recovery*(1-Math.abs(steer))
    const limit = Math.min(4.8,v*.75)
    // The same contact patches have to turn and stop the bicycle. Spend
    // grip on the longitudinal force first, then limit lateral acceleration
    // in the world frame. A saturated tyre runs wide on a tightening bend.
    const gripLimit = r.onShoulder ? 6.7 : 9.5
    const available = Math.sqrt(gripLimit**2-(drive-5.9*brake)**2)
    const requested = (clamp(lateral,-limit,limit)-r.vx)*6.5
    const applied = clamp(corner+requested,-available,available)
    r.vx = clamp(r.vx+(applied-corner)*dt,-limit,limit)
    r.lean += (clamp(Math.atan(applied/9.81),-.91,.91)-r.lean)*Math.min(1,dt*8)
    r.x = clamp(r.x+r.vx*dt,-6,6)
    r.onShoulder = Math.abs(r.x)>edge
    const load = Math.min(Math.abs(corner),Math.abs(corner+requested))
    const overload = Math.max(0,load/maxCorner-1)
    const loss = overload*1.5+(r.onShoulder && v>7 ? 1.35:0)
    r.grip = unit(r.grip+dt*(loss ? -loss : .7))
    if (!r.immune && (r.grip===0 || (Math.abs(r.x)>=5.98 && v>7))) {
      this.fall(r,r.onShoulder?'Off road':'Lost grip')
      return
    }
    // The inside lane travels a shorter arc. Lateral motion also costs speed.
    const forward = Math.sqrt(Math.max(0,r.v*r.v-r.vx*r.vx))
    r.s += dt*forward/arc
  }

  contact(a,b) {
    const gap = Math.abs(a.s-b.s)
    if (gap>1.74 || a.crash || b.crash || a.immune || b.immune || a.finish!==null || b.finish!==null) return
    const dx = Math.abs(a.x-b.x)
    const width = gap<.72 ? .61 : gap<1.27 ? .44 : .24
    if (dx>width) return
    const front = a.s>b.s?a:b, rear = a===front?b:a
    const speed = rear.v-front.v
    const cut = (rear.vx-front.vx)*Math.sign(front.x-rear.x)
    // A lateral hook across the front wheel costs balance at race pace.
    // A shoulder rub when level is much easier to ride out.
    const hook=gap>.75&&cut>2.5&&cut*Math.min(rear.v,16)>39
    const rearSpeed=rear.v,frontSpeed=front.v
    const inline=gap>1.26 || (gap>.75&&dx<.24&&speed>0&&cut<1.5)
    const total=rear.mass+front.mass
    if(inline&&speed>0){
      // A wheel tap exchanges momentum. Never give extra energy to a
      // near-stationary pair or dump the entire speed difference at once.
      const rebound=Math.min(speed,Math.max(.12,.08*speed))
      const correction=Math.min((speed+rebound)/total,rear.v/front.mass)
      rear.v-=correction*front.mass
      front.v+=correction*rear.mass
    }
    const side=a.x>b.x?1:-1
    if(cut>0&&(!inline||hook)){
      const lateral=side*cut*1.06/total
      a.vx+=lateral*b.mass
      b.vx-=lateral*a.mass
    }
    if ((speed>5.3 || hook) && rearSpeed>7) {
      const side=Math.sign(rear.x-front.x)||Math.sign(rear.vx)||1
      const impact=Math.max(speed,cut)
      const w=this.fall(rear,'Wheels touched',side,impact,rear.swerved||front.swerved,rearSpeed)
      if (speed>8 || cut>4.15) this.fall(front,'Wheels touched',-side,impact*.64,w,frontSpeed)
      return
    }
    if(!inline){
      const overlap=side*(width-dx+.001)/total
      a.x+=overlap*b.mass
      b.x-=overlap*a.mass
    }
  }

  step(dt,input={}) {
    if (this.player.finish!==null && !this.resolving) return
    this.time += dt
    const pack = this.riders
    if(this.options.drill&&!this.drillStarted&&this.time>=2.5){
      this.drillStarted=true
      // Only the first front wheel is scripted. All further falls use the
      // same contact, reaction and avoidance rules as an ordinary race.
      const lead=pack[16]
      if(!lead.crash)this.fall(lead,'Wheel slip',1,8)
    }
    this.down.length=0
    for(const r of pack){
      if(!r.id&&input.bail&&!this.bailing)this.fall(r,'Bail')
      if(!r.wreck)continue
      this.slide(r,dt,!r.id&&input.remount)
      if(r.wreck)this.down.push(r)
    }
    for (const r of pack) {
      if (r.finish!==null) {
        // Roll out to leave the line clear for riders further back.
        r.s += r.v*dt
        r.v = Math.max(4,r.v-1.5*dt)
        continue
      }
      const old = r.s
      if(r.wreck)continue
      this.ride(r,dt,input)
      if (r.crash) continue
      const crossing = line => this.time - dt*unit((r.s-line)/Math.max(.001,r.s-old))
      if (r.sprintTime===null && r.s>=this.sprint) r.sprintTime = crossing(this.sprint)
      if (r.komTime===null && this.stage.kom && r.s>=this.stage.kom) r.komTime = crossing(this.stage.kom)
      if (r.s>=this.stage.length) r.finish = crossing(this.stage.length)
    }
    this.bailing = input.bail
    this.hazards()
    for (let i=0;i<pack.length-1;i++) {
      for (let j=i+1;j<pack.length;j++) this.contact(pack[i],pack[j])
    }
    this.rank()
  }

  // Simulate the rest of the finish on a copy. This preserves the player's
  // finish-line view and gives even the last rider an actual stage time.
  results() {
    if (this.player.finish===null) return []
    if (this.standings) return this.standings
    const sim = Object.assign(Object.create(Race.prototype),this,{resolving:true})
    sim.down=[]
    sim.incidents=this.incidents.map(p=>({...p,ids:p.ids.slice()}))
    sim.riders=this.riders.map(r=>({...r,wreck:r.wreck&&{...r.wreck,body:{...r.wreck.body},bike:{...r.wreck.bike}}}))
    sim.order = sim.riders.slice().sort(compare)
    sim.player = sim.riders[0]
    while (sim.order.some(r=>r.finish===null)) sim.step(1/30)
    this.standings = sim.order.map(({id,name,finish,rank,sprintTime,komTime}) => {
      Object.assign(this.riders[id],{finish,rank,sprintTime,komTime})
      return {id,name,time:finish}
    })
    this.rank()
    return this.standings
  }
}
