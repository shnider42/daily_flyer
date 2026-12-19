import * as THREE from './vendor/three.module.js';

// All local positions are in metres, with the nose towards -Z. The rigid
// sections share a single skinned mesh and keep their hard, cut-paper edges.
const PI = Math.PI, TAU = 2 * PI, { sin, cos, abs, max, min, sqrt } = Math;
const v = (x=0, y=0, z=0) => new THREE.Vector3(x,y,z);
const DOWN = v(0,-1,0), Y = v(0,1,0), X = v(1);
const mix = (a,b,x) => a + (b-a)*x;
const unit = x => min(1,max(0,x));
function ease(a,b,t) { const x=unit((t-a)/(b-a)); return x*x*(3-2*x); }

const ink=0x0a1223, midnight=0x101e34, navy=0x192d4b, denim=0x253e64, steel=0x405a76,
  snow=0xfff8e5, frost=0xc1dded, silver=0x89aaca, coral=0xff4c1d, fire=0xff6525,
  rust=0xd83714, wine=0x932520, sun=0xffc423, mango=0xff8f0d, aqua=0x30deea;

function model() {
  const bones=[], xyz=[], rgb=[], joints=[], colors=new Map();
  let id;
  function bone(name) {
    const b=new THREE.Bone();
    b.name=name;
    id=bones.push(b)-1;
    return b;
  }
  function point(p,c) {
    if (!colors.has(c)) {
      // Slightly brighter dyed fabric on the backlit rider.
      const gain=[snow,coral,rust,fire,sun,mango,aqua].includes(c) ? 1.3 : 1.08;
      colors.set(c,new THREE.Color(c).multiplyScalar(gain));
    }
    const col=colors.get(c);
    xyz.push(...p); rgb.push(col.r,col.g,col.b);
    joints.push(id,0,0,0);
  }
  function tri(c,p,q,r) { point(p,c); point(q,c); point(r,c); }
  function quad(c,p,q,r,s) { tri(c,p,q,r); tri(c,p,r,s); }
  function box(c,x,y,z,w,h,d) {
    const a=x-w/2, b=x+w/2, u=y-h/2, t=y+h/2, f=z-d/2, k=z+d/2;
    quad(c,[a,u,k],[b,u,k],[b,t,k],[a,t,k]);
    quad(c,[b,u,f],[a,u,f],[a,t,f],[b,t,f]);
    quad(c,[b,u,k],[b,u,f],[b,t,f],[b,t,k]);
    quad(c,[a,u,f],[a,u,k],[a,t,k],[a,t,f]);
    quad(c,[a,t,k],[b,t,k],[b,t,f],[a,t,f]);
    quad(c,[a,u,f],[b,u,f],[b,u,k],[a,u,k]);
  }
  // A ring is [height, half-width, half-depth, colour up to next ring,
  // z offset, x offset]. Optional arc limits form open helmet/goggle shells.
  function shell(n,rows,start=0,end=TAU) {
    const rings=rows.map(([y,w,d,c,z=0,x=0])=>Array.from({length:n+1},(_,i)=>{
      const a=start+(end-start)*i/n;
      return [x+w*sin(a),y,z+d*cos(a)];
    }));
    for(let j=1;j<rings.length;j++){
      const a=rings[j-1], b=rings[j], col=rows[j-1][3];
      for(let i=0;i<n;i++) quad(Array.isArray(col)?col[i%col.length]:col,a[i],a[i+1],b[i+1],b[i]);
    }
    if(end-start<TAU-1e-6) return;
    for(const j of [0,rows.length-1]){
      const [y,,,col,z=0,x=0]=rows[j], ring=rings[j];
      for(let i=0;i<n;i++) tri(Array.isArray(col)?col[0]:col,[x,y,z],ring[j?i:i+1],ring[j?i+1:i]);
    }
  }
  function finish() {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
    const weights = new Float32Array(joints.length);
    for(let i=0;i<weights.length;i+=4) weights[i]=1;
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    geo.computeVertexNormals();
    const mat=new THREE.MeshPhongMaterial({vertexColors:true,specular:0x141a22,shininess:18});
    const mesh=new THREE.SkinnedMesh(geo,mat);
    mesh.name='Alpine suit';
    // All control points are initially identity, so geometry stays bone-local.
    mesh.add(...bones);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.frustumCulled=false;
    return mesh;
  }
  return {bone,box,tri,quad,shell,finish};
}

