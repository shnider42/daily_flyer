'use strict'

// The shared attempt clock drives both the driver's joints and the hardware.
// The tether ends at the actual cockpit, even across the start/finish seam.
const TheftArt=(()=>{
  const {min,max,sin,cos,PI}=Math
  const ink='#081526',ice='#7cfaff',gold='#ffce4e',red='#ff4a36',white='#fffede'
  // Forward offset, side offset and height of the attachment point.
  const sockets={
    formula:[-.16,.35,.85],stock:[.03,.86,1.12],chariot:[-1.69,.52,1.22],
    pod:[-1.24,.4,.93],bike:[.32,.19,.95],kart:[-.26,.48,.55],comet:[.08,.57,.89]
  }
  function vehicle(a,cars){
    const owner=cars?.find(c=>c.id===a.target)
    return a.kart?owner?.kart:owner
  }
  function pose(w,p,cars){
    const a=w.theft,b=vehicle(a,cars)
    if(!b)return
    const kind=a.kart?b.comet?'comet':'kart':b.kind
    const [front,edge,height]=sockets[kind]||sockets.formula
    const q=point(b.s,b.t),heading=q.a+(b.yaw||0),x=cos(heading),y=sin(heading)
    const dx=q.x-p.x,dy=q.y-p.y,side=dx*y-dy*x>0?edge:-edge
    const u=dx+front*x-side*y,v=dy+front*y+side*x
    const age=a.age,f=min(1,age/a.duration),pull=a.phase==='pull',take=a.phase==='take'
    const reins=kind==='chariot',cord=kind==='kart',scan=kind==='pod'||kind==='comet'
    // Plant the feet wide to pull against the tension. The two gloves
    // follow slightly different beats when winding in the reins.
    const wave=.5-.5*cos(2*PI*(pull?3*f:cord?age*1.48:age*1.11))
    const effort=pull?wave*(.7+.3*f):take?sin(PI*f):cord?wave:reins?.38*wave:0
    const lean=take?.07+.31*f:pull||cord||reins?.24-.41*effort:.235+.052*sin(8*age)
    const stance=take?.09:pull?.14+.065*effort:cord?.15+.07*effort:.115+.028*wave
    return {yaw:Math.atan2(v,u)-p.a,range:Math.hypot(u,v),height,lean,stance,kind,
      age,f,pull,take,reins,cord,scan,effort}
  }
  function line(g,color,width,...p){
    g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.moveTo(...p[0])
    for(let i=1;i<p.length;i++)g.lineTo(...p[i])
    g.stroke()
  }
  function hands(g,joint,hip,a){
    const {age,f,lean,range,height,pull,take,reins,cord,scan,effort}=a
    const grip={elbows:{}},wire=!pull&&!take
    const dash=hip+(cord?.21:reins?.39:scan?.49:.34)
    const turn=sin(9*age),flash=max(0,cos(PI*2*f*(a.kind==='stock'?8:6)))**4
    const socket=joint(0,range,height)
    for(const d of [-1,1]){
      // A running vehicle only needs a quick hand over the lip. A cold one
      // needs a sustained action, with a different rhythm for each chassis.
      const tug=pull?effort:cord&&d>0?effort:reins?.51+.31*d*turn:0
      const tap=wire&&!reins&&!cord?sin(15*age+2*d):0
      const forward=lean+(take?.28+.295*f:pull||reins||cord?.56-.3*tug:.386+.085*tap)
      const right=d*(pull?.109:reins?.234:scan?.212:.177)+.047*tap
      const up=dash+.099*tug+.069*tap+(take?.14*sin(PI*f):0)
      const hand=grip[d]=joint(right,forward,up)
      grip.elbows[d]=joint(d*(.326+.08*tug),lean+.176-.218*tug,hip+.272+.08*tug+.044*tap)
      if(take||cord&&d<0||pull&&!reins&&d<0)continue
      const tip=joint(d*(reins?.32:.06),range,height)
      const sag=scan?0:(1-effort)*min(.57,.16*range)
      const belly=joint(right*.82,(forward+range)*.5,(up+height)*.5-sag)
      const tint=reins?'#ecac58':scan?ice:pull||cord?gold:d===1?red:ice
      line(g,ink,.085,hand,belly,tip)
      line(g,tint,.041,hand,belly,tip)
      if(scan&&wire){
        const t=(age*1.72+d*.18+1)%1
        line(g,white,.073,joint(right*(1-t),forward+(range-forward)*t,up+(height-up)*t),
          joint(right*(1-t),forward+(range-forward)*(t+.044),up+(height-up)*(t+.044)))
      }
    }
    if(wire&&!reins&&!cord){
      // Fictional clip-on starter with a five-cell charge indicator.
      const box=(x,z=0)=>joint(x,lean+.449+.05*z,dash+.074*z)
      line(g,ink,.244,box(-.216),box(.216))
      line(g,scan?'#1a5687':'#5e4350',.174,box(-.193),box(.193))
      for(let i=-2;i<=2;i++)line(g,i+2<5*f?scan?ice:gold:ink,.054,box(i*.082,-.47),box(i*.082,.47))
      if(flash>.08){
        for(let j=0;j<6;j++){
          const r=.19+flash*(.21+.08*(j%3)),angle=age*3+j*PI/3
          const dx=cos(angle),dy=sin(angle)
          line(g,scan?ice:white,.056,[socket[0]+.11*dx,socket[1]+.11*dy],
            [socket[0]+r*dx,socket[1]+r*dy])
        }
      }
    }
    return grip
  }
  // A small warning over the target lets approaching drivers see a theft
  // in progress. The ring counts down to the driver change.
  function draw(g,cars,me,time,cam){
    if(!me.kind)return
    for(const c of cars){
      const a=c.walk?.theft
      if(!a||c.walk.hit||c.walk.gust)continue
      const b=vehicle(a,cars)
      if(!b||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,b.s))continue
      const q=ground(cam,point(b.s,b.t))
      if(!q||q.k<4||q.x<0||q.x>W||q.y<0||q.y>H+3*q.k)continue
      const f=min(1,a.age/a.duration),pull=a.phase==='pull',scale=max(.76,min(1.34,q.k/33))
      const color=pull?red:a.phase==='take'?ice:gold
      const lift=q.k*(1.77+1.18*cam.cr)+scale*15
      g.save()
      g.setTransform(D*scale,0,0,D*scale,D*q.x,D*max(15,q.y-lift))
      g.lineCap='round'
      g.fillStyle=ink;g.beginPath();g.arc(0,0,14,0,2*PI);g.fill()
      g.lineWidth=3;g.strokeStyle=color;g.beginPath();g.arc(0,0,11,-PI/2,2*PI*f-PI/2);g.stroke()
      if(pull){
        line(g,white,3.7,[0,-6],[0,1]);line(g,white,3.7,[0,5],[0,5.1])
        const r=18+sin(a.age*16)*2
        for(const d of [-1,1])line(g,color,2.5,[d*r,-5],[d*(r+1),0],[d*r,5])
      }else line(g,white,3, [2,-6],[-4,1],[4,-1],[-2,6])
      g.restore()
    }
  }
  return {pose,hands,draw}
})()
