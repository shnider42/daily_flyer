// The Mesa frame, rider and gear are all drawn in metres. One flat-shaded
// batch per rigid part keeps paint, trim, graphics and hardware in one draw.
import * as T from 'three';

const V = T.Vector3, pi = Math.PI, sin = Math.sin, cos = Math.cos, sides = [-1,1];
const clamp = T.MathUtils.clamp, mix = T.MathUtils.lerp;
const ink = 0x161927, rubber = 0x252935, grip = 0x323646, metal = 0x84919d,
      dark = 0x454956, silver = 0xcdd5d3, bone = 0xfff6df, gold = 0xffba39,
      hot = 0xff3839, blue = 0x18233a;
const paint = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
const light = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide});
const up = new V(0,1,0);
function batch() {
  const pos = [], rgb = [], palette = new Map();
  function face(c, ...points) {
    if (!palette.has(c)) palette.set(c,new T.Color(c).toArray());
    const color = palette.get(c);
    for(let j=2;j<points.length;j++) {
      pos.push(...points[0],...points[j-1],...points[j]);
      rgb.push(...color,...color,...color);
    }
  }
  // Join a sequence of matching cross-sections.
  function skin(c, rings, cap=true) {
    if(cap && cap!=='outer') face(c,...rings[0]);
    for(let i=1;i<rings.length;i++) {
      const a = rings[i-1], b = rings[i];
      for(let j=0;j<a.length;j++) {
        const k=(j+1)%a.length;
        face(c,a[j],a[k],b[k],b[j]);
      }
    }
    if(cap) face(c,...rings.at(-1));
  }
  function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));
    skin(c,sides.map(s=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>{
      const v = new V(i*w*.5,j*h*.5,s*d*.5).applyQuaternion(q);
      return [x+v.x,y+v.y,z+v.z];
    })));
  }
  function rod(c,a,b,r,rb=r,n=7) {
    const axis=new V().subVectors(new V(...b),new V(...a)).normalize();
    const v=new V().crossVectors(Math.abs(axis.y)>.95?new V(1,0,0):up,axis).normalize();
    const u=new V().crossVectors(axis,v);
    skin(c,[a,b].map((p,k)=>Array.from({length:n},(_,j)=>{
      const t=2*pi*j/n, radius=k?rb:r;
      return new V(...p).addScaledVector(u,cos(t)*radius).addScaledVector(v,sin(t)*radius).toArray();
    })));
  }
  // Elliptical slices parallel to the ground, including a flat front/back.
  function stack(c,sections,n=10) {
    skin(c,sections.map(([y,w,d,z=0,x=0])=>Array.from({length:n},(_,j)=>{
      const t=(j+.5)*2*pi/n;
      return [x+w*sin(t),y,z+d*cos(t)];
    })));
  }
  // Bevelled body panels from nose to tail.
  function hood(c, sections,gloss=false) {
    const rings=sections.map(([z,w,l,h,x=0])=>{
      const b=(h-l)*.28;
      return [[-.74*w,l],[-w,l+b],[-w,h-b],[-.68*w,h],[.68*w,h],[w,h-b],[w,l+b],[.74*w,l]].map(([i,j])=>[x+i,j,z]);
    });
    if(!gloss)return skin(c,rings);
    // Bake the cooler undercuts and the bright rolled edges into the panel.
    // Paint detail costs no reflections pass or extra materials.
    const base=new T.Color(c);
    const low=base.clone().multiplyScalar(.45),mid=base.clone().multiplyScalar(.82);
    const high=base.clone().lerp(new T.Color(0xffeadb),.115);
    const tones=[low,mid,high,c,high,mid,low,low];
    face(mid,...rings[0]);
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],d=rings[i];
      for(let j=0;j<8;j++){
        const k=(j+1)%8;
        face(tones[j],a[j],a[k],d[k],d[j]);
      }
    }
    face(mid,...rings.at(-1));
  }
  const count=()=>rgb.length/3;
  function mesh(parent,material=paint) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    const obj = new T.Mesh(geo,material);
    obj.castShadow = material===paint;
    parent.add(obj);
    return obj;
  }
  return {face,skin,box,rod,stack,hood,mesh,count};
}

// Slanted racing numbers, polygonal so the plates stay crisp at any distance.
function digits(b,number,y,z,size,c=bone,side=1) {
  const str=String(number).padStart(2,'0').slice(-2);
  const lines=[[0,1,.48,1],[.48,1,.48,.5],[.48,.5,.48,0],[0,0,.48,0],[0,0,0,.5],[0,1,0,.5],[0,.5,.48,.5]];
  const mask=[63,6,91,79,102,109,125,7,127,111];
  for(let i=0;i<2;i++) lines.forEach(([a,d,e,f],j)=>{
    if(!(mask[+str[i]]&(1<<j)))return;
    const start=.73*i-.60, dx=e===a?.093:.052, dy=e===a?.05:.086;
    const p=(u,v)=>[side*size*(start+u+.145*(v-.5)),y+size*(v-.5),z];
    b.face(c,p(a-dx,Math.min(d,f)-dy),p(e+dx,Math.min(d,f)-dy),p(e+dx,Math.max(d,f)+dy),p(a-dx,Math.max(d,f)+dy));
  });
}

