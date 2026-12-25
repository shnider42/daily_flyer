'use strict'

// The server sends the fracture, not a stream of fragment positions. Both
// clients run the same fixed-step ballistic paths against the circuit walls.
// The cache belongs to one car and disappears with it at the next grid.
const Wreckage=(()=>{
  const cache=new WeakMap(),hz=90,life=90
  function launch(c,e){
    let seed=(Math.round(e.s*100)^Math.imul(c.id+1,16807)^Math.imul(e.mask,31337))>>>0
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const kart=c.isKart,stock=(c.stock||c.kind==='tuner')&&!kart,pieces=[],co=cos(e.yaw),si=sin(e.yaw)
    const power=clamp(e.speed/75,.4,1.24)
    const roadCar=!kart&&c.kind==='tuner'&&Roster.tuner(c.tunerModel)
    // Each piece starts at its own mounting point in the incoming pose.
    function add(type,x,y,mass,radius,index=0,size=1){
      const wheel=type==='wheel',chip=type==='carbon'||type==='splinter'
      if(roadCar){
        const scale=roadCar.width/2.14
        x*=scale
        y*=wheel||type==='arm'?roadCar.wheelbase/3.08:roadCar.length/5.08
        radius*=scale;size*=scale
      }
      const s=e.s+y*co-x*si,t=e.t+x*co+y*si
      const theta=rnd()*2*PI,burst=(4+12*rnd())*power/mass
      const vx=e.along*(wheel ? .37 : stock ? .29 : .17)+burst*cos(theta)-si*x*3
      const vy=e.wall?-e.wall*(2+rnd()*burst):e.across*.16+burst*sin(theta)+co*x*3
      const spin=(rnd()-.5)*34/mass
      pieces.push({type,...(stock&&c.livery>=100?{livery:c.livery}:{}),color:c.color,accent:c.accent,number:c.number,index,side:Math.sign(x)||e.side,
        s,t:clamp(t,radius-barrier(s,-1),barrier(s,1)-radius),vx,vy,radius,
        z:.22+rnd()*.5,vz:(2.1+5.1*rnd())*power/mass,angle:e.yaw,spin,
        bounce:wheel?.54:chip?.28:.32,drag:wheel?.72:chip?3.8:2.55,
        scale:size*(chip?.25+rnd()*.65:1),life:chip?8+rnd()*9:life})
    }
    if(kart){
      // A kart's nose fairing, guards and exposed axle are shorter than
      // any full-size body panel. Release each from its own attachment.
      if(e.mask&1)add('panel',0,.67,.99,.23,0,.43)
      if(e.mask&8){
        add('axle',0,-.65,1.22,.44,0,.64)
        add('block',.17,-.64,2.37,.27,0,.47)
      }
      if(e.mask&16)add('floor',0,0,1.1,.33,0,.47)
      if(e.mask&2)add('panel',-.5,0,1,.26,0,.41)
      if(e.mask&4)add('panel',.5,0,1,.26,0,.41)
      if(e.parts&16)add('bumper',0,1,1.13,.59,0,.62)
      if(e.parts&32)add('bumper',0,-.96,1.13,.59,0,.62)
      for(let i=0;i<4;i++)if(e.parts&(1<<i)){
        const side=i%2?1:-1,y=i<2?.63:-.65,r=i<2?.18:.21
        add('wheel',side*.59,y,.96,r,i,r/.47)
        add('arm',side*.34,y,.97,.16,i,.48)
      }
      const count=4+Math.round(9*power)
      for(let i=0;i<count;i++)add('splinter',rnd()-.5,rnd()*1.4-.7,.88,.066,i,.57)
      return {pieces,frame:0}
    }
    if(e.mask&1){
      add(stock?'hood':'nose',0,1.68,1.14,stock?.84:.6)
      if(stock){
        add('radiator',0,2.04,1.73,.57)
        if(e.mask&16)add('block',0,1.39,3.65,.51)
        for(const side of [-1,1])add('fender',side*.92,1.58,1.05,.55)
      }
    }
    if(e.mask&2)add(stock?'door':'pod',stock?-1.07:-.78,-.31,1,stock?.82:.54)
    if(e.mask&4)add(stock?'door':'pod',stock?1.07:.78,-.31,1,stock?.82:.54)
    if(e.mask&8){
      add(stock?'deck':'tail',0,-1.75,1.86,.72)
      if(stock){
        add('axle',0,-1.57,2.27,.64)
        for(const side of [-1,1])add('fender',side*.97,-1.63,1.16,.56,1)
      }
    }
    if(e.mask&16)for(const side of [-1,1])add('floor',side*.62,-.3,1.21,.65)
    if(e.parts&16)add(stock?'bumper':'wing',0,2.54,1,.8)
    if(e.parts&32)add(stock?'lip':'wing',0,stock?-2.4:-2.55,1,.8)
    for(let i=0;i<4;i++)if(e.parts&(1<<i)){
      const side=i%2?1:-1,y=stock?(i<2?1.54:-1.54):(i<2?1.46:-1.7)
      add('wheel',side*1.04,y,.97,.47,i)
      add('arm',side*.57,y,.92,.33,i)
    }
    const count=7+Math.round(16*power)
    for(let i=0;i<count;i++)add(stock?'splinter':'carbon',rnd()*1.8-.9,rnd()*3-1.5,.78,.09,stock?i:0)
    return {pieces,frame:0}
  }
  function advance(p){
    if(p.rest)return
    const dt=1/hz
    p.s+=dt*p.vx;p.t+=dt*p.vy
    const side=p.t<0?-1:1,bound=barrier(p.s,side)-p.radius
    if(abs(p.t)>bound){
      p.t=side*bound;p.vy=-side*abs(p.vy)*.49;p.spin*=-.7
    }
    p.angle+=dt*p.spin
    p.vz-=dt*12.6;p.z+=dt*p.vz
    if(p.z<0){
      p.z=0;p.vz=p.vz< -1.6?-p.vz*p.bounce:0
      if(p.vz){p.vx*=.74;p.vy*=.74;p.spin*=.72}
    }
    const drag=1-dt*(p.z>.001?.28:p.drag)
    p.vx*=drag;p.vy*=drag;p.spin*=drag
    if(p.z===0&&!p.vz&&abs(p.vx)+abs(p.vy)+abs(p.spin)<.1)p.rest=true
  }
  function sample(c,e,age){
    if(age<0||age>=life)return []
    let row=cache.get(c)
    if(!row){row=new Map();cache.set(c,row)}
    const frame=Math.round(min(10,age)*hz)
    let state=row.get(e.mask)
    // In Chaos the same driver may have traded cars since the first hit.
    if(!state||state.frame>frame||state.vehicle!==c.vehicleId||state.livery!==c.livery){
      state=launch(c,e)
      state.vehicle=c.vehicleId;state.livery=c.livery
      row.set(e.mask,state)
    }
    while(state.frame<frame){
      for(const p of state.pieces)advance(p)
      state.frame++
    }
    return state.pieces
  }
  function sparks(g,cam,e,age,stock,kart){
    if(age>(stock?.91:.52))return
    const span=kart?1:2.55
    const y=e.zone==='side'?0:e.zone==='rear'?-span:span,x=y?0:e.side*(kart?.65:1)
    const pos=point(e.s+y*cos(e.yaw)-x*sin(e.yaw),e.t+y*sin(e.yaw)+x*cos(e.yaw))
    if(!project(cam,pos,pos.a))return
    g.save()
    if(stock){
      // A brief, expanding cloud of rubber and pulverized bodywork. Use
      // only the launch pose and event age so a replay can seek into it.
      const power=clamp(e.speed/65,.38,1.25),t=age/.91
      for(let i=0;i<11;i++){
        const burst=(1.1+i%4)*power*t
        const along=sin(i*8.1)*burst+.094*e.along*t
        const across=cos(i*2.7)*burst+.081*e.across*t
        g.globalAlpha=(1-t)*(1-t)*.38
        g.fillStyle=i%3===0?'#5d5754':'#d6d1c9'
        g.beginPath();g.arc(along,across,.17+(.81+i%3*.33)*t,0,2*PI);g.fill()
      }
    }
    g.lineCap='round'
    for(let i=0;i<24;i++){
      const t=age/(.16+.36*((i*43)%29)/29)
      if(t>=1)continue
      const v=(i%5+2)*.8*clamp(e.speed/65,.55,1.4)
      const dx=sin(i*4.37)*v,dy=e.wall?-e.wall*abs(cos(i*4.37))*v:cos(i*4.37)*v
      const k=t*(1.5-.5*t),tail=max(0,k-.14*(1-t))
      g.globalAlpha=1-t
      g.beginPath();g.moveTo(dx*tail,dy*tail);g.lineTo(dx*k,dy*k)
      g.strokeStyle='#ff7d20';g.lineWidth=.086;g.stroke()
      g.strokeStyle='#fff6b2';g.lineWidth=.036;g.stroke()
    }
    g.restore()
  }
  function drawPart(g,cam,p){
    const pos=point(p.s,p.t)
    // Keep the lift axis screen-up regardless of the car's heading.
    if(!project(cam,pos,-cam.rot))return
    const alpha=clamp(p.life-p.age,0,1)
    const angle=p.angle+pos.a+PI/2+cam.rot
    const tilt=1-.73*min(1,p.z*2)*abs(sin(p.angle*1.4))
    if(p.type!=='carbon'&&p.type!=='splinter'){
      g.save()
      g.globalAlpha=.31*alpha/(1+p.z*.6);g.fillStyle='#050913'
      g.translate(.08+.14*p.z,.09+.17*p.z);g.rotate(angle)
      const r=p.radius
      if(p.type==='wheel'){
        g.beginPath();g.ellipse(0,0,r*tilt,r,0,0,PI*2);g.fill()
      }else if(p.type==='wing')g.fillRect(-1,-.24,2,.48)
      else if(p.type==='bumper'||p.type==='lip')g.fillRect(-p.scale,-.17*p.scale,2*p.scale,.34*p.scale)
      else if(['deck','hood','door','radiator','axle'].includes(p.type))g.fillRect(-r,-r*.58,r*2,r*1.16)
      else g.fillRect(-r*.56,-r,1.12*r,r*2)
      g.restore()
    }
    g.globalAlpha=alpha
    g.translate(0,-p.z*cam.sr/cam.cr)
    g.rotate(angle)
    // A tumbling wheel shows a band of rubber as the wheel face turns.
    if(p.type==='wheel'&&tilt<1){
      g.fillStyle='#111419'
      const width=p.scale*.39*(1-tilt)
      g.fillRect(-width,-.455*p.scale,2*width,.91*p.scale)
      g.translate(width,0)
    }
    g.scale(p.scale*tilt,p.scale)
    CarArt.debris(g,p)
    g.globalAlpha=1
  }
  function draw(g,cam,c,now,flying){
    for(const e of c.breaks){
      const age=max(0,now-e.time)
      if(age>=life||abs(roadGap(e,cam))>cam.radius+100)continue
      sparks(g,cam,e,age,(c.stock||c.kind==='tuner')&&!c.isKart,c.isKart)
      for(const p of sample(c,e,age)){
        if(age>=p.life)continue
        p.age=age
        if(p.z>.27)flying.push(p)
        else drawPart(g,cam,p)
      }
    }
  }
  return {sample,draw,drawPart}
})()
