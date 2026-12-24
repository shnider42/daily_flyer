import * as T from 'three';

// Band colours are authored on the mesh. Each group shares vertices across
// painted facets, except where a stripe or a silhouette calls for a hard edge.
const {sin,cos,PI,abs,max,min,pow,exp}=Math;
const sides=[-1,1],tau=PI*2,clamp=x=>max(0,min(1,x));
const white=0xfffce6,gold=0xffd137,ink=0x191433,pearl=0xd9ffff;
const palettes=[
 {light:0xffbb29,coat:0xff6a10,shadow:0xc82b0a,edge:0x462239,tip:0x241b30,cream:white,low:0xffc772,iris:0x098467,shine:0x74ee88},
 {light:0x59fcff,coat:0x04bde9,shadow:0x0960c6,edge:0x2948ba,tip:0x21287b,cream:pearl,low:0x8ae1ff,iris:0x4631ad,shine:0xff61c9},
 {light:0xf7acff,coat:0xae59f3,shadow:0x632799,edge:0x41345d,tip:0x281947,cream:0xfff1d4,low:0xffb59f,iris:0xec3d30,shine:0xffae50},
 {light:0xc6fa56,coat:0x72c537,shadow:0x199050,edge:0x116861,tip:0x143957,cream:0xffffc5,low:0xe5dc85,iris:0xb24315,shine:0xffbd16},
 {light:0xffb4d5,coat:0xf34a83,shadow:0xba215c,edge:0x7d235b,tip:0x51194b,cream:0xfff3dd,low:0xffc6a8,iris:0x2f51b5,shine:0x51eaff},
 {light:0x96ffcf,coat:0x17d8a5,shadow:0x088d83,edge:0x154074,tip:0x142454,cream:0xe8ffef,low:0x91e3cb,iris:0x732e92,shine:0xff87cc},
 {light:0xffca37,coat:0xf73540,shadow:0x952264,edge:0x882059,tip:0x4d2351,cream:0xffefbb,low:0xffb22c,iris:0x1176a3,shine:0x5cf9ef},
 {light:0xffffff,coat:0xe9e3ff,shadow:0x9ea1de,edge:0x6146a5,tip:0x352879,cream:0xfffce6,low:0xb6d8ff,iris:0x14767c,shine:0x41f6ad}
];
const colors=new Map();
function rgb(hex){
 if(!colors.has(hex))colors.set(hex,new T.Color(hex));
 return colors.get(hex);
}
const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const decal=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
function pivot(parent,x=0,y=0,z=0){
 const n=new T.Group();n.position.set(x,y,z);parent.add(n);return n;
}
class Skin{
 constructor(){this.positions=[];this.colors=[];this.indices=[];}
 vertex(x,y,z,hex){
  const c=rgb(hex);this.positions.push(x,y,z);this.colors.push(c.r,c.g,c.b);
 }
 // Horizontal polygonal cross sections, bottom to top. Offset the centres
 // to give ears, forelocks, and fur a swept shape without extra primitives.
 loft(rings,n=9,mod=null,phase=0){
  const base=this.positions.length/3;
  rings.forEach(([x,y,z,rx,rz,color],i)=>{
   for(let j=0;j<n;j++){
    const u=tau*(j+phase)/n,v=[x+max(.0004,rx)*sin(u),y,z+max(.0004,rz)*cos(u),color];
    if(mod)mod(v,i,j,u);this.vertex(...v);
    if(i){
     let a=base+(i-1)*n+j,b=base+(i-1)*n+(j+1)%n;
     this.indices.push(a,b,b+n,a,b+n,a+n);
    }
   }
  });
  return this;
 }
 gem(x,y,z,rx,ry,rz,mid,low=mid,hi=mid,n=8){
  return this.loft([[x,y-ry,z,0,0,low],[x,y-.51*ry,z,rx*.82,rz*.84,low],[x,y+.16*ry,z,rx,rz,mid],[x,y+.75*ry,z,rx*.66,rz*.64,hi],[x,y+ry,z,0,0,hi]],n);
 }
 // A triangular tuft with a raised middle fold.
 tuft(a,b,c,d,lit,shade,edge=lit){
  const i=this.positions.length/3;
  for(const [v,col] of [[a,lit],[b,shade],[c,edge],[d,lit]])this.vertex(...v,col);
  this.indices.push(i,i+1,i+3,i+1,i+2,i+3,i+2,i,i+3,i+2,i+1,i);return this;
 }
 flat(pts,c){
  const i=this.positions.length/3;
  for(const p of pts)this.vertex(...p,c);
  for(let k=1;k<pts.length-1;k++)this.indices.push(i,i+k,i+k+1);
  return this;
 }
 place(parent,mat=paint){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  geo.setIndex(this.indices);geo.computeVertexNormals();
  const m=new T.Mesh(geo,mat);parent.add(m);return m;
 }
}

