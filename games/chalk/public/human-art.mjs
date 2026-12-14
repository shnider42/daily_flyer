import { personAppearance } from './person-appearance.mjs';

// Chalk's figures are built as small, articulated cloth-and-equipment shapes.
// The same anatomy helpers are used for the fallen poses. All coordinates are
// local to the actor and face +X; nothing here mutates simulation state.
const TAU = Math.PI * 2;
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const torsoCache = new Map(), headCache = new Map(), upperCache = new Map(), armsCache = new Map(), legCache = new Map();
export const HUMAN_ART_LIMITS = Object.freeze({ torsos: 96, heads: 96, uppers: 128, arms: 256, legs: 256, rasterScale: 3 });

function polygon(ctx, points, fill, outline, width = .65) {
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (outline) { ctx.lineWidth = width; ctx.strokeStyle = outline; ctx.stroke(); }
}
function line(ctx, x1, y1, x2, y2, color, width = .7) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function ellipse(ctx, x, y, rx, ry, angle, color, outline, width = .6) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, TAU); ctx.fillStyle = color; ctx.fill();
  if (outline) { ctx.lineWidth = width; ctx.strokeStyle = outline; ctx.stroke(); }
}
function panel(ctx, x, y, w, h, color, outline, radius = .65) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fillStyle = color; ctx.fill();
  if (outline) { ctx.lineWidth = .55; ctx.strokeStyle = outline; ctx.stroke(); }
}
function material(appearance, field, fallback) { return appearance[field] || fallback; }
function roleOf(actor, profile) { return profile?.id || actor.role || actor.kind || 'rifleman'; }
function unarmed(actor) { return actor.team === 'civilian' || actor.team === 'survivor'; }
function commander(actor) { return actor.commander === true || actor.commander === undefined && actor.role === 'leader'; }
function hasCanvas() { return typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined' && typeof document.createElement === 'function'; }

/** Cache only fixed material layers. Legs, hands, recoil and posture are still
 * posed every frame. Eviction is bounded and never invalidates the whole set. */
function cachedLayer(ctx, cache, key, limit, bounds, draw) {
  if (!hasCanvas()) { draw(ctx); return; }
  let layer = cache.get(key);
  if (layer) { cache.delete(key); cache.set(key, layer); }
  else {
    let surface;
    const scale = HUMAN_ART_LIMITS.rasterScale, width = bounds[2] * scale, height = bounds[3] * scale;
    if (typeof OffscreenCanvas !== 'undefined') surface = new OffscreenCanvas(width, height);
    else if (typeof document !== 'undefined' && document.createElement) {
      surface = document.createElement('canvas'); surface.width = width; surface.height = height;
    }
    const context = surface?.getContext?.('2d');
    if (!context) { draw(ctx); return; }
    context.scale(scale, scale); context.translate(-bounds[0], -bounds[1]);
    context.lineJoin = 'round'; context.lineCap = 'round'; draw(context);
    layer = { surface, bounds };
    if (cache.size >= limit) cache.delete(cache.keys().next().value);
    cache.set(key, layer);
  }
  const [x, y, w, h] = layer.bounds;
  ctx.drawImage(layer.surface, x, y, w, h);
}

function drawClothSegment(ctx, start, end, width1, width2, fill, light, dark, outline, detail) {
  const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
  if (length < .01) return;
  const nx = -dy / length, ny = dx / length, ux = dx / length, uy = dy / length;
  const a = width1 / 2, b = width2 / 2;
  polygon(ctx, [
    [start[0] + nx * a + ux * .2, start[1] + ny * a + uy * .2],
    [end[0] + nx * b - ux * .5, end[1] + ny * b - uy * .5],
    [end[0] + ux * .35, end[1] + uy * .35],
    [end[0] - nx * b - ux * .4, end[1] - ny * b - uy * .4],
    [start[0] - nx * a + ux * .2, start[1] - ny * a + uy * .2],
    [start[0] - ux * .45, start[1] - uy * .45],
  ], fill, outline, .6);
  if (!detail) return;
  polygon(ctx, [
    [start[0] + nx * a * .45, start[1] + ny * a * .45],
    [end[0] + nx * b * .4 - ux * .7, end[1] + ny * b * .4 - uy * .7],
    [end[0] - nx * b * .85 - ux * .4, end[1] - ny * b * .85 - uy * .4],
    [start[0] - nx * a * .65 + ux * .7, start[1] - ny * a * .65 + uy * .7],
  ], dark);
  line(ctx, start[0] + nx * a * .6 + ux * .7, start[1] + ny * a * .6 + uy * .7,
    end[0] + nx * b * .65 - ux * 1.1, end[1] + ny * b * .65 - uy * 1.1, light, .55);
}

function drawBoot(ctx, appearance, outline, detail) {
  polygon(ctx, [[-1.4, -1.6], [1.4, -1.85], [3.2, -1.25], [3.5, .9], [2.5, 1.7], [-1.1, 1.55]], '#282e26', outline, .65);
  polygon(ctx, [[-1.15, -1.3], [1.3, -1.45], [2.85, -.85], [2.6, 1], [-.9, 1.1]], material(appearance, 'boots', '#454739'));
  if (detail) {
    line(ctx, -.8, -.9, 1.7, -.9, material(appearance, 'bootLight', '#787660'), .65);
    line(ctx, -.6, -.6, -.4, .7, material(appearance, 'bootLight', '#787660'), .45);
    line(ctx, .4, -.7, .5, .7, material(appearance, 'bootLight', '#787660'), .45);
  }
}

function drawHand(ctx, appearance, outline, detail) {
  polygon(ctx, [[-1.2, -1.3], [.85, -1.5], [2.1, -.7], [2.2, .55], [.9, 1.3], [-1.1, 1]], appearance.skin, outline, .5);
  if (detail) {
    line(ctx, -.6, -.65, 1.4, -.6, material(appearance, 'skinLight', appearance.skin), .6);
    line(ctx, -.2, .7, .85, .85, material(appearance, 'skinDark', appearance.gear), .5);
  }
}

/** A clothed upper/lower limb with an actual joint, cuff and hand or boot.
 * points are supplied by the pose, so the fallen renderer can use the same
 * clothing and proportions without sharing the living animation. */
export function drawPersonLimb(ctx, appearance, { points, kind = 'sleeve', width = 4, boot = false, hand = false, detail = true } = {}) {
  if (!Array.isArray(points) || points.length < 2) return;
  const trousers = kind === 'trouser', outline = material(appearance, 'outline', '#2c322a');
  const fill = trousers ? material(appearance, 'trousers', appearance.uniform) : appearance.uniform;
  const light = trousers ? material(appearance, 'trouserLight', '#a7a084') : material(appearance, 'clothLight', '#b8b192');
  const dark = trousers ? material(appearance, 'trouserDark', appearance.gear) : material(appearance, 'clothDark', appearance.gear);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = 0; i < points.length - 1; i++) {
    const rolled = !trousers && appearance.sleeves === 'rolled' && i === points.length - 2;
    drawClothSegment(ctx, points[i], points[i + 1], width * (i ? .9 : 1), width * (i ? .72 : .88),
      rolled ? appearance.skin : fill, rolled ? material(appearance, 'skinLight', appearance.skin) : light,
      rolled ? material(appearance, 'skinDark', appearance.gear) : dark, outline, detail);
  }
  const last = points.at(-1), before = points.at(-2), angle = Math.atan2(last[1] - before[1], last[0] - before[0]);
  if (points.length > 2 && detail) {
    const joint = points[1], previous = points[0], a = Math.atan2(joint[1] - previous[1], joint[0] - previous[0]);
    ctx.save(); ctx.translate(joint[0], joint[1]); ctx.rotate(a);
    line(ctx, -.6, -width * .26, .6, width * .29, dark, .7);
    line(ctx, -1.4, -width * .18, -.5, width * .21, light, .45); ctx.restore();
  }
  if (boot) {
    ctx.save(); ctx.translate(last[0], last[1]); ctx.rotate(angle);
    drawBoot(ctx, appearance, outline, detail);
    ctx.restore();
  } else if (hand) {
    ctx.save(); ctx.translate(last[0], last[1]); ctx.rotate(angle);
    drawHand(ctx, appearance, outline, detail);
    ctx.restore();
  }
  ctx.restore();
}

