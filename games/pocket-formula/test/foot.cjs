'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','pit','foot','race'].map(file=>
  readFileSync(join(__dirname,'..','public',file+'.js'),'utf8')
).join('\n;\n')
let launches=0
const {Foot,Pit,setTrack,barrier,length}=new Function('module','Helmet',source+
  ';return {Foot,Pit,setTrack,barrier,length:()=>L}')(
  undefined,{launch(c){launches++;c.walk.thrown=true;c.helmet={}}})
const dt=1/90
const car=(s=400,t=3)=>({s,t,v:0,u:0,yaw:0,engineOff:true,d:{out:''}})
const step=(c,input={},grid=[c])=>Foot.step(c,dt,input,grid)
const act=(c,action,actionSeq=1)=>step(c,{action,actionSeq})
const run=(c,x,y,n=90)=>{for(let i=0;i<n;i++)step(c,{walkX:x,walkY:y})}
function vault(c,seq){
  assert.equal(Foot.canJump(c),true)
  assert.equal(act(c,'jump',seq),'jump')
  assert.equal(Foot.canJump(c),false)
  let peak=0,events=0
  for(let i=0;i<61;i++){
    peak=Math.max(peak,c.walk.z)
    const event=act(c,'jump',seq)
    if(event==='land')events++
    else assert.equal(event,undefined)
  }
  assert.equal(events,1)
  assert.ok(peak>1.46&&peak<=1.48)
  assert.equal(c.walk.z,0)
  assert.equal(c.walk.jump,0)
}

test('ignition, motion, pits and finish gate exit. DNF can still watch on foot',()=>{
  setTrack('spa')
  for(const changes of [{engineOff:false},{v:.51},{u:1},{pit:{}},{finished:true}]){
    const c=Object.assign(car(),changes)
    assert.equal(Foot.canExit(c),false)
    act(c,'exit')
    assert.ok(!c.walk)
    assert.equal(c.actionSeq,1)
    Object.assign(c,car(),{finished:false,pit:null})
    act(c,'exit')
    assert.ok(!c.walk,'a stale request cannot exit later')
  }
  const c=car()
  c.engineOff=false;c.d.out='Engine failure'
  assert.equal(Foot.canExit(c),true)
  assert.equal(act(c,'exit'),'exit')
  assert.equal(Foot.canExit(c),false)
  assert.equal(Foot.canEnter(c),true)
  assert.equal(act(c,'enter',2),'enter')
  assert.equal(c.d.out,'Engine failure')
  assert.ok(!c.walk)
})

test('diagonal running is limited, parked car stays solid, and the runner can return',()=>{
  setTrack('indy')
  const c=car()
  act(c,'exit')
  const {s,t}=c.walk
  run(c,-1,0,30)
  assert.ok(c.walk.t>c.t+1.7&&c.walk.t<t)
  run(c,0,1,90)
  assert.ok(Math.abs(c.walk.s-s-7.4)<1e-6)
  assert.equal(Foot.canEnter(c),false)
  run(c,0,-1,90)
  assert.equal(Foot.canEnter(c),true)
  const before={...c.walk}
  run(c,1,1,10)
  assert.ok(Math.abs(Math.hypot(c.walk.s-before.s,c.walk.t-before.t)-7.4/9)<1e-6)
  assert.ok(Math.abs(c.walk.yaw-Math.PI/4)<1e-6)
  assert.ok(c.walk.stride>0&&c.walk.stride<Math.PI*2)
  assert.ok(c.walk.speed<=7.4)
  assert.equal(c.s,400);assert.equal(c.t,3)
  act(c,'enter',2)
  assert.ok(!c.walk)
  assert.equal(c.engineOff,true)
})

test('both barriers can be vaulted and crossed back, with no walking through a wall',()=>{
  for(const track of ['spa','laguna','indy'])for(const side of [-1,1]){
    setTrack(track)
    const c=car(50,2*side)
    act(c,'exit')
    const w=c.walk
    assert.equal(Foot.canJump(c),false)
    run(c,side,0,280)
    const edge=barrier(w.s,side)
    assert.ok(w.t*side<edge&&!w.safe)
    vault(c,2)
    assert.ok(w.t*side>edge&&w.safe)
    assert.equal(Foot.canEnter(c),false)
    run(c,-side,0)
    assert.ok(w.t*side>edge&&w.safe)
    // Even an overlapping rival in a parallel pit lane cannot trigger a hit.
    step(c,{},[c,{...car(w.s,w.t),v:16,pit:{phase:'lane'}}])
    assert.equal(w.hit,false)
    run(c,0,1,85)
    vault(c,3)
    assert.ok(w.t*side<edge&&!w.safe)
  }
})

test('protected strip follows gravel tapers, handles the lap seam and respects pit openings',()=>{
  setTrack('spa')
  const c=car(122,-3)
  act(c,'exit');run(c,-1,0,180);vault(c,2)
  const w=c.walk
  let peak=0
  for(let i=0;i<4000;i++){
    step(c,{walkY:1})
    const gap=-w.t-barrier(w.s,-1)
    assert.ok(gap>1&&gap<2.4)
    peak=Math.max(peak,-w.t)
  }
  assert.ok(peak>23)
  for(const track of ['indy','spa']){
    setTrack(track)
    const c=car(-6,3*Pit.side)
    act(c,'exit');run(c,Pit.side,0,130);vault(c,2)
    const w=c.walk
    run(c,0,1,1120)
    assert.ok(w.s>0&&w.s<Pit.release)
    assert.ok(w.safe&&Math.abs(w.t)<14)
    vault(c,3)
    run(c,0,1,270)
    assert.ok(w.s>Pit.release)
    assert.equal(Foot.canJump(c),false)
  }
})

