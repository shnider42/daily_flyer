'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','rescue','music','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {onlineRace,green(){count=0},get cars(){return cars},
    get L(){return L},get touching(){return contacts.size}}
`)()
const idle={turn:0,throttle:0}
const tracks=['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']

for(const series of ['formula','stock']){
  const raceFor=(players,track,footStart=false)=>sim.onlineRace({players,series,track,footStart,
    level:'medium',noAI:true,gridSize:players,drivers:Array(players).fill(null)})
  test(series+' private grids start and finish with only the occupied seats',()=>{
    for(const players of [2,3,4])for(const track of ['spa','indy']){
      const race=raceFor(players,track)
      const inputs=Array(players).fill(idle)
      const drivers=sim.cars.slice().reverse()
      assert.equal(drivers.length,players)
      assert.equal(new Set(drivers.map(c=>c.number)).size,players)
      for(const [slot,c] of drivers.entries()){
        assert.ok(c.human)
        assert.equal(c.slot,slot)
      }
      assert.deepEqual(race.snapshot().cars.map(c=>c.place),drivers.map((_,i)=>i+1))
      for(let i=0;i<660;i++)race.step(1/90,inputs)
      assert.equal(sim.touching,0)
      assert.ok(drivers.every(c=>!c.d.out))
      for(const [slot,c] of drivers.entries()){
        Object.assign(c,{s:sim.L-.1,t:0,v:40})
        race.step(1/90,inputs)
        assert.equal(c.place,slot+1)
        assert.equal(race.ended(),slot===players-1)
      }
    }
  })
  test(series+' private on-foot starts leave room for all drivers and karts',()=>{
    for(const players of [2,3,4])for(const track of tracks){
      const race=raceFor(players,track,true)
      race.step(1/90,Array(players).fill({...idle,action:'kart',actionSeq:1}))
      race.step(1/90,Array(players).fill(idle))
      assert.equal(sim.cars.length,players)
      assert.ok(sim.cars.every(c=>c.engineOff&&c.walk?.kart&&!c.walk.hit),track+' '+players)
      assert.equal(sim.touching,0,track+' '+players)
      assert.equal(race.ended(),false)
    }
  })
}

test('a players-only race allows an exit after a pileup and stays open for active runners',()=>{
  const race=sim.onlineRace({series:'formula',track:'spa',players:2,level:'medium',noAI:true})
  sim.green()
  for(const c of sim.cars){c.d.out='Engine failure';c.retired=5}
  assert.equal(race.ended(),false)
  race.step(1/90,[{...idle,action:'exit',actionSeq:1},idle])
  assert.ok(sim.cars[1].walk)
  for(const c of sim.cars)c.retired=31
  assert.equal(race.ended(),false)
  race.step(1/90,[{...idle,action:'enter',actionSeq:2},idle])
  assert.equal(race.ended(),true)
})
