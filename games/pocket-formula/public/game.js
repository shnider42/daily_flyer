'use strict'
const menu=document.querySelector('main'),touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
const qualities=['Auto','Low','High']
const levels={
  basic:'Light scuffs and small handling penalties. No car failures.',
  medium:'Wing loss and punctures. Severe impacts can cause a rollover or fire.',
  hardcore:'Full damage. Rollovers, breakups, engine failures and rare explosions.'
}
const chaosLevels={
  basic:'Light damage. Trade bumps and keep racing.',
  medium:'Hard hits cost speed and control. A major crash can end your race.',
  hardcore:'Full damage. Lost wheels, broken harnesses and turbine failures.'
}
const harnessLevels={
  basic:'Light damage. Rest the horses between surges.',
  medium:'Wheel and harness damage can slow your team. Avoid side impacts.',
  hardcore:'Lose wheels, horses or your seat in a hard crash.'
}
const bikeLevels={
  basic:'Light damage. A high-speed hit can throw you off your bike.',
  medium:'Punctures and impact damage. Wheelies make it easier to lose your seat.',
  hardcore:'Full damage. Hard crashes can throw riders or destroy a bike.'
}
const podLevels={
  basic:'Reduced impact damage. Protect both turbines to keep your boost.',
  medium:'A damaged turbine pulls the pod sideways. Losing one disables boost.',
  hardcore:'Full damage. A hard impact can shear off turbines or rupture a pod.'
}
const stockLevels={
  basic:'Light scuffs and small handling penalties. No car failures.',
  medium:'Crushed panels and punctures. Severe impacts can roll a car or start a fire.',
  hardcore:'Axle failures, fires and rollovers. Violent hits can strip a car down to its cage.'
}
function pref(key,fallback){try{return localStorage.getItem('pf.'+key)||fallback}catch{return fallback}}
function store(key,v){try{localStorage.setItem('pf.'+key,v)}catch{}}
let level=pref('damage','medium'),quality=pref('quality','Auto'),cameraMode=pref('camera','angled')
const cameras={angled:['Angled','Angle'],chase:['Chase','Chase'],onboard:['Onboard','Onbrd'],flat:['Flat','Flat']}
if(!Object.hasOwn(cameras,cameraMode))cameraMode='angled'
let angled=cameraMode!=='flat'
// One preference follows the player from the pit wall to the park.
// Inherit the race view until they choose one. There is no cockpit on foot.
const tracksideViews=['angled','chase','flat']
let footView=pref('footView','')
if(!tracksideViews.includes(footView))footView=''
function tracksideMode(){
  if(me.walk&&(state==='run'||state==='paused'))
    return footView||(cameraMode==='onboard'?'chase':cameraMode)
}
let smoothing=Number(pref('smoothing','35'))
if(!Number.isFinite(smoothing)||smoothing<0||smoothing>100)smoothing=35
if(!Object.hasOwn(levels,level))level='medium'
if(!qualities.includes(quality))quality='Auto'
let state='grid',steer=0,gas=0,keys={},sfx=pref('sound','on')!=='off'
let last=performance.now(),carry=0,menuArtDirty=true
$('pads').hidden=!touch
$('help').textContent=touch?'Tap arrows to steer  •  Hold brake to reverse':'← →  Steer     •     ↑  Accelerate     •     ↓  Brake / hold to reverse     •     C  Camera     •     P  Pause'
function time(seconds=clock){let n=Math.floor(seconds*100);return Math.floor(n/6000)+':'+((n%6000)/100).toFixed(2).padStart(5,'0')}
function settings(){
  if(typeof Mixer!=='undefined')Mixer.apply()
  for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(level===b.dataset.level))
  $('hint').textContent=(mixedSeries?chaosLevels:me.kind==='chariot'?harnessLevels:me.kind==='bike'?bikeLevels:me.kind==='pod'?podLevels:me.stock?stockLevels:levels)[level]
  cameraLabel()
  $('quality').querySelector('strong').textContent=quality
  $('soundState').textContent=sfx?'ON':'OFF'
  $('sound').setAttribute('aria-pressed',String(sfx))
  $('smoothing').value=String(smoothing)
  $('smoothingValue').textContent=smoothing+'%'
  dirty=true
}
$('smoothing').oninput=e=>{
  smoothing=Number(e.target.value)
  $('smoothingValue').textContent=smoothing+'%'
  store('smoothing',String(smoothing))
  dirty=true
}
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>{
  level=b.dataset.level;store(Garage.isChaos?'chaos.damage':'damage',level);settings()
}
let shownCamera
function cameraLabel(){
  const mode=tracksideMode()||cameraMode
  shownCamera=mode
  const [name,short]=cameras[mode]
  $('angle').querySelector('strong').textContent=name
  $('camLabel').textContent=mode==='onboard'?(me.kind==='chariot'?'Reins':me.kind==='pod'?'Pod':me.kind==='bike'||me.kind==='atv'?'Bars':me.stock||me.kind==='tuner'||me.kind==='rally'?'Hood':me.kind==='prototype'?'Cockpit':'Nose'):short
  $('cycleCam').setAttribute('aria-label',name+' view. Cycle camera (C)')
}
function cycleCamera(){
  if(typeof RolesUI!=='undefined'&&state==='run'&&RolesUI.camera(me))return
  if(Garage.sheet&&Garage.sheet!=='options')return
  const side=tracksideMode()
  if(side){
    footView=tracksideViews[(tracksideViews.indexOf(side)+1)%tracksideViews.length]
    store('footView',footView)
  }else{
    if(state==='run'&&me.walk)return
    const modes=Object.keys(cameras)
    cameraMode=modes[(modes.indexOf(cameraMode)+1)%modes.length]
    angled=cameraMode!=='flat'
    store('camera',cameraMode)
  }
  cameraLabel()
  dirty=true
}
$('angle').onclick=$('cycleCam').onclick=cycleCamera
$('quality').onclick=()=>{quality=qualities[(qualities.indexOf(quality)+1)%3];store('quality',quality);sizeScreen();settings()}
function setAudio(on){
  sfx=on
  if(!on)RaceAudio.silence()
  else if(state==='run')RaceAudio.unlock()
  store('sound',sfx?'on':'off')
  settings()
}
$('sound').onclick=()=>setAudio(!sfx)
let engineDisplay=''
function syncEngine(){
  const retired=!!me.d?.out,auto=!!me.pit&&!retired
  const label=retired?'IDLE':me.kind==='chariot'?'TEAM':me.kind==='pod'?'POD':me.kind==='bike'?'BIKE':me.kind==='atv'?'ATV':me.kind==='tuner'?Roster.tuner(me.tunerModel).motor:me.kind==='rally'?'I4':me.kind==='prototype'?'V6':me.stock?'V8':'V10',value=auto?'AUTO':me.engineOff?'OFF':'ON'
  if(engineDisplay===label+value)return
  engineDisplay=label+value
  const button=$('engine')
  button.disabled=auto
  button.setAttribute('aria-pressed',String(!me.engineOff))
  button.setAttribute('aria-label',retired?'Nearby idling engines':me.kind==='chariot'?'Halt or release the team':'Engine ignition')
  button.title=retired?'Toggle nearby idling engines (E)':auto?'Pit crew controls ignition':me.kind==='chariot'?'Halt or release the team (E)':
    me.engineOff?'Restart engine (E)':'Switch off engine and coast (E)'
  $('engineLabel').textContent=label
  $('engineState').textContent=value
}
function toggleEngine(){
  if(state!=='run'||Garage.sheet||me.walk||me.pit&&!me.d?.out)return
  me.engineOff=!me.engineOff
  syncEngine()
}
$('engine').onclick=toggleEngine
const stick=$('left'),demo=$('testStick'),handbrake=$('handbrake'),pedals=[$('accelerate'),$('brake'),handbrake]
// On desktop keep the same working button next to the speedometer.
if(!touch)$('speed').append(handbrake)
let handHeld=false
function canHandbrake(){
  return state==='run'&&typeof Drift!=='undefined'&&Drift.supports(me)&&
    !me.walk&&!me.d?.out&&!me.finished&&!me.pit&&!Online.ended
}
function handbrakeInput(){
  return canHandbrake()&&!Garage.sheet&&!(typeof ActionWheel!=='undefined'&&ActionWheel.isOpen)&&
    !(typeof Cockpit!=='undefined'&&Cockpit.isOpen)
}
function holdingHandbrake(){
  return !!(keys.handbrake||handHeld||typeof Controller!=='undefined'&&Controller.handbrake)
}
function handbrakeHud(){
  const visible=canHandbrake()
  if(handbrake.hidden===visible)handbrake.hidden=!visible
  if(!visible){
    delete keys.handbrake
    if(handHeld)for(const [id,p] of contactsById)if(p.pedal===handbrake)releaseControl(id)
    return
  }
  if(!touch){
    const key=typeof Controller!=='undefined'&&Controller.key?.('jump')||'Space'
    if($('handbrakeKey').textContent!==key)$('handbrakeKey').textContent=key
  }
  const pressed=holdingHandbrake()&&handbrakeInput()
  if(handbrake.ariaPressed!==String(pressed))handbrake.setAttribute('aria-pressed',String(pressed))
}
let sensitivity=Number(pref('steerSensitivity','100')),adaptive=pref('steerMode','adaptive')!=='fixed'
if(!Number.isFinite(sensitivity)||sensitivity<65||sensitivity>150)sensitivity=100
function showTuning(){
  const wide=typeof Cockpit!=='undefined'&&Cockpit.prefs.layout==='wide'
  // The compact pads use finger-relative sensitivity. The wide rail
  // always uses its entire visible width, adjusted in Controls instead.
  $('tune').hidden=!touch||wide
  $('sensitivity').value=String(sensitivity)
  $('sensValue').textContent=sensitivity+'%'
  for(const el of document.querySelectorAll('[data-mode]')){
    el.setAttribute('aria-pressed',String((el.dataset.mode==='adaptive')===adaptive))
  }
  $('steerNote').textContent=adaptive?
    'Rest your thumb near the middle, then slide left or right. Tap an arrow for a sharp turn.':
    'The middle of the pad is always straight ahead. Press either side to turn.'
  if(touch)$('help').textContent=wide?'Steer along the bottom  •  Slide up for gas, down to brake':
    adaptive?'Slide to steer  •  Hold brake to reverse':'Tap arrows to steer  •  Hold brake to reverse'
}
function saveTuning(){
  clearInput()
  store('steerSensitivity',String(sensitivity))
  store('steerMode',adaptive?'adaptive':'fixed')
  showTuning()
}
$('tune').onclick=()=>Garage.modal('steeringSetup')
$('sensitivity').oninput=e=>{sensitivity=Number(e.target.value);saveTuning()}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{adaptive=b.dataset.mode==='adaptive';saveTuning()}
$('restoreSteer').onclick=()=>{adaptive=true;sensitivity=100;saveTuning()}
$('saveSteer').onclick=()=>Garage.modal()
showTuning()
const contactsById=new Map()
const runPad=$('runPad')
let footX=0,footY=0,footAction=null,gearOpen=false,boostPointer=null
let musicPointer=null,flipPress=null,flipAim=null,chaosPointer=null,jetPress=null
const musicKeys=['Digit7','Digit8','Digit9','Digit0']
function setGear(open){
  if(gearOpen!==open)musicPointer=null
  gearOpen=open
  $('hud').classList.toggle('gearOpen',open)
  $('gearTray').hidden=!open
  $('openGear').setAttribute?.('aria-expanded',String(open))
}
function toggleGear(){
  const w=me.walk
  if(state==='run'&&w?.post&&!w.hit&&!w.gust&&!w.kart&&!w.scoot&&!w.camera&&w.ride==null&&!Online.ended)setGear(!gearOpen)
}
$('hud').classList.toggle('touch',touch)
function canDrill(){
  return !Online.active&&typeof Timing!=='undefined'&&Timing.footStart
}
function awaitingComet(){
  const k=me.walk?.kart&&me.kart
  return !!(k?.comet&&(k.reboot||k.burst||k.pilot))
}
function requestDuty(action){
  if(state!=='run'||Garage.sheet||count>0||Online.ended||me.finished||timed)return
  if(Online.active)Online.action(action)
  else footAction={action,actionSeq:(me.actionSeq||0)+1}
}
function footballMatch(){
  if(!mixedSeries||typeof Football==='undefined'||!me.walk||me.walk.kart)return
  const match=Football.state(cars)?.match
  if(match?.players.includes(me.id))return match
}
function playBall(){
  const action=Football.command(me,cars)
  if(!action)return
  // Keep a same-frame target change ahead of Snap or Throw in solo play.
  if(!Online.active&&footAction?.action==='receiver'){
    const m=footballMatch()
    if(m?.qb===me.id)footAction.follow={action,play:m.play}
    return
  }
  requestAction(action)
}
function requestAction(action,aim=null){
  if(action==='use'&&me.walk?.kart&&me.kart?.fleet)return requestDuty('fleetUse')
  if(typeof raceActivities!=='undefined'&&!raceActivities)return
  if(state!=='run'||Garage.sheet||count>0||Online.ended||me.walk?.gust||me.walk?.hit&&action!=='medic')return
  if(me.walk?.kart){
    const k=me.kart
    if(action!=='kart'&&action!=='use'&&!(k?.comet&&['jump','fun','comet','flip','park','eject'].includes(action)))return
    if(k?.comet){
      if(awaitingComet()||k.blaze&&action!=='eject')return
      // Capture aim on the button edge, even when the first jump is
      // awaiting the server. Pedal triggers never aim a gamepad dodge.
      if(action==='jump'||action==='flip'){
        const {turn,throttle}=aim||controls('aim')
        flipAim={turn,throttle}
        if(action==='flip'&&Math.hypot(turn,throttle)<.21)flipAim.throttle=1
        if(action==='jump'&&(k.park?!k.grounded:k.z||k.vz))action='flip'
      }
    }
  }else if(action==='flip'||action==='park'||action==='eject')return
  if(action==='drill'&&(!me.walk||!canDrill()))return
  // Holding boost launches directly in physics. Preserve a same-frame
  // serve instead of overwriting it with the redundant jump tap.
  if(action==='jump'&&me.walk?.kart&&footAction?.action==='fun')return
  if(Online.active)Online.action(action)
  else footAction={action,actionSeq:(me.actionSeq||0)+1}
}
// Reuse the driver's get-in control. Only defer a tap when both the
// player's own car and a second, stealable ride are in reach.
let theftPress=null
function theftOption(){
  if(!mixedSeries||state!=='run'||count>0||Garage.sheet||Online.ended||typeof Theft==='undefined')return
  if(!me.walk||me.walk.kart)return Theft.threat(me,cars)
  const w=me.walk
  if(w.hit||w.gust||gearOpen)return
  if(!w.theft)return Theft.target(me,cars)
  const owner=cars[w.theft.target]
  return w.theft.kart?owner?.kart:owner
}
function startTheftPress(source){
  const target=theftOption()
  if(!target)return false
  if(theftPress)return true
  const tap=typeof source==='string'&&me.walk&&Foot.canEnter(me)
  theftPress={source,id:target.id,walking:!!me.walk,after:tap?performance.now()+180:0}
  return true
}
function endTheftPress(source,tap=false){
  if(!theftPress||theftPress.source!==source)return
  const hold=theftPress
  theftPress=null
  if(tap&&performance.now()<hold.after&&Foot.canEnter(me))requestAction('enter')
}
for(const id of ['stealRide','resistTheft']){
  const b=$(id)
  b.onpointerdown=e=>{
    if(e.button!==0||theftPress||b.hidden||!startTheftPress(e.pointerId))return
    e.preventDefault()
    b.setPointerCapture?.(e.pointerId)
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>endTheftPress(e.pointerId)
  b.oncontextmenu=e=>e.preventDefault()
}
// A second thumb may never generate a native click while the first
// owns the joystick. Dispatch at touch-down and suppress its later click.
function bindTrackButton(id,act,musical=false){
  const b=$(id)
  let lastTouch=-Infinity
  b.onpointerdown=e=>{
    if(b.disabled)return
    if(musical&&me.walk?.instrument){
      if(e.button!==0||musicPointer!==null)return
      musicPointer=e.pointerId
      b.setPointerCapture?.(musicPointer)
    }else if(e.pointerType!=='touch')return
    e.preventDefault()
    lastTouch=performance.now()
    act()
  }
  if(musical)b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
    if(e.pointerId===musicPointer)musicPointer=null
  }
  b.addEventListener?.('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
  b.onclick=e=>{
    // A long mouse hold ends with a click too. Only assistive or keyboard
    // clicks should initiate a second pointer-free performance.
    if(e?.pointerType==='touch'||e?.detail&&(musical&&me.walk?.instrument||performance.now()-lastTouch<500))return
    act()
  }
}
for(const [id,action] of Object.entries({
  leaveCar:'exit',enterCar:'enter',jumpWall:'jump',dashFoot:'dash',useKit:'use',
  waveFlag:'flag',returnFoot:'return',goScoot:'scoot',takePhoto:'photo',getRide:'ride',giveRide:'ride',
  footballTarget:'receiver',getKart:'kart',goFun:'fun',getComet:'comet',startDrill:'drill',sprayFire:'spray',
  ejectComet:'eject',stuntPark:'park',
  reportInjury:'medic',callMedic:'medic',fireRocket:'rocket',dragDriver:'rescue',guitar:'guitar',drums:'drums',playFill:'use',serveBall:'fun',
  lead1:'lead1',lead2:'lead2',lead3:'lead3',lead4:'lead4'
}))bindTrackButton(id,()=>requestAction(action),action==='use'||action.startsWith('lead'))
bindTrackButton('footballPass',playBall)
bindTrackButton('openGear',toggleGear)
// Buffer a single press across the 35 ms network send interval. Calls
// remain available after a hit, independently of the medic and gear.
let policeUntil=0
function requestPolice(){
  if(mixedSeries&&state==='run'&&count<=0&&!Online.ended&&!Garage.sheet&&
    typeof Police!=='undefined'&&Police.canCall(me))policeUntil=performance.now()+180
}
bindTrackButton('callPolice',requestPolice)
const chaosWeapons={pistol:'Pistol',machine:'Machine gun',mine:'Land mine',oil:'Oil slick',spikes:'Spike strip'}
const weaponOrder=typeof Combat!=='undefined'?Combat.tools:Object.keys(chaosWeapons)
let selectedWeapon='pistol',firePointer=null,fireUntil=0
function canUseWeapon(){
  return mixedSeries&&state==='run'&&count<=0&&!Online.ended&&!gearOpen&&!Garage.sheet&&
    typeof Combat!=='undefined'&&Combat.ready(me)
}
function cycleWeapon(){
  if(!canUseWeapon())return
  selectedWeapon=weaponOrder[(weaponOrder.indexOf(selectedWeapon)+1)%weaponOrder.length]
  fireUntil=0
}
// Keep a short tap visible across a network send or a missed frame.
function armWeapon(){fireUntil=performance.now()+100}
bindTrackButton('nextWeapon',cycleWeapon)
const trigger=$('useWeapon')
trigger.onpointerdown=e=>{
  if(!canUseWeapon()||e.button!==0||firePointer!==null)return
  e.preventDefault()
  firePointer=e.pointerId
  trigger.setPointerCapture?.(e.pointerId)
  armWeapon()
}
trigger.onpointerup=trigger.onpointercancel=trigger.onlostpointercapture=e=>{
  if(firePointer!==e.pointerId)return
  firePointer=null
  if(e.type==='pointercancel')fireUntil=0
}
trigger.oncontextmenu=e=>e.preventDefault()
trigger.onclick=e=>{if(!e.detail&&canUseWeapon())armWeapon()}
// A quick tap uses current steering. Swiping the flip pad gives touch
// drivers all directions, including backflips without holding the brake.
const flipPad=$('flipComet')
flipPad.onpointerdown=e=>{
  if(flipPad.disabled||e.button!==0||flipPress||!me.walk?.kart||!me.kart?.comet)return
  e.preventDefault()
  flipPress={id:e.pointerId,x:e.clientX,y:e.clientY}
  flipPad.setPointerCapture?.(e.pointerId)
}
flipPad.onpointermove=flipPad.onpointerup=e=>{
  if(e.pointerId!==flipPress?.id)return
  const x=e.clientX-flipPress.x,y=flipPress.y-e.clientY,d=Math.hypot(x,y)
  if(d<20&&e.type!=='pointerup')return
  flipPress=null
  requestAction('flip',d>=20?{turn:x/d,throttle:y/d}:null)
}
flipPad.onpointercancel=flipPad.onlostpointercapture=e=>{
  if(e.pointerId===flipPress?.id)flipPress=null
}
flipPad.onclick=e=>{if(!e.detail&&!e.pointerType)requestAction('flip')}
const fly=$('fly')
fly.onpointerdown=e=>{
  if(fly.disabled||boostPointer!==null||!me.walk?.kart||!(me.kart?.comet||me.kart?.fleet==='helicopter'))return
  e.preventDefault()
  boostPointer=e.pointerId
  fly.setPointerCapture?.(boostPointer)
  if(me.kart.comet)requestAction('jump')
}
fly.onpointerup=fly.onpointercancel=fly.onlostpointercapture=e=>{
  if(e.pointerId===boostPointer)boostPointer=null
}
fly.onclick=e=>{if(!e.detail&&!e.pointerType)requestAction('jump')}
// A single thumb can hold the class ability and keep accelerating.
// Car controls and the on-foot Comet keep their existing bindings.
const jetPad=$('jetComet')
jetPad.onpointerdown=e=>{
  if(e.button!==0||jetPad.disabled||jetPress||!me.walk?.kart||!me.kart?.comet)return
  e.preventDefault()
  jetPress={id:e.pointerId,y:e.clientY,pitch:0}
  jetPad.setPointerCapture?.(e.pointerId)
}
jetPad.onpointermove=e=>{
  if(e.pointerId!==jetPress?.id)return
  const dy=jetPress.y-e.clientY
  jetPress.pitch=Math.sign(dy)*clamp((Math.abs(dy)-8)/46,0,1)
}
jetPad.onpointerup=jetPad.onpointercancel=jetPad.onlostpointercapture=e=>{
  if(e.pointerId===jetPress?.id)jetPress=null
}
const chaosBoost=$('chaosBoost')
chaosBoost.onpointerdown=e=>{
  if(state!=='run'||Garage.sheet||me.walk||me.d.out||!guestRig(me)||chaosPointer!==null||e.button!==0)return
  e.preventDefault()
  chaosPointer=e.pointerId
  chaosBoost.setPointerCapture?.(e.pointerId)
  chaosBoost.setAttribute('aria-pressed','true')
}
function releaseChaos(){
  chaosPointer=null
  chaosBoost.setAttribute('aria-pressed','false')
}
chaosBoost.onpointerup=chaosBoost.onpointercancel=chaosBoost.onlostpointercapture=e=>{
  if(e.pointerId===chaosPointer)releaseChaos()
}
function useHelmet(){requestAction(me.walk?.thrown?'pickup':'throw')}
bindTrackButton('throwHelmet',useHelmet)
function runStick(e,press){
  const r=press.rect
  const x=e?(e.clientX-r.left-r.width/2)/(.33*r.width):0
  const y=e?(r.top+r.height/2-e.clientY)/(.33*r.height):0
  const distance=Math.hypot(x,y)
  const gain=distance<.09?0:1/max(1,distance)
  footX=x*gain;footY=y*gain
  runPad.querySelector('i').style.transform='translate('+footX*32+'px,'+(-footY*32)+'px)'
}
function updatePedals(){
  let accelerate=false,brake=false
  handHeld=false
  for(const press of contactsById.values()){
    if(press.pedal===pedals[0])accelerate=true
    if(press.pedal===pedals[1])brake=true
    if(press.pedal===handbrake)handHeld=true
  }
  // The wide layout's independent vertical axis owns the throttle.
  if(!wideDrive||Cockpit.prefs.layout!=='wide')gas=brake?-1:accelerate?1:0
  pedals[0].setAttribute('aria-pressed',String(accelerate))
  pedals[1].setAttribute('aria-pressed',String(brake))
}
function setSteering(el,value,offset=0){
  if(el===stick)steer=value
  else $('sampleTurn').textContent=value?(value<0?'Left ':'Right ')+Math.round(100*abs(value))+'%':'Center'
  el.querySelector('b').style.transform=offset?'translateX('+offset+'px)':''
  el.querySelector('i').style.transform='scaleX('+value+')'
  el.classList.toggle('held',!!offset||!!value)
}
function releaseControl(id){
  const press=contactsById.get(id)
  if(!press)return
  contactsById.delete(id)
  if(press.source===runPad)runStick(null,press)
  else if(press.steering)setSteering(press.source,0)
  else updatePedals()
  try{
    if(press.source.hasPointerCapture?.(id))press.source.releasePointerCapture(id)
  }catch{} // The OS may already have removed the pointer.
}
function canDriveTouch(){
  if(state!=='run'||Garage.sheet)return false
  return me.walk?me.walk.kart&&!me.walk.hit&&!Online.ended:!me.d?.out
}
const wideDrive=touch&&typeof Cockpit!=='undefined'?Cockpit.bindWide?.($('pads'),{
  allowed:canDriveTouch,
  change(x,y){steer=x;gas=y}
}):null
function clearInput(){
  if(typeof ShiftControls!=='undefined')ShiftControls.reset()
  wideDrive?.clear()
  if(typeof ActionWheel!=='undefined')ActionWheel.close()
  if(typeof Controller!=='undefined')Controller.clear()
  theftPress=null
  firePointer=null;fireUntil=0
  policeUntil=0
  if(chaosPointer!==null)releaseChaos()
  keys={};footAction=null;boostPointer=musicPointer=flipPress=flipAim=jetPress=null;setGear(false)
  for(const id of contactsById.keys())releaseControl(id)
}
function moveStick(e,press){
  const el=press.source
  // Measure once per contact, in unzoomed CSS pixels. Only X matters, so
  // drifting up the screen with a thumb never drops or amplifies a turn.
  if(press.origin===undefined){
    const r=el.getBoundingClientRect(),width=el.offsetWidth
    if(!r.width)return
    press.scale=width/r.width
    press.mid=r.left+r.width/2
    press.limit=max(20,(width-54)/2)
    press.travel=min(39,press.limit)*100/sensitivity
    const x=(e.clientX-press.mid)*press.scale
    // A middle landing sets neutral under the thumb. Blend continuously
    // out to the arrow so edge taps still request lock without a swipe.
    const inner=width*.15,outer=width*.315
    const intent=clamp((abs(x)-inner)/(outer-inner),0,1)
    press.origin=adaptive?x*(1-intent):0
  }
  const x=(e.clientX-press.mid)*press.scale
  const raw=x-press.origin
  const value=Math.sign(raw)*clamp((abs(raw)-1.5)/(press.travel-1.5),0,1)
  setSteering(el,value,clamp(x,-press.limit,press.limit))
}
function moveControl(e){
  const press=contactsById.get(e.pointerId)
  if(!press)return
  if(e.pointerType==='mouse'&&e.buttons===0)return releaseControl(e.pointerId)
  if(press.source===runPad)return runStick(e,press)
  if(press.steering)return moveStick(e,press)
  // A captured pointer keeps its original event target as the thumb slides.
  // Cross the gap without dropping power; enter the other button to switch.
  const a=pedals[0].getBoundingClientRect(),b=pedals[1].getBoundingClientRect()
  const x=e.clientX,y=e.clientY
  if(!a.width)return // Wide power slider and desktop have no pedal targets.
  const slop=18*a.width/pedals[0].offsetWidth
  let next=press.pedal
  const h=handbrakeInput()&&handbrake.getBoundingClientRect()
  // A single thumb can lift off the gas, flick the rear wheels loose
  // and power back out. A second pointer can also hold both controls.
  if(h&&x>=h.left&&x<=h.right&&y>=h.top&&y<=h.bottom)next=handbrake
  else if(x<min(a.left,b.left)-slop||x>max(a.right,b.right)+slop||y<min(a.top,b.top)-slop||y>max(a.bottom,b.bottom)+slop)next=null
  else if(a.bottom<=b.top){
    if(y<=a.bottom)next=pedals[0]
    else if(y>=b.top)next=pedals[1]
  }else if(x>=a.left)next=pedals[0]
  else if(x<=b.right)next=pedals[1]
  if(press.pedal!==next){press.pedal=next;updatePedals()}
}
for(const el of [stick,demo,runPad,...pedals]){
  el.oncontextmenu=e=>e.preventDefault()
  el.onpointerdown=e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return
    if(el===demo?Garage.sheet!=='steeringSetup':state!=='run'||Garage.sheet)return
    if(el===handbrake&&!handbrakeInput())return
    if(el===runPad){
      if(!me.walk||me.walk.kart||me.walk.hit||me.walk.gust)return
    }else if(el!==demo&&!canDriveTouch())return
    e.preventDefault()
    // A fresh press must always be able to replace a missing release.
    for(const [id,press] of contactsById){
      if(id===e.pointerId||press.source===el||
        (e.pointerType==='touch'&&e.isPrimary&&press.touch))releaseControl(id)
    }
    const press={source:el,steering:el===stick||el===demo,pedal:pedals.includes(el)?el:null,touch:e.pointerType==='touch'}
    contactsById.set(e.pointerId,press)
    try{el.setPointerCapture(e.pointerId)}catch{} // Window listeners also route uncaptured events.
    if(el===runPad){press.rect=el.getBoundingClientRect();runStick(e,press)}
    else if(press.steering)moveStick(e,press)
    else updatePedals()
  }
  el.onlostpointercapture=e=>{
    if(contactsById.get(e.pointerId)?.source===el)releaseControl(e.pointerId)
  }
}
window.addEventListener('pointermove',moveControl,true)
for(const type of ['pointerup','pointercancel']){
  window.addEventListener(type,e=>releaseControl(e.pointerId),true)
}
// iOS can end a touch during a system gesture without delivering pointerup
// to its original element. Touch.target remains the initial contact surface.
function reconcileTouches(e){
  if(!contactsById.size)return
  for(const [id,press] of contactsById){
    if(press.touch&&!Array.from(e.touches).some(t=>press.source.contains(t.target)))releaseControl(id)
  }
}
for(const type of ['touchstart','touchend','touchcancel']){
  window.addEventListener(type,reconcileTouches,{capture:true,passive:true})
}
window.addEventListener('pagehide',pause)
window.addEventListener('orientationchange',clearInput)
function beginRace(){
  if(state!=='paused'&&typeof ShiftControls!=='undefined')ShiftControls.begin()
  if(state!=='paused')selectedWeapon=me.combat?.weapon||'pistol'
  if(Garage.sheet==='soundMix')Garage.modal()
  if(typeof Mixer!=='undefined')Mixer.apply()
  clearInput();state='run';menu.hidden=true;$('hud').hidden=false
  if(typeof Controller!=='undefined')Controller.selectLayout?.()
  $('hud').classList.toggle('retired',!!me.d?.out)
  $('gameRoot').classList.toggle('stock',!!me.stock&&!me.kind)
  $('gameRoot').classList.toggle('chaos',mixedSeries)
  $('gameRoot').setAttribute('data-class',mixedSeries?'chaos':me.kind||(me.stock?'stock':'formula'))
  cameraLabel()
  syncEngine()
  handbrakeHud()
  samples=frameSum=carry=0;last=performance.now()
  if(sfx)RaceAudio.unlock()
}
let wasOnline=false
function play(restart=false){
  if(state!=='paused'&&Online.inRoom)return Online.returnToRoom()
  if(state!=='paused'&&wasOnline){showMenu('grid');return}
  if(state!=='paused'||restart){
    const options=Garage.options()
    if(typeof Timing!=='undefined'){options.mode=Timing.mode;options.footStart=Timing.footStart}
    if(typeof RaceDesk!=='undefined')RaceDesk.prepare(options)
    reset(level,Math.random,options)
    if(typeof Timing!=='undefined')Timing.begin()
  }
  beginRace()
}
function showMenu(next,keepRoom=false){
  if(typeof FeatsUI!=='undefined'&&(state==='run'||state==='paused'))FeatsUI.observe(me,circuit)
  if(typeof RaceDesk!=='undefined')RaceDesk.stop(next)
  if(next==='grid'&&Online.inRoom&&!keepRoom)return Online.returnToRoom()
  if(typeof Cockpit!=='undefined'&&Cockpit.isOpen)Cockpit.close()
  const grid=next==='grid',paused=next==='paused'
  const online=Online.active
  if(Garage.sheet)Garage.modal('',true)
  if(!paused){
    wasOnline=!grid&&online
    if(!Online.inRoom)Online.stop()
  }
  if(grid)reset(level,Math.random,Garage.options())
  RaceAudio.silence()
  state=next;dirty=true;clearInput()
  menu.hidden=false;$('hud').hidden=true;menu.classList.toggle('results',!grid)
  $('report').hidden=grid;$('setup').hidden=!grid
  $('roomBar').hidden=grid||!Online.inRoom
  $('again').hidden=!paused||online
  $('back').hidden=!paused&&(grid||online)
  $('back').textContent=!paused?'Setup':online?(Online.inRoom?'Retire to room':'Leave race'):'Exit race'
  $('title').innerHTML=grid?'POCKET<br><em>FORMULA</em>':paused?(online?'OPTIONS':'PAUSED'):state==='retired'?'RETIRED':'FINISH <em>P'+position()+'</em>'
  if(!grid){
    const elapsed=time(me.finishTime||clock)
    $('info').textContent=paused&&online?'ONLINE  /  RACE CONTINUES':elapsed+'  /  '+(paused?'P'+position()+' OF '+cars.length:state==='retired'?(me.stock?(max(0,me.s)/1609.344).toFixed(2)+' MI':max(0,Math.round(me.s))+' M')+'  /  DNF':raceLaps+(raceLaps===1?' LAP':' LAPS'))
    carReport();menuArtDirty=true
  }
  $('start').innerHTML=(grid?'Start race':paused?'Resume':Online.inRoom?'Return to room':online?'Setup':'Race again')+' <span>➜</span>'
  settings();Garage.refresh()
}
function pause(){if(state==='run'&&!me.d?.out)showMenu('paused')}
$('start').onclick=()=>play();$('again').onclick=()=>play(true);$('pause').onclick=()=>{
  if(me.d?.out)showMenu('retired')
  else pause()
}
$('back').onclick=()=>showMenu('grid')
onkeydown=e=>{
  if(e.repeat)return
  if(e.code==='KeyM'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&typeof Mixer!=='undefined'&&(!Garage.sheet||Garage.sheet==='soundMix')){
    e.preventDefault()
    if(Garage.sheet)Garage.back()
    else Mixer.open()
    return
  }
  if(typeof RaceNav!=='undefined'&&RaceNav.key(e))return
  if(Garage.sheet){
    if(e.code==='Escape'){e.preventDefault();Garage.back()}
    return
  }
  if(e.code==='KeyC'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();cycleCamera();return}
  if(e.code==='KeyO'&&mixedSeries&&state==='run'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();requestPolice();return
  }
  if((e.code==='KeyN'||e.code==='KeyU')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&canUseWeapon()){
    e.preventDefault()
    if(e.code==='KeyN')cycleWeapon()
    else{keys.KeyU=1;armWeapon()}
    return
  }
  if(e.code==='KeyF'&&state==='run'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault()
    if(!startTheftPress('key'))requestAction(me.walk?.kart?'kart':me.walk?'enter':'exit')
    return
  }
  if(e.code==='KeyJ'&&state==='run'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();requestAction('ride');return
  }
  if(state==='run'&&me.walk&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(me.walk.kart&&me.kart?.comet){
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){e.preventDefault();keys[e.code]=1;return}
      const stunt={KeyX:'flip',KeyQ:'eject',KeyG:'park'}[e.code]
      if(stunt){e.preventDefault();requestAction(stunt);return}
    }
    if(mixedSeries&&e.shiftKey&&e.code==='KeyR'&&!me.walk.kart){
      e.preventDefault();requestAction('medic');return
    }
    if(mixedSeries&&!me.walk.kart&&(e.code==='KeyB'||e.code==='KeyX')){
      e.preventDefault()
      if(e.code==='KeyX')requestAction('five')
      else playBall()
      return
    }
    if(e.code==='KeyV'&&footballMatch()){
      e.preventDefault();requestAction('receiver');return
    }
    if(e.code==='KeyZ'){e.preventDefault();toggleGear();return}
    if(me.walk.instrument&&(e.code==='KeyE'||musicKeys.includes(e.code))){
      e.preventDefault()
      keys[e.code]=1
      requestAction(e.code==='KeyE'?'use':'lead'+(musicKeys.indexOf(e.code)+1))
      return
    }
    const mapped={Digit1:'comet',Digit2:'spray',Digit3:'rescue',Numpad3:'rescue',Digit4:'guitar',Digit5:'drums',Digit6:'drill',
      KeyL:'rocket',KeyE:'use',KeyV:'photo',KeyG:'scoot',KeyQ:'flag',KeyK:'kart',KeyT:'fun',
      ShiftLeft:'dash',ShiftRight:'dash',KeyR:me.walk.hit?'medic':'return'}[e.code]
    if(mapped){e.preventDefault();requestAction(mapped);return}
  }
  if(state==='run'&&me.walk&&['Space','KeyH'].includes(e.code)){
    e.preventDefault()
    if(e.code==='Space'){
      if(me.walk.kart&&(me.kart?.comet||me.kart?.fleet==='helicopter'))keys.Space=1
      requestAction('jump')
    }
    else useHelmet()
    return
  }
  if(e.code==='Space'&&state==='run'&&!me.walk&&typeof Drift!=='undefined'&&Drift.supports(me)){
    e.preventDefault()
    if(handbrakeInput()&&!e.ctrlKey&&!e.metaKey&&!e.altKey)keys.handbrake=1
    return
  }
  if(e.code==='Space'&&state==='run'&&!me.walk&&me.kind&&guestRig(me)){
    e.preventDefault();keys.Space=1;return
  }
  if(e.code==='KeyB'&&state==='run'&&!me.walk&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
    e.preventDefault()
    if(e.shiftKey)Garage.quickPit()
    else Garage.selectPit()
    return
  }
  if(e.code==='KeyE'&&state==='run'){toggleEngine();return}
  if(['KeyP','Escape'].includes(e.code)){if(state==='run')pause();else if(state==='paused')play();return}
  if((e.code==='Space'||e.code==='Enter')&&state!=='run'&&!['BUTTON','INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();play();return}
  keys[e.code]=1
}
onkeyup=e=>{
  if(e.code==='KeyF')endTheftPress('key',true)
  if(e.code==='Space')delete keys.handbrake
  delete keys[e.code]
}
onblur=()=>{clearInput();pause()}
document.onvisibilitychange=()=>{if(document.hidden){clearInput();pause()}}
function controls(action){
  if(typeof RaceDesk!=='undefined'&&RaceDesk.busy||typeof Cockpit!=='undefined'&&Cockpit.isOpen)return {turn:0,throttle:0,walkX:0,walkY:0,boost:false}
  if(awaitingComet())return {turn:0,throttle:0,walkX:0,walkY:0,boost:false}
  const x=!!(keys.ArrowRight||keys.KeyD)-!!(keys.ArrowLeft||keys.KeyA)
  const y=!!(keys.ArrowUp||keys.KeyW)-!!(keys.ArrowDown||keys.KeyS)
  // The parked car keeps its runner during a kart ride, but the kart
  // consumes the regular steering and pedal axes, including after a DNF.
  const onFoot=!!me.walk&&!me.walk.kart
  const pad=typeof Controller!=='undefined'&&Controller
  const command=pad?pad.combine(onFoot,x,y,onFoot?footX:steer,onFoot?footY:gas):
    onFoot?{turn:0,throttle:0,walkX:clamp(footX+x,-1,1),walkY:clamp(footY+y,-1,1)}:
      {turn:clamp(steer+x,-1,1),throttle:clamp(gas+y,-1,1),walkX:0,walkY:0}
  if(theftPress){
    // Don't start a second hijack if the first driver gets away.
    if(theftPress.walking!==!!me.walk||theftOption()?.id!==theftPress.id||
      onFoot&&Math.hypot(command.walkX,command.walkY)>.1)theftPress=null
    else if(performance.now()>=theftPress.after)command.steal=true
  }
  if(canUseWeapon()){
    command.weapon=selectedWeapon
    command.fire=!!(keys.KeyU||firePointer!==null||pad?.fire||performance.now()<fireUntil)
  }
  if(mixedSeries&&policeUntil>performance.now())command.police=true
  if(handbrakeInput())command.handbrake=holdingHandbrake()
  if(!me.walk&&me.kind&&guestRig(me)){
    command.boost=!!(keys.Space||chaosPointer!==null||pad?.boost)
    if(chaosPointer!==null&&!command.throttle)command.throttle=1
  }
  if(onFoot&&me.walk.instrument)
    command.jamHold=!!(musicPointer!==null||keys.KeyE||musicKeys.some(code=>keys[code])||pad?.jamHold)
  if(me.walk?.kart&&me.kart?.fleet==='helicopter')command.boost=!!(keys.Space||boostPointer!==null||pad?.boost)
  if(me.walk?.kart&&me.kart?.comet){
    command.boost=!!(keys.Space||boostPointer!==null||pad?.boost)
    command.jet=!!(keys.ShiftLeft||keys.ShiftRight||jetPress||pad?.jet)
    command.pitchAxis=jetPress?.pitch||-y||-(pad?.flipAim?.throttle||0)
    if(action==='aim')Object.assign(command,pad?.flipAim||{turn:steer||x,throttle:gas||y})
    else if(action==='flip')Object.assign(command,flipAim)
    else if(boostPointer!==null&&!command.throttle)command.throttle=1
  }
  if(typeof ShiftControls!=='undefined')ShiftControls.apply(command)
  return command
}
function frame(now){
  if(typeof Controller!=='undefined')Controller.poll(now)
  const dt=max(0,(now-last)/1000);last=now
  if(Garage.sheet==='soundMix')Mixer.step(dt)
  const editing=typeof RaceDesk!=='undefined'&&RaceDesk.busy||typeof Cockpit!=='undefined'&&Cockpit.isOpen
  const racing=state==='run'&&(!editing||Online.active)&&(!Garage.sheet||Online.active||Garage.sheet==='soundMix'&&me.d.out)
  if(racing){
    sampleFrame(dt)
    const instrument=me.walk?.instrument
    const walking=!!me.walk,hit=!!me.walk?.hit,flying=!!me.walk?.gust,karting=!!me.walk?.kart
    const lost=awaitingComet(),command=controls(),{throttle}=command
    if(Online.active)Online.advance(now)
    else{
      // A stationary grid can catch up to real time after a slow frame.
      carry+=min(.25+max(0,count),dt)
      while(carry>=1/90&&state==='run'){
        // A flick changes direction for the flip itself, not every
        // physics tick in this frame.
        const input=footAction?.action==='flip'?controls('flip'):command
        if(typeof Ghosts!=='undefined'&&timed)Ghosts.input(input)
        const finish=simulate(1/90,input.turn,input.throttle,null,footAction?{...input,...footAction}:input)
        if(typeof Ghosts!=='undefined'&&timed)Ghosts.step()
        const follow=footAction?.follow
        footAction=null
        if(follow&&footballMatch()?.play===follow.play&&Football.command(me,cars)===follow.action)
          requestAction(follow.action)
        carry-=1/90
        if(typeof Timing!=='undefined'&&timed?.result)Timing.score()
        if(finish)showMenu(finish)
      }
    }
    if(state==='run'){
      if((tracksideMode()||cameraMode)!==shownCamera)cameraLabel()
      if(walking!==!!me.walk||hit!==!!me.walk?.hit||flying!==!!me.walk?.gust||karting!==!!me.walk?.kart||!lost&&awaitingComet())clearInput()
      if(instrument!==me.walk?.instrument){
        musicPointer=null
        for(const code of [...musicKeys,'KeyE'])delete keys[code]
        if(me.walk?.instrument)setGear(true)
      }
      syncEngine()
      RaceAudio.update(me,dt,throttle,impactPulse,sfx&&!editing,Online.ended?undefined:cars)
      if(typeof Controller!=='undefined')Controller.feedback(me,impactPulse,dt)
      impactPulse=0
      drawHud(throttle)
      handbrakeHud()
      if(typeof ShiftControls!=='undefined')ShiftControls.update()
      if(typeof FeatsUI!=='undefined'&&mixedSeries)FeatsUI.observe(me,circuit)
    }
  }
  if(typeof CoDriver!=='undefined')CoDriver.update()
  if(typeof StageUI!=='undefined'&&me.stageSplits&&cars.length>1&&me.finished&&state!=='run')StageUI.standings()
  if(racing||dirty){drawWorld(clock+retireTime);dirty=false}
  if(state!=='run'&&state!=='grid'&&menuArtDirty){inspectCar(clock+retireTime);menuArtDirty=false}
  requestAnimationFrame(frame)
}
installRaceViewport();Garage.init()
if(typeof Timing!=='undefined')Timing.init()
if(typeof Mixer!=='undefined')Mixer.init()
if(typeof RolesUI!=='undefined')RolesUI.mount(requestDuty)
showMenu('grid')
if(typeof RaceDesk!=='undefined')RaceDesk.init()
if(typeof RaceNav!=='undefined')RaceNav.init()
Online.init()
if(typeof ActionWheel!=='undefined')ActionWheel.init()
if(typeof Controller!=='undefined')Controller.init()
if(typeof ShiftControls!=='undefined')ShiftControls.init()
if(typeof CoDriver!=='undefined')CoDriver.init()
if(typeof StageUI!=='undefined')StageUI.menu()
requestAnimationFrame(frame)
