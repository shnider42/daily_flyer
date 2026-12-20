'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=['football','driver','recovery-art','football-art']
  .map(file=>readFileSync(require.resolve('../public/'+file+'.js'),'utf8')).join('\n')
const {Football,FootballArt,DriverArt}=new Function(`
  const W=390,H=844,D=2
  const point=(s,t)=>({x:t,y:-s,a:-Math.PI/2})
  const ground=(cam,p)=>({x:cam.x+p.x*cam.k,y:cam.y+p.y*cam.k*cam.cr,k:cam.k})
  const project=()=>true,roadGap=(a,b)=>a.s-b.s
  const CircuitArt={otherDeck:cam=>cam.hide},Rescue={busy:()=>false}
  ${code}
  return {Football,FootballArt,DriverArt}
`)()
const cam={x:195,y:422,k:19,sr:.8,cr:.6,rot:0,f:1900,p:{x:0,y:0},radius:55}
function world(){
  const me={id:0,number:'1',human:true,color:'#fff',walk:{s:0,t:0,yaw:0,post:{}}}
  const bots=Array.from({length:9},(_,i)=>({
    id:40+i,number:String((i<4?11:46)+i),footballPlayer:true,accent:i<4?'#e4fdff':'#ffefbe',color:Football.colors[+(i>=4)],
    walk:{s:i+1,t:1,yaw:0,z:0,speed:0,stride:0}
  }))
  me.football={match:{s:0,t:0,half:19,width:7,score:[0,0],age:1,grace:0,call:0,possession:0,
    phase:'live',qb:0,receiver:43,players:[0,...bots.map(c=>c.id)],line:0},
    ball:{owner:0,s:.34,t:.28,z:1.08,yaw:0},bots}
  return [me]
}
function paint(cars,layer,cam,me=cars[0]){
  const commands=[],colors=[],labels=[],tags=[]
  let depth=0,tx,ty
  const draw=(...args)=>{assert.ok(args.every(Number.isFinite));commands.push(args)}
  const g={beginPath(){},closePath(){},fill(){},stroke(){},
    fillText(s){labels.push(s);if(/^(YOU|QB|BALL|#\d+)$/.test(s))tags.push({label:s,x:tx/2,y:ty/2})},
    save(){depth++},restore(){assert.ok(--depth>=0)},
    setTransform(...args){draw(...args);tx=args[4];ty=args[5]},rotate:draw,
    moveTo:draw,lineTo:draw,quadraticCurveTo:draw,ellipse:draw,arc:draw,
    translate:draw,scale:draw,fillRect:draw,
    set strokeStyle(s){colors.push(s)},set fillStyle(s){colors.push(s)}}
  const before=JSON.stringify(cars)
  if(layer==='driver')DriverArt.draw(g,me,.2,cam,me.walk,cars)
  else FootballArt[layer](g,cars,me,.2,cam)
  assert.equal(depth,0)
  assert.equal(JSON.stringify(cars),before)
  return {commands,colors,labels,tags}
}

test('field, runner and pass marks survive a room snapshot and stay off the other deck',()=>{
  const cars=world(),f=cars[0].football
  for(const camera of [cam,{...cam,sr:0,cr:1},{...cam,bank:-.15,k:10}]){
    const {labels,colors}=paint(cars,'field',camera)
    assert.ok(labels.includes('CYAN')&&labels.includes('ORANGE')&&labels.includes('20'))
    assert.ok(Football.colors.every(c=>colors.includes(c)))
    const runners=paint(cars,'draw',camera)
    assert.ok(runners.colors.includes('#dcff39'),'receiver selected')
    assert.ok(!paint(cars,'draw',camera,{id:1}).colors.includes('#dcff39'),'driver sees no pass aid')
    assert.deepEqual(runners,paint([{...cars[0],football:Football.unpack(Football.snapshot(cars))}],'draw',camera))
    f.match.passed=true
    assert.ok(!paint(cars,'draw',camera).colors.includes('#dcff39'),'no second pass')
    f.match.passed=false
    for(const layer of ['field','draw'])assert.equal(paint(cars,layer,{...camera,hide:true}).commands.length,0)
  }
})
test('set and live show the chosen number and passing direction only to the quarterback',()=>{
  const cars=world(),f=cars[0].football,m=f.match
  Object.assign(f.bots[3].walk,{s:8,t:-4})
  const teammate=f.bots[1]
  for(const phase of ['set','live']){
    m.phase=phase
    assert.deepEqual(paint(cars,'draw',cam).tags.map(t=>t.label),['YOU','#14'])
    assert.ok(paint(cars,'field',cam).colors.includes('#dcff39cf'))
    assert.deepEqual(paint(cars,'draw',cam,teammate).tags.map(t=>t.label),['YOU','QB'])
    assert.ok(!paint(cars,'field',cam,teammate).colors.includes('#dcff39cf'))
    assert.equal(paint(cars,'draw',cam,{id:8,walk:{}}).tags.length,0)
  }
  m.receiver=40
  Object.assign(f.bots[0].walk,{s:-6,t:0})
  const [self,target]=paint(cars,'draw',cam).tags
  assert.equal(target.label,'#11')
  assert.ok(Math.abs(target.y-self.y)>17,'labels stay apart when the receiver crosses behind the QB')
  for(const phase of ['break','final']){
    m.phase=phase;f.ball=null
    assert.deepEqual(paint(cars,'draw',cam).tags.map(t=>t.label),['YOU'])
    assert.ok(!paint(cars,'field',cam).colors.includes('#dcff39cf'))
  }
})
test('the AI signals a live read and the carrier marker changes after a catch',()=>{
  const cars=world(),f=cars[0].football,m=f.match
  m.phase='set';m.qb=f.ball.owner=40
  Object.assign(f.bots[3].walk,{s:10,t:0})
  assert.ok(!paint(cars,'field',cam).colors.includes('#dcff39cf'))
  m.phase='live'
  assert.ok(paint(cars,'field',cam).colors.includes('#dcff39cf'))
  assert.deepEqual(paint(cars,'draw',cam).tags.map(t=>t.label),['YOU','QB'])
  m.passed=true;f.ball.owner=m.receiver
  assert.ok(!paint(cars,'field',cam).colors.includes('#dcff39cf'))
  assert.deepEqual(paint(cars,'draw',cam).tags.map(t=>t.label),['YOU','BALL'])
})
test('carry, throw, flight and stretcher handles use separate poses',()=>{
  const cars=world(),me=cars[0],f=me.football
  const carry=paint(cars,'driver',cam)
  f.ball={s:3,t:2,yaw:0,z:2,owner:null,flight:{from:0,to:41,age:.2,duration:.7,s:6,t:2}}
  const release=paint(cars,'driver',cam)
  assert.notDeepEqual(release.commands,carry.commands)
  const spiral=paint(cars,'draw',cam)
  f.ball.flight.age=.4
  assert.notDeepEqual(spiral.commands,paint(cars,'draw',cam).commands)
  f.ball=f.match=null
  const neutral=paint(cars,'driver',cam)
  assert.notDeepEqual(neutral.commands,release.commands)
  me.walk.handles=1
  assert.notDeepEqual(neutral.commands,paint(cars,'driver',cam).commands)
  f.bots=[{...f.bots[0],walk:{s:0,t:0,hit:true},recovery:{truck:{stage:'carry'}}}]
  assert.equal(paint(cars,'draw',cam).commands.length,0,'patient is drawn on the stretcher only')
})
