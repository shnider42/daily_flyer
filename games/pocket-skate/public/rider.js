import * as T from './three.module.js';

// All lengths are in metres. The nose points down -Z and the skater faces +X.
// Meshes are batched by bone. Switching riders only replaces the local rig.
export const riders = [
  {name:'Nico Cruz', style:'All-rounder', color:'#ffb719', pop:1, speed:1, balance:1},
  {name:'Mina Park', style:'Technical', color:'#48eadc', pop:1.04, speed:.94, balance:1.02},
  {name:'Jules Brooks', style:'Vert', color:'#ff5378', pop:1.08, speed:.98, balance:.94},
  {name:'Sol Vega', style:'Street', color:'#b699ff', pop:.96, speed:.96, balance:1.08},
  {name:'Kit Reed', style:'Downhill', color:'#f47237', pop:.95, speed:1.08, balance:.97}
];

const skins = [
  ['#c77743','#241925','#ffae00','#fff8e9','#202538','#333b55','#171a27','#30dbd1'],
  ['#ffd0a2','#242038','#16cabb','#152034','#3d4264','#54577c','#fff7ef','#ff4986'],
  ['#88422d','#281b28','#cf153d','#ff4262','#19233a','#253554','#141524','#fff3de'],
  ['#bd6a44','#341836','#aa77eb','#ce9bf4','#3b244f','#51366e','#e2dbfd','#dcff35'],
  ['#f6ab72','#c15326','#141428','#ea622a','#b98a54','#d5aa72','#211a28','#f76a30']
];
const ink='#141320', paper='#fffbee', steel='#9ea3b3', tau=Math.PI*2;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
const down=V(0,-1,0), up=V(0,1,0), xAxis=V(1), zAxis=V(0,0,1);
const {sin,cos,abs,max,min,sqrt,PI}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));
const shirtOutline=[[1,-.63],[1,.63],[.69,.91],[.08,1],[-.73,.94],[-1,.67],[-1,-.67],[-.73,-.94],[.08,-1],[.69,-.91]];
const round=n=>Array.from({length:n},(_,i)=>[cos((i+.5)*tau/n)/cos(PI/n),sin((i+.5)*tau/n)/cos(PI/n)]);
const colorCache=new Map();
function color(c) {
  if (!colorCache.has(c)) colorCache.set(c,new T.Color(c));
  return colorCache.get(c);
}
function shade(c,s){return '#'+color(c).clone().multiplyScalar(s).getHexString()}

function build(root,material,draw) {
  const positions=[], colors=[];
  function face(c,a,b,d,...rest){
    const C=color(c);
    for(const p of [a,b,d]){ positions.push(...p); colors.push(C.r,C.g,C.b) }
    if (rest.length) face(c,a,d,...rest);
  }
  function rings(c,layers,n=10){
    const shape=Array.isArray(n)?n:round(n);
    const rows=layers.map(([y,w,d=w,dx=0,dz=0])=>shape.map(([u,v])=>[dx+u*w,y,dz+v*d]));
    rows.forEach((r,i)=>{
      const last=i===rows.length-1;
      const [y,,,x=0,z=0]=layers[i];
      const tint=Array.isArray(c)?c[max(i-1,0)]||c.at(-1):c;
      for(let k=0;k<r.length;k++){
        const l=(k+1)%r.length;
        if(i)face(tint,rows[i-1][k],r[k],r[l],rows[i-1][l]);
        if(i===0)face(tint,[x,y,z],r[k],r[l]);
        if(last)face(tint,[x,y,z],r[l],r[k]);
      }
    })
  }
  function box(c,x,y,z,w,h,d){
    rings(c,[[y-h/2,w/2,d/2,x,z],[y+h/2,w/2,d/2,x,z]],4)
  }
  function ball(c,x,y,z,w,h,d,n=8){
    rings(c,[[-1,.30],[-.54,.86],[.12,1],[.7,.76],[1,.27]].map(([v,f])=>[y+v*h,w*f,d*f,x,z]),n);
  }
  function strip(c,A,B,w,n=6){
    const a=V(...A),b=V(...B),q=Q().setFromUnitVectors(up,b.clone().sub(a).normalize());
    const dirs=round(n).map(([u,v])=>V(w*u,0,w*v).applyQuaternion(q));
    const end=(p,i)=>dirs[i%n].clone().add(p).toArray();
    for(let i=0;i<n;i++){
      face(c,end(a,i),end(b,i),end(b,i+1),end(a,i+1));
      face(c,A,end(a,i),end(a,i+1)); face(c,B,end(b,i+1),end(b,i))
    }
  }
  const patch=(c,x,pts)=>face(c,...pts.map(([z,y])=>[x,y,z]));
  draw({rings,face,patch,strip,box,ball});
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material); mesh.castShadow=true; root.add(mesh); return mesh;
}

// A little screen-printed skull with a lightning crack, used on the tee and deck.
function print(draw,base,highlight,scale=1){
  const stamp=(c,pts)=>draw(c,pts.map(([u,v])=>[u*scale*.001,v*scale*.001]));
  stamp(base,[[-120,8],[-96,70],[-64,92],[40,100],[89,69],[109,3],[82,-34],[57,-39],[37,-81],[-44,-79],[-64,-42],[-98,-27]]);
  stamp(base,[[64,68],[128,104],[95,54]]);
  stamp(base,[[-93,61],[-137,83],[-113,23]]);
  stamp(highlight,[[-85,31],[-17,5],[-52,-16],[-79,-7]]);
  stamp(highlight,[[78,30],[71,-8],[39,-17],[9,5]]);
  stamp(highlight,[[-3,-9],[10,-32],[-19,-32]]);
  for(let i=-1;i<=1;i++) stamp(highlight,[[i*19-3,-54],[i*19+5,-54],[i*19+6,-85],[i*19,-84]]);
  stamp(highlight,[[3,101],[29,101],[-9,67],[-14,73]]);
  stamp(highlight,[[-14,73],[15,73],[-30,29]]);
}

