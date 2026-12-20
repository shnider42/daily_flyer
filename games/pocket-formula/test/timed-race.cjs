'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(file=>readFileSync(join(__dirname,'../public',file+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,point,angle,steeringRate,at,canBox,litPairs,Roster,
    get timed(){return timed},get L(){return L},get cars(){return cars},get me(){return me},
    get count(){return count},get clock(){return clock},get caution(){return caution},
    skip(seconds){clock+=seconds}}
`)()
const dt=1/90
const tracks=['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']

// As in endurance.cjs, this test driver follows the centre line with ordinary
// steering, throttle and brake inputs. No shortcuts for the flying start.
function steer(c){
  const p=sim.point(c.s,c.t),target=sim.point(c.s+Math.max(6,c.v*.36))
  const dx=target.x-p.x,dy=target.y-p.y
  const angle=sim.angle(Math.atan2(dy,dx)-p.a-c.yaw)
  const rate=2*Math.sin(angle)*c.v/Math.hypot(dx,dy)
  const desired=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
  return Math.sign(rate)*(Math.sqrt(.55**2+4*.45*desired)-.55)/.9
}
for(const track of tracks)test(track+' supports all three solo formats in both series',()=>{
  for(const mode of ['hotlap','trial','sprint'])for(const series of ['formula','stock']){
    sim.reset('hardcore',()=>.6,{track,mode,series,drivers:[2],laps:10,compounds:['soft']})
    const c=sim.me,t=sim.timed,stock=series==='stock',flying=mode==='hotlap'
    assert.equal(sim.cars.length,1)
    assert.equal(c.number,(stock?sim.Roster.stockEntries:sim.Roster.entries)[2].number)
    assert.equal(!!c.stock,stock)
    assert.equal(c.compound,'medium')
    assert.equal(c.d.level,'medium')
    assert.equal(sim.canBox(c),false)
    assert.equal(c.s<0,flying)
    assert.equal(c.v>0,flying)
    const start=c.s,lights=new Set()
    while(sim.count>dt){
      lights.add(sim.litPairs())
      sim.simulate(dt,1,1)
      assert.equal(sim.clock,0)
      assert.equal(c.s,start)
      assert.equal(t.started,false)
    }
    assert.equal(lights.size,6)
    let turn=0,gas=0,finish
    for(let n=0;n<200000&&!t.result;n++){
      if(n%4===0){
        turn=steer(c)
        gas=c.v>sim.at(c.s).safe*.94?-1:1
      }
      finish=sim.simulate(dt,turn,gas)
    }
    assert.equal(t.result?.valid,true,series+' '+mode)
    assert.equal(c.completed,mode==='trial'?3:1)
    assert.equal(c.finished,!flying)
    assert.equal(finish,flying?undefined:'done')
    assert.equal(t.result.splits.length,c.completed*3)
    assert.ok(t.result.splits.every((ms,i,list)=>Number.isInteger(ms)&&ms>(list[i-1]||0)))
    assert.equal(t.result.ms,t.result.splits.at(-1))
    assert.equal(t.last.ms,Math.round(c.lastLap*1000))
    assert.ok(c.bestLap>0&&c.bestLap<=c.lastLap)
    assert.equal(c.stops,0)
    if(flying){
      assert.equal(t.splits.length,0)
      assert.equal(t.start,t.lapStart)
      assert.equal(t.result.ms,t.last.ms)
      assert.ok(t.start-c.lastLap>1,'flying lap excludes its approach')
      assert.deepEqual(c.wear,[0,0,0,0])
    }else{
      assert.equal(t.start,0)
      assert.equal(t.result.ms,Math.round(c.finishTime*1000))
      assert.ok(c.finishTime<sim.clock&&sim.clock-c.finishTime<dt)
    }
  }
})

function launch(mode,track='indy',series='stock'){
  sim.reset('basic',Math.random,{mode,track,series})
  while(!sim.timed.started)sim.simulate(dt,0,1)
  return sim.timed
}
// Jump only the middle of each sector, crossing the line during a real tick.
function cross(index,t=0){
  sim.skip(30)
  Object.assign(sim.me,{s:index*sim.L/3-.2,t,u:0,yaw:0,v:45})
  sim.simulate(dt,0,0)
}
test('every timed Rally format fixes Rally tires, including the lap refresh',()=>{
  for(const mode of ['hotlap','trial','sprint']){
    sim.reset('medium',()=>.6,{mode,series:'rally',track:'forest',compounds:['soft']})
    assert.equal(sim.me.compound,'rally')
    while(!sim.timed.started)sim.simulate(dt,0,1)
    assert.equal(sim.me.compound,'rally')
    sim.me.wear.fill(.45)
    for(let i=1;i<=3;i++)cross(i)
    assert.equal(sim.me.compound,'rally')
    if(mode!=='sprint')assert.deepEqual(sim.me.wear,[0,0,0,0])
  }
})
test('a dirty flying lap gets no best, then the next clean lap scores with a fresh car',()=>{
  const t=launch('hotlap')
  sim.me.t=7.1
  sim.simulate(dt,0,1)
  assert.equal(t.dirty,'Wall contact')
  sim.me.d.body=.6
  for(let i=1;i<=3;i++)cross(i)
  const first=t.result
  assert.equal(first.valid,false)
  assert.equal(first.reason,'Wall contact')
  assert.equal(sim.me.bestLap,0)
  assert.equal(t.dirty,'')
  assert.equal(sim.me.d.body,0)
  // Recrossing the line after going backwards must not restart the timer.
  const start=t.start
  cross(3)
  assert.equal(t.start,start)
  assert.equal(t.result,first)
  for(let i=4;i<=6;i++)cross(i)
  assert.notEqual(t.result,first)
  assert.equal(t.result.valid,true)
  assert.equal(t.result.splits.length,3)
  assert.equal(t.result.ms,Math.round(sim.me.bestLap*1000))
  assert.equal(sim.me.completed,2)
})
test('outside the line at Talladega invalidates both adjacent flying laps',()=>{
  const t=launch('hotlap','talladega')
  cross(1);cross(2);cross(3,-8)
  assert.equal(t.result.valid,false)
  assert.equal(t.dirty,'Track limits')
  cross(4);cross(5);cross(6)
  assert.equal(t.result.valid,false)
  assert.equal(t.dirty,'')
})
test('a single excursion spoils a three-lap total, even when lap three is clean',()=>{
  const t=launch('trial','spa','formula')
  cross(1)
  assert.equal(t.splits.length,1)
  cross(2,9)
  assert.equal(t.dirty,'Track limits')
  for(let i=3;i<=8;i++){
    cross(i)
    assert.equal(t.result,null)
  }
  cross(9)
  assert.equal(t.last.valid,true)
  assert.equal(t.result.valid,false)
  assert.equal(t.result.reason,'Track limits')
  assert.equal(t.result.splits.length,9)
  assert.equal(sim.me.finished,true)
})
test('solo attempts cannot use foot actions, safety cars or multiplayer rooms',()=>{
  launch('sprint')
  sim.me.engineOff=true
  for(let n=0;n<400;n++)sim.simulate(dt,0,0,null,{action:'exit',actionSeq:1})
  assert.equal(sim.me.walk,null)
  assert.equal(sim.caution,null)
  assert.equal(sim.timed.result,null)
  sim.reset('basic',Math.random,{mode:'trial',online:true,series:'stock'})
  assert.equal(sim.timed,null)
  assert.equal(sim.cars.length,33)
  assert.equal(sim.me.d.level,'basic')
  sim.reset('hardcore',Math.random,{mode:'race',series:'formula',gridSize:6,laps:3})
  assert.equal(sim.timed,null)
  assert.equal(sim.cars.length,6)
  assert.equal(sim.canBox(sim.me),true)
})
