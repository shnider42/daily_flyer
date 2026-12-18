// The ramps use the same metre-space profiles as the rider simulation.
// Permanent ink and pavement wear are generated once on each park load.
import * as T from './three.module.js'
import {themes} from './scenery.js'
import {gaps,rooms,world,local,heightAt} from './parks.js'
const {PI,sin,cos,abs,max,min,hypot}=Math,tau=2*PI
const ink='#142139',paper='#fffbeb',metal='#a1acb8',coal='#253348',lemon='#e2ff3c'
function makeCanvas(w,h=w){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c.getContext('2d',{alpha:false})
}
function asTexture(ctx,repeat=false){
  const tex=new T.CanvasTexture(ctx.canvas)
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
function concrete(rng){
  const g=makeCanvas(1024)
  g.fillStyle='#f8f8f8';g.fillRect(0,0,1024,1024)
  // Cast seams with a bevel, scattered spalling and fine meandering fractures.
  for(let i=0;i<16;i++){
    const x=i%4*256,y=(i>>2)*256
    g.fillStyle='rgba(35,31,23,'+rng()*.06+')'; g.fillRect(x,y,256,256)
    g.fillStyle='#bebbb6';g.fillRect(x,y,1.6,256);g.fillRect(x,y,256,1.6)
    g.fillStyle='#ffffff';g.fillRect(x+2,y+2,1,254);g.fillRect(x+2,y+2,254,1)
    for(let j=0;j<8;j++){
      g.fillStyle='rgba(45,36,22,.11)'
      g.fillRect(x+rng()*253,y,2+rng()*4,2+rng()*3)
      g.fillRect(x,y+rng()*253,2+rng()*3,2+rng()*4)
    }
    let u=x,v=y+30+rng()*198
    g.beginPath();g.moveTo(u,v)
    for(let j=0;j<7;j++)g.lineTo(u+=rng()*16,v+=(rng()-.55)*28)
    g.lineWidth=.8;g.strokeStyle='rgba(68,57,49,.27)';g.stroke()
  }
  for(let i=0;i<42;i++){
    g.save();g.translate(rng()*1024,rng()*1024);g.rotate(rng()*tau)
    g.strokeStyle='rgba(35,32,30,'+(rng()*.055+.02)+')'
    for(let j=0;j<2;j++){
      g.beginPath();g.moveTo(0,j*13);g.quadraticCurveTo(32,j*13+1,92,j*13+28)
      g.lineWidth=1+rng()*3;g.stroke()
    }
    g.restore()
  }
  const data=g.getImageData(0,0,1024,1024)
  for(let k=0;k<data.data.length;k+=4){
    const noise=(rng()-.5)*15-(rng()<.012?rng()*48:0)
    for(let j=0;j<3;j++) data.data[k+j]+=noise
  }
  g.putImageData(data,0,0)
  return asTexture(g,true)
}
function paintAtlas(id,t,rng){
  // Eight slots. Walls, lip transfers, the two approach signs and room art.
  const g=makeCanvas(2048),a=t.accent,b=t.accent2
  function poly(c,...v){
    g.fillStyle=c;g.beginPath()
    for(let k=0;k<v.length;k+=2)g.lineTo(v[k],v[k+1])
    g.closePath();g.fill()
  }
  function rect(c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function dot(c,x,y,r){g.beginPath();g.fillStyle=c;g.arc(x,y,r,0,tau);g.fill()}
  function star(c,x,y,r,n=5,tilt=-1.3){
    let v=[]
    for(let i=0;i<n*2;i++){
      let l=i%2?r*.44:r,theta=PI*i/n+tilt
      v.push(x+cos(theta)*l,y+sin(theta)*l)
    }
    poly(c,...v)
  }
  function title(text,color,x,y,width,height,slant=0,border=ink){
    g.save();g.translate(x,y);g.rotate(slant);g.transform(1,0,-.15,1,0,0)
    g.font='900 200px "Arial Black", Arial, sans-serif'
    g.scale(width/max(1,g.measureText(text).width),height/145)
    g.textAlign='center';g.textBaseline='alphabetic';g.lineJoin='round'
    for(const [f,stroke,dy] of [[border,26,10],[border,25,0],[color,5,0]]){
      g.lineWidth=stroke;g.strokeStyle=f;g.strokeText(text,0,69+dy)
    }
    g.fillStyle=color;g.fillText(text,0,69);g.restore()
  }
  function bands(){
    for(let i=-3;i<14;i++)poly(i%3?b:paper,100*i+205,-5,100*i+235,-5,100*i-105,520,100*i-141,520)
  }
  function skyline(){
    dot(b,677,249,187)
    for(let i=0;i<7;i++)rect(a,478,218+30*i,412,4+i*1.3)
    if(id===0){
      for(let x=220;x<1024;x+=485){
        rect(ink,x-11,90,22,280);rect(ink,x+50,90,23,280)
        for(let y=115;y<345;y+=57)rect(ink,x,y,53,14)
      }
      for(let x=-265;x<1195;x+=485){
        for(let i=0;i<=27;i++){
          const u=i/27,y=111+695*u*(1-u)
          rect(ink,x+25+i*18,y,5,340-y);rect(ink,x+25+i*18,y,19,12)
        }
      }
      rect(ink,0,331,1024,23)
    }
    if(id===1||id===2){
      for(let x=0;x<1040;x+=68){
        const h=rng()*240+75
        rect(coal,x,446-h,65,h)
        if(rng()>.65)rect(ink,x+12,410-h,12,48)
        for(let k=0;k<3;k++)for(let y=465-h;y<395;y+=24)if(rng()>.5)rect(rng()>.5?b:paper,x+k*17+11,y,10,14)
      }
    }
    if(id===3){
      for(const [x,y]of [[500,59],[290,150],[860,123]]){
        poly(coal,x-320,410,x,y,x+333,410)
        poly(paper,x-95,y+(410-y)*.3,x,y,x+111,y+(410-y)*.34,x+45,y+58,x+28,y+79,x-25,y+49)
      }
      for(let i=0;i<14;i++){
        let x=i*81,r=60+130*rng()
        poly(ink,x,384-r,x-57,422,x+57,422)
      }
    }
    if(id===4){
      for(const [x,y]of [[149,115],[848,92],[943,190]]){
        poly(ink,x,y,x+13,y,x+56,440,x+31,440)
        for(let i=0;i<7;i++){
          const theta=PI*i/5-.38
          poly(ink,x,y,x+100*cos(theta),y-28-46*sin(theta),x+202*cos(theta),y+35-93*sin(theta),x+60*cos(theta),y+21-32*sin(theta))
        }
      }
    }
    let v=[0,512]
    for(let i=0;i<23;i++)v.push(i*48,389+22*sin(i*1.1))
    poly(ink,...v,1024,512)
    for(let i=0;i<7;i++)star(paper,40+167*i,52+rng()*80,9+rng()*13,4,-PI/2)
  }
  for(let k=0;k<8;k++){
    g.save();g.translate(k%2*1024,(k>>1)*512)
    g.beginPath();g.rect(0,0,1024,512);g.clip()
    rect(k===1?b:k===4||k===5?ink:a,0,0,1024,512)
    switch(k){
      case 0: case 1:{
        for(let i=0;i<90;i++){
          const x=rng()*1024,y=70+rng()*341,r=2+rng()*24
          dot(i%4?ink:paper,x,y,r)
          if(i%7===0)rect(ink,x-r*.27,y,r*.56,rng()*197)
        }
        star(ink,488,261,528,15);star(k===0?b:a,488,261,458,14)
        for(let i=0;i<9;i++)star(paper,50+rng()*920,20+rng()*451,12+24*rng(),4)
        const word=k?['RIP IT!','GRIND','ZAP!','SEND IT','SURF!'][id]:['SPLASH','STEEL','FLASH','WILD','RAD!'][id]
        title(word,ink,497,277,839,205,-.12,paper)
        title(word,k?lemon:paper,510,250,840,205,-.12)
        poly(paper,129,457,453,411,797,398,483,437)
        break
      }
      case 2:skyline();break
      case 3:
        bands();dot(ink,512,256,222);dot(lemon,512,256,196);dot(ink,512,256,183)
        star(b,510,254,151,5);title('DFE',paper,521,248,503,160,-.12);break
      case 4: case 5:{
        const f=k===4?b:lemon
        const v=k===4?paper:lemon
        for(let i=0;i<6;i++){
          const y=i*78
          poly(f,0,y+60,66,y,66,y+42,0,y+102)
          poly(f,1024,y+60,958,y,958,y+42,1024,y+102)
        }
        poly(f,250,141,512,30,774,141,634,141,512,91,390,141)
        title(gaps[id][k-4].toUpperCase(),v,512,283,815,162)
        for(let j=0;j<2;j++)for(let i=0;i<24;i++)if((i+j)%2===0)rect(v,134+i*32,417+j*32,32,32)
        break
      }
      case 6:
        skyline()
        title(rooms[id].toUpperCase(),paper,512,268,677,132,-.045)
        for(let j=0;j<2;j++)for(let i=0;i<32;i++)if((i+j)%2===0)rect(b,32*i,448+j*32,32,32)
        break
      case 7:
        bands()
        rect(ink,265,0,496,512);rect(coal,285,20,456,472)
        for(let i=0;i<25;i++)rect(ink,285,27+18*i,456,5)
        dot(ink,512,254,169);dot(lemon,512,254,154);dot(ink,512,254,141)
        title('?',lemon,512,260,138,195,-.12)
        break
    }
    for(let i=0;i<900;i++)rect('rgba(20,18,23,.1)',rng()*1024,rng()*512,1+rng()*6,1+rng()*3)
    g.restore()
  }
  return asTexture(g)
}

export function addPark(scene,park){
  const t=themes[park.id],{accent:a,accent2:b}=t
  let seed=32771+park.id
  function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const options={side:T.DoubleSide,vertexColors:true}
  const paints=[
    new T.MeshLambertMaterial({...options,map:concrete(rng)}),
    new T.MeshLambertMaterial({...options,map:paintAtlas(park.id,t,rng)})
  ]
  const colors=new Map()
  const occluders=[],labels=[]
  function sheets(){return paints.map(()=>({p:[],c:[],i:[],uv:[]}))}
  let surfaces=sheets(),current=null
  function finish(layer,shape=null,isBackdrop=false){
    const group=new T.Group()
    for(let j=0;j<layer.length;j++){
      const data=layer[j]
      if(!data.i.length)continue
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(data.p,3))
      g.setAttribute('color',new T.Float32BufferAttribute(data.c,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2))
      g.setIndex(data.i)
      g.computeVertexNormals()
      const mesh=new T.Mesh(g,paints[j])
      mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh)
    }
    scene.add(group)
    if(shape?.type==='kicker'&&shape.tag>=0)labels.push({art:group.children[1],plays:group.children[1].geometry.index.count})
    if(shape)occluders.push({shape,group,isBackdrop})
  }
  function p(u,v,y=0){
    if(!current)return [u,y,-v]
    const [x,z]=world(current,u,v)
    return [x,y,z]
  }
  function face(c,verts,uv=null,tile=-1){
    const batch=surfaces[tile===-1?0:1]
    if(!colors.has(c))colors.set(c,new T.Color(c))
    const color=colors.get(c),k=batch.p.length/3
    if(!uv){
      // Project steep faces onto a vertical plane to avoid dragging one
      // row of the pavement texture up the entire height of a ramp.
      const [[x,y,z],[x1,y1,z1],[x2,y2,z2]]=verts
      const nx=abs((y1-y)*(z2-z)-(z1-z)*(y2-y))
      const ny=abs((z1-z)*(x2-x)-(x1-x)*(z2-z))
      const nz=abs((x1-x)*(y2-y)-(y1-y)*(x2-x))
      if(max(nx,nz)>ny)uv=verts.map(v=>[v[nx>nz?2:0]/12+.067,v[1]/12+.164])
    }
    for(let i=0;i<verts.length;i++){
      const v=verts[i];batch.p.push(...v);batch.c.push(color.r,color.g,color.b)
      let [u,w]=uv?.[i]||[v[0]/12+.067,-v[2]/12+.164]
      if(tile>=0){u=(tile%2+.005+u*.99)/2;w=1-((tile>>1)+.995-w*.99)/4}
      batch.uv.push(u,w)
      if(i>1)batch.i.push(k,k+i-1,k+i)
    }
  }
  function quad(c,A,B,C,D,tile=-1,v0=0,v1=1,u0=0,u1=1){
    face(c,[A,B,C,D],tile>=0?[[u0,v0],[u1,v0],[u1,v1],[u0,v1]]:null,tile)
  }
  function rect(c,l,r,v,w,h=.009,h2=h,tile=-1){
    quad(c,p(l,v,h),p(r,v,h),p(r,w,h2),p(l,w,h2),tile)
  }
  function wall(c,l,r,v,h,k,tile=-1){rect(c,l,r,v,v,h,k,tile)}
  function side(c,u,v,w,h,k,tile=-1){
    quad(c,p(u,v,h),p(u,w,h),p(u,w,k),p(u,v,k),tile)
  }
  function box(c,u,v,y,width,depth,h){
    const l=u-width/2,r=u+width/2,f=v-depth/2,d=v+depth/2
    wall(c,l,r,f,y,y+h);wall(c,l,r,d,y,y+h)
    side(c,l,f,d,y,y+h);side(c,r,f,d,y,y+h)
    rect(c,l,r,f,d,y+h);rect(c,l,r,f,d,y)
  }
  function pipe(c,A,B,r,n=8){
    const dir=new T.Vector3().fromArray(B).sub(new T.Vector3().fromArray(A)).normalize()
    const x=new T.Vector3().crossVectors(dir,abs(dir.y)>.98?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).setLength(r)
    const y=new T.Vector3().crossVectors(dir,x)
    const around=(center,i)=>{
      const angle=tau*(i+.5)/n, dx=cos(angle),dy=sin(angle)
      return [center[0]+x.x*dx+y.x*dy,center[1]+x.y*dx+y.y*dy,center[2]+x.z*dx+y.z*dy]
    }
    for(let i=0;i<n;i++){
      quad(c,around(A,i),around(B,i),around(B,i+1),around(A,i+1))
    }
    for(const end of [A,B])face(c,Array.from({length:n},(_,i)=>around(end,i)))
  }
  function arc(c,u,v,r,width,start,end,y=.009){
    const at=(angle,rad)=>p(u+rad*cos(angle),v+rad*sin(angle),y)
    const n=Math.ceil((end-start)*max(12,r*4))
    for(let j=0;j<n;j++){
      const left=start+(end-start)*j/n,right=start+(end-start)*(j+1)/n
      quad(c,at(left,r),at(right,r),at(right,r+width),at(left,r+width))
    }
  }
  function star(c,u,v,r,phase=.1){
    const tip=j=>p(u+r*cos(phase+j*tau/10)*(j%2?.46:1),v+r*sin(phase+j*tau/10)*(j%2?.46:1),.012)
    for(let j=0;j<10;j++)face(c,[p(u,v,.012),tip(j),tip(j+1)])
  }
  rect(t.pavement,-32.3,32.3,-44.3,44.3,0)
  for(const s of [-1,1]){
    rect(a,-32,32,43.35*s,44*s)
    rect(a,31.35*s,32*s,-43.35,43.35)
    rect(paper,-31,31,43.1*s,43.2*s)
    rect(paper,31.1*s,31.2*s,-43.2,43.2)
    for(let x=-31;x<31;x++)rect(paper,x,x+.6,43.5*s,43.83*s,.014)
    for(let z=-43;z<43;z++)rect(paper,31.5*s,31.83*s,z,z+.6,.014)
  }
  // The entry court has an asymmetrical screen-printed swoop of paint.
  arc(paper,.35,-24.45,3.18,.08,-.99*PI,.05*PI)
  arc(a,.35,-24.45,3.31,.42,-1.01*PI,.11*PI)
  arc(b,.35,-24.45,3.77,.14,-.85*PI,.21*PI)
  arc(paper,.35,-24.45,4,.11,-.53*PI,.25*PI)
  for(let j=0;j<15;j++)arc(a,.35,-24.45,4.22,.22,-1.2+j*.112,-1.14+j*.112)
  star(paper,1.88,-25.9,.45,.25);star(b,2.45,-25.7,.21,-.21);star(a,1.84,-25.32,.15,.54)
  for(let i=0;i<6;i++){
    const x=1.75+i*.37,z=24.4-i*.27
    for(let k=0;k<3;k++)arc(a,x+.03*k,-z+.15*k,.002,.048-k*.012,0,tau)
  }
  for(let i=0;i<8;i++){
    const theta=i*tau/8+park.id*.87
    const x=22*cos(theta),v=29*sin(theta)
    if(hypot(x,v+24.45)<9.6)continue
    arc(paper,x,v,3.8,.086,theta,theta+PI)
    arc(i%2?a:b,x,v,4,.135,theta+.35,theta+1.4*PI)
    arc(paper,x,v,4.67,.08,theta+1.13,theta+3.8)
  }
  for(const {ramp,span} of park.zones){
    if(ramp.tag!==0)continue
    current=ramp
    const at=ramp.length+span
    for(let i=0;i<16;i++)for(let j=0;j<2;j++){
      rect((i+j)%2?ink:paper,(i-8)*.34,(i-7)*.34,at+.34*j,at+.34*(j+1),.016)
    }
    for(const s of [-1,1]){
      for(let k=0;k<5;k++){
        const v=ramp.length+k*span/5+.17
        rect(b,2.6*s,2.76*s,v,v+.57,.016)
      }
    }
    current=null
  }
  for(const r of park.rails){
    const at=f=>[r.x+r.ux*f*r.length,r.y+(r.y2-r.y)*f,r.z+r.uz*f*r.length]
    const steps=Math.ceil(r.length/2.5)
    for(let i=0;i<=steps;i++){
      const f=.036+i*(1-.072)/steps,[x,y,z]=at(f)
      // Buried feet keep handrail legs flush with each stair or ledge.
      const floor=min(y-.08,park.floor(x,z))
      pipe(coal,[x,floor-.06,z],[x,y-.06,z],.054,6)
      pipe(metal,[x,floor+.005,z],[x,floor+.046,z],.127,6)
      pipe(t.rail,[x,floor+.05,z],[x,floor+.13,z],.056,6)
    }
    pipe(t.rail,at(0),at(1),.077)
    for(const f of [.025,.05,.933,.958])pipe(coal,at(f),at(f+.013),.081)
  }

  let nextMural=0
  for(const s of park.shapes){
    current=s
    const {type,width:w,length:d,h}=s
    const r=w*.5,l=-r
    const global=surfaces
    if(h>=1.25)surfaces=sheets()
    if(type==='pad'||type==='room'){
      const room=type==='room'
      const trim=room?ink:a
      rect(t.concrete,l,r,0,d,h)
      wall(trim,l,r,.001,0,h)
      wall(trim,l,r,d-.001,0,h)
      for(const u of [l,r]){
        const sign=Math.sign(u)
        side(trim,u,0,d,.001,h)
        side(metal,u+.005*sign,0,d,h-.083,h)
        side(coal,u+.004*sign,0,d,.001,h*.18)
        rect(metal,u,u-.09*sign,0,d,h+.004)
      }
      if(!room){
        wall(metal,l,r,-.004,h-.074,h)
        wall(metal,l,r,d+.004,h-.074,h)
        rect(metal,l,r,0,.075,h+.004)
        rect(metal,l,r,d-.075,d,h+.004)
        for(let i=0;i<6;i++){
          const m=l+.35+.22*i
          quad(paper,p(m,-.008,h*.24),p(m+.13,-.008,h*.24),p(m+.29,-.008,h*.69),p(m+.16,-.008,h*.69))
        }
      }else{
        // Each secret room has a low return curb and a distinct installation.
        wall('#ffffff',l+.13,r-.13,-.008,.08,h-.23,7)
        wall(lemon,l,r,-.009,h-.23,h-.05)
        rect(ink,l,r,.01,.34,h+.008)
        rect(lemon,l+.16,r-.16,.11,.22,h+.011)
        for(const sign of [-1,1]){
          const x=sign*r
          side('#ffffff',x+.011*sign,.1,d-.15,.05,h-.14,2)
          box(a,x-sign*.15,d/2,h,.3,d,.45)
          box(paper,x-sign*.15,d/2,h+.43,.34,d,.036)
          rect(b,x-sign*.46,x-sign*.55,.2,d-.32,h+.008)
        }
        arc(a,0,3.7,1.98,.17,0,tau,h+.01)
        arc(b,0,3.7,1.75,.095,0,tau,h+.01)
        for(let i=0;i<14;i++)arc(a,0,3.7,2.2,.18,i*tau/14,i*tau/14+.27,h+.01)
        // A returning skater may stand inside with the camera behind the mural.
        // Cut away the tall scenery alone so the landing deck remains visible.
        const platform=surfaces
        surfaces=sheets()
        for(const x of [l+.28,r-.28])box(ink,x,d-.27,h,.4,.4,2.65)
        box(ink,0,d-.18,h,w,.36,2.55)
        wall('#fff',l+.45,r-.45,d-.37,h+.11,h+2.44,6)
        wall('#fff',r-.4,l+.4,d+.01,h+.1,h+2.4,2)
        wall(a,l,r,d+.01,0,h)
        box(b,0,d-.22,h+2.54,w+.24,.6,.12)
        // Props are part of the back wall and stay out of the landing area.
        if(park.id===0){
          // Harbor. Red-white life rings and brass binnacles.
          for(const x of [-4,4]){
            const y=h+1.02,z=d-.48
            for(let j=0;j<24;j++){
              const point=k=>p(x+.49*cos(k*tau/24),z,y+.49*sin(k*tau/24))
              pipe(j%6<2?paper:'#f44128',point(j),point(j+1),.113)
            }
            box(coal,x,d-.37,h+.05,1.2,.19,.22)
            box('#e5b237',x,d-.39,h+1.76,.41,.31,.46)
            box(ink,x,d-.39,h+2.24,.46,.34,.06)
          }
        }else if(park.id===1){
          // Foundry. A riveted hoist and amber hazard bars.
          for(const x of [-4.25,4.25]){
            box(coal,x,d-.4,h,.55,.38,2.53)
            for(let j=0;j<8;j++){
              box(j%2?b:ink,x,d-.59,h+.07+.3*j,.54,.02,.29)
              pipe(metal,p(x,d-.612,h+.195+.3*j),p(x,d-.636,h+.195+.3*j),.054)
            }
          }
        }else if(park.id===2){
          // Arcade. Two upright pixel cabinets.
          for(const x of [-4.08,4.08]){
            const c=x<0?a:b
            box(c,x,d-.42,h,1,.47,2.03)
            box(ink,x,d-.64,h+.03,.91,.12,1.91)
            box('#4e3189',x,d-.7,h+1.07,.83,.025,.64)
            for(let i=0;i<7;i++)for(let j=0;j<4;j++){
              if(['0100010','1111111','1011101','0100010'][j][i]==='1')
                box(c,x+(i-3)*.088,d-.725,h+1.47-j*.088,.089,.021,.089)
            }
            box(c,x,d-.66,h+.84,.98,.24,.11)
            box(lemon,x-.19,d-.717,h+.95,.1,.08,.11)
          }
        }else if(park.id===3){
          // Lookout. Stacked cut logs and a pitched timber frame.
          for(const x of [-4,4]){
            for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
              const xx=x+.32*(i-1+j*.5),y=h+.18+.28*j
              pipe('#884720',p(xx,d-.32,y),p(xx,d-.668,y),.168)
              pipe('#f4c77a',p(xx,d-.67,y),p(xx,d-.683,y),.128)
            }
            pipe('#723a17',p(x*1.1,d-.42,h+2.62),p(0,d-.42,h+3.58),.12)
          }
        }else{
          // Cinema. Film reels and a bulb-lined marquee.
          for(const x of [-4.07,4.07]){
            for(const y of [h+.84,h+1.74]){
              pipe(metal,p(x,d-.31,y),p(x,d-.53,y),.44,16)
              for(let j=0;j<6;j++){
                const xx=x+.24*cos(j*PI/3),yy=y+.24*sin(j*PI/3)
                pipe(ink,p(xx,d-.54,yy),p(xx,d-.55,yy),.087)
              }
            }
          }
          for(let i=0;i<32;i++){
            const x=l+.18+i*.31
            pipe('#fff981',p(x,d-.51,h+2.57),p(x,d-.58,h+2.57),.08)
          }
        }
        finish(surfaces,s,true)
        surfaces=platform
      }
    }
    if(type==='stairs'){
      for(let i=0;i<8;i++){
        const v=d*i/8,v2=d*(i+1)/8,y=h*i/8,y2=h*(i+1)/8
        rect(t.concrete,l,r,v,v2,y2)
        wall(i===0||i===7?b:a,l,r,v,y,y2)
        side(coal,l,v,v2,0,y2);side(coal,r,v,v2,0,y2)
        rect(metal,l,r,v,v+.054,y2+.003)
        for(const x of [l,r])rect(b,x,x*.955,v+.054,v2,y2+.003)
      }
    }
    if(type==='bank'||type==='kicker'){
      const signed=s.tag>=0
      const accent=s.tag===1?lemon:b
      const y=v=>h*v/d
      rect(t.concrete,l,r,0,d,0,h)
      for(const u of [l,r]){
        face(a,[p(u,0),p(u,d),p(u,d,h)])
        rect(ink,u,u*.88,0,d,.006,h+.006)
        rect(accent,u*.972,u*.917,0,d,.013,h+.013)
        for(let j=1;j<=6;j++){
          let v=d*j/7
          rect(ink,u,u*.875,v,v+.12,y(v)+.016,y(v+.12)+.016)
        }
      }
      const bank=type==='bank'
      if(!bank){
        wall(ink,l,r,d,0,h)
        wall('#fff',r-.04,l+.04,d+.004,.04,h-.09,1)
        pipe(metal,p(l,d,h),p(r,d,h),.042)
      }
      if(signed){
        for(let j=0;j<3;j++){
          const v=d*(.23+j*.16)
          for(const m of [-1,1]){
            const u=r*.45*m
            quad(a,p(0,v+.51,y(v+.51)+.006),p(u,v,y(v)+.006),p(u,v+.21,y(v+.21)+.006),p(0,v+.72,y(v+.72)+.006))
          }
        }
        rect('#fff',l*.72,r*.72,d*.15,d*.73,y(d*.15)+.012,y(d*.73)+.012,4+s.tag)
        for(let i=0;i<20;i++){
          const u=l+i*w/20,z=d-.35
          quad(i%2?ink:accent,p(u,z,y(z)+.02),p(u+w/20,z,y(z)+.02),p(u+w/20+.11,d-.08,y(d-.08)+.02),p(u+.11,d-.08,y(d-.08)+.02))
        }
      }else{
        for(let j=0;j<3;j++){
          const v=d*(.28+j*.175)
          for(const m of [-1,1]){
            const u=r*.39*m
            quad(a,p(0,v+.49,y(v+.49)+.009),p(u,v,y(v)+.009),p(u,v+.16,y(v+.16)+.009),p(0,v+.65,y(v+.65)+.009))
          }
        }
      }
    }
    if(type==='hip'){
      const e=s.bevel,f=d-e
      rect(t.concrete,l+e,r-e,e,f,h)
      rect(t.concrete,l+e,r-e,0,e,0,h)
      // Trapezoids on the four banks meet at the top corners.
      for(const sign of [-1,1]){
        const u=r*sign,x=u-e*sign
        face(a,[p(u,0),p(u,d),p(x,f,h),p(x,e,h)])
        face(t.concrete,[p(u,0),p(x,0),p(x,e,h)])
        quad(paper,p(u,.26,.006),p(u,d-.26,.006),p(u-.22*sign,d-.46,.22*h/e+.006),p(u-.22*sign,.46,.22*h/e+.006))
        pipe(metal,p(x,e,h),p(x,f,h),.032)
        for(let j=0;j<6;j++){
          const t=.5+j*.22
          quad(b,p(u-t*sign,t+.21,t*h/e+.01),p(u-t*sign,t+.53,t*h/e+.01),
            p(u-(t+.1)*sign,t+.63,(t+.1)*h/e+.01),p(u-(t+.1)*sign,t+.31,(t+.1)*h/e+.01))
        }
      }
      quad(t.concrete,p(l,d),p(r,d),p(r-e,f,h),p(l+e,f,h))
      for(const v of [e,f])pipe(metal,p(l+e,v,h),p(r-e,v,h),.032)
      for(const dir of [1,-1]){
        const v=dir===1?0:d
        rect(b,l+.48,r-.48,v+dir*.34,v+dir*.48,.34*h/e+.009,.48*h/e+.009)
        rect(a,l+e,r-e,v+dir*(e-.23),v+dir*(e-.08),(e-.23)*h/e+.009,(e-.08)*h/e+.009)
        for(const side of [1,-1]){
          const x=(r-.02)*side
          quad(metal,p(x,v,.012),p(x-side*.13,v,.012),
            p(x-side*(e+.13),v+dir*e,h+.012),p(x-side*e,v+dir*e,h+.012))
        }
      }
    }

    if(type==='vert'){
      // Elliptical profile. Parameterising by angle keeps the lip smooth.
      const art=nextMural++%4,tr=art%2?b:a
      const at=(u,k,offset=0)=>p(u,(d-offset)*sin(k*PI/2),h-(h-offset)*cos(k*PI/2))
      const edge=min(4.8,w*.24)
      for(let j=0;j<20;j++){
        const t0=j/20,t1=(j+1)/20
        const paint=(c,x1,x2,depth,tile=-1)=>{
          quad(c,at(x1,t0,depth),at(x2,t0,depth),at(x2,t1,depth),at(x1,t1,depth),tile,(j-7)/11,(j-6)/11)
        }
        paint(j===0?metal:j===19||j===5?tr:j===18?paper:t.concrete,l,r,.002)
        if(j>=7&&j<=17)paint('#fff',-edge,edge,.013,art)
        for(const u of [l,r]){
          const sign=Math.sign(u)
          const x=(abs(u)+edge)*.5*sign
          paint(tr,u,u-sign*.44,.01)
          paint(paper,u-sign*.56,u-sign*.64,.01)
          if(j>6&&j<18){
            paint(tr,x-sign*.4,u-sign*.7,.01)
            paint(tr,x-sign*.65,x-sign*.55,.01)
          }
          face(coal,[p(u,d),at(u,t0),at(u,t1)])
          if(j>=4){
            pipe(tr,at(u,t0),at(u,t1),.055,6)
            pipe(metal,at(sign*edge,t0),at(sign*edge,t1),.022,5)
          }
        }
      }
      wall(a,l,r,d,0,h)
      wall('#fff',min(6,r),max(-6,l),d+.01,.18,h-.12,2)
      pipe(coal,p(l,d,h),p(r,d,h),.097)
      pipe(metal,p(l,d-.063,h+.024),p(r,d-.063,h+.024),.065)
      for(let i=0;i<8;i++){
        const x=l+.15+w*i/7*.98
        pipe(coal,p(x,d+.08,.02),p(x,d+.08,h),.077,6)
      }
    }
    if(surfaces!==global){
      finish(surfaces,s)
      surfaces=global
    }
  }
  finish(surfaces)
  return (rider,camera)=>{
    // Cut away only an obstacle lying on the eye-to-rider sight line.
    // The final face on each signed ramp is its text panel. Menu mode
    // shows the chevrons beneath it to keep the skater silhouette readable.
    for(const {art,plays} of labels)art.geometry.setDrawRange(0,rider.menu?plays-6:plays)
    const eye=camera.position
    for(const {shape:s,group,isBackdrop} of occluders){
      group.visible=true
      const [u0,v0]=local(s,rider.x,rider.z),[u1,v1]=local(s,eye.x,eye.z)
      if(min(u0,u1)>s.width/2||max(u0,u1)<-s.width/2||max(v0,v1)<0||min(v0,v1)>s.length)continue
      for(let i=1;i<=24;i++){
        const f=i/24,u=u0+(u1-u0)*f,v=v0+(v1-v0)*f
        if(abs(u)>s.width/2||v<0||v>s.length)continue
        const h=heightAt(s,u,v)+(isBackdrop && v>s.length-.74?2.67:0)
        if(h>(rider.y+.25)*(1-f)+eye.y*f){group.visible=false;break}
      }
    }
  }
}
