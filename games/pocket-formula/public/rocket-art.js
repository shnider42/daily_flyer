'use strict'

// Bright toy colours and a star that carries through
// from the driver's shoulder to the trail and pop. No particle history.
const RocketArt=(()=>{
  const ink='#0d142d',yellow='#ffeb40',orange='#ff7323',pink='#f73571',sky='#47f6ff',white='#ffffe8'
  const confetti=[yellow,sky,pink,white]
  function line(g,paint,width,a,b){
    g.lineWidth=width;g.strokeStyle=paint
    g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
  }
  function dot(g,paint,x,y,r){
    g.fillStyle=paint;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()
  }
  function star(g,paint,x,y,r,angle,points=5){
    g.fillStyle=paint;g.beginPath()
    for(let i=0;i<points*2;i++){
      const a=angle+i*PI/points,m=i%2?r*.48:r
      g.lineTo(x+m*sin(a),y-m*cos(a))
    }
    g.closePath();g.fill()
  }
  function firing(c,w){
    return !!(c.rockets?.age<.67&&w===c.walk&&w.post&&!w.hit&&!w.camera&&!w.jump&&!w.scoot&&
      !w.kart&&!w.kit&&!w.work&&!w.reviving&&!w.flag&&w.ride==null&&!(w.thrown&&w.throwTime<.5))
  }
  function launcher(g,c,joint,hip,lean){
    const elapsed=c.rockets.age
    const bounce=.15*sin(min(1,elapsed*4)*PI)
    const p=(d,h=0)=>joint(.32,lean+d-bounce,hip+.54+h+.08*d)
    const left=joint(-.08,lean+.43-bounce,hip+.39),right=p(.09,-.24)
    line(g,ink,.14,p(.09),right)
    line(g,ink,.42,p(-.61),p(.73))
    line(g,pink,.33,p(-.61),p(.73))
    line(g,white,.05,p(-.48,.105),p(.56,.105))
    line(g,ink,.45,p(.55),p(.68))
    line(g,sky,.35,p(.55),p(.68))
    line(g,ink,.43,p(-.54),p(-.49))
    line(g,yellow,.343,p(-.54),p(-.49))
    dot(g,ink,...p(.2),.195)
    star(g,yellow,...p(.2),.17,elapsed*4)
    if(elapsed<.16)star(g,white,...p(.94),.52*(1-elapsed/.16),elapsed*12,8)
    return {'-1':left,1:right}
  }
  function preview(g,w,cam){
    const r={s:w.s,t:w.t,yaw:w.yaw}
    // With a tilted camera the helmet covers the first forward marker.
    const start=1.55+2.35*cam.sr*max(0,cos(w.yaw))
    for(let i=0;i<4;i++){
      const wall=Rockets.advance(r,i?1.55:start)
      const p=point(r.s,r.t)
      if(!project(cam,p,p.a+PI/2+r.yaw))continue
      if(wall){
        if(i<2)for(const side of [-1,1]){
          line(g,ink,.25,[-.32,side*.32],[.32,-side*.32])
          line(g,pink,.139,[-.32,side*.32],[.32,-side*.32])
        }
        break
      }
      g.globalAlpha=1-i*.16
      for(const side of [-1,1]){
        line(g,ink,.2,[0,-.3],[side*.36,.12])
        line(g,yellow,.095,[0,-.3],[side*.36,.12])
      }
    }
  }
  function flight(g,r,cam,p){
    // Tilt with the road and keep the shadow on the tarmac.
    if(project(cam,p,p.a+PI/2+r.yaw)){
      g.fillStyle='#090c2366';g.beginPath();g.ellipse(0,0,.27,.62,0,0,2*PI);g.fill()
    }
    if(!project(cam,p,p.a+PI/2+r.yaw,1.25))return
    const span=clamp(r.age*Rockets.speed-1.35,0,7)
    for(let j=7;j>=1;j--){
      const phase=j/8
      const x=.14*sin(r.age*32+j*4)
      dot(g,'#fff6de70',x,.28+phase*span,.17+.35*phase)
      if(!(j%2))star(g,sky,x*3.5,.32+phase*span,.17,r.age*18+j,4)
    }
    line(g,orange,.38,[0,.15],[0,.57+span*.32])
    line(g,yellow,.2,[0,.15],[0,.52+span*.26])
    line(g,white,.087,[0,.15],[0,.48+span*.18])
    for(const i of [-1,1]){
      line(g,ink,.24,[0,0],[i*.36,.42])
      line(g,pink,.15,[0,0],[i*.36,.42])
    }
    line(g,ink,.56,[0,-.49],[0,.21])
    line(g,white,.427,[0,-.49],[0,.21])
    line(g,pink,.427,[0,-.49],[0,-.39])
    dot(g,ink,0,-.08,.176);dot(g,sky,0,-.08,.117)
  }
  function pop(g,r,cam,center){
    const u=r.pop/Rockets.fade,k=center.k
    const spread=1-(1-u)**3
    g.setTransform(D*k,0,0,D*k,D*center.x,D*center.y)
    g.globalAlpha=1-u
    g.strokeStyle=yellow;g.lineWidth=.19*(1-u)
    g.beginPath();g.ellipse(0,0,4.5*spread,4.5*cam.cr*spread,0,0,2*PI);g.stroke()
    g.translate(0,-cam.sr*(.8+.8*u))
    for(let j=0;j<16;j++){
      const a=j*2.4+.4*u,dist=(2.6+j%5*.54)*spread
      const x=cos(a)*dist,y=sin(a)*dist*(.61+.39*cam.cr)+u*u*1.15
      star(g,confetti[j%4],x,y,.18+.125*sin(j*4),a+u*7,4)
    }
    if(u>.7)return
    const size=(1-u/.7)*(.93+2.4*spread)
    star(g,pink,0,0,size*1.17,.14+u,12)
    star(g,orange,0,0,size,.03+u,12)
    star(g,yellow,0,0,size*.77,-.18-u,7)
    star(g,white,0,0,size*.48,-u*3)
  }
  function draw(g,cars,me,time,cam){
    if(typeof gearOpen!=='undefined'&&gearOpen&&Rockets.ready(me)&&!me.walk.instrument){
      g.save();g.lineCap='round'
      preview(g,me.walk,cam)
      g.restore()
    }
    for(const c of cars){
      const r=c.rockets
      if(!r||r.pop==null||r.pop>=Rockets.fade||
         typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,r.s))continue
      const p=point(r.s,r.t),center=ground(cam,p)
      if(!center||center.k<1.5)continue
      const {x,y,k}=center
      if(x< -8*k||x>W+8*k||y< -8*k||y>H+9*k)continue
      g.save();g.lineCap='round'
      if(r.pop<0)flight(g,r,cam,p)
      else pop(g,r,cam,center)
      g.restore()
    }
  }
  return {draw,launcher,firing}
})()
