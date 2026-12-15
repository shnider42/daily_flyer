'use strict'
// Cache the circuit on a plane. The camera only moves the plane's transform
// between sections. All distances below use the physics path in metres.
const Terrain=(()=>{
  const canvas=document.getElementById('track'),g=canvas.getContext('2d',{alpha:false})
  const size=2048
  let ppm,span
  canvas.width=canvas.height=size
  let tile,center,seed
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function box(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function dot(x,y,r,c){g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill()}
  function local(i,t=0){
    const p=point(i,t)
    g.save();g.translate(p.x,p.y);g.rotate(p.a)
  }
  function trace(from,to,t,width,color,step=2){
    g.beginPath()
    for(let i=from;i<=to;i+=step){
      const p=point(i,typeof t==='function'?t(i):t)
      g.lineTo(p.x,p.y)
    }
    g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  function tree(x,y,r){
    const k=rnd(),base=k<.4?'#164835':k<.8?'#255636':'#416338'
    dot(x+1.4,y+1.2,r*1.1,'#0b251d61')
    dot(x,y,r,'#153c2a');dot(x-.4,y-.5,r*.94,base)
    dot(x-.85,y-.93,r*.63,k<.4?'#306135':'#497537')
    dot(x-1.1,y-1,r*.34,'#77974071')
  }
  function stands(i,side){
    local(i,side*21);g.scale(1,side)
    box(-3,-6,6.1,15,'#252d32');box(-3,-6,6.1,.4,'#a6b7ba')
    if(side===1){
      box(-3,-4,6.1,11,'#c3c7c8');box(-3,-3.9,6.1,1.4,'#293e4a')
      box(-3,-2.4,6.1,.35,'#f23f33');box(-2.8,.2,5.5,5.2,'#9ea9a9')
      for(let j=-2.6;j<2.6;j+=1)box(j,.2,.11,5.1,'#d5dad9')
    }else{
      for(let row=0;row<10;row++){
        box(-3,row-4.8,6.1,.15,'#82949c')
        for(let col=0;col<7;col++){
          const x=col*.82-2.55+rnd()*.16,y=row-4.46+rnd()*.3
          dot(x,y,.36,['#d33a32','#6c7d8e','#dcdbd0','#1a3445','#e9b42f'][Math.floor(rnd()*5)])
          dot(x-.05,y-.17,.17,'#dec5a3')
        }
      }
      box(-3,5.8,6.1,1.4,'#a8b3b8')
    }
    g.restore()
  }
  function build(n,density){
    ppm=density;span=size/ppm
    const lo=n-276,hi=n+276
    center=point(n)
    g.setTransform(1,0,0,1,0,0);box(0,0,size,size,'#426f40')
    g.setTransform(ppm,0,0,ppm,size/2-center.x*ppm,size/2-center.y*ppm)
    g.lineJoin='round'
    for(let i=lo;i<hi;i+=6)for(const side of [-1,1]){
      seed=wrap(i)*72613+side*4237
      const pit=wrap(i+144)<288
      if(pit)stands(i,side)
      local(i,side*(pit?37:21+depth(i,side)))
      for(let j=0;j<9;j++)tree(rnd()*8-4,side*(j*5+rnd()*3),3+rnd()*2.4)
      g.restore()
    }
    for(const side of [-1,1]){
      trace(lo,hi,i=>side*(10.5+depth(i,side)*.5),5,'#397358')
      trace(lo,hi,i=>side*(barrier(i,side)-1.45),3,'#397358')
      // A bed tapers to the same barrier the simulation uses.
      for(const [a,b,bank] of gravelBeds){
        if(bank!==side||a>hi||b<lo)continue
        g.beginPath()
        for(let i=a;i<=b;i+=2){let p=point(i,side*9.5);g.lineTo(p.x,p.y)}
        for(let i=b;i>=a;i-=2){let p=point(i,side*(barrier(i,side)-.4));g.lineTo(p.x,p.y)}
        g.closePath();g.fillStyle='#c8a77a';g.fill()
        seed=a
        for(let i=a;i<b;i++){
          local(i)
          for(let j=0;j<17;j++)box(rnd(),side*(9.6+rnd()*(2.4+depth(i,side))),.18+rnd()*.36,.15,rnd()<.5?'#96775199':'#f5deac99')
          g.restore()
        }
      }
      trace(lo,hi,i=>side*barrier(i,side),1.15,'#1c2932')
      trace(lo,hi,i=>side*(barrier(i,side)-.33),.42,'#ecedda')
      for(let i=lo;i<hi;i+=6)trace(i,i+5.85,j=>side*barrier(j,side),.74,i%24<12?'#fa4840':'#f6c437',1)
    }
    trace(lo,hi,0,19.2,'#e1e0cb')
    for(let i=lo;i<hi;i+=6)for(const j of [-1,1])trace(i,i+3,8.8*j,1.56,'#cf3e35',1)
    trace(lo,hi,0,16.35,'#faf7ed');trace(lo,hi,0,15.85,'#40464c')
    for(let t of [-4.5,-2,2,4.5])trace(lo,hi,t,1.4,'#161b221f')
    for(let i=lo;i<hi;i+=6){
      seed=wrap(i)*8793
      local(i)
      for(let j=0;j<47;j++)box(rnd()*6-3,rnd()*15.8-7.9,.12+rnd()*.22,.11,j%2?'#fff2':'#0c182831')
      if(abs(at(i).k)>.012){
        for(let j of [-1,1])box(-3,j*1.8,.5+rnd()*5,.4,'#14172033')
      }
      g.restore()
    }
    if(abs(n)<276||n>L-276){
      local(0)
      for(let i=0;i<32;i++)for(let j=0;j<3;j++)box(j*.5,i*.5-8,.51,.51,(i+j)%2?'#13171a':'#fff')
      g.restore()
      for(let i=0;i<10;i++){
        local(-4-i*8,i%2?3:-3)
        box(0,-2,.13,4,'#eee');box(-.95,-1.2,.1,2.4,'#fadb50')
        for(let t of [-2,2])box(-2,t,2,.13,'#eee')
        g.restore()
      }
    }
  }
  const buffer=document.createElement('canvas'),b=buffer.getContext('2d',{alpha:false})
  // Small compositors can struggle with a large CSS layer tilted in 3D.
  // In that case rotate into a compact buffer and sample horizontal rows
  // with the inverse ground projection. Keep the same camera and collisions.
  function software(cam,ctx){
    const w=ctx.canvas.width,h=ctx.canvas.height
    // Project the top and bottom of the actual viewport into the reference
    // plane. A fixed pad sized for the old tilt cuts off the approaching road.
    const den=cam.cr-cam.y*cam.sr/cam.f
    const top=cam.y/den,bottom=(H-cam.y)/(cam.cr+(H-cam.y)*cam.sr/cam.f)
    const k=min(w/W*den/cam.cr,h/(top+bottom))
    const sw=Math.ceil(W*k*cam.cr/den)+4,sh=Math.ceil((top+bottom)*k)+4
    if(buffer.width!==sw||buffer.height!==sh){buffer.width=sw;buffer.height=sh}
    const sy=top*k+2
    b.setTransform(1,0,0,1,0,0);b.fillStyle='#426f40';b.fillRect(0,0,sw,sh)
    b.setTransform(k,0,0,k,sw*.5,sy)
    b.rotate(cam.rot)
    b.drawImage(canvas,(center.x-cam.p.x-span/2)*cam.k,(center.y-cam.p.y-span/2)*cam.k,span*cam.k,span*cam.k)
    const stride=max(1,Math.floor(h/420))
    let row=-top
    for(let y=0;y<h;y+=stride){
      const rows=min(stride,h-y),v=(y+rows)*H/h-cam.y
      const next=v/(cam.cr+v*cam.sr/cam.f)
      const srcW=W*k*(1-(row+next)*.5*cam.sr/cam.f)
      ctx.drawImage(buffer,(sw-srcW)*.5,sy+k*row,srcW,(next-row)*k,0,y,w,rows)
      row=next
    }
  }
  function move(cam,ctx,compact){
    // Allow for a 24 m step either way from the tile centre and up to 23 m
    // of lateral runoff. Change density only when the tile needs replacing.
    const n=Math.round(cam.s/48)*48
    if(tile!==n||cam.radius+50>span/2){
      build(n,cam.radius<=120?6:cam.radius<=154?5:4)
      tile=n
    }
    if(canvas.hidden!==compact)canvas.hidden=compact
    if(compact){software(cam,ctx);return}
    const x=(center.x-cam.p.x-span/2)*cam.k,y=(center.y-cam.p.y-span/2)*cam.k
    canvas.style.transform='translate('+cam.x+'px,'+cam.y+'px) perspective('+cam.f+'px) rotateX('+cam.pitch+'rad) rotate('+cam.rot+'rad) translate('+x+'px,'+y+'px) scale('+cam.k/ppm+')'
  }
  return {move}
})()
