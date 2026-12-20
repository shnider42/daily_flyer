'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=['track','roster','damage','strategy','pit'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const {Pit,Roster,Damage,Strategy,L,point,setTrack,length}=runInNewContext(code+
  ';({Pit,Roster,Damage,Strategy,L,point,setTrack,length:()=>L})')
const dt=1/90

function car(id=0){
  const c={id,s:L-230,t:-6,v:91,u:0,yaw:0,stops:0,pit:null,order:{box:'hard',repair:true}}
  Damage.init(c,'medium')
  Strategy.fit(c,'soft')
  return c
}

test('pit assist takes a requested stop in the entry window on any race lap',()=>{
  for(const s of [-220,0,L-231,L-179,3*L-230]){
    const c=car()
    c.s=s
    assert.equal(Pit.step(c,dt,[c],2),false)
    assert.equal(c.pit,null)
  }
  for(const laps of [1,2,3,10]){
    const c=car()
    c.s=laps*L+Pit.open
    const request=c.order
    c.order=null
    assert.equal(Pit.step(c,dt,[c],laps),false)
    c.order=request
    assert.equal(Pit.step(c,dt,[c],laps),true)
    assert.equal(c.pit.line,laps*L)
  }
})

test('a car in the pit exit cannot trigger a new stop at the start of the following lap',()=>{
  const c=car(),ahead=car(1)
  c.s=L+15
  ahead.s=L+35
  ahead.v=22
  ahead.pit={phase:'lane',line:L}
  assert.equal(Pit.step(c,dt,[c,ahead],4),false)
  assert.ok(c.order)
  assert.equal(c.pit,null)
})

test('only a Rally car can ask for Rally tires in advance or after parking',()=>{
  for(const kind of ['formula','rally']){
    const rally=kind==='rally'
    const c=Object.assign(car(),{kind,order:{box:'rally',repair:false}})
    assert.equal(Pit.step(c,dt,[c],3),rally)
    Object.assign(c,{s:L+Pit.open+20,t:9,v:18,pit:null,order:null})
    assert.ok(Pit.driveIn(c,[c]))
    for(let i=0;i<1800&&c.pit.phase!=='parked';i++)Pit.step(c,dt,[c],3)
    assert.equal(c.pit.phase,'parked')
    assert.equal(Pit.confirm(c,{box:'rally',repair:false}),rally)
    if(!rally)assert.ok(Pit.confirm(c,{box:'hard',repair:false}))
    for(let i=0;i<1800&&!c.stops;i++)Pit.step(c,dt,[c],3)
    assert.equal(c.stops,1)
    assert.equal(c.compound,rally?'rally':'hard')
  }
})

test('Rally crews plan for loose sections ahead even on a paved pit straight',()=>{
  for(const track of ['forest','mesa','spa']){
    setTrack(track)
    const c=Object.assign(car(),{kind:'rally',s:length()+Pit.entry})
    assert.equal(Strategy.plan(c,3),null)
    c.d.tires[0]=.8
    assert.equal(Strategy.plan(c,3).box,track==='spa'?'soft':'rally')
    c.kind='prototype'
    assert.equal(Strategy.plan(c,3).box,'soft')
  }
})

test('late entry, limiter, timed repair across the line and smooth release',()=>{
  const c=car(5)
  c.s=L-180
  c.t=-10
  c.d.front=.5
  const time=Strategy.serviceTime(c,true)
  let ticks=0
  const phases=new Set()
  for(let i=0;i<90*45;i++){
    const {s,t}=c
    assert.ok(Pit.step(c,dt,[c],2))
    assert.ok(c.s>=s&&c.s-s<=91*dt+1e-6)
    assert.ok(Math.abs(c.t-t)<.55)
    assert.equal(c.order,null)
    if(!c.pit)break
    phases.add(c.pit.phase)
    const x=c.s-L
    if(x>=Pit.limit&&x<=Pit.release){
      assert.ok(c.v<=80/3.6+1e-8)
      assert.ok(c.t>=Pit.lane&&c.t<=Pit.stall)
    }
    if(c.pit.phase==='service'){
      assert.equal(c.s,L+Pit.box(c.id,[c]))
      assert.equal(c.v,0)
      assert.equal(c.t,Pit.stall)
      assert.equal(c.compound,'soft')
      ticks++
    }
  }
  assert.deepEqual([...phases],['entry','lane','service','exit'])
  assert.equal(c.pit,null)
  assert.ok(Math.abs(ticks*dt-time)<dt)
  assert.equal(c.stops,1)
  assert.equal(c.compound,'hard')
  assert.equal(c.d.front,0)
  assert.equal(c.s,L+150)
  assert.equal(c.t,6)
  assert.equal(c.yaw,0)
  assert.equal(c.u,0)
  assert.ok(c.v>22&&c.v<=39)
})