export function makeEgg(index=0){
 const p=palettes[index%palettes.length],root=new T.Group(),b=new Skin();
 const rows=[[0,0,p.tip],[.069,.264,p.edge],[.225,.422,p.shadow],[.34,.46,p.coat],[.346,.461,p.cream],[.43,.48,p.cream],[.59,.475,p.cream],[.823,.424,white],[1.04,.316,white],[1.188,.174,p.cream],[1.24,0,p.cream]];
 b.loft(rows.map(([y,r,c])=>[0,y,0,r,r,c]),16,(v,i,j)=>{
  if(i===3||i===4||i===5)v[1]+=j%2?-.085:.038;
  if(i>=9)v[1]-=.026;
  if(i===5||i===6)v[3]=j%4===2?p.low:p.cream;
 });
 for(let i=0;i<8;i++){
  const a=i*PI/4;
  const at=(du,y,r)=>[sin(a+du)*r,y,cos(a+du)*r];
  b.tuft(at(-.215,.671,.473),at(0,.465,.489),at(.215,.671,.473),at(0,.656,.496),p.coat,p.shadow,p.light);
  b.tuft(at(-.215,.671,.473),at(0,.96,.374),at(.215,.671,.473),at(0,.656,.496),p.coat,p.light);
  if(!(i%2))b.flat([at(-.075,.68,.502),at(0,.77,.464),at(.075,.68,.502),at(0,.601,.5)],white);
 }
 b.loft([[0,1.138,0,.23,.23,p.coat],[0,1.206,0,.166,.166,p.light],[0,1.252,0,0,0,p.cream]],16);
 b.place(root);return root;
}

