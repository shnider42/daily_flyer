'use strict'

// The walker and the security officer share the driver's articulated
// skeleton. Project the canopy separately so its cords follow the pilot
// on banked corners and in flat view.
const StuntArt=(()=>{
  const {PI,sin,cos,min,max,atan2,hypot}=Math
  const ink='#101827',white='#fff5dc',orange='#ff9139',mint='#3ae7c9'
  const officer={id:3,number:'SEC',color:'#243985',accent:'#ffe458'}
  const hidden=(cam,w)=>typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,w.s)
  function screen(cam,w,z=0){
    const p=ground(cam,point(w.s,w.t))
    if(!p)return
    const h=z*p.k,d=max(.35,1-h*cam.cr/cam.f)
    return {x:cam.x+(p.x-cam.x)/d,y:cam.y+(p.y-cam.y-h*cam.sr)/d,k:p.k/d}
  }
  function place(g,p){
    if(!p||p.k<1.5||p.x< -4*p.k||p.x>W+4*p.k||p.y< -4*p.k||p.y>H+6*p.k)return false
    g.setTransform(D*p.k,0,0,D*p.k,D*p.x,D*p.y)
    g.lineJoin=g.lineCap='round'
    return true
  }
  function line(g,x,y,x2,y2,color,width){
    g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2)
    g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  function fill(g,color,width=.055){
    g.fillStyle=color;g.fill()
    g.strokeStyle=ink;g.lineWidth=width;g.stroke()
  }
  function disc(g,x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,PI*2);fill(g,color)
  }
  function pad(g,cam,c,own,time){
    const w=c.walk,goal=w.invasion||w.chute.goal
    if(!goal||hidden(cam,goal))return
    const p=point(goal.s,goal.t),color=w.invasion?orange:mint
    g.save()
    if(project(cam,p,p.a+PI/2)){
      const r=w.invasion?1.95:2.15
      g.globalAlpha=own?.75:.36
      disc(g,0,0,r,ink)
      disc(g,0,0,r-.09,color)
      disc(g,0,0,1.49,ink)
      disc(g,0,0,.81,white)
      disc(g,0,0,.44,color)
      for(let i=0;i<4;i++){
        g.rotate(.5*PI)
        line(g,0,.88,0,1.68,white,.095)
      }
    }
    g.restore()
    if(!own)return
    // A small pointer stays beside the player's shadow even when the
    // far shoulder or the drop zone is off the phone screen.
    const via=w.invasion?Stunts.waypoint(c):goal
    const to=ground(cam,via===goal?p:point(via.s,via.t)),from=screen(cam,w)
    if(!to||!from)return
    const dx=to.x-from.x,dy=to.y-from.y
    if(hypot(dx,dy)<2.6*from.k)return
    g.save()
    if(place(g,from)){
      g.rotate(atan2(dy,dx))
      // A forward arrow must clear the sign above the runner's head.
      const x=(w.invasion&&dy<0&&Math.abs(dx)<-.47*dy?3.85:1.68)+.17*sin(5*time)
      g.translate(x,0)
      const size=max(1,min(1.75,28/from.k))
      g.scale(size,size)
      g.beginPath();g.moveTo(.42,0);g.lineTo(-.15,-.33)
      g.lineTo(0,0);g.lineTo(-.15,.33);g.closePath()
      g.lineWidth=.14;g.strokeStyle=white;g.stroke()
      fill(g,color,.08)
    }
    g.restore()
  }
  function invasion(g,cam,w,time){
    const {guard,style}=w.invasion
    if(!hidden(cam,guard)){
      DriverArt.draw(g,officer,time,cam,guard)
      g.save()
      if(place(g,screen(cam,guard,2))){
        g.translate(0,-.6)
        g.fillStyle=ink;g.fillRect(-.8,-.21,1.6,.42)
        g.fillStyle='#ffdf51';g.font='bold .29px sans-serif';g.textAlign='center'
        g.fillText('SECURITY',0,.11)
      }
      g.restore()
    }
    if(hidden(cam,w))return
    g.save()
    if(place(g,screen(cam,w,1.72))){
      // A fan's checkered pennant, foam crown or rabbit ears. None of
      // these banners is a marshal's yellow flag.
      const sway=.07*sin(w.stride)
      g.translate(sway,-.15)
      if(style===1){
        g.rotate(sway*1.6)
        g.beginPath();g.moveTo(-.3,.05);g.lineTo(-.45,-.43);g.lineTo(-.14,-.26)
        g.lineTo(0,-.58);g.lineTo(.14,-.26);g.lineTo(.45,-.43);g.lineTo(.3,.05)
        g.closePath();fill(g,'#ffd643');disc(g,0,-.13,.075,'#ef4653')
      }else if(style===2){
        for(const side of [-1,1]){
          const x=.23*side
          g.beginPath();g.ellipse(x,-.35,.135,.42,side*.38+sway,0,2*PI);fill(g,white)
          line(g,x*.82,-.19,x*1.38,-.51,'#ff689e',.093)
        }
      }
      const y=-1.03+sway
      line(g,.38,.66,.38,y,ink,.099)
      line(g,.38,.66,.38,y,white,.04)
      if(!style){
        for(let j=0;j<5;j++)for(let i=0;i<3;i++){
          g.fillStyle=(i+j)%2?ink:white
          g.fillRect(.4+j*.207,y+i*.205+.067*sin(6*time-j),.219,.219)
        }
      }else{
        g.fillStyle=ink;g.fillRect(-.56,y-.34,1.86,.71)
        g.fillStyle=style===1?'#ffe340':'#ffa5ca';g.fillRect(-.5,y-.28,1.74,.59)
        g.fillStyle=ink;g.font='bold .39px sans-serif';g.textAlign='center'
        g.fillText(style===1?'P1!':'HOP!',.37,y+.15)
      }
    }
    g.restore()
  }
  function canopy(g,cam,w,color){
    const a=w.chute
    if(hidden(cam,w))return
    // A narrowing shadow makes the actual contact point clear even
    // when the shoulder marker and pilot overlap on a tilted camera.
    const p0=point(w.s,w.t)
    g.save()
    if(project(cam,p0,p0.a+PI/2)){
      const radius=.8+w.z*.082
      g.lineWidth=.085;g.strokeStyle=a.flare?white:mint
      g.beginPath();g.arc(0,0,radius,0,2*PI);g.stroke()
      if(!a.open){
        g.globalAlpha=max(0,1-a.age*1.7)
        for(let i=0;i<10;i++){
          g.rotate(PI/5)
          const d=1+.8*a.age
          line(g,0,d,0,d+.54,white,.086)
        }
      }
    }
    g.restore()
    if(!a.open)return
    const p=screen(cam,w,w.z+1.22),top=screen(cam,w,w.z+4)
    if(!top)return
    g.save()
    if(place(g,p)){
      const inflate=.16+.84*a.open
      const dx=((top.x-p.x)/p.k-.055*a.vx)*inflate
      const dy=min(-1.58,(top.y-p.y)/p.k-.45)*inflate
      const span=(a.flare?2.02:2.43)*inflate,bank=.048*a.vx
      const edge=u=>[dx+span*u,dy+inflate*(.56*u*u+bank*u)]
      for(const u of [-1,-.5,.5,1]){
        const [x,y]=edge(u)
        line(g,.25*u,0,x,y,ink,.054)
        line(g,.25*u,0,x,y,white,.022)
      }
      // Nine inflated cells with scalloped edges and dark air inlets.
      for(let i=0;i<9;i++){
        const u=i*2/9-1
        const [x,y]=edge(u),[x2,y2]=edge(u+2/9)
        const cx=(x+x2)*.5,cy=(y+y2)*.5
        const h=(1.08-.31*u*u)*inflate
        g.beginPath();g.moveTo(x,y)
        g.quadraticCurveTo(cx,cy-.26*inflate,x2,y2)
        g.lineTo(x2,y2-h)
        g.quadraticCurveTo(cx,cy-h-.43*inflate,x,y-h);g.closePath()
        fill(g,i===4?orange:i%2?white:color,.04)
        line(g,x+.037,y-.2*inflate,x2-.037,y2-.2*inflate,ink,.076*inflate)
      }
    }
    g.restore()
  }
  function draw(g,cars,me,time,cam){
    for(const c of cars){
      const w=c.walk
      if(!w?.invasion&&!w?.chute)continue
      pad(g,cam,c,c===me,time)
      if(w.invasion)invasion(g,cam,w,time)
      else canopy(g,cam,w,c.color)
    }
  }
  return {draw}
})()
