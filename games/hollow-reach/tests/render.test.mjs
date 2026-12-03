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
