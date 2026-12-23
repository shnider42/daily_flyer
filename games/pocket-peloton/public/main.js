import {stages,createRoad} from './stages.js';
import {Race} from './race.js';
import {RaceSound} from './sound.js';
import {makeWorld} from './world.js';
import {record,totals,clock,nextLeg} from './tour.js';
import {controls} from './controls.js';
import {$,icon} from './icons.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),params=new URLSearchParams(location.search);
let saved={},persistence=true;
try{saved=JSON.parse(localStorage.getItem('dfe.peloton.v1'))||{}}catch{persistence=false}
const prefs={slowFalls:!matchMedia('(prefers-reduced-motion: reduce)').matches,auto:true,autoRemount:false,assist:.8,difficulty:'club',units:'mph',volume:.58,mute:false,camera:'chase',
  touch:'auto',lefty:false,steer:'floating',travel:51,size:1,opacity:.5,lift:0,hints:true,quality:'auto',renderer:'auto',kit:'#ffce18',...saved.prefs};
let tour=saved.tour||[],best=saved.best||{},series=saved.series??true,chosen=saved.chosen||0;
const link=stages.findIndex(s=>s.theme===params.get('stage'));
let drill=params.get('drill')==='1',lookBack=false;
if(link>=0&&!drill){series=false;chosen=link}
let drillIndex=link>=0?link:stages.findIndex(s=>s.theme==='alpine');
let index=series?nextLeg(tour):chosen,stage,road,race,result,dirty=true,mode='home',panel='',count=0,toast='',expires=0;
let previous=0,paint=0,accum=0,elapsed=0,remount=false,bail=false,lastLap=0;
const sound=new RaceSound(),canvas=$('world');
const world=makeWorld(canvas,params.get('canvas')==='1'||prefs.renderer==='canvas'&&!params.has('webgl'),
  params.get('webgl')==='1'||prefs.renderer==='webgl');
const compat=world.backend==='Canvas 2D',mobile=()=>navigator.maxTouchPoints>0||innerWidth<850;
const input=controls(prefs,command);
const roads=stages.map(createRoad);
const speed=v=>Math.round(v*(prefs.units==='mph'?2.23694:3.6));
const distance=m=>prefs.units==='mph'?(m>320?(m/1609.34).toFixed(2)+' mi':Math.round(m*3.28084)+' ft'):(m>=1000?(m/1000).toFixed(2)+' km':Math.round(m)+' m');
const stageNo=i=>'Stage '+String(i+1).padStart(2,'0');
const trim=s=>s.charAt(0).toUpperCase()+s.slice(1);
const jersey=()=>!drill&&series&&tour.length&&tour.length<stages.length?totals(tour)[0].id:-1;
function save(){
  try{localStorage.setItem('dfe.peloton.v1',JSON.stringify({prefs,tour,best,series,chosen}))}
  catch{persistence=false}
}
function setMix(){
  sound.volume(prefs.mute?0:prefs.volume);
  $('sound').innerHTML=icon(prefs.mute?'mute':'sound');
  $('sound').setAttribute('aria-label',prefs.mute?'Enable sound':'Mute sound');
}
function message(text,seconds=2.2){toast=text;expires=elapsed+seconds}
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));
for(const key of ['sound','help','setup','tour','single','drill','prev','next','route','ride','cam','pause','bail','close','remount'])$(key).onclick=()=>command(key);
document.addEventListener('pointerdown',()=>sound.unlock(),{once:true});
function elevation(i,live=false){
  const r=roads[i],s=stages[i],heights=Array.from({length:101},(_,k)=>r.at(k*s.length/100).y);
  const min=Math.min(...heights),span=Math.max(Math.max(...heights)-min,22);
  const path=heights.map((n,k)=>k*3+','+(28-22*(n-min)/span).toFixed(1)).join(' ');
  const line=live?'#f3fbff':'#183851';
  const mark=(x,col)=>'<path d="M'+x+' 0v32" stroke="'+col+'" stroke-width="4"/>';
  return '<svg viewBox="0 0 300 32" preserveAspectRatio="none" aria-label="Elevation profile"><polygon points="0,32 '+path+' 300,32" fill="'+(live?'#3b7689':'#a8d5d5')+'"/><polyline points="'+path+'" stroke="'+line+'" stroke-width="2.5" fill="none"/>'+mark(120,live?'#53eea9':'#16a162')+(s.kom?mark(s.kom/s.length*300,'#ed483c'):'')+'</svg>';
}

