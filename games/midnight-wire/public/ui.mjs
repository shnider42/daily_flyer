import {startShift,nextTurn,consult,respond,TALKS} from './engine.mjs';
import {createMap} from './map.mjs';
import {openRoom,savedSeat} from './link.mjs';
import * as audio from './sound.mjs';
import * as view from './views.mjs';

const $=selector=>document.querySelector(selector);
const screen=$('#screen'), dialog=$('#dialog'), notice=$('#notice');
let game=null, room=null, connection=null, chart, page, timed=false;
let deadline=0, timer, noticeTimeout, lastSound, ticker, tickerIndex=0;
const statsKey='mw-stats-v1';
let record={played:0,won:0};
try {
  const data=JSON.parse(localStorage.getItem(statsKey));
  if(data && Number.isSafeInteger(data.played) && Number.isSafeInteger(data.won)) record=data;
}catch{}

function soundLabel(){
  $('#sound').innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3Z"/><path d="${audio.active()?'M15 8q4 4 0 8m3-11q7 7 0 14':'m15 9 6 6m-6 0 6-6'}"/></svg><span>Sound ${audio.active()?'on':'off'}</span>`;
  $('#sound').setAttribute('aria-pressed',String(audio.active()));
}
function toast(text){
  clearTimeout(noticeTimeout);
  const target=dialog.open?$('#dialog .error'):notice;
  (target||notice).textContent=text;
  noticeTimeout=setTimeout(()=>{notice.textContent=''},3500);
}
function show(html,lock=false){
  dialog.innerHTML=(lock?'':'<button class="close" data-do="close" aria-label="Close">×</button>')+html;
  $('#notice').textContent='';
  dialog.dataset.lock=lock?'true':'false';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
dialog.addEventListener('cancel',e=>{if(dialog.dataset.lock==='true')e.preventDefault()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog||dialog.dataset.lock==='true')return;
  const b=dialog.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
});
function refresh(next,html,reset=false){
  const keepMap=next===page&&$('#world');
  const focus=document.activeElement?.closest('[data-do]');
  const priorScroll=window.scrollY;
  if(!keepMap)chart?.destroy();
  if(reset){notice.textContent='';dialog.close()}
  page=next;
  screen.innerHTML=html;
  if(keepMap)$('#world').replaceWith(keepMap);
  else chart=createMap($('#world'));
  const heard=game?.turn.heard||[];
  chart({home:!game,focus:heard.at(-1)??-1,heard,tension:game?.tension??52});
  $('#brand').innerHTML=page==='home'?'ATLAS <small>Foreign Office</small>':'MIDNIGHT <b>WIRE</b>';
  $('#leave').hidden=page==='home';
  $('#footnote').textContent=room?(room.mode==='coop'?'Co-op':'Duel')+'   /   '+room.code:game?'Atlas   /   Orion':'Diplomatic service';
  if(reset){
    window.scrollTo(0,0);
    screen.focus({preventScroll:true});
  }else {
    if(focus&&!focus.isConnected){
      const selector='[data-do="'+focus.dataset.do+'"]'+(focus.dataset.value?'[data-value="'+focus.dataset.value+'"]':'');
      screen.querySelector(selector)?.focus({preventScroll:true});
    }
    window.scrollTo(0,priorScroll);
  }
}
function home(){
  clearInterval(timer);
  clearInterval(ticker);
  game=null;room=null;connection=null;
  $('#offline').hidden=true;
  refresh('home',view.welcome(timed,record),true);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ticker=setInterval(()=>{
      if($('#cable')&&!document.hidden&&!dialog.open){
        tickerIndex=(tickerIndex+1)%TALKS.length;
        $('#cable').textContent=TALKS[tickerIndex].situation;
      }
    },8000);
  }
}
function tick(){
  if(!game?.timed||game.status!=='play')return;
  const sec=Math.ceil((deadline-performance.now())/1000);
  if(sec<=0){soloAction('respond',3);return}
  $('#countdown').textContent=sec+'s';
  $('#countdown').classList.toggle('red',sec<=7);
  if(sec<=5&&lastSound!==sec){audio.play('alert');lastSound=sec}
}
function board(reset){
  clearInterval(ticker);
  refresh('board',view.board(game,room),reset);
  if(game.timed&&game.status==='play'){
    if(reset){
      clearInterval(timer);lastSound=0;deadline=performance.now()+30000;
      timer=setInterval(tick,180);
    }
    tick();
  }
}
function solo(){
  const first=!record.played&&!timed;
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  game=startShift(seed,timed,first);
  board(true);audio.play('line');
}
function feedback(){
  const a=game.history.at(-1);
  audio.play(a.seals||a.after<a.before?'win':'loss');
}
function soloAction(type,i){
  if(type==='consult'){
    if(consult(game,i)){board(false);audio.play('call')}
  }else if(type==='respond'){
    if(!respond(game,i))return;
    clearInterval(timer);
    if(game.status!=='result'){
      record.played++;if(game.status==='accord')record.won++;
      try{localStorage.setItem(statsKey,JSON.stringify(record))}catch{}
    }
    board(true);feedback();
  }else if(type==='next'){
    if(game.status==='result'){nextTurn(game);board(true);audio.play('line')}
    else if(game.status!=='play')solo();
  }
}

