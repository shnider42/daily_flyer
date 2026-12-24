import {drivesFor} from './feed.js';
import {render} from './field.js';
import {Timeline, PLAY_MS, SPEEDS} from './timeline.js';

const $=id=>document.getElementById(id);
const write=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
const pad=n=>String(n).padStart(2,'0');
const time=secs=>Math.floor(secs/60)+':'+pad(secs%60);
const storage={
 get(key){try{return localStorage.getItem(key)}catch{return null}},
 set(key,val){try{localStorage.setItem(key,val)}catch{}}
};

export function openArchive({game,team,headline,q,exit,drive,playId,autoplay=false,offline=false}){
 const ctx=$('field').getContext('2d');
 const plays=game.plays,drives=drivesFor(game);
 const clock=new Timeline(plays.length);
 const key='pb.resume.'+game.id;
 const saved=plays.findIndex(p=>p.id===storage.get(key));
 const club=id=>id===game.away.abbr?game.away:game.home;
 const driveAt=plays.map((_,i)=>drives.findLastIndex(d=>d.index<=i));
 const startDrive=drives[drive-1];
 const startPlay=playId?plays.findIndex(p=>p.id===playId):-1;
 let frame=0,last=null,painted=-1,previous='',active=-1,dragging=false;
 let ready=!startDrive&&startPlay<0&&!autoplay;
 const listeners=new AbortController();
 const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:listeners.signal});
 clock.setSpeed(Number(storage.get('pb.speed')));
 if(startPlay>=0)clock.jump(startPlay);
 else if(startDrive)clock.jump(startDrive.index);
 clock.playing=autoplay;

 document.body.classList.add('archive');
 document.body.dataset.replay='true';
 $('watch').dataset.tone='review';
 $('watchAll').hidden=true;
 $('edge').hidden=false;
 $('edge').textContent='Show final';
 $('playlog').hidden=true;
 $('chapters').hidden=false;
 document.querySelector('.commands').hidden=true;
 $('transport').hidden=false;
 $('empty').hidden=true;
 $('notes').open=false;
 $('speed').replaceChildren(...SPEEDS.map(n=>new Option(n+'×',String(n))));
 $('speed').value=String(clock.rate);
 $('seek').max=String(clock.length);
 $('sync').textContent=offline?'Saved game':'Full game · '+drives.length+' drives';
 $('teamFilter').replaceChildren(new Option('All drives','all'),...[game.away,game.home].map(t=>new Option(t.name,t.abbr)));
 $('drive').replaceChildren(...drives.map((d,i)=>new Option((game.classic?'D':'')+(i+1)+' · '+d.team+' · '+q(d.period)+' '+d.clock,String(i))));
 if(game.moments?.length){
  $('moments').hidden=false;
  const options=game.moments.map(({id,label})=>{
   const index=plays.findIndex(p=>p.id===id);
   const p=plays[index];
   return new Option(q(p.period)+' '+p.clock+' · '+label,String(index));
  });
  $('moments').replaceChildren(new Option('Key plays',''),...options);
  listen($('moments'),'change',()=>{
   const value=$('moments').value;
   if(value!=='')jump(Number(value),true);
   $('moments').value='';
  });
 }
 if(saved>0)$('resume').textContent='Resume at '+q(plays[saved].period)+' '+plays[saved].clock+' · Drive '+(driveAt[saved]+1);

 function chapters(){
  const rows=document.createDocumentFragment();
  drives.forEach((d,i)=>{
   if($('teamFilter').value!=='all'&&$('teamFilter').value!==d.team)return;
   const row=document.createElement('button');
   row.className='item chapter';row.dataset.drive=i;
   row.innerHTML='<span class="num"></span><span class="driveTeam"><b></b><small></small></span><span class="driveTime"></span>';
   row.firstElementChild.textContent=pad(i+1);
   row.querySelector('b').textContent=club(d.team).name;
   row.querySelector('small').textContent=d.count+(d.count===1?' play':' plays');
   row.lastElementChild.textContent=q(d.period)+'  '+d.clock;
   row.setAttribute('aria-label','Drive '+(i+1)+', '+club(d.team).name+', '+q(d.period)+' '+d.clock);
   row.onclick=()=>{
    jump(d.index,true);
    if(matchMedia('(max-width:880px)').matches)document.querySelector('.screen').scrollIntoView({block:'start'});
   };
   rows.append(row);
  });
  $('chapterList').replaceChildren(rows);
  $('chapterList').scrollTop=0;
  selectDrive(driveAt[clock.index]);
 }
 function selectDrive(n){
  active=n;
  $('drive').value=String(n);
  const root=$('chapterList');
  for(const row of root.children)row.setAttribute('aria-current',String(+row.dataset.drive===n));
  const row=root.querySelector('[aria-current=true]');
  if(row){
   const bounds=root.getBoundingClientRect(),item=row.getBoundingClientRect();
   if(item.bottom>bounds.bottom||item.top<bounds.top)root.scrollTop+=item.top-bounds.top;
  }
 }
 function remember(){
  if(!ready)storage.set(key,clock.ended||clock.index===0?'':plays[clock.index].id);
 }
 function updatePanel(){
  const i=clock.index,p=plays[i],revealed=clock.revealed;
  const n=driveAt[i];
  if(n!==active)selectDrive(n);
  const score=clock.scores(plays);
  team('away',game.away,score.away);
  team('home',game.home,score.home);
  write('period',clock.ended?'NFL':q(p.period));
  write('clock',clock.ended?'Final':p.clock);
  write('status',clock.ended?'Replay complete':clock.playing?'Replay':ready?'Full replay':'Paused');
  write('detail','Play '+(i+1)+' of '+plays.length+' · Drive '+(n+1));
  write('toggle',clock.ended?'Watch again':ready?'Watch from kickoff':clock.playing?'Pause':'Play');
  $('backOne').disabled=i===0;
  $('aheadOne').disabled=i===plays.length-1;
  $('restart').hidden=ready||clock.ended;
  $('resume').hidden=!ready||saved<=0;
  const after=revealed&&p.after&&p.nextTeam&&i<plays.length-1;
  const snap=p.kind==='kickoff'?'Kickoff':p.before||'Snap';
  const situation=after?p.nextTeam+' · '+p.after:p.team+' · '+snap;
  write('down',clock.ended?'End of game':situation);
  write('mode',clock.ended?'FINAL':revealed?'AFTER PLAY':'AT SNAP');
  write('when',q(p.period)+' · '+p.clock);
  write('result',revealed?headline(p):p.kind==='kickoff'?'Kickoff':club(p.team).name+' ball');
  const other=p.team===game.away.abbr?game.home:game.away;
  const setup=p.twoPoint?club(p.team).name+' line up for two points.':
   p.kind==='extra'?club(p.team).name+' line up for the extra point.':
   p.kind==='kickoff'?club(p.team).name+' kicking to the '+other.name+'.':
   p.distance?club(p.team).name+' need '+p.distance+(p.distance===1?' yard':' yards')+(/goal/i.test(snap)?' to score.':' for a first down.'):'Ball at '+snap+'.';
  write('call',revealed?p.summary||p.text:setup);
  $('notes').hidden=!revealed||!p.summary||p.summary===p.text;
  if(!revealed)$('notes').open=false;
  write('raw',revealed?p.text:'');
  document.title=(game.classic?game.title+' · ':'')+game.away.abbr+' vs '+game.home.abbr+' · Full replay | Pocket Broadcast';
  $('seek').setAttribute('aria-valuetext','Drive '+(n+1)+', play '+(i+1)+' of '+plays.length+', '+q(p.period)+' '+p.clock);
  if(!dragging)remember();
 }
 function paint(){
  const signature=[clock.index,clock.revealed,clock.playing,clock.ended,ready].join('/');
  if(signature!==previous){previous=signature;updatePanel()}
  write('played',time(Math.floor(clock.position/1000/clock.rate)));
  write('remaining','−'+time(clock.remaining));
  if(!dragging)$('seek').value=String(clock.position);
  const pose=Math.min(6000,clock.elapsed);
  const drawing=clock.index*PLAY_MS+pose;
  if(painted!==drawing){
   painted=drawing;
   render(ctx,960,540,plays[clock.index],game,pose/1000);
   $('progress').style.width=(pose/60)+'%';
  }
 }
 function tick(now){
  frame=0;
  // A sleeping tab or hiccup must never jump across a whole play.
  if(last!==null)clock.advance(Math.min(240,now-last));
  last=now;
  paint();
  if(clock.playing&&!dragging&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 function schedule(){
  cancelAnimationFrame(frame);frame=0;last=null;
  paint();
  if(clock.playing&&!dragging&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 function jump(i,run=clock.playing){
  ready=false;clock.jump(i);clock.playing=run;previous='';schedule();
 }
 function toggle(){
  if(clock.ended){jump(0,true);return}
  ready=false;clock.playing=!clock.playing;schedule();
 }
 listen($('toggle'),'click',toggle);
 listen($('backOne'),'click',()=>jump(clock.index-1));
 listen($('aheadOne'),'click',()=>jump(clock.index+1));
 listen($('restart'),'click',()=>jump(0,true));
 listen($('resume'),'click',()=>jump(saved,true));
 listen($('speed'),'change',()=>{
  clock.setSpeed(Number($('speed').value));
  storage.set('pb.speed',String(clock.rate));
  paint();
 });
 listen($('drive'),'change',()=>jump(drives[+$('drive').value].index,true));
 listen($('teamFilter'),'change',chapters);
 const release=()=>{if(dragging){dragging=false;remember();schedule()}};
 listen($('seek'),'pointerdown',()=>{dragging=true;cancelAnimationFrame(frame)});
 listen($('seek'),'input',()=>{ready=false;clock.seek(+$('seek').value);schedule()});
 listen($('seek'),'change',release);
 listen($('seek'),'blur',release);
 listen(window,'pointerup',release);
 listen(window,'pointercancel',release);
 listen(document,'visibilitychange',()=>{remember();schedule()});
 listen(window,'pagehide',remember);
 listen(document,'keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('select,button,input,summary,a'))return;
  if(e.code==='Space'){e.preventDefault();toggle()}
  if(e.code==='ArrowRight'&&clock.index<plays.length-1){e.preventDefault();jump(clock.index+1)}
  if(e.code==='ArrowLeft'&&clock.index){e.preventDefault();jump(clock.index-1)}
 });
 chapters();schedule();
 return function close(){
  remember();listeners.abort();cancelAnimationFrame(frame);
  $('chapterList').replaceChildren();
  $('playlog').hidden=false;
  $('chapters').hidden=true;
  $('moments').hidden=true;
  $('transport').hidden=true;
  document.querySelector('.commands').hidden=false;
  document.body.classList.remove('archive');
  exit();
 };
}
