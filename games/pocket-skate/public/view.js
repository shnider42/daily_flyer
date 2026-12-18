import * as T from './three.module.js'
import {addScenery,themes} from './scenery.js'
import {addPark} from './parkart.js'
import {createRider} from './rider.js'
import {clamp,world} from './parks.js'
import {wrap} from './run.js'
const {PI,cos,sin,max,min}=Math
const vec=(x,y,z)=>new T.Vector3(x,y,z)
function flat(col){return new T.MeshBasicMaterial({color:col})}
function piece(parent,geometry,material,x,y,z){
 const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m
}
function letterTexture(char){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d')
 ctx.fillStyle='#101322';ctx.font='italic 900 111px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.fillText(char,60,70)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
}
function makeItem(item,scene){
 const m=new T.Group();m.name='pickup';scene.add(m)
 m.position.set(item.x,item.y,item.z)
 const box=(x,y,z,w,h,d,c)=>piece(m,new T.BoxGeometry(w,h,d),flat(c),x,y,z)
 if(item.type==='letter'){
   const c=piece(m,new T.CylinderGeometry(.456,.456,.095,8),flat('#151826'),0,0,0)
   c.rotation.x=PI/2
   const b=piece(m,new T.CylinderGeometry(.416,.416,.112,8),flat('#e0ff36'),0,0,0);b.rotation.x=PI/2
   piece(m,new T.PlaneGeometry(.72,.72),new T.MeshBasicMaterial({map:letterTexture(item.label),transparent:true}),0,0,.061)
 }else if(item.type==='cone'){
   box(0,-.37,0,.55,.06,.55,'#202234')
   const cone=(y,a,b,h,c)=>piece(m,new T.CylinderGeometry(a,b,h,8),new T.MeshLambertMaterial({color:c}),0,y,0)
   cone(-.18,.144,.227,.34,'#ff461d');cone(.057,.106,.144,.135,'#fff6ed');cone(.214,.05,.106,.18,'#ff461d')
 }else{
   box(0,0,0,1.04,.61,.19,'#181727')
   box(0,.04,.1,.9,.38,.03,'#ff487c')
   for(const x of [-.29,.29]){
    piece(m,new T.CylinderGeometry(.112,.112,.05,12),flat('#191829'),x,.046,.12).rotation.x=PI/2
    piece(m,new T.CylinderGeometry(.053,.053,.05,10),flat('#fff8ee'),x,.046,.134).rotation.x=PI/2
   }
   box(0,-.22,.1,.62,.08,.05,'#fcffff')
 }
 return m
}
function clear(scene){
 const assets=new Set()
 scene.traverse(o=>{
  if(o.geometry)assets.add(o.geometry)
  if(o.material)for(const m of [o.material].flat()){assets.add(m);if(m.map)assets.add(m.map)}
  o.shadow?.dispose()
 })
 assets.forEach(a=>a.dispose());scene.clear()
}
export async function makeView(canvas){
 let gl,compat=false
 const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'})||canvas.getContext('webgl',{alpha:false,antialias:true})
 if(context)gl=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false})
 else {compat=true;gl=(await import('./compat.js')).software(canvas)}
 gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap
 const camera=new T.PerspectiveCamera(51,1,.065,530)
 let scene,park,scenery,props,rider,items,shadow,light,time=0,riderId,follow=0,fly=0,aimY=0,particles=[],spark,lights,previous
 let viewport={w:0,h:0},quality=1,camMode=0,reset=true,slow=0,autoLow=false
 function size(menu,dt){
  if(!menu && dt>0 && quality===1 && !compat){
    slow=clamp(slow+(dt>.042?1:-.65),0,18)
    if(slow>=16)autoLow=true
  }
  const level=autoLow&&!menu&&quality===1?0:quality
  const w=innerWidth,h=innerHeight
  if(w!==viewport.w||h!==viewport.h||viewport.quality!==level){
    viewport={w,h,quality:level}
    const scale=level===2?2:level===0?.92:1.45
    gl.setPixelRatio(min(window.devicePixelRatio||1,scale,Math.sqrt((level===2?3400000:level===0?570000:1900000)/w/h)))
    gl.setSize(w,h,false)
    gl.shadowMap.enabled=level!==0
  }
  camera.aspect=w/h
 }
 function select(i){
   rider?.destroy();riderId=i;rider=createRider(scene,i)
 }
 function load(level,i){
   if(scene)clear(scene)
   rider=null;park=level;scene=new T.Scene();reset=true
   const theme=themes[park.id]
   scene.background=new T.Color(theme.sky);scene.fog=new T.Fog(theme.fog,50,225)
   scene.userData.park=park
   scene.add(new T.HemisphereLight(theme.ambient,park.id===2?'#efd3fd':'#ffdccc',1.85))
   light=new T.DirectionalLight(theme.sun,park.id===2?1.4:2.04)
   light.position.set(35,55,25);light.castShadow=true
   light.shadow.mapSize.set(1024,1024)
   Object.assign(light.shadow.camera,{left:-20,right:20,bottom:-20,top:20,near:.1,far:130})
   light.shadow.normalBias=.025;light.shadow.bias=-.00022
   scene.add(light,light.target)
   scenery=addScenery(scene,park.id)
   props=addPark(scene,park)
   items=park.items.map(item=>makeItem(item,scene))
   shadow=piece(scene,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:'#211832',transparent:true,opacity:.25,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),0,0,0)
   shadow.rotation.x=-PI/2;shadow.name='contact'
   spark=Array.from({length:32},(_,i)=>piece(scene,new T.BoxGeometry(.04,.04,.14),flat(['#ffb71f','#fff9cb','#fff85e','#ff6643'][i%4]),0,0,0))
   spark.forEach(m=>m.visible=false);particles=[]
   previous=null
   lights=Array.from({length:2},(_,i)=>{
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.BufferAttribute(new Float32Array(28*6),3))
     const indices=[]
     for(let n=0;n<54;n+=2)indices.push(n,n+1,n+2,n+2,n+1,n+3)
     g.setIndex(indices)
     const trail=new T.Mesh(g,new T.MeshBasicMaterial({color:i?'#ff389d':'#14f6ff',side:T.DoubleSide}))
     trail.frustumCulled=false;scene.add(trail);return trail
   })
   select(i)
 }
 function spray(p,n=12){
   for(let i=0;i<n;i++){
    const m=spark.find(m=>!m.visible)
    if(!m)break
    m.visible=true;m.position.set(p.x,p.y+.15,p.z)
    m.rotation.set(Math.random()*4,Math.random()*5,Math.random()*7)
    particles.push({m,t:.14+Math.random()*.24,v:vec(Math.random()*6-3-p.vx*.27,Math.random()*4,Math.random()*6-3-p.vz*.27)})
   }
 }
 function draw(run,menu,dt,spin=0){
   size(menu,dt);time+=dt
   const {w,h}=viewport,aspect=w/h,portrait=aspect<.86
   const p=menu?{...park.spawn,menu:true,ground:true,floor:park.floor,speed:0,lean:0,land:0,phase:0,charge:0,pitch:0,yaw:-2.03+spin}:run.p
   scene.userData.player=p;scene.userData.menu=menu;scene.userData.found=run?.found
   scenery?.(time)
   rider.update(p,dt,time)
   const floor=park.floor(p.x,p.z)
   shadow.visible=!p.bail
   shadow.position.set(p.x,floor+.012,p.z)
   shadow.rotation.set(-PI/2,run?.heading||p.yaw,0,'YXZ')
   shadow.scale.set(menu?.47:.36,.68,1)
   shadow.material.opacity=.27/(1+max(0,p.y-floor))
   const newRun=run!==previous
   for(let i=0;i<lights.length;i++){
     const obj=lights[i],xyz=obj.geometry.attributes.position,a=xyz.array
     const on=!menu&&!!p.extras?.[2]&&!p.bail
     obj.visible=on
     if(!on)continue
     const l=i?.145:-.145,tx=p.x+l*cos(run.heading),tz=p.z-l*sin(run.heading)
     if(newRun||Math.hypot(a[0]-tx,a[2]-tz)>2){
       for(let j=0;j<xyz.count;j++)xyz.setXYZ(j,tx,p.y+.09,tz)
     }else if(dt>0){
       a.copyWithin(6,0,-6)
       xyz.setXYZ(0,tx,p.y+.09,tz);xyz.setXYZ(1,tx+.043*cos(run.heading),p.y+.134,tz-.043*sin(run.heading))
     }
     xyz.needsUpdate=true
   }
   previous=run
   for(let i=0;i<items.length;i++){
     const m=items[i],item=park.items[i]
     m.visible=!menu&&!run.found.has(i)
     if(item.type==='cone'){
       if(newRun||menu||!run.found.has(i)){
         m.kick=null;m.rotation.set(0,0,0);m.position.set(item.x,item.y,item.z)
       }else{
         // Let the cone tumble forward, bounce and come to rest on its side.
         m.visible=true
         if(!m.kick){
           const side=(item.x-p.x)*3
           m.kick={v:vec(p.vx*.84+side,3.6+p.speed*.22,p.vz*.85-1.4),life:0,spin:5+i}
         }
         const kick=m.kick
         if(kick.life<2.5){
           kick.life+=dt;kick.v.y-=18*dt
           m.position.addScaledVector(kick.v,dt)
           m.rotation.x+=dt*kick.spin;m.rotation.z+=dt*kick.spin*.44
           const floor=park.floor(m.position.x,m.position.z)+.2
           if(m.position.y<floor){
             m.position.y=floor;kick.v.y=Math.abs(kick.v.y)*.44
             kick.v.x*=.77;kick.v.z*=.77;kick.spin*=.74
             if(kick.spin<1.3){m.rotation.set(Math.PI*.49,kick.life+i,0);kick.life=3}
           }
         }
       }
     }else{
       m.position.y=item.y+.118*sin(time*3+item.x)
       m.quaternion.copy(camera.quaternion);m.rotateY(.41*sin(time*3+i));m.rotateZ(.08*sin(time*2))
     }
   }
   if(p.grind&&!p.bail&&dt>0&&!menu)spray(p,1)
   for(let i=particles.length-1;i>=0;i--){
    const s=particles[i];s.v.y-=12*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.x+=dt*7
    if((s.t-=dt)<0||menu){s.m.visible=false;particles.splice(i,1)}
   }
   camera.clearViewOffset()
   if(menu){
     const portraitMenu=aspect<.87
     const distance=portraitMenu?4.67:3.67
     const dx=.222+.012*sin(time*.35)
     camera.fov=portraitMenu?51:40
     camera.position.set(dx*distance,1.28,27+distance*cos(dx))
     camera.lookAt(0,.93,27)
     camera.setViewOffset(w,h,-w*(portraitMenu?.186:.163),h*(portraitMenu?.144:-.032),w,h)
     reset=true
   }else{
     const angle=run.heading
     if(reset){follow=angle;aimY=p.y;fly=0;reset=false}
     const target=camMode===1?angle+.45:angle
     follow+=wrap(target-follow)*(1-Math.exp(-dt*(run.air?.vert?3.5:7.55)))
     const airY=run.air?.y??p.y
     aimY+=((p.y*.67+airY*.33)-aimY)*(1-Math.exp(-dt*8.8))
     fly+=((p.bail?1:0)-fly)*(1-Math.exp(-dt*6))
     const far=camMode===1?10.6:camMode===2?4.05:5.8
     const distance=far+(portrait?.8:0)+p.speed*.047
     const height=camMode===1?11.1:camMode===2?2.07:3.67
     const lead=camMode===2?1.15:camMode===1?2.4:2.12
     const chase=fly*.48
     camera.fov=camMode===1?46:portrait?61:54
     camera.position.set(p.x+sin(follow)*(distance-chase*p.speed),aimY+height+fly*1.6,p.z+cos(follow)*(distance-chase*p.speed))
     camera.lookAt(p.x-sin(follow)*(lead+chase*p.speed),aimY+.68,p.z-cos(follow)*(lead+chase*p.speed))
     if(portrait)camera.setViewOffset(w,h,0,h*.055,w,h)
   }
   camera.updateProjectionMatrix();camera.updateMatrixWorld()
   light.target.position.set(p.x,p.y,p.z)
   light.position.set(35+p.x,55+p.y,25+p.z)
   props?.(p,camera)
   gl.render(scene,camera)
 }
 return {draw,load,select,spray,compat,settings(o){if(quality!==o.quality){slow=0;autoLow=false}quality=o.quality;camMode=o.camera},reset(){reset=true}}
}