function pouch(ctx, appearance, x, y, w, h, detail) {
  panel(ctx, x, y, w, h, appearance.gear, material(appearance, 'gearDark', '#394431'), .55);
  if (detail) {
    polygon(ctx, [[x + .3, y + .4], [x + w - .3, y + .4], [x + w - .5, y + 1.7], [x + .5, y + 1.5]], material(appearance, 'gearLight', '#929579'));
    line(ctx, x + .7, y + h - .6, x + w - .6, y + h - .6, material(appearance, 'gearDark', '#394431'), .55);
  }
}

export function drawPersonTorso(ctx, actor, appearance, { x = 0, y = 0, angle = 0, fallen = false, profile = null, detail = true } = {}) {
  const role = roleOf(actor, profile), civilian = unarmed(actor), military = appearance.military;
  const outline = material(appearance, 'outline', '#2c322a'), clothLight = material(appearance, 'clothLight', '#b8b192');
  const clothDark = material(appearance, 'clothDark', appearance.gear), gearDark = material(appearance, 'gearDark', '#394431');
  const gearLight = material(appearance, 'gearLight', '#929579');
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.scale(finite(appearance.length, 1) * (fallen ? 1.16 : 1), finite(appearance.width, 1));
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // A pack projects behind the waist instead of replacing the torso silhouette.
  if (!civilian && appearance.pack) {
    polygon(ctx, [[-14, -4.8], [-12.3, -6], [-7, -5.7], [-5.9, -3.5], [-6.4, 4.6], [-8, 6], [-13.6, 5.1]], appearance.gear, outline, .9);
    polygon(ctx, [[-13.4, -4.4], [-8, -4.8], [-7.5, 3.8], [-12.8, 4]], gearLight);
    panel(ctx, -13, -2.8, 4.1, 5.8, appearance.gear, gearDark);
    line(ctx, -11.5, -5.1, -11.5, 4.5, gearDark, .9);
    if (detail) { line(ctx, -12.9, -3, -9.3, -3, gearLight, .75); line(ctx, -12.9, 2.9, -9.2, 2.9, gearLight, .6); }
  }
  if (!civilian && role === 'anti_tank') {
    polygon(ctx, [[-16.5, -12], [-12, -12], [-11.8, 11.5], [-16.4, 11.5]], '#47513e', outline, .85);
    panel(ctx, -17.5, -12.3, 6.8, 2.5, '#303d31', outline, .6);
    panel(ctx, -17.1, 9.3, 6, 2.8, '#384536', outline, .6);
    line(ctx, -15.4, -8.7, -15.3, 8.4, '#9b9d78', .9);
    line(ctx, -16.7, -2, -12, -2, '#aaa386', 1.5);
  }

  const hem = civilian && appearance.civilianStyle === 'tunic' ? -11.4 : -8.8;
  polygon(ctx, [[hem, -4.9], [-5.8, -6.5], [-1.5, -8.5], [3.6, -8], [6, -4.6], [5.2, -2],
    [5.5, 2.8], [5.8, 5], [3.3, 8.3], [-1.8, 8], [-6.5, 6], [hem - .2, 4.2]], appearance.uniform, outline, .9);
  polygon(ctx, [[hem + .5, 2.9], [-5.6, 3], [-.5, 5.9], [4.7, 4.6], [3.1, 7.7], [-1.8, 7.4], [-6.2, 5.5], [hem + .2, 3.9]], clothDark);
  polygon(ctx, [[hem + .6, -4.1], [-5.3, -5.8], [-1.2, -7.8], [2.6, -7.5], [.7, -5.5], [-5.4, -3.8]], clothLight);
  if (detail) {
    line(ctx, -4.7, -5.6, -2, -3.3, clothDark, .65);
    line(ctx, -5.5, 4, -3.2, 3.1, clothLight, .6);
    line(ctx, .2, -7.8, 3.8, -5.7, clothDark, .75);
    line(ctx, .2, 7.4, 3.5, 5.5, clothDark, .75);
    line(ctx, hem + .8, -3.6, hem + .8, 3.1, clothDark, .7);
  }
  // The belt and split cloth hem establish the hips between the two legs.
  line(ctx, -7.3, -4.7, -7.3, 4.8, civilian ? clothDark : gearDark, 1.7);
  panel(ctx, -8.3, -.9, 1.9, 1.8, civilian ? '#877a60' : gearLight, outline, .25);

  if (civilian) {
    if (appearance.civilianStyle === 'jacket') {
      polygon(ctx, [[-5.9, -4.4], [2.6, -5.7], [4.3, -2.2], [-6.1, -.7]], clothDark);
      polygon(ctx, [[-6.1, 1], [4.2, 1.9], [2.9, 5.8], [-5.9, 4.1]], clothDark);
      line(ctx, -6.5, 0, 4.4, 0, clothLight, 1);
    } else {
      line(ctx, -6.6, 0, 4.8, 0, clothDark, .65);
      if (detail) { line(ctx, -3, -.5, -3, .5, clothLight, .7); line(ctx, .4, -.5, .4, .5, clothLight, .7); }
    }
    line(ctx, 3, -4, 4.7, -1.8, clothLight, .8); line(ctx, 3.1, 4, 4.8, 1.7, clothDark, .9);
    if (detail) { panel(ctx, -1.8, -5.2, 2.9, 2, appearance.uniform, clothDark, .2); line(ctx, -1.5, -4.7, .8, -4.7, clothLight, .5); }
    ctx.restore(); return;
  }

  if (military && detail) {
    // Sparse, authored camo flecks read as cloth rather than noisy camouflage.
    polygon(ctx, [[-2.9, -7.4], [-1.3, -7.6], [-.4, -6.5], [-1.1, -5.6], [-2.5, -6.1]], '#757e60');
    polygon(ctx, [[1, 6.2], [3.8, 5.7], [3.1, 7.2], [1.5, 7.4]], appearance.pattern === 2 ? '#b4aa87' : '#6f795d');
    if (appearance.pattern) polygon(ctx, [[-7, -3.7], [-5.5, -4.6], [-4.1, -3.6], [-5, -2.4]], '#b3a483');
  }

  const vestWidth = role === 'heavy' ? 7.2 : actor.kind === 'flanker' ? 4.5 : 5.6;
  polygon(ctx, [[-6.9, -vestWidth + .7], [-4.7, -vestWidth], [1.6, -vestWidth], [3.9, -3.9], [4.4, -1.9],
    [4.1, 3.6], [1.9, vestWidth], [-5.8, vestWidth - .1], [-7, 3]], appearance.gear, gearDark, .8);
  polygon(ctx, [[-5.9, -vestWidth + 1], [.6, -vestWidth + .8], [2.1, -3], [1.2, 3.9], [-5.8, 3.7]], gearLight);
  polygon(ctx, [[-4.9, -3.8], [.4, -3.8], [1.7, -2.2], [1.5, 2.9], [.2, 4], [-4.9, 3.7]], appearance.gear, gearDark, .55);
  line(ctx, 2.4, -6.7, 3.6, -3.5, gearDark, 2.1); line(ctx, 2.5, 6.5, 3.6, 3.2, gearDark, 2.1);
  if (detail) {
    line(ctx, -4.5, -2.7, .1, -2.7, gearLight, .55);
    line(ctx, -4.5, -.9, .6, -.9, gearLight, .55);
    line(ctx, -4.5, 1, .6, 1, gearLight, .55);
    line(ctx, -4.5, 2.8, .1, 2.8, gearDark, .65);
    line(ctx, 2.4, -6.4, 3.3, -3.8, gearLight, .7);
  }
  pouch(ctx, appearance, -6.5, -6.1, 2.8, 3.5, detail);
  pouch(ctx, appearance, -6.6, 2.6, 2.9, 3.7, detail);
  if (role === 'heavy') {
    panel(ctx, -.5, -9, 5.3, 3.3, '#626b53', gearDark, 1);
    panel(ctx, -.5, 5.9, 5.4, 3.3, '#626b53', gearDark, 1);
    line(ctx, .2, -8.2, 3.9, -8.2, gearLight, .7); line(ctx, .2, 6.7, 3.9, 6.7, gearLight, .7);
  } else if (role === 'grenadier') {
    for (let i = 0; i < 4; i++) {
      panel(ctx, -10.1, -5.9 + i * 3.2, 2.8, 2.4, '#818169', gearDark, .65);
      line(ctx, -9.4, -5.4 + i * 3.2, -8, -5.4 + i * 3.2, '#c3b994', .6);
    }
  } else if (role === 'support' || actor.kind === 'gunner') {
    pouch(ctx, appearance, -10, 5, 5, 4.7, detail);
    if (detail) for (let i = 0; i < 4; i++) line(ctx, -8.9 + i * .8, 5.5, -8.9 + i * .8, 6.8, '#b8a779', .45);
  } else if (role === 'sniper' || actor.kind === 'sniper') {
    polygon(ctx, [[-9.3, -5.5], [-5.6, -8.2], [-2.9, -7.8], [-5.4, -4], [-8, -1.6], [-8.8, 5.9], [-10.3, 4.2]], '#929b78', gearDark, .6);
    if (detail) { line(ctx, -8.4, -5.2, -5.4, -6.8, '#b1b797', .7); line(ctx, -8.1, -2.8, -6.2, -4.4, '#5e6b4f', .7); }
  }
  if (role === 'medic' || actor.kind === 'medic') {
    panel(ctx, -11.8, -4.6, 5.1, 7.4, '#7b8163', gearDark, .9);
    panel(ctx, -11.2, -3.6, 3.7, 3.7, '#c7c7a5', gearDark, .25);
    line(ctx, -9.35, -3.1, -9.35, -.4, '#556348', .9); line(ctx, -10.6, -1.75, -8.1, -1.75, '#556348', .9);
  }
  if (commander(actor) || actor.team === 'allied' && actor.role === 'leader') {
    panel(ctx, -7.7, -9.5, 3.3, 4.5, '#394938', outline, .5);
    line(ctx, -6.8, -9.2, -10.8, -14.8, '#29382b', .8);
    line(ctx, -5.8, -8.2, -5.8, -6.7, '#adb593', .65);
    if (detail) { line(ctx, 1, -7.6, 1.7, -8.1, '#d0c8a2', .7); line(ctx, 1.7, -8.1, 2.6, -7.7, '#d0c8a2', .7); }
  }
  // A short shoulder strap crosses the carried kit with a buckle, not a stripe.
  line(ctx, -7.4, -5.2, 3.4, 4.7, gearDark, 1.25);
  if (detail) { line(ctx, -7.1, -5.1, -2.1, -.6, gearLight, .45); panel(ctx, -1.7, -.6, 1.7, 1.6, '#9d9c7a', gearDark, .2); }
  ctx.restore();
}

