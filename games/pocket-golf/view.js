import * as T from 'three'
import {AUTO,AutoResolution,pixelScale} from './resolution.js'
import {BALL_RADIUS as R,ballDisplay} from './ball.js'
import {buildScene} from './scene.js'
import {createGolfer,pros} from './golfer.js'
import {simulate,origin,clamp,dist,sample,slope,heading,maxDistance} from './physics.js'

const w=()=>innerWidth, ht=()=>innerHeight, pi=Math.PI
const V=(x,y,z)=>new T.Vector3(x,y,z)
const along=(o,a,n,l=0)=>({x:o.x+n*Math.sin(a)+l*Math.cos(a),d:o.d+n*Math.cos(a)-l*Math.sin(a)})
const point=(o,add=0)=>V(o.x,o.y+add,-o.d)
const tint={green:'#b7df6c',tee:'#b6dd72',rough:'#457749',fairway:'#80b64b',fringe:'#a4cc63',water:'#459dbd',sand:'#ffedb8',ob:'#173f30'}
const $=id=>document.getElementById(id)
const hud=$('draw').getContext('2d'),mini=$('map').getContext('2d')
const world=new T.WebGLRenderer({canvas:$('field'),antialias:true,powerPreference:'high-performance',alpha:false})
const camera=new T.PerspectiveCamera(40,1,.04,1950)
// Work in the ball's rotating frame. The sun has the same direction as
// the scene light. Staggered rows keep dimples even near the poles.
const cover=new T.ShaderMaterial({
  uniforms:{diameter:{value:1},ink:{value:1}},
  vertexShader:`
    varying vec3 localN,light,sky,eye;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      mat3 basis=mat3(modelMatrix);
      localN=normal;
      light=normalize(vec3(-120.,170.,80.)*basis);
      sky=normalize(vec3(0.,1.,0.)*basis);
      eye=normalize((cameraPosition-p.xyz)*basis);
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader:`
    varying vec3 localN,light,sky,eye;
    uniform float diameter,ink;
    void main(){
      vec3 n=normalize(localN),v=normalize(eye);
      float detail=smoothstep(10.,27.,diameter);
      vec3 m=n;
      if(detail>0.){
        float lat=asin(clamp(n.y,-1.,1.))*5.092958;
        float row=floor(lat);
        float count=max(3.,floor(.5+32.*cos((row+.5)*.19635)));
        vec2 pit=fract(vec2(atan(n.z,n.x)*count*.159155+row*.5,lat))-.5;
        vec3 east=vec3(-n.z,0.,n.x)/max(length(n.xz),.001);
        float depth=detail*(1.-smoothstep(.32,.46,length(pit)));
        m=normalize(n-(east*pit.x+cross(east,n)*pit.y)*.42*depth);
      }
      // Cool skylight, warm specular cap and reflected grass on the underside.
      float key=smoothstep(-.16,.87,dot(m,light));
      float up=smoothstep(-.62,.78,dot(m,sky));
      float face=clamp(dot(v,n),0.,1.);
      vec3 c=mix(vec3(.047,.091,.086),vec3(.55,.69,.86),up);
      c+=vec3(.61,.55,.48)*key;
      c*=mix(.43,1.,smoothstep(.02,.7,face));
      float edge=1.4/diameter;
      float stamp=1.-smoothstep(.045,.045+edge,abs(n.y-.22));
      stamp*=1.-smoothstep(.34,.34+edge,abs(n.x));
      c*=mix(vec3(1.),vec3(.08,.26,.35),stamp*step(.5,n.z)*ink);
      c+=.52*pow(max(0.,dot(m,normalize(light+v))),23.);
      // Roll off highlights in close-ups so sunlit dimples stay legible.
      vec3 bright=max(c-.78,vec3(0.));
      c-=detail*bright*bright/(bright+.27);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
})
const ball=new T.Mesh(new T.SphereGeometry(R,32,24),cover)
const tee=new T.Mesh(new T.CylinderGeometry(.011,.004,1,10),new T.MeshStandardMaterial({color:0xf1e9c9}))
const shadow=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{strength:{value:0}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform float strength;
    void main(){gl_FragColor=vec4(.03,.08,.06,strength*(1.-smoothstep(.15,1.,length(p))));}`
}))
const outward=V(0,0,1),surfaceNormal=V(0,1,0)
let scene,h,env,avatar,look,characterKey='',turf,layout,preview,quality=1,resolution
const v3=V(0,0,0)
export function resize(q=quality){
  quality=q
  resolution=new AutoResolution(w(),ht(),devicePixelRatio)
  const ratio=pixelScale(q,w(),ht(),devicePixelRatio,resolution.budget)
  world.setPixelRatio(ratio);world.setSize(w(),ht(),false)
  const dp=Math.min(2,devicePixelRatio)
  hud.canvas.width=w()*dp;hud.canvas.height=ht()*dp;hud.setTransform(dp,0,0,dp,0,0)
  camera.aspect=w()/ht();camera.updateProjectionMatrix()
}
export function frameInterval(ms){
  if(quality===AUTO&&resolution.sample(ms)){
    world.setPixelRatio(pixelScale(quality,w(),ht(),devicePixelRatio,resolution.budget))
  }
}
export function loadHole(hole,course){
  if(h&&h.ci===hole.ci&&h.hi===hole.hi)return
  h=hole
  resolution?.reset()
  if(scene){scene.remove(ball,tee,shadow,avatar?.group);avatar?.dispose();env.dispose()}
  scene=new T.Scene()
  env=buildScene(scene,h,course)
  scene.add(ball,tee,shadow);avatar=null;characterKey='';preview=null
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
  // The normal marker is a ruler. Only the optional practice preview
  // traces wind, side spin, bounces and break all the way to rest.
  preview=compute({...s,miss:0})
  if(s.guide!==2){
    const n=maxDistance(s)*s.power,path=[]
    const count=clamp(Math.ceil(n/.8),12,400)
    for(let i=0;i<=count;i++){
      const p=along(s.from,s.aim,n*i/count)
      p.y=h.height(p.x,p.d)
      path.push(p)
    }
    preview={path,total:n,end:path.at(-1),spin:preview.spin,carry:n}
  }
  miniMap(s,s.from)
  return preview
}
function miniMap(s,pos,shot=preview){
  const c=mini,{mx,my}=layout
  c.drawImage(turf,0,0)
  function dot(p,color,r){
    c.beginPath();c.arc(mx(p.x),my(p.d),r,0,pi*2);c.fillStyle=color;c.strokeStyle='#143228';c.lineWidth=4;c.fill();c.stroke()
  }
  if(shot&&s.guide&&shot===preview){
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
function ease(a,b,t){
  const u=clamp((t-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
const mix=(a,b,t)=>a+(b-a)*t

// A small symmetric shutter smooths the camera path, most importantly across
// the first bounce. The ball itself still follows every physics sample.
function dolly(path,t,radius){
  const r=Math.min(t,radius)
  let x=0,y=0,d=0
  for(let i=-4;i<=4;i++){
    const p=sample(path,t+r*i/4),k=(5-Math.abs(i))/25
    x+=p.x*k;y+=p.y*k;d+=p.d*k
  }
  return {x,d,y}
}
function safeEye(eye,focus){
  // Keep a clear sightline over banks on downhill and recovery shots.
  let floor=env.surface(eye.x,-eye.z)+1.08
  for(let i=1;i<7;i++){
    const u=i/7
    const ground=env.surface(mix(eye.x,focus.x,u),-mix(eye.z,focus.z,u))
    floor=Math.max(floor,(ground-focus.y*u)/(1-u)+.48)
  }
  eye.y=Math.max(eye.y,floor)
  return eye
}
// Pick a clear reverse angle once per shot, checking the approach and the
// landing against the tree line and the terrain before the camera goes live.
const fixedViews=new WeakMap()
function greenside(shot,a,stand,putt){
  if(fixedViews.has(shot))return fixedViews.get(shot)
  let best,cost=Infinity
  for(const turn of [-.75,.75,-.28,.28,-1.13,1.13]){
    const p=along(shot.end,a+turn,stand)
    const eye=ground(p,stand*(putt?.64:.47))
    eye.y=Math.max(eye.y,h.height(shot.end.x,shot.end.d)+stand*.42)
    const base=eye.y
    for(let i=0;i<=16;i++){
      const at=sample(shot.path,shot.duration*i/16)
      safeEye(eye,point(at,stand*.047))
    }
    let score=(eye.y-base)/stand
    for(const tree of env.trees){
      const u=clamp(((p.x-shot.end.x)*(tree.x-shot.end.x)+(p.d-shot.end.d)*(tree.d-shot.end.d))/(stand*stand),0,1)
      const dx=tree.x-mix(shot.end.x,p.x,u),dd=tree.d-mix(shot.end.d,p.d,u)
      if(dx*dx+dd*dd<(tree.r+1.5)**2)score+=1+u
    }
    if(score<cost){best=eye;cost=score}
    if(cost===0)break
  }
  fixedViews.set(shot,best)
  return best
}
function track(g,pos,t){
  const {shot,s}=g,f=s.from,d=shot.total
  const portrait=w()/ht()<.95,short=ht()<480,putt=s.club===13||d<2
  const lens=g.follow||0
  const delta=heading(f,shot.end)-s.aim
  const a=s.aim+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.48,.48)*ease(0,2,d)
  const chase=lens===1, side=s.left?-1:1
  const at=dolly(shot.path,t,putt?.26:chase?.42:.64)
  const flown=dist(f,at)
  if(lens===2){
    // A fixed reverse camera on the far side of the landing area. Keep the
    // lens wide enough to see the first bounce and the green in one frame.
    const stand=putt?clamp(4+d*.31,4,12):clamp(11+d*.105,12,34)
    const eye=greenside(shot,a,stand,putt)
    const focus=point(at,stand*.047)
    move(eye,focus,(portrait?51:43)-10*ease(stand*1.2,stand*8,dist(at,shot.end)))
    return
  }
  const initial=(putt&&s.club===13)?5.5:portrait?6.28:short?4.8:4.35
  const initialY=s.club===13?2.5:1.6
  const initialV=portrait?.057:ht()<=360?.107:ht()<=410?.068:.014
  const swing=ease(0,putt?.85:chase?.85:1.35,t)
  const open=ease(0,putt?1.1:chase?1.25:2.1,t)
  const target=s.target||h.pin
  let eye,focus
  if(putt){
    // A quiet elevated read along the putting line. Leave the cup on screen
    // through near misses, even when the last few feet break sharply.
    const length=clamp(d,1,24)
    const retreat=(chase?.08:.23)*length
    const cam=along(at,a,-initial-retreat*swing,Math.min(1.8,.135*length)*swing)
    eye=V(cam.x,at.y+initialY+open*(chase?.8:1.45+length*.23),-cam.d)
    const to=along(at,a,Math.min(1.3,length*.19)*swing)
    const lead=.22*open*(1-ease(4,14,dist(at,target)))
    focus=V(mix(to.x,target.x,lead),at.y+mix(1,.08,open),-mix(to.d,target.d,lead))
  }else{
    // The camera starts at rest. Natural separation grows with distance
    // traveled and relaxes on descent, without a hard cut or a zoom snap.
    const reach=chase?clamp(d*.125+6,8,31):clamp(d*.275+10,13,82)
    const behind=initial+reach*(-Math.expm1(-flown/reach))
    const arrival=ease(.60,1.08,t/Math.max(shot.land||shot.duration,.6))
    const back=behind*(1-arrival*(chase?.12:.25))
    const lift=mix(initialY,back*(chase?.34:.52),open)
    const shift=back*(chase?.085:portrait?.13:.235)*open
    const cam=along(at,a,-back,shift)
    eye=V(cam.x,at.y+lift,-cam.d)
    // Let the actual curve play against a stable shot line. Reframe slightly
    // toward a nearby flag on approaches so the landing is easy to read.
    const line=along(f,a,flown)
    const bend=chase?.16:.48, lead=arrival*clamp(1-dist(at,target)/(back*1.3),0,1)*.56
    const aimX=mix(mix(at.x,line.x,bend),target.x,lead)
    const aimD=mix(mix(at.d,line.d,bend),target.d,lead)
    focus=V(aimX,at.y+mix(1,back*.10,swing),-aimD)
  }
  const settle=ease(0,putt?.65:.54,t)
  const center=along(f,s.aim,-initial)
  eye.x=mix(center.x,eye.x,settle);eye.z=-mix(center.d,-eye.z,settle)
  if(t===0){atAddress(s,'address',0);return}
  safeEye(eye,focus)
  if(settle<1&&!putt){
    // Blend directions at the same depth so a fast launch doesn't whip
    // the viewpoint around as the ball leaves the tee.
    const range=Math.hypot(eye.x-focus.x,eye.z-focus.z)
    const line=along({x:eye.x,d:-eye.z},s.aim,range,-side*.42*range/initial)
    focus.x=mix(line.x,focus.x,settle)
    focus.z=-mix(line.d,-focus.z,settle)
    focus.y=mix(eye.y+(1-initialY)*range/initial,focus.y,settle)
  }else if(settle<1){
    const line=along(at,s.aim,0,-side*.42)
    focus.x=mix(line.x,focus.x,settle)
    focus.z=-mix(line.d,-focus.z,settle)
  }
  const angle=putt?(portrait?47:42):chase?(portrait?51:45):(portrait?60:52)
  const fov=mix(s.club===13?40:portrait?41:39,angle,swing)
  move(eye,focus,fov,0,initialV*(1-swing))
}
// Use simulated RPM while airborne. On the ground integrate no-slip rotation
// along the path once, so skipping, replay and camera changes give the same pose.
const rolls=new WeakMap()
function orientBall(s,shot,t){
  const bank=(s.left?-1:1)*s.shape*.23+(s.miss||0)*.12
  const omega=(shot?.spin||0)*pi/30
  let speed=omega
  ball.rotation.set(omega*Math.min(t,shot?.rollStart??t),-s.aim,bank,'YZX')
  if(shot&&shot.rollStart!=null&&t>=shot.rollStart){
    const path=shot.path
    let poses=rolls.get(shot)
    if(!poses){
      poses=[];rolls.set(shot,poses)
      const axis=V(),q=new T.Quaternion(),a=ball.quaternion.clone()
      for(let i=1;i<path.length;i++){
        const p=path[i-1],b=path[i]
        if(p.t<shot.rollStart)continue
        const run=dist(p,b)
        if(run>0){
          axis.set(p.d-b.d,0,p.x-b.x).normalize()
          a.premultiply(q.setFromAxisAngle(axis,run/R))
        }
        poses.push({t:b.t,rotation:a.clone(),speed:run/(R*(b.t-p.t))})
      }
    }
    if(poses.length){
      let i=0,j=poses.length-1
      while(i<j){const m=(i+j)>>1;if(poses[m].t<t)i=m+1;else j=m}
      const prev=poses[i-1],next=poses[i],t0=prev?.t??shot.rollStart
      if(prev)ball.quaternion.copy(prev.rotation)
      ball.quaternion.slerp(next.rotation,clamp((t-t0)/(next.t-t0),0,1))
      speed=t>=shot.duration?0:next.speed
    }
  }
  // Average the tiny painted marking away during fast rotations.
  cover.uniforms.ink.value=.7*ease(5,16,cover.uniforms.diameter.value)*(1-ease(12,80,speed))
}
function ballShadow(p,clearance,radius){
  shadow.visible=ball.visible&&clearance<3
  if(!shadow.visible)return
  // Bias the contact patch slightly away from the sun, keeping it connected
  // to the lit sphere even when only a few pixels cover it.
  const cast=clearance+radius*.35
  const x=p.x+cast*.706,d=p.d+cast*.47
  const r=radius*1.65+clearance*.04
  const y=env.surface(x,d)
  surfaceNormal.set(env.surface(x-r,d)-env.surface(x+r,d),2*r,env.surface(x,d+r)-env.surface(x,d-r)).normalize()
  shadow.position.set(x,y+.0015,-d)
  shadow.quaternion.setFromUnitVectors(outward,surfaceNormal)
  shadow.scale.setScalar(r)
  shadow.material.uniforms.strength.value=.65*(1-ease(.02,3,clearance))/(1+clearance*2.5)
}
function flightOverlay(g,p,unitsPerPx){
  if(!g.tracker)return
  const {shot,s}=g,c=hud
  const v=project({x:p.x,d:p.d,y:ball.position.y})
  c.save()
  if(s.club!==13&&g.phase==='flight'&&shot.total>4&&g.time<shot.duration){
    // Tapered amber tracer, measured in CSS pixels at every resolution.
    const length=clamp(shot.duration*.13,.26,.78)
    const path=shot.path
    let start=path.length-1
    while(start>0&&path[start-1].t>g.time-length)start--
    let last
    c.lineCap='round'
    for(let i=start;i<=path.length;i++){
      const q=path[i],end=!q||q.t>=g.time
      const next=end?v:project({x:q.x,d:q.d,y:q.y+R})
      const strength=end?1:clamp(1-(g.time-q.t)/length,0,1)
      if(next&&last){
        c.globalAlpha=.84*strength
        c.beginPath();c.moveTo(...last);c.lineTo(...next)
        c.strokeStyle='#ed8026';c.lineWidth=.9+2.1*strength;c.stroke()
        c.strokeStyle='#fff4b3';c.lineWidth=.48+strength*.68;c.stroke()
      }
      if(end)break
      last=next
    }
    c.globalAlpha=1
    // The trail is on a separate canvas above the 3D scene. Leave the
    // ball clear, including the highlight, when only the trail is enabled.
    if(v&&ball.visible&&g.tracker===1){
      c.globalCompositeOperation='destination-out'
      c.fillStyle='#fff';c.beginPath()
      c.arc(v[0],v[1],cover.uniforms.diameter.value/(2*world.getPixelRatio()),0,2*pi)
      c.fill()
    }
  }
  const projectedRadius=R/unitsPerPx
  if(g.tracker===2&&v&&ball.visible&&projectedRadius<2.1){
    c.beginPath();c.arc(v[0],v[1],2.1,0,pi*2)
    c.strokeStyle='rgba(12,37,37,.68)';c.lineWidth=1.55;c.stroke()
    c.fillStyle='#fff';c.fill()
  }
  c.restore()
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
  const y=h.height(s.from.x,s.from.d),m=Math.min(55,dist(s.from,h.pin)),step=m>9?1:.5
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
  const ballPos=active?sample(shot.path,g.time):{...f,y:h.height(f.x,f.d)}
  if(active)track(g,ballPos,g.time)
  else atAddress(s,mode,t)
  const groundY=h.height(ballPos.x,ballPos.d),turfY=env.surface(ballPos.x,ballPos.d)
  const teeHeight=s.lie==='tee'&&s.club!==13?(s.club===0?.042:s.club<3?.025:.009):0
  const lift=active?teeHeight*(1-ease(0,.07,g.time)):teeHeight
  const depth=-v3.set(ballPos.x,ballPos.y,-ballPos.d).applyMatrix4(camera.matrixWorldInverse).z
  const unitsPerPx=2*Math.max(camera.near,depth)/(camera.projectionMatrix.elements[5]*ht())
  const pixelRatio=world.getPixelRatio()
  const {radius,clearance,y}=ballDisplay({
    active,shortEdge:Math.min(w(),ht()),pixelRatio,unitsPerPx,
    sampleY:ballPos.y,groundY,turfY,lift
  })
  ball.scale.setScalar(radius/R)
  ball.position.set(ballPos.x,y,-ballPos.d)
  cover.uniforms.diameter.value=2*radius/unitsPerPx*pixelRatio
  orientBall(s,active?shot:null,active?g.time:0)
  ball.visible=!(active&&shot.cup&&g.time>=shot.duration)
  tee.visible=!active&&lift>0
  if(tee.visible){tee.position.set(ballPos.x,turfY+lift*.5,-ballPos.d);tee.scale.y=lift}
  ballShadow(ballPos,clearance,radius)
  if(env.flag)env.flag.visible=!(s.club===13&&h.ci!==-1)
  avatar.group.visible=!(active&&(s.club===13||g.time>.45))&&mode!=='pin'
  if(avatar.group.visible)avatar.pose(active?Math.min(1,.65+g.time*.81):g.pose||0,s.power,t)
  env.update(t,dt);world.render(scene,camera)
  // During an unassisted shot the 3D ball is the only guide. Hide the
  // address overlay outright so a retained canvas can't leave old yardage.
  const hideOverlay=home||(active&&!g.tracker)
  if(hud.canvas.hidden!==hideOverlay)hud.canvas.hidden=hideOverlay
  if(!hideOverlay)hud.clearRect(0,0,w(),ht())
  if(home)return
  if(active){
    flightOverlay(g,ballPos,unitsPerPx)
    miniMap(s,ballPos,shot)
    return
  }
  const close=s.club===13,aimMode=mode==='address'
  if(close)grid(s,t)
  if(s.guide&&phase!=='swing'&&phase!=='stick'){
    const line=preview.path
    if(!aimMode||close)trace(line,Infinity,'#edff8c',2.3,true)
    else{
      const m=Math.min(22,preview.total*.94)
      const guide=[]
      for(let l=.37;l<=m;l+=.28){const p=along(f,s.aim,l);p.y=h.height(p.x,p.d);guide.push(p)}
      trace(guide,Infinity,'#ffffffe0',1.8,true)
    }
    if(!aimMode&&mode!=='pin'&&dist(preview.end,s.target||h.pin)>1)marker(preview.end,close?(preview.total*3).toFixed(1)+' ft':Math.round(preview.total)+' yd','#e5fd76',22)
  }
  const target=s.target||h.pin,n=dist(s.from,target)
  marker(target,n<20?(n*3).toFixed(1)+' ft':Math.round(n)+' yd',close?'#fff':'#fffaec',close?32:(!aimMode?78:ht()<480?30:55))
}
