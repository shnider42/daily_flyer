'use strict'

// The gear travels independently of its former owner. Each piece is
// reconstructed from the simulation pose, including its first bounce.
const LooseGear=(()=>{
  const {PI,cos,sin,abs,min,max}=Math
  const ink='#060d17',carbon='#1b2635',white='#f2f7ff',chrome='#c8e1e8',copper='#ffb933'
  // Half-width, half-length, half-height, in metres. Local Y runs along
  // the instrument neck or handle. Roll is about this long axis.
  const size={
    guitar:[.28,.72,.054],kick:[.35,.35,.21],tom:[.255,.255,.15],
    cymbal:[.32,.32,.041],stick:[.039,.33,.039],flag:[.5,.62,.04],
    kit:[.4,.29,.21],wheel:[.38,.38,.14],camera:[.25,.49,.18],
    stool:[.415,.415,.33],cooler:[.435,.36,.3],bottle:[.155,.47,.155]
  }
  function line(g,color,width,...points){
    g.beginPath();g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  function dot(g,color,r,p){
    g.beginPath();g.arc(...p,r,0,2*PI);g.fillStyle=color;g.fill()
  }
  function panel(g,color,...points){
    g.beginPath();g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.closePath();g.fillStyle=color;g.fill()
    g.lineWidth=.033;g.strokeStyle=ink;g.stroke()
  }

  // Use the road basis for the shadow and a second, raised perspective
  // division for the solid. This keeps objects on banked turns attached
  // to their contact patches as the camera turns or the driver tumbles.
  function pose(cam,p,q,item,type){
    const [w,l,h]=size[type]
    const a=p.a+PI/2+item.yaw+cam.rot,co=cos(a),si=sin(a)
    const ca=cos(item.roll),sa=sin(item.roll)
    const scale=min(1.36,max(1,24/q.k))
    const z=item.z+scale*(abs(w*sa)+abs(h*ca))
    function project(dx,row,rise){
      row+=(cam.bank||0)*dx
      const d=(row*cam.sr+rise*cam.cr)/cam.f
      const f=1/max(.35,1-d*q.k)
      return [(dx+d*(q.x-cam.x))*f,(row*cam.cr-rise*cam.sr+d*(q.y-cam.y))*f]
    }
    const lift=(x,y,h=0)=>{
      const side=scale*(x*ca+h*sa)
      return project(side*co+y*si*scale,side*si-y*co*scale,z+scale*(h*ca-x*sa))
    }
    const o=lift(0,0),v=lift(1,0),u=lift(0,1),up=lift(0,0,1)
    // Which end of the cylinder or box points toward us?
    const toward=(a,b)=>(a[1]-o[1])*(b[0]-o[0])-(a[0]-o[0])*(b[1]-o[1])
    const face=toward(v,u)<0?-1:1
    const at=(x,y,r=0)=>lift(x,y,r*face)
    function disc(g,paint,r,level){
      const c=at(0,0,level),a=at(r,0,level),b=at(0,r,level)
      g.save();g.transform(a[0]-c[0],a[1]-c[1],b[0]-c[0],b[1]-c[1],...c)
      dot(g,paint,1,[0,0]);g.restore()
    }
    function shadow(g){
      const width=(w*abs(ca)+h*abs(sa))*scale
      const a=project(width*co,width*si,0),b=project(l*scale*si,-l*scale*co,0)
      g.save()
      g.transform(...a,...b,.04,.044)
      const shade=item.z>.18?'#08112442':'#050810a8'
      if(type==='flag'){
        g.fillStyle=shade;g.fillRect(-.9,.04,1.8,.9)
        g.fillRect(-.9,-1,.11,1.08)
      }else if(type==='guitar'){
        g.save();g.scale(1,.48);dot(g,shade,.94,[0,-1.1]);g.restore()
        line(g,shade,.22,[0,-.36],[0,.98])
      }else dot(g,shade,1,[0,0])
      g.restore()
    }
    return {at,face,disc,shadow,w,l,h,side:toward(u,up),end:toward(up,v)}
  }

  function guitar(g,{at,face,h}){
    // Same red cutaways, brass headstock and chrome pickups as the
    // driver's strapped guitar. A torn strap stays with the instrument.
    const p=(u,v=0,z=h)=>at(v,u-.37,z)
    const outline=[[-.17,-.215],[-.29,.027],[-.22,.246],[-.057,.211],[.09,.127],[.29,.272],
      [.239,.095],[.15,.032],[.276,-.181],[.056,-.115],[-.027,-.245]]
    const body=z=>outline.map(([u,v])=>p(u,v,z))
    line(g,ink,.067,p(.11,.19),p(-.05,.4),p(-.29,.25))
    line(g,copper,.03,p(.11,.19),p(-.05,.4),p(-.29,.25))
    panel(g,'#7e241b',...body(-h))
    panel(g,face>0?'#fa5331':'#bb3023',...body(h))
    line(g,'#ffbf52',.049,p(-.22,.172),p(-.073,.154),p(.061,.068))
    line(g,ink,.155,p(.06),p(.906))
    line(g,'#79372f',.107,p(.06),p(.906))
    line(g,ink,.167,p(.877),p(1.065,.081))
    line(g,copper,.1,p(.877),p(1.065,.081))
    for(let i=0;i<3;i++)dot(g,white,.034,p(.902+i*.07,.104+i*.028))
    if(face>0){
      for(let i=0;i<8;i++)line(g,chrome,.016,p(.2+i*.076,-.05),p(.2+i*.076,.05))
      line(g,white,.079,p(.108,.084),p(.108,-.083))
      line(g,ink,.061,p(-.124,.085),p(-.124,-.08))
      for(const v of [-.022,.022])line(g,chrome,.017,p(-.124,v),p(.855,v))
    }else line(g,carbon,.15,p(-.12,.095),p(-.12,-.08))
  }

  // Span the far and near hoops with facets, then cap the shell. The
  // rolled rim stays visible when a drumhead is exactly edge-on.
  function round(g,m,r,lo,hi,paint){
    const {at,disc}=m
    disc(g,ink,r,lo)
    let prev
    for(let j=0;j<=12;j++){
      const x=cos(j*PI/6)*r,y=sin(j*PI/6)*r
      const a=at(x,y,lo),b=at(x,y,hi)
      if(prev){
        g.beginPath();g.moveTo(...prev[0]);g.lineTo(...a);g.lineTo(...b);g.lineTo(...prev[1])
        g.fillStyle=paint;g.fill()
        line(g,ink,.032,prev[0],a)
        if(j%2===0)line(g,chrome,.031,a,b)
      }
      prev=[a,b]
    }
    disc(g,ink,r,hi)
  }

  function percussion(g,m,type){
    const {at,disc,w,h}=m
    if(type==='stick'){
      const tail=at(0,-.32),tip=at(0,.32)
      line(g,ink,.086,tail,tip);line(g,'#ffe39c',.046,tail,tip)
      dot(g,'#fff8cd',.046,tip)
    }else if(type==='cymbal'){
      line(g,'#593411',.067,at(0,-w),at(0,w))
      disc(g,ink,w,0);disc(g,copper,w-.024,.01)
      disc(g,'#ffe699',.225,.018);disc(g,'#ea9422',.186,.025)
      disc(g,'#fff195',.115,.04);dot(g,ink,.041,at(0,0,.05))
    }else{
      round(g,m,w,-h,h,'#ca2825')
      disc(g,chrome,w-.025,h)
      disc(g,'#526475',w-.055,h)
      disc(g,type==='kick'?'#eff6fa':'#ffc15a',w-.073,h)
      if(type==='kick')dot(g,carbon,.05,at(.098,-.084,h))
      else line(g,'#fff5ce',.033,at(-.096,.051,h),at(.066,.119,h))
    }
  }

  function pennant(g,{at}){
    const pin=at(-.42,.57),base=at(-.42,-.61)
    line(g,ink,.104,base,pin);line(g,chrome,.055,base,pin)
    for(let i=0;i<6;i++){
      const x=-.42+i*.15,y=.56+.051*sin(i*2),u=x+.153,v=.56+.051*sin((i+1)*2)
      const a=at(x,y),b=at(u,v),d=at(x,y-.54),e=at(u,v-.54)
      g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(...e);g.lineTo(...d)
      g.fillStyle=v<y?'#ffe83e':'#ffbd0a';g.fill()
      line(g,'#452705',.042,d,e);line(g,'#fff7be',.036,a,b)
    }
  }

  function box(g,{w,l,h,at,face,side,end},cooler){
    const a=(x,y,z)=>at(x*w,y*l,z*h)
    for(const s of [-1,1]){
      if(side*s>0)panel(g,cooler?'#0c4a91':'#912315',a(s,-1,-1),a(s,1,-1),a(s,1,1),a(s,-1,1))
      if(end*s>0){
        panel(g,cooler?'#1976c2':'#ce3021',a(-1,s,-1),a(1,s,-1),a(1,s,1),a(-1,s,1))
        line(g,white,.074,a(-.16,s,.23),a(.16,s,.23))
      }
    }
    panel(g,cooler?face>0?white:'#254b76':'#ce3021',a(-1,-1,1),a(1,-1,1),a(1,1,1),a(-1,1,1))
    if(face>0){
      line(g,cooler?'#98adbc':'#ff7043',.104,a(-.82,.67,1),a(.82,.67,1))
      line(g,ink,.093,a(-.35,0,1),a(-.35,0,1.3),a(.35,0,1.3),a(.35,0,1))
      line(g,chrome,.039,a(-.29,0,1.3),a(.29,0,1.3))
      if(!cooler)for(const s of [-1,1])line(g,white,.08,a(.71*s,-.6,1),a(.71*s,.25,1))
    }
  }

  function wheeled(g,m,type){
    const {at,face,disc,w,h}=m
    if(type==='wheel'){
      round(g,m,w,-h,h,carbon)
      disc(g,carbon,.33,h);disc(g,chrome,.213,h);disc(g,'#2b3748',.173,h)
      for(let j=0;j<5;j++)line(g,'#97a4b6',.049,at(0,0,h),at(.17*sin(j*.4*PI),.17*cos(j*.4*PI),h))
      for(const s of [-1,1])line(g,'#ffd84a',.041,at(-.12,.26*s,h),at(0,.28*s,h),at(.12,.26*s,h))
      dot(g,ink,.076,at(0,0,h));dot(g,white,.038,at(0,0,h))
      return
    }
    function casters(){
      for(const i of [-1,1])for(const j of [-1,1]){
        const from=at(0,0,-.15*face),to=at(.34*i,.26*j,-.24*face)
        line(g,ink,.119,from,to);line(g,chrome,.053,from,to)
        dot(g,ink,.112,to);dot(g,'#b8c7d5',.065,to);dot(g,carbon,.032,to)
      }
    }
    if(face>0)casters()
    if(type==='cooler')box(g,m,true)
    else{
      const a=at(0,0,-.21*face),b=at(0,0,.21*face)
      if(face>0){line(g,ink,.215,a,b);line(g,chrome,.125,a,b)}
      const top=face>0?.31:-.16
      round(g,m,w,top-.15,top,'#ac2029')
      disc(g,'#ff5033',.374,top);disc(g,'#db2229',.323,top)
      if(face<0){line(g,ink,.215,a,b);line(g,chrome,.125,a,b)}
    }
    if(face<0)casters()
  }

  function optics(g,{at,face}){
    const body=at(0,-.329),end=at(0,.389)
    line(g,ink,.055,at(-.19,-.33),at(-.31,-.023),at(-.245,.22),at(0,.02))
    line(g,ink,.314,body,end);line(g,'#e9e4d6',.256,body,end)
    g.lineCap='butt'
    line(g,carbon,.264,at(0,-.006),at(0,.081))
    line(g,ink,.321,at(0,.271),at(0,.455))
    line(g,'#52a6b9',.227,end,at(0,.475))
    g.lineCap='round'
    line(g,ink,.305,at(-.15,-.329),at(.15,-.329))
    line(g,carbon,.164,body,at(0,-.27,.203*face))
    if(face>0)dot(g,white,.083,at(0,-.27,.203))
    dot(g,'#f95530',.037,at(.15,-.32,.133))
    dot(g,'#d7fcff',.048,at(-.04,.434,.089))
  }
  function bottle(g,{at}){
    const base=at(0,-.32),neck=at(0,.229)
    line(g,ink,.312,base,neck)
    line(g,'#e42924',.246,base,neck)
    line(g,'#ff9a70',.047,at(-.062,-.31,.1),at(-.062,.17,.1))
    line(g,white,.171,at(0,-.09,.118),at(0,.015,.118))
    line(g,ink,.093,neck,at(0,.38),at(.214,.42))
    line(g,ink,.067,at(0,.351),at(-.23,.28),at(-.307,.085),at(-.23,-.168))
    line(g,ink,.123,at(-.23,-.168),at(-.254,-.302))
    dot(g,copper,.05,at(0,.306,.086))
  }

  function draw(g,c,cam){
    const gear=c.walk?.gear
    if(!gear?.length)return
    const pieces=[]
    for(const item of gear){
      const type=item.type==='kit'&&c.stock?'wheel':item.type
      if(!Object.hasOwn(size,type))continue
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,item.s))continue
      const p=point(item.s,item.t),q=ground(cam,p)
      if(!q||q.k<1)continue
      const margin=q.k*(item.z+2)
      if(q.x< -margin||q.x>W+margin||q.y< -margin||q.y>H+margin)continue
      const m=pose(cam,p,q,item,type)
      pieces.push({q,m,type,depth:q.z-item.z*cam.k*cam.cr/cam.f})
    }
    if(!pieces.length)return
    g.save()
    g.lineCap=g.lineJoin='round'
    const place=q=>g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
    for(const {m,q} of pieces){place(q);m.shadow(g)}
    pieces.sort((a,b)=>b.depth-a.depth)
    for(const {m,type,q} of pieces){
      place(q)
      switch(type){
        case 'guitar': guitar(g,m);break
        case 'kick':case 'tom':case 'stick':case 'cymbal': percussion(g,m,type);break
        case 'flag': pennant(g,m);break
        case 'kit': box(g,m,false);break
        case 'wheel':case 'stool':case 'cooler': wheeled(g,m,type);break
        case 'camera': optics(g,m);break
        case 'bottle': bottle(g,m);break
      }
    }
    g.restore()
  }
  return {draw}
})()
