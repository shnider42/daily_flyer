// Static terrain treatment for the larger field operations. Every texture is
// painted once; collision, cover, fog and actors continue to use world units.
const TAU = Math.PI * 2;
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const hash = n => { const value = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return value - Math.floor(value); };
const line = (ctx, x1, y1, x2, y2, color, width = 1) => {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
};
const oval = (ctx, x, y, rx, ry, angle, fill) => {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), angle, 0, TAU); ctx.fillStyle = fill; ctx.fill();
};

export const BATTLEFIELD_CACHE_PIXEL_LIMIT = 2400 * 1900;

/** Preserve the old native cache and bound larger ground textures to its pixel
 * budget. Room cutaways, moving actors, effects, hitboxes and aim stay native. */
export function battlefieldCacheSize(world) {
  const worldWidth = Math.max(1, finite(world?.width, 2400));
  const worldHeight = Math.max(1, finite(world?.height, 1900));
  const scale = Math.min(1, Math.sqrt(BATTLEFIELD_CACHE_PIXEL_LIMIT / (worldWidth * worldHeight)), 4096 / Math.max(worldWidth, worldHeight));
  const width = Math.max(1, Math.floor(worldWidth * scale));
  const height = Math.max(1, Math.floor(worldHeight * scale));
  return { width, height, worldWidth, worldHeight, scaleX: width / worldWidth, scaleY: height / worldHeight };
}

const PALETTES = Object.freeze({
  hedgerow: Object.freeze({ ground: '#737951', margin: '#626a48', road: '#8b805e', verge: '#696b48', grit: 'rgba(216,207,155,.10)' }),
  forest: Object.freeze({ ground: '#57634a', margin: '#46533f', road: '#776d53', verge: '#4d583f', grit: 'rgba(189,190,149,.09)' }),
  river: Object.freeze({ ground: '#6e7659', margin: '#59634c', road: '#88816a', verge: '#656d53', grit: 'rgba(199,204,174,.10)' }),
  industrial: Object.freeze({ ground: '#77786a', margin: '#5b6055', road: '#5c6058', verge: '#85806c', grit: 'rgba(215,212,189,.11)' }),
});

export function battlefieldPalette(world) {
  return PALETTES[world?.environment || world?.biome] || null;
}

export function terrainMapColor(kind) {
  if (['water', 'river', 'channel'].includes(kind)) return '#3e6268';
  if (kind === 'bridge') return '#a5a58a';
  if (['woodland', 'hedge'].includes(kind)) return '#233c2d';
  if (['forest', 'orchard'].includes(kind)) return '#40583a';
  if (kind === 'field') return '#72794c';
  if (kind === 'rail') return '#929886';
  if (kind === 'railcar') return '#958571';
  if (['wall', 'rubble'].includes(kind)) return '#6e7767';
  if (kind === 'trench') return '#3b3d2e';
  if (['mud', 'crater'].includes(kind)) return '#595a43';
  if (kind === 'yard') return '#6a6c5d';
  return '#526047';
}

/** Tree canopy exists only on authored impassable copses. Walkable forest and
 * orchard regions use low ground detail so there are no fictitious obstacles. */
function drawWoodland(ctx, t, seed, hedge = false) {
  const { x, y, w, h } = t;
  ctx.fillStyle = hedge ? '#394b30' : '#2c4033'; ctx.fillRect(x, y, w, h);
  const spacing = hedge ? 22 : 50, cols = Math.max(1, Math.ceil(w / spacing)), rows = Math.max(1, Math.ceil(h / spacing));
  const total = Math.min(360, cols * rows);
  for (let i = 0; i < total; i++) {
    const col = i % cols, row = Math.floor(i / cols), cellW = w / cols, cellH = h / rows;
    const px = x + (col + .5 + (hash(seed + i * 7) - .5) * .35) * cellW;
    const py = y + (row + .5 + (hash(seed + i * 7 + 1) - .5) * .35) * cellH;
    const r = Math.max(8, Math.min(hedge ? 20 : 38, Math.max(cellW, cellH) * .65));
    oval(ctx, px + 6, py + 8, r, r * .85, .3, 'rgba(17,31,23,.26)');
    oval(ctx, px, py, r, r * .78, hash(seed + i) * TAU, hedge ? '#4a6039' : '#3a523e');
    oval(ctx, px - r * .2, py - r * .18, r * .66, r * .5, -.4, hedge ? '#5a6c42' : '#486246');
    oval(ctx, px + r * .25, py + r * .15, r * .4, r * .32, .4, hedge ? '#344e2c' : '#2f4836');
    if (!hedge) line(ctx, px - 3, py + 1, px + 4, py + 7, '#6c7150', 2.5);
  }
  ctx.strokeStyle = hedge ? '#89916a' : '#65805b'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));
}

