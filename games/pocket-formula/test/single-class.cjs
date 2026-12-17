'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
// The static site runs without server/node_modules. As in chaos-tactics,
// load the simulation directly from the page's shared script manifest.
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const {LENGTHS}=require('../server/boards.cjs')
const api=new Function('module',source+`
  return {reset,simulate,onlineRace,canBox,Foot,Combat,Police,Theft,ChaosDrive,hit,litPairs,
    green(){count=-.5;clock=10},skip(n){clock+=n},get count(){return count},get cars(){return cars},
    get me(){return me},get timed(){return timed},get length(){return L}}
`)(undefined)
const dt=1/90
const neutral={turn:0,throttle:0}

for(const series of ['bike','pod']){
  test(series+' · one class, a full field and standing starts across every circuit',()=>{
    for(const track of Object.keys(LENGTHS)){
      api.reset('medium',()=>.6,{series,track,gridSize:22,drivers:[10],laps:3})
      const {cars,me}=api
      assert.equal(cars.length,22)
      assert.equal(new Set(cars.map(c=>c.number)).size,22)
      assert.ok(cars.every(c=>c.kind===series&&!c.stock&&!c.law&&!c.combat&&!api.canBox(c)))
      assert.ok(cars.every(c=>c.human||c.style?.note))
      assert.ok(!api.Combat.ready(me)&&!api.Police.canCall(me))
      assert.equal(api.litPairs(),0)
      const start=me.s
      for(let i=0;i<440;i++)api.simulate(dt,0,1,null,{boost:true})
      assert.equal(api.litPairs(),5)
      assert.equal(me.s,start)
      api.green()
      for(let i=0;i<90;i++)api.simulate(dt,0,1,null,{boost:true,fire:true,police:true})
      assert.ok(me.boosting&&me.energy<1&&me.s>start)
      assert.ok(cars.every(c=>Number.isFinite(c.v)&&c.v>0&&!c.bash&&!c.outing&&!c.law&&!c.combat))
    }
  })

  test(series+' · human and AI use speed abilities but cannot kick a nearby competitor',()=>{
    api.reset('medium',()=>.6,{series,track:'indy',gridSize:6})
    const {me,cars}=api,ai=cars[0]
    Object.assign(me,{s:150,t:1.45,v:23})
    Object.assign(ai,{s:150,t:0,v:23,style:{attack:1,care:0},temper:{target:me.id,provoked:true}})
    const advance=(c,turn,energy)=>api.ChaosDrive.step(c,dt,turn,1,1,1,energy)
    advance(me,0,true);advance(ai,0,false)
    assert.ok(me.boosting&&ai.boosting)
    advance(me,-1,true)
    assert.equal(me.bash,0)
    assert.equal(ai.bash,0)
    ai.doubleGap=10
    advance(ai,0,false)
    assert.equal(ai.boosting,false)
    assert.equal(api.Combat.ready(ai),false)
  })

  test(series+' · exiting needs the ignition off, and runners can retrieve their ride but never steal',()=>{
    api.reset('medium',()=>.6,{series,track:'indy',gridSize:6})
    api.green()
    const {me,cars}=api
    assert.equal(api.Foot.canExit(me),false)
    me.engineOff=true
    api.simulate(dt,0,0,null,{action:'exit',actionSeq:1})
    assert.ok(me.walk&&api.Foot.canEnter(me))
    const rival=cars[0]
    Object.assign(rival,{s:me.walk.s,t:me.walk.t+2.5,engineOff:true,v:0,u:0})
    assert.equal(api.Theft.target(me,cars),null)
    api.simulate(dt,0,0,null,{steal:true,fire:true,police:true})
    assert.ok(me.walk&&!me.walk.theft&&!me.combat&&!me.law)
    api.simulate(dt,0,0,null,{action:'enter',actionSeq:2})
    assert.equal(me.walk,null)
  })

  test(series+' · clean lap timing, boost refill on flying starts and separate damage rules',()=>{
    for(const mode of ['hotlap','sprint','trial']){
      api.reset('hardcore',()=>.6,{series,track:'indy',mode,laps:10,gridSize:22})
      const {timed,me}=api
      assert.equal(api.cars.length,1)
      assert.equal(me.d.level,'medium')
      assert.equal(api.canBox(me),false)
      api.green()
      const cross=sector=>{
        Object.assign(me,{s:sector*api.length/3-.1,t:0,v:45,u:0,yaw:0})
        api.skip(30)
        api.simulate(dt,0,0)
      }
      if(mode==='hotlap'){
        me.energy=.14
        if(me.rig)me.rig.integrity[0]=.39
        cross(0)
        assert.equal(me.energy,1)
        if(me.rig)assert.equal(me.rig.integrity[0],1)
      }
      const n=mode==='trial'?9:3
      for(let i=1;i<=n;i++)cross(i)
      assert.ok(timed.result.valid)
      assert.equal(timed.result.splits.length,n)
    }
  })
}

test('bike crashes eject riders and pod collisions remove turbines in standalone rooms',()=>{
  for(const series of ['bike','pod']){
    const room=api.onlineRace({track:'indy',series,noAI:true,players:2,level:'medium'})
    api.green()
    const {me}=api
    me.v=32
    api.hit(me,'side',1,.7,series==='bike'?21:14)
    room.step(dt,[neutral,neutral])
    const snap=room.snapshot().cars.at(-1)
    assert.equal(snap.kind,series)
    assert.ok(!snap.combat&&!snap.law&&snap.vehicleId==null)
    if(series==='bike')assert.ok(snap.walk?.hit&&snap.engineOff)
    else{
      assert.equal(snap.rig.engines,1)
      assert.ok(snap.rig.debris[0].age>0)
      room.step(dt,[{...neutral,boost:true,throttle:1},neutral])
      assert.ok(!me.boosting)
    }
  }
})
