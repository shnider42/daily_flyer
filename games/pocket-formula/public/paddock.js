'use strict'
// Small hand-painted travel posters. Render just the selected circuit.
const Paddock=(()=>{
  let last
  // Keep the left foreground clear for the overprinted venue and region.
  function panorama(g,name,rand){
    const {box,poly,line,disc,ellipse}=Landmark.brush(g)
    function sky(...inks){
      const fade=g.createLinearGradient(0,0,0,200)
      inks.forEach((ink,i)=>fade.addColorStop(i/(inks.length-1),ink))
      box(0,0,960,318,fade)
    }
    function place(art,x,y,size){
      g.save();g.translate(x,y);g.scale(size,size);art(g);g.restore()
    }
    function ridge(color,y,amp,offset){
      const points=[]
      for(let x=0;x<=960;x+=8){
        const t=.01*x+offset
        points.push(x,y-amp*(Math.sin(t)+.4*Math.sin(2.1*t+1)+.14*Math.cos(5*t))+rand()*2)
      }
      poly(color,0,318,...points,960,318)
    }
    function haze(ink,n){
      for(let i=0;i<n;i++){
        const x=rand()*1050,y=rand()*122,w=40+rand()*138
        poly(ink,x-w,y,x+w*.25,y-w*.068,x+w*.39,y-w*.047,x+w,y-w*.05,x,y+3)
      }
    }
    // Slice the same perspective ribbon into shoulders, kerbs and tarmac.
    function lane(curve){
      const path=Array.from({length:65},(_,i)=>curve(i/64))
      return (ink,left,right,start=0,end=64)=>{
        const edge=[],back=[]
        for(let i=start;i<=end;i++){
          const [x,y,r]=path[i]
          edge.push(x+r*left,y)
          back.unshift(x+r*right,y)
        }
        poly(ink,...edge,...back)
      }
    }
    if(name==='spruce'){
      sky('#27556f','#77b5ae','#ffe1a1')
      disc(610,83,54,'#ffef9b3b');disc(610,83,39,'#fff5be')
      haze('#fff9db72',20)
      ridge('#628e91',122,30,4)
      ridge('#3b7171',134,22,1)
      for(let i=0;i<170;i++){
        const x=rand()*960,h=rand()*36+14
        poly('#245051',x-h*.23,163,x,163-h,x+h*.23,163)
      }
      box(0,160,960,160,'#418e84')
      for(let i=0;i<300;i++){
        const x=rand()*960,y=160+rand()*50
        box(x,y,3+rand()*43,2,Math.abs(x-600)<50?'#ffe498cc':'#bcf6dc66')
      }
      poly('#294538',0,138,280,151,489,204,696,214,870,165,960,162,960,320,0,320)
      place(Landmark.lookout,785,191,1.36)
      ridge('#6c914e',218,18,0)
      ridge('#bdab52',264,26,5)
      const way=t=>[752+65*Math.sin(6*t)-127*t,198+141*t,5+177*t*t]
      const trail=lane(way)
      trail('#866346',-1.28,1.28);trail('#c09260',-1.15,1.15);trail('#c1aa8e',-.96,.96)
      for(const i of [-.49,.49])trail('#75645488',i-.1,i+.1)
      for(let i=0;i<140;i++){
        const [x,y,r]=way(rand())
        ellipse(x+r*(rand()*2-1),y,.7+rand()*r*.06,.3+r*.01,i%2?'#68534480':'#fff3c8b3')
      }
      for(const [x,y,h] of [[363,207,1.2],[401,239,2.1],[454,232,1.4],[857,216,1.76],[928,268,2.82]])
        place(Landmark.fir,x,y,h)
      // Stacked timber beside the approach to the mill.
      for(let j=2;j>=0;j--)for(let i=0;i<4-j;i++){
        const x=790+i*31+j*16,y=278-j*26
        poly('#5c382b',x,y-15,x+116,y-37,x+116,y-11,x,y+15)
        line('#a76339',4,x,y-11,x+111,y-33)
        disc(x,y,16,'#473125');disc(x,y,13,'#f0bd70');disc(x,y,9,'#ce8843');disc(x,y,7,'#e9a656')
      }
      ridge('#173731',337,25,2)
    }else if(name==='arroyo'){
      sky('#643c63','#ed6a4d','#ffbb57','#ffe794')
      disc(657,89,69,'#ffb85b5c');disc(657,89,50,'#fff1a6')
      haze('#ff9e555e',25)
      ridge('#d86b40',161,19,3)
      for(const [x,y,w] of [[202,81,96],[420,65,111],[720,97,31],[781,41,107]]){
        poly('#803737',x-53,183,x-10,y+37,x,y,x+w,y-3,x+w+15,y+52,x+w+75,190)
        poly('#bf4d35',x-30,146,x-10,y+37,x,y,x+w*.61,y-1,x+w*.54,y+15,x+w*.49,129)
        line('#ff9646',5,x-2,y,x+w*.42,y-3,x+w*.68,y)
        for(let j=0;j<6;j++)line('#ed7239',3,x+w*rand()*.47,y,x+w*.29,y+14+rand()*44)
      }
      for(const [x,q] of [[380,.86],[555,.66],[738,.42],[904,1.06]])place(Landmark.hoodoo,x,174,q)
      ridge('#9a3934',177,13,0)
      ridge('#f58235',182,18,5)
      ridge('#ffb952',230,19,4)
      for(let i=0;i<96;i++)ellipse(rand()*960,191+rand()*139,rand()*69,1.6,'#d75d37a1',-.13)
      const way=t=>[615+122*Math.sin(5.6*t)+109*t,177+t*156-15*Math.exp(-((t-.55)**2)*30),5+207*t*t]
      const trail=lane(way)
      trail('#bf4a30',-1.1,1.1);trail('#e26b37',-1,1)
      for(const i of [-.63,-.41,.31,.52])trail('#87352a80',i-.06,i+.06)
      for(const j of [35,38,41]){
        const [x,y,w]=way(j/64)
        poly('#ffd77a',x-w,y,x,y-11,x+w,y,x+w,y+4,x,y-6,x-w,y+4)
      }
      for(const [x,y,q] of [[397,214,1.43],[460,212,.81],[866,204,.75],[912,261,1.6]])
        place(g=>Landmark.cactus(g,1),x,y,q)
      ridge('#853439',329,20,0)
    }else if(name==='fjord'){
      sky('#37638f','#9dcdd4','#ffe0b0')
      disc(719,100,44,'#fff7ce')
      haze('#fffdeb86',23)
      ridge('#7696b1',139,23,7)
      // Granite spurs descend to the water on the shaded side.
      for(const [x,y,w] of [[114,39,191],[345,65,140],[540,29,178],[909,61,168]]){
        poly('#3f6884',x-w,161,x-w*.5,y+42,x-w*.38,y+49,x,y,x+w*.3,y+21,x+w,161)
        poly('#284860',x+w*.04,y+8,x+w*.3,y+21,x+w,161,x+w*.11,161,x-w*.09,110)
        poly('#eefaff',x-w*.38,y+49,x,y,x+w*.3,y+21,x+w*.51,y+61,x+w*.16,y+37,x+w*.13,y+47,x,y+23,x-w*.21,y+56,x-w*.2,y+38)
      }
      box(0,153,960,166,'#267c93')
      for(let i=0;i<480;i++){
        const x=rand()*960,y=154+rand()*170
        box(x,y,3+rand()*38,1+rand()*1.6,Math.abs(x-704)<50?'#ffe6abbb':'#9fe8f4a1')
      }
      poly('#23445b',738,205,771,182,822,162,908,155,960,133,960,211)
      poly('#669668',763,190,844,152,960,133,895,167)
      place(Landmark.lighthouse,848,166,1.24)
      for(const [x,y] of [[735,61],[778,79],[700,68]])line('#2e4764',2,x-9,y-4,x,y,x+7,y-6)
      poly('#244657',0,122,457,150,631,173,772,213,844,211,694,282,960,316,960,318,0,318)
      poly('#609268',0,114,511,163,741,211,614,273,0,318)
      for(let i=0;i<6;i++){
        const x=387+i*37,y=174+i*4
        box(x,y-21,34,21,i%3?'#b93d3b':'#ffaa49')
        poly('#ebf7ef',x-4,y-18,x+17,y-37,x+38,y-18)
        box(x+6,y-14,6,8,'#183854');box(x+21,y-13,8,13,'#28425b')
      }
      const way=t=>[617+84*Math.sin(6.7*t)+43*t,181+t*152,4+164*t*t]
      const strip=lane(way)
      strip('#294451',-1.4,1.4);strip('#f7e7c5',-1,1);strip('#344857',-.92,.92)
      for(let j=0;j<64;j+=5)strip('#ffcf65',-.027,.027,j,j+3)
      for(let j=0;j<15;j++){
        const t=j/14,[x,y,w]=way(t),v=x+w*1.17
        line('#e9ffff',2+t*6,v,y,v,y-4-27*t)
        line('#ff4a3e',2+t*6,v,y-4-25*t,v,y-4-19*t)
      }
      place(Landmark.fir,393,258,1.54);place(Landmark.fir,434,237,1.04)
    }else if(name==='endurance'){
      sky('#13204b','#5f5189','#e88784','#ffc26e')
      disc(618,100,53,'#ffbaa34f');disc(618,100,40,'#ffdb95')
      haze('#f6acc65c',21)
      ridge('#624562',137,11,3)
      for(let i=0;i<90;i++){
        const x=i*11,y=118+rand()*25,w=rand()*12+6
        box(x,y,w,45,'#2c3050')
        for(let j=0;j<6;j++)box(x+2,y+3+j*5,w*.37,2,j%3?'#ffc672':'#82bce6')
      }
      box(0,151,960,170,'#243653')
      for(let i=0;i<480;i++){
        const x=rand()*960,y=151+rand()*165
        box(x,y,3+rand()*23,1+rand()*2,Math.abs(x-612)<75?'#ffc7718c':i%3?'#58769975':'#7bbccc96')
      }
      place(Landmark.yacht,465,188,.51)
      poly('#161e38',688,198,766,155,840,154,962,190,962,226)
      place(Landmark.lighthouse,798,162,1.35)
      poly('#ffeeb538',792,45,795,51,410,112,410,83)
      const bend=t=>[558+142*Math.sin(t*4.9)+193*t,176+t*155,7+187*t*t]
      const strip=lane(bend)
      strip('#141d32',-1.32,1.32);strip('#92d5eb',-1.12,1.12);strip('#30304c',-1,1)
      for(let i=0;i<64;i+=4)for(const side of [-1,1])strip('#ffa83d',side,1.12*side,i,i+2)
      for(const i of [-.73,-.42,.41,.64]){
        strip(i<0?'#e32948':'#76bcfc',i-.062,i+.062)
        strip(i<0?'#ffb975':'#f0fbfc',i-.017,i+.017)
      }
      for(const t of [.12,.31,.51,.71,.84,.96]){
        const [x,y,r]=bend(t)
        place(Landmark.floodlight,x+1.24*r,y,.18+1.21*t)
      }
      ridge('#0d1729',346,39,5)
    }else if(name==='mesa'){
      sky('#167db2','#8fd5e0','#ffe4b6')
      disc(576,67,39,'#fff8c9')
      haze('#fffcdd9c',19)
      ridge('#b5745c',159,13,5)
      for(const [x,y,w] of [[112,54,202],[375,85,82],[681,51,179],[858,81,89]]){
        poly('#9c4034',x-67,194,x-12,y+62,x,y,x+w,y+3,x+w+25,129,x+w+76,194)
        poly('#d35b36',x-52,185,x-8,y+60,x,y,x+w*.57,y+4,x+w*.42,y+22,x+w*.35,129,x+w*.27,164)
        for(let j=0;j<8;j++){
          const dx=x+j*w*.13
          line(j%2?'#ffb35e':'#f58941',6,dx,y+1,dx+3,y+9,dx+1,y+14+rand()*51)
        }
        line('#ffcb78',6,x-5,y,x+w*.39,y-4,x+w,y+3)
        line('#f7904c',4,x-18,y+70,x+w*.55,y+74,x+w+17,y+73)
      }
      for(const [x,q] of [[442,.58],[480,1.03],[526,.71],[690,1.51],[871,1.08]])
        place(Landmark.hoodoo,x,188,q)
      ridge('#e4763b',178,8,1)
      ridge('#ffc36d',209,18,0)
      for(let i=0;i<110;i++){
        const x=rand()*960,y=199+rand()*120
        ellipse(x,y,rand()*43,1.7,i%2?'#e3783f91':'#ffdda676',-.09)
      }
      const lineOfFlight=t=>[561+131*Math.sin(t*4.95)+118*t,172+t*175-29*Math.exp(-((t-.58)**2)*33),5+181*t*t]
      const trail=lane(lineOfFlight)
      trail('#9f4231',-1.26,1.26);trail('#d5733f',-1.1,1.1);trail('#ea9956',-.97,.97)
      for(const i of [-.73,-.43,.26,.52])trail('#bc5c3591',i-.07,i+.07)
      for(let j=38;j<43;j+=2){
        const [x,y,w]=lineOfFlight(j/64)
        poly('#ffd980',x-w,y,x,y-9,x+w,y,x+w,y+4,x,y-4,x-w,y+4)
      }
      place(g=>Landmark.cactus(g,2),432,297,1.45)
      place(g=>Landmark.cactus(g,1),918,288,1.95)
      ridge('#893833',332,19,0)
    }else if(name==='forest'){
      sky('#447d9b','#a3c7c1','#ffdfa1')
      disc(690,78,39,'#fff1b4');haze('#f4f4d780',31)
      ridge('#59878c',128,33,2)
      ridge('#346262',135,24,6)
      ridge('#264f45',172,12,5)
      for(let i=0;i<120;i++){
        const x=rand()*960,y=160+rand()*40,h=12+rand()*47
        poly('#234f43',x-.23*h,y,x,y-h,x+.23*h,y)
      }
      place(Landmark.lookout,791,173,1.45)
      ridge('#649151',192,14,0)
      ridge('#9ca455',241,18,4)
      const bend=t=>[656+143*Math.sin(7*t)+44*t,180+146*t,4+132*t*t]
      const trail=lane(bend)
      trail('#6a5038',-1.27,1.27);trail('#c58d58',-1.16,1.16);trail('#a59a87',-.97,.97)
      for(const i of [-.57,-.28,.26,.51])trail('#57463c72',i-.08,i+.08)
      for(let i=0;i<300;i++){
        const [x,y,r]=bend(rand())
        ellipse(x+r*(rand()*2-1),y,.9+r*rand()*.043,.42+r*.007,i%3?'#574d3f6b':'#f1dfbd9d')
      }
      for(const [x,y,h] of [[370,254,1.41],[460,261,1.84],[495,251,.98],[904,219,1.25],[951,258,2.51]])
        place(Landmark.fir,x,y,h)
      for(let j=1;j<15;j++){
        const t=j/14,[x,y,r]=bend(t),v=x+1.28*r
        line('#41312b',3*t+1,v,y,v,y-41*t)
        line('#fcdf93',5*t+1,v,y-37*t,v,y-32*t)
        line('#ea4b21',5*t+1,v,y-32*t,v,y-23*t)
      }
      ridge('#173731',331,20,1)
    }else if(name==='canyon'){
      sky('#246792','#86c6cb','#ffdea2','#ff9b55')
      for(const [x,y,r] of [[398,87,57],[470,40,21]]){
        disc(x,y,r*1.29,'#ffe68939');disc(x,y,r*1.1,'#fff49668');disc(x,y,r,'#fff9c2')
      }
      haze('#fff7da80',14)
      ridge('#d88461',156,22,3)
      for(let i=0;i<33;i++){
        const x=rand()*960,y=100+rand()*49,w=12+rand()*42
        poly('#b96051',x-30,188,x,y,x+w,y-4,x+w+5,y+8,x+w+7,155,x+w+21,188)
        poly('#ffb764',x-20,168,x,y,x+w,y-4,x+7,y+6,x+4,141)
      }
      for(const [x,y,q] of [[36,206,1.9],[163,180,1.2],[202,198,1],[365,189,.42],[821,155,.71],[780,168,.53]])
        place(Landmark.hoodoo,x,y,q)
      for(const [x,q] of [[249,.83],[299,1.37],[689,.88],[728,.72]])place(Landmark.spire,x,180,q)
      ridge('#faa24e',169,10,0)
      ridge('#ffd175',188,8,3)
      for(let i=0;i<50;i++)ellipse(rand()*960,192+rand()*136,40+rand()*78,1.8,'#e6903a8a',-.065)
      const road=lane(t=>[666+102*Math.sin(t*5.8)-56*t,172+t*150,5+168*t*t])
      road('#c66439',-1.25,1.25);road('#462d3e',-1,1);road('#78514a',-.87,.87)
      for(const side of [-1,1]){
        road('#49f5fc',.91*side,.97*side)
        for(let i=20;i<64;i+=4)road('#f9f2c3',.76*side,.84*side,i,i+2)
      }
      // Erosion has opened a sun gate in the east wall.
      poly('#633348',421,251,482,177,525,88,623,40,790,23,913,-6,961,-6,961,277,826,211,
        822,150,797,121,764,101,670,98,633,122,615,174,628,209,597,223)
      poly('#a6473e',419,246,469,179,505,68,605,31,727,20,785,4,959,0,962,222,827,193,
        814,114,759,78,661,87,605,121,579,182,589,211)
      poly('#e36a3f',405,241,466,156,513,52,576,28,739,12,755,34,594,64,530,157,542,192)
      poly('#ffb45c',439,198,502,43,548,35,482,130,484,161)
      poly('#ff954e',494,69,507,37,635,12,758,6,613,27)
      poly('#f58941',806,30,842,-4,899,-4,857,61,864,167,848,141)
      for(const i of [0,8,19,34,36])line('#7137498c',2,481-i*.4,115+i,566-i*.4,99+i,639,67+i*.3,806,50+i*.3)
      place(Landmark.hoodoo,921,272,2.45)
      ridge('#743642',327,24,0)
    }else if(name==='foundry'){
      sky('#141431','#4a306d','#e4565e','#ffb953')
      for(let i=0;i<130;i++)disc(rand()*960,rand()*110,rand()+.35,'#d7eeff98')
      haze('#26184b44',19)
      ridge('#763754',148,30,4)
      poly('#352444',77,180,242,123,320,54,364,58,420,119,563,181)
      for(let i=0;i<9;i++){
        const x=319+5*i,k=7*(i-4)
        const points=[x,56]
        for(let j=1;j<=12;j++)points.push(x+k*j*j/74+rand()*9-5,56+8*j)
        line('#e12f31',5+rand()*4,...points)
        line(i%3?'#ff7430':'#ffe974',2+rand()*2,...points)
      }
      for(let i=0;i<24;i++)ellipse(333+rand()*i*5,53-i*3,4+i*1.3,4+i*.8,'#8f395747')
      ellipse(341,55,24,4,'#ffec9e')
      ridge('#482643',167,20,2)
      // Steam stacks, hoists and cooling towers reflected in the spillway.
      for(let i=0;i<55;i++){
        const x=rand()*960,h=12+rand()*(x<460&&x>200?33:98),w=7+rand()*19
        box(x,189-h,w,h,'#281b39');box(x,190-h,w,2,'#ff9f47')
        for(let j=5;j<h;j+=9)box(x+1,189-h+j,w*.6,3,j%4?'#f65034':'#8de1f0')
      }
      box(0,179,960,139,'#f64024')
      for(let i=0;i<280;i++)ellipse(rand()*960,180+rand()*138,rand()*85+5,rand()*5,i%3?'#ff9737':'#ffe972')
      for(let i=0;i<100;i++){
        const x=rand()*960,y=183+rand()*124,q=rand()*21+2
        poly('#722539',x-q,y,x-.4*q,y-q*.24,x+q,y,x+q*.62,y+q*.17,x-q,y+q*.3)
      }
      for(const [x,h] of [[170,91],[500,126],[806,158],[877,115]]){
        const y=204-h,r=h*.29
        poly('#17162e',x-r,207,x-r*.59,y+20,x-r,y,x+r,y,x+r*.59,y+20,x+r,207)
        box(x-8,y+7,13,h-9,'#423552');box(x+10,y+9,3,h,'#fe612d')
        for(const y0 of [y,y+18,y+24,186]){
          ellipse(x,y0,r+6,7,'#1c162e');ellipse(x,y0-3,r+6,7,y0===y?'#ffc74f':'#f15847')
          ellipse(x,y0-5,r+4,6,'#392950')
        }
        for(let i=0;i<18;i++)ellipse(x+i*.9,y-8-i*2,r*.77,11+i*.6,'#eb9abc19')
      }
      for(const [x,q] of [[588,1.2],[690,1.76],[928,2.15]])place(Landmark.spire,x,205,q)
      const deck=t=>[530+230*Math.sin(4.3*t),184+t*144,12+178*t*t]
      for(const t of [.1,.25,.39,.52,.66]){
        const [x,y,r]=deck(t)
        poly('#201729',x-r*.6,y,x+r*.6,y,x+r*.4,y+74*t,x-r*.4,y+74*t)
        ellipse(x,y+74*t,r*.42,r*.07,'#ffad40')
      }
      const bridge=lane(deck)
      lane(t=>{const [x,y,r]=deck(t);return [x,y+r*.19,r]})('#221c36',-1.42,1.42)
      bridge('#151223',-1.42,1.42);bridge('#ff722c',-1.09,1.09);bridge('#fff2a8',-1,1);bridge('#322d46',-.94,.94)
      for(let i=0;i<64;i+=4){
        bridge('#e14e3e',-.05,.05,i,i+2)
        for(const side of [-1,1])bridge('#7aecff',1.21*side,1.32*side,i,i+2)
      }
      for(const x of [0,78,148,183,234,295,836,902,963]){
        const y=197+rand()*89
        poly('#17152d',x-59,330,x-40,y,x+46,y-24,x+49,327)
        poly('#473151',x-42,y,x-20,y-23,x+17,y-27,x+46,y-24,x+1,y)
        line('#fc7231',3,x-40,y,x+1,y,x+46,y-24)
      }
      for(let i=0;i<92;i++){
        const x=rand()*960,y=rand()*300
        line('#ffe458',1.7,x,y,x+2,y-2-rand()*5)
      }
    }else if(name==='lemans'){
      sky('#0a1944','#414184','#bf7090','#ffaf72')
      haze('#faaf9852',17)
      ridge('#27284c',155,9,1)
      place(g=>Landmark.wheel(g,0),798,207,.79)
      for(let i=0;i<32;i++){
        const t=Math.PI*i/16
        disc(798+82*Math.cos(t),107+82*Math.sin(t),2.4,i%3?'#ffffbc':'#95f9ff')
      }
      for(let i=0;i<270;i++){
        const x=i*4,y=115+rand()*44+Math.max(0,x-650)*.16
        poly('#171d37',x-11,215,x,y,x+12,215)
      }
      box(0,199,960,119,'#141d35')
      for(const x of [91,388,538,901]){
        line('#122341',5,x,201,x,64)
        for(let i=-2;i<=2;i++){
          disc(x+9*i,65,14,'#d7f2fb26');disc(x+9*i,65,3.8,'#f6fff7')
        }
      }
      const road=lane(t=>[641-88*Math.sin(t*4.6),180+t*145,8+171*t*t])
      road('#225998',-1.56,1.56);road('#e2ebff',-1,1);road('#322f4b',-.96,.96)
      for(let i=0;i<64;i+=4)for(const side of [-1,1])road('#ffcf40',side,1.41*side,i,i+2)
      for(const i of [-.48,-.27,.24,.61]){
        road(i<0?'#ff3939':'#6cc5fa',i-.06,i+.06)
        road(i<0?'#ffe7a5':'#e7feff',i-.02,i+.02)
      }
      // The long exposure continues beneath the ribbed footbridge.
      const arc=[]
      for(let i=-32;i<=32;i++)arc.push(572+i*4,210-Math.sqrt(1-(i/32)**2)*109)
      for(const [ink,w] of [['#0f1731',64],['#dae5e7',59],['#263559',50]])line(ink,w,...arc)
      for(let i=-12;i<=12;i++){
        const t=i*.119
        line('#60708b',3,572+110*Math.sin(t),210-93*Math.cos(t),572+149*Math.sin(t),210-130*Math.cos(t))
      }
      for(let i=0;i<9;i++){
        const x=572+(i-4)*13
        box(x-6,205-Math.sqrt(1-((x-572)/128)**2)*109,12,10,i%2?'#4096e1':'#ffda63')
      }
    }else if(name==='mugello'){
      sky('#2888b7','#9ad3e6','#ffeeb5')
      haze('#fffcdf90',26)
      ridge('#52848c',123,33,2)
      ridge('#3c706c',134,25,4)
      ridge('#98ac49',171,15,0)
      ridge('#e7bd56',193,16,5)
      for(let i=0;i<19;i++){
        const x=616+rand()*226,y=132+rand()*20,w=34+rand()*20
        box(x,y-24,w,30,'#ffd484');box(x+w-13,y-24,13,30,'#b55633')
        poly('#a83629',x-5,y-24,x+5,y-34,x+w-8,y-34,x+w+5,y-24)
        for(let j=4;j<w-18;j+=9)box(x+j,y-18,4,8,'#652e28')
      }
      box(712,56,28,83,'#ffe2a2');box(729,56,11,83,'#b96031')
      poly('#b33522',708,56,726,20,744,56);box(723,14,3,14,'#5b4432')
      for(const x of [716,723,733])box(x,63,4,14,'#5c392a')
      ridge('#568335',163,10,6)
      for(let i=0;i<14;i++)place(Landmark.cypress,592+rand()*322,174,.22+rand()*.55)
      ridge('#8ba833',209,12,1)
      for(let i=0;i<32;i++)line('#acbe46',2,808-i*6,217,940-i*37,297)
      ridge('#608234',289,17,2)
      const road=lane(t=>[671+129*Math.sin(t*4.63),179+t*151,4+171*t*t])
      road('#0a875d',-1.4,1.4);road('#f4f2d9',-1.26,1.26);road('#e32f2a',-1.12,1.12);road('#383743',-.98,.98)
      for(const x of [244,283,321,399,448,854,902,950])place(Landmark.cypress,x,249,.8+rand()*.8)
      for(const x of [405,462,884]){
        const y=69+rand()*34
        line('#402c2f',3,x,y,x,255)
        for(let j=0;j<3;j++)poly(['#13865a','#fffade','#ee3137'][j],x+j*16,y-j*3,x+(j+1)*16,y-j*3-3,x+(j+1)*16,y-j*3+29,x+j*16,y-j*3+32)
      }
      ridge('#122f31',331,17,6)
    }else{
      sky('#375778','#8fc7ce','#fbe7bc')
      disc(310,96,44,'#fff4ce')
      haze('#f9fff6a8',34)
      box(0,130,960,130,'#508c9b')
      for(let i=0;i<260;i++)box(rand()*900,130+rand()*95,7+rand()*39,2,'#d5ffed62')
      poly('#235364',0,127,116,137,171,172,287,202,56,227,0,205)
      poly('#53745e',255,201,402,161,596,66,677,58,890,153,966,138,966,318,280,318)
      poly('#97ab64',390,168,596,66,677,58,569,104,577,115,491,152)
      line('#344453',2,632,64,632,23);box(620,54,25,9,'#243c4a')
      for(const x of [608,620,650])line('#41535c',2,x,61,x,38)
      ridge('#457148',215,13,3)
      ridge('#8c9d4a',241,22,0)
      // Heather clumps become finer and less saturated up the mountain.
      for(let i=0;i<190;i++){
        const x=rand()*960,y=rand()*115+215,h=2+(y-215)*.11
        ellipse(x,y,h*4,h,'#355844',-.12)
        for(let j=0;j<9;j++){
          const dx=(rand()-.5)*7
          ellipse(x+dx*h,y-h*(1.4-.08*dx*dx+rand()*.8),h,h*.65,['#4c6941','#603854','#8d4774','#c76b99'][j%4],-.2)
        }
      }
      place(Landmark.cottage,824,210,1.19)
      place(Landmark.cottage,945,217,.82)
      const pass=t=>[520+108*Math.sin(t*8.21)+105*t,160+165*t,3+152*t*t]
      const road=lane(pass)
      road('#45623d',-1.31,1.31);road('#e9e8ce',-1,1);road('#39454b',-.93,.93)
      for(let i=0;i<64;i+=6)road('#f7f4dc',-.025,.025,i,i+4)
      for(let i=0;i<18;i++){
        const t=(i/17)**1.4,[center,y,w]=pass(t),x=center-w*1.26-4
        line('#f7fbdf',1+t*6,x,y,x,y-4-t*34)
        box(x-(.5+3*t),y-3-t*30,1+t*6,2+t*7,'#24272b')
      }
    }
  }
  function paint(g,name){
    const {box,poly,line,disc,ellipse}=Landmark.brush(g)
    let seed=14
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    function grain(){
      // Sparse print grain, seeded so changing an option never shuffles the scene.
      for(let i=0;i<4400;i++)box(rand()*960,rand()*318,1.6,1.4,i%2?'#fff9e81f':'#18223712')
    }
    if(['isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest','spruce','arroyo','fjord'].includes(name)){
      panorama(g,name,rand)
      return grain()
    }
    const japan=name==='suzuka',italy=name==='imola',harbor=name==='monaco',sonoma=name==='sonoma'
    const oval=name==='talladega'||name==='indy',dry=name==='laguna',forest=name==='nord'
    const sky=g.createLinearGradient(0,0,0,246)
    const [top,base]=japan?['#56a5cf','#ffd1c8']:italy?['#f5905e','#ffe6a6']:harbor?['#4298d0','#fff1cc']:
      sonoma?['#84568d','#ffda6c']:dry?['#77b0d0','#ffe3ad']:forest?['#4d758b','#ebd4a8']:oval?['#46549c','#f49e7e']:['#5492b2','#e6f2e4']
    if(sonoma)sky.addColorStop(.31,'#ff9963')
    sky.addColorStop(0,top);sky.addColorStop(1,base)
    box(0,0,960,318,sky)
    const sunX=japan?557:italy?590:oval?775:harbor?819:612
    if(sonoma)disc(sunX,72,62,'#ffbd5055')
    disc(sunX,sonoma?72:90,49,japan?'#ec5352':'#fff1bd')
    for(let i=0;i<22;i++){
      const x=rand()*985,y=rand()*95+8,w=rand()*185+24
      poly('#fff5e578',x-w,y,x-.4*w,y-3,x+w*.5,y-6,x+w,y-5,x+w*.6,y-1)
    }
    // A broken silhouette of distant hills behind the buildings.
    for(let j=0;j<3;j++){
      const y=110+40*j,points=[]
      for(let x=0;x<=980;x+=10){
        const wave=Math.sin(x*.009+1+j*5)*.68+Math.sin(x*.018+j*4)*.27+Math.sin(x*.035+j)*.12
        points.push(x,y+(oval?64:0)+(harbor?x*.09-38:14)-wave*(oval?8:50)+rand()*7)
      }
      poly(sonoma?['#ae6260','#754364','#643851'][j]:italy||dry?['#d48c58','#a56a45','#8c773d'][j]:['#6284a3','#47657e','#275b68'][j],0,318,...points,980,318)
    }
    function place(x,y,q,paint,angle=0){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(q,q);paint(g);g.restore()
    }
    function hill(ink,x,y,r){ellipse(x,y,r,r*.22,ink,-.08)}
    function pine(x,y,h,ink){
      for(let k=0;k<3;k++){
        const w=h*(.11+.05*k)
        poly(ink,x-w,y-h*(.48-.24*k),x,y-h*(1-.2*k),x+w,y-h*(.48-.24*k))
      }
    }
    function poplar(x,y,h){
      box(x-1,y-h*.36,4,h*.36,'#47312b')
      ellipse(x,y-h*.55,h*.095,h*.49,'#133635')
      ellipse(x+2,y-h*.6,h*.055,h*.38,'#355432')
    }
    if(harbor){
      for(let layer=0;layer<2;layer++)for(let x=-10;x<960;){
        const w=13+Math.floor(rand()*44),h=18+rand()*(x<450?85:66)
        const y=layer?201:135+x*.042
        box(x,y-h,w,h,['#e1b089','#ffefd7','#ccc8b8','#f6e2c5'][Math.floor(rand()*4)])
        box(x+w*.74,y-h,w*.26,h,'#97695d88')
        box(x-2,y-h-2,w+3,3,'#bb6a51')
        for(let a=4;a<w*.74-2;a+=8)for(let b=5;b<h;b+=9)box(x+a,y-b,4,5,'#456070')
        for(let b=1;b<h;b+=14)box(x-1,y-b,w+2,2,'#fff2d8aa')
        x+=w+1
      }
      box(0,199,960,119,'#006d91');box(0,235,960,83,'#0397ac')
      for(let i=0;i<360;i++)box(rand()*960,200+rand()*119,2+rand()*44,1+rand()*2,i%3?'#9bf4df77':'#fff9cfad')
      for(let j=0;j<17;j++){
        const x=rand()*900,h=30+rand()*70
        line('#eeeadc',1.7,x,210,x,210-h)
        poly('#fff8e9',x-16,210,x+17,210,x+10,216,x-13,216)
      }
      place(511,243,.51,Landmark.yacht);place(734,284,1.48,Landmark.yacht)
      place(928,328,2.7,g=>Landmark.palm(g,1.7));place(153,288,2.9,g=>Landmark.palm(g,4))
    }else if(sonoma){
      // Last light over the vineyards and dry ridges of Sears Point.
      function oak(x,y,h){
        const dark='#382c38'
        line(dark,h*.1,x,y,x-h*.05,y-h*.53,x+h*.18,y-h*.78)
        line(dark,h*.045,x,y-h*.3,x-h*.25,y-h*.58,x-h*.54,y-h*.61)
        for(let j=0;j<14;j++){
          const u=(j%7)/6-.5,v=.71-.45*u*u+rand()*.09+(j<7?.074:0)
          ellipse(x+h*u,y-h*v,h*.198,h*.159,j<7?'#92512a':'#422d33',u*.45)
        }
      }
      hill('#f6b54b',222,201,412)
      hill('#de8738',861,212,329)
      for(let i=0;i<12;i++)oak(56+rand()*318,158+rand()*3,15+rand()*27)
      for(let i=0;i<7;i++)oak(697+rand()*270,164+rand()*12,14+rand()*18)
      // Converging rows of grapevines on the near slope.
      poly('#c58a34',0,161,520,158,960,203,960,318,0,318)
      for(let i=-14;i<10;i++){
        const x=444+i*14,y=157+Math.abs(i)*1.5,tip=397+i*56
        poly('#554728',x,y,tip,328,tip+34,328,x+8,y)
        poly('#989337',x,y,tip+16,318,tip+31,318,x+8,y)
        for(let j=1;j<20;j++){
          const t=j*j/400
          ellipse(x+(tip-x)*t+5,y+(318-y)*t,4+t*11,2+t*5,j%2?'#586127':'#6f722c')
        }
      }
      // A pair of red barns below the oaks, with the circuit curling away.
      for(const [x,y] of [[419,158],[475,153]]){
        box(x,y-20,50,20,'#922f32')
        poly('#ec5841',x,y,x,y-20,x+14,y-31,x+27,y-20,x+27,y)
        poly('#f7d9a6',x-4,y-20,x+13,y-34,x+40,y-34,x+55,y-20,x+27,y-20,x+13,y-31)
        box(x+7,y-16,13,16,'#522d38')
      }
      oak(406,159,68)
      hill('#df9639',906,307,342)
      // Perspective taper on the asphalt, including a stripe of rumble kerbs.
      function strip(color,left,right,from=0,to=80){
        const edge=[],back=[]
        for(let i=from;i<=to;i++){
          const t=i/80,y=160+164*t,x=627+112*Math.sin(5.7*t+.55)-15*t,w=6+108*t*t
          edge.push(x+left*w,y)
          back.unshift(x+right*w,y)
        }
        poly(color,...edge,...back)
      }
      strip('#e8ac51',-1.29,1.29)
      strip('#fff0bf',-1,1)
      strip('#3e3646',-.89,.93)
      for(let i=0;i<80;i+=6)strip('#d43d2d',-1,-.89,i,i+3)
      oak(909,237,102)
      place(823,249,2.02,g=>Landmark.pylon(g,startGrid))
      hill('#87412c',988,328,320)
      for(let i=0;i<6;i++)line('#d86c2c',4,727+30*i,327,949+30*i,261)
    }else if(italy){
      hill('#9ca04c',490,252,583)
      for(let i=0;i<90;i++)line('#78683765',3,i*13,286,i*7+180,168)
      for(let i=0;i<22;i++){
        const x=rand()*960,y=162+rand()*67
        box(x,y,48,22,'#ffcb8b')
        box(x+34,y,14,22,'#b26244')
        poly('#9c4634',x-4,y,x+4,y-10,x+37,y-10,x+51,y)
        for(let a=0;a<3;a++)box(x+5+11*a,y+4,5,9,'#5e4440')
      }
      for(let i=0;i<29;i++)poplar(rand()*960,255,38+rand()*58)
      box(365,217,595,68,'#4f4642')
      for(let i=0;i<26;i++)box(380+i*23,222,19,30,'#252c33')
      poly('#ece4c8',348,215,941,204,960,216,365,226)
      place(759,268,1.13,Landmark.tower)
      hill('#2a4634',505,333,553)
      for(const x of [58,216,550,591,885,926])poplar(x,293,76+rand()*89)
      for(let j=0;j<3;j++)line(['#138455','#fff2cc','#e94029'][j],9,452,334+j*8,960,239+j*8)
    }else if(oval){
      for(let i=0;i<80;i++)pine(i*13,230,25+rand()*57,'#30354a')
      box(0,226,960,92,'#495064')
      for(let i=0;i<3;i++)line(['#fbeace','#fff1d1','#daa34d'][i],4,390,246+19*i,940,235+15*i)
      if(name==='indy')for(let i=0;i<8;i++){
        const w=63-i*4
        box(715-w,205-20*i,w*2,23,'#2b3243');box(717-w,205-20*i,w*2,9,'#56719a')
        box(695-w,200-20*i,w*2+40,5,'#fff3e2')
        line('#fff3e2',2,715,57,715,15)
      }
      for(let i=0;i<6;i++){
        const x=180+150*i
        line('#1e3144',4,x,209,x,105)
        for(let j=-2;j<=2;j++)for(let k=0;k<2;k++)disc(x+8*j,105+8*k,3.6,'#fffdbb')
      }
      poly('#1e2636',478,318,960,164,960,318)
      for(let j=0;j<1400;j++){
        const x=500+rand()*460,y=323-(x-490)*.3+rand()*148
        box(x,y,6,5,['#f77747','#9db1cd','#faf3cd','#4365af'][j%4])
      }
    }else{
      if(japan)place(730,268,1.08,g=>Landmark.wheel(g,5))
      if(forest){
        for(let j=0;j<8;j++){
          const h=j===5?124:31+rand()*62,x=570+j*25
          box(x,185-h,27,h,'#3b4045')
          poly('#282e30',x-3,188-h,x+14,165-h,x+30,188-h)
          box(x+8,201-h,5,12,'#e3bf83')
        }
      }
      if(dry){
        for(let j=0;j<5;j++)hill(j%2?'#d5a153':'#c99244',j*176+55,255,390)
        for(let j=0;j<11;j++){
          const x=rand()*960,h=rand()*68+30
          line('#383426',7,x,262,x+4,261-h,x-11,263-h*.75)
          ellipse(x,260-h,h*.86,h*.2,'#484d2d',-.038)
          ellipse(x+15,252-h,h*.5,h*.16,'#7c7433')
        }
      }else for(let i=0;i<140;i++){
        const x=rand()*960,h=rand()*(japan?47:106)
        pine(x,242+rand()*56,28+h,i%2?'#143d42':'#225452')
      }
      hill('#133037',501,365,700)
      for(let k=0;k<3;k++){
        g.beginPath();g.moveTo(100,322+k*9);g.bezierCurveTo(678,350+k*9,631,274+k*9,960,261+k*9)
        g.strokeStyle=['#ede8d9','#d54c4c','#384452'][k];g.lineWidth=k===2?19:8;g.stroke()
      }
      if(japan){
        for(const side of [1,-1])for(let i=0;i<110;i++){
          const x=side>0?rand()*286:1022-rand()*170,y=rand()*114+(side>0?2:143)
          disc(x,y,rand()*22+5,['#b86e7f','#f797aa','#ffd0d3','#fff1ec'][i%4])
        }
        for(let i=0;i<62;i++)ellipse(rand()*960,rand()*270,5,2,'#ffe4dd',rand()*5)
      }else for(let i=0;i<12;i++)pine(768+rand()*201,327,65+rand()*118,'#0c3038')
    }
    grain()
  }
  function show(track){
    const mixed=typeof mixedSeries!=='undefined'&&mixedSeries
    const accent=mixed?'#77f3ff':me.stock?'#ffbd3d':me.kind==='pod'?'#97e3ff':
      me.kind==='bike'?'#ff97ad':me.kind==='chariot'?'#ffce80':'#dcff39'
    const key=track+accent+(track==='sonoma'?startGrid.slice(0,6).map(c=>c.number).join(','):'')
    if(key===last)return
    last=key
    const landscape=$('landscape')?.getContext?.('2d')
    if(landscape)paint(landscape,track)
    function draw(button,name,path){
      const ctx=button.querySelector?.('canvas')?.getContext?.('2d')
      if(!ctx)return
      ctx.clearRect(0,0,132,90)
      ctx.lineJoin='round'
      ctx.strokeStyle='#0a121d';ctx.lineWidth=9;ctx.stroke(path)
      ctx.strokeStyle=track===name?accent:'#dbe8eb'
      ctx.lineWidth=5;ctx.stroke(path)
      return ctx
    }
    for(const b of $('trackChoice')?.querySelectorAll?.('button')||[]){
      const name=b.dataset.track
      if(shapes[name])draw(b,name,shapes[name])
    }
    for(const b of $('stageChoices')?.querySelectorAll?.('button')||[]){
      const name=b.dataset.stage
      if(!stageLines[name])continue
      const [x,y,line,u,v]=stageLines[name]
      const path=shapes[name]??=new Path2D('M'+x+','+y+' '+line+' '+u+','+v)
      const ctx=draw(b,name,path)
      if(!ctx)continue
      const {disc,box}=Landmark.brush(ctx)
      disc(x,y,8,'#0a121d');disc(x,y,5.5,'#6ffbb8')
      box(u-9,v-9,19,19,'#0a121d')
      for(let i=0;i<9;i+=2)box(u-7+i%3*5,v-7+Math.floor(i/3)*5,5,5,'#fff')
    }
  }
  // Precomputed from the one-metre racing lines and rotated to fit each
  // thumbnail. Opening setup never samples another course or fills its cache.
  // Keep the endpoints separate for the launch dot and checkered finish.
  const stageLines={
    spruce:[10,80,'18,76 26,75 30,66 38,63 50,51 57,51 57,48 50,43 51,41 57,40 65,34 72,31 76,31 82,35 84,34 94,12 96,12 101,13 107,10 108,11 109,18 111,19 116,20',122,17],
    arroyo:[27,78,'19,80 16,80 11,76 10,73 18,53 27,43 26,36 30,29 30,28 26,25 25,23 26,18 28,16 31,15 51,19 61,17 73,20 75,18 73,11 75,10 82,14 99,15 101,17 100,22 102,23 112,22',122,25],
    fjord:[10,80,'17,74 25,72 28,70 32,63 29,54 34,50 36,51 35,56 37,59 44,62 51,60 56,63 58,63 59,42 64,35 64,29 71,24 74,24 77,27 79,26 79,25 79,19 81,16 86,15 93,18 106,11',122,10]
  }
  const shapes={
    endurance:new Path2D('M57,22 93,35 95,38 96,44 98,46 104,48 115,48 119,50 121,53 124,65 123,70 118,78 114,81 108,82 47,71 42,65 35,66 23,64 16,60 10,52 11,47 20,42 22,38 19,33 11,28 9,24 8,19 11,10 13,8 17,8Z'),
    mesa:new Path2D('M72,47 102,34 108,35 112,40 114,45 112,50 101,63 97,75 89,81 82,82 75,79 72,75 69,67 66,64 63,66 46,80 41,82 36,81 28,77 24,74 22,70 18,55 20,47 24,43 44,30 48,25 52,15 58,10 67,8 72,10 74,13 76,18 75,24 72,27 35,48 31,54 30,61 32,64 35,64Z'),
    forest:new Path2D('M75,21 103,30 105,34 106,40 107,42 109,44 120,46 122,48 122,53 121,54 119,55 102,53 93,57 89,57 85,55 73,42 68,41 63,42 61,44 61,47 65,52 76,63 82,67 87,67 113,66 118,67 123,72 124,75 123,77 118,81 113,82 81,80 70,78 54,70 39,70 34,67 21,52 20,49 21,46 29,41 30,36 25,31 14,28 10,25 9,22 8,18 10,13 12,10 15,9 34,8Z'),
    isleman:new Path2D('M38,82 27,80 30,64 28,59 29,56 25,44 24,37 20,31 19,28 24,23 26,19 26,17 31,16 37,14 43,12 48,9 52,9 55,7 61,7 76,15 80,15 83,18 85,18 91,22 95,23 102,34 102,37 103,38 106,42 111,56 113,64 112,66 109,67 112,68 110,73 111,77 107,76 106,74 95,68 91,65 84,63 81,58 72,55 68,59 68,61 65,63 64,71 62,75 58,75 55,75 48,78 46,81 43,81 41,83Z'),
    mugello:new Path2D('M67,41 119,31 123,32 125,36 125,38 123,40 113,46 112,54 109,57 106,58 80,58 77,60 73,64 70,65 47,63 44,61 39,55 36,53 20,56 15,56 11,54 9,51 7,41 8,37 11,34 31,25 35,26 40,31 44,33 68,25 71,25 74,26 75,30 74,33 71,35 60,35 50,39 19,38 15,40 14,44 16,48 20,49Z'),
    lemans:new Path2D('M15,43 10,39 7,34 9,29 13,27 14,23 17,18 19,18 55,26 57,28 60,27 92,35 94,34 96,36 119,41 125,46 116,55 105,62 96,64 92,64 87,72 80,70 72,64 62,59 58,54 55,53 50,54 46,51 40,50 36,47 27,46 25,47 23,47 21,47Z'),
    canyon:new Path2D('M44,43 67,19 68,15 69,9 72,7 74,8 83,13 83,16 83,23 91,34 95,35 103,32 106,33 108,35 109,42 107,46 100,53 97,57 92,74 89,78 85,78 72,77 69,76 64,71 62,71 60,72 55,76 42,83 39,82 35,74 33,73 26,72 25,71 23,67 24,64Z'),
    foundry:new Path2D('M81,28 114,52 115,53 114,55 113,56 112,56 102,50 94,52 92,52 80,42 77,42 75,44 73,56 70,59 62,63 60,65 59,68 57,80 56,82 53,83 51,83 44,80 41,77 41,64 36,57 37,48 36,45 33,43 21,42 19,40 17,37 20,27 22,24 26,22 37,21 39,19 42,12 49,7 52,8Z'),
    sonoma:new Path2D('M84,70 63,70 59,70 55,74 50,82 47,83 44,82 32,69 28,68 21,68 18,66 8,52 7,49 8,46 14,40 15,37 12,11 13,8 14,7 17,8 22,16 25,19 35,22 39,25 41,28 45,37 49,41 61,45 71,53 76,55 81,55 93,54 101,55 123,67 125,69 124,71 122,72 114,70Z'),
    suzuka:new Path2D('M93,37 122,49 125,53 124,58 123,59 121,60 109,56 102,58 97,54 95,53 87,54 85,52 84,47 82,45 80,44 74,43 70,44 67,46 59,57 53,58 51,55 49,42 50,36 49,34 47,35 43,45 37,48 29,49 25,48 21,46 15,41 13,40 9,42 7,47 8,49 10,50 22,52 55,50 59,49 62,46 68,34 72,34 75,31 78,31Z'),
    imola:new Path2D('M79,30 63,24 38,22 35,25 30,27 27,30 17,45 16,53 8,59 7,60 7,62 10,64 26,65 37,68 41,68 44,66 47,61 49,48 52,45 54,44 61,47 78,51 80,52 81,55 83,56 97,56 112,52 122,52 125,50 125,43 122,40 101,37Z'),
    monaco:new Path2D('M18,50 24,28 27,25 48,27 76,27 79,26 81,23 82,19 82,13 84,10 87,9 103,7 105,7 106,9 104,17 105,20 108,19 111,14 113,12 118,14 121,16 120,20 112,32 105,37 98,39 64,40 57,43 51,39 39,34 37,33 35,34 33,36 26,49 26,52 27,58 26,63 24,65 21,67 19,69 19,80 17,82 14,83 12,82 11,79Z'),
    spa:new Path2D('M23,74 14,83 12,83 14,74 16,68 28,51 30,46 33,44 38,42 52,28 89,8 94,10 100,7 103,7 116,19 116,22 113,23 107,18 104,17 95,23 80,29 79,31 78,34 79,39 82,43 85,44 104,47 106,50 105,55 106,58 119,63 120,66 117,73 115,75 110,75 102,73 94,68 82,55 77,53 67,52 64,52 53,60 46,62 39,65 37,62 36,62Z'),
    laguna:new Path2D('M42,28 33,45 34,60 36,61 40,60 44,47 47,45 50,46 55,50 56,53 55,57 43,72 43,74 44,77 64,83 68,83 72,81 90,68 99,64 99,63 95,59 96,51 94,46 89,43 67,33 64,30 62,28 57,10 56,7 54,7 52,8Z'),
    indy:new Path2D('M66,17 25,17 19,19 14,22 9,29 7,37 7,56 9,62 12,66 19,71 27,73 106,73 114,71 120,66 123,62 125,56 125,37 123,29 118,22 113,19 107,17Z'),
    nord:new Path2D('M69,73 65,72 65,76 64,79 59,82 48,83 42,82 37,69 32,66 37,62 40,58 42,53 41,52 43,47 42,44 37,43 37,42 39,40 40,36 42,36 46,37 47,35 51,32 49,29 51,24 52,19 58,21 64,21 72,18 76,12 79,11 80,12 78,16 79,17 80,14 82,11 84,7 93,9 95,10 96,12 99,13 100,16 98,17 97,21 98,27 98,29 96,31 94,36 92,39 89,40 86,40 85,42 85,43 90,44 91,46 91,47 78,66 76,72 73,74Z'),
    talladega:new Path2D('M41,26 20,29 15,32 11,36 7,43 7,51 10,58 15,63 20,66 25,67 108,67 113,65 118,62 122,58 124,53 125,46 123,39 118,33 112,29 70,24 59,24Z')
  }
  return {show}
})()