export function drawPersonHead(ctx, appearance, { x = 0, y = 0, angle = 0, faceDown = false, helmet = true, detail = true } = {}) {
  const outline = material(appearance, 'outline', '#2c322a'), skinDark = material(appearance, 'skinDark', '#77553c');
  const skinLight = material(appearance, 'skinLight', appearance.skin), clothLight = material(appearance, 'clothLight', '#b8b192');
  const gearDark = material(appearance, 'gearDark', '#394431'), gearLight = material(appearance, 'gearLight', '#929579');
  const headwear = appearance.headwear === 'helmet' && !helmet ? 'bare' : appearance.headwear;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(finite(appearance.headScale, 1), finite(appearance.headScale, 1));
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  polygon(ctx, [[-5.6, -2.2], [-2.3, -2.7], [-1.8, 2.6], [-5.1, 2.3]], skinDark, outline, .6);
  polygon(ctx, [[-3.2, -2.8], [.9, -3.6], [3.3, -2.6], [4.6, -1.2], [5.4, -.35], [4.6, .55], [4, 2.1], [1.6, 3.1], [-2.7, 2.6], [-4, .5]], appearance.skin, outline, .6);
  if (!faceDown && detail) {
    polygon(ctx, [[1.4, -2.6], [3, -2], [4.2, -.8], [4.7, -.25], [3.8, .2], [2.9, -.7]], skinLight);
    line(ctx, 2, 2, 3.7, 1.4, skinDark, .6);
  }
  ellipse(ctx, .1, -3.2, 1.1, .7, 0, appearance.skin, skinDark, .45);
  ellipse(ctx, -.1, 3, 1, .75, 0, skinDark);

  if (headwear === 'helmet') {
    polygon(ctx, [[-4.9, -2.5], [-3, -4.5], [.7, -4.7], [3.4, -3.4], [4.15, -1], [3.8, 2.9], [1.3, 4.6], [-2.2, 4.3], [-4.5, 2.3]], appearance.uniform, gearDark, 1.05);
    polygon(ctx, [[-4.1, -2.3], [-2.6, -3.7], [.4, -3.9], [2.6, -2.9], [1.2, -1.8], [-2.4, -1.8]], clothLight);
    polygon(ctx, [[-3.9, 1.7], [-1.8, 3.6], [1.3, 3.9], [3.2, 2.5], [3.4, .2], [.8, 1.8], [-2.2, 2]], material(appearance, 'clothDark', appearance.gear));
    polygon(ctx, [[-2.3, -1.4], [1.1, -2.1], [2.7, -.7], [1.7, 1.9], [-1.9, 1.4]], appearance.uniform);
    if (detail) {
      line(ctx, -3.1, -3.5, .8, -3.7, '#d0c7a6', .55);
      line(ctx, -3.3, .9, -1.8, 1.4, '#7d8567', .7);
      line(ctx, 3.5, -2.2, 3.5, 2.1, gearDark, .9);
      panel(ctx, -.3, -4.45, 2.3, .9, gearDark, null, .2);
      panel(ctx, -.4, 3.45, 2.4, .9, gearDark, null, .2);
      line(ctx, -4.3, -.1, -3.4, .6, gearLight, .7);
    }
  } else if (headwear === 'wrap') {
    polygon(ctx, [[-5.1, -2.8], [-2.5, -4.2], [1.6, -3.7], [3.3, -1.9], [3.7, 1.4], [1.3, 3.8], [-2.9, 3.8], [-5, 1.2]], material(appearance, 'scarf', '#b5aa90'), gearDark, .7);
    polygon(ctx, [[-4.5, 2], [-2.6, 2.5], [-4.7, 5.5], [-6.2, 4.3]], material(appearance, 'scarf', '#b5aa90'), gearDark, .5);
    if (detail) {
      line(ctx, -3.9, -2.4, 2.3, -1.3, '#d1c6a7', .8);
      line(ctx, -4.1, .2, 2.5, .8, '#82785f', .7);
      line(ctx, -3, 2.5, 1.2, 2.3, '#d0c2a1', .65);
    }
  } else if (headwear === 'cap') {
    polygon(ctx, [[1.7, -3.2], [5.6, -2.3], [6.3, .6], [5.3, 2.5], [2.2, 2.8]], appearance.gear, gearDark, .65);
    polygon(ctx, [[-4.6, -2.3], [-2.6, -3.8], [.6, -3.7], [2.7, -2.2], [3.2, .9], [1.7, 3.1], [-2.8, 3.1], [-4.6, 1.1]], appearance.gear, outline, .7);
    if (detail) { line(ctx, -2.9, -2.8, 1.1, -2.4, gearLight, .75); line(ctx, -.3, -2.7, .4, 2.5, gearDark, .6); }
  } else {
    polygon(ctx, [[-4.3, -2.1], [-2.8, -3.5], [.2, -3.6], [2, -2.7], [1.8, -1.5], [2.5, -.5], [1.2, .7], [2, 2.2], [.3, 3], [-2.6, 2.6], [-4.3, .9]], appearance.hair, outline, .6);
    if (detail) {
      line(ctx, -2.8, -2.2, -.3, -2.5, '#82705a', .55);
      line(ctx, -3.1, -.9, -1.5, -1.6, '#5b503d', .6);
    }
    if (faceDown) polygon(ctx, [[.5, -2.3], [3.5, -1.8], [3.7, .7], [1.4, 2.2], [.4, .4]], appearance.hair);
  }
  ctx.restore();
}

