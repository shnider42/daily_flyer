// Articulated road bikes and riders, in metres. A part is shared by the whole
// field, including both sides of paired limbs. Only its instance transforms move.
import * as THREE from './three.module.js';
import {bikePose,ragdoll} from './ragdoll.js';

const TAU = 2 * Math.PI;
const CAP = 64;
const KIT = -1, TRIM = -2, SKIN = -3;
const INK = 0x151d2b, CARBON = 0x222e40, BIB = 0x162039, LITE = 0xfaf9f0;
const METAL = 0x9ca6b0, DARK = 0x0d141e;
const Y = new THREE.Vector3(0, 1, 0);
const colors = new Map();
const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const clamp = a => Math.min(1, Math.max(0, a));
function pigment(c) {
  if (!colors.has(c)) colors.set(c, c < 0 ? [c,0,0] : new THREE.Color(c).toArray());
  return colors.get(c);
}

// Build each rigid section once. Each profile row is [height, width radius,
// depth radius, colour of band below, optional fore/aft offset].
function shape(detail) {
  const p=[], index=[], color=[];
  function vert(v,c) {
    p.push(v.x,v.y,v.z);
    color.push(...pigment(c));
    return p.length/3-1;
  }
  function bands(rows,n,center=[0,0,0],q) {
    let prev, start;
    for (let j=0;j<rows.length;j++) {
      const [y,x,z,c,dz=0] = rows[j];
      const ring = [];
      for (let i=0;i<n;i++) {
        const a=i*TAU/n;
        const pt=vec(x*Math.sin(a),y,z*Math.cos(a)+dz);
        if (q) pt.applyQuaternion(q);
        pt.x+=center[0]; pt.y+=center[1]; pt.z+=center[2];
        ring.push(pt);
      }
      if (j>0) {
        if (j===1 || rows[j-1][3]!==c) start=prev.map(v=>vert(v,c));
        const end = ring.map(v=>vert(v,c));
        for (let i=0;i<n;i++) {
          const k=(i+1)%n;
          index.push(start[i],start[k],end[k], start[i],end[k],end[i]);
        }
        if (j===1) for(let i=2;i<n;i++) index.push(start[0],start[i],start[i-1]);
        if (j===rows.length-1) for(let i=2;i<n;i++) index.push(end[0],end[i-1],end[i]);
        start=end;
      }
      prev=ring;
    }
  }
  function rod(a,b,r,c,r2=r,n=detail?6:4) {
    const v=vec(...b).sub(vec(...a));
    const q=new THREE.Quaternion().setFromUnitVectors(Y,v.clone().normalize());
    bands([[0,r,r],[v.length(),r2,r2,c]],n,a,q);
  }
  function oval(center,r,c,n=detail?8:5) {
    const [x,y,z] = r;
    bands([[-y,x*.44,z*.44],[0,x,z,c],[y,x*.44,z*.44,c]],n,center);
  }
  function box(center,d,c,angle=0) {
    const [x,y,z]=d.map(a=>a/2);
    // Start from a diamond, then scale on the horizontal axes.
    const j=p.length;
    bands([[-y,Math.SQRT2,Math.SQRT2],[y,Math.SQRT2,Math.SQRT2,c]],4,[0,0,0],
      new THREE.Quaternion().setFromAxisAngle(Y,Math.PI/4));
    for(let i=j;i<p.length;i+=3) {
      const v=vec(p[i]*x,p[i+1],p[i+2]*z).applyAxisAngle(vec(1,0,0),angle);
      p[i]=v.x+center[0]; p[i+1]=v.y+center[1]; p[i+2]=v.z+center[2];
    }
  }
  function geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }
  return {bands,rod,oval,box,vert,index,geometry};
}

