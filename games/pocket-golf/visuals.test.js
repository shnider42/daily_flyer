import test from 'node:test'
import assert from 'node:assert/strict'
import {courses,makeHole} from './courses.js'
import {environment} from './environments.js'
import {skyline} from './horizons.js'
import {Color} from 'three'
import {AUTO,AutoResolution,pixelScale} from './resolution.js'
import {defaults} from './round.js'

test('every course and the range have usable colors, turf and a finite single-batch horizon',()=>{
  class Batch {
    colors=[];positions=[]
    display(world,unlit){
      assert.equal(unlit,true)
      assert.ok(this.positions.length>0&&this.positions.length<90000)
      assert.equal(this.positions.length,this.colors.length)
      assert.equal(this.positions.length%9,0)
      assert.ok(this.positions.every(Number.isFinite)&&this.colors.every(Number.isFinite))
      world.push(this)
    }
  }
  for(let ci=-1;ci<courses.length;ci++){
    const site=environment(ci)
    for(const key of ['fair','rough','green','sand','native','water','blue','haze']){
      assert.ok(Number.isInteger(site[key])&&site[key]>=0&&site[key]<=0xffffff)
    }
    assert.ok(site.margin>0&&site.mowing.every(Number.isFinite))
    for(const hi of ci<0?[0,1]:[0,8,17]){
      const world=[],h=makeHole(ci,hi)
      skyline(world,h,()=>.47,Batch,new Color(site.haze))
      assert.equal(world.length,1)
    }
  }
})

test('Auto adjusts only after sustained changes in foreground frame time',()=>{
  assert.equal(defaults.quality,AUTO)
  const auto=new AutoResolution(2560,1440,1),start=auto.budget
  const step=(count,ms)=>{for(let i=0;i<count;i++)auto.sample(ms)}
  step(7,70);step(1,0);step(7,70);step(1,3500)
  assert.equal(auto.budget,start)
  step(30,50)
  assert.ok(auto.budget<start)
  step(300,50)
  assert.equal(auto.budget,auto.min)
  step(180,16.67)
  assert.equal(auto.budget,auto.min)
  step(100,16.67)
  assert.ok(auto.budget>auto.min&&auto.budget<start)
  step(6000,16.67)
  assert.equal(auto.budget,auto.max)
  const small=new AutoResolution(1280,720,1)
  for(let i=0;i<20;i++)small.sample(620)
  assert.ok(small.budget<small.max)
})

test('High and Battery keep fixed pixel budgets through a resize or rotation',()=>{
  for(const [w,h,dpr] of [[428,926,3],[926,428,3],[1280,720,1],[2560,1440,2]]){
    const auto=new AutoResolution(w,h,dpr)
    for(const [mode,cap] of [[0,950000],[1,3000000],[AUTO,auto.budget]]){
      const ratio=pixelScale(mode,w,h,dpr,auto.budget)
      assert.ok(ratio<=dpr&&w*h*ratio**2<=cap+1)
      assert.equal(ratio,pixelScale(mode,h,w,dpr,auto.budget))
    }
  }
})