function deck(g,id){
  const {face,strip,box}=g, paint=riders[id].color, accent=skins[id][7];
  const profile=[[-.476,.061,.048],[-.454,.051,.089],[-.416,.035,.113],[-.32,0,.119],[.314,0,.119],[.406,.028,.113],[.448,.043,.085],[.466,.05,.05]];
  for(let j=1;j<profile.length;j++){
    const [a,h,w]=profile[j-1], [b,k,u]=profile[j];
    face('#262737',[-w,h,a],[-u,k,b],[u,k,b],[w,h,a]);
    face(paint,[-w,h-.017,a],[w,h-.017,a],[u,k-.017,b],[-u,k-.017,b]);
    for(const i of [-1,1]){
      face('#ffb765',[i*w,h,a],[i*u,k,b],[i*u,k-.011,b],[i*w,h-.011,a]);
      face(ink,[i*w,h-.011,a],[i*u,k-.011,b],[i*u,k-.017,b],[i*w,h-.017,a]);
    }
  }
  for(const [z,h,w] of [profile[0],profile.at(-1)]) box('#ffbc66',0,h-.009,z,w*2,.017,.004);
  let depth=-.0175;
  print((c,pts)=>{depth-=.00012;face(c,...pts.map(([u,v])=>[v,depth,u]))},ink,accent);
  for(const s of [-1,1]){
    const z=s*.275;
    box(ink,0,-.023,z,.083,.023,.09);
    box(steel,0,-.041,z,.055,.032,.04);
    strip('#777b89',[-.127,-.066,z],[.127,-.066,z],.013);
    strip('#c4c8ca',[-.08,-.063,z],[.08,-.063,z],.021);
    for(const i of [-1,1]){
      const w=i*.106;
      strip('#211c2c',[w-i*.018,-.066,z],[w+i*.018,-.066,z],.035,12);
      strip('#ffefd2',[w-i*.017,-.066,z],[w+i*.02,-.066,z],.034,12);
      strip(paint,[w+i*.02,-.066,z],[w+i*.021,-.066,z],.023,10);
      strip(ink,[w+i*.021,-.066,z],[w+i*.023,-.066,z],.011,8);
      for(const m of [-1,1])box(steel,.026*i,.0003,z+m*.027,.008,.001,.008);
    }
  }
  for(const [z,c] of [[.156,paint],[.178,paper],[-.18,accent]]){
    face(c,[-.118,.001,z],[.118,.001,z-.04],[.118,.001,z-.027],[-.118,.001,z+.013]);
  }
}

function torso(g,id){
  const {rings,patch,strip,ball,box}=g;
  const [skin,hair,shirt,under,pants,seam,shoe,accent]=skins[id], shadow=shade(shirt,.62);
  const hood=id===2||id===3;
  rings(pants,[[-.078,.104,.152],[.031,.129,.175],[.127,.111,.147]],shirtOutline);
  rings(skin,[[.41,.075,.078],[.59,.075,.078]]);
  if(id===1) rings(under,[[.002,.138,.17],[.149,.127,.163],[.264,.12,.176]],shirtOutline);
  rings([shade(under,.73),under],[[.018,.161,.222],[.03,.158,.219],[.069,.15,.209]],shirtOutline);
  rings([shadow,shirt,shade(shirt,.89),shirt,shirt,shirt,shade(shirt,.93)],[
    [id===1?.106:.042,.169,.218],[id===1?.123:.059,.165,.222],[.135,.141,.193],
    [.148,.151,.203],[.174,.155,.207],[.39,.155,.23],[.443,.107,.231],[.49,.070,.115]
  ],shirtOutline);
  rings([shadow,under],[[.475,.084,.107],[.494,.089,.104],[.508,.081,.092]]);
  if(hood){
    ball(shirt,-.125,.441,0,.103,.123,.194,9);
    ball(shadow,-.085,.478,0,.113,.052,.164);
    for(const s of [-1,1])strip(paper,[.096,.48,.057*s],[.165,.332,.057*s],.005);
  }
  for(const s of [-1,1]){
    let depth=.156;
    const draw=(c,pts)=>{depth+=.00016;patch(c,s*depth,pts.map(([u,v])=>[u,v+.282]))};
    if (id===0) {
      print(draw,ink,shirt,s===1?1:1.025);
      draw('#f0442d',[[-.126,-.075],[-.048,-.104],[.081,-.106]]);
      draw(accent,[[.1,-.045],[.124,.013],[.134,-.013]]);
      draw(accent,[[-.095,-.057],[-.111,-.046],[-.134,-.089]]);
    } else if (id===1){
      // Darts and speed stripes on the track jacket.
      draw(under,[[-.134,.082],[.128,.082],[.128,.017],[-.134,-.047]]);
      draw(paper,[[-.134,.036],[.128,.076],[.128,.06],[-.134,.016]]);
      draw(accent,[[-.134,-.009],[.125,.045],[.125,.029],[-.134,-.029]]);
    } else if(id===2){
      if(s===-1)print(draw,paper,shirt);
      else {
        draw(ink,[[-.115,.037],[.128,.037],[.086,-.049],[-.107,-.049]]);
        draw(paper,[[-.081,.017],[.075,.017],[-.004,-.03],[-.08,-.026]]);
      }
    } else if(id===3){
      draw(ink,[[-.108,.042],[.128,.042],[.017,-.089]]);
      draw(accent,[[-.084,.029],[.1,.029],[.006,-.063]]);
      draw(ink,[[-.023,.059],[.045,.06],[-.043,-.012]]);
      draw(ink,[[-.045,-.012],[.032,-.012],[-.029,-.079]]);
    } else{
      draw(under,[[-.128,.099],[-.032,.099],[.113,-.095],[.022,-.095]]);
      draw(under,[[.03,.099],[.128,.099],[-.011,-.095],[-.102,-.095]]);
      if(s>0)draw(ink,[[-.027,.099],[.031,.099],[.031,-.095],[-.027,-.095]]);
    }
  }
  if(id===0||id===4){
    for(const s of [-1,1]){
      strip('#f9eee3',[0,.492,s*.101],[.143,.419,s*.082],.005);
      strip('#f9eee3',[.143,.419,s*.082],[.162,.374,0],.005);
    }
    box(paper,.165,.377,0,.009,.023,.014);
  }
  if(id===1||id===4){
    // Diagonal crossbody strap and a short pouch across the back.
    strip(ink,[.158,.111,.133],[.163,.401,-.114],.022,4);
    strip(ink,[-.161,.113,.13],[-.164,.43,-.13],.024,4);
    box(ink,-.19,.237,.043,.088,.149,.204);
    box(accent,-.24,.268,.043,.01,.014,.135);
  }
}

