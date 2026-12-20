'use strict'

// The rescue crew is shared by everyone in the race. Keep the graphics
// independent of the simulation and of previous network snapshots.
const RecoveryArt=(()=>{
  const {sin,cos,min,max,PI}=Math
  const ink='#091927',glass='#25405a',white='#eff8fa',teal='#007c78',lime='#dfff52',mint='#61ffca'
  const medic={id:0,number:'+',color:'#019f91',accent:lime}
  function patients(cars){
    const extras=typeof Football!=='undefined'&&Football.patients(cars)
    return extras?.length?cars.concat(extras):cars
  }
  const hidden=(cam,s)=>typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s)
  function line(g,color,width,...points){
    g.beginPath();g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  function panel(g,color,...points){
    g.beginPath();g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.closePath();g.fillStyle=color;g.fill()
  }
  function dot(g,color,r,p){
    g.beginPath();g.arc(...p,r,0,PI*2);g.fillStyle=color;g.fill()
  }
  // Winding of each projected panel determines which windows, lamps and
  // wheels to draw. This also works with a flat camera and banked turns.
  const visible=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0])
  function vehicle(g,truck,time,cam,p,q){
    const rot=p.a+PI/2+truck.yaw+cam.rot,co=cos(rot),si=sin(rot)
    const d=truck.d,roll=truck.breaks?.[0]?.roll&&Damage.roll(truck)
    const damage=max(truck.damage||0,d?.body||0)
    function at(x,y,h=0){
      if(d?.crush&&Math.abs(y)>1){
        const front=y>0
        const fold=d.crush[(front?0:4)+(x>0?1:0)]
        y-=Math.sign(y)*(Math.abs(y)-1)*(d.broken&(front?1:8)?.91:.55*fold)
      }
      if(roll){
        const z=h-.98
        h=.98+roll.lift+sin(roll.angle)*x+cos(roll.angle)*z
        x=x*cos(roll.angle)-sin(roll.angle)*z
      }
      const dx=x*co+y*si,row=x*si-y*co+(cam.bank||0)*dx
      const depth=(row*cam.sr+h*cam.cr)/cam.f
      const scale=1/max(.35,1-q.k*depth)
      return [(dx+depth*(q.x-cam.x))*scale,(row*cam.cr-h*cam.sr+depth*(q.y-cam.y))*scale]
    }
    function lid(color,w,y1,y2,z){
      panel(g,color,at(-w,y1,z),at(w,y1,z),at(w,y2,z),at(-w,y2,z))
    }
    // Swing the inboard door about its front hinge. The medic appears
    // beside it at the end of the parking pause and returns to this side.
    const t=truck.time||0,side=-truck.dir,m=truck.medic
    const open=truck.stage==='park'?min(1,t/.45):
      truck.stage==='walk'||truck.stage==='leave'?max(0,1-t/.34):
      truck.stage==='return'&&m?min(1,max(0,1.5-Math.hypot(m.s-truck.s,m.t-truck.t+truck.dir*1.58)/2)):0
    function door(){
      if(!open||!side)return
      const a=open*1.08
      const edge=(u,z)=>at(side*(1.04+u*sin(a)-.18*max(0,z-1)),.97-u*cos(a),z)
      panel(g,ink,edge(0,.34),edge(1.2,.34),edge(1.2,1.72),edge(.48,1.72),edge(0,1.19))
      panel(g,'#80bacb',edge(.08,1.11),edge(1.1,1.11),edge(1.1,1.63),edge(.5,1.63),edge(.08,1.19))
      panel(g,teal,edge(.04,.41),edge(1.14,.41),edge(1.14,1.03),edge(.04,1.03))
      line(g,ink,.083,edge(0,1.05),edge(1.2,1.05))
      line(g,lime,.12,edge(.14,.8),edge(1.06,.8))
      line(g,white,.06,edge(.81,.99),edge(1.05,.99))
    }
    const detail=q.k>=10
    g.save()
    g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
    g.lineCap=g.lineJoin='round'
    lid('#05112559',1.17,-2.52,2.42,0)
    lid('#03112299',1,-2.33,2.28,0)
    const near=side*si>=0
    if(!near)door()
    lid(ink,1.04,-2.36,2.36,.23)
    for(const side of [-1,1]){
      const edge=(y,z)=>at(side*1.04,y,z)
      for(const y of [-1.52,1.55]){
        line(g,ink,.29,at(.93*side,y-.25),at(.93*side,y+.25))
      }
      if(visible(edge(0,.23),edge(side,.23),edge(0,1))){
        panel(g,'#c6d9e1',edge(-2.36,.23),edge(2.36,.23),edge(2.36,1.04),edge(-2.36,1.04))
        line(g,ink,.13,edge(-2.32,.27),edge(2.32,.27))
        line(g,teal,.39,edge(-2.17,.78),edge(2.17,.78))
        if(detail)for(let j=-4;j<=4;j++){
          const x=.46*j,z=j%2?.585:.78
          panel(g,lime,edge(x-.23,z),edge(x+.23,z),edge(x+.23,z+.19),edge(x-.23,z+.19))
        }
        for(const y of [-1.52,1.55]){
          const h=edge(y,.398),u=edge(y+1,.398),v=edge(y,1.398)
          g.save()
          g.transform(u[0]-h[0],u[1]-h[1],v[0]-h[0],v[1]-h[1],...h)
          dot(g,ink,.43,[0,0])
          dot(g,'#9dadbc',.248,[0,0])
          dot(g,glass,.158,[0,0])
          g.restore()
        }
      }
    }
    for(const end of [-1,1]){
      const edge=(x,z)=>at(x,end*2.36,z)
      if(!visible(edge(0,.23),edge(-end,.23),edge(0,1)))continue
      panel(g,teal,edge(-1.04,.23),edge(1.04,.23),edge(1.04,1.04),edge(-1.04,1.04))
      line(g,ink,.16,edge(-1.01,.28),edge(1.01,.28))
      if(end>0)line(g,ink,.39,edge(-.5,.75),edge(.5,.75))
      else if(detail){
        for(const z of [.52,.84])line(g,lime,.133,edge(-.6,z+.08),edge(0,z-.1),edge(.6,z+.08))
      }
      for(const side of [-1,1]){
        line(g,ink,.26,edge(.7*side,.83),edge(.91*side,.83))
        line(g,end>0?'#fff9cc':truck.v>1?'#ed4648':'#ff7a3f',.174,edge(.7*side,.83),edge(.91*side,.83))
      }
    }
    // The white bonnet leads into a sloped glasshouse. The windows are
    // tapered independently so a narrow strip shows even from overhead.
    lid(d?.fire?'#412f2d':white,1.04,-2.36,2.36,1.04)
    lid(teal,.37,1.31,2.36,1.05)
    line(g,ink,.1,at(-1,2.32,1.06),at(1,2.32,1.06))
    for(const side of [-1,1]){
      line(g,ink,.155,at(side*.68,2.28,1.06),at(side*.96,2.23,1.06))
      line(g,'#fff9cc',.092,at(side*.68,2.28,1.07),at(side*.96,2.23,1.07))
      line(g,'#e74130',.124,at(side*.71,-2.31,1.07),at(side*.98,-2.31,1.07))
    }
    for(const side of [-1,1]){
      const edge=(y,h)=>at(side*(1.04-.2*h),y,1.04+.76*h)
      if(!visible(edge(0,0),edge(side,0),edge(0,1)))continue
      panel(g,glass,edge(-2.27,0),edge(1.35,0),edge(.55,1),edge(-2,1))
      if(detail){
        line(g,'#5a8092',.11,edge(-2.06,.73),edge(.65,.73))
        for(const y of [-1.33,-.22])line(g,ink,.1,edge(y,0),edge(y,1))
        line(g,white,.075,edge(1.35,0),edge(.55,1))
        line(g,ink,.09,edge(.67,.09),at(side*1.15,.65,1.19))
        line(g,teal,.13,at(side*1.15,.55,1.19),at(side*1.15,.75,1.19))
      }
    }
    for(const end of [-1,1]){
      const edge=(x,h)=>at(x*(1.04-.2*h),end>0?1.35-.8*h:-2.27+.27*h,1.04+.76*h)
      if(!visible(edge(0,0),edge(-end,0),edge(0,1)))continue
      panel(g,glass,edge(-1,0),edge(1,0),edge(1,1),edge(-1,1))
      panel(g,'#486c82',edge(-.91,.1),edge(-.18,.1),edge(.53,.95),edge(-.24,.95))
      for(const side of [-1,1])line(g,white,.075,edge(side,0),edge(side,1))
      line(g,ink,.064,edge(-1,0),edge(1,0))
      if(end<0)line(g,'#ff6342',.087,edge(-.46,.92),edge(.46,.92))
    }
    lid(d?.fire?'#443b39':white,.84,-2,.55,1.8)
    for(const side of [-1,1])line(g,teal,.094,at(side*.74,-1.86,1.81),at(side*.74,.42,1.81))
    lid(teal,.186,-1.48,-.37,1.82)
    lid(teal,.55,-1.11,-.74,1.82)
    if(damage>.05){
      line(g,ink,.045,at(-.59,.8,1.59),at(-.22,1.07,1.34),at(-.32,1.14,1.27),at(.45,1.3,1.15))
      if(damage>.36)line(g,ink,.06,at(-.22,1.07,1.34),at(.13,.74,1.7),at(.52,.66,1.72))
    }
    if(truck.impact>.03){
      dot(g,'#ffc446af',.54,at(.21,1.85,1.39))
      dot(g,'#fff7c9',.23,at(.21,1.85,1.39))
    }
    if(near)door()
    // Two alternating amber and blue lamps. Only the little beacon
    // lenses bloom, leaving the road and surrounding cars unobscured.
    line(g,ink,.284,at(-.76,.15,1.92),at(.76,.15,1.92))
    for(const side of [-1,1]){
      if(truck.stage==='wreck')continue
      const lit=side*sin(time*11)>0
      const tint=side>0?'#ffac21':'#28adff',center=at(side*.57,.15,1.96)
      line(g,tint,.217,at(side*.24,.15,1.96),at(side*.75,.15,1.96))
      if(lit){
        dot(g,tint+'57',.45,center)
        dot(g,'#ffffff52',.235,center)
        line(g,white,.126,at(side*.36,.15,1.97),at(side*.71,.15,1.97))
      }
    }
    g.restore()
  }
  function vehicles(g,cars,me,time,cam){
    for(const c of patients(cars)){
      const truck=c.recovery?.truck
      if(!truck||hidden(cam,truck.s))continue
      const p=point(truck.s,truck.t),q=ground(cam,p)
      if(!q||q.k<1||q.x< -4*q.k||q.x>W+4*q.k||q.y< -4*q.k||q.y>H+6*q.k)continue
      vehicle(g,truck,time,cam,p,q)
      if(truck.isMedic&&typeof CarArt!=='undefined'&&typeof project!=='undefined'){
        if(truck.breaks&&typeof Wreckage!=='undefined'){
          const flying=[]
          Wreckage.draw(g,cam,truck,time,flying)
          for(const part of flying)Wreckage.drawPart(g,cam,part)
        }
        const yaw=p.a+PI/2+truck.yaw
        if(project(cam,p,yaw))CarArt.effects(g,truck,time,{cam,center:q,rotation:yaw+cam.rot})
      }
    }
  }
  function kneel(w,c){
    const patient=c.walk
    return {...w,yaw:Math.atan2(patient.t-w.t,roadGap(patient,w)),
      reviving:max(.001,c.recovery.progress||0)}
  }
  function pose(c,cars){
    // The litter and its passenger are drawn together between the bearers.
    const v=c.recovery?.truck
    if(c.walk?.hit&&(v?.stage==='carry'||v?.partner&&v.stage==='aid'))return null
    const id=c.rescue?.reviving,patient=id!=null&&(cars[id]||typeof Recovery!=='undefined'&&Recovery.find(cars,id))
    return patient?.walk?.hit&&patient.recovery&&!c.walk.hit?kneel(c.walk,patient):c.walk
  }
  // Centimetres in the same pelvis-relative frame as the runner's rig.
  // Elbows tuck inside the rails and the boots rest on the padded deck.
  const supine=[0,0,18, 0,50,20, 0,79,23, -12,0,18, 12,0,18,
    -15,-41,20, 15,-41,20, -15,-82,12, 15,-82,12, -23,50,20, 23,50,20,
    -28,20,17, 28,20,17, -14,-3,30, 14,-3,30]
  function litter(g,c,v,time,cam){
    const a=v.medic,b=v.partner,p=c.walk
    const s=(a.s+b.s)/2,t=(a.t+b.t)/2
    const pos=point(s,t),q=ground(cam,pos)
    if(!q||q.k<1||q.x< -4*q.k||q.x>W+4*q.k||q.y< -4*q.k||q.y>H+5*q.k)return
    const rot=pos.a+PI/2+cam.rot+a.yaw,co=cos(rot),si=sin(rot)
    const onboard=v.stage==='carry'&&p?.hit,aid=v.stage==='aid'
    const h=onboard?.12+p.z:aid?.12+.7*max(0,1-v.time/.31):
      v.stage==='return'?.12+.7*min(1,v.time/.31):.82
    function at(x,y,z=h){
      const dx=x*co+y*si,row=x*si-y*co+(cam.bank||0)*dx
      const depth=(row*cam.sr+z*cam.cr)/cam.f,scale=1/max(.35,1-q.k*depth)
      return [(dx+depth*(q.x-cam.x))*scale,(row*cam.cr-z*cam.sr+depth*(q.y-cam.y))*scale]
    }
    function bearer(w){
      const crew=w.flashHit?{...medic,color:'#ff562e'}:medic
      const pose=h<.48?{...w,reviving:max(.001,c.recovery.progress)}:{...w,handles:1}
      DriverArt.draw(g,crew,time,cam,pose)
    }
    const near=co<0?b:a
    bearer(near===a?b:a)
    g.save()
    g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
    g.lineCap=g.lineJoin='round'
    function pad(color,x,y,z){
      panel(g,color,at(-x,-y,z),at(x,-y,z),at(x,y,z),at(-x,y,z))
    }
    pad('#06122172',.46,1.04,.015)
    pad(ink,.43,1.04,h-.06)
    pad('#ff842d',.395,1.01,h)
    pad(white,.31,.95,h+.018)
    for(const side of [-1,1]){
      line(g,ink,.105,at(side*.285,-1.12),at(side*.285,1.12))
      line(g,'#bde6eb',.056,at(side*.285,-1.08),at(side*.285,1.08))
      if(!onboard)line(g,teal,.11,at(-.29,side*.5),at(.29,side*.5))
    }
    if(aid&&p?.hit)DriverArt.draw(g,c,time,cam,p)
    if(onboard){
      const bones=supine.map((x,i)=>i%3===2?x+h*100:x)
      DriverArt.draw(g,c,time,cam,{...p,s,t,bones,yaw:a.yaw,tip:1,twist:PI})
      for(const y of [-.35,.31]){
        const strap=[at(-.36,y),at(-.19,y,h+.38),at(.19,y,h+.38),at(.36,y)]
        line(g,ink,.105,...strap)
        line(g,'#ff9d23',.061,...strap)
        dot(g,white,.055,at(0,y,h+.38))
      }
    }
    g.restore()
    bearer(near)
  }
  function badge(g,q,progress,time){
    const size=min(1.45,max(.85,q.k/32))
    const lift=1.37*q.k+(16+1.7*sin(time*5))*size
    g.save()
    g.setTransform(D*size,0,0,D*size,D*q.x,D*(q.y-lift))
    panel(g,ink,[-7,8],[0,17],[7,8])
    dot(g,ink,14,[0,0])
    dot(g,teal,10,[0,0])
    g.fillStyle=white;g.fillRect(-6,-2,12,4);g.fillRect(-2,-6,4,12)
    if(progress>0){
      g.beginPath();g.arc(0,0,11.5,-PI/2,2*PI*progress-PI/2)
      g.strokeStyle=mint;g.lineWidth=3;g.stroke()
    }
    g.restore()
  }
  function actions(g,cars,me,time,cam){
    const w=me.walk,looking=w&&!w.hit&&!w.kart&&!w.camera&&w.ride==null
    for(const c of patients(cars)){
      const r=c.recovery,truck=r?.truck,m=truck?.medic,p=c.walk
      if(m&&truck.partner&&truck.stage!=='wreck'){
        if(!hidden(cam,m.s))litter(g,c,truck,time,cam)
      }else if(m){
        for(const w of [m,truck.partner])if(w&&!hidden(cam,w.s)){
          const actor=w.flashHit?{...medic,color:'#ff562e'}:medic
          DriverArt.draw(g,actor,time,cam,truck.stage==='aid'&&p?.hit?kneel(w,c):w)
        }
      }
      if(!p||p.kart||p.ride!=null||c.rescue?.absent)continue
      const patient=typeof Recovery!=='undefined'?Recovery.down(c):p.hit&&(c.human||c.footballPlayer||c.kind&&(c.outing||p.outing))
      const down=patient&&(c===me?r?.progress>0:looking&&TrackCrew.distance(p,w)<26)
      if(!(down||p.shield>0)||hidden(cam,p.s))continue
      const q=ground(cam,point(p.s,p.t))
      if(!q||q.k<4||q.x<0||q.x>W||q.y<0||q.y>H+2*q.k)continue
      if(down)badge(g,q,r?.progress,time)
      else{
        // A fading ring at the boots marks the brief protected window.
        g.save()
        g.setTransform(D*q.k,0,0,D*q.k,D*q.x,D*q.y)
        g.globalAlpha=.78*min(1,p.shield*2)
        g.scale(1,cam.cr)
        g.beginPath();g.arc(0,0,.72+.06*sin(9*time),0,PI*2)
        g.lineWidth=max(.055,1.7/q.k);g.strokeStyle=mint;g.stroke()
        g.restore()
      }
    }
  }
  return {vehicles,actions,pose}
})()
