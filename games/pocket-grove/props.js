// Small hand-modelled props for Pocket Grove. One world unit is one metre.
import * as T from 'three';

const TAU = Math.PI * 2, { cos, sin } = Math;
const walnut = 0x905233, cedar = 0xb96635, honey = 0xe79b4f, mango = 0xffbc38;
const ivory = 0xffedc3, milk = 0xfff9da, pine = 0x186c63, teal = 0x3ebca6;
const slate = 0x344250, glass = 0x456079, green = 0x669d2c, lime = 0xb3d444;
const materials = new Map(), shapes = new Map();
function geo(key, create) {
  if (!shapes.has(key)) shapes.set(key,create());
  return shapes.get(key);
}
function put(p,o,x=0,y=0,z=0) {
  p.add(o); o.position.set(x,y,z); return o;
}
const group = (p,x,y,z) => put(p,new T.Group(),x,y,z);
function mesh(p,g,c,x,y,z) {
  if (!materials.has(c)) materials.set(c,new T.MeshStandardMaterial({color:c, roughness:.84}));
  return put(p,new T.Mesh(g,materials.get(c)),x,y,z);
}
function bulb(p,c,x,y,z,a,b=a,d=a,n=8){
  const m = mesh(p,geo('o'+n,()=>new T.SphereGeometry(1,n,Math.max(4,Math.round(.66*n)))),c,x,y,z);
  m.scale.set(a,b,d);
  return m;
}
function block(p,c,x,y,z,a,b,d) {
  const m = mesh(p,geo('b',()=>new T.BoxGeometry()),c,x,y,z);
  m.scale.set(a,b,d);
  return m;
}
function tube(p,c,x,y,z,top,base,h,n=10) {
  const m = mesh(p,geo('t'+[top,base,n],()=>new T.CylinderGeometry(top,base,1,n)),c,x,y,z);
  m.scale.y=h;
  return m;
}
function pole(p,c,a,b,r,r2=r,n=7) {
  const v = new T.Vector3(...b).sub(new T.Vector3(...a));
  const m = tube(p,c,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r2,r,v.length(),n);
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  return m;
}
function ring(p,c,x,y,z,r,w,n=18){
  return mesh(p,geo('ring'+[r,w,n],()=>new T.TorusGeometry(r,w,5,n)),c,x,y,z);
}
function lathe(p,c,points,n=20){
  return mesh(p,geo('l'+[points,n],()=>new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),n)),c);
}
function front(p,c,x,y,z,r,h,n=16) {
  const m=tube(p,c,x,y,z,r,r,h,n); m.rotation.x=Math.PI/2; return m;
}
// Irregular fan of round petals, facing +Z.
function blossom(p,x,y,z,size,c,tilt=-.42,twist=0) {
  const g = group(p,x,y,z);
  g.rotation.set(tilt,twist,twist*.45);
  for(let i=0;i<5;i++){
    const a=i*TAU/5;
    bulb(g,c,sin(a)*size*.56,cos(a)*size*.56,0,size*.36,size*.47,size*.24,5).rotation.z=-a;
  }
  bulb(g,mango,0,0,size*.18,size*.36,size*.36,size*.28,6);
}
function windowPane(p,r) {
  front(p,walnut,0,0,.035,r+.085,.115);
  front(p,glass,0,0,.116,r,.084);
  ring(p,honey,0,0,.14,r,.045);
  block(p,ivory,0,0,.168,r*2,.038,.032);
  block(p,ivory,0,0,.168,.038,r*2,.032);
  bulb(p,0xaadbd9,-r*.46,r*.47,.16,r*.23,r*.13,.015,6).rotation.z=.6;
}
function door(p,color,width) {
  const g = group(p,0,0,0);
  g.scale.setScalar(width);
  for(const [c,r,z] of [[walnut,.596,.025],[honey,.56,.079],[pine,.495,.106]]){
    block(g,c,0,.533,z,2*r,1.066,.145);
    front(g,c,0,1.066,z,r,.146,22);
  }
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.161;
    const h=1.05+Math.sqrt(.48**2-x*x);
    block(g,color,x,h*.5,.189,.154,h,.047);
  }
  const glasswork=group(g,0,1.15,.125);
  windowPane(glasswork,.2);
  for(const y of [.325,.85]){
    block(g,walnut,-.35,y,.236,.255,.056,.05);
    bulb(g,mango,-.247,y,.265,.03,.03,.022,6);
  }
  front(g,walnut,.325,.63,.207,.082,.09,9);
  bulb(g,mango,.325,.63,.269,.069);
  return g;
}
// Scalloped terracotta courses, individually curved around the roof.
function roof(p,x,y,z,scale=1,depth=1,rows=6) {
  const g=group(p,x,y,z);
  g.scale.set(scale,scale,scale*depth);
  const colors=[0xdc5532,0xe45a36,0xee6638,0xee713c,0xf57b40];
  const at=t=>[.025+2.46*(1-t)**1.38,2.04*t];
  const profile=[[0,-.06],[2.39,-.06],...Array.from({length:rows+1},(_,i)=>at(i/rows)),[0,2.04]];
  lathe(g,0xb84629,profile,36);
  for (let k=0;k<rows;k++) {
    const [r,h]=at(k/rows), [s,f]=at((k+1)/rows);
    const count=Math.max(6,Math.round(r*13));
    const span=TAU/count;
    const tile=geo('tile'+[rows,k],()=>{
      const pts=[],uv=[],ix=[];
      for(let j=0;j<3;j++){
        const t=[-.04,.12,1][j];
        for(let i=0;i<5;i++){
          const u=(i-2)/4, wave=cos(Math.PI*u), theta=span*u;
          const rr=r+(s-r)*t+[.018,.042,.009][j]+wave*(j===2?.011:.037);
          pts.push(sin(theta)*rr,h+(f-h)*t+[.007,.038,.017][j]+wave*(j===0?-.032:.007),cos(theta)*rr);
          uv.push(u+.5,t);
          const a=j*5+i;
          if(i<4&&j<2) ix.push(a,a+1,a+5,a+1,a+6,a+5);
        }
      }
      for(let i=0;i<5;i++){
        const theta=span*(i-2)/4;
        pts.push(sin(theta)*(r-.056),h-.049,cos(theta)*(r-.056)); uv.push(i*.25,0);
        if(i<4) ix.push(i+15,i+16,i,i+16,i+1,i);
      }
      const b=new T.BufferGeometry();
      b.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      b.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      b.setIndex(ix); b.computeVertexNormals(); return b;
    });
    for(let i=0;i<count;i++){
      const u=(i*37+k*13+i*i*7)%11;
      const shade=Math.min(4,Math.floor(1+k/3)+(u<3?-1:u>7?1:0));
      mesh(g,tile,colors[shade]).rotation.y=(i+(k%2)*.52)*span+.04*k;
    }
  }
  tube(g,0xc7492e,0,1.987,0,.095,.21,.169,12);
  bulb(g,0xfc9b3e,0,2.10,0,.111,.144,.111);
  return g;
}
export function cottage() {
  const g=new T.Group();
  const walls=group(g); walls.scale.z=.8;
  lathe(walls,ivory,[[0,.02],[1.91,.02],[2.03,.22],[2.055,.47],[2.02,2.03],[1.967,2.32],[0,2.32]],32);
  tube(walls,walnut,0,.13,0,2.09,2.11,.26,32);
  tube(walls,honey,0,.288,0,2.105,2.09,.078,32);
  tube(walls,walnut,0,2.195,0,2.225,2.095,.198,32);
  tube(walls,cedar,0,2.32,0,2.409,2.213,.14,36);
  for(let i=0;i<18;i++){
    const a=i*TAU/18;
    const w=group(walls,2.049*sin(a),2.095,2.049*cos(a)); w.rotation.y=a;
    block(w,honey,0,0,.09,.121,.27,.36).rotation.x=.58;
  }
  roof(g,0,2.404,0,1,.805);
  const chimney=group(g,-1.236,3.466,-.265);
  chimney.rotation.z=.047;
  block(chimney,0xe2ab73,0,0,0,.444,1.42,.445);
  for(let i=0;i<4;i++) block(chimney,i%2?0xc67349:0xd78c55,(i%2-.5)*.175,.184+i*.131,.226,.209,.114,.025);
  block(chimney,walnut,0,.626,0,.517,.092,.539);
  block(chimney,0xd25b36,0,.724,0,.625,.139,.604);
  block(chimney,slate,0,.797,0,.4,.017,.4);
  const entrance=group(g,0,.127,1.601);
  door(entrance,teal,1.13);
  for(let j=0;j<2;j++){
    const m=tube(g,j?honey:cedar,0,j?.168:.062,j?1.757:1.84,j?.824:.968,j?.845:.99,.119,20);
    m.scale.z=.513;
  }
  for(const sign of [-1,1]) {
    const a=sign*.807;
    const w=group(g,2.019*sin(a),1.346,1.615*cos(a));
    w.rotation.y=Math.atan(.8*Math.tan(a));
    windowPane(w,.347);
    for (const s of [-1,1]){
      const sh=group(w,s*.54,0,.02); sh.rotation.y=s*.245;
      block(sh,pine,0,0,0,.236,.616,.087);
      for(let i=-2;i<=2;i++) block(sh,teal,0,i*.108,.064,.211,.083,.061).rotation.x=.27;
    }
    block(w,cedar,0,-.57,.107,.94,.23,.285);
    block(w,honey,0,-.472,.116,1.012,.066,.348);
    for(let i=0;i<5;i++){
      const x=(i-2)*.183;
      bulb(w,i%2?lime:green,x,-.383,.169,.155,.117,.132,6);
      blossom(w,x,-.349+.059*sin(i*5),.281,.112,[milk,0xff7274,mango][i%3],-.56,x);
    }
    const pot=group(g,sign*.93,0,1.687);
    tube(pot,0xcc6244,0,.202,0,.235,.165,.393);
    tube(pot,0xec8651,0,.378,0,.262,.256,.098);
    for(let i=-1;i<=1;i++){
      bulb(pot,i?green:lime,i*.115,.459,0,.12,.173,.113).rotation.z=-i*.642;
      blossom(pot,i*.139,i?.568:.683,.056,.124,i?mango:milk,-.35,i*.603);
    }
    const side=group(g,sign*2.019,1.258,0);
    side.rotation.y=sign*Math.PI/2; windowPane(side,.31);
  }
  const lamp=group(g,0,2.081,1.878);
  tube(lamp,walnut,0,.12,0,.065,.065,.246);
  bulb(lamp,0xffc638,0,-.008,0,.133,.129,.133);
  tube(lamp,slate,0,.094,0,.07,.168,.112);
  tube(lamp,walnut,0,-.123,0,.091,.047,.058);
  return g;
}