function checkSeparation(cars,i){
  for(const a of cars)for(const b of cars)if(a.id<b.id&&a.pit&&b.pit){
    if(Math.abs((a.s-a.pit.line)-(b.s-b.pit.line))>8)continue
    const p=point(a.s,a.t),q=point(b.s,b.t)
    const dx=q.x-p.x,dy=q.y-p.y
    const sep=[p.a+a.yaw,q.a+b.yaw].some(axis=>{
      const ca=Math.cos(axis),sa=Math.sin(axis)
      const dot=Math.abs(Math.cos(p.a+a.yaw-q.a-b.yaw))
      const cross=Math.abs(Math.sin(p.a+a.yaw-q.a-b.yaw))
      return Math.abs(dx*ca+dy*sa)>=2.88*(1+dot)+1.43*cross||
        Math.abs(dy*ca-dx*sa)>=1.43*(1+dot)+2.88*cross
    })
    assert.ok(sep,`cars ${a.id} and ${b.id} on tick ${i}: ${a.s},${a.t} vs ${b.s},${b.t}`)
  }
}

function simulateOrders(cars){
  let queued=false
  for(let i=0;i<90*90;i++){
    for(const c of cars)if(!c.finished){
      const before=c.s
      if(!Pit.step(c,dt,cars,4))c.s+=c.v*dt
      assert.ok(c.s>=before&&c.s-before<=91*dt+1e-6)
      if(!c.pit&&c.stops)c.finished=true
      if(!c.pit)continue
      const pos=c.s-c.pit.line
      if(pos>=Pit.limit&&pos<=Pit.release)assert.ok(c.v<=Pit.cap+1e-8)
      if(c.pit.phase==='service'){
        assert.equal(c.t,Pit.stall)
        assert.equal(pos,c.pit.stop)
      }
      if(!c.pit.served&&c.v===0&&c.t===Pit.lane&&pos===c.pit.stop-12)queued=true
    }
    checkSeparation(cars,i)
    if(cars.every(c=>c.finished))break
  }
  assert.ok(cars.every(c=>c.finished&&c.stops===1&&c.compound==='hard'),
    JSON.stringify(cars.filter(c=>!c.finished).map(c=>[c.id,c.s,c.v,c.pit?.phase,c.pit?.stop])))
  return queued
}

test('six simultaneous orders stay clear while stopping and leaving the boxes',()=>{
  simulateOrders([0,1,2,3,4,5].map(id=>{
    const c=car(id)
    c.s+=id*8
    c.t=id%2?-4:4
    c.v=69
    return c
  }))
})

test('exit yields to faster traffic on another lap, then resumes',()=>{
  const c=car(5),b=car(3)
  b.order=null
  b.t=6
  b.v=70
  for(let i=0;i<90*30&&c.s<L+Pit.release;i++){
    b.s=c.s-L-82
    Pit.step(c,dt,[c,b],3)
  }
  assert.equal(c.s,L+Pit.release)
  b.s=180
  for(let i=0;c.pit&&i<90*10;i++)Pit.step(c,dt,[c,b],3)
  assert.equal(c.pit,null)
})

test('pit exit preserves road speed when the handoff falls between ticks',()=>{
  for(const fraction of [.01,.25,.5,.99]){
    const c=car(5)
    c.v=39
    c.s=L+Pit.exit-c.v*dt*fraction
    c.t=6
    c.pit={phase:'exit',served:true,line:L,target:6}
    assert.ok(Pit.step(c,dt,[c],3))
    assert.equal(c.pit,null)
    assert.equal(c.s,L+Pit.exit)
    assert.equal(c.v,39)
  }
})

for(const track of ['spa','laguna','nord'])for(const count of [6,12,22]){
  test(`${track} · ${count} cars enter side by side and complete team stops across laps`,()=>{
    setTrack(track)
    const grid=Roster.grid([],count)
    const {bays,stops,spacing}=Pit.layout(grid)
    assert.equal(bays.length,new Set(grid.map(d=>d.team)).size)
    assert.ok(spacing>=13&&bays[0].stop>=Pit.limit+12&&bays.at(-1).stop<=Pit.release-12)
    const cars=grid.map((driver,id)=>{
      const c=Object.assign(car(id),driver)
      assert.equal(stops[id],Pit.box(id,grid))
      c.s=(1+id%2)*length()+Pit.entry-14*Math.floor(id/2)
      c.t=id%2?3:-3
      c.v=72
      if(id===0)c.d.rear=.8
      return c
    })
    const queued=simulateOrders(cars)
    if(count===22)assert.ok(queued)
  })
}

test('a pitting car waits for through traffic in its current and crossing lanes',()=>{
  setTrack('nord')
  for(const offset of [-5.5,3.4]){
    const c=car(0),b=car(1)
    Object.assign(c,{s:length()-230,t:-5.5,v:60})
    Object.assign(b,{s:-211,t:offset,v:36,order:null})
    for(let i=0;i<90*6&&c.s<length()+Pit.limit;i++){
      Pit.step(c,dt,[c,b],3)
      assert.ok(c.pit)
      if(Math.abs(c.t-b.t)<4)assert.ok(b.s+length()-c.s>6.3)
      b.s+=b.v*dt
    }
    assert.ok(c.s>=length()+Pit.limit)
  }
})
