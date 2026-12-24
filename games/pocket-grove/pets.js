import * as T from 'three';

const {sin, cos, PI, max, min, abs, pow, sqrt} = Math;
const tau = 2 * PI;
const unit = n => min(1,max(0,n));
const mix = (a,b,u) => a + (b-a)*u;
const smooth = (a,b,v) => {const u = unit((v-a)/(b-a)); return u*u*(3-2*u)};
const cream = 0xfff3d4, ink = 0x392338, blush = 0xff887f, gold = 0xffbc39;
const palettes = [
  {coat:0xff9c43, light:0xffc865, shade:0xdb592c, line:0xe77728, petal:0xff6453, pad:0xffb196},
  {coat:0x75dbfa, light:0xb9f7ff, shade:0x3186db, line:0x36aedb, petal:0x9a68ed, pad:0xffb5d8},
  {coat:0xb698ff, light:0xe6c8ff, shade:0x8052c8, line:0x9765d7, petal:0xff62a5, pad:0xffb6ce},
  {coat:0xc5e566, light:0xf4f595, shade:0x5eab52, line:0x85bd45, petal:0xff8531, pad:0xffb977}
];
const fur = new T.MeshStandardMaterial({vertexColors:true, roughness:.77});
const glossy = new T.MeshStandardMaterial({vertexColors:true, roughness:.32});
const colors = new Map();
function color(c) {
  if (c && c.isColor) return c;
  if(!colors.has(c)) colors.set(c,new T.Color(c));
  return colors.get(c);
}
function blend(a,b,t) {
  if (t<=0) return a;
  if (t>=1) return b;
  return color(a).clone().lerp(color(b),t);
}
function joint(parent,x=0,y=0,z=0) {
  const g = new T.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}

// One indexed, vertex-colored mesh per moving part. The smooth shapes share
// vertices along their meridians, including the back seam and the two poles.
class Part {
  constructor(){ this.p=[]; this.c=[]; this.i=[]; }
  point(x,y,z,c) {
    const rgb = color(c);
    this.p.push(x,y,z); this.c.push(rgb.r,rgb.g,rgb.b);
  }
  oval(x,y,z,rx,ry,rz,paint,roll=0,yaw=0,pitch=0,shape=null,m=13,n=9) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));
    const v = new T.Vector3(), start = this.p.length/3;
    for(let j=0;j<=n;j++){
      let a=(j/n-.5)*PI, r=cos(a), h=sin(a);
      for(let i=0;i<(j===0 || j===n ? 1 : m);i++){
        let b=tau*i/m, u=sin(b)*r, w=cos(b)*r;
        v.set(u,h,w);
        if (shape) shape(v);
        const c = typeof paint==='function' ? paint(v.x,v.y,v.z) : paint;
        v.set(v.x*rx,v.y*ry,v.z*rz).applyQuaternion(q);
        this.point(x+v.x,y+v.y,z+v.z,c);
      }
    }
    for(let j=0;j<n;j++){
      const s = start+1+(j-1)*m;
      for(let i=0;i<m;i++){
        const k=(i+1)%m;
        if(j===0) this.i.push(start,s+m+k,s+m+i);
        else if(j===n-1) this.i.push(s+i,s+k,s+m);
        else this.i.push(s+i,s+k,s+m+i, s+k,s+m+k,s+m+i);
      }
    }
    return this;
  }
  line(path,r,c,round=true) {
    const curve = new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    const tube = new T.TubeGeometry(curve,(path.length-1)*4,r,7,false);
    const start=this.p.length/3;
    for (const x of tube.attributes.position.array) this.p.push(x);
    for(let i=0;i<tube.attributes.position.count;i++) this.c.push(color(c).r,color(c).g,color(c).b);
    for(const i of tube.index.array) this.i.push(start+i);
    if (round) for(const p of [path[0],path[path.length-1]]) this.oval(...p,r,r,r,c,0,0,0,null,7,5);
    tube.dispose();
    return this;
  }
  add(parent,material=fur) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    geo.setIndex(this.i);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo,material);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
const leaf = v => {v.x*=1-.33*v.y; v.z*=1-.25*v.y;};
const pointed = v=>{v.x*=.92-.56*v.y; v.z*=1-.41*v.y;};
const round = v=>{const t=1-.10*v.y;v.x*=t; v.z*=t;};
function daisy(b,x,y,z,r,c,angle=0) {
  for(let i=0;i<5;i++){
    const a=i*tau/5+angle;
    b.oval(x+sin(a)*r*.58,y+cos(a)*r*.58,z,r*.336,r*.48,.25*r,c,-a,0,0,null,10,6);
  }
  b.oval(x,y,z+.17*r,r*.39,r*.39,.235*r,gold);
}