function wheel(parent,color,rear) {
  const b=batch(), w=rear?.165:.142, r=.32;
  // Squared knobbies with V-shaped paddles and crenellated sidewall.
  b.skin(rubber,[[-w,.185],[-w,.26],[-.81*w,.31],[-.46*w,r],[.46*w,r],[.81*w,.31],[w,.26],[w,.185]].map(([x,rad])=>
    Array.from({length:20},(_,j)=>[x,cos(j*pi/10)*rad,sin(j*pi/10)*rad])));
  const tread=(x,a,h)=>[x*w,h*cos(a),h*sin(a)];
  for(let i=0;i<14;i++){
    const a=pi*i/7;
    for(const s of sides) {
      // Block bases sit inside the tire. Skip these hidden triangles.
      b.skin(i%2===0?0x373b45:0x292e3b, [0,1].map(k=>[
        tread(s*.04,a,.312+.04*k),tread(s*.04,a+.19,.312+.04*k),
        tread(s*.89,a+.014,.296+.04*k),tread(s*.99,a-.19,.285+.04*k)
      ]),'outer');
      b.skin(grip,[0,1].map(k=>[
        tread(s*.73,a+.10,.29+.043*k),tread(s*.7,a+.25,.29+.043*k),
        tread(s*(1+.04*k),a+.24,.258+.022*k),tread(s*(1+.04*k),a+.09,.265+.022*k)
      ]),'outer');
    }
  }
  b.rod(ink,[-w,0,0],[w,0,0],.192,.192,16);
  b.rod(color,[w,0,0],[w+.014,0,0],.177,.17,16);
  b.rod(ink,[w+.015,0,0],[w+.017,0,0],.147,.148,16);
  for(let i=0;i<6;i++){
    const a=i*pi/3;
    b.box(metal,w+.024,.108*cos(a),.108*sin(a),.021,.111,.037,a+.25);
    b.box(silver,w+.04,.159*cos(a),.159*sin(a),.014,.016,.016,a);
  }
  b.rod(color,[w+.015,0,0],[w+.04,0,0],.072,.066,8);
  b.rod(silver,[w+.04,0,0],[w+.048,0,0],.04,.034,6);
  return b.mesh(parent);
}

