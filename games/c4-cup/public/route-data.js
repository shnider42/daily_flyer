// Centerlines are original line and cubic Bézier fits in local plan coordinates.
// Widths allow room for the pack. The game uses the published nominal lap
// lengths, then measures all corner stations in metres along the resampled loop.
// Profile knots are [station, relative elevation, grade]. The grade at a knot
// is shared by the incoming and outgoing cubic to keep the chase camera smooth.
function plan(x,z,rotation,segments){
 const theta=rotation*Math.PI/180,co=Math.cos(theta),si=Math.sin(theta);
 const out=[];
 function point(x,z){out.push([x*co-z*si,x*si+z*co])}
 point(x,z);
 for(const segment of segments){
  if(segment.length===2){
   [x,z]=segment;
   point(x,z);
   continue
  }
  const [a,b,c,d,e,f]=segment;
  for(let j=1;j<=80;j++){
   const t=j/80,s=1-t;
   point(s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*e,
         s*s*s*z+3*s*s*t*b+3*s*t*t*d+t*t*t*f)
  }
  x=e;z=f;
 }
 // The last straight closes the loop in tracks.js.
 return out
}
const turns=rows=>rows.map(([s,number,name])=>({s,number,name}));

// Laguna Seca. The turn sequence and elevation profile follow the modern
// infield layout. Turn 8 drops 18 m in 137 m, then keeps falling to Turn 9.
// https://weathertechraceway.com/pages/track-information
// https://speedsecrets.com/wp-content/uploads/2024/04/Laguna-Seca-Track-Notes-4-2-24.pdf
export const laguna={
 name:'Laguna Seca',state:'California',place:'Monterey',width:13,size:3602,
 revision:2,smooth:10,ground:0xcbac70,
 line:plan(0,0,0,[
  [137,24.2],
  [181.1,31.9,226.4,30.5,269.9,19.9],
  [368,-3.8],
  [392.9,-9.8,417.4,-17.2,441.4,-26],
  [485.1,-41.8],
  [499.6,-47.1,509.7,-60.4,511,-75.8],
  [512.2,-91.2,504.3,-105.9,490.8,-113.4],
  [477.2,-120.9,460.6,-119.8,448.1,-110.7],
  [407.9,-80.9],
  [380.1,-60.3,348.6,-45.3,315.1,-36.6],
  [282,-28],
  [257.7,-21.7,233.1,-37,227.9,-61.5],
  [177.9,-297.5],
  [172.2,-324.4,185.2,-351.8,209.7,-364.4],
  [283.5,-402.4],
  [313,-417.6,344.7,-427.9,377.4,-432.9],
  [508.9,-453.3],
  [523.4,-455.6,536.3,-463.8,544.4,-476.1],
  [552.5,-488.4,555,-503.6,551.3,-517.8],
  [518.2,-645.9],
  [513.7,-663.1,505.3,-679.1,493.5,-692.5],
  [426,-769.5],
  [420.1,-776.3,411.5,-780,402.6,-779.8],
  [279.6,-776.3],
  [241,-775.3,202.9,-767,167.3,-751.9],
  [39.9,-697.9],
  [29.1,-693.4,17.6,-690.5,5.9,-689.6],
  [-85.1,-682.1],
  [-92.5,-681.5,-99.2,-677.3,-103,-670.9],
  [-106.8,-664.5,-107.2,-656.6,-104.2,-649.8],
  [-84.8,-607],
  [-78.2,-592.3,-85.3,-575.1,-100.3,-569.3],
  [-166.5,-544],
  [-180,-538.8,-193.1,-532.5,-205.4,-524.9],
  [-232.1,-508.7],
  [-252.7,-496.2,-266.7,-475.1,-270.1,-451.2],
  [-273.5,-427.3,-266,-403.1,-249.7,-385.3],
  [-164.7,-292.4],
  [-147.4,-273.4,-148.1,-244.1,-166.4,-226],
  [-310,-84.1],
  [-314.9,-79.3,-316.7,-72.1,-314.6,-65.5],
  [-312.6,-58.9,-307,-54,-300.2,-52.8]
 ]),
 turns:turns([
  [204,'1','Crest'],[563,'2','Andretti Hairpin'],[855,'3','Turn 3'],
  [1172,'4','Turn 4'],[1571,'5','Turn 5'],[1916,'6','Turn 6'],
  [2323,'7','Rahal Straight'],[2454,'8','Corkscrew'],[2546,'8A','Corkscrew exit'],
  [2785,'9','Rainey Curve'],[3020,'10','Turn 10'],[3278,'11','Turn 11']
 ]),
 profile:[
  [0,7,.035],[186,14.8,0],[375,8.3,-.05],[540,1.3,-.021],[650,0,0],
  [860,.7,.002],[1190,1,0],[1490,1.8,.009],[1590,4.4,.055],
  [1800,17.5,.06],[1880,21,.013],[1910,21.2,.023],[2120,30.1,.084],
  [2310,48.2,.102],[2380,53.6,.045],[2426,54.86,0],
  [2454,53.02,-.12],[2495,47.65,-.14],[2546,39.62,-.18],[2563,36.87,-.145],
  [2690,26.6,-.055],[2785,21.64,-.065],[2965,11.3,-.05],[3020,9.1,-.029],
  [3190,5.7,-.015],[3330,3.7,0],[3480,4.1,.01],[3602,7,.035]
 ],
 // [turn approach, apex entry, apex exit, departure, bank degrees].
 // Small localized cambers emphasize the compression in 6 and the
 // change of direction in the Corkscrew without exaggerating the lakebed.
 banks:[[463,526,618,695,2],[770,826,888,955,-1.8],[1075,1145,1190,1260,-3.9],[1460,1590,1620,1690,4],
  [1820,1885,1938,2020,3.5],[2370,2440,2459,2500,1.8],[2500,2536,2559,2610,-2.2],
  [2650,2730,2830,2920,3.4],[2920,2980,3035,3130,-2.6],[3210,3263,3295,3360,1.5]]
};

