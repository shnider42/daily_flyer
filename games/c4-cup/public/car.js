import * as THREE from './vendor/three.module.js';
import {bodyDamage} from './wreck.js';

export const liveries = [
  ['Apex Red',    '27', '#ed2529', '#fff8e9', '#151d28', 'APEX'],
  ['Admiral',     '96', '#1545bf', '#fcfcff', '#ff362e', 'VECTOR'],
  ['Sunburst',    '03', '#ffbe08', '#161820', '#ff5e12', 'TORQUE'],
  ['Polar',       '84', '#faf9f4', '#074ac1', '#f82729', 'NORTH'],
  ['Night Shift', '88', '#181b2d', '#0af6d3', '#ff3184', 'PULSE'],
  ['Copperhead',  '14', '#ff601a', '#22232b', '#fff8e1', 'COBRA'],
  ['Sea Glass',   '52', '#74d6ee', '#fe6024', '#123558', 'COAST'],
  ['Violet Hour', '7',  '#6621b0', '#d6ff2b', '#de8dfe', 'ORBIT']
].map(([name,number,base,accent,secondary,team])=>({name,number,base,accent,secondary,team}));

const pi=Math.PI, TAU=2*pi, mix=(a,b,t)=>a+(b-a)*t;
const seq=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const UP=[0,1,0], FRONT=[0,0,-1], BACK=[0,0,1];
const black='#101319', dark='#242833', steel='#828a95', polish='#c9cdd0', deep='#07090c';
const front=-2.26, rear=2.27, axles=[-1.235,1.22], wheelY=.335, arch=.377;

// UV coordinates are measured in the full-size 2048-square paint sheet.
const sideUV=(s,z,y)=>[1024-s*z*432,(s===-1?404:820)-y*432];
const hoodUV=(x,z)=>[431-x*446,854+(-z-.25)*426];
const deckUV=(x,z)=>[1348+x*446,852+(z-1.47)*411];
const faceUV=(s,x,y)=>[1348+s*x*446,(s===-1?1532:1916)-y*426];
const roofUV=(x,z)=>[431-x*446,1724+(z-.20)*411];

