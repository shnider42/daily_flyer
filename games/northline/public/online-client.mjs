/** Northline room transport. No socket is opened until a player creates, joins, or resumes. */
export const ONLINE_SESSION_KEY='northline.online.session.v1';
const CARS=new Set(['metro','kestrel','tempest','vector','sprite','aurora']);
const TRACKS=new Set(['harbor','ridge','airfield']);
const NEUTRAL=Object.freeze({steer:0,throttle:0,brake:0,handbrake:false,automatic:true,gearUp:false,gearDown:false});
const finite=(value,fallback=0)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,finite(value)));
const safeStorage=()=>{try{return globalThis.sessionStorage;}catch{return null;}};
const driverName=value=>String(value||'Driver').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,18)||'Driver';
const carChoice=({car,color}={})=>({car:CARS.has(car)?car:'metro',...(/^#[\da-f]{6}$/i.test(color||'')?{color:String(color)}:{})});
const optionsChoice=({mode,track,laps}={})=>({mode:mode==='cruise'?'cruise':'race',track:TRACKS.has(track)?track:'harbor',laps:[1,3,5].includes(Number(laps))?Number(laps):3});
const normalizeInput=(value={})=>({steer:clamp(value.steer,-1,1),throttle:clamp(value.throttle,0,1),brake:clamp(value.brake,0,1),handbrake:value.handbrake===true,automatic:true,gearUp:false,gearDown:false});
const isNeutral=input=>input.steer===0&&input.throttle===0&&input.brake===0&&!input.handbrake;
const validSession=value=>!!value&&typeof value.id==='string'&&value.id.length>0&&value.id.length<=100&&typeof value.code==='string'&&/^[A-Z0-9]{6}$/.test(value.code)&&typeof value.token==='string'&&value.token.length>=16&&value.token.length<=256;

export class OnlineClient {
  constructor({url,onRoom,onSnapshot,onStatus,onError,onResults,onSession,
    WebSocketImpl=globalThis.WebSocket,storage=safeStorage(),now=()=>Date.now(),
    setTimeoutFn=(fn,ms)=>setTimeout(fn,ms),clearTimeoutFn=id=>clearTimeout(id),
    retryWindowMs=90000,connectTimeoutMs=18000,heartbeatMs=5000,staleConnectionMs=16000}={}){
    this.url=url;this._WebSocket=WebSocketImpl;this._storage=storage;this._now=now;
    this._setTimer=setTimeoutFn;this._clearTimer=clearTimeoutFn;
    this._retryWindowMs=retryWindowMs;this._connectTimeoutMs=connectTimeoutMs;
    this._heartbeatMs=heartbeatMs;this._staleConnectionMs=staleConnectionMs;
    this._callbacks={onRoom,onSnapshot,onStatus,onError,onResults,onSession};
    this._socket=null;this._epoch=0;this._attempt=0;this._active=false;
    this._retryTimer=null;this._connectTimer=null;this._heartbeatTimer=null;this._deadlineTimer=null;
    this._deadlineAt=0;this._initialRequest=null;this._seq=0;this._lastInputAt=-Infinity;
    this._lastInput={...NEUTRAL};this._lastMessageAt=0;this._pingSent=null;
    this.session=this._readSession();this.id=this.session?.id||null;
    this.room=null;this.connected=false;this.ping=null;
    this.status={state:'disconnected',message:'Create a room or join a friend.',attempt:0};
  }

  create({name,car,color,options}={}){
    return this._begin({type:'create',name:driverName(name),...carChoice({car,color}),options:optionsChoice(options)});
  }
  join({code,name,car,color}={}){
    code=String(code||'').trim().toUpperCase();
    if(!/^[A-Z0-9]{6}$/.test(code))return this._localError('INVALID_CODE','Enter the six-character room code.');
    return this._begin({type:'join',code,name:driverName(name),...carChoice({car,color})});
  }
  resume(){
    if(this.connected)return true;
    const session=this.session||this._readSession();
    if(!validSession(session))return this._localError('NO_SESSION','No saved room to reconnect to. Create a room or enter a friend’s code.');
    return this._begin({type:'resume',code:session.code,token:session.token},session);
  }
  ready(ready){return this._roomSend({type:'ready',ready:ready===true});}
  configure(options){return this._roomSend({type:'configure',options:optionsChoice(options)});}
  selectCar(choice){return this._roomSend({type:'car',...carChoice(choice)});}
  start(){return this._roomSend({type:'start'});}
  returnLobby(){return this._roomSend({type:'lobby'});}
  recover(){return this._roomSend({type:'recover'});}

  /** Latest controls at at most 30 Hz; release/neutral and brake engagement bypass the wait once. */
  sendInput(value){
    if(!this.connected||!this._socket||this._socket.readyState!==1||!this.room)return null;
    if((this._socket.bufferedAmount||0)>65536)return null;
    const input=normalizeInput(value),now=this._now();
    const released=(isNeutral(input)&&!isNeutral(this._lastInput))||
      (input.throttle===0&&this._lastInput.throttle>0)||
      (input.brake>0&&this._lastInput.brake===0)||(input.handbrake&&!this._lastInput.handbrake);
    if(!released&&now-this._lastInputAt<1000/30)return null;
    const seq=this._seq+1;
    if(!this._send({type:'input',seq,input}))return null;
    this._seq=seq;this._lastInputAt=now;this._lastInput=input;
    return seq;
  }

  leave(){
    if(this.connected){this._send({type:'input',seq:++this._seq,input:{...NEUTRAL}});this._send({type:'leave'});}
    this._resetConnection();this._clearSession();this.room=null;this.id=null;this.ping=null;
    this._initialRequest=null;this._seq=0;this._lastInput={...NEUTRAL};
    this._emit('onRoom',null);this._setStatus('disconnected','You left the room.');
  }

  _begin(request,resumeSession=null){
    if(this.connected)this._send({type:'leave'});
    this._resetConnection();
    if(resumeSession){this.session={...resumeSession};this.id=resumeSession.id;}
    else{this._clearSession();this.id=null;this._seq=0;}
    this.room=null;this.ping=null;this._emit('onRoom',null);
    this._lastInputAt=-Infinity;this._lastInput={...NEUTRAL};
    this._active=true;this._attempt=0;this._initialRequest=request;
    this._deadlineAt=this._now()+this._retryWindowMs;
    this._armDeadline();this._connect();return true;
  }

  _connect(){
    if(!this._active)return;
    if(this._now()>=this._deadlineAt){this._giveUp();return;}
    this._attempt++;
    const reconnecting=!!this.session;
    this._setStatus(reconnecting?'reconnecting':'connecting',
      reconnecting?'Reconnecting to your room…':this._attempt>1?'Waking the online server… This can take about a minute.':'Connecting to Northline…');
    if(typeof this._WebSocket!=='function'||typeof this.url!=='string'||!/^wss?:\/\//i.test(this.url)){
      this._terminal({code:'UNAVAILABLE',message:'Online play is unavailable at this address. Open the published game and try again.',recoverable:false});return;
    }
    const epoch=this._epoch;
    let socket;
    try{socket=new this._WebSocket(this.url);this._socket=socket;}
    catch{this._lost();return;}
    const current=()=>this._active&&this._epoch===epoch&&this._socket===socket;
    this._connectTimer=this._setTimer(()=>{if(current())this._lost();},Math.min(this._connectTimeoutMs,this._deadlineAt-this._now()));
    socket.onopen=()=>{
      if(!current())return;
      const request=this.session?{type:'resume',code:this.session.code,token:this.session.token}:this._initialRequest;
      if(request)this._send(request);
    };
    socket.onmessage=event=>{
      if(!current())return;
      let packet;
      try{packet=JSON.parse(typeof event.data==='string'?event.data:String(event.data));}catch{return;}
      if(!packet||typeof packet!=='object'||Array.isArray(packet)||typeof packet.type!=='string')return;
      this._lastMessageAt=this._now();this._message(packet);
    };
    socket.onerror=()=>{/* Browsers report errors without useful details; close or the handshake timeout retries. */};
    socket.onclose=event=>{
      if(!current())return;
      if(event.code===4001){this._terminal({code:'SESSION_REPLACED',message:'This driver reconnected in another tab. Create or join a room here to drive separately.',recoverable:false});return;}
      this._lost();
    };
  }

  _message(packet){
    if(packet.type==='welcome'){
      const session={id:packet.id,code:packet.code,token:packet.token};
      if(!validSession(session)){
        this._terminal({code:'PROTOCOL_ERROR',message:'The server returned an invalid room. Please create or join a room again.',recoverable:false});return;
      }
      this.session=session;this.id=session.id;this.connected=true;this._lastMessageAt=this._now();
      this._lastInput={...NEUTRAL};this._lastInputAt=-Infinity;
      this._clearOne('_connectTimer');this._clearOne('_deadlineTimer');this._deadlineAt=0;
      this._saveSession();this._setStatus('connected',`Connected to room ${session.code}.`);
      this._emit('onSession',{...session});this._heartbeat();return;
    }
    if(packet.type==='error'){
      const error={code:typeof packet.code==='string'?packet.code:'SERVER_ERROR',message:typeof packet.message==='string'?packet.message:'The online server could not complete that action.',recoverable:packet.recoverable===true};
      if(!error.recoverable)this._terminal(error);
      else this._emit('onError',error);
      return;
    }
    if(!this.connected)return;
    if(packet.type==='room'&&packet.room&&typeof packet.room==='object'&&Array.isArray(packet.room.players)){
      this.room=packet.room;this._emit('onRoom',this.room);return;
    }
    if(packet.type==='snapshot'&&Array.isArray(packet.cars)){
      const own=packet.cars.find(car=>car.id===this.id);
      if(Number.isSafeInteger(own?.ack)&&own.ack>=0)this._seq=Math.max(this._seq,own.ack);
      this._emit('onSnapshot',packet);return;
    }
    if(packet.type==='results'&&Array.isArray(packet.results)){this._emit('onResults',packet);return;}
    if(packet.type==='pong'&&typeof packet.sent==='number'&&packet.sent===this._pingSent){
      this.ping=Math.max(0,Math.round(this._now()-packet.sent));
    }
  }

  _heartbeat(){
    this._clearOne('_heartbeatTimer');
    if(!this._active||!this.connected)return;
    if(this._now()-this._lastMessageAt>this._staleConnectionMs){this._lost();return;}
    this._pingSent=this._now();this._send({type:'ping',sent:this._pingSent});
    this._heartbeatTimer=this._setTimer(()=>this._heartbeat(),this._heartbeatMs);
  }

  _lost(){
    if(!this._active)return;
    this._dropSocket();this.connected=false;this.ping=null;
    this._lastInput={...NEUTRAL};this._lastInputAt=-Infinity;
    if(!this._deadlineAt){this._deadlineAt=this._now()+this._retryWindowMs;this._attempt=0;this._armDeadline();}
    if(this._now()>=this._deadlineAt){this._giveUp();return;}
    this._setStatus(this.session?'reconnecting':'connecting',this.session?
      'Connection lost. Rejoining your room… Your car is braking.':
      'Waking the online server… This can take about a minute.');
    const delay=Math.min(6000,500*2**Math.min(4,Math.max(0,this._attempt-1)),this._deadlineAt-this._now());
    this._clearOne('_retryTimer');
    this._retryTimer=this._setTimer(()=>{this._retryTimer=null;this._connect();},delay);
  }

  _armDeadline(){
    this._clearOne('_deadlineTimer');
    this._deadlineTimer=this._setTimer(()=>this._giveUp(),Math.max(0,this._deadlineAt-this._now()));
  }
  _giveUp(){
    if(!this._active)return;
    this._resetConnection();
    const error={code:'CONNECTION_TIMEOUT',message:this.session?
      'Could not reconnect. The room may have closed. Try reconnecting, or create a new room.':
      'The online server did not wake up. Check your connection and try again.',recoverable:false};
    this._setStatus('error',error.message);this._emit('onError',error);
  }
  _terminal(error){
    this._resetConnection();this._clearSession();this.id=null;this.room=null;
    this._emit('onRoom',null);this._setStatus('error',error.message);this._emit('onError',error);
  }
  _localError(code,message){
    const error={code,message,recoverable:true};
    if(!this.connected)this._setStatus('error',message);
    this._emit('onError',error);return false;
  }
  _roomSend(packet){return this.connected&&!!this.room?this._send(packet):false;}
  _send(packet){
    const socket=this._socket;
    if(!socket||socket.readyState!==1)return false;
    try{socket.send(JSON.stringify(packet));return true;}catch{this._lost();return false;}
  }
  _dropSocket(){
    this._clearOne('_connectTimer');this._clearOne('_heartbeatTimer');
    const socket=this._socket;this._socket=null;
    if(socket){socket.onopen=null;socket.onmessage=null;socket.onclose=null;socket.onerror=null;try{socket.close(1000,'Client reconnecting or leaving');}catch{}}
  }
  _resetConnection(){
    this._active=false;this._epoch++;this.connected=false;
    this._clearOne('_retryTimer');this._clearOne('_deadlineTimer');this._dropSocket();this._deadlineAt=0;
  }
  _clearOne(name){if(this[name]!==null){this._clearTimer(this[name]);this[name]=null;}}
  _readSession(){
    try{const value=JSON.parse(this._storage?.getItem(ONLINE_SESSION_KEY)||'null');return validSession(value)?{id:value.id,code:value.code,token:value.token}:null;}catch{return null;}
  }
  _saveSession(){try{if(this.session)this._storage?.setItem(ONLINE_SESSION_KEY,JSON.stringify(this.session));}catch{/* Driving is still available when browser storage is blocked. */}}
  _clearSession(){this.session=null;try{this._storage?.removeItem(ONLINE_SESSION_KEY);}catch{}this._emit('onSession',null);}
  _setStatus(state,message){this.status={state,message,attempt:this._attempt};this._emit('onStatus',this.status);}
  _emit(name,payload){try{this._callbacks[name]?.(payload);}catch{/* App callbacks must not interrupt transport cleanup or reconnect. */}}
}
