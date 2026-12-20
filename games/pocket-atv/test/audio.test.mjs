import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AudioEngine} from '../public/audio.js'

// The motor model runs without a browser or speaker. Sample it at the same
// cadence as the render loop, recording the cues a Web Audio mixer receives.
function motor() {
  const engine = new AudioEngine(), events = []
  engine.event = name => events.push(name)
  function run(state, gas, brake=0, frames=60) {
    for (let i=0; i<frames; i++) {
      engine.drive({speed:8,surface:'dirt',...state},{gas,brake},1/60)
      engine.stopped=false
    }
    return engine
  }
  return {events,run}
}

test('motor follows fractional triggers, reverse and terrain resistance',()=>{
  const coast=motor().run({},0), half=motor().run({},.5), full=motor().run({},true)
  assert.ok(coast.rpm < half.rpm && half.rpm < full.rpm)
  assert.ok(coast.load < half.load && half.load < full.load)
  assert.equal(motor().run({},1).rpm,full.rpm)
  assert.ok(motor().run({surface:'mud'},.5).load > half.load)
  assert.ok(motor().run({grade:.3},.5).load > half.load)
  assert.ok(motor().run({speed:-8},0,.8).rpm > coast.rpm)
  assert.ok(motor().run({crash:1},1).load < .001)
})

test('airborne revs rise freely and shift only when tires regain contact',()=>{
  const {run,events}=motor()
  run({},1)
  const jump=run({air:.4,speed:12},1)
  assert.equal(jump.gear,0)
  assert.ok(jump.rpm>9000)
  const landed=run({speed:12},1)
  assert.equal(landed.gear,1)
  assert.ok(landed.rpm<8000)
  run({speed:10},1)
  assert.deepEqual(events,['upshift'])
  run({speed:8},1)
  assert.deepEqual(events,['upshift','downshift'])
})

test('lifting the trigger through intermediate values creates one overrun cue',()=>{
  const {run,events}=motor()
  run({speed:34},1)
  for(const gas of [.7,.46,.31,.18,.12,.04,.09,0])run({speed:34},gas,0,1)
  assert.deepEqual(events,['overrun'])
})
