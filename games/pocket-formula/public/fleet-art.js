'use strict'

// The road is z=0. Extrude the roof, lamps, crane and rider along the
// same projected vertical as the race cars, including in a side camera.
const FleetArt=(()=>{
  const {cos,sin,abs,min,max,PI}=Math
  const ink='#09111b',rim='#95abbd',steel='#425266',glass='#21374d',white='#f4fafc'
  const gold='#ffb625',med='#19baae',red='#f53a36',blue='#277dff',lime='#d9ff31'
  function line(g,color,width,...points){
    g.beginPath();g.lineWidth=width;g.strokeStyle=color
    g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.stroke()
  }
  function face(g,color,...points){
    g.beginPath();g.fillStyle=color
    g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.closePath();g.fill()
  }
  function dot(g,color,r,p){
    g.beginPath();g.fillStyle=color;g.arc(...p,r,0,2*PI);g.fill()
  }
  function shell(g,p,paint,side,w,a,b,h,z,bevel=.09){
    const l=w-bevel
    for(const d of [-1,1]){
      face(g,side,p(d*w,a,h),p(d*w,b,h),p(d*l,b-bevel,z),p(d*l,a+bevel,z))
      const edge=d>0?b:a
      face(g,side,p(-w,edge,h),p(w,edge,h),p(l,edge-d*bevel,z),p(-l,edge-d*bevel,z))
    }
    face(g,paint,p(-l,a+bevel,z),p(l,a+bevel,z),p(l,b-bevel,z),p(-l,b-bevel,z))
  }
  function decal(g,p,label,v,h,color){
    g.save()
    g.translate(...p(0,v,h))
    g.scale(.01,.01)
    g.textAlign='center';g.textBaseline='middle'
    g.font='900 italic 36px sans-serif'
    g.fillStyle=color;g.fillText(label,0,0)
    g.restore()
  }
  function beacon(g,p,u,t,y,h,amber){
    line(g,ink,.29,p(-.7,y,h),p(.7,y,h))
    for(const d of [-1,1]){
      const color=amber?gold:d>0?red:blue
      const lamp=p(.47*d,y,h+.08)
      line(g,color,.19,p(.25*d,y,h+.07),p(.65*d,y,h+.07))
      if((u.beacon||u.link!=null)&&sin(t*17)*d>0){
        dot(g,color+'52',.68,lamp)
        dot(g,color+'96',.36,lamp)
        line(g,white,.11,p(.32*d,y,h+.08),p(.58*d,y,h+.08))
      }
    }
  }
  function bike(g,p,u,fine){
    const paint=u.color||med,hi=u.accent||white,spin=u.crank||0
    const lean=clamp(u.v*.11,0,1)*u.steer*.32
    const seat=p(lean*.45,.2,.92),axle=p(0,.57,.35),fork=p(lean*.42,-.45,.85),hub=p(0,-.57,.35)
    const crank=p(0,.05,.28)
    line(g,'#030c1a68',.28,p(0,.8,0),p(0,-.8,0))
    for(const end of [-1,1]){
      const wheel=[],steer=end===1?0:-.5*u.steer
      for(let i=0;i<=16;i++){
        const a=i*PI/8,z=.35+.34*sin(a),v=.34*cos(a)
        wheel.push(p(v*sin(steer)+lean*z*.34,.57*end+v*cos(steer),z))
      }
      line(g,ink,.098,...wheel)
      if(fine){
        line(g,rim,.027,...wheel)
        for(let i=0;i<8;i+=2)line(g,steel,.019,wheel[i],wheel[i+8])
      }
    }
    line(g,ink,.118,axle,seat,crank,axle)
    line(g,paint,.063,axle,seat,crank,axle)
    line(g,ink,.125,seat,fork,crank)
    line(g,hi,.072,seat,fork,crank)
    line(g,paint,.09,hub,fork)
    line(g,ink,.115,p(lean*.45,.08,.93),p(lean*.45,.27,.93))
    const bar=d=>p(d*.36+lean*.5,-.48+d*u.steer*.12,.89)
    line(g,ink,.071,bar(-1),bar(1))
    dot(g,rim,.094,crank)
    if(!u.occupied)return
    for(const d of [-1,1]){
      const foot=p(.15*d,.05+d*sin(spin)*.18,.29+d*cos(spin)*.18)
      const knee=p(.163*d+lean*.24,-.18+.083*d*sin(spin),.6+.12*d*cos(spin))
      const shoulder=p(.2*d+lean,-.18,1.33)
      line(g,ink,.176,seat,knee,foot)
      line(g,paint,.123,seat,knee)
      line(g,white,.083,knee,foot)
      line(g,ink,.138,shoulder,bar(d))
      line(g,hi,.089,shoulder,bar(d))
      dot(g,ink,.08,bar(d))
    }
    const top=p(lean,-.18,1.34)
    line(g,ink,.47,seat,top)
    line(g,paint,.382,seat,top)
    line(g,u.beacon?lime:hi,.08,p(lean*.75-.16,0,1.19),p(lean*.75+.16,0,1.19))
    dot(g,ink,.223,p(lean,-.25,1.51))
    dot(g,u.helmetThrown?'#c08259':hi,.177,p(lean,-.25,1.54))
    line(g,glass,.106,p(lean-.105,-.35,1.55),p(lean+.105,-.35,1.55))
  }
  // Ground pass, before any traffic. A pool of light marks the pavement
  // underneath the cockpit, even when there's a vehicle between the skids.
  function shadow(g,k,time){
    const z=k.z||0,live=k.occupied&&!k.engineOff&&!k.d.out
    g.save()
    g.lineCap='round'
    if(live){
      const lamp=[0,-2.28-z*.25],r=1.13+z*.15
      dot(g,'#ffeda421',r,lamp)
      dot(g,'#fffad62b',r*.66,lamp)
      if(z<4.5){
        // Downwash expands over the landing zone and dies away at height.
        for(let i=0;i<8;i++){
          const a=i*2.39+time*.75,u=(time*1.6+i*.317)%1,r=1.1+u*3.3
          g.globalAlpha=.29*(1-z/4.5)*(1-u)
          line(g,'#e7f1ff',.09+.17*u,[r*cos(a),r*sin(a)],[(r+.77)*cos(a+.09),(r+.77)*sin(a+.09)])
        }
      }
    }
    g.globalAlpha=.52/(1+z*.105)
    line(g,ink,1.92,[0,-1.45],[0,.97])
    line(g,ink,.39,[0,1.65],[0,4.92])
    line(g,ink,.37,[-1.41,3.85],[1.41,3.85])
    g.restore()
  }
  // Local axes are right, aft, up. Use the same frame for the flying
  // surfaces, turbine nacelles, rotor hub and skids.
  function helicopter(g,k,time,view,{ax,ay,bx,by,zx,zy}){
    const dead=!!k.d.out,live=k.occupied&&!k.engineOff&&!dead
    const fine=!view||view.center.k>=10
    const paint=dead?steel:k.color||gold,trim=dead?ink:k.accent||white
    const phase=live?time*34+(k.id||0):.41
    const p=(x,y,z)=>[ax*x+bx*y+zx*z,ay*x+by*y+zy*z]
    g.lineJoin=g.lineCap='round'
    function skid(s){
      for(const y of [-1.21,.76]){
        line(g,ink,.145,p(.57*s,y,.87),p(s,y+.16,.07))
        if(fine)line(g,rim,.076,p(.57*s,y,.87),p(s,y+.16,.07))
      }
      line(g,ink,.158,p(s,1.52,.08),p(s,-1.74,.08),p(s,-2.11,.27))
      if(fine)line(g,steel,.072,p(s,1.42,.13),p(s,-1.72,.13))
    }
    function tail(){
      // Swept tailplane, fin and a three-blade anti-torque rotor.
      for(const s of [-1,1]){
        face(g,paint,p(0,3.39,1.49),p(s*1.43,3.78,1.49),p(s*1.43,4.08,1.49),p(0,3.95,1.49))
        const tip=p(s*1.42,3.91,1.51)
        line(g,trim,.13,p(s*1.42,3.8,1.5),p(s*1.42,4.06,1.5))
        if(live){
          dot(g,s<0?'#ff363c62':'#39ffab62',.22,tip)
          dot(g,s<0?'#ff4d48':'#53ffb9',.109,tip)
        }
      }
      face(g,paint,p(0,4.01,1.51),p(0,4.78,2.63),p(0,5.09,2.63),p(0,4.89,.84),p(0,4.61,.84))
      line(g,ink,.46,p(0,1.31,1.24),p(0,4.82,1.68))
      line(g,paint,.34,p(0,1.31,1.29),p(0,4.82,1.73))
      line(g,trim,.12,p(0,3.01,1.52),p(0,4.77,1.78))
      line(g,paint,.14,p(0,4.79,1.11),p(0,4.93,2.57))
      line(g,trim,.17,p(0,4.75,2.61),p(0,5.04,2.61))
      const hub=p(.27,4.74,1.72)
      for(let i=0;i<3;i++){
        const a=phase*4.4+i*2*PI/3
        const rotor=r=>p(.27,4.74+r*cos(a),1.72+r*sin(a))
        line(g,ink,.135,hub,rotor(.77))
        if(fine)line(g,gold,.106,rotor(.59),rotor(.77))
      }
      dot(g,steel,.144,hub)
      if(live&&sin(time*8)>.71){
        dot(g,'#ff282d63',.37,p(0,4.95,2.71))
        dot(g,'#ffdec5',.135,p(0,4.95,2.71))
      }
    }
    const near=bx*zy-by*zx>0?1:-1,aft=zx*ay-zy*ax>0
    skid(-near);skid(near)
    if(!aft)tail()
    // Loft the glazing and cabin between tapered cross-sections. Discard
    // back faces so the curved windscreen works in a rotating side view.
    const ring=(y,width,h,r)=>[
      p(-.52*width,y,h+r),p(.52*width,y,h+r),p(.93*width,y,h+.51*r),
      p(width,y,h-.23*r),p(.69*width,y,h-.78*r),p(0,y,h-r),
      p(-.69*width,y,h-.78*r),p(-width,y,h-.23*r),p(-.93*width,y,h+.51*r)]
    let a=ring(-2.54,.01,1.05,.01)
    function skin(b,window){
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length,u=a[i],v=a[j],w=b[i]
        if((v[0]-u[0])*(w[1]-u[1])<=(v[1]-u[1])*(w[0]-u[0]))continue
        const band=min(i,9-i),pane=window&&band<=2
        const color=pane?dead?ink:band===0?'#49758b':band===1?'#29516b':glass:band===4?ink:band===3?trim:paint
        face(g,color,u,v,b[j],w)
        if(fine){
          if(pane)line(g,ink,.056,u,v,b[j],w,u)
          else if(band===2)face(g,'#06132745',u,v,b[j],w)
        }
      }
      a=b
    }
    skin(ring(-2.04,.79,1.17,.54),true)
    skin(ring(-.95,1,1.23,.84),true)
    skin(ring(-.18,1.03,1.24,.85),true)
    skin(ring(.96,.94,1.25,.78),false)
    skin(ring(2.29,.24,1.35,.24),false)
    skin(ring(2.35,.01,1.35,.01),false)
    if(!aft||fine){
      line(g,ink,.082,p(0,-2.53,1.08),p(0,-2.04,1.72),p(0,-.94,2.07))
      if(!dead)for(const s of [-1,1])line(g,'#acdef2',.065,p(s*.27,-1.86,1.79),p(s*.43,-1.37,1.95))
    }
    if(live&&!aft)dot(g,'#fff7d4',.161,p(0,-2.42,.89))
    for(const s of [-near,near]){
      line(g,ink,.484,p(s*.49,-.15,1.94),p(s*.44,1.22,1.83))
      line(g,paint,.383,p(s*.49,-.15,1.98),p(s*.44,1.06,1.91))
      if(fine){
        line(g,trim,.078,p(s*.49,-.01,2.12),p(s*.45,.95,2.04))
        if(aft){
          dot(g,rim,.181,p(s*.44,1.32,1.81))
          dot(g,ink,.124,p(s*.44,1.36,1.81))
        }
      }
    }
    if(aft)tail()
    // Keep the rotor disc tangent to the mast through pitch and roll.
    line(g,ink,.23,p(0,0,1.94),p(0,0,2.57))
    for(let i=0;i<3;i++){
      const a=phase+i*2*PI/3,len=dead?1.62:4.27
      const blade=(r,lag=0)=>p(r*cos(a-lag),r*sin(a-lag),2.55)
      if(live&&fine){
        face(g,'#06253c27',blade(.3),blade(len),blade(len,.28),blade(len,.56),blade(.3,.56))
        face(g,'#c9eeff38',blade(.39),blade(len),blade(len,.17),blade(.39,.17))
      }
      line(g,ink,.189,blade(0),blade(len))
      line(g,steel,.107,blade(.3),blade(len*.92))
      if(!dead)line(g,gold,.162,blade(len-.31),blade(len))
    }
    dot(g,ink,.26,p(0,0,2.57))
    dot(g,trim,.153,p(0,0,2.61))
  }
  function draw(g,k,d,time,view,x,y,roll){
    const type=k.fleet,model=Fleet.models[type],w=model.hull.width,b=model.hull.length
    const truck=type==='towTruck',medic=type==='ambulance',fire=type==='fireEngine',pace=type==='safetyCar'
    const van=truck||medic||fire,dead=!!d.out,fine=!view||view.center.k>=10
    const body=dead?steel:truck?gold:fire?red:medic?white:pace?lime:'#17365f'
    const trim=truck||pace?ink:medic?med:fire?white:gold
    const shadow=dead?ink:truck?'#9a4218':fire?'#901e33':medic?'#9bafc6':pace?'#718321':ink
    const angle=roll?.angle||0,cs=cos(angle),sn=sin(angle)
    const mid=.5*model.height,lift=roll?max(roll.lift,abs(sn)*w+abs(cs)*mid-mid):0
    function p(u,v,z){
      const height=(z-mid)*cs-u*sn+mid+lift
      return [u*cs+(z-mid)*sn+x*height,v+y*height]
    }
    g.save()
    g.lineJoin=g.lineCap='round'
    if(type==='bicycle'){
      bike(g,p,k,fine)
      g.restore()
      return
    }
    g.fillStyle='#040d1d70'
    g.fillRect(.15-w,.11-b,2*w,2*b)
    const roof=van?1.94:1.29,deck=van?.99:.81
    const start=van?-b+.31:-1.39,end=van?-.32:1.26
    // Exposed tire shoulders, steer angle, wheel centres and brake lamps.
    function wheels(j){
      for(const e of [-1,1]){
        const v=e*b*.64,turn=e===1?0:k.steer*.35
        if(d.tires[(j>0?1:0)+(e===1?2:0)]===1)continue
        const edge=a=>p(j*(w-.063)+a*sin(turn),v+a*cos(turn),.34)
        line(g,ink,.324,edge(-.248),edge(.248))
        if(fine)line(g,rim,.143,edge(-.11),edge(.11))
      }
    }
    const near=x>0?-1:1
    wheels(-near)
    shell(g,p,body,shadow,w,-b,b,.18,deck)
    for(const j of [-1,1]){
      const edge=(v,h)=>p(j*(w-.035),v,h)
      line(g,trim,.093,edge(-b+.23,.63),edge(b-.23,.63))
      for(const e of [-1,1]){
        const lights=e>0?k.pedal<0?'#ff7959':red:white
        line(g,lights,.144,p(j*.48*w,e*(b-.08),deck-.08),p(j*.84*w,e*(b-.08),deck-.08))
      }
    }
    shell(g,p,pace?ink:body,glass,w-.08,start,end,deck,roof,van?.15:.249)
    for(const j of [-1,1]){
      line(g,body,.083,p(j*(w-.09),end-.4,deck),p(j*(w-.27),end-.4,roof))
      if(fine)line(g,'#8ad8ed',.052,p(j*.44,start+.05,deck+.03),p(j*.21,start+.16,roof-.15))
    }
    if(truck){
      shell(g,p,steel,ink,w-.1,-.34,b-.21,deck,1.1)
      for(const j of [-1,1]){
        line(g,gold,.128,p(j*.82,0,1.12),p(j*.82,b-.38,1.12))
        line(g,ink,.215,p(j*.49,.33,1.12),p(0,2.32,1.97))
        line(g,rim,.083,p(j*.49,.33,1.12),p(0,2.32,1.97))
      }
      line(g,gold,.188,p(0,.48,1.15),p(0,2.37,2))
      dot(g,ink,.153,p(0,2.37,2))
      if(k.end){
        const tip=p(k.end.x,k.end.y,.49)
        line(g,ink,.117,p(0,2.37,2),tip)
        line(g,gold,.052,p(0,2.37,2),tip)
      }
    }else if(van){
      const h=model.height
      shell(g,p,body,shadow,w-.02,-.38,b-.09,deck-.06,h)
      for(const j of [-1,1]){
        line(g,trim,.23,p(j*(w-.053),.02,1.36),p(j*(w-.053),b-.2,1.36))
        line(g,glass,.329,p(j*.26,b-.145,1.58),p(j*.72,b-.145,1.58))
      }
      if(medic){
        for(let i=0;i<3;i++){
          const dx=.56*cos(i*PI/3),dy=.56*sin(i*PI/3)
          line(g,blue,.191,p(-dx,1-dy,h+.01),p(dx,1+dy,h+.01))
        }
        line(g,white,.091,p(0,.67,h+.022),p(0,1.33,h+.022))
      }else{
        for(const j of [-1,1])line(g,ink,.092,p(.39*j,.76,h),p(.39*j,2.71,h))
        for(let i=0;i<7;i++)line(g,rim,.071,p(-.4,.83+.3*i,h+.03),p(.4,.83+.3*i,h+.03))
        dot(g,ink,.352,p(0,.23,h))
        const a=k.end?Math.atan2(k.end.x,.23-k.end.y):0
        const nozzle=p(.62*sin(a),.23-.62*cos(a),h+.32)
        line(g,white,.18,p(0,.23,h+.04),nozzle)
        if(k.end){
          const tip=p(k.end.x,k.end.y,.66)
          line(g,'#72cfff9e',.25,nozzle,tip)
          line(g,white,.082,nozzle,tip)
          dot(g,'#b6f4ff84',.73+.18*sin(time*35),tip)
        }
      }
    }else if(pace){
      for(const j of [-1,1])for(let i=0;i<3;i++)
        line(g,ink,.148,p(.68*j,1.98-.25*i,deck+.03),p(0,1.66-.25*i,deck+.03))
    }else{
      face(g,gold,p(-.36,-1.96,deck),p(0,-2.12,deck),p(.36,-1.96,deck),p(0,-1.55,deck))
      line(g,white,.19,p(-.67,.67,roof+.01),p(.67,.67,roof+.01))
    }
    if(fine){
      // Split lower bumper, rear diffuser, corner reflectors and grille.
      line(g,ink,.15,p(-w+.12,b-.015,.29),p(w-.12,b-.015,.29))
      line(g,steel,.072,p(-w+.11,-b+.024,.44),p(w-.11,-b+.024,.44))
      line(g,white,.13,p(-.22,b-.035,.54),p(.22,b-.035,.54))
      for(const side of [-1,1]){
        line(g,shadow,.068,p(.71*side,-b+.14,deck+.01),p(.62*side,start,deck+.01))
        line(g,ink,.081,p(side*(w-.1),start+.18,deck+.05),p(side*(w+.08),start+.27,deck+.15))
        dot(g,trim,.084,p(side*(w+.08),start+.27,deck+.17))
        line(g,white,.042,p(side*(w-.31),start+.29,roof),p(side*(w-.31),end-.27,roof))
      }
      if(!dead&&!roll)decal(g,p,pace?'SC':truck?'TOW':fire?'FIRE':medic?'EMS':'PD',van?-.826:.236,roof+.02,
        truck||medic?ink:white)
    }
    if(!dead)beacon(g,p,k,time,van?-1.31:-.25,roof+.048,truck||pace)
    if(abs(x)>.12)wheels(near)
    if(dead||d.body>.55)line(g,ink,.11,p(-.59,start,deck),p(.22,start+.31,roof),p(-.16,end-.27,roof))
    if(cs<0)shell(g,p,steel,ink,w-.12,-b+.23,b-.23,.13,.04)
    g.restore()
  }
  return {draw,helicopter,shadow}
})()
