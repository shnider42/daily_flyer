import * as THREE from './vendor/three.module.js';
import {segmentCylinderHit} from './physics.mjs';

// A deliberately small destruction layer: authored props can break, while
// terrain, buildings and quest landmarks keep their original geometry.
export const DEBRIS_CAP = 72;
const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const randomAt = n => {const v = Math.sin(n * 127.13 + 31.7) * 43758.5453; return v - Math.floor(v);};

const PLACEMENTS = {
  earth: [
    ['crate', 29, 43, 1.05], ['crate', 34, 44, .95], ['crate', 35, 38, 1.1],
    ['boulder', 43, 25, 1.7], ['boulder', 38, 12, 2.1], ['boulder', 12, 15, 1.5],
    ['boulder', 45, -9, 1.8], ['boulder', 65, -11, 2.2], ['crate', 66, -31, 1.0],
    ['boulder', -43, -42, 2.2], ['boulder', -50, -63, 1.9], ['boulder', -75, -51, 2.1],
    ['boulder', 78, -106, 2.3], ['boulder', 103, -108, 2.0], ['boulder', 87, -132, 2.5],
  ],
  namek: [
    ['crate', 16, 58, 1.0], ['crate', 20, 59, 1.1], ['boulder', 35, -7, 2.1],
    ['boulder', 59, -15, 2.2], ['boulder', -53, -31, 2.0], ['boulder', -82, -45, 2.3],
    ['boulder', 71, -79, 2.0], ['boulder', 90, -103, 2.4],
  ],
  kaio: [],
};

function rockGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const v = .87 + randomAt(x * 8 + y * 4 + z * 12) * .21;
    p.setXYZ(i, x * v, y * (.84 + v * .17), z * v);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function crateBraces() {
  const vertices = [], normals = [], object = new THREE.Object3D();
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  // Reinforced edges and two diagonal face braces remain one instanced draw.
  const bars = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) bars.push([x, 0, z, .12, 2.05, .12, 0]);
  for (const y of [-.94, .94]) for (const z of [-1.02, 1.02]) bars.push([0, y, z, 2.13, .16, .12, 0]);
  for (const z of [-1.03, 1.03]) bars.push([0, 0, z, .14, 2.7, .1, -.76]);
  for (const [x, y, z, sx, sy, sz, rz] of bars) {
    object.position.set(x, y, z); object.rotation.set(0, 0, rz); object.scale.set(sx, sy, sz); object.updateMatrix();
    const part = box.clone().applyMatrix4(object.matrix);
    vertices.push(...part.attributes.position.array); normals.push(...part.attributes.normal.array); part.dispose();
  }
  box.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return result;
}

function makeBatch(group, geometry, color, count, name, transparent = false) {
  const material = new THREE.MeshToonMaterial({color, transparent, depthWrite: !transparent});
  const batch = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
  batch.name = name; batch.count = count; batch.castShadow = !transparent; batch.receiveShadow = !transparent;
  // Destruction can change instance bounds after the initial static scene.
  batch.frustumCulled = false; batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(batch);
  return batch;
}

