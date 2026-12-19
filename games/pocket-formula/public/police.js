'use strict'

// A call summons a neutral patrol to a location. Offences belong to the
// actual driver, even after stealing a vehicle or leaving the original one.
const Police=(()=>{
  const {min,max,abs,round,cos,sin}=Math
  const q=x=>round(x*1000)/1000
  const levels=['Clear','Patrol in pursuit','Interceptors','Shots fired','Air support','Tanks deployed','Roadblocks ahead']
  const roles={patrol:1,interceptor:2,heli:4,tank:5,block:6}
  const callSeconds=60,watchSeconds=15,quietSeconds=30,fadeSeconds=18
  const vehicle=c=>c.walk?.kart?c.kart:c.walk||c
  const patrol=l=>l.units.find(u=>u.role==='patrol'&&u.wreck<0&&!u.d.out)
  const distance=TrackCrew.distance
  let grid,ground=[],flying=[],serial=0
  const vehicles=cars=>grid===cars?ground:[]
  const air=cars=>grid===cars?flying:[]
  function reset(cars){
    grid=cars;ground=[];flying=[];serial=0
    for(const c of cars)if(c.kind)c.law={stars:0,units:[],wait:0,held:false,seen:false,
      fade:0,ttl:0,notice:'',lock:0,quiet:0,down:0,spawn:0}
  }
  function radio(law,notice){
    law.notice=notice;law.ttl=2.6
  }
  function canCall(c){
    return !!(c.law&&c.kind&&!c.finished&&!c.rescue?.absent&&c.law.wait<=0&&count<=0)
  }
  function summon(c,role,cars,neutral=false){
    // Cap additional AI pursuit traffic globally. Player dispatch and
    // all six player escalation levels always keep their own capacity.
    if(!c.human&&cars.reduce((n,b)=>n+(!b.human&&b.law?b.law.units.length:0),0)>=3)return
    const a=vehicle(c),law=c.law
    const block=role==='block',heli=role==='heli',tank=role==='tank'
    const side=(a.t<0?-1:1)*(role==='interceptor'?-1:1)
    const advance=block?max(34,(a.v||0)*2.3):neutral?-28:heli?-14:tank&&!law.escape?46:-25
    let s=a.s+advance,t
    // Never materialise a barricade on a player, crew or pile-up. Alternate
    // lanes before moving further away from the point of interception.
    const obstacles=Combat.field(cars)
    let found=false
    for(let i=0;i<10;i++){
      const edge=Foot.wall(s,side)-3
      t=side*max(0,min(edge,block?abs(a.t):i%2?2:5.4))
      if(heli||!obstacles.some(b=>!b.finished&&(abs(roadGap({s},b))<7&&abs(b.t-t)<4||
        b.walk&&distance(b.walk,{s,t})<5))){found=true;break}
      if(block||i%2)s+=advance<0?-8:8
    }
    if(!found)return
    const v={id:200+(serial++),isPolice:true,role,age:0,wreck:-1,officer:null,shot:null,
      hp:1,wait:neutral?3:1.4,round:0,stock:true,color:'#144793',accent:'#f6f8f8',number:'PD',
      parked:block,goal:{s:a.s,t:a.t},s,t,yaw:0,v:block?0:neutral?13:min(65,(a.v||0)+8),u:0,
      z:heli?9:0,steer:0,impact:0,retired:0,wallLock:0,slick:0,
      neutralUntil:neutral?callSeconds:0,watch:false}
    if(block||tank)v.hull={length:block?1:3,width:block?2.6:1.5,offset:0}
    Damage.init(v,'basic',c.d.random)
    Strategy.fit(v,'medium')
    law.units.push(v)
    if(heli)flying.push(v)
    else ground.push(v)
    return v
  }
  function call(c,cars){
    if(!canCall(c))return false
    const l=c.law
    if(!l.stars){
      // A repeat call can renew the response or move it to a new scene.
      // Only release a distant crew once dispatch has found an open lane.
      const v=patrol(l)
      const a=vehicle(c)
      if(v&&distance(v,a)<80){
        v.goal={s:a.s,t:a.t};v.neutralUntil=v.age+callSeconds;v.watch=false
      }else{
        if(!summon(c,'patrol',cars,true))return false
        if(v){retire(v);l.units.splice(l.units.indexOf(v),1)}
      }
    }
    l.wait=30
    radio(l,l.stars?'Dispatch has your location':'Patrol en route')
    if(l.stars){l.quiet=0;l.spawn=0;l.fade=fadeSeconds}
    return true
  }
  function provoke(c,amount=1){
    const l=c?.law
    if(!l||c.finished||c.walk?.hit||c.rescue?.absent)return
    l.quiet=0;l.fade=fadeSeconds
    if(l.lock)return
    l.lock=.78
    const previous=l.stars
    l.stars=min(6,l.stars+amount)
    if(previous!==l.stars){radio(l,levels[l.stars]);l.spawn=0}
  }
  function witness(c,b){
    if(!c?.law||b===c||b.ownerId===c.id||b.isPolice)return
    const a=vehicle(c)
    if(ground.some(v=>v.wreck<0&&v.role!=='block'&&distance(v.officer||v,a)<48)||
       flying.some(v=>v.wreck<0&&distance(v,a)<80))provoke(c)
  }
  function disable(v){
    if(v.wreck>=0)return
    v.wreck=0;v.parked=true;v.v=v.u=0;v.shot=null
    v.d.out='Disabled'
  }
  function hurt(v,power,c,officer=false){
    if(v.wreck>=0||power<=0)return
    provoke(c)
    const m=v.officer
    if(officer&&m&&!m.hit){
      m.injury=(m.injury||0)+power
      if(m.injury>=.3){
        Foot.knock({id:v.id,d:{out:'Officer down'},walk:m},grid,c?vehicle(c):v)
        disable(v)
      }
      return
    }
    v.hp=max(0,v.hp-power*(v.role==='tank'?.38:v.role==='interceptor'?.8:1))
    v.impact=max(v.impact,power)
    if(!v.hp){
      disable(v)
      if(typeof Feats!=='undefined')Feats.impact(c,v)
    }
  }
  function contact(v,b,speed,nx,ny,cars){
    if(v.wreck>=0)return
    const owner=b.isKart&&b.occupied?cars[b.ownerId]:b
    const a=point(b.s).a
    const along=(b.reverse?-1:1)*b.v*cos(b.yaw)
    const driving=(along*cos(a)-b.u*sin(a))*nx+(along*sin(a)+b.u*cos(a))*ny
    // Being struck from behind by a pursuit vehicle is not an offence.
    hurt(v,min(1,speed/48),driving>5&&!b.walk?owner:null)
  }
  function visible(c,v){
    const a=vehicle(c)
    if(c.walk?.safe||c.walk?.gust||c.walk?.hit||c.kart?.park&&c.walk?.kart||c.pit)return false
    return v.wreck<0&&v.role!=='block'&&distance(v.officer||v,a)<(v.role==='heli'?94:51)
  }
  function fire(v,c,cars){
    const a=vehicle(c),src=v.officer||v,stars=c.law.stars
    const tank=v.role==='tank',heli=v.role==='heli',d=distance(src,a)
    if(c.law.escape&&!c.walk&&(c.v<6||c.law.volley>0))return
    if(v.wait>0||stars<3||!visible(c,v)||d>(tank?46:heli?62:36)||a.shield||a.jump||a.hit||a.ride!=null)return
    // Give riders a chance to dodge. Long-range misses alternate sides.
    const serial=++v.round
    const miss=(serial+v.id)%5===0||((a.v||0)>28||a.speed>4)&&serial%3===1
    const t=a.t+(miss?(serial%2?3:-3):0)
    const type=tank?'shell':heli?'machine':'pistol'
    v.shot={s:q(src.s),t:q(src.t),endS:q(src.s+roadGap(a,src)),endT:q(t),age:0,type,serial,hit:!miss}
    v.wait=tank?3.6:heli?1.65:2.85-stars*.23
    if(miss)return
    if(c.walk&&!c.walk.kart)Foot.knock(c,cars,src)
    else if(!a.d.out){
      // A compulsory pursuit lasts up to an entire mountain circuit.
      // Give drivers room to dodge sustained fire, even on a slower ride.
      if(c.law.escape&&!c.walk)c.law.volley=L/(12*max(17,c.v))
      const power=c.law.escape?(tank?.19:heli?.055:.07):tank?1:heli?.1:.14
      Combat.damage(a,power,v,src)
    }
  }
  // On a clean escape the last cruiser watches the area. Give a moving
  // patrol braking room, and keep a dismounted officer where they stopped.
  function standDown(l){
    l.seen=false
    const v=patrol(l)
    if(!v)return
    v.watch=true;v.neutralUntil=v.age+watchSeconds;v.shot=null
    v.goal=v.officer?{s:v.officer.s,t:v.officer.t}:
      {s:v.s+12+v.v*abs(v.v)/46,t:v.t<0?-9:9}
  }
  function tick(v,c,cars,dt){
    v.age+=dt
    if(v.shot&&(v.shot.age+=dt)>.15)v.shot=null
    if(v.wreck>=0){
      v.wreck+=dt
      if(v.officer?.hit)Foot.step({id:v.id,d:{out:'Officer down'},walk:v.officer},dt,{},cars)
      return v.wreck<4
    }
    if(v.d.out){disable(v);return true}
    const l=c.law
    if(l.stars){
      if(roles[v.role]>l.stars)return false
      v.neutralUntil=0;v.watch=false
      const gap=roadGap(vehicle(c),v)
      if(v.role==='block'?(gap>16||v.age>15):abs(gap)>220)return false
    }else if(v.age>=v.neutralUntil)return false // Neutral calls stay at the scene even if the caller leaves.
    v.impact=max(0,v.impact-dt*2);v.wait=max(0,v.wait-dt)
    if(!v.hull&&v.role!=='heli'){
      const grip=Damage.step(v,dt,v.parked?0:.8)
      v.cap=max(9,98*grip.power*grip.grip)
      v.d.events.length=0
      if(v.skating){
        const prev=v.v
        v.v=max(0,v.v-12*dt)
        advanceSlide(v,dt,0,-.6,grip.grip,prev,at(v.s))
        if(v.v<3)v.skating=null
        return true
      }
    }
    Pursuit.step(v,c,cars,dt)
    if(v.officer&&!v.officer.hit){
      const body=Foot.contact(v.officer.s,v.officer.t,cars)
      if(body&&body!=='blocked'&&body.c!==v){
        const b=body.c
        hurt(v,1,b.isKart?cars[b.ownerId]:b,true)
      }
    }
    if(v.role!=='block'&&v.wreck<0)fire(v,c,cars)
    return true
  }
  function retire(v){
    const list=v.role==='heli'?flying:ground,index=list.indexOf(v)
    if(index>=0)list.splice(index,1)
    for(const key of contacts)if(Math.floor(key/1048576)===v.id||key%1048576===v.id)contacts.delete(key)
  }
  function step(cars,dt,inputs,local){
    // Pursue the front of the AI pack with the existing shared allocation
    // of three units. Never spawn a full chase around every car on a grid.
    let front
    if(cars[0]?.law?.escape)for(const c of cars){
      if(c.human||c.finished||c.d.out||c.walk||c.rescue?.absent)continue
      if(!front||c.s>front.s)front=c
    }
    for(const c of cars){
      const l=c.law
      if(!l)continue
      if(l.escape>l.stars&&!c.finished&&!c.d.out&&!c.walk?.hit&&!c.rescue?.absent){
        l.stars=l.escape;l.spawn=0
        radio(l,levels[l.stars])
      }
      const pressed=!!(c.human?(inputs?inputs[c.slot]:local):c.walk?c.outing?.drive:c.tactics?.input)?.police
      if(l.wait)l.wait=max(0,l.wait-dt)
      if(l.lock)l.lock=max(0,l.lock-dt)
      if(l.blockWait)l.blockWait=max(0,l.blockWait-dt)
      if(l.volley)l.volley=max(0,l.volley-dt)
      if(pressed&&!l.held)call(c,cars)
      l.held=pressed
      if(!l.units.length&&!l.stars&&!l.ttl)continue
      l.ttl=max(0,l.ttl-dt);l.spawn=max(0,l.spawn-dt)
      if(c.finished||c.rescue?.absent||l.escape&&c.d.out&&!c.walk){
        for(const v of l.units)retire(v)
        l.units.length=l.stars=l.ttl=0;continue
      }
      if(l.stars){
        l.quiet+=dt
        l.down=c.walk?.hit?l.down+dt:0
        l.seen=l.units.some(v=>visible(c,v))
        // Breaking sight is fastest. Surviving without further offences
        // also lets a trapped driver eventually lose the pursuit.
        if(l.down>=2.5){l.stars=0;l.down=0;l.fade=0;l.seen=false;radio(l,'Pursuit ended')}
        else if(l.escape>=l.stars)l.fade=0
        else{
          if(!l.seen||l.quiet>quietSeconds)l.fade=max(0,l.fade-dt)
          else l.fade=fadeSeconds
          if(!l.fade){
            l.stars--;l.fade=l.stars?fadeSeconds:0;l.quiet=0
            if(!l.stars)standDown(l)
            radio(l,l.stars?'Lost a star':'All clear')
          }
        }
        if(l.stars&&!l.spawn&&!c.walk?.hit&&(!l.escape||c.human||c===front)){
          for(const role in roles){
            if(roles[role]>l.stars||l.units.some(v=>v.role===role))continue
            if(l.escape&&role==='block'&&(l.blockWait||c.v<9||c.walk||L-c.s<max(50,c.v*2.5)))continue
            const sent=summon(c,role,cars)
            if(sent&&l.escape&&role==='block')l.blockWait=13
            l.spawn=sent?.6:.35
            break
          }
        }
      }
      for(let i=l.units.length-1;i>=0;i--){
        const v=l.units[i]
        if(tick(v,c,cars,dt))continue
        retire(v);l.units.splice(i,1)
      }
    }
  }
  function snapshot(c){
    const l=c.law
    return {stars:l.stars,wait:q(l.wait),fade:q(l.fade),seen:l.seen,notice:l.notice,ttl:q(l.ttl),
      units:l.units.map(v=>({id:v.id,role:v.role,s:q(v.s),t:q(v.t),v:q(v.v),yaw:q(v.yaw),age:q(v.age),
        hp:q(v.hp),wreck:q(v.wreck),officer:v.officer?{...v.officer,motion:undefined,rig:undefined,touching:undefined}:null,
        shot:v.shot?{...v.shot,age:q(v.shot.age)}:null}))}
  }
  return {reset,canCall,call,provoke,contact,hurt,witness,step,snapshot,vehicles,air,fadeSeconds}
})()
