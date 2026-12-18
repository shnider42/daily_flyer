const coords=[[356,228],[242,30],[241,21],[246,13],[257,9],[268,12],[306,31],[396,75],[440,102],[485,135],[526,169],[558,204],[732,411],[744,422],[765,435],[802,459],[819,476],[832,498],[841,518],[847,540],[852,582],[855,596],[860,610],[870,628],[955,765],[1010,852],[1025,884],[1035,908],[1046,947],[1114,1186],[1219,1548],[1244,1635],[1245,1649],[1242,1665],[1234,1677],[1222,1688],[1206,1696],[1197,1705],[1191,1715],[1186,1731],[1187,1747],[1208,1841],[1207,1857],[1204,1872],[1193,1888],[1179,1899],[940,2064],[925,2070],[910,2071],[894,2066],[881,2057],[872,2043],[868,2029],[867,2015],[872,2001],[880,1987],[892,1977],[997,1913],[1008,1901],[1014,1889],[1017,1876],[1015,1859],[972,1732],[959,1680],[928,1520],[913,1429],[910,1413],[902,1396],[892,1383],[877,1368],[860,1357],[842,1350],[822,1346],[760,1342],[736,1345],[714,1351],[692,1361],[674,1373],[653,1392],[639,1411],[625,1439],[566,1587],[513,1719],[501,1739],[488,1753],[469,1764],[451,1769],[434,1769],[417,1766],[402,1759],[378,1743],[362,1736],[342,1733],[323,1735],[305,1741],[290,1752],[281,1764],[269,1780],[172,1932],[162,1941],[151,1947],[136,1950],[120,1949],[106,1943],[41,1895],[2,1867],[-7,1854],[-17,1839],[-23,1824],[-27,1807],[-28,1789],[-25,1768],[-19,1750],[-10,1726],[3,1690],[26,1650],[51,1615],[88,1572],[151,1511],[188,1482],[220,1464],[382,1379],[405,1365],[428,1347],[448,1328],[466,1307],[482,1285],[504,1245],[522,1206],[562,1116],[569,1097],[573,1076],[574,1050],[570,1026],[546,965],[520,897],[488,813],[480,781],[473,744],[468,710],[465,680],[456,544],[458,536],[463,529],[472,527],[486,529],[501,529],[511,527],[517,520],[519,511],[515,500],[463,416],[356,228]]
const {sin,cos,atan2,hypot,abs,min,max,sqrt,PI}=Math,clamp=(x,l,h)=>max(l,min(x,h))
let circuit,L,road,gravelBeds
const wrap=s=>(s%L+L)%L,at=s=>road[wrap(Math.round(s))]
const trackCache=new Map()

// Approximate arcade runoff zones, expressed in the same track coordinates
// as the collision surface. Positive t is driver's right.
const spaGravel = [
  [146,368,-1], [958,1110,-1], [2170,2335,-1], [2298,2432,1],
  [2420,2605,-1], [2780,3070,-1], [3055,3230,1], [3560,3980,1],
  [4240,4460,-1], [4410,4650,1], [4680,4930,-1], [4930,5160,-1],
  [6500,6640,-1], [6610,6780,1]
]
const lagunaGravel = [
  [350,610,1], [670,850,-1], [870,1070,-1], [1170,1410,1],
  [1560,1780,1], [2076,2200,1], [2198,2310,-1], [2332,2560,1],
  [2760,2990,-1], [3130,3340,1]
]

// Preserve the original Spa survey sampling.
function sampleSpa(){
  let line=[],lengthM=0
  for(let i=1;i<coords.length;i++){
   let [x,y]=coords[i-1],[X,Y]=coords[i],d=hypot(X-x,Y-y)
   for(let j=0;j<d;j++)line.push({x:x+(X-x)*j/d,y:y+(Y-y)*j/d,s:lengthM+j})
   lengthM+=d
  }
  for(let i=0,j=0;i<L;i++){
   while(j<line.length-1&&line[j].s<i*lengthM/L)j++
   road.push({...line[j]})
  }
}

// Original approximation of Laguna Seca. Pairs are straight endpoints,
// sextuples are cubic controls and endpoint. The timing line splits the
// home straight, leaving space for the pit lane on the driver's right.
function sampleLaguna(){
  const segments=[
    [88,336], [80,352,76,373,76,393], [75,497], // T1
    [75,527,96,539,120,537], [141,535,154,522,162,500], // Andretti hairpin
    [201,383], [211,353,238,345,264,364], // T3
    [314,404], [346,431,344,457,318,490], // T4
    [197,641], [174,670,179,702,217,714], // T5
    [413,774], [449,785,485,779,512,758], // T6
    [704,613], [722,600,747,590,770,586], // T7
    [797,581], [818,577,823,553,805,543], // Corkscrew T8
    [789,534], [771,524,764,503,773,478], // T8a
    [778,464], [800,402,766,357,693,325], // Rainey Curve
    [472,228], [433,211,412,191,402,154], // T10
    [350,-40], [341,-74,300,-88,282,-52], [172,168] // T11 and finish
  ]
  const line=[{x:172,y:168,s:0}]
  function add(x,y){
    const prev=line[line.length-1]
    line.push({x,y,s:prev.s+hypot(x-prev.x,y-prev.y)})
  }
  for(const segment of segments){
    if(segment.length===2){add(...segment);continue}
    const {x,y}=line[line.length-1], [a,b,c,d,X,Y]=segment
    for(let i=1;i<=96;i++){
      const t=i/96,u=1-t
      add(x*u**3+3*a*u*u*t+3*c*u*t*t+X*t**3, y*u**3+3*b*u*u*t+3*d*u*t*t+Y*t**3)
    }
  }
  // Sample by distance so each index corresponds to one metre.
  const scale=L/line[line.length-1].s
  for(let i=0,j=1;i<L;i++){
    const s=i/scale
    while(line[j].s<s)j++
    const a=line[j-1],b=line[j],t=(s-a.s)/(b.s-a.s)
    road.push({x:(a.x+(b.x-a.x)*t)*scale,y:(a.y+(b.y-a.y)*t)*scale})
  }
}

// Distance along the lap (m), elevation (m), uphill grade (fraction).
// Spa's official access map, p. 3, gives altitude markers from 373 to
// 470 m. Intervening points fit the compression, 17% climb and crest.
const spaElevation=[
  [0,418,.029], [220,424,0], [310,419,-.057], [690,403,-.059],
  [890,391,-.055], [920,390.2,0], [1060,403.46,.17], [1130,415,.158],
  [1260,430.2,.085], [1490,446,.04], [2200,463,.028], [2470,470,0],
  [2870,455,-.061], [3110,438,-.08], [3600,402,-.057], [4280,377,-.012],
  [4740,375,-.005], [5100,373,0], [5700,388,.033], [6000,398,.028],
  [6540,408,.015]
]

