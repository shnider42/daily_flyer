'use strict'

// Props belong to the fallen driver and can never affect a car or its
// damage rolls. Simulate each loose part once, including for late viewers.
const ScatterGear=(()=>{
  const {abs,min,max,hypot,sin,cos,atan2}=Math
  // Footprint radius, vertical extent, launch response, bounce, slide drag.
  const material={
    guitar:[.32,.2,.88,.28,6.4],
    kick:[.35,.42,.72,.39,3.8],
    tom:[.26,.3,.93,.45,4.3],
    cymbal:[.32,.08,1.08,.24,3.3],
    stick:[.10,.08,1.22,.37,5.4],
    flag:[.45,.08,.83,.16,8.6],
    kit:[.40,.42,.75,.23,6.1],
    camera:[.25,.36,.91,.31,6.2],
    stool:[.41,.66,.8,.24,3.1],
    cooler:[.43,.60,.67,.22,4.6],
    bottle:[.16,.31,.8,.35,3.5]
  }
  function launch(p,body,spread){
    const vx=contactSpeed(body,1,0),vy=contactSpeed(body,0,1)
    const force=min(1,hypot(vx,vy)/72)
    const size=material[p.type][2]
    const speed=(1.5+force*12)*size
    const theta=atan2(vy,vx)-point(p.s).a+spread
    const sign=spread<0?-1:1
    p.v=cos(theta)*speed;p.u=sin(theta)*speed
    p.rise=(1.1+5.6*force)*size
    p.spin=sign*(2+9*force)*(size+.5*abs(spread))
    p.twist=-sign*(3+12*force)*size
    p.source=body.c.id
  }
  function drop(c,body){
    const w=c.walk
    if(!w||w.gear)return
    const gear=[],yaw=w.yaw||0,scale=max(.55,1-at(w.s).k*w.t)
    // Release each item at its hand or mounting point. Spread is fixed
    // so equipping an instrument consumes no shared race randomness.
    function part(type,x,y,z,spread){
      const p={type,s:w.s+(y*cos(yaw)-x*sin(yaw))/scale,t:w.t+y*sin(yaw)+x*cos(yaw),
        z:(w.z||0)+z,yaw:angle(yaw+spread),roll:0}
      const side=p.t<0?-1:1
      p.t=side*min(abs(p.t),Foot.wall(p.s,side)-material[type][0])
      launch(p,body,spread)
      gear.push(p)
    }
    if(w.instrument==='guitar')part('guitar',.12,.31,.88,-.39)
    if(w.instrument==='drums'){
      part('kick',.18,.43,.46,.14)
      part('tom',-.26,.48,.75,-.56)
      part('tom',.29,.49,.72,.67)
      part('cymbal',-.29,.51,1.13,-.18)
      part('stick',-.28,.34,1.35,-1.02)
      part('stick',.26,.37,1.22,.96)
    }
    if(w.flag>0)part('flag',.41,.1,1.37,.86)
    if(w.kit)part('kit',-.37,.17,.61,-.68)
    if(w.camera)part('camera',.15,.35,1.51,.31)
    if(w.scoot)part(c.stock?'cooler':'stool',0,-.06,.09,-.27)
    if(c.rescue?.spray>0)part('bottle',.21,.18,.78,.56)
    if(gear.length)w.gear=gear
  }
  function move(p,dt){
    if(!p.z&&!p.rise&&!p.v&&!p.u&&!p.spin&&!p.twist)return
    const [radius,,,bounce,drag]=material[p.type]
    const a=point(p.s).a
    p.s+=p.v*dt/max(.55,1-at(p.s).k*p.t)
    p.t+=p.u*dt
    // Transport the free velocity into the new road frame on bends.
    const turn=a-point(p.s).a,c=cos(turn),s=sin(turn),v=p.v
    p.v=c*v-s*p.u;p.u=s*v+c*p.u
    p.yaw=angle(p.yaw+turn+dt*p.spin)
    p.roll=angle(p.roll+dt*p.twist)
    const side=p.t<0?-1:1,limit=Foot.wall(p.s,side)-radius
    if(abs(p.t)>limit){
      p.t=side*limit
      if(side*p.u>0){
        p.u*=-.48;p.v*=.84;p.spin*=-.63;p.twist*=.62
      }
    }
    if(p.z||p.rise){
      p.z+=dt*(p.rise-4.905*dt)
      p.rise-=9.81*dt
      if(p.z<=0){
        p.z=0
        p.rise=p.rise< -1.65?-bounce*p.rise:0
        p.v*=.72;p.u*=.72;p.spin*=.61;p.twist*=-.49
      }
    }else{
      const friction=max(0,1-dt*drag/max(.001,hypot(p.v,p.u)))
      p.v*=friction;p.u*=friction
      p.spin*=max(0,1-6*dt)
      p.twist*=max(0,1-8*dt)
      p.roll*=max(0,1-11*dt)
      if(abs(p.spin)+abs(p.twist)+abs(p.roll)<.025)p.spin=p.twist=p.roll=0
    }
  }
  function swat(p,cars){
    const [radius,height]=material[p.type]
    let touching=false
    for(const c of cars){
      if(c.finished||c.park||c.burst||abs(roadGap(c,p))>8||abs(c.t-p.t)>6)continue
      const bottom=c.z||0,top=bottom+(c.comet?1.12:c.isKart?.8:c.stock?1.45:1.04)
      if(p.z>top||p.z+height<bottom)continue
      const body=footprint(c),here=point(p.s,p.t)
      if(abs(body.p.height-here.height)>3)continue
      const dx=here.x-body.p.x,dy=here.y-body.p.y
      const across=dy*body.x-dx*body.y,along=dx*body.x+dy*body.y-body.h.offset
      if(abs(across)>body.h.width+radius||abs(along)>body.h.length+radius)continue
      if(c.id===p.source){touching=true;continue}
      if(hypot(c.v,c.u)<2.5)continue
      launch(p,body,(across<0?-1:1)*(.43+.85*radius))
      return
    }
    if(!touching)p.source=null
  }
  function step(c,cars,dt){
    if(!c.walk?.gear)return
    const field=typeof Kart==='undefined'?cars:Kart.field(cars)
    for(const p of c.walk.gear){
      move(p,dt)
      swat(p,field)
    }
  }
  function snapshot(w,q){
    return w.gear?.map(({type,s,t,z,yaw,roll})=>({type,s:q(s),t:q(t),z:q(z),yaw:q(yaw),roll:q(roll)}))
  }
  return {drop,step,snapshot}
})()