export function makeEgg(index=0) {
  const p=palettes[index%4], root=new T.Group(), egg=new Part();
  // The rounded shell narrows toward the top like a real egg.
  const shell=(x,y,z)=>{
    const arc = Math.cos(8*Math.atan2(x,z));
    const band = y + .055*arc;
    let c=blend(p.line,p.coat,smooth(-.97,-.34,y));
    c=blend(c,p.light,smooth(-.455,-.398,band));
    c=blend(c,cream,smooth(-.32,-.25,band));
    return c;
  };
  egg.oval(0,.594,0,.476,.594,.476,shell,0,0,0,v=>{
    // Follow the scallops with the shell's latitude rings to keep the paint tidy.
    const h=v.y, weight=smooth(-.82,-.51,h)*smooth(.08,-.23,h);
    v.y-=weight*.055*cos(8*Math.atan2(v.x,v.z));
    const radius=(1-.17*v.y)*(weight>0?sqrt((1-v.y*v.y)/(1-h*h)):1);
    v.x*=radius; v.z*=radius;
  },72,40);
  // Points on the shell are positioned on the surface, including pitched spots
  // near the crown. The appliqué petals are actual geometry, visible in profile.
  function badge(theta,h,s,paint,flower=false){
    const r=.476*sqrt(1-h*h)*(1-.17*h), y=.594*(1+h);
    const slope = .476/.594*(.17*sqrt(1-h*h) + h*(1-.17*h)/sqrt(1-h*h));
    const tilt=-Math.atan(slope);
    const x=sin(theta)*r, z=cos(theta)*r;
    if (!flower) egg.oval(x,y,z,s,s,.013,paint,0,theta,tilt,null,10,6);
    else {
      const b=new Part(); daisy(b,0,0,0,s,paint,theta+.35);
      const q=new T.Quaternion().setFromEuler(new T.Euler(tilt,theta,0,'YXZ'));
      const v=new T.Vector3(), start=egg.p.length/3;
      for(let i=0;i<b.p.length;i+=3) {
        v.fromArray(b.p,i).applyQuaternion(q);
        egg.p.push(x+v.x,y+v.y,z+v.z);
        egg.c.push(b.c[i],b.c[i+1],b.c[i+2]);
      }
      for (const i of b.i) egg.i.push(start+i);
    }
  }
  for (let i=0;i<4;i++){
    const a=i*PI/2;
    badge(a,.105,.164,p.coat,true);
    badge(a+.63,.358,.054,p.light);
    badge(a+.885,.028,.075,p.coat);
    badge(a+.52,-.115,.028,gold);
    badge(a+.03,.594,.061,p.coat);
    badge(a+.35,.713,.025,p.line);
    badge(a-.41,.42,.027,p.line);
    badge(a+.9,.746,.042,p.light);
    for(let j=0;j<3;j++) badge(a+j*PI/6,-.66,.028,cream);
  }
  egg.oval(0,1.145,0,.14,.072,.12,p.coat);
  egg.oval(0,1.197,0,.036,.088,.039,0x52a233);
  egg.oval(-.116,1.269,0,.096,.179,.049,0x79cc38,.97,-.25,-.25,leaf);
  egg.oval(.089,1.296,.007,.087,.171,.045,0xaadb37,-.73,.26,-.29,leaf);
  egg.add(root);
  return root;
}

function makeEar(head,side,index,p) {
  const ear=joint(head,side*.254,.235,-.014), b=new Part();
  if (index===1){
    // Two long, rounded ears with contrasting tips.
    const ears=(x,y)=>blend(p.coat,p.shade,smooth(.46,.65,y+.25*x*side));
    b.oval(0,.154,0,.115,.291,.096,ears,0,0,0,round,18,16);
    b.oval(0,.168,.059,.074,.206,.048,p.pad);
    b.oval(side*.003,.319,.095,.04,.029,.014,cream);
  } else if(index===0) {
    b.oval(0,.089,0,.184,.246,.144,(x,y)=>blend(p.coat,p.shade,smooth(.51,.69,y)),0,0,0,pointed,20,15);
    b.oval(0,.10,.085,.124,.166,.069,p.pad,0,0,0,pointed,16,10);
    b.oval(-side*.033,.032,.13,.082,.074,.035,cream,-side*.57,0,0,pointed);
  } else {
    b.oval(0,.116,0,.17,.188,.124,p.line);
    b.oval(0,.127,.061,.119,.121,.091,p.pad);
    b.oval(0,.104,.098,.105,.084,.054,p.light);
  }
  b.add(ear);
  return ear;
}

