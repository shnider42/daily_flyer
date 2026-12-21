import {street} from './boston.js'
import {truck,furniture} from './art.js'
import {clamp,create,fit,streets} from './model.js'
const canvas=document.querySelector('#scene'),c=canvas.getContext('2d',{alpha:false})
const ink='#192e38',cream='#fff3d1',yellow='#ffcf3c',green='#137858'
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
let W,H,S,X,Y,pixel,screenWidth,screenHeight
const short=matchMedia('(orientation:landscape) and (max-height:570px)')
export function layout(mode){
  const load=document.querySelector('#load').getBoundingClientRect()
  const inPack=mode==='pack', driving=mode==='drive'
  const w=screenWidth=canvas.clientWidth,h=screenHeight=canvas.clientHeight
  pixel=Math.min(2,devicePixelRatio||1,Math.sqrt(4000000/(w*h)))
  canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel)
  const wide=short.matches
  const u=inPack&&wide?load.left:w,v=inPack&&!wide?load.top:h
  if(inPack){
    S=Math.min((u-12)/540,(v-122)/295)
    S=Math.max(.42,S)
    X=u/2/S-247;Y=(v-66)/S-64
  }else if(driving){
    S=Math.min(u/(u<v?834:1040),v/610)
    X=Math.min(248,u/S*(u<v?.065:.145));Y=v*.694/S-64
  }else{
    S=Math.min(w/(w/h<.82?585:790),h/(wide?784:783))
    X=w*.5/S-245;Y=h*(wide?.712:.735)/S-64
  }
  W=w/S;H=h/S
}
export function coords(x,y){return {x:x/S-X,y:y/S-Y}}
export function hit(x,y,items){
  const p=coords(x,y)
  return [...items].reverse().find(o=>p.x>=o.x-3&&p.x<o.x+o.w+3&&p.y>=o.y-3&&p.y<o.y+o.h+3)
}
function box(x,y,w,h,color,outline=0,r=1){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
  if(outline){c.strokeStyle=ink;c.lineWidth=outline;c.stroke()}
}
function oval(x,y,w,h,col,stroke=0){
  c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=col;c.fill()
  if(stroke){c.strokeStyle=ink;c.lineWidth=stroke;c.stroke()}
}
function label(text,x,y,size,col=ink){
  c.fillStyle=col;c.textAlign='center';c.textBaseline='middle';c.font=size+'px Show, sans-serif';c.fillText(text,x,y)
}
function tape(x,y,h){
  box(x-5,y,10,h,'#ffbc16',2)
  box(x-4,y,2,h,'#ffe779')
  box(x-9,y+h*.54,18,13,'#c7d7c6',2,2)
  box(x-5,y+h*.54+3,10,6,ink)
}
function object(o,t,select=false){
  c.save()
  const {w,h}=o
  const center=o.body?.position||{x:o.x+w/2,y:o.y+h/2}
  c.translate(center.x,center.y);c.rotate(o.body?.angle||0)
  if(select){
    c.strokeStyle='#1087a0';c.lineWidth=5;c.setLineDash([8,5])
    c.strokeRect(-w/2-2,-h/2-2,w+4,h+4);c.setLineDash([])
  }
  c.save()
  if(o.turned)c.rotate(Math.PI/2)
  const a=o.turned?h:w,b=o.turned?w:h
  furniture(c,o.id,-a/2,-b/2,a,b,t)
  c.restore()
  if(o.fixed)tape(0,-h/2,h)
  c.restore()
}
const example=[['sofa',9,-76],['tv',26,-140],['plant',103,-168],['fridge',284,-149],['box',213,-60],['guitar',159,-112],['lamp',225,-178]].map(([id,x,y])=>({...create(id),x,y,fixed:id==='fridge'}))
function homeProps(t){
  const narrow=X<80
  c.save()
  c.translate(-Math.min(128,X-8),narrow?106:78)
  if(narrow)c.scale(.74,.74)
  oval(57,0,87,10,'#192e3880')
  furniture(c,'chair',-10,-94,97,94,t)
  furniture(c,'box',62,-58,67,62,t)
  c.translate(38,-57);c.rotate(-.13)
  box(-13,-24,85,46,'#e9b568',3,2)
  box(-9,-21,76,4,'#fbd49b')
  label('FREE',30,1,29)
  c.restore()
  if(X>180){
    c.save();c.translate(566,34)
    oval(0,0,57,9,'#192e3855')
    furniture(c,'plant',-45,-111,65,111,t)
    furniture(c,'box',2,-58,68,65,t)
    c.restore()
  }
}
function car(h,d){
  const move=h.clear?clamp((d-h.honk)/225,0,1):0
  const v=h.hit?Math.min(1,(d-h.at)/90):0
  c.save()
  c.translate(22+move*56+v*70,-44-move*69-v*58)
  c.rotate(-.22*v)
  c.globalAlpha=1-.69*move
  oval(92,43,115,15,'#192e3855')
  box(22,-53,123,69,'#2994a6',4,21)
  box(34,-45,44,36,'#adede5',3,8);box(83,-45,50,36,'#9cd6d3',3,8)
  box(-10,-13,204,47,'#41b9b9',4,11)
  box(-8,16,200,12,'#177d91')
  box(164,-4,28,14,'#fff2ac',2,4);box(-10,-6,17,15,'#f64e32',2)
  box(177,23,22,12,'#c6cdc3',2,4)
  for(let x of [30,150]){oval(x,28,22,22,ink);oval(x,28,11,11,'#b9ceb8')}
  if(h.clear)label('BEEP!',86,-76,25,cream)
  c.restore()
}
function bridge(h){
  c.save()
  if(h.clear)c.globalAlpha=.6
  box(12,-315,321,325,'#c2845c',5)
  for(let n=0;n<15;n++)for(let j=0;j<7;j++)box(13+48*j-21*(n%2),-305+21*n,46,18,n%3?'#ad684c':'#b57353')
  box(32,-217,253,227,'#374252',5,26)
  box(5,-330,344,33,'#a9aa95',5)
  box(0,-241,333,34,yellow,4)
  for(let i=1;i<330;i+=36){
    c.beginPath();c.moveTo(i,-239);c.lineTo(i+18,-239);c.lineTo(i+33,-209);c.lineTo(i+15,-209);c.fillStyle=ink;c.fill()
  }
  box(45,-297,239,51,green,3,5)
  label('STORROW DR',165,-270,31,cream)
  box(86,-228,158,34,yellow,3)
  label('CARS ONLY',165,-210,23)
  c.restore()
}
function roadThings(g){
  for(const h of g.route[g.leg].hazards){
    const dx=h.at-g.dist+493
    if(dx>W+80||dx< -X-400)continue
    c.save();c.translate(dx,64)
    if(h.kind==='car')car(h,g.dist)
    else if(h.kind==='bridge')bridge(h)
    else if(h.kind==='hole'){
      oval(-34,0,71,15,'#2d3842',4);oval(-36,2,59,10,'#121e2a')
      oval(-42,3,37,6,'#58747c');oval(-24,2,17,2,'#aec6bf')
      for(let x=0;x<5;x++)oval(12-x*27,19-x%2*5,6,3,ink)
    }else{
      box(-74,-12,94,26,'#eee0ae',4,11)
      for(let x=-67;x<11;x+=21)box(x,-11,11,24,'#df7732')
    }
    if(!h.done&&h.kind!=='bridge'){
      const x=h.kind==='car'?175:22
      box(x-3,-190,7,129,'#99aea4',2)
      c.save();c.translate(x,-185);c.rotate(Math.PI/4);box(-32,-32,64,64,yellow,4,6);c.restore()
      label('!',x,-184,46)
    }
    c.restore()
  }
  const left=g.route[g.leg].length-g.dist+493
  if(left<W){
    box(left-4,-155,9,179,'#a1b2ad',2)
    box(left-108,-165,216,55,green,4,8)
    label(streets[g.leg+1],left,-138,28,cream)
  }
}
let shake=0,roof=0,fly=[],previous=0
export function fx(name,o){
  if(name==='lost'){
    fly.push({o:{...o,body:null},x:o.body.position.x,y:o.body.position.y,a:o.body.angle,v:-95})
    delete o.body
  }else if(name==='hit'){
    if(!reduce)shake=1
    if(o.kind==='bridge')roof=1
  }else if(name==='reset'){shake=0;fly=[];roof=0}
}
export function draw(mode,g,selection,drag,t,variant){
  if(!W||screenWidth!==canvas.clientWidth||screenHeight!==canvas.clientHeight)layout(mode)
  const dt=clamp(t-previous,0,.06);previous=t
  const home=mode==='home',driving=mode==='drive'
  const scrolling=home?0:g.road
  const y=Y+(driving&&g.speed&&!reduce?Math.sin(g.road/21)*1.3:0)
  c.setTransform(pixel*S,0,0,pixel*S,0,0)
  c.save()
  if(shake){c.translate(0,Math.sin(t*57)*shake*14);shake=Math.max(0,shake-dt*2.4)}
  // Independently scale the street for tall screens, keeping local landmarks in view.
  const bg=Math.max(1,(y+64)/582)
  c.save();c.scale(1,bg);street(c,W,H/bg,(y+64)/bg,scrolling,reduce?0:t);c.restore()
  c.translate(X,y)
  if(driving)roadThings(g)
  truck(c,0,0,scrolling/28,reduce?0:t,variant)
  const items=home?example:g.goods
  if(!items.length&&!driving){
    label('LOAD HERE',180,-99,32,'#876633')
    label('↓',180,-52,37,'#876633')
  }
  for(const o of items)if(o!==drag?.o||!drag.active)object(o,t,o===selection&&!driving&&!home)
  if(home)homeProps(t)
  if(driving){
    for(const f of fly){
      f.x-=Math.max(155,g.speed*9)*dt
      f.y+=f.v*dt;f.v+=720*dt;f.a-=dt*3
      if(f.y>55-f.o.h*.32){f.y=55-f.o.h*.32;f.v=-Math.abs(f.v)*.48}
      c.save();c.translate(f.x,f.y);c.rotate(f.a);object({...f.o,x:-f.o.w/2,y:-f.o.h/2},t);c.restore()
    }
    fly=fly.filter(f=>f.x> -X-100)
    if(roof>0){
      c.save();c.translate(290-(1-roof)*510,-202-230*Math.sin((1-roof)*Math.PI));c.rotate((1-roof)*-2)
      box(-140,-8,270,16,cream,4);box(-140,1,270,6,'#ed5229')
      c.restore();roof-=dt
    }
  }
  if(drag?.active){
    const {o,p}=drag,slot=fit(items,o,p)
    if(slot)box(slot.x,slot.y,o.w,o.h,'#65da7d8c',2,4)
    c.globalAlpha=.85;object({...o,x:p.x-o.w/2,y:p.y-o.h/2},t)
  }
  c.restore()
}
