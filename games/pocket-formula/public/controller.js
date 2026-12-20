'use strict'
// Poll once per frame. The 90 Hz simulation, network sender and audio
// all consume the same snapshot without repeating button presses.
const Controller=(()=>{
  const Input=PadInput
  const load=key=>{try{return JSON.parse(pref(key,'null'))}catch{return null}}
  const save=(key,obj)=>store(key,JSON.stringify(obj))
  const series=()=>me.kind&&profiles[me.kind]?me.kind:me.stock?'stock':'formula'
  const profiles={}
  const profile=()=>profiles[series()]
  const layoutKey=()=>pad&&pad.mapping!=='standard'?'pad.raw':Input.playstation(pad)?'pad.ps':'pad.xbox'
  const label=button=>Input.keyName(pad,button)
  let funButton=4,gearButton=8
  const setting=()=>Garage.sheet==='controllerSetup'
  const tuning={dead:'Stick dead zone',trigger:'Trigger dead zone',sensitivity:'Sensitivity',curve:'Steering curve',speed:'Speed damping',rumble:'Vibration'}
  let pad=null,map=Input.layout(),sample=null,previous=null,focused=null,binding=null,active=false
  let messageTimer,help='',repeatAt=0,failed=false,blocked=false,unlockHint=false
  const controls={},caps={}
  let waitingForRelease=false
  function notice(text){
    const box=$('padNotice')
    clearTimeout(messageTimer)
    box.textContent=text;box.hidden=false
    messageTimer=setTimeout(()=>{box.hidden=true},3000)
  }
  function spareButtons(){
    // Preserve old bindings outside Chaos. Keep two free buttons for
    // the ball and Gear even if all ten actions have been customized.
    const assigned=Object.keys(map).filter(k=>mixedSeries||k!=='weapon'&&k!=='fire').map(k=>map[k])
    funButton=[4,10,11,8,5,3,2,1,0,7,6,9].find(i=>!assigned.includes(i))
    gearButton=[8,10,11,4,5,3,2,1,0,7,6,9].find(i=>i!==funButton&&!assigned.includes(i))
    if(typeof ActionWheel!=='undefined')$('actionKey').textContent=pad?label(gearButton):'Tab'
  }
  function status(){
    spareButtons()
    const connected=!!pad,ps=Input.playstation(pad)
    const detected=connected?(ps?'PlayStation':pad.mapping==='standard'?'Xbox layout':'Custom layout'):'Xbox layout'
    $('controllerBtn').hidden=touch&&!connected&&matchMedia('(pointer:coarse)').matches
    $('controllerBtn').classList.toggle('connected',connected)
    $('controllerBtn').title=connected?'Controller settings · '+pad.id:'Controller settings'
    $('padLamp').classList.toggle('connected',connected)
    $('padDevice').textContent=connected?pad.id?.replace(/\s*\(STANDARD GAMEPAD.*$/i,'')||detected:failed?'Controller access unavailable':'Waiting for a controller'
    $('padType').textContent=detected
    $('padHint').textContent=connected?
      (pad.mapping!=='standard'?'Check the bars and bind any missing triggers below. ':
        'Use the D-pad to move, '+label(0)+' to select and '+label(1)+' to go back. ')+
      (Rumble.supported(pad)?'Vibration available.':'Vibration unavailable.'):
      failed?'Open the game in a browser with gamepad access. Keyboard and touch still work.':
        'Connect by USB or Bluetooth, then press a button with the game in focus.'
    $('help').textContent=connected?'D-pad  Move   •   '+label(0)+'  Select   •   '+label(map.gas)+'  Gas   •   '+label(map.brake)+'  Brake / reverse   •   '+label(map.camera)+'  Camera   •   '+label(map.pause)+'  Pause   •   Hold '+label(gearButton)+'  Actions':help
    $('walkingHelp').textContent=connected?(map.swap?'Right':'Left')+' stick to run':'WASD / Arrows to run'
    $('kartHelp').textContent=connected?
      (map.swap?'Right':'Left')+' stick · '+label(map.gas)+' gas · '+label(map.brake)+' brake / reverse':
      'WASD / Arrows to drive · Hold brake to reverse'
    for(const name of ['leaveCar','enterCar'])$(name).querySelector('kbd').textContent=connected?label(map.car):'F'
    $('acknowledge').textContent=connected?'End race · '+label(map.pause):'End race ↗'
    if(setting())syncPanel()
    if(typeof ShiftControls!=='undefined')ShiftControls.sync()
  }
  function meters(input){
    for(const [part,amount] of [['Wheel',input?.turn||0],['Gas',input?.gas||0],['Brake',input?.brake||0]]){
      const v=Math.round(amount*100)
      const value=(v<0?'← ':part==='Wheel'&&v>0?'→ ':'')+Math.abs(v)+'%'
      const output=$(part.toLowerCase()+'Out')
      if(output.textContent===value)continue
      output.textContent=value
      $('pad'+part).firstElementChild.style.transform='scaleX('+v/100+')'
    }
  }
  function syncPanel(){
    $('padProfile').textContent=typeof Roster!=='undefined'?Roster.labels[series()]:me.stock?'Stock cars':'Formula'
    for(const key of Object.keys(tuning)){
      const {slider,out}=controls[key]
      slider.value=profile()[key]
      out.textContent=profile()[key]+'%'
    }
    $('padBuzz').disabled=!profile().rumble||!Rumble.supported(pad)
    for(const [key,{keycap,button}] of Object.entries(caps)){
      if(key==='fire'||key==='weapon')button.hidden=!mixedSeries
      const name=key==='swap'?(map.swap?'Right / Left':'Left / Right'):label(map[key])
      keycap.textContent=binding?.key===key?'…':name
      keycap.dataset.key=name
      button.setAttribute('aria-pressed',String(binding?.key===key))
    }
    $('padMessage').textContent=binding?'Press a new button for '+Input.actions[binding.key]+'. Press the D-pad or Esc to cancel.':
      'Select a row to change it. An assigned button swaps actions. Menu controls stay fixed.'
  }
  function capture(key){
    if(key==='swap'){
      map.swap=!map.swap;save(layoutKey(),map);binding=null;status()
    }else if(!pad){
      $('padMessage').textContent='Connect a controller and press a button before assigning controls.'
    }else{
      binding=binding?.key===key?null:{key,axes:Array.from(pad.axes||[]),end:performance.now()+10000}
      syncPanel()
    }
  }
  function bind(pressed,now){
    if(pressed.some(i=>i>=12&&i<=15)||now>binding.end){
      binding=null;syncPanel();return
    }
    let next=pressed.find(i=>typeof i==='number'&&(i<12||i>16))
    // Some unrecognized drivers have two extra axes resting at -1 or +1.
    // Do not guess from stick motion, or turn a centered axis into half gas.
    if(next==null&&['gas','brake'].includes(binding.key)){
      for(let i=4;i<Math.min(16,binding.axes.length);i++){
        const idle=binding.axes[i],delta=Input.axis(pad,i)-idle
        if(Math.abs(idle)>.9&&Math.abs(delta)>1.3){next=(delta>0?'+':'-')+i;break}
      }
    }
    if(next==null)return
    Input.assign(map,binding.key,next)
    save(layoutKey(),map);binding=null;status()
  }
  function initPanel(){
    for(const [key,name] of Object.entries(tuning)){
      const row=document.createElement('label'),slider=document.createElement('input'),out=document.createElement('output')
      row.textContent=name;slider.type='range';slider.id='pad-'+key
      slider.setAttribute('aria-label',name)
      const [low,high]=Input.limits[key]
      slider.min=low;slider.max=high;slider.step=key==='sensitivity'||key==='rumble'?5:1
      out.setAttribute('for',slider.id)
      slider.oninput=()=>{
        profile()[key]=Number(slider.value);out.textContent=slider.value+'%'
        save('pad.'+series(),profile())
        if(key==='rumble'){
          $('padBuzz').disabled=!profile().rumble||!Rumble.supported(pad)
          if(!profile().rumble)Rumble.stop()
        }
      }
      row.append(slider,out);$('padSliders').append(row)
      controls[key]={slider,out}
    }
    for(const [key,name] of Object.entries({swap:'Steer / look',...Input.actions})){
      const button=document.createElement('button'),keycap=document.createElement('kbd')
      button.textContent=key==='jump'?'Handbrake / jump / boost':name;button.className='padBind';button.append(keycap)
      button.onclick=()=>capture(key)
      caps[key]={keycap,button};$('padBindings').append(button)
    }
    $('controllerBtn').onclick=()=>{
      Garage.modal('controllerSetup');syncPanel();meters(null)
    }
    $('padBuzz').onclick=()=>{
      if(!Rumble.test(pad,profile().rumble/100))$('padMessage').textContent='This device could not start vibration.'
    }
    $('padRestore').onclick=()=>{
      binding=null;map=Input.layout();save(layoutKey(),map);status()
    }
    $('padReset').onclick=()=>{
      profiles[series()]=Input.profile(me.stock)
      save('pad.'+series(),profile());syncPanel()
    }
    $('padDone').onclick=()=>Garage.back()
    window.addEventListener('keydown',event=>{
      if(binding&&event.code==='Escape'){
        event.preventDefault();event.stopImmediatePropagation()
        binding=null;syncPanel()
      }
    },true)
  }
  function focus(el){
    if(focused===el)return
    focused?.classList.remove('padFocus')
    focused=el
    if(!el)return
    el.classList.add('padFocus')
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function navigate(pressed,held,now){
    const sheet=Garage.sheet
    if(pressed.includes(1)){
      if(sheet)Garage.back()
      else if(state==='paused')play()
      else if(state!=='grid')showMenu('grid')
      return
    }
    if((pressed.includes(9)||state==='paused'&&pressed.includes(map.pause))&&!sheet){
      if(state==='paused'||state==='grid')play()
      return
    }
    const direction=held.find(i=>i>=12&&i<=15)
    const move=direction!=null&&(pressed.includes(direction)||now>=repeatAt)
    if(!move&&!pressed.includes(0))return
    const root=$(sheet||'panel')
    const items=Array.from(root.querySelectorAll('button,input,select')).filter(el=>!el.disabled&&el.getClientRects().length)
    if(!items.length)return
    let current=items.includes(focused)?focused:null
    if(!current){
      current=sheet==='pitPlan'?$('changes').querySelector('[aria-pressed=true]'):
        sheet==='garage'?$('apply'):sheet?items[0]:$('start')
      if(!items.includes(current))current=items[0]
    }
    if(!move){
      if(current.tagName==='SELECT')shift(current,1)
      else if(current.type!=='range')current.click()
      return
    }
    repeatAt=now+(pressed.includes(direction)?340:105)
    const step=direction===12||direction===14?-1:1
    if(sheet==='styles'){
      root.scrollTop+=step*125
      return
    }
    if(direction>=14&&(current.type==='range'||current.tagName==='SELECT')){
      focus(current)
      shift(current,step)
      return
    }
    if(typeof RaceNav!=='undefined'){
      const next=RaceNav.adjacent(items,current,direction)
      if(next){focus(next);return}
    }
    const i=items.indexOf(current)
    focus(items[(i+step+items.length)%items.length])
  }
  function shift(el,step){
    if(el.tagName==='SELECT'){
      el.selectedIndex=(el.selectedIndex+step+el.options.length)%el.options.length
      el.dispatchEvent(new Event('change',{bubbles:true}))
    }else{
      const ticks=Garage.sheet==='soundMix'?5:1
      if(step>0)el.stepUp(ticks)
      else el.stepDown(ticks)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  // Clockwise from up. The same buttons still call vehicles and rescue
  // tools when no instrument is equipped.
  const musicPads=[12,15,13,14]
  // D-pad left is a photo tap on foot. Give its hold to dispatch only
  // outside Gear, so the extinguisher and drum pads stay responsive.
  let callAt=null
  function radio(pressed,held,now){
    if(!mixedSeries||gearOpen){callAt=null;return}
    if(pressed.includes(14))callAt=now+450
    if(callAt===null)return
    if(now>=callAt){
      requestPolice();callAt=null
    }else if(!held.includes(14)){
      if(me.walk&&!me.walk.kart&&!me.walk.hit)requestAction('photo')
      callAt=null
    }
  }
  function driving(pressed,now){
    // During a manual race the two face buttons bound to pit and ignition
    // operate the paddles. Their normal actions move to the D-pad. The mix
    // remains in the action wheel. On foot all original bindings return.
    const manual=typeof ShiftControls!=='undefined'&&ShiftControls.driving()
    if(!manual&&pressed.includes(13)&&!me.walk&&typeof Mixer!=='undefined'){
      repeatAt=now+340
      Mixer.open()
      focus($('mix-master'))
      return
    }
    const hit=name=>pressed.includes(manual&&name==='pit'?12:manual&&name==='engine'?13:map[name])
    if(hit('pause')){
      if(!me.d.out)pause()
      else if(!$('acknowledge').hidden)$('acknowledge').click()
      return
    }
    if(mixedSeries&&canUseWeapon()){
      if(hit('weapon'))cycleWeapon()
      if(hit('fire'))armWeapon()
    }
    if(me.walk&&!me.walk.kart){
      if(me.walk.hit){
        if(hit('jump'))requestAction('medic')
        return
      }
      if(pressed.includes(gearButton)){toggleGear();return}
      if(typeof gearOpen!=='undefined'&&gearOpen){
        const phrase=me.walk.instrument&&musicPads.find(i=>pressed.includes(i))
        if(phrase)requestAction('lead'+(musicPads.indexOf(phrase)+1))
        else if(pressed.includes(12))requestAction('comet')
        else if(pressed.includes(14))requestAction('spray')
        else if(pressed.includes(15))requestAction('rescue')
        else if(pressed.includes(13)&&!Online.active)requestAction('drill')
        else if(hit('gas')&&!me.walk.instrument)requestAction('rocket')
        else if(hit('jump'))requestAction('guitar')
        else if(hit('engine'))requestAction('drums')
        else if(pressed.includes(funButton)&&me.walk.instrument)requestAction('use')
        return
      }
    }
    if(pressed.includes(13)&&me.walk){requestAction('kart');return}
    if(hit('car')&&startTheftPress('pad'))return
    if(me.walk?.kart){
      if(hit('car'))requestAction('kart')
      else if(me.kart?.comet&&pressed.includes(15))requestAction('eject')
      else if(me.kart?.comet&&pressed.includes(12))requestAction('park')
      else if(me.kart?.comet&&hit('pit'))requestAction('flip')
      else if(me.kart?.comet&&hit('jump'))requestAction('jump')
      else if(me.kart?.comet&&pressed.includes(funButton))requestAction('fun')
      else if(!me.kart?.comet&&hit('engine'))requestAction('use')
      return
    }
    if(me.walk&&typeof footballMatch==='function'&&footballMatch()){
      // LB remains a football control on defense and during dead balls.
      if(pressed.includes(funButton)){playBall();return}
      if(hit('pit')){requestAction('receiver');return}
    }
    if(me.walk&&pressed.includes(funButton)){
      const pass=typeof Football!=='undefined'&&mixedSeries&&!$('footballPass').hidden
      requestAction(pass?'football':'fun');return
    }
    if(pressed.includes(15)&&(me.walk||!$('giveRide').hidden)){
      // Keep Ride everywhere except beside a patient or while giving aid.
      const help=me.walk&&(me.rescue?.reviving!=null||typeof Recovery!=='undefined'&&Recovery.inReach(me,cars))
      requestAction(help?'rescue':'ride')
      return
    }
    if(pressed.includes(12)&&me.walk){requestAction('scoot');return}
    if(pressed.includes(14)&&me.walk&&!mixedSeries){requestAction('photo');return}
    if(hit('camera')&&!me.walk){cycleCamera();return}
    if(hit('car')){
      if(me.walk)requestAction('enter')
      else if(count<=0&&Foot.canExit(me))requestAction('exit')
      else if(!me.d.out)notice(mixedSeries?'Stop to get out. Switch off first to deter thieves.':'Stop and switch off the engine before getting out.')
      return
    }
    if(me.walk){
      if(hit('jump'))requestAction('jump')
      else if(hit('pit'))useHelmet()
      else if(hit('engine'))requestAction('use')
      else if(hit('gas'))requestAction('dash')
      else if(hit('camera'))requestAction('flag')
      else if(hit('brake'))requestAction('return')
    }else if(hit('engine'))toggleEngine()
    else if(hit('pit')&&!me.d.out){
      if(canBox(me)||typeof Pit!=='undefined'&&Pit.editable?.(me.pit))Garage.selectPit()
      else notice(me.pit?'Pit stop in progress.':'No pit stop available.')
    }
  }
  function clear(){
    if(typeof ShiftControls!=='undefined')ShiftControls.releasePad()
    endTheftPress('pad')
    callAt=null
    sample=null;binding=null;focus(null);Rumble.stop()
    $('padPedals').hidden=true
  }
  function disconnect(){
    if(!pad)return
    if(typeof ActionWheel!=='undefined')ActionWheel.close()
    const driving=active&&state==='run'
    pad=null;previous=null;active=false;blocked=false;waitingForRelease=false
    clear();status()
    if(setting())meters(null)
    if(driving){
      if(!Online.active&&!me.d.out)pause()
      notice(Online.active?'Controller disconnected · Race continues':'Controller disconnected')
    }
  }
  function suspend(){
    previous=null
    if(pad&&active)blocked=true
    const listening=!!binding
    clear()
    if(listening&&setting())syncPanel()
  }
  function device(){
    if(!navigator.getGamepads||failed)return null
    try{
      const list=navigator.getGamepads()
      let first=null
      for(const p of list){
        if(!p||p.connected===false||!p.buttons?.length)continue
        if(pad&&p.index===pad.index&&p.id===pad.id)return p
        if(!first||p.mapping==='standard'&&first.mapping!=='standard')first=p
      }
      return first
    }catch{
      if(!failed){failed=true;status()}
      return null
    }
  }
  function poll(now){
    if(document.hidden||!document.hasFocus()){
      if(sample||previous)suspend()
      return
    }
    const found=device()
    if(pad&&(!found||pad.index!==found.index||pad.id!==found.id))disconnect()
    if(!found)return
    const fresh=!pad
    pad=found
    if(fresh){
      map=Input.layout(load(layoutKey()))
      failed=false;status()
      if($('padNotice').textContent.startsWith('Controller disconnected'))$('padNotice').hidden=true
    }
    const held=[]
    for(let i=0;i<Math.min(32,pad.buttons.length);i++)if(Input.value(pad,i)>.5)held.push(i)
    for(const key of Object.values(map))if(typeof key==='string'&&Input.value(pad,key)>.5)held.push(key)
    // First press exposes the pad in some browsers. Consume that press
    // rather than starting a race or toggling ignition on connection.
    const pressed=previous?held.filter(i=>!previous.includes(i)):[]
    if(previous?.includes(map.car)&&!held.includes(map.car))endTheftPress('pad',true)
    previous=held
    if(blocked){
      // Guard against stale input after losing focus. A small amount of
      // hardware drift must never lock out a pad with zero configured dead zone.
      const test=Input.read(pad,map,profile())
      if(Math.max(test.gas,test.brake)<.06&&Math.hypot(test.walkX,test.walkY)<.13&&Math.hypot(test.look.x,test.look.y)<.13){
        blocked=false
        if(waitingForRelease)$('padNotice').hidden=true
        waitingForRelease=false
      }
    }
    if(setting()){
      meters(Input.read(pad,map,profile()))
      if(binding){bind(pressed,now);return}
    }
    if(typeof Cockpit!=='undefined'&&Cockpit.isOpen){
      sample=null;active=false
      Cockpit.pad(pressed,held,now)
      return
    }
    if(state!=='run'||Garage.sheet){
      sample=null;active=false
      const before=Garage.sheet
      navigate(pressed,held,now)
      if(Garage.sheet&&Garage.sheet!==before){
        const root=$(Garage.sheet)
        const initial=Garage.sheet==='garage'?$('apply'):Garage.sheet==='pitPlan'?$('changes').querySelector('[aria-pressed=true]'):root.querySelector('input:not([disabled]),button:not([disabled])')
        if(initial?.getClientRects().length)focus(initial)
      }
      return
    }
    const vehicle=me.walk?.kart&&me.kart||me
    const input=Input.read(pad,map,profile(),vehicle.v,!!(vehicle.skating||vehicle.sliding))
    if(blocked){
      if(!waitingForRelease)notice('Release both triggers and center the sticks to resume.')
      waitingForRelease=true
      if(pressed.includes(map.pause))pause()
      return
    }
    // Only a fresh racing press can start a slide. A held Select button
    // from the grid, service screen or action wheel must never lock a wheel.
    const heldBrake=sample?.handbrake
    sample=input
    if(typeof ActionWheel!=='undefined'&&ActionWheel.pad(pressed,held,gearButton,input.look,now)){
      input.look={x:0,y:0}
      if(typeof ShiftControls!=='undefined')ShiftControls.releasePad()
      callAt=null
      return
    }
    if(me.role?.kind==='pitCrew'||me.role?.kind==='commentator'){
      if(pressed.includes(14))$('rolePrev').click()
      if(pressed.includes(15))$('roleNext').click()
      if(pressed.includes(0))$('roleUse').click()
      if(pressed.some(b=>[0,14,15].includes(b)))return
    }
    if(held.includes(map.jump)&&(pressed.includes(map.jump)||heldBrake)&&
      typeof handbrakeInput==='function'&&handbrakeInput())input.handbrake=true
    if(typeof ShiftControls!=='undefined'&&ShiftControls.driving())
      ShiftControls.pad(held.includes(funButton),pressed.includes(map.pit),pressed.includes(map.engine))
    radio(pressed,held,now)
    if(input.gas||input.brake||input.turn||input.walkX||input.walkY||input.look.x||input.look.y||pressed.length)active=true
    if(pressed.length)driving(pressed,now)
  }
  function feedback(car,impact,dt){
    if(!sample||!active||!pad||Garage.sheet)return
    const kart=car.walk?.kart&&car.kart
    Rumble.update(pad,kart||car,kart?kart.impact:impact,dt,profile().rumble/100)
    if(sfx&&RaceAudio.needsGesture&&!unlockHint){
      unlockHint=true;notice('Click the game or press a key to enable sound.')
    }
    const pedals=$('padPedals')
    pedals.hidden=!!(car.walk||car.d.out||car.pit)
    if(!pedals.hidden){
      pedals.firstElementChild.style.setProperty('--pressure',sample.brake)
      pedals.lastElementChild.style.setProperty('--pressure',sample.gas)
    }
  }
  function init(){
    for(const name of ['formula','stock','bike','pod','chariot','prototype','atv','rally'])profiles[name]=Input.profile(name==='stock',load('pad.'+name))
    help=$('help').textContent;failed=!navigator.getGamepads
    initPanel();status()
    window.addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===pad?.index)disconnect()})
    window.addEventListener('blur',suspend)
    window.addEventListener('pagehide',suspend)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
    const gesture=()=>{
      if((state==='run'&&!Garage.sheet||Garage.sheet==='soundMix')&&sfx&&RaceAudio.needsGesture)RaceAudio.unlock()
    }
    window.addEventListener('pointerdown',()=>{focus(null);gesture()},true)
    window.addEventListener('keydown',gesture,true)
  }
  return {init,clear,poll,feedback,spareButtons,get look(){return sample?.look},
    get shiftKeys(){return pad?{down:label(map.pit),up:label(map.engine),clutch:label(funButton)}:null},
    key(name){return pad?label(name==='gear'?gearButton:name==='fun'?funButton:map[name]):''},
    get jamHold(){
      if(!sample||!previous)return false
      return gearOpen?previous.includes(funButton)||musicPads.some(i=>previous.includes(i)):previous.includes(map.engine)
    },
    // Use both axes of the steering stick for a single dodge, without
    // changing how the triggers control acceleration on ordinary frames.
    get flipAim(){
      if(sample&&Math.hypot(sample.walkX,sample.walkY)>.22)
        return {turn:sample.walkX,throttle:sample.walkY}
    },
    get jet(){return !!(sample&&previous?.includes(map.engine))},
    get boost(){return !!(sample&&previous?.includes(map.jump))},
    get handbrake(){return !!sample?.handbrake},
    get fire(){return !!(sample&&previous?.includes(map.fire))},
    combine:(...args)=>Input.combine(sample,...args)}
})()
