// Hand-shaped arcade layouts. Distances refer to the in-game centreline.
const routes=[
 {name:'Lime Rock Park',state:'Connecticut',place:'Lakeville',width:15,size:2390,smooth:53,ground:0x80a44f,
  line:[[0,0],[-300,0],[-365,-18],[-408,-70],[-408,-135],[-372,-190],[-308,-211],[-260,-189],[-222,-132],[-164,-116],[-114,-138],[-62,-234],[-14,-261],[104,-265],[188,-279],[285,-347],[355,-341],[505,-236],[534,-176],[486,-54],[440,-9],[367,0]],
  heights:[[0,0],[.49,0],[.60,2],[.67,12],[.75,12],[.83,1],[.87,0],[1,0]]},
 {name:'Laguna Seca',state:'California',place:'Monterey',width:14,size:3530,smooth:48,ground:0xcbac70,
  line:[[0,0],[215,116],[450,146],[508,105],[491,12],[436,-21],[315,-36],[250,-86],[190,-220],[243,-294],[340,-368],[370,-469],[382,-620],[366,-685],[292,-730],[182,-728],[-106,-677],[-190,-701],[-256,-789],[-341,-832],[-591,-889],[-675,-895],[-707,-855],[-666,-730],[-741,-634],[-729,-560],[-579,-414],[-541,-303],[-566,-168],[-525,-110],[-419,-105],[-245,-183],[-200,-108]],
  heights:[[0,3],[.07,0],[.39,0],[.52,9],[.63,37],[.662,39],[.70,18],[.77,6],[.85,0],[.94,0],[1,3]]},
 {name:'Daytona',state:'Florida',place:'Daytona Beach',width:19,size:4010,smooth:73,ground:0x65a353,
  line:[[0,0],[140,-7],[340,-56],[520,-104],[642,-138],[751,-206],[811,-308],[820,-420],[786,-548],[698,-639],[590,-685],[485,-695],[-485,-695],[-590,-685],[-698,-639],[-786,-548],[-820,-420],[-811,-308],[-751,-206],[-642,-138],[-520,-104],[-340,-56],[-140,-7]],
  heights:[[0,0],[1,0]]},
 {name:'Watkins Glen',state:'New York',place:'Watkins Glen',width:15,size:3900,smooth:53,ground:0x839749,
  line:[[0,0],[-105,-260],[-120,-324],[-38,-364],[210,-442],[283,-529],[322,-720],[385,-824],[552,-895],[714,-875],[1165,-705],[1218,-686],[1252,-613],[1328,-585],[1396,-621],[1510,-572],[1570,-470],[1579,-383],[1538,-278],[1454,-207],[1322,-176],[470,-31],[399,43],[347,192],[270,243],[143,264],[81,189]],
  heights:[[0,0],[.15,0],[.24,11],[.31,16],[.51,16],[.65,7],[.77,3],[.92,0],[1,0]]}
];
const wrap=(a,n)=>((a%n)+n)%n;
function uniform(pts,N){
 let ds=[0]; for(let i=0;i<pts.length;i++){let a=pts[i],b=pts[(i+1)%pts.length];ds.push(ds[i]+Math.hypot(a[0]-b[0],a[1]-b[1]));}
 const length=ds[pts.length]; let k=0;
 const out=Array.from({length:N},(_,i)=>{
  let s=i/N*length;while(ds[k+1]<s)k++;
  const a=pts[k],b=pts[(k+1)%pts.length],f=(s-ds[k])/(ds[k+1]-ds[k]);return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 });return {out,length}
}
function course(info,id){
 const N=info.size;
 let ps=uniform(info.line,N).out;
 // Circular moving averages round corners before resampling by arc length.
 const r=Math.round(info.smooth*.87);
 for(let j=0;j<4;j++){
  let sum=[0,0],len=2*r+1;
  function add(k,sign){const p=ps[wrap(k,N)];sum[0]+=sign*p[0];sum[1]+=sign*p[1]}
  for(let l=-r;l<=r;l++)add(l,1);
  ps=ps.map((_,i)=>{let p=[sum[0]/len,sum[1]/len];add(i-r,-1);add(i+r+1,1);return p;});
 }
 let {out,length}=uniform(ps,N),scale=N/length;
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 const hh=out.map(([x,z],i)=>{let a=out[wrap(i-3,N)],b=out[(i+3)%N];return Math.atan2(b[0]-a[0],a[1]-b[1])});
 function delta(a,b){return wrap(b-a+Math.PI,Math.PI*2)-Math.PI}
 const points=out.map(([x,z],i)=>{
  x*=scale;z*=scale;minX=Math.min(minX,x);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxZ=Math.max(maxZ,z);
  let curve=delta(hh[wrap(i-7,N)],hh[(i+7)%N])/14;
  let t=i/N, hs=info.heights,k=0;while(t>hs[k+1][0])k++;
  const [u,a]=hs[k],[v,b]=hs[k+1], m=(t-u)/(v-u);
  const bank=id===2?Math.max(0,Math.min(.27,(-curve-.0007)*82)):0;
  return {x,z,y:a+(b-a)*(.5-.5*Math.cos(m*Math.PI))+bank*(info.width/2+5),heading:hh[i],curve,bank}
 });
 const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
 points.forEach(p=>{p.x-=cx;p.z-=cz});
 function at(s){
  const w=wrap(s,N),i=w|0,f=w-i,a=points[i],b=points[(i+1)%N];
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:a.y+(b.y-a.y)*f,heading:a.heading+delta(a.heading,b.heading)*f,curve:a.curve+(b.curve-a.curve)*f,bank:a.bank+(b.bank-a.bank)*f}
 }
 return {...info,id,length:N,at,points,w:maxX-minX,h:maxZ-minZ};
}
export const tracks=routes.map(course);