function makeTail(parent,index,p) {
  const tail=joint(parent,0,.239,-.17), b=new Part();
  if(index===1) {
    b.oval(0,.11,-.19,.128,.137,.257,p.line,0,0,.42);
    for (let side of [-1,1]) {
      b.oval(side*.105,.26,-.406,.111,.244,.069,
        (x,y)=>blend(p.coat,p.light,smooth(-.1,.8,y)),-side*.81,0,-.63,round);
    }
    b.oval(0,.229,-.329,.072,.155,.057,cream,0,0,-.48);
  } else if(index===3) {
    b.oval(0,.09,-.212,.168,.168,.168,p.light);
    b.oval(.016,.17,-.301,.117,.147,.13,cream);
  } else {
    const tailPaint=(x,y,z)=>{
      let c=index===0?p.coat:p.shade;
      if(index===2) c=blend(p.shade,p.coat,smooth(-.3,.4,cos(y*12)));
      return blend(c,cream,smooth(.32,.45,y+.11*cos(5*Math.atan2(x,z))));
    };
    b.oval(0,.074,-.196,.152,.159,.249,p.line,0,0,.21);
    b.oval(0,.291,-.436,.194,.404,.211,tailPaint,0,0,-.516,
      v=>{v.x*=1-.256*v.y;v.z*=1-.256*v.y;v.z+=.49*v.y*v.y},22,19);
    b.oval(0,.57,-.518,.11,.161,.091,cream,0,0,.317,pointed);
    b.oval(.044,.507,-.588,.088,.134,.079,cream,-.33,0,-.5,pointed);
  }
  b.add(tail);
  return tail;
}

function makeFace(head,index,p) {
  const b=new Part();
  const facePaint=(x,y,z)=>{
    // Warm cheeks rise around the muzzle on either side.
    const lip = -.206 + .146*Math.cos(x*4.76) + .098*smooth(.44,.8,abs(x));
    let c=blend(p.coat,p.light,smooth(.4,.96,y)*.48);
    c=blend(c,cream,smooth(lip+.05,lip-.066,y)*smooth(-.01,.45,z));
    if(index===2) c=blend(c,p.line,smooth(.52,.9,z)*smooth(-.18,.08,y)*smooth(.44,.15,y));
    return c;
  };
  b.oval(0,0,0,.487,.398,.409,facePaint,0,0,0,v=>{
    const t=(1-.091*v.y)*(1+.06*(1-v.y*v.y));
    v.x*=t;v.z*=1-.055*v.y;
  },48,32);
  for(let side of [-1,1]) {
    b.oval(side*.322,-.048,.312,.079,.043,.021,blush,side*.07,side*.665,.11);
    b.oval(side*.302,-.033,.334,.018,.008,.008,0xffcfb1,0,side*.65);
    b.oval(side*.19,.196,.329,.052,.024,.018,p.light,side*.24,side*.363,-.52);
    if(index===1) {
      // Fan-shaped cheek gills.
      for(let j=0;j<3;j++) {
        b.oval(side*(.463+.017*j),.01-j*.076,-.021,.072,.161-j*.009,.091,
          j===1?p.line:p.light,side*(-.99-.388*j),0,0,leaf);
      }
    } else if(index===0){
      b.oval(side*.444,-.092,.054,.099,.134,.114,p.coat,-side*1.29,0,0,pointed);
      b.oval(side*.404,-.161,.068,.07,.123,.098,cream,-side*1.44,0,0,pointed);
    }
  }
  // A soft muzzle, button nose, and a tiny two-lobed smile.
  for(let side of [-1,1]){
    b.oval(side*.051,-.063,.394,.088,.074,.039,cream);
    b.line([[0,-.067,.434],[side*.039,-.094,.433],[side*.077,-.075,.433]],.011,ink);
  }
  b.oval(0,-.039,.423,.038,.028,.021,index===1?0xab5374:ink,0,0,0,v=>{v.x*=1+.25*v.y});
  b.oval(-.01,-.03,.445,.011,.005,.003,0xffc7ae);
  // Two swept wisps and a small forehead blaze.
  b.oval(-.067,.36,.067,.079,.137,.077,p.light,.957,0,.02,pointed);
  b.oval(.037,.371,.058,.074,.099,.064,p.coat,-.72,0,-.21,pointed);
  for (let j=-1;j<=1;j++) {
    b.oval(.058*j,.283-.027*abs(j),.273+.024*abs(j),.022,.04,.014,
      j===0?cream:p.light,-.287*j,.143*j,-.832,leaf);
  }
  b.add(head);
  const open=joint(head,0,.049,.373), eyes=new Part(), lids=new Part();
  for(let side of [-1,1]){
    const x=side*.204;
    eyes.oval(x,0,0,.069,.092,.039,ink,0,side*.346,-.12,null,19,13);
    eyes.oval(x,-.029,.018,.052,.048,.026,index===1?0x235485:0x713c36,0,side*.346);
    eyes.oval(x-.015,.031,.041+side*.008,.023,.026,.008,0xffffff,0,side*.346);
    eyes.oval(x+.026,-.031,.046-side*.008,.011,.012,.006,0xfff3ca,0,side*.346);
    lids.line([[x-side*.056,-.012,.017],[x,.02,.004],[x+side*.05,-.009,-.016]],.013,ink);
  }
  eyes.add(open,glossy);
  const closed=joint(head,0,.045,.391);
  lids.add(closed);
  const tongue=new Part().oval(0,-.109,.421,.038,.045,.01,0x953f51)
    .oval(0,-.129,.431,.028,.02,.008,0xff8188).add(head);
  return {open, closed, tongue};
}