function wheel(detail) {
  const {vert,index,rod,geometry}=shape(detail);
  const n=detail ? 40 : 18;
  // Rotate a narrow tire and deep-section carbon rim around the axle.
  const profile=detail ?
    [[.283,-.012],[.325,-.017,CARBON],[.34,-.009,DARK],[.34,.009,DARK],
      [.325,.017,DARK],[.283,.012,CARBON],[.283,-.012,INK]] :
    [[.286,-.014],[.34,-.014,INK],[.34,.014,DARK],[.286,.014,INK],[.286,-.014,INK]];
  for (let j=1;j<profile.length;j++) {
    let row,lastColor;
    for(let i=0;i<=n;i++) {
      const a=i*TAU/n;
      const mark=detail && (j===1||j===5) && (i%20===2 || i%20===3);
      const c=mark ? LITE : profile[j][2];
      const edge=angle=>[j-1,j].map(k=>vert(vec(profile[k][1],Math.cos(angle)*profile[k][0],Math.sin(angle)*profile[k][0]),c));
      if(row && lastColor!==c) row=edge(a-TAU/n);
      const pair=edge(a);
      if (row) index.push(row[0],pair[0],pair[1],row[0],pair[1],row[1]);
      row=pair;
      lastColor=c;
    }
  }
  rod([-.044,0,0],[.044,0,0],.024,METAL);
  for (let i=0; i<(detail?10:5);i++) {
    const a=i*TAU/(detail?10:5);
    rod([i%2?.026:-.026,0,0],[0,.288*Math.cos(a),.288*Math.sin(a)],detail?.0024:.005,0x59616c,.0025,3);
  }
  return geometry();
}