export function createDestructibleScenery(parent, {worldId, getHeight, colliders, protectedAreas = [], destroyed = []}) {
  const group = new THREE.Group(); group.name = 'destructible-scenery'; group.userData.noBatch = true; parent.add(group);
  const records = [], byId = new Map(), object = new THREE.Object3D(), white = new THREE.Color(0xffffff), tint = new THREE.Color();
  const disabledMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const placements = PLACEMENTS[worldId] || [];
  for (let i = 0; i < placements.length; i++) {
    const [kind, x, z, size] = placements[i], y = getHeight(x, z), r = kind === 'crate' ? size * 1.18 : size * .94;
    // Authoring must never strand a mentor, collectible, enemy or arrival point.
    if (y < .8 || protectedAreas.some(p => Math.hypot(x - p.x, z - p.z) < r + (p.r || 2.2))) continue;
    if (colliders.some(c => Math.hypot(x - c.x, z - c.z) < r + c.r + .4)) continue;
    const id = `${worldId}-${kind}-${i + 1}`, maxHp = kind === 'crate' ? 32 : Math.round(65 + size * 18);
    const height = y + (kind === 'crate' ? size * 2 : size * 2.1);
    const collider = {x, z, r, height, kind: 'breakable', destructibleId: id};
    const record = {id, kind, name: kind === 'crate' ? 'Wooden crate' : 'Fractured boulder', x, z, y, r, height, size, hp: maxHp, maxHp, destroyed: false, collider, index: 0, yaw: randomAt(i + 2) * TAU};
    records.push(record); byId.set(id, record); colliders.push(collider);
  }
  const rocks = records.filter(r => r.kind === 'boulder'), crates = records.filter(r => r.kind === 'crate');
  rocks.forEach((r, i) => r.index = i); crates.forEach((r, i) => r.index = i);
  const stoneColor = worldId === 'namek' ? 0x8db9c3 : 0xcbb38b;
  const stone = makeBatch(group, rockGeometry(), stoneColor, rocks.length, 'breakable-boulders');
  const wood = makeBatch(group, new THREE.BoxGeometry(2, 2, 2), 0xb98a4c, crates.length, 'breakable-crates');
  const braces = makeBatch(group, crateBraces(), 0x6b4b2a, crates.length, 'crate-braces');
  const cracks = makeBatch(group, new THREE.BoxGeometry(.055, 1, .06), 0x4f4539, rocks.length * 3, 'boulder-cracks');
  const rubble = makeBatch(group, new THREE.IcosahedronGeometry(1, 0), 0xffffff, records.length * 3, 'broken-scenery');
  const debris = makeBatch(group, new THREE.IcosahedronGeometry(1, 0), 0xffffff, DEBRIS_CAP, 'scenery-debris', true);
  debris.castShadow = false; debris.visible = false;
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(DEBRIS_CAP), 1);
  debris.geometry.setAttribute('debrisAlpha', alpha);
  debris.material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float debrisAlpha; varying float vDebrisAlpha;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDebrisAlpha = debrisAlpha;');
    shader.fragmentShader = 'varying float vDebrisAlpha;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vDebrisAlpha;');
  };
  debris.material.customProgramCacheKey = () => 'rising-earth-debris-alpha-v1';
  const particles = Array.from({length: DEBRIS_CAP}, () => ({life: 0, duration: 1, pos: new THREE.Vector3(), velocity: new THREE.Vector3(), spin: new THREE.Vector3(), rotation: new THREE.Vector3(), size: 0}));
  let cursor = 0, impactCount = 0;
  for (let i = 0; i < DEBRIS_CAP; i++) debris.setMatrixAt(i, disabledMatrix);

  function matrix(batch, index, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    object.position.set(x, y, z); object.scale.set(sx, sy, sz); object.rotation.set(rx, ry, rz); object.updateMatrix();
    batch.setMatrixAt(index, object.matrix); batch.instanceMatrix.needsUpdate = true;
  }
  function markColor(batch, index, color) {batch.setColorAt(index, color); batch.instanceColor.needsUpdate = true;}
  function syncRecord(record) {
    const {x, y, z, size, index, yaw, kind, destroyed: broken} = record, damage = 1 - record.hp / record.maxHp;
    const batch = kind === 'crate' ? wood : stone;
    if (broken) batch.setMatrixAt(index, disabledMatrix);
    else matrix(batch, index, x, y + size, z, size, size * (kind === 'crate' ? 1 : 1.02), size, 0, yaw, damage * .04);
    tint.copy(white).multiplyScalar(1 - damage * .25); markColor(batch, index, tint); batch.instanceMatrix.needsUpdate = true;
    if (kind === 'crate') {
      if (broken) braces.setMatrixAt(index, disabledMatrix);
      else matrix(braces, index, x, y + size, z, size, size, size, 0, yaw, damage * .04);
      braces.instanceMatrix.needsUpdate = true;
    } else {
      for (let c = 0; c < 3; c++) {
        if (broken || damage < .28) cracks.setMatrixAt(index * 3 + c, disabledMatrix);
        else {
          const a = yaw + c / 3 * TAU;
          matrix(cracks, index * 3 + c, x + Math.sin(a) * size * .87, y + size * (1 + c * .1), z + Math.cos(a) * size * .87, 1, size * (.75 + damage * .4), 1, 0, a, c % 2 ? .48 : -.42);
        }
      }
      cracks.instanceMatrix.needsUpdate = true;
    }
    const rubbleIndex = records.indexOf(record) * 3;
    for (let k = 0; k < 3; k++) {
      if (!broken) rubble.setMatrixAt(rubbleIndex + k, disabledMatrix);
      else {
        const a = yaw + k / 3 * TAU, d = size * .5, xx = x + Math.sin(a) * d, zz = z + Math.cos(a) * d;
        matrix(rubble, rubbleIndex + k, xx, getHeight(xx, zz) + size * .13, zz, size * .42, size * .18, size * (kind === 'crate' ? .18 : .37), .15, a, .09);
        markColor(rubble, rubbleIndex + k, tint.set(kind === 'crate' ? 0x947246 : stoneColor));
      }
    }
    rubble.instanceMatrix.needsUpdate = true;
  }
  records.forEach(syncRecord);

  function emit(record, broken, options) {
    const n = broken ? (record.kind === 'crate' ? 9 : 14) : 4, seed = ++impactCount * 101;
    const direction = options.direction, pushX = Number.isFinite(direction?.x) ? clamp(direction.x, -1, 1) : 0;
    const pushZ = Number.isFinite(direction?.z) ? clamp(direction.z, -1, 1) : 0;
    const slicing = options.kind === 'disc';
    const point = options.point;
    const impact = !broken && point && [point.x, point.y, point.z].every(Number.isFinite) && Math.hypot(point.x - record.x, point.z - record.z) < record.size * 2.5 ? point : null;
    debris.visible = true;
    for (let k = 0; k < n; k++) {
      const index = cursor++ % DEBRIS_CAP, p = particles[index], a = randomAt(seed + k) * TAU, force = 1.8 + randomAt(seed + k + 40) * (broken ? 5 : 2);
      p.duration = 1.4 + randomAt(seed + k + 10) * 1.25; p.life = p.duration;
      p.size = (broken ? .16 : .07) + randomAt(seed + k + 20) * (broken ? .22 : .08);
      p.pos.set(record.x + Math.sin(a) * record.size * .4, record.y + record.size * (broken ? .9 : 1.2), record.z + Math.cos(a) * record.size * .4);
      if (impact) p.pos.set(impact.x + Math.sin(a) * .1, impact.y, impact.z + Math.cos(a) * .1);
      p.velocity.set(Math.sin(a) * force + pushX * 2, slicing ? 1.4 + randomAt(seed + k + 30) * 2 : 2.8 + randomAt(seed + k + 30) * 5, Math.cos(a) * force + pushZ * 2);
      p.rotation.set(a, a * .7, a * .2); p.spin.set(1.3 + a, a * .5, 2.2 - a * .4);
      markColor(debris, index, tint.set(record.kind === 'crate' ? 0xb68a51 : stoneColor));
      alpha.setX(index, 1);
      matrix(debris, index, p.pos.x, p.pos.y, p.pos.z, p.size, record.kind === 'crate' ? p.size * .3 : p.size, p.size, p.rotation.x, p.rotation.y, p.rotation.z);
    }
    alpha.needsUpdate = true;
  }
  function removeCollision(record) {
    const index = colliders.indexOf(record.collider);
    if (index >= 0) colliders.splice(index, 1);
  }
  function damageDestructible(id, amount, options = {}) {
    const record = byId.get(id), value = Number(amount);
    if (!record || record.destroyed || !Number.isFinite(value) || value <= 0) return {hit: false, destroyed: false, id};
    if (!options || typeof options !== 'object') options = {};
    record.hp = Math.max(0, record.hp - value); record.destroyed = record.hp === 0;
    if (record.destroyed) removeCollision(record);
    syncRecord(record); emit(record, record.destroyed, options);
    return {hit: true, destroyed: record.destroyed, id, kind: record.kind, hp: record.hp, position: {x: record.x, y: record.y + record.size, z: record.z}};
  }
  function restoreDestroyed(ids) {
    const requested = new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
    for (const record of records) if (requested.has(record.id) && !record.destroyed) {
      record.destroyed = true; record.hp = 0; removeCollision(record); syncRecord(record);
    }
  }
  function hitDestructible(a, b, padding = .08) {
    let hit = null;
    for (const record of records) {
      if (record.destroyed) continue;
      const t = segmentCylinderHit(a, b, record.collider, record.y, padding);
      if (t >= 1 || hit && t >= hit.t) continue;
      hit = {id: record.id, t, record, point: {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t}};
    }
    return hit;
  }
  function update(dt) {
    if (!debris.visible) return;
    const step = clamp(Number(dt) || 0, 0, .1);
    let active = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]; if (p.life <= 0) continue;
      p.life = Math.max(0, p.life - step);
      if (p.life <= 0) {debris.setMatrixAt(i, disabledMatrix); alpha.setX(i, 0); continue;}
      active++;
      p.velocity.y -= 13 * step; p.pos.addScaledVector(p.velocity, step); p.rotation.addScaledVector(p.spin, step);
      const ground = getHeight(p.pos.x, p.pos.z) + p.size * .4;
      if (p.pos.y < ground) {p.pos.y = ground; p.velocity.y = Math.abs(p.velocity.y) * .22; p.velocity.x *= .75; p.velocity.z *= .75;}
      const fade = clamp(p.life / .65, 0, 1), size = p.size * Math.sqrt(fade);
      alpha.setX(i, fade); matrix(debris, i, p.pos.x, p.pos.y, p.pos.z, size, size * .7, size, p.rotation.x, p.rotation.y, p.rotation.z);
    }
    debris.instanceMatrix.needsUpdate = true; alpha.needsUpdate = true;
    debris.visible = active > 0;
  }
  restoreDestroyed(destroyed);
  return {
    group, destructibles: records, damageDestructible, hitDestructible, restoreDestroyed,
    listDestroyed: () => records.filter(r => r.destroyed).map(r => r.id),
    getDestructionStats: () => ({props: records.length, destroyed: records.filter(r => r.destroyed).length, activeDebris: particles.filter(p => p.life > 0).length, debrisCapacity: DEBRIS_CAP}),
    update,
  };
}