function head(g,id){
  const {rings,patch,strip,box,ball,face}=g;
  const [skin,hair,shirt,under,pants,seam,shoe,accent]=skins[id], cap=id===0||id===4;
  const dark=shade(skin,.67), nose=shade(skin,.84);
  const faceShape=[[1,-.59],[1,.59],[.49,.96],[-.12,1],[-.7,.89],[-1,.46],[-1,-.46],[-.7,-.89],[-.12,-1],[.49,-.96]];
  rings([dark,skin,skin,skin,skin],[
    [-.137,.061,.059,.057],[-.114,.101,.082,.029],[-.048,.132,.12,.007],
    [.041,.139,.133],[.136,.108,.123],[.171,.056,.077]
  ],faceShape);
  for(const i of [-1,1]){
    ball(skin,-.004,-.024,i*.129,.033,.043,.019,7);
    ball(dark,.002,-.019,i*.143,.015,.028,.008,6);
    if (id!==4)ball(id===3?accent:paper,.003,-.053,i*.146,.012,.013,.008,6);
  }
  // Angular nose, smile, small lip shadow.
  const tip=[.172,-.044,0];
  face(nose,[.14,.003,0],tip,[.14,-.049,-.024]);
  face(skin,[.14,.003,0],[.14,-.049,.024],tip);
  face(dark,[.14,-.049,.024],[.14,-.049,-.024],tip);
  patch('#52212a',.138,[[-.047,-.064],[-.016,-.075],[.035,-.07],[.023,-.083],[-.032,-.081]]);
  patch(paper,.139,[[-.035,-.070],[-.007,-.076],[.024,-.073],[-.022,-.076]]);
  patch(dark,.135,[[-.02,-.091],[.024,-.091],[.012,-.096],[-.014,-.096]]);
  if(id===0||id===2){
    // Wraparound lenses, double highlights and colored temples.
    box(ink,.154,.023,0,.022,.022,.205);
    for(const i of [-1,1]){
      const lens=(c,x,pts)=>patch(c,x,pts.map(([z,y])=>[i*z,y]));
      lens(ink,.163,[[.006,.034],[.116,.044],[.107,-.013],[.086,-.036],[.025,-.029]]);
      lens('#203049',.164,[[.016,.024],[.107,.033],[.097,-.011],[.084,-.026],[.034,-.018]]);
      lens(id===0?'#477492':'#b53f7b',.165,[[.026,.023],[.103,.031],[.099,.01],[.034,-.004]]);
      lens('#cdfaf4',.166,[[.05,.026],[.064,.027],[.039,-.008]]);
      strip(ink,[.15,.035,i*.101],[-.03,.014,i*.137],.012,4);
      strip(shirt,[.119,.029,i*.115],[.08,.026,i*.122],.006,4);
    }
  }else{
    for(const i of [-1,1]){
      const eye=(c,x,pts)=>patch(c,x,pts.map(([z,y])=>[i*z,y]));
      eye(hair,.142,[[.019,.031],[.079,.049],[.086,.036],[.025,.018]]);
      eye(paper,.141,[[.027,.009],[.078,.014],[.072,-.014],[.03,-.015]]);
      eye(ink,.142,[[.032,.013],[.067,.016],[.062,-.017],[.038,-.015]]);
      eye(ink,.143,[[.026,.015],[.087,.023],[.081,.011],[.03,.006]]);
      box(paper,.145,.006,i*.043,.004,.008,.007);
      if(id===4)for(const z of [.044,.061,.074])box(dark,.141,-.036+sin(z*250)*.007,i*z,.003,.006,.006);
    }
  }
  // Shaped hairline, nape and sideburns.
  ball(hair,-.068,.051,0,.099,.131,.135);
  for(const s of [-1,1]){
    ball(hair,-.087,-.015,.076*s,.073,.08,.039);
    strip(hair,[.075,.076,s*.113],[.058,-.021,s*.121],.022,5);
  }
  if(cap){
    const cloth=id===0?'#18172b':'#f16529';
    const edge=id===0?'#302f4b':'#b73920';
    rings([ink,cloth,cloth,edge],[ [.046,.166,.151,-.009],[.062,.169,.156,-.009],
      [.137,.165,.156,-.011],[.202,.111,.113,-.016],[.223,.043,.044,-.017]
    ],12);
    ball(cloth,-.013,.223,0,.018,.012,.018,6);
    const dir=id===0?-1:1;
    for(const s of [-1,1]){
      strip(edge,[-.008,.215,0],[.118,.145,s*.093],.004);
      strip(edge,[.118,.145,s*.093],[.119,.066,s*.104],.004);
    }
    rings([ink,edge],[[.043,.093,.129,.197*dir],[.053,.1,.132,.197*dir],[.063,.091,.126,.197*dir]],10);
    if(id===0){
      patch(ink,.162,[[-.065,.057],[-.061,.102],[0,.131],[.061,.102],[.065,.057]]);
      box(edge,.164,.063,0,.01,.025,.139);
      box(shirt,.171,.063,-.047,.007,.026,.024);
      for(const z of [-.023,0,.023,.046])box(ink,.171,.063,z,.005,.01,.009);
    }else{
      patch(ink,.158,[[-.051,.094],[-.007,.178],[.057,.094]]);
    }
  } else if(id===1){
    ball(hair,-.032,.124,0,.19,.10,.15);
    for(const s of [-1,1]){
      strip(hair,[.096,.172,s*.056],[.157,.042,s*.093],.042,6);
      ball(hair,-.142,.049,s*.096,.076,.126,.073);
      ball(accent,-.173,.086,s*.144,.038,.049,.036);
      ball(hair,-.208,.074,s*.165,.08,.076,.072);
      strip(shirt,[.078,.133,s*.148],[.046,.057,s*.153],.011);
    }
  } else if(id===2){
    for(let i=0;i<13;i++){
      const a=i*tau/13;
      ball(hair,.146*cos(a)-.02,.129+sin(i*7)*.024,.14*sin(a),.067,.094,.058,6);
      ball('#372329',.093*cos(a)-.016,.198,.09*sin(a),.065,.063,.066,6);
    }
    ball(hair,-.03,.214,0,.105,.066,.095);
    rings(paper,[[.039,.146,.143],[.068,.157,.15]],12);
  } else {
    for(const s of [-1,1]){
      for(const x of [-.13,-.069,.023]){
        strip(hair,[x,.05,.124*s],[x-.024,-.16,.153*s],.035);
        strip(accent,[x-.024,-.147,.153*s],[x-.023,-.157,.153*s],.036);
      }
    }
    rings([shirt,accent,accent,accent],[[.042,.163,.154],[.059,.169,.158],[.124,.173,.161],
      [.202,.133,.113,-.066],[.236,.058,.05,-.126]],12);
    box(ink,.175,.093,-.015,.008,.051,.072);
    box(paper,.181,.093,-.015,.005,.012,.051);
  }
}

