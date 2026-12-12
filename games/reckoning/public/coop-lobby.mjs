import { CoopClient } from './coop-client.mjs';
import { COOP_BATTLES, COOP_DIFFICULTIES, getCoopBattle } from './coop-battles.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const ACTORS=['leader','squad-0','squad-1'];
const GROUP_NAMES={campaign:'Karl’s route',operation:'Wider fronts','field-test':'Field tests'};

/** Battle-room presentation. Network authority and campaign persistence live elsewhere. */
export class CoopLobby {
  constructor({openDialog,closeDialog,getDialog,getSettings,onBattle,onSnapshot,onEvents,onFinished,onLobby,onLeave,onReturnBattle,onStatus,toast,unlock}) {
    Object.assign(this,{openDialog,closeDialog,getDialog,getSettings,onBattle,onSnapshot,onEvents,onFinished,onLobby,onLeave,onReturnBattle,onStatus,toast,unlock});
    this.connection={status:'idle'};this.battleKey='';this.resultKey='';this.roomSignature='';this.intent=null;this.busy=false;
    try{this.name=localStorage.getItem('reckoning.coop.name')||'';}catch{this.name='';}
    this.client=new CoopClient({
      onConnection:state=>{this.connection=state;this.busy=['connecting','reconnecting'].includes(state.status);if(!this.room&&['error','closed'].includes(state.status)){this.intent=null;if(!this.getDialog().startsWith('coop-'))this.toast?.(state.message||'The co-op session ended.');}this.updateStatus();},
      onRoom:room=>this.receiveRoom(room),
      onSnapshot:packet=>this.receiveSnapshot(packet),
      onEvents:events=>{if(this.playing)this.onEvents?.(events);},
      onError:error=>this.report(error?.message||error?.reason||String(error))
    });
  }
  get room(){return this.client.room;}
  get active(){return !!this.room||!!this.intent;}
  get playing(){return !!this.room&&['playing','won','lost'].includes(this.room.status);}
  get actorId(){return this.client.actorId;}
  get isHost(){return this.client.isHost;}
  get connected(){return this.client.connected;}
  get canCommand(){return this.connected&&this.actorId==='leader';}
  battleOptions(selected){
    const groups=new Map();for(const battle of COOP_BATTLES){const key=battle.group||battle.kind||'campaign';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(battle);}
    return [...groups].map(([key,items])=>`<optgroup label="${esc(GROUP_NAMES[key]||key)}">${items.map(b=>`<option value="${esc(b.id)}" ${b.id===selected?'selected':''}>${esc(b.title.startsWith(String(b.year))?b.title:(b.year?b.year+' · ':'')+b.title)}</option>`).join('')}</optgroup>`).join('');
  }
  open({code='',battleId=''}={}){
    this.unlock?.();
    if(this.room){this.openRoom();return;}
    this.intent=null;this.selectedBattle=battleId||this.selectedBattle||COOP_BATTLES[0]?.id;
    const saved=this.client.savedSession;
    this.openDialog('CO-OP · THREE SOLDIERS',`<h2 id="dialog-title">Take the field together.</h2><p class="dialog-intro">Host a battle, share the room code, and each control your own soldier. Up to three players. AI fills the empty positions.</p><label class="coop-label" for="coop-name">Your field name</label><input class="coop-input" id="coop-name" maxlength="24" autocomplete="nickname" placeholder="Your name" value="${esc(this.name)}"><div class="coop-entry-grid"><form id="coop-host-form" class="coop-entry"><p class="eyebrow">START A ROOM</p><label class="coop-label" for="coop-battle">Choose the action</label><select class="coop-input" id="coop-battle">${this.battleOptions(this.selectedBattle)}</select><label class="coop-label" for="coop-difficulty">Difficulty</label><select class="coop-input" id="coop-difficulty">${COOP_DIFFICULTIES.map(d=>`<option value="${d}" ${this.getSettings().difficulty===d?'selected':''}>${{story:'Story · forgiving',standard:'Standard',veteran:'Veteran'}[d]}</option>`).join('')}</select><button class="button primary" id="coop-create" type="submit">Host battle</button></form><form id="coop-join-form" class="coop-entry"><p class="eyebrow">JOIN FRIENDS</p><label class="coop-label" for="coop-code">Room code</label><input class="coop-input coop-code-input" id="coop-code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ROOM CODE" value="${esc(code)}"><p class="coop-caption">Use the code or invitation link from your host. You can also join a battle already in progress.</p><button class="button secondary" id="coop-join" type="submit">Join battle</button></form></div><p id="coop-connection" class="coop-connection" role="status"></p>${saved?.code?`<button class="subtle-button" id="coop-reconnect">Reconnect to room ${esc(saved.code)}</button>`:''}<p class="coop-footnote">Battle sessions are separate from your solo campaign. The host selects the next action; each player keeps their own controls, camera and sound settings.</p>`,'coop-entry');
    $('coop-host-form').onsubmit=event=>{event.preventDefault();this.selectedBattle=$('coop-battle').value;this.connect('create',{name:this.readName(),battleId:this.selectedBattle,difficulty:$('coop-difficulty').value});};
    $('coop-join-form').onsubmit=event=>{event.preventDefault();const code=$('coop-code').value.trim().toUpperCase();if(!code){$('coop-code').focus();return;}this.connect('join',{code,name:this.readName()});};
    if(saved?.code)$('coop-reconnect').onclick=()=>this.connect('resume',{code:saved.code});
    this.updateStatus();
    if(code)$('coop-name').focus();
  }
  readName(){this.name=$('coop-name')?.value.trim()||'Soldier';try{localStorage.setItem('reckoning.coop.name',this.name);}catch{}return this.name;}
  connect(kind,args){
    if(this.busy)return;
    this.intent={kind,...args};this.busy=true;this.connection={status:'connecting',message:'Connecting to the battle server…'};this.updateStatus();
    try{const result=kind==='create'?this.client.createRoom(args):kind==='resume'?this.client.resume(args.code):this.client.joinRoom(args);Promise.resolve(result).catch(error=>this.report(error.message));}catch(error){this.report(error.message);}
  }
  run(action){try{Promise.resolve(action()).catch(error=>this.report(error.message));}catch(error){this.report(error.message);}}
  report(message){this.busy=false;if(!this.room)this.intent=null;const el=$('coop-connection');if(el){el.textContent=message;el.classList.add('is-error');}else this.toast?.(message);this.updateButtons();}
  updateButtons(){for(const id of ['coop-create','coop-join','coop-reconnect'])if($(id))$(id).disabled=this.busy;}
  updateStatus(){
    const state=this.connection,el=$('coop-connection');
    const messages={idle:'Choose an action or enter a room code.',connecting:'Connecting… The server may take about a minute to wake up.',reconnecting:'Connection interrupted. Reconnecting; AI is covering your position.',connected:'Connected. Your controls and camera stay independent.',error:state.message||'Connection failed. Try again.',closed:'Connection closed. You can reconnect to your room.'};
    if(el){el.textContent=state.message||messages[state.status]||'';el.classList.toggle('is-error',state.status==='error');}
    this.updateButtons();this.onStatus?.(state,this.room);
  }
  receiveRoom(room){
    if(!room){if(!this.leaving&&(this.battleKey||this.lastStatus)){this.clearSessionView();this.onLeave?.();}return;}
    const previousStatus=this.lastStatus;this.lastStatus=room.status;this.intent=null;this.busy=false;
    if(room.status==='playing'&&previousStatus&&previousStatus!=='playing')this.needsBattleStart=true;
    if(new URL(location.href).searchParams.get('room')!==room.code){const url=new URL(location.href);url.searchParams.set('room',room.code);history.replaceState(null,'',url);}
    const signature=JSON.stringify([room.code,room.status,room.battleId,room.difficulty,room.hostId,room.epoch,room.players?.map(p=>[p.id,p.playerId,p.name,p.actorId,p.connected,p.ready])]);
    if(room.status==='lobby'&&previousStatus&&previousStatus!=='lobby'){this.battleKey='';this.resultKey='';this.onLobby?.();this.openRoom();}
    else if(this.getDialog()==='coop-entry'||(this.getDialog()==='coop-room'&&signature!==this.roomSignature))this.openRoom();
    this.roomSignature=signature;this.updateStatus();
  }
  receiveSnapshot(packet){
    const {init,state}=packet;if(!init?.spec||!state||!this.playing)return;
    const key=`${this.room?.code}:${init.roundId??init.epoch}:${init.battleId}`;
    const reset=this.needsBattleStart||!this.battleKey||this.battleId!==init.battleId||(Number.isSafeInteger(init.roundId)&&this.roundId!==init.roundId)||(state.time+.001<this.lastBattleTime);
    if(reset){this.battleKey=key;this.battleId=init.battleId;this.roundId=init.roundId;this.resultKey='';this.needsBattleStart=false;this.onBattle?.(init.spec,packet.actorId||this.actorId,init.difficulty);}
    this.lastBattleTime=state.time;
    this.onSnapshot?.(state,packet.actorId||this.actorId,packet);
    if(state.finished&&state.result&&this.resultKey!==this.battleKey){this.resultKey=this.battleKey;this.onFinished?.(state.result);}
  }
  actorLabel(actorId){
    const soldier=this.room?.soldiers?.find(a=>a.id===actorId);if(soldier)return soldier.name;
    const spec=getCoopBattle(this.room?.battleId),index=ACTORS.indexOf(actorId);
    return index===0?(spec?.mission?.playerName||'Karl'):(spec?.mission?.companionNames?.[index-1]||['Medic','Rifleman'][index-1]||'Soldier');
  }
  owner(actorId){return this.room?.players?.find(p=>p.actorId===actorId);}
  openRoom(){
    const room=this.room;if(!room){this.open();return;}
    const spec=getCoopBattle(room.battleId),players=room.players||[],local=this.client.localPlayer,playing=room.status==='playing',finished=['won','lost'].includes(room.status);
    const ready=players.filter(p=>p.connected).every(p=>p.ready),host=this.isHost;
    // The dialog host releases actions and retains the player's chosen stance.
    this.openDialog(playing?'CO-OP · BATTLE IN PROGRESS':'CO-OP · ASSEMBLY',`<div class="coop-room-heading"><div><p class="eyebrow">INVITE YOUR SECTION</p><h2 id="dialog-title">Room <span class="coop-room-code">${esc(room.code)}</span></h2></div><button class="button secondary compact" id="coop-copy">Copy invitation</button></div><p class="dialog-intro">${playing?'The battle continues while this menu is open.':finished?'The action has ended. Stay together for another battle.':'Choose your action, check your controls, and mark ready.'}</p><div class="coop-roster">${ACTORS.map((actorId,i)=>{const p=players.find(p=>p.actorId===actorId),mine=p&&(p.id||p.playerId)===(local?.id||local?.playerId);return `<article class="coop-seat ${mine?'is-you':''}"><span class="eyebrow">${i===0?'SECTION LEAD':`POSITION 0${i+1}`}${mine?' · YOU':''}</span><h3>${esc(this.actorLabel(actorId))}</h3><strong>${esc(p?.name||'AI soldier')}</strong><span class="coop-seat-state ${p?.connected&&p.ready?'is-ready':''}">${!p?'Available · AI fills this position':!p.connected?'Reconnecting · AI in control':playing?'In the field':p.ready?'Ready':'Preparing'}</span>${p&&(p.id||p.playerId)===room.hostId?'<small>Room host</small>':''}</article>`;}).join('')}</div><div class="coop-room-config"><div><label class="coop-label" for="coop-room-battle">Battle</label><select class="coop-input" id="coop-room-battle" ${!host||playing?'disabled':''}>${this.battleOptions(room.battleId)}</select></div><div><label class="coop-label" for="coop-room-difficulty">Difficulty</label><select class="coop-input" id="coop-room-difficulty" ${!host||playing?'disabled':''}>${COOP_DIFFICULTIES.map(d=>`<option value="${d}" ${room.difficulty===d?'selected':''}>${d[0].toUpperCase()+d.slice(1)}</option>`).join('')}</select></div></div><p class="coop-battle-description">${esc(spec?.description||spec?.mission?.objective||'Complete the shared objectives and get your section through the action.')}</p><p id="coop-connection" class="coop-connection" role="status"></p><div class="dialog-actions">${playing?`<button class="button primary" id="coop-return-field">Return to the field</button>${host?'<button class="button secondary" id="coop-end-action">End action & choose battle</button><button class="subtle-button" id="coop-restart-action">Restart for everyone</button>':''}`:finished?(host?'<button class="button primary" id="coop-return-lobby">Prepare next battle</button>':'<p class="coop-caption">The host can prepare the next battle.</p>'):`<button class="button ${local?.ready?'secondary':'primary'}" id="coop-ready">${local?.ready?'Not ready':'I’m ready'}</button>${host?`<button class="button primary" id="coop-start" ${!ready?'disabled':''}>Start battle</button>`:'<span class="coop-caption">The host starts when everyone is ready.</span>'}`}<button class="button secondary" id="coop-room-settings">Settings</button><button class="subtle-button" id="coop-leave">Leave room</button></div><p class="coop-footnote">${spec?.mission?.operation&&spec.mission.squadSize===0?'In the first two 1918 missions, you take NPC orders from separate positions.':'The section leader commands AI companions. Human players choose their own movement and aim.'} A disconnected soldier returns to AI. Reconnect promptly to reclaim the same position.</p>`,'coop-room');
    $('coop-copy').onclick=()=>this.copyInvite();$('coop-leave').onclick=()=>this.leave();
    $('coop-room-settings').onclick=()=>this.onOpenSettings?.();
    $('coop-room-battle').onchange=event=>this.run(()=>this.client.selectBattle(event.target.value,$('coop-room-difficulty').value));
    $('coop-room-difficulty').onchange=event=>this.run(()=>this.client.selectBattle($('coop-room-battle').value,event.target.value));
    if($('coop-ready'))$('coop-ready').onclick=()=>this.run(()=>this.client.setReady(!local?.ready));
    if($('coop-start'))$('coop-start').onclick=()=>this.run(()=>this.client.startBattle());
    if($('coop-return-field'))$('coop-return-field').onclick=()=>this.onReturnBattle?.();
    if($('coop-end-action'))$('coop-end-action').onclick=()=>this.run(()=>this.client.returnToLobby());
    if($('coop-restart-action'))$('coop-restart-action').onclick=()=>this.run(()=>this.client.restartBattle());
    if($('coop-return-lobby'))$('coop-return-lobby').onclick=()=>this.run(()=>this.client.returnToLobby());
    this.updateStatus();
  }
  async copyInvite(){
    const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',this.room.code);
    try{await navigator.clipboard.writeText(url.href);this.toast?.('Invitation copied. Send it to up to two friends.');}
    catch{this.openDialog('CO-OP · INVITATION',`<h2 id="dialog-title">Share room ${esc(this.room.code)}</h2><p class="dialog-intro">Copy this link and send it to your friends.</p><input class="coop-input" id="coop-invite-link" readonly value="${esc(url.href)}"><div class="dialog-actions"><button class="button primary" id="coop-invite-back">Back to room</button></div>`,'coop-invite');$('coop-invite-link').select();$('coop-invite-back').onclick=()=>this.openRoom();}
  }
  leave(){
    this.leaving=true;try{this.client.leave();}finally{this.leaving=false;}this.clearSessionView();
    this.onLeave?.();this.onStatus?.({status:'idle'},null);
  }
  clearSessionView(){
    this.intent=null;this.battleKey='';this.resultKey='';this.roomSignature='';this.lastStatus=null;this.roundId=null;this.needsBattleStart=false;this.lastBattleTime=0;
    const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url);
  }
}
