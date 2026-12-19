import {Run,Course,clamp,mix,trails,format} from './run.js';
import {paintPanorama} from './panorama.js';
import {MountainAudio} from './sound.js';

const $=q=>document.getElementById(q);
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const storePrefix='dfe.pow.v1.';
const memory=new Map();
function save(k,v){memory.set(k,v);try{localStorage.setItem(storePrefix+k,JSON.stringify(v));return true}catch{return false}}
function read(k,v){if(memory.has(k))return memory.get(k);try{return JSON.parse(localStorage.getItem(storePrefix+k))??v}catch{return v}}
let board=!!read('board',false),index=clamp(read('trail',0),0,2)|0,free=!!read('freestyle',false),ghostOn=!!read('ghost',true);
let state='menu',dialog='',course,run,world,trace,countdown,pausedFrom,rendererId='',sceneId='';
let lag=0,switching=false,recover=false,toastUntil=0,tipUntil=0,previous=performance.now(),accumulator=0,focusBack=null,usingPad=false;
const sound=new MountainAudio(),sky=$('sky'),panel=$('panel'),app=$('app'),hud=$('hud');
const recordKey=(i=index,b=board,f=free)=>[i,+b,+f].join('.');
const title=()=>board?'Snowboard':'Skis';
const modeName=()=>free?'Freestyle':'Race';
const num=n=>Math.round(n).toLocaleString('en-US');
const input={steer:0,tuck:0,brake:0,jump:false},keys=new Set(),held={},padBefore={};
let touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;
const controls=()=>usingPad?2:touch?0:1;
const actions=['tuck','brake','jump'];
const panels=['Touch','Keys','Xbox'];
function useTouch(v){touch=v;app.classList.toggle('touch',v&&!usingPad)}
useTouch(touch);
function mute(on){
 sound.mute(on);save('mute',on);
 $('mute').innerHTML=icon(on?'silent':'speaker');$('mute').setAttribute('aria-label',on?'Enable sound':'Mute sound');
}
mute(!!read('mute',false));
$('mute').onclick=()=>mute(!sound.muted);
if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('full').hidden=true;
$('full').onclick=async()=>{
 try{
  if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else await (app.requestFullscreen||app.webkitRequestFullscreen).call(app);
 }catch{$('full').hidden=true}
};
function fullscreen(){const on=!!(document.fullscreenElement||document.webkitFullscreenElement);$('full').innerHTML=icon(on?'shrink':'expand');$('full').setAttribute('aria-label',on?'Exit full screen':'Full screen')}
document.addEventListener('fullscreenchange',fullscreen);document.addEventListener('webkitfullscreenchange',fullscreen);
document.addEventListener('click',e=>{if(e.target.closest('button')){sound.unlock();sound.event('click')}},true);
function updateMenu(){
 $('ski').setAttribute('aria-pressed',!board);$('snow').setAttribute('aria-pressed',board);
 const c=trails[index];
 $('name').textContent=c.name;$('rating').className='rating r'+index;
 $('length').textContent=modeName();
 $('course').setAttribute('aria-label','Change trail or mode. '+c.name+', '+modeName());
}
updateMenu();
function equip(v){board=v;save('board',board);updateMenu()}
$('ski').onclick=()=>equip(false);$('snow').onclick=()=>equip(true);
$('course').onclick=choose;$('learn').onclick=()=>manual();$('scores').onclick=()=>records();
$('start').onclick=start;$('hold').onclick=pause;
const row=(a,b)=>'<div class="row"><span>'+a+'</span><span>'+b+'</span></div>';
const modes=(labels,active)=>'<div class="mode">'+labels.map((s,i)=>'<button aria-pressed="'+(i===active)+'">'+s+'</button>').join('')+'</div>';
const button=(id,label,primary=false)=>'<button id="'+id+'" class="'+(primary?'primary':'secondary')+'"><span class="display">'+label+'</span></button>';
function transferFocus(el){
 document.querySelectorAll('.pad-focus').forEach(e=>e.classList.remove('pad-focus'));
 if(!el)return;
 if(usingPad){el.classList.add('pad-focus');el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'})}
}
function show(type,heading,html,close=true){
 if(!dialog)focusBack=document.activeElement;
 dialog=type;
 $('overlay').hidden=false;$('home').inert=$('tools').inert=hud.inert=true;
 panel.innerHTML='<h2 id="heading" class="display">'+heading+'</h2>'+(close?'<button id="close" aria-label="Close" class="icon">'+icon('x')+'</button>':'')+html;
 panel.scrollTop=0;
 if($('close'))$('close').onclick=dismiss;
 const first=panel.querySelector('.primary,.mode button[aria-pressed=true],.run[aria-pressed=true]')||panel.querySelector('button');
 if(first){first.focus({preventScroll:true});transferFocus(first)}
}
function hide(){
 dialog='';$('overlay').hidden=true;panel.innerHTML='';
 $('home').inert=$('tools').inert=hud.inert=false;
 if(focusBack?.isConnected)focusBack.focus({preventScroll:true});
 transferFocus(focusBack);focusBack=null;
}
function dismiss(){
 if(dialog==='pause')resume();
 else if(dialog==='finish')home();
 else if(dialog==='help'&&state==='pause')pausePanel();
 else hide();
}
$('overlay').addEventListener('click',e=>{if(e.target===$('overlay')&&dialog!=='finish')dismiss()});
const scenes=[];
function getSky(i){
 if(!scenes[i]){
  const canvas=document.createElement('canvas');canvas.width=innerWidth<800?1920:2624;canvas.height=Math.round(canvas.width*.375);
  paintPanorama(canvas,i);scenes[i]=canvas;
 }
 return scenes[i];
}
function choose(){
 const cards=trails.map((c,i)=>'<button class="run" aria-pressed="'+(i===index)+'"><canvas width="232" height="170"></canvas><span><b><i class="rating r'+i+'"></i>'+c.name+'</b><small>'+c.level+' · '+num(c.length)+' m</small></span>'+(index===i?icon('tick'):'')+'</button>').join('');
 show('choose','Choose a run',modes(['Race','Freestyle'],+free)+'<p class="line">'+(free?'Land tricks for points. The trail has extra jumps and no gates.':'Race the clock. Each missed gate adds two seconds.')+'</p>'+cards+button('ok','Done',true));
 panel.querySelectorAll('.run').forEach((el,i)=>{
  const pic=getSky(i),ctx=el.querySelector('canvas').getContext('2d');
  ctx.drawImage(pic,pic.width*.39,0,pic.width*.35,pic.height*.65,0,0,232,170);
  el.onclick=()=>{index=i;save('trail',i);updateMenu();hide()};
 });
 panel.querySelectorAll('.mode button').forEach((el,i)=>el.onclick=()=>{free=!!i;save('freestyle',free);updateMenu();choose()});
 $('ok').onclick=hide;
}
function manual(device=controls()){
 const b=[
  ['Left thumb','A / D or arrows','Left stick'],
  ['Tuck','Up or W','RT'],
  ['Brake','Down or S','LT'],
  ['Jump','Space','A'],
  ['Pause','P or Esc','Menu']
 ].map((a,i)=>row(['Carve or spin','Tuck for speed','Brake','Jump · hold to grab','Pause'][i],a[device]));
 show('help','How to play',modes(panels,device)+'<div id="manual">'+b.join('')+'</div>'+
 '<p><strong>Race</strong> between matching flags. Each miss adds 2 seconds. Skis turn quickly. A snowboard holds its edge longer.</p>'+
 '<p class="line"><strong>Freestyle</strong> adds more ramps. Steer in the air to spin, then release and line up straight or backwards before you land. Hold jump for a grab. Chain tricks within 4.6 seconds for a bonus.</p><p class="note">Change the trail or mode by selecting the trail name on the main menu.</p>'+button('ok','Got it',true));
 panel.querySelectorAll('.mode button').forEach((el,i)=>el.onclick=()=>manual(i));
 $('ok').onclick=dismiss;
}
function records(gear=board){
 const list=trails.map((c,i)=>{
  const race=read(recordKey(i,gear,false)),style=read(recordKey(i,gear,true));
  return '<div class="line"><strong>'+c.name+'</strong>'+row('Race',race?format(race.total)+(race.medal?' · '+race.medal:''):'—')+row('Freestyle',style?num(style.score)+' pts'+(style.medal?' · '+style.medal:''):'—')+'</div>';
 }).join('');
 show('records','Records',modes(['Skis','Snowboard'],+gear)+list+button('ghost','Race ghost · '+(ghostOn?'On':'Off'))+'<p class="note">Records stay in this browser. After your first race, the ghost follows your best run for that trail and equipment.</p>');
 panel.querySelectorAll('.mode button').forEach((el,i)=>el.onclick=()=>records(!!i));
 $('ghost').onclick=()=>{ghostOn=!ghostOn;save('ghost',ghostOn);records(gear);transferFocus($('ghost'))};
}
function setState(to){
 state=to;app.dataset.state=to;
 const menu=to==='menu'||to==='loading';
 $('home').inert=to==='loading';
 $('home').hidden=!menu;hud.hidden=$('world').hidden=menu;
 $('hold').hidden=menu;$('full').style.display=menu?'':'none';
 if(to!=='play')sound.update({running:false,board,speed:0,air:0,steer:0,tuck:0,brake:0,crash:0,powder:0},0);
}
function home(){
 clearInputs();hide();setState('menu');updateMenu();transferFocus($('start'));
}
function pause(){
 if(!['play','count'].includes(state))return;
 pausedFrom=state;clearInputs();setState('pause');pausePanel();
}
function pausePanel(){
 show('pause','Paused','<p>'+course.name+' · '+title()+' · '+modeName()+'</p>'+button('resume','Resume',true)+button('retry','Restart run')+button('help','How to play')+button('back','Main menu'));
 $('resume').onclick=resume;$('retry').onclick=start;$('back').onclick=home;$('help').onclick=()=>manual();
}
function resume(){
 hide();clearInputs();previous=performance.now();setState(pausedFrom);document.activeElement?.blur();
}
function finish(){
 setState('finish');clearInputs();
 const k=recordKey(),old=read(k);
 const pb=!old||(free?run.score>old.score:run.total<old.total);
 let ok=true;
 if(pb){
  ok=save(k,{total:run.total,score:run.score,medal:run.medal});
  if(!free)ok=save(k+'.trace',run.trace)&&ok;
 }
 const target=free?num([4500,8000,12000][index])+' pts':format(course.gold+(board?2:0));
 const result=free?num(run.score)+' pts':format(run.total);
 const head=run.medal?run.medal+' medal':'Run complete';
 show('finish',head,'<p>'+course.name+' · '+title()+' · '+modeName()+'</p><div class="bigtime display">'+result+'</div><p><strong>'+(pb?'Personal best':free?'Best · '+num(old.score)+' pts':'Best · '+format(old.total))+'</strong> &nbsp; Gold · '+target+'</p><div class="line">'+
 (free?row('Best trick',num(run.bestTrick)+' pts')+row('Longest air',run.maxAir.toFixed(2)+' s'):row('Run time',format(run.time))+row('Gates',run.hits+' / '+course.gates.length+' · +'+run.penalty+' s')+row('Trick score',num(run.score)+' pts'))+
 row('Top speed',Math.round(run.peak*3.6)+' km/h')+row('Wipeouts',run.falls)+'</div>'+(!ok?'<p>Browser storage full. This result is saved for this session.</p>':'')+button('retry','Run again',true)+button('back','Main menu'),false);
 $('retry').onclick=start;$('back').onclick=home;
}
function toast(text,duration=1,color=''){
 $('toast').textContent=text;$('toast').style.color=color;$('toast').style.opacity=1;toastUntil=run.time+duration;
}
function cue(name,value){
 if(name!=='trick')sound.event(name,typeof value==='number'?Math.min(1,value):1);
 if(name==='gate'){if(run.time>toastUntil-.05)toast('Gate '+value+' / '+course.count,.56,'#beffe4')}
 if(name==='miss'&&!run.crash)toast('Miss  +2 s',1,'#ffab88');
 if(name==='crash')toast('Wipeout',1.35,'#ffb491');
 if(name==='trick')toast(value.trick+'  +'+num(value.points)+(value.combo>1?'  ·  '+value.combo+' in a row':''),1.52);
 if(name==='finish')finish();
}
async function makeWorld(flat=false){
 const canvas=$('slope');
 if(!flat){
  try{
   const {World}=await import('./world.js');
   const active=new World(canvas,sky);
   canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();recover=true;
    if(state==='play'||state==='count')pause();
   });
   rendererId='3d';return active;
  }catch(e){console.warn('Using canvas terrain',e)}
 }
 const clean=canvas.cloneNode(false);canvas.replaceWith(clean);
 const {Fallback}=await import('./fallback.js');
 rendererId='canvas';return new Fallback(clean,sky);
}
async function setup(flat){
 if(!world||flat){
  if(flat)world?.dispose();
  world=await makeWorld(flat);sceneId='';recover=false;
 }
 if(sceneId!==recordKey()){world.setCourse(course,board);sceneId=recordKey()}
 world.resize();world.draw(run,0,null);
}
async function start(){
 if(state==='loading')return;
 hide();clearInputs();setState('loading');sound.unlock();
 $('start').disabled=true;$('start').firstElementChild.textContent='Loading…';
 document.activeElement?.blur();
 await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
 try{
  if(!course||course.index!==index||course.free!==free)course=new Course(index,free);
  run=new Run(course,board,cue);
  trace=(!free&&ghostOn)?read(recordKey()+'.trace',null):null;
  const pic=getSky(index);sky.width=pic.width;sky.height=pic.height;
  sky.getContext('2d').drawImage(pic,0,0);
  try{await setup(recover)}catch(e){console.warn('Switching view',e);await setup(true)}
  lag=0;countdown=2.55;previous=performance.now();accumulator=0;
  $('prompt').textContent='3';$('toast').textContent='';$('cost').textContent='';$('route').textContent=course.name;
  $('jump').textContent='Jump';toastUntil=0;tipUntil=4.2;
  setState('count');showHud();sound.event('count');
  if(document.hidden)pause();
 }catch(e){
  console.error(e);home();
  show('error','Trail unavailable','<p>The terrain could not load. Check your connection and try again.</p>'+button('retry','Retry',true));
  $('retry').onclick=start;
 }finally{$('start').disabled=false;$('start').firstElementChild.textContent='Drop in'}
}
function ghostAt(t){
 if(!trace||t*10>=trace.length-1)return null;
 const i=Math.floor(t*10),g=trace[i].map((v,k)=>mix(v,trace[i+1][k],t*10-i));
 return {x:g[0],s:g[1],air:g[2],angle:g[3],spin:g[4],steer:g[5]};
}
function text(id,value){const a=$(id);if(a.textContent!==value)a.textContent=value}
function showHud(){
 const r=run;
 text('time',free?num(r.score)+' pts':format(r.total));
 text('gates',free?Math.max(0,Math.round(course.length-r.s))+' m left':r.hits+' / '+course.gates.length);
 text('cost',r.penalty?'+'+r.penalty+' s':'');
 $('progress').style.width=(r.s/course.length*100)+'%';
 text('speed',String(Math.round(r.speed*3.6)));text('points',free?format(r.time):num(r.score)+' pts');
 text('jump',r.air?'Grab':'Jump');
 if(r.time>toastUntil)$('toast').style.opacity=0;
 const hint=free?'Hit ramps and hold jump to grab':'Pass between matching flags';
 const tip=controls()===0?hint:controls()===2?'Stick to carve · RT tuck · LT brake · A jump':'A / D to carve · W tuck · S brake · Space jump';
 const flying=r.air>.5;
 const angle=Math.round(Math.abs(r.spin)*180/Math.PI);
 text('tip',flying?(angle>28?angle+'° · Release to line up':'Steer to spin · Hold jump to grab'):r.time<tipUntil?tip:'');
}
let stickId=null,centerX=0,horizontal=0,buttons={},jumpBuffer=0;
function centerStick(){
 horizontal=0;stickId=null;
 $('stick').style.left=$('stick').style.top=$('stick').style.bottom='';
 $('stick').querySelector('b').style.marginLeft='0';
}
function track(e){
 if(stickId!==e.pointerId)return;
 const rad=$('stick').offsetWidth*.4;
 const f=clamp((e.clientX-centerX)/rad,-1,1);
 $('stick').querySelector('b').style.marginLeft=(rad*f)+'px';
 horizontal=Math.sign(f)*Math.pow(clamp((Math.abs(f)-.07)/.93),1.3);
}
const zone=$('steerZone');
zone.onpointerdown=e=>{
 if(stickId!==null)return;
 const box=$('stick').getBoundingClientRect(),area=zone.getBoundingClientRect();
 const ctr=box.x+box.width*.5;
 if(Math.hypot(e.clientX-ctr,e.clientY-box.y-box.height*.5)<box.width*.65)centerX=ctr;
 else{
  centerX=e.clientX;
  $('stick').style.left=(centerX-area.left-box.width*.5)+'px';
  $('stick').style.top=(e.clientY-area.top-box.height*.5)+'px';$('stick').style.bottom='auto';
 }
 stickId=e.pointerId;zone.setPointerCapture(e.pointerId);track(e);
};
zone.onpointermove=track;
zone.onlostpointercapture=zone.onpointerup=zone.onpointercancel=e=>{if(e.pointerId===stickId)centerStick()};
actions.forEach(id=>{
 const el=$(id);
 el.onpointerdown=e=>{
  if(held[id]!=null)return;
  el.setPointerCapture(e.pointerId);held[id]=e.pointerId;el.classList.add('on');if(id==='jump')jumpBuffer=1;
 };
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{if(held[id]===e.pointerId){delete held[id];el.classList.remove('on')}};
});
function clearInputs(){
 keys.clear();jumpBuffer=0;centerStick();buttons={};
 actions.forEach(id=>{delete held[id];$(id).classList.remove('on')});
}
function inputType(pad,touchMode){
 if(usingPad!==pad)transferFocus(null);
 usingPad=pad;useTouch(touchMode);
}
document.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')inputType(false,true);else if(usingPad)inputType(false,touch)},true);
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey)return;
 inputType(false,false);
 const key=e.code;
 if(dialog&&key==='Tab'){
  const all=[...panel.querySelectorAll('button')];
  if(e.shiftKey&&document.activeElement===all[0]){all.at(-1).focus();e.preventDefault()}
  else if(!e.shiftKey&&document.activeElement===all.at(-1)){all[0].focus();e.preventDefault()}
  return;
 }
 if(key==='Escape'||key==='KeyP'){
  if(e.repeat)return;
  if(dialog)dismiss();else pause();
  e.preventDefault();return;
 }
 if(dialog)return;
 if(state==='menu'&&(key==='Enter'||key==='Space')&&!document.activeElement.closest('button')){e.preventDefault();start();return}
 if(state!=='play'&&state!=='count')return;
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space','KeyR'].includes(key))return;
 e.preventDefault();
 if(key==='KeyR'&&!e.repeat){start();return}
 if(!e.repeat&&key==='Space')jumpBuffer=1;
 keys.add(key);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{clearInputs();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();pause()}});
