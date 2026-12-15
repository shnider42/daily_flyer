'use strict'

// A helmeted driver built from projected joints. One metre on the ground
// uses the same camera as the car, including the banked turns at Indy.
const DriverArt=(()=>{
  const {sin,cos,abs,min,max,sqrt,PI}=Math
  const ink='#060d17',carbon='#1b2635',white='#f2f7ff'
  const shells=['#ffd638','#f14a52','#20cee8','#a0f65e','#ff632d','#3b96ff']

  function line(g,paint,width,...points){
    g.lineWidth=width;g.strokeStyle=paint;g.beginPath()
    g.moveTo(...points[0])
    for(let i=1;i<points.length;i++)g.lineTo(...points[i])
    g.stroke()
  }
  function oval(g,paint,x,y,w,h){
    g.fillStyle=paint;g.beginPath();g.ellipse(x,y,w,h,0,0,2*PI);g.fill()
  }
  function shell(g,c,head,rotation,cam){
    const color=shells[c.number==='42'?5:c.id%6]||'#f57d3b'
    const X=sin(rotation),Y=-cos(rotation)*cam.cr
    const facing=-cos(rotation)*cam.sr
    g.save()
    g.translate(...head)
    oval(g,ink,0,0,.254,.25)
    oval(g,color,0,-.008,.216,.209)
    oval(g,'#07152b55',0,.058,.204,.155)
    oval(g,color,-.021,-.041,.191,.161)
    // The painted crown stripe stays aligned with the nose. The visor
    // wraps around the visible side and disappears behind the shell.
    g.rotate(Math.atan2(X,-Y))
    line(g,ink,.111,[0,.18],[0,-.161])
    line(g,c.accent||white,.062,[0,.179],[0,-.18])
    for(const side of [-1,1])
      line(g,ink,.029,[.15*side,.086],[.122*side,.135])
    if(facing>-.72){
      const v=.15*sqrt(max(.02,1-max(0,facing)**2))
      const width=.093+.099*min(1,facing+.72)
      const h=.038+.051*(facing+.72)
      oval(g,ink,0,-v,width+.03,h)
      oval(g,'#094969',0,-v-.003,width,.69*h)
      line(g,'#63cfe8',.029,[-width*.75,-v],[0,-v-.034],[width*.67,-v-.014])
      line(g,white,.022,[-width*.34,-v-.009],[0,-v-.021])
    }
    g.restore()
    oval(g,'#ffffffab',head[0]-.09,head[1]-.126,.066,.033)
  }

  function hood(g,head,rotation,cam){
    const facing=-cos(rotation)*cam.sr
    g.save()
    g.translate(...head)
    oval(g,ink,0,0,.186,.204)
    oval(g,'#a1adb9',0,0,.154,.175)
    oval(g,'#edf1ee',-.014,-.027,.139,.141)
    g.rotate(Math.atan2(sin(rotation),cos(rotation)*cam.cr))
    line(g,'#72808b',.017,[0,.139],[0,-.13])
    if(facing>-.56){
      const v=.137-.084*max(0,facing)
      oval(g,ink,0,-v,.116,.037+.015*facing)
    }
    g.restore()
  }

  // This is separate from the pedestrian. A helmet remains on the
  // asphalt when its driver moves away or climbs back into the car.
  function debris(g,c,time,cam){
    const h=c.helmet
    if(!h)return
    const p=point(h.s,h.t),center=ground(cam,p)
    if(!center||center.k<1)return
    const {x,y,k}=center,height=.22+max(0,h.z||0)
    const lift=height*cam.cr/cam.f
    const scale=1/max(.35,1-k*lift)
    const u=x+scale*k*lift*(x-cam.x)
    const v=y+scale*k*(lift*(y-cam.y)-height*cam.sr)
    if(u< -k||u>W+k||v< -k||v>H+k)return
    g.save()
    g.setTransform(D*k,0,0,D*k,D*x,D*y)
    const r=.25+min(3,height)*.046
    oval(g,height>.37?'#05081054':'#050810ab',.04,.03,r,r*cam.cr)
    g.setTransform(D*k*scale,0,0,D*k*scale,u*D,v*D)
    g.lineCap='round'
    shell(g,c,[0,0],p.a+PI/2+(h.angle||0)+cam.rot,cam)
    g.restore()
  }

  function draw(g,c,time,cam){
    const w=c.walk
    if(!w)return
    const p=point(w.s,w.t),center=ground(cam,p)
    if(!center||center.k<1)return
    const {k,x,y}=center
    if(x< -3*k||x>W+3*k||y< -3*k||y>H+5*k)return
    const rot=p.a+PI/2+(w.yaw||0)+cam.rot
    const co=cos(rot),si=sin(rot),fallen=!!w.hit
    const air=fallen?0:w.z||0,tuck=min(1,air/.95)
    const throwing=w.thrown&&!fallen&&w.throwTime>=0&&w.throwTime<.5
    const run=fallen?0:min(1,(w.speed||0)/5)*(1-tuck)
    const phase=w.stride||0,swing=sin(phase)*run
    const breath=.014*sin(time*3)*(1-run)
    const hip=.91+(.04*cos(2*phase)-.065)*run-.085*tuck
    const lean=.055+run*.14+.16*tuck
    const color=c.color,accent=c.accent||white
    // Express the elevated skeleton in screen-aligned metres. Transform
    // the vertical axis separately from forward travel and lateral sway.
    function joint(right,forward,up){
      if(fallen){
        const along=up-.94
        up=.15+forward*.12;forward=along
      }
      const z=up+air
      const dx=right*co+forward*si
      const row=right*si-forward*co+(cam.bank||0)*dx
      const depth=(row*cam.sr+z*cam.cr)/cam.f
      const divisor=max(.35,1-depth*k)
      return [(dx+depth*(x-cam.x))/divisor,
        (row*cam.cr-z*cam.sr+depth*(y-cam.y))/divisor]
    }
    g.save()
    g.setTransform(D*k,0,0,D*k,D*x,D*y)
    g.lineCap=g.lineJoin='round'
    g.save()
    g.scale(1,cam.cr)
    g.rotate(rot)
    const spread=.44+air*.09
    oval(g,air>.1?'#02091442':'#02091482',.065,.05,spread,fallen?1.05:.33+abs(swing)*.22)
    if(air<.12&&!fallen)oval(g,'#060a155c',0,0,.31,.22)
    g.restore()

    // Solve two equal-length leg segments at each ankle position so the
    // supporting foot can stay planted while the free heel rises behind.
    function leg(side){
      const recovery=max(0,-side*cos(phase))*run
      const reach=side*(.054+.4*tuck+.44*run*sin(phase))-.19*recovery
      const ankle=.105+.26*recovery+.34*tuck
      const drop=hip-ankle
      const bend=sqrt(max(0,.42**2/(reach*reach+drop*drop)-.25))
      const foot=joint(side*.145,reach,ankle)
      const knee=joint(side*.145,reach/2+bend*drop,hip-drop/2+bend*reach)
      const thigh=joint(side*.124,0,hip)
      const toe=joint(side*.159,reach+.167,ankle-.025-.09*recovery)
      line(g,ink,.235,thigh,knee,foot)
      line(g,color,.153,thigh,knee)
      line(g,carbon,.143,knee,foot)
      line(g,accent,.045,knee,foot)
      line(g,ink,.175,foot,toe)
      line(g,carbon,.102,foot,toe)
      oval(g,white,...toe,.064,.032)
    }
    function arm(side){
      const drive=-side*swing
      const shoulder=joint(side*.236,lean+.064*drive,hip+.51+breath)
      let elbow=joint(side*(.283+.18*tuck),lean-.073+.237*drive,hip+.221+.1*drive*drive+.19*tuck)
      let hand=joint(side*(.25+.385*tuck),lean+.08+.205*drive+.14*run,hip-.022+.32*run+.202*drive+.29*tuck)
      if(throwing&&side===1){
        // Overhand release, extension and follow-through into the run.
        const u=w.throwTime*2,recoil=u*u
        const a=2.6*(1-u),b=3.43*(1-u)
        const reach=lean+.31*sin(a),height=hip+.51-.31*cos(a)
        const e=joint(.31+.08*sin(PI*u),reach,height)
        const h=joint(.33,reach+.29*sin(b),height-.29*cos(b))
        for(let i=0;i<2;i++){
          elbow[i]=e[i]+(elbow[i]-e[i])*recoil
          hand[i]=h[i]+(hand[i]-h[i])*recoil
        }
      }
      line(g,ink,.208,shoulder,elbow,hand)
      line(g,color,.132,shoulder,elbow)
      line(g,carbon,.115,elbow,hand)
      line(g,color,.045,elbow,hand)
      oval(g,accent,...shoulder,.072,.046)
      oval(g,ink,...hand,.102,.105)
      oval(g,white,...hand,.069,.068)
      oval(g,color,...hand,.04,.035)
    }
    const near=si>=0?1:-1
    leg(-near);leg(near)
    arm(-near)
    const lower=joint(0,0,hip),upper=joint(0,lean,hip+.46+breath)
    line(g,ink,.488,lower,upper)
    line(g,color,.405,lower,upper)
    // Tapered side inserts, collar and waist tape. In profile the
    // far side is hidden and the belt wraps toward the viewer.
    for(const side of [-1,1]){
      if(si*side<-.45)continue
      const seam=side*.19
      line(g,'#07142277',.051,joint(seam,0,hip-.032),
        joint(seam*.79,lean*.42,hip+.22),joint(seam,lean,hip+.42))
    }
    const belt=side=>joint(side*.173,lean*.12-side*.14*si,hip+.055)
    line(g,carbon,.09,belt(-1),belt(1))
    line(g,accent,.032,belt(-1),belt(1))
    const yoke=side=>joint(side*.193,lean-side*.08*si,hip+.486+breath)
    line(g,ink,.123,yoke(-1),yoke(1))
    line(g,accent,.055,yoke(-1),yoke(1))
    if(!fallen&&abs(co)*cam.sr>.35){
      const chest=joint(0,lean*.58-.142*Math.sign(co),hip+.275)
      g.save();g.translate(...chest)
      g.scale((.64+.36*abs(co))/128,1/128)
      g.fillStyle=white;g.fillRect(-22,-15,44,30)
      g.fillStyle=ink;g.font='italic 900 28px Arial'
      g.textAlign='center';g.textBaseline='middle'
      g.fillText(String(c.number),0,1)
      g.restore()
    }
    arm(near)
    const head=joint(0,lean+.052,hip+.792+breath)
    if(w.thrown)hood(g,head,rot,cam)
    else shell(g,c,head,rot,cam)
    g.restore()
  }
  return {draw,debris}
})()
