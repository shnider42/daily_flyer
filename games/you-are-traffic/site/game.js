import {Sound} from './audio.js'
import {HZ,TOTAL,districts,types,step,complete,rewind,round} from './sim.js'
import {render} from './view.js'
const $=id=>document.getElementById(id)
const sound=new Sound(),prefix='dfe.traffic.1.'
const read=(key,back)=>{try{return JSON.parse(localStorage.getItem(prefix+key))??back}catch{return back}}
function write(key,value){try{localStorage.setItem(prefix+key,JSON.stringify(value));return true}catch{return false}}
const memory={}, routes=['Left turn','Straight','Right turn'],rotary=['Third exit','Second exit','First exit']
let d=Math.max(0,Math.min(3,read('district',0)|0)), mode='home',state='idle', assist=read('assist',true)
let tapes=[],walkers=[],penalties=0,r=null,dialog='',muted=read('muted',false)
let tick=0,rate=1,rolling=true,last=0,acc=0,now=0,transition=0,warning='',returnTo
let pointer=new Map(),keys=new Set(), pad=null,prevButtons=[],locked=false
const num=n=>String(n).padStart(2,'0'),seconds=n=>(n/HZ).toFixed(1)+'s'
function soundIcon(){
 $('sound').setAttribute('aria-label',muted?'Enable audio':'Mute audio')
 $('sound').querySelector('use').setAttribute('href',muted?'#silent':'#speaker')
 sound.setMuted(muted)
}
function setDistrict(i){
 d=(i+districts.length)%districts.length
 write('district',d)
 const saved=memory[d]||read('play'+d,null)
 tapes=saved?.tapes||[]; walkers=saved?.walkers||[];penalties=saved?.penalties||0
 $('where').textContent=districts[d][0]
 $('startText').textContent=tapes.length===TOTAL?'View results':tapes.length?'Drive '+num(tapes.length+1)+' / 15':'Start driving'
}
function save(){
 memory[d]={tapes,walkers,penalties}
 if(!write('play'+d,memory[d]))warning='Storage full or blocked. This run is saved for this session only.'
 write('count'+d,tapes.length)
}
function clearControls(){
 pointer.clear();keys.clear()
 document.querySelectorAll('.held').forEach(e=>e.classList.remove('held'))
}
function switchMode(m){
 mode=m;document.body.dataset.mode=m;hide();sound.stop();clearControls()
}
function home(){
 switchMode('home');state='idle';setDistrict(d);r=null
}
function prepare(){
 switchMode('play')
 r=round(d,tapes,walkers);state='ready';acc=0
 const p=r.p
 $('area').textContent=districts[d][0]
 $('score').innerHTML='Drive <b>'+num(tapes.length+1)+'</b><small> / 15</small>'
 $('model').textContent=types[p.kind][0]
 $('turn').textContent=(d===3?rotary:routes)[p.turn+1]
 document.querySelector('[data-key="gas"]').firstChild.nodeValue=p.kind==='bike'?'Pedal':'Gas'
 refresh()
}
function start(){
 if(tapes.length===TOTAL)results()
 else prepare()
}
function refresh(){
 const {p,tape,limit,tick:n}=r,queued=tape.delay>n
 const left=(limit-Math.max(0,n-tape.delay))/HZ
 $('clockLabel').textContent=queued?'In queue':'Time left'
 $('time').textContent=(queued?(tape.delay-n)/HZ:left).toFixed(1)
 $('clock').classList.toggle('warn',left<2.5)
 $('speed').textContent=Math.round(p.v*.154)
 let tip=''
 if(state==='ready'){
   if(n>0)tip='Rewound · Gas or brake to resume'
   else if(queued)tip='Press a pedal to start the queue'
   else if(!assist)tip='Steer to the checkered exit'
   else if(tapes.length===0)tip='Hold gas · Steering assist is on'
   else if(tapes.length===1&&d===0)tip='Hold brake to let your first car pass'
   else if(walkers.some(w=>w.i===tapes.length))tip='Watch the crosswalk'
   else if(p.kind==='cab')tip='Swing wide · Mind the trailer'
   else if(p.kind==='bike')tip='Hold pedal to ride'
   else tip='Gas to go · Brake to wait'
 }else if(state==='passed')tip='Drive '+num(tapes.length)+' recorded  ·  '+seconds(tape.ticks)
 else if(state==='moving'&&queued)tip='Waiting for a gap at the start'
 $('tip').textContent=tip
}
function drive(input){
 if(state==='ready'&&(input.gas||input.brake)){
   state='moving';sound.cue('start')
 }
 if(state!=='moving')return
 const near=r.near.size
 const event=step(r,d,tapes,walkers,input,assist)
 if(!event){
   if(r.near.size>near)sound.cue('near')
   return
 }
 sound.stop();clearControls();locked=true
 if(event==='pass'){
   tapes.push(complete(r.tape));save();state='passed';transition=now+.97
   sound.cue(tapes.length===TOTAL?'finish':'pass')
   if(tapes.length===TOTAL){
     const old=read('best'+d,null),value=score()
     if(old===null || old>value)write('best'+d,value)
   }
 }else{
   state='crashed';penalties++;save()
   sound.cue('crash')
   $('flash').style.animation='none';void $('flash').offsetWidth
   $('flash').style.animation='hit .55s ease-out'
   crash(event)
 }
}
function score(){return tapes.reduce((n,t)=>n+t.ticks,0)+penalties*2*HZ}
function hide(){
 dialog='';$('overlay').hidden=true;$('dialog').innerHTML=''
}
function show(id,sub,title,body,buttons,compact=false){
 dialog=id;clearControls();sound.stop();acc=0
 $('overlay').className=compact?'compact':''
 $('overlay').hidden=false
 $('dialog').innerHTML='<div class="label">'+sub+'</div><h2 id="heading">'+title+'</h2>'+body+'<div class="buttons"></div>'
 const actions=$('dialog').querySelector('.buttons')
 for(const [label,fn,style] of buttons.filter(Boolean)){
   const b=document.createElement('button')
   b.className=style||'primary';b.innerHTML=label
   b.onclick=()=>{sound.cue('click');fn()}
   actions.appendChild(b)
 }
 ;(actions.querySelector('.primary')||actions.querySelector('button')).focus({preventScroll:true})
}
function crash(code){
 const who=code.startsWith('car')?Number(code.slice(3)):-1
 const why=who!==-1?'You hit drive '+num(who+1):({walk:'Pedestrian crossing',curb:'Up on the curb',wrong:'Wrong exit',late:'Out of time'})[code]
 const how=who!==-1?'That '+types[tapes[who].o.kind][0].toLowerCase()+' was you. Brake early or slip past.':
 ({curb:d===3?'Stay off the island and the sidewalk.':'Follow the gold line or ease off the steering.',walk:'Stop before the stripes and let them cross.',wrong:'Aim for the checkered line on the right side of the road.',late:'Spend less time waiting at the entrance.'})[code]
 const again=()=>{rewind(r);state='ready';hide();refresh()}
 show('crash','Drive '+num(tapes.length+1)+'  /  +2s',why,'<p>'+how+'</p>',[
   code!=='late'&&r.tick>55?['<svg><use href="#back"/></svg> Rewind',again]:['Try again',prepare],
   code!=='late'&&r.tick>55?['Retry drive',prepare,'secondary']:['Options',pause,'secondary']
 ],true)
}
function pause(){
 if(mode!=='play'||state==='passed')return
 show('pause',districts[d][1],state==='crashed'?'Drive options':'Paused',
  '<p>'+tapes.length+' of 15 recorded. '+penalties+' penalties. Each crash adds 2s to your time.</p>'+
  (warning?'<p>'+warning+'</p>':''),[
    state==='crashed'?['Retry drive',prepare]:['Resume',hide],
    state!=='crashed'&&['Restart drive',prepare,'secondary'],
    tapes.length>0&&['Watch traffic',film,'secondary'],
    ['How to play',help,'secondary'],['Change intersection',home,'secondary'],
    tapes.length>0&&['Reset this run',reset,'plain']
  ])
}
function help(){
 const close=()=>mode==='play'?pause():hide()
 show('help','Driver’s handbook','How to play',
   '<p><strong>Cross 15 times.</strong> Follow the gold line to the checkered exit. Each successful drive comes back exactly as you drove it.</p>'+
   '<p><strong>Gas</strong> starts the clock. Hold <strong>brake</strong> to let earlier drivers pass. Leave space for the next you. A crash costs 2 seconds.</p>'+
   '<p>Steering assist follows the route while you work the pedals. Steer left or right to take over. Release to return to the route.</p>'+
   '<p>Keyboard · WASD or arrows. H honks. Esc pauses. Xbox · RT gas, LT brake, left stick to steer, Start pauses.</p>',[
     ['Steering assist <b>'+(assist?'On':'Off')+'</b>',()=>{assist=!assist;write('assist',assist);help()},'toggle'],
     ['Got it',close]
   ])
}
function choose(){
 const list=districts.map(([name,location,desc],i)=>{
   const n=memory[i]?.tapes.length??read('count'+i,0)
   return ['<span>'+name+'<small>'+location+' · '+desc+'</small></span><b>'+n+'/15</b>',()=>{setDistrict(i);hide()},'zone'+(d===i?' selected':'')]
 })
 show('choose','Boston, MA','Intersections','',[...list,['Back',hide,'secondary']])
}
function reset(){
 const close=()=>tapes.length===TOTAL?results():pause()
 show('reset',districts[d][0],'Start over?','<p>This erases all '+tapes.length+' drives here. Your best time and the other intersections stay saved.</p>',[
   ['Keep my drives',close],['Erase and restart',()=>{tapes=[];walkers=[];penalties=0;save();prepare()},'danger']
 ])
}
function results(){
 switchMode('home');state='idle';setDistrict(d)
 const best=read('best'+d,score())
 show('done',districts[d][0]+'  /  15 of 15','Rush hour survived',
  '<p>All 15 drivers made it. Watch them all cross at once.</p><p><strong>'+seconds(score())+'</strong> total, including '+(penalties*2)+'s in penalties.<br>Best here · '+seconds(best)+'</p>'+(warning?'<p>'+warning+'</p>':''),[
    ['Watch all 15',film],['Next intersection',()=>{setDistrict(d+1);start()},'secondary'],
    ['New run here',reset,'secondary'],['Main menu',home,'plain']
  ])
}
function film(){
 returnTo=mode;switchMode('film')
 tick=0;rate=1;rolling=true
 $('tapeTitle').textContent=tapes.length+' recorded '+(tapes.length===1?'drive':'drives')
 $('seek').max=Math.max(...tapes.map(t=>t.delay+t.ticks))+43
 $('seek').value=0;$('rate').textContent='1×';$('roll').textContent='Pause'
}
function closeFilm(){
 if(returnTo==='play'){switchMode('play');pause()}
 else results()
}
function toggleFilm(){
 rolling=!rolling;$('roll').textContent=rolling?'Pause':'Play'
}
function back(){
 if(dialog==='help')return mode==='play'?pause():hide()
 if(dialog==='reset')return tapes.length===TOTAL?results():pause()
 if(dialog==='crash')return pause()
 if(dialog==='pause'&&state==='crashed')return prepare()
 if(dialog)return hide()
 if(mode==='film')return closeFilm()
 if(mode==='play')pause()
}
function interact(){sound.unlock()}
addEventListener('pointerdown',interact)
function listen(id,fn){$(id).onclick=()=>{sound.cue('click');fn()}}
listen('prev',()=>setDistrict(d-1));listen('next',()=>setDistrict(d+1))
listen('pick',choose);listen('help',help);listen('start',start)
listen('pause',pause);listen('sound',()=>{muted=!muted;write('muted',muted);soundIcon()})
listen('leaveFilm',closeFilm);listen('roll',toggleFilm)
listen('rate',()=>{rate=rate===1?.5:rate===.5?2:1;$('rate').textContent=rate+'×'})
$('seek').oninput=()=>{tick=Number($('seek').value);if(rolling)toggleFilm()}
$('honk').onclick=()=>sound.cue('horn')
for(const b of document.querySelectorAll('.key')){
 b.onpointerdown=e=>{
   if(dialog||mode!=='play'||state==='passed')return
   e.preventDefault();sound.unlock();b.setPointerCapture(e.pointerId)
   pointer.set(e.pointerId,b.dataset.key)
 }
 b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>pointer.delete(e.pointerId)
 b.oncontextmenu=e=>e.preventDefault()
}
const bindings={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'brake'}
function cycle(dir){
 const list=[...$('dialog').querySelectorAll('button')]
 if(list.length)list[(list.indexOf(document.activeElement)+list.length+dir)%list.length].focus()
}
addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey)return
 interact()
 if(e.code==='Escape'||e.code==='KeyP'){if(!e.repeat)back();return}
 if(dialog){
   if(e.key.startsWith('Arrow')||e.key==='Tab'){e.preventDefault();cycle(e.shiftKey||['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)}
   if(e.repeat&&['Space','Enter'].includes(e.code))e.preventDefault()
   return
 }
 if(mode==='home'){
   if(e.key==='ArrowLeft')setDistrict(d-1)
   if(e.key==='ArrowRight')setDistrict(d+1)
   if(e.key==='Enter'&&document.activeElement===document.body)start()
   return
 }
 if(mode==='film'){
   if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggleFilm()}
   return
 }
 if(e.code==='KeyH')sound.cue('horn')
 if(bindings[e.code]){e.preventDefault();if(!e.repeat)keys.add(e.code)}
})
addEventListener('keyup',e=>keys.delete(e.code))
function suspend(){
 clearControls();sound.stop()
 if(mode==='play'&&!dialog)pause()
 if(mode==='film'&&rolling)toggleFilm()
 last=0
}
addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
function poll(){
 try{pad=Array.from(navigator.getGamepads?.()||[]).find(g=>g?.mapping==='standard')}catch{pad=null}
 const v=i=>pad?.buttons[i]?.value||0
 const buttons=[0,1,2,9,12,13,14,15].map(i=>v(i)>.55)
 const pressed=i=>buttons[i]&&!prevButtons[i]
 if(buttons.some(Boolean)&&!sound.ctx&&!muted)sound.unlock()
 if(pressed(3)||pressed(1))back()
 else if(dialog){
   if(pressed(4)||pressed(6))cycle(-1)
   if(pressed(5)||pressed(7))cycle(1)
   if(pressed(0))$('dialog').contains(document.activeElement)&&document.activeElement.click()
 }else if(mode==='home'){
   if(pressed(0))start()
   if(pressed(6))setDistrict(d-1)
   if(pressed(7))setDistrict(d+1)
 }else if(mode==='film'){if(pressed(0))toggleFilm()}
 else if(pressed(2))sound.cue('horn')
 prevButtons=buttons
 const held=new Set([...pointer.values(),...[...keys].map(k=>bindings[k])])
 if(v(7)<.06&&v(6)<.06)locked=false
 const axis=pad?.axes[0]||0
 const input={gas:held.has('gas')?1:locked||v(7)<.06?0:v(7),brake:held.has('brake')?1:locked||v(6)<.06?0:v(6),
 turn:held.has('left')?-1:held.has('right')?1:Math.abs(axis)<.15?0:axis}
 if(mode==='play'){
   held.clear()
   if(input.turn<0)held.add('left')
   if(input.turn>0)held.add('right')
   if(input.gas)held.add('gas')
   if(input.brake)held.add('brake')
   for(const b of document.querySelectorAll('.key'))b.classList.toggle('held',held.has(b.dataset.key))
 }
 return input
}
function loop(time){
 now=time/1000
 const dt=last?Math.min(.095,now-last):0;last=now
 const input=poll()
 if(!dialog){
   if(mode==='play'){
     if(state==='passed'){
       if(now>transition)tapes.length===TOTAL?results():prepare()
     }else{
       acc+=dt*HZ
       while(acc>=1&&!dialog&&state!=='passed'){acc--;drive(input)}
       if(state==='moving')sound.update(r.p.kind,r.p.v,!!input.gas,!!input.brake,tapes.length,r.tick/HZ)
       refresh()
     }
   }else if(mode==='film'&&rolling){
     tick+=dt*HZ*rate
     if(tick>Number($('seek').max))tick=0
     $('seek').value=Math.floor(tick)
   }
 }
 render(d,mode,now,tapes,walkers,r,Math.floor(tick),state==='ready')
 requestAnimationFrame(loop)
}
setDistrict(d);soundIcon()
requestAnimationFrame(loop)
