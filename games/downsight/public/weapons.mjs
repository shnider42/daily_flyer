import * as THREE from './vendor/three.module.js';

// DownSight's firearm-local coordinates: +Y up, -Z down the barrel.
// The receiver is the origin. Mechanical animation never moves the root group.
const PI = Math.PI;
const SHARED_GEOMETRIES = new Map();
const SHARED_MATERIALS = new Map();
const _v = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);

function hash(n) { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
function surfaceTexture(kind) {
  const size = 128, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = hash(x + y * size), i = (y * size + x) * 4;
    let r, g, b;
    if (kind === 'wood' || kind === 'lightwood' || kind === 'laminate') {
      const grain = Math.sin(x * .39 + Math.sin(y * .052) * 2.8 + Math.sin(x * .11 + y * .013) * 1.1);
      const pores = hash(x * 17 + Math.floor(y / 5)) > .91 ? -22 : 0;
      const streak = grain * 16 + Math.sin(x * 1.9 + Math.sin(y * .04)) * 5 + (n - .5) * 9 + pores;
      const light = kind === 'lightwood' ? 1.26 : 1;
      r = (118 + streak) * light; g = (66 + streak * .64) * light; b = (34 + streak * .4) * light;
      if (kind === 'laminate') { const stripe = Math.sin(x * .21 + y * .024) * 19; r = 125 + streak * .45 + stripe; g = r * 1.015; b = r * 1.025; }
    } else if (kind === 'steel') {
      const scratch = hash(y * 5) > .965 ? 25 * hash(x * .4) : 0;
      const base = 146 + n * 22 + scratch;
      r = base * .95; g = base; b = base * 1.02;
    } else if (kind === 'rubber') {
      const base = 152 + n * 37 + (((x % 4) === 0 && (y % 4) === 0) ? -40 : 0);
      r = g = b = base;
    } else {
      const base = 177 + (n - .5) * 28;
      r = g = b = base;
    }
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  t.anisotropy = 4;
  return t;
}
const TEXTURES = new Map();
function texture(kind) { if (!TEXTURES.has(kind)) TEXTURES.set(kind, surfaceTexture(kind)); return TEXTURES.get(kind); }
function material(name) {
  if (SHARED_MATERIALS.has(name)) return SHARED_MATERIALS.get(name);
  const specs = {
    steel: { color: 0x82908e, metalness: .82, roughness: .35, map: texture('steel') },
    blue: { color: 0x31434b, metalness: .76, roughness: .34, map: texture('steel') },
    black: { color: 0x353a3d, metalness: .72, roughness: .42, map: texture('steel') },
    edge: { color: 0xa3aaa5, metalness: .83, roughness: .28 },
    dark: { color: 0x101717, metalness: .3, roughness: .7 },
    wood: { color: 0xd9b49a, metalness: .02, roughness: .49, map: texture('wood') },
    lightwood: { color: 0xd8c7af, metalness: .02, roughness: .61, map: texture('lightwood') },
    walnut: { color: 0x987355, metalness: .02, roughness: .52, map: texture('wood') },
    laminate: { color: 0xb4bbb8, metalness: .02, roughness: .48, map: texture('laminate') },
    polymer: { color: 0x303736, metalness: .03, roughness: .72, map: texture('rubber') },
    olive: { color: 0x65704c, metalness: .02, roughness: .8, map: texture('rubber') },
    tan: { color: 0x998b6a, metalness: .03, roughness: .8, map: texture('rubber') },
    rubber: { color: 0x202625, metalness: 0, roughness: .94, map: texture('rubber') },
    brass: { color: 0xc6a454, metalness: .76, roughness: .36, map: texture('steel') },
    copper: { color: 0xb27c50, metalness: .67, roughness: .37 },
    glove: { color: 0x585d4d, metalness: 0, roughness: .9, map: texture('rubber') },
    glovePanel: { color: 0x3d443b, metalness: 0, roughness: .96 },
    sleeve: { color: 0x434e48, metalness: 0, roughness: 1, map: texture('rubber') },
    white: { color: 0xc2c1a8, metalness: .05, roughness: .5 },
    red: { color: 0xd75138, metalness: .25, roughness: .4 },
    lens: { color: 0x244c55, metalness: .25, roughness: .08, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false },
  };
  const m = new THREE.MeshStandardMaterial(specs[name] || specs.steel);
  m.name = `DownSight/${name}`; SHARED_MATERIALS.set(name, m); return m;
}
function cached(key, create) { if (!SHARED_GEOMETRIES.has(key)) SHARED_GEOMETRIES.set(key, create()); return SHARED_GEOMETRIES.get(key); }
const geoBox = () => cached('box', () => new THREE.BoxGeometry(1, 1, 1));
const geoSphere = () => cached('sphere', () => new THREE.SphereGeometry(1, 12, 8));
function geoCylinder(top, bottom, length, segments = 20) {
  return cached(`c:${top}:${bottom}:${length}:${segments}`, () => new THREE.CylinderGeometry(top, bottom, length, segments));
}
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}

