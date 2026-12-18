'use strict'
// A body-mounted camera above the canopy. Keep the car's two front corners
// in frame for judging gaps and show damage on the same side as the impact.
const Onboard=(()=>{
  const {box,line,disc,poly,ellipse}=Landmark.brush(g)
  function rim(cam){
    const desert=circuit==='canyon'
    const h=H*.068
    const sky=g.createLinearGradient(0,0,0,h*2.1)
    const shades=desert?['#cb5257','#ffac65','#ffd993','#ffb56a00']:['#261940','#753155','#ff7150','#fa494500']
    for(let i=0;i<4;i++)sky.addColorStop([0,.22,.42,1][i],shades[i])
    box(0,0,W,h*2.1,sky)
    if(desert){
      const x=W*(.47+.08*sin(cam.rot)),r=min(h*.28,W*.039)
      disc(x,h*.42,r*1.35,'#fffad856');disc(x,h*.42,r,'#fff7c2')
      disc(x+2.3*r,h*.25,r*.57,'#ffd6ad')
    }else{
      for(let j=0;j<34;j++){
        const x=W*(.5+.5*sin(3.07*j+cam.rot*.12)),y=h*(.35+.31*sin(37*j))
        disc(x,y,j%3?.7:1.2,'#fbdab8')
      }
    }
    for(let layer=0;layer<2;layer++){
      const points=[]
      for(let i=0;i<=72;i++){
        const a=i/72*1.4-cam.rot+layer*.43
        const y=.21+.1*sin(14*a)+.04*sin(67*a)+.05*cos(25*a)
        const x=i*W/72
        const cut=desert?max(0,min(.38,1.2*cos(a*33)-.62)):max(0,.25*cos(a*81))
        points.push(x,h*(1-(y+cut)*(layer?.6:1)))
      }
      poly(desert?(layer?'#9a4941aa':'#c96448b5'):(layer?'#331e3ce0':'#6b2844bc'),0,h,...points,W,h)
    }
  }
  function distance(g,cam){
    const road=at(cam.s)
    if(road.tunnel||road.underpass)return
    if(circuit==='canyon'||circuit==='foundry')return rim(cam)
    const dry=circuit==='sonoma'||circuit==='laguna'||circuit==='mugello'
    const hills=circuit!=='indy'&&circuit!=='talladega'
    const skyline=H*.058
    g.save()
    const haze=g.createLinearGradient(0,0,0,H*.19)
    haze.addColorStop(0,dry?'#ffe7b8':'#e3f1f8')
    haze.addColorStop(.28,dry?'#ffebb792':'#d4e4ea84')
    haze.addColorStop(1,'#f9eace00')
    box(0,0,W,H*.19,haze)
    const sky=g.createLinearGradient(0,0,0,skyline)
    sky.addColorStop(0,dry?'#6cafd0':'#87afcc')
    sky.addColorStop(1,dry?'#f5dbb0':'#e0eced')
    box(0,0,W,skyline,sky)
    for(let layer=0;layer<2;layer++){
      const pts=[-1,skyline]
      for(let i=0;i<=88;i++){
        const a=i/88*1.5-cam.rot+layer*.39
        const h=(.46+.2*sin(12*a)+.13*sin(22*a)+.08*cos(49*a)+.025*sin(260*a))
        pts.push(i*W/88,skyline*(1-h*(hills?.89:.32)*(layer?.67:1)))
      }
      poly(dry?(layer?'#b69059':'#a3978c'):(layer?'#5e7872':'#83969f'),...pts,W,skyline)
    }
    g.restore()
  }
  function stock(c,t){
    const d=c.d,fl=d.crush[0],fr=d.crush[1]
    const tip=-106+18*(fl+fr),shift=(fl-fr)*36
    const base=c.color,trim=c.accent||'#f2f0ec'
    const skin=g.createLinearGradient(0,-130,0,0)
    skin.addColorStop(0,'#d5e6ed');skin.addColorStop(.22,base);skin.addColorStop(.87,base);skin.addColorStop(1,'#202634')
    poly('#121824',-530,25,-395,-83,-298,tip+4,0,tip-5,298,tip+4,395,-83,530,25)
    poly(skin,-520,25,-388,-81,-295,tip+6,shift,tip-2,295,tip+6,388,-81,520,25)
    for(const side of [-1,1]){
      const dent=side===1?fr:fl
      const crease=tip+10-dent*42
      g.save();g.scale(side,1)
      poly('#0a152448',166,tip+4,210,tip+8,266,8,173,10)
      poly('#ffffff75',190,tip+5,205,tip+4,252,5,231,5)
      poly('#030917',282,tip+6,307,tip+8,443,14,402,14)
      poly(trim,289,tip+6,301,tip+8,433,14,417,14)
      poly('#ffffff6e',320,tip+14,375,-79,506,16,480,15)
      line('#15202e',2,268,tip+6,380,10)
      line('#ffffff93',2,272,tip+6,384,10)
      // Hood pins, cooling louvers and buckling along the strike.
      for(let i=0;i<5;i++){
        const y=tip+16+7*i,x=100+4*i
        poly('#141a24',x,y,x+63,y,x+68,y+4,x+3,y+4)
        line('#ecf9ff9e',1,x+4,y+5,x+68,y+5)
      }
      ellipse(230,tip+24,10,5,'#111820')
      ellipse(230,tip+23,7,3,'#c4cad0')
      disc(230,tip+22,2,'#222c3b')
      if(dent>.05){
        poly(base,60,tip+20,165,crease,214,tip+2,258,crease+2,343,tip+26,237,-34)
        poly('#080c215f',54,tip+20,165,crease,144,tip+32,242,-26)
        poly('#ffffff90',214,tip+2,258,crease+2,343,tip+26,253,tip+9)
        line('#121726',2,60,tip+20,165,crease,214,tip+2,258,crease+2,342,tip+26)
      }
      g.restore()
    }
    // Team stripe and a foreshortened bonnet number.
    poly('#121a27',-93,tip+2,93,tip+2,134,18,-134,18)
    poly(trim,-86,tip+2,86,tip+2,121,18,-121,18)
    g.save();g.translate(shift*.5,tip+28);g.scale(1,.47);g.textAlign='center';g.textBaseline='middle'
    g.font='italic 900 77px Arial';g.fillStyle='#141a24';g.fillText(c.number,0,0)
    g.restore()
    if(d.engine>.42||d.heat>.52){
      const plume=clamp((max(d.engine,d.heat)-.41)*1.35,0,.75)
      for(let i=0;i<9;i++){
        const u=(t*1.4+i/9)%1
        g.globalAlpha=plume*(1-u)
        ellipse((d.frontSide||1)*(115+52*u)+sin(i+u*4)*40,tip+8-115*u,12+u*65,6+65*u,'#bec1c3')
      }
      g.globalAlpha=1
    }
    poly('#161f29',-470,2,-272,-24,0,-29,272,-24,470,2,515,55,-515,55)
    for(let i=-15;i<=15;i++)box(i*16,-21+i*i*.051,10,4,'#05090d')
  }
  function formula(c,t){
    const d=c.d,trim=c.accent||'#18242a'
    for(let side of [-1,1]){
      const i=side<0?0:1
      g.save();g.scale(side,1)
      if(d.front<1){
        poly('#121a22',30,-88,313,-86,354,-54,60,-51)
        line(c.color,7,61,-80,312,-78)
        line(trim,6,68,-62,337,-62)
      }
      line('#0c1218',16,50,-26,300,-81,80,-8)
      line('#808d98',3,50,-31,305,-86)
      if(d.tires[i]<1){
        const wear=d.tires[i],h=wear>=.75?42:0
        g.translate(305,-22+h);g.rotate(side*(c.steer||0)*.14+d.suspension[i]*.45)
        const rubber=g.createLinearGradient(-80,0,80,0)
        for(const [at,col] of [[0,'#05080c'],[.14,'#323a41'],[.48,'#1c2127'],[.88,'#151b22'],[1,'#07090a']])rubber.addColorStop(at,col)
        g.fillStyle=rubber;g.beginPath();g.roundRect(-72,-114,144,242,42);g.fill()
        ellipse(-55,4,22,97,'#0a0f18')
        const band=c.tire==='soft'?'#ff5555':c.tire==='hard'?'#eee':'#ffc842'
        for(let i=0;i<5;i++){
          const a=i*1.257+t*min(41,c.v)
          line(band,4,-55+17*cos(a),6+88*sin(a),-55+17*cos(a+.32),6+88*sin(a+.32))
        }
      }
      g.restore()
    }
    poly('#07141b',-194,18,-61,-104,61,-104,194,18)
    poly(c.color,-177,18,-55,-99,55,-99,177,18)
    poly(trim,-62,18,-24,-98,24,-98,62,18)
    for(let side of [-1,1])line('#ffffff98',5,side*55,-91,side*124,-6)
  }
  function draw(g,cam,c,t){
    g.save();g.setTransform(D,0,0,D,0,0)
    const width=min(W*1.34,H*1.04)
    const pan=angle(cam.slip-cam.look)
    const speed=clamp(c.v/80,0,1)
    const bump=sin(t*36)*(.6*speed+.8*c.d.engine)+(c.gravel?sin(t*51)*3:0)
    g.translate(W*.5+pan*W*.69,H+(bump+clamp(c.pedal||0,-1,1)*4)*width/900+(1-cam.onboard)*H*.4)
    g.rotate(-.022*(c.steer||0)*speed)
    g.scale(width/900,min(H*.0016,width/616))
    if(c.stock)stock(c,t)
    else formula(c,t)
    g.restore()
  }
  return {draw,distance}
})()
