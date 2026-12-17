'use strict'

// One stadium coordinate system for the road, walls, turn markers, and teams.
// Increasing s runs counterclockwise. The camera follows the axle, not the
// outer edge of the oval, so a tight line turns through the view more quickly.
globalThis.CircusArena = (() => {
  const {PI,sin,cos,abs,min,max,floor,round,sqrt}=Math
  const {LENGTH,STRAIGHT,RADIUS,RESERVE_X,walkDistance,canMount}=CircusRace
  const half=LENGTH/2
  const mod=(v,l)=>v-l*floor(v/l)
  const gap=d=>d-LENGTH*round(d/LENGTH)
  const teamYaw=r=>-r.vx*.028+(mod(r.s,half)>STRAIGHT?.057:0)
  function track(s,x=0) {
    const u=mod(s,LENGTH), a=mod(u,half)
    const angle=max(0,a-STRAIGHT)/RADIUS+(u>=half?PI:0)
    const c=cos(angle),d=sin(angle)
    const z=a<STRAIGHT?(u<half?a:STRAIGHT-a):(u<half?STRAIGHT:0)
    return {x:(RADIUS+x)*c-RADIUS,z:z+(RADIUS+x)*d,c,d}
  }

  // Each prefabricated strip spans a constant stretch of physical wall,
  // independent of bends in the centre line.
  function wall(offset,count,slices,tex,height) {
    const radius=RADIUS+offset, perimeter=2*(STRAIGHT+PI*radius)
    const points=[]
    for(let i=0;i<count*slices;i++) {
      const u=perimeter*i/(count*slices), v=mod(u,perimeter/2)
      const p=track((u>=perimeter/2?half:0)+min(v,STRAIGHT)+max(0,v-STRAIGHT)*RADIUS/radius,offset)
      points.push(p)
    }
    points.push(points[0])
    // Downsample the crowded bleachers once to avoid shimmer in distant
    // arches and repeated steep reductions on the rendering path.
    const levels=[tex]
    for(let i=1;i<4;i++){
      const c=document.createElement('canvas')
      c.width=tex.width>>i;c.height=tex.height>>i
      c.getContext('2d').drawImage(levels[i-1],0,0,c.width,c.height)
      levels.push(c)
    }
    return {points,slices,levels,height}
  }
  function makeSky(){
    const sky=document.createElement('canvas')
    sky.width=2400;sky.height=350
    const g=sky.getContext('2d')
    let seed=82
    function rand(){seed=seed*16807%2147483647;return seed/2147483647}
    for(let i=0;i<80;i++){
      g.fillStyle=i%2?'#ffedb54a':'#fff6cc3b'
      const x=rand()*2400,y=rand()*270
      for(let j=0;j<6;j++){
        g.beginPath();g.ellipse(x+rand()*110,y+rand()*11,12+rand()*67,1+rand()*6,0,0,2*PI);g.fill()
      }
    }
    for(let n=0;n<3;n++){
      g.beginPath();g.moveTo(0,351)
      let noise=0
      for(let x=0;x<=2400;x+=4){
        noise=noise*.84+(rand()-.5)*9
        const a=x/2400*PI*2
        g.lineTo(x,258+n*34+32*sin(5*a+n)+18*sin(9*a+n)+10*sin(17*a-n)+noise*sin(a/2))
      }
      g.lineTo(2400,351);g.closePath()
      g.fillStyle=['#df805280','#c36748a6','#974331be'][n];g.fill()
    }
    return sky
  }
  function cypress(){
    const tile=document.createElement('canvas')
    tile.width=150;tile.height=480
    const g=tile.getContext('2d')
    g.fillStyle='#5b3326';g.fillRect(68,285,14,178)
    for(let i=0;i<142;i++){
      const v=(i+1)/143, y=404-363*v
      const width=(1-v**1.5)*(1.12-.47*Math.exp(-v*12))*56
      const x=75+sin(i*175)*width*.53
      const radius=width*(.57+.13*sin(i*23))+3
      oval(g,i%2?'#3c3025':'#504024',x,y,radius,radius*1.44,.18*sin(i*411))
      if(i%2)oval(g,i%3?'#796027':'#988033',x-radius*.61,y-radius*.55,radius*.53,radius*.87,-.35)
    }
    g.fillStyle='#a65831';g.fillRect(18,431,114,49)
    g.fillStyle='#ffd388';g.fillRect(12,430,126,12)
    g.fillStyle='#77351f';g.fillRect(19,450,112,6)
    return tile
  }
  function cloud(){
    const c=document.createElement('canvas');c.width=c.height=96
    const g=c.getContext('2d'),grad=g.createRadialGradient(48,48,2,48,48,48)
    grad.addColorStop(0,'#ffe3ae99');grad.addColorStop(.6,'#f9c38555');grad.addColorStop(1,'#ffce8800')
    g.fillStyle=grad;g.fillRect(0,0,96,96)
    return c
  }
  function path(g,fill,...points){
    g.beginPath()
    for(const p of points)g.lineTo(p.x,p.y)
    g.closePath();g.fillStyle=fill;g.fill()
  }
  function oval(g,fill,x,y,w,h,angle=0){
    g.beginPath();g.ellipse(x,y,w,h,angle,0,2*PI);g.fillStyle=fill;g.fill()
  }
  function stroke(g,color,width,a,b){
    g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y)
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  // Paint one gilt wreath for pickups and carriers. The red ties and
  // midnight-green centre keep it legible against the sunlit stands.
  function wreath(){
    const tile=document.createElement('canvas')
    tile.width=tile.height=192
    const g=tile.getContext('2d')
    g.translate(96,86)
    oval(g,'#431f19',0,0,79,79)
    oval(g,'#ffdb71',0,-1,76,76)
    oval(g,'#103938',0,0,71,71)
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      path(g,'#691e1c',{x:3,y:47},{x:22,y:52},{x:45,y:100},{x:24,y:91},{x:15,y:103})
      path(g,'#ec4c20',{x:5,y:50},{x:21,y:54},{x:37,y:95},{x:25,y:86},{x:18,y:96})
      g.strokeStyle='#ffbb38';g.lineWidth=4
      g.beginPath();g.arc(0,0,47,-1.36,1.65);g.stroke()
      for(let i=0;i<9;i++){
        g.save()
        g.rotate(1.43-i*.315)
        g.translate(47,0)
        for(const d of [-1,1]){
          g.save();g.rotate(d*(.64-i*.038))
          g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-10,-10,0,-22)
          g.quadraticCurveTo(11,-11,0,0)
          g.fillStyle=d>0?'#ffde72':'#e6a331';g.fill()
          stroke(g,'#fff4bd',1.8,{x:0,y:-3},{x:-1,y:-17})
          g.restore()
        }
        g.restore()
      }
      g.restore()
    }
    oval(g,'#93401a',0,51,12,12);oval(g,'#ffd14d',0,51,9,9)
    for(let i=0;i<8;i++){
      g.rotate(PI*.25)
      path(g,i%2?'#e9a424':'#ffe688',{x:-5,y:0},{x:0,y:i%2?17:26},{x:5,y:0})
    }
    oval(g,'#fff5c6',0,0,8,8)
    return tile
  }
  const budget={Low:420000,Auto:1150000,High:3750000}
  class Arena{
    constructor(canvas,options){
      this.canvas=canvas
      this.g=canvas.getContext('2d',{alpha:false})
      this.options=options
      this.zoom=1
      this.sky=makeSky()
      this.dust=cloud()
      this.tree=cypress()
      this.wreath=wreath()
      const tile=CircusStands.build()
      this.outer=wall(14,20,24,tile.outer,18)
      this.inner=wall(-14,28,16,tile.inner,1.7)
      // Seeded sand grains that move with the ground instead of
      // shuffling as the camera advances.
      let seed=5297
      const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
      this.sand=[]
      for(let i=0;i<1200;i++)this.sand.push({x:rand()*28-14,s:rand()*37,w:.018+rand()**3*.16,h:.025+rand()**4*.54})
      this.reset()
    }
    reset(){
      this.auto=this.auto||budget.Auto
      this.shards=[];this.clouds=[]
      this.prints=[];this.lastAxle=[]
      this.t=0;this.kick=0;this.spray=0;this.shock=0;this.yaw=0
      this.frames=0;this.sample=0
      this.resize()
    }
    resize(){
      const {canvas,options}=this
      const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
      const target=options.detail==='Auto'?this.auto:budget[options.detail]
      const scale=min(devicePixelRatio||1,sqrt(target/(w*h)))
      this.w=round(w*scale);this.h=round(h*scale)
      if(canvas.width!==this.w||canvas.height!==this.h){canvas.width=this.w;canvas.height=this.h}
      if(this.software){
        this.software.width=this.w
        this.software.height=this.h
      }
      this.frames=0;this.sample=0
    }
    cadence(seconds){
      if(this.options.detail!=='Auto'||seconds<=0)return
      this.frames++;this.sample+=min(seconds,.24)
      if(this.sample<1.45)return
      const ms=this.sample*1000/this.frames,prior=this.auto
      // Software-emulated acceleration can be much slower than the CPU
      // path for hundreds of small vector shapes. Only switch on persistent
      // severe stalls. Keep the on-screen canvas for sizing and presentation.
      if(ms>76&&!this.software){
        this.software=document.createElement('canvas')
        this.presenter=this.g
        this.g=this.software.getContext('2d',{alpha:false,willReadFrequently:true})
        this.software.width=this.w;this.software.height=this.h
      }
      this.auto=ms>23?max(420000,this.auto*(ms>35?.56:.74)):ms<17.6?min(budget.Auto,this.auto*1.09):prior
      this.frames=0;this.sample=0
      if(this.auto!==prior)this.resize()
    }
    event(e,state){
      if(['grab','steal','bank'].includes(e.type)){
        const base=track(e.s,e.x)
        for(let i=0;i<(e.type==='bank'?26:12)&&this.shards.length<250;i++){
          const a=i*2.4
          this.shards.push({
            x:base.x,z:base.z,height:1.42,dx:cos(a)*2,dz:sin(a)*2,dy:3+i%6,
            age:0,color:i%2?'#ffda42':'#fff5be',size:.16
          })
        }
        return
      }
      const big=e.type==='wreck', mine=e.id===state.player.id
      if(!big&&!['hit','wall','debris','trample'].includes(e.type))return
      if(mine){
        this.shock=max(this.shock,e.power)
        if(this.options.shake)this.kick=max(this.kick,e.power)
      }
      if(abs(gap(e.s-(state.player.walk||state.player).s))>70)return
      const base=track(e.s,e.x),blood=this.options.blood&&(big||e.type==='trample'||e.power>.52)
      for(let i=0;i<(big?58:3+e.power*17);i++){
        const red=blood&&i%3!==0
        const speed=(Math.random()-.5)*(big?15:9)
        const forward=Math.random()*10-2
        this.shards.push({
          x:base.x,z:base.z,height:red?1.7:.68,dx:base.c*speed-base.d*forward,dz:base.c*forward+base.d*speed,
          dy:Math.random()*(big?9:6),age:0,red,wheel:big&&i===0,
          color:red?i%2?'#7a1016':'#b6261b':i%2?'#552622':'#f6a43d',size:.035+Math.random()*(red?.06:.21)
        })
      }
      if(this.shards.length>250)this.shards.splice(0,this.shards.length-250)
    }
    update(state,dt){
      this.t+=dt
      this.kick=max(0,this.kick-2.4*dt)
      this.shock=max(0,this.shock-1.6*dt)
      for(const r of state.racers){
        const previous=this.lastAxle[r.id]
        this.lastAxle[r.id]=r.s
        if(r.out||r.finished||r.broken||r.speed<3)continue
        CircusTeams.hoofprints(r.s,previous,r.id,r.horses,(side,along,lag)=>{
          const base=track(r.s-lag,r.x),yaw=teamYaw(r)
          const c=base.c*cos(yaw)-base.d*sin(yaw),d=base.d*cos(yaw)+base.c*sin(yaw)
          const x=base.x+side*c-along*d,z=base.z+side*d+along*c
          this.prints.push({x,z,toe:{x:x-.11*d,z:z+.11*c},time:this.t})
        })
      }
      while(this.prints.length>384||this.prints.length&&this.t-this.prints[0].time>5)this.prints.shift()
      this.spray+=dt
      if(this.spray>.039){
        this.spray%=.039
        for(const r of state.racers){
          if(r.out||r.finished||r.speed<4||abs(gap(r.s-(state.player.walk||state.player).s))>43)continue
          const w=track(r.s,r.x+(Math.random()>.5?1:-1)*(.8+Math.random()*.93))
          this.clouds.push({x:w.x,z:w.z,h:Math.random()*.3,age:0,size:.32+Math.random()*.64})
        }
      }
      for(const p of this.clouds)p.age+=dt
      this.clouds=this.clouds.filter(p=>p.age<.86)
      for(const p of this.shards){
        p.age+=dt;p.x+=p.dx*dt;p.z+=p.dz*dt;p.dy-=17*dt;p.height+=p.dy*dt
        if(p.height<=0){
          p.height=0;p.dy=-p.dy*(p.red?0:.33);p.dx*=.67;p.dz*=.67
        }
      }
      this.shards=this.shards.filter(p=>p.age<(p.wheel?5:2.2))
    }
    footCamera(r){
      const {w,h,t}=this, mode=this.options.camera
      const portrait=w<h, close=mode==='Close', high=mode==='High'
      const base=track(r.s,r.x)
      // Lock forward to the track, even while retreating or rolling. The
      // wider shot leaves room for traffic to enter from the lower edge.
      // Scale the projection, not the render buffer. Recompute eye height
      // below so that zoom keeps the runner's feet clear of both thumbs.
      const f=min(w*(portrait?.93:.78),h*.91)*this.zoom
      const range=(high?10.4:close?5.65:7.35)*(portrait?.83:1)
      const ground=portrait?min(.585,1-219/this.canvas.clientHeight):.624
      const horizon=min(ground-.295,high?.063:portrait?.276:close?.248:.161)
      this.eye=(ground-horizon)*h*range/f
      this.f=f
      const shake=this.kick*h*.009
      this.horizon=horizon*h+shake*sin(t*85)
      this.cx=w*.5+shake*sin(t*106)
      // Keep the lens inside the outer wall on a bend. Aiming through the
      // runner's feet also keeps movement tied to the visible racing line.
      const prior=track(r.s-range,r.x)
      const sag=(base.x-prior.x)*base.c+(base.z-prior.z)*base.d
      // Leave enough space to see each railing right up to the screen
      // edge. On the inside of a bend the camera already has clearance.
      const clearance=max(.9,1.07*w/f)
      const lateral=r.x<0?max(0,clearance-14-r.x):min(0,14-clearance-r.x-max(0,sag))
      const yaw=Math.asin(min(.43,max(-.43,lateral/range)))
      const c=base.c*cos(yaw)-base.d*sin(yaw),d=base.d*cos(yaw)+base.c*sin(yaw)
      this.cam={x:base.x+d*range,z:base.z-c*range,c,d}
      this.yaw=0
    }
    reserveLane(r){
      const {g}=this
      const at=(s,x)=>this.point(this.local(track(s,x)))
      // The right shoulder is a rescue lane only after losing a cart.
      // Keep the threshold exactly at the 11 m rule in the simulation.
      const start=floor(r.s/4)*4-12, safe=r.x>=RESERVE_X
      for(let s=start;s<r.s+60;s+=4){
        const a=at(s,RESERVE_X),b=at(s+4,RESERVE_X)
        path(g,safe?'#3e7a52b3':'#ffce3f8c',a,b,at(s+4,14),at(s,14))
        stroke(g,'#ffe7a8',max(1,a.k*.083),a,b)
        if(s>r.s-6){
          path(g,safe?'#eaffc9':'#903922bd',at(s+.7,11.66),at(s+2,12.52),at(s+3.3,11.66),
            at(s+3.3,12.24),at(s+2,13.17),at(s+.7,12.24))
        }
      }
    }
    camera(r,dt){
      if(r.walk)return this.footCamera(r.walk)
      const {w,h,t}=this,portrait=w<h
      const mode=this.options.camera, high=mode==='High',close=mode==='Close'
      const range=high?11.7:close?5.7:7.9
      const base=track(r.s,r.x),ahead=track(r.s+10,r.x)
      const target=(base.c*ahead.d-base.d*ahead.c)*.41-max(-.105,min(.105,r.vx*.017))
      this.yaw+=(target-this.yaw)*min(1,dt*6)
      const c=base.c*cos(this.yaw)-base.d*sin(this.yaw),d=base.d*cos(this.yaw)+base.c*sin(this.yaw)
      const shake=this.kick*h*.009
      const f=min(w*(portrait?.92:.84),h*1.1)*this.zoom
      this.f=f
      const eye=high?8.4:close?2.97:4.55
      this.eye=eye*min(1.52,1.02*h/f)
      const ground=portrait?min(.686,1-195/this.canvas.clientHeight):.792
      this.eye=min(this.eye,max(.54,ground-.065)*h*range/f)
      this.horizon=min((portrait?.326:.23)*h,max(.055*h,ground*h-f*this.eye/range))+shake*sin(t*85)
      this.cx=w*.5+shake*sin(t*106)
      this.cam={x:base.x+d*range,z:base.z-c*range,c,d}
    }
    // Camera-space depth and signed horizontal position.
    local(p){
      const {x,z,c,d}=this.cam
      return {u:(p.x-x)*c+(p.z-z)*d,v:(p.z-z)*c-(p.x-x)*d}
    }
    point({u,v},height=0){
      const k=this.f/max(v,1.4)
      return {x:this.cx+u*k,y:this.horizon+(this.eye-height)*k,k}
    }
    projector(base,yaw=0,lift=0){
      const q=this.local(base)
      const c=base.c*this.cam.c+base.d*this.cam.d,d=base.d*this.cam.c-base.c*this.cam.d
      const C=c*cos(yaw)-d*sin(yaw),D=d*cos(yaw)+c*sin(yaw)
      return (x,z,y)=>{
        const k=this.f/max(1.45,q.v+z*C+x*D)
        return {x:this.cx+(q.u+x*C-z*D)*k,y:this.horizon+(this.eye-y-lift)*k,k}
      }
    }
    backdrop(){
      const {g,w,h,horizon:y,cam}=this
      const sky=g.createLinearGradient(0,0,0,y)
      sky.addColorStop(0,'#e98348');sky.addColorStop(.7,'#ffd881');sky.addColorStop(1,'#fff2be')
      g.fillStyle=sky;g.fillRect(0,0,w,y+2)
      const period=4*w, x=mod(this.cx+period*(Math.atan2(cam.d,cam.c)/(2*PI)-.052),period)
      for(const sun of [x-period,x]){
        if(sun>-.16*w&&sun<1.16*w)oval(g,'#fff7ce',sun,y*.44,h*.057,h*.057)
        g.drawImage(this.sky,sun,y-.35*h,period,.35*h)
      }
      const sand=g.createLinearGradient(0,y,0,h)
      sand.addColorStop(0,'#ffdb99');sand.addColorStop(.46,'#e5a359');sand.addColorStop(1,'#b76232')
      g.fillStyle=sand;g.fillRect(0,y,w,h)
    }
    // Project a vertical facade as narrow affine strips. Split near and
    // receding sections more finely, keeping their top and foot aligned.
    facade({points,slices,levels,height},inside){
      const {g,w,eye,horizon,f,cx}=this
      let a=this.local(points[0])
      const mid=eye-height*.2
      for(let i=1;i<points.length;i++){
        const b=this.local(points[i])
        const start=a
        a=b
        if(max(start.v,b.v)<1.4)continue
        const X=cx+start.u*f/max(start.v,.01),Y=cx+b.u*f/max(b.v,.01)
        if((Y>X)!==inside||max(X,Y)<0||min(X,Y)>w)continue
        const depth=max(1.4,min(b.v,start.v))
        const detail=inside?31:max(31,min(158,f/depth))
        const n=min(72,1+floor(abs(b.v-start.v)*detail/depth))
        const ratio=abs(X-Y)*slices/levels[0].width
        const tex=levels[ratio>.6?0:ratio>.26?1:ratio>.13?2:3]
        const tw=tex.width/slices, u0=((i-1)%slices)*tw
        let k=f/max(1.35,start.v),x=cx+start.u*k
        for(let j=1;j<=n;j++){
          const t=j/n, K=f/max(1.35,start.v+(b.v-start.v)*t)
          const end=cx+(start.u+(b.u-start.u)*t)*K
          if(max(x,end)>0&&min(x,end)<w&&abs(x-end)>.001){
            const midK=(k+K)*.5, slope=mid*(K-k)/(end-x)
            const dx=end-x,dir=dx<0?-1:1
            // Centring a subpixel rise keeps both ends within half a
            // pixel and avoids hundreds of skewed blits along the rail.
            if(abs(mid*(K-k))<=1)g.setTransform(dir,0,0,1,x,horizon+(mid-height*.8)*midK)
            else g.setTransform(dir,slope*dir,0,1,x,horizon+mid*k-height*midK*.8)
            g.drawImage(tex,u0+(j-1)*tw/n,0,tw/n,tex.height,0,0,abs(dx)+.85,height*midK+1)
          }
          x=end;k=K
        }
      }
      g.setTransform(1,0,0,1,0,0)
    }
    road(r){
      const {g,w,h}=this
      const at=(s,x)=>this.point(this.local(track(s,x)))
      const start=floor((r.s-19)/4)*4
      g.save()
      g.strokeStyle='#703421';g.lineCap='round'
      let budget=96
      for(let i=this.prints.length-1;i>=0&&budget;i--){
        const mark=this.prints[i],q=this.local(mark)
        if(q.v<1.5||q.v>36)continue
        const a=this.point(q)
        if(a.x<0||a.x>w||a.y>h+12)continue
        g.globalAlpha=.38*min(1,(5+mark.time-this.t)/2)
        CircusTeams.horseshoe(g,a,this.point(this.local(mark.toe)))
        budget--
      }
      g.restore()
      // Near grains are short world-space strokes along the racing line.
      for(let i=0;i<this.sand.length;i++){
        const grain=this.sand[i]
        const s=grain.s+37*Math.ceil((r.s-12-grain.s)/37)
        const a=track(s,grain.x),q=this.local(a)
        if(q.v<=1)continue
        const p=this.point(q)
        if(p.x<0||p.x>w||p.y>h+25)continue
        const z=this.point(this.local({x:a.x-a.d*grain.h,z:a.z+a.c*grain.h}))
        stroke(g,i%3?'#a752282d':'#ffe39266',max(.6,p.k*grain.w*.45),p,z)
      }
      for(const x of [-14,14]){
        for(let s=start;s<r.s+75;s+=4){
          const b=x>0?x-1.5:x+1
          path(g,'#70342136',at(s,x),at(s+4,x),at(s+4,b),at(s,b))
        }
      }
      const finish=gap(-r.s)
      if(finish>-13&&finish<95){
        for(let i=-14;i<14;i++){
          path(g,i%2?'#fff0c5cc':'#98331dbb',at(0,i),at(0,i+1),at(.52,i+1),at(.52,i))
        }
      }
    }
    infield(){
      const {g,w,t}=this
      // Clip the sunken garden at the camera plane.
      const ring=this.inner.points
      let prev=this.local(ring[0])
      g.beginPath()
      for(const pt of ring){
        const q=this.local(pt)
        if((q.v>1)!==(prev.v>1)){
          const a=this.point({u:prev.u+(q.u-prev.u)*(1-prev.v)/(q.v-prev.v),v:1})
          g.lineTo(a.x,a.y)
        }
        if(q.v>1){
          const a=this.point(q)
          g.lineTo(a.x,a.y)
        }
        prev=q
      }
      g.fillStyle='#aa7342';g.fill()
      const queue=[]
      function monument(p,height,tip){
        const a=p(0,0,0),k=a.k
        const width=tip?1.5:.88
        const box=(low,high,span,fill)=>{
          g.fillStyle=fill;g.fillRect(a.x-span*k,a.y-high*k,2*span*k,(high-low)*k+.5)
        }
        box(0,2,width*1.44,'#793b2a')
        box(1.41,1.64,width*1.49,'#e8a058')
        box(2,2.6,width*1.27,'#ffcf79')
        box(2.55,3,width*1.19,'#a95836')
        const head=a.y-height*k,foot=a.y-2.97*k
        const point=(u,y)=>({x:a.x+u*width*k,y})
        path(g,tip?'#f9b55f':'#c7341a',point(-1,foot),point(-.34,head),point(.34,head),point(1,foot))
        path(g,tip?'#ab5134':'#7c1f19',point(.19,foot),point(.03,head),point(.34,head),point(1,foot))
        for(let i=3.45;i<height-.5;i+=1.19) {
          const dy=a.y-i*k,span=.86-.56*(i-3)/(height-3)
          if(!tip)box(i,i+.25,span,'#ffe686')
          else if(k>4)path(g,'#b06337',point(-span*.7,dy),point(-.25,dy-.46*k),point(.01,dy),point(-.25,dy-.24*k))
        }
        if(tip)path(g,'#ffefac',point(-.36,head),point(0,head-1.6*k),point(.36,head))
        else oval(g,'#ffdf81',a.x,head,.38*k,.38*k)
      }
      for(const end of [0,half]){
        for(let i=0;i<=10;i++){
          const base=track(end+i*17,-18)
          const q=this.local(base),p=this.point(q)
          if(q.v<1||p.x<-p.k*4||p.x>w+p.k*4)continue
          queue.push({depth:q.v,paint:()=>{
            if(i===5)monument(this.projector(base),27,true)
            else if(i%2===0){
              const k=p.k,y=p.y-(8+sin(i*14)*1.3)*k
              stroke(g,'#4c2421',.12*k,p,{x:p.x,y})
              oval(g,'#ffce6f',p.x,y,.15*k,.21*k)
              const flag=(a,h)=>({x:p.x+a*k,y:y+(h+a*.07+.19*sin(t*3+a*2+i)*a/2.6)*k})
              path(g,i===0?'#ffedc2':'#af2519',flag(0,.2),flag(1.4,.1),flag(3,.6),flag(2.25,.97),flag(2.85,1.6),flag(1.32,1.43),flag(0,1.54))
              stroke(g,'#ffcc72',.085*k,flag(.25,.35),flag(.25,1.4))
            }else{
              const k=p.k
              const height=(9+sin(i*22))*k
              g.drawImage(this.tree,p.x-1.54*k,p.y-height,k*3.08,height)
            }
          }})
        }
        for(const o of [-5,0,5]){
          const base=track(end+STRAIGHT+PI*RADIUS/2+o,-16.6)
          const q=this.local(base)
          if(q.v>1)queue.push({depth:q.v,paint:()=>monument(this.projector(base),o?6:8,false)})
        }
      }
      queue.sort((a,b)=>b.depth-a.depth)
      for(const item of queue)item.paint()
      this.facade(this.inner,true)
    }
    traffic(state,focus){
      const {g,w,h,canvas}=this,{player}=state
      const unit=w/canvas.clientWidth, seen=[]
      const hero=this.point(this.local(track(focus.s,focus.x)))
      const runner=player.walk
      let incoming=null
      for(const r of state.racers){
        if(r===player||r.out||r.finished)continue
        const target=r.walk||r,delta=gap(target.s-focus.s)
        if(runner&&!r.walk&&r.speed>5&&delta<0&&delta> -42){
          const dx=target.x-focus.x
          const time=(walkDistance(r,runner)-5)/max(1,r.speed-runner.vy)
          const miss=abs(dx+(r.vx-runner.vx)*max(0,min(.4,time)))
          if(time>-.2&&time<1.6&&(miss<2.75||abs(dx)<2.4)&&(!incoming||time<incoming.time))incoming={dx,time}
        }
        if(!(r.human||r.walk?.laurel)||delta< -2||delta>41)continue
        const q=this.local(track(target.s,target.x))
        if(q.v<=1)continue
        const a=this.point(q,r.walk?.laurel?2.96:r.walk?2.33:2.8)
        const size=unit*(canvas.clientWidth<650?11:12)
        const span=size*(1.85+r.name.length*.294)
        if(a.x<span||a.x>w-span||a.y<.155*h||a.y>h*.76)continue
        if(abs(a.x-hero.x)<span+hero.k*.74&&a.y>hero.y-hero.k*2.68)continue
        seen.push({a,size,span,r})
      }
      // Prioritize the nearest labels in a tight group.
      seen.sort((a,b)=>b.a.k-a.a.k)
      g.save()
      for(let i=0;i<seen.length;i++){
        const {a,size,span,r}=seen[i]
        const {x,y}=a
        const overlap=seen.slice(0,i).some(b=>abs(b.a.y-y)<1.8*size&&abs(b.a.x-x)<b.span+span)
        if(overlap)continue
        g.fillStyle='#27151eef';g.fillRect(x-span,y-size*1.64,span*2,size*1.56)
        g.fillStyle=r.color;g.fillRect(x-span,y-size*1.64,size*.45,size*1.56)
        g.font='bold '+size+'px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle'
        g.fillStyle='#fff4d4';g.fillText(r.name,x+size*.18,y-size*.8)
        path(g,'#27151eef',{x:x-size*.45,y:y-size*.11},{x,y:y+size*.29},{x:x+size*.45,y:y-size*.11})
      }
      if(runner){
        if(!player.broken||runner.x<RESERVE_X)this.cartMarker(player,hero,unit,incoming)
        if(!runner.laurel&&!runner.recall&&!runner.stun){
          const target=CircusRace.laurelTarget(state,player)
          if(target&&!target.ready)this.laurelMarker(runner,target,hero,unit)
        }
        if(incoming&&runner.stun<=0){
          // Behind the camera, flash on the side from which the horses
          // are closing. These disappear as soon as their line is clear.
          const radius=min(h*.108,w*.181)
          const angle=max(-.92,min(.92,incoming.dx/3.1))
          const intensity=.5+.5*sin(this.t*19)
          g.translate(hero.x,hero.y);g.rotate(-angle)
          for(let j=0;j<2;j++){
            const cy=radius*.46+j*10*unit
            const a={x:-unit*10,y:cy+unit*6},b={x:0,y:cy},c={x:unit*10,y:cy+unit*6}
            stroke(g,'#57101b',6*unit,a,b);stroke(g,'#57101b',6*unit,b,c)
            const ink=intensity>.5?'#ffecd0':'#ff4c29'
            stroke(g,ink,3*unit,a,b);stroke(g,ink,3*unit,b,c)
          }
        }
      }
      g.restore()
    }
    laurelMarker(runner,target,hero,unit){
      const {g,w,h}=this
      const q=this.local(track(target.s,target.x))
      const p=this.point(q,target.kind==='steal'?2.34:1.27)
      const ds=walkDistance(runner,target),size=min(15*unit,h*.038,w*.04)
      if(ds>=-1.45&&ds<40&&q.v>1.4&&p.x>size&&p.x<w-size&&p.y>h*.2&&p.y<h*.76)return
      // Portrait can hide both rails. Aim down the oval even when the
      // nearest wreath is around a bend or behind the tracking camera.
      const angle=Math.atan2(target.x-runner.x,ds)
      const span=min(w*.34,h*.25)
      const x=hero.x+span*sin(angle),y=hero.y-h*.07-h*.14*cos(angle)
      g.save()
      g.translate(x,y);g.rotate(angle)
      path(g,'#30161b',{x:-size,y:0},{x:0,y:-size*1.96},{x:size,y:0})
      path(g,'#ffdda2',{x:-size*.79,y:0},{x:0,y:-size*1.75},{x:size*.79,y:0})
      g.restore()
      g.drawImage(this.wreath,x-size*1.25,y-size*1.05,size*2.5,size*2.5)
    }
    cartMarker(r,hero,unit,incoming){
      const {g,h,w}=this
      const f=r.walk,spare=r.broken
      const delta=walkDistance(f,r),dx=r.x-f.x
      const dest=track(r.s,r.x)
      const q=this.local(dest), p=this.point(q,1.62)
      const size=min(14*unit,w*.034,h*.033)
      let x=p.x,y=max(h*.156,p.y-size*1.53),angle=0
      const covers=abs(x-hero.x)<.65*hero.k+size&&y+2*size>hero.y-2.12*hero.k
      if(spare||delta< -1.6||delta>42||x<size*2||x>w-size*2||covers){
        // Once the destination leaves the frustum, point along the shortest
        // way back on the oval, rather than through the infield.
        const a=spare?PI*.5:Math.atan2(dx,delta)
        const radius=min(h*.122,w*.21)
        x=hero.x+radius*sin(a);y=hero.y-radius*cos(a)
        angle=a+PI
        if(cos(a)>=0)y-=hero.k*(.53+1.22*cos(a))
        if(!spare&&((covers&&abs(delta)<3.4)||(incoming&&cos(a)<-.7))){
          const side=dx<0?-1:1
          x=hero.x+radius*side;y=hero.y-.46*hero.k
          angle=side*PI*.5
        }
      }
      g.save()
      g.translate(x,y);g.rotate(angle)
      const at=(x,y)=>({x:x*size,y:y*size})
      const rim=spare||canMount(r)?'#b9ffb4':'#ffe899'
      path(g,'#3c2018',at(-.77,.46),at(.77,.46),at(0,1.92))
      path(g,rim,at(-.64,.6),at(.64,.6),at(0,1.65))
      oval(g,'#34151b',0,0,size*1.11,size*1.11)
      oval(g,rim,0,0,size*.96,size*.96)
      oval(g,'#361e1c',0,0,size*.787,size*.787)
      for(let i=0;i<4;i++){
        const angle=PI*.25*i+this.t*.72
        const x=.85*cos(angle), y=.85*sin(angle)
        stroke(g,rim,size*.116,at(-x,-y),at(x,y))
      }
      oval(g,rim,0,0,size*.28,size*.28)
      oval(g,r.color,0,0,size*.166,size*.166)
      g.restore()
    }
    crash(r,age,body){
      const {g}=this
      const v=min(1,age/1.31),u=1-(1-v)**2
      const x=max(-12.8,min(12.8,r.x+(r.id%2?1:-1)*1.47*u))
      const dest=track(r.s+u*6,x), a=this.local(dest)
      const lift=max(0,1.45+5.2*age-7.2*age*age)+max(0,1-abs(age-1.06)*7)*.27
      if(body&&a.v>1.5){
        const p=this.projector(dest)
        const shadow=p(0,0,0)
        oval(g,'#5720195c',shadow.x,shadow.y,.97*shadow.k,.32*shadow.k)
        if(age>.88&&this.options.blood){
          const k=min(1,.55*(age-.88)+.28)
          for(let i=0;i<25;i++){
            const m=p(k*sin(i*16)*i*.059,k*cos(i*13)*i*.089,0),size=i<3?.72:.05+(i%6)*.024
            oval(g,i%2?'#801319c9':'#5a1315d8',m.x,m.y,size*k*m.k,size*.39*k*m.k,.22*sin(i))
          }
        }
        CircusTeams.body(g,r,this.projector(dest,0,lift),age,this.options.blood)
      }
      CircusTeams.wreck(g,r,this.projector(track(r.s,r.x)),age)
    }
    prize(q){
      const {g,t,w,canvas}=this
      const floor=this.point(q),p=this.point(q,1.27+.093*sin(t*3.8+q.u))
      const size=max(17*w/canvas.clientWidth,p.k*1.05)
      oval(g,'#49152469',floor.x,floor.y,.63*p.k,.19*p.k)
      g.drawImage(this.wreath,p.x-size/2,p.y-size/2,size,size)
      if(size<19)return
      for(let i=0;i<5;i++){
        const age=mod(t*.8+i*.4+i*i*.15,1)
        const x=p.x+cos(i*13.6+.3*t)*size*.52,y=p.y+(.88-age*1.45)*size
        const r=sin(age*PI)*.045*size
        path(g,'#fff3b8',{x:x-r,y},{x,y:y-r*2.1},{x:x+r,y},{x,y:y+r*2.1})
      }
    }
    pack(state){
      const {g,w,t}=this,{player}=state
      const focus=player.walk||player,items=[]
      const add=(pose,paint,runner=false)=>{
        const delta=gap(pose.s-focus.s)
        if(delta< -18||delta>122)return
        const base=track(pose.s,pose.x),q=this.local(base)
        const margin=runner?1.5:6
        if(q.v<(runner?1.4:-3)||q.v>130||abs(q.u)>q.v*w/(2*this.f)+margin)return
        // The solid spine occludes the far side of a bend.
        if(delta>38){
          const x=(base.x+this.cam.x)*.5+RADIUS,z=(base.z+this.cam.z)*.5
          if(Math.hypot(x,z-min(STRAIGHT,max(0,z)))<17.8)return
        }
        // A near team spans five metres. Keep the local runner visible
        // while crossing behind its horses or rolling under the pack.
        items.push({depth:pose===player.walk?q.v-6.8:q.v,paint:()=>paint(base,q,delta)})
      }
      const wrecks=state.wrecks||[]
      // Drivers need a clear racing line. Show the available wreaths to
      // runners, and show a carried one to everyone in the room.
      if(player.walk&&!player.startRun&&!player.broken&&state.laurels){
        for(const crown of state.laurels){
          if(abs(gap(crown.s-focus.s))<42)add(crown,(_,q)=>this.prize(q),true)
        }
      }
      // Detached parts have their own host-simulated track position.
      for(const f of state.loose||[])add(f,base=>{
        const p=this.projector(base,-Math.atan2(f.vx,max(1,f.speed)))
        g.save()
        g.globalAlpha=min(1,max(0,4-f.age))
        if(f.horse==null)CircusTeams.detached(g,p,f.age,f.side,f.z)
        else CircusTeams.stray(g,{...f,color:state.racers[f.id].color},p,t,f.horse)
        g.restore()
      })
      const terminal=new Map()
      for(const wreck of wrecks)terminal.set(wreck.id,wreck)
      for(const wreck of wrecks){
        const r=state.racers[wreck.id]
        const age=max(0,state.time-(wreck.time??r.wreckTime??0))
        const body=r.out&&!r.retired&&wreck===terminal.get(r.id)
        add(wreck,()=>this.crash({...r,...wreck,hp:0},age,body))
        if(age<2.35){
          const flight=track(wreck.s+age*16,wreck.x*(1-age*.12))
          const q=this.local(flight)
          if(q.v>1&&q.v<70&&abs(q.u)<q.v*w/(2*this.f)+6){
            const horses={...r,...wreck}
            items.push({depth:q.v+2,paint:()=>CircusTeams.loose(g,horses,this.projector(flight),t,age)})
          }
        }
      }
      for(const r of state.racers){
        if(r.finished&&r!==player)continue
        if(r.walk){
          const walker=r.walk
          const wreck=terminal.get(r.id)
          add(walker,base=>{
            const p=this.projector(base,-walker.yaw)
            const a=p(0,0,0)
            if(r===player||walker.laurel){
              const radius=.56*a.k
              g.save()
              g.lineWidth=max(1.7,radius*.051)
              g.strokeStyle=walker.laurel?(walker.guard||walker.roll?'#4bedff':'#ffdf40'):walker.stun?'#ffd6a0':'#fff0b8'
              g.beginPath();g.ellipse(a.x,a.y,radius,radius*.52,0,0,PI*2);g.stroke()
              g.restore()
            }
            CircusTeams.runner(g,r,p,t,r===player,this.options.blood,walker.ejected||wreck&&state.time-wreck.time<1.4)
            if(walker.laurel){
              const size=max(18*w/this.canvas.clientWidth,.59*a.k)
              const y=a.y-a.k*(walker.roll?1.44:2.34+.046*sin(t*6))
              g.drawImage(this.wreath,a.x-size*.5,y-size*.5,size,size)
            }
          },true)
        }
        if(r.out||r.broken)continue
        add(r,(base,q,delta)=>{
          const p=this.projector(base,teamYaw(r))
          CircusTeams.draw(g,r,p,t,r===player,this.options.blood)
          if(r!==player&&this.f/q.v>12&&q.v>3&&delta<34&&!r.walk){
            const b=p(0,2.2,2.85),bar=min(w*.074,max(18,b.k*1.45))
            g.fillStyle='#38131bc7';g.fillRect(b.x-bar*.5,b.y-1,bar,5)
            g.fillStyle=r.hp<26?'#ff4031':'#ffdc8e';g.fillRect(b.x-bar*.5+1,b.y,(bar-2)*r.hp/100,3)
          }
        })
      }
      for(const puff of this.clouds){
        const q=this.local(puff)
        if(q.v<2)continue
        const a=this.point(q,puff.h+puff.age*.81),size=a.k*puff.size*(.93+2*puff.age)
        if(a.x< -size||a.x>w+size)continue
        items.push({depth:q.v,paint:()=>{
          g.globalAlpha=(1-puff.age/.86)*.84
          g.drawImage(this.dust,a.x-size,a.y-size*.56,size*2,size*1.12)
          g.globalAlpha=1
        }})
      }
      items.sort((a,b)=>b.depth-a.depth)
      for(const item of items)item.paint()
      for(const bit of this.shards){
        const q=this.local(bit)
        if(q.v<1.6||bit.red&&!this.options.blood)continue
        const a=this.point(q,bit.height),s=bit.size*a.k
        if(bit.wheel){
          const d=.67*a.k,angle=bit.age*12
          const x=a.x,y=a.y-d
          for(let i=0;i<5;i++){
            const u=cos(angle+i*PI/5)*d*.68,v=sin(angle+i*PI/5)*d
            stroke(g,'#783d24',.09*a.k,{x:x+u,y:y+v},{x:x-u,y:y-v})
          }
          g.beginPath();g.ellipse(x,y,.68*d,d,0,0,PI*2);g.lineWidth=.16*a.k;g.strokeStyle='#3d1b19';g.stroke()
        }else if(bit.red)oval(g,bit.color,a.x,a.y,s,s*.58,bit.age*7)
        else stroke(g,bit.color,max(1,s*.32),a,{x:a.x+s*sin(bit.age*14),y:a.y+s*cos(bit.age*14)})
      }
    }
    draw(state,dt){
      const {g,w,h}=this
      this.update(state,dt)
      this.camera(state.player,dt)
      this.backdrop()
      this.road(state.player.walk||state.player)
      if(state.player.walk&&state.player.broken)this.reserveLane(state.player.walk)
      this.facade(this.outer,false)
      const haze=g.createLinearGradient(0,0,0,h*.53)
      haze.addColorStop(0,'#ffb75c10');haze.addColorStop(.46,'#ffdc9785');haze.addColorStop(1,'#ffd79500')
      g.fillStyle=haze;g.fillRect(0,0,w,h*.54)
      this.infield()
      this.pack(state)
      this.traffic(state,state.player.walk||state.player)
      if(this.shock>0){
        g.strokeStyle='rgba(174,22,14,'+this.shock*.58+')'
        g.lineWidth=this.shock*.11*h;g.strokeRect(0,0,w,h)
      }
      if(this.software)this.presenter.drawImage(this.software,0,0)
    }
  }
  Arena.track=track
  return Arena
})()
