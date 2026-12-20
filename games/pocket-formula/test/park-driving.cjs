'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n+'.js'),'utf8')
const source=['track','race','freeride'].map(read).join('\n;\n')
// Keep the production oriented-rectangle test. Capture impulses at the
// boundary with the separate Comet-only damage handler.
const park=new Function('Kart',source+'\n;return Freeride')({
  shape:()=>({length:1.6,width:.85}),
  crash(k,speed){k.hits.push(speed)}
})
function car(slot=0){
  const k={park:true,slot,occupied:true,impact:0,boost:1,hits:[]}
  park.spawn(k)
  return k
}
function drive(k,n,input={}){
  for(let i=0;i<n;i++)park.step(k,1/90,input)
}

test('all four starting bays launch and clear the first two gates on throttle alone',()=>{
  const cars=Array.from({length:4},(_,i)=>({kart:car(i)}))
  const high=[0,0,0,0]
  for(let i=0;i<720;i++){
    for(const {kart:k} of cars){
      drive(k,1,{throttle:1})
      high[k.slot]=Math.max(high[k.slot],k.z)
    }
    park.collide(cars)
  }
  for(const {kart:k} of cars){
    assert.ok(high[k.slot]>10)
    assert.equal(k.nextRing,2)
    assert.equal(k.rings,2)
    assert.deepEqual(k.hits,[])
    park.spawn(k)
    assert.equal(k.rings,2)
    assert.equal(k.nextRing,2)
    assert.ok(k.grounded&&!k.z&&!k.v)
  }
})

test('every ramp lines up with a reachable ring and recharges boost on a clean pass',()=>{
  assert.ok(park.ramps.length>=8&&park.ramps.length===park.rings.length)
  for(const [i,a] of park.ramps.entries()){
    const k=car()
    assert.ok(Math.abs(park.floor(a.s,a.t)-a.h*.5)<1e-6)
    Object.assign(k,{s:a.s-32*Math.cos(a.yaw),t:a.t-32*Math.sin(a.yaw),yaw:a.yaw,v:35,nextRing:i,boost:0})
    for(let j=0;j<200&&!k.rings;j++)drive(k,1,{throttle:1})
    assert.equal(k.rings,1,'gate '+i)
    assert.equal(k.nextRing,(i+1)%park.rings.length)
    assert.ok(!k.grounded&&k.boost===1&&!k.hits.length)
  }
})

test('gate credit needs a crossing at the correct height and in the right sequence',()=>{
  const g=park.rings[0],k=car()
  Object.assign(k,{s:g.s-.2,t:g.t,v:45})
  drive(k,1)
  assert.equal(k.rings,0)
  Object.assign(k,{s:g.s-.2,z:g.z,grounded:false,nextRing:1})
  drive(k,1)
  assert.equal(k.rings,0)
  Object.assign(k,{s:g.s+.2,yaw:Math.PI,nextRing:0})
  drive(k,1)
  assert.equal(k.rings,1)
})

test('grounded pilots collect quarter and full pads on flat tarmac, with independent six-second resets',()=>{
  assert.ok(park.pads.length<=24)
  assert.deepEqual(new Set(park.pads.map(p=>p.charge)),new Set([.25,1]))
  for(const [i,p] of park.pads.entries()){
    const bit=1<<i
    for(let a=0;a<Math.PI*2;a+=Math.PI/8)
      assert.equal(park.ramp(p.s+p.r*Math.cos(a),p.t+p.r*Math.sin(a)),undefined)
    const k=car(),other=car(1)
    for(const pilot of [k,other]){
      Object.assign(pilot,{s:p.s-p.r-.2,t:p.t,boost:0,v:52,empty:true})
      drive(pilot,1,{jet:true})
      assert.equal(pilot.padMask,bit)
      assert.equal(pilot.boost,Math.min(1,p.charge+.34/90))
      assert.ok(!pilot.empty)
      drive(pilot,1,{jet:true})
      assert.ok(pilot.jet)
    }
    Object.assign(k,{s:0,t:0,v:0})
    drive(k,538)
    assert.equal(k.padMask,bit)
    drive(k,1)
    assert.equal(k.padMask,0)
    assert.equal(other.padMask,bit)
  }
})