test('moving cars can sideline a driver, including a car on a different lap, only once',()=>{
  setTrack('indy')
  const c=car()
  act(c,'exit')
  const other={...car(c.walk.s+length(),c.walk.t),v:88}
  assert.equal(step(c,{walkY:1},[c,other]),'hit')
  assert.equal(c.walk.hit,true)
  const w=c.walk,s=w.s
  assert.equal(Foot.canJump(c),false)
  assert.equal(Foot.canEnter(c),false)
  assert.equal(act(c,'enter',2),undefined)
  let peak=0,touches=0
  for(let i=0;i<135;i++){
    const z=w.z
    // Keep a car in contact and the stick held throughout the fall.
    other.s=w.s+length()
    assert.equal(step(c,{walkY:1},[c,other]),undefined)
    assert.ok(w.z>=0)
    if(z>0&&!w.z)touches++
    peak=Math.max(peak,w.z)
  }
  assert.equal(c.walk,w)
  assert.equal(touches,2,'one landing and one smaller bounce')
  assert.ok(peak>.3&&peak<.7)
  assert.ok(w.s>s+3&&w.s<s+6)
  assert.equal(w.fall,1.4)
  assert.equal(w.z,0)
  assert.equal(w.speed,0)
  assert.ok(!w.motion)
  const settled={...w}
  for(let i=0;i<100;i++)step(c,{action:'jump',actionSeq:3+i,walkY:1},[c,other])
  assert.deepEqual(w,settled)
})

test('fall distance, direction and spin reflect the striking car, including a sliding wreck',()=>{
  setTrack('indy')
  function knock(v,offset,changes={}){
    const c=car(400,0)
    act(c,'exit')
    const w=c.walk,{s,t}=w
    const other={...car(s,t-offset),v,...changes}
    assert.equal(step(c,{},[c,other]),'hit')
    run(c,0,0,135)
    return {along:w.s-s,across:w.t-t,yaw:w.yaw,roll:w.roll}
  }
  const slow=knock(10,.75),left=knock(85,-.75),right=knock(85,.75)
  assert.ok(left.roll<0&&right.roll>0)
  assert.ok(left.across<-.5&&right.across>.5)
  assert.ok(left.yaw<0&&right.yaw>0)
  assert.ok(right.along>slow.along&&slow.along>0)
  assert.deepEqual(knock(150,.75),right,'cap very fast impacts')
  assert.ok(knock(80,0,{human:true,yaw:Math.PI}).along< -3)
  const wreck=knock(54,0,{slide:{along:0},u:-54,yaw:.03,d:{out:'Wheel lost'}})
  assert.ok(wreck.across< -1&&Math.abs(wreck.along)<.01)
})

test('the rail deflects a fall and thrown helmets stay off',()=>{
  setTrack('indy')
  for(const side of [-1,1]){
    const c=car(400,side*2)
    c.helmetThrown=true
    act(c,'exit')
    const w=c.walk
    run(c,side,0,190)
    const other={...car(w.s,w.t-side),u:75*side}
    assert.equal(step(c,{},[c,other]),'hit')
    const start=side*w.t
    for(let i=0;i<135;i++){
      step(c)
      assert.ok(side*w.t<barrier(w.s,side)&&!w.safe&&w.thrown)
    }
    assert.ok(side*w.t<start-.25)
    assert.equal(w.z,0)
  }
})

test('exit avoids the wall and incoming cars, and a helmet throw cannot be replayed',()=>{
  setTrack('indy')
  const c=car(50,6.7)
  act(c,'exit')
  assert.ok(c.walk.t<c.t)
  step(c,{action:'throw',actionSeq:2,walkY:1})
  assert.equal(c.walk.yaw,0)
  assert.equal(launches,1)
  act(c,'throw',2);act(c,'throw',3)
  assert.equal(launches,1)
  act(c,'enter',4);act(c,'exit',5)
  assert.equal(c.walk.thrown,true)
  act(c,'throw',6)
  assert.equal(launches,1)
  const a=car(100,0),b={...car(100,3.4),v:48}
  assert.equal(step(a,{action:'exit',actionSeq:1},[a,b]),'exit')
  assert.ok(a.walk.t<0)
})

test('a car pinned across the Spa hairpin leaves an exit and safe return route',()=>{
  setTrack('spa')
  for(const s of [240,248,260]){
    for(let i=0;i<24;i++){
      const c=car(s,barrier(s,1)-1.5)
      c.yaw=i*Math.PI/12
      c.d.out='Wheel lost'
      assert.equal(act(c,'exit'),'exit')
      assert.ok(Foot.canEnter(c))
      if(Foot.canJump(c)){
        vault(c,2)
        assert.equal(c.walk.safe,true)
        vault(c,3)
        assert.equal(c.walk.safe,false)
      }
    }
  }
})

test('a fresh exit alone cannot restore an unrecovered helmet',()=>{
  const c=car()
  c.helmetThrown=true
  const before=launches
  act(c,'exit')
  assert.equal(c.walk.thrown,true)
  act(c,'throw',2)
  assert.equal(launches,before)
})
