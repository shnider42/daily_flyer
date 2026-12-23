// Clear air, suspended dust, maritime sunset. Colours are artist-picked in display space.
import * as T from 'three'

const palettes = [
  {fog:0xc1e1ed, high:0x082d6a, mid:0x1566b1, sun:0xfff9dc, dark:0x668bb1, lit:0xfffef5, ray:[.25,.125,-1]},
  {fog:0xf1cfaa, high:0x10395b, mid:0x408d9c, sun:0xffcf83, dark:0x967675, lit:0xffead0, ray:[.235,.095,-1]},
  {fog:0xe8b1ad, high:0x201d52, mid:0x6567ac, sun:0xff9057, dark:0x67568b, lit:0xffbf93, ray:[.205,.052,-1]}
]
const sat = v=>Math.max(0,Math.min(1,v))
function rng(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Two periodic noise fields with different spatial frequencies. Cache the bytes
// across course changes. No per-frame synthesis or 3D ray march on the phone.
let cached
function fields() {
  if(cached) return cached
  const rand=rng(26167), side=256, seed=Float32Array.from({length:65536},rand)
  const noise=new Uint8Array(side*side*4)
  function sample(x,y,p) {
    const u=x|0,v=y|0
    const xx=(u+1)%p,yy=(v+1)%p
    let a=x-u,b=y-v
    a=a*a*(3-2*a); b=b*b*(3-2*b)
    return (seed[256*v+u]*(1-a)+seed[256*v+xx]*a)*(1-b)+
           (seed[256*yy+u]*(1-a)+seed[256*yy+xx]*a)*b
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    let n=0,m=0
    for(let i=0,s=4,a=.42;i<7;i++,s*=2,a*=.65){
      const h=sample(x*s/side,y*s/side,s)
      n+=h*a
      if(i>1)m+=h*a*2.5
    }
    let j=(y*side+x)*4
    noise[j]=sat(n-.065)*255;noise[j+1]=sat(m-.055)*255
    noise[j+2]=255*seed[(y<<8)+x];noise[j+3]=255
  }

  // Four different cloud towers. Warp a cluster of lobes into a height
  // field, then sample slopes and occlusion at two scales for self-shadow.
  const atlas=new Uint8Array(512*512*4)
  for(let k=0;k<4;k++){
    const lobes=[]
    for(let j=0;j<17;j++){
      const x=(j-8)*.097
      const w=(1-Math.abs(x))
      const r=(.09+rand()*.18)*(.47+.8*w)
      const y=.26-(.05+rand()*.52)*w
      lobes.push([x,y,r,r*(.77+rand()*1.03)])
    }
    lobes.push([0,.24,.78,.23])
    const shape=new Float32Array(256*256)
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const n=(((y+41*k)&255)*256+((x+29*k)&255))*4
      const m=(((x+58*k)&255)*256+((y+63*k)&255))*4
      const u=(x-128)/128+(noise[n+1]-127)*.0016
      const v=(y-128)/125+(noise[m+1]-127)*.0017
      let z=-1
      for(let j=0;j<lobes.length;j++){
        const l=lobes[j], dx=(u-l[0])/l[2], dy=(v-l[1])/l[3]
        z=Math.max(z,(1-dx*dx-dy*dy)*l[2])
      }
      shape[(y<<8)+x]=z+(noise[n+1]-125)*.0012+(noise[m]-120)*.00095
    }
    for(let y=9;y<247;y++)for(let x=9;x<247;x++){
      const j=y*256+x, h=shape[j]
      const i=((y+(k>>1)*256)*512+x+(k&1)*256)*4
      const edge=sat(Math.min(x-9,247-x,y-9,247-y)/19)
      const shadow=(h-shape[j-2043])*.86+(h-shape[j-510])*.66
      const light=sat(.25+h*.88+(.66-y/256)*.89+shadow)
      const alpha=sat((h+.068)*5.0)*edge
      atlas[i]=255*light
      atlas[i+1]=255*sat((.17-h)*6)*sat(1.3-y/142)
      atlas[i+2]=255*sat(.3+h)
      atlas[i+3]=255*alpha*alpha*(3-2*alpha)
    }
  }
  return cached={noise,atlas}
}
function map(bytes,w,repeat){
  const m=new T.DataTexture(bytes,w,w,T.RGBAFormat)
  m.minFilter=T.LinearMipmapLinearFilter;m.magFilter=T.LinearFilter
  m.generateMipmaps=true
  if(repeat)m.wrapS=m.wrapT=T.RepeatWrapping
  m.needsUpdate=true
  return m
}

