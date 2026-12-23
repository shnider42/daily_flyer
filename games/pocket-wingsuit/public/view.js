import * as T from 'three'
import {makeSky} from './sky.js'
import {makePilot} from './pilot.js'
import {landscape} from './landscape.js'
import {makeEscort} from './escort.js'
import {mix,smooth,clamp,pad} from './flight.js'
const vec=()=>new T.Vector3()

function markers(scene,course){
  const g=new T.Group()
  const main=new T.MeshBasicMaterial({side:T.DoubleSide,color:0x88ffdf,transparent:true,depthWrite:false,fog:false})
  const line=new T.MeshBasicMaterial({side:T.DoubleSide,color:0xf4fff1,transparent:true,depthWrite:false})
  const outer=new T.MeshBasicMaterial({side:T.DoubleSide,color:0x00363f,transparent:true,depthWrite:false,opacity:.55})
  const edge=new T.RingGeometry(.97,1.009,94)
  g.add(new T.Mesh(edge,outer),new T.Mesh(new T.RingGeometry(.981,1,94),main))
  for(let i=0;i<4;i++){
    const tick=new T.Mesh(new T.RingGeometry(.944,1.018,5,1,i*Math.PI/2-.087,.174),line)
    g.add(tick)
  }
  const future=new T.Mesh(edge,line.clone())
  future.material.opacity=.3
  scene.add(g,future)
  const beacon=new T.Mesh(new T.CylinderGeometry(14,15,550,24,1,true),new T.MeshBasicMaterial({color:0x69ffe0,transparent:true,opacity:.26,side:T.DoubleSide,depthWrite:false}))
  beacon.position.set(0,307,-pad.d);scene.add(beacon)
  function place(group,m){
    group.visible=!!m
    if(m){group.position.set(m.x,m.y,-m.d);group.scale.setScalar(m.r)}
  }
  return (s,menu)=>{
    const show=!menu&&s.phase==='fly',m=show&&course.gates[s.next]
    place(g,m);place(future,show&&course.gates[s.next+1])
    if(m){
      const opacity=clamp((m.d-s.d)/24,0,1)
      main.opacity=opacity*.88;line.opacity=opacity;outer.opacity=opacity*.6
    }
    beacon.visible=!menu&&(s.next>=8||s.phase==='chute')&&s.d<pad.d-210
  }
}
function ribbons(scene,root){
  const buffer=[]
  for(const side of [-1,1]){
    const pos=new T.BufferAttribute(new Float32Array(24*6),3)
    const g=new T.BufferGeometry(),idx=[]
    for(let i=0;i<23;i++){const a=i*2;idx.push(a,a+1,a+2,a+2,a+1,a+3)}
    g.setIndex(idx);g.setAttribute('position',pos)
    const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0xdafcff,side:T.DoubleSide,transparent:true,opacity:.38,depthWrite:false}))
    m.frustumCulled=false;scene.add(m)
    buffer.push({pos,m,side,v:vec()})
  }
  let last=0
  return (s,menu,helmet)=>{
    for(const {pos,m,side,v} of buffer){
      m.visible=s.phase==='fly'&&!helmet
      if(!m.visible)continue
      const a=pos.array
      root.localToWorld(v.set(side*.942,.028,.125))
      if(menu||s.time<=last||s.time-last>.14){
        for(let j=0;j<24;j++){
          const f=j*.16
          pos.setXYZ(j*2,v.x+.023+side*f*.44,v.y+.085*f+.075*Math.sin(f*2),v.z+f)
          pos.setXYZ(j*2+1,v.x-.023+side*f*.44,v.y+.085*f+.075*Math.sin(f*2),v.z+f)
        }
      }else{
        a.copyWithin(6,0,-6)
        pos.setXYZ(0,v.x+.02,v.y+.03,v.z)
        pos.setXYZ(1,v.x-.02,v.y-.03,v.z)
      }
      m.material.opacity=menu?.26:clamp(.26+(s.speed-50)*.007,.08,.65)
      pos.needsUpdate=true
    }
    last=s.time
  }
}
export function display(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
  const camera=new T.PerspectiveCamera(65,1,.09,15500)
  const v=vec()
  let scene,sky,pilot,marks,streaks,escort,shadow,quality='auto',budget=1360000
  let width=1,height=1,sample=[],bankCam=0,last=0,draws=0
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight
    camera.aspect=width/height;camera.updateProjectionMatrix()
    const r=Math.min(devicePixelRatio||1,2,Math.sqrt(budget/(width*height)))
    renderer.setSize(Math.floor(width*r),Math.floor(height*r),false)
  }
  function settings(q){
    quality=q;budget=q==='low'?460800:q==='high'?3686400:width<800?840000:1360000
    sample=[];resize()
  }
  function adjust(ms){
    if(quality!=='auto'||ms<1)return
    sample.push(Math.min(ms,300))
    if(sample.length>=8&&budget>230400){
      const recent=sample.slice(-8)
      if(recent.filter(v=>v>80).length>=5){
        budget=recent.filter(v=>v>140).length>=4?230400:Math.max(230400,budget*.54)
        sample=[];resize();return
      }
    }
    if(sample.length<75)return
    const mean=sample.reduce((a,b)=>a+b)/sample.length
    sample=[]
    const before=budget
    if(mean>31)budget=Math.max(230400,budget*.7)
    if(mean<18.6)budget=Math.min(width<800?1140000:2000000,budget*1.1)
    if(before!==budget)resize()
  }
  function setup(s){
    if(scene){
      sky.dispose();escort.dispose()
      scene.traverse(o=>{
        o.geometry?.dispose()
        o.material?.map?.dispose()
        o.material?.dispose()
        if(o.isInstancedMesh)o.dispose()
      })
    }
    const i=s.course.i
    scene=new T.Scene()
    sky=makeSky(scene,i)
    scene.fog=new T.FogExp2(sky.fogColor,[.00031,.00035,.000285][i])
    const fill=new T.HemisphereLight(0xe1f3ff,i===1?0xd99065:0xabc7f2,1.83)
    const key=new T.DirectionalLight(i===0?0xfff4df:0xffd9b3,2.1)
    key.position.set(-6,6,-4)
    const rim=new T.DirectionalLight(0xfff7d7,1.15);rim.position.copy(sky.sunDir)
    scene.add(key,fill,rim)
    landscape(scene,s.world,s.course)
    pilot=makePilot();scene.add(pilot.root)
    escort=makeEscort(scene)
    marks=markers(scene,s.course);streaks=ribbons(scene,pilot.root)
    shadow=new T.Mesh(new T.CircleGeometry(1.1,16),new T.MeshBasicMaterial({color:0x0b1121,transparent:true,opacity:.36,depthWrite:false}))
    shadow.rotation.x=-Math.PI*.5;scene.add(shadow)
  }
  function project(x,y,d){
    v.set(x,y,-d).applyMatrix4(camera.matrixWorldInverse)
    const back=v.z>=-.05
    if(back)v.z=-.1
    v.applyMatrix4(camera.projectionMatrix)
    return {x:width*(1+v.x)*.5,y:height*(1-v.y)*.5,back}
  }
  function draw(s,time,menu,helmet=false,steady=false){
    const portrait=width<height*.98
    const ratio=width/height
    const crash=s.phase==='crash',fall=crash?s.fall:0
    const dt=clamp(time-last,0,.1);last=time
    const o=s.open
    const t=steady&&menu?0:time
    const first=helmet&&!menu&&!crash&&s.phase==='fly'
    const root=pilot.root
    const bob=menu?.075*Math.sin(t*.74):0
    const bank=menu?-.35+.09*Math.sin(t*.65):s.bank
    const yaw=menu?-.13:s.yaw
    const pitch=menu?-.32:s.pitch
    root.position.set(s.x,s.y+bob,-s.d)
    root.rotation.set(pitch+fall*5,-yaw+fall*2.1,-bank+fall*4.2,'YXZ')
    root.visible=!first
    pilot.update({time:t,bank,pitch,open:o,crash:crash?fall:-1,flare:s.flare,tuck:s.tuck})
    const lens=menu?62:mix(68+clamp((s.speed-42)*.32,-3,16),63,o)
    camera.fov=lens
    if(first)camera.fov+=9
    camera.updateProjectionMatrix()
    let camPitch=menu?-.245:mix(s.pitch+.06,-.382,o)
    let camYaw=menu?0:s.yaw
    let angle=menu?(portrait?-.35:-.466):camPitch-(portrait?.242:.256)

    let r=menu?(portrait?4.26:3.63):mix(portrait?6.4:5.15,portrait?14:10,o)
    if(crash){r=5+fall*5;angle=-.37;camPitch=-.31;camYaw=s.yaw+.32*fall}
    if(menu||s.phase==='land')bankCam=0
    else bankCam=mix(bankCam,-bank*(steady?.055:first?.62:.28),1-Math.exp(-5*dt))
    const shift=menu&&!portrait?Math.min(2.05,ratio*.81):0
    const lookZ=Math.cos(angle)*r
    camera.position.set(s.x-Math.sin(camYaw)*lookZ-shift,s.y-Math.sin(angle)*r+o*.61,-s.d+Math.cos(camYaw)*lookZ)
    if(first)camera.position.set(s.x+.36*Math.sin(camYaw),s.y+.24,-s.d-.36*Math.cos(camYaw))
    if(!first){
      const h=s.world.height(camera.position.x,-camera.position.z)
      camera.position.y=Math.max(h+.65,camera.position.y)
    }
    if(!steady&&!menu&&s.phase==='fly'){
      const buffet=smooth(59,9,s.clearance)*.008+s.tuck*.002
      camPitch+=Math.sin(time*97)*buffet
    }
    camera.rotation.set(camPitch,-camYaw,menu?.055:bankCam,'YXZ')
    camera.updateMatrixWorld()
    shadow.visible=s.clearance<26&&!menu
    if(shadow.visible){
      shadow.position.set(s.x,s.world.height(s.x,s.d)+.69,-s.d)
      shadow.material.opacity=(1-s.clearance/26)*.4
    }
    marks(s,menu);sky.update(camera,t);escort(s,t,menu);streaks(s,menu,first)
    renderer.render(scene,camera)
    draws=renderer.info.render.calls
  }
  resize()
  return {setup,draw,project,resize,settings,adjust,camera,stats:()=>({width:canvas.width,height:canvas.height,draws,triangles:renderer.info.render.triangles})}
}