function paintSheet(index,detailed){
  const {base,accent:a,secondary:b,number:num,team}=liveries[index];
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=detailed?2048:1024;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/2048,canvas.height/2048);
  const box=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)};
  const poly=(f,...pts)=>{
    c.fillStyle=f;c.beginPath();c.moveTo(...pts[0]);
    for(let j=1;j<pts.length;j++)c.lineTo(...pts[j]);
    c.closePath();c.fill();
  };
  const label=(text,x,y,w,h,color,slant=true)=>{
    c.save();c.translate(x,y);c.fillStyle=color;
    c.font='1000 100px Arial, Helvetica, sans-serif';
    c.textAlign='center';c.textBaseline='alphabetic';
    const metrics=c.measureText(text);
    c.scale(w/Math.max(1,metrics.width),h/(metrics.actualBoundingBoxAscent||70));
    if(slant)c.transform(1,0,-.20,1,-7,0);
    c.fillText(text,0,0);c.restore();
  };
  const ivory='#fffdf3', ink='#101420';
  const roundel=(x,y,scale=1)=>{
    c.save();c.translate(x,y);c.scale(scale,scale);
    if([0,3,6].includes(index)){
      for(const [r,f] of [[105,ink],[101,ivory],[95,ink],[92,ivory]]){
        c.fillStyle=f;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();
      }
      label(num,0,50,142,100,ink);
    }else{
      box(-106,-98,212,197,ink);
      box(-102,-94,204,189,ivory);
      box(-102,-94,204,35,ink);
      label('D F E   C U P',0,-66,157,20,ivory,false);
      label(num,0,73,num.length===2?166:81,118,ink);
    }
    c.restore();
  };
  const stripes=(cx,y,h)=>{
    const band=(x,w,f)=>box(cx+x,y,w,h,f);
    switch(index){
      case 0:
        for(const s of [-1,1]){band(s*59-45,90,a);band(s*114-3,6,a)}
        break;
      case 1:band(-75,150,a);band(-88,6,a);band(82,6,a);break;
      case 2:band(65,135,a);band(40,13,a);band(200,14,b);break;
      case 3:band(-121,140,a);band(28,48,b);band(86,13,b);break;
      case 4:for(let j=-1;j<=1;j++){band(j*64-24,41,[b,'#9743cd',a][j+1])}break;
      case 5:band(-145,100,a);band(45,100,a);band(-26,52,b);break;
      case 6:band(-88,176,b);band(-79,158,a);break;
      case 7:band(-208,81,a);band(-118,17,b);break;
    }
  };
  box(0,0,2048,2048,base);
  for(let s of [-1,1]){
    const bottom=sideUV(s,0,0)[1],toX=z=>1024-z*s*432;
    c.save();c.beginPath();c.rect(0,bottom-400,2048,400);c.clip();
    c.translate(1024,bottom);c.scale(-s,1);
    box(-1000,-189,2000,11,'#15171c');
    box(-1000,-178,2000,4,'#812d302b');
    if(index===0){
      box(-1090,-90,2180,23,a);box(-1090,-105,2180,6,a);
      poly(a,[282,-91],[473,-347],[529,-353],[348,-92]);
      poly(a,[360,-92],[548,-354],[566,-355],[384,-92]);
      box(-1090,-60,2180,32,ink);
    }else if(index===1){
      for(let j=0;j<2;j++)poly(b,[-780+j*65,-330],[-738+j*65,-330],[-636+j*65,-193],[-678+j*65,-193]);
      box(-1050,-105,2100,43,a);box(-1050,-117,2100,6,b);
    }else if(index===2){
      poly(a,[-1000,-73],[1000,-343],[1000,-36],[-1000,-36]);
      for(let j=0;j<14;j++)for(let k=0;k<4;k++)if((j+k)%2===0){
        box(280+j*46,-351+k*46,46,46,k<2?a:b);
      }
    }else if(index===3){
      poly(a,[-1000,-79],[115,-141],[660,-421],[740,-420],[267,-81],[-1000,-36]);
      poly(b,[-1000,-110],[85,-155],[555,-411],[614,-409],[103,-149],[-1000,-83]);
      box(-1000,-60,2000,40,a);
    }else if(index===4){
      for(let j=0;j<3;j++){
        const h=-165+j*43;
        poly([a,'#9743cd',b][j],[-1000,h],[250+j*66,h],[462+j*66,-387],[516+j*66,-387],[280+j*66,h+32],[-1000,h+32]);
      }
    }else if(index===5){
      poly(a,[-1000,-231],[111,-102],[470,-320],[1000,-315],[1000,-42],[-1000,-42]);
      poly(b,[-1000,-253],[112,-131],[451,-322],[480,-333],[111,-111],[-1000,-240]);
    }else if(index===6){
      box(-1024,-243,2048,104,b);box(-1024,-235,2048,88,a);
      box(-1024,-67,2048,30,b);
    }else{
      poly(a,[-1000,-69],[989,-375],[1000,-255],[-1000,-47]);
      for(let j=0;j<3;j++)poly(b,[69+j*80,-72],[114+j*80,-72],[292+j*80,-386],[218+j*80,-386]);
    }
    // Door panel gap, brushed recessed handle and trailing hood seam.
    c.strokeStyle='#080d1a94';c.lineWidth=3;c.beginPath();
    c.moveTo(-152,-317);c.lineTo(-171,-97);c.lineTo(-146,-73);
    c.lineTo(253,-73);c.lineTo(301,-326);c.stroke();
    box(191,-296,81,24,ink);box(196,-294,71,10,'#a5aab1');
    c.restore();
    roundel(toX(.071),bottom-202,.945);
    const inked=[2,3,5,6].includes(index)?ink:ivory;
    const teamInk=[2,5].includes(index)?ivory:[6,7].includes(index)?ink:inked;
    if(index===5||index===7)box(toX(.483)-69,bottom-249,138,58,index===5?ink:ivory);
    label(team,toX(.483),bottom-217,116,26,teamInk);
    label('R A C I N G',toX(.483),bottom-199,100,10,teamInk,false);
    label('DFE',toX(-.553),bottom-258,108,30,inked);
    for(let j=0;j<3;j++){
      const z=1.753+j*.166,color=[ink,'#e52c25',ivory][j];
      box(toX(z)-33,bottom-288,66,27,color);
      label(['RACE','V8','GT'][j],toX(z),bottom-266,46,17,j===2?ink:ivory);
    }
    label('MOTORSPORT',toX(-.578),bottom-115,151,18,[2,5].includes(index)?ivory:inked);
    label('C4',toX(1.891),bottom-123,85,31,[2,5].includes(index)?ivory:inked);
  }
  stripes(431,830,883);
  stripes(431,1718,326);
  // Deck and rear fascia are viewed from behind, so mirror the paint, not text.
  c.save();c.translate(2696,0);c.scale(-1,1);
  stripes(1348,829,367);stripes(1348,1542,369);c.restore();
  stripes(1348,1220,319);
  if(index===1||index===7){
    for(const x of [125,189])poly(index===1?b:a,[83+x,1013],[120+x,1002],[x-9,1243],[x-54,1254]);
  }
  if(index===3||index===4||index===5){
    for(let i=0;i<3;i++)poly([a,b,a][i],[10,1050+i*125],[10,1113+i*125],[868,885+i*125],[868,822+i*125]);
  }
  if(index===2){
    for(let j=0;j<6;j++)for(let k=0;k<5;k++)if((j+k)%2===0)box(88+j*53,929+k*53,53,53,a);
  }
  // Hood shut lines are laid directly across the composite clamshell.
  for(const s of [-1,1]){
    c.save();c.translate(431,0);c.scale(s,1);c.beginPath();
    c.moveTo(192,1494);c.lineTo(315,1475);c.quadraticCurveTo(327,1474,328,1488);
    c.lineTo(337,1613);c.quadraticCurveTo(338,1621,326,1623);
    c.lineTo(202,1639);c.quadraticCurveTo(191,1639,191,1628);
    c.lineTo(185,1506);c.quadraticCurveTo(185,1495,192,1494);
    c.strokeStyle='#0b1222da';c.lineWidth=3.6;c.stroke();
    c.translate(-2,-3);c.strokeStyle='#ffffff67';c.lineWidth=2;c.stroke();
    c.beginPath();c.moveTo(378,976);c.lineTo(389,1550);c.lineTo(358,1662);
    c.strokeStyle='#13182785';c.lineWidth=2;c.stroke();c.restore();
  }
  if(index!==1&&index!==4)roundel(index===7?588:225,1200,.84);
  else {box(237,1259,386,92,ink);label(team,430,1338,349,62,ivory)}
  // A small crossed checkered pennant in place of a manufacturer's crest.
  for(const s of [-1,1]){
    c.save();c.translate(431,1650);c.rotate(.59*s);c.scale(s,1);
    box(-1,-41,3,46,ink);box(2,-40,32,20,ivory);
    for(let i=0;i<4;i++)for(let j=0;j<2;j++)if((i+j)%2===0)box(2+i*8,-40+j*10,8,10,s>0?ink:'#cd262d');
    c.restore();
  }
  box(909,1739,878,24,'#121720');
  box(909,1759,878,4,'#15171c');
  box(1224,1634,248,48,ink);
  label('C O R V E T T E',1348,1668,223,22,ivory,false);
  box(1263,1771,170,82,ink);box(1272,1778,152,66,ivory);
  label('DFE • '+num,1348,1829,136,38,ink,false);
  box(1267,1684,162,45,ink);label(team,1348,1717,131,24,ivory);
  box(900,1925,891,110,ink);box(900,2027,891,8,a);
  label('C O R V E T T E',1294,2007,627,59,ivory);
  label(num,1710,2010,109,69,index===3?ivory:a);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=detailed?4:2;
  return map;
}