function frame(detail) {
  const {rod,oval,geometry}=shape(detail);
  const bb=[0,.276,.083], seat=[0,.787,.201], crown=[0,.642,-.411], head=[0,.818,-.35];
  rod(bb,seat,.031,KIT,.026);
  rod(bb,crown,.036,KIT,.031);
  rod(seat,head,.021,KIT,.023);
  rod(crown,head,.03,TRIM);
  rod(seat,[0,.964,.244],.019,INK);
  oval([0,.958,.223],[.079,.027,.125],INK);
  rod(head,[0,.872,-.462],.023,INK);
  rod([-.2,.872,-.462],[.2,.872,-.462],.016,CARBON);
  for(const side of [-1,1]) {
    const rear=[side*.041,.34,.505], front=[side*.037,.34,-.525];
    rod(bb,rear,.015,KIT,.012);
    rod(seat,rear,.013,TRIM,.009);
    rod(crown,front,.021,KIT,.013);
    const x=side*.2;
    rod([x,.872,-.462],[x,.875,-.562],.018,INK);
    if (detail) {
      rod([x,.874,-.555],[x,.821,-.59],.018,INK);
      rod([x,.821,-.59],[x,.767,-.559],.017,INK);
      rod([x,.767,-.559],[x,.755,-.475],.016,TRIM);
      rod([x,.9,-.58],[x,.802,-.614],.01,METAL,.007);
      rod([x,.854,-.56],[x,.903,-.58],.018,INK);
    }
  }
  if (detail) {
    // Cage bottle, down tube wordmark bars, chain, cassette and chainring.
    rod([0,.418,.01],[0,.551,-.149],.037,LITE);
    rod([0,.549,-.148],[0,.565,-.168],.038,TRIM,.023);
    rod([0,.565,-.168],[0,.575,-.179],.024,INK,.011);
    rod([0,.465,-.172],[0,.553,-.29],.036,LITE,.035);
    rod([0,.553,-.29],[0,.574,-.318],.035,INK);
    rod([.039,.276,.083],[.053,.276,.083],.097,INK,.097,16);
    rod([.054,.276,.083],[.056,.276,.083],.075,METAL,.075,14);
    rod([.025,.34,.505],[.055,.34,.505],.049,METAL,.036,10);
    rod([.049,.37,.083],[.049,.38,.505],.004,INK);
    rod([.049,.18,.083],[.049,.3,.505],.004,INK);
    rod([.051,.33,.5],[.051,.227,.55],.011,INK);
  }
  return geometry();
}
function crank(detail) {
  const {rod,geometry}=shape(detail);
  for(const side of [-1,1]) {
    rod([side*.067,0,0],[side*.072,side*.166,0],.017,CARBON,.012);
    rod([side*.071,side*.166,0],[side*.126,side*.166,0],.011,METAL);
  }
  return geometry();
}
function trunk(detail) {
  const {bands,rod,box,geometry}=shape(detail);
  bands([[-.105,.101,.09],[-.055,.156,.116,BIB],[.055,.16,.121,BIB],
    [.092,.15,.118,TRIM],[.116,.15,.117,INK],[.23,.142,.115,KIT],
    [.375,.174,.131,KIT],[.403,.179,.131,TRIM],[.486,.201,.113,KIT],
    [.533,.173,.088,KIT],[.568,.077,.074,KIT],[.58,.072,.067,INK]],detail?12:7);
  rod([0,.571,0],[0,.67,.011],.064,SKIN,.056);
  if (detail) {
    rod([0,.118,-.119],[0,.225,-.116],.004,CARBON);
    rod([0,.225,-.116],[0,.395,-.134],.004,CARBON);
    rod([0,.395,-.134],[0,.49,-.117],.004,CARBON);
    rod([0,.49,-.117],[0,.573,-.07],.004,CARBON);
    box([0,.541,-.09],[.012,.032,.009],METAL,.51);
    for(const x of [-.118,.118]) rod([x,.22,.077],[x*1.23,.475,.085],.007,TRIM);
  }
  return geometry();
}
function helmet(detail) {
  const {bands,oval,box,rod,geometry}=shape(detail);
  const n=detail?12:6;
  bands([[-.121,.052,.053,SKIN,-.04],[-.068,.086,.106,SKIN,-.017],[.047,.094,.114,SKIN],
    [.102,.071,.082,SKIN]],n);
  // Hair under rear edge, wraparound lenses and helmet shell.
  oval([0,-.003,.068],[.091,.067,.061],0x3d2d26);
  bands([[-.036,.082,.044,INK,-.076],[-.007,.106,.057,0x10324c,-.076],
    [.014,.109,.057,0x15648d,-.076],[.022,.11,.057,0x60ceec,-.076],
    [.029,.103,.056,INK,-.076]],n);
  bands([[.022,.114,.157,INK,.023],[.055,.123,.177,INK,.018],[.101,.115,.16,KIT,.012],
    [.144,.077,.104,KIT,.004],[.156,.042,.063,KIT]],n);
  if (detail) {
    oval([0,-.035,-.118],[.019,.023,.026],SKIN,6);
    box([0,-.07,-.124],[.041,.005,.006],0x935955);
    box([0,.062,.194],[.081,.012,.004],TRIM,.28);
    for(const side of [-1,1]) {
      oval([side*.09,-.021,.021],[.016,.034,.02],SKIN,6);
      rod([side*.104,.04,.061],[side*.091,-.06,.024],.007,INK);
      rod([side*.091,-.06,.024],[side*.063,-.112,-.016],.007,INK);
      rod([side*.096,.024,-.075],[side*.063,-.112,-.016],.006,INK);
      rod([side*.105,.016,-.08],[side*.095,.012,.024],.008,LITE);
      // Longitudinal vents on the crown, down to the rear of the helmet.
      for(const [x,y,z] of [[.031,.154,.071],[.078,.138,.098]]) {
        rod([side*x,y,z*.66],[side*x*.9,y-.016,-z],.012,INK,.007);
        rod([side*x,y,z*.66],[side*x*.87,.099,.149-x*.33],.012,INK,.008);
      }
      rod([side*.119,.088,-.018],[side*.109,.086,.079],.009,TRIM,.008);
      rod([side*.109,.086,.079],[side*.077,.086,.133],.008,TRIM,.007);
    }
  }
  return geometry();
}

