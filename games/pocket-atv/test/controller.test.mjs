import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assign,combine,layout,profile,read,steering,label,value,family} from '../public/gamepad.js'
import {createRider,step} from '../public/physics.js'
import {createWorld} from '../public/world.js'

const device=()=>({id:'Xbox Wireless Controller',mapping:'standard',axes:[0,0,0,0],buttons:Array(17).fill(0)})
const blank={gas:false,brake:false,steer:0,lean:0}
const input=(p,t=profile(),map=layout())=>combine(blank,read(p,map,t),false)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)
const w=createWorld(2)
function tick(s,c,n=1){for(let i=0;i<n;i++)step(s,c,w,1/60)}

test('Pocket layout maps both consoles and supports remapping without duplicate controls',()=>{
  const p=device(),map=layout()
  assert.equal(family(p),'xbox')
  assert.equal(label(p,map.camera),'RB')
  assert.equal(label(p,map.gas),'RT')
  p.id='Sony DualSense Wireless Controller'
  assert.equal(family(p),'ps')
  assert.equal(label(p,map.camera),'R1')
  assert.equal(label(p,map.gas),'R2')
  assign(map,'action',map.boost)
  assert.equal(map.boost,0)
  assert.equal(map.action,2)
  assert.deepEqual(layout(JSON.parse(JSON.stringify(map))),map)
  assert.deepEqual(layout({...map,pause:2}),layout())
  assert.deepEqual(layout({...map,pause:12}),layout())
  assert.equal(profile({dead:80}).dead,7)
})
test('Speed damping eases near centre, relaxes on slides and retains full lock',()=>{
  const t=profile()
  assert.equal(steering(.06,t,40),0)
  assert.ok(steering(.4,t,36)<steering(.4,t,0))
  assert.ok(steering(.4,t,36)<steering(.4,t,36,true))
  near(steering(1,t,40),1)
  near(steering(-1,t,40),-1)
  near(steering(.4,profile({curve:0,sensitivity:100,speed:0,dead:0}),40),.4)
})
test('Independent stick dead zones, lean, swap, rear view and signed trigger axes',()=>{
  const p=device(),map=layout()
  p.axes=[.06,-.07,.08,0]
  const zero=input(p)
  near(zero.steer,0);near(zero.lean,0);near(zero.look.x,0)
  p.axes=[0,1,-1,-1,-1,1]
  map.swap=true
  assign(map,'gas','+4');assign(map,'brake','-5')
  const c=input(p,profile(),map)
  assert.ok(c.steer<=-.99&&c.lean===1&&c.look.y===1)
  near(c.gas,0);near(c.brake,0)
  p.axes[4]=.5;p.axes[5]=.5
  near(value(p,'+4'),.75);near(value(p,'-5'),.25)
  p.axes=[];near(value(p,'-5'),0)
})
test('Trigger pressure below the browser pressed threshold changes actual acceleration',()=>{
  const p=device(),s=createRider(w),f=createRider(w),idle=createRider(w)
  p.buttons[7]={pressed:false,value:.02}
  tick(idle,input(p),45)
  near(idle.speed,0)
  p.buttons[7]={pressed:false,value:.42}
  tick(s,input(p),45)
  p.buttons[7]=1
  tick(f,input(p),45)
  assert.ok(s.speed>2&&s.speed<f.speed*.6)
  const speed=s.speed
  tick(s,blank,10);assert.ok(s.speed<speed)
})
test('Brake wins with both triggers, holds at zero and reverses only after a pause',()=>{
  const p=device(),s=createRider(w),l=createRider(w)
  p.buttons[7]=1
  tick(s,input(p),60);tick(l,input(p),60)
  p.buttons[6]=.3
  tick(l,input(p),15)
  p.buttons[6]=1
  const c=input(p)
  near(c.gas,0)
  tick(s,c,15)
  assert.ok(s.speed<l.speed&&!s.drifting)
  tick(s,c,28)
  near(s.speed,0)
  tick(s,c,38)
  assert.ok(s.speed<0)
  assert.equal(s.braking,1)
  tick(s,blank)
  assert.equal(s.braking,0)
  assert.equal(s.brakeTime,0)
})
test('Touch drift, gamepad drift, automatic throttle and jump inputs stay independent',()=>{
  const p=device(),s=createRider(w)
  tick(s,combine(blank,null,true),66)
  tick(s,combine({...blank,gas:true,brake:true},null,false))
  assert.ok(s.drifting)
  p.buttons[4]=1
  tick(s,input(p));assert.ok(s.drifting)
  p.buttons[4]=0;p.buttons[0]=1
  tick(s,input(p),22)
  assert.ok(s.charge>.4&&!s.drifting)
  p.buttons[0]=0
  tick(s,input(p))
  assert.ok(s.air>0)
  p.buttons[0]=1;p.axes[1]=1
  tick(s,input(p),10)
  assert.equal(s.trick,'superman')
})