function jacket({shell,quad,tri,box}) {
  // Jacket front, rear, and sleeves have the same broken ivory band.
  const panels=[coral,coral,rust,rust,coral,fire,fire,coral,rust,rust,coral,coral];
  shell(12,[
    [-.033,.198,.143,wine,.006],[-.013,.211,.15,rust,.006],
    [.023,.218,.154,coral,.006],[.068,.213,.146,panels,.005],
    [.162,.196,.14,panels],[.285,.227,.154,coral],
    [.333,.237,.156,snow],[.352,.239,.157,coral],
    [.371,.241,.158,snow],[.432,.24,.156,fire],
    [.476,.224,.145,coral],[.516,.147,.121,rust],[.527,.128,.109,rust]
  ]);
  // Tapered hood, raised neck and contrasting inner lining.
  shell(10,[
    [.393,.102,.052,rust,.118],[.441,.172,.099,coral,.114],
    [.484,.19,.115,fire,.088],[.518,.176,.118,rust,.073],
    [.535,.142,.102,wine,.072]
  ]);
  shell(12,[[.49,.146,.132,rust],[.559,.142,.139,coral],[.578,.13,.12,midnight]]);
  box(ink,0,.398,-.157,.012,.33,.012);
  box(ink,0,.155,-.146,.012,.18,.012);
  // Screen-printed ridgeline. Splitting at the spine follows the jacket facets.
  tri(snow,[-.118,.188,.127],[.002,.188,.151],[-.052,.275,.148]);
  tri(snow,[-.013,.188,.153],[.119,.188,.127],[.036,.308,.155]);
  tri(snow,[-.071,.188,.138],[.069,.188,.141],[.004,.255,.161]);
  tri(coral,[-.036,.186,.153],[.043,.186,.153],[.004,.222,.164]);
  quad(snow,[-.077,.147,.128],[0,.147,.147],[0,.164,.147],[-.064,.164,.133]);
  quad(snow,[0,.147,.147],[.066,.147,.132],[.079,.164,.129],[0,.164,.147]);
  for (const side of [-1,1]) {
    box(wine,side*.191,.182,-.067,.016,.114,.014);
    box(ink,side*.194,.226,-.072,.019,.028,.018);
  }
}

function head({shell,box}) {
  // Neck warmer, ear pads and a faceted helmet with an extended brim.
  shell(12,[[-.068,.088,.083,midnight],[-.001,.101,.096,ink],
    [.052,.115,.129,navy,-.018],[.142,.129,.133,midnight,-.011]]);
  shell(16,[[.062,.125,.135,ink],[.087,.149,.167,midnight,-.003],
    [.143,.15,.174,navy,-.009],[.202,.144,.167,denim,-.014],
    [.244,.12,.14,navy,-.01],[.276,.076,.09,navy,-.009],
    [.286,.036,.042,denim,-.011]]);
  for(const s of [-1,1]){
    shell(8,[[.019,.024,.042,ink,-.002,s*.116],[.052,.037,.069,midnight,-.002,s*.119],
      [.12,.03,.068,ink,-.003,s*.118]]);
    box(ink,s*.066,.274,.005,.018,.018,.078);
  }
  shell(20,[[.081,.155,.172,ink],[.09,.157,.174,snow],
    [.124,.157,.174,snow],[.135,.155,.173,ink]]);
  box(ink,0,.108,.175,.099,.047,.013);
  box(fire,0,.108,.184,.071,.022,.008);
  // Amber shield and a pair of gold reflections around the side of each lens.
  shell(12,[[.052,.132,.167,ink,-.017],[.071,.156,.181,rust,-.017],
    [.104,.165,.186,mango,-.015],[.132,.167,.187,sun,-.014],
    [.152,.165,.185,snow,-.012],[.159,.164,.181,ink,-.012],
    [.174,.148,.184,ink,-.011]],PI-.48*PI,PI+.48*PI);
  shell(12,[[.166,.151,.199,ink,-.013],[.18,.152,.201,navy,-.013],
    [.191,.139,.164,navy,-.012]],.57*PI,1.43*PI);
  for(const side of [-1,1]){
    shell(3,[[.173,.153,.174,coral,-.01],[.199,.15,.173,fire,-.013],
      [.242,.125,.147,coral,-.01],[.278,.08,.096,fire,-.009]],
      side*.52-.074,side*.52+.074);
  }
}