function weaponType(actor, profile) {
  const role = roleOf(actor, profile);
  return profile?.weapon === 'support' || actor.kind === 'gunner' || role === 'support' || role === 'heavy' ? 'support' :
    role === 'sniper' || actor.kind === 'sniper' ? 'sniper' : role === 'grenadier' ? 'grenadier' :
      actor.kind === 'flanker' || role === 'night' ? 'compact' : 'rifle';
}

function drawWeapon(ctx, type, irregular, detail) {
  const length = type === 'sniper' ? 34 : type === 'support' ? 30 : type === 'compact' ? 21 : 24;
  const metal = '#303a31', edge = '#89927c', dark = '#1e2a24', furniture = irregular ? '#77634a' : '#4a5340';
  polygon(ctx, [[2.7, .1], [7.4, -.25], [8.2, 3.1], [3.3, 4.2], [2.5, 3.6]], furniture, dark, .75);
  polygon(ctx, [[7, -.45], [15.7, -.5], [17, .35], [17, 3.2], [7.5, 3.35]], metal, dark, .65);
  panel(ctx, 16.1, .05, (type === 'support' ? 8.3 : type === 'sniper' ? 7.6 : 4.7), 2.6, furniture, dark, .35);
  line(ctx, 19, 1.4, length, 1.4, dark, type === 'support' ? 2.3 : 1.75);
  line(ctx, length - 1.7, .55, length - 1.7, 2.25, dark, .9);
  polygon(ctx, [[10, 3.1], [13.2, 3.1], [12.4, 6.1], [10.2, 5.8]], furniture, dark, .55);
  if (type === 'support') {
    panel(ctx, 10.7, 3.4, 7, 5.1, '#707858', dark, .7);
    line(ctx, 12, 4.6, 16.2, 4.6, '#a0a480', .6);
    line(ctx, 20, -1, 23.4, -1, dark, 1.5);
  } else if (type === 'sniper') {
    panel(ctx, 10.2, -1.7, 10.6, 2.9, '#52634b', dark, .6);
    panel(ctx, 19.1, -1.95, 2.2, 3.3, '#738c74', dark, .4);
    line(ctx, 11.6, -1, 18.6, -1, '#a1ac92', .55);
  } else if (type === 'grenadier') {
    panel(ctx, 13.1, 3.7, 9.1, 2.8, '#657153', dark, .7);
    line(ctx, 15, 4.25, 20.5, 4.25, '#9ba181', .6);
  }
  if (detail) {
    line(ctx, 8.2, .3, 15.8, .3, edge, .65);
    line(ctx, 17.3, .6, length - 2.5, .6, '#7b856e', .45);
    line(ctx, 6, 1.2, 7, 1.2, '#9b9b7a', .6);
    for (let i = 0; i < 3; i++) line(ctx, 17.7 + i * 1.15, .5, 17.7 + i * 1.15, 2.3, dark, .4);
  }
}