export function windmill() {
  const g=new T.Group();
  lathe(g,ivory,[[0,.014],[1.158,.014],[1.14,.39],[.824,4.677],[.876,4.93],[0,4.93]],22);
  tube(g,walnut,0,.187,0,1.174,1.212,.361,22);
  tube(g,honey,0,.396,0,1.177,1.182,.088,22);
  tube(g,cedar,0,4.689,0,.94,.875,.156,22);
  tube(g,walnut,0,4.847,0,1.152,.937,.183,22);
  roof(g,0,4.976,0,.546,1,5);
  door(group(g,0,.044,1.069),teal,.835);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    const win=group(g,.972*sin(a),2.273,.972*cos(a)); win.rotation.y=a;
    windowPane(win,.204);
  }
  const balcony=group(g,0,2.865,0);
  tube(balcony,cedar,0,0,0,1.209,1.137,.131,18);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    pole(balcony,walnut,[.922*cos(a),-.283,.922*sin(a)],[1.108*cos(a),-.04,1.108*sin(a)],.057);
    tube(balcony,honey,1.114*cos(a),.235,1.114*sin(a),.043,.056,.473,6);
    pole(balcony,walnut,[1.113*cos(a),.44,1.113*sin(a)],[1.113*cos(a+TAU/12),.44,1.113*sin(a+TAU/12)],.044);
  }
  const fan=group(g,0,4.237,1.345);
  fan.name='rotor'; fan.rotation.z=.71;
  front(g,walnut,0,4.237,1.08,.138,.76);
  for (let i=0;i<4;i++){
    const sail=group(fan); sail.rotation.z=i*Math.PI*.5;
    block(sail,walnut,0,1.101,0,.106,2.188,.084);
    for(let j=0;j<5;j++){
      const w=.334+.055*j,y=.663+.326*j;
      block(sail,j===3?teal:milk,w*.51,y,-.048,w,.337,.044);
      block(sail,honey,w*.51,y+.158,.01,w+.144,.04,.067);
    }
    pole(sail,cedar,[.275,.505,.02],[.581,2.175,.02],.041,.044);
  }
  front(fan,cedar,0,0,.047,.237,.214);
  front(fan,mango,0,0,.173,.145,.092);
  bulb(fan,honey,0,0,.23,.08);
  return g;
}

