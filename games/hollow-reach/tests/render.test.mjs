import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../public/render.js';

// These inspect Canvas command boundaries, not pixels or device performance.
// Geometry regressions are separately exercised in visibility.test.mjs.
class FakePath {
  constructor(source) { this.commands = [...(source?.commands || [])]; }
  moveTo(...args) { this.commands.push(['moveTo', ...args]); }
  lineTo(...args) { this.commands.push(['lineTo', ...args]); }
  closePath() { this.commands.push(['closePath']); }
  arc(...args) { this.commands.push(['arc', ...args]); }
  rect(...args) { this.commands.push(['rect', ...args]); }
}
class FakeContext {
  constructor(canvas) { this.canvas = canvas; this.clips = []; this.stack = []; this.calls = []; this.globalAlpha = 1; }
  save() { this.stack.push({clips: [...this.clips], globalAlpha: this.globalAlpha, fillStyle: this.fillStyle, strokeStyle: this.strokeStyle}); }
  restore() { Object.assign(this, this.stack.pop()); }
  clip(path) { this.clips.push(path || 'currentPath'); }
  record(name, args) { this.calls.push({name, args, clips: [...this.clips], fillStyle: this.fillStyle, strokeStyle: this.strokeStyle}); }
  createLinearGradient() { return {addColorStop() {}}; }
  createRadialGradient() { return {addColorStop() {}}; }
  createPattern() { return {}; }
  createImageData(w, h) { return {data: new Uint8ClampedArray(w * h * 4)}; }
}
for (const name of ['beginPath', 'moveTo', 'lineTo', 'closePath', 'arc', 'rect', 'ellipse', 'translate', 'scale', 'rotate', 'setTransform', 'setLineDash', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'drawImage', 'fillText', 'putImageData']) {
  FakeContext.prototype[name] = function (...args) { this.record(name, args); };
}
class FakeCanvas {
  constructor() { this.width = 800; this.height = 600; this.clientWidth = 800; this.clientHeight = 600; this.style = {}; this.ctx = new FakeContext(this); }
  getContext() { return this.ctx; }
}
function scene() {
  return {
    time: 0, power: true, player: {x: 0, y: 0, a: 0, hp: 100, maxHp: 100, weapon: 0},
    floors: [{x: -300, y: -300, w: 1000, h: 600}], rooms: [],
    walls: [{x: 90, y: -100, w: 16, h: 200}], doors: [], props: [],
    enemies: [{id: 'living', x: 160, y: 0, hp: 100, dead: false}, {id: 'body', x: 180, y: 20, hp: 0, dead: true}],
    decals: [], pickups: [], effects: [], projectiles: [], terminals: [], mapVisited: new Set()
  };
}
function withCanvas(callback) {
  const before = {document: globalThis.document, window: globalThis.window, Path2D: globalThis.Path2D};
  globalThis.document = {createElement() { return new FakeCanvas(); }};
  globalThis.window = {innerWidth: 800, innerHeight: 600, devicePixelRatio: 1};
  globalThis.Path2D = FakePath;
  try { callback(); } finally { Object.assign(globalThis, before); }
}

test('every live-information draw pass stays behind geometry and field clips at maximum visibility settings', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {brightness: 1.65, highContrast: true, reducedMotion: true});
  const passes = [];
  for (const method of ['drawDecals', 'drawEnemy', 'drawPlayer', 'drawProjectiles', 'drawEffects', 'drawEmissive']) renderer[method] = (ctx, value) => passes.push({method, value, clips: [...ctx.clips]});
  renderer.render(game, .016, {minimap: false});
  assert.equal(passes.filter(p => p.method === 'drawEnemy').length, 2, 'living and dead creature paths covered');
  for (const pass of passes) {
    assert.ok(pass.clips.includes(renderer.sightPath), `${pass.method} bypassed opaque geometry`);
    assert.ok(pass.clips.includes(renderer.fieldPath), `${pass.method} bypassed the awareness field`);
  }
  assert.equal(renderer.pointVisible(game, 160, 0), false);
}));

test('remembered exploration contains only the static atlas, never live or corpse layers', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.drawEnemy = () => {};
  renderer.render(game, .016, {minimap: false});
  game.player.a = .8; game.time = 1; game.enemies[0].x = 30;
  renderer.render(game, .016, {minimap: false});
  const images = renderer.memoryCtx.calls.filter(call => call.name === 'drawImage');
  assert.ok(images.length > 1);
  for (const image of images) assert.equal(image.args[0], renderer.staticCanvas);
}));

