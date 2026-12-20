import {$,put,icon} from './icons.js';
import {courses,opening,start,step,recover,road,CARRY} from './physics.js';
import {World} from './world.js';
import {Compat} from './compat.js';
import {controls} from './controls.js';
import {Pacing} from './pacing.js';
import {RideSound} from './sound.js';
import {settings as p,records,modes,save,time,speed,unit,length,turnDistance,preferences,instructions} from './setup.js';

const audio=new RideSound(),pacing=new Pacing();
const colors=['#ffa36d','#a7ecae','#8ed8ff','#ffcb71','#ffad5d','#ff906c'];
const targets=[140,65,90,95,125,145];
const zero={effects:0,wind:0,wheelsVolume:0};
const mix=()=>p.muted?zero:p;
let routeIndex=Math.max(0,courses.findIndex(c=>c.id===p.courseId));
let course=courses[routeIndex],state=start(course),mode='menu',screen='',world,dirty=true;
let fallTime=0,last=0,paint=0,split=0,splits=[],toast='',toastEnd=0,delta='',previous=null;
let storage=true,requested;
const input=controls(p,command);
const pushButton=document.querySelector('[data-hold=push]');
const slideButton=document.querySelector('[data-hold=slide]');
const resize=()=>{
  world.resize(innerWidth,innerHeight,devicePixelRatio||1);
  input.reset();input.layout();dirty=true;
};
function makeCompat(){
  const canvas=document.createElement('canvas');
  canvas.id='world';canvas.ariaLabel='Downhill course';
  $('world').replaceWith(canvas);
  world=new Compat(canvas,course);
}
function loadRenderer(){
  if(world){
    world.dispose();
    const fresh=document.createElement('canvas');
    fresh.id='world';fresh.ariaLabel='Downhill course';$('world').replaceWith(fresh);
  }
  requested=p.renderer;
  try{
    const canvas=$('world');
    const gl=p.renderer!=='canvas'&&!location.search.includes('canvas=1')&&canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    // A software WebGL implementation can take seconds to present a frame.
    const ext=gl&&gl.getExtension('WEBGL_debug_renderer_info');
    const software=ext&&/SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    if(!gl||(p.renderer==='auto'&&software))makeCompat();
    else world=new World(canvas,course);
  }catch(e){console.warn('Switching to Canvas 2D',e);makeCompat()}
  $('world').addEventListener('webglcontextlost',e=>{
    if(e.target!==$('world'))return;
    e.preventDefault();
    if(mode==='play')pause();
    makeCompat();resize();
  });
}
function boot(){
  loadRenderer();
  resize();menu();
  window.addEventListener('resize',resize);
  window.addEventListener('blur',()=>{if(mode==='play')pause();input.reset()});
  document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden&&mode==='play')pause()});
  window.addEventListener('contextmenu',e=>e.preventDefault());
  requestAnimationFrame(tick);
}
function refresh(){
  const i=routeIndex;
  const plunge=course.id==='plunge',clean=plunge&&records.plunge?.clean;
  put('place',String(i+1).padStart(2,'0')+' / '+String(courses.length).padStart(2,'0')+' &nbsp; · &nbsp; '+course.region);
  put('course',course.name);
  $('stats').classList.toggle('plunge',plunge);
  put('stats','<span style="color:'+(clean?'var(--green)':colors[i])+'">'+(clean?icon('check')+'Clean':'<i></i>'+course.level)+(plunge?' · 50% grade':'')+'</span><span>'+icon('road')+length(course.length,true)+'</span><span>'+icon('mountain')+'−'+length(course.drop)+'</span>');
  put('stance',icon('deck')+(p.stance==='regular'?'Regular':'Goofy')+icon('down'));
  put('mode',icon(modes[p.mode][1])+modes[p.mode][0]+icon('down'));
  put('sound',icon(p.muted?'muted':'sound'));
  $('sound').ariaLabel=p.muted?'Enable sound':'Mute sound';
  $('units').textContent=unit();
  $('navigation').hidden=!p.nav;
  $('speed').hidden=!p.hud;
  $('chrono').hidden=!p.hud||p.mode==='free';
  input.layout();dirty=true;
}
function changed(){
  if(requested!==p.renderer){loadRenderer();resize()}
  storage=save('options',p);refresh();
}
function setMode(value){
  mode=value;
  $('home').hidden=value!=='menu';$('hud').hidden=value!=='play';
  $('wreck').hidden=!state.crashed;$('recover').hidden=openingFall();
  input.set(value,state.crashed);last=0;dirty=true;
}
function dismiss(){
  $('shade').hidden=true;screen='';document.activeElement?.blur();
  $('home').inert=false;$('hud').inert=false;
  input.reset();dirty=true;
}
function choose(i){
  routeIndex=(i+courses.length)%courses.length;
  course=courses[routeIndex];p.courseId=course.id;state=start(course);
  world.load(course);dismiss();changed();
}
function menu(){
  audio.silence();state=start(course);dismiss();setMode('menu');refresh();
}
function ride(){
  audio.unlock(mix());
  state=start(course);toastEnd=0;split=0;splits=[];fallTime=0;delta='';previous=records[course.id]||{};
  dismiss();setMode('play');refresh();
  audio.cue('start');instruments({});
}
function pause(){
  if(mode!=='play')return;
  audio.silence();setMode('paused');pausePanel();
}
function pausePanel(){
  dialog('pause','Paused');
  $('content').innerHTML='<h3>'+course.name+' · '+modes[p.mode][0]+'</h3><p>'+length(state.s,true)+' of '+length(course.length,true)+(p.mode==='time'?' &nbsp; · &nbsp; '+time(state.time):'')+'</p>';
  action('Resume',resume,true);action('Setup',()=>command('setup'));action('How to ride',()=>command('help'));
  action('Restart run',ride);action('Choose course',menu);
}
function resume(){
  audio.unlock(mix());dismiss();setMode('play');refresh();
}
function openingFall(){
  return state.crashed&&course.id==='plunge'&&!records.plunge?.attempted;
}
function headToBrienz(){
  choose(courses.findIndex(c=>c.id==='alpine'));
  ride();
}
function remount(){
  resume();getUp();
}
function firstFall(){
  // Stop the clock only after the tumble. The fall stays on this run if
  // the rider gets back up. Only a real finish can earn a course best.
  records.plunge={...previous,attempted:true};
  storage=save('runs',records);
  audio.silence();setMode('paused');dialog('fall','The Plunge');
  const tip=state.s<opening.poles?'Keep the board straight on the drop. Small steering inputs go a long way.':
    state.s<opening.exit?'Brake at the orange poles. Take the first left at about <b>'+speed(opening.entrySpeed)+' '+unit()+'</b>.':
    'You made the first left. Release your slide early to regain grip before the next bend.';
  $('content').innerHTML='<div class="peak"><b class="hero">'+speed(state.topSpeed)+' '+unit()+'</b><span class="eyebrow">Top speed</span></div>'+
    '<p>'+tip+'</p><p>Learn on the gentler slopes of <b>Brienz Pass</b>. You can return to The Plunge anytime.</p>';
  action('Continue to Brienz',headToBrienz,true).focus({preventScroll:true});
  action('Retry the drop',ride);action('Get up here',remount);
}
function getUp(){
  if(mode!=='play'||!state.crashed||fallTime<.58||openingFall())return;
  recover(state,course);audio.cue('recover');$('wreck').hidden=true;input.set('play');message('Back on board',.9);
}
function finish(){
  audio.cue('finish');audio.silence();setMode('finished');
  const trial=p.mode==='time',jam=p.mode==='slide';
  const best=trial?(!previous.time||previous.time>state.time):jam?(!previous.slide||previous.slide<state.slideMeters)&&state.slideMeters>0:false;
  const next={...previous};
  if(best&&trial){next.time=state.time;next.splits=splits}
  if(best&&jam)next.slide=state.slideMeters;
  const plunge=course.id==='plunge';
  const clean=plunge&&!state.crashes;
  if(plunge){
    next.attempted=true;
    if(clean)next.clean=true;
  }
  if(best||plunge){records[course.id]=next;storage=save('runs',records)}
  dialog('finish',clean?'The Plunge cleared':best?'Personal best':'Run complete');
  const rows=[['Top speed',speed(state.topSpeed)+' '+unit()],['Longest slide',length(state.bestSlide)],['Total sliding',length(state.slideMeters)],['Falls',state.crashes||'Clean run']];
  if(trial&&previous.time)rows.unshift(['Previous best',time(previous.time)]);
  if(jam)rows.unshift(['Slide target',length(targets[routeIndex])+(state.slideMeters>=targets[routeIndex]?' · Met':'')]);
  $('content').innerHTML='<h3>'+course.name+' · '+modes[p.mode][0]+'</h3><b class="hero">'+(trial?time(state.time):jam?length(state.slideMeters):length(course.length,true))+'</b>'+
    rows.map(([k,v])=>'<div class="result">'+k+'<b>'+v+'</b></div>').join('')+(!storage?'<p>Storage unavailable. Bests last until you close this page.</p>':'');
  if(plunge){
    action('Continue to Brienz',headToBrienz,true).focus({preventScroll:true});
    action('Ride again',ride);
  }else{
    action('Ride again',ride,true);action('Next course',()=>{menu();choose(routeIndex+1)});
  }
  action('Main menu',menu);
}
function dialog(id,title){
  screen=id;$('panel').dataset.screen=id;$('shade').hidden=false;$('home').inert=true;$('hud').inert=true;
  $('title').textContent=title;$('tabs').replaceChildren();$('content').replaceChildren();$('content').scrollTop=0;
  $('close').focus({preventScroll:true});
}
function back(){
  if(screen==='fall')return remount();
  if(screen==='pause')return resume();
  if(screen==='finish')return menu();
  if(mode==='paused')return pausePanel();
  dismiss();
}
function action(title,handler,hot=false,cls='flat'){
  const b=document.createElement('button');b.className=hot?'hot':cls;b.innerHTML=title;b.onclick=handler;
  $('content').append(b);return b;
}
function options(key,title,choices){
  dialog('options',title);
  Object.entries(choices).forEach(([id,[name,art,desc]])=>{
    const on=id===p[key];
    const b=action(icon(on?'check':art)+'<span>'+name+'<small>'+desc+'</small></span>',()=>{
      p[key]=id;changed();dismiss();
    },false,'option'+(on?' on':''));
    b.setAttribute('aria-pressed',String(on));
  });
}
function routeMap(c){
  let h=0,x=0,z=0,pts=[];
  for(let i=0;i<=c.length;i+=5){
    h+=5*road(c,i).curve;x+=5*Math.sin(h);z+=5*Math.cos(h);pts.push([x,z]);
  }
  const max=Math.max(...pts.map(v=>Math.abs(v[0]))),sc=Math.min(20/(max||1),4*41/z);
  const path=pts.filter((v,i)=>i%3===0).map(([a,b])=>Math.round(26+a*sc)+','+Math.round(45-b*41/z)).join(' ');
  return '<svg viewBox="0 0 52 50"><polyline points="'+path+'" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round" fill="none"/><circle cx="26" cy="45" r="3" fill="#ff663b"/></svg>';
}
function command(id){
  switch(id){
    case 'prev':return choose(routeIndex-1);
    case 'next':return choose(routeIndex+1);
    case 'route':
      dialog('route','The descents');
      courses.forEach((c,i)=>{
        const pb=records[c.id]||{};
        const hint=p.mode==='time'&&pb.time?'Best '+time(pb.time):p.mode==='slide'&&pb.slide?'Best '+length(pb.slide):c.region;
        action('<b style="color:'+colors[i]+'">0'+(i+1)+'</b><span>'+c.name+(pb.clean?' <em class="cleared">✓ Clean run</em>':'')+'<small>'+c.level+' · '+length(c.length,true)+' · '+hint+'</small></span>'+routeMap(c),()=>choose(i),false,'mapRow'+(routeIndex===i?' on':''));
      });
      break;
    case 'stance':return options('stance','Stance',{
      regular:['Regular','deck','Left foot forward. Turn left for a heelside slide.'],
      goofy:['Goofy','deck','Right foot forward. Turn right for a heelside slide.']
    });
    case 'mode':return options('mode','Ride style',{...modes,slide:['Slide jam','slide','Slide '+length(targets[routeIndex])+' in total on this route. Every on-road slide counts.']});
    case 'setup':dialog('settings','Setup');preferences('Rider',changed,()=>world.backend,back);break;
    case 'help':dialog('help','How to ride');$('content').innerHTML=instructions();action('Got it',back,true);break;
    case 'sound':p.muted=!p.muted;changed();break;
    case 'ride':ride();break;
    case 'pause':pause();break;
    case 'back':back();break;
    case 'confirm':
      if(screen==='fall'||screen==='finish'||screen==='route'){
        const focus=$('content').querySelector('button:focus')||$('content').querySelector('button.on,button.hot');
        focus?.click();
      }
      else back();
      break;
    case 'camera':p.camera={wide:'chase',chase:'low',low:'wide'}[p.camera];changed();message(p.camera+' camera');break;
    case 'recover':getUp();break;
  }
}
function message(str,duration=1.4){toast=str;toastEnd=state.time+duration}
function instruments(ctrl){
  const r=state;
  const drop=course.id==='plunge'&&r.s<opening.turn;
  put('digits',String(r.crashed?0:speed(r.v)));
  const alert=r.skid>.12||r.offroad;
  $('grip').style.cssText='width:'+Math.round(r.grip*100)+'%;background:'+(alert?'var(--hot)':'var(--sun)');
  if(p.nav){
    const turn=course.sections.find(t=>t.curve&&t.to>r.s+Math.max(8,r.v*.7));
    const gap=turn?turn.from-r.s:course.length-r.s;
    const warning=turn&&Math.abs(turn.curve)*r.v*r.v>(p.wheels==='grip'?7:p.wheels==='slide'?5:6)&&(gap<r.v*3||drop&&r.s>=opening.poles);
    const art=turn?gap>135?'forward':turn.curve>0?'turnR':'turnL':'flag';
    $('turn').style.color=warning?'#ff995b':'var(--paper)';
    put('turn',icon(art)+(gap>0?turnDistance(gap):warning?'Slow':'Hold'));
    $('progress').firstElementChild.style.width=(100*r.s/course.length)+'%';
    put('distance',length(course.length-r.s,course.length-r.s>=(p.units==='mi'?160.9344:1000))+' left');
  }
  if(p.mode==='time'){
    put('clock',time(r.time));put('delta',delta|| (previous.time?'PB '+time(previous.time):''));
  }else if(p.mode==='slide'){
    put('clock',length(r.slideMeters));put('delta',r.slideMeters>=targets[routeIndex]?'Target met':'/ '+length(targets[routeIndex]));
  }
  pushButton.classList.toggle('stroke',r.push>.25);
  const checking=!!r.slideDir&&!r.crashed;
  slideButton.classList.toggle('checking',checking);
  if(checking){
    slideButton.style.setProperty('--arc',Math.min(360,Math.round(360*r.slideTime/CARRY))+'deg');
    slideButton.classList.toggle('deep',r.slideTime>=CARRY);
  }
  let status='';
  if(!r.crashed){
    if(p.hints&&drop&&r.s>=opening.poles&&r.v>opening.entrySpeed+.5){
      status=(ctrl.brake||ctrl.slide)?'Slow to '+speed(opening.entrySpeed)+' '+unit():'Brake for the left';
    }
    else if(p.hints&&drop&&r.s>=opening.poles&&(ctrl.slide||ctrl.brake))status='Release to carve';
    else if(r.currentSlide)status=(p.hints&&r.scrub>.2?'Speed check':r.slideType)+' · '+length(r.currentSlide);
    else if(ctrl.slide&&r.v<5)status='Build speed to slide';
    else if(r.offroad)status='Gravel';
    else if(r.skid>.18)status='Running wide';
    else if(toastEnd>r.time)status=toast;
    else if(p.hints&&drop){
      if(r.s<75&&!ctrl.tuck)status='Tuck for speed';
      else if(r.s>=75&&r.s<opening.poles)status='Brake at the orange poles';
    }
    else if(p.hints&&r.time<3.2&&!ctrl.tuck&&!ctrl.push&&!r.pushClock)status='Push for speed';
    else if(p.hints&&r.time<5&&r.v>10&&ctrl.push&&!ctrl.tuck)status='Tuck to cut drag';
    else if(p.hints&&r.time>5&&r.time<8&&r.slideMeters===0)status='Tap to slide · Hold to slow';
  }
  put('notice',status);
}
function advance(dt,ctrl){
  step(state,course,ctrl,p,Math.min(.15,dt));
  if(state.crashed){
    if(!fallTime){
      audio.cue('crash');input.rumble();input.set('play',true);
      $('wreck').hidden=false;$('recover').hidden=openingFall();put('reason',state.reason);
    }
    fallTime+=Math.min(dt,.1);$('recover').disabled=fallTime<.58;
    if(fallTime>=2.15&&openingFall())return firstFall();
    if(fallTime>2.9&&p.autoRecover)getUp();
  }else fallTime=0;
  if(state.s>=course.length*(split+1)/4&&split<3){
    splits.push(state.time);const t=previous.splits?.[split];split++;
    if(p.mode==='time'){
      delta=t!=null?((state.time>t?'+':'')+(state.time-t).toFixed(2)+' s'):'';
      message('Split '+split+' · '+(delta||time(state.time)));audio.cue('split');
    }
  }
  audio.update(Math.min(.1,dt),state,course,mix());
  instruments(ctrl);
  if(state.finished)finish();
}
function tick(now){
  const dt=last?Math.max(0,(now-last)/1000):0;
  last=now;
  const before=mode,ctrl=input.sample(Math.min(dt,.12));
  if(mode==='play'&&before===mode&&dt>0)advance(dt,ctrl);
  const animate=mode==='menu'&&!screen&&p.motion&&now-paint>=1000/24;
  const auto=mode==='play'&&!state.crashed&&!document.hidden&&p.renderer==='auto'&&p.quality==='auto'&&world instanceof World;
  if(pacing.observe(dt,auto)){
    // Leave active pointer capture, the timer and the current run intact.
    world.dispose();makeCompat();
    world.resize(innerWidth,innerHeight,devicePixelRatio||1);
    message('Lightweight graphics',1.65);
  }
  if(dirty||mode==='play'||animate){
    try{world.draw(state,p,mode==='menu'?Math.min(.1,(now-paint)/1000):dt,mode)}
    catch(e){
      if(world instanceof Compat)throw e;
      console.warn('Graphics fallback',e);world.dispose();makeCompat();resize();world.draw(state,p,dt,mode);
    }
    dirty=false;paint=now;$('loading').hidden=true;
  }
  requestAnimationFrame(tick);
}
for(const id of ['prev','next','route','mode','stance','setup','help','sound','ride','pause','recover'])$(id).onclick=()=>command(id);
$('close').onclick=back;
$('shade').onclick=e=>{if(e.target===$('shade'))back()};
let swipe;
$('home').onpointerdown=e=>{swipe=e.target.closest('button')?null:[e.clientX,e.clientY]};
$('home').onpointerup=e=>{
  if(swipe&&Math.abs(e.clientX-swipe[0])>54&&Math.abs(e.clientY-swipe[1])<70)choose(routeIndex+Math.sign(swipe[0]-e.clientX));
  swipe=null;
};
boot();
