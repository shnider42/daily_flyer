import * as T from './vendor/three.module.js'
import {atmosphere,orbit} from './sky.js'
import {vault} from './vault.js'
import {installation} from './ground.js'
const clamp = (a,b,c)=>Math.min(c,Math.max(b,a))
export const missions=[
 {name:'Midnight Meridian',job:'Destroy three uplinks. Dive into the vault, break its core and climb into orbit to intercept the carrier.',group:'Uplinks',end:'Destroy the patrol carrier',objectives:[[0,335],[335,19],[-288,-268]],guns:[[-78,290],[262,-50],[-216,-199]],bases:[[98,250],[-380,68]],air:4,sky:[0x102453,0x304d80],ground:[0x101329,0x424974,0x80b1da],fog:0x304d80},
 {name:'Glass Narrows',job:'Follow six gates through the tunnel and over the ice shelf. Knock out the reactor on the far side.',group:'Gates',end:'Break the shield reactor',objectives:[[0,355],[0,115],[0,-60],[0,-315],[170,-462],[390,-330]],guns:[[-92,276],[78,-220],[-110,-413]],bases:[[81,316],[-119,-245]],air:5,sky:[0x13244e,0x7dd5e5],ground:[0x173654,0x3c8eaf,0xd8ffff],fog:0x90d4ed},
 {name:'Cinder Vault',job:'Break out of the subterranean forge. Destroy both coolant plants above the lava basin and hunt the command ship in orbit.',group:'Coolant plants',end:'Eliminate the command ship',objectives:[[-151,305],[255,-214]],guns:[[-175,201],[133,142],[163,-241],[356,-194],[-270,-332]],bases:[[129,335],[-308,-36],[328,-22]],air:7,sky:[0x30164d,0xff532f],ground:[0x170e28,0x462338,0x9d5848],fog:0xe35d55}
]
let seed=196
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
const white=new Float32Array(65536).map(()=>random())
function noise(x,z){
 const u=Math.floor(x),v=Math.floor(z),a=x-u,b=z-v,i=u&255,j=v&255,k=(u+1)&255,l=(v+1)&255
 const f=a*a*(3-2*a),g=b*b*(3-2*b)
 return (white[i+256*j]*(1-f)+white[k+256*j]*f)*(1-g)+(white[i+256*l]*(1-f)+white[k+256*l]*f)*g
}
let noiseTex
function rock(){
 if(noiseTex)return noiseTex
 const pixels=new Uint8Array(256*256*4)
 for(let i=0;i<65536;i++){
   const x=i%256,z=i>>8
   let f=0
   for(let s=2;s<=32;s*=2)f+=noise(x/s,z/s)*.2
   pixels.set([white[i]*255,f*255,((f*.6+white[i]*.4)*255),255],i*4)
 }
 noiseTex=new T.DataTexture(pixels,256,256)
 noiseTex.wrapS=noiseTex.wrapT=T.RepeatWrapping
 noiseTex.magFilter=T.LinearFilter
 noiseTex.minFilter=T.LinearMipmapLinearFilter
 noiseTex.generateMipmaps=noiseTex.needsUpdate=true
 return noiseTex
}
const shaft=(x,z,r=0)=>Math.abs(x)<80-r&&(Math.abs(z-176)<80-r||Math.abs(z+408)<80-r)
const inTunnel=(p,r=0)=>Math.abs(p.x)<80-r&&p.z>-488+r&&p.z<256-r
export function region(scene,id) {
 seed=1460+id
 const spec=missions[id],fog=new T.Color(spec.fog)
 scene.fog=new T.FogExp2(fog,.00158)
 scene.background=fog
 const key=new T.DirectionalLight(id===0?0xa4d7ff:id===1?0xfffaff:0xffd0a0,2.18)
 key.position.set(-390,355,-355)
 scene.add(key,new T.HemisphereLight(id===1?0xd1fdff:0xc0ddff,id===0?0x536c98:id===1?0x6297ae:0x9c544b,1.8))
 const clock={value:0}
 const sky=new T.Mesh(new T.SphereGeometry(1880,40,24),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms:{clock,level:{value:id},zenith:{value:new T.Color(spec.sky[0])},horizon:{value:fog},tex:{value:rock()}},
   vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:atmosphere
 }))
 sky.renderOrder=-5
 scene.add(sky)
 const factories=[[-176,397],[192,305],[264,200],[-286,303],[464,-33],[334,-110],[-380,-357],[-190,-272],[115,-484],[-244,-474]]
 const clear=[...spec.guns,...spec.bases,...spec.objectives,[0,548],[448,-96]]
 const n=280,span=2240,step=span/n
 const ground=new T.PlaneGeometry(span,span,n,n).rotateX(-Math.PI/2)
 const points=ground.attributes.position
 const rgb=new Float32Array(points.count*3)
 const colors=spec.ground.map(c=>new T.Color(c))
 const color=new T.Color()
 for(let i=0;i<points.count;i++){
  let x=points.getX(i),z=points.getZ(i)
  const ridges=1-Math.abs(noise(x/155+id*41,z/168)*2-1)
  const h=noise(x/111+52,z/124+44),a=noise(x/47,z/42),b=noise(x/13,z/12),c=noise(x/404,z/380)
  const valley=id===1?Math.abs(x):Math.abs(x-85*Math.sin((z-356)/105))
  const cut=clamp((valley-57)/94,0,1)*(id===0&&z>307 ? clamp((Math.abs(x)-46)/72,0,1) : 1)
  let y=(Math.pow(h,2.8)*182+Math.pow(c,4)*97+(ridges*a)*32+8*b)*(.08+.92*cut)+3*b
  if(id===0)y+=clamp((h+.2*a-.68)*13,0,1)*cut*49
  if(id===1){
    y=(y*1.24+76*cut*cut+7*a)*Math.min(1,Math.abs(x)/68)
    // Carve a second corridor around the right bend past the ice tunnel.
    const a0=clamp((x*170-(z+315)*147)/(170*170+147*147),0,1)
    const a1=clamp(((x-170)*220+(z+462)*132)/(220*220+132*132),0,1)
    const a2=clamp(((x-390)*58+(z+330)*234)/(58*58+234*234),0,1)
    const path=Math.min(Math.hypot(x-a0*170,z+315+a0*147),Math.hypot(x-170-a1*220,z+462-a1*132),Math.hypot(x-390-a2*58,z+330-a2*234))
    y*=.04+.96*clamp((path-54)/106,0,1)
  }
  if(id===2)y-=15
  let pad=1
  for(const [xx,zz] of clear)pad=Math.min(pad,clamp((Math.hypot(x-xx,z-zz)-20)/58,0,1))
  y=pad*y+(1-pad)*(id===1?0:7)
  y+=100*clamp((Math.hypot(x,z)-690)/180,0,1)
  for(const [a,b] of factories){
    const r=Math.max(Math.abs(x-a),Math.abs(z-b))
    if(r<69){
      const flat=clamp((69-r)/35,0,1)
      y=y*(1-flat)+(id===1?65:18)*flat
    }
  }
  if(id!==1){
    const blend=clamp((Math.max(Math.abs(x),Math.min(Math.abs(z+408),Math.abs(z-176)))-86)/66,0,1)
    y=7+(y-7)*blend
  }
  points.setY(i,y)
  const f=clamp(.19+a*.38+b*.25+y/230+.08*Math.sin(y*.47),0,1)
  color.copy(colors[0]).lerp(colors[1],Math.min(.98,f*1.65)).lerp(colors[2],clamp((f-.66)*2.75,0,1))
  if(id===2&&y<5) color.lerp(new T.Color(0xff3000),clamp((5-y)/9,0,.96))
  if(id===0){
    for(const [a,b] of spec.objectives){
      const light=Math.max(0,1-Math.hypot(x-a,z-b)/75)**2
      color.r+=light*.88;color.g+=light*.12
    }
  }
  color.toArray(rgb,3*i)
 }
 ground.setAttribute('color',new T.BufferAttribute(rgb,3))
 ground.computeVertexNormals()
 // Bake soft terrain shadows towards the low sun, avoiding a per-frame shadow map.
 for(let k=0;k<points.count;k++){
   const y=points.getY(k),x=k%(n+1),z=Math.floor(k/(n+1))
   let shade=0
   for(let i=1;i<28&&x>=i&&z>=i;i++){
    const diff=points.getY(k-i*(n+2))-y-step*i*.75
    shade=Math.max(shade,clamp((diff+3)/(6+i*1.9),0,1))
   }
   if(id===1&&Math.abs(points.getX(k))<53&&points.getZ(k)<175&&points.getZ(k)>-125)shade=1
   rgb[k*3]*=1-.73*shade
   rgb[k*3+1]*=1-.63*shade
   rgb[k*3+2]*=1-.41*shade
 }
 const soil=new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
 soil.onBeforeCompile=s=>{
   s.uniforms.tex={value:rock()}
   s.vertexShader='varying vec3 wPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n wPos=position;')
   s.fragmentShader='varying vec3 wPos; uniform sampler2D tex;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 coord=wPos.xz+vec2(.34,.73)*wPos.y;
   float grit=texture2D(tex,coord*.0047).g*.6+texture2D(tex,coord*.027).b*.4;
   float stripe=sin(wPos.y*.41+grit*4.+wPos.x*.032);
   diffuseColor.rgb*=clamp((grit-.5)*2.94+.93+stripe*.09,.34,1.65);
   `)
 }
 // A shared vertex buffer with a separate triangle list per tile keeps culling cheap.
 const spanCells=56
 for(let row=0;row<n;row+=spanCells)for(let col=0;col<n;col+=spanCells){
   const part=new T.BufferGeometry()
   for(const a of ['position','normal','color'])part.setAttribute(a,ground.getAttribute(a))
   const index=new Uint32Array(6*spanCells*spanCells)
   for(let j=0;j<spanCells;j++){
      const first=((row+j)*n+col)*6
      index.set(ground.index.array.subarray(first,first+spanCells*6),j*spanCells*6)
      if(id!==1)for(let k=0;k<spanCells;k++){
        const offset=(j*spanCells+k)*6
        if(shaft((col+k+.5)*step-span/2,(row+j+.5)*step-span/2))index.fill(0,offset,offset+6)
      }
   }
   part.setIndex(new T.BufferAttribute(index,1))
   const x=(col+spanCells*.5)*step-span/2,z=(row+spanCells*.5)*step-span/2
   part.boundingSphere=new T.Sphere(new T.Vector3(x,165,z),Math.hypot(spanCells*.71*step,225))
   scene.add(new T.Mesh(part,soil))
 }
 // The collision surface uses the very same triangle split as the rendered terrain.
 function floor(x,z){
   const i=clamp(x/step+n/2,0,n-.001),j=clamp(z/step+n/2,0,n-.001),a=Math.floor(i),b=Math.floor(j)
   const u=i-a,v=j-b,k=a+b*(n+1),A=points.getY(k),B=points.getY(k+1),C=points.getY(k+n+1),D=points.getY(k+n+2)
   const h=u+v<=1?A+(B-A)*u+(C-A)*v:D+(C-D)*(1-u)+(B-D)*(1-v)
   return Math.max(0,h)
 }
 if(id===2){
  const fire=new T.Mesh(new T.PlaneGeometry(span,span).rotateX(-Math.PI/2),new T.ShaderMaterial({
   uniforms:{clock,tex:{value:rock()},haze:{value:fog}},
   vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform sampler2D tex;uniform float clock;uniform vec3 haze;varying vec3 w;
   void main(){
   if(abs(w.x)<80. && (abs(w.z-176.)<80. || abs(w.z+408.)<80.))discard;
   vec2 uv=w.xz*.003;float p=texture2D(tex,uv+clock*.005).g+texture2D(tex,uv*2.-clock*.003).g;
   vec3 hot=mix(vec3(.21,.007,.012),vec3(1.6,.092,.001),smoothstep(.8,1.05,p))+vec3(1.,.6,.025)*smoothstep(1.05,1.34,p);
   gl_FragColor=vec4(mix(hot,haze,1.-exp(-pow(distance(w,cameraPosition)*.0016,2.))),1.);
   #include <colorspace_fragment>
   }`
  }))
  scene.add(fire)
 }
 // A navigable, covered zero-G conduit with illuminated guide rails.
 if(id===1){
  const wall=new T.MeshPhongMaterial({color:0x29628b,flatShading:true,side:T.DoubleSide})
  const trim=new T.MeshBasicMaterial({color:0x64faff})
  const rib=new T.MeshLambertMaterial({color:0x183351})
  const box=(x,y,z,w,h,d,m)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);scene.add(b)}
  box(0,79,25,120,10,300,wall)
  for(const s of [-1,1]){
   box(s*57,30,25,10,97,300,wall)
   box(s*49,6,25,1,1.6,300,trim)
   box(s*49,69,25,1,1.6,300,trim)
  }
  for(let z=-125;z<=175;z+=50){
    box(0,73,z,122,6,6,rib)
    box(0,69,z,42,1.1,3,trim)
    for(const s of [-1,1]){box(s*52,33,z,8,80,6,rib);box(s*47,39,z,1.4,18,2,trim)}
  }
 }
 const rocks=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshLambertMaterial({color:colors[1],flatShading:true}),370)
 const obj=new T.Object3D()
 for(let i=0;i<370;i++){
   const x=(random()-.5)*1520,z=(random()-.5)*1520
   let h=2+Math.pow(random(),4)*(id===1?98:70)
   if(Math.abs(x)<120||clear.some(([a,b])=>Math.hypot(x-a,z-b)<88)||(id===1&&x>0&&z<-76))h*=.035
   obj.position.set(x,id!==1&&shaft(x,z,-2)?-200:floor(x,z)-h*.15,z)
   obj.scale.set(Math.min(h,4+h*.32),h,Math.min(h,5+h*.34))
   obj.rotation.set(random()*.28,random()*6,random()*.36)
   obj.updateMatrix()
   rocks.setMatrixAt(i,obj.matrix)
 }
 scene.add(rocks)
 for(const [x,z] of factories){
    const m=installation('factory')
    m.position.set(x,floor(x,z),z);m.rotation.y=random()*4;scene.add(m)
 }
 const bunker=id===1?null:vault(scene,id)
 if(bunker)bunker.doors.visible=id===0
 const surface=scene.children.filter(m=>m!==sky&&!m.isLight)
 const station=orbit(scene,id)
 const cloud=new T.Color().setRGB(.46,.62,.85),space=new T.Color(0x071127),inside=new T.Color(id===2?0x3b1721:0x0d233e)
 let high
 function environment(y){
   if(high!==(y>520)){
     high=y>520
     station.visible=high
     for(const m of surface)m.visible=!high
   }
   const cover=1-T.MathUtils.smoothstep(Math.abs(y-520),12,105)
   const depth=T.MathUtils.smoothstep(-y,0,62)
   scene.fog.color.copy(high?space:fog).lerp(cloud,cover).lerp(inside,depth)
   scene.fog.density=(high?.00057:.00158)+cover**3*.083+depth*.001
 }
 function open(){if(bunker)bunker.doors.visible=false}
 function solid(p){
   if(bunker&&!bunker.doors.visible&&p.y>=-144&&(shaft(p.x,p.z)||(p.y<=-25&&inTunnel(p))))return false
   return p.y<floor(p.x,p.z)
 }
 function limits(pos,prev) {
   if(bunker&&!bunker.doors.visible){
     // Resolve the shaft lip against the previous compartment so a hard bank
     // against a wall never moves the ship to the opposite side of the roof.
     if(prev.y<=-32){
       pos.x=clamp(pos.x,-73,73);pos.z=clamp(pos.z,-481,249)
       pos.y=clamp(pos.y,-137,shaft(pos.x,pos.z,6.99)?1150:-32)
       return
     }
     if(prev.y<14&&shaft(prev.x,prev.z)){
       const z=prev.z<0?-408:176
       pos.x=clamp(pos.x,-73,73);pos.z=clamp(pos.z,z-73,z+73)
       pos.y=clamp(pos.y,-137,1150)
       return
     }
     if(shaft(pos.x,pos.z,6.99)){pos.y=clamp(pos.y,-137,1150);return}
   }
   const tunnel=id===1&&pos.z>=-128&&pos.z<=178
   if(tunnel){
    if(Math.abs(pos.x)<64&&pos.y<90){
      if(Math.abs(prev.x)>=60)pos.x=Math.sign(prev.x)*65
      else if(prev.y>=84)pos.y=89
      else {pos.x=clamp(pos.x,-42,42);pos.y=Math.min(pos.y,63)}
    }
   }
   const low=floor(pos.x,pos.z)
   pos.y=clamp(pos.y,low+7,1150)
   for(const [a,b] of factories)if(Math.abs(pos.x-a)<27&&Math.abs(pos.z-b)<27)pos.y=Math.max(pos.y,floor(a,b)+35)
 }
 return {floor,sky,clock,limits,ground,open,solid,environment,shaft}
}
