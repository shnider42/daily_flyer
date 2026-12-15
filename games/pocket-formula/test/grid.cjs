'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const sim=new Function(source+`
return {
  reset,simulate,point,position,
  get cars(){return cars},get me(){return me},
  get touching(){return contacts.size},
  start(){count=0}
}`)()
const dt=1/90

for(const track of ['spa','laguna','indy']){
  test(track+' grid slots fit the straight with the player at the back',()=>{
    for(const gridSize of [undefined,6,12,22]){
      sim.reset('medium',()=>.7,{gridSize,track})
      const n=gridSize??22
      assert.equal(sim.cars.length,n)
      assert.equal(sim.position(),n)
      assert.equal(sim.me,sim.cars.at(-1))
      assert.equal(sim.cars.filter(c=>c.human).length,1)
      assert.equal(new Set(sim.cars.map(c=>c.number)).size,n)
      for(const [i,c] of sim.cars.entries()){
        assert.equal(c.s,-7-8*i)
        assert.equal(c.t,i%2?3:-3)
        const p=sim.point(c.s,c.t)
        assert.ok(Math.abs(p.a-sim.point(0).a)<.01)
        for(const b of sim.cars.slice(0,i)){
          const q=sim.point(b.s,b.t)
          assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>7)
        }
      }
      sim.start()
      for(let i=0;i<90;i++)sim.simulate(dt,0,1)
      assert.ok(sim.cars.every(c=>c.v>7&&c.v<13))
      assert.equal(sim.touching,0)
    }
  })
  test(track+' all 21 rivals launch, pass a stationary driver and reach the flag',()=>{
    sim.reset('hardcore',()=>.7,{track})
    sim.start()
    const rivals=sim.cars.slice(0,-1)
    assert.equal(rivals.length,21)
    let overtaken=false
    for(let i=0;i<90*230&&!rivals.every(c=>c.finished);i++){
      sim.simulate(dt,0,0)
      if(i<90*24)assert.equal(sim.touching,0,'contact in the opening corners')
      if(i%90===0&&rivals.some((c,j)=>j>0&&c.s>rivals[j-1].s+6))overtaken=true
    }
    assert.ok(overtaken)
    assert.ok(rivals.every(c=>c.finished&&!c.d.out&&c.completed===1))
    assert.equal(new Set(rivals.map(c=>c.place)).size,21)
    assert.equal(sim.me.v,0)
    assert.equal(sim.me.d.body,0)
    assert.equal(sim.position(),22)
  })
}
