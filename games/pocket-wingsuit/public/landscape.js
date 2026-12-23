import * as T from 'three'
import {noise} from './ground.js'
import {smooth,mix,clamp,random,pad,center} from './flight.js'
const C=h=>new T.Color(h)
function tile(i,windows=false){
  const n=256,bytes=new Uint8Array(n*n*4),rnd=random(6285+i)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=(y*n+x)*4
    if(windows){
      const lit=rnd()
      const val=(x%16<3||y%12<3)?55:noise((x>>4)*4.1,Math.floor(y/12)*1.37)>.73?245:102+lit*15
      bytes[k]=val;bytes[k+1]=val*1.02;bytes[k+2]=Math.min(255,75+val*.72)
    }else{
      const u=x*.093,v=y*.076
      const n=noise(u*.4,v*.51),r=noise(u+n*2.7,v*2)
      const grain=(rnd()-.5)*.29+(n-.5)*.22+(r-.5)*.23
      const stripe=i===1?.09*Math.sin(y*.25+2*n):0
      const val=clamp((.78+stripe+grain)*255,63,255)
      bytes[k]=val;bytes[k+1]=val;bytes[k+2]=val
    }
    bytes[k+3]=255
  }
  const t=new T.DataTexture(bytes,n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true
  return t
}
function add(scene,geo,mat){
  const mesh=new T.Mesh(geo,mat)
  scene.add(mesh);return mesh
}
function ring(scene,x,y,d,r1,r2,color){
  const g=new T.RingGeometry(r1,r2,80)
  const mesh=add(scene,g,new T.MeshBasicMaterial({color,side:T.DoubleSide}))
  mesh.position.set(x,y,-d);mesh.rotation.x=-Math.PI/2
  return mesh
}
function terrain(scene,world,i){
  const {xs,nx,nz,dz,z0,heights:h,channels}=world
  const points=new Float32Array(h.length*3),colors=points.slice(),uv=new Float32Array(h.length*2)
  const indices=[]
  const low=C([0x466753,0xb56543,0x4b566e][i]),rock=C([0x657583,0xc4774f,0x3a425d][i])
  const ice=C(0xdbe6f1),warm=C([0xf9f2dc,0xffbf82,0xf09985][i]),shade=C([0x254366,0x713840,0x202446][i])
  const col=new T.Color(),sun=new T.Vector3(-.79,.56,-.24).normalize()
  const normal=new T.Vector3()
  for(let j=0;j<nz;j++){
    const d=j*dz+z0
    for(let k=0;k<nx;k++){
      const a=j*nx+k,x=xs[k],y=h[a]
      const left=Math.max(0,k-1),right=Math.min(nx-1,k+1)
      const b=(h[j*nx+right]-h[j*nx+left])/(xs[right]-xs[left])
      const f=(h[Math.min(a+nx,h.length-1)]-h[Math.max(a-nx,0)])/(dz*2)
      normal.set(-b,1,f).normalize()
      const diffuse=Math.max(0,sun.dot(normal))
      const side=Math.abs(x-channels[j])
      const n=noise(x*.022,d*.014),q=noise(x*.0052,d*.0064)
      const snow=smooth(875,1680,y+(normal.y-.68)*1380+q*360+n*95)
      col.copy(low).lerp(rock,clamp((1-normal.y)*3+q*.34,0,1))
      if(i===0){
        if(y<42&&side<490)col.lerp(C(0x758572),.6)
        if(side<54&&y>180)col.lerp(C(0x82bbd3),.52)
        col.lerp(ice,snow)
      }
      if(i===1){
        col.lerp(warm,.22+.17*Math.sin(y*.17+q*3)+.12*n)
        col.multiplyScalar(.86+.13*Math.sin(y*.38+n))
      }
      if(i===2)col.lerp(warm,.13*q)
      let shadow=0
      for(const dist of [26,65,130,245,475,770]){
        const a=world.height(x-dist,d+.3*dist)-y
        shadow=Math.max(shadow,smooth(.41,.89,a/dist))
        if(shadow>=.99)break
      }
      col.multiplyScalar((.43+1.05*diffuse)*(.84+.2*q+.15*n)*(1-.57*shadow))
      col.lerp(shade,(1-diffuse)*.19+shadow*.32)
      if(i===0&&y<14)col.set(0x1a7580)
      if(i===2&&y<6)col.set(0x313754)
      col.toArray(colors,a*3);points.set([x,y,-d],a*3)
      uv.set([(x+.46*y)/124,(d+.67*y)/119],a*2)
      if(k<nx-1&&j<nz-1)indices.push(a,a+1,a+nx,a+nx,a+1,a+1+nx)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(points,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.setIndex(indices)
  add(scene,geo,new T.MeshBasicMaterial({map:tile(i),vertexColors:true}))
  // Thin turquoise glacial meltwater or the shadow of a riverbed runs down the valley.
  if(i!==2){
    const verts=[],idx=[],cols=[]
    for(let j=0;j<386;j++){
      const d=j*10,x=center(i,d)+32*Math.sin(.008*d)+21*Math.cos(.015*d)
      const w=(i===0?13:7)*(1+Math.sin(d/117)*.33)
      for(let k=0;k<5;k++){
        const px=x+(k-2)*w*.5
        verts.push(px,world.height(px,d)+1.8,-d)
        C(k===0||k===4?(i===0?0xd1e4df:0xcf966a):(i===0?0x3facc3:0x559598)).multiplyScalar(.78+.19*noise(x,d)).toArray(cols,cols.length)
        const a=j*5+k
        if(j>0&&k<4)idx.push(a-5,a-4,a,a,a-4,a+1)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(cols,3))
    geo.setIndex(idx);add(scene,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  }
  if(i!==1){
    const sea=add(scene,new T.PlaneGeometry(14500,13000),new T.MeshBasicMaterial({color:i===0?0x267a8a:0x49446c,map:tile(0)}))
    sea.material.map.repeat.set(42,280);sea.position.set(0,i===2?3.45:8.4,-4300);sea.rotation.x=-Math.PI/2
  }
}
function trees(scene,world,i){
  if(i!==0)return
  const rng=random(3718),o=new T.Object3D()
  const tree=new T.BufferGeometry()
  tree.setAttribute('position',new T.Float32BufferAttribute([-1,-.5,0,1,-.5,0,0,.5,0,0,-.5,-1,0,-.5,1,0,.5,0],3))
  const fir=new T.InstancedMesh(tree,new T.MeshBasicMaterial({side:T.DoubleSide}),5400)
  let n=0
  for(let j=0;j<16000&&n<5400;j++){
    const d=460+rng()*4090,x=center(i,d)+(rng()-.5)*1740,y=world.height(x,d)
    if(y>1440||y<15||Math.hypot(x,d-pad.d)<192||Math.abs(x-center(i,d))<59||noise(x*.012,d*.009)<.44)continue
    const h=7+rng()*14
    o.position.set(x,y+h*.23,-d);o.scale.set(h*.21,h*1.43,h*.21);o.rotation.y=rng()*6;o.updateMatrix()
    fir.setMatrixAt(n,o.matrix);fir.setColorAt(n,C(0x10393a).lerp(C(0x4f715b),rng()*.61))
    n++
  }
  fir.count=n;scene.add(fir)
}
function structures(scene,course){
  const blocks=[],towers=[],light=[]
  function box(list,x,y,d,w,h,l,color){list.push({x,y,d,w,h,l,color})}
  for(const a of course.solids){
    const {x,y,d,w,h,l,type,tag}=a
    if(type==='tower'){
      box(towers,x,y,d,w,h,l,[0x8490c3,0xb8879f,0x777fac,0xd1a6b1,0x778db1][tag])
      box(blocks,x,y+h*.5,d,w+1,5,l+1,0x393750)
      const col=tag%2?0xffb793:0x6ac5ff
      box(light,x,y+h*.5-8,d,w+.5,2,l+.5,col)
      for(let q of [-1,1])box(blocks,x+q*w*.499,y,d,2,h,l+.5,0x534e69)
      box(light,x,y+h*.5+3,d,3,3,3,0xff563b)
    }else if(type==='arch'){
      box(blocks,x,y,d,w,h,l,0xb46744)
      for(let j=0;j<8;j++){
        const v=Math.sin(x+d+j)*.08
        box(blocks,x,y+h*(j-3.5)/8,d,w*(1.08+v),h/8,l*(1.08+v),j%2?0xb66946:0x94492f)
      }
    }else{
      box(blocks,x,y,d,w,h,l,0x445468)
      if(tag){
        box(blocks,x,y+8,d,w,3,l+4,0xaeb6b3)
        box(blocks,x,y-6,d,w,4,l+4,0xbc4c28)
        for(let j=-10;j<=10;j++){
          box(blocks,x+j*51,y+11,d,49,5,6,j%2?0xdee6e5:0xe24d25)
          box(light,x+j*51,y+8,d-l*.5,3.2,2.8,3.2,0xff7842)
        }
      }else box(blocks,x,y,d,w*.5,h,l+4,0x9da9ae)
    }
  }
  function render(list,material,windows){
    if(!list.length)return
    const geo=new T.BoxGeometry()
    if(windows){
      const uv=geo.attributes.uv
      for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j),uv.getY(j)*6)
    }
    const mesh=new T.InstancedMesh(geo,material,list.length)
    const tmp=new T.Object3D()
    list.forEach(({x,y,d,w,h,l,color},k)=>{
      tmp.position.set(x,y,-d);tmp.scale.set(w,h,l);tmp.updateMatrix()
      mesh.setMatrixAt(k,tmp.matrix);mesh.setColorAt(k,C(color))
    })
    scene.add(mesh)
  }
  render(blocks,new T.MeshLambertMaterial(),false)
  if(towers.length)render(towers,new T.MeshLambertMaterial({map:tile(2,true)}),true)
  render(light,new T.MeshBasicMaterial(),false)
}
export function landscape(scene,world,course){
  terrain(scene,world,course.i)
  trees(scene,world,course.i)
  structures(scene,course)
  // Drop zone markings are visible even at an oblique approach angle.
  const {x,y,d,r}=pad
  ring(scene,x,y+.2,d,0,r,0x344751)
  ring(scene,x,y+.36,d,r-8,r,0xff752f)
  ring(scene,x,y+.39,d,r-13,r-11,0xfaf4d5)
  ring(scene,x,y+.45,d,64,69,0xf9efe0)
  ring(scene,x,y+.53,d,22,47,0xfaffee)
  ring(scene,x,y+.57,d,0,20,0xff751e)
  for(let a=0;a<4;a++){
    const m=add(scene,new T.BoxGeometry(9,.4,92),new T.MeshBasicMaterial({color:0xe9f0e0}))
    m.position.set(Math.sin(a*1.571)*83,y+.48,-d+Math.cos(a*1.571)*83)
    m.rotation.y=a*1.571
  }
}