// Combine all surfaces with the same finish in a single indexed geometry.
function surface(){
  const xyz=[],rgb=[],tex=[],tri=[],panels=[];
  // Record panel boundaries while batching. A cracked clamshell can lose
  // triangles without punching through its bracing or the adjacent glass.
  const mark=panel=>panels.push({start:xyz.length/3,panel});
  const color=new THREE.Color();
  function grid(us,vs,pos,out,paint='#fff',uv=null){
    const n=us.length,start=xyz.length/3;
    for(const v of vs)for(const u of us){
      const p=pos(u,v);
      xyz.push(...p);
      color.set(typeof paint==='function'?paint(u,v):paint);
      rgb.push(color.r,color.g,color.b);
      if(uv){
        const [x,y]=uv(...p,u,v);tex.push(x/2048,1-y/2048);
      }
    }
    for(let j=1;j<vs.length;j++)for(let i=1;i<n;i++){
      const a=start+i-1+(j-1)*n,b=a+1,c=b+n,d=a+n;
      const e=typeof out==='function'?out((us[i-1]+us[i])/2,(vs[j-1]+vs[j])/2):out;
      const x=xyz[b*3]-xyz[d*3],y=xyz[b*3+1]-xyz[d*3+1],z=xyz[b*3+2]-xyz[d*3+2];
      const X=xyz[c*3]-xyz[a*3],Y=xyz[c*3+1]-xyz[a*3+1],Z=xyz[c*3+2]-xyz[a*3+2];
      if((y*Z-z*Y)*e[0]+(z*X-x*Z)*e[1]+(x*Y-y*X)*e[2]>=0)tri.push(a,b,c,a,c,d);
      else tri.push(a,d,c,a,c,b);
    }
  }
  function geometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    if(tex.length)g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
    g.userData.panels=panels;g.setIndex(tri);g.computeVertexNormals();
    return g;
  }
  function quad(a,b,c,d,n,f){grid([0,1],[0,1],(u,v)=>v?(u?c:d):(u?b:a),n,f)}
  function block(x,y,z,w,h,l,f){
    const a=[x-w/2,x+w/2],b=[y-h/2,y+h/2],c=[z-l/2,z+l/2];
    for(let i=0;i<2;i++){
      const t=i*2-1;
      grid(a,b,(u,v)=>[u,v,c[i]],[0,0,t],f);
      grid(b,c,(u,v)=>[a[i],u,v],[t,0,0],f);
      grid(c,a,(u,v)=>[v,b[i],u],[0,t,0],f);
    }
  }
  return {grid,geometry,quad,block,mark};
}

