'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n')
const sim=new Function(source+`
  return {reset,at,traffic,simulate,Strategy,Roster,get cars(){return cars},get L(){return L},
    start(){count=0},get touching(){return contacts.size}}
`)()
const drive=c=>sim.traffic(c,sim.at(c.s),1,{load:1,gravity:0})
function field(){
  sim.reset('medium',()=>.7,{gridSize:22,laps:5})
  const [a,b,...rest]=sim.cars
  for(const c of rest)c.finished=true
  Object.assign(a,{s:0,t:3.25,lane:1,pace:1,v:45})
  Object.assign(b,{s:41,t:3.25,v:43})
  return [a,b]
}
test('drivers take different openings without passing into an occupied lane or racing under yellow',()=>{
  const [a,b]=field()
  b.v=sim.at(0).safe-2
  a.v=b.v+1
  b.s=a.v*.9
  a.style=sim.Roster.styles[11]
  drive(a);assert.equal(a.lane,1)
  a.style=sim.Roster.styles[3]
  a.doubleGap=180
  drive(a);assert.equal(a.lane,1)
  a.doubleGap=Infinity
  const other=sim.cars[2]
  Object.assign(other,{finished:false,s:0,t:-3,v:45})
  drive(a);assert.equal(a.lane,1)
  other.finished=true
  drive(a);assert.equal(a.lane,-1)
  assert.ok(a.commitUntil>0)
})
test('brake timing and tire life change decisions with the same hardware',()=>{
  const [a,b]=field()
  b.finished=true
  a.s=120;a.v=sim.at(a.s).safe
  a.style=sim.Roster.styles[3]
  const late=drive(a)
  a.style=sim.Roster.styles[23]
  const early=drive(a)
  assert.ok(late.throttle>early.throttle)
  a.s=sim.L-200
  sim.Strategy.fit(a,'medium')
  a.wear.fill(.68)
  assert.equal(sim.Strategy.plan(a,5),null)
  a.style=sim.Roster.styles[12]
  assert.ok(sim.Strategy.plan(a,5))
})

test('a pass waits for a closing car across the timing line, lateral movement or a slower car ahead',()=>{
  const [a,b]=field(),rival=sim.cars[2]
  a.style=sim.Roster.styles[3]
  b.s=28
  Object.assign(rival,{finished:false,s:sim.L-40,t:-3.25,v:85})
  drive(a);assert.equal(a.lane,1)
  Object.assign(rival,{s:40,v:8})
  drive(a);assert.equal(a.lane,1)
  Object.assign(rival,{s:5,t:-7.5,u:7,v:45})
  drive(a);assert.equal(a.lane,1)
  rival.u=0
  drive(a);assert.equal(a.lane,-1)
})

test('an attacker skips an outside pass at La Source turn-in but takes the same gap on the straight',()=>{
  const [a,b]=field()
  Object.assign(a,{s:200,v:27,style:sim.Roster.styles[3]})
  Object.assign(b,{s:220,v:24})
  drive(a);assert.equal(a.lane,1)
  a.s=100;b.s=120
  drive(a);assert.equal(a.lane,-1)
})

const dt=1/90
function encounter(gap,t){
  sim.reset('hardcore',()=>.7,{track:'indy',gridSize:6,laps:3})
  sim.start()
  const [a,b]=sim.cars,player=sim.cars.at(-1)
  for(const c of sim.cars)c.finished=c!==a&&c!==player
  Object.assign(a,{s:150,v:25,t:3.25,lane:1})
  // The runner has crossed the timing line. Their car is far away.
  const w={s:sim.L+a.s+gap,t,yaw:0,speed:0,stride:0,z:0,safe:false,hit:false,jump:0}
  Object.assign(player,{s:900,t:3.25,engineOff:true,walk:w})
  return {a,b,player,w}
}

