import {Flight} from '../dist/flight.js'
import assert from 'node:assert/strict'
const dt=1/60,options={assist:true,shake:false,view:0},silent={fx(){},engine(){}}
function testFlight(id){
 const f=new Flight(id,options,silent)
 const stages=new Set();let min=0,max=0
 for(let j=0;j<70/dt&&!f.done;j++){
  stages.add(f.stage);min=Math.min(min,f.pos.y);max=Math.max(max,f.pos.y)
  const e=f.goal
  if(e.kind==='gate')assert.equal(e.m.position.distanceTo(e.pos),0)
  f.update(dt,{nav:true,fire:e.kind!=='gate',missile:!!f.aim},16/9)
  assert.ok(Number.isFinite(f.pos.length()))
 }
 console.log(f.spec.name,f.win?'CLEARED':'FAILED',f.time.toFixed(1),'seconds',f.points,'pts',f.step,'objectives',Math.round(f.hull),'hull',f.pos.toArray().map(Math.round),f.goal?.pos.toArray().map(Math.round))
 assert.equal(f.win,true)
 if(id!==1){
   for(const key of ['surface','core','escape','climb','carrier'])assert.ok(stages.has(key),key)
   assert.ok(min<-39&&max>=645)
 }
 f.encore()
 assert.equal(f.wave,1)
 for(const e of f.enemies.slice())if(e.goal)f.hurt(e,10000)
 assert.equal(f.wave,2)
 for(let i=0;i<32;i++)f.update(dt,{drive:1},16/9)
 assert.ok(f.goal)
 f.clear()
}
for(let id=0;id<3;id++)testFlight(id)
const f=new Flight(0,options,silent)
assert.equal(f.aim.kind,'relay')
for(let i=0;i<110;i++)f.update(dt,{fire:true},16/9)
assert.equal(f.step,1)
const before=f.shield
f.update(dt,{roll:true},16/9)
f.damage(28,f.goal.pos)
assert.equal(f.shield,before)
for(let i=0;i<60;i++)f.update(dt,{boost:true},16/9)
assert.ok(f.boost<80)
f.damage(240,f.goal.pos)
assert.equal(f.done,true)
assert.equal(f.win,false)
f.clear()

// Fly manually across each compartment boundary in both directions.
const training=new Flight(2,{...options,view:1},silent)
const tick=(controls,count=1)=>{
 for(let i=0;i<count;i++){
   training.update(dt,controls,.46)
   assert.ok(!training.env.solid(training.pos),'ship entered a solid wall')
   assert.ok(!training.env.solid(training.camera.position),'camera entered a solid wall')
 }
}
const core=training.core
assert.ok(core.shielded)
training.hurt(core,999)
assert.ok(!core.dead)
assert.ok(training.env.solid({x:0,y:-9,z:-100}))
assert.ok(!training.env.solid({x:0,y:-92,z:-100}))
assert.ok(training.obstructed(core.pos,training.pos.clone().set(0,60,-210)))
tick({lift:1},116)
assert.ok(training.pos.y>65)
assert.equal(training.guide.label,'Dive')
const plant=training.enemies.find(e=>e.kind==='reactor'&&!e.core)
training.hurt(plant,999)
assert.ok(!plant.dead)
tick({lift:-1},118)
assert.equal(training.goal,core)
tick({drive:1},96)
tick({lift:1},72)
assert.ok(training.pos.y<=-32,'passed through roof')
tick({slide:1},104)
assert.ok(training.pos.x<=73,'passed through a wall')
training.clear()
const sky=new Flight(0,options,silent)
assert.ok(sky.env.solid({x:0,y:-1,z:176}))
for(let i=0;i<339;i++)sky.update(dt,{lift:1},1.6)
assert.ok(sky.inSpace&&sky.guide.label==='Dive to surface')
for(let i=0;i<318;i++)sky.update(dt,{lift:-1},1.6)
assert.ok(!sky.inSpace&&sky.goal.kind==='relay')
sky.clear()
console.log('Manual ascent, reentry, vault collision, core shielding and chase camera passed')
