import {makeView} from './view.js'
import {AudioDeck} from './sound.js'
import {riders} from './rider.js'
import {Run} from './run.js'
import {buildPark,names,rooms,clamp} from './parks.js'
import {tricks,pages,arrows} from './tricks.js'
import {goalsFor} from './goals.js'
import {controls} from './input.js'
import {tapes} from './tapes.js'
import {icon} from './icons.js'
import {map as drawMap} from './map.js'
const $=id=>document.getElementById(id)
const sound=new AudioDeck(),modal=$('modal'),content=$('content')
const key='dfe.pocket.skate.1'
const number=n=>Math.round(n).toLocaleString('en-US')
const pref={map:0,rider:0,sfx:true,music:false,camera:0,extras:[],quality:1,radar:true,muted:false,parks:{},tricks:[]}
let storage=true
try{Object.assign(pref,JSON.parse(localStorage.getItem(key)||'{}'))}catch{storage=false}
function save(){try{localStorage.setItem(key,JSON.stringify(pref))}catch{storage=false}}
function record(){return pref.parks[pref.map]??={done:[],high:0,best:0}}
let park,run,view,game,mode='keys',spin=0,page=0,sheet='',lastSheet='',dt=0,bank=null,toast=0,toastRank=0,stickTime=0,stickText=''
const cam=['Chase','High angle','Close']
function setSound(){
 sound.set({sfx:!pref.muted&&pref.sfx,music:!pref.muted&&pref.music,map:pref.map,playing:!!run&&!modal.open})
 $('sound').innerHTML=icon(pref.muted?'mute':'audio')
 $('sound').title=pref.muted?'Unmute sound':'Mute sound'
 $('sound').setAttribute('aria-label',$('sound').title)
}
function unlocked(i){return !!pref.parks[i]?.done?.includes('tape')}
function enabledExtras(){return tapes.map((_,i)=>!!pref.extras[i]&&unlocked(i))}
function sync(){
 $('spotText').textContent=names[pref.map]
 $('riderText').textContent=riders[pref.rider].name
 $('radar').hidden=$('radarBtn').hidden=!pref.radar
 view.settings(pref)
 setSound();save()
}
function pick(k,i){
 spin=0
 if(k==='m'){
   pref.map=(i+5)%5;park=buildPark(pref.map);view.load(park,pref.rider)
 }else{
   pref.rider=(i+5)%5;view.select(pref.rider)
 }
 sync()
}
const play=()=>!!run&&!modal.open
function start(){
 if(!view)return
 sound.unlock()
 close()
 run=new Run(park,riders[pref.rider],onEvent,record().done,enabledExtras())
 $('lobby').hidden=true;$('game').hidden=false
 $('app').classList.remove('home')
 bank=null;toast=0;radarAt=0;stickTime=0;toastRank=0
 $('toast').textContent='';$('cue').textContent=''
 $('score').textContent='0'
 game.clear();view.reset()
 document.activeElement?.blur()
 setSound();sound.play('go')
 drawMap($('radar'),park,run)
}
function home(){
 if(run&&!run.p.bail&&run.p.ground&&!run.p.manual)run.bank()
 run=null
 $('lobby').hidden=false;$('game').hidden=true
 $('app').classList.add('home');spin=0
 close();sync()
}
function notice(text,duration=1.35,rank=0){
 if(!run||toast>0&&toastRank>rank)return
 toast=duration;toastRank=rank;$('toast').textContent=text
}
function cue(text,duration=1.1){stickText=text;stickTime=duration}
function onEvent(name,e){
 const rec=record()
 switch(name){
 case 'goal':
   rec.done=[...run.completed];save()
   if(e.goal.key==='tape')notice('Tape unlock  ·  '+tapes[pref.map][0]+'  ·  See Extras',3.5,4)
   else notice('Goal complete  ·  '+e.goal.name,2.05,3)
   sound.play(rec.done.length===10?'finish':'goal')
   break
 case 'bank':{
   rec.high=Math.max(rec.high,run.stats.score);rec.best=Math.max(rec.best,e.amount)
   pref.tricks=Array.from(new Set([...pref.tricks,...e.ids]));save()
   bank={...e,time:1.25}
   if(e.mult>1)sound.play('combo')
   break}
 case 'arm':case 'hint':cue(e.text);break
 case 'bail':sound.play(name);cue(e.why,1.84);bank=null;break
 case 'reset':view.reset();game.clear();stickTime=0;bank=null;break
 case 'vert':cue('Vert air');break
 case 'turn':view.reset();break
 case 'gap':case 'bonk':case 'collect':case 'secret':
   notice(e.text,1.5,name==='secret'?2:1);sound.play(name)
   view.spray(run.p,15);break
 case 'perfect':
   if(!run.manualHold)cue('Perfect',.56)
   view.spray(run.p,7);sound.play(name);break
 default:sound.play(name)
 }
}
function close(){
 modal.close();sheet='';lastSheet=''
 game?.clear();setSound();document.activeElement?.blur()
}
function back(){
 if(lastSheet){const prev=lastSheet;lastSheet='';open(prev)}
 else close()
}
function choice(action,label,value=''){
 return '<button data-act="'+action+'"><span><b>'+label+'</b></span><small>'+value+'</small></button>'
}
function open(id,prev=''){
 if(!view)return
 game?.clear()
 sheet=id
 if(prev)lastSheet=prev
 const rec=record(),title=$('modalTitle'),done=new Set(rec.done)
 const titleMap={extras:'Tape extras',how:'How to play',book:'Trick book',config:'Settings',goals:'Park goals',pause:'Paused',map:park.name,spot:'Choose park',rider:'Choose skater'}
 title.textContent=titleMap[id]
 let html=''
 const list=s=>'<div class="list">'+s+'</div>'
 const primary=(act,label)=>'<button class="primary" data-act="'+act+'">'+label+'</button>'
 const tabs=labels=>'<div class="tabs">'+labels.map(([act,n,sel])=>'<button data-act="'+act+'" class="'+(sel?'selected':'')+'">'+n+'</button>').join('')+'</div>'
 const entry=(a,b,c)=>'<div class="entry"><i>'+a+'</i><span><b>'+b+'</b><em>'+c+'</em></span></div>'
 switch(id){
 case 'pause':
   html='<p>'+park.name+' &nbsp; · &nbsp; '+riders[pref.rider].name+' &nbsp; · &nbsp; '+number(run.stats.score)+' pts</p>'+
   list(choice('goals','Park goals',done.size+' / 10')+choice('map','Park map')+choice('book','Trick book',pref.tricks.length+' / 60')+
   choice('how','How to play')+choice('config','Settings')+choice('extras','Tape extras',tapes.filter((_,i)=>unlocked(i)).length+' / 5')+
   choice('setmarker','Set session marker','Flat ground')+
   (run.marker?choice('return','Return to marker','Keep score'):'')+choice('retry','Back to spawn','Keep score')+choice('start','Restart session','Reset score')+choice('home','Change park or skater'))+
   primary('close','Resume')
   break
 case 'spot':case 'rider':{
   const spot=id==='spot',chosen=spot?pref.map:pref.rider
   html=list((spot?names:riders).map((obj,i)=>{
     const name=spot?obj:obj.name
     const detail=spot?['Waterfront plaza · Banks and rails','Rail yard · Steps and transfers','Downtown · Technical street lines','Mountain camp · Big vert','Boardwalk · Precision gaps'][i]:obj.style+' · Pop '+Math.round(obj.pop*100)+' · Speed '+Math.round(obj.speed*100)+' · Balance '+Math.round(obj.balance*100)
     return '<button data-act="'+(spot?'m':'r')+i+'" class="'+(i===chosen?'selected':'')+'"><span><b>'+name+'</b><em>'+detail+'</em></span><small>'+(spot?(pref.parks[i]?.done.length||0)+' / 10':i===chosen?'Riding':'')+'</small></button>'
   }).join(''))
   break}
 case 'goals':{
   const gs=goalsFor(pref.map)
   html='<p>'+park.name+' &nbsp; · &nbsp; '+done.size+' / 10 complete &nbsp; · &nbsp; Best '+number(rec.high)+'</p>'+
   tabs([['map','Park map'],['book','Trick book'],['extras','Tape extras']])+
   list(gs.map(g=>{
     const achieved=done.has(g.key),v=achieved?g.target:Math.min(g.target,Math.floor(run?.stats[g.key]||0))
     return '<div class="goal '+(achieved?'done':'')+'"><i>'+(achieved?icon('check'):'')+'</i><span><b>'+g.name+'</b><em>'+g.desc+'</em></span><small>'+number(v)+' / '+number(g.target)+g.unit+'</small></div>'
   }).join(''))+
   '<p class="detail" style="margin:14px 0 0">'+(storage?'Completed goals, best scores and landed tricks save on this device.':'Local saves unavailable. Progress lasts until you close the tab.')+' Finish each new goal in one session.</p>'
   break}
 case 'book':{
   const pg=pages[page]
   html='<p>'+pref.tricks.length+' of 60 tricks landed &nbsp; · &nbsp; Best combo '+number(rec.best)+'</p>'+tabs(pages.map(([name],i)=>['page'+i,name,i===page]))+
    '<p>'+pg[1]+'</p><p class="detail">Keyboard &nbsp; '+pg[2]+' &nbsp; · &nbsp; Pad &nbsp; '+pg[3]+'</p>'+
    list(tricks.filter(t=>t.group===page).map(t=>'<div class="entry"><i>'+(page===7?'↻':arrows[t.pose])+'</i><span><b>'+t.name+'</b></span><small>'+t.points+' pts</small>'+(pref.tricks.includes(t.id)?icon('check'):'')+'</div>').join(''))
   break}
 case 'map':
   html='<canvas id="mapFull" width="520" height="628"></canvas><div class="key"><span style="color:#29e6d2">Rail</span><span style="color:#ffc451">Gap ramp</span><span style="color:#ff7293">Secret room</span><span style="color:#ff915d">Cone</span></div>'+
   '<p>The white pointer is you. Line up the gold ramp facing the pink platform, build speed and release a charged ollie just before the lip to reach '+rooms[pref.map]+'.</p>'
   break
 case 'extras':
   html='<p>Collect the tape from each secret room to unlock a different extra. Combine them in any park.</p>'+
     list(tapes.map(([name,desc],i)=>{
      const section='<span><b>'+name+'</b><em>'+desc+'</em></span>'
      if(!unlocked(i))return '<div class="entry">'+section+'<small>'+names[i]+'</small></div>'
      return '<button data-act="tape'+i+'" class="'+(pref.extras[i]?'selected':'')+'">'+section+'<small>'+(pref.extras[i]?'On':'Off')+'</small></button>'
     }).join(''))
   break
 case 'config':
   html=list(choice('extras','Tape extras',tapes.filter((_,i)=>unlocked(i)).length+' / 5')+choice('sfx','Skate sounds',pref.sfx?'On':'Off')+choice('music','Soundtrack',pref.music?'On':'Off')+choice('cam','Camera',cam[pref.camera])+
    choice('quality','Graphics',['Battery saver','Adaptive','High'][pref.quality])+choice('radar','Mini map',pref.radar?'On':'Off')+
    choice('pads','Show touch controls',mode==='touch'?'On':'Off'))+
    '<p class="detail" style="margin-top:12px">Pocket Skate · DFE Sports &nbsp; / &nbsp; '+(view.compat?'Canvas':'WebGL')+'</p>'
   break
 case 'how':{
   const h=helpMode||mode
   const info=h==='touch'?[
    ['Ride','Hold the left pad to push. Slide sideways to steer and pull back to brake. Tap the curved arrow to turn around.'],
    ['Ollie & flip','Tap Ollie or hold it to charge, then release. Flick left for a kickflip or right for a heelflip. Sweep down first for a scoop, or up for a nose trick.'],
    ['Catch a rail','Approach along a rail and tap Rail just before reaching it. Flick Rail to choose a slide. Jump to exit.'],
    ['Manual','Tap Manual before landing or while rolling. Small steering inputs keep the marker centered. Tap again to bank.']
   ]:h==='keys'?[
    ['Ride','W to push, A and D to turn, S to brake, X to turn around. C changes camera, M sets a marker, T resets to your marker or spawn and Esc pauses.'],
    ['Ollie & flip','Release Space to ollie or release an arrow key to flip. Hold to charge. Combine two arrows for a diagonal. Add E for a scoop or Q for a nose trick.'],
    ['Catch a rail','Press R just before a rail. Add arrows to choose a slide. Jump to exit.'],
    ['Manual','Press F while rolling or before landing. Use A and D to balance. Press F again to finish.']
   ]:[
    ['Ride','Push the left stick up or hold X to skate. Steer with the left stick, pull back to brake. B turns around, Y changes camera, D-pad down sets a marker, View resets position.'],
    ['Ollie & flip','Release A to ollie. Flick and release the right stick to flip. Hold RT for a scoop, LT for a nose trick.'],
    ['Catch a rail','Tap RB near a rail or add right stick direction to choose a slide. Jump to exit.'],
    ['Manual','Tap LB on the ground or before landing. Balance with the left stick. Tap LB to finish.']
   ]
   html=tabs([['helpTouch','Touch',h==='touch'],['helpKeys','Keyboard',h==='keys'],['helpPad','Controller',h==='gamepad']])+
   list([...info,['Get air','Ride a curved wall at speed to launch and turn back. Pop at the lip for extra height. Flick again in midair to grab.'],
   ['Repeat a line','Use Pause to set a session marker on flat ground and return to it after a missed jump.'],['Land & link','Steer in the air for spins. Release near a half or full turn. Finish your trick before touchdown. Chain tricks before the bar empties or ride away to score.']].map(([t,d],i)=>entry([icon('pad'),icon('board'),icon('next'),icon('turn'),icon('play'),icon('pin'),icon('goal')][i],t,d)).join(''))
   break}
 }
 content.innerHTML=html
 if(id==='map')drawMap($('mapFull'),park,run,true)
 if(!modal.open)modal.showModal()
 content.scrollTop=0
 setSound()
}
let helpMode=''
function action(act){
 if(/^tape[0-4]$/.test(act)){
   const i=+act[4]
   if(unlocked(i)){
     pref.extras[i]=!pref.extras[i]
     if(run){
       run.extras[i]=pref.extras[i]
       run.speedMax=12.6*run.rider.speed*(run.extras[4]?1.25:1)
     }
     save();open('extras')
   }
   return
 }
 if(/^page\d$/.test(act)){page=+act[4];open('book');return}
 if(/^[mr]\d$/.test(act)){pick(act[0],+act[1]);close();return}
 if(act.startsWith('help')){helpMode=({helpPad:'gamepad',helpKeys:'keys',helpTouch:'touch'})[act];open('how');return}
 if(act==='close')close()
 else if(act==='start')start()
 else if(act==='home')home()
 else if(act==='retry'){close();retry(true)}
 else if(act==='setmarker'){close();marker()}
 else if(act==='return'){close();retry()}
 else if(['sfx','music','radar','cam','quality','pads'].includes(act)){
   if(act==='cam')pref.camera=(pref.camera+1)%3
   else if(act==='quality')pref.quality=(pref.quality+1)%3
   else if(act==='pads')game.switchMode(mode==='touch'?'keys':'touch')
   else {pref[act]=!pref[act];if(['music','sfx'].includes(act)&&pref[act])pref.muted=false}
   sync();open('config')
 }else open(act,sheet==='pause'?'pause':lastSheet||sheet)
}
function pause(){
 if(modal.open)back()
 else if(run)open('pause')
}
function marker(){
 if(run)notice(run.saveMarker()?'Session marker set':'Set a marker on flat ground',1.8,4)
}
function retry(spawn=false){
 if(run){
   if(!spawn&&run.marker){run.returnToMarker();notice('Back at marker',1.2,4)}
   else {run.spawn();game.clear();bank=null;stickTime=0;view.reset();notice('Back at spawn',1.2,4)}
 }

}
function camera(){
 pref.camera=(pref.camera+1)%3;sync();notice(cam[pref.camera]+' camera')
}
function showMode(type){
 mode=type;helpMode=type
 $('keyboard').innerHTML=(type==='gamepad'?
 [['LS','Ride'],['A','Ollie'],['RS','Flick'],['RB','Grind'],['LB','Manual'],['Menu','Pause']]:
 [['WASD','Ride'],['Space','Ollie'],['Arrows','Flick'],['R','Grind'],['F','Manual'],['X','Turn'],['Esc','Pause']])
 .map(([a,b])=>'<span><b>'+a+'</b>'+b+'</span>').join('')
}
function wire(){
 for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
 for(const el of document.querySelectorAll('[data-cycle]')){
   const [k,d]=el.dataset.cycle
   el.onclick=()=>pick(k,pref[k==='m'?'map':'rider']+(d==='+'?1:-1))
 }
 document.addEventListener('pointerdown',()=>sound.unlock(),true)
 document.addEventListener('keydown',()=>sound.unlock(),true)
 document.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('#pads'))sound.play('click')},true)
 for(const id of ['config','goals','book','how','spot','rider'])$(id).onclick=()=>open(id)
 $('play').onclick=start;$('close').onclick=back
 $('pause').onclick=pause;$('camera').onclick=camera
 $('progress').onclick=()=>open('goals')
 $('radarBtn').onclick=()=>open('map')
 $('sound').onclick=()=>{pref.muted=!pref.muted;sync()}
 const root=document.documentElement
 if(!root.requestFullscreen&&!root.webkitRequestFullscreen)$('expand').hidden=true
 $('expand').onclick=async()=>{
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
    else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
  }catch{$('expand').hidden=true}
 }
 modal.oncancel=e=>{e.preventDefault();back()}
 modal.onclick=e=>{if(e.target===modal)back()}
 content.onclick=e=>{const a=e.target.closest('[data-act]');if(a)action(a.dataset.act)}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&play())pause()})
 window.addEventListener('blur',()=>{game.clear();if(play())pause()})
 let drag=null
 $('park').onpointerdown=e=>{if(!run){drag={x:e.clientX,spin};$('park').setPointerCapture(e.pointerId)}}
 $('park').onpointermove=e=>{if(drag&&!run)spin=drag.spin+(e.clientX-drag.x)*.014}
 $('park').onlostpointercapture=()=>drag=null
 game=controls({active:play,mode:showMode,trick:(g,d)=>run?.command(g,d),turn:()=>run?.turnAround(),camera,pause,retry,start,marker,
   confirm:()=>modal.open?back():start(),change:delta=>{if(!modal.open)delta===1||delta===-1?pick('m',pref.map+delta):pick('r',pref.rider+delta/2)}})
}
let last=0,acc=0,radarAt=0
const fixed=1/120
function text(id,t){if($(id).textContent!==t)$(id).textContent=t}
function hud(dt){
 const {p,stats,line}=run
 if((toast-=dt)<=0)text('toast','')
 if(bank)bank.time-=dt
 text('score',number(stats.score))
 text('tracker',run.completed.size+' / 10 goals')
 const timer=park.id===2&&!run.completed.has('quick')&&run.time<120
 const seconds=Math.max(0,120-Math.floor(run.time))
 text('stateLabel',[timer?'Rush hour  '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'',p.switch?'Switch':''].filter(Boolean).join('  ·  '))
 const balancing=p.grind||p.manual
 $('balance').hidden=!balancing||p.bail
 if(balancing)$('balance').firstElementChild.style.left='calc('+clamp((run.balance+1)*50,0,100)+'% - 4px)'
 let top='',sub='',bar=0
 if(p.bail){top='Wipeout!';sub=''}
 else if(line.names.length){
   top=line.names.slice(-2).join(' + ')
   sub=number(line.points)+' × '+run.mult
   if(Math.abs(p.spin)>1.65)sub+='   ·   '+Math.round(Math.abs(p.spin)/Math.PI)*180+'°'
   bar=run.bankTime/.94
 }else if(bank&&bank.time>0){top=bank.names.at(-1);sub='+'+number(bank.amount)}
 $('trickHud').classList.toggle('bailed',p.bail)
 text('trickLine',top);text('lineScore',sub)
 $('bankbar').hidden=bar<=0;$('bankbar').firstElementChild.style.transform='scaleX('+bar+')'
 stickTime-=dt
 let msg=stickTime>0?stickText:''
 if(!run.started)msg=mode==='touch'?'Hold to push':mode==='keys'?'Hold W to push':'Left stick to push'
 else if(p.charge>.08)msg=p.charge===1?'Fully charged':'Pop  '+Math.round(p.charge*100)+'%'
 else if(balancing&&!p.bail)msg=Math.floor(run.holdDist)+' m  ·  Balance'
 else if(!msg&&run.railHold?.until>run.t)msg='Rail ready'
 else if(!msg&&run.manualHold)msg='Manual ready'
 text('cue',msg)
 if(pref.radar&&run.t>=radarAt){
    drawMap($('radar'),park,run);radarAt=run.t+.066
 }
}
function frame(now){
 const delta=Math.min(.083,(now-last)/1000||0);last=now
 const input=game.poll()
 if(play()){
   acc+=delta
   while(acc>=fixed){run.step(fixed,input);acc-=fixed}
   sound.update(run.p,delta);hud(delta)
 }
 if(!modal.open||innerWidth!==lastW||innerHeight!==lastH){
   view.draw(run,!run,modal.open?0:delta,spin);lastW=innerWidth;lastH=innerHeight
 }
 requestAnimationFrame(frame)
}
let lastW,lastH
async function boot(){
 await document.fonts.ready
 view=await makeView($('park'))
 wire();pick('m',pref.map)
 view.draw(null,true,0,0)
 $('loading').hidden=true
 requestAnimationFrame(frame)
}
boot().catch(e=>{$('loading').querySelector('p').textContent='Could not load park. Refresh to retry. '+e.message;console.error(e)})
