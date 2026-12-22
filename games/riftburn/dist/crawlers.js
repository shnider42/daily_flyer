import * as T from './vendor/three.module.js'

// Both walkers use the same armor texture. Each rigid assembly is merged once.
// The joints are solved in model space, so banking the group onto a slope is safe.
const V=T.Vector3, Y=new V(0,1,0), axis=new V(), pose=new T.Object3D()
const iron=0x262d43, seam=0x121827, titanium=0xb2c5cc, ceramic=0xf5d193,
      brick=0xc43417, red=0xff1933, white=0xffedbd, violet=0xa844ff,
      lilac=0xe8bcff, indigo=0x594a99, silver=0xa2a7d3, sides=[-1,1]
function map(halo){
  const n=64, data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    if(halo){
      const r=Math.min(1,Math.hypot(x-31.5,y-31.5)/32)
      data.set([255,255,255,Math.round(255*(1-r)**2.6)],i*4)
    }else{
      // Pixel seams, rivets, and narrow transverse vents.
      const d=Math.min(x,63-x,y,63-y)
      const n1=(Math.imul(i^i<<5,0x71fe62d5)>>>25)
      let f=d<2?98:d===2?255:205+n1*.36
      if((x-5)%53===0&&(y-5)%53===0)f=55
      if(y>42&&y<56&&x>9&&x<34&&y%4<2)f*=.45
      data.set([f,f,f,255],i*4)
    }
  }
  const m=new T.DataTexture(data,n,n)
  m.magFilter=halo?T.LinearFilter:T.NearestFilter
  m.minFilter=T.LinearMipmapLinearFilter
  m.generateMipmaps=m.needsUpdate=true
  m.colorSpace=T.SRGBColorSpace
  return m
}
const armor=new T.MeshPhongMaterial({map:map(false),vertexColors:true,
  flatShading:true,shininess:21,specular:0x68788c,emissive:0x080b18})
