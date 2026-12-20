'use strict'

// One arcade power-up per driver. Cooldown and the moving star stay with
// the grid slot when the runner gets back into a car or changes vehicles.
const Rockets=(()=>{
  const cooldown=4,duration=1.3,speed=76,fade=.65
  const busy=c=>typeof Rescue!=='undefined'&&Rescue.busy(c)
  function ready(c){
    const w=c.walk
    return !!(w?.post&&(c.human||c.kind&&c.outing)&&!c.finished&&!c.rescue?.absent&&!timed&&!c.rockets?.wait&&
      !w.hit&&!w.shield&&!w.safe&&!w.jump&&!w.kart&&!w.scoot&&!w.camera&&w.ride==null&&!w.kit&&!busy(c))
  }
  function prompt(c){
    if(c.rockets?.wait)return (Math.ceil(c.rockets.wait*10)/10).toFixed(1)+' s'
    if(c.walk?.shield)return 'Protected'
    if(c.walk?.safe)return 'Jump back'
    if(c.walk?.kit||busy(c))return 'Hands full'
    return ready(c)?'Face & fire':'On foot'
  }
  function act(c,cars){
    const w=c.walk
    if(!ready(c)){
      if(w?.post&&!w.hit&&!w.kart&&w.ride==null)TrackCrew.tell(w,prompt(c),.8)
      return
    }
    TrackCrew.cancel(w)
    w.instrument=null;w.dash=w.flag=0;w.hail=false
    c.rockets={s:w.s,t:w.t,yaw:w.yaw,age:0,pop:-1,wait:cooldown}
    TrackCrew.tell(w,'Rocket away!',.85)
  }

  // The star follows the same local road axes as the runner. The drawing
  // and simulation share this function, including on tight bends.
  function advance(r,step){
    r.s+=cos(r.yaw)*step/max(.55,1-r.t*at(r.s).k)
    r.t+=sin(r.yaw)*step
    const side=r.t<0?-1:1,limit=Foot.wall(r.s,side)-.15
    if(abs(r.t)<limit)return false
    r.t=side*limit
    return true
  }
  function exposed(b){
    const w=b.walk
    return w&&!b.finished&&!b.rescue?.absent&&!w.hit&&!w.shield&&!w.safe&&!w.jump&&!w.kart&&w.ride==null
  }
  // A short wrapped broad phase keeps cars on other sections (including
  // the bridge at Suzuka) out of the check. Reuse the current, possibly
  // broken hull rather than treating a full car and a kart as the same.
  function body(owner,b,r,p){
    if(b===owner||b.ownerId===owner.id||b.finished||b.pit||b.burst||b.z>1.5||
       abs(roadGap(b,r))>16||abs(b.t-r.t)>9||b.breaks?.[0]?.roll&&Damage.roll(b)?.lift>1.5)return
    const box=footprint(b)
    if(abs(p.height-box.p.height)>3)return
    const {x,y,h}=box,dx=p.x-box.p.x,dy=p.y-box.p.y
    const along=dx*x+dy*y-h.offset,across=dy*x-dx*y
    const gap=hypot(max(0,abs(along)-h.length),max(0,abs(across)-h.width))
    return {box,dx,dy,gap}
  }
  function burst(owner,r,cars,field,p,direct){
    r.pop=0
    for(const b of field){
      if(b.isPolice&&b.officer&&TrackCrew.distance(b.officer,r)<3.2)Police.hurt(b,1,owner,true)
      if(b.isMedic&&b.medic&&TrackCrew.distance(b.medic,r)<3.2)Recovery.hurtMedic(b,1,owner)
      if(b.isMedic&&b.partner&&TrackCrew.distance(b.partner,r)<3.2)Recovery.hurtMedic(b,1,owner,b.partner)
      const contact=body(owner,b,r,p)
      if(!contact||contact.gap>=4.5)continue
      if(b.isPolice){Police.hurt(b,b===direct?1:1-contact.gap/4.5,owner);continue}
      if(owner.law)Police.witness(owner,b)
      if(b.isMedic){Recovery.hurt(b,b===direct?1:1-contact.gap/4.5,owner);continue}
      const {box,dx,dy,gap}=contact
      const d=hypot(dx,dy)
      const nx=d>.01?dx/d:-cos(p.a+r.yaw),ny=d>.01?dy/d:-sin(p.a+r.yaw)
      const fixed=b.walk||!b.isKart&&b.d.out&&!b.v
      const force=b===direct?65:23*(1-gap/4.5)
      // One ordinary contact per car, even if the blast hangs over it.
      // This preserves the Basic caps and the existing kart/Comet rules.
      if(b===direct&&!b.human&&!b.d.out&&typeof Temper!=='undefined')Temper.provoke(b,owner)
      const before=b.d.out
      bump(box,nx,ny,dx,dy,force,true,fixed)
      if(typeof Feats!=='undefined')Feats.impact(owner,b,before)
    }
    if(mixedSeries)for(const b of Recovery.extras(cars)){
      if(exposed(b)&&TrackCrew.distance(b.walk,r)<=3.2)Foot.knock(b,cars,r)
    }
    for(const b of cars){
      if(exposed(b)&&TrackCrew.distance(b.walk,r)<=3.2)Foot.knock(b,cars,r)
    }
    if(exposed(owner)&&direct)TrackCrew.tell(owner.walk,'Rocket · #'+direct.number,1.35)
  }
  function step(cars,dt){
    for(const c of cars){
      const r=c.rockets
      if(!r)continue
      r.wait-=dt
      if(r.wait<=1e-6||c.rescue?.absent||c.d.out==='Disconnected'){
        c.rockets=null
        continue
      }
      if(r.pop>=fade)continue
      r.age+=dt
      if(r.pop>=0){r.pop+=dt;continue}
      const wall=advance(r,speed*dt)
      const p=point(r.s,r.t),field=mixedSeries?Combat.field(cars):typeof Kart==='undefined'?cars:Kart.field(cars)
      const direct=field.find(b=>body(c,b,r,p)?.gap<=.3)
      const air=c.law&&Police.air(cars).find(v=>TrackCrew.distance(v,r)<1.7)
      if(air)Police.hurt(air,1,c)
      if(direct||air||wall||r.age>=duration||mixedSeries&&field.some(v=>
        (v.officer||v.medic)&&TrackCrew.distance(v.officer||v.medic,r)<.8||v.partner&&TrackCrew.distance(v.partner,r)<.8)||
         mixedSeries&&Recovery.extras(cars).some(b=>exposed(b)&&TrackCrew.distance(b.walk,r)<.8)||
         cars.some(b=>b!==c&&exposed(b)&&TrackCrew.distance(b.walk,r)<.8)){
        burst(c,r,cars,field,p,direct)
      }
    }
  }
  const q=n=>Math.round(n*1000)/1000
  function snapshot(c){
    const r=c.rockets
    if(!r)return null
    if(r.pop>=fade)return {wait:q(r.wait)}
    return {wait:q(r.wait),s:q(r.s),t:q(r.t),yaw:q(r.yaw),age:q(r.age),pop:q(r.pop)}
  }
  return {act,step,prompt,ready,snapshot,advance,fade,speed}
})()