window.addEventListener('resize',()=>{centerStick();world?.resize();if(state==='pause')world?.draw(run,0,null)});
window.addEventListener('contextmenu',e=>e.preventDefault());
function padPoll(){
 let pad=null;
 try{pad=Array.from(navigator.getGamepads?.()||[]).find(g=>g&&g.connected)}catch{}
 if(!pad){buttons={};if(usingPad){inputType(false,touch);pause()}return}
 const press=i=>pad.buttons[i]?.pressed,analog=i=>pad.buttons[i]?.value||0;
 const ax=pad.axes[0]||0,ay=pad.axes[1]||0;
 const now={go:press(0),back:press(1),pause:press(9),prev:press(12)||press(14)||ax<-.55||ay<-.55,next:press(13)||press(15)||ax>.55||ay>.55};
 const hit=k=>now[k]&&!padBefore[k];
 if(Object.values(now).some(Boolean)||analog(6)>.15||analog(7)>.15||Math.abs(ax)>.15)inputType(true,touch);
 buttons={steer:press(14)?-1:press(15)?1:Math.sign(ax)*clamp((Math.abs(ax)-.12)/.88),tuck:analog(7),brake:analog(6),jump:now.go};
 if(state==='play'||state==='count'){
  if(hit('pause'))pause();
 }else if(state!=='loading'){
  const list=[...(dialog?panel:app).querySelectorAll('button')].filter(el=>el.offsetWidth&&!el.disabled&&!el.closest('[inert]'));
  let i=list.indexOf(document.querySelector('.pad-focus'));
  if(i<0)i=Math.max(0,list.indexOf($('start')));
  if(hit('prev')||hit('next')){i=(i+(hit('next')?1:-1)+list.length)%list.length;transferFocus(list[i])}
  if(hit('go'))list[i]?.click();
  else if(dialog&&(hit('back')||hit('pause')))dismiss();
 }
 Object.assign(padBefore,now);
}
function getInputs(){
 const left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');
 input.steer=horizontal||(+right-+left)||buttons.steer||0;
 input.tuck=(held.tuck!=null||keys.has('KeyW')||keys.has('ArrowUp'))?1:buttons.tuck||0;
 input.brake=(held.brake!=null||keys.has('KeyS')||keys.has('ArrowDown'))?1:buttons.brake||0;
 input.jump=!!(held.jump!=null||keys.has('Space')||jumpBuffer||buttons.jump);
}
async function lightweight(){
 switching=true;
 try{await setup(true)}
 catch(e){console.error(e);home();show('error','View interrupted','<p>Please restart this run.</p>'+button('retry','Restart',true));$('retry').onclick=start}
 finally{previous=performance.now();switching=false}
}
function tick(now){
 const dt=clamp((now-previous)*.001,0,.12);previous=now;
 padPoll();
 if(switching||state!=='count'&&state!=='play')return;
 if(rendererId==='3d'){
  lag=clamp(lag+(dt>.085?1:-.85),0,12);
  if(recover||lag>=7){lightweight();return}
 }
 if(state==='count'){
  countdown-=dt;
  if(countdown<=0){setState('play');sound.event('go');text('prompt','Go!')}
  else{
   const number=String(Math.ceil(countdown/.85));
   if($('prompt').textContent!==number){text('prompt',number);sound.event('count')}
  }
 }else{
  getInputs();accumulator+=dt;
  while(accumulator>=1/120&&!run.done){run.step(1/120,input);accumulator-=1/120;jumpBuffer=0}
  if(run.time>.66)text('prompt','');
 }
 if(!run.done)sound.update({running:state==='play',board,speed:run.speed,steer:run.steer,brake:run.brake,tuck:run.tuck,air:run.air,powder:run.powder,crash:run.crash},dt);
 showHud();world.draw(run,dt,ghostAt(run.time));
}
// Keep the controls responsive in embedded browsers that deliver animation
// frames infrequently. Only one timing source advances a given interval.
function frame(){
 requestAnimationFrame(frame);
 const now=performance.now();
 if(now-previous>=2)tick(now);
}
requestAnimationFrame(frame);
setInterval(()=>{
 if(document.hidden||switching||(state!=='play'&&state!=='count'))return;
 const now=performance.now();
 if(now-previous>(rendererId==='canvas'?27:98))tick(now);
},16);
