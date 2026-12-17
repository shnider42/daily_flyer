'use strict'

// Beach balls and ducklings are side games. Neither enters the car grid.
// The room runs the same fixed step as solo and owns all contact and scoring.
const Midway=(()=>{
  const {abs,min,max,hypot,sin,cos,PI,round}=Math
  const radius=.56,gravity=10
  const rail=w=>w.safe?Math.sign(w.t):0
  const available=c=>{
    const w=c.walk
    return w?.post&&!c.finished&&!w.hit&&!w.kart&&w.ride==null&&!w.kit&&!w.jump&&!w.scoot&&!w.camera
  }
  function partner(c,cars){
    for(const b of cars){
      if(b===c||!(b.human||b.kind&&(b.outing||b.walk?.outing))||!available(b)||b.walk.returning||b.walk.work||rail(b.walk)!==rail(c.walk))continue
      const d=TrackCrew.distance(b.walk,c.walk)
      if(d>=2&&d<=14)return b
    }
  }
  // Catch either ball on the way down. A short grace window lets a late
  // press redirect an automatic header without crediting a second return.
  function play(c,cars){
    const w=c.walk
    if(!available(c))return {label:'Beach ball',tip:w?.kit?'Hands full':'On foot',ready:false}
    const to=partner(c,cars)
    let wait=null
    for(const owner of cars){
      const b=owner.midway?.ball
      if(!b||b.park||b.rail!==rail(w))continue
      const d=TrackCrew.distance(w,b)
      if(d<2.3&&b.head===c.id&&b.age<.36&&to)
        return {label:'Pass back',tip:'#'+to.number,ready:true,ball:b,to,redirect:true}
      if(d<2.45&&b.rise<0&&b.z>.85&&b.z<3.55&&b.age>.45)
        return {label:to?'Pass':'Volley',tip:b.hits?'×'+b.hits:'Hit!',ready:true,ball:b,to}
      if((owner===c||b.target===c.id)&&b.age<1.95)wait=b
    }
    if(wait)return {label:'In play',tip:wait.hits?'×'+wait.hits:'Get under it',ready:false}
    return {label:'Beach ball',tip:to?'To #'+to.number:'Toss',ready:true,to}
  }
  function prompt(c,cars){
    const {label,tip,ready}=play(c,cars)
    return {label,tip,ready}
  }

  function parade(c){
    const m=c.midway??={},w=c.walk
    m.ttl=12
    if(m.ducks)return
    m.ducks=[1,2,3].map(i=>({s:w.s-i*1.6,t:w.t,dir:1}))
  }
  // A duck can roll a settled helmet home. The helmet stays a physical
  // object throughout, so the owner can grab it or a passing car can
  // kick it away. A blocked route pauses the delivery at the obstacle.
  function clear(s,t,side,cars){
    if(!side)return abs(t)<Foot.wall(s,Math.sign(t)||1)-.18&&!Foot.contact(s,t,cars)
    const gap=t*side-Foot.wall(s,side)
    return gap>=.18&&gap<=Foot.refuge(s,side)
  }
  function fetchHelmet(c,cars,dt){
    const w=c.walk,h=c.helmet,m=c.midway,d=m.ducks[0]
    if(!h||!w.thrown||w.jump||w.scoot||w.returning||h.z||h.rise||h.lock>0||
        hypot(h.v,h.u)>.35||rail(w)!==rail(h)||TrackCrew.distance(w,h)>14)return false
    const side=rail(w),gap=TrackCrew.distance(d,h)
    if(gap>.59&&(!m.towing||gap>1.41)){
      const k=min(5.8*dt,gap-.56)/gap
      const s=d.s+roadGap(h,d)*k,t=d.t+(h.t-d.t)*k
      if(clear(s,t,side,cars)){
        if(abs(h.t-d.t)>.1)d.dir=Math.sign(h.t-d.t)
        d.s=s;d.t=t
      }
      return true
    }
    if(!clear(h.s,h.t,side,cars))return true
    const left=TrackCrew.distance(h,w)
    if(left<1.73&&Helmet.pickup(c)){
      TrackCrew.tell(w,'Duck delivery · Helmet back',1.8)
      return false
    }
    // Take up the slack before rolling the helmet behind the duck.
    m.towing=true
    const k=min(1,5.2*dt/max(.01,TrackCrew.distance(d,w)))
    const s=roadGap(w,d)*k,t=(w.t-d.t)*k
    if(!clear(d.s+s,d.t+t,side,cars))return true
    h.v=h.u=h.spin=0
    if(gap>=1.29){
      const n=min(1,5.25*dt/gap)
      const a=roadGap(d,h)*n,b=(d.t-h.t)*n
      if(!clear(h.s+a,h.t+b,side,cars))return true
      h.s+=a;h.t+=b;h.angle+=hypot(a,b)/.31
    }
    if(abs(t)>.002)d.dir=Math.sign(t)
    d.s+=s;d.t+=t
    return true
  }
  function follow(c,cars,dt){
    const m=c.midway,w=c.walk
    if(!w||w.hit||w.kart||w.ride!=null||c.finished||(m.ttl-=dt)<=0){
      m.ducks=null;m.ttl=0;m.towing=false
      return
    }
    let lead=w
    const fetching=fetchHelmet(c,cars,dt)
    if(!fetching)m.towing=false
    for(const duck of m.ducks){
      // The other two stay with the runner during a delivery.
      if(fetching&&duck===m.ducks[0]){lead={s:w.s-1.53,t:w.t};continue}
      const idle=w.speed<.1
      const x=lead.t-duck.t,y=roadGap(lead,duck)-(idle?1.53:0),d=hypot(x,y)
      const rest=idle?0:1.53
      const k=d>rest?min(13*dt,(d-rest)*min(1,15*dt))/d:0
      duck.s+=y*k;duck.t+=x*k
      if(abs(x)>.16)duck.dir=Math.sign(x)
      lead=duck
    }
  }

  // Play to a nearby friend across the timing seam. A solo set travels
  // far enough to chase, steering along the rail when facing a close wall.
  function lob(b,c,to,head=false){
    const w=c.walk
    const flight=to?1.55:1.32
    b.comet=false
    if(to){
      b.v=roadGap(to.walk,b)/flight
      b.u=(to.walk.t-b.t)/flight
    }else{
      const reach=3+min(4,w.speed*.52)
      let ds=reach*cos(w.yaw),side=sin(w.yaw)<0?-1:1
      const room=b.rail?0:max(0,Foot.wall(b.s+ds,side)-side*w.t-.78)
      const across=side*min(room,abs(sin(w.yaw))*reach)
      if(abs(across)<1.6&&abs(ds)<2)ds=ds<-.1?-reach:reach
      b.v=(roadGap(w,b)+ds)/flight
      b.u=(w.t+across-b.t)/flight
    }
    b.rise=(2.16-b.z)/flight+.5*gravity*flight
    b.target=to?.id??null
    b.head=head?c.id:null
    b.last=c.id;b.age=0;b.pop++
    b.bounced=false
  }
  function rally(b,c,to,head=false){
    const pass=b.last!==c.id&&!b.bounced
    b.hits++
    lob(b,c,to,head)
    if(b.hits===3)parade(c)
    const kind=b.hits===3?'Duck parade!':pass?'One-two!':head?'Header!':'Volley!'
    TrackCrew.award(c,pass?2:1,kind+' ×'+b.hits)
  }
  function toss(c,cars){
    const p=play(c,cars),w=c.walk
    if(!p.ready)return
    if(p.redirect)return lob(p.ball,c,p.to)
    if(p.ball)return rally(p.ball,c,p.to)
    const m=c.midway??={}
    const b=m.ball={s:w.s,t:w.t,z:1.8,rail:rail(w),spin:0,pop:(m.ball?.pop||0),hits:0,lock:0}
    lob(b,c,p.to)
    TrackCrew.tell(w,p.to?'Pass to #'+p.to.number:'Run under it to head it!',1.6)
    if(p.to)TrackCrew.tell(p.to.walk,'Incoming! · Return the pass',1.55)
  }

  const active=k=>k?.comet&&k.occupied&&!k.d.out&&!k.burst&&!k.reboot&&!k.pilot
  const ballWall=(b,side)=>b.comet&&b.z>=1.4&&Kart.airLimit?Kart.airLimit(b.s,side):Foot.wall(b.s,side)
  // Serve into the pilot's path, carrying some of the car's momentum.
  // One ball per driver, whether it came from the cockpit or a hand.
  function serve(c){
    const k=c.kart
    if(!active(k)||k.serveWait)return
    const m=c.midway??={},ca=cos(k.yaw),sa=sin(k.yaw)
    // Park boost lifts faster. A shorter set lets a thumb move from
    // Serve to Boost or Flip before the nose clears the ball.
    const lead=k.park?2.5:3.7
    const s=k.s+lead*ca,t=k.t+lead*sa,side=Math.sign(t)||1
    const forward=k.reverse?0:k.v
    const speed=k.park?1.5+.95*forward:5+.84*forward
    const drift=k.park?k.u*.84:0
    const b=m.ball={s,t,z:k.z+(k.park?1.75:1.65),comet:true,
      v:ca*speed-sa*drift,u:sa*speed+ca*drift,rise:k.park?4.25+clamp(k.vz*.8,-6,9):7.65,
      age:0,rail:0,spin:0,lock:.14,
      hits:0,pop:(m.ball?.pop||0)+1,last:c.id,target:null,head:null,bounced:false}
    if(k.park){
      b.park=true
      parkEdges(b)
      b.z=max(b.z,Kart.floor(b.s,b.t)+radius)
    }else b.t=side*min(abs(t),ballWall(b,side)-radius)
    k.serveWait=2.5
  }

  function volley(b,k,pilot,x){
    // An off-centre strike sends the ball sideways. An ascending car
    // adds lift, while a descending car can drive a low, fast return.
    const ca=cos(k.yaw),sa=sin(k.yaw)
    // Park velocities and dodge direction are relative to the car.
    // Rotate both components into the horizontal frame only once.
    const dodge=k.flip>0?15:0
    const pace=(k.reverse?-1:1)*min(61,6+k.v*1.03)+dodge*(k.flipY||0)
    const across=clamp(x*5.2,-6,6)+(k.park?k.u:0)+dodge*(k.flipX||0)
    b.v=pace*ca-across*sa;b.u=pace*sa+across*ca
    b.rise=clamp(4+k.v*.075+k.vz*.52,2.6,9.2)+dodge*.17
    b.lock=.4;b.pop++;b.hits++;b.age=0
    b.last=pilot.id;b.target=b.head=null;b.bounced=false
    b.comet=true
    const aerial=k.z>(k.park?Kart.floor(k.s,k.t):0)+.75
    k.hits++
    if(aerial)k.aerials++
    TrackCrew.award(pilot,aerial?3:1,aerial?'Aerial!':'Volley!')
  }

  // A broad car hood bats a ball higher than a kart. This is a one-way
  // contact. We never write an impulse, damage or even a mark to the car.
  function deflect(b,v,pilot){
    if(!v||v.finished||v.pit)return false
    if(!!b.park!==!!v.park||(v.comet||b.park)&&!active(v))return false
    const speed=hypot(v.v,v.u)
    if(speed<3&&!(v.comet&&(abs(v.vz)>1||v.flip>0)))return false
    const s=b.park?b.s-v.s:roadGap(b,v),t=b.t-v.t
    if(abs(s)>5||abs(t)>5)return false
    const ca=cos(v.yaw),sa=sin(v.yaw),x=t*ca-s*sa,h=contactHull(v)
    if(abs(s*ca+t*sa-h.offset)>h.length+radius||abs(x)>h.width+radius)return false
    const z=v.z||0,top=z+Kart.roof(v)+radius
    if(b.z<z-radius||b.z>top||v.breaks?.[0]?.roll&&Damage.roll(v)?.lift>top)return false
    if(v.comet){
      volley(b,v,pilot,x)
      return true
    }
    b.z=top;b.rise=min(9,4+speed*.085)
    b.v=(ca<0?-1:1)*min(12,3+speed*.19)
    b.u=(x<0?-1:1)*(v.isKart?3:5)
    b.lock=.4;b.pop++;b.target=null
    return true
  }
  // The park has its own world coordinates and four solid edges. No lap
  // wrap, rails, track cars or automatic headers exist here.
  function parkEdges(b){
    const end=Kart.parkS-radius,side=Kart.parkT-radius
    if(abs(b.s)>end){
      b.s=Math.sign(b.s)*end
      if(b.v*b.s>0){b.v*=-.82;b.pop++}
    }
    if(abs(b.t)>side){
      b.t=Math.sign(b.t)*side
      if(b.u*b.t>0){b.u*=-.82;b.pop++}
    }
  }
  function parkBounce(b,cars){
    parkEdges(b)
    const ramp=Freeride.ramp(b.s,b.t)
    let floor=Freeride.level(ramp,b.s,b.t)
    if(ramp&&b.z+.3<floor){
      // A low shot into a vertical ramp face rebounds on the incoming
      // side instead of appearing on the deck several metres above it.
      const c=cos(ramp.yaw),d=sin(ramp.yaw),x=b.s-ramp.s,y=b.t-ramp.t
      const back=ramp.length*.5-(x*c+y*d),cross=y*c-x*d,side=ramp.width*.5-abs(cross)
      const nx=back<side?c:-d*Math.sign(cross),ny=back<side?d:c*Math.sign(cross)
      const push=min(back,side)+radius,impact=-(b.v*nx+b.u*ny)
      b.s+=nx*push;b.t+=ny*push
      if(impact>0){
        b.v+=1.8*impact*nx;b.u+=1.8*impact*ny
        if(impact>2)b.pop++
      }
      floor=0
    }
    if(b.z<floor+radius){
      b.z=floor+radius
      // Resolve against the inclined normal. Retain 80% of tangential
      // velocity and 68% of the incoming normal speed on the rebound.
      const slope=floor>0?ramp.h/ramp.length:0
      const ds=slope&&slope*cos(ramp.yaw),dt=slope&&slope*sin(ramp.yaw)
      const approach=(ds*b.v+dt*b.u-b.rise)/(1+ds*ds+dt*dt)
      if(approach>0){
        b.v=.8*b.v-1.48*approach*ds
        b.u=.8*b.u-1.48*approach*dt
        b.rise=.8*b.rise+1.48*approach
        if(approach>2)b.pop++
        b.bounced=true;b.hits=0
      }
    }
    if(!b.lock)for(const c of cars)if(c.kart?.park&&deflect(b,c.kart,c))break
  }
  function bounce(b,cars,dt){
    b.age+=dt;b.lock=max(0,b.lock-dt)
    b.spin+=dt*(2.4+hypot(b.v,b.u)*.44)
    b.s+=b.v*dt;b.t+=b.u*dt
    b.z+=dt*(b.rise-.5*gravity*dt)
    b.rise-=gravity*dt
    if(b.park)return parkBounce(b,cars)
    const side=b.rail||Math.sign(b.t)||1,wall=ballWall(b,side)
    const lo=b.rail?wall+.42:-Infinity
    const hi=b.rail?wall+max(.84,Foot.refuge(b.s,side))-.42:wall-radius
    const t=side*b.t
    if(t>hi||t<lo){
      b.t=side*(t>hi?hi:lo)
      b.u=side*(t>hi?-1:1)*abs(b.u)*.8
    }
    if(!b.rail&&!b.lock){
      for(const v of cars)if((b.z<2.1&&deflect(b,v))||(v.kart&&deflect(b,v.kart,v)))break
    }
    if(b.rise<0&&b.z<=2.16&&b.z>=1.75){
      for(const c of cars){
        if(!available(c)||c.walk.work||c.walk.returning||rail(c.walk)!==b.rail)continue
        if(TrackCrew.distance(c.walk,b)>.98||b.head!=null&&b.head!==c.id&&c.walk.speed<.1)continue
        // No idle ping-pong between two stationary players. A header
        // lobs ahead of the runner, while a deliberate tap passes back.
        rally(b,c,null,true)
        return
      }
    }
    if(b.z<radius){
      b.z=radius;b.rise*=-.61
      if(b.rise>1.4)b.pop++
      b.v*=.74;b.u*=.74
      b.bounced=true;b.hits=0;b.target=null
    }
  }
  function step(cars,dt){
    for(const c of cars){
      if(!c.human&&!(c.kind&&(c.outing||c.midway)))continue
      if(c.finished){c.midway=null;continue}
      if(c.walk&&!c.walk.hit&&c.crew?.hits>(c.midway?.bullseyes||0)){
        parade(c)
        c.midway.bullseyes=c.crew.hits
      }
      const m=c.midway
      if(!m)continue
      if(m.ducks)follow(c,cars,dt)
      if(m.ball){
        bounce(m.ball,cars,dt)
        if(m.ball.age>7)m.ball=null
      }
    }
  }
  const q=n=>round(n*100)/100
  function snapshot(c){
    const m=c.midway,b=m?.ball
    if(!b&&!m?.ducks)return null
    return {
      ball:b?{s:q(b.s),t:q(b.t),z:q(b.z),spin:q(b.spin),age:q(b.age),rise:q(b.rise),
        hits:b.hits,pop:b.pop,rail:b.rail,last:b.last,head:b.head,target:b.target,...(b.park?{park:true}:{})}:null,
      ttl:q(m.ttl||0),towing:!!m.towing,ducks:m.ducks?.map(d=>({s:q(d.s),t:q(d.t),dir:d.dir}))||null
    }
  }

  const ink='#111727',white='#fffbed'
  function oval(g,color,x,y,w,h){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,2*PI);g.fill()
  }
  function place(cam,p){
    if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,p.s))return
    const at=ground(cam,point(p.s,p.t))
    if(!at||at.k<2.5)return
    const {x,y,k}=at
    if(x< -2*k||x>W+2*k||y< -2*k||y>H+9*k)return
    return at
  }
  function beachBall(g,b,cam){
    const p=place(cam,b)
    if(!p)return
    const {k,x,y}=p
    g.save()
    g.setTransform(D*k,0,0,D*k,D*x,D*y)
    g.globalAlpha=min(1,(7-b.age)*2)
    // The shadow always rests on the road. The dashed ring tightens as
    // the ball comes back into reach, including in flat overhead view.
    g.save()
    g.scale(1,cam.cr)
    oval(g,'#08152688',0,.04,.54,.52)
    if(b.rise<0&&b.z>1.55){
      const r=.77+.14*(b.z-1.55)
      g.lineWidth=.095
      g.strokeStyle=b.z<3.55?'#d8ff43':'#99e6ff'
      for(let i=0;i<4;i++){
        g.beginPath();g.arc(0,0,r,.2,1.22);g.stroke();g.rotate(PI/2)
      }
    }
    g.restore()
    const lift=b.z*cam.cr/cam.f,scale=1/max(.35,1-k*lift)
    g.translate(scale*lift*(x-cam.x),scale*(lift*(y-cam.y)-b.z*cam.sr))
    g.scale(scale,scale)
    paintBall(g,b)
    g.restore()
  }
  function paintBall(g,b){
    oval(g,ink,0,0,.62,.62)
    oval(g,white,0,0,radius,radius)
    g.save()
    g.rotate(b.spin)
    // Three curved panels converge on the valve, leaving white stripes.
    const px=.19*cos(.6*b.spin),py=.13*sin(.6*b.spin)
    for(const [i,paint] of ['#ff4053','#ffbb17','#1fc2ed'].entries()){
      const a=i*PI*2/3,d=a+PI/3
      g.fillStyle=paint
      g.beginPath();g.moveTo(px,py)
      g.quadraticCurveTo(px+.2*cos(a),py+.2*sin(a),radius*cos(a),radius*sin(a))
      g.arc(0,0,radius,a,d)
      g.quadraticCurveTo(px+.2*cos(d),py+.2*sin(d),px,py)
      g.fill()
    }
    oval(g,white,px,py,.086,.086)
    oval(g,'#d8e2ed',px,py,.047,.047)
    g.restore()
    g.fillStyle='#09274e45'
    g.beginPath();g.arc(0,0,radius,-.35,2.57)
    g.quadraticCurveTo(.22,.52,radius*cos(-.35),radius*sin(-.35));g.fill()
    oval(g,'#ffffffbc',-.19,-.33,.133,.064)
    oval(g,white,-.36,-.22,.048,.045)
  }
  function duck(g,d,cam,t,i,c){
    const p=place(cam,d)
    if(!p)return
    const {k,x,y}=p,m=c.midway
    const bob=sin(13*t-1.75*i),size=1.08-i*.07
    g.save()
    if(!i&&m.towing&&c.helmet){
      const a=place(cam,c.helmet)
      if(a){
        g.setTransform(D,0,0,D,0,0)
        g.strokeStyle='#fff3ac';g.lineWidth=max(.8,k*.035)
        g.beginPath();g.moveTo(x,y-.14*k);g.lineTo(a.x,a.y-.13*a.k);g.stroke()
      }
    }
    g.setTransform(D*k,0,0,D*k,D*x,D*y)
    g.globalAlpha=min(1,m.ttl*2,max(0,(12-m.ttl-.08*i)*4))
    oval(g,'#0a112978',0,.035,.45,.34*cam.cr)
    g.translate(0,-.15-.12*abs(bob))
    g.scale(d.dir*size,size);g.rotate(.12*bob)
    // Orange feet, swept tail, amber belly and a tiny matching race cap.
    for(const side of [-1,1])oval(g,'#ff7016',.14*side+.06,.17+side*bob*.066,.116,.072)
    oval(g,ink,-.31,-.1,.14,.15)
    oval(g,ink,-.05,-.032,.399,.275)
    oval(g,'#ffae09',-.05,-.032,.346,.222)
    oval(g,'#ffe13f',-.31,-.1,.088,.105)
    oval(g,'#ffe13f',-.05,-.07,.338,.186)
    oval(g,'#ffac09',-.107,-.031,.17,.109)
    oval(g,'#fff766',-.115,-.064,.162,.08)
    oval(g,ink,.13,-.281,.278,.264)
    oval(g,'#ffe13f',.13,-.281,.225,.216)
    oval(g,ink,.359,-.21,.155,.1)
    oval(g,'#ff7510',.359,-.21,.124,.062)
    oval(g,ink,.219,-.325,.053,.063)
    oval(g,white,.232,-.345,.02,.022)
    if(!i){
      oval(g,ink,.106,-.51,.23,.115)
      oval(g,c.color,.106,-.51,.187,.072)
      oval(g,ink,.231,-.46,.208,.043)
      oval(g,white,.231,-.46,.175,.019)
    }
    g.restore()
  }
  function draw(g,cars,me,time,cam){
    for(const c of cars){
      const m=c.midway
      if(!m)continue
      if(m.ducks)for(let i=m.ducks.length-1;i>=0;i--)duck(g,m.ducks[i],cam,time,i,c)
      if(m.ball&&!m.ball.park)beachBall(g,m.ball,cam)
    }
  }
  return {toss,serve,step,draw,snapshot,prompt,paintBall}
})()
