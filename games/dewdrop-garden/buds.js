import * as T from 'three';

// Creatures are modelled in metres facing +Z. Each moving piece is one
// vertex-painted mesh, including the markings and all its attachments.
const {sin,cos,PI,abs,max,min,sqrt}=Math, tau=2*PI, pair=[-1,1];
const milk=0xfff8dc,white=0xffffff,ink=0x2c1f3f,rose=0xff7c81,red=0xe83445,green=0x67db44,
  gold=0xffb21e,brown=0x73381f,sky=0x54ddea,navy=0x21417b;
const tint=(a,b,k)=>new T.Color(a).lerp(new T.Color(b),k);
const place=(p,x=0,y=0,z=0)=>{const q=new T.Group();q.position.set(x,y,z);p.add(q);return q};
function rig(){
 const root=new T.Group(),base=place(root),mat=new T.MeshLambertMaterial({vertexColors:true}),
  flat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 const paint=(p,detail=false)=>new Brush(p,detail?flat:mat);
 function dispose(){
  root.removeFromParent();
  root.traverse(o=>o.geometry?.dispose());mat.dispose();flat.dispose();
 }
 return {root,base,paint,dispose};
}
class Brush {
 constructor(parent,mat){
  this.parent=parent; this.mat=mat;this.xyz=[];this.cols=[];this.idx=[];
 }
 v(x,y,z,c){this.xyz.push(x,y,z);this.cols.push(c.r,c.g,c.b)}
 // Axially graded oval. A positive taper narrows the top.
 oval(c,x,y,z,w,h=w,d=w,roll=0,pitch=0,tip=c,n=12,taper=0,stripe=null){
  const low=new T.Color(c),high=new T.Color(tip);
  const rot=new T.Euler(pitch,0,roll,'YXZ'),q=new T.Quaternion().setFromEuler(rot),v=new T.Vector3();
  const m=n/2+1;
  for(let i=0;i<=m;i++){
   let lat=PI*(i/m-.5),s=sin(lat),r=cos(lat)*(1-taper*s),
    shade=low.clone().lerp(high,min(1,max(0,.2+.8*s))).multiplyScalar(.92+.08*s);
   for(let j=0;j<n;j++){
    const a=j*tau/n,l=this.xyz.length/3,b=j===n-1?l+1-n:l+1;
    v.set(w*r*sin(a),h*s,d*r*cos(a)).applyQuaternion(q);
    this.v(x+v.x,y+v.y,z+v.z,stripe?stripe(s,a,shade):shade);
    if(i){if(i>1)this.idx.push(l-n,b-n,l);if(i<m)this.idx.push(l,b-n,b)}
   }
  }
  return this;
 }
 // Decals are projected onto the cheek or forehead, with a curved centre.
 stamp(col,x,y,z,w,h,shape='dot',turn=0){
  const c=new T.Color(col),start=this.xyz.length/3;
  const at=(u,v)=>{
   let a=x+w*(u*cos(turn)-v*sin(turn)),b=y+h*(v*cos(turn)+u*sin(turn));
   this.v(a,b,typeof z==='function'?z(a,b):z,c);
  };
  at(0,0);
  const n=shape==='star'?10:shape==='heart'?24:16;
  const rows=typeof z==='function'?Math.ceil(max(w,h)/.046):1;
  for(let i=0;i<rows;i++)for(let j=0;j<n;j++){
   let t=j*tau/n,r=(i+1)/rows,k=shape==='star'&&j%2?.51:1;
   if(shape==='heart')at(r*sin(t)**3,r*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t)+2)/16);
   else at(r*k*sin(t),r*k*cos(t));
   const a=start+1+i*n+j,b=start+1+i*n+(j+1)%n;
   if(i)this.idx.push(a-n,a,b,b,b-n,a-n);
   else this.idx.push(start,a,b);
  }
 }
 line(c,x,y,z,w,h,r){
  const col=new T.Color(c),m=14;
  for(let j=0;j<=m;j++){
   const u=2*j/m-1,a=x+w*u,b=y+h*u*u,i=this.xyz.length/3;
   this.v(a,b-r,z(a,b-r),col);this.v(a,b+r,z(a,b+r),col);
   if(j)this.idx.push(i-2,i,i+1,i-2,i+1,i-1)
  }
  for(let u of [-1,1])this.stamp(c,x+w*u,y+h,z,r,r)
 }
 finish(){
  if(!this.xyz.length)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.cols,3));
  g.setIndex(this.idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,this.mat);this.parent.add(mesh);return mesh
 }
}
function flower(b,x,y,z,s,c){
 for(let i=0;i<5;i++){
  const a=i*tau/5;
  b.oval(c,x+s*.54*sin(a),y+s*.54*cos(a),z,s*.34,s*.51,s*.23,-a,0,white,8);
 }
 b.oval(gold,x,y,z+s*.21,s*.38,s*.38,s*.22,0,0,0xffed68,8);
}
function face(r,head,w,h,d,human=false){
 const line=r.paint(head,true),eyes=r.paint(head,true),closed=r.paint(head,true);
 const mouth=r.paint(head,true),happy=r.paint(head,true);
 const front=(a=.005)=>(x,y)=>d*sqrt(max(.01,(1-.11*y/h)**2*(1-(y/h)**2)-(x/w)**2))+a;
 const f=front(),lip=human?-.16:-.152;
 for(const k of pair){
  let x=k*w*.381,y=human?-.043:-.022,rx=human?.045:.059,ry=human?.065:.092;
  line.stamp(human?0xff886d:rose,k*w*.635,y-.085,f,.062,.03);
  line.stamp(0xffbcad,k*w*.62,y-.077,front(.008),.021,.007);
  eyes.stamp(ink,x,y,front(.011),rx,ry);
  eyes.stamp(0x794053,x,y-ry*.58,front(.016),rx*.68,ry*.29);
  eyes.stamp(white,x-rx*.26,y+ry*.43,front(.019),rx*.37,rx*.4);
  eyes.stamp(0xffece1,x+rx*.34,y-ry*.4,front(.02),rx*.17,rx*.17);
  closed.line(ink,x,y+.015,f,rx*.94,-.032,.012);
  if(human)line.line(brown,x,y+.124,f,.054,-.015,.009);
 }
 mouth.line(ink,0,lip,f,human?.06:.07,.029,.009);
 happy.stamp(ink,0,lip+.003,f,.065,.054);
 happy.stamp(0xff8490,0,lip-.018,front(.01),.047,.026);
 line.finish();
 const a=eyes.finish(),b=closed.finish(),c=mouth.finish(),e=happy.finish();
 return (shut,smile)=>{a.visible=!shut;b.visible=shut;c.visible=!smile;e.visible=smile};
}
function sprout(b,align){
 const l=align==='sun'?0xff9518:align==='moon'?0x8757ff:0x41bf4b;
 const v=align==='sun'?0xffed5e:align==='moon'?0xddbcff:0xc0ff53;
 b.oval(0x449938,0,.036,0,.024,.096,.023,-.2,0,l,10);
 for(const k of pair){
  b.oval(l,.135*k,.11+(k===1?.035:0),0,.076,.166,.048,-k*(k===1?1.02:1.36),.12,v,14,.22);
 }
 b.oval(0x21cfe8,-.167,.168,.028,.041,.045,.041,0,0,0xeaffff,10);
 b.oval(white,-.177,.19,.058,.012,.013,.01,0,0,white,8);
}
function ears(b,k,kind,c,a){
 if(kind==='bunny'){
  b.oval(c,k*.35,.421,0,.124,.308,.093,-k*.38,0,a,16);
  b.oval(rose,k*.357,.443,.06,.077,.239,.048,-k*.38,0,0xffcdba,12);
 }else if(kind==='bear'){
  b.oval(brown,k*.39,.243,0,.171,.168,.105,0,0,0xe69452,14);
  b.oval(0xffc172,k*.397,.258,.063,.105,.101,.06);
 }else if(kind==='fox'){
  b.oval(0xf06718,k*.35,.281,0,.151,.211,.124,-k*.54,.05,0x5d2e29,16,.41);
  b.oval(milk,k*.36,.298,.079,.088,.139,.061,-k*.54,0,0xffffee,12,.42);
 }else{
  b.oval(c,k*.453,.127,-.025,.104,.162,.091,-k*.98,.12,a,14,.26);
  b.oval(a,k*.491,.147,.018,.058,.099,.063,-k*.98,0,milk,12,.22);
 }
}
function decor(b,hat){
 if(hat==='flower')flower(b,-.336,.219,.26,.16,0xff4987);
 if(hat==='bow'){
  for(let k of pair)b.oval(red,.26+k*.11,.247,.25,.122,.092,.066,k*.43,0,0xff5b9d,12);
  b.oval(0xce2449,.26,.243,.308,.065,.065,.047,0,0,0xff88ac);
 }
 if(hat==='cap'){
  b.oval(0xe62948,0,.252,0,.417,.197,.385,0,0,0xff6734,22);
  b.oval(0xba1542,0,.222,.308,.345,.035,.23,-.04,.08,red,22);
  b.oval(milk,0,.33,.344,.068,.065,.026,0,-.46);
 }
 if(hat==='crown'){
  b.oval(0xc57c14,0,.375,0,.235,.065,.235,0,0,gold,20);
  for(let i=0;i<6;i++){
   const x=sin(tau*i/6)*.187,z=cos(tau*i/6)*.187;
   b.oval(gold,x,.442,z,.103,.117,.08,0,0,0xfffd9a,10,.55);
   b.oval(i%2?sky:red,x,.551,z,.033,.033,.033,0,0,white,8);
  }
 }
}
function printCoat(b,p,c){
 const f=(x,y)=>.443*sqrt(max(.001,(1-.11*y/.38)**2*(1-(y/.38)**2)-(x/.525)**2))+.006;
 if(p==='heart'||p==='stars')b.stamp(c,0,.201,f,.082,.08,p==='stars'?'star':'heart');
 for(let k of pair){
  if(p==='spots'){
   b.stamp(c,.276*k,.167,f,.053,.046);b.stamp(c,.153*k,.236,f,.035,.032);
  }
  if(p==='stripes')for(let i=0;i<3;i++)b.stamp(c,k*(.083+.12*i),.238-i*.033,f,.034,.088-i*.015,'dot',-.31*k);
  if(p==='stars')b.stamp(c,k*.29,.154,f,.039,.039,'star',k*.32);
 }
 if(p!=='plain')for(let i=-2;i<=2;i++){
  const x=i*.175,y=.045+.096*cos(i*2),s=p==='stripes';
  b.stamp(c,x,y,(u,v)=>-f(u,v),s?.041:.062,s?.19:.059,p==='stars'?'star':p==='heart'?'heart':'dot',i*.19);
 }
}
function arm(b,k,c,a,hand,power){
 const end=-.203;
 b.oval(a,0,-.106,0,.092,.176,.105,0,0,c,14,.2);
 if(power){
  b.oval(0xd79527,0,-.127,0,.111,.045,.125,0,0,gold);
  if(power>1)b.oval(0xde4932,0,end,0,.13,.118,.135,0,0,0xff8d43);
 }
 if(hand==='crab'){
  b.oval(red,0,end,0,.133,.118,.112);
  for(const s of pair)b.oval(red,s*.082,end-.087,0,.058,.108,.079,s*-.42,0,0xff6730);
 }
 if(hand==='panda'){
  b.oval(ink,0,end,0,.132,.132,.114);
  b.oval(rose,0,end,.11,.054,.04,.018);
  for(let i=-1;i<=1;i++)b.oval(rose,.06*i,end-.065+.016*abs(i),.084,.024,.02,.016);
 }
 if(hand==='frog'){
  b.oval(green,0,end,0,.113,.097,.113);
  for(let i=-1;i<=1;i++)b.oval(0xc2ef3c,i*.083,end-.083+abs(i)*.018,.045,.057,.065,.057);
 }
}
function rear(b,kind,c,a){
 if(kind==='fish'){
  b.oval(0x26a1e1,0,.12,-.18,.108,.126,.243,0,.62,sky);
  for(const k of pair)b.oval(0x0e76cf,k*.107,.263,-.329,.082,.203,.057,-k*.69,-.18,sky)
 }else if(kind==='otter'){
  b.oval(brown,0,.093,-.215,.115,.102,.318,0,.41,0xe3a24d,14);
 }else if(kind==='squirrel'){
  b.oval(0xb34421,0,.197,-.253,.166,.351,.168,0,-.503,0xe6872c,18,-.32);
  b.oval(0xffb75a,0,.45,-.53,.164,.141,.186,0,.22,milk,14);
 }else b.oval(c,0,.026,-.042,.105,.111,.109,0,0,a);
}
function wings(b,k,kind,level,c,a){
 if(kind==='moth'){
  b.oval(0x8740ac,.311*k,.035,-.059,.19,.325,.064,-k*.862,0,0xff72d8,16);
  b.oval(0x7038ba,.288*k,-.178,-.091,.146,.195,.064,-k*1.947,0,0x914fff,14);
  for(const side of pair){
   b.oval(0xffed61,.407*k,.126,-.06+side*.052,.084,.094,.019);
   b.oval(0xff89c9,.357*k,-.207,-.091+side*.053,.065,.056,.02)
  }
 }
 if(kind==='bird'||level){
  const n=kind==='bird'?1+level*.083:level===1?.66:.85;
  if(kind==='bird'&&level)b.oval(a,k*.448,.121,-.031,.054,.228,.079,-k*.85,0,milk);
  for(let i=0;i<3;i++)b.oval(kind==='bird'?0x466fca:c,k*(.1+n*.23-i*.05),.073-i*.08,-.03-i*.021,
    .079,.305*n,.063,-k*(1.02+i*.32),0,kind==='bird'?milk:a,12,.25);
 }
}
export function makeBud(p={}){
 const r=rig(),{root,base,paint,dispose}=r,head=place(base,0,.847,0),
  tuft=place(head,0,.353+(p.hat==='cap'?.066:0),0),tail=place(base,0,.301,-.205);
 const c=p.color||'#50dcd2',a=p.accent||'#ffdc55',pale=tint(c,white,.27),
  parts=p.parts||{},level=p.stage||0,up=s=>p.dominant===s?level:0;
 const b=paint(head),trunk=paint(base),dot=paint(head,true),seed=paint(tuft),tip=paint(tail);
 b.oval(c,0,0,0,.525,.38,.443,0,0,tint(c,white,.17),32,.11);
 printCoat(dot,p.pattern||'plain',tint(a,white,.19));dot.finish();
 sprout(seed,p.alignment);seed.finish();
 decor(b,p.hat);
 trunk.oval(c,0,.387,0,.286,.305,.244,0,0,tint(c,ink,.22),20,.17);
 trunk.oval(tint(a,milk,.66),0,.338,.159,.198,.189,.132,0,0,milk,22);
 if(p.hat==='scarf'){
  trunk.oval(0xbb1944,0,.525,0,.308,.086,.31,0,0,0xff5040,18);
  trunk.oval(red,-.173,.404,.245,.077,.145,.045,-.498);
  trunk.oval(0xfc4433,-.123,.493,.273,.068,.07,.056);
 }
 if(p.alignment==='sun'||p.alignment==='moon'){
  let sun=p.alignment==='sun';
  const charm=paint(base,true),x=.096,y=.395;
  charm.stamp(sun?0xf78710:0x6737bb,x,y,.298,.064,.064);
  charm.stamp(sun?0xffea58:0xffefba,x,y,.299,.051,.051,sun?'star':'dot');
  if(!sun)charm.stamp(0x6737bb,x+.017,y+.012,.3,.04,.04);
  charm.finish();
 }
 if(up('stamina')){
  flower(trunk,-.114,.34,.282,.081,green);
  if(level===2)flower(b,p.hat==='bow'?-.346:.346,.159,.287,.103,0xffed5c);
 }
 if(parts.back==='turtle'){
  trunk.oval(0xffcf55,0,.38,-.221,.316,.322,.15);
  trunk.oval(0x249353,0,.38,-.263,.278,.294,.163,0,0,0x74d956);
  for(let i=0;i<6;i++)trunk.oval(0x17775a,.164*sin(tau*i/6),.375+.17*cos(tau*i/6),-.37,.075,.074,.043)
 }
 rear(tip,parts.tail,c,a);tip.finish();
 const limbs=pair.map(k=>{
  let leg=place(base,k*.163,.208,0),hand=place(base,k*.255,.425,.015),
   wing=place(base,k*.133,.488,-.174);
  let foot=paint(leg),mitten=paint(hand),fan=paint(wing);
  ears(b,k,parts.ears,c,a);
  if(up('swim'))for(let j=0;j<level+1;j++)b.oval(c,k*(.474-j*.022),-.093-j*.063,0,
   .054,.13-j*.012,.076,-k*(1.26+j*.356),0,a,12,.26);
  foot.oval(tint(c,a,.56),0,-.087,.058,.143,.125,.184,0,0,c,16);
  foot.oval(a,0,-.091,.158,.119,.094,.09,0,0,pale,12);
  if(up('run'))for(let j=0;j<=level;j++)foot.oval(a,k*.148,-.056+j*.038,-.03,.061,.043,.157,
    0,.19+j*.281,milk,12);
  arm(mitten,k,c,a,parts.hands,up('power'));
  wings(fan,k,parts.back,up('fly'),c,a);
  fan.finish();mitten.finish();foot.finish();
  return {leg,hand,wing,k};
 });
 b.finish();trunk.finish();
 const expression=face(r,head,.525,.38,.443);
 let phase=0,blend=0,nap=0,reach=0,mood=0,dive=0,soar=0;
 const seedTime=Math.random()*tau;
 function update(t,dt,action='idle',speed=0){
  const swim=action==='swim',air=action==='fly'||action==='jump',
    snack=action==='eat',love=action==='pet',yay=action==='cheer',held=action==='held',
    run=action==='run',move=run||action==='walk'||swim;
  const smooth=1-Math.exp(-14*dt),wave=t*3.43+seedTime;
  blend+=((move?max(.49,speed):0)-blend)*smooth;
  nap+=((action==='sleep'?1:0)-nap)*smooth*.43;
  reach+=((snack||held?1:0)-reach)*smooth;
  mood+=((yay||love?1:0)-mood)*smooth;
  dive+=((swim?1:0)-dive)*smooth;
  soar+=((air?1:0)-soar)*smooth;
  phase+=dt*(swim?8:7+blend*7);let stride=sin(phase)*blend;
  const bounce=abs(stride),sway=sin(wave),doze=sin(t*2+seedTime);
  base.position.y=.017*(1+sway)+bounce*.046+nap*(-.081+.018*doze)+(yay?abs(sin(t*7))*.154:0);
  base.scale.set(1+.061*nap,1+.018*sway-.11*nap+.04*bounce,1);
  base.rotation.x=blend*.084+dive*.536+.072*nap;
  base.rotation.z=-.055*stride+nap*.13+sin(wave*.84)*.034;
  head.position.y=.847+.013*sin(wave+.5)-nap*.119;
  head.rotation.z=.071*sin(wave*.71)+.141*nap+.128*mood*sin(t*8);
  head.rotation.y=.169*cos(wave*.428)*(1-blend)*(1-nap);
  head.rotation.x=-.146-.067*sway+(snack?.182*sin(12*t):0)+nap*.417-dive*.368-.14*mood;
  tuft.rotation.z=.16*cos(wave)+.22*stride;tuft.rotation.x=.24*sin(wave)+.16*blend;
  tail.rotation.y=sin(t*(swim?11:5.4)+seedTime)*(.3+blend*.42);
  tail.rotation.x=.2*cos(wave)+.15*blend;
  const shut=nap>.29||love||sin(1.72*t+seedTime)>.997;
  expression(shut,yay||air||snack&&sin(t*12)>0||love);
  for(const {leg,hand,wing,k} of limbs){
   leg.rotation.x=-k*stride*.95-soar*(.62+k*.34)-(held?.28+k*.12:0)-nap*.96;
   leg.position.y=.208+blend*(.091*max(0,k*cos(phase))-.046*bounce);
   hand.rotation.x=k*stride*.81-reach*1.72+nap*.56;
   hand.rotation.z=k*(.45+.117*sin(wave)+mood*(1.69+sin(t*12)*.29)+soar*.88+(swim?.75+.49*cos(phase+k):0)-.66*reach);
   wing.rotation.y=k*(.19+sin(t*(air?23:4.87))*(air?.82:.17));
  }
 }
 update(0,0);return {root,update,dispose}
}