// Approximate Laguna profile, matching IMSA's 55 m relief and the raceway's
// racing line guide. T6 dips before the climb. From 2147 m the Corkscrew
// drops 59 ft in 450 ft, reaching 12% at T8 and 18% at T8A, then continues
// downhill for a total of 109 ft to the Rainey Curve. Control tangents
// include the allowance for smoothing so these are the final road grades.
const lagunaElevation=[
  [0,8,.038], [220,15.3,0], [496,3.2,-.017], [770,0,0], [955,1.2,0],
  [1300,.8,0], [1570,19.2,0], [1645,18,0], [1760,25,.101],
  [2000,51,.096], [2080,55,0], [2147,53.45,-.057], [2170,51.3,-.13],
  [2257,39.9,-.1907], [2284,35.47,-.138], [2420,20.23,-.07],
  [2880,5,0], [3040,6.2,0], [3250,2.7,0]
]

// Indianapolis Motor Speedway oval. The 5/8 mile straights, 1/8 mile
// chutes and four 1/4 mile quarter-circles are scaled to the metre grid.
// https://www.indycar.com/news/2023/05/05-19-setup-indy
function sampleIndy(){
  const long=L/4,short=L/20,arc=L/10,r=arc*2/PI
  const x=short/2+r,y=long/2+r
  // Start halfway down the west straight, racing south, infield on the left.
  const starts=[[-x,-long/2,PI/2,long],[-short/2,y,0,short],
    [x,long/2,-PI/2,long],[short/2,-y,-PI,short]]
  for(let i=0;i<L;i++){
    let s=wrap(i+long/2),j=0
    while(j<3&&s>=starts[j][3]+arc){
      s-=starts[j][3]+arc
      j++
    }
    const [a,b,heading,len]=starts[j],d=min(s,len),theta=heading-(s-d)/r
    const turn=s>=len?j+1:0
    // Ease in the crossfall and extra ten feet of pavement near each
    // tangent. The centre line stays level, the outside wall rises.
    const u=clamp(min(s-len,len+arc-s)/42,0,1),banking=u*u*(3-2*u)
    road.push({
      x:a+d*cos(heading)+r*(sin(heading)-sin(theta)),
      y:b+d*sin(heading)+r*(cos(theta)-cos(heading)),
      turn,bank:banking*9.2*PI/180,halfWidth:(25+5*banking)*.3048,
      groove:turn?sin(PI*(s-len)/arc)**2:0,
      height:0,grade:0,vertical:0
    })
  }
}

// Talladega. Approximate circular turns and a shallow front dogleg joined
// by tangent straights. Distance and crossfall references:
// https://www.talladegasuperspeedway.com/track-facts/
// https://www.nascar.com/news-media/2020/10/01/talladega-101-tv-schedule-key-stats-goodyear-tires-more/
// https://www.nascar.com/news-media/2022/04/21/cup-series-2022-talladega-superspeedway-start-finish-line-placement/
function sampleTalladega(){
  const foot=.3048,front=2150*foot,back=2000*foot,finish=1250*foot
  const bend=L/2-front-back,straight=480,tri=front-straight
  // Solve the chute angle so that the tri-oval arc meets the chute
  // exactly. Reflect this half lap across the centre of the backstretch.
  let low=.1,high=.25
  for(let i=0;i<44;i++){
    const a=(low+high)/2
    if(back+(bend/(PI-a)-tri/a)*sin(a)>straight*cos(a))high=a
    else low=a
  }
  const a=(low+high)/2,r=bend/(PI-a),nose=tri/a,cs=cos(a),sn=sin(a)
  const cx=(nose-r)*cs-straight*sn
  const ease=d=>{const u=clamp(.5+d/108,0,1);return u*u*(3-2*u)}
  for(let i=0;i<L;i++){
    const lap=wrap(i+finish),sign=lap>L/2?-1:1,s=min(lap,L-lap)
    let x,y,turn=0,section
    if(s<tri){
      x=cx-nose*cos(s/nose);y=nose*sin(s/nose)
      section='Tri-oval'
    }else if(s<front){
      x=-r*cs-(front-s)*sn;y=back+r*sn-(front-s)*cs
      section='Frontstretch'
    }else if(s<front+bend){
      const theta=a+(s-front)/r
      x=-r*cos(theta);y=back+r*sin(theta)
      const half=s<front+bend/2?1:2
      turn=sign>0?half:5-half
      section='Turn '+turn
    }else{
      x=r;y=L/2-s
      section='Backstretch'
    }
    const bank=3+13.5*ease(tri-s)+30*ease(s-front)-31*ease(s-front-bend)
    road.push({x,y:y*sign,turn,section,bank:bank*PI/180,
      halfWidth:24*foot,height:0,grade:0,vertical:0})
  }
}