// Pixel budgets are independent of the CSS viewport, simulation and input.
let autoPixels=0,samples=0,intervals=0,good=0;
function resize(reset=true){
  const w=innerWidth,h=innerHeight;
  if(reset){
    autoPixels=compat?680000:mobile()?810000:1510000;
    samples=intervals=good=0;
    input.reset();input.layout();
  }
  const budget=({auto:autoPixels,low:compat?310000:430000,high:compat?1470000:3690000})[prefs.quality];
  const scale=Math.min(devicePixelRatio||1,Math.sqrt(budget/(w*h)));
  world.size(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  dirty=true;
}
function adapt(dt){
  if(prefs.quality!=='auto'||dt<=0||dt>.45||document.hidden)return;
  intervals+=dt;samples++;
  if(intervals<1.35)return;
  const fps=samples/intervals,target=mobile()?30:60,old=autoPixels;
  if(fps<target*.86){autoPixels=Math.max(compat?185000:265000,autoPixels*.72);good=0}
  else if(fps>target*.97&&++good>=3){autoPixels=Math.min(compat?850000:mobile()?1120000:2000000,autoPixels*1.15);good=0}
  else if(fps<=target*.97)good=0;
  if(old!==autoPixels)resize(false);
  samples=intervals=0;
}
window.addEventListener('resize',()=>resize());
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();previous=0});
function suspend(){
  input.reset();if(mode==='play'||mode==='count')pause();
}
function newRace(){
  const leader=jersey();
  return new Race(stage,road,{...prefs,drill,leader,kit:leader>0&&prefs.kit==='#ffce18'?'#00e1cf':prefs.kit,accent:'#14273b'});
}
function load(i){
  index=(i+stages.length)%stages.length;
  if(stage!==stages[index]){
    stage=stages[index];road=roads[index];
    world.load(stage,road);
  }
  dirty=true;
}
function home(i=drill?drillIndex:series?nextLeg(tour):chosen){
  mode='home';sound.pause();hide();input.reset();input.layout();load(i);
  if(drill)drillIndex=index;
  else if(!series)chosen=index;
  save();
  race=newRace();
  // Pose a lead-out train for the start screen, with the camera looking back up the road.
  for(const r of race.riders){
    r.s=r.id?60-1.3-Math.floor((r.id-1)/4)*2.4-(r.id%3)*.42:60;
    r.x=r.id?[-2.8,-1.4,.35,1.8][(r.id-1)%4]+.26*Math.sin(r.id):0;
    r.lean=.105+.12*Math.cos(r.id);r.cadence=0;r.v=0;
  }
  $('hud').hidden=true;$('home').hidden=false;
  $('tour').setAttribute('aria-pressed',!drill&&series);$('single').setAttribute('aria-pressed',!drill&&!series);
  $('drill').setAttribute('aria-pressed',drill);
  $('stageTop').textContent=drill?'Pileup drill  /  10 seconds':stageNo(index)+(series?' of '+stages.length:'')+'  /  '+stage.type;
  $('name').textContent=stage.name;$('destination').textContent=drill?'Brake or steer clear of the crash':stage.route;
  $('profile').innerHTML=elevation(index);
  const down=road.drop>road.gain*2,change=down?road.drop:road.gain;
  $('elevation').textContent=drill?'32 riders  ·  Practice only':distance(stage.length)+'  ·  '+(down?'↓ ':'↑ ')+(prefs.units==='mph'?Math.round(change*3.28084)+' ft':change+' m');
  $('ride').innerHTML=(drill?'Start drill':series?(tour.length===stages.length?'New tour':tour.length?'Continue tour':'Start tour'):'Race stage')+icon('go');
  $('loading').hidden=true;
}
function start(){
  if(!drill&&series&&tour.length===stages.length){
    modal('reset','New tour', '<p>Starting a new tour replaces the completed standings. Stage records stay on this device.</p>',button('home','Back')+button('reset','Start tour',true));return;
  }
  sound.unlock();hide();input.reset();input.layout();race=newRace();
  lookBack=false;mode='count';count=drill?2:3;elapsed=accum=lastLap=0;previous=0;expires=0;remount=bail=false;
  $('home').hidden=true;$('hud').hidden=false;$('map').innerHTML=drill?
    '<svg viewBox="0 0 300 32" preserveAspectRatio="none" aria-label="Ten seconds, wheel slip at 2.5"><path d="M0 16H300" stroke="#518598" stroke-width="7"/><path d="M0 16H300" stroke="#eefcff" stroke-dasharray="2 28" stroke-width="15"/><path d="M75 1l8 15-8 15-8-15Z" fill="#ff644d"/></svg>':
    elevation(index,true);
  $('units').textContent=prefs.units;notifyCount();hud();dirty=true;
}
function notifyCount(){
  $('count').textContent=count>0?Math.ceil(count):'Allez !';
  $('count').hidden=false;sound.cue(count>0?'tick':'go');
}
function hud(){
  const p=race.player,m=Math.max(0,stage.length-p.s),cur=road.at(p.s);
  const put=(id,value)=>{const s=String(value);if($(id).textContent!==s)$(id).textContent=s};
  put('position',p.rank);put('clock',clock(race.time));put('digits',speed(p.v));put('units',prefs.units);
  put('toGo',drill?'Pileup drill':distance(m)+' left');
  const progress=drill?clamp(race.time/10,0,1):clamp(p.s/stage.length,0,1);
  $('point').style.left=($('map').offsetLeft+($('map').offsetWidth-3)*progress)+'px';
  const g=Math.round(cur.grade*100);
  put('grade',(g>0?'+':'')+g+'%');
  put('wind',stage.wind?(stage.wind>0?'→ ':'← ')+speed(Math.abs(stage.wind))+' '+prefs.units:'Calm');
  const first=race.order[0],second=race.order[1];
  put('gap',first.finish!=null?'Leader finished':first===p?'Lead '+distance(Math.max(0,p.s-second.s)):distance(Math.max(0,first.s-p.s))+' back');
  $('energy').style.width=p.energy*100+'%';
  $('energy').style.background=p.energy<.2?'#ff6945':'var(--yellow)';
  const state=p.crash?'Down':p.exhausted?'Rest':p.brake>.1?'Brake':p.sprinting?'Sprint':p.tuck>.5?'Tuck':p.effort?Math.round(p.effort)+' W':'Coast';
  put('watts',state+'  ·  '+Math.round(p.energy*100)+'%');
  put('draft',p.draft>.05?'Draft  '+Math.round(100*p.draft)+'%':p.rank===1?'Leading':'In the wind');
  if($('fall').hidden===!!p.crash){
    input.reset();lookBack=false;
    $('hud').classList.toggle('downed',!!p.crash);
    $('fall').hidden=!p.crash;$('bail').hidden=!!p.crash;
  }
  $('touch').style.visibility=p.crash?'hidden':'';
  if(p.crash){
    const n=race.incidents[p.wreck.incident].ids.length;
    put('reason',n>1?n+'-rider pileup':p.crashReason);
    put('damage',(n>1?p.crashReason+' · ':'')+speed(p.wreck.speed)+' '+prefs.units);
    $('remount').disabled=!p.canRemount;
    const prompt=prefs.autoRemount?'Remount now':$('touch').hidden?'Remount  ·  A / R':'Remount';
    put('remount',p.canRemount?prompt:p.wreck.body.y>.25?'Tumbling…':'Sliding…');
  }
  let danger=p.onShoulder?'Off road':p.grip<.85?'Brake · losing grip':'';
  if(!danger&&p.v>13){
    let slowest=p.v+.45;
    for(let t=0;t<3;t+=.25){
      const k=road.at(p.s+t*p.v).curve,limit=Math.sqrt(6.5/Math.abs(k));
      if(limit<slowest){slowest=limit;danger=(k>0?'Right':'Left')+' bend  ·  Brake to '+speed(limit*.96)+' '+prefs.units}
    }
  }
  // Keep the alert legible during a momentary gap between flying frames.
  const obstacle=p.danger||p.swerved?.until>race.time+.26;
  if(obstacle)danger='Crash ahead · Brake';
  $('alert').hidden=!danger||!!p.crash;put('alert',danger);
  let note=expires>elapsed?toast:'';
  const recent=race.incidents.findLast(i=>race.time-i.last<2&&i.ids.length>1);
  if(mode==='count')note=drill?'Stay upright for 10 seconds':stage.name+'  ·  '+stage.type;
  else if(recent)note=recent.ids.length+'-rider pileup';
  else if(drill)note=race.time<2.5?'Watch the front row':'Stay clear of loose bikes';
  else if(!note&&elapsed<5)note=prefs.auto?'Auto-pedal on  ·  Follow a wheel':'Pedal to build speed';
  else if(!note&&m<=200)note='Final '+distance(m);
  else if(!note&&race.sprint>p.s&&race.sprint-p.s<130)note='Sprint  ·  '+distance(race.sprint-p.s);
  else if(!note&&stage.kom>p.s&&stage.kom-p.s<130)note='Summit  ·  '+distance(stage.kom-p.s);
  $('notice').hidden=!note||!!p.crash||obstacle;put('notice',note);
}
function advance(dt){
  if(mode==='count'){
    const n=Math.ceil(count);count-=dt;
    if(count<=0){mode='play';notifyCount()}
    else if(n!==Math.ceil(count))notifyCount();
    return;
  }
  const fall=race.player.wreck;
  if(fall&&prefs.slowFalls){
    const fraction=clamp((fall.age-.58)/.64,0,1);
    dt*=.49+.51*fraction;
  }
  elapsed+=dt;accum+=dt;
  const inputNow=input.read();
  while(accum>=1/60&&race.player.finish===null){
    race.step(1/60,{...inputNow,bail,remount});
    remount=bail=false;accum-=1/60;
    if(drill&&race.time>=10&&!race.player.crash)break;
  }
  const p=race.player;
  if(drill&&race.time>=10&&!p.crash){finishDrill();return}
  if(p.finish!=null){if(drill)finishDrill();else finish();return}
  if((p.sprintTime!=null&&lastLap===0)||(p.komTime!=null&&lastLap===1)){
    const split=lastLap++?'komTime':'sprintTime';
    const rank=1+race.riders.filter(r=>r[split]!=null&&r[split]<p[split]).length;
    message((lastLap===1?'Sprint':'Summit')+'  ·  #'+rank+'  ·  +'+([10,6,4,2,1][rank-1]||0)+' pts',3);
    sound.cue('sprint');
  }
  $('count').hidden=elapsed>.62||!!p.crash;
  sound.update(race,stage);
}
function frame(now){
  const raw=previous?(now-previous)/1000:0;previous=now;
  input.poll();
  const active=mode==='play'||mode==='count';
  if(active){
    if(mode==='play')adapt(raw);
    advance(Math.min(.2,raw));hud();
  }
  if(active||dirty||mode==='home'&&!panel&&now-paint>42){
    const view=mode==='home'?'menu':race.player.crash?(lookBack?'rear':'crash'):prefs.camera;
    world.render(race,mode==='home'?now/1000:race.time,view);
    dirty=false;paint=now;
  }
  requestAnimationFrame(frame);
}
function command(cmd){
  if(panel){dialogCommand(cmd);return}
  if(mode==='home'){
    if(cmd==='sound'){prefs.mute=!prefs.mute;setMix();sound.unlock();sound.cue('click');save()}
    if(cmd==='setup')settings();
    if(cmd==='help')help();
    if(['tour','single','drill','mode','cam'].includes(cmd)){
      const pick=['mode','cam'].includes(cmd)?(drill?'tour':series?'single':'drill'):cmd;
      drill=pick==='drill';
      if(!drill)series=pick==='tour';
      home();
    }
    if(cmd==='next'||cmd==='prev'){if(!drill)series=false;home(index+(cmd==='next'?1:-1))}
    if(cmd==='route'||cmd==='up')routes();
    if(cmd==='down')settings();
    if(['accept','ok','ride','space'].includes(cmd))start();
  }else if(mode==='play'||mode==='count'){
    if(cmd==='pause')pause();
    if(cmd==='cam'){
      if(race.player.crash){lookBack=!lookBack;return}
      prefs.camera=({chase:'low',low:'wide',wide:'rear',rear:'chase'})[prefs.camera];
      message(trim(prefs.camera)+' camera');save();
    }
    if(mode==='play'){
      if(race.player.crash&&['accept','ok','remount','space'].includes(cmd))remount=true;
      if(cmd==='bail')bail=true;
    }
  }
}
// Dialogs keep the current race frozen. Closing settings from the road returns to pause.
let lastMode='play';
const button=(id,label,gold=false)=>'<button data-cmd="'+id+'" class="'+(gold?'gold':'')+'">'+label+'</button>';
function hide(){
  panel='';$('shade').hidden=true;$('home').inert=$('hud').inert=false;
  document.activeElement?.blur();
}
function modal(id,title,body,foot='',tabs=''){
  panel=id;
  $('body').oninput=null;
  $('title').textContent=title;$('body').innerHTML=body;$('foot').innerHTML=foot;$('tabs').innerHTML=tabs;
  $('shade').hidden=false;$('home').inert=$('hud').inert=true;
  $('body').scrollTop=0;
  $('close').focus({preventScroll:true});
}
$('dialog').addEventListener('click',e=>{
  const action=e.target.closest('[data-cmd]')?.dataset.cmd;
  if(action)dialogCommand(action);
});
$('shade').onclick=e=>{if(e.target===$('shade'))dialogCommand('close')};
function pause(){
  if(mode==='play'||mode==='count')lastMode=mode;
  mode='paused';sound.pause();input.reset();bail=remount=false;
  modal('pause','Paused','<div class="kicker">'+stageNo(index)+' / '+stage.type+'</div><h3>'+stage.name+'</h3><p>'+stage.tip+'</p>'+
    (!drill&&series&&tour.length?button('standings','Tour standings'+icon('cup')):'')+
    button('setup','Settings'+icon('settings'))+button('help','How to race'+icon('help'))+
    button('restart',(drill?'Restart drill':'Restart stage')+icon('flag')),button('home','Main menu')+button('resume','Resume'+icon('go'),true));
}
function dialogCommand(cmd){
  if(cmd==='accept'){
    const el=document.activeElement?.closest('#body button,#tabs button,footer button');
    if(el)el.click();
    else if(document.activeElement?.matches('input[type=checkbox]'))document.activeElement.click();
    else if(!document.activeElement?.matches('input,select'))$('foot').querySelector('.gold')?.click();
    return;
  }
  if(['next','prev','up','down'].includes(cmd)){
    const active=document.activeElement;
    if((cmd==='next'||cmd==='prev')&&active.matches('select,input[type=range]')){
      if(active.matches('select'))active.selectedIndex=clamp(active.selectedIndex+(cmd==='next'?1:-1),0,active.length-1);
      else if(cmd==='next')active.stepUp();else active.stepDown();
      active.dispatchEvent(new Event('input',{bubbles:true}));
      return;
    }
    const items=[...$('dialog').querySelectorAll('button:not(#close),input,select')];
    const dir=['next','down'].includes(cmd)?1:-1;
    items[(items.indexOf(document.activeElement)+dir+items.length)%items.length]?.focus();
    return;
  }
  if(['pause','bail','close','back'].includes(cmd)){
    if(panel==='pause')cmd='resume';
    else if(mode==='paused'){pause();return}
    else if(mode==='results'||panel==='reset'){home();return}
    else {hide();return}
  }
  if(cmd.startsWith('leg-')){if(!drill)series=false;home(Number(cmd.slice(4)));return}
  if(cmd.startsWith('tab-')){standings(cmd.slice(4));return}
  if(cmd==='setup')settings();
  if(cmd==='help')help();
  if(cmd==='standings')standings('time');
  if(cmd==='reset'){tour=[];save();load(0);start()}
  if(cmd==='home')home();
  if(cmd==='restart')start();
  if(cmd==='continue'){load(nextLeg(tour));start()}
  if(cmd==='resume'){
    hide();sound.unlock();input.reset();previous=0;mode=lastMode;dirty=true;
  }
}
function routes(){
  const list=stages.map((s,i)=>'<button data-cmd="leg-'+i+'" class="'+(i===index?'selected':'')+'"><b>'+String(i+1).padStart(2,'0')+'</b><span>'+s.name+'<small>'+s.type+' · '+distance(s.length)+(best[s.theme]?' · '+clock(best[s.theme]):'')+'</small></span><div class="mini">'+elevation(i)+'</div>'+icon('right')+'</button>').join('');
  modal('routes',drill?'Drill location':'Choose a stage',(drill?'<p>One rider loses grip on the approach. Avoid the pileup. No stage times or points are recorded.</p>':'<p>Ride any stage on its own. Your tour progress stays saved.</p>')+list,
   (tour.length?button('standings','Tour standings'):'')+button('back','Back',true));
}
function help(){
  modal('help','How to race',`
   <p>You’re rider <b>01</b> in a field of 32. The pack rolls out at speed. Auto-pedal is ${prefs.auto?'on. Use Coast to rest':'off. Hold Pedal to accelerate'}.</p>
   <h3>Stay on a wheel</h3><p>Steer behind another rider to build draft. In a crosswind, move slightly in the direction of the arrow. A strong draft cuts drag and restores sprint energy.</p>
   <h3>Pick your moment</h3><p>Hold Sprint to attack. If you empty the yellow bar, release Sprint and recover past 15%. Hold Tuck downhill to coast with less drag. Brake before a sharp bend. Ease off as you turn to leave grip for steering. Overlapping wheels or running wide can bring down the pack.</p>
   <h3>Survive the pileup</h3><p>Look past the first rider. A bouncing frame can sweep across two lanes. Brake early and steer toward open road. If you fall, the yellow marker follows your rider. Use the camera to look back, then remount when you slow down. A second hit can delay recovery.</p>
   <p>Choose Pileup drill to practise. One rider loses grip at the front. The rest depends on who brakes, moves over or strikes the wreckage. Your tour and records stay untouched.</p>
   <h3>Controls</h3>
   <p><b>Touch</b> &nbsp; Drag the left pad to steer. Hold the right buttons with your other thumb. Tap the camera to change views.</p>
   <p><b>Keyboard</b> &nbsp; A/D or arrows steer, W pedals, Q coasts with auto-pedal, S brakes, Space sprints, Shift tucks. C changes camera, B bails, R remounts, Esc pauses.</p>
   <p><b>Controller</b> &nbsp; Left stick steers, RT pedals, LB coasts with auto-pedal, LT brakes, A sprints or remounts, X tucks, B bails and Y changes camera. Start pauses.</p>
   <h3>Win the tour</h3><p>Yellow goes to the lowest total time over six stages. The first three earn 3, 2 and 1 bonus seconds. The leader wears yellow on the next stage. If a rival takes yellow, your default kit switches to turquoise.</p>
   <p>The green line marks an intermediate sprint. Top five earn 10, 6, 4, 2 and 1 points. Stage finishes add 15, 10, 7, 5, 3, 2 and 1. Red lines award mountain points on the same scale as intermediate sprints. Ties go to the fastest total time.</p>
   <p>Tour standings and your best stage times stay in this browser. Single stages leave your tour intact.</p>`,
   button('back','Got it',true));
}
function settings(){
  const select=(key,title,choices)=>'<label>'+title+'<select data-pref="'+key+'">'+Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(String(prefs[key])===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
  const toggle=(key,title)=>'<label>'+title+'<input data-pref="'+key+'" type="checkbox" '+(prefs[key]?'checked':'')+'></label>';
  const slider=(key,title,min,max,step=.05,mul=100,unit='%')=>'<label>'+title+' <output>'+Math.round(prefs[key]*mul)+unit+'</output><input data-mul="'+mul+'" data-unit="'+unit+'" data-pref="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+prefs[key]+'"></label>';
  modal('setup','Settings',
    select('difficulty','Rivals',{rookie:'Rookie',club:'Club',pro:'Pro'})+
    select('kit','Jersey',{'#ffce18':'Sun yellow','#00e1cf':'Turquoise','#ff5c28':'Tangerine','#fa6ace':'Pink','#fffcec':'Ivory'})+
    '<small>Jersey and rival changes apply at the next start.</small>'+
    toggle('auto','Auto-pedal')+toggle('autoRemount','Automatic remount')+toggle('slowFalls','Slow motion on falls')+
    slider('assist','Steering assist',0,1)+select('units','Units',{mph:'Miles', 'km/h':'Kilometres'})+
    '<h3>Controls</h3>'+select('touch','Touch controls',{auto:'Automatic',show:'Always',hide:'Off'})+
    select('steer','Steering',{floating:'Floating stick',fixed:'Fixed stick',arrows:'Arrows'})+
    slider('travel','Stick travel',25,85,5,1,' px')+slider('opacity','Opacity',.2,1)+slider('size','Button size',.72,1.25,.01)+slider('lift','Raise controls',0,1)+
    toggle('lefty','Swap sides')+toggle('hints','Keyboard hints')+
    '<h3>Sound & view</h3>'+slider('volume','Volume',0,1)+toggle('mute','Mute')+
    select('camera','Camera',{chase:'Chase',low:'Low',wide:'Wide',rear:'Rear'})+
    select('quality','Graphics',{auto:'Auto',low:'Low',high:'High'})+
    select('renderer','Renderer',{auto:'Automatic',webgl:'3D WebGL',canvas:'Compatibility'})+
    '<small id="graphics">'+world.backend+' · '+canvas.width+' × '+canvas.height+' pixels. Renderer changes apply on reload.</small>'+
    (persistence?'':'<p>Saving is unavailable in this browser.</p>'),
    button('back','Done',true));
  $('body').oninput=e=>{
    const el=e.target,key=el.dataset.pref;if(!key)return;
    prefs[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
    if(el.type==='range')el.previousElementSibling.textContent=Math.round(prefs[key]*Number(el.dataset.mul))+el.dataset.unit;
    if(key==='volume'){prefs.mute=false;$('body').querySelector('[data-pref=mute]').checked=false}
    setMix();input.layout();save();dirty=true;
    if(key==='quality'){resize();$('graphics').textContent=world.backend+' · '+canvas.width+' × '+canvas.height+' pixels. Renderer changes apply on reload.'}
    if(mode==='paused'){Object.assign(race.options,{assist:prefs.assist,autoRemount:prefs.autoRemount});hud()}
    if(mode==='home'&&(key==='kit'||key==='units')){
      const scroll=$('body').scrollTop;home(index);settings();$('body').scrollTop=scroll;
      $('body').querySelector('[data-pref='+key+']').focus({preventScroll:true});
    }
  };
}
function finishDrill(){
  mode='results';sound.pause();sound.cue('finish');input.reset();
  const fallen=new Set(race.incidents.flatMap(i=>i.ids)).size;
  const clear=!race.player.crashes;
  modal('practice',clear?'Stayed upright':'Caught in the pack',
    '<div class="kicker">Pileup drill · '+stage.name+'</div><h3>'+fallen+' of 32 riders fell</h3>'+
    '<p>Largest pileup · '+race.biggest+' riders</p><p>'+
    (clear?'You made it past the wreckage. Try a different approach or switch stages.':'Brake as the front row falls. Leave room for the second wave of sliding bikes.')+
    '</p><small>Practice only. Tour standings and best times are unchanged.</small>',
    button('home','Menu')+button('restart','Try again'+icon('go'),true));
}
function finish(){
  mode='results';sound.pause();sound.cue('finish');input.reset();
  result=record(race);
  if(series)tour.push(result);
  const t=race.player.finish,slug=stage.theme;
  if(!best[slug]||t<best[slug])best[slug]=t;
  save();standings('stage');
}
function standings(tab){

  const stageOnly=tab==='stage',during=mode==='results',showGC=!during||series;
  const rows=stageOnly?result:totals(tour,tab);
  const labels={stage:'Stage',time:'Overall',sprint:'Sprint',mountain:'Climb'};
  const timed=stageOnly||tab==='time',me=rows.findIndex(r=>r.id===0);
  const done=tour.length===stages.length,leader=rows[0];
  const total=totals(tour),rank=total.findIndex(r=>r.id===0)+1;
  const gap=t=>t===leader.time?clock(t):'+'+(t-leader.time).toFixed(1)+'s';
  const heading=stageOnly?'#'+(me+1)+' · '+stage.name:labels[tab]+' standings';
  let intro=stageOnly?'<p><b>'+clock(rows[me].time)+'</b> &nbsp; Best '+clock(best[stage.theme])+' · '+race.player.crashes+' falls</p>':'';
  if(showGC){
    intro+='<p><strong>'+(done?'Tour complete':'After stage '+tour.length)+' · #'+rank+' overall</strong><small>Yellow jersey · '+total[0].name+' · '+clock(total[0].time)+'</small></p>';
    if(!timed)intro+='<p>'+(leader[tab]?leader.name+' leads with '+leader[tab]+' points. You have '+rows[me][tab]+'.':'No points awarded yet.')+'</p>';
  }
  if(!persistence)intro+='<p>Saving is unavailable. Keep this page open to continue the tour.</p>';
  if(showGC&&done&&stageOnly){
    const sprint=totals(tour,'sprint')[0],mountain=totals(tour,'mountain')[0];
    intro+='<p><strong>Green jersey · '+sprint.name+'</strong><small>'+sprint.sprint+' sprint points</small><strong>Polka dots · '+mountain.name+'</strong><small>'+mountain.mountain+' mountain points</small></p>';
  }
  const table=rows.map((r,i)=>'<div class="result '+(r.id?'':'you')+'"><b>'+(i+1)+'</b><strong>'+r.name+'</strong>'+(stageOnly&&showGC&&r.bonus?'<small>−'+r.bonus+'s</small>':'')+'<span>'+(timed?gap(r.time):r[tab]+' pts')+'</span></div>').join('');
  const actions=during?button('home','Menu')+(!series?button('restart','Race again',true):done?button('home','Finish tour',true):button('continue','Stage '+(tour.length+1)+icon('go'),true)):button('back','Back',true);
  const tabs=showGC?Object.keys(labels).filter(k=>during||k!=='stage').map(k=>'<button class="'+(tab===k?'active':'')+'" data-cmd="tab-'+k+'">'+labels[k]+'</button>').join(''):'';
  modal('standings',during&&series&&done?'Tour complete':heading,intro+table,actions,tabs);
}
setMix();resize();home();requestAnimationFrame(frame);
