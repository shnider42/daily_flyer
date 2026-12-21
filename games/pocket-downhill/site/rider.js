import * as THREE from './three.module.min.js';
import {breakaway,advanceFall} from './impact.js';
export {launch} from './impact.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const {sin, cos, abs, max, min, PI} = Math;
const clamp = x => min(1, max(0, x));
const ink = 0x15202c, night = 0x101922, coal = 0x29384b, slate = 0x3b5062;
const ivory = 0xfff3d7, white = 0xfffcf4, silver = 0xacbec7, amber = 0xffc34a;
const fabric = 'suit', paint = 'deck';
const wheelName = (axle,side) => (axle<0?'wheelF':'wheelR')+(side<0?'L':'R');
const shoeName = side => side<0?'shoeL':'shoeR';

// Bake all of the rigid pieces into one skinned mesh. The bone palettes let us
// articulate the rider and the board independently, with just one opaque draw.
function buildKit(number) {
  // Rivals share the same joints and motion, with fewer polygons for
  // small round parts and no subpixel fittings or fasteners.
  const compact = Number.isInteger(number);
  const bones = {}, list = [], position = [], color = [], indices = [], weights = [];
  const dye = {suit: [], deck: [], rim: [], wheel: []};
  const box = new THREE.BoxGeometry().toNonIndexed().attributes.position;
  const palette = new Map();
  let id;
  function part(name) {
    const bone = new THREE.Bone();
    bone.name = name;
    // Contiguous triangle ranges let the software renderer follow pieces
    // that fly beyond the rider's own small depth buffer.
    if(list.length)list[id].end=position.length;
    bone.begin=position.length;
    bone.loose=false;
    bones[name] = bone;
    id = list.push(bone) - 1;
  }
  function vert(p, tint) {
    if (dye[tint]) {
      dye[tint].push(color.length);
      color.push(1, 1, 1);
    } else {
      if (!palette.has(tint)) palette.set(tint, new THREE.Color(tint));
      const c = palette.get(tint);
      color.push(c.r, c.g, c.b);
    }
    position.push(p.x, p.y, p.z);
    indices.push(id, 0, 0, 0);
    weights.push(1, 0, 0, 0);
  }
  function tri(a, b, c, tint) {
    vert(a, tint); vert(b, tint); vert(c, tint);
  }
  function quad(a, b, c, d, tint) {
    tri(a, b, c, tint); tri(a, c, d, tint);
  }
  function block(tint, x, y, z, w, h, l, rotX = 0, rotY = 0, rotZ = 0) {
    const rotation = new THREE.Euler(rotX, rotY, rotZ);
    for (let i = 0; i < box.count; ++i) {
      const p = V(box.getX(i) * w, box.getY(i) * h, box.getZ(i) * l);
      p.applyEuler(rotation);
      p.x += x; p.y += y; p.z += z;
      vert(p, tint);
    }
  }
  // Each cross section is [height, radius X, radius Z, material below, optional z offset].
  function loft(rows, count = 10, x = 0, z = 0, transform = null) {
    if(compact){
      count=count===28?14:count===12?8:6;
      const key=list[id].name;
      if(key==='jersey')rows=[0,3,5,7,9,10,12,14].map(i=>rows[i]);
      if(key==='helmet')rows=[0,2,3,4,6,7,9,11,13,14].map(i=>rows[i]);
      if(key.startsWith('calf')&&rows.length===12)rows=[0,2,4,5,7,9,11].map(i=>rows[i]);
      if(key.startsWith('wheel'))rows=[0,1,2,3,7].map(i=>rows[i]);
    }
    let prev;
    for (let j = 0; j < rows.length; ++j) {
      const [h, w, d, tint, dz = 0] = rows[j];
      const ring = [];
      for (let i = 0; i < count; ++i) {
        const a = (i + .5) * 2 * PI / count;
        const p = V(x + sin(a) * w, h, z + cos(a) * d + dz);
        ring.push(transform ? transform(p) : p);
      }
      if (prev) {
        for (let i = 0; i < count; ++i) {
          const k = (i + 1) % count;
          quad(prev[i], prev[k], ring[k], ring[i], typeof tint === 'function' ? tint(i, count) : tint);
        }
      }
      if (j === 0 || j === rows.length - 1) {
        for (let i = 1; i < count - 1; ++i) {
          const cap = typeof tint === 'function' ? tint(0, count) : tint;
          if (j) tri(ring[0], ring[i], ring[i + 1], cap);
          else tri(ring[0], ring[i + 1], ring[i], cap);
        }
      }
      prev = ring;
    }
  }
  // Local +Z is the back. A folded collar, ribbed cuffs and contrast yoke give
  // the suit a silhouette even when the camera is pulled way back.
  part('jersey');
  loft([
    [-.075,.137,.101,night],[-.012,.162,.119,ink],[.051,.159,.113,coal],
    [.057,.165,.121,night],[.080,.173,.123,ink],[.088,.177,.125,ivory],
    [.124,.166,.116,fabric],[.245,.172,.126,fabric],[.379,.211,.142,fabric],
    [.428,.218,.140,fabric],[.455,.211,.129,ivory],[.48,.19,.112,fabric],
    [.506,.122,.089,fabric],[.514,.109,.084,ink],[.541,.106,.083,coal]
  ], 12);
  // Curved number plate, with block numerals cut as geometry for crisp edges.
  function panel(tint, x0, y0, x1, y1, level, skew = 0) {
    function pt(x, y) {
      x += skew * (y - .278);
      return V(x, y, .137 + .10 * (y - .38) - 1.31 * x * x + level);
    }
    const n = Math.ceil((x1 - x0) / .029);
    for (let i = 0; i < n; ++i) {
      const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n;
      quad(pt(a, y0), pt(b, y0), pt(b, y1), pt(a, y1), tint);
    }
  }
  panel(ink, -.124,.155,.124,.402,.009);
  panel(ivory, -.115,.166,.115,.37,.011);
  if(compact){
    const mask=[119,36,93,109,46,107,123,37,127,111];
    const segments=[[0,2,3,.57],[0,1,.59,1],[2.4,1,.6,1],[0,1,3,.54],[0,0,.59,1],[2.4,0,.6,1],[0,0,3,.57]];
    for(let i=0;i<2;i++){
      const digit=mask[i?number%10:Math.floor(number/10)%10];
      segments.forEach(([x,y,w,h],j)=>{
        if(!(digit&(1<<j)))return;
        const X=(i?.012:-.094)+x*.027,Y=.19+y*.06;
        panel(ink,X,Y,X+w*.027,Y+h*.06,.014,.10);
      });
    }
  }else for (const [x, y, w, h] of [[-.09,.312,.082,.032],[-.039,.257,.031,.085],
    [-.09,.250,.081,.029],[-.09,.198,.031,.065],[-.09,.191,.081,.029],
    [.011,.312,.085,.032],[.059,.276,.037,.067],[.045,.242,.037,.048],[.031,.191,.036,.061]]) {
    panel(ink, x, y, x + w, y + h, .014, .1);
  }
  for (let i = -1; i <= 1; ++i) panel(i ? ivory : amber, i*.046-.016,.381,i*.046+.016,.393,.012,.4);
  block(ink, 0,.258,-.128,.013,.321,.009,-.087);
  block(white, -.083,.368,-.13,.063,.031,.008,-.07,.24);
  block(amber, -.079,.342,-.131,.062,.011,.008,-.07,.24);

  part('helmet');
  // Center stripe and twin pinstripes run from the chin to the occiput.
  const shell = (i, n) => {
    const k = Math.min(i + 1, n - 1 - i);
    return k === 0 ? fabric : k === 1 ? ink : ivory;
  };
  const visor = color => (i, n) => Math.abs(i + 1 - n/2) <= (compact?2:5) ? color : shell(i, n);
  loft([
    [-.151,.091,.146,night,-.05],[-.132,.114,.169,ink,-.045],
    [-.095,.136,.184,ivory,-.032],[-.056,.155,.18,shell,-.019],
    [-.045,.157,.183,visor(night),-.017],[-.009,.16,.19,visor(0x123045),-.012],
    [.022,.161,.188,visor(0x196183),-.01],[.031,.161,.187,visor(0xa3ece1),-.009],
    [.059,.157,.182,visor(0x377899),-.006],[.073,.155,.178,visor(ink),-.005],
    [.09,.15,.169,shell],[.127,.133,.149,shell,.009],[.156,.091,.105,shell,.017],
    [.171,.047,.055,shell,.017],[.176,.012,.013,shell,.018]
  ], 28);
  block(ink,0,-.10,-.216,.092,.029,.012,.12);
  block(ink,0,-.031,.167,.115,.029,.012);
  block(ivory,0,-.032,.174,.062,.009,.004);
  if(!compact)for (const s of [-1,1]) {
    block(ink,s*.068,.142,-.056,.022,.012,.051,.43,0,-s*.51);
    block(coal,s*.156,-.013,-.041,.012,.051,.048);
    block(silver,s*.164,-.013,-.041,.007,.019,.019);
    block(ink,s*.102,-.074,-.147,.044,.022,.021,0,s*.79);
  }
  // The helmet and shoes have their own bones. When the shell comes
  // loose, the head follows the neck while the shell keeps its spin.
  part('head');
  const skin=0xcf8d63, hair=0x352328;
  loft([[-.158,.052,.058,0x9f624b,.017],[-.114,.058,.073,skin,.01],
    [-.095,.067,.094,skin,-.017],[-.039,.088,.109,skin,-.009],
    [.054,.094,.109,skin],[.116,.061,.078,hair]],10);
  loft([[-.077,.08,.062,hair,.05],[-.021,.095,.09,hair,.032],
    [.05,.102,.125,hair],[.102,.088,.1,hair],[.136,.046,.056,0x4e302a,.015]],10);
  for(const s of [-1,1]){
    block(skin,s*.09,-.023,.014,.023,.041,.031);
    block(ink,s*.036,.005,-.108,.017,.013,.009,0,-s*.28);
    if(!compact)block(hair,s*.036,.023,-.109,.039,.008,.008,0,-s*.3,s*.13);
  }
  if(!compact){
    block(0xba7856,0,-.022,-.117,.021,.036,.021,-.24);
    block(0x783e31,0,-.061,-.114,.042,.006,.009);
    block(hair,-.031,.057,-.098,.096,.034,.037,.16,-.14,.17);
  }
  for (const s of [-1,1]) {
    // Limb axes start at the distal joint and point toward the body.
    part('thigh'+s);
    loft([[-.044,.075,.076,ink],[.042,.09,.087,coal],[.11,.087,.095,ink],
      [.30,.102,.112,coal],[.42,.12,.117,coal],[.475,.094,.092,ink]]);
    block(ink,s*.095,.292,.003,.018,.131,.115,0,0,-s*.1);
    block(slate,s*.105,.33,.004,.009,.034,.112,0,0,-s*.1);
    part('calf'+s);
    loft([[-.014,.048,.049,night],[.058,.054,.057,ink],[.125,.051,.054,ivory],
      [.153,.055,.061,ink],[.174,.056,.061,ivory],[.207,.066,.07,coal],
      [.287,.077,.084,coal],[.325,.072,.079,ink],[.346,.074,.083,night],
      [.392,.081,.083,coal],[.448,.086,.092,ink],[.482,.058,.068,coal]]);
    loft([[.353,.057,.038,night],[.386,.083,.047,night],[.441,.087,.053,slate],
      [.474,.066,.038,coal],[.489,.036,.025,ink]],8,0,-.069);
    block(amber,0,.425,-.119,.05,.011,.007);
    part('sock'+s);
    loft([[-.066,.044,.108,slate,-.046],[-.05,.048,.128,ivory,-.049],
      [-.022,.047,.121,white,-.041],[.008,.047,.063,ivory],
      [.025,.052,.061,white],[.039,.053,.06,fabric]],8);
    part(shoeName(s));
    Object.defineProperty(bones,'boot'+s,{value:list[id]});
    loft([[-.081,.061,.148,night,-.051],[-.074,.064,.15,ink,-.051],
      [-.052,.064,.15,ivory,-.051],[-.009,.062,.146,ink,-.051],
      [.015,.063,.106,coal,-.014],[.056,.059,.074,ink],[.067,.054,.069,night]],10);
    for (const side of [-1,1]) {
      block(ivory,side*.059,-.013,-.041,.008,.015,.096,-.33);
    }
    block(fabric,0,-.003,.087,.069,.034,.008,.28);
    if(!compact)for (let i=0; i<3; ++i) block(ivory,0,.023-i*.006,-.077-i*.021,.071,.006,.009,-.32);
    part('arm'+s);
    loft([[-.052,.048,.054,night],[.029,.073,.077,ink],[.091,.069,.075,coal],
      [.105,.074,.076,ivory],[.189,.076,.083,fabric],[.208,.078,.084,ink],
      [.256,.084,.089,ivory],[.331,.088,.093,fabric],[.37,.058,.064,fabric],
      [.381,.031,.04,fabric]]);
    part('fore'+s);
    loft([[.005,.044,.044,ink],[.05,.048,.052,coal],[.068,.052,.054,ivory],
      [.109,.054,.056,fabric],[.194,.068,.07,fabric],[.232,.067,.07,coal],
      [.277,.065,.067,night],[.314,.05,.051,ink]]);
    part('glove'+s);
    loft([[-.147,.037,.029,night],[-.109,.052,.042,ink],[-.041,.055,.046,coal],
      [.007,.05,.043,night],[.033,.049,.048,fabric],[.051,.045,.047,ink]],8);
    block(coal,s*.052,-.047,-.013,.034,.084,.04,0,0,-s*.4);
    block(amber,0,-.071,-.044,.079,.078,.018);
    block(ivory,0,-.071,-.055,.065,.065,.012);
    block(slate,0,-.075,.042,.084,.032,.012);
  }

  part('board');
  // Curved pintails, cutouts over the wheels, exposed laminated maple edge.
  const profile = [[-.534,.045,.024],[-.504,.078,.016],[-.423,.073,.008],
    [-.369,.083,.005],[-.315,.125,.002],[-.253,.134,0],[.106,.127,0],
    [.308,.119,.001],[.388,.073,.007],[.46,.071,.01],[.505,.092,.021],[.529,.051,.032]];
  for (let i=1; i<profile.length; ++i) {
    const [a,w,h] = profile[i-1], [b,d,k] = profile[i];
    const surface = (x,y,z,e) => V(x,y+e-.155*x*x,z);
    for (const s of [-1,1]) {
      const layer = (dx,dy,tint) => {
        const p = surface(0,h,a,dy), q = surface(w*s,h,a,dy);
        const r = surface(d*s,k,b,dy), t = surface(0,k,b,dy);
        if (s*dx>0) quad(t,r,q,p,tint); else quad(p,q,r,t,tint);
      };
      layer(1,.012,i===2||i===8?ivory:i===5||i===6?ink:paint);
      layer(-1,-.008,i===5||i===8?ivory:paint);
      for (const [y0,y1,tint] of [[-.008,-.004,0x9e5636],[-.004,.009,0xe6a359],[.009,.012,ink]]) {
        const p = surface(s*w,h,a,y0), q = surface(s*w,h,a,y1);
        const r = surface(s*d,k,b,y1), t = surface(s*d,k,b,y0);
        if (s===1) quad(p,q,r,t,tint); else quad(t,r,q,p,tint);
      }
    }
  }
  for (const [z,w,h] of [profile[0],profile.at(-1)]) {
    const x = Math.sign(z)*w;
    quad(V(-x,h-.008,z),V(x,h-.008,z),V(x,h+.012,z),V(-x,h+.012,z),0xe6a359);
  }
  for (const z of [-.411,.411]) {
    block(ink,0,-.012,z,.072,.022,.081);
    block(silver,0,-.025,z,.064,.042,.047);

    if(!compact)for (const s of [-1,1]) {
      for (const d of [-1,1]) block(0x8794a1,s*.026,.022,z+.028*d,.009,.005,.009);
    }
  }
  for (const axle of [-1,1]) {
    part('truck'+axle);
    block(slate,0,0,0,.223,.026,.027);
    for (const s of [-1,1]) {
      part(wheelName(axle,s));
      loft([[-.032,.033,.033,ink],[-.029,.04,.04,'rim'],[.028,.04,.04,'wheel'],
        [.033,.036,.036,'rim'],[.034,.019,.019,'rim'],[.035,.017,.017,ink],
        [.037,.008,.008,coal],[.038,.006,.006,silver]],14,0,0,p=>V(s*p.y,-s*p.x,p.z));
    }
  }
  list[id].end=position.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.add(...list);
  mesh.bind(new THREE.Skeleton(list));
  mesh.frustumCulled = false;
  return {mesh, bones, dye};
}

