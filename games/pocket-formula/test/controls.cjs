'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')
const script = readFileSync(join(__dirname, '..', 'public', 'game.js'), 'utf8')

// Exercise the game's real handlers and fixed-step input dispatch without
// requiring a browser or an audio device on the Render build host.
function mobile(prefs=new Map()) {
  const nodes = new Map(), samples = [], listeners={}, captured=new Set()
  function $(id) {
    if (!nodes.has(id)) nodes.set(id, {
      id, style:{}, offsetWidth:158, classList:{toggle(){}, add(){}, remove(){}},
      setAttribute(name,value){this[name]=value},
      setPointerCapture(pointerId){captured.add(pointerId)},
      hasPointerCapture(pointerId){return captured.has(pointerId)},
      releasePointerCapture(pointerId){captured.delete(pointerId)},
      contains(target){return target===this||(id==='left'&&target===$('leftb'))},
      querySelector: selector => $(id + selector),
      getBoundingClientRect: () => ({
        left:id==='accelerate'?168:0,right:id==='accelerate'?326:158,top:0,bottom:74,width:158,height:74
      })
    })
    return nodes.get(id)
  }
  const env = {
    mixedSeries:false,
    localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},
    $, document:{querySelector:$, querySelectorAll:()=>[]}, navigator:{maxTouchPoints:2},
    window:{addEventListener(name,cb){listeners[name]=cb}}, performance:{now:()=>0}, requestAnimationFrame(){},
    onkeydown:null, onkeyup:null, onresize:null, onblur:null,
    RaceAudio:{unlock(){},update(){},silence(){}}, me:{}, cars:[], impactPulse:0,
    Garage:{init(){},refresh(){},options(){return {}}},Online:{init(){},stop(){}},raceLaps:1,
    reset(){}, installRaceViewport(){}, sizeScreen(){}, carReport(){}, position:()=>6,
    drawWorld(){}, drawHud(){}, sampleFrame(){},
    count:-1, clock:0, retireTime:0, dirty:true, frameSum:0, samples:0,
    simulate:(dt,turn,pedal)=>{samples.push([turn,pedal])},
    abs:Math.abs, min:Math.min, max:Math.max,
    clamp:(v,a,b)=>Math.max(a,Math.min(b,v))
  }
  const game = runInNewContext(script + '\n;({frame,get gas(){return gas},get steer(){return steer}})', env)
  $('start').onclick()
  function point(id, type, pointerId, clientX=79, clientY=37, extra={}) {
    const e={type,pointerId,clientX,clientY,button:0,pointerType:'touch',preventDefault(){},...extra}
    listeners[type]?.(e)
    $(id)['on'+type]?.(e)
  }
  return {game, $, point, samples, listeners, captured, env}
}

test('phone camera selection follows the runner, kart, Comet and park without changing the racing view',()=>{
  const prefs=new Map([['pf.camera','onboard']])
  const {env,game,$}=mobile(prefs)
  const tick=()=>game.frame(20)
  assert.equal($('camLabel').textContent,'Nose')
  env.me.walk={}
  tick()
  assert.equal($('camLabel').textContent,'Chase')
  $('cycleCam').onclick()
  assert.equal($('camLabel').textContent,'Flat')
  env.me.walk.kart=true
  env.me.kart={}
  tick()
  assert.equal($('camLabel').textContent,'Flat')
  $('cycleCam').onclick()
  assert.equal($('camLabel').textContent,'Angle')
  env.me.kart={comet:true,park:true}
  tick()
  assert.equal($('camLabel').textContent,'Angle')
  $('cycleCam').onclick()
  assert.equal(prefs.get('pf.footView'),'chase')
  assert.equal(prefs.get('pf.camera'),'onboard')
  env.me.walk=null
  tick()
  assert.equal($('camLabel').textContent,'Nose')
  const next=mobile(prefs)
  next.env.me.walk={}
  next.game.frame(20)
  assert.equal(next.$('camLabel').textContent,'Chase')
})