export function createWeaponModel(weapon) {
  const id = weapon.id;
  const group = new THREE.Group(); group.name = `DownSight/${weapon.name || id}`;
  group.userData.modelId = id; group.userData.energyMode = weapon.energyMode || 'kinetic';
  const parts = {}, ownedGeometries = new Set(), ownedMaterials = new Set(), ownedTextures = new Set();
  const dynamic = new Set(), armRigs = [];
  const armWrist = new THREE.Vector3(), armDirection = new THREE.Vector3();
  let sightHeight = .107, sightOffsetX = 0, scoped = false, pistol = false, barrelLength = .8, muzzleHeight = null;
  const energyMaterials = [];
  const wear = new THREE.MeshStandardMaterial({ color: 0xb6aea0, metalness: .64, roughness: .63, transparent: true, opacity: .28, polygonOffset: true, polygonOffsetFactor: -1 });
  ownedMaterials.add(wear);
  function own(g) { ownedGeometries.add(g); return g; }
  function energized(color, resting = .55) {
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: resting, metalness: .35, roughness: .28, toneMapped: false });
    mat.name = `DownSight/${id}/energized`; ownedMaterials.add(mat); energyMaterials.push({ mat, resting }); return mat;
  }
  function mesh(parent, geometry, mat, x = 0, y = 0, z = 0, rotation) {
    const m = new THREE.Mesh(geometry, typeof mat === 'string' ? material(mat) : mat);
    m.position.set(x, y, z); if (rotation) m.rotation.set(...rotation);
    m.castShadow = false; m.receiveShadow = true; parent.add(m); return m;
  }
  function box(parent, w, h, d, mat, x = 0, y = 0, z = 0, rotation) {
    const m = mesh(parent, geoBox(), mat, x, y, z, rotation); m.scale.set(w, h, d); return m;
  }
  function bevel(parent, w, h, d, mat, x = 0, y = 0, z = 0, radius = .004) {
    const g = own(new THREE.ExtrudeGeometry(roundedRect(w, h, Math.min(radius, w / 5, h / 5)), { depth: d, bevelEnabled: true, bevelSize: radius * .45, bevelThickness: radius * .45, bevelSegments: 1, curveSegments: 3 }));
    g.translate(0, 0, -d / 2); return mesh(parent, g, mat, x, y, z);
  }
  function profile(parent, points, width, mat, x = 0, y = 0, z = 0, bevelAmount = .004) {
    const shape = new THREE.Shape(); points.forEach((p, i) => i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1])); shape.closePath();
    const g = own(new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: bevelAmount, bevelThickness: bevelAmount, bevelSegments: 2, curveSegments: 3 }));
    g.translate(0, 0, -width / 2); g.rotateY(-PI / 2); return mesh(parent, g, mat, x, y, z);
  }
  function cylinder(parent, radius, length, mat, x = 0, y = 0, z = 0, axis = 'z', r2 = radius, segments = 20) {
    const m = mesh(parent, geoCylinder(radius, r2, length, segments), mat, x, y, z);
    if (axis === 'z') m.rotation.x = -PI / 2;
    if (axis === 'x') m.rotation.z = PI / 2;
    return m;
  }
  function sphere(parent, radius, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const m = mesh(parent, geoSphere(), mat, x, y, z); m.scale.set(radius * sx, radius * sy, radius * sz); return m;
  }
  function segment(parent, a, b, radius, mat, r2 = radius) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), diff = vb.clone().sub(va);
    const m = mesh(parent, geoCylinder(r2, radius, diff.length(), 12), mat);
    m.position.copy(va.add(vb).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(_y, diff.normalize()); return m;
  }
  function loop(parent, points, radius, mat, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', .15);
    return mesh(parent, own(new THREE.TubeGeometry(curve, Math.max(12, points.length * 3), radius, 6, closed)), mat);
  }
  function movable(name, parent = group, x = 0, y = 0, z = 0) {
    const part = new THREE.Group(); part.name = name; part.position.set(x, y, z); part.userData.dynamic = true;
    parent.add(part); parts[name] = part; dynamic.add(part); return part;
  }
  function screw(parent, x, y, z, size = .006, axis = 'x', mat = 'steel') {
    cylinder(parent, size, .0025, mat, x, y, z, axis, size, 12);
    if (axis === 'x') box(parent, .001, size * .24, size * 1.35, 'dark', x + .0016, y, z, [Math.PI / 5, 0, 0]);
    else box(parent, size * 1.4, .001, size * .22, 'dark', x, y + .002, z);
  }
  function ring(parent, radius, thick, z, y = .055, mat = 'steel') { return cylinder(parent, radius, thick, mat, 0, y, z); }
  function barrel(parent, rear, front, radius = .014, mat = 'blue', y = .055, tipRadius = radius * .82) {
    const len = rear - front;
    cylinder(parent, tipRadius, len, mat, 0, y, (rear + front) / 2, 'z', radius, 24);
    cylinder(parent, tipRadius * .68, .012, 'dark', 0, y, front - .003, 'z', tipRadius * .68);
    const g = cached(`ring:${tipRadius}`, () => new THREE.RingGeometry(tipRadius * .65, tipRadius, 24));
    mesh(parent, g, 'edge', 0, y, front - .01, [0, PI, 0]);
    barrelLength = -front;
    return front;
  }
  function sights(frontZ, rearZ = .07, type = 'notch', y = .055, offsetX = 0) {
    const sightRoot = new THREE.Group(); sightRoot.position.x = offsetX; group.add(sightRoot); sightOffsetX = offsetX;
    bevel(sightRoot, .034, .013, .03, 'black', 0, y + .025, rearZ, .002);
    if (type === 'aperture') {
      const g = cached('sight:aperture', () => new THREE.TorusGeometry(.009, .003, 7, 18));
      mesh(sightRoot, g, 'black', 0, y + .042, rearZ);
    } else {
      box(sightRoot, .007, .013, .02, 'black', -.012, y + .038, rearZ);
      box(sightRoot, .007, .013, .02, 'black', .012, y + .038, rearZ);
      sphere(sightRoot, .002, 'white', -.011, y + .041, rearZ + .012);
      sphere(sightRoot, .002, 'white', .011, y + .041, rearZ + .012);
    }
    bevel(sightRoot, .023, .021, .034, 'black', 0, y + .021, frontZ, .002);
    box(sightRoot, .005, .023, .01, 'black', 0, y + .04, frontZ);
    sphere(sightRoot, .0027, 'white', 0, y + .046, frontZ + .006);
    sightHeight = y + .046;
  }
  function scope(z = -.11, y = .151, len = .36, objective = .031) {
    scoped = true; sightHeight = y;
    const optic = new THREE.Group(); group.add(optic); optic.name = 'optic';
    cylinder(optic, .018, len * .65, 'black', 0, y, z, 'z', .018, 24);
    cylinder(optic, objective, len * .22, 'black', 0, y, z - len * .36, 'z', .019, 24);
    cylinder(optic, .024, len * .19, 'black', 0, y, z + len * .37, 'z', .023, 24);
    ring(optic, objective * 1.04, .009, z - len * .47, y, 'polymer');
    ring(optic, .0248, .014, z + len * .455, y, 'polymer');
    ring(optic, .0205, .024, z + .04, y, 'rubber');
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6; box(optic, .003, .004, .021, 'black', Math.sin(a) * .0206, y + Math.cos(a) * .0206, z + .04, [0, 0, -a]);
    }
    for (const mountZ of [z - .075, z + .073]) {
      ring(optic, .023, .015, mountZ, y, 'steel');
      box(optic, .038, .042, .022, 'black', 0, y - .03, mountZ);
      screw(optic, .025, y, mountZ, .0037);
    }
    cylinder(optic, .015, .023, 'black', 0, y + .025, z - .012, 'y');
    cylinder(optic, .014, .022, 'black', .025, y, z - .012, 'x');
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5; box(optic, .003, .017, .003, 'steel', Math.sin(a) * .0153, y + .024, z - .012 + Math.cos(a) * .0153);
    }
    const lensGeo = cached(`lens:${objective}`, () => new THREE.CircleGeometry(objective * .86, 24));
    mesh(optic, lensGeo, 'lens', 0, y, z - len * .48, [0, PI, 0]);
    const rearLens = mesh(optic, cached('lens:rear', () => new THREE.CircleGeometry(.0205, 24)), 'lens', 0, y, z + len * .46);
    rearLens.userData.keep = true; parts.rearLens = rearLens;
    return optic;
  }
  function triggerGuard(parent = group, z = .07, width = .032, depth = .07, mat = 'blue') {
    loop(parent, [[0, -.025, z - depth / 2], [0, -.075, z - depth / 2], [0, -.092, z + depth / 3], [0, -.065, z + depth / 2], [0, -.025, z + depth / 2]], .005, mat);
    profile(parent, [[z - .012, -.028], [z - .008, -.054], [z + .004, -.063], [z + .008, -.059], [z + .001, -.049], [z + .001, -.027]], .008, 'steel', 0, 0, 0, .001);
  }
  function buttPad(z = .59, y = -.073, width = .065, height = .17) {
    bevel(group, width, height, .022, 'rubber', 0, y, z, .008);
    for (let i = 0; i < 8; i++) box(group, width * .92, .003, .002, 'glovePanel', 0, y - height * .36 + i * height * .1, z + .0125);
  }
  function classicStock({ mat = 'wood', long = false, rear = .59, fore = -.36, cheek = false, width = .056 } = {}) {
    profile(group, [[rear, -.15], [rear + .009, .004], [.43, .013], [.26, -.015], [.19, -.025], [.12, -.016], [.07, -.012], [fore, .008], [fore - .012, -.033], [fore + .045, -.054], [.035, -.055], [.12, -.045], [.175, -.084], [.205, -.128], [.245, -.134], [.288, -.071], [.39, -.079]], width, mat);
    buttPad(rear + .006, -.073, width + .01, .163);
    if (long) profile(group, [[fore, .044], [-.12, .052], [-.08, .032], [fore, .021]], width * .88, mat, 0, 0, 0, .003);
    if (cheek) profile(group, [[.49, .027], [.35, .026], [.29, -.01], [.48, -.014]], width * 1.08, mat, 0, 0, 0, .004);
    // Sling studs and small recessed stock screws make the close inspection view legible.
    cylinder(group, .0055, width + .013, 'blue', 0, -.057, fore + .08, 'x');
    cylinder(group, .0055, width + .013, 'blue', 0, -.104, rear - .065, 'x');
    screw(group, width / 2 + .006, -.019, .12, .005);
  }
  function receiver(len = .23, width = .07, height = .07, mat = 'blue') {
    return bevel(group, width, height, len, mat, 0, .024, -.005, .006);
  }
  function ejectionPort(parent, x = .037, y = .035, z = -.02, width = .095) {
    box(parent, .002, .024, width, 'dark', x, y, z);
    box(parent, .003, .005, width * .94, 'edge', x + .001, y - .013, z);
    box(parent, .003, .004, width * .92, 'steel', x + .001, y + .013, z);
  }
  function boltAction({ z = .035, top = .05, len = .19, straight = false } = {}) {
    const bolt = movable('bolt', group, 0, top, z);
    cylinder(bolt, .015, len, 'steel', 0, 0, -len * .22);
    if (straight) segment(bolt, [.012, 0, .017], [.079, -.008, .017], .0065, 'steel');
    else { segment(bolt, [.012, 0, .017], [.043, -.014, .025], .006, 'steel'); segment(bolt, [.043, -.014, .025], [.051, -.045, .037], .006, 'steel'); }
    sphere(bolt, .014, 'black', straight ? .084 : .052, straight ? -.01 : -.048, straight ? .017 : .039);
    ring(group, .023, .008, z - len * .5, top, 'blue');
    return bolt;
  }
  function boxMagazine({ z = -.035, y = -.08, w = .048, h = .105, d = .085, mat = 'black', curve = false } = {}) {
    const mag = movable('magazine', group, 0, y, z);
    if (curve) profile(mag, [[-d / 2, h / 2], [d / 2, h / 2], [d / 2 + .016, -h / 2], [-d / 2 + .008, -h / 2]], w, mat, 0, 0, 0, .003);
    else bevel(mag, w, h, d, mat, 0, 0, 0, .003);
    box(mag, w + .007, .009, d + .009, 'polymer', 0, -h / 2, .003);
    for (let i = 0; i < 3; i++) box(mag, .002, h * .65, .004, 'dark', w / 2 + .002, -.003, -d * .28 + i * d * .28);
    return mag;
  }
  function rail(z = -.05, len = .3, y = .079, w = .032) {
    box(group, w, .008, len, 'black', 0, y, z);
    const count = Math.floor(len / .018);
    for (let i = 0; i < count; i++) box(group, w * 1.17, .008, .0075, 'steel', 0, y + .005, z - len / 2 + i * .018);
  }
  function bipod(z = -.58, drop = .21) {
    box(group, .06, .032, .04, 'black', 0, -.015, z);
    for (const sign of [-1, 1]) {
      segment(group, [sign * .022, -.02, z], [sign * .092, -drop, z + .06], .009, 'black');
      segment(group, [sign * .062, -drop * .58, z + .035], [sign * .102, -drop - .045, z + .076], .006, 'steel');
      bevel(group, .04, .013, .047, 'rubber', sign * .104, -drop - .045, z + .078, .003);
      screw(group, sign * .038, -.02, z, .007);
    }
  }
  function muzzleBrake(z, y, radius, length, ports = 3) {
    cylinder(group, radius, length, 'black', 0, y, z - length / 2, 'z', radius, 6);
    for (let i = 0; i < ports; i++) for (const s of [-1, 1]) {
      box(group, .002, radius * .8, length / (ports * 2.3), 'dark', s * radius * .88, y, z - .012 - i * length / ports);
      box(group, .002, .003, length / (ports * 2.1), 'steel', s * radius * .9, y + radius * .43, z - .012 - i * length / ports);
    }
    cylinder(group, radius * .42, .004, 'dark', 0, y, z - length - .003);
  }
  function checkering(parent, x, y, z, h = .075, d = .05) {
    const panel = bevel(parent, .004, h, d, 'rubber', x, y, z, .003);
    for (let i = 0; i < 6; i++) box(parent, .002, .002, d * .8, 'glovePanel', x + .003, y - h * .34 + i * h * .14, z, [PI / 12, 0, 0]);
    return panel;
  }
  function engraving(text, x, y, z, width = .115, height = .013) {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 64;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, 512, 64); ctx.fillStyle = '#c0c8c5'; ctx.font = '500 33px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 32, 490);
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; ownedTextures.add(t);
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .43, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); ownedMaterials.add(mat);
    mesh(group, own(new THREE.PlaneGeometry(width, height)), mat, x, y, z, [0, PI / 2, 0]);
  }
  function hands(frontZ = -.26, pistolGrip = false) {
    const handGroup = new THREE.Group(); handGroup.name = 'hands'; group.add(handGroup); parts.hands = handGroup;
    const gripY = pistolGrip ? -.082 : -.092, gripZ = pistolGrip ? .025 : .16;
    const right = movable('rightHand', handGroup, .027, gripY, gripZ);
    sphere(right, .036, 'glove', 0, 0, 0, .72, 1.15, 1.05);
    sphere(right, .026, 'glovePanel', .022, .009, .005, .25, .92, 1.1);
    for (let i = 0; i < 3; i++) {
      const yy = -.01 - i * .013;
      segment(right, [-.006, yy, -.025], [-.049, yy, -.027], .008, 'glove');
      sphere(right, .0083, 'glovePanel', .001, yy, -.023);
    }
    segment(right, [.015, .028, .013], [-.011, .04, -.023], .010, 'glove');
    const finger = movable('triggerFinger', right, .014, .039, -.005);
    segment(finger, [0, 0, 0], [-.005, .004, -.052], .008, 'glove');
    const left = movable('leftHand', handGroup, pistolGrip ? -.024 : -.015, pistolGrip ? gripY - .008 : -.059, pistolGrip ? gripZ + .015 : frontZ);
    sphere(left, .033, 'glove', 0, 0, 0, pistolGrip ? .7 : 1.05, pistolGrip ? 1.05 : .75, pistolGrip ? 1 : 1.4);
    for (let i = 0; i < 4; i++) {
      const zz = -.025 + i * .015;
      loop(left, [[-.029, .008, zz], [-.020, .035, zz], [.021, .037, zz]], .008, 'glove');
    }
    sphere(left, .025, 'glovePanel', -.025, -.005, .04, .8, .6, 1);
    for (const [name, hand, anchor] of [['rightForearm', right, [.13, -.22, .48]], ['leftForearm', left, [-.20, -.20, .28]]]) {
      const arm = movable(name, handGroup), elbow = new THREE.Vector3(...anchor), wristOffset = new THREE.Vector3(0, -.026, .033);
      mesh(arm, geoCylinder(.033, .047, 1, 10), 'sleeve');
      const wrist = hand.position.clone().add(wristOffset), delta = wrist.clone().sub(elbow);
      arm.position.copy(elbow).add(wrist).multiplyScalar(.5); arm.quaternion.setFromUnitVectors(_y, delta.clone().normalize()); arm.scale.y = delta.length();
      armRigs.push({ arm, hand, elbow, wristOffset });
    }
  }


  // Every family is built separately: receiver profile, feed system, furniture,
  // sights and operating mechanism are visible differences, not color swaps.
  if (id === 'red-ryder') {
    classicStock({ mat: 'wood', rear: .55, fore: -.32, width: .039 });
    receiver(.19, .046, .061, 'black');
    barrel(group, -.07, -.71, .010, 'blue', .045, .009);
    cylinder(group, .013, .44, 'black', 0, .017, -.37);
    ring(group, .019, .025, -.43, .034, 'blue');
    profile(group, [[-.12, -.012], [-.38, -.009], [-.4, .024], [-.14, .034]], .047, 'wood');
    const lever = movable('lever', group, 0, -.018, .1);
    loop(lever, [[0, 0, -.06], [0, -.064, -.057], [0, -.094, .032], [0, -.06, .1], [0, -.014, .059], [0, 0, 0]], .006, 'steel', true);
    triggerGuard(); sights(-.66, .045, 'notch', .045);
    screw(group, .026, .024, .04, .0065); screw(group, .026, .024, -.065, .005);
    engraving('RED RYDER', .026, .024, -.017, .10); hands(-.28);
  } else if (id === 'glock17' || id === 'glock22' || id === 'm1911') {
    pistol = true; const classic = id === 'm1911', frameMat = classic ? 'blue' : id === 'glock22' ? 'olive' : 'polymer';
    const slide = movable('bolt', group, 0, .027, -.05);
    bevel(slide, classic ? .029 : .034, .032, classic ? .204 : .19, classic ? 'steel' : 'black', 0, .009, -.008, .0035);
    bevel(slide, .019, .010, .095, classic ? 'blue' : 'dark', 0, .026, -.02, .002);
    ejectionPort(slide, .018, .01, -.038, .044);
    for (let i = 0; i < 7; i++) for (const side of [-1, 1]) box(slide, .0018, .022, .002, 'edge', side * .018, .007, .031 + i * .0045);
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) box(slide, .0018, .021, .002, classic ? 'steel' : 'blue', side * .018, .007, -.081 + i * .005);
    profile(group, [[-.14, .018], [.068, .018], [.074, -.015], [.042, -.12], [-.012, -.12], [.005, -.047], [-.047, -.023], [-.14, -.008]], .032, frameMat, 0, 0, 0, .003);
    profile(group, [[.044, -.025], [.067, -.03], [.037, -.118], [-.008, -.115], [.007, -.04]], .041, classic ? 'walnut' : 'polymer', 0, 0, 0, .003);
    checkering(group, .023, -.075, .028, .065, .033);
    checkering(group, -.023, -.075, .028, .065, .033);
    triggerGuard(group, -.032, .033, .055, frameMat);
    box(group, .037, .008, .049, 'black', 0, -.125, .017);
    const mag = movable('magazine', group, 0, -.09, .016);
    bevel(mag, .027, .06, .034, 'black', 0, 0, 0, .002);
    box(mag, .039, .008, .048, 'polymer', 0, -.035, .004);
    barrel(group, .02, -.164, classic ? .0066 : .0062, 'steel', .037, .006);
    sights(-.137, .039, 'notch', .036);
    if (classic) {
      const hammer = movable('hammer', group, 0, .02, .073);
      profile(hammer, [[0, 0], [.018, .032], [.031, .039], [.029, .016], [.011, -.004]], .008, 'blue', 0, 0, 0, .002);
      profile(group, [[.054, -.011], [.092, -.012], [.084, -.026], [.055, -.033]], .026, 'blue', 0, 0, 0, .002);
      screw(group, .024, -.042, .044, .004, 'x', 'brass'); screw(group, .024, -.1, .021, .004, 'x', 'brass');
      box(group, .003, .009, .04, 'steel', .022, -.002, .014);
    } else {
      box(group, .039, .008, .036, frameMat, 0, -.024, -.10);
      for (let i = 0; i < 3; i++) box(group, .04, .003, .003, 'black', 0, -.029, -.08 - i * .009);
      cylinder(group, .004, .035, 'steel', 0, -.019, .018, 'x');
    }
    engraving(classic ? 'M1911A1  .45' : `${id === 'glock17' ? '17  9×19' : '22  .40'}`, .0195, .04, -.051, .09, .009);
    hands(0, true);
  } else if (id === 'barrett') {
    profile(group, [[.56, -.15], [.56, .031], [.27, .035], [.19, -.015], [.08, -.03], [.04, -.09], [.18, -.10], [.22, -.061], [.43, -.053], [.43, -.148]], .075, 'black', 0, 0, 0, .005);
    // Open stock cutout: the frame is genuinely open instead of a painted recess.
    box(group, .04, .018, .24, 'steel', 0, -.115, .34);
    buttPad(.568, -.064, .09, .20);
    bevel(group, .085, .1, .39, 'black', 0, .019, -.07, .005);
    ejectionPort(group, .045, .033, -.036, .14);
    for (let i = 0; i < 8; i++) { box(group, .003, .024, .022, 'dark', .045, .02, -.28 - i * .026); box(group, .003, .024, .022, 'dark', -.045, .02, -.28 - i * .026); }
    profile(group, [[.08, -.035], [.14, -.046], [.112, -.181], [.061, -.169]], .043, 'polymer');
    triggerGuard(group, .024, .04, .08);
    boxMagazine({ z: -.087, y: -.135, w: .065, h: .15, d: .13 });
    barrel(group, -.16, -.96, .026, 'steel', .06, .020);
    cylinder(group, .038, .26, 'black', 0, .06, -.33, 'z', .042);
    muzzleBrake(-.97, .06, .048, .13, 3); barrelLength = 1.1;
    rail(-.1, .43, .079, .043); scope(-.11, .173, .44, .039);
    const bolt = movable('bolt', group, .041, .03, .019); cylinder(bolt, .007, .045, 'steel', .017, 0, 0, 'x'); sphere(bolt, .012, 'polymer', .042, 0, 0);
    bipod(-.63, .23); engraving('M82A1  .50', .046, .047, -.04, .15); hands(-.38);
  } else if (id === 'boys') {
    classicStock({ mat: 'walnut', rear: .61, fore: -.23, cheek: true, width: .07 });
    buttPad(.635, -.076, .103, .22);
    receiver(.35, .09, .085, 'black');
    barrel(group, -.14, -1.08, .028, 'blue', .062, .023);
    cylinder(group, .035, .41, 'black', 0, .062, -.35);
    muzzleBrake(-1.09, .062, .064, .095, 2); barrelLength = 1.185;
    // Tall, top-mounted box magazine is the signature Boys silhouette.
    const mag = movable('magazine', group, 0, .165, -.10);
    bevel(mag, .071, .15, .137, 'black', 0, 0, 0, .006);
    for (let i = 0; i < 3; i++) box(mag, .003, .115, .004, 'blue', .037, 0, -.035 + i * .035);
    box(mag, .078, .012, .146, 'steel', 0, .075, 0);
    boltAction({ z: .085, top: .058, len: .22, straight: true });
    triggerGuard(group, .11, .035, .1); bipod(-.63, .25);
    sights(-.88, .115, 'aperture', .062, -.065);
    engraving('BOYS  .55', .048, .027, -.045, .13); hands(-.29);
  } else if (id === 'm249') {
    profile(group, [[.51, -.139], [.51, .025], [.27, .026], [.18, -.025], [.11, -.033], [.09, -.069], [.25, -.073], [.32, -.105]], .072, 'polymer');
    buttPad(.522, -.059, .079, .18);
    receiver(.31, .09, .10, 'black');
    const cover = movable('cover', group, 0, .074, -.105);
    bevel(cover, .092, .031, .28, 'steel', 0, 0, .01, .004);
    for (let i = 0; i < 9; i++) box(cover, .045, .006, .006, 'black', 0, .019, -.092 + i * .023);
    barrel(group, -.13, -.79, .018, 'steel', .052, .013);
    cylinder(group, .037, .27, 'black', 0, .049, -.40, 'z', .037, 16);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) box(group, .002, .021, .017, 'dark', s * .036, .049, -.29 - i * .028);
    cylinder(group, .013, .36, 'black', 0, .007, -.49);
    ring(group, .024, .034, -.75, .052, 'black');
    profile(group, [[.12, -.03], [.18, -.046], [.15, -.17], [.096, -.158]], .044, 'polymer');
    triggerGuard(group, .052, .036, .085);
    const mag = movable('magazine', group, -.027, -.12, -.035);
    bevel(mag, .16, .155, .15, 'olive', -.017, 0, 0, .009);
    bevel(mag, .168, .012, .158, 'black', -.017, .077, 0, .003);
    box(mag, .004, .08, .07, 'tan', -.099, -.01, 0);
    // Belt links and individual brass cartridges curve into the feed tray.
    const belt = movable('belt', group, -.05, .04, -.06);
    for (let i = 0; i < 12; i++) {
      const x = -.014 - i * .014, y = -.002 - Math.pow(i / 11, 2) * .10, z = Math.sin(i * .25) * .012;
      cylinder(belt, .0044, .046, 'brass', x, y, z - .02, 'z');
      cylinder(belt, .001, .017, 'copper', x, y, z - .051, 'z', .0037, 10);
      box(belt, .012, .003, .016, 'black', x, y + .005, z - .012);
    }
    loop(group, [[.028, .075, -.23], [.05, .18, -.25], [.05, .20, -.40], [.027, .075, -.43]], .010, 'black');
    cylinder(group, .016, .13, 'polymer', .05, .195, -.326, 'z');
    bipod(-.62, .18); sights(-.7, .075, 'aperture', .083);
    const bolt = movable('bolt', group, .052, .029, -.004); cylinder(bolt, .006, .04, 'steel', .018, 0, 0, 'x');
    engraving('M249', .048, .035, -.01, .10); hands(-.34);
  } else if (id === 'brown-bess') {
    classicStock({ mat: 'lightwood', rear: .59, fore: -.91, width: .052 });
    barrel(group, .1, -1.035, .024, 'steel', .054, .017);
    profile(group, [[.11, -.012], [.115, .056], [-.16, .066], [-.18, -.007]], .057, 'lightwood', 0, 0, 0, .006);
    for (const z of [-.26, -.51, -.80]) {
      cylinder(group, .030, .023, 'brass', 0, .032, z, 'z', .03, 20);
      cylinder(group, .0065, .05, 'brass', 0, -.012, z, 'z');
    }
    const ramrod = movable('ramrod', group, 0, -.015, -.485);
    cylinder(ramrod, .0039, .89, 'steel', 0, 0, 0, 'z');
    cylinder(ramrod, .006, .035, 'steel', 0, 0, -.44, 'z');
    // Separate flintlock hammer, pan and frizzen provide a recognizable historic lock.
    profile(group, [[.10, .022], [.08, .051], [-.08, .049], [-.1, .022], [-.075, .008], [.078, .005]], .007, 'steel', .034, 0, 0, .002);
    const hammer = movable('hammer', group, .043, .027, .052);
    profile(hammer, [[0, 0], [-.025, .019], [-.017, .052], [-.04, .081], [-.02, .09], [.01, .055], [.013, .017]], .013, 'blue', 0, 0, 0, .002);
    bevel(hammer, .028, .011, .029, 'steel', 0, .082, -.027, .002);
    bevel(hammer, .023, .008, .022, 'dark', 0, .09, -.032, .001);
    const frizzen = movable('frizzen', group, .04, .054, -.064);
    profile(frizzen, [[-.015, -.002], [-.018, .038], [-.003, .051], [.013, .035], [.01, 0]], .014, 'steel', 0, 0, 0, .002);
    sphere(group, .018, 'brass', .039, .042, -.036, .75, .3, 1.0);
    screw(group, .044, .029, .072, .0065); screw(group, .044, .028, -.076, .005);
    triggerGuard(group, .062, .035, .1, 'brass');
    box(group, .006, .012, .023, 'brass', 0, .078, -.982);
    sightHeight = .085; engraving('BROWN BESS', .041, .022, -.004, .12); hands(-.31);
  } else if (id === 'winchester94') {
    classicStock({ mat: 'wood', rear: .58, fore: -.36, width: .046 });
    profile(group, [[.10, -.025], [.1, .07], [-.13, .07], [-.155, .03], [-.155, -.025]], .058, 'blue', 0, 0, 0, .004);
    const bolt = movable('bolt', group, 0, .062, .012); bevel(bolt, .039, .016, .175, 'steel');
    barrel(group, -.1, -.79, .013, 'blue', .055, .012);
    cylinder(group, .012, .57, 'blue', 0, .022, -.453);
    profile(group, [[-.17, -.025], [-.44, -.024], [-.46, .023], [-.17, .03]], .052, 'wood');
    for (const z of [-.43, -.69]) ring(group, .027, .021, z, .036, 'blue');
    const lever = movable('lever', group, 0, -.02, .065);
    loop(lever, [[0, 0, -.075], [0, -.063, -.057], [0, -.104, .055], [0, -.096, .13], [0, -.057, .15], [0, -.014, .105], [0, 0, .02]], .006, 'steel', true);
    triggerGuard(group, .027); sights(-.735, -.01, 'notch', .055);
    for (const [y, z] of [[.045, .066], [.014, -.092], [-.005, .035]]) screw(group, .033, y, z, .006);
    box(group, .003, .022, .07, 'steel', .031, .021, -.03);
    engraving('MODEL 1894', .034, .048, -.032, .115); hands(-.29);
  } else if (id === 'garand') {
    classicStock({ mat: 'walnut', rear: .60, fore: -.65, long: true, width: .062 });
    receiver(.24, .071, .055, 'blue');
    barrel(group, -.07, -.89, .016, 'blue', .059, .013);
    cylinder(group, .0135, .24, 'steel', 0, .018, -.76);
    ring(group, .03, .022, -.65, .03, 'blue');
    box(group, .07, .011, .105, 'dark', 0, .054, -.03);
    const clip = movable('magazine', group, 0, .047, -.022);
    bevel(clip, .051, .014, .07, 'steel', 0, 0, 0, .002);
    for (const x of [-.014, .014]) cylinder(clip, .005, .056, 'brass', x, .009, -.001, 'z');
    const bolt = movable('bolt', group, .031, .038, .025);
    bevel(bolt, .045, .02, .093, 'steel', -.026, 0, -.012, .002);
    segment(bolt, [0, 0, 0], [.027, -.004, .015], .006, 'steel'); bevel(bolt, .018, .009, .022, 'black', .031, -.004, .02, .002);
    triggerGuard(group, .083, .038, .09); sights(-.844, .078, 'aperture', .063);
    // Protective wings around the front post and an exposed rear elevation drum.
    for (const x of [-.017, .017]) box(group, .005, .044, .025, 'blue', x, .092, -.844);
    cylinder(group, .015, .015, 'black', .039, .087, .078, 'x');
    engraving('U.S. RIFLE M1', .039, .029, -.013, .13); hands(-.34);
  } else if (id === 'mosin') {
    classicStock({ mat: 'lightwood', rear: .62, fore: -.71, long: true, width: .057 });
    receiver(.25, .059, .058, 'blue');
    barrel(group, -.1, -.97, .017, 'blue', .055, .012);
    for (const z of [-.39, -.65]) ring(group, .029, .025, z, .028, 'steel');
    boltAction({ z: .043, top: .057, len: .21, straight: true });
    profile(group, [[.02, -.037], [.07, -.051], [.055, -.12], [-.064, -.12], [-.082, -.045]], .044, 'blue', 0, 0, 0, .003);
    const mag = movable('magazine', group, 0, -.075, -.006); box(mag, .038, .075, .09, 'black');
    box(group, .024, .014, .13, 'steel', 0, .081, -.24);
    for (let i = 0; i < 6; i++) box(group, .028, .002, .003, 'white', 0, .089, -.29 + i * .018);
    triggerGuard(group, .092, .034, .084); sights(-.922, -.19, 'notch', .064);
    cylinder(group, .004, .77, 'steel', 0, -.014, -.48);
    engraving('M91 / 30', .034, .03, .012, .105); hands(-.34);
  } else if (id === 'remington870') {
    classicStock({ mat: 'wood', rear: .57, fore: -.13, width: .055 });
    profile(group, [[.12, -.023], [.12, .071], [-.13, .063], [-.185, .035], [-.185, -.024]], .069, 'blue');
    barrel(group, -.1, -.78, .019, 'blue', .061, .018);
    cylinder(group, .014, .52, 'blue', 0, .019, -.39);
    const pump = movable('pump', group, 0, .006, -.35);
    profile(pump, [[.09, -.025], [.09, .029], [-.13, .029], [-.14, -.027]], .062, 'wood', 0, 0, 0, .008);
    for (let i = 0; i < 12; i++) cylinder(pump, .036, .0035, 'walnut', 0, .002, -.11 + i * .016, 'z', .036, 16);
    ejectionPort(group, .039, .031, -.03, .11);
    const bolt = movable('bolt', group, 0, .037, -.025); bevel(bolt, .052, .024, .093, 'steel');
    triggerGuard(group, .078, .033, .085);
    cylinder(group, .02, .024, 'steel', 0, .02, -.655);
    sphere(group, .0034, 'red', 0, .084, -.744); sightHeight = .085;
    engraving('REMINGTON 870', .038, .043, -.017, .125); hands(-.33);
  } else if (id === 'akm') {
    // Stamped upper, separate gas tube, deep curved feed and wooden furniture.
    profile(group, [[.49,-.125],[.49,.014],[.27,.024],[.15,.006],[.13,-.043],[.23,-.061],[.36,-.086]], .058, 'wood');
    buttPad(.501,-.055,.064,.15);
    bevel(group,.071,.070,.245,'black',0,.026,-.016,.004);
    cylinder(group,.033,.225,'blue',0,.057,-.025,'z',.033,16);
    for (let i=0;i<4;i++) box(group,.068,.003,.005,'steel',0,.084,-.105+i*.042);
    profile(group,[[.085,-.024],[.14,-.035],[.175,-.15],[.115,-.17],[.071,-.068]],.047,'walnut');
    triggerGuard(group,.056,.036,.079);
    profile(group,[[-.13,-.028],[-.36,-.031],[-.39,.009],[-.34,.037],[-.15,.035]],.069,'wood');
    cylinder(group,.018,.23,'walnut',0,.088,-.265,'z',.018,16);
    cylinder(group,.014,.28,'blue',0,.09,-.33);
    barrel(group,-.12,-.65,.014,'blue',.055,.012);
    segment(group,[0,.055,-.438],[0,.089,-.405],.013,'blue');
    box(group,.035,.014,.068,'black',0,.084,-.145);
    for(const z of [-.17,-.365]) ring(group,.036,.017,z,.025,'blue');
    const mag=movable('magazine',group,0,-.115,-.055);
    profile(mag,[[-.047,.077],[.042,.077],[.045,.010],[.071,-.082],[.119,-.158],[.034,-.181],[-.012,-.101],[-.038,-.025]],.043,'black',0,0,0,.004);
    for(const side of [-1,1]) for(const offset of [-.022,0,.022]) loop(mag,[[side*.024,.050,offset],[side*.024,-.045,offset+.020],[side*.024,-.132,offset+.067]],.0022,'blue');
    bevel(mag,.054,.014,.095,'steel',0,-.168,.073,.002);
    ejectionPort(group,.039,.044,-.008,.109);
    const bolt=movable('bolt',group,.036,.047,.008);
    cylinder(bolt,.008,.047,'steel',.020,0,0,'x'); bevel(bolt,.023,.014,.030,'black',.045,0,-.002,.002);
    box(group,.003,.015,.14,'blue',.040,.011,-.018,[.06,0,0]);
    for(const z of [-.10,.075]) screw(group,.040,.019,z,.004);
    sights(-.603,-.115,'notch',.060);
    for(const side of [-1,1]) box(group,.004,.030,.014,'black',side*.014,.103,-.603);
    cylinder(group,.015,.028,'steel',0,.055,-.655); barrelLength=.674;
    engraving('AKM  7.62',.042,.026,-.027,.10); hands(-.27);
  } else if (id === 'mp5') {
    // The open retractable stock and compact round receiver distinguish A3.
    bevel(group,.057,.059,.235,'black',0,.030,.012,.006);
    cylinder(group,.028,.23,'blue',0,.059,-.012,'z',.028,16);
    for(const side of [-1,1]) {
      box(group,.009,.015,.31,'steel',side*.037,.012,.255);
      box(group,.013,.024,.065,'black',side*.038,.012,.135);
    }
    bevel(group,.067,.151,.025,'rubber',0,-.038,.419,.006);
    profile(group,[[.057,.002],[.134,-.016],[.102,-.133],[.042,-.135],[.059,-.055],[.007,-.037]],.042,'polymer');
    triggerGuard(group,.018,.031,.069);
    profile(group,[[-.111,-.026],[-.299,-.031],[-.329,.013],[-.292,.040],[-.118,.043]],.065,'polymer',0,0,0,.007);
    for(let i=0;i<6;i++) box(group,.065,.003,.005,'glovePanel',0,-.020,-.14-i*.026);
    barrel(group,-.10,-.403,.013,'blue',.055,.011);
    cylinder(group,.011,.28,'black',0,.086,-.20);
    const handle=movable('chargingHandle',group,-.028,.085,-.248);
    cylinder(handle,.005,.032,'steel',-.012,0,0,'x'); cylinder(handle,.009,.025,'polymer',-.032,0,0,'x');
    const bolt=movable('bolt',group,.019,.047,.006); bevel(bolt,.028,.020,.068,'steel');
    ejectionPort(group,.031,.048,.0,.074);
    const mag=boxMagazine({z:-.066,y:-.125,w:.031,h:.205,d:.040,curve:true});
    mag.rotation.x=-.09;
    cylinder(group,.016,.028,'black',0,.055,-.404);
    for(let i=0;i<3;i++){const a=i*PI*2/3;box(group,.009,.007,.014,'steel',Math.sin(a)*.015,.055+Math.cos(a)*.015,-.407,[0,0,-a]);}
    barrelLength=.421;
    bevel(group,.034,.013,.028,'black',0,.079,.079,.002);
    cylinder(group,.017,.012,'black',0,.090,.079,'y',.020,16);
    mesh(group,cached('mp5:rear-aperture',()=>new THREE.TorusGeometry(.009,.0025,7,18)),'black',0,.109,.079);
    bevel(group,.028,.020,.025,'black',0,.076,-.365,.002);
    mesh(group,cached('mp5:hood',()=>new THREE.TorusGeometry(.017,.003,7,20)),'black',0,.109,-.365);
    // An open rear aperture and the front post share the authored sight line.
    sightHeight=.109; box(group,.004,.018,.007,'black',0,.100,-.365);
    screw(group,.033,.017,.103,.005); screw(group,.033,.014,-.092,.005);
    engraving('MP5  9×19',.033,.032,-.014,.094); hands(-.224);
  } else if (id === 'fal') {
    // Long gas system, fixed black stock and a folding carry handle.
    profile(group,[[.59,-.137],[.59,.030],[.36,.043],[.17,.006],[.15,-.044],[.28,-.075],[.42,-.099]],.071,'polymer');
    buttPad(.602,-.055,.077,.19);
    bevel(group,.071,.067,.305,'blue',0,.027,-.013,.004);
    box(group,.068,.012,.22,'black',0,.067,-.015);
    profile(group,[[.087,-.027],[.15,-.037],[.181,-.167],[.120,-.173],[.070,-.060]],.048,'polymer');
    triggerGuard(group,.040,.038,.082);
    profile(group,[[-.17,-.018],[-.53,-.022],[-.56,.019],[-.52,.063],[-.18,.055]],.073,'olive',0,0,0,.005);
    for(let i=0;i<6;i++) for(const side of [-1,1]) box(group,.002,.019,.022,'dark',side*.038,.030,-.23-i*.046);
    cylinder(group,.013,.44,'steel',0,.079,-.39);
    barrel(group,-.13,-.84,.016,'blue',.055,.013);
    cylinder(group,.025,.052,'black',0,.072,-.581);
    cylinder(group,.019,.075,'black',0,.055,-.855);
    for(const side of [-1,1]) for(let i=0;i<3;i++) box(group,.002,.012,.009,'dark',side*.019,.055,-.830-i*.018);
    barrelLength=.894;
    boxMagazine({z:-.073,y:-.108,w:.049,h:.139,d:.090,mat:'black'});
    const bolt=movable('bolt',group,.022,.046,.010); bevel(bolt,.034,.023,.108,'steel');
    const handle=movable('chargingHandle',group,-.041,.030,.001);
    cylinder(handle,.006,.031,'steel',-.013,0,0,'x'); cylinder(handle,.012,.017,'black',-.034,0,0,'x');
    ejectionPort(group,.039,.043,-.018,.107);
    loop(group,[[.029,.070,-.13],[.077,.080,-.13],[.081,.086,-.28],[.029,.075,-.29]],.006,'black');
    cylinder(group,.011,.12,'polymer',.079,.084,-.215);
    sights(-.585,.112,'aperture',.075);
    for(const side of [-1,1]) box(group,.005,.035,.028,'black',side*.016,.115,-.585);
    screw(group,.040,.017,.112,.006); screw(group,.040,.017,-.140,.005);
    engraving('FN FAL  7.62',.040,.030,-.038,.13); hands(-.34);
  } else if (id === 'trg42') {
    // Broad adjustable olive furniture surrounds an exposed magnum action.
    profile(group,[[.64,-.15],[.64,.026],[.42,.047],[.29,.023],[.18,-.010],[.16,-.066],[.30,-.088],[.38,-.117]],.078,'olive');
    buttPad(.652,-.060,.084,.20);
    bevel(group,.078,.036,.21,'polymer',0,.057,.459,.006);
    for(const z of [.383,.522]) cylinder(group,.007,.035,'steel',0,.030,z,'y');
    profile(group,[[.115,-.024],[.185,-.032],[.176,-.157],[.103,-.167],[.086,-.073]],.062,'olive');
    bevel(group,.079,.064,.375,'olive',0,-.019,-.263,.008);
    box(group,.058,.014,.42,'black',0,.012,-.227);
    receiver(.295,.072,.073,'black');
    barrel(group,-.13,-.965,.023,'black',.055,.019);
    for(let i=0;i<5;i++) ring(group,.024,.006,-.33-i*.09,.055,'blue');
    muzzleBrake(-.975,.055,.033,.075,2); barrelLength=1.05;
    boltAction({z:.072,top:.060,len:.245});
    boxMagazine({z:-.071,y:-.093,w:.055,h:.10,d:.103,mat:'black'});
    triggerGuard(group,.050,.038,.09); ejectionPort(group,.040,.048,-.019,.116);
    rail(-.062,.27,.091,.035); scope(-.102,.178,.445,.042);
    bipod(-.49,.225);
    for(const side of [-1,1]) checkering(group,side*.041,-.032,-.265,.038,.12);
    engraving('SAKO TRG-42',.042,.030,-.019,.13); hands(-.32);
  } else if (id === 'marlin1895') {
    // Stainless big-bore receiver, gray laminate and a genuinely broad lever.
    classicStock({mat:'laminate',rear:.565,fore:-.365,width:.056});
    profile(group,[[.113,-.029],[.113,.074],[-.154,.074],[-.183,.026],[-.175,-.031]],.071,'steel',0,0,0,.005);
    const bolt=movable('bolt',group,0,.062,.003); bevel(bolt,.048,.018,.181,'edge');
    barrel(group,-.12,-.72,.019,'steel',.055,.017);
    cylinder(group,.0155,.535,'steel',0,.013,-.408);
    profile(group,[[-.17,-.030],[-.405,-.027],[-.435,.023],[-.17,.034]],.065,'laminate',0,0,0,.005);
    for(const z of [-.414,-.660]) ring(group,.032,.018,z,.026,'steel');
    ring(group,.020,.027,-.704,.055,'edge');
    const lever=movable('lever',group,0,-.021,.067);
    loop(lever,[[0,0,-.084],[0,-.070,-.075],[0,-.139,.035],[0,-.136,.145],[0,-.070,.191],[0,-.018,.139],[0,0,.024]],.007,'edge',true);
    triggerGuard(group,.024,.037,.083,'steel');
    const hammer=movable('hammer',group,0,.052,.123);
    profile(hammer,[[0,0],[.020,.024],[.034,.024],[.028,.006],[.008,-.006]],.014,'black',0,0,0,.001);
    box(group,.003,.024,.075,'black',.039,.020,-.041);
    for(const [y,z] of [[.044,.078],[.004,.046],[.031,-.128]]) screw(group,.040,y,z,.006,'x','black');
    rail(-.116,.38,.079,.032); sights(-.661,.059,'aperture',.073);
    sphere(group,.0024,'red',0,.120,-.661);
    for(const side of [-1,1]) checkering(group,side*.032,-.016,-.29,.041,.10);
    engraving('MARLIN 1895  45-70',.040,.051,-.037,.15); hands(-.30);
  } else if (id === 'lahti-l39') {
    // A broad top feed, long jacket and genuinely separate ski supports form
    // the silhouette; no scaled-up stock-rifle fallback is involved.
    profile(group, [[.64,-.15],[.64,.035],[.38,.045],[.21,.003],[.16,-.045],[.27,-.078],[.42,-.09]], .087, 'walnut');
    buttPad(.65,-.065,.115,.23);
    bevel(group,.105,.12,.43,'black',0,.027,-.075,.006);
    cylinder(group,.034,.42,'steel',0,.075,-.08);
    barrel(group,-.20,-1.39,.034,'blue',.075,.027);
    cylinder(group,.047,.75,'black',0,.075,-.65,'z',.047,16);
    for(let i=0;i<9;i++){
      const a=i*PI*2/9;
      box(group,.018,.017,.66,'walnut',Math.sin(a)*.045,.075+Math.cos(a)*.045,-.65,[0,0,-a]);
    }
    for(const z of [-.30,-.98])ring(group,.053,.025,z,.075,'steel');
    muzzleBrake(-1.40,.075,.071,.13,4);barrelLength=1.53;muzzleHeight=.075;
    const mag=movable('magazine',group,0,.225,-.09);
    profile(mag,[[-.105,-.13],[.09,-.13],[.085,.15],[-.075,.18],[-.115,.105]],.086,'olive',0,0,0,.006);
    for(const side of [-1,1])for(let i=0;i<4;i++)box(mag,.003,.23,.006,'black',side*.046,.015,-.070+i*.043);
    box(mag,.097,.015,.21,'steel',0,.17,0);
    profile(group,[[.09,-.03],[.18,-.04],[.165,-.19],[.085,-.17]],.055,'walnut');
    triggerGuard(group,.04,.05,.10);
    const bolt=movable('bolt',group,.056,.05,.015);cylinder(bolt,.012,.13,'steel',0,0,0);
    const charging=movable('chargingHandle',group,-.062,.039,.01);
    cylinder(charging,.007,.060,'steel',-.023,0,0,'x');sphere(charging,.016,'walnut',-.057,0,0);
    ejectionPort(group,.056,.034,-.075,.145);
    for(const side of [-1,1]){
      segment(group,[side*.045,.005,-.69],[side*.15,-.27,-.64],.014,'steel');
      bevel(group,.09,.024,.33,'brass',side*.16,-.285,-.68,.01);
      segment(group,[side*.16,-.28,-.82],[side*.16,-.235,-.91],.016,'brass');
    }
    sights(-1.15,.12,'aperture',.083,-.083);
    engraving('LAHTI L-39  20 mm',.057,.015,-.04,.18);hands(-.42);
  } else if (id === 'xm109') {
    profile(group,[[.54,-.15],[.54,.03],[.31,.04],[.19,.005],[.14,-.04],[.23,-.075],[.43,-.09]],.09,'tan');
    box(group,.05,.022,.23,'black',0,-.12,.34);buttPad(.55,-.066,.107,.22);
    bevel(group,.11,.115,.42,'black',0,.025,-.095,.007);
    for(const side of [-1,1]){
      cylinder(group,.021,.31,'steel',side*.065,.026,-.20);
      for(let i=0;i<5;i++)box(group,.004,.026,.023,'dark',side*.059,.05,-.24-i*.038);
    }
    barrel(group,-.16,-.60,.039,'steel',.065,.032);
    cylinder(group,.049,.19,'black',0,.065,-.34,'z',.049,12);
    muzzleBrake(-.61,.065,.074,.16,2);barrelLength=.77;muzzleHeight=.065;
    profile(group,[[.09,-.035],[.16,-.052],[.129,-.19],[.065,-.17]],.055,'polymer');triggerGuard(group,.035,.045,.085);
    boxMagazine({z:-.095,y:-.145,w:.085,h:.18,d:.16,mat:'steel'});
    const bolt=movable('bolt',group,.06,.035,.008);cylinder(bolt,.010,.055,'steel',.025,0,0,'x');sphere(bolt,.015,'black',.055,0,0);
    ejectionPort(group,.061,.036,-.045,.145);rail(-.11,.42,.09,.052);scope(-.105,.193,.38,.042);
    // Boxed optic computer and protected wheel distinguish the prototype optic.
    bevel(group,.075,.046,.076,'black',.041,.227,-.095,.004);box(group,.048,.025,.003,'lens',.041,.23,-.055);
    cylinder(group,.017,.010,'polymer',.087,.226,-.09,'x');
    bipod(-.48,.23);engraving('XM109  25 mm',.063,.054,-.06,.17);hands(-.34);
  } else if (id === 'kestrel-coil') {
    const cyan=energized(0x4bcddc,.52);
    profile(group,[[.51,-.13],[.51,.045],[.35,.07],[.17,.018],[.13,-.035],[.24,-.065],[.41,-.075]],.075,'black');
    buttPad(.52,-.047,.087,.19);bevel(group,.09,.11,.33,'steel',0,.022,-.08,.006);
    profile(group,[[.09,-.035],[.15,-.043],[.127,-.17],[.064,-.151]],.05,'polymer');triggerGuard(group,.028,.04,.085);
    barrel(group,-.16,-.79,.019,'dark',.055,.015);muzzleHeight=.055;
    // Exposed copper coils around a dark accelerator, framed by ceramic rails.
    const coils=movable('inductionCoils',group,0,.055,-.43);
    for(let i=0;i<6;i++){
      const z=-.24+i*.087;
      mesh(coils,cached('induction-coil',()=>new THREE.TorusGeometry(.041,.007,7,16)),'copper',0,0,z);
      mesh(coils,cached('induction-glow',()=>new THREE.TorusGeometry(.032,.0027,5,16)),cyan,0,0,z-.011);
    }
    for(const side of [-1,1]){
      box(group,.018,.017,.55,'white',side*.053,.083,-.48);
      box(group,.011,.014,.55,'black',side*.053,.023,-.48);
      box(group,.004,.004,.48,cyan,side*.063,.079,-.48);
      loop(group,[[side*.043,.005,-.15],[side*.079,.003,-.25],[side*.079,.005,-.49],[side*.046,.008,-.62]],.006,'copper');
    }
    bevel(group,.105,.10,.050,'steel',0,.055,-.755,.006);cylinder(group,.018,.012,'dark',0,.055,-.79);
    const sled=movable('bolt',group,0,.10,.025);bevel(sled,.048,.025,.16,'black',0,0,-.035,.003);
    segment(sled,[.018,0,.035],[.077,-.007,.039],.007,'steel');sphere(sled,.013,'copper',.082,-.008,.04);
    boxMagazine({z:-.055,y:-.128,w:.063,h:.14,d:.10,mat:'white'});
    for(let i=0;i<3;i++)box(parts.magazine,.004,.08,.009,cyan,.034,-.005,-.028+i*.028);
    rail(-.11,.27,.122,.039);scope(-.09,.203,.33,.033);
    engraving('KESTREL K-9 / INDUCTION',.050,.027,-.04,.20);hands(-.38);
  } else if (id === 'helios-plasma') {
    const amber=energized(0xff9c40,.7);
    profile(group,[[.44,-.10],[.43,.055],[.21,.09],[.07,.025],[.045,-.043],[.19,-.068],[.34,-.072]],.081,'white');
    buttPad(.45,-.026,.097,.17);bevel(group,.12,.13,.32,'white',0,.031,-.07,.012);
    profile(group,[[.075,-.036],[.14,-.05],[.108,-.18],[.048,-.151]],.054,'polymer');triggerGuard(group,.01,.044,.083);
    barrel(group,-.12,-.57,.040,'black',.065,.032);barrelLength=.67;muzzleHeight=.065;
    const core=movable('plasmaCore',group,0,.065,-.31);
    cylinder(core,.033,.18,amber,0,0,0,'z',.033,16);
    for(const z of [-.095,.095])ring(core,.051,.02,z,0,'steel');
    for(let i=0;i<3;i++){
      const a=i*PI*2/3;
      segment(group,[Math.sin(a)*.052,.065+Math.cos(a)*.052,-.38],[Math.sin(a)*.072,.065+Math.cos(a)*.072,-.65],.014,'white');
      sphere(group,.013,amber,Math.sin(a)*.071,.065+Math.cos(a)*.071,-.652,1,1,1.5);
    }
    const vents=movable('thermalVents',group,0,.07,-.16);
    for(const side of [-1,1])for(let i=0;i<5;i++){
      box(vents,.022,.058,.008,'copper',side*.072,-.015,-.085+i*.036,[0,0,side*.30]);
      box(group,.003,.009,.013,amber,side*.062,.054,-.23+i*.033);
    }
    const bolt=movable('bolt',group,.063,.045,.012);bevel(bolt,.019,.029,.12,'steel',0,0,-.028,.003);
    cylinder(bolt,.008,.038,'black',.019,0,.005,'x');
    boxMagazine({z:-.055,y:-.133,w:.078,h:.14,d:.12,mat:'black'});
    cylinder(parts.magazine,.024,.11,'copper',0,0,0,'y');ring(parts.magazine,.026,.015,.043,0,'white');
    for(const side of [-1,1])box(parts.magazine,.004,.08,.038,amber,side*.042,-.005,0);
    sights(-.54,.075,'aperture',.112);
    engraving('HELIOS P-12 / THERMAL',.064,.019,-.06,.19);hands(-.31);
  } else if (id === 'vesper-sonic') {
    const violet=energized(0xa28def,.52);
    profile(group,[[.51,-.13],[.51,.05],[.33,.074],[.14,.018],[.09,-.04],[.20,-.076],[.39,-.08]],.081,'olive');
    buttPad(.52,-.038,.10,.21);bevel(group,.10,.12,.31,'black',0,.027,-.06,.008);
    profile(group,[[.085,-.032],[.15,-.046],[.13,-.17],[.063,-.15]],.052,'polymer');triggerGuard(group,.028,.045,.085);
    barrel(group,-.14,-.66,.035,'black',.065,.032);muzzleHeight=.065;barrelLength=.74;
    // Wide resonator dish and open ring stack keep its muzzle unlike a rifle.
    cylinder(group,.095,.08,'steel',0,.065,-.67,'z',.045,24);
    cylinder(group,.085,.009,'dark',0,.065,-.713,'z',.085,24);
    const resonator=movable('resonatorRings',group,0,.065,-.45);
    for(let i=0;i<3;i++){
      const radius=.060+i*.012,z=-i*.079;
      mesh(resonator,cached(`vesper-ring-${i}`,()=>new THREE.TorusGeometry(radius,.006,7,20)),'steel',0,0,z);
      mesh(resonator,cached(`vesper-glow-${i}`,()=>new THREE.TorusGeometry(radius-.009,.003,5,20)),violet,0,0,z-.005);
    }
    mesh(group,cached('vesper-dish-glow',()=>new THREE.TorusGeometry(.068,.004,6,24)),violet,0,.065,-.721);
    for(const side of [-1,1])box(group,.016,.016,.43,'olive',side*.078,.065,-.46);
    const pump=movable('pump',group,0,-.005,-.33);
    bevel(pump,.10,.065,.21,'polymer',0,0,0,.008);
    for(let i=0;i<6;i++)box(pump,.108,.005,.007,'steel',0,-.026,-.078+i*.03);
    for(const side of [-1,1])box(pump,.004,.018,.14,violet,side*.054,.01,0);
    const bolt=movable('bolt',group,.052,.045,.015);bevel(bolt,.02,.027,.12,'steel',0,0,-.02,.003);
    boxMagazine({z:.01,y:-.12,w:.07,h:.13,d:.105,mat:'olive'});
    for(let i=0;i<3;i++)cylinder(parts.magazine,.011,.085,'steel',-.023+i*.023,-.01,0,'y');
    sights(-.50,.11,'aperture',.14);
    engraving('VESPER R-6 / RESONANCE',.056,.025,-.035,.19);hands(-.33);
  } else {
    const rimfire = id === 'ruger-1022', cz = id === 'cz457';
    classicStock({ mat: cz ? 'walnut' : rimfire ? 'wood' : 'wood', rear: rimfire ? .54 : .60, fore: rimfire ? -.35 : -.39, cheek: !rimfire, width: cz ? .062 : .056 });
    receiver(rimfire ? .20 : .245, rimfire ? .056 : .068, .061, 'blue');
    barrel(group, -.09, rimfire ? -.69 : cz ? -.79 : -.87, cz ? .019 : .015, 'blue', .055, rimfire ? .011 : .014);
    triggerGuard(group, .075, .035, .078);
    boxMagazine({ z: -.035, y: -.065, w: rimfire ? .038 : .043, h: rimfire ? .04 : .07, d: rimfire ? .068 : .088 });
    ejectionPort(group, rimfire ? .031 : .037, .037, -.015, .09);
    if (rimfire) {
      const bolt = movable('bolt', group, .029, .034, -.008); cylinder(bolt, .005, .024, 'steel', .011, 0, .01, 'x'); sphere(bolt, .008, 'black', .028, 0, .01);
      sights(-.65, -.05, 'notch', .055);
    } else {
      boltAction(); rail(-.025, .20, .077, .029); scope(cz ? -.10 : -.12, cz ? .149 : .158, cz ? .33 : .40, cz ? .029 : .035);
      if (!cz) { ring(group, .021, .008, -.42, .055, 'steel'); checkering(group, .033, -.026, -.30, .035, .11); }
    }
    engraving(rimfire ? 'RUGER 10/22' : cz ? 'CZ 457' : 'MODEL 700', rimfire ? .032 : .038, .028, -.022, .12); hands(-.28);
  }

  // These small held objects are distinct from the persistent feed device.
  // Their visibility follows an operation, so a loaded chamber never floats
  // outside the receiver just because the player is inspecting it.
  const heldRound = movable('heldRound', group, -.10, -.11, .02);
  if (weapon.action === 'muzzle') sphere(heldRound, .012, 'steel', 0, 0, 0);
  else if (weapon.feed === 'reservoir') sphere(heldRound, .005, 'copper', 0, 0, 0);
  else if (weapon.fictional) {
    const cellColor = weapon.energyMode === 'plasma' ? 'copper' : weapon.energyMode === 'coil' ? 'steel' : 'white';
    cylinder(heldRound,.010,.058,cellColor,0,0,0,'z',.010,12);
    for(const z of [-.022,.022])ring(heldRound,.013,.009,z,0,'black');
    if(weapon.energyMode === 'coil')cylinder(heldRound,.002,.025,'steel',0,0,-.039,'z',.006,10);
  } else {
    const heavy = ['boys','barrett','lahti-l39','xm109'].includes(id), shell = weapon.category === 'Shotgun';
    const magnum = id === 'trg42', broad = id === 'marlin1895', compact = id === 'mp5';
    const radius = shell ? .009 : id === 'xm109' ? .013 : id === 'lahti-l39' ? .011 : heavy ? .007 : magnum || broad ? .006 : .0047;
    const caseLength = shell ? .064 : id === 'lahti-l39' ? .13 : id === 'xm109' ? .065 : heavy ? .094 : magnum ? .074 : broad ? .060 : compact ? .024 : .047;
    cylinder(heldRound,radius,caseLength,shell?'red':'brass',0,0,0,'z');
    if (!shell) { const noseLength=heavy?.03:magnum?.026:broad?.016:compact?.012:.018; cylinder(heldRound,broad||compact?radius*.65:.001,noseLength,'copper',0,0,-(caseLength+noseLength)/2,'z',radius*.85,10); }
  }
  heldRound.visible = false;
  if (weapon.feed === 'stripper') {
    const strip = movable('stripperClip', group, 0, .19, -.025);
    box(strip, .08, .007, .009, 'steel');
    for (let i = 0; i < 5; i++) { cylinder(strip, .0047, .052, 'brass', -.031 + i * .0155, -.026, 0, 'y'); sphere(strip, .0045, 'copper', -.031 + i * .0155, -.056, 0, 1, 1.7, 1); }
    strip.visible = false;
  }
  if (weapon.action === 'muzzle') {
    const charge = movable('chargePacket', group, -.08, .06, -.89);
    cylinder(charge, .014, .072, 'white', 0, 0, 0, 'y', .011, 10);
    charge.visible = false;
  }

  // A few shallow machining lines become more visible as condition degrades.
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1, z = -.105 + hash(i + 38) * .18, y = .017 + hash(i + 11) * .03;
    box(group, .0006, .0007, .008 + hash(i + 50) * .014, wear, side * (pistol ? .019 : id === 'm249' || id === 'boys' || id === 'barrett' ? .046 : .037), y, z, [.15 * side, 0, 0]);
  }
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.set(0, muzzleHeight ?? (pistol ? .037 : id === 'm249' ? .052 : id === 'red-ryder' ? .045 : id === 'brown-bess' ? .054 : id === 'barrett' ? .06 : id === 'boys' ? .062 : id === 'remington870' ? .061 : id === 'garand' ? .059 : .055), -barrelLength - .015); group.add(muzzle);
  const eject = new THREE.Object3D(); eject.name = 'ejection'; eject.position.set(pistol ? .03 : .065, .055, .012); group.add(eject); parts.ejection = eject;

  // Baking static shapes by material keeps the close-up detail without one draw
  // call per screw or belt link. Independently animated parts stay independent.
  function mergeStatic(root) {
    root.updateMatrixWorld(true); const inverse = root.matrixWorld.clone().invert(), buckets = new Map(), removed = [];
    function visit(node) {
      if (node !== root && (node.userData.dynamic || node.userData.keep)) return;
      if (node.isMesh && !Array.isArray(node.material)) {
        const key = node.material.uuid; if (!buckets.has(key)) buckets.set(key, { material: node.material, geos: [] });
        let g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        g.applyMatrix4(inverse.clone().multiply(node.matrixWorld)); buckets.get(key).geos.push(g); removed.push(node);
      }
      for (const child of [...node.children]) visit(child);
    }
    visit(root);
    for (const { material: mat, geos } of buckets.values()) {
      const count = geos.reduce((n, g) => n + g.attributes.position.count, 0);
      const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), uvs = new Float32Array(count * 2);
      let offset = 0;
      for (const g of geos) {
        const c = g.attributes.position.count; positions.set(g.attributes.position.array, offset * 3);
        if (g.attributes.normal) normals.set(g.attributes.normal.array, offset * 3);
        if (g.attributes.uv) uvs.set(g.attributes.uv.array, offset * 2);
        offset += c; g.dispose();
      }
      const merged = own(new THREE.BufferGeometry()); merged.setAttribute('position', new THREE.BufferAttribute(positions, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); merged.computeBoundingSphere();
      const combined = new THREE.Mesh(merged, mat); combined.name = `${root.name}/baked/${mat.name || 'surface'}`; combined.receiveShadow = true; root.add(combined);
    }
    for (const m of removed) m.removeFromParent();
  }
  for (const part of dynamic) mergeStatic(part);
  mergeStatic(group);
  for (const part of dynamic) { part.userData.restPosition = part.position.clone(); part.userData.restRotation = part.rotation.clone(); }
  const bounds = new THREE.Box3().setFromObject(group);
  let disposed = false, openBlend = 0, previousActionOpen = false, stateTransition = false;
  const operationPresentation = { action: '', progress: 0, phase: '', mechanism: 0 };
  const smooth = value => { const u = THREE.MathUtils.clamp(value, 0, 1); return u * u * (3 - 2 * u); };
  const ramp = (p, a, b) => smooth((p - a) / Math.max(.001, b - a));
  const window = (p, a, b, c, d) => ramp(p, a, b) * (1 - ramp(p, c, d));
  function handTo(hand, x, y, z, amount, rx = 0, ry = 0, rz = 0) {
    if (!hand) return; const rest = hand.userData.restPosition;
    hand.position.set(THREE.MathUtils.lerp(rest.x, x, amount), THREE.MathUtils.lerp(rest.y, y, amount), THREE.MathUtils.lerp(rest.z, z, amount));
    hand.rotation.set(rx * amount, ry * amount, rz * amount);
  }
  function update(dt, pose = {}) {
    if (disposed) return;
    const state = pose.state || pose, operation = pose.operation || state.operation;
    const p = operation ? THREE.MathUtils.clamp(Number(operation.progress) || 0, 0, 1) : 0;
    const action = operation?.action, from = operation?.from || {}, commit = operation?.commitAt ?? .62;
    const ejectAt = operation?.ejectAt ?? .34, closeAt = operation?.closeAt ?? (action === 'clear' ? commit : .76);
    const cyclePhase = THREE.MathUtils.clamp(pose.cycle || 0, 0, 1), actionOpen = !!(state.actionOpen ?? pose.actionOpen);
    if (actionOpen !== previousActionOpen) { previousActionOpen = actionOpen; stateTransition = true; }
    if (cyclePhase <= .0001) stateTransition = false;
    const cycle = stateTransition ? 0 : Math.sin(PI * cyclePhase);
    const blendDelta = Number.isFinite(dt) ? THREE.MathUtils.clamp(dt, 0, .1) : 1 / 60;
    openBlend += (Number(actionOpen) - openBlend) * (1 - Math.exp(-blendDelta * 18));
    if (Math.abs(Number(actionOpen) - openBlend) < .0001) openBlend = Number(actionOpen);
    let mechanism = Math.max(openBlend, cycle);
    const legacyLoad = Math.sin(PI * THREE.MathUtils.clamp(pose.loading || 0, 0, 1));
    const recoil = THREE.MathUtils.clamp(pose.recoil || 0, 0, 1);
    for (const part of dynamic) { part.position.copy(part.userData.restPosition); part.rotation.copy(part.userData.restRotation); }
    if (operation) {
      // Pose follows the authored operation clock, not a second decay timer.
      // from remains stable when the simulation crosses a physical milestone.
      mechanism = Number(!!from.actionOpen);
      if (action === 'open' || action === 'eject') mechanism = Math.max(mechanism, ramp(p, .16, commit));
      else if (action === 'close') mechanism *= 1 - ramp(p, .15, commit);
      else if (action === 'cycle' || action === 'clear') {
        const opens = from.actionOpen ? 1 : ramp(p, .14, ejectAt);
        mechanism = opens * (1 - ramp(p, closeAt - .18, closeAt));
      }
      openBlend = mechanism;
    }
    if (parts.bolt) {
      const stroke = pistol ? .042 : id === 'lahti-l39' ? .15 : id === 'xm109' ? .09 : id === 'barrett' ? .065 : id === 'mp5' ? .070 : id === 'trg42' ? .125 : .105;
      const automaticStroke = pistol || weapon.action === 'semi' || weapon.action === 'auto' ? recoil : 0;
      parts.bolt.position.z += stroke * Math.max(mechanism, automaticStroke);
      if (weapon.action === 'bolt') {
        // Lift before pulling; rotate down only once the bolt travels forward.
        const lift = operation && ['cycle', 'open', 'close', 'eject', 'clear'].includes(action)
          ? action === 'close' ? 1 - ramp(p, commit - .12, commit + .07)
          : action === 'open' || action === 'eject' ? ramp(p, .08, .22)
          : ramp(p, .08, .22) * (1 - ramp(p, closeAt - .03, closeAt + .1)) : mechanism;
        parts.bolt.rotation.z += lift * .60;
      }
    }
    // These handles are separate from the self-loading bolt: manual handling
    // moves the handle, but a shot never makes it reciprocate with the bolt.
    if (parts.chargingHandle) parts.chargingHandle.position.z += (id === 'mp5' ? .095 : .105) * mechanism;
    if (parts.lever) parts.lever.rotation.x -= mechanism * .92;
    if (parts.pump) parts.pump.position.z += mechanism * .13;
    const feedAttached = state.feedInserted ?? pose.feedAttached ?? true;
    if (parts.magazine) {
      parts.magazine.visible = weapon.feed === 'stripper' || feedAttached || !operation && legacyLoad > .03;
      if (!operation) {
        if (id === 'boys' || weapon.feedPosition === 'top') { parts.magazine.position.y += legacyLoad * .19; parts.magazine.rotation.z = -legacyLoad * .14; }
        else if (id === 'garand') parts.magazine.position.y += legacyLoad * .10;
        else { parts.magazine.position.y -= legacyLoad * (pistol ? .12 : .17); parts.magazine.rotation.x += legacyLoad * .12; }
      }
    }
    if (parts.cover) parts.cover.rotation.x = -legacyLoad * 1.05;
    if (parts.belt) { parts.belt.position.x += recoil * .011; parts.belt.visible = feedAttached || !operation && legacyLoad > .03; }
    if (parts.hammer) parts.hammer.rotation.x = (state.cocked === false ? -.48 : 0) - .55 * recoil + cycle * .35;
    if (parts.frizzen) parts.frizzen.rotation.x = -.8 * recoil;
    parts.heldRound.visible = false;
    if (parts.stripperClip) parts.stripperClip.visible = false;
    if (parts.chargePacket) parts.chargePacket.visible = false;
    if (parts.triggerFinger) parts.triggerFinger.rotation.y = -.32 * recoil;

    if (operation) {
      const reach = window(p, 0, .16, .83, 1), left = parts.leftHand, right = parts.rightHand;
      const cycles = ['cycle', 'open', 'close', 'eject', 'clear'].includes(action);
      if (cycles) {
        if (weapon.action === 'pump') {
          const rest = left.userData.restPosition;
          handTo(left, rest.x, rest.y, rest.z + mechanism * .13, reach, 0, 0, -.08);
        } else if (weapon.action === 'lever') {
          handTo(right, .032, -.09 - mechanism * .09, .15 + mechanism * .08, reach, -.70 * mechanism, 0, .1);
        } else if (weapon.action === 'bolt') {
          const bolt = parts.bolt;
          handTo(right, .081, .043 + Math.sin(bolt.rotation.z) * .035, bolt.position.z + .03, reach, .3, -.2, -.28);
        } else if (pistol) {
          handTo(left, -.007, .075, -.014 + mechanism * .042, reach, -.38, .1, -.30);
        } else if (parts.chargingHandle) {
          const handle = parts.chargingHandle;
          handTo(left,handle.position.x-.031,handle.position.y-.007,handle.position.z+.018,reach,.22,.16,.28);
        } else {
          const bolt = parts.bolt;
          handTo(right, .087, .028, (bolt?.position.z ?? .02) + .025, reach, .25, -.25, -.28);
        }
      }
      const detachable = ['magazine', 'clip', 'belt'].includes(weapon.feed);
      if ((action === 'load' || action === 'unload') && detachable && parts.magazine) {
        const insert = action === 'load', displacement = insert ? 1 - ramp(p, .15, commit) : ramp(p, .16, commit);
        const mag = parts.magazine;
        mag.visible = insert ? p > .08 : p < .89;
        if (id === 'boys' || weapon.feedPosition === 'top' || weapon.feed === 'clip') {
          mag.position.y += displacement * (id === 'boys' || weapon.feedPosition === 'top' ? .28 : .22); mag.position.x -= displacement * .045;
          mag.rotation.z -= displacement * .12;
          handTo(left, mag.position.x - .03, mag.position.y + .055, mag.position.z + .008, reach, -.4, .12, -.2);
        } else {
          mag.position.y -= displacement * (pistol ? .24 : .30); mag.position.x -= displacement * .08;
          mag.rotation.x += displacement * (id === 'akm' ? .50 : id === 'fal' ? .32 : .2);
          if (id === 'akm' || id === 'fal') mag.position.z += displacement * .055;
          handTo(left, mag.position.x - .023, mag.position.y - .015, mag.position.z + .035, reach, .2, 0, -.22);
        }
        if (parts.cover) {
          const open = window(p, .05, .26, .73, .94);
          parts.cover.rotation.x = -1.2 * open;
          handTo(right, -.01, .11 + open * .10, -.13, window(p, 0, .15, .32, .45) + window(p, .65, .75, .9, 1), -.4, 0, .1);
          if (parts.belt) { parts.belt.visible = mag.visible; parts.belt.position.y += displacement * .10; parts.belt.position.x -= displacement * .14; }
        }
      } else if (action === 'load' && weapon.feed === 'stripper') {
        const strip = parts.stripperClip, press = ramp(p, .30, commit);
        strip.visible = p > .10 && p < .85; strip.position.y -= press * .073;
        strip.position.x -= ramp(p, .72, .90) * .15;
        handTo(left, -.045, strip.position.y + .02, -.02, reach, -.4, .1, -.2);
        handTo(right, .033, .21 - press * .10, -.025, window(p, .16, .30, .74, .95), -.6, -.2, .1);
      } else if (weapon.action !== 'muzzle' && ['single', 'load', 'unload'].includes(action)) {
        const shell = weapon.action === 'pump', tube = weapon.feed === 'tube', dropping = action === 'unload';
        const transfer = ramp(p, .18, commit), x = tube && !shell ? .045 : 0, y = tube ? (shell ? -.046 : .018) : .080, z = tube ? -.040 : -.015;
        const handBlend = dropping ? 1 - transfer : transfer;
        parts.heldRound.position.set(THREE.MathUtils.lerp(-.13, x, handBlend), THREE.MathUtils.lerp(-.13, y, handBlend), THREE.MathUtils.lerp(.12, z, handBlend));
        parts.heldRound.visible = dropping ? p > .22 && p < .85 : p > .10 && p < commit;
        handTo(left, parts.heldRound.position.x - .022, parts.heldRound.position.y - .023, parts.heldRound.position.z + .02, reach, .1, -.2, -.25);
      }
      if (weapon.action === 'muzzle') {
        if (action === 'powder' || action === 'load' || action === 'single' || action === 'unload') {
          const pour = ramp(p, .23, commit), atMuzzle = window(p, .08, .30, .72, .94);
          handTo(right, .055, .115, -barrelLength + .005, atMuzzle, .25, -.2, -.6);
          if (action === 'powder') {
            const packet = parts.chargePacket; packet.visible = p > .15 && p < .76;
            packet.position.set(.025, .12, -barrelLength - .01); packet.rotation.z = -.5 - pour * .5;
          } else {
            parts.heldRound.visible = p > .15 && p < commit;
            parts.heldRound.position.set(.005, .058, -barrelLength - .06 + pour * .085);
          }
        } else if (action === 'ram') {
          const rod = parts.ramrod, lift = window(p, .06, .28, .80, .97);
          const strokes = p >= .30 && p <= .78 ? Math.pow(Math.sin((p - .30) / .48 * PI * 2), 2) : 0;
          rod.position.y += lift * .070;
          rod.position.z = THREE.MathUtils.lerp(rod.userData.restPosition.z, -barrelLength - .40 + strokes * .34, lift);
          handTo(right, .035, rod.position.y + .027, rod.position.z - .20, window(p, 0, .13, .87, 1), .14, -.08, -.35);
        } else if (action === 'prime' || action === 'clear') {
          const lockReach = window(p, .02, .25, .76, .98);
          handTo(right, .065, .079, -.053, lockReach, .15, -.15, -.3);
          parts.frizzen.rotation.x = -1.08 * window(p, .18, .36, .61, .82);
          parts.hammer.rotation.x = -.38 * (1 - ramp(p, .15, .44));
        }
      }
    }
    const equipment = THREE.MathUtils.clamp(pose.hearingEquip || 0, 0, 1);
    if (equipment > 0) handTo(parts.leftHand, -.19, .24, .38, equipment, -.55, .25, -.75);
    for (const { arm, hand, elbow, wristOffset } of armRigs) {
      armWrist.copy(wristOffset).applyQuaternion(hand.quaternion).add(hand.position);
      armDirection.copy(armWrist).sub(elbow);
      arm.position.copy(elbow).add(armWrist).multiplyScalar(.5);
      arm.scale.y = Math.max(.02, armDirection.length()); arm.quaternion.setFromUnitVectors(_y, armDirection.normalize());
    }
    // Authored powered-weapon cues are bounded material/part updates, not lights
    // or new per-shot meshes; they remain legible on the Canvas fallback too.
    const energyHeat = THREE.MathUtils.clamp(Number(state.heat) || 0, 0, 1);
    for (const { mat, resting } of energyMaterials) mat.emissiveIntensity = resting + recoil * 2.2 + energyHeat * .42 + (operation && action === 'cycle' ? Math.sin(p * PI) * .35 : 0);
    if (parts.thermalVents) { parts.thermalVents.scale.x = 1 + recoil * .32 + energyHeat * .15; parts.thermalVents.position.y += recoil * .018; }
    if (parts.plasmaCore) parts.plasmaCore.scale.setScalar(1 + recoil * .08);
    if (parts.resonatorRings) { parts.resonatorRings.position.z -= recoil * .024; parts.resonatorRings.rotation.z += recoil * .09; }
    if (parts.inductionCoils) parts.inductionCoils.position.z -= recoil * .008;
    if (parts.rearLens) parts.rearLens.visible = (pose.aiming || 0) < .82;
    const rawCondition = pose.condition ?? 100, normalizedCondition = rawCondition <= 1 ? rawCondition : rawCondition / 100;
    wear.opacity = THREE.MathUtils.lerp(.10, .72, 1 - THREE.MathUtils.clamp(normalizedCondition, 0, 1));
    group.userData.jammed = !!state.jammed;
    if (operation) { operationPresentation.action = action; operationPresentation.progress = p; operationPresentation.phase = operation.phase; operationPresentation.mechanism = mechanism; }
    group.userData.operation = operation ? operationPresentation : null;
  }

  function dispose() {
    if (disposed) return; disposed = true;
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
    group.removeFromParent(); group.clear();
  }
  const adsOffset = new THREE.Vector3(-sightOffsetX, -sightHeight, pistol ? -.42 : scoped ? -.30 : -.29);
  return { group, muzzle, parts, sightHeight, sightOffsetX, adsOffset, scoped, pistol, barrelLength, bounds, update, dispose };
}

