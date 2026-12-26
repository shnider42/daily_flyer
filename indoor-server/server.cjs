'use strict'
// One authoritative match per code. The browser and server run the same field and rules.
const http=require('node:http')
const {randomBytes,randomInt}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {WebSocketServer,WebSocket}=require('ws')
const base=join(__dirname,'../apps/pocket-indoor-football')
const League=runInNewContext(['room.js','engine.js'].map(f=>readFileSync(join(base,f),'utf8')).join('\n;')+';League')
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ORIGIN='https://dfe-pocket-indoor-football.onrender.com'
const STEP=1/120
const empty=()=>({x:0,y:0,soft:false})
const num=(x,lo,hi)=>Number.isFinite(x)?Math.min(hi,Math.max(lo,x)):0
const ready=room=>room.seats.every(p=>p?.ws?.readyState===WebSocket.OPEN)
const send=(ws,msg)=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(msg))}
function serverForRooms({countdown=1650,grace=90000,automatic=true,now=()=>performance.now(),idle=1200000}={}){
 const rooms=new Map()
 const web=http.createServer((req,res)=>{
   const ok=req.url==='/healthz'||req.url==='/'
   res.writeHead(ok?200:404,{'Content-Type':'text/plain','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN})
   res.end(ok?'Indoor Football rooms ready':'Not found')
 })
 const hub=new WebSocketServer({server:web,path:'/match',maxPayload:1024,perMessageDeflate:false,
   verifyClient:({origin})=>!origin||origin===ORIGIN||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)})
 function broadcast(r,essential=true){
   const g=r.game
   const kids=g.kids.map(p=>({team:p.team,x:p.x,y:p.y,dx:p.dx,dy:p.dy,vx:p.vx,vy:p.vy,run:p.run||0,pose:p.pose,burst:p.burst,cool:p.cool,stun:p.stun,moved:p.moved,bx:p.bx,by:p.by}))
   const events=g.events.map(({kind,p,pos,what})=>({kind,p:p?{x:p.x,y:p.y}:undefined,pos,what}))
   g.events=[]
   const data=JSON.stringify({t:'state',round:r.round,playId:r.playId,seq:++r.seq,joined:!!r.seats[1],
     connected:r.seats.map(p=>!!p?.ws),paused:r.paused,votes:r.votes,count:r.due?Math.max(1,Math.ceil(r.due-now())):0,
     g:{kids,phase:g.phase,spot:g.spot,down:g.down,score:g.score,side:g.side,passed:g.passed,air:g.air,
        elapsed:g.elapsed,noise:g.noise,warning:g.warning,calls:g.calls,result:g.result,recap:g.recap,lastTag:g.lastTag,events}
   },(key,v)=>typeof v==='number'?Math.round(v*1000)/1000:v)
   for(const seat of r.seats){
     let ws=seat?.ws
     if(ws?.readyState===WebSocket.OPEN&&(essential||ws.bufferedAmount<12000))ws.send(data)
   }
   r.sent=now()
 }
 function fail(ws,reason){send(ws,{t:'error',reason});ws.close(4000,reason)}
 function destroy(r,reason){
   if(!rooms.delete(r.code))return
   for(const seat of r.seats)if(seat?.ws){
     const ws=seat.ws;seat.ws=null
     send(ws,{t:'closed',reason});ws.close(4001,reason)
   }
 }
 function clearInputs(r){
   for(const p of r.seats)if(p){p.input=empty();p.lastInput=0}
 }
 function resetVote(r){r.votes=[false,false];r.due=0;r.playId++;clearInputs(r)}
 function freeze(r){
   if(r.game.phase!=='over')r.paused=true
   resetVote(r)
 }
 function make(){
   let code
   do{code=Array.from({length:6},()=>ABC[randomInt(ABC.length)]).join('')}while(rooms.has(code))
   const r={code,seats:[null,null],game:League.session(0,true),votes:[false,false],due:0,paused:false,round:1,seq:0,playId:1,sent:0,clock:now(),acc:0,last:now()}
   rooms.set(code,r)
   return r
 }
 function bind(ws,m){
   let r,i
   if(m.t==='create'){
     if(rooms.size>=300)return fail(ws,'busy')
     r=make();i=0
   }else{
     if(typeof m.code!=='string'||!rooms.has(m.code))return fail(ws,'missing')
     r=rooms.get(m.code)
     if(m.t==='join'){
       if(r.seats[1])return fail(ws,'full')
       if(!r.seats[0]?.ws)return fail(ws,'away')
       i=1
     }else if(m.t==='resume'){
       i=r.seats.findIndex(p=>p&&p.token===m.token)
       if(i===-1||(!r.seats[i].ws&&now()>=r.seats[i].expiry))return fail(ws,'expired')
       const old=r.seats[i].ws
       if(old){
         r.seats[i].ws=null
         send(old,{t:'closed',reason:'replaced'});old.close(4002,'replaced')
         if(r.seats[1])freeze(r)
       }
     }else return fail(ws,'invalid')
   }
   const seat=r.seats[i]??={token:randomBytes(24).toString('base64url'),input:empty(),lastInput:0}
   seat.ws=ws;seat.expiry=0;ws.room=r;ws.seat=i;r.last=now()
   send(ws,{t:'welcome',code:r.code,seat:i,token:seat.token})
   broadcast(r)
 }
 function lock(r,i,m){
   let g=r.game
   if(r.due||(!r.paused&&g.phase!=='ready'&&g.phase!=='over'))return
   if(m.on!==true&&m.on!==false)return
   if(m.on&&!r.paused&&g.phase==='ready'){
     if(![0,1,2].includes(m.choice))return
     if(i===g.side){
       League.play(g,m.choice)
       if(m.aim&&Number.isFinite(m.aim.x)&&Number.isFinite(m.aim.y))
         g.aimPoint={x:num(m.aim.x,0,560),y:num(m.aim.y,0,280)}
     }else r.cover=m.choice
   }
   r.votes[i]=m.on
   if(r.votes.every(Boolean)){
     if(g.phase==='over'){
       r.game=League.session(0,true);r.round++
       r.game.side=(r.round-1)%2;r.game.spot=r.game.side?410:150
       League.setup(r.game);r.paused=false;resetVote(r)
     }else if(r.paused&&g.phase!=='live'){
       r.paused=false;resetVote(r)
     }else{
       if(!r.paused)League.cover(g,r.cover)
       r.due=now()+countdown;r.paused=false
     }
   }
   broadcast(r)
 }
 function message(ws,raw,binary){
   const time=now()
   if(binary)return fail(ws,'invalid')
   if(time-ws.window>=1000){ws.window=time;ws.n=0}
   if(++ws.n>95)return fail(ws,'rate')
   let m
   try{m=JSON.parse(raw.toString())}catch{return fail(ws,'invalid')}
   if(!m||typeof m.t!=='string')return fail(ws,'invalid')
   const r=ws.room,i=ws.seat
   if(!r)return bind(ws,m)
   const p=r.seats[i]
   if(!rooms.has(r.code)||p.ws!==ws)return
   if(m.t==='leave')return destroy(r,'left')
   if(m.t==='ping'){send(ws,{t:'pong',stamp:num(m.stamp,0,Number.MAX_SAFE_INTEGER)});return}
   if(!ready(r)||m.playId!==r.playId)return
   if(m.t==='pause'&&r.game.phase!=='over'&&!r.paused){
     freeze(r);r.last=time;broadcast(r);return
   }
   if(m.t==='vote'){r.last=time;lock(r,i,m);return}
   const g=r.game
   if(r.paused||!r.due&&g.phase!=='live')return
   if(m.t!=='move'&&m.t!=='burst'&&m.t!=='pass')return
   r.last=time;p.lastInput=time;p.activity=time
   p.input={x:num(m.x,-1,1),y:num(m.y,-1,1),soft:m.soft===true}
   if(r.due||m.t==='move')return
   if(m.t==='burst')League.burst(g,i,p.input)
   if(m.t==='pass'&&i===g.side)League.throwBall(g,1,{x:g.kids[i].x+League.sign(i)*80,y:g.kids[i].y+p.input.y*49})
   if(g.phase==='over')resetVote(r)
   broadcast(r)
 }
 hub.on('connection',ws=>{
   ws.started=now();ws.window=now();ws.n=0;ws.pongAt=now();ws.pingAt=now()
   if(hub.clients.size>650)return fail(ws,'busy')
   ws.on('error',()=>ws.terminate())
   ws.on('pong',()=>ws.pongAt=now())
   ws.on('message',(raw,binary)=>message(ws,raw,binary))
   ws.on('close',()=>{
     const r=ws.room,p=r?.seats[ws.seat]
     if(!p||p.ws!==ws||!rooms.has(r.code))return
     p.ws=null;p.expiry=now()+grace
     if(r.seats[1])freeze(r)
     broadcast(r)
   })
 })
 function tick(){
   const time=now()
   for(const r of rooms.values()){
     let elapsed=Math.min(100,time-r.clock);r.clock=time
     if(r.seats.some(p=>p&&!p.ws&&time>=p.expiry)){destroy(r,'expired');continue}
     if(time-r.last>idle){destroy(r,'idle');continue}
     if(!ready(r)||r.paused)continue
     const g=r.game
     if(r.due){
       if(time<r.due){
         if(time-r.sent>=250)broadcast(r)
         continue
       }
       r.due=0;r.votes=[false,false];r.acc=0;elapsed=0
       if(g.phase==='ready')League.snap(g)
       for(const p of r.seats)p.activity=time
       broadcast(r)
     }
     if(g.phase!=='live'&&g.phase!=='dead')continue
     // Freeze a live play on a stalled connection even before the platform
     // reports a socket close. Synthetic test clocks have no network latency.
     if(automatic&&g.phase==='live'&&r.seats.some(p=>time-p.activity>1400)){
       freeze(r);broadcast(r);continue
     }
     const before=g.phase
     r.acc+=elapsed/1000
     const inputs=r.seats.map(p=>time-p.lastInput>350?empty():p.input)
     while(r.acc>=STEP&&g.phase===before){League.tick(g,inputs,STEP);r.acc-=STEP}
     if(g.phase!==before){
       resetVote(r);r.acc=0
       broadcast(r)
     }else if(g.phase==='live'&&time-r.sent>=32)broadcast(r,false)
   }
 }
 function heart(){
   for(const ws of hub.clients){
     let time=now()
     if(!ws.room&&time-ws.started>12000||time-ws.pongAt>15000){ws.terminate();continue}
     if(ws.readyState===WebSocket.OPEN&&time-ws.pingAt>4500){ws.pingAt=time;ws.ping()}
   }
 }
 const timer=automatic?setInterval(tick,8):null
 const watch=automatic?setInterval(heart,1000):null
 function stop(){
   clearInterval(timer);clearInterval(watch)
   for(const r of rooms.values())destroy(r,'restart')
   for(const ws of hub.clients)ws.terminate()
   hub.close();web.close()
 }
 return {web,stop,tick}
}
module.exports={serverForRooms}
if(require.main===module){
 const app=serverForRooms()
 app.web.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Indoor Football listening'))
 process.once('SIGTERM',app.stop)
}