test('a stalled frame counts down the grid in real time but caps race movement',()=>{
  const {env,game,samples}=mobile()
  env.count=5
  env.simulate=dt=>{
    env.count-=dt
    if(env.count<=0)samples.push(dt)
  }
  game.frame(1000)
  assert.ok(Math.abs(env.count-4)<.012)
  game.frame(7700)
  assert.ok(samples.length>=22&&samples.length<=24)
  game.frame(9000)
  assert.ok(samples.length>=44&&samples.length<=46)
})

test('camera smoothing starts at 35%, remembers zero, and ignores invalid stored values',()=>{
  const prefs=new Map()
  const {$}=mobile(prefs)
  assert.equal($('smoothing').value,'35')
  $('smoothing').oninput({target:{value:'0'}})
  assert.equal($('smoothingValue').textContent,'0%')
  assert.equal(mobile(prefs).$('smoothing').value,'0')
  prefs.set('pf.smoothing','bad')
  assert.equal(mobile(prefs).$('smoothing').value,'35')
})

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

test('a missed release cannot permanently lock a control or a recycled pointer ID', () => {
  const {game,point,captured} = mobile()
  point('left','pointerdown',11,5)
  point('left','pointerdown',12,145)
  assert.equal(game.steer,1)
  assert.equal(captured.has(11),false)
  point('left','pointerup',11)
  assert.equal(game.steer,1)
  point('brake','pointerdown',13)
  point('accelerate','pointerdown',13)
  point('brake','lostpointercapture',13)
  assert.equal(game.gas,1)
  point('accelerate','pointerdown',14)
  point('accelerate','pointerup',13)
  assert.equal(game.gas,1)
  point('brake','pointerdown',15,79,113,{isPrimary:true})
  point('brake','pointerup',15)
  assert.equal(game.gas,0)
  assert.equal(game.steer,0)
})

test('moving a captured thumb between buttons changes pedals without lifting or latching', () => {
  const {game,point,$} = mobile()
  point('left','pointerdown',1,130)
  point('accelerate','pointerdown',2)
  point('accelerate','pointermove',2,163,37)
  assert.equal(game.gas,1)
  point('accelerate','pointermove',2,79,37)
  assert.equal(game.gas,-1)
  assert.equal($('accelerate')['aria-pressed'],'false')
  assert.equal($('brake')['aria-pressed'],'true')
  point('accelerate','pointermove',2,240,38)
  assert.equal(game.gas,1)
  point('accelerate','pointermove',2,360,38)
  assert.equal(game.gas,0)
  point('accelerate','pointermove',2,79,37)
  assert.equal(game.gas,-1)
  point('accelerate','pointerup',2)
  assert.equal(game.gas,0)
  assert.equal(game.steer,1)
})

test('capture denial still permits steering and an off-target release or cancellation', () => {
  const {game,point,$} = mobile()
  $('left').setPointerCapture=$('accelerate').setPointerCapture=()=>{throw Error('pointer gone')}
  point('left','pointerdown',12,140)
  point('accelerate','pointerdown',13)
  assert.equal(game.gas,1)
  assert.equal(game.steer,1)
  point('world','pointermove',12,16)
  assert.equal(game.steer,-1)
  point('world','pointercancel',12)
  assert.equal(game.steer,0)
  assert.equal(game.gas,1)
  point('world','pointerup',13)
  assert.equal(game.gas,0)
})

test('native touch reconciliation clears only missing contacts after an OS interruption', () => {
  const {game,point,$,listeners} = mobile()
  point('left','pointerdown',1,130)
  point('brake','pointerdown',2)
  listeners.touchcancel({touches:[{target:$('leftb')}]})
  assert.equal(game.steer,1)
  assert.equal(game.gas,0)
  point('accelerate','pointerdown',3)
  listeners.touchstart({touches:[{target:$('leftb')},{target:$('accelerate')}]})
  point('accelerate','pointermove',3,79,37)
  listeners.touchend({touches:[{target:$('accelerate')}]})
  assert.equal(game.steer,0)
  assert.equal(game.gas,-1)
  listeners.touchend({touches:[]})
  assert.equal(game.gas,0)
})

