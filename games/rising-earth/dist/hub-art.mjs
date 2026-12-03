import * as THREE from './vendor/three.module.js';

// Human-scale props establish what each place is for. Most pieces share one
// vertex-color surface and are merged by world.mjs after all hubs are built.
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const P = {
  cream: 0xf1ead1, white: 0xe0e8df, teal: 0x397f8c, blue: 0x377496,
  dark: 0x263e4a, ink: 0x182d38, steel: 0x8caaae, silver: 0xb9c5b8,
  orange: 0xf09038, yellow: 0xe5c66b, red: 0xbc5e4d, green: 0x81ad77,
  mint: 0x89e8c3, wood: 0xa58257, woodLight: 0xc1a272, woodDark: 0x71583c,
  shell: 0x976941, skin: 0x8aa36a, rice: 0xfff4db,
};

const LABELS = [
  'CAPSULE FIELD LAB', 'BULMA’S WORKBENCH', 'FLIGHT CHECK  //  READY',
  'TURTLE SCHOOL', 'EAT WELL. TRAIN WELL.', 'TURTLE COAST',
  'CAPSULE EXPEDITION', 'SAMPLE LOG  //  NAMEK',
];

export const HUB_CLEARINGS = Object.freeze({
  earth: [{x: 79, z: 35, r: 19}, {x: 5, z: 34, r: 10}, {x: -8, z: 65, r: 12}, {x: -9, z: 84, r: 9}],
  namek: [{x: -6, z: 70, r: 11}, {x: 8, z: 77, r: 9}],
  kaio: [],
});

export function isHubClearing(worldId, x, z, padding = 0) {
  return (HUB_CLEARINGS[worldId] || []).some(p => Math.hypot(x - p.x, z - p.z) < p.r + padding);
}

