// All motion is stepped at 60 Hz. Traffic is a set of immutable pose tapes.
// A different refresh rate, a new steering setting or a rewind can't alter a past trip.
export const HZ=60, START=397, END=403, TOTAL=15
const {cos,sin,hypot,abs,min,max,PI,atan2}=Math
const Q=PI/2
export const districts=[
 ['Allston','Comm Ave & Harvard Ave','Learning the ropes'],
 ['Back Bay','Boylston St & Dartmouth St','The evening rush'],
 ['Snow day','Boylston St & Dartmouth St','Slippery streets'],
 ['Charles Circle','West End rotary','Yield to yourself']
]
// Body dimensions, max speed, acceleration, brakes and steering response.
export const types={
 sedan:['Sedan',65,33,202,182,318,2.7], taxi:['Taxi',67,34,207,187,305,2.8],
 hatch:['Hatchback',58,33,213,204,330,3], pickup:['Pickup',76,36,193,157,286,2.45],
 van:['Delivery van',80,37,187,149,272,2.35], bike:['Bicycle',40,17,139,143,231,3.4],
 ambulance:['Ambulance',90,40,233,196,302,2.35], police:['Patrol car',72,35,241,218,345,2.9],
 cab:['Tractor-trailer',55,38,155,112,225,2.05], trailer:['Trailer',110,41],
 bus:['City bus',124,40,164,126,241,1.96]
}
// direction, turn, lane, vehicle, paint. Each inbound lane is used once before queuing.
const orders=[
 [0,0,0,'sedan','#ff5936'],[3,0,0,'taxi','#ffbc18'],[2,-1,0,'van','#57b2dd'],
 [1,1,1,'hatch','#47d2a5'],[3,1,1,'pickup','#cf425a'],[1,-1,0,'ambulance','#f65040'],
 [2,0,1,'bike','#fbe759'],[0,1,1,'taxi','#ffbc18'],[3,-1,0,'sedan','#b399eb'],
 [0,-1,0,'cab','#ed612c'],[1,0,1,'police','#23354f'],[2,-1,0,'hatch','#32cef2'],
 [2,0,1,'bus','#fabb39'],[0,0,1,'bike','#75ffe5'],[1,-1,0,'sedan','#fb4534']
]
export function order(d,i){
 let [dir,turn,lane,kind,color]=orders[i]
 if(d===1||d===2){
   if([0,1,7,11,13,14].includes(i)) turn=lane?1:-1
   if([2,3,4,9,12].includes(i)) turn=0
 }
 if(d===3 && [0,8,12,13].includes(i)) turn=i===0?0:-1
 dir=(dir+d)%4
 return {dir,turn,lane,kind,color,exit:(dir+turn+4)%4,id:i}
}
const cap=(n,l,h)=>max(l,min(h,n))
export function angle(n){return atan2(sin(n),cos(n))}
export function rotate(x,y,a){return {x:x*cos(a)-y*sin(a),y:x*sin(a)+y*cos(a)}}
export function route(d,o){
 const {dir,turn,lane}=o, y=lane?112.5:37.5, points=[]
 const pt=(x,y)=>points.push(rotate(x,y,dir*Q))
 const cubic=(a,b,c,e)=>{
   for(let i=0;i<=60;i++){
     const t=i/60,k=1-t
     const at=j=>k**3*a[j]+3*k*k*t*b[j]+3*k*t*t*c[j]+t**3*e[j]
     pt(at(0),at(1))
   }
 }
 pt(-START,y)
 if(d===3 && turn!==1){
   const r=lane?181:149, u=2.31, v=PI-u+turn*Q
   const x=r*cos(u),h=r*sin(u)
   cubic([-285,y],[-184,y],[x-51*sin(u),h+51*cos(u)],[x,h])
   for(let a=u;a>=v;a-=.01) pt(r*cos(a),r*sin(a))
   const e=(x,y)=>{const p=rotate(x,y,turn*Q);return [p.x,p.y]}
   cubic(e(-x,h),e(-x+51*sin(u),h+51*cos(u)),e(184,y),e(285,y))
 } else if(turn){
   const t=turn, a=t===1?198:126, r=a-t*y
   for(let i=0;i<=120;i++){
     const b=Q*i/120
     pt(-a+r*sin(b), t*(a-r*cos(b)))
   }
 }
 const dest=rotate(490,y,turn*Q)
 pt(dest.x,dest.y)
 // Uniform 2-unit spacing makes distance-based look-ahead independent of the curve.
 const arr=[points[0]]
 let left=2
 for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,L=hypot(dx,dy)
   for(;left<=L;left+=2)arr.push({x:a.x+left*dx/L,y:a.y+left*dy/L})
   left-=L
 }
 return arr
}
export function makeCar(d,i){
 const o=order(d,i), a=o.dir*Q, path=route(d,o)
 return {...o,...path[0],a,ta:a,v:0,s:0,idx:0,brake:false,path}
}
export function move(p,input,d,assist){
 const [,,,top,throttle,brakes,steer]=types[p.kind], snow=d===2
 const gas=cap(input.gas||0,0,1),brake=cap(input.brake||0,0,1)
 p.brake=brake>0
 const dv=brake?-brakes*brake*(snow?.58:1):gas?throttle*gas*(snow?.84:1):-54
 p.v=cap(p.v+dv/HZ,0,top)
 const dist=p.v/HZ,prev=p.a, turn=cap(input.turn||0,-1,1)
 let wish=turn*steer*min(1,p.v/74)
 if(assist && abs(turn)<.035){
   const look=p.path[min(p.idx+27,p.path.length-1)]
   const error=angle(atan2(look.y-p.y,look.x-p.x)-p.a)
   wish=cap(error*2*p.v/54,-min(steer,p.v/48),min(steer,p.v/48))
 }
 p.s+=(wish-p.s)*(snow?.115:.28)
 if(p.v<.5)p.s=0
 p.a=angle(p.a+p.s/HZ)
 p.x+=dist*cos(p.a); p.y+=dist*sin(p.a)
 if(p.kind==='cab')p.ta=angle(p.ta+(dist*sin(p.a-p.ta)-19*angle(p.a-prev)*cos(p.a-p.ta))/82)
 else p.ta=p.a
 let closest=Infinity, k=p.idx
 for(let j=max(0,k-10);j<min(k+65,p.path.length);j++){
    const t=p.path[j],ds=(t.x-p.x)**2+(t.y-p.y)**2
    if(ds<closest){closest=ds;p.idx=j}
 }
}
export function segments(p){
 if(p.kind!=='cab')return [p]
 return [p,{kind:'trailer',x:p.x-19*cos(p.a)-57*cos(p.ta),y:p.y-19*sin(p.a)-57*sin(p.ta),a:p.ta,v:p.v,brake:p.brake,color:p.color}]
}
function bounds(p){
 const spec=types[p.kind]
 return {x:p.x,y:p.y,c:cos(p.a),s:sin(p.a),l:spec[1]/2-3,w:spec[2]/2-2.5}
}
function intersects(a,b,pad=0){
 const x=b.x-a.x,y=b.y-a.y
 if(abs(x)>148||abs(y)>148)return false
 const cc=abs(a.c*b.c+a.s*b.s),ss=abs(a.s*b.c-a.c*b.s)
 return abs(x*a.c+y*a.s)<a.l+b.l*cc+b.w*ss+pad &&
 abs(y*a.c-x*a.s)<a.w+b.w*cc+b.l*ss+pad &&
 abs(x*b.c+y*b.s)<b.l+a.l*cc+a.w*ss+pad &&
 abs(y*b.c-x*b.s)<b.w+a.w*cc+a.l*ss+pad
}
function onRoad(b,d){
 for(const l of [-b.l,b.l]){
   for(const w of [-b.w,b.w]){
     const x=abs(b.x+b.c*l-b.s*w),y=abs(b.y+b.s*l+b.c*w)
     if(x>155&&y>155&&hypot(max(0,196-x),max(0,196-y))<41)return false
     if(d===3 && hypot(x,y)<94)return false
   }
 }
 if(d===3 && hypot(b.x,b.y)<110)return false
 return true
}
function walkerHits(b,u,gap=8){
 const x=u.x-b.x,y=u.y-b.y
 return abs(x*b.c+y*b.s)<b.l+gap && abs(y*b.c-x*b.s)<b.w+gap
}
// Pose arrays contain all state needed both to draw and to resume after a rewind.
export function frame(p){return [p.x,p.y,p.a,p.ta,p.v,p.s,p.idx,+p.brake]}
export function restore(p,f){
 ;[p.x,p.y,p.a,p.ta,p.v,p.s,p.idx,p.brake]=f
 return p
}
export function replay(tape,n){
 const k=n-tape.delay
 if(k<0||k>=tape.data.length)return null
 return restore({...tape.o},tape.data[k])
}
export function complete(tape){
 // After the exit, coast off camera, keeping the trailer solid until it clears.
 const p=replay(tape,tape.delay+tape.data.length-1)
 tape.ticks=tape.data.length-1
 for(let j=0;j<133;j++){
   p.v=max(p.v,145)
   p.brake=false
   p.a+=angle(p.exit*Q-p.a)*.09
   p.ta+=angle(p.a-p.ta)*.035
   p.x+=p.v*cos(p.a)/HZ;p.y+=p.v*sin(p.a)/HZ
   tape.data.push(frame(p))
 }
 return tape
}
export function walkerAt(w,tick){
 const t=(tick-w.start)/HZ
 const p=rotate(-202,w.side*cap(-175+t*w.speed,-175,202),w.dir*Q)
 return {...p,a:w.dir*Q+w.side*Q,color:w.color,phase:max(0,min(377/w.speed,t)),active:t>0&&t<377/w.speed}
}
// A pedestrian introduced on a later drive must also be safe in every earlier recording.
export function addWalker(tapes,walkers,d,i){
 if(![4,8,12].includes(i) && !(d>0&&i===2))return
 if(walkers.some(w=>w.i===i))return
 let o=order(d,i)
 for(let attempt=0;attempt<120;attempt++){
   const w={dir:(o.dir+Math.floor(attempt/30))%4,side:attempt%2?-1:1,
    start:12+Math.floor((attempt%30)/2)*15,speed:72+i*1.2,i,color:['#eb6241','#67d5c3','#ffbf27','#bb9ce5'][walkers.length]}
   if(walkers.some(l=>l.dir===w.dir))continue
   let safe=true
   for(let t=w.start;t<w.start+320 && safe;t++){
     const u=walkerAt(w,t)
     for(const tape of tapes){
       const r=replay(tape,t)
       if(r&&segments(r).some(p=>walkerHits(bounds(p),u,14))){safe=false;break}
     }
   }
   if(safe){walkers.push(w);return}
 }
}
export function round(d,tapes,walkers){
 const i=tapes.length,p=makeCar(d,i), o=order(d,i)
 addWalker(tapes,walkers,d,i)
 // Re-used entrances have a queue. Wait for the last car to clear our bumper.
 let delay=d===3?([0,71,125,68,62,0,88,0][i]||0):0
 for(const tape of tapes){
   if(o.dir!==tape.o.dir || o.lane!==tape.o.lane)continue
   let j=0
   for(;j<tape.data.length;j++){
     const r=replay(tape,tape.delay+j)
     if(!segments(r).some(a=>intersects(bounds(a),bounds(p),31)))break
   }
   delay=max(delay,tape.delay+j)
 }
 return {p,tick:0,tape:{data:[frame(p)],o,delay},near:new Set(),limit:HZ*(o.kind==='bike'||o.kind==='cab'||d===3?13:11)}
}
export function step(r,d,tapes,walkers,input,assist=true){
 const {p,tape,near}=r
 r.tick++
 if(r.tick<=tape.delay)return
 move(p,input,d,assist)
 tape.data.push(frame(p))
 const boxes=segments(p).map(bounds)
 for(const b of boxes){
   if(!onRoad(b,d))return 'curb'
   for(const w of walkers)if(walkerHits(b,walkerAt(w,r.tick)))return 'walk'
 }
 for(const t of tapes){
   const ghost=replay(t,r.tick)
   if(!ghost)continue
   for(const g of segments(ghost)){
     const other=bounds(g)
     for(const b of boxes){
       if(intersects(b,other))return 'car'+(g.id??t.o.id)
       if(intersects(b,other,10))near.add(t.o.id)
     }
   }
 }
 const out=rotate(p.x,p.y,-p.exit*Q)
 if(out.x>=END && out.y>=-5 && out.y<=153)return 'pass'
 if(max(abs(p.x),abs(p.y))>END+16)return 'wrong'
 if(r.tick-tape.delay>=r.limit)return 'late'
}
export function rewind(r){
 const {tape}=r
 r.tick=max(0,r.tick-126)
 tape.data.length=max(1,r.tick-tape.delay+1)
 restore(r.p,tape.data[tape.data.length-1])
 r.near.clear()
}
