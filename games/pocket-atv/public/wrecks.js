import * as T from 'three'

// Heat, vapour, sparks and shrapnel are shared across the room. This only
// gets allocated on the first damaged quad. A fire has no per-frame lights.
const {sin,cos,random,PI,max,min}=Math
const TAU=PI*2
const soot=0,fire=1,spark=2
const pieces=60,puffs=240,marks=10

// A ragged, backlit cloud, sampled with a different rotation for each puff.
// Red is density, green is illumination, blue is the core of a spark.
function puffMap(){
  const n=64,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1
    const r=x*x+y*y
    const curl=.14*sin(8*x+sin(10*y))*cos(11*y+sin(6*x))+.07*sin(22*x+sin(21*y))+.04*cos(36*y+8*x)
    data[i*4]=255*max(0,min(1,(1-r*1.22+curl)*1.5))
    data[i*4+1]=255*max(0,min(1,.72-r*.7+curl-y*.32))
    data[i*4+2]=255*max(0,1-r)
    data[i*4+3]=255
  }
  const map=new T.DataTexture(data,n,n)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

function clouds(scene){
  const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1)
  g.index=quad.index;g.setAttribute('position',quad.attributes.position)
  for(const [name,n] of [['loc',3],['sizeAngle',3],['life',3]]){
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(n*puffs),n).setUsage(T.DynamicDrawUsage))
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{map:{value:puffMap()}},
    vertexShader:`attribute vec3 loc,sizeAngle,life;
      varying vec2 vUv; varying vec3 vLife;
      void main(){
        vUv=position.xy+.5;
        vec4 center=modelViewMatrix*vec4(loc,1.);
        float a=sizeAngle.z;
        center.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*(position.xy*sizeAngle.xy);
        gl_Position=projectionMatrix*center;
        vLife=vec3(life.xy,life.z*smoothstep(.6,2.,-center.z));
      }`,
    fragmentShader:`uniform sampler2D map;
      varying vec2 vUv; varying vec3 vLife;
      void main(){
        vec3 puff=texture2D(map,vUv).rgb;
        float t=vLife.y;
        vec3 col; float alpha=puff.r;
        if(vLife.x<.5){
          col=mix(vec3(.075,.065,.072),vec3(.29,.275,.3),puff.g*.79+t*.21);
        }else if(vLife.x<1.5){
          float hot=clamp(puff.g+.41-t*1.2,0.,1.);
          col=mix(vec3(.78,.115,.013),vec3(1.,.68,.035),hot);
          col=mix(col,vec3(1.,.985,.76),smoothstep(.57,.99,hot));
        }else{
          alpha=puff.b;
          col=mix(vec3(1.,.95,.38),vec3(1.,.26,.025),t);
        }
        gl_FragColor=vec4(col,alpha*vLife.z);
      }`
  })
  const mesh=new T.Mesh(g,material)
  mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;scene.add(mesh)
  return mesh
}