export function makeEgg(p={}){
 const r=rig(),{root,base,paint,dispose}=r,b=paint(base),art=paint(base,true);
 const c=p.color||'#50dcd2',a=p.accent||'#ffd672';
 const shell=new T.Color(c),stripe=tint(c,milk,.63);
 b.oval(tint(c,milk,.72),0,.599,0,.458,.599,.458,0,0,0xfffef1,44,.184,(v,angle,shade)=>{
  const edge=v+.33-.085*cos(angle*8);
  return edge<-.094?shell:edge>.08?shade:stripe.clone().lerp(edge<0?shell:shade,min(1,abs(edge)*11));
 });
 for(let i=1;i<12;i++){
  const t=i*tau/12,x=sin(t),z=cos(t),v=i%2?.05:.294,
    radius=.458*(1-v*.184)*sqrt(1-v*v)-.018;
  b.oval(i%2?c:a,x*radius,.599*(1+v),z*radius,.05,.052,.05,0,0,i%2?c:a,10);
 }
 const front=(x,y)=>{
  let v=(y-.599)/.599;
  return .458*sqrt(max(.001,(1-v*.184)**2*(1-v*v)-(x/.458)**2))+.009
 };
 art.stamp(c,0,.762,front,.123,.12,'heart');
 art.stamp(milk,0,.768,(x,y)=>front(x,y)+.009,.067,.064,'heart');
 art.finish();b.finish();
 const offset=Math.random()*tau;
 function update(t,dt,action='idle'){
  const phase=t*4+offset,wiggle=action==='pet'||action==='hatch'?.19:.052*max(0,cos(phase*.26))**6;
  base.rotation.z=wiggle*sin(phase*4);
  const s=.022*sin(phase);
  base.scale.set(1-s*.5,1+s,1-s*.5);
 }
 update(0,0);return {root,update,dispose}
}
export function makeKeeper(){
 const r=rig(),{root,base,paint,dispose}=r,head=place(base,0,1.326,.015);
 const skin=0xffb27d,hair=0x48273a,caramel=0x84412e,pants=0x1561c9,leather=0x914325,
  straw=0xffc145,shirt=0xffb817;
 const shirtBody=paint(base),b=paint(head);
 // Overalls, gusseted front pocket and a russet satchel with a brass clasp.
 shirtBody.oval(shirt,0,.798,0,.292,.291,.229,0,0,0xffe650,18);
 shirtBody.oval(pants,0,.594,0,.326,.242,.257,0,0,0x378cf8,18);
 shirtBody.oval(0x216fda,0,.741,.128,.247,.194,.12,0,0,0x3c9dff,16);
 shirtBody.oval(navy,0,.661,.233,.125,.091,.026,0,0,0x2885e4);
 shirtBody.oval(0x6b2b22,0,.711,-.229,.297,.311,.149,0,0,0xb95124,18);
 shirtBody.oval(0xb84726,0,.675,-.288,.282,.222,.161,0,0,0xd47136,18);
 shirtBody.oval(0xd97830,0,.812,-.346,.277,.146,.121,0,0,0xffb555,18);
 shirtBody.oval(0x683030,0,.71,-.446,.054,.092,.024);
 shirtBody.oval(gold,0,.733,-.469,.036,.036,.014,0,0,milk);
 shirtBody.oval(red,0,.978,0,.229,.089,.239,0,0,0xff7135);
 b.oval(hair,0,.041,-.129,.496,.446,.392,0,0,caramel,22);
 b.oval(skin,0,0,0,.461,.393,.418,0,0,0xffc296,32,.11);
 b.oval(0xff9c72,0,-.11,.41,.036,.028,.031,0,0,0xffca91);
 for(let j=-2;j<=2;j++){
  b.oval(hair,.135*j,.23-.01*abs(j),.288-.025*abs(j),.102,.157-(j===-1?.038:0),.109,
   -.7+j*.109,.03,caramel,14);
 }
 const limbs=pair.map(k=>{
  const leg=place(base,k*.162,.49,0),arm=place(base,k*.286,.875,0);
  const boot=paint(leg),sleeve=paint(arm);
  b.oval(skin,k*.453,-.068,-.005,.078,.104,.076);
  b.oval(0xe77e54,k*.473,-.066,.031,.049,.071,.045);
  b.oval(hair,k*.388,.087,.156,.094,.201,.112,k*.244,0,caramel,14);
  for(let i=0;i<3;i++)b.oval(hair,k*(.379-.138*i),-.08-i*.012,-.162-.133*i,.14,.174,.142,k*.39,0,caramel,12);
  shirtBody.oval(pants,k*.165,.884,.139,.055,.138,.05,-k*.246,0,0x5fbfff,12);
  shirtBody.oval(gold,k*.146,.806,.221,.033,.033,.021,0,0,white,10);
  shirtBody.oval(leather,k*.23,.879,0,.065,.14,.143,-k*.25,0,0xd98638);
  boot.oval(pants,0,-.102,0,.134,.185,.143,0,0,navy,14);
  boot.oval(leather,0,-.281,0,.143,.155,.144,0,0,0xb5672c,14);
  boot.oval(0xdb7126,0,-.211,0,.153,.068,.153,0,0,gold);
  boot.oval(0x48253a,0,-.427,.057,.164,.071,.22,0,0,brown,16);
  boot.oval(leather,0,-.367,.063,.161,.111,.215,0,0,0xd07831,16);
  sleeve.oval(shirt,0,-.083,0,.13,.168,.134,0,0,0xffe459,14);
  sleeve.oval(0xfff188,0,-.176,0,.121,.061,.123);
  sleeve.oval(skin,0,-.284,0,.086,.149,.096);
  sleeve.oval(0xe7571b,0,-.395,0,.108,.067,.112);
  sleeve.oval(0xffcb7f,0,-.472,0,.114,.109,.121,0,0,milk,14);
  sleeve.oval(0xffdc94,k*-.085,-.456,.053,.058,.068,.057,0,0,milk,10);
  sleeve.finish();boot.finish();
  return {leg,arm,k}
 });
 // A floppy, slightly upturned sunhat with a woven edge and a flower.
 b.oval(0xd38d28,0,.293,-.031,.698,.067,.632,0,-.063,straw,32);
 b.oval(straw,0,.316,-.032,.677,.056,.614,0,-.063,0xffe593,32);
 b.oval(0xd38723,0,.384,-.043,.494,.279,.461,0,-.063,0xffe283,28,.177);
 b.oval(0xb21a38,0,.399,-.042,.509,.105,.474,0,-.063,0xff513f,28,.079);
 b.oval(straw,0,.451,-.046,.475,.203,.438,0,-.063,0xffeb98,28,.181);
 flower(b,-.318,.454,.318,.109,milk);
 b.finish();shirtBody.finish();
 const expression=face(r,head,.461,.393,.418,true);
 let phase=0,blend=0,lift=0,pat=0,jump=0,stroke=0;
 function update(t,dt,action='idle',speed=0){
  const swim=action==='swim',pick=action==='carry',air=action==='jump',pet=action==='pet';
  const ease=1-Math.exp(-17*dt);
  let run=swim||action==='run'||action==='walk' ? max(speed,.52) : pick?speed:0;
  blend+=(run-blend)*ease;
  lift+=((pick?1:0)-lift)*ease;pat+=((pet?1:0)-pat)*ease;
  stroke+=((swim?1:0)-stroke)*ease;jump+=((air?1:0)-jump)*ease;
  phase+=dt*(6+blend*6);
  const stride=sin(phase)*blend,breath=sin(t*3.25);
  base.position.y=.012*(1+breath)+abs(stride)*.042-pat*.117;
  base.rotation.x=.09*blend+.164*pat+.63*stroke;
  base.rotation.z=.043*stride+.012*sin(t*2.7);
  head.position.z=.015-.121*lift;
  head.rotation.y=.121*sin(t*1.34)*(1-blend);
  head.rotation.x=.029*breath+.282*pat-.079*blend-.448*stroke;
  head.rotation.z=-.035*stride;
  for(const {leg,arm,k} of limbs){
   leg.rotation.x=-k*stride*.911-jump*(k*.662+.12)+pat*.38;
   // Lift the recovering boot while its opposite passes under the hips.
   const swing=max(0,k*cos(phase)),heel=max(0,k*stride);
   leg.position.y=.49+.12*blend*swing-.037*abs(stride)-.062*heel*heel;
   arm.rotation.order='ZXY';
   arm.position.z=lift*.112;
   arm.position.x=k*(.286-.109*lift);
   arm.scale.y=1+.224*lift;
   arm.rotation.x=k*stride*.847*(1-lift)*(1-pat)-lift*1.731-jump*(1.1+k*.536)+
    (k===1?pat*(-1.69+.26*sin(t*10)):0)-stroke*.44;
   arm.rotation.z=k*(.137+.025*breath+stroke*(.98+.7*sin(phase)));
  }
  expression(sin(t*1.627)>.997||pet,pet||air)
 }
 update(0,0);return {root,update,dispose}
}
