'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=readFileSync(require.resolve('../public/track.js'),'utf8')
const {worldTracks,setTrack,isStage,wrap,at,point,mapTransform,trackSurface,trackJump}=new Function(source+`
  return {worldTracks,setTrack,isStage,wrap,at,point,mapTransform,trackSurface,trackJump}`)()

for(const [id,L] of Object.entries({spruce:3540,arroyo:4200,fjord:4860})){
  const layout=worldTracks[id]
  test(id+' has a distinct finish and straight runout, with no crossings or seams',()=>{
    setTrack(id)
    assert.equal(isStage(),true)
    assert.equal(layout.length,L)
    assert.equal(wrap(-1),0)
    assert.equal(wrap(L+1),L)
    assert.ok(Math.hypot(at(L).x-at(0).x,at(L).y-at(0).y)>1500)
    for(const [edge,d] of [[0,-325.5],[L,325.5]]){
      const p=at(edge),q=point(edge+d)
      assert.ok(Math.abs(p.x+d*Math.cos(p.a)-q.x)<1e-8)
      assert.ok(Math.abs(p.y+d*Math.sin(p.a)-q.y)<1e-8)
      assert.equal(p.height,q.height)
      assert.equal(trackSurface(edge+d),p.surface)
    }
    // Include the camera approach and the finish runout in crossing checks.
    for(let i=-330;i<L+330;i+=10){
      const p=at(i)
      for(let j=i+100;j<=L+330;j+=10){
        const q=at(j)
        assert.ok((p.x-q.x)**2+(p.y-q.y)**2>60**2)
      }
    }
    let dx,dy,scale,rotation
    mapTransform({rotate(a){rotation=a},scale(k){scale=k},translate(x,y){dx=x;dy=y}})
    for(let s=0;s<=L;s++){
      const p=at(s),q=at(s+1)
      assert.ok(Math.abs(Math.hypot(q.x-p.x,q.y-p.y)-1)<1e-8)
      assert.ok(p.section&&p.safe>0&&p.safe<=p.limit)
      assert.ok(Math.abs(p.grade)<.2&&Math.abs(p.vertical)<.014)
      assert.ok(Math.abs(p.k)<.032&&Math.abs(p.k-q.k)<.0012)
      const x=(p.x+dx)*scale,y=(p.y+dy)*scale
      assert.ok(Math.abs(x*Math.cos(rotation)-y*Math.sin(rotation))<114)
      assert.ok(Math.abs(x*Math.sin(rotation)+y*Math.cos(rotation))<134)
    }
  })

  test(id+' braking lookahead ends at the finish control',()=>{
    setTrack(id)
    for(let s=0;s<=L;s+=17){
      const p=at(s)
      let limit2=p.limit**2
      for(let j=4;j<=328&&s+j<=L;j+=4){
        const q=at(s+j)
        limit2=Math.min(limit2,q.limit**2+23*j+2*9.81*(q.height-p.height))
      }
      assert.equal(p.safe,Math.min(p.limit,Math.sqrt(limit2)))
    }
    assert.equal(at(L).safe,89)
  })

  test(id+' notes match the turn directions, terrain boundaries and jump lips',()=>{
    setTrack(id)
    const {notes,jumps,surfaces,sections}=layout
    assert.deepEqual(notes.at(-1),{s:L,type:'finish'})
    assert.ok(notes.every((n,i)=>i===0||n.s>notes[i-1].s))
    const turns=notes.filter(n=>n.type==='turn')
    assert.equal(turns.length,sections.reduce((n,row)=>n+row.length-2,0))
    for(const n of turns){
      assert.equal(n.s,n.apex-Math.floor(n.span/2))
      assert.ok(n.grade>=1&&n.grade<=6)
      assert.equal(Math.sign(at(n.apex).k),n.dir==='right'?1:-1)
    }
    assert.deepEqual(notes.filter(n=>n.type==='surface').map(n=>[n.s,n.surface]),surfaces.slice(1))
    for(const [s,surface] of surfaces.slice(1)){
      assert.notEqual(trackSurface(s-.01),surface)
      assert.equal(trackSurface(s),surface)
    }
    assert.deepEqual(notes.filter(n=>n.type==='jump').map(n=>n.s),jumps.map(([s])=>s))
    for(const [s,slope] of jumps){
      assert.ok(at(s).grade>.07&&at(s).vertical<0)
      for(let i=0;i<=60;i++)assert.ok(Math.abs(at(s+i).k)<1e-8)
      assert.equal(trackJump(s-.01),0)
      assert.equal(trackJump(s),slope)
      assert.equal(trackJump(s+5.99),slope)
      assert.equal(trackJump(s+6),0)
      assert.equal(trackJump(s+L),0)
    }
  })
}

test('switching between cached circuits and stages restores their distance rules',()=>{
  setTrack('spruce')
  const finish=at(3540),runout=point(3570)
  setTrack('mesa')
  assert.equal(isStage(),false)
  assert.equal(at(3120),at(0))
  assert.equal(trackJump(3120+164),.18)
  setTrack('spruce')
  assert.equal(at(3540),finish)
  assert.deepEqual(point(3570),runout)
})