// A small tree atlas. A few tiers of lobes recall the rounded silhouettes of
// fruit and blossom trees even at phone scale.
export function tree(type=0){
  const g=new T.Group();
  pole(g,walnut,[0,.015,0],[.085,1.37,-.06],.325,.21,9);
  pole(g,walnut,[.085,1.345,-.06],[-.104,3.578,.089],.219,.124);
  for(let i=0;i<4;i++) {
    const a=i*1.63+.274;
    pole(g,walnut,[.515*sin(a),.041,.515*cos(a)],[0,.614,0],.053,.196);
  }
  if(type===2){
    for(let i=0;i<3;i++){
      const r=1.605-i*.296;
      const base=1.01+i*1.045;
      const height=i===2?2.028:2.361;
      const tier=lathe(g,[0x327863,0x419260,0x69ad57][i],
        [[0,base],[r*.83,base],[r,base+.132],[r*.987,base+.267],[r*.735,base+.684],[r*.322,base+height-.431],[r*.12,base+height-.06],[0,base+height]],12);
      tier.rotation.y=i*.345;
      for(let j=0;j<6;j++){
        const a=(j+i*.49)*TAU/6;
        const m=bulb(g,[0x368168,0x46985e,0x74b858][i],sin(a)*r*.767,base+.315,cos(a)*r*.767,r*.319,.382,r*.276,6);
        m.rotation.order='YXZ'; m.rotation.y=a; m.rotation.x=-.35;
      }
    }
    return g;
  }
  const colors=type===1?
    [0xc26183,0xe98099,0xfa98aa,0xffb4bd,0xffc6c6]:
    [0x3b863f,0x599f36,0x72b339,0x91c43b,0xafd751];
  for(let i=0;i<4;i++){
    const a=i*TAU/4+.585, tx=sin(a),tz=cos(a);
    pole(g,walnut,[.037,1.494+i*.154,0],[.681*tx,2.27+i*.083,.681*tz],.166,.113);
    pole(g,walnut,[.667*tx,2.244+i*.083,.667*tz],[1.013*tx,3.101,1.013*tz],.125,.063);
  }
  bulb(g,colors[0],0,3.055,0,1.473,1.016,1.435,10);
  for(let i=0;i<7;i++) {
    const a=i*TAU/7-.196;
    const x=sin(a), z=cos(a);
    const y=3.171+.246*sin(i*3.816);
    const m=bulb(g,colors[i%2+1],1.027*x,y,1.027*z,.952,.944+.115*sin(i),.88,9);
    m.rotation.set(.22*z,a,-x*.274);
    if (type===1) {
      blossom(g,1.884*x,y+.045,1.884*z,.18,i%2?0xffedda:0xffccd7,-.11,a);
    } else {
      const apple=group(g,1.679*x,y-.525,1.679*z);
      apple.rotation.y=a;
      bulb(apple,i%2?0xff5934:0xe93628,0,0,0,.166,.178,.163,7);
      pole(apple,walnut,[0,.105,0],[.046,.253,0],.018);
      bulb(apple,lime,.113,.206,0,.102,.047,.062,6).rotation.z=.416;
      bulb(apple,0xffba81,-.067,.074,.119,.027,.041,.017,5);
    }
  }
  for(let i=0;i<5;i++){
    const a=i*TAU/5+.338;
    const x=sin(a), z=cos(a);
    const y=3.986+.142*sin(i*3.1+1);
    bulb(g,colors[2+(i%2)],.724*x,y,.724*z,.905,.783,.804,9).rotation.y=a;
    if(type===1) blossom(g,1.349*x,y+.518,1.349*z,.16,milk,-.595,a);
    else bulb(g,0xff5730,1.500*x,y-.189,1.5*z,.152,.159,.14,7);
  }
  bulb(g,colors[4],-.057,4.421,.103,1.014,.701,.841,9);
  return g;
}

