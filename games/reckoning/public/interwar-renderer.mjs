/**
 * A small, authored district for the civilian chapter.
 *
 * The drawing is original illustration of a fictional place. Its material
 * marks are seeded and cached; the map owns every physical wall and furnishing.
 * Room roofs are cut away, with their surviving eaves outside the walkable
 * floor. No decorative furniture is placed across a model route.
 */
import { INTERWAR_MAP } from './interwar-model.mjs';

const INK = '#29392f';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function random(seed) {
  let n = seed >>> 0;
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function surface(owner, width, height) {
  const canvas = owner.ownerDocument?.createElement('canvas') ||
    (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null);
  if (!canvas) throw new Error('CivilianRenderer requires a canvas document or OffscreenCanvas.');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function line(c, color, width, points) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'butt';
  c.lineJoin = 'miter';
  c.beginPath();
  c.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) c.lineTo(points[i][0], points[i][1]);
  c.stroke();
}

function poly(c, color, points) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) c.lineTo(points[i][0], points[i][1]);
  c.closePath();
  c.fill();
}

function oval(c, color, x, y, rx, ry, rotation = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rotation, 0, TAU);
  c.fill();
}

function label(c, words, x, y, size = 12, color = '#d5c6a3', align = 'left') {
  c.fillStyle = color;
  c.font = `${size}px Georgia, "Times New Roman", serif`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillText(words, x, y);
  c.textAlign = 'left';
}

function grain(c, bounds, seed, colors, count = 80, length = 9) {
  const r = random(seed);
  const { x, y, w, h } = bounds;
  for (let i = 0; i < count; i += 1) {
    const px = x + Math.floor(r() * Math.max(1, w - 2));
    const py = y + Math.floor(r() * Math.max(1, h - 1));
    rect(c, colors[i % colors.length], px, py, Math.min(x + w - px, 1 + r() * length), 1);
  }
}

function wood(c, bounds, seed = 1, vertical = false, pale = false) {
  const { x, y, w, h } = bounds;
  const r = random(seed);
  const colors = pale ? ['#a08459', '#94744c', '#ae8c5d', '#8b714d'] :
    ['#806443', '#8e7049', '#765e41', '#97774f', '#836849'];
  rect(c, '#564c37', x, y, w, h);
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  if (vertical) {
    for (let xx = x; xx < x + w; xx += 27) {
      rect(c, colors[Math.floor(r() * colors.length)], xx + 1, y, 25, h);
      line(c, '#c3a46b32', 1, [[xx + 2, y], [xx + 2, y + h]]);
      for (let yy = y - 70 + r() * 80; yy < y + h; yy += 105 + r() * 46) {
        rect(c, '#574a34', xx + 1, yy, 25, 1);
        rect(c, '#584b36', xx + 5, yy + 5, 1, 2);
        rect(c, '#584b36', xx + 21, yy + 5, 1, 2);
      }
      for (let i = 0; i < h / 11; i += 1) {
        const yy = y + r() * h;
        rect(c, i % 3 ? '#584d352a' : '#d0b77d23', xx + 5 + r() * 15, yy, 1, Math.min(14 + r() * 29, y + h - yy));
      }
    }
  } else {
    for (let yy = y; yy < y + h; yy += 23) {
      rect(c, colors[Math.floor(r() * colors.length)], x, yy + 1, w, 21);
      line(c, '#c7aa7033', 1, [[x, yy + 2], [x + w, yy + 2]]);
      for (let xx = x - 100 + r() * 110; xx < x + w; xx += 110 + r() * 80) {
        rect(c, '#514831', xx, yy + 1, 1, 21);
        rect(c, '#5d4d34', xx + 4, yy + 5, 2, 1);
        rect(c, '#5d4d34', xx + 4, yy + 17, 2, 1);
      }
      grain(c, { x, y: yy + 3, w, h: 17 }, seed + yy, ['#d0b57b2b', '#5f4e3433'], w / 9, 23);
    }
  }
  c.restore();
}

function bricks(c, bounds, seed = 1, pale = false) {
  const { x, y, w, h } = bounds;
  const r = random(seed);
  const colors = pale ? ['#94846b', '#a08c70', '#887c64', '#ac9678'] :
    ['#735d4b', '#80634d', '#6c5849', '#8b6e52', '#75634e'];
  rect(c, pale ? '#6f6c59' : '#4e5143', x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let yy = y, row = 0; yy < y + h; yy += 10, row += 1) {
    for (let xx = x - (row % 2) * 14; xx < x + w; xx += 28) {
      rect(c, colors[Math.floor(r() * colors.length)], xx + 1, yy + 1, 26, 8);
      if (r() > .4) rect(c, '#c1ab772b', xx + 3, yy + 1, 17 + r() * 5, 1);
      if (r() > .77) rect(c, '#423f3444', xx + 4 + r() * 17, yy + 4, 4, 2);
    }
  }
  c.restore();
}

function paving(c, bounds, seed = 1, large = false) {
  const { x, y, w, h } = bounds;
  const r = random(seed);
  const stepX = large ? 38 : 24, stepY = large ? 31 : 17;
  const colors = large ? ['#92917a', '#99957e', '#858872', '#a09b82', '#8c8b74'] :
    ['#6c766a', '#768071', '#7d8372', '#677469', '#828676', '#727b6e'];
  rect(c, large ? '#657261' : '#4e6055', x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let yy = y, row = 0; yy < y + h; yy += stepY, row += 1) {
    for (let xx = x - (row % 2) * stepX / 2; xx < x + w; xx += stepX) {
      const yy2 = yy + 1 + Math.floor(r() * 2);
      poly(c, colors[Math.floor(r() * colors.length)], [[xx + 3, yy2], [xx + stepX - 5, yy2], [xx + stepX - 2, yy2 + 3], [xx + stepX - 3, yy + stepY - 2], [xx + 4, yy + stepY - 1], [xx + 1, yy + stepY - 4]]);
      line(c, '#c6c0a129', 1, [[xx + 4, yy2 + 1], [xx + stepX - 5, yy2 + 1]]);
      if (r() > .56) rect(c, '#344f4033', xx + 6, yy + stepY - 4, stepX / 2, 1);
      if (r() > .8) rect(c, '#d7d1ae29', xx + 5 + r() * (stepX - 12), yy + 5, 3, 1);
    }
  }
  c.restore();
}

function parcel(c, x, y, w = 28, h = 20, pale = false) {
  rect(c, '#2c392c30', x + 3, y + 4, w, h);
  rect(c, pale ? '#b0a078' : '#9e885e', x, y, w, h);
  rect(c, '#6f674b', x, y + h - 5, w, 5);
  line(c, '#d2c69a', 1, [[x + w / 2, y], [x + w / 2, y + h]]);
  line(c, '#d2c69a', 1, [[x, y + h / 2], [x + w, y + h / 2]]);
  rect(c, '#d2c6a2', x + 4, y + 3, 8, 5);
  rect(c, '#81775a', x + 6, y + 4, 4, 1);
}

function paper(c, x, y, w, h, angle = 0, lines = 4) {
  c.save(); c.translate(x, y); c.rotate(angle);
  rect(c, '#29382b35', 2, 2, w, h);
  rect(c, '#d2c4a1', 0, 0, w, h);
  rect(c, '#b6a98a', 0, h - 2, w, 2);
  for (let n = 0; n < lines; n += 1) line(c, '#6a6d555f', 1, [[4, 5 + n * 4], [w - 4 - n % 3 * 3, 5 + n * 4]]);
  c.restore();
}

function book(c, x, y, w, h, color = '#5e7059') {
  rect(c, '#2b382b45', x + 2, y + 2, w, h);
  rect(c, color, x, y, w, h);
  rect(c, '#d0c5a2', x + 3, y + h - 4, w - 4, 3);
  rect(c, '#344b3d', x, y, 3, h);
  line(c, '#c0ad7b99', 1, [[x + 7, y + 6], [x + w - 5, y + 6]]);
}

