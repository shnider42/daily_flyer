'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
return {reset,Pit,Strategy,point,barrier,Speedway,drive,green(){count=-1;clock=50},get cars(){return cars},get grid(){return startGrid},
  get L(){return L},get track(){return circuit}}
`)()
const {Pit,point}=sim
const dt=1/90

// Pit guidance owns car separation. Ordinary car-to-car collisions are
// intentionally disabled between two guided cars, even on the approach.
function checkSpace(cars,stock){
  const length=stock?2.6:2.88,width=stock?1.17:1.43
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const a=cars[i],b=cars[j]
    if(Math.abs(a.s-b.s)>8)continue
    const p=point(a.s,a.t),q=point(b.s,b.t)
    const ah=p.a+a.yaw,bh=q.a+b.yaw
    const co=Math.abs(Math.cos(ah-bh)),si=Math.abs(Math.sin(ah-bh))
    const dx=q.x-p.x,dy=q.y-p.y
    assert.ok([ah,bh].some(axis=>{
      const x=Math.cos(axis),y=Math.sin(axis)
      return Math.abs(dx*x+dy*y)>=length*(1+co)+width*si||
        Math.abs(dy*x-dx*y)>=width*(1+co)+length*si
    }),'Pit overlap between '+a.id+' and '+b.id)
  }
}

for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
  for(const series of ['stock','formula'])test(track+' · '+series+' crews service the full field two abreast',()=>{
    sim.reset('medium',()=>.6,{track,series,laps:3})
    assert.equal(sim.track,track)
    const {L,cars}=sim,stock=series==='stock'
    const individual=stock&&(track==='indy'||track==='talladega')
    const {bays,spacing,stops}=Pit.layout(sim.grid)
    assert.equal(cars.length,stock?33:22)
    assert.equal(Pit.side,['indy','talladega','imola'].includes(track)?-1:1)
    assert.equal(Pit.cap,stock?55*.44704:80/3.6)
    assert.equal(bays.length,individual?33:new Set(cars.map(c=>c.team)).size)
    assert.ok(spacing>=11)
    assert.deepEqual(stops,Pit.layout(cars).stops)
    assert.ok(stops.every(s=>s>=Pit.limit+12&&s<=Pit.release-12))
    const times=cars.map(()=>0)
    for(const c of cars){
      c.s=L+Pit.entry-(stock?9:14)*Math.floor(c.id/2)
      c.t=c.id%2?3:-3
      c.v=stock?80:72
      c.order={box:'hard',repair:false}
      c.wear.fill(.67)
    }
    for(let i=0;i<90*90;i++){
      const active=[]
      for(const c of cars)if(!c.finished){
        if(!Pit.step(c,dt,cars,3))c.s+=c.v*dt
        if(c.pit){
          active.push(c)
          const s=c.s-L
          if(s>=Pit.limit&&s<=Pit.release)assert.ok(c.v<=Pit.cap+1e-6)
          if(c.pit.phase==='service'&&c.pit.remaining>0){
            assert.equal(s,stops[c.id])
            assert.equal(c.t,Pit.stall)
            times[c.id]++
          }
        }else if(c.stops){
          assert.equal(c.s,L+Pit.exit)
          assert.equal(c.t,Pit.path(Pit.exit))
          assert.ok(c.v>Pit.cap&&c.u===0&&c.yaw===0)
          assert.ok(Math.abs(c.t)+1.43<sim.barrier(c.s,Pit.side))
          c.finished=true
        }
      }
      checkSpace(active,stock)
      if(cars.every(c=>c.finished))break
    }
    assert.ok(cars.every(c=>c.finished&&c.stops===1&&c.compound==='hard'&&sim.Strategy.life(c)===1))
    assert.ok(times.every(n=>Math.abs(n*dt-(stock?9.5:2.5))<dt))
  })
}

test('automatic turn-in waits for road traffic on either pit side in both series',()=>{
  for(const track of ['suzuka','imola','sonoma'])for(const series of ['stock','formula']){
    sim.reset('medium',()=>.6,{track,series,laps:3})
    const [a,b]=sim.cars
    const request={box:'soft',repair:false}
    Object.assign(a,{s:sim.L+Pit.entry,t:-3*Pit.side,v:54,order:request})
    Object.assign(b,{s:a.s+1,t:3*Pit.side,v:54})
    assert.equal(Pit.step(a,dt,[a,b],3),false)
    assert.equal(a.order,request)
    assert.equal(a.pit,null)
    b.s+=30
    assert.equal(Pit.step(a,dt,[a,b],3),true)
    assert.equal(a.pit.phase,'entry')
  }
})

test('an early pit request opens space in the inside line on stock ovals',()=>{
  for(const track of ['indy','talladega']){
    sim.reset('medium',()=>.6,{track,series:'stock',laps:3})
    sim.green()
    const {cars,L}=sim,start=L+Pit.entry-320
    const inside=cars[0],caller=cars.at(-1)
    for(const c of cars)c.finished=true
    Object.assign(inside,{s:start,t:-3.8,lane:-1,v:80,finished:false})
    Object.assign(caller,{s:start,t:0,v:80,finished:false,order:{box:'hard',repair:false}})
    // Hold the caller on a steady line. Let the AI choose its own
    // lane and throttle through the turn and onto the front straight.
    for(let i=0;i<90*5;i++){
      sim.Speedway.prepare(dt)
      sim.drive(inside,dt,0,0)
      if(Pit.step(caller,dt,cars,3))break
      caller.s+=caller.v*dt
    }
    assert.equal(caller.pit?.phase,'entry')
    assert.ok(caller.s-inside.s>7.5&&inside.v>65)
  }
})
