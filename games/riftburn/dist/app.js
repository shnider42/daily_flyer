import * as T from './vendor/three.module.js'
import {Flight} from './flight.js'
import {missions} from './region.js'
import {paint} from './hud.js'
import {sound} from './audio.js'
import {Input} from './input.js'

const el=id=>document.getElementById(id)
const saveKey='dfe.riftburn.flight.1'
const tracks=['Dead Air','Afterburn','Cold Iron','Redline','First Strike','Local song'],tempos=[96,144,116,174,144]
const playlist=[4,1,2,3,0]
const forMission=i=>options.pinned??[4,2,3][i]
const options={pinned:null,graphics:'Auto',voice:.85,music:.85,sfx:.6,sens:1,view:0,assist:true,touchfire:true,auto:false,shake:true,invert:false,easy:false,selected:0,muted:false,best:[0,0,0],encore:[0,0,0]}
try{Object.assign(options,JSON.parse(localStorage.getItem(saveKey)||'{}'))}catch{}
if(options.pinned===5)options.pinned=null
function save(){try{localStorage.setItem(saveKey,JSON.stringify({...options,pinned:options.pinned===5?null:options.pinned}))}catch{}}
let f,renderer,ready=false,page='',live=false,resultTimer=0,noticeEnd=0,ratio=1,scale=1,frames=0,check=0
const hud=el('hud').getContext('2d'),insignia=document.querySelector('.brand img')
const texture=new T.TextureLoader().load('crest.svg')
texture.colorSpace=T.SRGBColorSpace
const two=n=>('0'+n).slice(-2)
const time=n=>Math.floor(n/60)+':'+two(Math.floor(n%60))
const bars='<span class="meter"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'
const icon=name=>'<svg><use href="#'+name+'"/></svg>'
const row=(label,value)=>'<div class="pair">'+label+'<span>'+value+'</span></div>'
const show=(id,b)=>el(id).hidden=!b
function notice(str){el('message').textContent=str;show('message',true);noticeEnd=performance.now()+2600}
function mix(){
  sound.mix(options.muted?0:options.music,options.muted?0:options.sfx,options.muted?0:options.voice)
  let on=ready&&!options.muted
  el('mute').innerHTML=icon(on?'sound':'silent');el('mute').setAttribute('aria-label',on?'Mute audio':'Turn on audio')
}
function unlock(index){
  if(index!==undefined&&index!==sound.track)sound.music(index)
  sound.unlock();ready=true;mix()
}
function mute(){
  options.muted=ready?!options.muted:false;unlock();save()
  if(f)notice(options.muted?'Audio muted':'Audio on')
}
function cycle(){options.view=(options.view+1)%3;save();f?.announce(['Cockpit','Chase','Clear canopy'][options.view],1)}
function auto(){options.auto=!options.auto;save();f?.announce('Auto fire '+(options.auto?'on':'off'),1)}
function select(i){
 options.selected=i;save()
 el('name').textContent=missions[i].name;el('number').textContent='Mission '+two(i+1)
}
function choices(){return Array.from(document.querySelectorAll(page?'#panel button:not(#closebtn),#panel input':'nav button')).filter(b=>!b.disabled)}
function navigate(n){const a=choices();let i=a.indexOf(document.activeElement);a[i<0?0:(i+n+a.length)%a.length]?.focus()}
function activate(){const a=choices();(a.includes(document.activeElement)?document.activeElement:a[0])?.click()}
const input=new Input({options,cycle,auto,mute,back,pause,activate,navigate,playing:()=>live})
function size(){
 const w=innerWidth,h=innerHeight
 ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3200000/(w*h)))
 el('hud').width=Math.round(w*ratio);el('hud').height=Math.round(h*ratio);hud.setTransform(ratio,0,0,ratio,0,0)
 if(renderer){
   const pixels=options.graphics==='Low'?350000:options.graphics==='High'?(input.touch?1600000:3686400):(input.touch?640000:1190000)*scale*scale
   renderer.setPixelRatio(Math.min(devicePixelRatio||1,Math.sqrt(pixels/(w*h))))
   renderer.setSize(w,h,false)
 }
 if(f){f.safeTop=el('fixed').offsetTop;f.perspective(w/h)}
}
addEventListener('resize',size)
function closePanel(){page='';show('overlay',false);document.activeElement?.blur()}
function panel(key,title,tag,contents,actions){
  page=key;el('heading').textContent=title;el('tag').textContent=tag
  el('body').innerHTML=contents;el('actions').replaceChildren()
  for(const [label,fn,main] of actions){
    const b=document.createElement('button');b.textContent=label;b.className='action'+(main?' main':'');b.onclick=fn;el('actions').append(b)
  }
  show('overlay',true);el('overlay').scrollTop=0;document.activeElement?.blur()
}
function home(){
  sound.hush()
  live=false;input.reset();closePanel();select(options.selected);sound.engine(0)
  if(f){f.clear();f=null}
  show('game',false);show('home',true)
  if(ready)sound.music(options.pinned??0)
}
function back(){
  if(page==='pause')resume()
  else if(page==='end')home()
  else if(page&&f)pause()
  else if(page)closePanel()
  else if(live)pause()
}
function missionMenu(){
 const list=missions.map((m,i)=>'<button class="entry '+(i===options.selected?'current':'')+'" data-level="'+i+'">'+two(i+1)+'<span>'+m.name+'</span><small>'+(options.best[i]?'BEST '+options.best[i]:tracks[forMission(i)])+'</small></button>').join('')
 panel('select','Mission select','Campaign   /   '+two(options.best.filter(Boolean).length)+' of 03 cleared',list+'<p>'+missions[options.selected].job+'</p>',[['Launch mission',launch,true],['Back',back]])
 document.querySelectorAll('[data-level]').forEach(btn=>btn.onclick=()=>{select(+btn.dataset.level);missionMenu();document.querySelector('[data-level="'+options.selected+'"]').focus()})
}
const help=[
  [['Thrust / Reverse','W / S'],['Strafe','A / D'],['Aim','Mouse or arrow keys'],['Rise / Dive','R / C'],['Hold for navigation','G'],['Pulse gun','Left click or Space'],['Homing missile','Right click or E'],['Boost / Evade roll','Shift / Q'],['Level out / Auto fire','Z / F'],['Camera / Pause / Mute','V / Esc / M']],
  [['Thrust and strafe','Left stick'],['Aim and climb','Drag on the right'],['Change altitude','Rise / Dive'],['Hold for navigation','Nav'],['Pulse gun','Hold Fire'],['Homing missile','Missile'],['Boost / Evade','Boost / Roll'],['Switch view','CAM'],['Pause','Top right']],
  [['Thrust and strafe','Left stick'],['Aim and climb','Right stick'],['Rise / Dive','RB / LB'],['Navigation','Hold left stick click'],['Pulse gun / Missile','RT / LT'],['Boost / Evade roll','A / B'],['Level out','Right stick click'],['Auto fire / Camera','X / Y'],['Pause','Menu'],['Menu controls','D-pad / A / B']]
]
function controls(i=input.touch?1:0){
 const tabs=['Keyboard','Touch','Gamepad'].map((s,j)=>'<button class="'+(i===j?'current':'')+'" data-tab="'+j+'">'+s+'</button>').join('')
 panel('controls','Flight controls','Pilot reference','<div class="tabs">'+tabs+'</div>'+help[i].map(r=>row(...r)).join('')+
 '<p>'+['Click the sky to capture the mouse. Esc releases it.','Pull up on the left stick to move forward. Drag up on the right to climb. Auto fire starts on for touch.','Use an Xbox-style controller. Press a button to connect.'][i]+' Release thrust to hover. Follow the gold marker. Hold navigation to line up a target or fly a shaft. Release to resume auto fire, or fire manually while navigating. Green crosses repair and rearm your ship.</p>',[['Back',back,true]])
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>controls(+b.dataset.tab))
}
function soundtrack(index){
 options.muted=false;if(options.music===0)options.music=.8
 if(!Number.isInteger(index))index=f?sound.track:options.pinned??4
 unlock(index);save()
 panel('soundtrack','Soundtrack','Riftburn   /   Original score',
 (sound.hasLocal?[...playlist,5]:playlist).map((i,n)=>'<button data-track="'+i+'" class="entry '+(i===sound.track?'current':'')+'">'+two(n+1)+'<span>'+tracks[i]+'</span><small>'+(i===5?'DEVICE':tempos[i]+' BPM')+'</small>'+(i===sound.track?bars:icon('disc'))+'</button>').join('')+
 '<div id="position" class="pair"></div>'+slider('music','Music volume')+
 '<label>Use this track for every mission<input id="pinned" type="checkbox" '+(options.pinned===sound.track?'checked':'')+'></label>'+
 '<button class="entry" id="chooseSong"><span>'+(sound.hasLocal?'Replace local song':'Play a local song')+'</span><small>MP3 / M4A / WAV</small></button>'+
 '<input id="songFile" hidden type="file" accept="audio/*,.mp3,.m4a,.wav"><p id="fileStatus" role="status">Up to 32 MB. Plays on this device until you reload. Your file stays here.</p>',[['Back',back,true]])
 el('chooseSong').onclick=()=>el('songFile').click()
 el('songFile').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   const status=el('fileStatus')
   status.textContent='Preparing song…'
   el('chooseSong').disabled=true
   try{
     await sound.localSong(file)
     if(status.isConnected){
       options.pinned=5
       sound.music(5);soundtrack(5);notice('Local song selected for all missions')
     }
   }catch(error){
     if(status.isConnected){el('chooseSong').disabled=false;status.textContent=error.message;e.target.value=''}
   }
 }
 el('pinned').onchange=e=>{options.pinned=e.target.checked?sound.track:null;save()}
 document.querySelectorAll('[data-track]').forEach(b=>b.onclick=()=>{
   const y=el('overlay').scrollTop
   soundtrack(+b.dataset.track)
   const current=document.querySelector('[data-track].current')
   current.focus({preventScroll:true})
   el('overlay').scrollTop=y
 })
 bindSettings();ticker()
}
function slider(key,label){
 const sensitivity=key==='sens'
 return '<label>'+label+'<input type="range" data-key="'+key+'" value="'+Math.round(100*options[key])+'" min="'+(sensitivity?30:0)+'" max="'+(sensitivity?200:100)+'" step="5"><output>'+Math.round(100*options[key])+'%</output></label>'
}
function bindSettings(){
 document.querySelectorAll('[data-key]').forEach(e=>e.oninput=()=>{
  const key=e.dataset.key
  if(e.type==='checkbox')options[key]=e.checked
  else{
    options[key]=e.valueAsNumber/100;e.nextElementSibling.textContent=e.value+'%'
    if(key!=='sens'){options.muted=false;unlock();mix()}
  }
  save()
 })
}
function settings(){
 const checks=[['assist','Aim assist'],['touchfire','Touch auto fire'],['easy','Reduced damage'],['invert','Invert pitch'],['shake','Hit shake']].map(([k,s])=>'<label>'+s+'<input type="checkbox" data-key="'+k+'" '+(options[k]?'checked':'')+'></label>').join('')
 panel('settings','Options','Flight systems',slider('music','Music')+slider('sfx','Effects')+slider('voice','Flight computer')+slider('sens','Look speed')+
 '<button id="graphics" class="entry">Graphics <span></span><small>'+options.graphics+'</small></button><button id="perspective" class="entry">Camera <span></span><small>'+['Cockpit','Chase','Clear canopy'][options.view]+'</small></button>'+checks,[['Back',back,true]])
 el('graphics').onclick=()=>{
   const settings=['Auto','Low','High']
   options.graphics=settings[(settings.indexOf(options.graphics)+1)%3]
   el('graphics').querySelector('small').textContent=options.graphics
   scale=1;frames=0;check=performance.now();size();save()
 }
 bindSettings();el('perspective').onclick=()=>{cycle();el('perspective').querySelector('small').textContent=['Cockpit','Chase','Clear canopy'][options.view]}
}
function launch(){
  sound.hush()
  if(f)f.clear()
  closePanel();input.reset()
  const id=options.selected
  unlock(forMission(id))
  show('game',true);show('home',false)
  el('game').classList.toggle('touch',input.touch)
  if(!renderer){
    try{renderer=new T.WebGLRenderer({canvas:el('world'),powerPreference:'high-performance',antialias:false,alpha:false})}
    catch(e){console.warn(e);home();panel('error','Graphics unavailable','Flight systems','<p>This game needs WebGL. Enable hardware acceleration and reload the game to fly.</p>',[['Back',home,true]]);return}
  }
  f=new Flight(id,options,sound,texture)
  size();live=true;resultTimer=0;last=performance.now();check=last;frames=0
}
function pause(){
 if(!f||f.done)return
 sound.hush()
 live=false;input.reset();sound.engine(0)
 panel('pause','Paused','Mission '+two(f.id+1)+'  /  '+f.spec.name,
 '<p>'+(f.phase===2?'Encore wave '+f.wave+'. Clear each wave to restore some shields and missiles.':f.guide?f.guide.label+'. Hold '+(input.touch?'Nav':f.pad?'left stick click':'G')+' for guidance.':f.stage==='core'?'Close to 165 m and destroy the vault core.':f.phase?f.spec.end+'.':f.spec.job)+'</p>'+row('Score',f.points)+row('Now playing',tracks[sound.track]),
 [['Resume',resume,true],['Controls',()=>controls()],['Soundtrack',()=>soundtrack()],['Options',settings],['Restart',launch],['End flight',home]])
}
function resume(){if(!f||f.done)return;closePanel();input.reset();unlock();check=last=performance.now();frames=0;live=true}
function result(){
 live=false;input.reset();sound.engine(0)
 const won=f.win,encore=f.phase===2
 if(encore){options.encore[f.id]=Math.max(options.encore[f.id],f.points);save()}
 if(won){options.best[f.id]=Math.max(options.best[f.id],f.points);save()}
 const acts=[]
 if(won&&f.id<2)acts.push(['Next mission',()=>{select(f.id+1);launch()},true])
 if(won)acts.push(['Encore',()=>{f.encore();resultTimer=0;resume()},f.id===2])
 acts.push([won?'Fly again':'Retry',launch,!won],['Main menu',home])
 panel('end',encore?'Encore  /  Wave '+f.wave:won?(options.best.every(Boolean)?'Campaign clear':'Mission clear'):'Ship lost',f.spec.name+' / After action',
 row('Score',f.points)+row('Targets destroyed',f.kills)+row('Flight time',time(f.time))+row(encore?'Encore best':'Best score',(encore?options.encore:options.best)[f.id]||'—')+(won?'<p>Choose Encore to keep this track playing and fight waves of interceptors. Your mission score is saved.</p>':'<p>Roll through incoming fire. Break contact for five seconds to regenerate shields, or fly over a green repair pad.</p>'),acts)
}
const actions={go:launch,select:missionMenu,controls:()=>controls(),config:settings,tracks:soundtrack,closebtn:back,pausebtn:pause,view:cycle,mute,listen:()=>{
 if(ready&&!options.muted&&sound.playing)mute()
 else{options.muted=false;if(!options.music)options.music=.83;unlock()}
},full:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('Fullscreen unavailable')}}}
Object.entries(actions).forEach(([id,fn])=>el(id).onclick=fn)
if(!document.fullscreenEnabled)show('full',false)
document.addEventListener('click',e=>{
 if(!e.target.closest('button')||e.target.closest('[data-hold]'))return
 if(!ready&&e.target.closest('nav,#panel,#utility'))unlock()
 if(ready)sound.fx('menu',.55)
})
document.addEventListener('pointerdown',()=>{if(ready&&!sound.playing&&!options.muted)sound.unlock()})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&live)pause()
 sound.pause(document.hidden)
})
function ticker(){
 const playing=ready&&sound.playing&&!options.muted&&options.music>0
 const title=playing?tracks[sound.track]+'   /   '+time(sound.elapsed):ready&&options.muted?'Audio muted':ready&&sound.error?'Retry audio':'Play title music'
 if(el('song').textContent!==title)el('song').textContent=title
 el('listen').classList.toggle('playing',playing)
 el('listen').setAttribute('aria-label',playing?'Mute audio':'Play music')
 if(page==='soundtrack'){
   el('body').classList.toggle('playing',playing)
   el('position').innerHTML=(sound.error|| (sound.playing?'Looping':'Loading…'))+'<span>'+time(sound.elapsed)+' / '+time(sound.duration)+'</span>'
 }
}
let last=performance.now()
function frame(now){
 let dt=Math.max(0,Math.min(.145,(now-last)*.001));last=now
 const controls=input.poll()
 if(now>noticeEnd&&!el('message').hidden)show('message',false)
 if(live&&f){
    frames++
    if(options.graphics==='Auto'&&now-check>1850){
      const fps=1000*frames/(now-check),old=scale
      if(fps<(input.touch?26:39))scale=Math.max(.51,scale-.17)
      else if(fps>55)scale=Math.min(1,scale+.035)
      frames=0;check=now
      if(scale!==old)size()
    }
    f.pad=controls.pad
    const count=Math.max(1,Math.ceil(dt/.023));controls.dx/=count;controls.dy/=count
    for(let i=0;i<count;i++)f.update(dt/count,controls,innerWidth/innerHeight)
    // Terrain tiles are shared with the collision grid but individually culled.
    renderer.render(f.scene,f.camera)
    paint(hud,f,innerWidth,innerHeight,input.touch,insignia)
    if(f.done&&(resultTimer+=dt)>.94)result()
 }
 requestAnimationFrame(frame)
}
mix();select(options.selected);size();setInterval(ticker,300);requestAnimationFrame(frame)
