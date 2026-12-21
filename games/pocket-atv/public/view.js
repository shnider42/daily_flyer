import * as T from 'three'
import {Wrecks} from './wrecks.js'
import {makeATV,makeDistantATV} from './atv.js'
import {buildScenery} from './scenery.js'
import {buildYard} from './yard-scene.js'
import {buildTrain} from './train.js'
import {railDistance,trainAt,deckHeight,wedge} from './rail.js'

const {cos,sin,abs,min,max,PI,random}=Math
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(n,a,b)=>max(a,min(n,b))
const angle=n=>Math.atan2(sin(n),cos(n))
// Pad cells by the longest possible chase arm. A turn then needs only one
// lookup, even in the forest or between the towers.
function buildCameraGrid(w){
  const cells=new Map()
  for(const o of w.obstacles){
    const r=o.r+28
    for(let i=Math.floor((o.x-r)/32);i<=Math.floor((o.x+r)/32);i++)
      for(let j=Math.floor((o.z-r)/32);j<=Math.floor((o.z+r)/32);j++){
        const key=i+128*j
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(o)
      }
  }
  return cells
}
function cameraClearance(w,cells,s,dx,dz,length,seconds){
  const near=cells.get(Math.floor(s.x/32)+128*Math.floor(s.z/32))
  if(near)for(const o of near){
    const x=o.x-s.x,z=o.z-s.z,r=o.r+.35
    const along=x*dx+z*dz,side=x*dz-z*dx
    if(along<=0||along-r>=length||abs(side)>=r)continue
    const hit=along-Math.sqrt(r*r-side*side)
    if(hit<length&&s.y+.6<w.height(o.x,o.z)+o.h)length=max(.25,hit)
  }
  // Clip the ray to oriented car bodies, allowing a rider on a roof to
  // look along the whole train. Cars only need testing beside the railway.
  if(w.open&&s.y<4.6&&abs(railDistance(s.x,s.z))<length+3){
    for(const car of trainAt(seconds)){
      if(s.y+.5>car.height+(car.height===wedge.base?wedge.rise:0))continue
      const x=car.x-s.x,z=car.z-s.z
      if(x*x+z*z>(length+10)**2)continue
      const sn=sin(car.yaw),cs=cos(car.yaw)
      const u=x*cs+z*sn,v=x*sn-z*cs
      const du=dx*cs+dz*sn||1e-8,dv=dx*sn-dz*cs||1e-8
      const l=(u-1.95)/du,r=(u+1.95)/du,b=(v-8.6)/dv,f=(v+8.6)/dv
      const entry=max(min(l,r),min(b,f)),exit=min(length,max(l,r),max(b,f))
      if(entry>=exit||exit<=0)continue
      if(car.height===wedge.base){
        // Test the raised part separately so a low loader can be crossed
        // without the camera jumping up to the height of a boxcar.
        const front=(v+wedge.start)/dv
        const highEntry=dv>0?max(entry,front):entry
        const highExit=dv>0?exit:min(exit,front)
        if(highEntry>0&&highEntry<highExit&&s.y+.5<wedge.base+wedge.rise)length=highEntry
      }
      if(entry>0&&s.y+.5<car.height)length=entry
    }
  }
  return length
}
function dispose(group) {
  const assets=new Set()
  group.traverse(o=>{
    if(o.isInstancedMesh)o.dispose()
    if(o.geometry)assets.add(o.geometry)
    if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){
      assets.add(m)
      if(m.uniforms?.map?.value?.isTexture)assets.add(m.uniforms.map.value)
      for(const tex of Object.values(m))if(tex?.isTexture)assets.add(tex)
    }
  })
  for(const asset of assets)asset.dispose()
  group.removeFromParent()
}
// The sky shader writes display values directly. Fog and the lighting rig
// use the same horizon colour via Three's sRGB conversion.
const climates={
  3:{fog:0x493d68,sky:0x242254,zenith:0x070e25,sun:0xa5e7ff,ground:0xda6fb5,ambient:0xc2eaff,
    light:1.85,fill:1.49,cloudBase:0x433b6e,cloudTop:0x7771a0,opacity:.29},
  4:{fog:0xb6ebef,sky:0x30bddf,zenith:0x064795,sun:0xffebba,ground:0xffcf90,ambient:0xe4fffc,
    light:2.45,fill:1.69,cloudBase:0xb8dfef,cloudTop:0xfffcf0,opacity:.88},
  5:{fog:0xd7e3f8,sky:0xaebed8,zenith:0x6d86ac,sun:0xf7f8ff,ground:0xa3c9eb,ambient:0xebf8ff,
    light:1.65,fill:1.84,cloudBase:0x97abc6,cloudTop:0xf9fdff,opacity:.77}
}
function makeSky(world) {
  const alpine=world.index===1,climate=climates[world.index]
  const display=k=>new T.Vector3((k>>16)/255,(k>>8&255)/255,(k&255)/255)
  const mat=new T.ShaderMaterial({
    uniforms:{
      haze:{value:climate?display(climate.fog):alpine?new T.Vector3(.804,.875,.957):new T.Vector3(1,.871,.706)},
      sky:{value:climate?display(climate.sky):alpine?new T.Vector3(.27,.69,.94):world.open?new T.Vector3(.35,.69,.84):new T.Vector3(.18,.71,.91)},
      zenith:{value:climate?display(climate.zenith):new T.Vector3(.045,.245,.57)},
      radiance:{value:world.index===3?new T.Vector3(.055,.076,.16):world.index===5?new T.Vector3(.14,.14,.13):new T.Vector3(.44,.29,.08)},
      sunDir:{value:new T.Vector3(-.49,world.index===3?.42:world.open?.215:.265,.79).normalize()}
    },
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir; void main(){ dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;
    uniform vec3 haze,sky,zenith,radiance,sunDir;
    void main(){
      vec3 d=normalize(dir);
      float h=max(0.,d.y);
      float sun=distance(d,sunDir);
      vec3 c=mix(haze,sky,smoothstep(.045,.29,h));
      c=mix(c,zenith,smoothstep(.25,.72,h));
      float glow=max(0.,1.-sun*1.32);
      c+=radiance*glow*glow+vec3(.14,.13,.12)*max(0.,1.-sun*6.);
      c=mix(c,vec3(1.,1.,.88),1.-smoothstep(.045,.048,sun));
      gl_FragColor=vec4(c,1.);
    }`
  })
  const sky=new T.Mesh(new T.SphereGeometry(830,32,16),mat)
  // Draw sky after opaque terrain. Occluded pixels can skip the sky shader.
  sky.renderOrder=10
  const pts=[],colors=[]
  const cool=new T.Color(climate?climate.cloudBase:alpine?0xb0daef:0xf4c099)
  const warm=new T.Color(climate?climate.cloudTop:alpine?0xfbffff:0xfff5df)
  function face(a,b,c,ca,cb,cc){
    pts.push(...a,...b,...c)
    for(const k of [ca,cb,cc])colors.push(k.r,k.g,k.b)
  }
  // Layer tapering wind streaks and broad, sunlit tops in a single mesh.
  for(let j=0;j<35;j++){
    const a=j*2.39996,b=(j*31%17)/17,y=121+290*b,w=58+110*(j%7)/7
    const p=(x,h)=>[sin(a)*590+cos(a)*x*w,y+h*w,cos(a)*590-sin(a)*x*w]
    const high=j%3===0?.15:.35
    const ridge=[[-1,0],[-.58,.22],[-.37,.21],[-.16,.74],[.10,1],[.34,.57],[.66,.46],[1.04,0]]
    for(let i=1;i<ridge.length;i++){
      const [x,h]=ridge[i-1],[u,v]=ridge[i]
      const low=p(x,-.06*(1-abs(x))),next=p(u,-.06*(1-abs(u)))
      const l=p(x,high*h),r=p(u,high*v)
      face(low,l,r,cool,warm,warm)
      face(low,r,next,cool,warm,cool)
    }
    face(p(.42,-.076),p(.69,-.03),p(1.43,-.069),warm,warm,warm)
    face(p(-1.35,-.034),p(-.84,.035),p(-.47,-.03),warm,warm,cool)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const clouds=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:climate?.opacity??.78,side:T.DoubleSide,depthWrite:false,fog:false,forceSinglePass:true}))
  clouds.renderOrder=-9;sky.add(clouds)
  if(world.index===3){
    const stars=[]
    for(let i=0;i<610;i++){
      const a=i*2.4,y=.11+random()*.86,d=Math.sqrt(1-y*y)
      stars.push(540*d*sin(a),540*y,540*d*cos(a))
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(stars,3))
    const dots=new T.Points(geom,new T.PointsMaterial({size:1.2,sizeAttenuation:false,
      color:0xd1eaff,fog:false,transparent:true,opacity:.62,depthWrite:false}))
    dots.renderOrder=-10
    sky.add(dots)
  }
  return sky
}
// A camera-sized volume tiled in world space, with the motion on the GPU.
// Fade at the seam and around the near plane to avoid flashes at speed.
function flurries(sky){
  const g=new T.BufferGeometry(),points=new Float32Array(3*1120)
  for(let i=0;i<points.length;i++)points[i]=random()*32
  g.setAttribute('position',new T.BufferAttribute(points,3))
  const time={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`uniform float time; varying float opacity;
      void main(){
        vec3 p=position+time*vec3(-1.05,-1.5-position.y*.028,.4);
        p.x+=sin(position.z+time)*.36;
        p=mod(p-cameraPosition+16.,32.)-16.;
        float d=length(p);
        opacity=smoothstep(.95,3.35,d)*(1.-smoothstep(9.,16.,d))*.81;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((15.+position.x*.32)/max(1.,d),1.,5.);
      }`,
    fragmentShader:`varying float opacity;
      void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(.98,1.,1.,opacity*(1.-smoothstep(.015,.25,dot(p,p))));}`
  })
  const flakes=new T.Points(g,material)
  flakes.frustumCulled=false;flakes.renderOrder=5
  sky.add(flakes)
  return time
}
function shadow(contact=true){
  const c=document.createElement('canvas');c.width=c.height=128
  const ctx=c.getContext('2d'),rad=ctx.createRadialGradient(64,64,12,64,64,64)
  for(const [k,a] of [[0,.78],[.55,.64],[.85,.29],[1,0]])rad.addColorStop(k,'rgba(28,13,26,'+a+')')
  ctx.fillStyle=rad;ctx.fillRect(0,0,128,128)
  if(contact){
    // Darken just the four wheel footprints inside the broader body shadow.
    for(const x of [37,91])for(const z of [40,88]){
      const patch=ctx.createRadialGradient(x,z,4,x,z,17)
      patch.addColorStop(0,'rgba(18,8,19,.87)');patch.addColorStop(1,'rgba(14,10,11,0)')
      ctx.fillStyle=patch;ctx.fillRect(x-17,z-17,34,34)
    }
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
  return new T.Mesh(new T.PlaneGeometry(2.7,3.6).rotateX(-PI/2),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}))
}

// Per-surface roost colors in display space. Close riders share a bounded
// point pool so filling a room doesn't add any particle draw calls.
const debris={
  snow:[[.92,.97,1],[.79,.86,.95],.76,.46],
  sand:[[1,.86,.62],[.75,.41,.19],.75,.35],
  dirt:[[.98,.74,.49],[.47,.24,.14],.57,.29],
  grass:[[.82,.81,.45],[.32,.41,.13],.46,.21],
  mud:[[.57,.38,.24],[.26,.15,.12],.39,.34]
}
const flame=[1,.29,.03],spark=[1,.85,.15],blue=[.46,.91,1]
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
  add(s,kind,impact=false,surface=s.surface){
    const smoke=kind===0,blast=kind===2,jet=kind===3
    const angle=s.yaw||0,ax=sin(angle),az=-cos(angle)
    const side=(random()<.5?-1:1)*.57,d=blast?0:jet?1.05:impact?(random()<.5?-.64:.64):.86
    const loose=debris[surface]||debris.dirt
    const drive=s.speed<0?-1:1
    const skid=clamp((s.slip||0)*.31,-4,4)
    const v=blast?13:smoke?1.7:jet?1:5
    const spread=side*(impact?7:smoke?.94:2.6)-skid
    const spray=drive*(jet?4:smoke?1.8:2+random()*4)
    const back=blast?0:impact?d*4:spray
    const p=this.pool[this.n++%this.pool.length]
    p.x=s.x-d*ax-side*az;p.y=s.y+(blast?.3:jet?.6:.17);p.z=s.z-d*az+side*ax
    p.dx=v*(random()-.5)-ax*back-az*spread
    p.dy=(.45+random())*v*.64
    p.dz=v*(random()-.5)-az*back+ax*spread
    p.col=blast?(random()<.6?flame:spark):jet?blue:loose[smoke?0:1]
    p.life=1;p.time=(smoke?1.04:blast?.77:jet?.19:.49)*(.7+random()*.6)
    p.gravity=smoke?0:blast?13:15
    p.r=smoke?loose[2]*(impact?1.36:1):blast?.51:jet?.19:surface==='mud'?.147:.088
    p.alpha=smoke?loose[3]:.97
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
    this.uv=new T.BufferAttribute(new Float32Array(8*640),2).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',this.pos)
    geo.setAttribute('uv',this.uv)
    const idx=[]
    for(let i=0;i<this.pos.count;i+=4)idx.push(i,i+1,i+2,i+2,i+1,i+3)
    geo.setIndex(idx);this.head=0
    // One repeating tread. Advance by travelled distance so spacing stays
    // consistent through frame-rate changes and each vehicle draws its own run.
    const el=document.createElement('canvas');el.width=el.height=64
    const c=el.getContext('2d')
    c.fillStyle='#fff5';c.fillRect(2,0,60,64)
    c.strokeStyle='#ffffffe0';c.lineWidth=14
    for(const y of [-8,24,56]){
      c.beginPath();c.moveTo(0,y+14);c.lineTo(32,y);c.lineTo(64,y+14);c.stroke()
    }
    const map=new T.CanvasTexture(el);map.wrapT=T.RepeatWrapping
    const obj=new T.Mesh(geo,new T.MeshBasicMaterial({map,side:T.DoubleSide,forceSinglePass:true,
      transparent:true,color:0x522e1e,opacity:.56,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
    obj.frustumCulled=false;scene.add(obj)
  }
  add(r,s,w){
    if(s.air||s.crash||abs(s.speed)<4){r.prev=null;return}
    const a=r.prev
    const length=a?Math.hypot(s.x-a.x,s.z-a.z):0
    if(a&&length<.48)return
    const start=a?a.tread%1:0,end=start+length/.42
    r.prev={x:s.x,z:s.z,yaw:s.yaw,tread:end}
    if(!a||length>5)return
    for(const sign of [-1,1]){
      for(const p of [a,s]){
        for(const b of [-.152,.152]){
          const d=sign*.57+b,x=p.x+cos(p.yaw)*d-sin(p.yaw)*.74,z=p.z+sin(p.yaw)*d+cos(p.yaw)*.74
          this.uv.setXY(this.head,b<0?0:1,p===a?start:end)
          this.pos.setXYZ(this.head++,x,w.height(x,z)+.052,z)
        }
      }
      this.head%=this.pos.count
    }
    this.pos.needsUpdate=this.uv.needsUpdate=true
  }
}
// World position belongs to the quad. During a crash the rider can land
// well away from the vehicle, then choose when to get up.
function subject(s){
  if(s.foot)return s.foot
  if(s.down&&s.ragX!=null)return {x:s.ragX,y:s.ragY,z:s.ragZ,yaw:s.hitYaw??s.yaw,speed:0,air:0,down:true}
  return s
}
function inView(p,focus,ax,az){
  const x=p.x-focus.x,z=p.z-focus.z
  const along=x*ax-z*az
  return x*x+z*z<22500&&along>-10&&!(along< -2.4&&abs(x*az+z*ax)<1.18)
}
export class View{
  constructor(canvas,prefs){
    this.prefs=prefs
    this.renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false})
    this.camera=new T.PerspectiveCamera(59,1,.13,1000)
    this.vec=new T.Vector3()
    this.target=new T.Vector3()
    this.panFrom=new T.Vector3()
    this.aimFrom=new T.Vector3()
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
    if(ms<2||ms>700)return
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
    this.cameraCells=buildCameraGrid(world)
    const sc=this.scene=new T.Scene()
    const climate=climates[world.index]
    sc.fog=new T.Fog(climate?climate.fog:world.open?0xffdfb6:world.index?0xcddff4:0xffdeb4,45,world.open?530:560)
    this.sky=makeSky(world)
    this.snow=world.index===5?flurries(this.sky):null
    const sun=new T.DirectionalLight(climate?climate.sun:world.index===1?0xfff7e2:0xffefcc,climate?.light??2.4);sun.position.set(70,100,40)
    sc.add(this.sky,new T.HemisphereLight(climate?.ambient??0xe9f5ff,climate?climate.ground:world.index===1?0x96ac9b:0xf1b58c,climate?.fill??1.68),sun)
    this.scenery=world.open?buildYard(sc,world):buildScenery(sc,world)
    this.train=world.open?buildTrain(sc):null
    this.rigs=new Map()
    this.wrecks=null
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
    this.viewMode=null;this.transition=0
    this.tracks.pos.array.fill(0);this.tracks.pos.needsUpdate=true
    for(const p of this.particles.pool)p.life=0
    this.wrecks?.reset()
    for(const rig of this.rigs.values()){rig.prev=null;rig.burst=false;rig.fumes=0}
  }
  event(type,s){
    if(type==='damage'||type==='bail'||type==='explode'){
      const distance=s.foot?Math.hypot(s.foot.x-s.x,s.foot.z-s.z):0
      const impulse=type==='explode'?.48:type==='damage'?.17:.06
      this.shake=max(this.shake,impulse*max(0,1-distance/32))
      if(type==='damage')for(let i=0;i<6;i++)this.particles.add(s,2,true)
      return
    }
    if(type==='launch'||type==='land'||type==='crash'||type==='bump'||type==='mine'){
      this.shake=type==='land'?.085:type==='bump'?.13:.27
      const count=type==='mine'?58:type==='land'?25:16
      for(let i=0;i<count;i++)this.particles.add(s,type==='mine'?2:i%2,true)
    }
  }
  setCamera(x,y,z,tx,ty,tz,fov,u=.5,v=.5){
    const cam=this.camera
    this.target.set(tx,ty,tz)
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
  follow(quad,dt,grid,look,seconds=0){
    const w=this.world,view=this.prefs.cam,s=subject(quad),onFoot=s!==quad
    const down=!!s.down,activity=down?'down':onFoot?'run':'ride'
    if(this.viewMode!==view){
      this.viewMode=view
      this.zoomOffset=this.dollyOffset=0
    }
    if(s.crash&&s.launched)return this.splitCamera(s,dt)
    // A short moving handoff keeps a bail or remount legible. The target
    // keeps its own momentum so the handoff never drags behind a fast jump.
    if(this.snap)this.transition=0
    else if(this.activity!==activity||this.split){
      this.transition=1
      this.panFrom.copy(this.camera.position).sub(this.target)
      this.aimFrom.copy(this.target).sub(this.vec.set(s.x,s.y+.86,s.z))
      if(this.aimFrom.length()>9)this.transition=0
    }
    this.activity=activity
    if(this.split){
      this.split=false;this.heading=this.yaw;this.orbit=this.lift=this.thrill=this.blocked=0
    }
    // Optical zoom and moving the camera are independent, latched controls.
    this.zoomOffset=clamp(this.zoomOffset+clamp(look?.zoom||0,-1,1)*dt*24,-19,16)
    this.dollyOffset=clamp(this.dollyOffset+clamp(look?.dolly||0,-1,1)*dt*.65,-.42,.62)
    const f=this.snap?1:1-Math.exp(-dt*8.7)
    // Keep steering follow independent of the orbit. At the rear, wrap through
    // the angle seam so a tiny lateral wobble never spins the camera around.
    const xLook=look?.rear?0:clamp(look?.x||0,-1,1),yLook=look?.rear?1:clamp(look?.y||0,-1,1)
    if(this.snap){this.heading=s.yaw;this.orbit=this.lift=this.thrill=0}
    const rear=max(0,yLook),weight=min(1,Math.hypot(xLook,rear*1.55)*1.09)
    const side=rear&&abs(xLook)<.07?(this.orbit<0?-0:0):xLook
    const air=s.air>.12,crash=!!s.crash,ground=w.height(s.x,s.z)
    // Follow the flight path through a spin. Choose a shoulder once, then
    // sweep past the side of the quad and ease out as the landing approaches.
    const stunt=!onFoot&&look?.thrill&&air&&!crash&&!weight&&yLook>=0
    if(stunt&&this.thrill<.01)this.shoulder=Math.sign(s.crossUp||s.steer||this.orbit)||1
    const blend=stunt?(s.vy<0?clamp((s.y-ground)/max(2,-s.vy*.32),0,1):1):0
    this.thrill=mix(this.thrill,blend,1-Math.exp(-dt*(stunt?7:12)))
    if(!stunt&&this.thrill<.001)this.thrill=0
    const flight=this.thrill&&s.vx*s.vx+s.vz*s.vz>9?Math.atan2(s.vx,-s.vz):s.yaw
    const aim=weight?Math.atan2(side,-rear)*weight:stunt?this.shoulder*(.96+min(.92,s.air*.52))*blend:0
    this.heading+=angle(s.yaw+angle(flight-s.yaw)*this.thrill-this.heading)*f
    const rate=1-Math.exp(-dt*(stunt?6:weight?11:13))
    this.orbit=angle(this.orbit+angle(aim-this.orbit)*rate)
    this.lift=mix(this.lift,max(0,-yLook),rate)
    const a=this.yaw=this.heading+this.orbit
    const base=onFoot?(view===1?7.1:view===2?3.05:4.9):(view===1?9.7:view===2?4.3:6.55)
    const distance=base+(this.wide?0:onFoot?.92:1.65)+min(1,abs(s.speed)/33)*.64
    // Pull back at low speed on narrow screens to show the riders in adjacent lanes.
    const groupOffset=(!onFoot&&!this.wide&&grid&&view!==2)?clamp(1-abs(s.speed)/18,0,1)*4.9:0
    const fov=(this.wide?56:67)+min(6,abs(s.speed)*.15)+(s.boost?5:0)+this.zoomOffset
    this.fov=mix(this.fov||57,mix(fov,this.wide?48:58,this.thrill),f)
    // Keep the entire bike inside the tighter viewport dimension at maximum
    // zoom. If a wall shortens the arm, the missing distance becomes lift.
    const half=this.fov*PI/360
    const fit=max((onFoot?1.45:1.76)/sin(half),(onFoot?.93:1.48)/(this.camera.aspect*Math.tan(half)))
    const desired=max(fit*.86,mix(distance*(1+this.dollyOffset)+groupOffset+(crash?min(4,s.crashAge*6):0),this.wide?5.3:7.6,this.thrill))
    const dx=-sin(a),dz=cos(a)
    const clear=cameraClearance(w,this.cameraCells,s,dx,dz,desired,seconds)
    // Retract immediately at walls, ease back to the chosen distance after.
    this.blocked=this.snap?desired-clear:max(desired-clear,this.blocked*Math.exp(-dt*9))
    const far=max(.25,desired-this.blocked)
    const x=s.x+dx*far,z=s.z+dz*far
    const floor=w.height(x,z)
    const elevation=onFoot?(view===1?4.1:view===2?1.88:2.56):(view===1?4.9:view===2?2.1:3.17)
    const chase=this.lift*far*.38+groupOffset*.32+elevation+min(2.2,max(0,s.y-ground)*.23)+clamp((floor-ground)*.68,-1.9,2.8)
    const h=max(floor+1.5,s.y+mix(chase,1.75+min(1.5,s.air*.75),this.thrill))
    let low=max(floor+1.15,s.y+.86+Math.sqrt(max(0,fit*fit-far*far)))
    for(let i=1;i<5;i++){
      const k=i/5,hy=w.height(mix(s.x,x,k),mix(s.z,z,k))
      low=max(low,s.y+.86+(hy+.32-s.y-.86)/k)
    }
    this.cy=max(low,this.snap?h:mix(this.cy,h,1-Math.exp(-dt*(air?11:16))))
    const close=clamp((1.18-far/fit)*3.4,0,1)
    const v=mix(this.wide?(this.h<490?.63:.665):.576,.504,max(this.thrill,close,down?.82:0))
    const roll=(random()-.5)*this.shake
    this.shake*=Math.exp(-dt*8)
    if(this.transition>0){
      this.transition=max(0,this.transition-dt*3)
      const k=this.transition*this.transition*(3-2*this.transition)
      const tx=s.x+this.aimFrom.x*k,ty=s.y+.86+this.aimFrom.y*k,tz=s.z+this.aimFrom.z*k
      const cx=mix(x,tx+this.panFrom.x,k),cz=mix(z,tz+this.panFrom.z,k)
      const cy=max(w.height(cx,cz)+1.2,mix(this.cy,ty+this.panFrom.y,k))
      this.setCamera(cx+roll,cy+roll,cz,tx,ty,tz,this.fov,.5,v)
    }else this.setCamera(x+roll,this.cy+roll,z,s.x,s.y+.86,s.z,this.fov,.5,v)
    this.snap=false
  }
  draw(players,local,mines,next,dt,inMenu=false,seconds=0,look=null){
    this.t+=dt
    if(this.snow)this.snow.value=this.t
    if(inMenu)this.hero(local,dt);else this.follow(local,dt,players.length>1,look,seconds)
    const w=this.world,focus=subject(local),ax=sin(this.yaw),az=cos(this.yaw)
    for(const ring of this.rings.children)ring.visible=!ring.userData.goal.found
    this.scenery.update(focus.x,focus.z,next,this.camera.position)
    if(this.train){
      if(inMenu)this.menuTime+=dt
      this.train.update(focus.x,focus.z,inMenu?6.2+this.menuTime*.085:seconds)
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
      const dist=Math.hypot(s.x-focus.x,s.z-focus.z)
      if(!inMenu&&(s.hp<=60||s.fire>0||s.boom>0||r.burst)){
        if(!this.wrecks)this.wrecks=new Wrecks(this.scene)
        this.wrecks.update(s,r,dist,dt,w)
      }
      // A player and their quad can be at opposite ends of the map.
      // Cull them independently, even when the runner is the local player.
      const separate=!!s.foot||!!s.down
      const bike=s===local?(!separate||dist<150):inView(s,focus,ax,az)
      const body=separate?(s===local||inView(subject(s),focus,ax,az)):bike
      const visible=bike||body
      const lite=visible&&!separate&&dist>(r.lite?.root.visible?31:36)&&!s.crash&&!s.trick&&!(s.hp<=35)
      if(lite&&!r.lite){r.lite=makeDistantATV(p.color);this.scene.add(r.lite.root)}
      r.obj.root.visible=visible&&!lite
      if(r.lite)r.lite.root.visible=lite
      r.sha.visible=bike
      r.obj.person.visible=body
      r.obj.quad.visible=bike
      if(r.ragShadow)r.ragShadow.visible=false
      if(!visible){r.prev=null;continue}
      if(body&&(s.foot||s.crash&&s.ragX!=null)){
        if(!r.ragShadow){
          r.ragShadow=shadow(false)
          this.scene.add(r.ragShadow)
        }
        const f=s.foot,x=f?.x??s.ragX,y=f?.y??s.ragY,z=f?.z??s.ragZ
        const ground=f?.deck?(x,z)=>deckHeight(f.deck,x,z):w.height,h=ground(x,z)
        const slopeX=ground(x+.5,z)-ground(x-.5,z),slopeZ=ground(x,z+.5)-ground(x,z-.5)
        if(f){
          f.ground=h
          f.grade=slopeX*sin(f.yaw)-slopeZ*cos(f.yaw)
          f.bank=-slopeX*cos(f.yaw)-slopeZ*sin(f.yaw)
        }else s.ragGround=h
        const upright=f&&!f.down&&!f.tumble&&!f.dive
        r.ragShadow.scale.set(upright?.37:.54,1,upright?.31:.6)
        r.ragShadow.visible=true
        r.ragShadow.position.set(x,h+.061,z)
        r.ragShadow.rotation.set(-Math.atan(slopeZ),0,Math.atan(slopeX),'ZXY')
        r.ragShadow.rotateY(-(f?.yaw??s.hitYaw))
        r.ragShadow.material.opacity=clamp(1-(y-h)*.16,.14,1)
      }
      if(lite)r.lite.update(s)
      else r.obj.update(s,dt)
      if(!bike){r.prev=null;continue}
      const surfaceHeight=s.deck?(x,z)=>deckHeight(s.deck,x,z):w.height
      const y=surfaceHeight(s.x,s.z)
      r.sha.position.set(s.x-.042,y+.043,s.z-.027)
      r.sha.rotation.set(Math.atan((surfaceHeight(s.x,s.z-1)-surfaceHeight(s.x,s.z+1))*.5),0,Math.atan((surfaceHeight(s.x+1,s.z)-surfaceHeight(s.x-1,s.z))*.5),'ZXY')
      r.sha.rotateY(-s.yaw)
      r.sha.material.opacity=clamp(1-(s.y-y)*.08,.25,1)
      if(!inMenu&&dist<35&&!s.deck){
        this.tracks.add(r,s,w)
        if(!s.air&&!s.crash&&abs(s.speed)>3){
          const surface=s.surface||w.surface(s.x,s.z)
          const spray=w.index===5&&surface==='grass'?'snow':surface
          const rate=s.drifting?4.2:2.5
          const count=min(5,Math.floor(dt*abs(s.speed)*rate+random()))
          for(let i=0;i<count;i++)this.particles.add(s,random()<(surface==='mud'?.24:.63)?0:1,false,spray)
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
    this.wrecks?.frame(dt,w)
    this.particles.frame(dt,this.renderer.domElement.height)
    this.renderer.render(this.scene,this.camera)
  }
  project(state,bike=false){
    const s=bike?state:subject(state)
    const p=this.vec.set(s.x,s.y+(bike?1.6:s.down?1:2.6),s.z).project(this.camera)
    if(abs(p.x)>.95||abs(p.y)>.95||abs(p.z)>=1)return null
    return [(1+p.x)*this.w*.5,(1-p.y)*this.h*.5]
  }
}
