'use strict'

// One seat per tab and venue. The invite code is public. The independent
// session value never enters the invite, history, status text or game state.
globalThis.RoomLink=(()=>{
  const key=url=>'pf.room.v1.'+url
  const validCode=code=>typeof code==='string'&&/^[A-Z0-9]{6}$/.test(code)
  const events=['offline','online','pagehide','pageshow','focus']
  const seatGrace=120000,firstConnect=85000,handshake=17500
  function read(url){
    try{
      const saved=JSON.parse(sessionStorage.getItem(key(url)))
      if(validCode(saved?.code)&&typeof saved.token==='string'&&/^[a-f0-9]{64}$/.test(saved.token))return saved
    }catch{} // Some browser privacy settings disable storage.
  }
  function createToken(){
    const bytes=crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  }

  return class RoomLink{
    #token
    #socket=null
    #request=null
    #retry=null
    #watch=null
    #ready=false
    #queued=false
    #suspended=false
    #offline=false
    #attempts=0
    #deadline=0
    #opening=0
    #heard=0
    #ping=0

    static saved(url){return read(url)?.code||''}
    constructor(url,callbacks={}){
      this.url=url
      this.callbacks=callbacks
    }
    get readyState(){
      if(!this.#request)return 3
      return this.#ready&&this.#socket?.readyState===1?1:0
    }
    get bufferedAmount(){return this.#socket?.bufferedAmount||0}

    connect(packet){
      if(this.#request)this.close()
      const saved=read(this.url)
      const code=String(packet.code||'').trim().toUpperCase()
      if(packet.type!=='create'&&saved&&saved.code===code){
        this.#token=saved.token
        this.#request={type:'resume',code}
      }else{
        if(packet.type==='resume')return this.callbacks.error?.('No saved seat in this tab. Join with your room code.')
        try{this.#token=createToken()}
        catch{return this.callbacks.error?.('Open the game over HTTPS to join a room.')}
        this.#request=packet.type==='join'?{...packet,code,wait:true}:{...packet}
      }
      this.#deadline=Date.now()+(this.#request.type==='resume'?seatGrace:firstConnect)
      this.#attempts=0
      this.#suspended=false
      this.#offline=navigator.onLine===false
      for(const event of events)window.addEventListener(event,this)
      document.addEventListener('visibilitychange',this)
      this.#watch=setInterval(()=>this.#check(),2000)
      this.callbacks.status?.(this.#offline?'Offline. Waiting for a connection…':this.#request.type==='resume'?
        'Rejoining '+code+'…':'Connecting… The first room can take a minute to wake up.')
      this.#open()
    }

    // Do not queue control frames. The game supplies fresh input after it
    // receives the new authoritative snapshot, even after a short outage.
    send(json){
      if(this.readyState!==1)return false
      try{this.#socket.send(json);return true}
      catch{this.#lost();return false}
    }
    close(){
      if(!this.#request)return
      this.#stop(true,true)
    }
    #stop(leave,forget){
      clearInterval(this.#watch)
      for(const event of events)window.removeEventListener(event,this)
      document.removeEventListener('visibilitychange',this)
      if(leave&&this.#socket?.readyState===1){
        try{this.#socket.send('{"type":"leave"}')}catch{}
      }
      if(forget&&read(this.url)?.token===this.#token){
        try{sessionStorage.removeItem(key(this.url))}catch{}
      }
      this.#request=this.#token=null
      this.#disconnect()
    }
    #fail(message,forget=false){
      this.#stop(false,forget)
      this.callbacks.error?.(message)
    }
    #disconnect(){
      clearTimeout(this.#retry)
      this.#retry=null
      const ws=this.#socket
      this.#socket=null
      this.#queued=this.#ready=false
      ws?.close()
    }
    #lost(){
      if(!this.#request)return
      if(this.#queued)this.#deadline=Date.now()+firstConnect
      const wasReady=this.#ready
      this.#disconnect()
      if(wasReady){
        this.#deadline=Date.now()+seatGrace
        this.callbacks.lost?.()
      }
      if(!this.#request||this.#suspended)return
      if(this.#offline)return this.callbacks.status?.('Offline. Waiting for a connection…')
      if(Date.now()>=this.#deadline)return this.#timeout()
      const resuming=this.#request.type==='resume'
      if(!this.#attempts)this.callbacks.status?.(resuming?'Reconnecting to '+this.#request.code+'…':'Retrying the race server…')
      const delay=Math.min(4500,(resuming?250:900)*2**this.#attempts++)
      this.#retry=setTimeout(()=>this.#open(),delay*(.8+Math.random()*.4))
    }
    #timeout(){
      this.#fail(this.#request.type==='resume'?
        'Could not reconnect to '+this.#request.code+'. Try rejoining with the same code.':
        'The race server did not respond. Try again shortly.')
    }
    #open(){
      if(!this.#request||this.#offline||this.#suspended||this.#socket)return
      clearTimeout(this.#retry)
      this.#retry=null
      this.#opening=Date.now()
      if(this.#opening>=this.#deadline)return this.#timeout()
      let ws
      try{ws=this.#socket=new WebSocket(this.url)}
      catch{return this.#fail('Cannot open a connection to the race server.')}
      ws.onopen=()=>{
        if(ws!==this.#socket)return
        // Retry the exact same create/join token until a room is confirmed.
        // This lets the server recognize a lost first acknowledgement.
        try{ws.send(JSON.stringify({...this.#request,session:this.#token}))}
        catch{this.#lost()}
      }
      ws.onclose=e=>{
        if(ws!==this.#socket)return
        if(e?.code===4001)return this.#replaced()
        this.#lost()
      }
      ws.onmessage=e=>{
        if(ws!==this.#socket)return
        let msg
        try{msg=JSON.parse(e.data)}catch{}
        if(!msg||typeof msg.type!=='string')return this.#fail('Invalid race data. Reload the game.')
        this.#heard=Date.now()
        if(msg.type==='pong')return
        if(msg.type==='replaced')return this.#replaced()
        if(msg.type==='queued'&&this.#request.type==='join'&&msg.code===this.#request.code){
          this.#queued=true
          this.#attempts=0
          return this.callbacks.status?.('Race in progress. Waiting to join '+msg.code+' when a seat opens in the next lobby.')
        }
        if(msg.type==='error'){
          if(msg.retry)return this.callbacks.message?.(msg)
          return this.#fail(msg.message||'Could not join the room.',true)
        }
        if(msg.type==='room'){
          if(msg.persistent!==true||!validCode(msg.code)||(this.#request.type!=='create'&&msg.code!==this.#request.code))
            return this.#fail('Race server version changed. Reload the game.')
          if(!this.#ready){
            this.#request={type:'resume',code:msg.code}
            this.#queued=false
            this.#ready=true
            this.#attempts=0
            this.#ping=0
            try{sessionStorage.setItem(key(this.url),JSON.stringify({code:msg.code,token:this.#token}))}catch{}
          }
        }
        if(this.#ready)this.callbacks.message?.(msg)
      }
    }
    #replaced(){
      this.#fail('Your seat was opened in another tab.',true)
    }
    #check(){
      if(!this.#socket)return
      const now=Date.now()
      if(!this.#ready&&!this.#queued){
        if(now-this.#opening>handshake||now>=this.#deadline)this.#lost()
        return
      }
      // Browser WebSockets can remain OPEN after a phone changes networks.
      // Ordinary race snapshots double as proof of life. Only quiet sockets
      // need the extra ping, including while waiting between races.
      if(now-this.#heard>14000)return this.#lost()
      if(now-this.#heard>4500&&now-this.#ping>4500){
        this.#ping=now
        try{this.#socket.send('{"type":"ping"}')}
        catch{this.#lost()}
      }
    }

    handleEvent(event){
      if(!this.#request)return
      if(event.type==='pagehide'){
        // Refresh and the back/forward cache are transport interruptions,
        // never an intentional release of the player's seat.
        this.#suspended=true
        this.#lost()
        return
      }
      if(event.type==='offline'){
        this.#offline=true
        this.#lost()
        return
      }
      if(event.type==='visibilitychange'&&document.hidden)return
      if(event.type==='pageshow')this.#suspended=false
      if(this.#suspended)return
      const offline=this.#offline
      this.#offline=event.type!=='online'&&navigator.onLine===false
      if(this.#offline)return
      if(this.#socket)return this.#check()
      if(this.#request.type==='resume'){
        const saved=read(this.url)
        if(saved&&saved.token!==this.#token)return this.#replaced()
        // Let the server judge expiry when the phone slept past our local
        // timer. It may still have the seat if loss detection was delayed.
        this.#deadline=Math.max(this.#deadline,Date.now()+handshake+2000)
      }
      if(offline)this.callbacks.status?.('Connection restored. Contacting the race server…')
      this.#open()
    }
  }
})()