function frame(parent,C,num) {
  const b=batch(), {box,rod,hood,face}=b;
  box(ink,0,.35,0,.42,.19,1.35);
  hood(grip,[[-.943,.118,.376,.54],[-.849,.149,.229,.546],[-.563,.172,.229,.532]]);
  for(let j=-1;j<2;j++)box(ink,j*.065,.352,-.926,.032,.181,.029,-.63);
  // Engine cases, cooling fins and drive axle.
  hood(dark,[[-.54,.22,.37,.53],[-.21,.23,.31,.66],[.19,.22,.325,.62],[.5,.16,.35,.56]]);
  for(let i=0;i<5;i++)box(i%2?dark:metal,0,.52+.034*i,-.148,.47,.021,.25);
  rod(metal,[-.57,.35,.66],[.57,.35,.66],.045);
  rod(grip,[-.15,.35,.66],[.15,.35,.66],.125,.125,10);
  rod(metal,[-.177,.35,.66],[-.162,.35,.66],.166,.166,13);
  for(const s of sides) {
    rod(metal,[s*.202,.438,.055],[s*.265,.438,.055],.12,.116,10);
    rod(dark,[s*.267,.438,.055],[s*.271,.438,.055],.081,.083,9);
    rod(silver,[s*.083,.306,.67],[s*.19,.289,.09],.038);
    rod(grip,[s*.18,.28,.17],[s*.192,.434,.63],.028);
    rod(silver,[s*.179,.337,.12],[s*.186,.414,-.313],.024);
    rod(silver,[s*.186,.414,-.313],[s*.091,.734,-.378],.024);
    // Nerf bars and heel guards.
    rod(metal,[s*.18,.31,-.206],[s*.392,.302,-.134],.018);
    rod(metal,[s*.392,.302,-.134],[s*.39,.321,.278],.018);
    rod(metal,[s*.39,.321,.278],[s*.345,.516,.348],.018);
    box(ink,s*.293,.322,.10,.182,.029,.35);
    box(dark,s*.288,.408,.293,.176,.209,.046,-.43);
    // Double wishbones and coil-overs.
    for(const j of sides){
      rod(dark,[s*.09,.352+j*.086,-.47],[s*.528,.351+j*.047,-.685],.024);
      rod(metal,[s*.09,.352+j*.086,-.856],[s*.528,.351+j*.047,-.685],.022);
      const p=t=>[s*(.444-.271*t),.306+.388*t,j*(.664+.038*t)];
      rod(ink,p(0),p(1),.044,.045);
      rod(silver,p(.02),p(.97),.03,.031);
      for(let k=0;k<6;k++)rod(k===5?gold:hot,p(.22+.106*k),p(.269+.106*k),.06,.061,8);
    }
    // Front and rear fenders, undertrays and overlaid race graphics.
    for(const j of sides){
      const shape=j<0
        ?[[-1.002,.102,.713,.803,.444],[-.73,.243,.774,.87,.46],[-.47,.223,.693,.822,.425],[-.29,.106,.528,.71,.307]]
        :[[.235,.09,.554,.684,.307],[.414,.241,.713,.825,.424],[.69,.28,.771,.899,.454],[.966,.178,.739,.838,.455]];
      const sections=shape.map(([z,w,l,h,x])=>[z,w,l,h,s*x]);
      hood(ink,sections.map(([z,w,l,h,x])=>[z,w+.013,l-.037,h-.069,x]));
      hood(C,sections,true);
      for(let k=1;k<sections.length;k++){
        const a=sections[k-1], d=sections[k];
        const top=([z,w,l,h,x],u)=>[x+s*u*w,h+.004,z];
        face(blue,top(a,.1),top(a,.56),top(d,.56),top(d,.1));
        face(bone,top(a,-.18),top(a,-.012),top(d,-.012),top(d,-.18));
        const edge=([z,w,l,h,x],u)=>[x+s*(w+.003),mix(l,h,u),z];
        face(ink,edge(a,.31),edge(a,.63),edge(d,.44),edge(d,.31));
      }
      if(j===1) {
        face(blue,[s*.334,.764,.968],[s*.582,.766,.968],[s*.534,.834,.968],[s*.373,.834,.968]);
        for(let k=0;k<3;k++)face(bone, ...[[0,0],[.023,0],[.046,.046],[.023,.046]].map(([x,y])=>[s*(.374+k*.061+x),.775+y,.971]));
      }
    }
    // Side tanks and cut-out vents.
    hood(C,[[-.805,.148,.661,.852,.215*s],[-.491,.148,.57,.909,.237*s],[-.247,.092,.487,.811,.218*s],[.08,.058,.686,.773,.16*s]],true);
    for(let k=0;k<3;k++) box(ink,s*(.321+k*.018),.695,-.282-.054*k,.017,.134,.03,.38,-s*.28);
    for(const j of sides) {
      rod(metal,[s*.119,.422,j*.789],[s*.241,.485,j*1.048],.027);
      rod(metal,[s*.241,.485,j*1.048],[s*.26,.585,j*1.061],.027);
      rod(metal,[s*.26,.585,j*1.061],[s*.181,.661,j*.828],.027);
    }
    // Rear tubular grab rail.
    rod(dark,[s*.20,.82,.736],[s*.191,.868,1.028],.022);
    rod(dark,[s*.191,.868,1.028],[s*.124,.876,1.09],.022);
  }
  rod(dark,[-.124,.876,1.09],[.124,.876,1.09],.022);
  for(const j of sides) {
    rod(metal,[-.26,.585,j*1.061],[.26,.585,j*1.061],.027);
    rod(metal,[-.241,.485,j*1.048],[.241,.485,j*1.048],.027);
    box(ink,0,.54,j*1.05,.198,.12,.053);
    for(let k=-1;k<2;k++)box(dark,k*.056,.54,j*1.082,.022,.072,.006,0,0,-.27);
  }
  // Asymmetric silencer with heat shield, rim and dark recessed outlet.
  rod(dark,[.152,.485,.13],[.249,.589,.622],.037);
  rod(silver,[.249,.589,.531],[.262,.639,.974],.087,.096,10);
  rod(dark,[.262,.639,.974],[.263,.644,1.017],.096,.069,10);
  rod(ink,[.263,.644,1.018],[.263,.646,1.024],.052,.052,10);
  // Tank, seat and beak.
  hood(ink,[[-.924,.308,.482,.774],[-.616,.316,.511,.889],[.685,.26,.561,.827],[.951,.252,.61,.804]]);
  hood(C,[[-1.04,.169,.665,.812],[-.665,.356,.676,.938],[-.407,.307,.72,.943],[-.081,.177,.689,.828],[.478,.254,.682,.836],[.97,.235,.711,.846]],true);
  hood(ink,[[-.434,.102,.869,.968],[-.11,.148,.783,.889],[.231,.155,.771,.903],[.658,.167,.792,.945],[.831,.145,.819,.918]]);
  for(let k=0;k<5;k++)box(dark,0,.913+.008*k,.326+.071*k,.268,.018,.024);
  hood(blue,[[-1.046,.101,.758,.828],[-.67,.177,.886,.952],[-.486,.102,.917,.967]]);
  for(const s of sides) {
    face(bone,[s*.072,.834,-1.045],[s*.101,.834,-1.045],[s*.176,.957,-.67],[s*.151,.957,-.67]);
    box(ink,s*.224,.706,-.977,.244,.137,.101,.17,-.28*s,-.19*s);
    box(dark,s*.224,.706,-.989,.203,.107,.102,.17,-.28*s,-.19*s);
    // Black intake slots and a white blade following each tank shoulder.
    face(ink,[s*.171,.946,-.599],[s*.231,.946,-.594],[s*.196,.949,-.475],[s*.131,.949,-.484]);
    face(bone,[s*.181,.953,-.589],[s*.194,.953,-.589],[s*.159,.954,-.497]);
    face(ink,[s*.356,.76,-1.008],[s*.528,.76,-1.008],[s*.496,.794,-1.008],[s*.388,.794,-1.008]);
  }
  box(ink,0,.694,.981,.319,.206,.048,-.08);
  box(blue,0,.662,1.01,.294,.143,.020);
  digits(b,num,.662,1.022,.105);
  box(ink,0,.704,-1.041,.193,.151,.019);
  digits(b,num,.705,-1.053,.109,bone,-1);
  rod(dark,[0,.686,-.602],[0,1.042,-.403],.052);
  b.mesh(parent);
  const lights=batch();
  for(const s of sides) {
    lights.box(0xffeeae,s*.224,.703,-1.001,.178,.07,.105,.17,-.28*s,-.19*s);
    lights.box(0xfffff6,s*.215,.706,-1.012,.111,.043,.105,.17,-.28*s,-.19*s);
  }
  // Brake lights occupy two ranges in the existing unlit batch. Change
  // their colours only with pedal pressure, independently on each quad.
  const lens=lights.count();
  lights.box(0xca192c,0,.783,1.014,.283,.068,.011);
  for(const s of sides){
    lights.face(0xca192c,[s*.15,.749,1.016],[s*.235,.775,.988],[s*.235,.822,.988],[s*.15,.817,1.016]);
    lights.face(0xca192c,[s*.342,.846,.966],[s*.564,.846,.966],[s*.535,.859,.91],[s*.372,.859,.91]);
  }
  const core=lights.count();
  lights.box(0xff5344,0,.788,1.021,.225,.024,.008);
  for(const s of sides){
    lights.face(0xff5344,[s*.151,.779,1.02],[s*.214,.793,1.0],[s*.214,.806,1.0],[s*.151,.8,1.02]);
    lights.face(0xff5344,[s*.368,.851,.954],[s*.538,.851,.954],[s*.518,.857,.93],[s*.388,.857,.93]);
  }
  const colors=lights.mesh(parent,light).geometry.attributes.color;
  colors.setUsage(T.DynamicDrawUsage);
  let lastBrake=-1;
  function brake(force){
    const pressure=Math.round(15*clamp(force,0,1));
    if(lastBrake===pressure)return;
    lastBrake=pressure;
    const k=pressure?(8+pressure)/23:0;
    for(let i=lens;i<core;i++)colors.setXYZ(i,.46+.54*k,.008+.024*k,.015+.018*k);
    for(let i=core;i<colors.count;i++)colors.setXYZ(i,1,.037+.77*k,.03+.39*k);
    colors.needsUpdate=true;
  }
  const bar=batch();
  for(const s of sides) {
    bar.rod(metal,[0,0,0],[s*.221,.104,.023],.022);
    bar.rod(metal,[s*.221,.104,.023],[s*.449,.116,.088],.021);
    bar.rod(ink,[s*.296,.111,.054],[s*.447,.116,.088],.034);
    bar.box(C,s*.382,.128,-.009,.178,.093,.044,-.16,-s*.18);
    bar.box(ink,s*.383,.118,-.035,.13,.026,.008,0,-s*.18);
    bar.face(bone,[s*.339,.154,-.058],[s*.454,.154,-.038],[s*.433,.136,-.04],[s*.388,.136,-.048]);
  }
  bar.rod(ink,[-.146,.072,0],[.146,.072,0],.053);
  bar.box(C,0,.084,.053,.143,.038,.009);
  const bars=bar.mesh(parent);
  bars.position.set(0,1.015,-.417);
  const flame=batch();
  flame.rod(0xff742b,[0,0,0],[0,0,.48],.078,.001,7);
  flame.rod(0xffe960,[0,0,.032],[0,0,.267],.086,.003,6);
  flame.rod(0xfffcdb,[0,0,.029],[0,0,.159],.089,.009,5);
  const jet=flame.mesh(parent,light);
  jet.position.set(.263,.646,1.025);
  return {bars,jet,brake};
}