/** The same firearm can be carried, slung or laid on the ground. The dropped
 * pose owns placement; this helper owns its unchanged shape and materials. */
export function drawPersonWeapon(ctx, actor, { profile = null, appearance = personAppearance(actor), detail = true } = {}) {
  const type = weaponType(actor, profile);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  drawWeapon(ctx, type, !appearance.military, detail);
  if (type === 'support') {
    line(ctx, 24.5, 1.4, 27.4, -2.2, '#293a2d', 1.2);
    line(ctx, 24.5, 1.4, 27.4, 5, '#293a2d', 1.2);
  }
  ctx.restore();
}

export function drawPersonNightVision(ctx, appearance, { x = 0, y = 0, angle = 0, raised = false, powered = false } = {}) {
  const offset = raised ? .1 : 4;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(finite(appearance.headScale, 1), finite(appearance.headScale, 1));
  line(ctx, offset, -3, offset, 3.3, '#29382d', 1.4);
  panel(ctx, offset - 1.1, -4.2, 3.2, 2.4, '#384c38', '#243328', .5);
  panel(ctx, offset - 1.1, 1.5, 3.2, 2.4, '#384c38', '#243328', .5);
  const glass = powered && !raised ? '#b4c9a0' : '#77876a';
  line(ctx, offset + 1.6, -3.7, offset + 1.6, -2.3, glass, .8);
  line(ctx, offset + 1.6, 2, offset + 1.6, 3.4, glass, .8);
  ctx.restore();
}

