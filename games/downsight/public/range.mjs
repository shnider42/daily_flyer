import * as THREE from './vendor/three.module.js';
import {getTargetDefinition,createTargetDamage,resolveTargetImpact,applyTargetDamage,pointInTargetHole} from './target-response.mjs';
import {getShotVisualProfile,getMaterialVisualProfile} from './visual-profiles.mjs';

// The range is intentionally self-contained: all scenery, material detail and
// target damage are generated locally, with no asset/CDN dependencies.
const TAU = Math.PI * 2;
export const TARGET_FACE_DEPTH = Object.freeze({ paper: .035, steel: .024 });
export const TARGET_MOTION_LIMITS = Object.freeze({swing:.62,twist:.34,chatter:.065,swingSpeed:3.8,twistSpeed:3.2,chatterSpeed:6});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function randomGenerator(seed = 50491) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
}
function canvasTexture(width, height, draw, repeat) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...repeat); }
  return { canvas, ctx, texture };
}
function joinGeometry(items) {
  let count = 0; for (const item of items) count += item.geometry.index ? item.geometry.index.count : item.geometry.attributes.position.count;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let cursor = 0;
  for (const { geometry, matrix } of items) {
    const pos = geometry.attributes.position, norm = geometry.attributes.normal, tex = geometry.attributes.uv, index = geometry.index;
    nm.getNormalMatrix(matrix);
    const size = index ? index.count : pos.count;
    for (let i = 0; i < size; i++) {
      const j = index ? index.getX(i) : i;
      p.fromBufferAttribute(pos, j).applyMatrix4(matrix); n.fromBufferAttribute(norm, j).applyMatrix3(nm).normalize();
      position.set([p.x, p.y, p.z], cursor * 3); normal.set([n.x, n.y, n.z], cursor * 3);
      uv.set(tex ? [tex.getX(j), tex.getY(j)] : [0, 0], cursor * 2); cursor++;
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(position, 3));
  result.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  result.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); result.computeBoundingSphere();
  return result;
}