// Limb profiles start at the proximal joint, ending at local y = 1.
function limb(part,detail) {
  const profiles = {
    thigh:[[0,.068,.077],[.19,.094,.102,BIB],[.49,.088,.093,BIB],[.6,.08,.085,KIT],
      [.65,.078,.082,TRIM],[.86,.058,.063,SKIN],[1.03,.057,.058,SKIN],[1.09,.036,.036,SKIN]],
    calf:[[-.04,.052,.049],[.12,.056,.06,SKIN],[.36,.064,.068,SKIN,.012],
      [.59,.048,.051,SKIN,.009],[.64,.048,.05,LITE],[.69,.046,.047,KIT],[1,.035,.036,LITE]],
    sleeve:[[-.2,.042,.045],[0,.069,.07,KIT],[.45,.063,.066,KIT],
      [.55,.059,.062,TRIM],[.6,.059,.061,INK],[.78,.052,.057,SKIN],[1.02,.043,.043,SKIN]],
    arm:[[-.08,.029,.032],[.03,.043,.044,SKIN],[.3,.045,.047,SKIN],[.77,.028,.032,SKIN],
      [.84,.035,.036,TRIM],[.96,.041,.051,INK],[1.09,.028,.036,INK]]
  };
  const {bands,geometry}=shape(detail);
  const data=profiles[part];
  bands(detail ? data : [data[0],data[1],data[3],data[data.length-1]], detail?8:5);
  return geometry();
}
function shoe(detail) {
  const {bands,box,geometry}=shape(detail);
  bands([[-.104,.049,.13,INK,-.053],[-.087,.055,.14,INK,-.053],
    [-.05,.056,.135,LITE,-.053],[.013,.043,.055,LITE,.003]],detail?10:6);
  if(detail) {
    box([0,-.026,-.102],[.091,.011,.022],INK,-.43);
    box([0,-.059,.079],[.066,.028,.012],KIT);
  }
  return geometry();
}

function jerseyMaterial() {
  const material=new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true});
  // Negative colour tokens survive geometry batching. Supply just three real
  // colours per instance instead of duplicating geometry for each team.
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 kit, trim, skin;\n'+shader.vertexShader.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n if(color.r<0.) vColor=color.r<-2.5?skin:(color.r<-1.5?trim:kit);'
    );
  };
  return material;
}
function raceNumbers() {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=704;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';
  ctx.font='900 78px Arial, sans-serif';
  for(let id=0;id<CAP;id++) {
    const x=128*(id%8), y=88*Math.floor(id/8);
    ctx.fillStyle='#fffdf3'; ctx.fillRect(x,y,128,88);
    ctx.fillStyle='#152033'; ctx.fillText(String(id+1).padStart(2,'0'),x+64,y+71);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshBasicMaterial({map});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float bib;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n vMapUv=(.025+.95*uv+vec2(mod(bib,8.),7.-floor(bib/8.)))/8.;'
    );
  };
  return material;
}
function shadowMaterial() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const fade=ctx.createRadialGradient(32,32,2,32,32,32);
  fade.addColorStop(0,'rgba(17,22,32,.68)');
  fade.addColorStop(.52,'rgba(17,22,32,.48)');
  fade.addColorStop(1,'rgba(17,22,32,0)');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,64,64);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
}

function batch(scene,g,mat,count,attrs=[]) {
  const mesh=new THREE.InstancedMesh(g,mat,count*CAP);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.count=0;
  scene.add(mesh);
  const previous=[];
  for(const name of attrs) {
    const size=name==='bib'?1:3;
    g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(size*count*CAP),size));
  }
  let dirty=false;
  return {
    start(){ mesh.count=0; },
    add(m,r){
      const i=mesh.count++;
      mesh.setMatrixAt(i,m);
      if(!r || previous[i]===r.key) return;
      previous[i]=r.key;
      for(const name of attrs) {
        const attr=g.attributes[name];
        if(name==='bib') attr.setX(i,r.id%CAP);
        else attr.setXYZ(i,...r[name]);
      }
      dirty=true;
    },
    flush(){
      mesh.visible=mesh.count>0;
      if(mesh.visible) mesh.instanceMatrix.needsUpdate=true;
      if(dirty) for(const name of attrs) g.attributes[name].needsUpdate=true;
      dirty=false;
    },
    dispose(){ scene.remove(mesh); mesh.dispose(); g.dispose(); }
  };
}