function gear(parent,C,num) {
  const b=batch(), {stack,face,box}=b;
  // Pants, jersey and kidney belt.
  stack(ink,[[-.08,.127,.09],[.02,.171,.128],[.13,.153,.103]]);
  stack(C,[[.08,.152,.106],[.15,.157,.112],[.36,.223,.145],[.46,.232,.124],[.5,.103,.091]]);
  stack(blue,[[.068,.163,.12],[.121,.166,.12]]);
  stack(ink,[[.454,.119,.105],[.623,.098,.087]]);
  for(const s of sides){
    box(bone,s*.133,.451,.012,.125,.06,.225,0,0,-s*.17);
    face(blue,[.122*s,.125,.07],[.145*s,.288,.096],[.193*s,.322,.056],[.15*s,.136,.036]);
    // Chest graphics.
    face(bone,[s*.193,.412,-.079],[s*.114,.422,-.135],[0,.36,-.16],[0,.296,-.16],[s*.114,.356,-.137]);
    face(blue,[s*.152,.357,-.119],[0,.277,-.158],[0,.216,-.147],[s*.115,.288,-.127]);
  }
  stack(C,[[.493,.111,.093],[.521,.102,.1]]);
  // Race bib with a chamfered hem and the three-slash collar mark.
  for(const s of sides){
    face(blue,[s*.105,.44,.142],[s*.179,.407,.118],[s*.151,.231,.104],[s*.117,.163,.135]);
    face(bone,[s*.156,.39,.135],[s*.164,.378,.131],[s*.15,.304,.13]);
  }
  box(ink,0,.302,.119,.288,.282,.053);
  const bib=(c,w,h,z)=>face(c,[-w,.302+h,z],[w,.302+h,z],[w,.338-h,z],[w-.03,.302-h,z],[-w+.03,.302-h,z],[-w,.338-h,z]);
  bib(bone,.151,.141,.148);
  bib(ink,.139,.13,.151);
  for(let j=-1;j<=1;j++)face(C,[j*.038-.02,.405,.155],[j*.038,.405,.155],[j*.038+.02,.433,.155],[j*.038,.433,.155]);
  digits(b,num,.288,.157,.165);
  box(C,0,.099,.124,.124,.028,.009);
  const torso=b.mesh(parent);
  const h=batch();
  // Faceted full-face MX helmet with separate shell, goggle strap and peak.
  h.stack(bone,[[-.144,.1,.109,.016],[-.106,.153,.147,.016],[.012,.173,.172],[.08,.151,.138]],12);
  h.stack(C,[[.057,.178,.177],[.13,.161,.153],[.171,.124,.121],[.188,.081,.086]],12);
  h.stack(ink,[[-.054,.176,.185],[.041,.181,.183],[.063,.178,.179]],12);
  h.stack(blue,[[-.144,.13,.136,-.023],[-.118,.158,.177,-.032],[-.054,.169,.176,-.018]],12);
  h.stack(C,[[-.139,.101,.12,-.071],[-.126,.147,.173,-.066],[-.073,.156,.171,-.059],[-.048,.053,.097,-.122]],10);
  h.box(ink,0,-.098,-.23,.112,.05,.017,-.25);
  h.box(grip,0,-.09,-.243,.075,.008,.007,-.25);
  h.box(bone,0,.002,.182,.111,.042,.006);
  for(let j=-1;j<=1;j++)
    h.face(ink,[j*.027-.014,-.012,.186],[j*.027+.001,-.012,.186],[j*.027+.014,.016,.186],[j*.027-.001,.016,.186]);
  for(const s of sides){
    h.box(C,s*.175,.007,.01,.01,.032,.156);
    h.face(bone,[s*.18,.022,-.032],[s*.181,.024,-.003],[s*.18,-.01,.022],[s*.18,-.012,-.007]);
    h.face(ink,[s*.03,.19,.068],[s*.053,.19,.068],[s*.065,.191,-.067],[s*.025,.191,-.067]);
    h.face(ink,[s*.065,.191,-.067],[s*.025,.191,-.067],[s*.022,.135,-.155],[s*.079,.135,-.14]);
    h.face(bone,[s*.164,.128,-.028],[s*.161,.12,.048],[s*.168,.086,.06],[s*.176,.079,-.013]);
    h.face(blue,[s*.175,.071,-.031],[s*.166,.117,-.033],[s*.143,.154,-.028],[s*.172,.097,.012]);
    h.rod(ink,[s*.151,.026,-.056],[s*.18,.026,-.056],.038,.035);
    h.rod(silver,[s*.179,.026,-.056],[s*.183,.026,-.056],.016,.014);
    h.face(bone,[s*.128,.085,.121],[s*.071,.105,.161],[s*.064,.158,.132]);
    h.face(ink,[s*.024,.061,.181],[s*.068,.061,.172],[s*.068,.132,.152],[s*.024,.132,.156]);
    h.face(ink,[s*.024,.132,.156],[s*.068,.132,.152],[s*.059,.174,.121],[s*.028,.174,.122]);
    h.face(ink,[s*.028,.174,.122],[s*.059,.174,.121],[s*.052,.193,.078],[s*.033,.193,.08]);
    h.face(C,[s*.043,-.081,.161],[s*.116,-.096,.108],[s*.136,-.058,.117],[s*.1,-.062,.146]);
    const lens=(x,y,d)=>[s*x,y,-.216+x*.436+d];
    h.face(0xf05b2a,lens(.001,.047,0),lens(.145,.043,0),lens(.126,-.043,0),lens(.043,-.044,0),lens(.001,-.009,0));
    h.face(gold,lens(.001,.047,-.002),lens(.145,.043,-.002),lens(.136,.002,-.002),lens(.001,-.011,-.002));
    h.face(0xfff7aa,lens(.016,.032,-.004),lens(.085,.034,-.004),lens(.033,.009,-.004));
    h.face(0xffecae,lens(.101,.043,-.005),lens(.126,.043,-.005),lens(.079,-.032,-.005));
    h.face(ink,[s*.119,-.073,-.172],[s*.063,-.079,-.228],[s*.063,-.113,-.217]);
    h.face(blue,[s*.176,.047,-.051],[s*.135,.091,-.268],[0,.114,-.304],[0,.12,-.093]);
    h.face(C,[s*.175,.052,-.051],[s*.138,.102,-.271],[0,.125,-.31],[0,.127,-.093]);
    h.face(bone,[s*.174,.053,-.051],[s*.139,.104,-.271],[s*.139,.088,-.271]);
  }
  const head=h.mesh(parent);
  return {torso,head};
}

