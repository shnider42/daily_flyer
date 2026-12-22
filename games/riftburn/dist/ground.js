import * as T from './vendor/three.module.js';

// A small nearest-sampled alloy atlas. A two-pixel inset keeps the mipmaps
// of neighbouring tiles apart. All surfaces in a station share one draw.
const PLATE = 0, SEAMS = 1, LOUVER = 2, HAZARD = 3;
function alloyMap() {
  const n = 128, size = n * 2, pixels = new Uint8Array(size * size * 4);
  let seed = 37547;
  const grain = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
  for (let tile = 0; tile < 4; tile++) {
    for (let y = 0; y < n; y++) {
      const brush = grain() * 12;
      for (let x = 0; x < n; x++) {
        const i = ((y + (tile >> 1) * n) * size + x + (tile % 2) * n) * 4;
        let b = 201 + brush + grain() * 46, r = 1, g = 1, a = 1;
        const u = tile === SEAMS ? x % 32 : x, v = tile === SEAMS ? y % 64 : y;
        const d = Math.min(u, v, (tile === SEAMS ? 31 : 127)-u, (tile === SEAMS ? 63 : 127)-v);
        if (tile === HAZARD) {
          if (((x - y + 128) % 32) < 16) {g = .69; a = .14;} else b *= .16;
        } else if (tile === LOUVER) {
          b *= [.15,.18,.2,.25,.41,.54,.71,1][y % 8];
          if (x % 32 < 3) b = 170;
        } else {
          if (d === 0) b *= .32;
          else if (d <= 2) b *= u > 2 && v > 2 ? .64 : 1.18;
          if (tile === SEAMS) {
            b *= .89 + .11 * ((x >> 5 ^ y >> 6) & 1);
            if ((u === 4 || u === 27) && (v === 5 || v === 58)) b *= .2;
          } else if ((Math.abs(u-64) - 54)**2 + (Math.abs(v-64) - 54)**2 <= 8) b *= .32;
        }
        pixels[i] = Math.min(255, b*r); pixels[i+1] = Math.min(255, b*g);
        pixels[i+2] = Math.min(255, b*a); pixels[i+3] = 255;
      }
    }
  }
  const tex = new T.DataTexture(pixels, size, size);
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.magFilter = T.NearestFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}
function flareMap() {
  const n = 64, pixels = new Uint8Array(n*n*4).fill(255);
  for (let i=0; i<n*n; i++) {
    const x = (i%n - 31.5)/32, y = ((i>>6) - 31.5)/32;
    pixels[i*4+3] = Math.round(255 * Math.max(0,1 - Math.hypot(x,y))**2.5);
  }
  const tex = new T.DataTexture(pixels,n,n);
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
const armor = new T.MeshPhongMaterial({map:alloyMap(), vertexColors:true,
  flatShading:true, specular:0x454854, shininess:18});
const flare = flareMap();
const steel=0xa4b4c2, gunmetal=0x506178, dark=0x222d41, rust=0xb34523,
  pale=0xe9e9ec, silver=0xc0c6cf, amber=0xff9d31, red=0xff2411,
  hot=0xffefaf, pink=0xff1659, green=0x28ff99;
const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1,12,8);
const tau = 2 * Math.PI;
const axisY = new T.Vector3(0,1,0);
const clamps = new Map();
function drum(sides, taper) {
  const id = sides + ':' + taper;
  if (!clamps.has(id)) clamps.set(id,new T.CylinderGeometry(taper,1,1,sides));
  return clamps.get(id);
}