export function drawBattlefieldTerrain(ctx, terrain, world = {}) {
  const t = terrain, { x, y, w, h } = t;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
  const seed = x * .31 + y * .53 + finite(world.layoutSeed, 0), kind = t.kind;
  const water = ['water', 'river', 'channel'].includes(kind);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (water) {
    ctx.fillStyle = kind === 'channel' ? '#465b56' : '#3e5b60'; ctx.fillRect(x, y, w, h);
    const count = Math.min(340, Math.max(70, Math.floor(w * h / 4000)));
    for (let i = 0; i < count; i++) {
      const px = x + hash(seed + i * 7) * w, py = y + hash(seed + i * 7 + 1) * h;
      line(ctx, px, py, px + 16 + hash(seed + i + 7) * 55, py - 2, i % 3 ? 'rgba(184,205,189,.15)' : 'rgba(15,38,39,.23)', 1.4);
    }
    ctx.strokeStyle = '#858b69'; ctx.lineWidth = 14; ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(182,191,152,.25)'; ctx.lineWidth = 3; ctx.strokeRect(x + 8, y + 8, Math.max(1, w - 16), Math.max(1, h - 16));
  } else if (kind === 'field') {
    ctx.fillStyle = t.crop === 'fallow' ? '#84785a' : hash(seed) > .5 ? '#92905b' : '#81834f'; ctx.fillRect(x, y, w, h);
    const horizontal = t.orientation === 'horizontal', extent = horizontal ? h : w;
    for (let p = 10; p < extent; p += 16) {
      const color = p % 32 < 16 ? 'rgba(45,52,29,.22)' : 'rgba(201,187,113,.22)';
      if (horizontal) line(ctx, x + 9, y + p, x + w - 9, y + p, color, 5);
      else line(ctx, x + p, y + 9, x + p, y + h - 9, color, 5);
    }
    ctx.strokeStyle = '#726d48'; ctx.lineWidth = 12; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    // Paired wheel ruts identify the field edge without inventing a wall.
    for (const offset of [24, 34]) {
      if (horizontal) line(ctx, x + 15, y + offset, x + w - 15, y + offset, 'rgba(54,53,34,.24)', 2);
      else line(ctx, x + offset, y + 15, x + offset, y + h - 15, 'rgba(54,53,34,.24)', 2);
    }
  } else if (kind === 'woodland' || kind === 'hedge') {
    drawWoodland(ctx, t, seed, kind === 'hedge');
  } else if (kind === 'forest' || kind === 'orchard' || kind === 'grass') {
    ctx.fillStyle = kind === 'forest' ? '#536247' : kind === 'orchard' ? '#6d794e' : '#73805a'; ctx.fillRect(x, y, w, h);
    const count = Math.min(220, Math.max(20, Math.floor(w * h / 5500)));
    for (let i = 0; i < count; i++) {
      const px = x + hash(seed + i * 5) * w, py = y + hash(seed + i * 5 + 1) * h;
      oval(ctx, px, py, 9 + hash(seed + i) * 26, 3 + hash(seed + i + 9) * 12, hash(seed + i + 4) * TAU,
        i % 3 ? 'rgba(34,53,31,.10)' : 'rgba(160,170,111,.12)');
      if (kind === 'forest' && i % 4 === 0) line(ctx, px, py, px + 12, py + 4, 'rgba(153,146,103,.2)', 2);
    }
  } else if (kind === 'trench') {
    const horizontal = w >= h;
    ctx.fillStyle = '#736b4b'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#434738'; ctx.fillRect(x + 6, y + 6, Math.max(1, w - 12), Math.max(1, h - 12));
    ctx.fillStyle = '#5d5c43'; ctx.fillRect(x + 10, y + 10, Math.max(1, w - 20), Math.max(1, h - 20));
    for (let p = 12; p < (horizontal ? w : h) - 8; p += 24) {
      if (horizontal) {
        line(ctx, x + p, y + 9, x + p, y + h - 9, '#8a8262', 3);
        line(ctx, x + p, y + 1, x + p + 16, y + 1, '#a49a73', 5);
        line(ctx, x + p, y + h - 1, x + p + 16, y + h - 1, '#8c855f', 5);
      } else {
        line(ctx, x + 9, y + p, x + w - 9, y + p, '#8a8262', 3);
        line(ctx, x + 1, y + p, x + 1, y + p + 16, '#a49a73', 5);
        line(ctx, x + w - 1, y + p, x + w - 1, y + p + 16, '#8c855f', 5);
      }
    }
  } else if (kind === 'bridge') {
    ctx.fillStyle = '#a39c80'; ctx.fillRect(x, y, w, h);
    const horizontal = w >= h;
    ctx.fillStyle = '#7c806f'; ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
    const extent = horizontal ? w : h;
    for (let p = 8; p < extent; p += 24) {
      if (horizontal) line(ctx, x + p, y + 8, x + p, y + h - 8, 'rgba(48,55,47,.32)', 2);
      else line(ctx, x + 8, y + p, x + w - 8, y + p, 'rgba(48,55,47,.32)', 2);
    }
    if (horizontal) for (const side of [y + 4, y + h - 4]) line(ctx, x, side, x + w, side, '#b7b39b', 5);
    else for (const side of [x + 4, x + w - 4]) line(ctx, side, y, side, y + h, '#b7b39b', 5);
  } else if (kind === 'rail') {
    ctx.fillStyle = '#66695c'; ctx.fillRect(x, y, w, h);
    const vertical = h >= w, middle = vertical ? x + w / 2 : y + h / 2;
    for (let p = vertical ? y : x; p < (vertical ? y + h : x + w); p += 24) {
      if (vertical) line(ctx, middle - 22, p, middle + 22, p, '#43473e', 7);
      else line(ctx, p, middle - 22, p, middle + 22, '#43473e', 7);
    }
    for (const side of [-13, 13]) {
      if (vertical) line(ctx, middle + side, y, middle + side, y + h, '#b0ada0', 3);
      else line(ctx, x, middle + side, x + w, middle + side, '#b0ada0', 3);
    }
  } else if (kind === 'railcar') {
    const horizontal = w >= h, length = horizontal ? w : h, across = horizontal ? h : w;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); if (!horizontal) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#3b453c'; ctx.fillRect(-length / 2, -across / 2, length, across);
    ctx.fillStyle = hash(seed) > .5 ? '#84674f' : '#73796a'; ctx.fillRect(-length / 2 + 4, -across / 2 + 4, length - 8, across - 8);
    ctx.fillStyle = 'rgba(35,43,36,.2)'; ctx.fillRect(-length / 2 + 4, 0, length - 8, across / 2 - 4);
    for (let p = -length / 2 + 12; p < length / 2 - 8; p += 23) {
      line(ctx, p, -across / 2 + 6, p, across / 2 - 6, '#a39a7e', 2);
      line(ctx, p + 2, -across / 2 + 7, p + 2, across / 2 - 5, '#4f594b', 2);
    }
    line(ctx, -length / 2 + 5, -across / 2 + 4, length / 2 - 5, -across / 2 + 4, '#b5ab8d', 3);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#363f34'; ctx.fillRect(side * (length / 2 - 9) - 3, -across / 2 + 3, 6, across - 6);
      line(ctx, side * (length / 2 - 14), -across / 2 + 8, side * (length / 2 - 14), across / 2 - 8, '#b0a88e', 2);
    }
    ctx.restore();
  } else if (kind === 'mud' || kind === 'crater') {
    if (kind === 'mud') { ctx.fillStyle = '#726b50'; ctx.fillRect(x, y, w, h); }
    const count = kind === 'crater' ? Math.min(8, Math.max(1, Math.floor(w * h / 40000))) : Math.min(70, Math.max(5, Math.floor(w * h / 14000)));
    for (let i = 0; i < count; i++) {
      const px = x + w * (.12 + hash(seed + i * 7) * .76);
      const py = y + h * (.12 + hash(seed + i * 7 + 1) * .76);
      const radius = kind === 'crater' ? Math.min(Math.min(w, h) * .32, 26 + hash(seed + i + 8) * 48) : 9 + hash(seed + i + 8) * 30;
      const contour = (scale, dx, dy, color) => {
        ctx.beginPath();
        for (let j = 0; j < 19; j++) {
          const angle = j / 19 * TAU, reach = radius * scale * (.8 + hash(seed + i * 31 + j * 5) * .33);
          const qx = px + dx + Math.cos(angle) * reach, qy = py + dy + Math.sin(angle) * reach * .74;
          if (j) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy);
        }
        ctx.closePath(); ctx.fillStyle = color; ctx.fill();
      };
      contour(1.15, 0, 0, 'rgba(151,138,101,.27)');
      contour(.89, 2, 4, '#56573f');
      contour(.66, 4, 6, kind === 'mud' ? '#636f5c' : '#494f3d');
      for (let j = 0; j < 9; j++) {
        const angle = hash(seed + i * 61 + j) * TAU, reach = radius * (.82 + hash(seed + i + j * 4) * .36);
        const qx = px + Math.cos(angle) * reach, qy = py + Math.sin(angle) * reach * .74;
        line(ctx, qx, qy, qx + 3 + hash(seed + j) * 5, qy + 2, '#9d9270', 2);
      }
    }
  } else if (kind === 'rubble') {
    ctx.fillStyle = '#7f7c6b'; ctx.fillRect(x, y, w, h);
    const count = Math.min(150, Math.max(16, Math.floor(w * h / 700)));
    for (let i = 0; i < count; i++) {
      const px = x + hash(seed + i * 7) * w, py = y + hash(seed + i * 7 + 1) * h;
      const size = 3 + hash(seed + i * 5) * 14;
      ctx.save(); ctx.translate(px, py); ctx.rotate(hash(seed + i * 4) * Math.PI);
      ctx.fillStyle = '#52574c'; ctx.fillRect(-size / 2 + 3, -size / 3 + 4, size, size * .7);
      ctx.fillStyle = i % 3 ? '#a39b84' : '#8c785f'; ctx.fillRect(-size / 2, -size / 3, size, size * .7);
      ctx.restore();
    }
  } else if (kind === 'wall') {
    ctx.fillStyle = '#5d6251'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#aaa38b'; ctx.fillRect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));
    const horizontal = w >= h;
    for (let p = 18; p < (horizontal ? w : h); p += 28) {
      if (horizontal) line(ctx, x + p, y + 2, x + p, y + h - 2, '#74745e', 2);
      else line(ctx, x + 2, y + p, x + w - 2, y + p, '#74745e', 2);
    }
  } else {
    ctx.fillStyle = '#7e8070'; ctx.fillRect(x, y, w, h);
    for (let xx = x; xx < x + w; xx += 90) line(ctx, xx, y, xx, y + h, 'rgba(52,57,47,.18)', 1);
    for (let yy = y; yy < y + h; yy += 90) line(ctx, x, yy, x + w, yy, 'rgba(52,57,47,.18)', 1);
  }
  ctx.restore();
}

