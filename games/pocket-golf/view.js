import * as T from 'three'
import {buildScene} from './scene.js'
import {createGolfer,pros} from './golfer.js'
import {simulate,origin,clamp,dist,sample,slope,heading} from './physics.js'

const w=()=>innerWidth, ht=()=>innerHeight, pi=Math.PI
const V=(x,y,z)=>new T.Vector3(x,y,z)
const along=(o,a,n,l=0)=>({x:o.x+n*Math.sin(a)+l*Math.cos(a),d:o.d+n*Math.cos(a)-l*Math.sin(a)})
const point=(o,add=0)=>V(o.x,o.y+add,-o.d)
const tint={green:'#b7df6c',tee:'#b6dd72',rough:'#457749',fairway:'#80b64b',fringe:'#a4cc63',water:'#459dbd',sand:'#ffedb8',ob:'#173f30'}
const $=id=>document.getElementById(id)
const hud=$('draw').getContext('2d'),mini=$('map').getContext('2d')
const world=new T.WebGLRenderer({canvas:$('field'),antialias:true,powerPreference:'high-performance',alpha:false})
const camera=new T.PerspectiveCamera(40,1,.04,1950)
const ball=new T.Mesh(new T.SphereGeometry(.032,20,16),new T.MeshStandardMaterial({color:0xffffff,roughness:.73,emissive:0x474747}))
const shadow=new T.Mesh(new T.CircleGeometry(.042,12),new T.MeshBasicMaterial({color:0x192813,transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide}))
shadow.rotation.x=-pi/2
let scene,h,env,avatar,look,characterKey='',turf,layout,preview,quality=1
const v3=V(0,0,0)
export function resize(q=quality){
  quality=q
  const ratio=Math.min(devicePixelRatio,q?1.8:1,Math.sqrt((q?3000000:950000)/(w()*ht())))
  world.setPixelRatio(ratio);world.setSize(w(),ht(),false)
  const dp=Math.min(2,devicePixelRatio)
  hud.canvas.width=w()*dp;hud.canvas.height=ht()*dp;hud.setTransform(dp,0,0,dp,0,0)
  camera.aspect=w()/ht();camera.updateProjectionMatrix()
}
export function loadHole(hole,course){
  if(h&&h.ci===hole.ci&&h.hi===hole.hi)return
  h=hole
  if(scene){scene.remove(ball,shadow,avatar?.group);avatar?.dispose();env.dispose()}
  scene=new T.Scene()
  env=buildScene(scene,h,course)
  scene.add(ball,shadow);avatar=null;characterKey='';preview=null
  makeMap()
}
function makeMap(){
  turf=document.createElement('canvas')
  const {near,far,left,right}=h.bounds
  const W=turf.width=260,H=turf.height=620
  const scale=Math.min(W/(right-left),(H-34)/(far-near))
  const midX=(left+right)/2,midD=(far+near)/2
  const mx=x=>W/2+(x-midX)*scale, my=d=>H/2-(d-midD)*scale
  layout={mx,my,scale,midX,midD}
  const c=turf.getContext('2d')
  c.fillStyle='#244e39';c.fillRect(0,0,W,H)
  for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
    c.fillStyle=tint[h.lie(midX+(x-W/2)/scale,midD-(y-H/2)/scale)]||tint.rough;c.fillRect(x,y,2,2)
  }
  c.strokeStyle='#f7fbdc88';c.lineWidth=1.5
  for(let n=100;n<h.yards;n+=100){
    const x=mx(h.center(n)),y=my(n);c.beginPath();c.moveTo(x-13,y);c.lineTo(x+13,y);c.stroke()
  }
  for(let trg of h.targets||[]){c.beginPath();c.arc(mx(trg.x),my(trg.d),trg.r*scale,0,pi*2);c.stroke()}
}
export function mapAim(px,py){
  const r=mini.canvas.getBoundingClientRect()
  return {x:layout.midX+(px/r.width-.5)*260/layout.scale,d:layout.midD-(py/r.height-.5)*620/layout.scale}
}
export function compute(s){return simulate(h,s,env.trees)}
export function resetView(s){
  const key=s.pro.name+s.club+s.left+s.mode
  if(characterKey!==key){
    if(avatar){scene.remove(avatar.group);avatar.dispose()}
    avatar=createGolfer(s.pro,s.left,['DR','3W','5W','4I','5I','6I','7I','8I','9I','PW','GW','SW','LW','PT'][s.club],s.mode)
    characterKey=key;scene.add(avatar.group)
  }
  const f=s.from,y=env.surface(f.x,f.d)
  avatar.group.position.set(f.x,y,-f.d)
  avatar.group.rotation.y=-s.aim
  avatar.setGround?.((x,z)=>env.surface(f.x+x*Math.cos(s.aim)-z*Math.sin(s.aim),f.d-z*Math.cos(s.aim)-x*Math.sin(s.aim))-y)
  preview=compute({...s,miss:0})
  miniMap(s,s.from)
  return preview
}
function miniMap(s,pos,shot=preview){
  const c=mini,{mx,my}=layout
  c.drawImage(turf,0,0)
  function dot(p,color,r){
    c.beginPath();c.arc(mx(p.x),my(p.d),r,0,pi*2);c.fillStyle=color;c.strokeStyle='#143228';c.lineWidth=4;c.fill();c.stroke()
  }
  if(shot&&s.assist){
    c.beginPath();for(let p of shot.path)c.lineTo(mx(p.x),my(p.d))
    c.strokeStyle='#e9fc98';c.lineWidth=4;c.stroke();dot(shot.end,'#dfff64',9)
  }
  dot(s.target||h.pin,'#f36049',10);dot(pos,'white',13)
}
function project(p){
  v3.set(p.x,p.y,-p.d).project(camera)
  return v3.z>1||v3.z< -1?null:[(1+v3.x)*w()/2,(1-v3.y)*ht()/2]
}
function move(from,at,fov=39,offset=0,vertical=0){
  camera.position.copy(from);camera.lookAt(at);camera.fov=fov
  camera.setViewOffset(w(),ht(),offset*w(),vertical*ht(),w(),ht())
  camera.updateMatrixWorld()
}
function ground(p,y=0){return V(p.x,h.height(p.x,p.d)+y,-p.d)}
function atAddress(s,mode,t){
  const f=s.from,portrait=w()/ht()<.95,short=ht()<480,putting=s.club===13,side=s.left?-1:1
  const y=h.height(f.x,f.d),home=mode==='home'
  if(mode==='scout'||mode==='over'){
    const end=mode==='scout'?preview.end:f
    const range=dist(f,preview.end)
    const height=mode==='scout'?clamp(range*.19,5,40):clamp(range*.95,10,360)
    const cam=along(end,s.aim,-height*(mode==='scout'?1.25:.35))
    const mid=mode==='scout'?end:along(f,s.aim,range*.47)
    if(mode==='over'){cam.x+=mid.x-f.x;cam.d+=mid.d-f.d}
    move(V(cam.x,h.height(mid.x,mid.d)+height,-cam.d),ground(mid),mode==='scout'?48:62,0,.055);return
  }
  if(mode==='pin'){
    const target=s.target||h.pin,view=along(target,s.aim,9,3)
    move(ground(view,3),ground(target,.4),40);return
  }
  const a=s.aim+(home?(.23+.22*Math.sin(t*.17))*side:0)
  const back=home?(portrait?5.8:4.35):putting?5.5:portrait?6.28:short?4.8:4.35
  const p=along(f,a,-back,-side*(home?.42:0)),aimPoint=along(f,a,0,-side*.42)
  const height=home?1.18:putting?2.5:1.6
  const eye=Math.max(y+height,h.height(p.x,p.d)+.62)
  move(V(p.x,eye,-p.d),V(aimPoint.x,y+1,-aimPoint.d),home?(portrait?45:35):putting?40:portrait?41:39,home&&!portrait?-.206:0,home?(portrait?.117:0):portrait?.057:ht()<=360?.107:ht()<=410?.068:.014)
}
function track(g,pos,t){
  const {shot,s}=g,putt=s.club===13
  const a=heading(s.from,shot.end),f=s.from,d=shot.total
  const q=clamp((t-.25)/.6,0,1)
  if(g.replay&&d>5){
    const eye=along(shot.end,a,clamp(d*.095,6,28),-5)
    move(ground(eye,4),point(pos),clamp(25-dist(pos,shot.end)*.1,14,31));return
  }
  if(d<2||putt){
    const eye=along(pos,a,-3.5,-.38)
    move(ground(eye,2.1),point(pos,.05),38);return
  }
  const back=clamp(d*.092,5,19),off=back*.23
  const c=along(pos,a,-back,off)
  const from=V(c.x,Math.max(pos.y+back*.39,h.height(c.x,c.d)+2.4),-c.d)
  const start=along(f,s.aim,-4.35,-.4)
  from.lerp(ground(start,1.62),1-q*q*(3-2*q))
  const at=point(pos,.42+q*.26)
  move(from,at,39-q*4)
}
function trace(path,until,color,width,dashed=false,above=.046){
  const c=hud;c.save();c.strokeStyle=color;c.lineCap='round';c.lineJoin='round';c.lineWidth=width;c.beginPath()
  let first=true
  if(dashed)c.setLineDash([4,7])
  for(let i=0;i<path.length;i++){
    const p=path[i];if(p.t>until)break
    const v=project({x:p.x,d:p.d,y:p.y+above})
    if(!v){first=true;continue}
    if(first)c.moveTo(...v);else c.lineTo(...v)
    first=false
  }
  c.stroke();c.restore()
}
function grid(s,t){
  const c=hud
  const y=h.height(s.from.x,s.from.d),m=dist(s.from,h.pin),step=m>9?1:.5
  const width=step*6
  for(let i=-6;i<=6;i++){
    let x=i*step,row=[]
    for(let j=-2;j<Math.ceil(m/step)+4;j++){
      let p=along(s.from,s.aim,j*step,x);p.y=h.height(p.x,p.d)
      row.push(p)
      if(i%2===0&&j%2===0){
        const sl=slope(h,p.x,p.d)
        const n=(t%1)*33
        const dot=project({x:p.x-n*sl.x,d:p.d-n*sl.d,y:p.y+.04})
        if(dot){c.fillStyle='#fffde4aa';c.beginPath();c.arc(...dot,1.65,0,pi*2);c.fill()}
      }
    }
    trace(row,Infinity,'#fdffe650',.8,false,.017)
  }
  for(let j=-2;j<Math.ceil(m/step)+4;j++){
    const row=[]
    for(let i=-6;i<=6;i++){let p=along(s.from,s.aim,j*step,i*step);p.y=h.height(p.x,p.d);row.push(p)}
    trace(row,Infinity,'#fdffe650',.85,false,.017)
  }
}
function marker(p,label,color,dy){
  const c=hud,v=project({...p,y:h.height(p.x,p.d)+.16})
  if(!v)return
  let [x,y]=v
  if(x<0||x>w()||y<0||y>ht())return
  c.beginPath();c.strokeStyle=color;c.lineWidth=1.8;c.arc(x,y,5,0,pi*2);c.stroke()
  const narrow=w()/ht()<.95
  const onSide=(x>w()-105||x<105)&&y-dy<ht()*.37
  const labelX=clamp(onSide&&narrow?(x>w()/2?x-65:x+65):x,44,w()-44)
  c.beginPath();c.moveTo(x,y-5);c.lineTo(labelX,y-dy);c.stroke()
  x=labelX
  c.font='800 13px Tour, sans-serif';const width=c.measureText(label).width+20
  c.fillStyle='rgba(8,36,28,.90)';c.beginPath()
  c.roundRect?c.roundRect(x-width/2,y-dy-24,width,25,7):c.rect(x-width/2,y-dy-24,width,25)
  c.fill();c.fillStyle=color;c.textAlign='center';c.fillText(label,x,y-dy-7)
}
export function draw(g,t,dt){
  const {s,phase,shot,mode}=g,home=mode==='home'
  const active=phase==='flight'||phase==='finish',f=s.from
  let ballPos=active?sample(shot.path,g.time):{...f,y:h.height(f.x,f.d)}
  if(active)track(g,ballPos,g.time)
  else atAddress(s,mode,t)
  const dy=env.surface(ballPos.x,ballPos.d)-h.height(ballPos.x,ballPos.d)
  if(!active||ballPos.y<=h.height(ballPos.x,ballPos.d)+.04)ballPos={...ballPos,y:ballPos.y+dy}
  const zoom=camera.position.distanceTo(point(ballPos))
  const bsize=clamp(zoom/6,1,20)
  ball.scale.setScalar(bsize);ball.position.copy(point(ballPos,.032*bsize))
  shadow.position.set(ballPos.x,env.surface(ballPos.x,ballPos.d)+.014,-ballPos.d)
  shadow.scale.setScalar(clamp(bsize,1,7))
  ball.visible=!(active&&shot.cup&&g.time>=shot.duration)
  shadow.visible=ball.visible
  if(env.flag)env.flag.visible=!(s.club===13&&h.ci!==-1)
  avatar.group.visible=!(active&&(s.club===13||g.time>.45))&&mode!=='pin'
  if(avatar.group.visible)avatar.pose(active?Math.min(1,.65+g.time*.81):g.pose||0,s.power,t)
  env.update(t,dt);world.render(scene,camera)
  hud.clearRect(0,0,w(),ht())
  if(home)return
  if(active){
    if(s.club!==13&&phase==='flight'&&shot.total>4){
      const trail=shot.path.filter(p=>p.t>g.time-.65&&p.t<=g.time)
      trace(trail,g.time,'#ff992f88',5);trace(trail,g.time,'#fff1a6',2)
    }
    miniMap(s,ballPos,shot)
    return
  }
  const close=s.club===13,aimMode=mode==='address'
  if(close)grid(s,t)
  if(s.assist&&phase!=='swing'){
    const line=preview.path
    if(!aimMode||close)trace(line,Infinity,'#edff8c',2.3,true)
    else{
      const m=Math.min(22,preview.total*.94)
      const guide=[]
      for(let l=0;l<=m;l+=.28){const p=along(f,s.aim,l);p.y=h.height(p.x,p.d);guide.push(p)}
      trace(guide,Infinity,'#ffffffe0',1.8,true)
    }
    if(!aimMode&&mode!=='pin')marker(preview.end,Math.round(preview.total)+' yd','#e5fd76',22)
  }
  const target=s.target||h.pin,n=dist(s.from,target)
  marker(target,n<20?(n*3).toFixed(1)+' ft':Math.round(n)+' yd',close?'#fff':'#fffaec',close?32:(!aimMode?78:ht()<480?30:55))
}
