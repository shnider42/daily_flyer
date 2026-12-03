import {FishingGame} from './sim.mjs';
import {RODS,ROD_BY_ID,BAIT_BY_ID,LOCATION_BY_ID,METHOD_BY_ID,SPECIES_BY_ID,COMPETITION_BY_ID} from './data.mjs';
import {getTerrain,WORLD_WIDTH,WORLD_HEIGHT} from './world.mjs';

const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const copy=value=>value==null?value:JSON.parse(JSON.stringify(value));
const vector=(x,y)=>{x=finite(x);y=finite(y);const n=Math.hypot(x,y);return n>1?{x:x/n,y:y/n}:{x,y};};
const angleLerp=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const RESUME_KEY='dfe.tight-lines.room.v1';
const RECEIPT_KEY='onlineReceipts';
const GRACE_MS=90000;
const MAX_RECEIPTS=2048;
const terminalCodes=new Set(['ROOM_NOT_FOUND','ROOM_EXPIRED','SESSION_EXPIRED','INVALID_RESUME','INVALID_TOKEN','RESUME_FAILED','PLAYER_NOT_FOUND','ROOM_CLOSED','VERSION_MISMATCH']);
const validState=state=>state&&typeof state==='object'&&LOCATION_BY_ID[state.locationId]&&ROD_BY_ID[state.rodId]&&BAIT_BY_ID[state.baitId]&&state.player&&Number.isFinite(state.player.x)&&Number.isFinite(state.player.y);

function storageOrNull(){try{return globalThis.sessionStorage||null;}catch{return null;}}
function websocketUrl(serverUrl){
  const source=serverUrl||globalThis.location?.href;
  if(!source)throw new Error('Online fishing needs an HTTP server.');
  const url=new URL(source,globalThis.location?.href||undefined);
  if(!['http:','https:','ws:','wss:'].includes(url.protocol))throw new Error('Online fishing needs an HTTP server.');
  url.protocol=url.protocol==='https:'||url.protocol==='wss:'?'wss:':'ws:';
  url.pathname='/ws';url.search='';url.hash='';url.username='';url.password='';
  return url.href;
}
function readableError(error,fallback='Could not connect to the fishing room.'){
  const e=error instanceof Error?error:new Error(typeof error==='string'?error:fallback);
  if(!e.message)e.message=fallback;
  return e;
}

/**
 * Stable FishingGame-compatible facade. In a room, only the server runs fishing
 * physics; this class sends controls and interpolates the latest authoritative
 * state. Solo progress and settings never become a server-side trust source.
 */
export class GameSession {
  constructor({save=null,rng=Math.random,serverUrl=null,WebSocketImpl=globalThis.WebSocket,storage=storageOrNull(),now=()=>Date.now(),setTimeoutFn=(fn,ms)=>setTimeout(fn,ms),clearTimeoutFn=id=>clearTimeout(id),connectTimeout=18000,backgroundGrace=15000}={}){
    this.solo=new FishingGame({save,rng});
    this._WebSocket=WebSocketImpl;this.serverUrl=serverUrl;this._storage=storage;this._now=now;this._setTimeout=setTimeoutFn;this._clearTimeout=clearTimeoutFn;this._connectTimeout=connectTimeout;this._backgroundGrace=backgroundGrace;
    this._online=false;this._connected=false;this._connectionStatus='solo';this._room=null;this._playerId=null;this._state=null;this._serverSave=null;this._peers=[];this._peerTargets=new Map();this._ownTarget=null;this._events=[];this._seenEvents=new Set();this._catchObjects=new Map();
    this._socket=null;this._generation=0;this._pending=null;this._connectTimer=null;this._pulseTimer=null;this._reconnectTimer=null;this._backgroundTimer=null;this._suspended=false;this._destroyed=false;this._primaryHeld=false;this._resumeDeadline=0;this._retry=0;this._seq=0;this._lastInputAt=-Infinity;this._lastStoredAt=0;this._lastPingAt=0;this._lastPongAt=0;this._latency=null;this._releasedCatchId=null;
    this._input={moveX:0,moveY:0,aimX:0,aimY:0};this._inputDirty=false;this._pendingActions=[];
    this._receiptIds=Array.isArray(this.solo.save.settings?.[RECEIPT_KEY])?this.solo.save.settings[RECEIPT_KEY].filter(id=>typeof id==='string').slice(-MAX_RECEIPTS):[];
    this._receipts=new Set(this._receiptIds);
    this._resume=this._loadResume();
  }
  get online(){return this._online;}
  get connected(){return this._connected;}
  get connectionStatus(){return this._connectionStatus;}
  get room(){return this._room;}
  get playerId(){return this._playerId;}
  get peers(){return this._peers;}
  get isHost(){return Boolean(this._online&&this._room?.hostId===this._playerId);}
  get latency(){return this._latency;}
  get canResume(){return Boolean(this._resume&&this._now()-this._resume.lastSeen<=GRACE_MS);}
  get resumeInfo(){return this.canResume?{code:this._resume.code,name:this._resume.name||'Angler'}:null;}
  get state(){return this._online&&this._state?this._state:this.solo.state;}
  get save(){
    if(!this._online)return this.solo.save;
    return {...this.solo.save,ownedRods:this._serverSave?.ownedRods||RODS.map(r=>r.id),setups:this._serverSave?.setups||this.solo.save.setups};
  }
  get location(){return LOCATION_BY_ID[this.state.locationId];}
  get rod(){return ROD_BY_ID[this.state.rodId];}
  get bait(){return BAIT_BY_ID[this.state.baitId];}
  get method(){return METHOD_BY_ID[this.state.methodId];}
  get activeCompetition(){return ['active','countdown'].includes(this.state.competition?.status);}
  serialize(){return this.solo.serialize();}

