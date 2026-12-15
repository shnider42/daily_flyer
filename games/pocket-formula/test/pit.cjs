'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=['track','damage','strategy','pit'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const {Pit,Damage,Strategy,L,point}=runInNewContext(code+';({Pit,Damage,Strategy,L,point})')
const dt=1/90

function car(id=0){
  const c={id,s:L-230,t:-6,v:91,u:0,yaw:0,stops:0,pit:null,order:{box:'hard',repair:true}}
  Damage.init(c,'medium')
  Strategy.fit(c,'soft')
  return c
}

test('pit assist only takes a requested intermediate-lap stop in the entry window',()=>{
  for(const s of [-220,0,L-231,L-179,2*L-230]){
    const c=car()
    c.s=s
    assert.equal(Pit.step(c,dt,[c],2),false)
    assert.equal(c.pit,null)
  }
  const c=car()
  assert.equal(Pit.step(c,dt,[c],1),false)
  c.order=null
  assert.equal(Pit.step(c,dt,[c],2),false)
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
      assert.equal(c.s,L+Pit.box(c.id))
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

test('six simultaneous orders stay clear while stopping and leaving the boxes',()=>{
  const cars=[0,1,2,3,4,5].map(id=>{
    const c=car(id)
    c.s+=id*8
    c.t=id%2?-4:4
    c.v=69
    return c
  })
  for(let i=0;i<90*65;i++){
    for(const c of cars)if(!c.finished){
      Pit.step(c,dt,cars,3)
      if(!c.pit&&c.stops)c.finished=true
    }
    for(const a of cars)for(const b of cars)if(a.id<b.id&&a.pit&&b.pit){
      const p=point(a.s,a.t),q=point(b.s,b.t)
      const dx=q.x-p.x,dy=q.y-p.y
      const sep=[p.a+a.yaw,q.a+b.yaw].some(axis=>{
        const ca=Math.cos(axis),sa=Math.sin(axis)
        const dot=Math.abs(Math.cos(p.a+a.yaw-q.a-b.yaw))
        const cross=Math.abs(Math.sin(p.a+a.yaw-q.a-b.yaw))
        return Math.abs(dx*ca+dy*sa)>=2.88*(1+dot)+1.43*cross||
          Math.abs(dy*ca-dx*sa)>=1.43*(1+dot)+2.88*cross
      })
      assert.ok(sep,`cars ${a.id} and ${b.id} on tick ${i}`)
    }
    if(cars.every(c=>c.finished))break
  }
  assert.ok(cars.every(c=>c.finished&&c.stops===1))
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