// Station table of half-width, fender line, and centerline.
const stations=[
 [front,.856,.538,.550],[-2.17,.887,.556,.571],[-2.05,.900,.582,.590],[-1.88,.911,.64,.609],
 [-1.69,.922,.708,.633],[-1.49,.929,.765,.654],[-1.235,.933,.794,.674],
 [-1.01,.926,.787,.695],[-.82,.911,.76,.708],[-.6,.897,.737,.728],
 [-.45,.889,.719,.739],[-.21,.884,.718,.742],[.18,.887,.737,.759],[.55,.902,.766,.778],
 [.83,.925,.800,.793],[1.06,.941,.817,.811],[1.22,.944,.822,.814],
 [1.42,.943,.821,.817],[1.68,.934,.810,.823],[2.04,.925,.797,.820],
 [2.20,.897,.791,.821],[rear,.853,.778,.808]
];
function profile(z){
  let j=0;while(j<stations.length-2&&stations[j+1][0]<z)j++;
  const a=stations[j],b=stations[j+1],t=clamp((z-a[0])/(b[0]-a[0]));
  return [mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)];
}
function sweep(z,t){
  const bow=.058*t*t+.09*t**8;
  return z+bow*(clamp((-z-1.73)/.53)**2-.68*clamp((z-1.83)/.44)**2);
}
function top(t,z){
  const [w,hip,h]=profile(z),p=Math.abs(t);
  const y=mix(h,hip,smooth((p-.395)/.43))-.047*clamp((p-.825)/.175)**2-.008*p*p;
  return [t*w,y,sweep(z,t)];
}
const shoulder=z=>profile(z)[1]-.055;
function face(t,z,y){
  const [w,hip]=profile(z);
  const inset=.053*clamp((.425-y)/.30)**1.5+.010*smooth((hip-.055-y)/.15);
  return [(w-inset)*t,y,sweep(z,t)];
}
function end(s,x,y,off=0){
  const z=s<0?front:rear;
  const t=x/face(1,z,y)[0];
  return [x,y,sweep(z,t)+off*s];
}