function arm(g,id,s,lower){
  const {rings,strip,ball,box}=g;
  const [skin,hair,shirt,under,pants,seam,shoe,accent]=skins[id];
  const sleeve=id===2?shirt:under;
  if(!lower){
    rings([sleeve,sleeve],[[ -.36,.055],[-.292,.074],[-.13,.078]],8);
    rings([shade(shirt,.75),shirt,shirt,shirt],[
      [-.259,.099],[-.235,.103],[-.052,.115],[.017,.096],[.041,.071],[.055,.038]
    ],10);
    if(id===1||id===2||id===4){
      for(const yy of [-.194,-.163])rings(id===2?paper:under,[[yy,.11],[yy+.015,.11]],10);
    } else {
      box(s<0?ink:accent,0,-.169,s*.107,.078,.037,.009);
      box(paper,0,-.167,s*.113,.054,.008,.004);
    }
  }else{
    const wrist=id===0||id===2?ink:accent;
    rings([shade(sleeve,.86),sleeve,shade(sleeve,.86),sleeve],[
      [-.251,.047],[-.206,.056],[-.188,.069],[-.176,.065],[-.024,.077]
    ],8);
    rings(s<0?wrist:sleeve,[[-.273,.041],[-.238,.05]],8);
    if(s<0)box(accent,.041,-.255,0,.013,.03,.039);
    ball(skin,0,-.303,0,.043,.057,.034);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.02;
      strip(skin,[x,-.319,0],[x-.012,-.371+.006*abs(i-2),-.01*s],.01,5);
    }
    strip(skin,[.032,-.282,-.017*s],[.051,-.325,-.026*s],.016);
  }
}
function pants(g,id,s,calf){
  const {rings,box,face}=g;
  const [a,b,c,d,cloth,seam]=skins[id],dark=shade(cloth,.62);
  if(!calf){
    rings([cloth,shade(cloth,.87),cloth,cloth],[
      [-.454,.078,.084],[-.37,.115,.099],[-.321,.122,.107],[-.147,.129,.113],[-.05,.105,.094],[.024,.091,.082]
    ],10);
    if(id!==2){
      box(seam,-.009,-.217,.113*s,.162,.163,.029);
      box(dark,-.009,-.162,.134*s,.165,.062,.019);
      box(seam,-.009,-.155,.138*s,.161,.056,.019);
      box(id===0?'#e58836':paper,-.055,-.15,.152*s,.039,.021,.007);
    }else{
      box(seam,-.018,-.173,s*.11,.07,.336,.015);
      box(paper,-.018,-.172,s*.12,.021,.336,.01);
    }
  }else{
    rings([dark,cloth,shade(cloth,.81),cloth,seam,cloth,cloth],[
      [-.397,.103,.085],[-.373,.112,.094],[-.324,.104,.095],[-.312,.113,.096],
      [-.283,.105,.094],[-.264,.106,.095],[-.066,.124,.104],[.062,.095,.089]
    ],10);
  }
}
function sneaker(g,id,s){
  const {rings,strip,box,face}=g;
  const [skin,hair,shirt,under,pants,seam,shoe,accent]=skins[id];
  const sole=id===1||id===3?ink:paper;
  const shape=[[1,.44],[.85,.94],[.61,1],[-.8,.9],[-1,.67],[-1,-.67],[-.8,-.9],[.61,-1],[.85,-.94],[1,-.44]];
  rings([ink,sole,shoe,shoe],[
    [-.082,.158,.077,.043],[-.071,.159,.078,.043],[-.044,.158,.077,.043],[-.011,.152,.075,.043],
    [.032,.097,.066,-.012]
  ],shape);
  const tab=id===4?'#ff7119':riders[id].color;
  for(const i of [-1,1]){
    face(sole,[-.086,-.011,.078*i],[.068,-.032,.078*i],[.105,-.012,.078*i],[-.086,.012,.078*i]);
    face(tab,[-.054,-.034,.079*i],[-.011,-.034,.079*i],[.024,.018,.079*i]);
  }
  box(tab,-.11,-.011,0,.009,.026,.092);
  for(let i=0;i<3;i++){
    const x=.086+.029*i,y=.033-.011*i;
    strip(sole,[x,y,-.047],[x+.005,y,.047],.005,4);
  }
}

