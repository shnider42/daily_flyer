'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

// Load separate browser scripts in page order so initialization, session
// recovery and button dispatch run through the same code as a desktop race.
const source=['gearbox','gamepad','rumble','controller','shift-controls','game'].map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8'))
function desktop(prefs=new Map()){
  const nodes=new Map(),events={},inputs=[]
  const noop=()=>{}
  function create(id){
    const children=[],classes=new Set()
    return {id,children,style:{setProperty:noop},dataset:{},textContent:'',
      get firstElementChild(){return children[0]||$(id+'i')},
      get lastElementChild(){return children.at(-1)||$(id+'ii')},
      append(...els){children.push(...els)},add:noop,insertAdjacentHTML:noop,
      setAttribute(k,v){this[k]=v},querySelector:s=>$(id+s),
      querySelectorAll(){return id==='panel'?[$('start'),$('controllerBtn')]:children},
      getClientRects:()=>[{}],focus:noop,scrollIntoView:noop,click(){this.onclick?.()},
      classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),
        toggle(k,on){if(on)classes.add(k);else classes.delete(k)}}}
  }
  function $(id){
    if(!nodes.has(id))nodes.set(id,create(id))
    return nodes.get(id)
  }
  const pad={id:'Xbox Wireless Controller',index:2,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
  let connected=true,now=0,focus=true
  const env={
    mixedSeries:false,location:{search:''},URLSearchParams,Option:function(){},
    Cockpit:{isOpen:false,prefs:{layout:'standard'}},ActionWheel:{isOpen:false,pad:()=>false,init:noop,close:noop},
    textAt:(name,text)=>$(name).textContent=text,
    $,window:{addEventListener:(name,fn)=>events[name]=fn},
    document:{createElement:create,querySelector:$,querySelectorAll:()=>[],addEventListener:noop,hasFocus:()=>focus},
    navigator:{getGamepads:()=>[null,null,connected?pad:null]},matchMedia:()=>({matches:false}),
    localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},
    onkeydown:null,onkeyup:null,onblur:null,
    performance:{now:()=>now},requestAnimationFrame:noop,setTimeout:noop,clearTimeout:noop,
    RaceAudio:{unlock:noop,update:noop,silence:noop},
    Online:{init:noop,stop:noop,advance:noop},
    Garage:{init:noop,refresh:noop,options:noop,back(){this.modal('')},modal(sheet){this.sheet=sheet;api.clearInput()}},
    me:{v:0,d:{},engineOff:false},cars:[],impactPulse:0,
    reset:noop,installRaceViewport:noop,sizeScreen:noop,sampleFrame:noop,
    position:()=>3,clock:0,count:-1,retireTime:0,dirty:true,frameSum:0,samples:0,raceLaps:3,
    drawWorld:noop,drawHud:noop,inspectCar:noop,carReport:noop,
    simulate:(dt,x,y)=>{inputs.push([x,y])},
    abs:Math.abs,min:Math.min,max:Math.max,clamp:(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
  }
  for(const script of source)runInNewContext(script,env)
  const api=runInNewContext('({frame,controls,clearInput,get state(){return state},get look(){return Controller.look}})',env)
  const tick=()=>api.frame(now+=20)
  const press=(i,v)=>{pad.buttons[i]={value:v,pressed:v>.5};tick()}
  const tap=i=>{press(i,1);press(i,0)}
  return {api,$,env,pad,inputs,tick,press,tap,events,connect(v){connected=v;tick()},
    blur(){focus=false;events.blur();env.onblur();tick()},refocus(){focus=true;tick()}}
}

test('first press only wakes the pad, then a held button toggles exactly once',()=>{
  const {press,tap,api,env,pad,inputs}=desktop()
  press(0,1);press(0,0)
  assert.equal(api.state,'grid')
  tap(0)
  assert.equal(api.state,'run')
  tap(1)
  assert.equal(env.me.engineOff,false)
  press(13,1);press(13,1)
  assert.equal(env.me.engineOff,true)
  press(13,0);tap(13)
  assert.equal(env.me.engineOff,false)
  pad.axes=[.6,0,-1,0]
  press(7,.35)
  const [steer,throttle]=inputs.at(-1)
  assert.ok(steer>.4&&steer<.7&&throttle>.31&&throttle<.36)
  assert.equal(api.look.x,-1)
  press(6,.25)
  assert.ok(inputs.at(-1)[1]<-.2&&inputs.at(-1)[1]>-.26)
  tap(9)
  assert.equal(api.state,'paused')
  assert.equal(api.controls().turn,0)
  assert.equal(api.controls().throttle,0)
})

