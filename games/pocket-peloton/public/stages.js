// Compressed, fictional courses. Points are [distance, height] and [distance, heading in degrees].
export const stages = [
  {theme:'coast',seed:37,name:'Côte d’Azur',route:'Nice – Menton',type:'Coastal sprint',
   length:1800,wind:2,kom:0, tip:'Find a wheel in the crosswind. Save your sprint for the seafront.',
   hills:[[0,18],[210,14],[340,16],[580,7],[820,12],[980,10],[1210,20],[1380,14],[1560,5],[1800,5]],
   turns:[[0,0],[60,0],[160,26],[310,-15],[445,12],[590,-9],[760,24],[960,-27],[1070,8],[1230,-16],[1410,24],[1570,0]]},
  {theme:'vineyard',seed:42,name:'Côte de Beaune',route:'Dijon – Beaune',type:'Rolling hills',
   length:2150,wind:-3,kom:1560,tip:'Keep momentum over the rollers. The second ridge pays mountain points.',
   hills:[[0,25],[190,21],[460,39],[700,24],[920,23],[1230,42],[1340,35],[1560,57],[1820,29],[1980,24],[2150,26]],
   turns:[[0,0],[160,-35],[310,24],[510,-31],[650,18],[810,35],[970,-20],[1130,12],[1230,-18],[1350,32],[1460,-16],[1640,-38],[1780,15],[1880,-20],[2030,0]]},
  {theme:'summit',seed:147,name:'Col du Galibier',route:'Valloire – Galibier',type:'Summit finish',
   length:1600,wind:1,kom:1585,tip:'Sit in on the lower slopes. Time your last attack for the snow line.',
   hills:[[0,10],[180,16],[400,37],[520,46],[700,44],[860,54],[1040,73],[1170,80],[1440,111],[1600,119]],
   turns:[[0,0],[90,-31],[235,50],[360,-40],[485,44],[640,-19],[780,35],[960,-46],[1110,52],[1260,-54],[1430,39],[1550,0]]},
  {theme:'alpine',seed:85,name:'La Plagne',route:'La Plagne – Aime',type:'Alpine descent',
   length:2750,wind:-1,kom:0,tip:'Tuck on the straights. Brake before the bends and steer through the apex.',
   hills:[[0,358],[220,324],[490,281],[760,251],[930,245],[1210,201],[1480,171],[1630,177],[1930,135],[2220,89],[2500,59],[2750,46]],
   turns:[[0,0],[120,0],[230,44],[370,-51],[505,42],[700,-32],[830,45],[1010,-38],[1180,44],[1300,-44],[1430,34],[1600,-18],[1760,16],[1890,-51],[2030,58],[2180,-54],[2350,26],[2520,-32],[2640,0]]},
  {theme:'lavender',seed:96,name:'Mont Ventoux',route:'Sault – Ventoux',type:'Mountain pass',
   length:2240,wind:5,kom:1210,tip:'Watch the side wind in the fields. A long descent follows the summit.',
   hills:[[0,43],[320,50],[530,49],[750,65],[990,92],[1210,116],[1430,92],[1630,63],[1820,54],[2040,42],[2240,43]],
   turns:[[0,0],[170,31],[380,-22],[570,15],[730,-31],[840,43],[980,-52],[1160,41],[1320,-27],[1510,27],[1630,-46],[1760,45],[1890,-24],[2010,12],[2130,0]]},
  {theme:'paris',seed:201,name:'Champs-Élysées',route:'Versailles – Paris',type:'City sprint',
   length:1950,wind:0,kom:0,tip:'Sprint for green on the boulevard. The last 300 metres are dead straight.',
   hills:[[0,9],[270,6],[640,10],[820,9],[980,14],[1310,7],[1440,9],[1680,6],[1950,7]],
   turns:[[0,0],[155,0],[270,36],[475,36],[570,0],[755,0],[895,-46],[1100,-46],[1200,0],[1340,0],[1440,32],[1550,32],[1650,0]]}
];
// Shared with the audio mixer. Place the busy sections near race decisions.
export function crowdAt(stage, s) {
  if (s < -4 || s > stage.length + 24) return 0;
  if (s < 72 || s > stage.length - 100 || Math.abs(s - .4 * stage.length) < 32 ||
      (stage.kom && Math.abs(s - stage.kom) < 32)) return 1;
  if (stage.theme === 'paris' || (s + stage.seed % 97) % 256 < 32 ||
      (stage.theme === 'summit' && (s + 16) % 140 < 36)) return .5;
  return 0;
}

// Four-metre panels have their centres at s = 2, 6, 10, ...
export function railAt(stage,s,side){
  const edge=side<0 && (stage.theme==='coast'||stage.theme==='alpine'||stage.theme==='summit');
  return edge || stage.theme==='paris' || crowdAt(stage,4*Math.floor(s/4)+2)>0;
}
const radians=Math.PI/180;
export function createRoad(stage){
  const end=stage.length+400,start=-180,points=[];
  const {hills,turns}=stage;
  const height=s=>{
    let i=1;
    while(i<hills.length-1&&s>hills[i][0])i++;
    const [a,b]=hills[i-1],[c,d]=hills[i];
    return b+(d-b)*Math.max(0,Math.min(1,(s-a)/(c-a)));
  };
  let x=0,z=0,j=1,previous=0;
  for(let s=start;s<=end;s++){
    while(j<turns.length-1&&s>turns[j][0])j++;
    const [a,b]=turns[j-1],[c,d]=turns[j],u=Math.max(0,Math.min(1,(s-a)/(c-a)));
    const heading=(b+(d-b)*(.5-.5*Math.cos(Math.PI*u)))*radians;
    const curve=(d-b)*radians*.5*Math.PI*Math.sin(Math.PI*u)/(c-a);
    x+=Math.sin((heading+previous)/2);
    z-=Math.cos((heading+previous)/2);
    previous=heading;
    let y=0;
    for(let m=-19;m<=19;m++)y+=height(s+m)/39;
    points.push({x,y,z,heading,curve,grade:(height(s+19.5)-height(s-19.5))/39,sin:Math.sin(heading),cos:Math.cos(heading)});
  }
  let gain=0,drop=0;
  for(let i=-start+1;i<=stage.length-start;i++){
    let delta=points[i].y-points[i-1].y;
    if(delta>0)gain+=delta;else drop-=delta;
  }
  return {railAt:(s,side)=>railAt(stage,s,side),gain:Math.round(gain),drop:Math.round(drop),at(s,lateral=0){
    const t=Math.max(0,Math.min(points.length-1.00001,s-start)),i=Math.floor(t),f=t-i,p=points[i],q=points[i+1];
    if(f===0&&!lateral)return p;
    return {x:p.x+(q.x-p.x)*f+lateral*(p.cos+(q.cos-p.cos)*f),
      y:p.y+(q.y-p.y)*f,z:p.z+(q.z-p.z)*f+lateral*(p.sin+(q.sin-p.sin)*f),
      heading:p.heading+(q.heading-p.heading)*f,grade:p.grade+(q.grade-p.grade)*f,curve:p.curve+(q.curve-p.curve)*f};
  }};
}
