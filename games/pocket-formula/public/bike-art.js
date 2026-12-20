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
  // Detached riders keep their own track position. Convert it back into
  // the bike's view once, including whichever way the bike has spun.
  function fallen(g,c,road,trim,accent){
    const m=c.moto,r=m.rider
    const bike=point(c.s,c.t),rider=point(r.s,r.t)
    const angle=bike.a+c.yaw,x=rider.x-bike.x,y=rider.y-bike.y
    const right=y*cos(angle)-x*sin(angle),forward=x*cos(angle)+y*sin(angle)
    const yaw=rider.a+r.yaw-angle,cy=cos(yaw),sy=sin(yaw)
    const age=m.age,side=m.side,high=m.crash==='high',z=max(0,r.z)
    const mount=age>.4?1-m.down:0
    const tuck=min(1,max(0,1-age*(high?1.6:3.9))+mount)
    // A highside pitches the body forward in the air. A lowside rolls
    // onto a hip. At road contact the limbs spread and come to rest.
    const pitch=high?2*PI*min(1,age/.72):0
    const roll=side*(high?.65*sin(PI*min(1,age/.72)):1.28*tuck)
    const cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll)
    const fade=Math.exp(-age*2.1)*(1-mount)
    const bounce=fade*sin(age*25)
    const hip=.17+z+.77*mount+.37*tuck*(1-mount)
    function p(x,y,h){
      const across=cr*x+sr*h,up=cr*h-sr*x
      const along=cp*y+sp*up-.21*mount
      return road(right+cy*across+sy*along,forward+cy*along-sy*across,max(.09,hip+cp*up-sp*y))
    }
    const pelvis=p(0,0,0),neck=p(0,.45,.035+.31*tuck)
    const stroke=(color,w,...pts)=>line(g,color,pelvis.k*w,...pts)
    stroke(z>.65?'#030b1c33':'#030b1c65',.52,
      road(right-sy*.63,forward-cy*.63,0),road(right+sy*.55,forward+cy*.55,0))
    for(const d of [-1,1]){
      const kick=d*side*fade,inside=d===side?1-tuck:0
      const knee=p(d*(.19+.095*kick+.17*inside),-.405+.58*tuck+.14*inside,.05+.14*bounce-.3*tuck)
      const foot=p(d*(.29-.12*kick-.09*inside),-.813+.72*tuck+.17*inside,-.04+.12*kick-.44*tuck)
      const toe=p(d*(.36-.12*kick-.15*inside),-.92+.96*tuck+.17*inside,-.06-.47*tuck)
      stroke(ink,.214,pelvis,knee,foot,toe)
      stroke(trim,.144,pelvis,knee);stroke(rubber,.126,knee,foot)
      stroke(white,.095,foot,toe)
      const shoulder=p(d*.205,.419,.012+.29*tuck)
      const elbow=p(d*(.452+.103*bounce-.09*mount),.216+.165*kick+.22*mount+.26*inside,.06+.076*kick)
      const fist=p(d*(.52-.19*mount+.17*inside),-.06+.22*kick+.71*mount+.56*inside,.018+.16*fade)
      stroke(ink,.197,neck,shoulder,elbow,fist)
      stroke(trim,.135,neck,shoulder,elbow);stroke(accent,.082,elbow,fist)
      disc(g,white,fist,.078)
    }
    stroke(ink,.476,pelvis,neck);stroke(trim,.387,pelvis,neck)
    stroke(accent,.145,pelvis,neck)
    const helmet=p(.06*bounce,.713,.057+.45*tuck)
    disc(g,ink,helmet,.234);disc(g,white,helmet,.204)
    stroke(ink,.112,p(-.144,.779,.116+.45*tuck),p(.144,.779,.116+.45*tuck))
    stroke('#63e5fc',.045,p(-.118,.79,.15+.45*tuck),p(.118,.79,.15+.45*tuck))
  }
  // A brief fan of hot metal scrapes along the asphalt or throws up
  // loose stones. The persistent dust plume comes from particlesStep.
  function spray(g,c,t,road,scale){
    const m=c.moto,d=m.side,earth=c.gravel||c.surface&&c.surface!=='asphalt'
    const strength=min(1,c.v/24)*m.down
    if(strength<.13||c.jumpZ>0||scale<5)return
    const a=cos(c.yaw),b=sin(c.yaw)
    for(let i=0;i<(scale>17?8:4);i++){
      const u=(t*4.2+i*.619)%1,f=u*strength*(.8+i*.32)
      const x=d*.6+f*(b+.26*sin(i*16.3)),y=-.22-f*a,h=.085+strength*u*(1-u)*(i%3+.52)
      const p=road(x,y,h)
      if(earth)disc(g,i%2?'#604538':'#c59d76',p,.068*(1-.7*u))
      else line(g,i%2?'#ff992ddd':'#fff2ad',.045*p.k,p,road(x-b*.31,y+a*.31,h+.052))
    }
  }
  function paint(g,c,t,road,k,vacant,broken,hero,scale){
    const trim=broken?'#6f6864':c.color||amber,accent=c.accent||white
    const m=c.moto,crash=!!(m?.crash&&!vacant&&!broken)
    const active=!vacant&&!broken&&!crash
    const down=crash?m.down:0,bank=m?.lean??c.drift??0
    const shake=active?m?.shake||0:0
    const detailed=hero||scale>21
    const kick=active?sin(PI*min(1,abs(c.bash||0)*2)):0,side=c.bash>0?1:-1
    // Continue the bank into a fall. On remount the bike comes all the
    // way up before the rider regains the controls.
    const lean=broken?1.32:vacant?-.16:crash?m.side*(down*1.48+(m.age<.4?.67*(1-down):0)):
      bank*.84-side*kick*.11+.052*shake
    const hang=active?bank*.178*(1-kick):0
    const bar=active?(c.steer||0)*.19+.51*shake:0
    const cb=cos(bar),sb=sin(bar)
    const pitch=active&&c.boosting?.47+.036*cos(t*11):0
    const cp=cos(pitch),sp=sin(pitch),cl=cos(lean),sl=sin(lean)
    const lift=c.jumpZ||0,tilt=lift?c.jumpPitch||0:0
    const ct=cos(tilt),st=sin(tilt)
    function p(x,y,h){
      const z=cl*h-sl*x-.35+.27*down
      const forward=cp*(y+.81)-sp*z-.81,height=max(.03,sp*(y+.81)+cp*z+.35)
      return road(cl*x+sl*h,ct*forward-st*(height-.54),lift+st*forward+ct*(height-.54)+.54)
    }
    const stroke=(color,w,...pts)=>line(g,color,k*w,...pts)
    const near=p(.4,0,.7).k>p(-.4,0,.7).k?1:-1
    const shadow=.49*sl
    stroke(lift>.5?'#030b1c39':'#030b1c65',.67+.24*down,road(shadow,-.85,0),road(shadow,.86,0))
    if(crash)spray(g,c,t,road,scale)
    if(pitch){
      for(const d of [-1,1]){
        stroke('#ffe8499f',.11,road(d*.19,-.65,.05),road(d*.24,-1.86+.24*d*sin(t*21),.05))
        stroke('#ff692b',.095,p(d*.22,-.9,.52),p(d*.22,-1.48+.12*sin(t*30),.52))
      }
    }
    function wheel(y){
      const x=y>0?.108*shake:0
      const joint=(a,r,out)=>p(x+out+(y>0?sb*r*sin(a):0),y+(y>0?cb:1)*r*sin(a),.352+r*cos(a))
      if(!detailed){
        stroke(ink,.246,joint(-PI/2,.26,0),joint(PI/2,.26,0))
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
      const axle=p(x+near*.104,y,.35)
      for(let j=0;j<5;j++)stroke(chrome,.023,axle,joint(j*PI*.4+t*(c.v||0)*2.8,.199,near*.093))
      disc(g,ink,axle,.091);disc(g,chrome,axle,.042)
    }
    wheel(.815);wheel(-.815)
    for(const d of [-1,1]){
      const x=d*.126
      stroke(ink,.139,p(x,-.81,.36),p(x,-.12,.53),p(x,.51,.74))
      stroke(chrome,.054,p(x,-.81,.36),p(x,-.12,.53))
      stroke(ink,.116,p(x+.108*shake,.81,.36),p(x,.543,1.036))
      stroke(amber,.061,p(x+.108*shake,.79,.399),p(x,.55,.987))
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
    stroke(ink,.117,p(-.41*cb,.509+.41*sb,1.022),p(.41*cb,.509-.41*sb,1.022))
    stroke(ink,.395,p(0,.65,1.01),p(0,.921,.883))
    stroke(trim,.308,p(0,.65,1.01),p(0,.921,.883))
    stroke('#344666',.249,p(0,.646,1.076),p(0,.788,1.014))
    stroke(white,.091,p(-.103,.996,.899),p(.103,.996,.899))
    stroke(c.pedal<0?'#ff5842':'#c72135',.094,p(-.117,-1.02,.928),p(.117,-1.02,.928))
    if(crash&&m.rider)fallen(g,c,road,trim,accent)
    if(!active)return
    const torso=.261-.39*pitch-.21*kick,seat=p(.54*hang,-.239,.988)
    const neck=p(hang-side*kick*.11,torso,1.385+.21*kick+.26*pitch)
    function limbs(d){
      const hit=d===side?kick:0
      const inside=max(0,d*hang)
      const knee=p(d*(.27+.329*hit+inside),.129,.67+.331*hit-.61*inside)
      const boot=p(d*(.29+.87*hit),-.267+.317*hit,.383+.563*hit)
      const toe=p(d*(.292+1.04*hit),-.103+.19*hit,.373+.57*hit)
      if(hit>.32)for(let j=1;j<=2;j++){
        const x=d*(.32+hit*(.72+.18*j))
        stroke('#ffec91',.037,p(x,-.14,.834),p(x*.81,-.32,.7),p(x*.7,-.369,.61))
      }
      stroke(ink,.236,seat,knee,boot);stroke(trim,.158,seat,knee)
      stroke(rubber,.14,knee,boot);stroke(ink,.195,boot,toe);stroke(white,.064,boot,toe)
      if(inside>.09)disc(g,white,knee,.094)
      const shoulder=p(hang+d*.223-side*kick*.11,torso,1.344+.19*kick+.26*pitch)
      const elbow=p(.62*hang+d*(.358+.067*hit),.181-.12*d*sb,1.117+.104*kick)
      const fist=p(d*.337*cb,.505-d*.337*sb,1.055)
      stroke(ink,.202,neck,shoulder,elbow,fist);stroke(trim,.129,neck,shoulder,elbow)
      stroke(accent,.079,elbow,fist);disc(g,white,fist,.069)
    }
    limbs(-near)
    stroke(ink,.523,seat,neck);stroke(trim,.432,seat,neck)
    stroke(accent,.207,seat,neck)
    if(detailed){
      // Hump and contrasting leather panels on the back of the suit.
      const panel=p(hang*.79,-.057,1.31+.17*kick)
      stroke(ink,.15,seat,panel);stroke(trim,.081,seat,panel)
      stroke(white,.053,p(.75*hang-.125,-.062,1.326),p(.75*hang+.125,-.062,1.326))
    }
    limbs(near)
    const head=p(hang-side*kick*.127,torso+.134,1.594+.159*kick+.197*pitch)
    disc(g,ink,head,.243);disc(g,white,head,.208)
    const viz=(x,y,z)=>p(hang+x-side*kick*.127,torso+.134+y,1.594+.159*kick+.197*pitch+z)
    stroke(ink,.131,viz(-.17,.086,0),viz(0,.21,-.013),viz(.17,.086,0))
    stroke('#63e5fc',.046,viz(-.139,.113,.016),viz(0,.218,.017),viz(.138,.11,.023))
    stroke(trim,.072,viz(0,-.198,-.036),viz(0,-.131,.154),viz(0,.052,.205))
  }
  return {paint}
})()