export function createRiders(scene) {
  const fabric=jerseyMaterial(), shadow=shadowMaterial(), numbers=raceNumbers();
  const batches=[];
  function group(g,mat,n,attrs) {
    const b=batch(scene,g,mat,n,attrs);
    batches.push(b);
    return b;
  }
  function rig(hd) {
    const part=(geometry,n=1)=>group(geometry,fabric,n,['kit','trim','skin']);
    return {
      wheel:part(wheel(hd),2), frame:part(frame(hd)), crank:part(crank(hd)),
      torso:part(trunk(hd)), head:part(helmet(hd)),
      arm:part(limb('arm',hd),2), sleeve:part(limb('sleeve',hd),2),
      thigh:part(limb('thigh',hd),2), calf:part(limb('calf',hd),2), shoe:part(shoe(hd),2)
    };
  }
  const hi=rig(true), lo=rig(false);
  const bib=group(new THREE.PlaneGeometry(.179,.121),numbers,1,['bib']);
  const shade=group(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),shadow,3);
  const states=[];
  const mats=Array.from({length:32},()=>new THREE.Matrix4());
  const euler=new THREE.Euler(), q=new THREE.Quaternion(), pos=vec(), scale=vec(), dir=vec();
  const a=vec(),b=vec(),joint=vec();
  let ptr=0;
  function pose(parent,x,y,z,pitch=0,yaw=0,roll=0,order='YXZ') {
    const m=mats[ptr++];
    m.makeRotationFromEuler(euler.set(pitch,yaw,roll,order)).setPosition(x,y,z);
    if(parent) m.premultiply(parent);
    return m;
  }
  function segment(batch,parent,start,end,state) {
    dir.subVectors(end,start);
    const length=dir.length()||.001;
    q.setFromUnitVectors(Y,dir.multiplyScalar(1/length));
    batch.add(mats[ptr++].compose(start,q,scale.set(1,length,1)).premultiply(parent),state);
  }
  // Two-link inverse kinematics. Knees bend forward, elbows backward.
  function connect(upper,lower,parent,state,l1,l2,side,knee) {
    dir.subVectors(b,a);
    const d=Math.max(.01,dir.length());
    dir.multiplyScalar(1/d);
    const along=(l1*l1-l2*l2+d*d)/(2*d);
    const bend=Math.sqrt(Math.max(0,l1*l1-along*along))*(knee?1:-1);
    joint.copy(a).addScaledVector(dir,along);
    joint.x+=side*(knee?.018:.03);
    joint.y-=dir.z*bend;
    joint.z+=dir.y*bend;
    segment(upper,parent,a,joint,state);
    segment(lower,parent,joint,b,state);
  }

  function roadFrame(road,p) {
    const track=road.at(p.s,p.x);
    return pose(null,track.x,track.y+.014,track.z,
      Math.atan(track.grade/(1-(track.curve||0)*p.x)),-track.heading);
  }
  function orient(frame,basis,origin) {
    const m=mats[ptr++].makeBasis(basis.right,basis.up,basis.back);
    return m.setPosition(origin.x,origin.y,origin.z).premultiply(frame);
  }
  function airborne(ground,height) {
    if(height<=0)return ground;
    // Keep the launch vertical in world space on steep descents. The rest
    // of the skeleton and the two shadows stay parallel to the local grade.
    const frame=mats[ptr++].copy(ground);
    const e=frame.elements;
    e[12]-=height*e[4];
    e[13]+=height*(1-e[5]);
    e[14]-=height*e[6];
    return frame;
  }
  function drawBike(rig,state,bike,rear,front,crankAngle) {
    rig.frame.add(bike,state);
    rig.wheel.add(pose(bike,0,.34,.505,rear),state);
    rig.wheel.add(pose(bike,0,.34,-.525,front),state);
    rig.crank.add(pose(bike,0,.276,.083,-crankAngle),state);
  }
  const toeAxis=vec(0,0,-1);
  const inverseView=new THREE.Quaternion(), focus=vec(), testPoint=vec();
  let eye=null;
  // Test each moving part independently. A cyclist can land behind the
  // chase camera while their loose bike is still crossing the player's line.
  function occludes(frame,height,radius) {
    if(!eye)return false;
    testPoint.set(0,height,0).applyMatrix4(frame).sub(eye).applyQuaternion(inverseView);
    const depth=-testPoint.z;
    if(depth<.92)return true;
    if(depth> -focus.z-1.08||depth> -focus.z*.83)return false;
    const factor=testPoint.z/focus.z;
    const dx=testPoint.x-factor*focus.x,dy=testPoint.y-factor*focus.y;
    return dx*dx+dy*dy<radius*radius;
  }
  function drawCrash(r,road,state,rig,detail,player) {
    const w=r.wreck, bike=w.bike, body=w.body;
    const ground=roadFrame(road,body), bikeGround=roadFrame(road,bike);
    const local=airborne(ground,body.y), bikeLocal=airborne(bikeGround,bike.y);
    const frame=bikePose(bike);
    const pose3=ragdoll(r,state.alpha);
    // The wheels freewheel after the pedals release. The rear wheel and
    // crank lose speed first when the chain strikes the road.
    if(state.wreck!==w) {
      state.wreck=w;
      state.wheelRate=(w.speed??r.v)/.34;
      state.rear=state.front=state.spin;
      state.crank=state.alpha;
      state.age=0;
    }
    const dt=Math.min(.25,Math.max(0,w.age-state.age));
    state.age=w.age;
    state.wheelRate*=Math.exp(-dt*(bike.y>.08?.32:1.85));
    state.front-=dt*state.wheelRate;
    state.rear-=dt*state.wheelRate*Math.exp(-w.age*.53);
    state.crank+=dt*state.wheelRate*.31*Math.exp(-w.age*2.48);
    if(player||!occludes(bikeLocal,bike.y+.33,.54)) {
      drawBike(rig,state,orient(bikeLocal,frame,frame.origin),state.rear,state.front,state.crank);
      shade.add(pose(bikeGround,0,.004,0,0,-bike.yaw)
        .scale(scale.set(1.27-.4*clamp(bike.y),1,2.19-.45*clamp(bike.y))));
    }
    if(!player&&occludes(local,pose3.hip.y,.74))return;

    const torso=orient(local,pose3,pose3.hip);
    rig.torso.add(torso,state);
    if(detail) bib.add(pose(torso,0,.274,.129,.058),state);
    const {head,neck}=pose3;
    dir.subVectors(head,neck).normalize();
    const flex=Math.max(-.84,Math.min(.58,dir.dot(pose3.back)*.83));
    const tilt=Math.max(-.68,Math.min(.68,-dir.dot(pose3.right)));
    const headFrame=orient(local,pose3,head);
    rig.head.add(pose(headFrame,0,0,0,flex-.16+.78*Math.exp(-w.age*8),tilt*.34,tilt),state);
    for(const l of pose3.limbs) {
      segment(rig.thigh,local,l.hip,l.knee,state);
      segment(rig.calf,local,l.knee,l.ankle,state);
      segment(rig.sleeve,local,l.shoulder,l.elbow,state);
      segment(rig.arm,local,l.elbow,l.hand,state);
      const shoe=orient(local,pose3,l.ankle);
      dir.subVectors(l.toe,l.ankle).normalize();
      pos.set(dir.dot(pose3.right),dir.dot(pose3.up),dir.dot(pose3.back));
      q.setFromUnitVectors(toeAxis,pos);
      rig.shoe.add(shoe.multiply(mats[ptr++].makeRotationFromQuaternion(q)),state);
    }
    const [left,right]=pose3.limbs;
    const dx=.5*(left.ankle.x+right.ankle.x)-head.x;
    const dz=.5*(left.ankle.z+right.ankle.z)-head.z;
    shade.add(pose(ground,head.x+dx*.5,.005,head.z+dz*.5,0,Math.atan2(dx,dz))
      .scale(scale.set(1.09-.32*clamp(body.y),1,1.32+.7*Math.hypot(dx,dz))));
  }

  function update(riders,road,time,playerId=0,camera=null) {
    for(const group of batches) group.start();
    const leader=riders.find(r=>r.id===playerId) || riders[0];
    eye=camera&&leader?.wreck?camera.position:null;
    if(eye) {
      const b=leader.wreck.body, p=road.at(b.s,b.x);
      inverseView.copy(camera.quaternion).invert();
      focus.set(p.x,p.y+b.y+.34,p.z).sub(eye).applyQuaternion(inverseView);
    }
    for (const r of riders) {
      const distance=Math.abs(r.s-leader.s);
      if(distance>175 || r.id>=CAP) continue;
      ptr=0;
      const detail=distance<12;
      const rig=detail?hi:lo;
      const id=r.id;
      const state=states[id]??={id,alpha:id*2.173,spin:0,clock:time};
      const key=id+'|'+r.kit+'|'+r.accent+'|'+r.skin;
      if(state.key!==key) {
        state.key=key;
        state.kit=pigment(r.kit??'#ffcd22');
        state.trim=pigment(r.accent??'#fff9ec');
        state.skin=pigment(r.skin??'#ce8660');
      }
      const dt=Math.min(.1,Math.max(0,time-state.clock));
      state.clock=time;
      if(r.wreck) {
        drawCrash(r,road,state,rig,detail,r===leader);
        continue;
      }
      state.wreck=null;
      state.alpha=(state.alpha+dt*TAU*r.cadence/60)%TAU;
      state.spin=(state.spin-dt*r.v/.34)%TAU;
      const beat=Math.sin(state.alpha);
      const effort=r.sprinting?1:0, tuck=clamp(r.tuck||0);
      const base=roadFrame(road,r);
      if(occludes(base,1.07,.71))continue;
      const steering=-Math.atan2(r.vx||0,Math.max(9,r.v));
      const lean=-(r.lean||0)+beat*effort*.082;
      const bike=pose(base,0,0,0,0,steering,lean,'YZX');
      drawBike(rig,state,bike,state.spin,state.spin,state.alpha);
      const hx=beat*(.012+effort*.062), hy=1.029+effort*.072+Math.cos(state.alpha*2)*(.005+.021*effort);
      const hz=.225-.104*effort;
      const hip=pose(bike,hx,hy,hz);
      const spine=-.868-tuck*.395-effort*.12;
      const twist=-beat*(.027+.075*effort);
      const torso=pose(hip,0,0,0,spine,twist,beat*(.02+.068*effort));
      rig.torso.add(torso,state);
      if(detail) bib.add(pose(torso,0,.274,.129,.058),state);
      pos.set(0,.719,-.003).applyEuler(euler.set(spine,twist,0,'YXZ'));
      rig.head.add(pose(hip,pos.x,pos.y,pos.z,-.16-tuck*.26+.04*beat,
        twist+.063*Math.sin(time*1.41+id),beat*.026),state);

      for (const side of [-1,1]) {
        const anklePitch=-.115+.15*Math.sin(state.alpha)*side;
        const crankY=.166*side*Math.cos(state.alpha), crankZ=-.166*side*beat;
        a.set(side*.089,0,0);
        b.set(side*.119-hx,.276+crankY+.103-hy,.083+crankZ+.057-hz);
        connect(rig.thigh,rig.calf,hip,state,.433,.429,side,true);
        rig.shoe.add(pose(hip,b.x,b.y,b.z,anklePitch,side*.04),state);
        a.set(side*.171,.492,0).applyEuler(euler.set(spine,twist,beat*(.02+.068*effort),'YXZ'));
        b.set(side*.2-hx,.879-.102*tuck-hy,-.559-hz);
        connect(rig.sleeve,rig.arm,hip,state,.309,.347,side,false);
      }
      shade.add(pose(base,-lean*.67,.004,0,0,steering).scale(scale.set(1.03,1,2.25)));
      if(detail) for(const z of [-.525,.505]) {
        shade.add(pose(base,z*Math.sin(steering),.005,z*Math.cos(steering),0,steering).scale(scale.set(.19,1,.61)));
      }
    }
    for(const group of batches) group.flush();
  }

  function dispose() {
    for(const batch of batches) batch.dispose();
    for(const mat of [fabric,numbers,shadow]) {
      mat.map?.dispose();
      mat.dispose();
    }
  }
  return {update,dispose};
}
