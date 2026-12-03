/** Room transport. All combat and progression remain on the server. */
export class Network {
  constructor({onStatus=()=>{},onLobby=()=>{},onStart=()=>{},onSnapshot=()=>{},onError=()=>{},onClose=()=>{},url}={}){
    Object.assign(this,{onStatus,onLobby,onStart,onSnapshot,onError,onClose});
    this.url=url||`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/ws`;
    this.socket=null;this.connected=false;this.latency=null;this.code=null;this.playerId=null;this.selfId=null;
    this._token=null;this._closed=false;this._retry=0;this._retryTimer=null;this._pingTimer=null;this._seq=0;this._connecting=null;this._acceptRoom=false;this._operation=0;this._expectedRequest=null;
    this._storageKey='dfe-riftline-online-session';
    try{const saved=JSON.parse(sessionStorage.getItem(this._storageKey)||'null');if(saved?.code&&saved?.token){this.code=saved.code;this._token=saved.token;this._acceptRoom=true;}}catch{}
  }
  _status(state,message){this.onStatus({state,message});}
  _save(){try{if(this.code&&this._token)sessionStorage.setItem(this._storageKey,JSON.stringify({code:this.code,token:this._token}));else sessionStorage.removeItem(this._storageKey);}catch{}}
  _clearSession(){this.code=null;this._token=null;this.playerId=null;this.selfId=null;this._acceptRoom=false;this._save();}
  async connect(){
    if(this.connected)return this;
    if(this._connecting)return this._connecting;
    this._closed=false;clearTimeout(this._retryTimer);
    this._status(this._retry?'reconnecting':'connecting',this._retry?'Reconnecting to your arena…':'Connecting to the arena…');
    this._connecting=new Promise((resolve,reject)=>{
      const socket=new WebSocket(this.url);this.socket=socket;
      let settled=false;
      const timeout=setTimeout(()=>{if(socket.readyState!==WebSocket.OPEN)socket.close();if(!settled){settled=true;reject(new Error('The arena is waking up. Try again in a moment.'));}},18000);
      socket.addEventListener('open',()=>{
        if(this.socket!==socket||this._closed){socket.close();if(!settled){settled=true;reject(new Error('Connection cancelled.'));}return;}
        clearTimeout(timeout);this.connected=true;this._retry=0;this._status('connected','Connected');
        if(this.code&&this._token){this._expectedRequest=++this._operation;this._send({type:'resume',code:this.code,token:this._token,requestId:this._expectedRequest});}
        clearInterval(this._pingTimer);this._pingTimer=setInterval(()=>this.ping(),5000);this.ping();
        if(!settled){settled=true;resolve(this);}
      });
      socket.addEventListener('message',event=>{
        if(this.socket!==socket||this._closed)return;
        let data;try{data=JSON.parse(event.data);}catch{return;}
        if(data.type==='session'&&this._acceptRoom&&(data.requestId===undefined||data.requestId===this._expectedRequest)){this.code=data.code;this._token=data.token;this.playerId=data.playerId;this.selfId=data.selfId;this._seq=0;this._save();}
        else if(data.type==='lobby'&&this._acceptRoom&&data.code===this.code){this.selfId=data.selfId;this.onLobby(data);}
        else if(data.type==='start'&&this._acceptRoom&&data.code===this.code){this.playerId=data.playerId;this.onStart(data);}
        else if(data.type==='snapshot'&&this._acceptRoom&&this.code&&(!data.code||data.code===this.code))this.onSnapshot(data.state);
        else if(data.type==='notice'&&this._acceptRoom)this._status('connected',data.message);
        else if(data.type==='pong'&&Number.isFinite(data.at))this.latency=Math.max(0,Math.round(performance.now()-data.at));
        else if(data.type==='left'&&!this._acceptRoom)this._status('connected','Left the room');
        else if(data.type==='error'){
          if(['resume_expired','room_expired','server_restart'].includes(data.code))this._clearSession();
          const error=new Error(data.message||'The arena could not complete that action.');error.code=data.code;this.onError(error);
        }
      });
      socket.addEventListener('error',()=>{
        if(!settled){settled=true;reject(new Error('Could not reach the arena. The free server may still be waking up.'));}
      });
      socket.addEventListener('close',event=>{
        clearTimeout(timeout);
        if(this.socket!==socket){if(!settled){settled=true;reject(new Error('Connection cancelled.'));}return;}
        clearInterval(this._pingTimer);
        this.connected=false;this._connecting=null;
        if(!settled){settled=true;reject(new Error('The arena connection closed before it was ready.'));}
        this.onClose({code:event.code,reason:event.reason,reconnecting:event.code!==4002&&!this._closed&&!!this._token});
        if(event.code===4002){this._clearSession();this._closed=true;this._status('disconnected','This session was opened in another tab.');const error=new Error('This session was opened in another tab.');error.code='session_replaced';this.onError(error);return;}
        if(!this._closed&&this._token&&this._retry<8){
          const delay=Math.min(6000,600*2**this._retry++);this._status('reconnecting','Connection lost. A bot is covering your hero while you reconnect…');
          this._retryTimer=setTimeout(()=>this.connect().catch(error=>this.onError(error)),delay);
        }else {this._status('disconnected',event.reason||'Disconnected');if(!this._closed&&this._token){const error=new Error('Could not reconnect to your match. Return to the online lobby to try again.');error.code='connection_lost';this.onError(error);}}
      });
    });
    try{return await this._connecting;}finally{if(this.connected)this._connecting=null;}
  }
  _send(packet){if(!this.socket||this.socket.readyState!==WebSocket.OPEN)return false;this.socket.send(JSON.stringify(packet));return true;}
  create({name,heroId,difficulty='standard'}={}){this._acceptRoom=true;this._expectedRequest=++this._operation;return this._send({type:'create',name,heroId,difficulty,requestId:this._expectedRequest});}
  join({code,name,heroId,team}={}){this._acceptRoom=true;this._expectedRequest=++this._operation;return this._send({type:'join',code,name,heroId,team,requestId:this._expectedRequest});}
  select({heroId,team,name,difficulty}={}){return this._send({type:'select',heroId,team,name,difficulty});}
  start(){return this._send({type:'start'});}
  sendInput(input){return this._send({type:'input',seq:++this._seq,input});}
  ping(){return this._send({type:'ping',at:performance.now()});}
  leave(){this._send({type:'leave'});this._expectedRequest=++this._operation;this._clearSession();}
  close(){this._closed=true;clearTimeout(this._retryTimer);clearInterval(this._pingTimer);this.connected=false;this._connecting=null;const socket=this.socket;this.socket=null;socket?.close(1000,'Client closed');}
}