export function makePet(index=0) {
  const root=new T.Group(), body=joint(root), head=joint(body,0,.763,.037);
  const p=palettes[index%4], coat=new Part(), phase=index*2.121;
  const arms=[], feet=[], ears=[];
  coat.oval(0,.346,-.017,.323,.33,.284,(x,y,z)=>blend(p.coat,cream,
    smooth(.52,.736,z-.19*y)),0,0,0,round,26,16);
  // Soft ruff below the chin.
  coat.oval(0,.513,.069,.298,.131,.232,p.light);
  for(let i=-1;i<=1;i++) coat.oval(.135*i,.483+.03*abs(i),.233-.03*abs(i),.104,.123,.068,
    cream,.47*i,0,0,v=>{v.x*=1+.22*v.y});
  coat.add(body);
  const tail=makeTail(body,index,p);
  for(let side of [-1,1]) {
    const foot=joint(body,.154*side,.102,.071);
    const limb=joint(body,.25*side,.421,.059);
    const sock=(x,y)=>blend(cream,p.coat,smooth(-.45,-.28,y));
    new Part().oval(0,-.098,.024,.095,.157,.105,sock,side*.29,0,-.27,round)
      .oval(.038*side,-.171,.098,.062,.06,.046,cream).add(limb);
    new Part().oval(0,0,0,.124,.102,.161,p.line,0,side*.12)
      .oval(0,-.005,.071,.118,.092,.114,cream,0,side*.12).add(foot);
    arms.push(limb); feet.push(foot);
    ears.push(makeEar(head,side,index,p));
  }
  const face=makeFace(head,index,p);
  const bloom=joint(head,-.294,.271,.191);
  const blossom=new Part();
  blossom.oval(.079,.058,-.011,.043,.103,.031,0x75bd4b,-.94,0,0,leaf);
  blossom.oval(-.115,-.043,-.023,.052,.099,.037,0x79c046,1.93,0,0,leaf);
  daisy(blossom,0,0,.021,.109,p.petal,.43);
  blossom.add(bloom);
  const sprout = joint(head,0,.375,-.053);
  new Part().oval(.062,.124,.007,.051,.149,.052,0x8ecb35,-.6,0,-.23,leaf)
    .oval(-.056,.093,0,.052,.123,.042,0x64af4b,.85,0,-.21,leaf)
    .oval(0,.075,0,.028,.093,.023,0x4d9c48).add(sprout);
  let run=0, step=phase, excited=0, sleepy=0, swim=0, sad=0, eat=0, ride=0, air=0, cuddle=0;
  function update(t,dt,pose='idle',speed=0,growth=0) {
    const g=unit(growth), sl=1-Math.exp(-13*dt);
    run=mix(run,pose==='run'?max(.27,unit(speed)):0,sl);
    excited=mix(excited,pose==='happy'?1:0,sl);
    sleepy=mix(sleepy,pose==='sleep'?1:0,sl*.61);
    swim=mix(swim,pose==='swim'?1:0,sl);
    sad=mix(sad,pose==='sad'?1:0,sl);
    eat=mix(eat,pose==='eat'?1:0,sl);
    ride=mix(ride,pose==='ride'?1:0,sl);
    air=mix(air,pose==='jump'?1:0,sl);
    cuddle=mix(cuddle,pose==='pet'?1:0,sl);
    step+=dt*(6+run*11+swim*4);
    const w=t+phase, breath=sin(w*3.41), stride=sin(step), idle=1-max(run,swim,sleepy,excited);
    const bounce=max(0,sin(t*9.4+phase))**1.5, chew=cos(w*13);
    const jump=excited*bounce;
    const squash=1-.19*sleepy+.013*breath+.034*run*abs(stride)+excited*(bounce*.12-.063)+.021*eat*chew;
    body.scale.set(1.5-squash*.5,squash,1.5-squash*.5);
    body.position.y=.067*abs(stride)*run+.223*jump+.024*swim*sin(w*5)+.017*cuddle;
    body.rotation.set(.095*run+.27*swim-.06*air,ride*.39,.065*run*stride+.082*ride*sin(3*w)+.05*jump);
    head.position.y=.772+.01*breath-.116*sleepy-.055*eat-.03*sad+.013*run*cos(step*2);
    head.rotation.set(-.27+.086*run+.029*sin(w*2.9)+.39*sleepy-.33*swim-.16*jump+.284*sad+
      eat*(.384-.129*chew)-.156*cuddle,
      .194*idle*sin(w*1.39)*cos(w*.83)-.305*ride+.151*cuddle*sin(w*6),
      .065*sin(w*2.04)*idle+.26*sleepy-.106*sad+.109*excited*stride+.127*cuddle*cos(w*5));
    const blink=unit((sin(w*1.868+.24*cos(w*3.19))-.983)*72);
    const happyEyes=cuddle>.32 || (excited>.4 && bounce>.084);
    face.open.visible=!(happyEyes || sleepy>.51 || blink>.83);
    face.open.scale.y=max(.03,1-blink-.61*sad-.67*sleepy);
    face.closed.visible=!face.open.visible;
    face.closed.scale.y=happyEyes?1:-.78;
    face.tongue.visible=excited>.23 || (eat>.24 && chew>.05) || run>.75;
    for(let j=0;j<2;j++) {
      const side=j*2-1, swing=side*stride, arm=arms[j], foot=feet[j], ear=ears[j];
      foot.position.y=.102+.096*max(0,swing)*run+.16*swim+.039*air;
      foot.position.z=.071+.166*side*cos(step)*run-.171*swim-.038*side*air;
      foot.rotation.x=-.48*run*swing+.67*swim+.29*air;
      arm.rotation.z=side*(.1+.062*sin(w*3.36+side)+.67*ride+.82*air+excited*(1.11+.41*sin(w*12))+
        swim*(.57+.69*side*stride)-.54*eat-.18*sleepy);
      arm.rotation.x=-.34+side*.843*run*cos(step)-eat*(.84+.074*chew)-.43*sleepy-.59*cuddle;
      const flick=pow(max(0,cos(t*2.357+side+phase)),36);
      ear.rotation.z=-side*((index===1 ? .413 : .335)+.046*breath+.17*flick+.544*sad+.366*sleepy+.111*run*swing+.178*cuddle);
      ear.rotation.x=-.171-.58*run-.57*swim-.24*jump+.069*sin(w*3.94+side)+.258*flick;
    }
    bloom.scale.setScalar(.64+.51*g);
    bloom.rotation.z=.17*sin(w*3.1);
    sprout.scale.setScalar(smooth(.12,.8,g));
    sprout.visible=g>.12;
    sprout.rotation.z=.25*sin(3*w)+.23*stride*run;
    tail.scale.setScalar(.89+.185*g);
    tail.rotation.set(.11*sin(w*4.07)+.35*run-.43*sleepy-.71*sad-.62*swim,
      (index===1?-.38:-.93)*(1-swim)+sin(w*(4.1+index*.13))*(.36-.281*sleepy)+.635*swim*stride,
      -.15+.231*sin(w*3.1)+.3*jump);
  }
  update(0,0);
  return {root,update};
}