function drawLivingArms(ctx, actor, appearance, profile, pose) {
  const { civilian, frightened, braced, reloading, observing, reach, swing, width, detail } = pose;
  if (!civilian) {
    const supportY = reloading ? 6.4 : observing ? 4.5 : 2.8;
    drawPersonLimb(ctx, appearance, { points: [[2.4, -7.3 * width], [7.1, braced ? -9.6 : -7.3], [9.3, observing ? -4.1 : -.7]], width: 3.8 * width, hand: true, detail });
    drawPersonLimb(ctx, appearance, { points: [[2.1, 7.1 * width], [6.8, reloading ? 9.2 : braced ? 9.4 : 7.4], [reach, supportY]], width: 3.8 * width, hand: true, detail });
    if (observing) {
      ctx.save(); ctx.translate(-6, 8.6); ctx.rotate(.18); drawWeapon(ctx, 'rifle', false, detail); ctx.restore();
      panel(ctx, 7.5, -6, 7.7, 4.1, '#293c31', '#192a23', .75);
      panel(ctx, 7.5, 1.9, 7.7, 4.1, '#293c31', '#192a23', .75);
      line(ctx, 10.5, -1.9, 10.5, 1.9, '#8e9d80', 2);
      line(ctx, 14.7, -4.9, 14.7, -2.9, '#8fae9b', .8); line(ctx, 14.7, 2.9, 14.7, 4.9, '#8fae9b', .8);
    } else {
      const type = weaponType(actor, profile);
      ctx.save(); if (reloading) ctx.rotate(.16);
      drawWeapon(ctx, type, !appearance.military, detail);
      if (type === 'support') {
        const spread = braced ? 6 : 3.6;
        line(ctx, 24.5, 1.4, 27.4, 1.4 - spread, '#293a2d', 1.2); line(ctx, 24.5, 1.4, 27.4, 1.4 + spread, '#293a2d', 1.2);
      }
      ctx.restore();
    }
  } else if (frightened) {
    drawPersonLimb(ctx, appearance, { points: [[1, -7.5 * width], [6.6, -9.3], [9.5, -3.4]], width: 3.6 * width, hand: true, detail });
    drawPersonLimb(ctx, appearance, { points: [[1.2, 7.2 * width], [6.2, 9], [9, 3.8]], width: 3.6 * width, hand: true, detail });
  } else {
    drawPersonLimb(ctx, appearance, { points: [[1.3, -7.5 * width], [3.1 + swing, -10], [6.7 + swing, -9]], width: 3.5 * width, hand: true, detail });
    drawPersonLimb(ctx, appearance, { points: [[1.2, 7.3 * width], [3.5 - swing, 9.6], [6.3 - swing, 9.6]], width: 3.5 * width, hand: true, detail });
  }
}