// Original arcade layout for the Nordschleife. Each section starts at a
// lap metre. Each bend specifies centre, span in metres and signed turn in
// degrees. Long arcs, short links and room for the T13 grid are intentional.
// The lap is clockwise, with a net change in heading of exactly 360°.
const nordSections=[
  [0,'T13', [285,115,-112], [520,100,33], [820,132,49]],
  [940,'Hatzenbach', [1030,116,-22], [1160,75,-31], [1240,76,67], [1345,54,25], [1410,67,-34], [1500,64,44], [1570,68,-66]],
  [1670,'Hocheichen', [1750,102,74], [1850,86,-47]],
  [1950,'Quiddelbacher Höhe', [2140,130,17]],
  [2340,'Flugplatz', [2530,105,36], [2650,125,31], [3010,92,-17], [3180,66,9], [3370,82,-8]],
  [3420,'Schwedenkreuz', [3700,180,-31]],
  [3890,'Aremberg', [4070,168,132]],
  [4190,'Fuchsröhre', [4330,95,-20], [4530,82,-14], [4670,80,7], [4830,114,-13], [5000,125,-21], [5110,73,-21]],
  [5120,'Adenauer Forst', [5220,85,56], [5340,90,-105], [5440,76,89]],
  [5710,'Metzgesfeld', [5860,137,-52], [6150,104,-82], [6270,61,29]],
  [6380,'Kallenhard', [6560,117,117], [6830,70,-48], [6910,64,26], [7110,201,67], [7270,66,16]],
  [7380,'Wehrseifen', [7510,65,32], [7610,92,-138], [7730,97,56]],
  [7930,'Breidscheid', [8010,70,17], [8140,86,-74], [8260,107,-39]],
  [8340,'Ex-Mühle', [8430,90,69], [8830,90,-26]],
  [9000,'Bergwerk', [9240,150,108], [9460,75,13]],
  [9580,'Kesselchen', [9680,90,-22], [9950,110,-14], [10220,107,-23], [10590,153,22], [10810,135,-35], [11050,125,-23]],
  [11200,'Klostertal', [11330,110,33], [11670,193,150], [11930,94,-10]],
  [12000,'Karussell', [12180,180,-194]],
  [12320,'Hohe Acht', [12430,84,34], [12590,63,21], [12680,71,-31], [12850,80,-44], [12940,71,43], [13070,112,78], [13250,69,-18], [13450,94,41]],
  [13550,'Wippermann', [13640,130,-55], [13770,76,44]],
  [13890,'Eschbach', [13980,129,67], [14120,95,-63], [14300,100,-34]],
  [14375,'Brünnchen', [14420,89,72], [14650,110,96]],
  [14750,'Eiskurve', [14830,107,-80], [14950,64,22]],
  [15030,'Pflanzgarten', [15140,99,-18], [15300,91,-27], [15450,82,11], [15670,125,42], [15830,92,35], [15960,120,-32], [16160,80,-19]],
  [16250,'Stefan-Bellof-S', [16360,142,41], [16540,86,-21], [16660,108,30]],
  [16810,'Schwalbenschwanz', [16940,101,46], [17110,125,-73]],
  [17225,'Kleines Karussell', [17335,110,-104], [17490,77,-23]],
  [17580,'Galgenkopf', [17670,76,40], [17800,78,18], [17980,233,73]],
  [18100,'Döttinger Höhe'],
  [19630,'Tiergarten', [19810,112,-20], [19980,110,17], [20130,85,-28]],
  [20190,'Hohenrain', [20280,86,79], [20390,77,-48], [20500,72,66]]
]
const nordGravel=[
  [211,390,1],[1180,1350,-1],[3920,4230,-1],[5210,5470,1],
  [6440,6720,-1],[7510,7740,1],[9110,9410,-1],[11510,11860,-1],
  [14350,14740,-1],[14800,14960,1],[15590,15840,-1],[20180,20390,-1]
]
// Original, metre-paced arcade layouts. The three GP courses use FIA maps
// (Japan 2026, Imola and Monaco 2025) for corner order and lap lengths.
// GP turn directions were checked against github.com/bacinger/f1-circuits.
// Signed arcs and grades are tuned for the game. Monaco's hairpin opens
// a little wider and the timing seams leave room for both grids.
// Each section starts at a lap metre and groups its bends as
// [apex metre, span in metres, signed heading change in degrees].
const worldTracks={
  // Arcade distances, angles and profiles, with room for the stock grid.
  // Mugello turn order and heights follow mugellocircuit.it/en/the-track.
  // Headings checked against bacinger/f1-circuits (public/LICENSE.txt).
  mugello:{
    length:5245,heading:-66,map:[-15,24,0.20455,0.13],
    sections:[
      [0,'Rettifilo'],
      [600,'San Donato',[748,185,166.493]],
      [880,'Luco',[971,64,-65.111]],
      [1030,'Poggio Secco',[1107,106,88.303]],
      [1360,'Materassi',[1519,65,-58.49]],
      [1572,'Borgo San Lorenzo',[1622,82,64.23]],
      [1810,'Casanova',[1964,72,51.479]],
      [2050,'Savelli',[2126,118,-71.577]],
      [2245,'Arrabbiata 1',[2443,226,96.982]],
      [2590,'Arrabbiata 2',[2690,139,73.982]],
      [2870,'Scarperia',[3050,98,79.486]],
      [3120,'Palagio',[3190,100,-73.799]],
      [3400,'Correntaio',[3654,243,202.513]],
      [3820,'Biondetti 1',[3901,65,-37.974]],
      [3956,'Biondetti 2',[4005,65,36.978]],
      [4230,'Bucine',[4527,243,-193.495]],
      [4800,'Rettifilo']
    ],
    gravel:[
      [624,884,-1],[907,1047,1],[1022,1204,-1],[1549,1707,-1],
      [2035,2229,1],[2298,2803,-1],[2969,3143,-1],
      [3108,3284,1],[3501,3819,-1],[4374,4692,1]
    ],
    elevation:[
      [0,9,0.034],[264,15,0.01],[609,18,0.011],[748,21.84,0.046],
      [971,33.44,0.04],[1110,37.54,0],[1520,35,-0.009],[1622,33,-0.022],
      [1964,18.34,-0.07],[2126,7,-0.056],[2380,0,0],[2490,1,0.021],
      [2690,11.74,0.078],[2890,21,0.05],[3050,24.74,0],[3190,21.74,-0.015],
      [3440,20.3,0],[3590,21,0],[3770,17,-0.025],[3900,12.84,-0.006],
      [4050,12,0],[4547,6.6,-0.011],[4780,5,-0.003],[4940,4,0],
      [5070,5,0.018]
    ]
  },
  // The full endurance circuit, including both Mulsanne chicanes.
  // www.24h-lemans.com/en/news/explore-the-24-hours-of-le-mans-circuit-turn-by-turn-60679
  lemans:{
    length:13626,heading:-58,map:[320,2405,0.05439,-0.758],
    sections:[
      [0,'Tribunes'],
      [198,'Dunlop Curve',[332,180,42.557]],
      [444,'Dunlop Chicane',[512,61,-52.615],[585,65,90.446]],
      [625,'Dunlop Bridge'],
      [785,'Forest Esses',[892,140,40.332],[1080,157,-67.965],[1234,109,54.746],[1400,116,-26.893]],
      [1490,'Tertre Rouge',[1604,139,77.947]],
      [1775,'Mulsanne Straight'],
      [3330,'Daytona Chicane',[3510,61,54.008],[3608,99,-102.979],[3718,76,49.007]],
      [3840,'Mulsanne Straight'],
      [5190,'Michelin Chicane',[5370,61,-52.994],[5473,98,100.019],[5579,78,-46.995]],
      [5700,'Mulsanne Straight'],
      [6640,'Mulsanne Kink',[6765,156,17.328]],
      [6930,'Mulsanne Corner',[7110,84,103.785]],
      [7270,'Route d’Arnage',[7780,193,14.01],[8420,168,17.794]],
      [8780,'Indianapolis',[8890,108,35.98],[9050,91,-85.817]],
      [9360,'Arnage',[9550,54,83.414]],
      [9660,'Route du Mans',[9920,215,17.534],[10380,258,-14.219]],
      [10780,'Porsche Curves',[11000,163,49.989],[11250,144,-57.497],[11465,173,-46.18],[11700,180,82.335]],
      [11840,'Karting Esses',[11975,144,-49.798],[12260,138,35.226]],
      [12360,'Maison Blanche',[12490,120,-31.63]],
      [12810,'Ford Chicanes',[12955,62,-41.98],[13039,66,57.031],[13171,59,-54.968],[13252,78,69.042]],
      [13330,'Tribunes']
    ],
    gravel:[
      [521,661,-1],[970,1202,1],[1503,1717,-1],[3527,3701,1],
      [5392,5566,-1],[7036,7196,-1],[8973,9139,1],[9491,9621,-1],
      [11578,11834,-1],[13181,13335,-1]
    ],
    elevation:[
      [0,23,0.004],[278,24,0.001],[525,29,0.032],[674,32,0],
      [960,19,-0.041],[1180,12,0],[1325,14,0.022],[1550,21,0.01],
      [1690,22,0],[2350,15,-0.005],[3200,14,0],[3690,13,-0.003],
      [4820,11,0],[5450,12,0.002],[6090,15,0.011],[6640,24,0.014],
      [6830,25,0],[7130,18,-0.02],[7810,17,0],[8390,13,-0.006],
      [8850,5,-0.016],[9030,0,0],[9210,4,0.014],[9500,6,0],
      [10220,7,0.005],[10740,11,0.006],[11090,19,0.014],[11300,20,0],
      [11790,12,-0.009],[12160,9,0],[12480,12,0.01],[12950,20,0.005],
      [13200,21,0.004]
    ]
  },
  // Clockwise mountain loop via Ballacraine, Kirk Michael and Ramsey.
  // Section order follows the Isle of Man TT course map (2026 rules §6).
  // Kinks are grouped together and tight village turns opened up for cars.
  isleman:{
    length:60725,heading:137,map:[-3981,-7891,0.01487,-0.358],
    sections:[
      [0,'TT Grandstand'],
      [380,'St Ninian’s',[530,150,-16.057]],
      [700,'Bray Hill',[950,140,17.929],[1170,160,-15.053]],
      [1290,'Ago’s Leap',[1500,100,7.981],[1770,121,-14.049]],
      [1810,'Quarterbridge',[2050,115,103.758]],
      [2400,'Braddan Bridge',[2685,83,-68.618],[2810,98,81.164],[2980,132,-26.125]],
      [3180,'Union Mills',[3500,126,20.917],[4020,167,-15.045],[4280,97,-24.093],[4420,102,37.805],[4740,122,-12.028]],
      [4950,'Ballahutchin',[5170,175,-17.047],[5590,142,-18.049]],
      [5840,'Ballagarey',[6110,162,32.875],[6700,131,-28.087]],
      [6990,'Crosby',[7450,145,13.975],[8160,198,-5.004]],
      [8420,'The Highlander',[8680,185,-15.023],[9030,120,28.936]],
      [9160,'Greeba Castle',[9300,96,-34.077],[9500,185,46.873],[9730,150,-31.06]],
      [9910,'Greeba Bridge',[10150,121,25.959],[10320,135,-27.041],[10470,94,-50.108],[10600,88,45.906]],
      [10800,'Appledene',[11000,122,-31.045],[11320,161,32.951],[11540,130,-18.017]],
      [11710,'Gorse Lea',[11960,162,30.962],[12195,91,-23.021]],
      [12200,'Ballacraine',[12400,93,95.791],[12760,117,-34.031]],
      [12830,'Ballig',[12980,87,38.968],[13120,89,-24.013],[13290,75,-41.025],[13420,91,25.99]],
      [13500,'Laurel Bank',[13630,110,40.986],[13850,105,-67.018],[13990,96,35.997],[14140,103,-32.999]],
      [14200,'Black Dub',[14300,92,42.006],[14415,88,-40.99],[14580,107,25.007]],
      [14630,'Glen Helen',[14800,98,-67.95],[14955,97,30.015],[15140,119,84.096]],
      [15200,'Sarah’s Cottage',[15350,90,32.023],[15550,110,-42.961],[15780,135,14.007]],
      [16000,'Cronk-y-Voddy',[16210,183,-15.989],[17100,160,-20.975],[17380,110,36.068]],
      [17600,'Molyneux’s',[17740,120,-14.982],[18080,95,42.105],[18300,105,-37.909]],
      [18500,'Handley’s Corner',[18730,103,-33.916],[18930,120,38.106],[19220,177,-28.928]],
      [19450,'McGuinness’s',[19740,138,37.122],[19970,117,-20.95],[20110,91,35.118]],
      [20240,'Barregarrow',[20410,131,-22.939],[20620,114,-34.874],[20850,123,26.081]],
      [21000,'13th Milestone',[21190,110,35.138],[21470,90,-29.89],[21660,116,37.159]],
      [21840,'Kirk Michael',[22110,134,-50.724],[22340,125,58.351],[22820,133,-6.989],[23240,155,16.044]],
      [23500,'Rhencullen',[23760,120,-25.903],[23950,109,31.131],[24080,120,-22.92]],
      [24300,'Bishopscourt',[24500,144,18.055],[24800,178,-22.918],[25210,142,26.102]],
      [25400,'Alpine',[25620,157,-36.817],[26120,182,16.048],[26400,140,40.218],[26740,175,-19.931]],
      [26910,'Ballaugh Bridge',[27190,100,-24.901],[27430,112,-56.613],[27567,111,79.672]],
      [27800,'Ballacrye',[28110,140,-19.929],[28370,126,27.117],[28800,112,-34.821]],
      [29000,'Quarry Bends',[29260,114,42.248],[29460,149,-36.799],[29640,95,52.353],[29870,136,-25.888],[30050,109,19.067]],
      [30200,'Sulby Straight',[30410,147,-14.956],[30770,148,11.026]],
      [31900,'Sulby Bridge',[32220,102,67.479],[32450,117,-24.908]],
      [32510,'Ginger Hall',[32660,121,-77.422],[32930,140,47.254],[33190,129,-21.928]],
      [33300,'Kerrowmoar',[33530,95,34.145],[33720,114,-34.85],[33940,107,30.115]],
      [34200,'Glentramman',[34420,147,-20.939],[34740,145,32.12],[34950,103,-48.764],[35110,102,22.063],[35300,95,30.104]],
      [35530,'Conker Fields',[35750,124,-25.923],[36070,162,10.016],[36400,118,-22.941],[36740,139,39.138]],
      [36910,'Ramsey',[37150,153,-28.921],[37510,138,24.056],[37930,125,-30.921],[38230,81,18.032]],
      [38300,'Parliament Square',[38490,86,87.405],[38640,91,-46.858]],
      [38700,'May Hill',[38860,143,39.098],[39170,132,34.071]],
      [39200,'Ramsey Hairpin',[39400,104,-169.603]],
      [39600,'Waterworks',[39840,114,72.241],[40090,145,50.125],[40340,131,-56.859]],
      [40510,'Tower Bends',[40760,124,38.064],[41000,106,-53.898],[41150,104,35.048],[41300,102,-36.95]],
      [41500,'Gooseneck',[41780,108,149.223]],
      [42000,'Joey’s',[42220,113,-31.968],[42500,126,33.03]],
      [42650,'Guthrie’s Memorial',[42830,94,36.033],[43030,117,-61.915],[43220,125,28.022]],
      [43400,'Mountain Mile',[43750,220,-10.996],[45310,256,14.004]],
      [45500,'Mountain Box',[45740,117,-30.986],[45930,141,49.027],[46220,167,-42.977]],
      [46400,'Black Hut',[46600,168,-17.996],[46830,140,31.007],[47040,161,-26.996]],
      [47240,'Verandah',[47460,150,23.0],[47760,144,20.999],[48010,126,16.999],[48320,179,15.0]],
      [48500,'Bungalow Bridge',[48750,134,-45.991],[48950,148,-23.997],[49150,151,36.002]],
      [49300,'The Bungalow',[49540,114,-75.995],[49790,126,66.988]],
      [49900,'Hailwood’s Height',[50160,142,-24.003],[50490,150,30.991]],
      [50600,'Brandywell',[50850,141,-76.042],[51150,166,-29.014]],
      [51400,'Duke’s',[51590,111,-14.007],[51730,129,59.921],[51910,120,-62.095]],
      [52000,'Windy Corner',[52330,143,58.891],[52620,161,-33.048]],
      [52800,'33rd Milestone',[53020,130,-31.052],[53260,120,34.932],[53450,153,-43.102]],
      [53700,'Keppel Gate',[53970,149,32.925],[54160,112,-26.053]],
      [54300,'Kate’s Cottage',[54590,157,27.934],[54870,212,-15.026]],
      [55100,'Creg-ny-Baa',[55460,110,85.493]],
      [55900,'Brandish',[56230,183,-32.109],[56530,140,15.963],[56870,155,-24.075]],
      [57100,'Hillberry',[57630,167,34.843],[57930,177,-31.133]],
      [58100,'Cronk-ny-Mona',[58330,133,-38.196],[58590,157,12.965],[58770,107,-12.032]],
      [58880,'Signpost Corner',[59020,105,92.064],[59190,128,-35.19]],
      [59300,'Bedstead',[59510,131,-51.363],[59680,115,29.845]],
      [59750,'Governor’s Bridge',[59910,97,-60.498],[60080,96,147.83],[60220,85,-80.812],[60335,89,39.736]],
      [60420,'TT Grandstand']
    ],
    gravel:[],
    elevation:[
      [0,62,0.012],[460,68,0],[850,48,-0.093],[1230,20,0],
      [1450,28,0],[1700,19,-0.047],[2050,8,0],[2370,15,0],
      [2760,8,0],[3460,31,0.04],[3800,40,0],[4330,18,0],
      [4880,47,0.062],[5660,91,0.034],[6100,98,0],[6810,73,-0.016],
      [7670,64,0],[8100,73,0.032],[8560,79,0],[9440,60,-0.038],
      [10440,25,0],[11300,51,0.016],[12370,60,0],[12980,34,-0.023],
      [13300,31,0],[14300,48,0.019],[14800,54,0.023],[15350,91,0.079],
      [16090,128,0.025],[16800,140,0],[17300,133,-0.03],[18100,89,0],
      [19100,131,0.032],[19700,142,0],[20120,127,-0.054],[20630,94,0],
      [21120,106,0],[21690,88,-0.033],[22580,67,-0.021],[23270,53,0],
      [23800,64,0],[24300,52,-0.025],[25600,32,0],[26010,39,0],
      [27060,14,0],[27260,15,0],[27350,13,0],[27470,16.3,0],
      [27600,12,0],[28130,19,0.02],[28390,24,0],[29480,13,0.005],
      [30100,19,0],[32220,8,0],[32700,23,0.026],[33900,30,0],
      [34900,24,0],[35510,32,0],[36720,13,0],[37220,19,0],
      [38450,0,0],[38880,13,0.068],[39400,55,0.083],[40070,103,0.065],
      [40900,141,0.052],[41780,196,0.042],[42520,208,0.019],[43260,240,0.068],
      [44550,308,0.046],[45750,343,0.014],[46400,347,0],[47560,321,-0.009],
      [48480,325,0.014],[49540,368,0.034],[50170,411,0.061],[50500,422,0],
      [51200,403,-0.025],[51910,396,0],[52320,391,-0.045],[53060,336,-0.07],
      [53880,309,-0.006],[54350,296,-0.055],[55040,245,-0.083],[55460,215,-0.055],
      [56200,169,-0.051],[57360,105,-0.046],[57810,93,0],[58360,110,0.032],
      [58980,118,0],[59510,94,-0.06],[60100,50,0],[60330,56,0.028]
    ]
  },
  // Two original circuits. The open mesa rewards sustained boost while
  // the foundry mixes a long turbine straight with abrupt switchbacks.
  canyon:{
    length:6850,heading:-101,map:[615,-385,0.11886,0.303],
    sections:[
      [0,'Sun Gate'],
      [800,'Split Rock',[935,143,-36.986],[1205,183,116.594],[1590,156,71.578],[1790,120,-49.711]],
      [2000,'Spire Ascent',[2230,165,-73.487],[2590,171,100.358],[2900,151,58.246]],
      [3100,'Glass Mesa',[3330,285,-35.676],[3930,235,81.821]],
      [4200,'The Plunge',[4420,128,36.894],[4700,174,-95.452],[4890,111,25.376]],
      [5200,'The Narrows',[5350,145,91.889],[5660,140,-65.572],[5880,108,65.224],[6050,128,68.904]],
      [6200,'Sun Gate']
    ],
    gravel:[
      [1082,1340,-1],[1480,1712,-1],[2116,2356,1],[2473,2719,-1],
      [3781,4091,-1],[4581,4831,1],[5246,5466,-1],[5558,5774,1],
      [5794,6158,-1]
    ],
    elevation:[
      [0,20,-0.005],[525,9,-0.04],[940,0,0],[1250,10,0.041],
      [1500,14,0],[1810,7,0],[2010,11,0.055],[2370,43,0.095],
      [2710,68,0.079],[2920,88,0.093],[3150,100,0],[3450,94,-0.021],
      [3710,92,0],[4020,96,0],[4240,86,-0.089],[4650,49,-0.101],
      [5070,12,-0.059],[5380,4,0],[5630,14,0.049],[5890,19,0],
      [6100,16,0],[6480,21,0.005],[6630,21.5,0]
    ]
  },
  foundry:{
    length:5390,heading:-16,map:[-38,378,0.16473,-0.249],
    sections:[
      [0,'Reactor Row'],
      [650,'Flux Coils',[800,133,179.529],[1065,89,-56.387],[1240,87,61.391],[1595,129,-123.858]],
      [1750,'Ore Lift',[1880,176,55.955],[2150,138,-54.23],[2490,168,104.688]],
      [2600,'Smelter',[2760,102,68.577],[3030,78,-54.02],[3150,92,60.687],[3410,148,-95.91]],
      [3600,'Turbine Run',[3750,201,107.874],[4080,154,66.245],[4360,92,-68.19],[4510,77,33.059],[4700,101,74.59]],
      [4800,'Reactor Row']
    ],
    gravel:[
      [702,910,-1],[1165,1327,-1],[1499,1703,1],[2374,2618,-1],
      [2677,2855,-1],[3072,3240,-1],[3304,3528,1],[3618,3894,-1],
      [3971,4201,-1],[4282,4450,1],[4618,4794,-1]
    ],
    elevation:[
      [0,6,0],[520,13,0.021],[845,22,0],[1090,16,-0.032],
      [1310,12,0],[1570,17,0],[1730,19,0.025],[1970,37,0.085],
      [2210,51,0.042],[2520,65,0],[2780,55,-0.024],[3040,54,0],
      [3290,59,0.02],[3480,62,0],[3700,51,-0.077],[4000,26,-0.09],
      [4290,6,-0.045],[4510,0,0],[4720,6,0.034],[4970,10,0],
      [5220,7,-0.011]
    ]
  },
  // Sonoma's NASCAR Chute. Lap length and turn order follow the guide at
  // sonomaraceway.com/media/press-releases/sonoma-nascar-track-layout-why-challenges-even-best.html.
  // The game puts pit entry after Turn 12 so both grids fit the straight.
  sonoma:{
    length:3203,heading:180,map:[-254,-238,.231,PI/6],
    sections:[
      [0,'Front straight'],
      [174,'Turn 1',[265,118,-64.922]],
      [345,'Turn 2',[420,89,114.126]],
      [558,'Turn 3',[651,95,-58.073]],
      [703,'Turn 3a',[756,84,65.296]],
      [865,'Turn 4',[987,75,80.431]],
      [1040,'Turn 4a',[1110,66,-54.23]],
      [1150,'The Chute'],
      [1330,'Turn 7',[1430,77,156.954]],
      [1505,'Turn 8',[1590,98,-44.388]],
      [1670,'Turn 8a',[1750,112,56.429]],
      [1820,'The Esses',[1920,127,-62.454],[2065,123,32.949]],
      [2150,'Turn 9',[2250,149,-53.315]],
      [2350,'Turn 10',[2450,163,39.519]],
      [2665,'Calamity Corner',[2790,76,177.388]],
      [2842,'Turn 12',[2878,56,-25.71]],
      [2950,'Front straight']
    ],
    gravel:[
      [203,348,1],[358,528,-1],[587,710,1],[695,838,-1],
      [906,1070,-1],[1043,1195,1],[1344,1520,-1],
      [1530,1670,1],[1675,1830,-1],[2170,2340,1],[2702,2880,-1]
    ],
    // The real high and low points are 174 ft at the blind Turn 3a
    // crest and 14 ft at Turn 10. Intermediate grades are hand tuned.
    elevation:[
      [0,5,.021],[140,12,.08],[293,27,.094],[398,32,0],
      [487,30.7,0],[576,35.2,.095],[676,45.1,.093],[756,48.77,0],
      [879,42,-.09],[1022,30,-.061],[1124,26,-.035],
      [1280,17,-.061],[1430,11,0],[1610,15,.021],[1738,17,0],
      [1970,9,-.047],[2140,5,-.012],[2275,4,-.022],[2450,0,0],
      [2650,1,.005],[2790,1,0],[3030,2,.011]
    ]
  },
  suzuka:{
    length:5807,heading:23,map:[-494,251,.145,PI/4],
    sections:[
      [0,'Main straight'],
      [525,'First Curve',[650,170,75.217],[805,128,103.642]],
      [966,'S Curves',[1082,100,-51.477],[1213,113,76.323],[1375,115,-71.553],[1544,158,109.117]],
      [1610,'Dunlop',[1722,125,-71.515],[1970,252,-72.548]],
      [2180,'Degner 1',[2295,80,52.241]],
      [2360,'Degner 2',[2440,77,88.569]],
      [2510,'Underpass'],
      [2660,'Hairpin',[2763,85,28.558],[2900,90,-179.425]],
      [3010,'200R',[3200,259,71.007],[3522,217,41.897]],
      [3620,'Spoon',[3790,155,-103.286],[3972,134,-105.524]],
      [4095,'Back straight',[4270,318,-19.199]],
      [4700,'Overpass'],
      [4840,'130R',[4988,228,-63.448]],
      [5200,'Casio Triangle',[5295,52,83.565],[5360,56,-79.267]],
      [5400,'Final Curve',[5450,125,87.106]],
      [5610,'Main straight']
    ],
    gravel:[
      [570,935,-1],[996,1155,1],[1150,1290,-1],[1300,1450,1],[1480,1620,-1],
      [1680,1940,1],[2215,2380,-1],[2350,2520,-1],[2835,2995,1],
      [3690,4080,1],[4895,5130,1],[5230,5360,-1],[5310,5430,1]
    ],
    // The drop into the first complex reverses through the Esses. The
    // back straight carries the circuit above the exit from Degner.
    elevation:[
      [0,24,-.025],[420,11,-.035],[715,0,0],[1090,8,.021],
      [1430,13,.022],[1780,28,.044],[1960,32,0],[2190,28,-.026],
      [2450,20,-.021],[2580,18,0],[2760,21,.025],[3020,27,.02],
      [3460,35,.02],[3710,40,0],[3950,34,-.033],[4220,31,0],
      [4610,31,0],[4790,29,-.009],[5020,27,0],[5330,33,0],[5525,31,-.021]
    ]
  },
  imola:{
    length:4909,heading:200,map:[-234,354,.153,-PI/4],
    sections:[
      [0,'Rettifilo',[270,110,-13.61]],
      [565,'Tamburello',[704,65,-69.199],[776,67,48.168],[897,116,-43.462]],
      [1155,'Villeneuve',[1275,86,-36.991],[1367,68,61.732]],
      [1490,'Tosa',[1600,132,-144.075]],
      [1750,'Salita',[1962,135,17.647]],
      [2090,'Piratella',[2193,138,-73.858],[2353,130,-28.706]],
      [2480,'Acque Minerali',[2585,96,43.485],[2694,79,76.04],[2784,100,-23.653]],
      [2970,'Variante Alta',[3140,60,66.384],[3208,55,-80.139]],
      [3340,'Discesa',[3470,212,-15.966],[3758,150,18.691]],
      [3840,'Rivazza',[3940,90,-90.387],[4115,114,-87.671]],
      [4270,'Variante Bassa',[4511,166,15.57]],
      [4660,'Rettifilo']
    ],
    gravel:[
      [617,813,1],[721,864,-1],[837,1020,1],[1205,1335,1],[1310,1455,-1],
      [1510,1730,1],[2090,2350,1],[2515,2775,-1],[2715,2880,1],
      [3050,3190,-1],[3140,3300,1],[3850,4215,1]
    ],
    // Climb from Tosa to Piratella, brake downhill into the double
    // right, climb again to Variante Alta and plunge towards Rivazza.
    elevation:[
      [0,3,0],[715,2,0],[1320,4,.002],[1570,6,.019],[1860,20,.065],
      [2100,34,.029],[2170,35,0],[2340,30,-.056],[2540,18,-.063],
      [2675,12,0],[2785,16,.063],[3010,29,.031],[3205,31,0],
      [3510,29,-.012],[3700,24,-.051],[3915,8,-.055],[4130,0,0],[4530,2,.006]
    ]
  },
  monaco:{
    length:3337,heading:-90,map:[411,-133,.257,-.122],
    sections:[
      [0,'Boulevard Albert I'],
      [165,'Sainte Dévote',[241,57,84.05]],
      [280,'Beau Rivage',[435,107,-8.307]],
      [675,'Massenet',[780,153,-104.6]],
      [865,'Casino',[906,87,96.824]],
      [1040,'Mirabeau Haute',[1142,60,119.168]],
      [1195,'Fairmont Hairpin',[1262,65,-179.283]],
      [1320,'Mirabeau Bas',[1368,57,94.861]],
      [1415,'Portier',[1468,68,97.796]],
      [1520,'Tunnel',[1720,235,54.155]],
      [1911,'Port Hercule'],
      [2050,'Nouvelle Chicane',[2140,42,-43.449],[2190,44,85.928],[2254,41,-16.858]],
      [2320,'Tabac',[2424,65,-86.696]],
      [2510,'Piscine',[2620,52,-51.687],[2677,53,39.506],[2760,44,58.427],[2815,42,-73.721]],
      [2880,'La Rascasse',[2960,75,107.67]],
      [3001,'Anthony Noghès',[3024,50,86.216]],
      [3130,'Boulevard Albert I']
    ],
    gravel:[],
    // Sea level at the quay, a long climb to Casino Square and a
    // downhill switchback through the hotel district to Portier.
    elevation:[
      [0,3,0],[194,3,0],[325,9,.078],[562,31,.083],[755,42,.026],
      [851,43,0],[965,40,-.061],[1100,29,-.075],[1210,22,-.047],
      [1375,14,-.055],[1470,10,-.009],[1660,12,.002],[1840,10,-.02],
      [2070,1,-.014],[2200,0,0],[2530,1,0],[2890,0,0],[3065,2,.009]
    ]
  }
}

