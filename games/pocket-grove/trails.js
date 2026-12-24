import * as T from 'three';
import { put, bake } from './world.js';
import { berry } from './props.js';

const { sin, cos, abs, PI } = Math, tau = PI * 2;
const white = 0xfff9e6, ink = 0x24193b, peach = 0xff887a, honey = 0xffab19;
const sides = [-1,1];
const sphere = new T.SphereGeometry(1,10,7);
const stone = new T.DodecahedronGeometry(1);
const leaf = new T.IcosahedronGeometry(1);
const tube = new T.CylinderGeometry(.76,1,1,8);
const point = new T.ConeGeometry(1,1,7);
const materials = new Map();

function sculpt(g,shape,color,x,y,z,w,h=w,d=w){
 if(!materials.has(color)) materials.set(color,new T.MeshLambertMaterial({color}));
 const m = put(g,new T.Mesh(shape,materials.get(color)),x,y,z);
 m.scale.set(w,h,d);
 return m;
}
const oval = (g,...args)=>sculpt(g,sphere,...args);
const rock = (g,...args)=>sculpt(g,stone,...args);
const gem = (g,...args)=>sculpt(g,leaf,...args);
const stem = (g,...args)=>sculpt(g,tube,...args);
const cone = (g,...args)=>sculpt(g,point,...args);
function batch(parent,group,x=0,y=0,z=0){
 return put(parent,bake(group,false),x,y,z);
}