test('blur clears a held trigger until release and small drift does not lock the pad',()=>{
  const {tick,press,tap,pad,blur,refocus,api}=desktop(new Map([['pf.pad.formula','{"dead":0}']]))
  tick();tap(0);press(7,1)
  blur();refocus()
  assert.equal(api.state,'paused')
  tap(9)
  assert.equal(api.state,'run')
  assert.equal(api.controls().throttle,0)
  pad.axes[0]=.045
  press(7,0);press(7,1)
  assert.equal(api.controls().throttle,1)
})

test('hot unplug pauses solo, neutralizes online and allows keyboard fallback',()=>{
  for(const online of [false,true]){
    const {tick,tap,env,api,press,connect}=desktop()
    tick();tap(0);env.Online.active=online
    press(7,1);connect(false)
    assert.equal(api.state,online?'run':'paused')
    assert.equal(api.controls().throttle,0)
    env.onkeydown({code:'KeyW'})
    assert.equal(api.controls().throttle,1)
    press(1,1);connect(true)
    assert.equal(env.me.engineOff,false)
  }
})

test('live tuning and remapped actions survive reload, stick gain is separate for each series',()=>{
  const prefs=new Map(),first=desktop(prefs)
  first.tick();first.$('controllerBtn').click()
  const slider=first.$('padSliders').children[2].children[0]
  slider.value='135';slider.oninput()
  first.$('padBindings').children[3].click();first.tap(4)
  const {$,tick,tap,env}=desktop(prefs)
  tick();$('controllerBtn').click()
  assert.equal($('padSliders').children[2].children[0].value,135)
  $('padDone').click();env.me.stock=true;$('controllerBtn').click()
  assert.equal($('padSliders').children[2].children[0].value,90)
  $('padDone').click();tap(0);tap(4)
  assert.equal(env.me.engineOff,true)
  tap(1)
  assert.equal(env.me.engineOff,true)
})

test('blocked controller API does not interrupt a keyboard race',()=>{
  const {tick,env,$,inputs}=desktop()
  env.navigator.getGamepads=()=>{throw Error('blocked')}
  tick();$('start').click()
  env.onkeydown({code:'ArrowUp'})
  tick()
  assert.deepEqual(inputs.at(-1),[0,1])
  assert.match($('padDevice').textContent,/unavailable/)
})

test('RB, C and the on-screen button cycle the same saved view without releasing either pedal',()=>{
  const prefs=new Map(),{env,api,$,press,tap,inputs}=desktop(prefs)
  tap(0);tap(0);press(7,.64);press(5,1);press(5,1)
  assert.equal(prefs.get('pf.camera'),'chase')
  assert.ok(inputs.at(-1)[1]>.55)
  press(5,0)
  const key={code:'KeyC',preventDefault(){}}
  env.onkeydown(key);env.onkeydown({...key,repeat:true});env.onkeydown({...key,ctrlKey:true})
  assert.equal(prefs.get('pf.camera'),'onboard')
  assert.equal(desktop(prefs).$('anglestrong').textContent,'Onboard')
  $('cycleCam').click()
  assert.equal(prefs.get('pf.camera'),'flat')
  tap(5)
  assert.equal(prefs.get('pf.camera'),'angled')
  env.me.walk={}
  tap(5);env.onkeydown(key)
  assert.equal(prefs.get('pf.camera'),'angled')
  assert.equal(api.state,'run')
})

test('D-pad down opens the kart on foot, with analog pedals, horn and no unwanted runner actions',()=>{
  const {env,pad,api,$,tick,tap,press}=desktop()
  tick();tap(0)
  env.me.walk={}
  env.me.actionSeq=0
  env.me.kart={v:24,d:{},impact:0}
  const actions=[]
  env.simulate=(dt,turn,throttle,net,cmd)=>{
    if(!cmd.action)return
    actions.push(cmd.action)
    env.me.actionSeq=cmd.actionSeq
    if(cmd.action==='kart')env.me.walk.kart=!env.me.walk.kart
  }
  let mixes=0
  env.Mixer={open:()=>mixes++}
  tap(4);tap(13)
  assert.equal(mixes,0)
  assert.equal(env.me.walk.kart,true)
  assert.match($('kartHelp').textContent,/RT gas · LT brake/)
  pad.axes[0]=.65
  press(7,.74)
  const axes=api.controls()
  assert.ok(axes.turn>.4&&axes.turn<.8)
  assert.ok(axes.throttle>.67&&axes.throttle<.75)
  assert.ok(!axes.walkX&&!axes.walkY)
  press(6,.77)
  assert.ok(api.controls().throttle<-.7)
  tap(4);tap(5);tap(1)
  press(6,0);press(7,0)
  tap(3)
  assert.equal(env.me.walk.kart,false)
  assert.deepEqual(actions,['fun','kart','use','kart'])
  env.me.walk=null
  tap(12)
  assert.equal(mixes,1)
})

