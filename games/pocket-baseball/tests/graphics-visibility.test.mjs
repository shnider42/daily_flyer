import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BallparkRenderer, outfieldSeatPosition } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { BaseballGame } from '../public/engine.mjs';
import { getRoster } from '../public/rosters.mjs';
import { PARKS, getWallSegments } from '../public/parks.mjs';
import { getParkScenery } from '../public/park-scenery.mjs';
import { getOutfieldStandSurfaces } from '../public/exterior-props.mjs';

// Inspect actual scene/material lifetimes with inert canvas textures. These
// checks do not stand in for browser rasterization or device GPU measurements.
const context = new Proxy({}, {
  get: (target, key) => key === 'createRadialGradient' || key === 'createLinearGradient'
    ? () => ({ addColorStop() {} }) : target[key] ?? (() => {}),
  set: (target, key, value) => (target[key] = value, true),
});
const canvas = () => ({ width: 1, height: 1, clientWidth: 430, clientHeight: 932,
  getContext: () => context, removeEventListener() {} });
globalThis.document = { createElement: canvas };
globalThis.devicePixelRatio = 1;

function scene() {
  const r = Object.create(BallparkRenderer.prototype);
  Object.assign(r, { canvas: canvas(), width: 430, height: 932, dpr: 1, quality: 'auto', touch: true,
    frameAverage: 1 / 60, adaptiveScale: 1, frameCount: 0, menuTime: 0, lastTick: -1,
    models: new Map(), runnerModels: [], lastBoard: '', wasMenu: true, materials: new Map(), parkId: 'harbor',
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(51, 430 / 932, .075, 700),
    look: new THREE.Vector3(), targetCamera: new THREE.Vector3(), targetLook: new THREE.Vector3(), scratch: new THREE.Vector3(),
    geometries: { box: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.SphereGeometry(1, 10, 8),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 8), plane: new THREE.PlaneGeometry(1, 1), disc: new THREE.CircleGeometry(1, 24) },
    updateBoard() {}, renderer: { setSize() {}, setPixelRatio() {}, dispose() {},
      render(s, c) { s.updateMatrixWorld(true); c.updateMatrixWorld(true); } },
  });
  r.buildActors(); r.buildGuides(); r.buildEffects(); return r;
}

function runnerState() {
  const state = new BaseballGame({ park: 'harbor', humanSides: [0, 1] }).state;
  const person = getRoster(0, state).lineup[0];
  state.runners = [{ ...person, playerId: person.id, id: 41, base: 1, fromBase: 1,
    targetBase: 2, pathPosition: 1.2, x: 16.3, z: 22.5, prevX: 16.34, prevZ: 22.46 }];
  return state;
}

test('baserunners default to one-quarter opacity without fading a shared uniform, defender or ball', () => {
  const r = scene(), state = runnerState(), before = JSON.stringify(state);
  r.render(state, 1 / 60, { selectedRunnerId: 41 });
  const runner = r.runnerModels[0];
  assert.equal(runner.runnerOpacity, .25);
  assert(runner.runnerMaterials.size > 0 && runner.runnerMaterials.size <= 6);
  for (const [original, material] of runner.runnerMaterials) {
    assert.notEqual(material, original);
    assert.equal(material.opacity, original.opacity * .25);
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);
    assert.equal(material.side, THREE.FrontSide);
  }
  assert.equal(r.rigMaterial.opacity, 1);
  assert.equal(r.rigMaterial.transparent, false);
  assert.equal(r.batter.frontLabel.material.opacity, 1);
  assert.equal(r.ball.material.opacity, 1);
  assert.equal(r.ball.material.depthTest, true);
  assert(r.ball.renderOrder > runner.group.renderOrder);
  assert.equal(r.runnerSelection.visible, true);
  assert.equal(JSON.stringify(state), before);
  r.dispose();
});