export function fence(){
  const g=new T.Group();
  for(const s of [-1,1]){
    const p=group(g,s*1.365,.02,0);
    p.rotation.z=s*.036;
    block(p,cedar,0,.447,0,.207,.91,.214);
    block(p,honey,0,.898,0,.253,.105,.251);
    tube(p,0xffbc69,0,.972,0,.082,.181,.067,4).rotation.y=Math.PI/4;
    for(const y of [.287,.675]){
      front(p,walnut,0,y,.114,.034,.033,7);
      front(p,walnut,0,y,-.114,.034,.033,7);
    }
  }
  for(const y of [.302,.688]) {
    block(g,0xd98d4c,0,y,0,2.682,.139,.134);
    block(g,0xefac5c,0,y+.062,0,2.676,.033,.137);
  }
  return g;
}

export function nest(index=0){
  const g=new T.Group();
  bulb(g,0xbc713a,0,.065,0,.633,.073,.622,13);
  for(let i=0;i<3;i++){
    const a=ring(g,[walnut,0xd69043,0xeab452][i],0,.073+.072*i,0,.59+.038*i,.062,16);
    a.rotation.set(Math.PI*.5+sin(i*2.1)*.053,0,i*.621);
    a.scale.y=.950;
  }
  for(let i=0;i<17;i++) {
    const a=i*TAU/17+.095;
    const leaf=group(g,sin(a)*.645,.126,cos(a)*.645);
    leaf.rotation.y=a;
    const m=bulb(leaf,[0x6ca835,0xaac934,0x4fa550,0xd4dc47][i%4],0,0,0,.147,.074,.279,7);
    m.rotation.set(-.316-.234*sin(i*2.36),.428,.17);
    const weave=bulb(leaf,i%2?honey:0xf4c76b,0,.064,.057,.159,.032,.037,6);
    weave.rotation.z=.413; weave.rotation.y=.151;
  }
  for(const [a,b] of [[.176,.102],[-.913,.134],[1.615,.113],[-2.411,.109],[2.706,.099]]){
    blossom(g,.766*sin(a),.22,.766*cos(a),b,b>.11?(index===0?0xff8451:0xaa98fc):milk,-.998,a);
  }
  return g;
}