function drawLivingHead(ctx, actor, appearance, profile, pose) {
  drawPersonHead(ctx, appearance, { x: pose.cowering ? 5.6 : 4.4, angle: pose.cowering ? -.07 : pose.braced ? .035 : 0, detail: pose.detail });
  if (!pose.civilian && (profile?.hasNightVision || roleOf(actor, profile) === 'night')) {
    drawPersonNightVision(ctx, appearance, { x: 4.4, raised: !actor.nightVision, powered: !!actor.nightVision });
  }
}

function drawLivingBone(ctx, appearance, start, end, boneLength, width, foot) {
  const outline = material(appearance, 'outline', '#2c322a'), fill = material(appearance, 'trousers', appearance.uniform);
  const light = material(appearance, 'trouserLight', '#a7a084'), dark = material(appearance, 'trouserDark', appearance.gear);
  const key = `${fill}:${light}:${dark}:${outline}:${width.toFixed(3)}:${boneLength.toFixed(3)}:${foot ? `${appearance.boots}:${appearance.bootLight}` : 'knee'}`;
  const height = Math.max(10, Math.ceil(width) + 4);
  ctx.save(); ctx.translate(start[0], start[1]); ctx.rotate(Math.atan2(end[1] - start[1], end[0] - start[0]));
  cachedLayer(ctx, legCache, key, HUMAN_ART_LIMITS.legs, [-2, -height / 2, boneLength + 6, height], target => {
    drawClothSegment(target, [0, 0], [boneLength, 0], width * (foot ? .9 : 1), width * (foot ? .72 : .88), fill, light, dark, outline, true);
    target.save(); target.translate(boneLength, 0);
    if (foot) drawBoot(target, appearance, outline, true);
    else {
      line(target, -.6, -width * .26, .6, width * .29, dark, .7);
      line(target, -1.4, -width * .18, -.5, width * .21, light, .45);
    }
    target.restore();
  });
  ctx.restore();
}

function drawLivingLeg(ctx, appearance, hip, desiredFoot, bend, width, length) {
  // Fixed-length bones let the knee articulate continuously without stretching
  // the person's boots or allocating one texture for every animation frame.
  const upper = 6.6 * length, lower = 6.2 * length;
  const dx = desiredFoot[0] - hip[0], dy = desiredFoot[1] - hip[1], distance = Math.max(.001, Math.hypot(dx, dy));
  const reach = clamp(distance, Math.abs(upper - lower) + .01, upper + lower - .01), ux = dx / distance, uy = dy / distance;
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const outward = Math.sqrt(Math.max(0, upper * upper - along * along)) * bend;
  const knee = [hip[0] + ux * along - uy * outward, hip[1] + uy * along + ux * outward];
  const foot = [hip[0] + ux * reach, hip[1] + uy * reach];
  drawLivingBone(ctx, appearance, hip, knee, upper, width, false);
  drawLivingBone(ctx, appearance, knee, foot, lower, width, true);
}