// Limb sections use a common unit length and a pivot at the distal joint.
function limbs(parent,C,s) {
  const upper=batch(), lower=batch(), glove=batch(), thigh=batch(), shin=batch(), boot=batch();
  upper.stack(blue,[[-.15,.043,.047],[0,.075,.074],[.55,.094,.09],[.9,.097,.099],[1.17,.076,.07],[1.24,.04,.042]],8);
  upper.stack(C,[[.32,.09,.09],[.87,.102,.104],[1.08,.091,.091],[1.228,.056,.056]],8);
  upper.stack(bone,[[.64,.102,.1],[.73,.104,.103]],8);
  upper.stack(ink,[[.39,.098,.097],[.471,.099,.099]],8);
  lower.stack(ink,[[-.11,.051,.049],[.51,.068,.065],[.81,.078,.078],[1.12,.066,.066]],8);
  lower.stack(C,[[.094,.059,.058],[.27,.067,.064],[.46,.069,.069]],8);
  lower.stack(bone,[[.52,.07,.069],[.65,.074,.071]],8);
  glove.stack(ink,[[-.073,.052,.049,-.019],[-.04,.064,.069,-.016],[.026,.069,.071],[.071,.046,.052]],8);
  glove.box(C,0,.052,-.014,.092,.04,.081);
  glove.box(bone,0,.074,-.021,.057,.007,.017);
  thigh.stack(blue,[[-.122,.064,.075],[.01,.09,.094],[.69,.111,.112],[1.11,.096,.10]],8);
  thigh.stack(C,[[.18,.101,.104],[.37,.109,.11]],8);
  thigh.stack(bone,[[.401,.106,.109],[.486,.108,.111]],8);
  shin.stack(ink,[[0,.074,.076],[.54,.092,.092],[.78,.097,.096],[1.069,.084,.085]],8);
  shin.stack(bone,[[.107,.078,.083],[.501,.098,.104],[.69,.1,.1]],8);
  shin.stack(C,[[.549,.102,.108],[.685,.104,.103]],8);
  for(const y of [.247,.393])shin.stack(blue,[[y,.095,.098],[y+.045,.099,.102]],8);
  boot.hood(ink,[[-.203,.057,-.103,-.055],[-.153,.073,-.103,-.008],[.013,.072,-.103,.067],[.078,.067,-.098,.029]]);
  boot.box(bone,0,-.045,-.166,.132,.058,.085,-.27);
  boot.box(C,s*.066,-.03,-.005,.011,.046,.109,-.16);
  boot.box(rubber,0,-.099,-.047,.149,.03,.264);
  return {s,upper:upper.mesh(parent),lower:lower.mesh(parent),glove:glove.mesh(parent),
    thigh:thigh.mesh(parent),shin:shin.mesh(parent),boot:boot.mesh(parent)};
}

// Two-bone solve. The elbow and knee poles let the rider lean and catch
// landings without losing their grip on the bars or the pegs.
const normal=new V(), pole=new V(), joint=new V(), direction=new V();
function segment(o,a,b){
  direction.subVectors(a,b);
  o.scale.y=direction.length();
  o.quaternion.setFromUnitVectors(up,direction.normalize());
  o.position.copy(b);
}
function bend(a,b,dx,dy,dz,l1,l2,upper,lower,ground) {
  normal.subVectors(b,a);
  const d=Math.max(.01,normal.length());
  normal.divideScalar(d);
  pole.set(dx,dy,dz);
  pole.addScaledVector(normal,-pole.dot(normal)).normalize();
  const t=clamp((d*d+l1*l1-l2*l2)/(2*d),.01,l1);
  joint.copy(a).addScaledVector(normal,d>l1+l2?d*l1/(l1+l2):t).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-t*t)));
  if(ground)ground(joint,.094);
  segment(upper,a,joint);
  segment(lower,joint,b);
}