function plant(c, x, y, size = 1, pot = '#997151', seed = 31) {
  const r = random(seed);
  oval(c, '#2b3b2b35', x + 2, y + 4, 12 * size, 5 * size);
  poly(c, pot, [[x - 9 * size, y - 9 * size], [x + 9 * size, y - 9 * size], [x + 6 * size, y + 4 * size], [x - 6 * size, y + 4 * size]]);
  oval(c, '#b29065', x, y - 9 * size, 10 * size, 4 * size);
  oval(c, '#3d4e36', x, y - 10 * size, 8 * size, 3 * size);
  for (let i = 0; i < 9; i += 1) {
    const a = i * .91, xx = x + Math.sin(a) * (7 + r() * 8) * size;
    const yy = y - (13 + r() * 17) * size;
    line(c, '#556b46', 1.5 * size, [[x, y - 10 * size], [xx, yy]]);
    oval(c, ['#587049', '#6d8050', '#81905c', '#435e44'][i % 4], xx, yy, 6 * size, 3 * size, a);
  }
}

function drain(c, x, y, width = 54, height = 17) {
  rect(c, '#46574a', x - 3, y - 3, width + 6, height + 6);
  rect(c, '#263c34', x, y, width, height);
  rect(c, '#8a8e74', x, y, width, 2);
  for (let xx = x + 4; xx < x + width - 1; xx += 7) rect(c, '#778171', xx, y + 2, 3, height - 4);
  rect(c, '#a4a18a', x + width - 3, y + 3, 2, 2);
}

