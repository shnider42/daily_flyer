'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create,step,canMount,laurelTarget,LENGTH}=require('../public/chariot/race.js')
const dt=1/90,use={action:'use'},toggle={action:'toggle'}
function scene(n=2){
  const g=create({seed:7,foot:true,humans:Array.from({length:n},(_,i)=>i)})
  for(const r of g.racers){
    if(!r.human){r.out=true;g.retired++;continue}
    Object.assign(r,{s:100+r.id*45,x:0,hp:58,stamina:15})
  }
  step(g,g.racers.map(()=>toggle),dt)
  return g
}
function at(r,p,dx=0,ds=0){
  Object.assign(r.walk,{s:p.s+ds,x:p.x+dx,vx:0,vy:0})
}
function run(g,frames){
  for(let i=0;i<frames;i++)step(g,[],dt)
}
function events(g,type){
  return g.events.filter(e=>e.type===type)
}
function collect(g){
  const l=g.laurels[0]
  at(g.player,l)
  step(g,[use],dt)
  assert.ok(g.player.walk.laurel)
  assert.ok(!g.laurels.includes(l))
  return l
}

test('the nearest runner wins a shared grab and stealing respects immunity, rolls and the lap seam',()=>{
  const g=scene(3),[a,b,c]=g.racers
  at(a,g.laurels[0],1.6)
  at(b,g.laurels[0],.25)
  at(c,g.laurels[0],.65)
  step(g,[use,use,use],dt)
  assert.equal(events(g,'grab').length,1)
  assert.equal(g.laurels.length,27)
  assert.ok(b.walk.laurel&&!a.walk.laurel&&!c.walk.laurel)
  assert.equal(laurelTarget(g,a).kind,'steal')
  assert.equal(laurelTarget(g,a).ready,false)
  step(g,[use,null,use],dt)
  assert.equal(events(g,'steal').length,0)
  run(g,60)
  step(g,[use,{action:'roll'},use],dt)
  assert.ok(b.walk.roll&&b.walk.laurel)
  assert.equal(events(g,'steal').length,0)
  run(g,50)
  at(a,{x:-3,s:.6})
  at(b,{x:-3,s:LENGTH-.4})
  at(c,{x:-3,s:LENGTH*2-.2})
  assert.ok(laurelTarget(g,a).ready)
  step(g,[use,null,use],dt)
  assert.equal(events(g,'steal').length,1)
  const e=events(g,'steal')[0]
  assert.equal(e.id,c.id)
  assert.equal(e.other,b.id)
  assert.ok(c.walk.laurel&&c.walk.guard>1.6&&!b.walk.laurel&&!a.walk.laurel)
  run(g,130)
  step(g,[use,use],dt)
  assert.equal(events(g,'steal').length,1)
  assert.equal(g.laurels.length,27)
})

test('returning a wreath repairs only its carrier’s own cart, caps HP and never advances the race',()=>{
  for(const action of [use,toggle]){
    const g=scene(),[a,b]=g.racers
    a.hp=action===use?58:94
    const before=a.hp,s=a.s,spares=a.spares
    const l=collect(g)
    assert.equal(laurelTarget(g,a).kind,'bank')
    at(a,b,2)
    step(g,[action],dt)
    assert.ok(a.walk.laurel&&!a.laurels&&a.hp===before&&b.hp===58)
    run(g,60)
    at(a,a,2)
    at(b,a,2.2)
    assert.ok(canMount(a)&&laurelTarget(g,a).ready)
    step(g,[action,use],dt)
    assert.equal(events(g,'steal').length,0)
    assert.equal(a.laurels,1)
    assert.equal(a.hp,Math.min(100,before+30))
    assert.equal(a.stamina,100)
    assert.equal(events(g,'bank')[0].healed,a.hp-before)
    assert.equal(a.s,s)
    assert.equal(a.spares,spares)
    assert.equal(a.bestLap,0)
    if(action===use)assert.ok(a.walk&&!a.walk.laurel)
    else assert.equal(a.walk,null)
    g.time+=29.9
    run(g,1)
    assert.ok(!g.laurels.includes(l))
    run(g,10)
    assert.equal(g.laurels.length,28)
    assert.ok(g.laurels.includes(l))
  }
})

test('recall, retirement and disconnection all leave a collectible wreath where the runner stood',()=>{
  for(const u of [{action:'recall'},{action:'retire'},{disconnected:true}]){
    const g=scene(),[a,b]=g.racers,l=collect(g)
    at(a,{x:2,s:23})
    step(g,[u],dt)
    assert.equal(a.laurels,0)
    assert.equal(events(g,'drop').length,1)
    const loose=g.laurels.find(item=>item.dropped)
    assert.deepEqual(loose,{x:2,s:23,index:l.index,dropped:true})
    at(b,loose)
    step(g,[null,use],dt)
    assert.ok(b.walk.laurel)
    assert.equal(g.laurels.length,27)
    run(g,1400)
    assert.ok(!g.laurels.includes(l))
    assert.equal(a.walk,null)
    assert.equal(a.laurels,0)
    assert.equal(g.laurels.length,27)
  }
})

test('trampling knocks the wreath loose, prevents immediate recovery and resets an abandoned drop',()=>{
  const g=scene(),[a,b]=g.racers,l=collect(g)
  at(a,{s:48,x:4})
  Object.assign(b,{s:45,x:4,speed:16,walk:null})
  step(g,[use],dt)
  assert.ok(a.walk.stun&&!a.walk.laurel)
  assert.equal(events(g,'drop').length,1)
  assert.equal(events(g,'trample').length,1)
  assert.equal(g.laurels.length,28)
  step(g,[use],dt)
  assert.ok(!a.walk.laurel&&!laurelTarget(g,a).ready)
  g.time+=15
  run(g,1)
  assert.ok(g.laurels.includes(l))
  assert.ok(!g.laurels.some(p=>p.dropped))
  assert.equal(g.laurels.length,28)
})

test('carriers cannot bypass a foot start, collect while awaiting a spare or claim a distant wreath',()=>{
  const g=create({seed:2,foot:true,footStart:true})
  const a=g.player
  at(a,g.laurels[0])
  step(g,use,dt)
  assert.equal(laurelTarget(g,a),null)
  a.startRun=false
  a.broken=true
  step(g,use,dt)
  assert.equal(laurelTarget(g,a),null)
  a.broken=false
  at(a,{s:20,x:0})
  step(g,{...use,laurels:90,x:12.9,s:8},dt)
  assert.ok(!laurelTarget(g,a).ready&&!a.walk.laurel&&!a.laurels)
  assert.equal(g.laurels.length,28)
  assert.equal(events(g,'grab').length,0)
  assert.equal(laurelTarget({...g,laurels:undefined},a),null)
})

test('a solo rival runs out, banks a real wreath and rejoins, with no repeated diversion on a second exit',()=>{
  const g=create({seed:3,foot:true})
  step(g,toggle,dt)
  run(g,550)
  const rivals=g.racers.filter(r=>r.brain.huntEnd)
  assert.equal(rivals.length,1)
  const rival=rivals[0]
  assert.equal(rival.laurels,1)
  assert.ok(!rival.walk&&rival.speed>0)
  assert.equal(events(g,'grab')[0].id,rival.id)
  assert.equal(events(g,'bank')[0].id,rival.id)
  step(g,toggle,dt)
  step(g,toggle,dt)
  assert.equal(g.racers.filter(r=>r.brain.huntEnd).length,1)
})
