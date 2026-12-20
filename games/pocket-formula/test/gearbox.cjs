'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Gearbox=require('../public/gearbox.js')
const dt=1/90
const seq={transmission:'sequential'}
const manual={transmission:'clutch'}
const up={shiftSeq:1,shift:1}
const held={...manual,clutch:true}
const tick=(c,command,gas=1,grid=false)=>Gearbox.step(c,dt,command,gas,grid)
function run(c,input,ticks,gas=1,grid=false){
  let result
  for(let i=0;i<ticks;i++)result=tick(c,input,gas,grid)
  return result
}

test('original automatic physics, non-motorized entries, pods and AI get no manual assistance',()=>{
  for(const c of [{kind:'chariot'},{kind:'pod'},{kind:'kart'},{kind:'toString'},{human:false}]){
    assert.deepEqual(tick(c,{...held,...up}),{power:1,limit:Infinity,drag:0})
    assert.deepEqual(Gearbox.snapshot(c),{})
  }
  for(const kind of [undefined,'formula','stock','atv','rally','prototype','bike']){
    const c={v:0,kind}
    assert.ok(Gearbox.supports(kind))
    assert.equal(Gearbox.mode(kind,'clutch'),'clutch')
    assert.equal(Gearbox.mode(kind,'sequential'),'sequential')
    assert.equal(Gearbox.mode(kind,'unknown'),'auto')
    assert.deepEqual(tick(c,{}),{power:1,limit:Infinity,drag:0})
    tick(c,manual)
    assert.equal(c.trans.gears,Gearbox.ratios(kind).length)
    tick(c,{transmission:'auto'})
    assert.equal(c.trans,undefined)
  }
})

test('one ratio per distinct shift, redline cut, automatic blip and downshift protection',()=>{
  const c={v:0}
  tick(c,seq)
  c.v=28
  assert.equal(tick(c,seq).power,0)
  assert.equal(c.trans.message,'Limiter')
  assert.equal(tick(c,{...seq,...up}).power,0)
  run(c,{...seq,...up},30)
  assert.equal(c.trans.gear,2)
  c.v=32
  tick(c,{...seq,shiftSeq:7,shift:-1})
  assert.equal(c.trans.gear,2)
  assert.match(c.trans.message,/Overrev/)
  c.v=18
  run(c,{...seq,shiftSeq:7,shift:-1},20)
  assert.equal(c.trans.gear,2)
  tick(c,{...seq,shiftSeq:8,shift:-1})
  assert.equal(c.trans.gear,1)
  assert.equal(c.trans.message,'Auto blip')
  assert.ok(tick(c,seq,0).drag>0)
  for(const shiftSeq of [8,7,-1,Infinity,NaN,10.2]){
    run(c,{...seq,shiftSeq,shift:1},15)
    assert.equal(c.trans.gear,1)
  }
  assert.equal(Gearbox.snapshot(c).trans.seq,8)
})

test('clutch separates engine and wheels, grid preload rewards the bite point',()=>{
  function launch(frames){
    const c={v:0}
    const coast=run(c,{...held,...up},frames,1,true)
    assert.equal(coast.power,0)
    assert.equal(coast.drag,0)
    assert.equal(c.trans.gear,1)
    const before=c.trans.message
    const out=tick(c,{...manual,...up})
    assert.equal(c.trans.gear,1)
    return [before,c.trans.message,out.power]
  }
  const [before,after,good]=launch(20)
  assert.equal(before,'Launch ready')
  assert.equal(after,'Clean launch')
  assert.ok(good>1&&good>tick({v:0},manual).power)
  assert.deepEqual(launch(3).slice(1),['Bogged',0])
  assert.deepEqual(launch(45).slice(1),['Wheelspin',0])
  const c={v:0}
  run(c,held,40,1,true)
  tick(c,manual)
  assert.equal(Gearbox.snapshot(c).trans.wheelspin,true)
  run(c,manual,45)
  assert.ok(!Gearbox.snapshot(c).trans.wheelspin)
})

test('missed gate, latched clutch tap and matching RPM on release',()=>{
  const c={v:25.5}
  const missed=tick(c,{...manual,...up})
  assert.equal(c.trans.gear,1)
  assert.match(c.trans.message,/Missed/)
  assert.equal(missed.power,0)
  run(c,manual,30)
  tick(c,{...manual,shift:1,shiftClutch:true,shiftSeq:2})
  assert.equal(c.trans.gear,2)
  assert.ok(run(c,manual,16).power>1)
  tick(c,{...held,shift:-1,shiftSeq:3})
  run(c,held,8)
  assert.equal(tick(c,manual).power,0)
  assert.equal(c.trans.message,'Rev matched')
  assert.equal(c.trans.gear,1)
  run(c,manual,18)
  run(c,{...held,shift:1,shiftSeq:4},10,0)
  assert.equal(c.trans.message,'Release')
  tick(c,manual)
  assert.equal(c.trans.message,'Perfect shift')
  assert.ok(run(c,manual,7).power>1.1)
  run(c,{...held,shift:-1,shiftSeq:5},20,0)
  assert.ok(tick(c,manual).drag>0)
  assert.equal(c.trans.message,'Blip throttle')
})