test('park refills ignore a flyover, a full tank, an abandoned car and the circuit',()=>{
  const {s,t}=park.pads[0]
  for(const cfg of [{z:1,grounded:false},{boost:1},{occupied:false},{park:false},{blaze:1},{burst:.1}]){
    const k=Object.assign(car(),{s,t,boost:.25},cfg)
    drive(k,1)
    assert.equal(k.padMask,0)
  }
})

test('park steering can pivot at rest, reverse, and circle at speed outside track limits',()=>{
  const k=car()
  drive(k,170,{turn:1})
  assert.ok(k.yaw<0&&!k.v)
  drive(k,120,{throttle:-1})
  assert.ok(k.reverse&&k.v>7)
  Object.assign(k,{s:0,t:-54,yaw:0,reverse:false,v:16})
  drive(k,40,{throttle:1,turn:1})
  assert.ok(k.t>-54&&k.s>0&&k.yaw>0)
  assert.deepEqual(k.hits,[])
})

test('the park supports sustained steering under thrust, soft landings and recharging',()=>{
  const k=car()
  Object.assign(k,{s:-110,t:-88,vz:9.5,grounded:false,boost:.88})
  drive(k,160,{boost:true,throttle:1,turn:.22})
  assert.ok(k.boosting&&k.boost<.4&&k.z>12&&k.z<=25&&k.t>-88)
  drive(k,300)
  assert.ok(k.grounded&&!k.boosting&&!k.z&&k.boost>0)
  assert.deepEqual(k.hits,[])
  k.v=k.u=k.boost=0
  drive(k,150)
  assert.equal(k.boost,1)
})

test('a glancing brush, a square fence impact, a ramp back and a hard landing differ',()=>{
  const k=car()
  Object.assign(k,{s:238.4,t:-40,v:42,yaw:Math.PI/2-.02})
  drive(k,3)
  assert.deepEqual(k.hits,[])
  Object.assign(k,{s:238.4,t:-40,v:42,u:0,yaw:0})
  drive(k,1)
  assert.ok(k.s<=238.4&&k.hits[0]>40&&k.reverse)
  Object.assign(k,{s:-117.9,t:0,v:30,yaw:Math.PI,reverse:false})
  drive(k,1)
  assert.ok(k.z===0&&k.s>=-118&&k.hits[1]>29)
  Object.assign(k,{s:0,t:-24,z:24,v:0,grounded:false})
  drive(k,220)
  assert.ok(k.grounded&&k.hits[2]>20)
})

test('park collisions respect altitude and never touch track vehicles or exploded Comets',()=>{
  const a=car(0),b=car(1),track=car(2),burst=car(3)
  Object.assign(a,{s:0,t:0,v:26})
  Object.assign(b,{s:3,t:0,v:20,yaw:Math.PI,z:2})
  Object.assign(track,{park:false,s:0,t:0,v:30})
  Object.assign(burst,{burst:.23,s:0,t:0,v:45})
  const cars=[a,b,track,burst].map(kart=>({kart}))
  park.collide(cars)
  assert.ok(a.v===26&&!a.hits.length&&!b.hits.length)
  b.z=0
  park.collide(cars)
  assert.ok(a.hits[0]>25&&a.hits[0]===b.hits[0]&&b.s-a.s>=3.2)
  assert.ok(!track.hits.length&&!burst.hits.length&&!burst.s&&!track.s)
  park.collide(cars)
  assert.equal(a.hits.length,1)
})

test('ejected vehicles coast and fall without accepting control input',()=>{
  const k=car()
  Object.assign(k,{s:0,t:0,z:4,v:13,grounded:false,occupied:false,pilot:{}})
  drive(k,90,{throttle:1,boost:true,turn:1})
  assert.ok(!k.boosting&&!k.yaw&&k.grounded&&!k.z&&k.s>0&&k.v<13)
  k.burst=.1
  const frozen={...k}
  drive(k,90,{throttle:1,boost:true,turn:1})
  assert.deepEqual(k,frozen)
})