// Burn marks follow the local slope. Keep a bounded history and avoid
// painting the dirt beneath an airborne blast or a passing train.
function burnMarks(scene){
  const g=new T.BufferGeometry(),pos=[],idx=[],uv=[]
  const n=6
  for(let i=0;i<marks;i++){
    for(let j=0;j<=n;j++)for(let k=0;k<=n;k++){
      const v=pos.length/3
      if(j<n&&k<n)idx.push(v,v+n+1,v+1,v+n+1,v+n+2,v+1)
      pos.push(0,0,0);uv.push(k/n,j/n)
    }
  }
  g.setIndex(idx)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{map:{value:puffMap()}},transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D map;varying vec2 vUv;void main(){
      vec2 shape=texture2D(map,vUv).rg;
      gl_FragColor=vec4(.066,.043,.035,shape.x*(.56+shape.y*.48));
    }`
  }))
  mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh)
  let head=0
  return {
    reset(){head=0;mesh.visible=false},
    stamp(s,w){
      if(s.y-w.height(s.x,s.z)>1.3||s.deck)return
      const p=g.attributes.position
      let i=head++%marks*(n+1)*(n+1)
      const a=random()*TAU
      for(let j=0;j<=n;j++)for(let k=0;k<=n;k++){
        const x=s.x+(k-3)*cos(a)-(j-3)*sin(a),z=s.z+(k-3)*sin(a)+(j-3)*cos(a)
        p.setXYZ(i++,x,w.height(x,z)+.065,z)
      }
      g.setDrawRange(0,min(head,marks)*6*n*n);p.needsUpdate=true;mesh.visible=true
    }
  }
}

export class Wrecks{
  constructor(scene){
    this.clouds=clouds(scene)
    this.burn=burnMarks(scene)
    const shards=this.shards=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),pieces)
    shards.frustumCulled=false;shards.visible=false
    shards.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(shards)
    this.fragment=new T.Object3D()
    this.vapour=Array.from({length:puffs},()=>({left:0}))
    this.parts=Array.from({length:pieces},()=>({left:0,color:new T.Color()}))
    this.reset()
  }
  reset(){
    this.burn.reset()
    this.head=this.tail=this.active=0
    this.clouds.visible=this.shards.visible=false
    for(const p of this.vapour)p.left=0
    for(const q of this.parts)q.left=0
  }
  puff(s,kind,burst=false){
    const p=this.vapour[this.head++%puffs]
    const smoke=kind===soot,ember=kind===spark
    const a=random()*TAU,r=(.12+random()*.42)*(burst?1.45:1)
    const out=burst?(ember?9+random()*9:3+random()*4):(ember?2:.45)
    p.kind=kind;p.x=s.x+r*cos(a);p.z=s.z+r*sin(a);p.y=s.y+.52+(smoke?.45:0)+random()*.5
    p.vx=out*cos(a)+(s.vx||0)*.19
    p.vz=out*sin(a)+(s.vz||0)*.19
    p.vy=ember?4+random()*10:burst?2+random()*7:2.5+random()*2
    p.total=p.left=(smoke?2.5:ember?.83:burst?.76:.52)*(.7+.4*random())
    p.start=ember?.09:burst?1.4+random()*.9:smoke?.66:.73
    p.angle=ember?-cos(a)*1.3:random()*TAU
    p.charge=burst?1:smoke?s.hp===0?.77:.42:.88
    this.active=max(this.active,p.left)
  }
  blast(s,color,w){
    for(let i=0;i<52;i++)this.puff(s,i<12?soot:i<28?fire:spark,true)
    this.burn.stamp(s,w)
    for(let i=0;i<15;i++){
      const q=this.parts[this.tail++%pieces],a=i*2.4
      q.x=s.x;q.y=s.y+.79;q.z=s.z
      q.left=3.6+random()*1.5
      q.vx=(s.vx||0)*.39+cos(a)*(4+random()*10)
      q.vy=3+random()*10;q.vz=(s.vz||0)*.39+sin(a)*(4+random()*10)
      q.spin=random()*PI;q.turn=6+random()*15
      q.width=.09+random()*.32;q.depth=i%3===0?.27:.075
      q.color.set(i%3===0?color:i%2?0x302831:0x94867c)
      this.active=max(this.active,q.left)
    }
  }
  // Detect the replicated rising edge, including for a remote rider. Never
  // replay a blast just because the camera turned back towards the wreck.
  update(s,rig,dist,dt,w){
    const boom=s.boom>0
    if(boom&&!rig.burst&&dist<110)this.blast(s,rig.color,w)
    rig.burst=boom
    if(dist>100||s.hp>60||s.hp==null)return
    const burning=s.fire>0||s.boom>.85
    const rate=(burning?36:s.hp===0?2:s.hp<28?7:3)*(dist<40?1:.42)
    rig.fumes=(rig.fumes||0)+min(.1,dt)*rate
    while(rig.fumes>=1){
      rig.fumes--
      if(burning){
        this.puff(s,fire)
        if(random()<.28)this.puff(s,spark)
      }
      if(!burning||random()<.43)this.puff(s,soot)
    }
  }
  frame(dt,w){
    if(this.active<=0)return
    this.active=max(0,this.active-dt)
    const g=this.clouds.geometry,{loc,sizeAngle,life}=g.attributes
    let j=0
    // Layer the hotter gas over the darker plumes in one draw.
    for(const kind of [soot,fire,spark])for(const p of this.vapour){
      if(p.kind!==kind||p.left<=0)continue
      p.left-=dt
      if(p.left<=0)continue
      const t=1-p.left/p.total,ember=kind===spark,smoke=kind===soot
      const drag=Math.exp(-dt*(ember?1.2:smoke?2.8:3.4))
      p.vx*=drag;p.vz*=drag
      p.vy=ember?p.vy-18*dt:mixSpeed(p.vy,smoke?2.3:1.5,drag)
      p.x+=dt*(p.vx+(smoke?1.12*t:0));p.z+=dt*p.vz;p.y+=dt*p.vy
      const size=p.start*(smoke?1+2.8*t:ember?1-t*.5:1+.86*t-t*t*1.61)
      loc.setXYZ(j,p.x,p.y,p.z)
      sizeAngle.setXYZ(j,size,size*(ember?3.7:smoke?1:1.5),p.angle+t*(ember?0:1))
      life.setXYZ(j++,kind,t,p.charge*min(1,(1-t)*1.75))
    }
    g.instanceCount=j;this.clouds.visible=j>0
    if(j)loc.needsUpdate=sizeAngle.needsUpdate=life.needsUpdate=true
    const o=this.fragment,mesh=this.shards
    j=0
    for(const q of this.parts){
      if(q.left<=0)continue
      q.left-=dt
      if(q.left<=0)continue
      if(q.turn){
        q.x+=dt*q.vx;q.z+=dt*q.vz;q.y+=dt*(q.vy-9*dt)
        q.vy-=18*dt;q.spin+=q.turn*dt
        const h=w.height(q.x,q.z)+.057
        if(q.y<h){
          q.y=h;q.vy=Math.abs(q.vy)*.34;q.vx*=.52;q.vz*=.52
          q.turn=q.vy<1.9?0:q.turn*-.53
        }
      }
      o.position.set(q.x,q.y,q.z)
      o.rotation.set(q.turn?q.spin:0,q.spin*.69,q.turn?q.spin*1.7:0)
      const k=min(1,q.left*2)
      o.scale.set(q.width*k,.065*k,q.depth*k)
      o.updateMatrix();mesh.setMatrixAt(j,o.matrix);mesh.setColorAt(j++,q.color)
    }
    mesh.count=j;mesh.visible=j>0
    if(j)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
  }
}
function mixSpeed(a,b,drag){return b+(a-b)*drag}
