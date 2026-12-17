'use strict'

// Ground marks go below tyres. Sparks, tracers and bursts go above bodies.
// No frame history is needed when a client receives an in-progress burst.
const CombatArt=(()=>{
  const {PI,sin,cos,min,max}=Math
  const ink='#071122',amber='#ffd64d',pink='#ff375f',ice='#76ffff',white='#fffde8'
  const hidden=(cam,s)=>typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s)
  function line(g,color,width,...p){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(...p[0])
    for(let i=1;i<p.length;i++)g.lineTo(...p[i])
    g.stroke()
  }
  function oval(g,color,x,y,r,h=r){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,r,h,0,0,PI*2);g.fill()
  }
  function flare(g,color,x,y,r,angle,n=6){
    g.beginPath()
    for(let j=0;j<2*n;j++){
      const a=angle+PI*j/n,d=j%2?r*.34:r
      g.lineTo(x+cos(a)*d,y+sin(a)*d)
    }
    g.closePath();g.fillStyle=color;g.fill()
  }
  function trap(g,r,cam){
    if(r.pop>=0||hidden(cam,r.s))return
    const p=point(r.s,r.t)
    if(!project(cam,p,p.a+PI/2+r.yaw))return
    const armed=r.age>=.8
    g.globalAlpha=armed?min(1,max(.15,24-r.age)):.62
    if(r.type==='oil'){
      // Iridescent glints follow the surface, even in a banked turn.
      oval(g,'#070b22dc',0,0,1.68,1.94)
      for(let i=0;i<5;i++)oval(g,'#070b22ce',1.56*cos(i*1.23),1.55*sin(i*1.23),.5,.479)
      for(let i=0;i<3;i++){
        const a=i*2+.26*sin(r.age*1.5+i),radius=.78+.26*i
        g.beginPath();g.arc(0,0,radius,a,a+1.38)
        g.strokeStyle=[ice,'#a778ff','#ec67d4'][i];g.lineWidth=.106;g.stroke()
      }
      oval(g,white,-.47,-.57,.194,.069)
    }else if(r.type==='spikes'){
      line(g,ink,.65,[-1.78,0],[1.78,0])
      for(let i=-4;i<=4;i++){
        const x=i*.42
        line(g,i%2?amber:'#565867',.204,[x-.092,.139],[x+.082,-.137])
        line(g,ink,.163,[x-.098,.087],[x,-.38],[x+.103,.086])
        line(g,white,.083,[x-.074,.019],[x,-.376],[x+.093,.05])
      }
    }else{
      const pulse=.5+.5*sin(r.age*12)
      oval(g,ink,0,0,.836);oval(g,amber,0,0,.736);oval(g,ink,0,0,.609)
      for(let i=0;i<8;i++){
        const x=cos(i*PI/4),y=sin(i*PI/4)
        line(g,ink,.149,[.515*x,.515*y],[.81*x,.81*y])
      }
      oval(g,armed?pink:'#a2bacd',0,0,.396+.112*pulse)
      flare(g,white,0,0,.29+.107*pulse,.13,4)
      if(armed){
        g.beginPath();g.arc(0,0,1.15,0,2*PI)
        g.strokeStyle='#ff496dbc';g.lineWidth=.047+.056*pulse;g.stroke()
      }
    }
  }
  function road(g,cars,me,t,cam){
    if(!me.kind)return
    g.save();g.lineCap=g.lineJoin='round'
    for(const c of cars)if(c.combat?.traps)for(const r of c.combat.traps)trap(g,r,cam)
    for(const owner of cars){
      const c=owner.walk?.kart?owner.kart:owner
      if(!c?.slick||c.walk||c.v<1||hidden(cam,c.s))continue
      const p=point(c.s,c.t)
      if(!project(cam,p,p.a+PI/2+c.yaw))continue
      g.globalAlpha=min(1,c.slick*1.73)
      const width=c.kind==='bike'?.12:c.isKart?.49:.78
      for(const side of [-1,1])for(let i=0;i<5;i++){
        const u=(t*3.61+i*.2)%1,d=.38*(1-u)
        oval(g,i%2?'#5142ac':ink,side*(width+u*(.42+.079*i)),1.04+3*u,d*.42,d)
      }
    }
    g.restore()
  }
  function burst(g,r,cam){
    if(!(r.pop>=0&&r.pop<.7)||hidden(cam,r.s))return
    const q=ground(cam,point(r.s,r.t))
    if(!q||q.k<1||q.x< -6*q.k||q.x>W+6*q.k||q.y< -6*q.k||q.y>H+6*q.k)return
    const u=r.pop/.7,spread=1-(1-u)**3,mine=r.type==='mine',oil=r.type==='oil'
    const radius=(mine?4.38:2.26)*spread
    g.save();g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
    g.lineCap='round';g.globalAlpha=1-u
    g.beginPath();g.ellipse(0,0,radius,radius*cam.cr,0,0,2*PI)
    g.strokeStyle=mine?amber:oil?'#b698ff':white;g.lineWidth=.18*(1-u);g.stroke()
    const lift=sin(PI*u)*cam.sr
    for(let i=0;i<12;i++){
      const a=i*2.4,d=radius*(.65+.11*(i%4))
      const x=d*cos(a),y=d*sin(a)*cam.cr-(1.2+.34*(i%3))*lift
      if(oil)oval(g,i%2?'#3a237e':ink,x,y,.173,.224)
      else line(g,i%2?white:amber,.101,[x,y],[x-.411*cos(a),y-.328*sin(a)])
    }
    if(mine&&u<.72){
      const size=(1-u/.72)*(.74+3.29*spread)
      flare(g,pink,0,-lift,size*1.15,u,11)
      flare(g,'#ff8c24',0,-lift,size,.15-u,8)
      flare(g,amber,0,-lift,size*.74,-u,9)
      flare(g,white,0,-lift,size*.451,-3*u)
    }
    g.restore()
  }
  function shot(g,r,t,cam){
    if(!r||r.age>=.15||hidden(cam,r.s))return
    const q=ground(cam,point(r.s,r.t)),v=ground(cam,point(r.endS,r.endT))
    if(!q||!v)return
    const u=r.age/.15,machine=r.type==='machine',tint=machine?amber:ice
    const a=[q.x,q.y-q.k*1.24*cam.sr],b=[v.x,v.y-v.k*.82*cam.sr]
    const x=b[0]-a[0],y=b[1]-a[1]
    const reach=min(.74,q.k*(machine?1.04:.71)/max(1,Math.hypot(x,y/max(.2,cam.cr))))
    a[0]+=x*reach;a[1]+=y*reach
    const w=min(4,max(1,q.k*.052))
    g.save();g.setTransform(D,0,0,D,0,0)
    g.globalAlpha=1-u;g.lineCap='round'
    line(g,tint,w*2.1,a,b);line(g,white,w,a,b)
    const flash=min(22,max(4,.339*q.k))
    flare(g,tint,...a,flash*(1-u),t*8)
    flare(g,white,...a,flash*.62*(1-u),u)
    if(r.hit){
      const span=min(43,max(8,.59*v.k))*(.41+u)
      for(let i=0;i<7;i++){
        const x=span*cos(i*2.4),y=span*sin(i*2.4)
        line(g,i%2?white:tint,w,[b[0]+.38*x,b[1]+.38*y],[b[0]+x,b[1]+y])
      }
    }
    g.restore()
  }
  function draw(g,cars,me,t,cam){
    if(!me.kind)return
    for(const c of cars){
      const a=c.combat
      if(!a)continue
      if(a.traps)for(const r of a.traps)burst(g,r,cam)
      if(a.shot)shot(g,a.shot,t,cam)
    }
  }
  function hands(g,r,joint,hip,lean){
    const machine=r.type==='machine',tint=machine?amber:ice
    const recoil=.082*(1-r.age/.15)
    const p=(f,z=0)=>joint(.083,lean+f-recoil,hip+.431+z+f*recoil)
    const nose=machine?.962:.667
    line(g,ink,.136,p(.343,-.173),p(.42))
    line(g,ink,.215,p(machine?.025:.294),p(nose))
    line(g,tint,.129,p(machine?.15:.325),p(nose-.08))
    line(g,white,.045,p(.407,.038),p(nose-.086,.038))
    return {'-1':p(machine?.61:.421,-.085),1:p(.35,-.105)}
  }
  return {road,draw,shot,hands}
})()