const suzukaUnderpass=2580,suzukaBridge=4790
function dressWorldTrack(layout){
  let section=0
  for(let i=0;i<L;i++){
    if(layout.sections[section+1]?.[0]<=i)section++
    const p=road[i]
    p.section=layout.sections[section][1]
    if(circuit==='suzuka'){
      p.underpass=abs(i-suzukaUnderpass)<=17
      p.bridge=abs(i-suzukaBridge)<=17
    }
    if(circuit==='monaco'){
      p.tunnel=p.section==='Tunnel'
      const u=clamp(max(182-i,i-L+268)/32,0,1),apron=u*u*(3-2*u)
      p.halfWidth=6.5+.95*apron
      p.wall=7.75+4.85*apron
    }
  }
}

function sampleBends(sections,heading){
  let turns=new Float64Array(L)
  for(const [,,...bends] of sections){
    for(const [centre,length,angle] of bends){
      const start=centre-Math.floor(length/2)
      turns.fill(angle*PI/(180*length),start,start+length)
    }
  }
  // Smooth curvature before integration to keep one metre per step,
  // including at tight corners. Every course has clear straight pavement
  // on either side of the timing line.
  for(let pass=0;pass<3;pass++){
    const eased=new Float64Array(L)
    let sum=0
    for(let i=8;i<L-8;i++){
      sum+=turns[i+7]-turns[i-8]
      eased[i]=sum/15
    }
    turns=eased
  }
  let x=0,y=0,a=heading*PI/180
  for(const delta of turns){
    road.push({x,y})
    x+=cos(a+delta/2);y+=sin(a+delta/2)
    a+=delta
  }
  // Spread the sub-metre closing error of the rounded bend angles over
  // the entire lap, with no discontinuity for the pit lane or suspension.
  for(let i=0;i<L;i++){road[i].x-=x*i/L;road[i].y-=y*i/L}
}
function dressNord(){
  let j=0
  for(let i=0;i<L;i++){
    if(nordSections[j+1]?.[0]<=i)j++
    const p=road[i]
    p.section=nordSections[j][1]
    const bowl=(centre,span)=>clamp((span-abs(i-centre))/32,0,1)
    const u=max(bowl(12180,103),.61*bowl(17335,70))
    p.bank=.30*u*u*(3-2*u)
  }
}

