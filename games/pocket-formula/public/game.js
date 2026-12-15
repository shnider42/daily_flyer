'use strict'
const menu=document.querySelector('main'),touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
const qualities=['Auto','Low','High']
const levels={
  basic:'Light scuffs and small handling penalties. No retirements.',
  medium:'Impacts can cost a wing or puncture a tire. You can still finish.',
  hardcore:'Full damage. Wheel loss, mechanical failures and rare fires can end your race.'
}
function pref(key,fallback){try{return localStorage.getItem('pf.'+key)||fallback}catch{return fallback}}
function store(key,v){try{localStorage.setItem('pf.'+key,v)}catch{}}
let level=pref('damage','medium'),quality=pref('quality','Auto'),angled=pref('camera','angled')!=='flat'
let smoothing=Number(pref('smoothing','35'))
if(!Number.isFinite(smoothing)||smoothing<0||smoothing>100)smoothing=35
if(!Object.hasOwn(levels,level))level='medium'
if(!qualities.includes(quality))quality='Auto'
let state='grid',steer=0,gas=0,keys={},sfx=pref('sound','on')!=='off'
let last=performance.now(),carry=0,menuArtDirty=true
$('pads').hidden=!touch
$('help').textContent=touch?'Left thumb steers  •  Hold Accelerate or Brake':'← →  Steer     •     ↑  Accelerate     •     ↓  Brake     •     P  Pause'
function time(seconds=clock){let n=Math.floor(seconds*100);return Math.floor(n/6000)+':'+((n%6000)/100).toFixed(2).padStart(5,'0')}
function settings(){
  for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(level===b.dataset.level))
  $('hint').textContent=levels[level]
  $('angle').querySelector('strong').textContent=angled?'Angled':'Flat'
  $('quality').querySelector('strong').textContent=quality
  $('sound').textContent=sfx?'SFX ON':'SFX OFF'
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
  level=b.dataset.level;store('damage',level);settings()
}
$('angle').onclick=()=>{angled=!angled;store('camera',angled?'angled':'flat');settings()}
$('quality').onclick=()=>{quality=qualities[(qualities.indexOf(quality)+1)%3];store('quality',quality);sizeScreen();settings()}
$('sound').onclick=()=>{sfx=!sfx;if(sfx)RaceAudio.unlock();else RaceAudio.silence();store('sound',sfx?'on':'off');settings()}
const stick=$('left'),pedals=[$('accelerate'),$('brake')]
const contactsById=new Map()
function updatePedals(){
  let accelerate=false,brake=false
  for(const press of contactsById.values()){
    if(press.pedal===pedals[0])accelerate=true
    if(press.pedal===pedals[1])brake=true
  }
  gas=brake?-1:accelerate?1:0
  pedals[0].setAttribute('aria-pressed',String(accelerate))
  pedals[1].setAttribute('aria-pressed',String(brake))
}
function centerStick(){
  steer=0
  stick.querySelector('b').style.transform=''
}
function releaseControl(id){
  const press=contactsById.get(id)
  if(!press)return
  contactsById.delete(id)
  if(press.source===stick)centerStick()
  else updatePedals()
  try{
    if(press.source.hasPointerCapture?.(id))press.source.releasePointerCapture(id)
  }catch{} // The OS may already have removed the pointer.
}
function clearInput(){
  keys={}
  for(const id of contactsById.keys())releaseControl(id)
}
function moveStick(e){
  const r=stick.getBoundingClientRect()
  if(!r.width)return
  // getBoundingClientRect includes the inverse scale applied for Safari zoom.
  const raw=(e.clientX-r.left-r.width/2)*stick.offsetWidth/r.width
  const travel=clamp((stick.offsetWidth-56)/2,10,48)
  steer=Math.sign(raw)*clamp((abs(raw)-4)/(travel-4),0,1)
  stick.querySelector('b').style.transform='translateX('+steer*travel+'px)'
}
function moveControl(e){
  const press=contactsById.get(e.pointerId)
  if(!press)return
  if(e.pointerType==='mouse'&&e.buttons===0)return releaseControl(e.pointerId)
  if(press.source===stick)return moveStick(e)
  // A captured pointer keeps its original event target as the thumb slides.
  // Cross the gap without dropping power; enter the other button to switch.
  const a=pedals[0].getBoundingClientRect(),b=pedals[1].getBoundingClientRect()
  const slop=18*a.width/pedals[0].offsetWidth
  const x=e.clientX,y=e.clientY
  let next=press.pedal
  if(x<b.left-slop||x>a.right+slop||y<min(a.top,b.top)-slop||y>max(a.bottom,b.bottom)+slop)next=null
  else if(x>=a.left)next=pedals[0]
  else if(x<=b.right)next=pedals[1]
  if(press.pedal!==next){press.pedal=next;updatePedals()}
}
for(const el of [stick,...pedals]){
  el.oncontextmenu=e=>e.preventDefault()
  el.onpointerdown=e=>{
    if(state!=='run'||Garage.sheet||me.d?.out||(e.pointerType==='mouse'&&e.button!==0))return
    e.preventDefault()
    // A fresh press must always be able to replace a missing release.
    for(const [id,press] of contactsById){
      if(id===e.pointerId||press.source===el||
        (e.pointerType==='touch'&&e.isPrimary&&press.touch))releaseControl(id)
    }
    contactsById.set(e.pointerId,{source:el,pedal:el===stick?null:el,touch:e.pointerType==='touch'})
    try{el.setPointerCapture(e.pointerId)}catch{} // Window listeners also route uncaptured events.
    if(el===stick)moveStick(e)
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
  clearInput();state='run';menu.hidden=true;$('hud').hidden=false
  $('hud').classList.toggle('retired',!!me.d?.out)
  samples=frameSum=carry=0;last=performance.now()
  if(sfx)RaceAudio.unlock()
}
let wasOnline=false
function play(restart=false){
  if(state!=='paused'&&wasOnline){showMenu('grid');return}
  if(state!=='paused'||restart)reset(level,Math.random,Garage.options())
  beginRace()
}
function showMenu(next){
  const grid=next==='grid',paused=next==='paused'
  const online=Online.active
  if(Garage.sheet)Garage.modal()
  if(!paused){wasOnline=!grid&&online;Online.stop()}
  if(grid)reset(level,Math.random,Garage.options())
  RaceAudio.silence()
  state=next;dirty=true;clearInput()
  menu.hidden=false;$('hud').hidden=true;menu.classList.toggle('results',!grid)
  $('report').hidden=grid;$('setup').hidden=!grid
  $('again').hidden=!paused||online
  $('back').hidden=!paused&&(grid||online)
  $('back').textContent=paused&&online?'Leave race':'Setup'
  $('title').innerHTML=grid?'POCKET<br><em>FORMULA</em>':paused?(online?'OPTIONS':'PAUSED'):state==='retired'?'RETIRED':'FINISH <em>P'+position()+'</em>'
  if(!grid){
    const elapsed=time(me.finishTime||clock)
    $('info').textContent=paused&&online?'ONLINE  /  RACE CONTINUES':elapsed+'  /  '+(paused?'P'+position()+' OF 6':state==='retired'?max(0,Math.round(me.s))+' M  /  DNF':raceLaps+(raceLaps===1?' LAP':' LAPS'))
    carReport();menuArtDirty=true
  }
  $('start').innerHTML=(grid?'Start race':paused?'Resume':online?'Setup':'Race again')+' <span>➜</span>'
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
  if(Garage.sheet){
    if(e.code==='Escape'){e.preventDefault();Garage.back()}
    return
  }
  if(e.code==='KeyB'&&state==='run'){Garage.selectPit();return}
  if(['KeyP','Escape'].includes(e.code)){if(state==='run')pause();else if(state==='paused')play();return}
  if((e.code==='Space'||e.code==='Enter')&&state!=='run'&&!['BUTTON','INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();play();return}
  keys[e.code]=1
}
onkeyup=e=>delete keys[e.code];onblur=pause
document.onvisibilitychange=()=>{if(document.hidden)pause()}
function controls(){
  return {
    turn:clamp(steer+!!(keys.ArrowRight||keys.KeyD)-!!(keys.ArrowLeft||keys.KeyA),-1,1),
    throttle:clamp(gas+!!(keys.ArrowUp||keys.KeyW)-!!(keys.ArrowDown||keys.KeyS),-1,1)
  }
}
function frame(now){
  const dt=max(0,(now-last)/1000);last=now
  if(state==='run'&&(!Garage.sheet||Online.active)){
    sampleFrame(dt)
    const {turn,throttle}=controls()
    if(Online.active)Online.advance(now)
    else{
      // A stationary grid can catch up to real time after a slow frame.
      carry+=min(.25+max(0,count),dt)
      while(carry>=1/90&&state==='run'){
        const finish=simulate(1/90,turn,throttle)
        carry-=1/90
        if(finish)showMenu(finish)
      }
    }
    if(state==='run'){
      RaceAudio.update(me,dt,throttle,impactPulse,sfx,cars)
      impactPulse=0
      drawHud()
    }
  }
  if(state==='run'&&(!Garage.sheet||Online.active)||dirty){drawWorld(clock+retireTime);dirty=false}
  if(state!=='run'&&state!=='grid'&&menuArtDirty){inspectCar(clock+retireTime);menuArtDirty=false}
  requestAnimationFrame(frame)
}
installRaceViewport();Garage.init();showMenu('grid');Online.init()
requestAnimationFrame(frame)
