const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
return {reset,simulate,collide,contactHull,Speedway,Damage,Roster,
  get cars(){return cars},get me(){return me},get clock(){return clock},
  get count(){return count},get flag(){return caution},get L(){return L},
  green(){count=-2;clock=12}}`)()
const dt=1/90
function grid(online=false){
  sim.reset('hardcore',()=>.62,{track:'talladega',online})
}
function pair(){
  grid(true)
  sim.green()
  for(const c of sim.cars)c.finished=!c.human
  const [a,b]=sim.cars.slice(-2)
  Object.assign(a,{s:300,t:0,v:78})
  Object.assign(b,{s:308,t:0,v:78})
  return [a,b]
}

test('Two abreast at pace before green, with a moving field and a stopped clock',()=>{
  grid()
  const positions=sim.cars.map(c=>[c.s,c.t])
  assert.equal(sim.cars.length,33)
  assert.equal(sim.count,4)
  assert.equal(new Set(positions.map(p=>p[1])).size,2)
  for(let i=0;i<180;i++)sim.simulate(dt,-1,-1)
  assert.equal(sim.clock,0)
  for(const c of sim.cars){
    assert.equal(c.t,positions[c.id][1])
    assert.ok(Math.abs(c.s-positions[c.id][0]-96)<.01)
    assert.equal(c.completed,0)
    assert.equal(c.v,48)
  }
  for(let i=0;i<192;i++)sim.simulate(dt,1,1)
  assert.ok(sim.me.v>48&&sim.me.steer>0&&sim.clock>0)
  sim.reset('medium',()=>.62,{track:'spa',gridSize:33})
  assert.equal(sim.cars.length,22)
  assert.ok(sim.cars.every(c=>!c.stock&&c.v===0))
})

test('Holding accelerate at the rolling start gives the back row room to launch cleanly',()=>{
  grid()
  const partner=sim.cars[30]
  for(let tick=0;tick<9*90;tick++){
    sim.simulate(dt,0,1)
    assert.ok(partner.s-sim.me.s>5.2)
  }
  assert.ok(sim.me.v>70&&sim.me.tow>=80)
  assert.deepEqual(sim.Damage.report(sim.me),[])
  assert.equal(sim.flag,null)
})

test('Slipstream, tandem and side draft follow alignment and work across the lap seam',()=>{
  const [a,b]=pair(),speedway=sim.Speedway
  speedway.prepare(dt)
  const drag=speedway.resistance(a)
  assert.ok(a.tow>=90&&b.pushed&&a.suction>b.suction)
  b.s-=sim.L
  speedway.prepare(dt)
  assert.equal(speedway.resistance(a),drag)
  b.t=4.6
  speedway.prepare(dt)
  assert.equal(a.tow,0)
  assert.ok(!b.pushed&&speedway.resistance(a)>drag)
  const solo=speedway.resistance(b)
  Object.assign(b,{s:302,t:2.55})
  speedway.prepare(dt)
  assert.ok(speedway.resistance(b)>solo)
  b.pit={phase:'service'}
  speedway.prepare(dt)
  assert.equal(speedway.resistance(a),solo)
})

test('Straight bump drafting shares speed without damage, off-center bumps loosen the rear',()=>{
  let [a,b]=pair()
  Object.assign(b,{s:305.12,v:75})
  sim.collide()
  assert.ok(a.v<78&&b.v>75&&!a.skating&&!b.skating)
  assert.ok(b.s-a.s>=5.19)
  assert.deepEqual(sim.Damage.report(b),[])
  assert.deepEqual(sim.Damage.report(a),[])
  ;[a,b]=pair()
  Object.assign(b,{s:305.12,v:74,t:1.7})
  sim.collide()
  assert.ok(Math.abs(b.skating.rate)>Math.abs(a.skating.rate))
})

test('A square head-on destroys both stock cars and leaves solid, shorter hulls',()=>{
  const [a,b]=pair()
  Object.assign(b,{s:304.7,yaw:Math.PI})
  sim.collide()
  for(const car of [a,b]){
    assert.ok(car.d.out&&car.d.broken&1)
    const hull=sim.contactHull(car)
    assert.ok(hull.length<2.6&&hull.length>1&&hull.width>.9)
    assert.doesNotMatch(sim.Damage.report(car).join(' '),/wing|sidepod/i)
  }
})

test('Caution disables drafting and limits speed, then restarts once per incident',()=>{
  const [a,b]=pair()
  b.d.out='Accident'
  b.v=0;b.s=1050
  sim.simulate(dt,0,1)
  assert.equal(sim.flag.phase,'yellow')
  assert.equal(a.tow,0)
  assert.ok(a.v<78)
  for(let i=0;i<9.2/dt;i++)sim.Speedway.prepare(dt)
  assert.equal(sim.flag.phase,'restart')
  for(let i=0;i<3/dt;i++)sim.Speedway.prepare(dt)
  assert.equal(sim.flag.phase,'green')
  for(let i=0;i<10/dt;i++)sim.Speedway.prepare(dt)
  assert.equal(sim.flag,null)
  a.skating={along:50};a.yaw=1.2
  sim.Speedway.prepare(dt)
  assert.equal(sim.flag.phase,'yellow')
  grid()
  assert.equal(sim.flag,null)
})

test('A clean 33-car field reaches three lanes, drafts and finishes in 33 distinct places',()=>{
  grid()
  sim.me.human=false
  sim.me.style=sim.Roster.stockStyles[sim.me.number]
  let draft=false,lanes=false
  for(let tick=0;tick<90*90&&!sim.cars.every(c=>c.finished);tick++){
    sim.simulate(dt,0,0)
    if(tick%45===0){
      draft ||=sim.cars.some(c=>c.tow>50)
      lanes ||=new Set(sim.cars.map(c=>Math.round(c.t/3.8))).size>=3
    }
  }
  assert.ok(draft&&lanes)
  assert.ok(sim.cars.every(c=>c.finished&&c.place>0&&!c.d.out))
  assert.equal(new Set(sim.cars.map(c=>c.place)).size,33)
})