// An approximation of the descent to Breidscheid, the long climb from
// Bergwerk and the short crests and compressions around Pflanzgarten.
const nordElevation=[
  [0,619,0],[295,617,-.02],[840,584,-.055],[1540,563,-.022],
  [1910,551,0],[2160,563,.086],[2450,582,0],[2660,571,-.07],
  [3060,549,0],[3540,570,.018],[3640,571,0],[4000,548,-.05],
  [4320,528,-.091],[4670,486,-.116],[4890,464,0],[5050,476,.093],
  [5330,490,0],[5700,479,-.017],[6100,481,0],[6550,449,-.08],
  [7000,414,-.06],[7610,371,-.068],[8000,339,-.085],[8230,320,0],
  [8400,331,.095],[8600,350,.048],[8940,362,.055],[9240,369,.018],
  [9740,389,.05],[10200,422,.078],[10990,486,.071],[11670,518,.05],
  [12180,556,.067],[12620,588,.087],[13070,615,0],[13630,597,-.052],
  [14080,578,-.049],[14470,548,-.06],[14650,542,0],[14870,558,0],
  [15250,537,-.07],[15510,538,.04],[15595,539,-.048],[15685,532,0],
  [15880,543,.05],[16070,549,.014],[16135,548,-.068],[16245,537,-.061],
  [16500,527,0],[16950,540,.046],[17345,556,.045],[17750,565,0],
  [18400,553,-.019],[18850,549,0],[19430,566,.045],[19740,589,.05],
  [19900,592,0],[20070,587,0],[20350,605,.061],[20540,617,.026]
]

