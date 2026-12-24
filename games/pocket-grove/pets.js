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
 {light:0xc6fa56,coat:0x72c537,shadow:0x199050,edge:0x116861,tip:0x143957,cream:0xffffc5,low:0xe5dc85,iris:0xb24315,shine:0xffbd16}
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
 const p=palettes[index%4],root=new T.Group(),b=new Skin();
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
function skull(head,p,water){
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
  b.loft([[0,.065,.325,0,0,p.edge],[0,.154,.307,.065,.033,p.light],[0,.206,.27,.041,.033,pearl],[0,.295,.169,0,0,white]],6);
  b.tuft([-.038,.164,.338],[0,.091,.334],[.038,.164,.338],[0,.228,.29],white,p.cream,pearl);
  b.loft([[0,.224,.043,.12,.104,p.shadow],[0,.328,-.069,.083,.141,p.light],[0,.348,-.28,0,0,p.cream]],6);
 }else{
  for(const k of sides){
   b.tuft([k*.015,.084,.318],[k*.127,.16,.268],[k*.201,.236,.163],[k*.082,.182,.304],p.light,p.coat,p.light);
  }
  b.loft([[.005,.147,.282,0,0,p.shadow],[-.027,.243,.157,.104,.115,p.light],[.015,.339,.032,.105,.15,p.coat],[.061,.393,-.108,.052,.124,p.light],[.083,.425,-.327,0,0,p.light]],6);
  b.tuft([-.01,.253,.037],[-.176,.195,.073],[-.21,.362,-.179],[-.099,.325,-.044],p.light,p.coat,p.light);
 }
 b.place(head);
 return face(head,p,water);
}
function makeEar(head,s,p,water){
 const ear=pivot(head,s*(water?.196:.223),.177,-.062),b=new Skin();
 if(water){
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
function trunk(body,p,water){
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
 b.place(body);
}
function limb(body,s,p,water,front){
 const b=new Skin();
 const arm=water&&front;
 const bone=pivot(body,s*(water?(front?.214:.226):(front?.16:.197)),arm?.542:.421,water?(front?.035:-.071):(front?.205:-.336));
 if(arm){
  b.loft([[0,-.302,.131,0,0,p.cream],[0,-.269,.107,.075,.07,p.cream],[0,-.221,.076,.085,.082,p.light],[0,-.163,.046,.083,.081,p.edge],[0,-.065,0,.092,.108,p.shadow],[0,.053,0,.078,.085,p.coat],[0,.091,0,0,0,p.coat]],8);
  b.tuft([s*.038,-.013,.014],[s*.04,-.22,.046],[s*.196,-.18,-.111],[s*.119,-.126,.03],p.light,p.shadow,p.cream);
 }else{
  const r=front?.101:water?.155:.139;
  b.loft([[0,-.36,0,.051,.054,p.tip],[0,-.271,.007,.072,.09,p.edge],[0,-.244,0,.075,.077,p.edge],[0,-.222,0,.081,.092,p.coat],[0,-.126,.023,r,r*1.13,p.coat],[0,.027,-.006,r*1.08,r*1.2,p.coat],[0,.121,-.022,r*.86,r*.96,p.light],[0,.183,-.003,0,0,p.coat]],8);
  const rz=water?.245:front?.141:.138,ez=water?.139:.07;
  b.loft([[0,-.417,ez,.088,rz*.79,p.tip],[0,-.396,ez,.115,rz,p.tip],[0,-.365,ez,.121,rz,p.cream],[0,-.289,.031,.09,rz*.72,water?p.coat:p.edge],[0,-.27,.01,0,0,p.edge]],8);
  for(const dx of [-1,0,1])b.gem(dx*.059,-.36,ez+rz*.78-.016*abs(dx),.049,.05,.06,p.cream,p.low,p.cream,6);
 }
 b.place(bone);return bone;
}
function makeTail(body,p,water){
 const b=new Skin(),tail=pivot(body,0,.364,water?-.207:-.374);
 if(water){
  b.loft([[0,-.124,-.087,0,0,p.edge],[0,-.026,-.081,.085,.146,p.tip],[0,.078,-.162,.098,.165,p.edge],[0,.271,-.266,.074,.07,p.coat],[0,.354,-.393,.069,.11,p.light],[0,.317,-.49,0,0,p.cream]],7);
  for(const k of sides)b.loft([[0,.263,-.368,0,0,p.edge],[k*.077,.379,-.41,.112,.064,p.shadow],[k*.143,.481,-.474,.12,.058,p.coat],[k*.209,.574,-.506,.091,.049,p.light],[k*.203,.649,-.573,0,0,p.cream]],6);
 }else{
  b.loft([[0,-.081,-.173,0,0,p.shadow],[0,.029,-.218,.121,.24,p.shadow],[0,.172,-.371,.196,.254,p.coat],[0,.318,-.44,.234,.274,p.coat],[0,.492,-.468,.209,.236,p.light],[0,.499,-.47,.21,.234,p.low],[0,.619,-.475,.169,.165,p.cream],[0,.759,-.419,.098,.101,white],[0,.91,-.262,0,0,p.cream]],9,
   (v,i,j)=>{if(i===4||i===5)v[1]+=j%2?.069:-.061});


 }
 b.place(tail);return tail;
}
export function makePet(index=0){
 const water=!!(index%2),p=palettes[index%4],root=new T.Group(),body=pivot(root);
 const head=pivot(body,0,water?.866:.85,water?.075:.246);
 trunk(body,p,water);
 const eyes=skull(head,p,water),ears=sides.map(k=>makeEar(head,k,p,water));
 const front=sides.map(k=>limb(body,k,p,water,true)),back=sides.map(k=>limb(body,k,p,water,false));
 const tail=makeTail(body,p,water);
 const crest=pivot(head,0,.264,-.171),leaves=new Skin();
 for(const s of sides)leaves.loft([[0,0,0,0,0,0x248b42],[s*.049,.063,-.043,.052,.033,0x61bc26],[s*.078,.117,-.101,.046,.04,0xabdf1f],[s*.088,.201,-.172,0,0,0xe8fc33]],5);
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
   ear.rotation.set(-.18-.77*run-.53*swim-.5*sleep+.05*breath,.158*s,-s*((water?.31:.53)+.043*breath+.059*stride*run+.198*pow(max(0,cos(w*2.69+s)),32)+.52*sad+.32*sleep));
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
  crest.scale.setScalar(1.03*clamp((g-.13)*1.38));crest.visible=g>.23;
  tail.scale.setScalar(.867+.163*g);
  tail.rotation.set(.319+sin(w*3)*.076+.269*sleep+.29*run-(water?1.58:1.2)*swim,
    (water?-.81:.85)*(1-.8*swim-.65*run)+(.264+.135*happy)*sin(w*3.85)+.6*stride*swim,
    (water?-.38:.37)+.091*breath);
 }
 update(0,0);
 return {root,update};
}
