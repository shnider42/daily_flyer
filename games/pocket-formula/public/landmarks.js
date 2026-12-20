'use strict'
// Painted elevations used by the trackside scenery and the venue illustrations.
// All three use the same scale-independent brushwork.
const Landmark=(()=>{
  const tau=2*Math.PI
  function brush(g){
    const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
    function disc(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
    function ellipse(x,y,w,h,c,a=0){g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill()}
    function path(coords){
      g.beginPath();g.moveTo(coords[0],coords[1])
      for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1])
    }
    function poly(c,...coords){path(coords);g.closePath();g.fillStyle=c;g.fill()}
    function line(c,w,...coords){path(coords);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
    function ring(x,y,r,c,w){g.beginPath();g.arc(x,y,r,0,tau);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
    return {box,disc,line,poly,ring,ellipse}
  }
  // 236 units tall. Locations are measured from the centre of the base.
  function wheel(g,time){
    const {line,box,disc,ring}=brush(g)
    g.save();g.translate(0,-127)
    const point=(a,r)=>[r*Math.cos(a),r*Math.sin(a)]
    g.lineJoin='round'
    for(const side of [-1,1]){
      line('#303b50',8,side*64,127,0,0)
      line('#f8f3db',6,side*63,127,0,0)
    }
    for(let i=0;i<32;i++){
      const a=i*tau/32+time*.014,outer=point(a,99)
      line('#524e68',.85,...point(a,11),...outer)
      line('#dddde2',.9,...point(a-.45,16),...outer)
      line('#d12940',1.8,...outer,...point(a+.098,89),...point(a+.196,99))
      line('#fff3db',1.2,...point(a,30),...point(a+.196,30))
    }
    for(const [r,c,w] of [[100,'#8e273a',3],[98,'#ff654f',1.8],[89,'#e03b45',2.6],[65,'#dadadd',1.5],[30,'#ea4847',2]])ring(0,0,r,c,w)
    for(let i=0;i<32;i++){
      const a=i*tau/32+time*.014,[x,y]=point(a,100)
      const c=['#dc293d','#ec5640','#ffaf38','#31afaf','#2677b8','#2b599c','#923975','#df2e44'][i>>2]
      box(x-.9,y,1.8,4,'#253448');box(x-6,y+3,12,13,'#253448')
      box(x-5.6,y+2,11.2,12,c);box(x-4.6,y+4,9.2,6,'#1e405e')
      box(x-4,y+4,3,4,'#b3ecf5');box(x-6,y+2,12,1.2,'#fff6dd')
    }
    for(const side of [-1,1]){
      line('#7d3241',6,side*43,127,0,0)
      line('#fbf0d4',4,side*42,127,0,0)
      box(side*43-7,119,14,8,'#ba3234')
    }
    disc(0,0,16,'#d04146');disc(0,0,13,'#fff4d9');disc(0,0,8,'#d62c47')
    g.restore()
  }
  function tower(g){
    const {box,line,poly}=brush(g)
    box(-36,-164,72,164,'#c83226')
    box(-36,-164,10,164,'#761e25')
    box(31,-164,5,164,'#f2643d')
    for(let i=0;i<7;i++){
      const y=-146+i*21
      box(-39,y,79,4,'#73292a');box(-39,y-1,79,2,'#ffe6bd')
      box(-26,y+4,51,13,'#233747')
      for(let j=0;j<5;j++){
        box(-25+j*10,y+4,7,9,j%2?'#638897':'#8eb9bd')
        box(-25+j*10,y+4,1,13,'#ffd0a2')
      }
      box(-31,y+13,61,2,'#f76b40')
    }
    for(const d of [-1,1]){
      const x=d*34
      box(x-7,-172,14,172,'#f1422d')
      box(x-7,-172,4,172,'#90222b')
      box(x+5,-172,2,172,'#ff9669')
      for(let j=0;j<15;j++)box(x-2,-160+10*j,4,5,'#70212a')
    }
    box(-48,-178,96,7,'#fff0d2');box(-41,-183,82,5,'#34383a')
    box(-31,-194,62,11,'#cc3022')
    for(let i=0;i<3;i++)box(-24+i*16,-163,16,10,['#107754','#fff6e3','#ee372a'][i])
    line('#3a3131',1.4,0,-194,0,-221)
    poly('#ed3025',1,-220,32,-214,32,-200,1,-206)
    poly('#fff9e4',1,-220,21,-216,21,-202,1,-206)
    poly('#008c52',1,-220,11,-218,11,-204,1,-206)
  }
  function palm(g,seed){
    const {line,poly}=brush(g),bend=Math.sin(seed*4)*9
    line('#55392b',6,0,0,bend,-46,bend+1,-74)
    line('#be8854',2,1,0,bend+1,-46,bend+2,-74)
    g.save();g.translate(bend,-74)
    for(let j=0;j<13;j++){
      const a=j*2.4+seed,c=Math.cos(a),s=Math.sin(a)
      const x=c*39,y=10+s*26,top=y*.48-17
      poly(['#154537','#286141','#46783c','#709042'][j%4],0,1,x*.22,top,x*.65,top-2,x*.9,y*.75-6,x,y,x*.62,top+6,x*.25,top+7)
      line('#9caa55',.8,0,0,x*.24,top+3,x*.63,top,x*.87,y*.65-4)
      for(let m=2;m<=8;m++){
        const f=m/9,h=f*f*y-57*f*(1-f)
        line(j%2?'#255e3e':'#427a35',1.9,x*f,h,x*f+2*c,h+6)
      }
    }
    g.restore()
  }
  function yacht(g){
    const {box,line,poly}=brush(g)
    poly('#132c43',-84,-21,89,-23,65,-1,-72,0)
    poly('#fff9e6',-84,-26,90,-30,75,-15,-79,-10)
    poly('#dbe4e6',-64,-24,-60,-39,20,-39,56,-25)
    poly('#173952',-63,-29,-60,-37,18,-37,40,-30)
    box(-56,-48,61,9,'#fff9ef');box(-49,-46,50,6,'#387181')
    box(-61,-50,70,3,'#fffef5')
    line('#f2f3ee',2,-26,-50,-22,-71,-20,-50)
    line('#f2f3ee',2,-34,-60,-10,-60)
    for(let j=0;j<8;j++)box(-64+j*15,-22,10,4,'#234154')
    line('#fff7d8',1,56,-30,56,-35,85,-35,85,-30)
    line('#fff7d8',1,-80,-26,-80,-42)
    box(-90,-40,10,4,'#e7333d');box(-90,-36,10,4,'#fff5e3')
  }
  // The LED scoring tower on the climb to Turn 1. Render the visible
  // race order without reordering the simulation's car array.
  function pylon(g,order=[]){
    const {box,poly}=brush(g)
    const fog='#d0cbc2'
    box(-7,-18,14,18,'#26354a')
    box(-4,-18,4,18,'#8693a0')
    box(-13,-2,26,2,fog)
    poly('#2f4052',9,-100,15,-97,15,-17,9,-12)
    box(-13,-101,23,89,'#0a1627')
    box(-13,-101,23,1.3,fog)
    box(-13,-100,23,10,'#225983')
    box(-13,-91,23,1.8,'#ffc334')
    box(-13,-15,23,2,'#ecb546')
    g.save();g.scale(.1,.1)
    g.textAlign='center';g.textBaseline='middle'
    g.font='900 43px Arial';g.fillStyle='#fffcee';g.fillText('SONOMA',-16,-950,204)
    for(let j=0;j<6;j++){
      const row=order[j]
      if(!row)break
      const y=-829+j*115
      box(-121,y+48,210,5,'#3a4252')
      box(-64,y-40,14,79,row.color)
      g.font='bold 57px Arial';g.fillStyle='#ffcc51';g.fillText(j+1,-96,y,45)
      g.font='900 92px Arial';g.fillStyle='#fffbe0';g.fillText(row.number,18,y,127)
    }
    g.restore()
  }
  // 103-unit silhouettes shared with the venue posters. The tall facets
  // stay legible at the small sizes used beyond the road's vanishing line.
  function hoodoo(g){
    const {poly,line}=brush(g)
    poly('#7b3840',-38,0,-26,-17,-22,-59,-18,-64,-16,-90,-19,-97,8,-103,22,-97,20,-72,27,-63,25,-33,37,0)
    poly('#bb5340',-36,0,-24,-17,-22,-59,-18,-65,-16,-90,9,-95,4,-62,11,-53,5,-32,12,-5)
    poly('#eb8048',-36,0,-24,-17,-22,-59,-18,-65,-16,-90,-9,-95,-8,-69,-15,-54,-9,-44,-12,-20)
    poly('#ffb960',-19,-97,8,-103,22,-97,17,-93,-16,-89)
    poly('#ca6941',-22,-56,-16,-65,20,-71,27,-63,4,-60)
    poly('#f6a55a',-22,-56,-16,-65,20,-71,-2,-64)
    poly('#a7493d',-15,-2,-9,-27,-2,-36,12,-41,15,-15,26,-2)
    poly('#dc7643',-15,-2,-9,-27,-2,-36,12,-41,5,-34,0,-12)
    poly('#f7a052',-15,-2,-9,-27,-2,-36,1,-32)
    for(const y of [-81,-77,-52,-47,-16,-11])line('#6234496e',1.4,y< -60?-16:-22,y,5,y-1,y< -60?19:24,y-4)
  }
  function spire(g){
    const {poly,line,box,ellipse}=brush(g)
    const steel='#1e1934',light='#ffb54e',neon='#71efff'
    poly(steel,-10,0,-8,-45,0,-64,9,-45,11,0)
    box(-6,-42,4,42,'#625277');box(0,-42,1,42,'#f56245')
    line(steel,2,-13,-62,-13,-103);line(steel,2,8,-67,8,-92)
    ellipse(-13,-103,2,2,'#ff6256')
    poly('#24243e',-25,-63,-16,-81,14,-81,24,-62,11,-48,-11,-48)
    poly('#635879',-25,-63,-16,-81,14,-81,8,-68,-5,-54)
    poly('#b398ab',-25,-63,-16,-81,-9,-80,-16,-63)
    ellipse(0,-63,26,6,steel);ellipse(0,-64,26,4,neon);ellipse(0,-66,26,4,'#282744')
    for(let i=0;i<8;i++)box(i*4-16,-73,2,3,light)
    for(const y of [-40,-33]){
      ellipse(0,y,11,2,'#d24133');ellipse(0,y,8,1,light)
    }
  }
  function cottage(g){
    const {poly,box}=brush(g)
    box(-66,-66,132,66,'#f1e0be');box(39,-66,27,66,'#c8af96')
    box(-56,-101,11,20,'#785e50');box(-58,-103,15,4,'#c28c72')
    poly('#283948',-73,-61,-52,-93,47,-93,73,-61)
    poly('#526877',-72,-62,-52,-93,27,-93,40,-62)
    for(let y=-86;y<-61;y+=6)box(-52-(y+86)*.56,y,83+(y+86),1,'#738189')
    box(-73,-63,146,4,'#293337')
    box(-16,-31,21,31,'#135650');box(-17,-33,23,4,'#faf5db')
    for(const x of [-58,-32,-6,20,48])for(const y of [-52,-26]){
      if(x===-6&&y===-26)continue
      box(x,y,12,18,'#293541');box(x,y,6,8,'#69909d')
      box(x+5,y,1,18,'#eee8d2');box(x,y+8,12,1,'#eee8d2')
      box(x-2,y+17,16,2,'#fbf3d4')
    }
  }
  function cypress(g){
    const {poly,box}=brush(g)
    box(-2,-29,4,29,'#53392b')
    poly('#153b36',-8,-12,-13,-26,-8,-73,-1,-103,6,-85,13,-46,10,-17,2,-9)
    poly('#2b623e',-8,-12,-13,-26,-8,-73,-1,-103,5,-57,-1,-19)
    poly('#699649',-12,-31,-8,-73,-1,-103,0,-79,-5,-64,-5,-51)
  }
  function floodlight(g){
    const {box,disc}=brush(g)
    box(-2,-96,4,96,'#142039')
    box(-1.5,-96,1,96,'#8a99aa')
    box(-17,-102,34,13,'#111a2e')
    for(const x of [-12,-4,4,12]){
      disc(x,-96,13,'#c8eaff1f')
      disc(x,-96,5,'#e6f7ff65')
      disc(x,-96,3.2,'#fffdee')
    }
  }
  function lighthouse(g){
    const {line,poly,ellipse,box,disc}=brush(g)
    poly('#e5d9b3',-16,0,-8,-75,8,-75,16,0)
    poly('#af3640',-13,-23,-11,-45,11,-45,13,-23)
    poly('#13264577',0,0,0,-75,8,-75,16,0)
    for(const y of [-64,-40,-17])box(-6,y,4,7,'#18243c')
    box(-15,-78,30,5,'#1d2540')
    line('#2a2c44',1,-14,-78,-14,-84,14,-84,14,-78)
    box(-9,-92,18,15,'#2a3450')
    disc(0,-85,21,'#ffd79925');disc(0,-85,13,'#ffdd8c47')
    ellipse(0,-85,7,6,'#fff29a');disc(-1,-85,4,'#fffde0')
    poly('#ac3646',-12,-92,0,-102,12,-92)
    box(-1,-105,2,6,'#152647')
  }
  function cactus(g,seed){
    const {line,box}=brush(g)
    const limb=seed%3*4
    for(const [ink,width,offset] of [['#153e40',14,0],['#44834f',10,-2],['#a4b749',3,-4]]){
      box(-width*.65+offset,-98,width*1.3,98,ink)
      line(ink,width,-26+offset,-77+limb,-26+offset,-48,-19+offset,-41,offset,-41)
      line(ink,width,19+offset,-83,19+offset,-62,14+offset,-58,offset,-58)
    }
    box(-6,-101,12,4,'#c9482a')
    box(-2,-104,5,4,'#ffad29')
  }
  function fir(g,seed=0){
    const {poly,box}=brush(g)
    box(-3,-35,6,35,'#5b3c2c')
    const width=28+4*Math.sin(seed)
    for(let i=0;i<4;i++){
      const w=width-4*i,y=-10-18*i
      poly('#132f30',0,y-39,-w,y,-w*.44,y-3,-w*.54,y+1,0,y-3,w*.67,y+2,w*.5,y-2,w,y)
      poly(i<2?'#245043':'#3b7249',0,y-39,-w,y,-w*.38,y-10,-w*.57,y-3,5,y-13)
      poly('#659154',0,y-39,-w*.75,y-10,-w*.46,y-16)
    }
  }
  function jump(g){
    const {box,poly,disc}=brush(g)
    box(-3,-62,6,62,'#283640');box(-2,-62,2,62,'#d2dccf')
    for(const y of [-23,-12])box(-4,y,8,6,'#ff6e27')
    poly('#292337',-38,-65,0,-103,38,-65,0,-27)
    poly('#ffbc33',-33,-65,0,-98,33,-65,0,-32)
    poly('#27243a',-20,-59,0,-69,0,-57,-20,-57)
    for(const [x,y] of [[-6,-72],[2,-76],[10,-77],[17,-72]])disc(x,y,2.4,'#27243a')
  }
  function lookout(g){
    const {box,line,poly}=brush(g)
    for(const side of [-1,1]){
      line('#472e22',4,20*side,0,10*side,-69)
      for(let i=0;i<3;i++)line('#bc8350',2,(20-i*3)*side,-22*i,-(17-i*3)*side,-22*(i+1))
    }
    box(-23,-72,46,5,'#773f30')
    box(-17,-91,34,19,'#db864d')
    for(let i=0;i<5;i++)box(-15+i*6,-89,5,11,i%2?'#203c49':'#60858b')
    poly('#923c30',-24,-90,0,-103,24,-90)
    line('#ecb35d',2,-24,-90,0,-103)
  }
  return {brush,wheel,tower,palm,yacht,pylon,hoodoo,spire,cottage,cypress,
    floodlight,lighthouse,cactus,fir,lookout,jump}
})()

// World-space track furniture. Anchor every sprite, bridge corner and
// tunnel light to the same graded ground projection as the tires.
const CircuitArt=(()=>{
  const {box,disc,poly,ellipse,line}=Landmark.brush(g)
  const routes={
    spruce:{flags:[[-36,86,-1],[1750,1880,1],[3460,3570,-1]],lookout:[[1160,24,20],[2500,-22,18],[3300,23,21]],
      banner:['SPRUCE RUN','#103d36','#ffb940']},
    arroyo:{flags:[[-36,86,-1],[1880,1950,1],[4110,4230,-1]],lookout:[[510,-20,16],[3200,23,18],[4030,-24,21]],
      banner:['COPPER WASH','#702733','#ffb240']},
    fjord:{flags:[[-36,86,-1],[2220,2290,-1],[4770,4890,-1]],lighthouse:[[1158,19,24],[4600,19,18]],
      banner:['NORTH SOUND','#103853','#5df0e0']},
    endurance:{flags:[[-210,210,-1],[4100,4330,-1]],lighthouse:[[2440,-28,23],[3970,-23,22]],
      spans:[86,3900,6980],banner:['PORT LUMIÈRE','#122540','#79edff']},
    mesa:{flags:[[-134,126,-1],[2420,2474,-1]],spans:[54,2430],
      banner:['RED MESA','#7b2733','#ffba39']},
    forest:{flags:[[-152,174,-1],[3790,4020,1]],lookout:[[1340,22,19],[2070,-24,16]],
      spans:[184,1758,2688,3324,3732,4242],banner:['PINE RIDGE','#133737','#ffb445']},
    isleman:{flags:[[-248,178,-1],[27100,27380,-1],[37800,38140,1],[49670,49980,-1]]},
    mugello:{flags:[[-172,120,-1],[710,916,-1],[2510,2780,1],[3180,3380,-1],[4470,4700,1]],spans:[275]},
    lemans:{flags:[[-240,186,-1],[440,620,1],[1370,1660,-1],[6940,7200,1],[9370,9610,1],[12900,13240,-1]],
      wheel:[[-120,-31,24]],spans:[650]},
    canyon:{flags:[],spans:[-44,265,985,1420,1940,2320,2990,3570,4170,4810,5210,5580,5730,5900,6190]},
    foundry:{flags:[],spans:[-42,210,450,910,1130,1400,1690,1930,2260,2540,2860,3250,3540,3900,4300,4610,4880]},
    sonoma:{pylon:[[227,-17,23.5]],flags:[[-228,144,-1],[372,475,-1],
      [695,795,-1],[1332,1488,-1],[2388,2538,-1],[2694,2862,-1]]},
    suzuka:{wheel:[[-148,-21,24]],flags:[[-206,-125,-1],[20,144,-1],[569,730,-1],[1056,1220,1],
      [2370,2470,-1],[2870,2962,1],[3876,4060,1],[5145,5300,-1]]},
    imola:{tower:[[-87,17.8,19]],flags:[[-221,126,1],[633,934,1],[1318,1406,-1],
      [1540,1671,1],[2150,2250,1],[2570,2750,-1],[3072,3186,-1],[3840,4208,1]]},
    monaco:{flags:[[-232,135,-1],[182,294,-1],[789,911,1],[2030,2130,1],[2370,2410,1],[2656,2757,1],[2975,3014,-1]],
      palm:[[-216,-16,8],[-142,-16,8.2],[-78,-16,7.4],[95,-16,8.5],[332,-13,6.5],[547,-12,7.6],[755,-14,8.5],[818,-14,7],
        [872,-14,7.3],[996,13,8.1],[1262,-18,6.5],[1395,-13,7],[1468,-13,6.2],[2030,12,8],[2263,12,8],[2542,12,7],[2897,13,7]]}
  }
  // The active tile carries one layer of the figure eight. Cars and
  // track debris on the other deck must not appear to cut across it.
  function otherDeck(cam,s){
    if(circuit!=='suzuka')return false
    const a=wrap(cam.s),b=wrap(s)
    return abs(a-2580)<280&&abs(b-4790)<325||abs(a-4790)<280&&abs(b-2580)<325
  }
  function flag(kind,t,phase){
    const dir=sin(phase*224.7)>-.62?1:-1
    line('#233146',.097,0,0,0,-4.1)
    line('#faede5',.042,-.026,0,-.026,-4.1)
    disc(0,-4.14,.074,'#d4bba0')
    g.scale(dir,1)
    const wave=x=>-4+.089*x*sin(4*x-6*t+phase)
    for(let j=0;j<9;j++){
      const x=j*.211,y=wave(x),Y=wave(x+.216)
      const c=routes[kind].banner?(j<3?routes[kind].banner[1]:j>5?routes[kind].banner[2]:'#fff9df'):kind==='imola'?(phase%3===1?'#e4272f':['#039258','#fffde2','#e32838'][Math.floor(j/3)]):'#fffdf5'
      poly(c,x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
      if(kind==='lemans'||kind==='mugello'){
        const band=Math.floor(j/3)
        if(band!==1)poly(band?'#e4313a':kind==='lemans'?'#1962ad':'#078451',x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
      }
      if(kind==='isleman')poly('#d22232',x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
      if(kind==='sonoma'){
        for(let n=0;n<7;n++){
          const a=n*.182
          poly('#bf293b',x,y+a,x+.22,Y+a,x+.22,Y+a+.093,x,y+a+.093)
        }
        if(j<4){
          poly('#193f6a',x,y,x+.22,Y,x+.22,Y+.64,x,y+.64)
          for(let n=0;n<3;n++)disc(x+.11,y+.13+n*.19,.046,'#fffdf0')
        }
      }
      if(kind==='monaco')poly('#e52a3f',x,y,x+.22,Y,x+.22,Y+.6,x,y+.6)
      if(y>Y)poly('#08253825',x,y,x+.22,Y,x+.22,Y+1.19,x,y+1.19)
    }
    if(kind==='isleman'){
      g.translate(.94,wave(.94)+.6)
      for(let i=0;i<3;i++){
        line('#ffead1',.13,0,0,0,.32,.29,.28)
        g.rotate(2*PI/3)
      }
    }
    if(kind==='suzuka')disc(.94,wave(.94)+.62,.36,'#cc1742')
  }
  function furniture(cam,t,s,route){
    const list=[],radius=cam.radius+28,stage=isStage()
    function add(atS,d,h,type){
      const u=stage?atS-s:wrap(atS-s+L/2)-L/2
      if(abs(u)>radius)return
      const p=ground(cam,point(atS,d))
      if(!p||p.x+h*p.k<0||p.x-h*p.k>W||p.y< -4||p.y-h*p.k>H||p.z<.54)return
      list.push({p,h,type,atS,u})
    }
    for(const kind of ['wheel','tower','palm','pylon','lighthouse','lookout'])for(const entry of route[kind]||[])add(...entry,kind)
    if(stage)stageSide(s,radius,add)
    else if(route.spans||circuit==='isleman')roadside(s,radius,add)
    for(const [a,b,side] of route.flags){
      const center=!stage&&s>L/2&&a<0?s-L:s
      if(center<a-radius||center>b+radius)continue
      const step=circuit==='imola'?16:24
      for(let i=a;i<=b;i+=step)add(i,side*(barrier(i,side)+1.45),4.5,'flag')
    }
    list.sort((a,b)=>a.p.y-b.p.y)
    for(const {p,h,type,atS,u} of list){
      g.save();g.translate(p.x,p.y)
      const scale=p.k*(.55+.5*cam.sr)
      g.scale(scale,scale)
      // Low trees and towers on the inside of a bend fade when the
      // player looks across them with the free camera.
      const wide=type==='wheel'?.49:type==='tower'?.24:type==='cottage'?.72:type==='hoodoo'?.4:.31
      const clear=abs(p.x-cam.x)/scale-wide*h
      if(clear<3&&abs(u)>8)g.globalAlpha=.26+.74*clamp(clear/3,0,1)
      ellipse(.14*h,0,.23*h,.05*h,'#07192540',.2)
      if(type==='flag')flag(circuit,t,atS)
      else{
        const unit=h/(type==='wheel'?236:type==='tower'?221:103)
        g.scale(unit,unit)
        if(type==='spire')g.translate(0,-8-2*sin(t*2+atS))
        if(type==='pylon'){
          const order=cars.filter(c=>!c.d.out).sort((a,b)=>a.finished&&b.finished?a.place-b.place:
            a.finished?-1:b.finished?1:b.s-a.s)
          Landmark.pylon(g,order)
        }else Landmark[type](g,type==='wheel'?t:atS)
      }
      g.restore()
    }
  }
  function stageSide(s,radius,add){
    for(const [lip] of worldTracks[circuit].jumps)for(const side of [-1,1])
      add(lip-18,side*(barrier(lip-18,side)+.85),5,'jump')
    const pine=circuit==='spruce',coast=circuit==='fjord',step=pine?18:30
    const place=(i,side,d,h,type)=>add(i,side*(barrier(i,side)+d),h,type)
    for(let i=max(0,Math.ceil((s-radius)/step)*step);i<min(L,s+radius);i+=step){
      const side=i/step%2?1:-1,n=sin(i*1.309)
      if(pine){
        if(i>=1750&&i<2180||side<0&&i>=480&&i<830)continue
        place(i,side,7.4,13+n*4,'fir')
        place(i+6,side,3.4,8+n*2,'fir')
      }else if(coast){
        if(i<480||i>4180)place(i,-1,8.4,8+n,'cottage')
        else if(i<3110||i>3400)place(i,-1,5.4,10+n*3,'fir')
        if(i%180===0&&i>=480&&i<4180)add(i,43+6*n,9+n*2,'yacht')
      }else if(i>=1430&&i<1920||i%150===0){
        place(i,side,9.4,15+n*5,'hoodoo')
        if(i>=1430&&i<1920)place(i+12,-side,8.4,16-n*4,'hoodoo')
      }else if(i<818||i>=1430)place(i,side,3.4,5+n,'cactus')
    }
  }
  // Repeating landmarks are anchored to lap distance. Restrict placement
  // to the visible slice, including the portion just behind the finish.
  function roadside(s,radius,add){
    const isle=circuit==='isleman',canyon=circuit==='canyon',foundry=circuit==='foundry'
    const harbor=circuit==='endurance',mesa=circuit==='mesa',woods=circuit==='forest'
    const step=isle||harbor?36:canyon?24:foundry?42:woods?18:30
    for(let lap=-L;lap<=L;lap+=L){
      const first=max(0,Math.ceil((s-radius-lap)/step)*step)
      const last=min(L-1,s+radius-lap)
      for(let i=first;i<=last;i+=step){
        const sign=i/step%2?1:-1
        const d=barrier(i,sign)
        const n=sin(i*1.309)
        const home=i<222||i>L-260
        if(home&&sign===Pit.side)continue
        if(harbor){
          if(i>4500&&i<6600)add(i,sign*(d+4),10+2*n,'fir')
          else add(i,sign*(d+1.4),12,'floodlight')
        }else if(mesa&&!home){
          if(i%120===0)add(i,sign*(d+6),13+n*5,'hoodoo')
          else add(i,sign*(d+2),5+n,'cactus')
        }else if(woods&&!home){
          if(sign<0&&i>=2790&&i<3390)continue
          add(i,sign*(d+4),12+n*4,'fir')
          add(i+5,sign*(barrier(i+5,sign)+2.7),8+n*2,'fir')
        }else if(canyon){
          const close=i>=5200&&i<6200||i>=800&&i<2000
          if(i%192===0)add(i,sign*(d+2),12,'spire')
          else add(i,sign*(d+6+4*n),close?20+n*5:12+n*4,'hoodoo')
          if(close)add(i+8,-sign*(barrier(i+8,-sign)+3),15+n*6,'hoodoo')
        }else if(foundry){
          add(i,sign*(d+2),14+4*n,'spire')
          if(!home&&i%168===0)add(i,-sign*(barrier(i,-sign)+2),14+4*n,'spire')
        }else if(isle){
          if(!home&&Terrain.islandVillage(i))add(i,sign*(d+5),8+1.2*n,'cottage')
          if(!home&&i%180===0)add(i,sign*(d+1),4,'flag')
        }else if(circuit==='mugello'&&!home){
          add(i,sign*(d+2),9+n*2,'cypress')
          add(i+5,sign*(barrier(i+5,sign)+2),8+n*2,'cypress')
        }
      }
    }
  }

  // The spans are decorative and anchored beyond the contact rails. Fade
  // the overhead portion as it passes the camera so the braking zone and
  // the car stay readable. Distant traffic passes under the bridge.
  function span(cam,s,route,t){
    const stage=isStage(),controls=stage?Terrain.stageControls():route.spans
    for(const control of controls){
      const atS=stage?control[0]:control
      const gap=abs(stage?s-atS:wrap(s-atS+L/2)-L/2)
      if(gap>cam.radius+18||gap<=9)continue
      const p=ground(cam,point(atS)),a=ground(cam,point(atS,-1)),b=ground(cam,point(atS,1))
      if(!p||!a||!b||p.z<.6||p.y<0||p.y>=cam.y||abs(p.x-W*.5)>W*.5+24*p.k)continue
      const dx=(b.x-a.x)*.5,dy=(b.y-a.y)*.5
      if(abs(dx)<p.k*.33)continue
      g.save()
      g.globalAlpha=clamp((gap-9)/21,0,1)*clamp((abs(dx)/p.k-.33)*2,0,1)
      g.translate(p.x,p.y)
      g.transform(dx,dy,0,p.k*cam.sr,0,0)
      const width=max(barrier(atS,-1),barrier(atS,1))+1
      g.scale(width/14,1)
      if(circuit==='canyon'){
        // A weathered opening with an offset cap and alternating strata.
        for(const side of [-1,1]){
          g.save();g.scale(side,1)
          poly('#79363c',0,-11,6,-10,10,-9,14,-5,14,0,23,0,21,-11,19,-16,10,-18,-.2,-17)
          poly('#b55237',-.04,-12,7,-11,13,-9,18,-1,21,0,18,-13,10,-17,-.04,-17)
          poly('#ef8944',-.04,-15,9,-14,12,-15,20,-10,19,-16,10,-18,-.04,-17)
          poly('#ffd17c',-.04,-16,12,-16,19,-15,10,-18,-.04,-17)
          poly('#ed8244',13,-9,18,-11,22,-6,20,-8,16,-7)
          line('#ffbd7154',.26,0,-13.2,8,-13,15,-11.3)
          g.restore()
        }
        // Inlaid survey beacon in the keystone of each arch.
        poly('#743238',-1.47,-14,0,-17.8,1.47,-14,0,-10.6)
        poly('#16223a',-1.17,-14,0,-17.32,1.17,-14,0,-11.14)
        poly('#45ecff',-.79,-14,0,-16.53,.79,-14,0,-11.92)
        poly('#d1fdfd',-.79,-14,0,-16.53,0,-11.92)
      }else if(circuit==='foundry'){
        for(const side of [-1,1]){
          g.save();g.scale(side,1)
          poly('#1b1728',13,0,13,-6,8,-10,.0,-10,0,-13,10,-13,16,-8,16,0)
          poly('#615572',13,-7,9,-10,0,-10,0,-11.5,10,-11.5,15,-7)
          line('#ff8751',.33,14.6,-1,14.6,-6.6,9.3,-12.3,0,-12.3)
          for(let j=0;j<5;j++)box(1.6+j*1.34,-11.3,.87,.93,
            j===Math.floor(t*7)%5?'#fffdea':'#31dae3')
          g.restore()
        }
        poly('#342941',-1.8,-11.6,0,-14,1.8,-11.6,0,-9.2)
        disc(0,-11.6,.8,'#ff6936');disc(0,-11.6,.5,'#fff4b2')
      }else if(route.banner){
        const [name,ink,trim]=route.banner
        for(const side of [-1,1]){
          box(side*14-.68,-9,1.36,9,ink)
          for(let i=0;i<4;i++)box(side*14-.49,-1.78*i-1.69,.98,.94,trim)
        }
        box(-15,-10.4,30,3.32,ink)
        box(-15,-10.58,30,.27,trim)
        for(const side of [-1,1]){
          g.save();g.scale(side,1)
          for(let j=0;j<3;j++){
            const x=10+j*1.55
            poly(trim,x,-9.99,x+1,-9.99,x+.34,-8.9,x+1,-7.78,x,-7.78,x-.66,-8.9)
          }
          g.restore()
        }
        g.scale(dx<0?-.03:.03,.03)
        g.fillStyle='#fffae7';g.font='italic 900 70px Arial';g.textBaseline='middle';g.textAlign='center'
        g.fillText(stage?control[1]:name,0,-289,570)
      }else{
        const tire=circuit==='lemans'
        if(tire){
          // Steel footbridge with a tyre arch above the spectator walkway.
          g.beginPath();g.arc(0,4.2,18,PI*1.19,PI*1.81)
          g.lineWidth=3.6;g.strokeStyle='#151b24';g.stroke()
          for(let j=-12;j<=12;j++){
            const a=j*.078
            line('#3a424d',.59,sin(a)*18.5,4.2-cos(a)*18.5,sin(a+.018)*19.7,4.2-cos(a+.018)*19.7)
          }
        }
        for(const side of [-1,1]){
          box(side*14-1,-8,2,8,'#262d36')
          box(side*14-.5,-8,.7,8,'#8e9aa5')
        }
        box(-16,-10.5,32,3.6,'#1c2636')
        box(-16,-10.3,32,2.8,tire?'#f9cb30':'#fff8ec')
        if(!tire){
          box(-16,-10.3,8,2.8,'#209561');box(8,-10.3,8,2.8,'#df3535')
        }
        g.scale(dx<0?-.03:.03,.03)
        g.fillStyle='#172535';g.font='italic 900 70px Arial';g.textBaseline='middle';g.textAlign='center'
        g.fillText(tire?'LE MANS':'MUGELLO',0,-294)
      }
      g.restore()
    }
  }
  const coords=p=>[p.x,p.y]
  function cross(cam,s,t){
    const below=abs(s-2580)<215
    if(!below&&abs(s-4790)>215)return
    const along=below?2580:4790,other=below?4790:2580
    const pt=(ds,d,h=0)=>{
      const p=ground(cam,point(other+ds,d))
      if(p)p.y-=p.k*cam.sr*h
      return p
    }
    // The lower carriageway is visible beyond both sides of the deck.
    function slab(a,b,d,e,h,c,dh=0){
      const corners=[pt(a,d,h),pt(b,d,h),pt(b,e,h+dh),pt(a,e,h+dh)]
      if(corners.every(Boolean))poly(c,...corners.flatMap(coords))
      else if(abs(b-a)>8&&corners.some(Boolean)){
        // Looking along the span can put one end behind the camera.
        slab(a,(a+b)*.5,d,e,h,c,dh)
        slab((a+b)*.5,b,d,e,h,c,dh)
      }
    }
    if(!below){
      for(const k of [-1,1]){
        for(const [w,c] of [[12.5,'#293941'],[11,'#568969'],[8.5,'#ece6ce'],[8,'#3c4348']])
          slab(14.9*k,132*k,-w,w,0,c)
        slab(14.9*k,24*k,-12.5,12.5,0,'#0916268c')
        slab(14*k,15*k,-12.5,12.5,0,'#d7d9cc')
      }
      return
    }
    const dist=abs(s-along)
    slab(-14,14,-11,13,0,'#00192b56')
    const alpha=clamp((dist-12)/15,0,1)
    if(!alpha)return
    g.save();g.globalAlpha=alpha
    for(const k of [-1,1]){
      slab(k*11.9,k*15,-10,11,0,'#40484a')
      slab(k*11.9,k*15,10,10,0,'#b2b6ab',6.6)
      slab(k*11.9,k*12.5,10,10,0,'#737978',6.6)
    }
    const d=s<along?1:-1
    // Continue the span into its embankments, even on wide displays.
    const span=132
    slab(-span,span,-10.5,10.5,7.8,'#647876')
    slab(-span,span,-9.6,9.6,7.8,'#35936c')
    slab(-span,span,-8.3,8.3,7.8,'#eeead8')
    slab(-span,span,-7.9,7.9,7.8,'#454b52')
    for(let x=-span;x<span;x+=6)for(const side of [-1,1])
      slab(x,x+3,side*8.2,side*9.2,7.8,'#dc3b3a')
    // Project cars on the upper span a second time with the bridge's
    // elevation. The usual ground pass excludes this deck at the crossing.
    for(const c of cars){
      if(c.finished||abs(wrap(c.s)-other)>span)continue
      const p=point(c.s,c.t),center=ground(cam,p),yaw=p.a+PI/2+c.yaw
      if(!center)continue
      g.save()
      if(project(cam,p,yaw,7.8)){
        center.y-=7.8*center.k*cam.sr
        const art=c.kind==='chariot'||c.kind==='pod'||c.kind==='bike'?ChaosArt:CarArt
        art.draw(g,c,t,{cam,center,rotation:yaw+cam.rot})
      }
      g.restore()
    }
    const edge=d*10.5
    slab(-span,span,edge,edge,5.1,'#253c4b',2.9)
    slab(-span,span,edge,edge,5.35,'#ba302d',2.2)
    slab(-span,span,edge,edge,7.6,'#e3e7db',.4)
    const mid=pt(0,edge,6.47)
    if(mid){
      const a=pt(-5,edge,6.47),b=pt(5,edge,6.47)
      if(a&&b){
        g.translate(mid.x,mid.y)
        g.rotate(atan2((b.y-a.y)*d,(b.x-a.x)*d));g.scale(mid.k,mid.k*cam.sr)
        g.fillStyle='#fffbe5';g.textAlign='center';g.textBaseline='middle'
        g.scale(.01,.01);g.font='italic 900 190px Arial';g.fillText('S U Z U K A',0,0)
      }
    }
    g.restore()
  }
  function tunnel(cam,s){
    if(s<1310||s>2110)return
    const a=max(1520,Math.floor((s-cam.radius-15)/6)*6),b=min(1910,s+cam.radius+16)
    function edge(i,d,z){
      const p=ground(cam,point(i,d))
      if(!p||p.z<.5)return
      return [p.x,p.y-p.k*z*cam.sr]
    }
    for(const d of [-7.67,7.67]){
      for(let i=a;i<b;i+=6){
        const A=edge(i,d,0),B=edge(i+6,d,0),C=edge(i+6,d,3.55),E=edge(i,d,3.55)
        if(!A||!B||!C||!E||A[1]<-120||E[1]>H+120)continue
        poly('#273342',...A,...B,...C,...E)
        const k=abs(A[1]-E[1])/3.55
        line('#101b27',max(1,k*.18),...A,...E)
        line('#ffe09b',max(1,.13*k),...A,...B)
        const m=edge(i+.6,d,3.19),n=edge(i+4.9,d,3.19)
        if(m&&n){
          line('#ffad454d',k*.8,...m,...n)
          line('#ffc148',k*.31,...m,...n)
          line('#fffadd',k*.15,...m,...n)
        }
        const strip=edge(i,d,1.08),end=edge(i+6,d,1.08)
        if(strip&&end)line('#71858a',k*.24,...strip,...end)
      }
    }
  }
  function glow(s){
    if(s<1516||s>1926)return
    const amount=clamp(min(s-1516,1915-s)/10,0,1)
    if(amount){
      const tint=g.createLinearGradient(0,0,0,H)
      tint.addColorStop(0,'#08182f44');tint.addColorStop(.55,'#c775251a');tint.addColorStop(1,'#0a132a62')
      g.globalAlpha=amount
      box(0,0,W,H,tint)
      box(0,0,W,H,'rgba(255,187,87,'+(.022+.021*cos(s*PI/6))+')')
      g.globalAlpha=1
    }
    if(s>1840&&s<1926){
      const light=clamp(min((s-1840)/65,(1926-s)/19),0,1)
      const gradient=g.createLinearGradient(0,0,0,H)
      gradient.addColorStop(0,'#fff9dbab');gradient.addColorStop(1,'#fff8e000')
      g.globalAlpha=light;box(0,0,W,H,gradient);g.globalAlpha=1
    }
  }
  function draw(cam,t){
    const route=routes[circuit]
    if(!route)return
    const s=isStage()?cam.s:wrap(cam.s)
    g.save();g.setTransform(D,0,0,D,0,0)
    if(circuit==='suzuka'&&abs(s-4790)<215)cross(cam,s,t)
    if(cam.pitch){
      if(circuit==='monaco')tunnel(cam,s)
      furniture(cam,t,s,route)
    }
    g.restore()
  }
  function foreground(cam,t){
    if(!cam.pitch)return
    const s=isStage()?cam.s:wrap(cam.s)
    const route=routes[circuit]
    const below=circuit==='suzuka'&&abs(s-2580)<215
    const inside=circuit==='monaco'&&s>1516&&s<1926
    if(!below&&!inside&&!route?.spans&&!isStage())return
    g.save();g.setTransform(D,0,0,D,0,0)
    if(route?.spans||isStage())span(cam,s,route,t)
    else if(below)cross(cam,s,t)
    else glow(s)
    g.restore()
  }
  return {draw,foreground,otherDeck}
})()
