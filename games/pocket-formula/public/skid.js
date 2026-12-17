'use strict'

// Contact patches share the wheel offsets used by the sprite. Store pairs
// of world-space points so old marks stay on the road as the camera turns.
const Skid=(()=>{
  const {min,max,abs,sin,cos}=Math
  const unit=n=>max(0,min(1,n))
  const tracks=Array.from({length:1536},()=>({a:{},b:{}}))
  let cursor=0,count=0,now=0,trails=new WeakMap()
  function reset(){
    cursor=count=now=0
    trails=new WeakMap()
  }
  function trace(w,x,y,level,rear,s,kart){
    if(w.active){
      const d2=(x-w.x)**2+(y-w.y)**2
      if(d2<1.2)return
      if(d2<10){
        const line=tracks[cursor]
        line.a.x=w.x;line.a.y=w.y;line.b.x=x;line.b.y=y
        line.width=kart?.2:rear?.42:.35
        line.opacity=.16+level*.6
        line.s=s
        line.time=now
        cursor=(cursor+1)%tracks.length
        count=min(count+1,tracks.length)
      }
    }
    w.x=x;w.y=y;w.active=true
  }
  function step(c,dt,throttle,time){
    now=time
    c.tireSlip=0
    // A network seat can change vehicles in place. Never join two
    // machines' contact patches or paint rubber under hooves or jets,
    // even during a slide, a rollover or an unpowered landing.
    if(c.kind==='chariot'||c.kind==='pod'){
      trails.delete(c)
      return
    }
    let trail=trails.get(c)
    if(!trail||trail.id!==c.vehicleId){
      trail={id:c.vehicleId,wheels:[{},{},{},{}]}
      trails.set(c,trail)
    }
    const wheels=trail.wheels
    const speed=unit((c.v-3)/12)
    if(!speed||c.comet&&c.z>0||c.gravel||abs(c.t)>9.5||c.finished){
      for(const wheel of wheels)wheel.active=false
      return
    }
    // Motion across the road while pointing into a corner is normal.
    // Only the sideways component in excess of that heading is sliding.
    const spin=c.skating
    const lateral=spin?c.u*cos(c.yaw)-spin.along*sin(c.yaw):c.u-c.v*sin(c.yaw)
    const brake=c.d.out?0:unit((-throttle-.72)/.28)*unit((c.v-19)/34)
    const overload=unit((abs(c.steer||0)-.86)/.14)*unit((c.v-38)/28)
    const p=point(c.s,c.t),a=p.a+c.yaw,dx=cos(a),dy=sin(a)
    for(let i=0;i<4;i++){
      const w=wheels[i],rear=i>=2,side=(i%2?1:-1)*(c.isKart?.61:1),along=c.isKart?(rear?-.68:.65):rear?-1.51:1.56
      // At the start of a fishtail, the rear contact patches can scrub
      // the road before the front tires lose their line.
      const sliding=unit((abs(lateral+along*(spin?.rate||0))-3.5)/9)
      const wear=c.d.tires[i]
      const defect=.64*unit((wear-.57)/.18)
      // Stronger front marks during braking, rear marks during a spin.
      const slip=speed*max(sliding*(rear?1:.85),defect,
        brake*(rear?.41:.8),overload*(rear?.24:.55))
      const offset=c.t+side*cos(c.yaw)+along*sin(c.yaw)
      if(wear>=1||slip<.09||abs(offset)>8.15){
        w.active=false
        continue
      }
      c.tireSlip=max(c.tireSlip,slip)
      trace(w,p.x+along*dx-side*dy,p.y+along*dy+side*dx,slip,rear,c.s,c.isKart)
    }
  }
  function draw(g,cam){
    if(!count)return
    g.save()
    g.strokeStyle='#090c10';g.lineCap='round'
    let budget=384
    for(let i=0;i<count&&budget;i++){
      const line=tracks[(cursor+tracks.length-1-i)%tracks.length]
      const age=now-line.time
      if(age>32)break
      if((line.a.x-cam.p.x)**2+(line.a.y-cam.p.y)**2>(cam.radius+3)**2)continue
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,line.s))continue
      const a=ground(cam,line.a),b=ground(cam,line.b)
      if(!a||!b)continue
      if(max(a.x,b.x)<-8||max(a.y,b.y)<-8||min(a.x,b.x)>W+8||min(a.y,b.y)>H+8)continue
      g.globalAlpha=line.opacity*unit((32-age)/10)
      g.lineWidth=max(.75,.5*(a.k+b.k)*line.width)
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()
      budget--
    }
    g.restore()
  }
  return {step,draw,reset}
})()