/** Rural roads have visible paired track wear without urban center markings. */
export function drawBattlefieldRoad(ctx, road, palette, environment) {
  const { x, y } = road, w = road.w ?? road.width ?? 100, h = road.h ?? road.height ?? 100;
  ctx.fillStyle = palette.verge; ctx.fillRect(x - 9, y - 9, w + 18, h + 18);
  ctx.fillStyle = palette.road; ctx.fillRect(x, y, w, h);
  const horizontal = w > h;
  const cross = horizontal ? h : w, run = horizontal ? w : h;
  for (const offset of [.22, .34, .66, .78]) {
    if (horizontal) line(ctx, x, y + cross * offset, x + run, y + cross * offset, 'rgba(44,45,32,.17)', 5);
    else line(ctx, x + cross * offset, y, x + cross * offset, y + run, 'rgba(44,45,32,.17)', 5);
  }
  const count = Math.min(70, Math.ceil(run / 50));
  for (let i = 0; i < count; i++) {
    const seed = x * .31 + y * .19 + i * 41, px = x + hash(seed) * w, py = y + hash(seed + 1) * h;
    oval(ctx, px, py, 3 + hash(seed + 3) * 14, 2 + hash(seed + 4) * 6, .2, 'rgba(49,47,33,.1)');
  }
  if (environment === 'industrial') {
    ctx.save(); ctx.setLineDash([28, 42]);
    if (horizontal) line(ctx, x, y + h / 2, x + w, y + h / 2, 'rgba(209,206,171,.27)', 3);
    else line(ctx, x + w / 2, y, x + w / 2, y + h, 'rgba(209,206,171,.27)', 3);
    ctx.restore();
  }
}