function receive(state,first){
  const prev=room;
  room=state;game=state.game;
  if(state.phase==='waiting'){
    clearInterval(ticker);
    refresh('wait',view.waiting(state),true);
    return;
  }
  const reset=first||prev?.phase!==state.phase;
  board(reset);
  if(reset){
    if(state.phase==='play')audio.play('line');
    else feedback();
  }else if(state.game.turn.heard.length!==prev?.game?.turn.heard.length||prev?.recommendation!==state.recommendation) audio.play('call');
}
function connect(start){
  if(connection)return;
  show('<h2 id="dialogTitle">Connecting…</h2><p>Opening a private line.</p><button data-do="cancel" class="secondary">Cancel</button>',true);
  connection=openRoom(start,receive,(text,fatal)=>{
    if(fatal){
      connection=null;
      if(!room){
        show(view.lobby());
        if(start.code)$('#code').value=start.code;
      }else if(room.phase==='end'){
        $('.lower').innerHTML='<p>The other player left or the room closed.</p><button class="primary" data-do="leave">Main menu</button>';
        return;
      }else home();
    }
    toast(text);
  },ok=>{$('#offline').hidden=ok});
}
function invite(){
  const url=new URL(location.href);
  url.hash='join='+room.code;
  return url.href;
}
async function share(native){
  const url=invite();
  if(native && navigator.share){
    try{await navigator.share({title:'Midnight Wire',url});return}
    catch(err){if(err.name==='AbortError')return}
  }
  try {await navigator.clipboard.writeText(url);toast('Invite link copied.')}
  catch {
    if(page!=='wait')return;
    show('<h2 id="dialogTitle">Invite link</h2><p>Copy this link to send to a friend.</p><input readonly aria-label="Invite link" id="invite">');
    $('#invite').value=url;$('#invite').select();
  }
}
function leave(){
  connection?.close();home();
}
function route(){
  const invite=/^#join=([A-Z0-9]{6})$/i.exec(location.hash)?.[1].toUpperCase();
  const seat=savedSeat();
  if(invite)history.replaceState({},'',location.pathname+location.search);
  if(seat&&(!invite||invite===seat.code))connect(seat);
  else if(invite){
    show(view.invitation());
    $('#code').value=invite;
    $('#join button').focus();
  }
}
function perform(action,value){
  audio.unlock();
  if(action!=='sound')audio.play('click');
  switch(action){
    case 'solo':solo();break;
    case 'speed':
      timed=!timed;
      $('.switch').setAttribute('aria-pressed',String(timed));break;
    case 'multi':show(view.lobby());break;
    case 'coop':case 'duel':connect({mode:action});break;
    case 'share':case 'copy':share(action==='share');break;
    case 'guide':show(view.guide());break;
    case 'log':show(view.transcript(game,room));break;
    case 'close':dialog.close();break;
    case 'sound':audio.toggle();soundLabel();break;
    case 'cancel':case 'confirm':leave();break;
    case 'leave':
      if(room?.phase==='end'||room?.phase==='waiting'||(!room&&game&&!['play','result'].includes(game.status)))leave();
      else show(`<h2 id="dialogTitle">Leave the talks?</h2><p>${room?'This will close the room for both players.':'This game will end without a result.'}</p><div class="actions"><button class="primary" data-do="close">Stay</button><button class="secondary" data-do="confirm">Leave</button></div>`);
      break;
    case 'consult':case 'respond':case 'recommend':case 'next':
      if(!game)break;
      if(game.timed && game.status==='play' && performance.now()>=deadline){tick();break}
      if(room){
        if(action==='recommend'&&value===room.recommendation)value=null;
        connection?.send(action==='next'?'ready':action,value);
      }else soloAction(action,value);
      break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(!b||b.disabled)return;
  perform(b.dataset.do,b.dataset.value!=null?Number(b.dataset.value):undefined);
});
document.addEventListener('submit',e=>{
  e.preventDefault();audio.unlock();
  const code=$('#code').value.trim().toUpperCase();
  if(!/^[A-Z0-9]{6}$/.test(code)){toast('Enter the six characters of the room code.');return}
  connect({code});
});
document.addEventListener('keydown',e=>{
  if(dialog.open||e.repeat||e.metaKey||e.altKey||e.ctrlKey||!game)return;
  let target;
  if(/^[1-3]$/.test(e.key))target=$('.decision[data-value="'+(+e.key-1)+'"]');
  if(e.key==='Enter'&&!e.target.closest('button'))target=$('[data-do="next"]');
  if(target){e.preventDefault();target.click()}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){connection?.refresh();tick()}});
window.addEventListener('hashchange',()=>{if(!room&&!game&&!connection)route()});
soundLabel();home();route();