test('rolling starts choose a ratio, stops recover, stale shift packets cannot move another vehicle',()=>{
  const c={stock:true,v:48,vehicleId:6}
  tick(c,seq)
  assert.equal(c.trans.gear,3)
  c.v=2
  assert.ok(tick(c,seq).power<.5)
  assert.equal(c.trans.message,'Downshift')
  c.v=0
  run(c,seq,78)
  assert.equal(c.trans.gear,1)
  Object.assign(c,{stock:false,kind:'atv',vehicleId:2})
  run(c,{...seq,...up},20)
  assert.equal(c.trans.gear,1)
  assert.equal(c.trans.gears,5)
  tick(c,{...seq,shift:1,shiftSeq:2})
  assert.equal(c.trans.gear,2)
  c.engineOff=true
  assert.equal(tick(c,seq).power,0)
  assert.equal(c.trans.rev,0)
  c.engineOff=false
  tick(c,seq)
  assert.equal(c.trans.gear,1)
  c.pit={}
  tick(c,seq)
  assert.deepEqual(Gearbox.snapshot(c),{})
})

test('clean final shift earns overdrive, holding a gear or shifting early does not',()=>{
  for(const transmission of ['clutch','sequential']){
    const cmd={transmission}
    for(const speed of [62,76,83]){
      const c={v:70}
      tick(c,cmd)
      assert.equal(c.trans.gear,7)
      c.v=speed
      const shift={...cmd,...up,shiftClutch:true}
      const result=run(c,shift,26)
      assert.equal(c.trans.gear,8)
      if(speed===76){
        assert.equal(result.limit,91*(transmission==='clutch'?1.05:1.018))
        assert.ok(result.power>1)
      }else assert.equal(result.limit,91)
    }
  }
})

// Keep the tire contact patch at the same spot on a straight each tick.
// All longitudinal forces, cuts, throttle inputs and the race clock still
// pass through the live game, including the full pre-start countdown.
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=file=>readFileSync(join(__dirname,'../public',file),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const code=Array.from(block.matchAll(/src="([^"?]+)\?/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',code+';return {simulate,reset,get c(){return me},get lights(){return count}}')(undefined)
function straight(series,transmission){
  sim.reset('medium',()=>.5,{series,track:'indy',mode:'sprint'})
  const c=sim.c
  const cmd={transmission,shiftSeq:0,turn:0,throttle:1}
  const goal=Gearbox.ratios(series).at(-1)*.65
  let releaseAt=0,elapsed=0,sprint
  for(let i=0;i<90*40;i++){
    const green=sim.lights<=dt
    Object.assign(c,{s:50,t:0,yaw:0,u:0})
    if(green){
      elapsed+=dt
      if(!releaseAt&&c.trans?.rev>=.91&&c.trans.gear<c.trans.gears){
        cmd.shiftSeq++
        cmd.shift=1
        if(transmission==='clutch'){
          cmd.shiftClutch=true
          releaseAt=i+8
        }
      }
      if(i===releaseAt)releaseAt=0
      cmd.clutch=!!releaseAt
      cmd.throttle=cmd.clutch?0:1
    }else cmd.clutch=transmission==='clutch'&&sim.lights<=.25
    sim.simulate(dt,0,cmd.throttle,null,cmd)
    if(c.v>=goal&&sprint==null)sprint=elapsed
  }
  return {speed:c.v,sprint,gear:c.trans?.gear}
}
test('well-timed clutch shifts beat automatic and sequential for launch and top speed on all six powertrains',()=>{
  for(const series of ['formula','stock','prototype','rally','atv','bike']){
    const auto=straight(series,'auto')
    const seq=straight(series,'sequential')
    const clutch=straight(series,'clutch')
    const data=JSON.stringify({series,auto,seq,clutch})
    assert.equal(clutch.gear,Gearbox.ratios(series).length,data)
    assert.ok(clutch.speed>seq.speed&&seq.speed>auto.speed,data)
    assert.ok(clutch.sprint<seq.sprint&&clutch.sprint<auto.sprint,data)
  }
})