// Stunt targets in the quad frame (metres). Hip includes pitch/yaw/roll,
// boot includes toe pitch. Mirror X unless a specific limb overrides it.
// Unspecified gloves hold the bars and unspecified boots stay on the pegs.
const stunts={
  heel:{hip:[0,1.155,-.065,.095,0,0],gaze:[-.16,0,0],
    boot:[.074,1.427,-.404,1.15],knee:[1,.08,0]},
  barhop:{hip:[0,1.235,-.373,1.08,0,0],gaze:[.08,0,0],
    boot:[.176,1.652,-1.033,1.13],knee:[.25,1,0]},
  split:{hip:[0,1.29,.08,-.91,0,0],gaze:[-.34,0,0],
    boot:[.886,1.465,.04,.36],knee:[.25,.54,-1]},
  seat:{hip:[0,1.47,.76,-1.425,0,0],gaze:[-.53,0,0],
    glove:[.135,.967,.47],boot:[.36,1.99,1.31,-2.29],knee:[.54,-1,0]},
  lazy:{hip:[0,1.15,.16,1.32,0,0],gaze:[1.22,0,0],
    glove:[.208,1.24,.81],boot:[.29,1.245,-.36,.59],knee:[.18,1,0]},
  scissors:{hip:[0,1.415,.32,-1.24,0,0],gaze:[-.31,0,0],
    boot:[.43,1.65,.79,-1.58],knee:[.32,-1,0]},
  nac:{hip:[.06,1.239,.17,-.67,.42,-.16],gaze:[-.16,.5,-.19],
    leftBoot:[.346,1.25,.888,-1.1],rightBoot:[.38,.605,.12,-.21]},
  kneel:{hip:[0,1.457,-.119,-1.05,0,0],gaze:[-.21,0,0],
    boot:[.25,1.2,.026,-1.22],knee:[.41,-.65,-1]},
  heart:{hip:[0,1.97,.49,-2.96,0,0],gaze:[-2.32,0,0],
    glove:[.16,.966,.32],boot:[.28,2.72,.682,-2.98],knee:[.4,0,-1]},
  cordova:{hip:[0,1.529,.16,1.81,0,0],gaze:[2.23,0,0],
    glove:[.68,1.69,.79],boot:[.235,1.24,-.376,.38],knee:[.2,1,0]},
  airwalk:{hip:[.579,1.31,.042,-1.07,.76,0],gaze:[-.32,.7,-.13],
    leftGlove:[.372,1.13,-.344],rightGlove:[.945,1.7,-.14],
    boot:[.12,.909,.13,-.55],knee:[.27,0,-1]},
  wrap:{hip:[0,1.219,-.03,-.48,-.31,.16],gaze:[-.18,-.55,.14],
    rightGlove:[.76,1.58,-.086],rightBoot:[.45,1.48,-.446,.5],knee:[.8,.22,-1]},
  tail:{hip:[0,1.025,.227,-.02,1.21,0],gaze:[-.12,1.55,0],
    leftGlove:[-.146,.936,.697]},
  superman:{hip:[.014,1.255,.542,-1.55,0,0],gaze:[-.47,0,0],
    leftBoot:[-.192,1.259,1.298,-1.26],rightBoot:[.192,1.383,1.298,-1.26]},
  cancan:{hip:[.13,1.26,.03,-.75,.49,0],gaze:[-.29,-.29,-.22],
    leftBoot:[.74,1.46,.269,.45],rightBoot:[.923,1.565,-.084,.62],knee:[.2,1,-.55]},
  cliff:{hip:[0,1.956,-.258,.16,0,0],gaze:[.33,0,0],
    glove:[.48,2.875,-.098],boot:[.283,1.245,-.381,.06]},
  nohands:{hip:[0,1.181,.106,-.21,0,0],gaze:[-.08,0,0],
    glove:[.718,1.805,-.06]}
};