test('steering travel and horizontal pedal hit areas survive a 2× Safari zoom and pan', () => {
  const {game,point,$}=mobile()
  for(const id of ['left','accelerate','brake']){
    const r=$(id).getBoundingClientRect()
    $(id).getBoundingClientRect=()=>({
      left:110+r.left/2,right:110+r.right/2,width:r.width/2,top:42,bottom:42+r.height/2
    })
  }
  point('left','pointerdown',1,110+79/2,60)
  assert.equal(game.steer,0)
  point('left','pointermove',1,110+(79+48)/2,60)
  assert.equal(game.steer,1)
  point('left','pointermove',1,110+(79-20.25)/2,60)
  assert.equal(game.steer,-.5)
  point('accelerate','pointerdown',2,110+245/2,60)
  point('accelerate','pointermove',2,110+79/2,60)
  assert.equal(game.gas,-1)
  point('accelerate','pointermove',2,110+320/2,60)
  assert.equal(game.gas,1)
  point('accelerate','pointermove',2,110+(326+20)/2,60)
  assert.equal(game.gas,0)
  assert.equal(game.steer,-.5)
})

test('uninterrupted long holds survive until focus, rotation or page lifecycle changes', () => {
  for(const event of ['blur','orientationchange','pagehide','hidden']){
    const {game,point,listeners,captured,env} = mobile()
    point('left','pointerdown',1,130)
    point('accelerate','pointerdown',2)
    for(let i=0; i<900; i++)game.frame(i*100)
    assert.equal(game.gas,1)
    assert.equal(game.steer,1)
    if(event==='blur')env.onblur()
    else if(event==='hidden'){env.document.hidden=true;env.document.onvisibilitychange()}
    else listeners[event]()
    assert.equal(game.gas,0)
    assert.equal(game.steer,0)
    assert.equal(captured.size,0)
  }
})

test('adaptive neutral follows the first touch, stays put while held, and resets on release',()=>{
  const {game,point}=mobile()
  point('left','pointerdown',1,99)
  assert.equal(game.steer,0)
  point('left','pointermove',1,100,-86)
  assert.equal(game.steer,0)
  point('left','pointermove',1,104,-86)
  assert.ok(game.steer>.08&&game.steer<.11)
  point('left','pointermove',1,138,90)
  assert.equal(game.steer,1)
  point('left','pointermove',1,99,100)
  assert.equal(game.steer,0)
  point('left','pointermove',1,60,100)
  assert.equal(game.steer,-1)
  point('left','pointerup',1,60)
  point('left','pointerdown',2,60)
  assert.equal(game.steer,0)
})

test('thumb calibration saves travel, allows fixed center and does not steer the race',()=>{
  const prefs=new Map([['pf.steerMode','fixed']])
  const {game,point,$,env}=mobile(prefs)
  point('left','pointerdown',1,99)
  const normal=game.steer
  assert.ok(normal>.45&&normal<.55)
  point('left','pointerup',1)
  env.Garage.sheet='steeringSetup'
  $('sensitivity').oninput({target:{value:150}})
  point('testStick','pointerdown',2,99)
  assert.equal(game.steer,0)
  assert.equal($('sampleTurn').textContent,'Right 76%')
  point('testStick','pointerup',2)
  assert.equal($('sampleTurn').textContent,'Center')
  const copy=mobile(prefs)
  copy.point('left','pointerdown',1,99)
  assert.ok(copy.game.steer>normal*1.45)
  copy.$('restoreSteer').onclick()
  assert.equal(copy.game.steer,0)
  assert.equal(prefs.get('pf.steerSensitivity'),'100')
  assert.equal(prefs.get('pf.steerMode'),'adaptive')
})

test('sensitivity does not move the center, and steering avoids layout reads during a drag',()=>{
  const {game,point,$}=mobile(new Map([['pf.steerSensitivity','65']]))
  const box=$('left').getBoundingClientRect
  let reads=0
  $('left').getBoundingClientRect=()=>{reads++;return box()}
  point('left','pointerdown',1,90)
  assert.equal(game.steer,0)
  for(let x=90;x<=129;x++)point('left','pointermove',1,x)
  assert.ok(game.steer>.6&&game.steer<.68)
  assert.equal(reads,1)
  point('left','pointermove',1,155)
  assert.equal(game.steer,1)
})

