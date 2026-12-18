// Canvas fallback for hardware with WebGL disabled. Use the same camera,
// skinned poses, park meshes and material atlases as the GPU renderer.
import * as T from './three.module.js'

const {min,max,floor,ceil,sqrt,abs}=Math
const srgb=Uint8Array.from({length:4096},(_,i)=>Math.round(255*(i<13?12.92*i/4095:1.055*(i/4095)**(1/2.4)-.055)))
const encode=v=>srgb[max(0,min(4095,4095*v|0))]
const rgb=(r,g,b)=>0xff000000|encode(r)|encode(g)<<8|encode(b)<<16
const curve=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const textures=new WeakMap()
function pixels(tex){
  if(!tex?.image?.getContext)return null
  const prev=textures.get(tex)
  if(prev?.version===tex.version)return prev
  const {width:w,height:h}=tex.image
  const rgba=tex.image.getContext('2d').getImageData(0,0,w,h).data
  const map={w,h,data:new Uint32Array(rgba.buffer),version:tex.version,repeat:tex.wrapS===T.RepeatWrapping}
  textures.set(tex,map)
  return map
}
function mix(a,b,t){
  const s=256-t
  return 0xff000000|((((a&0xff00ff)*s+(b&0xff00ff)*t)>>>8)&0xff00ff)|((((a&0xff00)*s+(b&0xff00)*t)>>>8)&0xff00)
}

