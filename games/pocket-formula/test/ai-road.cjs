'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const modules=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
const source=modules.map(f=>readFileSync(join(__dirname,'..','public',f+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {Racecraft,Strategy,Speedway,Flags,Roster,at,traffic,onlineRace,simulate,
    get L(){return L},get caution(){return caution},set time(t){clock=t},
    start(series,track,draw,laps){
      reset('medium',()=>draw,{series,track,gridSize:22,laps})
      count=-1;clock=40
      for(const c of cars)c.finished=true
      return cars
    }}
`)()
function field({series='formula',track='spa',draw=.55,laps=5}={}){
  const cars=sim.start(series,track,draw,laps)
  const add=(i,s=500,t=0,v=56)=>{
    const c=cars[i]
    Object.assign(c,{s,t,v,finished:false,u:0,yaw:0,lane:t<0?-1:1})
    return c
  }
  return {add,cars}
}
function plan(c,now=40,pace=70,yellow=false){
  return sim.Racecraft.plan(c,now,pace,c.style.attack,1-sim.Strategy.life(c),yellow)
}
function straight(){
  for(let i=600;i<sim.L-200;i+=5){
    if([0,30,50,65,90].every(d=>Math.abs(sim.at(i+d).k)<.002))return i
  }
  throw Error('No test straight found')
}
test('clear air draws a driver outside, into the apex and out again',()=>{
  const {add}=field(),c=add(0)
  const m=plan(c)
  let found=false
  for(let i=400;i<sim.L-180;i+=5){
    const points=[i-70,i,i+60].map(s=>{
      c.s=s-c.v*.38
      return sim.Racecraft.aim(c,m,40)
    })
    if(points[0]<-1&&points[1]>2&&points[2]<-1){found=true;break}
  }
  assert.ok(found)
})
test('form varies per race and driver, with repeatable results from the same seed',()=>{
  function tuning(draw){
    const {add}=field({draw})
    return [0,1,2].map(i=>{const m=plan(add(i));return [m.form,m.tempo,m.launch]})
  }
  const a=tuning(.5)
  assert.deepEqual(a,tuning(.5))
  assert.notDeepEqual(a,tuning(.1))
  assert.notDeepEqual(a[0],a[1])
})
test('a pass needs an opening, survives a brief loss of tow, and cancels immediately on yellow',()=>{
  const {add}=field(),s=straight()
  const c=add(0,s,2,60),front=add(1,s+19,2,51),other=add(2,s-21,-3.5,82)
  assert.notEqual(plan(c).move,'pass')
  other.finished=true
  const m=plan(c,40.3)
  assert.equal(m.move,'pass')
  assert.equal(m.side,-1)
  front.v=61
  assert.equal(plan(c,41).move,'pass')
  assert.equal(plan(c,41.1,70,true),null)
  assert.equal(m.move,'line')
  assert.equal(m.until,0)
})
test('a failed attempt has a cooldown and a cleared car returns to the normal line',()=>{
  const {add}=field(),s=straight(),c=add(0,s,-2,64),rival=add(1,s+19,-2,55)
  const m=plan(c)
  assert.equal(m.move,'pass')
  rival.s+=18
  plan(c,43)
  assert.notEqual(m.move,'pass')
  assert.ok(m.cooldown>43)
  rival.s=s-18;rival.v=48
  assert.equal(plan(c,44).move,'line')
})
test('a closing car a lap ahead gets room on a straight, not a defensive block',()=>{
  const {add}=field(),s=straight(),c=add(0,s,-1.2,53)
  add(1,s+sim.L-20,0,65)
  const m=plan(c)
  assert.equal(m.move,'yield')
  assert.ok(sim.Racecraft.aim(c,m,40)<-4)
})
test('defender covers once for sustained pressure and resets after the opponent falls back',()=>{
  const {add}=field(),c=add(0)
  c.style=sim.Roster.styles[3]
  for(let s=500;s<sim.L;s++){
    if(Math.abs(sim.at(s).k)<.003&&Math.abs(sim.at(s+46).k)<.003&&Math.abs(sim.at(s+92).k)>.006){
      c.s=s;break
    }
  }
  const other=add(1,c.s-18,0,59)
  assert.notEqual(plan(c).move,'cover')
  for(let i=1;i<=5;i++)plan(c,40+i*.23)
  assert.equal(c.mind.move,'cover')
  assert.notEqual(plan(c,42.8).move,'cover')
  other.s-=120
  for(let i=0;i<12;i++)plan(c,43+i*.25)
  assert.equal(c.mind.pressure,0)
})
test('worn tires under pressure can produce one wide exit, never a per-tick random swerve',()=>{
  const {add}=field(),c=add(0)
  const m=plan(c)
  for(let s=500;s<sim.L;s++){
    if(Math.abs(sim.at(s).k)<.005&&Math.abs(sim.at(s+46).k)>.009){
      c.s=s;break
    }
  }
  m.errorAt=0;m.seed=1972;m.miss=0;m.pressure=1;c.wear.fill(.8)
  plan(c,41)
  assert.ok(m.miss>41)
  const wide=m.wide,expiry=m.miss
  plan(c,41.3)
  assert.equal(m.miss,expiry)
  assert.equal(m.wide,wide)
  assert.ok(wide*sim.at(c.s+46).k<0)
})
test('an undercut needs a rival ahead, an available crew and a clear rejoin',()=>{
  function decision(obstacle){
    const {add}=field({laps:5}),c=add(0,3*sim.L-450,0,60)
    c.completed=2;c.style=sim.Roster.styles[3]
    sim.Strategy.fit(c,'medium');c.wear.fill(.57)
    if(obstacle!=='clear air')add(1,c.s+18,0,59)
    if(obstacle==='crew'){
      const teammate=add(2,c.s+160)
      teammate.team=c.team;teammate.order={box:'soft'}
    }
    if(obstacle==='rejoin')add(3,c.s-616,0,60)
    sim.Racecraft.pitCall(c)
    return c.order
  }
  for(const obstacle of ['clear air','crew','rejoin'])assert.equal(decision(obstacle),null,obstacle)
  assert.equal(decision('free').box,'soft')
})
test('a slow moving queue keeps its local warning without calling a full-course caution',()=>{
  const {add}=field({series:'stock'}),tail=add(1,130,0,3)
  add(0,142,0,5)
  tail.hazard=2
  sim.Speedway.prepare(1/90)
  assert.equal(sim.caution,null)
  assert.equal(tail.hazard,2)
  tail.v=0
  sim.Speedway.prepare(1/90)
  assert.equal(sim.caution.phase,'yellow')
})
test('private tactical state stays out of multiplayer snapshots',()=>{
  const room=sim.onlineRace({series:'formula',track:'imola',gridSize:6,laps:1,level:'medium',drivers:[0,1]})
  for(let i=0;i<1400;i++)room.step(1/90,[{turn:0,throttle:0},{turn:0,throttle:0}])
  assert.ok(room.snapshot().cars.every(c=>!('mind' in c)))
})
