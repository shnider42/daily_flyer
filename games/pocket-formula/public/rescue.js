'use strict'

// One extinguisher per driver. Rescue links use the fixed race IDs, so the
// server can release the right driver even when someone leaves mid-drag.
const Rescue=(()=>{
  const {abs,atan2,hypot,min,max,sign,round}=Math
  const range=7,burst=.95
  const state=c=>c.rescue??={charge:1,spray:0,drag:null,by:null}
  const busy=c=>!!(c.rescue?.reviving!=null||c.rescue?.spray||c.rescue?.drag!=null||c.rescue?.by!=null)
  const walking=c=>c?.walk?.post&&!c.walk.hit&&!c.walk.jump&&!c.walk.safe&&
    !c.walk.kart&&!c.walk.scoot&&c.walk.ride==null&&!c.finished
  const field=cars=>typeof Kart==='undefined'?cars:Kart.field(cars)
  const distance=(a,b)=>TrackCrew.distance(a,b)
  const bearing=(from,to)=>atan2(to.t-from.t,roadGap(to,from))
  const wreck=b=>b.walk?.kart?b.kart:b
  const person=b=>b.rescue?.body||wreck(b)
  const reach=b=>b.rescue?.body?1.95:3.6

  function eligible(b){
    if(b.finished||b.pit||b.rescue?.by!=null||b.rescue?.safe||b.rescue?.absent)return false
    if(b.rescue?.body)return true
    // A Chaos pilot already has a walking actor and exits a wrecked kart as it stops.
    if(b.walk&&(!b.walk.kart||b.outing))return false
    const v=wreck(b)
    if(!v||!v.d.out||v.d.out==='Disconnected'||v.d.out==='Driver hit')return false
    if(v.isKart?!v.occupied||!Kart.stopped(v):!Foot.canExit(v))return false
    const d=v.d
    return !!(d.fire||d.blast||d.broken||d.body>=.55||d.out==='Engine fire'||d.tires.includes(1))
  }
  function nearest(c,cars){
    let result,dist=Infinity
    for(const b of cars){
      if(b===c||!eligible(b))continue
      const d=distance(c.walk,person(b))
      if(d<dist){dist=d;result=b}
    }
    return result
  }
  function fire(w,cars){
    let target,d=range
    for(const v of field(cars)){
      if(!v.d.fire||v.finished||v.z>1)continue
      const gap=distance(w,v)
      if(gap<=d){d=gap;target=v}
    }
    return target
  }
  function release(c,cars){
    const b=cars[c.rescue.drag]
    if(b?.rescue?.by===c.id)b.rescue.by=null
    c.rescue.drag=null
  }
  // Cancel any stale held axes from driving by only checking walking axes.
  // A human passenger can always take control by moving or pressing a key.
  function motion(c,input,action,cars){
    const r=c.rescue,x=input.walkX||0,y=input.walkY||0,mag=hypot(x,y)
    if(r.reviving!=null){
      if(!action&&mag<=.18)return {}
      Recovery.interrupt(c,cars)
      if(c.walk)TrackCrew.tell(c.walk,'Revive cancelled',1)
      return {walkX:x,walkY:y}
    }
    if(r.by!=null){
      if(!action&&mag<=.18)return {}
      const helper=cars[r.by]
      if(helper?.rescue?.drag===c.id)release(helper,cars)
      r.by=null
      if(c.walk)TrackCrew.tell(c.walk,'On your feet')
      return {walkX:x,walkY:y}
    }
    const drag=r.drag!=null,k=(drag?.44:.65)/max(1,mag)
    // Let the rescuer reach straight for the driver once the fire is out.
    if(action==='rescue'&&r.focus<0)r.spray=0
    return {walkX:k*x,walkY:k*y,action:action==='rescue'&&!r.spray?action:null}
  }

  // Find a free spot at the helper's feet, on the side of the wreck
  // they actually approached. Do not pull a driver through the cockpit.
  function extract(c,b,cars){
    const w=c.walk,v=wreck(b),r=state(c),patient=state(b)
    if(!patient.body){
      const ds=roadGap(v,w),dt=v.t-w.t,d=max(.01,hypot(ds,dt))
      let s=w.s,t=w.t
      for(const [along,side] of [[1.15,0],[.75,0],[.35,.8],[.35,-.8],[.35,0]]){
        const x=w.s+(along*ds-side*dt)/d,y=w.t+(along*dt+side*ds)/d
        if(abs(y)>Foot.wall(x,sign(y)||1)-.9||Foot.contact(x,y,cars))continue
        s=x;t=y;break
      }
      if(b.human){
        if(v.isKart)Kart.action(b,'kart',cars)
        else Foot.startOnFoot(b,cars)
        if(!b.walk||b.walk.kart)return TrackCrew.tell(w,'No room to get out')
        Object.assign(b.walk,{s,t,safe:false})
        TrackCrew.tell(b.walk,'#'+c.number+' has you · Move to stand')
      }else patient.body={s,t,yaw:0,z:0}
      patient.origin={s:v.s,t:v.t}
    }
    r.drag=b.id
    patient.by=c.id
    w.ttl=0
  }
  function act(c,action,cars){
    const w=c.walk
    if(!walking(c))return onFootTip(w)
    if(c.rescue?.by!=null||c.rescue?.spray)return
    if(c.rescue?.drag!=null){
      if(action==='rescue'){
        release(c,cars)
        TrackCrew.tell(w,'Driver released')
      }
      return
    }
    if(w.kit)return TrackCrew.tell(w,'Deliver your supplies first')
    const r=state(c)
    TrackCrew.cancel(w)
    w.dash=w.flag=0;w.hail=w.camera=false
    if(action==='spray'){
      if(r.charge<1/3-1e-6)return TrackCrew.tell(w,'Refill at a supply post')
      r.charge=max(0,r.charge-1/3)
      r.spray=burst;r.focus=0;r.yaw=w.yaw;r.range=range
      w.ttl=0
    }else if(action==='rescue'){
      const patient=typeof Recovery!=='undefined'&&Recovery.nearest(c,cars)
      if(patient&&Recovery.assist(c,patient))return
      const b=nearest(c,cars)
      if(patient&&(!b||distance(w,person(b))>reach(b)))return TrackCrew.tell(w,'Get closer to #'+patient.number)
      if(!b){
        const busy=typeof Recovery!=='undefined'&&Recovery.patients(cars).find(p=>
          Recovery.down(p)&&distance(w,p.walk)<=Recovery.reach&&(p.recovery?.by!=null||p.recovery?.truck?.stage==='carry'))
        return TrackCrew.tell(w,busy?'Already receiving aid · #'+busy.number:'No driver in reach')
      }
      if(distance(w,person(b))>reach(b))return TrackCrew.tell(w,'Move beside #'+b.number)
      extract(c,b,cars)
    }
  }
  function spray(c,cars,dt){
    const w=c.walk,r=c.rescue
    // One burst can earn credit for one fire. The wreck stays retired.
    const target=r.focus<0?null:fire(w,cars)
    if(target){
      r.yaw=bearing(w,target)
      r.range=distance(w,target)
      if(r.target!==target.id)r.focus=0
      r.target=target.id
      r.focus+=dt
      if(r.focus>=.55){
        target.d.fire=false
        r.focus=-1
        TrackCrew.award(c,3,'Fire out · #'+target.number)
      }
    }else if(r.focus>=0)r.focus=0
    w.yaw=r.yaw
    r.spray=max(0,r.spray-dt)
  }
  function rail(w){
    const side=sign(w.t)||1
    return Foot.refuge(w.s,side)?side:-side
  }
  function drag(c,cars){
    const b=cars[c.rescue.drag],p=b?.rescue,w=c.walk
    if(!walking(c)||p?.by!==c.id||p.absent||b.human&&!walking(b))return release(c,cars)
    const body=p.body||b.walk
    const gap=distance(w,body)
    // Move along a short tether. Release if a car splits the pair.
    if(gap>2.4)return release(c,cars)
    if(gap>1.15){
      const k=1-1.15/gap
      const s=body.s+roadGap(w,body)*k,t=body.t+(w.t-body.t)*k
      if(!Foot.contact(s,t,cars)){body.s=s;body.t=t}
    }
    body.yaw=bearing(body,w)
    w.yaw=bearing(w,body)
    const side=rail(w)
    if(Foot.wall(w.s,side)-side*w.t>1.95||distance(body,p.origin)<4)return
    const room=Foot.refuge(body.s,side)
    if(!room||Foot.wall(body.s,side)-side*body.t>3.4)return
    release(c,cars)
    p.safe=true
    if(typeof Feats!=='undefined')Feats.rescue(c,b)
    if(b.human){
      // Use the same rail vault and protected ledge as a regular runner.
      b.takeoff=side*body.t-Foot.wall(body.s,side)
      b.landing=min(1.5,room)
      body.jump=.001
      TrackCrew.tell(body,'Safe at the rail · #'+c.number)
    }else p.cross={start:body.t,end:side*(Foot.wall(body.s,side)+min(room,1.5)),progress:0}
    TrackCrew.award(c,6,'#'+b.number+' safe')
  }

  function step(cars,dt,inputs){
    for(const c of cars){
      if(c.human&&inputs?.[c.slot]?.disconnected){
        state(c).absent=true
        // A helper may have pressed Rescue on the disconnect tick.
        if(!c.walk?.hit)c.walk=null
      }
      const r=c.rescue
      if(!r)continue
      // The previous rescue shouldn't make a replacement vehicle immune.
      if(c.human&&r.safe&&(!c.walk||c.walk.kart)){
        r.safe=false
        r.origin=null
      }
      if(r.cross){
        const x=r.cross
        const u=x.progress=min(1,x.progress+dt/.62)
        r.body.t=x.start+(x.end-x.start)*u*u*(3-2*u)
        r.body.z=4*1.48*u*(1-u)
        if(u===1)delete r.cross
      }
      if(!walking(c)||r.absent){
        r.spray=0
        if(r.drag!=null)release(c,cars)
        if(r.by!=null&&!r.body)release(cars[r.by],cars)
        continue
      }
      if(r.reviving!=null)continue
      if(r.spray)spray(c,cars,dt)
      else if(r.drag!=null)drag(c,cars)
      else if(r.charge<1){
        const post=TrackCrew.nearestPost(c.walk,cars)
        if(post&&distance(c.walk,post)<=2.4){
          r.charge=min(1,r.charge+dt*.7)
          if(r.charge===1)TrackCrew.tell(c.walk,'Extinguisher full')
        }
      }
    }
  }
  function snapshot(c){
    const r=c.rescue
    if(!r)return null
    const q=n=>round(n*1000)/1000
    return {charge:q(r.charge),spray:q(r.spray),drag:r.drag,by:r.by,reviving:r.reviving??null,safe:!!r.safe,
      absent:!!r.absent,yaw:q(r.yaw||0),range:q(r.range||0),
      body:r.body?{s:q(r.body.s),t:q(r.body.t),yaw:q(r.body.yaw),z:q(r.body.z)}:null,
      origin:r.origin?{s:q(r.origin.s),t:q(r.origin.t)}:null}
  }
  function prompt(c,cars){
    const w=c.walk,r=c.rescue
    if(!w)return {spray:'',rescue:'',hint:''}
    const left=Math.floor((r?.charge??1)*3+.001)
    const helper=cars[r?.by],b=cars[r?.drag]||nearest(c,cars)
    const target=fire(w,cars)
    let hint=''
    const spray=r?.spray?'Spraying':!left?'Refill':target?'#'+target.number:left+(left===1?' burst':' bursts')
    const gap=b?distance(w,person(b)):Infinity
    if(typeof Recovery!=='undefined'&&walking(c)&&!w.kit&&!busy(c)){
      const patient=Recovery.nearest(c,cars)
      if(patient){
        const p=patient.walk,d=distance(w,p)
        const arrow='↑↗→↘↓↙←↖'[(round(bearing(w,p)*4/Math.PI)+8)%8]
        if(d<=Recovery.reach||(!b||gap>reach(b))&&d<=gap){
          const near=d<=Recovery.reach
          return {spray,revive:near,rescue:near?'#'+patient.number:arrow+' '+Math.ceil(d)+' m',
            hint:near?'Revive #'+patient.number:d<34?'#'+patient.number+' down · '+arrow+' '+Math.ceil(d)+' m':''}
        }
      }
    }
    const arrow=b?'↑↗→↘↓↙←↖'[(round(bearing(w,person(b))*4/Math.PI)+8)%8]:''
    const rescue=r?.drag!=null?'Release':helper?'Stand':!b?'Find wreck':
      gap<=reach(b)?'Pull #'+b.number:arrow+' '+Math.ceil(gap)+' m'
    if(helper)hint='#'+helper.number+' has you · Move to stand'
    else if(r?.drag!=null){
      const side=rail(w)
      const dist=Foot.wall(w.s,side)-side*w.t
      const away=b?.rescue?.origin&&roadGap(w,b.rescue.origin)<0?'↓':'↑'
      hint=dist<=1.95?'Pull '+away+' along the rail':
        'Drag #'+b.number+' to rail '+(side>0?'→ ':'← ')+Math.ceil(dist)+' m'
    }else if(r?.spray)hint='Spraying'+(target?' #'+target.number:'')
    else if(!walking(c)||w.kit||w.work||w.returning||w.hail)hint=''
    else if(target&&left)hint='Fire in range · #'+target.number
    else if(b&&gap<=reach(b))hint='Pull #'+b.number+' to the rail'
    else if(gap<=12)hint='Reach #'+b.number+' · '+rescue
    return {spray,rescue,hint}
  }
  function onFootTip(w){
    if(w?.safe)TrackCrew.tell(w,'Vault back to the track')
    else if(w?.scoot)TrackCrew.tell(w,'Dismount first')
  }

  // Solo practice reuses one existing grid slot. Never invent a driver
  // or change a completed result, a multiplayer room or a timed session.
  function drill(c,cars){
    if(busy(c)||timed||cars.filter(b=>b.human).length!==1)return
    const w=c.walk
    if(!walking(c))return onFootTip(w)
    if(w.kit)return TrackCrew.tell(w,'Deliver your supplies first')
    if(cars.some(b=>eligible(b)||b.d.fire||b.kart?.d.fire||b.rescue?.cross))
      return TrackCrew.tell(w,'Clear the current incident first')
    const b=cars.find(v=>!v.human&&!v.finished&&!v.pit&&!v.walk&&!v.temper&&!v.d.out)
    if(!b)return TrackCrew.tell(w,'No spare driver · Restart on foot')
    const side=sign(w.t)||1
    for(const ds of [-6,6,-10,10,-14,14]){
      const s=w.s+ds,t=side*min(max(abs(w.t),3),Foot.wall(s,side)-2.6)
      if(field(cars).some(v=>v!==b&&!v.finished&&distance({s,t},v)<6))continue
      Object.assign(b,{s,t,v:0,u:0,yaw:0,pedal:0,steer:0,engineOff:true,skating:null,slide:null,order:null})
      Object.assign(b.d,{out:'Engine fire',fire:true,engine:1})
      return TrackCrew.tell(w,'Drill · #'+b.number+' '+(ds>0?'↑ ':'↓ ')+abs(ds)+' m')
    }
    TrackCrew.tell(w,'Find a clear stretch for the drill')
  }
  return {eligible,busy,motion,act,step,snapshot,prompt,drill}
})()