const mx = new THREE.Matrix4(), xAxis = V(), yAxis = V(), zAxis = V();
const up = V(0,1,0);
const sides = [-1,1];

// Point local +Y toward a joint, and local -Z toward the bend of the limb.
function orient(bone, origin, axis, facing, length = 0) {
  yAxis.copy(axis).normalize();
  xAxis.crossVectors(facing,yAxis);
  if (xAxis.lengthSq()<1e-8) xAxis.crossVectors(up,yAxis);
  xAxis.normalize();
  zAxis.crossVectors(xAxis,yAxis);
  bone.position.copy(origin);
  bone.quaternion.setFromRotationMatrix(mx.makeBasis(xAxis,yAxis,zAxis));
  bone.scale.y = length ? axis.length()/length : 1;
}

function joint(start, end, bend, a, b, floor = 0) {
  const line = end.clone().sub(start);
  const d = max(.001, line.length());
  line.multiplyScalar(1/d);
  const t = Math.min(a,(a*a-b*b+d*d)/(2*d));
  bend.addScaledVector(line,-line.dot(bend)).normalize();
  const center=start.clone().addScaledVector(line,t);
  const radius=Math.sqrt(max(0,a*a-t*t));
  if (center.y+bend.y*radius < floor) {
    // Move the knee around its IK circle to keep the pad off the deck.
    const vertical=up.clone().addScaledVector(line,-line.y);
    const ratio=(floor-center.y)/max(.00001,radius*vertical.length());
    const lift=max(-1,min(1,ratio));
    vertical.normalize();
    bend.addScaledVector(vertical,-vertical.dot(bend));
    // Fade the lateral deflection near a straight-down pole to avoid flipping
    // the rear knee across the deck as the rider changes edges in a tuck.
    bend.multiplyScalar(1/max(.52,bend.length()/Math.sqrt(max(1e-6,1-lift*lift)))).addScaledVector(vertical,lift);
  }
  return center.addScaledVector(bend,radius);
}

