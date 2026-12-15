'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','strategy','pit'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n;\n')
const sim=new Function('module',source+`
let caution=null
return {Pit,Strategy,Damage,Roster,setTrack,at,point,get L(){return L},phase(p){caution=p?{phase:p}:null}}
`)()
const {Pit,Strategy,Damage,Roster,point}=sim
const dt=1/90
function field(){
  sim.setTrack('talladega')
  sim.phase(null)
  return Roster.grid([],33,'talladega').map((driver,id)=>{
    const c={...driver,id,v:80,u:0,yaw:0,steer:0,s:sim.L+Pit.entry-9*Math.floor(id/2),
      t:id%2?3:-3,stops:0,pit:null,order:{box:'hard',repair:true},style:Roster.stockStyles[driver.number]}
    Damage.init(c,'medium')
    Strategy.fit(c,'medium')
    return c
  })
}
test('Talladega has a dedicated infield stall for every car, including teammates',()=>{
  const cars=field()
  const {bays,spacing,stops}=Pit.layout(cars)
  assert.equal(bays.length,33)
  assert.equal(new Set(stops).size,33)
  assert.equal(spacing,15)
  assert.equal(Pit.side,-1)
  assert.equal(Pit.path(Pit.limit),Pit.lane)
  assert.equal(Pit.lane,-16)
  assert.equal(Pit.stall,-21)
  assert.equal(Pit.path(Pit.exit),-9.3)
  assert.equal(Pit.cap,55*.44704)
  for(const {id,stop,drivers} of bays){
    assert.ok(stop>=Pit.limit+12&&stop<=Pit.release-12)
    assert.deepEqual(drivers,[id])
    assert.equal(Pit.box(id,cars),stop)
  }
  sim.setTrack('spa')
  assert.equal(Pit.side,1)
  assert.equal(Pit.exit,150)
  assert.equal(Pit.cap,80/3.6)
})
test('the full two-wide pack queues, takes four tires and merges on the apron before scoring',()=>{
  const cars=field()
  const times=cars.map(()=>0)
  for(let tick=0;tick<90*100;tick++){
    const active=[]
    for(const c of cars)if(!c.finished){
      const before=c.s
      if(!Pit.step(c,dt,cars,3))c.s+=c.v*dt
      assert.ok(c.s>=before&&c.s<=before+91*dt+.0001)
      if(c.pit){
        const s=c.s-c.pit.line
        if(s>=Pit.limit&&s<=Pit.release)assert.ok(c.v<=Pit.cap+.001)
        if(c.pit.phase==='service'&&c.pit.remaining>0){
          assert.equal(c.s,c.pit.line+c.pit.stop)
          assert.equal(c.t,Pit.stall)
          assert.equal(c.v,0)
          times[c.id]++
        }
        active.push(c)
      }else if(c.stops){
        assert.equal(c.s,sim.L+Pit.exit)
        assert.equal(c.t,-9.3)
        assert.equal(c.yaw,0)
        assert.equal(c.u,0)
        assert.ok(c.v>Pit.cap)
        c.finished=true
      }
    }
    // Check physical game-space separation, including the curved apron.
    for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
      const a=active[i],b=active[j]
      if(Math.abs(a.s-b.s)>8)continue
      const p=point(a.s,a.t),q=point(b.s,b.t)
      const ah=p.a+a.yaw,bh=q.a+b.yaw
      const co=Math.abs(Math.cos(ah-bh)),si=Math.abs(Math.sin(ah-bh))
      const dx=q.x-p.x,dy=q.y-p.y
      assert.ok([ah,bh].some(axis=>{
        const x=Math.cos(axis),y=Math.sin(axis)
        return Math.abs(dx*x+dy*y)>=2.6*(1+co)+1.17*si||
          Math.abs(dy*x-dx*y)>=1.17*(1+co)+2.6*si
      }),`Overlap at ${tick} between ${a.id} (${a.s}, ${a.t}) and ${b.id} (${b.s}, ${b.t})`)
    }
    if(cars.every(c=>c.finished))break
  }
  assert.ok(cars.every(c=>c.finished&&c.stops===1&&c.compound==='hard'))
  assert.ok(times.every(t=>Math.abs(t*dt-9.5)<dt))
})
test('a stock crew can box one lap early under yellow and stays out on fresh rubber',()=>{
  const [c]=field()
  assert.equal(Strategy.serviceTime(c,false),9.5)
  assert.equal(Strategy.plan(c,5),null)
  sim.phase('yellow')
  assert.equal(Strategy.plan(c,5),null)
  c.wear.fill(.67)
  assert.ok(Strategy.plan(c,5))
  sim.phase('restart')
  assert.equal(Strategy.plan(c,5),null)
  sim.phase('yellow')
  c.s=sim.L*5+Pit.entry
  assert.equal(Strategy.plan(c,5),null)
})
test('stock tire wear reflects a long banked left with the driver holding a steady line',()=>{
  const [c]=field()
  c.s=600
  assert.ok(sim.at(c.s).k<0)
  Strategy.step(c,1,.75)
  assert.ok(c.wear[1]>c.wear[0]&&c.wear[3]>c.wear[2])
  assert.equal(Strategy.service(c,'soft',false),true)
  assert.deepEqual(c.wear,[0,0,0,0])
})

test('an outside car keeps racing until the apron approach is clear across the pack',()=>{
  const [c,b,inside]=field()
  c.t=3.8
  Object.assign(b,{s:c.s+2,t:0,v:84,order:null})
  Object.assign(inside,{s:c.s-14,t:-3.8,v:90,order:null})
  const pack=[c,b,inside]
  assert.equal(Pit.step(c,dt,pack,5),false)
  assert.ok(!c.pit&&c.order&&c.v===80)
  b.s+=20
  assert.equal(Pit.step(c,dt,pack,5),false,'a faster car still closes on the inside')
  inside.s-=40
  assert.ok(Pit.step(c,dt,pack,5))
  assert.equal(c.pit.phase,'entry')
  b.s=c.s+3
  assert.ok(Pit.step(c,dt,pack,5))
  assert.ok(c.v>=79,'a neighboring car arriving later must not stop a car traveling at race speed')
})
test('stock exit waits for a fast car on the apron but releases beneath the inside lane',()=>{
  const [c,b]=field()
  Object.assign(c,{s:sim.L+Pit.release,t:Pit.lane,v:0,order:null,
    pit:{phase:'lane',line:sim.L,served:true,stop:-360,target:9.3}})
  const eta=(Math.sqrt(Pit.cap**2+20*(Pit.exit-20-Pit.release))-Pit.cap)/10
  Object.assign(b,{s:Pit.exit-20-eta*80,t:-9.25,v:80,order:null})
  for(let i=0;i<30;i++)Pit.step(c,dt,[c,b],4)
  assert.equal(c.s,sim.L+Pit.release)
  assert.equal(c.v,0)
  b.t=-3.8
  Pit.step(c,dt,[c,b],4)
  assert.equal(c.pit.phase,'exit')
  assert.ok(c.v>0)
})