test('changing runner visibility reuses materials and 100 percent restores their original depth behavior', () => {
  const r = scene(), state = runnerState();
  r.render(state, 1 / 60, {});
  const runner = r.runnerModels[0], variants = [...runner.runnerMaterials.values()];
  let disposed = 0;
  for (const material of variants) material.addEventListener('dispose', () => disposed++);
  const geometry = runner.ownedGeometries.slice();
  for (let i = 0; i < 80; i++) {
    const opacity = [1, .1, .5, .25][i % 4];
    r.render(state, 1 / 60, { runnerOpacity: opacity, replay: { active: i % 2 === 0 } });
    assert.deepEqual([...runner.runnerMaterials.values()], variants);
    assert.deepEqual(runner.ownedGeometries, geometry);
    for (const binding of runner.runnerBindings) assert.equal(binding.mesh.material, opacity === 1 ? binding.original : binding.faded);
  }
  r.render(state, 1 / 60, { runnerOpacity: 1 });
  for (const binding of runner.runnerBindings) {
    assert.equal(binding.mesh.material.opacity, binding.original.opacity);
    assert.equal(binding.mesh.material.depthWrite, binding.original.depthWrite);
  }
  assert.equal(disposed, 0);
  r.dispose();
  assert.equal(disposed, variants.length, 'cached variants still release when 100% is selected');
});

test('celebrations using the same runner template remain solid and the opening menu remains safe', () => {
  const r = scene(), state = runnerState();
  r.render(state, 1 / 60, { runnerOpacity: .1 });
  const runner = r.runnerModels[0];
  Object.assign(state, { phase: 'result', time: 2, play: { stage: 'settled' },
    homeRun: { id: 'solid-celebration', active: false, settledAt: 1, battingSide: 0,
      batter: getRoster(0, state).lineup[0], celebrationAllowed: true,
      celebrationStyle: 'salute', celebrationDuration: 3 } });
  r.render(state, 1 / 60, { runnerOpacity: .1 });
  const lead = r.celebrationModels[0];
  assert.equal(lead.ownedGeometries[0], runner.ownedGeometries[0]);
  assert.equal(lead.runnerMaterials, undefined);
  assert.equal(lead.frontLabel.material.opacity, 1);
  lead.body.traverse(mesh => { if (mesh.isMesh && !mesh.material.map) assert.equal(mesh.material.opacity, 1); });
  assert.doesNotThrow(() => r.render(state, 1 / 60, { menu: true, runnerOpacity: .1 }));
  assert.doesNotThrow(() => r.render(null, 1 / 60, { menu: true, runnerOpacity: .1 }));
  assert(r.celebrationModels.every(model => !model.group.visible));
  assert(r.runnerModels.every(model => !model.group.visible));
  r.dispose();
});

test('park detail tiers preserve every physical wall, reuse buffers, and keep scene transforms finite', () => {
  const r = scene(); r.buildSky(); r.buildParkScene();
  for (const parkId of Object.keys(PARKS)) {
    r.setPark(parkId);
    const walls = r.wallMeshes.slice(), exterior = r.exteriorMesh, groups = r.sceneryLayers.slice();
    const geometry = groups.flatMap(layer => layer.children.filter(mesh => mesh.geometry).map(mesh => mesh.geometry));
    const counts = [];
    for (const quality of ['low', 'auto', 'high', 'low', 'high']) {
      r.setQuality(quality);
      counts.push(r.getDiagnostics().sceneryItems);
      assert.equal(r.getDiagnostics().sceneryItems, getParkScenery(parkId, quality).items.length);
      assert.deepEqual(r.sceneryLayers, groups);
      assert.deepEqual(groups.flatMap(layer => layer.children.filter(mesh => mesh.geometry).map(mesh => mesh.geometry)), geometry);
      assert.deepEqual(r.wallMeshes, walls); assert.equal(r.exteriorMesh, exterior);
      assert.equal(r.wallMeshes.length, getWallSegments(parkId).length);
      const batches = groups.flatMap(layer => layer.children.filter(mesh => mesh.name.startsWith('scenery-batch:')));
      assert(batches.length <= 3);
      for (const mesh of batches) for (const attribute of Object.values(mesh.geometry.attributes)) assert(attribute.array.every(Number.isFinite));
      const state = new BaseballGame({ park: parkId }).state;
      assert.doesNotThrow(() => r.render(state, 1 / 60, { menu: true }));
      r.scene.traverse(object => assert(object.matrixWorld.elements.every(Number.isFinite)));
    }
    assert(counts[0] < counts[1] && counts[1] < counts[2]);
    assert.equal(r.skyline.visible, parkId === 'fenway');
  }
  r.dispose();
});

