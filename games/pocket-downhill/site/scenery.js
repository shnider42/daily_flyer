import * as THREE from './three.module.min.js';
import {raceScenery} from './roadside.js';

// Local prop coordinates are in metres. +Z faces the approaching rider.
// Collect indexed faces by material so even a whole hillside takes three draws.
const tau = Math.PI * 2;
function batch() {
  const xyz = [], rgb = [], faces = [];
  const color = new THREE.Color();
  return {
    vertex(x,y,z,hex,light=1,alpha=1) {
      xyz.push(x,y,z);
      color.setHex(hex);
      rgb.push(color.r * light, color.g * light, color.b * light, alpha);
      return xyz.length/3 - 1;
    },
    tri(a,b,c) { faces.push(a,b,c); },
    quad(a,b,c,d) { faces.push(a,b,c,a,c,d); },
    finish(group,kind) {
      if (!faces.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb,4));
      geometry.setIndex(faces);
      const props = {vertexColors:true, side:THREE.DoubleSide};
      const material = kind === 'solid'
        ? new THREE.MeshLambertMaterial({...props,flatShading:true})
        : new THREE.MeshBasicMaterial(kind === 'shade'
          ? {...props,transparent:true,depthWrite:false,polygonOffset:true,
             polygonOffsetFactor:-1,polygonOffsetUnits:-1} : props);
      const mesh = new THREE.Mesh(geometry,material);
      mesh.name = 'Scenery ' + kind;
      group.add(mesh);
    }
  };
}

