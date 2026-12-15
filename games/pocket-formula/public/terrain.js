'use strict'
// Cache the circuit on a plane. The camera only moves the plane's transform
// between sections. All distances below use the physics path in metres.
const Terrain=(()=>{
  const canvas=document.getElementById('track'),g=canvas.getContext('2d',{alpha:false})
  const size=2048
  let ppm,span
  canvas.width=canvas.height=size
  let tile,center,seed,course,palette,grid,dry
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
    const k=rnd()
    if(dry){
      dot(x+1.2,y+1.1,r*.92,'#4339235c');dot(x,y,r*.85,'#525632')
      dot(x-.5,y-.6,r*.71,k<.5?'#6a773f':'#787741');dot(x-1.1,y-1,r*.42,'#a09d59')
      return
    }
    const base=k<.4?'#164835':k<.8?'#255636':'#416338'
    dot(x+1.4,y+1.2,r*1.1,'#0b251d61')
    dot(x,y,r,'#153c2a');dot(x-.4,y-.5,r*.94,base)
    dot(x-.85,y-.93,r*.63,k<.4?'#306135':'#497537')
    dot(x-1.1,y-1,r*.34,'#77974071')
  }
  // Keep paint and foliage anchored to the same metres across laps. The
  // circuit lengths aren't multiples of the 6 m curb and grandstand repeat.
  function repeats(lo,hi,draw){
    for(let lap=Math.floor(lo/L);lap<=Math.floor(hi/L);lap++){
      const from=max(0,lo-lap*L),to=min(L,hi-lap*L)
      for(let i=Math.floor(from/6)*6;i<to;i+=6)draw(i,min(6,L-i))
    }
  }
  function crowd(i){
    local(i,-21);g.scale(1,-1)
    box(-3,-6,6.1,15,'#252d32');box(-3,-6,6.1,.4,'#a6b7ba')
    for(let row=0;row<10;row++){
      box(-3,row-4.8,6.1,.15,'#82949c')
      for(let col=0;col<7;col++){
        const x=col*.82-2.55+rnd()*.16,y=row-4.46+rnd()*.3
        dot(x,y,.36,['#d33a32','#6c7d8e','#dcdbd0','#1a3445','#e9b42f'][Math.floor(rnd()*5)])
        dot(x-.05,y-.17,.17,'#dec5a3')
      }
    }
    box(-3,5.8,6.1,1.4,'#a8b3b8')
    g.restore()
  }
  function lettering(text,x,y,size,ink){
    g.save();g.translate(x,y);g.rotate(PI/2);g.scale(size/64,size/64)
    g.font='900 64px Arial';g.textAlign='center';g.textBaseline='middle'
    g.fillStyle=ink;g.fillText(text,0,0);g.restore()
  }
  function garage({id,stop},spacing,number){
    const paint=colors[id],white='#f8faf7',charcoal='#222e37'
    local(stop,Pit.stall)
    // Concrete crew apron, stop mark and matching overhead fascia.
    // Scale only the building. The car and the crew keep their sizes.
    const width=9
    g.save();g.scale(spacing/(2*width),1)
    box(-width,3,width*2+.08,16,'#28333e')
    box(-width,3,width*2,.78,paint)
    box(-width,3.85,width*2,.46,'#060e17')
    box(-width,4.4,width*2-.2,12,'#b0bbc2')
    for(let j=0;j<9;j++)box(-width+.26+j*width*.22,4.65,.14,11.5,'#dfe7ec')
    box(-width,5,width*2,.28,'#65737d')
    box(-width,13,width*2,.36,'#7c898e')
    // Skylights, service vents and a bay sign on each roof.
    for(const side of [-1,1]){
      box(side*5.7-1.1,6,2.5,5.1,'#70828e')
      box(side*5.7-1.3,5.8,2.5,5,'#e1e5e4')
      for(let j=0;j<5;j++)box(side*5.7-1.06,6.3+.8*j,1.98,.48,'#647782')
    }
    box(-3.1,5.5,6.2,6.2,charcoal);box(-3.1,5.5,6.2,.82,paint)
    lettering(String(number).padStart(2,'0'),-.18,8.9,3.1,white)
    g.restore()
    // Keep the middle clear for the live pit crew and stopped car.
    box(-5.2,-2.46,10.4,4.92,paint+'52')
    const equipment=min(6.9,spacing/2-.67)
    for(const side of [-1,1]){
      box(-5.2,side*2.3-.1,10.4,.22,paint)
      box(side*5.1-.12,-2.4,.24,4.8,white)
      box(-1.1,side*1.78-.09,3.6,.2,white)
      box(2.5,side*1.33-.42,.25,.86,white)
      box(side*equipment-.58,1.35,1.16,1.32,charcoal)
      box(side*equipment-.58,1.45,1.16,.46,paint)
      dot(side*equipment,.33,.53,'#152029');dot(side*equipment,.33,.21,'#929fa5')
    }
    g.restore()
  }
  function arrow(s,t,bend,ink){
    local(s,t);g.rotate(bend)
    g.beginPath();g.moveTo(-1.6,-1.1);g.lineTo(.26,-1.1);g.lineTo(1.9,0)
    g.lineTo(.26,1.1);g.lineTo(-1.6,1.1);g.lineTo(.1,0)
    g.closePath();g.fillStyle=ink;g.fill();g.restore()
  }
  function pitLane(){
    const {entry,open,limit,release,exit,path,outer,lane}=Pit
    const yellow='#ffdc48',white='#f3f4de'
    // Lay continuous asphalt over the curb and wall in the two openings.
    // The wall on the inside of the access road is rebuilt only between
    // the limiter lines. Traffic in either direction sees the same gap.
    g.beginPath()
    for(let i=open;i<=exit;i+=2){
      const p=point(i,7.81);g.lineTo(p.x,p.y)
    }
    for(let i=exit;i>=open;i-=2){
      const p=point(i,outer(i));g.lineTo(p.x,p.y)
    }
    g.closePath();g.fillStyle='#505961';g.fill()
    trace(open,exit,7.95,.22,white)
    trace(open,exit,outer,.86,'#23313b')
    trace(open,exit,i=>outer(i)-.16,.33,'#dae3e5')
    trace(limit,release,21.2,5.65,'#899096')
    trace(limit,release,18.42,.2,white)
    trace(limit,release,12.6,1.16,'#202a31')
    trace(limit,release,12.53,.7,'#c0c8c9')
    for(let i=limit;i<release;i+=8){
      trace(i,min(i+4,release),12.53,.65,'#e5523d')
      trace(i,min(i+4,release),lane,.16,'#c8d2cd')
    }
    for(const [start,end] of [[open,limit],[release,exit]]){
      trace(start,end,path,.26,yellow)
      for(let i=start+5;i<end-3;i+=10){
        trace(i,i+4,12.6,.2,white)
        if(abs(path(i)-12.6)>2.6&&outer(i)>13.2){
          local(i,12.6);dot(.11,.1,.37,'#17222e');dot(0,0,.32,'#ff6928');dot(0,0,.14,white);g.restore()
        }
      }
      for(let i=start+8;i<end-5;i+=17){
        if(i<limit&&limit-i<24)continue
        arrow(i,path(i),Math.atan((path(i+1)-path(i-1))*.5),yellow)
      }
    }
    for(const i of [entry+8,open-12]){
      local(i,6.12);box(-2.2,-1.66,4.4,3.32,'#223642')
      lettering('PIT',0,0,1.78,yellow);g.restore()
      arrow(i+5,6.32,.28,yellow)
    }
    local(limit-11,path(limit-11))
    dot(0,0,2.45,'#de342f');dot(0,0,1.97,'#fffdf7');lettering('80',0,0,2.13,'#101923')
    g.restore()
    for(const i of [limit,release]){
      local(i,13.1);box(-.18,0,.36,10.5,white)
      box(-.8,-1.1,1.6,1.2,'#202733')
      dot(0,-.55,.43,i===limit?'#f9422e':'#55f393')
      g.restore()
    }
    const {spacing,bays}=Pit.layout(grid)
    bays.forEach((bay,i)=>garage(bay,spacing,i+1))
  }
  function build(n,density){
    ppm=density;span=size/ppm
    const lo=n-276,hi=n+276
    center=point(n)
    g.setTransform(1,0,0,1,0,0);box(0,0,size,size,dry?'#b5a36f':'#426f40')
    g.setTransform(ppm,0,0,ppm,size/2-center.x*ppm,size/2-center.y*ppm)
    g.lineJoin='round'
    repeats(lo,hi,i=>{
      const s=wrap(i+L/2)-L/2
      for(const side of [-1,1]){
        seed=i*72613+side*4237
        const stands=side<0&&abs(s)<144
        const garages=side>0&&s>=Pit.open-6&&s<=Pit.exit+6
        if(stands)crowd(i)
        const trees=stands?37:garages?Pit.outer(s)+20:21+depth(i,side)
        local(i,side*trees)
        for(let j=0;j<9;j++){
          const x=rnd()*8-4,y=side*(j*5+rnd()*3)
          if(dry&&rnd()<.6)dot(x,y,.5+rnd()*2.7,'#98844951')
          else tree(x,y,3+rnd()*2.4)
        }
        g.restore()
      }
    })
    for(const side of [-1,1]){
      trace(lo,hi,i=>side*(10.5+depth(i,side)*.5),5,dry?'#99815d':'#397358')
      trace(lo,hi,i=>side*(barrier(i,side)-1.45),3,dry?'#99815d':'#397358')
      // A bed tapers to the same barrier the simulation uses.
      for(const [a,b,bank] of gravelBeds){
        if(bank!==side||(wrap(a-lo)>hi-lo&&wrap(lo-a)>b-a))continue
        g.beginPath()
        for(let i=a;i<=b;i+=2){let p=point(i,side*9.5);g.lineTo(p.x,p.y)}
        for(let i=b;i>=a;i-=2){let p=point(i,side*(barrier(i,side)-.4));g.lineTo(p.x,p.y)}
        g.closePath();g.fillStyle=dry?'#e0c395':'#c8a77a';g.fill()
        seed=a
        for(let i=a;i<b;i++){
          local(i)
          for(let j=0;j<17;j++)box(rnd(),side*(9.6+rnd()*(2.4+depth(i,side))),.18+rnd()*.36,.15,rnd()<.5?'#96775199':'#f5deac99')
          g.restore()
        }
      }
      trace(lo,hi,i=>side*barrier(i,side),1.15,'#1c2932')
      trace(lo,hi,i=>side*(barrier(i,side)-.33),.42,'#ecedda')
      repeats(lo,hi,(i,len)=>trace(i,i+len,j=>side*barrier(j,side),.74,
        dry?(i%24<12?'#2967a4':'#fff9e5'):(i%24<12?'#fa4840':'#f6c437'),1))
    }
    trace(lo,hi,0,19.2,'#e1e0cb')
    repeats(lo,hi,(i,len)=>{
      for(const j of [-1,1])trace(i,i+min(3,len),8.8*j,1.56,dry?'#3371a3':'#cf3e35',1)
    })
    trace(lo,hi,0,16.35,'#faf7ed');trace(lo,hi,0,15.85,'#40464c')
    for(let t of [-4.5,-2,2,4.5])trace(lo,hi,t,1.4,'#161b221f')
    repeats(lo,hi,i=>{
      seed=i*8793
      local(i)
      for(let j=0;j<47;j++)box(rnd()*6-3,rnd()*15.8-7.9,.12+rnd()*.22,.11,j%2?'#fff2':'#0c182831')
      if(abs(at(i).k)>.012){
        for(let j of [-1,1])box(-3,j*1.8,.5+rnd()*5,.4,'#14172033')
      }
      g.restore()
    })
    if(lo<Pit.exit&&hi>Pit.entry)pitLane()
    if(lo<=0&&hi>=-10-(grid.length-1)*8){
      local(0)
      for(let i=0;i<32;i++)for(let j=0;j<3;j++)box(j*.5,i*.5-8,.51,.51,(i+j)%2?'#13171a':'#fff')
      g.restore()
      for(let i=0;i<grid.length;i++){
        local(-7-i*8,i%2?3:-3)
        box(3,-2,.13,4,'#eee');box(2.05,-1.2,.1,2.4,'#fadb50')
        for(let t of [-2,2])box(1,t,2,.13,'#eee')
        g.restore()
      }
    }
  }
  const buffer=document.createElement('canvas'),b=buffer.getContext('2d',{alpha:false})
  // Rotate once into a buffer, then sample the inverse perspective and
  // elevation for each screen band. The buffer stays fixed as grades change.
  function software(cam,ctx,compact){
    const w=ctx.canvas.width,h=ctx.canvas.height
    // Project the top and bottom of the actual viewport into the reference
    // plane. A fixed pad sized for the old tilt cuts off the approaching road.
    const den=cam.cr-cam.y*cam.sr/cam.f
    const top=cam.y/den,bottom=(H-cam.y)/(cam.cr+(H-cam.y)*cam.sr/cam.f)
    const fine=!compact&&quality==='High'
    const k=min(w/W*den/cam.cr,h/(top+bottom))*(compact?1:fine?1.65:1.22)
    const sw=Math.ceil(W*k*cam.cr/den)+4,sh=Math.ceil((top+bottom)*k)+4
    if(buffer.width!==sw||buffer.height!==sh){buffer.width=sw;buffer.height=sh}
    const sy=top*k+2
    b.setTransform(1,0,0,1,0,0);b.fillStyle=dry?'#b5a36f':'#426f40';b.fillRect(0,0,sw,sh)
    b.setTransform(k,0,0,k,sw*.5,sy)
    b.rotate(cam.rot)
    b.drawImage(canvas,(center.x-cam.p.x-span/2)*cam.k,(center.y-cam.p.y-span/2)*cam.k,span*cam.k,span*cam.k)
    const stride=max(1,Math.round(h/(compact?350:fine?850:500)))
    let row=-top,source=row
    for(let y=0;y<h;y+=stride){
      const rows=min(stride,h-y),v=(y+rows)*H/h-cam.y
      const next=v/(cam.cr+v*cam.sr/cam.f)
      const srcW=W*k*(1-(row+next)*.5*cam.sr/cam.f)
      const stop=cam.hill?cam.hill.inverse(next):next
      ctx.drawImage(buffer,(sw-srcW)*.5,sy+k*source,srcW,(stop-source)*k,0,y,w,rows)
      row=next;source=stop
    }
  }
  function move(cam,ctx,compact){
    // Allow for a 24 m step either way from the tile centre and up to 23 m
    // of lateral runoff. Change density only when the tile needs replacing.
    const n=Math.round((wrap(cam.s+L/2)-L/2)/48)*48
    const paint=colors.join(',')
    if(tile!==n||cam.radius+50>span/2||course!==circuit||palette!==paint||grid!==startGrid){
      course=circuit;dry=circuit==='laguna';palette=paint;grid=startGrid
      build(n,cam.radius<=120?6:cam.radius<=154?5:4)
      tile=n
    }
    const scan=compact||!!cam.hill
    if(canvas.hidden!==scan)canvas.hidden=scan
    if(scan){software(cam,ctx,compact);return}
    const x=(center.x-cam.p.x-span/2)*cam.k,y=(center.y-cam.p.y-span/2)*cam.k
    canvas.style.transform='translate('+cam.x+'px,'+cam.y+'px) perspective('+cam.f+'px) rotateX('+cam.pitch+'rad) rotate('+cam.rot+'rad) translate('+x+'px,'+y+'px) scale('+cam.k/ppm+')'
  }
  return {move,invalidate(){tile=undefined}}
})()
