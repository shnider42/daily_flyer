import {normalize} from './feed.js';
import {render} from './field.js';
const $=id=>document.getElementById(id);
const ctx=$('field').getContext('2d');
const api='https://site.api.espn.com/apis/site/v2/sports/football/nfl/';
const tonight='401873139';
let event=tonight,game,current,following=true,mode='',frame=0,start=0,duration=6000;
let settled=false;
let checked=0,failed=false,busy=false,nextCheck=0,checkingBoard=0;
let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const q=n=>n>4?'OT'+(n>5?n-4:''):'Q'+n;
const labels={run:'Run',pass:'Pass',incomplete:'Incomplete',interception:'Interception',sack:'Sack',fieldgoal:'Field goal',punt:'Punt',kickoff:'Kickoff',penalty:'Penalty',extra:'Extra point',other:'Play'};
function headline(p){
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
 box.style.setProperty('--uniform',data.abbr==='NE'?'#133866':data.abbr==='KC'?'#ad1635':data.color);
}
function status(){
 const age=checked?Math.floor((Date.now()-checked)/1000):0;
 const final=game?.state==='post',stale=failed||!checked&&game||!final&&age>45;
 const live=game?.state==='in'&&!stale;
 $('status').textContent=stale?game?'Saved replay':'Offline':live?'Live':final?'Final':game?.state==='pre'?'Pregame':'Connecting';
 $('status').className=stale?'warn':live?'on':'';
 if(!stale&&(!following||mode==='catch'||mode==='queue')){
  $('status').textContent=mode==='queue'||mode==='catch'?'Catching up':'Replay';
  $('status').className='';
 }
 $('sync').textContent=stale?'Feed delayed · retrying':!checked?'':final?'Final · game archive':'Checked '+(age<2?'just now':age+'s ago')+' · 15s refresh';
}
function situation(){
 const p=current;
 const after=settled&&p.after&&p.nextTeam;
 $('down').textContent=after?p.nextTeam+' · '+p.after:p.team+' · '+(p.before||labels[p.kind]);
 $('mode').textContent=after?(following?'AFTER PLAY':'REPLAY · AFTER'):mode==='catch'||mode==='queue'?'CATCHING UP':!following||mode==='again'?'REPLAY':'2D RECONSTRUCTION';
}
function panel(){
 status();
 const p=current;
 const replay=!following||mode==='catch'||mode==='queue';
 const selected=replay&&p;
 team('away',game.away,selected?p.awayScore:game.away.score);
 team('home',game.home,selected?p.homeScore:game.home.score);
 $('period').textContent=selected?q(p.period):game.state==='post'?'FINAL':/half/i.test(game.status)?'HALF':game.period?q(game.period):'NFL';
 $('clock').textContent=selected?p.clock:game.state==='post'?'FT':game.clock||'–:–';
 $('source').href='https://www.espn.com/nfl/game/_/gameId/'+game.id;
 $('empty').hidden=!!p;
 if(!p){
  $('down').textContent=game.status;
  $('empty').textContent='Waiting for the first play';
  return;
 }
 const i=index();
 situation();
 $('result').textContent=headline(p);
 $('when').textContent=q(p.period)+' · '+p.clock;
 $('call').textContent=p.text;
 $('prev').disabled=i<=0;
 $('next').disabled=i===game.plays.length-1;
 $('edge').textContent=following&&mode!=='catch'?'Latest':game.state==='in'?'Go live':'Latest';
 $('edge').classList.toggle('active',!following||mode==='catch');
 $('catch').textContent=mode==='catch'?'Stop':'Catch up';
 $('catch').disabled=game.plays.length<2;
 $('again').disabled=false;
 $('edge').disabled=false;
 document.title=game.away.abbr+' '+game.away.score+' – '+game.home.score+' '+game.home.abbr+' | Pocket Broadcast';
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
  row.onclick=()=>{play(p,false);if(matchMedia("(max-width:880px)").matches)document.querySelector('.screen').scrollIntoView({block:'start'})};
  frag.append(row);
 }
 if(!rows.length)frag.append(node('p','No matching plays yet.'));
 root.replaceChildren(frag);
}
function animate(now){
 const ratio=Math.min(1,Math.max(0,(now-start)/duration));
 render(ctx,960,540,current,game,reduced&&mode!=='again'?6:6*ratio);
 $('progress').style.width=(100*ratio)+'%';
 if(ratio<1)frame=requestAnimationFrame(animate);
 else if(mode==='catch'||mode==='queue'){
  const next=game.plays[index()+1];
  if(next)play(next,mode==='queue',mode);
  else{mode='';following=true;settled=true;panel()}
 }else{settled=true;situation()}
}
function play(p,follow=true,how=''){
 cancelAnimationFrame(frame);
 current=p; following=follow; mode=how;settled=false;
 panel();
 list();
 if(!p)return;
 start=performance.now();
 duration=how==='catch'?2450:how==='queue'?4250:6000;
 frame=requestAnimationFrame(animate);
}
$('filter').onchange=()=>{if(game){list();$('list').scrollTop=0}};
$('next').onclick=()=>{if(current)play(game.plays[index()+1]||current,false)};
$('prev').onclick=()=>{if(current)play(game.plays[index()-1]||current,false)};
$('again').onclick=()=>{if(current)play(current,following&&mode!=='catch','again')};
$('edge').onclick=()=>{if(current){play(game.plays.at(-1));$('list').scrollTop=0}};
$('catch').onclick=()=>{
 if(!current)return;
 if(mode==='catch'){play(current,false);return}
 const i=index(),end=game.plays.length-1;
 play(game.plays[i<end?i+1:Math.max(0,end-5)],false,'catch');
};
function apply(g,online){
 if(![g.away.abbr,g.home.abbr].includes('NE'))throw Error('Wrong game');
 if(game?.id===g.id&&game.plays.length&&!g.plays.length)throw Error('Missing plays');
 const same=game?.id===g.id, last=game?.plays.at(-1);
 game=g;
 if(online){checked=Date.now();failed=false}
 if(!same||!current||index()<0){play(g.plays.at(-1));return}
 const i=index();
 if(following&&mode!=='queue'&&last?.id!==g.plays.at(-1)?.id){
  const from=Math.max(i+1,g.plays.length-3);
  if(from<g.plays.length){play(g.plays[from],true,from===g.plays.length-1?'':'queue');return}
 }
 const changed=JSON.stringify(current)!==JSON.stringify(g.plays[i]);
 current=g.plays[i];
 panel();
 if(changed||last?.id!==g.plays.at(-1)?.id){list();if(changed&&settled)render(ctx,960,540,current,game,6)}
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
 if(busy||document.hidden||Date.now()<nextCheck)return;
 busy=true;nextCheck=Date.now()+15000;
 try{
  if(Date.now()>=checkingBoard&&Date.now()>Date.parse('2026-12-22T07:00Z'))await findGame().catch(()=>{checkingBoard=Date.now()+60000});
  const g=normalize(await json(api+'summary?event='+event));
  if(g.id!==event)throw Error('Wrong event');
  apply(g,true);
  if(g.state==='post')nextCheck=Date.now()+120000;
  try{localStorage.setItem('pb.ne.v1',JSON.stringify(g))}catch{}
 }catch(e){
  console.warn('Game feed unavailable',e);
  failed=true;
  if(!game){
   $('empty').textContent='Feed unavailable. Retrying automatically…';
   $('down').textContent='Waiting for ESPN';
  }
 }finally{busy=false;status()}
}
for(const b of document.querySelectorAll('.commands button'))b.disabled=true;
try{
 const saved=JSON.parse(localStorage.getItem('pb.ne.v1'));
 if(saved?.plays.length&&/^\d+$/.test(saved.id)){event=saved.id;apply(saved,false)}
}catch{}
update();
setInterval(()=>{if(!document.hidden){status();update()}},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
window.addEventListener('online',()=>{nextCheck=0;update()});