test('reloading checkpoint state clears stale exploration on the same Game instance', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.drawEnemy = () => {};
  renderer.render(game, .016, {minimap: false});
  const previousVisited = renderer._memoryVisited;
  game.mapVisited = new Set(['saved-room']); game.time = 0;
  renderer.render(game, .016, {minimap: false});
  assert.notEqual(renderer._memoryVisited, previousVisited);
  assert.equal(renderer._memoryVisited, game.mapVisited);
  game.time = 20; renderer.render(game, .016, {minimap: false});
  game.time = 2; renderer.render(game, .016, {minimap: false});
  assert.equal(renderer._memoryTime, 2);
}));

test('reticle never becomes an enemy detector through a wall', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.drawEnemy = () => {};
  renderer.render(game, .016, {minimap: false});
  const aim = renderer.worldToScreen(160, 0), ctx = renderer.ctx;
  ctx.calls.length = 0;
  renderer.drawReticle(ctx, game, {aim});
  assert.ok(ctx.calls.some(call => call.name === 'stroke' && call.strokeStyle === '#b9dcd6'));
  assert.equal(ctx.calls.some(call => call.name === 'stroke' && call.strokeStyle === '#e0a78c'), false);
  game.walls = []; renderer.prepareVisibility(game); ctx.calls.length = 0;
  renderer.drawReticle(ctx, game, {aim});
  assert.ok(ctx.calls.some(call => call.name === 'stroke' && call.strokeStyle === '#e0a78c'));
}));

test('off-screen or hidden explosions cannot brighten the near side of a bulkhead', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.drawEnemy = () => {};
  renderer.render(game, .016, {minimap: false});
  renderer.ctx.calls.length = 0;
  game.effects = [{type: 'explosion', x: 160, y: 0, life: .4, maxLife: .8, radius: 150}];
  renderer.drawEffects(renderer.ctx, game);
  assert.equal(renderer.ctx.calls.length, 0);
  game.effects[0].x = 40;
  renderer.drawEffects(renderer.ctx, game);
  assert.ok(renderer.ctx.calls.length > 0);
}));

test('stationary visibility is reused, while movement and changed blockers apply immediately', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.render(game, .016, {minimap: false});
  const polygon = renderer.sightPolygon;
  renderer.prepareVisibility(game);
  assert.equal(renderer.sightPolygon, polygon);
  game.player.a = .4; renderer.prepareVisibility(game);
  assert.equal(renderer.sightPolygon, polygon, 'aim changes the field, not the geometric polygon');
  game.player.x = .001; renderer.prepareVisibility(game);
  assert.notEqual(renderer.sightPolygon, polygon, 'no stale geometry even during subpixel movement');
  const moved = renderer.sightPolygon;
  game.walls[0].x = 300; renderer.prepareVisibility(game);
  assert.notEqual(renderer.sightPolygon, moved);
  assert.equal(renderer.pointVisible(game, 160, 0), true);
}));

test('opening, closing, removing or moving blockers invalidates stationary sight', () => withCanvas(() => {
  const game = scene(); game.walls = [];
  const door = {x: 90, y: -100, w: 16, h: 200, open: false}; game.doors = [door];
  const renderer = new Renderer(new FakeCanvas(), game, {reducedMotion: true});
  renderer.render(game, .016, {minimap: false});
  assert.equal(renderer.pointVisible(game, 160, 0), false);
  door.open = true; renderer.prepareVisibility(game);
  assert.equal(renderer.pointVisible(game, 160, 0), true);
  door.open = false; renderer.prepareVisibility(game);
  assert.equal(renderer.pointVisible(game, 160, 0), false);
  game.doors = []; game.props = [{kind: 'console', x: 100, y: 0, w: 20, h: 100}]; renderer.prepareVisibility(game);
  assert.equal(renderer.pointVisible(game, 160, 0), false);
  game.props[0].x = 300; renderer.prepareVisibility(game);
  assert.equal(renderer.pointVisible(game, 160, 0), true);
  game.props[0].x = 100; game.props[0].removed = true; renderer.prepareVisibility(game);
  assert.equal(renderer.pointVisible(game, 160, 0), true);
}));