export function drawLivingPerson(ctx, actor, { time = 0, appearance = personAppearance(actor), profile = null, kick = 0, reducedMotion = false, touch = false, menu = false } = {}) {
  const civilian = unarmed(actor), role = roleOf(actor, profile);
  const speed = Math.hypot(finite(actor.vx), finite(actor.vy)), walk = !!actor.moving || speed > 3;
  const frightened = actor.team === 'civilian' && (['sheltered', 'cowering'].includes(actor.civilianState) || finite(actor.panicked) > 0);
  const cowering = frightened && !walk, braced = !walk && (actor.kind === 'gunner' && actor.braced || !civilian && role === 'support' && actor.tactic === 'contact');
  const running = walk && (speed > 130 || actor.sprinting || frightened);
  const animation = reducedMotion || menu ? 0 : finite(time), motion = !reducedMotion && !menu;
  const stride = motion && walk ? Math.sin(animation * (running ? 17 : 13) + appearance.phase) * (running ? 4.8 : 3.3) : 0;
  const moveAngle = speed > 3 ? Math.atan2(finite(actor.vy), finite(actor.vx)) - finite(actor.angle) : 0;
  const stepX = stride * Math.cos(moveAngle), stepY = stride * Math.sin(moveAngle) * .7;
  const breath = motion && !walk ? Math.sin(animation * 2.5 + appearance.phase) * .18 : 0;
  const detail = true, width = finite(appearance.width, 1), length = finite(appearance.length, 1);
  const reloading = !civilian && finite(actor.reloadTimer) > 0, observing = !civilian && role === 'grenadier' && !!actor.observing;
  const recoil = motion && !reloading && !civilian ? clamp(finite(kick), 0, 4.5) : 0;
  // Only tiny hand motion is bucketed. Knees, feet, aiming, breathing and
  // recoil retain their live values; a walking phase never creates a bitmap.
  const reach = reloading ? Math.round((6 + (motion ? Math.sin(animation * 6.5 + appearance.phase) * 1.1 : 0)) * 2) / 2 : observing ? 8.2 : 14.2;
  const swing = civilian && walk && !frightened ? Math.round(stride * .6) : 0;
  const pose = { civilian, frightened, braced, cowering, reloading, observing, reach, swing, width, detail };
  const torsoKey = `${appearance.materialKey || appearance.key}:${actor.team || ''}:${role}:${actor.kind || ''}:${+commander(actor)}`;
  const headKey = `${appearance.materialKey || appearance.key}:${+cowering}:${+braced}:${+!!actor.nightVision}:${+!!profile?.hasNightVision}`;
  const armsKey = `${torsoKey}:${+frightened}:${+braced}:${+reloading}:${+observing}:${reach}:${swing}`;

  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ellipse(ctx, -.4, 3.5, cowering ? 12 : braced ? 16 : 14, cowering ? 9 : 10.5, -.1, touch ? 'rgba(17,22,18,.48)' : 'rgba(21,27,22,.35)');
  if (cowering) ctx.scale(.88, .86);
  const legSpread = braced ? 8.2 : cowering ? 7 : 5.7, back = braced ? -17 : cowering ? -9.5 : -14.1;
  drawLivingLeg(ctx, appearance, [-6.5 * length, -3.7 * width], [back * length + stepX, -legSpread - .6 + stepY], 1, 4.5 * width, length);
  drawLivingLeg(ctx, appearance, [-6.4 * length, 3.5 * width], [(back - .9) * length - stepX, legSpread + .9 - stepY], -1, 4.5 * width, length);
  ctx.translate(breath + (running ? .5 : braced ? .7 : 0), 0);

  if (recoil === 0 && !reloading && !(civilian && walk && !frightened)) {
    // The common, steady upper body is one blit. It still has all the same
    // folds, hands, straps and helmet layers as the separated firing pose.
    const key = `${armsKey}:${headKey}`;
    cachedLayer(ctx, upperCache, key, HUMAN_ART_LIMITS.uppers, [-23, -20, 64, 40], target => {
      drawPersonTorso(target, actor, appearance, { profile, detail });
      drawLivingArms(target, actor, appearance, profile, pose);
      drawLivingHead(target, actor, appearance, profile, pose);
    });
  } else {
    cachedLayer(ctx, torsoCache, torsoKey, HUMAN_ART_LIMITS.torsos, [-23, -20, 40, 40], target => drawPersonTorso(target, actor, appearance, { profile, detail }));
    ctx.save(); if (recoil) { ctx.translate(-recoil, 0); ctx.rotate(-recoil * .009); }
    cachedLayer(ctx, armsCache, armsKey, HUMAN_ART_LIMITS.arms, [-8, -14, 46, 34], target => drawLivingArms(target, actor, appearance, profile, pose)); ctx.restore();
    cachedLayer(ctx, headCache, headKey, HUMAN_ART_LIMITS.heads, [-4, -9, 22, 20], target => drawLivingHead(target, actor, appearance, profile, pose));
  }
  ctx.restore();
}
