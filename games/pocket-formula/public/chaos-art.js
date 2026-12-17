'use strict'

// Both vehicles live in road coordinates. Project local (right, forward,
// height) joints at their own depth using the terrain's bank and tangent.
const ChaosArt=(()=>{
  const {sin,cos,PI,min,max}=Math
  const ink='#0a1427',black='#04101c',carbon='#24364c',steel='#607792',silver='#c4d6e3'
  const white='#f2fcff',gold='#ffbf5a',hot='#ff593b',aqua='#50eefb'
  const clamp=n=>max(0,min(1,n))
  function projector({cam,center,rotation}){
    const {x,y,k,row}=center,{cr,sr,f,bank=0,hill}=cam
    const co=cos(rotation),si=sin(rotation)
    const slope=hill?(hill.projectRow(row+.02)-hill.projectRow(row-.02))/.04:1
    return (right,forward,h)=>{
      const dx=right*co+forward*si,dy=(right*si-forward*co+bank*dx)*slope
      const depth=(dy*sr+h*cr)/f
      const scale=k/max(.35,1-depth*k)
      return {x:x+(dx+depth*(x-cam.x))*scale,y:y+(dy*cr-h*sr+depth*(y-cam.y))*scale,k:scale}
    }
  }
  function chariot(g,c,t,p,hero,detailScale,vacant,broken){
    const id=(c.teamIndex??c.id??0)%8
    const team={
      id,color:c.color||CircusRace.teams[id].color,walk:vacant,
      hp:broken?0:100*(1-clamp(c.d?.body||0)),damagedCart:broken,
      horses:c.rig?.horses,wheels:c.rig?.wheels,
      speed:(vacant||broken)&&!c.rig?.runaway?0:min(20,c.v||0),vx:max(-9,min(9,c.u||0)),
      s:c.s||0,bash:c.bash||0,
      distant:!hero&&detailScale<17,simpleHorses:detailScale<40
    }
    // The Circus renderer uses the axle as its origin. Move its rear
    // wheel and leading muzzles to the two ends of the centred race hull.
    const teamPoint=(x,z,h)=>p(x,(z-2.2)*1.12,h)
    CircusTeams.draw(g,team,teamPoint,t,hero,false)
  }

  function line(g,color,w,...points){
    g.beginPath();g.moveTo(points[0].x,points[0].y)
    for(let i=1;i<points.length;i++)g.lineTo(points[i].x,points[i].y)
    g.lineWidth=max(.48,w);g.strokeStyle=color;g.stroke()
  }
  function panel(g,color,points){
    g.beginPath();g.moveTo(points[0].x,points[0].y)
    for(let i=1;i<points.length;i++)g.lineTo(points[i].x,points[i].y)
    g.closePath();g.fillStyle=color;g.fill()
  }
  function oval(g,color,o,x,y=x){
    g.beginPath();g.ellipse(o.x,o.y,o.k*x,o.k*y,0,0,2*PI)
    g.fillStyle=color;g.fill()
  }
  const visible=(a,b,d)=>(b.x-a.x)*(d.y-a.y)>(b.y-a.y)*(d.x-a.x)
  // A loft of decagonal rings builds each floating engine. The profile
  // narrows at the rear and opens again around the exhaust.
  const rim=Array.from({length:10},(_,i)=>[cos(i*PI/5),sin(i*PI/5)])
  function ring(put,z,r,h){
    return rim.map(([x,y])=>put(x*r,z,y*h))
  }
  function skin(g,a,b,color){
    for(let i=0;i<10;i++){
      const j=(i+1)%10
      if(!visible(a[i],a[j],b[i]))continue
      const paint=typeof color==='string'?color:color[i]
      panel(g,paint,[a[i],a[j],b[j],b[i]])
    }
  }
  function exhaust(g,p,t,power,boost){
    const len=(.22+power*.77+(boost?1.4:0))*(1+.11*sin(48*t)+.052*sin(91*t))
    for(const [color,width,size] of [[boost?'#ff73818c':'#438bff7a',.36,1.17],
      [boost?'#ffbc57':aqua,.21,.87],[white,.119,.62]]){
      const tip=p(.049*sin(t*32),-.85-len*size,.04*cos(27*t))
      panel(g,color,[p(-width,-.85,0),p(0,-.84,width),p(width,-.85,0),tip])
      panel(g,color,[p(0,-.84,-width),tip,p(0,-.84,width)])
    }
  }
  function nacelle(g,p,t,k,side,bodyColor,beam,power,boost,online,broken,detail){
    const front=p(0,2.9,0).k>p(0,-.87,0).k
    const stripe=[carbon,bodyColor,bodyColor,bodyColor,steel,carbon,carbon,black,ink,carbon]
    const metal=[carbon,steel,silver,steel,carbon,ink,black,black,black,ink]
    if(online&&front)exhaust(g,p,t,power,boost)
    const nozzle=ring(p,-.86,.368,.363),collar=ring(p,-.59,.422,.41)
    const band=ring(p,-.37,.422,.41),waist=ring(p,.33,.36,.352)
    const body=ring(p,1.33,.483,.455),nose=ring(p,2.46,.429,.409)
    const lip=ring(p,2.76,.426,.412),tip=ring(p,2.96,.301,.296)
    skin(g,nozzle,collar,metal);skin(g,collar,band,broken?ink:bodyColor)
    skin(g,band,waist,carbon);skin(g,waist,body,metal)
    skin(g,body,nose,stripe);skin(g,nose,lip,metal);skin(g,lip,tip,stripe)
    // A contrasting dorsal spine makes both machines readable overhead.
    line(g,white,.072*k,p(0,1.28,.45),p(0,2.43,.406))
    line(g,ink,.12*k,p(0,.36,.36),p(0,1.09,.437))
    line(g,beam,.048*k,p(0,.43,.37),p(0,1.012,.437))
    if(detail){
      for(let j=0;j<4;j++){
        const z=1.45+.225*j,h=.421-.008*j
        line(g,ink,.057*k,p(.113*side,z,h),p(.32*side,z-.12,h-.122))
        line(g,silver,.021*k,p(.117*side,z+.05,h),p(.316*side,z-.067,h-.122))
      }
      for(const z of [-.213,.013,.235]){
        line(g,ink,.069*k,p(-.254,z,.306),p(0,z,.39),p(.254,z,.306))
        line(g,steel,.024*k,p(-.254,z,.306),p(0,z,.39),p(.254,z,.306))
      }
    }
    // Swept outer fins cast a dark edge against bright road markings.
    const a=p(.36*side,.79,.048),b=p(.36*side,1.42,.11)
    const end=p(.5*side,.36,.42),edge=p(.492*side,.777,.407)
    panel(g,ink,[a,b,edge,end])
    line(g,broken?steel:bodyColor,.084*k,end,edge,b)
    line(g,silver,.027*k,end,edge)
    if(broken){
      line(g,ink,.079*k,p(-.22,2.05,.345),p(.13,1.75,.42),p(.03,1.61,.442),p(.34,1.43,.268))
      line(g,hot,.039*k,p(-.21,2.05,.355),p(.127,1.75,.43),p(.036,1.61,.46))
    }
    if(front){
      panel(g,ink,tip)
      panel(g,steel,ring(p,2.968,.23,.226))
      panel(g,black,ring(p,2.971,.181,.176))
      oval(g,beam,p(0,2.976,0),.083,.063)
    }else{
      panel(g,ink,nozzle)
      panel(g,beam,ring(p,-.88,.273,.269))
      panel(g,black,ring(p,-.902,.203,.202))
      if(online){
        exhaust(g,p,t,power,boost)
        oval(g,white,p(0,-.911,0),.142,.119)
      }
    }
  }

  function pilot(g,p,k,t,c,color,beam){
    const sway=.093*(c.drift||0)+.013*sin(4*t),lean=c.boosting?.13:0
    const head=p(sway,-1.725+lean,.82)
    const neck=p(sway,-1.79+lean,.529),lap=p(0,-1.69,.28)
    line(g,ink,.53*k,lap,neck)
    line(g,color,.4*k,lap,neck)
    for(const d of [-1,1]){
      const shoulder=p(sway+.272*d,-1.76+lean,.528)
      const elbow=p(sway+.304*d,-1.59+lean,.321),hand=p(.197*d,-1.171,.47)
      line(g,ink,.172*k,neck,shoulder,elbow,hand)
      line(g,color,.112*k,neck,shoulder,elbow)
      line(g,silver,.085*k,elbow,hand)
      oval(g,ink,hand,.088)
      oval(g,white,hand,.063)
    }
    oval(g,black,head,.267,.27)
    oval(g,white,head,.223,.229)
    oval(g,c.accent||color,p(sway,-1.708+lean,.88),.197,.172)
    const visor=p(sway,-1.506+lean,.799)
    if(visor.k>=head.k||head.y-visor.y>.115*k){
      line(g,ink,.119*k,p(sway-.194,-1.62+lean,.821),visor,p(sway+.194,-1.62+lean,.821))
      line(g,beam,.039*k,p(sway-.169,-1.62+lean,.832),p(sway,-1.51+lean,.813),p(sway+.173,-1.62+lean,.832))
    }
    line(g,white,.052*k,p(sway,-1.87+lean,.903),p(sway,-1.711+lean,1.011),p(sway,-1.621+lean,.972))
  }
  function cockpit(g,p,k,t,c,color,beam,vacant,broken,detail,power){
    // A single open cockpit hangs between the two pull links.
    const tail=ring(p,-2.96,.248,.18),seat=ring(p,-2.19,.59,.369)
    const dash=ring(p,-1.16,.61,.348),prow=ring(p,-.315,.268,.211)
    const trim=[carbon,color,color,color,steel,ink,ink,black,black,carbon]
    skin(g,tail,seat,trim);skin(g,seat,dash,carbon);skin(g,dash,prow,trim)
    if(p(0,-2.96,0).k>p(0,-.315,0).k)panel(g,ink,tail)
    else panel(g,carbon,prow)
    const rim=(x,z)=>p(x,z,.316)
    panel(g,black,[rim(-.39,-2.2),rim(-.42,-1.35),rim(-.29,-1.04),
      rim(.29,-1.04),rim(.42,-1.35),rim(.39,-2.2)])
    line(g,ink,.275*k,p(-.242,-2.084,.327),p(.242,-2.084,.327))
    line(g,steel,.139*k,p(-.171,-2.088,.374),p(.171,-2.088,.374))
    for(const d of [-1,1]){
      const a=p(.217*d,-2.81,.145),b=p(.471*d,-2.17,.29)
      const u=p(.532*d,-1.434,.285),v=p(.31*d,-.677,.245)
      line(g,ink,.165*k,a,b,u,v)
      line(g,color,.115*k,a,b,u,v)
      line(g,silver,.032*k,b,u,v)
      if(detail)line(g,white,.054*k,p(.224*d,-.615,.217),p(.132*d,-.976,.32))
    }
    const front=prow[0].k>tail[0].k
    if(!vacant&&front)pilot(g,p,k,t,c,color,beam)
    line(g,ink,.159*k,p(-.281,-1.084,.375),p(.281,-1.084,.375))
    if(detail)for(let i=-2;i<=2;i++){
      line(g,power*5>i+2?beam:steel,.066*k,p(i*.099-.031,-1.085,.393),p(i*.099+.031,-1.085,.393))
    }
    // Low, translucent windscreen and the two aft position lamps.
    panel(g,'#6ccde574',[p(-.365,-1.187,.426),p(-.26,-.864,.622),p(.26,-.864,.622),p(.365,-1.187,.426)])
    line(g,'#d3f7ff',.038*k,p(-.365,-1.187,.426),p(-.26,-.864,.622),p(.26,-.864,.622),p(.365,-1.187,.426))
    if(!vacant&&!front)pilot(g,p,k,t,c,color,beam)
    const lamps=broken?ink:c.pedal<0?'#ff2434':'#ff8b4c'
    for(const d of [-1,1])line(g,lamps,.068*k,p(.105*d,-2.867,.127),p(.286*d,-2.708,.16))
    if(broken)line(g,ink,.057*k,p(-.21,-2.69,.24),p(.12,-2.51,.303),p(-.01,-2.33,.331))
  }

  function link(g,p,t,k,beam,boost,detail){
    const arc=[]
    for(let i=0;i<=8;i++){
      const q=i/8,wave=sin(q*PI),jitter=sin(36*t+i*3.75)*wave
      arc.push(p((q-.5)*1.71,1.105+.142*jitter,.04+wave*.14+.114*jitter))
    }
    line(g,boost?'#ff922c70':'#3894ff70',.254*k,...arc)
    line(g,beam,.103*k,...arc)
    line(g,white,.034*k,...arc)
    if(detail){
      const q=arc[1+Math.floor(Math.abs(t)*20)%7]
      oval(g,white,q,.074)
    }
  }
  function vent(g,p,t,k,wear,detail){
    // Heat, an uneven exhaust and a shower of sparks all originate at the
    // damaged turbine. Reconstruct them from time, with no particle pool.
    const phase=t*5.7,start=p(0,.14,.397)
    const flame=wear>.59
    if(flame){
      const flare=.58+.325*sin(5*phase)+.114*cos(12*phase)
      const tail=p(.086*sin(phase),-.69-flare,.68+flare*.41)
      line(g,'#ff4f248f',.463*k,start,tail)
      line(g,'#ff8b26',.239*k,start,tail)
      line(g,'#fff5ad',.131*k,start,p(.027,-.23-flare*.47,.521+flare*.31))
    }
    if(detail)for(let i=0;i<5;i++){
      const u=(t*1.74+i*.2)%1
      const smoke=p(.163*sin(i+phase),-.11-u*1.43,.62+u*1.36)
      oval(g,flame?'#251c2463':'#68737e68',smoke,(.13+.24*u)*wear)
    }
    for(let i=0;i<(detail?7:3);i++){
      const u=(phase*.481+i*.372)%1
      const particle=v=>p(sin(i*8.7)*v*.664,.11-v*(1.318+.34*i),.41+.684*v*(1-v)*3.62)
      line(g,i%2?gold:hot,k*.055*wear,particle(u),particle(u+.103))
    }
  }
  function pod(g,c,t,p,k,vacant,broken,hero,detailScale){
    const mask=c.rig?.engines??3,health=c.rig?.integrity
    const online=mask!==0&&!vacant&&!c.engineOff&&!c.d?.out
    const boost=online&&c.boosting,power=online?clamp(c.energy??1):0
    const color=broken?'#5f5c62':c.color||'#f54a64'
    const beam=!online?steel:boost?gold:power<.14?hot:aqua
    const drift=online?(c.drift||0):0
    const detail=hero||detailScale>=46
    const speed=clamp((c.v||0)/88),phase=t*4.9+(c.id||0)*1.57
    const lift=online?.81+.065*sin(phase)+speed*.089:broken?.265:.413
    const tilt=(broken?-.104:-.134*drift)+(mask===1?-.193:mask===2?.193:0)
    const body=(x,y,z)=>p(x,y,lift+z+tilt*x)
    const tiny=!hero&&detailScale<27
    // Hover shadows remain planted while the nacelles bank and bob.
    line(g,'#03101b58',1.19*k,p(.085,-2.48,0),p(.085,-1.04,0))
    for(const d of [-1,1]){
      if(!(mask&(d<0?1:2))){
        const socket=body(d*.504,-1.053,.145)
        line(g,ink,.159*k,body(.354*d,-1.227,0),socket)
        line(g,hot,.059*k,socket,body(.59*d,-1.16,.231))
        continue
      }
      const x=1.15*d
      line(g,'#030b1a52',1.035*k,p(x+.096,-.424,0),p(x+.096,2.522,0))
      if(online&&!tiny)line(g,boost?'#ff95445c':'#7ecefd44',.462*k,p(x,-.69,0),p(x,1.416,0))
      const start=body(.37*d,-1.196,0),end=body(x,.14,.12)
      line(g,ink,.147*k,start,end)
      line(g,beam,.061*k,start,end)
      if(detail)line(g,silver,.043*k,body(.39*d,-1.326,.15),body(x,.08,.237))
    }
    if(tiny){
      for(const d of [-1,1]){
        const i=d<0?0:1
        if(!(mask&(1<<i)))continue
        const wear=1-clamp(health?.[i]??1)
        const a=body(d*1.15,-.49,0),b=body(d*1.15,2.622,0)
        if(online)line(g,wear>.37?hot:beam,.42*k,a,body(d*1.15,boost?-2.74:-1.54,0))
        line(g,ink,.92*k,a,b);line(g,color,.65*k,a,b)
        if(detailScale>5){
          line(g,carbon,.805*k,a,body(d*1.15,.326,.051))
          line(g,steel,.75*k,body(d*1.15,2.39,.061),b)
          line(g,color,.62*k,body(d*1.15,.73,.194),body(d*1.15,2.079,.32))
          oval(g,ink,a,.395,.314)
          if(online)oval(g,beam,a,.237,.215)
          if(detailScale>12){
            line(g,carbon,.16*k,body(d*1.49,.95,.205),body(d*1.66,.42,.361))
            line(g,steel,.17*k,body(d*1.15,.362,.163),body(d*1.15,1.28,.31))
            if(online)oval(g,white,a,.122)
          }
        }
        line(g,white,.116*k,body(d*1.15,.863,.29),b)
        if(wear>.17)vent(g,(x,y,h)=>body(d*1.15+x,y,h),t+d+1,k,wear,false)
      }
      if(online&&mask===3)line(g,beam,.15*k,body(-.87,1.16,.174),body(-.26,1.24,.31),body(.29,1.04,.02),body(.87,1.16,.174))
      line(g,ink,1.11*k,body(0,-2.34,0),body(0,-.89,0))
      line(g,color,.757*k,body(0,-2.34,.229),body(0,-.89,.229))
      const helm=body(0,-1.73,.751)
      oval(g,ink,helm,.385)
      if(!vacant)oval(g,white,helm,.244)
      return
    }
    if(online&&mask===3)link(g,body,t,k,beam,boost,detail)
    const engine=d=>{
      const i=d<0?0:1
      if(!(mask&(1<<i)))return
      const wear=1-clamp(health?.[i]??1)
      const wobble=online?.044*sin(phase*1.6+d)+wear*.055*sin(t*33+d):0
      // The damaged side droops and toes out, even at a standstill.
      const splay=broken?.131*d:.1*drift+.113*wear*d
      const put=(x,y,h)=>body(d*1.15+x+splay*(y-.73),y+.095*d*drift,h+.069+wobble-wear*.079*y)
      nacelle(g,put,t+d,k,d,color,wear>.37?hot:beam,(.59*speed+.41*power)*(1-wear),boost,online,broken||wear>.236,detail)
      if(wear>.17)vent(g,put,t+d+1,k,wear,detail)
    }
    const cabin=()=>cockpit(g,body,k,t,c,color,beam,vacant,broken,detail,power)
    const left=p(-1.15,1,0).k,right=p(1.15,1,0).k
    const near=right>left?1:-1,foot=p(0,-1.6,0).k
    if(foot<min(left,right))cabin()
    engine(-near)
    if(foot>=min(left,right)&&foot<max(left,right))cabin()
    engine(near)
    if(foot>=max(left,right))cabin()
  }
  function paint(g,c,t,view,hero,detailScale){
    const p=projector(view),k=view.center.k
    const vacant=!!(c.walk||c.rescue?.body||c.rescue?.safe||c.rescue?.absent)
    const d=c.d,broken=!!(d?.broken||d?.out&&d.out!=='Driver hit'&&d.out!=='Disconnected')
    g.lineCap=g.lineJoin='round'
    if(c.kind==='bike')BikeArt.paint(g,c,t,p,k,vacant,broken,hero,detailScale)
    else if(c.kind==='chariot')chariot(g,c,t,p,hero,detailScale,vacant,broken)
    else{
      pod(g,c,t,p,k,vacant,broken,hero,detailScale)
      if(c.d?.fire)vent(g,(x,y,h)=>p(x,y-1.41,h+.492),t,k,1,hero||detailScale>20)
    }
  }
  function draw(g,c,t,view){
    const {x,y,k}=view.center
    if(k<1.25||x< -6*k||x>W+6*k||y< -6*k||y>H+7*k)return
    g.save()
    g.setTransform(D,0,0,D,0,0)
    // The canvas may use a lower backing resolution on a large display.
    // Reserve the finest detail for the followed rig and close-up views.
    const detailScale=k*min(1,D)
    const hero=detailScale>80||typeof me!=='undefined'&&c===me&&k>8
    paint(g,c,t,view,hero,detailScale)
    g.restore()
  }
  function preview(g,c,t,k){
    g.save()
    paint(g,c,t,{cam:{x:0,y:0,cr:.8,sr:.6,f:36*k},center:{x:0,y:.46*k,k},rotation:c.kind==='bike'?.69:.105},true,k)
    g.restore()
  }
  // Debris and escaped horses have their own physical track positions. Never
  // cull them using the old chassis, which can be several turns behind.
  function loose(g,cars,me,t,cam){
    for(const c of cars){
      const r=c.rig
      if(!r)continue
      if(r.loose)for(const h of r.loose)piece(g,c,h,t,cam,true)
      if(r.debris)for(const d of r.debris)piece(g,c,d,t,cam,false)
    }
  }
  function piece(g,c,d,t,cam,horse){
    if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,d.s))return
    const pt=point(d.s,d.t),q=ground(cam,pt)
    if(!q||q.k<1.24)return
    const {k,x,y}=q,z=d.z||0
    if(x< -4*k||x>W+4*k||y< -4*k||y>H+(4+z)*k)return
    const p=projector({center:q,cam,rotation:pt.a+PI/2+(d.yaw||0)+cam.rot})
    g.save();g.setTransform(D,0,0,D,0,0);g.lineCap=g.lineJoin='round'
    g.globalAlpha=clamp(((horse?7:6)-d.age)*2)
    if(horse){
      const id=(c.teamIndex??c.id??0)%8
      CircusTeams.stray(g,{id,color:c.color||CircusRace.teams[id].color,s:d.s,speed:d.v},p,t,d.index)
    }else if(d.type==='wheel')CircusTeams.detached(g,p,d.age,d.side,z)
    else{
      const twist=d.side*min(1.682,d.age)*8.86,co=cos(twist),si=sin(twist)
      const put=(x,y,h)=>p(x*co-h*si,y-1.05,.465+z+x*si+h*co)
      line(g,'#03101b58',.911*k,p(0,-1.46,0),p(0,1.59,0))
      if(k>12)nacelle(g,put,t,k,d.side,c.color,hot,0,false,false,true,false)
      else{
        line(g,ink,.891*k,put(0,-.43,0),put(0,2.514,0))
        line(g,c.color,.61*k,put(0,-.43,0),put(0,2.514,0))
      }
      if(d.age<2.1)vent(g,put,t,k,1-d.age*.36,k>19)
    }
    g.restore()
  }
  return {draw,preview,loose}
})()
