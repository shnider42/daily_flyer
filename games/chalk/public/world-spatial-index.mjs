import { getSolidWalls } from './building-geometry.mjs';

// Static geometry is indexed once per destruction revision. Queries only
// remove distant candidates: callers still perform their exact collision or
// sight test, so this cache cannot turn a wall into an opening.
const BIN = 192, STRIDE = 65536;
const indexes = new WeakMap();
const binKey = (x, y) => x + y * STRIDE;
function wallIndex(world) {
  const walls = getSolidWalls(world), revision = world.geometryRevision || 0;
  let index = indexes.get(world);
  if (index?.walls === walls && index.count === walls.length && index.revision === revision) return index;
  index = { walls, count: walls.length, revision, bins: new Map(), marks: new Uint32Array(walls.length), serial: 0 };
  for (let id = 0; id < walls.length; id++) {
    const wall = walls[id], right = wall.x + (wall.w ?? wall.width), bottom = wall.y + (wall.h ?? wall.height);
    if (![wall.x, wall.y, right, bottom].every(Number.isFinite)) continue;
    for (let x = Math.floor(wall.x / BIN); x <= Math.floor(right / BIN); x++) for (let y = Math.floor(wall.y / BIN); y <= Math.floor(bottom / BIN); y++) {
      const key = binKey(x, y); let bucket = index.bins.get(key);
      if (!bucket) { bucket = []; index.bins.set(key, bucket); }
      bucket.push(id);
    }
  }
  indexes.set(world, index); return index;
}
function query(index, minX, minY, maxX, maxY) {
  if (++index.serial >= 0xfffffffe) { index.marks.fill(0); index.serial = 1; }
  const serial = index.serial, result = [];
  const visit = (x, y) => {
    const bucket = index.bins.get(binKey(x, y));
    if (!bucket) return;
    for (const id of bucket) {
      if (index.marks[id] === serial) continue;
      index.marks[id] = serial;
      const wall = index.walls[id];
      if (wall.x > maxX || wall.y > maxY || wall.x + (wall.w ?? wall.width) < minX || wall.y + (wall.h ?? wall.height) < minY) continue;
      result.push(wall);
    }
  };
  return { result, visit };
}

export function wallCandidatesForSegment(world, from, to, padding = 0) {
  const index = wallIndex(world), pad = Math.max(0, padding);
  const { result, visit } = query(index, Math.min(from.x, to.x) - pad, Math.min(from.y, to.y) - pad, Math.max(from.x, to.x) + pad, Math.max(from.y, to.y) + pad);
  let x = Math.floor(from.x / BIN), y = Math.floor(from.y / BIN);
  const endX = Math.floor(to.x / BIN), endY = Math.floor(to.y / BIN), dx = to.x - from.x, dy = to.y - from.y;
  const sx = Math.sign(dx), sy = Math.sign(dy), neighbors = Math.ceil(pad / BIN);
  const deltaX = sx ? BIN / Math.abs(dx) : Infinity, deltaY = sy ? BIN / Math.abs(dy) : Infinity;
  let nextX = sx ? ((sx > 0 ? x + 1 : x) * BIN - from.x) / dx : Infinity;
  let nextY = sy ? ((sy > 0 ? y + 1 : y) * BIN - from.y) / dy : Infinity;
  const visitExpanded = (bx, by) => { for (let ix = bx - neighbors; ix <= bx + neighbors; ix++) for (let iy = by - neighbors; iy <= by + neighbors; iy++) visit(ix, iy); };
  // A supercover traversal also visits both cells touched at a grid corner.
  // This matters for very narrow walls and a projectile on the exact boundary.
  const limit = Math.abs(endX - x) + Math.abs(endY - y) + 2;
  for (let step = 0; step < limit; step++) {
    visitExpanded(x, y);
    if (x === endX && y === endY) break;
    if (Math.abs(nextX - nextY) < 1e-10) {
      visitExpanded(x + sx, y); visitExpanded(x, y + sy);
      x += sx; y += sy; nextX += deltaX; nextY += deltaY;
    } else if (nextX < nextY) { x += sx; nextX += deltaX; }
    else { y += sy; nextY += deltaY; }
  }
  return result;
}

export function wallCandidatesInRadius(world, point, radius) {
  const index = wallIndex(world), r = Math.max(0, radius);
  const { result, visit } = query(index, point.x - r, point.y - r, point.x + r, point.y + r);
  for (let x = Math.floor((point.x - r) / BIN); x <= Math.floor((point.x + r) / BIN); x++) for (let y = Math.floor((point.y - r) / BIN); y <= Math.floor((point.y + r) / BIN); y++) visit(x, y);
  return result;
}
