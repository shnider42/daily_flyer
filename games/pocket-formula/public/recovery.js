'use strict'

// A call works even in an empty field. The medical car is a track service,
// independent of the starting grid, finishing order and pit strategy.
const Recovery=(()=>{
  const distance=(a,b)=>TrackCrew.distance(a,b)
  const bearing=(a,b)=>atan2(b.t-a.t,roadGap(b,a))
  const reach=2.35
  const state=c=>c.recovery??={truck:null,by:null,progress:0}
  const down=c=>c?.human&&c.walk?.hit&&!c.finished&&!c.rescue?.absent
  const able=c=>c?.human&&c.walk?.post&&!c.walk.hit&&!c.walk.kart&&!c.walk.safe&&!c.walk.jump&&
    !c.walk.scoot&&!c.walk.kit&&c.walk.ride==null&&!c.finished&&!c.rescue?.absent
  function nearest(c,cars){
    let best,range=Infinity
    if(!c.walk)return
    for(const b of cars)if(b!==c&&down(b)&&(b.recovery?.by==null||b.recovery.by===c.id)){
      const d=distance(c.walk,b.walk)
      if(d<range){range=d;best=b}
    }
    return best
  }
  function assist(c,b){
    if(!able(c)||!down(b)||distance(c.walk,b.walk)>reach)return false
    const r=state(b)
    if(r.by!=null)return false
    c.rescue.reviving=b.id
    r.by=c.id
    r.progress=0
    c.walk.ttl=c.walk.speed=0
    c.walk.yaw=bearing(c.walk,b.walk)
    return true
  }
  function release(b,cars){
    const r=b.recovery,c=cars[r.by]
    if(c?.rescue?.reviving===b.id)c.rescue.reviving=null
    r.by=null;r.progress=0
  }
  function interrupt(c,cars){
    const b=cars[c.rescue?.reviving]
    if(b?.recovery?.by===c.id)release(b,cars)
    c.rescue.reviving=null
  }

  // Cache the service vehicles once per tick for the traffic planner.
  let field=null,active=[]
  function vehicles(cars){return cars===field?active:[]}
  function dispatch(c,cars){
    if(!down(c))return
    const r=state(c)
    if(r.truck){
      if(r.truck.stage==='return'){
        r.truck.goal=null
        stage(r.truck,'walk')
      }else if(r.truck.stage==='leave')r.queued=true
      return
    }
    const w=c.walk,side=w.t<0?-1:1
    let best,cost=Infinity
    // Park a few metres short and off the racing line. Pick the other
    // shoulder or brake earlier if the nearest one is full of wrecks.
    const obstacles=Kart.field(cars).concat(vehicles(cars).map(v=>
      v.stage==='drive'?{s:v.stop,t:v.t,v:0}:v))
    for(const dir of [side,-side])for(const offset of [5,9,14,20]){
      const stop=w.s-offset
      let lane=11
      for(let x=stop-34;x<=stop+3;x++)lane=min(lane,Foot.wall(x,dir)-1.65)
      const t=dir*lane
      let score=hypot(offset,w.t-t)
      for(const b of obstacles){
        if(b.finished||b.park||b.z>1.6||abs(b.t-t)>3.4)continue
        const ds=roadGap(b,{s:stop})
        if(ds>6||ds< -38)continue
        score+=abs(ds)<5.7?90:b.v<2?22:2
      }
      if(score<cost){cost=score;best={stop,t,dir}}
    }
    const {stop,t,dir}=best
    r.truck={s:stop-34,t,dir,stop,v:15,u:0,yaw:0,stock:true,d:{out:null},
      stage:'drive',medic:null,time:0}
    if(field!==cars){field=cars;active=[]}
    active.push(r.truck)
  }
  function stage(v,next){
    v.stage=next;v.time=0
    v.d.out=next==='drive'||next==='leave'?null:'Rescue'
  }
  function door(v){
    return {s:v.s,t:v.t-v.dir*1.58}
  }
  // Plan a short shoulder-to-patient path at dismount and on return.
  // A second impact can move the patient far enough to need a new path.
  function route(from,to,cars){
    const ds=roadGap(to,from),dt=to.t-from.t
    const parked=Kart.field(cars).filter(b=>!b.finished&&b.v<2&&abs(roadGap(b,from))<abs(ds)+9)
    if(!parked.length)return []
    const clear=(s,t)=>{
      if(abs(t)>Foot.wall(s,t<0?-1:1)-.45)return false
      for(const b of parked){
        const x=(s-from.s)-roadGap(b,from),y=t-b.t
        if(abs(x)>4||abs(y)>4)continue
        const h=contactHull(b),a=cos(b.yaw),u=sin(b.yaw)
        if(abs(x*a+y*u-h.offset)<h.length+.27&&abs(y*a-x*u)<h.width+.27)return false
      }
      return true
    }
    // Use a direct walk when there is room. Only search for a detour
    // when parked vehicles obstruct the line to the patient.
    function visible(x,y,tx,ty){
      const count=Math.ceil(3*hypot(tx-x,ty-y))
      for(let i=1;i<=count;i++){
        if(!clear(from.s+x+(tx-x)*i/count,from.t+y+(ty-y)*i/count))return false
      }
      return true
    }
    if(visible(0,0,ds,dt))return []
    // Bounded local grid search, never in the racing AI loop.
    const q=[{x:0,y:0}],seen=new Set([0])
    let best=q[0],gap=hypot(ds,dt)
    for(let i=0;i<q.length&&i<1800&&gap>1.1;i++){
      const p=q[i]
      for(const [x,y] of [[p.x+1,p.y],[p.x-1,p.y],[p.x,p.y+1],[p.x,p.y-1]]){
        const key=x*256+y
        if(seen.has(key)||x<min(0,ds)-5||x>max(0,ds)+5||y<min(0,dt)-5||y>max(0,dt)+5)continue
        seen.add(key)
        if(!clear(from.s+x,from.t+y))continue
        const n={x,y,prev:p},d=hypot(ds-x,dt-y)
        q.push(n)
        if(d<gap){gap=d;best=n}
      }
    }
    const path=[]
    // Skip visible corners so clear diagonals don't turn into zigzags.
    for(let n=best;n.prev;){
      path.push({s:from.s+n.x,t:from.t+n.y})
      let p=n.prev
      while(p.prev&&visible(p.prev.x,p.prev.y,n.x,n.y))p=p.prev
      n=p
    }
    return path
  }
  function approach(v,to,cars,dt,radius){
    const m=v.medic
    if(!v.goal||distance(v.goal,to)>1.3){
      v.goal={s:to.s,t:to.t}
      v.path=route(m,to,cars)
    }
    if(distance(m,to)<=radius){m.speed=0;m.yaw=bearing(m,to);return true}
    while(v.path.length&&distance(m,v.path.at(-1))<.18)v.path.pop()
    const target=v.path.at(-1)||to
    const a=bearing(m,target),step=min(distance(m,target),dt*5.7)
    m.s+=step*cos(a);m.t+=step*sin(a)
    m.yaw=a;m.stride=(m.stride+step*2.2)%(2*PI);m.speed=5.7
    return false
  }
  function withdraw(v){
    v.goal=null
    stage(v,v.medic?'return':'leave')
  }
  function respond(c,cars,dt){
    const r=c.recovery,v=r.truck,w=c.walk
    if(!down(c)&&v.stage!=='leave'&&v.stage!=='return')withdraw(v)
    v.time+=dt
    switch(v.stage){
      case 'drive': {
        const remaining=v.stop-v.s
        v.v=min(15,sqrt(2*6*max(0,remaining)))
        v.s+=v.v*dt
        if(remaining<.03){v.s=v.stop;v.v=0;stage(v,'park')}
        break
      }
      case 'park':
        if(v.time>.55){
          v.medic={...door(v),yaw:0,speed:0,stride:0,z:0}
          stage(v,'walk')
        }
        break
      case 'walk':
        if(approach(v,w,cars,dt,1.12))stage(v,'aid')
        break
      case 'aid':
        if(distance(v.medic,w)>1.55){
          v.goal=null;stage(v,'walk')
          if(r.by==null)r.progress=0
        }else if(r.by==null)r.progress=w.motion?0:min(1,r.progress+dt/2.25)
        break
      case 'return':
        if(approach(v,door(v),cars,dt,.32)){v.medic=null;stage(v,'leave')}
        break
      case 'leave':
        v.v=min(17,v.v+dt*6)
        v.s+=dt*v.v
        v.t=v.dir*min(abs(v.t),Foot.wall(v.s,v.dir)-1.4)
        if(v.time>4.5)r.truck=null
    }
  }
  function revive(c,cars){
    const r=c.recovery,w=c.walk,helper=cars[r.by]
    if(helper)TrackCrew.award(helper,6,'Revived #'+c.number)
    release(c,cars)
    r.queued=false
    if(r.truck)withdraw(r.truck)
    // Drop the old rig, contact latches and loose props together. Keep
    // the post, crew score, loose helmet and the car's actual condition.
    c.walk={s:w.s,t:w.t,yaw:w.yaw,speed:0,stride:0,z:0,safe:false,hit:false,
      jump:0,thrown:w.thrown,shield:3}
    TrackCrew.start(c,cars)
    c.walk.post=w.post||c.walk.post
    if(c.d.out==='Driver hit'){
      c.d.out='';c.retired=c.finishTime=0
      c.engineOff=true
      if(c===me&&retireTime){clock+=retireTime;retireTime=0}
    }
    TrackCrew.tell(c.walk,(helper?'#'+helper.number:'Medic')+' got you up · 3 s protection',3)
  }
  function step(cars,dt){
    field=cars
    active.length=0
    for(const c of cars){
      if(!c.human)continue
      const r=c.recovery
      if(!r)continue
      if(r.by!=null){
        const helper=cars[r.by]
        if(!down(c)||!able(helper)||helper.rescue?.reviving!==c.id||distance(c.walk,helper.walk)>reach)
          release(c,cars)
        else{
          helper.walk.yaw=bearing(helper.walk,c.walk)
          r.progress=c.walk.motion?0:min(1,r.progress+dt/1.5)
        }
      }
      if(r.truck)respond(c,cars,dt)
      if(r.progress===1&&down(c))revive(c,cars)
      if(!r.truck&&r.queued&&down(c)){
        r.queued=false
        dispatch(c,cars)
      }else if(r.truck)active.push(r.truck)
      else if(r.by==null)c.recovery=null
    }
  }
  function snapshot(c){
    const r=c.recovery
    if(!r)return null
    const q=n=>Math.round(n*1000)/1000
    const v=r.truck,m=v?.medic
    return {by:r.by,queued:!!r.queued,progress:q(r.progress),truck:v?{s:q(v.s),t:q(v.t),v:q(v.v),yaw:v.yaw,
      stage:v.stage,time:q(v.time),dir:v.dir,medic:m?{s:q(m.s),t:q(m.t),yaw:q(m.yaw),speed:m.speed,stride:q(m.stride),z:0}:null}:null}
  }
  return {nearest,reach,assist,interrupt,dispatch,step,snapshot,vehicles}
})()