function sampleElevation(profile){
  // Close the cubic Hermite curve through the timing line with the same
  // height and tangent on each lap.
  const h=new Float64Array(L)
  for(let j=0;j<profile.length;j++){
    const [a,y,g]=profile[j],[b,z,k]=profile[(j+1)%profile.length]
    const span=(b||L)-a
    for(let i=0;i<span;i++){
      const u=i/span
      h[a+i]=y+(z-y)*u*u*(3-2*u)+i*(1-u)*(g*(1-u)-k*u)
    }
  }
  // Round the curvature changes at survey points over a short distance
  // so the vertical tire load changes continuously over crests and dips.
  const radius=9
  let sum=0,low=Infinity
  for(let i=-radius;i<=radius;i++)sum+=h[wrap(i)]
  for(let i=0;i<L;i++){
    road[i].height=sum/(2*radius+1)
    low=min(low,road[i].height)
    sum+=h[wrap(i+radius+1)]-h[wrap(i-radius)]
  }
  for(const p of road)p.height-=low
  road.forEach((p,i)=>{
    const a=at(i-1).height,b=at(i+1).height
    p.grade=(b-a)/2
    p.vertical=a+b-2*p.height
  })
}

// Positive t is the +90° normal of a segment. For a loop with positive
// signed area that normal points into the infield, even in a hairpin.
// Close the sampled loop explicitly so each lobe of Suzuka stands alone.
function loopOutside(start,end){
  let a=at(end),area=0
  for(let i=start;i<=end;i++){
    const b=at(i)
    area+=a.x*b.y-a.y*b.x
    a=b
  }
  return -Math.sign(area)
}
function outsideWall(s){
  const course=trackCache.get(circuit)
  if(circuit!=='suzuka')return course.outer
  const i=wrap(Math.round(s)),p=road[i]
  if(p.underpass||p.bridge)return 0
  return i>suzukaUnderpass&&i<suzukaBridge?course.spoon:course.outer
}