// Two-segment inverse kinematics with a pole hint for knees and elbows.
function hinge(a,b,hint,lengthA,lengthB){
  const n=b.clone().sub(a), d=max(.001,n.length());
  n.divideScalar(d);
  const along=clamp((d*d+lengthA*lengthA-lengthB*lengthB)/2/d,0,lengthA);
  const out=sqrt(max(0,lengthA*lengthA-along*along));
  hint.addScaledVector(n,-hint.dot(n)).normalize();
  return a.clone().addScaledVector(n,along).addScaledVector(hint,out);
}
function segment(part,a,b,len){
  const delta=b.clone().sub(a);
  part.position.copy(a);
  part.scale.y=clamp(delta.length()/len,.15,2.5);
  part.quaternion.setFromUnitVectors(down,delta.normalize());
}
function at(part,x=0,y=0,z=0){return V(x,y,z).applyQuaternion(part.quaternion).add(part.position)}
function mix(a,b,f){return a.clone().lerp(b,f)}

function animate(r,p,t){
  const {body,face,board,limbs,buildScale}=r;
  const manual=p.manual, grind=p.grind, tr=p.trick;
  const air=!p.ground&&!grind&&!manual;
  const phase=clamp(p.phase||0,0,1), pulse=sin(phase*PI);
  const grab=air&&tr?.kind==='grab'?min(1,pulse*1.52):0;
  const flip=air&&tr?.kind==='flip'?pulse:0;
  const pose=tr?.pose||0;
  const wind=clamp(abs(p.speed||0)/10,0,1), lean=clamp(p.lean||0,-1,1);
  const charge=clamp(p.charge||0,0,1);
  const crouch=clamp(charge*.83+(p.land||0)*.85,0,1);
  const lift=air?clamp(.88-abs(p.vy||0)*.07,.19,.88):0;
  const wave=sin(t*2.23), breath=sin(t*2.74);
  let tilt=0, angle=0, roll=0, elevate=0, dx=0,dz=0, twist=0;
  const stride=r.stride||0;
  const pushing=sin(PI*stride);
  const stepWeight=pushing*pushing;
  if(manual){
    tilt=[.26,-.31,.34,-.21,-.27,.28,-.35,.32][pose];
    if(pose===5){angle=.32*sin(t*8);tilt+=sin(t*8)*.072}
    if(pose===2||pose===6)roll=PI;
    elevate=.281*abs(sin(tilt));
  }else if(grind){
    angle=[0,.37,PI*.5,-.27,.02,.27,-PI*.5,PI*.5][pose];
    tilt=[0,-.19,0,.16,.22,.154,0,-.074][pose];
    roll=[0,.07,0,-.15,0,.12,0,.03][pose];
    // Keep the truck or nose above the centreline of the rail.
    const shift=[0,.27,0,-.26,-.26,-.26,0,.34][pose];
    dx=sin(angle)*shift; dz=cos(angle)*shift;
    elevate=max(-.057,abs(tilt)*.266-(abs(angle)>1? .08:0));
    twist=angle;
  }else if(air){
    if(grab){
      tilt=[.61,.37,.14,-.09,-.66,.15,.29,.31][pose]*grab;
      roll=[-.10,.79,-.28,.44,.2,1.03,.52,-.36][pose]*grab;
      angle=[-.21,.74,.06,-.44,.22,-.89,.33,-.28][pose]*grab;
      dx=[.01,-.27,.05,-.16,.03,-.31,-.12,.03][pose]*grab;
      dz=[0,.08,0,.05,0,.11,0,-.04][pose]*grab;
      elevate=[.18,.32,.25,.22,.19,.34,.27,.21][pose]*grab;
      twist=angle*.46;
    }else if(tr){
      const angleT=phase*phase*(3-2*phase);
      angle=angleT*(tr.shove||0)*tau;
      roll=angleT*(tr.roll||0)*tau;
      tilt=angleT*(tr.pitch||0)*tau;
      if(tr.kind==='pop')tilt+=sin(phase*PI)*(.59-phase*.73)*(pose===4?-1:1);
      if(flip)tilt+=pulse*(tr.group===2?-.105:.105);
      elevate=lift*.065;
    }
  }
  board.position.set(dx,.102+elevate,dz);
  board.rotation.set(tilt,angle,roll,'YXZ');
  const center=manual?clamp(tilt*1.08,-.3,.3):0;
  const squat=clamp(.29*crouch+.078*wind+.093*abs(lean)+.07*lift+.15*grab+.055*(grind?1:0)+.086*stepWeight,0,.41);
  const hipY=.939-squat+.009*breath+flip*.043+.067*grab;
  const grabSide=pose===0||pose===1||pose===6||pose===7?-1:1;
  const turnOver=pose===3||pose===5||pose===6;
  const rock=grind||manual?sin(t*5.6):0;
  const hipX=-.061-.44*squat+.075*stepWeight+lean*.089+dx*.56+grab*(turnOver?-.084:.15);
  const hipZ=-.147*stepWeight+center*.77+.034*wave+(p.menu?r.pose:0)+dz*.55+grab*grabSide*.12;
  const hip=V(hipX,hipY,hipZ);
  const hipRot=Q().setFromAxisAngle(up,twist+.131);
  body.position.copy(hip);
  const slope=(p.pitch||0);
  const twistX=-.22*stepWeight-.09*wind+.064*wave+grab*grabSide*.42-.19*tilt*(manual?1:0)-slope*.31;
  const bend=-.114-.86*squat-.074*wind+lean*.18+.029*breath+grab*(turnOver?.58:-.17);
  body.rotation.set(twistX-(p.menu?r.pose:0),.31+twist*.82+lean*.23+sin(t*1.44)*.048,bend,'ZXY');
  face.position.copy(at(body,.026,.646,0));
  const gaze=p.menu?.50+.16*sin(t*.88+r.pose*23):(p.switch?-1.02:1.09)+.21*lean;
  face.rotation.set(.012+.097*lean-.12*slope,gaze+twist*.71,-.055-.151*wind-.13*lift+.03*wave,'YXZ');

  // Feet follow the board on grabs and grinds. During flips the legs tuck and
  // the front foot flicks out, leaving the deck free to rotate underneath.
  for(const limb of limbs){
    const {s,upper,lower,thigh,calf,shoe}=limb;
    const front=s<0;
    const footRot=Q().setFromAxisAngle(up,front?.57:-.13);
    let ankle=V(-.029,.082,s*(front?.238:.275)*(.35+.65*buildScale));
    if(manual&&pose===3){
      ankle.z=front?-.307:-.064; footRot.setFromAxisAngle(up,1.37)
    }
    if(manual&&(pose===2||pose===6)){
      ankle.z=s*.307;
      ankle.applyQuaternion(Q().setFromAxisAngle(xAxis,tilt));
      ankle.y+=.065;
      shoe.quaternion.setFromAxisAngle(xAxis,tilt).multiply(footRot);
    }else if(air&&tr?.kind==='flip'){
      const impossible=!!tr.pitch;
      const f=front?.305:.196;
      ankle.y+=flip*(impossible?.42:f);
      ankle.z+=s*flip*(impossible?.115:.087);
      ankle.x+=flip*(front?-.112*(tr.roll||.16):.074);
      shoe.rotation.set(s*flip*.23,front?.57+.27*flip:-.13,-.32*flip,'YXZ');
    }else{
      ankle.applyQuaternion(board.quaternion);
      shoe.quaternion.copy(board.quaternion).multiply(footRot);
    }
    ankle.add(board.position);
    if(manual&&((pose===1&&!front)||(pose===7&&front))){
      ankle.y+=.24; ankle.z+=s*.176;ankle.x+=.173;
      shoe.rotateZ(.28);
    }
    if(stride && !front){
      // Set the back foot beside the deck, scuff along the ground, recover.
      const press=clamp((stride-.24)/.11,0,1)*clamp((.74-stride)/.21,0,1);
      const out=clamp(stride/.236,0,1)*clamp((1-stride)/.26,0,1);
      const drive=clamp((stride-.225)/.409,0,1);
      ankle.x+=.321*out;
      ankle.y+=.064*sin(stride*tau)**2+.089*max(0,stride-.65)*pushing;
      ankle.y+=(.084-ankle.y)*press;
      ankle.z+=out*(-.46+.62*drive);
      shoe.rotation.set(-.25*max(0,drive-.73)*out,1.39*out-.13,0,'YXZ');
    }else if(stride){
      shoe.rotation.y+=.69*pushing;
    }
    shoe.position.copy(ankle);
    const socket=V(0,0,s*.103*buildScale).applyQuaternion(hipRot).add(hip);
    const pole=V(1,0,s*(front?.64:.48)).applyQuaternion(hipRot);
    const knee=hinge(socket,ankle,pole,.392,.409);
    segment(thigh,socket,knee,.392);segment(calf,knee,ankle,.409);
    const shoulder=at(body,-.003,.403,.219*s*buildScale);
    const reach=clamp(lift*.68+.67*abs(lean)+(grind||manual?.72:0)+flip*.47+.43*grab,0,1);
    const swing=.039*sin(2.36*t+s)+.026*breath*s;
    const target=shoulder.clone().add(V(
      (front?.022:.085)+swing-s*.137*wind+.17*reach*s+.07*grab+.043*stepWeight,
      -.492+.355*reach+.022*wave+s*lean*.106+rock*s*.06,
      s*(.112+.342*reach+swing*.72+.124*crouch)
    ).applyQuaternion(hipRot));
    if(stride)target.x+=s*.17*sin(stride*tau);
    let bendArm=V(-1,-.27,.11*s).applyQuaternion(hipRot);
    if(grab&&s===grabSide){
      const grip=at(board,[0,.104,.111,-.114,0,-.108,-.11,.111][pose],.09,[-.395,-.119,.029,.04,.39,-.061,-.072,-.083][pose]);
      target.lerp(grip,grab);
      bendArm.lerp(V(turnOver?-.34:.7,.13,s),grab);
    }
    const elbow=hinge(shoulder,target,bendArm,.294,.296);
    segment(upper,shoulder,elbow,.294);segment(lower,elbow,target,.296);
  }
}