function shell(paint,trim,glass,lit,index,hi){
  const l=liveries[index],base=l.base;
  const spans=hi?[-1,-.972,-.93,-.85,-.765,-.66,-.57,-.49,-.395,-.23,0,.23,.395,.49,.57,.66,.765,.85,.93,.972,1]:
    [-1,-.935,-.825,-.61,-.4,0,.4,.61,.825,.935,1];
  const zs=[...stations.map(r=>r[0]),-1.97,-1.78,-1.59,-1.36,-.25,-.06,.06,.37,1.47,1.56,1.79,1.91,2.12].sort((a,b)=>a-b);
  const wide=hi?spans.flatMap((v,i)=>i&&v-spans[i-1]>.08?[(v+spans[i-1])*.5,v]:[v]):spans;
  const hood=(x,y,z)=>hoodUV(x,z),deck=(x,y,z)=>deckUV(x,z);
  paint.mark('hood');
  paint.grid(wide,zs.filter(z=>z<=-.25),top,UP,'#fff',hood);
  paint.mark('deck');
  paint.grid(wide,zs.filter(z=>z>=1.47),top,UP,'#fff',deck);
  trim.grid(spans,zs.filter(z=>z>=-.25&&z<=1.47),top,UP,base);
  trim.mark('floor');
  for(let j=0;j<8;j++)trim.block(0,.169,-2.06+(j+.5)*.515,1.49,.121,.515,deep);
  for(const s of [-1,1]){
    const endZ=s<0?front:rear,faceNormal=[0,0,s],sideNormal=[s,0,0];
    paint.mark(s<0?'nose':'tail');
    paint.grid(wide,[0,.14,.28,.4,.55,.69,.8,.94,1],(t,f)=>face(t,endZ,mix(.117,top(t,endZ)[1],f)),
      faceNormal,'#fff',(x,y)=>faceUV(s,x,y));
    paint.mark(s<0?'left':'right');
    trim.mark(s<0?'left':'right');
    const uv=(x,y,z)=>sideUV(s,z,y),levels=hi?[0,.09,.21,.34,.47,.57,.75,.91,1]:[0,.26,.55,.89,1];
    const [f,r]=axles;
    for(const [left,right] of [[front,f-arch],[f+arch,r-arch],[r+arch,rear]]){
      const cuts=[left,...zs.filter(z=>z>left&&z<right),right];
      paint.grid(cuts,levels,(z,t)=>face(s,z,mix(.117,shoulder(z),t)),sideNormal,'#fff',uv);
      trim.grid(cuts,[.093,.123],(z,y)=>face(s,z,y),sideNormal,deep);
      trim.grid(cuts,[0,1],(z,t)=>{const p=face(s,z,.096);p[0]*=mix(.78,1,t);return p},[0,-1,0],black);
    }
    for(const hub of axles){
      const angles=seq(0,pi,hi?28:12),az=u=>hub-arch*Math.cos(u),ay=u=>wheelY+arch*Math.sin(u);
      paint.grid(angles,levels,(u,t)=>face(s,az(u),mix(ay(u),shoulder(az(u)),t)),sideNormal,'#fff',uv);
      trim.grid(angles,[0,1],(u,t)=>{
        const [x,y,z]=face(s,az(u),ay(u));
        return [mix(x,.651*s,t),y,z];
      },u=>[0,-Math.sin(u),Math.cos(u)],deep);
      trim.grid(angles,[0,1],(u,t)=>[.648*s,mix(.111,ay(u),t),az(u)],sideNormal,deep);
      if(hi){
        trim.grid(angles,[0,.004,.011],(u,t)=>{
          const [x,y,z]=face(s,az(u)-t*Math.cos(u),ay(u)+t*Math.sin(u));
          return [x+s*(t===.004?.005:.002),y,z];
        },sideNormal,t=>base);
      }
    }
    // Behind each front wheel, a real inset effect from dark slots and bright edges.
    for(let j=0;j<3;j++){
      const y=.35+j*.058;
      const slit=(u,v)=>{let p=face(s,mix(-.726,-.443,u)+.016*j+v*.009,y+v*.044);
        p[0]+=s*.008;return p};
      trim.grid([0,1],[0,.18,.95,1],slit,sideNormal,(u,v)=>v===0?steel:deep);
    }
    if(hi){
      trim.grid([-.776,.789],[.104,.138],(z,y)=>[s*.86,y,z],sideNormal,black);
      trim.grid([-.776,.789],[.78,.861],(z,x)=>[s*x,.139,z],UP,base);
    }
    trim.mark(s<0?'mirrorL':'mirrorR');
    // Integrated rear-view mirror, gasket, reflective insert.
    trim.block(s*.864,.765,-.179,.145,.046,.075,black);
    const angles=seq(0,TAU,hi?18:10);
    trim.grid(angles,[0,.12,.40,.88,1],(theta,t)=>{
      const f=Math.sqrt(1-(t-1)**2)*.95+.05;
      return [s*(.966+Math.cos(theta)*.099*f),.807+Math.sin(theta)*.055*f,-.289+.165*t+.035*Math.cos(theta)*f];
    },(theta,t)=>[s*Math.cos(theta),Math.sin(theta),t-1],(theta,t)=>t===1?black:base);
    trim.grid(angles,[0,.85,1],(q,t)=>[s*(.966+.099*Math.cos(q)*t),.807+.055*Math.sin(q)*t,-.123+.035*Math.cos(q)*t],BACK,
      (q,t)=>t===1?black:'#a2bdcc');
  }

  trim.mark('nose');
  lit.mark('tail');
  // The C4 front clip has a wraparound rub strip, recessed indicators and twin openings.
  function patch(s,x0,x1,y0,y1,offset,f,g=trim){
    g.grid(seq(x0,x1,hi?8:4),[y0,y1],(x,y)=>end(s,x,y,offset),[0,0,s],f);
  }
  trim.grid(spans,[.399,.434],(t,y)=>{const q=face(t,front,y);q[2]-=.003;return q},FRONT,black);
  patch(-1,-.785,.785,.106,.154,.009,deep);
  patch(-1,-.23,.23,.27,.335,.005,black);
  for(const s of [-1,1]){
    trim.mark('nose');
    patch(-1,s*.021,s*.447,.163,.266,.007,deep);
    patch(-1,s*.483,s*.808,.317,.447,.010,deep);
    patch(-1,s*.501,s*.688,.344,.415,.014,'#d4e0e4');
    patch(-1,s*.698,s*.794,.342,.420,.017,'#ff7a07');
    patch(-1,s*.512,s*.752,.187,.255,.015,black);
    patch(-1,s*.534,s*.692,.199,.246,.018,'#f7eaaf');
    if(hi){
      for(let k=0;k<5;k++){
        patch(-1,s*(.53+.032*k),s*(.54+.032*k),.347,.411,.017,steel);
        patch(-1,s*(.06+.075*k),s*(.07+.075*k),.167,.264,.012,dark);
      }
      patch(-1,s*.498,s*.804,.427,.436,.017,'#62626b');
      for(const z of [-1.985,1.925]){
        trim.mark(s<0?'left':'right');
        trim.grid([z-.072,z+.072],[.374,.417],(q,y)=>{
          const p=face(s,q,y);p[0]+=.009*s;return p;
        },[s,0,0],z<0?'#ff8813':'#ed1010');
      }
    }
    trim.mark('tail');
    // Four individually recessed circular tail lamps with deep bezels.
    for(const cx of [.421,.663]){
      const angles=seq(0,TAU,hi?36:16);
      const ring=(g,ri,ro,depthIn,depthOut,f)=>{
        g.grid(angles,[0,1],(u,t)=>{
          const r=mix(ri,ro,t);
          return end(1,s*cx+r*Math.cos(u),.602+.948*r*Math.sin(u),mix(depthIn,depthOut,t));
        },BACK,f);
      };
      ring(trim,.097,.123,.018,.004,base);
      ring(trim,.087,.105,.023,.019,deep);
      ring(lit,0,.086,.035,.026,'#ff1b12');
      if(hi){
        ring(trim,.050,.053,.036,.035,'#a00a0b');
        ring(lit,.079,.084,.032,.031,'#fd4331');
      }
    }
    patch(1,.229*s,.284*s,.219,.304,.018,deep);
    patch(1,.236*s,.276*s,.232,.292,.023,'#dce1d9');
    patch(1,.665*s,.774*s,.223,.254,.012,'#b12021');
    for(const cx of [.446,.574]){
      const theta=seq(0,TAU,hi?20:10);
      trim.grid(theta,[2.149,2.294],(u,z)=>[s*cx+.054*Math.cos(u),.143+.047*Math.sin(u),z],
        u=>[Math.cos(u),Math.sin(u),0],steel);
      trim.grid(theta,[0,.045,.046,.054],(u,v)=>[s*cx+v*Math.cos(u),.143+.88*v*Math.sin(u),2.295],BACK,
        (u,v)=>v>.045?polish:deep);
    }
  }
  patch(1,-.76,.76,.106,.184,.007,black);
  patch(1,-.155,.155,.746,.778,.011,deep);
  patch(1,-.146,.146,.751,.771,.013,'#ff2f26',lit);
  trim.mark('nose');
  const chin=(t,v)=>{const q=face(t,front,.117);q[0]*=1.015;q[2]-=.035;q[1]=v;return q};
  trim.grid(spans,[.087,.123],chin,FRONT,black);
  trim.grid(spans,[0,1],(t,f)=>{const p=chin(t,.123);p[2]+=.075*f;return p},UP,black);
  paint.mark('deck');
  // Shallow molded lip at the trailing edge.
  paint.grid(spans,[0,.45,.72,1],(t,u)=>{
    const p=top(t,mix(2.118,rear,u));
    p[1]+=.003+.041*smooth(u)*(1-t**6);
    return p;
  },UP,'#fff',deck);
  paint.grid(spans,[0,1],(t,u)=>{
    const p=top(t,rear);
    p[1]+=(.003+.041*(1-t**6))*u;p[2]+=.001;
    return p;
  },BACK,'#fff',(x,y)=>faceUV(1,x,y));
}