function makeShadow() {
  const size = 64, bytes = new Uint8Array(size*size*4);
  for (let i=0; i<size*size; ++i) {
    const u = ((i%size)+.5)*2/size-1, v = (Math.floor(i/size)+.5)*2/size-1;
    bytes[i*4+3]=255*Math.pow(max(0,1-u*u-v*v),2);
  }
  const map = new THREE.DataTexture(bytes,size,size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate=true;
  const plane = new THREE.PlaneGeometry(1,1).rotateX(-PI/2);
  return () => {
    const m = new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1});
    return new THREE.Mesh(plane,m);
  };
}

function shade(mesh, center, width, length, angle, opacity) {
  mesh.position.set(center.x,.009,center.z);
  mesh.scale.set(width,1,length);
  mesh.rotation.y=angle;
  mesh.material.opacity=opacity;
}

function setupTint(rider, key, value) {
  if (rider[key]===value) return;
  rider[key]=value;
  const tint = new THREE.Color(value);
  const attr = rider.mesh.geometry.attributes.color;
  for (const i of rider.dye[key]) {
    attr.array[i]=tint.r; attr.array[i+1]=tint.g; attr.array[i+2]=tint.b;
  }
  attr.needsUpdate=true;
}

export class Rider {
  constructor(number) {
    this.group = new THREE.Group();
    Object.assign(this,buildKit(number));
    const shadow = makeShadow();
    this.shadow=shadow();
    this.contact=shadow();
    this.group.add(this.mesh,this.shadow,this.contact);
    this.reset();
    this.update(0,{});
  }