test('ignition and SFX are independent during driving, pause, pit handoff and retirement',()=>{
  const {game,env,$,point}=mobile()
  const c=env.me
  c.d={out:''}
  const key=repeat=>env.onkeydown({code:'KeyE',repeat})
  assert.equal($('engineState').textContent,'ON')
  point('accelerate','pointerdown',2)
  $('engine').onclick()
  assert.equal(c.engineOff,true)
  assert.equal($('engineState').textContent,'OFF')
  assert.equal($('soundState').textContent,'ON')
  assert.equal(game.gas,1)
  key(true)
  assert.equal(c.engineOff,true)
  $('sound').onclick()
  $('pause').onclick()
  key(false)
  $('start').onclick()
  assert.equal(c.engineOff,true)
  key(false)
  assert.equal(c.engineOff,false)
  assert.equal($('soundState').textContent,'OFF')
  c.pit={phase:'entry'}
  game.frame(60)
  assert.equal($('engineState').textContent,'AUTO')
  assert.ok($('engine').disabled)
  key(false)
  assert.equal(c.engineOff,false)
  c.pit=null
  c.d.out='Wheel lost'
  game.frame(140)
  assert.equal($('engineLabel').textContent,'IDLE')
  assert.equal($('engine').disabled,false)
  $('engine').onclick()
  assert.equal($('engineState').textContent,'OFF')
  assert.equal(c.d.out,'Wheel lost')
  assert.equal($('hud').hidden,false)
  $('sound').onclick()
  assert.equal($('soundState').textContent,'ON')
  assert.equal(c.engineOff,true)
})

test('mobile runner can aim and throw once while holding the pad, including after retirement',()=>{
  const {env,game,point,$}=mobile()
  const commands=[]
  Object.assign(env.me,{walk:{hit:false},d:{out:'Crash'},actionSeq:2})
  env.simulate=(dt,turn,gas,net,cmd)=>{commands.push(cmd)}
  point('runPad','pointerdown',61,158,0)
  point('accelerate','pointerdown',62)
  $('throwHelmet').onclick()
  game.frame(50)
  assert.ok(commands.length>=3)
  assert.ok(commands.every(cmd=>cmd.walkX>.5&&cmd.walkY>.5&&cmd.turn===0&&cmd.throttle===0))
  assert.deepEqual(commands.filter(cmd=>cmd.action).map(cmd=>[cmd.action,cmd.actionSeq]),[['throw',3]])
  point('runPad','pointercancel',61)
  game.frame(100)
  assert.ok(!commands.at(-1).walkX&&!commands.at(-1).walkY)
  assert.equal(game.gas,0)
})

test('on-foot input is released on return to the cockpit',()=>{
  const {env,game,point,$}=mobile()
  env.me.walk={}
  let last
  env.simulate=(dt,turn,gas,net,cmd)=>{
    last=cmd
    if(cmd.action==='enter')env.me.walk=null
  }
  point('runPad','pointerdown',61,148,14)
  $('enterCar').onclick()
  game.frame(50)
  assert.equal(env.me.walk,null)
  game.frame(100)
  assert.ok(!last.turn&&!last.throttle&&!last.walkX&&!last.walkY)
  env.me.walk={}
  game.frame(150)
  assert.ok(!last.walkX&&!last.walkY)
})

test('H and the touch button both switch between retrieving and throwing a helmet',()=>{
  for(const keyboard of [true,false]){
    const {env,game,$}=mobile()
    const actions=[]
    Object.assign(env.me,{walk:{hit:false,thrown:true},actionSeq:4})
    env.simulate=(dt,turn,gas,net,cmd)=>{
      if(!cmd.action)return
      actions.push([cmd.action,cmd.actionSeq])
      env.me.actionSeq=cmd.actionSeq
      env.me.walk.thrown=cmd.action==='throw'
    }
    for(const time of [50,100]){
      if(keyboard)env.onkeydown({code:'KeyH',preventDefault(){}})
      else $('throwHelmet').onclick()
      game.frame(time)
    }
    assert.deepEqual(actions,[['pickup',5],['throw',6]])
  }
})