export function makeATV(color='#ff5b24',number=27) {
  const root=new T.Group(), pivot=new T.Group(), axle=new T.Group(),
    body=new T.Group(), rider=new T.Group();
  root.add(pivot,rider); pivot.add(axle); axle.add(body);
  axle.position.y=-.53;
  const {bars,jet,brake}=frame(body,color,number), {torso,head}=gear(rider,color,number);
  const arms=sides.map(s=>limbs(rider,color,s));
  const wheels=[];
  for(const rear of [false,true]){
    const first=wheel(axle,color,rear), other=first.clone();
    axle.add(other);
    for(const s of sides) {
      const tire=s<0?other:first;
      tire.position.set(s*(rear?.566:.568),.349,rear?.66:-.682);
      tire.scale.x=s;
      wheels.push({rear,tire});
    }
  }
  const start=new V(), end=new V(), target=new V(), seat=new V(), tilt=new T.Quaternion();
  const floorNormal=new V();
  let gap=0;
  function floor(v,r) {
    const dy=r-gap-floorNormal.dot(v);
    if(dy>0)v.addScaledVector(floorNormal,dy);
  }
  const anim=Object.entries(stunts).map(([name,pose])=>({name,pose,goal:0,w:0,phase:0}));
  const hold=new V(), knee=new V();
  let cross=0,clutch=0;
  let spin=0,clock=0,lean=0,travel=0,brace=0;
  function update(s,dt=0) {
    const {x=0,y=0,z=0,yaw=0,pitch=0,roll=0,speed=0,steer=0,air=0,compression=0,
      hitYaw=yaw,impact=17}=s;
    const fall=s.crash>0, t=fall?(s.crashAge||0):0;
    brake(fall?0:(s.braking||0));
    const blend=1-Math.exp(-15*dt);
    const load=clamp(Math.abs(speed)*.045,0,1);
    // Under hard braking the rider shifts back to unload the front wheels.
    brace+=((!fall&&!air&&speed>0?(s.braking||0)*load:0)-brace)*blend;
    clock+=dt;
    spin=(spin-speed*dt/.35)%(pi*2);
    lean+=(steer-lean)*blend;
    travel+=((air?-.4:compression)-travel)*blend;
    // Retain outgoing weights through a trick change. Keep the steering
    // neutral while the stick selects a pose, except for explicit cross-ups.
    const trick=!fall&&air?s.trick:null;
    clutch+=((!fall&&!air?clamp((s.clutch||0)*4,0,1):0)-clutch)*blend;
    // Two-stage easing gives the first frames of a quick combo a wind-up.
    const ease=1-Math.exp(-24*dt);
    let amount=0;
    for(const a of anim){
      if(!a.w&&trick!==a.name)continue;
      a.goal+=((trick===a.name?1:0)-a.goal)*ease;
      a.w+=(a.goal-a.w)*ease;
      if(a.w<.0001)a.w=a.goal=a.phase=0;
      else a.phase+=dt;
      amount+=a.w;
    }
    cross+=((!fall&&air?clamp(s.crossUp||0,-1,1):0)-cross)*blend;
    const turn=(-.44*lean*(1-Math.abs(cross))-.87*cross)*(1-amount);
    root.position.set(x,y,z);
    pivot.rotation.set(pitch,-yaw,-roll,'YXZ');
    pivot.position.y=.53;
    if(fall) {
      // Rotate about the mass centre. Keep the bars and fairings clear
      // of the ground when the bike is sideways or inverted.
      const upY=up.dot(start.copy(up).applyQuaternion(pivot.quaternion));
      pivot.position.y+=.26*(1-Math.abs(upY))+.087*Math.max(0,-upY);
    }
    body.position.y=-.058*travel+.002*sin(clock*33);
    // Project wheel travel onto the slope. Solve a common lift first to
    // maintain rear contact when pulling up, then apply individual travel.
    const grounded=!fall&&!air&&Number.isFinite(s.grade)&&Number.isFinite(s.bank);
    if(grounded) {
      const slope=cos(pitch)+s.grade*sin(pitch);
      const a=s.bank*cos(roll)-slope*sin(roll), b=s.bank*sin(roll)+slope*cos(roll);
      const c=s.grade*cos(pitch)-sin(pitch);
      const base=.349*Math.hypot(1,s.grade,s.bank)+.181*b;
      pivot.position.y=base+Math.max(0,.566*Math.abs(a)+.674*Math.abs(c)-.05);
      for(const {tire} of wheels) {
        const p=tire.position;
        p.y=.349+clamp((base-pivot.position.y-a*p.x-c*p.z)/Math.max(b,.05),-.074,.052);
      }
    }
    for(const {rear,tire} of wheels) {
      if(!grounded)tire.position.y=.349;
      tire.rotation.set(spin,rear?0:turn,0,'YXZ');
    }
    bars.rotation.y=turn;
    jet.visible=s.boost>0&&!fall;
    jet.scale.z=.81+.19*sin(clock*47);
    const bob=.005*sin(clock*4)+.003*cos(clock*21)*Math.min(1,Math.abs(speed)*.05);
    const crouch=clamp(air*4,0,1);
    const split=fall&&!!s.launched
    const resting=split?clamp((.95-s.crash)/.6,0,1):clamp((t-.81)/.8,0,1);
    let kick=0;
    if(split) {
      // The detached pelvis has a world-space trajectory of its own. The
      // other joints trail it until the rider comes to rest on the ground.
      kick=(1-resting)*(.76*sin(t*9.4)+.24*cos(t*15))
      const rise=Math.max(0,s.ragY-(s.ragGround??s.ragY))
      gap=.25+.1*(1-resting)+rise
      rider.position.set(s.ragX-x,s.ragY-y+.25+.1*(1-resting),s.ragZ-z)
      rider.rotation.set(s.ragSpin,-hitYaw+.23*sin(t*4.8)*(1-resting),s.ragRoll,'YXZ')
      torso.position.set(0,0,0)
      torso.rotation.set(.09+kick*.39,.19*kick,.16*kick)
      floorNormal.copy(up).applyQuaternion(tilt.copy(rider.quaternion).invert())
    } else if(fall) {
      // Ballistic ejection, a hard first contact and two diminishing bounces.
      // Resolve the ragdoll from crash age so reconnects see the same pose.
      const side=number%2?1:-1;
      const drift=1-Math.exp(-3*t);
      const slide=clamp(Math.abs(impact)*.23,2,6)*drift;
      const rise=Math.max(0,1+3.2*t-8.7*t*t)+.29*Math.abs(sin(Math.max(0,t-.57)*11))*Math.exp(-3.4*Math.max(0,t-.57));
      const tumble=clamp(t/1.03,0,1);
      kick=(1-resting)*sin(t*14);
      gap=.16+rise+.23*(1-resting);
      rider.position.set(s.ragX==null?sin(hitYaw)*slide+side*1.57*drift*cos(hitYaw):s.ragX-x,
        (s.ragY==null?0:s.ragY-y)+gap,
        s.ragZ==null?-cos(hitYaw)*slide+side*1.57*drift*sin(hitYaw):s.ragZ-z);
      rider.rotation.set(-.4-(pi*2.5-.4)*(1-(1-tumble)**2),
        -hitYaw+side*1.2*drift,side*(pi*2*(1-(1-tumble)**1.6)+kick*.41),'YXZ');
      torso.position.set(0,0,0);
      torso.rotation.set(.056+kick*.29,side*(.11+.15*kick),kick*.19);
      floorNormal.copy(up).applyQuaternion(tilt.copy(rider.quaternion).invert());
    } else {
      rider.position.set(0,0,0);
      rider.quaternion.copy(pivot.quaternion);
      rider.position.copy(seat.set(0,body.position.y-.53,0).applyQuaternion(pivot.quaternion)).add(pivot.position);
      const twist=Math.abs(cross);
      // On a cross-up the outside shoulder follows the far grip forward.
      // Squeezing the clutch tucks the left wrist and loads the front.
      torso.position.set(lean*.058-.11*cross,1.005+.056*load+bob+.073*crouch-.032*travel-.045*twist-.028*clutch,
        .14-.034*load+.069*brace-.082*twist-.028*clutch);
      torso.position.multiplyScalar(1-amount);
      let rx=(-.38-.13*load-.105*travel+.105*brace-.15*twist-.103*clutch)*(1-amount),
        ry=(-.31*lean-.25*cross)*(1-amount),
        rz=(-lean*(.11+.235*load)+.60*cross)*(1-amount);
      let hx=(-.105-.052*load-.081*travel)*(1-amount),hy=-.52*lean*(1-amount),hz=-.21*lean*(1-amount);
      if(amount)for(const {pose,w} of anim)if(w){
        const {hip,gaze}=pose;
        torso.position.addScaledVector(target.fromArray(hip),w);
        rx+=hip[3]*w;ry+=hip[4]*w;rz+=hip[5]*w;
        hx+=gaze[0]*w;hy+=gaze[1]*w;hz+=gaze[2]*w;
      }
      torso.rotation.set(rx,ry,rz,'YXZ');
      head.rotation.set(hx,hy,hz,'YXZ');
    }
    const local=(v,x,y,z)=>v.set(x,y,z).applyQuaternion(torso.quaternion).add(torso.position);
    local(head.position,0,.675,-.017);
    if(fall) {
      floor(head.position,.187);
      head.rotation.set(.02+.21*kick,.61+.19*kick+.86*resting,.15*kick);
    }
    for(const limb of arms){
      const {s:i,upper,lower,glove,thigh,shin,boot}=limb;
      local(start,i*.204,.424,0);
      end.set(i*.372,.115,.073).applyQuaternion(bars.quaternion).add(bars.position);
      let release=0;
      if(amount&&!fall){
        hold.copy(end);
        for(const {pose,w} of anim)if(w){
          const hand=(i<0?pose.leftGlove:pose.rightGlove)||pose.glove;
          if(!hand)continue;
          target.fromArray(hand);
          if(hand===pose.glove)target.x*=i;
          end.addScaledVector(target.sub(hold),w);
          release+=w;
        }
      }
      // Opposing poses can carry the shoulders away from both hand
      // targets mid-transition. Let go briefly instead of stretching.
      if(!fall&&amount&&end.distanceToSquared(start)>.595**2)
        end.sub(start).setLength(.595).add(start);
      if(fall) {
        end.set(i*(.548+.138*kick),.41+i*.24+.19*kick,.097+.16*kick-.176*resting);
        if(split)end.add(target.set(.09*sin(i+8*t),.28*cos(i+t*6),.29*sin(i+t*7)).multiplyScalar(1-resting))
        floor(end,.081);
      }
      bend(start,end,.85*i,(fall?.51:.36),fall?.07:.92,.294,.301,upper,lower,fall&&floor);
      glove.position.copy(end);
      glove.rotation.set(fall?kick:.1-(i<0?.39*clutch:0),turn,-i*release*1.2);
      local(start,i*.102,0,0);
      end.set(i*.309,.451,.134);
      let toe=.067;
      knee.set(i*.53,0,fall?-.32:-1);
      if(amount&&!fall){
        hold.copy(end);
        let lift=0;
        for(const {pose,w,phase} of anim)if(w){
          const foot=(i<0?pose.leftBoot:pose.rightBoot)||pose.boot;
          if(!foot)continue;
          target.fromArray(foot);
          if(foot===pose.boot)target.x*=i;
          // Cycle the stride, crossing and wrap for as long as the pose is held.
          if(pose===stunts.airwalk){
            target.x+=.64;
            target.z+=i*.459*sin(phase*10);
            target.y+=.134*i*cos(phase*10);
          }else if(pose===stunts.heel){
            // Swing wide of the elbows before the heels meet.
            target.x+=i*.32*(1-w);
          }else if(pose===stunts.scissors){
            target.x*=cos(phase*8);
            target.y+=.34*i*sin(phase*8);
          }else if(pose===stunts.wrap){
            target.x=.14+.55*cos(phase*6);
            target.y+=.17*sin(phase*6);
          }
          end.addScaledVector(target.sub(hold),w);
          toe+=(foot[3]-.067)*w;
          lift+=w;
          if(pose.knee){
            knee.addScaledVector(target.set(i*(pose.knee[0]-.53),pose.knee[1],pose.knee[2]+1),w);
          }
        }
        // Sweep the boots around the bodywork on the way off the pegs.
        const sweep=lift*(1-lift);
        end.x+=i*.76*sweep;
        end.y+=.54*sweep;
        if(end.distanceToSquared(start)>.809**2)end.sub(start).setLength(.809).add(start);
      }
      if(fall) {
        end.set(i*(.307+.091*kick),-.663+.113*i*kick,.105-.163*kick-.09*resting);
        if(split)end.add(target.set(.13*sin(7*t+i),.14*cos(i+7*t),.37*sin(i+t*6)).multiplyScalar(1-resting))
        floor(end,.152);
      }
      bend(start,end,knee.x,knee.y,knee.z,.402,.407,thigh,shin,fall&&floor);
      boot.position.copy(end);
      boot.rotation.set(fall?-.85-kick*.3:toe,-.135*i,fall?.81*i:0);
    }
  }
  update({},0);
  return {root,update};
}