// Keep the contact points fixed so bobbing and hopping never move a pickup.
function critter(kind,x,z){
 const root = new T.Group(), rig = put(root,new T.Group());
 const body = new T.Group(), head = new T.Group();
 const coat = {bunny:0xffefd8,squirrel:0xd65315,duck:0xffde18,otter:0x8d5039,frog:0x74d62d,bat:0x6449b2}[kind];
 const duck=kind==='duck', frog=kind==='frog', bat=kind==='bat', squirrel=kind==='squirrel';
 const muzzle=kind==='otter'?0xffdaa7:white;
 const wings=[];
 oval(body,coat,0,.4,-.035,.395,.393,.35);
 oval(body,bat?0xc0a0ff:muzzle,0,.35,.093,.305,.309,.274);
 oval(head,coat,0,0,0,.516,.447,.456);
 for(const s of sides){
  oval(body,duck?honey:frog?0xa6ef31:coat,s*.228,.092,.125,.194,.108,duck?.29:.235);
  if(!bat) oval(body,duck?0xffb50d:coat,s*(duck?.355:frog?.311:.253),.407,duck?-.04:frog?.192:.278,.139,.223,.155).rotation.z=s*(duck?.33:-.48);
  if(frog) oval(body,0x4fb333,s*.344,.21,-.04,.205,.19,.28);
  if(frog){
   oval(head,coat,s*.292,.282,.056,.208,.226,.2);
   oval(head,white,s*.292,.295,.136,.189,.184,.167);
  }
  const ex=s*(frog?.284:.204),ey=frog?.316:.047,ez=frog?.261:.394;
  oval(head,ink,ex,ey,ez,frog?.107:.083,.125,.052).rotation.y=s*.39;
  oval(head,white,ex-.02,ey+.047,ez+.046,.031,.036,.018);
  oval(head,peach,s*.335,-.074,.33,.082,.045,.025).rotation.y=s*.75;
  if(kind==='bunny'){
   const ear=put(head,new T.Group(),s*.2,.586,-.084);
   ear.rotation.z=-s*(s<0?.23:.42);
   oval(ear,coat,0,.018,0,.15,.41,.122);
   oval(ear,peach,0,.039,.058,.102,.304,.084);
  }else if(bat||squirrel){
   cone(head,bat?0x453182:coat,s*.326,.365,-.035,.205,bat?.555:.41,.158).rotation.z=-s*.4;
   cone(head,bat?0xff7cc2:0xffb653,s*.335,.392,.049,.136,bat?.36:.252,.103).rotation.z=-s*.4;
  }else if(kind==='otter'){
   oval(head,coat,s*.42,.235,-.04,.137,.131,.117);
   oval(head,0xffbea0,s*.42,.235,.029,.084,.075,.06);
   for(let j=0;j<2;j++)oval(head,ink,s*.324,-.142-j*.064,.353,.132,.012,.011).rotation.z=s*(.21-.37*j);
  }
  if(!duck&&!frog&&!bat)oval(head,muzzle,s*.098,-.117,.41,.166,.133,.085);
  if(bat){
   cone(head,white,s*.069,-.157,.434,.042,.108,.049).rotation.x=PI;
   // Scalloped wing membrane and raised ribs, each wing rotates as one.
   const panel=new T.Group();
   const outline = new T.Shape([[0,0],[.18,.25],[.43,.35],[.68,.36],[.53,.19],[.505,-.03],[.36,.018],[.274,-.155],[.136,-.102],[0,-.24]].map(([u,v])=>new T.Vector2(u,v)));
   sculpt(panel,new T.ExtrudeGeometry(outline,{depth:.049,bevelEnabled:false}),0xb371e6,0,0,0,1);
   gem(panel,0x482582,.31,.18,.049,.048,.457,.05).rotation.z=-1.07;
   gem(panel,0x62318d,.239,.076,.05,.028,.198,.029).rotation.z=.236;
   const wing=batch(rig,panel,s*.31,.48,-.161);
   wing.scale.x=s;
   wings.push(wing);
  }
 }
 if(duck){
  oval(head,0xee7612,0,-.107,.458,.23,.088,.195);
  oval(head,0xff9a00,0,-.075,.449,.222,.066,.205);
  for(let j=0;j<2;j++)oval(head,coat,-.023+j*.106,.414,-.021,.07,.153-j*.044,.064).rotation.z=.33+j*.31;
  oval(body,white,0,.427,-.349,.198,.157,.228).rotation.x=.5;
 }else if(frog||bat){
  for(const s of sides)oval(head,ink,s*.071,-.091,.445,.083,.017,.017).rotation.z=s*.331;
  if(frog)for(const s of sides)oval(head,0x398a28,s*.055,.033,.447,.017,.02,.017);
 }else{
  oval(head,kind==='bunny'?0xed6953:ink,0,-.061,.485,.067,.047,.048);
  oval(head,ink,0,-.119,.5,.014,.056,.015);
  for(const s of sides)oval(head,ink,s*.044,-.166,.49,.046,.011,.012).rotation.z=s*.198;
  if(kind==='bunny'){
   oval(body,white,0,.313,-.371,.193);
   cone(body,0xff6411,0,.323,.353,.123,.386,.119).rotation.set(PI,0,-.326);
   gem(body,0x55be25,-.095,.549,.349,.092,.19,.088).rotation.z=.606;
  }else if(squirrel){
   // Curled brush with a pale tip; an acorn between both paws.
   for(const [u,v,r,c] of [[.315,.39,.242,0xa43811],[.524,.518,.253,0xc43d0d],[.662,.732,.268,coat],[.757,.946,.308,0xe85915],[.71,1.151,.32,0xf47819],[.57,1.31,.28,0xff9a28],[.399,1.358,.198,0xffce75]]){
    oval(body,c,u,v,-.349,r,r,r*.89);
   }
   oval(body,0xb76318,0,.335,.368,.131,.152,.129);
   oval(body,0x632b1c,0,.424,.368,.155,.061,.153);
   stem(body,0x632b1c,0,.479,.368,.033,.107,.03).rotation.z=.25;
  }else{
   oval(body,coat,-.281,.153,-.43,.136,.128,.49).rotation.y=.7;
   for(let j=-2;j<=2;j++)oval(body,j%2?0xf98d9c:0xffb8ab,.044*j,.336,.373,.054,.151,.066).rotation.z=-.292*j;
  }
 }
 batch(rig,body);
 const face=batch(rig,head,0,.91,.082);
 root.name=kind;
 root.position.set(x,0,z);
 root.rotation.y=x<0?.45:-.45;
 root.scale.setScalar(kind==='bunny'?.93:bat?.963:squirrel?1.01:1.065);
 const animate=t=>{
  const phase=t*2.8+x, jump=bat?.49+.125*sin(phase):duck?.046+.044*sin(phase):.184*Math.max(0,sin(phase*1.34))**4;
  rig.position.y=kind==='otter'?-.111+.047*sin(phase):jump;
  rig.scale.y=1+.031*sin(phase);
  face.rotation.set(-.34+.077*sin(phase),.283*sin(phase*.61),.102*sin(phase*.79));
  rig.rotation.y=.13*cos(phase*.55);
  wings.forEach((w,i)=>w.rotation.z=(2*i-1)*(.5*sin(t*13)-.22));
 };
 return {root,animate};
}