function roof(c, x, y, w, h, seed) {
  const r = random(seed);
  rect(c, '#263e34', x + 10, y + 9, w, h);
  rect(c, '#45564b', x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const palette = ['#546055', '#5c6559', '#4d5c51', '#626a5b', '#4b5c52'];
  for (let yy = y; yy < y + h; yy += 17) {
    for (let xx = x - ((yy - y) / 17 % 2) * 19; xx < x + w; xx += 38) {
      rect(c, palette[Math.floor(r() * palette.length)], xx + 1, yy + 1, 36, 15);
      rect(c, '#283f3544', xx + 1, yy + 15, 36, 2);
      rect(c, '#9b9d792d', xx + 2, yy + 2, 29, 1);
      if (r() > .92) line(c, '#334b3e', 1, [[xx + 10, yy + 5], [xx + 14, yy + 11], [xx + 11, yy + 15]]);
    }
  }
  c.restore();
  line(c, '#263e34', 7, [[x, y + h], [x + w, y + h]]);
  line(c, '#929479', 2, [[x, y + h - 3], [x + w, y + h - 3]]);
  line(c, '#72806b', 3, [[x, y], [x + w, y]]);
  // Flashing, chimney and repair tiles distinguish the roofs without clutter.
  const cx = x + w * .7;
  poly(c, '#263d343f', [[cx - 7, y + 37], [cx + 30, y + 42], [cx + 62, y + 87], [cx + 20, y + 85]]);
  rect(c, '#4b5c4b', cx - 7, y + 20, 40, 45);
  bricks(c, { x: cx, y: y + 13, w: 27, h: 40 }, seed + 9);
  rect(c, '#aa9775', cx - 3, y + 10, 33, 9);
  rect(c, '#344b3c', cx + 3, y + 11, 8, 5);
  rect(c, '#344b3c', cx + 16, y + 11, 8, 5);
}

function wallWindow(c, x, y, w, h, lit = false) {
  rect(c, '#354b3e', x - 3, y - 3, w + 6, h + 8);
  rect(c, '#b3a486', x - 1, y - 1, w + 2, h + 3);
  rect(c, lit ? '#8a9171' : '#556e61', x + 3, y + 3, w - 6, h - 6);
  poly(c, lit ? '#c8c19455' : '#afbaa24f', [[x + 4, y + 4], [x + w - 4, y + 4], [x + 8, y + h - 5], [x + 4, y + h - 5]]);
  rect(c, '#b2a485', x + w / 2 - 2, y + 1, 4, h - 2);
  rect(c, '#b2a485', x + 1, y + h * .55, w - 2, 3);
  rect(c, '#d0bd96', x - 5, y + h, w + 10, 5);
}

function fascia(c, x, y, w, words, faded = false) {
  rect(c, '#293e343d', x + 3, y + 5, w, 33);
  rect(c, faded ? '#526855' : '#3d5b4c', x, y, w, 31);
  line(c, '#ac9970', 1, [[x + 3, y + 3], [x + w - 3, y + 3], [x + w - 3, y + 27], [x + 3, y + 27], [x + 3, y + 3]]);
  label(c, words, x + w / 2, y + 21, 13, faded ? '#b8b191' : '#d4c7a3', 'center');
}

function rug(c, x, y, w, h) {
  rect(c, '#594e3b47', x + 3, y + 4, w, h);
  rect(c, '#846047', x, y, w, h);
  rect(c, '#b59768', x + 6, y + 6, w - 12, h - 12);
  rect(c, '#5b6b54', x + 9, y + 9, w - 18, h - 18);
  rect(c, '#926c4e', x + 16, y + 16, w - 32, h - 32);
  for (let xx = x + 24; xx < x + w - 19; xx += 18) {
    poly(c, '#c0a879', [[xx, y + 8], [xx + 4, y + 12], [xx, y + 16], [xx - 4, y + 12]]);
    poly(c, '#c0a879', [[xx, y + h - 16], [xx + 4, y + h - 12], [xx, y + h - 8], [xx - 4, y + h - 12]]);
  }
  for (let yy = y + 25; yy < y + h - 20; yy += 19) {
    rect(c, '#c2aa7b', x + 9, yy, 7, 5);
    rect(c, '#c2aa7b', x + w - 16, yy, 7, 5);
  }
  for (let xx = x + 53; xx < x + w - 30; xx += 55) {
    for (let yy = y + 42; yy < y + h - 25; yy += 51) {
      poly(c, '#b79a67', [[xx, yy - 14], [xx + 17, yy], [xx, yy + 14], [xx - 17, yy]]);
      poly(c, '#596b51', [[xx, yy - 8], [xx + 10, yy], [xx, yy + 8], [xx - 10, yy]]);
      rect(c, '#d4b77c', xx - 2, yy - 2, 4, 4);
    }
  }
  for (let yy = y + 5; yy < y + h - 3; yy += 4) {
    line(c, '#c2ad8329', 1, [[x + 3, yy], [x + w - 3, yy]]);
    line(c, '#bba47a', 1, [[x - 4, yy], [x, yy]]);
    line(c, '#bba47a', 1, [[x + w, yy], [x + w + 4, yy]]);
  }
}

function cart(c, x, y) {
  oval(c, '#2c423746', x + 37, y + 40, 65, 19);
  for (const xx of [x, x + 74]) {
    oval(c, '#293e34', xx, y + 26, 8, 24);
    oval(c, '#a08a60', xx, y + 26, 5, 19);
    line(c, '#48533c', 2, [[xx, y + 10], [xx, y + 42]]);
  }
  rect(c, '#514d35', x - 4, y + 18, 82, 25);
  wood(c, { x: x + 1, y: y - 5, w: 72, h: 44 }, 782, false, true);
  line(c, '#4b5039', 3, [[x + 1, y + 31], [x - 43, y + 63]]);
  line(c, '#4b5039', 3, [[x + 69, y + 31], [x + 49, y + 74]]);
  for (let yy = y - 9; yy < y + 22; yy += 11) rect(c, '#9c7b4d', x - 5, yy, 84, 6);
  for (const xx of [x - 5, x + 73]) rect(c, '#5f5b3b', xx, y - 14, 6, 43);
  parcel(c, x + 6, y - 12, 28, 22);
  parcel(c, x + 38, y - 9, 29, 18, true);
}

function workshopFurniture(c, prop, year) {
  const { id, x, y, w, h } = prop;
  if (id === 'workbench') {
    rect(c, '#253b2d44', x + 5, y + 9, w, h);
    rect(c, '#514b34', x + 4, y + h - 20, w - 8, 21);
    for (let xx = x + 9; xx < x + w - 12; xx += 56) {
      rect(c, '#82643f', xx, y + h - 19, 49, 14);
      rect(c, '#c1a16b', xx + 19, y + h - 14, 12, 3);
      rect(c, '#3b4431', xx + 23, y + h - 13, 3, 3);
    }
    wood(c, { x: x - 3, y: y - 8, w: w + 6, h: h - 8 }, 683, false, true);
    rect(c, '#b7a071', x - 3, y - 8, w + 6, 3);
    rect(c, '#514a31', x - 3, y + h - 18, w + 6, 5);
    // A bench vise, hand tools, wire spools and the job book all have distinct
    // silhouettes. Their placement is kept across the two dated visits.
    rect(c, '#31483d', x + 18, y + 22, 25, 23);
    rect(c, '#6e8070', x + 13, y + 16, 35, 12);
    rect(c, '#b0ad8b', x + 13, y + 15, 35, 3);
    line(c, '#435d4a', 3, [[x + 9, y + 30], [x + 9, y + 49]]);
    line(c, '#a39c77', 2, [[x + 3, y + 47], [x + 15, y + 47]]);
    line(c, '#4d563d', 4, [[x + 77, y + 8], [x + 96, y + 32]]);
    line(c, '#a9aa8c', 7, [[x + 72, y + 3], [x + 84, y + 13]]);
    line(c, '#4f5a42', 3, [[x + 103, y + 10], [x + 123, y + 30]]);
    poly(c, '#b6b69a', [[x + 96, y + 3], [x + 101, y - 1], [x + 110, y + 8], [x + 106, y + 13]]);
    oval(c, '#5b5f43', x + 148, y + 19, 13, 10);
    oval(c, '#a28656', x + 148, y + 16, 12, 8);
    oval(c, '#4b5440', x + 148, y + 16, 4, 3);
    line(c, '#ad9865', 2, [[x + 158, y + 18], [x + 170, y + 28], [x + 163, y + 33]]);
    book(c, x + 184, y + 5, 46, 35, '#486856');
    paper(c, x + 188, y + 7, 37, 28, .02, year === 1930 ? 2 : 5);
    line(c, '#9c7951', 2, [[x + 230, y + 6], [x + 233, y + 30]]);
    if (year === 1926) {
      paper(c, x + 66, y + 35, 37, 22, -.11, 3);
      paper(c, x + 108, y + 37, 44, 20, .05, 3);
      rect(c, '#5d7158', x + 236, y + 16, 21, 25);
      rect(c, '#adac82', x + 241, y + 21, 11, 12);
    } else {
      poly(c, '#737a63', [[x + 70, y + 30], [x + 137, y + 32], [x + 143, y + 52], [x + 75, y + 49]]);
      line(c, '#adb09440', 1, [[x + 77, y + 35], [x + 132, y + 38]]);
    }
  } else if (id === 'toolbox-shelf') {
    rect(c, '#283d2f55', x + 5, y + 6, w, h);
    rect(c, '#4a6656', x, y - 9, w, h + 9);
    rect(c, '#789079', x, y - 9, w, 7);
    for (let yy = y + 3; yy < y + h - 4; yy += 17) {
      rect(c, '#66806a', x + 5, yy, w - 10, 13);
      rect(c, '#283f33', x + w / 2 - 8, yy + 5, 16, 4);
      rect(c, '#b1aa7d', x + w / 2 - 6, yy + 5, 12, 2);
    }
    rect(c, '#765a3c', x + 5, y - 20, w - 10, 18);
    rect(c, '#b59a66', x + 4, y - 21, w - 8, 5);
    line(c, '#354938', 3, [[x + 19, y - 20], [x + 19, y - 27], [x + 36, y - 27], [x + 36, y - 20]]);
    rect(c, '#d1ba87', x + 24, y - 15, 6, 5);
  } else if (id === 'cupboard') {
    rect(c, '#273b2d4a', x + 6, y + 7, w, h);
    wood(c, { x, y: y - 18, w, h: h + 18 }, 230, true);
    rect(c, '#b18d59', x - 2, y - 20, w + 4, 6);
    rect(c, '#534d32', x + w / 2 - 1, y - 12, 2, h + 5);
    for (const xx of [x + 7, x + w / 2 + 5]) {
      rect(c, '#6f6040', xx, y - 7, w / 2 - 12, h - 10);
      line(c, '#a58b57', 1, [[xx, y - 7], [xx + w / 2 - 12, y - 7], [xx + w / 2 - 12, y + h - 17]]);
    }
    rect(c, '#c5b078', x + w / 2 - 7, y + 28, 3, 10);
    rect(c, '#c5b078', x + w / 2 + 4, y + 28, 3, 10);
    if (year === 1926) { parcel(c, x + 5, y - 38, 27, 19); parcel(c, x + 36, y - 34, 28, 16, true); }
    else parcel(c, x + 7, y - 34, 29, 16);
  } else if (id === 'stove') {
    oval(c, '#263c2e4a', x + w / 2 + 5, y + h - 1, w / 2 + 5, 15);
    line(c, '#334b3f', 12, [[x + w / 2, y + 1], [x + w / 2, y - 31], [x + w / 2 + 9, y - 43], [x + w / 2 + 9, y - 76]]);
    line(c, '#6f7c66', 2, [[x + w / 2 - 3, y - 1], [x + w / 2 - 3, y - 32], [x + w / 2 + 6, y - 44], [x + w / 2 + 6, y - 76]]);
    rect(c, '#30483b', x + 5, y + 6, w - 10, h - 9);
    oval(c, '#5b6b56', x + w / 2, y + 7, w / 2 - 3, 12);
    oval(c, '#2d4638', x + w / 2, y + 6, 18, 8);
    rect(c, '#1f382d', x + 15, y + 20, w - 30, 17);
    line(c, '#74816a', 1, [[x + 16, y + 20], [x + w - 16, y + 20], [x + w - 16, y + 36]]);
    rect(c, '#a09e76', x + w - 24, y + 26, 4, 3);
    oval(c, '#9c9e81', x + 19, y + 1, 7, 4);
    rect(c, '#b7b89b', x + 13, y - 10, 13, 10);
    oval(c, '#687961', x + 19, y - 10, 7, 3);
  }
}

function customerFurniture(c, prop, year) {
  const { id, x, y, w, h } = prop;
  if (id === 'customer-table' || id === 'lamp-table') {
    rect(c, '#253b2c40', x + 5, y + 7, w, h);
    for (const xx of [x + 7, x + w - 13]) rect(c, '#504d33', xx, y + h - 23, 8, 24);
    wood(c, { x: x - 2, y: y - 11, w: w + 4, h: h - 5 }, x, false, true);
    rect(c, '#b69c68', x - 2, y - 11, w + 4, 3);
    rect(c, '#5c5134', x - 2, y + h - 17, w + 4, 6);
    if (id === 'customer-table') {
      poly(c, '#c6b994', [[x + 12, y + 4], [x + 61, y + 4], [x + 67, y + h - 12], [x + 16, y + h - 8]]);
      for (let xx = x + 18; xx < x + 60; xx += 7) line(c, '#84927755', 1, [[xx, y + 5], [xx + 5, y + h - 12]]);
      oval(c, '#8f987b', x + 43, y + 23, 19, 10);
      oval(c, '#dbcfab', x + 40, y + 19, 13, 9);
      oval(c, '#ece0b9', x + 40, y + 14, 9, 6);
      oval(c, '#89957a', x + 40, y + 12, 3, 2);
      line(c, '#cabe9c', 4, [[x + 30, y + 15], [x + 22, y + 12], [x + 22, y + 21], [x + 28, y + 23]]);
      poly(c, '#e0d4ae', [[x + 49, y + 15], [x + 61, y + 9], [x + 60, y + 14], [x + 51, y + 23]]);
      oval(c, '#dbcfac', x + 37, y + 48, 13, 7);
      oval(c, '#f1e1b8', x + 37, y + 45, 7, 5);
      oval(c, '#685e40', x + 37, y + 44, 5, 3);
      paper(c, x + 81, y + 21, 29, 33, .07, year === 1930 ? 3 : 5);
      if (year === 1926) {
        oval(c, '#435f48', x + 84, y + 3, 16, 10);
        oval(c, '#ba9f58', x + 80, y, 7, 7);
        oval(c, '#a27748', x + 91, y + 2, 6, 7);
      }
    } else {
      oval(c, '#ddd1ac', x + 34, y + 11, 27, 15);
      for (let i = 0; i < 12; i += 1) oval(c, '#ddd1ac', x + 34 + Math.cos(i * TAU / 12) * 25, y + 11 + Math.sin(i * TAU / 12) * 13, 3, 2);
      book(c, x + 46, y + 15, 18, 20, '#776e48');
    }
  } else if (id === 'sofa') {
    rect(c, '#263c2f45', x + 4, y + 8, w, h);
    rect(c, '#4a573d', x, y - 9, w, h + 3);
    rect(c, '#84916a', x + 5, y - 12, w - 10, 20);
    rect(c, '#a0a27a', x + 10, y - 11, w - 20, 3);
    for (let i = 0; i < 3; i += 1) {
      rect(c, ['#88956f', '#7d8d67', '#8b956f'][i], x + 12 + i * (w - 25) / 3, y + 9, (w - 30) / 3, h - 26);
      line(c, '#adad7e', 1, [[x + 16 + i * 35, y + 11], [x + 40 + i * 35, y + 11]]);
      rect(c, '#526b4d', x + 26 + i * 35, y + 25, 2, 2);
    }
    for (const xx of [x, x + w - 13]) {
      rect(c, '#6a7d55', xx, y + 5, 13, h - 15);
      rect(c, '#9fa477', xx + 1, y + 5, 11, 5);
    }
    poly(c, '#b3a178', [[x + 20, y + 5], [x + 43, y + 10], [x + 40, y + 29], [x + 16, y + 25]]);
    line(c, '#816d51', 1, [[x + 21, y + 9], [x + 38, y + 13], [x + 35, y + 24]]);
  } else if (id === 'customer-shelf') {
    rect(c, '#253b2e4d', x + 4, y + 4, w, h);
    wood(c, { x, y: y - 13, w, h: h + 13 }, 412, true);
    rect(c, '#4e4b32', x + 7, y - 6, w - 14, 23);
    const colors = ['#8c6b4c', '#647c5b', '#ac9665', '#5d7360', '#988160'];
    let xx = x + 12;
    for (let i = 0; i < 15; i += 1) {
      const bw = 5 + i % 4;
      rect(c, colors[i % colors.length], xx, y - 4 + i % 3 * 2, bw, 20 - i % 3 * 2);
      rect(c, '#c9b98a', xx + 1, y + 1 + i % 3 * 2, bw - 2, 1);
      xx += bw + 1;
    }
    rect(c, '#aa8d5b', x - 2, y - 15, w + 4, 6);
    rect(c, '#b29562', x + 4, y + 17, w - 8, 5);
    for (const xx2 of [x + 8, x + w / 2 + 3]) {
      rect(c, '#76643f', xx2, y + 26, w / 2 - 13, 24);
      rect(c, '#c1aa76', xx2 + w / 4 - 8, y + 32, 9, 3);
    }
    oval(c, '#d7c7a2', x + 111, y - 18, 15, 7);
    oval(c, '#899374', x + 111, y - 18, 10, 4);
    plant(c, x + 23, y - 14, .72, '#997d59', 82);
  }
}

function courtyardFurniture(c, prop) {
  const { id, x, y, w, h } = prop;
  if (id === 'courtyard-planter') {
    rect(c, '#253c2b3c', x + 6, y + 7, w, h);
    bricks(c, { x, y: y - 7, w, h: h + 5 }, 313);
    rect(c, '#b7a47d', x - 2, y - 10, w + 4, 8);
    rect(c, '#344e35', x + 7, y - 7, w - 14, 21);
    for (let i = 0; i < 8; i += 1) {
      const xx = x + 13 + i * 11;
      line(c, '#506d40', 2, [[xx, y + 3], [xx + (i % 2 ? 5 : -3), y - 18]]);
      oval(c, i % 2 ? '#728750' : '#526e46', xx + 5, y - 11, 10, 6, -.4);
      oval(c, i % 2 ? '#899661' : '#66804b', xx - 5, y - 19, 7, 4, .3);
      if (i % 3 === 0) {
        oval(c, '#b0a473', xx, y - 27, 4, 4);
        rect(c, '#d0b77c', xx - 1, y - 28, 2, 2);
      }
    }
  } else if (id === 'courtyard-pump') {
    rect(c, '#4a6250', x - 3, y + 13, w + 6, h - 10);
    rect(c, '#9b9a7d', x, y + 12, w, h - 15);
    rect(c, '#435e50', x + 6, y + 17, w - 12, h - 26);
    line(c, '#aab19a', 1, [[x + 9, y + 20], [x + 34, y + 20]]);
    rect(c, '#2d4d3e', x + 15, y - 22, 16, 45);
    rect(c, '#66806a', x + 15, y - 20, 4, 38);
    oval(c, '#8a9a78', x + 23, y - 22, 10, 4);
    line(c, '#2c4b3b', 6, [[x + 29, y - 15], [x + 39, y - 8], [x + 39, y + 4]]);
    line(c, '#889478', 2, [[x + 29, y - 18], [x + 41, y - 10], [x + 41, y + 2]]);
    line(c, '#334f3b', 4, [[x + 17, y - 20], [x + 9, y - 35], [x + 4, y - 34], [x + 4, y - 8]]);
    rect(c, '#826e48', x, y - 13, 8, 14);
  } else if (id === 'noticeboard') {
    rect(c, '#344e3d33', x + 6, y + 10, w, h);
    rect(c, '#4c543c', x + 4, y - 49, 6, h + 49);
    rect(c, '#4c543c', x + w - 10, y - 49, 6, h + 49);
    rect(c, '#7d7351', x - 5, y - 54, w + 10, 62);
    rect(c, '#4b6049', x, y - 49, w, 51);
    rect(c, '#a99b6c', x - 7, y - 58, w + 14, 6);
    paper(c, x + 5, y - 43, 23, 30, -.03, 5);
    paper(c, x + 32, y - 39, 17, 22, .07, 3);
    rect(c, '#cab887', x + 5, y - 8, 42, 2);
    rect(c, '#c4ad77', x + 10, y - 40, 2, 2);
  }
}

function civilian(c, actor, time, player = false) {
  const x = actor.x, y = actor.y;
  const facing = Number.isFinite(actor.facing) ? actor.facing : Math.PI / 2;
  const fx = Math.cos(facing), fy = Math.sin(facing);
  const side = Math.abs(fx) > .48 ? Math.sign(fx) : 0;
  const back = fy < -.46;
  const moving = !!actor.moving;
  const phase = moving ? Math.sin(time * (actor.kind === 'customer' ? 7 : 11) + (actor.seed || 0)) : 0;
  const bob = moving ? Math.abs(phase) * 1.3 : 0;
  const customer = actor.kind === 'customer';
  const delivery = actor.kind === 'delivery';
  const woman = customer || actor.kind === 'neighbour';
  const coat = player ? '#566f68' : customer ? '#8e7156' : delivery ? '#69745b' : woman ? '#85765b' : '#4e655b';
  const light = player ? '#80958a' : customer ? '#b29672' : delivery ? '#94a07a' : '#8b9a7b';
  const skin = '#c0a27b';
  const shade = '#92785c';
  oval(c, '#223b2c38', x + 3, y + 1, 13, 5);
  if (player) {
    // A small ink underline reads as selection without a combat reticle.
    line(c, '#dfd0a2aa', 1.5, [[x - 13, y + 5], [x - 7, y + 8], [x + 7, y + 8], [x + 13, y + 5]]);
  }
  c.save(); c.translate(x, y - bob);
  const stride = phase * 4;
  rect(c, '#303f32', -7 + side * 2, -10 + stride, 5, 12 - stride);
  rect(c, '#344335', 2 + side * 2, -10 - stride, 5, 12 + stride);
  rect(c, '#202f28', -9 + side * 3, -1 + stride * .55, 8, 4);
  rect(c, '#25372c', 1 + side * 3, -1 - stride * .55, 9, 4);
  if (woman) {
    poly(c, '#4d5c43', [[-7, -21], [7, -21], [12, -5], [-11, -5]]);
    line(c, '#6f7957', 1, [[-2, -20], [-4, -6]]);
    line(c, '#71815e', 1, [[4, -18], [7, -6]]);
  }
  poly(c, '#314b3d', [[-8, -29], [7, -29], [11, -23], [10, -12], [-10, -12], [-11, -23]]);
  poly(c, coat, [[-7, -30], [7, -30], [10, -23], [8, woman ? -14 : -8], [-8, woman ? -14 : -8], [-10, -23]]);
  line(c, light, 2, [[-7, -28], [-8, -21], [-7, -12]]);
  if (!back) {
    poly(c, '#c3b99a', [[-4, -30], [0, -24], [5, -30]]);
    line(c, '#3a5344', 1, [[0, -24], [1, -11]]);
    rect(c, '#b2ad83', 2, -20, 2, 2);
    rect(c, '#aaa27a', 2, -15, 2, 2);
  } else line(c, '#3d5848', 1, [[0, -28], [0, -11]]);
  const armSwing = moving ? phase * 3 : 1;
  line(c, coat, 5, [[-9, -26], [-12, -17 + armSwing]]);
  line(c, light, 1, [[-10, -26], [-12, -18 + armSwing]]);
  line(c, coat, 5, [[9, -26], [12, -17 - armSwing]]);
  rect(c, skin, -14, -18 + armSwing, 4, 5);
  rect(c, shade, 10, -18 - armSwing, 4, 5);
  if (customer && !back) {
    poly(c, '#c8bd9b', [[-5, -23], [5, -23], [7, -10], [-6, -10]]);
    line(c, '#9c9874', 1, [[-5, -14], [5, -14]]);
  }
  if (player) {
    line(c, '#ad9770', 3, [[6, -28], [-8, -11]]);
    rect(c, '#5f5d42', -13, -13, 10, 9);
    rect(c, '#ac9463', -13, -14, 10, 4);
    rect(c, '#d0ba85', -9, -11, 2, 2);
  }
  oval(c, '#695c43', side * 2, -34, 8, 9);
  if (!back) {
    oval(c, skin, side * 3, -33, 6.5, 8);
    if (side) {
      rect(c, skin, side > 0 ? 7 : -10, -34, 4, 4);
      rect(c, '#454c36', side > 0 ? 6 : -7, -36, 1, 2);
      rect(c, shade, side > 0 ? 3 : -5, -28, 3, 1);
    } else {
      rect(c, '#424936', -3, -35, 1, 2);
      rect(c, '#424936', 3, -35, 1, 2);
      rect(c, '#967450', -1, -30, 3, 1);
    }
  }
  if (customer) {
    oval(c, '#67634a', side * 2, -39, 8, 5);
    oval(c, '#9c9270', -5 - side * 4, -35, 4, 5);
    line(c, '#b0a17a', 1, [[-5, -40], [3, -41]]);
  } else if (woman) {
    oval(c, '#4c5a43', side, -40, 11, 3);
    oval(c, '#727a53', side, -43, 8, 5);
    rect(c, '#a99b70', -7 + side, -41, 14, 2);
  } else {
    oval(c, player ? '#6b7053' : '#6b7254', side, -41, 10, 4);
    poly(c, player ? '#929272' : '#869171', [[-9 + side, -41], [-5 + side, -46], [5 + side, -46], [10 + side, -41]]);
    line(c, '#344b3c', 2, [[-9 + side * 2, -40], [10 + side * 2, -40]]);
    if (side) rect(c, '#53624a', side > 0 ? 7 : -14, -41, 7, 3);
  }
  if (delivery) parcel(c, -12, -21, 26, 19);
  if (actor.parcel) parcel(c, 10, -12, 15, 12, true);
  c.restore();
}

function drawLamp(c, x, y, on) {
  oval(c, '#52644a55', x + 2, y + 10, 14, 5);
  oval(c, '#6c7757', x, y + 6, 13, 5);
  oval(c, '#a39765', x, y + 4, 10, 4);
  line(c, '#495e47', 4, [[x, y + 3], [x, y - 20]]);
  line(c, '#bba878', 1, [[x - 1, y + 2], [x - 1, y - 20]]);
  poly(c, '#54664c', [[x - 9, y - 30], [x + 9, y - 30], [x + 19, y - 11], [x - 19, y - 11]]);
  poly(c, on ? '#e1cb8c' : '#a9a786', [[x - 8, y - 29], [x + 8, y - 29], [x + 17, y - 12], [x - 17, y - 12]]);
  line(c, on ? '#f0dc9f' : '#c4ba93', 1, [[x - 7, y - 27], [x - 14, y - 13]]);
  line(c, '#727951', 1, [[x + 7, y - 27], [x + 13, y - 13]]);
  line(c, '#636e4a', 2, [[x - 18, y - 11], [x + 18, y - 11]]);
  if (on) oval(c, '#efd49488', x, y - 9, 13, 3);
}

export class CivilianRenderer {
  constructor(canvas, { settings = {} } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('A 2D canvas is required for the district.');
    this.map = INTERWAR_MAP;
    this.settings = { reducedMotion: false, ...settings };
    this.width = this.map.width || this.map.w || 1760;
    this.height = this.map.height || this.map.h || 1160;
    this.cache = surface(canvas, this.width, this.height);
    this.cacheContext = this.cache.getContext('2d', { alpha: false });
    this.props = [];
    this.camera = { x: 250, y: 520, zoom: 1, ready: false };
    this.viewport = { w: 640, h: 480, dpr: 1 };
    this.year = 0;
    this.elapsed = 0;
    this.destroyed = false;
    this.resize();
  }

  setSettings(settings = {}) {
    this.settings = { ...this.settings, ...settings };
    this.resize();
  }

  resize(width, height, ratio) {
    if (this.destroyed) return;
    const box = this.canvas.getBoundingClientRect?.() || {};
    const w = Math.max(1, Number(width) || box.width || this.canvas.clientWidth || 640);
    const h = Math.max(1, Number(height) || box.height || this.canvas.clientHeight || 480);
    const nativeRatio = Number(ratio) || (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const dpr = Math.min(nativeRatio, 1.5, Math.sqrt(3700000 / (w * h)));
    const pixelWidth = Math.max(1, Math.round(w * dpr));
    const pixelHeight = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.viewport = { w, h, dpr };
    this.camera.zoom = w < 600 ? clamp(w / 435, .68, 1.1) :
      h < 520 ? clamp(h / 470, .68, 1.05) : clamp(Math.min(w / 1110, h / 760), .92, 1.6);
  }

  rebuild(year) {
    this.year = year;
    const c = this.cacheContext;
    c.setTransform(1, 0, 0, 1, 0, 0);
    rect(c, '#455e48', 0, 0, this.width, this.height);
    grain(c, { x: 0, y: 0, w: this.width, h: this.height }, 19, ['#71826222', '#233e3022'], 2200, 12);
    // Neighbouring roofs and gardens form the actual inaccessible edge. They
    // remain geographically fixed on the later visit.
    roof(c, 77, 99, 498, 187, 101);
    roof(c, 1120, 76, 516, 211, 115);
    roof(c, 611, 110, 458, 164, 171);
    bricks(c, { x: 580, y: 275, w: 520, h: 25 }, 308);
    rect(c, '#ac9e7b', 577, 273, 526, 6);
    for (const xx of [607, 759, 911, 1076]) {
      bricks(c, { x: xx - 9, y: 261, w: 18, h: 39 }, xx);
      rect(c, '#b3a47f', xx - 12, 259, 24, 6);
    }
    rect(c, '#293e333a', 580, 300, 520, 28);
    // Two roof lights and a rain gutter make the intact upper buildings read
    // as occupied rooms beyond the small playable slice.
    wallWindow(c, 218, 211, 79, 48, true);
    wallWindow(c, 1280, 206, 77, 47, year === 1926);
    wallWindow(c, 821, 196, 70, 43, false);
    line(c, '#263e34', 8, [[1081, 276], [1081, 344]]);
    line(c, '#83947a', 2, [[1078, 277], [1078, 342]]);

    // Walkable outdoors. A change of masonry distinguishes the quiet court,
    // its narrow passage and the open street without artificial boundaries.
    paving(c, { x: 580, y: 300, w: 520, h: 380 }, 41, true);
    paving(c, { x: 740, y: 664, w: 180, h: 100 }, 82, true);
    paving(c, { x: 60, y: 740, w: 1640, h: 250 }, 114, false);
    paving(c, { x: 60, y: 740, w: 1640, h: 51 }, 192, true);
    paving(c, { x: 60, y: 940, w: 1640, h: 50 }, 194, true);
    rect(c, '#334d3b', 60, 790, 1640, 4);
    rect(c, '#b3af90', 60, 787, 1640, 3);
    rect(c, '#a8a98b', 60, 939, 1640, 3);
    rect(c, '#3c5843', 60, 943, 1640, 2);
    for (let x = 63; x < 1700; x += 47) {
      rect(c, '#536951', x, 787, 2, 6);
      rect(c, '#647659', x + 13, 939, 2, 6);
    }
    drain(c, 682, 796, 57, 16);
    drain(c, 1440, 922, 54, 15);
    drain(c, 1007, 580, 58, 18);
    // Rain left in the joints, rubbed carriage tracks and sparse blown leaves.
    line(c, '#344f4029', 5, [[79, 836], [455, 839], [879, 835], [1348, 837], [1694, 834]]);
    line(c, '#a0a48b22', 2, [[65, 885], [493, 889], [1044, 885], [1680, 888]]);
    poly(c, '#688372', [[1025, 570], [1075, 568], [1084, 576], [1067, 582], [1024, 578], [1018, 574]]);
    line(c, '#c1c5a259', 1, [[1041, 573], [1069, 572]]);
    for (const [x, y, a] of [[598, 642, .4], [684, 628, -.5], [1035, 328, .8], [1090, 622, -.5], [937, 760, .3], [721, 776, .5], [1063, 928, .2], [670, 959, -.6]]) {
      oval(c, '#8e9360', x, y, 5, 2, a);
      line(c, '#596d43', 1, [[x - 4, y - 1], [x + 4, y + 1]]);
    }
    for (const [x, y] of [[586, 313], [1085, 319], [1021, 667], [590, 659], [746, 704], [910, 717]]) {
      for (let j = 0; j < 5; j += 1) line(c, '#5c754b', 1, [[x + j * 3, y + 4], [x + j * 3 - 2, y - 3 - j % 3 * 3]]);
    }

    // Cutaway floors. Collision walls are painted independently below, so an
    // opening in the picture is also an opening in the model.
    wood(c, { x: 100, y: 300, w: 460, h: 380 }, 16, false);
    wood(c, { x: 1120, y: 300, w: 500, h: 380 }, 82, true, true);
    rug(c, 1204, 467, 296, 167);
    rect(c, '#d6c79f12', 1136, 316, 468, 348);
    poly(c, '#dec89712', [[116, 316], [252, 316], [412, 551], [248, 548]]);
    poly(c, '#f0dbab15', [[1350, 316], [1480, 316], [1600, 495], [1457, 488]]);
    rect(c, '#2b3f2c2b', 116, 316, 428, 12);
    rect(c, '#2b3f2c24', 116, 316, 10, 348);
    rect(c, '#2b3f2c2b', 1136, 316, 468, 12);
    rect(c, '#2b3f2c24', 1136, 316, 10, 348);
    // Feet have worn the route from bench to door into the timber.
    grain(c, { x: 214, y: 423, w: 305, h: 156 }, 72, ['#c0a16a15', '#574e3925'], 180, 15);
    oval(c, '#43523b24', 314, 420, 86, 8);
    for (const [x, y] of [[180, 408], [197, 414], [206, 405], [401, 415], [479, 596]]) {
      oval(c, '#3b4b3430', x, y, 5 + x % 4, 2);
      rect(c, '#b49b642e', x - 4, y - 1, 4, 1);
    }

    for (const wall of this.map.walls || []) {
      const { x, y, w, h } = wall;
      rect(c, '#263e3030', x + 6, y + 8, w + 3, h);
      bricks(c, wall, x + y, x > 1000);
      if (w > h) {
        rect(c, '#bbb08b', x, y, w, 4);
        rect(c, '#445b41', x, y + h - 3, w, 3);
        line(c, '#d5c59a55', 1, [[x + 2, y + 1], [x + w - 2, y + 1]]);
      } else {
        rect(c, '#b3a47f', x, y, 4, h);
        rect(c, '#465d42', x + w - 3, y, 3, h);
      }
    }
    for (const door of this.map.doors || []) {
      const { x, y, w, h } = door;
      wood(c, { x, y: y + 2, w, h: h - 4 }, x, true, true);
      rect(c, '#b9b28e', x, y, w, 4);
      rect(c, '#4b5e41', x, y + h - 4, w, 4);
      // Open door leaf folds alongside its wall, never across the doorway.
      const leafX = x < 800 ? x + 3 : x + w - 13;
      rect(c, '#5c6345', leafX, y + h + 3, 7, 54);
      rect(c, '#a48a58', leafX + 1, y + h + 5, 3, 48);
      rect(c, '#d0b579', leafX + 2, y + h + 13, 2, 3);
      line(c, '#6a785042', 1, [[x, y + h - 10], [x + w, y + h - 10]]);
    }

    // Architecture below the cutaway rooms faces the street. These strips
    // are beyond the floors and do not cover playable space.
    bricks(c, { x: 100, y: 680, w: 460, h: 48 }, 160, true);
    bricks(c, { x: 1120, y: 680, w: 500, h: 48 }, 260, true);
    rect(c, '#c1b491', 96, 680, 468, 6);
    rect(c, '#c8b899', 1116, 680, 508, 6);
    wallWindow(c, 141, 690, 61, 27, year === 1926);
    wallWindow(c, 441, 690, 66, 27, year === 1926);
    fascia(c, 239, 691, 163, 'ADLER · REPARATUREN', year === 1930);
    wallWindow(c, 1182, 690, 72, 28, true);
    wallWindow(c, 1413, 690, 71, 28, year === 1926);
    rect(c, '#455f49', 1525, 691, 52, 32);
    label(c, '8', 1551, 714, 18, '#cfbf94', 'center');
    for (const [x, w] of [[580, 151], [930, 170]]) {
      bricks(c, { x, y: 681, w, h: 47 }, x);
      rect(c, '#a6a17d', x - 2, 679, w + 4, 6);
      for (let xx = x + 13; xx < x + w - 6; xx += 21) plant(c, xx, 715, .64, '#806b4b', xx);
    }
    for (const xx of [724, 924]) {
      bricks(c, { x: xx, y: 666, w: 16, h: 62 }, xx);
      rect(c, '#b2a480', xx - 3, 664, 22, 6);
    }
    // Wall-mounted personal details add life without adding invisible blockers.
    rect(c, '#4d5c42', 288, 320, 99, 9);
    for (let i = 0; i < 5; i += 1) {
      line(c, '#c0b488', 2, [[303 + i * 16, 320], [303 + i * 16, 329]]);
      rect(c, '#52654b', 301 + i * 16, 325, 5, 3);
    }
    rect(c, '#5d6043', 1170, 318, 86, 6);
    label(c, 'KELLER', 1213, 323, 7, '#d1c19b', 'center');
    // A narrow wall clock, framed print and workshop calendar, all above the
    // collision edges rather than standing furniture.
    oval(c, '#4d563b', 430, 307, 13, 13);
    oval(c, '#c5b994', 430, 306, 10, 10);
    line(c, '#4b5b43', 1, [[430, 299], [430, 306], [435, 309]]);
    rect(c, '#566448', 1342, 293, 61, 24);
    rect(c, '#bcba93', 1346, 297, 53, 16);
    poly(c, '#829177', [[1347, 311], [1361, 301], [1376, 309], [1387, 301], [1398, 309], [1398, 312], [1347, 312]]);
    paper(c, 123, 323, 14, 20, 0, 3);

    // The street continues past a bakery window and a closed garden gate.
    // These are backdrop buildings, visibly separated from the walkable curb.
    rect(c, '#2d4637', 61, 990, 1640, 8);
    bricks(c, { x: 78, y: 1000, w: 589, h: 158 }, 221, true);
    bricks(c, { x: 1180, y: 1000, w: 494, h: 158 }, 422, true);
    rect(c, '#a99a77', 72, 1000, 601, 8);
    rect(c, '#a99a77', 1174, 1000, 506, 8);
    fascia(c, 237, 1020, 229, 'BROT · MEHL · KAFFEE', year === 1930);
    wallWindow(c, 128, 1071, 149, 66, year === 1926);
    wallWindow(c, 429, 1071, 155, 66, year === 1926);
    for (let i = 0; i < (year === 1930 ? 3 : 7); i += 1) {
      oval(c, '#b59b61', 143 + i * 18, 1117, 8, 5);
      line(c, '#debf7d', 1, [[140 + i * 18, 1113], [145 + i * 18, 1119]]);
    }
    rect(c, '#475c42', 317, 1069, 66, 89);
    rect(c, '#8e9c78', 325, 1077, 50, 42);
    rect(c, '#bba979', 369, 1125, 4, 8);
    wallWindow(c, 1249, 1030, 127, 62, year === 1926);
    wallWindow(c, 1458, 1030, 127, 62, false);
    for (let xx = 717; xx < 1010; xx += 18) {
      rect(c, '#8b8861', xx, 1010, 10, 81);
      poly(c, '#b1a178', [[xx, 1010], [xx + 5, 1003], [xx + 10, 1010]]);
    }
    rect(c, '#5b694a', 705, 1035, 320, 6);
    rect(c, '#5b694a', 705, 1076, 320, 6);
    for (const xx of [704, 1019]) {
      rect(c, '#636d4a', xx, 996, 14, 101);
      rect(c, '#b2a27a', xx - 3, 994, 20, 6);
    }
    cart(c, 1080, 1042);
    // Shaded shrubbery stays outside the court edges and travel surfaces.
    for (const [x, y, s] of [[42, 353, 1.6], [48, 484, 1.35], [59, 617, 1.5], [1662, 346, 1.7], [1661, 503, 1.8], [1660, 646, 1.5], [54, 1050, 1.7], [1710, 1076, 1.8]]) {
      for (let i = 0; i < 6; i += 1) oval(c, ['#3b5b40', '#4c6846', '#60744c'][i % 3], x + Math.cos(i * 2.3) * 14 * s, y + Math.sin(i * 2.3) * 12 * s, 19 * s, 13 * s);
    }
    // A single soft daylight wash binds stone, ink and wood, with no screen
    // vignette or glow concealing the material marks.
    rect(c, year === 1930 ? '#65746b0d' : '#c7b57c08', 0, 0, this.width, this.height);
    this.makeProps(year);
  }

  makeProps(year) {
    this.props = (this.map.props || []).map((prop) => {
      const margin = 90;
      const tile = surface(this.canvas, prop.w + margin * 2, prop.h + margin * 2);
      const c = tile.getContext('2d');
      c.translate(margin - prop.x, margin - prop.y);
      workshopFurniture(c, prop, year);
      customerFurniture(c, prop, year);
      courtyardFurniture(c, prop);
      return { ...prop, tile, margin, depth: prop.y + prop.h };
    });
  }

  updateCamera(player, dt) {
    const { w, h } = this.viewport, zoom = this.camera.zoom;
    const facing = Number.isFinite(player.facing) ? player.facing : 0;
    const look = player.moving && !this.settings.reducedMotion ? 57 : 20;
    const top = h < 520 ? 66 : 80;
    const bottom = w < 900 || h < 520 ? 112 : 54;
    const focusY = top + (h - top - bottom) * .52;
    const visibleW = w / zoom, visibleH = h / zoom;
    let x = player.x + Math.cos(facing) * look;
    let y = player.y + Math.sin(facing) * look + (h / 2 - focusY) / zoom;
    x = visibleW >= this.width ? this.width / 2 : clamp(x, visibleW / 2, this.width - visibleW / 2);
    y = visibleH >= this.height ? this.height / 2 : clamp(y, visibleH / 2, this.height - visibleH / 2);
    const a = this.camera.ready ? (this.settings.reducedMotion ? 1 : 1 - Math.exp(-Math.max(.001, dt) * 8.5)) : 1;
    this.camera.x += (x - this.camera.x) * a;
    this.camera.y += (y - this.camera.y) * a;
    this.camera.ready = true;
  }

  worldToScreen(x, y) {
    if (typeof x === 'object') ({ x, y } = x);
    return { x: (x - this.camera.x) * this.camera.zoom + this.viewport.w / 2,
      y: (y - this.camera.y) * this.camera.zoom + this.viewport.h / 2 };
  }

  screenToWorld(x, y) {
    if (typeof x === 'object') { y = x.clientY ?? x.y; x = x.clientX ?? x.x; }
    const box = this.canvas.getBoundingClientRect?.() || { left: 0, top: 0 };
    return { x: (x - (box.left || 0) - this.viewport.w / 2) / this.camera.zoom + this.camera.x,
      y: (y - (box.top || 0) - this.viewport.h / 2) / this.camera.zoom + this.camera.y };
  }

  drawLaundry(c, time) {
    const sway = this.settings.reducedMotion ? 0 : Math.sin(time * .7) * 1.7;
    line(c, '#344c3a55', 1, [[756, 391], [1009, 395]]);
    line(c, '#adb192', 1, [[756, 389], [842, 396], [936, 396], [1009, 392]]);
    for (const [x, y, w, h, color, kind] of [[777, 391, 42, 48, '#c9c6a6', 'sheet'], [840, 395, 32, 37, '#b1b79b', 'shirt'], [897, 396, 39, 47, '#8d9b81', 'sheet'], [961, 394, 26, 31, '#c7baa0', 'cloth']]) {
      const k = sway * (x % 3 ? 1 : -.7);
      poly(c, '#314a3630', [[x + 6, y + 7], [x + w + 7, y + 7], [x + w + k + 11, y + h + 10], [x + k + 10, y + h + 11]]);
      if (kind === 'shirt') {
        poly(c, color, [[x + 6, y], [x + 12, y + 4], [x + 21, y + 4], [x + 27, y], [x + 36, y + 10], [x + 29, y + 17], [x + 26, y + 13], [x + 26 + k, y + h], [x + 7 + k, y + h], [x + 7, y + 13], [x + 2, y + 18], [x - 4, y + 11]]);
      } else poly(c, color, [[x, y], [x + w, y], [x + w + k, y + h - 2], [x + w * .65 + k, y + h], [x + w * .3 + k, y + h - 2], [x + k, y + h]]);
      for (let i = 1; i < 4; i += 1) line(c, '#5c755627', 1, [[x + w * i / 4, y + 4], [x + w * i / 4 + k, y + h - 3]]);
      rect(c, '#826e45', x + 3, y - 2, 3, 6);
      rect(c, '#826e45', x + w - 6, y - 2, 3, 6);
    }
    for (const x of [754, 1008]) {
      rect(c, '#586448', x, 374, 5, 22);
      rect(c, '#bcc09d', x, 373, 5, 3);
    }
  }

  pedestrians(time, year) {
    const pedestrians = [];
    const schedules = year === 1930 ? [0] : [0, 1, 2];
    for (const i of schedules) {
      const duration = [61, 79, 93][i];
      const p = ((time + [9, 43, 77][i]) % duration) / duration;
      const active = p < .85;
      if (!active) continue;
      const east = i !== 1;
      const x = east ? 92 + p / .85 * 1560 : 1650 - p / .85 * 1560;
      // The northern walker steps around the notice board rather than passing
      // through its solid footprint. The change of facing follows that bend.
      const bypass = i === 0 ? Math.max(0, 1 - Math.abs(x - 980) / 120) * 68 : 0;
      const slope = i === 0 && Math.abs(x - 980) < 120 ? (x < 980 ? 68 / 120 : -68 / 120) : 0;
      pedestrians.push({ id: `neighbour-${i}`, kind: i === 1 ? 'neighbour' : 'passerby', x,
        y: [763, 962, 912][i] + bypass + Math.sin(p * 5 + i) * 4,
        facing: east ? Math.atan2(slope, 1) : Math.PI, moving: !this.settings.reducedMotion,
        parcel: i === 1, seed: i * 13 });
    }
    return pedestrians;
  }

  drawNearTarget(c, snapshot) {
    const target = snapshot.nearestTarget;
    if (!target || target.available === false || snapshot.dialogue || snapshot.repair || snapshot.complete) return;
    const p = snapshot.player;
    if (!p || Math.hypot(p.x - target.x, p.y - target.y) > 94) return;
    // The usable point is a small, quiet chalk mark. Instructions live in the
    // normal interface, and inactive destinations get no floating labels.
    const { x, y } = target;
    const color = this.settings.highContrast ? '#f5e6af' : '#d5c79a99';
    line(c, color, 1.4, [[x - 7, y - 2], [x - 10, y], [x - 7, y + 2]]);
    line(c, color, 1.4, [[x + 7, y - 2], [x + 10, y], [x + 7, y + 2]]);
    rect(c, '#e8d6a888', x - 1, y - 1, 2, 2);
  }

  drawAtmosphere(c, time, bounds, year) {
    if (this.settings.reducedMotion) return;
    // Bounded, low contrast dust belongs to each room's slant of daylight.
    for (let i = 0; i < 11; i += 1) {
      const x = 155 + (i * 47 + time * 2.3) % 327;
      const y = 343 + (i * 31 - time * 3.4 + 600) % 231;
      if (x < bounds.x || x > bounds.x + bounds.w || y < bounds.y || y > bounds.y + bounds.h) continue;
      rect(c, '#e7dbad32', x, y, 1, 1);
    }
    // Only two leaves cross the courtyard, and none is a task or collectible.
    for (let i = 0; i < 2; i += 1) {
      const phase = (time * .022 + i * .46) % 1;
      const x = 610 + phase * 460, y = 584 + Math.sin(phase * 8 + i) * 31;
      oval(c, year === 1930 ? '#8b926553' : '#81915d55', x, y, 3, 1.3, phase * 5);
    }
  }

  render(snapshot = {}, delta = 1 / 60) {
    if (this.destroyed) return;
    const year = Number(snapshot.year) === 1930 ? 1930 : 1926;
    if (year !== this.year) this.rebuild(year);
    const dt = clamp(Number(delta) > 1 ? Number(delta) / 1000 : Number(delta) || 1 / 60, .001, .1);
    this.elapsed = Number.isFinite(snapshot.elapsed) ? snapshot.elapsed : this.elapsed + dt;
    const time = this.settings.reducedMotion ? 0 : this.elapsed;
    const player = snapshot.player || { x: 250, y: 520, facing: 0, moving: false };
    this.updateCamera(player, dt);
    const c = this.context, { w, h, dpr } = this.viewport, { x, y, zoom } = this.camera;
    const left = x - w / (2 * zoom), top = y - h / (2 * zoom);
    const bounds = { x: left, y: top, w: w / zoom, h: h / zoom };
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    rect(c, '#3d5743', 0, 0, w, h);
    c.save();
    c.scale(zoom, zoom);
    c.translate(-left, -top);
    const sx = Math.max(0, Math.floor(left)), sy = Math.max(0, Math.floor(top));
    const sw = Math.min(this.width - sx, Math.ceil(bounds.w + 2));
    const sh = Math.min(this.height - sy, Math.ceil(bounds.h + 2));
    if (sw > 0 && sh > 0) c.drawImage(this.cache, sx, sy, sw, sh, sx, sy, sw, sh);
    if (snapshot.lampOn) {
      c.save();
      c.beginPath(); c.rect(1136, 316, 468, 348); c.clip();
      const glow = c.createRadialGradient(1524, 411, 4, 1524, 411, 115);
      glow.addColorStop(0, '#edce8a30'); glow.addColorStop(.5, '#d2ae6420'); glow.addColorStop(1, '#d2ae6400');
      oval(c, glow, 1524, 411, 115, 115);
      c.restore();
    }
    this.drawNearTarget(c, snapshot);
    const visible = (item, pad = 90) => item.x + (item.w || 0) + pad >= left && item.x - pad <= left + bounds.w &&
      item.y + (item.h || 0) + pad >= top && item.y - pad <= top + bounds.h;
    const drawables = this.props.filter((prop) => visible(prop)).map((prop) => ({ depth: prop.depth, prop }));
    const actors = [...(snapshot.npcs || []), ...this.pedestrians(time, year), { ...player, id: 'karl', kind: 'player' }];
    for (const actor of actors) if (visible(actor)) drawables.push({ depth: actor.y, actor });
    drawables.push({ depth: 431, laundry: true });
    drawables.sort((a, b) => a.depth - b.depth);
    for (const item of drawables) {
      if (item.prop) c.drawImage(item.prop.tile, item.prop.x - item.prop.margin, item.prop.y - item.prop.margin);
      else if (item.laundry) this.drawLaundry(c, time);
      else civilian(c, item.actor, time, item.actor.id === 'karl');
      if (item.prop?.id === 'lamp-table') drawLamp(c, item.prop.x + 34, item.prop.y + 10, !!snapshot.lampOn);
    }
    this.drawAtmosphere(c, time, bounds, year);
    c.restore();
  }

  destroy() {
    this.destroyed = true;
    this.props.length = 0;
    this.cache.width = 1;
    this.cache.height = 1;
  }
}