// Watkins Glen short circuit. Keep all four transitions in the Inner Loop
// and take the short chute out of the banked Carousel, bypassing the Boot.
// https://svra.com/wp-content/uploads/2018/07/2018-TRACK-MAP.pdf
// https://www.nascar.com/news-media/2018/08/01/analyzing-each-turn-at-watkins-glen-international/
// https://porschenet.com/wp-content/uploads/2022/09/WGI-2025-Track-Rats-Pack-v3.pdf
const fromNinetyToLoop=[
  [157,202],[157,187,165,180,181,180],
  [285,180],[325,180,344,199,361,235],
  [375,265],[389,295,418,302,434,309],
  [462,321,480,348,480,387],
  [480,620],[480,629,474,633,469,637],[463,642,461,645,461,653],
  [461,673],[461,681,463,684,471,690],[476,694,480,700,480,707],
  [480,736],[480,765,458,788,430,788],[410,788,396,777,387,762],
];
const backToStraight=[[251,542,243,535,226,535],
  [187,535],[170,535,157,521,157,502]
];
export const glen={
 name:'Watkins Glen',state:'New York',place:'Watkins Glen',width:13.5,size:3943,
 revision:2,smooth:14,ground:0x839749,
 line:plan(157,362,-69,[
  ...fromNinetyToLoop,[261,558],...backToStraight
 ]),
 turns:turns([
  [435,'1','The Ninety'],[849,'2','Climbing Esses'],[1140,'3','The Esses'],
  [1360,'4','Esses crest'],[2078,'IL','Inner Loop'],[2540,'5','Outer Loop'],
  [3330,'6','Turn 6'],[3540,'7','Turn 7']
 ]),
 profile:[
  [0,22.25,-.006],[190,20.2,-.018],[435,11.58,-.053],[650,1.85,-.031],
  [747,0,0],[850,2.05,.041],[1020,12.2,.065],[1140,17.37,.025],
  [1360,20.73,.016],[1520,22.95,.012],[1900,30.36,.023],
  [2080,34.44,.016],[2340,37.8,0],[2490,36.7,-.017],
  [2690,28.4,-.045],[2830,25.3,-.011],[3120,19.1,-.027],
  [3330,14.63,0],[3540,18.59,.02],[3840,22.67,0],[3943,22.25,-.006]
 ],
 banks:[[310,408,468,570,-6],[655,806,949,1030,-6],[1030,1116,1188,1250,6],
  [1250,1330,1400,1530,-6],[2300,2410,2625,2770,-10],
  [3190,3295,3360,3430,6],[3430,3500,3585,3660,-6]]
};