const lights=new T.MeshBasicMaterial({vertexColors:true})
const glow=map(true), haloMaterials=new Map()
const cube=new T.BoxGeometry(), orb=new T.SphereGeometry(1,8,5)
const tubes=new Map(), models=new Map(), rigs=new WeakMap()
function tube(r,open){
  const key=open?-r:r
  if(!tubes.has(key))tubes.set(key,new T.CylinderGeometry(r,1,1,open?5:6,1,open))
  return tubes.get(key)
}
class Parts{
  xyz=[];rgb=[];uv=[];indices=[]
  add(shape,c,x,y,z,w,h,d,q){
    const off=this.xyz.length/3,{position,uv}=shape.attributes
    const p=new V(),tint=new T.Color(c)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      p.set(p.x*w,p.y*h,p.z*d)
      if(q)p.applyQuaternion(q)
      this.xyz.push(x+p.x,y+p.y,z+p.z)
      this.rgb.push(tint.r,tint.g,tint.b)
      this.uv.push(uv.getX(i),uv.getY(i))
    }
    for(const i of shape.index.array)this.indices.push(off+i)
  }
  box(c,x,y,z,w,h,d,yaw=0,pitch=0,roll=0){
    this.add(cube,c,x,y,z,w,h,d,new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')))
  }
  bulb(...a){this.add(orb,...a)}
  shaft(c,a,b,r,end=1,open=false){
    const p=new V(...a),v=new V(...b).sub(p),length=v.length()
    p.addScaledVector(v,.5)
    this.add(tube(end,open),c,p.x,p.y,p.z,r,length,r,new T.Quaternion().setFromUnitVectors(Y,v.normalize()))
  }
  finish(){
    const g=new T.BufferGeometry()
    g.setIndex(this.indices)
    for(const [key,list,n] of [['position',this.xyz,3],['color',this.rgb,3],['uv',this.uv,2]])
      g.setAttribute(key,new T.Float32BufferAttribute(list,n))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
function strider(s,l){
  // An offset mortar, red iris, and exhaust comb make the heading legible in silhouette.
  s.bulb(iron,0,6.95,.55,3.35,2.5,3.65)
  s.shaft(seam,[0,6.9,.2],[0,7,-3.4],2.48,.87)
  s.shaft(titanium,[0,7,-2.4],[0,7,-3.24],2.27,.98)
  s.shaft(brick,[0,7,-3.24],[0,7,-3.49],2.09)
  l.bulb(red,0,7,-3.36,1.78,1.78,1.39)
  l.bulb(white,0,7,-4.45,.94,.94,.4)
  for(const side of sides){
    s.box(ceramic,side*2.1,7.65,-.8,1.8,2.22,4.42,-side*.22,0,-side*.45)
    s.box(brick,side*2.02,8.62,-.27,1.82,.33,1.14,-side*.22,0,-side*.45)
    l.box(red,side*2.8,6.7,-.8,.35,.42,4,-side*.22)
    s.shaft(iron,[side*1.9,6.35,-2.63],[side*2.4,4.3,-3.96],.64,.61)
    s.shaft(titanium,[side*2.4,4.3,-3.96],[side*1.44,4.7,-5.5],.4,.02)
    for(let k=0;k<3;k++){
      s.box(iron,side*(1.65-.23*k),8.15+.12*k,1.43+.77*k,1.6,1.34,.6,0,.33,-side*.36)
      l.box(red,side*(1.65-.23*k),8.86+.12*k,1.59+.77*k,1.35,.16,.45,0,.33,-side*.36)
    }
  }
  s.box(brick,-1.6,9.22,.04,2.48,1.9,3.27,.04,0,.15)
  s.shaft(titanium,[-1.6,9.6,1.4],[-1.6,10.04,-2.9],1.01,.83)
  s.shaft(iron,[-1.6,10.04,-2.78],[-1.6,10.1,-3.48],.92)
  l.shaft(red,[-1.6,10.1,-3.42],[-1.6,10.1,-3.54],.61)
  s.shaft(titanium,[1.4,8.5,.7],[2.05,10.73,1.62],.23,.65)
  l.bulb(red,2.05,10.72,1.62,.37,.37,.37)
  s.shaft(iron,[0,5.6,.52],[0,4.45,.52],2.27,.59)
  l.shaft(red,[0,4.95,.52],[0,4.69,.52],1.87,.89)
}
function burrower(s,l,back,veins){
  // Armored head with two forks. The tail's dorsal strip remains visible from above.
  s.bulb(iron,0,5,-5.6,3.33,2.86,2.83)
  s.bulb(indigo,0,5.92,-5.3,3.37,2.21,2.82)
  l.bulb(violet,0,4.93,-7.84,2.42,1.28,.91)
  l.bulb(lilac,0,5.05,-8.37,1.6,.67,.55)
  for(const a of sides){
    s.box(silver,a*1.59,7.12,-5.42,3.68,1.36,3.05,-a*.43,.2,-a*.64)
    s.shaft(iron,[a*2,5,-5.5],[a*3.49,4.5,-7.92],1.64,.73)
    l.shaft(violet,[a*3.49,4.5,-7.92],[a*3.19,3.75,-9.46],1.19,.74)
    l.shaft(lilac,[a*3.19,3.75,-9.46],[a*1.04,5.4,-11.6],.9,.02)
    s.shaft(indigo,[a*2.8,5.3,-5.2],[a*5.9,7.45,-3.32],.98,.05)
    l.box(violet,a*1.51,7.9,-5.67,.64,.28,2.82,-a*.43,.2,-a*.64)
    s.shaft(iron,[a*1.94,6.58,-6.71],[a*3.9,8.47,-8.54],.27,.41)
    l.bulb(lilac,a*3.9,8.47,-8.54,.25,.26,.26)
    back.box(silver,a*1.84,.95,0,2.39,.99,1.89,-a*.31,.11,-a*.66)
    back.shaft(indigo,[a*1.81,0,.13],[a*3.99,1.5,1.56],.96,.02)
    veins.box(violet,a*2.24,.38,.98,.68,1.68,.44,-a*.32,.1,a*.36)
  }
  back.bulb(iron,0,0,.21,2.77,1.96,2.28)
  back.box(indigo,0,1.63,0,2.54,1.15,1.87,0,-.19)
  back.shaft(iron,[0,1.97,-.13],[0,3.34,1.32],.79,.06)
  veins.box(violet,0,2.19,-.61,1.39,.49,.66,0,-.19)
  veins.box(lilac,0,2.48,-.61,.94,.17,.23,0,-.19)
}
// Unit-length femur and tibia, with fixed-width cuffs and telescoping pistons.
function leg(boot,worm){
  const s=new Parts(),skin=worm?silver:ceramic,rim=worm?indigo:brick
  const shaft=(c,a,b,r,t)=>s.shaft(c,[0,a,0],[0,b,0],r,t,a!==0&&b<.82)
  if(boot){
    shaft(iron,0,.82,.7,.57)
    shaft(skin,.1,.52,.91,.61)
    shaft(rim,.15,.26,.93,.92)
    shaft(titanium,.57,.79,.45,.85)
    shaft(iron,.76,.86,.63,.9)
    shaft(skin,.85,1,.57,.05)
  }else{
    shaft(titanium,0,.65,.51)
    shaft(iron,.12,.45,.77,.85)
    shaft(rim,.4,.55,.7,1.12)
    shaft(skin,.51,.98,.77,1.11)
    shaft(iron,.82,1.05,.97)
    shaft(rim,.87,.96,1.04)
  }
  return s.finish()
}
function design(worm){
  const body=new Parts(),lamp=new Parts(),tail=new Parts(),veins=new Parts()
  if(worm)burrower(body,lamp,tail,veins)
  else strider(body,lamp)
  return {body:body.finish(),lamp:lamp.finish(),hip:leg(false,worm),foot:leg(true,worm),
    tail:worm&&tail.finish(),veins:worm&&veins.finish()}
}
function copies(geometry,mat,count){
  const m=new T.InstancedMesh(geometry,mat,count)
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  // Use a conservative local sphere, independent of the initial step phase.
  m.boundingSphere=new T.Sphere(new V(0,4,0),15)
  return m
}
const segments=6
export function makeCrawler(kind){
  if(kind!=='burrower'&&kind!=='strider')throw Error('Unknown crawler '+kind)
  const worm=kind==='burrower', count=worm?segments*2:3
  if(!models.has(kind))models.set(kind,design(worm))
  const g=models.get(kind)
  const model=new T.Group(),head=new T.Group()
  model.name=kind
  const hip=copies(g.hip,armor,count),foot=copies(g.foot,armor,count)
  const tail=worm&&copies(g.tail,armor,segments),veins=worm&&copies(g.veins,lights,segments)
  if(!haloMaterials.has(kind))haloMaterials.set(kind,new T.SpriteMaterial({
    color:worm?0xa043ff:0xff190e,map:glow,blending:T.AdditiveBlending,depthWrite:false
  }))
  const halo=new T.Sprite(haloMaterials.get(kind))
  halo.position.set(0,worm?5:7,worm?-8.65:-4.71)
  head.add(new T.Mesh(g.body,armor),new T.Mesh(g.lamp,lights),halo)
  model.add(head,hip,foot)
  if(worm)model.add(tail,veins)
  rigs.set(model,{head,halo,hip,foot,tail,veins,t:0,cycle:0})
  walkCrawler(model,kind,0,0)
  return model
}
const origin=new V(),knee=new V(),toe=new V()
function bone(mesh,index,a,b,r){
  axis.subVectors(b,a)
  pose.position.copy(a)
  pose.scale.set(r,axis.length(),r)
  pose.quaternion.setFromUnitVectors(Y,axis.normalize())
  pose.updateMatrix()
  mesh.setMatrixAt(index,pose.matrix)
}
// With a height sampler, keep the group level and place its origin on the floor.
function plant(model,floor,c,s){
  if(typeof floor!=='function')return
  const p=model.position
  const y=floor(p.x+c*toe.x+s*toe.z,p.z+c*toe.z-s*toe.x)-p.y
  const rise=Math.max(-1.9,Math.min(1.9,y))
  toe.y+=rise
  knee.y+=rise*.43
}
export function walkCrawler(model,kind,time,speed=0,floor){
  const state=rigs.get(model)
  if(!state)return
  const {head,halo,hip,foot,tail,veins}=state, worm=kind==='burrower'
  const c=Math.cos(model.rotation.y),s=Math.sin(model.rotation.y)
  const velocity=Math.min(28,Math.abs(speed)),stride=Math.min(1,velocity*.17)
  const dt=Math.max(0,Math.min(.16,time-state.t))
  state.t=time
  // Stance travels at ground speed. Each tripod foot lifts for a third of the cycle.
  const span=(worm?4.4:5.2)*Math.max(.36,stride)
  state.cycle=(state.cycle+dt*velocity/span)%4
  const phase=state.cycle*2*Math.PI
  head.position.y=.15*Math.sin(time*3.6)+stride*.19*Math.cos(phase*2)
  head.rotation.z=.024*Math.sin(phase)
  halo.scale.setScalar((worm?13:11.4)*(1+.12*Math.sin(time*6.6)))
  if(worm){
    for(let i=0;i<segments;i++){
      const u=phase*.25+time*.82-i*.77, width=1-i*.092, z=-3.15+2.26*i
      const x=(.48+.23*i)*Math.sin(u),y=3.94-.39*i+.27*Math.cos(u)
      pose.position.set(x,y,z)
      pose.rotation.set(.15,Math.cos(u)*-.34,.14*Math.cos(u))
      pose.scale.set(width,width,1)
      pose.updateMatrix()
      tail.setMatrixAt(i,pose.matrix);veins.setMatrixAt(i,pose.matrix)
      for(let j=0;j<2;j++){
        const sign=2*j-1,idx=i*2+j,step=(state.cycle+2-i*.29+j*.5)%1
        const swing=Math.max(0,(step-.56)/.44)*Math.PI
        const reach=span*(step<.56?step-.28:.28*Math.cos(swing))
        origin.set(x+sign*width*1.85,y-.61*width,z)
        knee.set(x+sign*width*4.15,y+.61*width,z+.31+.4*reach)
        toe.set(x+sign*width*5.02,stride*width*Math.sin(swing)*1.38,z+reach)
        plant(model,floor,c,s)
        bone(hip,idx,origin,knee,width*.57);bone(foot,idx,knee,toe,width*.63)
      }
    }
    tail.instanceMatrix.needsUpdate=veins.instanceMatrix.needsUpdate=true
  }else{
    for(let i=0;i<3;i++){
      const angle=(i-1)*Math.PI*2/3,x=Math.sin(angle),z=Math.cos(angle)
      const step=(state.cycle+i/3)%1,swing=Math.max(0,step*3-2)*Math.PI
      const lift=stride*Math.sin(swing)**2,reach=span*(step<2/3?step-1/3:Math.cos(swing)/3)
      origin.set(x*1.87,6.21+head.position.y,z*1.87)
      knee.set(x*(6.28+.6*lift),7.83+lift-.19*reach,z*6.28+.58*reach)
      toe.set(x*8.9,lift*2.08,z*8.25+reach)
      plant(model,floor,c,s)
      bone(hip,i,origin,knee,1.12);bone(foot,i,knee,toe,1)
    }
  }
  hip.instanceMatrix.needsUpdate=foot.instanceMatrix.needsUpdate=true
}
