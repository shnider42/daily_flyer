import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRider,step,damage,blast,bump} from '../public/physics.js'
import {arm,job,service,shock,upkeep,swap,rise,runOver,riderless,fallen} from '../public/mayhem.js'
import {runFoot} from '../public/foot.js'

const dt=1/60,w={height:()=>0,surface:()=>'dirt',limit:440,gates:[{x:0,z:0}]}
const rider=(attrs={})=>Object.assign(createRider(w),{human:true},attrs)
function seconds(s,duration,control={},emit=()=>{}){
  for(let i=0;i<duration*60;i++){
    upkeep(s,w,dt,emit)
    step(s,s.foot?riderless(s):control,w,dt,emit)
    if(s.foot)runFoot(s,control,w,dt,emit)
  }
}

test('the throttle held before a crash cannot get a human up, including a boundary fall',()=>{
  for(const border of [true,false]){
    const s=rider({speed:30,vz:-30,z:border?-439.98:0})
    if(!border)blast(s)
    seconds(s,10,{gas:1})
    assert.ok(s.down&&s.crash)
    const pose=[s.x,s.z,s.ragX,s.ragZ,s.crashAge,s.ragY]
    seconds(s,60,{gas:1})
    assert.deepEqual([s.x,s.z,s.ragX,s.ragZ,s.crashAge,s.ragY],pose)
    assert.ok(rise(s,w,border))
    assert.ok(!s.down&&!s.crash)
    assert.equal(!!s.foot,border)
    if(s.foot)assert.equal(s.foot.down,false)
  }
})

test('abandon a powered quad and hit an opponent with it',()=>{
  const s=rider({speed:22,vz:-22}),other=rider({x:-1.44,z:-12})
  swap(s,w,true);swap(other,w,false)
  for(let i=0;i<40;i++){
    seconds(s,dt)
    runOver(other,s)
  }
  assert.ok(s.speed>22&&s.ghost>0)
  assert.ok(other.foot.tumble>0)
  seconds(s,4)
  assert.ok(fallen(s))
  assert.ok(rise(s,w,true))
  assert.equal(job(s),'Call')
  assert.ok(service(s))
  const pos=s.foot.z
  seconds(s,4)
  assert.ok(!s.air&&s.hp===100&&Math.abs(s.z-pos+5)<.1)
  assert.ok(s.foot)
  seconds(s,.35,{gas:1})
  assert.ok(swap(s,w,false))
  assert.equal(s.foot,null)
})

test('damage limits thrust, repair takes time and running cancels it',()=>{
  const s=rider(),fresh=rider()
  damage(s,66)
  seconds(s,1,{gas:1});seconds(fresh,1,{gas:1})
  assert.ok(s.speed<fresh.speed*.8)
  seconds(s,2,{brake:1,classic:true})
  swap(s,w,false)
  assert.equal(job(s),'Repair')
  assert.ok(service(s))
  seconds(s,.2,{gas:1})
  assert.equal(s.service,0)
  seconds(s,.45)
  assert.ok(service(s))
  seconds(s,1.6)
  assert.equal(s.hp,100)
  assert.ok(s.foot)
})

test('fire builds up to one explosion, damages neighbours and leaves the pilot on foot',()=>{
  const s=rider(),bystander=rider({x:5}),distant=rider({x:24}),events=[]
  assert.ok(arm(s))
  assert.ok(!arm(s))
  seconds(s,2.6)
  assert.ok(s.fire&&!s.boom)
  seconds(s,.35,{},type=>events.push(type))
  assert.ok(!s.fire&&s.boom>1.5&&s.crash)
  shock(s,bystander);shock(s,distant)
  assert.ok(bystander.hp<60&&bystander.crash)
  assert.ok(distant.hp===100&&!distant.crash)
  seconds(s,6,{},type=>events.push(type))
  assert.equal(events.filter(x=>x==='explode').length,1)
  assert.ok(s.down&&rise(s,w,false)&&s.foot&&!s.hp)
  assert.equal(job(s),'Call')
})

test('a fuse can be armed remotely but a close runner is inside its blast radius',()=>{
  const s=rider()
  swap(s,w,false)
  assert.ok(arm(s))
  seconds(s,2.83)
  shock(s,s)
  assert.ok(s.foot.tumble)
  seconds(s,7)
  assert.ok(s.foot.down)
})

test('head-on collisions can ignite both ATVs, including an unoccupied one',()=>{
  const a=rider({x:-.8,vx:38,chaos:true}),b=rider({x:.8,vx:-37,chaos:true})
  swap(b,w,false)
  bump(a,b,true);bump(b,a,true)
  assert.ok(a.fire&&b.fire)
})