export function board(){
  const g=new T.Group();
  // Continuous concave deck with two upturned kicks.
  const pts=[],ix=[],uv=[];
  const rims=[[-.754,.044,.288],[-.73,.178,.273],[-.656,.265,.241],[-.503,.299,.202],[0,.302,.199],[.493,.294,.202],[.649,.26,.253],[.725,.179,.281],[.756,.048,.297]];
  for(const [z,w,y] of rims) for(const x of [-w,w]) {
    pts.push(x,y,z); uv.push(x,w);
  }
  for(let i=0;i<rims.length-1;i++){
    const j=i*2;
    ix.push(j,j+2,j+1,j+1,j+2,j+3);
  }
  const deck=new T.BufferGeometry();
  deck.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  deck.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  deck.setIndex(ix);deck.computeVertexNormals();
  mesh(g,deck,pine);
  for(let i=0;i<rims.length-1;i++){
    const [z,w,y]=rims[i], [z1,w1,y1]=rims[i+1];
    for(const s of [-1,1]) pole(g,mango,[s*w,y-.018,z],[s*w1,y1-.018,z1],.023,.023,6);
    const trim=block(g,0xef6d3e,0,(y+y1)*.5-.031,(z+z1)*.5,w+w1,.055,Math.hypot(z1-z,y1-y)+.016);
    trim.rotation.x=-Math.atan2(y1-y,z1-z);
  }
  for(const sign of [-1,1]){
    const z=sign*.443;
    pole(g,slate,[-.326,.091,z],[.326,.091,z],.032);
    block(g,slate,0,.139,z,.17,.089,.11);
    for(const s of [-1,1]){
      tube(g,0xf15632,s*.291,.088,z,.088,.088,.118,12).rotation.z=Math.PI*.5;
      tube(g,ivory,s*.347,.088,z,.049,.049,.025,10).rotation.z=Math.PI*.5;
      tube(g,slate,s*.362,.088,z,.026,.026,.011,8).rotation.z=Math.PI*.5;
    }
    block(g,teal,0,.209,z,.554,.01,.051);
  }
  blossom(g,0,.203,0,.15,milk,-Math.PI/2,0);
  return g;
}
export function ball(){
  const g=new T.Group();
  const panels=[0xff7555,milk,0x4bbeca,milk,0xffb531,milk,0x82cb79,milk];
  for(let i=0;i<8;i++){
    const m=mesh(g,geo('panel',()=>new T.SphereGeometry(.325,4,12,0,TAU/8)),panels[i]);
    m.rotation.y=i*TAU/8;
  }
  for(const s of [-1,1]) bulb(g,s<0?0xffad28:0xff634b,0,.314*s,0,.102,.019,.102,12);
  return g;
}
export function berry(){
  const g=new T.Group();
  lathe(g,0xf13e47,[[0,.002],[.045,.009],[.092,.054],[.138,.128],[.163,.215],[.159,.271],[.134,.315],[.093,.33],[0,.32]],12);
  for(let j=0;j<3;j++){
    const k=6+2*j;
    for(let i=0;i<k;i++){
      const a=i*TAU/k+.268*j;
      const radius=[.112,.154,.158][j];
      const seed=bulb(g,0xffdb75,sin(a)*radius,.088+.087*j,cos(a)*radius,.009,.016,.008,5);
      seed.rotation.order='YXZ'; seed.rotation.y=a; seed.rotation.x=.5-.322*j;
    }
  }
  for(let j=0;j<5;j++) {
    const a=j*TAU/5;
    const leaf=bulb(g,j%2?green:0x99c132,sin(a)*.073,.33,cos(a)*.073,.046,.024,.09,6);
    leaf.rotation.order='YXZ'; leaf.rotation.y=a;leaf.rotation.x=.276;
  }
  pole(g,green,[0,.314,0],[.032,.41,0],.016,.019,6);
  return g;
}

