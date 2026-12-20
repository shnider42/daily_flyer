'use strict'

// Keep the paint under the cars. A driver passing through sees the field and
// its runners, but only someone playing sees the pass and possession marks.
const FootballArt=(()=>{
  const {sin,cos,atan2,hypot,min,max,PI}=Math
  const colors=Football.colors,ink='#071727',white='#fffdf0',lime='#dcff39',gold='#ffdf51'
  const hidden=(cam,s)=>typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s)
  const onFoot=c=>c?.walk&&!c.walk.hit&&!c.walk.kart&&c.walk.ride==null
  function stroke(g,color,width){
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  function stencil(g,text,size,color){
    g.scale(size/100,size/100)
    g.font='900 100px Arial, sans-serif'
    g.textBaseline='middle';g.textAlign='center';g.fillStyle=color
    g.fillText(text,0,3)
  }
  // Split into short strips so the edges hug curved, banked and hilly roads.
  function pitch(g,cam,m,playing){
    if(hidden(cam,m.s))return
    const center=point(m.s,m.t)
    if(hypot(center.x-cam.p.x,center.y-cam.p.y)>cam.radius+m.half+m.width+5)return
    const h=m.half,w=m.width,yard=h/20,detail=playing?4:7
    let prev
    const labels=[]
    g.globalAlpha=playing?1:.48
    for(let i=-24;i<=24;i++){
      const d=i>20?h+(i-20)*.75:i< -20?-h+(i+20)*.75:i*yard
      const s=m.s+d
      const a=ground(cam,point(s,m.t-w)),b=ground(cam,point(s,m.t+w))
      if(!a||!b){prev=null;continue}
      const scale=(a.k+b.k)/2
      if(prev){
        const [l,r]=prev
        const zone=i<=-20||i>20
        g.setTransform(D,0,0,D,0,0)
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(l.x,l.y)
        g.lineTo(r.x,r.y);g.lineTo(b.x,b.y);g.closePath()
        g.fillStyle=zone?(i<0?'#066294c7':'#b74012c7'):Math.floor((i-1)/5)%2?'#048f6255':'#03604e63'
        g.fill()
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(l.x,l.y)
        g.moveTo(b.x,b.y);g.lineTo(r.x,r.y)
        stroke(g,zone?colors[Number(i>0)]:white,max(1,scale*.115))
      }
      prev=[a,b]
      if(i%5===0||i===-24||i===24){
        g.setTransform(D,0,0,D,0,0)
        g.beginPath();g.moveTo(a.x,a.y)
        if(scale>=detail&&(i===-10||!i||i===10)){
          // Leave a gap on either side of the painted yard numerals.
          for(const side of [-1,1]){
            const x=side*w*.72
            const u=ground(cam,point(s,m.t+x-.57)),v=ground(cam,point(s,m.t+x+.57))
            if(u&&v){g.lineTo(u.x,u.y);g.moveTo(v.x,v.y)}
          }
        }
        g.lineTo(b.x,b.y)
        const goal=i===-20||i===20
        const scoring=playing&&i===(m.possession?-20:20)&&m.phase!=='final'
        stroke(g,scoring?gold:goal||!i?white:'#fffde58a',scoring?max(2,scale*.2):max(.8,scale*(goal?.15:!i?.092:.055)))
      }
      if(scale<detail)continue
      if(i===-22||i===22||i===-10||!i||i===10)labels.push({i,s})
      else if(i>-20&&i<20&&i%5){
        const p=point(s,m.t)
        if(!project(cam,p,p.a+PI/2))continue
        g.fillStyle='#fffde5a8'
        for(const side of [-1,1]){
          g.fillRect(side*(w-.26)-.21,-.036,.42,.072)
          g.fillRect(side*w*.3-.145,-.036,.29,.072)
        }
      }
    }
    for(const {i,s} of labels){
      if(i===-22||i===22){
        const p=point(s,m.t)
        if(!project(cam,p,p.a+PI/2))continue
        const team=Number(i>0)
        // The camera looks up the circuit for both teams. Keep the names
        // readable at both ends, including after a change of possession.
        if(cos(p.a+PI/2+cam.rot)<0)g.rotate(PI)
        for(const side of [-1,1])for(let n=0;n<3;n++){
          const x=side*(w-.45-n*.44)
          g.beginPath();g.moveTo(x,-.65);g.lineTo(x-side*.31,0);g.lineTo(x,.65)
          stroke(g,colors[team],.18)
        }
        stencil(g,team?'ORANGE':'CYAN',min(1.94,(w-1.9)*.42),white)
      }else{
        for(const side of [-1,1]){
          const p=point(s,m.t+side*w*.72)
          if(project(cam,p,p.a+PI/2-side*PI/2))stencil(g,i?'10':'20',1.07,'#fffde5cb')
        }
      }
    }
    if(!playing||!Number.isFinite(m.line)||m.phase==='final')return
    // A pair of arrows at the line of scrimmage shows the attacking direction.
    const p=point(m.line,m.t)
    if(!project(cam,p,p.a+PI/2))return
    if(m.possession===1)g.rotate(PI)
    const thick=m.phase==='live'?.07:.13
    g.fillStyle=ink;g.fillRect(-w,-thick-.083,2*w,2*(thick+.083))
    g.fillStyle=colors[m.possession];g.fillRect(-w,-thick,2*w,2*thick)
    for(const side of [-1,1]){
      const x=side*(w-.62)
      g.beginPath();g.moveTo(x-.49,-.46);g.lineTo(x,-1.26);g.lineTo(x+.49,-.46)
      stroke(g,ink,.41);stroke(g,colors[m.possession],.22)
    }
  }
  function ring(g,cam,w,r,color,weight){
    if(hidden(cam,w.s))return
    const p=point(w.s,w.t)
    if(!project(cam,p,p.a+PI/2))return
    g.beginPath();g.arc(0,0,r,0,PI*2)
    stroke(g,ink,weight+.085);stroke(g,color,weight)
  }
  // Keep the aim ticks on the turf, beneath both passing cars and players.
  function aim(g,cam,w,to){
    if(hidden(cam,w.s)||hidden(cam,to.s))return
    const a=ground(cam,point(w.s,w.t)),b=ground(cam,point(to.s,to.t))
    if(!a||!b)return
    const x=b.x-a.x,y=b.y-a.y,d=hypot(x,y)
    const start=max(12,a.k*1.05),end=d-max(12,b.k*1.15)
    if(end-start<10)return
    g.setTransform(D,0,0,D,D*a.x,D*a.y)
    g.rotate(atan2(y,x))
    g.beginPath()
    for(let u=start;u<min(end-8,start+60);u+=10){
      g.moveTo(u,0);g.lineTo(u+5,0)
    }
    const tip=min(end,start+65)
    g.moveTo(tip-4,-3);g.lineTo(tip,0);g.lineTo(tip-4,3)
    stroke(g,'#07172799',3.8);stroke(g,'#dcff39cf',1.7)
  }
  function field(g,cars,me,time,cam){
    const game=Football.state(cars)
    if(!game)return
    const {match:m,ball}=game,playing=m&&onFoot(me)&&m.players.includes(me.id)
    g.save()
    g.lineCap=g.lineJoin='round'
    if(m)pitch(g,cam,m,playing)
    g.globalAlpha=1
    if(playing&&ball?.owner!=null&&!m.passed&&(m.phase==='set'||m.phase==='live')){
      const qb=Football.actor(cars,ball.owner)
      // The AI telegraphs its read after the snap. Another human's
      // receiver selection is private, even on the same team.
      if(qb===me||qb?.footballPlayer&&m.phase==='live'){
        const target=Football.target(cars,qb)
        if(onFoot(target)){
          aim(g,cam,qb.walk,target.walk)
          if(qb!==me)ring(g,cam,target.walk,.94,lime,.13)
        }
      }
    }
    if(playing)for(let i=0;i<m.players.length;i++){
      const c=Football.actor(cars,m.players[i])
      if(!onFoot(c))continue
      ring(g,cam,c.walk,c===me?.78:.59,colors[i<5?0:1],c===me?.15:.088)
    }
    if(onFoot(me)&&(!m||playing)&&ball){
      if(ball.flight){
        const u=ball.flight.age/ball.flight.duration
        ring(g,cam,ball.flight,.88-.46*min(1,u),lime,.11)
      }else if(ball.owner==null)ring(g,cam,ball,.64+.08*sin(time*7),lime,.099)
    }
    g.restore()
  }
  function elevated(cam,q,z){
    const f=1/max(.35,1-q.k*z*cam.cr/cam.f)
    return {x:cam.x+(q.x-cam.x)*f,y:cam.y+(q.y-cam.y-q.k*z*cam.sr)*f,k:q.k*f}
  }
  function football(g,cam,b,active){
    if(hidden(cam,b.s))return
    const p=point(b.s,b.t),q=ground(cam,p)
    if(!q||q.k<1)return
    const {x,y,k}=elevated(cam,q,b.z)
    if(x< -2*k||x>W+2*k||y< -2*k||y>H+2*k)return
    const a=p.a+b.yaw+cam.rot
    const r=max(active?b.owner==null?9:6:2,k*(b.owner==null?.32:.245))
    g.save();g.setTransform(D,0,0,D,0,0)
    if(b.owner==null){
      g.beginPath();g.ellipse(q.x,q.y,r*.89,r*.74*cam.cr,0,0,PI*2)
      g.fillStyle='#07102091';g.fill()
    }
    g.translate(x,y);g.rotate(atan2(sin(a)*cam.cr,cos(a)));g.scale(r,r)
    if(b.flight){
      for(const side of [-1,1]){
        g.beginPath();g.moveTo(-.9,side*.28);g.lineTo(side>0?-1.9:-2.5,side*.28)
        stroke(g,'#fffde5a8',.1)
      }
    }
    // The stripes stay fixed while the seam and stitches roll around the axis.
    g.beginPath();g.moveTo(-1,0)
    g.quadraticCurveTo(0,-1.17,1,0);g.quadraticCurveTo(0,1.17,-1,0)
    g.fillStyle='#b95222';g.fill()
    if(active)stroke(g,'#fff5ce',.31)
    stroke(g,ink,.15)
    g.beginPath();g.moveTo(-.86,.04);g.quadraticCurveTo(0,.58,.86,.04)
    g.quadraticCurveTo(0,.94,-.86,.04);g.fillStyle='#75260c';g.fill()
    const roll=b.flight?b.flight.age*24:0,seam=.37*sin(roll)
    g.beginPath();g.moveTo(-.8,0);g.quadraticCurveTo(0,seam*2,.8,0)
    stroke(g,'#5f260f',.11)
    g.beginPath()
    for(const side of [-1,1]){
      g.moveTo(side*.54,-.36);g.quadraticCurveTo(side*.73,0,side*.54,.36)
    }
    if(cos(roll)>0){
      g.moveTo(-.32,seam);g.lineTo(.32,seam)
      for(let j=-1;j<=1;j++){g.moveTo(j*.19,seam-.12);g.lineTo(j*.19,seam+.12)}
    }
    stroke(g,white,.105)
    g.restore()
  }
  function pointer(g,cam,w,color,dy){
    if(hidden(cam,w.s))return
    const p=ground(cam,point(w.s,w.t))
    if(!p)return
    const q=elevated(cam,p,2),scale=min(1.5,max(.86,q.k/25))
    g.setTransform(D*scale,0,0,D*scale,D*q.x,D*(q.y-4-.3*q.k*cam.cr-dy))
    g.beginPath();g.moveTo(-6,-5);g.lineTo(0,0);g.lineTo(6,-5)
    stroke(g,ink,6);stroke(g,color,3.4)
  }
  // Just two tags at a time. Keep YOU underfoot and the receiver above
  // the helmet. If the two cross, move the receiver tag underfoot too.
  function tag(g,cam,w,label,color,below,self){
    if(hidden(cam,w.s))return
    const p=ground(cam,point(w.s,w.t))
    if(!p||p.x<0||p.x>W||p.y<0||p.y>H)return
    const scale=min(1.28,max(1,p.k/24))
    const span=(5+label.length*3.77)*scale,h=8*scale
    const q=elevated(cam,p,2)
    let dx=q.x,dy=q.y-.35*q.k*cam.cr-3,y=dy-h-5
    if(below||y<h+1||self&&Math.abs(y-self.y)<h+self.h+3&&Math.abs(dx-self.x)<span+self.span+3){
      below=true;dx=p.x;dy=p.y+.91*p.k*cam.cr+2;y=dy+h+5
    }
    if(y>H-h-1)return
    const x=min(W-span-2,max(span+2,dx))
    g.setTransform(D,0,0,D,D*x,D*y)
    const tip=below?-h:h
    g.beginPath();g.moveTo(-5,tip);g.lineTo(dx-x,dy-y);g.lineTo(5,tip)
    g.closePath();stroke(g,ink,3);g.fillStyle=color;g.fill()
    g.fillStyle=ink;g.fillRect(-span-1,-h-1,2*span+2,2*h+2)
    g.fillStyle=color;g.fillRect(-span,-h,2*span,2*h)
    g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle'
    g.font='900 '+Math.round(12*scale)+'px Arial, sans-serif'
    g.fillText(label,0,.8,2*span-4)
    return {x,y,h,span}
  }
  // A pass can go behind the camera or beyond the short edge of the phone.
  // Keep the hint close to the player, clear of the two thumb zones.
  function guide(g,cam,w,to,color){
    if(!to||hidden(cam,to.s))return
    const a=ground(cam,point(w.s,w.t)),b=ground(cam,point(to.s,to.t))
    if(!a||!b||b.x>12&&b.x<W-12&&b.y>24&&b.y<H-12)return
    g.setTransform(D,0,0,D,D*a.x,D*a.y)
    g.rotate(atan2(b.y-a.y,b.x-a.x))
    g.translate(max(38,a.k*(b.y<a.y?2.6:1.4)),0)
    g.beginPath();g.moveTo(-6,-6);g.lineTo(1,0);g.lineTo(-6,6)
    stroke(g,ink,6);stroke(g,color,3)
  }
  function draw(g,cars,me,time,cam){
    const game=Football.state(cars)
    if(!game)return
    const {match:m,bots,ball}=game
    for(const c of bots){
      if(!c.walk||hidden(cam,c.walk.s))continue
      const pose=typeof RecoveryArt==='undefined'?c.walk:RecoveryArt.pose(c,cars)
      if(pose)DriverArt.draw(g,c,time,cam,pose,cars)
    }
    const active=onFoot(me)&&(!m||m.players.includes(me.id))
    g.save();g.lineCap=g.lineJoin='round'
    const self=active&&m&&tag(g,cam,me.walk,'YOU',white,true)
    if(active&&ball){
      const holder=ball.owner!=null&&Football.actor(cars,ball.owner)
      const passable=!m||!m.passed&&(m.phase==='set'||m.phase==='live')
      const target=ball.owner===me.id&&passable?Football.target(cars,me):null
      if(m&&holder===me)pointer(g,cam,me.walk,gold,0)
      if(onFoot(target)){
        ring(g,cam,target.walk,.91,lime,.15)
        tag(g,cam,target.walk,'#'+target.number,lime,false,self)
        guide(g,cam,me.walk,target.walk,lime)
      }else if(onFoot(holder)&&holder!==me){
        if(m)tag(g,cam,holder.walk,holder.id===m.qb&&!m.passed?'QB':'BALL',gold,false,self)
        else pointer(g,cam,holder.walk,gold,1)
      }
      if((m||ball.flight?.to===me.id)&&ball.owner!==me.id)
        guide(g,cam,me.walk,ball.flight||ball,gold)
      if(m?.call>0&&!m.passed&&m.ask!==target?.id){
        const caller=Football.actor(cars,m.ask)
        if(onFoot(caller))ring(g,cam,caller.walk,.89+.14*sin(11*time),white,.092)
      }
    }
    if(ball)football(g,cam,ball,active)
    g.restore()
  }
  return {field,draw}
})()
