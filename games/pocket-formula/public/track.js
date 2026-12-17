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
  if(trackCache.has(name)){road=trackCache.get(name).road;return}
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
  // limit at this metre always applies.
  road.forEach((p,i)=>{
    let speed2=p.limit**2
    for(let j=4;j<330;j+=4){
      const q=at(i+j)
      speed2=min(speed2,q.limit**2+23*j+2*9.81*(q.height-p.height))
    }
    p.safe=min(p.limit,sqrt(speed2))
  })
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
