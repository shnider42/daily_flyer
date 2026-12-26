// Basement house rules. Pure simulation, independent of rendering and input devices.
const League=(()=>{
const objects=Cellar.objects,sign=t=>t?-1:1,clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
const norm=(x,y)=>{let d=Math.hypot(x,y)||1;return {x:x/d,y:y/d}}
const out=(x,y)=>x<23||x>537||y<55||y>258
const inside=(p,o,r=9)=>p.x>o.x-r&&p.x<o.x+o.w+r&&p.y>o.y-r&&p.y<o.y+o.h+r
const free=p=>!out(p.x,p.y)&&!objects.some(o=>inside(p,o))
// Segment against an expanded footprint. Poles, partitions and walls also stop high throws.
function crosses(a,b,o,r=8.95){
 let u=0,v=1
 for(let axis of ['x','y']){
  let start=a[axis],delta=b[axis]-start,lo=o[axis]-r,hi=o[axis]+(axis==='x'?o.w:o.h)+r
  if(Math.abs(delta)<.001){if(start<=lo||start>=hi)return false;continue}
  let s=(lo-start)/delta,t=(hi-start)/delta
  u=Math.max(u,Math.min(s,t));v=Math.min(v,Math.max(s,t))
  if(u>v)return false
 }
 return v>=0&&u<=1
}
function clear(a,b){return !objects.some(o=>crosses(a,b,o))}
let nodes=[]
for(let o of objects)for(let x of [o.x-11,o.x+o.w+11])for(let y of [o.y-11,o.y+o.h+11])if(free({x,y}))nodes.push({x,y})
const costs=nodes.map((a,i)=>nodes.map((b,j)=>i===j?0:clear(a,b)?dist(a,b):Infinity))
const next=costs.map(row=>row.map((_,j)=>j))
for(let k=0;k<nodes.length;k++)for(let i=0;i<nodes.length;i++)for(let j=0;j<nodes.length;j++)
 if(costs[i][k]+costs[k][j]<costs[i][j]){costs[i][j]=costs[i][k]+costs[k][j];next[i][j]=next[i][k]}
function route(a,b){
 if(clear(a,b))return [b]
 let start=-1,end=-1,best=Infinity
 let ends=nodes.map(p=>clear(p,b)?dist(p,b):Infinity)
 nodes.forEach((p,i)=>{
  if(!clear(a,p))return
  let lead=dist(a,p)
  for(let j=0;j<nodes.length;j++){let d=lead+costs[i][j]+ends[j];if(d<best){best=d;start=i;end=j}}
 })
 if(start<0)return [b]
 let path=[nodes[start]]
 while(start!==end&&path.length<=nodes.length){start=next[start][end];path.push(nodes[start])}
 path.push(b);return path
}
function aim(p,q){let a=route(p,q)[0];return norm(a.x-p.x,a.y-p.y)}
const names=['Big Bro','Lil Bro']
const modes=[
 {name:'Basement Bowl',desc:'First to 14. Four downs per drive. Keep the noise down.',score:[0,0],x:150,down:1},
 {name:'The Drive',desc:'Down 7–0, backed up against the TV. Go the distance, then win in overtime.',score:[0,7],x:79,down:1},
 {name:'The Catch',desc:'Fourth and goal by the stairs. Complete a touchdown pass into the red end zone.',score:[7,7],x:392,down:4,pass:true},
 {name:'One Yard Short',desc:'Protect a 14–7 lead on the last snap. Stop your brother at the blue goal line.',score:[14,7],x:121,down:4,side:1,stop:true}
]
function boy(t,x,y){
 return {team:t,x,y,vx:0,vy:0,dx:sign(t),dy:0,pose:'stand',cool:0,burst:0,stun:0,wall:0,moved:false,cling:0}
}
function session(mode=0,local=false){
 let rules=modes[mode],side=rules.side||0
 let s={mode,local,score:rules.score.slice(),side,down:rules.down,spot:rules.x,play:rules.pass?2:0,shade:0,
  rules,noise:9,warning:false,phase:'ready',result:'',recap:'',calls:0,events:[],clock:0}
 setup(s);return s
}
function setup(s){
 const side=s.side,d=sign(side)
 let separation=Math.min(172,Math.max(34,(side===0?497-s.spot:s.spot-63)*.54))
 let bx=s.spot+d*separation
 s.kids=[];s.kids[side]=boy(side,s.spot,169)
 s.kids[1-side]=boy(1-side,bx,169)
 s.phase='ready';s.air=null;s.elapsed=0;s.passed=false;s.target=null;s.wait=0;s.cpuTime=0;s.lastMove=0;s.cpuDir=null;s.contact=0;s.tossTime=0;s.hit='';s.still=0
 s.aimPoint=null;s.shade=0;s.play=s.rules.pass?2:0;s.cut=0
 if(s.side&&!s.local)play(s,0)
}
function receiveSpot(s,type=s.play,manual=s.aimPoint){
 let p=s.kids[s.side],d=sign(s.side)
 let len=type===2?139:81,goal=d>0?514:46
 let x=d>0?Math.min(p.x+len,goal):Math.max(p.x-len,goal)
 let y=type===2?151:193
 if(type===1&&p.y>=183)y=150
 if(manual){
  let f=norm(manual.x-p.x,manual.y-p.y),l=clamp(dist(p,manual),30,len)
  x=p.x+d*clamp(d*f.x*l,22,len);y=p.y+f.y*l
 }
 x=clamp(x,34,526);y=clamp(y,66,244)
 for(let rad=0;rad<130;rad+=3){
  for(let v of [1,-1]){
   let q={x,y:y+v*rad}
   if(free(q)&&dist(p,q)<=len+12&&d*(q.x-p.x)>8)return q
  }
 }
 return {x:clamp(x,40,520),y:169}
}
// Mirror defensive calls at either end. Only reveal the real alignment after both players lock in.
function cover(s,n){
 if(s.phase!=='ready'||![0,1,2].includes(n))return
 s.shade=n
 const p=s.kids[1-s.side],d=sign(s.side)
 p.x=clamp(s.kids[s.side].x+d*[145,92,54][n],58,502)
 p.y=[168,151,190][n]
 if(!free(p))p.y=169
}
function play(s,n){
 if(s.phase!=='ready')return
 if(s.local||!s.side){
  if(s.rules.pass&&n===0)return
  s.play=n;s.aimPoint=null
 }else{
  cover(s,n)
 }
}
function event(s,kind,data={}){s.events.push({kind,...data})}
function loud(s,value,pos,what=''){
 if(s.phase!=='live')return
 s.noise=Math.min(100,s.noise+value)
 if(value>5)event(s,'bump',{pos:{x:pos.x,y:pos.y},what})
 if(s.noise>=100){s.phase='over';s.result='Game over!';s.recap='“That’s it. Both of you upstairs. Now.”';s.air=null;event(s,'caught');return}
 if(!s.warning&&s.noise>=61){s.warning=true;event(s,'warn')}
}
function snap(s){
 if(s.phase!=='ready')return
 s.calls++;s.phase='live';s.lastNoise=s.noise;s.clock=0
 event(s,'snap')
 if(s.side&&!s.local){
   let p=s.kids[1],q=s.kids[0]
   s.play=(dist(p,q)>125&&Math.random()<.32)?1:0
   s.aimPoint={x:p.x-75,y:Math.random()>.5?191:148}
 }
 s.scheme=s.play;s.cpuLane=Math.random()<.5?153:191
 if(s.play)throwBall(s,s.play,s.aimPoint)
}
function throwBall(s,type=1,manual=null){
 if(s.phase!=='live'||s.passed||s.air)return
 let a=s.kids[s.side]
 if(a.stun>0)return
 let to=receiveSpot(s,type,manual),from={x:a.x,y:a.y}
 const length=dist(a,to)
 let flight=clamp(.23+length/144,.48,1.32)
 s.air={from,to,elapsed:0,flight,type,point:from};s.passed=true;s.tossTime=s.elapsed
 a.pose='throw';a.burst=0;a.vx=0;a.vy=0
 event(s,'throw');loud(s,type===2?5:2,a)
}
function burst(s,i,dir={}){
 if(s.phase!=='live')return
 const p=s.kids[i],q=s.kids[1-i],carry=i===s.side
 if(p.cool>0||p.stun>0||p.burst>0||p.pose==='throw')return
 let v=dir.x||dir.y?norm(dir.x||0,dir.y||0):carry?{x:sign(i),y:0}:norm(q.x-p.x,q.y-p.y)
 if(s.air&&!dir.x&&!dir.y)v=aim(p,s.air.to)
 p.burst=carry?.255:.21;p.cool=carry?1.1:1.36;p.bx=v.x;p.by=v.y
 if(!carry)p.pose='dive'
 loud(s,7,p)
 event(s,'burst',{p})
}
function finish(s,tag,what=''){
 if(s.phase!=='live')return
 let i=s.side,p=s.kids[i],q=s.kids[1-i],td=tag==='td',lost=tag==='pick'||(!td&&s.down>=4),wasAir=!!s.air
 let end=td||lost,got=sign(i)*(p.x-s.spot)
 let title=tag==='pick'?'Intercepted!':tag==='drop'?'Incomplete!':tag==='delay'?'Time’s up!':tag==='tag'?'Tackled!':'Touchdown!'
 if(td){
   s.score[i]+=7;p.pose='cheer';q.pose='stand'
   what=names[i]+' scores. “Both feet in, I swear!”'
   event(s,'td',{p})
 }else if(tag==='tag'){
   p.pose='fall';q.pose='fall'
   let yd=Math.round(got/4.3)
   what=yd===0?'No gain.':(yd>0?'Gain of '+yd+' yards.':'Loss of '+(-yd)+' yards.')
   event(s,'tag')
 }else{p.pose='stand';q.pose=tag==='pick'?'cheer':'stand';event(s,'drop')}
 if(s.rules.stop||s.rules.pass){
   let win=s.rules.stop?!td:td
   s.phase='over';s.result=win?'You did it!':'So close!'
   s.recap=title+' '+(s.rules.stop?(win?'The goal line stand holds.':'Lil Bro tied it at the last second.'):(win?'The catch of the century, right by the pool table.':what||'You needed a touchdown pass.'))
 }else if(td&&s.score[i]>=14){
   s.phase='over';s.result=names[i]+' wins!';s.recap='“Best two out of three? We can be way quieter.”'
 }else{
   s.noise=Math.max(0,s.noise-(end?13:5));s.phase='dead';s.result=title;s.wait=1.35
   if(end){s.side=1-i;s.down=1;s.spot=s.side?427:133}
   else{s.down++;if(!wasAir&&tag==='tag')s.spot=clamp(Math.round(p.x),82,478)}
   s.recap=(what||'')+(lost?' '+names[s.side]+' takes over.':'')
 }
 s.air=null;s.lastTag=tag
}
function cpu(s,p,q,dt){
 if(s.air&&!s.side&&s.air.elapsed<(s.rules.pass ? .40 : s.air.flight*.74))return {x:0,y:0}
 if(s.cpuTime>0&&s.cpuDir)return s.cpuDir
 s.cpuTime=.095+Math.random()*.065
 let run=p.team===s.side,space=dist(p,q),goal,dir
 if(s.air)goal=s.air.to
 else if(!run){
   if(s.elapsed<.33)return {x:0,y:0}
   let lead=.02
   goal={x:q.x+q.vx*lead+Math.min(19,space*.115),y:q.y+q.vy*lead}
   if(!free(goal))goal=q
   if(space<38&&p.cool<=0&&Math.random()<.33)burst(s,1,norm(q.x-p.x,q.y-p.y))
 }else{
   if(p.x<100)s.cpuLane=clamp(s.cpuLane,142,197)
   goal={x:46,y:s.cpuLane}
   if(space<117&&p.x>q.x&&q.x>75){
     if(!s.cut||s.elapsed>s.cut){
      s.cut=s.elapsed+.6
      s.cpuLane=q.y>=168?148:193
     }
     goal={x:Math.max(45,q.x-12),y:s.cpuLane}
     if(space<73&&p.cool<=0&&Math.abs(p.y-q.y)>19)burst(s,1,norm(-1,(s.cpuLane-p.y)*.046))
   }
 }
 dir=aim(p,goal)
 if(s.air&&dist(p,goal)<4)dir={x:0,y:0}
 return s.cpuDir=dir
}
function move(s,p,input,dt){
 let carry=p.team===s.side,auto=p.team===1&&!s.local
 p.cool=Math.max(0,p.cool-dt);p.wall-=dt;p.stun=Math.max(0,p.stun-dt)
 let v=input||{x:0,y:0}
 if(auto)v=cpu(s,p,s.kids[0],dt)
 let mag=Math.hypot(v.x,v.y)
 if(mag>.08)p.moved=true
 const air=s.air
 let speed=auto?(carry?89:87):100
 if(!auto&&!mag&&p.team===0&&s.target){
   if(dist(p,s.target)<5)s.target=null
   else if(p.team===0)v=aim(p,s.target)
 }
 if(carry&&!air&&!auto&&!p.moved&&!s.target)v={x:sign(p.team),y:0}
 if(air){
   if(carry){
    if(air.elapsed<.1)return
    p.pose='stand'
    let a=aim(p,air.to)
    if(!auto&&mag>.1)a=norm(a.x+.58*v.x,a.y+.58*v.y)
    v=dist(p,air.to)<3?{x:0,y:0}:a;speed=148
   }else if(!auto&&!mag&&!p.moved&&!s.target)v=aim(p,air.to)
 }
 if(mag>1.01&&(!carry||!air))v=norm(v.x,v.y)
 if(p.burst>0){
  v={x:p.bx,y:p.by};speed=carry?216:230;p.burst-=dt
  if(p.burst<=0&&!carry){p.stun=.29;p.pose='fall'}
 }else if(p.stun<=0)p.pose='stand'
 if(p.stun>0)v={x:0,y:0}
 if(!auto&&input?.soft&&!air&&p.burst<=0)speed*=.57
 if(v.x||v.y){p.dx=v.x;p.dy=v.y}
 let k=1-Math.exp(-dt*(p.burst>0?45:air?28:18))
 p.vx+=(v.x*speed-p.vx)*k;p.vy+=(v.y*speed-p.vy)*k
 const impact=Math.hypot(p.vx,p.vy)
 let hit=null,force=0
 for(let axis of ['x','y']){
   let vel=axis==='x'?'vx':'vy',before=p[axis],change=p[vel]*dt
   if(!change)continue
   p[axis]+=change
   let block=out(p.x,p.y)?{name:'wall'}:objects.find(o=>inside(p,o))
   if(block){let f=Math.abs(p[vel]);if(f>force){force=f;hit=block}p[axis]=before;p[vel]=0}
 }
 if(hit&&p.wall<=0&&force>53){
  p.wall=.48;let hard=!!hit.pole||hit.name==='wall'||hit.tall
  let n=(hard?18:10)*(force>135?1.52:1)
  if(!auto&&p.burst>0){p.stun=.21;p.pose='fall';p.burst=0}
  loud(s,auto?n*.28:n,p,hit.name)
 }
 p.run=Math.min(1,Math.hypot(p.vx,p.vy)/95)
 if(p.run&&s.phase==='live'){
   p.cling-=dt
   if(p.cling<=0){p.cling=impact>135?.115:.207;event(s,'step',{p})}
 }
}
function tick(s,input,dt){
 if(s.phase==='dead'){s.wait-=dt;if(s.wait<=0)setup(s);return}
 if(s.phase!=='live')return
 s.elapsed+=dt;s.cpuTime-=dt
 const p=s.kids[s.side],q=s.kids[1-s.side]
 s.noise=Math.max(0,s.noise-dt*(input[0]?.soft||s.local&&input[1]?.soft?12:3.3))
 for(let kid of s.kids){move(s,kid,input[kid.team],dt);if(s.phase!=='live')return}
 let cross=pt=>(s.side?pt.x<=66:pt.x>=494)&&pt.y>98&&pt.y<236
 if(s.air){
   let a=s.air;a.elapsed+=dt
   let f=Math.min(1,a.elapsed/a.flight),prev=a.point
   a.point={x:a.from.x+(a.to.x-a.from.x)*f,y:a.from.y+(a.to.y-a.from.y)*f}
   let hit=objects.find(o=>o.tall&&crosses(prev,a.point,o,2))
   if(hit){loud(s,22,a.point,hit.name);finish(s,'drop','Right off the '+hit.name+'.');return}
   if(f>.48&&dist(q,a.point)<(q.burst>0?19:12)&&q.stun<=0&&(f>.77||q.burst>0)){
     finish(s,'pick','Jumped the route.');return
   }
   if(f>=1){
     if(dist(p,a.to)>18){finish(s,'drop','Couldn’t get there.');return}
     if(s.rules.pass&&!cross(a.to)){finish(s,'drop','The catch has to be in the end zone.');return}
     s.air=null;p.pose='stand';p.moved=false;s.cpuTime=0;s.target=null;event(s,'catch',{p})
     if(cross(a.to)){finish(s,'td');return}
   }else return
 }
 if(cross(p)){finish(s,'td');return}
 if(dist(p,q)<(q.burst>0?24:17)&&q.stun<=0&&clear(p,q)){
   loud(s,q.burst>0?11:5,p);finish(s,'tag');return
 }
 if(s.elapsed>10)finish(s,'delay','Ten Mississippi. That’s a down.')
}
return {session,setup,play,cover,move,receiveSpot,snap,throwBall,burst,tick,free,route,dist,names,modes,clamp,sign}
})()
