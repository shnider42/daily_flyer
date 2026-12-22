'use strict';
(()=>{
const $=s=>document.getElementById(s),audio=KirbySound;
const load=k=>{try{return Number(localStorage.getItem('dfe-kirby-'+k))||0}catch(e){return 0}};
const save=(k,v)=>{try{localStorage.setItem('dfe-kirby-'+k,v)}catch(e){}};
const cats=['Kirby','Panda'],humans=['Tom','Krista'],stages=Nights.stages;
let cat=cats[load('cat')]||cats[0],human=humans[load('human')]||humans[0],level=stages[load('level')-1]?.id||1;
const requestedLevel=Number(new URLSearchParams(location.search).get('level'));
if(stages[requestedLevel-1])level=requestedLevel;
let muted=!!load('muted'),best=load('best'),device=matchMedia('(pointer: coarse)').matches?'touch':'keys',mode='menu',game,
    frozen=0,acc=0,prevTime=0,t=0,coverTime=0,controls={},keys=new Set(),pointers=new Map(),row=2;
const keymap={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',ArrowDown:'drop',KeyS:'drop',KeyE:'meow',KeyC:'walk',KeyX:'swat',KeyJ:'swat',KeyZ:'nap',KeyK:'nap',ShiftLeft:'run',ShiftRight:'run'};
const txt=(el,s)=>{if($(el).textContent!==s)$(el).textContent=s};
const paw=document.querySelector('[data-act=nap]'),call=document.querySelector('[data-act=meow]');
// A thumb can tap an end of the rail or drag continuously from a quiet
// walk into a sprint. Keep the pointer even when the thumb slips past it.
const slider=$('slider'),rail=$('rail'),wrigglers=new Map();
const swatButton=document.querySelector('[data-act=swat]');
let stick=null,scheme=load('arrows')?'arrows':'pad',flipped=!!load('flip');
function updateLayout(){
  $('touch').classList.toggle('arrows',scheme==='arrows');
  $('touch').classList.toggle('flipped',flipped);
  if($('scheme')){
    txt('scheme',scheme==='pad'?'Use arrows':'Use thumb pad');
    txt('flip','Swap sides');
    $('flip').setAttribute('aria-pressed',flipped);
    $('flip').setAttribute('aria-label',flipped?'Move controls on right. Swap sides':'Move controls on left. Swap sides')
  }
}
function settings(){
  $('scheme').onclick=()=>{scheme=scheme==='arrows'?'pad':'arrows';save('arrows',+(scheme==='arrows'));updateLayout();audio.fx('tap')};
  $('flip').onclick=()=>{flipped=!flipped;save('flip',+flipped);updateLayout();audio.fx('tap')};
  updateLayout()
}
function resetStick(){
  stick=null;slider.style.removeProperty('--offset');slider.classList.remove('fast')
}
function steer(e){
  if(!stick||stick.id!==e.pointerId)return;
  const dx=e.clientX-stick.mid,amount=Math.min(1,Math.abs(dx)/stick.radius);
  const dir=amount<(stick.dir?.11:.19)?0:Math.sign(dx);
  if(dir!==stick.dir&&dir)press(dir<0?'left':'right');
  stick.dir=dir;
  stick.sprint=amount>(stick.sprint?.69:.81);
  stick.walk=amount<.58;
  if(e.clientY-stick.y>Math.max(31,stick.radius*.78)&&!stick.down){press('drop');stick.down=true}
  if(e.clientY-stick.y<12)stick.down=false;
  slider.classList.toggle('fast',stick.sprint);
  slider.style.setProperty('--offset',dir*amount*stick.radius*.91+'px')
}
slider.onpointerdown=e=>{
  if(stick||mode!=='play'||game.capture)return;
  e.preventDefault();slider.setPointerCapture(e.pointerId);
  const r=slider.getBoundingClientRect();
  stick={id:e.pointerId,mid:r.left+r.width/2,radius:r.width*.30,y:e.clientY,dir:0};
  steer(e)
};
slider.onpointermove=steer;
slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=e=>{if(stick?.id===e.pointerId)resetStick()};
// Accept separate taps with two thumbs or a short one-thumb scrubbing motion.
// Count reversals, never pointer repeats or an unmoving long press.
rail.onpointerdown=e=>{
  if(mode!=='play'||game.capture?.stage!=='snuggle')return;
  e.preventDefault();rail.setPointerCapture(e.pointerId);
  const side=Number(e.target.closest('[data-side]')?.dataset.side)||0;
  wrigglers.set(e.pointerId,{x:e.clientX,side});
  if(side)press(side<0?'left':'right')
};
rail.onpointermove=e=>{
  const drag=wrigglers.get(e.pointerId);
  if(!drag||mode!=='play'||game.capture?.stage!=='snuggle')return;
  const d=e.clientX-drag.x,side=Math.sign(d);
  if(side===drag.side)drag.x=e.clientX;
  else if(Math.abs(d)>22){
    drag.x=e.clientX;drag.side=side;press(side<0?'left':'right')
  }
};
rail.onpointerup=rail.onpointercancel=rail.onlostpointercapture=e=>wrigglers.delete(e.pointerId);
for(const button of rail.querySelectorAll('button'))button.onclick=e=>{
  if(e.detail===0&&game?.capture?.stage==='snuggle')press(+button.dataset.side<0?'left':'right')
};
function updateCapture(g){
  const a=g.capture,stage=a?.stage||'',hug=stage==='snuggle';
  const hud=$('hud');
  if((hud.dataset.phase||'')!==stage){
    clear();hud.dataset.phase=stage;
    hud.classList.toggle('captured',!!a);hud.classList.toggle('hugging',hug);
    $('tug').hidden=!hug;
    if(hug)$('stitches').innerHTML='<i></i>'.repeat(a.needed)
  }
  if($('lives').dataset.used!==String(g.catches)){
    $('lives').dataset.used=g.catches;
    $('lives').setAttribute('aria-label',(3-g.catches)+' of 3 chances left');
    Array.from($('lives').children).forEach((el,i)=>el.classList.toggle('gone',i>=3-g.catches))
  }
  if(hug){
    txt('wiggleHint',device==='touch'?'Swipe back and forth or tap the arrows':device==='pad'?'Rock the stick left and right':'Alternate A and D or ← and →');
    for(let b of rail.querySelectorAll('button'))b.classList.toggle('next',+b.dataset.side!==a.last);
    Array.from($('stitches').children).forEach((el,i)=>el.classList.toggle('filled',i<a.wiggles));
    $('stitches').setAttribute('aria-label',a.wiggles+' of '+a.needed+' wiggles')
  }
}

function setDevice(d){
  device=d;document.body.classList.toggle('touch',device==='touch');
  const pairs=device==='pad'?[['LS','Move'],['A','Jump'],['↓','Drop'],['X','Swat'],['Y','Meow'],['B','Fake sleep'],['RT','Sprint']]:[['A D','Move'],['Space','Jump'],['S','Drop'],['X','Swat'],['E','Meow'],['Z','Fake sleep'],['Shift','Sprint']];
  $('keyboard').innerHTML=pairs.map(([keys,desc])=>'<span>'+keys.split(' ').map(v=>'<kbd>'+v+'</kbd>').join('')+' '+desc+'</span>').join('');
}
function unlock(){audio.unlock()}
function sound(){
  audio.mute(muted);$('sound').setAttribute('aria-label',muted?'Turn on sound':'Mute sound');$('sound').querySelector('use').setAttribute('href',muted?'#silent':'#speaker');
}
function toggleSound(){muted=!muted;sound();save('muted',+muted);if(!muted){unlock();audio.fx('meow')}}
$('sound').onclick=toggleSound;
function clear(){
  pointers.clear();keys.clear();resetStick();wrigglers.clear();acc=0;
  document.querySelectorAll('#touch .hit').forEach(b=>b.classList.remove('hit'))
}
function screen(next){
  clear();mode=next;
  const play=next==='play',title=next==='menu',setup=next==='setup';
  $('menu').hidden=!title;$('sound').hidden=!(title||play);$('hud').hidden=!play;$('modal').hidden=title||play||setup;
  $('setup').hidden=!setup;
  document.body.classList.toggle('play',play);
  audio.mode(play?'play':next==='end'?'end':title?'menu':'pause');
  if(!play)audio.alert(0);
  if(title||setup){
    game=null;View.release();txt('best','$'+best);$('record').hidden=!best;View.menu(coverTime,cat)
  }
  if(play){View.render(game,0,device==='touch');hud()}
  if(!title&&!play){$('card').scrollTop=0;$('detail').scrollTop=0}
  document.activeElement?.blur()
}
function starCount(n){return (n&1)+((n>>1)&1)+((n>>2)&1)}
function starLine(count){return '★'.repeat(count)+'☆'.repeat(3-count)}
function selectStage(id){
  level=(id+stages.length-1)%stages.length+1;
  const s=stages[level-1],stageBest=load('score'+level),medals=load('stars'+level);
  $('sheet').style.setProperty('--accent',s.color);
  txt('stageInfo','Level '+level+'  ·  '+s.limit+' sec');
  txt('stageName',s.name);
  txt('stageBest',starLine(starCount(medals))+(stageBest?'  $'+stageBest:''));
  // Preserve a returning player's old sprint medal without marking the duck done.
  const complete=level===1?load('duckCover'):medals&4;
  $('mission').querySelector('b').textContent=(complete?'✓ ':'★ ')+s.mission;
  $('mission').querySelector('span').textContent=s.hint;
  for(let b of $('levelButtons').children){
    const n=+b.dataset.level;
    b.setAttribute('aria-pressed',level===n);
    b.querySelector('svg').style.display=load('stars'+n)?'':'none'
  }
  View.postcard($('preview'),level);
  Album.select(level);
  save('level',level)
}
function selectActor(value){
  if(cats.includes(value))cat=value;
  if(humans.includes(value))human=value;
  for(let el of document.querySelectorAll('.team button'))el.setAttribute('aria-pressed',el.dataset.name===cat||el.dataset.name===human);
  save('cat',cats.indexOf(cat));save('human',humans.indexOf(human));
  audio.select(level,cat,human);
  if(value){
    audio.fx(cats.includes(value)?'meow':'tap');
    View.menu(coverTime,cat)
  }
}
function buildPicker(){
  for(const [i,name] of [...cats,...humans].entries()){
    const b=document.createElement('button'),isCat=i<2;
    b.dataset.name=name;b.id='pick'+name;
    b.setAttribute('aria-label',name+', '+['black cat, stealthy','tuxedo cat, fast and aggressive','fast chase','black hair, looks up'][i]);
    b.innerHTML='<canvas width="256" height="248" aria-hidden="true"></canvas><b>'+name+'</b><small>'+['Sneaky','Fast & bold','Fast chase','Looks up'][i]+'</small>';
    const ctx=b.querySelector('canvas').getContext('2d');ctx.scale(2,2);
    (isCat?CatArt.portrait:humanPortrait)(ctx,name,0);
    $(isCat?'cats':'humans').append(b);b.onclick=()=>{row=isCat?0:1;selectActor(name)}
  }
  for(const s of stages){
    const b=document.createElement('button');
    b.dataset.level=s.id;b.id='level'+s.id;
    b.setAttribute('aria-label','Level '+s.id+', '+s.name);
    b.innerHTML=s.id+'<svg class="complete"><use href="#star"/></svg>';
    b.onclick=()=>{row=2;audio.fx('tap');selectStage(s.id)};
    $('levelButtons').append(b)
  }
  $('prev').onclick=()=>{row=2;audio.fx('tap');selectStage(level-1)};
  $('next').onclick=()=>{row=2;audio.fx('tap');selectStage(level+1)};
  $('launch').onclick=()=>start();
  $('cancel').onclick=()=>screen('menu')
}
function setup(){
  unlock();row=2;screen('setup');selectActor();selectStage(level);
  $('setup').scrollTop=0;
  $('medals').innerHTML='<svg><use href="#star"/></svg>'+stages.reduce((n,s)=>n+starCount(load('stars'+s.id)),0)+'/21';
  if(device==='pad')focusRow()
}
function focusRow(){
  $([ 'pick'+cat, 'pick'+human, 'level'+level, 'launch'][row]).focus()
}
function change(direction){
  if(direction==='up')row=(row+3)%4;
  else if(direction==='down')row=(row+1)%4;
  else if(row===0)selectActor(cats[+(cat==='Kirby')]);
  else if(row===1)selectActor(humans[+(human==='Tom')]);
  else {row=2;selectStage(level+(direction==='left'?-1:1));audio.fx('tap')}
  focusRow()
}
function start(n=level){
  level=n;save('level',level);unlock();audio.select(level,cat,human);
  game=Apartment.game(level,audio.fx,cat,human);frozen=0;screen('play');audio.fx('meow');
  prevTime=0
}
function dialog(state,over,title,body,primary,secondary,home){
  txt('overline',over);txt('heading',title);$('detail').innerHTML=body;
  for(let [id,opt] of [['go',primary],['more',secondary],['home',home]]){
    $(id).hidden=!opt;if(opt){txt(id,opt[0]);$(id).onclick=()=>{unlock();audio.fx('tap');opt[1]()}}
  }
  screen(state)
}
function rows(list){return list.map(([k,v])=>'<div class="row"><strong>'+k+'</strong><span>'+v+'</span></div>').join('')}
function help(inGame=false){
  const touch=device==='touch',pad=device==='pad';
  const list=[
    ['Move',touch?(scheme==='pad'?'Slide a little to creep, farther to sprint':'Hold an arrow to sprint'):pad?'Tilt to creep · RT to sprint':'A / D or arrows · C to creep'],
    ['Jump',(touch?'Up arrow':pad?'A':'Space')+' · Twice for high shelves'],
    ['Drop',touch?(scheme==='pad'?'Swipe down on the pad or tap Drop':'Tap Drop'):pad?'D-pad down':'S or down arrow'],
    ['Swat',(touch?'Paw':'X')+' · Tap for each nudge'],
    ['Meow',(touch?'Cat face':pad?'Y':'E')+' · Call the human over'],
    ['Fake sleep',(touch?'Zzz':pad?'B':'Z')+' · Move to wake up'],
    ['Wiggle free',touch?'Slide back and forth or tap ← →':pad?'Rock the stick left and right':'Alternate A / D or ← / →']
  ];
  dialog('help',cat+' vs '+human,'How to play',
    '<p>Break something, pull a prank or grab a goldfish. Stay out of trouble until <b>6 AM</b>. Fake sleep until the human leaves or climb out of sight.</p>'+rows(list)+
    '<p><b>Three chances</b> · The first two times you’re caught, you get carried to bed. Up high, watch out for a squirt of water! Wiggle out to keep playing. The third catch ends the night.</p>'+
    '<p>'+(cat==='Panda'?'Panda, the tuxedo cat, runs faster, jumps higher and swats farther. Sprint and swat to break through putty.':'Kirby, the black cat, is harder to spot. Walk across foil without a sound or duck out of sight to lose attention.')+' '+(human==='Krista'?'Krista wakes faster and checks high shelves.':'Tom is fast on the floor. Climb to lose him.')+'</p>'+
    '<p><b>Pranks</b> · Meow and escape for an extra $75. Swat ankles for $90, bounce on a head for $110, tug a blanket for $125 or sprint over the sleeper for $150.</p>'+
    '<p>Use a new trick in each room. Smashing something or finding a fish resets the payouts.</p>'+
    '<p class="muted">Earn a star for surviving with points, one for all three fish and one for the level challenge. Tap the fish counter to see the map.</p>',
    inGame?['Resume',resume]:['Choose level',setup],inGame?['Back',pause]:['Back',()=>screen('menu')],null)
}
const defenses=['No defenses yet','Foil rattles underfoot','Foil and sticky valuables','Foil, sticky valuables and spotlights'];
function pause(){
  if(!game||game.ended)return;
  const g=game;
  dialog('pause',cat+' vs '+human+'  /  Level '+level,g.stage.name,
    '<canvas id="mapCanvas" width="850" height="324" aria-label="Map showing your cat, the human in red, platforms and remaining fish"></canvas>'+
    '<div class="rooms">'+g.stage.rooms.map((r,i)=>'<span class="'+(Apartment.room(g.p.x)===i?'here':'')+'">'+r+'</span>').join('')+'</div>'+
    '<p><b>'+(g.goals?'✓':'★')+' '+g.stage.mission+'</b><br>'+
    (g.duck?.broken?(g.goals?'Keep out of trouble until dawn.':'The duck is down. Play asleep on the bed.') :g.stage.hint)+
    (g.duck?'<button id="openAlbum"><img src="photos/asleep.jpg" alt="">Kirby’s photos</button>':'')+'</p>'+
    rows([['Score','$'+g.score],['Pranks',g.pranks+' · $'+g.prankPoints],[g.duck?'Knocked down':'Broken',g.broken+' / '+g.items.length],['Goldfish',g.caughtFish+' / 3']])+
    '<p class="muted">'+defenses[g.defense]+' · '+g.catches+'/3 catches</p>'+
    '<div id="padOptions"><button id="scheme"></button><button id="flip"></button></div>',
    ['Resume',resume],['How to play',()=>help(true)],['Change level',setup]);
  if(g.duck)$('openAlbum').onclick=()=>Album.open(g);
  View.map($('mapCanvas'),g);settings()
}
function resume(){unlock();screen('play')}
function finish(){
  const g=game,won=g.ended==='dawn',caught=g.ended==='caught',record=won&&g.score>load('score'+level);
  if(record)save('score'+level,g.score);
  if(won&&g.score>best){best=g.score;save('best',best)}
  const stars=won?1+(g.caughtFish===3?2:0)+(g.goals?4:0):0;
  if(won)save('stars'+level,stars|load('stars'+level));
  if(won&&g.duck&&g.goals)save('duckCover',1);
  const count=starCount(stars),last=level===stages.length;
  const title=caught?cat+', NO!':won?(count===3?'Purrfect night!':last?'Clocked out!':'Got away with it!'):'Too well behaved.';
  const comment=caught?human+' caught you three times. '+(human==='Krista'?'She checks high shelves. Try faking sleep.':'Get above his line of sight or play asleep.'):won? (record?'New level record! ':'')+(last?'Try to earn all 21 stars.':'Next stop · '+stages[level].name):'Even one meow counts. Try calling '+human+' over.';
  dialog('end',g.stage.name+'  /  '+(caught?'Third catch':g.broken===g.items.length?'All clear':'6 AM'),title,
    '<div class="total">$'+g.score+'</div><div class="stars"><b>'+'★'.repeat(count)+'</b>'+'★'.repeat(3-count)+'</div>'+
    rows([['Snuggles escaped',g.escapes],['Pranks',g.pranks+' · $'+g.prankPoints],[g.duck?'Knocked down':'Broken',g.broken+' / '+g.items.length+' · ×'+g.topChain],['Goldfish',g.caughtFish+' / 3'],['Challenge',g.goals?'Complete':g.stage.mission]])+
    '<p>'+comment+'</p>',
    won&&!last?['Level '+(level+1),()=>start(level+1)]:[won?'Play again':'Try again',()=>start()],
    ['Choose level',setup],['Main menu',()=>screen('menu')]);
  audio.fx(won?'win':'caught')
}
$('start').onclick=setup;$('help').onclick=()=>{unlock();help()};$('pause').onclick=pause;$('map').onclick=pause;
function duckHint(g,touch,pad){
  const {p,duck,bed}=g;
  if(!duck||g.goals)return '';
  const jump=touch?'Jump':pad?'A':'Space',swat=touch?'Swat':'X',nap=touch?'Sleep':pad?'B':'Z';
  if(duck.broken){
    if(p.on===bed)return p.nap?'Stay still…':'Tap '+nap+' and stay still';
    if(p.x<bed.x)return 'Double-jump right to bed →';
    return p.x>bed.right?'← Back to bed':p.y>bed.y?'Jump onto the bed':'Drop onto the bed'
  }
  if(duck.fall)return 'Head for the bed →';
  if(g.target===duck)return 'Tap '+swat+' to knock the duck off';
  if(p.on===duck.base)return 'Move closer to the duck';
  if(p.x>duck.base.right)return '← Duck above the couch';
  if(p.x<1040)return 'Find the duck above the couch →';
  if(p.on?.kind==='floor')return 'Tap '+jump+' to climb the couch';
  return 'Jump up to the window trim ↗'
}
function hud(){
  const g=game,{p,h}=g;
  updateCapture(g);
  Album.snapshot(g);
  let minutes=180+Math.floor(Math.min(1,g.elapsed/g.limit)*180);
  txt('night','Level '+g.level);txt('time',Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')+' AM');
  txt('fishCount',g.caughtFish+'/3');
  if($('amount').textContent!=='$'+g.score){txt('amount','$'+g.score);$('score').classList.remove('pop');void $('score').offsetWidth;$('score').classList.add('pop')}
  const dir=p.x>h.x?'← ':'',end=p.x<h.x?' →':'',touch=device==='touch',pad=device==='pad';
  let status=g.stage.rooms[Apartment.room(p.x)]+' · '+human+' asleep',kind='',progress=h.notice;
  if(h.state==='doubt'){status='Stay asleep…';kind='safe check';progress=Math.min(1,h.timer/g.checkTime)}
  else if(h.notice>.001){status=human+' spotted you! '+(touch?'Zzz':pad?'B':'Z');kind='danger'}
  else if(h.state==='rise'){status=dir+human+' is waking up!'+end;kind='warn'}
  else if(h.state==='return'){status=human+' going to bed';kind='safe'}
  else if(h.state!=='sleep'){
    status=dir+human+(h.state==='search'?' searching':Math.abs(p.x-h.x)<520?' nearby!':' investigating')+end;kind='warn';
    if(p.y<570-h.reach){status='Above '+human+'’s view';kind='safe'}
  }
  const a=g.capture;
  if(a){
    const phrases={approach:human+' caught you!',spray:'Out of reach!',fall:'Soaked!',scoop:'Got you!',carry:'Back to bed',settle:'Snuggle time',snuggle:'Snuggle '+g.catches+' of 2',escape:'You’re free!'};
    status=phrases[a.stage];kind=['fall','spray'].includes(a.stage)?'splash':'hug'
  }else if(g.grace>0){status='Safe for '+Math.ceil(g.grace)+'s';kind='safe'}
  else if(g.ended==='caught'){status=cat+', NO!';kind='danger'}
  txt('status',status);if($('sense').className!==kind)$('sense').className=kind;
  $('danger').style.transform='scaleX('+progress+')';
  const swat=touch?'the paw':'X',jmp=touch?'Jump':pad?'A':'Space';
  const objective=duckHint(g,touch,pad);
  let hint='';
  if(a){
    if(a.stage==='carry'||a.stage==='settle')hint=g.catches===1?'Caught once · Two chances left':'Caught twice · Last chance!';
    else if(a.stage==='spray')hint=human+' found the spray bottle!';
  }
  else if(g.ended)hint='';
  else if(h.state==='doubt')hint=g.swatHuman&&!g.paidSwat?'Stay still or tap '+swat+' for a $90 ankle swat':'Don’t move…';
  else if(objective&&g.duck.broken&&p.on===g.bed)hint=objective;
  else if(g.tipTime>0)hint=g.tip;
  else if(p.nap)hint='Move to wake up';
  else if(objective&&(p.x>=1000||g.duck.broken||g.elapsed>=3.4))hint=objective;
  else if(g.swatHuman)hint='Tap '+swat+' to '+(h.state==='sleep'?'steal the blanket':'swat '+human+'’s ankles');
  else if(touch&&stick?.dir&&g.t<14&&h.state==='sleep')hint=p.run?(cat==='Panda'?'Sprint + Swat to smash through putty':'Sprinting'):stick.walk?(cat==='Kirby'?'Sneaking · Quiet on foil':'Walking'):'Push farther to sprint';
  else if(touch&&scheme==='pad'&&g.elapsed<3.4&&g.showHelp)hint='Slide to move · Push farther to sprint';
  else if(g.showHelp&&g.target&&g.elapsed<6.5)hint='Tap '+swat+' to nudge the '+g.target.name.toLowerCase();
  else if(g.elapsed<9&&h.state==='sleep'&&!g.paidMeow)hint='Try '+(touch?'Meow':pad?'Y':'E')+' to wake '+human+' for $35';
  else if(p.y>=570&&g.elapsed<24)hint='Tap '+jmp+' twice to reach high shelves';
  else if(p.x>2110&&h.state==='sleep'&&!g.zoom)hint='Sprint across the bed for +$150';
  else if(g.elapsed<14&&g.level===1&&h.state==='sleep')hint=cat==='Panda'?'Panda hits harder at a sprint':'Kirby is harder to spot at a walk';
  else if(g.elapsed<20&&h.state==='sleep')hint=g.stage.hint;
  else if(g.chainLeft>0&&g.chain>1)hint='×'+g.chain+' chain · '+g.chainLeft.toFixed(1)+'s';
  else if(h.state==='walk'&&Math.abs(h.x-p.x)<315)hint='Jump on '+human+' or fake sleep';
  txt('tip',hint);
  paw.classList.toggle('sleep',p.nap||p.napping);
  const napText=p.nap?'Wake':'Sleep';
  if(paw.lastChild.textContent!==napText)paw.lastChild.textContent=napText;
  const verb=g.swatHuman?(h.state==='sleep'?'Tug':'Swat'):p.run&&cat==='Panda'?'Smash':'Swat';
  if(swatButton.lastChild.textContent!==verb)swatButton.lastChild.textContent=verb;
  swatButton.classList.toggle('hot',!!g.swatHuman&&!g.paidSwat||!!g.duck&&g.target===g.duck);
  paw.classList.toggle('hot',!!g.duck?.broken&&!g.goals&&p.on===g.bed&&!p.nap);
  call.classList.toggle('cool',g.meowCooldown>0);
  const word=g.meowCooldown>0?Math.ceil(g.meowCooldown)+'s':'Meow';
  if(call.lastChild.textContent!==word)call.lastChild.textContent=word;
  audio.alert(a||g.grace>0||h.state==='sleep'?0:h.state==='return'?.14:.51+.48*h.notice)
}
function press(a){
  if(mode!=='play'||game.ended)return;
  game.input(a)
}
function padNav(){
  const p=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);
  if(!p){controls={};return}
  const b=i=>p.buttons[i]?.pressed,now={left:p.axes[0]<-.29||b(14),right:p.axes[0]>.29||b(15),jump:b(0),swat:b(2),nap:b(1),meow:b(3),run:b(7)||b(5),pause:b(9),drop:b(13),up:b(12)||p.axes[1]<-.55,down:p.axes[1]>.55,menu:b(8),walk:Math.abs(p.axes[0])>.29&&Math.abs(p.axes[0])<.58&&!b(7)&&!b(14)&&!b(15)};
  for(let a in now)if(now[a]&&!controls[a]&&a!=='run'&&a!=='walk'){
    if(device!=='pad')setDevice('pad');
    if(Album.navigate(a))continue;
    if(level===1&&a==='swat'&&(mode==='pause'||mode==='setup')){Album.open(game);continue}
    if(mode==='play'){if(a==='pause'||a==='menu')pause();else press(a)}
    else if(mode==='setup'){
      if(a==='jump'||a==='pause')start();
      else if(a==='nap')screen('menu');
      else if(['left','right','up','down','drop'].includes(a))change(a==='drop'?'down':a)
    }else if(mode==='menu'){if(a==='jump'||a==='pause')setup();else if(a==='swat')help()}
    else if(a==='jump'||a==='pause')$('go').click();
    else if(a==='menu'&&!$('home').hidden)$('home').click();
    else if(a==='nap')($('more').hidden?$('home'):$('more')).click();
  }
  controls=now
}
function back(){
  if(mode==='play')pause();else if(mode==='pause')resume();else if(mode==='help')$('more').click();else if(mode==='end'||mode==='setup')screen('menu')
}
window.addEventListener('keydown',e=>{
  if(Album.key(e))return;
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Escape'){if(!e.repeat)back();return}
  if(e.code==='KeyM'){if(!e.repeat)toggleSound();return}
  if(mode==='setup'&&e.code.startsWith('Arrow')){
    e.preventDefault();if(!e.repeat)change(e.code.slice(5).toLowerCase());return
  }
  if(mode==='setup'&&e.code==='Enter'&&!['cancel','firstLook'].includes(document.activeElement.id)){
    e.preventDefault();if(!e.repeat)start();return
  }
  if(mode!=='play'){
    if((e.code==='Enter'||e.code==='Space')&&!e.repeat&&document.activeElement.tagName!=='BUTTON'){
      e.preventDefault();if(device!=='keys')setDevice('keys');(mode==='menu'?$('start'):mode==='setup'?$('launch'):$('go')).click()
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
for(let button of document.querySelectorAll('#touch button:not(#slider)')){
  button.onpointerdown=e=>{
    if(mode!=='play'||game.capture)return;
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
function resize(){View.resize();if(mode==='menu'||!game)View.menu(coverTime,cat);else View.render(game,0,device==='touch')}
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',clear);
function frame(time){
  let dt=prevTime?Math.min(.075,(time-prevTime)/1000):0;prevTime=time;
  if(!document.hidden){
    padNav();
    if(mode==='menu'){
      if(time-t>=1000/36){coverTime+=Math.min(.08,(time-t)/1000);t=time;View.menu(coverTime,cat)}
    }else if(mode==='play'){
      if(!game.ended){
        const dir=stick?stick.dir:Number(held('right'))-Number(held('left')),sprint=stick?stick.sprint:held('run'),walk=stick?stick.walk:held('walk');
        acc+=dt;while(acc>=1/120){game.step(1/120,dir,sprint,walk);acc-=1/120}
      }else frozen+=dt;
      View.render(game,dt,device==='touch');hud();
      if(frozen>.67)finish()
    }
  }
  requestAnimationFrame(frame)
}
buildPicker();sound();updateLayout();setDevice(device);View.resize();screen('menu');requestAnimationFrame(frame)
})();