test('a second thumb can boost and flag while steering without repeating synthetic clicks',()=>{
  const {env,game,point,$}=mobile(),actions=[]
  Object.assign(env.me,{walk:{hit:false},actionSeq:0})
  env.simulate=(dt,turn,gas,net,cmd)=>{
    assert.ok(cmd.walkY>.6)
    if(cmd.action){
      env.me.actionSeq=cmd.actionSeq
      actions.push(cmd.action)
    }
  }
  point('runPad','pointerdown',1,79,0)
  point('dashFoot','pointerdown',2)
  game.frame(50)
  assert.deepEqual(actions,['dash'])
  $('dashFoot').onclick({detail:1})
  game.frame(100)
  point('waveFlag','pointerdown',3)
  game.frame(150)
  $('waveFlag').onclick({pointerType:'touch'})
  game.frame(200)
  assert.deepEqual(actions,['dash','flag'])
})

test('kart touch controls hand steering and pedals back to the runner after a DNF',()=>{
  const {env,game,point,$,captured}=mobile()
  Object.assign(env.me,{walk:{},d:{out:'Chassis failure'},actionSeq:0})
  let last
  const actions=[]
  env.simulate=(dt,turn,throttle,net,cmd)=>{
    last=cmd
    if(!cmd.action)return
    actions.push(cmd.action)
    env.me.actionSeq=cmd.actionSeq
    if(cmd.action==='kart')env.me.walk.kart=!env.me.walk.kart
  }
  point('runPad','pointerdown',1,158,0)
  point('goFun','pointerdown',2)
  game.frame(40)
  assert.ok(last.walkX>.5&&last.walkY>.5)
  point('getKart','pointerdown',3)
  game.frame(80)
  assert.ok(!captured.has(1))
  assert.equal(env.me.walk.kart,true)
  point('left','pointerdown',4,0)
  point('accelerate','pointerdown',5)
  point('runPad','pointerdown',6,0)
  point('useKit','pointerdown',7)
  game.frame(120)
  assert.ok(!captured.has(6))
  assert.deepEqual([last.turn,last.throttle,last.walkX,last.walkY],[-1,1,0,0])
  point('brake','pointerdown',8)
  game.frame(160)
  assert.equal(last.throttle,-1)
  // Accidental synthetic clicks must never get a runner back out of a kart.
  $('getKart').onclick({detail:1})
  game.frame(200)
  assert.equal(env.me.walk.kart,true)
  point('getKart','pointerdown',9)
  game.frame(240)
  assert.equal(captured.size,0)
  assert.equal(game.gas,0)
  assert.equal(game.steer,0)
  game.frame(280)
  assert.deepEqual([last.turn,last.throttle,last.walkX,last.walkY],[0,0,0,0])
  assert.deepEqual(actions,['fun','kart','use','kart'])
})

test('K and T are foot shortcuts, F can park the kart and E honks without toggling ignition',()=>{
  const {env,game}=mobile(),actions=[]
  Object.assign(env.me,{d:{},actionSeq:0,engineOff:true})
  env.simulate=(dt,turn,throttle,net,cmd)=>{
    if(!cmd.action)return
    actions.push(cmd.action)
    env.me.actionSeq=cmd.actionSeq
    if(cmd.action==='kart')env.me.walk.kart=!env.me.walk.kart
  }
  let time=0
  const tap=(code,extra={})=>{
    env.onkeydown({code,preventDefault(){},...extra})
    game.frame(time+=40)
    env.onkeyup({code})
  }
  tap('KeyK');tap('KeyT')
  env.me.walk={}
  tap('KeyK',{ctrlKey:true});tap('KeyT',{metaKey:true})
  tap('KeyT');tap('KeyK');tap('KeyK',{repeat:true})
  assert.equal(env.me.walk.kart,true)
  env.onkeydown({code:'KeyW'})
  env.onkeydown({code:'KeyD'})
  tap('KeyR');tap('KeyT');tap('KeyJ');tap('KeyG')
  tap('KeyE')
  assert.equal(env.me.engineOff,true)
  tap('KeyF')
  assert.equal(env.me.walk.kart,false)
  assert.deepEqual(actions,['fun','kart','use','kart'])
})

