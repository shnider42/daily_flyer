'use strict';
(()=>{
const $=s=>document.getElementById(s), audio=KirbySound;
const load=k=>{try{return Number(localStorage.getItem('dfe-kirby-'+k))||0}catch(e){return 0}};
const save=(k,v)=>{try{localStorage.setItem('dfe-kirby-'+k,v)}catch(e){}};
let muted=!!load('muted'),best=load('best'),device=matchMedia('(pointer: coarse)').matches?'touch':'keys',mode='menu',game,
    frozen=0,acc=0,prevTime=0,t=0,coverTime=0,controls={},keys=new Set(),pointers=new Map(),actions={};
const keymap={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',KeyX:'swat',KeyJ:'swat',KeyZ:'nap',KeyK:'nap',ShiftLeft:'run',ShiftRight:'run'};
const txt=(el,s)=>{if($(el).textContent!==s)$(el).textContent=s};
function setDevice(d){
  device=d;document.body.classList.toggle('touch',device==='touch');
  const pairs=device==='pad'?[['LS','Move'],['A','Jump'],['X','Swat'],['B','Fake sleep'],['RT','Sprint']]:[['A D','Move'],['Space','Jump'],['X','Swat'],['Z','Fake sleep'],['Shift','Sprint']];
  $('keyboard').innerHTML=pairs.map(([keys,desc])=>'<span>'+keys.split(' ').map(v=>'<kbd>'+v+'</kbd>').join('')+' '+desc+'</span>').join('');
}
function unlock(){audio.unlock()}
function sound(){
  audio.mute(muted);$('sound').setAttribute('aria-label',muted?'Turn on sound':'Mute sound');$('sound').querySelector('use').setAttribute('href',muted?'#silent':'#speaker');
}
function toggleSound(){muted=!muted;sound();save('muted',+muted);if(!muted){unlock();audio.fx('meow')}}
$('sound').onclick=toggleSound;
function clear(){
  pointers.clear();keys.clear();controls={};acc=0;
  document.querySelectorAll('#touch .hit').forEach(b=>b.classList.remove('hit'))
}
function screen(next){
  clear();mode=next;
  const play=next==='play',title=next==='menu';
  $('menu').hidden=!title;$('sound').hidden=!(title||play);$('hud').hidden=!play;$('modal').hidden=title||play;
  document.body.classList.toggle('play',play);
  audio.mode(play?'play':next==='end'?'end':title?'menu':'pause');
  if(!play)audio.alert(0);
  if(title){$('record').hidden=!best;txt('best','$'+best);View.menu(coverTime)}
  if(play){View.render(game,0,device==='touch');hud()}
  if(!title&&!play)$('card').scrollTop=0;
  document.activeElement?.blur();
}
function start(night=1){
  unlock();game=Apartment.game(night,audio.fx);frozen=0;screen('play');audio.fx('meow')
}
function dialog(state,over,title,body,primary,secondary,home){
  txt('overline',over);txt('heading',title);$('detail').innerHTML=body;
  for(let [id,opt] of [['go',primary],['more',secondary],['home',home?['Main menu',()=>screen('menu')]:null]]){
    $(id).hidden=!opt;if(opt){txt(id,opt[0]);$(id).onclick=()=>{unlock();audio.fx('tap');opt[1]()}}
  }
  screen(state);
}
function rows(list){return list.map(([k,v])=>'<div class="row"><strong>'+k+'</strong><span>'+v+'</span></div>').join('')}
function help(back=false){
  const touch=device==='touch',pad=device==='pad';
  const list=[
    ['Move',touch?'Hold an arrow to sprint':pad?'Left stick · RT to sprint':'A / D or arrows · Hold to sprint'],
    ['Jump',(touch?'Up arrow':pad?'A':'Space')+' · Twice for high shelves'],
    ['Swat',(touch?'Paw':pad?'X':'X')+' · Tap for each nudge'],
    ['Fake sleep',(touch?'Zzz':pad?'B':'Z')+' · Move to wake up']
  ];
  dialog('help',back?'On pause':'3 AM  /  The apartment','How to play',
    '<p>Break as much as you can before <b>6 AM</b>. A crash wakes the human. Get out of sight or play asleep until they leave.</p>'+rows(list)+
    '<p>Land on the bed and sprint over the sleeper for <b>+$150</b>. Watch for foil and sticky putty as the human wises up.</p>',
    back?['Resume',resume]:['Play',()=>start()],back?['Back',pause]:['Back',()=>screen('menu')],false)
}
const defenses=['No defenses yet','Foil rattles underfoot','Foil and museum putty','Foil, putty and night lights'];
function pause(){
  if(!game||game.ended)return;
  dialog('pause','Night '+game.night+'  /  '+Apartment.rooms[Apartment.room(game.p.x)],'Paused',
    rows([['Damage','$'+game.score],['Broken',game.broken+' / '+game.items.length],['Human fooled',game.fooled===1?'Once':game.fooled+' times'],['Bed sprints',game.zoom]])+
    '<p>'+defenses[game.defense]+'</p>',['Resume',resume],['How to play',()=>help(true)],true)
}
function resume(){unlock();screen('play')}
function finish(){
  let g=game,won=g.ended==='dawn',caught=g.ended==='caught',record=won&&g.score>best;
  if(record){best=g.score;save('best',best)}
  const title=caught?'Kirby, NO.':won?(g.broken===g.items.length?'Total wreck!':'Got away with it!'):'Too well behaved.';
  const comment=caught?'Caught in the act. Try faking sleep as soon as the human gets close.':won? (record?'New best night! ':'')+'Next up, '+['foil on the floor.','sticky valuables.','brighter night lights.','a faster human.'][Math.min(3,g.night-1)]:'Even one broken glass counts. Swat twice near the first one.';
  dialog('end','Night '+g.night+'  /  '+(caught?'Busted':g.broken===g.items.length?'All clear':'6 AM'),title,
    '<div class="total">$'+g.score+'</div>'+rows([['Broken',g.broken+' / '+g.items.length],['Best chain','×'+g.topChain],['Human fooled',g.fooled===1?'Once':g.fooled+' times'],['Bed sprints',String(g.zoom)]])+'<p>'+comment+'</p>',
    [won?'Night '+(g.night+1):'Try again',()=>start(g.night+(won?1:0))],null,true);
  audio.fx(won?'win':'caught')
}
$('start').onclick=()=>start();$('help').onclick=()=>{unlock();help()};$('pause').onclick=pause;
function hud(){
  const g=game,{p,h}=g;
  let minutes=180+Math.floor(Math.min(1,g.t/g.limit)*180);
  txt('night','Night '+g.night);txt('time',Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')+' AM');
  if($('amount').textContent!=='$'+g.score){txt('amount','$'+g.score);$('score').classList.remove('pop');void $('score').offsetWidth;$('score').classList.add('pop')}
  let dir=p.x>h.x?'← ':'',end=p.x<h.x?' →':'';
  let status=Apartment.rooms[Apartment.room(p.x)]+'  ·  Human asleep',kind='',progress=h.notice;
  if(h.state==='doubt'){status='Stay asleep…';kind='safe check';progress=Math.min(1,h.timer/(1.85+Math.min(.9,(g.night-1)*.16)))}
  else if(h.notice>.001){status='Spotted!  Fake sleep'+(device==='touch'?' · Zzz':device==='pad'?' · B':' · Z');kind='danger'}
  else if(h.state==='rise'){status=dir+'Waking up!'+end;kind='warn'}
  else if(h.state==='return'){status='Going back to bed';kind='safe'}
  else if(h.state!=='sleep'){status=dir+(h.state==='search'?'Looking around':Math.abs(p.x-h.x)<520?'Human nearby!':'Investigating')+end;kind='warn'}
  if(g.ended==='caught'){status='Caught!';kind='danger'}
  txt('status',status);if($('sense').className!==kind)$('sense').className=kind;
  $('danger').style.transform='scaleX('+progress+')';
  const touch=device==='touch',pad=device==='pad',swat=touch?'the paw':'X',jmp=touch?'Jump':pad?'A':'Space';
  let hint='';
  if(g.ended)hint='';
  else if(g.tipTime>0)hint=g.tip;
  else if(p.nap)hint=h.state==='doubt'?'Don’t move…':'Move to wake up';
  else if(g.showHelp&&g.target&&g.target.i===1)hint='Tap '+swat+' to nudge the glass';
  else if(g.showHelp&&g.target)hint='Tap '+swat+' to push it off';
  else if(p.y>=570&&g.t<24)hint='Tap '+jmp+' twice to reach high shelves';
  else if(p.x>2110&&h.state==='sleep'&&!g.zoom)hint='Sprint across the bed for +$150';
  else if(g.t<25&&h.state==='sleep'&&!g.target)hint='Hold '+(touch?'an arrow':'a direction')+' to sprint';
  txt('tip',hint);
  document.querySelector('[data-act=nap]').classList.toggle('sleep',p.nap||p.napping);
  audio.alert(h.state==='sleep'?0:h.state==='return'?.14:.51+.48*h.notice)
}
function press(a){
  if(mode!=='play'||game.ended)return;
  game.input(a)
}
function padNav(){
  const p=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);
  if(!p){controls={};return}
  const b=i=>p.buttons[i]?.pressed,now={left:p.axes[0]<-.29||b(14),right:p.axes[0]>.29||b(15),jump:b(0),swat:b(2),nap:b(1),run:b(7)||b(5),pause:b(9)};
  for(let a in now)if(now[a]&&!controls[a]&&a!=='run'){
    if(device!=='pad')setDevice('pad');
    if(mode==='play'){if(a==='pause')pause();else press(a)}
    else if(mode==='menu'){if(a==='jump'||a==='pause')start();else if(a==='swat')help()}
    else if(a==='jump'||a==='pause')$('go').click();
    else if(a==='nap')($('more').hidden?$('home'):$('more')).click();
  }
  controls=now
}
function back(){
  if(mode==='play')pause();else if(mode==='pause')resume();else if(mode==='help')$('more').click();else if(mode==='end')screen('menu')
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Escape'){if(!e.repeat)back();return}
  if(e.code==='KeyM'){if(!e.repeat)toggleSound();return}
  if(mode!=='play'){
    if((e.code==='Enter'||e.code==='Space')&&!e.repeat&&document.activeElement.tagName!=='BUTTON'){
      e.preventDefault();if(device!=='keys')setDevice('keys');(mode==='menu'?$('start'):$('go')).click()
    }
    return
  }
  if(e.code==='KeyP'){if(!e.repeat)pause();return}
  let act=keymap[e.code];if(!act)return;
  e.preventDefault();if(e.repeat)return;
  if(device!=='keys')setDevice('keys');keys.add(e.code);press(act)
});
window.addEventListener('keyup',e=>keys.delete(e.code));
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&device!=='touch')setDevice('touch');
  if(e.target.closest('button'))unlock()
},{passive:true});
function bind(id,button){
  const old=pointers.get(id);
  if(old===button)return;
  pointers.delete(id);if(old&&![...pointers.values()].includes(old))old.classList.remove('hit');
  if(button){pointers.set(id,button);button.classList.add('hit');press(button.dataset.act)}
}
for(let button of document.querySelectorAll('#touch button')){
  button.onpointerdown=e=>{
    if(mode!=='play')return;
    e.preventDefault();button.setPointerCapture(e.pointerId);bind(e.pointerId,button)
  };
  button.onpointermove=e=>{
    if(mode!=='play'||!e.buttons||!button.hasPointerCapture(e.pointerId)||!button.closest('#move'))return;
    const next=document.elementFromPoint(e.clientX,e.clientY)?.closest('#move button');
    if(next)bind(e.pointerId,next);
    else if(e.clientY<button.getBoundingClientRect().top-20)bind(e.pointerId,null)
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>bind(e.pointerId,null)
}
function held(a){
  if(controls[a])return true;for(let k of keys)if(keymap[k]===a)return true;
  for(let b of pointers.values())if(b.dataset.act===a)return true;
  return false
}
function loseFocus(){if(mode==='play'){if(game.ended)finish();else pause()}clear();prevTime=0}
window.addEventListener('blur',loseFocus);document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus()});
function resize(){View.resize();if(mode==='menu'||!game)View.menu(coverTime);else View.render(game,0,device==='touch')}
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',clear);
function frame(time){
  let dt=prevTime?Math.min(.075,(time-prevTime)/1000):0;prevTime=time;
  if(!document.hidden){
    padNav();
    if(mode==='menu'){
      if(time-t>=1000/36){coverTime+=Math.min(.08,(time-t)/1000);t=time;View.menu(coverTime)}
    }else if(mode==='play'){
      if(!game.ended){
        const dir=Number(held('right'))-Number(held('left')),sprint=held('run');
        acc+=dt;while(acc>=1/120){game.step(1/120,dir,sprint);acc-=1/120}
      }else frozen+=dt;
      View.render(game,dt,device==='touch');hud();
      if(frozen>.67)finish()
    }
  }
  requestAnimationFrame(frame)
}
sound();setDevice(device);View.resize();screen('menu');requestAnimationFrame(frame)
})();