function cabin(paint,trim,glass,index,hi){
  paint.mark('');trim.mark('');
  const {base}=liveries[index];
  const ts=hi?seq(-1,1,18):seq(-1,1,8);
  const near=(p,t)=>[
    p*mix(.816,.643,t),
    mix(.747-.035*p*p,1.173-.043*p*p,t)+.02*Math.sin(t*pi),
    mix(-.477+.169*p*p,.231+.048*p*p,t)-.029*Math.sin(t*pi)
  ];
  const far=(p,t)=>[
    p*mix(.656,.819,t),
    mix(1.172-.045*p*p,.826-.024*p*p,t)+.031*Math.sin(t*pi),
    mix(.778-.025*p*p,1.737-.313*p*p,t)+.025*Math.sin(t*pi)
  ];
  const topEdge=(p,t)=>[
    p*mix(.643,.656,t),
    mix(1.173-.043*p*p,1.172-.045*p*p,t)+.019*Math.sin(t*pi),
    mix(.231+.048*p*p,.778-.025*p*p,t)
  ];
  const low=(p,t)=>[
    p*(.826+.02*t),top(.9,mix(-.307,1.424,t))[1]-.016,mix(-.307,1.424,t)
  ];
  const windowColor=(u,t)=>t<.1?'#101a26':t<.66?'#1f3443':'#354b60';
  // The glass is inset under a black surround with a sponsor strip across the brow.
  glass.mark('windshield');
  glass.grid(ts,[0,.10,.48,.63,.72,.81,1],near,[0,1,-1],windowColor);
  glass.mark('hatch');
  glass.grid(ts,[0,.26,.43,.52,.75,.92,1],far,[0,1,1],
    (p,t)=>t<.48?'#31445a':t<.85?'#1b2c3c':'#0f1824');
  glass.mark('');
  paint.mark('visor');
  paint.grid(ts,[0,.51,1],(p,t)=>{
    const [x,y,z]=near(.981*p,mix(.755,.994,t));return [x,y+.004,z-.0025];
  },[0,1,-1],'#fff',(x,y,z,p,t)=>[1345-p*445,2035-t*109]);
  paint.mark('roof');
  paint.grid(ts,[0,.05,.20,.47,.75,.94,1],topEdge,UP,'#fff',(x,y,z)=>roofUV(x,z));
  // Use a black lip along the bottom to seal the cowl against the hood.
  trim.grid(ts,[0,1],(p,t)=>{
    const q=near(p,0);q[1]-=.043*t;q[2]-=.022*t;return q;
  },FRONT,black);
  trim.grid(ts,[0,1],(p,t)=>{
    const q=far(p,1);q[1]-=.04*t;q[2]+=.028*t;return q;
  },BACK,black);
  trim.grid(ts,[0,.049],(p,t)=>{
    const q=near(p,t);q[1]+=.003;return q;
  },[0,1,-1],black);
  trim.grid(ts,[.95,1],(p,t)=>{
    const q=far(p,t);q[1]+=.003;return q;
  },[0,1,1],black);
  trim.mark('hatch');
  if(hi)for(let i=1;i<=9;i++){
    const t=.015+i*.088;
    trim.grid(ts,[t,t+.005],(p,u)=>{const q=far(p*.947,u);q[1]+=.002;return q},[0,1,1],'#293542');
  }
  for(const s of [-1,1]){
    trim.mark('');
    const N=[s,0,0];
    // A little extra width over the sill creates a continuous window seal.
    function side(p,t){
      const a=near(s,t),b=topEdge(s,.769),c=low(s,.607),k=mix(.718,.769,p);
      return [
        mix(a[0],mix(c[0],b[0],t),p)+s*.012*Math.sin(p*pi),
        mix(a[1],mix(k,b[1],t),p),
        mix(a[2],mix(.744,b[2],t),p)
      ];
    }
    function quarter(p,t){
      const a=far(s,t),b=side(1,1-t);
      return [mix(b[0],a[0],p),mix(b[1],a[1],p),mix(b[2],a[2],p)];
    }
    glass.mark(s<0?'doorL':'doorR');
    glass.grid([0,.37,.67,1],[0,.16,.51,.76,1],side,N,
      (p,t)=>t<.5?'#111c27':t<.75?'#192c3b':'#2a3c4b');
    trim.grid([0,.35,.76,1],[0,.21,.45,.69,1],quarter,N,base);
    const sideTrim=(u,v)=>{const q=side(u,v);q[0]+=.004*s;return q};
    trim.grid([0,.069],[0,.33,.64,1],sideTrim,N,black);
    trim.grid([.916,1],[0,.55,1],sideTrim,N,black);
    trim.grid([0,.37,.67,1],[.948,1],sideTrim,N,black);
    trim.grid([0,.37,.67,1],[0,.063],sideTrim,N,black);
    trim.grid([0,.07,.37,.57,.76,1],[0,1],(p,t)=>{
      const q=side(p,0);q[1]-=.037*t;q[0]+=s*t*.013;return q
    },N,black);
    trim.grid([0,.33,.66,1],[0,1],(p,t)=>{
      const q=quarter(p,1);q[1]-=.033*t;return q
    },N,base);
    trim.grid([0,.54,.88,1],[0,1],(p,t)=>{
      const q=topEdge(s,mix(.769,1,p));q[1]-=t*.025;
      return q
    },N,base);
    trim.grid([0,.35,.65,1],[0,1],(p,t)=>{
      const q=topEdge(s,p);q[1]-=.021*t;q[0]+=.004*s;return q
    },N,black);
    trim.grid([.962*s,s],[0,.22,.47,.77,1],(p,t)=>{
      const q=near(p,t);q[1]+=.005;return q;
    },[s,1,-1],black);
    trim.grid([.964*s,s],[0,.26,.43,.52,.75,.92,1],(p,t)=>{
      const q=far(p,t);q[1]+=.006;return q;
    },[s,1,1],black);
  }
  return {near,far,face,end,top,profile,base};
}

