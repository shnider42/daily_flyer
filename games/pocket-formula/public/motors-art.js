'use strict'

// The three closed-wheel classes share the road projection, wheel damage
// and rollover axes with CarArt. All coordinates below are in metres.
// X is across the axle, Y is aft, and Z is height above the contact patch.
function createMotorArt({rect,shape,line,disc,occupant,raceNumber,flightAxes,liftAircraft}) {
  const {abs,sin,cos,min,max,hypot}=Math
  const ink='#080f1b',carbon='#182231',chrome='#b6c8ce',white='#fffdf1',glass='#183650'
  const sides=[-1,1],stamps=new WeakMap()
  const span={prototype:2.5,rally:2.1,atv:1.10}
  function paint(g,c,d,t,view,x,y,roll,detail){
    const atv=c.kind==='atv',rally=c.kind==='rally'
    const color=c.color||'#e73737',trim=c.accent||white
    const length=span[c.kind],width=atv?.71:rally?.995:1.065
    const lost=d.broken||0,noFront=lost&1,noRear=lost&8
    const [fl=0,fr=0,dl=0,dr=0,rl=0,rr=0]=d.crush||[]
    const f=max(fl,fr),b=max(rl,rr)
    const braking=c.pedal<-.12&&!c.engineOff&&!d.out
    const brake=braking?'#ff862f':d.cut?'#6d1c2e':'#ed1235'
    const pitch=c.jumpPitch||0,z=c.jumpZ||0
    const {ax,ay,bx,by,zx,zy}=flightAxes({pitch},x,y,roll)
    const side=bx*zy-by*zx,aft=zx*ay-zy*ax,roof=ax*by-ay*bx
    const radius=hypot(x,y,1),q=1/(radius+1)
    const a=1+x*x*q,k=x*y*q,e=1+y*y*q
    // Shorten each end independently and tuck the struck side inward.
    // The axle, lights, spoiler and graphics travel with the folded panel.
    function p(u,v,h){
      if(f||b||dl||dr){
        const rear=v>0,w=max(0,(abs(v)/length-.27)/.73)
        const crush=rear?b:f
        u=u*(1-(u<0?dl:dr)*.29*(1-w))+(rear?rl-rr:fl-fr)*width*.38*w
        v+=(rear?-1:1)*crush*length*.41*w
        h+=.11*crush*w
      }
      return [ax*u+bx*v+zx*h,ay*u+by*v+zy*h]
    }
    function panel(fill,...xyz){
      g.fillStyle=fill;g.beginPath()
      for(let i=0;i<xyz.length;i+=3){
        const [u,v]=p(xyz[i],xyz[i+1],xyz[i+2])
        if(i)g.lineTo(u,v);else g.moveTo(u,v)
      }
      g.closePath();g.fill()
    }
    // Lift projected spheres and tubular components out of the ground
    // transform so the rider's limbs stay round even near the horizon.
    function cap(fill,r,pt){
      g.save();g.transform(a,k,k,e,...pt);disc(g,fill,0,0,r);g.restore()
    }
    function rod(fill,w,...pts){
      g.save();g.transform(a,k,k,e,0,0)
      g.strokeStyle=fill;g.lineWidth=w;g.beginPath()
      for(let i=0;i<pts.length;i++){
        const [u,v]=pts[i],xx=(e*u-k*v)/radius,yy=(a*v-k*u)/radius
        if(i)g.lineTo(xx,yy);else g.moveTo(xx,yy)
      }
      g.stroke();g.restore()
    }
    function number(u,v,h,size){
      g.save();g.transform(ax,ay,bx,by,...p(u,v,h))
      raceNumber(g,c,0,0,size);g.restore()
    }
    const front=noFront?-length*.37:-length,rear=noRear?length*.38:length
    g.save()
    g.lineCap=g.lineJoin='round'
    if(view){
      g.save()
      const light=view.cam.rot-view.rotation
      g.translate(.23*cos(light),.23*sin(light))
      g.globalAlpha*=1/(1+.48*(z+(roll?.lift||0)))
      const w=width*(atv?.71:.95)
      shape(g,'#03071870',-w*.74,front,w*.74,front,w,front+.21,w,rear-.12,w*.74,rear,-w*.74,rear,-w,rear-.12,-w,front+.21)
      g.restore()
    }
    liftAircraft(g,view,x,y,z+(roll?.lift||0))
    const center=atv?.48:rally?.71:.53
    g.translate(center*(x-zx),center*(y-zy))
    function wheel(i){
      const back=i>1,s=i%2?1:-1
      if(back?noRear:noFront)return
      const damaged=d.suspension?.[i]||0,wear=d.tires?.[i]||0
      const along=(back?1:-1)*(atv?.67:rally?1.32:1.5)
      const u=s*((atv?.54:rally?.86:.90)-.09*damaged)
      const v=along*(1-.14*damaged),r=wear===1?.09:wear>=.75?.215:atv?.35:.36
      const origin=p(u,v,r)
      if(atv){
        rod(ink,.091,p(0,v,.36),origin)
        rod(chrome,.046,p(.13*s,v,.39),origin)
        rod('#f4a927',.062,p(.19*s,v,.68),p(.41*s,v,.36))
      }
      if(wear===1){cap(chrome,.085,origin);return}
      const angle=(back?0:.46*(c.steer||0))+.61*s*damaged,co=cos(angle),si=sin(angle)
      const xx=ax*co+bx*si,xy=ay*co+by*si,tx=bx*co-ax*si,ty=by*co-ay*si
      const eye=side*co+aft*si,distance=aft*co-side*si,reach=hypot(distance,roof)||1
      const dx=r*(roof*tx-distance*zx)/reach,dy=r*(roof*ty-distance*zy)/reach
      const half=atv?(back?.174:.15):rally?.134:.16
      // Two circular end caps and the strip tangent to both sidewalls.
      const edge=eye>0?half:-half
      function hub(offset,near){
        if(abs(eye)<.02)return
        g.save();g.transform(tx,ty,zx,zy,origin[0]+offset*xx,origin[1]+offset*xy)
        disc(g,ink,0,0,r)
        if(near){
          disc(g,wear>=.75?'#e09b44':rally?white:chrome,0,0,r*(atv?.59:.77))
          disc(g,carbon,0,0,r*(atv?.47:.63))
          if(detail){
            const motion=t*(c.v||0)/r
            for(let j=0;j<6;j++){
              const theta=j*Math.PI/3+motion
              line(g,rally?white:'#758699',.037,0,0,r*.62*cos(theta),r*.62*sin(theta))
            }
          }
          disc(g,trim,0,0,.071)
        }
        g.restore()
      }
      hub(-edge,false)
      g.save();g.transform(xx,xy,dx,dy,...origin)
      rect(g,ink,-half,-1,2*half,2)
      rect(g,'#262d3b',-.82*half,-.9,1.64*half,1.69)
      if(atv&&detail){
        for(let j=0;j<6;j++){
          const v=-.85+.3*j
          line(g,'#555d65',.061,-half,v,0,v+.15,half,v)
        }
      }else rect(g,'#3e4854',-.6*half,-.82,1.2*half,.34)
      g.restore();hub(edge,true)
    }
    function underside(){
      const w=width*(atv?.35:.81),bottom=atv?.29:.16
      const a=atv?front*.75:front,b=atv?rear*.75:rear
      panel(ink,-w,a,bottom,w,a,bottom,w,b,bottom,-w,b,bottom)
      if(roof>=0)return
      panel(carbon,-.86*w,front+.2,.15,.86*w,front+.2,.15,.86*w,rear-.2,.15,-.86*w,rear-.2,.15)
      for(const s of sides){
        rod('#788594',.062,p(s*w*.68,front+.21,.14),p(s*w*.54,0,.14),p(s*w*.68,rear-.21,.14))
        if(!noRear)rod('#97765b',.083,p(s*w*.19,0,.13),p(s*w*.33,rear-.19,.13))
      }
      if(!(lost&16))panel('#454d57',-w*.44,-.43,.13,w*.44,-.43,.13,w*.44,.43,.13,-w*.44,.43,.13)
    }
    function spoiler(){
      if(noRear||d.rear>=1)return
      const v=rally?1.85:2.28,h=(rally?1.51:1.02)-.24*(d.rear||0),w=rally?.88:1.02
      for(const s of sides){
        const u=s*(rally?.56:.34)
        rod(ink,.064,p(u,v-.26,rally?1.16:.61),p(u,v,h))
        panel(carbon,u,v-.26,rally?1.23:.64,u,v-.18,h,u,v+.12,h,u,v+.03,rally?1.14:.66)
        panel(ink,w*s,v-.31,h-.19,w*s,v-.25,h+.09,w*s,v+.22,h+.09,w*s,v+.22,h-.18)
        line(g,color,.045,...p(w*s,v-.23,h+.08),...p(w*s,v+.2,h+.08))
      }
      panel(ink,-w,v-.22,h,w,v-.22,h,w,v+.18,h+.035,-w,v+.18,h+.035)
      panel(rally?color:trim,-w*.96,v-.19,h,w*.96,v-.19,h,w*.96,v-.06,h+.02,-w*.96,v-.06,h+.02)
      rod(rally?trim:color,.049,p(-w,v+.16,h+.03),p(w,v+.16,h+.03))
    }
    function shell(){
      const h=rally?.83:.62,n=rally?.78:.88
      const ns=front+.22,rs=rear-.17
      const noseH=noFront?h:rally?.71:.34
      const tailH=noRear?h:rally?.92:.61
      const sill=width*(rally?.95:.9)
      // Floor edge, lower flanks and front/rear fascias.
      for(const s of sides){
        const u=s*width,q=s*sill
        const panelLost=lost&(s<0?2:4)
        if(s*side>0){
          panel(ink,u,ns,.13,q,-.85,.13,q,.8,.13,u,rs,.13,u,rs,tailH,q,.8,h,q,-.85,h,u,ns,noseH)
          if(!panelLost){
            panel(color,q,-.87,.24,q,.82,.24,q,.82,h,q,-.87,h)
            panel(trim,q,-.83,.29,q,.56,.53,q,.86,h,q,.19,h)
            panel('#081a364e',q,-.87,.24,q,.82,.24,q,.82,.33,q,-.87,.62)
            if(detail){
              g.save();g.transform(s*bx,s*by,-zx,-zy,...p(q,-.19,.53))
              raceNumber(g,c,0,0,.45);g.restore()
            }
          }else{
            rod(chrome,.06,p(q,-.65,.31),p(q,.65,h))
            rod(chrome,.06,p(q,.65,.31),p(q,-.65,h))
          }
          if(!noFront)panel(color,u,ns,.21,u,-.93,.3,u,-.9,h,u,ns,noseH)
          if(!noRear)panel(color,u,.95,.25,u,rs,.23,u,rs,tailH,u,.85,h)
        }
        if(roof>0){
          panel(panelLost?ink:color,q,-.9,h,u,ns,noseH,u,rs,tailH,q,.9,h)
        }
      }
      if(aft<0){
        panel(ink,-n,front,.12,n,front,.12,n,front,noseH,-n,front,noseH)
        if(!noFront&&d.front<1){
          panel(color,-n,front,noseH*.69,n,front,noseH*.69,n,front,noseH,-n,front,noseH)
          rod(trim,.045,p(-n,front,.16),p(n,front,.16))
        }
      }
      if(aft>0){
        panel(ink,-width,rs,.14,width,rs,.14,width,rs,tailH,-width,rs,tailH)
        panel(carbon,-.9,rear,.14,.9,rear,.14,.9,rear,tailH,-.9,rear,tailH)
        if(!noRear){
          panel(color,-.91,rear,tailH-.22,.91,rear,tailH-.22,.91,rear,tailH,-.91,rear,tailH)
          if(rally){
            panel(color,-.85,rear,.64,.85,rear,.64,.78,rear,.35,-.78,rear,.35)
            rod('#07142a66',.09,p(-.8,rear,.36),p(.8,rear,.36))
            const pipe=p(-.56,rear,.295)
            cap(chrome,.113,pipe);cap(ink,.087,pipe)
            rod('#ff4148',.053,p(.58,rear,.4),p(.62,rear,.21),p(.55,rear,.18))
            if(detail){
              g.save();g.transform(ax,ay,-zx,-zy,...p(0,rear,.53))
              rect(g,ink,-.182,-.126,.364,.252)
              raceNumber(g,c,0,0,.23);g.restore()
            }
          }else{
            panel(ink,-.45,rear,.59,.45,rear,.59,.38,rear,.31,-.38,rear,.31)
            rod(brake,.043,p(-.38,rear,.55),p(.38,rear,.55))
            if(detail)for(let j=0;j<3;j++)rod('#394459',.021,p(-.35,rear,.48-j*.052),p(.35,rear,.48-j*.052))
          }
          for(const s of sides){
            rod(brake,braking?.128:.071,p(s*.48,rear,tailH-.13),p(s*.85,rear,tailH-.13),p(s*.92,rs,tailH-.04))
            if(braking)rod('#fff4c0',.033,p(s*.51,rear,tailH-.13),p(s*.85,rear,tailH-.13))
            if(rally){
              panel('#8c1527',.59*s,rear,.72,.59*s,rear,.9,.89*s,rear,.9,.84*s,rear,.63)
              rod(brake,.068,p(.63*s,rear,.85),p(.83*s,rear,.85),p(.81*s,rear,.71))
              if(detail)rod('#fff4c6',.026,p(.64*s,rear,.78),p(.77*s,rear,.78))
            }else if(detail){
              const exhaust=p(s*.53,rear,.29)
              cap(chrome,.086,exhaust);cap(ink,.058,exhaust)
              for(let j=0;j<3;j++){
                const u=s*(.14+j*.13)
                line(g,'#596776',.03,...p(u,rear,.38),...p(u,rear,.14))
              }
            }
          }
        }
      }
      if(roof<=0)return
      panel(color,-n,front,noseH,n,front,noseH,width,ns,noseH,sill,-.8,h,sill,.8,h,width,rs,tailH,.9,rear,tailH,-.9,rear,tailH,-width,rs,tailH,-sill,.8,h,-sill,-.8,h,-width,ns,noseH)
      for(const s of sides){
        const w=s*width
        if(!(lost&(s<0?2:4))){
          panel(s<0?'#ffffff87':'#071c4068',w,ns,noseH,w*.87,-.89,h,w*.86,.89,h,w,rs,tailH,w*.96,.86,h,w*.96,-.86,h)
          panel(trim,w*.88,-.85,h,w*.96,-.87,h,w*.95,.89,h,w*.8,.75,h)
        }
        if(!noFront){
          panel(ink,w*.51,front+.11,noseH,w*.81,front,noseH,w*.95,ns,noseH,w*.86,ns+.34,noseH+.09,w*.61,ns+.17,noseH+.04)
          rod(d.cut?'#5c6c79':'#c2faff',.078,p(w*.58,front+.13,noseH+.015),p(w*.81,front+.09,noseH+.015),p(w*.88,ns+.12,noseH+.05))
        }
        if(!noRear)rod(brake,.067,p(w*.92,rs-.18,tailH),p(w*.89,rs,tailH),p(w*.75,rear,tailH))
      }
      if(!noFront&&d.front<1)rod(ink,.096,p(-n,front,.115),p(0,front-.042,.101),p(n,front,.115))
    }
    function prototype(){
      // High wheel blisters surround a low central keel. The exposed
      // air channels converge at the base of the teardrop canopy.
      for(const s of sides){
        if(!noFront&&roof>0){
          panel(ink,.22*s,-2.18,.38,.55*s,-2.16,.42,.66*s,-1.17,.64,.85*s,-.76,.58,.36*s,-1.03,.59)
          panel(color,.51*s,-2.15,.46,.96*s,-2.2,.48,1.06*s,-1.58,.77,.96*s,-.89,.7,.66*s,-1.1,.72)
          panel(s<0?'#fff8':'#10203555',.62*s,-2.09,.5,.74*s,-2.08,.56,.88*s,-1.14,.74,.76*s,-1.18,.74)
          for(let j=0;j<3;j++){
            const v=-1.48+j*.125
            line(g,ink,.069,...p(.7*s,v,.75),...p(.95*s,v+.04,.76))
          }
          if(aft<1.4*roof)rod('#e1ffff',.047,p(.68*s,-2.14,.5),p(.89*s,-2.16,.5))
          rod(ink,.058,p(.57*s,-.69,.68),p(.87*s,-.83,.79))
          rod(ink,.116,p(.87*s,-.84,.8),p(.962*s,-.84,.8))
          rod(trim,.074,p(.87*s,-.84,.8),p(.962*s,-.84,.8))
        }
        if(!(lost&(s<0?2:4))&&roof>0){
          panel(ink,.52*s,-.65,.56,.85*s,-.46,.64,.82*s,.54,.65,.57*s,.82,.61)
          panel(trim,.64*s,.38,.65,.89*s,-.36,.66,.88*s,.72,.68,.72*s,.86,.68)
        }
        if(!noRear&&roof>0){
          panel(ink,.2*s,.54,.74,.58*s,.82,.71,.73*s,2.04,.64,.17*s,2.08,.68)
          panel(color,.47*s,.68,.71,.84*s,.64,.71,1.05*s,1.29,.79,1.02*s,2.25,.64,.74*s,2.19,.67)
          panel(trim,.77*s,.83,.73,.93*s,1.12,.78,.95*s,2.22,.67,.85*s,2.2,.68)
          if(detail)for(let j=0;j<7;j++){
            const v=1.06+j*.13
            line(g,'#61707a',.045,...p(.31*s,v,.72),...p(.53*s,v-.04,.71))
          }
        }
      }
      if(!noFront&&roof>0){
        panel(color,-.16,-2.41,.36,.16,-2.41,.36,.42,-1.04,.68,-.42,-1.04,.68)
        panel(trim,-.085,-2.41,.38,.085,-2.41,.38,.23,-1.04,.69,-.23,-1.04,.69)
        if(detail&&aft<1.8*roof)number(0,-1.63,.55,.42)
      }
      // The windshield and engine cover share a narrow roof intake.
      if(aft<.7*roof){
        panel(ink,-.57,-.74,.66,-.32,-1.09,.62,.32,-1.09,.62,.57,-.74,.66,.33,-.28,1.04,-.33,-.28,1.04)
        panel(glass,-.48,-.76,.74,-.27,-1.01,.68,.27,-1.01,.68,.48,-.76,.74,.28,-.32,1.02,-.28,-.32,1.02)
        panel('#65b6ce',-.32,-.96,.72,-.16,-.98,.71,.14,-.34,1.01,-.08,-.34,1.01)
        rod('#b5ecff',.03,p(-.06,-.98,.71),p(.21,-.33,1.02))
      }
      for(const s of sides)if(s*side>-.5*roof){
        panel(ink,.57*s,-.75,.66,.58*s,.55,.67,.29*s,.33,1.05,.33*s,-.28,1.04)
        panel('#245679',.55*s,-.62,.72,.55*s,.42,.73,.31*s,.26,1.02,.33*s,-.22,1.01)
        line(g,'#b9ebfa',.031,...p(.56*s,-.42,.73),...p(.34*s,-.09,.99))
      }
      if(aft>-.36*roof){
        panel(color,-.29,.29,1.05,.29,.29,1.05,.47,rear-.17,.69,-.47,rear-.17,.69)
        panel(trim,-.09,.32,1.06,.09,.32,1.06,.16,rear-.17,.7,-.16,rear-.17,.7)
        if(!noRear)panel(side<0?color:trim,0,.29,1.11,0,1.86,1.01,0,2.08,.68,0,1.08,.81)
      }
      if(roof>0){
        panel(color,-.33,-.28,1.04,.33,-.28,1.04,.29,.33,1.05,-.29,.33,1.05)
        panel(ink,-.15,-.17,1.08,.15,-.17,1.08,.11,.35,1.11,-.11,.35,1.11)
        line(g,trim,.062,...p(-.14,-.18,1.11),...p(.14,-.18,1.11))
      }
    }
    function hatch(){
      const end=min(1.81,rear),capY=min(1.08,end-.16)
      if(!noFront&&roof>0){
        panel(trim,-.39,-2.06,.72,-.19,-2.06,.72,.44,-.82,.85,-.05,-.82,.85)
        panel(ink,-.3,-1.67,.77,.3,-1.67,.77,.36,-1.28,.84,-.36,-1.28,.84)
        for(let j=0;j<3;j++){
          const v=-1.61+j*.127
          line(g,'#818c95',.042,...p(-.28,v,.79),...p(.28,v,.79))
        }
        // Four auxiliary spot lamps in a bar ahead of the bonnet.
        if(d.front<1)for(const u of [-.385,-.13,.13,.385]){
          const a=p(u,-2.06,.81)
          cap(ink,.135,a);cap(d.cut?'#636568':'#ffda73',.104,a)
          if(detail&&!d.cut)cap(white,.068,p(u,-2.10,.85))
        }
      }
      for(const s of sides){
        if(roof>0&&!noFront){
          panel(color,.66*s,-1.86,.79,1*s,-1.79,.78,.97*s,-.78,.86,.78*s,-.87,.86)
          line(g,'#ffffffa8',.056,...p(.78*s,-1.8,.8),...p(.88*s,-.9,.89))
          rod(ink,.071,p(.77*s,-.69,.91),p(.97*s,-.6,.96))
          rod(ink,.159,p(.97*s,-.58,.992),p(1.075*s,-.58,.992))
          rod(trim,.107,p(.97*s,-.58,1.005),p(1.075*s,-.58,1.005))
        }
        if(roof>0&&!noRear)panel(trim,.72*s,.85,.88,.89*s,.74,.87,.97*s,1.66,.93,.87*s,1.95,.91)
        if(s*side>-.36*roof){
          panel(ink,.86*s,-.97,.84,.85*s,end,.91,.65*s,capY,1.39,.64*s,-.29,1.4)
          panel(glass,.81*s,-.78,.91,.81*s,end-.15,.97,.67*s,capY-.05,1.34,.65*s,-.24,1.34)
          rod(color,.075,p(.84*s,.35,.86),p(.66*s,.34,1.38))
          if(detail)rod('#81bedc',.036,p(.79*s,-.55,.95),p(.67*s,-.18,1.28))
        }
      }
      if(aft<.7*roof){
        panel(ink,-.86,-.97,.84,.86,-.97,.84,.64,-.29,1.4,-.64,-.29,1.4)
        panel(glass,-.75,-.91,.89,.75,-.91,.89,.59,-.33,1.36,-.59,-.33,1.36)
        panel('#4687ab',-.71,-.89,.9,-.46,-.89,.9,.07,-.33,1.36,-.18,-.33,1.36)
        line(g,'#a5daef',.044,...p(-.28,-.87,.93),...p(.21,-.35,1.35))
        line(g,trim,.091,...p(-.62,-.41,1.33),...p(.62,-.41,1.33))
      }
      if(aft>-.64*roof){
        panel(ink,-.85,end,.91,.85,end,.91,.65,capY,1.39,-.65,capY,1.39)
        panel(glass,-.71,end-.06,.96,.71,end-.06,.96,.59,capY+.04,1.36,-.59,capY+.04,1.36)
        for(const s of sides)rod('#9bbacb',.045,p(-.53*s,end-.07,.97),p(.49*s,capY+.06,1.35))
      }
      if(roof>0){
        panel(color,-.64,-.29,1.4,.64,-.29,1.4,.65,capY,1.39,-.65,capY,1.39)
        panel(trim,-.58,-.28,1.41,-.2,-.28,1.41,.57,capY,1.4,-.07,capY,1.4)
        number(0,(capY+.07)*.5,1.415,.78)
        panel(ink,-.19,-.21,1.49,.19,-.21,1.49,.14,.04,1.44,-.14,.04,1.44)
        rod('#b8c2c6',.032,p(-.19,-.22,1.5),p(.19,-.22,1.5))
      }
      if(!noRear&&aft>0){
        rod('#252630',.072,p(-.83,2.1,.67),p(.83,2.1,.67))
        line(g,trim,.04,...p(-.67,2.1,.415),...p(-.28,2.1,.415))
      }
    }
    // Pocket ATV's Mesa quad. Its flared split fenders, offset muffler,
    // grab rail, number plates and peaked MX helmet follow the original
    // rig. The helmet and gloves follow separate head and bar pivots.
    function mesa(){
      const seat=occupant(c),steer=c.steer||0
      const bounce=detail&&c.v>1?.022*sin(21*t)+.014*sin(31*t):0
      const lean=steer*.196,stand=braking?.08:min(.225,z*.25)
      const hip=p(.25*lean,.21,.95+bounce+stand),neck=p(lean,-.085,1.39+bounce+stand)
      const hand=s=>p(.395*s,-.36+s*.165*steer,1.119)
      const rear=noRear?.31:.96,front=noFront?-.23:-1.03
      panel(ink,-.21,front,.36,.21,front,.36,.23,rear,.37,-.23,rear,.37)
      for(const s of sides){
        panel(carbon,.23*s,front,.36,.23*s,rear,.37,.26*s,rear,.79,.31*s,front,.79)
        rod(chrome,.046,p(.21*s,-.29,.35),p(.413*s,-.16,.32),p(.4*s,.23,.32),p(.22*s,.31,.48))
        if(detail)for(let j=0;j<5;j++)line(g,'#728598',.027,...p(s*.24,-.08,.4+j*.05),...p(s*.24,.145,.4+j*.05))
      }
      for(let i=0;i<4;i++)wheel(i)
      if(!noRear){
        rod(chrome,.166,p(.21,.29,.41),p(.262,.984,.642))
        cap(ink,.074,p(.263,1.011,.642))
      }
      for(const j of sides){
        if(j>0?noRear:noFront)continue
        rod(chrome,.051,p(-.18,j*.79,.47),p(-.255,j*1.05,.54),p(.255,j*1.05,.54),p(.18,j*.79,.47))
        for(const s of sides){
          if(lost&(s<0?2:4))continue
          panel(ink,.17*s,.26*j,.53,.67*s,.47*j,.72,.69*s,.76*j,.76,.63*s,1.02*j,.78,.32*s,1.02*j,.77)
          panel(color,.16*s,.23*j,.72,.66*s,.46*j,.82,.71*s,.73*j,.88,.61*s,1.01*j,.82,.31*s,1.01*j,.82)
          panel('#18233a',.42*s,.36*j,.79,.57*s,.47*j,.85,.62*s,.7*j,.9,.54*s,.98*j,.84,.45*s,.98*j,.84)
          line(g,white,.041,...p(.38*s,.43*j,.84),...p(.43*s,.75*j,.9),...p(.41*s,.99*j,.84))
        }
        panel(ink,-.19,j*1.02,.61,.19,j*1.02,.61,.19,j*1.02,.81,-.19,j*1.02,.81)
        if(detail&&aft*j>0){
          g.save();g.transform(j*ax,j*ay,-zx,-zy,...p(0,j*1.025,.705))
          raceNumber(g,c,0,0,.19);g.restore()
        }
      }
      panel(color,-.16,front,.81,.16,front,.81,.325,-.53,.93,.18,.08,.82,.245,rear,.83,-.245,rear,.83,-.18,.08,.82,-.325,-.53,.93)
      panel(ink,-.12,-.35,.967,.12,-.35,.967,.176,rear-.14,.93,-.176,rear-.14,.93)
      if(!noFront){
        panel('#18233a',-.12,-1.03,.83,.12,-1.03,.83,.166,-.67,.969,-.166,-.67,.969)
        for(const s of sides)rod(d.cut?'#465369':'#fff3ad',.087,p(.14*s,-1.019,.72),p(.312*s,-.967,.74))
      }
      if(!noRear){
        rod(carbon,.055,p(-.21,.69,.87),p(-.17,1.07,.883),p(.17,1.07,.883),p(.21,.69,.87))
        rod(brake,.071,p(-.13,1.01,.803),p(.13,1.01,.803))
        if(detail)for(let j=0;j<5;j++)line(g,'#515c66',.032,...p(-.137,.32+j*.077,.94),...p(.137,.32+j*.077,.94))
      }
      rod(ink,.068,p(0,-.59,.77),p(0,-.42,1.02))
      for(const s of sides){
        rod(chrome,.055,p(0,-.42,1.02),hand(s))
        rod(color,.11,p(.32*s,-.451+s*.13*steer,1.14),p(.46*s,-.445+s*.17*steer,1.14))
      }
      if(seat==='empty'||c.rescue?.safe||c.rescue?.absent||roll||d.fire)return
      for(const s of sides){
        const knee=p(s*.29,-.11,.72+stand),boot=p(.305*s,.11,.418)
        rod(ink,.217,hip,knee,boot)
        rod('#394359',.154,hip,knee)
        rod(white,.103,knee,boot)
        rod(ink,.135,boot,p(.31*s,-.069,.4))
      }
      rod(ink,.46,hip,neck)
      rod(color,.379,hip,neck)
      for(const s of sides){
        const arm=p(.201*s+lean,-.084,1.34+bounce+stand)
        const elbow=p(.423*s+lean*.59,-.038+steer*s*.12,1.16+bounce+stand*.57)
        rod(ink,.205,neck,arm,elbow,hand(s))
        rod(color,.154,neck,arm,elbow)
        rod(white,.094,elbow,hand(s))
        rod('#18233a',.109,p(.21*s+lean,.015,1.34+bounce+stand),p(.28*s+lean*.9,.018,1.292+bounce+stand))
        rod(white,.054,p(.18*s+lean,.014,1.357+bounce+stand),p(.24*s+lean*.9,.015,1.33+bounce+stand))
        cap(ink,.103,hand(s));cap(trim,.069,hand(s))
      }
      rod('#18233a',.074,p(-.155+.32*lean,.354,.991+bounce+stand),p(.155+.32*lean,.354,.991+bounce+stand))
      if(detail&&aft>.3){
        g.save();g.transform(ax,ay,bx*.5-zx,by*.5-zy,...p(.66*lean,.195,1.17+bounce+stand))
        rect(g,ink,-.15,-.13,.3,.26)
        raceNumber(g,c,0,0,.20);g.restore()
      }
      const head=p(1.12*lean,-.176,1.587+stand+bounce)
      cap(ink,.246,head);cap(white,.213,head)
      if(seat==='hood')return
      const visor=(u,v,h)=>p(1.12*lean+u,-.176+v,1.587+stand+bounce+h)
      rod(ink,.107,visor(-.19,-.04,0),visor(0,-.218,0),visor(.19,-.04,0))
      if(aft<.2)rod('#ffb626',.055,visor(-.147,-.104,.025),visor(0,-.228,.025),visor(.147,-.104,.025))
      cap(color,.169,visor(0,0,.09))
      if(aft>.2){
        rod('#18233a',.063,visor(-.168,.11,.013),visor(0,.219,.01),visor(.168,.11,.013))
        rod(white,.023,visor(-.052,.22,.012),visor(.052,.22,.012))
      }
      rod(ink,.049,visor(-.164,-.1,.082),visor(0,-.32,.12),visor(.164,-.1,.082))
      rod(trim,.052,visor(-.149,-.1,.108),visor(0,-.308,.14),visor(.149,-.1,.108))
      rod('#18233a',.052,visor(0,.19,.056),visor(0,.089,.211),visor(0,-.104,.209))
    }
    function scars(){
      if(roof<=0)return
      for(const s of sides){
        const sideHit=s<0?dl:dr
        if(sideHit>.06||lost&(s<0?2:4)){
          const u=width*s*.86,h=atv?.78:rally?.9:.63
          panel(ink,u*.74,-.48,h,u,-.59,h,u*.91,-.15,h,u,.28,h,u*.77,.37,h,u*.84,-.16,h)
          line(g,chrome,.041,...p(u,-.59,h),...p(u*.9,-.16,h),...p(u,.27,h))
        }
      }
      for(const j of sides){
        const front=j<0,dent=front?f:b,off=front?noFront:noRear
        if(dent<.03&&!off)continue
        const v=j*length*(off?.36:.86),u=off?0:width*.47*((front?fl-fr:rl-rr)>0?-1:1)
        const h=atv?.81:rally?.76:j<0?.43:.61,w=width*(off?.75:.39)
        const ridge=[...p(u-w,v,h),...p(u-.33*w,v-.12,h+.11),...p(u+.25*w,v+.08,h),...p(u+w,v-.08,h+.06)]
        shape(g,ink,...ridge,...p(u+.56*w,v-.24*j,h),...p(u-.57*w,v-.19*j,h))
        line(g,'#d4d8d5',.053,...ridge)
        line(g,'#6c747a',.077,...p(u-w*.68,v-.19*j,h),...p(u-.21*w,v-.31*j,h-.13),...p(u+w*.5,v-.17*j,h))
      }
    }
    if(atv){
      if(roof>0)underside()
      mesa()
      if(roof<=0)underside()
    }else{
      if(roof>0)underside()
      // Only expose the outside wheel face from a side angle. A near
      // wheel painted over the roof appears to climb out of its arch.
      const near=abs(side)>.43*radius?side>0?1:0:-1
      for(let i=0;i<4;i++)if(i%2!==near)wheel(i)
      const behind=aft<-.51*roof
      if(behind)spoiler()
      shell()
      if(rally)hatch();else prototype()
      if(!behind)spoiler()
      if(near>=0){wheel(near);wheel(near+2)}
      if(roof<=0)underside()
    }
    scars()
    g.restore()
  }

  // Cache only distant, grounded poses. Closer vehicles, moving riders,
  // jumps and rolling damage stay continuous. Keep one stamp per car.
  return function draw(g,c,d,t,view,x,y,roll){
    if(!view||view.center.k>18||roll||c.jumpZ||c.jumpPitch||abs(x)>1.66||abs(y)>2.7||typeof document==='undefined')
      return paint(g,c,d,t,view,x,y,roll,true)
    let stamp=stamps.get(c)
    const pose=[c.kind,c.color,c.number,c.accent,occupant(c),c.rescue?.safe,c.rescue?.absent,Math.round((c.steer||0)*2),c.pedal<-.12,
      d.tires,d.crush,d.broken,d.suspension,d.cut,d.front,d.rear,d.fire].join('|')
    if(!stamp||stamp.pose!==pose||abs(stamp.x-x)>.14||abs(stamp.y-y)>.14){
      const image=stamp?.image||document.createElement('canvas')
      if(!stamp){image.width=180;image.height=300}
      const b=image.getContext('2d')
      b.setTransform(20,0,0,20,90,150)
      b.clearRect(-4.5,-7.5,9,15)
      paint(b,c,d,t,view,x,y,null,false)
      stamp={image,pose,x,y};stamps.set(c,stamp)
    }
    g.drawImage(stamp.image,-4.5,-7.5,9,15)
  }
}