  reset() {
    this.fall=null;
    this.looseBones=[];
    for(const bone of this.mesh.skeleton.bones){
      bone.loose=false;
      bone.scale.setScalar(bone.name==='head'||bone.name.startsWith('sock')?0:1);
    }
    this.contact.visible=this.shadow.visible=true;
    this.spin=0;
    this.phase=0;
    this.prevPush=0;
  }

  // Each reverse-kingpin truck steers opposite the other and keeps its
  // axle on the pavement while the deck rolls about the bushings.
  trucks(steer, level) {
    const b=this.bones;
    for (const axle of sides) {
      const t=b['truck'+axle];
      t.position.set(0,-.038,axle*.411).applyQuaternion(b.board.quaternion).add(b.board.position);
      t.quaternion.copy(b.board.quaternion);
      t.rotateZ(level);
      t.rotateY(steer*axle);
      for(const side of sides){
        const w=b[wheelName(axle,side)];
        w.position.set(.111*side,0,0).applyQuaternion(t.quaternion).add(t.position);
        w.quaternion.copy(t.quaternion);
        w.rotateX(this.spin);
      }
    }
  }

  update(dt,{wheels='balanced',trucks=.5,stance='regular',suit='#ed512d',deck='#20444e',lean=0,slide=0,tuck=0,
    brake=0,speed=0,time=0,push=0}={}) {
    setupTint(this,'suit',suit);
    setupTint(this,'deck',deck);
    setupTint(this,'rim',wheels==='grip'?0x72ebc4:wheels==='slide'?ivory:amber);
    setupTint(this,'wheel',wheels==='grip'?0x28a690:wheels==='slide'?0xddd2b7:0xff9828);
    const b = this.bones;
    const side = stance==='regular'?1:-1;
    const skid=clamp(abs(slide)*1.285), turn=abs(lean), plant=skid*Math.sign(slide);
    tuck=clamp(tuck)*(1-skid)*(1-brake)*(1-push);
    const yaw=1.12*slide+.071*lean;
    const vibration=clamp(speed/24)*(.002*sin(43*time)+.0012*sin(59*time));
    b.board.position.set(0,.078,0);
    b.board.rotation.set(0,-yaw,-.124*lean,'YXZ');
    this.angularSpeed=speed*cos(yaw)/.04;
    this.spin=(this.spin-dt*this.angularSpeed)%(2*PI);
    this.trucks((.052+.054*trucks)*lean,.124*lean);

    // The rear foot comes off the deck to push or brake. Reconstruct which
    // half of the kick we're on from the rising/falling input envelope.
    if (push!==this.prevPush) this.phase=push<this.prevPush?1:-1;
    this.prevPush=push;
    const kick=push*this.phase*Math.sqrt(max(0,1-push));
    const footOff=max(push,brake)*(1-skid);
    const crouch=clamp(.86*tuck+.98*skid+.18*turn);
    const hip = V(.26*lean*(1-skid)+.424*plant+.042*side*footOff,
      .912-.331*crouch-.106*footOff-.036*skid+.005*sin(2.8*time)+vibration,
      .052+.039*tuck-.153*footOff+.07*skid);
    const twist=side*(.68-.38*tuck-.21*footOff)*(1-skid)+yaw*.17;
    const pitch=.39+.62*tuck+.13*footOff+.09*skid+.012*sin(2.8*time);
    const roll=.32*lean*(1-skid)+.98*plant;
    b.jersey.position.copy(hip);
    b.jersey.rotation.set(-pitch,-twist,-roll,'ZXY');
    const pelvisRight=V(1,0,0).applyAxisAngle(up,-side*1.026-yaw*.75);
    const shoulderRight=V(1,0,0).applyQuaternion(b.jersey.quaternion);
    const spine=V(0,1,0).applyQuaternion(b.jersey.quaternion);
    const shoulder=hip.clone().addScaledVector(spine,.428);
    const head=hip.clone().addScaledVector(spine,.572).add(V(.024*lean,.096,-.064));
    b.helmet.position.copy(head);
    b.helmet.rotation.set(-.058-.07*tuck,-.137*side-.27*lean+.016*sin(time*1.5),-.15*lean-.14*slide,'YXZ');
    const points={hip,shoulder,head};
    this.points=points;
    for (const s of sides) {
      const back=s===side;
      const root=hip.clone().addScaledVector(pelvisRight,.094*s);
      const toeAngle = side*(back?1.276-.505*tuck:.335)+yaw;
      const ankle=V(back?-side*.045:-side*.017,.093,back?.282:-.252)
        .applyQuaternion(b.board.quaternion).add(b.board.position);
      const shoe=b['boot'+s];
      if (back) {
        ankle.lerp(V(side*.245,.082,.248+.53*kick),footOff);
        ankle.z+=.28*kick;
        ankle.y+=.058*tuck+.054*sin(push*PI)*(1-skid);
      }
      shoe.position.copy(ankle);
      shoe.rotation.set(back?-.324*tuck-.15*max(0,kick):0,
        -toeAngle*(back?1-footOff:1),-.12*lean*(back?1-footOff:1),'YXZ');
      const bendAngle=toeAngle+(back?-.33:.14)*side;
      const bend=V(sin(bendAngle),0,-cos(bendAngle));
      const knee=joint(root,ankle,bend,.452,.427,.201+.023*tuck);
      orient(b['thigh'+s],knee,root.clone().sub(knee),bend,.452);
      orient(b['calf'+s],ankle,knee.clone().sub(ankle),bend,.427);
      points['hip'+s]=root; points['knee'+s]=knee; points['foot'+s]=ankle;

      const armRoot=shoulder.clone().addScaledVector(shoulderRight,.188*s);
      const grip=clamp(skid*1.17);
      const inside=slide*s>0;
      const wrist=armRoot.clone().add(V(s*(.295+.26*turn)+.091*lean,-.413+.145*turn+.018*sin(s+time*2.4),
        (back?.153:-.217)+s*side*kick*.6));
      wrist.lerp(hip.clone().add(V(s*.081,.166,.192)),tuck);
      wrist.lerp(inside ? V(s*1.004,.061,-.064) : armRoot.clone().add(V(s*.55,.16,.075)),grip);
      const arm=wrist.clone().sub(armRoot).clampLength(.16,.588);
      wrist.copy(armRoot).add(arm);
      const pole=V(s*(.85+.45*tuck),-.65+1.39*tuck+.64*grip,.94-.44*tuck);
      const elbow=joint(armRoot,wrist,pole,.313,.278);
      orient(b['arm'+s],elbow,armRoot.clone().sub(elbow),pole,.313);
      orient(b['fore'+s],wrist,elbow.clone().sub(wrist),pole,.278);
      const handAxis=elbow.clone().sub(wrist).normalize();
      const palm=V(-.55*s,0,-1);
      if (inside) {
        handAxis.lerp(V(-s,.01,.16),grip);
        palm.lerp(V(0,-1,0),grip);
      }
      orient(b['glove'+s],wrist,handAxis,palm);
      points['arm'+s]=armRoot; points['elbow'+s]=elbow; points['hand'+s]=wrist;
    }
    shade(this.shadow,hip,.94,1.6,-yaw,.266+.14*crouch);
    shade(this.contact,b.board.position,.506,1.503,-yaw,.61);
  }