function wheel(index,hi){
  const g=surface();
  const az=seq(0,TAU,hi?40:18);
  const rim=[1,4,5,7].includes(index)?'#d6d8df':index===3?'#f7f8ec':'#abb1b8';
  function lathe(shape,steps=az){
    for(let j=1;j<shape.length;j++){
      const [x,r]=shape[j-1],[X,R,color]=shape[j];
      g.grid(steps,[0,1],(a,t)=>[mix(x,X,t),Math.cos(a)*mix(r,R,t),Math.sin(a)*mix(r,R,t)],
        a=>[r-R,(X-x)*Math.cos(a),(X-x)*Math.sin(a)],color);
    }
  }
  const row=(x,r,col)=>[x,r,col];
  lathe([row(-.116,0),row(-.12,.299,deep),row(-.107,.331,black),row(.107,.331,'#191b20'),
    row(.121,.316,'#20232a'),row(.129,.281,'#17181d'),row(.124,.245,'#202228'),
    row(.125,.233,black),row(.127,.224,polish),row(.116,.207,rim),
    row(.075,.192,steel),row(.067,.183,'#323542'),row(.039,.18,black),
    row(.039,.053,'#50515a'),row(.085,.051,dark),row(.085,0,rim)]);
  if(hi){
    for(let j=-2;j<=2;j++){
      const x=.039*j;
      lathe([row(x,.332),row(x+.006,.332,deep)]);
    }
    for(let sign of [-1,1])g.block(.051,-.016,.138*sign,.017,.117,.040,sign===1?'#d32318':'#484b52');
  }
  // Five swept sawblades with a dark machined chamfer on each leading edge.
  for(let j=0;j<5;j++){
    const a=j*TAU/5;
    const pt=(x,r,t)=>[x,r*Math.cos(a)-t*Math.sin(a),r*Math.sin(a)+t*Math.cos(a)];
    const A=pt(.096,.029,-.031),B=pt(.096,.027,.025),C=pt(.11,.185,.084),D=pt(.112,.215,.007);
    g.quad(A,B,C,D,[1,0,0],rim);
    g.quad(A,D,pt(.079,.201,.002),pt(.076,.04,-.041),[1,0,0],steel);
    if(hi){
      g.quad(B,C,pt(.076,.18,.097),pt(.074,.037,.034),[1,0,0],polish);
      const center=pt(.107,.045,-.002);
      g.grid(seq(0,TAU,6),[0,.0077],(u,r)=>[.110,center[1]+r*Math.cos(u),center[2]+r*Math.sin(u)],[1,0,0],black);
      for(let k=0;k<3;k++){
        const offset=a+.40*k;
        g.grid(seq(0,TAU,5),[0,.0045],(u,r)=>[.057,.161*Math.cos(offset)+r*Math.cos(u),.161*Math.sin(offset)+r*Math.sin(u)],[1,0,0],black);
      }
    }
  }
  lathe([row(.089,.056),row(.103,.053,rim),row(.105,.032,rim),row(.113,.029,polish),row(.115,0,black)],seq(0,TAU,hi?20:10));
  return g.geometry();
}

