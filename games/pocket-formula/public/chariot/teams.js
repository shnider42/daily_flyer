'use strict'

// All points are projected in the team's local frame (right, forward, up)
// so the harness, legs and wheels keep their parallax through a bend.
globalThis.CircusTeams = (() => {
  const { sin, cos, abs, max, min, PI, hypot } = Math
  const ink = '#23161a', hide = '#512926', bronze = '#a65724', gold = '#efac46', shine = '#ffea9e'
  // Shadow, coat, light, gloss, mane, manelight.
  const coats = [
    ['#59372f','#af532c','#da7a3b','#ffaf54','#27191a','#573029'],
    ['#815f54','#c8b59c','#f7e8cc','#fff9db','#715859','#b29077'],
    ['#17131e','#392829','#5f4440','#916357','#15121c','#483334'],
    ['#411e24','#793222','#b75429','#e38339','#27141c','#632f25'],
    ['#544342','#a48a79','#d3b899','#ffe4be','#36272f','#58474a'],
    ['#251c29','#55302a','#88503a','#c97649','#211820','#38232b']
  ]
  const stables = [[2,0,0,2],[1,1,4,1],[3,2,2,3],[0,1,1,0],[2,5,5,2],[4,3,3,4],[5,1,0,3],[0,3,0,3]]
  const skin = [['#8d4127','#d27740','#ffa35a'],['#54252a','#944529','#d97840'],['#A3462b','#ef9453','#ffc680']]

  // A small screen-space brush set. Rounded strips between projected
  // joints are also used for tapered muscle groups and billowing fabric.
  function painter(g) {
    g.lineJoin = g.lineCap = 'round'
    function line(color, w, ...points) {
      g.beginPath()
      g.moveTo(points[0].x, points[0].y)
      for (let i=1; i<points.length; i++) g.lineTo(points[i].x,points[i].y)
      g.lineWidth=max(w,.45)
      g.strokeStyle=color
      g.stroke()
    }
    function poly(color, ...points) {
      g.beginPath()
      g.moveTo(points[0].x,points[0].y)
      for (let i=1; i<points.length; i++) g.lineTo(points[i].x,points[i].y)
      g.fillStyle=color
      g.fill()
    }
    function dot(color,p,rx,ry=rx,a=0) {
      g.beginPath()
      g.ellipse(p.x,p.y,rx*p.k,ry*p.k,a,0,PI*2)
      g.fillStyle=color
      g.fill()
    }
    function form(color,a,b,r,s) {
      const dx=b.x-a.x, dy=b.y-a.y, d=hypot(dx,dy)||1
      const x=dx/d,y=dy/d, R=r*a.k,S=s*b.k
      g.beginPath()
      g.moveTo(a.x-y*R,a.y+x*R)
      g.lineTo(b.x-y*S,b.y+x*S)
      g.bezierCurveTo(b.x+(x*1.3-y)*S,b.y+(y*1.3+x)*S,b.x+(x*1.3+y)*S,b.y+(y*1.3-x)*S,b.x+y*S,b.y-x*S)
      g.lineTo(a.x+y*R,a.y-x*R)
      g.bezierCurveTo(a.x+(-x*1.3+y)*R,a.y+(-y*1.3-x)*R,a.x+(-x*1.3-y)*R,a.y+(-y*1.3+x)*R,a.x-y*R,a.y+x*R)
      g.fillStyle=color
      g.fill()
    }
    return {g, line,poly,dot,form}
  }
  const offset = (p,x,y) => ({x:p.x+p.k*x,y:p.y+p.k*y,k:p.k})
  const attached=(r,i)=>((r.horses??15)&(1<<i))!==0
  const rolling=(r,d)=>((r.wheels??3)&(d<0?1:2))!==0
  // The outside line moves inward when its outer horse breaks free.
  const rein=(r,d)=>attached(r,d<0?0:3)?1.5:attached(r,d<0?1:2)?.5:0
  const gait=(s,id,i)=>s*1.01+i*8.3+sin(i*20+id)*1.8+id*13
  // Sample the hind hooves midway through ground contact. The phase is
  // distance-based so sparse network snapshots don't make longer prints.
  function hoofprints(s,previous,id,horses,stamp){
    const travel=s-previous
    if(!(travel>0&&travel<5))return
    for(let i=0;i<4;i++)if(horses&(1<<i)){
      const phase=gait(s,id,i)+2.24-PI/2
      for(let side=-1;side<=1;side+=2){
        const angle=phase+side*.63
        const lag=(angle-2*PI*Math.floor(angle/(2*PI)))/1.01
        if(lag<travel)stamp(i-1.5+side*.185,2.73+.065*sin(id*3+i*15),lag)
      }
    }
  }
  function horseshoe(g,a,b){
    const dx=b.x-a.x,dy=b.y-a.y
    // An open heel, with the toe facing in the direction of travel.
    g.beginPath()
    g.ellipse(a.x,a.y,hypot(dx,dy),.09*a.k,Math.atan2(dy,dx),-2.17,2.17)
    g.lineWidth=max(.7,.05*a.k)
    g.stroke()
  }

  function horse(brush,p,r,i,t,side,hero) {
    const {line,poly,dot,form} = brush
    const x=i-1.5, z=3.46+.065*sin(r.id*3+i*15)
    const [dark,coat,light,gloss,mane,tuft]=coats[stables[r.id][i]]
    const speed=min(1,r.speed/12)
    const phase=gait(r.s,r.id,i)
    const lift=speed*(.09+.09*sin(phase))
    const wag=.064*sin(phase)*speed+.02*sin(t*3+i)
    const nod=.092*sin(phase+.9)*speed+.024*sin(2*t+i)
    const hip=p(x+wag,z-.54,1.27+lift)
    const chest=p(x,z+.39,1.29+lift+nod*.5)
    const poll=p(x-wag,z+1.03,2.03+lift+nod)
    const nose=p(x-wag,z+1.5,1.64+lift+nod)
    const detail=hero && hip.k>42, tiny=!hero && hip.k<86
    const flank=abs(chest.x-hip.x)>.44*hip.k
    const point=(u,v,h)=>p(x+u,z+v,h)
    const c=r.color
    // Broken four-beat pattern. The hocks fold backwards under the
    // haunch; the knees flex forwards as each foreleg recovers.
    function leg(rear,sign) {
      const a=phase+(rear?2.24:0)+sign*.63
      // Hooves travel back relative to the cart during ground contact.
      const stride=speed*cos(a), high=speed*max(0,.26-.74*sin(a))
      const u=.185*sign, b=rear?-.56:.46
      const joint=point(u,b+stride*1.04+(rear?-.17:.11),.04+.54*high)
      const knee=point(u*1.14,b+stride*.41+(rear?-.3:.08)+(rear?-.10:.28)*high,.55+.32*high+lift*.48)
      const top=point(u,b+stride*.09,.99+lift)
      const hoof=offset(joint,0,-.01)
      const shade=sign===side?coat:dark
      if(tiny){
        line(dark,hip.k*.124,top,knee,joint)
        if(hip.k>32 && sign===side) form(coat,top,knee,.152,.067)
        return
      }
      line(dark,hip.k*.115,top,knee,joint)
      form(shade,top,knee,.148,.068)
      if (sign===side) form(light,offset(top,-.065,0),offset(knee,-.032,-.04),.052,.017)
      if ((r.id+i+sign)%3===0) line('#f6d4a2',hip.k*.079,knee,joint)
      dot(ink,hoof,.106,.077)
      if(detail){
        dot('#986849',offset(hoof,-.03,-.018),.056,.021)
        line('#ffd08888',hip.k*.016,offset(knee,-.027,.064),offset(hoof,-.026,-.078))
        dot(dark,knee,.064)
        dot(shade,offset(knee,-.02,-.01),.049)
      }
    }
    function head() {
      // Poll to muzzle, with dark triangular ears silhouetted against
      // the sand and staggered bits on the outside of the bridle.
      form(dark,chest,poll,.278,.18)
      form(coat,offset(chest,-.033,-.02),offset(poll,-.02,0),.25,.14)
      form(dark,poll,nose,.178,.103)
      form(coat,offset(poll,-.02,-.02),offset(nose,-.012,-.02),.145,.094)
      dot(mane,nose,.104,.077)
      for (const d of [-1,1]){
        const ear=point(-wag+d*.14,1.07,2.3+lift+nod+.03*sin(t*3+i+d))
        const root=offset(poll,d*.085,-.06)
        poly(dark,ear,offset(root,-.066,0),offset(root,.066,0))
        if(detail) line(light,.03*hip.k,root,offset(ear,-.01,.06))
      }

      const cheek=point(-wag+.14*side,1.13,1.91+lift+nod)
      if(flank){
        line(hide,.05*hip.k,poll,cheek,nose)
        dot(ink,offset(cheek,.064*side,-.052),.038,.026)
        dot(gold,cheek,.046)
      }
      const first=point(-wag-.136,.975,2.053+lift+nod), last=point(-wag+.136,.975,2.053+lift+nod)
      line(hide,hip.k*.078,first,last)
      line(gold,hip.k*.019,first,last)
      // Stream the mane back down the neck.
      const crest=point(wag*.7,.5,1.81+lift+nod)
      form(mane,crest,poll,.113,.075)
      for(let j=0;j<4;j++) {
        const h=2.1-j*.087+lift+nod
        const curl=.05*sin(phase+j)*speed
        const a=point(-wag+j*.018,1-j*.12,h)
        poly(mane,a,point(-wag-.1+curl,.68-j*.12,h+.055+curl),offset(a,.078,.16))
        if(detail) line(tuft,.023*hip.k,a,point(-wag-.08+curl,.76-j*.12,h+.035+curl))
      }
    }

    leg(false,-side)
    leg(true,-side)
    if(!flank) leg(false,side)
    if(tiny) {
      form(dark,chest,poll,.266,.153)
      if(flank) form(coat,poll,nose,.151,.108)
      if(hip.k>17) {
        poly(dark,offset(poll,-.153,-.261),offset(poll,-.048,-.106),offset(poll,.07,-.106),offset(poll,.153,-.261),offset(poll,.13,.013),offset(poll,-.13,.013))
        line(gold,.035*hip.k,offset(poll,-.141,.035),offset(poll,.141,.035))
      }
      if(hip.k>42){
        form(mane,offset(poll,-.064,-.064),point(-.031,.391,1.61+lift),.074,.097)
        if(flank){
          dot(mane,nose,.104,.068)
          dot(ink,offset(poll,side*.072,.041),.034)
        }
      }
      form(coat,hip,chest,.372,.342)
      if(flank) leg(false,side)
      leg(true,side)
      dot(coat,hip,.36,.32)
      const a=point(-.316,-.08,1.218+lift),b=point(0,-.08,1.652+lift),e=point(.316,-.08,1.218+lift)
      const l=offset(b,-.18,.041),u=offset(b,.18,.041)
      if(hip.k>40) line(hide,.274*hip.k,a,l,b,u,e)
      line(c,.216*hip.k,a,l,b,u,e)
      if(hip.k>22) {
        line(gold,.036*hip.k,a,l,b,u,e)
        dot(light,offset(hip,-.105,-.079),.161,.118)
        if(hip.k>41) dot(light,offset(hip,.132,-.087),.133,.091)
        line(hide,.061*hip.k,offset(hip,-.33,.043),offset(hip,-.207,-.229),offset(hip,.207,-.229),offset(hip,.33,.043))
      }
      const tail=point(.194*sin(phase),-1.07-.5*speed,.43+speed*.21)
      form(mane,offset(hip,0,-.141),tail,.118,.056)
      if(hip.k>40) line(tuft,hip.k*.027,offset(hip,-.043,-.094),offset(tail,-.028,.061))
      return
    }
    head()
    form(dark,hip,chest,.391,.354)
    form(coat,offset(hip,-.013,-.042),offset(chest,-.014,-.035),.35,.325)
    form(light,offset(hip,-.09,-.16),offset(chest,-.095,-.153),.182,.148)
    if(flank) {
      leg(false,side)
      form(coat,chest,point(.205*side,.43,1.028+lift),.276,.177)
      form(light,offset(chest,-.068,-.096),point(.26*side,.42,1.14+lift),.104,.046)
    }
    // Team saddlecloth and the bronze-edged breast strap.
    for (const [v,paint,w] of [[.29,hide,.119],[-.15,c,.213]]) {
      const a=point(-.34,v,1.22+lift),b=point(-.226,v,1.58+lift),
            m=point(0,v,1.652+lift),d=point(.226,v,1.58+lift),e=point(.34,v,1.22+lift)
      line(ink,hip.k*(w+.036),a,b,m,d,e)
      line(paint,hip.k*w,a,b,m,d,e)
      line(gold,hip.k*.03,a,b,m,d,e)
      if(detail) dot(shine,side>0?d:b,.046)
    }
    leg(true,side)
    // Split croup volumes frame the tail. The darker right side remains
    // distinct on white horses and on chestnuts against the sand.
    for(const d of [-1,1]) {
      const rump=offset(hip,.151*d,0)
      const thigh=point(.178*d+wag,-.58+.11*speed*cos(phase+2.24+d*.63),.994+lift)
      form(dark,rump,thigh,.236,.151)
      form(coat,offset(rump,-.013,-.024),offset(thigh,-.015,-.027),.216,.12)
      dot(light,offset(rump,-.04,-.102),.145,.104,d*.3)
      if(detail) dot(gloss,offset(rump,-.057,-.135),.077,.028,d*.31)
    }
    const l=point(wag-.342,-.688,1.21+lift),a=offset(hip,-.207,-.233),b=offset(hip,.207,-.233),h=point(wag+.342,-.688,1.21+lift)
    line(hide,hip.k*.075,l,a,b,h)
    line(gold,hip.k*.018,l,a,b,h)
    dot(gold,a,.041)
    dot(gold,b,.041)
    if(detail) {
      for (const d of [-1,1]) {
        const m=offset(hip,d*.29,-.094)
        dot(hide,m,.053)
        dot(gold,m,.041)
        dot(shine,offset(m,-.01,-.011),.018)
        line('#fca86078',hip.k*.013,offset(hip,d*.254,.05),offset(hip,d*.226,.173),offset(hip,d*.194,.224))
      }
    }
    const sweep=.14*sin(phase-1)*speed+.089*sin(t*3+i)
    const root=offset(hip,0,-.138)
    const mid=point(wag+sweep,-1.01-.172*speed,1.07+lift+.174*speed)
    const end=point(sweep*1.96+.06*sin(phase*2),-1.17-.63*speed,.302+speed*(.368+.146*sin(phase-.67)))
    form(mane,root,mid,.075,.121)
    form(mane,mid,end,.123,.049)
    if(detail){
      form(tuft,offset(root,-.014,.025),offset(mid,-.06,0),.026,.041)
      poly(tuft,offset(mid,-.098,-.02),offset(end,-.047,.071),offset(mid,-.031,0))
      poly(mane,offset(mid,.064,-.05),offset(end,.122,.118),offset(mid,-.068,0))
      const lock=offset(end,.044*sin(i+phase),.114)
      poly(tuft,offset(mid,.046,-.024),lock,offset(mid,.079,.041))
      line(mane,.029*hip.k,offset(mid,.127,-.039),offset(end,.112,-.061),offset(lock,.102,0))
      dot(c,offset(root,0,.04),.082,.038)
      dot(gold,offset(root,0,.055),.064,.014)
    }
  }

  function wheel(brush,p,r,sign,spin,lift,broken=false) {
    const {line,form,dot,g}=brush
    const warp=broken ? .9 : (1-min(1,r.hp/55))*.18*sin(spin)
    const cx=sign*1.068, cy=broken ? .66 : .08, h=.637+lift
    const hub=p(cx,cy,h)
    const face=p(cx+sign*.08,cy,h)
    const high=p(cx+warp,cy,h+.646),front=p(cx,cy+.646,h)
    // Project the rim as an ellipse. Build the wheel in its own plane,
    // keeping the axle thickness visible when viewed almost end-on.
    const ux=front.x-hub.x, uy=front.y-hub.y
    const vx=high.x-hub.x, vy=high.y-hub.y
    const depth=sign*(hub.k>face.k?-1:1)
    const inner=p(cx-depth*.084,cy,h),outer=p(cx+depth*.084,cy,h)
    function ring(center,color,width,rad){
      g.save()
      g.translate(center.x,center.y)
      g.transform(ux,uy,vx,vy,0,0)
      g.lineWidth=width
      g.strokeStyle=color
      g.beginPath()
      g.arc(0,0,rad,0,PI*2)
      g.stroke()
      g.restore()
    }
    if(hub.k>14){
      ring(inner,ink,.173,.92)
      g.strokeStyle=hide
      g.lineWidth=max(1,.16*hub.k)
      g.beginPath()
      const back=outer.x>inner.x?-1:1
      const angle=Math.atan2(-uy,vy)
      for(let j=0;j<=15;j++){
        const a=angle+PI*j/15
        const u=back*cos(a)*.905,v=back*sin(a)*.905
        const x=(inner.x+outer.x)*.5+ux*u+vx*v,y=(inner.y+outer.y)*.5+uy*u+vy*v
        if(j===0) g.moveTo(x,y)
        else g.lineTo(x,y)
      }
      g.stroke()
      // Two edge highlights along the iron running band.
      ring(hub,'#301f23',.08,.965)
      const spokes=hub.k>72?10:6
      for(let i=0;i<spokes;i++){
        if(broken && (i===1 || i===3)) continue
        const a=spin+2*PI*i/spokes
        const to={x:hub.x+ux*.907*cos(a)+vx*.907*sin(a),y:hub.y+uy*.907*cos(a)+vy*.907*sin(a),k:hub.k}
        line('#45251c',.068*hub.k,hub,to)
        if(hub.k>56) line(i%2?bronze:gold,.028*hub.k,hub,to)
      }
    }
    ring(outer,ink,.198,.91)
    ring(outer,bronze,.123,.91)
    ring(outer,gold,.036,.875)
    form(ink,inner,outer,.167,.154)
    const boss=p(cx+depth*.207,cy,h)
    form(bronze,outer,boss,.14,.101)
    dot(gold,boss,.085,.096)
    dot(shine,offset(boss,-.025,-.032),.037)
  }

  function box(brush,p,r,roll,broken=false){
    const {line,poly,dot}=brush
    const plank=(x,z,h)=>p(x,z,h+x*roll)
    const rear=broken?-.84:-.59
    const a=plank(-.84,rear,.53),b=plank(.84,-.59,.53),c=plank(.82,.76,.53),d=plank(-.82,.76,.53)
    line(ink,a.k*.161,plank(-1.172,.08,.61),plank(1.172,.08,.61))
    poly('#4d2b22',a,b,c,d)
    for(let i=-3;i<=3;i++) line('#291b20',a.k*.017,plank(.213*i,-.56,.53),plank(.213*i,.74,.53))
    if(a.k>64) {
      for(let i=-3;i<=3;i++) {
        const x=.213*i
        line('#996149',a.k*.012,plank(x+.018,-.56,.53),plank(x+.018,.74,.53))
        line('#361d1e',a.k*.009,plank(x-.064,-.45,.53),plank(x-.047,.03,.53),plank(x-.059,.41,.53))
      }
      poly('#170f1d78',plank(-.42,.19,.531),plank(.36,.44,.531),plank(.72,.03,.531),plank(.51,-.39,.531),plank(-.27,-.47,.531))
    }
    const f=plank(-.82,.74,1.43),h=plank(.82,.74,broken ? .85 : 1.43)
    poly(hide,c,d,f,h)
    line(gold,a.k*.096,f,h)
    if(a.k>60 && !broken) {
      const strip=(u,v)=>plank(u,.73,v)
      poly('#170f1d64',c,d,strip(-.81,.664),strip(.81,.784))
      for(let i=-3;i<=3;i++) {
        line('#2f1c1f',a.k*.018,strip(i*.214,.561),strip(i*.214,1.38))
        dot(bronze,strip((i+.32)*.214,1.305),.026)
      }
      line('#ffcc73',a.k*.014,strip(-.812,1.422),strip(.812,1.422))
      line('#2d171a',a.k*.042,strip(-.812,1.226),strip(.812,1.226))
    }
    for(const side of [-1,1]){
      const back=plank(side*.8,-.58,.528),mid=plank(side*.82,.76,.56),front=side<0?f:h
      const top=plank(side*.84,.17,broken?1.12:1.35),end=plank(side*.84,-.56,.88)
      poly(ink,back,mid,front,top,end)
      line(hide,a.k*.116,back,end,top,front,mid)
      poly(r.color,plank(side*.84,-.43,.61),plank(side*.84,.62,.61),plank(side*.84,.62,1.32),top,plank(side*.84,-.43,.88))
      poly('#36191fa6',back,mid,top,end)
      line(gold,a.k*.056,back,end,top,front,mid,back)
      line(shine,a.k*.022,end,top,front)
      dot(gold,end,.071)
      dot(shine,offset(end,-.014,-.017),.039)
    }
    line(ink,a.k*.21,a,b)
    line(hide,a.k*.14,a,b)
    line(gold,a.k*.036,offset(a,0,-.052),offset(b,0,-.052))
    if(a.k>68) for(let i=-3;i<=3;i+=2) dot(bronze,plank(.254*i,-.586,.53),.028)
    if(r.hp<58 || broken){
      const m=plank(-.224,rear,.53)
      line(ink,a.k*.041,offset(m,-.21,-.1),m,offset(m,-.025,.069),offset(m,.07,.13))
      line('#ce7944',a.k*.019,offset(m,-.235,-.09),offset(m,-.02,0))
    }
  }

  function helmet(brush,center,color,yaw,sway,tilt) {
    const {dot,poly,line,form}=brush
    const C=(x,y)=>offset(center,x-tilt*y,y)
    const k=center.k
    dot(ink,center,.181,.195)
    dot(bronze,C(-.003,-.014),.17,.161)
    dot(gold,C(-.045,-.056),.12,.102)
    dot(shine,C(-.095,-.08),.051,.033,-.71)
    poly(hide,C(-.162,.009),C(.162,.009),C(.207,.136),C(.08,.172),C(-.145,.156),C(-.206,.136))
    line(bronze,k*.058,C(-.161,.043),C(0,.066),C(.168,.043))
    line(gold,k*.025,C(-.175,.018),C(0,.046),C(.175,.018))
    line(gold,k*.021,C(-.201,.141),C(0,.16),C(.201,.141))
    if(k>25) for (const d of [-1,1]) dot(shine,C(d*.13,.09),.019)
    // A compact horsehair crest follows the driver's head, bending under
    // acceleration rather than rotating with the wheels.
    if(abs(yaw)>.40) {
      const d=Math.sign(yaw)
      poly(ink,C(.042*d,-.034),C(.18*d,-.008),C(.234*d,.093),C(.174*d,.163),C(-.04*d,.112))
      poly('#b2663a',C(.098*d,-.005),C(.167*d,-.012),C(.218*d,.09),C(.169*d,.095),C(.164*d,.14),C(.082*d,.143))
      line(ink,.019*k,C(.131*d,.012),C(.172*d,.032))
      line(gold,.062*k,C(.05*d,-.002),C(.016*d,.112),C(.067*d,.14))
    }
    const tail=C(-.273*yaw+sway,-.104),crown=C(.015*yaw,-.274),fore=C(.17*yaw,-.222)
    form(ink,crown,tail,.084,.053)
    form(ink,crown,fore,.089,.076)
    form(color,crown,tail,.075,.033)
    form(color,crown,fore,.078,.061)
    if(k>54) for(let i=0;i<6;i++){
      const f=i/6
      line('#30091d69',k*.016,C((f-.5)*.152,-.331+.066*abs(f-.5)),C((f-.5)*.095,-.24))
    }
    line('#ffeca97a',k*.023,fore,C(.04*yaw,-.325),C(-.17*yaw+sway*.5,-.235))
    line(gold,k*.04,C(.045*yaw,-.195),C(-.02*yaw,-.086),C(-.108*yaw+sway*.45,.013))
  }

  function driver(brush,p,r,t,roll,side,blood) {
    const {dot,line,form,poly}=brush
    const [shadow,skinMid,light]=skin[r.id%3]
    const speed=min(1,r.speed/15), hit=r.bash||0
    const lean=.017*(r.vx||0)+.272*hit+.016*sin(4*t)
    const crouch=speed*.112+.045*abs(hit)+speed*.021*sin(r.s*2)
    const height=2.102-crouch
    const lunge=.128*speed+.052*abs(hit)
    const head=p(lean,lunge,height)
    const waist=p(.25*lean,-.092,1.337-crouch)
    const shoulder=p(.819*lean,lunge,1.804-crouch)
    const k=head.k
    const yaw=max(-1,min(1,(p(0,1,1.65).x-p(0,0,1.65).x)/k))
    // Braced stance. Outer hand reaches high during a shoulder check.
    for (const d of [-side,side]){
      const foot=p(d*.325,-.192*d,.603+roll*d*.325)
      const knee=p(d*.304+lean*.39,.069-.171*d,.928-crouch*.37)
      const hip=offset(waist,.14*d,0)
      form(shadow,hip,knee,.155,.105)
      form(skinMid,knee,foot,.093,.063)
      form(hide,knee,foot,.085,.076)
      dot(ink,foot,.097,.076)
      line(gold,k*.022,offset(knee,-.078,.027),offset(knee,.08,.027))
      if(k>60) {
        for(let i=0;i<3;i++){
          const mid={x:foot.x*.75+knee.x*.25,y:foot.y*.75+knee.y*.25,k}
          line(bronze,k*.016,offset(mid,-.071,-.04*i),offset(mid,.069,.024-.04*i))
        }
        dot(hide,offset(foot,-.022,-.016),.058,.034)
      }
    }
    function armAndReins(d) {
      const hand=p(d*(.416+.371*max(0,d*hit))+lean,.611-.24*d*hit,1.476-crouch+.331*max(0,d*hit))
      const elbow=p(d*(.456+.169*max(0,d*hit))+.75*lean,-.039,1.47-crouch+d*hit*.116)
      const arm=p(.819*lean+d*.274,lunge-.053,1.765-crouch-d*lean*.43)
      form(shadow,elbow,hand,.093,.069)
      form(light,offset(elbow,-.015,-.028),offset(hand,-.017,-.024),.053,.036)
      form(shadow,arm,elbow,.121,.084)
      form(skinMid,offset(arm,-.017,-.018),offset(elbow,-.011,-.017),.093,.059)
      form(light,offset(arm,-.052,.031),offset(elbow,-.035,-.043),.036,.017)
      form(hide,arm,offset(shoulder,.152*d,0),.134,.14)
      form(r.color,offset(arm,-.01,-.03),offset(shoulder,.14*d,-.052),.098,.098)
      dot(gold,offset(arm,d*.029,-.039),.036)
      dot(hide,hand,.08)
      if(k>56){
        line(bronze,.038*k,offset(elbow,-.062,-.047),offset(elbow,.069,-.026))
        line(gold,.015*k,offset(elbow,-.065,-.058),offset(elbow,.067,-.037))
        line('#6c291c',.022*k,offset(arm,-.107,.027),offset(arm,.092,.074))
      }
      dot(gold,offset(hand,-.019,-.017),.036)
      for(let n=0;n<2;n++){
        if(!attached(r,d<0?1-n:2+n))continue
        const bit=p(d*(n+.5),4.61,1.868+.089*speed*sin(r.s*1.01+n*1.83))
        const low=p(d*(.4+n*.43)+lean*.33,2,1.38-crouch+.12*hit*d+.045*sin(t*14+n*2.18+d))
        line(ink,.029*k,hand,low,bit)
        if(k>26) line('#ba7145',.009*k,hand,low,bit)
      }
    }
    armAndReins(-side)
    if(abs(yaw)<=.44) armAndReins(side)
    for(let i=-3;i<=3;i++){
      const x=.079*i
      const top=offset(waist,x*.76,0), hem=offset(waist,x*1.22,.296+.035*sin(17*t+i)*speed)
      form(i%2?hide:bronze,top,hem,.043,.056)
      dot(gold,hem,.018)
    }
    form(ink,shoulder,waist,.291,.218)
    form(hide,offset(shoulder,-.02,0),offset(waist,-.02,0),.253,.182)
    line(gold,k*.054,offset(waist,-.209,-.022),waist,offset(waist,.208,-.022))
    // Team mantle. Fold creases and its gilded border deform independently.
    const sways=-lean*.552+.072*sin(t*13)*speed
    const hem=(x,edge)=>p(x*1.23+sways,-.258-.424*speed-.1*sin(t*11+x*9)*speed,1.149+edge+.243*speed+.069*speed*sin(t*15+x*14))
    const a=p(.819*lean-.245,lunge-.10,1.86-crouch+lean*.43),b=p(.819*lean+.245,lunge-.10,1.86-crouch-lean*.43)
    const c=hem(.26,0),d=hem(.13,0),e=hem(0,-.055),f=hem(-.14,0),h=hem(-.26,0)
    poly(r.color,a,b,c,d,e,f,h)
    poly('#260d1e73',b,c,d,offset(shoulder,.095,.009),e,f,offset(shoulder,-.096,-.021),h,a)
    poly('#ffcc733f',a,offset(shoulder,-.082,-.046),f,h)
    line(gold,k*.024,h,f,e,d,c)
    if(k>58 && abs(yaw)<.72){
      const m=offset(shoulder,0,-.062)
      line('#fff2b653',k*.016,offset(a,.033,.104),m,offset(b,-.043,.081))
      line('#3c11224a',k*.019,offset(a,.039,.139),offset(m,0,.029),offset(b,-.049,.118))
      poly('#fee4a145',offset(m,-.038,.073),offset(e,-.017,-.04),offset(e,.051,-.06))
      poly('#2a0c223f',offset(a,.04,.091),offset(h,.069,-.052),offset(f,-.107,-.071))
      if(blood && r.hp<60) {
        const side=r.id%2?1:-1
        const stain=offset(shoulder,.176*side,.228)
        dot('#631423bd',stain,.068,.086)
        line('#6f1821',k*.023,stain,offset(stain,-.026,.141))
        if(r.hp<34) for(let j=1;j<7;j++) {
          dot('#68101dd6',offset(stain,.087*sin(j*8),.146*cos(j*2)),.012+j*.002,.01+j*.003)
        }
      }
    }
    if(k>25 && abs(yaw)<.72){
      const m=offset(shoulder,.14*sways,.18)
      dot(gold,m,.075)
      dot(hide,m,.043)
      for(const sign of [-1,1]){
        const u=offset(m,.055*sign,-.014)
        poly(shine,u,offset(m,sign*.212,-.082),offset(m,sign*.16,-.002),offset(m,sign*.082,.027))
        poly(gold,offset(m,sign*.072,.024),offset(m,sign*.157,.019),offset(m,sign*.078,.072))
      }
    }
    if(abs(yaw)>.44) armAndReins(side)
    dot(shadow,offset(head,0,.174),.111,.073)
    helmet(brush,head,r.color,yaw,.052*sin(t*12)*speed,.45*lean)
  }

  function draw(g,r,p,time,hero=false,blood=false) {
    const axle=p(0,0,0), side=p(1,0,0).k>axle.k?1:-1
    g.save()
    const brush=painter(g)
    const {line,poly,form,dot}=brush
    const vacant=!!r.walk||r.retired
    const spin=r.s/.646
    const roll=.082*(r.bash||0)+.038*sin(spin)*max(0,1-r.hp/64)
    const bounce=.019*sin(spin*3)*min(1,r.speed/12)
    // Contact patches and the long shadows of the horses and driver.
    poly('#451c1f54',p(-1.17,-.57,0),p(1.2,-.57,0),p(1.8,.06,0),p(.83,1.34,0),p(-.65,1.34,0))
    for(let i=0;i<4;i++){
      if(!attached(r,i))continue
      const x=i-1.5
      form('#481e204a',p(x,2.51,0),p(x+.43,4.72,0),.401,.298)
    }
    if(r.horses!==0){
      line(hide,axle.k*.085,p(0,.18,.71),p(0,3.81,1.252))
      line(bronze,axle.k*.038,p(0,.18,.77),p(0,3.81,1.303))
      line(hide,axle.k*.08,p(-rein(r,-1),3.81,1.252),p(rein(r,1),3.81,1.252))
      for(const d of [-1,1]){
        const span=rein(r,d)
        if(span)line(hide,axle.k*.043,p(.783*d,.52,.78),p((span+.13)*d,3.71,1.2))
      }
    }

    // Keep the followed team articulated at phone-scale resolution.
    // Rivals lose harness ornaments and spoke detail before the gait.
    for(let i=0;i<4;i++) {
      const n=side===1?i:3-i
      if(!attached(r,n))continue
      if(hero || !r.distant && axle.k>9) horse(brush,p,r,n,time,side,hero&&!r.simpleHorses)
      else if(r.distant && axle.k>5.5){
        // A moving silhouette for midfield traffic in a large mixed grid.
        // Keep the same stride phase as the articulated team when closing.
        const x=n-1.5,phase=gait(r.s,r.id,n)
        const [dark,coat,light,,mane]=coats[stables[r.id][n]]
        const lift=min(1,r.speed/12)*sin(phase),k=axle.k
        const hip=p(x,2.9,1.23+.09*lift),withers=p(x,3.86,1.42+.06*lift)
        const head=p(x,4.5,2.02+.09*lift),nose=p(x,4.98,1.66+.09*lift)
        for(const d of [-1,1]){
          line(dark,k*.15,p(x+.18*d,2.87+d*lift*.68,.08),hip,withers,p(x+.18*d,3.93-d*lift*.62,.07))
        }
        form(dark,hip,withers,.365,.35)
        form(coat,p(x,2.91,1.37+.09*lift),head,.322,.218)
        form(mane,withers,head,.11,.062)
        form(coat,head,nose,.188,.127)
        if(k>11)poly(dark,offset(head,-.16,-.23),offset(head,0,-.11),offset(head,.16,-.23),offset(head,.11,.04),offset(head,-.11,.04))
        line(light,k*.086,p(x-.21,2.76,1.46),p(x-.25,3.28,1.58))
        line(mane,k*.116,hip,p(x+.08*lift,2.36,.47))
        line(r.color,k*.183,p(x-.315,3.13,1.36),p(x,3.13,1.65),p(x+.315,3.13,1.36))
        dot(gold,p(x,3.13,1.667),.087)
      }
      else {
        const x=n-1.5
        const col=coats[stables[r.id][n]]
        form(col[0],p(x,2.54,.46),p(x,4.14,1.21),.303,.352)
        form(col[1],p(x,2.79,1.22),p(x,4.48,1.991),.354,.185)
        dot(r.color,p(x,3.13,1.56),.328,.102)
      }
    }
    if((r.wheels??3)!==3){
      // Pivot the basket about its surviving hub. Do not tilt the team,
      // the forward part of the harness or the wheel contact patches.
      const road=p,tilt=r.wheels===1?1:r.wheels===2?-1:0
      const dip=tilt?.254+.019*sin(3*spin):.488
      p=(x,z,h)=>{
        const w=min(1,max(0,(3.1-z)*.5))
        return road(x+tilt*.204*(h-.61)*w,z,max(.034,h-dip*(1+x*tilt*.934)*w))
      }
      for(const d of [-1,1])if(!rolling(r,d)){
        const hub=p(d*1.131,.08,.598)
        line(ink,.122*axle.k,p(d*.67,.08,.628),hub)
        dot(bronze,hub,.114)
        if(r.speed>1)for(let i=0;i<4;i++){
          const u=(time*4.1+i*.25)%1,fan=.196+.156*i
          line(i%2?gold:shine,.046*axle.k,road(d*(1.1+fan*u),-.94*u,.193*sin(u*PI)),
            road(d*(1.1+fan*(u+.14)),-.94*u-.14,.115*sin(u*PI)))
        }
      }
    }
    if(hero || axle.k>97) {
      for(const d of [-1,1])if(rolling(r,d))line(ink,.119*axle.k,p(1.103*d,-.24,0),p(1.103*d,.31,0))
      if(rolling(r,-side))wheel(brush,p,r,-side,spin,bounce-side*roll)
      box(brush,p,r,roll,r.damagedCart)
      if(vacant){
        // The reins lie over the rail when the driver steps down.
        for(const d of [-1,1]){
          if(!rein(r,d))continue
          const rail=p(.58*d,.71,1.46)
          line(ink,.031*axle.k,p(.27*d,.16,.59),rail,p(.81*d,1.9,1.02),p(rein(r,d)*d,4.54,1.72))
          line(gold,.018*axle.k,p(.58*d,.65,1.31),rail,p(.63*d,.84,1.34))
        }
      }else driver(brush,p,r,time,roll,side,blood)
      if(rolling(r,side))wheel(brush,p,r,side,spin,bounce+side*roll,r.damagedCart)
    }else if(axle.k>9){
      const k=axle.k
      const seat=p(0,.07,1.05),back=p(.16*r.bash,.04,1.67)
      const a=p(-.84,r.damagedCart?-.84:-.54,.52),b=p(.84,-.54,.52)
      const c=p(.84,.71,r.damagedCart?.85:1.41),e=p(-.84,.71,1.41)
      poly(hide,a,b,c,e)
      if(k>37) {
        const u=p(-.84,.71,.53),v=p(.84,.71,.53)
        poly('#3a2120',a,b,v,u)
        line('#723926',.036*k,p(-.442,.71,.53),p(-.442,-.54,.53))
        line('#723926',.036*k,p(.442,.71,.53),p(.442,-.54,.53))
        line(gold,.061*k,e,c)
      }
      line(gold,.056*k,a,e,c,b)
      line(ink,.183*k,a,b)
      line(bronze,.077*k,a,b)
      for (const d of [-1,1]) if(rolling(r,d)){
        const center=p(d*1.06,.08,.65)
        const dx=abs(p(d*1.06,.7,.65).x-center.x)
        dot(ink,center,.116+dx/k,.623)
        dot(bronze,center,.066+dx/k,.527)
        if(k>26){
          dot(ink,center,.036+dx/k,.409)
          const dy=sin(spin)*.468,du=cos(spin)*dx/k*.81
          line(gold,k*.045,offset(center,du,dy),offset(center,-du,-dy))
        }
        dot(gold,center,.126)
      }
      for(const d of [-1,1]){
        const span=rein(r,d)
        if(vacant){
          if(span)line(ink,.034*k,p(.36*d,.04,.64),p(.58*d,.71,1.46),p(.81*d,1.9,1.02),p(span*d,4.54,1.72))
          continue
        }
        const elbow=p(.454*d+.173*r.bash,.018,1.476)
        const hand=p(.363*d+.236*r.bash,.54,1.58+.21*d*r.bash)
        if(span)line(hide,.026*k,hand,p(span*d,4.46,1.71))
        line('#ca7044',k*.139,back,elbow,hand)
        const foot=p(.312*d,-.071*d,.664)
        line(ink,k*.172,p(.142*d,0,1.243),foot)
        if(k>31) line(bronze,k*.051,offset(foot,-.074,-.153),offset(foot,.074,-.153))
      }
      if(vacant){g.restore();return}
      form(ink,seat,back,.21,.312)
      const left=p(-.326,-.48,1.21),right=p(.326,-.48,1.21),mid=p(0,-.49,1.131+.059*sin(time*13))
      poly(r.color,offset(back,-.253,-.082),offset(back,.253,-.082),right,mid,left)
      poly('#2a121462',offset(back,.127,-.079),right,mid)
      line(gold,.025*k,left,mid,right)
      line(gold,.048*k,offset(back,-.2,.092),offset(back,0,.157),offset(back,.2,.092))
      if(k>37) {
        dot(gold,offset(back,0,.136),.08)
        dot(hide,offset(back,0,.136),.039)
      }
      const head=p(.272*r.bash,.13,2.007)
      dot(ink,head,.195,.201)
      dot(bronze,head,.173,.176)
      dot(gold,offset(head,-.028,-.041),.128,.114)
      line(hide,.042*k,offset(head,-.177,.062),offset(head,.177,.062))
      dot(r.color,offset(head,0,-.214),.081,.11)
    }else{
      line(ink,axle.k*.91,p(rolling(r,-1)?-1:-.61,0,.58),p(rolling(r,1)?1:.61,0,.58))
      if(!vacant){
        form(r.color,p(0,0,.717),p(0,0,1.75),.454,.348)
        dot(gold,p(0,0,2.112),.242)
      }
    }
    g.restore()
  }

  // Driver on foot. The projector is rotated into the runner's heading.
  // The footfall phase comes from the distance the simulation actually ran.
  function runner(g,r,p,time,hero,blood,ejected=false){
    g.save()
    const brush=painter(g),{dot,line,poly,form}=brush
    const w=r.walk, origin=p(0,0,0), k=origin.k
    const [shade,flesh,sun]=skin[r.id%3]
    const phase=w.stride, pace=min(1,hypot(w.vx,w.vy)/6.4)
    const roll=w.roll>0?1-min(w.roll/CircusRace.ROLL_TIME,1):0
    const down=min(1,w.stun/.43), rise=sin(down*PI)
    const fall=w.stun>0?min(1,max(0,(w.stun-.43)/(ejected?.97:.47))):0
    const tuck=sin(roll*PI), gait=pace*(1-down)*(1-tuck)
    const spin=2*PI*roll + down*PI*(.49+(ejected?2.12:.59)*fall*fall)
    const ct=cos(spin),st=sin(spin)
    const air=(ejected?1.94:.49)*fall*(2-fall)
    const bob=gait*.072*sin(phase)**2
    const pivot=.89+.012*sin(time*3)-.11*gait+bob-.46*tuck-.675*down-.27*rise+air
    const tilt=.15*gait+.41*tuck+.43*rise
    const twist=.13*sin(phase)*gait
    const detail=hero||k>38
    // Unit vectors for painter's order, including side and front profiles.
    const front=p(0,.5,0).k>origin.k
    const side=p(.5,0,0).k>origin.k?1:-1
    const heading=max(-1,min(1,(p(0,.5,0).x-origin.x)*2/k))
    const project=(x,z,y)=>p(x,z*ct+y*st,max(.045,pivot+y*ct-z*st))
    const point=(x,z,y)=>project(x,z+y*tilt,y)
    const hip=project(0,0,.02), chest=point(0,0,.5-tuck*.14),head=point(0,.047+.16*tuck,.722-.26*tuck)
    dot('#461d1d54',origin,.395+.39*down,.154+.13*down)
    form('#471b1c38',origin,offset(origin,.49-.31*down,-.076),.225,.133)
    if(blood&&down&&air<.2)dot('#7a1e19bc',offset(origin,.15,-.01),.25*down,.063*down)
    function leg(d){
      const z=.534*d*sin(phase)*gait
      const kick=max(0,d*cos(phase))*(.17+.28*pace)*gait
      const x=.143*d
      const base=project(x,d*twist*.37,0)
      const ankleZ=z-.13*kick-tuck*.36-.14*rise
      const ankleY=(.086-pivot+kick)*(1-max(tuck,down,rise))-.23*tuck-.78*down-.26*rise
      // Solve the two-segment leg in its plane. A planted ankle stays on
      // the ground as the hip rises, with the forward bend at the knee.
      const dz=ankleZ-d*twist*.37
      const distance=max(.001,hypot(dz,ankleY))
      const bend=Math.sqrt(max(0,.437**2-(distance*.5)**2))/distance
      const knee=project(x*1.17,(ankleZ+d*twist*.37)*.5-ankleY*bend,ankleY*.5+dz*bend)
      const ankle=project(x,ankleZ,ankleY)
      const toe=project(x,.16+ankleZ,ankleY-.036-kick*.32)
      form(ink,base,knee,.14,.087)
      form(flesh,base,knee,.116,.074)
      form(ink,knee,ankle,.089,.059)
      form(hide,knee,ankle,.071,.047)
      form(ink,ankle,toe,.079,.067)
      if(detail){
        form(bronze,offset(knee,-.012,.025),offset(ankle,-.012,-.026),.054,.022)
        dot(gold,knee,.086,.034)
        dot(gold,ankle,.061,.026)
        line(bronze,k*.033,ankle,toe)
        const flap=project(d*.105,.04,-.19+kick*.13)
        form(hide,base,flap,.113,.092)
        dot(gold,flap,.052,.021)
      }
    }
    function arm(d){
      const swing=d*sin(phase)*gait
      const reach=.22*down+.094*rise
      const cap=point(d*.239,-d*twist,.493-.12*tuck)
      const elbow=point(d*(.316+reach),-.04-.26*swing-.05*tuck,.185+.134*abs(swing)+.12*down)
      const hand=point(d*(.239+reach+.048*swing),.095+.188*gait-.246*swing+.11*tuck,.012+.292*gait-.14*swing+.38*tuck+.47*down)
      form(shade,cap,elbow,.098,.074)
      form(shade,elbow,hand,.079,.058)
      if(detail){
        form(flesh,offset(cap,-.013,0),offset(elbow,-.017,0),.074,.052)
        line(sun,k*.026,offset(cap,-.045,.021),offset(elbow,-.041,.015))
        form(bronze,offset(elbow,-.009,-.012),offset(hand,-.009,0),.055,.043)
        dot(gold,elbow,.056,.025)
      }
      dot(hide,hand,.075,.077)
      dot(ink,cap,.134,.116)
      dot(r.color,offset(cap,0,-.015),.115,.094)
      dot(gold,offset(cap,-.011,.038),.102,.023)
      dot(shine,offset(cap,-.026,-.056),.04,.019)
    }
    leg(-side);leg(side)
    arm(-side)
    if(abs(heading)<.42&&!front)arm(side)
    form(ink,chest,hip,.259,.192)
    form(hide,offset(chest,-.011,0),offset(hip,-.011,0),.23,.164)
    const belt=d=>point(d*.185,d*twist*.3,.11)
    line(gold,k*.054,belt(-1),belt(1))
    if(front){
      form(bronze,point(0,.133,.465),point(0,.114,.229),.186,.151)
      if(detail){
        for(let j=0;j<4;j++){
          const h=.204+j*.067
          line(hide,k*.017,point(-.15,.14,h),point(0,.18,h-.046),point(.15,.14,h))
        }
        dot(gold,point(0,.19,.11),.053)
      }
    }
    // Live cape folds and the winged sun match the mounted team livery.
    const flap=(x,z,h)=>point(x,z-x*twist*2,h)
    const hem=x=>flap(x,-.207-.313*gait+.055*sin(time*17+x*12)*gait,.018+.22*gait+.071*abs(x)+.04*cos(phase*2+x*8)*gait)
    const a=flap(-.234,-.104,.51),b=flap(.234,-.104,.51)
    const c=hem(.27),d=hem(.12),e=hem(0),f=hem(-.12),h=hem(-.27)
    if(!front||abs(heading)>.79){
      poly(r.color,a,b,c,d,e,f,h)
      poly('#4c161f72',c,d,flap(.077,-.14,.47),e,f,flap(-.126,-.1,.42),h)
      line(gold,.025*k,h,f,e,d,c)
      if(detail&&!front){
        const sun=flap(0,-.188,.358)
        dot(gold,sun,.062);dot(hide,sun,.033)
        for(const m of [-1,1])
          poly(shine,offset(sun,m*.026,-.009),offset(sun,m*.17,-.057),offset(sun,m*.106,.02),offset(sun,m*.052,.041))
        if(blood&&(r.broken||r.hp<40))dot('#75131bb5',flap(-.169,-.17,.293),.048,.072)
      }
    }
    if(abs(heading)>=.42||front)arm(side)
    if(detail){
      helmet(brush,head,r.color,heading,.028*sin(phase*2)*pace,.083*twist)
      if(front&&abs(heading)<.78){
        const face=(x,y)=>offset(head,x+.078*heading,y)
        poly(shade,face(-.109,-.01),face(.109,-.01),face(.086,.125),face(0,.178),face(-.086,.125))
        poly(flesh,face(-.064,.063),face(.052,.056),face(.061,.113),face(-.027,.146))
        line(ink,.028*k,face(-.092,.033),face(.09,.033))
        line(gold,.036*k,face(0,-.014),face(.004,.076))
        line(gold,.028*k,face(-.14,-.018),face(.129,-.018))
      }
    }else{
      dot(bronze,head,.168,.196)
      dot(gold,offset(head,-.025,-.061),.124,.106)
      dot(r.color,offset(head,0,-.218),.087,.124)
    }
    g.restore()
  }

  function wreck(g,r,p,age) {
    g.save()
    const brush=painter(g), {poly,line}=brush
    const sign=r.id%2?1:-1
    const bounce=sin(min(age,1)*PI*4)*max(0,1-age)*.334
    poly('#37161e85',p(-1.41,-.913,0),p(1.23,-.74,0),p(1.3,.91,0),p(-.913,1.35,0))
    const fallen=(x,z,h)=>p(x+.37*z,z-.45*x,max(.022,h-.29+bounce))
    box(brush,fallen,r,-.43*sign,true)
    if(rolling(r,-sign))wheel(brush,fallen,r,-sign,min(age,1.232)*8,.267,true)
    line('#27161c',p(0,0,0).k*.163,fallen(-1.11,.12,.45),fallen(.65,-.59,.63),fallen(1.43,.62,.91))
    line(bronze,p(0,0,0).k*.056,fallen(-1.11,.12,.476),fallen(.65,-.59,.677))
    g.restore()
  }

  function body(g,r,p,age,blood=false) {
    g.save()
    const brush=painter(g), {line,form,dot}=brush
    const d=r.id%2?1:-1
    const tumble=max(0,1-age/1.25), angle=9*tumble*tumble, turn=r.id*2.37+d*angle*.53
    const c=cos(turn),s=sin(turn),v=sin(angle),w=cos(angle)
    const [shadow,flesh]=skin[r.id%3]
    const place=(x,z,h)=>p(c*x-s*(w*z-v*h),s*x+c*(w*z-v*h),w*h+v*z+.143)
    const hip=place(0,-.12,0), shoulder=place(0,.34,0)
    for(const i of [-1,1]){
      const twitch=tumble*sin(age*14+i)
      const knee=place(.172*i,-.542,.07+.18*twitch)
      const toe=place(.334*i,-.987+.17*i*d,-.076+.16*twitch)
      form(hide,hip,knee,.131,.096)
      form(ink,knee,toe,.086,.065)
      form(bronze,knee,toe,.047,.032)
      dot(ink,toe,.112,.074)
      const elbow=place(.46*i,.241+.174*i*d,twitch*.32)
      const wrist=place(.701*i,.312+.292*i*d,.034+.41*twitch)
      form(shadow,shoulder,elbow,.102,.078)
      form(flesh,elbow,wrist,.072,.054)
      dot(hide,wrist,.085)
    }
    form(hide,hip,shoulder,.213,.242)
    form(r.color,hip,shoulder,.184,.216)
    line(gold,hip.k*.046,place(-.19,-.07,.18),place(.19,-.07,.18))
    dot(shadow,place(0,.62,-.013),.174,.19)
    if(tumble>.41) helmet(brush,place(0,.65,.05),r.color,d,tumble*.132,d*.25)
    else {
      dot(ink,place(0,.702,0),.159,.112)
      if(blood) dot('#76181e',place(.038*d,.55,.074),.104,.062)
    }
    g.restore()
  }
  // A broken yoke frees the team. Each pair peels away independently.
  function loose(g,r,p,time,age){
    g.save()
    const brush=painter(g)
    g.globalAlpha=max(0,min(1,(2.35-age)*1.45))
    const running={...r,speed:16,s:r.s+16*age}
    for(let i=0;i<4;i++){
      if(!attached(r,i))continue
      const spread=(i-1.5)*age*.61,lead=age*sin(r.id*8+i*11)
      const free=(x,z,h)=>p(x+spread,z+lead,h)
      const m=free(i-1.5,3.5,0)
      brush.dot('#51221d50',m,.51,.27)
      horse(brush,free,running,i,time,i<2?-1:1,false)
    }
    g.restore()
  }
  // Detached pieces in either race use their own ground-centred projector.
  function stray(g,r,p,time,index){
    g.save()
    const brush=painter(g),center=p(0,0,0)
    const local=(x,z,h)=>p(x-index+1.5,z-3.46,h)
    const side=p(1,0,0).k>center.k?1:-1
    brush.form('#30161a53',p(0,-.91,0),p(.18,1.04,0),.414,.322)
    if(center.k>6)horse(brush,local,r,index,time,side,center.k>46)
    else{
      const col=coats[stables[r.id][index]]
      brush.form(col[0],p(0,-.88,.57),p(0,.76,1.3),.304,.35)
      brush.form(col[1],p(0,-.67,1.23),p(0,1.11,2),.35,.182)
    }
    g.restore()
  }
  function detached(g,p,age,side,z=0){
    g.save()
    const brush=painter(g)
    const tilt=side*(.23*sin(age*9)+min(1,max(0,age-.75))*1.465)
    const co=cos(tilt),si=sin(tilt)
    const free=(x,y,h)=>{
      x-=side*1.068;h-=.637
      return p(x*co+h*si,y-.08,max(.024,z+.637*abs(co)+.076+co*h-si*x))
    }
    brush.dot('#2b171b65',p(0,0,0),.211+.44*abs(si),.34)
    wheel(brush,free,{hp:100},side,min(age,1.96)*19,0)
    g.restore()
  }
  return { draw, wreck, body, loose, runner, stray, detached, hoofprints, horseshoe }
})()