  _loadResume(){
    try{
      const value=JSON.parse(this._storage?.getItem(RESUME_KEY)||'null');
      if(!value||typeof value.code!=='string'||typeof value.playerId!=='string'||typeof value.token!=='string'||value.token.length<16)return null;
      if(value.server!==this._urlOrNull()||!Number.isFinite(value.lastSeen)||this._now()-value.lastSeen>GRACE_MS)return null;
      return value;
    }catch{return null;}
  }
  _urlOrNull(){try{return websocketUrl(this.serverUrl);}catch{return null;}}
  _storeResume(force=false){
    if(!this._resume)return;
    if(this._connected)this._resume.lastSeen=this._now();
    this._resume.seq=this._seq;
    if(!force&&this._now()-this._lastStoredAt<3000)return;
    this._lastStoredAt=this._now();
    try{this._storage?.setItem(RESUME_KEY,JSON.stringify(this._resume));}catch{}
  }
  _clearResume(){this._resume=null;try{this._storage?.removeItem(RESUME_KEY);}catch{}}
  _event(type,message,extra={}){this._events.push({type,message,...extra});}
  drainEvents(){return this._online?this._events.splice(0):[...this.solo.drainEvents(),...this._events.splice(0)];}
  _setStatus(status,message){const changed=this._connectionStatus!==status;this._connectionStatus=status;if(message&&changed)this._event('network-status',message);}
  _clearTimer(name){if(this[name]!=null)this._clearTimeout(this[name]);this[name]=null;}
  _socketOpen(){return this._socket&&this._socket.readyState===1;}
  _send(message){if(!this._socketOpen())return false;try{this._socket.send(JSON.stringify(message));return true;}catch{return false;}}
  _resetInput(send=false){
    this._primaryHeld=false;this._input.moveX=0;this._input.moveY=0;this._inputDirty=true;this._pendingActions.length=0;
    if(send&&this._connected){this._send({type:'action',action:'neutral'});this._flushInput(true);}
    if(this._state)this._state.reelHeld=false;
  }