function sleeve({shell},upper) {
  if(upper) {
    shell(10,[
      [-.37,.079,.082,rust],[-.312,.094,.095,coral],[-.258,.091,.096,coral],
      [-.171,.106,.106,snow],[-.154,.109,.109,coral],
      [-.136,.111,.111,snow],[-.076,.11,.114,fire],
      [.006,.108,.107,coral],[.057,.083,.086,coral],[.078,.044,.047,fire]
    ]);
  } else {
    shell(10,[
      [-.307,.066,.066,ink],[-.273,.078,.078,navy],[-.255,.078,.078,rust],
      [-.23,.082,.082,coral],[-.18,.079,.079,coral],
      [-.128,.09,.09,fire],[-.072,.094,.094,coral],[-.041,.088,.088,coral],
      [.01,.088,.088,rust],[.043,.071,.071,rust]
    ]);
  }
}
function leg({shell},upper) {
  if(upper) {
    const panels=[navy,navy,denim,midnight,midnight,midnight,midnight,denim,navy,navy];
    shell(10,[[-.492,.074,.077,midnight],[-.447,.101,.11,navy],[-.39,.105,.117,navy],
      [-.341,.101,.11,panels],[-.23,.115,.13,panels],[-.08,.122,.136,navy],
      [.023,.109,.119,midnight],[.061,.083,.09,midnight]]);
  } else {
    shell(10,[[-.395,.111,.112,ink],[-.366,.115,.116,denim],
      [-.344,.111,.114,navy],[-.312,.104,.106,midnight],
      [-.283,.109,.112,navy],[-.202,.101,.108,navy],
      [-.136,.092,.095,denim],[-.107,.099,.104,navy],[-.043,.097,.107,navy],
      [.026,.093,.098,navy],[.063,.075,.079,midnight]]);
  }
}
function glove({shell,box},side) {
  shell(8,[[-.1,.047,.048,ink],[-.078,.056,.067,navy],
    [-.014,.061,.082,midnight],[.024,.059,.073,steel],
    [.035,.059,.067,ink],[.077,.068,.069,navy]]);
  box(ink,-side*.051,-.016,-.033,.047,.074,.061);
  box(sun,0,.046,.065,.056,.018,.007);
}
function pole({shell,box}) {
  shell(8,[[-1.17,.003,.003,silver],[-1.128,.009,.009,ink],
    [-1.045,.009,.009,sun],[-1.005,.01,.01,midnight],
    [-.49,.011,.011,snow],[-.432,.011,.011,sun],
    [-.136,.013,.013,ink],[-.116,.024,.024,navy],
    [.084,.025,.025,ink],[.096,.034,.034,sun],[.122,.029,.029,sun]]);
  shell(8,[[-1.091,.054,.054,midnight],[-1.08,.061,.061,navy],
    [-1.069,.02,.02,navy]]);
  box(ink,0,.046,.034,.026,.089,.019);
}
function boot({shell,box},board) {
  // Pivot above the binding at z=0, with toe pointing forwards.
  box(ink,0,.051,-.056,.145,.041,.364);
  box(board?steel:snow,0,.074,-.056,.142,.022,.34);
  shell(10,[[.078,.079,.182,navy,-.062],[.118,.079,.174,midnight,-.064],
    [.154,.078,.131,board?navy:snow,-.026],[.187,.083,.1,navy,.002],
    [.269,.082,.091,ink],[.283,.081,.087,ink]]);
  for(const y of [.161,.204]) box(board?ink:mango,0,y,-.09,.159,.017,.049);
  box(ink,0,.102,-.214,.143,.046,.047);
  if(board){
    box(midnight,0,.135,.097,.147,.193,.032);
    box(aqua,0,.215,.112,.145,.025,.017);
    box(snow,0,.162,-.092,.169,.045,.062);
    for(const s of [-1,1]) box(ink,s*.076,.112,.014,.021,.131,.209);
  } else {
    box(steel,0,.063,.14,.122,.062,.118);
    box(ink,0,.109,.128,.104,.049,.076);
    box(sun,0,.137,.131,.087,.027,.045);
    box(snow,0,.083,-.25,.127,.062,.082);
    box(ink,0,.044,-.039,.124,.03,.56);
  }
}

