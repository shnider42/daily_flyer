'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
// Execute the actual browser simulation scripts in delivery order. The
// circuit games must keep a single copy of each common subsystem.
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
  return {reset,simulate,Foot,TrackCrew,Kart,ChaosDrive,contactHull,footprint,overlap,canBox,hit,score,
    outsideWall,get cars(){return cars},get L(){return L},get timed(){return timed},get clock(){return clock},
    get count(){return count},get caution(){return caution}}
`)(undefined,globalThis)
const {Foot,Kart}=sim
const idle={turn:0,throttle:0}
const tracks=['spa','laguna','indy','talladega','monaco','imola','sonoma','suzuka','nord']
const dt=1/90
function grid(options={}){
  sim.reset('medium',()=>.65,{track:'indy',series:'chaos',gridSize:12,laps:3,drivers:[0,1,2,3],
    players:4,online:true,...options})
  return sim.cars.slice(-4).reverse()
}
function advance(ticks,inputs=Array(4).fill(idle)){
  for(let i=0;i<ticks;i++)sim.simulate(dt,0,0,inputs)
}
test('Chaos mounts the same chariot simulation, rig and sound modules as the arena',()=>{
  const arena=read('chariot.html')
  for(const file of ['chariot/race.js','chariot/teams.js','chariot/audio.js']){
    assert.ok(arena.includes(file+'?'))
    assert.equal(scripts.filter(n=>n===file).length,1)
  }
  assert.equal(new Set(scripts).size,scripts.length)
})
test('every circuit shares the grid, lights, vehicle footprints and finishing order',()=>{
  for(const track of tracks){
    const drivers=grid({track,mode:'hotlap'})
    assert.equal(sim.timed,null)
    assert.equal(sim.cars.length,12)
    const start=drivers.map(c=>c.s)
    const inputs=drivers.map(()=>({turn:0,throttle:1,boost:true}))
    advance(360,inputs)
    assert.deepEqual(drivers.map(c=>c.s),start)
    advance(360,inputs)
    assert.ok(sim.clock>1&&sim.count<0)
    assert.deepEqual(drivers.map(c=>c.kind),['formula','stock','chariot','pod'])
    assert.deepEqual(drivers.map(c=>sim.canBox(c)),[true,true,false,false])
    assert.deepEqual(drivers.map(c=>sim.contactHull(c).width),[1.43,1.17,1.95,1.68])
    for(const c of sim.cars){
      assert.ok([c.s,c.t,c.u,c.v,c.yaw].every(Number.isFinite),track+' '+c.kind)
      if(c.human)assert.ok(c.v>0)
    }
    assert.equal(sim.caution,null)
    for(const [i,c] of drivers.reverse().entries()){
      c.s=3*sim.L;c.completed=2
      sim.score(c)
      assert.equal(c.place,i+1)
    }
  }
})
test('all four players can start beside wide machines without intersecting parked teams',()=>{
  for(const track of tracks)for(const id of [2,3]){
    const drivers=grid({track,footStart:true,drivers:Array(4).fill(id)})
    for(const c of drivers){
      assert.ok(c.walk&&!c.walk.hit)
      assert.ok(Foot.canEnter(c))
      assert.equal(Foot.contact(c.walk.s,c.walk.t,sim.cars),null)
      for(const b of drivers)if(b!==c){
        const x=sim.footprint(c),y=sim.footprint(b)
        assert.ok(sim.overlap(x,y,y.p.x-x.p.x,y.p.y-x.p.y).depth<0)
      }
    }
  }
})
test('a four-way race keeps the existing on-foot actions, kart, Comet and outside-wall flight',()=>{
  const [car,stock,team,pod]=grid({footStart:true})
  const input=[{...idle,action:'kart',actionSeq:1},{...idle,action:'comet',actionSeq:1},
    {...idle,action:'jump',actionSeq:1,walkX:1},{...idle,action:'rocket',actionSeq:1}]
  Object.assign(team.walk,{s:450,t:Foot.wall(450,1)-1})
  Object.assign(pod.walk,{s:710,t:0})
  advance(1,input)
  assert.ok(car.walk.kart&&car.kart&&!car.kart.comet)
  assert.ok(stock.walk.kart&&stock.kart.comet)
  assert.ok(pod.rockets?.wait>0&&team.walk.jump)
  assert.equal(Kart.field(sim.cars).length,14)
  advance(208,input)
  assert.ok(team.walk.gust&&!team.d.out)
  advance(285)
  assert.ok(!team.walk.gust&&team.walk.shield&&!team.walk.hit)
})
test('racing as a stock car does not give a mixed grid a rolling start or full-course yellows',()=>{
  const [driver]=grid({drivers:[1,1,1,1]})
  assert.ok(driver.stock)
  const start=driver.s
  advance(370)
  assert.equal(driver.s,start)
  assert.equal(driver.v,0)
  advance(300)
  assert.ok(sim.cars.filter(c=>!c.human&&c.stock).every(c=>Number.isFinite(c.tow)))
  assert.equal(sim.caution,null)
})
test('a wrecked team can lose the cart without igniting a nonexistent engine',()=>{
  const team=grid({drivers:[2,3,2,3]})[0]
  team.d.random=()=>0
  team.d.level='hardcore'
  team.v=49
  sim.hit(team,'rear',1,1,84,0,1,-1)
  assert.ok(team.d.out)
  assert.equal(team.d.fire,false)
  assert.equal(team.d.blast,false)
  assert.equal(team.d.leak,0)
})