// Merge transformed indexed primitives into one opaque shell and one set of
// lamps. Polygons never change at runtime. Repeated instances share buffers.
class Batch {
  constructor() {this.xyz=[]; this.rgb=[]; this.uv=[]; this.indices=[];}
  part(shape, color, x,y,z, w,h,d, tile=PLATE, yaw=0, pitch=0, roll=0) {
    const offset = this.xyz.length / 3;
    const q = new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));
    const p = new T.Vector3(), c = new T.Color(color);
    const {position,uv} = shape.attributes;
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i);
      p.set(p.x*w,p.y*h,p.z*d).applyQuaternion(q);
      this.xyz.push(p.x+x,p.y+y,p.z+z);
      this.rgb.push(c.r,c.g,c.b);
      this.uv.push(((tile%2)*128+2+uv.getX(i)*124)/256,((tile>>1)*128+2+uv.getY(i)*124)/256);
    }
    for (const i of shape.index.array) this.indices.push(offset+i);
  }
  block(...args) { this.part(cube,...args); }
  tube(color,x,y,z,r,h,top=r,n=12,tile=PLATE) {
    this.part(drum(n,top/r),color,x,y,z,r,h,r,tile,Math.PI/n);
  }
  ring(color,y,r,h,top=r,tile=PLATE,n=12) {
    this.tube(color,0,y,0,r,h,top,n,tile);
  }
  radial(color,theta,r,y,w,h,d,tile=PLATE,pitch=0) {
    this.block(color,r*Math.sin(theta),y,r*Math.cos(theta),w,h,d,tile,theta,pitch);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    if (mat === armor) g.computeVertexNormals();
    g.computeBoundingSphere();
    return new T.Mesh(g,mat);
  }
}
function spokes(n,fn,offset=0) {
  for (let i=0;i<n;i++) fn(offset + i*tau/n,i);
}

function relay(s,l) {
  s.ring(dark,-4,11,14,10,SEAMS,8);
  s.ring(steel,3.8,10.4,2,8,PLATE,8);
  s.ring(gunmetal,11,6,14,3.8,LOUVER,8);
  s.ring(pale,8,6,1.35,5.8,HAZARD,8);
  s.ring(rust,15,5,2,5,SEAMS,8);
  spokes(4, a => {
    s.radial(steel,a,7.3,10,2.4,18.7,2.4,PLATE,-.27);
    s.radial(dark,a,9.2,4.7,2.7,3,3,LOUVER,-.27);
    l.radial(amber,a,9.9,6.8,2.6,.38,1);
    s.radial(silver,a,5.9,18.5,2.55,3.4,2.8,PLATE,.24);
    s.radial(dark,a,6.6,26.8,.92,13,.98);
    l.radial(red,a,7.12,27,.45,9,.18);
  },Math.PI/4);
  // Two opposed magnetic collars leave a broad firing window.
  for(const sign of [-1,1]) {
    s.ring(gunmetal,27+sign*7.6,7.95,2.1,7.95,SEAMS,8);
    s.ring(steel,27+sign*6.4,7.5,.56,7.5,PLATE,8);
    l.ring(red,27+sign*5.97,6.6,.44,6.6,PLATE,8);
    s.ring(dark,27+sign*5.48,5.7,.68);
    l.ring(amber,27+sign*4.8,3.1,.8);
  }
  l.part(sphere,red,0,27,0,5.8,5.2,5.8);
  l.ring(0xff6719,27,5.95,4.8);
  l.ring(hot,27,6.12,2);
  s.ring(steel,36.9,6.5,2.8,3.7,SEAMS,8);
  s.ring(dark,39.2,3.8,2,3.8,LOUVER,8);
  s.ring(silver,42.7,2.5,6.4,.8,PLATE,8);
  s.ring(rust,46.5,.68,1.6);
  l.ring(pink,47.7,.71,.7);
  spokes(3,a=>{
    s.radial(gunmetal,a,5.25,38.2,.83,6.85,1.1,PLATE,.13);
    l.radial(red,a,5.72,41.83,.88,.52,1.1);
  });
  return [0xff3f0b,27,39];
}

