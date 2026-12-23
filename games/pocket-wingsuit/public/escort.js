// Twin-engine pathfinders. The fuselage, lifting surfaces and livery
// share a vertex-colour mesh. One dynamic mesh draws all six wakes.
import * as T from 'three'

function airframe(){
  const xyz=[],rgb=[]
  const paint=[0x38465a,0x7c8d9e,0xa8bac7,0xe1e5dc,0xef4920,0x121e33,0x256184,0xffb641].map(h=>new T.Color(h))
  function face(col,a,b,c,d){
    const p=paint[col]
    for(const v of d?[a,b,c,c,d,a]:[a,b,c]){xyz.push(...v);rgb.push(p.r,p.g,p.b)}
  }
  // Polygon rings are [longitudinal position, lateral radius, height, centre].
  function hull(x,rings,col){
    let prev
    for(let j=0;j<rings.length;j++){
      const [z,w,h,y]=rings[j],next=[]
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6
        next.push([x+Math.cos(a)*w,y+Math.sin(a)*h,z])
      }
      if(prev)for(let k=0;k<12;k++){
        const l=(k+1)%12
        face(col[j-1],prev[k],prev[l],next[l],next[k])
      }
      prev=next
    }
  }
  hull(0,[[-9.4,.01,.02,0],[-6,.59,.62,.01],[-3,1.04,.93,.12],[.4,1.86,1.04,.07],[4.8,1.62,.6,0],[7,.14,.18,-.25]],[0,2,2,1,0])
  hull(0,[[-6,.05,.05,.57],[-4.2,.54,.59,.87],[-3.1,.6,.6,.94],[-1,.1,.08,1.04]],[6,5,6])
  for(const side of [-1,1]){
    const x=side*1.03
    hull(x,[[-3.3,.04,.12,-.31],[-2.35,.72,.71,-.21],[1.4,.92,.94,-.12],[4.9,.84,.75,-.14],[5.1,.89,.81,-.14],[6.55,.72,.69,-.14],[6.57,.65,.62,-.14],[6.58,.01,.01,-.14]],[5,0,1,5,0,2,7])
    function wing(a,b,c,d,col){
      const v=[a,b,c,d].map(([x,y,z])=>[x*side,y,z])
      face(col,...v)
      const bottom=v.map(([x,y,z])=>[x,y-.13,z])
      face(0,...bottom)
      for(let j=0;j<4;j++){const t=(j+1)%4;face(j===0?3:0,v[j],v[t],bottom[t],bottom[j])}
    }
    wing([.64,.17,-4.7],[6.95,.04,2.3],[6.63,.04,3.79],[.75,.17,3.36],1)
    face(2,[.9*side,.19,-4.1],[6.6*side,.08,2.23],[4.92*side,.13,2.19],[2*side,.21,-.4])
    face(4,[5.68*side,.16,.99],[6.97*side,.13,2.29],[6.63*side,.13,3.8],[5.85*side,.14,3.73])
    wing([1.1,.2,2.1],[4.43,.38,5.97],[4.09,.39,7.03],[1,.19,6.33],2)
    wing([.8,.31,-3.9],[2.72,.35,-2.1],[2.64,.35,-1.49],[.71,.3,-2.06],0)
    const v=(x,y,z)=>[side*x,y,z]
    face(5,v(1.25,.51,1.35),v(2.43,3.15,4.29),v(2.43,3.15,5.67),v(1.36,.48,5.29))
    face(4,v(2.17,2.51,3.54),v(2.49,3.18,4.28),v(2.49,3.18,5.78),v(2.23,2.51,5.67))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

const point=new T.Vector3(),ahead=new T.Vector3(),axis=new T.Vector3()
function path(out,i,t,menu,clock){
  if(menu){
    // A held formation shot. Negative t samples the turn behind each jet.
    const x=(i?40:16)+2*Math.sin(clock*.27+i)
    const y=1420+(i?24:5)+1.2*Math.sin(clock*.48+i)
    return out.set(x-t*(i?.39:.58)-.0017*t*t,y-t*(i?.04:.018)-.00078*t*t,-(i?211:137)-t)
  }
  const u=t-(i?1.15:.70), side=i?1:-1
  const climb=Math.max(u-1.35,0)
  // Independent world-space flight, so the pilot can turn away from the formation.
  return out.set(side*(18.5+u*5+climb*climb*2.6)+Math.sin(u*.63)*8,
    1415-i*6-20*u+climb*climb*8, -(i?57:35)-u*192-6*u*u)
}
function roll(i,t,menu){
  return menu ? .52+Math.sin(.36*t+i)*.1+i*.18 : (i?1:-1)*(.15+.66*Math.sin(Math.min(3.14,Math.max(0,t-1)*.57)))
}
const trailVert=`
attribute vec3 tangent;
attribute vec2 ribbon;
varying vec3 tc;
void main(){
  vec3 span=cross(tangent,cameraPosition-position);
  span*=inversesqrt(max(dot(span,span),.00001));
  tc=vec3(uv,ribbon.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(position+span*(uv.x*ribbon.x),1.);
}`
const trailFrag=`
varying vec3 tc;
uniform float fade;
uniform float clock;
void main(){
  float u=tc.y;
  float wake=tc.z;
  float dist=abs(tc.x+.055*sin(u*29.-clock*2.3)+.035*sin(u*52.1-clock*5.));
  float weight=1.-smoothstep(.05,.95,dist);
  float soft=1.-smoothstep(.30,1.,u);
  float alpha=weight*soft*fade*mix(.8,.52,wake);
  gl_FragColor=vec4(mix(vec3(.77,.86,.95),vec3(1.),weight),alpha);
}`
const glowVert=`
varying vec2 tc;
void main(){
  tc=uv;
  vec4 p=viewMatrix*vec4(position,1.);
  p.xy+=uv*2.45;
  gl_Position=projectionMatrix*p;
}`
const glowFrag=`
varying vec2 tc;
uniform float fade;
uniform float clock;
void main(){
  float r=length(tc);
  vec3 fire=mix(vec3(1.,.26,.05),vec3(1.,.92,.61),1.-smoothstep(.08,.31,r));
  float strength=1.-smoothstep(.17,.33,r)+.38*(1.-smoothstep(.2,1.,r));
  gl_FragColor=vec4(fire,fade*strength*(.93+.07*sin(clock*53.)));
}`
function sheet(scene,glow,uniforms,n){
  const verts=glow?4:6*n, g=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(verts*2*3),3).setUsage(T.DynamicDrawUsage)
  const tangent=new T.BufferAttribute(new Float32Array(verts*2*3),3).setUsage(T.DynamicDrawUsage)
  const uv=[],ribbon=[],index=[]
  for(let i=0;i<verts;i++){
    const r=glow?2:n, t=(i%r)/(r-1), j=i*2
    const wing=Math.floor(i/r)%3===0?0:1
    for(const a of [-1,1]){
      uv.push(a,glow?t*2-1:t)
      ribbon.push((wing?.24:1.45)+t*(wing?.95:4.2),wing)
    }
    if(i%r!==r-1)index.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  g.setAttribute('position',pos)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(!glow){
    g.setAttribute('ribbon',new T.Float32BufferAttribute(ribbon,2))
    g.setAttribute('tangent',tangent)
  }
  g.setIndex(index)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms,vertexShader:glow?glowVert:trailVert,fragmentShader:glow?glowFrag:trailFrag,
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    blending:glow?T.AdditiveBlending:T.NormalBlending
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=glow?3:2
  scene.add(mesh)
  return {mesh,pos,tangent}
}
export function makeEscort(scene){
  const geo=airframe(),mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const jets=[new T.Mesh(geo,mat),new T.Mesh(geo,mat)]
  scene.add(...jets)
  const n=34,uniforms={fade:{value:1},clock:{value:0}}
  const streaks=sheet(scene,false,uniforms,n),fire=sheet(scene,true,uniforms,n)
  const direction=new T.Vector3(),tilt=new T.Quaternion()
  const update=(s,time,menu)=>{
    const t=menu?0:time
    const visible=t<12
    for(const jet of jets)jet.visible=visible
    fire.mesh.visible=streaks.mesh.visible=visible
    if(!visible)return
    uniforms.clock.value=time
    uniforms.fade.value=Math.min(1,(12-t)*.5)
    mat.transparent=t>10;mat.opacity=uniforms.fade.value;mat.forceSinglePass=true
    for(let i=0;i<2;i++){
      const jet=jets[i]
      path(jet.position,i,t,menu,time)
      path(ahead,i,t+.01,menu,time)
      direction.subVectors(ahead,jet.position).normalize()
      jet.rotation.set(Math.asin(direction.y),Math.atan2(-direction.x,-direction.z),roll(i,time,menu),'YXZ')
      for(let side=0;side<2;side++){
        point.set(side?1.03:-1.03,-.14,6.65).applyQuaternion(jet.quaternion).add(jet.position)
        for(let k=0;k<4;k++)fire.pos.setXYZ((i*2+side)*4+k,point.x,point.y,point.z)
      }
      for(let k=0;k<n;k++){
        const back=k/(n-1)
        const u=t-(menu?142:Math.min(4.1,.81+t*.41))*back
        path(point,i,u,menu,time)
        path(ahead,i,u+.011,menu,time)
        direction.subVectors(ahead,point).normalize()
        tilt.setFromEuler(jet.rotation)
        if(!menu){
          axis.set(1,0,0).applyQuaternion(jet.quaternion)
          tilt.setFromAxisAngle(direction,roll(i,t,false)-roll(i,u,false))
          axis.applyQuaternion(tilt)
        }else axis.set(1,0,0).applyQuaternion(tilt)
        for(let strip=0;strip<3;strip++){
          const span=strip===0?0:(strip===1?-6.8:6.8)
          const end=strip===0?7:3.5
          ahead.copy(point).addScaledVector(axis,span).addScaledVector(direction,-end)
          const j=((i*3+strip)*n+k)*2
          for(let m=j;m<j+2;m++){
            streaks.pos.setXYZ(m,ahead.x,ahead.y,ahead.z)
            streaks.tangent.setXYZ(m,direction.x,direction.y,direction.z)
          }
        }
      }
    }
    fire.pos.needsUpdate=streaks.pos.needsUpdate=streaks.tangent.needsUpdate=true
  }
  update.dispose=()=>{
    scene.remove(...jets,fire.mesh,streaks.mesh)
    geo.dispose();mat.dispose()
    for(const fx of [fire,streaks]){fx.mesh.geometry.dispose();fx.mesh.material.dispose()}
  }
  return update
}
