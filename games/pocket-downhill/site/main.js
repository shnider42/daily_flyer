import {$,put,icon} from './icons.js';
import {courses,opening,start,recover,bail,road,CARRY} from './physics.js';
import {goals,earnedGold} from './challenges.js';
import {grid,raceStep} from './race.js';
import {approachImpact,damageReport,openLab,testRider} from './lab.js';
import {terrainFor} from './wreck.js';
import {raceChoices,raceKey,raceTitle,board,place,raceMeter,markers} from './pack-ui.js';
import {World} from './world.js';
import {Compat} from './compat.js';
import {controls} from './controls.js';
import {Pacing} from './pacing.js';
import {RideSound} from './sound.js';
import {settings as p,records,modes,save,time,speed,unit,length,turnDistance,preferences,instructions} from './setup.js';

const audio=new RideSound(),pacing=new Pacing();
const colors=['#ffa36d','#a7ecae','#8ed8ff','#ffcb71','#ffad5d','#ff906c','#98e7ff','#ff8850','#dcc3ff','#eb96ff','#ffb775','#75ffd9','#91e3ff','#ff9a64','#67efe8','#ffcd78','#c2b5ff'];
const targets=[140,65,90,95,125,145,560,575,800,340,195,115,560,290,330,110,630];
const terrain={
  everest:'Three exposed glacier drops',
  vesuvius:'Rapid hairpins along the crater',
  olympus:'Four drops and a double reversal',
  prism:'Orbital causeway · 3 shortcuts',
  cable:'Streetcars and alleys · 2 shortcuts',
  tide:'Reef crossings · 2 shortcuts',
  dam:'Three dam chutes into hairpins',
  bazaar:'Rapid turns in tight market alleys',
  glow:'Two pairs of underwater forks',
  orchard:'Wide bends and two valley cuts',
  storm:'Five crosswinds on exposed ridges'
};
const goalText=c=>goals[c.id]?.label({length,speed,unit});
const zero={effects:0,wind:0,wheelsVolume:0};
const mix=()=>p.muted?zero:p;
// A shared link opens that hill without replacing the rider's saved choice.
const linkedCourse=new URLSearchParams(location.search).get('course');
const linkedIndex=courses.findIndex(c=>c.id===linkedCourse);
let routeIndex=linkedIndex>=0?linkedIndex:Math.max(0,courses.findIndex(c=>c.id===p.courseId));
let course=courses[routeIndex],state=start(course),mode='menu',screen='',world,dirty=true;
let fallTime=0,last=0,paint=0,split=0,splits=[],toast='',toastEnd=0,delta='',previous=null;
let storage=true,requested,pack=[],lastHit=0,tipTimer,halfSpeed=false;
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
  if(new URLSearchParams(location.search).get('series')==='beyond')routePanel('beyond');
  window.addEventListener('resize',resize);
  window.addEventListener('blur',()=>{if(mode==='play')pause();input.reset()});
  document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden&&mode==='play')pause()});
  window.addEventListener('contextmenu',e=>e.preventDefault());
  requestAnimationFrame(tick);
}
function refresh(){
  const i=routeIndex;
  const grade=course.id==='plunge'?50:course.peakGrade,clean=grade&&records[course.id]?.clean;
  put('place',String(i+1).padStart(2,'0')+' / '+String(courses.length).padStart(2,'0')+' &nbsp; · &nbsp; '+course.region+icon('down'));
  put('course',course.name);
  $('route').classList.toggle('mountain',!!course.drops);
  $('stats').classList.toggle('steep',!!grade);
  put('stats','<span style="color:'+(clean?'var(--green)':colors[i])+'">'+(clean?icon('check')+'Clean':'<i></i>'+course.level)+(grade?' · '+grade+'% grade':'')+'</span><span>'+icon('road')+length(course.length,true)+'</span><span>'+icon('mountain')+'−'+length(course.drop)+'</span>');
  put('stance',icon('deck')+(p.stance==='regular'?'Regular':'Goofy')+icon('down'));
  put('mode',icon(modes[p.mode][1])+(p.mode==='race'?'Race · '+p.rivals+' AI':modes[p.mode][0])+icon('down'));
  put('sound',icon(p.muted?'muted':'sound'));
  $('sound').ariaLabel=p.muted?'Enable sound':'Mute sound';
  $('traffic').setAttribute('aria-pressed',String(p.traffic));
  $('traffic').title='Uphill traffic '+(p.traffic?'on':'off')+' (T)';
  $('units').textContent=unit();
  $('navigation').hidden=!p.nav;
  $('speed').hidden=!p.hud;
  $('chrono').hidden=!p.hud||p.mode==='free';
  $('chrono').classList.toggle('racing',p.mode==='race');
  $('draft').hidden=p.mode!=='race';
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
  $('hud').classList.toggle('testing',!!state.test);
  $('recover').textContent=state.test?'Replay':'Get up';
  $('editTest').hidden=!state.test;
  $('slow').hidden=!state.test;
  $('bail').hidden=!!state.test||state.crashed;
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
  audio.silence();state=start(course);pack=[];dismiss();setMode('menu');refresh();
}
function toggleTraffic(){
  p.traffic=!p.traffic;changed();
  const tip=$('trafficTip');
  tip.hidden=false;tip.textContent=p.traffic?'Traffic on · Keep right':'Traffic off';
  clearTimeout(tipTimer);tipTimer=setTimeout(()=>{tip.hidden=true},2200);
}
function lab(){
  if(mode!=='menu')menu();
  openLab(course,dialog,runTest);
}
function runTest(){
  audio.silence();audio.unlock(mix());
  state=testRider(course);pack=state.pack;fallTime=0;toastEnd=0;
  markers(pack);dismiss();setMode('play');refresh();
  put('notice','Crash lab · '+course.name);
}
function ride(){
  audio.unlock(mix());
  state=start(course);toastEnd=0;split=0;splits=[];fallTime=0;delta='';previous=records[course.id]||{};
  pack=grid(course,state,p.mode==='race'?p:{...p,rivals:0});
  state.pack=pack;state.cuts=new Set();markers(pack);
  dismiss();setMode('play');refresh();
  audio.cue('start');instruments({});
}
function pause(){
  if(mode!=='play')return;
  audio.silence();setMode('paused');pausePanel();
}
function pausePanel(){
  if(state.test){
    dialog('pause','Crash lab');
    action('Resume',resume,true);action('Replay',runTest);action('Edit test',lab);action('Main menu',menu);
    return;
  }
  dialog('pause','Paused');
  $('content').innerHTML='<h3>'+course.name+' · '+modes[p.mode][0]+'</h3><p>'+length(state.s,true)+' of '+length(course.length,true)+(p.mode==='time'?' &nbsp; · &nbsp; '+time(state.time):'')+'</p>';
  if(goals[course.id])$('content').insertAdjacentHTML('beforeend','<p><b>★ Gold</b> · '+goalText(course)+' without falling.</p>');
  action('Resume',resume,true);action('Setup',()=>command('setup'));action('How to ride',()=>command('help'));
  action('Restart run',ride);action('Choose course',menu);
  if(pack.length)$('content').insertAdjacentHTML('beforeend',board(state,false));
}
function resume(){
  audio.unlock(mix());dismiss();setMode('play');refresh();
}
function openingFall(){
  return !state.test&&state.crashed&&state.impact?.kind!=='bail'&&course.id==='plunge'&&!records.plunge?.attempted;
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
  if(state.test)return runTest();
  recover(state,course);fallTime=0;
  $('bail').hidden=false;
  audio.cue('recover');$('wreck').hidden=true;input.set('play');message('Back on board',.9);
}
function finish(){
  audio.cue('finish');audio.silence();setMode('finished');
  const trial=p.mode==='time',jam=p.mode==='slide',rank=pack.length?place(state):0;
  const best=trial?(!previous.time||previous.time>state.time):jam?(!previous.slide||previous.slide<state.slideMeters)&&state.slideMeters>0:false;
  const next={...previous};
  if(best&&trial){next.time=state.time;next.splits=splits}
  if(best&&jam)next.slide=state.slideMeters;
  if(rank){
    const key=raceKey(),old=previous.races?.[key]||{};
    next.races={...previous.races,[key]:{wins:(old.wins||0)+(rank===1?1:0),
      best:Math.min(old.best||Infinity,state.time),place:Math.min(rank,old.place||Infinity)}};
  }
  const plunge=course.id==='plunge';
  const clean=(plunge||course.drops)&&!state.crashes;
  if(plunge)next.attempted=true;
  if(clean)next.clean=true;
  const gold=earnedGold(course,state);
  if(gold)next.gold=true;
  if(best||plunge||clean||rank){records[course.id]=next;storage=save('runs',records)}
  dialog('finish',rank?(rank===1?'Race won':'Finished '+rank+' of '+(pack.length+1)):plunge&&clean?'The Plunge cleared':clean&&!previous.clean?'Clean descent':best?'Personal best':'Run complete');
  const rows=[['Top speed',speed(state.topSpeed)+' '+unit()],['Longest slide',length(state.bestSlide)],['Total sliding',length(state.slideMeters)],['Falls',state.crashes||'Clean run']];
  if(trial&&previous.time)rows.unshift(['Previous best',time(previous.time)]);
  if(jam)rows.unshift(['Slide target',length(targets[routeIndex])+(state.slideMeters>=targets[routeIndex]?' · Met':'')]);
  if(course.forks?.length)rows.unshift(['Shortcuts taken',state.cuts.size+' / '+course.forks.length]);
  if(rank)rows.unshift(['Best race time',time(next.races[raceKey()].best)]);
  if(goals[course.id])rows.unshift(['★ Gold',gold?'Earned':!clean?'Finish without a fall':goalText(course)]);
  $('content').innerHTML='<h3>'+course.name+' · '+(rank?raceTitle():modes[p.mode][0])+'</h3><b class="hero">'+(trial||rank?time(state.time):jam?length(state.slideMeters):length(course.length,true))+'</b>'+
    (rank?board(state,true):'')+
    rows.map(([k,v])=>'<div class="result">'+k+'<b>'+v+'</b></div>').join('')+(!storage?'<p>Storage unavailable. Bests last until you close this page.</p>':'');
  if(plunge&&!rank){
    action('Continue to Brienz',headToBrienz,true).focus({preventScroll:true});
    action('Ride again',ride);
  }else{
    action(rank?'Race again':'Ride again',ride,true);action('Next course',()=>{menu();choose(routeIndex+1)});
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
    const b=action(icon(art)+'<span>'+name+'<small>'+desc+'</small></span>',()=>{
      p[key]=id;changed();dismiss();
    },false,'option'+(on?' on':''));
    b.setAttribute('aria-pressed',String(on));
    if(id==='race')raceChoices(changed);
  });
}
function routeMap(c){
  let h=0,x=0,z=0,pts=[[0,0]],left=0,right=0;
  for(let i=0;i<c.length;i+=5){
    const bend=5*road(c,i+2.5).curve;
    x+=5*Math.sin(h+bend*.5);z+=5*Math.cos(h+bend*.5);h+=bend;
    left=Math.min(left,x);right=Math.max(right,x);
    if(i%15===0||i+5>=c.length)pts.push([x,z]);
  }
  const sc=Math.min(42/(right-left||1),6*41/z),startX=26-(left+right)*sc/2;
  const path=pts.map(([a,b])=>(startX+a*sc).toFixed(1)+','+(45-b*41/z).toFixed(1)).join(' ');
  return '<svg aria-hidden="true" viewBox="0 0 52 50"><polyline points="'+path+'" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round" fill="none"/><circle cx="'+startX+'" cy="45" r="3" fill="#ff663b"/></svg>';
}
function routePanel(filterBy='all'){
  dialog('route','The descents');
  for(const [filter,label] of [['all','All '+courses.length],['beyond','New 5'],['extreme','Extreme'],['forks','Splits']]){
    const b=document.createElement('button');
    b.textContent=label;
    b.setAttribute('aria-pressed',String(filter===filterBy));
    b.classList.toggle('on',filter===filterBy);
    b.onclick=()=>routePanel(filter);
    $('tabs').append(b);
  }
  if(filterBy==='beyond'){
    const total=courses.filter(c=>c.series==='beyond'&&records[c.id]?.gold).length;
    $('content').innerHTML='<div class="goalsIntro"><b>★ '+total+' / 5</b> Meet the goal and finish without falling.</div>';
  }
  courses.forEach((c,i)=>{
    if(filterBy==='extreme'&&c.level!=='Extreme'||filterBy==='forks'&&!c.forks?.length||
      filterBy==='beyond'&&c.series!=='beyond')return;
    const pb=records[c.id]||{};
    const race=p.mode==='race'&&pb.races?.[raceKey()];
    const hint=race?race.wins?race.wins+' win'+(race.wins===1?'':'s'):'Best P'+race.place:p.mode==='time'&&pb.time?'Best '+time(pb.time):p.mode==='slide'&&pb.slide?'Best '+length(pb.slide):c.region;
    const detail=filterBy==='beyond'?c.level+' · '+c.peakGrade+'%':filterBy!=='all'?c.peakGrade+'% grade':c.level;
    const cuts=filterBy==='forks'?'<small class="cutOrder">'+c.forks.map(f=>
      '<span>'+(f.cut>0?'→':'←')+' '+f.name+'</span>').join('')+'</small>':'';
    const terrainNote=filterBy!=='all'?'<small class="terrain">'+terrain[c.id]+'</small>'+cuts:'';
    const medal=pb.gold?' <em class="cleared gold">★ Gold</em>':pb.clean?' <em class="cleared">✓ Clean run</em>':
      c.series==='beyond'&&filterBy==='all'?' <em class="cleared">New</em>':'';
    const goal=filterBy==='beyond'?'<small class="goal">★ '+goalText(c)+'</small>':'';
    action('<b style="color:'+colors[i]+'">'+String(i+1).padStart(2,'0')+'</b><span>'+c.name+medal+terrainNote+'<small>'+detail+' · '+length(c.length,true)+' · '+hint+'</small>'+goal+'</span>'+routeMap(c),()=>choose(i),false,'mapRow'+(routeIndex===i?' on':''));
  });
  $('content').querySelector('.on')?.scrollIntoView({block:'nearest'});
}
function command(id){
  switch(id){
    case 'prev':return choose(routeIndex-1);
    case 'next':return choose(routeIndex+1);
    case 'route':return routePanel();
    case 'filterNext':case 'filterPrev':{
      if(screen!=='route')return;
      const tabs=[...$('tabs').children];
      const i=tabs.findIndex(b=>b.classList.contains('on'));
      tabs[(i+tabs.length+(id==='filterNext'?1:-1))%tabs.length].click();
      $('tabs').querySelector('.on').focus({preventScroll:true});
      return;
    }
    case 'stance':return options('stance','Stance',{
      regular:['Regular','deck','Left foot forward. Turn left for a heelside slide.'],
      goofy:['Goofy','deck','Right foot forward. Turn right for a heelside slide.']
    });
    case 'mode':return options('mode','Ride style',{...modes,slide:['Slide jam','slide','Slide '+length(targets[routeIndex])+' in total on this route. Every on-road slide counts.']});
    case 'setup':dialog('settings','Setup');preferences('Rider',changed,()=>world.backend,back);break;
    case 'help':dialog('help','How to ride');$('content').innerHTML=instructions();action('Got it',back,true);break;
    case 'sound':p.muted=!p.muted;changed();break;
    case 'lab':case 'editTest':return lab();
    case 'traffic':return toggleTraffic();
    case 'ride':ride();break;
    case 'pause':pause();break;
    case 'back':back();break;
    case 'confirm':
      if(['fall','finish','route','options','pause','pin','lab'].includes(screen)){
        const focus=$('content').querySelector('button:focus')||$('content').querySelector('button.on,button.hot')||(screen==='route'&&$('content').querySelector('button'));
        focus?.click();
      }
      else back();
      break;
    case 'camera':p.camera={wide:'chase',chase:'low',low:'wide'}[p.camera];changed();message(p.camera+' camera');break;
    case 'bail':
      if(mode==='play'&&!screen&&!state.test&&bail(state,course)){
        $('bail').hidden=true;
        fallTime=0;
      }
      break;
    case 'recover':getUp();break;
  }
}
function message(str,duration=1.4){toast=str;toastEnd=state.time+duration}
function instruments(ctrl){
  const r=state;
  if(r.test)return;
  const drop=course.id==='plunge'&&r.s<opening.turn;
  const approach=drop?opening:course.drops?.find(d=>r.s>=d.poles-90&&r.s<d.turn);
  const braking=approach&&r.s>=approach.poles;
  const fork=course.forks?.find(f=>r.s>=f.from-Math.max(65,4.5*r.v)&&r.s<f.to);
  const gust=course.gusts?.find(g=>r.s>=g.from-Math.max(40,1.8*r.v)&&r.s<g.to);
  put('digits',String(r.crashed?0:speed(r.v)));
  const alert=r.skid>.12||r.offroad;
  $('grip').style.cssText='width:'+Math.round(r.grip*100)+'%;background:'+(alert?'var(--hot)':'var(--sun)');
  if(p.nav){
    const turn=course.sections.find(t=>t.curve&&t.to>r.s+Math.max(8,r.v*.7));
    const gap=turn?turn.from-r.s:course.length-r.s;
    const warning=turn&&Math.abs(turn.curve)*r.v*r.v>(p.wheels==='grip'?7:p.wheels==='slide'?5:6)&&(gap<r.v*3||braking);
    const art=turn?gap>135&&!braking?'forward':turn.curve>0?'turnR':'turnL':'flag';
    $('turn').style.color=warning?'#ff995b':'var(--paper)';
    put('turn',icon(art)+(gap>0?turnDistance(gap):warning?'Slow':'Hold'));
    $('progress').firstElementChild.style.width=(100*r.s/course.length)+'%';
    const car=!r.crashed&&r.cars?.find(a=>a.s>=r.s&&a.s-r.s<2.6*(a.v+r.v)&&(!a.lane||!r.lane||a.lane===r.lane));
    $('distance').classList.toggle('oncoming',!!car);
    put('distance',car?icon('car')+turnDistance(car.s-r.s):length(course.length-r.s,course.length-r.s>=(p.units==='mi'?160.9344:1000))+' left');
  }
  if(pack.length)raceMeter(r,course);
  else if(p.mode==='time'){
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
    if(p.hints&&braking&&r.v>approach.entrySpeed+.5){
      const target=speed(approach.entrySpeed)+' '+unit();
      status=(ctrl.brake||ctrl.slide)?'Slow to '+target:drop?'Brake for the left':'Brake · '+target;
    }
    else if(p.hints&&braking&&(ctrl.slide||ctrl.brake))status='Release to carve';
    else if(p.nav&&gust){
      const dir=gust.force>0?'→':'←';
      const cue=r.s<gust.from?'in '+turnDistance(gust.from-r.s):p.hints?'Lean '+(gust.force>0?'left':'right'):'';
      status='<span class="forkCue">Wind '+dir+' <i>'+cue+'</i></span>';
    }
    else if(p.nav&&fork&&r.s<fork.from){
      const cut='<span class="cut">Cut</span>',wide='<span class="wide">Wide</span>';
      status='<span class="forkCue">‹ '+(fork.cut<0?cut:wide)+' <i>'+turnDistance(fork.from-r.s)+'</i> '+(fork.cut>0?cut:wide)+' ›</span>';
    }
    else if(p.nav&&fork&&r.s<fork.from+24)status=r.lane===fork.cut?'<span class="cut">'+fork.name+'</span>':'Wide line';
    else if(p.nav&&fork&&r.s>fork.to-36)status='Merge · '+turnDistance(fork.to-r.s);
    else if(r.currentSlide)status=(p.hints&&r.scrub>.2?'Speed check':r.slideType)+' · '+length(r.currentSlide);
    else if(ctrl.slide&&r.v<5)status='Build speed to slide';
    else if(r.offroad)status='Gravel';
    else if(r.skid>.18)status='Running wide';
    else if(toastEnd>r.time)status=toast;
    else if(p.hints&&drop){
      if(r.s<75&&!ctrl.tuck)status='Tuck for speed';
      else if(r.s>=75&&r.s<opening.poles)status='Brake at the orange poles';
    }
    else if(p.hints&&course.drops){
      if(approach&&!braking)status='Brake at the orange poles';
      else if(r.time<3)status=course.peakGrade+'% grade · '+(course.forks?.length?course.forks.length+' splits':course.drops.length+(course.drops.length===1?' drop':' drops'));
    }
    else if(p.hints&&r.time<3.2&&!ctrl.tuck&&!ctrl.push&&!r.pushClock)status='Push for speed';
    else if(p.hints&&r.time<5&&r.v>10&&ctrl.push&&!ctrl.tuck)status='Tuck to cut drag';
    else if(p.hints&&r.time>5&&r.time<8&&r.slideMeters===0)status='Tap to slide · Hold to slow';
  }
  put('notice',status);
}
function advance(dt,ctrl){
  const wasBumped=state.contact>.3;
  if(state.test)approachImpact(state,course,Math.min(.1,dt));
  else raceStep(state,pack,course,ctrl,p,Math.min(.15,dt));
  if(state.lane){
    const fork=course.forks.find(f=>state.s>=f.from&&state.s<f.to);
    if(fork?.cut===state.lane)state.cuts.add(fork.from);
  }
  if(!wasBumped&&state.contact>.3&&!state.crashed){
    audio.cue('bump');input.rumble(.27,76);
  }
  if(state.crashed){
    const events=state.impact.events;
    if(!fallTime){
      const force=events.blast?1:Math.min(1,.25+.016*state.v+.042*state.impact.normal);
      audio.cue('crash',force,state.impact.kind,events);input.rumble(force,150+170*force);input.set('play',true);
      lastHit=state.time;
      $('bail').hidden=true;$('wreck').hidden=false;$('recover').hidden=openingFall();
      const away={space:'Lost in orbit',water:'Overboard',slope:'Over the edge'};
      put('reason',events.eject?away[terrainFor(course)]:state.reason);
      put('losses',damageReport(events));
      const takeoff=state.impact.kind==='bail';
      put('impactSpeed',speed(state.impact.speed)+' '+unit()+(takeoff?' at takeoff':' at impact'));
    }
    fallTime+=Math.min(dt,.1);$('recover').disabled=fallTime<.58;
    if(fallTime>=(events.eject?5.6:2.8)&&openingFall())return firstFall();
    if(!state.test&&fallTime>(events.eject?5.6:3.3)&&p.autoRecover)getUp();
  }else fallTime=0;
  if(state.s>=course.length*(split+1)/4&&split<3){
    splits.push(state.time);const t=previous.splits?.[split];split++;
    if(p.mode==='time'){
      delta=t!=null?((state.time>t?'+':'')+(state.time-t).toFixed(2)+' s'):'';
      message('Split '+split+' · '+(delta||time(state.time)));audio.cue('split');
    }
  }
  audio.update(Math.min(.1,dt),state,course,mix(),world instanceof Compat);
  instruments(ctrl);
  if(state.finished)finish();
}
function tick(now){
  const elapsed=last?Math.max(0,(now-last)/1000):0;
  const dt=state.test&&halfSpeed?elapsed*.5:elapsed;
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
    if(state.crashed&&mode==='play'){
      const fall=(world.rider||world.sprite?.rider)?.fall;
      if(fall){
        audio.tumble(fall);
        if(fall.strike>.29&&state.time-lastHit>.28){
          input.rumble(fall.strike*.58,85);lastHit=state.time;
        }
      }
    }
    dirty=false;paint=now;$('loading').hidden=true;
  }
  requestAnimationFrame(tick);
}
for(const id of ['prev','next','route','mode','stance','setup','help','sound','ride','pause','bail','recover','lab','editTest','traffic'])$(id).onclick=()=>command(id);
// Non-primary touches may never generate a click. Trigger on contact so
// the rider can still bail while holding a steer or tuck with another thumb.
$('bail').onpointerdown=e=>{
  if(e.pointerType==='touch'){
    e.preventDefault();
    command('bail');
  }
};
$('close').onclick=back;
$('slow').onclick=()=>{halfSpeed=!halfSpeed;$('slow').setAttribute('aria-pressed',String(halfSpeed))};
$('shade').onclick=e=>{if(e.target===$('shade'))back()};
let swipe;
$('home').onpointerdown=e=>{swipe=e.target.closest('button')?null:[e.clientX,e.clientY]};
$('home').onpointerup=e=>{
  if(swipe&&Math.abs(e.clientX-swipe[0])>54&&Math.abs(e.clientY-swipe[1])<70)choose(routeIndex+Math.sign(swipe[0]-e.clientX));
  swipe=null;
};
boot();
