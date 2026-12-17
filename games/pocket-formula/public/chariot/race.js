'use strict'

// All distances in metres. s follows the centre line, x increases towards
// the stands. The axle marks the team's position and scores the finish.
;(() => {
  const {PI, abs, max, min, round, sign, sqrt, hypot, sin, cos, atan2} = Math
  const STRAIGHT = 170, RADIUS = 32, HALF = STRAIGHT + PI * RADIUS
  const LENGTH = HALF * 2, LIMIT = 12, WIDTH = 3.95, BODY = 5
  const BASH_TIME = .34, COOLDOWN = 2.2, BASH_KICK = 6, GRUDGE = 4.5, CREDIT = 1.8
  const FOOT_LIMIT = 13.62, RESERVE_X = 11, ROLL_TIME = .42
  // Indexing both rails lets snapshots send one bit per wreath. Only
  // dropped wreaths need actual coordinates, even with eight runners.
  const rails = Array.from({length:28},(_,index)=>({
    index, x:index%2 ? 12.9 : -12.9, s:8+Math.floor(index/2)*LENGTH/14
  }))
  function unpackLaurels({mask,drops}){
    const list=rails.filter(l=>mask&(1<<l.index))
    for(const [index,s,x] of drops)list.push({index,s,x,dropped:true})
    return list
  }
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
  const bend = s => (s<0 ? (s%HALF+HALF)%HALF : s%HALF) >= STRAIGHT
  const ds = (s,x,v) => bend(s) ? v * RADIUS / (RADIUS + x) : v
  // One metre of centre-line travel spans a shorter arc at the inner
  // rail. Use physical length for contacts even when astride a lap seam.
  const arc = (a,b) => 1 + ((bend(a.s) ? a.x : 0) + (bend(b.s) ? b.x : 0))/(2*RADIUS)
  const active = r => !r.out && !r.finished
  function random(g) {
    g.seed = (Math.imul(g.seed,1664525) + 1013904223) >>> 0
    return g.seed / 4294967296
  }
  function create({humans=[], team=humans[0]??0, laps=3, difficulty='normal', seed=Date.now(),
                   foot=false, footStart=false} = {}) {
    const g = {
      racers:[], wrecks:[], loose:[], events:[], time:0, done:false, seed:seed>>>0,
      laurels:foot ? rails.slice() : [], restock:new Map(), nextHunt:0,
      laps:[1,3,7].includes(laps) ? laps : 3,
      difficulty:['easy','hard'].includes(difficulty) ? difficulty : 'normal',
      foot:!!foot, footStart:!!(foot&&footStart),
      // Live pairs, parked teams and each individual wreck need independent
      // contact latches. One driver can leave two wrecks on the course.
      contacts:new Float64Array(teams.length**2), retired:0,
      debrisContacts:new Float64Array(teams.length**2*2)
    }
    if (!Number.isInteger(team) || !teams[team]) team=0
    const grid = teams.map((_,id) => id)
    for (let i=grid.length-1; i>0; --i) {
      const j = Math.floor(random(g) * (i+1))
      ;[grid[i],grid[j]] = [grid[j],grid[i]]
    }
    // Solo keeps its old grid position. Friends share the rear row when
    // they fit, shuffled among themselves so hosting gives no advantage.
    const ids=teams.map((_,i)=>i).filter(id=>id===team||humans.includes(id))
    ids.sort((a,b)=>grid[a]-grid[b])
    if(ids.length<=4)ids.forEach((id,i)=>{
      const slot=[5,6,4,7][i]
      grid[grid.indexOf(slot)]=grid[id]
      grid[id]=slot
    })
    g.racers = teams.map((team,id) => {
      const slot = grid[id], x = (slot%4 - 1.5)*5.4
      return {
        horses:15, wheels:3, runaway:false,
        human:ids.includes(id), retired:false, walk:null, stopping:false, laurels:0,
        startRun:false, broken:false, spares:g.foot&&ids.includes(id) ? 1 : 0,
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
    if(g.footStart)for(const r of g.racers)startOnFoot(r)
    return g
  }
  function emit(g,type,r,power=1,other) {
    g.events.push({type,id:r.id,other,s:r.s,x:r.x,power:clamp(power,0,1)})
  }

  // A runner's longitudinal coordinate is independent of the scoring
  // axle. Integrate an arc crossing a straight/turn boundary in two parts.
  function walkDistance(a,b) {
    const d=gap(b.s-a.s), lo=min(a.s,a.s+d), len=abs(d)
    const phase=(lo%HALF+HALF)%HALF
    const part=min(len,HALF-phase)
    const curve=max(0,phase+part-max(phase,STRAIGHT))+max(0,len-part-STRAIGHT)
    return sign(d)*(len+curve*(a.x+b.x)*.5/RADIUS)
  }
  const mountDistance=r=>r.walk ? hypot(walkDistance(r.walk,r),r.walk.x-r.x) : Infinity
  const canMount=r=>!!(r.walk && !r.walk.stun && !r.walk.roll && !r.runaway && !r.broken && mountDistance(r)<=3.4)
  function runner(s,x,stun=0) {
    return {s,x,vx:0,vy:0,stamina:100,yaw:0,stride:0,roll:0,cooldown:0,stun,recall:0,laurel:false,guard:0}
  }
  function startOnFoot(r) {
    // Front-row runners have a straight path through the gaps in the
    // parked rear row. A wider turn covers fewer centre-line metres.
    const x=r.x+(r.s ? 2.55 : 0)
    r.walk=runner((r.s-15)/(1+x/RADIUS),x)
    r.startRun=true
  }
  function footEvent(g,type,r,power,other) {
    emit(g,type,{id:r.id,s:r.walk.s,x:r.walk.x},power,other)
  }

  // Both the prompt and the host use this query. A client requests only
  // "use", never a target, a position, a heal amount or a score.
  function laurelTarget(g,r){
    const w=r.walk
    if(!g.laurels||!w||r.startRun||r.broken||!active(r))return null
    const free=!w.stun&&!w.roll&&!w.recall
    if(w.laurel)return {kind:'bank',id:r.id,s:r.s,x:r.x,
      distance:mountDistance(r),ready:free&&canMount(r)}
    let best=null
    function candidate(p,kind,id,range){
      const distance=hypot(p.x-w.x,walkDistance(w,p))
      const ready=free&&distance<=range&&!p.guard&&!p.roll
      if(best&&(best.ready!==ready ? best.ready : best.distance<=distance))return
      best={kind,s:p.s,x:p.x,distance,ready,id,index:p.index}
    }
    for(const b of g.racers)if(b.walk?.laurel)candidate(b.walk,'steal',b.id,2.4)
    for(const l of g.laurels)candidate(l,'grab',undefined,2.8)
    return best
  }
  function drop(g,r){
    const w=r.walk
    if(!w?.laurel)return
    g.laurels.push({s:w.s,x:w.x,index:w.source,dropped:true})
    g.restock.set(w.source,g.time+15)
    w.laurel=false
    w.guard=0
    footEvent(g,'drop',r)
  }
  function bank(g,r){
    const w=r.walk
    if(!w.laurel||!canMount(r))return
    g.restock.set(w.source,g.time+30)
    w.laurel=false
    w.guard=0
    r.laurels++
    // The pit crew can refit one part per delivery. Repair an axle first.
    if(r.wheels!==3)r.wheels=3
    else for(let bit=1;bit<=8;bit*=2)if(!(r.horses&bit)){
      r.horses|=bit
      break
    }
    const before=r.hp
    r.hp=min(100,r.hp+30)
    r.stamina=100
    r.winded=false
    footEvent(g,'bank',r)
    g.events[g.events.length-1].healed=r.hp-before
  }
  function restore(g){
    for(const [index,at] of g.restock)if(g.time>=at){
      const i=g.laurels.findIndex(l=>l.index===index)
      if(i===-1)g.laurels.push(rails[index])
      else g.laurels[i]=rails[index]
      g.restock.delete(index)
    }
  }
  function useLaurels(g,requests){
    // Resolve after every runner moves. A roll protects immediately, a
    // cart is home base and simultaneous grabs favour the nearer runner.
    const bids=[]
    for(const r of requests){
      const t=laurelTarget(g,r)
      if(t?.ready)bids.push({r,t})
    }
    bids.sort((a,b)=>(b.t.kind==='bank')-(a.t.kind==='bank')||
      a.t.distance-b.t.distance||b.r.place-a.r.place)
    for(const {r,t} of bids){
      const w=r.walk
      if(t.kind==='bank'){
        bank(g,r)
        continue
      }
      if(t.kind==='steal'){
        const donor=g.racers[t.id].walk
        if(!donor.laurel)continue
        w.source=donor.source
        donor.laurel=false
        donor.guard=0
        w.guard=1.7
      }else{
        const i=g.laurels.findIndex(l=>l.index===t.index)
        if(i===-1)continue
        g.laurels.splice(i,1)
        g.restock.delete(t.index)
        w.source=t.index
        w.guard=.6
      }
      w.laurel=true
      footEvent(g,t.kind,r,1,t.id)
    }
  }
  function retire(g,r) {
    drop(g,r)
    r.runaway=false
    r.out=r.retired=true
    r.walk=null
    r.stopping=r.startRun=r.broken=false
    r.place=teams.length-g.retired++
    r.wreckTime=g.time
    r.speed=r.vx=r.push=r.bash=0
    emit(g,'retire',r)
  }
  function board(g,r) {
    bank(g,r)
    r.walk=null
    r.startRun=false
    r.brain.target=r.x
    emit(g,'enter',r)
  }
  function exit(g,r) {
    // Step down facing the nearer rail if there's room to clear the horses.
    const side=(sign(r.x)||1)*(abs(r.x)<FOOT_LIMIT-2.4 ? 1 : -1)
    const options=[side*2.05,-side*2.05,0]
    for(const offset of options) {
      const x=r.x+offset
      const w=runner(r.s-ds(r.s,x,offset ? .64 : 1.52),x)
      if(abs(x)>FOOT_LIMIT||blocked(g,w))continue
      r.walk=w
      break
    }
    if(!r.walk)r.walk=runner(r.s,r.x+side*2.05)
    r.speed=r.vx=r.bash=r.push=0
    r.stopping=false
    footEvent(g,'exit',r)
    if(r.human)inviteRival(g,r)
  }
  function reserve(g,r) {
    // Rejoin at the exact progress of the lost axle. Prefer a clear bay by
    // the outside wall; choose the clearest gap if a pile-up spans the road.
    let best=-Infinity, bay=11.5
    for(let x=11.5;x>=-11.5;x-=.5) {
      const p={s:r.s,x}
      let space=1
      for(const w of g.wrecks) {
        const d=walkDistance(p,w)
        space=min(space,max(abs(w.x-x)-3.8,d-5.9,-1.6-d))
      }
      for(const b of g.racers) {
        if(b===r||!active(b)||b.broken)continue
        const d=walkDistance(p,b)
        space=min(space,max(abs(b.x-x)-4.1,d-5.4,-5.4-d-b.speed*.33))
      }
      if(space>best){bay=x;best=space}
      if(space>=0)break
    }
    r.x=bay
    r.walk=null
    r.broken=false
    r.horses=15;r.wheels=3;r.runaway=false
    r.spares--
    r.hp=75
    r.stamina=80
    r.winded=false
    r.stun=r.cooldown=r.revenge=r.wallLock=0
    r.rival=null
    r.brain.target=r.x
    // A wall of debris must not destroy the replacement on its spawn tick.
    if(best<0)for(const w of g.wrecks)if(abs(walkDistance(r,w))<6)
      g.debrisContacts[(w.key-1)*teams.length+r.id]=g.time+1.5
    emit(g,'reserve',r)
  }

  // An abandoned team stays tangible, even to its own driver. A cart has
  // narrower wheels behind the four horses, leaving room to board beside it.
  function blocked(g,w) {
    for(const r of g.racers) {
      if(!active(r)||r.broken||r.speed>2||abs(w.x-r.x)>2.2)continue
      const d=walkDistance(r,w)
      if(d> -1.04&&d<5.26&&abs(w.x-r.x)<(d<1.5?1.66:2.2))return true
    }
    for(const b of g.wrecks)
      if(abs(b.x-w.x)<1.72&&abs(walkDistance(w,b))<1.25)return true
    return false
  }
  function walk(g,r,u,dt) {
    const w=r.walk
    const a=u.action
    w.cooldown=max(0,w.cooldown-dt)
    w.guard=max(0,w.guard-dt)
    if(w.stun>0) {
      w.stun=max(0,w.stun-dt)
      w.s+=ds(w.s,w.x,w.vy)*dt
      w.x=clamp(w.x+w.vx*dt,-FOOT_LIMIT,FOOT_LIMIT)
      w.vx*=max(0,1-dt*3.4)
      w.vy*=max(0,1-dt*3.4)
      if(!w.stun)w.vx=w.vy=0
      return
    }
    const x=clamp(u.walkX||0,-1,1), y=clamp(u.walkY||0,-1,1)
    const len=hypot(x,y)
    if(!w.roll) {
      if(a==='toggle') {
        if(canMount(r))return board(g,r)
        if(r.broken&&r.spares&&w.x>=RESERVE_X)return reserve(g,r)
      }
      if(a==='recall'&&!r.runaway&&!r.broken&&!r.startRun&&!w.recall) {
        drop(g,r)
        w.recall=1.25
        footEvent(g,'recall',r)
      }
      if(w.recall) {
        if((len>.1&&a!=='recall')||a==='roll')w.recall=0
        else {
          w.vx=w.vy=0
          w.recall=max(0,w.recall-dt)
          if(!w.recall)board(g,r)
          return
        }
      }
      if(len>.01)w.yaw=atan2(x,y)
      if(a==='roll'&&!w.cooldown&&w.stamina>=20) {
        w.roll=ROLL_TIME
        w.cooldown=1.55
        w.stamina-=20
        footEvent(g,'roll',r)
      }
    }
    if(w.roll) {
      const speed=11.8*(.65+.35*w.roll/ROLL_TIME)
      w.vx=speed*sin(w.yaw)
      w.vy=speed*cos(w.yaw)
      w.roll=max(0,w.roll-dt)
    } else {
      const sprint=len>.1&&w.stamina>0?clamp(u.push||0,0,1):0
      const pace=(4.75+3.65*sprint)/max(1,len)
      w.stamina=clamp(w.stamina+dt*(sprint ? -17*sprint : u.push&&len>.1 ? 0 : 13),0,100)
      const response=min(1,dt*16)
      w.vx+=(x*pace-w.vx)*response
      w.vy+=(y*pace-w.vy)*response
    }
    // Resolve each axis separately, so runners can skim a wheel or slide
    // along wreckage instead of sticking to it. Never trap someone who
    // wakes up under a fallen cart after a knockdown.
    const oldX=w.x,oldS=w.s,escape=blocked(g,w)
    w.x=clamp(w.x+w.vx*dt,-FOOT_LIMIT,FOOT_LIMIT)
    if(!escape&&blocked(g,w))w.x=oldX
    w.s+=ds(w.s,w.x,w.vy)*dt
    if(!escape&&blocked(g,w))w.s=oldS
    if(w.x===oldX)w.vx=0
    if(w.s===oldS)w.vy=0
    w.stride=(w.stride+hypot(w.vx,w.vy)*dt*2*PI/3)%(2*PI)
  }
  function trample(g,r) {
    const w=r.walk
    if(!w||w.stun||w.roll>.065&&w.roll<.38)return
    for(const b of g.racers) {
      if(b===r||!active(b)||b.walk&&!b.runaway||b.speed<=2||abs(w.x-b.x)>2.2)continue
      const d=walkDistance(b,w)
      if(d< -1||d>5.24||abs(w.x-b.x)>(d<1.5?1.6:2.2))continue
      const side=sign(w.x-b.x)||-sign(w.x)||1
      const force=clamp((b.speed-.35*w.vy)/19,.25,1)
      w.vx=side*(4+force*6)
      w.vy=3+force*8
      w.stun=.9
      delete w.ejected
      w.roll=w.recall=0
      w.stamina=max(0,w.stamina-16)
      b.speed*=.96
      drop(g,r)
      footEvent(g,'trample',r,force,b.id)
      return
    }
  }
  // One nearby backmarker may join a human's hunt. Once the grid has
  // cleared, only a damaged team will trade track position for repairs.
  // Repeatedly hopping in and out cannot stop the leaders or the field.
  function inviteRival(g,r){
    if(g.time<g.nextHunt)return
    let pick,nearest=32
    for(const b of g.racers){
      if(!active(b)||b.human||b.walk||b.stopping||b.brain.huntEnd||b.place<=4||
        g.time>4&&b.hp>75||g.laps*LENGTH-b.s<60)continue
      const d=hypot(walkDistance(r,b)+b.speed*b.speed/28,r.x-b.x)
      if(d<nearest){pick=b;nearest=d}
    }
    if(!pick)return
    pick.brain.huntEnd=g.time+10
    pick.stopping=true
    g.nextHunt=g.time+30
    emit(g,'stop',pick)
  }
  function hunt(g,r){
    const w=r.walk
    if(w.recall)return {}
    if(w.laurel&&canMount(r))return {action:'toggle'}
    const t=laurelTarget(g,r)
    if(!t||g.time>=r.brain.huntEnd||
        !w.laurel&&!g.racers.some(b=>b.human&&b.walk&&!b.broken&&!b.startRun)){
      return {action:canMount(r)?'toggle':'recall'}
    }
    if(t.ready)return {action:'use'}
    const dx=t.x-w.x,d=walkDistance(w,t),len=max(1,hypot(dx,d))
    let walkX=dx/len,walkY=d/len
    // Skirt parked teams and wrecks. The same time-limited return used
    // by a human gets an NPC out of an enclosed gap if it cannot escape.
    if(abs(dx)>.5&&blocked(g,{s:w.s,x:w.x+sign(dx)*.55}))walkY=-1
    else if(abs(d)>.5&&blocked(g,{s:w.s+sign(d)*.6,x:w.x}))walkX=-sign(w.x)||1
    return {walkX,walkY,push:1}
  }
  function footAI(g,r) {
    const w=r.walk
    if(w.ejected)return {action:canMount(r)?'toggle':'recall'}
    if(r.brain.huntEnd&&!r.broken)return hunt(g,r)
    if(r.startRun&&g.time<r.brain.reaction+.14)return {}
    if(canMount(r)||r.broken&&w.x>=RESERVE_X)return {action:'toggle'}
    if(r.broken) {
      // In automatic races, skirt wreckage on the way to the spare.
      return blocked(g,{s:w.s,x:w.x+.48}) ? {walkY:1,push:1} : {walkX:1,push:1}
    }
    // Leave clearance for the rear row until past their horses.
    const d=walkDistance(w,r)
    const x=abs(d)>2.7&&r.startRun&&r.s>0 ? 0 : clamp(r.x-w.x,-1,1)
    return {walkX:x,walkY:clamp(d,-1,1),push:1}
  }

  // Predict lateral clearance at a few future times. Check the path into
  // the chosen lane too, so a pass cannot jump across a neighbouring team.
  function score(r,x,ideal,traffic) {
    const dx = x-r.x
    let cost = abs(x-ideal)*.57 + abs(dx)*.16 + abs(x-r.brain.target)*.13
    for (const other of traffic) {
      const d = gap(other.s-r.s)
      const runner = other.vy!==undefined
      const wreck = !runner && (!other.brain || other.walk)
      const relative = (wreck ? 0 : ds(other.s,other.x,runner?other.vy:other.speed)) - ds(r.s,x,r.speed)
      for (let i=1; i<=4; i++) {
        const t = i*.43, z = d + relative*t
        if (z < -6 || z > 10) continue
        const travel = clamp(dx,-6*t,6*t)
        const offset = other.x + (other.vx||0)*min(.46,t)
        const space = abs(r.x + travel - offset)
        const overlap = (runner ? 2.72 : wreck ? 4.6 : 4.25) - space
        if (overlap <= 0) continue
        const risk = runner ? 1.9 : wreck ? 5 : .92 - .53*r.aggression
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
      if (rival===r || !active(rival)) continue
      if (rival.walk && abs(gap(rival.walk.s-r.s))<31)traffic.push(rival.walk)
      if (rival.broken)continue
      const d = gap(rival.s - r.s), dx = abs(rival.x - r.x)
      if (d < -14 || d > 44) continue
      traffic.push(rival)
      if (rival.walk) {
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
    for(const w of g.wrecks){
      const d=gap(w.s-r.s)
      if(d< -2||d>44)continue
      traffic.push(w)
      if(d>0&&abs(w.x-r.x)<3.65)obstacle=min(obstacle,d)
    }
    // With daylight behind them, leaders leave margin at the inner
    // wall and hold stamina in reserve. Pursuers cut in progressively.
    const protect = r.place===1 && final>LENGTH && !traffic.some(c => c.brain && !c.walk && c.s<r.s)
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

  // A blow at the yoke releases the horse on that side. An axle hit
  // tears off the struck wheel. Ordinary rubbing only affects health.
  function breakPart(g,r,dmg,zone,side){
    if(zone==='harness'&&dmg>=37){
      const order=side<0?[0,1]:[3,2]
      const horse=order.find(i=>r.horses&(1<<i))
      if(horse===undefined)return
      r.horses&=~(1<<horse)
      g.loose.push({id:r.id,horse,age:0,s:r.s+ds(r.s,r.x,3.5),x:r.x+horse-1.5,
        vx:side*3.7,speed:max(16,r.speed+4)})
      if(!r.horses){r.hp=0;return}
      emit(g,'harness',r)
    }else if(zone==='wheel'&&dmg>=38.5){
      const wheel=side<0?1:2
      if(!(r.wheels&wheel))return
      r.wheels&=~wheel
      g.loose.push({id:r.id,side,age:0,s:r.s,x:r.x+side*1.24,vx:side*4.6,
        speed:r.speed+1,z:0,rise:3.8})
      if(!r.wheels){r.hp=0;return}
      emit(g,'wheel',r)
    }
    if(!g.foot||r.walk||r.speed<6||dmg<(zone==='rider'?33:r.hp<48?39:43))return
    r.x=clamp(r.x,-LIMIT,LIMIT)
    r.walk=runner(r.s,r.x,1.4)
    Object.assign(r.walk,{ejected:true,vx:-side*6,vy:r.speed*.83})
    r.runaway=true
    r.stopping=false
    r.push=r.bash=0
    r.vx*=.32
    // Never let an unoccupied team clear the timing line.
    r.s=min(r.s,(Math.floor(r.from/LENGTH)+1)*LENGTH-1e-5)
    emit(g,'eject',r)
  }

  function looseStep(g,dt){
    for(let i=g.loose.length-1;i>=0;i--){
      const f=g.loose[i],wheel=f.horse==null
      f.age+=dt
      if(f.age>=4){g.loose.splice(i,1);continue}
      if(wheel){
        f.speed=max(0,f.speed-(f.age>1.65?16:3.7)*dt)
        f.rise-=9.81*dt
        f.z+=dt*f.rise
        if(f.z<0){f.z=0;f.rise=f.rise<-.58?-f.rise*.53:0}
      }
      f.x+=f.vx*dt
      if(abs(f.x)>FOOT_LIMIT){
        f.x=sign(f.x)*FOOT_LIMIT;f.vx*=-.56
      }
      f.vx*=1-dt*(wheel?.6:1.25)
      f.s+=ds(f.s,f.x,f.speed)*dt
    }
  }

  function coast(g,r,dt){
    r.speed=max(0,r.speed-dt*7.5)
    r.vx*=max(0,1-3*dt)
    r.x=clamp(r.x+dt*r.vx,-LIMIT,LIMIT)
    const line=(Math.floor(r.s/LENGTH)+1)*LENGTH
    if(r.s+dt*ds(r.s,r.x,r.speed)>=line-1e-5||
      g.racers.some(b=>b!==r&&active(b)&&abs(r.x-b.x)<WIDTH&&walkDistance(r,b)>0&&walkDistance(r,b)<BODY)||
      g.wrecks.some(b=>abs(r.x-b.x)<3.6&&abs(walkDistance(r,b)-2)<3.75))r.speed=0
    r.s+=dt*ds(r.s,r.x,r.speed)
    if(!r.speed){r.runaway=false;r.vx=0}
  }

  function impact(g,r,dmg,type,other,zone,side) {
    const modifier = !r.human ? 1 : g.difficulty==='easy' ? .51 : g.difficulty==='hard' ? .96 : .72
    r.hp = max(0,r.hp-dmg*modifier)
    r.stun = max(r.stun,clamp((dmg-8)*.009,0,.49))
    if (type==='hit') {
      r.rival = other
      r.revenge = g.time + GRUDGE
    }
    emit(g,type,r,dmg/44,other)
    if(r.hp>0&&dmg>=31)breakPart(g,r,dmg,zone,side)
    if (r.hp>0) return
    r.x = clamp(r.x,-LIMIT,LIMIT)
    // Credit a shove if the victim immediately hits a wall or debris.
    const killer = g.time < r.revenge-(GRUDGE-CREDIT) ? r.rival : undefined
    if (killer!=null) ++g.racers[killer].kills
    // A wreck preempts timing in this tick. If the axle was about to
    // cross the line, let the replacement complete that crossing.
    const line=(Math.floor(r.from/LENGTH)+1)*LENGTH
    if(r.spares&&r.s>=line)r.s=line-1e-5
    const wreck={s:r.s,x:r.x,id:r.id}
    if(g.foot){
      wreck.horses=r.horses;wreck.wheels=r.wheels
      wreck.key=g.wrecks.length+1
      wreck.time=g.time
    }
    g.wrecks.push(wreck)
    emit(g,'wreck',r,1,killer)
    if(g.foot)g.events[g.events.length-1].key=wreck.key
    r.stopping=false
    if(r.spares>0) {
      r.broken=true
      r.walk=runner(r.s,r.x,1.4)
      r.walk.vy=12+min(11,r.speed*.6)
      r.walk.vx=(r.id%2 ? 1 : -1)*5
    } else {
      r.wreckTime=g.time
      r.out=true
      r.place=teams.length-g.retired++
    }
    r.speed=r.vx=r.push=r.bash=0
  }
  // Outward slip grows with lateral acceleration. Taking a tight line
  // shortens the lap, but the team needs room or less speed to hold it.
  const pull = r => clamp((r.speed*r.speed/(RADIUS + r.x)-5.25)*1.65,0,11)
  // The arena and open circuits share the team's effort, recovery,
  // lunge timing and gallop. The two courses supply their own steering.
  function effort(r,dt,push,brake,bash) {
    r.stun = max(0,r.stun-dt)
    r.cooldown = max(0,r.cooldown-dt)
    r.bash = sign(r.bash)*max(0,abs(r.bash)-dt/BASH_TIME)
    const lunge = !!(!r.stopping && bash && !r.cooldown && !r.stun && r.speed>4)
    if (lunge) {
      r.bash = sign(bash)
      r.cooldown = COOLDOWN
      r.vx = r.bash*10
    }
    r.push = r.stun || brake || r.winded ? 0 : clamp(push||0,0,1)
    const recovery = r.winded ? 5 : 8 + brake*6
    r.stamina = clamp(r.stamina + (r.push ? -15*r.push : recovery)*dt,0,100)
    if (!r.stamina) r.winded = true
    if (r.stamina>=25) r.winded = false
    return lunge
  }
  const gallop = (r,ai,pace) => (16.5+(ai ? 5.25 : 6.7)*r.push)*pace - (100-r.hp)*.012
  function stride(r,dt,aim,brake,drift,drive=1) {
    const accel = r.stopping ? -14 : clamp((aim-r.speed)*1.62,-7-brake*6,4.75+2.1*r.push)
    r.speed = max(0,r.speed+dt*((accel>0?accel*drive:accel)-drift*.28-abs(r.vx)*.09))
  }
  function advance(g,r,u,dt,ai) {
    r.wallLock = max(0,r.wallLock-dt)
    const brake = r.stopping ? 1 : clamp(u.brake||0,0,1)
    if(effort(r,dt,u.push,brake,u.bash))emit(g,'bash',r)
    const steer = clamp(u.steer||0,-1,1)
    const curve = bend(r.s)
    const drift = curve ? pull(r) : 0
    const want = steer*min(7.4,r.speed*1.2) + drift - (1-abs(steer))*max(0,r.x-7)*.92
    const response = r.stun ? 2 : r.bash ? 4.2 : 7.4
    r.vx += (want-r.vx)*min(1,dt*response)
    r.x = clamp(r.x+r.vx*dt,-LIMIT,LIMIT)

    const pace = ai ? r.brain.pace*(g.difficulty==='easy' ? .93 : g.difficulty==='hard' ? 1.035 : .998) : 1
    const start = ai && g.time<r.brain.reaction
    let top = gallop(r,ai,pace)
    if(r.horses!==15)for(let i=0;i<4;i++)if(!(r.horses&(1<<i)))top*=.905
    if(r.wheels!==3){
      top*=.83
      r.vx+=(r.wheels===1?1:-1)*min(8,r.speed*.6)*dt
    }
    const safe = sqrt((RADIUS+r.x)*6.25) + 1.42 + r.push*2.8
    const aim = start || r.stopping ? 0 : (curve ? min(top,safe) : top)*(1-.71*brake)
    stride(r,dt,aim,brake,drift)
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
    impact(g,r,dmg,'wall',undefined,'wheel',side)
  }
  function debris(g,r,w,parked=false) {
    const d = gap(w.s-r.s)*arc(w,r)
    if (d < -1.35 || d > 5.65 || abs(r.x-w.x)>3.6) return
    const table=parked ? g.contacts : g.debrisContacts
    const i=parked ? max(r.id,w.id)*teams.length+min(r.id,w.id)
      : ((w.key??(w.id+1))-1)*teams.length+r.id
    if(table[i]>g.time)return
    table[i]=g.time+1.4
    const side = abs(w.x)>8.3 ? -sign(w.x) : sign(r.x-w.x) || 1
    const direct = 1-abs(r.x-w.x)/3.6
    r.vx = side*(6+direct*4)
    r.bash = 0
    const dmg = (.95+1.5*direct)*r.speed
    r.speed *= .75-direct*.34
    impact(g,r,dmg,'debris',w.id,'harness',sign(w.x-r.x)||1)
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
      const da = load * (closing*(bashA ? .4 : .78) + (bashB ? b.human ? 32 : 18 : .6))
      const db = load * (closing*(bashB ? .4 : .78) + (bashA ? a.human ? 32 : 18 : .6))
      if (bashA) { b.vx += side*BASH_KICK; a.bash=0 }
      if (bashB) { a.vx -= side*BASH_KICK; b.bash=0 }
      a.speed *= max(.56,1-da*.0055)
      b.speed *= max(.56,1-db*.0055)
      impact(g,a,da,'hit',b.id,z>1.4?'harness':'wheel',side)
      impact(g,b,db,'hit',a.id,z< -1.4?'harness':'wheel',-side)
    } else {
      const front = z>0 ? b : a, back = front===a ? b : a
      const closing = back.speed-front.speed
      back.s = max(back.from,back.s-depth/scale)
      if (closing<=0) return
      front.speed += closing*.32
      back.speed -= closing*.68
      if (closing<1.6 || g.contacts[key]>g.time) return
      g.contacts[key] = g.time+.58
      impact(g,front,closing*1.88,'hit',back.id,'rider',sign(back.x-front.x)||1)
      impact(g,back,closing*1.36,'hit',front.id,'harness',sign(front.x-back.x)||1)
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
    // Arrays are indexed by stable team ID, not by join order. A missing
    // sample neutralizes that seat instead of delegating it to an AI.
    if ((g.done && !aftermath) || !(dt>0)) return
    g.time += dt
    if(g.restock.size)restore(g)
    if(g.loose.length)looseStep(g,dt)
    let requests
    const field = g.racers
    for (const r of field) {
      if (!active(r)) continue
      const ai=!r.human||input==null
      const u=ai ? r.walk ? footAI(g,r) : drive(g,r) :
        Array.isArray(input) ? input[r.id]||{} : r===g.player ? input : {}
      if(u.disconnected||u.action==='retire'){
        retire(g,r)
        continue
      }
      r.from=r.s
      if(r.walk){
        if(r.runaway)coast(g,r,dt)
        if(u.action==='use')(requests??=[]).push(r)
        r.stamina=min(100,r.stamina+dt*8)
        if(r.stamina>=25)r.winded=false
        r.cooldown=max(0,r.cooldown-dt)
        r.stun=max(0,r.stun-dt)
        walk(g,r,u,dt)
        continue
      }
      if(g.foot&&u.action==='toggle'){
        r.stopping=!r.stopping
        emit(g,r.stopping?'stop':'cancel',r)
      }
      advance(g,r,u,dt,ai)
      wall(g,r)
      for(const w of g.wrecks){
        if(!active(r)||r.walk)break
        debris(g,r,w)
      }
    }
    for (let i=0; i<field.length; ++i) {
      const a = field[i]
      for (let j=i+1; j<field.length && active(a)&&!a.broken; ++j) {
        const b=field[j]
        if(!active(b)||b.broken)continue
        if(!a.walk&&!b.walk)contact(g,a,b)
        else if(a.walk&&!b.walk)debris(g,b,a,true)
        else if(!a.walk&&b.walk)debris(g,a,b,true)
      }
    }
    for (const r of field) {
      if (!active(r))continue
      if (r.walk) {trample(g,r);continue}
      wall(g,r)
      if (!active(r)||r.walk)continue
      classify(g,r,r.from,dt)
      if (!r.finished&&r.stopping&&r.speed<.05)exit(g,r)
    }
    if(requests)useLaurels(g,requests)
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
    g.done = !field.some(r=>r.human&&active(r))
  }
  const harness = {effort, gallop, stride, BASH_KICK}
  const api = {harness, teams, LENGTH, RADIUS, STRAIGHT, COOLDOWN, RESERVE_X, ROLL_TIME,
    walkDistance, mountDistance, canMount, laurelTarget, unpackLaurels, create, step}
  if (typeof module!=='undefined' && module.exports) module.exports = api
  else globalThis.CircusRace = api
})()
