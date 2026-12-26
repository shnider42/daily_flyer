// Private room transport. Only the public code goes in invitations. A tab keeps
// its own reconnect ticket across reloads without sharing it with the other player.
const BasementLink=(()=>{
 const url='wss://dfe-indoor-rooms.onrender.com/match'
 const storageKey='dfe.indoor.seat.v1'
 const valid=code=>typeof code==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(code)
 function saved(){
  try{
   let p=JSON.parse(sessionStorage.getItem(storageKey))
   if(valid(p?.code)&&typeof p.token==='string'&&Date.now()-p.when<1800000)return {t:'resume',code:p.code,token:p.token}
  }catch{}
 }
 function store(value){
  try{if(!value)sessionStorage.removeItem(storageKey);else sessionStorage.setItem(storageKey,JSON.stringify({...value,when:Date.now()}))}catch{}
 }
 function connect(request,notify){
  let socket,closed=false,timer,tries=0,last=0,first=performance.now(),lastPing=0,lastInput='',sent=0,received=0
  const info={code:request.code||'',seat:null,active:false,state:null,rtt:65,send,exit,drive,check}
  function send(t,props={}){
   if(!socket||socket.readyState!==1||!info.active)return
   socket.send(JSON.stringify({t,playId:info.state?.playId,...props}))
  }
  function drive(v,action='move'){
   if(!info.active||!info.state||info.state.paused||!info.state.count&&info.state.g.phase!=='live')return
   const tick=performance.now()
   let props={x:Math.round(v.x*100)/100,y:Math.round(v.y*100)/100,soft:!!v.soft}
   const key=JSON.stringify(props)
   if(action==='move'&&(tick-sent<(lastInput===key?120:21)||socket.bufferedAmount>2000))return
   lastInput=key;sent=tick;send(action,props)
  }
  function exit(reason='leave'){
   if(closed)return
   closed=true;clearTimeout(timer);clearInterval(watch)
   if(reason==='leave')send('leave')
   const previous=saved()
   if(previous?.token===request.token&&previous?.code===request.code)store(null)
   const old=socket;socket=null;old?.close()
   info.active=false
   notify('end',reason)
  }
  function retry(){
   if(closed)return
   const old=socket;socket=null;old?.close()
   if(info.active){first=performance.now();tries=0}
   info.active=false
   if(performance.now()-first>87000)return exit('timeout')
   notify('connecting',request.t==='resume')
   clearTimeout(timer)
   timer=setTimeout(open,Math.min(5500,500*2**Math.min(4,tries++)))
  }
  function open(){
   if(closed)return
   last=performance.now()
   let ws
   try{socket=ws=new WebSocket(url)}catch{return retry()}
   ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify(request))}
   ws.onmessage=e=>{
    if(socket!==ws)return
    last=performance.now()
    let data
    try{data=JSON.parse(e.data)}catch{return}
    if(data.t==='error'||data.t==='closed')return exit(data.reason)
    if(data.t==='welcome'){
     info.code=data.code;info.seat=data.seat;info.active=true;lastPing=0;lastInput=''
     request={t:'resume',code:data.code,token:data.token};store(request)
    }else if(data.t==='state'&&info.active){
     if(data.seq<=received)return
     received=data.seq
     const prev=info.state
     info.state=data;info.at=performance.now()
     notify('state',data,prev)
    }else if(data.t==='pong'){
     let rtt=performance.now()-data.stamp
     if(rtt>0&&rtt<3000)info.rtt=.65*info.rtt+.35*rtt
     store(request)
    }
   }
   ws.onerror=()=>{} // close follows an unsuccessful handshake
   ws.onclose=()=>{if(socket===ws)retry()}
  }
  function check(){
   if(!socket||closed)return
   const now=performance.now()
   if(now-last>(info.active?10000:30000)){retry();return}
   if(info.active&&now-lastPing>2500){lastPing=now;send('ping',{stamp:now})}
  }
  let watch=setInterval(check,1000)
  open();return info
 }
 // Extrapolate only visuals. The room alone can change the score, noise, ball
 // ownership or the outcome of a collision. Position estimates reset every play.
 function animate(link,s,dir,dt){
  const g=link.state?.g
  if(!link.active||!g||g.phase!=='live'||link.state.count||link.state.paused)return
  const age=Math.min(90,Math.max(0,performance.now()-link.at))
  const look=Math.min(.1,(age+link.rtt*.5)/1000)
  for(let i=0;i<2;i++){
    let current=s.kids[i],auth=g.kids[i],pred={...auth,wall:1,cling:1}
    if(i===link.seat){
     let world={...g,local:true,target:null,events:[]}
     for(let j=0;j<Math.round(look*120);j++)League.move(world,pred,dir,1/120)
    }else{
     pred.x+=pred.vx*look;pred.y+=pred.vy*look
    }
    if(!League.free(pred)){pred.x=auth.x;pred.y=auth.y}
    const f=League.dist(current,pred)>28?1:1-Math.exp(-dt*46)
    current.x+=(pred.x-current.x)*f;current.y+=(pred.y-current.y)*f
    if(!League.free(current)){current.x=auth.x;current.y=auth.y}
  }
  if(g.air&&s.air){
   const a=s.air
   a.elapsed=Math.min(a.flight,g.air.elapsed+look)
   const f=a.elapsed/a.flight
   a.point={x:a.from.x+(a.to.x-a.from.x)*f,y:a.from.y+(a.to.y-a.from.y)*f}
  }
 }
 return {valid,saved,connect,animate}
})()
