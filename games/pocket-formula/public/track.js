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

function setTrack(name){
  if(name!=='laguna'&&name!=='indy')name='spa'
  if(name===circuit)return
  circuit=name
  const oval=name==='indy'
  L=oval?4023:name==='spa'?7004:3602
  gravelBeds=oval?[]:name==='spa'?spaGravel:lagunaGravel
  if(trackCache.has(name)){road=trackCache.get(name);return}
  road=[]
  if(oval)sampleIndy()
  else if(name==='spa')sampleSpa()
  else sampleLaguna()
  const r=name==='spa'?8:4,n=2*r+1
  for(let k=0;!oval&&k<3;k++){
    road=road.map((p,i)=>{
      let x=0,y=0
      for(let j=-r;j<=r;j++){x+=at(i+j).x;y+=at(i+j).y}
      return {x:x/n,y:y/n}
    })
  }
  road.forEach((p,i)=>{let a=at(i-4),b=at(i+4);p.a=atan2(b.y-a.y,b.x-a.x)})
  road.forEach((p,i)=>{
    p.k=angle(at(i+16).a-at(i-16).a)/32
    // The long, constant-radius oval can be taken under sustained
    // aerodynamic load. Banking carries part of the lateral acceleration.
    const lateral=oval?24+9.81*sin(p.bank):17
    p.limit=clamp(sqrt(lateral/(abs(p.k)+.00025)),18,89)
  })
  if(!oval)sampleElevation(name==='spa'?spaElevation:lagunaElevation)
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
  trackCache.set(name,road)
}

// Called after translating to the minimap centre. Return the inverse scale
// adjustment to keep markers and stroke widths consistent between tracks.
function mapTransform(mini){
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
  if(circuit==='indy'&&side>0)return at(s).halfWidth+.55
  return 12.6+depth(s,side)
}
function gravel(s,t){return abs(t)>9.5 && depth(s,t)>.35}

setTrack("spa")
