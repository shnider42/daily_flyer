import {drawWalker, drawVehicle} from './vehicles.js'
import {paintMap} from './map.js'
import {types,segments,rotate,walkerAt,replay,HZ,END,makeCar,move} from './sim.js'
const {abs,PI,min,max,sin,cos,round}=Math
const canvas=document.getElementById('city')
const ctx=canvas.getContext('2d'), bg=document.createElement('canvas')
const paper=document.createElement('canvas')
paper.setAttribute('aria-hidden','true')
canvas.before(paper)
let prevMode='',savedScale=1,savedY=0
const dark='#0e2030', gold='#ffcf33'
let w=0,h=0,scale=1,tilt=0,ox,oy,s=1,d=-1,portrait=false,demo=[]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function rect(x,y,l,b,r,color,line=0){
 ctx.beginPath();ctx.roundRect(x,y,l,b,r)
 if(line){ctx.strokeStyle=color;ctx.lineWidth=line;ctx.stroke()}
 else{ctx.fillStyle=color;ctx.fill()}
}
function arrow(x,y,a,r,color){
 ctx.save();ctx.translate(x,y);ctx.rotate(a)
 ctx.fillStyle=color;ctx.beginPath()
 ctx.moveTo(-r,-r);ctx.lineTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,r);ctx.lineTo(0,0);ctx.fill()
 ctx.restore()
}
function car(p,t,focus=false){
 for(const u of segments(p)){
   const [,l,b]=types[u.kind],light=d===1?1.3:.75
   ctx.save()
   ctx.translate(u.x+4,u.y+7)
   ctx.rotate(u.a)
   rect(-l*.51,-b*.51,l*1.02,b*1.02,7,'#101c2e77')
   ctx.restore()
   ctx.save();ctx.translate(u.x,u.y);ctx.rotate(u.a)
   if(focus){
     rect(-l/2-6,-b/2-6,l+12,b+12,11,dark,8)
     rect(-l/2-6,-b/2-6,l+12,b+12,11,gold,4.7)
   }
   if(u.kind!=='trailer' && u.kind!=='bike'){
     for(const sign of [-1,1]){
       const x=l*.47,y=sign*b*.33
       const len=light*42
       const beam=ctx.createLinearGradient(x,y,x+len,y)
       beam.addColorStop(0,d===1?'#fff0b598':'#ffeab54d')
       beam.addColorStop(1,'#fff1ca00')
       ctx.fillStyle=beam;ctx.beginPath()
       ctx.moveTo(x,y-3);ctx.lineTo(x+len,y-14);ctx.lineTo(x+len,y+14);ctx.lineTo(x,y+3);ctx.fill()
     }
   }
   drawVehicle(ctx,u.kind,u.color,t,u.v,u.brake)
   ctx.restore()
 }
}
function marker(p,label,t,home=false){
 const a=rotate(p.x,p.y,tilt)
 const x=ox+a.x*s, y=oy+a.y*s
 const size=home?min(w,h)*.043:max(14,min(25,s*25))
 const up=!home && a.y<-265 ? -1:1
 const bh=size*1.46,bw=size*(label==='YOU'?2.62:3.15)
 const yy=y-up*((abs(sin(p.a+tilt))*types[p.kind][1]*.32+26)*s+bh+(!reduced.matches?sin(t*4)*.09*size:0))
 const xx=max(bw*.6,min(w-bw*.6,x))
 ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.translate(xx,yy)
 ctx.shadowColor='#10182260';ctx.shadowOffsetY=4;ctx.shadowBlur=8
 rect(-bw/2,-bh/2,bw,bh,size*.31,dark)
 ctx.shadowColor='transparent'
 rect(-bw/2,-bh/2,bw,bh,size*.31,gold,2.2)
 ctx.fillStyle=gold
 ctx.beginPath();ctx.moveTo(-size*.36,up*bh*.46);ctx.lineTo(0,up*bh*.82);ctx.lineTo(size*.36,up*bh*.46);ctx.fill()
 ctx.font='900 '+size+'px Sign, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.fillText(label,0,-size*.04);ctx.restore()
}
function crosswalks(walkers,n){
 for(const person of walkers){
   const u=walkerAt(person,n)
   ctx.save();ctx.translate(u.x,u.y)
   ctx.beginPath();ctx.arc(0,0,16,0,2*PI)
   ctx.fillStyle='#0b233547';ctx.fill()
   ctx.strokeStyle='#ffd450';ctx.lineWidth=2.5;ctx.stroke();ctx.rotate(u.a)
   drawWalker(ctx,u.color,u.phase);ctx.restore()
 }
}
function guide(p,t){
 const path=p.path
 ctx.save()
 ctx.beginPath()
 for(let i=p.idx;i<path.length-43;i++){
   const a=path[i]
   ctx.lineTo(a.x,a.y)
 }
 ctx.lineJoin=ctx.lineCap='round'
 ctx.lineWidth=19;ctx.strokeStyle='#0b242a70';ctx.stroke()
 ctx.lineWidth=14;ctx.strokeStyle='#ffcf3640';ctx.stroke()
 ctx.lineWidth=6;ctx.strokeStyle='#ffdb45';ctx.setLineDash([10,19]);ctx.lineDashOffset=reduced.matches?0:-45*t;ctx.stroke()
 ctx.setLineDash([])
 for(let i=path.length-85;i>p.idx+34;i-=83){
   const a=path[i],b=path[i+1]
   arrow(a.x,a.y,Math.atan2(b.y-a.y,b.x-a.x),11,'#ffdd51')
 }
 ctx.rotate(p.exit*PI/2)
 const lane=p.lane?112:38
 rect(END-9,0,18,150,1,'#f8f1d9')
 for(let i=0;i<16;i++)ctx.fillStyle=dark,ctx.fillRect(END-9+9*(i%2),i*9.375,9,9.4)
 rect(END+12,lane-23,37,46,8,dark)
 arrow(END+30,lane,0,13,gold)
 ctx.restore()
}
function weather(t){
 if(d!==2)return
 ctx.save()
 ctx.setTransform(scale,0,0,scale,0,0)
 const now=reduced.matches?0:t
 for(let i=0;i<180;i++){
   const layer=(i%4+1)/4
   ctx.fillStyle='rgba(250,254,255,'+(.23+layer*.57)+')'
   ctx.beginPath()
   ctx.arc((i*143.9+now*57*layer)%(w+5),(i*237.23+now*99*layer)%(h+5),.4+1.8*layer,0,PI*2);ctx.fill()
 }
 ctx.restore()
}
function bake(district){
 d=district
 bg.width=bg.height=min(3000,max(1900,round(min(w,h)*scale*2.2)))
 const g=bg.getContext('2d',{alpha:false})
 g.translate(bg.width/2,bg.height/2);g.scale(bg.width/1900,bg.height/1900)
 paintMap(g,d)
 demo=[]
 if(d===3){
   for(const i of [0,1,2,4,5,6,7,9,10,12]){
     const p=makeCar(d,i),frames=[]
     for(let j=0;j<294;j++){
       move(p,{gas:1},d,true);frames.push({x:p.x,y:p.y,a:p.a,v:p.v,kind:p.kind,ta:p.ta,color:p.color})
     }
     demo.push(frames)
   }
 }
}
function preview(t){
 // Two queues at the stop lines, with an open eastbound crossing.
 const clock=reduced.matches?0:t
 if(d===3){
   for(const [i,frames] of demo.entries()){
     const n=(i*73+194+Math.floor(clock*31))%328
     if(n<frames.length)car(frames[n],clock,i===0)
   }
   return
 }
 const previewCars=[['sedan','#48aaca'],['taxi','#ffbb22'],['van','#ecc083'],['pickup','#5eccb9'],['sedan','#fb6a50'],['hatch','#ddd9ce'],['police','#25405b'],['sedan','#6698ce'],['hatch','#85c776'],['ambulance','#e34b44'],['pickup','#e78834'],['bike','#79edc8']]
 function draw(i,x,y,a,brake=false){
   const [kind,color]=previewCars[i%previewCars.length];car({x,y,a,kind,color,v:brake?0:135,brake},clock)
 }
 for(let i=0;i<5;i++){
   draw(i+1,-37,-280-i*105,PI/2,true)
   draw(i+7,-112,-298-i*106,PI/2,true)
   draw(i+3,37,305+i*104,-PI/2,true)
   draw(i+11,112,268+i*110,-PI/2,true)
 }
 for(let i=0;i<8;i++){
   draw(i*2+3,780-((i*206+clock*118)%1648),-112,PI)
   draw(i*5,821-((i*222+clock*94)%1776),-37,PI)
   draw(i+2,(i*217+clock*145)%1736-829,112,0)
 }
 const player={x:-19,y:37,a:0,kind:'sedan',color:'#ff4836',v:0}
 draw(1,-157,37,0,true);draw(8,-263,37,0,true);draw(3,-370,37,0,true)
 draw(2,320,37,0);draw(0,468,37,0)
 for(let i=0;i<4;i++)arrow(54+i*42,37,0,13,'rgba(255,211,56,'+(.69+.29*sin(clock*4-i))+')')
 car(player,clock,true)
 marker(player,'YOU',clock,true)
}
export function render(district,mode,t,tapes,walkers,r,tick,ready){
 const home=mode==='home', driving=mode==='play'
 if(w!==canvas.clientWidth || h!==canvas.clientHeight){
   w=canvas.clientWidth;h=canvas.clientHeight
   scale=min(devicePixelRatio||1,2,Math.sqrt(3400000/(w*h)))
   canvas.width=round(w*scale);canvas.height=round(h*scale)
   d=-1
 }
 const dirty=d!==district || prevMode!==mode
 if(d!==district)bake(district)
 prevMode=mode
 portrait=w<=h
 tilt=home?-.235:0
 ox=w*(home&&!portrait?.685:.5)
 oy=h*(home?(portrait?.562:.507):portrait?.461:.5)
 s=home?max(w/(portrait?635:1260),h/(portrait?1470:795)):min(w/962,h/(portrait?1240:h<=540?969:1180))
 if(!home && dirty){
   // Measure the actual safe area once, including iOS insets and smaller screens.
   const bottom=driving?document.getElementById('dash').getBoundingClientRect().top:document.getElementById('transport').getBoundingClientRect().top
   const top=driving?document.getElementById('clock').getBoundingClientRect().bottom:0
   if(portrait){
     const roof=driving?(parseFloat(getComputedStyle(document.getElementById('tip')).top)||top)+43:top
     oy=(roof+bottom)/2
     s=min(w/962,(bottom-roof)/974)
   }else if(h>540){
     s=min(w/962,(bottom-top)/956)
     oy=(top+bottom)/2
   }
   savedScale=s;savedY=oy
 }
 if(!home){s=savedScale;oy=savedY}
 if(dirty){
   paper.width=canvas.width;paper.height=canvas.height
   const g=paper.getContext('2d',{alpha:false})
   g.scale(scale,scale);g.translate(ox,oy);g.scale(s,s);g.rotate(tilt)
   g.imageSmoothingQuality='high'
   // Mirror the perimeter blocks beyond the playable streets on wide displays.
   const X=Math.ceil(w/s/1900),Y=Math.ceil(h/s/1900)
   for(let j=-Y;j<=Y;j++)for(let i=-X;i<=X;i++){
     g.save();g.translate(i*1900,j*1900);g.scale(i%2?-1:1,j%2?-1:1)
     g.drawImage(bg,-950,-950,1900,1900);g.restore()
   }
 }
 ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h)
 ctx.translate(ox,oy);ctx.scale(s,s);ctx.rotate(tilt)
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium'
 if(home)preview(t)
 else{
   const n=driving?r.tick:tick
   if(driving)guide(r.p,t)
   for(const tape of tapes){
     if(driving&&tape===r.tape)continue
     const p=replay(tape,n)
     if(p)car(p,(n-tape.delay)/HZ)
   }
   crosswalks(walkers,n)
   if(driving){
     const p=r.p,wait=r.tape.delay-n
     if(wait>0){
       ctx.globalAlpha=.44
       const entry=rotate(-454,p.lane?112:38,p.dir*PI/2)
       const q={...p,...entry}
       car(q,t,true);ctx.globalAlpha=1;marker(q,'WAIT',t)
     }else{
       car(p,(n-r.tape.delay)/HZ,true)
       if(ready)marker(p,'YOU',t)
     }
   }
 }
 weather(t)
}