test('resizing only backing resolution preserves aim and camera geometry', () => withCanvas(() => {
  const game = scene(), settings = {quality: 'balanced'}, renderer = new Renderer(new FakeCanvas(), game, settings);
  renderer.resize(2560,1440,1); renderer.camera = {x: 125, y: 80, zoom: 1.6};
  const point = renderer.screenToWorld(1810, 512), camera = {...renderer.camera};
  settings.quality = 'performance'; renderer.resize(2560,1440,1);
  assert.deepEqual(renderer.screenToWorld(1810,512), point);
  assert.deepEqual(renderer.camera, camera);
  assert.equal(renderer.canvas.style.width, '2560px');
  for (const layer of [renderer.backdropCanvas,renderer.atmosphereCanvas,renderer.menuCanvas,renderer.damageCanvas]) {
    assert.equal(layer.width,renderer.canvas.width); assert.equal(layer.height,renderer.canvas.height);
  }
}));

test('settled remains are cached behind sight and changes to damage or gore invalidate art', () => withCanvas(() => {
  const game = scene(), renderer = new Renderer(new FakeCanvas(), game, {gore:'full'});
  const body = {x:20,y:0,a:.2,dead:true,hp:0,type:'slasher',limbs:{armL:20,armR:20,legL:20,legR:20},remains:{pose:1,settled:true,crush:0}};
  renderer.render(game,.016,{minimap:false});
  renderer.drawCorpse(renderer.ctx,body); const first = renderer.remainsSprites.get(body);
  renderer.drawCorpse(renderer.ctx,body); assert.equal(renderer.remainsSprites.get(body),first);
  body.remains.crush=1; renderer.drawCorpse(renderer.ctx,body); const crushed=renderer.remainsSprites.get(body);
  assert.notEqual(crushed,first);
  renderer.settings.gore='off'; renderer.drawCorpse(renderer.ctx,body);
  assert.notEqual(renderer.remainsSprites.get(body),crushed);
  assert.equal(body.remains.crush,1,'presentation cannot change damage state');
}));

test('blood setting removes splatter while preserving mechanical limb and corpse cues', () => withCanvas(() => {
  const game=scene(),renderer=new Renderer(new FakeCanvas(),game,{gore:'off',reducedMotion:true});
  renderer.render(game,.016,{minimap:false});
  game.decals=[{x:10,y:0,kind:'blood',scale:1},{x:20,y:0,kind:'limb',part:'armL',scale:1,settled:true}];
  renderer.ctx.calls.length=0;renderer.drawDecals(renderer.ctx,game);
  assert.equal(renderer.decalSprites.has(game.decals[0]),false);
  assert.equal(renderer.decalSprites.has(game.decals[1]),true);
  assert.ok(renderer.ctx.calls.some(call=>call.name==='drawImage'));
}));

test('title and pause cadence never enter gameplay diagnostics or Auto samples', () => withCanvas(() => {
  const game=scene(),renderer=new Renderer(new FakeCanvas(),game,{reducedMotion:true});
  for(let i=0;i<3;i++)renderer.render(game,.033,{menu:true});
  assert.equal(renderer.telemetry.count,0);
  renderer.render(game,.016,{minimap:false});renderer.render(game,.016,{minimap:false});
  assert.equal(renderer.telemetry.count,1);
  renderer.autoResolution.tier=1; renderer.autoResolution.samples=75;
  renderer.render(game,.033,{paused:true});
  assert.equal(renderer.telemetry.count,1,'paused rendering does not pollute cadence');
  renderer.render(game,.016,{minimap:false});
  assert.equal(renderer.telemetry.count,0,'resume starts a fresh timing window');
  assert.equal(renderer.autoResolution.samples,0);
  assert.equal(renderer.autoResolution.tier,1,'resume retains current quality');
}));

test('gore off hides blood hit particles while retaining acid impacts and spark feedback', () => withCanvas(() => {
  const game=scene(),renderer=new Renderer(new FakeCanvas(),game,{gore:'off',reducedMotion:true});
  renderer.render(game,.016,{minimap:false});
  const effect={type:'hit',x:20,y:0,life:.2,maxLife:.4,color:'#b94443'};
  game.effects=[effect]; renderer.ctx.calls.length=0; renderer.drawEffects(renderer.ctx,game);
  assert.equal(renderer.ctx.calls.length,0);
  game.effects=[{...effect,material:'acid',gore:false,color:'#b7ce83'}]; renderer.drawEffects(renderer.ctx,game);
  assert.ok(renderer.ctx.calls.some(call=>call.name==='fill'&&call.fillStyle==='#b7ce83'));
  renderer.ctx.calls.length=0; game.effects=[{...effect,type:'spark'}]; renderer.drawEffects(renderer.ctx,game);
  assert.ok(renderer.ctx.calls.some(call=>call.name==='stroke'));
}));
