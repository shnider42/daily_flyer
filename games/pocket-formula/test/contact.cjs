'use strict'
const assert = require('node:assert/strict')
const {test} = require('node:test')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

const code = ['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name =>
  readFileSync(join(__dirname, '..', 'public', name + '.js'), 'utf8')
).join('\n')
const sim = runInNewContext(code + `
;({
  collide, point, angle, barrier, simulate,
  grid(n){
    reset('medium',()=>.7,{gridSize:6})
    count=0
    for(const c of cars)c.finished=c!==me && c.id>=n-1
    return [me,...cars.slice(0,n-1)]
  }
})`)

// Project the visible corners independently of the game's contact routine.
function pose(c){
  const p=sim.point(c.s,c.t)
  return {...p,a:p.a+c.yaw}
}
function corners({x,y,a}){
  const co=Math.cos(a),si=Math.sin(a)
  return [[2.8,1.39],[2.8,-1.39],[-2.8,-1.39],[-2.8,1.39]]
    .map(([u,v])=>[x+u*co-v*si,y+u*si+v*co])
}
function separated(a,b){
  const ca=corners(a),cb=corners(b)
  return [a.a,b.a,a.a+Math.PI/2,b.a+Math.PI/2].some(axis=>{
    const project=([x,y])=>x*Math.cos(axis)+y*Math.sin(axis)
    const pa=ca.map(project),pb=cb.map(project)
    return Math.min(...pa)>Math.max(...pb)||Math.min(...pb)>Math.max(...pa)
  })
}
function clear(cars){
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const a=cars[i],b=cars[j]
    if(a.finished||b.finished)continue
    const p=pose(a),q=pose(b)
    if(Math.hypot(p.x-q.x,p.y-q.y)>7)continue
    assert.ok(separated(p,q),`cars ${a.id} and ${b.id} overlap at ${a.s}m`)
  }
}

test('inside La Source a large gap in lap distance can still be a collision',()=>{
  const pair=sim.grid(2)
  Object.assign(pair[0],{s:233,t:7,v:36})
  Object.assign(pair[1],{s:242,t:7,v:19})
  const heading=pose(pair[0]).a
  assert.ok(!separated(...pair.map(pose)))
  sim.collide()
  clear(pair)
  assert.ok(Math.abs(sim.angle(pose(pair[0]).a-heading))<1e-7)
})

test('on the outside of La Source physically clear cars keep their positions',()=>{
  const pair=sim.grid(2)
  Object.assign(pair[0],{s:239,t:-8,v:36})
  Object.assign(pair[1],{s:244,t:-8,v:19})
  clear(pair)
  const before=pair.map(pose)
  sim.collide()
  assert.deepEqual(pair.map(pose),before)
})

test('a sideways car hits the side of a visible retired car with its nose',()=>{
  const [a,b]=sim.grid(2)
  Object.assign(a,{s:75,t:-3.9,v:22,u:22,yaw:Math.PI/2})
  Object.assign(b,{s:75,t:0})
  b.d.out='Engine failure'
  sim.collide()
  clear([a,b])
  assert.ok(a.v<22 && a.d.front>0 && a.d.rear===0)
})

test('a second impact crushes a stationary wreck without moving or reclassifying it',()=>{
  const [wreck,car]=sim.grid(2)
  Object.assign(wreck,{s:70,t:0,retired:5})
  wreck.d.out='Engine failure'
  Object.assign(car,{s:64.6,t:0,v:43})
  sim.collide()
  clear([wreck,car])
  assert.ok(wreck.d.crush.some(n=>n>0))
  assert.equal(wreck.d.out,'Engine failure')
  assert.equal(wreck.s,70)
  assert.equal(wreck.v,0)
  assert.equal(wreck.impact,0)
})

test('a wall cannot absorb the space needed to separate a chain of cars',()=>{
  const cars=sim.grid(6)
  const edge=sim.barrier(40,1)-1.35
  cars.forEach((c,i)=>Object.assign(c,{s:40,t:edge-i*2.6,v:24}))
  sim.collide()
  clear(cars)
  assert.ok(cars.every(c=>Math.abs(c.t)<=edge))
})

test('opposing cars at maximum speed cannot pass through each other in a tick',()=>{
  const [a,b]=sim.grid(2)
  Object.assign(a,{s:66.15,t:0,v:91,yaw:Math.PI})
  Object.assign(b,{s:60,t:0,v:91})
  sim.simulate(1/90,0,0)
  clear([a,b])
  assert.ok(a.s>b.s && a.d.front>0 && b.d.front>0)
})

test('six-car start stays clear through the first hairpin on every physics tick',()=>{
  const cars=sim.grid(6)
  for(let i=0;i<90*18;i++){
    sim.simulate(1/90,0,1)
    clear(cars)
  }
  assert.ok(cars.some(c=>c.s>350))
})