// Brief constraint-based ragdoll. Four points define a rigid torso, four
// others tumble independently as the loose board. Feet and elbows are free.
function crash(r,p,t){
  const nodes=[], constraints=[], step=1/120;
  const {root,body,face,board,limbs}=r;
  let pending=0;
  if(p.floor)root.position.y=max(root.position.y,p.floor(root.position.x,root.position.z));
  const right=V(1,0,0).applyQuaternion(root.quaternion);
  const along=V(0,0,-1).applyQuaternion(root.quaternion);
  const fall=sin(t*9.1)<0?-1:1;
  const velocity=V(p.vx||0,0,p.vz||0);
  if(velocity.lengthSq()<.01)velocity.addScaledVector(along,max(1.35,abs(p.speed||0)));
  velocity.clampLength(0,12).multiplyScalar(.65);
  velocity.y=clamp(p.vy||0,-3,3)+(p.extras?.[3]?6.6:1.6);
  const next=V(), delta=V();
  function node(point,radius,mobility=1,kick=V()){
    const pos=point.applyQuaternion(root.quaternion).add(root.position);
    const prev=pos.clone().addScaledVector(velocity,-step).addScaledVector(kick,-step);
    const n={pos,prev,radius,mobility,safe:pos.clone()};
    nodes.push(n);return n;
  }
  function link(a,b,stiff=1,rest=a.pos.distanceTo(b.pos)){
    constraints.push({a,b,rest,stiff});
  }
  function solid(points){points.forEach((p,i)=>points.slice(i+1).forEach(q=>link(p,q)))}
  const [front,back]=limbs.map(l=>{
    const clavicle=right.clone().multiplyScalar(1.1*fall).addScaledVector(along,1.4);
    const socket=node(l.thigh.position.clone(),.155,.42);
    const shoulder=node(l.upper.position.clone(),.141,.50,clavicle);
    const elbow=node(l.lower.position.clone(),.089,1,V(0,l.s*.9,0).addScaledVector(right,1.4*fall).addScaledVector(along,-l.s*2));
    const wrist=node(at(l.lower,0,-.296*l.lower.scale.y,0),.058,1,V(0,l.s*1.7,0).addScaledVector(right,1.2*fall).addScaledVector(along,-l.s*2.9));
    const knee=node(l.calf.position.clone(),.105,1,V(0,.35,0).addScaledVector(right,-1.23*fall));
    const foot=node(l.shoe.position.clone(),.093,1,V(0,1.5,0).addScaledVector(along,-1.75-l.s));
    link(socket,knee);link(knee,foot); link(shoulder,elbow);link(elbow,wrist);
    link(socket,foot,.055,.63);link(shoulder,wrist,.029,.423);
    return {socket,shoulder,elbow,wrist,knee,foot};
  });
  const top=node(face.position.clone(),.189,.65,along.clone().multiplyScalar(1.8).addScaledVector(right,1.6*fall));
  solid([front.socket,back.socket,front.shoulder,back.shoulder]);
  for(const side of [front,back]){
    link(side.shoulder,top,.88);
    link(side.socket,top,.65);
  }
  link(front.foot,back.foot,.025,.53);
  link(front.knee,back.knee,.079,.36);
  const corners=[];
  for(const s of [-1,1])for(const k of [-1,1]){
    const kick=V(0,2.1+s*2.3+k*1.31,0).addScaledVector(right,-fall*1.87+s*.71).addScaledVector(along,2.04+k*.56);
    corners.push(node(at(board,k*.097,0,s*.39),.078,1,kick));
  }
  solid(corners);
  root.position.set(0,0,0); root.quaternion.identity();
  const frame=new T.Matrix4();
  function fit(obj,x,z){
    z.normalize();
    const y=z.clone().cross(x).normalize();
    x.copy(y).cross(z);
    obj.quaternion.setFromRotationMatrix(frame.makeBasis(x,y,z))
  }
  // A tall step is a wall when hit from below. Project against that edge
  // horizontally rather than injecting the full ledge height as velocity.
  function collide(n,floor){
    const {pos,prev,radius,safe}=n;
    const blocked=(x,z)=>floor(x,z)>pos.y+.21;
    if(blocked(pos.x,pos.z)){
      if(blocked(safe.x,safe.z)){
        // A hand or the nose of the board can overlap a wall on impact.
        safe.set(p.x,p.y,p.z);
      }
      if(!blocked(safe.x,safe.z)){
        if(!blocked(pos.x,safe.z))safe.x=pos.x;
        else if(!blocked(safe.x,pos.z))safe.z=pos.z;
        if(pos.x!==safe.x)prev.x=safe.x;
        if(pos.z!==safe.z)prev.z=safe.z;
        pos.x=safe.x;pos.z=safe.z;
      }
    }
    safe.copy(pos);
    const base=floor(pos.x,pos.z)+radius;
    if(pos.y<base){
      if(!n.touch) prev.y=base-clamp((prev.y-pos.y)*.18,0,.017);
      pos.y=base; n.touch=true;
    }
  }
  function physics(floor){
    for(const n of nodes){
      const friction=n.touch?.925:.996;
      next.copy(n.pos).sub(n.prev).multiplyScalar(friction);
      // Contact projections and hard constraints must never launch the rig.
      next.y=min(next.y,step*5);
      next.clampLength(0,step*16).add(n.pos);
      next.y-=18*step*step; n.prev.copy(n.pos); n.pos.copy(next);
      n.touch=false;
    }
    for(let solve=0;solve<6;solve++){
      for(const c of constraints){
        const {a,b,rest,stiff}=c;
        delta.subVectors(b.pos,a.pos);
        const tension=(1-rest/max(.0001,delta.length()))*stiff/(a.mobility+b.mobility);
        a.pos.addScaledVector(delta,tension*a.mobility);
        b.pos.addScaledVector(delta,-tension*b.mobility);
      }
      for(const n of nodes)collide(n,floor);
    }
  }
  return (dt,floor)=>{
    pending+=min(dt,.083);
    while(pending>=step){physics(floor);pending-=step}
    const hip=mix(front.socket.pos,back.socket.pos,.5);
    const neck=mix(front.shoulder.pos,back.shoulder.pos,.5);
    const vertical=neck.clone().sub(hip).normalize();
    const side=back.shoulder.pos.clone().sub(front.shoulder.pos).normalize();
    fit(body,vertical.clone().cross(side),side);
    body.position.copy(hip);
    face.position.copy(top.pos);
    face.quaternion.setFromUnitVectors(vertical,top.pos.clone().sub(neck).normalize()).multiply(body.quaternion);
    face.rotateY(.46);
    for(const l of limbs){
      const {socket,knee,foot,shoulder,elbow,wrist}=l.s<0?front:back;
      segment(l.thigh,socket.pos,knee.pos,.392);segment(l.calf,knee.pos,foot.pos,.409);
      segment(l.upper,shoulder.pos,elbow.pos,.294);segment(l.lower,elbow.pos,wrist.pos,.296);
      l.shoe.position.copy(foot.pos);
      l.shoe.quaternion.copy(l.calf.quaternion);
      l.shoe.rotateY(-l.s*.41);
    }
    const [a,b,c,d]=corners.map(n=>n.pos);
    fit(board,b.clone().sub(a),c.clone().sub(a));
    board.position.copy(a).add(b).add(c).add(d).multiplyScalar(.25);
  }
}

