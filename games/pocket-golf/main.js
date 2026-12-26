import {defaultBallSize} from './ball-size.js'
import {courses,makeHole} from './courses.js'
import {pros} from './golfer.js'
import {dist,heading,clamp,clubs,maxDistance,modes,sample,slope} from './physics.js'
import {powerSweep,contactSweep,contactWindow,strikeReport,stockDistance,migrateSettings} from './swing.js'
import {plan,initialPower,putterScale,puttFeet,startRound,nextTurn,weather,isCup,standings,defaults,score,result,diff} from './round.js'
import {SwingStick,stickDefaults} from './stick.js'
import {controller,monitor,deadFill,beginStick,moveStick,stickResult} from './stick-ui.js'
import {createMix,mixDefaults} from './audio.js'
import bank from './samples.js'
import * as view from './view.js'
import * as ui from './ui.js'
import {$,panel,btn,icon,row,stats,length,lieTitle,number} from './ui.js'

const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('pg.1.'+key))??fallback}catch{return fallback}}
const write=(key,val)=>{try{localStorage.setItem('pg.1.'+key,JSON.stringify(val))}catch{}}
const prefs=migrateSettings({...defaults,...mixDefaults,...stickDefaults,follow:0,tracker:0,ballSize:defaultBallSize},read('prefs',{}))
write('prefs',prefs)
let career=read('career',{rounds:0,holes:0,birdies:0,aces:0,eagles:0,longest:0,history:[]})
let saved=read('round',null),r,h,g,sel=0,range=[],target=300,modal='',busy=false,toastTimer,changing=false
const motion=new SwingStick()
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
  const n=dist(s.from,point)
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
  motion.reset()
  g={s,mode,follow:prefs.follow,tracker:prefs.tracker,ballSize:prefs.ballSize,phase:'ready',pose:0,shot:null,time:0}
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
  const s=preserve?{...preserve,miss:0,pathError:0}:plan(r,h,prefs,pin)
  s.target=pin
  initGame(s);hud()
}
function refresh(redraw=false){
  g.preview=view.resetView(g.s)
  if(redraw)hud();else updateAim()
  if(modal==='shape')ui.estimate(g.s,g.preview)
}
function updateAim(){
  const {s,preview}=g,pin=s.target
  const wind=s.wind,mph=Math.hypot(wind.x,wind.d)
  const angle=Math.atan2(wind.x,wind.d)-s.aim
  const n=dist(s.from,pin),dh=(h.height(pin.x,pin.d)-h.height(s.from.x,s.from.d))*3
  const short=s.club===13&&Math.abs(dh)<1
  const direction=Math.abs(dh)<(short?1/240:.5)?'Level':(dh>0?'↑ ':'↓ ')+(short?(Math.abs(dh)*12).toFixed(1)+' in':Math.abs(dh).toFixed(n<20?1:0)+' ft')
  if(s.club===13&&!inRange()){
    // Report cross-slope, never a solved aiming offset. Sample the line to
    // the cup so that rotating the camera doesn't change the read.
    const a=heading(s.from,pin)
    let cross=0
    for(const u of [.25,.5,.75]){
      const g=slope(h,s.from.x+(pin.x-s.from.x)*u,s.from.d+(pin.d-s.from.d)*u)
      cross+=g.x*Math.cos(a)-g.d*Math.sin(a)
    }
    cross*=100/3
    const level=Math.abs(cross)<.05
    const grade=(level?'–':cross>0?'←':'→')+' '+Math.abs(cross).toFixed(1)+'%'
    const turf=['Soft','Normal','Firm'][prefs.turf]
    $('wind').innerHTML='<b class="grade">'+grade+'<small>'+turf+'</small></b>'
    $('wind').setAttribute('aria-label','Cross slope '+grade+' · '+turf+' green')
  }else{
    $('wind').innerHTML='<span style="transform:rotate('+angle+'rad)">'+icon('wind')+'</span><b>'+Math.round(mph)+'<small>mph</small></b>'
    $('wind').setAttribute('aria-label','Wind and conditions')
  }
  $('distance').innerHTML=length(n)+' &nbsp;·&nbsp; '+direction+' &nbsp;·&nbsp; '+lieTitle(s.lie)
  const a=Math.atan2(Math.sin(s.aim-heading(s.from,pin)),Math.cos(s.aim-heading(s.from,pin)))*180/Math.PI
  $('angle').textContent=Math.abs(a)<.05?'Pin':(a<0?'L ':'R ')+Math.abs(a).toFixed(1)+'°'
  $('power').value=Math.round(s.power*1000)
  $('power').style.setProperty('--val',s.power*100+'%')
  $('pow').textContent=(prefs.swing===1?'Mark ':'')+Math.round(s.power*100)+'%'
  $('carry').textContent=(s.club===13?'Pace ':'Carry ')+ui.yardage(s,stockDistance(s))
  $('shapelabel').textContent=s.club===13?'Putt':s.shape?ui.curve(s):s.spin?ui.spinText(s):s.mode
}
const cams=['address','scout','over','pin']
function hud(){
  const {s}=g,p=player(),isRange=inRange()
  $('hud').className='';$('flight').innerHTML='';$('mapbox').classList.remove('big')
  $('score').innerHTML=btn('card','<strong>'+(isRange?icon('range'):number(h.hi+1))+'</strong><div><b>'+(isRange?'Range · '+range.length+(range.length===1?' ball':' balls'):'Par '+h.par+'  ·  Shot '+(r.strokes+1)+'  ·  '+diff(score(p,r)))+'</b><small id="distance"></small></div>','scorebtn')
  $('pause').innerHTML=icon('pause');$('pause').setAttribute('aria-label','Pause game');$('cam').innerHTML=icon('cam');$('card').innerHTML=icon(isRange?'stat':'card')
  $('aim').innerHTML=btn('minus',icon('prev'),'','Aim left')+btn('center','<b id="angle"></b>','','Aim at pin')+btn('plus',icon('next'),'','Aim right')
  $('shot').innerHTML=`<div class="box">
    <div class="selectors">${btn('bag','<strong>'+clubs[s.club]+'</strong><span>'+Math.round(maxDistance(s)*(s.club===13?3:1))+(s.club===13?' ft':' yd')+'</span>'+icon('down'))}
    ${btn('shape',icon('tune')+'<div><small>Shape</small><b id="shapelabel"></b></div>')}
    ${isRange?btn('target','<div><small>Target</small><b>'+target+' yd</b></div>'+icon('down')):''}</div>
    <div class="powerbar"><div><b id="pow"></b><small id="carry"></small></div>
    <input type="range" min="15" max="1000" step="1" id="power" aria-label="${prefs.swing===1?'Power reference':'Power'}" ></div></div>
    ${btn('hit',(prefs.swing===1?'<small>1 / 3</small>':'')+(s.club===13?'Putt':'Swing')+(prefs.swing===1?'':icon('arrow')),'primary hit')}`
  updateAim()
  padHint()
}
function aim(step){
  g.s.aim+=step;refresh()
}
function chooseClub(i){
  const s=g.s
  s.club=clamp(i,0,13);s.mode=s.club===13?'Putt':'Full'
  if(s.club===13){s.puttMax=s.puttMax||putterScale(dist(s.from,s.target));s.spin=0;s.shape=0}
  s.power=initialPower(s);refresh(true)
}
function cycleCam(){
  g.mode=cams[(cams.indexOf(g.mode)+1)%cams.length]
  toast(['Address','Landing area','Hole view','From the pin'][cams.indexOf(g.mode)],1000)
}
const timing=()=>g.phase==='power'||g.phase==='contact'
function resetSwing(message,centered=false){
  if(!timing()&&g.phase!=='stick')return
  motion.reset(centered)
  g.pose=0;g.s.pathError=0
  g.s.power=g.mark
  g.s.miss=0
  g.phase='ready'
  g.contact=null
  refresh(true)
  if(message)toast(message)
}
function meter(power,now){
  const s=g.s
  g.phase=power?'power':'contact';g.started=Math.max(now,performance.now())
  const max=s.club===13?1:1.06
  const {pure,center,solid}=contactWindow(s)
  const gate=t=>'<span style="left:'+((1-t/center)*50)+'%;width:'+t/center*100+'%"></span>'
  const ticks=[.25,.5,.75,1].map(n=>'<em style="left:'+n/max*100+'%"></em>').join('')
  const marks=power?'<div id="fill"></div>'+ticks+'<span class="mark" style="left:'+s.power/max*100+'%"></span>':gate(solid)+gate(pure)
  const legend=power?'<span>0</span><span class="ref">Mark '+ui.yardage(s,stockDistance(s))+'</span><span>'+(max>1?'106%':'100%')+'</span>':'<span>Late</span><span class="ref">Center</span><span>Early</span>'
  const body='<div class="meter"><div><small>'+(power?(s.club===13?'Pace':'Power'):'Contact')+'</small><b id="reading"></b></div>'+
    '<div class="track '+(power?'charge'+(max===1?' putting':''):'return')+'">'+marks+'<i id="needle"></i></div>'+
    '<div class="ticks">'+legend+'</div></div>'
  $('hud').className='timing'
  $('shot').innerHTML=body+btn('hit','<small>'+(power?'2 / 3':prefs.swing===1?'3 / 3':'2 / 2')+'</small>'+(power?'Lock':'Strike'),'primary hit')
  $('pause').innerHTML=icon('close')
  $('pause').setAttribute('aria-label','Cancel swing')
  drawMeter(now)
}
function drawMeter(now){
  const charging=g.phase==='power',s=g.s
  const step=(charging?powerSweep:contactSweep)(s,now-g.started)
  if(step.expired){resetSwing('Swing reset · No stroke');return}
  const x=step.progress*100+'%'
  $('needle').style.left=x
  if(charging){
    $('fill').style.width=x
    $('reading').className=step.power>1?'hot':''
    $('reading').textContent=Math.round(step.power*100)+'% · '+ui.yardage(s,maxDistance(s)*step.power)
  }else{
    $('reading').textContent=Math.round(s.power*100)+'% · '+ui.yardage(s,stockDistance(s))
    $('needle').classList.toggle('flush',!step.miss)
  }
}
function hit(now=performance.now()){
  if(g.phase==='flight'){g.time=g.shot.duration;audio.skip(g);return}
  if(g.phase==='ready'){
    g.mark=g.s.power;g.contact=null;g.meterDrawn=g.mode==='address';g.mode='address'
    $('toast').hidden=true
    held=drag=null;keys.clear();$('mapbox').classList.remove('big')
    if(prefs.swing!==2){meter(prefs.swing===1,now);return}
  }else if(g.phase==='power'){
    const step=powerSweep(g.s,now-g.started)
    if(step.expired||step.power<.015){resetSwing('Swing reset · No stroke');return}
    g.s.power=step.power
    meter(false,now);return
  }else if(g.phase==='contact'){
    const contact=contactSweep(g.s,now-g.started)
    if(contact.expired){resetSwing('Swing reset · No stroke');return}
    g.contact=contact
  }else return
  g.s.pathError=0
  g.s.miss=g.contact?.miss??0
  g.shot=view.compute(g.s);launch(false)
}
function swingPeriod(){return (g.s.club===13?.82:1.36)*g.s.pro.tempo}
function launch(replay){
  const analogue=!replay&&g.phase==='stick'
  g.phase='swing';g.pose=analogue?g.pose:0;g.elapsed=g.pose*swingPeriod()
  g.fromStick=analogue;g.time=0;g.replay=replay;g.mode='address'
  audio.begin(g.s);g.swish=false
  motion.reset()
  $('hud').className='flying';$('mapbox').classList.remove('big')
  $('flight').innerHTML='<div class="live">'+(replay?'Replay':g.contact?.quality||'Clean contact')+'</div>'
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
    if(inRange())range.push({club:clubs[s.club],carry:shot.carry,total:shot.total,spin:shot.spin,off:dist(shot.end,s.target),
      surface:h.hi?'Fairway':'Targets',turf:['Soft','Normal','Firm'][prefs.turf],run:runout(shot),power:Math.round(s.power*100)})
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
function runout(shot){
  return shot.land&&!shot.hazard?dist(sample(shot.path,shot.land),shot.end):0
}
function showResult(){
  if(inRange())$('score').querySelector('b').textContent='Range · '+range.length+(range.length===1?' ball':' balls')
  const {s,shot}=g,off=dist(shot.end,s.target)
  const title=inRange()?(off<=12?'Target hit!':length(off)+' off target'):g.completed?(shot.cup?result(g.strokes,h.par):'Stroke limit'):shot.hazard?lieTitle(shot.hazard)+' · +1 penalty':(shot.hitTree?'Tree · ':'')+lieTitle(shot.lie)
  const action=inRange()?'Next ball':g.completed?(r.index===r.order.length?'Results':r.who?'Next player':'Next hole'):'Continue'
  const detail=inRange()?stats(['Carry',length(shot.carry)],['Total',length(shot.total)],['Speed',Math.round(shot.speed)+' mph'],['Apex',length(shot.apex)],['Spin',shot.spin+' rpm']):g.completed?stats(['Strokes',g.strokes],['Hole '+number(h.hi+1),'Par '+h.par],['Score',diff(g.strokes-h.par)]):stats(s.club===13?['Pace',ui.yardage(s,stockDistance(s))]:['Carry',length(shot.carry)],['Total',length(shot.total)],['To pin',length(dist(r.from,h.pin))])
  const run=runout(shot)
  const delta=g.contact?strikeReport(g.contact):'One tap'
  const extra=run>.3?' · '+(run<10?run.toFixed(1):Math.round(run))+' yd '+(shot.total<shot.carry?'back':'run'):''
  const note='<p class="feedback">'+Math.round(s.power*100)+'% · '+delta+extra+'</p>'
  $('hud').className='result'
  $('flight').innerHTML='<div class="report"><h3>'+title+'</h3>'+note+detail+'<div class="duo">'+btn('replay',icon('replay')+'Replay')+btn('next',action+icon('arrow'),'primary')+'</div></div>'
  stickResult(g.contact,prefs.deadZone)
}
function proceed(){
  if(g.completed){
    if(r.index===r.order.length){
      const board=standings(r),place=board.findIndex(x=>x.user)+1
      const name=isCup(r)?(place===1?'Circuit champion':'Finished #'+place):r.players.length>1?(board[0].score===board[1].score?'Match tied':board[0].name+' wins'):'Round complete · '+diff(board[0].score)
      modal='end';panel(name,btn('home','Back to clubhouse','primary')+ui.scorecard(r,true),false,null)
    }else loadTurn()
  }else address(inRange()?{...g.s,power:g.mark}:null)
}
function openMenu(which){
  const focused=modal===which&&document.activeElement===padFocus?padFocus?.dataset.do:null
  motion.reset()
  modal=which;audio.menu(which)
  if(which==='pause'){
    const s=g.s
    panel(inRange()?'Range session':'Paused','<h3>'+ui.courseName(h)+'</h3><p>'+s.pro.name+' · '+(s.left?'Left':'Right')+' handed · '+(inRange()?range.length+(range.length===1?' ball':' balls'):'Hole '+(h.hi+1)+' · '+h.name)+'</p>'+
      btn('close','Resume','primary')+
      row('card',inRange()?'stat':'card','Session',inRange()?'Shot history':'Scorecard')+
      row('settings','gear','Game','Preferences')+row('help','help','Controls','How to play')+
      (!inRange()&&r.previous&&r.strokes<h.par+4?btn('relief','Replay from previous lie · +1 penalty','line'):'')+
      btn('home',inRange()?'Leave range':'Save & return to clubhouse','line'))
  }else if(which==='shape'){ui.shape(g.s);ui.estimate(g.s,g.preview)}
  else if(which==='players')ui.roster(prefs,sel)
  else if(which==='courses')ui.catalog(prefs)
  else if(which==='round')ui.setup(prefs)
  else if(which==='tour')ui.tour(prefs)
  else if(which==='stats')ui.career(career)
  else if(which==='bag')ui.bag(g.s)
  else if(which==='target')panel('Driving range',ui.options('Landing surface','lane',['Target greens','Fairway'],h.hi)+ui.options('Ground','turf',['Soft','Normal','Firm'],prefs.turf)+'<h4>Target distance</h4><div class="bag">'+h.targets.map(a=>btn('distance:'+a.d,a.d+' yd',target===a.d?'on':'')).join('')+'</div>')
  else if(which==='controller')controller(prefs)
  else if(which==='mixer')ui.mixer(prefs)
  else if(which==='settings')ui.settings(prefs,g.mode!=='home')
  else if(which==='help')ui.guide()
  else if(which==='card')panel(inRange()?'Launch monitor':'Scorecard',inRange()?ui.rangeStats(range):ui.scorecard(r))
  else if(which==='weather')panel('Conditions',ui.conditions(prefs)+btn('close','Done','primary'))
  if(focused){
    padFocus=document.querySelector('#modal [data-do="'+focused+'"]')
    if(padFocus){padFocus.classList.add('pad');padFocus.focus()}
  }
}
function action(id,now=performance.now()){
  if(!id||busy)return
  unlock()
  const [a,key]=id.split(':'),v=+key,s=g.s
  if(g.phase==='stick'){
    if(a==='pause')resetSwing()
    return
  }
  if(timing()&&!modal){
    if(a==='hit')hit(now)
    else if(a==='pause')resetSwing()
    return
  }
  if(a==='view'&&g.phase==='flight'){changeView();return}
  if(a==='listen'){audio.preview(key);return}
  if(a==='close'){
    if(modal==='end')home()
    else if(g.mode==='home')home()
    else hide()
    return
  }
  if(['round','players','courses','tour','help','stats','settings','controller','mixer','weather','pause','card','shape','bag','target'].includes(a)){if(a==='players')sel=0;openMenu(a);return}
  if(['hand','add','remove','pro','tab','start','count','course','wind','turf','sound','guide','rate','follow','swing','quality','tracker','ballSize','stick','tolerance','apply'].includes(a)){
    const list=prefs.roster
    if(a==='hand')list[sel].left=!!v
    if(a==='pro')list[sel]={idx:v,left:pros[v].left}
    if(a==='add'){let idx=pros.findIndex((p,i)=>!list.some(q=>q.idx===i));list.push({idx,left:pros[idx].left});sel=list.length-1}
    if(a==='remove'){list.splice(sel,1);sel=Math.max(0,sel-1)}
    if(a==='tab')sel=v
    if(a==='start')prefs.start=v
    if(a==='count')prefs.count=[1,3,6,9,18][v]
    if(a==='course'){prefs.course=v;prefs.start=0}
    if(['wind','turf','rate','quality','swing','follow','guide','tracker','ballSize','tolerance'].includes(a))prefs[a]=v
    if(a==='sound'||a==='stick')prefs[a]=!!v
    if(a==='tracker'||a==='ballSize')g[a]=v
    if(a==='follow')g.follow=v
    if(a==='sound'){if(v)unlock();audio.sync()}
    if(a==='quality')view.resize(v)
    write('prefs',prefs)
    if(a==='apply'||a==='course'){home();return}
    if(g.mode!=='home'){
      s.wind=weather(r,h,prefs);s.firm=[1.24,1,.79][prefs.turf];s.guide=prefs.guide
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
  if(a==='skip'||a==='hit'){hit(now);return}
  if(g.phase!=='ready')return
  if(a==='club'){chooseClub(v);hide()}
  if(a==='mode'&&s.mode!==modes(s.club)[v]){s.mode=modes(s.club)[v];s.power=initialPower(s);refresh(true);openMenu('shape')}
  if(a==='puttMax'){const pace=stockDistance(s);s.puttMax=puttFeet[v]/3;s.power=clamp(pace/s.puttMax,.015,1);refresh(true);openMenu('shape')}
  if(a==='reset'){hide();address()}
  if(a==='lane'&&inRange()){
    if(v!==h.hi){
      prefs.lane=v;write('prefs',prefs)
      r.order[r.index][1]=v
      stage(-1,v);address(s)
    }
    openMenu('target');return
  }
  if(a==='distance'){target=v;hide();address()}
  if(a==='cam')cycleCam()
  if(a==='minus'||a==='plus')aim((a==='minus'?-1:1)*(s.club===13?.0025:.0035))
  if(a==='center'){s.aim=heading(s.from,s.target);refresh()}
  if(a==='map'){
    $('mapbox').classList.toggle('big')
    if($('mapbox').classList.contains('big'))toast('Tap the map to aim',1500)
  }
}
// Read the physical press, never a delayed synthetic tap or the previous frame.
function pressTime(e){
  const now=performance.now()
  return e.timeStamp>0&&Math.abs(now-e.timeStamp)<1000?e.timeStamp:now
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.do==='hit'&&e.detail>0)return
  if(b.id==='mapbox'&&b.classList.contains('big')&&e.detail){
    const rect=$('map').getBoundingClientRect()
    const point=view.mapAim(e.clientX-rect.left,e.clientY-rect.top)
    g.s.aim=heading(g.s.from,point)
    g.s.power=targetPower(g.s,point);refresh()
  }
  action(b.dataset.do,pressTime(e))
})
document.addEventListener('input',e=>{
  const id=e.target.id,n=+e.target.value
  if(id==='deadZone'){
    prefs.deadZone=n;write('prefs',prefs);motion.reset()
    $('deadValue').textContent=n+'%'
    e.target.style.setProperty('--val',deadFill(n)+'%')
    $('padMonitor').querySelector('.dead').setAttribute('r',44*n/100)
    return
  }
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
  unlock()
  if(modal||g.mode==='home'||!e.isPrimary||e.button!==0)return
  const act=e.target.closest('button')?.dataset.do
  if(act==='hit'){
    e.preventDefault();hit(pressTime(e));return
  }
  if(g.phase!=='ready')return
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
function activate(now=performance.now()){
  if(modal||g.mode==='home'){
    const ctrl=document.activeElement
    if(ctrl.tagName==='BUTTON'&&ctrl.offsetWidth)action(ctrl.dataset.do)
    else if(!modal)action('play')
    else focusMove(1)
  }else if(g.phase==='finish')action(document.activeElement?.dataset?.do==='replay'?'replay':'next')
  else action('hit',now)
}
function escape(){
  if(modal)action(['mixer','controller'].includes(modal)?'settings':'close')
  else if(g.mode!=='home'&&g.phase==='ready')action('pause')
  else if(timing()||g.phase==='stick')resetSwing()
}
let keys=new Set()
document.addEventListener('keydown',e=>{
  if(!g)return
  const k=e.key.toLowerCase()
  if(k==='escape'){escape();return}
  if(k==='enter'||k===' '){
    if(k==='enter'&&document.activeElement.tagName==='BUTTON')return
    e.preventDefault();if(!e.repeat)activate(pressTime(e));return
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
function interrupt(){
  keys.clear();motion.reset()
  if(g&&(timing()||g.phase==='stick'))resetSwing('Swing reset · No stroke')
}
window.addEventListener('blur',interrupt)
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
let previous=[],padFocus=null,padID='',hasRight=false,unfocused=false
function padHint(){
  let el=$('rsHint')
  const show=hasRight&&prefs.stick&&g.mode!=='home'&&g.phase==='ready'
  if(!show){el?.remove();return}
  if(!el){
    el=document.createElement('button');el.id='rsHint'
    el.dataset.do='controller'
    el.setAttribute('aria-label','Right stick controls')
    $('tools').append(el)
  }
  el.innerHTML='<b>RS</b><span>↓ Pull<br>↑ Hit</span>'
}
function disarm(){
  motion.reset()
  if(g?.phase==='stick')resetSwing('Swing reset · No stroke')
}
window.addEventListener('blur',()=>{unfocused=true})
window.addEventListener('focus',()=>{unfocused=false;motion.reset()})
window.addEventListener('gamepaddisconnected',e=>{
  if(padID===e.gamepad.index+':'+e.gamepad.id)disarm()
})
function readPad(){
  // Some embedded browsers expose getGamepads but block access to it.
  try{return Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.connected!==false)}
  catch{return null}
}
function stickMotion(pad,now){
  const state=motion.read(pad.axes[2],pad.axes[3],now,g.s,prefs,pad.buttons[7]?.value||0)
  if(!state)return false
  if(state.kind==='cancel'){resetSwing(null,motion.armed);return true}
  if(g.phase!=='stick'){
    unlock()
    g.mark=g.s.power;g.contact=null;g.mode='address';g.phase='stick'
    $('mapbox').classList.remove('big');$('toast').hidden=true
    keys.clear();held=drag=null
    padFocus?.classList.remove('pad');padFocus=null
    beginStick(prefs,g.mark)
  }
  g.s.power=state.power;g.pose=state.pose
  if(state.kind==='hit'){
    g.contact=state.contact
    g.s.miss=g.contact.miss;g.s.pathError=g.contact.pathError
    g.shot=view.compute(g.s);launch(false)
  }else moveStick(state,g.s)
  return true
}
function inputs(dt,now){
  const pad=readPad()
  const id=pad?pad.index+':'+pad.id:''
  const right=!!pad&&pad.axes.length>=4
  if(padID!==id||right!==hasRight){
    disarm();previous=[];padID=id;hasRight=right
    padHint()
  }
  if(modal==='controller')monitor(pad)
  if(document.hidden||unfocused){motion.reset();return}
  const down=i=>pad?.buttons[i]?.pressed,pressed=i=>down(i)&&!previous[i]
  const inMenu=modal||g.mode==='home'
  if(pad){
    if(!inMenu&&prefs.stick&&right&&(g.phase==='stick'||g.phase==='ready')){
      if(g.phase==='stick'&&(pressed(1)||pressed(9))){
        resetSwing()
        previous=pad.buttons.map(x=>x.pressed)
        return
      }
      if((g.phase==='stick'||!(pressed(0)||pressed(1)||pressed(9)))&&stickMotion(pad,now)){
        previous=pad.buttons.map(x=>x.pressed)
        return
      }
    }else motion.reset()
    if(pressed(1)||pressed(9))escape()
    else if(pressed(0)){
      if(!inMenu&&g.phase==='ready'&&document.activeElement.tagName==='BUTTON'&&document.activeElement===padFocus&&padFocus.offsetWidth){action(document.activeElement.dataset.do);document.activeElement.blur()}
      else activate()
    }else if(!inMenu&&timing()){ /* Only A or cancel during a swing. */ }
    else if(pressed(12)||pressed(13))focusMove(pressed(12)?-1:1)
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
  const fine=(pad?.buttons[6]?.value||0)>.15?.22:1
  const x=fine*analog(pad?.axes[0]||0)+keys.has('arrowright')-keys.has('arrowleft')+(held&&performance.now()-held.start>260?held.value:0)
  const y=-fine*analog(pad?.axes[1]||0)+keys.has('arrowup')-keys.has('arrowdown')
  if(x||y){
    g.s.power=clamp(g.s.power+y*dt*.42,.015,1)
    aim(x*dt*(g.s.club===13?.28:.43))
  }
}
let prev=performance.now(),clock=0
function frame(now){
  const dt=clamp((now-prev)/1000,0,.095);prev=now;clock+=dt
  inputs(dt,now)
  if(!modal&&!document.hidden){
    if(timing()){
      drawMeter(now)
      // Keep input and meter animation smooth even on a slow GPU.
      if(timing()&&!g.meterDrawn){view.draw(g,clock,dt);g.meterDrawn=true}
      requestAnimationFrame(frame);return
    }
    g.meterDrawn=false
    if(g.phase==='swing'){
      const cycle=swingPeriod()
      if(!g.fromStick)g.elapsed+=dt
      g.fromStick=false;g.pose=g.elapsed/cycle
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
window.addEventListener('resize',()=>{view.resize(prefs.quality);if(g)g.meterDrawn=false})
view.resize(prefs.quality)
home()
requestAnimationFrame(frame)