export function createRange(scene, { quality = 'auto' } = {}) {
  const root = new THREE.Group(); root.name = 'DownSight range'; scene.add(root);
  const rng = randomGenerator(), resources = new Set(), textures = new Set(), events = [], targets = [];
  const staticBatches = new Map(), reusable = new Map(), dummy = new THREE.Object3D();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let distance = 50, targetType = 'paper', elapsed = 0, disposed = false, queuedRattles = 0;
  const targetOptions = {steelThickness:8,steelGrade:'hardened'};
  function track(resource) { resources.add(resource); return resource; }
  function material(options) { return track(new THREE.MeshStandardMaterial({ roughness: .9, ...options })); }
  function texture(width, height, draw, repeat) { const a = canvasTexture(width, height, draw, repeat); textures.add(a.texture); return a; }
  function geometry(key, make) { if (!reusable.has(key)) reusable.set(key, track(make())); return reusable.get(key); }
  const cube = geometry('cube', () => new THREE.BoxGeometry(1, 1, 1));
  const cylinder = geometry('cylinder', () => new THREE.CylinderGeometry(1, 1, 1, 12));
  const sphere = geometry('sphere', () => new THREE.SphereGeometry(1, 12, 9));
  function batch(geo, mat, position, scale = [1, 1, 1], rotation = [0, 0, 0]) {
    dummy.position.set(...position); dummy.scale.set(...scale); dummy.rotation.set(...rotation); dummy.updateMatrix();
    if (!staticBatches.has(mat)) staticBatches.set(mat, []);
    staticBatches.get(mat).push({ geometry: geo, matrix: dummy.matrix.clone() });
  }
  function box(mat, x, y, z, w, h, d, rot = [0, 0, 0]) { batch(cube, mat, [x, y, z], [w, h, d], rot); }
  function pole(mat, a, b, radius) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    q.setFromUnitVectors(up, delta.clone().normalize()); m4.compose(start.add(end).multiplyScalar(.5), q, new THREE.Vector3(radius, delta.length(), radius));
    if (!staticBatches.has(mat)) staticBatches.set(mat, []);
    staticBatches.get(mat).push({ geometry: cylinder, matrix: m4.clone() });
  }
  function mesh(geo, mat, parent = root, pos = [0, 0, 0], scale = [1, 1, 1]) {
    const item = new THREE.Mesh(geo, mat); item.position.set(...pos); item.scale.set(...scale); item.castShadow = true; item.receiveShadow = true; parent.add(item); return item;
  }
  function flushBatches() {
    for (const [mat, items] of staticBatches) {
      const g = track(joinGeometry(items)), object = new THREE.Mesh(g, mat); object.castShadow = true; object.receiveShadow = true; root.add(object);
    }
    staticBatches.clear();
  }
  function mergeLocalChildren(parent) {
    const batches = new Map();
    for (const child of [...parent.children]) {
      if (!child.isMesh || child.isInstancedMesh || Array.isArray(child.material)) continue;
      child.updateMatrix();
      if (!batches.has(child.material)) batches.set(child.material, []);
      batches.get(child.material).push({ geometry: child.geometry, matrix: child.matrix.clone() });
      parent.remove(child);
    }
    for (const [mat, items] of batches) mesh(track(joinGeometry(items)), mat, parent);
  }

  const woodTex = texture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#655044'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1900; i++) {
      const x = rng() * w, y = rng() * h;
      ctx.strokeStyle = rng() < .5 ? `rgba(26,18,12,${rng() * .16})` : `rgba(200,164,115,${rng() * .16})`;
      ctx.lineWidth = .3 + rng() * 2.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 10, y + 40, x - 8, y + 80, x + rng() * 8, y + 140); ctx.stroke();
    }
    for (let i = 0; i < 10; i++) { const x = rng() * w, y = rng() * h; ctx.strokeStyle = '#35292050'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 7, 22, .08, 0, TAU); ctx.stroke(); }
  });
  const groundTex = texture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#777660'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 28000; i++) { const a = rng(); ctx.fillStyle = a < .35 ? '#44503a35' : a < .7 ? '#a19c7550' : '#c0b59325'; const r = .6 + rng() * 2.4; ctx.fillRect(rng() * w, rng() * h, r, r); }
  }, [115, 115]);
  const gravelTex = texture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#aaa18f'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const shade = Math.floor(80 + rng() * 105); ctx.fillStyle = `rgba(${shade + 5},${shade},${shade - 12},.65)`; ctx.beginPath(); ctx.ellipse(rng() * w, rng() * h, .6 + rng() * 2.8, .4 + rng() * 1.5, rng() * 3, 0, TAU); ctx.fill(); }
  }, [12, 45]);
  const wood = material({ map: woodTex.texture, color: '#b8aa94' });
  const woodDark = material({ map: woodTex.texture, color: '#7c756b' });
  const woodFresh = material({ map: woodTex.texture, color: '#d5bf92' });
  const steel = material({ color: '#303b3a', roughness: .58, metalness: .65 });
  const dullSteel = material({ color: '#6c7774', roughness: .76, metalness: .35 });
  const brass = material({ color: '#a78a4b', roughness: .35, metalness: .72 });
  const concrete = material({ color: '#aaada4', roughness: 1 });
  const darkRubber = material({ color: '#202928', roughness: 1 });
  const sandbagMat = material({ color: '#9b9473', roughness: 1 });
  const orange = material({ color: '#bf5d30', roughness: .72 });
  const chalk = material({ color: '#d5d4c1', roughness: 1 });
  const earth = material({ color: '#807259', roughness: 1 });
  const grass = material({ color: '#6f7653', roughness: 1, side: THREE.DoubleSide });
  const trunk = material({ color: '#675649', roughness: 1 });
  const leaves = material({ color: '#597464', roughness: 1 });

  // Atmospheric lighting is cheap enough to keep in the baseline profile.
  const previousFog = scene.fog, previousBackground = scene.background;
  scene.fog = new THREE.Fog('#bcc4ba', 110, 850);
  scene.background = new THREE.Color('#a9bec3');
  const ambient = new THREE.HemisphereLight('#b6d1e2', '#867450', 2.0); root.add(ambient);
  const sun = new THREE.DirectionalLight('#ffdfaf', 3.15); sun.position.set(-50, 80, 60); sun.target.position.set(0, 0, -45); root.add(sun, sun.target);
  sun.castShadow = quality !== 'low'; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -36; sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -32; sun.shadow.camera.near = 1; sun.shadow.camera.far = 210;
  sun.shadow.bias = -.00015; sun.shadow.normalBias = .04;
  const skyMaterial = track(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sunDirection: { value: sun.position.clone().normalize() } },
    vertexShader: 'varying vec3 vDirection; void main(){vDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDirection; uniform vec3 sunDirection; void main(){vec3 d=normalize(vDirection); float h=max(d.y,0.); vec3 color=mix(vec3(.76,.80,.77),vec3(.25,.43,.56),pow(h,.65)); float s=max(dot(d,sunDirection),0.); color+=vec3(.50,.29,.10)*pow(s,12.); color+=vec3(1.,.70,.31)*pow(s,950.); gl_FragColor=vec4(color,1.);}`
  }));
  const sky = mesh(track(new THREE.SphereGeometry(1100, 32, 18)), skyMaterial); sky.castShadow = sky.receiveShadow = false;
  const ground = mesh(track(new THREE.PlaneGeometry(1800, 1800)), material({ map: groundTex.texture, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.035; ground.castShadow = false;
  const lane = mesh(track(new THREE.PlaneGeometry(30, 555)), material({ map: gravelTex.texture, color: '#b6b39f', roughness: 1 })); lane.rotation.x = -Math.PI / 2; lane.position.set(0, -.012, -267); lane.castShadow = false;
  box(concrete, 0, -.13, 3.9, 29, .25, 9.5);
  box(darkRubber, 0, .005, 1.25, 29, .018, .10);
  box(orange, 0, .007, 4.1, 29, .018, .06);

  // Five open timber bays: the foreground has useful depth in every direction.
  for (let bay = -2; bay <= 2; bay++) {
    const x = bay * 5;
    for (const side of [-1, 1]) {
      box(woodDark, x + side * 2.42, 1.78, 5.8, .24, 3.56, .24);
      box(woodDark, x + side * 2.42, 1.78, -.45, .24, 3.56, .24);
      pole(wood, [x + side * 2.42, 2.55, -.45], [x + side * 1.65, 3.48, -.45], .09);
      box(steel, x + side * 2.42, .18, -.45, .28, .35, .28);
      for (const z of [5.8, -.45]) {
        box(dullSteel, x + side * 2.42, 2.93, z - .13, .18, .25, .018);
        for (const y of [2.85, 3.0]) batch(cylinder, steel, [x + side * 2.42, y, z - .145], [.022, .025, .022], [Math.PI / 2, 0, 0]);
      }
    }
    box(woodDark, x, 3.5, -.45, 5, .23, .25);
    box(woodDark, x, 3.5, 5.8, 5, .23, .25);
    box(wood, x, 3.68, 2.68, .18, .22, 7.2);
    box(woodDark, x, 3.90, 2.55, 5.02, .10, 7.4, [-.035, 0, 0]);
    for (let slat = -2; slat <= 2; slat++) box(steel, x + slat, 3.975, 2.55, .035, .035, 7.4, [-.035, 0, 0]);
    // L-shaped benches and deliberately irregular equipment.
    box(concrete, x, .90, .80, 3.55, .15, 1.15);
    box(concrete, x - 1.3, .45, .80, .18, .85, .86); box(concrete, x + 1.3, .45, .80, .18, .85, .86);
    box(woodFresh, x, .99, .94, 3.25, .055, .82);
    box(darkRubber, x - .47, 1.024, .87, 1.28, .013, .62, [0, .04, 0]);
    batch(sphere, sandbagMat, [x - .6, 1.14, .62], [.31, .105, .20]);
    batch(sphere, sandbagMat, [x - .48, 1.21, .66], [.19, .07, .15]);
    box(darkRubber, x + 1.02, 1.09, 1.07, .53, .15, .37, [0, -.08, 0]);
    box(steel, x + 1.02, 1.178, 1.07, .50, .025, .34, [0, -.08, 0]);
    box(orange, x + 1.02, 1.195, 1.07, .13, .008, .22, [0, -.08, 0]);
    for (let n = 0; n < 16; n++) {
      const cx = x + .30 + rng() * .50, cz = 1.02 + rng() * .27;
      batch(cylinder, brass, [cx, 1.045, cz], [.007, .037, .007], [Math.PI / 2, 0, rng() * TAU]);
    }
    // Stools with metal legs and stitched seats.
    batch(cylinder, darkRubber, [x - 1.0, .61, 3.3], [.30, .09, .30]);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + .4; pole(steel, [x - 1 + Math.cos(a) * .17, .58, 3.3 + Math.sin(a) * .17], [x - 1 + Math.cos(a) * .27, .02, 3.3 + Math.sin(a) * .27], .026);
    }
    const label = texture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#d2d0b8'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#5a6154'; ctx.lineWidth = 8; ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = '#293b39'; ctx.textAlign = 'center'; ctx.font = 'bold 23px sans-serif'; ctx.fillText('SHOOTING BAY', w / 2, 35); ctx.font = 'bold 70px sans-serif'; ctx.fillText(String(bay + 3).padStart(2, '0'), w / 2, 105);
    });
    const sign = mesh(track(new THREE.PlaneGeometry(.65, .325)), material({ map: label.texture, side: THREE.DoubleSide }), root, [x + 2.0, 2.65, -.59]);
  }

  // Range boundaries, backstop and distance markers.
  for (let side = -1; side <= 1; side += 2) {
    for (let z = 2; z > -550; z -= 14) {
      box(woodDark, side * 16.4, .72, z, .13, 1.48, .13);
      box(wood, side * 16.4, 1.1, z - 7, .07, .10, 14.1);
      box(wood, side * 16.4, .55, z - 7, .07, .10, 14.1);
    }
  }
  const moundGeo = geometry('rounded-mound', () => new THREE.SphereGeometry(1, 32, 14));
  batch(moundGeo, earth, [0, -7, -562], [43, 23, 21]);
  const hillMat = material({ color: '#6b7b6c', roughness: 1 });
  for (const hill of [[-110, -20, -95, 80, 39, 125], [128, -20, -188, 96, 55, 160], [-175, -25, -375, 130, 74, 170], [210, -20, -520, 142, 90, 175], [-80, -15, -800, 270, 97, 160]]) batch(moundGeo, hillMat, hill.slice(0, 3), hill.slice(3));
  for (const meters of [10, 25, 50, 100, 200, 300, 500]) {
    const markerTex = texture(384, 192, (ctx, w, h) => {
      ctx.fillStyle = '#223c38'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#dad7bd'; ctx.lineWidth = 7; ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.textAlign = 'center'; ctx.fillStyle = '#e9e3c7'; ctx.font = 'bold 105px sans-serif'; ctx.fillText(`${meters}`, w / 2, 116); ctx.font = '24px sans-serif'; ctx.fillText('METERS', w / 2, 160);
    });
    const marker = mesh(track(new THREE.PlaneGeometry(1.45, .725)), material({ map: markerTex.texture, side: THREE.DoubleSide }), root, [-3.1, 1.2, -meters]);
    box(woodDark, -3.1, .58, -meters - .025, .09, 1.15, .09); marker.castShadow = false;
  }

  // Jagged conifer branches, trunks and grass are instanced, not per-tree draws.
  const treePositions = [], pineCount = quality === 'low' ? 100 : 180;
  for (let i = 0; i < pineCount; i++) {
    const side = i % 2 ? 1 : -1, z = 18 - rng() * 720, x = side * (23 + rng() * (z < -300 ? 210 : 100));
    treePositions.push([x, z, 5 + rng() * 10]);
  }
  const pineGeometry = (() => {
    const position = [];
    for (let layer = 0; layer < 5; layer++) {
      const bottom = .2 + layer * .14, top = .66 + layer * .087, radius = .30 * (1 - layer * .16);
      for (let seg = 0; seg < 12; seg++) {
        const a = seg / 12 * TAU + layer * .22, b = (seg + 1) / 12 * TAU + layer * .22, r1 = radius * (.8 + rng() * .3), r2 = radius * (.8 + rng() * .3);
        position.push(0, top, 0, Math.cos(a) * r1, bottom + rng() * .04, Math.sin(a) * r1, Math.cos(b) * r2, bottom + rng() * .04, Math.sin(b) * r2);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.computeVertexNormals(); return track(g);
  })();
  const pines = new THREE.InstancedMesh(pineGeometry, leaves, treePositions.length), trunks = new THREE.InstancedMesh(cylinder, trunk, treePositions.length);
  const c = new THREE.Color();
  treePositions.forEach(([x, z, h], i) => {
    dummy.position.set(x, 0, z); dummy.rotation.set(0, rng() * TAU, 0); dummy.scale.set(h, h, h); dummy.updateMatrix(); pines.setMatrixAt(i, dummy.matrix); c.setHSL(.36 + rng() * .06, .14 + rng() * .09, .24 + rng() * .14); pines.setColorAt(i, c);
    dummy.position.set(x, h * .24, z); dummy.scale.set(h * .032, h * .48, h * .032); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
  });
  pines.castShadow = true; pines.receiveShadow = true; trunks.castShadow = true; root.add(pines, trunks);
  const grassGeometry = (() => {
    const values = [];
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * .19, z = Math.sin(a) * .19; values.push(-x, 0, -z, x, 0, z, .03, .5 + i * .06, .03); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(values, 3)); g.computeVertexNormals(); return track(g);
  })();
  const grasses = new THREE.InstancedMesh(grassGeometry, grass, quality === 'low' ? 500 : 1600);
  for (let i = 0; i < grasses.count; i++) {
    const side = i % 2 ? 1 : -1, z = 12 - rng() * 340, x = side * (15.2 + rng() * 37), s = .4 + rng() * 1.5;
    dummy.position.set(x, 0, z); dummy.scale.set(s, s, s); dummy.rotation.set(0, rng() * TAU, 0); dummy.updateMatrix(); grasses.setMatrixAt(i, dummy.matrix); c.setHSL(.17 + rng() * .09, .20, .38 + rng() * .15); grasses.setColorAt(i, c);
  }
  grasses.castShadow = false; grasses.receiveShadow = true; root.add(grasses);
  const rock = geometry('rock', () => new THREE.IcosahedronGeometry(1, 1)), rocks = new THREE.InstancedMesh(rock, material({ color: '#969a8d' }), 92);
  for (let i = 0; i < rocks.count; i++) {
    const s = .2 + rng() * 1.3; dummy.position.set((i % 2 ? 1 : -1) * (17 + rng() * 34), s * .22, 10 - rng() * 500); dummy.rotation.set(rng(), rng() * TAU, rng()); dummy.scale.set(s, s * .7, s * 1.3); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = true; rocks.receiveShadow = true; root.add(rocks);

  // Rear office, noticeboard, gear rack and service vehicle reward freelook.
  box(woodDark, 7.4, 1.6, 12.4, 8, 3.2, 4.8);
  for (let line = 0; line < 14; line++) box(wood, 7.4, .16 + line * .22, 9.97, 8.03, .018, .028);
  box(steel, 7.4, 3.3, 12.4, 8.7, .17, 5.5, [0, 0, .035]);
  const glass = material({ color: '#73918e', metalness: .35, roughness: .2 });
  box(woodFresh, 5.5, 1.83, 9.9, 2.5, 1.50, .10); box(glass, 5.5, 1.83, 9.83, 2.27, 1.27, .08);
  box(woodDark, 5.5, 1.83, 9.75, .07, 1.29, .08); box(woodDark, 5.5, 1.83, 9.75, 2.29, .07, .08);
  box(wood, 9.9, 1.2, 9.88, 1.35, 2.45, .12); batch(sphere, brass, [10.32, 1.2, 9.78], [.035, .035, .035]);
  const officeTex = texture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#223c38'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#e4d9b4'; ctx.font = 'bold 115px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DOWNSIGHT', w / 2, 132); ctx.font = '32px sans-serif'; ctx.fillText('FIELD RANGE  /  EQUIPMENT & CLUBHOUSE', w / 2, 202);
  });
  const officeSign = mesh(track(new THREE.PlaneGeometry(5.6, 1.4)), material({ map: officeTex.texture, side: THREE.DoubleSide }), root, [7.4, 3.18, 9.65]); officeSign.rotation.y = Math.PI;
  for (let k = 0; k < 5; k++) {
    const x = -8 + k * .40; pole(woodDark, [x, .20, 6.8], [x, 1.60, 6.92], .045); pole(steel, [x, 1.55, 6.91], [x, 2.3, 6.97], .022);
  }
  box(wood, -7.2, .3, 6.95, 2.7, .13, .65); box(wood, -7.2, 1.35, 7.0, 2.7, .13, .20);
  batch(cylinder, steel, [-12.6, .5, 6.2], [.32, 1, .32]); batch(cylinder, dullSteel, [-12.6, 1.02, 6.2], [.35, .04, .35]);
  box(sandbagMat, -2.8, .30, 7.6, 1.1, .55, .62); box(woodFresh, -2.8, .60, 7.6, 1.13, .06, .65);
  const truckMat = material({ color: '#475e55', roughness: .63, metalness: .4 });
  box(truckMat, -11, .85, 18, 2.2, .70, 4.7); box(truckMat, -11, 1.45, 18.7, 2.15, .72, 1.8);
  box(glass, -11, 1.53, 19.62, 1.8, .48, .04); box(glass, -12.09, 1.56, 18.8, .035, .47, 1.42); box(glass, -9.91, 1.56, 18.8, .035, .47, 1.42);
  box(steel, -11, 1.24, 16.68, 2.0, .13, 1.75);
  for (const x of [-12.1, -9.9]) for (const z of [16.7, 19.25]) batch(cylinder, darkRubber, [x, .47, z], [.47, .27, .47], [0, 0, Math.PI / 2]);
  for (const x of [-11.75, -10.25]) box(chalk, x, .98, 20.37, .42, .22, .04);
  box(dullSteel, -11, .57, 20.42, 2.2, .13, .10);
  // A compact pennant can be read for wind without covering the target.
  pole(dullSteel, [3.7, 0, -5], [3.7, 3.2, -5], .035);
  const flagGeo = track(new THREE.PlaneGeometry(1.05, .38, 10, 3));
  const flagMat = material({ color: '#ba6949', side: THREE.DoubleSide, roughness: 1 });
  const flag = mesh(flagGeo, flagMat, root, [4.22, 2.88, -5]); flag.castShadow = false;
  const flagBase = flagGeo.attributes.position.array.slice();

  // Target textures use physical-space rings and retain individual damage.
  function makePaperTexture() {
    return texture(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#e3dfcf'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 13000; i++) { const a = rng() * .12; ctx.fillStyle = `rgba(50,44,35,${a})`; ctx.fillRect(rng() * w, rng() * h, 1, 1); }
      ctx.strokeStyle = '#b9b4a0'; ctx.lineWidth = 3; ctx.strokeRect(28, 28, w - 56, h - 56);
      const cx = 512, cy = 512, radius = 373;
      ctx.fillStyle = '#303735'; ctx.beginPath(); ctx.arc(cx, cy, radius * .6, 0, TAU); ctx.fill();
      for (let ring = 1; ring <= 10; ring++) {
        const r = radius * ring / 10; ctx.strokeStyle = ring <= 6 ? '#d2cbb2' : '#56605a'; ctx.lineWidth = ring === 10 ? 3 : 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
        if (ring >= 2 && ring < 10) { ctx.fillStyle = ring <= 6 ? '#d2cbb2' : '#56605a'; ctx.textAlign = 'center'; ctx.font = '17px sans-serif'; ctx.fillText(String(11 - ring), cx + r - 16, cy + 6); ctx.fillText(String(11 - ring), cx - r + 16, cy + 6); }
      }
      ctx.fillStyle = '#cc784d'; ctx.beginPath(); ctx.arc(cx, cy, radius / 10, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e9d6ab'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 14, cy); ctx.lineTo(cx + 14, cy); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 14); ctx.stroke();
      ctx.fillStyle = '#40514a'; ctx.font = 'bold 31px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('DOWNSIGHT', 58, 84); ctx.font = '18px monospace'; ctx.textAlign = 'right'; ctx.fillText('GROUP / FIELD TARGET', 966, 82);
      ctx.strokeStyle = '#89907c'; ctx.beginPath(); ctx.moveTo(57, 923); ctx.lineTo(966, 923); ctx.stroke(); ctx.font = '20px monospace'; ctx.textAlign = 'left'; ctx.fillText('LANE 03', 58, 963); ctx.textAlign = 'right'; ctx.fillText('SR–01  ·  RING SCORE 1—10', 966, 963);
    });
  }
  const paperBase = makePaperTexture();
  const targetRigs = {}, targetLists = {};
  function makeRig(type) { const group = new THREE.Group(); group.name = `target ${type}`; root.add(group); targetRigs[type] = group; targetLists[type] = []; return group; }
  function targetMesh(geo, mat, group, pos = [0, 0, 0], scale = [1, 1, 1]) { return mesh(geo, mat, group, pos, scale); }
  function targetFace(geo, art, parent, pos, {overlay=false,name='target face'}={}) {
    const face=targetMesh(geo,material({map:art.texture,roughness:1,side:THREE.FrontSide,alphaTest:.035,transparent:overlay,depthWrite:!overlay,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),parent,pos);
    face.name=name;face.castShadow=false;face.receiveShadow=false;face.renderOrder=1;
    face.userData.rangeTarget=true;face.userData.compatTargetLayer=1;face.userData.compatCutout=true;
    return face;
  }
  function targetBack(geo,art,parent,pos,name='target back') {
    // Turning the plane over reverses world X. Mirror its UVs as well so an
    // off-center hole remains open through both surfaces of the same plate.
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
    const back=targetFace(geo,art,parent,pos,{name});back.rotation.y=Math.PI;back.userData.compatTargetLayer=0;
    return back;
  }
  function registerTarget(type, details) {
    const definition=getTargetDefinition(type),target={type,material:definition.material,active:true,hits:[],damage:createTargetDamage(),faceDepth:.024,hitShape:'rect',tilt:0,tiltVelocity:0,leakClock:0,water:1,lastResponse:null,normal:new THREE.Vector3(0,0,1),axisX:new THREE.Vector3(1,0,0),axisY:new THREE.Vector3(0,1,0),...details};
    target.baseCenter=target.center.clone();target.baseCenter.z=target.faceDepth;
    targetLists[type].push(target);return target;
  }
  function panelEdges(parent,width,height,depth,mat) {
    const edge=.018,z=.024-depth/2-.001;
    return [targetMesh(cube,mat,parent,[-width/2+edge/2,0,z],[edge,height,depth]),targetMesh(cube,mat,parent,[width/2-edge/2,0,z],[edge,height,depth]),targetMesh(cube,mat,parent,[0,height/2-edge/2,z],[width,edge,depth]),targetMesh(cube,mat,parent,[0,-height/2+edge/2,z],[width,edge,depth])];
  }
  function shelf(type,width=3.4,height=1.13) {
    const rig=makeRig(type);targetMesh(cube,wood,rig,[0,height,-.045],[width,.10,.36]);
    for(const x of [-width*.41,width*.41])targetMesh(cube,woodDark,rig,[x,height/2,-.06],[.09,height,.12]);
    return rig;
  }
  const paperRig = makeRig('paper');
  const paperArt = texture(1024, 1024, ctx => ctx.drawImage(paperBase.canvas, 0, 0));
  paperRig.userData.compatDepthGroup = true; paperRig.userData.compatDepthAnchor = new THREE.Vector3(0, 1.55, TARGET_FACE_DEPTH.paper);
  for(const x of [-.67,.67])targetMesh(cube,woodFresh,paperRig,[x,1.55,-.045],[.065,1.40,.085]);
  for(const y of [.88,2.22])targetMesh(cube,woodFresh,paperRig,[0,y,-.045],[1.40,.065,.085]);
  for (const x of [-.49, .49]) targetMesh(cube, woodDark, paperRig, [x, .72, -.08], [.065, 1.45, .065]);
  const paperPlane=targetFace(track(new THREE.PlaneGeometry(1.28,1.28)),paperArt,paperRig,[0,1.55,TARGET_FACE_DEPTH.paper],{name:'paper target face'});
  for (const x of [-.58, .58]) for (const y of [.91, 2.19]) { const pin = targetMesh(sphere, steel, paperRig, [x, y, TARGET_FACE_DEPTH.paper + .008], [.008, .008, .004]); pin.userData.compatTargetLayer = 2; }
  const paper=registerTarget('paper',{id:'paper-main',center:new THREE.Vector3(0,1.55,-distance),width:1.28,height:1.28,mesh:paperPlane,art:paperArt,baseArt:paperBase,faceDepth:TARGET_FACE_DEPTH.paper,radius:373/1024*1.28});

  const steelRig = makeRig('steel'), steelBase = texture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c2c6b9'; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 8000; i++) { ctx.fillStyle = rng() < .5 ? '#40565010' : '#f6edce20'; ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 4, 1); }
    ctx.fillStyle = '#b5653e'; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .15, 0, TAU); ctx.fill();
  });
  for (const x of [-2.3, 2.3]) targetMesh(cube, steel, steelRig, [x, 1.08, -.07], [.07, 2.16, .07]);
  targetMesh(cube, steel, steelRig, [0, 2.16, -.07], [4.7, .08, .08]);
  const suspensionEye=geometry('target-suspension-eye',()=>new THREE.TorusGeometry(.014,.0045,4,10));
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .86, y = i % 2 ? 1.43 : 1.65, radius = i === 2 ? .31 : .245;
    const art = texture(512, 512, ctx => ctx.drawImage(steelBase.canvas, 0, 0));
    const swing = new THREE.Group(); swing.position.set(x, 2.13, 0); steelRig.add(swing);
    const length = 2.13 - y;
    const plate=new THREE.Group();plate.position.y=-length;swing.add(plate);
    const suspension=[],eyes=[];
    for(const sx of [-.13,.13]){
      const localMount=new THREE.Vector3(sx,radius*.60,TARGET_FACE_DEPTH.steel+.008),top=new THREE.Vector3(x+sx,2.13,-.025);
      const cable=targetMesh(cylinder,dullSteel,steelRig);cable.name=`steel suspension ${i} ${sx}`;
      suspension.push({mesh:cable,top,localMount,attachment:new THREE.Vector3(),direction:new THREE.Vector3()});
      eyes.push(targetMesh(suspensionEye,dullSteel,plate,localMount.toArray()));
      targetMesh(suspensionEye,dullSteel,steelRig,top.toArray());
    }
    // An open rim has no competing front cap under the damage texture.
    const disk = targetMesh(track(new THREE.CylinderGeometry(radius, radius, .035, 32, 1, true)), material({ color: '#b5bdae', roughness: .64, metalness: .25 }), plate, [0, 0, 0]); disk.rotation.x = Math.PI / 2;
    const back=targetBack(track(new THREE.CircleGeometry(radius,32)),art,plate,[0,0,-.018],`steel target back ${i}`);
    plate.userData.compatDepthGroup = true; plate.userData.compatDepthAnchor = new THREE.Vector3(0, 0, TARGET_FACE_DEPTH.steel);
    // A front-facing disk makes texture orientation predictable for damage.
    const face=targetFace(track(new THREE.CircleGeometry(radius,40)),art,plate,[0,0,TARGET_FACE_DEPTH.steel],{name:`steel target face ${i}`});
    registerTarget('steel',{id:`steel-${i}`,center:new THREE.Vector3(x,y,-distance),width:radius*2,height:radius*2,radius,mesh:face,art,baseArt:steelBase,faceDepth:TARGET_FACE_DEPTH.steel,hitShape:'circle',swing,plate,suspension,suspensionLength:length,swingAngle:0,swingVelocity:0,twistAngle:0,twistVelocity:0,chatterAngle:0,chatterVelocity:0,chatterRoll:.35,rattleRemaining:0,rattleTimer:0,rattleStrength:0,rim:disk,back,bodyParts:[face,disk,back,...eyes]});
  }

  const bottleRig = makeRig('bottles'), bottleGlass = material({ color: '#557a58', roughness: .22, metalness: .10 });
  targetMesh(cube, wood, bottleRig, [0, 1.12, -.04], [4.3, .10, .32]);
  for (const x of [-1.75, 1.75]) targetMesh(cube, woodDark, bottleRig, [x, .55, -.04], [.09, 1.1, .12]);
  const bottleGeo = track(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.075, .012), new THREE.Vector2(.076, .24), new THREE.Vector2(.035, .30), new THREE.Vector2(.031, .40), new THREE.Vector2(.038, .405), new THREE.Vector2(.038, .425), new THREE.Vector2(.025, .43)], 16));
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * .53, group = new THREE.Group(); group.position.set(x, 1.17, .02); bottleRig.add(group);
    targetMesh(bottleGeo, bottleGlass, group); targetMesh(cylinder, chalk, group, [0, .19, 0], [.077, .11, .077]);
    targetMesh(cylinder, brass, group, [0, .433, 0], [.036, .016, .036]);
    const overlay=texture(256,512,()=>{}),face=targetFace(track(new THREE.PlaneGeometry(.155,.43)),overlay,group,[0,.215,.081],{overlay:true,name:`bottle damage ${i}`});
    registerTarget('bottles',{id:`bottle-${i}`,center:new THREE.Vector3(x,1.385,-distance+.101),width:.155,height:.43,faceDepth:.101,hitShape:'bottle',mesh:group,art:overlay,baseArt:null,group,overlay:face});
  }

  const cardboardRig=makeRig('cardboard'),cardboardOutline=[[.30,0],[.70,0],[.70,.18],[1,.28],[1,.9],[.83,1],[.17,1],[0,.9],[0,.28],[.30,.18]];
  const cardboardBase=texture(512,768,(ctx,w,h)=>{
    ctx.fillStyle='#b99b6c';ctx.beginPath();cardboardOutline.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.closePath();ctx.fill();
    ctx.strokeStyle='#6e674f';ctx.lineWidth=3;ctx.stroke();ctx.save();ctx.clip();
    ctx.strokeStyle='#eee2bf';ctx.lineWidth=4;ctx.strokeRect(w*.30,h*.32,w*.40,h*.44);ctx.strokeRect(w*.18,h*.25,w*.64,h*.62);
    ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.fillStyle='#665c43';ctx.fillText('A',w/2,h*.55);ctx.font='18px sans-serif';ctx.fillText('DOWNSIGHT / CARD',w/2,h*.94);
    for(let i=0;i<32;i++){ctx.strokeStyle='#79634213';ctx.beginPath();ctx.moveTo(w*.05,i*h/32);ctx.lineTo(w*.95,i*h/32);ctx.stroke();}ctx.restore();
  });
  const cardboardArt=texture(512,768,ctx=>ctx.drawImage(cardboardBase.canvas,0,0)),cardboardFace=targetFace(track(new THREE.PlaneGeometry(.72,1.08)),cardboardArt,cardboardRig,[0,1.65,.024],{name:'cardboard scoring silhouette'});
  for(const x of [-.28,.28])targetMesh(cube,woodDark,cardboardRig,[x,.72,-.055],[.045,1.44,.045]);
  registerTarget('cardboard',{id:'cardboard-main',center:new THREE.Vector3(0,1.65,-distance+.024),width:.72,height:1.08,mesh:cardboardFace,art:cardboardArt,baseArt:cardboardBase,hitShape:'silhouette',outline:cardboardOutline});

  const canRig=shelf('cans',3.3,1.16),canMetal=material({color:'#b4b8aa',metalness:.6,roughness:.48}),canBand=material({color:'#b05f38',roughness:.8});
  const canGeo=track(new THREE.CylinderGeometry(.092,.092,.25,20)),canRimGeo=track(new THREE.TorusGeometry(.092,.006,4,20));
  for(let i=0;i<5;i++){
    const x=(i-2)*.54,y=1.335,group=new THREE.Group();group.position.set(x,y,0);canRig.add(group);
    targetMesh(canGeo,canMetal,group);targetMesh(cylinder,canBand,group,[0,0,0],[.093,.095,.093]);
    for(const yy of [-.12,.12]){const rim=targetMesh(canRimGeo,canMetal,group,[0,yy,0]);rim.rotation.x=Math.PI/2;}
    const art=texture(256,384,()=>{}),face=targetFace(track(new THREE.PlaneGeometry(.184,.25)),art,group,[0,0,.095],{overlay:true,name:`tin can damage ${i}`});
    registerTarget('cans',{id:`can-${i}`,center:new THREE.Vector3(x,y,-distance+.095),width:.184,height:.25,faceDepth:.095,mesh:group,group,visualGroup:group,art,baseArt:null,overlay:face,hitShape:'rounded'});
  }

  const clayRig=makeRig('clays'),clayBase=texture(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#c86235';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#f2b581';ctx.lineWidth=5;
    for(const r of [.20,.34,.46]){ctx.beginPath();ctx.arc(w/2,h/2,w*r,0,TAU);ctx.stroke();}
    ctx.fillStyle='#8f3d28';ctx.beginPath();ctx.arc(w/2,h/2,w*.11,0,TAU);ctx.fill();
  });
  for(let i=0;i<5;i++){
    const x=(i-2)*.67,y=1.55+(i%2)*.16,radius=.145,group=new THREE.Group();group.position.set(x,y,0);clayRig.add(group);
    targetMesh(cube,woodDark,clayRig,[x,y/2,-.07],[.035,y,.035]);
    const edge=targetMesh(track(new THREE.CylinderGeometry(radius,radius,.026,24,1,true)),orange,group);edge.rotation.x=Math.PI/2;
    const art=texture(256,256,ctx=>ctx.drawImage(clayBase.canvas,0,0)),face=targetFace(track(new THREE.CircleGeometry(radius,28)),art,group,[0,0,.024],{name:`clay disc ${i}`});
    registerTarget('clays',{id:`clay-${i}`,center:new THREE.Vector3(x,y,-distance+.024),width:radius*2,height:radius*2,radius,hitShape:'circle',mesh:group,group,art,baseArt:clayBase,overlay:face});
  }

  const boardRig=makeRig('wood'),boardBase=texture(384,768,(ctx,w,h)=>{
    ctx.fillStyle='#c09b64';ctx.fillRect(0,0,w,h);
    for(let i=0;i<90;i++){const x=rng()*w;ctx.strokeStyle=i%2?'#71583545':'#e8c6885a';ctx.lineWidth=.7+rng()*2;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+14,h*.3,x-12,h*.7,x+4,h);ctx.stroke();}
    ctx.strokeStyle='#675940';ctx.lineWidth=4;ctx.beginPath();ctx.arc(w/2,h/2,w*.26,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(w/2-16,h/2);ctx.lineTo(w/2+16,h/2);ctx.moveTo(w/2,h/2-16);ctx.lineTo(w/2,h/2+16);ctx.stroke();
  });
  for(let i=0;i<3;i++){
    const x=(i-1)*.85,y=1.58,width=.46,height=.90,group=new THREE.Group();group.position.set(x,y,0);boardRig.add(group);
    targetMesh(cube,woodDark,boardRig,[x,.66,-.11],[.07,1.32,.09]);
    const edges=panelEdges(group,width,height,.025,woodFresh),art=texture(384,768,ctx=>ctx.drawImage(boardBase.canvas,0,0)),face=targetFace(track(new THREE.PlaneGeometry(width,height)),art,group,[0,0,.024],{name:`wood board ${i}`});
    const back=targetBack(track(new THREE.PlaneGeometry(width,height)),art,group,[0,0,-.002],`wood board back ${i}`);
    group.userData.compatDepthGroup=true;group.userData.compatDepthAnchor=new THREE.Vector3(0,0,.024);
    const broken=new THREE.Group();broken.position.copy(group.position);broken.visible=false;boardRig.add(broken);
    for(const sign of [-1,1]){const half=targetMesh(cube,woodFresh,broken,[sign*.135,-.16,0],[.15,.70,.024]);half.rotation.z=sign*.16;}
    registerTarget('wood',{id:`board-${i}`,center:new THREE.Vector3(x,y,-distance+.024),width,height,mesh:face,group,back,art,baseArt:boardBase,breakGroup:broken,bodyParts:[...edges,face,back]});
  }

  const blockRig=shelf('concrete',3.1,1.10),blockBase=texture(512,320,(ctx,w,h)=>{
    ctx.fillStyle='#b9b8ac';ctx.fillRect(0,0,w,h);
    for(let i=0;i<1400;i++){ctx.fillStyle=i%2?'#656e5f18':'#ece8d52a';ctx.fillRect(rng()*w,rng()*h,1+rng()*3,1+rng()*3);}
    ctx.strokeStyle='#858a7c';ctx.lineWidth=5;ctx.strokeRect(7,7,w-14,h-14);
    ctx.fillStyle='#6e7869';ctx.font='bold 27px sans-serif';ctx.textAlign='center';ctx.fillText('RANGE BLOCK',w/2,h*.18);
    ctx.strokeStyle='#a05d3e';ctx.lineWidth=5;ctx.beginPath();ctx.arc(w/2,h*.56,h*.18,0,TAU);ctx.stroke();
  });
  for(let i=0;i<3;i++){
    const x=(i-1)*.85,y=1.38,width=.70,height=.44,group=new THREE.Group();group.position.set(x,y,0);blockRig.add(group);
    const edges=panelEdges(group,width,height,.10,concrete),art=texture(512,320,ctx=>ctx.drawImage(blockBase.canvas,0,0)),face=targetFace(track(new THREE.PlaneGeometry(width,height)),art,group,[0,0,.024],{name:`concrete block ${i}`});
    const back=targetBack(track(new THREE.PlaneGeometry(width,height)),art,group,[0,0,-.077],`concrete block back ${i}`);
    group.userData.compatDepthGroup=true;group.userData.compatDepthAnchor=new THREE.Vector3(0,0,.024);
    const broken=new THREE.Group();broken.position.copy(group.position);broken.visible=false;blockRig.add(broken);
    for(let part=0;part<3;part++){const piece=targetMesh(cube,concrete,broken,[(part-1)*.21,-.13,-.025],[.18,.16+part*.025,.10]);piece.rotation.z=(part-1)*.16;}
    registerTarget('concrete',{id:`block-${i}`,center:new THREE.Vector3(x,y,-distance+.024),width,height,mesh:face,group,back,art,baseArt:blockBase,breakGroup:broken,bodyParts:[...edges,face,back]});
  }

  const jugRig=shelf('jugs',2.8,1.08),jugPlastic=material({color:'#d5dfcf',roughness:.42,transparent:true,opacity:.73}),waterMaterial=material({color:'#7daeb6',roughness:.24,transparent:true,opacity:.67}),jugCap=material({color:'#375d6e',roughness:.58});
  for(let i=0;i<3;i++){
    const x=(i-1)*.82,y=1.37,group=new THREE.Group();group.position.set(x,y,0);jugRig.add(group);
    targetMesh(cube,jugPlastic,group,[0,-.01,0],[.32,.43,.23]);targetMesh(cylinder,jugPlastic,group,[-.055,.23,0],[.058,.075,.058]);targetMesh(cylinder,jugCap,group,[-.055,.277,0],[.063,.025,.063]);
    const handle=targetMesh(track(new THREE.TorusGeometry(.065,.014,5,14)),jugPlastic,group,[.09,.19,0]);handle.scale.y=.85;
    const waterFill=targetMesh(cube,waterMaterial,group,[0,-.03,0],[.29,.36,.20]);
    const art=texture(320,512,()=>{}),face=targetFace(track(new THREE.PlaneGeometry(.32,.53)),art,group,[0,.025,.119],{overlay:true,name:`water jug damage ${i}`});
    registerTarget('jugs',{id:`jug-${i}`,center:new THREE.Vector3(x,y+.025,-distance+.119),width:.32,height:.53,faceDepth:.119,mesh:group,group,visualGroup:group,art,baseArt:null,overlay:face,waterFill,hitShape:'jug'});
  }
  // Other lanes remain active scenery, without stealing player scores.
  const npcPaperMaterial = material({ map: paperBase.texture, roughness: 1, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  for (const [x, z] of [[-10, -38], [-5, -85], [5, -28], [10, -120]]) {
    box(woodDark, x - .43, .75, z, .07, 1.5, .07); box(woodDark, x + .43, .75, z, .07, 1.5, .07);
    const target = mesh(track(new THREE.PlaneGeometry(1.2, 1.36)), npcPaperMaterial, root, [x, 1.55, z]); target.castShadow = false; target.receiveShadow = false; target.userData.rangeTarget = true;
  }

  // Reusable particle pools keep shot effects bounded even with belt-fed fire.
  const puffTex = texture(128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 63); grad.addColorStop(0, '#ffffffa0'); grad.addColorStop(.35, '#ffffff78'); grad.addColorStop(.75, '#ffffff20'); grad.addColorStop(1, '#ffffff00'); ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  });
  const dustPool = Array.from({ length: 20 }, () => {
    const mat = track(new THREE.SpriteMaterial({ map: puffTex.texture, color: '#a79b7f', transparent: true, opacity: 0, depthWrite: false }));
    const sprite = new THREE.Sprite(mat); sprite.visible = false; root.add(sprite); return { sprite, life: 0, max: 1, size: 1, vx: 0, vy: 0, vz: 0 };
  });
  let dustCursor = 0, particleCursor = 0;
  const debrisGeo = track(new THREE.TetrahedronGeometry(1)), debrisMaterial = material({ color: '#ffffff', roughness: .65 });
  const debris = new THREE.InstancedMesh(debrisGeo, debrisMaterial, 140); debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); debris.frustumCulled = false; root.add(debris);
  const particles = Array.from({ length: debris.count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, sx:1, sy:1, sz:1, gravity:7.5, drag:0, spin:4, material:'earth' }));
  for (let i = 0; i < debris.count; i++) { dummy.position.set(0, -20, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix); debris.setColorAt(i, new THREE.Color('#bba679')); }
  function dust(point, amount, color = '#a79b7f') {
    const p = dustPool[dustCursor++ % dustPool.length]; p.life = p.max = .65 + rng() * .55; p.size = .15 + amount * .20;
    p.sprite.position.copy(point); p.sprite.position.z += .03; p.sprite.material.color.set(color); p.sprite.material.opacity = .65; p.sprite.visible = true; p.sprite.scale.setScalar(.08);
    p.vx = .2 + rng() * .3; p.vy = .15 + rng() * .25; p.vz = rng() * .15;
  }
  function chips(point, count, amount, color, sparks = false, kind='earth', normal=null, duration=1) {
    const profile=getMaterialVisualProfile(kind),push=normal||{x:0,y:0,z:1};
    for (let k = 0; k < Math.min(28,count); k++) {
      const i = particleCursor++ % particles.length, p = particles[i], a = rng() * TAU;
      const force=(.5+rng()*2.0)*amount;
      p.x = point.x+push.x*.025; p.y = point.y+push.y*.025; p.z = point.z+push.z*.025;
      p.vx=push.x*force+Math.cos(a)*force;p.vy=push.y*force+.35+rng()*1.8*amount;p.vz=push.z*force+Math.sin(a)*force*.50;
      p.max = p.life = (sparks ? .18 + rng() * .25 : (.5 + rng() * .55)*profile.life)*duration;
      p.size = (sparks ? .012 + rng() * .012 : .012 + rng() * .035 * amount)*profile.size;
      [p.sx,p.sy,p.sz]=profile.shape;p.gravity=profile.gravity;p.drag=profile.drag;p.spin=profile.spin;p.material=kind;
      debris.setColorAt(i, new THREE.Color(sparks ? '#ffdc80' : color));
    }
    debris.instanceColor.needsUpdate = true;
  }

  const npcs = [];
  function segment(parent, mat, a, b, radius) {
    const av = new THREE.Vector3(...a), bv = new THREE.Vector3(...b), vector = bv.clone().sub(av);
    const piece = mesh(track(new THREE.CapsuleGeometry(radius, Math.max(.001, vector.length() - radius * 2), 4, 10)), mat, parent); piece.position.copy(av.add(bv).multiplyScalar(.5)); piece.quaternion.setFromUnitVectors(up, vector.normalize()); return piece;
  }
  const skin = material({ color: '#b59379', roughness: .96 });
  const npcSpecs = [[-10, '#6b7668', 'remington700'], [-5, '#56717a', 'ruger-1022'], [5, '#9b856b', 'glock17'], [10, '#636966', 'm249']];
  for (let i = 0; i < npcSpecs.length; i++) {
    const [x, jacketColor, weaponId] = npcSpecs[i], npc = new THREE.Group(); npc.position.set(x + .15, 0, 2.12); root.add(npc);
    const jacket = material({ color: jacketColor, roughness: .95 }), trousers = material({ color: i % 2 ? '#454a49' : '#6c705d', roughness: 1 });
    segment(npc, trousers, [-.12, .92, 0], [-.20, .12, .03], .11); segment(npc, trousers, [.12, .92, .04], [.24, .12, .13], .11);
    mesh(cube, darkRubber, npc, [-.21, .075, -.04], [.22, .15, .39]); mesh(cube, darkRubber, npc, [.24, .075, .04], [.22, .15, .39]);
    const body = mesh(track(new THREE.CapsuleGeometry(.24, .40, 5, 12)), jacket, npc, [0, 1.21, 0], [1, 1, .75]); body.rotation.x = -.08;
    mesh(cylinder, skin, npc, [0, 1.60, -.02], [.068, .12, .068]); mesh(sphere, skin, npc, [0, 1.77, -.045], [.12, .15, .12]);
    const cap = mesh(cylinder, steel, npc, [0, 1.88, -.04], [.125, .065, .125]); mesh(cube, steel, npc, [0, 1.865, -.15], [.20, .025, .18]);
    mesh(sphere, darkRubber, npc, [-.13, 1.77, -.03], [.045, .085, .065]); mesh(sphere, darkRubber, npc, [.13, 1.77, -.03], [.045, .085, .065]);
    const band = mesh(track(new THREE.TorusGeometry(.15, .017, 6, 14, Math.PI)), darkRubber, npc, [0, 1.78, -.03]); band.rotation.z = 0;
    mesh(cube, darkRubber, npc, [0, 1.79, -.158], [.19, .045, .015]);
    const weapon = new THREE.Group(); weapon.position.set(.06, 1.45, -.22); npc.add(weapon);
    const pistol = weaponId === 'glock17';
    if (pistol) {
      mesh(cube, steel, weapon, [0, .015, -.29], [.075, .08, .23]); mesh(cube, darkRubber, weapon, [0, -.085, -.20], [.068, .16, .075]);
    } else {
      mesh(cube, woodDark, weapon, [0, -.04, .05], [.10, .12, .32]); mesh(cube, steel, weapon, [0, 0, -.23], [.10, .09, .25]);
      const barrel = mesh(cylinder, steel, weapon, [0, .02, -.61], [.018, .58, .018]); barrel.rotation.x = Math.PI / 2;
      mesh(cube, wood, weapon, [0, -.025, -.42], [.075, .07, .35]);
      if (i === 0) { const scope = mesh(cylinder, steel, weapon, [0, .11, -.21], [.035, .24, .035]); scope.rotation.x = Math.PI / 2; }
      if (i === 3) { mesh(cube, sandbagMat, weapon, [0, -.13, -.20], [.17, .19, .16]); const bipod = mesh(cube, steel, weapon, [-.08, -.14, -.64], [.025, .27, .025]); bipod.rotation.z = -.25; }
    }
    segment(npc, jacket, [-.2, 1.43, -.01], [-.28, 1.16, -.23], .08); segment(npc, jacket, [-.28, 1.16, -.23], [0, 1.39, pistol ? -.48 : -.60], .068);
    segment(npc, jacket, [.2, 1.43, -.01], [.33, 1.25, -.06], .08); segment(npc, jacket, [.33, 1.25, -.06], [.10, 1.41, -.36], .067);
    mesh(sphere, skin, npc, [0, 1.41, pistol ? -.49 : -.61], [.06, .045, .075]); mesh(sphere, skin, npc, [.10, 1.41, -.38], [.05, .06, .06]);
    const flash = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: puffTex.texture, color: '#fff1a7', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })));
    flash.position.set(0, .02, pistol ? -.44 : -.95); flash.scale.setScalar(.22); flash.visible = false; weapon.add(flash);
    mergeLocalChildren(npc); mergeLocalChildren(weapon);
    npcs.push({ group: npc, weapon, weaponId, x, flash, next: 2 + i * 1.9, flashLife: 0, recoil: 0, reload: 0, shots: 0, phase: rng() * TAU });
  }

  flushBatches();
  function syncTargetCenter(target) {
    if(target.swing){
      target.swing.rotation.x=target.swingAngle;
      target.plate.rotation.set(target.chatterAngle,target.twistAngle,target.chatterAngle*target.chatterRoll+target.twistAngle*.10);
      target.mesh.updateWorldMatrix(true,false);
      const e=target.mesh.matrixWorld.elements;
      target.center.set(e[12],e[13],e[14]);target.axisX.set(e[0],e[1],e[2]).normalize();target.axisY.set(e[4],e[5],e[6]).normalize();target.normal.set(e[8],e[9],e[10]).normalize();
      // The two upper anchors stay on the crossbar. Each cable follows its
      // actual moving eyelet, including local plate twist and vibration.
      for(const cable of target.suspension){
        cable.attachment.copy(cable.localMount).applyMatrix4(target.plate.matrix).applyMatrix4(target.swing.matrix);
        cable.direction.subVectors(cable.attachment,cable.top);const length=cable.direction.length();
        cable.mesh.position.copy(cable.top).add(cable.attachment).multiplyScalar(.5);
        cable.mesh.scale.set(.007,length,.007);cable.mesh.quaternion.setFromUnitVectors(up,cable.direction.normalize());
      }
    }else if(target.visualGroup){
      const group=target.visualGroup,offset=target.type==='jugs'?.025:0,a=group.rotation.z;
      target.center.set(group.position.x-offset*Math.sin(a)*group.scale.y,group.position.y+offset*Math.cos(a)*group.scale.y,-distance+target.faceDepth*group.scale.z);
    }else target.center.set(target.baseCenter.x,target.baseCenter.y,-distance+target.faceDepth);
  }
  function setDistance(meters) {
    distance=clamp(Number(meters)||50,5,500);
    for(const group of Object.values(targetRigs))group.position.z=-distance;
    for(const list of Object.values(targetLists))for(const target of list)syncTargetCenter(target);
    return distance;
  }
  function setTargetType(type) {
    if(targetType==='steel'&&type!=='steel')for(const target of targetLists.steel)clearTargetRattles(target);
    targetType=Object.hasOwn(targetRigs,type)?type:'paper';
    for(const [name,group]of Object.entries(targetRigs))group.visible=name===targetType;
    targets.splice(0,targets.length,...targetLists[targetType]);
    return targetType;
  }
  function clearTargetRattles(target) {
    target.rattleRemaining=target.rattleTimer=target.rattleStrength=0;
    for(let i=events.length-1;i>=0;i--)if(events[i].type==='target-rattle'&&events[i].targetId===target.id){events.splice(i,1);queuedRattles--;}
  }
  function resetTarget(target) {
    target.hits.length=0;target.active=true;target.mesh.visible=true;target.damage=createTargetDamage();target.lastResponse=null;
    target.tilt=target.tiltVelocity=target.leakClock=0;target.water=1;
    if(target.art){target.art.ctx.clearRect(0,0,target.art.canvas.width,target.art.canvas.height);if(target.baseArt)target.art.ctx.drawImage(target.baseArt.canvas,0,0);target.art.texture.needsUpdate=true;}
    if(target.group){target.group.visible=true;target.group.scale.set(1,1,1);target.group.rotation.set(0,0,0);}
    if(target.breakGroup)target.breakGroup.visible=false;
    if(target.bodyParts)for(const part of target.bodyParts)part.visible=true;
    if(target.waterFill){target.waterFill.visible=true;target.waterFill.scale.y=.36;target.waterFill.position.y=-.03;}
    if(target.swing){target.swing.rotation.set(0,0,0);target.swingAngle=target.swingVelocity=target.twistAngle=target.twistVelocity=target.chatterAngle=target.chatterVelocity=0;target.chatterRoll=.35;clearTargetRattles(target);}
    syncTargetCenter(target);
  }
  function setTargetOptions(value={}) {
    const thickness=[3,8,16].includes(Number(value.steelThickness))?Number(value.steelThickness):targetOptions.steelThickness;
    const grade=['mild','hardened'].includes(value.steelGrade)?value.steelGrade:targetOptions.steelGrade;
    const changed=thickness!==targetOptions.steelThickness||grade!==targetOptions.steelGrade;
    targetOptions.steelThickness=thickness;targetOptions.steelGrade=grade;
    for(const target of targetLists.steel){
      const depth=thickness/1000;target.rim.scale.y=depth/.035;target.rim.position.z=target.faceDepth-depth/2-.0008;target.back.position.z=target.faceDepth-depth-.001;
      if(changed)resetTarget(target);
    }
    return {...targetOptions};
  }
  function resetTargets() {
    for(const list of Object.values(targetLists))for(const target of list)resetTarget(target);
    for(const puff of dustPool){puff.life=0;puff.sprite.visible=false;puff.sprite.material.opacity=0;}
    dummy.scale.set(0,0,0);dummy.updateMatrix();
    for(let i=0;i<particles.length;i++){particles[i].life=0;debris.setMatrixAt(i,dummy.matrix);}
    debris.instanceMatrix.needsUpdate=true;
    for(let i=events.length-1;i>=0;i--)if(['impact','target-rattle'].includes(events[i].type))events.splice(i,1);
    queuedRattles=0;
  }
  function pointInShape(target,x,y) {
    if(Math.abs(x)>target.width/2||Math.abs(y)>target.height/2)return false;
    if(target.hitShape==='circle')return x*x+y*y<=target.radius*target.radius;
    if(target.hitShape==='bottle')return Math.abs(x)<=(y>.085?.039:y>.025?.076-(y-.025)/.06*.037:target.width/2);
    if(target.hitShape==='jug')return y<=.18||Math.abs(x+.055)<=.065&&y<=.252;
    if(target.hitShape==='rounded'){
      const edge=target.height*.10,ay=Math.abs(y);
      return ay<=target.height/2-edge||Math.abs(x)<=target.width/2*Math.sqrt(Math.max(0,1-((ay-target.height/2+edge)/edge)**2));
    }
    if(target.hitShape==='silhouette'){
      const u=x/target.width+.5,v=.5-y/target.height,points=target.outline;let inside=false;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const a=points[i],b=points[j];if((a[1]>v)!==(b[1]>v)&&u<(b[0]-a[0])*(v-a[1])/(b[1]-a[1])+a[0])inside=!inside;
      }
      return inside;
    }
    return true;
  }
  const segmentVector=new THREE.Vector3(),dropletColor=new THREE.Color('#9ec6d0');
  function hitTest(start,end) {
    segmentVector.subVectors(end,start);let closest=Infinity,hit=null;
    const segmentLength=segmentVector.length();
    if(segmentLength>1e-9){
      for(const target of targets){
        if(!target.active||target.damage.destroyed)continue;
        const {normal}=target,denominator=segmentVector.dot(normal);
        if(Math.abs(denominator)<1e-9)continue;
        const t=((target.center.x-start.x)*normal.x+(target.center.y-start.y)*normal.y+(target.center.z-start.z)*normal.z)/denominator;
        if(t<0||t>1||t>=closest)continue;
        const x=start.x+segmentVector.x*t,y=start.y+segmentVector.y*t,z=start.z+segmentVector.z*t;
        const wx=x-target.center.x,wy=y-target.center.y,wz=z-target.center.z;
        let dx=wx,dy=wy;
        if(target.swing){dx=wx*target.axisX.x+wy*target.axisX.y+wz*target.axisX.z;dy=wx*target.axisY.x+wy*target.axisY.y+wz*target.axisY.z;}
        if(target.visualGroup){const a=target.visualGroup.rotation.z,tx=dx*Math.cos(a)+dy*Math.sin(a);dy=(-dx*Math.sin(a)+dy*Math.cos(a))/target.visualGroup.scale.y;dx=tx/target.visualGroup.scale.x;}
        if(!pointInShape(target,dx,dy)||pointInTargetHole(target.damage,dx,dy))continue;
        const radius=Math.hypot(dx,dy),score=target.type==='paper'?clamp(11-Math.ceil(radius/target.radius*10),0,10):target.type==='cardboard'?(Math.abs(dx)<.15&&Math.abs(dy)<.25?10:8):10;
        closest=t;hit={point:new THREE.Vector3(x,y,z),normal:normal.clone(),target,localX:dx,localY:dy,distance:segmentLength*t,score,material:target.material};
      }
    }
    if(segmentVector.y < -1e-9&&start.y>=0&&end.y<=0){const t=-start.y/segmentVector.y;if(t<closest){closest=t;hit={point:new THREE.Vector3(start.x,start.y,start.z).addScaledVector(segmentVector,t),normal:new THREE.Vector3(0,1,0),target:null,distance:segmentLength*t,score:0,material:'earth'};}}
    if(segmentVector.z < -1e-9&&start.z>=-547&&end.z<=-547){const t=(-547-start.z)/segmentVector.z,x=start.x+segmentVector.x*t,y=start.y+segmentVector.y*t;if(t<closest&&Math.abs(x)<42&&y<18)hit={point:new THREE.Vector3(x,y,-547),normal:new THREE.Vector3(0,0,1),target:null,distance:segmentLength*t,score:0,material:'earth'};}
    return hit;
  }
  function paintDamage(target,response,x,y) {
    if(!target.art)return;
    const {ctx,canvas}=target.art,px=(x/target.width+.5)*canvas.width,py=(.5-y/target.height)*canvas.height;
    const hole=response.holeRadius||0,mark=Math.max(hole,response.tearRadius||0,.0015+response.strength*.014),rx=Math.max(1.15,mark/target.width*canvas.width),ry=Math.max(1.15,mark/target.height*canvas.height);
    const metallic=['steel','tin'].includes(target.material),tear=['paper','cardboard','wood'].includes(target.material);
    ctx.save();ctx.translate(px,py);
    if(response.heat>.05){
      const radius=Math.max(rx,ry)*(response.effectKind==='plasma'?3.8:1.6),heat=ctx.createRadialGradient(0,0,radius*.1,0,0,radius);
      heat.addColorStop(0,'rgba(35,24,29,.85)');heat.addColorStop(.45,target.material==='steel'?'rgba(99,68,119,.66)':'rgba(80,49,25,.62)');heat.addColorStop(1,'rgba(28,25,30,0)');
      ctx.fillStyle=heat;ctx.fillRect(-radius,-radius,radius*2,radius*2);
    }
    if(response.outcome==='plink'){
      ctx.strokeStyle='#faf0cb';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-rx*.8,-ry*.2);ctx.lineTo(rx*.8,ry*.2);ctx.moveTo(-rx*.2,ry*.6);ctx.lineTo(rx*.3,-ry*.6);ctx.stroke();
    }else if(response.perforated||['tear','puncture','leak'].includes(response.outcome)){
      ctx.fillStyle=metallic?'#d0cfb9':target.material==='concrete'?'#d6d3be':tear?'#e3d1a6':'#dce9dc';ctx.beginPath();
      for(let k=0;k<14;k++){const a=k/14*TAU,r=metallic&&response.tearRadius ? .78+rng()*.24 : 1.2+rng()*(tear?1.1:.65);k?ctx.lineTo(Math.cos(a)*rx*r,Math.sin(a)*ry*r):ctx.moveTo(Math.cos(a)*rx*r,Math.sin(a)*ry*r);}ctx.closePath();ctx.fill();
      if(metallic){ctx.strokeStyle='#5f665c';ctx.lineWidth=1.6;ctx.stroke();}
      if(target.material==='steel'&&response.tearRadius){
        const petals=3+Math.round(response.tearStrength*7),inner=Math.min(.85,hole/mark*1.08);
        ctx.strokeStyle='#48524d';ctx.lineWidth=1+response.tearStrength*1.2;
        for(let k=0;k<petals;k++){const a=k/petals*TAU+(rng()-.5)*.35,end=.78+rng()*.25;ctx.beginPath();ctx.moveTo(Math.cos(a)*rx*inner,Math.sin(a)*ry*inner);ctx.lineTo(Math.cos(a+.10)*rx*end,Math.sin(a+.10)*ry*end);ctx.stroke();}
      }
      // Opaque containers retain a dark entry mark; flat sheets/plates cut out
      // the actual same circular region used by the collision test below.
      if(['tin','water','glass'].includes(target.material)){ctx.fillStyle=target.material==='water'?'#315b66':'#26312f';ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,TAU);ctx.fill();}
    }else{
      ctx.fillStyle=metallic?'#66726e':target.material==='concrete'?'#797d70':target.material==='wood'?'#79613f':'#bdd4bf';ctx.beginPath();ctx.ellipse(0,0,rx*(metallic?1.6:1.2),ry,0,0,TAU);ctx.fill();
      ctx.strokeStyle=metallic?'#e6e3cb':target.material==='concrete'?'#d7d5c5':'#e3d6b7';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(-rx*.15,-ry*.12,rx*1.4,ry*.85,0,Math.PI*.85,Math.PI*1.9);ctx.stroke();
    }
    if(['crack','chip','split','shatter','burst','fracture','spall','crumple'].includes(response.outcome)||target.material==='wood'&&response.damage>.05){
      ctx.strokeStyle=target.material==='glass'?'#e6f2dc':target.material==='water'?'#fbfff2':'#514f42';ctx.lineWidth=target.material==='glass'?1.6:1.2;
      const lines=3+Math.floor(response.strength*4)+(response.resonance>.1?3:0);
      for(let k=0;k<lines;k++){const a=target.material==='wood'?(k%2?Math.PI/2:-Math.PI/2)+(rng()-.5)*.35:rng()*TAU,len=2+response.strength*4;ctx.beginPath();ctx.moveTo(Math.cos(a)*rx,Math.sin(a)*ry);ctx.lineTo(Math.cos(a+.18)*rx*len*.65,Math.sin(a+.18)*ry*len*.65);ctx.lineTo(Math.cos(a)*rx*len,Math.sin(a)*ry*len);ctx.stroke();
        if(['glass','concrete','ceramic'].includes(target.material)){ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(Math.cos(a+.18)*rx*len*.65,Math.sin(a+.18)*ry*len*.65);ctx.lineTo(Math.cos(a+.52)*rx*len*.91,Math.sin(a+.52)*ry*len*.91);ctx.stroke();}}
    }
    if(response.outcome==='resonate'){
      ctx.strokeStyle='#b6cbd587';ctx.lineWidth=.8;
      for(let ring=1;ring<=3;ring++){ctx.beginPath();ctx.ellipse(0,0,rx*(ring+1),ry*(ring+1),.15,0,TAU);ctx.stroke();}
    }
    if(['paper','cardboard'].includes(target.material)&&response.perforated){
      ctx.strokeStyle=target.material==='paper'?'#f9efcd':'#e7c58f';ctx.lineWidth=1.1;
      for(let k=0;k<5;k++){const a=k*TAU/5;ctx.beginPath();ctx.moveTo(Math.cos(a)*rx,Math.sin(a)*ry);ctx.lineTo(Math.cos(a+.1)*rx*1.7,Math.sin(a+.1)*ry*1.7);ctx.stroke();}
    }
    ctx.restore();
    if(!['tin','water','glass'].includes(target.material)){
      ctx.save();ctx.globalCompositeOperation='destination-out';
      for(const hole of target.damage.holes){ctx.beginPath();ctx.ellipse((hole.x/target.width+.5)*canvas.width,(.5-hole.y/target.height)*canvas.height,hole.radius/target.width*canvas.width,hole.radius/target.height*canvas.height,0,0,TAU);ctx.fill();}
      ctx.restore();
    }
    target.art.texture.needsUpdate=true;
  }
  function droplets(point,count,force=1,drip=false) {
    for(let k=0;k<Math.min(22,count);k++){
      const i=particleCursor++%particles.length,p=particles[i],a=rng()*TAU;
      p.x=point.x;p.y=point.y;p.z=point.z+.02;p.vx=Math.cos(a)*(drip?.04:1.3)*force;p.vy=drip?-.25:(.3+rng()*1.2)*force;p.vz=(drip?.08:.3+rng()*1.4)*force;
      p.max=p.life=drip?.65:.7+rng()*.5;p.size=drip?.008:.008+rng()*.017;debris.setColorAt(i,dropletColor);
      const profile=getMaterialVisualProfile('water');[p.sx,p.sy,p.sz]=profile.shape;p.gravity=profile.gravity;p.drag=profile.drag;p.spin=profile.spin;p.material='water';
    }
    debris.instanceColor.needsUpdate=true;
  }
  function kickPlate(target,response,x,y,velocity) {
    const limits=TARGET_MOTION_LIMITS,massRatio=clamp((.31/target.radius)**2*(8/targetOptions.steelThickness),.3,3.5);
    const retained=response.retainedImpulse??response.impulse,kick=retained*Math.pow(massRatio,.65)*2.7;
    const direction=velocity&&(velocity.x*target.normal.x+velocity.y*target.normal.y+velocity.z*target.normal.z)>0?-1:1;
    const lever=clamp((target.suspensionLength-y)/target.suspensionLength,.35,1.65),offset=clamp(x/target.radius,-1,1);
    target.swingVelocity=clamp(target.swingVelocity+direction*kick*lever,-limits.swingSpeed,limits.swingSpeed);
    target.twistVelocity=clamp(target.twistVelocity+direction*kick*offset*1.7,-limits.twistSpeed,limits.twistSpeed);
    target.chatterVelocity=clamp(target.chatterVelocity+direction*kick*(1.8+.4*Math.abs(y/target.radius)),-limits.chatterSpeed,limits.chatterSpeed);
    target.chatterRoll=clamp(offset*.45+(target.damage.hits%2?.24:-.24),-.65,.65);
    if(kick>.16&&response.strength>.18){
      target.rattleRemaining=Math.min(3,target.rattleRemaining+(kick>.8?3:2));target.rattleTimer=Math.max(target.rattleTimer,.08);
      target.rattleStrength=Math.max(target.rattleStrength,clamp(kick*.27,.10,.85));
    }
  }
  function stepPlate(target,dt) {
    if(dt<=0)return;
    const limits=TARGET_MOTION_LIMITS,steps=Math.ceil(dt*120),step=dt/steps;
    let swing=target.swingAngle,sv=target.swingVelocity,twist=target.twistAngle,tv=target.twistVelocity,chatter=target.chatterAngle,cv=target.chatterVelocity;
    for(let i=0;i<steps;i++){
      sv+=(-9.81/target.suspensionLength*Math.sin(swing)-1.65*sv)*step;swing+=sv*step;
      tv+=(-80*twist-4.0*tv)*step;twist+=tv*step;
      cv+=(-2500*chatter-17*cv)*step;chatter+=cv*step;
      if(Math.abs(swing)>limits.swing){swing=clamp(swing,-limits.swing,limits.swing);sv*=-.12;}
      if(Math.abs(twist)>limits.twist){twist=clamp(twist,-limits.twist,limits.twist);tv*=-.12;}
      if(Math.abs(chatter)>limits.chatter){chatter=clamp(chatter,-limits.chatter,limits.chatter);cv*=-.12;}
    }
    // A small rest threshold prevents endless subpixel suspension drift.
    if(Math.abs(swing)<.00002&&Math.abs(sv)<.00008)swing=sv=0;
    if(Math.abs(twist)<.00002&&Math.abs(tv)<.00008)twist=tv=0;
    if(Math.abs(chatter)<.000005&&Math.abs(cv)<.00008)chatter=cv=0;
    target.swingAngle=swing;target.swingVelocity=sv;target.twistAngle=twist;target.twistVelocity=tv;target.chatterAngle=chatter;target.chatterVelocity=cv;
    syncTargetCenter(target);
    target.rattleTimer=Math.max(0,target.rattleTimer-dt);
    if(target.rattleRemaining>0&&target.rattleTimer===0){
      const speed=Math.hypot(sv,tv*.6,cv*.08);
      if(targetType==='steel'&&target.active&&speed>.04&&queuedRattles<12){
        events.push({type:'target-rattle',targetId:target.id,position:target.center.clone(),strength:clamp(target.rattleStrength*.7+speed*.12,.05,.85),distance});queuedRattles++;
      }
      target.rattleRemaining--;target.rattleTimer=.22;target.rattleStrength*=.62;
    }
  }
  function impact(hit,weapon={},context={}) {
    if(!hit)return null;
    const amount=clamp(Number(weapon.impact)||1,.2,4),target=hit.target,visual=getShotVisualProfile(weapon);let response=null;
    if(target){
      const wx=hit.point.x-target.center.x,wy=hit.point.y-target.center.y,wz=hit.point.z-target.center.z;
      const dx=hit.localX??(target.swing?wx*target.axisX.x+wy*target.axisX.y+wz*target.axisX.z:wx),dy=hit.localY??(target.swing?wx*target.axisY.x+wy*target.axisY.y+wz*target.axisY.z:wy);
      const definition=getTargetDefinition(target.type),spec={...definition,material:target.material,width:target.width,height:target.height,...(target.type==='steel'?{thicknessMm:targetOptions.steelThickness,grade:targetOptions.steelGrade}:{})};
      response=resolveTargetImpact(weapon,spec,{...context,normal:context.normal||hit.normal,localX:dx,localY:dy},target.damage);
      if(!target.active||response.contact===false)return {score:0,material:target.material,targetId:target.id,point:hit.point.clone(),hitPoint:hit.point.clone(),center:target.center.clone(),response};
      applyTargetDamage(target.damage,response,{x:dx,y:dy});target.lastResponse=response;
      target.hits.push({x:dx,y:dy,score:hit.score,caliber:weapon.caliber||'',weaponId:weapon.id||'',time:elapsed,outcome:response.outcome});if(target.hits.length>1000)target.hits.shift();
      paintDamage(target,response,dx,dy);
      const force=(.1+response.strength*.8)*visual.impactScatter,debrisAmount=Math.min(28,Math.round(response.debris*20*visual.impactScatter)),duration=visual.impactDuration;
      if(target.material==='steel'||target.material==='tin'){
        if(response.debris>.04)chips(hit.point,Math.min(14,Math.ceil(debrisAmount*.65)),force,'#9ba29a',response.perforated||response.strength>.45,target.material,hit.normal,duration);
        if(response.perforated)chips(hit.point,Math.max(2,Math.ceil(debrisAmount*.4)),force*.6,'#a6aea2',false,target.material,hit.normal?.clone().multiplyScalar(-1),duration);
        if(target.swing)kickPlate(target,response,dx,dy,context.velocity);
        if(target.type==='cans'){target.tiltVelocity+=response.impulse*.65;target.group.scale.set(1-(1-target.damage.integrity)*.18,1-(1-target.damage.integrity)*.14,1+(1-target.damage.integrity)*.12);}
      }else if(target.material==='water'){
        droplets(hit.point,response.destroyed?22:Math.max(2,debrisAmount),force);if(response.outcome==='leak')target.leakClock=.12;
      }else{
        const color=({paper:'#dcd0ae',cardboard:'#bc9e71',wood:'#c5a16c',glass:'#7aa99a',ceramic:'#d07843',concrete:'#c0bdae'})[target.material]||'#a79b7f';
        if(debrisAmount)chips(hit.point,debrisAmount,force,color,false,target.material,hit.normal,duration);
        if(['concrete','wood','ceramic'].includes(target.material)&&response.debris>.12)dust(hit.point,response.debris*(target.material==='concrete'?.9:.45)*visual.impactDust,color);
      }
      if(response.destroyed){
        target.active=false;
        if(target.type==='cans'){target.group.scale.set(.86,.40,1.18);target.tilt=.82;target.tiltVelocity=0;target.group.rotation.z=target.tilt;}
        else if(target.breakGroup){target.group.visible=false;target.breakGroup.visible=true;}
        else if(target.bodyParts)for(const part of target.bodyParts)part.visible=false;
        else if(target.group)target.group.visible=false;else target.mesh.visible=false;
      }
      syncTargetCenter(target);
    }else{
      response=resolveTargetImpact(weapon,{material:hit.material||'earth'},{...context,normal:context.normal||hit.normal});
      dust(hit.point,response.debris*visual.impactDust);chips(hit.point,Math.ceil(response.debris*18),(.12+response.strength*.8)*visual.impactScatter,'#9e8e6b',false,'earth',hit.normal,visual.impactDuration);
    }
    const result={score:hit.score||0,material:hit.material,targetId:target?.id||null,hitPoint:hit.point.clone(),point:hit.point.clone(),center:target?.center.clone()||null,response};
    events.push({type:'impact',...result,position:hit.point.clone(),weaponId:weapon.id,distance});return result;
  }
  function targetStatus() {
    const rows=targets.map(target=>{const d=target.damage;return {id:target.id,material:target.material,active:target.active,integrity:d.integrity,hits:d.hits,holes:d.holes.length,holeCount:d.holes.length,scuffs:d.scuffs,dents:d.dents,cracks:d.cracks,leaks:d.leaks,perforations:d.perforations,lastOutcome:d.lastOutcome,destroyed:d.destroyed,lastHoleRadius:target.lastResponse?.holeRadius||0,lastTearRadius:target.lastResponse?.tearRadius||0,center:{x:target.center.x,y:target.center.y,z:target.center.z},normal:{x:target.normal.x,y:target.normal.y,z:target.normal.z},motion:target.swing?{swing:target.swingAngle,twist:target.twistAngle,chatter:target.chatterAngle,speed:Math.hypot(target.swingVelocity,target.twistVelocity*.6,target.chatterVelocity*.08)}:null};});
    return {type:targetType,label:getTargetDefinition(targetType).label,material:getTargetDefinition(targetType).material,options:{...targetOptions},targets:rows,totals:{targets:rows.length,standing:rows.filter(t=>t.active).length,damaged:rows.filter(t=>t.hits>0).length,hits:rows.reduce((s,t)=>s+t.hits,0),holes:rows.reduce((s,t)=>s+t.holes,0),perforations:rows.reduce((s,t)=>s+t.perforations,0),destroyed:rows.filter(t=>t.destroyed).length,leaks:rows.reduce((s,t)=>s+t.leaks,0)}};
  }
  function rayTargets(origin, direction, weapon) { const end = new THREE.Vector3(origin.x, origin.y, origin.z).addScaledVector(direction, 1200); const hit = hitTest(origin, end); return hit; }
  function drainEvents() { queuedRattles=0;return events.splice(0, events.length); }
  function update(dt, time) {
    if (disposed) return; dt = clamp(dt, 0, .06); elapsed = typeof time === 'number' ? time : elapsed + dt;
    const positions = flagGeo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1], strength = (x + .525) / 1.05;
      positions.setZ(i, Math.sin(elapsed * 2.9 - x * 6.2 + y) * .10 * strength + Math.sin(elapsed * 1.5) * .035 * strength);
    }
    positions.needsUpdate = true;
    for(const target of targetLists.steel)stepPlate(target,dt);
    for(const target of targetLists.cans){
      if(!target.damage.destroyed){target.tiltVelocity+=(-target.tilt*22-target.tiltVelocity*4)*dt;target.tilt+=target.tiltVelocity*dt;target.group.rotation.z=target.tilt;syncTargetCenter(target);}
    }
    for(const target of targetLists.jugs){
      if(!target.active||target.damage.leaks===0||target.water<=0||targetType!=='jugs')continue;
      target.water=Math.max(0,target.water-dt*.045*Math.min(3,target.damage.leaks));target.waterFill.scale.y=.36*target.water;target.waterFill.position.y=-.21+.18*target.water;target.waterFill.visible=target.water>.01;
      target.leakClock-=dt;if(target.leakClock<=0){target.leakClock=.14;const hole=target.damage.holes.at(-1);segmentVector.copy(target.center);if(hole){segmentVector.x+=hole.x;segmentVector.y+=hole.y;}droplets(segmentVector,1,.4,true);}
    }
    for (const p of dustPool) if (p.life > 0) {
      p.life -= dt; const age = 1 - p.life / p.max;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.size * (.25 + age * 2.5)); p.sprite.material.opacity = Math.max(0, (1 - age) * .45); if (p.life <= 0) p.sprite.visible = false;
    }
    let dirty = false;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]; if (p.life <= 0) continue; dirty = true; p.life -= dt;
      const damping=Math.exp(-p.drag*dt);p.vx*=damping;p.vz*=damping;p.vy=p.vy*damping-p.gravity*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
      const age=p.max-p.life,scale=p.life>0?p.size*Math.min(1,p.life/.15):0;
      dummy.position.set(p.x, Math.max(.008, p.y), p.z);dummy.rotation.set(age*p.spin,age*p.spin*.73,age*p.spin*1.25);dummy.scale.set(scale*p.sx,scale*p.sy,scale*p.sz);dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix);
    }
    if (dirty) debris.instanceMatrix.needsUpdate = true;
    for (const npc of npcs) {
      npc.next -= dt; npc.flashLife -= dt; npc.recoil = Math.max(0, npc.recoil - dt * 6.5); npc.flash.visible = npc.flashLife > 0;
      if (npc.reload > 0) npc.reload -= dt;
      if (npc.next <= 0) {
        npc.shots++; npc.flashLife = .06; npc.recoil = 1;
        npc.next = (npc.weaponId === 'm249' && npc.shots % 4 ? .16 : 3.2 + rng() * 5.8);
        if (npc.shots % (npc.weaponId === 'glock17' ? 8 : 5) === 0) { npc.reload = 2.0; npc.next += 2.0; }
        events.push({ type: 'npc-shot', position: new THREE.Vector3(npc.x, 1.48, 1.0), weaponId: npc.weaponId, volume: .24 });
      }
      const dip = npc.reload > 0 ? Math.sin(Math.min(1, npc.reload / 2) * Math.PI) : 0;
      npc.weapon.position.z = -.22 + npc.recoil * .045; npc.weapon.rotation.x = -.015 + npc.recoil * .035 + dip * .42;
      npc.group.rotation.y = Math.sin(elapsed * .18 + npc.phase) * .012;
    }
  }
  function dispose() {
    if (disposed) return; disposed = true; scene.remove(root); scene.fog = previousFog; scene.background = previousBackground;
    for (const r of resources) r.dispose?.(); for (const t of textures) t.dispose(); sun.shadow.map?.dispose();
  }
  setTargetOptions(targetOptions);setDistance(distance);setTargetType(targetType);
  return { root, targets, sun, ambient, spawn: { x: 0, y: 1.65, z: 3.5 }, update, setDistance, setTargetType,setTargetOptions, resetTargets, hitTest, impact, rayTargets, drainEvents, dispose, get distance() { return distance; }, get targetType() { return targetType; },get targetOptions(){return {...targetOptions};},get targetStatus(){return targetStatus();},get debrisStatus(){return {active:particles.filter(p=>p.life>0).length,budget:particles.length,materials:[...new Set(particles.filter(p=>p.life>0).map(p=>p.material))]};} };
}
