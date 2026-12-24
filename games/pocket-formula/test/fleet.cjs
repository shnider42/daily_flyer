'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,onlineRace,simulate,Foot,Kart,Fleet,hit,contactHull,footprint,overlap,collide,Police,
    get cars(){return cars},green(){count=-1;clock=10;startDuration=6}}
`)()
const dt=1/90,idle={turn:0,throttle:0}
const {Foot,Kart,Fleet}=sim
function start(series='formula',extra={}){
  const room=sim.onlineRace({series,track:'indy',level:'medium',gridSize:12,players:2,noAI:true,drivers:[0,1],footStart:true,...extra})
  sim.green()
  const cars=sim.cars,c=cars.at(-1),b=cars.at(-2)
  const tick=(n=1,input={},second={})=>{
    for(let i=0;i<n;i++)room.step(dt,[{...idle,...input},{...idle,...second}])
  }
  const press=(action,driver=c)=>{
    const cmd={action,actionSeq:driver.actionSeq+1}
    tick(1,driver===c?cmd:{},driver===c?{}:cmd)
  }
  return {room,cars,c,b,tick,press}
}

test('all vehicle classes share the service fleet and race positions stay put',()=>{
  for(const series of ['formula','stock','bike','pod','chariot','prototype','atv','rally','tuner','chaos']){
    for(const [fleet,model] of Object.entries(Fleet.models)){
      const {c,b,cars,tick,room,press}=start(series)
      const parked=[c.s,c.t,c.completed,b.s,b.t]
      press(fleet)
      if(['cruiser','helicopter'].includes(fleet)&&series!=='chaos'){assert.ok(!c.kart);continue}
      const k=c.kart
      assert.equal(k?.fleet,fleet,series)
      assert.equal(Fleet.hud(c,cars).name,model.name)
      assert.equal(Kart.roof(k),model.height)
      if(fleet==='helicopter'){press('fleetUse');tick(160)}
      tick(60,{throttle:1,turn:fleet==='helicopter'?.08:.24})
      assert.ok(k.v>0&&k.yaw>0)
      assert.equal(room.snapshot().cars[c.id].kart.fleet,fleet)
      assert.deepEqual(parked,[c.s,c.t,c.completed,b.s,b.t])
      assert.ok(!c.crew.kartBest&&!k.result)
      press('enter')
      tick(fleet==='helicopter'?350:75)
      assert.ok(!c.walk.kart&&!k.occupied)
    }
  }
})

test('competitive, disabled and timed starts block service vehicles, and a stopped DNF can board in casual',()=>{
  for(const opts of [{rules:'competitive'},{activities:false},{}]){
    const {c,press}=start('formula',{footStart:false,...opts})
    c.d.out='Chassis failure';c.retired=3;c.v=6
    press('towTruck')
    assert.ok(!c.kart)
    c.v=0
    press('towTruck')
    assert.equal(!!c.kart,!opts.rules&&opts.activities!==false)
    assert.equal(c.d.out,'Chassis failure')
  }
  sim.reset('medium',()=>.5,{series:'formula',track:'indy',mode:'trial'})
  sim.green()
  const c=sim.cars.at(-1)
  c.engineOff=true
  Foot.startOnFoot(c,sim.cars)
  Fleet.act(c,'bicycle',sim.cars)
  assert.ok(!c.kart)
})

test('crowded grids spawn four different solid vehicles without overlaps',()=>{
  for(const series of ['formula','stock','chaos']){
    const {cars}=start(series,{players:4,noAI:false,gridSize:22})
    const drivers=cars.filter(b=>b.human)
    for(const [i,c] of drivers.entries())Fleet.act(c,['fireEngine','ambulance','towTruck','safetyCar'][i],cars)
    const field=Kart.field(cars)
    assert.equal(field.length,cars.length+4)
    for(const c of drivers){
      const a=sim.footprint(c.kart)
      for(const other of field){
        if(other===c.kart)continue
        const b=sim.footprint(other)
        assert.ok(sim.overlap(a,b,b.p.x-a.p.x,b.p.y-a.p.y).depth<=0)
      }
    }
  }
})

test('solo bicycle pedals, sprints once, coasts and cannot burst into engine flames',()=>{
  sim.reset('hardcore',()=>.5,{series:'formula',track:'indy',footStart:true,gridSize:6})
  const c=sim.cars.at(-1)
  for(const b of sim.cars)if(b!==c)b.finished=true
  sim.simulate(dt,0,0,null,{actionSeq:1,action:'bicycle'})
  const k=c.kart
  assert.equal(k.fleet,'bicycle')
  for(let i=0;i<590;i++)sim.simulate(dt,0,1)
  assert.ok(k.v>8&&k.v<=11&&k.crank>0)
  for(let i=0;i<180;i++)sim.simulate(dt,0,1,null,{actionSeq:2,action:'fleetUse'})
  assert.ok(k.v>11&&k.v<=15.5&&k.beacon<=1.02)
  sim.simulate(dt,0,1,null,{actionSeq:3,action:'fleetUse'})
  assert.ok(k.beacon<=1.02)
  for(let i=0;i<140;i++)sim.simulate(dt,0,0)
  assert.ok(!k.beacon&&k.v<=11)
  k.d.random=()=>0
  sim.hit(k,'rear',1,1,69)
  assert.ok(!k.d.fire&&!k.d.blast&&!k.d.engine)
})

test('kart, fleet and Comet retain independent damage, charges and replacement delays',()=>{
  const {c,press,tick}=start()
  press('bicycle');press('fleetUse')
  c.kart.d.body=.33
  press('enter');press('kart')
  assert.ok(c.walk.kart&&!c.kart.fleet&&!c.kart.d.body)
  c.kart.d.body=.15
  press('enter');press('comet')
  assert.ok(c.kart.comet&&!c.kart.d.body)
  press('enter');press('bicycle')
  assert.equal(c.kart.d.body,.33)
  assert.ok(c.kart.gearWait>10&&!c.kart.beacon)
  c.kart.d.out='Frame bent'
  press('enter');press('kart')
  assert.equal(c.kart.d.body,.15)
  press('enter');press('bicycle')
  assert.ok(!c.walk.kart&&c.walk.notice.includes('Replacement'))
  tick(815)
  press('bicycle')
  assert.equal(c.kart.fleet,'bicycle')
  assert.ok(!c.kart.d.out)
})

test('a single safety car sets a bounded pace for humans and AI until green, even after handoffs',()=>{
  const {c,b,cars,tick,press,room}=start()
  press('safetyCar');press('safetyCar',b);press('fleetUse')
  assert.equal(Fleet.pacer(cars),c.kart)
  assert.ok(Fleet.yellow())
  assert.equal(Fleet.pacer(room.snapshot().cars).ownerId,c.id)
  press('fleetUse',b)
  assert.equal(Fleet.pacer(cars),c.kart)
  assert.ok(!b.kart.beacon&&b.kart.gearWait>49)
  assert.ok(Fleet.limit({v:42},1)<0&&Fleet.limit({v:1},1)===1)
  press('fleetUse')
  assert.ok(!Fleet.pacer(cars))
  assert.equal(Fleet.limit({v:42},1),1)
  press('enter');press('fleetUse',b)
  assert.ok(!Fleet.pacer(cars))
  tick(4500)
  press('fleetUse',b)
  assert.equal(Fleet.pacer(cars),b.kart)
  tick(1082)
  assert.ok(!Fleet.pacer(cars))
})

test('safety car slows a moving racer under full throttle and releases on disconnect',()=>{
  const {c,b,cars,tick,press}=start()
  b.walk=null;b.s=245;b.t=0;b.v=40
  press('safetyCar');press('fleetUse')
  tick(70,{}, {throttle:1})
  assert.ok(b.v<35&&b.pedal<0)
  tick(2,{disconnected:true},{throttle:1})
  assert.ok(!Fleet.pacer(cars)&&b.pedal===1)
})

function towIncident(){
  // A short grid prioritizes missing classes. Leave the Formula seat
  // for a computer driver and use a prototype and a rally car for rescue.
  const scene=start('chaos',{noAI:false,gridSize:6,drivers:[5,7]})
  const {c,cars,press}=scene
  const wreck=cars.find(v=>!v.human&&v.kind==='formula')
  assert.ok(wreck,'the damaged Formula car must be AI driven')
  for(const v of cars)if(!v.human&&v!==wreck)v.finished=true
  press('towTruck')
  Object.assign(c.kart,{s:392,t:0})
  Object.assign(wreck,{s:400,t:0,v:0,u:0,walkedOut:true,retired:5})
  Object.assign(wreck.d,{out:'Engine fire',fire:false})
  return {...scene,wreck}
}

test('a stopped truck can tow an evacuated NPC wreck only after the driver reaches safety',()=>{
  const {c,b,cars,room,press,tick,wreck}=towIncident()
  Object.assign(b.walk,{s:400,t:2.4})
  press('rescue',b)
  assert.equal(wreck.rescue.by,b.id)
  press('fleetUse')
  assert.equal(c.kart.link,null)
  press('rescue',b)
  assert.ok(wreck.rescue.body&&!wreck.rescue.safe&&wreck.rescue.by==null)
  press('fleetUse')
  assert.equal(c.kart.link,null,'dropping a casualty on the road is not an evacuation')
  assert.match(c.walk.notice,/rescue/i)
  press('rescue',b)
  tick(310,{}, {walkX:1})
  assert.ok(wreck.rescue.safe&&wreck.rescue.body.t>Foot.wall(wreck.rescue.body.s,1))
  assert.equal(Fleet.dispatch(c,cars)?.where.id,wreck.id)
  assert.match(Fleet.hud(c,cars).status,/^Ready\b/)
  press('fleetUse')
  const hooked=room.snapshot().cars
  assert.equal(hooked[c.id].kart.link,wreck.id)
  assert.equal(hooked[wreck.id].d.hookStart,400)
  press('fleetUse')
  const released=room.snapshot().cars
  assert.equal(released[c.id].kart.link,null)
  assert.equal(released[wreck.id].d.hookStart,400)
  assert.equal(c.crew.points,0)
})

test('tow status and rejected hooks explain movement, range and fire',()=>{
  const {c,cars,wreck,press}=towIncident()
  const reject=reason=>{
    c.walk.notice='';c.walk.ttl=0
    const status=Fleet.hud(c,cars).status
    assert.doesNotMatch(status,/^ready\b/i)
    assert.match(status,reason)
    press('fleetUse')
    assert.equal(c.kart.link,null)
    assert.ok(c.walk.ttl>0)
    assert.notEqual(c.walk.notice,Fleet.models.towTruck.tip)
    assert.match(c.walk.notice,reason)
  }
  wreck.v=4
  reject(/stop|mov|roll|settle|wait/i)
  wreck.v=0
  wreck.s=408
  reject(/closer|range|\d+\s*m\b/i)
  wreck.s=400
  wreck.d.fire=true
  reject(/fire|burn|extinguish|douse/i)
  wreck.d.fire=false
  c.kart.v=3
  reject(/stop|brake|slow/i)
})

test('a taut cable pulls a genuine wreck clear, preserves DNF and pays once',()=>{
  const {c,b,cars,tick,press,room}=start()
  press('towTruck');press('fleetUse')
  assert.equal(c.kart.link,null)
  c.d.out='Engine fire';c.d.fire=true
  press('fleetUse')
  assert.equal(c.kart.link,null)
  c.d.fire=false
  assert.equal(Fleet.dispatch(c,cars).where,c)
  press('fleetUse')
  assert.equal(c.kart.link,c.id)
  const link=room.snapshot().cars[c.id].kart
  assert.ok(link.end&&!link.load)
  const original=c.t
  tick(335,{throttle:.9})
  assert.ok(c.t>original+1&&c.d.out==='Engine fire')
  assert.equal(c.crew.points,4)
  assert.equal(c.kart.link,null)
  const cleared=room.snapshot().cars[c.id].d
  assert.equal(cleared.cleared,true)
  assert.equal(cleared.hookStart,c.d.hookStart)
  assert.equal(c.completed+b.completed,0)
  press('fleetUse')
  assert.equal(c.kart.link,null)
  assert.equal(c.crew.points,4)
  assert.ok(Kart.field(cars).includes(c))
})

test('only one hook per wreck, and a stopped truck can release the cable manually',()=>{
  const {c,b,press,room}=start()
  press('towTruck');press('towTruck',b)
  c.d.out='Frame bent'
  press('fleetUse');press('fleetUse',b)
  assert.equal(c.kart.link,c.id)
  assert.equal(b.kart.link,null)
  press('fleetUse')
  assert.equal(room.snapshot().cars[c.id].kart.end,null)
  assert.equal(c.crew.points,0)
})

test('fire engine, ambulance and cruiser act only within reach and retain real damage or wanted level',()=>{
  const {b,c,press,cars,tick}=start('chaos')
  press('fireEngine')
  b.d.out='Engine fire';b.d.fire=true;b.s+=80
  assert.equal(Fleet.dispatch(c,cars).where,b)
  press('fleetUse')
  assert.equal(b.d.fire,true)
  b.s-=80
  press('fleetUse')
  assert.ok(!b.d.fire&&c.kart.end&&c.kart.beacon)
  assert.equal(Fleet.dispatch(c,cars),undefined)
  assert.equal(b.d.out,'Engine fire')
  assert.equal(c.crew.points,3)
  press('enter');press('ambulance')
  Foot.knock(b,cars,{s:b.walk.s-10,t:b.walk.t})
  tick(131)
  Object.assign(b.walk,{s:c.kart.s+8,t:c.kart.t})
  press('fleetUse')
  assert.ok(b.walk.hit)
  b.walk.s=c.kart.s+4.5
  press('fleetUse')
  assert.ok(!b.walk.hit&&b.walk.shield>2.8)
  assert.equal(b.d.out,'Engine fire')
  assert.equal(c.crew.points,9)
  press('enter');press('cruiser');press('fleetUse')
  assert.ok(!c.kart.beacon&&!b.law.stars)
  sim.Police.provoke(b)
  press('fleetUse')
  assert.ok(c.kart.beacon&&b.law.stars===1)
  assert.ok(b.law.notice.includes('Cruiser'))
  assert.ok(b.law.units.length<=1)
})

test('Chaos volunteers choose each real input and release the tow on the shoulder',()=>{
  for(const fleet of Object.keys(Fleet.models)){
    const {c,b,cars,tick}=start('chaos',{noAI:false,footStart:false})
    const a=cars[0]
    for(const j of cars)if(j!==a&&j!==b&&j!==c)j.finished=true
    Object.assign(a,{s:400,t:0,v:0,u:0,retired:4})
    a.d.out='Chassis failure'
    Object.assign(c,{s:780,t:2,engineOff:true})
    Object.assign(b,{s:508,t:2,engineOff:true,retired:1})
    if(fleet==='safetyCar')b.d.out='Frame bent'
    if(fleet==='fireEngine'){b.s=411;b.d.out='Engine fire';b.d.fire=true}
    if(fleet==='ambulance'){
      b.s=418
      Foot.startOnFoot(b,cars)
      Object.assign(b.walk,{s:405,t:3,hit:true,fall:1.4,tip:1,twist:1,rehits:0})
      b.d.out='Driver hit'
    }
    if(fleet==='cruiser'){b.s=439;sim.Police.provoke(b)}
    Foot.startOnFoot(a,cars)
    a.walkedOut=true
    a.outing={age:.36,turn:1,roll:fleet==='helicopter'?.6:fleet==='bicycle'?.58:.52,retry:0,drive:{},warned:true}
    assert.ok(!Fleet.volunteer(a,{...a.outing,roll:.1},cars))
    const uses=[]
    for(let i=0;i<285;i++){
      tick()
      if(a.outing?.drive.action)uses.push(a.outing.drive.action)
    }
    assert.equal(a.kart.fleet,fleet)
    assert.ok(uses.includes(fleet))
    assert.equal(uses.filter(n=>n==='fleetUse').length,1)
    assert.ok(!b.kart&&!c.kart&&!a.completed)
    if(fleet==='towTruck'){
      tick(235)
      assert.equal(a.crew.points,4)
      assert.ok(!a.kart.occupied)
    }
  }
})

test('an existing volunteer or approaching traffic keeps a second volunteer on foot',()=>{
  for(const traffic of [false,true]){
    const {c,b,cars,tick,press}=start('chaos',{noAI:false,footStart:false})
    const a=cars[0]
    for(const j of cars)if(j!==a&&j!==c&&j!==b)j.finished=true
    Object.assign(a,{s:400,t:0,v:0,u:0,retired:4})
    a.d.out='Chassis failure'
    Foot.startOnFoot(a,cars)
    a.walkedOut=true
    a.outing={age:.36,turn:1,roll:.52,retry:0,drive:{},warned:true}
    Object.assign(c,{s:842,t:2,engineOff:true})
    Object.assign(b,{s:785,t:3})
    if(traffic)Object.assign(b,{s:a.walk.s-12,t:a.walk.t,v:32})
    else{
      Foot.startOnFoot(c,cars)
      press('safetyCar')
      assert.ok(c.kart.occupied)
    }
    tick()
    assert.ok(a.outing.dispatch&&!a.kart)
  }
})

test('a bicycle takes more of a rear impact than a recovery truck',()=>{
  function contact(type){
    const {c,b,press}=start('formula',{level:'basic'})
    press(type)
    const k=c.kart
    Object.assign(b,{walk:null,s:k.s-sim.contactHull(k).length-sim.contactHull(b).length+.12,
      t:k.t,yaw:0,v:8,engineOff:false})
    sim.collide()
    return k.impact
  }
  assert.ok(contact('bicycle')>contact('towTruck'))
})

test('every chassis renders its network pose at distance, on a bank and from above',()=>{
  const art=new Function('module',source+'\n;'+read('fleet-art.js')+'\n;'+read('cars.js')+'\n;return CarArt')()
  const trace=(...args)=>assert.ok(args.every(Number.isFinite))
  const noop=()=>{}
  let depth=0
  const g={save(){depth++},restore(){depth--},fill:noop,beginPath:noop,stroke:noop,closePath:noop,
    moveTo:trace,lineTo:trace,arc:trace,fillRect:trace,translate:trace,scale:trace,fillText:noop}
  for(const type of Object.keys(Fleet.models)){
    const {room,c,press}=start('chaos')
    press(type)
    const k=room.snapshot().cars[c.id].kart
    k.beacon=1;k.end={x:-.4,y:6}
    for(const cr of [1,.54])for(const size of [5,28]){
      const cam={cr,sr:Math.sqrt(1-cr*cr),f:960,x:0,y:0}
      art.draw(g,k,.24,{cam,rotation:.37,center:{x:0,y:0,k:size,z:1}})
      assert.equal(depth,0)
    }
  }
})

test('solo pilot can hover, back up, abort a landing, climb and land without scoring laps',()=>{
  sim.reset('medium',()=>.5,{series:'chaos',track:'indy',footStart:true,gridSize:22})
  const c=sim.cars.at(-1)
  const parked=[c.s,c.t,c.completed]
  const hold=(n,turn=0,throttle=0,boost=false)=>{
    for(let i=0;i<n;i++)sim.simulate(dt,turn,throttle,null,{boost})
  }
  const send=action=>sim.simulate(dt,0,0,null,{action,actionSeq:c.actionSeq+1})
  send('helicopter')
  const k=c.kart
  assert.equal(k.fleet,'helicopter')
  const start=k.s
  hold(45,1,1)
  assert.equal(k.s,start)
  send('fleetUse')
  hold(200)
  assert.equal(k.z,8)
  hold(90,0,-1)
  assert.ok(k.reverse&&k.s<start-4)
  hold(100)
  assert.equal(k.v,0)
  send('fleetUse')
  hold(50)
  assert.ok(k.landing&&k.vz<0)
  send('fleetUse')
  hold(100)
  assert.ok(k.z>3&&k.z<8&&!k.vz&&!k.landing)
  hold(320,0,0,true)
  assert.equal(k.z,16)
  hold(80)
  assert.equal(k.z,16)
  // Use the inside lane so the last chariot can pass on the outside
  // throughout the descent. Blocked landings are exercised below.
  k.s=101;k.t=-6
  hold(110)
  send('fleetUse')
  hold(420)
  assert.equal(k.z,0)
  assert.equal(k.occupied,true)
  send('kart')
  assert.ok(!k.occupied&&!c.walk.kart)
  assert.deepEqual([c.s,c.t,c.completed],parked)
})

test('a pilot can overfly a runner and a parked car but cannot land on either or outside the rail',()=>{
  const {c,b,cars,tick,press}=start('chaos')
  press('helicopter')
  press('fleetUse')
  tick(200)
  const k=c.kart
  Object.assign(b.walk,{s:70,t:0})
  for(const point of [b,b.walk,{s:148,t:13}]){
    Object.assign(k,{s:point.s,t:point.t})
    assert.equal(Foot.contact(k.s,k.t,cars),point===b?'blocked':null)
    press('kart')
    tick(220)
    assert.ok(k.blocked&&k.z>3&&!k.landing&&!k.stopping&&k.occupied)
    assert.ok(!b.walk.hit&&!b.d.body)
    tick(60,{turn:-.22,boost:true})
    assert.ok(!k.blocked)
    tick(100)
  }
  k.t=2;k.s=215
  press('kart')
  tick(400)
  assert.ok(!k.occupied&&!k.z&&!c.walk.kart)
})

test('a disabled aircraft loses lift and settles before exit, then uses the fleet replacement delay',()=>{
  const {c,tick,press}=start('chaos')
  press('helicopter')
  tick(390,{boost:true})
  const k=c.kart
  k.s=115;k.t=0
  k.d.out='Engine failure'
  press('kart')
  tick(45)
  assert.ok(c.walk.kart&&k.z>0&&k.vz<0)
  tick(225)
  assert.ok(!k.occupied&&!c.walk.kart&&!k.z&&k.engineOff)
  press('helicopter')
  assert.ok(!c.walk.kart&&c.walk.notice.includes('Replacement'))
  tick(820)
  press('helicopter')
  assert.ok(c.walk.kart&&c.kart!==k&&!c.kart.d.out)
})