// One low-detail mesh for rivals past the useful range of hand and tire motion.
// Keep the paint, helmet, silhouette and attitude readable in the distance.
export function makeDistantATV(color){
  const b=batch()
  for(const i of sides)for(const j of sides){
    b.rod(rubber,[i*.39,.34,.7*j],[i*.78,.34,.7*j],.36,.36,8)
    b.rod(metal,[i*.78,.34,.7*j],[i*.79,.34,.7*j],.16,.16,6)
    b.box(color,i*.51,.74,.68*j,.52,.13,.73,.14*j)
  }
  b.box(dark,0,.46,0,.76,.56,1.7)
  b.box(color,0,.78,-.15,.82,.24,1.59)
  b.box(ink,0,.89,.1,.47,.14,.9)
  b.box(hot,0,.72,.88,.3,.09,.04)
  for(const i of sides){
    b.rod(ink,[i*.28,.42,.04],[i*.21,1,.11],.11,.13,5)
    b.rod(color,[i*.37,1.13,-.4],[i*.19,1.38,-.12],.08,.094,5)
  }
  b.box(color,0,1.23,0,.47,.62,.38,-.32)
  b.box(ink,0,1.25,.19,.28,.28,.06,-.32)
  b.stack(ink,[[1.49,.16,.2,-.22],[1.65,.22,.23,-.22],[1.79,.19,.21,-.22]],7)
  b.box(color,0,1.78,-.28,.4,.1,.52)
  const root=new T.Group()
  b.mesh(root)
  return {root,update(s){
    root.position.set(s.x,s.y,s.z)
    root.rotation.set(s.pitch,-s.yaw,-s.roll,'YXZ')
  }}
}