export function createRider(scene,index=0){
  const root=new T.Group();
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const mesh=(fn,...args)=>build(root,mat,g=>fn(g,index,...args));
  const r={root,body:mesh(torso),face:mesh(head),board:mesh(deck),
    limbs:[-1,1].map(s=>({s,upper:mesh(arm,s,false),lower:mesh(arm,s,true),
      thigh:mesh(pants,s,false),calf:mesh(pants,s,true),shoe:mesh(sneaker,s)}))};
  r.pose=[0,-.081,.063,-.052,.038][index];
  r.buildScale=[1,.89,1.14,.925,1.045][index];
  const shape=r.buildScale;
  r.body.scale.set(shape,1,shape);
  for(const l of r.limbs){
    for(const bone of [l.upper,l.lower,l.thigh,l.calf]){
      bone.scale.x=bone.scale.z=shape;
    }
  }
  root.name=riders[index].name; scene.add(root);
  let ragdoll=null, first=true, lastSpeed=0;
  function update(p,dt,time){
    if(!p.bail||first){
      root.position.set(p.x,p.y,p.z);
      root.rotation.set((p.pitch||0)*(p.switch?-1:1),(p.yaw||0)+(p.switch?PI:0),0,'YXZ');
      r.face.scale.setScalar(p.extras?.[1]?1.86:1);
      const speed=p.speed||0;
      if(!p.ground||p.bail||p.menu||p.manual||p.grind||p.charge>.1||p.switch||p.land>.1||speed<.08)r.stride=0;
      else if(r.stride||speed>lastSpeed+dt*1.23){
        r.stride=(r.stride||0)+dt*(1.32+.049*speed);
        if(r.stride>=1)r.stride=0;
      }
      lastSpeed=speed;
      animate(r,p,time);
      first=false;ragdoll=null;
    }
    if(p.bail){
      ragdoll ||= crash(r,p,time);
      ragdoll(dt,p.floor||(()=>p.y));
    }
  }
  return {update,destroy(){
    scene.remove(root);
    root.children.forEach(m=>m.geometry.dispose());
    mat.dispose();
  }}
}
