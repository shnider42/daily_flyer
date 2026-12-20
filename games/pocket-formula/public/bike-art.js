'use strict'

// Road coordinates in metres. Bank the frame into a turn before lifting
// the fork around the rear axle, leaving the contact patch on the ground.
const BikeArt=(()=>{
  const {min,max,PI,sin,cos,abs}=Math
  const ink='#091223',black='#070d18',rubber='#293244',chrome='#c3d4e2',white='#f8fbeb',amber='#ffd240'
  function line(g,color,w,...points){
    g.strokeStyle=color;g.lineWidth=max(.55,w);g.beginPath();g.moveTo(points[0].x,points[0].y)
    for(let i=1;i<points.length;i++)g.lineTo(points[i].x,points[i].y)
    g.stroke()
  }
  function disc(g,color,p,r){
    g.fillStyle=color;g.beginPath();g.arc(p.x,p.y,r*p.k,0,2*PI);g.fill()
  }
  function paint(g,c,t,road,k,vacant,broken,hero,scale){
    const trim=broken?'#6f6864':c.color||amber,accent=c.accent||white
    const active=!vacant&&!broken
    const detailed=hero||scale>21
    const kick=active?sin(PI*min(1,abs(c.bash||0)*2)):0,side=c.bash>0?1:-1
    const lean=broken?1.32:vacant?-.16:(c.drift||0)*.64-side*kick*.11
    const pitch=active&&c.boosting?.47+.036*cos(t*11):0
    const cp=cos(pitch),sp=sin(pitch),cl=cos(lean),sl=sin(lean)
    const lift=c.jumpZ||0,tilt=lift?c.jumpPitch||0:0
    const ct=cos(tilt),st=sin(tilt)
    function p(x,y,h){
      const z=cl*h-sl*x-.35
      const forward=cp*(y+.81)-sp*z-.81,height=max(.03,sp*(y+.81)+cp*z+.35)
      return road(cl*x+sl*h,ct*forward-st*(height-.54),lift+st*forward+ct*(height-.54)+.54)
    }
    const stroke=(color,w,...pts)=>line(g,color,k*w,...pts)
    const near=p(.4,0,.7).k>p(-.4,0,.7).k?1:-1
    stroke(lift>.5?'#030b1c39':'#030b1c65',.67,road(.04,-.85,0),road(.04,.86,0))
    if(pitch){
      for(const d of [-1,1]){
        stroke('#ffe8499f',.11,road(d*.19,-.65,.05),road(d*.24,-1.86+.24*d*sin(t*21),.05))
        stroke('#ff692b',.095,p(d*.22,-.9,.52),p(d*.22,-1.48+.12*sin(t*30),.52))
      }
    }
    function wheel(y){
      const steer=y>0?(c.steer||0)*.24:0
      const joint=(a,r,out)=>p(out+steer*r*sin(a),y+r*sin(a),.352+r*cos(a))
      if(!detailed){
        stroke(ink,.246,p(0,y-.26,.35),p(0,y+.26,.35))
        stroke(ink,.21,p(0,y,.09),p(0,y,.61))
        return
      }
      // Narrow tread from overhead, round sidewall and moving spokes in
      // profile. Far and near sides share a single tyre carcass.
      const tyre=[],rim=[]
      for(let i=0;i<=14;i++){
        const a=PI*i/7
        tyre.push(joint(a,.24,0));rim.push(joint(a,.204,near*.093))
      }
      stroke(black,.223,...tyre);stroke(rubber,.122,...tyre)
      stroke(trim,.042,...rim)
      const axle=p(near*.104,y,.35)
      for(let j=0;j<5;j++)stroke(chrome,.023,axle,joint(j*PI*.4+t*(c.v||0)*2.8,.199,near*.093))
      disc(g,ink,axle,.091);disc(g,chrome,axle,.042)
    }
    wheel(.815);wheel(-.815)
    for(const d of [-1,1]){
      const x=d*.126
      stroke(ink,.139,p(x,-.81,.36),p(x,-.12,.53),p(x,.51,.74))
      stroke(chrome,.054,p(x,-.81,.36),p(x,-.12,.53))
      stroke(ink,.116,p(x,.81,.36),p(x,.543,1.036))
      stroke(amber,.061,p(x,.79,.399),p(x,.55,.987))
      stroke(ink,.157,p(2*x,-.33,.375),p(1.85*x,-1,.526))
      stroke(chrome,.109,p(2*x,-.39,.385),p(1.85*x,-.957,.51))
    }
    stroke(ink,.538,p(0,-.18,.528),p(0,.31,.598))
    stroke(rubber,.437,p(0,-.13,.541),p(0,.3,.599))
    const tail=p(0,-.936,.936),tank=p(0,.281,.878)
    stroke(ink,.383,tail,p(0,-.21,.74),tank)
    stroke(trim,.299,tail,p(0,-.21,.74),tank)
    stroke(ink,.345,p(0,-.47,.87),p(0,-.087,.839))
    stroke(ink,.532,p(0,.131,.818),tank)
    stroke(trim,.442,p(0,.131,.856),tank)
    stroke(accent,.103,p(0,.112,1.042),p(0,.39,1.023))
    stroke(ink,.117,p(-.41,.509,1.022),p(.41,.509,1.022))
    stroke(ink,.395,p(0,.65,1.01),p(0,.921,.883))
    stroke(trim,.308,p(0,.65,1.01),p(0,.921,.883))
    stroke('#344666',.249,p(0,.646,1.076),p(0,.788,1.014))
    stroke(white,.091,p(-.103,.996,.899),p(.103,.996,.899))
    stroke(c.pedal<0?'#ff5842':'#c72135',.094,p(-.117,-1.02,.928),p(.117,-1.02,.928))
    if(!active)return
    const torso=.261-.39*pitch-.21*kick,seat=p(0,-.239,.988)
    const neck=p(-side*kick*.11,torso,1.385+.21*kick+.26*pitch)
    function limbs(d){
      const hit=d===side?kick:0
      const knee=p(d*(.27+.329*hit),.129, .67+.331*hit)
      const boot=p(d*(.29+.87*hit),-.267+.317*hit,.383+.563*hit)
      const toe=p(d*(.292+1.04*hit),-.103+.19*hit,.373+.57*hit)
      if(hit>.32)for(let j=1;j<=2;j++){
        const x=d*(.32+hit*(.72+.18*j))
        stroke('#ffec91',.037,p(x,-.14,.834),p(x*.81,-.32,.7),p(x*.7,-.369,.61))
      }
      stroke(ink,.236,seat,knee,boot);stroke(trim,.158,seat,knee)
      stroke(rubber,.14,knee,boot);stroke(ink,.195,boot,toe);stroke(white,.064,boot,toe)
      const shoulder=p(d*.223-side*kick*.11,torso,1.344+.19*kick+.26*pitch)
      const elbow=p(d*(.358+.067*hit),.181,1.117+.104*kick)
      const fist=p(d*.337,.505,1.055)
      stroke(ink,.202,neck,shoulder,elbow,fist);stroke(trim,.129,neck,shoulder,elbow)
      stroke(accent,.079,elbow,fist);disc(g,white,fist,.069)
    }
    limbs(-near)
    stroke(ink,.523,seat,neck);stroke(trim,.432,seat,neck)
    stroke(accent,.207,seat,neck);limbs(near)
    const head=p(-side*kick*.127,torso+.134,1.594+.159*kick+.197*pitch)
    disc(g,ink,head,.243);disc(g,white,head,.208)
    const viz=(x,y,z)=>p(x-side*kick*.127,torso+.134+y,1.594+.159*kick+.197*pitch+z)
    stroke(ink,.131,viz(-.17,.086,0),viz(0,.21,-.013),viz(.17,.086,0))
    stroke('#63e5fc',.046,viz(-.139,.113,.016),viz(0,.218,.017),viz(.138,.11,.023))
    stroke(trim,.072,viz(0,-.198,-.036),viz(0,-.131,.154),viz(0,.052,.205))
  }
  return {paint}
})()
