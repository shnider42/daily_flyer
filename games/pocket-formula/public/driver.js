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
  // Project the visor through the same roll as the shoulders.
  function facingVector(rot,cam,pose){
    const co=cos(rot),si=sin(rot)
    if(!pose)return {x:si,y:-co*cam.cr,toward:-co*cam.sr}
    const row=pose.sr*si-pose.cr*pose.cp*co,up=-pose.cr*pose.sp
    return {x:pose.sr*co+pose.cr*pose.cp*si,y:row*cam.cr-up*cam.sr,
      toward:row*cam.sr+up*cam.cr}
  }
  function shell(g,c,head,face){
    const color=shells[c.number==='42'?5:c.id%6]||'#f57d3b'
    const facing=face.toward
    g.save()
    g.translate(...head)
    oval(g,ink,0,0,.254,.25)
    oval(g,color,0,-.008,.216,.209)
    oval(g,'#07152b55',0,.058,.204,.155)
    oval(g,color,-.021,-.041,.191,.161)
    // The painted crown stripe stays aligned with the nose. The visor
    // wraps around the visible side and disappears behind the shell.
    g.rotate(Math.atan2(face.x,-face.y))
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

  function hood(g,head,face){
    const facing=face.toward
    g.save()
    g.translate(...head)
    oval(g,ink,0,0,.186,.204)
    oval(g,'#a1adb9',0,0,.154,.175)
    oval(g,'#edf1ee',-.014,-.027,.139,.141)
    g.rotate(Math.atan2(face.x,-face.y))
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
    shell(g,c,[0,0],facingVector(p.a+PI/2+(h.angle||0)+cam.rot,cam))
    g.restore()
  }

  // Joint angles come from the impact, never the wall clock. A light hit
  // tips the driver over. A faster one rolls the shoulders past the hip.
  function fallPose(w){
    const time=w.fall??1.4,side=w.roll<0?-1:1,power=abs(w.roll||.15)
    const smooth=x=>{const u=min(1,max(0,x));return u*u*(3-2*u)}
    // The first fall sets the posture. Only the brief limb recoil starts
    // over when another car strikes, even in the middle of a roll.
    const again=w.rehits>0
    const tip=w.tip??(again?1:smooth(time/(.36+.21*power)))
    const loose=power*smooth(time/(again?.075:.17))*(1-smooth(time/(again?.9:1.4)))
    const pitch=tip*PI/2+loose*(again?-.18*cos(12*time):.13*sin(13*time))
    const roll=w.twist??side*((power>.61?PI-.12:.23)*smooth((time-.06)/.8)+.68*loose*sin(10*time))
    return {time,side,tip,loose,cp:cos(pitch),sp:sin(pitch),cr:cos(roll),sr:sin(roll)}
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
    const pose=fallen?fallPose(w):null
    const air=w.z||0,tuck=fallen?0:min(1,air/.95)
    const throwing=w.thrown&&!fallen&&w.throwTime>=0&&w.throwTime<.5
    const run=fallen?0:min(1,(w.speed||0)/5)*(1-tuck)
    const phase=w.stride||0,swing=sin(phase)*run
    const breath=fallen?0:.014*sin(time*3)*(1-run)
    const hip=.91+(.04*cos(2*phase)-.065)*run-.085*tuck
    const lean=.055+run*.14+.16*tuck
    const color=c.color,accent=c.accent||white
    // Express the elevated skeleton in screen-aligned metres. Transform
    // the vertical axis separately from forward travel and lateral sway.
    function joint(right,forward,up){
      if(pose){
        // Rotate around the pelvis, then pitch into the road plane. The
        // low joints come to rest against the road while the hip slides.
        const {cp,sp,cr,sr}=pose
        const front=forward*cr-right*sr
        right=right*cr+forward*sr
        forward=(up-hip)*sp+front*cp
        up=max(.105-air,.19+(hip-.19)*max(0,cp)+(up-hip)*cp-front*sp)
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
    const length=pose ? .33+.72*pose.sp : .33+abs(swing)*.22
    oval(g,air>.1?'#02091442':'#02091482',.065,.05,spread,length)
    if(air<.12&&!fallen)oval(g,'#060a155c',0,0,.31,.22)
    g.restore()

    // Solve two equal-length leg segments at each ankle position so the
    // supporting foot can stay planted while the free heel rises behind.
    function leg(side){
      let knee,foot,toe
      if(pose){
        // The trailing knee folds later than the leading knee. Keep both
        // segments at their walking length as the boots swing free.
        const {time,tip,loose}=pose,lead=side*pose.side
        // Resting limbs follow the body's orientation. Impact direction
        // only changes their motion, so a second hit cannot swap the legs.
        const split=tip*(.23+.12*side*pose.cr)+.37*loose*sin(11*time+lead)
        const kick=.14+.53*loose*sin(13*time+lead)
        const fold=kick-.32-.59*loose*(1+sin(12*time-.5+lead))
        const r=.124+.42*sin(split),f=.42*sin(kick)*cos(split)
        const h=hip-.42*cos(kick)*cos(split)
        knee=joint(side*r,f,h)
        const x=side*(r+.42*sin(.46*split)),y=f+.42*sin(fold)*cos(.46*split)
        const z=h-.42*cos(fold)*cos(.46*split)
        foot=joint(x,y,z)
        toe=joint(x+side*.075,y+.137*cos(fold),z+.137*sin(fold))
      }else{
        const recovery=max(0,-side*cos(phase))*run
        const reach=side*(.054+.4*tuck+.44*run*sin(phase))-.19*recovery
        const ankle=.105+.26*recovery+.34*tuck
        const drop=hip-ankle
        const bend=sqrt(max(0,.42**2/(reach*reach+drop*drop)-.25))
        foot=joint(side*.145,reach,ankle)
        knee=joint(side*.145,reach/2+bend*drop,hip-drop/2+bend*reach)
        toe=joint(side*.159,reach+.167,ankle-.025-.09*recovery)
      }
      const thigh=joint(side*.124,0,hip)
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
      if(pose){
        const {time,tip,loose}=pose,lead=side*pose.side
        const reach=.18+tip*(.88+.32*side*pose.cr)+.84*loose*sin(12*time+lead)
        const bend=reach+.42*side*pose.cr*tip+.7*loose*sin(14*time-1+lead)
        const r=.236+.31*sin(reach),h=hip+.51-.31*cos(reach)
        elbow=joint(side*r,lean-.04,h)
        hand=joint(side*(r+.28*sin(bend)),lean+.054,h-.28*cos(bend))
      }else if(throwing&&side===1){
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
    const near=(pose?si*pose.cr+pose.sr*pose.cp*co:si)>=0?1:-1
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
    const face=facingVector(rot,cam,pose)
    if(w.thrown)hood(g,head,face)
    else shell(g,c,head,face)
    g.restore()
  }
  return {draw,debris}
})()
