import {courses,makeHole} from './courses.js'
import {pros} from './golfer.js'
import {origin,dist,heading,clamp,clubs,names,maxDistance,modes,slope,sample,puttPace} from './physics.js'
import {plan,startRound,nextTurn,weather,isCup,standings,defaults,score,result,diff} from './round.js'
import {createMix,mixDefaults} from './audio.js'
import bank from './samples.js'
import * as view from './view.js'
import * as ui from './ui.js'
import {$,panel,btn,icon,row,stats,length,lieTitle,number} from './ui.js'

const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('pg.1.'+key))??fallback}catch{return fallback}}
const write=(key,val)=>{try{localStorage.setItem('pg.1.'+key,JSON.stringify(val))}catch{}}
const prefs={...defaults,...mixDefaults,follow:0,...read('prefs',{})}
let career=read('career',{rounds:0,holes:0,birdies:0,aces:0,eagles:0,longest:0,history:[]})
let saved=read('round',null),r,h,g,sel=0,range=[],target=300,modal='',busy=false,toastTimer,changing=false
const audio=createMix(bank,prefs)
const unlock=audio.unlock
document.addEventListener('visibilitychange',()=>audio.visibility(document.hidden))
function changeView(){
  prefs.follow=(prefs.follow+1)%ui.views.length
  g.follow=prefs.follow
  write('prefs',prefs)
  $('cameraLabel').textContent=ui.views[g.follow]
}
function targetPower(s,point){
  const n=s.club===13?puttPace(h,s.from,point,s.firm):dist(s.from,point)
  return clamp(n/maxDistance(s),.015,1)
}
function toast(t,d=2200){
  clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,d)
}
const inRange=()=>h.ci===-1
const player=()=>r.players[r.who]
function save(){
  if(inRange())return
  saved=r.index<r.order.length?JSON.parse(JSON.stringify(r)):null
  write('round',saved);write('career',career)
}
function hide(){
  modal='';ui.close();audio.menu(false)
  if(g?.mode==='home')ui.hub(prefs,saved)
}
function stage(ci,hi){
  h=makeHole(ci,hi)
  view.loadHole(h,courses[ci]||null)
}
function initGame(s,mode='address'){
  audio.course(mode==='home'?null:h.style)
  g={s,mode,follow:prefs.follow,phase:'ready',pose:0,shot:null,time:0}
  g.preview=view.resetView(s)
}
function home(){
  hide();$('toast').hidden=true
  const p=prefs.roster[0];stage(prefs.course,prefs.start)
  const s=plan(startRound(prefs,'round'),h,prefs)
  initGame(s,'home');ui.hub(prefs,saved);$('loading').hidden=true
}
function start(type){
  if(saved&&type!=='range'&&type!=='resume'&&modal!=='replace'){
    modal='replace'
    panel('Start a new round?','<p>Your saved round will be replaced. Career records from finished holes will stay.</p>'+btn(type==='round'?'play':type,'Start new round','primary')+btn('resume','Resume saved round','line'));return
  }
  hide()
  r=type==='resume'?JSON.parse(JSON.stringify(saved)):startRound(prefs,type)
  if(type==='range'){range=[];target=300}
  $('home').hidden=true;$('hud').hidden=false
  loadTurn()
}
function loadTurn(){
  stage(...r.order[r.index]);save()
  address()
  if(r.players.length>1)toast('P'+(r.who+1)+' · '+g.s.pro.name+' to play')
  else if(isCup(r))toast(ui.courseName(h)+' · Hole '+(h.hi+1)+' · '+(r.index+1)+' of '+r.order.length,2100)
}
function address(preserve){
  const pin=inRange()?h.targets.find(a=>a.d===target):h.pin
  const s=preserve?{...preserve,miss:0}:plan(r,h,prefs,pin)
  s.target=pin
  initGame(s);hud()
}
function refresh(redraw=false){
  g.preview=view.resetView(g.s)
  if(redraw)hud();else updateAim()
  if(modal==='shape')ui.estimate(g.preview)
}
function updateAim(){
  const {s,preview}=g,pin=s.target
  const wind=s.wind,mph=Math.hypot(wind.x,wind.d)
  const angle=Math.atan2(wind.x,wind.d)-s.aim
  const n=dist(s.from,pin),dh=(h.height(pin.x,pin.d)-h.height(s.from.x,s.from.d))*3
  const short=s.club===13&&Math.abs(dh)<1
  const direction=Math.abs(dh)<(short?1/24:.5)?'Level':(dh>0?'↑ ':'↓ ')+(short?Math.round(Math.abs(dh)*12)+' in':Math.abs(dh).toFixed(n<20?1:0)+' ft')
  $('wind').innerHTML='<span style="transform:rotate('+angle+'rad)">'+icon('wind')+'</span><b>'+Math.round(mph)+'<small>mph</small></b>'
  $('distance').innerHTML=length(n)+' &nbsp;·&nbsp; '+direction+' &nbsp;·&nbsp; '+lieTitle(s.lie)
  const a=Math.atan2(Math.sin(s.aim-heading(s.from,pin)),Math.cos(s.aim-heading(s.from,pin)))*180/Math.PI
  $('angle').textContent=Math.abs(a)<.05?'Pin':(a<0?'L ':'R ')+Math.abs(a).toFixed(1)+'°'
  $('power').value=Math.round(s.power*1000)
  $('power').style.setProperty('--val',s.power*100+'%')
  $('pow').textContent=Math.round(s.power*100)+'%'
  $('carry').textContent=(s.club===13?'Pace ':'Carry ')+length(s.club===13?maxDistance(s)*s.power:preview.carry)
  $('shapelabel').textContent=s.club===13?'Putt':s.shape?ui.curve(s):s.spin?ui.spinText(s):s.mode
}
const cams=['address','scout','over','pin']
function hud(){
  const {s}=g,p=player(),isRange=inRange()
  $('hud').className='';$('flight').innerHTML='';$('mapbox').classList.remove('big')
  $('score').innerHTML=btn('card','<strong>'+(isRange?icon('range'):number(h.hi+1))+'</strong><div><b>'+(isRange?'Range · '+range.length+(range.length===1?' ball':' balls'):'Par '+h.par+'  ·  Shot '+(r.strokes+1)+'  ·  '+diff(score(p,r)))+'</b><small id="distance"></small></div>','scorebtn')
  $('pause').innerHTML=icon('pause');$('cam').innerHTML=icon('cam');$('card').innerHTML=icon(isRange?'stat':'card')
  $('aim').innerHTML=btn('minus',icon('prev'),'','Aim left')+btn('center','<b id="angle"></b>','','Aim at pin')+btn('plus',icon('next'),'','Aim right')
  $('shot').innerHTML=`<div class="box">
    <div class="selectors">${btn('bag','<strong>'+clubs[s.club]+'</strong><span>'+Math.round(maxDistance(s)*(s.club===13?3:1))+(s.club===13?' ft':' yd')+'</span>'+icon('down'))}
    ${btn('shape',icon('tune')+'<div><small>Shape</small><b id="shapelabel"></b></div>')}
    ${isRange?btn('target','<div><small>Target</small><b>'+target+' yd</b></div>'+icon('down')):''}</div>
    <div class="powerbar"><div><b id="pow"></b><small id="carry"></small></div>
    <input type="range" min="15" max="1000" step="1" id="power" aria-label="Power"></div></div>
    ${btn('hit',(s.club===13?'Putt':'Swing')+icon('arrow'),'primary hit')}`
  updateAim()
}
function aim(step){
  g.s.aim+=step;refresh()
}
function chooseClub(i){
  const s=g.s
  s.club=clamp(i,0,13);s.mode=s.club===13?'Putt':'Full'
  if(s.club===13){s.puttMax=s.puttMax||20;s.spin=0;s.shape=0}
  s.power=targetPower(s,s.target);refresh(true)
}
function cycleCam(){
  g.mode=cams[(cams.indexOf(g.mode)+1)%cams.length]
  toast(['Address','Landing area','Hole view','From the pin'][cams.indexOf(g.mode)],1000)
}
function meter(power){
  const s=g.s
  g.phase=power?'power':'contact';g.elapsed=0;g.needle=0
  g.period=(power?1.45:1.37)*s.pro.tempo
  g.zone=(s.club===13?s.pro.putting:s.pro.accuracy)*.0011
  $('hud').className='timing'
  $('shot').innerHTML='<div class="meter"><div><small>'+(power?'Stop at the marker':'Strike in the center')+'</small><b id="reading"></b></div><div class="track '+(power?'charge':'')+'"><span style="left:'+(power?clamp(s.power/1.06-.015,0,.97):.5-g.zone)*100+'%;width:'+(power?3:g.zone*200)+'%"></span><i id="needle"></i></div></div>'+btn('hit',power?'Lock':'Strike','primary hit')
}
function hit(){
  if(g.phase==='flight'){g.time=g.shot.duration;audio.skip(g);return}
  if(g.phase==='ready'){
    g.mode='address'
    if(prefs.swing!==2){meter(prefs.swing===1);return}
  }else if(g.phase==='power'){
    g.s.power=clamp(g.needle*1.06,.015,1.06)
    meter(false);return
  }else if(g.phase!=='contact')return
  const err=g.phase==='contact'?g.needle-.5:0
  g.s.miss=prefs.swing===2?0:Math.sign(err)*Math.max(0,Math.abs(err)-g.zone)/(.5-g.zone)
  g.shot=view.compute(g.s);launch(false)
}
function launch(replay){
  g.phase='swing';g.pose=0;g.elapsed=0;g.time=0;g.replay=replay;g.mode='address'
  audio.begin(g.s);g.swish=false
  $('hud').className='flying';$('mapbox').classList.remove('big')
  $('flight').innerHTML='<div class="live">'+(replay?'Replay':Math.abs(g.s.miss)<.01?'Pure strike':g.s.miss<0?'Pulled left':'Pushed right')+'</div>'
}
function takeOff(){
  g.phase='flight'
  audio.strike(g.s)
  $('flight').innerHTML='<div id="live" class="live"></div>'+btn('view',icon('cam')+'<span id="cameraLabel">'+ui.views[g.follow]+'</span>','skip viewSwap','Change shot camera')+btn('skip','Skip '+icon('next'),'skip')
}
function finish(){
  const {s,shot}=g
  g.phase='finish';g.time=shot.duration
  audio.finish(g,h,r.strokes+1)
  if(!g.replay){
    if(inRange())range.push({club:clubs[s.club],carry:shot.carry,total:shot.total,spin:shot.spin,off:dist(shot.end,s.target)})
    else{
      const p=player()
      r.strokes+=shot.hazard?2:1
      if(s.club===13)p.putts++
      if(shot.hazard)p.penalties++
      if(!shot.hazard&&s.club===0&&s.lie==='tee'&&r.players.length===1)career.longest=Math.max(career.longest,shot.total)
      r.previous={...s.from};r.from=shot.hazard?shot.drop:shot.end
      if(shot.cup||r.strokes>=h.par+5){
        g.completed=true;r.strokes=Math.min(h.par+5,r.strokes);g.strokes=r.strokes
        p.scores.push(r.strokes)
        if(r.players.length===1){
          career.holes++;if(r.strokes===1)career.aces++
          if(r.strokes===h.par-1)career.birdies++
          if(r.strokes<=h.par-2)career.eagles++
        }
        nextTurn(r)
        if(r.index===r.order.length){
          if(r.players.length===1){
            career.rounds++
            career.history.unshift({name:isCup(r)?'Major circuit':ui.courseName(h),score:score(p,r),holes:p.scores.length,player:s.pro.name})
            career.history=career.history.slice(0,24)
          }
        }
      }
      save()
    }
  }
  showResult()
}
function showResult(){
  if(inRange())$('score').querySelector('b').textContent='Range · '+range.length+(range.length===1?' ball':' balls')
  const {s,shot}=g,off=dist(shot.end,s.target)
  const title=inRange()?(off<=12?'Target hit!':length(off)+' off target'):g.completed?(shot.cup?result(g.strokes,h.par):'Stroke limit'):shot.hazard?lieTitle(shot.hazard)+' · +1 penalty':(shot.hitTree?'Tree · ':'')+lieTitle(shot.lie)
  const action=inRange()?'Next ball':g.completed?(r.index===r.order.length?'Results':r.who?'Next player':'Next hole'):'Continue'
  const detail=inRange()?stats(['Carry',length(shot.carry)],['Total',length(shot.total)],['Speed',Math.round(shot.speed)+' mph'],['Apex',length(shot.apex)],['Spin',shot.spin+' rpm']):g.completed?stats(['Strokes',g.strokes],['Hole '+number(h.hi+1),'Par '+h.par],['Score',diff(g.strokes-h.par)]):stats(['Carry',length(shot.carry)],['Total',length(shot.total)],['To pin',length(dist(r.from,h.pin))])
  $('hud').className='result'
  $('flight').innerHTML='<div class="report"><h3>'+title+'</h3>'+detail+'<div class="duo">'+btn('replay',icon('replay')+'Replay')+btn('next',action+icon('arrow'),'primary')+'</div></div>'
}
function proceed(){
  if(g.completed){
    if(r.index===r.order.length){
      const board=standings(r),place=board.findIndex(x=>x.user)+1
      const name=isCup(r)?(place===1?'Circuit champion':'Finished #'+place):r.players.length>1?(board[0].score===board[1].score?'Match tied':board[0].name+' wins'):'Round complete · '+diff(board[0].score)
      modal='end';panel(name,btn('home','Back to clubhouse','primary')+ui.scorecard(r,true),false,null)
    }else loadTurn()
  }else address(inRange()?g.s:null)
}
function openMenu(which){
  modal=which;audio.menu(which)
  if(which==='pause'){
    const s=g.s
    panel(inRange()?'Range session':'Paused','<h3>'+ui.courseName(h)+'</h3><p>'+s.pro.name+' · '+(s.left?'Left':'Right')+' handed · '+(inRange()?range.length+(range.length===1?' ball':' balls'):'Hole '+(h.hi+1)+' · '+h.name)+'</p>'+
      btn('close','Resume','primary')+
      row('card',inRange()?'stat':'card','Session',inRange()?'Shot history':'Scorecard')+
      row('settings','gear','Game','Preferences')+row('help','help','Controls','How to play')+
      (!inRange()&&r.previous&&r.strokes<h.par+4?btn('relief','Replay from previous lie · +1 penalty','line'):'')+
      btn('home',inRange()?'Leave range':'Save & return to clubhouse','line'))
  }else if(which==='shape'){ui.shape(g.s);ui.estimate(g.preview)}
  else if(which==='players')ui.roster(prefs,sel)
  else if(which==='courses')ui.catalog(prefs)
  else if(which==='round')ui.setup(prefs)
  else if(which==='tour')ui.tour(prefs)
  else if(which==='stats')ui.career(career)
  else if(which==='bag')ui.bag(g.s)
  else if(which==='target')panel('Select a target','<p>Choose a distance to set your aim, club and power.</p><div class="bag">'+h.targets.map(a=>btn('distance:'+a.d,a.d+' yd',target===a.d?'on':'')).join('')+'</div>')
  else if(which==='mixer')ui.mixer(prefs)
  else if(which==='settings')ui.settings(prefs,g.mode!=='home')
  else if(which==='help')ui.guide()
  else if(which==='card')panel(inRange()?'Launch monitor':'Scorecard',inRange()?ui.rangeStats(range):ui.scorecard(r))
  else if(which==='weather')panel('Conditions',ui.conditions(prefs)+btn('close','Done','primary'))
}
function action(id){
  if(!id||busy)return
  unlock()
  const [a,key]=id.split(':'),v=+key,s=g.s
  if(a==='view'&&g.phase==='flight'){changeView();return}
  if(a==='listen'){audio.preview(key);return}
  if(a==='close'){
    if(modal==='end')home()
    else if(g.mode==='home')home()
    else hide()
    return
  }
  if(['round','players','courses','tour','help','stats','settings','mixer','weather','pause','card','shape','bag','target'].includes(a)){if(a==='players')sel=0;openMenu(a);return}
  if(['hand','add','remove','pro','tab','start','count','course','wind','turf','sound','assist','rate','follow','swing','quality','apply'].includes(a)){
    const list=prefs.roster
    if(a==='hand')list[sel].left=!!v
    if(a==='pro')list[sel]={idx:v,left:pros[v].left}
    if(a==='add'){let idx=pros.findIndex((p,i)=>!list.some(q=>q.idx===i));list.push({idx,left:pros[idx].left});sel=list.length-1}
    if(a==='remove'){list.splice(sel,1);sel=Math.max(0,sel-1)}
    if(a==='tab')sel=v
    if(a==='start')prefs.start=v
    if(a==='count')prefs.count=[1,3,6,9,18][v]
    if(a==='course'){prefs.course=v;prefs.start=0}
    if(['wind','turf','rate','quality','swing','follow'].includes(a))prefs[a]=v
    if(['sound','assist'].includes(a))prefs[a]=!!v
    if(a==='follow')g.follow=v
    if(a==='sound'){if(v)unlock();audio.sync()}
    if(a==='quality')view.resize(v)
    write('prefs',prefs)
    if(a==='apply'||a==='course'){home();return}
    if(g.mode!=='home'){
      s.wind=weather(r,h,prefs);s.firm=[1.24,1,.79][prefs.turf];s.assist=prefs.assist
      if(a==='turf'&&s.club===13)s.power=targetPower(s,s.target)
      if(g.phase==='ready')refresh(true)
    }
    openMenu(modal);return
  }
  if(['play','cup','sprint','resume','range'].includes(a)){start(a==='play'?'round':a);return}
  if(a==='relief'&&r.previous){
    r.from=r.previous;r.previous=null;r.strokes++;player().penalties++
    save();hide();address();toast('Stroke and distance · +1');return
  }
  if(a==='home'){home();return}
  if(a==='next'){proceed();return}
  if(a==='replay'){launch(true);return}
  if(a==='skip'||a==='hit'){hit();return}
  if(g.phase!=='ready')return
  if(a==='club'){chooseClub(v);hide()}
  if(a==='mode'){s.mode=modes(s.club)[v];refresh(true);openMenu('shape')}
  if(a==='puttMax'){s.puttMax=[10/3,10,20,40][v];refresh(true);openMenu('shape')}
  if(a==='reset'){hide();address()}
  if(a==='distance'){target=v;hide();address()}
  if(a==='cam')cycleCam()
  if(a==='minus'||a==='plus')aim((a==='minus'?-1:1)*(s.club===13?.005:.008))
  if(a==='center'){s.aim=heading(s.from,s.target);refresh()}
  if(a==='map'){
    $('mapbox').classList.toggle('big')
    if($('mapbox').classList.contains('big'))toast('Tap the map to aim',1500)
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='mapbox'&&b.classList.contains('big')&&e.detail){
    const rect=$('map').getBoundingClientRect()
    const point=view.mapAim(e.clientX-rect.left,e.clientY-rect.top)
    g.s.aim=heading(g.s.from,point)
    g.s.power=targetPower(g.s,point);refresh()
  }
  action(b.dataset.do)
})
document.addEventListener('input',e=>{
  const id=e.target.id,n=+e.target.value
  if(Object.prototype.hasOwnProperty.call(mixDefaults,id)){
    prefs[id]=n;write('prefs',prefs)
    $(id+'Value').textContent=n+'%'
    e.target.style.setProperty('--val',n+'%')
    audio.sync()
    return
  }
  if(id==='power')g.s.power=n/1000
  if(id==='curve'){g.s.shape=n/100;$('curvelabel').textContent=ui.curve(g.s)}
  if(id==='spin'){g.s.spin=n/100;$('spinlabel').textContent=ui.spinText(g.s)}
  refresh()
})
let drag=null,held=null
document.addEventListener('pointerdown',e=>{
  padFocus?.classList.remove('pad');padFocus=null
  unlock();if(modal||g.mode==='home'||g.phase!=='ready')return
  const act=e.target.closest('button')?.dataset.do
  if(act==='minus'||act==='plus')held={value:act==='minus'?-1:1,start:performance.now()}
  if(e.target.id==='field')drag={x:e.clientX,a:g.s.aim,id:e.pointerId}
})
document.addEventListener('pointermove',e=>{
  if(drag&&drag.id===e.pointerId&&!modal&&g.phase==='ready'){
    g.s.aim=drag.a+(e.clientX-drag.x)/innerWidth*(g.s.club===13?.7:1.5);refresh()
  }
})
for(let name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{held=drag=null})
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
document.addEventListener('contextmenu',e=>e.preventDefault())
function focusMove(n){
  const controls=[...document.querySelectorAll((modal?'#modal':g.mode==='home'?'#home':g.phase==='finish'?'#flight':'#hud')+' :is(button,input)')].filter(b=>b.offsetWidth&&b.offsetHeight)
  if(!controls.length)return
  let i=controls.indexOf(document.activeElement)
  padFocus?.classList.remove('pad')
  padFocus=controls[(i<0?(n<0?controls.length-1:0):(i+n+controls.length)%controls.length)]
  padFocus.classList.add('pad');padFocus.focus()
}
function activate(){
  if(modal||g.mode==='home'){
    const ctrl=document.activeElement
    if(ctrl.tagName==='BUTTON'&&ctrl.offsetWidth)action(ctrl.dataset.do)
    else if(!modal)action('play')
    else focusMove(1)
  }else if(g.phase==='finish')action(document.activeElement?.dataset?.do==='replay'?'replay':'next')
  else action('hit')
}
function escape(){
  if(modal)action(modal==='mixer'?'settings':'close')
  else if(g.mode!=='home'&&g.phase==='ready')action('pause')
  else if(['contact','power'].includes(g.phase))address(g.s)
}
let keys=new Set()
document.addEventListener('keydown',e=>{
  if(!g)return
  const k=e.key.toLowerCase()
  if(k==='escape'){escape();return}
  if(k==='enter'||k===' '){
    if(k==='enter'&&document.activeElement.tagName==='BUTTON')return
    e.preventDefault();if(!e.repeat)activate();return
  }
  if(modal||g.mode==='home'){
    if(k.startsWith('arrow')&&document.activeElement.tagName!=='INPUT'){e.preventDefault();focusMove(k==='arrowright'||k==='arrowdown'?1:-1)}
    return
  }
  if(g.phase==='flight'&&k==='c'&&!e.repeat){changeView();return}
  if(g.phase!=='ready')return
  if(k.startsWith('arrow')){e.preventDefault();keys.add(k)}
  if(k==='e'||k==='q')chooseClub(g.s.club+(k==='e'?1:-1))
  if(!e.repeat&&['c','m','x','b'].includes(k))action({c:'cam',m:'map',x:'shape',b:'bag'}[k])
})
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
window.addEventListener('blur',()=>keys.clear())
let previous=[],padFocus=null
function inputs(dt){
  const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)
  const down=i=>pad?.buttons[i]?.pressed,pressed=i=>down(i)&&!previous[i]
  const inMenu=modal||g.mode==='home'
  if(pad){
    if(pressed(1)||pressed(9))escape()
    else if(pressed(0)){
      if(!inMenu&&g.phase==='ready'&&document.activeElement.tagName==='BUTTON'&&document.activeElement===padFocus&&padFocus.offsetWidth){action(document.activeElement.dataset.do);document.activeElement.blur()}
      else activate()
    }else if(pressed(12)||pressed(13))focusMove(pressed(12)?-1:1)
    else if(pressed(14)||pressed(15)){
      const elem=document.activeElement,n=pressed(14)?-1:1
      if(elem.tagName==='INPUT'){elem.valueAsNumber+=n*Number(elem.step)*(elem.id==='power'?10:1);elem.dispatchEvent(new Event('input',{bubbles:true}))}
      else focusMove(n)
    }else if(!inMenu&&g.phase==='flight'&&pressed(3)){
      changeView()
    }else if(!inMenu&&g.phase==='ready'){
      if(pressed(2))action('shape')
      if(pressed(3))action('cam')
      if(pressed(4)||pressed(5))chooseClub(g.s.club+(pressed(4)?-1:1))
    }
    previous=pad.buttons.map(x=>x.pressed)
  }
  if(modal||g.mode==='home'||g.phase!=='ready')return
  const analog=x=>Math.abs(x)>.15?Math.sign(x)*x*x:0
  const x=analog(pad?.axes[0]||0)+keys.has('arrowright')-keys.has('arrowleft')+(held&&performance.now()-held.start>260?held.value:0)
  const y=-analog(pad?.axes[1]||0)+keys.has('arrowup')-keys.has('arrowdown')
  if(x||y){
    g.s.power=clamp(g.s.power+y*dt*.42,.015,1)
    aim(x*dt*(g.s.club===13?.28:.43))
  }
}
let prev=performance.now(),clock=0
function frame(now){
  const dt=clamp((now-prev)/1000,0,.095);prev=now;clock+=dt
  inputs(dt)
  if(!modal&&!document.hidden){
    if(g.phase==='contact'||g.phase==='power'){
      g.elapsed+=dt
      const f=(g.elapsed/g.period)%2
      g.needle=1-Math.abs(f-1)
      $('needle').style.left=g.needle*100+'%'
      $('reading').textContent=g.phase==='power'?Math.round(g.needle*106)+'%':Math.abs(g.needle-.5)<g.zone?'Center':g.needle<.5?'Left':'Right'
    }
    if(g.phase==='swing'){
      const cycle=(g.s.club===13?.82:1.36)*g.s.pro.tempo
      g.elapsed+=dt;g.pose=g.elapsed/cycle
      const timeToHit=cycle*.65-g.elapsed
      if(!g.swish&&timeToHit<=.30){g.swish=true;audio.swing(g.s,timeToHit)}
      if(g.pose>=.65)takeOff()
    }else if(g.phase==='flight'){
      // Compress the long tail of a fast green in live play. Keep real time for replays.
      let pace=g.replay?1:[1,1.6,2.5][prefs.rate]
      if(!g.replay&&g.shot.rollStart!=null&&g.time>=g.shot.rollStart&&g.time<g.shot.duration){
        const pos=sample(g.shot.path,g.time)
        if(h.lie(pos.x,pos.d)==='green')pace*=1.88
      }
      g.time+=dt*pace
      const p=sample(g.shot.path,g.time)
      audio.travel(g,p,h)
      $('live').textContent=(g.replay?'Replay  ·  ':'')+length(dist(g.s.from,p))
      if(g.time>g.shot.duration+.32)finish()
    }
    view.draw(g,clock,dt)
  }
  requestAnimationFrame(frame)
}
window.addEventListener('resize',()=>view.resize(prefs.quality))
view.resize(prefs.quality)
home()
requestAnimationFrame(frame)