function setTrack(name){
  const layout=Object.hasOwn(worldTracks,name)?worldTracks[name]:null
  if(!layout&&name!=='nord'&&name!=='laguna'&&name!=='indy'&&name!=='talladega')name='spa'
  if(name===circuit)return
  circuit=name
  const speedway=name==='talladega',oval=name==='indy'||speedway
  const nord=name==='nord'
  L=layout?layout.length:nord?20832:speedway?4281:oval?4023:name==='spa'?7004:3602
  gravelBeds=layout?layout.gravel:nord?nordGravel:oval?[]:name==='spa'?spaGravel:lagunaGravel
  // Each metre owns a full physics sample. Keep recently used laps, but
  // avoid retaining the entire 61 km mountain loop alongside every venue.
  if(trackCache.has(name)){
    const cached=trackCache.get(name)
    trackCache.delete(name)
    trackCache.set(name,cached)
    road=cached.road
    return
  }
  let metres=L
  for(const lap of trackCache.values())metres+=lap.road.length
  for(const [id,lap] of trackCache){
    if(metres<=72000)break
    trackCache.delete(id)
    metres-=lap.road.length
  }
  road=[]
  if(layout)sampleBends(layout.sections,layout.heading)
  else if(nord)sampleBends(nordSections,-145)
  else if(speedway)sampleTalladega()
  else if(oval)sampleIndy()
  else if(name==='spa')sampleSpa()
  else sampleLaguna()
  const r=name==='spa'?8:4,n=2*r+1
  for(let k=0;!oval&&!nord&&!layout&&k<3;k++){
    road=road.map((p,i)=>{
      let x=0,y=0
      for(let j=-r;j<=r;j++){x+=at(i+j).x;y+=at(i+j).y}
      return {x:x/n,y:y/n}
    })
  }
  if(nord)dressNord()
  if(layout)dressWorldTrack(layout)
  road.forEach((p,i)=>{let a=at(i-4),b=at(i+4);p.a=atan2(b.y-a.y,b.x-a.x)})
  road.forEach((p,i)=>{
    p.k=angle(at(i+16).a-at(i-16).a)/32
    // The long, constant-radius oval can be taken under sustained
    // aerodynamic load. Banking carries part of the lateral acceleration.
    const lateral=(oval?24:17)+(p.bank?9.81*sin(p.bank):0)
    p.limit=clamp(sqrt(lateral/(abs(p.k)+.00025)),18,89)
  })
  if(!oval)sampleElevation(layout?layout.elevation:nord?nordElevation:name==='spa'?spaElevation:lagunaElevation)
  // Energy balance to each braking target. A rise dissipates kinetic
  // energy, while a descent calls for earlier braking. The corner speed
  // limit at this metre always applies. The difference between two targets
  // is independent of the approach point. Scan backwards, discarding any
  // farther target beaten by a closer one, so the 4 m samples up to 328 m
  // ahead take linear time even on the mountain course.
  const step=4,horizon=328
  const candidates=new Int32Array(Math.ceil((L+horizon)/step))
  const target=(i,j)=>{
    const p=road[i%L],q=road[j%L]
    return q.limit**2+23*(j-i)+2*9.81*(q.height-p.height)
  }
  for(let phase=0;phase<step;phase++){
    let first=0,last=0
    for(let i=L-1-phase+horizon;i>=0;i-=step){
      const p=road[i%L],own=p.limit**2
      while(first<last&&candidates[first]>i+horizon)first++
      while(first<last&&own<=target(i,candidates[last-1]))last--
      candidates[last++]=i
      if(i<L)p.safe=min(p.limit,sqrt(target(i,candidates[first])))
    }
  }
  for (const p of road) {p.left=0; p.right=0}
  for (const [from,to,side] of gravelBeds) {
    for(let i=from;i<=to;i++){
      const f=clamp(min(i-from,to-i)/40,0,1)
      road[i][side===1?'right':'left']=10*f*f*(3-2*f)
    }
  }
  trackCache.set(name,name==='suzuka'?
    {road,outer:loopOutside(suzukaBridge,L+suzukaUnderpass),spoon:loopOutside(suzukaUnderpass,suzukaBridge)}:
    {road,outer:loopOutside(0,L)})
}