  crash(opts) {
    if(this.fall)return;
    const fall=this.fall=breakaway(this,opts);
    const b=this.bones;
    for(const key of Object.keys(fall.gear||{})){
      const bone=b[key];
      bone.loose=true;
      this.looseBones.push(bone);
    }
    if(b.helmet.loose)b.head.scale.setScalar(1);
    for(const side of sides){
      if(b[shoeName(side)].loose)b['sock'+side].scale.setScalar(1);
    }
    if(fall.events?.eject)this.shadow.visible=this.contact.visible=false;
    if(fall.events?.blast){
      // A wheel torn free has already left its axle and survives the blast.
      this.contact.visible=false;
      for(const bone of this.mesh.skeleton.bones){
        if(bone.begin>=b.board.begin&&!bone.loose)bone.scale.setScalar(0);
      }
    }
  }

  tumble(dt) {
    if (!this.fall) return this.points.hip;
    advanceFall(this.fall,dt);
    const p=this.fall.points;
    const b=this.bones;
    const spine=p.shoulder.clone().sub(p.hip);
    const across=p.arm1.clone().sub(p['arm-1']);
    const facing=V().crossVectors(spine,across).normalize();
    orient(b.jersey,p.hip,spine,facing);
    orient(b.helmet.loose?b.head:b.helmet,p.head,p.head.clone().sub(p.shoulder),facing);
    for(const s of sides) {
      const hip=p['hip'+s], ankle=p['foot'+s], knee=p['knee'+s];
      const shoulder=p['arm'+s], elbow=p['elbow'+s], hand=p['hand'+s];
      const footDir=p['toe'+s].clone().sub(ankle);
      const lower=knee.clone().sub(ankle);
      orient(b['calf'+s],ankle,lower,footDir,.427);
      orient(b['thigh'+s],knee,hip.clone().sub(knee),footDir,.452);
      const shoe=b[shoeName(s)];
      orient(shoe.loose?b['sock'+s]:shoe,ankle,lower,footDir);
      orient(b['arm'+s],elbow,shoulder.clone().sub(elbow),facing,.313);
      orient(b['fore'+s],hand,elbow.clone().sub(hand),facing,.278);
      orient(b['glove'+s],hand,elbow.clone().sub(hand),facing);
    }
    const mid=p.tail.clone().lerp(p.nose,.5).addScaledVector(this.fall.axisY,-.023);
    const axis=p.nose.clone().sub(p.tail);
    orient(b.board,mid,this.fall.axisY,axis);
    if(this.fall.events?.blast)b.board.scale.setScalar(0);
    this.angularSpeed*=Math.exp(-dt*1.5);
    this.spin=(this.spin-dt*this.angularSpeed)%(2*PI);
    this.trucks(0,0);
    for(const bone of this.looseBones){
      const item=this.fall.gear[bone.name];
      bone.position.copy(item.p);
      bone.quaternion.copy(item.q);
    }
    const focus=p.hip.clone().lerp(p.shoulder,.49);
    shade(this.contact,mid,.62,1.43,-Math.atan2(axis.x,-axis.z),.54/(1+max(0,mid.y)*4));
    shade(this.shadow,focus,1.22,2.14,-Math.atan2(spine.x,-spine.z),.57/(1+max(0,focus.y)));
    return focus;
  }
}