function contactShadow(){
  const c=document.createElement('canvas');c.width=96;c.height=192;
  const ctx=c.getContext('2d');
  for(let i=0;i<24;i++){
    const t=i/24;
    ctx.fillStyle='rgba(0,0,0,'+(.018+.083*t*t)+')';
    ctx.beginPath();
    const w=mix(96,58,t),h=mix(192,151,t);
    ctx.roundRect((96-w)/2,(192-h)/2,w,h,mix(24,12,t));ctx.fill();
  }
  const map=new THREE.CanvasTexture(c);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.72,5.43),new THREE.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  mesh.rotation.x=-pi/2;mesh.position.y=.017;
  mesh.renderOrder=1;
  return mesh;
}

export function createCar(index=0,detailed=true){
  const car=new THREE.Group(),l=liveries[index];
  car.name='C4 #'+l.number+' '+l.name;
  const paint=surface(),trim=surface(),glass=surface(),lit=surface();
  shell(paint,trim,glass,lit,index,detailed);
  const surfaces=cabin(paint,trim,glass,index,detailed);
  const coat=(roughness,metalness,extra={})=>new THREE.MeshStandardMaterial({
    vertexColors:true,roughness,metalness,...extra
  });
  const rubber=coat(.49,.24,{envMapIntensity:.55});
  const brakeMat=new THREE.MeshBasicMaterial({vertexColors:true,color:0xba4d46,toneMapped:false});
  const attach=(name,g,mat)=>{
    const m=new THREE.Mesh(g.geometry(),mat);
    m.name=name;car.add(m);
  };
  attach('Clamshell',paint,coat(.29,.20,{map:paintSheet(index,detailed),envMapIntensity:.76}));
  attach('Trim',trim,coat(.36,.21,{envMapIntensity:.64}));
  attach('Glass',glass,coat(.18,.45,{envMapIntensity:.47}));
  attach('Lamps',lit,brakeMat);
  const rims=wheel(index,detailed),wheels=[];
  for(const z of axles)for(const sign of [-1,1]){
    const m=new THREE.Mesh(rims,rubber);
    m.scale.x=sign;m.position.set(sign*(z<0?.801:.811),wheelY,z);
    m.name='Wheel';m.rotation.order='YZX';car.add(m);wheels.push(m);
  }
  car.userData.contactShadow=contactShadow();
  car.add(car.userData.contactShadow);
  const updateBody=bodyDamage(car,wheels,{...surfaces,detailed,accent:l.accent});
  car.userData.update=(speed,steer,brake,dt,wear=null)=>{
    updateBody(wear,speed,steer,brake,dt);
    brakeMat.color.setHex(brake?0xffffff:0xba4d46);
  };
  return car;
}
