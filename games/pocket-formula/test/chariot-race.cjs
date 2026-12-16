'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {create,step,LENGTH,STRAIGHT,COOLDOWN,teams} = require('../public/chariot/race.js')
const dt = 1/90
function practice(n=1,options={}) {
  const g = create({seed:42,...options})
  for (const r of g.racers) {
    r.out = r.id>=n
    r.s = 44
    r.x = r.id*4.8
    r.speed = 16
    r.brain.at = Infinity
    r.brain.target = r.x
  }
  g.retired = 8-n
  return g
}
function run(g,n,input={}) {
  for (let i=0; i<n && !g.done; ++i) step(g,input,dt)
}
function events(g,type,id=0) {
  return g.events.filter(e => e.type===type && e.id===id)
}

test('eight distinct teams always give the selected team the same grid slot', () => {
  assert.equal(new Set(teams.map(t=>t.name)).size,8)
  assert.equal(new Set(teams.map(t=>t.color)).size,8)
  for (let team=0; team<8; ++team) {
    const g = create({team,seed:team})
    assert.equal(g.player,g.racers[team])
    assert.equal(g.player.s,0)
    assert.ok(Math.abs(g.player.x + 2.7)<.001)
    assert.equal(new Set(g.racers.map(r=>[r.s,r.x].join())).size,8)
  }
})
test('a seed reproduces AI actions, damage, motion and classifications', () => {
  function replay(seed) {
    const g = create({seed})
    run(g,90*40,null)
    return g
  }
  const a = replay(27)
  assert.deepEqual(replay(27),a)
  assert.notDeepEqual(replay(28).events,a.events)
})
test('free gallop, surge, exhaustion and braking have different costs', () => {
  const a = practice(), b = practice(), p = b.player
  run(a,180)
  run(b,180,{push:1})
  assert.ok(p.s > a.player.s+6)
  assert.ok(p.stamina < a.player.stamina)
  const before = p.stamina
  run(b,45,{push:1,brake:1})
  assert.equal(p.push,0)
  assert.ok(p.speed<18 && p.stamina>before)
  p.stamina=.1
  run(b,2,{push:1})
  assert.ok(p.winded)
  assert.equal(p.push,0)
  run(b,90*6)
  assert.ok(!p.winded && p.stamina>=25)
})
test('inside lane shortens each arc, excessive entry speed pulls outward', () => {
  const a=practice(), b=practice(), c=practice()
  for (const g of [a,b,c]) {
    g.player.s=STRAIGHT+2
    g.player.speed=12
    g.player.x=-7
  }
  b.player.x=7
  c.player.speed=21
  run(a,45)
  run(b,45)
  run(c,45,{push:1})
  assert.ok(a.player.s > b.player.s+2)
  assert.ok(c.player.x > a.player.x+2)
})
test('opposite bashes cause knockback, cooldown and a single credited wreck', () => {
  for (const side of [-1,1]) {
    const g=practice(2), rival=g.racers[1]
    rival.brain.target=rival.x=side*4.6
    rival.hp=30
    run(g,1,{bash:side})
    assert.equal(g.player.cooldown,COOLDOWN)
    assert.ok(g.player.vx*side>0)
    run(g,35,{bash:side})
    assert.equal(events(g,'bash').length,1)
    assert.equal(events(g,'wreck',1).length,1)
    assert.equal(events(g,'wreck',1)[0].other,0)
    assert.equal(g.player.kills,1)
    assert.ok(rival.out && !g.done)
    assert.deepEqual(g.wrecks,[{s:rival.s,x:rival.x,id:1}])
    run(g,200)
    assert.equal(g.player.cooldown,0)
    assert.equal(g.player.kills,1)
  }
})
test('a shove into the wall pays the aggressor and leaves a persistent hazard', () => {
  const g=practice(2), rival=g.racers[1]
  g.player.x=7.35
  rival.brain.target=rival.x=11.45
  rival.hp=54
  run(g,45,{bash:1})
  assert.ok(events(g,'wall',1).length)
  assert.equal(events(g,'wreck',1)[0].other,0)
  assert.equal(g.player.kills,1)
  const w=g.wrecks[0]
  Object.assign(g.player,{s:w.s+LENGTH-6,x:w.x,speed:18,vx:0,hp:100})
  run(g,17)
  assert.equal(events(g,'debris').length,1)
  assert.equal(events(g,'debris')[0].other,1)
  assert.ok(g.player.hp<85)
  assert.equal(g.wrecks.length,1)
})
test('a wreck just beyond the lap seam can eliminate the player before crossing', () => {
  const g=practice()
  g.wrecks.push({s:1,x:0,id:3})
  Object.assign(g.player,{s:LENGTH-3,hp:5})
  run(g,1)
  assert.ok(g.done && g.player.out && !g.player.finished)
  assert.equal(events(g,'lap').length,0)
  assert.equal(events(g,'wreck')[0].other,undefined)
  const end=g.time
  run(g,1)
  assert.equal(g.time,end)
})
test('rear contact across a lap seam reacts to closing speed, without reversing progress', () => {
  const g=practice(2), a=g.player, b=g.racers[1]
  Object.assign(a,{s:LENGTH-3.6,speed:19})
  Object.assign(b,{s:1.4,speed:9,x:0})
  const from=a.s
  run(g,1)
  assert.ok(a.s>=from && a.speed<17 && b.speed>11)
  assert.equal(events(g,'hit').length,1)
  assert.equal(events(g,'hit',1).length,1)
})
test('braking at the wall limits damage and holding the rail does not score hits every tick', () => {
  const g=practice(), slow=practice()
  for (const x of [g,slow]) Object.assign(x.player,{x:-11.99,vx:-6})
  slow.player.speed=5
  run(g,36,{steer:-1})
  run(slow,1,{steer:-1,brake:1})
  assert.ok(g.player.hp<slow.player.hp)
  assert.equal(events(g,'wall').length,1)
  assert.ok(g.player.x>=-12)
})
test('AI chooses a clear line past a wreck when given room', () => {
  const g=practice()
  g.player.brain.at=0
  const w=g.racers[2]
  w.s=g.player.s+31
  w.x=0
  g.wrecks.push({s:w.s,x:w.x,id:w.id})
  for (let i=0; i<270 && g.player.s<w.s+4; ++i) step(g,null,dt)
  assert.ok(g.player.s>w.s)
  assert.equal(events(g,'debris').length,0)
})
test('photo finishes use fractional crossing times, including two in the same step', () => {
  const g=practice(2,{laps:1})
  g.time=31
  g.player.s=LENGTH-.12
  g.racers[1].s=LENGTH-.04
  step(g,{},dt)
  assert.ok(g.done && g.player.finished && g.racers[1].finished)
  assert.equal(g.player.place,2)
  assert.ok(g.racers[1].finishTime<g.player.finishTime && g.player.finishTime<g.time)
  assert.equal(g.player.bestLap,g.player.finishTime)
  assert.equal(events(g,'finish').length,1)
})
test('seeded fields complete all race lengths, retire once and rank without ties', () => {
  const tactics = new Set()
  let finished=0, out=0
  for (const laps of [1,3,7]) {
    for (const difficulty of ['easy','normal','hard']) {
      for (const seed of [42,67,911]) {
        const g=create({team:seed%8,seed,laps,difficulty})
        run(g,laps*90*48,null)
        assert.ok(g.done)
        assert.equal(g.wrecks.length,g.racers.filter(r=>r.out).length)
        assert.equal(new Set(g.wrecks.map(w=>w.id)).size,g.wrecks.length)
        assert.equal(new Set(g.racers.map(r=>r.place)).size,8)
        for (const r of g.racers) {
          assert.ok(r.hp>=0 && r.hp<=100 && r.stamina>=0 && r.stamina<=100)
          assert.ok(r.speed>=0 && r.s>=0 && Math.abs(r.x)<=12)
          assert.ok(!(r.finished && r.out))
        }
        for (const e of g.events) {
          assert.ok(e.power>=0 && e.power<=1)
          tactics.add(e.type)
        }
        if (g.player.finished) {
          ++finished
          assert.equal(events(g,'lap',g.player.id).length,laps-1)
          assert.ok(g.player.bestLap<=g.player.lastLap)
        } else ++out
      }
    }
  }
  for (const name of ['bash','hit','wreck','debris','lap','finish']) assert.ok(tactics.has(name))
  assert.ok(finished && out)
})

test('playing out the crash lets the pack pass without moving or reclassifying the player',()=>{
  const g=practice(2)
  Object.assign(g.player,{hp:1,x:-11.99,vx:-7})
  run(g,1)
  assert.ok(g.done&&g.player.out)
  const {s,x,place,wreckTime}=g.player, rivalS=g.racers[1].s
  for(let i=0;i<90;i++)step(g,{},dt,true)
  assert.ok(g.racers[1].s>rivalS+10)
  assert.deepEqual([g.player.s,g.player.x,g.player.place,g.player.wreckTime],[s,x,place,wreckTime])
  assert.equal(g.wrecks.length,1)
})
