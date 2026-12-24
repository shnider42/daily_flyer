import { test } from 'node:test'
import assert from 'node:assert/strict'
import { courses, makeHole } from './courses.js'

test('major championship scorecards keep their published totals and order', () => {
  assert.deepEqual(courses.slice(0,4).map(c=>[c.name,c.yards,c.par]), [
    ['Augusta National',7565,72], ['Aronimink',7394,70],
    ['Shinnecock Hills',7440,70], ['Royal Birkdale',7223,70]
  ])
})

test('every hole has a playable tee, a continuous route and a puttable green', () => {
  const surfaces=new Set(['tee','green','fringe','fairway','sand','water','rough','ob'])
  assert.ok(courses.length>=36)
  for(const [ci,c] of courses.entries()){
    assert.equal(c.holes.length,18,c.name)
    assert.equal(c.holes.reduce((n,h)=>n+h.par,0),c.par)
    assert.equal(c.holes.reduce((n,h)=>n+h.yards,0),c.yards)
    for(const [hi,card] of c.holes.entries()){
      const h=makeHole(ci,hi), {x,d}=h.pin, b=h.bounds, label=c.name+' #'+(hi+1)
      assert.ok([3,4,5].includes(card.par)&&card.yards>90,label)
      assert.equal(h.lie(0,0),'tee',label)
      assert.equal(h.height(0,0),0,label)
      assert.equal(h.lie(x,d),'green',label)
      assert.ok(b.near<0&&b.far>d&&x>b.left&&x<b.right,label)
      let last=0, distance=0
      for(let i=1;i<=96;i++){
        const p=i*d/96, u=h.center(p)
        distance+=Math.hypot(d/96,u-last)
        last=u
        for(const q of [u-20,u,u+20]){
          assert.ok(surfaces.has(h.lie(q,p))&&Number.isFinite(h.height(q,p)),label)
        }
      }
      assert.ok(Math.abs(distance-card.yards)<.1,label)
      assert.ok(Math.abs(last-x)<.01,label)
      let greenSamples=0
      for(let i=-20;i<=20;i+=2)for(let j=-20;j<=20;j+=2){
        const a=x+i,t=d+j
        if(h.lie(a,t)!=='green')continue
        greenSamples++
        const dx=(h.height(a+.1,t)-h.height(a-.1,t))/.2
        const dd=(h.height(a,t+.1)-h.height(a,t-.1))/.2
        assert.ok(Math.hypot(dx,dd)<.04,label+' green slope')
      }
      assert.ok(greenSamples>=65,label+' green area')
    }
  }
})

test('a recovered round retains landmark hazards and green breaks', () => {
  const goldenBell=makeHole(0,11), island=makeHole(5,16), redan=makeHole(2,6)
  assert.equal(goldenBell.lie(0,goldenBell.pin.d-26),'water')
  for(const x of [-34,34])assert.equal(island.lie(x,island.pin.d),'water')
  assert.ok(redan.height(4,redan.pin.d-4)>redan.height(-4,redan.pin.d+4))
  for(const h of [goldenBell,island,redan,makeHole(1,16),makeHole(3,6)]){
    const copy=makeHole(h.ci,h.hi)
    for(let d=0;d<h.pin.d;d+=11){
      assert.equal(h.height(-13,d),copy.height(-13,d))
      assert.equal(h.lie(18,d),copy.lie(18,d))
    }
  }
})

test('range scoring centers are level with the mat and match all seven targets', () => {
  const r=makeHole(-1)
  assert.deepEqual(r.targets.map(t=>t.d),[50,100,150,200,250,300,350])
  for(const {x,d,r:radius} of r.targets){
    assert.equal(r.height(x,d),r.height(0,0))
    assert.equal(r.lie(x,d),'green')
    assert.equal(r.lie(x+radius+1,d),'fairway')
  }
})
