'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')
const script = readFileSync(join(__dirname, '..', 'public', 'game.js'), 'utf8')

// Exercise the game's real handlers and fixed-step input dispatch without
// requiring a browser or an audio device on the Render build host.
function mobile() {
  const nodes = new Map(), samples = []
  function $(id) {
    if (!nodes.has(id)) nodes.set(id, {
      id, style:{}, classList:{toggle(){}, add(){}, remove(){}},
      setAttribute(){}, setPointerCapture(){},
      querySelector: selector => $(id + selector),
      getBoundingClientRect: () => ({left:0, top:0, width:158, height:74})
    })
    return nodes.get(id)
  }
  const env = {
    $, document:{querySelector:$, querySelectorAll:()=>[]}, navigator:{maxTouchPoints:2},
    window:{}, performance:{now:()=>0}, requestAnimationFrame(){},
    onkeydown:null, onkeyup:null, onresize:null, onblur:null,
    reset(){}, sizeScreen(){}, carReport(){}, position:()=>6,
    drawWorld(){}, drawHud(){}, sampleFrame(){},
    clock:0, retireTime:0, dirty:true, frameSum:0, samples:0,
    simulate:(dt,turn,pedal)=>{samples.push([turn,pedal])},
    abs:Math.abs, min:Math.min, max:Math.max,
    clamp:(v,a,b)=>Math.max(a,Math.min(b,v))
  }
  const game = runInNewContext(script + '\n;({frame,get gas(){return gas},get steer(){return steer}})', env)
  $('start').onclick()
  function point(id, type, pointerId, clientX=79) {
    $(id)['on'+type]({type,pointerId,clientX,clientY:37,button:0,pointerType:'touch',preventDefault(){}})
  }
  return {game, $, point, samples}
}

for (const [id,value] of [['accelerate',1],['brake',-1]]) {
  test(id+' stays active while held, then coasts on release', () => {
    const {game,point,samples} = mobile()
    point(id,'pointerdown',2)
    assert.equal(game.gas,value)
    game.frame(100)
    assert.ok(samples.length > 1)
    assert.ok(samples.every(([turn,pedal])=>turn===0 && pedal===value))
    point(id,'pointerup',2)
    game.frame(150)
    assert.equal(game.gas,0)
    assert.deepEqual(samples.at(-1),[0,0])
  })
}

test('steering and pedals have independent pointer ownership', () => {
  const {game,point} = mobile()
  point('left','pointerdown',1,25)
  point('accelerate','pointerdown',2)
  assert.equal(game.steer,-1)
  point('left','pointermove',1,133)
  assert.equal(game.steer,1)
  assert.equal(game.gas,1)
  point('accelerate','pointercancel',2)
  assert.equal(game.gas,0)
  assert.equal(game.steer,1)
  point('brake','pointerdown',3)
  point('left','pointerup',1)
  assert.equal(game.steer,0)
  assert.equal(game.gas,-1)
  point('brake','lostpointercapture',3)
  assert.equal(game.gas,0)
})

test('braking takes priority over acceleration in either press order', () => {
  for (const order of [['accelerate','brake'],['brake','accelerate']]) {
    const {game,point} = mobile()
    for(const id of order) point(id,'pointerdown',id==='brake'?2:1)
    assert.equal(game.gas,-1)
    point('brake','pointerup',2)
    assert.equal(game.gas,1)
    point('accelerate','pointerup',1)
    assert.equal(game.gas,0)
  }
})

test('pausing clears held touches, and stale releases cannot cancel new presses', () => {
  const {game,point,$} = mobile()
  point('left','pointerdown',1,25)
  point('accelerate','pointerdown',2)
  $('pause').onclick()
  assert.equal(game.gas,0)
  assert.equal(game.steer,0)
  $('start').onclick()
  assert.equal(game.gas,0)
  point('accelerate','pointerdown',3)
  point('accelerate','lostpointercapture',2)
  assert.equal(game.gas,1)
  point('accelerate','pointerup',3)
  assert.equal(game.gas,0)
})