  createRoom({name='Angler',locationId=this.solo.state.locationId}={}){
    if(!LOCATION_BY_ID[locationId])return Promise.reject(new Error('Choose a known fishing water.'));
    return this._beginJoin({type:'create',name:this._name(name),locationId});
  }
  joinRoom({name='Angler',code=''}={}){
    const normalized=String(code).trim().toUpperCase().replace(/[\s-]/g,'');
    if(!/^[A-Z0-9]{6}$/.test(normalized))return Promise.reject(new Error('Enter the six-character room code.'));
    return this._beginJoin({type:'join',name:this._name(name),code:normalized});
  }
  _name(value){return String(value||'Angler').replace(/[\u0000-\u001f\u007f]/g,'').replace(/\s+/g,' ').trim().slice(0,20)||'Angler';}
  _beginJoin(message){
    if(this._destroyed)return Promise.reject(new Error('This game session is closed.'));
    if(this._online||this._pending)return Promise.reject(new Error('Leave your current room before joining another.'));
    this._clearResume();this._seq=0;this._input.aimX=0;this._input.aimY=0;
    this._online=true;this._suspended=false;this._state=null;this._room=null;this._playerId=null;this._serverSave=null;this._releasedCatchId=null;this._retry=0;this._resumeDeadline=0;this._seenEvents.clear();this._catchObjects.clear();this._resetInput();
    this._setStatus('connecting');
    return this._connect(message,false);
  }
  resumeRoom(){
    if(this._connected)return Promise.resolve(this._room);
    if(this._pending)return this._pending.promise;
    if(!this.canResume){this._clearResume();return Promise.reject(new Error('That room session has expired. Join with its code or create a new room.'));}
    this._online=true;this._suspended=false;this._seq=Math.max(this._seq,finite(this._resume.seq));
    this._resumeDeadline=this._resumeDeadline||this._resume.lastSeen+GRACE_MS;
    this._setStatus('reconnecting');
    return this._connect({type:'resume',code:this._resume.code,playerId:this._resume.playerId,token:this._resume.token},true);
  }
  _connect(hello,isResume){
    let url;
    try{url=websocketUrl(this.serverUrl);if(!this._WebSocket)throw new Error('This browser does not support online fishing.');}catch(error){this._failJoin(error,isResume);return Promise.reject(readableError(error));}
    this._clearTimer('_reconnectTimer');this._clearTimer('_connectTimer');
    const generation=++this._generation;
    let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    this._pending={resolve,reject,promise,isResume,hello};
    let socket;
    try{socket=new this._WebSocket(url);}catch(error){this._pending=null;this._failJoin(error,isResume);reject(readableError(error));return promise;}
    this._socket=socket;
    const current=()=>generation===this._generation&&socket===this._socket&&!this._destroyed;
    socket.addEventListener('open',()=>{if(!current())return;this._send(hello);});
    socket.addEventListener('message',event=>{if(!current())return;this._onMessage(event.data);});
    socket.addEventListener('error',()=>{if(!current())return;/* close or handshake timeout supplies a stable error. */});
    socket.addEventListener('close',event=>{if(!current())return;this._onClose(isResume,event);});
    this._connectTimer=this._setTimeout(()=>{
      if(!current()||this._connected)return;
      const error=new Error('The fishing server did not answer. It may still be waking up; try again in a moment.');
      const pending=this._pending;this._pending=null;this._connected=false;this._socket=null;++this._generation;
      try{socket.close();}catch{}
      pending?.reject(error);this._failJoin(error,isResume);
    },this._connectTimeout);
    return promise;
  }
  _failJoin(error,isResume){
    const e=readableError(error);
    if(isResume&&this._resume){
      if(this._now()<this._resumeDeadline){this._setStatus(this._suspended?'background':'reconnecting');this._scheduleReconnect();return;}
      this._expire('Your room session expired. Your landed catches are still saved.');return;
    }
    this._online=false;this._connected=false;this._state=null;this._room=null;this._peers=[];this._peerTargets.clear();
    this._setStatus('error',e.message);
  }
  _onClose(isResume,event={}){
    this._clearTimer('_connectTimer');this._clearTimer('_pulseTimer');this._connected=false;this._socket=null;this._resetInput();
    const pending=this._pending;this._pending=null;
    pending?.reject(new Error('The connection to the fishing room closed.'));
    if(!this._online)return;
    if(event.code===4001||event.code===4009){this._expire(event.code===4001?'Your fishing room was resumed in another tab.':'Your inactive fishing session ended. Your landed catches are saved.');return;}
    if(!this._resume){this._failJoin(new Error('Could not connect to online fishing. Try again in a moment.'),false);return;}
    if(!this._resumeDeadline)this._resumeDeadline=this._now()+GRACE_MS;
    this._storeResume(true);
    if(this._suspended){this._setStatus('background');return;}
    this._setStatus('reconnecting','Connection interrupted. Rejoining your fishing room…');this._scheduleReconnect();
  }
  _scheduleReconnect(){
    if(this._destroyed||!this._online||this._suspended||this._pending||this._reconnectTimer!=null)return;
    if(!this._resume||this._now()>=this._resumeDeadline){this._expire('Your room session expired. Your landed catches are still saved.');return;}
    const delay=Math.min(8000,500*2**Math.min(this._retry++,4));
    this._reconnectTimer=this._setTimeout(()=>{this._reconnectTimer=null;if(!this._online||this._suspended||!this._resume)return;this._connect({type:'resume',code:this._resume.code,playerId:this._resume.playerId,token:this._resume.token},true).catch(()=>{});},delay);
  }
  _expire(message){
    const pending=this._pending;this._pending=null;this._closeTransport();this._clearResume();this._online=false;this._connected=false;this._state=null;this._room=null;this._peers=[];this._peerTargets.clear();
    pending?.reject(new Error(message));this._setStatus('expired',message);
  }
  _closeTransport(){
    for(const key of ['_connectTimer','_pulseTimer','_reconnectTimer','_backgroundTimer'])this._clearTimer(key);
    const socket=this._socket;this._socket=null;++this._generation;try{socket?.close(1000,'Leaving room');}catch{}this._resetInput();
  }
  leaveRoom(){
    const pending=this._pending;this._pending=null;this._resetInput(true);this._send({type:'leave'});this._closeTransport();this._clearResume();
    this._online=false;this._connected=false;this._state=null;this._room=null;this._playerId=null;this._serverSave=null;this._peers=[];this._peerTargets.clear();this._resumeDeadline=0;this._releasedCatchId=null;
    this.solo.setMove(0,0);this.solo.endPrimary(true);pending?.reject(new Error('Room connection cancelled.'));this._setStatus('solo');this._event('room-left','Back to solo fishing. Your catches are saved.');return true;
  }
  destroy(){this.leaveRoom();this._destroyed=true;}

