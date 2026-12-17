'use strict'
// Painted elevations used by the trackside scenery and the venue illustrations.
// All three use the same scale-independent brushwork.
const Landmark=(()=>{
  const tau=2*Math.PI
  function brush(g){
    const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
    function disc(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
    function ellipse(x,y,w,h,c,a=0){g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill()}
    function path(coords){
      g.beginPath();g.moveTo(coords[0],coords[1])
      for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1])
    }
    function poly(c,...coords){path(coords);g.closePath();g.fillStyle=c;g.fill()}
    function line(c,w,...coords){path(coords);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
    function ring(x,y,r,c,w){g.beginPath();g.arc(x,y,r,0,tau);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
    return {box,disc,line,poly,ring,ellipse}
  }
  // 236 units tall. Locations are measured from the centre of the base.
  function wheel(g,time){
    const {line,box,disc,ring}=brush(g)
    g.save();g.translate(0,-127)
    const point=(a,r)=>[r*Math.cos(a),r*Math.sin(a)]
    g.lineJoin='round'
    for(const side of [-1,1]){
      line('#303b50',8,side*64,127,0,0)
      line('#f8f3db',6,side*63,127,0,0)
    }
    for(let i=0;i<32;i++){
      const a=i*tau/32+time*.014,outer=point(a,99)
      line('#524e68',.85,...point(a,11),...outer)
      line('#dddde2',.9,...point(a-.45,16),...outer)
      line('#d12940',1.8,...outer,...point(a+.098,89),...point(a+.196,99))
      line('#fff3db',1.2,...point(a,30),...point(a+.196,30))
    }
    for(const [r,c,w] of [[100,'#8e273a',3],[98,'#ff654f',1.8],[89,'#e03b45',2.6],[65,'#dadadd',1.5],[30,'#ea4847',2]])ring(0,0,r,c,w)
    for(let i=0;i<32;i++){
      const a=i*tau/32+time*.014,[x,y]=point(a,100)
      const c=['#dc293d','#ec5640','#ffaf38','#31afaf','#2677b8','#2b599c','#923975','#df2e44'][i>>2]
      box(x-.9,y,1.8,4,'#253448');box(x-6,y+3,12,13,'#253448')
      box(x-5.6,y+2,11.2,12,c);box(x-4.6,y+4,9.2,6,'#1e405e')
      box(x-4,y+4,3,4,'#b3ecf5');box(x-6,y+2,12,1.2,'#fff6dd')
    }
    for(const side of [-1,1]){
      line('#7d3241',6,side*43,127,0,0)
      line('#fbf0d4',4,side*42,127,0,0)
      box(side*43-7,119,14,8,'#ba3234')
    }
    disc(0,0,16,'#d04146');disc(0,0,13,'#fff4d9');disc(0,0,8,'#d62c47')
    g.restore()
  }
  function tower(g){
    const {box,line,poly}=brush(g)
    box(-36,-164,72,164,'#c83226')
    box(-36,-164,10,164,'#761e25')
    box(31,-164,5,164,'#f2643d')
    for(let i=0;i<7;i++){
      const y=-146+i*21
      box(-39,y,79,4,'#73292a');box(-39,y-1,79,2,'#ffe6bd')
      box(-26,y+4,51,13,'#233747')
      for(let j=0;j<5;j++){
        box(-25+j*10,y+4,7,9,j%2?'#638897':'#8eb9bd')
        box(-25+j*10,y+4,1,13,'#ffd0a2')
      }
      box(-31,y+13,61,2,'#f76b40')
    }
    for(const d of [-1,1]){
      const x=d*34
      box(x-7,-172,14,172,'#f1422d')
      box(x-7,-172,4,172,'#90222b')
      box(x+5,-172,2,172,'#ff9669')
      for(let j=0;j<15;j++)box(x-2,-160+10*j,4,5,'#70212a')
    }
    box(-48,-178,96,7,'#fff0d2');box(-41,-183,82,5,'#34383a')
    box(-31,-194,62,11,'#cc3022')
    for(let i=0;i<3;i++)box(-24+i*16,-163,16,10,['#107754','#fff6e3','#ee372a'][i])
    line('#3a3131',1.4,0,-194,0,-221)
    poly('#ed3025',1,-220,32,-214,32,-200,1,-206)
    poly('#fff9e4',1,-220,21,-216,21,-202,1,-206)
    poly('#008c52',1,-220,11,-218,11,-204,1,-206)
  }
  function palm(g,seed){
    const {line,poly}=brush(g),bend=Math.sin(seed*4)*9
    line('#55392b',6,0,0,bend,-46,bend+1,-74)
    line('#be8854',2,1,0,bend+1,-46,bend+2,-74)
    g.save();g.translate(bend,-74)
    for(let j=0;j<13;j++){
      const a=j*2.4+seed,c=Math.cos(a),s=Math.sin(a)
      const x=c*39,y=10+s*26,top=y*.48-17
      poly(['#154537','#286141','#46783c','#709042'][j%4],0,1,x*.22,top,x*.65,top-2,x*.9,y*.75-6,x,y,x*.62,top+6,x*.25,top+7)
      line('#9caa55',.8,0,0,x*.24,top+3,x*.63,top,x*.87,y*.65-4)
      for(let m=2;m<=8;m++){
        const f=m/9,h=f*f*y-57*f*(1-f)
        line(j%2?'#255e3e':'#427a35',1.9,x*f,h,x*f+2*c,h+6)
      }
    }
    g.restore()
  }
  function yacht(g){
    const {box,line,poly}=brush(g)
    poly('#132c43',-84,-21,89,-23,65,-1,-72,0)
    poly('#fff9e6',-84,-26,90,-30,75,-15,-79,-10)
    poly('#dbe4e6',-64,-24,-60,-39,20,-39,56,-25)
    poly('#173952',-63,-29,-60,-37,18,-37,40,-30)
    box(-56,-48,61,9,'#fff9ef');box(-49,-46,50,6,'#387181')
    box(-61,-50,70,3,'#fffef5')
    line('#f2f3ee',2,-26,-50,-22,-71,-20,-50)
    line('#f2f3ee',2,-34,-60,-10,-60)
    for(let j=0;j<8;j++)box(-64+j*15,-22,10,4,'#234154')
    line('#fff7d8',1,56,-30,56,-35,85,-35,85,-30)
    line('#fff7d8',1,-80,-26,-80,-42)
    box(-90,-40,10,4,'#e7333d');box(-90,-36,10,4,'#fff5e3')
  }
  // The LED scoring tower on the climb to Turn 1. Render the visible
  // race order without reordering the simulation's car array.
  function pylon(g,order=[]){
    const {box,poly}=brush(g)
    const fog='#d0cbc2'
    box(-7,-18,14,18,'#26354a')
    box(-4,-18,4,18,'#8693a0')
    box(-13,-2,26,2,fog)
    poly('#2f4052',9,-100,15,-97,15,-17,9,-12)
    box(-13,-101,23,89,'#0a1627')
    box(-13,-101,23,1.3,fog)
    box(-13,-100,23,10,'#225983')
    box(-13,-91,23,1.8,'#ffc334')
    box(-13,-15,23,2,'#ecb546')
    g.save();g.scale(.1,.1)
    g.textAlign='center';g.textBaseline='middle'
    g.font='900 43px Arial';g.fillStyle='#fffcee';g.fillText('SONOMA',-16,-950,204)
    for(let j=0;j<6;j++){
      const row=order[j]
      if(!row)break
      const y=-829+j*115
      box(-121,y+48,210,5,'#3a4252')
      box(-64,y-40,14,79,row.color)
      g.font='bold 57px Arial';g.fillStyle='#ffcc51';g.fillText(j+1,-96,y,45)
      g.font='900 92px Arial';g.fillStyle='#fffbe0';g.fillText(row.number,18,y,127)
    }
    g.restore()
  }
  return {brush,wheel,tower,palm,yacht,pylon}
})()

// World-space track furniture. Anchor every sprite, bridge corner and
// tunnel light to the same graded ground projection as the tires.
const CircuitArt=(()=>{
  const {box,disc,poly,ellipse,line}=Landmark.brush(g)
  const routes={
    sonoma:{pylon:[[227,-17,23.5]],flags:[[-228,144,-1],[372,475,-1],
      [695,795,-1],[1332,1488,-1],[2388,2538,-1],[2694,2862,-1]]},
    suzuka:{wheel:[[-148,-21,24]],flags:[[-206,-125,-1],[20,144,-1],[569,730,-1],[1056,1220,1],
      [2370,2470,-1],[2870,2962,1],[3876,4060,1],[5145,5300,-1]]},
    imola:{tower:[[-87,17.8,19]],flags:[[-221,126,1],[633,934,1],[1318,1406,-1],
      [1540,1671,1],[2150,2250,1],[2570,2750,-1],[3072,3186,-1],[3840,4208,1]]},
    monaco:{flags:[[-232,135,-1],[182,294,-1],[789,911,1],[2030,2130,1],[2370,2410,1],[2656,2757,1],[2975,3014,-1]],
      palm:[[-216,-16,8],[-142,-16,8.2],[-78,-16,7.4],[95,-16,8.5],[332,-13,6.5],[547,-12,7.6],[755,-14,8.5],[818,-14,7],
        [872,-14,7.3],[996,13,8.1],[1262,-18,6.5],[1395,-13,7],[1468,-13,6.2],[2030,12,8],[2263,12,8],[2542,12,7],[2897,13,7]]}
  }
  // The active tile carries one layer of the figure eight. Cars and
  // track debris on the other deck must not appear to cut across it.
  function otherDeck(cam,s){
    if(circuit!=='suzuka')return false
    const a=wrap(cam.s),b=wrap(s)
    return abs(a-2580)<280&&abs(b-4790)<325||abs(a-4790)<280&&abs(b-2580)<325
  }
  function flag(kind,t,phase){
    const dir=sin(phase*224.7)>-.62?1:-1
    line('#233146',.097,0,0,0,-4.1)
    line('#faede5',.042,-.026,0,-.026,-4.1)
    disc(0,-4.14,.074,'#d4bba0')
    g.scale(dir,1)
    const wave=x=>-4+.089*x*sin(4*x-6*t+phase)
    for(let j=0;j<9;j++){
      const x=j*.211,y=wave(x),Y=wave(x+.216)
      const c=kind==='imola'?(phase%3===1?'#e4272f':['#039258','#fffde2','#e32838'][Math.floor(j/3)]):'#fffdf5'
      poly(c,x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
      if(kind==='sonoma'){
        for(let n=0;n<7;n++){
          const a=n*.182
          poly('#bf293b',x,y+a,x+.22,Y+a,x+.22,Y+a+.093,x,y+a+.093)
        }
        if(j<4){
          poly('#193f6a',x,y,x+.22,Y,x+.22,Y+.64,x,y+.64)
          for(let n=0;n<3;n++)disc(x+.11,y+.13+n*.19,.046,'#fffdf0')
        }
      }
      if(kind==='monaco')poly('#e52a3f',x,y,x+.22,Y,x+.22,Y+.6,x,y+.6)
      if(y>Y)poly('#08253825',x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
    }
    if(kind==='suzuka')disc(.94,wave(.94)+.62,.36,'#cc1742')
  }
  function furniture(cam,t,s,route){
    const list=[],radius=cam.radius+28
    function add(atS,d,h,type){
      const u=wrap(atS-s+L/2)-L/2
      if(abs(u)>radius)return
      const p=ground(cam,point(atS,d))
      if(!p||p.x+h*p.k<0||p.x-h*p.k>W||p.y< -4||p.y-h*p.k>H||p.z<.54)return
      list.push({p,h,type,atS,u})
    }
    for(const kind of ['wheel','tower','palm','pylon'])for(const entry of route[kind]||[])add(...entry,kind)
    for(const [a,b,side] of route.flags){
      const center=s>L/2&&a<0?s-L:s
      if(center<a-radius||center>b+radius)continue
      const step=circuit==='imola'?16:24
      for(let i=a;i<=b;i+=step)add(i,side*(barrier(i,side)+1.45),4.5,'flag')
    }
    list.sort((a,b)=>a.p.y-b.p.y)
    for(const {p,h,type,atS,u} of list){
      g.save();g.translate(p.x,p.y)
      const scale=p.k*(.55+.5*cam.sr)
      g.scale(scale,scale)
      // Low trees and towers on the inside of a bend fade when the
      // player looks across them with the free camera.
      const wide=type==='wheel'?.49:type==='tower'?.24:.31
      const clear=abs(p.x-cam.x)/scale-wide*h
      if(clear<3&&abs(u)>8)g.globalAlpha=.26+.74*clamp(clear/3,0,1)
      ellipse(.14*h,0,.23*h,.05*h,'#07192540',.2)
      if(type==='flag')flag(circuit,t,atS)
      else{
        const unit=h/(type==='wheel'?236:type==='tower'?221:103)
        g.scale(unit,unit)
        if(type==='pylon'){
          const order=cars.filter(c=>!c.d.out).sort((a,b)=>a.finished&&b.finished?a.place-b.place:
            a.finished?-1:b.finished?1:b.s-a.s)
          Landmark.pylon(g,order)
        }else Landmark[type](g,type==='wheel'?t:atS)
      }
      g.restore()
    }
  }
  const coords=p=>[p.x,p.y]
  function cross(cam,s,t){
    const below=abs(s-2580)<215
    if(!below&&abs(s-4790)>215)return
    const along=below?2580:4790,other=below?4790:2580
    const pt=(ds,d,h=0)=>{
      const p=ground(cam,point(other+ds,d))
      if(p)p.y-=p.k*cam.sr*h
      return p
    }
    // The lower carriageway is visible beyond both sides of the deck.
    function slab(a,b,d,e,h,c,dh=0){
      const corners=[pt(a,d,h),pt(b,d,h),pt(b,e,h+dh),pt(a,e,h+dh)]
      if(corners.every(Boolean))poly(c,...corners.flatMap(coords))
      else if(abs(b-a)>8&&corners.some(Boolean)){
        // Looking along the span can put one end behind the camera.
        slab(a,(a+b)*.5,d,e,h,c,dh)
        slab((a+b)*.5,b,d,e,h,c,dh)
      }
    }
    if(!below){
      for(const k of [-1,1]){
        for(const [w,c] of [[12.5,'#293941'],[11,'#568969'],[8.5,'#ece6ce'],[8,'#3c4348']])
          slab(14.9*k,132*k,-w,w,0,c)
        slab(14.9*k,24*k,-12.5,12.5,0,'#0916268c')
        slab(14*k,15*k,-12.5,12.5,0,'#d7d9cc')
      }
      return
    }
    const dist=abs(s-along)
    slab(-14,14,-11,13,0,'#00192b56')
    const alpha=clamp((dist-12)/15,0,1)
    if(!alpha)return
    g.save();g.globalAlpha=alpha
    for(const k of [-1,1]){
      slab(k*11.9,k*15,-10,11,0,'#40484a')
      slab(k*11.9,k*15,10,10,0,'#b2b6ab',6.6)
      slab(k*11.9,k*12.5,10,10,0,'#737978',6.6)
    }
    const d=s<along?1:-1
    // Continue the span into its embankments, even on wide displays.
    const span=132
    slab(-span,span,-10.5,10.5,7.8,'#647876')
    slab(-span,span,-9.6,9.6,7.8,'#35936c')
    slab(-span,span,-8.3,8.3,7.8,'#eeead8')
    slab(-span,span,-7.9,7.9,7.8,'#454b52')
    for(let x=-span;x<span;x+=6)for(const side of [-1,1])
      slab(x,x+3,side*8.2,side*9.2,7.8,'#dc3b3a')
    // Project cars on the upper span a second time with the bridge's
    // elevation. The usual ground pass excludes this deck at the crossing.
    for(const c of cars){
      if(c.finished||abs(wrap(c.s)-other)>span)continue
      const p=point(c.s,c.t),center=ground(cam,p),yaw=p.a+PI/2+c.yaw
      if(!center)continue
      g.save()
      if(project(cam,p,yaw,7.8)){
        center.y-=7.8*center.k*cam.sr
        const art=c.kind==='chariot'||c.kind==='pod'||c.kind==='bike'?ChaosArt:CarArt
        art.draw(g,c,t,{cam,center,rotation:yaw+cam.rot})
      }
      g.restore()
    }
    const edge=d*10.5
    slab(-span,span,edge,edge,5.1,'#253c4b',2.9)
    slab(-span,span,edge,edge,5.35,'#ba302d',2.2)
    slab(-span,span,edge,edge,7.6,'#e3e7db',.4)
    const mid=pt(0,edge,6.47)
    if(mid){
      const a=pt(-5,edge,6.47),b=pt(5,edge,6.47)
      if(a&&b){
        g.translate(mid.x,mid.y)
        g.rotate(atan2((b.y-a.y)*d,(b.x-a.x)*d));g.scale(mid.k,mid.k*cam.sr)
        g.fillStyle='#fffbe5';g.textAlign='center';g.textBaseline='middle'
        g.scale(.01,.01);g.font='italic 900 190px Arial';g.fillText('S U Z U K A',0,0)
      }
    }
    g.restore()
  }
  function tunnel(cam,s){
    if(s<1310||s>2110)return
    const a=max(1520,Math.floor((s-cam.radius-15)/6)*6),b=min(1910,s+cam.radius+16)
    function edge(i,d,z){
      const p=ground(cam,point(i,d))
      if(!p||p.z<.5)return
      return [p.x,p.y-p.k*z*cam.sr]
    }
    for(const d of [-7.67,7.67]){
      for(let i=a;i<b;i+=6){
        const A=edge(i,d,0),B=edge(i+6,d,0),C=edge(i+6,d,3.55),E=edge(i,d,3.55)
        if(!A||!B||!C||!E||A[1]<-120||E[1]>H+120)continue
        poly('#273342',...A,...B,...C,...E)
        const k=abs(A[1]-E[1])/3.55
        line('#101b27',max(1,k*.18),...A,...E)
        line('#ffe09b',max(1,.13*k),...A,...B)
        const m=edge(i+.6,d,3.19),n=edge(i+4.9,d,3.19)
        if(m&&n){
          line('#ffad454d',k*.8,...m,...n)
          line('#ffc148',k*.31,...m,...n)
          line('#fffadd',k*.15,...m,...n)
        }
        const strip=edge(i,d,1.08),end=edge(i+6,d,1.08)
        if(strip&&end)line('#71858a',k*.24,...strip,...end)
      }
    }
  }
  function glow(s){
    if(s<1516||s>1926)return
    const amount=clamp(min(s-1516,1915-s)/10,0,1)
    if(amount){
      const tint=g.createLinearGradient(0,0,0,H)
      tint.addColorStop(0,'#08182f44');tint.addColorStop(.55,'#c775251a');tint.addColorStop(1,'#0a132a62')
      g.globalAlpha=amount
      box(0,0,W,H,tint)
      box(0,0,W,H,'rgba(255,187,87,'+(.022+.021*cos(s*PI/6))+')')
      g.globalAlpha=1
    }
    if(s>1840&&s<1926){
      const light=clamp(min((s-1840)/65,(1926-s)/19),0,1)
      const gradient=g.createLinearGradient(0,0,0,H)
      gradient.addColorStop(0,'#fff9dbab');gradient.addColorStop(1,'#fff8e000')
      g.globalAlpha=light;box(0,0,W,H,gradient);g.globalAlpha=1
    }
  }
  function draw(cam,t){
    const route=routes[circuit]
    if(!route)return
    const s=wrap(cam.s)
    g.save();g.setTransform(D,0,0,D,0,0)
    if(circuit==='suzuka'&&abs(s-4790)<215)cross(cam,s,t)
    if(cam.pitch){
      if(circuit==='monaco')tunnel(cam,s)
      furniture(cam,t,s,route)
    }
    g.restore()
  }
  function foreground(cam,t){
    if(!cam.pitch)return
    const s=wrap(cam.s)
    const below=circuit==='suzuka'&&abs(s-2580)<215
    const inside=circuit==='monaco'&&s>1516&&s<1926
    if(!below&&!inside)return
    g.save();g.setTransform(D,0,0,D,0,0)
    if(below)cross(cam,s,t)
    else glow(s)
    g.restore()
  }
  return {draw,foreground,otherDeck}
})()