function gun(s,l) {
  s.ring(dark,-4.2,8.8,12.7,8.5,SEAMS,8);
  s.ring(steel,2.8,8.6,1.7,7.2,PLATE,8);
  s.ring(pale,3.83,7.25,.8,7.25,HAZARD,8);
  s.ring(dark,4.9,6.85,1.55,6.85,LOUVER);
  s.ring(gunmetal,6.6,7.2,2.1,6.1,SEAMS,8);
  l.ring(pink,7.67,5.7,.48);
  l.ring(0xd70044,9.9,4.3,4.2);
  l.ring(pink,9.95,4.48,2.9);
  l.ring(0xffddf4,9.95,4.54,.93);
  s.ring(dark,12.53,5.15,1.2,5.15,LOUVER,8);
  s.ring(steel,13.5,5.6,1.3,3.7,PLATE,8);
  for(const side of [-1,1]) {
    const x = side*5.15;
    s.block(gunmetal,x,9.75,1,3.5,5,7,SEAMS);
    s.block(rust,x,12.49,1,3.56,.9,6);
    s.block(dark,x+1.85*side,9.76,1,.39,3.5,4.5,LOUVER);
    s.block(steel,x,10,-2.45,3.3,3.55,2.15);
    s.block(dark,x,10,-5.8,2.2,2.1,5.3,LOUVER);
    s.block(steel,x,10,-7.3,2.64,2.54,1.2);
    s.block(dark,x,10,-8.3,2.06,2.06,.58);
    l.block(pink,x,10,-8.63,1.5,1.4,.18);
    l.block(0xffbde4,x,10,-8.76,.64,.68,.14);
    l.block(pink,x,12.99,1,.74,.16,4.7);
  }
  return [0xff085f,10,26];
}

function reactor(s,l) {
  s.ring(dark,-3,27,16,26,SEAMS);
  s.ring(steel,7,26.7,4,24,SEAMS);
  s.ring(pale,9.8,24,1.8,24,HAZARD);
  s.ring(gunmetal,14.2,23,7.2,19,LOUVER);
  s.ring(steel,18,20,2.5,20,SEAMS);
  s.ring(dark,19.8,17,1.6,17,LOUVER);
  l.ring(red,21,16,1.1);
  s.ring(rust,22.6,16,2.3,12,SEAMS);
  spokes(6, (a,i)=>{
    s.radial(gunmetal,a,21,14,7.1,21.3,6.7,SEAMS,-.14);
    s.radial(dark,a,24.3,12.7,4,12,1.3,LOUVER,-.14);
    s.radial(silver,a,20.25,23.5,7.2,3.2,7.75,PLATE,-.14);
    l.radial(amber,a,20.25,25,5.4,.55,5.6);
    s.radial(steel,a+Math.PI/6,19.9,12.7,2.9,12.6,3.4,PLATE,-.35);
    if(i%2===0) {
      s.radial(dark,a,19.5,37.5,4.35,27,4.45,SEAMS);
      s.radial(rust,a,21.52,36.7,2.79,24,1.68);
      l.radial(red,a,22.42,36.7,1.45,21,.3);
      s.radial(steel,a,17.25,52.4,4.4,11.6,5.5,SEAMS,-.56);
      s.radial(dark,a,15.65,58,3.3,8,3);
      l.radial(pink,a,15.65,62.3,2,.78,2);
    }
  },Math.PI/6);
  // Four stepped bands form the incandescent plasma waist.
  l.part(sphere,0xf80026,0,36,0,14,13.5,14);
  l.ring(0xff3311,36,14.2,13,14.2,PLATE,16);
  l.ring(0xff8819,36,14.5,8,14.5,PLATE,16);
  l.ring(0xffffce,36,14.6,4.6,14.6,PLATE,16);
  for (const y of [25,47]) l.ring(amber,y,10.2,1.9);
  s.ring(dark,49.3,13,2.7,15,LOUVER);
  l.ring(red,51,16.35,1);
  s.ring(steel,53,17.2,3.1,16,SEAMS);
  s.ring(gunmetal,56,14,3,11,LOUVER);
  s.ring(rust,58.8,10,2.6,7,SEAMS);
  l.ring(red,60.6,6.7,1.55);
  s.ring(steel,62,5.2,1.5,4);
  l.ring(amber,64,2.35,2.5,1.5,PLATE,8);
  return [0xff280b,36,95];
}