test('AI anticipates a runner crossing from the far side and clears a standing driver',()=>{
  for(const [gap,t,walkX] of [[25,-4,1],[30,3.25,0]]){
    const {a,w}=encounter(gap,t)
    let clearance=Infinity
    for(let i=0;i<270;i++){
      sim.simulate(dt,0,0,null,{walkX})
      const d=w.s-sim.L-a.s
      if(Math.abs(d)<3.4)clearance=Math.min(clearance,Math.abs(w.t-a.t))
    }
    assert.equal(w.hit,false)
    assert.ok(a.s>w.s-sim.L+5)
    assert.ok(clearance>2&&Number.isFinite(clearance))
  }
})

test('a last-second obstruction can still be hit before the driver can react',()=>{
  const {w}=encounter(6,3.25)
  for(let i=0;i<15;i++)sim.simulate(dt,0,0)
  assert.equal(w.hit,true)
})

test('traffic steers around a resting driver on another lap and keeps moving',()=>{
  for(const t of [-3.25,0,3.25]){
    const {a,b,w,player}=encounter(70,t)
    player.d.out='Driver hit'
    Object.assign(w,{hit:true,fall:1.4,tip:1,twist:0,rehits:0,roll:.83,yaw:Math.PI/2})
    Object.assign(b,{finished:false,s:a.s,t:-3.25,lane:-1,v:25})
    const s=w.s
    let closest=Infinity
    for(let i=0;i<540;i++){
      sim.simulate(dt,0,0)
      assert.equal(sim.touching,0)
      for(const c of [a,b]){
        if(Math.abs(s-sim.L-c.s)<3.5)closest=Math.min(closest,Math.abs(c.t-w.t))
      }
    }
    assert.equal(w.s,s)
    assert.equal(w.t,t)
    assert.ok(closest>2.4&&Number.isFinite(closest))
    assert.ok(Math.min(a.s,b.s)>s-sim.L+10)
  }
})

test('a fallen driver beside a wreck does not trap both lines of traffic',()=>{
  const {a,b,w,player}=encounter(90,-3.25)
  player.d.out='Driver hit'
  player.s=w.s-sim.L
  Object.assign(w,{hit:true,fall:1.4,tip:1,twist:0,rehits:0,roll:.83,yaw:Math.PI/2})
  Object.assign(b,{finished:false,s:a.s,t:-3.25,lane:-1,v:25})
  for(let i=0;i<90*10;i++)sim.simulate(dt,0,0)
  for(const c of [a,b])assert.ok(c.s>player.s+10&&!c.d.out)
})

test('side-by-side cars leave room around a diagonal wreck without stopping or swapping lanes',()=>{
  const {a,b,player}=encounter(80,0)
  Object.assign(player,{walk:null,s:230,t:3.25,yaw:.87})
  player.d.out='Wheel lost'
  a.v=45
  Object.assign(b,{finished:false,s:150,t:-3.25,lane:-1,v:45})
  for(let i=0;i<450;i++){
    sim.simulate(dt,0,0)
    assert.equal(sim.touching,0)
    assert.ok(a.t>b.t&&a.v>1&&b.v>1)
  }
  assert.ok(a.s>240&&b.s>240)
})

test('a queue at Sonoma can crawl past two overlapping wrecks in either roster order',()=>{
  for(const series of ['stock','formula'])for(const reversed of [false,true]){
    sim.reset('hardcore',()=>.62,{track:'sonoma',series,laps:3})
    sim.start()
    for(const c of sim.cars)c.finished=c.id>=3
    const [a,b,c]=sim.cars
    const [left,center]=reversed?[b,a]:[a,b]
    Object.assign(left,{s:5262.55,t:-2.573,v:0,yaw:-.114,retired:5})
    Object.assign(center,{s:5266.11,t:-.419,v:0,yaw:1.618,retired:5})
    left.d.out=center.d.out='FL wheel lost'
    Object.assign(c,{s:left.s-8,t:-.977,lane:-1,v:0})
    assert.ok(drive(c).turn>.5)
    for(let i=0;i<90*8;i++)sim.simulate(dt,0,0)
    assert.ok(c.s>center.s+15&&c.v>1&&!c.d.out)
    assert.equal(c.d.body,0)
  }
})
