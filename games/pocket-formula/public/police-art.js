'use strict'

// Draw each pursuit unit from its authoritative position. Scale only the
// distant detailing back, retaining the silhouette, lights and obstacles.
const PoliceArt=(()=>{
  const {cos,sin,PI,min,max,abs}=Math
  const ink='#08111f',navy='#192d4b',steel='#577087',white='#edf6fd',gold='#ffd459'
  const red='#ff3347',blue='#178dff',glass='#274868',ash='#504945'
  const hidden=(cam,s)=>typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s)
  function line(g,c,w,...pts){
    g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.moveTo(...pts[0])
    for(let i=1;i<pts.length;i++)g.lineTo(...pts[i])
    g.stroke()
  }
  function fill(g,c,...pts){
    g.fillStyle=c;g.beginPath();g.moveTo(...pts[0])
    for(let i=1;i<pts.length;i++)g.lineTo(...pts[i])
    g.closePath();g.fill()
  }
  function dot(g,c,p,r,h=r){
    g.fillStyle=c;g.beginPath();g.ellipse(...p,r,h,0,0,PI*2);g.fill()
  }
  // Body panels follow the local road bank and hill. Express points in
  // screen-aligned metres relative to the vehicle centre.
  function projector(cam,q,rotation){
    const co=cos(rotation),si=sin(rotation),{cr,sr,f,bank=0,hill}=cam
    const slope=hill?(hill.projectRow(q.row+.02)-hill.projectRow(q.row-.02))/.04:1
    return (x,y,h=0)=>{
      const dx=x*co+y*si,row=(x*si-y*co+bank*dx)*slope
      const depth=(row*sr+h*cr)/f,scale=1/max(.52,1-depth*q.k)
      return [(dx+depth*(q.x-cam.x))*scale,(row*cr-h*sr+depth*(q.y-cam.y))*scale]
    }
  }
  function lid(g,p,c,w,a,b,z){
    fill(g,c,p(-w,a,z),p(w,a,z),p(w,b,z),p(-w,b,z))
  }
  // Extruded, bevelled silhouette with a narrower top deck.
  function hull(g,p,side,top,w,a,b,h,z,taper=.09){
    const u=w-taper
    for(const d of [-1,1]){
      fill(g,side,p(w*d,a,h),p(w*d,b,h),p(u*d,b-taper,z),p(u*d,a+taper,z))
      const y=d===1?b:a,r=y-d*taper
      fill(g,side,p(-w,y,h),p(w,y,h),p(u,r,z),p(-u,r,z))
    }
    lid(g,p,top,u,a+taper,b-taper,z)
  }
  function lights(g,p,time,w,y,h){
    line(g,ink,.289,p(-w,y,h),p(w,y,h))
    for(const d of [-1,1]){
      const lit=d*sin(time*14)>0,tint=d<0?blue:red
      const lens=p(.73*d*w,y,h+.086)
      line(g,tint,.221,p(.21*w*d,y,h+.071),p(w*d,y,h+.071))
      if(!lit)continue
      dot(g,tint+'52',lens,.531)
      dot(g,tint+'7f',lens,.317)
      line(g,white,.119,p(.46*w*d,y,h+.092),p(.92*w*d,y,h+.092))
    }
  }
  function badge(g,p,y,z){
    const b=(x,h)=>p(x,y+h,z)
    fill(g,gold,b(-.33,.156),b(0,.27),b(.33,.156),b(.269,-.183),b(0,-.36),b(-.269,-.183))
    fill(g,navy,b(-.184,.117),b(0,.18),b(.184,.117),b(0,-.173))
  }
  function car(g,p,u,t,dead,fine){
    const fast=u.role==='interceptor',body=dead?ash:fast?ink:navy
    const roof=dead?ash:fast?navy:white,h=dead?.893:fast?1.24:1.46
    const w=fast?1.025:.987
    lid(g,p,'#03091368',w+.13,-2.45,2.48,0)
    hull(g,p,ink,body,w,-2.34,2.36,.195,.891)
    for(const d of [-1,1]){
      const edge=(y,z)=>p(w*d,y,z)
      line(g,roof,.36,edge(-.999,.58),edge(.977,.58))
      line(g,dead?ink:gold,.087,edge(-2.212,.769),edge(2.18,.769))
      for(const y of [-1.48,1.54]){
        line(g,ink,.297,edge(y-.243,.246),edge(y+.243,.246))
        if(fine)line(g,steel,.156,edge(y-.141,.334),edge(y+.141,.334))
      }
      line(g,ink,.206,p(.514*d,2.248,.851),p(.827*d,2.248,.851))
      if(dead)continue
      line(g,white,.119,p(.512*d,2.265,.879),p(.846*d,2.214,.879))
      line(g,red,.135,p(.434*d,-2.269,.83),p(.848*d,-2.242,.83))
      if(fast){
        line(g,gold,.098,p(.631*d,.975,.902),p(.376*d,2.08,.91))
        line(g,steel,.093,p(.654*d,-1.93,.784),p(.654*d,-2,1.079))
      }
    }
    hull(g,p,dead?ink:glass,roof,.841,-1.39,1.29,.889,h,.274)
    if(dead){
      line(g,ink,.136,p(-.471,-.551,h),p(.127,.007,h),p(-.23,.799,h))
      return
    }
    if(fine){
      for(const d of [-1,1]){
        line(g,body,.121,p(d*.83,-.33,.895),p(d*.557,-.33,h))
        line(g,roof,.082,p(d*.82,1.278,.899),p(d*.553,.976,h))
      }
      line(g,'#86bed5',.069,p(-.5,1.246,.963),p(.079,1.246,.963))
      line(g,ink,.153,p(-.387,2.322,.718),p(.387,2.322,.718))
      line(g,steel,.055,p(-.34,2.336,.724),p(.34,2.336,.724))
      badge(g,p,1.721,.902)
      if(!fast)line(g,navy,.112,p(-.28,-.71,h+.01),p(.28,-.71,h+.01))
    }
    if(fast)line(g,steel,.179,p(-.987,-2,1.106),p(.987,-2,1.106))
    lights(g,p,t,fast?.53:.739,.098,h+.11)
  }
  function block(g,p,t,dead,fine){
    lid(g,p,'#03091c82',2.68,-1,1,0)
    if(dead){
      for(let i=-2;i<=2;i++){
        const a=.69*sin(i*2)
        line(g,ink,.48,p(i-.31,a),p(i+.36,-a))
        line(g,ash,.276,p(i-.31,a,.13),p(i+.36,-a,.08))
      }
      return
    }
    for(let i=-1;i<=1;i++){
      line(g,ink,.47,p(i*2,-.803,.194),p(i*2,.803,.194))
      line(g,steel,.266,p(i*2,-.762,.246),p(i*2,.762,.246))
    }
    hull(g,p,navy,ink,2.59,-.571,.571,.19,1.041,.115)
    for(let i=-4;i<=4;i++){
      const x=i*.551,sign=i>0?1:-1
      line(g,gold,.247,p(x-.195*sign,-.342,1.055),p(x+.188*sign,.342,1.055))
    }
    if(fine)for(const d of [-1,1]){
      const a=p(-2.56,d*.571,.192),b=p(2.56,d*.571,.192),c=p(-2.46,d*.456,1.041)
      if(d*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<=0)continue
      fill(g,'#c23326',a,b,p(2.46,d*.456,1.041),c)
      for(let i=-4;i<=4;i++){
        const x=i*.551,sign=i>0?1:-1
        line(g,white,.196,p(x+.152*sign,.544*d,.327),p(x-.177*sign,.47*d,.931))
      }
    }
    for(const d of [-1,1]){
      const a=p(d*2.33,0,1.384)
      line(g,steel,.113,p(d*2.33,0,.99),a)
      dot(g,ink,a,.229);dot(g,'#ff6e17',a,.174)
      if(sin(t*10)*d>0){dot(g,'#ff9d386e',a,.43);dot(g,white,a,.118)}
    }
    lights(g,p,t,.465,0,1.215)
  }
  function tank(g,p,u,t,dead,fine,aim){
    const armor=dead?ash:'#536553',rim=dead?ink:'#879278'
    lid(g,p,'#05101e7d',1.51,-2.89,2.91,0)
    for(const d of [-1,1]){
      const x=d*1.14
      line(g,ink,.762,p(x,-2.419,.411),p(x,2.42,.411))
      line(g,'#414943',.636,p(x,-2.368,.768),p(x,2.367,.768))
      if(fine)for(let i=-7;i<=7;i++){
        const y=i*.345+((u.age||0)*(u.v||0))%.345
        line(g,ink,.112,p(x-.265,y,.883),p(x+.265,y,.883))
      }
    }
    hull(g,p,'#28372e',armor,1,-2.61,2.641,.27,1.21,.19)
    if(fine)for(let i=0;i<5;i++)line(g,ink,.113,p(-.629,-2.18+i*.2,1.229),p(.625,-2.18+i*.2,1.229))
    const x=sin(aim),y=cos(aim)
    const turret=(r,f,h)=>p(y*r+x*f,y*f-x*r,h)
    const barrel=v=>turret(0,v,dead?.86:1.78)
    function gun(){
      line(g,ink,.497,barrel(.874),barrel(3.63))
      line(g,rim,.33,barrel(.874),barrel(3.63))
      line(g,ink,.531,barrel(3.33),barrel(3.69))
      line(g,armor,.389,barrel(3.36),barrel(3.69))
      line(g,'#c0cbaf',.067,barrel(1.231),barrel(3.03))
    }
    const near=barrel(1)[1]>barrel(0)[1]
    if(!near||dead)gun()
    hull(g,turret,'#263a2e',rim,.907,-1.141,1.03,1.186,dead?1.38:1.943,.209)
    if(dead)return
    if(near)gun()
    dot(g,ink,turret(-.229,.189,1.955),.355,.287)
    dot(g,armor,turret(-.229,.189,1.965),.281,.232)
    line(g,ink,.044,turret(-.626,-.876,1.94),turret(-.623,-1.246,3.06))
    lights(g,turret,t,.629,-.658,2.011)
  }
  const altitude=t=>7.82+.31*sin(t*2.41)
  function helicopter(g,p,u,t,dead,fine,q,cam,target){
    const z=dead?.31:altitude(t)
    const body=(x,y,h=0)=>p(x,y,h+z)
    line(g,'#0208144d',1.86,p(0,-1.42),p(0,1.699))
    line(g,'#0208144d',.463,p(0,-1),p(0,-4.41))
    const lamp=body(0,1.35,-.285)
    if(!dead&&!hidden(cam,target.s)){
      const spot=ground(cam,point(target.s,target.t))
      if(spot&&spot.k<2*q.k){
        const x=(spot.x-q.x)/q.k,y=(spot.y-q.y)/q.k
        const r=spot.k/q.k*(2.19+.1*sin(t*4))
        if(Math.hypot(x-lamp[0],y-lamp[1])<32){
          const angle=Math.atan2(y-lamp[1],x-lamp[0])
          const dx=sin(angle)*r,dy=cos(angle)*r*cam.cr
          fill(g,'#fff3ac20',lamp,[x-dx,y+dy],[x+dx,y-dy])
          dot(g,'#ffffbe33',[x,y],r,r*cam.cr)
          dot(g,'#fffcd21e',[x,y],r*.73,r*cam.cr*.73)
        }
      }
    }
    for(const d of [-1,1]){
      const x=.879*d
      for(const y of [-.876,.989])line(g,steel,.126,body(.54*d,y),body(x,y,-.77))
      line(g,ink,.189,body(x,-1.491,-.769),body(x,1.419,-.769),body(x,1.813,-.481))
    }
    line(g,ink,.624,body(0,-1,.36),body(0,-4.68,.746))
    line(g,dead?ash:white,.401,body(0,-1,.396),body(0,-4.626,.772))
    line(g,navy,.328,body(-1.113,-3.769,.783),body(1.113,-3.769,.783))
    line(g,ink,.369,body(0,-4.448,.8),body(0,-4.781,1.583))
    const a=dead?.413:t*36
    line(g,steel,.119,body(.204,-4.58-.76*cos(a),1.17-.76*sin(a)),body(.204,-4.58+.76*cos(a),1.17+.76*sin(a)))
    line(g,ink,2.09,body(0,-1.139,.255),body(0,1.058,.255))
    line(g,dead?ash:white,1.823,body(0,-1.161,.262),body(0,1.051,.224))
    line(g,ink,1.822,body(0,.634,.433),body(0,1.037,.43))
    line(g,dead?ink:glass,1.616,body(0,.649,.465),body(0,1.116,.391))
    if(!dead){
      line(g,white,.131,body(0,.36,1.125),body(0,1.824,.56))
      for(const d of [-1,1]){
        line(g,navy,.391,body(d*.652,-1.317,.616),body(d*.749,.161,.711))
        line(g,steel,.162,body(d*.745,-1.651,.677),body(d*.749,-1.04,.711))
        line(g,'#a7e0eb',.092,body(d*.204,1.509,.779),body(d*.563,1.31,.838))
      }
      lights(g,body,t,.607,-1.213,1.022)
      dot(g,'#fff5a47d',lamp,.376);dot(g,white,lamp,.233)
    }
    const phase=dead?.215:t*20.163
    for(let i=0;i<4;i++){
      const r=phase+PI*.5*i,len=dead?1.72:3.716
      const blade=(d,turn=0)=>body(d*cos(r+turn),d*sin(r+turn),1.449)
      if(!dead&&fine)fill(g,'#acdafa30',blade(.273),blade(len),blade(len,-.285))
      line(g,ink,.18,blade(0),blade(len))
      line(g,steel,.102,blade(.296),blade(len*.838))
      if(!dead)line(g,gold,.147,blade(len*.902),blade(len))
    }
    dot(g,ink,body(0,0,1.508),.27)
    dot(g,steel,body(0,0,1.549),.166)
  }
  function smoke(g,p,t,wreck){
    const age=max(0,wreck),n=wreck>=0?7:3
    for(let i=n-1;i>=0;i--){
      const u=(i/n+t*.677)%1
      const x=sin(7*i+u)*(.15+u*.477)
      const r=(.104+.41*u)*(1-u*u)
      dot(g,'#17233485',p(x,.804-.61*u,.98+u*2.76),r)
      if(wreck>=0&&age<2.35&&i<4){
        const tip=p(.62*cos(i*4),.895,.61+.249*sin(27*t+i))
        dot(g,'#ff6928bf',tip,.427,.573)
        dot(g,'#ffe85ed1',tip,.236,.394)
      }
    }
    if(wreck>=0&&age<.62)for(let j=0;j<11;j++){
      const a=j*2.4,r=1.08+age*(3+j%3)
      line(g,j%2?gold:white,.066,p(cos(a)*r,sin(a)*r,.687+age),
        p(cos(a)*(r+.31),sin(a)*(r+.31),.77+age))
    }
  }
  function vehicle(g,u,t,cam,target){
    const air=u.role==='heli',dead=u.wreck>=0
    if(hidden(cam,u.s))return
    const pt=point(u.s,u.t),q=ground(cam,pt)
    if(!q||q.k<1.35)return
    const {x,y,k}=q,reach=(air?11:5)*k
    if(x< -reach||x>W+reach||y< -reach||y>H+(air?2:1)*reach)return
    const yaw=u.yaw||0,p=projector(cam,q,pt.a+PI/2+yaw+cam.rot)
    const fine=k*min(D,1)>12
    g.save();g.setTransform(D*k,0,0,D*k,D*x,D*y);g.lineCap=g.lineJoin='round'
    if(air)helicopter(g,p,u,t,dead,fine,q,cam,target)
    else if(u.role==='block')block(g,p,t,dead,fine)
    else if(u.role==='tank'){
      const goal=u.shot?{s:u.shot.endS,t:u.shot.endT}:target
      const aim=dead?.71:Math.atan2(goal.t-u.t,roadGap(goal,u))-yaw
      tank(g,p,u,t,dead,fine,aim)
    }else car(g,p,u,t,dead,fine)
    if(dead||u.hp<.39)smoke(g,p,t,u.wreck)
    g.restore()
  }
  function vehicles(g,cars,me,t,cam){
    if(!me.kind)return
    for(const c of cars)if(c.law?.units){
      const target=c.walk?.kart?c.kart||c:c.walk||c
      for(const u of c.law.units)vehicle(g,u,t,cam,target)
    }
  }
  function officer(g,u,t,cam){
    const w=u.officer
    if(hidden(cam,w.s))return
    const agent={id:5,number:'PD',color:'#18528c',accent:gold,combat:{shot:u.shot}}
    DriverArt.draw(g,agent,t,cam,w)
    if(w.hit)return
    const pt=point(w.s,w.t),q=ground(cam,pt)
    if(!q||q.k<5||q.x<0||q.y<0||q.x>W||q.y>H+3*q.k)return
    const p=projector(cam,q,pt.a+PI/2+(w.yaw||0)+cam.rot)
    const run=min(1,(w.speed||0)/5),phase=w.stride||0
    const z=1.702+(.04*cos(2*phase)-.065)*run+(w.z||0)
    const y=.107+run*.14
    g.save();g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
    g.lineCap='round'
    line(g,ink,.167,p(-.137,y+.234,z+.088),p(.137,y+.234,z+.088))
    dot(g,navy,p(0,y,z+.126),.217,.195)
    dot(g,gold,p(0,y+.113,z+.19),.067,.077)
    g.restore()
  }
  // Airborne tracers originate at the nose. The tank fires from the end
  // of the raised barrel. Misses use the same endpoint as the simulation.
  function mountedShot(g,u,t,cam){
    const r=u.shot
    if(r.age>=.15||hidden(cam,r.s))return
    const a=point(u.s,u.t),q=ground(cam,a),b=ground(cam,point(r.endS,r.endT))
    if(!q||!b)return
    const tank=u.role==='tank',f=r.age/.15
    const yaw=tank?Math.atan2(r.endT-u.t,roadGap({s:r.endS},u)):u.yaw||0
    const p=projector(cam,q,a.a+PI/2+yaw+cam.rot)
    const [x,y]=tank?p(0,3.69,1.78):p(0,1.35,altitude(t)-.285)
    const muzzle=[q.x+x*q.k,q.y+y*q.k],end=[b.x,b.y-.91*b.k*cam.sr]
    const color=tank?'#ff7634':gold,w=min(5,max(1.45,q.k*(tank?.11:.058)))
    g.save();g.setTransform(D,0,0,D,0,0);g.lineCap='round'
    g.globalAlpha=1-f
    line(g,color,2.4*w,muzzle,end);line(g,white,w,muzzle,end)
    dot(g,color,muzzle,3.38*w);dot(g,white,muzzle,1.99*w)
    const d=min(42,max(8,b.k*(tank?1.03:.48)))*(.5+f)
    if(tank)dot(g,'#ff5937b2',end,d*.74)
    if(r.hit||tank)for(let i=0;i<8;i++){
      const x=d*sin(i*2.4),y=d*cos(i*2.4)
      line(g,i%2?gold:white,w,[end[0]+.31*x,end[1]+.31*y],[end[0]+x,end[1]+y])
    }
    g.restore()
  }
  function actions(g,cars,me,t,cam){
    if(!me.kind)return
    for(const c of cars)if(c.law?.units)for(const u of c.law.units){
      if(u.officer)officer(g,u,t,cam)
      if(!u.shot)continue
      if(u.role==='tank'||u.role==='heli')mountedShot(g,u,t,cam)
      else if(typeof CombatArt!=='undefined')CombatArt.shot(g,u.shot,t,cam)
    }
  }
  return {vehicles,actions}
})()