  _onMessage(raw){
    let message;try{message=JSON.parse(typeof raw==='string'?raw:String(raw));}catch{this._event('network-error','The fishing server sent an unreadable update.');return;}
    if(!message||typeof message!=='object')return;
    if(message.type==='pong'){this._lastPongAt=this._now();this._latency=clamp(this._now()-finite(message.t,this._now()),0,10000);return;}
    if(message.type==='error'){
      const error=new Error(typeof message.message==='string'?message.message:'The room could not complete that action.');error.code=message.code;
      const pending=this._pending;
      if(pending){
        this._pending=null;this._clearTimer('_connectTimer');pending.reject(error);
        if(pending.isResume&&terminalCodes.has(message.code)){this._expire(error.message);return;}
        if(!this._connected){this._closeTransport();this._failJoin(error,pending.isResume);return;}
      }
      if(terminalCodes.has(message.code)&&!this._connected){this._expire(error.message);return;}
      this._event('network-error',error.message,{code:message.code});return;
    }
    if(message.type==='server-closing'){
      this._event('network-status',message.message||'The fishing server is restarting. Your landed catches are saved.');
      this._resetInput(true);return;
    }
    if(message.type!=='welcome'&&message.type!=='snapshot')return;
    if(!validState(message.state)||!message.room||typeof message.room.code!=='string'){
      if(message.type==='welcome')this._expire('The room returned an incomplete game state. Please join again.');
      return;
    }
    if(message.type==='welcome'){
      if(typeof message.playerId!=='string'||typeof message.token!=='string'){this._expire('The room did not return a usable player session.');return;}
      const wasReconnect=this._pending?.isResume;
      const name=this._pending?.hello?.name||this._resume?.name||'Angler';
      this._playerId=message.playerId;this._online=true;this._connected=true;this._resumeDeadline=0;this._retry=0;this._seq=Math.max(this._seq,finite(message.ack),finite(this._resume?.seq));
      this._resume={code:message.room.code,playerId:message.playerId,token:message.token,name,lastSeen:this._now(),server:this._urlOrNull(),seq:this._seq};
      this._clearTimer('_connectTimer');this._resetInput();this._setStatus('connected');
      // Entering a room stows a solo line but preserves solo position/loadout/progress.
      this.solo.endPrimary(true);this.solo.setMove(0,0);if(this.solo.state.phase!=='ready')this.solo.cancelCast();this.solo.drainEvents();
      this._applySnapshot(message,true);this._storeResume(true);this._lastPongAt=this._now();this._lastPingAt=this._now();this._schedulePulse();
      const pending=this._pending;this._pending=null;pending?.resolve(this._room);
      this._event(wasReconnect?'room-rejoined':'room-joined',wasReconnect?'Rejoined your room. Held controls were cleared.':`Joined room ${message.room.code}.`);
      this._send({type:'action',action:'neutral'});this._flushInput(true);return;
    }
    if(!this._connected)return;
    this._seq=Math.max(this._seq,finite(message.ack));this._lastPongAt=this._now();this._applySnapshot(message,false);this._storeResume();
  }
  _applySnapshot(message,fresh){
    if(message.save&&typeof message.save==='object'){
      this._serverSave=message.save;
      // A replayed save recovers a catch whose event arrived just before a reload.
      for(const caught of Array.isArray(message.save.journal)?message.save.journal:[])this._mergeCatch(caught);
    }
    const events=Array.isArray(message.events)?message.events:[];
    for(const event of events){
      if(!event||typeof event.type!=='string')continue;
      if(event.type==='catch'&&event.catch)this._mergeCatch(event.catch);
      if(event.type==='competition-end')this._mergeReward(event);
      if(typeof event.id!=='string'||!event.id||this._seenEvents.has(event.id))continue;
      if(['catch','competition-end'].includes(event.type)&&!this._recordReceipt(`event:${event.id}`))continue;
      this._seenEvents.add(event.id);
      if(this._seenEvents.size>1024)this._seenEvents.delete(this._seenEvents.values().next().value);
      const clone={...event};if(event.catch)clone.catch=this._catchObjects.get(event.catch.id)||event.catch;
      this._events.push(clone);
    }
    const previous=this._state,next=copy(message.state);
    this._room=copy(message.room);
    const own=this._room.players?.find(player=>player.id===this._playerId);
    next.multiplayer={playerId:this._playerId,name:own?.name||this._resume?.name||'You',color:own?.color||'#edc882'};
    if(next.lastCatch){
      this._mergeCatch(next.lastCatch);
      next.lastCatch=this._catchObjects.get(next.lastCatch.id)||((previous?.lastCatch?.id===next.lastCatch.id)?previous.lastCatch:next.lastCatch);
    }
    if(this._releasedCatchId&&next.phase==='landed'&&next.lastCatch?.id===this._releasedCatchId){next.phase='ready';next.bobber=null;next.fish=null;next.reelHeld=false;next.methodStatus='Ready to cast';}
    this._ownTarget={...next.player};
    if(previous&&!fresh&&previous.locationId===next.locationId&&Math.hypot(previous.player.x-next.player.x,previous.player.y-next.player.y)<120){next.player={...next.player,x:previous.player.x,y:previous.player.y};}
    if(fresh||previous?.locationId!==next.locationId){
      this._input.aimX=Math.cos(next.player.angle);this._input.aimY=Math.sin(next.player.angle);this._inputDirty=true;
      if(previous?.locationId!==next.locationId){this._input.moveX=0;this._input.moveY=0;this._primaryHeld=false;this._pendingActions.length=0;}
    }else if(this._input.aimX||this._input.aimY)next.player.angle=Math.atan2(this._input.aimY,this._input.aimX);
    if(!this._primaryHeld)next.reelHeld=false;
    const oldPeers=new Map(this._peers.map(peer=>[peer.id,peer]));this._peerTargets.clear();
    this._peers=(Array.isArray(message.players)?message.players:[]).filter(peer=>peer?.id!==this._playerId&&peer?.player&&Number.isFinite(peer.player.x)&&Number.isFinite(peer.player.y)).map(raw=>{
      const target=copy(raw),old=oldPeers.get(target.id);this._peerTargets.set(target.id,target);
      if(old&&!fresh&&old.locationId===target.locationId&&Math.hypot(old.player.x-target.player.x,old.player.y-target.player.y)<180){
        const current={...target,player:{...target.player,x:old.player.x,y:old.player.y,angle:old.player.angle}};
        for(const key of ['bobber','fish'])if(target[key]&&old[key]&&target.phase===old.phase)current[key]={...target[key],x:old[key].x,y:old[key].y};
        return current;
      }
      return copy(target);
    });
    next.peers=this._peers;this._state=previous?Object.assign(previous,next):next;this._refreshCastPreview();
  }
  _recordReceipt(id){
    if(this._receipts.has(id))return false;
    this._receipts.add(id);this._receiptIds.push(id);
    if(this._receiptIds.length>MAX_RECEIPTS)this._receipts.delete(this._receiptIds.shift());
    this.solo.save.settings[RECEIPT_KEY]=this._receiptIds.slice();return true;
  }
  _mergeCatch(raw){
    if(!raw||typeof raw.id!=='string'||!raw.id||!SPECIES_BY_ID[raw.speciesId]||!Number.isFinite(raw.weight)||raw.weight<=0||raw.weight>100||!Number.isFinite(raw.length)||raw.length<=0||raw.length>400)return null;
    if(this._catchObjects.has(raw.id))return this._catchObjects.get(raw.id);
    const existing=this.solo.save.journal.find(c=>c.id===raw.id);
    if(existing){this._catchObjects.set(raw.id,existing);this._recordReceipt(`catch:${raw.id}`);return existing;}
    const entry={...copy(raw),name:SPECIES_BY_ID[raw.speciesId].name,value:clamp(Math.round(finite(raw.value)),0,10000)};
    if(!this._recordReceipt(`catch:${raw.id}`)){this._catchObjects.set(raw.id,entry);return entry;}
    const save=this.solo.save,old=save.records[entry.speciesId]||{count:0,weight:0,length:0};
    entry.personalBest=entry.weight>old.weight;entry.newSpecies=old.count===0;entry.online=true;
    save.records[entry.speciesId]={count:old.count+1,weight:Math.max(old.weight,entry.weight),length:Math.max(old.length,entry.length)};
    save.journal.push(entry);if(save.journal.length>300)save.journal.shift();save.totalCaught++;save.totalWeight=Math.round((save.totalWeight+entry.weight)*100)/100;save.credits=clamp(save.credits+entry.value,0,1e9);
    this._catchObjects.set(raw.id,entry);if(this._catchObjects.size>500)this._catchObjects.delete(this._catchObjects.keys().next().value);
    return entry;
  }
  _mergeReward(event){
    if(typeof event.id!=='string'||!event.id)return;
    if(!this._recordReceipt(`reward:${event.id}`))return;
    const reward=clamp(Math.round(finite(event.reward,event.competition?.prize||0)),0,100000);
    this.solo.save.credits=clamp(this.solo.save.credits+reward,0,1e9);
    const result=event.competition;
    if(result&&COMPETITION_BY_ID[result.id]){
      const old=this.solo.save.competitionBests[result.id]||{score:0,rank:6,wins:0,completed:0};
      this.solo.save.competitionBests[result.id]={score:Math.max(old.score,finite(result.score)),rank:Math.min(old.rank,clamp(finite(result.rank,6),1,6)),wins:old.wins+Number(result.rank===1&&result.score>0),completed:old.completed+1};
    }
  }