test('custom bumpers on foot exchange use item and play ball independently of ignition',()=>{
  const {env,tick,$,tap}=desktop()
  tick();$('controllerBtn').click()
  $('padContext').value='foot';$('padContext').onchange()
  $('padBindings').children.find(b=>b.dataset.bind==='engine').click();tap(4)
  $('padDone').click();tap(0)
  tap(4);assert.equal(env.me.engineOff,false)
  env.me.walk={}
  const actions=[]
  env.simulate=(dt,turn,throttle,net,cmd)=>{if(cmd.action)actions.push(cmd.action)}
  tap(4);tap(1)
  assert.deepEqual(actions,['use','fun'])
})

test('Xbox View opens gear, D-pad launches a Comet, A boosts and LB serves',()=>{
  const {api,env,$,tick,tap,press}=desktop()
  tick();tap(0)
  env.me.walk={post:{}}
  const actions=[]
  env.simulate=(dt,x,y,net,cmd)=>{
    if(!cmd.action)return
    actions.push(cmd.action)
    if(cmd.action==='comet'){env.me.walk.kart=true;env.me.kart={comet:true}}
    if(['guitar','drums'].includes(cmd.action))
      env.me.walk.instrument=env.me.walk.instrument===cmd.action?null:cmd.action
  }
  tap(8)
  assert.equal($('gearTray').hidden,false)
  tap(14);tap(15);tap(0)
  press(4,1)
  assert.ok(api.controls().jamHold)
  press(4,0)
  assert.ok(!api.controls().jamHold)
  tap(12);tap(15);tap(13);tap(14)
  tap(1);tap(1);tap(12)
  assert.equal($('gearTray').hidden,true)
  tap(4);press(0,1)
  assert.equal(api.controls().boost,true)
  press(0,0)
  assert.equal(api.controls().boost,false)
  assert.deepEqual(actions,['spray','rescue','guitar','use','lead1','lead2','lead3','lead4','drums','drums','comet','fun','jump'])
})

test('a Comet uses both stick axes for flips and respects remapped buttons',()=>{
  for(const remap of [false,true]){
    const prefs=new Map()
    if(remap)prefs.set('pf.pad.xbox',JSON.stringify({gas:7,brake:6,engine:1,pit:5,car:3,jump:0,pause:9,camera:2,swap:true}))
    const {env,pad,tick,press,tap}=desktop(prefs)
    tick();tap(0)
    env.me.walk={post:{},kart:true}
    env.me.kart={comet:true,z:2,canFlip:true}
    const actions=[]
    env.simulate=(dt,x,y,net,cmd)=>{if(cmd.action)actions.push([cmd.action,x,y,cmd.boost])}
    press(0,1)
    pad.axes[remap?3:1]=1
    tap(remap?5:2)
    assert.deepEqual(actions.pop(),['flip',0,-1,true])
    assert.deepEqual(actions.pop(),['flip',0,0,true])
    press(0,0)
    pad.axes[remap?3:1]=0
    tap(12);tap(15);tap(3)
    assert.deepEqual(actions.map(a=>a[0]),['park','eject','kart'])
  }
})

test('Xbox Gear uses RT for the arcade launcher and A calls for a medic while down',()=>{
  const {env,tick,tap}=desktop()
  tick();tap(0)
  env.me.walk={post:{}}
  const actions=[]
  env.simulate=(dt,x,y,net,cmd)=>{if(cmd.action)actions.push(cmd.action)}
  tap(8);tap(7);tap(15)
  env.me.walk.hit=true
  tap(7);tap(0)
  assert.deepEqual(actions,['rocket','rescue','medic'])
})