export function scenery(group, course, from, to, point, seed) {
  const {id, width} = course, edge = width/2;
  const alpine = id === 'alpine', coast = id === 'coast', forest = id === 'forest';
  const fjord = id === 'plunge', desert = id === 'desert', night = id === 'night', vista = coast || alpine || fjord;
  let state = (seed|0) ^ Math.imul(Math.round(from*5), 2654435761) ^ 79323;
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0)/4294967296;
  }
  const range = (a,b)=>a+(b-a)*rand();
  const pick = a=>a[Math.floor(rand()*a.length)];
  const solid = batch(), shade = batch(), glow = batch();
  let base, c, k, roadC, roadK, along, across, scale;
  function place(s,x,yaw=0,size=1) {
    along = s;
    across = x;
    scale = size;
    base = point(s,x);
    const next = point(s+.4,x);
    const dx = base.x-next.x, dz = base.z-next.z;
    const l = Math.hypot(dx,dz) || 1;
    roadC = dz/l;
    roadK = dx/l;
    c = roadC*Math.cos(yaw)-roadK*Math.sin(yaw);
    k = roadK*Math.cos(yaw)+roadC*Math.sin(yaw);
  }
  function v(x,y,z,color,lit=1,b=solid,alpha=1) {
    return b.vertex(base.x+(x*c+z*k)*scale,base.y+y*scale,base.z+(z*c-x*k)*scale,color,lit,alpha);
  }
  // Sloped ground and road banking are sampled directly. Soften the penumbra
  // with a translucent outer ring. No shadow maps or texture loads on phones.
  function shadow(r,h=0,opacity=.42) {
    const dx = (-.72*roadC+.3*roadK)*h*.48;
    const ds = (.72*roadK+.3*roadC)*h*.48;
    const n = h ? 14 : 7;
    function mark(x,s,a) {
      const p = point(along+ds+s,across+dx+x,.075);
      return shade.vertex(p.x,p.y,p.z,0x162636,1,a);
    }
    const mid = mark(0,0,opacity);
    const l = Math.hypot(dx,ds);
    const sn = l ? ds/l : 0, cs = l ? dx/l : 1;
    for(let j=0;j<n;j++){
      const phi = tau*j/n, x = Math.cos(phi)*(l+r);
      const s = Math.sin(phi)*r*(h && j%2 ? .8 : 1);
      const u = x*cs-s*sn, w = x*sn+s*cs;
      mark(u*.65,w*.65,opacity*.72);
      mark(u,w,0);
      const a = mid+1+2*j, b = mid+1+2*((j+1)%n);
      shade.tri(mid,a,b);
      shade.quad(a,a+1,b+1,b);
    }
  }
  function box(x,y,z,w,h,d,color,b=solid) {
    w *= .5; h *= .5; d *= .5;
    const a = v(x-w,y-h,z-d,color,.79,b);
    v(x+w,y-h,z-d,color,.79,b);
    v(x+w,y-h,z+d,color,.79,b);
    v(x-w,y-h,z+d,color,.79,b);
    v(x-w,y+h,z-d,color,1,b);
    v(x+w,y+h,z-d,color,1,b);
    v(x+w,y+h,z+d,color,1,b);
    v(x-w,y+h,z+d,color,1,b);
    for(let i=0;i<4;i++){
      const j = (i+1)%4;
      b.quad(a+i,a+j,a+4+j,a+4+i);
    }
    b.quad(a,a+1,a+2,a+3);
    b.quad(a+4,a+5,a+6,a+7);
  }
  function beam(x,y,z,x1,y1,z1,r,color) {
    const dir = new THREE.Vector3(x1-x,y1-y,z1-z).normalize();
    const side = new THREE.Vector3(Math.abs(dir.y)>.9?1:0,1,0).cross(dir).normalize().multiplyScalar(r);
    const up = new THREE.Vector3().crossVectors(side,dir);
    const ring = (xx,yy,zz)=>{
      for(const axis of [side,up]) {
        v(xx+axis.x,yy+axis.y,zz+axis.z,color);
        v(xx-axis.x,yy-axis.y,zz-axis.z,color);
      }
    };
    ring(x,y,z); ring(x1,y1,z1);
    const a = v(x1,y1,z1,color)-8;
    for(const [i,j] of [[0,2],[2,1],[1,3],[3,0]]) {
      solid.quad(a+i,a+j,a+j+4,a+i+4);
      solid.tri(a+i+4,a+j+4,a+8);
    }
  }
  // Superimposed frustums are useful for both tapered trunks and cliff strata.
  function taper(x,y,z,r,h,top,color,n=6,jitter=0,squash=1,b=solid) {
    const phi = rand()*tau;
    let a;
    for(let i=0;i<n;i++){
      const t = phi+tau*i/n;
      const s = Math.sin(t), q = Math.cos(t);
      const d = 1+range(-jitter,jitter);
      const p = v(x+r*s*d,y+range(-jitter,jitter)*r*.6,z+r*q*d*squash,color,.68,b);
      if(!i) a = p;
      v(x+top*s*d,y+h+range(-jitter,jitter)*top*.6,z+top*q*d*squash,color,1,b);
    }
    for(let i=0;i<n;i++){
      const u = a+i*2, w = a+((i+1)%n)*2;
      b.quad(u,u+1,w+1,w);
      if(i>0 && i<n-1) {
        b.tri(a+1,u+1,w+1);
        b.tri(a,w,u);
      }
    }
  }
  function tuft(x,y,z,r,h,color,n=6,flat=1) {
    const lo = v(x,y-h*.81,z,color,.49);
    const hi = v(x+r*.14,y+h,z,color,1.12);
    for(let i=0;i<n;i++){
      const a = i*tau/n;
      const d = range(.84,1.15)*r;
      v(x+Math.sin(a)*d,y+range(-.24,.24)*h,z+Math.cos(a)*d*flat,color,range(.75,.98));
      v(x+Math.sin(a+.38)*d*.74,y+h*range(.46,.75),z+Math.cos(a+.38)*d*.74*flat,color,range(.89,1.1));
    }
    for(let i=0;i<n;i++){
      const a = hi+1+i*2, b = hi+1+((i+1)%n)*2;
      solid.tri(lo,a,b);
      solid.quad(a,b,b+1,a+1);
      solid.tri(a+1,b+1,hi);
    }
  }

  const spruces = fjord ? [0x173644,0x203e57,0x245053] : night ? [0x234052,0x294c52,0x386359] : [0x144a42,0x1c5649,0x21634f,0x356e52,0x437d58];
  const leaves = [0xc94a25,0xe37726,0xad3428,0xe8ae30,0xf0bc3b,0xa94229,0xe98a2a];
  function fir(h,far) {
    const r = h*range(.125,.18);
    const wood = night?0x342d39:0x594238, green = pick(spruces);
    taper(0,-1,0,h*.022,h*.69,h*.012,wood,5);
    let layers = far?3:4;
    for(let i=0;i<layers;i++){
      const t = i/(layers-1);
      const radius = r*(1-t*.5);
      const y = h*(.18+.54*t);
      const hue = fjord ? 0xd4e7ff : i===layers-1 ? (night?0x42776d:0x51875f) : green;
      const skirt = fjord ? green : hue;
      const n = far?6:8, phase = rand()*tau;
      const top = v(h*.016,y+h*(.42-.14*t),0,hue,1.16);
      for(let j=0;j<n;j++){
        const angle = j*tau/n+phase;
        const d = radius*range(.85,1.14);
        const wave = (j%2)*.055*h;
        v(Math.sin(angle)*d,y+wave,Math.cos(angle)*d,skirt,range(.55,.86));
        if(!far) v(Math.sin(angle+.21)*d*.59,y+h*.13+wave*.48,Math.cos(angle+.21)*d*.59,hue,.91);
      }
      for(let j=0;j<n;j++) {
        const a = top+1+(far?1:2)*j, b = top+1+(far?1:2)*((j+1)%n);
        if(far) solid.tri(top,a,b);
        else { solid.quad(a,a+1,b+1,b); solid.tri(top,a+1,b+1); }
      }
    }
    if(!far) shadow(r*1.05,h*.92,.39);
  }
  function maple(h,far) {
    const white = !night && rand()<.23;
    const trunk = white ? 0xe3ceb0:0x513834;
    const hue = night? pick([0xbb6e89,0xd991a2,0x955779]) : pick(leaves);
    const r = (white?.18:.29)*h;
    taper(0,-.85,0,h*.027,h*.77,h*.013,trunk,6);
    if(!far && white) {
      for(let i=1;i<=4;i++) taper(0,h*i*.09,0,h*.026,h*.01,h*.023,0x5c4544,6,.16);
    }
    tuft(0,h*.75,0,r,h*.32,hue,7);
    if(!far) {
      for(let j=0;j<3;j++){
        const a = tau*j/3, x = Math.sin(a)*r*.83, z = Math.cos(a)*r*.83;
        const y = range(.48,.67)*h;
        beam(0,h*.26,0,x,y,z,h*.017,trunk);
        tuft(x,y,z,r*.72,.218*h,hue,5);
      }
      shadow(r*1.38,h,.4);
    }
  }
  function palm(h) {
    const d = range(-1,1);
    beam(0,-1,0,d*.3,h*.52,0,.22,0x79533e);
    beam(d*.3,h*.5,0,d,h,0,.16,0x98704e);
    for(let i=0;i<14;i++){
      const a = i*2.4;
      const len = range(1.85,3.28);
      const x = Math.sin(a)*len,z = Math.cos(a)*len;
      const y = h+range(.08,1.22);
      const hue = pick([0x39714a,0x49834e,0x668a43,0x337454]);
      const root = v(d,h,0,hue,.66), end = v(d+x,y-range(.6,1.9),z,hue);
      const ridge = v(d+x*.58,y,z*.58,hue,1.1);
      for(const side of [-.14,.14]){
        const wing = v(d+x*.54+side*z,y-.28,z*.54-side*x,hue,.9);
        solid.tri(root,wing,ridge);
        solid.tri(ridge,wing,end);
      }
    }
    if(!course.forks)shadow(2,h,.36);
  }
  function cypress(h) {
    const hue = pick([0x365844,0x526947,0x526137,0x33644e]);
    beam(0,-1,0,h*.09,h*.7,0,.32,0x674f3e);
    for(let i=0;i<4;i++){
      const x = h*(i*.165-.12), y = h*range(.51,.88), z = h*range(-.17,.17);
      beam(0,h*.25,0,x,y,z,.16,0x584439);
      tuft(x,y,z,h*.27,h*.18,hue,6,1.14);
    }
    shadow(h*.34,h,.31);
  }
  function yucca(h) {
    const color = pick([0x5d793e,0x6f7f43,0x81934b,0x56745c]);
    for(let i=0;i<14;i++) {
      const a = i*2.4, r = h*range(.14,.98);
      const x = Math.cos(a), z = Math.sin(a);
      const p = v(0,-.09,0,color,.53);
      v(x*r*.45+z*.12,r*.31,z*r*.45-x*.12,color,.8);
      v(x*r*.45-z*.12,r*.31,z*r*.45+x*.12,color,.96);
      v(x*r,h*1.19-r*.68,z*r,color,1.29);
      solid.tri(p,p+1,p+2);
      solid.tri(p+1,p+2,p+3);
    }
  }
  function spire(h) {
    // An apron of scree supports the layered sandstone cap.
    const r = h*range(.19,.35);
    const baseColor = pick([0xb64f35,0xb64c2a,0xd76437,0xc15a34]);
    taper(0,-h*.36,0,r*1.93,h*.68,r*.91,baseColor,7,.13,1.2);
    taper(0,h*.2,0,r,h*.59,r*.75,baseColor,7,.12,.95);
    taper(0,h*.72,0,r*.82,h*.15,r*.88,0x9f442e,7,.08);
    taper(0,h*.83,0,r*.94,h*.15,r*.88,0xe48650,7,.06);
    taper(0,h*.96,0,r*.81,h*.04,r*.71,0xffbc74,7,.04);
    shadow(r*1.52,h,.26);
  }

  const reserve = [];
  function site(s,x,r,yaw=0,size=1) {
    reserve.push([s,x,r]);
    place(s,x,yaw,size);
  }
  function clear(s,x,r) {
    for (const [a,b,d] of reserve) {
      if((s-a)**2+(x-b)**2 < (d+r)**2) return false;
    }
    return true;
  }
  const cream = 0xffe2ae, charcoal = 0x323a40, wood = 0x77402a;
  function gable(y,w,d,h,wall,roof) {
    for (const end of [-1,1]) {
      solid.tri(v(-w,y,d*end,wall),v(w,y,d*end,wall),v(0,y+h,d*end,wall));
      const e = (d+.42)*end;
      solid.quad(v(0,y+h,-e,roof),v(0,y+h,e,roof),v(end*w*1.16,y-.16*h,e,roof),v(end*w*1.16,y-.16*h,-e,roof));
      for(const side of [-1,1]) beam(0,y+h,e,w*1.16*side,y-h*.16,e,.12,wood);
    }
  }
  function chalet(s,x,small) {
    site(s,x,6,.93,small?.78:1);
    shadow(5,5,.47);
    box(0,.78,0,7.2,2.6,5.5,cream);
    box(0,-2.4,0,7.25,3.89,5.58,0x71685b);
    box(0,-.51,3.31,7.56,.23,1.27,wood);
    for(let j=0;j<8;j++) box(0,-1.9-j*.094,4.07+j*.26,1.77,2.86-j*.188,.27,0xad8051);
    for(const dir of [-1,1]) {
      for(const u of [1.03,3.56]) box(dir*u,-1.28,3.76,.18,3.99,.18,wood);
      box(dir*2.35,.38,3.8,2.79,.12,.12,wood);
    }
    box(0,3.25,0,7.65,2.4,5.75,0x995331);
    gable(4.45,3.825,2.875,2.42,wood,0x493739);
    box(-1.9,5.64,-1,.76,2.68,.73,0xc99372);
    box(-1.9,7,-1,.92,.18,.95,charcoal);
    box(0,.72,2.8,1.15,2.6,.14,wood);
    for(const side of [-1,1]){
      for(const y of [1.03,3.36]){
        box(side*2.32,y,2.89,1.21,1.35,.12,cream);
        box(side*2.32,y,2.96,.94,1.08,.09,0x254655);
        box(side*2.32,y,3.02,.075,1.08,.08,cream);
        for(const j of [-1,1]) box(side*2.32+j*.83,y,2.93,.37,1.33,.13,0x20554f);
        box(side*3.85,y,.6,.12,1.25,1,0x254655);
      }
    }
    box(0,2.22,3.25,7.71,.22,.86,wood);
    for(const dir of [-1,1]) box(dir*3.56,1.34,3.69,.19,2.05,.18,wood);
    box(0,2.97,3.67,7.71,.13,.13,0x65362b);
    for(let i=-9;i<=9;i++) box(.41*i,2.54,3.67,.19,.8,.1,0x924322);
    for(const x of [-2.41,0,2.41]){
      box(x,2.79,3.85,1.68,.34,.34,0x674031);
      for(let i=-2;i<=2;i++) tuft(x+i*.31,3.03,3.88,.28,.17,i%2?0xde2f34:0x588238,4);
    }
    box(0,4.97,2.91,1.1,.83,.07,cream);
    box(0,4.97,2.97,.89,.64,.065,0x294651);
  }
  function swissFlag(s) {
    site(s,-edge-2.48,.63,.35);
    taper(0,-.35,0,.058,5.86,.043,0xbab8ae,6);
    const red = 0xe83027;
    box(-.98,4.41,0,1.97,1.97,.04,red);
    box(-.98,4.41,0,.39,1.17,.06,0xfff8e9);
    box(-.98,4.41,0,1.17,.39,.06,0xfff8e9);
    shadow(.42);
  }
  function norwegianFlag(s,side) {
    site(s,side*(edge+1.95),.6,-side*.36,1.26);
    taper(0,-.55,0,.087,7.08,.06,0xa8b6cd,6);
    // Cut each band from the same rippling cloth to keep the Nordic cross
    // crisp from a distance without a texture, depth bias or overlapping faces.
    const stops=[0,6,7,9,10,16,22];
    const corner=(i,j,hue)=>{
      const u=stops[i];
      return v(side*u*.141,6.38-j*.141-.1*Math.sin(u*.21),.25*Math.sin(u*.4),hue,1,glow);
    };
    for(let i=0;i<6;i++)for(let j=0;j<5;j++){
      const hue=i===2||j===2?0x082355:(i===1||i===3||j===1||j===3)?0xfff9e9:0xe82037;
      glow.quad(corner(i,stops[j],hue),corner(i+1,stops[j],hue),corner(i+1,stops[j+1],hue),corner(i,stops[j+1],hue));
    }
    shadow(.45);
  }
  function cabin(s,x) {
    site(s,x,5.55,-Math.sign(x)*.78);
    const snow=0xecf1ff, red=0xc72c29;
    shadow(3.9,4,.42);
    for(const u of [-2.54,0,2.54])for(const z of [-2.44,2.44])box(u,-2,z,.38,5.2,.38,charcoal);
    box(0,.36,0,6.1,.35,5.65,wood);
    box(0,1.93,0,5.64,2.78,5.1,red);
    gable(3.32,2.82,2.55,1.83,red,snow);
    box(1.5,4.49,-1.24,.58,2.24,.55,charcoal);
    box(1.5,5.66,-1.24,.69,.15,.68,snow);
    box(0,1.5,2.58,1.09,2,.19,wood);
    box(0,3.38,2.62,5.7,.14,.15,snow);
    for(const side of [-1,1]){
      box(2.78*side,1.94,2.57,.16,2.95,.15,snow);
      box(1.76*side,2.03,2.6,1.22,1.4,.15,snow);
      box(1.76*side,2.03,2.71,1,1.2,.09,0xffb550,glow);
      box(1.76*side,2.03,2.78,.075,1.2,.08,charcoal);
      box(1.76*side,2.04,2.78,1,.08,.08,charcoal);
      box(2.87*side,2.03,.5,.14,1.46,1.51,snow);
      box(2.96*side,2.03,.5,.1,1.2,1.25,0xffb550,glow);
    }
  }
  function barn(s,x) {
    site(s,x,7,-Math.sign(x)*1.04);
    shadow(5,6);
    box(0,1.56,0,7.8,4.87,6.2,0xc94229);
    box(0,-2.26,0,7.77,3.11,6.15,0x8a725d);
    for(let j=0;j<8;j++) box(0,-2.04-j*.1,3.41+j*.32,3.94,2.64-j*.2,.34,0xa77b4d);
    gable(4,3.9,3.1,3.2,0xb83327,0x344353);
    for(const side of [-1,1]){
      box(side*3.89,1.21,3.1,.21,5.6,.18,cream);
      box(side*1.78,1.22,3.25,.16,4.18,.13,cream);
      beam(side*1.76,3.18,3.25,-side*1.76,-.58,3.25,.11,cream);
    }
    box(0,1.23,3.14,3.62,3.95,.13,0x982c20);
    box(0,3.25,3.24,3.8,.18,.13,cream);
    box(0,4.11,3.15,8,.21,.2,cream);
    box(0,5.14,3.13,1.32,1.28,.11,cream);
    box(0,5.14,3.23,1.07,1,.11,0x493d35);
    taper(-5.3,-3,-1,1.61,10.85,1.6,0xc8c5af,12);
    taper(-5.3,7.8,-1,1.78,1.59,.57,0x51606b,12);
  }
  function lighthouse(s,x) {
    site(s,x,4,.28);
    shadow(3,9);
    const red = 0xe24f35;
    for(let i=0;i<5;i++) taper(0,i*2.9-3,0,2.55-i*.24,2.9,2.31-i*.24,i%2?red:0xffedd0,12);
    taper(0,11.47,0,1.86,.36,1.86,charcoal,12);
    taper(0,11.83,0,1.19,1.94,1.19,0xffe4a4,10,0,1,glow);
    for(let i=0;i<8;i++){
      const a = i*tau/8;
      box(Math.sin(a)*1.21,12.8,Math.cos(a)*1.21,.13,2,.13,charcoal);
    }
    taper(0,13.78,0,1.67,1.19,.23,red,12);
    taper(0,14.96,0,.1,1.68,.05,charcoal,6);
    for(let i=0;i<3;i++) box(0,i*3.02+2,2.23-i*.24,.56,1.05,.18,charcoal);
  }
  function lift(s) {
    // Twin cables descend from the mountainside to the lake. Even the lowest
    // cabin clears the roadway by over eight metres.
    const gray = 0x535e63, red = 0xea3c27;
    const a = edge+4.45;
    for(const side of [-1,1]) {
      const h = 14-1.8*side;
      reserve.push([s,a*side,2]);
      place(s,0);
      beam(a*side,-3,0,a*side,h,0,.31,gray);
      box(a*side,h-.26,0,.54,.45,5.3,gray);
      for(const d of [-1,1]) beam(a*side,h-2,0,a*side,h-.24,d*2,.16,gray);
      box(a*side,h-.12,0,.71,.28,4.7,charcoal);
      beam(-a,15.8,side*2.1,a,12.2,side*2.1,.046,charcoal);
      const x = side*4.2, y = 14-.18*x, z = side*2.1;
      box(x,y-.78,z,.11,1.55,.13,gray);
      box(x,y-2.34,z,2.31,1.91,1.86,red);
      box(x,y-2.12,z,2.39,1.06,1.94,0x203a49);
      box(x,y-1.48,z,2.41,.18,2.01,cream);
      box(x,y-2.07,z,.09,1.17,1.97,charcoal);
      box(x,y-2.87,z,2.32,.14,1.91,cream);
    }
  }
  function torii(s,x) {
    site(s,x,4,-Math.sign(x)*.95);
    const red = 0xfb4324, dark = 0x2b2532;
    shadow(3.6,3.5);
    for (const d of [-1,1]) {
      taper(d*2,-1.2,0,.26,6,.19,red,8);
      taper(d*2,-1.4,0,.32,2.2,.32,dark,8);
      beam(d*2.65,4.78,0,d*3.7,5.01,0,.27,dark);
      box(d*2.95,3.86,0,.06,.99,.06,0x282539);
      taper(d*2.95,3.03,0,.24,.57,.24,0xff9652,8,0,1,glow);
      box(d*2.95,3.63,0,.44,.085,.44,dark);
      box(d*2.95,3,0,.33,.075,.33,dark);
    }
    box(0,3.65,0,5.41,.31,.28,red);
    box(0,4.46,0,6.52,.43,.54,red);
    box(0,4.81,0,5.5,.37,.65,dark);
    box(0,4.03,0,.59,.83,.31,0xffb759);
    box(0,4.03,0,.49,.73,.34,dark);
  }
  function lantern(s,x) {
    site(s,x,.75);
    const stem = 0x433749;
    box(0,1.43,0,.14,4.01,.14,stem);
    box(0,3.46,0,1.23,.11,.11,stem);
    const shift = -Math.sign(x)*.49;
    box(shift,3.34,0,.05,.39,.05,stem);
    taper(shift,2.55,0,.23,.62,.23,0xff9857,8,0,1,glow);
    box(shift,2.51,0,.31,.08,.31,stem);
    box(shift,3.19,0,.35,.08,.35,stem);
    const center = shade.vertex(base.x,base.y+.06,base.z,0xff6633,1,.51);
    for(let j=0;j<9;j++) {
      const p = point(s+Math.sin(j*tau/9)*2,x+Math.cos(j*tau/9)*2,.05);
      shade.vertex(p.x,p.y,p.z,0xff6633,1,0);
      shade.tri(center,center+1+j,center+1+(j+1)%9);
    }
    const lampX = base.x+shift*c, lampZ = base.z-shift*k;
    const halo = shade.vertex(lampX,base.y+2.86,lampZ,0xffb45c,1,.38);
    for(let j=0;j<10;j++) {
      const dx = Math.cos(j*tau/10)*.97;
      shade.vertex(lampX+dx*c,base.y+2.86+Math.sin(j*tau/10),lampZ-dx*k,0xff5a21,1,0);
      shade.tri(halo,halo+1+j,halo+1+(j+1)%10);
    }
  }
  function arch(s,x) {
    site(s,x,11,-Math.sign(x)*.96);
    shadow(9,6,.29);
    let last;
    for(let i=0;i<=12;i++){
      const a = Math.PI*i/12, u = Math.cos(a), w = Math.sin(a);
      const top = 11.8*w-2;
      const bottom = 9.6*w-2.38;
      const first = v(10.7*u,top+range(-.45,.43),1.77,0xe0713a);
      v(10.7*u,top,-1.43,0xffb463);
      v(6.37*u,bottom,-1.21,0x9b4228);
      v(6.37*u,bottom+range(-.25,.25),1.34,0xb94f32);
      v(8.56*u,(top+bottom)*.5,2.04,0xce5c2f);
      if(i) for(let j=0;j<5;j++) {
        const k = (j+1)%5;
        solid.quad(first+j,last+j,last+k,first+k);
      }
      last = first;
    }
    for(const d of [-1,1]) {
      taper(d*8.67,-5.5,0,4.66,6.8,2.44,0xd95830,7,.11);
      taper(d*8.67,1.17,0,2.43,.4,2.23,0xf58d48,7,.09);
    }
  }

  // Keep ridge props in the same three batches as the original landscapes.
  // The offsets repeat in road space, so arches never drift across a seam.
  function interval(first,spacing,draw){
    const start=first+Math.max(0,Math.ceil((from-first)/spacing))*spacing;
    for(let s=start;s<Math.min(to,course.length-12);s+=spacing)draw(s);
  }
  function flags(s){
    const half=edge+1.84, cord=0x363141, top=point(s,0).y+11;
    for(const side of [-1,1]){
      site(s,side*half,.65);
      const h=top-base.y;
      taper(0,-1.35,0,.118,h+1.5,.072,wood,6);
      taper(0,h-.03,0,.18,.43,.04,0xf3ad21,6);
      shadow(.54);
    }
    place(s,0);
    const cloth=[0x1750cc,0xfffcdf,0xe93429,0x13ac71,0xffc71d];
    const height=x=>9.38+1.62*(x/half)**2;
    const n=15;
    for(let i=0;i<n;i++){
      const x=(i*2/n-1)*half,u=x+2*half/n;
      beam(x,height(x),0,u,height(u),0,.028,cord);
      const hue=cloth[i%5],d=range(.78,1.19),wind=range(.11,.4);
      const a=v(x,height(x),0,hue,1,glow);
      v(u-.048,height(u),0,hue,1,glow);
      v(u-.05,height(u)-d*.6,wind,hue,.87,glow);
      v(x-.08,height(x)-d*.6,wind,hue,.94,glow);
      v(x-.15,height(x)-d,wind*.78,hue,.73,glow);
      v(u-.17,height(u)-d,wind*1.16,hue,.98,glow);
      glow.quad(a,a+1,a+2,a+3);
      glow.quad(a+3,a+2,a+5,a+4);
    }
  }
  function glacier(h,r){
    // Chisel each serac out of three skewed prisms, leaving a broken snow cap.
    const color=pick([0x66cbe9,0x87daf3,0x76afdb,0x63b2d3]);
    const tilt=range(-.24,.14)*r;
    const cap=v(tilt,h,0,0xe3f8ff);
    for(let i=0;i<6;i++){
      const a=i*tau/6,x=r*Math.cos(a),z=r*Math.sin(a);
      const y=range(.58,.91)*h;
      v(x,-r*1.5,z,0x335882,.66);
      v(x*.76+tilt,y*.79,z*.74,color,range(.76,1.08));
      v(x*.76+tilt,y*.79,z*.74,0xc0e4f4);
      v(x*.6+tilt,y,z*.59,0xe3f8ff);
    }
    for(let i=0;i<6;i++){
      const a=cap+1+4*i,b=cap+1+4*((i+1)%6);
      solid.quad(a,a+1,b+1,b);
      solid.quad(a+2,a+3,b+3,b+2);
      solid.tri(cap,a+3,b+3);
    }
  }
  function tent(s,x){
    site(s,x,2.55,-Math.sign(x)*.73);
    const color=pick([0xff9e13,0xe64820,0xffc319]);
    box(0,-1.33,0,4.12,2.82,4.15,0xb8ddf0);
    taper(0,.04,0,2.16,1.15,1.48,color,8);
    taper(0,1.15,0,1.52,.89,.51,color,8);
    taper(0,.08,0,2.2,.22,2.1,0x233553,8);
    solid.tri(v(-.87,.22,2.17,0x1b283f),v(.87,.22,2.17,0x1b283f),v(0,1.68,1.19,0x1b283f));
    for(const side of [-1,1]){
      beam(.88*side,.21,2.18,0,1.69,1.21,.048,0xffe69c);
      beam(.4*side,2,0,2.61*side,-.08,.34,.031,0x333d57);
    }
    shadow(2.56);
  }
  function stupa(s){
    site(s,-edge-5.42,3.75,.54);
    const white=0xfdf1d8,gold=0xffbd3f;
    box(0,-1.07,0,5.6,4.1,5.6,0x68728a);
    for(let i=0;i<3;i++)box(0,1.16+.48*i,0,5.5-.47*i,.5,5.5-.47*i,white);
    taper(0,2.32,0,2.08,1.49,1.76,white,12);
    taper(0,3.81,0,1.76,.87,.93,white,12);
    box(0,5.22,0,1.81,1.17,1.81,0x971f2d);
    box(0,5.38,0,1.88,.33,1.88,gold);
    for(let i=0;i<6;i++){
      const r=1.31-i*.18;
      taper(0,5.85+i*.43,0,r,.46,r-.34,gold,8);
    }
    taper(0,8.39,0,.21,1.52,.02,gold,6);
    shadow(3,6);
  }
  function himalaya(){
    interval(21,292,flags);
    interval(135,412,stupa);
    interval(42,321,s=>{
      for(const [d,x] of [[0,5.41],[6,7.8],[11.5,5.5]]){
        if(clear(s+d,-edge-x,2.67))tent(s+d,-edge-x);
      }
    });
    for(let s=from+2;s<to;s+=range(5,11)){
      place(s,-edge-range(13,22),range(-.43,.43));
      glacier(range(8,21),range(3.7,6.8));
    }
    for(const side of [-1,1]){
      for(let s=from+3;s<to;s+=range(3.3,7.4)){
        const x=side*(edge+range(3.12,side>0?5.9:10.8));
        if(!clear(s,x,1.95))continue;
        site(s,x,1.57);
        const r=Math.min(Math.abs(x)-edge-1.27,range(1.38,3.38));
        const tall=side<0 || (s>46&&rand()<.21);
        glacier(tall?range(2.4,8.63):range(.34,1.52),r);
        shadow(r*1.4);
        tuft(.37*r,.27,1.26*r,r*.69,.62,0xd8eaf9,5);
      }
    }
  }

  function lava(side){
    // Rings through successive cross-sections keep the bright core connected
    // and parallel to the actual slope, including at 96-metre chunk edges.
    let prev;
    for(let s=from;s<=to;s+=2){
      const reach=4.6+.88*Math.sin(s*.14)+.35*Math.cos(s*.28);
      const radius=1.37+.38*Math.sin(s*.33)+.42*Math.cos(s*.17);
      const ring=[];
      for(const [u,hue] of [[-1.21,0x5a1920],[-1,0xe52a12],[-.74,0xff5916],[-.25,0xffc235],[.14,0xffda54],[.66,0xff7223],[1,0xdc3119],[1.14,0x671820]]){
        const offset=u*radius+.17*Math.sin(s*.45+u*5);
        const p=point(s,side*(edge+reach+offset),.21);
        ring.push(glow.vertex(p.x,p.y,p.z,hue));
      }
      if(prev) for(let i=1;i<ring.length;i++)glow.quad(prev[i-1],prev[i],ring[i],ring[i-1]);
      prev=ring;
      if(s===to)break;
      place(s,side*(edge+reach));
      for(let j=0;j<3;j++){
        const x=range(-1,1),y=range(.46,4.3),r=range(.018,.087);
        const i=v(x,y,0,pick([0xffd561,0xff6119]),1,glow);
        v(x+r,y+r*3,0,0xffd562,1,glow);
        v(x-r,y+r*.8,.05,0xff3c0b,1,glow);
        glow.tri(i,i+1,i+2);
      }
    }
  }
  function basalt(h,r){
    const hue=pick([0x42303a,0x352d39,0x542f36,0x483843]);
    taper(0,-r*1.22,0,r,h+r*.88,r*.85,hue,6,.12);
    taper(0,h-r*.51,0,r*.84,r*.31,r*.76,0xfb4916,6,.09,1,glow);
    taper(0,h-r*.28,0,r*.82,r*.48,r*.71,hue,6,.14);
  }
  function villa(s,x){
    site(s,x,5.45,-Math.sign(x)*.85);
    const wall=pick([0xe29065,0xffd6a1,0xd57951,0xf3b069]);
    const roof=pick([0xb64228,0x93312b,0xb35938]);
    box(0,-2.7,0,6.44,5.83,5.1,0x69505b);
    box(0,2.94,0,6.42,5.92,5.02,wall);
    gable(5.86,3.21,2.51,1.37,wall,roof);
    box(1.41,6.54,-1.15,.53,1.88,.63,wall);
    box(1.41,7.52,-1.15,.71,.14,.79,roof);
    for(const d of [-1,1]){
      box(d*1.68,2.91,2.83,2.38,.14,.82,cream);
      for(const y of [1.36,4.13]){
        box(d*1.68,y,2.54,1.19,1.84,.13,cream);
        box(d*1.68,y,2.62,1,1.65,.08,0xffac59,glow);
        for(const w of [-1,1])box(d*1.68+w*.8,y,2.6,.48,1.89,.12,0x365455);
        box(d*3.27,y,.7,.18,1.74,1,0x2f3b47);
      }
      box(d*1.68,3.75,3.24,2.29,.1,.1,charcoal);
      for(let j=-2;j<=2;j++)box(d*1.68+.55*j,3.34,3.24,.058,.86,.06,charcoal);
    }
    shadow(3.3,5.3);
  }
  function aqueduct(s){
    place(s,0);
    for(let i=0;i<17;i++){
      const a=i*Math.PI/17,b=a+Math.PI/17-.008;
      const brick=i===8?0xffb275:pick([0x8e5a55,0xbe7662,0xa66558]);
      const p=(t,r,z)=>v(Math.cos(t)*r,6+Math.sin(t)*r,z,brick);
      const a0=p(a,6.4,1);
      p(b,6.4,1);p(b,8,1);p(a,8,1);
      p(a,6.4,-1);p(b,6.4,-1);p(b,8,-1);p(a,8,-1);
      solid.quad(a0,a0+1,a0+2,a0+3);
      solid.quad(a0+4,a0+5,a0+6,a0+7);
      solid.quad(a0,a0+1,a0+5,a0+4);
      solid.quad(a0+2,a0+3,a0+7,a0+6);
    }
    for(const d of [-1,1]){
      reserve.push([s,d*7.2,3.35]);
      box(7.2*d,1,0,1.75,10.05,2.16,0x9e6456);
      for(let j=0;j<6;j++)box(7.2*d,j+.92,0,1.94,.15,2.25,0xc68764);
      box(7.2*d,5.86,0,2.3,.54,2.57,0xc68764);
    }
    box(0,14.6,0,19,.99,2.12,0xa96856);
    box(0,15.22,0,19.4,.27,2.37,0xe2a271);
  }
  function campania(){
    const upper=from<course.length*.47;
    if(upper)lava(-1);
    if(from<course.length*.23)lava(1);
    interval(363,613,aqueduct);
    if(!upper){
      interval(20,123,s=>{
        villa(s,-edge-8.15);
        villa(s+13,-edge-11.42);
      });
      interval(81,192,s=>villa(s,edge+8.56));
    }
    for(let s=from+1;s<to;s+=range(3.8,7.7)){
      const x=-edge-range(10,21);
      if(!clear(s,x,3.7))continue;
      place(s,x);
      if(upper)basalt(range(4,13),Math.min(4,range(1.24,4.57)));
      else cypress(range(4.3,8.2));
    }
    for(const side of [-1,1]){
      for(let s=from+2;s<to;s+=range(3.1,6.3)){
        const x=side*(edge+range(2.46,5.81));
        if(!clear(s,x,1.62))continue;
        site(s,x,1.17);
        const r=Math.min(Math.abs(x)-edge-1.12,range(.8,1.64));
        shadow(r*1.43);
        if(upper&&side<0&&rand()<.36)basalt(range(1.81,3.42),r);
        else if(!upper&&rand()<.4)yucca(range(1.2,1.91));
        else tuft(0,.16,0,r,range(.52,1.2),pick([0x573840,0x4b2b35,0x322d39]),5);
      }
    }
  }

  const marble=0xfff0d6, limestone=0xdac9be, gilt=0xffb733, azure=0x1e42bc;
  function pillar(x,h,broken=false){
    box(x,-1.15,0,2.34,3.38,2.34,limestone);
    box(x,.68,0,2.12,.32,2.12,marble);
    taper(x,.84,0,1.04,.39,.88,marble,10);
    taper(x,1.21,0,.89,.19,.89,gilt,10);
    taper(x,1.4,0,.84,h-2.28,.69,marble,12,broken?.14:0);
    if(broken)return;
    taper(x,h-.89,0,.76,.17,.74,gilt,10);
    taper(x,h-.73,0,.73,.39,1.04,marble,10);
    box(x,h-.18,0,2.24,.37,2.24,marble);
  }
  function banner(x,y,z){
    box(x,y,z,2.25,.14,.15,gilt);
    box(x,y-1.74,z,1.76,3.45,.07,azure,glow);
    box(x,y-.23,z+.046,1.76,.11,.02,gilt,glow);
    box(x,y-3.25,z+.046,1.76,.11,.02,gilt,glow);
    const a=v(x-.88,y-3.46,z,azure,1,glow);
    v(x+.88,y-3.46,z,azure,1,glow);
    v(x,y-4.27,z+.29,azure,.7,glow);
    glow.tri(a,a+1,a+2);
    const b=v(x+.48,y-.45,z+.06,0xffe389,1,glow);
    v(x-.56,y-1.99,z+.06,gilt,1,glow);
    v(x+.17,y-1.87,z+.06,gilt,1,glow);
    v(x-.44,y-3.06,z+.06,0xffef98,1,glow);
    v(x+.57,y-1.53,z+.06,gilt,1,glow);
    v(x-.17,y-1.67,z+.06,gilt,1,glow);
    glow.tri(b,b+1,b+2);glow.tri(b+3,b+4,b+5);
  }
  function gate(s){
    const span=edge+2.5;
    place(s,0);
    for(const d of [-1,1]){
      reserve.push([s,d*span,3.6]);
      pillar(d*span,9.65);
      banner(d*span,9.25,1.15);
    }
    box(0,10.01,0,15.16,.76,2.4,marble);
    box(0,10.42,0,15.65,.16,2.68,gilt);
    box(0,10.74,0,15.76,.5,2.71,marble);
    for(let j=-8;j<=8;j++)box(j*.87,10,1.26,.23,.67,.18,limestone);
    for(const d of [-1,1]){
      const z=d*1.19;
      solid.tri(v(-7.83,10.95,z,0x213575),v(7.83,10.95,z,0x213575),v(0,13.95,z,0x426ae5));
      beam(0,13.99,z,7.95,10.93,z,.24,marble);
      beam(0,13.99,z,-7.95,10.93,z,.24,marble);
      solid.quad(v(0,13.97,-1.21,marble),v(0,13.97,1.21,marble),
        v(d*7.92,10.93,1.21,limestone),v(d*7.92,10.93,-1.21,limestone));
    }
    // A gilded sun relief in the pediment.
    const mid=v(0,12.09,1.27,0xfff6b6,1,glow);
    for(let i=0;i<=24;i++){
      const a=tau*i/24,r=i%2?.56:1;
      const b=v(Math.sin(a)*r,12.09+Math.cos(a)*r,1.27,gilt,1,glow);
      if(i)glow.tri(mid,b-1,b);
    }
  }
  function brazier(){
    box(0,-.09,0,1.3,2.35,1.31,limestone);
    box(0,1.19,0,1.48,.31,1.48,marble);
    taper(0,1.34,0,.41,.62,1.07,0x79512b,8);
    taper(0,1.95,0,1.12,.19,1.14,gilt,8);
    taper(0,2.1,0,.91,1.84,.09,0xff7127,6,.1,1,glow);
    for(const side of [-1,1]){
      taper(.32*side,2.1,.39,.56,range(.84,1.47),.04,0xffed81,5,.12,1,glow);
    }
  }
  function olive(){
    taper(0,-.72,0,.48,3.61,.26,0x5d4147,6,.09);
    for(const d of [-1,0,1]){
      const h=range(3.1,4.25)-(d*d)*.74;
      if(d)beam(0,1.44,0,d*1.49,h,.17,.23,0x714c43);
      tuft(d*1.52,h,0,range(1.71,2.22),range(1.18,1.52),pick([0x658464,0x65775c,0x7b8e5d]),7);
    }
    shadow(2.93,4.5);
  }
  function olympus(){
    interval(25,356,gate);
    for(const side of [-1,1]){
      const x=side*(edge+2.6);
      interval(12,48,s=>{
        if(!clear(s,x,1.44))return;
        site(s,x,1.37);
        brazier();
        shadow(1.36);
      });
      interval(40,18,s=>{
        if(!clear(s,x,1.78)||rand()<(side>0?.56:.17))return;
        site(s,x,1.8);
        const broken=rand()<.44,h=broken?range(3.36,6.5):range(8,11);
        pillar(0,h,broken);
        if(!broken&&rand()<.6)banner(0,h-.34,1.15);
        shadow(1.63,h,.29);
      });
      for(let s=from+3;s<to;s+=range(4.1,7.6)){
        const x=side*(edge+range(3,side>0?5.9:9.6));
        if(!clear(s,x,1.46))continue;
        site(s,x,1.11,range(-.5,.5));
        if(side<0&&x< -edge-5&&rand()<.55)olive();
        else {
          const r=range(.86,1.65);
          if(rand()<.55)box(0,-.4,0,1.71,2,1.62,limestone);
          else tuft(0,.21,0,r,r*.74,pick([0xf3d9bd,0xb6989d,0xa29b8e]),6);
          shadow(1.85);
        }
      }
    }
    for(let s=from+6;s<to;s+=range(21,50)){
      site(s,-edge-range(13,21),4.6,range(.18,1.18));
      const h=range(9,15);
      pillar(-2,h);
      pillar(2,h);
      box(0,h+.56,0,7.6,1.16,2.24,marble);
      box(0,h+1.24,0,8.1,.26,2.48,gilt);
      beam(-3.84,h+1.58,0,.7,h+3.67,0,.74,marble);
    }
  }

  if(course.forks||id==='everest'||id==='vesuvius'||id==='olympus'){
    if(course.forks)raceScenery(course,from,to,{group,batch,point,place,v,rand,range,pick,box,beam,taper,tuft,palm,solid,glow,shade});
    else if(id==='everest')himalaya();
    else if(id==='vesuvius')campania();
    else olympus();
    solid.finish(group,'solid');
    glow.finish(group,'light');
    shade.finish(group,'shade');
    return;
  }

  // Locate landmarks by distance down the run so their positions survive
  // changes in the renderer's chunk length and view range.
  function at(s,draw) { if(s>=from && s<to) draw(s); }
  if(fjord) {
    for(const s of [18,1519]) at(s,t=>{for(const side of [-1,1])norwegianFlag(t,side);});
    for(const s of [32,100,427,548,839,882,1168,1360,1493]) at(s,t=>cabin(t,-edge-6.8));
    for(const s of [354,719,1038,1416]) at(s,t=>cabin(t,edge+6.55));
  }
  if(alpine) {
    for(const s of [29,184,396,727,904,1172,1293]) at(s,t=>chalet(t,-edge-7.73,false));
    for(const s of [42,704,922,1276]) at(s,t=>chalet(t,-edge-8.41,true));
    for(const s of [18,179,723,1163,1324]) at(s,swissFlag);
    for(const s of [277,818,1227]) at(s,lift);
  }
  if(coast) for(const s of [55,1245]) at(s,t=>lighthouse(t,edge+4.65));
  if(forest) for(const s of [33,488,834,1385]) at(s,t=>barn(t,(t%2?-1:1)*(edge+8)));
  if(desert) for(const s of [45,854,1643]) at(s,t=>arch(t,(t%2?1:-1)*(edge+11)));
  if(night) {
    for(const s of [34,315,754,1209,1503,1974,2204]) at(s,t=>torii(t,(t%2?1:-1)*(edge+5.6)));
    for(let s=Math.ceil(from/16)*16;s<to;s+=16) {
      for(const d of [-1,1]) if(clear(s,d*(edge+2),.74)) lantern(s,d*(edge+2));
    }
  }

  // Layers of silhouette trees behind denser foreground clusters, with long
  // gaps on the valley side. Keep tall foreground foliage off the apex.
  for(const side of [-1,1]) {
    const lake = vista && side>0;
    if(!lake) {
      const gap = coast?9:desert?11:4.78;
      for(let s=from+1;s<to;s+=range(.59,1.43)*gap) {
        const x = side*(edge+range(13,26));
        if(!clear(s,x,2)) continue;
        place(s,x);
        if(desert) spire(range(8,24));
        else if(coast) cypress(range(4,8.5));
        else if(forest && rand()<.8) maple(range(8,17),true);
        else fir(range(8,19),true);
      }
    }
    const gap = lake ? (coast?17:29) : desert?13:coast?7:forest?3.6:4.55;
    for(let s=from+range(.1,.84)*gap;s<to;s+=range(.59,1.47)*gap) {
      if(lake && (alpine||fjord) && s<47 && s>1) continue;
      const x = side*(edge+(lake?range(2.86,4.48):range(3.31,13)));
      if(!clear(s,x,1.6)) continue;
      site(s,x,1.24,range(-.42,.42));
      if(desert) {
        if(Math.abs(x)>edge+6.7) spire(range(4,9.5));
        else yucca(range(1.1,1.7));
      } else if(coast) {
        if(lake || rand()<.56) palm(range(5,11));
        else cypress(range(4,8));
      } else if((forest && rand()<.89) || (night && rand()<.26)) {
        maple(range(6,10.8),false);
      } else fir(range(6.5,lake?10:15),false);
    }
  }

  const stones = fjord ? [0x45516a,0x6f788e,0x494c5a] : desert ? [0xf79a59,0xb95330,0x993e28] : night
    ? [0x495060,0x614d57,0x474856] : [0x928b79,0x827f74,0xa49c82,0x66655e];
  const bushes = fjord ? [0xdde8f5,0xc5d9ec,0xffeadd] : desert ? [0xac7629,0x94803c,0x869449] : forest
    ? [0xb54e27,0xd38c36,0x818038] : night ? [0x33475b,0x32645e,0x446767]
    : [0x587e3b,0x417344,0x859c46,0x639244];
  // Little islands of talus and flowers close to the player provide parallax.
  for(const side of [-1,1]) {
    const lake = vista && side>0;
    for(let s=from+rand()*3;s<to;s+=range(2.6,6.5)) {
      const x = side*(edge+range(2.28,lake?4.2:7));
      if(!clear(s,x,.41)) continue;
      const r = Math.min(Math.abs(x)-edge-1.35,range(.52,lake?1.08:1.69));
      place(s,x);
      shadow(r*1.29,0,.41);
      if(desert && rand()<.45) { yucca(range(.5,1.28)); continue; }
      const rock = rand()<(desert?.72:.41);
      const color = pick(rock?stones:bushes);
      tuft(0,r*.23,0,r,r*range(.56,1.07),color,5);
      tuft(r*side*.25,r*.09,r,r*.61,r*.57,pick(rock?stones:bushes),5);
    }
    if(fjord)continue;
    for(let s=from+rand()*2;s<to;s+=range(2,5.3)) {
      const x = side*(edge+range(2.13,3.68));
      place(s,x);
      const hue = night ? 0x6c8d78:desert?0xe8ac50:forest?0xc98c36:0x9fac46;
      const petals = pick([0xfff8c4,0xf7cc32,0xe36746]);
      for(let j=0;j<6;j++) {
        const y = range(.17,.54);
        const a = v(0,-.11,0,hue,.66);
        v(Math.cos(j)*.26,-.06,Math.sin(j)*.35,hue,.7);
        v(Math.cos(j)*.42,y,Math.sin(j)*.53,hue,1.15);
        solid.tri(a,a+1,a+2);
        if(!night && j<3 && rand()<.48) tuft(Math.cos(j)*.42,y,Math.sin(j)*.53,.077,.056,petals,3);
      }
    }
  }
  solid.finish(group,'solid');
  glow.finish(group,'light');
  shade.finish(group,'shade');
}
