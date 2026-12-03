import * as THREE from './vendor/three.module.js';

// Original, articulated fan-game models. Feet are at zero; characters face +Z.
// Static detail is merged per rigid part, keeping faces/clothes inexpensive.
const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.max(a, Math.min(b, Number(n) || 0));
const palette = {
  skin: 0xeeb286, skinShade: 0xc98364, orange: 0xf17827, orangeLight: 0xffa33b,
  blue: 0x17467c, blueLight: 0x2a70b2, ink: 0x101625, white: 0xf7efdc,
  green: 0x69a649, greenShade: 0x3f703a, purple: 0x5c438a, pink: 0xca8d91,
};
const gradient = new THREE.DataTexture(new Uint8Array([67, 124, 191, 255]), 4, 1, THREE.RedFormat);
gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
gradient.needsUpdate = true;
const matCache = new Map();
function toon(color, options = {}) {
  const key = `${color}:${options.side || 0}:${options.emissive || 0}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({color, gradientMap: gradient, ...options}));
  return matCache.get(key);
}
const ink = toon(palette.ink);
const outlineMat = new THREE.MeshBasicMaterial({color: 0x1d2330, side: THREE.BackSide});
const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
const lowSphereGeo = new THREE.SphereGeometry(1, 10, 8);
const cylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
const flatCircleGeo = new THREE.CircleGeometry(1, 24);

function mesh(parent, geometry, material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function ball(parent, material, x, y, z, sx, sy = sx, sz = sx) {
  return mesh(parent, sphereGeo, material, x, y, z, sx, sy, sz);
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
}
function line(parent, material, a, b, radius = .018, radialSegments = 6) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), diff = to.clone().sub(from);
  const m = mesh(parent, new THREE.CylinderGeometry(radius, radius, diff.length(), radialSegments), material);
  m.position.copy(from).lerp(to, .5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  return m;
}
function shape(parent, material, points, z) {
  const s = new THREE.Shape();
  points.forEach(([x,y],i) => i ? s.lineTo(x,y) : s.moveTo(x,y)); s.closePath();
  return mesh(parent, new THREE.ShapeGeometry(s), material, 0, 0, z);
}
function profile(parent, material, points, x, y, z, depth = 1, segments = 14) {
  // Lathe winding expects the profile to run upward, including trouser legs.
  const ordered=points[0][1]>points[points.length-1][1]?[...points].reverse():points;
  const g = new THREE.LatheGeometry(ordered.map(([r,h]) => new THREE.Vector2(r,h)), segments);
  return mesh(parent,g,material,x,y,z,1,1,depth);
}
function spike(parent, material, points, radius = .1, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(5,false), pos = [], index = [];
  for (let i=0;i<=5;i++) {
    const p=curve.getPointAt(i/5), r=radius*Math.pow(1-i/5,.7);
    for(let j=0;j<sides;j++) {
      const a=j/sides*TAU, n=frames.normals[i], b=frames.binormals[i];
      pos.push(p.x+r*(Math.cos(a)*n.x+Math.sin(a)*b.x),p.y+r*(Math.cos(a)*n.y+Math.sin(a)*b.y),p.z+r*(Math.cos(a)*n.z+Math.sin(a)*b.z));
    }
  }
  for(let i=0;i<5;i++)for(let j=0;j<sides;j++) {
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=(i+1)*sides+j,d=(i+1)*sides+(j+1)%sides;
    index.push(a,c,b,b,c,d);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(index);geo.computeVertexNormals();
  return mesh(parent,geo,material);
}
function addOutline(source, scale = 1.045) {
  const m = new THREE.Mesh(source.geometry,outlineMat);
  m.position.copy(source.position);m.rotation.copy(source.rotation);m.scale.copy(source.scale).multiplyScalar(scale);
  source.parent.add(m);return m;
}
function mergeRigidDetails(root) {
  for(const child of [...root.children])if(child.isGroup)mergeRigidDetails(child);
  const batches=new Map();
  for(const child of [...root.children]) {
    if(!child.isMesh || Array.isArray(child.material) || child.userData.keepSeparate)continue;
    let batch=batches.get(child.material); if(!batch)batches.set(child.material,batch=[]);batch.push(child);
  }
  for(const [material,items] of batches) {
    if(items.length<2)continue;
    const positions=[],normals=[],uvs=[];
    for(const item of items) {
      item.updateMatrix();
      const source=item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
      source.applyMatrix4(item.matrix);
      const p=source.attributes.position,n=source.attributes.normal,u=source.attributes.uv;
      for(let k=0;k<p.count;k++) {
        positions.push(p.getX(k),p.getY(k),p.getZ(k));
        normals.push(n?.getX(k)||0,n?.getY(k)||1,n?.getZ(k)||0);
        uvs.push(u?.getX(k)||0,u?.getY(k)||0);
      }
      root.remove(item);source.dispose();
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    const merged=new THREE.Mesh(geo,material);merged.castShadow=true;merged.receiveShadow=true;root.add(merged);
  }
}

let shadowTexture;
function groundShadow(parent, size=1.25) {
  if(!shadowTexture) {
    const data=new Uint8Array(64*64*4);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++) {
      const d=Math.hypot((x-31.5)/31.5,(y-31.5)/31.5),i=(y*64+x)*4;
      data[i]=18;data[i+1]=27;data[i+2]=32;data[i+3]=Math.round(Math.max(0,1-d)*Math.max(0,1-d)*100);
    }
    shadowTexture=new THREE.DataTexture(data,64,64,THREE.RGBAFormat);shadowTexture.needsUpdate=true;
  }
  const mat=new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const shadow=mesh(parent,new THREE.PlaneGeometry(size,size*.85),mat,0,.022,0);
  shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;shadow.receiveShadow=false;shadow.userData.keepSeparate=true;
  return shadow;
}

function emblem(parent, y, z, back=false, size=.105) {
  const g=group(parent,0,y,z);if(back)g.rotation.y=Math.PI;
  mesh(g,flatCircleGeo,ink,0,0,0,size*1.07,size*1.07,1);
  mesh(g,flatCircleGeo,toon(palette.white),0,0,.003,size,size,1);
  // An abstract turtle-school insignia built from ink strokes.
  line(g,ink,[-size*.42,size*.2,.01],[size*.42,size*.2,.01],.008);
  line(g,ink,[-size*.30,-size*.22,.01],[size*.30,-size*.22,.01],.008);
  line(g,ink,[0,size*.55,.01],[0,-size*.54,.01],.009);
  line(g,ink,[-size*.4,size*.2,.01],[-size*.32,-size*.44,.01],.008);
  line(g,ink,[size*.4,size*.2,.01],[size*.32,-size*.44,.01],.008);
}

function makeFace(head,skin,{eyes='hero',green=false,beard=false,scouter=false,nose=true,elder=false}={}) {
  const soft=eyes==='bulma',gentle=eyes==='gentle'||eyes==='friendly'||soft;
  const skull=ball(head,skin,0,.01,0,soft?.234:.245,soft?.278:.29,.225);addOutline(skull,1.025);
  ball(head,skin,0,-.14,.08,soft?.156:.18,soft?.125:.15,.17);
  if(nose)ball(head,skin,0,-.035,.235,soft?.023:.04,soft?.044:.066,soft?.033:.055);
  const eyeRoot=eyes==='glasses'?null:group(head);if(eyeRoot)eyeRoot.name='face:eyes';
  for(const sign of [-1,1]) {
    const ear=ball(head,skin,sign*.247,-.035,0,.055,.09,.045);
    if(green) {
      spike(head,skin,[[sign*.2,.02,0],[sign*.33,.06,-.015],[sign*.48,.14,-.05]],.065);
      line(head,toon(palette.greenShade),[sign*.27,0,.035],[sign*.35,.07,.015],.012);
    }
    if(eyes==='glasses') {
      const lens=ball(head,toon(0x162b38),sign*.118,.055,.209,.108,.073,.031);
      ball(head,toon(0x6fa2a9),sign*.127,.073,.238,.024,.013,.005);
      line(head,toon(0xe5d4a3),[sign*.03,.06,.222],[sign*.22,.07,.13],.012);
    }else{
      const sx=sign;
      shape(eyeRoot,toon(0xfffcf0),soft?[[sx*.034,.025],[sx*.101,.066],[sx*.192,.057],[sx*.171,-.020],[sx*.062,-.028]]:[[sx*.035,.045],[sx*.185,.075],[sx*.178,-.012],[sx*.05,-.018]],.216);
      ball(eyeRoot,toon(soft?0x2c7197:eyes==='evil'?0x922b39:0x131b27),sign*.098,.018,.226,soft?.032:.028,gentle?.044:.035,.008);
      if(soft){ball(eyeRoot,ink,sign*.098,.015,.235,.015,.033,.005);ball(eyeRoot,toon(0xfffcf0),sign*.088,.039,.240,.009,.011,.003);}
      line(head,ink,[sign*.033,gentle?.094:.085,.227],[sign*.19,gentle?.108:.115,.186],gentle?.010:.02);
      if(soft)line(eyeRoot,ink,[sign*.038,.033,.229],[sign*.198,.064,.206],.009);
      if(eyes==='evil')line(head,toon(0x3c4229),[sign*.055,-.05,.213],[sign*.18,-.03,.196],.01);
    }
  }
  const mouth=toon(soft?0xb76466:green?0x385d36:0x915e4f);
  line(head,mouth,[-.062,-.152,.224],[.065,-.154,.224],soft?.007:.009);
  if(soft)line(head,mouth,[-.025,-.163,.223],[.035,-.163,.223],.006);
  if(elder){
    for(const side of [-1,1]){
      line(head,mouth,[side*.18,-.035,.187],[side*.22,-.10,.139],.010);
      line(head,mouth,[side*.07,-.09,.219],[side*.13,-.15,.194],.008);
    }
    for(let i=0;i<3;i++)line(head,mouth,[-.12,.15+i*.029,.185],[.12,.15+i*.029,.185],.007);
  }
  if(eyes==='glasses')line(head,toon(0xe5d4a3),[-.025,.057,.24],[.025,.057,.24],.014);
  if(beard) {
    ball(head,toon(0xfff7e6),0,-.18,.205,.155,.105,.07);
    spike(head,toon(0xfff7e6),[[0,-.18,.185],[.02,-.38,.21],[.02,-.62,.17]],.14,10);
    ball(head,toon(0xfff7e6),-.073,-.095,.239,.087,.043,.035);
    ball(head,toon(0xfff7e6),.073,-.095,.239,.087,.043,.035);
  }
  if(scouter) {
    const lensMat=new THREE.MeshBasicMaterial({color:0x6bffc0,transparent:true,opacity:.6,side:THREE.DoubleSide});
    mesh(head,new THREE.BoxGeometry(.19,.12,.025),toon(0xf5f1dc),-.13,.04,.239);
    mesh(head,new THREE.PlaneGeometry(.155,.085),lensMat,-.13,.04,.258);
    mesh(head,new THREE.BoxGeometry(.075,.16,.12),toon(0xd8dfe0),-.267,.04,.055);
    line(head,toon(0xd8dfe0),[-.25,.08,.08],[.24,.08,-.13],.025);
    mesh(head,new THREE.BoxGeometry(.025,.014,.003),toon(0xbaffba),-.162,.055,.261);
  }
  return eyeRoot;
}

function bulmaHair(head) {
  const hair=group(head,0,.025,-.015);hair.name='feature:bulma-bob';
  const teal=toon(0x37b9ae),light=toon(0x7be1cd),shade=toon(0x208a91);
  mesh(hair,new THREE.SphereGeometry(.286,20,12,0,TAU,0,1.23),teal,0,.055,0,1,1.02,1);
  // A continuous, rounded side/back curtain leaves the face open. Its hem sits
  // at the jaw, unlike the angular, upward silhouette of the fighter hair.
  const positions=[],indices=[],rows=[[.245,.22],[.285,.12],[.302,-.035],[.295,-.19],[.253,-.28]],segments=24;
  rows.forEach(([radius,y],row)=>{for(let i=0;i<=segments;i++){const a=.64+i/segments*(TAU-1.28);positions.push(Math.sin(a)*radius,y,Math.cos(a)*radius-.025);if(row&&i){const n=row*(segments+1)+i;indices.push(n,n-segments-1,n-1,n-1,n-segments-1,n-segments-2);}}});
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();
  mesh(hair,geo,teal);
  for(const [x,y,z,sx,sy,rz] of [[-.09,.18,.218,.19,.075,-.35],[.075,.13,.250,.17,.061,-.60],[.19,.045,.201,.087,.125,-.28]]) {
    const fringe=ball(hair,teal,x,y,z,sx,sy,.051);fringe.rotation.z=rz;
  }
  line(hair,shade,[-.18,.225,.158],[-.07,.192,.258],.013);
  line(hair,light,[-.17,.245,.106],[.04,.215,.224],.011);
  for(const side of [-1,1]) {
    line(hair,shade,[side*.277,.075,.04],[side*.257,-.22,.09],.011);
    line(hair,light,[side*.257,.09,-.11],[side*.268,-.17,-.08],.009);
  }
  return hair;
}

function dragonRadar(parent) {
  const radar=group(parent,-.025,-.34,.09);radar.name='prop:dragon-radar';
  const shell=toon(0xdce5da),screen=toon(0x1f584b),grid=toon(0x79ce85),dots=toon(0xffe889);
  const body=mesh(radar,new THREE.CylinderGeometry(.139,.139,.055,20),shell);body.rotation.x=Math.PI/2;
  mesh(radar,flatCircleGeo,screen,0,0,.030,.121,.121,1);
  for(const value of [-.055,0,.055]) {
    const span=Math.sqrt(.113*.113-value*value);
    line(radar,grid,[-span,value,.033],[span,value,.033],.0026,4);
    line(radar,grid,[value,-span,.033],[value,span,.033],.0026,4);
  }
  for(const [x,y] of [[.041,.047],[-.061,-.022],[.011,-.052]])ball(radar,dots,x,y,.039,.010,.010,.003);
  mesh(radar,new THREE.CylinderGeometry(.021,.025,.044,8),shell,0,.149,0);
  return radar;
}

function bulma() {
  const root=new THREE.Group(),rig=group(root),skin=toon(0xf0bfa4),vest=toon(0xe4bd4f),vestShade=toon(0xa37f2f),sleeve=toon(0xecece2),trousers=toon(0x5f6a70),boots=toon(0x303f51),scarf=toon(0xc25767),belt=toon(0x6e5140);
  const torso=group(rig,0,1.21,0);
  const body=profile(torso,vest,[[.225,0],[.27,.12],[.31,.42],[.325,.61],[.255,.65]],0,0,0,.73);addOutline(body,1.025);
  const vestDetail=group(torso);vestDetail.name='outfit:capsule-vest';
  mesh(vestDetail,new THREE.BoxGeometry(.115,.50,.018),sleeve,0,.34,.228);
  for(const side of [-1,1]) {
    line(vestDetail,vestShade,[side*.075,.07,.245],[side*.075,.59,.247],.012);
    mesh(vestDetail,new THREE.BoxGeometry(.14,.13,.025),vest,side*.20,.21,.222);
    line(vestDetail,vestShade,[side*.27,.26,.24],[side*.13,.26,.24],.008);
  }
  const badge=mesh(vestDetail,new THREE.TorusGeometry(.047,.010,4,16,Math.PI*1.75),ink,-.19,.47,.248);badge.rotation.z=.4;
  line(vestDetail,ink,[-.19,.47,.252],[-.143,.47,.252],.008);
  ball(torso,skin,0,.71,0,.104,.13,.105);
  profile(torso,scarf,[[.11,.64],[.145,.69],[.13,.74]],0,0,0,.95);
  ball(torso,scarf,.01,.63,.137,.063,.053,.047);
  shape(torso,scarf,[[-.04,.64],[.08,.60],[.055,.39],[-.065,.50]],.244);
  const head=group(rig,0,2.055,0),eyes=makeFace(head,skin,{eyes:'bulma'});bulmaHair(head);
  const arms=[],forearms=[],legs=[],shins=[];
  for(const side of [-1,1]) {
    const arm=group(rig,side*.328,1.76,0),fore=group(arm,0,-.32,0),leg=group(rig,side*.151,1.08,0),shin=group(leg,0,-.47,0);
    arms.push(arm);forearms.push(fore);legs.push(leg);shins.push(shin);
    ball(arm,sleeve,0,-.125,0,.112,.235,.12);
    ball(fore,sleeve,0,-.13,.01,.089,.19,.095);
    profile(fore,vestShade,[[.09,-.28],[.10,-.24],[.095,-.18]],0,0,.01,1,10);
    ball(fore,boots,0,-.32,.035,.092,.10,.09);ball(fore,boots,side*.055,-.30,.095,.034,.054,.037);
    profile(leg,trousers,[[.126,0],[.151,-.15],[.139,-.34],[.102,-.49]],0,0,0,.85);
    profile(shin,trousers,[[.10,0],[.107,-.16],[.087,-.27]],0,0,0,.85);
    profile(shin,boots,[[.10,-.39],[.118,-.31],[.114,-.15],[.10,-.10]],0,0,.01,.92);
    ball(shin,boots,0,-.49,.064,.114,.085,.197);
    line(shin,vest,[side*-.085,-.23,.09],[side*.085,-.23,.09],.014);
    mesh(leg,new THREE.BoxGeometry(.04,.18,.115),trousers,side*.14,-.19,.02);
  }
  profile(rig,belt,[[.25,0],[.273,.04],[.262,.12]],0,1.075,0,.80);
  mesh(rig,new THREE.BoxGeometry(.09,.075,.034),vest,0,1.14,.225);
  const pouch=mesh(rig,new THREE.BoxGeometry(.18,.19,.13),belt,.28,1.02,.035);pouch.rotation.z=-.1;
  for(let i=0;i<3;i++) {
    const x=-.11-i*.057,z=.192-i*.025;
    mesh(rig,new THREE.CylinderGeometry(.021,.021,.105,8),sleeve,x,1.105,z);
    mesh(rig,new THREE.CylinderGeometry(.022,.022,.025,8),vest,x,1.123,z);
  }
  const radar=dragonRadar(forearms[0]);
  return {root,rig,torso,head,eyes,arms,forearms,legs,shins,radar,baseHeight:2.43};
}

function hair(head,kind='hero') {
  const h=group(head,0,.08,-.015),mat=toon(kind==='scout'?0xe5dfd3:0x101722);
  const cap=mesh(h,new THREE.SphereGeometry(.255,14,9,0,TAU,0,2.05),mat,0,.06,-.015);
  if(kind==='raditz') {
    for(let i=0;i<9;i++) {
      const a=(i/8-0.5)*2.2,sign=Math.sin(a);
      spike(h,mat,[[sign*.18,.14,-.1],[sign*.5,-.12,-.36],[sign*.42,-.8-Math.cos(a)*.75,-.43]],.15,7);
    }
    spike(h,mat,[[0,.15,-.18],[0,-.25,-.6],[0,-1.7,-.55]],.21,7);
  } else if(kind==='scout') {
    for(let i=0;i<5;i++)spike(h,mat,[[i*.075-.15,.2,0],[i*.1-.18,.35,-.05],[i*.11-.2,.47,-.08]],.10);
  } else {
    const spikes=[
      [[-.16,.16,-.04],[-.38,.32,-.02],[-.57,.29,.015]],
      [[-.12,.2,-.02],[-.29,.48,-.015],[-.38,.62,-.06]],
      [[-.02,.22,-.04],[-.04,.53,-.06],[.08,.67,-.1]],
      [[.1,.19,-.045],[.32,.39,-.07],[.48,.43,-.09]],
      [[.19,.1,-.07],[.41,.18,-.13],[.58,.14,-.16]],
      [[-.12,.13,-.17],[-.28,.24,-.32],[-.40,.23,-.43]],
      [[.12,.14,-.16],[.24,.3,-.32],[.29,.4,-.44]],
    ];
    spikes.forEach(p=>spike(h,mat,p,.14,7));
  }
  // Forward locks define the forehead rather than hiding the facial features.
  spike(h,mat,[[-.14,.14,.13],[-.13,.04,.22],[-.07,-.085,.235]],.073);
  spike(h,mat,[[.07,.15,.15],[.10,.04,.235],[.15,-.02,.23]],.075);
  spike(h,mat,[[.18,.12,.1],[.24,.01,.13],[.23,-.12,.09]],.05);
  return h;
}

function cape(parent) {
  const cols=10,rows=12,pos=[],idx=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++) {
    const u=i/cols*2-1,v=j/rows,w=.46+v*.37;
    pos.push(u*w,-v*1.48,-.16-v*.28+Math.cos(u*Math.PI*3)*.035*v+u*u*.12);
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=j*(cols+1)+i,b=a+cols+1;idx.push(a,b,a+1,a+1,b,b+1);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
  const c=group(parent,0,1.82,-.06);mesh(c,geo,toon(0xede7db,{side:THREE.DoubleSide}));
  return c;
}

function humanoid(kind,options) {
  const root=new THREE.Group(),rig=group(root),skin=toon(kind==='elder'?0x8da56c:kind==='dende'?0x87bb62:kind==='piccolo'?palette.green:kind==='scout'?0x9e8aa9:palette.skin);
  let gi=toon(palette.orange),pants=gi,undershirt=toon(palette.blue),boots=undershirt;
  const isArmor=kind==='raditz'||kind==='scout',isNamek=['piccolo','dende','elder'].includes(kind);
  if(options.outfit==='crane'){gi=toon(0x51b6b0);pants=toon(0xe4e7d8);undershirt=toon(0x29445a);boots=undershirt;}
  if(options.outfit==='wanderer'){gi=toon(0x7b5192);pants=toon(0x26384c);undershirt=toon(0xcbb786);boots=toon(0x303d4c);}
  if(kind==='piccolo'){gi=toon(palette.purple);pants=gi;undershirt=skin;boots=toon(0x9c693d);}
  if(kind==='dende'){gi=toon(0xefe3bd);pants=toon(0xd4c7a8);undershirt=toon(0x98484d);boots=toon(0x8e694a);}
  if(kind==='elder'){gi=toon(0xe3dbc2);pants=toon(0xb6b39e);undershirt=toon(0x6c7186);boots=toon(0x84765b);}
  if(kind==='roshi'){gi=toon(0xc8723f);pants=toon(0xe8deba);undershirt=skin;boots=toon(0x684633);}
  if(isArmor){gi=toon(kind==='raditz'?0x382e32:0x273d51);pants=gi;undershirt=skin;boots=toon(0xe9e1cc);}
  const torso=group(rig,0,1.21,0);
  const chest=profile(torso,gi,[[.25,0],[.30,.13],[.37,.42],[.405,.60],[.30,.65]],0,0,0,.68);
  addOutline(chest,1.025);
  ball(torso,skin,0,.70,0,.12,.13,.115);
  // Sleeveless crossed gi and a deep, blue V-neck.
  if(kind==='roshi') {
    shape(torso,skin,[[-.12,.65],[.12,.65],[.09,.12],[-.09,.12]],.25);
    for(const side of [-1,1]) {
      line(torso,toon(0xa14d31),[side*.13,.62,.244],[side*.11,.10,.22],.012);
      for(const [x,y] of [[side*.23,.43],[side*.21,.18]]) {
        for(let i=0;i<4;i++)mesh(torso,flatCircleGeo,toon(0xf3dcbb),x+Math.sin(i*TAU/4)*.025,y+Math.cos(i*TAU/4)*.025,.234,.021,.028,1);
      }
    }
  }else if(kind==='dende'||kind==='elder') {
    const collar=profile(torso,undershirt,[[.12,.51],[.145,.65],[.12,.70]],0,0,.005,.85);
    shape(torso,undershirt,[[-.07,.55],[.07,.55],[.075,.12],[-.075,.12]],.253);
    for(const side of [-1,1])line(torso,undershirt,[side*.24,.58,.18],[side*.18,.12,.23],.024);
  }else if(!isArmor) {
    shape(torso,undershirt,[[-.19,.65],[.19,.65],[0,.22]],.25);
    line(torso,gi,[-.24,.65,.20],[.05,.22,.251],.038);
    line(torso,gi,[.24,.65,.20],[-.05,.22,.251],.035);
    line(torso,toon(kind==='piccolo'?0x382b65:0xc85925),[-.19,.16,.188],[-.08,.32,.246],.012);
    line(torso,toon(kind==='piccolo'?0x382b65:0xc85925),[.18,.11,.189],[.10,.26,.24],.011);
  }else{
    const armor=toon(kind==='raditz'?0xa88356:0xe7e6dc),rib=toon(0x634c37);
    profile(torso,armor,[[.27,.14],[.38,.30],[.40,.55],[.32,.62]],0,0,.015,.76);
    for(let i=0;i<4;i++)line(torso,rib,[-.28,.22+i*.075,.286],[.28,.22+i*.075,.286],.013);
    for(const s of [-1,1]){
      const pad=ball(torso,armor,s*.44,.53,0,.24,.12,.25);pad.rotation.z=-s*.25;
      line(torso,rib,[s*.32,.57,.21],[s*.56,.51,.20],.017);
    }
  }
  // Waist wrap, cloth knot, and loose tails give the gi its silhouette.
  const belt=profile(rig,kind==='piccolo'?toon(0x7aa4b2):undershirt,[[.27,0],[.30,.055],[.29,.145]],0,1.10,0,.8);
  ball(rig,undershirt,.04,1.16,.241,.065,.065,.04);
  if(!isArmor){
    const tail1=mesh(rig,new THREE.BoxGeometry(.07,.34,.025),undershirt,.08,.96,.22);tail1.rotation.z=.13;
    const tail2=mesh(rig,new THREE.BoxGeometry(.06,.24,.025),undershirt,-.015,1.01,.24);tail2.rotation.z=-.16;
  }
  const head=group(rig,0,2.05,0);
  const eyes=makeFace(head,skin,{eyes:kind==='roshi'?'glasses':kind==='dende'||kind==='elder'?'gentle':kind==='krillin'?'friendly':'hero',green:isNamek,beard:kind==='roshi',scouter:isArmor,nose:kind!=='krillin',elder:kind==='elder'||kind==='roshi'});
  if(kind==='dende')head.scale.set(1.12,1.09,1.08);
  if(kind==='krillin')head.scale.set(1.035,1.025,1.03);
  if(!isNamek&&kind!=='roshi'&&kind!=='krillin')hair(head,kind==='raditz'?'raditz':kind==='scout'?'scout':'hero');
  if(kind==='krillin') {
    // Six raised temple marks follow the curve of the scalp.
    for(let row=0;row<3;row++)for(const side of [-1,1]) {
      const mark=ball(head,toon(0x8b5540),side*.071,.115+row*.057,.211-row*.025,.021,.019,.008);
      mark.rotation.x=-row*.16;
    }
  }
  if(isNamek) {
    for(const s of [-1,1])spike(head,skin,[[s*.09,.23,.075],[s*.10,.39,.12],[s*.14,.41,.19]],.025,6);
    for(let i=0;i<3;i++)line(head,toon(0x4f833b),[-.14,.17+i*.025,.17],[.14,.17+i*.025,.17],.008);
    if(kind==='piccolo') {
      ball(head,toon(0xe9e8d5),0,.20,-.03,.27,.12,.24);
      for(let i=0;i<3;i++) {
        const band=mesh(head,new THREE.TorusGeometry(.242,.022,5,24),toon(0xcfcfc7),0,.17+i*.035,-.02);
        band.rotation.x=Math.PI/2;band.scale.z=.85;
      }
    }
  }
  const arms=[],forearms=[],legs=[],shins=[];
  for(const s of [-1,1]) {
    const arm=group(rig,s*.395,1.77,0),fore=group(arm,0,-.33,0),leg=group(rig,s*.17,1.08,0),shin=group(leg,0,-.47,0);
    arms.push(arm);forearms.push(fore);legs.push(leg);shins.push(shin);
    ball(arm,kind==='roshi'?gi:skin,0,-.10,0,kind==='roshi'?.17:.13,.20,.14);
    ball(arm,skin,0,-.20,.015,.11,.17,.12);
    ball(fore,skin,0,-.12,.015,.105,.17,.105);
    if(kind!=='roshi' && kind!=='dende')profile(fore,isArmor?boots:undershirt,[[.105,0],[.113,.12],[.097,.14]],0,-.27,.015,1,10);
    ball(fore,skin,0,-.32,.045,.105,.105,.10);
    // Knuckle planes and thumb, rather than anonymous round hands.
    ball(fore,skin,s*.065,-.29,.10,.042,.06,.045);
    line(fore,toon(isNamek?0x4a7334:0xbe8064),[-.056,-.33,.13],[.056,-.33,.13],.008);
    if(kind==='piccolo') {
      ball(arm,toon(palette.pink),s*.10,-.13,.02,.04,.14,.10);
      for(let i=0;i<3;i++)line(arm,toon(0x7c555e),[s*.12,-.08-i*.05,-.025],[s*.12,-.08-i*.05,.07],.009);
      ball(fore,toon(palette.pink),s*.081,-.105,.017,.027,.11,.077);
      for(let i=0;i<3;i++)line(fore,toon(0x7c555e),[s*.10,-.045-i*.045,-.02],[s*.10,-.045-i*.045,.068],.007);
    }
    profile(leg,pants,[[.15,0],[.185,-.12],[.195,-.30],[.12,-.49]],0,0,0,.86);
    profile(shin,pants,[[.12,0],[.135,-.14],[.095,-.29]],0,0,0,.9);
    profile(shin,kind==='roshi'?skin:boots,[[.10,-.38],[.125,-.30],[.13,-.20],[.105,-.16]],0,0,.015,.9);
    const foot=ball(shin,kind==='roshi'?skin:boots,0,-.49,.08,.125,.085,.21);
    if(kind==='roshi') {
      ball(shin,boots,0,-.54,.08,.13,.022,.218);
      line(shin,boots,[-.11,-.47,.09],[0,-.44,.18],.017);line(shin,boots,[.11,-.47,.09],[0,-.44,.18],.017);
    }
    if(kind==='piccolo'){const toe=mesh(shin,new THREE.ConeGeometry(.10,.24,8),boots,0,-.48,.28);toe.rotation.x=Math.PI/2;toe.scale.z=.7;}
    line(shin,isArmor?toon(0xa7a28d):toon(0xd7a24e),[-.11,-.27,.09],[.11,-.27,.09],.018);
    line(leg,toon(isArmor?0x20232c:kind==='piccolo'?0x45316b:0xc85825),[s*.08,-.13,.15],[s*.12,-.35,.11],.01);
  }
  let cloak=null;
  if(kind==='piccolo') {
    cloak=cape(rig);
    for(const s of [-1,1])ball(rig,toon(0xf4eddb),s*.34,1.87,-.035,.29,.14,.28);
    line(rig,toon(0xc7c9bc),[-.28,1.87,.20],[.28,1.87,.20],.025);
    profile(rig,toon(0xf4eddb),[[.13,0],[.25,.09],[.26,.16]],0,1.86,0,.85);
  }
  if(kind==='hero'||kind==='goku'||kind==='krillin') {
    emblem(torso,.43,-.25,true,.14);
    const small=group(torso,-.205,.46,.245);emblem(small,0,0,false,.066);
  }
  if(kind==='roshi') {
    // Weathered turtle shell and a crooked walking staff.
    const shell=ball(rig,toon(0x4c6751),0,1.49,-.29,.38,.50,.17);
    for(let i=-1;i<=1;i++)line(rig,toon(0x2d4b39),[-.27,1.40+i*.15,-.40],[.27,1.40+i*.15,-.40],.018);
    for(const side of [-1,1])line(rig,toon(0x2d4b39),[side*.14,1.11,-.41],[side*.14,1.80,-.40],.014);
    line(rig,toon(0x937247),[-.29,1.88,.09],[-.24,1.18,.16],.03);
    line(rig,toon(0x937247),[.29,1.88,.09],[.24,1.18,.16],.03);
    const staff=group(forearms[1],.11,-.22,.07);staff.name='prop:roshi-staff';
    line(staff,toon(0x855c31),[0,-1.18,0],[.025,1.04,0],.045,8);
    spike(staff,toon(0x855c31),[[.025,.95,0],[.11,1.13,0],[.25,1.15,0]],.055);
  }
  if(kind==='dende'||kind==='elder') {
    for(const s of [-1,1])mesh(torso,new THREE.BoxGeometry(.10,.44,.035),undershirt,s*.23,.38,.24);
    profile(rig,gi,[[.28,0],[.34,.12],[.32,.42],[.27,.62]],0,.57,0,.84);
    if(kind==='elder'){
      rig.scale.set(1.30,.94,1.22);head.scale.set(1.08,1.04,1.07);
      profile(rig,gi,[[.42,0],[.46,.13],[.43,.55],[.30,.94]],0,.20,0,.80);
      for(const s of [-1,1])ball(rig,undershirt,s*.28,1.80,-.01,.20,.15,.21);
      const jewel=ball(torso,toon(0x79a7a8),0,.49,.285,.063,.08,.03);
      cloak=cape(rig);cloak.scale.set(1.1,.85,1);
    }else{
      arms.forEach((arm,i)=>{arm.position.x=(i?1:-1)*.345;arm.scale.set(.86,.94,.86);});
    }
  }
  return {root,rig,torso,head,eyes,arms,forearms,legs,shins,cloak,baseHeight:kind==='raditz'?2.53:kind==='hero'||kind==='goku'?2.80:kind==='elder'?2.30:kind==='dende'?2.51:2.39};
}

function saibaman() {
  const root=new THREE.Group(),rig=group(root),skin=toon(0x75aa4d),dark=toon(0x3b5831),torso=group(rig,0,.95,0);
  const body=ball(torso,skin,0,.15,0,.29,.40,.21);addOutline(body,1.035);
  for(let i=0;i<3;i++)ball(torso,toon(0xadc76b),0,-.05+i*.13,.20,.17,.06,.035);
  const head=group(rig,0,1.60,.10);
  const skull=ball(head,skin,0,0,0,.35,.38,.27);addOutline(skull,1.035);
  for(const s of [-1,1]) {
    spike(head,skin,[[s*.25,.05,0],[s*.43,.12,-.03],[s*.52,.23,-.06]],.1);
    shape(head,dark,[[s*.04,.06],[s*.25,.12],[s*.21,-.075],[s*.08,-.04]],.26);
    ball(head,toon(0xffe2a0),s*.16,.013,.281,.035,.045,.012);
    line(head,dark,[s*.04,.24,.20],[s*.23,.18,.20],.014);
    line(head,dark,[s*.045,-.14,.25],[s*.16,-.18,.21],.01);
  }
  line(head,dark,[0,.32,.17],[0,-.05,.275],.018);
  const arms=[],forearms=[],legs=[],shins=[];
  for(const s of [-1,1]) {
    const a=group(rig,s*.30,1.12,.02),f=group(a,0,-.29,.02),l=group(rig,s*.16,.82,0),k=group(l,0,-.35,.10);
    arms.push(a);forearms.push(f);legs.push(l);shins.push(k);
    ball(a,skin,0,-.12,0,.11,.22,.12);ball(f,skin,0,-.14,0,.095,.20,.105);ball(f,skin,0,-.30,.03,.13,.10,.10);
    for(let i=0;i<3;i++)spike(f,toon(0xf1dfbe),[[i*.06-.06,-.31,.06],[i*.065-.065,-.38,.11],[i*.06-.06,-.42,.16]],.023);
    ball(l,skin,0,-.15,0,.15,.23,.17);ball(k,skin,0,-.15,0,.10,.20,.11);ball(k,skin,0,-.35,.09,.14,.09,.21);
  }
  return{root,rig,torso,head,arms,forearms,legs,shins,baseHeight:2.0};
}

function kingKai() {
  const root=new THREE.Group(),rig=group(root),skin=toon(0x68b0d4),torso=group(rig,0,.78,0),black=toon(0x182a3c),trim=toon(0xe99d40);
  const body=ball(torso,black,0,.30,0,.52,.64,.34);addOutline(body,1.035);
  for(const s of [-1,1])line(torso,trim,[s*.20,.83,.19],[s*.30,-.22,.27],.035);
  const badge=group(torso,0,.37,.342);badge.name='feature:kingkai-emblem';
  mesh(badge,flatCircleGeo,trim,0,0,0,.19,.19,1);mesh(badge,flatCircleGeo,toon(palette.white),0,0,.003,.174,.174,1);
  // Paired block-stroke characters distinguish Kai's emblem from Turtle School.
  for(const y of [.025,.060,.095])line(badge,ink,[-.126,y,.009],[-.025,y,.009],.008);
  for(const x of [-.126,-.075,-.025])line(badge,ink,[x,.025,.009],[x,.095,.009],.008);
  line(badge,ink,[-.075,.022,.009],[-.132,-.032,.009],.008);line(badge,ink,[-.075,.022,.009],[-.019,-.032,.009],.008);
  line(badge,ink,[-.094,-.025,.009],[-.104,-.093,.009],.008);line(badge,ink,[-.053,-.025,.009],[-.053,-.093,.009],.008);
  for(const y of [-.065,.010,.085])line(badge,ink,[.02,y,.009],[.122,y,.009],.009);
  line(badge,ink,[.069,-.09,.009],[.069,.09,.009],.009);
  const head=group(rig,0,1.72,0);makeFace(head,skin,{eyes:'glasses'});head.scale.set(1.25,1.1,1.1);
  mesh(head,new THREE.CylinderGeometry(.26,.28,.11,16),black,0,.285,0);
  mesh(head,new THREE.CylinderGeometry(.3,.3,.025,16),black,0,.23,0);
  for(const s of [-1,1]) {
    line(head,skin,[s*.12,.33,0],[s*.19,.58,.025],.018);
    ball(head,skin,s*.195,.59,.027,.044);
    spike(head,skin,[[s*.22,0,0],[s*.38,.02,-.01],[s*.43,.13,-.02]],.08);
  }
  const arms=[],forearms=[],legs=[],shins=[];
  for(const s of [-1,1]) {
    const a=group(rig,s*.43,1.24,0),f=group(a,0,-.23,0),l=group(rig,s*.20,.55,0),k=group(l,0,-.22,0);
    arms.push(a);forearms.push(f);legs.push(l);shins.push(k);
    ball(a,black,0,-.10,0,.15,.22,.15);ball(f,skin,0,-.14,.04,.105,.17,.10);
    ball(l,black,0,-.08,0,.14,.19,.14);ball(k,black,0,-.10,0,.13,.18,.13);ball(k,toon(0x74573c),0,-.23,.10,.17,.09,.24);
  }
  return{root,rig,torso,head,arms,forearms,legs,shins,baseHeight:2.39};
}

function trainingDummy() {
  const root=new THREE.Group(),wood=toon(0xa57d4b),straw=toon(0xccb37a),wrap=toon(0x6c6648);
  mesh(root,new THREE.CylinderGeometry(.11,.15,1.8,10),wood,0,.9,0);
  mesh(root,new THREE.CylinderGeometry(.32,.3,.72,12),straw,0,1.25,0);
  ball(root,straw,0,1.92,0,.24,.27,.23);
  for(const s of [-1,1])line(root,wood,[s*.18,1.47,0],[s*.62,1.4,0],.075,8);
  for(let i=0;i<4;i++) {
    const ring=mesh(root,new THREE.TorusGeometry(.31,.018,5,16),wrap,0,1.01+i*.16,0);ring.rotation.x=Math.PI/2;
  }
  const target=group(root,0,1.32,.318);
  mesh(target,flatCircleGeo,toon(0xb1543b),0,0,0,.15,.15,1);
  mesh(target,flatCircleGeo,toon(0xe7d6ae),0,0,.003,.095,.095,1);
  mesh(target,flatCircleGeo,toon(0xb1543b),0,0,.006,.04,.04,1);
  return{root,rig:root,head:null,arms:[],forearms:[],legs:[],shins:[],baseHeight:2.2};
}

export function createActor(kind='hero',options={}) {
  kind=String(kind).toLowerCase().replace(/[\s_-]/g,'');
  if(['kingkai','kaio','kai'].includes(kind))kind='kingkai';
  if(['namekscout','soldier','friezasoldier','friezascout'].includes(kind))kind='scout';
  if(['training','trainingdummy','woodendummy'].includes(kind))kind='dummy';
  if(!['hero','goku','bulma','krillin','roshi','piccolo','raditz','scout','saibaman','dende','elder','kingkai','dummy'].includes(kind))kind='hero';
  const model=kind==='bulma'?bulma():kind==='saibaman'?saibaman():kind==='kingkai'?kingKai():kind==='dummy'?trainingDummy():humanoid(kind,options);
  const {root,rig,torso,head,eyes,arms,forearms,legs,shins,cloak}=model;
  root.name=`actor:${kind}`;
  const defaultActivity=options.activity||({bulma:'radar',roshi:'relaxed',krillin:'relaxed',piccolo:'meditating',dende:'healing',elder:'teaching',kingkai:'teaching'}[kind]||'idle');
  root.userData.character={kind,visualVersion:3,defaultActivity};
  const baseScale=kind==='dende'?.68:kind==='krillin'?.77:kind==='roshi'?.86:kind==='bulma'?.96:kind==='piccolo'?1.06:kind==='raditz'?1.12:kind==='hero'||kind==='goku'?.89:kind==='elder'?1.2:1;
  const scale=baseScale*clamp(options.scale??1,.2,3);root.scale.setScalar(scale);
  mergeRigidDetails(rig);
  const shadow=groundShadow(root,kind==='kingkai'?1.6:1.4);
  const sharedGeometries=new Set([sphereGeo,lowSphereGeo,cylinderGeo,coneGeo,flatCircleGeo]),sharedMaterials=new Set([...matCache.values(),outlineMat]);
  const ownedGeometries=new Set(),ownedMaterials=new Set(),tintClones=new Map();
  root.traverse(object=>{if(!object.isMesh)return;if(!sharedGeometries.has(object.geometry))ownedGeometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])if(material&&!sharedMaterials.has(material))ownedMaterials.add(material);});
  let elapsed=0,gaitPhase=0,sway=0,deadBlend=0,moveBlend=0,flightBlend=0,guardBlend=0,chargeBlend=0,dodgeBlend=0,runBlend=0,talkBlend=0,disposed=false;
  const blinkOffset=[...kind].reduce((sum,char)=>sum+char.charCodeAt(0),0)*.013;
  const neutralPosition=rig.position.clone();
  const joints=[rig,head,torso,...arms,...forearms,...legs,...shins,cloak];
  const jointNames=['rig','head','torso','arm-left','arm-right','forearm-left','forearm-right','leg-left','leg-right','shin-left','shin-right','cape'];
  joints.forEach((joint,i)=>{if(joint&&joint!==root)joint.name=`bone:${jointNames[i]}`;});
  const targetPose=new Float64Array(joints.length*3),pose=new Float64Array(joints.length*3);
  const smooth=(from,to,rate,dt)=>from+(to-from)*(-Math.expm1(-rate*dt));
  const ease=(x)=>{x=clamp(x,0,1);return x*x*(3-2*x);};
  const mix=(a,b,w)=>a+(b-a)*w;
  function setJoint(index,x=0,y=0,z=0){targetPose[index*3]=x;targetPose[index*3+1]=y;targetPose[index*3+2]=z;}
  function blendJoint(index,x,y,z,w){const p=index*3;targetPose[p]=mix(targetPose[p],x,w);targetPose[p+1]=mix(targetPose[p+1],y,w);targetPose[p+2]=mix(targetPose[p+2],z,w);}
  return{
    group:root,height:model.baseHeight*scale,
    update(dt,{time,moving=0,moveSpeed,attacking=0,attackActive=false,attackKind='melee',combo=1,charging=false,flying=false,verticalSpeed=0,dodging=0,blocking=false,hurt=0,dead=false,talking=0,activity=defaultActivity,lookYaw=0,lookPitch=0}={}) {
      dt=clamp(dt,0,.1);elapsed+=dt;const t=Number.isFinite(time)?time:elapsed;
      const move=clamp(moving,0,1),attack=clamp(attacking,0,1),impact=clamp(hurt,0,1),isAttack=attackActive||attack>0;
      const speed=Number.isFinite(moveSpeed)?Math.abs(moveSpeed):move*5.5,run=clamp((speed-5)/5,0,1),climb=clamp(verticalSpeed/12,-1,1);
      const moveDelta=moveBlend-move,runDelta=runBlend-run;
      // Integrate the two exponential envelopes so cadence does not accumulate
      // a different phase at 30, 60, or 120 updates per second.
      const area14=-Math.expm1(-14*dt)/14,area10=-Math.expm1(-10*dt)/10,area24=-Math.expm1(-24*dt)/24;
      const movementTime=move*dt+moveDelta*area14;
      const runningTime=move*run*dt+run*moveDelta*area14+move*runDelta*area10+moveDelta*runDelta*area24;
      gaitPhase+=(kind==='saibaman'?13:9.5)*movementTime+(kind==='saibaman'?0:3.5)*runningTime;
      moveBlend=smooth(moveBlend,move,14,dt);runBlend=smooth(runBlend,run,10,dt);
      flightBlend=smooth(flightBlend,flying?1:0,9,dt);guardBlend=smooth(guardBlend,blocking?1:0,20,dt);
      chargeBlend=smooth(chargeBlend,charging?1:0,12,dt);dodgeBlend=smooth(dodgeBlend,clamp(dodging,0,1),24,dt);
      deadBlend=smooth(deadBlend,dead?1:0,8,dt);
      talkBlend=smooth(talkBlend,clamp(talking,0,1),10,dt);
      const stride=Math.sin(gaitPhase),doubleStride=Math.cos(gaitPhase*2),groundMove=moveBlend*(1-flightBlend),breath=Math.sin(t*2.2);
      if(kind==='dummy') {
        sway=smooth(sway,impact*.22,15,dt);
        rig.rotation.z=Math.sin(t*16)*sway;return;
      }
      rig.position.x=neutralPosition.x+Math.sin(gaitPhase)*groundMove*.015;
      rig.position.y=neutralPosition.y+((1-doubleStride)*groundMove*(.018+runBlend*.016)+breath*.012+flightBlend*Math.sin(t*2.6)*.035-dodgeBlend*.12)*(1-deadBlend);
      rig.position.z=neutralPosition.z;
      setJoint(0,mix(groundMove*(.08+runBlend*.13),.12+moveBlend*(.25+runBlend*.18)-climb*.08,flightBlend)-impact*.16+dodgeBlend*.24,0,-deadBlend*1.34+Math.sin(t*5)*impact*.08);
      setJoint(1,mix(Math.sin(t*.7)*.025,-.12-moveBlend*.15-climb*.13,flightBlend),isAttack?0:Math.sin(t*.45)*.07*(1-moveBlend),-stride*groundMove*.015);
      setJoint(2,breath*.007,stride*groundMove*.055,0);
      for(let i=0;i<2;i++) {
        const side=i===0?-1:1,swing=stride*side*groundMove;
        setJoint(3+i,-.12+swing*(.55+runBlend*.2)-runBlend*groundMove*.22,0,side*(.09+groundMove*.035));
        setJoint(5+i,-.22-runBlend*groundMove*.55-Math.max(0,-swing)*.4,0,0);
        setJoint(7+i,-swing*(.62+runBlend*.2),0,side*.025);
        setJoint(9+i,Math.max(0,swing)*(.72+runBlend*.35),0,0);
        blendJoint(3+i,-.38,0,side*(.31+breath*.012),chargeBlend);
        blendJoint(5+i,-.72,0,0,chargeBlend);blendJoint(7+i,-.12,0,side*.06,chargeBlend);blendJoint(9+i,.2,0,0,chargeBlend);
        blendJoint(3+i,.16+moveBlend*.24,side*-.04,side*.16,flightBlend);
        blendJoint(5+i,-.23-moveBlend*.12,0,0,flightBlend);
        blendJoint(7+i,.18+i*.08+moveBlend*.15+climb*.08,0,side*.035,flightBlend);
        blendJoint(9+i,.16+Math.sin(t*2.1+i*.8)*.035,0,0,flightBlend);
        blendJoint(3+i,-1.34,side*.15,side*.24,guardBlend);blendJoint(5+i,-1.18,0,0,guardBlend);
        blendJoint(3+i,.30,0,side*.20,dodgeBlend);blendJoint(5+i,-.55,0,0,dodgeBlend);
        blendJoint(7+i,-.33+i*.56,0,side*.12,dodgeBlend);blendJoint(9+i,.65-i*.36,0,0,dodgeBlend);
      }
      const idleWeight=(1-moveBlend)*(1-flightBlend)*(1-chargeBlend)*(1-guardBlend)*(1-dodgeBlend)*(1-deadBlend)*(isAttack?0:1);
      const speech=talkBlend*idleWeight,gesture=Math.sin(t*3.2)*.12+Math.sin(t*5.1)*.045;
      if(activity==='radar'||activity==='working') {
        blendJoint(3,-.62,.12,.16,idleWeight);blendJoint(5,-1.35,-.15,0,idleWeight);
        blendJoint(4,activity==='working'?-.86:-.27,0,-.10,idleWeight);blendJoint(6,activity==='working'?-1.1+Math.sin(t*2)*.09:-.43,0,0,idleWeight);
        targetPose[3]+=.13*idleWeight*(1-talkBlend);targetPose[7]+=.06*idleWeight;
        blendJoint(4,-.64-gesture,-.13,.25,speech);blendJoint(6,-.90+gesture,0,0,speech);
      }else if(activity==='meditating'||activity==='meditation') {
        blendJoint(3,-.95,-.20,.52,idleWeight);blendJoint(5,-1.12,.30,.05,idleWeight);
        blendJoint(4,-.91,.20,-.54,idleWeight);blendJoint(6,-1.18,-.30,-.05,idleWeight);
        targetPose[3]+=.06*idleWeight;
        blendJoint(4,-.71-gesture,.16,.12,speech*.7);blendJoint(6,-1.02,0,0,speech*.7);
      }else if(activity==='healing') {
        for(let i=0;i<2;i++){const side=i?1:-1;blendJoint(3+i,-.62,side*.12,-side*.25,idleWeight);blendJoint(5+i,-1.22,0,0,idleWeight);}
        targetPose[3]+=.05*idleWeight;
        blendJoint(4,-.80-gesture,.07,.18,speech);blendJoint(6,-.87,0,0,speech);
      }else if(activity==='relaxed') {
        if(kind==='roshi') {
          blendJoint(3,-.12,0,-.13,idleWeight);blendJoint(5,-.28,0,0,idleWeight);
          blendJoint(4,-.06,0,.08,idleWeight);blendJoint(6,-.07,0,0,idleWeight);
          targetPose[0]+=.035*idleWeight;
          blendJoint(3,-.72-gesture,.15,-.30,speech);blendJoint(5,-1.0,0,0,speech);
        }else{
          blendJoint(3,-.54,0,-.16,idleWeight);blendJoint(5,-.95,0,0,idleWeight);
          blendJoint(4,-.40,0,.16,idleWeight);blendJoint(6,-.75,0,0,idleWeight);
          blendJoint(4,-.85-gesture,-.08,.25,speech);blendJoint(6,-.85+gesture,0,0,speech);
        }
      }else if(activity==='teaching') {
        for(let i=0;i<2;i++){const side=i?1:-1;blendJoint(3+i,-.35,side*.06,side*.15,idleWeight);blendJoint(5+i,-.80,0,0,idleWeight);}
        if(kind==='elder')targetPose[0]+=.055*idleWeight;
        blendJoint(4,-.72-gesture,.05,.32,speech);blendJoint(6,-.72,0,0,speech);
      }else if(speech>0){blendJoint(4,-.66-gesture,0,.20,speech);blendJoint(6,-1.0,0,0,speech);}
      targetPose[3]+=(clamp(lookPitch,-.5,.5)+Math.sin(t*5.4)*speech*.035)*(1-deadBlend);
      targetPose[4]+=clamp(lookYaw,-.8,.8)*(1-deadBlend);
      if(isAttack&&!blocking&&!dead){
        // The impact plateau starts at .33, matching the live .13/.37 hit time.
        // Blend pose amplitudes; never filter the attack clock or delay damage.
        const wind=ease(attack/.17),hit=ease((attack-.17)/.16),recover=1-ease((attack-.43)/.57),drive=hit*recover,coil=wind*(1-hit),weight=1-ease((attack-.76)/.24);
        if(attackKind==='disc') {
          const release=ease((attack-.61)/.14),fade=1-ease((attack-.88)/.12),raise=ease(attack/.15)*fade;
          blendJoint(4,mix(-2.85,-1.45,release),mix(-.12,-.30,release),mix(.32,-.17,release),raise);
          blendJoint(6,mix(-.25,-.08,release),0,.12*(1-release),raise);
          blendJoint(3,-.65,.12,-.45,raise);blendJoint(5,-.95,0,0,raise);
          targetPose[1]+=(-.18*(1-release)+.24*release)*raise;targetPose[7]=-.12*raise;
        }else if(attackKind==='beam') {
          const push=ease((attack-.57)/.2),fade=1-ease((attack-.9)/.1),gather=ease(attack/.18)*fade;
          for(let i=0;i<2;i++) {
            const side=i===0?-1:1;blendJoint(3+i,mix(-.6,-1.63,push),side*mix(-.35,.13,push),side*mix(-.30,.12,push),gather);
            blendJoint(5+i,mix(-1.25,-.10,push),0,0,gather);
          }
          targetPose[0]+=.10*push*gather;targetPose[1]-=.18*(1-push)*gather;
        }else if(attackKind==='blast') {
          blendJoint(4,-.60-1.05*drive+.22*coil,0,-.08*drive,weight);
          blendJoint(6,-.8+.75*drive,0,0,weight);blendJoint(3,-.70,.08,-.14,weight);blendJoint(5,-1.10,0,0,weight);
          targetPose[1]+=(.15*drive-.12*coil);targetPose[0]-=.05*drive;
        }else if(Math.round(combo)===3) {
          // The finisher changes silhouette: chamber the knee, extend, then reset.
          blendJoint(8,-.20-.72*coil-1.45*drive,0,-.07*drive,weight);
          blendJoint(10,.16+1.15*coil-.10*drive,0,0,weight);
          blendJoint(3,-.8,0,-.23,weight);blendJoint(5,-1.05,0,0,weight);
          blendJoint(4,-.48,0,.48,weight);blendJoint(6,-.72,0,0,weight);
          targetPose[0]-=.22*drive;targetPose[1]+=.22*drive-.12*coil;
        }else {
          const arm=Math.round(combo)===2?1:0,other=1-arm,side=arm===0?-1:1;
          blendJoint(3+arm,-.28+.27*coil-1.43*drive,side*-.10*drive,-side*.08*drive,weight);
          blendJoint(5+arm,-.90-.22*coil+.84*drive,0,0,weight);
          blendJoint(3+other,-.83,other===0?-.08:.08,other===0?-.17:.17,weight);
          blendJoint(5+other,-1.07,0,0,weight);
          targetPose[1]+=side*(.24*drive-.18*coil);targetPose[0]+=.07*drive;
          targetPose[7]-=side*.10*drive;
        }
      }
      if(cloak)setJoint(11,Math.sin(t*2.6)*.035+moveBlend*.12+flightBlend*.35,0,Math.sin(t*1.8)*.028);
      for(let i=0;i<joints.length;i++) {
        const joint=joints[i];if(!joint)continue;
        const rate=i===11?10:isAttack&&i>=3?54:isAttack&&i===0?38:24;
        const a=-Math.expm1(-rate*dt),p=i*3;
        for(let axis=0;axis<3;axis++)pose[p+axis]+=(targetPose[p+axis]-pose[p+axis])*a;
        joint.rotation.set(pose[p],pose[p+1],pose[p+2]);
      }
      shadow.visible=flightBlend<.5;shadow.material.opacity=1-flightBlend;
      if(eyes){const cycle=(Math.max(0,t)+blinkOffset)%4.7,blink=cycle<.16?Math.sin(cycle/.16*Math.PI):0;eyes.scale.y=1-blink*.94;}
    },
    setTint(color){
      if(disposed)return;
      // Clone each shared material once per actor, including repeated tint calls.
      const tint=new THREE.Color(color),changed=new Set();
      root.traverse(o=>{if(!o.isMesh||!o.material?.isMeshToonMaterial)return;let material=o.material;
        if(!ownedMaterials.has(material)){if(!tintClones.has(material)){const clone=material.clone();tintClones.set(material,clone);ownedMaterials.add(clone);}material=tintClones.get(material);o.material=material;}
        if(!changed.has(material)){material.color.lerp(tint,.35);changed.add(material);}
      });
    },
    dispose(){
      if(disposed)return;disposed=true;
      root.removeFromParent();
      for(const geometry of ownedGeometries)geometry.dispose();
      for(const material of ownedMaterials)material.dispose();
      ownedGeometries.clear();ownedMaterials.clear();tintClones.clear();
    }
  };
}

export function createEffects(scene) {
  const root=new THREE.Group();root.name='combat-effects';scene.add(root);
  const count=360,particleGeo=new THREE.IcosahedronGeometry(1,0),particleMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.94,depthWrite:false,blending:THREE.AdditiveBlending});
  const particles=new THREE.InstancedMesh(particleGeo,particleMat,count);particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);particles.frustumCulled=false;root.add(particles);
  const values=Array.from({length:count},()=>({life:0,max:1,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:.05}));
  const temp=new THREE.Object3D(),colorTemp=new THREE.Color();let cursor=0;
  for(let i=0;i<count;i++){temp.scale.setScalar(0);temp.updateMatrix();particles.setMatrixAt(i,temp.matrix);particles.setColorAt(i,colorTemp.set(0xffffff));}
  const ringGeo=new THREE.TorusGeometry(1,.022,4,40),rings=[];
  for(let i=0;i<14;i++){
    const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const m=new THREE.Mesh(ringGeo,mat);m.visible=false;root.add(m);rings.push({mesh:m,life:0,max:.5,size:1});
  }
  const beamGeo=new THREE.CylinderGeometry(1,1,1,10,1,true),beams=[];
  for(let i=0;i<8;i++) {
    const g=new THREE.Group(),outerMat=new THREE.MeshBasicMaterial({color:0x79d8ff,transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false}),coreMat=outerMat.clone();coreMat.color.set(0xffffff);coreMat.opacity=.95;
    const outer=new THREE.Mesh(beamGeo,outerMat),core=new THREE.Mesh(beamGeo,coreMat);g.add(outer,core);g.visible=false;root.add(g);beams.push({group:g,outer,core,life:0,max:.3,width:.2});
  }
  let ringCursor=0,beamCursor=0;
  function ring(position,color=0xffc554,size=1,vertical=false) {
    const r=rings[ringCursor++%rings.length];r.life=r.max=.52;r.size=size;r.mesh.position.copy(position);r.mesh.position.y+=.025;
    r.mesh.rotation.set(vertical?0:Math.PI/2,0,Math.random()*TAU);r.mesh.material.color.set(color);r.mesh.visible=true;
  }
  function burst(position,color=0xffc554,power=1) {
    const amount=Math.min(72,Math.round(15+power*16));
    for(let n=0;n<amount;n++) {
      const p=values[cursor],theta=Math.random()*TAU,u=Math.random()*2-1,r=Math.sqrt(1-u*u),speed=(1+Math.random()*4)*Math.sqrt(power);
      Object.assign(p,{life:.3+Math.random()*.4,max:.7,x:position.x,y:position.y,z:position.z,vx:Math.cos(theta)*r*speed,vy:u*speed+1,vz:Math.sin(theta)*r*speed,size:(.025+Math.random()*.05)*Math.sqrt(power)});
      particles.setColorAt(cursor,colorTemp.set(color).lerp(new THREE.Color(0xffffff),Math.random()*.65));cursor=(cursor+1)%count;
    }
    particles.instanceColor.needsUpdate=true;
    if(power>=.6)ring(position,color,Math.min(3,power*.6),true);
  }
  function beam(start,end,color=0x63dcff,width=.25,duration=.3) {
    const b=beams[beamCursor++%beams.length],d=new THREE.Vector3().subVectors(end,start),length=d.length();
    if(length<.001)return;
    b.life=b.max=Math.max(.05,duration);b.width=width;b.group.position.copy(start).lerp(end,.5);b.group.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
    b.outer.scale.set(width,length,width);b.core.scale.set(width*.34,length,width*.34);b.outer.material.color.set(color);b.group.visible=true;
    burst(end,color,1.4);ring(start,color,width*2,true);
  }
  return{
    group:root,burst,ring,beam,
    update(dt,time=0) {
      dt=Math.min(.1,Math.max(0,dt));
      for(let i=0;i<count;i++) {
        const p=values[i];p.life=Math.max(0,p.life-dt);
        if(p.life>0){p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=5*dt;p.vx*=1-dt*1.4;p.vz*=1-dt*1.4;temp.position.set(p.x,p.y,p.z);temp.scale.setScalar(p.size*Math.min(1,p.life*5));temp.rotation.set(time*3+i,time*2+i,0);}
        else temp.scale.setScalar(0);
        temp.updateMatrix();particles.setMatrixAt(i,temp.matrix);
      }
      particles.instanceMatrix.needsUpdate=true;
      for(const r of rings){if(r.life<=0)continue;r.life-=dt;const a=1-r.life/r.max;r.mesh.scale.setScalar(r.size*(.2+a*2.5));r.mesh.material.opacity=Math.max(0,1-a);r.mesh.visible=r.life>0;}
      for(const b of beams){if(b.life<=0)continue;b.life-=dt;b.group.visible=b.life>0;const a=Math.max(0,b.life/b.max);b.outer.material.opacity=.55*a;b.core.material.opacity=a;b.outer.scale.x=b.outer.scale.z=b.width*(.85+Math.sin(time*70)*.10);}
    },
    dispose(){root.removeFromParent();particleGeo.dispose();particleMat.dispose();ringGeo.dispose();beamGeo.dispose();rings.forEach(r=>r.mesh.material.dispose());beams.forEach(b=>{b.outer.material.dispose();b.core.material.dispose();});}
  };
}

export function createAura(actorGroup,color=0x80dfff) {
  const root=new THREE.Group();root.name='ki-aura';actorGroup.add(root);
  const geo=new THREE.LatheGeometry([[.12,0],[.48,.15],[.65,.7],[.63,1.35],[.53,1.9],[.31,2.55],[0,3.1]].map(([r,y])=>new THREE.Vector2(r,y)),24);
  const mat=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uStrength:{value:0},uColor:{value:new THREE.Color(color)}},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`uniform float uTime;varying vec3 vNormal;varying vec3 vView;varying vec3 vPos;void main(){vec3 p=position;float wave=sin(p.y*9.0-uTime*8.0+atan(p.z,p.x)*5.0)*.045;p.xz*=1.0+wave;vec4 mv=modelViewMatrix*vec4(p,1.0);vNormal=normalize(normalMatrix*normal);vView=-mv.xyz;vPos=p;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform float uTime;uniform float uStrength;uniform vec3 uColor;varying vec3 vNormal;varying vec3 vView;varying vec3 vPos;void main(){float rim=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),2.4);float flame=.6+.4*sin(vPos.y*12.0-uTime*10.0+atan(vPos.z,vPos.x)*7.0);float edge=smoothstep(0.0,.3,vPos.y)*(1.0-smoothstep(2.1,3.1,vPos.y));float a=(rim*.42+flame*.035)*edge*uStrength;gl_FragColor=vec4(mix(uColor,vec3(1.0),rim*.3),a);}`
  });
  const shell=new THREE.Mesh(geo,mat);root.add(shell);
  const ringMaterial=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending});
  const ringGeometry=new THREE.TorusGeometry(.65,.015,4,48),r1=new THREE.Mesh(ringGeometry,ringMaterial),r2=new THREE.Mesh(ringGeometry,ringMaterial);r1.rotation.x=r2.rotation.x=Math.PI/2;root.add(r1,r2);
  const pointCount=32,pos=new Float32Array(pointCount*3),seeds=Array.from({length:pointCount},()=>Math.random());
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const pm=new THREE.PointsMaterial({color,size:.045,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending});const pts=new THREE.Points(pg,pm);root.add(pts);root.visible=false;let current=0;
  return{
    group:root,
    update(dt,time,strength=0){
      current=THREE.MathUtils.lerp(current,clamp(strength,0,2),Math.min(1,dt*9));root.visible=current>.015;if(!root.visible)return;
      mat.uniforms.uTime.value=time;mat.uniforms.uStrength.value=current;
      root.scale.setScalar(1+Math.sin(time*18)*.02);r1.position.y=.08+(time*.7%1)*.6;r2.position.y=.05+(time*.7+.5)%1*.6;
      ringMaterial.opacity=current*.30;
      for(let i=0;i<pointCount;i++){const s=seeds[i],a=s*TAU+time*.4,h=(s*3+time*.9)%3;pos[i*3]=Math.cos(a)*(.45+s*.18);pos[i*3+1]=h;pos[i*3+2]=Math.sin(a)*(.45+s*.18);}
      pg.attributes.position.needsUpdate=true;pm.opacity=Math.min(.9,current*.75);
    },
    dispose(){root.removeFromParent();geo.dispose();mat.dispose();ringGeometry.dispose();ringMaterial.dispose();pg.dispose();pm.dispose();}
  };
}
