import {openArchive} from './archive.js';
import {FOLLOW,REPLAY,CATCHUP,playback,reconcile,recap} from './playback.js';
import {normalize} from './feed.js';
import {render} from './field.js';
const $=id=>document.getElementById(id);
const ctx=$('field').getContext('2d');
const api='https://site.api.espn.com/apis/site/v2/sports/football/nfl/';
const tonight='401873139';
const params=new URLSearchParams(location.search);
const pinned=params.get('game')===tonight;
const requested=params.get('game')?.toLowerCase();
const classic=/^(sb[0-9]{1,3}|tuck)$/.test(requested) ? requested : null;
let closeArchive=null,saved=null;
let event=tonight,game,current,mode=FOLLOW,frame=0,start=0,duration=6000;
let settled=false,withdrawn=false;
let checked=0,failed=false,busy=false,nextCheck=0,checkingBoard=0;
let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const q=n=>n>4?'OT'+(n>5?n-4:''):'Q'+n;
const labels={run:'Run',pass:'Pass',incomplete:'Incomplete',interception:'Interception',sack:'Sack',fieldgoal:'Field goal',punt:'Punt',kickoff:'Kickoff',penalty:'Penalty',extra:'Extra point',other:'Play'};
function headline(p){
 if(p.twoPoint)return p.good?'Two points':'Two-point try failed';
 if(p.kind==='penalty')return p.penalty||'Penalty';
 if(p.kind==='interception'&&p.td)return (p.returnYards?p.returnYards+' yd ':'')+'Interception · TD';
 if(p.kind==='other'&&p.turnover&&/fumble/i.test(p.text))return 'Fumble lost';
 if(p.onDowns)return 'Turnover on downs';
 if(p.penalty&&!p.td&&!p.turnover)return labels[p.kind]+' · Flag';
 let type=p.td?'Touchdown':p.turnover&&p.kind!=='interception'?'Turnover':labels[p.kind];
 if(['fieldgoal','extra'].includes(p.kind))return (p.kind==='fieldgoal'&&p.yards?p.yards+' yd ':'')+type+(p.good?' good':' missed');
 if(p.turnover||['incomplete','other'].includes(p.kind))return type;
 return type+' · '+(p.yards>0&&!['punt','kickoff'].includes(p.kind)?'+':'')+p.yards+' yd';
}
function index(){return game.plays.findIndex(p=>p.id===current?.id)}
function team(id,data,points){
 const box=$(id);
 box.querySelector('b').textContent=data.abbr;
 box.querySelector('small').textContent=data.name;
 box.querySelector('strong').textContent=points;
 if(data.alt)box.style.setProperty('--accent',data.alt);
 box.style.setProperty('--uniform',data.abbr==='NE'?'#133866':data.abbr==='KC'?'#ad1635':data.color);
}
function showSource(){
 $('gameDate').textContent=game.date?new Date(game.date).toLocaleDateString('en-US',{
  month:'short',day:'numeric',year:'numeric',timeZone:game.classic?'UTC':'America/New_York'
 }):'';
 if(!game.classic){
  $('source').href='https://www.espn.com/nfl/game/_/gameId/'+game.id;
  return;
 }
 $('source').href=game.source;
 $('source').textContent='nflverse ↗';
 $('eventTitle').textContent=game.title;
 $('eventPlace').textContent=game.city+' · '+$('gameDate').textContent;
 $('classicTitle').hidden=false;
 $('classicTitle').title=game.venue;
 $('credits').innerHTML='Unofficial 2D reconstruction. Player paths are estimates. Play data adapted from <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
}
function beginArchive(options={}){
 if(game?.state!=='post'||!game.plays.length||closeArchive)return;
 cancelAnimationFrame(frame);
 showSource();
 closeArchive=openArchive({game,team,headline,q,...options,exit(){
  closeArchive=null;
  play(game.plays.at(-1),FOLLOW,true);
  $('list').scrollTop=0;
 }});
}
$('watchAll').onclick=()=>beginArchive({autoplay:true});
function status(){
 if(closeArchive)return;
 $('watchAll').hidden=game?.state!=='post'||!game.plays.length||mode!==FOLLOW;

 const age=checked?Math.max(0,Math.floor((Date.now()-checked)/1000)):0;
 const final=game?.state==='post',stale=failed||(!checked&&!!game)||(!final&&age>45);
 const state=playback({mode,game,behind:current?game.plays.length-1-index():0,stale,settled});
 const set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
 set('status',state.label);
 set('detail',withdrawn?'Play removed · latest shown':state.detail);
 $('watch').dataset.tone=state.tone;
 document.body.dataset.replay=String(mode!==FOLLOW);
 $('edge').hidden=!state.back;
 if(state.back)set('edge',state.back);
 set('sync',game?.classic?game.venue:stale?'Feed delayed · retrying':!checked?'':final?'Final · game archive':'Checked '+(age<2?'just now':age+'s ago')+' · 15s refresh');
}
function situation(){
 const p=current;
 if(settled&&game.state==='post'&&index()===game.plays.length-1){
  $('down').textContent='End of game';$('mode').textContent='FINAL';return;
 }
 const after=settled&&p.after&&p.nextTeam;
 $('down').textContent=after?p.nextTeam+' · '+p.after:p.team+' · '+(p.before||labels[p.kind]);
 $('mode').textContent=after?'AFTER PLAY':settled?'LAST SNAP':'AT SNAP';
}
function panel(){
 status();
 const p=current;
 const selected=mode!==FOLLOW&&p;
 team('away',game.away,selected?p.awayScore:game.away.score);
 team('home',game.home,selected?p.homeScore:game.home.score);
 $('period').textContent=selected?q(p.period):game.state==='post'?'NFL':/half/i.test(game.status)?'HALF':game.period?q(game.period):'NFL';
 $('clock').textContent=selected?p.clock:game.state==='post'?'Final':game.clock||'–:–';
 showSource();
 $('empty').hidden=!!p;
 if(!p){
  $('down').textContent=game.status;
  $('empty').textContent='Waiting for the first play';
  for(const b of document.querySelectorAll('.commands button'))b.disabled=true;
  return;
 }
 const i=index(),count=game.plays.length;
 situation();
 $('result').textContent=headline(p);
 $('when').textContent='Snap · '+q(p.period)+' '+p.clock;
 $('call').textContent=p.summary||p.text;
 $('notes').hidden=!p.summary||p.summary===p.text;
 $('raw').textContent=p.text;
 $('prev').disabled=i<=0;
 $('next').disabled=i===count-1;
 $('catch').textContent=mode===CATCHUP?'Stop':i<count-1?'Catch up':'Last '+Math.min(6,count)+' plays';
 $('catch').disabled=count<2;
 $('again').disabled=false;
 document.title=game.away.abbr+' '+(selected?p.awayScore:game.away.score)+' – '+(selected?p.homeScore:game.home.score)+' '+game.home.abbr+' | '+(selected?'Replay · ':'')+'Pocket Broadcast';
}
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function list(){
 const root=$('list'),filter=$('filter').value;
 const rows=game.plays.filter(p=>filter==='all'||filter==='score'&&p.scoring||p.team===filter).reverse();
 const frag=document.createDocumentFragment();
 for(const p of rows){
  const row=document.createElement('button');
  row.className='item';
  row.setAttribute('aria-current',String(current?.id===p.id));
  const name=node('span',p.team+' · '+headline(p));
  name.append(node('small',p.before||labels[p.kind]));
  if(p.scoring)name.className='points';
  const stamp=node('span',q(p.period)+'  '+p.clock);
  stamp.append(node('time',p.awayScore+' – '+p.homeScore));
  row.append(name,stamp);
  row.onclick=()=>{play(p,REPLAY);if(matchMedia("(max-width:880px)").matches)document.querySelector('.screen').scrollIntoView({block:'start'})};
  frag.append(row);
 }
 if(!rows.length)frag.append(node('p','No matching plays yet.'));
 root.replaceChildren(frag);
}
function animate(now){
 const ratio=Math.min(1,Math.max(0,(now-start)/duration));
 render(ctx,960,540,current,game,reduced&&mode===FOLLOW?6:6*ratio);
 $('progress').style.width=(100*ratio)+'%';
 if(ratio<1){frame=requestAnimationFrame(animate);return}
 settled=true;
 if(mode===CATCHUP){
  const next=game.plays[index()+1];
  if(next){play(next,CATCHUP);return}
  mode=FOLLOW;
  panel();
 }else{status();situation()}
}
function play(p,how=FOLLOW,atEnd=false,removed=false){
 cancelAnimationFrame(frame);
 current=p;mode=how;settled=atEnd;withdrawn=removed;
 $('notes').open=false;
 panel();
 list();
 if(!p)return;
 start=performance.now();
 duration=mode===CATCHUP?2750:6000;
 if(atEnd){
  render(ctx,960,540,p,game,6);
  $('progress').style.width='100%';
 }else{
  $('progress').style.width='0';
  frame=requestAnimationFrame(animate);
 }
}
$('filter').onchange=()=>{if(game){list();$('list').scrollTop=0}};
$('next').onclick=()=>{if(current)play(game.plays[index()+1]||current,REPLAY)};
$('prev').onclick=()=>{if(current)play(game.plays[index()-1]||current,REPLAY)};
$('again').onclick=()=>{if(current)play(current,REPLAY)};
$('edge').onclick=()=>{
 if(closeArchive){closeArchive();return}
 if(current){
  const latest=game.plays.at(-1);
  play(latest,FOLLOW,latest.id===current.id||game.state==='post');
  $('list').scrollTop=0;
 }
};
$('catch').onclick=()=>{
 if(!current)return;
 if(mode===CATCHUP){play(current,REPLAY,true);return}
 const i=recap(index(),game.plays.length);
 if(i!==null)play(game.plays[i],CATCHUP);
};
function apply(g,online){
 if(closeArchive)return;
 if(![g.away.abbr,g.home.abbr].includes('NE'))throw Error('Wrong game');
 if(game?.id===g.id&&game.plays.length&&!g.plays.length)throw Error('Missing plays');
 const same=game?.id===g.id, previous=game;
 const selection=reconcile(g.plays,current?.id,same?mode:FOLLOW);
 game=g;
 if(online){checked=Date.now();failed=false}
 if(!same&&g.state==='post'&&g.plays.length&&params.get('view')!=='final'){
  beginArchive({playId:g.classic?params.get('play'):null,autoplay:params.get('watch')==='1',drive:Number(params.get('drive')),offline:!online});return;
 }
 if(!same||!current||current.id!==selection.play?.id){
  play(selection.play,selection.mode,!online||g.state==='post'&&selection.mode===FOLLOW,selection.withdrawn);
  return;
 }
 const changed=JSON.stringify(current)!==JSON.stringify(selection.play);
 current=selection.play;
 panel();
 if(changed||JSON.stringify(previous.plays)!==JSON.stringify(g.plays)){
  list();
  if(changed&&settled)render(ctx,960,540,current,game,6);
 }
}
async function json(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),11500);
 try{
  const res=await fetch(url,{signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('HTTP '+res.status);
  return await res.json();
 }finally{clearTimeout(timer)}
}
async function findGame(){
 const board=await json(api+'scoreboard');
 const pats=board.events.filter(e=>e.competitions[0].competitors.some(c=>c.team.abbreviation==='NE'));
 const best=pats.find(e=>e.status.type.state==='in')||pats.find(e=>e.status.type.state==='post');
 if(best&&/^\d+$/.test(best.id))event=best.id;
 checkingBoard=Date.now()+120000;
}
async function update(){
 if(closeArchive||busy||document.hidden||Date.now()<nextCheck)return;
 busy=true;nextCheck=Date.now()+15000;
 try{
  if(!pinned&&mode===FOLLOW&&Date.now()>=checkingBoard&&Date.now()>Date.parse('2026-12-22T07:00Z'))await findGame().catch(()=>{checkingBoard=Date.now()+60000});
  const g=normalize(await json(api+'summary?event='+event));
  if(g.id!==event)throw Error('Wrong event');
  apply(g,true);
  if(g.state==='post')nextCheck=Date.now()+120000;
  try{localStorage.setItem('pb.ne.v1',JSON.stringify(g))}catch{}
 }catch(e){
  console.warn('Game feed unavailable',e);
  failed=true;
  if(!game&&saved?.id===event&&saved.plays?.length)apply(saved,false);
  if(!game){
   $('empty').textContent='Feed unavailable. Retrying automatically…';
   $('down').textContent='Waiting for ESPN';
  }
 }finally{busy=false;status()}
}
async function loadClassic(id){
 // Classics never poll ESPN, overwrite the saved live game, or show a substitute.
 document.body.classList.add('classic');
 $('status').textContent='Classics';
 $('detail').textContent='Loading replay…';
 $('empty').textContent='Loading replay…';
 $('down').textContent='Full game replay';
 $('home').querySelector('b').textContent='–';
 $('home').querySelector('small').textContent='';
 $('away').querySelector('b').textContent='–';
 $('away').querySelector('small').textContent='';
 $('story').hidden=true;
 document.querySelector('.feedline').hidden=true;
 $('playlog').hidden=true;
 document.querySelector('.commands').hidden=true;
 try{
  const g=await json('./classics/'+id+'.json');
  if(!g.classic||g.id!==id||!g.plays?.length||g.state!=='post')throw Error('Invalid replay');
  document.querySelector('.commands').hidden=false;
  $('playlog').hidden=false;
  $('story').hidden=false;
  document.querySelector('.feedline').hidden=false;
  apply(g,true);
 }catch(err){
  console.warn('Classic unavailable',err);
  $('empty').hidden=false;
  $('empty').innerHTML='<a class="classicsLink" href="./classics.html">Browse all Classics</a>';
  $('status').textContent='Replay unavailable';
  $('detail').textContent='Check your connection or choose another game.';
 }
}
for(const b of document.querySelectorAll('.commands button'))b.disabled=true;
if(classic){
 loadClassic(classic);
}else{
 try{
  saved=JSON.parse(localStorage.getItem('pb.ne.v1'));
  if(!pinned&&saved?.plays.length&&/^\d+$/.test(saved.id))event=saved.id;
 }catch{}
 update();
 setInterval(()=>{if(!document.hidden){status();update()}},1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
 window.addEventListener('online',()=>{nextCheck=0;update()});
}