function depot(s,l,icon) {
  s.ring(dark,-4.3,20,13,20,SEAMS);
  s.ring(silver,2.5,20.5,1.25,19.5,PLATE);
  l.ring(green,3.3,17.8,.42);
  s.ring(gunmetal,3.62,16,.58,16,SEAMS);
  s.ring(dark,4,10,.32,10,PLATE);
  for(const a of [0,Math.PI/2]) l.block(green,0,4.2,0,3.3,.1,13,PLATE,a);
  spokes(6,a=>{
    s.radial(dark,a,18.9,3.9,3.1,4.8,3);
    s.radial(pale,a,18.9,5.6,3.5,2.6,3.4,HAZARD);
    l.radial(green,a,18.9,7.7,2.95,1.66,2.89);
    l.radial(green,a,14.2,3.99,1,.25,2.4);
  });
  // One bobbing, thick medical pickup, readable from behind and both flanks.
  icon.block(0x00ad76,0,0,0,4.35,12,4.5);
  icon.block(0x00ad76,0,0,0,12,4.38,4.49);
  for (const side of [-1,1]) {
    icon.block(green,0,0,2.28*side,4,11.59,.16);
    icon.block(green,0,0,2.28*side,11.59,4,.15);
    icon.block(0xc4ffe0,0,0,2.39*side,2.35,9.72,.13);
    icon.block(0xc4ffe0,0,0,2.39*side,9.72,2.35,.12);
  }
  return [0x00ff89,15,41];
}

function factory(s,l) {
  s.block(dark,0,-4.4,0,45,13,50,SEAMS);
  s.block(gunmetal,1,9,4,40,16,29,SEAMS);
  s.block(steel,1,17.6,4,41,1.75,30);
  s.block(dark,1,12.4,4,40.5,3.1,29.6,LOUVER);
  s.block(steel,-6,20.4,5,18,4.8,22,SEAMS);
  s.block(dark,-6,23,5,15,.8,19,LOUVER);
  s.block(gunmetal,1,6.5,20,32,11,8,SEAMS);
  for(let i=0;i<5;i++) {
    const x = i*7.65 - 14;
    l.block(amber,x,12.8,18.9,6.5,1.05,.48);
    s.block(steel,x,7.4,19,1.2,13,2.1);
    s.block(dark,x,6,-16,4.5,10,12.5,LOUVER);
    s.block(gunmetal,x,11,-16,4.65,2,12.6);
  }
  for (const x of [-19.45,21.45]) l.block(amber,x,12.8,4,.6,1,23);
  for(const z of [-4,8]) {
    s.tube(steel,11,23,z,4.27,11,3.5,8,SEAMS);
    s.tube(rust,11,27,z,3.91,2,3.91,8);
    s.tube(dark,11,29,z,3.3,1.8,3.3,8,LOUVER);
    l.tube(amber,11,29.92,z,2.8,.32,2.8,8);
  }
}

const designs = {relay,gun,reactor,depot,factory};
const library = new Map(), motion = new WeakMap();
function make(kind) {
  const body = new Batch(), lights = new Batch(), icon = new Batch();
  const halo = designs[kind](body,lights,icon);
  const base = new T.Group();
  base.name=kind;
  const unlit = new T.MeshBasicMaterial({vertexColors:true});
  base.add(body.mesh(armor),lights.mesh(unlit));
  if (halo) {
    const [color,y,size] = halo;
    const glow = new T.Sprite(new T.SpriteMaterial({
      map:flare,color,blending:T.AdditiveBlending,transparent:true,depthWrite:false
    }));
    glow.position.y=y; glow.scale.set(size,size,1); base.add(glow);
    if (icon.xyz.length) {
      const pickup = icon.mesh(unlit);
      pickup.position.y = y;
      base.add(pickup);
    }
  }
  return base;
}

export function installation(kind) {
  if (!library.has(kind)) library.set(kind,make(kind));
  const model = library.get(kind).clone();
  const [,light,glow,pickup] = model.children;
  if (glow) motion.set(model,{glow,pickup,light,size:glow.scale.x});
  return model;
}

export function pulse(model,t) {
  const state = motion.get(model);
  if (!state) return;
  const {glow,pickup,light,size} = state;
  const wave = Math.sin(t * (pickup ? 3 : 5.4));
  const s = size*(1 + wave*.14);
  glow.scale.set(s,s,1);
  light.material.color.setScalar(.93 + .19*wave);
  if (pickup) {
    pickup.rotation.y = t*1.5;
    glow.position.y = pickup.position.y = 15 + Math.sin(t*2.8)*1.4;
  }
}