// Sidecut and upswept ends, with a dark sidewall and diagonal topsheet inlays.
function deck({tri,quad},board,side) {
  // z, height, half-width, base colour, diagonal bias.
  const rows=board?[
    [-.84,.112,.046,sun],[-.825,.1,.101,sun],[-.785,.073,.146,coral],
    [-.725,.041,.165,coral],[-.63,.01,.171,snow],[-.58,0,.168,navy],
    [-.525,0,.164,aqua,.04],[-.486,0,.162,navy,.04],[-.385,0,.154,ink],
    [-.13,0,.143,denim],[0,0,.141,navy,.047],[.106,0,.143,snow,.047],
    [.159,0,.145,navy,.04],[.353,0,.155,aqua],[.436,0,.16,navy,.037],
    [.486,0,.162,snow,.037],[.503,0,.163,coral,.037],
    [.563,0,.168,sun,.021],[.6,0,.169,sun],[.665,.011,.17,navy],
    [.733,.036,.161,navy],[.781,.069,.144,aqua],[.818,.091,.091,aqua],[.833,.102,.045]
  ]:[
    [-1.075,.119,.019,sun],[-1.049,.105,.053,sun],[-.994,.075,.07,coral],
    [-.893,.024,.078,coral],[-.8,0,.077,snow],[-.754,0,.075,navy,side*.022],
    [-.69,0,.073,aqua,side*.022],[-.645,0,.071,navy,side*.022],
    [-.357,0,.062,ink],[.026,0,.058,navy],[.29,0,.059,snow],
    [.343,0,.06,navy,side*.034],[.485,0,.063,aqua,side*.034],[.553,0,.066,snow,side*.034],
    [.578,0,.067,coral,side*.034],[.657,0,.069,sun,side*.034],
    [.746,0,.071,navy],[.776,.004,.071,navy],[.843,.033,.067,aqua],[.874,.061,.047]
  ];
  let prev;
  for(let i=0;i<rows.length;i++){
    const [z,h,r,,shift=0]=rows[i], y=h+.031;
    const a=[-r,y,z-shift], b=[r,y,z+shift], c=[r,h,z+shift], d=[-r,h,z-shift];
    if(prev) {
      const [A,B,C,D]=prev;
      quad(rows[i-1][3],A,a,b,B);
      quad(i<4||i>rows.length-5?sun:midnight,D,C,c,d);
      quad(steel,D,d,a,A); quad(ink,B,b,c,C);
    }
    if(!i)quad(ink,a,b,c,d);
    if(i===rows.length-1)quad(ink,d,c,b,a);
    prev=[a,b,c,d];
  }
  if(board){
    tri(snow,[-.101,.057,.702],[0,.065,.724],[-.012,.045,.667]);
    tri(snow,[0,.065,.724],[.101,.057,.702],[.012,.045,.667]);
  }
}

// Two-link IK keeps both feet locked to their bindings through compression
// and lets a glove actually find the board edge or tail during a grab.
function jointSolver() {
  const axis=v(), bend=v(), joint=v(), direction=v();
  function link(bone,from,to,len) {
    const dir=direction.subVectors(to,from);
    bone.position.copy(from);
    bone.scale.y=dir.length()/len;
    bone.quaternion.setFromUnitVectors(DOWN,dir.normalize());
  }
  return function solve(upper,lower,from,to,hint,l1,l2) {
    axis.subVectors(to,from);
    const len=max(.0001,axis.length());
    axis.divideScalar(len);
    bend.copy(hint).addScaledVector(axis,-hint.dot(axis));
    if(bend.lengthSq()<1e-6) bend.crossVectors(axis,abs(axis.x)>.8?Y:X);
    const along=(len*len+l1*l1-l2*l2)/(2*len);
    const arc=sqrt(max(0,l1*l1-along*along));
    joint.copy(from).addScaledVector(axis,along).addScaledVector(bend.normalize(),arc);
    link(upper,from,joint,l1);
    link(lower,joint,to,l2);
  };
}