export function createHubArt(parent, {worldId, getHeight, colliders, gradientMap, protectedAreas = []}) {
  if (worldId === 'kaio') return {details: [], update() {}};
  const root = new THREE.Group(); root.name = `hub-art:${worldId}`; parent.add(root);
  const surface = new THREE.MeshToonMaterial({color: 0xffffff, vertexColors: true, gradientMap});
  surface.name = 'hub-surfaces';
  const luminous = new THREE.MeshBasicMaterial({color: 0xffffff, vertexColors: true}); luminous.name = 'hub-displays';
  const reusable = {
    box: new THREE.BoxGeometry(1, 1, 1),
    sphere: new THREE.SphereGeometry(1, 12, 8),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    circle: new THREE.CircleGeometry(1, 24),
  };
  const details = [], animated = [], color = new THREE.Color();
  let labelMaterial = null, authoredParts = 0;

  function tint(geometry, value) {
    const colors = new Float32Array(geometry.attributes.position.count * 3); color.set(value);
    for (let i = 0; i < colors.length; i += 3) {colors[i] = color.r; colors[i + 1] = color.g; colors[i + 2] = color.b;}
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)); return geometry;
  }
  function inward(geometry) {
    const result = geometry.clone(), index = result.index, normal = result.attributes.normal;
    if (index) for (let i = 0; i < index.count; i += 3) {const b = index.getX(i + 1); index.setX(i + 1, index.getX(i + 2)); index.setX(i + 2, b);}
    else {
      for (const attribute of Object.values(result.attributes)) for (let i = 0; i < attribute.count; i += 3) {
        const width = attribute.itemSize;
        for (let j = 0; j < width; j++) {const b = attribute.array[(i + 1) * width + j]; attribute.array[(i + 1) * width + j] = attribute.array[(i + 2) * width + j]; attribute.array[(i + 2) * width + j] = b;}
      }
    }
    if (normal) for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    return result;
  }
  function part(g, geometry, value, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, glow = false) {
    const m = new THREE.Mesh(tint(geometry, value), glow ? luminous : surface);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = !glow; m.receiveShadow = !glow;
    g.add(m); authoredParts++; return m;
  }
  const box = (g, value, x, y, z, sx, sy, sz, glow = false) => part(g, reusable.box.clone(), value, x, y, z, sx, sy, sz, glow);
  const ball = (g, value, x, y, z, sx, sy = sx, sz = sx, glow = false) => part(g, reusable.sphere.clone(), value, x, y, z, sx, sy, sz, glow);
  const cylinder = (g, value, x, y, z, r, h, glow = false) => part(g, reusable.cylinder.clone(), value, x, y, z, r, h, r, glow);
  function ring(g, value, x, y, z, radius, thickness, rx = 0, ry = 0, rz = 0, glow = false) {
    const m = part(g, new THREE.TorusGeometry(radius, thickness, 5, 24), value, x, y, z, 1, 1, 1, glow);
    m.rotation.set(rx, ry, rz); return m;
  }
  function bar(g, value, a, b, radius = .045) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), delta = to.clone().sub(from);
    const m = cylinder(g, value, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, radius, delta.length());
    m.quaternion.setFromUnitVectors(UP, delta.normalize()); return m;
  }
  function cable(g, points, radius = .035, value = P.ink) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return part(g, new THREE.TubeGeometry(path, Math.max(8, points.length * 3), radius, 5, false), value);
  }
  function origin(g, x, z, name, ry = 0) {
    const o = new THREE.Group(); o.name = name; o.position.set(x, getHeight(x, z), z); o.rotation.y = ry; g.add(o); return o;
  }
  function feature(hub, id, name, x, z, radius, top = 0, kind = 'equipment') {
    const item = {id, name, x, z, radius, kind}; hub.features.push(item);
    if (top > 0 && !protectedAreas.some(p => Math.hypot(x - p.x, z - p.z) < radius + (p.r || 2.3))) {
      const collider = {x, z, r: radius, height: getHeight(x, z) + top, kind: 'hub', hubId: hub.id, featureId: id};
      colliders.push(collider); item.collider = collider;
    }
    return item;
  }
  function hub(id, name, x, z) {
    const detail = {id, name, world: worldId, x, z, features: [], partStart: authoredParts}; details.push(detail); return detail;
  }
  function label(g, row, x, y, z, width, height, ry = 0) {
    if (!labelMaterial) {
      const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
      const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < LABELS.length; i++) {
        ctx.fillStyle = i >= 3 && i <= 5 ? '#b96635' : '#284f5b'; ctx.fillRect(0, i * 64, 1024, 64);
        ctx.fillStyle = '#f5ebcc'; ctx.font = 'bold 37px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(LABELS[i], 512, i * 64 + 33);
      }
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      labelMaterial = new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide}); labelMaterial.name = 'hub-sign-atlas';
    }
    const holder = new THREE.Group(); holder.userData.noBatch = true; holder.name = 'hub-sign'; g.add(holder);
    const geometry = new THREE.PlaneGeometry(width, height), uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (7 - row + uv.getY(i)) / 8);
    const sign = new THREE.Mesh(geometry, labelMaterial); sign.position.set(x, y, z); sign.rotation.y = ry; holder.add(sign); return sign;
  }
  function capsule(g, x, y, z, accent = P.orange, rotation = 0) {
    const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.set(0, rotation, Math.PI / 2); g.add(o);
    cylinder(o, P.cream, 0, 0, 0, .075, .27);
    ball(o, accent, 0, .14, 0, .076, .055, .076); ball(o, P.white, 0, -.14, 0, .076, .055, .076);
    cylinder(o, P.dark, 0, 0, 0, .078, .025); box(o, P.ink, .076, -.045, 0, .006, .07, .04);
  }
  function radar(g, x, y, z, size = 1) {
    const o = new THREE.Group(); o.position.set(x, y, z); o.scale.setScalar(size); o.rotation.x = -.19; g.add(o);
    cylinder(o, P.silver, 0, 0, 0, .31, .10);
    cylinder(o, P.dark, 0, .055, 0, .27, .015);
    for (const r of [.085, .17, .25]) ring(o, P.green, 0, .068, 0, r, .006, -Math.PI / 2, 0, 0, true);
    for (const a of [0, Math.PI / 2]) {const line = box(o, P.green, 0, .073, 0, .49, .008, .008, true); line.rotation.y = a;}
    cylinder(o, P.yellow, .29, 0, 0, .05, .08); ball(o, P.yellow, -.1, .08, .13, .022, .009, .022, true);
    const dot = ball(o, P.mint, .12, .083, -.09, .027, .012, .027, true);
    const animationRoot = new THREE.Group(); animationRoot.userData.noBatch = true; o.add(animationRoot); animationRoot.attach(dot);
    animated.push(t => {const pulse = .77 + Math.sin(t * 2.8) * .2; dot.scale.set(.027 * pulse, .012 * pulse, .027 * pulse);});
  }
  function toolBench(g, {monitor = true, samples = false} = {}) {
    box(g, P.steel, 0, .98, 0, 3.2, .16, 1.28);
    box(g, P.dark, 0, 1.075, 0, 3.06, .025, 1.12);
    box(g, P.yellow, 0, .99, .65, 3.2, .07, .025);
    for (const x of [-1.35, 1.35]) for (const z of [-.46, .46]) box(g, P.steel, x, .49, z, .10, .98, .10);
    box(g, P.blue, 0, .42, -.07, 2.85, .12, 1.0);
    for (let i = 0; i < 3; i++) {box(g, P.cream, -.92 + i * .88, .64, -.06, .72, .34, .74); box(g, P.dark, -.92 + i * .88, .68, .32, .22, .045, .03);}
    box(g, P.silver, -.85, 1.10, .14, 1.0, .055, .62);
    for (let i = 0; i < 5; i++) capsule(g, -1.19 + i * .17, 1.19, .14, [P.orange, P.teal, P.green, P.red, P.yellow][i], .08);
    radar(g, .39, 1.18, .28, .84);
    // Two tiny tools and a screw tray read as a working bench up close.
    bar(g, P.silver, [.92, 1.12, .35], [1.35, 1.12, .18], .025);
    ring(g, P.silver, 1.38, 1.12, .17, .065, .022, Math.PI / 2);
    bar(g, P.red, [1.1, 1.14, -.06], [1.4, 1.14, .0], .036);
    bar(g, P.silver, [1.4, 1.14, .0], [1.58, 1.14, .04], .012);
    if (monitor) {
      box(g, P.steel, .5, 1.29, -.37, .43, .06, .36); cylinder(g, P.steel, .5, 1.53, -.44, .065, .46);
      const screen = new THREE.Group(); screen.position.set(.5, 1.84, -.42); screen.rotation.x = -.12; g.add(screen);
      box(screen, P.cream, 0, 0, 0, 1.28, .79, .14); box(screen, P.ink, 0, .015, .078, 1.08, .57, .012);
      for (let i = 0; i < 4; i++) box(screen, P.mint, -.30 + (i % 2) * .04, .18 - i * .105, .087, .50 + i * .06, .018, .006, true);
      for (let i = 0; i < 3; i++) box(screen, [P.red, P.yellow, P.mint][i], .37, .15 - i * .12, .089, .07, .07, .007, true);
      for (const x of [-.42, -.30, -.18]) ball(screen, P.teal, x, -.33, .086, .025, .025, .01);
      const pulse = box(screen, P.mint, .42, -.33, .088, .13, .025, .008, true);
      const dynamic = new THREE.Group(); dynamic.userData.noBatch = true; screen.add(dynamic); dynamic.attach(pulse);
      animated.push(t => {pulse.visible = Math.sin(t * 1.7) > -.82;});
    }
    if (samples) for (let i = 0; i < 3; i++) {cylinder(g, P.cream, -.80 + i * .3, 1.32, -.32, .09, .33); cylinder(g, [P.green, P.teal, P.red][i], -.80 + i * .3, 1.50, -.32, .10, .05);}
  }
  function rack(g) {
    for (const x of [-1.1, 1.1]) for (const z of [-.4, .4]) box(g, P.steel, x, 1.15, z, .09, 2.3, .09);
    for (const y of [.12, .92, 1.72]) {
      box(g, P.steel, 0, y, 0, 2.35, .09, 1.02);
      for (let i = 0; i < 3; i++) {const xx = -.75 + i * .74; box(g, y > 1 ? P.cream : P.blue, xx, y + .27, 0, .58, .45, .69); box(g, P.dark, xx, y + .29, .355, .25, .055, .018);}
    }
  }
  function canopy(g, width, depth, height, accent = P.teal) {
    for (const x of [-width / 2, width / 2]) for (const z of [-depth / 2, depth / 2]) cylinder(g, P.steel, x, height / 2, z, .045, height);
    const geometry = new THREE.PlaneGeometry(width + .22, depth + .22, 6, 4); geometry.rotateX(-Math.PI / 2);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height + .12 + Math.cos(p.getX(i) / width * Math.PI) * .32 + Math.sin(p.getZ(i) * 1.7) * .035);
    geometry.computeVertexNormals(); part(g, geometry, accent);
    const underside = inward(geometry); const undersidePosition = underside.attributes.position;
    for (let i = 0; i < undersidePosition.count; i++) undersidePosition.setY(i, undersidePosition.getY(i) - .025);
    part(g, underside, P.cream);
    box(g, P.cream, 0, height + .09, depth / 2 + .105, width + .2, .22, .055);
    for (const z of [-depth / 2, depth / 2]) bar(g, P.steel, [-width / 2, height, z], [width / 2, height, z]);
  }
  function capsuleWorkshop() {
    const h = hub('capsule-workshop', 'Bulma’s outdoor workshop', 79.4, 36.3);
    const bench = origin(root, 79.4, 36.3, 'bulma-workbench', -.12); toolBench(bench);
    feature(h, 'bulma-workbench', 'Radar and capsule workbench', 79.4, 36.3, 1.78, 2.3);
    const awning = origin(root, 80.4, 37.4, 'capsule-workshop-awning'); canopy(awning, 7.8, 5.1, 3.8);
    for (const x of [76.5, 84.3]) for (const z of [34.85, 39.95]) feature(h, `workshop-pole-${x}-${z}`, 'Workshop canopy pole', x, z, .10, 3.8);
    label(awning, 0, 0, 3.61, 2.70, 6.6, .43);
    label(bench, 1, 0, .77, .674, 2.6, .24);
    const supplies = origin(root, 84.0, 35.8, 'capsule-supply-rack', -.15); rack(supplies); feature(h, 'capsule-supplies', 'Supply rack', 84.0, 35.8, 1.35, 2.35);
    const cart = origin(root, 82.7, 41.0, 'diagnostic-cart', .18);
    box(cart, P.blue, 0, .7, 0, 1.5, 1.0, .8); box(cart, P.white, 0, 1.22, 0, 1.64, .12, .94);
    for (const x of [-.58, .58]) for (const z of [-.3, .3]) {const wheel = cylinder(cart, P.ink, x, .19, z, .15, .08); wheel.rotation.x = Math.PI / 2;}
    for (let i = 0; i < 3; i++) {box(cart, P.steel, 0, .47 + i * .25, .42, 1.30, .21, .02); box(cart, P.ink, 0, .48 + i * .25, .44, .35, .04, .025);}
    capsule(cart, -.35, 1.36, 0, P.mint); feature(h, 'diagnostic-cart', 'Wheeled diagnostic cart', 82.7, 41.0, .94, 1.43);
    // Ground-level service leads stay visually legible without blocking feet.
    cable(root, [[80.4, getHeight(80.4, 35) + .09, 35], [83.1, getHeight(83.1, 33) + .07, 33], [86.9, getHeight(86.9, 31) + .07, 31], [89.2, getHeight(89.2, 28) + .15, 28]], .045, P.ink);
    cable(root, [[82.9, getHeight(82.9, 41) + .12, 41], [85.1, getHeight(85.1, 38) + .07, 38], [86.0, getHeight(86, 34) + .07, 34], [88.0, getHeight(88, 29) + .15, 29]], .026, P.yellow);
    feature(h, 'service-cables', 'Shuttle diagnostic leads', 85, 33, 0, 0, 'detail');
    shuttleDetail(h, 90, 24, false);
  }
  function shuttleDetail(h, x, z, expedition) {
    const g = origin(root, x, z, expedition ? 'namek-expedition-shuttle' : 'capsule-shuttle-detail', -.35);
    if (expedition) {
      cylinder(g, P.steel, 0, .22, 0, 3.1, .28);
      ball(g, P.cream, 0, 2.55, 0, 2.75, 2.95, 2.75);
      ball(g, P.blue, 0, 3.0, 2.40, 1.02, .91, .16); ring(g, P.steel, 0, 3.0, 2.45, 1.04, .13);
      cylinder(g, P.teal, 0, 5.45, 0, .52, .25);
      feature(h, 'expedition-shuttle', 'Capsule expedition shuttle', x, z, 2.9, 5.8);
    }
    const bodyRadius = expedition ? 2.75 : 3.1;
    for (const sign of [-1, 1]) {
      bar(g, P.steel, [sign * bodyRadius * .75, 1.3, .1], [sign * (bodyRadius + .45), .18, .7], .12);
      box(g, P.dark, sign * (bodyRadius + .45), .12, .7, .95, .19, 1.2);
      for (let i = 0; i < 5; i++) box(g, P.dark, sign * bodyRadius * .78, 1.15 + i * .16, 1.8, .55, .045, .08);
    }
    for (const angle of [-2.15, 0, 2.15]) {
      const ex = Math.sin(angle) * bodyRadius * .66, ez = Math.cos(angle) * bodyRadius * .66;
      cylinder(g, P.dark, ex, .5, ez, .36, .65); cylinder(g, P.teal, ex, .17, ez, .28, .07);
    }
    const ramp = box(g, P.steel, 0, .33, bodyRadius + 1.05, 1.7, .10, 2.5); ramp.rotation.x = -.20;
    for (let i = 0; i < 7; i++) box(g, i % 2 ? P.yellow : P.dark, 0, .09 + i * .075, bodyRadius + 2.0 - i * .30, 1.55, .035, .06);
    for (const sign of [-1, 1]) bar(g, P.steel, [sign * 1.03, .2, bodyRadius + 2.2], [sign * 1.03, 1.1, bodyRadius - .1], .035);
    label(g, 2, 0, 1.18, bodyRadius + .12, 2.2, .23);
    feature(h, 'shuttle-service-detail', 'Landing struts, ramp and flight checklist', x, z + bodyRadius + 1, 0, 0, 'detail');
  }
  function trainingCamp() {
    const h = hub('turtle-training-camp', 'Turtle School training camp', 6, 38);
    const rack = origin(root, 5.3, 29.2, 'turtle-weight-rack', -.12);
    box(rack, P.woodDark, 0, .9, 0, 3.7, .12, .70);
    for (const x of [-1.62, 1.62]) {box(rack, P.wood, x, .52, 0, .13, 1.04, .85); bar(rack, P.woodDark, [x, .2, -.4], [x, .9, .3], .06);}
    for (let i = 0; i < 4; i++) {
      const x = -1.24 + i * .82; bar(rack, P.steel, [x - .28, 1.10, 0], [x + .28, 1.10, 0], .04);
      for (const sign of [-1, 1]) {const weight = cylinder(rack, P.dark, x + sign * .25, 1.1, 0, .20 + i * .025, .10); weight.rotation.z = Math.PI / 2;}
    }
    feature(h, 'weights', 'Strength-training weight rack', 5.3, 29.2, 1.9, 1.45);
    const shells = origin(root, 4.1, 33.9, 'turtle-shell-rack', -.12);
    for (const x of [-1.2, 1.2]) cylinder(shells, P.wood, x, 1.10, 0, .08, 2.2);
    bar(shells, P.wood, [-1.45, 2.2, 0], [1.45, 2.2, 0], .08);
    for (const x of [-.72, .72]) {
      ball(shells, P.shell, x, 1.28, .12, .55, .71, .24); ring(shells, P.woodLight, x, 1.28, .32, .48, .028); bar(shells, P.cream, [x, 1.91, .02], [x, 2.17, 0], .027);
      for (const a of [-.4, .4]) bar(shells, P.woodDark, [x + a, .88, .32], [x + a * .65, 1.7, .32], .016);
    }
    feature(h, 'weighted-shells', 'Weighted Turtle School shells', 4.1, 33.9, 1.45, 2.3);
    const sandbag = origin(root, 8.2, 21.8, 'conditioning-bag');
    for (const x of [-.8, .8]) bar(sandbag, P.wood, [x, 0, -.5], [x, 2.7, 0], .09);
    bar(sandbag, P.wood, [-1, 2.7, 0], [1, 2.7, 0], .10); bar(sandbag, P.cream, [0, 2.7, 0], [0, 2.1, 0], .025);
    cylinder(sandbag, P.red, 0, 1.45, 0, .38, 1.25); ball(sandbag, P.red, 0, .82, 0, .38, .15, .38); ring(sandbag, P.woodDark, 0, 1.94, 0, .39, .035, Math.PI / 2);
    feature(h, 'conditioning-bag', 'Conditioning bag', 8.2, 21.8, .98, 2.85);
    for (const [x, z, ry] of [[8.4, 38.2, -.25], [37.3, 27.4, -.25]]) {
      const g = origin(root, x, z, 'turtle-school-banner', ry); cylinder(g, P.woodDark, 0, 2.0, 0, .075, 4.0); bar(g, P.wood, [-.15, 3.8, 0], [1.7, 3.8, 0], .045);
      box(g, P.orange, .8, 2.9, 0, 1.6, 1.75, .035); box(g, P.cream, .8, 2.86, .024, 1.35, 1.4, .015);
      // A geometric school emblem also survives compatibility texture limits.
      ring(g, P.dark, .8, 2.91, .05, .40, .045); bar(g, P.dark, [.55, 3.0, .06], [1.05, 3.0, .06], .022); bar(g, P.dark, [.8, 3.2, .06], [.8, 2.65, .06], .025);
      label(g, 3, .8, 2.25, .055, 1.30, .18); feature(h, `banner-${x}`, 'Turtle School banner', x, z, .18, 4.05);
    }
    const rest = origin(root, -10.1, 63.0, 'kame-meal-table', -.08);
    box(rest, P.woodLight, 0, .95, 0, 3.8, .14, 1.45);
    for (const x of [-1.5, 1.5]) for (const z of [-.5, .5]) box(rest, P.wood, x, .45, z, .12, .9, .12);
    for (const z of [-1.15, 1.15]) {
      box(rest, P.woodLight, 0, .47, z, 3.6, .12, .38);
      for (const x of [-1.35, 1.35]) box(rest, P.wood, x, .22, z, .14, .45, .28);
    }
    for (const x of [-1.1, 0, 1.1]) {
      ball(rest, P.cream, x, 1.10, .15, .29, .13, .29); ball(rest, P.rice, x, 1.20, .15, .23, .09, .23);
      ball(rest, P.green, x + .06, 1.27, .1, .045, .018, .08);
      for (const dz of [-.07, 0]) bar(rest, P.woodDark, [x - .38, 1.06, -.35 + dz], [x + .29, 1.06, -.24 + dz], .012);
      cylinder(rest, P.teal, x + .38, 1.14, .31, .095, .20);
    }
    ball(rest, P.red, 1.47, 1.22, -.30, .23, .22, .20); bar(rest, P.red, [1.58, 1.28, -.30], [1.79, 1.38, -.30], .055); ring(rest, P.woodDark, 1.32, 1.25, -.30, .16, .025, 0, Math.PI / 2);
    label(rest, 4, 0, .70, .76, 2.7, .24); feature(h, 'meal-table', 'Meal and rest table', -10.1, 63.0, 2.05, 1.3);
    turtle(h, -1.1, 65.7);
    coast(h);
  }
  function turtle(h, x, z) {
    const g = origin(root, x, z, 'turtle-at-rest', -.45);
    ball(g, P.shell, 0, .45, 0, 1.05, .58, 1.32); ball(g, P.woodLight, 0, .26, 0, 1.08, .16, 1.34);
    ring(g, P.woodDark, 0, .93, 0, .56, .025, -Math.PI / 2);
    for (const a of [-1.9, -.8, .8, 1.9]) bar(g, P.woodDark, [Math.sin(a) * .45, .92, Math.cos(a) * .52], [Math.sin(a) * .90, .62, Math.cos(a) * 1.13], .018);
    for (const sign of [-1, 1]) for (const zz of [-.8, .8]) {
      const foot = ball(g, P.skin, sign * .83, .18, zz, .52, .12, .26); foot.rotation.y = sign * (zz > 0 ? -.55 : .45);
      for (let k = 0; k < 3; k++) ball(g, P.cream, sign * 1.23, .17, zz + (k - 1) * .12, .06, .025, .035);
    }
    ball(g, P.skin, 0, .34, 1.33, .28, .23, .45); ball(g, P.skin, 0, .50, 1.68, .40, .29, .40);
    for (const sign of [-1, 1]) {ball(g, P.cream, sign * .25, .66, 1.88, .11, .10, .055); ball(g, P.ink, sign * .25, .66, 1.93, .042, .055, .012);}
    bar(g, P.woodDark, [-.15, .39, 1.98], [.15, .39, 1.98], .012); ball(g, P.skin, 0, .18, -1.35, .08, .07, .28);
    feature(h, 'turtle', 'Turtle resting beside the meal table', x, z, 1.30, .95, 'companion');
  }
  function coast(h) {
    const g = origin(root, -9, 84.5, 'turtle-coast-boat', -.2);
    const hull = new THREE.SphereGeometry(1, 20, 8, 0, TAU, Math.PI / 2, Math.PI / 2);
    part(g, hull, P.blue, 0, .48, 0, 2.5, .58, .85);
    part(g, inward(hull), P.woodLight, 0, .48, 0, 2.43, .51, .78);
    const lip = ring(g, P.woodLight, 0, .48, 0, 1, .045, -Math.PI / 2); lip.scale.set(2.5, .85, 1);
    for (const x of [-1.2, .1, 1.2]) box(g, P.woodLight, x, .37, 0, .3, .12, 1.28);
    bar(g, P.wood, [-1.7, .70, -.7], [1.6, .70, .68], .045); const paddle = box(g, P.woodLight, 1.88, .70, .79, .7, .07, .22); paddle.rotation.y = -.4;
    feature(h, 'coastal-boat', 'Beached rowboat and oar', -9, 84.5, 2.15, .85);
    const sign = origin(root, 0, 80.2, 'coast-sign', -.22); cylinder(sign, P.wood, 0, .88, 0, .065, 1.76); box(sign, P.woodLight, 0, 1.63, 0, 2.1, .55, .12); label(sign, 5, 0, 1.63, .071, 1.91, .38);
    feature(h, 'coast-sign', 'Turtle Coast sign', 0, 80.2, .16, 1.95);
    for (let i = 0; i < 6; i++) {const x = -15.5 + i * .47, z = 80 + (i % 2) * .2;const shell = origin(root, x, z, 'coastal-shell');ball(shell, i % 2 ? P.cream : P.red, 0, .035, 0, .13, .055, .11);}
  }
  function namekCamp() {
    const h = hub('namek-science-camp', 'Capsule expedition field camp', -5, 70);
    const laboratory = origin(root, -4.8, 69.8, 'namek-field-workbench', .34); toolBench(laboratory, {samples: true});
    feature(h, 'namek-workbench', 'Planetary sample and radar bench', -4.8, 69.8, 1.78, 2.3);
    const shade = origin(root, -6.2, 70.6, 'namek-laboratory-canopy', .15); canopy(shade, 6.6, 4.0, 3.45, P.red);
    label(shade, 6, 0, 3.27, 2.12, 5.7, .39);
    const supply = origin(root, -10.2, 68.0, 'namek-sample-rack', .30); rack(supply); feature(h, 'namek-supply-rack', 'Expedition sample rack', -10.2, 68.0, 1.35, 2.35);
    label(laboratory, 7, 0, .77, .674, 2.5, .24);
    const sensor = origin(root, -11.3, 75.3, 'namek-survey-sensor');
    for (let i = 0; i < 3; i++) {const a = i / 3 * TAU;bar(sensor, P.steel, [Math.sin(a) * .9, 0, Math.cos(a) * .9], [0, 1.8, 0], .045);}
    cylinder(sensor, P.steel, 0, 2.35, 0, .045, 1.1); ball(sensor, P.cream, 0, 2.4, 0, .30, .22, .30);
    const dish = part(sensor, new THREE.SphereGeometry(.64, 16, 8, 0, TAU, 0, Math.PI / 2), P.white, 0, 2.83, 0, 1, .48, 1); dish.rotation.z = .48;
    feature(h, 'survey-sensor', 'Three-sun survey instrument', -11.3, 75.3, .94, 3.25);
    cable(root, [[-10.2, getHeight(-10.2, 68) + .07, 68], [-8.6, getHeight(-8.6, 71) + .07, 71], [-10.4, getHeight(-10.4, 74) + .07, 74], [-11.3, getHeight(-11.3, 75.3) + .12, 75.3]], .029);
    shuttleDetail(h, 8.4, 77.0, true);
    const cot = origin(root, -5.0, 75.1, 'expedition-rest-cot', .2);
    box(cot, P.steel, 0, .42, 0, 2.2, .07, .8); box(cot, P.green, 0, .49, 0, 2.05, .08, .74); box(cot, P.cream, -.74, .58, 0, .4, .11, .65);
    for (const x of [-.88, .88]) for (const z of [-.3, .3]) bar(cot, P.steel, [x, .02, z], [x, .4, z], .035);
    feature(h, 'expedition-cot', 'Expedition rest cot', -5, 75.1, 1.2, .68);
  }

  if (worldId === 'earth') {capsuleWorkshop(); trainingCamp();}
  if (worldId === 'namek') namekCamp();
  for (const geometry of Object.values(reusable)) geometry.dispose();
  for (let i = 0; i < details.length; i++) details[i].authoredParts = (details[i + 1]?.partStart ?? authoredParts) - details[i].partStart;
  for (const detail of details) delete detail.partStart;
  return {details, update(_dt, time) {for (const fn of animated) fn(time);}};
}
