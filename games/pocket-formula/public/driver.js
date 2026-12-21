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
  // The supply pad and the runner's left hand use the same kit at
  // different scales. The handle (or top of the tire) sits at the origin.
  function supplies(g,stock,x,y,scale,tilt=0){
    g.save()
    g.translate(x,y);g.rotate(tilt);g.scale(scale,scale)
    if(stock){
      g.translate(0,.32)
      oval(g,ink,.035,.025,.375,.37)
      oval(g,'#434e60',0,0,.351,.351)
      oval(g,'#141822',0,.014,.33,.33)
      for(const side of [-1,1]){
        line(g,'#ffd84a',.04,[-.115,.259*side],[0,.28*side],[.115,.259*side])
      }
      oval(g,'#e1ebf7',0,0,.208,.208)
      oval(g,'#2b3748',0,0,.174,.174)
      for(let j=0;j<5;j++){
        g.rotate(2*PI/5)
        line(g,'#97a4b6',.049,[0,0],[0,-.174])
      }
      oval(g,ink,0,0,.076,.076)
      oval(g,white,0,0,.038,.038)
    }else{
      line(g,ink,.084,[-.13,.14],[-.13,0],[.13,0],[.13,.14])
      line(g,'#d9e1ea',.03,[-.13,.14],[-.13,0],[.13,0],[.13,.14])
      g.fillStyle=ink;g.fillRect(-.385,.074,.77,.478)
      g.fillStyle='#ce3021';g.fillRect(-.34,.158,.68,.345)
      g.fillStyle='#ff7043';g.fillRect(-.34,.116,.68,.119)
      g.fillStyle=ink;g.fillRect(-.34,.214,.68,.04)
      for(const side of [-1,1]){
        g.fillStyle=white;g.fillRect(side*.243-.039,.17,.078,.143)
        g.fillStyle=carbon;g.fillRect(side*.243-.039,.265,.078,.04)
      }
      line(g,white,.045,[-.12,.438],[.126,.329])
      line(g,white,.042,[.116,.284],[.082,.357],[.17,.38])
    }
    g.restore()
  }

  // The toy finish belongs to this runner's start, not the lap counter.
  function stripe(g,w,cam){
    const s=w.isKart?w.start+Kart.distance:w.line+60
    if(!Number.isFinite(s)||abs(s-w.s)>55)return
    const p=point(s,0)
    g.save()
    if(project(cam,p,p.a+PI/2)){
      const x=-Foot.wall(s,-1),span=Foot.wall(s,1)-x
      const count=Math.round(span/.5),size=span/count
      g.fillStyle='#dcff39'
      g.fillRect(x,-size-.1,span,2*size+.2)
      g.fillStyle=ink
      g.fillRect(x,-size,span,2*size)
      g.fillStyle=white
      for(let i=0;i<count;i++)g.fillRect(x+i*size,i%2?0:-size,size,size)
    }
    g.restore()
  }
  // A five-second solo pace ghost. The board follows the road plane,
  // then the cat turns to check on the driver. No collision body.
  function pacer(g,w,cam,car){
    const sec=w.toyTime+(w.coast||0)
    if(!(sec<5.5)||!Number.isFinite(w.startT)||!Number.isFinite(w.line))return
    const s=w.line+min(60,12*sec),side=w.startT>=0?1:-1
    // At a foot start the first lane two metres over is under the parked car.
    let lane=w.startT-2*side
    if(abs(w.line-car.s)<3.5&&abs(lane-car.t)<1.8)lane=car.t-2.25*side
    const t=min(Foot.wall(s,1)-1.4,max(-Foot.wall(s,-1)+1.4,lane))
    const p=point(s,t),center=ground(cam,p)
    if(!center||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s))return
    const {x,y,k}=center
    if(x< -k||x>W+k||y< -2*k||y>H+2*k)return
    const sky='#acfcff',beat=sin(15*sec),stride=sin(9*sec)
    g.save()
    g.setTransform(D*k,0,0,D*k,D*x,D*y)
    g.globalAlpha=.78*min(1,(5.5-sec)*2)
    g.lineCap=g.lineJoin='round'
    g.save()
    g.scale(1,cam.cr);g.rotate(p.a+PI/2+cam.rot)
    for(const i of [-1,1]){
      if(sec>0&&sec<5)line(g,'#7ceaff88',.089,[.32*i,.41],[.32*i,1.56+.22*i*beat])
      for(const j of [-1,1])oval(g,'#ff5c27',.345*i,.43*j,.108,.16)
    }
    line(g,sky,.746,[0,-.52],[0,.52])
    line(g,'#157583',.63,[0,-.52],[0,.52])
    line(g,'#ffb630',.09,[-.26,.56],[.26,.67])
    g.restore()
    g.scale(side,1)
    g.translate(0,-.18+.034*beat)
    const tail=[[-.1,.36],[-.43,.45],[-.65,.26],[-.76-.12*stride,-.054+.14*beat]]
    line(g,sky,.186,...tail)
    line(g,ink,.127,...tail)
    for(const i of [-1,1])oval(g,ink,.21*i,.439,.113,.085)
    oval(g,ink,0,.161,.29,.321)
    line(g,ink,.154,[-.17,.098],[-.22,.303])
    line(g,ink,.154,[.16,.116],[.356,.195],[.425,.051+.097*stride])
    oval(g,'#efaba7',.425,.051+.097*stride,.041,.038)
    line(g,'#ff7f33',.113,[.18,-.024],[-.36,.019],[-.446,.325+.083*stride])
    g.translate(.058,-.285)
    g.rotate(-.08+.065*stride)
    for(const i of [-1,1]){
      const ear=[[i*.35,-.087],[i*.332,-.446],[i*.086,-.187]]
      line(g,sky,.107,...ear)
      line(g,ink,.079,...ear)
      g.fillStyle=ink;g.fill()
      line(g,'#f69991',.08,[i*.276,-.296],[i*.257,-.153])
    }
    oval(g,ink,0,0,.42,.332)
    for(const i of [-1,1]){
      const u=i*.195+.029
      oval(g,'#f3cf61',u,-.019,.199,.164)
      oval(g,'#122549',u,-.012,.161,.127)
      line(g,'#70eaf6',.074,[u-.072,.017],[u+.048,-.048])
      oval(g,white,u+.076,-.062,.034,.034)
      line(g,white,.032,[i*.199,.165],[i*.479,.185])
      line(g,white,.031,[i*.188,.203],[i*.406,.287])
    }
    oval(g,'#ffada3',.041,.174,.057,.037)
    g.restore()
  }
  // Keep the target face readable from the flat camera too. Its pole
  // shortens with pitch and the face folds back over the end of the pad.
  function trackside(g,cars,me,time,cam){
    if(!me.walk||me.walk.hit||me.walk.camera||me.walk.ride!=null)return
    if(me.walk.kart){
      if(me.kart&&!me.kart.fleet&&!me.kart.d.out)stripe(g,me.kart,cam)
      return
    }
    if(me.walk.scoot){
      stripe(g,me.walk,cam)
      if(!cars.some(b=>b!==me&&b.human))pacer(g,me.walk,cam,me)
      return
    }
    const aim=typeof TrackCrew!=='undefined'&&TrackCrew.aim(me.walk,cars)
    const playingBall=typeof Football!=='undefined'&&Football.state(cars)?.match?.players.includes(me.id)
    for(const c of cars){
      const post=c.walk?.post
      if(!post||c.walk.hit||c.walk.ride!=null||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,post.s))continue
      const center=ground(cam,point(post.s,post.t))
      if(!center||center.k<1)continue
      const {x,y,k}=center
      if(x< -2*k||x>W+2*k||y< -2*k||y>H+4*k)continue
      const paint=playingBall?'#ccd5dc':c===me?'#dcff39':'#61ddfa'
      const hit=post.bell>0?post.bell:0
      // Match the elevated helmet's perspective as it reaches the bullseye.
      const lift=1.65*cam.cr/cam.f,scale=1/max(.35,1-k*lift)
      const shift=scale*lift*(x-cam.x),rise=scale*max(.99,1.65*cam.sr-lift*(y-cam.y))
      const wave=.07*sin(time*5+c.id)
      g.save()
      if(playingBall)g.globalAlpha=.48
      g.setTransform(D*k,0,0,D*k,D*x,D*y)
      g.lineCap=g.lineJoin='round'
      g.save()
      g.scale(1,cam.cr)
      oval(g,'#02091099',.06,.08,1.13,1.03)
      oval(g,paint,0,0,1,1)
      oval(g,'#0c1723',0,0,.92,.92)
      for(let j=0;j<8;j++){
        g.rotate(PI/4)
        line(g,paint,.071,[-.095,.813],[.095,.813])
      }
      g.restore()
      line(g,ink,.16,[0,0],[shift,-rise])
      line(g,'#b6c4d0',.08,[0,0],[shift,-rise])
      supplies(g,c.stock,0,c.stock?-.46:-.39,1.35)
      g.translate(shift,-rise)
      g.scale(scale,scale)
      if(hit){
        g.save()
        g.globalAlpha=min(1,hit*2)
        for(let j=0;j<10;j++){
          g.rotate(PI/5)
          line(g,'#ffdb49',.076,[0,.65],[0,.88+.09*sin(21*hit)])
        }
        g.restore()
      }else if(aim?.post===post){
        const edge=.59+wave*.48
        for(let j=0;j<4;j++){
          g.rotate(PI/2)
          const corner=[[edge,.29],[edge,edge],[.29,edge]]
          line(g,ink,.14,...corner)
          line(g,'#dcff39',.076,...corner)
        }
      }
      const red=hit?'#15875c':'#ec3e30'
      oval(g,ink,0,0,.56,.56)
      oval(g,white,0,0,.508,.508)
      oval(g,red,0,0,.421,.421)
      oval(g,white,0,0,.287,.287)
      oval(g,red,0,0,.166,.166)
      if(!playingBall){
        g.translate(0,-.74+wave)
        const width=max(.28,7/k)
        line(g,ink,width*.54,[-width,-width*.55],[0,0],[width,-width*.55])
        line(g,paint,width*.28,[-width,-width*.55],[0,0],[width,-width*.55])
      }
      g.restore()
    }
  }
  function yellowFlag(g,hand,tip,direction,wave){
    line(g,ink,.09,hand,tip)
    line(g,'#ecead5',.042,hand,tip)
    g.save()
    g.translate(...tip);g.scale(direction,1)
    g.rotate(.21*sin(wave))
    const ripple=x=>x*(.085+.11*sin(7*x-1.55*wave))
    for(let i=0;i<7;i++){
      const x=i*.134,y=ripple(x),u=x+.145,v=ripple(u)
      g.fillStyle=v<y?'#ffe83e':'#ffbd0a'
      g.beginPath()
      g.moveTo(x,y);g.lineTo(u,v);g.lineTo(u,v+.54);g.lineTo(x,y+.54)
      g.fill()
      line(g,'#452705',.036,[x,y+.54],[u,v+.54])
      line(g,'#fff7be',.039,[x,y],[u,v])
    }
    g.restore()
  }
  // The lens, both hands and the flash shoe all use the same elevated
  // joints. Other drivers see the glint without a full-screen flash.
  function telephoto(g,joint,lean,eye,k,flash){
    const grip=joint(0,lean+.35,eye),front=joint(0,lean+.96,eye)
    g.lineCap='butt'
    line(g,ink,.275,grip,front)
    line(g,'#e9e4d6',.203,grip,front)
    line(g,carbon,.235,joint(0,lean+.57,eye),joint(0,lean+.65,eye))
    line(g,ink,.308,joint(0,lean+.79,eye),front)
    line(g,'#52a6b9',.218,front,joint(0,lean+1.007,eye))
    g.lineCap='round'
    line(g,ink,.286,joint(-.133,lean+.35,eye),joint(.133,lean+.35,eye))
    const bulb=joint(0,lean+.39,eye+.18)
    line(g,carbon,.165,grip,bulb)
    oval(g,white,...bulb,.105,.067)
    if(!(flash>0))return
    g.save()
    g.translate(...bulb)
    const power=min(1,flash/.28),radius=min(34/k,max(.52,11/k))*(1.25-.4*power)
    g.globalAlpha=power
    oval(g,'#cdfbff5c',0,0,radius*.69,radius*.69)
    for(let i=0;i<4;i++){
      g.rotate(PI/4)
      const d=i%2?radius:.57*radius
      line(g,'#e9fdff',.058,[-d,0],[d,0])
    }
    oval(g,white,0,0,radius*.33,radius*.33)
    g.restore()
  }
  // Four tiny casters, then either a hydraulic shop stool or the stock
  // crew's hard-sided ice chest. Project the lid corners on banked turns.
  function seat(g,stock,joint,cam,co,si,w){
    const spin=w.stride*5
    const center=joint(0,0,.22)
    for(const i of [-1,1])for(const j of [-1,1]){
      const axle=joint(i*.35,j*.28,.106)
      line(g,ink,.115,center,axle)
      line(g,'#acb8c5',.058,center,axle)
      oval(g,ink,...axle,.112,.11)
      oval(g,'#b8c7d5',...axle,.06,.06)
      oval(g,carbon,axle[0]+.03*cos(spin),axle[1]+.03*sin(spin),.027,.027)
    }
    if(stock){
      const x=si>0?.4:-.4,y=co>0?-.32:.32
      function panel(paint,...corners){
        g.beginPath()
        g.moveTo(...joint(...corners[0]))
        for(let i=1;i<corners.length;i++)g.lineTo(...joint(...corners[i]))
        g.closePath()
        g.fillStyle=paint;g.fill()
        g.strokeStyle=ink;g.lineWidth=.027;g.stroke()
      }
      panel('#1976c2',[-x,y,.17],[x,y,.17],[x,y,.48],[-x,y,.48])
      panel('#0c4a91',[x,-y,.17],[x,y,.17],[x,y,.48],[x,-y,.48])
      line(g,white,.055,joint(x,-y*.54,.384),joint(x,y*.54,.384))
      line(g,white,.083,joint(-.073,y,.32),joint(.073,y,.32))
      panel('#b4cad9',[-x,y,.48],[x,y,.48],[x,y,.56],[-x,y,.56])
      panel('#98adbc',[x,-y,.48],[x,y,.48],[x,y,.56],[x,-y,.56])
      panel(white,[-x,-y,.56],[x,-y,.56],[x,y,.56],[-x,y,.56])
    }else{
      line(g,ink,.205,center,joint(0,0,.42))
      line(g,'#d3dce5',.114,center,joint(0,0,.42))
      oval(g,ink,...joint(0,0,.46),.43,.41*cam.cr+.08)
      oval(g,'#ac2029',...joint(0,0,.476),.4,.39*cam.cr+.05)
      oval(g,'#ff5033',...joint(0,0,.55),.398,.386*cam.cr)
      oval(g,'#db2229',...joint(0,0,.555),.356,.344*cam.cr)
    }
    if(w.speed>5)for(const i of [-1,1]){
      const end=-.95-.22*sin(spin+i)
      line(g,'#effbffbe',.044,joint(i*.34,-.51,.15),joint(i*.34,end,.15))
      line(g,'#effbff85',.032,joint(i*.23,-.71,.21),joint(i*.23,end-.34,.21))
    }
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
    const color=c.footballPlayer?c.color:shells[c.number==='42'?5:c.id%6]||'#f57d3b'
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
      if(c.footballPlayer){
        const cage=[[-.18,-v],[-.135,-v-.135],[.135,-v-.135],[.18,-v]]
        line(g,ink,.066,...cage)
        line(g,white,.026,...cage)
        line(g,white,.021,[0,-v-.135],[0,-v-.07])
      }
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

  // Sixteenths at 120 BPM. Derive the pose straight from the shared
  // playhead so two viewers see the same gesture, even on a late join.
  const picking=[
    [0,3,4,7,8,10,12], [0,2,4,7,8,10,12,14],
    null, [0,2,3,5,6,8,10,11,12,14]
  ]
  const crashes=[0,3,6,8,11,14]
  const stroke=(q,period)=>.5+.5*cos(2*PI*q/period)
  function performancePose(w){
    const q=(w.beat-w.soloAt)*8,style=w.phrase
    if(!(q>=0&&q<16&&Number.isInteger(style)&&style>=1&&style<=4))return
    const guitar=w.instrument==='guitar',step=Math.floor(q)
    const level=w.chaining&&w.strike>1?1:min(1,.42+q,w.chaining?1:16-q)
    const pulse=stroke(q,4)**2
    const swing=sin(q*PI/4)
    const nod=level*(.061*pulse+.045*(style===3?cos(q*PI):swing))
    const rock=level*(guitar?.139:.062)*swing
    const planted=guitar?.168:.089
    const pose={q,style,level,nod,rock,stance:planted*level}
    if(guitar){
      // Bend and hold, slide up the neck, alternate pick at double
      // speed in the middle of the run, or sweep two strings together.
      const rise=stroke(q,8)
      const fast=q+min(4,max(0,q-8))
      const pickingNow=style===3?step<15:picking[style-1].includes(step)
      pose.pick=pickingNow?sin(PI*(style===3?fast:q)+.35):.19*sin(q*PI)
      pose.bend=style===1?rise*(.86+.14*sin(q*PI*1.5)):0
      pose.fret=style===1?.45+.085*swing:style===2?.53+.225*cos(q*PI/4):
        style===3?.418+.084*cos(PI*q)+.069*swing:.576+.118*cos(q*PI/2)
      pose.lift=style===1?.41*rise:style===2?.26*(1-rise):
        style===3?.17+.09*cos(PI*q/2):.31*pulse
    }else{
      // A roll alternates across the snare until the final crash. The
      // feet supply the fast subdivision on the double-kick passage.
      const crash=step===14||style===4&&crashes.includes(step)||style===3&&step%8===0
      pose.crash=crash?max(0,1-(q-step)*(step===6?3:1)):0
      pose.roll=style===2&&q<13.75
      pose.kick=style===3
      pose.left=crash?stroke(q-step,2):pose.roll?stroke(q,1):style===4?0:stroke(q,2)
      pose.right=q>=14?stroke(q-14,2):pose.roll?stroke(q-.5,1):
        style===1?stroke(q-1,2):style===3?stroke(q-4,8):stroke(q-2,4)
    }
    return pose
  }
  // A strapped electric and a marching kit leave both feet free. The
  // fretboard, sticks and gloves share the same projected contact points.
  function instrument(g,w,joint,hip,lean,cam,solo){
    const beat=w.beat||0,accent=w.phrase?0:w.accent||0,fill=accent>0
    const phase=fill?(.4-accent)/.09375:beat*4
    const hit=n=>max(0,1-Math.abs(n-Math.round(n))*3.5)
    const copper='#ffb933',chrome='#c8e1e8'
    const hands={}
    if(w.instrument==='guitar'){
      const mix=solo?.level||0
      const fret=(1-mix)*(.61+.075*sin(beat*PI)+.035*cos(beat*4*PI))+mix*(solo?.fret||0)
      const strike=(1-mix)*.121*sin(phase*PI+.35)+mix*.163*(solo?.pick||0)
      // Lift the neck on accented chords. Tilt the face up toward the
      // player so the cutaways are visible from directly overhead too.
      const lift=mix*(solo?.lift||0)
      const tilt=.33+.08*cos(PI*beat)+.21*accent+lift
      const face=.76-.46*cam.sr
      const p=(u,v=0,h=0)=>joint(.245-u*(.94-.48*lift)+v*(.23+.47*lift),
        lean+.30+(.092+.45*lift)*u-v*face+h,hip+.082+tilt*u+v*.88+h)
      const body=[[-.17,-.215],[-.29,.027],[-.22,.246],[-.057,.211],[.09,.127],[.29,.272],
        [.239,.095],[.15,.032],[.276,-.181],[.056,-.115],[-.027,-.245]]
      line(g,ink,.113,joint(-.215,lean,hip+.5),p(.125),p(-.12))
      line(g,copper,.043,joint(-.215,lean,hip+.5),p(.125),p(-.12))
      line(g,ink,.07,...body.map(([u,v])=>p(u,v)),p(...body[0]))
      g.fillStyle='#fa5331';g.fill()
      line(g,'#ffbf52',.043,p(-.22,.172),p(-.073,.154),p(.061,.068))
      line(g,ink,.154,p(.06),p(.906))
      line(g,'#79372f',.104,p(.06),p(.906))
      for(let i=0;i<8;i++)line(g,chrome,.015,p(.2+i*.076,-.05),p(.2+i*.076,.05))
      line(g,ink,.167,p(.877),p(1.065,.081))
      line(g,copper,.1,p(.877),p(1.065,.081))
      for(const i of [0,1,2])oval(g,white,...p(.902+i*.07,.104+i*.028),.029,.035)
      line(g,white,.077,p(.108,.084),p(.108,-.083))
      line(g,ink,.06,p(-.124,.085),p(-.124,-.08))
      const bend=(solo?.bend||0)*mix*.052
      for(const v of [-.022,.022])line(g,chrome,.014,p(-.124,v),p(fret,v+bend),p(.855,v))
      if(solo){
        // Pick guard streak. Project both ends on the tilted body.
        line(g,'#ffeba0',.037,p(-.061,.56*strike),p(.037,strike))
        if(solo.style===4)line(g,white,.025,p(-.052,.56*strike-.05),p(.03,strike-.05))
      }
      hands[-1]=p(fret,bend,.02);hands[1]=p(.006,strike,.03)
    }else{
      const heights=solo?[solo.left,solo.right]:[hit(phase),fill?hit((phase-1)/2):hit(beat-.5)]
      const waist=joint(0,lean,hip+.075)
      // Mount both heads before either stick so a crossover roll is
      // always drawn above the right drum.
      for(const i of [-1,1]){
        const x=.275*i,h=hip+.072+(i<0?.08:0),radius=i<0?.218:.29
        const center=joint(x,lean+.494,h)
        const bottom=joint(x,lean+.494,h-.267)
        line(g,ink,.109,joint(i*.19,lean,hip+.5),waist,bottom)
        line(g,chrome,.048,joint(i*.19,lean,hip+.5),waist,bottom)
        line(g,ink,2*radius,bottom,center)
        line(g,'#ca2825',2*radius-.072,bottom,center)
        for(const edge of [-1,1]){
          const u=x+edge*radius*.73
          line(g,chrome,.028,joint(u,lean+.494,h-.26),joint(u,lean+.494,h))
        }
        oval(g,ink,...center,radius,radius*cam.cr+.018)
        oval(g,i<0?copper:'#eff6fa',...center,radius*.85,radius*.85*cam.cr)
        if(i<0&&(solo?.style!==1||solo.crash)){
          oval(g,'#ffe699',...center,.128,.084*cam.cr)
          oval(g,ink,...center,.045,.045)
        }
        if(solo&&i<0&&solo.crash){
          // The cymbal wobbles around its pin. A few short radiating
          // strokes make the impact legible at phone scale.
          const impulse=solo.crash
          for(const sign of [-1,1]){
            const edge=sign*(.27+.012*sin(PI*impulse*3))
            const ring=h+.07+sign*.079*impulse*sin(impulse*PI*3)
            line(g,'#fff09d',.042,joint(x+edge,lean+.516,ring),
              joint(x+edge+sign*.1*impulse,lean+.588,ring+.19*impulse))
          }
        }
      }
      for(const i of [-1,1]){
        const pulse=heights[i<0?0:1]
        const cross=i<0&&solo?.roll
        const x=cross?.137:.275*i
        const h=hip+.072+(i<0&&!cross?.08:0)
        const height=solo?.style===4&&i<0?.665:solo?.roll?.258:.457
        const lift=(1-pulse)*height
        const wrist=cross?-.027:i*.21
        hands[i]=joint(wrist,lean+.238,h+.10+lift*.263)
        const tip=joint(x,lean+.471,h+lift)
        line(g,ink,.079,hands[i],tip);line(g,'#ffe39c',.04,hands[i],tip)
        if(pulse>.55){
          if(solo)oval(g,'#61ddff',...tip,.126,.132*cam.cr+.017)
          oval(g,white,...tip,.078,.05)
        }
      }
    }
    return hands
  }
  function notes(g,w,head,k,solo){
    const beat=w.beat||0
    for(let i=0;i<2;i++){
      const age=(beat+i*.5)%1
      if(beat>=i*.5){
        const side=i?1:-1
        g.save()
        g.translate(head[0]+side*(.54+age*.34),head[1]-.35-age*.6)
        const scale=min(2,max(1,22/k))*(solo?1+.17*solo.level*stroke(solo.q,2):!w.phrase&&w.accent>0?1.23:1)
        g.scale(scale,scale);g.rotate(.19*side)
        g.globalAlpha=min(1,4*(1-age))
        const paint=w.instrument==='guitar'?'#ffdf62':'#7ff9ff'
        for(const outline of [true,false]){
          const color=outline?ink:paint,r=outline?.039:0
          if(solo){
            line(g,color,.047+2*r,[.057,0],[.057,-.253],[.24,-.313],[.24,-.06])
            oval(g,color,.181,-.06,.084+r,.061+r)
          }else line(g,color,.047+2*r,[.057,0],[.057,-.253],[.165,-.2])
          oval(g,color,0,0,.084+r,.061+r)
        }
        g.restore()
      }
    }
  }

  function extinguisher(g,r,joint,hip,lean){
    const grip=joint(-.32,lean+.26,hip+.27),base=joint(-.43,lean+.16,hip-.297)
    const nozzle=joint(.196,lean+.513,hip+.258)
    const spout=joint(.134,lean+.793,hip+.286)
    line(g,ink,.318,base,grip)
    line(g,'#e42924',.253,base,grip)
    line(g,'#ff9a70',.046,joint(-.491,lean+.17,hip-.268),joint(-.399,lean+.25,hip+.208))
    line(g,white,.177,joint(-.37,lean+.21,hip-.08),joint(-.352,lean+.23,hip+.058))
    line(g,ink,.085,grip,joint(-.215,lean+.512,hip+.076),nozzle)
    line(g,ink,.14,nozzle,spout)
    line(g,'#adc9cf',.066,nozzle,spout)
    // Project each puff at its own height and distance, from the tip
    // of the horn to the impacted car. No per-frame random jitter.
    const elapsed=max(0,.95-r.spray),range=max(.9,r.range||0)
    const front=min(1,max(0,elapsed*6)),pressure=min(1,r.spray*5)
    const end=joint(.07,range,hip+.048)
    g.save()
    g.globalAlpha=pressure*.64
    line(g,'#d7eefb',.111,spout,[spout[0]+front*(end[0]-spout[0]),spout[1]+front*(end[1]-spout[1])])
    for(let i=0;i<30;i++){
      const u=(elapsed*3+i*.618034)%1
      if(u>front)continue
      const a=4.01*i+elapsed*2,radius=.047+.269*u*u
      const p=joint(.134*(1-u)+.416*u*cos(a),lean+.793+(range-lean-.793)*u,
        hip+.286+u*(.393*sin(a)-.222))
      g.globalAlpha=pressure*(.92-.687*u)
      oval(g,i%4?'#f1fdff':'#b0d7ee',...p,radius,radius*.87)
    }
    g.restore()
    return {'-1':grip,1:nozzle}
  }

  function draw(g,c,time,cam,w=c.walk,cars){
    if(!w||w.ride!=null)return
    const p=point(w.s,w.t),center=ground(cam,p)
    if(!center||center.k<1)return
    const {k,x,y}=center
    if(x< -3*k||x>W+3*k||y< -3*k||y>H+(5+(w.gust?w.z:0))*k)return
    const shooting=w.camera&&!w.hit
    const riding=w.scoot&&!w.hit
    const rescue=c.rescue,dragged=!w.hit&&rescue?.by!=null
    const pulling=!w.hit&&rescue?.drag!=null,spraying=!w.hit&&rescue?.spray>0
    const playing=!w.hit&&w.instrument&&!spraying&&!dragged&&!pulling
    const solo=playing&&performancePose(w)
    const theft=w.theft&&!w.hit&&!w.gust&&typeof TheftArt!=='undefined'&&TheftArt.pose(w,p,cars)
    const firing=!theft&&!w.hit&&!playing&&!spraying&&!pulling&&!dragged&&typeof RocketArt!=='undefined'&&RocketArt.firing(c,w)
    const salvo=c.combat?.shot
    const armed=salvo&&salvo.age<.15&&!theft&&!firing&&!playing&&!spraying&&!pulling&&
      !dragged&&!w.hit&&!w.gust&&typeof CombatArt!=='undefined'
    const yaw=theft?theft.yaw:shooting?(w.t<0?1:-1)*PI/2:spraying?rescue.yaw??w.yaw??0:w.yaw||0
    const rot=p.a+PI/2+yaw+cam.rot
    const co=cos(rot),si=sin(rot),fallen=!!(w.hit||w.gust)
    const bones=fallen&&w.bones
    const bone=i=>projectJoint(bones[3*i]*.01,bones[3*i+1]*.01,bones[3*i+2]*.01)
    const pose=fallen?fallPose(w):dragged?
      {time:0,side:1,tip:1,loose:0,cp:.6,sp:.8,cr:-1,sr:0}:null
    const air=w.z||0,tuck=fallen?0:min(1,air/.95)
    const ball=cars&&typeof Football!=='undefined'&&Football.state(cars)?.ball
    const throwTime=ball?.flight&&ball.flight.from===c.id?ball.flight.age:w.thrown?w.throwTime:-1
    const throwing=!fallen&&throwTime>=0&&throwTime<.5
    const working=!fallen&&(w.work>0||w.reviving)
    const run=pose||working||riding||theft?0:min(1,(w.speed||0)/5)*(1-tuck)
    const dance=cars?.[0]?.ritmo&&!pose&&!working&&!throwing&&!playing&&!firing&&!armed&&!theft&&
      typeof Ritmo!=='undefined'?Ritmo.dance(c,cars):0
    const stance=theft?theft.stance:solo?solo.stance*(1-run):.132*abs(dance)
    const sprint=w.dash>0?run:0
    const phase=w.stride||0,swing=sin(phase)*run
    const breath=pose?0:playing?.045*sin((w.beat||0)*PI*4):.014*sin(time*3)*(1-run)
    const ratchet=w.reviving?sin(8*PI*w.reviving):working?sin(12*PI*w.work):0
    const hip=riding?.675:working?.49:pulling?.676+.033*cos(2*phase):.91+(.04*cos(2*phase)-.065)*run-.085*tuck-.076*sprint-.59*stance
    const lean=theft?theft.lean:riding?-.073:working?.275+.035*ratchet:pulling?.205:.055+run*.14+.16*tuck+.1*sprint+(solo?.nod||0)
    const color=c.color,accent=c.accent||white
    // Express the elevated skeleton in screen-aligned metres. Transform
    // the vertical axis separately from forward travel and lateral sway.
    function joint(right,forward,up){
      // Shift weight above the planted hips, keeping both shoes on the
      // road. The same sway carries the hands, straps and instrument.
      if(dance)right+=dance*min(.17,.15*up)
      if(solo&&up>hip)right+=solo.rock*min(1,(up-hip)*1.65)
      if(pose){
        // Rotate around the pelvis, then pitch into the road plane. The
        // low joints come to rest against the road while the hip slides.
        const {cp,sp,cr,sr}=pose
        const front=forward*cr-right*sr
        right=right*cr+forward*sr
        forward=(up-hip)*sp+front*cp
        up=max(.105-air,.19+(dragged?0:(hip-.19)*max(0,cp))+(up-hip)*cp-front*sp)
      }
      return projectJoint(right,forward,up+air)
    }
    function projectJoint(right,forward,z){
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
    const spread=.44+air*.09+stance*.72
    const length=pose ? .33+.72*abs(pose.sp) : riding?.55:.33+abs(swing)*.22
    oval(g,air>.1?'#02091442':'#02091482',.065,.05,spread,length)
    if(air<.12&&!fallen)oval(g,'#060a155c',0,0,.31,.22)
    g.restore()
    if(riding)seat(g,c.stock,joint,cam,co,si,w)
    if(working&&w.kit){
      const [a,b]=joint(-.68,.32,0)
      oval(g,'#02091482',a,b,.4,.2*cam.cr)
      supplies(g,c.stock,a,b-(c.stock?.66:.53),1)
    }
    // Keep the signal up during service, even when both hands are busy.
    if(w.flag>0&&!fallen&&(working||throwing||shooting||playing||spraying||pulling)){
      const wave=time*9
      yellowFlag(g,joint(.46,0,0),joint(.86,.44,1.88),co+.45*si<0?-1:1,wave)
    }

    // Solve two equal-length leg segments at each ankle position so the
    // supporting foot can stay planted while the free heel rises behind.
    function leg(side){
      let knee,foot,toe
      const i=side>0?1:0
      if(bones){
        knee=bone(5+i);foot=bone(7+i)
        const l=5+i,r=7+i
        toe=projectJoint(bones[r*3]*.01+.054*side,
          .01*(bones[r*3+1]+.31*(bones[l*3+2]-bones[r*3+2])),
          max(.066,.01*(bones[r*3+2]+.31*(bones[r*3+1]-bones[l*3+1]))))
      }else if(pose){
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
      }else if(riding){
        knee=joint(side*.197,.396,.556)
        foot=joint(side*.168,.582,.19)
        toe=joint(side*.168,.697,.291)
      }else if(working){
        // Weight on the right knee and the planted left boot.
        const back=side===1
        knee=joint(side*.19,back?.18:.41,back?.115:.51)
        foot=joint(side*.19,back?-.24:.45,.1)
        toe=joint(side*.21,back?-.39:.61,.066)
      }else{
        const recovery=max(0,-side*cos(phase))*run
        const reach=side*(.054+stance*.53+.4*tuck+(.44*run+.11*sprint)*sin(phase))-.19*recovery
        const heel=solo?.kick?stance*stroke(solo.q-(side>0?1:0),2):max(0,-side*dance)*.18
        const ankle=.105+(.26+.125*sprint)*recovery+.34*tuck+heel
        const drop=hip-ankle
        const bend=sqrt(max(0,.42**2/(reach*reach+drop*drop+stance*stance)-.25))
        foot=joint(side*(.145+stance),reach,ankle)
        knee=joint(side*(.145+.5*stance),reach/2+bend*drop,hip-drop/2+bend*reach)
        toe=joint(side*(.159+stance*1.28),reach+.167-.4*heel,ankle-.025-.09*recovery-heel)
      }
      const thigh=bones?bone(3+i):joint(side*.124,0,hip)
      line(g,ink,.235,thigh,knee,foot)
      line(g,color,.153,thigh,knee)
      line(g,carbon,.143,knee,foot)
      line(g,accent,.045,knee,foot)
      line(g,ink,.175,foot,toe)
      line(g,carbon,.102,foot,toe)
      oval(g,white,...toe,.064,.032)
    }
    let hands
    function arm(side){
      const drive=hands||pulling?0:-side*swing*(1+.19*sprint)
      const i=side>0?1:0
      const shoulder=bones?bone(9+i):joint(side*.236,lean+.064*drive,hip+.51+breath)
      let elbow=joint(side*(.283+.18*tuck),lean-.073+.237*drive,hip+.221+.1*drive*drive+.19*tuck)
      let hand=joint(side*(.25+.385*tuck),lean+.08+.205*drive+.14*run,hip-.022+.32*run+.202*drive+.29*tuck)
      if(bones){
        elbow=bone(11+i);hand=bone(13+i)
      }else if(w.handles){
        elbow=joint(side*.298,lean-.06,hip+.22)
        hand=joint(side*.285,w.handles*.21,.82)
      }else if(dragged){
        elbow=joint(side*.356,.122,hip+.57)
        hand=joint(side*.21,0,hip+.75)
      }else if(pulling){
        elbow=joint(side*.331,.31,hip+.195)
        hand=joint(side*.21,.565,.637)
      }else if(hands){
        const neck=side<0&&w.instrument==='guitar'
        const width=neck?.46:.347
        const flex=solo?neck?.49*(solo.fret-.59):solo.roll&&side<0?-.12:.038*sin(PI*solo.q):0
        elbow=theft?hands.elbows[side]:joint(side*(width+flex),lean+.092,hip+.207+(neck&&solo?.lift?solo.lift*.35:0))
        hand=hands[side]
      }else if(pose){
        const {time,tip,loose}=pose,lead=side*pose.side
        const reach=.18+tip*(.88+.32*side*pose.cr)+.84*loose*sin(12*time+lead)
        const bend=reach+.42*side*pose.cr*tip+.7*loose*sin(14*time-1+lead)
        const r=.236+.31*sin(reach),h=hip+.51-.31*cos(reach)
        elbow=joint(side*r,lean-.04,h)
        hand=joint(side*(r+.28*sin(bend)),lean+.054,h-.28*cos(bend))
      }else if(shooting){
        elbow=joint(side*.28,lean+.25,hip+.387)
        hand=joint(side*.124,lean+(side<0?.568:.35),hip+.64+breath)
      }else if(w.reviving){
        // Kneel like a pit mechanic but use both hands together.
        elbow=joint(side*.23,lean+.17,hip+.24+.048*ratchet)
        hand=joint(side*.082,lean+.39,hip-.063+.057*ratchet)
      }else if(working){
        const turn=side===1?ratchet:0
        elbow=joint(side*.318,lean+.13,hip+.248+.064*turn)
        hand=joint(side*.216,lean+.395,hip+.139+.137*turn)
        if(side===1){
          const socket=joint(.19,.87,.47)
          line(g,ink,.095,hand,socket)
          line(g,'#bdcacf',.057,hand,socket)
          oval(g,carbon,...socket,.099,.092)
          oval(g,white,...socket,.056,.049)
        }
      }else if(w.kit&&side===-1){
        elbow=joint(-.36,lean-.08,hip+.257)
        hand=joint(-.48,lean+.11+.08*drive,hip+.055)
        supplies(g,c.stock,...hand,1,.16*drive)
      }else if(ball&&ball.owner===c.id&&side===1){
        // Tuck the ball under one arm, leaving the other free to pump.
        elbow=joint(.37,.055,.99)
        hand=joint(.28,.34,1.08)
      }else if(throwing&&side===1){
        // Overhand release, extension and follow-through into the run.
        const u=throwTime*2,recoil=u*u
        const a=2.6*(1-u),b=3.43*(1-u)
        const reach=lean+.31*sin(a),height=hip+.51-.31*cos(a)
        const e=joint(.31+.08*sin(PI*u),reach,height)
        const h=joint(.33,reach+.29*sin(b),height-.29*cos(b))
        for(let i=0;i<2;i++){
          elbow[i]=e[i]+(elbow[i]-e[i])*recoil
          hand[i]=h[i]+(hand[i]-h[i])*recoil
        }
      }else if(w.flag>0&&side===1){
        const wave=time*9,raise=sin(wave)
        elbow=joint(.49,lean+.084,hip+.51+.14*raise)
        hand=joint(.59,lean+.29,hip+.68+.175*raise)
        const tip=joint(1.04+.26*cos(wave),lean+.64,hip+1.4+.32*raise)
        yellowFlag(g,hand,tip,co+.45*si<0?-1:1,wave)
      }else if(dance){
        const reach=side*dance
        elbow=joint(side*.47,lean+.08,hip+.51+.18*reach)
        hand=joint(side*(.48+.12*reach),lean+.26,hip+.72+.24*reach)
      }else if(c.temper?.phase==='argue'){
        const lift=.14*sin(10*time+side)
        elbow=joint(side*.49,lean+.11,hip+.49+lift)
        hand=joint(side*.55,lean+.21,hip+.76+lift)
      }else if(w.reply||c.temper?.phase==='shove'||c.temper?.phase==='chase'){
        const push=w.reply?sin(PI*w.reply/.42):c.temper.swing||0
        elbow=joint(side*(.32-.11*push),lean+.13+.21*push,hip+.28+.2*push)
        hand=joint(side*.18,lean+.26+.45*push,hip+.58-.04*push)
      }else if(w.hail&&side===1){
        const wave=sin(8*time)
        elbow=joint(.494,lean+.09,hip+.635)
        hand=joint(.538+.155*wave,lean+.12,hip+.91)
      }else if(riding){
        // Hands at nine and three, feet poised over imaginary pedals.
        elbow=joint(side*.311,.159,hip+.34)
        hand=joint(side*.209,.423,hip+.414)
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
    if(!playing&&!spraying&&!firing&&!theft&&!armed)arm(-near)
    const lower=bones?bone(0):joint(0,0,hip),upper=bones?bone(1):joint(0,lean,hip+.46+breath)
    line(g,ink,.488,lower,upper)
    line(g,color,.405,lower,upper)
    // Tapered side inserts, collar and waist tape. In profile the
    // far side is hidden and the belt wraps toward the viewer.
    for(const side of [-1,1]){
      if(bones||si*side<-.45)continue
      const seam=side*.19
      line(g,'#07142277',.051,joint(seam,0,hip-.032),
        joint(seam*.79,lean*.42,hip+.22),joint(seam,lean,hip+.42))
    }
    const belt=side=>bones?bone(side<0?3:4):joint(side*.173,lean*.12-side*.14*si,hip+.055)
    line(g,carbon,.09,belt(-1),belt(1))
    line(g,accent,.032,belt(-1),belt(1))
    const yoke=side=>bones?bone(side<0?9:10):joint(side*.193,lean-side*.08*si,hip+.486+breath)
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
    if(playing)hands=instrument(g,w,joint,hip,lean,cam,solo)
    if(spraying)hands=extinguisher(g,rescue,joint,hip,lean)
    if(firing)hands=RocketArt.launcher(g,c,joint,hip,lean)
    if(armed)hands=CombatArt.hands(g,salvo,joint,hip,lean)
    if(theft)hands=TheftArt.hands(g,joint,hip,theft)
    if(hands)arm(-near)
    arm(near)
    const head=bones?bone(2):joint(0,lean+.052+(solo?.nod||0),hip+.792+breath-(solo?.nod||0)*.45)
    const turn=solo?(w.instrument==='guitar'?-.42*solo.level+solo.rock:solo.rock*3):0
    const face=facingVector(rot+turn,cam,pose)
    if(w.thrown)hood(g,head,face)
    else shell(g,c,head,face)
    if(playing)notes(g,w,head,k,solo)
    if(shooting)telephoto(g,joint,lean,hip+.706+breath,k,w.flash)
    if(riding&&w.horn>0){
      const [x,y]=head
      for(const sign of [-1,1])for(let i=-1;i<=1;i++){
        const a=x+sign*(.55+.12*sin(18*w.horn))
        line(g,ink,.102,[x+sign*.34,y+.115*i],[a,y+.24*i])
        line(g,'#ffdd52',.059,[x+sign*.34,y+.115*i],[a,y+.24*i])
      }
    }
    g.restore()
  }
  // AI drivers have no controllable walk state. Draw their rescue pose
  // from the same authoritative body position used by the rescuer.
  function actions(g,cars,me,time,cam){
    if(typeof Rescue==='undefined')return
    const w=me.walk,looking=w&&!w.hit&&!w.gust&&!w.camera&&!w.kart&&w.ride==null
    for(const c of cars){
      const body=c.rescue?.body
      if(body&&!c.walk&&!(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,body.s))){
        draw(g,c,time,cam,body)
      }
      if(!looking)continue
      const safe=c.rescue?.safe&&(body||c.walk&&(c.walk.jump||c.walk.safe)&&c.walk.ride==null&&!c.walk.hit)
      if(!safe&&!Rescue.eligible(c))continue
      const target=body||(safe?c.walk:c.walk?.kart?c.kart:c)
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,target.s))continue
      const center=ground(cam,point(target.s,target.t))
      if(!center||center.k<6)continue
      const {x,y,k}=center
      if(x<0||x>W||y<0||y>H+2*k)continue
      const size=min(1.35,max(.78,k/36))
      const lift=k*(safe?2.1:1.28+cam.cr*1.72)+size*(9+2*sin(time*5))
      g.save()
      g.setTransform(D*size,0,0,D*size,D*x,D*max(14,y-lift))
      g.lineCap=g.lineJoin='round'
      oval(g,ink,0,0,11,11)
      oval(g,safe?'#79efb1':'#ffb852',0,0,9,9)
      if(safe)line(g,ink,2.55,[-4,0],[-1,3],[4,-3])
      else{
        line(g,ink,3.4,[0,-5],[0,.5])
        oval(g,ink,0,4.24,1.65,1.65)
      }
      g.restore()
    }
  }
  // Passengers see the badge over their carrier. In the driver's view
  // keep the badge out of the racing line, especially in the cockpit.
  function passenger(g,car,guest,me,cam){
    if(!car||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,car.s))return
    const p=ground(cam,point(car.s,car.t))
    if(!p||p.x<0||p.x>W||p.y<0||p.y>H)return
    const scale=min(1.23,max(.84,W/1100)),lift=min(H*.26,p.k*(1+2.65*cam.cr))
    const direction=me===car?-1:1
    const y=p.y-direction*(lift+18*scale)
    const beside=direction<0&&(cam.onboard>.5||y>H*(H>W?.74:.84))
    const x=beside?W*.21:min(W-37*scale,max(37*scale,p.x))
    g.save()
    g.setTransform(D*scale,0,0,D*scale,D*x,D*(beside?H*.605:max(14*scale,y)))
    g.lineCap='round'
    line(g,ink,24,[-23,0],[23,0])
    if(!beside)line(g,guest.color,3,[-4,12*direction],[0,16*direction],[4,12*direction])
    g.save()
    g.scale(34,34)
    const face={x:0,y:1,toward:.7}
    shell(g,car,[-.65,0],face)
    shell(g,guest,[-.175,0],face)
    g.restore()
    g.fillStyle=white;g.font='italic 900 14px Arial';g.textAlign='center';g.textBaseline='middle'
    g.fillText('#'+guest.number,16,1,29)
    g.restore()
  }
  function brackets(g,x,y,a,b,reach,paint){
    for(const i of [-1,1])for(const j of [-1,1]){
      const u=x+a*i,v=y+b*j
      const edge=[[u-reach*i,v],[u,v],[u,v-reach*j]]
      line(g,'#061422ad',4,...edge)
      line(g,paint,2,...edge)
    }
  }
  function photo(g,cars,me,time,cam){
    for(const c of cars)if(c.walk?.ride!=null){
      passenger(g,cars.find(b=>b.id===c.walk.ride),c,me,cam)
    }
    const w=me.walk
    if(!w?.camera||w.hit||w.ride!=null)return
    g.save()
    g.setTransform(D,0,0,D,0,0)
    g.lineJoin='round'
    const portrait=H>W
    const top=portrait?min(165,H*.27):min(104,H*.23)
    const bottom=H-min(H*.31,H<541?122:162)
    const x=W*.5,y=cam.y
    const a=min(W*.443,H*.8),b=(bottom-top)*.5
    brackets(g,x,(top+bottom)*.5,a,b,min(31,b*.18),'#f2f7ffdf')
    const targets=TrackCrew.photoTargets(w,cars)
    if(!targets.length){
      // Four short lines leave the center clear as the field arrives.
      for(const sign of [-1,1]){
        line(g,white,1.6,[x+sign*6,y],[x+sign*16,y])
        line(g,white,1.6,[x,y+sign*6],[x,y+sign*16])
      }
    }
    for(const car of targets){
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,car.s))continue
      const pos=point(car.s,car.t),p=ground(cam,pos)
      if(!p)continue
      const rot=pos.a+PI/2+car.yaw+cam.rot
      const length=abs(cos(rot)),width=abs(sin(rot))
      const u=5+p.k*(length*1.08+width*2.65)
      const v=5+p.k*(cam.cr*(length*2.65+width*1.08)+cam.sr*.45)
      brackets(g,p.x,p.y-p.k*cam.sr*.45,u,v,min(16,u*.52),w.flash>0?white:'#abff54')
    }
    g.restore()
  }
  return {draw,debris,trackside,photo,actions}
})()