export function software(canvas){
  const ctx=canvas.getContext('2d',{alpha:false})
  let w,h,dpr=1,image,frame,depth,near,far,tex,alpha,zWrite,lit,sky
  let casting=false
  let attr=new Float64Array(0)
  const vp=new T.Matrix4(),mvp=new T.Matrix4(),normal=new T.Matrix3()
  const direction=new T.Vector3(),proj=new T.Vector3(),nm=new T.Vector3()
  const shadowView=new T.Matrix4(),flatLight=new T.Matrix4()
  const front=[],back=[],glass=[],shadowMap={enabled:true}
  const clip=new Float64Array(32)
  const corner=()=>({x:0,y:0,d:0,u:0,v:0})
  const points=Array.from({length:4},corner)
  function setSize(width,height,style=true){
    // Bound CPU fill cost on high-DPI displays.
    const ratio=min(dpr,sqrt(510000/(width*height)))
    w=canvas.width=max(1,Math.round(width*ratio))
    h=canvas.height=max(1,Math.round(height*ratio))
    if(style){canvas.style.width=width+'px';canvas.style.height=height+'px'}
    image=ctx.createImageData(w,h)
    frame=new Uint32Array(image.data.buffer)
    depth=new Float32Array(w*h)
  }
  function horizon(camera){
    if(!sky){frame.fill(0xffeddab6);return}
    const {top,mid,horizon,sun,disk,glow}=sky
    const a=top.value,b=mid.value,c=horizon.value
    const m=camera.projectionMatrix.elements,up=camera.matrixWorld.elements
    const d=2/(h*m[5])
    for(let i=0;i<h;i++){
      const ry=(1+m[9])/m[5]-(i+.5)*d
      const k=(ry*up[5]-up[9])/sqrt(1+ry*ry)
      const s=curve((k+.05)/.24),t=curve((k-.05)/.49)
      const ca=t,cb=s*(1-t),cc=1-ca-cb
      frame.fill(rgb(c.r*cc+b.r*cb+a.r*ca,c.g*cc+b.g*cb+a.g*ca,c.b*cc+b.b*cb+a.b*ca),i*w,(i+1)*w)
    }
    proj.copy(sun.value).transformDirection(camera.matrixWorldInverse)
    if(proj.z>=-.12)return
    const radius=-disk.value*h*.5*m[5]/proj.z
    proj.applyMatrix4(camera.projectionMatrix)
    const x0=(1+proj.x)*w*.5,y0=(1-proj.y)*h*.5
    const end=radius*4,white=rgb(glow.value.r,glow.value.g,glow.value.b)
    for(let y=max(0,floor(y0-end));y<min(h,y0+end);y++){
      for(let x=max(0,floor(x0-end));x<min(w,x0+end);x++){
        const r=((x-x0)**2+(y-y0)**2)/(radius*radius)
        const k=x+y*w
        frame[k]=r<1?white:mix(frame[k],white,max(0,155/r-10)|0)
      }
    }
  }
  // Homogeneous coordinates allow clipping a triangle crossing the eye
  // plane without distorting pavement, banks, or the sides of quarter pipes.
  function project(p,a,k){
    const q=1/a[k+2]
    p.x=(1+a[k]*q)*w*.5-.5;p.y=(1-a[k+1]*q)*h*.5-.5
    p.d=q;p.u=a[k+3]*q;p.v=a[k+4]*q
  }
  function clipped(i,j,k){
    let n=0,l=k
    for(let t=0;t<3;t++){
      const r=t===0?i:t===1?j:k
      const a=attr[l+2],b=attr[r+2]
      if((a<near)!==(b<near)){
        const f=(near-a)/(b-a)
        for(let p=0;p<5;p++)clip[p]=attr[l+p]+(attr[r+p]-attr[l+p])*f
        project(points[n++],clip,0)
      }
      if(b>=near)project(points[n++],attr,r)
      l=r
    }
    return n
  }
  // Interpolate reciprocal depth across each span for both visibility
  // and perspective-correct UVs. Fast path for opaque, flat painted faces.
  function raster(a,b,c,color){
    let temp
    if(a.y>b.y){temp=a;a=b;b=temp}
    if(a.y>c.y){temp=a;a=c;c=temp}
    if(b.y>c.y){temp=c;c=b;b=temp}
    const start=max(0,ceil(a.y)),stop=min(h,ceil(c.y))
    if(start>=stop)return
    const bx=b.x-a.x,cx=c.x-a.x,by=b.y-a.y,cy=c.y-a.y
    const area=bx*cy-by*cx
    if(abs(area)<.01)return
    const inv=1/area
    const bd=b.d-a.d,cd=c.d-a.d
    const dx=(bd*cy-cd*by)*inv,dy=(bx*cd-cx*bd)*inv
    let ux=0,uy=0,vx=0,vy=0
    if(tex){
      const bu=b.u-a.u,cu=c.u-a.u,bv=b.v-a.v,cv=c.v-a.v
      ux=(bu*cy-cu*by)*inv;uy=(bx*cu-cx*bu)*inv
      vx=(bv*cy-cv*by)*inv;vy=(bx*cv-cx*bv)*inv
    }
    const ab=by?bx/by:0,ac=cx/cy,bc=cy!==by?(cx-bx)/(cy-by):0
    const red=color&255,green=(color>>8)&255,blue=(color>>16)&255
    for(let y=start;y<stop;y++){
      const py=y-a.y
      const u0=a.x+ac*py,u1=y<b.y?a.x+ab*py:b.x+bc*(y-b.y)
      const l=max(0,ceil(min(u0,u1))),r=min(w,ceil(max(u0,u1)))
      if(l>=r)continue
      const px=l-a.x,end=y*w+r
      let z=a.d+dx*px+dy*py
      if(casting){
        for(let i=y*w+l;i<end;i++,z+=dx)if(z>depth[i]){
          frame[i]=mix(frame[i],0xff422419,71)
          depth[i]=z*1.00001
        }
      }else if(!tex&&alpha===256){
        for(let i=y*w+l;i<end;i++,z+=dx)if(z>depth[i]){
          frame[i]=color
          if(zWrite)depth[i]=z
        }
      }else{
        let u=a.u+ux*px+uy*py,v=a.v+vx*px+vy*py
        for(let i=y*w+l;i<end;i++,z+=dx,u+=ux,v+=vx){
          if(z<=depth[i])continue
          let tint=color,opacity=alpha
          if(tex){
            const scale=1/z
            let x=floor(u*scale),row=floor(v*scale)
            if(tex.repeat){x&=tex.w-1;row&=tex.h-1}
            else{x=max(0,min(tex.w-1,x));row=max(0,min(tex.h-1,row))}
            const sample=tex.data[row*tex.w+x]
            const a=sample>>>24
            if(!a)continue
            if(a!==255)opacity=opacity*a>>8
            tint=0xff000000|((sample&255)*red>>8)|(((sample>>8&255)*green)&65280)|(((sample>>16&255)*blue&65280)<<8)
          }
          frame[i]=opacity===256?tint:mix(frame[i],tint,opacity)
          if(zWrite)depth[i]=z
        }
      }
    }
  }
  function mesh(obj,scene,camera){
    const geo=obj.geometry,m=Array.isArray(obj.material)?obj.material[0]:obj.material
    if(!geo?.attributes.position||!m?.visible||!m.opacity)return
    const pos=geo.attributes.position,uv=geo.attributes.uv
    const colors=m.vertexColors?geo.attributes.color:null,idx=geo.index?.array
    const normals=geo.attributes.normal
    const mat=m.color||{r:1,g:1,b:1}
    const fog=m.fog?scene.fog:null
    const count=pos.count,stride=pos.data?.stride||pos.itemSize
    if(count*6>attr.length)attr=new Float64Array(count*6)
    tex=casting?null:pixels(m.map)
    alpha=m.transparent?max(0,min(256,Math.round(m.opacity*256))):256
    zWrite=m.depthWrite
    lit=!casting&&normals&&!m.isMeshBasicMaterial
    if(lit)normal.getNormalMatrix(obj.matrixWorld)
    mvp.multiplyMatrices(casting?shadowView:vp,obj.matrixWorld)
    if(obj.isSprite){
      const cam=camera.matrixWorld
      mvp.copy(cam).scale(obj.scale)
      mvp.setPosition(proj.setFromMatrixPosition(obj.matrixWorld)).premultiply(vp)
    }
    const e=mvp.elements,arr=pos.array
    let common=63
    for(let i=0,j=pos.offset||0,k=0;i<count;i++,j+=stride,k+=6){
      const x=arr[j],y=arr[j+1],z=arr[j+2]
      const X=e[0]*x+e[4]*y+e[8]*z+e[12]
      const Y=e[1]*x+e[5]*y+e[9]*z+e[13]
      const W=e[3]*x+e[7]*y+e[11]*z+e[15]
      const code=(casting&&m.map&&y<.032?64:0)|(W<near?1:W>far?2:0)|(X<-W?4:X>W?8:0)|(Y<-W?16:Y>W?32:0)
      common&=code
      attr[k]=X;attr[k+1]=Y;attr[k+2]=W;attr[k+5]=code
      if(tex&&uv){attr[k+3]=uv.getX(i)*tex.w;attr[k+4]=(1-uv.getY(i))*tex.h}
    }
    if(common)return
    const size=min(idx?idx.length:count,geo.drawRange.start+geo.drawRange.count)
    for(let i=geo.drawRange.start;i+2<size;i+=3){
      const vert=idx?idx[i]:i,j=vert*6,k=idx?idx[i+1]*6:j+6,l=idx?idx[i+2]*6:j+12
      const c0=attr[j+5],c1=attr[k+5],c2=attr[l+5]
      if(c0&c1&c2)continue
      let n=3
      if((c0|c1|c2)&1)n=clipped(j,k,l)
      else{project(points[0],attr,j);project(points[1],attr,k);project(points[2],attr,l)}
      if(n<3)continue
      const a=points[0],b=points[1],c=points[2]
      const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
      if(n===3&&abs(area)<.09)continue
      if(casting){
        raster(a,b,c,0)
        if(n===4)raster(a,c,points[3],0)
        continue
      }
      if(m.side===T.FrontSide&&area>0||m.side===T.BackSide&&area<0)continue
      let r=mat.r,g=mat.g,blue=mat.b
      if(colors){r*=colors.getX(vert);g*=colors.getY(vert);blue*=colors.getZ(vert)}
      if(lit){
        nm.fromBufferAttribute(normals,vert).applyNormalMatrix(normal)
        if(area>0)nm.negate()
        const sun=max(0,nm.dot(direction)),hemi=.5+.5*nm.y
        r*=.43+.17*hemi+sun*.61
        g*=.43+.19*hemi+sun*.57
        blue*=.54+.14*hemi+sun*.44
      }
      if(fog?.isFog){
        const f=curve(((attr[j+2]+attr[k+2]+attr[l+2])/3-fog.near)/(fog.far-fog.near))
        r+=(fog.color.r-r)*f;g+=(fog.color.g-g)*f;blue+=(fog.color.b-blue)*f
      }
      const color=rgb(r,g,blue)
      raster(a,b,c,color)
      if(n===4)raster(a,c,points[3],color)
    }
  }
  function render(scene,camera){
    if(!image)setSize(canvas.width,canvas.height,false)
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    near=camera.near;far=camera.far
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    depth.fill(0)
    front.length=back.length=glass.length=0;sky=null
    direction.set(.5,.78,.36)
    scene.traverseVisible(o=>{
      if(o.isDirectionalLight)direction.copy(o.position).sub(o.target.position).normalize()
      if(!o.isMesh&&!o.isSprite)return
      const m=o.material
      if(m?.uniforms?.horizon){sky=m.uniforms;return}
      if(m?.transparent)glass.push(o)
      else if(m?.isMeshBasicMaterial)back.push(o)
      else front.push(o)
    })
    horizon(camera)
    for(const list of [front,back])for(const o of list)mesh(o,scene,camera)
    if(shadowMap.enabled){
      // Project foreground silhouettes onto the park floor. Set one depth
      // for the entire plane so overlapping faces darken each pixel once.
      flatLight.set(1,-direction.x/direction.y,0,0, 0,0,0,.018, 0,-direction.z/direction.y,1,0, 0,0,0,1)
      shadowView.multiplyMatrices(vp,flatLight)
      casting=true
      for(const o of front)if(o.castShadow)mesh(o,scene,camera)
      casting=false
    }
    for(const o of glass)mesh(o,scene,camera)
    ctx.putImageData(image,0,0)
  }
  return {domElement:canvas,shadowMap,setSize,setPixelRatio:v=>{dpr=v},render,dispose(){}}
}