const tide = x=>-2.42+1.25*sin(x*.56)+.345*cos(1.2*x);
const river = z=>-2.28+1.88*sin(z*.585);
const width = z=>1.51+.24*cos(z*.86);
const water = [()=>false,(x,z)=>z<tide(x),(x,z)=>abs(x-river(z))<width(z)];

// Painted paths, banks and moss are a single texture. Shorelines use the same
// world functions as swimming, keeping the switch in pose at the water's edge.
function terrain(root,index,rnd){
 const bay=index===1,fen=index===2;
 const surface = new T.MeshLambertMaterial({color:[0xb4cd37,0xffd57a,0x288276][index]});
 const ground=put(root,new T.Mesh(new T.PlaneGeometry(40,40),surface));
 ground.rotation.x=-PI/2;
 ground.receiveShadow=true;
 // Extend the floor past the detailed patch so low camera angles reach
 // a foggy horizon even when the player stands against the far bank.
 const distant=put(root,new T.Mesh(new T.PlaneGeometry(112,112),
  new T.MeshLambertMaterial({color:[0x708c1b,0x065cce,0x2a4065][index]})),0,-.071,0);
 distant.rotation.x=-PI/2;
 if(typeof document==='undefined')return;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const c=canvas.getContext('2d');
 c.translate(512,512);c.scale(25.6,25.6);
 const dot=(x,z,w,h,col,angle=0)=>{
  c.fillStyle=col;c.beginPath();c.ellipse(x,z,w,h,angle,0,tau);c.fill();
 };
 const gradient=c.createRadialGradient(0,0,2,0,0,18);
 gradient.addColorStop(0,['#b0cc33','#ffe28d','#328a7a'][index]);
 gradient.addColorStop(1,['#6e8a1c','#ed903b','#243460'][index]);
 c.fillStyle=gradient;c.fillRect(-20,-20,40,40);
 for(let i=0;i<700;i++)dot(rnd()*26-13,rnd()*22-11,.38+rnd()*.84,.16+rnd()*.66,i%2?'#fff9a217':'#5e31151a',rnd()*tau);
 c.lineCap='round';c.lineJoin='round';
 if(!bay&&!fen){
  c.beginPath();c.moveTo(-1,11);c.bezierCurveTo(-2,5.1,3.8,4.19,1.15,1.22);
  c.bezierCurveTo(-.89,-1.04,-6.3,-2.83,-5.25,-4.8);c.bezierCurveTo(-4.74,-6.52,2.4,-6.62,1,-10.19);
  for(const [color,w] of [['#82921a',2.63],['#fff0a2',2.45],['#e7963d',2.31],['#f2b650',1.85]]){
   c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
 }else{
  const side=(sign,direction)=>{
   for(let j=0;j<=160;j++){
    const u=(j*.25-20)*direction;
    c.lineTo(...(bay?[u,tide(u)]:[river(u)+sign*width(u),u]));
   }
  };
  c.beginPath();side(-1,1);
  if(bay){c.lineTo(20,-20);c.lineTo(-20,-20)}else side(1,-1);
  c.closePath();
  const bank=bay?['#e09234','#fffddd','#5cecd6','#1acddd']:['#20415f','#6bd4b2','#28798e','#205784'];
  for(const [j,w] of [1.34,.71,.47,.27].entries()){
   c.strokeStyle=bank[j];c.lineWidth=w;c.stroke();
  }
  c.fillStyle=bank[3];c.fill();
  c.save();c.clip();
  for(let j=0;j<480;j++)dot(rnd()*28-14,rnd()*26-13,.13+rnd()*.99,.04+rnd()*.33,j%2?'#eeffff25':'#1240ac30');
  if(bay){
   const deep=c.createLinearGradient(0,-2,0,-14);
   deep.addColorStop(0,'#0589e300');deep.addColorStop(1,'#0148cbe6');
   c.fillStyle=deep;c.fillRect(-20,-20,40,40);
  }
  c.restore();
 }
 for(let i=0;i<15500;i++){
  const x=rnd()*23-11.5,z=rnd()*22-11;
  if(water[index](x,z)){
   if(i%12===0)dot(x,z,.036+rnd()*.162,.012+rnd()*.024,'#b9ffff7b');
   continue;
  }
  dot(x,z,.024+rnd()*.071,.017+rnd()*.028,i%2?'#fff5af48':'#48102d29',rnd()*tau);
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
 surface.color.set(0xffffff);surface.map=map;
}

function maple(g,x,z,s,i){
 const tree=put(g,new T.Group(),x,0,z,s,.94*i);
 stem(tree,0x874228,0,1.32,0,.39,2.7,.38);
 for(const side of sides){
  stem(tree,0x703322,side*.51,1.809,0,.149,1.83,.151).rotation.z=-side*.79;
  for(let j=-1;j<2;j++)gem(tree,0x773f22,side*.355,.159,j*.318,.191,.607,.173).rotation.z=side*1.14;
 }
 const palette=[[0xff9621,0xf96315,0xffc227],[0xed4210,0xbe2b0a,0xff7420],[0xffbf21,0xe8940a,0xffe149]][i%3];
 for(let j=0;j<6;j++){
  const a=j*tau/6;
  rock(tree,palette[j%2],sin(a)*1.031,2.81+sin(j*2.4)*.336,cos(a)*1.05,1.221,1.27,1.16).rotation.y=a;
 }
 rock(tree,palette[2],0,3.88,0,1.88,1.4,1.84);
 if(i%3===0){
  stem(tree,0x86401f,0,1.897,1.1,.055,1.15,.053);
  for(let k=0;k<4;k++){
   let r=.516-abs(1.45-k)*.089;
   rock(tree,k%2?honey:0xffda2b,0,.881+k*.226,1.1,r,.206,r);
  }
  rock(tree,0x55210c,0,1.084,1.54,.126,.134,.087);
 }
}

function palm(g,x,z,s,i){
 const tree=put(g,new T.Group(),x,0,z,s,i*1.86);
 for(let j=0;j<8;j++){
  const r=.32-j*.016;
  stem(tree,j%2?0xbf652a:0x9f4c1e,j*j*.015,.233+j*.452,0,r,.54,r).rotation.z=-.058*j;
 }
 for(let j=0;j<9;j++){
  const frond=put(tree,new T.Group(),.876,3.5,0,1,j*tau/9);
  const c=[0x60c424,0x208332,0x2faa25][j%3];
  gem(frond,c,0,.286,.762,.482,.175,1.23).rotation.x=-.345;
  gem(frond,c,0,.136,1.729,.433,.138,1.09).rotation.x=.55;
 }
 for(const s of sides)rock(tree,0x733415,.876+s*.173,3.293,.234,.272);
}

function mushroom(g,x,z,s,i){
 const m=put(g,new T.Group(),x,0,z,s,i*1.93);
 m.rotation.z=.22*sin(i*2);
 stem(m,0xb4e6dc,0,.8,0,.28,1.64,.28);
 rock(m,0x6c348d,0,1.52,0,1.154,.3,1.154);
 rock(m,i%2?0xc95ede:0x2ab0da,0,1.726,0,1.183,.631,1.183);
 for(let j=0;j<7;j++){
  const a=j*tau/7;
  gem(m,0xfffccf,.732*cos(a),2.124,.732*sin(a),.17,.094,.17);
 }
 gem(m,0xffff9a,0,2.3,0,.238,.113,.24);
}

function lighthouse(g){
 const m=put(g,new T.Group(),-.65,0,-12.84,1.14);
 rock(m,0x8a6956,0,-.15,0,2.99,.985,2.33);
 for(let j=0;j<5;j++){
  const r=1.085-j*.073;
  stem(m,j%2?0xe92e23:white,0,1.017+j*.827,0,r,.879,r);
  if(!(j%2))rock(m,0x14385a,0,1.037+j*.827,r*.88,.197,j?.215:.427,.122);
 }
 stem(m,0x1e3157,0,4.888,0,1.146,.233,1.146);
 stem(m,0xffd715,0,5.454,0,.647,1.061,.647);
 for(let j=0;j<6;j++){
  const a=tau*j/6;
  stem(m,0x254178,.612*sin(a),5.457,.612*cos(a),.044,1.065,.044);
 }
 cone(m,0xfe3012,0,6.45,0,1.08,1.18,1.08);
 gem(m,honey,0,7.03,0,.181);
 for(const s of sides){
  const boat=put(g,new T.Group(),7.23*s,.061,-11.1-s*.99,1+s*.119,-s*.51);
  rock(boat,0xce491e,0,.166,0,1.126,.356,.52);
  rock(boat,white,0,.278,0,1.043,.311,.49);
  stem(boat,0x4d2a27,0,1.684,0,.041,2.656,.039);
  for(const j of sides)cone(boat,j<0?white:honey,j*.408,1.512,0,.54,2.077,.16).rotation.z=.224*j;
 }
}

function moongate(g){
 const m=put(g,new T.Group(),-.42,0,-10.385);
 for(const s of sides){
  for(let j=0;j<4;j++){
   const r=.98-j*.133;
   stem(m,j%2?0x474475:0x5b6499,s*2.46,.498+j*1.013,0,r,1.061,r);
   stem(m,0x4fffe6,s*2.46,.997+j*1.013,0,r*.871,.084,r*.871);
  }
 }
 for(let j=-5;j<=5;j++){
  const a=j*.262;
  rock(m,j%2?0x5b6393:0x797db2,sin(a)*2.51,3.44+cos(a)*2.29,0,.748,.674,.65).rotation.z=-a;
  gem(m,0x72fff4,sin(a)*2.51,3.44+cos(a)*2.29,.588,.146,.263,.145).rotation.z=-a;
 }
 // A crescent cut from a single shape, suspended inside the stone arch.
 const crescent=new T.Shape();
 crescent.absarc(0,0,1.071,1.01,tau-1.01);
 crescent.absarc(.689,0,.926,-1.71,-tau+1.71,true);
 sculpt(m,new T.ExtrudeGeometry(crescent,{depth:.127,bevelEnabled:false}),0xffeb6e,.058,3.365,.228,1).rotation.z=-.27;
 stem(m,0xa88848,.616,4.728,0,.028,.988,.028);
 for(const s of sides){
  gem(m,0xfff3a1,s*1.38,2.49,.259,.137,.38,.128);
  gem(m,0xfff3a1,s*1.38,2.49,.259,.287,.116,.135);
 }
}

function scatter(g,index,rnd,locations){
 const bay=index===1,fen=index===2;
 const wet=water[index];
 if(fen){
  const [x,z]=locations[0];
  rock(g,0x58a95a,x,.018,z,.719,.033,.611);
  for(let j=-1;j<2;j++)gem(g,j?0xff90cc:white,x+.47+j*.092,.133,z+.329,.082,.163,.088).rotation.z=-.55*j;
 }
 for(let i=0;i<205;i++){
  const x=17*rnd()-8.5,z=15*rnd()-7.5,r=.5+rnd()*.82;
  if(locations.some(([u,v])=>(u-x)**2+(v-z)**2<1.14))continue;
  if(wet(x,z)){
   if(fen&&i%2){
    rock(g,0x459d60,x,.029,z,.361*r,.039,.32*r);
    if(i%3===0)for(let j=-1;j<2;j++)gem(g,j?0xff90cc:white,x+.113*j,.129,z,.106,.19,.118).rotation.z=-.55*j;
   }
  }else if(bay){
   if(i%8===0){
    const c=i%3===0?0xf84d3d:0xff8830;
    for(let j=0;j<5;j++){
     const a=tau*j/5;
     gem(g,c,x+.097*r*sin(a),.036,z+.097*r*cos(a),.077*r,.057,.197*r).rotation.y=a;
    }
    gem(g,white,x,.086,z,.038);
   }else if(i%4===0)for(let j=-2;j<=2;j++)gem(g,j%2?0xffb5a8:white,x+.047*j,.037,z-.01*j*j,.059*r,.06,.162*r).rotation.y=.224*j;
   else if(i%5===0)rock(g,0xd6915f,x,.018,z,.15,.053,.088);
  }else{
   for(let j=-1;j<2;j++)gem(g,fen?0x27877d:0x72961d,x+j*.077,.085*r,z,.053,.171*r,.078).rotation.z=-j*.53;
   if(i%5===0){
    const color=fen?0xe7a3ff:(i%2?white:0xff6816);
    for(const s of sides)for(const j of sides)gem(g,color,x+s*.077,.198*r,z+j*.077,.087,.069,.126).rotation.y=s*j*.786;
    gem(g,0xffdb16,x,.246*r,z,.077);
   }else if(!fen&&i%2===0)gem(g,i%3?0xff7d0e:0xffde26,x+.281,.021,z,.087,.027,.175).rotation.y=i;
  }
 }
}

function scenery(root,index,rnd,locations){
 const bay=index===1,fen=index===2,wet=water[index];
 const edges=new T.Group(),details=new T.Group(),layers=[];
 scatter(details,index,rnd,locations);
 root.add(bake(details,false));
 // A low rim marks the playable area. Tall silhouettes are set back from it.
 for(let i=0;i<4;i++){
  const back=new T.Group(),s=i%2?1:-1;
  for(let j=-9;j<=9;j++){
   const x=i<2?j*.971:s*(9.029+rnd()*.531),z=i<2?s*(8.051+rnd()*.452):j*.872;
   const r=.42+rnd()*.56;
   if(wet(x,z)){
    if(j%2===0)rock(edges,bay?0x89e7f3:0x50718b,x,.087,z,.624,.242,.449);
    continue;
   }
   if(bay){
    rock(edges,j%2?0xd7834d:0xeea059,x,.019,z,r,.34*r,.698);
   }else{
    rock(edges,fen?(j%2?0x2b6364:0x19646b):(j%2?0x77a32e:0x497a26),x,.192,z,r,.68*r,r);
   }
   if(j%2===0){
    if(!fen)for(let k=-1;k<=1;k++)gem(edges,bay?0x6aaf2a:0x496c23,x+k*.196,.321,z,.144,.61*r,.24).rotation.z=-k*.682;
    else mushroom(edges,x,.38+z,.247+r*.227,j);
   }
  }
  for(let j=-3;j<=3;j++){
   const x=i<2?j*3.445:s*(11.037+rnd()*1.179),z=i<2?s*(10.359+rnd()*1.36):j*3.024;
   if(wet(x,z)||((bay||fen)&&i===0&&abs(x)<3.9))continue;
   const k=(i*7+j+3),size=.72+rnd()*.613;
   if(bay)palm(back,x,z,size,k);
   else if(fen){
    mushroom(back,x,z,size*1.498,k);
    mushroom(back,x+.925,z+.68,size*.892,k+1);
   }else maple(back,x,z,size,k);
  }
  // Overlap the far bank with distant hills; the moon gate frames the
  // valley between the mountains, preserving the water's vanishing point.
  if(!bay){
   for(let j=-4;j<=4;j++){
    const x=i<2?j*4.29:s*16.81,z=i<2?s*16.81:j*4.29;
    const height=2.96+2.97*rnd()+(fen?2.26:0);
    const colors=fen?[0x313166,0x3d3576,0x495289]:[0x92a721,0x909315,0xc7891f];
    const hill=rock(back,colors[Math.abs(j)%3],x,-1.85,z,4.59,height,4.7);
    hill.rotation.y=j*.94;
    if(fen)for(let k=-1;k<2;k++){
     gem(back,k===0?0x47d2ce:0x5d7bd7,x+k*.57,2.1,z-1,.68,2.68-.66*abs(k),.68).rotation.z=-.38*k;
    }
   }
  }
  if(i===0){if(bay)lighthouse(back);if(fen)moongate(back)}
  if(back.children.length){
   const wall=bake(back);root.add(wall);
   layers.push({wall,axis:i<2?'z':'x',side:s});
  }
 }
 root.add(bake(edges));
 return layers;
}

function motes(root,index,rnd){
 // One instance batch each for airborne petals / fireflies and sea glints.
 const count=index===1?73:43,swarm=new T.InstancedMesh(leaf,new T.MeshBasicMaterial({color:[0xffbd25,0xd8ffff,0xf7ff81][index]}),count);
 root.add(swarm);swarm.frustumCulled=false;
 const seeds=Array.from({length:count},()=>[rnd()*20-10,rnd()*17-8.5,rnd()*tau]);
 const obj=new T.Object3D();
 return t=>{
  seeds.forEach(([x,z,p],i)=>{
   const a=p+t*.76;
   if(index===0){
    obj.position.set(x+.527*sin(a),3.89-(t*.678+p)%3.855,z+.242*cos(a));
    obj.rotation.set(a*2,p,a);obj.scale.set(.047,.099,.016);
   }else if(index===1){
    obj.position.set(x+.131*sin(a),.037,tide(x)-.178-(z+8.5)*.446);
    obj.scale.set(.283+.217*sin(t*2.17+p),.026,.045);
   }else{
    obj.position.set(x+.411*cos(a),.846+.437*sin(a*2),z+.66*sin(a));
    const r=.044+.035*sin(2.89*a);obj.scale.set(r,r*1.61,r);
   }
   obj.updateMatrix();swarm.setMatrixAt(i,obj.matrix);
  });
  swarm.instanceMatrix.needsUpdate=true;
 };
}

const stops=[
 [['bunny',1.49,1.8],['squirrel',-5.31,-4.63],[-2.06,3.27],[-3.45,-1.07],[3.61,-3.4],[6.52,3.29]],
 [['duck',-1.49,1.8],['otter',5.29,-4.72],[2.03,3.29],[-5.47,-1.53],[-.56,-4.86],[6.11,1.348]],
 [['frog',-1.49,1.8],['bat',5.01,-4.12],[2.08,3.32],[-5.34,2.14],[-3.83,-4.35],[2.27,-1.33]]
];

export function makeTrail(index){
 const root=new T.Group(),spawn={x:0,z:5};
 let seed=4316+index;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 const places=stops[index];
 const locations=[...places.map(p=>p.slice(-2)),[spawn.x,spawn.z]];
 terrain(root,index,rnd);
 const layers=scenery(root,index,rnd,locations);
 const shimmer=motes(root,index,rnd);
 const visitors=places.slice(0,2).map(args=>critter(...args));
 const animals=visitors.map(v=>v.root);
 root.add(...animals);
 const snack=bake(berry(),false);
 const fruit=places.slice(2).map(([x,z])=>{
  const g=put(root,new T.Group(),x,0,z);
  put(g,snack.clone(),0,.18,0,1.57);
  return g;
 });
 const halo=new T.RingGeometry(.796,.844,30);
 const highlight=new T.MeshBasicMaterial({color:0xffeca0,side:T.DoubleSide});
 const disc=new T.CircleGeometry(1,18);
 const shade=new T.MeshBasicMaterial({color:0x211137,transparent:true,opacity:.29,depthWrite:false});
 [...animals,...fruit].forEach((g,i)=>{
  const blob=put(g,new T.Mesh(disc,shade),0,g.name==='frog'?.054:.018,0,i<2?.41:.32);
  blob.rotation.x=-PI/2;blob.scale.y*=.81;
  if(i<2)put(g,new T.Mesh(halo,highlight),0,.023,0,1.05).rotation.x=-PI/2;
 });
 function tick(t,dt,cam){
  if(cam)for(const {wall,axis,side} of layers)wall.visible=cam.position[axis]*side<8.31;
  visitors.forEach(v=>{if(v.root.visible)v.animate(t)});
  fruit.forEach((g,i)=>{
   if(!g.visible)return;
   const snack=g.children[0];snack.rotation.y=t*1.46+i;
   snack.position.y=.223+.093*sin(t*3.617+i*1.473);
  });
  shimmer(t);
 }
 tick(0,0);
 return {root,tick,animals,fruit,spawn,wet:water[index]};
}
