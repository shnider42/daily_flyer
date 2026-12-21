'use strict'

// Don Ritmo rides a floating record. Every pose, downbeat and piece of
// confetti uses the age of the call, so spectators can join mid-phrase.
const RitmoArt=(()=>{
  const {sin,cos,PI,min,max}=Math,tau=2*PI
  const ink='#170f34',plum='#462474',aqua='#2effde',sea='#079994'
  const gold='#ffda36',coral='#ff4067',cream='#fffadd',violet='#a174ff'
  const colors=[aqua,gold,coral,cream,violet]
  function dot(g,c,x,y,w,h=w){
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.fill()
  }
  function path(g,c,width,...xy){
    g.beginPath();g.moveTo(xy[0],xy[1])
    for(let i=2;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1])
    if(width){g.lineWidth=width;g.strokeStyle=c;g.stroke()}
    else{g.fillStyle=c;g.closePath();g.fill()}
  }
  function disc(g,t,kick){
    dot(g,'#15044450',0,14,49+kick*9,11)
    dot(g,ink,0,6,49,13)
    dot(g,aqua,0,5,47,11)
    dot(g,plum,0,3,48,11)
    dot(g,ink,0,0,49,11)
    dot(g,'#5d3987',0,-1,43,8.4)
    dot(g,ink,0,-1,40,7.5)
    // Opposed highlights rotate in the plane of the vinyl.
    const a=t*3.2
    for(const d of [-1,1]){
      path(g,'#966fca',0,0,-1,d*41*cos(a),d*8*sin(a)-1,d*41*cos(a+.37),d*8*sin(a+.37)-1)
      for(let i=0;i<4;i++){
        const x=8*i+4,y=13-.0025*x*x
        path(g,colors[(i+Math.floor(t*8))%4],2.6,d*x,y,d*(x+3),y-.1*i)
      }
    }
    dot(g,coral,0,-1,18,4.8)
    dot(g,gold,0,-1,10,3)
  }
  function leg(g,d,x,y,step){
    const lift=max(0,d*step),boot=d*(15+13*lift),height=-6-lift*10
    const pts=[x+7*d,y,boot-d*6,height-10,boot,height]
    path(g,ink,13,...pts);path(g,plum,8,...pts)
    g.save();g.translate(boot,height);g.scale(d,1);g.rotate(-.48*lift)
    path(g,ink,4,-6,-6,3,-6,7,-2,12,-1,13,5,-6,5,-6,-6)
    path(g,coral,0,-6,-6,3,-6,7,-2,12,-1,13,5,-6,5)
    path(g,cream,3,-5,3,11,3)
    path(g,gold,2,-2,-2,4,-4)
    g.restore()
  }
  function arm(g,d,swing,t,kick){
    g.save();g.scale(d,1)
    const lift=.5+.48*swing*d,hand=42+5*lift,high=-3-18*lift-kick*10
    const elbow=32+5*lift,bend=6-8*lift
    const pts=[14,-8,elbow,bend,hand,high]
    path(g,ink,13,...pts);path(g,aqua,7,...pts)
    path(g,coral,10,14,-8,23,-2)
    path(g,gold,3,26,-6,20,2)
    g.translate(hand,high)
    g.rotate(.34+.37*sin(4*tau*t+d)+.25*lift)
    path(g,ink,7,0,6,0,-13);path(g,'#ff9c39',3,0,6,0,-13)
    dot(g,ink,0,-18,10,13);dot(g,d>0?coral:gold,0,-18,7.5,10)
    path(g,d>0?gold:coral,4,-6,-15,6,-15)
    dot(g,cream,-2,-22,2.2,3)
    dot(g,ink,0,0,8);dot(g,cream,0,-1,5.5)
    dot(g,cream,-4,1,2.6)
    g.restore()
  }
  function head(g,t,swing,hop,kick){
    g.save();g.translate(3*swing,-34-3*hop);g.rotate(.13*swing-.06*kick)
    // Carry handle, antenna, tuning buttons and two mirrored woofer lenses.
    const tip=37+4*sin(t*tau*2)
    path(g,ink,3,24,-12,tip,-32);dot(g,ink,tip,-32,5);dot(g,coral,tip,-32,3)
    path(g,ink,7,-15,-15,-15,-26,15,-26,15,-15)
    path(g,aqua,2.5,-15,-17,-15,-26,15,-26,15,-17)
    path(g,ink,9,-27,-17,-22,-17)
    path(g,coral,5,-27,-18,-22,-18)
    path(g,ink,45,-14,0,14,0)
    // A squared-off, two-tone receiver case.
    path(g,ink,10,-28,-15,28,-15,28,16,-28,16,-28,-15)
    g.fillStyle='#f97a32';g.fillRect(-29,-16,58,33)
    g.fillStyle=gold;g.fillRect(-29,-16,58,28)
    path(g,cream,2,-26,-14,15,-14)
    path(g,ink,6,-32,-8,32,-8)
    for(const d of [-1,1]){
      const x=d*15
      dot(g,ink,x,-2,13.5,12)
      dot(g,plum,x,-2,10,9)
      dot(g,aqua,x,-2,7+1.5*kick)
      dot(g,ink,x,-2,5+1.5*kick)
      path(g,cream,2.3,x-7,-3,x-2,-8)
    }
    path(g,ink,3,-5,-3,0,-5,5,-3)
    dot(g,ink,0,9,9,4.5+2*hop)
    path(g,cream,2.8,-6,7,5,7)
    dot(g,coral,1,11+hop,4,1.8)
    for(const d of [-1,1])path(g,coral,3,17*d,12,23*d,12)
    g.restore()
  }
  function dance(g,t,kick){
    const beat=t*tau,hop=(1-cos(2*beat))*.5,swing=sin(beat)
    const x=swing*6,y=-26-6*hop-4*kick
    for(const d of [-1,1])leg(g,d,x,y,swing)
    g.save();g.translate(x,y);g.rotate(.11*cos(beat))
    for(const d of [-1,1])arm(g,d,swing,t,kick)
    path(g,ink,6,-14,-16,14,-16,19,3,0,1,-19,3,-14,-16)
    path(g,coral,0,-14,-16,14,-16,19,3,0,1,-19,3)
    path(g,cream,0,-9,-15,8,-15,4,2,-4,2)
    for(const d of [-1,1]){
      path(g,aqua,0,d*14,-17,d*15,-8,d*8,-6,d*5,2,d*4,-14)
      path(g,gold,2.4,d*12,-6,d*15,-3,d*10,-2)
    }
    path(g,ink,1.5,-6,-11,swing*3,-3,6,-11)
    dot(g,gold,swing*3,-3,3.1)
    head(g,t,swing,hop,kick)
    g.restore()
  }
  function party(g,t,elapsed){
    for(let i=0;i<16;i++){
      const phase=elapsed-i%4*.04
      if(phase<0||phase>1.14)continue
      const x=(i%2?1:-1)*(26+phase*(42+i%7*6))+4*cos(i+t*8)
      const y=-34-(190+i%5*26)*phase+275*phase*phase
      g.save();g.translate(x,y);g.rotate(i+t*11)
      g.fillStyle=colors[i%5];g.fillRect(-2,-5,4,10)
      g.restore()
    }
    for(const d of [-1,1]){
      const u=(t*1.15+d*.25+1)%1
      g.save();g.translate((68+7*sin(6*u))*d,-37-u*80)
      g.rotate(.23*d);g.globalAlpha*=sin(PI*u)
      const c=d<0?gold:aqua
      path(g,ink,7,0,0,0,-12,6,-10);dot(g,ink,-4,0,8,6)
      path(g,c,3,0,0,0,-12,6,-10);dot(g,c,-4,0,5,3.5)
      g.restore()
    }
  }
  function greeting(g,t){
    g.save()
    g.globalAlpha*=min(1,(1.75-t)*4)
    g.translate(-8,-135+3*cos(t*tau))
    g.rotate(-.055)
    path(g,ink,38,-36,0,36,0)
    path(g,ink,0,-18,15,0,30,-2,15)
    path(g,cream,32,-36,0,36,0)
    path(g,cream,0,-16,13,-4,23,-6,12)
    g.fillStyle=ink;g.font='italic 900 21px Arial';g.textAlign='center';g.textBaseline='middle'
    g.fillText('¡A bailar!',-1,1)
    g.restore()
  }
  // Sample the same 20 m neighbourhood in circuit coordinates, including
  // through bends, along banks and across the start/finish seam.
  function ripple(g,cam,e,elapsed){
    if(elapsed<0||elapsed>1)return
    const r=Ritmo.radius*(1-(1-elapsed)**2)
    g.save();g.globalAlpha*=.76*(1-elapsed*elapsed)
    let open=false
    g.beginPath()
    for(let i=0;i<=48;i++){
      const a=tau*i/48,q=ground(cam,point(e.s+r*cos(a),e.t+r*sin(a)))
      if(!q){open=false;continue}
      if(open)g.lineTo(q.x,q.y)
      else g.moveTo(q.x,q.y)
      open=true
    }
    g.lineWidth=6;g.strokeStyle='#33136a99';g.stroke()
    g.lineWidth=2.5;g.strokeStyle=Math.floor(e.age/2)%2?gold:aqua;g.stroke()
    g.restore()
  }
  function draw(g,cars,me,time,cam){
    const e=Ritmo.show(cars)
    if(!e||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,e.s))return
    const origin=point(e.s,e.t),q=ground(cam,origin)
    if(!q)return
    const local=e.owner===me.id
    const distance=Math.hypot(origin.x-cam.p.x,origin.y-cam.p.y)
    if(!local&&distance>68)return
    const t=e.age,elapsed=t<1?-1:(t-1)%2
    const kick=elapsed<0?0:max(0,1-elapsed*3.4)**2
    const enter=min(1,t*4,(Ritmo.duration-t)*3)
    const reach=local?1:min(1,(68-distance)/28)
    const size=min(W*.00187,H*.00148)*min(1,q.k/cam.k)*(local?1:.83)
    // Leave the caller's nose and the braking line clear, even in the
    // low onboard view. The stage stays anchored to the projected caller.
    const x=q.x+size*(local?134:88),y=q.y-size*(local?38+65*(cam.onboard||0):41)
    g.save();g.setTransform(D,0,0,D,0,0)
    g.globalAlpha=enter*reach;g.lineCap=g.lineJoin='round'
    ripple(g,cam,e,elapsed)
    if(x>-105*size&&x<W+105*size&&y>0&&y<H+165*size){
      // Fade a passing rival's stage as it crosses our own driver.
      if(!local){
        const gap=Math.hypot(x-cam.x,y-53*size-cam.y)
        g.globalAlpha*=min(1,.37+gap/(130*size))
      }
      g.translate(x,y+size*(4*cos(t*tau)+48*(1-enter)**2))
      g.scale(size,size)
      disc(g,t,kick)
      dance(g,t,kick)
      party(g,t,elapsed)
      if(t<1.75&&size>.43)greeting(g,t)
    }
    g.restore()
  }
  return {draw}
})()