test('Xbox Y holds a Chaos takeover or defense, clearing on release and disconnect',()=>{
  const {env,tick,tap,api,press,connect}=desktop()
  tick();tap(0)
  env.Foot={canEnter:()=>false}
  env.guestRig=()=>false
  env.Theft={target:()=>({id:2}),threat:()=>({id:1})}
  env.mixedSeries=true;env.me.kind='formula'
  for(const walk of [{},null,{kart:true}]){
    env.me.walk=walk
    press(3,1);tick()
    assert.ok(api.controls().steal)
    press(3,0)
    assert.ok(!api.controls().steal)
  }
  press(3,1)
  assert.ok(api.controls().steal)
  connect(false)
  assert.ok(!api.controls().steal)
})

test('the two Chaos stick presses select and fire without interrupting the triggers',()=>{
  const {env,tick,tap,api,press}=desktop()
  env.mixedSeries=true;env.me.kind='bike';env.guestRig=()=>true;env.Combat={ready:()=>true}
  tick();tap(0);press(7,1)
  press(10,1);tick();tick()
  assert.equal(api.controls().weapon,'machine')
  press(10,0);tap(10)
  assert.equal(api.controls().weapon,'mine')
  press(11,1);tick()
  assert.equal(api.controls().fire,true)
  assert.equal(api.controls().throttle,1)
  press(11,0)
  for(let i=0;i<6;i++)tick()
  assert.equal(api.controls().fire,false)
})

test('Chaos D-pad left keeps photo taps, calls police once per hold and preserves Gear',()=>{
  const {env,tick,tap,api,press}=desktop()
  env.mixedSeries=true;env.me.kind='stock';env.guestRig=()=>false;env.Police={canCall:()=>true}
  const actions=[]
  env.simulate=(dt,x,y,n,cmd)=>{if(cmd.action)actions.push(cmd.action)}
  tick();tap(0)
  const hold=()=>{
    press(14,1)
    for(let i=0;i<25;i++)tick()
    assert.ok(api.controls().police)
    for(let i=0;i<12;i++)tick()
    assert.ok(!api.controls().police)
    press(14,0)
  }
  hold()
  env.me.walk={post:{}}
  tap(14);hold()
  tap(8);tap(14);tap(8)
  env.me.walk.hit=true
  hold()
  assert.deepEqual(actions,['photo','spray'])
})

test('D-pad right prioritizes a nearby revive, preserves Ride, and shares the keyboard rescue command',()=>{
  const {env,tick,tap}=desktop()
  const actions=[]
  let nearby=false
  env.Recovery={inReach:()=>nearby}
  env.simulate=(dt,x,y,n,cmd)=>{if(cmd.action)actions.push(cmd.action)}
  tick();tap(0)
  env.me.walk={post:{}}
  tap(15)
  nearby=true;tap(15)
  nearby=false;env.me.rescue={reviving:0};tap(15)
  env.me.rescue.reviving=null;tap(15)
  for(const code of ['Digit3','Numpad3']){
    env.onkeydown({code,preventDefault(){}})
    tick()
  }
  assert.deepEqual(actions,['ride','rescue','rescue','ride','rescue','rescue'])
})

test('tow hooks and ambulance care use E and the assigned engine button exactly once per press',()=>{
  for(const remap of [false,true]){
    const prefs=new Map()
    if(remap)prefs.set('pf.pad.xbox',JSON.stringify({gas:7,brake:6,engine:5,pit:2,car:3,jump:0,pause:9,camera:1}))
    const {env,tick,tap,press}=desktop(prefs)
    const actions=[]
    env.timed=false
    env.simulate=(dt,x,y,n,cmd)=>{if(cmd.action)actions.push(cmd.action)}
    tick();tap(0)
    env.me.walk={post:{},kart:true}
    for(const fleet of ['towTruck','ambulance']){
      env.me.kart={fleet,v:0,d:{}}
      const button=remap?5:1
      press(button,1);tick();press(button,0)
      env.onkeydown({code:'KeyE',preventDefault(){}})
      tick()
    }
    assert.deepEqual(actions,['fleetUse','fleetUse','fleetUse','fleetUse'])
  }
})