// Independent view object: the firearm can lower while the binoculars rise.
// Place group at suggestedPosition in the view scene, then supply raise 0..1.
export function createBinocularModel() {
  const group = new THREE.Group(), assembly = new THREE.Group();
  group.name = 'DownSight/binoculars'; assembly.name = 'binocular assembly'; group.add(assembly);
  let disposed = false;
  const put = (geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
    const mesh = new THREE.Mesh(geometry, material(mat)); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.rotation.x = rx; assembly.add(mesh); return mesh;
  };
  for (const side of [-1, 1]) {
    const x = side * .055;
    put(geoCylinder(.029, .034, .14, 16), 'olive', x, 0, -.06, 1, 1, 1, PI / 2);
    put(geoCylinder(.035, .035, .019, 16), 'rubber', x, 0, -.13, 1, 1, 1, PI / 2);
    put(geoCylinder(.024, .026, .035, 16), 'black', x, 0, .025, 1, 1, 1, PI / 2);
    put(cached('binocularLens', () => new THREE.CircleGeometry(.021, 20)), 'lens', x, 0, .044);
    put(geoSphere(), 'glove', side * .091, -.018, -.019, .028, .038, .045);
    for (let i = 0; i < 3; i++) put(geoCylinder(.007, .008, .055, 8), 'glovePanel', side * .074, -.026 + i * .014, -.053, 1, 1, 1, PI / 2);
    const arm = put(geoCylinder(.032, .044, .24, 10), 'sleeve', side * .136, -.12, .10);
    arm.rotation.set(-.64, 0, -side * .35);
  }
  put(geoBox(), 'black', 0, .007, -.046, .075, .024, .039);
  put(geoCylinder(.015, .015, .042, 12), 'rubber', 0, .025, -.045, 1, 1, 1, PI / 2);
  function update(dt, { raise = 0 } = {}) {
    if (disposed) return;
    const p = THREE.MathUtils.clamp(Number(raise) || 0, 0, 1), u = p * p * (3 - 2 * p);
    assembly.position.set(0, -.38 * (1 - u), .10 * (1 - u)); assembly.rotation.x = -.35 * (1 - u);
    group.visible = p > .001; group.userData.raise = p;
  }
  update(0, { raise: 0 });
  return { group, suggestedPosition: new THREE.Vector3(0, -.055, -.28), update, dispose() { if (disposed) return; disposed = true; group.removeFromParent(); group.clear(); } };
}
