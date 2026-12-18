'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=readFileSync(require.resolve('../public/track.js'),'utf8')
const {setTrack,at,mapTransform,angle,barrier,trackCache,current}=new Function(source+`
  return {setTrack,at,mapTransform,angle,barrier,trackCache,current:()=>road}`)()
const newCourses={mugello:5245,lemans:13626,isleman:60725,canyon:6850,foundry:5390}
const turns=(...positions)=>positions.map(s=>Math.sign(at(s).k))

for(const [track,length] of Object.entries(newCourses)){
  test(track+' closes at metre spacing, clears both pit layouts and fits the HUD',()=>{
    setTrack(track)
    assert.equal(current().length,length)
    let dx,dy,scale,rotation,winding=0
    const radius=130*mapTransform({
      rotate(a){rotation=a},scale(k){scale=k},translate(x,y){dx=x;dy=y}
    })*scale
    for(const [s,p] of current().entries()){
      const q=at(s+1)
      assert.ok(Math.abs(Math.hypot(q.x-p.x,q.y-p.y)-1)<.0001)
      assert.ok(p.section&&p.safe>0&&p.safe<=p.limit)
      assert.ok(Math.abs(p.grade)<.11&&Math.abs(p.vertical)<.0015)
      assert.ok(Math.abs(p.vertical-q.vertical)<.0001)
      winding+=angle(q.a-p.a)
      const x=(p.x+dx)*scale,y=(p.y+dy)*scale
      assert.ok(Math.abs(x*Math.cos(rotation)-y*Math.sin(rotation))+radius<130)
      assert.ok(Math.abs(x*Math.sin(rotation)+y*Math.cos(rotation))+radius<150)
      for(const side of [-1,1])assert.ok(Math.abs(barrier(s,side)-barrier(s+1,side))<.38)
    }
    assert.ok(Math.abs(winding-2*Math.PI)<1e-6)
    for(let s=-262;s<=165;s++){
      assert.ok(Math.abs(at(s).k)<1e-8)
      assert.equal(barrier(s,-1),12.6)
      assert.equal(barrier(s,1),12.6)
    }
  })
}

test('Mugello descends from Poggio Secco, climbs the double right and loops back through Bucine',()=>{
  setTrack('mugello')
  assert.deepEqual(turns(748,971,1107,1519,1622,1964,2126,2443,2690,3050,3190,3654,3901,4005,4527),
    [1,-1,1,-1,1,1,-1,1,1,1,-1,1,-1,1,-1])
  assert.ok(at(1107).height-at(2380).height>37)
  assert.ok(at(1964).grade<-.06&&at(2690).grade>.07)
})
test('Le Mans has opposing Mulsanne chicanes, Indianapolis, Arnage and both Ford chicanes',()=>{
  setTrack('lemans')
  for(const s of [2650,4500,6200]){
    assert.equal(at(s).section,'Mulsanne Straight')
    assert.ok(at(s).safe>88)
  }
  assert.deepEqual(turns(3510,3608,3718,5370,5473,5579),[1,-1,1,-1,1,-1])
  assert.deepEqual(turns(8890,9050,9550,12955,13039,13171,13252),[1,-1,1,-1,1,-1,1])
  assert.ok(at(9550).limit<at(9050).limit)
})
test('Isle of Man drops down Bray Hill and climbs from Ramsey to the Mountain summit',()=>{
  setTrack('isleman')
  assert.ok(at(930).grade<-.095)
  assert.deepEqual(turns(2050,2685,2810,12400,39400,41780,60080),[1,-1,1,1,-1,1,1])
  assert.ok(at(27470).vertical<-.001&&at(31500).safe>88)
  assert.ok(at(50500).height-at(38450).height>421)
  assert.equal(at(60100).section,'Governor’s Bridge')
})
test('canyon rewards top speed through Sun Gate, foundry brakes for the first switchback',()=>{
  setTrack('canyon')
  assert.ok(at(300).safe>88&&at(3150).height>99&&at(4670).grade<-.09)
  setTrack('foundry')
  assert.ok(at(800).limit<29&&at(1900).grade>.08&&at(3990).grade<-.08)
})

test('bounded lap cache and sliding braking window match direct lookahead, including over the timing line',()=>{
  for(const track of ['spa','laguna','nord','indy','talladega','suzuka','imola','monaco','sonoma',...Object.keys(newCourses)]){
    setTrack(track)
    const samples=[...trackCache.values()].reduce((n,c)=>n+c.road.length,0)
    assert.ok(samples<=72000)
    for(let s=-330;s<current().length;s+=17){
      const p=at(s)
      let limit2=p.limit**2
      for(let j=4;j<=328;j+=4){
        const q=at(s+j)
        limit2=Math.min(limit2,q.limit**2+23*j+2*9.81*(q.height-p.height))
      }
      assert.equal(p.safe,Math.min(p.limit,Math.sqrt(limit2)))
    }
  }
  const earlier=current()
  setTrack('spa')
  setTrack('foundry')
  assert.equal(current(),earlier)
})