test('Gear shortcuts, touch flight and a cancelled boost leave no stuck controls',()=>{
  const {game,env,$,point}=mobile()
  const actions=[]
  let time=0,last
  env.Timing={footStart:true};env.timed=null
  env.me.walk={post:{}}
  env.simulate=(dt,turn,throttle,net,cmd)=>{
    last=cmd
    if(!cmd.action)return
    actions.push(cmd.action)
    env.me.actionSeq=cmd.actionSeq
    if(cmd.action==='comet'){env.me.walk.kart=true;env.me.kart={comet:true}}
  }
  const down=code=>env.onkeydown({code,preventDefault(){}})
  const frame=()=>game.frame(time+=40)
  down('KeyZ')
  assert.equal($('openGear')['aria-expanded'],'true')
  for(const n of '623451'){down('Digit'+n);frame()}
  assert.equal($('gearTray').hidden,true)
  down('Space');frame()
  assert.equal(last.boost,true)
  env.onkeyup({code:'Space'});frame()
  assert.equal(last.boost,false)
  point('fly','pointerdown',5);frame()
  assert.equal(last.boost,true)
  assert.equal(last.throttle,1)
  point('fly','pointerup',7);frame()
  assert.equal(last.boost,true)
  point('fly','pointercancel',5);frame()
  assert.equal(last.boost,false)
  assert.equal(last.throttle,0)
  down('KeyT');frame()
  assert.deepEqual(actions,['drill','spray','rescue','guitar','drums','comet','jump','jump','fun'])
})

test('a drill can never be requested through online gear or shortcuts',()=>{
  const {env,$}=mobile()
  env.me.walk={post:{}}
  env.Online.active=true
  env.Timing={footStart:true};env.timed=null
  const outgoing=[]
  env.Online.action=name=>outgoing.push(name)
  $('startDrill').onclick()
  env.onkeydown({code:'Digit6',preventDefault(){}})
  $('sprayFire').onclick()
  assert.deepEqual(outgoing,['spray'])
})

test('Music pads play from the keyboard, pointer holds and touch without losing walking input',()=>{
  const {env,game,point,$}=mobile()
  env.me.walk={post:{},instrument:'drums'}
  let last,time=0
  const actions=[]
  env.simulate=(dt,x,y,net,cmd)=>{
    if(cmd.action)actions.push(cmd.action)
    last=cmd
  }
  const frame=()=>game.frame(time+=30)
  env.onkeydown({code:'KeyW'})
  for(const code of ['Digit7','Digit8','Digit9','Digit0','KeyE']){
    env.onkeydown({code,preventDefault(){}})
    frame()
    assert.ok(last.jamHold&&last.walkY===1)
    env.onkeyup({code});frame()
    assert.ok(!last.jamHold)
  }
  point('playFill','pointerdown',2);frame()
  assert.equal(last.jamHold,true)
  point('playFill','pointercancel',2);frame()
  assert.equal(last.jamHold,false)
  point('lead3','pointerdown',3,10,10,{pointerType:'mouse'});frame()
  assert.ok(last.jamHold)
  point('lead3','pointerup',3);env.performance.now=()=>3500
  $('lead3').onclick({pointerType:'mouse',detail:1})
  frame()
  assert.ok(!last.jamHold)
  assert.deepEqual(actions,['lead1','lead2','lead3','lead4','use','use','lead3'])
})

