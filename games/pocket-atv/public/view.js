import * as T from 'three'
import {makeATV,makeDistantATV} from './atv.js'
import {buildScenery} from './scenery.js'
import {buildYard} from './yard-scene.js'
import {buildTrain} from './train.js'

const {cos,sin,abs,min,max,PI,random}=Math
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(n,a,b)=>max(a,min(n,b))
const angle=n=>Math.atan2(sin(n),cos(n))
function dispose(group) {
  const assets=new Set()
  group.traverse(o=>{
    if(o.geometry)assets.add(o.geometry)
    if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){
      assets.add(m)
      for(const tex of Object.values(m))if(tex?.isTexture)assets.add(tex)
    }
  })
  for(const asset of assets)asset.dispose()
  group.removeFromParent()
}
function makeSky(alpine) {
  const mat=new T.ShaderMaterial({
    uniforms:{haze:{value:alpine?new T.Vector3(.804,.875,.957):new T.Vector3(1,.871,.706)}},
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir; void main(){ dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;
    uniform vec3 haze;
    void main(){
      vec3 d=normalize(dir);
      float h=max(0.,d.y);
      float sun=distance(d,normalize(vec3(-.49,.29,.79)));
      vec3 c=mix(haze,vec3(.34,.76,.91),smoothstep(-.035,.33,h));
      c=mix(c,vec3(.05,.36,.68),smoothstep(.27,.8,h));
      c+=vec3(.35,.21,.07)*max(0.,1.-sun*1.32)*.9;
      c=mix(c,vec3(1.,.97,.81),1.-smoothstep(.048,.053,sun));
      gl_FragColor=vec4(c,1.);
    }`
  })
  const sky=new T.Mesh(new T.SphereGeometry(830,32,16),mat)
  sky.renderOrder=-10
  // Angular wind streaks against the sky.
  const pts=[]
  for(let j=0;j<54;j++){
    const a=j*2.39996,b=(j*31%17)/17,y=95+360*b,w=55+110*(j%7)/7
    const p=(x,h)=>[sin(a)*590+cos(a)*x,y+h,cos(a)*590-sin(a)*x]
    for(const [x,t,sz] of [[0,0,1],[-w*.6,7,.28],[w*.93,-13,.37]]) {
      const left=p(x-w*sz,t),right=p(x+w*sz,t),peak=p(x-w*.19*sz,t+(16+j%12)*sz)
      pts.push(...left,...peak,...right,...peak,...right,...p(x+w*.39*sz,t+15*sz))
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  const clouds=new T.Mesh(g,new T.MeshBasicMaterial({color:0xfff6df,transparent:true,opacity:.59,side:T.DoubleSide,depthWrite:false,fog:false}))
  clouds.renderOrder=-9;sky.add(clouds)
  return sky
}
function shadow(){
  const c=document.createElement('canvas');c.width=c.height=128
  const ctx=c.getContext('2d'),rad=ctx.createRadialGradient(64,64,12,64,64,64)
  for(const [k,a] of [[0,.78],[.55,.64],[.85,.29],[1,0]])rad.addColorStop(k,'rgba(28,13,26,'+a+')')
  ctx.fillStyle=rad;ctx.fillRect(0,0,128,128)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
  return new T.Mesh(new T.PlaneGeometry(2.7,3.6).rotateX(-PI/2),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}))
}

// One GPU draw for dust clouds, blue exhaust flicker and dirt thrown from the tires.
class Particles {
  constructor(scene){
    const g=new T.BufferGeometry(),n=420
    for(const [key,size] of [['position',3],['tint',4],['scale',1]])
      g.setAttribute(key,new T.BufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage))
    const m=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{height:{value:640}},
      vertexShader:`attribute vec4 tint;attribute float scale;uniform float height;varying vec4 c;
      void main(){
        c=tint;vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(scale*height/max(.1,-p.z),1.,180.);
      }`,
      fragmentShader:`varying vec4 c;
      void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(c.rgb,c.a*(1.-smoothstep(.035,.25,dot(p,p))));}`
    })
    const mesh=new T.Points(g,m);mesh.frustumCulled=false;mesh.renderOrder=2
    scene.add(mesh);this.mesh=mesh;this.n=0;this.pool=Array.from({length:n},()=>({life:0}))
  }
  add(s,kind){
    const smoke=kind===0,blast=kind===2,jet=kind===3
    const angle=s.yaw||0,side=(random()<.5?-1:1)*.59,d=blast?0:1.05
    const v=blast?13:smoke?2:jet?1:5
    Object.assign(this.pool[this.n++%this.pool.length],{
      x:s.x-d*sin(angle)+side*cos(angle),y:s.y+(blast?.3:jet?.6:.17),z:s.z+d*cos(angle)+side*sin(angle),
      dx:v*(random()-.5)-sin(angle)*d*3,dy:(.45+random())*v*.64,dz:v*(random()-.5)+cos(angle)*d*3,
      col:blast?(random()<.6?[1,.29,.03]:[1,.85,.15]):jet?[.46,.91,1]:!smoke?[.36,.2,.15]:s.surface==='mud'?[.49,.33,.25]:[1,.79,.53],
      life:1,time:(smoke?1.12:blast?.77:jet?.19:.42)*(.7+random()*.6),
      gravity:smoke?0:blast?13:10,r:smoke?.56:blast?.51:jet?.19:.084,alpha:smoke?.28:.97
    })
  }
  frame(dt,h){
    const g=this.mesh.geometry,{position,tint,scale}=g.attributes;let i=0
    for(const p of this.pool){
      if(p.life<=0)continue
      p.life-=dt/p.time;p.x+=dt*p.dx;p.y+=dt*p.dy;p.z+=dt*p.dz;p.dy-=p.gravity*dt
      position.setXYZ(i,p.x,p.y,p.z);tint.setXYZW(i,...p.col,max(0,p.life)*p.alpha)
      scale.setX(i++,p.r*(2.5-1.7*p.life))
    }
    position.needsUpdate=tint.needsUpdate=scale.needsUpdate=true
    this.mesh.material.uniforms.height.value=h;g.setDrawRange(0,i)
  }
}
class Tracks {
  constructor(scene){
    const geo=new T.BufferGeometry()
    this.pos=new T.BufferAttribute(new Float32Array(12*640),3).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',this.pos)
    const idx=[]
    for(let i=0;i<this.pos.count;i+=4)idx.push(i,i+1,i+2,i+2,i+1,i+3)
    geo.setIndex(idx);this.head=0
    const obj=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,color:0x5a3622,opacity:.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
    obj.frustumCulled=false;scene.add(obj)
  }
  add(r,s,w){
    if(s.air||s.crash||abs(s.speed)<4){r.prev=null;return}
    const a=r.prev
    if(a&&Math.hypot(s.x-a.x,s.z-a.z)<.48)return
    r.prev={x:s.x,z:s.z,yaw:s.yaw}
    if(!a||Math.hypot(a.x-s.x,a.z-s.z)>5)return
    for(const sign of [-1,1]){
      for(const p of [a,s]){
        for(const b of [-.11,.11]){
          const d=sign*.57+b,x=p.x+cos(p.yaw)*d-sin(p.yaw)*.74,z=p.z+sin(p.yaw)*d+cos(p.yaw)*.74
          this.pos.setXYZ(this.head++,x,w.height(x,z)+.052,z)
        }
      }
      this.head%=this.pos.count
    }
    this.pos.needsUpdate=true
  }
}
export class View{
  constructor(canvas,prefs){
    this.prefs=prefs
    this.renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false})
    this.camera=new T.PerspectiveCamera(59,1,.13,1000)
    this.vec=new T.Vector3()
    this.budget=850000;this.samples=[];this.resize()
    window.addEventListener('resize',()=>this.resize())
    canvas.addEventListener('webglcontextrestored',()=>this.resize())
  }
  resize(){
    const w=innerWidth,h=innerHeight
    this.w=w;this.h=h;this.wide=w>=h||(w>=750&&w/h>=10/11)
    const area=({eco:510000,high:2450000})[this.prefs.quality]||this.budget
    this.scale=min(devicePixelRatio||1,2,Math.sqrt(area/(w*h)))
    this.renderer.setSize(max(1,Math.round(w*this.scale)),max(1,Math.round(h*this.scale)),false)
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
    this.bad=this.good=0
  }
  adapt(ms){
    if(ms<2||ms>325)return
    this.samples.push(ms)
    if(this.samples.length>180)this.samples.shift()
    if(this.prefs.quality!=='auto')return
    const target=this.w<930?38:25
    this.bad=ms>target?this.bad+ms:max(0,this.bad-ms*.75)
    this.good=ms<20?this.good+ms:max(0,this.good-ms*2)
    if(this.bad>1200&&this.budget>340000){
      this.budget=max(340000,Math.floor(min(this.budget,this.w*this.h*devicePixelRatio**2)*.73));this.resize()
    }else if(this.good>5000&&this.budget<1480000&&this.scale<min(devicePixelRatio,2)){
      this.budget=min(1480000,Math.round(this.budget*1.12));this.resize()
    }
  }
  report(){
    const r=this.renderer,c=r.domElement,m=this.samples.slice().sort((a,b)=>a-b),gl=r.getContext()
    const gpu=gl.getExtension('WEBGL_debug_renderer_info')
    return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,buffer:[c.width,c.height],quality:this.prefs.quality,
      gpu:gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):'WebGL 2',calls:r.info.render.calls,triangles:r.info.render.triangles,
      fps:Math.round(m.length*1000/(m.reduce((a,b)=>a+b,0)||1)),p95:Math.round(m[Math.floor(.95*m.length)]||0)}
  }
  load(world) {
    if(this.world===world)return
    if(this.scene)dispose(this.scene)
    this.world=world
    const sc=this.scene=new T.Scene()
    sc.fog=new T.Fog(world.open?0xffdfb6:world.index?0xcddff4:0xffdeb4,45,world.open?530:560)
    this.sky=makeSky(world.index===1)
    const sun=new T.DirectionalLight(0xfff3d6,2);sun.position.set(70,100,40)
    sc.add(this.sky,new T.HemisphereLight(0xffffff,0xffe0c6,1.75),sun)
    this.scenery=world.open?buildYard(sc,world):buildScenery(sc,world)
    this.train=world.open?buildTrain(sc):null
    this.rigs=new Map()
    this.particles=new Particles(sc)
    this.tracks=new Tracks(sc)
    this.mines=[]
    this.shake=0;this.t=0
    this.setRings([])
  }
  setRings(goals){
    if(this.rings)dispose(this.rings)
    this.rings=new T.Group()
    this.scene.add(this.rings)
    if(!goals.length)return
    const shape=new T.TorusGeometry(4.18,.24,6,32)
    const mat=new T.MeshBasicMaterial({color:0x2bfffa})
    const stripe=new T.TorusGeometry(4.6,.105,5,32)
    const white=new T.MeshBasicMaterial({color:0xfffbd8})
    for(const r of goals){
      const mesh=new T.Mesh(shape,mat)
      mesh.add(new T.Mesh(stripe,white))
      mesh.position.set(r.x,r.y,r.z);mesh.rotation.y=-r.yaw
      mesh.userData.goal=r;this.rings.add(mesh)
    }
  }
  reset(){
    this.snap=true;this.split=false;this.menuTime=0
    this.tracks.pos.array.fill(0);this.tracks.pos.needsUpdate=true
    for(const p of this.particles.pool)p.life=0
    for(const rig of this.rigs.values())rig.prev=null
  }
  event(type,s){
    if(type==='launch'||type==='land'||type==='crash'||type==='bump'||type==='mine'){
      this.shake=type==='land'?.085:type==='bump'?.13:.27
      for(let i=0;i<(type==='mine'?58:16);i++)this.particles.add(s,type==='mine'?2:i%2)
    }
  }
  setCamera(x,y,z,tx,ty,tz,fov,u=.5,v=.5){
    const cam=this.camera
    cam.position.set(x,y,z)
    cam.lookAt(tx,ty,tz)
    cam.fov=fov;cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[8]=1-2*u
    cam.projectionMatrix.elements[9]=2*v-1
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.sky.position.copy(cam.position)
    cam.updateMatrixWorld()
  }
  hero(s,dt){
    const wide=this.wide,aspect=this.w/this.h
    const angle=.93+.14*sin(this.t*.26)
    const d=wide?max(4.6,5.55/aspect):max(6.45,3.23/aspect)
    this.setCamera(s.x+sin(angle)*d,s.y+1.28+.14*sin(this.t*.34),s.z-cos(angle)*d,s.x,s.y+.93,s.z,wide?41:50,wide?.701:.51,wide?.535:(this.h<700?.493:.508))
    this.yaw=angle
    this.snap=true
  }
  splitCamera(s,dt){
    // Frame the midpoint. Project both centres into camera space and widen
    // only as far as the narrower screen dimension and separation require.
    const dx=s.ragX-s.x,dy=s.ragY-s.y-.19,dz=s.ragZ-s.z
    const x=s.x+dx*.5,y=s.y+.56+dy*.5,z=s.z+dz*.5
    const side=Math.sign(dx*cos(s.yaw)+dz*sin(s.yaw))||1
    const a=this.yaw=s.yaw-side*.22*min(1,s.crashAge*1.25)
    const ax=sin(a),az=-cos(a)
    const fov=this.wide?60:68,tan=Math.tan(fov*PI/360),asp=this.w/this.h
    const forward=dx*ax+dz*az,lateral=dx*cos(a)+dz*sin(a)
    const pitch=.35+.16*min(1,s.crashAge/2)
    const vertical=dy*cos(pitch)+forward*sin(pitch)
    const depth=forward*cos(pitch)-dy*sin(pitch)
    const target=max(7.6,abs(depth)*.5+max((abs(lateral)*.5+1.35)/(.86*tan*asp),(abs(vertical)*.5+1.37)/(.68*tan)))
    this.pull=this.split?max(target,mix(this.pull,target,1-Math.exp(-dt*4))):target
    const d=this.pull*cos(pitch)
    const cx=x-ax*d,cz=z-az*d
    let cy=y+this.pull*sin(pitch)
    for(let i=1;i<=5;i++){
      const t=i/5
      cy=max(cy,y+(this.world.height(mix(x,cx,t),mix(z,cz,t))+.72-y)/t)
    }
    this.cy=cy;this.fov=fov;this.snap=false;this.split=true;this.shake=0
    this.setCamera(cx,cy,cz,x,y,z,fov,.5,.5)
  }
  follow(s,dt,grid){
    if(s.launched&&s.crash)return this.splitCamera(s,dt)
    if(this.split){this.split=false;this.snap=true}
    const prev=this.yaw, w=this.world,view=this.prefs.cam
    const f=this.snap?1:1-Math.exp(-dt*8.7)
    const a=this.yaw=prev+angle(s.yaw-prev)*f
    const air=s.air>.12,crash=!!s.crash
    const distance=(view===1?9.7:view===2?4.3:6.55)+(this.wide?0:1.65)+min(1,abs(s.speed)/33)*.64
    // Pull back at low speed on narrow screens to show the riders in adjacent lanes.
    const groupOffset=(!this.wide&&grid&&view!==2)?clamp(1-abs(s.speed)/18,0,1)*4.9:0
    const far=distance+groupOffset+(crash?min(4,s.crashAge*6):0)
    const ground=w.height(s.x,s.z),x=s.x-sin(a)*far,z=s.z+cos(a)*far
    const floor=w.height(x,z)
    let h=max(floor+1.5,s.y+groupOffset*.32+(view===1?4.9:view===2?2.1:3.17)+min(2.2,max(0,s.y-ground)*.23)+clamp((floor-ground)*.68,-1.9,2.8))
    for(let i=1;i<5;i++){
      const k=i/5,hy=w.height(mix(s.x,x,k),mix(s.z,z,k))
      h=max(h,s.y+1+(hy+.44-s.y-1)/k)
    }
    this.cy=this.snap?h:max(floor+1.15,mix(this.cy,h,1-Math.exp(-dt*(air?11:16))))
    const v=this.wide?(this.h<490?.63:.665):.576
    const roll=(random()-.5)*this.shake
    this.shake*=Math.exp(-dt*8)
    this.fov=mix(this.fov||57, (this.wide?56:67)+min(6,abs(s.speed)*.15)+(s.boost?5:0),f)
    this.setCamera(x+roll,this.cy+roll,z,s.x,s.y+.86,s.z,this.fov,.5,v)
    this.snap=false
  }
  draw(players,local,mines,next,dt,inMenu=false,seconds=0){
    this.t+=dt
    if(inMenu)this.hero(local,dt);else this.follow(local,dt,players.length>1)
    const w=this.world
    for(const ring of this.rings.children)ring.visible=!ring.userData.goal.found
    this.scenery.update(local.x,local.z,next,this.camera.position)
    if(this.train){
      if(inMenu)this.menuTime+=dt
      this.train.update(local.x,local.z,inMenu?6.2+this.menuTime*.085:seconds)
    }
    for(const [id,r] of this.rigs)if(!players.some(p=>p.id===id&&p.color===r.color)){
      dispose(r.obj.root);if(r.lite)dispose(r.lite.root);dispose(r.sha);if(r.ragShadow)dispose(r.ragShadow);this.rigs.delete(id)
    }
    for(const p of players){
      const s=p.s
      let r=this.rigs.get(p.id)
      if(!r){
        r={obj:makeATV(p.color,p.slot+1),sha:shadow(),color:p.color,prev:null}
        this.rigs.set(p.id,r);this.scene.add(r.obj.root,r.sha)
      }
      const dist=Math.hypot(s.x-local.x,s.z-local.z)
      // Cut away a trailing rival only when it would sit between camera and rider.
      const along=(s.x-local.x)*sin(this.yaw)-(s.z-local.z)*cos(this.yaw)
      const across=(s.x-local.x)*cos(this.yaw)+(s.z-local.z)*sin(this.yaw)
      const visible=s===local||(dist<150&&along>-10&&!(along<-2.4&&abs(across)<1.18))
      const lite=visible&&dist>(r.lite?.root.visible?31:36)&&!s.crash&&!s.trick
      if(lite&&!r.lite){r.lite=makeDistantATV(p.color);this.scene.add(r.lite.root)}
      r.obj.root.visible=visible&&!lite
      if(r.lite)r.lite.root.visible=lite
      r.sha.visible=visible
      if(r.ragShadow)r.ragShadow.visible=false
      if(!visible){r.prev=null;continue}
      if(s.launched&&s.crash){
        if(!r.ragShadow){
          r.ragShadow=shadow()
          r.ragShadow.scale.set(.53,1,.61)
          this.scene.add(r.ragShadow)
        }
        const h=s.ragGround=w.height(s.ragX,s.ragZ)
        r.ragShadow.visible=true
        r.ragShadow.position.set(s.ragX,h+.067,s.ragZ)
        r.ragShadow.material.opacity=clamp(1-(s.ragY-h)*.06,.15,1)
      }
      if(lite)r.lite.update(s)
      else r.obj.update(s,dt)
      const y=s.deck?.height??w.height(s.x,s.z)
      r.sha.position.set(s.x-.1,y+.057,s.z-.07)
      r.sha.rotation.set(Math.atan((w.height(s.x,s.z-1)-w.height(s.x,s.z+1))*.5),0,Math.atan((w.height(s.x+1,s.z)-w.height(s.x-1,s.z))*.5),'ZXY')
      r.sha.rotateY(-s.yaw)
      r.sha.material.opacity=clamp(1-(s.y-y)*.08,.25,1)
      if(!inMenu&&dist<35&&!s.deck){
        this.tracks.add(r,s,w)
        if(!s.air&&!s.crash&&abs(s.speed)>3){
          for(let i=0;i<min(5,Math.floor(dt*abs(s.speed)*2.7+random()));i++)this.particles.add(s,random()<.65?0:1)
        }
        if(s.boost)this.particles.add(s,3)
      }
    }
    while(this.mines.length<mines.length){
      const o=new T.Group()
      const disc=new T.Mesh(new T.CylinderGeometry(.67,.82,.29,10),new T.MeshLambertMaterial({color:0x272530}))
      const ring=new T.Mesh(new T.TorusGeometry(.58,.12,6,16).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xff2414}))
      const lamp=new T.Mesh(new T.OctahedronGeometry(.31),new T.MeshBasicMaterial({color:0xffdc25}))
      ring.position.y=.12;lamp.position.y=.34
      o.add(disc,ring,lamp);this.scene.add(o);this.mines.push(o)
    }
    this.mines.forEach((o,i)=>{
      const m=mines[i];o.visible=!!m
      if(!m)return
      o.position.set(m.x,m.y+.21,m.z);o.children[2].position.y=.53+.13*sin(12*this.t)
    })
    this.particles.frame(dt,this.renderer.domElement.height)
    this.renderer.render(this.scene,this.camera)
  }
  project(s){
    const p=this.vec.set(s.x,s.y+2.6,s.z).project(this.camera)
    if(abs(p.x)>.95||abs(p.y)>.95||abs(p.z)>=1)return null
    return [(1+p.x)*this.w*.5,(1-p.y)*this.h*.5]
  }
}
