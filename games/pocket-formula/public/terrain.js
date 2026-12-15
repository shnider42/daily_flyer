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
  const pines=[],woods=[]
  function spruce(n){
    if(pines[n])return pines[n]
    const crown=pines[n]=document.createElement('canvas')
    crown.width=crown.height=72
    const c=crown.getContext('2d')
    // Independent of tile order, including when racing backwards.
    const layers=n%3===0?['#102e29','#1b493a','#27604a','#54805a','#88aa6b']:
      n%3===1?['#162f25','#204c32','#316238','#56804a','#96ac57']:
      ['#102c2b','#194332','#255340','#347257','#749d70']
    c.translate(36,36)
    for(let j=0;j<5;j++){
      c.translate(j===1?-6:-1.3,j===1?-5:-1.4)
      c.rotate(.39+n*.6)
      const tips=12-j,r=31-j*j*1.45
      c.beginPath()
      for(let i=0;i<tips*2;i++){
        const a=PI*i/tips,d=r*(i%2?.62:.92+.08*sin(i*13+n+j))
        c.lineTo(cos(a)*d,sin(a)*d)
      }
      c.closePath();c.fillStyle=layers[j];c.fill()
      c.rotate(-.39-n*.6)
    }
    return crown
  }
  // Cache clusters of overlapping trees. A whole tile needs fewer than
  // 200 image draws, even in the dense forest around Kesselchen.
  function forest(side){
    const slot=Math.floor(rnd()*16)
    let strip=woods[slot]
    if(!strip){
      seed=917*slot+103
      strip=woods[slot]=document.createElement('canvas')
      strip.width=100;strip.height=280
      const trees=strip.getContext('2d')
      for(let j=0;j<9;j++){
        const x=50+rnd()*36-18,y=30+j*25+rnd()*15,r=16+rnd()*11
        trees.drawImage(spruce(Math.floor(rnd()*8)),x-r,y-r,2.3*r,2.3*r)
      }
    }
    g.scale(1,side)
    g.drawImage(strip,-10,-6,20,56)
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
    g.save();g.scale(spacing/(2*width),Pit.side)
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
    g.scale(1,Pit.side) // Keep the number legible at the mirrored garages.
    lettering(String(number).padStart(2,'0'),-.18,8.9*Pit.side,3.1,white)
    g.restore()
    g.scale(1,Pit.side)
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
    const {entry,open,limit,release,exit,path,outer,lane,side}=Pit
    const yellow='#ffdc48',white='#f3f4de'
    // Lay continuous asphalt over the curb and wall in the two openings.
    // The wall on the inside of the access road is rebuilt only between
    // the limiter lines. Traffic in either direction sees the same gap.
    g.beginPath()
    for(let i=open;i<=exit;i+=2){
      const p=point(i,side<0?-7.54:7.81);g.lineTo(p.x,p.y)
    }
    for(let i=exit;i>=open;i-=2){
      const p=point(i,outer(i));g.lineTo(p.x,p.y)
    }
    g.closePath();g.fillStyle='#505961';g.fill()
    trace(open,exit,side<0?-7.62:7.95,.22,white)
    trace(open,exit,outer,.86,'#23313b')
    trace(open,exit,i=>outer(i)-side*.16,.33,'#dae3e5')
    trace(limit,release,side*21.2,5.65,'#899096')
    trace(limit,release,side*18.42,.2,white)
    trace(limit,release,side*12.6,1.16,'#202a31')
    trace(limit,release,side*12.53,.7,'#c0c8c9')
    for(let i=limit;i<release;i+=8){
      trace(i,min(i+4,release),side*12.53,.65,'#e5523d')
      trace(i,min(i+4,release),lane,.16,'#c8d2cd')
    }
    for(const [start,end] of [[open,limit],[release,exit]]){
      trace(start,end,path,.26,yellow)
      for(let i=start+5;i<end-3;i+=10){
        trace(i,i+4,side*12.6,.2,white)
        if(abs(path(i)-side*12.6)>2.6&&abs(outer(i))>13.2){
          local(i,side*12.6);dot(.11,.1,.37,'#17222e');dot(0,0,.32,'#ff6928');dot(0,0,.14,white);g.restore()
        }
      }
      for(let i=start+8;i<end-5;i+=17){
        if(i<limit&&limit-i<24)continue
        arrow(i,path(i),Math.atan((path(i+1)-path(i-1))*.5),yellow)
      }
    }
    for(const i of [entry+8,open-12]){
      local(i,side*6.12);box(-2.2,-1.66,4.4,3.32,'#223642')
      lettering('PIT',0,0,1.78,yellow);g.restore()
      arrow(i+5,side*6.32,side*.28,yellow)
    }
    local(limit-11,path(limit-11))
    dot(0,0,2.45,'#de342f');dot(0,0,1.97,'#fffdf7');lettering('80',0,0,2.13,'#101923')
    g.restore()
    for(const i of [limit,release]){
      local(i,side*13.1);g.scale(1,side);box(-.18,0,.36,10.5,white)
      box(-.8,-1.1,1.6,1.2,'#202733')
      dot(0,-.55,.43,i===limit?'#f9422e':'#55f393')
      g.restore()
    }
    const {spacing,bays}=Pit.layout(grid)
    bays.forEach((bay,i)=>garage(bay,spacing,i+1))
  }
  // Campers and fans gather behind the rail in the open spectator areas.
  function camp(i,side){
    local(i,side*(barrier(i,side)+5))
    g.scale(1,side)
    const colors=['#c44534','#228393','#dfab34','#384d67','#e3dfcb']
    if(i%18===0){
      const tent=colors[Math.floor(rnd()*colors.length)]
      box(-2,2,6,5,'#11292770');box(-3,1,6,5,tent)
      g.beginPath();g.moveTo(-3,1);g.lineTo(3,1);g.lineTo(1,3.5);g.lineTo(-1,3.5)
      g.closePath();g.fillStyle='#fff4';g.fill()
      box(-1,3.4,2,.2,'#fffe')
    }
    for(let j=0;j<10;j++){
      const x=rnd()*5.8-2.9,y=rnd()*1.6-1.6
      dot(x+.22,y+.23,.46,'#0e2b2388')
      dot(x,y,.39,colors[Math.floor(rnd()*colors.length)])
      dot(x-.04,y-.1,.2,'#eed5b0')
    }
    g.restore()
  }
  function armco(lo,hi,side){
    const rail=i=>side*barrier(i,side)
    trace(lo,hi,rail,1.22,'#29393d')
    trace(lo,hi,rail,.79,'#8a9999')
    trace(lo,hi,i=>rail(i)-side*.29,.25,'#e9ebe4')
    repeats(lo,hi,i=>{
      local(i,rail(i));g.scale(1,side)
      box(-.19,.3,.38,.64,'#263239')
      if(i%24===0){
        box(-.32,.75,.64,1.27,'#f6f5e8')
        box(-.32,1.1,.64,.48,side>0?'#dd462a':'#1d2832')
      }
      g.restore()
    })
  }
  function nordSigns(lo,hi){
    if(lo<=17&&hi>=17){
      local(17)
      lettering('NORDSCHLEIFE',0,0,1.48,'#fffdf1bd')
      for(const [j,ink] of ['#191d23','#db3d30','#eab936'].entries())box(-1.32,-6+4*j,.38,4,ink)
      g.restore()
    }
    for(let km=1;km*1000<L;km++){
      const i=km*1000
      if(wrap(i-lo)>hi-lo)continue
      // Stay near the rail and clear of the runoff to keep these in
      // portrait view as drivers turn in.
      const side=depth(i,1)>0||(!depth(i,-1)&&at(i-35).k>0)?-1:1
      local(i,side*(barrier(i,side)+1.98))
      box(-2.65,-1.32,5,3.1,'#11292266')
      box(-2.5,-1.55,5,3.1,'#f2f1db')
      box(-2.35,-1.4,4.7,2.8,'#253438')
      lettering(String(km),.59,0,1.89,'#ffffed')
      lettering('km',-1.28,0,1.16,'#ffffed')
      for(const [j,ink] of ['#090f11','#de392e','#f8c638'].entries())box(1.9,-1.5+j,.52,1,ink)
      g.restore()
    }
    // Faded messages painted on the road, grouped at popular viewpoints.
    const fans={Hatzenbach:'RING', 'Adenauer Forst':'EIFEL',Breidscheid:'MIA + BEN',
      'Hohe Acht':'24 H',Brünnchen:'GRÜNE HÖLLE',Pflanzgarten:'GAS!', 'Döttinger Höhe':'VOLLGAS!'}
    repeats(lo,hi,i=>{
      const name=at(i).section
      if(!fans[name]||name===at(i-6).section)return
      local(i);g.rotate(-.17)
      lettering(fans[name],0,0,fans[name].length>9?1.53:1.92,'#fffdeb9e')
      box(-1.23,-3.83,.22,7.53,'#e2ddbc8c')
      g.restore()
      local(i+14,3.4);g.rotate(.21)
      if(name==='Breidscheid'||name==='Brünnchen'){
        g.beginPath();g.moveTo(-1.6,0)
        g.bezierCurveTo(1.1,-4.6,2.9,-.84,1.23,0)
        g.bezierCurveTo(2.9,.84,1.1,4.6,-1.6,0)
        g.lineWidth=.37;g.strokeStyle='#ff6961ad';g.stroke()
      }else if(name==='Hohe Acht'||name==='Döttinger Höhe'){
        for(let x=0;x<3;x++)for(let y=0;y<6;y++)
          box(.85*x,-2.55+.85*y,.86,.86,(x+y)%2?'#161b2291':'#fffdedaa')
      }
      g.restore()
    })
  }
  // The light, jointed concrete sits on the inside of both Karussells.
  // Follow the simulated crossfall, including its tapered entry and exit.
  function concrete(lo,hi){
    const edge=i=>-7.5+10.6*clamp((at(i).bank||0)/.3,0,1)
    for(let i=lo;i<hi;i++){
      if(!at(i).bank)continue
      const a=i-1
      while(i<hi&&at(i).bank)i++
      g.beginPath()
      for(let j=a;j<=i;j++){const p=point(j,-7.5);g.lineTo(p.x,p.y)}
      for(let j=i;j>=a;j--){const p=point(j,edge(j));g.lineTo(p.x,p.y)}
      g.closePath();g.fillStyle='#b9b5a7';g.fill()
      trace(a,i,edge,.25,'#74736e',1)
      for(let j=a;j<i;j++){
        if(wrap(j)%5)continue
        local(j);box(-.09,-7.5,.18,edge(j)+7.5,'#676661')
        box(.09,-7.5,.14,edge(j)+7.5,'#dbd8ca');g.restore()
      }
    }
  }
  function roadCourse(lo,hi){
    const nord=course==='nord'
    repeats(lo,hi,i=>{
      const s=wrap(i+L/2)-L/2
      for(const side of [-1,1]){
        seed=i*72613+side*4237
        const stands=side<0&&abs(s)<144
        const garages=side>0&&s>=Pit.open-6&&s<=Pit.exit+6
        if(stands)crowd(i)
        const spectators=nord&&side>0&&['Adenauer Forst','Brünnchen','Pflanzgarten'].includes(at(i).section)
        if(spectators)camp(i,side)
        const trees=stands?37:garages?Pit.outer(s)+20:(spectators?30:21)+depth(i,side)
        local(i,side*trees)
        if(nord)forest(side)
        else for(let j=0;j<9;j++){
          const x=rnd()*8-4,y=side*(j*5+rnd()*3)
          if(dry&&rnd()<.6)dot(x,y,.5+rnd()*2.7,'#98844951')
          else tree(x,y,3+rnd()*2.4)
        }
        g.restore()
      }
    })
    const verge=dry?'#99815d':nord?'#4d7b46':'#397358'
    for(const side of [-1,1]){
      trace(lo,hi,i=>side*(10.5+depth(i,side)*.5),5,verge)
      trace(lo,hi,i=>side*(barrier(i,side)-1.45),3,verge)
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
      if(nord){armco(lo,hi,side);continue}
      trace(lo,hi,i=>side*barrier(i,side),1.15,'#1c2932')
      trace(lo,hi,i=>side*(barrier(i,side)-.33),.42,'#ecedda')
      repeats(lo,hi,(i,len)=>trace(i,i+len,j=>side*barrier(j,side),.74,
        dry?(i%24<12?'#2967a4':'#fff9e5'):(i%24<12?'#fa4840':'#f6c437'),1))
    }
    trace(lo,hi,0,19.2,nord?'#f6f4ec':'#e1e0cb')
    repeats(lo,hi,(i,len)=>{
      for(const j of [-1,1])trace(i,i+min(3,len),8.8*j,1.56,dry?'#3371a3':'#cf3e35',1)
    })
    trace(lo,hi,0,16.35,'#faf7ed');trace(lo,hi,0,15.85,'#40464c')
    if(nord){concrete(lo,hi);nordSigns(lo,hi)}
    for(let t of [-4.5,-2,2,4.5])trace(lo,hi,t,1.4,'#161b221f')
  }

  // Indy has bleachers covering much of the lap. Reuse eight small
  // textured sections instead of redrawing every spectator at speed.
  const bleachers=[]
  function stands(i){
    const slot=(i/6)%8
    let strip=bleachers[slot]
    if(!strip){
      strip=bleachers[slot]=document.createElement('canvas')
      strip.width=40;strip.height=96
      const seats=strip.getContext('2d')
      seats.fillStyle='#263341';seats.fillRect(0,0,40,96)
      const shirts=['#ec5842','#546980','#f0ebdd','#1a3445','#dba330','#368dba']
      for(let y=5;y<90;y+=8){
        seats.fillStyle='#96a5ae';seats.fillRect(0,y-3,40,1)
        for(let x=3;x<40;x+=5){
          const offset=rnd()*1.8
          seats.fillStyle=shirts[Math.floor(rnd()*shirts.length)]
          seats.fillRect(x-2,y+offset,4,4)
          seats.fillStyle='#e0bfa4';seats.fillRect(x-1,y-1+offset,2,2)
        }
      }
      seats.fillStyle='#bbc3c8';seats.fillRect(0,88,40,5)
    }
    local(i,14);g.drawImage(strip,-3.35,0,6.7,15);g.restore()
  }
  function oval(lo,hi){
    const width=i=>at(i).halfWidth
    // Mown infield, service road and grandstands on the outside wall.
    for(let j=0;j<7;j++)trace(lo,hi,-16-8*j,4.05,'#83a74650',4)
    trace(lo,hi,-47,9,'#7d817e',4)
    trace(lo,hi,-47,.2,'#e8e8d0',4)
    trace(lo,hi,18,16,'#58636b')
    trace(lo,hi,11.55,5.7,'#a5adaf')
    trace(lo,hi,13.8,.45,'#434d54')
    repeats(lo,hi,(i,len)=>{
      const p=at(i)
      seed=i*72613+231
      if(p.turn||i<1250||i>2770){
        // Split the bleachers with stairs and a darker deck behind.
        if(i%78)stands(i)
        else{
          local(i,14)
          for(let j=0;j<12;j++)box(-3,j*1.1,6.2,.86,'#a9b1b7')
          g.restore()
        }
      }else{
        local(i,23)
        for(let j=0;j<3;j++)tree(rnd()*5-2,j*7+rnd()*3,4+rnd())
        g.restore()
      }
      // Turn markers and staggered lettering on the grass.
      if(i%108===0&&p.turn){
        local(i,-19);g.rotate(PI/2)
        box(-4.2,-3.8,8.4,7.6,'#284a38')
        box(-3.7,-3.4,7.4,6.8,'#e9e9da')
        box(-3.3,-3,6.6,6,'#173a4c')
        g.rotate(-PI/2);lettering('T'+p.turn,0,0,3.9,'#f4f6e6');g.restore()
      }
      if(i%282===0&&(i>220&&i<L-220)){
        local(i,-29);g.rotate(-PI/2)
        lettering('INDIANAPOLIS',0,0,4.5,'#f5f0dc')
        g.restore()
      }
    })
    // Variable-width racing surface and a dashed line on the apron.
    trace(lo,hi,0,20.8,'#525a60')
    trace(lo,hi,-11.6,2.55,'#55833d')
    trace(lo,hi,-12.6,.76,'#c9ccbe')
    trace(lo,hi,-12.89,.29,'#354238')
    for(const sign of [-1,1]){
      trace(lo,hi,i=>sign*(width(i)-3),6.1,'#41484d')
      trace(lo,hi,i=>sign*width(i),.22,'#f8f7e9')
    }
    trace(lo,hi,0,6,'#41484d')
    // The rubbered groove moves down from the outside of the straight
    // towards the left-hand apex, with a lighter secondary high line.
    for(const t of [-1,1]){
      trace(lo,hi,i=>2.8+t-7*at(i).groove,.92,'#1b20292a')
      trace(lo,hi,i=>5.3+t-4*at(i).groove,.82,'#111a2219')
    }
    trace(lo,hi,i=>barrier(i,1),1.22,'#faf9ee')
    trace(lo,hi,i=>barrier(i,1)+.65,.48,'#273241')
    trace(lo,hi,i=>barrier(i,1)+1.3,.8,'#6c7981')
    trace(lo,hi,i=>barrier(i,1)+1.55,.2,'#d7e4e9')
    repeats(lo,hi,(i,len)=>{
      // Fence stanchions cast their shadows across the wall. Mark the
      // inside edge at intervals rather than adding another solid line.
      local(i,barrier(i,1))
      box(-.11,.55,.24,2.4,'#253341')
      box(-.11,1.75,.12,1.2,'#e3e5e6')
      g.rotate(.28);box(-.12,-3.2,.27,3.8,'#0b16244c')
      g.restore()
      trace(i,i+min(2,len),j=>-width(j)-.74,.18,'#ebd977',1)
    })
  }
  function bricks(){
    // One yard of exposed brick across the finish, flanked in white.
    local(0)
    box(-.62,-7.6,1.24,15.2,'#faf8ed')
    box(-.4572,-7.6,.9144,15.2,'#773a2e')
    seed=1909
    for(let j=0;j<4;j++)for(let i=0;i<38;i++){
      box(-.4572+.2286*j,-7.6+.4*i,.206,.365,rnd()<.55?'#be603f':'#d18057')
    }
    g.restore()
  }
  function build(n,density){
    ppm=density;span=size/ppm
    const lo=n-276,hi=n+276
    center=point(n)
    g.setTransform(1,0,0,1,0,0);box(0,0,size,size,dry?'#b5a36f':course==='indy'?'#4b793d':course==='nord'?'#31583b':'#426f40')
    g.setTransform(ppm,0,0,ppm,size/2-center.x*ppm,size/2-center.y*ppm)
    g.lineJoin='round'
    if(course==='indy')oval(lo,hi)
    else roadCourse(lo,hi)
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
      if(course==='indy')bricks()
      else{
        local(0)
        for(let i=0;i<32;i++)for(let j=0;j<3;j++)box(j*.5,i*.5-8,.51,.51,(i+j)%2?'#13171a':'#fff')
        g.restore()
      }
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
    if(cam.bank)b.transform(1,cam.bank,0,1,0,0)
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