test('a Comet can dodge mid-boost, flick in any direction, eject and switch venues',()=>{
  const {env,game,point,$}=mobile()
  env.me.walk={post:{},kart:true}
  const k=env.me.kart={comet:true,z:0,vz:0,canFlip:true}
  let time=0
  const tick=()=>game.frame(time+=40)
  const taps=[],frames=[]
  let jet
  env.simulate=(dt,x,y,net,cmd)=>{
    jet=cmd.jet
    frames.push([x,y,cmd.boost])
    if(cmd.action)taps.push([cmd.action,x,y,cmd.boost])
  }
  const key=code=>{env.onkeydown({code,preventDefault(){}});tick();env.onkeyup({code});tick()}
  key('Space')
  k.z=3
  key('Space')
  k.park=k.grounded=true
  key('Space')
  assert.deepEqual(taps.splice(0).map(t=>t[0]),['jump','flip','jump'])
  k.grounded=false
  point('left','pointerdown',3,25)
  point('fly','pointerdown',4)
  tick()
  assert.deepEqual(taps.pop(),['flip',-1,0,true])
  key('KeyX')
  assert.deepEqual(taps.pop(),['flip',-1,0,true])
  point('flipComet','pointerdown',5,100,100)
  point('flipComet','pointermove',5,130,140)
  tick()
  assert.deepEqual(taps.pop(),['flip',.6,-.8,true])
  assert.deepEqual(frames.at(-1),[-1,1,true],'a flick does not take over the wheel')
  point('flipComet','pointerup',5,130,140)
  $('flipComet').onclick({detail:1,pointerType:'touch'})
  point('flipComet','pointerdown',6)
  point('flipComet','pointercancel',6)
  point('flipComet','pointerup',6)
  tick()
  assert.equal(taps.length,0)
  point('flipComet','pointerdown',7)
  point('flipComet','pointerup',7)
  tick()
  assert.deepEqual(taps.pop(),['flip',-1,0,true])
  point('fly','pointerup',4)
  point('left','pointerup',3)
  env.onkeydown({code:'ShiftLeft',preventDefault(){}});tick()
  assert.ok(jet&&!taps.length)
  key('KeyX')
  env.onkeyup({code:'ShiftLeft'});tick()
  assert.ok(!jet)
  key('KeyG');key('KeyQ');key('KeyK')
  point('stuntPark','pointerdown',8);tick()
  point('ejectComet','pointerdown',9);tick()
  assert.deepEqual(taps.splice(0).map(t=>t[0]),['flip','park','eject','kart','park','eject'])
  k.reboot=1.2
  key('KeyX');key('KeyQ');key('KeyG')
  env.me.kart={comet:false}
  key('KeyX');key('KeyQ');key('KeyG')
  point('ejectComet','pointerdown',10);tick()
  assert.equal(taps.length,0)
})

test('keyboard and touch send rockets from Gear and only medic calls while down',()=>{
  const {env,point,$}=mobile()
  env.me.walk={post:{}}
  env.Online.active=true
  const messages=[]
  env.Online.action=name=>messages.push(name)
  const key=code=>env.onkeydown({code,preventDefault(){}})
  key('KeyL')
  point('fireRocket','pointerdown',7)
  key('Digit3')
  env.me.walk.hit=true
  key('KeyR');key('KeyL');key('Digit3')
  point('callMedic','pointerdown',8)
  $('callMedic').onclick({pointerType:'touch'})
  assert.deepEqual(messages,['rocket','rocket','rescue','medic','medic'])
})

test('Chaos theft is a continuous hold, never an accidental get-in or exit action',()=>{
  const {env,point,game}=mobile()
  const target={id:2},attacker={id:1}
  env.Foot={canEnter:()=>false}
  env.guestRig=()=>false
  env.Theft={target:()=>target,threat:()=>attacker}
  env.mixedSeries=true;env.me.kind='formula';env.me.walk={}
  let last,time=0
  env.simulate=(dt,x,y,n,cmd)=>{last=cmd;assert.equal(cmd.action,undefined)}
  const tick=holding=>{game.frame(time+=40);assert.equal(!!last.steal,holding)}
  point('stealRide','pointerdown',5)
  tick(true)
  point('stealRide','pointerup',6)
  tick(true)
  point('stealRide','pointercancel',5)
  tick(false)
  const down=()=>env.onkeydown({code:'KeyF',preventDefault(){}})
  down();tick(true)
  target.id=3;tick(false)
  env.onkeyup({code:'KeyF'})
  down();tick(true)
  env.onkeydown({code:'KeyW'});tick(false)
  env.onkeyup({code:'KeyW'});tick(false)
  env.onkeyup({code:'KeyF'})
  for(const walk of [null,{kart:true}]){
    env.me.walk=walk
    down();tick(true)
    env.onkeyup({code:'KeyF'});tick(false)
    point('resistTheft','pointerdown',8);tick(true)
    point('resistTheft','lostpointercapture',8);tick(false)
  }
})