test('Comet keeps jet, assisted jump, pitch and dodge aim separate from the triggers',()=>{
  const {env,api,tick,press,tap,pad,$}=desktop()
  tick();tap(0)
  env.me.walk={post:{},kart:true}
  env.me.kart={comet:true,z:0,canFlip:true}
  const actions=[]
  env.simulate=(dt,x,y,net,cmd)=>{if(cmd.action)actions.push([cmd.action,x,y])}
  press(1,1)
  assert.ok(api.controls().jet&&!api.controls().boost&&!actions.length)
  press(7,1)
  env.me.kart.z=2
  tap(0)
  assert.deepEqual(actions.pop(),['flip',0,0])
  pad.axes=[0,1,0,0]
  tick()
  assert.equal(api.controls().pitchAxis,1)
  tap(0)
  assert.deepEqual(actions.pop(),['flip',0,-1])
  pad.axes[1]=0
  press(7,0);press(1,0)
  tap(2)
  assert.deepEqual(actions.pop(),['flip',0,1])
  env.onkeydown({code:'ShiftLeft',preventDefault(){}})
  assert.ok(api.controls().jet&&!actions.length)
  env.onkeyup({code:'ShiftLeft'})
  assert.ok(!api.controls().jet)
  const jet=$('jetComet')
  jet.onpointerdown({pointerId:5,clientY:85,button:0,preventDefault(){}})
  jet.onpointermove({pointerId:5,clientY:18})
  assert.ok(api.controls().jet&&api.controls().pitchAxis===1)
  jet.onpointercancel({pointerId:5})
  assert.ok(!api.controls().jet&&!api.controls().pitchAxis)
})

test('5v5 keeps LB on football through a snap, throw, dead ball and defense',()=>{
  const {env,tick,tap,press}=desktop()
  tick();tap(0)
  env.mixedSeries=true
  env.me.walk={post:{}}
  env.me.id=1
  const match={players:[1],qb:1,play:1}
  let action='snap'
  env.Football={state:()=>({match}),command:()=>action}
  const sent=[]
  env.simulate=(dt,x,y,net,cmd)=>{if(cmd.action)sent.push(cmd.action)}
  tap(2)
  press(4,1)
  action='football'
  tick()
  press(4,0)
  tap(4)
  action=undefined
  tap(4)
  match.qb=3
  tap(4)
  assert.deepEqual(sent,['receiver','snap','football'])
  match.qb=1
  action='football'
  for(const code of ['KeyV','KeyB'])env.onkeydown({code,preventDefault(){}})
  tick();tick()
  assert.deepEqual(sent.slice(3),['receiver','football'])
})

test('manual face buttons shift once, preserve pedals and leave ignition and pits on the D-pad',()=>{
  const {tick,tap,press,api,env,$}=desktop(new Map([['pf.transmission.formula','clutch']]))
  let pits=0
  env.canBox=()=>true
  env.Garage.selectPit=()=>pits++
  tick();tap(0)
  assert.equal(api.controls().transmission,'clutch')
  press(7,1);press(4,1);press(1,1);tick();tick()
  assert.equal(api.controls().shift,1)
  assert.equal(api.controls().shiftSeq,1)
  assert.equal(api.controls().clutch,true)
  assert.equal(api.controls().throttle,1)
  press(1,0);press(4,0)
  assert.equal(api.controls().clutch,false)
  assert.equal(api.controls().shiftClutch,true)
  assert.equal(env.me.engineOff,false)
  tap(2)
  assert.equal(api.controls().shift,-1)
  assert.equal(api.controls().shiftSeq,2)
  assert.equal(api.controls().shiftClutch,false)
  assert.equal(pits,0)
  tap(12);tap(13)
  assert.equal(pits,1)
  assert.equal(env.me.engineOff,true)
  assert.match($('shiftLegend').textContent,/X down · B up · Hold LB/)
  api.clearInput()
  assert.equal(api.controls().shift,0)
})

test('manual controls use remapped face buttons and never replay a shift after pit control',()=>{
  const prefs=new Map([['pf.transmission.formula','sequential']])
  const {tick,tap,press,api,env,$}=desktop(prefs)
  tick();$('controllerBtn').click();$('padBindings').children[3].click();tap(4)
  $('padDone').click();tap(0);tap(4)
  assert.equal(api.controls().transmission,'sequential')
  assert.equal(api.controls().shift,1)
  assert.equal(env.me.engineOff,false)
  env.me.pit={};tick()
  assert.equal(api.controls().shift,undefined)
  env.me.pit=null;tick()
  assert.equal(api.controls().shift,0)
  press(1,1)
  assert.equal(api.controls().clutch,false)
  assert.equal(api.controls().shiftSeq,1)
})

