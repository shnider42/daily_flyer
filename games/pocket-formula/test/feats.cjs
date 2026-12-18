'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=file=>readFileSync(require.resolve('../public/'+file),'utf8')
const scripts=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(scripts.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {Feats,Police,Recovery,Foot,reset,onlineRace,simulate,
    get cars(){return cars}, start(){clock=120;count=-1}, get length(){return L}}
`)()
const {Feats,Police,Recovery,Foot}=sim
const options={series:'chaos',event:'escape',track:'indy',level:'medium',players:2,drivers:[0,1],noAI:true,laps:1,gridSize:22}
const dt=1/90,idle={turn:0,throttle:0}

test('solo and players-only rooms score The Great Escape only on a legitimate finish',()=>{
  for(const online of [false,true]){
    const race=online?sim.onlineRace(options):sim.reset('medium',()=>.5,{...options,drivers:[0]})
    sim.start()
    const c=sim.cars.at(-1)
    Object.assign(c,{s:sim.length-.04,v:18,t:0})
    if(online)race.step(dt,[idle,idle])
    else sim.simulate(dt,0,0,null,idle)
    assert.equal(c.completed,1)
    assert.equal(c.feats.escape,Math.round(c.finishTime*1000))
    if(online){
      const packet=race.snapshot().cars
      assert.equal(packet.at(-1).feats.escape,c.feats.escape)
      assert.equal(packet[0].feats.escape,undefined)
    }
  }
  for(const change of [{walk:{}},{d:{out:'Disconnected'}},{completed:0},{finished:false}]){
    const c={id:0,human:true,d:{},completed:1,finished:true,finishTime:120,...change},cars=[c]
    Feats.reset(options,cars)
    Feats.step(cars,dt)
    assert.equal(c.feats.escape,undefined)
  }
})

test('casual and competitive classes never create Chaos scores',()=>{
  for(const series of ['formula','stock','chariot','bike','pod']){
    const race=sim.onlineRace({...options,series})
    assert.ok(race.snapshot().cars.every(c=>!('feats' in c)))
  }
  sim.reset('medium',()=>.5,{...options,series:'formula',mode:'sprint'})
  assert.equal(sim.cars.at(-1).feats,undefined)
})

test('completed flights, single pursuits and theft counts stay with their human seat',()=>{
  const race=sim.onlineRace({...options,event:'standard',noAI:false})
  const cars=sim.cars,c=cars.at(-1),other=cars.at(-2),bot=cars[0]
  assert.equal(cars.length,22)
  assert.ok(!bot.human&&!bot.feats)
  sim.start()
  assert.equal(Foot.startOnFoot(c,cars),'exit')
  const w=c.walk
  Object.assign(w,{z:2,chute:{},s:30,t:1,speed:5})
  c.law.stars=3
  Feats.step(cars,.1)
  w.s+=3;w.t+=4
  Feats.step(cars,.1)
  assert.equal(c.feats.flight,undefined)
  assert.equal(c.feats.pursuit,undefined)
  w.s++;w.z=0;delete w.chute
  c.law.stars=0
  Feats.step(cars,.1)
  assert.equal(c.feats.flight,600)
  assert.equal(c.feats.pursuit,200)
  c.law.stars=1
  w.speed=0
  Feats.step(cars,10)
  w.speed=4
  Feats.step(cars,.1)
  c.law.stars=0
  Feats.step(cars,.1)
  assert.equal(c.feats.pursuit,200)
  const before=race.snapshot().cars
  c.steals=2;bot.steals=4
  Feats.step(cars,.1)
  const after=race.snapshot().cars
  assert.equal(before.at(-1).feats.steals,undefined)
  assert.equal(after.at(-1).feats.steals,2)
  assert.equal(after.at(-2).feats.steals,undefined)
  assert.equal(after[0].feats,undefined)
  assert.deepEqual(other.feats,{})
})

test('a completed rescue counts once per driver, police wrecks once per disabled vehicle',()=>{
  const race=sim.onlineRace({...options,event:'standard'})
  const cars=sim.cars,[patient,c]=cars
  sim.start()
  assert.ok(Police.call(c,cars))
  const unit=c.law.units[0]
  Police.hurt(unit,.25,c)
  assert.equal(c.feats.wrecks,undefined)
  Police.hurt(unit,1,c)
  Police.hurt(unit,1,c)
  assert.equal(c.feats.wrecks,1)
  Feats.impact(c,{d:{out:'Engine fire'}},'Engine fire')
  Feats.impact(c,{ownerId:c.id,d:{out:'Engine fire'}})
  assert.equal(c.feats.wrecks,1)
  assert.ok(Foot.startOnFoot(c,cars))
  assert.ok(Foot.startOnFoot(patient,cars))
  c.rescue={}
  Object.assign(patient.walk,{hit:true,s:c.walk.s+.5,t:c.walk.t})
  assert.equal(Recovery.assist(c,patient),true)
  Recovery.step(cars,1)
  assert.equal(c.feats.rescues,undefined)
  Recovery.step(cars,.6)
  assert.equal(c.feats.rescues,1)
  Feats.rescue(c,patient)
  Feats.rescue(c,c)
  assert.equal(race.snapshot().cars.at(-1).feats.rescues,1)
  assert.deepEqual(patient.feats,{})
})

function setupUI({offline=false}={}){
  const local=new Map([['pf.records.token','a'.repeat(32)],['pf.records.alias','Pilot']])
  const storage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)}
  const timers=new Set(),requests=[]
  const fetch=async (url,opts)=>{
    requests.push({url,...opts})
    if(offline)throw Error('Offline')
    return {ok:true,json:async()=>({rows:[],personal:null})}
  }
  const load=new Function('Feats','LapRecords','localStorage','fetch','setTimeout','clearTimeout',
    read('feats-ui.js')+'\nreturn FeatsUI')
  const ui=load(Feats,require('../public/records.js'),storage,fetch,fn=>{timers.add(fn);return fn},fn=>timers.delete(fn))
  const flush=async()=>{
    for(const fn of [...timers]){timers.delete(fn);fn()}
    await new Promise(done=>setImmediate(done))
  }
  return {local,ui,flush,requests,reconnect:()=>{offline=false},record:key=>JSON.parse(local.get('pf.feats.'+key))}
}
test('local bests work privately and a slower shared escape never exposes a private score',async()=>{
  const {local,ui,flush,requests,record}=setupUI()
  local.set('pf.records.share','off')
  const c={feats:{escape:65000,steals:4}}
  ui.observe(c,'indy')
  await flush()
  assert.equal(requests.length,0)
  assert.equal(record('indy.escape').best,65000)
  assert.equal(record('indy.steals').best,4)
  local.set('pf.records.share','on')
  ui.observe(c,'indy')
  await flush()
  assert.equal(requests.length,0)
  ui.observe({feats:{escape:76000}},'indy')
  ui.observe({feats:{escape:70000}},'indy')
  await flush()
  assert.equal(requests.length,1)
  assert.deepEqual(JSON.parse(requests[0].body),{track:'indy',feat:'escape',alias:'Pilot',score:70000})
  assert.deepEqual(record('indy.escape'),{best:65000,sent:70000})
  assert.equal(requests[0].headers['X-Driver'],'a'.repeat(32))
  assert.match(requests[0].url,/\/feats$/)
  ui.observe({feats:{steals:3}},'spa')
  local.set('pf.feats.share','off')
  await flush()
  assert.equal(requests.length,1)
  assert.equal(record('spa.steals').best,3)
})

test('offline uploads retain one best per circuit and recover without a timed race write',async()=>{
  const {ui,flush,requests,record,reconnect}=setupUI({offline:true})
  ui.observe({feats:{flight:720}},'spa')
  ui.observe({feats:{flight:600}},'spa')
  await flush()
  assert.deepEqual(record('spa.flight'),{best:720,pending:{score:720,alias:'Pilot'}})
  reconnect()
  ui.observe({feats:{flight:910}},'spa')
  ui.observe({feats:{flight:810}},'lemans')
  await flush()
  assert.deepEqual(record('spa.flight'),{best:910,sent:910})
  assert.deepEqual(record('lemans.flight'),{best:810,sent:810})
  assert.equal(requests.length,3)
  assert.ok(requests.every(r=>r.url.endsWith('/feats')))
})
