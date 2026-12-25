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
    const dusk=circuit==='endurance',woods=circuit==='forest',mesa=circuit==='mesa'
    const dry=mesa||circuit==='sonoma'||circuit==='laguna'||circuit==='mugello'
    const hills=circuit!=='indy'&&circuit!=='talladega'
    const skyline=H*.058
    g.save()
    const haze=g.createLinearGradient(0,0,0,H*.19)
    haze.addColorStop(0,dusk?'#feb586':dry?'#ffe7b8':'#e3f1f8')
    haze.addColorStop(.28,dusk?'#d7776270':dry?'#ffebb792':'#d4e4ea84')
    haze.addColorStop(1,'#f9eace00')
    box(0,0,W,H*.19,haze)
    const sky=g.createLinearGradient(0,0,0,skyline)
    sky.addColorStop(0,dusk?'#453e77':dry?'#6cafd0':'#87afcc')
    sky.addColorStop(1,dusk?'#ff9960':dry?'#f5dbb0':'#e0eced')
    box(0,0,W,skyline,sky)
    if(dusk)disc(W*(.5+.48*sin(cam.rot)),skyline*.63,skyline*.22,'#fff6b9')
    for(let layer=0;layer<2;layer++){
      const pts=[-1,skyline]
      for(let i=0;i<=88;i++){
        const a=i/88*1.5-cam.rot+layer*.39
        const h=(.46+.2*sin(12*a)+.13*sin(22*a)+.08*cos(49*a)+.025*sin(260*a))
        const ridge=mesa?min(.68,h+.19*max(0,sin(42*a))):woods?h+(i%2?.18:.02):h
        pts.push(i*W/88,skyline*(1-ridge*(dusk?.5:hills?.89:.32)*(layer?.67:1)))
      }
      poly(dusk?(layer?'#342c48':'#71516a'):woods?(layer?'#294940':'#506e68'):mesa?(layer?'#a45135':'#d08755'):dry?(layer?'#b69059':'#a3978c'):(layer?'#5e7872':'#83969f'),...pts,W,skyline)
    }
    g.restore()
  }
  function stock(c,t){
    const d=c.d,fl=d.crush[0],fr=d.crush[1]
    const tip=-106+18*(fl+fr),shift=(fl-fr)*36
    const spec=c.livery>=100&&Roster.legend(c.livery)
    const base=c.color,trim=c.accent||'#f2f0ec'
    const skin=g.createLinearGradient(0,-130,0,0)
    skin.addColorStop(0,'#d5e6ed');skin.addColorStop(.22,base);skin.addColorStop(.87,base);skin.addColorStop(1,'#202634')
    poly('#121824',-530,25,-395,-83,-298,tip+4,0,tip-5,298,tip+4,395,-83,530,25)
    poly(skin,-520,25,-388,-81,-295,tip+6,shift,tip-2,295,tip+6,388,-81,520,25)
    if(spec&&!(d.broken&1)){
      g.save()
      g.beginPath();g.moveTo(-505,20);g.lineTo(-295,tip+6);g.lineTo(shift,tip-2)
      g.lineTo(295,tip+6);g.lineTo(505,20);g.closePath();g.clip()
      g.translate(shift,tip);g.scale(340,18-tip)
      CarArt.stockBonnet(g,spec)
      g.restore()
    }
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
      if(!spec)for(let i=0;i<5;i++){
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
    if(!spec){
      // Team stripe and a foreshortened bonnet number.
      poly('#121a27',-93,tip+2,93,tip+2,134,18,-134,18)
      poly(trim,-86,tip+2,86,tip+2,121,18,-121,18)
      g.save();g.translate(shift*.5,tip+28);g.scale(1,.47);g.textAlign='center';g.textBaseline='middle'
      g.font='italic 900 77px Arial';g.fillStyle='#141a24';g.fillText(c.number,0,0)
      g.restore()
    }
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
  // Low bonnet cameras. Angled fender tops give the driver two reference
  // points on narrow roads, even after one corner has folded back.
  function enclosed(c){
    const rally=c.kind==='rally',d=c.d,trim=c.accent||'#eff6ff',paint=c.color
    const base=rally?-82:-74,frontLost=d.broken&1
    const shift=(d.crush[0]-d.crush[1])*42
    const top=base+min(64,32*(d.crush[0]+d.crush[1]))+(frontLost?55:0)
    const skin=g.createLinearGradient(0,top,0,21)
    skin.addColorStop(0,'#d5e8eb');skin.addColorStop(.08,paint);skin.addColorStop(.8,paint);skin.addColorStop(1,'#263142')
    const w=rally?274:81
    poly('#080f1c',-520,25,-365,top+29,-w,top-4,w,top-4,365,top+29,520,25)
    poly(skin,-446,21,-w,top,w,top,446,21)
    poly(trim,-39+shift,top,39+shift,top,103,24,-103,24)
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      const dent=d.crush[s<0?0:1],peak=(rally?-85:-119)+dent*42
      if(!frontLost){
        if(rally){
          poly('#0716296e',158,top+3,220,top+8,379,14,272,14)
          poly('#ffffffad',220,top+6,248,top+6,411,16,379,14)
          for(let j=0;j<3;j++){
            const y=top+18+j*10
            poly('#071423',70,y,141+j*11,y,157+j*11,y+6,78,y+6)
            line('#eefaff99',1.6,78,y+6,155+j*11,y+6)
          }
          if(d.front<1)for(const u of [42,128]){
            // Matte lamp casings with paired mounting bolts.
            ellipse(u,top+4,39,22,'#060c16')
            ellipse(u,top+7,35,19,'#313847')
            ellipse(u,top+8,26,15,'#18212e')
            line('#c6d6de',2,u-21,top+5,u-13,top-2,u+8,top-5)
            for(const side of [-1,1])disc(u+side*28,top+8,2.5,'#a6bbc1')
          }
        }else{
          poly('#080f19',87,top+2,155,peak+29,232,peak+12,321,peak+25,493,24,192,21)
          poly('#303c4b',92,top+8,186,peak+26,129,top+18,178,8)
          poly('#081019',145,16,187,peak+17,218,peak-2,281,peak-3,322,peak+11,504,19)
          poly(skin,152,19,192,peak+18,222,peak,276,peak,317,peak+13,495,19)
          poly(trim,151,22,199,peak+18,217,peak+5,231,peak+4,219,peak+21,213,22)
          poly('#ffffff6a',263,peak+2,280,peak+3,449,17,395,22)
          poly('#001b3f5e',287,peak+4,315,peak+15,497,21,444,23)
          for(let j=0;j<4;j++){
            const y=peak+24+12*j
            poly('#071526',229+j*3,y,291+j*14,y,300+j*15,y+6,232+j*3,y+6)
            line('#ffffff9e',1.6,232+j*3,y+7,300+j*15,y+7)
          }
        }
        if(dent>.04){
          const fold=peak-17*dent
          poly('#121928ac',142,top+18,233,fold,228,top+37,346,-9,272,-21)
          line('#e0ecea',3,142,top+18,233,fold,228,top+37,346,-9)
        }
      }else{
        poly('#121929',55,6,127,-31,169,-19,213,-40,264,-21,354,-25,390,12)
        line('#8fa4b3',5,49,6,127,-31,169,-19,213,-40,264,-21,354,-25)
      }
      g.restore()
    }
    poly('#101826',-469,5,-264,-12,0,-17,264,-12,469,5,504,40,-504,40)
    line('#121923',6,-108,-4,36,-28,175,-31)
    line('#657788',1.5,32,-31,175,-34)
    if(!rally&&!frontLost){
      g.save();g.translate(shift*.6,top+27);g.scale(1,.49)
      g.textAlign='center';g.textBaseline='middle';g.font='italic 900 64px Arial'
      g.lineJoin='round';g.lineWidth=8;g.strokeStyle='#091322'
      g.strokeText(c.number,0,0);g.fillStyle='#f8f8ea';g.fillText(c.number,0,0)
      g.restore()
    }
  }
  // Road-car bonnet cameras keep the two fenders visible for placement.
  // Use the same hood landmarks as the full body, including the STi scoop,
  // the Evo heat extractor, flush RX-7 doors and the Viper's long stripes.
  function tuner(c){
    const d=c.d,id=Roster.tuner(c.tunerModel).id
    const viper=id==='viper',sti=id==='sti',evo=id==='evo',fd=id==='rx7'
    const sedan=sti||evo,twin=id==='integra',wedge=id==='z32'
    const paint=c.color,ink='#091321'
    const [left,right]=d.crush,shift=38*(left-right)
    const depth=viper?113:sedan?75:fd?82:wedge?87:twin?78:id==='s2000'?96:90
    const tip=-depth+min(46,31*(left+right)),w=sedan?316:wedge?302:viper?234:278
    const skin=g.createLinearGradient(0,tip-9,0,18)
    skin.addColorStop(0,'#d6ecff');skin.addColorStop(.145,paint)
    skin.addColorStop(.72,paint);skin.addColorStop(1,'#1e2a36')
    if(!(d.broken&1)){
      poly(ink,-509,19,-w-80,tip+12,-w,tip,shift,tip-4,w,tip,w+80,tip+12,509,19)
      poly(skin,-497,21,-w-78,tip+14,-w,tip+2,shift,tip-2,w,tip+2,w+78,tip+14,497,21)
      for(const s of [-1,1]){
        const dent=s<0?left:right,peak=tip+dent*19-(viper?10:id==='s2000'?8:0)
        g.save();g.scale(s,1)
        poly('#14233c62',w*.61,tip+3,w*.78,peak+4,359,12,278,12)
        poly('#ffffff7d',w*.78,peak+4,w*.84,peak+3,397,12,359,12)
        poly(skin,w*.84,peak+3,w+21,peak+4,w+61,tip+14,487,13,397,12)
        line('#1d3247',1.5,w*.65,tip+4,290,13)
        if(fd){
          poly('#00081b82',w*.67,peak+4,w+31,peak+7,w+74,peak+31,w*.77,peak+30)
          poly(skin,w*.68,peak+6,w+28,peak+9,w+68,peak+29,w*.78,peak+28)
        }else if(viper){
          poly(c.accent,14+shift*s,tip,69+shift*s,tip,131,12,26,12)
          for(let j=0;j<3;j++){
            const q=93+j*11,y=tip+36+j*12
            poly(ink,q,y,q+50,y-1,q+59,y+6,q+4,y+6)
            line('#bed9fa',1.5,q+5,y+7,q+59,y+7)
          }
        }else if(wedge||twin){
          line(ink,2,w*.94,peak+3,w+7,peak+6,w+47,peak+20,427,11)
          if(twin)line(c.accent,4,347,peak+17,439,9)
        }
        if(dent>.05){
          const bend=tip-14*dent
          poly('#0d182f7d',102,tip+16,191,bend,215,tip+27,361,-16,261,-21)
          line('#ffffe9',3,102,tip+16,191,bend,215,tip+27,361,-16)
        }
        g.restore()
      }
      g.save();g.translate(shift,tip)
      if(sti){
        poly('#0b204890',-152,15,152,15,211,65,-211,65)
        poly(paint,-148,8,-131,-13,131,-13,148,8,184,55,-184,55)
        poly('#ffffff62',-131,-12,131,-12,145,8,-145,8)
        line('#f4ffff',2.5,-127,-12,127,-12)
        line('#00183287',4,-146,11,-181,54);line('#00183287',4,146,11,181,54)
      }else if(evo||viper){
        const q=viper?58:149
        poly(ink,-q,10,q,10,q*.88,33,-q*.88,33)
        if(evo)for(let i=0;i<3;i++)line('#788fa2',3,-q+i*6,13+i*8,q-i*6,13+i*8)
      }
      g.restore()
    }else{
      poly(ink,-427,13,-343,-38,-222,-24,-184,-47,-38,-29,82,-39,147,-21,326,-46,430,9)
      line('#879aa8',4,-343,-38,-222,-24,-184,-47,-38,-29,82,-39,147,-21,326,-46)
    }
    poly('#0f1721',-480,6,-246,-17,0,-21,246,-17,480,6,480,34,-480,34)
    line(ink,6,-281,-8,-199,-23,62,-32)
    line('#728aa2',1.4,-199,-26,62,-35)
  }
  function quad(c){
    const paint=c.color,trim=c.accent||'#fef6e7',steer=c.steer||0
    const dark='#111927'
    if(!(c.d.broken&1)){
      for(const s of [-1,1]){
        g.save();g.scale(s,1)
        g.translate(0,32*c.d.crush[s<0?0:1])
        poly(dark,31,17,151,-46,208,-74,311,-69,409,25)
        poly(paint,44,13,156,-43,209,-70,309,-66,397,21)
        poly('#1a2843',144,12,227,-67,278,-65,304,13)
        poly('#fff6df',113,12,213,-64,222,-64,133,12)
        poly('#071d4480',281,-65,309,-66,395,21,338,18)
        g.restore()
      }
      poly(dark,-210,12,-92,-86,0,-94,92,-86,210,12)
      poly(paint,-199,12,-91,-82,0,-90,91,-82,199,12)
      poly('#172740',-61,-83,0,-91,61,-83,101,-15,-101,-15)
    }
    // The crossbar rotates between the grips. Both hands stay on the
    // controls and the brake lever retracts towards the right knuckles.
    g.save();g.translate(steer*18,0);g.rotate(steer*.075)
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      line(dark,29,0,6,133,-11,223,-68,369,-54)
      line('#97aaba',19,0,6,133,-11,223,-68,369,-54)
      line('#e0ebf4',4,1,0,126,-17,221,-72,369,-58)
      poly(dark,183,-62,196,-111,315,-125,413,-102,392,-57)
      poly(paint,191,-65,201,-107,314,-120,408,-99,389,-62)
      poly('#122240',217,-83,223,-99,341,-101,379,-87,311,-87)
      line(trim,5,201,-106,315,-118,398,-99)
      line(dark,29,236,-64,390,-48)
      const brake=s===1&&c.pedal<0
      line('#bdccd6',9,216,-61,258,brake?-65:-82,368,brake?-53:-70)
      disc(368,brake?-53:-70,6,'#d8e5ee')
      poly('#081221',280,-35,285,-76,307,-88,364,-83,396,-46,461,14,321,25)
      poly('#303b51',293,-34,295,-73,311,-82,362,-77,386,-46,428,15,332,15)
      poly(paint,309,-57,355,-71,374,-41,342,-19)
      poly(trim,322,-53,362,-58,366,-51,329,-44)
      for(let i=0;i<4;i++)line(dark,5,302+16*i,-80,304+17*i,-64)
      line(dark,26,247,-53,246,-68)
      disc(246,-64,5,s<0?'#fb553d':'#8db74a')
      g.restore()
    }
    box(-89,-38,178,53,dark)
    box(-79,-32,158,26,paint)
    for(const s of [-1,1])for(let i=0;i<3;i++)line(dark,7,s*(19+17*i),-27,s*(29+17*i),-12)
    g.restore()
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
    if(c.jumpZ)g.translate(0,-128*(c.jumpPitch||0))
    if(c.kind==='atv')quad(c)
    else if(c.kind==='rally'||c.kind==='prototype')enclosed(c)
    else if(c.kind==='tuner')tuner(c)
    else if(c.stock)stock(c,t)
    else formula(c,t)
    g.restore()
  }
  return {draw,distance}
})()