// The renderer and the first frame of a wipeout use the very same pivot.
// The caller first sets the world-space base (camera-relative on Canvas).
const flipRotation=new THREE.Quaternion(), pivot=v();
export function placeRider(root,r,pitch=0) {
  if(r.crash){ root.quaternion.identity(); return; }
  root.rotation.set(pitch,-(r.angle||0)-(r.spin||0)-(r.switched?PI:0),0,'XYZ');
  if(!r.flip)return;
  flipRotation.setFromAxisAngle(X,-r.flip);
  pivot.set(0,-.81,0).applyQuaternion(flipRotation);
  pivot.y+=.81;
  root.position.add(pivot.applyQuaternion(root.quaternion));
  root.quaternion.multiply(flipRotation);
}

// A crash can happen between render frames. Sample the same IK at that
// simulation instant using just the transforms, with no second rider mesh.
const templates=[];
export function impactPose(r) {
  const key=+!!r.board;
  const body=templates[key]??=buildRider(!!key,false);
  const state={...r,crash:0,doll:null};
  const ramp=r.lift>0?r.c.ramps?.[r.lip]:null;
  const grade=r.c.y(r.x,r.s-.5)-r.c.y(r.x,r.s+.5);
  const pitch=-Math.atan(grade)+(ramp?ramp.h/ramp.len:0)+unit(r.air||0)*(r.vy||0)*.019;
  body.root.position.set(r.x,r.c.y(r.x,r.s)+.041+(r.air||0)+(r.lift||0),-r.s);
  placeRider(body.root,state,pitch);
  body.pose(state);
  body.root.updateMatrixWorld(true);
  body.pitch=pitch;
  return body;
}
function transforms() {
  const group=new THREE.Group(),noop=()=>{};
  return {bone(){const b=new THREE.Bone();group.add(b);return b},finish:()=>group,
    box:noop,tri:noop,quad:noop,shell:noop};
}
export function makeRider(board=false) {
  const {root,pose}=buildRider(board,true);
  return {root,pose};
}
function buildRider(board,visible) {
  const draw=visible?model():transforms(), root=new THREE.Group(), rig=new THREE.Group();
  root.name=board?'Snowboarder':'Skier';
  root.add(rig);
  const waist=draw.bone('Pelvis');
  draw.shell(12,[[-.09,.13,.103,midnight],[-.053,.19,.142,navy],
    [.051,.189,.137,midnight],[.107,.168,.122,ink]]);
  const torso=draw.bone('Jacket'); jacket(draw);
  const helmet=draw.bone('Helmet'); head(draw);
  const plank=board?draw.bone('Snowboard'):null;
  if(board) deck(draw,true,1);
  const limbs=[-1,1].map(side=>{
    const name=side===1?'Right ':'Left ';
    const ski=board?null:draw.bone(name+'ski');
    if(ski)deck(draw,false,side);
    const shoe=draw.bone(name+'boot'); boot(draw,board);
    const thigh=draw.bone(name+'thigh'); leg(draw,true);
    const calf=draw.bone(name+'shin'); leg(draw,false);
    const upper=draw.bone(name+'upper arm'); sleeve(draw,true);
    const fore=draw.bone(name+'forearm'); sleeve(draw,false);
    const hand=draw.bone(name+'glove'); glove(draw,side);
    const stick=board?null:draw.bone(name+'pole');
    if(stick)pole(draw);
    return {side,ski,shoe,thigh,calf,upper,fore,hand,stick};
  });
  rig.add(draw.finish());
  const solve=jointSolver();
  const foot=v(),hip=v(),hint=v(),shoulder=v(),wrist=v(),target=v(),work=v();
  const yaw=new THREE.Quaternion();
  const body={root,rig,limbs,waist,torso,helmet,plank,pose};
  function pose(r={}) {
    if(r.doll&&r.crash) {
      rig.quaternion.identity();
      const recovery=r.terminal?0:ease(.88,1,r.crash);
      if(recovery) ride({time:r.time,speed:r.speed,land:sin(PI*recovery)});
      r.doll.apply(body,r,recovery);
      if(recovery>0)standUp(r.doll,recovery);
    } else ride(r);
  }
  // Re-solve the joints between blended anchors as the rider stands up.
  // Simply interpolating independent bones would open gaps at elbows/knees.
  function standUp(doll,t) {
    helmet.position.set(0,.536,-.017).applyQuaternion(torso.quaternion).add(torso.position);
    for(let i=0;i<2;i++){
      const {side:s,shoe,ski,thigh,calf,upper,fore,hand,stick}=limbs[i];
      const a=doll.limbs[i];
      hip.set(s*.106,.002,0).applyQuaternion(waist.quaternion).add(waist.position);
      foot.set(0,.155,.009).applyQuaternion(shoe.quaternion).add(shoe.position);
      hint.subVectors(calf.position,hip);
      solve(thigh,calf,hip,foot,hint,.44,.449);
      shoulder.set(.208*s,.433,0).applyQuaternion(torso.quaternion).add(torso.position);
      hint.subVectors(fore.position,shoulder);
      solve(upper,fore,shoulder,hand.position,hint,.34,.316);
      if(stick)stick.position.copy(hand.position);
      if(a.detached){
        // Retire the loose ski in place, then bring it back on the boot.
        // Detached gear can have slid tens of metres behind the rider.
        if(t>.5) {
          ski.position.copy(shoe.position);ski.quaternion.copy(shoe.quaternion);
        }
        ski.scale.setScalar(max(.001,ease(.06,.5,abs(t-.5))));
      }
    }
  }
  function ride({
    time=0,speed=0,steer=0,tuck=0,brake=0,air=0,grab=0,land=0,
    switched=false,flip=0,grabStyle='mute'
  }) {
    const flight=ease(0,.55,air),hold=unit(grab)*flight;
    const tail=grabStyle==='tail'?hold:0,method=grabStyle==='method'?hold:0;
    const mute=hold-tail-method;
    const invert=flight*(.5-.5*cos(flip))*(1-hold);
    const run=unit(speed/23),grounded=1-flight;
    const turn=(switched?-steer:steer)*(1-.83*flight), edge=abs(turn);
    const look=switched?1-hold:0;
    const crouch=unit(tuck)*grounded, skid=unit(brake)*grounded;
    const load=unit(land)*grounded;
    const bob=(.009*sin(time*2.6)+run*(.012*sin(time*9.8)+.006*sin(time*21.2)))*grounded;
    const seat=max(.535,.938-.044*run-.157*crouch-.1*edge-.116*skid-.171*load-.164*flight-.142*invert+bob);
    const height=mix(seat,.455,hold);
    const sideLoad=turn*(board ? .33:.302);
    const x=board?sideLoad-.062-.075*crouch-.063*load-.068*flight:sideLoad+.038*tail-.071*mute;
    const z=board ? .021+.046*skid+.033*crouch+.14*tail:
      .103+.215*crouch+.085*edge+.092*skid+.122*load+.135*flight+.041*hold;
    waist.position.set(x,height,z);
    waist.rotation.set(-.055,(board?-1.36:.033*turn)-(board ? .18 : .36)*look,-.089*turn,'ZXY');
    torso.position.copy(waist.position);
    const pitch=.228+.098*run+.68*crouch+.067*edge+.177*load-.073*skid+.252*flight+.224*hold+.306*invert;
    const twist=board?-.92+.105*turn+.168*crouch-.621*tail-.954*look:
      .136*turn-.87*tail+.81*method+.9*mute-1.01*look;
    const lean=-(board ? .285:.31)*turn-.219*tail+.358*method+(board?-.16:.143)*mute;
    torso.rotation.set(-pitch,twist,lean,'ZYX');
    helmet.position.set(0,.536,-.017).applyQuaternion(torso.quaternion).add(torso.position);
    helmet.rotation.set(-.082-.151*crouch-.082*load-.327*hold-.41*invert,
      (board?-.145:0)-.259*turn-.479*tail+.383*method-(board?2.58:2.25)*look,-.173*turn-.052*hold,'ZXY');

    rig.rotation.set(.089*flight-.205*tail-.403*method+.147*mute,0,.172*tail-.493*method+.12*mute,'ZXY');
    if(board){
      const bank=-.318*turn-.113*skid;
      plank.position.set(0,.169*abs(sin(bank))+.04*tail,0);
      plank.rotation.set(.045*flight-.345*tail-.26*method,-.253*hold+.118*steer*flight+.542*method,
        bank-.462*method+.278*mute,'YZX');
    }
    // Establish both skis before resolving either hand for cross-body grabs.
    for(const {side:s,ski,shoe} of limbs){
      if(board) {
        shoe.position.set(-.046,0,.294*s).applyQuaternion(plank.quaternion).add(plank.position);
        shoe.quaternion.copy(plank.quaternion).multiply(yaw.setFromAxisAngle(Y,-1.496-.272*s));
      } else {
        ski.scale.setScalar(1);
        const bank=-.37*turn+.134*skid*s;
        const kick=s===1?tail:method;
        ski.position.set(s*(.192+.078*skid+.04*flight),.073*abs(sin(bank))+.073*kick+(s===1 ? .137 : 0)*mute,
          -.091*turn*s+.042*s*flight+.147*method*s);
        ski.rotation.set(.041*flight-.464*kick+.011*s*flight,
          s*(.167*skid-.034*flight+.458*mute)+.342*method,bank+.093*s*flight-.274*method,'YZX');
        shoe.position.copy(ski.position);
        shoe.quaternion.copy(ski.quaternion);
      }
    }
    for(const {side:s,ski,shoe,thigh,calf,upper,fore,hand,stick} of limbs) {
      const inside=turn*s;
      const reach=s===1?tail+mute:method;
      hip.set(s*.106,.002,0).applyQuaternion(waist.quaternion).add(waist.position);
      foot.set(0,.155,.009).applyQuaternion(shoe.quaternion).add(shoe.position);
      hint.set(s*(board ? .217:.119),.084,-1).applyQuaternion(shoe.quaternion);
      hint.x+=.361*turn;
      solve(thigh,calf,hip,foot,hint,.44,.449);

      shoulder.set(.208*s,.433,0).applyQuaternion(torso.quaternion).add(torso.position);
      if(board) {
        wrist.set(
          waist.position.x+.197+.146*s-.146*turn+.129*flight,
          height+.082+.175*flight-.134*inside+.029*sin(time*3.4+s)+.045*crouch,
          s*(.624+.053*edge+.132*flight-.128*crouch)+.083*turn-.115*crouch
        );
        hint.set(-.348,-.56,s*.946);
      } else {
        wrist.set(
          waist.position.x+s*(.472-.321*crouch+.087*edge+.052*skid+.233*flight),
          height+.029+.225*crouch-.147*inside+.172*flight+.018*sin(time*4.1+s),
          -.271-.335*crouch+.149*inside+.077*skid+.135*flight+.026*sin(time*5.1+s)
        );
        hint.set(s*.784,-.495,1);
        if(look)wrist.lerp(target.set(waist.position.x+.226*s+.094,.972-.19*crouch,.472*s),look);
      }
      if(invert)wrist.lerp(target.set(s*.348,.537,-.24),invert);
      if(reach) {
        if(board) {
          target.set(method?-.148:tail ? .035 : .15,.074,tail ? .713 : method ? -.115 : .034)
            .applyQuaternion(plank.quaternion).add(plank.position);
        } else {
          const grabbed=mute?limbs[0].ski:ski;
          target.set(method?-.033:.033,.076,mute?-.34:tail ? .67 : .354)
            .applyQuaternion(grabbed.quaternion).add(grabbed.position);
        }
        wrist.lerp(target,reach);
      } else if(hold) {
        wrist.lerp(target.set(board ? .327*s : .675*s,1.133,board ? .526*s : -.088),hold);
      }
      work.subVectors(wrist,shoulder).clampLength(.15,.666);
      wrist.copy(shoulder).add(work);
      solve(upper,fore,shoulder,wrist,hint,.34,.316);
      hand.position.copy(wrist);
      hand.quaternion.copy(fore.quaternion);
      if(stick) {
        const down=min(.94,max(-.4,(wrist.y-.032)/1.17-.167*run-.225*crouch-.313*flight+.164*skid));
        const lateral=s*(.188+.342*crouch+.193*edge+.115*flight+.294*reach);
        hint.set(lateral,-down,sqrt(max(.01,1-down*down-lateral*lateral))*(switched?-1:1)).normalize();
        stick.position.copy(wrist);
        stick.quaternion.setFromUnitVectors(DOWN,hint);
        hand.quaternion.slerp(stick.quaternion,.62);
      }
    }
  }
  pose();
  return body;
}