// Called after translating to the minimap centre. Return the inverse scale
// adjustment to keep markers and stroke widths consistent between tracks.
function mapTransform(mini){
  if(worldTracks[circuit]){
    const [x,y,r,rotation]=worldTracks[circuit].map
    mini.rotate(rotation)
    mini.scale(r,r)
    mini.translate(-x,-y)
    return .118/r
  }
  if(circuit==='talladega'){
    mini.scale(.145,.145)
    return .118/.145
  }
  if(circuit==='nord'){
    mini.rotate(-.35)
    mini.scale(.042,.042)
    mini.translate(-633,1998)
    return .118/.042
  }
  if(circuit==='indy'){
    mini.scale(.174,.174)
    return .118/.174
  }
  if(circuit==='laguna'){
    mini.scale(.23,.23)
    mini.translate(-535,-424)
    return .118/.23
  }
  mini.rotate(-.48)
  mini.scale(.118,.118)
  mini.translate(-590,-1000)
  return 1
}

function angle(a){return atan2(sin(a),cos(a))}
function point(s,t=0){
 let n=Math.floor(s),p=at(n),q=at(n+1),u=s-n,a=p.a+angle(q.a-p.a)*u
 return {x:p.x+(q.x-p.x)*u-sin(a)*t,y:p.y+(q.y-p.y)*u+cos(a)*t,a,height:p.height+(q.height-p.height)*u}
}

function depth(s,side){return side<0?at(s).left:at(s).right}
function barrier(s,side){
  if(circuit==='monaco')return at(s).wall
  if((circuit==='indy'||circuit==='talladega')&&side>0)return at(s).halfWidth+.55
  return 12.6+depth(s,side)
}
function gravel(s,t){return abs(t)>9.5 && depth(s,t)>.35}

setTrack("spa")
