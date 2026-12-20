'use strict'
// Cache the circuit on a plane. The camera only moves the plane's transform
// between sections. All distances below use the physics path in metres.
const Terrain=(()=>{
  const canvas=document.getElementById('track')
  let g=canvas.getContext('2d',{alpha:false})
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
    // Include the start apron and the run-out instead of painting another lap.
    if(isStage(course)){
      for(let i=Math.floor(lo/6)*6;i<hi;i+=6)draw(i,6)
      return
    }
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
  // Signs, bay numbers and the stop rectangle are painted on the same
  // plane as the apron. A change of driver can happen inside one tile.
  const aqua='#47ffe0',pitInk='#102334'
  let pitView
  function pitChanged(){
    const driver=typeof me!=='undefined'&&me
    const show=driver&&Number.isInteger(driver.id)&&!(typeof timed!=='undefined'&&timed)&&
      (driver.pit||typeof canDriveIn!=='function'||canDriveIn(driver))
    // In Chaos the machine, including its team, can change drivers.
    const field=typeof cars!=='undefined'&&cars?.length===startGrid.length?cars:startGrid
    const id=show?driver.id:-1,no=show?driver.number??field[id]?.number:null
    const stop=show?driver.pit?.stop:null
    if(pitView&&pitView.field===field&&pitView.id===id&&pitView.no===no&&pitView.stop===stop&&
      pitView.cap===Pit.cap&&pitView.teams.every((team,i)=>team===field[i].team))return false
    pitView={field,id,no,stop,cap:Pit.cap,teams:field.map(c=>c.team)}
    return true
  }
  function boxGuide(stop,number){
    const {lane,side,stall,limit,turnIn}=Pit
    const begin=stop-turnIn
    const guide=i=>{
      const u=clamp((i-begin)/turnIn,0,1)
      return lane+(stall-lane)*u*u*(3-2*u)
    }
    // Approach down the fast lane, then turn in before the bay. End
    // arrows at the back of the service zone, never inside a rival box.
    trace(limit,begin,lane,.4,aqua,1)
    trace(begin,stop-3,guide,.48,aqua,1)
    for(let i=begin-6;i>limit+2;i-=12)arrow(i,lane,0,aqua)
    const turn=(begin+stop)/2
    arrow(turn,guide(turn),atan2(guide(turn+1)-guide(turn-1),2),aqua)
    local(stop,stall)
    // The four brackets bound the accepted centre position, 3 m ahead
    // or behind the stop mark and 2.25 m either side of the stall.
    box(-3.3,-2.52,6.6,5.04,pitInk)
    box(-3,-2.25,6,4.5,'#108675')
    for(const x of [-1,1])for(const y of [-1,1]){
      box(x*3,y*2.25,-x*1.52,-y*.31,'#fffef2')
      box(x*3,y*2.25,-x*.31,-y*1.2,'#fffef2')
    }
    lettering('STOP',0,0,1.3,'#fffef2')
    const sign=side*7.2
    box(-3,sign-4.5,6,9,aqua)
    box(-2.65,sign-4.18,5.3,8.36,pitInk)
    lettering('YOUR BOX',1.34,sign,1.34,aqua)
    lettering('#'+number,-.84,sign,2.48,'#fffef2')
    g.restore()
  }
  function pitLane(lo,hi){
    const {entry,open,limit,release,exit,path,outer,lane,side}=Pit
    const yellow='#ffdc48',white='#f3f4de'
    const speedway=course==='talladega'
    const numbered=Pit.cap>24&&(speedway||course==='indy')
    const {id,no,field}=pitView
    const {spacing,bays,stops}=Pit.layout(field)
    const stop=pitView.stop??stops[id],guide=Number.isFinite(stop)
    // Follow the edge of the racing surface into the open lane. The
    // Talladega apron is wider and Monaco narrows before the garages.
    const edge=Pit.apronEdge(open)
    const approach=i=>{
      const f=clamp((i-open)/(limit-open),0,1)
      return side*(edge-1.3+(abs(lane)-edge+1.3)*f*f*(3-2*f))
    }
    // Lay continuous asphalt over the curb and wall in the two openings.
    // The wall on the inside of the access road is rebuilt only between
    // the limiter lines. Traffic in either direction sees the same gap.
    const pitEdge=i=>course==='monaco'?gpWidth(i)-.18:side<0?7.54:7.81
    g.beginPath()
    for(let i=open;i<=exit;i+=2){
      const p=point(i,side*pitEdge(i));g.lineTo(p.x,p.y)
    }
    for(let i=exit;i>=open;i-=2){
      const p=point(i,outer(i));g.lineTo(p.x,p.y)
    }
    g.closePath();g.fillStyle=speedway?'#646970':'#505961';g.fill()
    if(!speedway)trace(open,exit,i=>side*(pitEdge(i)+.14),.22,white)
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
      const entryGuide=guide&&start===open
      const line=entryGuide?approach:path,ink=entryGuide?aqua:yellow
      if(entryGuide){
        trace(start,end,line,3.3,'#0bcbae52')
        trace(start,end,line,.8,pitInk)
      }
      trace(start,end,line,entryGuide?.42:.26,ink)
      for(let i=start+5;i<end-3;i+=10){
        trace(i,i+4,side*12.6,.2,white)
        if(abs(line(i)-side*12.6)>2.6&&abs(outer(i))>13.2){
          local(i,side*12.6);dot(.11,.1,.37,'#17222e');dot(0,0,.32,'#ff6928');dot(0,0,.14,white);g.restore()
        }
      }
      for(let i=start+8;i<end-5;i+=17){
        if(i<limit&&limit-i<24)continue
        arrow(i,line(i),Math.atan((line(i+1)-line(i-1))*.5),ink)
      }
    }
    for(const i of [entry+8,open-12]){
      const offset=guide?side*(edge-1.7):side*6.12
      local(i,offset);box(-2.2,-1.86,4.4,3.72,pitInk)
      lettering('PIT',0,0,1.78,guide?aqua:yellow);g.restore()
      arrow(i+5,offset+side*.2,side*.28,guide?aqua:yellow)
    }
    local(limit-11,guide?approach(limit-11):path(limit-11))
    dot(0,0,2.45,'#de342f');dot(0,0,1.97,'#fffdf7');lettering(Pit.cap>24?'55':'80',0,0,2.13,'#101923')
    g.restore()
    for(const i of [limit,release]){
      local(i,side*13.1);g.scale(1,side);box(-.18,0,.36,10.5,white)
      box(-.8,-1.1,1.6,1.2,'#202733')
      dot(0,-.55,.43,i===limit?'#f9422e':'#55f393')
      g.restore()
    }
    bays.forEach((bay,i)=>{
      if(bay.stop>=lo-12&&bay.stop<=hi+12)garage(bay,spacing,numbered?field[bay.id].number:i+1)
    })
    if(guide)boxGuide(stop,no)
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
  function gravelTrap(lo,hi,side){
    // A bed tapers to the same barrier the simulation uses.
    const cinders=course==='foundry'
    for(const [a,b,bank] of gravelBeds){
      if(bank!==side)continue
      if(isStage(course)?b<lo||a>hi:wrap(a-lo)>hi-lo&&wrap(lo-a)>b-a)continue
      g.beginPath()
      for(let i=a;i<=b;i+=2){let p=point(i,side*9.5);g.lineTo(p.x,p.y)}
      for(let i=b;i>=a;i-=2){let p=point(i,side*(barrier(i,side)-.4));g.lineTo(p.x,p.y)}
      g.closePath();g.fillStyle=cinders?'#91606b':course==='canyon'?'#f8bb71':dry?'#e0c395':'#c8a77a';g.fill()
      seed=a
      for(let i=a;i<b;i++){
        local(i)
        for(let j=0;j<17;j++)box(rnd(),side*(9.6+rnd()*(2.4+depth(i,side))),.18+rnd()*.36,.15,
          cinders?(rnd()<.5?'#39254399':'#ffc98099'):rnd()<.5?'#96775199':'#f5deac99')
        g.restore()
      }
    }
  }
  // Small reusable brushes are painted at the sharpest terrain resolution.
  // The brushes, positions and palette choices depend on fixed lap metres,
  // so reversing through the same corner never moves trees, boats or fans.
  const brushes=new Map()
  function stamp(key,w,h,draw,x=0,y=0,resolution=6){
    let brush=brushes.get(key)
    if(!brush||brush.width!==Math.ceil(w*resolution)){
      const trackPen=g,state=seed
      brush=document.createElement('canvas')
      brush.width=Math.ceil(w*resolution);brush.height=Math.ceil(h*resolution)
      try{
        g=brush.getContext('2d')
        g.setTransform(resolution,0,0,resolution,w*resolution/2,h*resolution/2)
        seed=53
        for(const ch of key)seed=seed*31+ch.charCodeAt(0)|0
        draw()
        brushes.set(key,brush)
      }finally{
        g=trackPen;seed=state
      }
    }
    g.drawImage(brush,x-w/2,y-h/2,w,h)
  }
  function poly(ink,...xy){
    g.beginPath()
    for(let i=0;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1])
    g.closePath();g.fillStyle=ink;g.fill()
  }
  function garden(x,y,kind){
    const palm=kind==='palm',cypress=kind==='cypress',sakura=kind==='sakura'
    stamp(kind+Math.floor(rnd()*3),12,12,()=>{
      dot(1.55,1.3,cypress?1.85:3.9,'#1023214d')
      if(palm){
        for(let i=0;i<15;i++){
          g.rotate(2.39)
          const r=2+rnd()*2.7
          poly(i<7?'#164b44':'#34754c',0,0,r*.68,-.63,r,.24,r*.57,.35)
          poly(i<7?'#498850':'#8aad51',0,0,r*.66,-.47,r,.24)
        }
        dot(0,0,.38,'#d9d25b')
        return
      }
      if(cypress){
        poly('#182f2985',-.3,1.4,4.9,2.66,.66,-1.5)
        dot(0,0,1.86,'#173731');dot(-.28,-.1,1.49,'#295532')
        dot(-.55,-.44,1.16,'#3b713c');dot(-.87,-1,.46,'#7b9b49')
        return
      }
      const tones=sakura?['#744953','#b66b86','#df8ca5','#ffaec3','#ffcbcf','#ffe6d9']:
        kind==='liveoak'?['#383724','#36442c','#465832','#62733d','#848e4a','#b2ac63']:
        kind==='olive'?['#364830','#58683b','#718441','#829547','#9ba952','#adb95b']:
          ['#163d34','#20533b','#32673f','#477d44','#639246','#87aa50']
      dot(0,0,3.53,tones[0])
      for(let i=0;i<30;i++){
        const a=i*2.4,r=(3.5-.095*i)*(.8+rnd()*.27),u=r*cos(a)-.7,v=r*sin(a)-.65
        const tone=1+Math.floor(i/10)
        dot(u,v,1.11+rnd()*.51,tones[tone])
        dot(u-.3,v-.42,.76+rnd()*.4,tones[tone+1])
        dot(u-.64,v-.66,.42,tones[tone+2])
      }
    },x,y)
  }
  function terrace(i){
    const italy=course==='imola'||course==='mugello'
    const shirts=italy?['#da2928','#af1d18','#fd4538','#ffb348','#f6f4d8','#1b3850','#d6201d']:
      ['#efefec','#be3035','#f5eeee','#285380','#fac049','#212f45','#f0f7f6']
    stamp(course+'seats'+(i/6%6),6.35,15,()=>{
      box(-3.2,-7.5,6.4,15,'#263747')
      for(let y=-6.3;y<6;y+=.98){
        box(-3.2,y-.46,6.4,.21,'#82919a')
        for(let x=-2.76;x<3;x+=.78){
          const v=y+rnd()*.25
          dot(x,v,.405,shirts[Math.floor(rnd()*7)])
          dot(x-.075,v-.13,.203,'#efc193')
          if(rnd()<.22)box(x-.29,v-.1,.56,.24,rnd()>.45?'#faf3de':'#bb2224')
        }
      }
      box(-3.2,6.5,6.4,.98,'#bdc6cc')
      box(-3.2,-7.5,6.4,.45,italy?'#d6232a':'#eee9dd')
    },0,7.5)
    if(i%72===0){
      for(let j=0;j<14;j++)box(-1,j+.28,2,.81,'#acb6ba')
    }else if(i%36===12){
      box(-2.4,.33,5.15,3.47,'#12263388')
      box(-2.65,0,5.15,3.47,'#f9f6e7')
      if(italy){
        box(-2.65,0,1.7,3.47,'#158559')
        box(.8,0,1.7,3.47,'#e62c34')
      }else if(course==='lemans'){
        box(-2.65,0,1.7,3.47,'#246bbb');box(.8,0,1.7,3.47,'#e62c34')
      }else if(course==='isleman'){
        box(-2.65,0,5.15,3.47,'#c9232f')
        for(let n=0;n<3;n++){
          g.save();g.translate(0,1.72);g.rotate(2*PI*n/3)
          box(-.19,0,.38,1,'#ffefce');box(-.17,.7,1.14,.32,'#ffefce');g.restore()
        }
      }else if(course==='monaco')box(-2.65,0,5.15,1.74,'#d61f39')
      else if(course==='sonoma'){
        for(let j=0;j<7;j++)box(-2.65,j*.53,5.15,.27,'#bb2c3b')
        box(-2.65,0,2.14,1.84,'#233d62')
        for(let j=0;j<12;j++)dot(-2.39+.51*(j%4),.38+.5*Math.floor(j/4),.11,'#fffee9')
      }else dot(0,1.72,1.18,'#ce1738')
    }
  }
  // A clay tile roof, pale courtyard and rows of shutters in the trees
  // above the Santerno. The Suzuka version has blue slate and broad eaves.
  function villa(x,y,japan){
    stamp('villa'+japan,24,19,()=>{
      const roof=japan?['#263945','#446274','#56758a','#799099']:['#8e432e','#ae553c','#ce6d46','#ec8e55']
      box(-8,-5.6,19,14.4,'#1c26245e');box(-9.6,-7.2,18.7,14.6,japan?'#b1aa95':'#edd3ae')
      for(let j=0;j<6;j++){
        box(-8.7+j*2.98,-7.19,1.34,.9,'#254444')
        box(-8.7+j*2.98,6.52,1.34,.9,'#254444')
      }
      box(-10,-6.43,19.4,13.1,roof[0])
      box(-10,-6.33,19.4,6.24,roof[2])
      poly(roof[3],-10,-6.33,-5,-.16,-10,6.56)
      poly(roof[1],9.4,-6.33,4.4,-.16,9.4,6.56)
      for(let j=-9.6;j<9.4;j+=.62)box(j,-6.35,.14,12.75,'#fff1d729')
      box(-5.42,-.26,10.38,.43,roof[3])
      for(const a of [-6,3.7]){
        box(a,-3.6,1.7,2.1,'#3b27259c')
        box(a-.4,-4.14,1.42,1.65,'#f6e4c8')
        box(a-.17,-3.93,.98,1,'#383831')
      }
    },x,y)
  }
  // The river is an underlay. Tree canopies and grandstands break up the
  // view of the far bank, with occasional gaps at the Tamburello chicane.
  function santerno(lo,hi){
    const a=max(lo,255),b=min(hi,1435)
    if(a>b)return
    const river=i=>max(barrier(i,1)+31,50+sin(i*.016)*5+sin(i*.009)*5)
    trace(a,b,river,28,'#938765')
    trace(a,b,river,24,'#cabb94')
    trace(a,b,river,20,'#548683')
    trace(a,b,i=>river(i)+1.7,11,'#417478')
    repeats(a,b,i=>{
      local(i,river(i))
      for(let j=0;j<5;j++)box(rnd()*6-3,rnd()*18-9,.9+rnd()*2,.2,'#e3f9e483')
      g.restore()
    })
  }
  function parkland(lo,hi){
    const japan=course==='suzuka'
    if(!japan)santerno(lo,hi)
    for(const side of [-1,1]){
      // Broad rows of tea and alternating banks of closely cut grass.
      if(japan){
        for(let j=0;j<4;j++)trace(lo,hi,side*(33+j*12),5.4,j%2?'#769749':'#83a24e',4)
      }
      repeats(lo,hi,i=>{
        const s=wrap(i+L/2)-L/2,edge=barrier(i,side)
        const garage=side===Pit.side&&s>=Pit.open-10&&s<=Pit.exit+10
        const main=side!==Pit.side&&s>-252&&s<184
        const fans=main||(japan?
          side<0&&(i>450&&i<1090||i>1240&&i<1450||i>2680&&i<2980||i>5120&&i<L-252):
          side>0&&(i>636&&i<902||i>3950&&i<4450)||side<0&&(i>1670&&i<1900||i>2820&&i<3130))
        const river=!japan&&side>0&&i>262&&i<1428
        const bend=side*at(i).k
        seed=i*9719+side*737
        local(i,side*(edge+1.9));g.scale(1,side)
        if(fans){
          // A bank on the outside of a bend covers a longer arc than
          // its six corresponding metres at the centre of the road.
          g.save();g.scale(max(.94,1-bend*(edge+12)),1);terrace(i);g.restore()
        }
        const close=garage?32:fans?19:6
        const orchard=japan&&(i>2800&&i<4460||i>1180&&i<1670)
        if(orchard&&!fans&&bend<.007){
          for(let j=0;j<6;j++){
            box(-4,15+j*5.1,8.1,4.2,'#294b35')
            box(-4,15+j*5.1,8.1,2.95,'#487537')
            box(-4,15+j*5.1,8.1,.83,'#72a342')
          }
        }else if(!river&&bend<.012&&i%12===0){
          for(let j=0;j<4;j++)garden(rnd()*9-4,close+10+j*6+rnd()*4,!japan&&j%2?'olive':'oak')
        }
        if(!river&&i%210===0&&bend<.01)villa(0,close+10,japan)
        if(!garage&&!fans){
          const blossom=japan&&((i%438)<112||s< -246&&s> -450||s>154&&s<560)
          if(!japan&&(i%72<34||s> -400&&s<415)){
            garden(-1.8,4,'cypress');garden(1.3,4,'cypress')
          }else if(blossom||rnd()>.27)garden(0,close+rnd()*3,blossom?'sakura':japan?'oak':'olive')
        }else if(!river)garden(0,close+rnd()*4,japan?'sakura':'oak')
        g.restore()
      })
    }
    // Break the bleachers around the wheel and the timing tower. These
    // are their permanent paved footprints, even in the overhead view.
    const pad=japan?-148:-87
    if(pad<lo-14||pad>hi+14)return
    local(pad,japan?-21:17.8)
    g.scale(1,japan?-1:1)
    const w=japan?11.4:7.8,y=japan?-7.45:-4.35
    box(-w,y,w*2,15.8,'#314451')
    box(-w+.45,y+.4,w*2-.9,14.94,'#c6c4b9')
    for(let i=1;i<8;i++)box(-w+.45,y+1.91*i,w*2-.9,.16,'#a0a19d')
    for(let i=2;i<w*2;i+=2)box(-w+i,y+.45,.16,14.86,'#a0a19d')
    if(japan){
      dot(0,0,6.51,'#777e85');dot(0,0,5.94,'#fff6e6');dot(0,0,3.8,'#cc213a')
      for(const x of [-8.4,8.4])for(const t of [-4,4])parasol(x,t,'#ce2030')
    }else{
      box(-5.7,-2.92,12.3,7.4,'#273242')
      box(-5.7,-2.92,11.4,5.78,'#c1362a')
      for(let j=0;j<4;j++)box(-3.1,3.1+j*.48,6.2,.3,'#f6e6c9')
      for(const x of [-5,5])garden(x,8,'cypress')
    }
    g.restore()
  }
  function parasol(x,y,c){
    dot(x+.35,y+.44,1.43,'#40342f66')
    dot(x,y,1.38,'#fcf0d8')
    for(let j=0;j<8;j+=2){
      const a=j*PI/4,b=a+PI/4
      poly(c,x,y,x+1.41*cos(a),y+1.41*sin(a),x+1.41*cos(b),y+1.41*sin(b))
    }
    dot(x,y,.18,'#ffdb9d')
  }
  function hotel(x,y,n){
    stamp('hotel'+n,19,24,()=>{
      const wall=['#e1ad83','#ebd7af','#dfa899','#e8bf94','#d8bcad'][n]
      const trim=['#177781','#b74033','#25526d','#8c3436','#257367'][n]
      box(-8,-8,17,19.6,'#2527366e')
      box(-9,-8.6,18,18.2,wall)
      // Deep shaded galleries and alternating sun blinds face the street.
      for(let j=0;j<5;j++){
        const u=j*3.5-8.2
        box(u,-8.5,2.62,2.6,'#3b4349')
        box(u+.28,-8.33,1.8,1.9,'#256078')
        box(u+.44,-7.84,1.8,.34,'#b7e2dc')
        box(u,-8.7,2.62,.84,trim)
        box(u,-8.7,1.05,.84,'#fff7df')
      }
      box(-9,-9,18,.39,'#fff8da');box(-9,-6,18,.75,'#f3dfbe')
      box(-8.2,-5.25,16.4,14.2,'#897971')
      box(-7.9,-4.9,15.8,13.45,'#d8c6aa')
      if(n===2){
        // Bronze parapet, pitched glass skylight over an indoor atrium.
        box(-7.1,-4.3,14.2,12.2,'#b08e66')
        box(-6.9,-4.1,13.8,11.8,'#284c5f')
        poly('#407785',-6.9,-4.1,6.9,-4.1,5,1.8,-5,1.8)
        for(let j=0;j<=7;j++)box(-6.9+j*1.95,-4.1,.24,11.8,'#9abdc5')
        for(let j=0;j<5;j++)box(-6.9,-4.1+2.86*j,13.8,.24,'#bfd0d5')
        box(-7.1,1.4,14.2,.52,'#fff0cb')
      }else if(n===3){
        // Garden terrace with chessboard tiles and terracotta planters.
        for(let j=0;j<7;j++)for(let k=0;k<6;k++)
          if((j+k)%2)box(-7.7+j*2.2,-4.8+k*2.2,2.2,2.2,'#f4e9d5')
        for(let j=0;j<4;j++){
          const u=-5.8+j*3.83
          box(u-1.3,5.2,2.7,2.6,'#ad633c')
          dot(u,6.2,1.3,'#40643d');dot(u-.2,5.7,.86,'#7b9b59')
        }
        for(let j=0;j<3;j++)parasol(j*5.2-5.2,-2,'#bc4343')
        box(-5.2,1.3,10.4,1.7,'#604a3a');box(-5.4,1,10.4,1.7,'#f4e9d5')
      }else if(n===1){
        box(-6,-3,12,8,'#f1f0de')
        box(-5.45,-2.46,10.9,6.92,'#2098ac')
        box(-5.45,-2.46,10.56,6.45,'#5fd8df')
        for(let j=0;j<8;j++)box(rnd()*9-4,rnd()*6-2,.62,.11,'#c6ffff')
        for(let j=0;j<3;j++)parasol(j*5.1-5,6.45,trim)
      }else{
        box(-7.8,-4.8,15.6,8,n?'#a95e4c':'#c06f53')
        for(let j=0;j<28;j++)box(-7.6+j*.55,-4.8,.19,7.8,'#ed9670')
        poly('#ba5c43',-7.8,3.2,-4,-.8,4,-.8,7.8,3.2)
        box(-4,-1,8,.42,'#f9b480')
        for(let j=0;j<4;j++){
          box(-7+3.9*j,4,2.9,3.2,'#635b55')
          box(-7.28+3.9*j,3.85,2.7,2.95,'#f4e2be')
          dot(-5.97+3.9*j,5.27,.93,'#9a9d91')
        }
      }
      for(let j=0;j<4;j++)box(-7+4*j,-10.5,2,1.3,'#7c635754')
    },x,y)
  }
  // Port Hercule. Each yacht is backed up to the quay. Reflected hulls,
  // teak swim platforms, raised cabins and tinted windows read at speed.
  function yacht(x,y,n){
    stamp('yacht'+n,12,32,()=>{
      const pane=n===0?'#13354b':n===1?'#184563':'#1e5266'
      const paint=n===0?'#eae4d3':n===2?'#c8d8d8':'#f3f7ef'
      poly('#123d5c76',-3,-13,5,-13,5,5,3.7,11,1.2,16,-1.7,11,-3,5)
      box(-2.86,-14.3,5.72,2.3,'#eec187')
      const hull=n===2?3.34:3.85
      poly(n===2?pane:'#c8e6df',-4,-13,4,-13,4,5,3,10,0,15,-3,10,-4,5)
      poly(paint,-hull,-13,hull,-13,hull,5,2.78,10,0,14.4,-2.78,10,-hull,5)
      box(-3.1,-12.8,6.2,6,'#d19f69')
      for(let i=0;i<9;i++)box(-3+i*.73,-12.8,.12,6,'#f6d1a0')
      for(const d of [-1,1]){
        box(d*3.68-.15,-10,.35,16,pane)
        box(d*2.9-.45,-11,.9,2.8,paint)
        box(d*1.6-.87,-12,1.74,1,paint)
        for(let j=0;j<5;j++)box(d*3.67-.18,-9+j*2.6,.38,.6,paint)
      }
      box(-2.74,-9,6,15,'#20435c')
      box(-3.18,-9.35,6.07,14.1,paint)
      box(-2.93,-9.05,5.53,3.09,n===1?'#51d3e1':'#e6c094')
      poly(pane,-2.91,-5.6,2.7,-5.6,2.7,3,2.1,6,0,7,-2.4,6,-2.91,3)
      box(-2.37,-5,4.55,8.71,'#fffdf2')
      box(-2.37,3.39,4.55,.56,'#94acb2')
      for(const d of [-1,1]){
        dot(d*1.36+.1,-2,.68,'#697f8b');dot(d*1.36,-2.2,.56,paint)
        box(d*1.1-.61,8.24,1.22,2.4,'#dbab73')
      }
      box(-.53,-3.71,1.06,5.85,'#9cb4ba')
      box(-2.1,-.45,4.2,.55,'#acbfc1')
      dot(0,0,.47,'#f8f5df')
    },x,y)
  }
  function port(lo,hi){
    const a=max(lo,1820-L),b=min(hi,3000-L)
    if(b<a)return
    for(const [t,width,color] of [[-86,146,'#126081'],[-46,66,'#117c98'],[-25,25,'#169aab'],[-16,7,'#38b8c3']]){
      trace(a,b,t,width,color)
    }
    trace(a,b,-10.5,5.35,'#cdbda7')
    trace(a,b,-12.88,.73,'#866957')
    repeats(a,b,i=>{
      seed=i*7327
      local(i,-13.1);g.scale(1,-1)
      for(let j=0;j<28;j++){
        box(rnd()*7-3,rnd()*74,.5+rnd()*2.8,.12+rnd()*.23,j%4?'#b2ffff55':'#0a537e40')
      }
      if(i%12===0&&(i<2110||i>2260&&i<2570||i>2840&&i<2940)){
        g.rotate((rnd()-.5)*.24)
        const k=.57+rnd()*.51
        g.scale(k,k)
        yacht(0,15.7,Math.floor(rnd()*3))
        box(-.38,-1,.76,2.6,'#f5eee4')
      }
      g.restore()
    })
    // The sea-blue Olympic basin nestles between the two chicanes.
    const pool=2705
    if(a<=pool-L+54&&b>=pool-L-54){
      local(pool,-32)
      box(-31,-16,62,36,'#d8c8a7')
      box(-26,-12.5,52,25,'#f6f2de')
      box(-25,-11.4,50,22.8,'#2ecad7')
      for(let j=0;j<8;j++){
        box(-24,-10+j*2.86,48,.43,'#0693b9')
        for(const end of [-23,23])box(end,-10.65+j*2.86,.38,1.65,'#087197')
      }
      for(let j=0;j<10;j++)parasol(-26+5.7*j,14,'#d44040')
      g.restore()
    }
  }
  // Behind the course the apartment blocks keep a fixed alignment, even
  // when the racing surface folds back on itself at the Fairmont.
  function quartier(){
    box(-54,-54,108,108,'#cdbfab')
    box(-53.8,-3.8,107.6,7.6,'#777675')
    box(-3.8,-54,7.6,108,'#777675')
    for(let j=0;j<4;j++){
      g.rotate(PI/2)
      for(let l=0;l<6;l++)box(-3.4+l*1.2,-7,.55,2.1,'#dbd6c4')
      for(let l=0;l<9;l++)box(-.14,9+l*5,.28,2.8,'#e7dabb')
      for(let l=0;l<4;l++){
        const x=10+l*10
        if(rnd()>.24)garden(x,7.4,l%2?'palm':'oak')
        box(x-1.4,3.77,4.3,2.3,'#342d2860')
        box(x-2,3.4,4.3,1.98,['#e1bf4e','#c3c9cb','#a53632','#35586c'][l])
        box(x-1.24,3.55,2.64,1.69,'#1b374b')
        box(x-.68,3.48,1.43,1.8,'#ccd8dc')
      }
      for(let x=0;x<2;x++)for(let y=0;y<2;y++){
        const u=20+x*21,v=20+y*21
        if(j===1&&y===0){
          box(u-10,v-9,20,18,'#6c8b48')
          box(u-10,v-.8,20,1.6,'#e4d5b7')
          for(let i=0;i<3;i++)for(const sign of [-1,1])garden(u-6+i*6,v+sign*5,i?'palm':'olive')
        }else hotel(u,v,Math.floor(rnd()*5))
      }
    }
  }
  function riviera(lo,hi){
    // Reuse a single painted neighbourhood for the distant rooftops.
    const x0=Math.floor((center.x-span/2)/108),y0=Math.floor((center.y-span/2)/108)
    for(let x=x0;x*108<center.x+span/2;x++)for(let y=y0;y*108<center.y+span/2;y++)
      stamp('quartier',108,108,quartier,x*108+54,y*108+54)
    trace(lo,hi,0,56,'#b4a18f')
    trace(lo,hi,0,28,'#d1c1a7')
    port(lo,hi)
    if(lo<=1370&&hi>=1140){
      trace(1140,1370,-20,23.6,'#627e45')
      local(1262,-46)
      box(-10,-24,20,48,'#a5a462')
      box(-8,-23,16,46,'#467244')
      box(-1,-24,2,48,'#ebd5ab')
      for(let i=0;i<5;i++)for(const sign of [-1,1]){
        const x=sign*5.2,y=-19+i*9.4
        dot(x,y,3.38,'#daba93');dot(x,y,2.9,'#c34e4e')
        garden(x,y,i%2?'palm':'olive')
      }
      for(let i=0;i<4;i++)for(let j=-1;j<=1;j++){
        garden(j*(7+i*2),-27-i*5,(i+j)%2?'oak':'olive')
      }
      g.restore()
    }
    for(const side of [-1,1])repeats(lo,hi,i=>{
      const s=wrap(i+L/2)-L/2
      const water=side<0&&i>=1830&&i<2976
      const garage=side>0&&s>=Pit.open-10&&s<=Pit.exit+10
      const plaza=i>715&&i<920&&side<0
      const hairpin=side<0&&i>1140&&i<1370
      const fans=side>0&&i>2330&&i<2930
      seed=i*6761+side*41411
      local(i,side*(barrier(i,side)+.5));g.scale(1,side)
      if(!water&&!hairpin&&!at(i).tunnel){
        const near=garage?30:fans?18:plaza?21:4.4,bend=side*at(i).k
        const step=bend<-.014?12:bend>.009?24:18
        if(i%step===0&&bend<.018){
          if(rnd()<.22){
            box(-9.2,near,18.4,20,'#71884b')
            box(-9.2,near+7.6,18.4,1.68,'#e8d6aa')
            for(let j=0;j<3;j++){
              garden(j*5.8-5.8,near+14,'oak')
              garden(j*5.8-5.8,near+3.5,'palm')
            }
          }else hotel(0,near+10,Math.floor(rnd()*5))
        }else if(bend<-.013||bend>=.018){
          garden(0,near+7+rnd()*3,'palm')
          garden(0,near+13+rnd()*4,'olive')
        }
        if(fans)terrace(i)
        if(plaza){
          box(-3.9,1,7.8,17,'#819447')
          box(-3.9,9.7,7.8,1.85,'#ebd7a9')
          if(abs(i-797)>12){
            garden(0,14.8,i%18?'cypress':'palm')
            dot(0,7.2,1.67,'#437646');dot(0,7.2,1.31,'#d14647')
          }
        }
      }
      box(-3.44,0,6.88,4.48,'#cdbda7')
      box(-3.44,3.7,6.88,.22,'#f9e7c9')
      box(-3.32,0,.15,4.5,'#8c8176')
      if(!garage&&!at(i).tunnel&&!hairpin){
        if(water){
          box(-3.7,4.33,7.4,.73,'#866957')
          dot(0,4,.5,'#3c4349')
          if(i%60===0)dot(1,1.5,.64,'#ff6628')
        }else if(i%30===0)garden(0,4.2,'palm')
        else if((i%24===0||plaza||abs(s)<250)&&!fans)parasol(0,2.4,i%18?'#c13c36':'#267088')
      }
      g.restore()
    })
    for(const [s,t] of [[797,-18],[1262,-18]]){
      if(s<lo-40||s>hi+40)continue
      local(s,t)
      dot(0,0,9,'#e5d6ad');dot(0,0,8.4,'#285747');dot(0,0,7.8,'#65994c')
      for(let j=0;j<42;j++)dot(6.91*cos(j*.15),6.91*sin(j*.15),.65,j%3?'#ff6e65':'#ffeece')
      if(s===797){
        dot(0,0,5.52,'#fbefce');dot(0,0,5,'#28c1c5');dot(0,0,3.25,'#76d7d0');dot(0,0,1.5,'#f0fff1')
      }else garden(0,0,'palm')
      g.restore()
    }
  }
  // The harbour walls close up after Sainte Dévote. Keep all the street
  // details on the same metre profile as the collision surface.
  const gpWidth=i=>course==='monaco'?at(i).halfWidth:7.92
  function ribbon(a,b,left,right,c){
    g.beginPath()
    for(let i=a;i<=b;i++){const p=point(i,left(i));g.lineTo(p.x,p.y)}
    for(let i=b;i>=a;i--){const p=point(i,right(i));g.lineTo(p.x,p.y)}
    g.closePath();g.fillStyle=c;g.fill()
  }
  function tunnelSides(lo,hi){
    // The lap midpoint falls inside the tunnel. Unwrap both halves to
    // the same portal coordinates and taper the dark surround at the ends.
    const lap=hi<0?-L:0,a=max(1520,lo-lap),b=min(1910,hi-lap)
    if(a>=b)return
    const mid=wrap((lo+hi)/2)
    if(mid>=1400&&mid<=2010)for(const k of [3.7,2.9,2.1,1.3]){
      const extent=i=>min(230,19+k*min(i-1520,1910-i))
      ribbon(a,b,i=>-extent(i),extent,k===1.3?'#091222':'#091222b5')
    }
    trace(a,b,0,38,'#101d31')
    trace(a,b,0,27.2,'#1e2d43')
    repeats(a,b,i=>{
      for(const side of [-1,1]){
        local(i,side*7.75);g.scale(1,side)
        stamp('shoulder',6.2,11,()=>{
          box(-3.1,-5.5,6.2,10.9,'#142337')
          box(-3.1,-5.5,6.2,4.7,'#304056')
          box(-3.1,-1.55,6.2,.23,'#536277')
          box(-3.1,-.94,6.2,.53,'#101b2a')
          box(-3.1,-.78,6.2,.13,'#8291a2')
          for(let n=0;n<8;n++)box(-2.9+n*.76,.31,.38,2.8,'#263548')
          box(-3.1,-5.5,.36,10.9,'#0b1629')
          box(-2.74,-5.5,.15,10.9,'#526177')
          for(let n=0;n<25;n++){
            const light=(1-n/25)**2
            box(-2.7,-5.5+n*.27,5.7,.28,'rgba(254,161,65,'+(.93*light)+')')
          }
          box(-2.2,-5.44,4.4,.46,'#ffe8a5')
        },0,5.5)
        g.restore()
      }
    })
  }
  function street(lo,hi){
    tunnelSides(lo,hi)
    ribbon(lo,hi,i=>-barrier(i,-1),i=>barrier(i,1),'#96918b')
    ribbon(lo,hi,i=>-gpWidth(i),gpWidth,'#55565b')
    repeats(lo,hi,i=>{
      const w=gpWidth(i)
      local(i)
      if(at(i).tunnel){
        box(-3.14,-w-.13,6.28,2*w+.26,'#141827c9')
        for(let j=0;j<4;j++)box(-3+j*.42,-w,6-j*.84,2*w,'#ffb3690d')
        for(const side of [-1,1])for(let j=0;j<4;j++)
          box(-2.7+j*.38,side*(w-.2)-1,4.9-j*.8,2,'#ffc25e22')
      }else if(i%72===0){
        // Repaired tarmac, cast iron access cover and inset drain slots.
        box(-2.35,1.28,4.5,2.9,'#24252e23')
        dot(-.5,2.21,.49,'#24262c');dot(-.41,2.23,.35,'#77716b')
        for(let j=0;j<3;j++)box(-.62+j*.2,2,.09,.45,'#20252d')
      }
      if(i%12===0)box(-2.08,-.084,4.16,.17,'#fff3d674')
      for(const side of [-1,1]){
        const h=side*(w-.42)
        if(i%24===0){
          box(-1.12,h-.23,2.24,.46,'#171d24')
          for(let j=0;j<7;j++)box(-1+j*.3,h-.23,.1,.46,'#77767a')
        }
      }
      g.restore()
    })
    for(const i of [158,518,946,1140,1430,2320,2550,2994]){
      if(wrap(i-lo)>hi-lo)continue
      local(i)
      for(let j=-5;j<=5;j++)box(-1.85,j*1.02-.28,3.7,.56,'#edeec671')
      box(-3.4,-5.8,.19,11.6,'#faf4de82')
      g.restore()
    }
  }
  // Sonoma's sun-bleached slopes. Place low relief and grass in world
  // coordinates so even a hairpin has a continuous field on its inside.
  function hills(){
    // Long contours run across the valley, independent of the road.
    const x=Math.floor((center.x-span/2)/12)*12
    const y=Math.floor((center.y-span/2-25)/45)*45
    for(let v=y;v<center.y+span/2+45;v+=45){
      for(const [offset,width,ink] of [[0,22,'#aa7f3633'],[13,6,'#f4cf7835'],[23,11,'#fde28c31']]){
        g.beginPath()
        for(let u=x;u<center.x+span/2+24;u+=12){
          g.lineTo(u,v+offset+13*sin(.031*u+v*.015)+7*cos(.057*u-v*.008))
        }
        g.lineWidth=width;g.strokeStyle=ink;g.stroke()
      }
    }
    const size=96
    const x0=Math.floor((center.x-span/2)/size),y0=Math.floor((center.y-span/2)/size)
    for(let x=x0;x*size<center.x+span/2;x++)for(let y=y0;y*size<center.y+span/2;y++){
      stamp('pasture'+((x*3+y)&3),size,size,()=>{
        for(let i=0;i<16;i++){
          const u=(rnd()-.5)*65,v=(rnd()-.5)*65
          const d=3+rnd()*9
          poly(i%2?'#f9d47e6e':'#ab6a3938',u-d,v+1,u-2,v-d*.35,u+5,v-d*.46,u+d,v-2,u+1,v+1)
        }
        for(let i=0;i<600;i++){
          const u=(rnd()-.5)*size,v=(rnd()-.5)*size
          box(u,v,.54+rnd()*1.1,.18+rnd()*.29,i%2?'#fff1b38a':'#89502f55')
          if(i%5===0)poly('#97783992',u,v,u-.3,v-.74,u+.24,v-.25,u+.84,v-.75,u+.7,v)
        }
      },(x+.5)*size,(y+.5)*size)
    }
  }
  // Trellises follow the slope in staggered blocks. Gaps of bare earth
  // separate the vine rows, with a post and brace at each end.
  function vineyard(i,side){
    local(i,side*(barrier(i,side)+27))
    g.scale(clamp(1-50*side*at(i).k,.64,1),side)
    g.rotate(.08*sin(i*.413))
    stamp('vines',39,32,()=>{
      box(-19.5,-16,39,32,'#b88a4d')
      for(let j=-14;j<16;j+=3.5){
        box(-17.8,j,36.5,1.28,'#78542f')
        box(-18,j-.5,36,.93,'#344627')
        for(let k=-17;k<18;k+=.92){
          dot(k,j+.27,.89,'#465c2c')
          dot(k-.24,j-.25,.71,rnd()<.5?'#738333':'#859541')
          dot(k-.37,j-.53,.34,'#b5b856')
        }
        for(const k of [-18,18]){
          box(k-.22,j-.66,.44,1.13,'#573421')
          box(k-.22,j-.66,.44,.52,'#efc589')
        }
      }
    })
    g.restore()
  }
  function searsPoint(lo,hi){
    hills()
    trace(lo,hi,0,25.4,'#9a994c')
    if(lo<160&&hi>-240){
      // Paved paddock behind the crew bays and the grandstand concourse.
      trace(-222,150,34,19.5,'#8a8881')
      trace(-222,150,42,.28,'#fbe3ae')
      trace(-232,154,-34.5,4.6,'#d7c398')
      for(let i=-216;i<=144;i+=12){
        trace(i,i+6,42,.17,'#7b7166')
        if(i>Pit.limit-9&&i<Pit.release+9)continue
        seed=i*4873
        local(i,32);g.rotate(PI*.5)
        // Team canopies either end of pit road.
        const paint=colors[Math.floor(rnd()*colors.length)]
        box(-5.6,-3.4,12,8.6,'#29364870')
        for(const u of [-5.8,.35]){
          box(u,-4,5.8,8,paint)
          poly('#fff6',u,-4,u+5.8,-4,u+2.9,0)
          poly('#1015236b',u,4,u+5.8,4,u+2.9,0)
        }
        g.restore()
      }
    }
    for(const side of [-1,1]){
      trace(lo,hi,i=>side*(barrier(i,side)+1.2),3.3,'#ad8258')
      repeats(lo,hi,i=>{
        const s=wrap(i+L/2)-L/2
        const pits=side===Pit.side&&s>Pit.open-24&&s<Pit.exit+24
        const straight=side!==Pit.side&&s>-228&&s<160
        const deck=side<0&&i>=372&&i<486
        const fans=straight||deck||side<0&&(i>690&&i<810||i>1332&&i<1490||
          i>2388&&i<2538||i>2694&&i<2862)
        const rv=side<0&&(i>810&&i<1260||i>1488&&i<1890)
        const bend=at(i).k*side,edge=barrier(i,side)
        seed=i*12437+side*947
        if(fans){
          local(i,side*(edge+2));g.scale(max(.94,1-bend*(edge+12)),side)
          terrace(i)
          if(straight){
            // Cantilever roof over the back rows, red fascia, blue braces.
            box(-3.2,7.7,6.4,8.4,'#12233788')
            box(-3.2,10,6.4,8,'#ebe8d9')
            box(-3.2,9.31,6.4,.7,'#b5322a')
            box(-3.2,16.1,6.4,1.9,'#203751')
            for(const x of [-2.5,-1,.5,2])box(x,10,.17,6.1,'#9ea4aa')
            box(-.26,9.26,.52,8.8,'#4280a2')
          }else if(deck){
            box(-3.3,8.4,6.6,7.5,'#75452e')
            for(let j=0;j<8;j++)box(-3.3,8.6+j*.9,6.6,.74,'#be7545')
            if(i%18)parasol(0,11.13,i%12?'#ce392d':'#23648e')
          }
          g.restore()
        }
        if(pits||bend>.014)return
        if(rv&&i%18===0)campers(i,side*(edge+10))
        const crop=!fans&&!rv&&(i>516&&i<1038||i>1134&&i<1314||
          i>1800&&i<2334||side<0&&i>2544&&i<2694)
        if(crop&&i%42===0&&abs(bend)<.009&&!depth(i,side)&&
          !depth(i-22,side)&&!depth(i+22,side))vineyard(i,side)
        if(i%12===0&&(deck||rnd()<.26)){
          const d=deck?18:straight?30:fans?21:rv?22:crop||side>0&&i>2544?7:7+rnd()*13
          local(i,side*(edge+d))
          const r=.87+rnd()*.61
          g.scale(r,r);garden(0,0,'liveoak');g.restore()
        }
      })
      gravelTrap(lo,hi,side)
    }
    if(wrap(227-lo)<=hi-lo){
      local(227,-17)
      box(-4,-4,8,8,'#94948a');box(-3.8,-3.6,7.6,7.1,'#d9d3bd')
      g.restore()
    }
    // Tire packs on the outside of the major braking zones. The stacks
    // stop at the real wall used for contact, even along tapered gravel.
    for(const [a,b,side] of [[383,474,-1],[923,1024,-1],[1370,1500,-1],
      [2406,2514,-1],[2714,2860,-1]]){
      if(wrap(a-lo)>hi-lo&&wrap(lo-a)>b-a)continue
      for(let i=a;i<b;i+=3){
        const edge=barrier(i,side)
        local(i,side*(edge+1.2))
        g.scale(1-side*at(i).k*(edge+1.2),side)
        stamp('tires',3.18,1.74,()=>{
          box(-1.59,-.84,3.18,1.68,'#1c2026')
          for(let j=0;j<2;j++)for(let k=0;k<4;k++){
            const x=k*.8-1.2,y=j*.8-.4
            dot(x,y,.4,'#454850')
            dot(x,y+.04,.26,'#12181f')
          }
        })
        g.restore()
      }
    }
  }
  // Whole-lap paintings would be especially expensive on the Mountain
  // Course. Keep these venues on the same moving 552 m tile as the others.
  const scenery={
    spruce:{title:'SPRUCE RUN',ground:'#456449',verge:'#88944f',accent:'#ffb940',curb:'#f4efc8'},
    arroyo:{title:'COPPER WASH',ground:'#eba75c',verge:'#bd643c',accent:'#ef5035',curb:'#ffe198'},
    fjord:{title:'NORTH SOUND',ground:'#647e70',verge:'#839585',accent:'#5df0e0',curb:'#fff5cf'},
    endurance:{title:'PORT LUMIÈRE',ground:'#222c47',verge:'#293856',asphalt:'#30364b',curb:'#6292bd',accent:'#ffb850'},
    mesa:{title:'RED MESA',ground:'#d9834a',verge:'#c87944',accent:'#f75221',curb:'#ffe3a0'},
    forest:{title:'PINE RIDGE',ground:'#34563b',verge:'#657949',accent:'#e14530',curb:'#fcf5dc'},
    isleman:{title:'ISLE OF MAN',ground:'#708249',asphalt:'#3c4348',curb:'#eee9d9',accent:'#cf3637'},
    mugello:{title:'MUGELLO',ground:'#a2ab51',asphalt:'#3c444b',curb:'#fffbda',accent:'#e33431'},
    lemans:{title:'LE MANS',ground:'#567641',asphalt:'#353d47',curb:'#f8d649',accent:'#2777b9'},
    canyon:{title:'SHARD CANYON',ground:'#e39c57',asphalt:'#87513e',curb:'#fff0b8',accent:'#1ce9fb'},
    foundry:{title:'ION FOUNDRY',ground:'#f45121',asphalt:'#282636',curb:'#ff8a39',accent:'#fc5241'}
  }
  // Stamp a few seeded variants in *world* coordinates so dunes, glowing
  // lava channels and pasture lines stay fixed as the camera turns.
  const trailOrPort=venue=>venue==='forest'||venue==='mesa'||venue==='endurance'||isStage(venue)
  function landscape(){
    // Paint the background at the tile's native density. These axis-aligned
    // brushes fit exactly, so skip filtering millions of background pixels.
    // Restore normal filtering for rotated foliage, terrain and the road.
    const native=trailOrPort(course)
    if(native){g.save();g.imageSmoothingEnabled=false}
    const foundry=course==='foundry',desert=course==='canyon'||course==='mesa'||course==='arroyo',w=48
    for(let x=Math.floor((center.x-span/2)/w);x*w<center.x+span/2;x++){
      for(let y=Math.floor((center.y-span/2)/w);y*w<center.y+span/2;y++){
        stamp(course+'field'+((x+3*y)&3),w,w,()=>{
          if(course==='endurance'){
            for(let j=0;j<23;j++){
              const x=rnd()*48-24,y=rnd()*48-24
              box(x,y,9,2,'#38455e')
              box(x,y,.75,.36,'#f9c88d')
            }
            return
          }
          if(foundry){
            for(let i=0;i<44;i++){
              const a=rnd()*48-24,b=rnd()*48-24
              poly(i%3?'#ff9b2c':'#ffdb50',a-4,b,a+4,b-3,a+10,b-2,a+4,b-2)
            }
            for(let k=-2;k<=2;k++)for(let j=-2;j<=2;j++){
              if(rnd()<.2)continue
              const a=j*9+2*rnd(),b=k*9+2*rnd(),r=3+4*rnd()
              poly('#aa3141',a-r,b,a-r*.6,b-r,a+r*.7,b-r,a+r,b,a+r*.4,b+r,a-r*.7,b+r*.6)
              poly('#391e36',a-r,b-1,a-r*.5,b-r,a+r*.7,b-r,a+r,b-1,a+r*.4,b+r*.7,a-r*.6,b+r*.5)
              poly('#66314b',a-r,b-1,a-r*.5,b-r,a+r*.7,b-r,a-r*.4,b-r*.6)
            }
          }else if(desert){
            for(let i=0;i<9;i++){
              const a=rnd()*30-15,b=rnd()*38-19
              poly('#ca6d4166',a-17,b+4,a-1,b-3,a+12,b-5,a+20,b-4,a+1,b)
              poly('#ffdb807d',a-17,b+4,a-1,b-3,a+12,b-5,a-1,b-4)
            }
          }else{
            for(let i=-24;i<24;i+=8)box(i,-24,4,48,'#e3eb9617')
          }
          for(let i=0;i<170;i++)box(48*rnd()-24,48*rnd()-24,rnd()*1.2+.3,.1+rnd()*.26,i%3?'#ffd88767':'#33143042')
        },(x+.5)*w,(y+.5)*w,native?ppm:6)
      }
    }
    if(native)g.restore()
  }
  function outcrop(i,side,offset){
    local(i,side*(barrier(i,side)+offset))
    g.scale(.96+rnd()*.56,side*(.6+rnd()*.66))
    stamp('mesa'+(i/6&7),32,30,()=>{
      const shelf=[]
      for(let j=0;j<12;j++){
        const a=j*PI/6,d=.61+rnd()*.38
        shelf.push([cos(a)*d*14,sin(a)*d*10])
      }
      const cap=shelf.map(([x,y])=>[x*.84-1,y*.58+4])
      poly('#47212c65',...shelf.flatMap(([x,y])=>[x+2,y-5]))
      for(let k=0;k<12;k++){
        const n=(k+1)%12
        poly(['#ae4735','#c95a39','#7a363a','#a44735'][k%4],...shelf[k],...shelf[n],...cap[n],...cap[k])
        poly('#eb8442',...cap[k],...cap[n],cap[n][0],cap[n][1]-1.6,cap[k][0],cap[k][1]-.8)
      }
      poly('#f79c4d',...cap.flat())
      poly('#ffbd65',...cap.slice(4,10).flat(),-3,6)
      for(let j=0;j<9;j++)box(rnd()*9-5,rnd()*3+3,rnd()*1.9,.42,'#bc5b3145')
    })
    g.restore()
  }
  function machinery(i,side){
    const coil=i>=650&&i<1750,smelter=i>=2600&&i<3600,turbine=i>=3600&&i<4800
    local(i,side*(barrier(i,side)+8));g.scale(1,side)
    if(coil){
      stamp('flux',18.5,11,()=>{
        for(const y of [-2,2]){
          box(-9.3,y-1.9,18.6,4.3,'#130e1e')
          box(-9.3,y-1.8,18.6,3.4,'#523e61')
          box(-9.3,y-1.3,18.6,1,'#907193')
          box(-9.3,y-.5,18.6,.3,'#f7946b')
          for(const x of [-4,4]){
            box(x-1,y-2,2,4.1,'#21192e');box(x,y-2,.46,4,'#68eff3')
          }
        }
      })
    }else{
      stamp(turbine?'fan':smelter?'smelter':'reactor',16,16,()=>{
        box(-6,-6,13,13,'#44192a');box(-7,-7,13.5,13.5,'#423850')
        box(-7,-7,13.5,.46,'#a2637a')
        for(let j=0;j<8;j++)box(-5.9,-4+j,.84,.51,j%2?'#ffa33c':'#fc6c30')
        dot(0,0,5.5,'#67506a');dot(0,0,5.1,'#170f21')
        dot(0,0,4.6,turbine?'#791e32':'#ff602c');dot(0,0,4,smelter?'#ffce59':'#2e223c')
        for(let j=0;j<12;j++){
          g.rotate(PI/6)
          if(turbine)poly('#9a7589',0,0,4,-1.65,4.37,-.6,3.86,.13)
          else box(3.85,-.5,1.18,.84,'#492b40')
        }
        dot(0,0,smelter?2.56:1.58,smelter?'#fff2ab':'#100f22')
        if(!smelter)dot(0,0,.98,turbine?'#847295':'#7af8f5')
      })
    }
    g.restore()
  }
  function grassland(i,side,village,mountain){
    const tuscany=course==='mugello',sarthe=course==='lemans'
    local(i,side*(barrier(i,side)+2.8));g.scale(1,side)
    if(village){
      box(-3.5,-2.5,7,5,'#cfc2a5')
      if(i%18===0)villa(0,9,true)
    }else if(mountain){
      // Moorland with purple heather and broken grey scree.
      stamp('moor'+(i/6&3),15,30,()=>{
        for(let j=0;j<55;j++){
          const x=rnd()*11-5,y=rnd()*26-13
          dot(x,y,1+rnd()*.91,'#4d452c4d')
          dot(x-.36,y-.51,.82+rnd()*.69,['#a18a3e','#798043','#ad7b80','#94647c','#90895d'][j%5])
        }
      },0,14)
    }else if(tuscany){
      garden(0,1,'cypress')
      if(i%12===0)garden(0,11+rnd()*6,'olive')
      if(i%108===0)villa(0,23,false)
    }else{
      if(sarthe)forest(1)
      else{
        if(i%12===0)garden(0,3+rnd()*4,'oak')
        if(i%24===0)garden(0,15+rnd()*12,'oak')
      }
    }
    g.restore()
  }
  const islandVillage=i=>i>L-3300||i<2200||
    abs(i-27470)>22&&[4700,8400,12300,22100,27200,31100,38000].some(x=>abs(i-x)<470)
  function ballaugh(){
    // Follow the hump in the road profile. The parapets sit on top of
    // the usual stone walls, beyond the two edges of the drivable area.
    local(27470)
    seed=27470
    for(const [ink,r] of [['#473c38',11],['#8b8966',10],['#215259',7],['#47868a',5]]){
      poly(ink,-r-13,-80,r-13,-80,r+2,0,r+4,80,-r+4,80,-r-3,0)
    }
    for(let j=0;j<65;j++){
      const y=rnd()*120-60,x=rnd()*7-3.5+y*(y<0?.16:.05)
      box(x,y,.18,rnd()*3+.44,'#b3e2cdb3')
    }
    g.restore()
    for(const side of [-1,1]){
      trace(27456,27484,side*12.64,3.2,'#2f353a')
      trace(27456,27484,side*12.64,2.6,'#9c9685')
    }
  }
  // Dusk on the waterfront. Reflections and moorings are fixed to the
  // quay, with pools of light from the matching trackside floodlights.
  function waterfront(i,side){
    const marina=side===-1&&(i>510&&i<2370||i>2700&&i<4080)
    local(i,side*(barrier(i,side)+1));g.scale(1,side)
    if(marina){
      stamp('quay'+(i/6&3),10,86,()=>{
        box(-5,-43,10,86,'#113154')
        box(-5,-43,10,24,'#164565')
        for(let j=0;j<115;j++){
          const y=rnd()*84-43,x=rnd()*9-5
          box(x,y,.35+rnd()*2.9,.13+rnd()*.36,j%5?'#75ccc34a':'#ffaf6570')
        }
        box(-5,-43,10,2.2,'#37435a')
        box(-5,-41,10,.4,'#92a9b1')
        box(-5,-40.5,10,.55,'#101b34')
      },0,43)
    }else if(i%18===0){
      stamp('freight'+(i/18&3),19,32,()=>{
        for(let j=0;j<8;j++){
          const y=j*4-16
          if(rnd()<.15)continue
          const paint=['#4e5968','#995049','#305679','#ac773e'][Math.floor(rnd()*4)]
          box(-8,y+.5,17,3.4,'#131c34');box(-8.6,y,17,3,paint)
          box(-8.6,y,17,.23,'#ffdba26b')
          for(let k=0;k<23;k++)box(-7.6+k*.66,y+.15,.2,2.65,'#18223869')
          box(-7.5,y+.41,2.25,.73,'#cfd7d4')
        }
      },0,22)
    }
    g.restore()
  }
  function portLights(lo,hi){
    repeats(lo,hi,i=>{
      if(i%36)return
      local(i)
      for(const side of [-1,1]){
        if(side===-1&&(i>510&&i<2370||i>2700&&i<4080)){
          g.save();g.scale(1,-1)
          const d=barrier(i,side)
          if(i%108!==0&&i<2370)yacht(0,d+20,i/36%3)
          else{
            // Red port lights reflected out to sea.
            for(let j=0;j<26;j++)
              box(2*sin(i+j*73),d+5+j,2+cos(5*j),.4,j%3?'#ff975586':'#ffd498bd')
          }
          g.restore()
        }
        stamp(side<0?'lampCold':'lampWarm',29,29,()=>{
          const wash=side<0?'#59b6ff':'#ffb65b'
          for(let j=14;j>0;j--)dot(0,0,j,wash+'07')
        },0,side*10)
      }
      g.restore()
    })
  }
  // The cliff follows the right rail, with timber piers at either end of
  // the sound and a rock shelf below the lighthouse.
  function sound(lo,hi){
    for(const [depth,width,ink] of [[99,176,'#114464'],[42,56,'#146782'],[25,23,'#218a99'],[18,9,'#57b7b3']])
      trace(lo,hi,depth,width,ink)
    // At hairpins, keep the far water band off the wooded inside bank.
    trace(lo,hi,-24,32,scenery[course].ground)
    trace(lo,hi,i=>barrier(i,1)+1.9,3.8,'#364c56')
    trace(lo,hi,i=>barrier(i,1)+3.9,.6,'#c6efe3')
    repeats(lo,hi,i=>{
      seed=i*7327
      local(i,barrier(i,1)+3.4)
      stamp('swell'+(i/6&3),9,92,()=>{
        for(let k=0;k<48;k++)box(rnd()*6-3,90*rnd()-45,1+rnd()*2,.22,k%3?'#b1fff889':'#173d655e')
        for(let k=0;k<9;k++)box(rnd()*6-3,rnd()*3-45,1+rnd(),.35,'#e8fffbb0')
      },0,46)
      if(i<390||i>4180){
        if(i%36===0){
          box(-1.7,-3,4,27,'#38364377')
          box(-2,-3,4,26,'#935237')
          for(let j=-3;j<23;j++)box(-2,j,4,.86,'#ddac75')
          for(const x of [-2,2])for(let j=0;j<24;j+=5)dot(x,j,.51,'#ffe5ab')
          g.scale(.63,.63);yacht(9,19,(i/36&1)+1)
        }
      }else if(i%12===0){
        const r=abs(i-1158)<18||abs(i-4600)<18?10:1+rnd()*3
        poly('#3b5361',-r,0,-.6*r,r,.6*r,1.35*r,r,.5*r,.8*r,-2,-.9*r,-2)
        poly('#91a39a',-r,-1,-.65*r,.8*r,.4*r,r,.7*r,-2)
      }
      g.restore()
    })
  }
  function trailSide(i,side){
    const wash=course==='arroyo',mesa=wash||course==='mesa',edge=barrier(i,side)
    const timber=course==='spruce',coast=course==='fjord'
    if(coast&&side>0)return
    if(timber&&i>1750&&i<2180&&i%24)return
    if(mesa){
      const narrows=wash?i>=1430&&i<1920:i>=1950&&i<2370
      if(i%18===0&&(!wash||i<818||narrows||i>=2750))outcrop(i,side,narrows?8:14+rnd()*18)
      if(wash&&i>=818&&i<1430&&i%36)return
      local(i,side*(edge+3+rnd()*8))
      stamp('yucca'+(i/6&3),6,6,()=>{
        dot(.75,.8,1.39,'#77363856')
        for(let k=0;k<12;k++){
          g.rotate(2.4)
          poly(k%2?'#456d44':'#889448',0,0,1,-.31,2.6-rnd(),0,1,.3)
        }
        dot(0,0,.38,'#e6cc69')
      })
      g.restore()
    }else if(side===-1&&(timber?i>=480&&i<830:coast?i>=3110&&i<3400:i>=2790&&i<3390)){
      local(i,-edge-15)
      stamp('rapids'+(i/6&3),10,27,()=>{
        box(-5,-13,10,26,'#a4aa8a');box(-5,-11,10,22,'#549795')
        box(-5,-8,10,16,'#32737b')
        for(let j=0;j<31;j++)box(rnd()*10-5,rnd()*20-10,1+rnd()*2,.24,'#ddfaf8b6')
        for(let j=0;j<8;j++){
          const x=rnd()*10-5,y=(j%2?1:-1)*(9+rnd()*4)
          dot(x,y,1,'#486056');dot(x-.2,y-.3,.75,'#929583')
        }
      })
      g.restore()
    }else{
      const spectators=course==='forest'&&i>=3760&&i<4090
      if(spectators)camp(i,side)
      local(i,side*(edge+(spectators?17:4)))
      forest(side)
      g.restore()
      if(i%18===0&&(timber?i>=830&&i<1140||i>=3190:!coast&&i>=2400&&i<2670)){
        local(i,side*(edge+4))
        for(let j=0;j<7;j++){
          box(-6,j*.62-2,12,.65,'#432d28')
          box(-6,j*.62-2,11.9,.37,j%2?'#b98053':'#ce9c73')
        }
        for(const x of [-4,4])box(x,-2,.24,4.4,'#292835')
        g.restore()
      }
    }
  }
  const hardpack={
    gravel:['#766f65','#988f80','#e6ddd0'],
    dirt:['#814a35','#ad6842','#e39962'],
    sand:['#b87c49','#dfab68','#ffe29a'],
    asphalt:['#d7d0b6','#41494b','#fbdf83']
  }
  function trailRoad(lo,hi){
    const {surfaces,jumps=[],stage}=worldTracks[course]
    // Draw the continuous colour and ruts first. Stamping each six-metre
    // section as a rectangle would leave gaps on the outside of bends.
    for(let lap=stage?0:Math.floor(lo/L);lap<=(stage?0:Math.floor(hi/L));lap++){
      const base=lap*L
      for(let j=0;j<surfaces.length;j++){
        const [start,kind]=surfaces[j]
        const a=stage&&j===0?lo:max(lo,base+start)
        const b=stage&&j===surfaces.length-1?hi:min(hi,base+(surfaces[j+1]?.[0]||L))
        if(a>=b)continue
        const [edge,bed,line]=hardpack[kind]
        trace(a,b,0,19.6,edge);trace(a,b,0,18.1,bed)
        for(const side of [-1,1]){
          trace(a,b,side*8.1,.27,line)
          if(kind==='asphalt')trace(a,b,side*.21,.13,'#f4ca5f')
        }
      }
    }
    for(const rut of [-3.5,-1.75,1.75,3.5]){
      const path=i=>rut+clamp(at(i).k*130,-3.1,3.1)
      trace(lo,hi,path,1.22,'#35172221')
      trace(lo,hi,path,.34,'#3018231f')
    }
    repeats(lo,hi,i=>{
      const kind=trackSurface(i),[edge,,line]=hardpack[kind]
      local(i)
      if(kind!=='asphalt')stamp(kind+'ruts'+(i/6&3),7,18,()=>{
        for(let j=0;j<76;j++){
          const x=rnd()*6-3,y=(rnd()-.5)*17.8
          box(x,y,.14+rnd()*(kind==='gravel'?.42:1.35),.18,j%3?edge+'92':line+'8b')
        }
      },3,0)
      for(const side of [-1,1]){
        const rail=side*barrier(i,side)
        box(-.15,rail-.46,.3,.91,'#25262a')
        if(i%18===0){
          box(-.36,rail-.38,.72,.76,'#fff2be')
          box(-.31,rail-.18,.62,.36,'#f24c28')
        }
        if(side*at(i).k<-.008)box(-1.93,side*9.12-.32,3.86,.64,'#ffde65')
      }
      g.restore()
    })
    for(const [lip] of jumps){
      if(stage?lip<lo||lip>hi:wrap(lip-lo)>hi-lo)continue
      local(lip)
      if(stage){
        lettering('JUMP',-15,0,2.6,'#fff6d8')
        for(const side of [-1,1])for(let j=0;j<10;j++)
          box(-18+j*2,side*8.9-.65,2,1.3,j%2?'#232437':'#ffb22e')
      }
      for(let j=0;j<9;j++){
        box(-21+2*j,-8,2.04,16,'#ffd47c'+(18+5*j))
        box(3+2*j,-8,2.04,16,'#561d20'+(58-5*j))
      }
      for(const offset of [-7,-3,1]){
        poly('#ffdf8b',offset-1,-8,offset+1,0,offset-1,8,offset-2,8,offset,0,offset-2,-8)
      }
      g.restore()
    }
  }
  // Flat cameras see the same timing controls as the projected gantries.
  const stageControls=()=>[[0,'START'],[L/3,'SPLIT 1'],[2*L/3,'SPLIT 2'],[L,'FINISH']]
  function stageLines(lo,hi){
    const {accent,title}=scenery[course]
    for(const [s,label] of stageControls()){
      if(s<lo||s>hi)continue
      local(s)
      const finish=s===L,start=s===0,ink='#172438'
      if(finish){
        for(let j=0;j<4;j++)for(let k=0;k<28;k++)
          box(j*.6-1.2,k*.6-8.4,.61,.61,(j+k)%2?ink:'#fffdf0')
      }else{
        box(-.55,-8.4,1.1,16.8,'#fffdeb')
        box(-.25,-8.4,.5,16.8,accent)
      }
      const x=start?5:-5
      box(x-1.9,-7.6,3.8,15.2,ink)
      for(const side of [-1,1])box(x-1.9,side*7.15-.45,3.8,.9,accent)
      lettering(label,x,0,2.38,'#fff9e5')
      if(start)lettering(title,11,0,1.95,'#fff9e5')
      g.restore()
    }
  }
  function paintVenue(lo,hi){
    const {title,curb,accent,verge}=scenery[course]
    const isle=course==='isleman',tuscany=course==='mugello',sarthe=course==='lemans'
    const canyon=course==='canyon',foundry=course==='foundry',space=canyon||foundry
    const harbor=course==='endurance',trail=!!worldTracks[course].surfaces
    const stage=isStage(course)
    landscape()
    if(course==='fjord')sound(lo,hi)
    repeats(lo,hi,i=>{
      const s=stage?i:wrap(i+L/2)-L/2
      const village=isle&&islandVillage(i)
      const mountain=isle&&i>=39500&&i<55500
      for(const side of [-1,1]){
        seed=i*87211+side*1973
        if(stage){
          trailSide(i,side)
          const crowd=s<90||s>L-90||abs(s-L/3)<28||abs(s-2*L/3)<28
          if(crowd&&(side<0||course!=='fjord')){
            seed=i*39293+side*584
            camp(i,side)
          }
          continue
        }
        if(side===Pit.side&&s>=Pit.open-12&&s<Pit.exit+12)continue
        if(trail){
          if(abs(s)<146&&side!==Pit.side)camp(i,side)
          else trailSide(i,side)
        }else if(!space&&(abs(s)<174||harbor&&(abs(s)<228||abs(i-4230)<136)||tuscany&&(abs(i-820)<122||abs(i-3300)<134)||sarthe&&abs(i-7100)<92)){
          local(i,side*(barrier(i,side)+1.35));g.scale(1,side);terrace(i);g.restore()
        }else if(harbor)waterfront(i,side)
        else if(canyon){
          const narrow=i>=5200&&i<6200||i>=800&&i<2000
          if(i%12===0)outcrop(i,side,narrow?7:10+rnd()*14)
          if(i%18===0)outcrop(i,side,34+rnd()*12)
        }else if(foundry){
          if(i%18===0&&(i<1750||i>2600&&i<4800||i%36===0))machinery(i,side)
        }else grassland(i,side,village,mountain)
      }
    })
    if(isle&&wrap(27470-lo)<=hi-lo)ballaugh()
    // Re-establish a clean verge inside both collision rails before laying
    // aggregate and striping. Never project a decorative obstacle onto it.
    trace(lo,hi,0,25.4,verge||(foundry?'#3e3046':canyon?'#cd7744':sarthe?'#77883d':tuscany?'#689543':'#688347'))
    for(const side of [-1,1]){
      gravelTrap(lo,hi,side)
      const rail=i=>side*barrier(i,side)
      if(course==='fjord')armco(lo,hi,side)
      else if(trail){
        trace(lo,hi,rail,1.18,'#422b29')
        trace(lo,hi,rail,.68,'#956443')
        trace(lo,hi,i=>rail(i)-side*.36,.21,'#f9cf89')
      }else if(harbor){
        trace(lo,hi,rail,1.42,'#141a31')
        trace(lo,hi,rail,.39,side<0?'#64ddfc':'#ffb850')
      }else if(isle){
        trace(lo,hi,rail,1.3,'#423d33')
        repeats(lo,hi,i=>{
          local(i,rail(i))
          stamp('stone',6.1,1.14,()=>{
            for(let j=0;j<8;j++)box(-3+j*.75,-.55,.68,.75+rnd()*.38,j%2?'#aba79b':'#86867e')
          },3,0);g.restore()
        })
      }else if(space){
        trace(lo,hi,rail,1.37,foundry?'#100e1e':'#4e2634')
        trace(lo,hi,i=>rail(i)+.34*side,.32,foundry?'#947496':'#f59943')
        trace(lo,hi,i=>rail(i)-.36*side,.22,accent)
      }else armco(lo,hi,side)
    }
    if(trail)trailRoad(lo,hi)
    else venueRoad(lo,hi)
    if(harbor)portLights(lo,hi)
    if(stage)stageLines(lo,hi)
    else if(lo<12&&hi>=0){
      local(0);lettering(title,6,0,1.74,space?'#fff8e7dc':'#fffdecae');g.restore()
    }
    // Signs use the same section changes as the elevation display.
    for(const [s,name] of worldTracks[course].sections){
      if(stage?s<lo||s>hi:wrap(s-lo)>hi-lo)continue
      const side=stage?-1:abs(s)<215?-Pit.side:at(s+46).k<0?1:-1
      local(s,side*(barrier(s,side)+3))
      const w=max(6,name.length*.75)
      box(-w,-1.52,w*2,3.04,'#172338');box(-w,-1.6,w*2,.21,accent)
      box(-w,1.32,w*2,.2,curb)
      g.scale(.03,.034);g.font='italic 900 64px Arial';g.textAlign='center';g.textBaseline='middle'
      g.fillStyle='#fffbe8';g.fillText(name.toUpperCase(),0,0,(w*2-1)/.03)
      g.restore()
    }
  }
  function venueRoad(lo,hi){
    const {asphalt,curb,accent}=scenery[course]
    const isle=course==='isleman',tuscany=course==='mugello',sarthe=course==='lemans'
    const canyon=course==='canyon',foundry=course==='foundry',space=canyon||foundry
    if(tuscany)trace(lo,hi,0,21.8,'#038560')
    trace(lo,hi,0,isle?17.45:19.42,space?'#1d1929':curb)
    trace(lo,hi,0,16.26,space?curb:'#fff9df')
    trace(lo,hi,0,15.82,asphalt)
    if(foundry){
      // Ribbed steel bridge deck and cable runs beside both wheel paths.
      for(const d of [-6,-4,4,6])trace(lo,hi,d,.13,'#524557')
      for(const side of [-1,1])trace(lo,hi,side*8.88,1.12,'#a04c38')
    }else if(canyon){
      for(let j=0;j<13;j++)trace(lo,hi,j*1.2-7.2,.6,j%2?'#ffcd8a0c':'#51173311')
    }else if(sarthe||isle)for(const d of [-.16,.16])trace(lo,hi,d,.095,'#ebe4c16b')
    for(const d of [-3.3,-1.3,1.3,3.3])trace(lo,hi,d,1.15,'#090b1819')
    repeats(lo,hi,(i,len)=>{
      if(foundry){
        local(i)
        box(0,-7.88,.11,15.76,'#0c1018');box(.11,-7.88,.07,15.76,'#655669')
        g.restore()
      }else if(isle||sarthe&&i>1590&&i<9600)trace(i,i+min(len,2.7),0,.2,'#faf4d8')
      for(const side of [-1,1]){
        const rail=side*barrier(i,side)
        if(space){
          local(i);g.scale(1,side)
          box(0,8.59,4.4,.49,accent)
          box(0,8.74,3.6,.16,'#fff8d5')
          box(0,abs(rail)-.19,1.86,.38,curb)
          if(i%36===0||abs(at(i).k)>.005){
            for(let j=0;j<2;j++)
              poly(j?accent:curb,j*1.65,7.42,j*1.65+.9,7.42,j*1.65+1.54,6.51,j*1.65+.64,6.51)
          }
          g.restore()
        }else if(!isle||abs(at(i).k)>.0018){
          trace(i,i+min(len,3),side*(isle?8.4:8.87),isle?.61:1.42,accent,1)
        }
        if(isle&&i%24===0){
          local(i,rail);box(-.23,-.8,.46,1.6,'#ffe28b');box(-.2,-.47,.4,.94,'#cb313d');g.restore()
        }
      }
    })
  }
  function worldRoad(lo,hi){
    const city=course==='monaco',japan=course==='suzuka'
    const wine=course==='sonoma'
    if(city){riviera(lo,hi);street(lo,hi)}
    else if(wine){
      searsPoint(lo,hi)
      trace(lo,hi,0,20.6,'#c7bca5')
      trace(lo,hi,0,19.1,'#214e80')
      trace(lo,hi,0,15.94,'#41444a')
    }else{
      parkland(lo,hi)
      for(const side of [-1,1]){
        trace(lo,hi,i=>side*(barrier(i,side)-.6),3.9,japan?'#83a650':'#688742')
        gravelTrap(lo,hi,side)
      }
      // Imola's tricolore aprons, Suzuka's green runoffs and white combs.
      trace(lo,hi,0,20.78,japan?'#1b8462':'#148058')
      trace(lo,hi,0,19.12,'#f4f4df')
      trace(lo,hi,0,15.94,japan?'#3b434b':'#504f4c')
    }
    for(const side of [-1,1]){
      const rail=i=>side*barrier(i,side)
      if(!city&&!japan&&!wine)trace(lo,hi,side*10.84,.91,'#d73e39')
      trace(lo,hi,i=>side*gpWidth(i),.26,'#fffbea',1)
      trace(lo,hi,rail,city?1.17:1.49,'#1c2c35')
      trace(lo,hi,i=>rail(i)-.32*side,.36,city?'#f1f2ed':'#e1dfcb')
      trace(lo,hi,i=>rail(i)+.4*side,.45,city?'#778287':'#304338')
      repeats(lo,hi,(i,len)=>{
        const p=at(i),apex=side*p.k>.002
        if(!city){
          trace(i,i+min(len,3),side*8.81,1.52,wine?'#ffce38':'#d52d36',1)
          const band=Math.floor(i/12)%3
          trace(i,i+len,rail,.76,wine?(i%48<12?'#266598':'#ece7d6'):(japan?['#e02f34','#edf4de','#148062']:['#178552','#fff6da','#d9252d'])[band],1)
          if(japan&&apex){
            local(i,side*10)
            for(let j=0;j<6;j++)box(j,-.36,.27,.72,'#eff0db')
            g.restore()
          }
        }else if(!p.tunnel&&apex&&barrier(i,side)<9.25){
          trace(i,i+len,s=>side*(gpWidth(s)+.32),.78,'#f8ebcd',1)
          trace(i,i+min(len,3),s=>side*(gpWidth(s)+.32),.78,'#db3739',1)
        }
        local(i,rail(i));g.scale(1,side)
        box(-.15,.12,.3,1.1,'#1e2a31')
        box(-.13,.95,.26,.23,'#c6d5d5')
        if(city){
          box(-.19,-.03,.38,.43,'#4e555d')
          if(p.tunnel)box(.4,-.23,3,.45,'#ffba60')
          else if(i%30<12)box(0,-.31,len*.99,.58,i%30<6?'#b52831':'#fff9ea')
        }
        g.rotate(.45);box(-.09,-3.8,.22,4,'#08152547')
        g.restore()
      })
    }
    for(const t of [-3.1,-1.25,1.25,3.1])trace(lo,hi,t,1.25,'#16151b19')
    // Rubber darkens the line into the apex rather than painting an
    // ideal line on the road. Match the approach, then wash back out.
    for(const d of [-.95,.95])trace(lo,hi,i=>d+3.8*clamp(at(i).k*62,-1,1),.75,'#0d111a1c')
    const names=city?[[727,'CASINO'],[1220,'FAIRMONT'],[2102,'PORT HERCULE'],[2574,'PISCINE'],[2940,'RASCASSE']]:
      wine?[[218,'TURN 1'],[364,'TURN 2'],[705,'3A'],[1048,'THE CHUTE'],[1360,'TURN 7'],[1806,'ESSES'],[2400,'TURN 10'],[2714,'TURN 11']]:
      japan?[[1042,'S CURVES'],[2250,'DEGNER'],[2825,'HAIRPIN'],[3748,'SPOON'],[4860,'130R'],[5310,'SUZUKA']]:
      [[643,'TAMBURELLO'],[1220,'VILLENEUVE'],[1540,'TOSA'],[2130,'PIRATELLA'],[2580,'ACQUE MINERALI'],[3084,'VARIANTE ALTA'],[3890,'RIVAZZA']]
    names.push([38,course.toUpperCase()],[-166,course.toUpperCase()])
    for(const [s,name] of names){
      if(wrap(s-lo)>hi-lo)continue
      const side=abs(s)<200?-Pit.side:at(s+56).k<0?1:-1
      local(s,side*(barrier(s,side)+2.42))
      const width=max(6,name.length*.88+1.3)
      g.transform(1,0,-.16,1,0,0)
      box(-width,-1.78,2*width,3.56,'#162c39')
      box(-width,-1.78,2*width,.28,'#fff5d4')
      box(-width,1.51,2*width,.27,'#e03537')
      g.scale(.041,.042);g.font='italic 900 64px Arial';g.textAlign='center';g.textBaseline='middle'
      g.fillStyle='#fff9ea';g.fillText(name,0,2,(2*width-1)/.041)
      g.restore()
    }
    if(lo<=15&&hi>=0){
      local(0)
      lettering(course.toUpperCase(),6,0,2.32,'#fff7e6be')
      const side=-Pit.side
      box(4,side*6.72-1.01,3.1,2.02,'#fff9ed')
      if(japan)dot(5.55,side*6.72,.71,'#cf1236')
      else if(city)box(5.55,side*6.72-1.01,1.55,2.02,'#e1363c')
      else if(wine){
        for(let j=0;j<7;j++)box(4,side*6.72-1.01+j*.31,3.1,.16,'#bb2c3b')
        box(4,side*6.72-1.01,1.35,1.08,'#233d62')
        for(let j=0;j<12;j++)dot(4.15+.32*(j%4),side*6.72-.84+.34*Math.floor(j/4),.07,'#fffee9')
      }else{
        box(4,side*6.72-1.01,3.1,.67,'#13724a')
        box(4,side*6.72+.34,3.1,.67,'#cf3035')
      }
      g.restore()
    }
  }
  function roadCourse(lo,hi){
    const nord=course==='nord'
    repeats(lo,hi,i=>{
      const s=wrap(i+L/2)-L/2
      for(const side of [-1,1]){
        seed=i*72613+side*4237
        const stands=side<0&&abs(s)<144
        const garages=side===Pit.side&&s>=Pit.open-6&&s<=Pit.exit+6
        if(stands)crowd(i)
        const spectators=nord&&side>0&&['Adenauer Forst','Brünnchen','Pflanzgarten'].includes(at(i).section)
        if(spectators)camp(i,side)
        const trees=stands?37:garages?abs(Pit.outer(s))+20:(spectators?30:21)+depth(i,side)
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
      gravelTrap(lo,hi,side)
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
  function stands(i,edge=14){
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
    local(i,edge);g.drawImage(strip,-3.35,0,6.7,15);g.restore()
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
  // Original trackside artwork. Speed is most apparent at the two edges:
  // fence posts pass close to the high groove and the 12 ft apron follows
  // the inside pair of yellow stripes all the way around to pit entry.
  function speedwaySign(i,t,name,scale=1){
    local(i,t);g.scale(scale,scale)
    const half=name.length*1.14+3.4
    g.transform(1,0,-.21,1,0,0)
    box(-half,-2.75,half*2,5.5,'#163445')
    box(-half,-2.75,half*2,.36,'#ef432b')
    box(-half,2.39,half*2,.36,'#fbf5de')
    for(const d of [-1,1])for(let j=0;j<3;j++)
      box(d*(half-1.8+.62*j)-.21,-2.4,.42,4.8,['#f5f6e9','#31b0dd','#f94427'][j])
    g.scale(.047,.050)
    g.font='900 64px Arial';g.textAlign='center';g.textBaseline='middle'
    g.fillStyle='#fffdf2';g.fillText(name,0,2,(half*2-5)/.047)
    g.restore()
  }
  function campers(i,depth){
    local(i,depth+rnd()*3);g.rotate((rnd()-.5)*.55)
    const paint=['#1264a6','#ee5830','#d4a13b','#242f46'][Math.floor(rnd()*4)]
    // Motorhome with a striped awning, rooftop vents and picnic table.
    box(-4.7,-1.25,10.5,4,'#18261664')
    box(-5,-1.8,9.9,3.4,'#596876');box(-4.85,-1.65,9.6,3.1,'#eee8d9')
    box(3.78,-1.55,.79,2.93,'#1b3a4c')
    for(let k=0;k<3;k++){
      box(-3.88+2.52*k,-.81,1.52,1.62,'#758489')
      box(-4.01+2.52*k,-.93,1.43,1.53,'#bdc6c8')
    }
    box(-4,1.6,7.5,2.6,paint)
    for(let j=0;j<8;j++)box(-4+j*.96,1.6,.43,2.6,'#fff9')
    box(-1.8,5.6,3.7,1.25,'#e2c287')
    for(let k=0;k<6;k++)dot(-1.4+k%3*1.4,5.1+Math.floor(k/3)*2.2,.35,k%2?paint:'#f5f1df')
    g.restore()
  }
  function talladega(lo,hi){
    const edge=at(0).halfWidth,outer=barrier(0,1),apron=edge+12*.3048
    // Mowing bands, infield service road and the outer catch-fence walk.
    for(let j=0;j<8;j++)trace(lo,hi,-16-j*8,4.05,'#94b95655',4)
    trace(lo,hi,-49,7.4,'#7c8078',4)
    trace(lo,hi,-49,.15,'#f0ebb8',4)
    trace(lo,hi,17,12,'#596873',4)
    trace(lo,hi,17,5.4,'#61794b',4)
    trace(lo,hi,10.5,4.4,'#97a1a2')
    trace(lo,hi,12.45,.38,'#354553')
    repeats(lo,hi,i=>{
      const s=wrap(i+L/2)-L/2
      seed=i*72613+503
      if(s>-1130&&s<275){
        if(i%84){
          stands(i,12.8);stands(i,28)
          local(i,27.7)
          box(-3,-.5,6.2,1.7,'#152839')
          box(-3,-.5,6.2,.51,i%168<84?'#d83430':'#27b2d7')
          g.restore()
        }else{
          local(i,12.8)
          for(let j=0;j<24;j++)box(-3,j*1.22,6.2,1.03,'#bbc5c8')
          g.restore()
        }
      }else{
        local(i,17)
        for(let j=0;j<5;j++)if(rnd()>.26)tree(9*rnd()-4,6+j*9+rnd()*8,3.5+rnd()*4)
        g.restore()
      }
      // Use a separate seed so cached spectators never move the camp.
      seed=i*9719+307
      if(i%18===0&&rnd()<.67)campers(i,-65)
      if(s<Pit.open-40||s>Pit.exit+40){
        if(i%18===0&&rnd()<.78)campers(i,-40)
        if(i!==0&&i%162===0){
          const p=at(i)
          speedwaySign(i,-19.8,p.turn?'TURN '+p.turn:'TALLADEGA')
        }
      }
    })
    for(const i of [Pit.limit-88,Pit.release+62]){
      if(i>lo-31&&i<hi+31)speedwaySign(i,-33,'TALLADEGA',2.2)
    }
    // Repaved strips and the paired rubber paths of three racing lines.
    trace(lo,hi,-(edge+apron)*.5,apron-edge+.3,'#646970')
    trace(lo,hi,-apron,.19,'#f2f2dc')
    trace(lo,hi,-12.6,.84,'#deded5')
    trace(lo,hi,-13.11,.23,'#344733')
    trace(lo,hi,0,2*edge+.3,'#414750')
    for(const t of [-3.8,0,3.8]){
      trace(lo,hi,t,3.55,'#20263324')
      for(const d of [-1,1])trace(lo,hi,t+.84*d,.68,'#0b142315')
    }
    for(const t of [-5.7,-1.9,1.9,5.7])trace(lo,hi,t,.12,'#232c33a3')
    trace(lo,hi,edge-.55,1.05,'#1f253088')
    trace(lo,hi,outer,.98,'#fffdf2')
    trace(lo,hi,outer+.6,.26,'#43535a')
    trace(lo,hi,outer+1.23,1.04,'#66747d')
    trace(lo,hi,outer+1.61,.16,'#d5e6ea')
    repeats(lo,hi,(i,len)=>{
      local(i,outer)
      if(i%96<24)box(0,-.42,len+.05,.83,i%96<12?'#dd382e':'#268ebb')
      box(-.12,.5,.25,2.65,'#263543');box(-.09,2.4,.16,.72,'#cdd9d9')
      g.rotate(.38);box(-.105,-4.17,.21,4.87,'#080e1a4d')
      g.restore()
    })
  }
  function speedwayPaint(lo,hi){
    const edge=at(0).halfWidth
    trace(lo,hi,-edge,.81,'#161d25')
    for(const off of [-.245,.245])trace(lo,hi,-edge+off,.28,'#ffdb25')
    // Either series crosses the same timing stripe.
    if(lo>32||hi< -32)return
    local(0)
    box(-1.12,-7,2.24,14.3,'#fffdf2')
    for(let i=0;i<28;i++)for(let j=0;j<4;j++){
      if((i+j)%2)box(-1+j*.5,i*.5-7,.51,.51,'#131b23')
    }
    for(let j=0;j<3;j++)box(-1.51+j*.99,-10.8,.92,3.1,['#2285b7','#fffdf2','#de3f30'][j])
    lettering('TALLADEGA',4.8,0,1.94,'#f2eee0c9')
    g.restore()
    speedwaySign(0,-19.8,'TALLADEGA')
  }
  function background(){
    if(scenery[course])return scenery[course].ground
    return course==='sonoma'?'#ceb16c':dry?'#b5a36f':course==='indy'?'#4b793d':course==='talladega'?'#548643':course==='nord'?'#31583b':
      course==='monaco'?'#c3af9b':course==='imola'?'#728747':course==='suzuka'?'#639047':'#426f40'
  }
  function build(n,density){
    roadTexture=null
    ppm=density;span=size/ppm
    const lo=n-276,hi=n+276
    center=point(n)
    g.setTransform(1,0,0,1,0,0);box(0,0,size,size,background())
    g.setTransform(ppm,0,0,ppm,size/2-center.x*ppm,size/2-center.y*ppm)
    g.lineJoin='round'
    if(scenery[course])paintVenue(lo,hi)
    else if(course==='indy')oval(lo,hi)
    else if(course==='talladega')talladega(lo,hi)
    else if(course==='monaco'||course==='imola'||course==='suzuka'||course==='sonoma')worldRoad(lo,hi)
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
    if(isStage(course))return
    if(lo<Pit.exit&&hi>Pit.entry)pitLane(lo,hi)
    if(course==='talladega')speedwayPaint(lo,hi)
    if(lo<=0&&hi>=-10-(grid.length-1)*8){
      if(course==='indy')bricks()
      else if(course!=='talladega'){
        local(0)
        const half=course==='monaco'?7.5:8
        for(let i=0;i<4*half;i++)for(let j=0;j<3;j++)box(j*.5,i*.5-half,.51,.51,(i+j)%2?'#13171a':'#fff')
        g.restore()
      }
      if(grid[0]?.stock)return
      for(let i=0;i<grid.length;i++){
        local(-7-i*8,i%2?3:-3)
        box(3,-2,.13,4,'#eee');box(2.05,-1.2,.1,2.4,'#fadb50')
        for(let t of [-2,2])box(1,t,2,.13,'#eee')
        g.restore()
      }
    }
  }
  const buffer=document.createElement('canvas'),b=buffer.getContext('2d',{alpha:false})
  // At low camera heights the far end of the track occupies almost the
  // entire rotated buffer. Sample the original tile directly instead, so
  // the road under the nose doesn't get reduced to a handful of pixels.
  // A CanvasPattern takes a snapshot. Reuse it until build repaints the tile.
  let roadTexture
  function closeRoad(cam,ctx,top,w,h,stride){
    if(roadTexture===null)roadTexture=ctx.createPattern?.(canvas,'no-repeat')
    if(!roadTexture?.setTransform)return false
    const scale=cam.k/ppm,bank=cam.bank||0
    const co=cam.co,si=cam.si
    const dx=(center.x-cam.p.x-span/2)*cam.k,dy=(center.y-cam.p.y-span/2)*cam.k
    const u=co*dx-si*dy,v=si*dx+co*dy+bank*u
    // Rotate and bank in track space. Each strip then has its own
    // horizontal perspective scale and vertical grade correction.
    const m={a:0,b:0,c:0,d:0,e:0,f:0}
    ctx.save()
    if(bank){ctx.fillStyle=background();ctx.fillRect(0,0,w,h)}
    ctx.fillStyle=roadTexture
    let row=-top,source=row
    for(let y=0;y<h;y+=stride){
      const rows=min(stride,h-y),end=(y+rows)*H/h-cam.y
      const next=end/(cam.cr+end*cam.sr/cam.f)
      const stop=cam.hill?cam.hill.inverse(next):next
      const sx=w/(W*(1-(row+next)*.5*cam.sr/cam.f)),sy=rows/(stop-source)
      m.a=sx*co*scale;m.b=sy*(si+bank*co)*scale
      m.c=-sx*si*scale;m.d=sy*(co-bank*si)*scale
      m.e=w*.5+sx*u;m.f=y+sy*(v-source)
      roadTexture.setTransform(m)
      ctx.fillRect(0,y,w,rows)
      row=next;source=stop
    }
    ctx.restore()
    return true
  }
  // Rotate once into a buffer, then sample the inverse perspective and
  // elevation for each screen band. The buffer stays fixed as grades change.
  function software(cam,ctx,compact,mobile){
    const w=ctx.canvas.width,h=ctx.canvas.height
    // Flat needs one blit. Keep the road and its sprites on the same
    // surface through orientation, quality and vehicle changes on touch.
    if(mobile&&!cam.pitch){
      ctx.save()
      ctx.setTransform(w/W,0,0,h/H,cam.x*w/W,cam.y*h/H)
      ctx.rotate(cam.rot)
      ctx.drawImage(canvas,(center.x-cam.p.x-span/2)*cam.k,(center.y-cam.p.y-span/2)*cam.k,span*cam.k,span*cam.k)
      ctx.restore()
      return
    }
    // Project the top and bottom of the actual viewport into the reference
    // plane. A fixed pad sized for the old tilt cuts off the approaching road.
    const den=cam.cr-cam.y*cam.sr/cam.f
    const top=cam.y/den,bottom=(H-cam.y)/(cam.cr+(H-cam.y)*cam.sr/cam.f)
    const fine=!compact&&quality==='High'
    const stride=max(1,Math.round(h/(compact?350:fine?850:500)))
    // Repeated CanvasPattern.setTransform calls between fills are unreliable
    // on mobile. Sample the same rotated tile as Angled for every touch view.
    if(!mobile&&(cam.onboard||cam.chase)&&closeRoad(cam,ctx,top,w,h,stride))return
    const factor=compact?1:fine?1.65:1.22
    const k=min(w/W*den/cam.cr,h/(top+bottom))*(mobile?min(factor,3840/max(w,h)):factor)
    const sw=Math.ceil(W*k*cam.cr/den)+4,sh=Math.ceil((top+bottom)*k)+4
    if(buffer.width!==sw||buffer.height!==sh){buffer.width=sw;buffer.height=sh}
    const sy=top*k+2
    b.setTransform(1,0,0,1,0,0);b.fillStyle=background();b.fillRect(0,0,sw,sh)
    b.setTransform(k,0,0,k,sw*.5,sy)
    if(cam.bank)b.transform(1,cam.bank,0,1,0,0)
    b.rotate(cam.rot)
    b.drawImage(canvas,(center.x-cam.p.x-span/2)*cam.k,(center.y-cam.p.y-span/2)*cam.k,span*cam.k,span*cam.k)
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
  const nearPit=i=>i-276<Pit.exit&&i+276>Pit.entry
  function move(cam,ctx,compact){
    // Allow for a 24 m step either way from the tile centre and up to 23 m
    // of lateral runoff. Change density only when the tile needs replacing.
    const stage=isStage(circuit),here=stage?cam.s:wrap(cam.s+L/2)-L/2
    const distance=abs(stage?cam.s-tile:wrap(cam.s-tile+L/2)-L/2)
    const density=cam.kart?5:cam.radius<=120?6:cam.radius<=154?5:4
    const paint=colors.join(',')
    // Retain a whole tile while the view, runoff and the next bend fit.
    // Centre the next tile slightly ahead, leaving clearance for a rapid
    // look back. Repaint immediately if the camera or pit layout changes.
    const travel=!cam.kart&&!cam.walking&&trailOrPort(circuit)
    const reuse=travel&&tile!=null&&density===ppm&&
      distance+cam.radius<260&&
      hypot(cam.p.x-center.x,cam.p.y-center.y)+cam.radius+12<span/2
    const lead=travel?max(0,min(66,size/(2*density)-cam.radius-40)):0
    const n=reuse?tile:travel?Math.round((here+lead)/6)*6:Math.round(here/48)*48
    // A walking camera sees only a few metres. Keep its current tile until
    // either the texture or the painted stretch of track is nearly exhausted.
    // Karts need a longer look ahead but use the same local cache.
    // Five texels/m leave room to cross several 48 m sections per paint.
    const localWalk=(cam.kart||cam.walking)&&tile!=null&&(ppm===6||cam.kart&&ppm===5)&&
      distance<120&&
      hypot(cam.p.x-center.x,cam.p.y-center.y)+cam.radius+12<span/2
    const changed=!stage&&(nearPit(n)||localWalk&&nearPit(tile))&&pitChanged()
    if(changed||(tile!==n&&!localWalk)||cam.radius+50>span/2||course!==circuit||palette!==paint||grid!==startGrid){
      course=circuit;dry=circuit==='laguna';palette=paint;grid=startGrid
      build(n,density)
      tile=n
    }
    const mobile=typeof touch!=='undefined'&&touch&&state!=='grid'
    const scan=mobile||compact||!!cam.hill
    if(canvas.hidden!==scan)canvas.hidden=scan
    if(scan){software(cam,ctx,compact,mobile);return}
    const x=(center.x-cam.p.x-span/2)*cam.k,y=(center.y-cam.p.y-span/2)*cam.k
    canvas.style.transform='translate('+cam.x+'px,'+cam.y+'px) perspective('+cam.f+'px) rotateX('+cam.pitch+'rad) rotate('+cam.rot+'rad) translate('+x+'px,'+y+'px) scale('+cam.k/ppm+')'
  }
  return {move,islandVillage,stageControls,invalidate(){tile=undefined}}
})()
