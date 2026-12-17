'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear','foot',
  'midway','freeride','kart','rescue','recovery','temper','rockets','music','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,Foot,TrackCrew,outsideWall,get cars(){return cars}}
`)()
const {Foot,TrackCrew,outsideWall}=sim,dt=1/90
function setup(track,s=600,dir,series='formula'){
  sim.reset('medium',()=>.9,{track,series,footStart:true})
  const c=sim.cars.at(-1),w=c.walk,side=dir||outsideWall(s)
  Object.assign(w,{s,t:side*(Foot.wall(s,side)-1)})
  function move(n,x=0,y=0,action){
    for(let i=0;i<n;i++)Foot.step(c,dt,{walkX:x,walkY:y,action,actionSeq:c.actionSeq+1},sim.cars)
  }
  function vault(){
    assert.ok(Foot.canJump(c))
    move(1,0,0,'jump');move(60)
    assert.ok(w.safe&&!w.jump&&!w.gust)
  }
  return {w,c,move,vault,side}
}
for(const series of ['formula','stock']){
  test(series+' returns over the outer rail in a loose double somersault on every circuit',()=>{
    for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      const {c,w,side,move,vault}=setup(track,600,null,series)
      const parked=c.s
      c.d.body=.24
      vault()
      move(135,side)
      assert.ok(!w.gust&&w.safe)
      move(5,side)
      assert.ok(w.gust&&w.gust.startT*side>Foot.wall(w.s,side)+12.99)
      let peak=0,spin=0,heightAtWall=0,bounced=false
      while(w.gust){
        assert.ok(w.safe&&!w.hit&&!Foot.canJump(c)&&!Foot.canEnter(c))
        assert.ok(w.bones.length===45&&w.bones.every(Number.isFinite))
        assert.ok(Math.abs(w.bones[2]/100-w.z)<1)
        peak=Math.max(peak,w.z)
        if(Math.abs(w.t*side-Foot.wall(w.s,side))<.18)heightAtWall=w.z
        if(w.gust.age>w.gust.air&&w.z>1)bounced=true
        spin=Math.max(spin,Math.abs(w.tip))
        assert.ok(w.gust.age<3.2)
        move(1,side,1,'return')
      }
      assert.ok(peak>11.9&&spin>8&&heightAtWall>6&&bounced,track)
      assert.ok(w.t*side<0&&!w.safe&&!w.hit&&!w.rig&&!w.bones&&!w.z&&w.shield===2)
      assert.equal(c.d.out,'')
      assert.equal(c.s,parked)
      assert.equal(c.d.body,.24)
      const t=w.t
      move(181,side)
      assert.ok((w.t-t)*side>5&&!w.shield)
      Foot.knock(c,sim.cars,{s:w.s-2,t:w.t})
      assert.ok(w.hit&&w.rig&&!w.gust)
    }
  })
}
test('infield, pit ledge, ride drop-off, crossing and assisted jumps retain a sheltered strip',()=>{
  for(const args of [['indy',400,-1],['spa',400,1],['laguna',10,1],['suzuka',2580,-1],['suzuka',4790,1]]){
    const {w,move,vault,side}=setup(...args)
    vault();move(360,side)
    assert.ok(w.safe&&!w.gust&&side*w.t-Foot.wall(w.s,side)<=3.201)
  }
  for(const byRide of [true,false]){
    const {w,c,move,side}=setup('indy')
    if(byRide)TrackCrew.drop(w)
    else{c.takeoff=-1;c.landing=1.5;w.jump=.001}
    move(400,side)
    assert.ok(w.safe&&!w.gust&&!w.outer)
  }
})
test('only net outward movement counts, across both lobes and a lap seam',()=>{
  for(const [track,s] of [['indy',-2],['suzuka',580],['suzuka',3620]]){
    const {w,c,side,move,vault}=setup(track,s)
    vault();move(90,side);move(480);move(90,0,1)
    assert.ok(!w.gust&&w.safe&&!Foot.canJump(c))
    move(110,-side)
    assert.ok(!w.gust&&Foot.canJump(c))
    move(1,0,0,'jump');move(60)
    assert.ok(!w.safe&&!w.outer)
    vault();move(140,side)
    assert.ok(w.gust)
  }
})
