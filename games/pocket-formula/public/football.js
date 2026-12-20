'use strict'

// One ball per circuit. The first grid row carries the shared state in
// compact room updates. All actor IDs are stable even after a vehicle swap.
const Football=(()=>{
  const {abs,max,min,hypot,cos,sin,atan2,round,PI}=Math
  const actions=['football','five','snap','receiver']
  const colors=['#39dafa','#ff9047'],names=['Cyan','Orange']
  const state=cars=>cars?.[0]?.football
  const patients=cars=>state(cars)?.bots||[]
  const actor=(cars,id)=>id==null?null:id<40?cars[id]:patients(cars).find(c=>c.id===id)
  function team(m,id){
    const i=m?.players.indexOf(id)??-1
    return i<0?-1:+(i>=5)
  }
  const sign=i=>i?-1:1
  const gap=(a,b)=>TrackCrew.distance(a,b)
  const onField=(m,w)=>abs(roadGap(w,m))<=m.half+3&&abs(w.t-m.t)<=m.width+.2
  function ready(c){
    const w=c?.walk
    return !!(w&&(w.post||c.footballPlayer)&&!c.finished&&!c.rescue?.absent&&!w.hit&&
      !w.kart&&!w.safe&&!w.chute&&!w.gust&&!w.jump&&!w.camera&&!w.work&&!w.invasion&&
      !w.scoot&&!w.kit&&!w.hail&&!w.instrument&&!w.theft&&!w.returning&&w.ride==null&&
      !Rescue.busy(c)&&!c.stagger)
  }
  function hands(b,c){
    const w=c.walk,a=w.yaw
    b.s=w.s+.34*cos(a)-.28*sin(a)
    b.t=w.t+.34*sin(a)+.28*cos(a)
    b.z=1.08;b.yaw=a
  }
  function give(f,c){
    const b=f.ball={owner:c.id,flight:null,held:0}
    hands(b,c)
  }
  function fumble(b){
    b.owner=null;b.flight=null;b.z=.16;b.loose=0
  }
  // Cycle in roster order. Facing and running are independent of whom
  // the quarterback picked. Never redirect a throw if that player falls.
  function eligible(m,c,p){
    if(!p||p===c||!ready(p)||team(m,p.id)!==m.possession||!onField(m,p.walk))return false
    const d=hypot(roadGap(p.walk,c.walk),p.walk.t-c.walk.t)
    return d>=.65&&d<=34
  }
  function cycle(cars,m,c){
    const start=m.players.indexOf(m.receiver)
    for(let j=1;j<=10;j++){
      const p=actor(cars,m.players[(start+j)%10])
      if(eligible(m,c,p)){m.receiver=p.id;return}
    }
    m.receiver=null
  }
  function space(cars,m,p){
    let open=6
    for(const id of m.players)if(team(m,id)!==m.possession){
      const d=actor(cars,id)
      if(ready(d))open=min(open,gap(p.walk,d.walk))
    }
    return open
  }
  function target(cars,c){
    const f=state(cars),m=f?.match,w=c.walk
    if(!w||f?.ball?.owner!==c.id)return null
    if(m){
      const p=actor(cars,m.receiver)
      return !m.passed&&eligible(m,c,p)?p:null
    }
    let best=null,value=-Infinity
    function consider(p){
      if(p===c||!ready(p))return
      if(!p.human&&!p.footballPlayer&&(p.outing?.patient!=null||p.outing?.service))return
      const pos=p.walk,x=roadGap(pos,w),y=pos.t-w.t,d=hypot(x,y)
      if(d<.65||d>34)return
      const heading=(x*cos(w.yaw)+y*sin(w.yaw))/d
      const score=heading*3-d*.048+(p.human?1:0)
      if(score>value){value=score;best=p}
    }
    for(const p of [...cars,...f.bots])consider(p)
    return best
  }
  function pass(c,cars,f){
    const b=f.ball,w=c.walk,p=target(cars,c),m=f.match
    if(m&&(m.phase!=='live'||m.passed))return
    if(m&&!p){
      if(c.human)TrackCrew.tell(w,'Choose an open receiver')
      return
    }
    const end=p?.walk,d=end?gap(w,end):14
    const duration=clamp(.19+d/24,.32,1.4),lead=end?min(4,end.speed*duration*.78):d
    const yaw=end?.yaw??w.yaw
    const s=w.s+(end?roadGap(end,w):0)+lead*cos(yaw)
    let t=(end?.t??w.t)+lead*sin(yaw)
    if(m)t=clamp(t,m.t-m.width,m.t+m.width)
    t=clamp(t,.8-Foot.wall(s,-1),Foot.wall(s,1)-.8)
    w.yaw=atan2(t-w.t,s-w.s);hands(b,c)
    b.owner=null
    b.flight={from:c.id,to:p?.id??null,age:0,duration,s,t,x:b.s,y:b.t}
    if(m){m.passed=true;m.call=m.flash=0;m.note='Pass to #'+p.number}
  }
  function advance(f,cars,dt){
    const b=f.ball,m=f.match
    if(!b)return
    if(b.owner!=null){
      const c=actor(cars,b.owner)
      if(ready(c)){
        hands(b,c);b.held+=dt
        return
      }
      fumble(b)
      if(m)m.note='Fumble!'
    }
    const a=b.flight
    if(a){
      const u=min(1,(a.age+=dt)/a.duration)
      b.s=a.x+(a.s-a.x)*u;b.t=a.y+(a.t-a.y)*u
      b.z=1.08-.93*u*u+4*u*(1-u)*(.75+a.duration*2)
      if(b.z>2.12||u<.48)return
    }else b.loose+=dt
    let catchBy=null,reach=a?1.6:1.14
    function tryCatch(c){
      if(!ready(c)||a?.from===c.id||!m&&!c.human&&(c.outing?.patient!=null||c.outing?.service))return
      // A crossing teammate must not take the selected receiver's pass.
      // Defenders can intercept. On a fumble the ball is live for everyone.
      if(a&&m&&team(m,c.id)===m.possession&&c.id!==a.to)return
      const d=gap(b,c.walk)
      if(d<reach){reach=d;catchBy=c}
    }
    if(m){for(const id of m.players)tryCatch(actor(cars,id))}
    else for(const c of [...cars,...f.bots])tryCatch(c)
    if(catchBy){
      give(f,catchBy)
      if(m){
        const side=team(m,catchBy.id)
        if(side!==m.possession){
          m.possession=side;m.down=0;m.passed=true;m.note=a?'Interception!':'Turnover!'
        }else {m.passed=true;m.note=a?'Complete!':'Recovered!'}
        m.grace=.58;m.flash=.86
      }else if(catchBy.human)TrackCrew.tell(catchBy.walk,'Caught it! · Aim and throw',1.6)
    }else if(a&&a.age>=a.duration){
      if(m)return whistle(f,'Incomplete',m.line)
      fumble(b)
    }
  }

  // Football runners have no chassis, standings, supply posts or weapons.
  // Their movement and impacts still go through the ordinary Foot solver.
  function recruit(f,cars,spot,side,index){
    let id=40
    while(id<60&&actor(cars,id))id++
    if(id===60)return
    let start
    for(const offset of [0,1.6,-1.6,3.2,-3.2,5,-5,7,-7]){
      for(const cross of [0,-1.6,1.6,-3.2,3.2]){
        const s=spot.s+offset,t=spot.t+cross
        if(abs(t)>Foot.wall(s,t<0?-1:1)-1||Foot.contact(s,t,cars))continue
        if(f.match&&!onField(f.match,{s,t}))continue
        if(f.bots.some(c=>gap(c.walk,{s,t})<1)||cars.some(c=>c.walk&&gap(c.walk,{s,t})<1.8))continue
        start={s,t};break
      }
      if(start)break
    }
    if(!start)return
    const c={id,footballPlayer:true,color:colors[side],accent:side?'#ffefbe':'#e4fdff',
      number:String(10+side*40+index),d:{level:cars[0].d.level,random:cars[0].d.random,out:''},
      brain:{turn:id%2?1:-1,delay:.08+.047*(id%7)},
      walk:{...start,yaw:side?PI:0,z:0,jump:0,stride:0,speed:0,hit:false,safe:false,shield:0}}
    f.bots.push(c)
    return c
  }
  function retire(f,id){
    // Leave a casualty in the world until the stretcher and truck are gone.
    f.bots=f.bots.filter(c=>c.id!==id||c.walk.hit||c.recovery?.truck)
  }
  function end(f){
    f.match=f.ball=null
    f.bots=f.bots.filter(c=>c.walk.hit||c.recovery?.truck)
  }
  function formation(m,i){
    const side=+(i>=5),n=i%5,dir=sign(m.possession)
    const depth=side===m.possession?[0,-.9,-.9,-2.7,-2.7][n]:[4,6,6,9,9][n]
    return {s:clamp(m.line+dir*depth,m.s-m.half+1,m.s+m.half-1),
      t:m.t+m.width*[0,-.77,.77,-.35,.35][n]}
  }
  function start(f,cars,c){
    const w=c.walk
    if(f.bots.filter(b=>b.walk.hit||b.recovery?.truck).length>10)
      return TrackCrew.tell(w,'Let the medics clear the field')
    // Leave a lane on each side for traffic where possible. Fit the field
    // to the tightest point of the chosen stretch, including hairpins.
    // Give the formation room in front of the parked starting grid.
    const line=w.s+(gap(c,w)<5?5:0)
    const s=line+9,half=19
    let left=Infinity,right=Infinity
    for(let x=-22;x<=22;x++){
      left=min(left,Foot.wall(s+x,-1)-1);right=min(right,Foot.wall(s+x,1)-1)
    }
    const width=min(7.8,(left+right)/2)
    const t=clamp(w.t*.55,width-left,right-width)
    if(abs(w.t-t)>width+.2||width<3.8)return TrackCrew.tell(w,'Move towards the track centre')
    end(f)
    const m=f.match={s,t,half,width,score:[0,0],possession:0,phase:'set',down:1,line,
      players:[c.id],age:0,grace:0,call:0,passed:false,note:'Set',play:1,qb:c.id,receiver:null}
    for(let i=1;i<10;i++){
      const p=recruit(f,cars,formation(m,i),+(i>=5),i%5)
      if(!p){end(f);return TrackCrew.tell(w,'Too crowded · Find a clear stretch')}
      m.players.push(p.id)
    }
    setBall(f,cars,c)
  }
  function substitute(f,cars,i){
    const m=f.match,id=m.players[i]
    const p=recruit(f,cars,formation(m,i),+(i>=5),i%5)
    if(!p)return false
    // A driver who leaves while carrying cannot take the ball back
    // into the race. Their replacement has to reach the loose ball.
    if(f.ball?.owner===id&&m.phase==='live'){
      fumble(f.ball)
      m.note='Fumble!'
    }
    if(m.ask===id)m.call=0
    m.players[i]=p.id
    if(m.receiver===id)m.receiver=null
    if(m.qb===id&&m.phase==='set')setBall(f,cars,p)
    retire(f,id)
    return true
  }
  function join(f,cars,c){
    const m=f.match,w=c.walk
    if(m.phase==='final')return
    const i=m.players.indexOf(c.id)
    if(i>=0){
      if(!m.players.some(id=>id!==c.id&&actor(cars,id)?.human))end(f)
      else if(!substitute(f,cars,i))return TrackCrew.tell(w,'No space for a substitute')
      return TrackCrew.tell(w,'Left the game')
    }
    if(gap(w,m)>m.half+6)return TrackCrew.tell(w,'Get closer to midfield')
    let balance=0
    for(const id of m.players)if(actor(cars,id)?.human)balance+=sign(team(m,id))
    const side=+(balance>0)
    for(let j=side*5+4;j>=side*5;j--){
      const bot=actor(cars,m.players[j])
      if(!bot?.footballPlayer||f.ball?.owner===bot.id||f.ball?.flight?.to===bot.id||bot.walk.hit)continue
      retire(f,bot.id)
      m.players[j]=c.id
      if(m.receiver===bot.id)m.receiver=null
      return TrackCrew.tell(w,'Joined '+names[side])
    }
    TrackCrew.tell(w,'Wait for the next down')
  }
  // Decide on the input edge. A snap cannot turn into a pass when the
  // server processes it, and an unavailable play never starts free catch.
  function command(c,cars){
    const f=state(cars),m=f?.match
    if(!m)return 'football'
    if(!ready(c)||!f.ball||m.passed||team(m,c.id)!==m.possession)return
    if(m.phase==='set')return m.qb===c.id?'snap':undefined
    if(m.phase==='live'&&f.ball.owner!=null)return 'football'
  }
  function act(c,action,cars){
    if(!mixedSeries||!raceActivities||!ready(c)||!actions.includes(action))return
    if((action==='snap'||action==='receiver')&&!state(cars)?.match)return
    const f=cars[0].football??={bots:[],match:null,ball:null}
    const w=c.walk,m=f.match,b=f.ball
    if(action==='five'){
      if(!c.human)return
      if(m)return join(f,cars,c)
      if(b?.flight||b?.owner!=null&&b.owner!==c.id&&actor(cars,b.owner)?.human)
        return TrackCrew.tell(w,'Wait for the ball')
      return start(f,cars,c)
    }
    if(m){
      const side=team(m,c.id)
      if(side===-1)return TrackCrew.tell(w,'Join 5v5 first')
      if(m.possession!==side||m.passed||!b)return
      if(action==='snap'){
        if(m.phase==='set'&&m.qb===c.id&&b.owner===c.id&&(!c.footballPlayer||m.age>=m.cadence)){
          m.phase='live';m.age=0;m.grace=c.human?2.45:1.7;m.note='Snap!'
          m.flash=.46;b.held=0
          for(const p of f.bots)if(p.brain){
            p.brain.think=0
            p.brain.delay=p.id===c.id?0:.06+.035*((p.id+m.play)%6)
          }
        }
        return
      }
      if(action==='receiver'){
        if(b.owner!==c.id||m.qb!==c.id)return
        if(c.human)cycle(cars,m,c)
        else if(m.phase==='live')pickOpen(c,cars,m,b)
        return
      }
      if(m.phase!=='live')return
      if(b.owner!==c.id){
        if(b.owner!=null&&c.human&&m.call<=0){m.ask=c.id;m.call=1.8}
        return
      }
    }
    if(b?.owner===c.id)return pass(c,cars,f)
    if(b&&(b.flight||b.owner!=null||gap(b,w)<34&&b.loose<8)){
      if(!b.flight&&b.owner==null&&gap(b,w)<1.8)give(f,c)
      else TrackCrew.tell(w,b.owner!=null?'Wait for the pass':'Run to the ball')
      return
    }
    if(!c.human)return
    end(f)
    give(f,c)
    if(!target(cars,c)){
      const s=w.s+11
      recruit(f,cars,{s,t:clamp(w.t,-4,4)},1,0)
    }
    pass(c,cars,f)
  }

  function whistle(f,reason,line){
    const m=f.match
    m.phase='break';m.age=0;m.note=m.down===0&&reason==='Tagged'?'Return stopped':reason;m.qb=m.receiver=null
    m.call=m.flash=0;m.ask=null;m.passed=false
    m.play++
    f.ball=null
    if(reason==='Touchdown'){
      if(++m.score[m.possession]===2){
        m.phase='final';m.note=names[m.possession]+' wins!'
        return
      }
      m.note=names[m.possession]+' touchdown!'
      m.possession=1-m.possession;m.down=1
      line=m.s-sign(m.possession)*10
    }else if(++m.down>4){
      m.possession=1-m.possession;m.down=1;m.note='Turnover on downs'
    }
    m.line=clamp(line,m.s-m.half+2,m.s+m.half-2)
    // Put a human in the QB slot for the regroup if one is on offense.
    const first=5*m.possession
    const idx=m.players.findIndex((id,i)=>i>=first&&i<first+5&&id<40)
    if(idx>first)[m.players[first],m.players[idx]]=[m.players[idx],m.players[first]]
  }
  function setBall(f,cars,c){
    const m=f.match
    m.phase='set';m.age=0;m.qb=c.id;m.note='Set';m.receiver=null
    m.cadence=c.human?0:2.2+.18*((c.id+m.play)%5)
    give(f,c)
    if(c.human)cycle(cars,m,c)
  }
  function huddle(f,cars){
    const m=f.match,first=5*m.possession
    let pick=-1
    for(let i=first;i<first+5;i++){
      const c=actor(cars,m.players[i])
      if(!ready(c)||!onField(m,c.walk))continue
      if(pick<0)pick=i
      if(c.human){pick=i;break}
    }
    if(pick<0)return
    if(first!==pick)[m.players[first],m.players[pick]]=[m.players[pick],m.players[first]]
    setBall(f,cars,actor(cars,m.players[first]))
  }
  // Regroup through the ordinary on-foot solver. Traffic can still hit
  // a player and parked cars still block the spot. No warping between downs.
  function lineup(c,cars,dt){
    const m=state(cars)?.match
    if(!m||!['set','break'].includes(m.phase)||!ready(c))return
    const i=m.players.indexOf(c.id)
    if(i<0)return
    const spot=formation(m,i),w=c.walk,d=gap(w,spot)
    if(d<.35){w.yaw=i<5?0:PI;return {}}
    const a=c.footballPlayer?c.brain:(w.huddle??={turn:c.id%2?1:-1})
    return Temper.steer(w,a,atan2(spot.t-w.t,roadGap(spot,w)),min(1,d*1.5),cars,dt)
  }
  function play(f,cars,dt){
    const m=f.match
    m.age+=dt
    if(m.phase==='final'){if(m.age>=6)end(f);return}
    if(m.phase==='break'){
      if(m.age>=2.3&&(m.age>=4.5||m.players.every((id,i)=>{
        const c=actor(cars,id)
        return !ready(c)||gap(c.walk,formation(m,i))<1.2
      })))huddle(f,cars)
      return
    }
    if(m.phase==='set'){
      const qb=actor(cars,m.qb)
      if(!ready(qb)){
        f.ball=null;m.qb=m.receiver=null
        huddle(f,cars)
        return
      }
      hands(f.ball,qb)
      if(qb.footballPlayer&&m.age>=m.cadence)act(qb,'snap',cars)
      return
    }
    m.grace=max(0,m.grace-dt);m.call=max(0,m.call-dt)
    if(m.flash)m.flash=max(0,m.flash-dt)
    advance(f,cars,dt)
    const b=f.ball
    if(!b)return
    if(m.age>14)return whistle(f,'Play clock',m.line)
    if(b.flight)return
    const carrier=actor(cars,b.owner)
    if(!carrier){
      if(b.loose>2.8)whistle(f,'Dead ball',m.s+roadGap(b,m))
      return
    }
    const w=carrier.walk,x=roadGap(w,m),dir=sign(m.possession)
    if(abs(w.t-m.t)>m.width+.2||x*dir< -m.half-3)
      return whistle(f,'Out of bounds',m.s+x)
    if(x*dir>=m.half)return whistle(f,'Touchdown',m.s+x)
    if(m.grace<=0)for(const id of m.players){
      const p=actor(cars,id)
      if(team(m,id)!==m.possession&&ready(p)&&gap(p.walk,w)<1.14&&
        Foot.contact(w.s+roadGap(p.walk,w)*.5,(p.walk.t+w.t)*.5,cars)!=='blocked')
        return whistle(f,'Tagged',m.s+x)
    }
  }
  function returnPass(c,cars){
    const f=state(cars),b=f?.ball
    if(!b||f.match||!ready(c)||c.human||c.outing?.patient!=null||c.outing?.service)return
    if(b.flight?.to===c.id)return {}
    if(b.owner!==c.id)return
    if(b.held<.64+.09*(c.id%5))return {}
    if(target(cars,c))return {action:'football'}
  }
  function route(c,i,f,cars){
    const m=f.match,b=f.ball
    if(!m){
      if(b?.flight?.to===c.id||b&&!b.flight&&b.owner==null)return b.flight||b
      return
    }
    if(m.phase!=='live')return
    const side=+(i>=5),dir=sign(side),n=i%5
    if(b.flight&&b.flight.to===c.id)return b.flight
    if(!b.flight&&b.owner==null)return b
    const lane=[0,-.78,.78,-.39,.39][n]*m.width
    if(side===m.possession){
      // The quarterback checks the open side. Receivers run a mix of
      // seams, slants and short curls before crossing the goal line.
      if(c.id===b.owner){
        if(!m.passed&&m.age<1.4)return
        const cut=sin(1.7*m.age+c.id)*m.width*.5
        return {s:m.s+dir*(m.half+1),t:m.t+cut}
      }
      const cut=n===2||n===3
      const depth=dir*roadGap({s:m.line},m)+[12,20,16,10,23][n]
      return {s:m.s+dir*min(m.half+1,depth),
        t:m.t+lane*(cut&&m.age>1.25?-.5:1)}
    }
    // One rusher, a safety and three defenders shading their receivers.
    // Break coverage on a handoff, a scramble or a ball in the air.
    const aim=b.flight||b,d=gap(c.walk,aim),attack=-dir
    if(n===0&&m.age>1.2||d<2.2||m.passed||m.age>3.2||attack*roadGap(aim,{s:m.line})>4){
      return {s:aim.s+attack*min(1.4,d*.14),t:aim.t}
    }
    const marked=actor(cars,m.players[5*m.possession+n])
    if(!ready(marked))return formation(m,i)
    return {s:m.s+attack*min(m.half-.7,attack*roadGap(marked.walk,m)+3.5+n*.57),
      t:marked.walk.t*.86+.14*m.t}
  }
  function pickOpen(c,cars,m,b){
    const a=c.brain
    let chosen=null,best=-Infinity
    for(const id of m.players){
      const p=actor(cars,id)
      if(!eligible(m,c,p))continue
      const open=space(cars,m,p),called=m.call>0&&m.ask===id
      if(open<(called?1:1.65))continue
      const value=open+sign(m.possession)*roadGap(p.walk,c.walk)*.16+(called?12:p.human?1.6:0)
      if(value>best){best=value;chosen=id}
    }
    if(m.receiver!==chosen||a.looking!==m.play){
      a.looking=m.play;a.looked=b.held;m.receiver=chosen
    }
  }
  // Look for a window. Show the intended target before releasing so
  // receivers and defenders can react, and run if nobody separates.
  function readDefense(c,f,cars){
    const m=f.match,b=f.ball,a=c.brain
    if(m.phase!=='live'||m.passed||b.owner!==c.id||m.qb!==c.id||b.held<.55)return
    if(a.readAt==null||b.held>=a.readAt||m.call>0&&m.ask!==m.receiver){
      a.readAt=b.held+.38
      act(c,'receiver',cars)
    }
    const p=target(cars,c)
    if(!p||b.held-(a.looked??b.held)<.35)return
    const called=m.call>0&&m.ask===p.id
    if(b.held>=(called?1:1.34+.13*(c.id%4))&&space(cars,m,p)>(called?.9:1.3))act(c,'football',cars)
  }
  function runBot(c,i,f,cars,dt){
    const a=c.brain,w=c.walk,b=f.ball,m=f.match
    let input={}
    if(m&&(m.phase==='set'||m.phase==='break')){
      input=lineup(c,cars,dt)||{}
      a.readAt=null
    }else if((a.delay-=dt)<=0){
      const goal=route(c,i,f,cars),d=goal?gap(w,goal):0
      if(d>.38){
        const yaw=atan2(goal.t-w.t,roadGap(goal,w))
        const carrying=b?.owner===c.id
        let pace=.76+.04*(c.id%5)
        if(m?.phase==='break'||b?.flight?.to===c.id)pace=1
        else if(carrying)pace=m&&!m.passed&&m.age<1?.44:.95
        input=Temper.steer(w,a,yaw,min(pace,d*1.25),cars,dt)
      }
      if(m&&b)readDefense(c,f,cars)
      else if(!m&&returnPass(c,cars)?.action)act(c,'football',cars)
    }
    if(Foot.step(c,dt,input,cars)==='hit')c.d.out='Driver hit'
  }
  function step(cars,dt){
    const f=state(cars)
    if(!f)return
    const m=f.match,b=f.ball
    if(m){
      let playing=0
      for(let i=0;i<m.players.length;i++){
        const c=actor(cars,m.players[i])
        if(!c?.human)continue
        if(c.rescue?.absent||c.finished||!c.walk||c.walk.kart||c.walk.ride!=null||
          c.walk.safe||c.walk.gust||gap(c.walk,m)>42){
          substitute(f,cars,i)
        }else playing++
      }
      if(!playing)end(f)
    }
    if(f.ball||f.match)for(const c of f.bots){
      const i=m?m.players.indexOf(c.id):-1
      if(c.walk.hit||m&&i<0||!m&&c.recovery?.truck)continue
      runBot(c,i,f,cars,dt)
    }
    if(f.match)play(f,cars,dt)
    else if(f.ball){
      advance(f,cars,dt)
      if(b.held>25||b.loose>12)end(f)
    }
    for(const c of f.bots)if(!c.walk.hit&&!c.recovery?.truck&&
      (f.match?!f.match.players.includes(c.id):!f.ball))retire(f,c.id)
    if(!f.match&&!f.ball&&!f.bots.length)cars[0].football=null
  }
  // Send only public motion, never the AI's decisions, physics rig or
  // the race's random source. Healthy runners use short position tuples.
  const q=n=>round(n*100)/100
  function snapshot(cars){
    const f=state(cars)
    if(!f)return null
    const {match:m,ball:b}=f
    return {match:m?{...m,age:q(m.age),grace:q(m.grace),call:q(m.call),flash:q(m.flash||0),players:m.players.slice(),score:m.score.slice()}:null,
      ball:b?{s:q(b.s),t:q(b.t),z:q(b.z),yaw:q(b.yaw),owner:b.owner,
        flight:b.flight?{...b.flight,age:q(b.flight.age)}:null}:null,
      runners:f.bots.map(c=>{
        const w=c.walk
        const row=[c.id,c.number,q(w.s),q(w.t),q(w.yaw),q(w.speed),q(w.stride),q(w.z)]
        if(w.hit||c.recovery)row.push(w.hit?{hit:true,...(w.motion?{tumbling:true}:{}),trauma:!!w.trauma,fall:q(w.fall),roll:q(w.roll),tip:q(w.tip),
          twist:q(w.twist),bones:w.bones}:null,Recovery.snapshot(c))
        return row
      })}
  }
  function unpack(f){
    if(!f)return null
    const bots=f.runners.map(([id,number,s,t,yaw,speed,stride,z,hit,recovery])=>{
      const side=+(Number(number)>=50)
      return {id,number,color:colors[side],accent:side?'#ffefbe':'#e4fdff',footballPlayer:true,
        walk:{s,t,yaw,speed,stride,z,...hit},recovery}
    })
    return {ball:f.ball,match:f.match,bots}
  }
  return {actions,act,command,ready,lineup,step,snapshot,unpack,team,actor,state,patients,target,returnPass,names,colors}
})()