// The long course uses the same first sector and pit straight. Turn 6
// drops through the Chute. The low point precedes the climb out of the Toe.
// Heights use the 1,490–1,631 ft range in the PCA elevation diagram above.
export const glenGP={
 ...glen,name:'Watkins Glen GP',size:5472,
 line:plan(157,362,-69,[
  ...fromNinetyToLoop,[354,709],
  [346,696,331,693,320,701],[303,713,293,729,278,740],
  [216,793.56],[187,817.56,157,800.56,157,766.56],
  [157,578],[157,557,180,548,195,562],
  [268,665],[277,677,291,682,304,673],[317,665,318,651,309,636],
  [261,558],...backToStraight
 ]),
 turns:[
  ...glen.turns.slice(0,6),
  ...turns([[2902,'6','The Chute'],[3374,'7','Toe of the Boot'],[4016,'8','Heel of the Boot'],
            [4469,'9','Off Camber'],[4862,'10','Turn 10'],[5070,'11','Turn 11']])
 ],
 profile:[
  ...glen.profile.filter(([s])=>s<=2690).map(([s,y,g])=>[s,y+5.18,g]),
  [2750,31.64,-.02182],[2840,25.3,-.099],[2902,19.9,-.07],[3010,12.8,-.045],[3170,5.4,-.052],
  [3307,0,0],[3374,2.3,.058],[3550,15.9,.058],[3780,22.4,0],
  [4016,19.8,-.008],[4150,20.3,.019],[4360,27.9,.032],[4469,30.48,0],
  [4649,24.28,-.027],
  ...glen.profile.filter(([s])=>s>=3330).map(([s,y,g])=>[s+1529,y+5.18,g])
 ],
 banks:[
  ...glen.banks.slice(0,5),[2780,2869,2944,3020,6],
  [3200,3325,3375,3490,-6],[3850,3975,4050,4160,-6],[4270,4390,4520,4620,-1.2],
  [4719,4824,4889,4959,6],[4959,5029,5114,5189,-6]
 ]
};

// Lime Rock Park, classic seven turns without the optional chicanes.
// https://limerock.com/wp-content/uploads/2022/09/TrackMap-classiclayout_PLNstraight.pdf
// https://limerock.com/wp-content/uploads/2022/01/LapofLRP_TurnByTurn.pdf
export const lime={
 name:'Lime Rock Park',state:'Connecticut',place:'Lakeville',width:12.5,size:2414,
 revision:2,smooth:10,ground:0x80a44f,
 line:plan(811,738,0,[
  [284,738],[216,738,164,683,164,616],[164,540],
  [164,490,198,450,242,439],[287,429,339,434,379,450],
  [485,494],[536,516,612,499,648,427],
  [685,350],[706,307,736,285,786,283],[947,279],
  [1000,278,1044,260,1072,245],[1216,170],
  [1265,145,1314,149,1364,186],[1504,291],
  [1562,335,1571,392,1544,449],[1451,655],
  [1429,704,1380,738,1319,738]
 ]),
 turns:turns([
  [433,'1','Big Bend'],[610,'2','Big Bend exit'],[890,'3','Lefthander'],[1070,'4','Righthander'],
  [1480,'5','Uphill'],[1725,'6','West Bend'],[1998,'7','Downhill']
 ]),
 // Model a flat valley, a compression at turn-in, the blind crest after
 // the Uphill, then the plunge under the bridge into the final right.
 profile:[
  [0,1,-.003],[270,.1,-.002],[440,0,0],[615,.9,.004],[850,1.2,0],
  [1080,.4,-.004],[1260,.6,.004],[1390,.8,0],[1440,.56,0],[1480,2.4,.10],
  [1530,9.45,.16],[1570,14.9,.081],[1591,15.72,0],[1660,15.1,0],
  [1730,15.9,.009],[1775,16.2,0],[1835,13.9,-.095],[1900,5.5,-.121],
  [1950,1.13,-.04],[1980,.65,0],[2040,1.45,.012],[2150,1.7,0],[2414,1,-.003]
 ],
 banks:[[337,400,477,533,-2.7],[533,591,648,756,-1.9],[791,861,903,978,1.8],
  [982,1040,1095,1165,-2.45],[1208,1250,1290,1345,1.2],[1350,1440,1496,1550,-3],
  [1610,1690,1760,1810,-2.7],[1880,1950,2000,2044,-3],[2044,2080,2090,2180,.9]]
};

