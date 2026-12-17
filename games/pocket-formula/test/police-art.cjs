'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const source=['driver','combat-art','police-art'].map(n=>
  require('node:fs').readFileSync(require.resolve('../public/'+n+'.js'),'utf8')).join('\n')
const load=new Function('point','ground','roadGap','CircuitArt','D','W','H',source+';return PoliceArt')
const point=(s,t)=>({s,t,a:-Math.PI/2})
const gap=(a,b)=>a.s-b.s
const roles=['patrol','interceptor','tank','block','heli']
function paint(role,{time=.3,wreck=-1,s=0,t=2,officer,shot,layer='vehicles',k=32,cr=.51,bank=.09,
  yaw=.31,kind='formula',W=1280,H=720,D=1}={}){
  const art=load(point,(cam,p)=>p.s===-128?null:
    {k,row:p.s*k,x:cam.x+p.t*k,y:cam.y-p.s*k*cam.cr},gap,{otherDeck:(cam,s)=>s===91},D,W,H)
  const u={id:5,role,hp:wreck<0?1:0,s,t,v:10,yaw,age:time,wreck,officer,shot}
  const me={kind,s:2,t:1,law:{units:[u]}}
  const before=JSON.stringify(me),cam={x:W/2,y:H/2,f:H*1.45,cr,sr:Math.sqrt(1-cr*cr),rot:.61,
    bank,hill:{projectRow:r=>r*1.02}}
  const steps=[],colors=[],check=(...v)=>{assert.ok(v.every(Number.isFinite));steps.push(v)}
  let depth=0
  const g={save(){depth++},restore(){assert.ok(--depth>=0)},
    fill(){},beginPath(){},stroke(){},closePath(){},fillText(){},fillRect:check,
    moveTo:check,lineTo:check,ellipse:check,setTransform:check,rotate:check,
    scale:check,translate:check,arc:check,
    set strokeStyle(v){colors.push(v)},set fillStyle(v){colors.push(v)}}
  art[layer](g,[me,{kind}],me,time,cam)
  assert.equal(depth,0)
  assert.equal(JSON.stringify(me),before)
  return {steps,colors}
}
test('patrol units keep silhouettes and lights legible in overhead and banked views',()=>{
  for(const view of [{},{W:428,H:926,D:2,k:21},{W:926,H:428,D:2,cr:1},{W:2560,H:1440,D:.66,k:45}]){
    const poses=new Set()
    for(const role of roles){
      const frame=paint(role,view)
      poses.add(JSON.stringify(frame.steps))
      assert.ok(frame.colors.includes('#178dff')&&frame.colors.includes('#ff3347'))
      assert.deepEqual(frame,paint(role,view))
      assert.notDeepEqual(frame,paint(role,{...view,time:.59}))
      const wreck=paint(role,{...view,wreck:.19})
      assert.ok(wreck.colors.includes('#ff6928bf')&&!wreck.colors.includes('#178dff'))
    }
    assert.equal(poses.size,5)
  }
})
test('invisible units skip their drawing and distant units spend fewer paths',()=>{
  for(const role of roles){
    for(const options of [{s:-128},{s:91},{kind:null},{s:-300},{t:300},{k:.5}]){
      assert.equal(paint(role,options).steps.length,0)
    }
    assert.ok(paint(role,{k:7}).steps.length<paint(role).steps.length)
  }
})
test('officers animate, fire and fall independently of their vehicle',()=>{
  const officer={s:3,t:2,z:0,stride:1,yaw:.2,speed:6},layer='actions'
  const shot={s:3,t:2,endS:6,endT:0,type:'pistol',age:.02,hit:true}
  const active=paint('patrol',{layer,officer})
  assert.ok(active.colors.includes('#18528c'))
  const hit=paint('patrol',{layer,officer:{...officer,hit:true,tip:.7,twist:.4}})
  assert.notDeepEqual(active.steps,hit.steps)
  const firing=paint('patrol',{layer,officer,shot})
  assert.ok(firing.colors.includes('#76ffff'))
  assert.equal(paint('patrol',{layer,officer:{...officer,s:91}}).steps.length,0)
  assert.ok(paint('tank',{layer,shot}).steps.length>0)
})
test('air and tank fire share the target but leave different mounts',()=>{
  const shot={s:0,t:2,endS:23,endT:3,type:'shell',age:.024,hit:true}
  const layer='actions'
  const tank=paint('tank',{layer,shot}),heli=paint('heli',{layer,shot:{...shot,type:'machine'}})
  assert.ok(tank.colors.includes('#ff7634'))
  assert.notDeepEqual(tank.steps[1],heli.steps[1])
  assert.deepEqual(tank.steps[2],heli.steps[2])
  assert.equal(paint('heli',{layer,shot:{...shot,age:.15}}).steps.length,0)
})
