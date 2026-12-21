import {initial,streets,pack,turn,settle,create,total,bonus,score,begin,step,honk,upcoming,clamp} from './model.js'
import {unlock,mute,sfx,motor} from './sound.js'
import {layout,draw,coords,hit,fx} from './view.js'
import {furniture} from './art.js'

const $=id=>document.getElementById(id)
const val=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const show=(id,yes=true)=>$(id).hidden=!yes
const click=(id,fn)=>$(id).onclick=fn
const money=n=>(n<0?"−$":"$")+Math.round(Math.abs(n)).toLocaleString('en-US')
function read(key){try{return Number(localStorage.getItem('allston.'+key))||0}catch{return 0}}
function save(key,n){try{localStorage.setItem('allston.'+key,n)}catch{}}
let mode='home',g=initial(1),selection=null,drag=null,paused=false,toastTimer,offset=0
let muted=!!read('mute'),best=read('best'),hasBest=!!read('played')
let socket=null,seat=0,room='',count=0,ready=false,opponent=null,opponentScore=null,pending=[],lastSent=0
const input={gas:new Set(),brake:new Set()}
function clear(){
  for(const k of ['gas','brake']){input[k].clear();$(k).classList.remove('down')}
  drag=null
}
function notify(text,duration=1550){
  clearTimeout(toastTimer);val('toast',text);show('toast')
  toastTimer=setTimeout(()=>show('toast',false),duration)
}
function modeTo(next){
  clear();mode=next;document.body.dataset.mode=mode
  for(const id of ['home','load','drive'])show(id,id==='load'?mode==='pack':id===mode)
  show('hud',mode!=='home');show('pause',mode!=='home');show('help',mode==='home')
  show('toast',false);show('rival',!!room&&mode!=='home')
  if(mode==='home')val('record',hasBest?'Best haul  ·  '+money(best):'Grab free furniture. Get it home in one piece.')
  layout(mode)
}
function modal(title,content){
  clear();paused=true;show('veil')
  $('panel').innerHTML='<h2 id="dialogtitle">'+title+'</h2>'+content
  $('panel').scrollTop=0
  $('panel').querySelector('button')?.focus({preventScroll:true})
}
function dismiss(){paused=false;show('veil',false);clear();offset=0}
function home(){
  disconnect();dismiss();modeTo('home');fx('reset')
  if(location.search)history.replaceState(null,'',location.pathname)
}
function help(){
  modal('Moving day',`<div class="explain">
  <p><b>1. Scavenge.</b> It’s September 1 in Boston. Tap a curbside find to load it. Drag to rearrange, or select it in the truck to rotate or unload.</p>
  <p><b>2. Tie it down.</b> Strap two pieces at a time. Loose cargo can slide out the back. Keep the heavy stuff low and near the cab.</p>
  <p><b>3. Get to Oak Square.</b> Hold Gas (↑) and Brake (↓) to control your speed. Honk (Space) to clear double-parked cars. Take the slow exit at Storrow Drive!</p>
  <p>Make three pickups. Earn the surviving haul’s value, $15 per clean obstacle and a bonus that ticks down only while driving.</p></div>
  <button class="primary" id="okay">Got it</button>`)
  click('okay',dismiss)
}
function pause(){
  if(paused||mode==='home')return
  modal('Parked',`<p>Stop ${g.leg+1} of 3 · ${streets[g.leg]}</p><p>${money(total(g.goods))} on board · ${money(bonus(g))} speed bonus</p>
  <p>${room?'The other truck can keep moving.':'The clock is stopped.'}</p>
  <button id="resume" class="primary">Resume</button>
  <button id="guide">How to play</button><button id="quit" class="plain">End run &amp; return to title</button>`)
  click('resume',dismiss);click('guide',help);click('quit',home)
}
function updateSound(){
  mute(muted);$('audio').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
  $('waves').setAttribute('d',muted?'M16 9L22 15M16 15L22 9':'M16 8Q19 12 16 16M19 5Q25 12 19 19')
}
document.addEventListener('pointerdown',unlock,{passive:true})
document.addEventListener('click',e=>{if(e.target.closest('button'))sfx('tap')},true)
click('audio',()=>{muted=!muted;save('mute',+muted);updateSound()})
click('pause',pause);click('help',help)
click('solo',()=>start(Math.floor(Math.random()*2147483647)))
click('duo',()=>lobby())
function start(seed){
  dismiss();g=initial(seed);pending=[];opponent=opponentScore=null;ready=false
  fx('reset');stop()
}
function stop(){
  g.dist=0;selection=null
  if(pending.length)g.stock[g.leg].unshift(...pending.splice(0))
  modeTo('pack');refresh(true);sfx('pickup')
  $('items').scrollLeft=$('items').scrollTop=0
  if(g.leg===2)notify('Storrow ahead! Take the exit at 15 MPH or less.',3000)
}
function refresh(redraw=false){
  const stock=g.stock[g.leg]
  val('leg','PICKUP '+(g.leg+1)+' / 3');val('street',streets[g.leg])
  val('value',money(total(g.goods)))
  if(redraw){
    const list=$('items');list.replaceChildren()
    for(const o of stock){
      const btn=document.createElement('button'),img=document.createElement('canvas')
      img.width=230;img.height=143
      const ctx=img.getContext('2d')
      const w=o.turned?o.h:o.w,h=o.turned?o.w:o.h,z=Math.min(217/w,132/h)
      ctx.translate(115,72);ctx.scale(z,z);furniture(ctx,o.id,-w/2,-h/2,w,h)
      const cost=document.createElement('span')
      cost.textContent=money(o.value)
      btn.append(img,o.name,cost)
      if(o.stolen){btn.className='stolen';cost.textContent+=' ★'}
      btn.onpointerdown=e=>pick(e,o,true)
      btn.onclick=e=>{if(e.detail===0)place(o)}
      list.append(btn)
    }
    if(!stock.length)list.innerHTML='<div class="empty">Curb cleared. Time to roll!</div>'
  }
  val("hint",stock.length?stock.length+" finds · Tap or drag":"")
  const straps=2-g.goods.filter(o=>o.fixed).length
  val('strapcount',straps+' / 2 straps left')
  $('go').disabled=!g.goods.length
  val('selected',selection?selection.name+' '+money(selection.value):g.goods.length?'Select a piece in the truck':'Fill the truck')
  for(const k of ['strap','turn','leave'])show(k,!!selection)
  if(selection){
    val('strap',selection.fixed?'Unstrap':'Strap')
    $('strap').disabled=!selection.fixed&&!straps
  }
}
function place(o,p){
  if(!pack(g.goods,o,p)){
    notify('No room. Rotate or unload another piece.');sfx('hit');return
  }
  const stock=g.stock[g.leg],i=stock.indexOf(o)
  if(i!==-1)stock.splice(i,1)
  settle(g.goods);selection=o;refresh(i!==-1);sfx('load')
}
function pick(e,o,stock){
  if(drag||paused||mode!=='pack'||!o||e.button!==0)return
  drag={o,stock,startX:e.clientX,startY:e.clientY,id:e.pointerId,active:false}
  e.currentTarget.setPointerCapture(e.pointerId)
}
$('scene').onpointerdown=e=>{
  if(mode!=='pack'||paused)return
  const o=hit(e.clientX,e.clientY,g.goods)
  if(o)pick(e,o,false)
  else {selection=null;refresh()}
}
window.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY
  if(Math.hypot(dx,dy)>7)drag.active=true
  drag.p=coords(e.clientX,e.clientY)
})
window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)drag=null})
window.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {o,stock,active}=drag;drag=null
  const p=coords(e.clientX,e.clientY)
  if(!active){if(stock)place(o);else{selection=o;refresh()}return}
  if(p.x> -60&&p.x<420&&p.y> -260&&p.y<55)place(o,p)
  else if(!stock&&e.clientY>$('curb').getBoundingClientRect().top){selection=o;remove()}
})
click('strap',()=>{
  if(!selection)return
  selection.fixed=!selection.fixed;settle(g.goods);refresh();sfx('strap')
})
click('turn',()=>{
  if(!selection)return
  const o=selection,p={x:o.x+o.w/2,y:o.y+o.h/2}
  turn(o)
  if(!pack(g.goods,o,p,false)){turn(o);notify('No room to rotate here.');return}
  settle(g.goods);sfx('load');refresh()
})
function remove(){
  if(!selection)return
  const o=selection
  g.goods.splice(g.goods.indexOf(o),1)
  if(o.turned)turn(o)
  o.fixed=false;g.stock[g.leg].unshift(o);selection=null
  settle(g.goods);refresh(true);sfx('drop')
}
click('leave',remove)
click('go',()=>{
  if(!g.goods.length||paused)return
  selection=null;begin(g);modeTo('drive');fx('reset')
  sfx('start');updateDrive()
  notify('Hold Gas to go · Brake before hazards',2200)
})
function controls(k,id,down){
  if(mode!=='drive'||paused)return
  if(down&&k==='brake'&&g.speed>20&&!input.brake.size)sfx('brake')
  if(down)input[k].add(id);else input[k].delete(id)
  $(k).classList.toggle('down',input[k].size>0)
}
for(const k of ['gas','brake']){
  $(k).onpointerdown=e=>{e.preventDefault();$(k).setPointerCapture(e.pointerId);controls(k,e.pointerId,true)}
  $(k).onlostpointercapture=$(k).onpointerup=$(k).onpointercancel=e=>controls(k,e.pointerId,false)
  $(k).oncontextmenu=e=>e.preventDefault()
}
function horn(){
  if(mode!=='drive'||paused)return
  sfx('horn');honk(g)
}
$('horn').onpointerdown=e=>{e.preventDefault();horn()}
click('horn',e=>{if(!e.detail)horn()})
const keys={ArrowUp:'gas',ArrowRight:'gas',KeyW:'gas',KeyD:'gas',ArrowDown:'brake',ArrowLeft:'brake',KeyS:'brake',KeyA:'brake'}
window.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT')return
  if(!e.repeat)unlock()
  if(e.code==='Escape'){
    if(!paused)pause()
    else if($('resume')||$('okay'))dismiss()
    else if(mode==='home')home()
  }
  if(mode!=='drive'||paused)return
  if(keys[e.code]||e.code==='Space')e.preventDefault()
  if(!e.repeat&&keys[e.code])controls(keys[e.code],e.code,true)
  if(!e.repeat&&e.code==='Space')horn()
})
window.addEventListener('keyup',e=>{if(keys[e.code])controls(keys[e.code],e.code,false)})
window.addEventListener('blur',clear)
document.addEventListener('visibilitychange',()=>{clear();if(document.hidden&&mode==='drive')pause()})
window.addEventListener('resize',()=>{drag=null;layout(mode)})
function emit(name,o,damage){
  fx(name,o)
  if(name==='lost'){
    sfx('drop');send({type:'drop',id:o.id})
    notify((g.storrowed&&upcomingBridgeHit()?'Storrowed! ':'')+o.name+' fell out!');return
  }
  if(name==='hit'){
    const b=o.kind==='bridge',car=o.kind==='car'
    sfx(b?'bridge':'hit')
    const amount=damage+(b?250:car?75:0)
    notify((b?'STORROWED!':car?'Fender bender!':'Ouch!')+(amount?' −'+money(amount):' Straps held!'),2000)
  }else if(name==='clean'){
    sfx('pickup');notify(o.kind==='bridge'?'Made the exit! +$15':'Clean! +$15',800)
  }
}
function upcomingBridgeHit(){return g.route[g.leg].hazards.some(h=>h.kind==='bridge'&&g.dist-h.at<200&&h.hit)}
function updateDrive(){
  val('leg','TO '+(g.leg===2?'HOME':'STOP '+(g.leg+2)))
  val('street',streets[g.leg+1]);val('mph',String(Math.round(g.speed)))
  val('value',money(total(g.goods)))
  $('routebar').style.transform='scaleX('+clamp(g.dist/g.route[g.leg].length,0,1)+')'
  const h=upcoming(g)
  show('alert',!!h)
  if(h){
    const car=h.kind==='car',bridge=h.kind==='bridge'
    const safe=car?h.clear:g.speed<=h.limit+.49
    $('alert').classList.toggle('safe',safe)
    val('signal',({hole:'Pothole',hump:'Speed bump',car:'Double parked',bridge:'Low bridge!'})[h.kind])
    val('advice',car?h.clear?'Lane clear':'Honk to clear the lane':(bridge?'Exit at ':safe?'Stay at ':'Brake to ')+h.limit+' MPH or less')
    $('distance').style.transform='scaleX('+clamp((h.at-g.dist)/880,0,1)+')'
  }
}
function finish(){
  const result=score(g),record=!hasBest||result>best
  if(record){best=result;hasBest=true;save('best',best);save('played',1)}
  send({type:'finish',score:result})
  sfx('win')
  const line=(a,b)=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>'
  modal(g.storrowed?'Storrowed!':g.goods.length?'Home in Oak Square':'Empty truck!',`
    <div class="score">${money(result)}</div>
    <p>${record?'New personal best!':'Best haul · '+money(best)}</p>
    ${line(g.goods.length+' delivered · '+g.lost.length+' lost',money(total(g.goods)))}
    ${line(g.clean+' clean passes','+'+money(g.clean*15))}
    ${line('Speed bonus · '+g.elapsed.toFixed(1)+' s','+'+money(bonus(g)))}
    ${g.penalty?line('Truck repairs','−'+money(g.penalty)):''}
    <p id="match"></p>
    <button class="primary" id="again">${room?'Rematch':'Play again'}</button>
    <button class="plain" id="back">Main menu</button>`)
  resultText()
  click('again',()=>{if(room)readyUp('again');else start(Math.floor(Math.random()*2147483647))})
  click('back',home)
}
function resultText(){
  if(!$('match'))return
  const result=score(g)
  val('match',room?opponentScore==null?'Waiting for the other truck…':(result>opponentScore?'You won!':result===opponentScore?'It’s a tie.':'They won!')+' Rival · '+money(opponentScore):g.damaged?money(g.damaged)+' in damage already deducted.':'')
}
function send(msg){if(socket?.readyState===1)socket.send(JSON.stringify(msg))}
function disconnect(){
  const s=socket;socket=null;room='';count=0;seat=0;ready=false;opponent=opponentScore=null
  if(s)s.close();show('rival',false)
}
function lostLink(message){
  disconnect()
  if(mode==='home')lobby('',message)
  else if($('again')&&paused){val('match',message);val('again','Play solo');$('again').disabled=false}
  else notify(message+' Continuing solo.',3400)
}
function lobby(code='',message=''){
  modal('Two trucks',`<p>Race a friend for the highest haul. Lost cargo turns up on your rival’s next curb.</p>
  <button id="create" class="primary">Create room</button>
  <p>Or join with a five-character code</p>
  <div class="row"><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="CODE" aria-label="Room code"><button id="join">Join</button></div>
  <p id="status" role="status"></p>
  <button id="back" class="plain">Back</button>`)
  val('status',message);$('code').value=code
  click('back',home)
  click('create',()=>connect(''))
  click('join',()=>{
    const id=$('code').value.trim().toUpperCase()
    if(!/^[A-Z0-9]{5}$/.test(id))return val('status','Enter the five-character room code.')
    connect(id)
  })
  $('code').onkeydown=e=>{if(e.key==='Enter')$('join').click()}
}
function readyUp(id){
  ready=true;send({type:'ready'});$(id).disabled=true;val(id,'Waiting for friend…')
}
function waiting(){
  modal('Room '+room,`<p id="count"></p>
  <button id="copy">Copy invite link</button>
  <p id="feedback"></p>
  <button id="ready" class="primary">Ready up</button>
  <button id="back" class="plain">Leave room</button>`)
  click('copy',async()=>{
    const link=location.origin+'/?room='+room
    try{await navigator.clipboard.writeText(link);val('feedback','Invite copied!')}
    catch{val('feedback','Share code '+room+' with a friend.')}
  })
  click('ready',()=>readyUp('ready'));click('back',home)
}
function connect(code){
  disconnect();val('status','Connecting…')
  $('join').disabled=$('create').disabled=true
  const s=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
  s.onopen=()=>{if(socket===s)send(code?{type:'join',code}:{type:'create'})}
  s.onclose=()=>{if(socket===s)lostLink('Room disconnected.')}
  s.onmessage=e=>{
    if(socket!==s)return
    const m=JSON.parse(e.data)
    switch(m.type){
      case 'room':
        seat=m.seat;count=m.count
        if(!room){room=m.code;waiting()}
        val('count',count===1?'Share the code or send an invite link.':'Both trucks are here!')
        break
      case 'ready':
        if(mode==='home'&&count===2&&!ready)val('count','Your friend is ready!')
        break
      case 'start':start(m.seed);break
      case 'state':opponent=m;break
      case 'drop':{
        const item=create(m.id,true)
        if(mode==='pack'){g.stock[g.leg].unshift(item);refresh(true);notify('Rival dropped a '+item.name+'! Check the curb.')}
        else if(g.leg<2){pending.push(item);notify('Rival’s '+item.name+' at the next stop!')}
        break
      }
      case 'finish':opponentScore=m.score;if(paused)resultText();break
      case 'left':lostLink('Your friend left.');break
      case 'error':lostLink(m.message);break
    }
  }
}
function sync(time){
  if(!room||mode==='home'||time-lastSent<200)return
  lastSent=time
  const other=opponentScore!=null?'Home · '+money(opponentScore):opponent?'Leg '+(opponent.leg+1)+' · '+Math.round(opponent.progress*100)+'% · '+money(opponent.value):'Loading…'
  val('rival','Rival · '+other)
  send({type:'state',leg:g.leg,progress:clamp(g.dist/g.route[g.leg].length,0,1),value:total(g.goods),speed:g.speed})
}
let then=performance.now(),lastDraw=0,seconds=0
function frame(time){
  const dt=Math.min(.15,(time-then)/1000);then=time
  if(!paused){
    seconds+=dt
    if(mode==='drive'){
      offset+=dt
      while(offset>=1/60){
        offset-=1/60
        if(step(g,input.gas.size,input.brake.size,emit)){
          offset=0
          if(g.leg<2){g.leg++;stop()}else finish()
          break
        }
      }
      if(mode==='drive'&&!paused)updateDrive()
    }
    sync(performance.now())
  }
  motor(g.speed,!!input.gas.size,mode==='drive'&&!paused)
  if(mode==='drive'||drag||time-lastDraw>40){
    draw(mode,g,selection,drag,seconds,seat);lastDraw=time
  }
  requestAnimationFrame(frame)
}
updateSound();modeTo('home')
const invite=new URLSearchParams(location.search).get('room')
if(invite&&/^[A-Z0-9]{5}$/i.test(invite))lobby(invite.toUpperCase())
requestAnimationFrame(frame)