test('pods and chariots skip manual controls even with a saved clutch choice',()=>{
  for(const kind of ['pod','chariot']){
    const {tick,tap,api,env}=desktop(new Map([['pf.transmission.'+kind,'clutch']]))
    env.me.kind=kind
    env.guestRig=()=>true
    tick();tap(0);tap(1)
    assert.equal(api.controls().transmission,'auto')
    assert.equal(api.controls().shiftSeq,undefined)
    assert.equal(env.me.engineOff,false)
    tap(13)
    assert.equal(env.me.engineOff,true)
  }
})

test('parked service is reachable on D-pad up or the automatic pit button',()=>{
  for(const mode of ['auto','sequential','clutch']){
    const {env,tick,tap}=desktop(new Map([['pf.transmission.formula',mode]]))
    let opened=0
    env.canBox=()=>false
    env.Pit={editable:p=>p?.phase==='parked'}
    env.Garage.selectPit=()=>opened++
    tick();tap(0)
    env.me.pit={phase:'parked'};tap(mode==='auto'?2:12)
    assert.equal(opened,1)
  }
})

test('keyboard shift edges survive quick clutch release but never leak through a menu',()=>{
  const {api,events,env,tick,tap}=desktop(new Map([['pf.transmission.formula','clutch']]))
  const press=(code,repeat=false)=>events.keydown({code,repeat,preventDefault(){}})
  tick();tap(0)
  press('ShiftLeft');press('Period');press('Period',true)
  events.keyup({code:'ShiftLeft'})
  assert.equal(api.controls().shiftSeq,1)
  assert.equal(api.controls().shiftClutch,true)
  assert.equal(api.controls().clutch,false)
  env.Garage.modal('soundMix')
  press('Comma')
  env.Garage.back()
  assert.equal(api.controls().shift,0)
  press('Comma')
  assert.equal(api.controls().shift,-1)
  assert.equal(api.controls().shiftSeq,2)
})

test('handbrake respects button swaps, shares throttle and clutch, and never consumes menu Select',()=>{
  for(const remap of [false,true]){
    const prefs=new Map([['pf.transmission.formula','clutch']])
    if(remap)prefs.set('pf.pad.xbox',JSON.stringify({gas:7,brake:6,engine:1,pit:2,car:3,jump:5,pause:9,camera:0}))
    const {env,api,tick,press,$,connect}=desktop(prefs)
    env.Drift={supports:()=>true}
    tick();press(0,1);tick()
    assert.equal(api.controls().handbrake,false)
    press(0,0)
    const brake=remap?5:0
    assert.equal($('handbrakeKey').textContent,remap?'RB':'A')
    press(7,1);press(4,1);press(brake,1)
    assert.equal(api.controls().handbrake,true)
    assert.equal(api.controls().throttle,1)
    assert.equal(api.controls().clutch,true)
    assert.equal(api.controls().shiftSeq,0)
    assert.equal($('handbrake')['aria-pressed'],'true')
    press(brake,0)
    assert.equal(api.controls().handbrake,false)
    assert.equal(api.controls().throttle,1)
    press(brake,1)
    env.me.pit={phase:'lane'};tick()
    assert.ok(!api.controls().handbrake)
    env.me.pit=null;tick()
    assert.equal(api.controls().handbrake,false)
    press(brake,0);press(brake,1)
    assert.equal(api.controls().handbrake,true)
    env.Online.active=true;connect(false)
    assert.equal(api.controls().handbrake,false)
  }
})

test('Space starts and releases the handbrake only while driving a compatible car',()=>{
  const {tick,tap,api,env}=desktop()
  env.Drift={supports:c=>!c.kind}
  env.guestRig=c=>c.kind==='pod'
  const press=()=>env.onkeydown({code:'Space',preventDefault(){}})
  const release=()=>env.onkeyup({code:'Space'})
  tick();tap(0);press()
  assert.equal(api.controls().handbrake,true)
  assert.ok(!api.controls().boost)
  release()
  assert.equal(api.controls().handbrake,false)
  press()
  env.Garage.modal('soundMix')
  assert.ok(!api.controls().handbrake)
  env.Garage.back()
  assert.equal(api.controls().handbrake,false)
  env.me.kind='pod'
  press()
  assert.ok(api.controls().boost&&!api.controls().handbrake)
  release()
  env.me.kind='atv'
  press()
  assert.ok(!api.controls().boost&&!api.controls().handbrake)
})