// The eye decals sit on two shallow planes of the head, with separate
// blink frames. A few pixels of highlight remain readable at race distance.
function face(head,p,water){
 const open=pivot(head,0,.033,.227),closed=pivot(head,0,.033,.227);
 const eyes=new Skin(),lids=new Skin(),mark=new Skin(),mouth=new Skin();
 for(const k of sides){
  const poly=(part,c,depth,points)=>part.flat(points.map(([x,y])=>[k*(.175+x*.102),y*(water?.115:.098),.029-.038*x-.004*y+depth]),c);
  const e=(col,d,pts)=>poly(eyes,col,d,pts);
  const disc=(c,x,y,w,h,d)=>e(c,d,Array.from({length:12},(_,i)=>[x+w*sin(tau*i/12),y+cos(tau*i/12)*h]));
  if(water){
   e(ink,0,[[-.88,-.43],[-.88,.28],[-.62,.83],[-.11,1.1],[.44,1.04],[1.18,.71],[.94,.51],[.94,-.29],[.56,-.83],[-.08,-1.01],[-.53,-.85]]);
   e(0xfff9ed,.003,[[-.73,-.46],[-.75,.24],[-.42,.73],[.11,.86],[.52,.64],[.74,.24],[.69,-.4],[.34,-.79],[-.27,-.86]]);
   disc(p.iris,-.1,.025,.618,.817,.005);disc(p.shine,-.125,-.45,.51,.29,.007);
   disc(ink,-.128,.17,.429,.647,.009);disc(0xffffff,.118,.475,.207,.193,.011);disc(0xffffff,-.44,-.362,.09,.095,.012);
  }else{
   e(ink,0,[[-1.12,.73],[-.2,1.11],[.45,1.21],[1.3,1.13],[.869,.716],[.815,-.13],[.51,-.67],[-.06,-.91],[-.729,-.81],[-.994,-.391]]);
   e(0xfff8de,.002,[[-.975,.411],[.123,.90],[.677,.914],[.665,-.18],[.331,-.615],[-.189,-.791],[-.73,-.683],[-.884,-.309]]);
   e(p.iris,.005,[[-.861,.446],[-.36,.673],[.246,.914],[.49,.669],[.478,-.13],[.221,-.595],[-.146,-.73],[-.572,-.65],[-.852,-.215]]);
   disc(p.shine,-.172,-.43,.485,.248,.006);disc(ink,-.208,.145,.409,.571,.008);
   disc(0xffffff,.018,.437,.182,.202,.01);disc(0xffffe8,-.47,-.315,.087,.097,.011);
  }
  poly(lids,ink,.005,[[-.88,-.19],[-.486,.269],[.021,.5],[.021,.245],[-.43,.102]]);
  poly(lids,ink,.005,[[.016,.5],[.517,.269],[.977,-.192],[.44,.109],[.016,.245]]);
  const stripe=water?p.edge:p.shadow;
  mark.flat([[k*.236,-.084,.234],[k*.337,-.047,.149],[k*.261,-.127,.226]],stripe);
  mark.flat([[k*.266,-.141,.218],[k*.345,-.091,.148],[k*.29,-.163,.178]],stripe);
  mark.flat([[0,-.115,.424],[k*.035,-.138,.415],[k*.035,-.150,.415],[0,-.128,.424]],ink);
  mark.flat([[k*.035,-.138,.415],[k*.071,-.136,.402],[k*.071,-.149,.402],[k*.035,-.15,.415]],ink);
  mark.flat([[k*.071,-.136,.402],[k*.108,-.117,.385],[k*.10,-.131,.385],[k*.071,-.149,.402]],ink);
 }
 eyes.place(open,decal);lids.place(closed,decal);mark.place(head,decal);
 mouth.flat([[-.063,-.147,.405],[0,-.13,.432],[.063,-.147,.405],[.033,-.202,.382],[-.036,-.202,.382]],ink);
 mouth.flat([[-.042,-.171,.419],[0,-.157,.426],[.042,-.171,.419],[.026,-.2,.394],[-.027,-.2,.394]],0xff6475);
 const grin=mouth.place(head,decal);
 return {open,closed,grin};
}
// The same inherited markings can be seen head-on and when following the
// pet. Interpolate the actual skull facets to wrap each patch around the ears.
function markings(b,p,pattern){
 if(!pattern||pattern==='plain')return;
 const dark=p.edge,fill=p===palettes[7]?0xffae39:p.cream;
 function patch(x,y,rx,ry,points,col){
  const at=(u,v)=>{
   if(x===0)return [u*rx,y+v*ry,.342-.03*abs(u)-max(0,v)*.032];
   const ix=x+u*rx,iy=y+v*ry,j=Math.floor(ix),i=Math.floor(iy);
   const xyz=(a,d,k)=>b.positions[(12*(i+d)+j+a)*3+k];
   const right=ix-j,up=iy-i;
   // The loft splits each quad along the upper-left / lower-right diagonal.
   const q=[];
   for(let k=0;k<3;k++){
    const mid=xyz(1,0,k)*right+xyz(0,1,k)*up;
    const t=right+up<=1?mid+xyz(0,0,k)*(1-right-up):
     xyz(1,1,k)*(right+up-1)+xyz(1,0,k)*(1-up)+xyz(0,1,k)*(1-right);
    q.push(t*(k===1?1:1.035));
   }
   return q;
  };
  // Subdivide longer triangles to follow the folds in the low-poly head.
  const base=b.positions.length/3,steps=x!==0&&ry>.72?3:1;
  b.vertex(...at(0,0),col);
  points.forEach(([u,v],i)=>{
   const [du,dv]=points[(i+1)%points.length];
   const a=base+1+i*steps,d=base+1+(i+1)%points.length*steps;
   b.vertex(...at(u,v),col);
   if(steps===1)b.indices.push(base,a,d);
   else{
    b.vertex(...at(u/2,v/2),col);
    b.vertex(...at((u+du)/2,(v+dv)/2),col);
    b.indices.push(base,a+1,d+1,a+1,a,a+2,a+1,a+2,d+1,d+1,a+2,d);
   }
  });
 }
 const round=Array.from({length:10},(_,i)=>[sin(i*tau/10),cos(i*tau/10)]);
 const star=round.map(([u,v],i)=>i%2?[u*.46,v*.46]:[u,v]);
 const blaze=[[0,1],[-1,.04],[0,-1],[1,.04]];
 const stripe=[[0,1],[-.77,.25],[-1,-1],[.56,-.32],[1,.61]];
 for(const side of sides){
  const x=6+1.72*side;
  if(pattern==='spots'){
   patch(x,3.62,.46,.64,round,fill);
   patch(x+side*.84,4.08,.25,.38,round,dark);
   patch(x-side*.87,3.22,.27,.37,round,dark);
  }else if(pattern==='stripes'){
   for(let j=0;j<3;j++)patch(6+side*(.62+j*1.01),3.97,side*.38,1.36-j*.18,stripe,dark);
  }else if(pattern==='stars')patch(x,3.75,.65,.95,star,fill);
  else if(pattern==='blaze')patch(x,3.75,.63,1.17,blaze,fill);
 }
 const shape={spots:round,stripes:stripe,blaze,stars:star}[pattern];
 if(shape)patch(0,.144,.066,.079,shape,pattern==='stripes'?dark:fill);
}
function skull(head,p,water,look){
 const b=new Skin();
 b.loft([[0,-.248,.032,0,0,p.low],[0,-.19,.016,.246,.205,p.cream],[0,-.107,0,.368,.301,p.cream],[0,-.072,0,.388,.318,p.coat],[0,.071,-.015,.38,.329,p.coat],[0,.174,-.024,.335,.298,p.coat],[0,.261,-.045,.216,.207,p.light],[0,.301,-.044,0,0,p.light]],12,
 (v,i,j)=>{
  if(i===1||i===2)if(j>=3&&j<=9)v[3]=i===2?p.coat:p.shadow;
  if(i===3&&j===0)v[1]=-.017;
  // Planar brow and shallow cheek facets.
  if(i>=3&&i<=5) {
   if(j===0)v[2]=i===5?.308:.316;
   if(j===1||j===11){v[0]=Math.sign(v[0])*.267;v[2]=(i===5?.308:.316)-.10}
   if(j===2||j===10){v[0]=Math.sign(v[0])*(i===5?.30:.346);v[2]=i===5?.082:.123}
  }
 });
 markings(b,p,look.pattern);
 b.loft([[0,-.226,.20,0,0,p.low],[0,-.181,.22,.145,.158,p.cream],[0,-.097,.235,.218,.183,p.cream],[0,-.044,.226,.141,.153,p.cream],[0,.006,.18,0,0,p.cream]],10);
 b.loft([[0,-.125,.416,0,0,ink],[0,-.087,.406,.057,.036,ink],[0,-.061,.399,.053,.031,0x49324b],[0,-.052,.394,0,0,ink]],7);
 b.gem(-.018,-.073,.435,.012,.005,.004,white);
 for(const s of sides){
  if(!water){
   b.tuft([s*.247,.019,.087],[s*.232,-.17,.069],[s*.506,.009,-.124],[s*.377,-.062,.069],p.coat,p.shadow,p.light);
   b.tuft([s*.271,-.072,.141],[s*.173,-.206,.052],[s*.451,-.154,-.102],[s*.299,-.161,.109],p.cream,p.low,p.cream);
  }else{
   for(let j=0;j<3;j++){
    const h=.038-.084*j;
    b.tuft([s*.304,h+.056,.107],[s*.29,h-.077,.07],[s*(.57-.041*j),h+.125-.07*j,-.11],[s*.375,h+.01,.079],
     j===1?p.light:p.coat,j===1?p.shadow:p.edge,j===1?p.cream:p.light);
   }
  }
 }
 if(water){
  if(!look.pattern||look.pattern==='plain'){
   b.loft([[0,.065,.325,0,0,p.edge],[0,.154,.307,.065,.033,p.light],[0,.206,.27,.041,.033,pearl],[0,.295,.169,0,0,white]],6);
   b.tuft([-.038,.164,.338],[0,.091,.334],[.038,.164,.338],[0,.228,.29],white,p.cream,pearl);
  }
  b.loft([[0,.224,.043,.12,.104,p.shadow],[0,.328,-.069,.083,.141,p.light],[0,.348,-.28,0,0,p.cream]],6);
 }else{
  for(const k of sides){
   b.tuft([k*.015,.084,.318],[k*.127,.16,.268],[k*.201,.236,.163],[k*.082,.182,.304],p.light,p.coat,p.light);
  }
  b.loft([[.005,.147,.282,0,0,p.shadow],[-.027,.243,.157,.104,.115,p.light],[.015,.339,.032,.105,.15,p.coat],[.061,.393,-.108,.052,.124,p.light],[.083,.425,-.327,0,0,p.light]],6);
  b.tuft([-.01,.253,.037],[-.176,.195,.073],[-.21,.362,-.179],[-.099,.325,-.044],p.light,p.coat,p.light);
 }
 headwear(b,look.prize);
 if(look.focus==='swim'&&look.tier)fins(b,look.tier);
 b.place(head);
 return face(head,p,water);
}
function makeEar(head,s,p,water,part){
 const ear=pivot(head,s*(water?.196:.223),.177,-.062),b=new Skin();
 if(part==='bunny'){
  b.loft([[0,-.072,0,.053,.05,p.shadow],[0,.111,0,.108,.084,p.coat],[0,.221,0,.14,.093,p.cream],[0,.54,0,.155,.082,white],[s*.023,.676,.041,.13,.066,p.cream],[s*.055,.753,.089,.074,.047,p.cream],[s*.06,.779,.132,0,0,white]],9);
  b.loft([[0,.12,.091,0,0,0xfc6592],[0,.24,.095,.081,.015,0xf36f8e],[0,.52,.089,.091,.02,0xff96ab],[s*.031,.66,.114,.058,.017,0xffbec5],[s*.043,.704,.121,0,0,0xff96ab]],7);
 }else if(part==='bat'){
  const deep=0x282053,purple=0x5533a6;
  b.loft([[0,-.08,0,.096,.064,deep],[s*.05,.087,-.023,.231,.107,deep],[s*.051,.245,-.024,.226,.067,purple],[s*.145,.439,-.079,.123,.053,deep],[s*.281,.568,-.13,0,0,purple]],8);
  b.tuft([-s*.142,.163,.061],[s*.041,.034,.095],[s*.253,.467,-.081],[s*.047,.26,.079],0xe356a3,0x9b3c93,0xffaecb);
  for(let j=0;j<2;j++)b.tuft([s*.04,.04+j*.126,.01],[s*.182,.18+j*.126,.02],[s*(.38-j*.021),.005+j*.159,-.041],[s*.226,.09+j*.132,.038],purple,deep,0x986ee8);
 }else if(water){
  b.loft([[0,-.07,0,.044,.04,p.edge],[0,.071,0,.102,.085,p.shadow],[0,.333,-.028,.124,.08,p.coat],[0,.39,-.052,.113,.066,p.cream],[0,.416,-.065,.11,.062,p.edge],[0,.552,-.116,.067,.046,p.tip],[0,.648,-.172,0,0,p.edge]],7);
  b.flat([[-.067,.142,.09],[0,.029,.099],[.067,.142,.09],[.068,.296,.071],[0,.416,.017],[-.068,.296,.071]],p.tip);
  b.flat([[-.046,.17,.092],[0,.089,.097],[.046,.17,.092],[.044,.276,.085],[0,.347,.058],[-.044,.276,.085]],p.light);
 }else{
  b.loft([[0,-.079,0,.114,.062,p.shadow],[0,.061,-.025,.179,.108,p.coat],[0,.282,-.062,.087,.052,p.light],[0,.292,-.064,.082,.055,p.edge],[0,.452,-.09,0,0,p.tip]],6);
  b.flat([[-.123,.078,.072],[0,-.043,.12],[.123,.078,.072],[0,.261,.008]],p.tip);
  b.flat([[-.081,.107,.078],[0,.012,.11],[.081,.107,.078],[0,.220,.031]],0xe95c48);
  b.tuft([s*.107,.042,.083],[-s*.063,.067,.108],[s*.02,.167,.078],[0,.077,.127],p.cream,p.low,white);
 }
 b.place(ear);return ear;
}
function trunk(body,p,water,alignment){
 const b=new Skin();
 if(water){
  b.loft([[0,.123,0,0,0,p.shadow],[0,.229,-.031,.249,.246,p.edge],[0,.372,-.029,.321,.271,p.coat],[0,.566,-.002,.244,.226,p.coat],[0,.748,.034,.144,.139,p.light],[0,.787,.042,0,0,p.light]],10,(v,i,j)=>{
   if(j<2||j===9)v[3]=p.cream;
  });
  b.loft([[0,.492,.008,.129,.175,p.edge],[0,.588,.013,.277,.243,p.tip],[0,.66,.024,.274,.234,p.edge],[0,.68,.022,.186,.173,p.light]],10);
  b.gem(0,.554,.252,.073,.091,.039,gold,0xf68122,white,6);
 }else{
  b.loft([[0,.204,-.126,0,0,p.low],[0,.294,-.113,.194,.294,p.shadow],[0,.443,-.104,.247,.423,p.coat],[0,.576,-.103,.228,.388,p.coat],[0,.677,-.061,.176,.293,p.light],[0,.714,.011,0,0,p.light]],10);
  b.loft([[0,.293,.304,0,0,p.low],[0,.455,.195,.172,.166,p.cream],[0,.55,.157,.246,.188,p.cream],[0,.659,.13,.315,.236,white],[0,.735,.143,.182,.143,p.cream]],10);
  for(let s of sides){
   b.tuft([s*.226,.626,.302],[s*.084,.38,.257],[s*.329,.438,.118],[s*.221,.513,.269],white,p.low,p.cream);
   b.tuft([s*.172,.683,.157],[s*.191,.492,.124],[s*.356,.62,-.064],[s*.29,.576,.081],white,p.low,p.cream);
  }
 }
 charm(b,alignment,water);
 b.place(body);
}
function webbedFeet(b,s,water,part){
 const frog=part==='frog',color=frog?0x79dc23:0xffb00d,shade=frog?0x138247:0xe84a0d,tip=frog?0xeaff4d:0xffeb4d;
 const length=water?.409:.302;
 b.loft([[0,-.414,.041,.11,.122,shade],[0,-.36,.05,.113,.129,color],[0,-.30,0,.084,.101,color],[0,-.29,0,0,0,tip]],8);
 for(let j=-1;j<=1;j++){
  const x=s*(j*.115+.023),z=length-(j===0?0:.063),w=frog?.045:.069;
  b.tuft([x-w,-.407,z],[x+w,-.407,z],[0,-.351,.018],[x,-.351,z*.76],color,shade,tip);
  if(frog)b.gem(x,-.366,z,w*1.31,.048,.068,tip,color,tip,6);
  else b.gem(x,-.38,z,w,.036,.049,color,shade,tip,6);
  if(j> -1)b.tuft([x,-.393,z],[x-s*.115,-.393,z+(j===1?.063:-.063)],[0,-.328,.057],[x-s*.058,-.371,.19],color,shade,color);
 }
}
function limb(body,s,p,water,front,look){
 const b=new Skin();
 const arm=water&&front;
 const bone=pivot(body,s*(water?(front?.214:.226):(front?.16:.197)),arm?.542:.421,water?(front?.035:-.071):(front?.205:-.336));
 if(arm){
  b.loft([[0,-.302,.131,0,0,p.cream],[0,-.269,.107,.075,.07,p.cream],[0,-.221,.076,.085,.082,p.light],[0,-.163,.046,.083,.081,p.edge],[0,-.065,0,.092,.108,p.shadow],[0,.053,0,.078,.085,p.coat],[0,.091,0,0,0,p.coat]],8);
  b.tuft([s*.038,-.013,.014],[s*.04,-.22,.046],[s*.196,-.18,-.111],[s*.119,-.126,.03],p.light,p.shadow,p.cream);
 }else{
  const r=front?.101:water?.155:.139;
  b.loft([[0,-.36,0,.051,.054,p.tip],[0,-.271,.007,.072,.09,p.edge],[0,-.244,0,.075,.077,p.edge],[0,-.222,0,.081,.092,p.coat],[0,-.126,.023,r,r*1.13,p.coat],[0,.027,-.006,r*1.08,r*1.2,p.coat],[0,.121,-.022,r*.86,r*.96,p.light],[0,.183,-.003,0,0,p.coat]],8);
  if(look.parts?.feet)webbedFeet(b,s,water,look.parts.feet);
  else{
   const rz=water?.245:front?.141:.138,ez=water?.139:.07;
   b.loft([[0,-.417,ez,.088,rz*.79,p.tip],[0,-.396,ez,.115,rz,p.tip],[0,-.365,ez,.121,rz,p.cream],[0,-.289,.031,.09,rz*.72,water?p.coat:p.edge],[0,-.27,.01,0,0,p.edge]],8);
   for(const dx of [-1,0,1])b.gem(dx*.059,-.36,ez+rz*.78-.016*abs(dx),.049,.05,.06,p.cream,p.low,p.cream,6);
  }
  if(look.focus==='run'&&look.tier&&!front){
   // A gold cuff and swept winglets follow each ankle through its stride.
   b.loft([[0,-.267,0,.089,.104,0xdc5909],[0,-.226,0,.102,.111,gold],[0,-.21,0,.1,.107,white]],8);
   for(let j=0;j<look.tier;j++){
    const y=-.25+j*.082;
    b.tuft([s*.061,y-.049,-.012],[s*.061,y+.103,.083],[s*(.27+j*.06),y+.124+j*.087,-.261],[s*.175,y+.049,-.048],0xffec50,0xf0850c,white);
   }
  }
 }
 b.place(bone);return bone;
}
// Sweep elliptical sections along a curled path, keeping the dorsal stripe
// attached to the outside of the curl as the cross section rotates.
function curl(b){
 const path=[[0,-.023,.068],[.036,-.292,.132],[.146,-.526,.169],[.371,-.666,.212],[.626,-.66,.232],[.845,-.582,.239],[.958,-.391,.207],[.902,-.184,.158],[.741,-.104,.11],[.614,-.186,.066],[.608,-.313,.001]];
 const base=b.positions.length/3;
 path.forEach(([y,z,r],i)=>{
  const prev=path[max(0,i-1)],next=path[min(i+1,path.length-1)];
  const a=Math.atan2(next[1]-prev[1],next[0]-prev[0]);
  for(let j=0;j<10;j++){
   const u=tau*j/10,d=r*cos(u),c=j===5?0xffedb0:j===4||j===6?0xf9902b:j===0?0x792624:0xc74816;
   b.vertex(sin(u)*r*1.13,y-d*sin(a),z+d*cos(a),i>8?0xffd48a:c);
   if(i){
    const v=base+10*(i-1)+j,w=base+10*(i-1)+(j+1)%10;
    b.indices.push(v,w,w+10,v,w+10,v+10);
   }
  }
 });
}
function makeTail(body,p,water,part){
 const b=new Skin(),tail=pivot(body,0,.364,water?-.207:-.374);
 if(part==='squirrel')curl(b);
 else if(part==='otter'){
  b.loft([[0,-.068,-.067,.029,.062,0x5a2925],[0,.014,-.139,.137,.191,0x783723],[0,.133,-.28,.191,.223,0xc27539],[0,.25,-.452,.159,.186,0x9e4930],[0,.319,-.622,.125,.15,0x713331],[0,.357,-.777,.081,.108,0xf5bd73],[0,.408,-.936,0,0,0xffedb0]],9);
 }else if(water){
  b.loft([[0,-.124,-.087,0,0,p.edge],[0,-.026,-.081,.085,.146,p.tip],[0,.078,-.162,.098,.165,p.edge],[0,.271,-.266,.074,.07,p.coat],[0,.354,-.393,.069,.11,p.light],[0,.317,-.49,0,0,p.cream]],7);
  for(const k of sides)b.loft([[0,.263,-.368,0,0,p.edge],[k*.077,.379,-.41,.112,.064,p.shadow],[k*.143,.481,-.474,.12,.058,p.coat],[k*.209,.574,-.506,.091,.049,p.light],[k*.203,.649,-.573,0,0,p.cream]],6);
 }else{
  b.loft([[0,-.081,-.173,0,0,p.shadow],[0,.029,-.218,.121,.24,p.shadow],[0,.172,-.371,.196,.254,p.coat],[0,.318,-.44,.234,.274,p.coat],[0,.492,-.468,.209,.236,p.light],[0,.499,-.47,.21,.234,p.low],[0,.619,-.475,.169,.165,p.cream],[0,.759,-.419,.098,.101,white],[0,.91,-.262,0,0,p.cream]],9,
   (v,i,j)=>{if(i===4||i===5)v[1]+=j%2?.069:-.061});
 }
 b.place(tail);return tail;
}
// Accessories go into the animated body or head mesh. No textures, material
// switches or extra draw calls are needed as equipment changes.
function charm(b,alignment,water){
 if(!alignment||alignment==='Balanced')return;
 const z=water?.278:.365,y=water?.553:.494;
 b.gem(0,y,z,.115,.115,.044,0x3f2959,ink,0x8559a8,10);
 if(alignment==='Gentle'){
  for(const s of sides)b.gem(.036*s,y+.025,z+.044,.049,.049,.022,0xff4b81,0xe4124f,0xffb5bb);
  b.tuft([-.082,y+.026,z+.048],[0,y-.079,z+.047],[.082,y+.026,z+.048],[0,y,z+.073],0xff5884,0xd91e5d);
 }else{
  b.flat([[-.016,y+.092,z+.047],[-.068,y-.014,z+.047],[-.013,y-.014,z+.047],[.052,y+.092,z+.047]],gold);
  b.flat([[.071,y+.022,z+.048],[-.034,y-.097,z+.048],[-.006,y+.022,z+.048]],0xffef61);
 }
}
function headwear(b,prize){
 if(prize==='crown'){
  b.loft([[0,.286,.031,.11,.103,0xde5c0a],[0,.35,.025,.168,.145,gold],[0,.388,.025,.177,.154,0xffef69],[0,.413,.025,.17,.155,0xffb01b],[0,.417,.025,0,0,0xa32635]],12);
  const at=(i,r,y)=>[sin(i*PI/3)*r,y,cos(i*PI/3)*r+.025];
  for(let i=0;i<6;i++){
   b.tuft(at(i-.63,.158,.39),at(i+.63,.158,.39),at(i,.217,.56),at(i,.184,.43),gold,0xff931a,0xfffa90);
   b.gem(...at(i,.217,.564),.026,.026,.026,gold,0xff9622,white,6);
   b.gem(...at(i,.177,.391),.037,.047,.027,0xfe3343,0xb31646,0xff8585,6);
  }
 }else if(prize==='ribbon'){
  for(const s of sides){
   b.loft([[-.287+s*.089,.231,.097,.04,.03,0xa6094c],[-.287+s*.097,.263,.112,.074,.053,0xda1758],[-.287+s*.089,.338,.103,.086,.048,0xff436e],[-.287+s*.126,.39,.082,.039,.03,0xff93aa],[-.287+s*.136,.4,.086,0,0,0xffcbce]],7);
   b.tuft([-.287,.335,.146],[-.287+s*.105,.135,.151],[-.287+s*.198,.16,.133],[-.287+s*.101,.214,.174],0xff3263,0xc01752,0xff83a2);
  }
  b.gem(-.287,.301,.17,.055,.063,.045,gold,0xf87916,white);
 }else if(prize==='goggles'){
  b.loft([[0,.179,-.042,.351,.322,ink],[0,.239,-.042,.343,.307,0x433895],[0,.242,-.042,.284,.27,ink]],12);
  b.gem(0,.235,.245,.104,.039,.073,ink,0x4e46a1,gold);
  for(const s of sides){
   const x=s*.154;
   b.gem(x,.25,.204,.159,.116,.085,ink,0x16164a,0x6d48d6,10);
   b.gem(x,.25,.235,.141,.098,.077,gold,0xf37b1c,0xffec84,10);
   b.gem(x,.25,.259,.119,.08,.068,0x1588ed,0x063694,0x37f3fe,10);
   b.flat([[x-.043,.256,.328],[x+.012,.305,.318],[x+.043,.305,.316],[x-.011,.256,.329]],pearl);
  }
 }
}
function fins(b,tier){
 for(const s of sides){
  for(let j=0;j<=tier;j++){
   const y=.069-.095*j;
   const tip=s*(.58+.035*tier-.037*j);
   b.tuft([s*.289,y+.048,.039],[s*.298,y-.122,.028],[tip,y+.126-.036*j,-.213],[s*.424,y-.044,.085],0x21f2ee,0x0475c4,pearl);
   b.gem(tip,y+.126-.036*j,-.213,.026,.026,.026,white,0x7afff2,pearl,6);
  }
 }
}
function blossom(b,tier,crown){
 const x=crown?.242:.106,y=crown?.423:.325,z=-.125;
 b.loft([[0,.035,0,.026,.024,0x18a159],[x*.6,y*.63,z*.65,.021,.023,0x6ed924],[x,y,z,.019,.021,0xbee526]],5);
 const n=tier===1?4:6,r=tier===1?.066:.099;
 for(let i=0;i<n;i++)b.gem(x+r*sin(i*tau/n),y+r*cos(i*tau/n),z,r*.71,r*.74,r*.47,0xff6091,0xe81a69,0xffbdcd,7);
 b.gem(x,y,z,r*.79,r*.79,r*.83,gold,0xf87315,0xfff8c1,8);
}
export function makePet(index=0,look={}){
 const water=!!(look.species??(index%2)),p=palettes[look.color]||palettes[index%4],root=new T.Group(),body=pivot(root);
 const head=pivot(body,0,water?.866:.85,water?.075:.246);
 trunk(body,p,water,look.alignment);
 const eyes=skull(head,p,water,look),ears=sides.map(k=>makeEar(head,k,p,water,look.parts?.ears));
 const front=sides.map(k=>limb(body,k,p,water,true,look)),back=sides.map(k=>limb(body,k,p,water,false,look));
 const tail=makeTail(body,p,water,look.parts?.tail);
 const flowering=look.focus==='bond'&&look.tier>0;
 const crest=pivot(head,0,.264,-.171),leaves=new Skin();
 for(const s of sides)leaves.loft([[0,0,0,0,0,0x248b42],[s*.049,.063,-.043,.052,.033,0x61bc26],[s*.078,.117,-.101,.046,.04,0xabdf1f],[s*.088,.201,-.172,0,0,0xe8fc33]],5);
 if(flowering)blossom(leaves,look.tier,look.prize==='crown');
 leaves.place(crest);
 const state={run:0,jump:0,swim:0,pet:0,eat:0,happy:0,sad:0,sleep:0,ride:0},keys=Object.keys(state),phase=2.3*index;
 let time=phase;
 function update(t,dt,pose='idle',speed=0,growth=0){
  const w=t+phase,g=clamp(growth);
  for(let key of keys)state[key]+=((pose===key?1:0)-state[key])*(1-exp(-dt*(key==='sleep'?6:14)));
  const {jump,swim,pet,eat,happy,sad,sleep,ride}=state,run=state.run*(.35+.65*clamp(speed));
  time+=dt*(7+8*run+3*swim);
  const stride=sin(time),breath=sin(w*3.48),bounce=max(0,cos(w*9))*happy;
  const lift=water?max(0,stride)*.156*run:.044*abs(stride)*run;
  body.position.y=.005-(water?.091:.116)*sleep+lift+.194*bounce+.018*swim*breath;
  body.rotation.set((water?.28:.045)*run+(water?.68:.12)*swim-.095*jump,ride*.334,.034*stride*run+.093*ride*breath);
  body.scale.set(1+.116*sleep,1+.019*breath-.27*sleep-.034*eat-.042*sad,1+.09*sleep);
  head.position.y=(water?.844:.855)+.014*breath-.094*eat-.15*sleep-.05*sad+.017*pet*stride;
  head.rotation.set(-.134+.037*cos(w*2.82)-.52*swim+.319*sleep+.344*eat+.193*sad-.108*jump-.14*pet+.037*eat*cos(t*16),
   (1-run)*sin(w*1.96)*.138+.162*pet*sin(w*5)-.241*ride,.061*breath+.128*pet-.046*stride*run);
  const blink=sin(w*1.872+.151*cos(w*5.03))>.996;
  eyes.open.visible=!(blink||sleep>.54||pet>.39||bounce>.16);
  eyes.closed.visible=!eyes.open.visible;eyes.closed.scale.y=sleep>.54?-1:1;
  eyes.grin.visible=happy>.41||pet>.34||run>.69||eat>.18&&sin(w*14)>.01;
  for(let i=0;i<2;i++){
   const s=sides[i],ear=ears[i],f=front[i],h=back[i],wave=water?stride:stride*s;
   const flop=look.parts?.ears==='bunny'?.113*sin(w*3.1+s)+.115*run:0;
   ear.rotation.set(-.18+flop-.77*run-.53*swim-.5*sleep+.05*breath,.158*s,-s*((water?.31:.53)+flop+.043*breath+.059*stride*run+.198*pow(max(0,cos(w*2.69+s)),32)+.52*sad+.32*sleep));
   h.rotation.x=wave*.74*run+.53*swim+.48*jump-.16*ride;
   h.position.y=.421+.093*max(0,-wave)*run+.09*swim+.154*sleep+.091*jump;
   h.rotation.y=-s*(water?.25:.08);
   if(water){
    f.rotation.x=-(.16+stride*run*s*.71+.96*eat+.29*pet+.65*jump)+.21*swim;
    f.rotation.z=s*(.38+.072*breath+1.71*happy+1.16*ride+.47*jump+.61*swim+.52*sin(time)*swim-.78*eat);
   }else{
    f.rotation.x=-wave*.75*run-.42*jump-.33*bounce-.29*swim+.74*stride*s*swim;
    f.position.y=.421+.082*max(0,wave)*run+.079*swim+.114*jump+.16*sleep+.05*bounce;
    f.rotation.z=s*(.041+.11*jump+.13*swim+.44*sleep);
   }
  }
  crest.scale.setScalar(flowering?1:1.03*clamp((g-.13)*1.38));crest.visible=flowering||g>.23;
  if(flowering)crest.rotation.z=.082*breath+.092*stride*run;
  tail.scale.setScalar(.867+.163*g);
  tail.rotation.set(.319+sin(w*3)*.076+.269*sleep+.29*run-(water?1.58:1.2)*swim,
    (water?-.81:.85)*(1-.8*swim-.65*run)+(.264+.135*happy)*sin(w*3.85)+.6*stride*swim,
    (water?-.38:.37)+.091*breath);
 }
 update(0,0);
 // Geometry belongs to this individual. Palette materials are shared.
 function dispose(){root.traverse(obj=>{if(obj.isMesh)obj.geometry.dispose()})}
 return {root,update,dispose};
}
