'use strict'

// A separate airfield with its own world coordinates. s runs along the
// runway, t across it and z up, all in metres. No road wrapping here.
const StuntPark=(()=>{
  const {PI,abs,cos,sin,min,max,hypot}=Math
  const tau=PI*2,ink='#132139',gold='#ffb23f',ice='#55edff',white='#fdfeee'
  const palette=['#394252','#363e4e','#384150','#353e4e']
  const limit=(n,a,b)=>min(b,max(a,n))
  function rng(seed){
    return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  }

  // Tile the skyline around the airfield. Every landmark keeps its compass
  // bearing, including as the heading crosses the end of the canvas.
  let backdrop
  function skyline(){
    const c=document.createElement('canvas'),g=c.getContext('2d')
    const w=6144,h=630,r=rng(3042)
    const density=typeof touch!=='undefined'&&touch?.5:1
    c.width=w*density;c.height=h*density
    g.setTransform(density,0,0,density,0,0)
    const wash=g.createLinearGradient(0,0,0,h)
    for(const [u,color] of [[0,'#142e69'],[.36,'#4464a5'],[.66,'#bc82a5'],[.82,'#fa9b83'],[1,'#ffe096']])
      wash.addColorStop(u,color)
    g.fillStyle=wash;g.fillRect(0,0,w,h)
    const sun=604,cy=h-106
    const glow=g.createRadialGradient(sun,cy,56,sun,cy,400)
    glow.addColorStop(0,'#ffec96aa');glow.addColorStop(1,'#ff885000')
    g.fillStyle=glow;g.fillRect(0,0,1024,h)
    g.fillStyle='#fff4bc';g.beginPath();g.arc(sun,cy,60,0,tau);g.fill()
    for(let i=0;i<110;i++){
      const x=w*r(),y=65+r()*450,len=45+220*r()
      g.fillStyle=i%2?'#ffe7c445':'#5b457f33'
      g.beginPath();g.moveTo(x,y);g.lineTo(x+len*.6,y-4-r()*10)
      g.lineTo(x+len,y);g.lineTo(x+len*.4,y+4);g.fill()
    }
    for(const [j,color] of ['#ac7197','#775680','#504870'].entries()){
      g.beginPath();g.moveTo(0,h)
      for(let i=0;i<=384;i++){
        const a=i*tau/384
        const peaks=48+27*sin(6*a+j*.5)+20*cos(8*a-j*.1)+8*sin(33*a)
        g.lineTo(w*i/384,h-26-(1-j*.28)*peaks-(i%384?r()*16:0))
      }
      g.lineTo(w,h);g.fillStyle=color;g.fill()
    }
    for(let x=0;x<w;){
      const bw=7+Math.floor(27*r())
      const roof=h-14-Math.floor((.08+Math.pow(.5+.5*cos(5*tau*x/w),3))*r()*123)
      g.fillStyle='#313862';g.fillRect(x,roof,bw,h-roof)
      g.fillStyle='#524a72';g.fillRect(x,roof,bw*.23,h-roof)
      if(roof<h-93){
        g.fillStyle='#313862';g.fillRect(x+bw*.27,roof-11,bw*.46,11)
        g.fillRect(x+bw*.5,roof-29,2,29)
        g.fillStyle='#ff6e71';g.fillRect(x+bw*.5,roof-30,2,3)
      }
      for(let i=x+3;i<x+bw-2;i+=5)for(let j=roof+4;j<h;j+=7)if(r()<.35){
        g.fillStyle=r()<.52?'#f4bc9599':'#a3e4ff88';g.fillRect(i,j,2,3)
      }
      x+=bw+Math.floor(r()*7)
    }
    return c
  }
  function sky(g,cam){
    g.fillStyle='#292e44';g.fillRect(0,0,W,H)
    if(!cam.sr)return
    const art=backdrop??=skyline()
    const horizon=cam.y-cam.f*cam.cr/cam.sr
    const span=tau*cam.f,hh=art.height*span/art.width
    const phase=cam.heading*cam.f+.19*cam.f-cam.x
    const start=-((phase%span+span)%span)
    g.fillStyle='#142e69';g.fillRect(0,0,W,max(0,horizon-hh+1))
    for(let x=start;x<W;x+=span)g.drawImage(art,x,horizon-hh,span+.5,hh)
    // Narrow reflections on the water beyond the perimeter wall.
    const shine=g.createLinearGradient(0,horizon,0,horizon+H*.17)
    shine.addColorStop(0,'#74527e');shine.addColorStop(.35,'#3b446c')
    shine.addColorStop(1,'#292e44')
    g.fillStyle=shine;g.fillRect(0,horizon,W,H*.17)
    for(let j=0;j<32;j++){
      const x=((j*.618+start/span+1)%1)*W
      g.fillStyle=j%3?'#d5d2ec26':'#ffc89959'
      g.fillRect(x,horizon+H*.0035*(j%11),W*(.003+.005*(j%4)),1)
    }
  }
  function camera(k,cars,mode,magnification){
    const heading=chaseHeading(k.yaw,k),portrait=H>W
    const tilted=mode?mode!=='flat':angled
    const f=tilted?min(H*.87,max(H*.6,W*.86)):H*2.2
    const cr=tilted?(portrait?.48:.408):1,sr=Math.sqrt(1-cr*cr)
    let height=k.z
    if(k.pilot)height=max(height,k.pilot.z)
    for(const c of cars){
      const b=c.midway?.ball
      if(b?.park)height=max(height,(b.z-5)*limit(2-hypot(k.s-b.s,k.t-b.t)/16,0,1))
    }
    const speed=limit(k.v/58,0,1)
    const wide=mode==='angled'
    const distance=tilted?max(wide?14:12,f*(wide?18:13)/W)+speed*5:max(f*42/H,f*25/W)+42*speed
    const depth=distance/magnification+(tilted?.81:1)*height
    let y=H*(tilted?portrait?.66:.715:.64)
    if(mode)y=portrait?min(H*.6,max(H*.43,tracksideSpace().bottom-1.35*f/depth-10)):H*.66
    return {heading,co:cos(heading),si:sin(heading),s:k.s,t:k.t,
      alt:tilted?height*.72:0,depth,f,cr,sr,x:W*.5,y}
  }

  // Project every surface in camera space and clip polygons at the near
  // plane. It is possible to fly through a hoop in either direction.
  function lens(g,c){
    const near=1.2,f=c.f
    function point(s,t,z=0){
      const a=s-c.s,b=t-c.t,d=a*c.co+b*c.si,u=(b*c.co-a*c.si)*f
      const v=(-d*c.cr+(c.alt-z)*c.sr)*f
      const depth=c.depth+d*c.sr+(c.alt-z)*c.cr
      return {u,v,depth,x:c.x+u/depth,y:c.y+v/depth,k:f/depth}
    }
    function cross(a,b){
      const m=(near-a.depth)/(b.depth-a.depth)
      g.lineTo(c.x+(a.u+(b.u-a.u)*m)/near,c.y+(a.v+(b.v-a.v)*m)/near)
    }
    function path(color,points){
      let last=points[points.length-1]
      g.beginPath()
      for(const p of points){
        if((p.depth<near)!==(last.depth<near))cross(last,p)
        if(p.depth>=near)g.lineTo(p.x,p.y)
        last=p
      }
      g.closePath()
      g.fillStyle=color;g.fill()
    }
    function shape(color,...points){path(color,points)}
    function ornament(p,r){
      return p.depth>=near&&p.x>-r&&p.x<W+r&&p.y>-r&&p.y<H+r
    }
    function light(p,r,color){
      if(!ornament(p,5*r))return
      g.fillStyle=color+'33';g.beginPath();g.arc(p.x,p.y,3*r,0,tau);g.fill()
      g.fillStyle=color;g.beginPath();g.arc(p.x,p.y,r,0,tau);g.fill()
    }
    return {point,shape,path,ornament,light}
  }

  // Static geometry stays in metres. Centre and radius cull a complete
  // patch before its individual striping and light housings get projected.
  let deck
  function airfield(){
    const groups=[]
    let group
    const area=(s,t,r)=>{group={s,t,r,paint:[],lamps:[]};groups.push(group)}
    const mark=(color,...points)=>group.paint.push([color,points])
    function box(color,s,t,l,w){
      mark(color,[s,t],[s+l,t],[s+l,t+w],[s,t+w])
    }
    const random=rng(716)
    area(0,0,300);box('#333945',-240,-165,480,330)
    for(let s=-240;s<240;s+=60)for(let t=-165;t<165;t+=55){
      area(s+30,t+27.5,42)
      const tile=palette[Math.floor(random()*palette.length)]
      box(tile,s,t,60,55)
      for(let a=0;a<60;a+=15)box('#1f2a3c7f',s+a,t,.081,55)
      for(let a=0;a<55;a+=13.75)box('#1f2a3c7f',s,t+a,60,.08)
      box('#6e819460',s+1,t+1,.15,4);box('#6e819460',s+1,t+1,4,.15)
      box('#6e819460',s+1,t+52,.15,2);box('#6e819460',s+1,t+53.85,2,.15)
    }
    // Two crossing taxiways and a darker, rubbered-in central runway.
    area(0,0,170)
    box('#272f3daa',-15,-165,30,330)
    for(const d of [-1,1])box('#efad5788',d*14,-165,.27,330)
    for(let t=-160;t<163;t+=12)box('#e5e5dc90',-.16,t,.32,5)
    for(let s=-240;s<240;s+=40){
      area(s+20,0,32)
      box('#282f3ccf',s,-17,40,34)
      for(const d of [-1,1]){
        box('#8894a3',s,d*16,40,.22)
        box('#50566a',s,d*13.5,40,.11)
        box('#646473',s,d*6.6,40,.09)
        box('#f5cb7290',s,d*8.6,40,.21)
        for(let i=0;i<40;i+=8){
          box('#8393a2',s+i,d*15.5,.33,.45)
          group.lamps.push([s+i,d*15.71,.12,ice])
        }
        for(let j=0;j<8;j++){
          const o=15*random()
          box('#070d1a25',s+o,d*(1+5*random()),8+14*random(),.18)
        }
      }
      for(let i=0;i<40;i+=10)box('#bcc5ca',s+i,-.18,4.5,.36)
    }
    // Four painted starting bays. Keep the lane and the first jump clear
    // and let returning pilots locate their spawn point from the air.
    area(-190,0,17)
    for(let t=-6;t<=6;t+=4){
      for(const d of [-1,1]){
        box('#d2dde6',-192.4,t+1.24*d,2,.11)
        box('#d2dde6',-189.5,t+1.24*d,1.9,.11)
        box('#d2dde6',-187.6,t+1.24*d,.14,-.72*d)
        box('#d2dde6',-192.4,t+1.24*d,.14,-.72*d)
      }
      box('#ffbc49',-186.1,t-1.1,.33,2.2)
      for(let i=0;i<4;i++)box('#d4deea66',-185+i*.95,t-.18,.45,.36)
    }
    for(const d of [-1,1]){
      for(let i=0;i<4;i++){
        const s=-181+2.9*i,t=d*11
        mark('#f3f1df99',[s,t],[s+1.6,t],[s+3,t+d*3.5],[s+1.4,t+d*3.5])
      }
    }
    // Rubbery crescents from the last round of donuts.
    for(const [s,t,r] of [[-110,-53,13],[-69,49,9],[51,56,18],[109,-26,13],[164,96,14],[-182,112,9],[-38,-91,22]]){
      area(s,t,r+5)
      for(let i=0;i<2;i++){
        const start=random()*tau,spin=random()*.12
        for(const d of [-1,1]){
          const edge=(j,u)=>{
            const a=start+.18*j,rad=r+.71*d+.23*u-spin*j
            return [s+cos(a)*rad,t+sin(a)*rad]
          }
          const points=[]
          for(let j=0;j<=27;j++)points.push(edge(j,0))
          for(let j=27;j>=0;j--)points.push(edge(j,1))
          mark('#0e172555',...points)
        }
      }
    }
    // Thresholds and striped approaches at each end.
    for(const d of [-1,1]){
      area(d*210,0,34)
      for(let j=-6;j<7;j++)if(j!==0)box('#eff1dcbd',d*208,j*2.15-.7,d*12,1.4)
    }
    // Low perimeter crash walls, beacons and regular light towers.
    function wall(s,t,ds,dt,n){
      const len=hypot(ds,dt),u=ds/len,v=dt/len
      for(let i=0;i<n;i++){
        const p=(j,h,offset=0)=>[s+ds*i+u*j-v*offset,t+dt*i+v*j+u*offset,h]
        const color=i%3===0?'#ed6637':'#a7bbc4'
        area(...p(len/2,0).slice(0,2),23)
        mark('#182235',p(0,0),p(len,0),p(len,2.4),p(0,2.4))
        mark(color,p(0,.3),p(len-.25,.3),p(len-.25,1.3),p(0,1.3))
        mark('#66778b',p(0,1.68),p(len,1.68),p(len,1.81),p(0,1.81))
        mark('#fc915c',p(0,2.24),p(len,2.24),p(len,2.42),p(0,2.42))
        mark('#da865e',p(0,0,1.8),p(len,0,1.8),p(len,0,2.17),p(0,0,2.17))
        if(i%4===2){
          mark('#101a32',p(6.6,2),p(7.4,2),p(7.3,15),p(6.7,15))
          mark('#7590a4',p(6.6,2),p(6.79,2),p(6.86,15),p(6.7,15))
          mark('#17253d',p(3,14),p(11,14),p(11,16.5),p(3,16.5))
          for(let j=0;j<5;j++){
            const a=3.25+1.52*j
            mark(white,p(a,14.3),p(a+1.28,14.3),p(a+1.28,16.2),p(a,16.2))
            group.lamps.push([...p(a+.64,15.3),'#fff4c9'])
          }
        }
        group.lamps.push([...p(0,2.5),'#ff8153'])
      }
    }
    wall(-240,-165,15,0,32);wall(240,165,-15,0,32)
    wall(240,-165,0,15,22);wall(-240,165,0,-15,22)
    return groups
  }

  function runway(g,c,lens){
    const {point,light,path}=lens
    for(const group of deck??=airfield()){
      const {s,t,r}=group,a=s-c.s,b=t-c.t
      const side=b*c.co-a*c.si,forward=a*c.co+b*c.si
      const far=(c.depth+(forward+r)*c.sr+c.alt*c.cr)/c.f
      if(far<0||abs(side)>r+W*.5*far||-forward*c.cr>r+H*far||forward*c.cr>r+H*far)continue
      for(const [color,ps] of group.paint){
        const pts=[]
        for(const p of ps)pts.push(point(p[0],p[1],p[2]))
        path(color,pts)
      }
      for(const [x,y,z,color] of group.lamps){
        const p=point(x,y,z)
        light(p,limit(p.k*.17,.55,3.5),color)
      }
    }
    const center=point(0,0)
    if(centreVisible(center,21)){
      // A painted roundel at the intersection gives the open tarmac a
      // permanent north reference, even during an inverted trick.
      const edge=(r,i)=>point(r*cos(i*tau/60),r*sin(i*tau/60))
      const circle=(r,color)=>path(color,Array.from({length:60},(_,i)=>edge(r,i)))
      circle(18,'#718496');circle(17.7,'#202e41')
      circle(16.4,'#465869');circle(16.2,'#25384c')
      for(let i=0;i<60;i++)path(i%5?'#82959f':gold,[edge(17.6,i),edge(i%5?17:16.35,i),edge(17.6,i+.4)])
      const p=(x,y)=>point(y,x)
      path('#ffb253',[p(-12,-3),p(11,6),p(-3,-8),p(-2,-3)])
      path('#ffeecc',[p(-5,6),p(12,6),p(-11,1),p(-1,4)])
    }
  }
  function centreVisible(p,r){
    const crop=abs(p.k)*r*2
    return p.depth> -r&&p.x>=-crop&&p.x<=W+crop&&p.y>=-crop&&p.y<=H+crop
  }

  // Recessed lights stay on the deck under the cars and their shadows.
  // A second luminous rim distinguishes a full tank from a quarter.
  const rim=Array.from({length:8},(_,i)=>[cos(i*tau/8),sin(i*tau/8)])
  function pickups({point,path,light},mask,time){
    for(let i=0;i<Freeride.pads.length;i++){
      const {s,t,r,charge}=Freeride.pads[i],p=point(s,t)
      if(!centreVisible(p,r*1.3))continue
      const plate=(size,color)=>path(color,rim.map(([x,y])=>point(s+x*r*size,t+y*r*size)))
      const dark=mask&(1<<i)
      plate(1,dark?'#716452':'#ffae32')
      plate(.84,'#1b2434')
      if(dark)continue
      if(charge===1){plate(.69,'#fff1a0');plate(.56,'#472b1e')}
      plate(.43,'#ff8417')
      light(p,limit(p.k*r*(.22+.04*sin(time*5+i)),1,44),'#fff4ae')
    }
  }

  function jump(lens,ramp,active,time){
    const {point,shape,light}=lens
    const {s,t,yaw,width,length,h}=ramp,w=width/2,l=length/2
    const co=cos(yaw),si=sin(yaw),tint=active?gold:ice
    const p=(u,v,z=(v+l)/length*h)=>point(s+co*v-si*u,t+si*v+co*u,z)
    // The launch line and arrows are on the same sloped surface the
    // wheels ride up. Approach marks lie on the level apron in front.
    shape('#08132488',p(-w,-l),p(w,-l),p(w+2.2,l+2,0),p(-w,l+2,0))
    if(active){
      for(let i=0;i<3;i++){
        const tip=-l-6-i*8
        const hue=2-Math.floor(time*4)%3===i?'#ffcf77b0':'#ffb23f66'
        shape(hue,p(-3.5,tip-2,0),p(0,tip,0),p(3.5,tip-2,0),p(3.5,tip-2.9,0),p(0,tip-.9,0),p(-3.5,tip-2.9,0))
      }
    }
    for(const d of [-1,1]){
      shape('#142539',p(w*d,-l),p(w*d,l),p(w*d,l,0))
      shape('#456682',p(w*d,-l),p(w*d,l),p(w*d,l,h-.6))
      for(let i=1;i<5;i++){
        const y=-l+length*i/5
        shape('#496376',p(w*d,y),p(w*d,y,0),p(w*d,y+.5,0),p(w*d,y+.5))
      }
    }
    shape(ink,p(-w,l),p(w,l),p(w,l,0),p(-w,l,0))
    shape(tint,p(-w,l),p(w,l),p(w,l,h-.45),p(-w,l,h-.45))
    for(let i=0;i<12;i++){
      const x=width*i/12-w
      shape('#bd5335',p(x,l,.45),p(x+width/27,l,.45),p(x+1+width/27,l,h-.8),p(x+1,l,h-.8))
    }
    shape('#142032',p(-w,-l),p(w,-l),p(w,l),p(-w,l))
    for(let i=0;i<8;i++){
      const v=-l+i*length/8
      shape(i%2?'#273d53':'#23374c',p(-w+1.3,v),p(w-1.3,v),p(w-1.3,v+length/8-.1),p(-w+1.3,v+length/8-.1))
    }
    for(const d of [-1,1]){
      const x=w*d
      shape(tint,p(x,-l),p(x,l),p(x-1.1*d,l),p(x-1.1*d,-l))
      shape('#eefaf2',p(x,-l),p(x,l),p(x-.26*d,l),p(x-.26*d,-l))
      for(let i=0;i<8;i++){
        const v=-l+i*length/8,y=x-d*1.1
        shape('#152437',p(x,v),p(x,v+.74),p(y,v+.42),p(y,v-.32))
      }
      for(let j=0;j<6;j++){
        const x=d*(w-1.2),v=-l-3-j*5
        shape(active?'#f4b13b':'#818f9b',p(x,v,0),p(x-d*1.5,v-.6,0),p(x-d*1.5,v-2,0),p(x,v-1.4,0))
      }
    }
    for(let i=0;i<3;i++){
      const tip=-l+length*(.31+i*.29),span=w*.55
      const color=Math.floor(time*5)%3===i?white:tint
      shape(color,p(-span,tip-3),p(0,tip),p(span,tip-3),p(span,tip-4.4),p(0,tip-1.4),p(-span,tip-4.4))
    }
    for(const d of [-1,1]){
      const end=p(d*(w-.65),l)
      light(end,limit(end.k*.33,1,6),white)
    }
  }
  function hoop(g,lens,ring,number,active,time){
    const {s,t,z,yaw,r}=ring,co=cos(yaw),si=sin(yaw)
    const {point,shape,ornament,light}=lens
    const center=point(s,t,z),color=active?gold:ice
    if(center.depth<.9||!centreVisible(center,r+2))return
    const n=center.k*r<32?24:48
    const section=(i,radius,d=0)=>{
      const a=tau*i/n,x=sin(a)*radius
      return point(s-si*x+co*d,t+co*x+si*d,z+cos(a)*radius)
    }
    // A shallow sleeve makes a hoop readable from its narrow edge.
    const band=max(.44,min(1.35,1.9/center.k))
    for(let i=0;i<n;i++){
      const l=section(i,r),m=section(i+1,r)
      const u=section(i,r+band),v=section(i+1,r+band)
      const dark=i%(n/8)===0
      shape(dark?'#36506b':'#21647a',section(i,r+band*.5,-.47),section(i+1,r+band*.5,-.47),
        section(i+1,r+band*.5,.47),section(i,r+band*.5,.47))
      shape(dark?ink:color,l,m,v,u)
      if(!dark&&n>24)shape(active?'#ffed9e':'#d1ffff',l,m,section(i+1,r+band*.26),section(i,r+band*.26))
      if(dark)light(section(i+.5,r+band*.5),limit(center.k*.13,.8,4),white)
    }
    if(active){
      for(const d of [-1,1]){
        const q=(.25*d+.013*sin(5*time))*n
        shape('#ffd967',section(q,r-1.9),section(q-.038*n,r-.38),section(q+.038*n,r-.38))
      }
    }
    const p=section(0,r+band+.78)
    if(!ornament(p,30)||!active&&center.k<2.5)return
    const size=limit(p.k*1.3,active?13:8,20)
    g.save();g.translate(p.x,p.y)
    g.fillStyle=ink;g.strokeStyle=color;g.lineWidth=2
    g.beginPath();g.arc(0,0,size,0,tau);g.fill();g.stroke()
    g.fillStyle=active?white:ice;g.textAlign='center';g.textBaseline='middle'
    g.font='italic 900 '+Math.round(size*1.2)+'px Arial'
    g.fillText(String(number),-.5,1)
    g.restore()
  }

  // Use the ground plane derivative at the base of the hull. CarArt
  // projects each wheel, panel, pilot and piece from this same frame.
  function mount(g,cam,p,k){
    const turn=k.yaw-cam.heading,u=(p.x-cam.x)/cam.f,v=(p.y-cam.y)/cam.f
    const slope=cam.cr+v*cam.sr
    const z=cam.cr/slope
    g.setTransform(D*p.k,0,D*p.k*u*cam.sr,D*p.k*slope,D*p.x,D*p.y)
    g.rotate(turn)
    return {cam,center:{...p,z},rotation:turn}
  }
  function draw(g,k,cars,time,mode,magnification=1){
    const cam=camera(k,cars,mode,magnification)
    const l=lens(g,cam)
    const {point,ornament}=l
    g.save();g.setTransform(D,0,0,D,0,0)
    sky(g,cam)
    runway(g,cam,l)
    pickups(l,k.padMask,time)
    const order=[]
    for(const [i,r] of Kart.ramps.entries()){
      const d=point(r.s,r.t).depth
      const radius=hypot(r.width,r.length)*.5
      const side=(r.t-cam.t)*cam.co-(r.s-cam.s)*cam.si
      if(d+radius<1||abs(side)>radius+W*.5*(d+radius)/cam.f)continue
      order.push({depth:d+radius,draw:()=>jump(l,r,i===k.nextRing,time)})
    }
    for(const [i,r] of Kart.rings.entries())order.push({
      depth:point(r.s,r.t,r.z).depth,draw:()=>hoop(g,l,r,i+1,i===k.nextRing,time)
    })
    for(const owner of cars){
      const car=owner.kart,b=owner.midway?.ball
      if(car?.park){
        const p=point(car.s,car.t),h=point(car.s,car.t,car.z)
        const floor=Kart.floor(car.s,car.t),base=point(car.s,car.t,floor)
        if(ornament(base,base.k*4))order.push({depth:base.depth+.01,draw(){
          mount(g,cam,base,car)
          CarArt.cometShadow(g,{...car,z:max(0,car.z-floor)},time)
        }})
        if(ornament(h,h.k*(car.pilot||car.burst?32:6))){
          order.push({depth:h.depth,draw(){
            const view=mount(g,cam,p,car)
            CarArt.draw(g,car,time,view)
            CarArt.effects(g,car,time,view)
          }})
        }
      }
      if(b?.park){
        const p=point(b.s,b.t,Kart.floor(b.s,b.t)),h=point(b.s,b.t,b.z)
        if(ornament(p,p.k*3))order.push({depth:p.depth+.01,draw(){
          g.fillStyle='#071426af';g.beginPath();g.ellipse(p.x,p.y,p.k*.56,p.k*.56*cam.cr,0,0,tau);g.fill()
          if(b.rise<0&&b.z>1.55){
            const r=p.k*(.75+.15*(b.z-1.55))
            g.lineWidth=max(1,p.k*.085);g.strokeStyle=b.z<3.5?'#d8ff43':ice
            g.beginPath();g.ellipse(p.x,p.y,r,r*cam.cr,0,0,tau);g.stroke()
          }
        }})
        if(ornament(h,h.k))order.push({depth:h.depth,draw(){
          g.setTransform(D*h.k,0,0,D*h.k,D*h.x,D*h.y)
          g.globalAlpha=limit((7-b.age)*2,0,1)
          Midway.paintBall(g,b)
        }})
      }
    }
    order.sort((a,b)=>b.depth-a.depth)
    for(const item of order){g.save();item.draw();g.restore()}
    g.restore()
  }
  return {draw}
})()