  _schedulePulse(){
    this._clearTimer('_pulseTimer');if(!this._online||!this._connected)return;
    this._pulseTimer=this._setTimeout(()=>{
      this._pulseTimer=null;if(!this._online||!this._connected)return;
      if(!this._suspended){
        this._flushInput(false);
        if(this._now()-this._lastPingAt>15000){this._lastPingAt=this._now();this._send({type:'ping',t:this._now()});}
        if(this._now()-this._lastPongAt>45000){try{this._socket?.close(4000,'Connection timed out');}catch{}return;}
      }
      this._schedulePulse();
    },250);
  }
  _flushInput(force=false){
    if(!this._online||!this._connected||this._suspended)return false;
    const now=this._now();if(now-this._lastInputAt<50)return false;
    if(!force&&!this._inputDirty&&!this._pendingActions.length&&now-this._lastInputAt<200)return false;
    const sent=this._send({type:'input',seq:++this._seq,...this._input});
    if(sent){
      this._lastInputAt=now;this._inputDirty=false;
      // Action edges keep their order, immediately after the input they use.
      // Slider changes coalesce in _action; no attack survives a disconnect.
      for(const action of this._pendingActions.splice(0))if(!this._send(action))break;
    }return sent;
  }
  setSuspended(value){
    const suspended=Boolean(value);if(suspended===this._suspended)return;
    this._suspended=suspended;this._clearTimer('_backgroundTimer');
    if(!this._online){if(suspended){this.solo.setMove(0,0);this.solo.endPrimary(true);}return;}
    this._resetInput(true);
    if(suspended){
      this._clearTimer('_reconnectTimer');
      this._backgroundTimer=this._setTimeout(()=>{this._backgroundTimer=null;if(!this._suspended||!this._online)return;this._storeResume(true);this._setStatus('background');try{this._socket?.close(1000,'Page in background');}catch{}},this._backgroundGrace);
    }else if(!this._connected&&this._resume){
      this._resumeDeadline=this._resumeDeadline||this._now()+GRACE_MS;this._setStatus('reconnecting');this._scheduleReconnect();
    }else this._flushInput(true);
  }
  step(dt){
    if(!this._online){this.solo.step(dt);return;}
    if(!this._state)return;
    const t=1-Math.exp(-clamp(finite(dt),0,.1)*22);
    if(this._ownTarget){this._state.player.x+=(this._ownTarget.x-this._state.player.x)*t;this._state.player.y+=(this._ownTarget.y-this._state.player.y)*t;}
    for(const peer of this._peers){const target=this._peerTargets.get(peer.id);if(!target)continue;peer.player.x+=(target.player.x-peer.player.x)*t;peer.player.y+=(target.player.y-peer.player.y)*t;peer.player.angle=angleLerp(peer.player.angle,target.player.angle,t);for(const key of ['bobber','fish'])if(peer[key]&&target[key]){peer[key].x+=(target[key].x-peer[key].x)*t;peer[key].y+=(target[key].y-peer[key].y)*t;}}
    this._refreshCastPreview();this._flushInput();
  }
  _refreshCastPreview(){
    const s=this._state;if(!s||!['ready','casting'].includes(s.phase))return;
    const range=ROD_BY_ID[s.rodId].range*clamp(finite(s.castPower,.55),.35,1);
    s.castTarget={x:clamp(s.player.x+Math.cos(s.player.angle)*range,16,WORLD_WIDTH-16),y:clamp(s.player.y+Math.sin(s.player.angle)*range,16,WORLD_HEIGHT-16)};
    s.castValid=getTerrain(s.locationId,s.castTarget.x,s.castTarget.y).water;
  }
  _available(){return this._online&&this._connected&&!this._suspended&&this._socketOpen();}
  _blocked(message){this._event('blocked',message);return false;}
  _action(action,value,cancelled){
    if(!this._available())return false;
    if(['setDrag','setTargetDepth'].includes(action))this._pendingActions=this._pendingActions.filter(item=>item.action!==action);
    if(this._pendingActions.length>=32)return this._blocked('Let your current controls finish before trying again.');
    this._pendingActions.push({type:'action',action,...(value===undefined?{}:{value}),...(cancelled===undefined?{}:{cancelled})});
    this._flushInput();return true;
  }
  neutralControls(){
    if(!this._online){this.solo.setMove(0,0);this.solo.endPrimary(true);return;}
    this._primaryHeld=false;this._input.moveX=0;this._input.moveY=0;this._inputDirty=true;
    this._pendingActions=this._pendingActions.filter(item=>!['beginPrimary','endPrimary','technique'].includes(item.action));
    if(this._connected)this._send({type:'action',action:'neutral'});
    if(this._state)this._state.reelHeld=false;
  }
  setMove(x,y){
    if(!this._online)return this.solo.setMove(x,y);
    const v=vector(x,y);if(!this._available()){this._input.moveX=0;this._input.moveY=0;return;}
    if(v.x!==this._input.moveX||v.y!==this._input.moveY)this._inputDirty=true;
    this._input.moveX=v.x;this._input.moveY=v.y;
  }
  aimAt(x,y){if(!this._online)return this.solo.aimAt(x,y);if(!Number.isFinite(x)||!Number.isFinite(y))return;this.aimDirection(x-this.state.player.x,y-this.state.player.y);}
  aimDirection(x,y){
    if(!this._online)return this.solo.aimDirection(x,y);
    if(!this._available())return;
    const v=vector(x,y);if(Math.hypot(v.x,v.y)<.12)return;
    if(v.x!==this._input.aimX||v.y!==this._input.aimY)this._inputDirty=true;
    this._input.aimX=v.x;this._input.aimY=v.y;if(this._state)this._state.player.angle=Math.atan2(v.y,v.x);this._refreshCastPreview();
  }
  beginPrimary(){
    if(!this._online)return this.solo.beginPrimary();
    if(!this._available()||this._primaryHeld||this.state.competition?.status==='countdown')return false;
    if(this.state.phase==='landed')return this.releaseCatch();
    this._primaryHeld=true;
    if(!this._action('beginPrimary')){this._primaryHeld=false;return false;}return true;
  }
  endPrimary(cancelled=false){
    if(!this._online)return this.solo.endPrimary(cancelled);
    if(cancelled){this.neutralControls();return this._available();}
    if(!this._primaryHeld)return false;this._primaryHeld=false;
    if(this._state)this._state.reelHeld=false;
    return this._action('endPrimary',undefined,Boolean(cancelled));
  }
  technique(){if(!this._online)return this.solo.technique();return this._action('technique');}
  cancelCast(){
    if(!this._online)return this.solo.cancelCast();
    this.neutralControls();return this._action('cancelCast');
  }
  releaseCatch(){
    if(!this._online)return this.solo.releaseCatch();
    if(this.state.phase!=='landed'||!this._available())return false;
    const id=this.state.lastCatch?.id;if(!this._action('releaseCatch'))return false;
    this._releasedCatchId=id;if(id&&this._recordReceipt(`release:${id}`))this.solo.save.totalReleased++;
    this._state.phase='ready';this._state.bobber=null;this._state.fish=null;this._state.reelHeld=false;this._state.tension=0;this._state.methodStatus='Ready to cast';this._refreshCastPreview();return true;
  }
  setDrag(value){if(!this._online)return this.solo.setDrag(value);return this._action('setDrag',clamp(finite(value,.55),.2,.9));}
  setTargetDepth(value){if(!this._online)return this.solo.setTargetDepth(value);return this._action('setTargetDepth',clamp(finite(value,24),3,90));}
  adjustDepth(delta){return this.setTargetDepth(this.state.targetDepth+finite(delta));}
  _gearAllowed(){if(!['ready','landed'].includes(this.state.phase))return this._blocked('Retrieve your line before changing tackle.');return true;}
  equipRod(id){
    if(!this._online)return this.solo.equipRod(id);
    const rod=ROD_BY_ID[id];if(!rod)return false;
    if(!this.location.methods.includes(rod.methodId))return this._blocked('That rod belongs at another water.');
    const required=this.activeCompetition?COMPETITION_BY_ID[this.state.competition.id]?.methodId:null;
    if(required&&rod.methodId!==required)return this._blocked('This event requires its specified fishing method.');
    return this._gearAllowed()&&this._action('equipRod',id);
  }
  equipBait(id){if(!this._online)return this.solo.equipBait(id);if(!BAIT_BY_ID[id]?.methods.includes(this.state.methodId))return this._blocked('Choose bait for your current fishing method.');return this._gearAllowed()&&this._action('equipBait',id);}
  buyRod(id){if(!this._online)return this.solo.buyRod(id);if(!ROD_BY_ID[id])return false;this._event('hint','All rods are available in this room. Choose one suited to this water.');return true;}
  travel(locationId){
    if(!this._online)return this.solo.travel(locationId);
    if(!this.isHost)return this._blocked('The room host chooses the next water.');
    if(this.activeCompetition)return this._blocked('Finish or end the room event before traveling.');
    if(!['ready','landed'].includes(this.state.phase)||this._peers.some(p=>p.connected&& !['ready','landed'].includes(p.phase)))return this._blocked('Everyone needs to retrieve their line before the room travels.');
    return LOCATION_BY_ID[locationId]&&this._available()?this._send({type:'travel',locationId}):false;
  }
  startCompetition(id){
    if(!this._online)return this.solo.startCompetition(id);
    if(!this.isHost)return this._blocked('The room host starts competitions.');
    if(this.activeCompetition)return this._blocked('Finish or end the current event first.');
    if((this._room?.players||[]).filter(p=>p.connected).length<2)return this._blocked('A room event needs at least two connected anglers.');
    if(!['ready','landed'].includes(this.state.phase)||this._peers.some(p=>p.connected&&!['ready','landed'].includes(p.phase)))return this._blocked('Everyone needs to retrieve their line before the event starts.');
    return COMPETITION_BY_ID[id]&&this._available()?this._send({type:'startCompetition',id}):false;
  }
  endCompetition(){if(!this._online)return this.solo.endCompetition();if(!this.isHost)return this._blocked('The room host ends the event.');return this._available()&&this._send({type:'endCompetition'});}
  getCompetitionStandings(){
    if(!this._online)return this.solo.getCompetitionStandings();
    const rows=this._state?.competition?.standings||this._room?.competition?.standings||[];
    return rows.map((row,i)=>({...row,rank:row.rank??i+1,player:row.id===this._playerId,isPlayer:row.id===this._playerId,simulated:false}));
  }
}
