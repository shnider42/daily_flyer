'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {Roster,onlineRace,green(){count=0},get cars(){return cars},
    get L(){return L},get touching(){return contacts.size}}
`)()
const R=sim.Roster
const idle={turn:0,throttle:0}

for(const series of ['formula','stock']){
  const stock=series==='stock',sizes=stock?[33]:[6,12,22]
  const pool=stock?R.stockEntries:R.entries,custom=stock?R.stockHome:R.home
  test(series+' assigns duplicate choices in join order, even when all four request the same car',()=>{
    for(const gridSize of sizes)for(const id of [null,...pool.keys()]){
      for(const choices of [[id,id,id,id],[null,null,id,id],[id,id,null,null],[id,null,0,1]]){
        const seats=[]
        for(const [slot,request] of choices.entries()){
          const grid=R.grid(choices.slice(0,slot+1),gridSize,'indy',series)
          assert.equal(grid.length,gridSize)
          assert.equal(new Set(grid.map(c=>c.number)).size,gridSize)
          for(const [i,car] of seats.entries())assert.equal(grid.at(-1-i),car)
          const picked=grid.at(-1-slot),desired=pool[request]||custom
          if(!seats.includes(desired))assert.equal(picked,desired)
          else if(request!==null&&!seats.includes(pool[request^1]))assert.equal(picked,pool[request^1])
          seats.push(picked)
        }
      }
    }
  })

  test(series+' keeps the race open until the last human crosses and preserves earlier places',()=>{
    for(const players of [3,4]){
      const race=sim.onlineRace({track:'indy',series,players,gridSize:sizes[0],level:'medium',
        drivers:Array(players).fill(null)})
      sim.green()
      const drivers=sim.cars.filter(c=>c.human).reverse()
      const inputs=drivers.map(()=>idle)
      assert.equal(drivers.length,players)
      for(const [slot,c] of drivers.entries()){
        assert.equal(c.slot,slot)
        Object.assign(c,{s:sim.L-.1,t:0,v:40})
        race.step(1/90,inputs)
        assert.equal(c.place,slot+1)
        assert.equal(race.ended(),slot===players-1)
        inputs[slot]={...idle,disconnected:true}
      }
      const finish=race.snapshot().cars.slice(-players).reverse()
      for(const [i,c] of finish.entries()){
        assert.equal(c.place,i+1)
        assert.ok(c.finished&&c.finishTime>0&&!c.d.out)
      }
    }
  })

  test(series+' stages four runners beside separate parked cars on every circuit',()=>{
    for(const gridSize of sizes)for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      const race=sim.onlineRace({track,series,gridSize,players:4,level:'medium',footStart:true})
      race.step(1/90,[idle,idle,idle,idle])
      const runners=sim.cars.filter(c=>c.walk)
      assert.equal(runners.length,4)
      assert.equal(sim.touching,0,track)
      assert.ok(runners.every(c=>c.engineOff&&!c.walk.hit&&c.walk.post))
      assert.equal(new Set(runners.map(c=>[c.walk.s,c.walk.t].join())).size,4)
    }
  })
}
