import {makeCourse,spawn,step,fixed,deploy,pad,runs,clamp} from './flight.js'
import {ground} from './ground.js'
import {display} from './view.js'
import {paint,cues,resizeHud} from './hud.js'
import * as audio from './audio.js'
const $=id=>document.getElementById(id), show=(id,on=true)=>$(id).hidden=!on
const bind=(id,f)=>$(id).onclick=f
const txt=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
function read(k,d){try{return JSON.parse(localStorage.getItem('pws.'+k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem('pws.'+k,JSON.stringify(v))}catch{}}
let opts={camera:false,sfx:true,music:true,mute:false,quality:'auto',steady:matchMedia('(prefers-reduced-motion:reduce)').matches,invert:false,alpha:.75,...read('settings',{})}
let scene,s,index=clamp(+read('route',0)||0,0,2),mode='home',overlay='',accum=0,clock=0
let note={until:0},ending=0,firstFrame=true,dirty=true,gamepad=false
const held=new Set(),pointers={flare:new Set(),dive:new Set()}
let stick=null,axis={x:0,y:0},padBank=0,padPitch=0
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
document.body.classList.toggle('touch',touch)
const active=()=>mode==='flight'&&!overlay&&!ending
function refreshOpts(){
  save('settings',opts)
  audio.levels(!opts.mute&&opts.sfx,!opts.mute&&opts.music)
  $('volume').querySelector('use').setAttribute('href',opts.mute?'#silence':'#sound')
  $('volume').setAttribute('aria-label',opts.mute?'Enable audio':'Mute audio')
  $('fly').style.setProperty('--alpha',opts.alpha)
  scene.settings(opts.quality)
  dirty=true
}
function release(){
  held.clear()
  for(const k of ['flare','dive']){pointers[k].clear();$(k).classList.remove('active')}
  padPitch=padBank=0;unstick()
}
function navigate(kind){
  release();mode=kind;document.body.dataset.phase=kind
  const menu=kind==='home'
  show('home',menu);show('tools',true)
  show('fly',!menu);show('volume',menu);show('settings',menu);show('view',!menu);show('pause',!menu)
  resizeHud();dirty=true
}
function select(i,force=false){
  index=(i+3)%3
  save('route',index)
  if(force||!s||s.course.i!==index){
    s=spawn(makeCourse(index),ground(index))
    scene.setup(s)
  }else s=spawn(s.course,s.world)
  const info=runs[index]
  txt('course',info.name)
  txt('sector','Route 0'+(index+1)+'  /  03')
  const best=read('best'+index,null)
  txt('best',best===null?'10 gates  ·  4.44 km':'Best   '+best.toLocaleString())
  $('range').innerHTML=info.region+'   '+[1,2,3].map(n=>'<i class="'+(n<=info.level?'lit':'')+'"></i>').join('')
  $('range').setAttribute('aria-label',info.region+', difficulty '+info.level+' of 3')
  clock=0;dirty=true
}
function close(){
  overlay='';show('overlay',false);release();accum=0;dirty=true
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
}
function home(){
  close();ending=0;select(index);navigate('home')
}
function message(text,span=2,color){note={text,until:s.time+span,color}}
function launch(){
  audio.unlock();close();navigate('flight')
  s=spawn(s.course,s.world);ending=clock=accum=0
  $('pull').disabled=false;$('pull').classList.remove('now');$('pull').querySelector('span').textContent='Chute'
  message(touch?'DRAG LEFT SIDE TO BANK & PITCH':'PASS THROUGH THE RINGS',3.5)
  audio.cue('launch');audio.cue('flyby')
}
function modal(key,title,body,eyebrow='Pocket Wingsuit'){
  overlay=key;release();show('overlay')
  $('dialog').innerHTML='<div class="eyebrow">'+eyebrow+'</div><h2 id="modalTitle">'+title+'</h2>'+body
  $('dialog').scrollTop=0
  dirty=true
}
const action=(id,t,secondary)=>'<button id="'+id+'" class="'+(secondary?'soft':'launch')+'">'+t+'</button>'
function pair(id,t,id2,t2){return '<div class="actions">'+action(id,t)+action(id2,t2,true)+'</div>'}
const line=(a,b)=>'<div class="row"><span>'+a+'</span><span>'+b+'</span></div>'
function pause(){
  if(!active())return
  modal('pause','Flight paused',
    line('Route',runs[index].name)+line('Gates',s.gates+' / 10')+line('Airspeed',Math.round(s.speed*2.23694)+' mph')+
    pair('resume','Resume','retry','Restart')+
    '<button id="adjust" class="plain">Flight settings</button><button id="guide" class="plain">How to fly</button><button id="quit" class="plain">Leave flight</button>')
  bind('resume',close);bind('retry',launch);bind('adjust',settings);bind('guide',help);bind('quit',home)
}
function back(){
  close();if(mode==='flight')pause()
}
function settings(){
  const defs=[['quality','Graphics',opts.quality],['camera','View',opts.camera?'Helmet':'Chase'],['steady','Steady camera',opts.steady?'On':'Off'],
    ['invert','Invert pitch',opts.invert?'On':'Off'],['sfx','Sound effects',opts.sfx?'On':'Off'],['music','Music',opts.music?'On':'Off'],['alpha','Touch opacity',Math.round(opts.alpha*100)+'%']]
  modal('settings','Flight settings',defs.map(([k,name,v])=>'<div class="row"><span>'+name+'</span><button id="opt'+k+'">'+v+' ›</button></div>').join('')+
    '<div class="actions">'+action('done','Done')+'</div>')
  for(const [k] of defs)bind('opt'+k,()=>{
    const y=$('dialog').scrollTop
    if(k==='quality')opts.quality=({auto:'low',low:'high',high:'auto'})[opts.quality]
    else if(k==='alpha')opts.alpha=opts.alpha===1?.35:opts.alpha===.35?.5:opts.alpha===.5?.75:1
    else {opts[k]=!opts[k];if(opts[k]&&(k==='sfx'||k==='music'))opts.mute=false}
    refreshOpts();settings();$('dialog').scrollTop=y
  })
  bind('done',back)
}
function help(){
  const touchInfo='<b>Drag the left side</b> to bank. Drag up to flare, down to dive. Let go to level your wings. Your heading stays where you left it.'
  const keys='<b>A / D</b> bank. <b>W / S</b> flare and dive. Use arrows as an alternative. <b>Space</b> pulls the chute, <b>V</b> swaps views, <b>R</b> restarts.'
  const gamepadInfo='<b>Gamepad</b> Left stick flies, RT dives, LT flares, A deploys, Y swaps views and Menu pauses.'
  modal('help','How to fly','<p>'+runs[index].note+' Hit the ten rings in sequence. Flying within 60 m of terrain or structures earns proximity points.</p><p>'+
    (touch?touchInfo:keys)+'</p><p><b>Dive</b> to gain speed. <b>Flare</b> to climb or slow down. Hold it too long and you’ll stall.</p><p><b>Pull the chute</b> when prompted after the last gate. Steer to the orange circle and flare just before touchdown. You can pull early for a safe landing.</p><p class="small">'+gamepadInfo+'</p>'+
    (mode==='home'?pair('flyNow','Launch','return','Back'):'<div class="actions">'+action('return','Back')+'</div>'))
  if(mode==='home')bind('flyNow',launch)
  bind('return',back)
}
function finish(){
  const landed=s.phase==='land',onPad=landed&&s.distance<=pad.r
  const pts=Math.floor(s.score)
  const old=read('best'+index,-1),best=landed&&pts>old
  if(best)save('best'+index,pts)
  if(onPad)audio.cue('win')
  const grade=onPad?(s.gates===10?'S':s.gates>=8?'A':s.gates>=5?'B':'C'):landed?'D':'—'
  const reason=landed?(onPad?'On target':'Off target'):s.phase==='out'?s.reason:'Impact · '+s.reason
  const hint=landed?'Touchdown '+Math.round(s.distance)+' m from center. '+(best?'New best for this route.':''):s.reason==='Late pull'?'The canopy needs time to inflate. Pull higher on the next pass.':s.phase==='out'?'Follow the amber bearing back to the route.':'Only a landing banks your score. Flare early to clear the terrain.'
  modal('end',reason,'<div class="score">'+pts.toLocaleString()+' PTS</div><p>'+hint+'</p>'+
    line('Gates cleared',s.gates+' / 10')+line('Best chain',s.bestChain)+line('Top speed',Math.round(s.peak*2.23694)+' MPH')+
    line('Proximity flight',s.low.toFixed(1)+' s')+
    (landed?line('Landing bonus','+'+s.landing):'')+pair('retry','Fly again','menu','Routes'),
    runs[index].name+(landed?'  /  Rank '+grade:'  /  Flight ended'))
  bind('retry',launch);bind('menu',home)
}
function event(name,v){
  if(name==='gate')message('+'+v+'    /    CHAIN ×'+s.chain,1.2)
  if(name==='miss')message('GATE MISSED',1.25,'#ffc07a')
  if(name==='impact'||name==='out'||name==='land'){
    release();show('fly',false)
    ending=name==='impact'?1.72:.5
  }
  audio.cue(name)
}
function pull(){
  if(!active()||!deploy(s))return
  audio.cue('pull');message('CANOPY DEPLOYING',1.45)
  $('pull').disabled=true;$('pull').querySelector('span').textContent='Deployed'
}
function camera(){
  if(!active())return
  if(s.phase==='chute'){message('CANOPY  /  CHASE VIEW',1);return}
  opts.camera=!opts.camera;save('settings',opts)
  message(opts.camera?'HELMET CAM':'CHASE CAM',.9)
}
let wasPull=false,wasLow=false,wasStall=false
function indicators(){
  const {warning,pull,stall}=cues(s)
  $('pull').classList.toggle('now',pull)
  if(pull&&!wasPull)audio.cue('radio')
  if(warning&&!wasLow)audio.cue('terrain')
  if(stall&&!wasStall)audio.cue('stall')
  wasPull=pull;wasLow=warning;wasStall=stall
  const key=gamepad?'LS  Fly     LT  Flare     RT  Dive     A  Chute     Y  View':'A D  Bank     W  Flare     S  Dive     SPACE  Chute     V  View'
  txt('keyboard',key)
}
for(const [id,fn] of Object.entries({prev:()=>select(index-1),next:()=>select(index+1),settings,launch,help,pause,view:camera,volume:()=>{opts.mute=!opts.mute;refreshOpts()}}))bind(id,fn)
document.addEventListener('pointerdown',()=>{audio.unlock()},{passive:true})
document.addEventListener('click',e=>{if(e.target.closest('button'))audio.cue('tap')},true)
window.addEventListener('contextmenu',e=>e.preventDefault())
for(const type of ['gesturestart','gesturechange','gestureend','dblclick'])document.addEventListener(type,e=>e.preventDefault(),{passive:false})
function unstick(){
  stick=null;axis.x=axis.y=0
  $('stick').removeAttribute('style');$('thumb').removeAttribute('style')
}
function move(e){
  if(!stick||e.pointerId!==stick.id)return
  const dx=e.clientX-stick.x,dy=e.clientY-stick.y
  const denom=Math.max(stick.r,Math.hypot(dx,dy))
  axis.x=dx/denom;axis.y=-dy/denom
  $('thumb').style.transform='translate('+(axis.x*90)+'%,'+(-axis.y*90)+'%)'
}
const zone=$('stickzone')
zone.onpointerdown=e=>{
  if(!active()||stick)return
  zone.setPointerCapture(e.pointerId)
  const r=$('stick').offsetWidth/2
  stick={id:e.pointerId,x:e.clientX,y:e.clientY,r:r*1.16}
  Object.assign($('stick').style,{left:(e.clientX-r)+'px',top:(e.clientY-r)+'px',bottom:'auto'})
}
zone.onpointermove=move
zone.onlostpointercapture=zone.onpointerup=zone.onpointercancel=e=>{if(e.pointerId===stick?.id)unstick()}
for(const id of ['dive','flare']){
  const b=$(id)
  b.onpointerdown=e=>{if(!active())return;b.setPointerCapture(e.pointerId);pointers[id].add(e.pointerId);b.classList.add('active')}
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{pointers[id].delete(e.pointerId);if(!pointers[id].size)b.classList.remove('active')}
}
$('pull').onpointerdown=e=>{e.preventDefault();pull()}
bind('pull',e=>{if(e.detail===0)pull()})
window.addEventListener('keydown',e=>{
  if(e.repeat)return
  audio.unlock()
  if(e.code==='Escape'||e.code==='KeyP'){if(overlay==='pause')close();else if(overlay==='settings'||overlay==='help')back();else pause();return}
  if(e.code==='KeyR'&&mode==='flight'){launch();return}
  if(overlay){if(overlay==='end'&&e.code==='Enter')launch();return}
  if(mode==='home'){
    if(e.code==='ArrowLeft')select(index-1)
    if(e.code==='ArrowRight')select(index+1)
    if((e.code==='Enter'||e.code==='Space')&&document.activeElement.tagName!=='BUTTON'){e.preventDefault();launch()}
    return
  }
  if(e.code==='KeyV')camera()
  if(e.code==='Space'){e.preventDefault();pull()}
  held.add(e.code)
})
window.addEventListener('keyup',e=>held.delete(e.code))
let previous=[]
function gamePad(){
  const p=navigator.getGamepads?.()?.[0]
  gamepad=!!p
  if(!p){previous=[];padBank=padPitch=0;return}
  const down=p.buttons.map(b=>b.pressed),press=i=>down[i]&&!previous[i]
  const dead=n=>Math.abs(n)>.14?Math.sign(n)*(Math.abs(n)-.14)/.86:0
  padBank=dead(p.axes[0]);padPitch=-dead(p.axes[1])+(p.buttons[6]?.value||0)-(p.buttons[7]?.value||0)
  if(overlay){
    if(overlay==='end'&&press(0))launch()
    else if(overlay==='pause'&&(press(0)||press(9)))close()
    else if(press(1))overlay==='help'||overlay==='settings'?back():home()
  }else if(mode==='home'){
    if(press(14))select(index-1)
    if(press(15))select(index+1)
    if(press(0))launch()
  }else{
    if(press(0))pull()
    if(press(3))camera()
    if(press(9))pause()
    if(press(2))launch()
  }
  previous=down
}
function controls(){
  const key=(a,b)=>Number(held.has(a)||held.has(b))
  const bank=axis.x+padBank+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
  let pitch=axis.y+padPitch+key('KeyW','ArrowUp')-key('KeyS','ArrowDown')
  if(opts.invert)pitch*=-1
  if(pointers.flare.size)pitch=1
  if(pointers.dive.size)pitch=-1
  return {bank,pitch}
}
let before=0,prevDraw=0,frames=0
function frame(now){
  requestAnimationFrame(frame)
  if(document.hidden)return
  gamePad()
  const raw=before?Math.max(0,now-before):16;before=now
  const dt=Math.min(.125,raw/1000)
  const menu=mode==='home'
  if(!overlay){
    clock+=dt
    if(!menu){
      if(!firstFrame&&!ending)scene.adjust(raw)
      const input=controls()
      accum+=dt
      while(accum>=fixed){
        step(s,input,fixed,event)
        accum-=fixed
      }
      if(ending>0){
        ending=Math.max(0,ending-dt);if(!ending)finish()
      }else indicators()
    }
  }
  audio.update({speed:s.speed,clearance:s.clearance,bank:s.bank,open:s.open,active:!menu&&!ending,paused:!!overlay&&overlay!=='end'})
  if(!dirty&&(overlay||menu&&(opts.steady||now-prevDraw<32)))return
  prevDraw=now
  scene.draw(s,clock,menu,opts.camera,opts.steady)
  paint(menu?null:s,scene,note,gamepad,opts.steady)
  dirty=false;frames++
  if(firstFrame){show('loading',false);firstFrame=false}
}
function resize(){
  unstick();scene.resize();resizeHud();dirty=true;before=0
}
function interrupt(){
  before=0;accum=0;release();if(active())pause()
}
try{
  scene=display($('scene'));refreshOpts()
  select(index,true);navigate('home')
  window.addEventListener('resize',resize)
  window.addEventListener('blur',interrupt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();else before=0})
  $('scene').addEventListener('webglcontextlost',e=>{e.preventDefault();interrupt()})
  $('scene').addEventListener('webglcontextrestored',resize)
  window.flightReport=()=>({version:'1.0.0',route:index,phase:overlay||mode==='home'&&'home'||s.phase,view:opts.camera?'helmet':'chase',quality:opts.quality,frames,...scene.stats(),seconds:s.time,downrange:s.d,clearance:s.clearance,speed:s.speed,heading:s.yaw,gates:s.gates,bank:s.bank,alt:s.y,open:s.open})
  requestAnimationFrame(frame)
}catch(error){
  console.error(error)
  txt('loadText','3D rendering unavailable. Enable WebGL and reload this page.')
}