test('changing parks disposes old scenic geometry and signs without disposing shared primitives', () => {
  const r = scene(); r.buildParkScene();
  let geometryDisposals = 0, textureDisposals = 0, sharedDisposals = 0;
  const geometries = new Set(), textures = new Set();
  for (const group of r.sceneryLayers) group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material?.map) textures.add(object.material.map);
  });
  assert(geometries.size > 0); assert(textures.size > 0);
  for (const geometry of geometries) geometry.addEventListener('dispose', () => geometryDisposals++);
  for (const texture of textures) texture.addEventListener('dispose', () => textureDisposals++);
  r.geometries.box.addEventListener('dispose', () => sharedDisposals++);
  r.setPark('wrigley');
  assert.equal(geometryDisposals, geometries.size);
  assert.equal(textureDisposals, textures.size);
  assert.equal(sharedDisposals, 0);
  r.dispose(); assert.equal(sharedDisposals, 1);
});

test('Maple houses and treehouse accents share the same mirrored location, and Wrigley has one fitted header', () => {
  const r = scene(), houses = [], trunks = [], headers = [];
  const box = r.box.bind(r), mesh = r.mesh.bind(r), sign = r.sign.bind(r);
  r.box = (color, x, y, z, width, height, depth, ...rest) => {
    if (width === 19 && depth === 13 && z >= 108 && z <= 117) houses.push({ x, y, z });
    return box(color, x, y, z, width, height, depth, ...rest);
  };
  r.mesh = (kind, color, x, y, z, ...rest) => {
    if (kind === 'cylinder' && new THREE.Color(color).getHex() === 0x776047) trunks.push({ x, y, z });
    return mesh(kind, color, x, y, z, ...rest);
  };
  r.sign = (text, ...rest) => { if (text === 'WRIGLEY FIELD' && rest[0] === 0 && rest[1] > 18) headers.push(rest); return sign(text, ...rest); };
  r.setPark('maple');
  const scenery = getParkScenery('maple', 'high');
  assert.equal(houses.length, 5);
  for (const [i, house] of houses.entries()) {
    const porch = scenery.items.find(item => item.id.endsWith(`house-porch-fascia-${i}`));
    assert(porch); assert.equal(house.x, -porch.x); assert.equal(house.z, porch.z + 9);
  }
  const floor = scenery.items.find(item => item.id.endsWith('treehouse-floor'));
  assert(floor); assert(trunks.some(trunk => trunk.x === -floor.x && trunk.z === floor.z));
  r.setPark('wrigley'); assert.equal(headers.length, 1);
  assert.equal(headers[0][1], 20.7);
  r.dispose();
});

test('outfield seating draws the physical treads once in both backends and places spectators on them', () => {
  const r=scene(),software=new CompatibilityRenderer(canvas());
  const key=(x,y,z)=>[x,y,z].map(n=>n.toFixed(3)).join(',');
  for(const park of ['fenway','wrigley','harbor','yankee']){
    r.setPark(park);software.setPark(park);
    const surfaces=getOutfieldStandSurfaces(park),painted=software.static.filter(p=>p.colliderId);
    assert.equal(painted.length,surfaces.length);
    for(let i=0;i<surfaces.length;i++)assert.deepEqual(painted[i].points,surfaces[i].points);
    const attribute=r.exteriorMesh.geometry.attributes.position,vertices=new Set();
    for(let i=0;i<attribute.count;i++)vertices.add(key(attribute.getX(i),attribute.getY(i),attribute.getZ(i)));
    for(const surface of surfaces)for(const point of surface.points)assert(vertices.has(key(Math.fround(-point.x),Math.fround(point.y),Math.fround(point.z))),`${park} has a collision corner missing from the permanent 3D seating`);
    const treads=surfaces.filter(p=>p.id.endsWith('-tread'));
    for(let i=0;i<40;i++){
      const seat=outfieldSeatPosition(park,i),tread=treads[(i*37)%treads.length];
      assert.equal(seat.y,tread.points[0].y+.45);
      assert(seat.x>=Math.min(...tread.points.map(p=>p.x))-1e-6&&seat.x<=Math.max(...tread.points.map(p=>p.x))+1e-6);
      assert(seat.z>=Math.min(...tread.points.map(p=>p.z))-1e-6&&seat.z<=Math.max(...tread.points.map(p=>p.z))+1e-6);
    }
  }
  r.dispose();software.dispose();
});