// Daytona, tri-oval. Two matching end sweeps and tangent chutes on
// either side of the shallow arc through start/finish. Dimensions are
// fitted to the 2.5-mile distance. Banking follows the speedway guide.
// https://www.daytonainternationalspeedway.com/wp-content/uploads/sites/1003/2021/03/05/2020_DIS_Media_Guide.pdf
function oval(){
 const half=497,R=319,r=1180,a=.248,co=Math.cos(a),si=Math.sin(a);
 const y=(half+(R-r)*si)*si/co+(r-R)*(1-co);
 const line=[];
 function arc(cx,cz,r,from,to,n){
  for(let i=0;i<=n;i++){
   const angle=from+(to-from)*i/n;
   line.push([cx+r*Math.sin(angle),cz+r*Math.cos(angle)])
  }
 }
 arc(0,-r,r,0,a,120);
 arc(half,-y-R,R,a,Math.PI,400);
 arc(-half,-y-R,R,Math.PI,2*Math.PI-a,400);
 arc(0,-r,r,-a,0,120);
 line.pop();
 return line
}
export const daytona={
 name:'Daytona',state:'Florida',place:'Daytona Beach',width:14,size:4023,
 revision:2,smooth:8,ground:0x65a353,line:oval(),
 turns:turns([[0,'TV','Tri-oval'],[811,'1','Turn 1'],[1280,'2','Turn 2'],
  [2743,'3','Turn 3'],[3212,'4','Turn 4']]),
 // Mirror the bank transitions about the middle of the backstretch.
 // Anchor the infield edge to the floor as the outside wall climbs.
 banking:[[0,18],[150,18],[360,10],[475,10],[645,31],[1420,31],[1590,3],[2012,3]]
};

export function roadProfile(info,s){
 if(info.banking){
  const u=Math.min(s,info.size-s);
  let i=0;
  while(u>info.banking[i+1][0])i++;
  const [a,h]=info.banking[i],[b,k]=info.banking[i+1],f=(u-a)/(b-a);
  const bank=Math.tan((h+(k-h)*f*f*(3-2*f))*Math.PI/180);
  return {bank,y:(info.width*.5+4.5)*bank}
 }
 const hs=info.profile;
 let i=0;
 while(s>hs[i+1][0])i++;
 const [a,h,grade]=hs[i],[b,k,exit]=hs[i+1],u=(s-a)/(b-a),v=1-u;
 const y=2.5+h+(k-h)*u*u*(3-2*u)+(b-a)*u*v*(v*grade-u*exit);
 let bank=0;
 for(const [a,b,c,d,degrees] of info.banks){
  if(s<a||s>d)continue;
  const f=Math.min(1,(s-a)/(b-a),(d-s)/(d-c));
  bank=Math.tan(degrees*Math.PI/180)*f*f*(3-2*f);
  break
 }
 return {y,bank}
}