const domeVert=`
varying vec3 dir;
void main(){
  dir=position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
  gl_Position=clip.xyww;
}`
const domeFrag=`
varying vec3 dir;
uniform sampler2D turb;
uniform vec3 horizon,highSky,midSky,sunlight,sunDir,lit;
uniform float time,dusk;
void main(){
  vec3 v=normalize(dir);
  float alt=max(v.y,0.);
  float a=length(v-sunDir);
  float air=exp(-6.0*alt);
  vec3 col=mix(midSky,highSky,smoothstep(.05,.92,alt));
  col=mix(col,horizon,air);
  float glare=exp(-a*4.0);
  col=mix(col,sunlight,.35*glare+.44*dusk*air);
  // Project windblown ice crystals on the ceiling, not onto the screen.
  vec2 uv=v.xz/(alt+.055);
  vec2 st=uv*vec2(.034,.104)+vec2(time*.00097,.48);
  vec2 lo=texture2D(turb,st).rg;
  vec2 hi=texture2D(turb,st*2.25+lo.x*.08).rg;
  float fibrils=smoothstep(.48,.88,lo.x*.56+hi.x*.26+hi.y*.18);
  float wisps=smoothstep(.57,.9,lo.y*.65+hi.x*.35);
  float cloud=(fibrils*.59+wisps*.32)*smoothstep(.035,.17,alt);
  col=mix(col,mix(lit,sunlight,dusk*.3),cloud);
  // Sun disk, warm aureole and a faint horizontal optical streak.
  col+=sunlight*vec3(1.,.89,.66)*(.13*glare+.38*exp(-a*15.)+.47*exp(-a*52.));
  col+=sunlight*.10*exp(-abs(v.y-sunDir.y)*255.-a*5.);
  col=mix(col,vec3(1.,1.,.96),1.-smoothstep(.013,.016,a));
  gl_FragColor=vec4(col,1.);
}`
const cloudVert=`
attribute vec3 anchor;
attribute vec4 layoutData;
varying vec2 tc;
varying vec2 air;
uniform float time;
void main(){
  vec3 center=anchor;
  center.x+=sin(time*.029+center.z*.003)*21.;
  vec4 p=viewMatrix*vec4(center,1.);
  float d=length(p.xyz);
  float w=layoutData.x;
  float fade=smoothstep(w*.6,w*1.85,d)*(1.-smoothstep(6000.,10100.,d));
  if(fade<.002){ gl_Position=vec4(2.,2.,2.,1.); return; }
  air=vec2(layoutData.w*fade,smoothstep(600.,8900.,d));
  tc=vec2(uv.x,1.-uv.y)*.5+vec2(mod(layoutData.z,2.),floor(layoutData.z*.5))*.5;
  // Keep the cloud base level as the camera banks.
  vec3 right=normalize(cross(vec3(0.,1.,0.),cameraPosition-center));
  vec3 offset=right*position.x*w+vec3(0.,position.y*layoutData.y,0.);
  gl_Position=projectionMatrix*(p+vec4(mat3(viewMatrix)*offset,0.));
}`
const cloudFrag=`
uniform sampler2D puffs;
uniform vec3 dark,lit,horizon,sunlight;
varying vec2 tc;
varying vec2 air;
void main(){
  vec4 mist=texture2D(puffs,tc);
  vec3 light=mix(dark,lit,mist.r);
  light+=mist.g*sunlight*.29;
  gl_FragColor=vec4(mix(light,horizon,air.y*.84),mist.a*air.x);
}`

// Bank clusters have depth and parallax, with a clear central flight corridor.
function banks(index){
  const rand=rng(374+index), sprites=[]
  function cluster(x,y,z,span,h,n,alpha){
    for(let i=0;i<n;i++){
      const u=rand()-.5
      sprites.push([x+u*span,y+h*.31*(rand()-.53),z+(rand()-.5)*span*.4,
        span*(.38+rand()*.47),h*(.57+rand()*.59),Math.floor(rand()*4),alpha])
    }
  }
  for(const sign of [-1,1]){
    for(let i=0;i<8;i++){
      const z=1100-i*1100
      cluster(sign*(760+rand()*1640),Math.max(540,1480+z*.21)+rand()*390,z,
        1440+rand()*1030,380+rand()*620,4,index===1?.54:.83)
    }
    for(let i=0;i<11;i++){
      const z=-rand()*4950
      const x=sign*(180+rand()*395)
      cluster(x,Math.max(110,1340+z*.31)+(rand()-.38)*340,z,
        180+rand()*425,42+rand()*105,2,index===1?.15:.26)
    }
  }
  cluster(-560,1790,-3780,1470,560,5,.77)
  cluster(-1190,1110,-7500,2440,790,6,.7)
  cluster(2100,1250,-6700,2220,510,5,.74)
  sprites.sort((a,b)=>a[2]-b[2])
  const plane=new T.PlaneGeometry(1,1)
  const geo=new T.InstancedBufferGeometry()
  geo.index=plane.index; geo.attributes=plane.attributes
  geo.setAttribute('anchor',new T.InstancedBufferAttribute(new Float32Array(sprites.flatMap(s=>s.slice(0,3))),3))
  geo.setAttribute('layoutData',new T.InstancedBufferAttribute(new Float32Array(sprites.flatMap(s=>s.slice(3))),4))
  geo.instanceCount=sprites.length
  return geo
}

export function makeSky(scene,index=0) {
  const p=palettes[index]||palettes[0], sunDir=new T.Vector3(...p.ray).normalize()
  const color=hex=>({value:new T.Color(hex).convertLinearToSRGB()})
  const {noise,atlas}=fields()
  const u={
    highSky:color(p.high),midSky:color(p.mid),horizon:color(p.fog),
    lit:color(p.lit),dark:color(p.dark),sunlight:color(p.sun),
    sunDir:{value:sunDir},time:{value:0},dusk:{value:index===2?1:0},
    turb:{value:map(noise,256,true)},puffs:{value:map(atlas,512,false)}
  }
  const dome=new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
    uniforms:u,vertexShader:domeVert,fragmentShader:domeFrag,side:T.BackSide,depthWrite:false
  }))
  dome.renderOrder=999;dome.frustumCulled=false
  const clouds=new T.Mesh(banks(index),new T.ShaderMaterial({
    uniforms:u,vertexShader:cloudVert,fragmentShader:cloudFrag,transparent:true,depthWrite:false
  }))
  clouds.frustumCulled=false;clouds.renderOrder=-20
  scene.add(dome,clouds)
  return {
    sunDir,fogColor:p.fog,
    update(camera,timeSeconds){u.time.value=timeSeconds},
    dispose(){
      for(const obj of [dome,clouds]){scene.remove(obj);obj.geometry.dispose();obj.material.dispose()}
      u.turb.value.dispose();u.puffs.value.dispose()
    }
  }
}
