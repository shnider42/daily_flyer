import {liveries} from './car.js';
import {tracks} from './tracks.js';
const $=id=>document.getElementById(id);
const valid=code=>/^[A-HJ-NP-Z2-9]{5}$/.test(code);
export const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function inviteCode(){
 const url=new URL(location.href);
 if(!url.searchParams.has('room'))return '';
 const code=url.searchParams.get('room').trim().toUpperCase();
 url.searchParams.delete('room');
 history.replaceState(null,'',url);
 return valid(code)?code:''
}
const named=l=>'#'+l.number+' '+l.name;
const selector=(id,label,val,choices,locked=false,unavailable=[])=>'<label>'+label+'<select id="'+id+'" '+(locked?'disabled':'')+'>'+choices.map(([k,title])=>'<option value="'+k+'" '+(k===val?'selected ':'')+(unavailable.includes(k)?'disabled':'')+'>'+safe(title)+'</option>').join('')+'</select></label>';
const numbered=(len,base=0)=>Array.from({length:len},(_,i)=>[base+i,base+i]);
export function roomForms({open,cfg,load,store,connect,leave}){
 function entry(code='',error=''){
  const invited=valid(code);
  open('online',invited?'Join room '+code:'Multiplayer',
   '<div class="online"><p>'+(invited?'Join the host’s race and pick your livery in the lobby.':'Race with 2–4 drivers. Add AI opponents in the lobby.')+'</p>'+
   '<label>Driver name<input id="alias" aria-label="Driver name" maxlength="16" value="'+safe(load('alias','Driver'))+'" autocomplete="off" enterkeyhint="done"></label>'+
   (invited?'':'<p class="chosen">'+named(liveries[cfg.car])+' · '+tracks[cfg.track].name+' · '+cfg.laps+' lap'+(cfg.laps===1?'':'s')+'</p>'+
   '<button class="go" id="hostRoom">Create room</button>')+
   '<form class="join" id="joinRoom"><input id="joinCode" aria-label="Room code" value="'+safe(code)+'" autocomplete="off" placeholder="Room code" maxlength="5" autocapitalize="characters" spellcheck="false"><button class="'+(invited?'go':'secondary')+'">Join room</button></form>'+
   '<p class="roomError" role="alert" id="roomError">'+safe(error)+'</p></div>');
  const driver=()=>{
   const name=$('alias').value.trim()||'Driver';store('alias',name);
   return {name,car:cfg.car,manual:cfg.manual,assist:cfg.assist}
  };
  if(!invited)$('hostRoom').onclick=()=>connect({type:'create',...driver(),settings:{track:cfg.track,laps:cfg.laps,ai:0,difficulty:cfg.difficulty,damage:cfg.damage}});
  $('joinRoom').onsubmit=e=>{
   e.preventDefault();
   const code=$('joinCode').value.trim().toUpperCase();
   if(!valid(code)){$('roomError').textContent='Enter the five-character room code.';return}
   connect({type:'join',...driver(),code})
  };
  if(code&&!error)$('joinRoom').querySelector('button').focus()
 }
 function pending(rejoin){
  open('pending',rejoin?'Reconnecting':'Connecting',
   '<div class="online"><p>'+(rejoin?'Checking your seat…':'Waiting for the race server. The first connection can take about a minute.')+'</p><progress aria-label="Connecting"></progress><button id="cancel" class="secondary">Cancel</button></div>');
  $('cancel').onclick=leave
 }
 function lobby(client){
  const room=client.room,{players,settings:s,host,code}=room,locked=!client.host;
  const me=players.find(p=>p.id===client.id),taken=players.filter(p=>p!==me).map(p=>p.car);
  if(!me)return;
  const count=players.filter(p=>p.connected).length,ready=count>=2;
  const scroll=$('modal').scrollTop;
  const lobbyWasOpen=!!$('copyLink');
  const roster=players.map(p=>{
   const l=liveries[p.car];
   return '<div class="driver"><strong style="border-left:5px solid '+l.base+'">#'+l.number+'</strong><b>'+safe(p.name)+(p===me?' (you)':'')+'</b><small>'+(!p.connected?'Rejoining':p.id===host?'Host':'Ready')+'</small></div>'
  }).join('');
  const toggle=[[true,'On'],[false,'Off']];
  const maxAI=Math.min(6,8-players.length);
  open('lobby','Race lobby',
   '<div class="online"><div class="invite"><div>Room <strong id="roomCode">'+code+'</strong></div><button id="copyLink" class="secondary">Copy invite</button></div>'+
   '<div class="roster">'+roster+'</div>'+
   selector('driverCar','Your livery',me.car,liveries.map((l,i)=>[i,named(l)]),false,taken)+
   selector('driverGear','Transmission',me.manual,[[false,'Auto'],[true,'Manual']])+
   selector('driverAssist','Stability control',me.assist,toggle)+
   '<h3>'+(locked?'Host settings':'Race setup')+'</h3>'+
   selector('roomTrack','Circuit',s.track,tracks.map((t,i)=>[i,t.name]),locked)+
   selector('roomLaps','Laps',s.laps,numbered(10,1),locked)+
   selector('roomAI','AI opponents',Math.min(s.ai,maxAI),numbered(maxAI+1),locked)+
   (s.ai?selector('roomPace','AI pace',s.difficulty,[[0,'Club'],[1,'Sport'],[2,'Pro']],locked):'')+
   selector('roomDamage','Impact damage',s.damage,toggle,locked)+
   '<p class="roomError" role="alert" id="roomError"></p>'+
   '<button class="go" id="launch" '+(locked||!ready?'disabled':'')+'>'+(locked?'Waiting for host':!ready?count<players.length?'Waiting for reconnect':'Invite a driver':'Start race')+'</button>'+
   '<button class="secondary" id="exitRoom">Leave room</button></div>');
  if(lobbyWasOpen)$('modal').scrollTop=scroll;
  $('copyLink').onclick=async()=>{
   const url=new URL(location.pathname,location.origin);
   url.searchParams.set('room',code);
   const b=$('copyLink');
   try{await navigator.clipboard.writeText(url.href);b.textContent='Copied!';setTimeout(()=>b.textContent='Copy invite',1800)}
   catch{const input=document.createElement('input');input.readOnly=true;input.value=url.href;input.setAttribute('aria-label','Invite URL');b.replaceWith(input);input.select()}
  };
  for(const [id,key] of [['driverCar','car'],['driverGear','manual'],['driverAssist','assist']]){
   $(id).onchange=e=>client.send({type:'driver',[key]:key==='car'?+e.target.value:e.target.value==='true'})
  }
  if(!locked)for(const [id,key] of [['roomTrack','track'],['roomLaps','laps'],['roomAI','ai'],['roomPace','difficulty'],['roomDamage','damage']]){
   if($(id))$(id).onchange=e=>client.send({type:'settings',settings:{[key]:key==='damage'?e.target.value==='true':+e.target.value}})
  }
  $('launch').onclick=()=>client.send({type:'start'});
  $('exitRoom').onclick=leave
 }
 return {entry,pending,lobby}
}