test('F still enters your own parked ride on a tap when a second ride is in reach',()=>{
  const {env,game}=mobile()
  let time=0,last
  const actions=[]
  env.me.walk={}
  env.Foot={canEnter:()=>true}
  env.Theft={target:()=>({id:2})}
  env.performance.now=()=>time
  env.simulate=(dt,x,y,n,cmd)=>{last=cmd;if(cmd.action)actions.push(cmd.action)}
  const key={code:'KeyF',preventDefault(){}}
  env.onkeydown(key);game.frame(time=20)
  assert.deepEqual(actions,['enter'])
  env.onkeyup(key);env.mixedSeries=true;env.me.kind='stock'
  env.onkeydown(key);game.frame(time=60)
  assert.ok(!last.steal)
  env.onkeyup(key);game.frame(time=120)
  assert.deepEqual(actions,['enter','enter'])
  env.onkeydown(key);game.frame(time=360)
  assert.ok(last.steal)
  env.onkeyup(key);game.frame(time=400)
  assert.ok(!last.steal)
  assert.equal(actions.length,2)
})

test('Chaos cycles equipment with N and touch, fires through short taps, and clears on blur',()=>{
  const {game,env,point,$}=mobile()
  env.Combat={ready:c=>!c.walk?.hit}
  env.guestRig=c=>c.kind==='bike'
  let last,time=0
  env.performance.now=()=>time
  const tick=()=>game.frame(time+=25)
  const down=code=>env.onkeydown({code,preventDefault(){}})
  env.simulate=(dt,x,y,n,cmd)=>{last=cmd}
  down('KeyN');down('KeyU');tick()
  assert.ok(!last.fire&&!last.weapon)
  env.onkeyup({code:'KeyU'})
  env.mixedSeries=true;env.me.kind='bike'
  down('KeyN');down('KeyU');down('Space');tick()
  assert.equal(last.weapon,'machine')
  assert.ok(last.fire&&last.boost)
  env.onkeyup({code:'KeyU'});env.onkeyup({code:'Space'})
  tick();assert.ok(last.fire)
  time+=110;tick();assert.ok(!last.fire)
  point('nextWeapon','pointerdown',2);tick()
  assert.equal(last.weapon,'mine')
  point('useWeapon','pointerdown',5);time+=140;tick()
  assert.ok(last.fire)
  point('useWeapon','pointerup',5);tick()
  assert.ok(!last.fire)
  env.me.walk={}
  for(const weapon of ['oil','spikes','pistol']){
    down('KeyN');tick();assert.equal(last.weapon,weapon)
  }
  point('useWeapon','pointerdown',8)
  env.me.walk.hit=true;tick();assert.ok(!last.fire)
  env.onblur()
  env.me.walk.hit=false;$('start').onclick();tick()
  assert.ok(!last.fire)
})

test('police calls work in a Chaos car, on foot and down without stealing the medic button',()=>{
  const {game,env,point}=mobile()
  let now=0,last
  const calls=[]
  env.performance.now=()=>now
  env.guestRig=()=>false
  env.Police={canCall:c=>!c.law.wait}
  env.simulate=(dt,x,y,n,cmd)=>{last=cmd;if(cmd.action)calls.push(cmd.action)}
  const frame=(dt=24)=>game.frame(now+=dt)
  const call=()=>env.onkeydown({code:'KeyO',preventDefault(){}})
  env.me.law={wait:0}
  call();point('callPolice','pointerdown',1);frame()
  assert.ok(!last.police)
  env.mixedSeries=true;env.me.kind='formula'
  call();frame()
  assert.equal(last.police,true)
  frame(260);assert.ok(!last.police)
  env.me.walk={}
  point('callPolice','pointerdown',2);frame()
  assert.equal(last.police,true)
  frame(260);env.me.law.wait=10
  call();frame();assert.ok(!last.police)
  env.me.walk.hit=true;env.me.law.wait=0
  point('callMedic','pointerdown',3);call();frame()
  assert.equal(last.police,true)
  assert.deepEqual(calls,['medic'])
})