test('Total Chaos Formula keeps B clear of ignition through a missed shift, pits, a swap and retirement',()=>{
  for(const mode of ['auto','sequential','clutch']){
    const {env,api,tick,press,tap,$}=desktop(new Map([['pf.transmission.formula',mode]]))
    env.mixedSeries=true;env.me.kind='formula';env.guestRig=c=>c.kind==='pod'
    env.Drift={supports:c=>c.kind==='formula'}
    env.Combat={ready:()=>true}
    tick();tap(0)
    const manual=mode!=='auto'
    assert.equal(api.controls().transmission,mode)
    press(7,1);press(4,1);press(1,1);tick();tick()
    assert.equal(api.controls().shiftSeq,manual?1:undefined)
    assert.equal(api.controls().shiftClutch,manual?mode==='clutch':undefined)
    assert.equal(api.controls().throttle,1)
    assert.equal(api.controls().handbrake,false)
    assert.equal(api.controls().fire,false)
    press(1,0);press(4,0)
    tap(1)
    if(manual)assert.equal(api.controls().shiftClutch,false)
    assert.equal(env.me.engineOff,false)
    env.me.pit={phase:'lane'};tap(1);env.me.pit=null
    env.me.kind='pod';tap(1);env.me.kind='formula'
    env.me.finished=true;tap(1);env.me.finished=false
    env.me.d.out='Crash';tap(1);env.me.d.out=''
    assert.equal(env.me.engineOff,false)
    assert.equal(api.controls().shiftSeq,manual?2:undefined)
    tap(13);assert.equal(env.me.engineOff,true)
    tap(13);assert.equal(env.me.engineOff,false)
    if(manual)assert.match($('shiftLegend').textContent,/D-pad ↑ pit · D-pad ↓ ignition/)
  }
})

test('D-pad and face remaps persist by activity and move the displaced action, including ignition',()=>{
  const prefs=new Map([['pf.transmission.formula','clutch']])
  const first=desktop(prefs)
  first.tick();first.$('controllerBtn').click()
  const bind=(key,id)=>{
    first.$('padBindings').children.find(b=>b.dataset.bind===key).click()
    first.tap(id)
  }
  assert.equal(first.$('padContext').value,'manual')
  bind('up',5)
  assert.match(first.$('padMessage').textContent,/Shift up → RB.*Camera → B/)
  bind('clutch',15)
  bind('engine',14)
  bind('pit',10)
  bind('down',12)
  bind('gear',0)
  const {env,api,tick,press,tap,$}=desktop(prefs)
  let boxes=0
  env.canBox=()=>true;env.Garage.selectPit=()=>boxes++
  tick();tap(0)
  press(7,1);press(15,1);tap(5)
  assert.equal(api.controls().shift,1)
  assert.equal(api.controls().clutch,true)
  assert.equal(api.controls().shiftClutch,true)
  tap(12)
  assert.equal(api.controls().shift,-1)
  assert.equal(boxes,0)
  assert.equal(env.me.engineOff,false)
  tap(10);assert.equal(boxes,1)
  tap(14);assert.equal(env.me.engineOff,true)
  tap(14);tap(1)
  assert.equal(prefs.get('pf.camera'),'chase')
  assert.match($('shiftLegend').textContent,/D-pad ↑ down · RB up · Hold D-pad →.*LS pit · D-pad ← ignition/)
  const saved=JSON.parse(prefs.get('pf.pad.xbox'))
  assert.equal(saved.auto.engine,13)
  assert.equal(saved.foot.engine,1)
  assert.equal(saved.manual.gear,0)
  assert.equal(saved.manual.jump,8)
})

test('wheel button presses never trigger held fire, Comet jet or boost when controls return',()=>{
  const {env,api,tick,press,tap}=desktop()
  env.mixedSeries=true;env.Combat={ready:()=>true}
  tick();tap(0)
  env.me.walk={post:{},kart:true};env.me.kart={comet:true}
  env.ActionWheel.pad=()=>true
  press(11,1);press(1,1);press(0,1)
  for(const open of [true,false]){
    env.ActionWheel.pad=()=>open
    tick()
    assert.ok(!api.controls().fire&&!api.controls().boost&&!api.controls().jet)
  }
  press(1,0);press(1,1)
  assert.ok(api.controls().jet)
})
