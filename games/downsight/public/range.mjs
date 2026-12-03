import * as THREE from './vendor/three.module.js';

// The range is intentionally self-contained: all scenery, material detail and
// target damage are generated locally, with no asset/CDN dependencies.
const TAU = Math.PI * 2;
export const TARGET_FACE_DEPTH = Object.freeze({ paper: .035, steel: .024 });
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
  let distance = 50, targetType = 'paper', elapsed = 0, disposed = false;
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
  const paperRig = makeRig('paper');
  const paperArt = texture(1024, 1024, ctx => ctx.drawImage(paperBase.canvas, 0, 0));
  const paperMaterial = material({ map: paperArt.texture, roughness: 1, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  paperRig.userData.compatDepthGroup = true; paperRig.userData.compatDepthAnchor = new THREE.Vector3(0, 1.55, TARGET_FACE_DEPTH.paper);
  targetMesh(cube, woodFresh, paperRig, [0, 1.55, -.045], [1.40, 1.40, .085]);
  for (const x of [-.49, .49]) targetMesh(cube, woodDark, paperRig, [x, .72, -.08], [.065, 1.45, .065]);
  const paperPlane = targetMesh(track(new THREE.PlaneGeometry(1.28, 1.28)), paperMaterial, paperRig, [0, 1.55, TARGET_FACE_DEPTH.paper]);
  paperPlane.name = 'paper target face'; paperPlane.castShadow = false; paperPlane.receiveShadow = false; paperPlane.renderOrder = 1;
  paperPlane.userData.rangeTarget = true; paperPlane.userData.compatTargetLayer = 1;
  for (const x of [-.58, .58]) for (const y of [.91, 2.19]) { const pin = targetMesh(sphere, steel, paperRig, [x, y, TARGET_FACE_DEPTH.paper + .008], [.008, .008, .004]); pin.userData.compatTargetLayer = 2; }
  const paper = { id: 'paper-main', type: 'paper', center: new THREE.Vector3(0, 1.55, -distance), width: 1.28, height: 1.28, active: true, hits: [], mesh: paperPlane, art: paperArt, radius: 373 / 1024 * 1.28 };
  targetLists.paper.push(paper);

  const steelRig = makeRig('steel'), steelBase = texture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c2c6b9'; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 8000; i++) { ctx.fillStyle = rng() < .5 ? '#40565010' : '#f6edce20'; ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 4, 1); }
    ctx.fillStyle = '#b5653e'; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .15, 0, TAU); ctx.fill();
  });
  for (const x of [-2.3, 2.3]) targetMesh(cube, steel, steelRig, [x, 1.08, -.07], [.07, 2.16, .07]);
  targetMesh(cube, steel, steelRig, [0, 2.16, -.07], [4.7, .08, .08]);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .86, y = i % 2 ? 1.43 : 1.65, radius = i === 2 ? .31 : .245;
    const art = texture(512, 512, ctx => ctx.drawImage(steelBase.canvas, 0, 0));
    const swing = new THREE.Group(); swing.position.set(x, 2.13, 0); steelRig.add(swing);
    const length = 2.13 - y;
    for (const sx of [-.13, .13]) targetMesh(cylinder, dullSteel, swing, [sx, -length / 2, -.025], [.009, length, .009]);
    // An open rim has no competing front cap under the damage texture.
    const disk = targetMesh(track(new THREE.CylinderGeometry(radius, radius, .035, 32, 1, true)), material({ color: '#b5bdae', roughness: .64, metalness: .25 }), swing, [0, -length, 0]); disk.rotation.x = Math.PI / 2;
    const back = targetMesh(track(new THREE.CircleGeometry(radius, 32)), dullSteel, swing, [0, -length, -.018]); back.rotation.y = Math.PI;
    swing.userData.compatDepthGroup = true; swing.userData.compatDepthAnchor = new THREE.Vector3(0, -length, TARGET_FACE_DEPTH.steel);
    // A front-facing disk makes texture orientation predictable for damage.
    const face = targetMesh(track(new THREE.CircleGeometry(radius, 40)), material({ map: art.texture, roughness: .88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), swing, [0, -length, TARGET_FACE_DEPTH.steel]); face.castShadow = false; face.receiveShadow = false; face.renderOrder = 1;
    face.name = `steel target face ${i}`; face.userData.rangeTarget = true; face.userData.compatTargetLayer = 1;
    targetLists.steel.push({ id: `steel-${i}`, type: 'steel', center: new THREE.Vector3(x, y, -distance), width: radius * 2, height: radius * 2, radius, active: true, hits: [], mesh: face, art, swing, swingAngle: 0, swingVelocity: 0 });
  }

  const bottleRig = makeRig('bottles'), bottleGlass = material({ color: '#557a58', roughness: .22, metalness: .10 });
  targetMesh(cube, wood, bottleRig, [0, 1.12, -.04], [4.3, .10, .32]);
  for (const x of [-1.75, 1.75]) targetMesh(cube, woodDark, bottleRig, [x, .55, -.04], [.09, 1.1, .12]);
  const bottleGeo = track(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.075, .012), new THREE.Vector2(.076, .24), new THREE.Vector2(.035, .30), new THREE.Vector2(.031, .40), new THREE.Vector2(.038, .405), new THREE.Vector2(.038, .425), new THREE.Vector2(.025, .43)], 16));
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * .53, group = new THREE.Group(); group.position.set(x, 1.17, .02); bottleRig.add(group);
    targetMesh(bottleGeo, bottleGlass, group); targetMesh(cylinder, chalk, group, [0, .19, 0], [.077, .11, .077]);
    targetMesh(cylinder, brass, group, [0, .433, 0], [.036, .016, .036]);
    targetLists.bottles.push({ id: `bottle-${i}`, type: 'bottles', center: new THREE.Vector3(x, 1.385, -distance + .02), width: .155, height: .43, active: true, hits: [], mesh: group, group });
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
  const particles = Array.from({ length: debris.count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0 }));
  for (let i = 0; i < debris.count; i++) { dummy.position.set(0, -20, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix); debris.setColorAt(i, new THREE.Color('#bba679')); }
  function dust(point, amount, color = '#a79b7f') {
    const p = dustPool[dustCursor++ % dustPool.length]; p.life = p.max = .65 + rng() * .55; p.size = .15 + amount * .20;
    p.sprite.position.copy(point); p.sprite.position.z += .03; p.sprite.material.color.set(color); p.sprite.material.opacity = .65; p.sprite.visible = true; p.sprite.scale.setScalar(.08);
    p.vx = .2 + rng() * .3; p.vy = .15 + rng() * .25; p.vz = rng() * .15;
  }
  function chips(point, count, amount, color, sparks = false) {
    for (let k = 0; k < count; k++) {
      const i = particleCursor++ % particles.length, p = particles[i], a = rng() * TAU;
      p.x = point.x; p.y = point.y; p.z = point.z + .04; p.vx = Math.cos(a) * (1 + rng() * 2.5) * amount; p.vy = .5 + rng() * 2 * amount; p.vz = .5 + rng() * 2.5;
      p.max = p.life = sparks ? .18 + rng() * .25 : .5 + rng() * .55; p.size = sparks ? .012 + rng() * .012 : .012 + rng() * .035 * amount;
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
  function setDistance(meters) {
    distance = clamp(Number(meters) || 50, 5, 500);
    for (const group of Object.values(targetRigs)) group.position.z = -distance;
    for (const list of Object.values(targetLists)) for (const target of list) target.center.z = -distance + (target.type === 'bottles' ? .02 : target.type === 'paper' ? TARGET_FACE_DEPTH.paper : TARGET_FACE_DEPTH.steel);
    return distance;
  }
  function setTargetType(type) {
    targetType = Object.hasOwn(targetRigs, type) ? type : 'paper';
    for (const [name, group] of Object.entries(targetRigs)) group.visible = name === targetType;
    targets.splice(0, targets.length, ...targetLists[targetType]);
    return targetType;
  }
  function resetTargets() {
    for (const [type, list] of Object.entries(targetLists)) for (const target of list) {
      target.hits.length = 0; target.active = true; target.mesh.visible = true;
      if (target.art) { target.art.ctx.clearRect(0, 0, target.art.canvas.width, target.art.canvas.height); target.art.ctx.drawImage(type === 'paper' ? paperBase.canvas : steelBase.canvas, 0, 0); target.art.texture.needsUpdate = true; }
      if (target.swing) { target.swing.rotation.x = 0; target.swingAngle = target.swingVelocity = 0; target.center.y = 2.13 + target.mesh.position.y; target.center.z = -distance + TARGET_FACE_DEPTH.steel; }
    }
  }
  const segmentVector = new THREE.Vector3();
  function hitTest(start, end) {
    segmentVector.subVectors(end, start); let closest = Infinity, hit = null;
    const segmentLength = segmentVector.length();
    if (Math.abs(segmentVector.z) + Math.abs(segmentVector.y) > 1e-9) {
      for (const target of targets) {
        if (!target.active) continue;
        const angle = target.type === 'steel' ? target.swingAngle : 0, ny = -Math.sin(angle), nz = Math.cos(angle);
        const denominator = segmentVector.y * ny + segmentVector.z * nz;
        if (Math.abs(denominator) < 1e-9) continue;
        const t = ((target.center.y - start.y) * ny + (target.center.z - start.z) * nz) / denominator;
        if (t < 0 || t > 1 || t >= closest) continue;
        const x = start.x + segmentVector.x * t, y = start.y + segmentVector.y * t, z = start.z + segmentVector.z * t;
        const dx = x - target.center.x, dy = (y - target.center.y) * nz + (z - target.center.z) * Math.sin(angle);
        if (Math.abs(dx) > target.width / 2 || Math.abs(dy) > target.height / 2) continue;
        if (target.type === 'steel' && dx * dx + dy * dy > target.radius * target.radius) continue;
        const radius = Math.sqrt(dx * dx + dy * dy);
        const score = target.type === 'paper' ? clamp(11 - Math.ceil(radius / target.radius * 10), 0, 10) : target.type === 'steel' ? 10 : 10;
        closest = t; hit = { point: new THREE.Vector3(x, y, z), normal: new THREE.Vector3(0, ny, nz), target, localX: dx, localY: dy, distance: segmentLength * t, score, material: target.type === 'bottles' ? 'glass' : target.type };
      }
    }
    if (segmentVector.y < -1e-9 && start.y >= 0 && end.y <= 0) {
      const t = -start.y / segmentVector.y;
      if (t < closest) { closest = t; hit = { point: new THREE.Vector3(start.x, start.y, start.z).addScaledVector(segmentVector, t), normal: new THREE.Vector3(0, 1, 0), target: null, distance: segmentLength * t, score: 0, material: 'earth' }; }
    }
    if (segmentVector.z < -1e-9 && start.z >= -547 && end.z <= -547) {
      const t = (-547 - start.z) / segmentVector.z, x = start.x + segmentVector.x * t, y = start.y + segmentVector.y * t;
      if (t < closest && Math.abs(x) < 42 && y < 18) hit = { point: new THREE.Vector3(x, y, -547), normal: new THREE.Vector3(0, 0, 1), target: null, distance: segmentLength * t, score: 0, material: 'earth' };
    }
    return hit;
  }
  function impact(hit, weapon = {}) {
    if (!hit) return null;
    const amount = clamp(Number(weapon.impact) || 1, .2, 4), target = hit.target;
    if (target) {
      const dx = hit.localX ?? hit.point.x - target.center.x, dy = hit.localY ?? hit.point.y - target.center.y;
      target.hits.push({ x: dx, y: dy, score: hit.score, caliber: weapon.caliber || '', weaponId: weapon.id || '', time: elapsed });
      if (target.hits.length > 1000) target.hits.shift();
      if (target.type === 'paper') {
        const { ctx, canvas } = target.art, px = (dx / target.width + .5) * canvas.width, py = (.5 - dy / target.height) * canvas.height;
        const radius = clamp(2.2 + amount * 3.5, 2.7, 15);
        ctx.save(); ctx.translate(px, py); ctx.rotate(rng() * TAU);
        ctx.fillStyle = '#f0e5ca'; ctx.beginPath();
        for (let i = 0; i < 15; i++) { const a = i / 15 * TAU, r = radius * (1.35 + rng() * .75); i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#322f27'; ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * (.76 + rng() * .25), 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8d826b'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore(); target.art.texture.needsUpdate = true;
        chips(hit.point, Math.min(7, 2 + Math.ceil(amount)), amount * .45, '#d7c7a4'); dust(hit.point, amount * .35, '#d0c7ad');
      } else if (target.type === 'steel') {
        const { ctx, canvas } = target.art, px = (dx / target.width + .5) * canvas.width, py = (.5 - dy / target.height) * canvas.height;
        ctx.fillStyle = '#343e39'; ctx.beginPath(); ctx.ellipse(px, py, 4 + amount * 6, 3 + amount * 5, rng() * TAU, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#f5e1b655'; ctx.lineWidth = 2; ctx.stroke(); target.art.texture.needsUpdate = true;
        target.swingVelocity += .4 + amount * .28; chips(hit.point, 7 + Math.floor(amount * 4), amount, '#ffdca0', true); dust(hit.point, .3, '#aeb4a6');
      } else {
        target.active = false; target.mesh.visible = false; chips(hit.point, 18, amount * .7, '#7eab89'); dust(hit.point, .5, '#b6cbac');
      }
    } else { dust(hit.point, amount); chips(hit.point, 5 + Math.floor(amount * 2), amount * .5, '#9e8e6b'); }
    const result = { score: hit.score || 0, material: hit.material, targetId: target?.id || null, hitPoint: hit.point.clone(), point: hit.point.clone(), center: target?.center.clone() || null };
    events.push({ type: 'impact', ...result, position: hit.point.clone(), weaponId: weapon.id, distance }); return result;
  }
  function rayTargets(origin, direction, weapon) { const end = new THREE.Vector3(origin.x, origin.y, origin.z).addScaledVector(direction, 1200); const hit = hitTest(origin, end); return hit; }
  function drainEvents() { return events.splice(0, events.length); }
  function update(dt, time) {
    if (disposed) return; dt = clamp(dt, 0, .06); elapsed = typeof time === 'number' ? time : elapsed + dt;
    const positions = flagGeo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1], strength = (x + .525) / 1.05;
      positions.setZ(i, Math.sin(elapsed * 2.9 - x * 6.2 + y) * .10 * strength + Math.sin(elapsed * 1.5) * .035 * strength);
    }
    positions.needsUpdate = true;
    for (const target of targetLists.steel) {
      target.swingVelocity += (-target.swingAngle * 15 - target.swingVelocity * 1.8) * dt; target.swingAngle += target.swingVelocity * dt; target.swing.rotation.x = target.swingAngle;
      const length = -target.mesh.position.y, a = target.swingAngle;
      target.center.y = 2.13 - length * Math.cos(a) - TARGET_FACE_DEPTH.steel * Math.sin(a);
      target.center.z = -distance - length * Math.sin(a) + TARGET_FACE_DEPTH.steel * Math.cos(a);
    }
    for (const p of dustPool) if (p.life > 0) {
      p.life -= dt; const age = 1 - p.life / p.max;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.size * (.25 + age * 2.5)); p.sprite.material.opacity = Math.max(0, (1 - age) * .45); if (p.life <= 0) p.sprite.visible = false;
    }
    let dirty = false;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]; if (p.life <= 0) continue; dirty = true; p.life -= dt;
      p.vy -= 7.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      dummy.position.set(p.x, Math.max(.008, p.y), p.z); dummy.rotation.set(p.life * 4, p.life * 3, p.life * 7); dummy.scale.setScalar(p.life > 0 ? p.size * Math.min(1, p.life / .15) : 0); dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix);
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
  setDistance(distance); setTargetType(targetType);
  return { root, targets, sun, ambient, spawn: { x: 0, y: 1.65, z: 3.5 }, update, setDistance, setTargetType, resetTargets, hitTest, impact, rayTargets, drainEvents, dispose, get distance() { return distance; }, get targetType() { return targetType; } };
}