export function gate(){
  const g=new T.Group();
  for(const s of [-1,1]){
    const post=group(g,s*1.662,0,0);
    tube(post,cedar,0,1.184,0,.09,.124,2.368);
    tube(post,walnut,0,.154,0,.158,.184,.307,8);
    tube(post,honey,0,.32,0,.17,.17,.09,8);
    tube(post,honey,0,2.335,0,.137,.143,.165,8);
    bulb(post,mango,0,2.477,0,.137,.138,.137);
    for(let i=0;i<3;i++) tube(post,ivory,0,1.481+i*.177,0,.117,.119,.083,10);
    pole(post,walnut,[0,1.879,0],[-s*.415,2.282,0],.044);
  }
  block(g,walnut,0,2.31,0,3.525,.187,.134);
  block(g,honey,0,2.409,0,3.503,.06,.143);
  for(let i=0;i<22;i++){
    const x=(i-10.5)*.14;
    for(let j=0;j<2;j++){
      block(g,(i+j)%2?pine:milk,x,2.158+j*.14,.018,.14,.14,.134);
    }
  }
  for(let i=0;i<11;i++){
    const x=(i-5)*.276;
    const colors=[0xee6747,mango,teal,milk];
    const pennant=tube(g,colors[i%4],x,1.981,0,.159,.005,.252,3);
    pennant.scale.z=.11;
  }
  front(g,cedar,0,2.29,.071,.32,.174,20);
  front(g,mango,0,2.29,.177,.267,.094,20);
  front(g,0xe65939,0,2.29,.206,.223,.05,20);
  blossom(g,0,2.29,.247,.176,milk,0);
  return g;
}
