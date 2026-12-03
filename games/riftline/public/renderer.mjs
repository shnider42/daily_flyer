import { MAP, HEROES } from './data.mjs';

const TAU = Math.PI * 2;
const TEAMS = ['#63dfd4', '#ef8179'];
const PALETTE = { rook: '#dcb66c', vesper: '#79b7de', volt: '#91a5ff', briar: '#91c793', shade: '#bd96dc', forge: '#e5a16b' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const point = p => Array.isArray(p) ? { x: p[0], y: p[1] } : p;
const heroData = id => HEROES.find(h => h.id === id) || HEROES[0] || {};
const makeCanvas = (w, h) => {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas;
};
function rand(seed = 50321) { return () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; }; }
function poly(c, pts, fill, stroke, width = 1) {
  if (!pts.length) return;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function circle(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function line(c, x1, y1, x2, y2, color, width = 2) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
function hex(c, x, y, radius, fill, stroke, width = 1, rotation = 0) {
  poly(c, Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * TAU / 6 + rotation) * radius, y + Math.sin(i * TAU / 6 + rotation) * radius]), fill, stroke, width);
}
function ellipse(c, x, y, rx, ry, color) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = color; c.fill(); }
function path(c, points) {
  if (!points?.length) return;
  c.beginPath(); const p0 = point(points[0]); c.moveTo(p0.x, p0.y);
  for (const raw of points.slice(1)) { const p = point(raw); c.lineTo(p.x, p.y); }
}
function distanceToSegment(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = dx * dx + dy * dy;
  const t = d ? clamp(((x - a.x) * dx + (y - a.y) * dy) / d, 0, 1) : 0;
  return Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
}
function laneDistance(x, y) {
  let best = Infinity;
  for (const lane of MAP.lanes || []) {
    const pts = lane.points || lane;
    for (let i = 1; i < pts.length; i++) best = Math.min(best, distanceToSegment(x, y, point(pts[i - 1]), point(pts[i])));
  }
  return best;
}
function label(c, text, x, y, color = '#e4eae5', size = 13, align = 'center') {
  c.font = `600 ${size}px Inter, system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = 4; c.strokeStyle = '#0a1417'; c.strokeText(String(text), x, y); c.fillStyle = color; c.fillText(String(text), x, y);
}
function drawPine(c, x, y, size, rotation = 0) {
  c.save(); c.translate(x, y); c.rotate(rotation);
  ellipse(c, 14, 16, size * .85, size * .55, '#08121188');
  c.fillStyle = '#3e4334'; c.fillRect(-3, 3, 6, size * .6);
  for (let layer = 0; layer < 3; layer++) {
    const r = size * (1 - layer * .2), cy = -layer * size * .3;
    poly(c, [[0, cy - r], [r * .72, cy + r * .48], [r * .23, cy + r * .37], [r * .35, cy + r * .75], [-r * .53, cy + r * .6], [-r * .33, cy + r * .29], [-r * .76, cy + r * .45]], ['#203b31', '#28483a', '#345442'][layer], '#122a2380');
    line(c, -r * .1, cy - r * .65, -r * .38, cy + r * .25, '#5a725044', 2);
  }
  c.restore();
}
function drawRock(c, x, y, s, r = 0) {
  c.save(); c.translate(x, y); c.rotate(r);
  ellipse(c, 8, 9, s * 1.05, s * .65, '#07111170');
  poly(c, [[-s, 0], [-s * .55, -s * .66], [s * .45, -s * .7], [s, -s * .05], [s * .65, s * .6], [-s * .5, s * .7]], '#3a4742', '#202e2c', 2);
  poly(c, [[-s * .55, -s * .66], [s * .45, -s * .7], [s * .3, -s * .05], [-s * .27, s * .1], [-s, 0]], '#546059');
  poly(c, [[s * .3, -s * .05], [s * .45, -s * .7], [s, -s * .05], [s * .65, s * .6]], '#46554b');
  c.restore();
}

/** Original procedural portraits. x/y mark the top-left of the portrait box. */
export function drawPortrait(c, heroId, x, y, size, time = 0) {
  const col = PALETTE[heroId] || '#dcb66c';
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, size, size); c.clip(); c.scale(size / 200, size / 200);
  const bg = c.createLinearGradient(10, 0, 180, 210); bg.addColorStop(0, '#24343b'); bg.addColorStop(1, '#0b141b'); c.fillStyle = bg; c.fillRect(0, 0, 200, 200);
  c.save(); c.globalAlpha = .19; c.strokeStyle = col; c.lineWidth = 1;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(115, 88, 52 + i * 17, -.8, 3.6); c.stroke(); }
  c.restore();
  const halo = c.createRadialGradient(100, 95, 10, 100, 95, 110); halo.addColorStop(0, `${col}3a`); halo.addColorStop(1, `${col}00`); c.fillStyle = halo; c.fillRect(0, 0, 200, 200);
  ellipse(c, 105, 213, 88, 64, '#00000070');
  if (heroId === 'rook') {
    poly(c, [[16, 201], [22, 140], [58, 119], [145, 117], [185, 148], [193, 201]], '#404d55', '#0c161d', 5);
    poly(c, [[23, 142], [59, 122], [76, 137], [61, 169], [13, 164]], '#647580', '#15232c', 4);
    poly(c, [[129, 130], [153, 121], [184, 145], [190, 174], [141, 161]], '#61717a', '#15232c', 4);
    poly(c, [[69, 125], [132, 124], [141, 185], [104, 210], [62, 182]], '#253d48', '#a68e5f', 3);
    poly(c, [[62, 66], [81, 42], [120, 40], [142, 65], [135, 112], [106, 135], [72, 112]], '#849298', '#14242e', 5);
    poly(c, [[68, 66], [105, 56], [139, 66], [130, 98], [105, 112], [75, 96]], '#354952');
    poly(c, [[70, 72], [105, 78], [135, 72], [130, 88], [104, 93], [75, 86]], '#101e23');
    line(c, 77, 82, 98, 85, '#eec87f', 4); line(c, 109, 85, 129, 81, '#eec87f', 4);
    poly(c, [[97, 44], [107, 30], [118, 45], [113, 76], [102, 80]], '#c9ad72');
    line(c, 41, 142, 56, 149, '#d2ba83', 4); line(c, 154, 143, 170, 152, '#d2ba83', 4);
    hex(c, 101, 157, 13, '#bc9c5f', '#e9d39b', 2, Math.PI / 6);
    poly(c, [[13, 181], [50, 151], [78, 165], [76, 219], [19, 219]], '#304d55', '#bd9e69', 5);
  } else if (heroId === 'vesper') {
    poly(c, [[22, 200], [34, 147], [79, 125], [135, 129], [174, 158], [188, 200]], '#244359', '#0d1b27', 5);
    poly(c, [[36, 147], [76, 126], [92, 185], [78, 210]], '#4c6c7e');
    poly(c, [[124, 129], [152, 143], [166, 201], [106, 215]], '#32556b');
    poly(c, [[68, 67], [86, 52], [128, 58], [143, 86], [133, 112], [108, 131], [80, 114]], '#bd8b6c', '#1b2c35', 4);
    poly(c, [[62, 69], [77, 37], [114, 31], [144, 52], [152, 84], [131, 68], [100, 64], [79, 80]], '#1a2730');
    poly(c, [[67, 75], [87, 62], [99, 67], [83, 102], [69, 108]], '#25333a');
    poly(c, [[86, 83], [109, 80], [109, 96], [87, 97]], '#243943', '#91b9cd', 2);
    line(c, 116, 89, 132, 87, '#2d3438', 3); circle(c, 124, 89, 2, '#a4deec');
    line(c, 104, 114, 120, 113, '#6e4844', 2);
    poly(c, [[75, 121], [113, 127], [141, 113], [147, 137], [119, 156], [88, 145]], '#7d9d9d');
    c.save(); c.translate(136, 162); c.rotate(-.64); c.fillStyle = '#101b24'; c.fillRect(-9, -70, 18, 147); c.fillStyle = '#6c7e85'; c.fillRect(-6, -73, 12, 61); c.fillStyle = '#879d9e'; c.fillRect(-11, -27, 22, 42); c.fillStyle = '#203d4a'; c.fillRect(8, -29, 10, 19); c.restore();
  } else if (heroId === 'volt') {
    poly(c, [[25, 205], [46, 133], [83, 114], [134, 115], [162, 142], [182, 205]], '#313e66', '#101a2b', 5);
    poly(c, [[50, 126], [60, 66], [95, 27], [139, 42], [161, 102], [135, 136], [93, 153]], '#536184', '#28354b', 4);
    poly(c, [[70, 84], [101, 55], [137, 67], [143, 107], [119, 130], [84, 116]], '#152939');
    poly(c, [[81, 77], [101, 67], [128, 76], [132, 103], [113, 123], [91, 113]], '#657780');
    poly(c, [[80, 86], [134, 83], [130, 98], [87, 100]], '#142731');
    line(c, 89, 92, 102, 92, '#c5d2ff', 4); line(c, 114, 91, 128, 90, '#c5d2ff', 4);
    poly(c, [[72, 141], [97, 146], [105, 202], [55, 212]], '#485877');
    poly(c, [[143, 131], [158, 155], [142, 204], [106, 202]], '#293c59');
    c.save(); c.shadowColor = '#9cbbff'; c.shadowBlur = 14; poly(c, [[161, 82], [143, 122], [161, 118], [144, 163], [178, 111], [161, 116], [177, 80]], '#a4b9ff'); c.restore();
    line(c, 41, 180, 46, 104, '#a6b8d6', 5); hex(c, 47, 94, 17, '#344b71', '#aabcf5', 3); circle(c, 47, 94, 6, '#dce6ff');
  } else if (heroId === 'briar') {
    poly(c, [[20, 204], [36, 148], [79, 123], [131, 127], [172, 159], [190, 204]], '#38594d', '#132d2b', 5);
    poly(c, [[47, 151], [66, 102], [73, 63], [104, 41], [132, 60], [148, 114], [150, 148], [113, 157]], '#52715b', '#2c4438', 4);
    poly(c, [[78, 67], [111, 57], [132, 78], [131, 110], [112, 133], [85, 113]], '#beae87', '#324f43', 4);
    poly(c, [[72, 76], [77, 53], [108, 38], [130, 52], [144, 79], [121, 67], [104, 69], [83, 90]], '#34443b');
    line(c, 87, 91, 102, 92, '#293d33', 3); line(c, 115, 92, 128, 90, '#293d33', 3);
    circle(c, 95, 93, 2, '#caffbb'); circle(c, 122, 92, 2, '#caffbb');
    poly(c, [[87, 123], [114, 135], [135, 120], [146, 137], [118, 163], [84, 149]], '#78936c');
    for (const [a, b, d, e] of [[78, 72, 53, 31], [129, 69, 153, 25], [62, 46, 41, 45], [144, 43, 169, 41], [52, 32, 48, 17], [156, 27, 168, 17]]) line(c, a, b, d, e, '#a89a70', 5);
    for (const [px, py, rot] of [[48, 43, -.5], [62, 32, .6], [146, 37, -.2], [161, 45, .5], [44, 153, .8], [160, 169, -.6]]) { c.save(); c.translate(px, py); c.rotate(rot); ellipse(c, 0, 0, 14, 7, '#86a76a'); c.restore(); }
    circle(c, 104, 164, 9, '#c2dc94', '#60824f', 4);
    c.save(); c.shadowColor = '#bcf0ad'; c.shadowBlur = 15; circle(c, 153, 184 + Math.sin(time) * 2, 10, '#9acc94'); c.restore();
  } else if (heroId === 'shade') {
    poly(c, [[20, 205], [31, 151], [77, 120], [134, 125], [174, 151], [190, 205]], '#292b46', '#111522', 5);
    poly(c, [[54, 114], [65, 61], [102, 31], [138, 50], [158, 107], [134, 137], [81, 141]], '#50506c', '#1d223b', 4);
    poly(c, [[75, 73], [104, 52], [134, 72], [140, 105], [115, 130], [84, 113]], '#25263d');
    poly(c, [[79, 91], [106, 95], [137, 86], [128, 117], [109, 132], [86, 115]], '#7b718a', '#262840', 2);
    line(c, 85, 85, 100, 88, '#d9b4ee', 4); line(c, 114, 88, 130, 83, '#d9b4ee', 4);
    poly(c, [[41, 147], [80, 124], [98, 157], [79, 204], [44, 202]], '#424561');
    poly(c, [[137, 128], [167, 148], [168, 200], [119, 207], [110, 160]], '#383c56');
    line(c, 63, 170, 140, 145, '#b297bc', 5); line(c, 69, 145, 151, 179, '#8f839f', 5);
    poly(c, [[20, 194], [33, 188], [50, 103], [35, 124]], '#d8d3e1', '#716f8d', 2);
    poly(c, [[166, 195], [179, 191], [184, 102], [170, 121]], '#c6c0d4', '#716f8d', 2);
  } else {
    poly(c, [[23, 200], [34, 143], [76, 124], [135, 124], [173, 152], [189, 200]], '#6c5341', '#211f22', 5);
    poly(c, [[31, 145], [64, 129], [77, 157], [60, 188], [24, 177]], '#a37446', '#423b35', 3);
    poly(c, [[139, 130], [170, 148], [186, 178], [151, 186], [130, 159]], '#a9794e', '#423b35', 3);
    poly(c, [[73, 76], [95, 55], [129, 62], [143, 86], [132, 117], [108, 137], [84, 118]], '#b99579', '#3e3731', 4);
    poly(c, [[69, 75], [77, 47], [105, 34], [136, 49], [151, 76], [139, 84], [73, 82]], '#c38c53', '#574333', 4);
    c.fillStyle = '#536774'; c.fillRect(82, 68, 61, 12); circle(c, 94, 77, 13, '#303d45', '#b9b1a0', 4); circle(c, 129, 77, 13, '#303d45', '#b9b1a0', 4); circle(c, 96, 75, 6, '#92d5d6'); circle(c, 131, 75, 6, '#92d5d6');
    poly(c, [[83, 108], [98, 112], [110, 105], [129, 109], [127, 133], [106, 146], [86, 131]], '#63534a');
    c.fillStyle = '#3a4146'; c.fillRect(82, 147, 47, 48); c.fillStyle = '#bd9563'; c.fillRect(88, 157, 35, 9); circle(c, 107, 180, 6, '#83d0c6');
    c.save(); c.translate(156, 150); c.rotate(.35); c.fillStyle = '#89928e'; c.fillRect(-6, -31, 12, 88); poly(c, [[-15, -48], [-5, -37], [4, -39], [11, -53], [20, -39], [12, -20], [-7, -17], [-20, -31]], '#b2b5a8', '#525e5c', 3); c.restore();
  }
  const fade = c.createLinearGradient(0, 160, 0, 205); fade.addColorStop(0, '#0b151a00'); fade.addColorStop(1, '#0b151ac0'); c.fillStyle = fade; c.fillRect(0, 150, 200, 60);
  c.restore();
}

export class Renderer {
  constructor(canvas, { quality = 1 } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); this.quality = quality;
    this.width = canvas.clientWidth || 1280; this.height = canvas.clientHeight || 720; this.dpr = 1;
    this.camera = { x: MAP.width / 2, y: MAP.height / 2 }; this.scale = 1; this.positions = new Map(); this.lastTime = 0;
    this.map = makeCanvas(MAP.width, MAP.height); this._buildMap();
    this.resize(this.width, this.height, globalThis.devicePixelRatio || 1);
  }

  resize(width, height, dpr = 1) {
    this.width = Math.max(1, width); this.height = Math.max(1, height); this.dpr = Math.min(2, Math.max(.75, dpr * this.quality));
    this.canvas.width = Math.round(this.width * this.dpr); this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`; this.canvas.style.height = `${this.height}px`;
  }

  screenToWorld(x, y) { return { x: (x - this.width / 2) / this.scale + this.camera.x, y: (y - this.height / 2) / this.scale + this.camera.y }; }
  worldToScreen(x, y) { return { x: (x - this.camera.x) * this.scale + this.width / 2, y: (y - this.camera.y) * this.scale + this.height / 2 }; }
  drawPortrait(...args) { return drawPortrait(...args); }

  _buildMap() {
    const c = this.map.getContext('2d'), r = rand(10638), W = MAP.width, H = MAP.height;
    c.fillStyle = '#1d302b'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 950; i++) {
      const x = r() * W, y = r() * H, radius = 16 + r() * 65;
      ellipse(c, x, y, radius, radius * .7, ['#31473444', '#112a2944', '#64734a11', '#0f252533'][Math.floor(r() * 4)]);
    }
    // A shallow rift through the valley, with broad dark banks and layered water.
    const river = [{ x: -90, y: 135 }, { x: 540, y: 430 }, { x: 1130, y: 850 }, { x: 1580, y: 1130 }, { x: 2190, y: 1650 }, { x: 3100, y: 2150 }];
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [width, color] of [[265, '#152b29'], [224, '#344b40'], [185, '#294d4a'], [156, '#244848'], [110, '#28524f']]) { path(c, river); c.strokeStyle = color; c.lineWidth = width; c.stroke(); }
    for (let i = 0; i < 350; i++) {
      const x = r() * W, y = x * H / W + (r() - .5) * 140;
      line(c, x, y, x + 12 + r() * 30, y + 6 + r() * 15, '#7bb6a514', 1);
    }
    // Lane paving follows the authoritative simulation waypoints exactly.
    for (const lane of MAP.lanes || []) {
      const points = lane.points || lane;
      for (const [width, color] of [[184, '#182c27'], [166, '#485449'], [153, '#343e39'], [142, '#4b554a'], [126, '#536050']]) { path(c, points); c.lineWidth = width; c.strokeStyle = color; c.stroke(); }
      for (let j = 1; j < points.length; j++) {
        const a = point(points[j - 1]), b = point(points[j]), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d;
        for (let n = 14; n < d; n += 34) {
          const t = n / d, px = a.x + dx * t, py = a.y + dy * t;
          line(c, px + nx * 61, py + ny * 61, px - nx * 61, py - ny * 61, '#26372f66', 2);
          for (let k = -1; k <= 1; k++) {
            const off = k * 40 + (Math.round(n / 34) % 2 ? 18 : 0);
            line(c, px + nx * off, py + ny * off, px + dx / d * 31 + nx * off, py + dy / d * 31 + ny * off, '#26372f66', 1.5);
          }
          if (r() > .68) ellipse(c, px + (r() - .5) * 92, py + (r() - .5) * 92, 9 + r() * 10, 4 + r() * 8, '#75926718');
        }
      }
    }
    for (const raw of MAP.camps || []) {
      const p = point(raw), radius = p.radius || (p.type === 'boss' ? 100 : 72);
      ellipse(c, p.x, p.y, radius + 29, radius + 18, '#102520aa'); ellipse(c, p.x, p.y, radius, radius * .9, '#3d4938');
      c.save(); c.setLineDash([8, 17]); c.beginPath(); c.ellipse(p.x, p.y, radius + 7, radius * .9 + 7, 0, 0, TAU); c.strokeStyle = '#a2986355'; c.lineWidth = 2; c.stroke(); c.restore();
      for (let n = 0; n < 7; n++) { const angle = n * TAU / 7; drawRock(c, p.x + Math.cos(angle) * (radius + 26), p.y + Math.sin(angle) * (radius + 20), 10 + r() * 9, r() * 3); }
    }
    // Bases are broad military platforms, leaving readable walkable space.
    for (let team = 0; team < 2; team++) {
      const p = point(MAP.bases?.[team] || { x: team ? 2740 : 260, y: team ? 260 : 1940 });
      hex(c, p.x + 8, p.y + 12, 210, '#08161566', null, 1, Math.PI / 6);
      hex(c, p.x, p.y, 204, '#334846', '#698076', 5, Math.PI / 6);
      hex(c, p.x, p.y, 180, '#43544e', '#1e3635', 3, Math.PI / 6);
      hex(c, p.x, p.y, 156, '#3a4b45', `${TEAMS[team]}66`, 2, Math.PI / 6);
      for (let n = 0; n < 6; n++) {
        const a = n * TAU / 6 + Math.PI / 6;
        line(c, p.x + Math.cos(a) * 65, p.y + Math.sin(a) * 65, p.x + Math.cos(a) * 172, p.y + Math.sin(a) * 172, '#71817944', 2);
        circle(c, p.x + Math.cos(a) * 180, p.y + Math.sin(a) * 180, 5, TEAMS[team]);
      }
      c.save(); c.globalAlpha = .6; label(c, team ? 'CINDER SANCTUM' : 'TIDE SANCTUM', p.x, p.y + (team ? 144 : -142), '#c4cec0', 15); c.restore();
    }
    // Dense, painterly forest clusters live away from clear combat corridors.
    for (let i = 0; i < 560; i++) {
      const x = 36 + r() * (W - 72), y = 36 + r() * (H - 72);
      if (laneDistance(x, y) < 112) continue;
      if ((MAP.bases || []).some(p => Math.hypot(x - p.x, y - p.y) < 245)) continue;
      if ((MAP.camps || []).some(p => Math.hypot(x - p.x, y - p.y) < (p.radius || 90) + 60)) continue;
      if (river.some((p, j) => j && distanceToSegment(x, y, river[j - 1], p) < 125)) continue;
      if (r() < .72) drawPine(c, x, y, 22 + r() * 26, (r() - .5) * .6);
      else drawRock(c, x, y, 14 + r() * 23, r() * TAU);
    }
    // Ruined border columns and little firefly beds give the valley its own identity.
    for (let i = 0; i < 95; i++) {
      const x = r() * W, y = r() * H;
      if (laneDistance(x, y) < 100) continue;
      c.fillStyle = '#aaba6f35'; c.fillRect(x, y, 2, 3); c.fillRect(x + 7, y - 4, 2, 2);
    }
    c.strokeStyle = '#0a1a18'; c.lineWidth = 34; c.strokeRect(0, 0, W, H);
  }

  render(state, opts = {}) {
    if (!state) return;
    const c = this.ctx, player = (state.heroes || []).find(h => h.id === opts.playerId) || state.heroes?.[0];
    const now = finite(opts.time, finite(state.time));
    this.camera = opts.camera || (player ? { x: player.x, y: player.y } : this.camera);
    this.scale = Math.max(.18, finite(opts.zoom, 1));
    if (opts.menu) { this.camera = { x: MAP.width / 2, y: MAP.height / 2 }; this.scale = Math.max(this.width / MAP.width, this.height / MAP.height) * 1.06; }
    this.camera = { x: finite(this.camera.x, MAP.width / 2), y: finite(this.camera.y, MAP.height / 2) };
    if (!opts.menu) {
      // Keep spawn/base views on the battlefield while allowing a little breathing
      // room beyond its edge. Store the rendered camera itself so aiming and the
      // minimap viewport always use the same transform as the battlefield.
      const padding = 120, halfWidth = this.width / this.scale / 2, halfHeight = this.height / this.scale / 2;
      this.camera.x = halfWidth * 2 >= MAP.width + padding * 2 ? MAP.width / 2 : clamp(this.camera.x, halfWidth - padding, MAP.width - halfWidth + padding);
      this.camera.y = halfHeight * 2 >= MAP.height + padding * 2 ? MAP.height / 2 : clamp(this.camera.y, halfHeight - padding, MAP.height - halfHeight + padding);
    }
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = '#0c1918'; c.fillRect(0, 0, this.width, this.height);
    c.save(); c.translate(this.width / 2, this.height / 2); c.scale(this.scale, this.scale); c.translate(-this.camera.x, -this.camera.y);
    this.bounds = { left: this.camera.x - this.width / this.scale / 2 - 150, top: this.camera.y - this.height / this.scale / 2 - 180, right: this.camera.x + this.width / this.scale / 2 + 150, bottom: this.camera.y + this.height / this.scale / 2 + 180 };
    c.drawImage(this.map, 0, 0);
    for (const z of state.zones || []) if (this._visible(z)) this._zone(c, z, now);
    if (player && opts.showRanges && !opts.menu && player.hp > 0) {
      const range = heroData(player.heroId).stats?.range || 300;
      c.save(); c.globalAlpha = .22; c.setLineDash([3, 12]); circle(c, player.x, player.y, range, null, '#e9e4bd', 1.2 / this.scale); c.restore();
      if (opts.aim) {
        const aim = opts.aim, a = Math.atan2(aim.y, aim.x);
        c.save(); c.globalAlpha = .28; line(c, player.x + Math.cos(a) * 34, player.y + Math.sin(a) * 34, player.x + Math.cos(a) * Math.min(range, 170), player.y + Math.sin(a) * Math.min(range, 170), '#f8edc9', 1.2 / this.scale); c.restore();
      }
    }
    for (const s of state.structures || []) if (this._visible(s)) this._structure(c, s, now, player?.team, opts.showRanges);
    const actors = [...(state.units || []), ...(state.heroes || [])].filter(a => a.hp > 0 && !a.respawn && this._visible(a)).sort((a, b) => a.y - b.y);
    for (const a of actors) { if (a.heroId) this._hero(c, a, now, a.id === opts.playerId); else this._unit(c, a, now); }
    for (const p of state.projectiles || []) if (this._visible(p)) this._projectile(c, p, now);
    for (const e of state.effects || []) if (this._visible(e)) this._effect(c, e, now);
    for (const a of actors) this._actorLabel(c, a, a.id === opts.playerId);
    for (const s of state.structures || []) if (s.hp > 0 && this._visible(s)) this._bar(c, s.x, s.y - (s.type === 'core' ? 98 : 73), s.hp, s.maxHp, s.type === 'core' ? 98 : 76, TEAMS[s.team] || '#d6c38c', false);
    c.restore();
    if (!opts.menu) {
      const vignette = c.createRadialGradient(this.width / 2, this.height / 2, this.height * .25, this.width / 2, this.height / 2, Math.max(this.width, this.height) * .65);
      vignette.addColorStop(0, '#00000000'); vignette.addColorStop(1, '#03101580'); c.fillStyle = vignette; c.fillRect(0, 0, this.width, this.height);
      if (player && player.hp / player.maxHp < .3 && player.hp > 0) {
        const danger = c.createRadialGradient(this.width / 2, this.height / 2, this.height * .2, this.width / 2, this.height / 2, Math.max(this.width, this.height) * .62);
        danger.addColorStop(0, '#ad292000'); danger.addColorStop(1, `rgba(173,41,32,${.2 + Math.sin(now * 4) * .05})`); c.fillStyle = danger; c.fillRect(0, 0, this.width, this.height);
      }
    }
    this.lastTime = now;
  }

  _visible(a) { const b = this.bounds; return finite(a.x) > b.left && finite(a.x) < b.right && finite(a.y) > b.top && finite(a.y) < b.bottom; }

  _hero(c, h, time, selected) {
    const color = PALETTE[h.heroId] || '#bac4c6', team = TEAMS[h.team] || '#ccc';
    const old = this.positions.get(h.id), changed = old && Math.hypot(h.x - old.x, h.y - old.y) > .15;
    const movingUntil = changed ? time + .17 : old?.movingUntil || 0, moving = time < movingUntil;
    this.positions.set(h.id, { x: h.x, y: h.y, movingUntil });
    const stride = moving ? Math.sin(time * 14 + h.team) * 3.8 : Math.sin(time * 2) * .4;
    c.save(); c.translate(h.x, h.y);
    if (h.stealth > 0 || h.invisible > 0) c.globalAlpha = .45;
    ellipse(c, 5, 9, 25, 16, '#03101188');
    if (selected) { c.save(); c.rotate(time * .25); c.setLineDash([18, 8]); circle(c, 0, 0, 33, null, '#e8d6a5', 2); c.restore(); }
    else { c.save(); c.globalAlpha = .8; c.beginPath(); c.ellipse(0, 4, 26, 18, 0, 0, TAU); c.strokeStyle = team; c.lineWidth = 2; c.stroke(); c.restore(); }
    if (h.shield > 0) { c.save(); c.globalAlpha = .4; c.shadowColor = team; c.shadowBlur = 8; circle(c, 0, -3, 35, '#65dad511', team, 2); c.restore(); }
    if (h.buff > 0) {
      c.save(); c.globalAlpha = .65; c.rotate(time * 2.3);
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4; line(c, Math.cos(a) * 28, Math.sin(a) * 28, Math.cos(a + .3) * 36, Math.sin(a + .3) * 36, color, 2.5); }
      c.restore();
    }
    if (h.recall > 0 || h.recalling) {
      c.save(); c.rotate(time * 3); hex(c, 0, 0, 43 + Math.sin(time * 7) * 3, '#5ed9d416', '#8befeb', 2); c.restore();
      for (let i = 0; i < 4; i++) { const y = -(time * 30 + i * 18) % 75; line(c, -15 + i * 10, y, -15 + i * 10, y - 14, '#aaf4e266', 2); }
    }
    c.rotate(finite(h.angle));
    // Models face the positive X axis. Boots/shoulders establish actual silhouettes.
    c.fillStyle = '#15242a'; c.fillRect(-12 + stride, -16, 17, 9); c.fillRect(-12 - stride, 7, 17, 9);
    if (h.heroId === 'rook') {
      poly(c, [[-21, -18], [3, -23], [15, -13], [17, 12], [1, 23], [-21, 17]], '#6a7980', '#1d3038', 2.5);
      poly(c, [[-19, -11], [1, -16], [11, -6], [11, 8], [-4, 16], [-21, 10]], '#344e59', '#bca675', 1.5);
      c.fillStyle = '#9ca8a8'; c.fillRect(-10, -23, 15, 9); c.fillRect(-10, 14, 15, 9);
      line(c, 2, 17, 24, 27, '#776c55', 5); poly(c, [[21, 18], [36, 23], [31, 36], [17, 30]], '#8e9b9c', '#324950', 2);
      poly(c, [[13, -28], [25, -27], [29, -8], [23, 5], [11, 0]], '#3a5861', '#d4b97d', 3);
      circle(c, 2, -2, 10, '#879a9f', '#223a42', 2); line(c, 7, -8, 10, 4, '#ffe3a1', 3);
    } else if (h.heroId === 'vesper') {
      poly(c, [[-24, -15], [-5, -21], [11, -11], [9, 12], [-8, 20], [-25, 12], [-17, 0]], '#3b6176', '#142e3c', 2);
      line(c, -17, -11, -2, -14, '#8da8ac', 2); c.fillStyle = '#b9a080'; c.fillRect(2, -17, 14, 7); c.fillRect(3, 9, 15, 7);
      c.fillStyle = '#23343b'; c.fillRect(4, -11, 37, 6); c.fillStyle = '#9ba9a7'; c.fillRect(28, -10, 22, 4); c.fillStyle = '#809697'; c.fillRect(17, -16, 10, 6);
      circle(c, -1, 0, 10, '#1d323f', '#77949a', 1.5); poly(c, [[4, -7], [11, -4], [10, 6], [4, 8]], '#bc9a7b'); line(c, 8, -4, 10, 1, '#d6e2dc', 2);
    } else if (h.heroId === 'volt') {
      poly(c, [[-27, -17], [-7, -22], [11, -11], [10, 14], [-8, 22], [-27, 16], [-17, 0]], '#43547c', '#233451', 2);
      poly(c, [[-25, -11], [-5, -13], [4, 1], [-8, 16], [-24, 14]], '#7180aa');
      line(c, 4, 19, 36, 20, '#728daa', 4); hex(c, 38, 20, 9, '#354c72', '#bccdff', 2); circle(c, 38, 20, 3.5, '#e0e5ff');
      circle(c, 1, 0, 11, '#8391b1', '#334364', 2); poly(c, [[5, -8], [12, -3], [11, 7], [5, 8]], '#233b51'); line(c, 9, -3, 9, 3, '#d6ddff', 3);
      c.save(); c.globalAlpha = .6; const phase = time * 2; circle(c, 13 + Math.cos(phase) * 6, -22 + Math.sin(phase) * 4, 4, '#b7c7ff'); c.restore();
    } else if (h.heroId === 'briar') {
      poly(c, [[-28, -20], [-11, -23], [6, -16], [13, 0], [6, 16], [-11, 23], [-28, 19], [-19, 3]], '#577957', '#284536', 2);
      for (let i = -1; i <= 1; i++) { c.save(); c.translate(-19, i * 13); c.rotate(i * .5); ellipse(c, 0, 0, 12, 5, '#82a064'); c.restore(); }
      line(c, 5, 17, 32, 24, '#a29670', 4); line(c, 25, 22, 33, 13, '#a29670', 3); circle(c, 35, 20, 6, '#acdd94');
      circle(c, 2, 0, 10, '#77916c', '#2c4b36', 2); poly(c, [[7, -7], [12, -3], [11, 5], [5, 8]], '#cab996');
      line(c, -1, -7, 6, -19, '#b9af88', 3); line(c, -1, 7, 5, 18, '#b9af88', 3); line(c, 4, -14, -3, -16, '#b9af88', 2);
    } else if (h.heroId === 'shade') {
      poly(c, [[-28, -19], [-8, -23], [10, -12], [12, 12], [-8, 23], [-29, 18], [-19, 0]], '#514b69', '#24243d', 2);
      poly(c, [[-23, -14], [-4, -12], [3, 0], [-7, 12], [-24, 15], [-16, 0]], '#7f6f94');
      for (const sy of [-1, 1]) { line(c, 2, sy * 17, 17, sy * 22, '#9983b6', 4); poly(c, [[16, sy * 23], [40, sy * 15], [25, sy * 26]], '#d8cce7', '#7a7196', 1); }
      circle(c, 1, 0, 11, '#736783', '#3a3454', 2); poly(c, [[6, -8], [13, -3], [12, 6], [6, 8]], '#302b46'); line(c, 10, -4, 10, 4, '#dcb9fa', 2.5);
    } else {
      c.fillStyle = '#374b4d'; c.fillRect(-23, -16, 14, 32); c.fillStyle = '#c4945d'; c.fillRect(-23, -13, 5, 11); c.fillRect(-23, 2, 5, 11);
      poly(c, [[-13, -20], [5, -20], [13, -9], [13, 11], [3, 20], [-14, 18]], '#9e744e', '#443f32', 2);
      c.fillStyle = '#4e5858'; c.fillRect(6, -20, 29, 10); c.fillStyle = '#a8b2ab'; c.fillRect(27, -18, 17, 6);
      line(c, 4, 15, 26, 23, '#c1bba7', 5); hex(c, 29, 24, 8, '#9aa89e', '#3e5455', 2);
      circle(c, 0, 0, 11, '#ba8a58', '#534b3b', 2); line(c, 6, -7, 10, 6, '#485c61', 5); circle(c, 9, -4, 2.5, '#a6e7df'); circle(c, 9, 3, 2.5, '#a6e7df');
    }
    // Tiny team sash provides allegiance without changing hero identity.
    line(c, -11, -10, -11, 10, team, 2.4);
    c.restore();
    if (h.stun > 0 || h.stunned > 0 || h.status?.stun > 0) {
      c.save(); c.translate(h.x, h.y - 37); c.rotate(time * 2); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; poly(c, [[Math.cos(a) * 12, Math.sin(a) * 5 - 3], [Math.cos(a) * 12 + 3, Math.sin(a) * 5], [Math.cos(a) * 12, Math.sin(a) * 5 + 3], [Math.cos(a) * 12 - 3, Math.sin(a) * 5]], '#f8d68e'); } c.restore();
    }
  }

  _unit(c, u, time) {
    const type = u.type || 'melee', color = TEAMS[u.team] || '#b9aa73', angle = finite(u.angle, u.team ? Math.PI : 0);
    c.save(); c.translate(u.x, u.y); ellipse(c, 4, 7, type === 'boss' ? 39 : 15, type === 'boss' ? 24 : 10, '#06131188');
    if (type === 'monster' || type === 'boss' || u.team === -1) {
      const size = type === 'boss' ? 2 : (u.radius > 25 ? 1.5 : 1);
      c.scale(size, size); c.rotate(angle);
      for (let i = -1; i <= 1; i += 2) { poly(c, [[-18, i * 6], [-24, i * 18], [-6, i * 16], [4, i * 9]], '#574f43', '#2c302a', 2); }
      poly(c, [[-21, -11], [-10, -24], [12, -21], [24, -7], [24, 10], [9, 24], [-15, 20], [-24, 6]], type === 'boss' ? '#65736b' : '#7b7561', '#343e37', 2);
      poly(c, [[-15, -10], [-5, -19], [11, -14], [14, 6], [0, 15], [-18, 7]], type === 'boss' ? '#909b79' : '#a49c76');
      poly(c, [[8, -11], [26, -11], [34, 0], [24, 13], [8, 12]], '#545e53', '#303e34', 2);
      poly(c, [[17, -12], [21, -27], [26, -9]], '#c7bea1'); poly(c, [[18, 13], [22, 26], [26, 10]], '#c7bea1');
      line(c, 26, -7, 29, -3, '#f5cd81', 3); line(c, 27, 4, 26, 8, '#f5cd81', 3);
      if (type === 'boss') { for (const [px, py] of [[-15, -7], [-9, 9], [4, -13]]) { poly(c, [[px - 3, py + 6], [px, py - 10], [px + 7, py + 2]], '#8ee1d0', '#355d55', 1); } }
    } else if (type === 'turret') {
      if (u.ultimate) { c.scale(1.25, 1.25); circle(c, 0, 0, 26, '#e8b06915', '#e8b069aa', 2); }
      hex(c, 0, 0, 21, '#344c4b', color, 2); c.rotate(angle); c.fillStyle = '#78918a'; c.fillRect(-9, -10, 20, 20); c.fillStyle = '#bdc5b0'; c.fillRect(6, -4, 29, 8); circle(c, 0, 0, 7, '#304d54', color, 2);
      if (u.ultimate) { c.fillStyle = '#caab78'; c.fillRect(4, -11, 28, 5); c.fillRect(4, 6, 28, 5); }
    } else if (type === 'siege' || type === 'cannon') {
      c.rotate(angle); c.fillStyle = '#172b31'; c.fillRect(-18, -18, 32, 7); c.fillRect(-18, 11, 32, 7); poly(c, [[-18, -12], [15, -12], [22, 0], [12, 12], [-18, 12]], '#5a6c68', color, 2); c.fillStyle = '#9eaea6'; c.fillRect(-4, -4, 38, 8); c.fillStyle = color; c.fillRect(-13, -8, 7, 16);
    } else {
      c.rotate(angle); c.fillStyle = '#21363a'; c.fillRect(-11, -13, 13, 6); c.fillRect(-11, 7, 13, 6);
      poly(c, [[-13, -10], [2, -15], [11, -6], [12, 7], [0, 14], [-13, 10]], '#5a7170', '#263e42', 2);
      poly(c, [[-13, -8], [-5, -9], [-5, 10], [-14, 8]], color);
      circle(c, 1, 0, 7, '#9baca5', '#314b4e', 2);
      if (type === 'ranged' || type === 'caster') { line(c, 3, 11, 24, 12, '#8b8870', 3); circle(c, 25, 12, 4, color); }
      else { poly(c, [[8, 12], [30, 7], [24, 13], [10, 16]], '#c2ccba'); poly(c, [[8, -17], [19, -16], [20, -4], [11, 0]], '#526b70', color, 1.5); }
    }
    c.restore();
  }

  _structure(c, s, time, playerTeam, ranges = false) {
    const team = TEAMS[s.team] || '#d6c58c', core = s.type === 'core';
    c.save(); c.translate(s.x, s.y);
    if (s.hp <= 0) {
      hex(c, 0, 0, core ? 67 : 45, '#283c36', '#445448', 3);
      for (let i = 0; i < 6; i++) drawRock(c, Math.cos(i * 2.1) * 28, Math.sin(i * 2.1) * 24, 9 + i * 2, i);
      c.restore(); return;
    }
    if (ranges && !core && s.team !== playerTeam) {
      c.save(); c.setLineDash([10, 13]); circle(c, 0, 0, s.range || 310, '#ef817906', '#ef81792e', 1.5); c.restore();
    }
    ellipse(c, 12, 23, core ? 72 : 46, core ? 44 : 29, '#03141099');
    hex(c, 0, 7, core ? 68 : 46, '#253d40', '#6d837a', 3, Math.PI / 6);
    hex(c, 0, 0, core ? 59 : 39, '#5f7269', '#91a298', 2, Math.PI / 6);
    if (core) {
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + Math.PI / 4, px = Math.cos(a) * 44, py = Math.sin(a) * 35;
        poly(c, [[px - 10, py + 6], [px - 10, py - 29], [px + 4, py - 37], [px + 14, py - 26], [px + 14, py + 5], [px + 3, py + 12]], '#546a66', '#a0aea0', 2);
        line(c, px + 4, py - 29, px + 4, py - 12, team, 3);
      }
      const bob = Math.sin(time * 1.8) * 4;
      c.save(); c.translate(0, -30 + bob); c.shadowColor = team; c.shadowBlur = 24;
      poly(c, [[0, -42], [24, -7], [18, 22], [0, 40], [-21, 12], [-25, -8]], team, '#c0f3e2', 2);
      c.shadowBlur = 0; poly(c, [[0, -42], [2, 2], [-21, 12], [-25, -8]], '#d8fff466'); poly(c, [[2, 2], [24, -7], [18, 22], [0, 40]], '#133b4766'); c.restore();
      c.save(); c.scale(1, .4); c.rotate(time * .25); c.setLineDash([30, 13]); circle(c, 0, 0, 67, null, `${team}aa`, 3); c.restore();
      if (s.invulnerable || s.protected || s.shielded) { c.save(); c.globalAlpha = .35; c.beginPath(); c.ellipse(0, -20, 72, 86, 0, 0, TAU); c.fillStyle = `${team}12`; c.fill(); c.strokeStyle = team; c.lineWidth = 1.5; c.stroke(); c.restore(); }
    } else {
      poly(c, [[-24, 7], [-24, -33], [-8, -48], [22, -36], [25, 8], [0, 24]], '#566e6a', '#9aab9d', 2);
      poly(c, [[0, -40], [22, -36], [25, 8], [0, 24]], '#3b5353');
      poly(c, [[-24, -33], [-8, -48], [22, -36], [0, -22]], '#8c9d8d');
      line(c, -12, -19, -12, 3, team, 4); line(c, 10, -13, 10, 6, team, 4);
      c.save(); c.translate(-1, -40); c.rotate(finite(s.angle, s.team ? Math.PI * .75 : -Math.PI * .25));
      c.fillStyle = '#193738'; c.fillRect(-8, -9, 23, 18); c.fillStyle = '#9faf9d'; c.fillRect(5, -5, 34, 10); c.fillStyle = team; c.fillRect(30, -5, 4, 10); circle(c, 0, 0, 12, '#536e6c', '#b6c5ad', 2); circle(c, 0, 0, 4, team); c.restore();
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + time * .3; circle(c, Math.cos(a) * 25, -38 + Math.sin(a) * 12, 1.5, `${team}77`); }
    }
    c.restore();
  }

  _bar(c, x, y, hp, maxHp, width, color, hero = false, shield = 0) {
    const ratio = clamp(hp / Math.max(1, maxHp), 0, 1), h = hero ? 7 : 5;
    c.fillStyle = '#07151bea'; c.fillRect(x - width / 2 - 2, y - 2, width + 4, h + 4);
    c.fillStyle = '#344044'; c.fillRect(x - width / 2, y, width, h);
    c.fillStyle = color; c.fillRect(x - width / 2, y, width * ratio, h);
    c.fillStyle = '#ffffff30'; c.fillRect(x - width / 2, y, width * ratio, 2);
    if (shield > 0) { c.fillStyle = '#d7eaf0'; c.fillRect(x - width / 2, y, width * Math.min(1, shield / Math.max(1, maxHp)), 2); }
    if (hero) { c.fillStyle = '#091721aa'; const steps = Math.floor(maxHp / 250); for (let i = 1; i < steps; i++) c.fillRect(x - width / 2 + width * i / steps, y, 1, h); }
  }

  _actorLabel(c, a, selected) {
    const hero = !!a.heroId;
    if (hero) {
      const width = 68, name = a.name || heroData(a.heroId).name;
      label(c, name, a.x, a.y - 60, selected ? '#f4e7b9' : '#e1e9df', 13);
      this._bar(c, a.x, a.y - 46, a.hp, a.maxHp, width, selected ? '#a7d16b' : TEAMS[a.team], true, a.shield);
      c.fillStyle = '#11222a'; c.fillRect(a.x - width / 2, a.y - 36, width, 3); c.fillStyle = '#75a3d4'; c.fillRect(a.x - width / 2, a.y - 36, width * clamp(finite(a.mana) / Math.max(1, finite(a.maxMana, 100)), 0, 1), 3);
      c.fillStyle = '#12282a'; c.fillRect(a.x - 49, a.y - 49, 14, 14); label(c, a.level || 1, a.x - 42, a.y - 42, '#ecdfb4', 10);
    } else if (a.type === 'boss') {
      label(c, a.name || 'RIFT GUARDIAN', a.x, a.y - 74, '#e1cb9a', 13); this._bar(c, a.x, a.y - 59, a.hp, a.maxHp, 88, '#d9b379');
    } else if (a.hp < a.maxHp || a.team === -1) this._bar(c, a.x, a.y - (a.team === -1 ? 33 : 24), a.hp, a.maxHp, a.team === -1 ? 42 : 28, TEAMS[a.team] || '#c7b779');
  }

  _projectile(c, p, time) {
    const col = p.color || TEAMS[p.team] || '#e8d69d', a = p.angle ?? Math.atan2(finite(p.vy), finite(p.vx)), r = p.radius || (p.type === 'rocket' ? 6 : 3);
    c.save(); c.translate(p.x, p.y); c.rotate(a); c.globalAlpha = .5; line(c, -22, 0, 0, 0, col, r * 1.5); c.globalAlpha = 1;
    if (p.type === 'hook') { poly(c, [[6, 0], [-3, -7], [-9, -5], [-4, -2], [-8, 5], [-2, 7]], '#cad7cc', col, 1); }
    else if (p.type === 'knife' || p.type === 'thorn') { poly(c, [[r * 2, 0], [-r, -r * .55], [-r * .5, 0], [-r, r * .55]], p.type === 'knife' ? '#e5dced' : '#c6dfa1', col, 1); }
    else if (p.type === 'electric') { poly(c, [[12, -2], [1, -8], [0, -2], [-11, 3], [-1, 6], [2, 1]], '#d8ecff', col, 2); }
    else if (p.type === 'rail') { line(c, -45, 0, 8, 0, col, 5); line(c, -18, 0, 10, 0, '#f6ead9', 2); }
    else if (p.type === 'rocket' || p.type === 'bolt' || p.type === 'shell') { poly(c, [[9, 0], [-5, -4], [-8, 0], [-5, 4]], '#eef0cc', col, 1); circle(c, -11, 0, 3 + Math.sin(time * 40), '#f8bd6d'); }
    else { ellipse(c, 0, 0, r * 1.8, r, col); circle(c, 1, 0, r * .55, '#f7f7dd'); }
    c.restore();
  }

  _zone(c, z, time) {
    const col = z.color || TEAMS[z.team] || '#bca2d4', r = z.radius || z.r || 90;
    const kind = z.type || z.kind || '';
    c.save(); c.globalAlpha = .7; circle(c, z.x, z.y, r, `${col}18`, `${col}aa`, 2);
    if (z.delay > 0) {
      c.save(); c.setLineDash([7, 7]); circle(c, z.x, z.y, r, '#f0b57a10', '#f3c28e', 3); c.restore();
      circle(c, z.x, z.y, r * clamp(1 - z.delay / .8, .05, 1), null, '#f3c28e88', 2);
    }
    c.save(); c.translate(z.x, z.y); c.rotate(time * .35); c.setLineDash([16, 12]); circle(c, 0, 0, r * .87, null, `${col}65`, 1.5); c.restore();
    if (/heal|garden|sanctuary|bloom/.test(kind)) {
      for (let i = 0; i < 9; i++) { const a = i * 2.39, radius = r * .8 * Math.sqrt((i + 1) / 10), x = z.x + Math.cos(a) * radius, y = z.y + Math.sin(a) * radius - (time * 15 + i * 9) % 30; line(c, x - 3, y, x + 3, y, col, 2); line(c, x, y - 3, x, y + 3, col, 2); }
    } else if (/storm|electric|field|static/.test(kind)) {
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + Math.floor(time * 5) * .3; const px = z.x + Math.cos(a) * r * .75, py = z.y + Math.sin(a) * r * .75; line(c, z.x, z.y, (px + z.x) / 2 + Math.sin(i) * 18, (py + z.y) / 2 - 11, col, 1.5); line(c, (px + z.x) / 2 + Math.sin(i) * 18, (py + z.y) / 2 - 11, px, py, col, 1.5); }
    } else if (/root|thorn|bramble/.test(kind)) {
      for (let i = 0; i < 10; i++) { const a = i * 2.4, radius = r * .85 * Math.sqrt((i + 1) / 11), x = z.x + Math.cos(a) * radius, y = z.y + Math.sin(a) * radius; poly(c, [[x - 3, y + 7], [x, y - 13], [x + 4, y + 4]], col); }
    } else if (kind === 'trap') {
      c.save(); c.translate(z.x, z.y); hex(c, 0, 0, 14, '#38443b', col, 2); line(c, -9, -9, 9, 9, col, 2); line(c, 9, -9, -9, 9, col, 2); circle(c, 0, 0, 4, '#e6d3ac'); c.restore();
    } else if (kind === 'quake') {
      for (let i = 0; i < 7; i++) { const a = i * TAU / 7; line(c, z.x + Math.cos(a) * 20, z.y + Math.sin(a) * 20, z.x + Math.cos(a + .2) * r * .86, z.y + Math.sin(a + .2) * r * .86, '#d9b77d88', 3); }
    }
    c.restore();
  }

  _effect(c, e, time) {
    const color = e.color || '#e1d6a7', type = e.type || e.kind || '', radius = e.radius || e.r || 30;
    const life = e.life ?? e.ttl ?? .5, maxLife = e.maxLife ?? e.duration ?? 1;
    const progress = clamp(1 - life / Math.max(.1, maxLife), 0, 1), alpha = clamp(life / Math.min(maxLife, .45), 0, 1);
    c.save(); c.globalAlpha = alpha;
    if (e.text !== undefined || /text|damage|gold/.test(type)) {
      label(c, e.text ?? e.amount ?? '', e.x, e.y - progress * 40, color, e.critical ? 20 : 15);
    } else if (/beam|lightning|chain|shot|rail/.test(type) || Number.isFinite(e.x2)) {
      const x2 = finite(e.x2, e.x + Math.cos(e.angle || 0) * (e.length || 150)), y2 = finite(e.y2, e.y + Math.sin(e.angle || 0) * (e.length || 150));
      line(c, e.x, e.y, x2, y2, `${color}55`, 9); line(c, e.x, e.y, x2, y2, color, 3);
      if (/lightning|chain/.test(type)) {
        const dx = x2 - e.x, dy = y2 - e.y; c.beginPath(); c.moveTo(e.x, e.y); for (let i = 1; i <= 6; i++) c.lineTo(e.x + dx * i / 6 + Math.sin(i * 17 + time * 40) * 7, e.y + dy * i / 6 + Math.cos(i * 9 + time * 30) * 7); c.strokeStyle = '#eff4ff'; c.lineWidth = 1.5; c.stroke();
      }
    } else if (/slash|cleave/.test(type)) {
      c.translate(e.x, e.y); c.rotate(e.angle || 0); c.beginPath(); c.arc(0, 0, radius * (.6 + progress * .5), -1.1, 1.1); c.strokeStyle = color; c.lineWidth = 10 * (1 - progress) + 1; c.stroke();
    } else if (/death|explosion|impact|burst|slam/.test(type)) {
      circle(c, e.x, e.y, radius * (.3 + progress), `${color}11`, color, Math.max(1, 5 * (1 - progress)));
      for (let i = 0; i < 9; i++) { const a = i * TAU / 9, d = radius * (.2 + progress); line(c, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, e.x + Math.cos(a) * (d + 8), e.y + Math.sin(a) * (d + 8), color, 2); }
    } else if (/dash|blink/.test(type)) {
      circle(c, e.x, e.y, radius * (.5 + progress), null, color, 3); circle(c, e.x, e.y, radius * .4 * (1 - progress), `${color}44`);
    } else { circle(c, e.x, e.y, radius * (.5 + progress * .5), `${color}11`, color, 2); }
    c.restore();
  }

  minimap(canvas, state, playerId = 'h0') {
    if (!canvas || !state) return;
    const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, sx = w / MAP.width, sy = h / MAP.height;
    c.clearRect(0, 0, w, h); c.drawImage(this.map, 0, 0, w, h); c.fillStyle = '#07171942'; c.fillRect(0, 0, w, h);
    for (const s of state.structures || []) {
      if (s.hp <= 0) continue; const x = s.x * sx, y = s.y * sy, size = s.type === 'core' ? 5 : 3.5;
      poly(c, [[x, y - size], [x + size, y], [x, y + size], [x - size, y]], TEAMS[s.team], '#08141b', 1);
    }
    for (const u of state.units || []) {
      if (u.hp <= 0) continue; if (u.type === 'boss') hex(c, u.x * sx, u.y * sy, 4, '#e5c282', '#071a1a', 1);
      else if (u.team === -1) circle(c, u.x * sx, u.y * sy, 2, '#b6aa75');
      else circle(c, u.x * sx, u.y * sy, 1.3, TEAMS[u.team]);
    }
    for (const hro of state.heroes || []) {
      if (hro.hp <= 0 || hro.respawn) continue;
      circle(c, hro.x * sx, hro.y * sy, hro.id === playerId ? 5 : 3.8, hro.id === playerId ? '#efe2b1' : TEAMS[hro.team], '#0e2527', 1.5);
    }
    const vw = this.width / this.scale * sx, vh = this.height / this.scale * sy;
    c.strokeStyle = '#e8edda88'; c.lineWidth = 1; c.strokeRect(this.camera.x * sx - vw / 2, this.camera.y * sy - vh / 2, vw, vh);
    c.strokeStyle = '#9aaf9b44'; c.lineWidth = 1; c.strokeRect(.5, .5, w - 1, h - 1);
  }
}
