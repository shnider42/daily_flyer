// Northline — authored, deterministic street and circuit scenery.
// World coordinates are pixels; vehicle noses point along +X at heading 0.
const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const pt = (x, y) => ({ x, y });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a, b, t) => a + (b - a) * t;
const fract = n => n - Math.floor(n);
const hash = (x, y = 0) => fract(Math.sin(x * 127.1 + y * 311.7 + 17.13) * 43758.5453);

export const WORLD_PALETTE = Object.freeze({
  asphalt: '#39464a', asphaltDark: '#28363a', pavement: '#a29f8a',
  grass: '#526b54', grassLight: '#647b59', water: '#173e4c',
  ivory: '#e3ddbe', yellow: '#e6b753', red: '#bb5947', shadow: '#172d31',
});

function line(ctx, points, width, color, closed = false) {
  if (!points?.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  if (closed) ctx.closePath();
  ctx.lineWidth = width; ctx.strokeStyle = color;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

function samplesBetween(a, b, step = 90) {
  const count = Math.max(1, Math.ceil(distance(a, b) / step));
  return Array.from({ length: count }, (_, i) => pt(mix(a.x, b.x, i / count), mix(a.y, b.y, i / count)));
}

// Quadratic corner rounding retains a broad, readable road inside the grid.
function roundedPath(vertices, radius = 92, closed = true, step = 80) {
  if (vertices.length < 3) return vertices.map(p => ({ ...p }));
  const corners = vertices.map((p, i) => {
    if (!closed && (i === 0 || i === vertices.length - 1)) return { p, a: p, b: p };
    const prev = vertices[(i - 1 + vertices.length) % vertices.length];
    const next = vertices[(i + 1) % vertices.length];
    const before = distance(p, prev), after = distance(p, next);
    const r = Math.min(radius, before * .34, after * .34);
    return { p, a: pt(p.x + (prev.x - p.x) * r / before, p.y + (prev.y - p.y) * r / before),
      b: pt(p.x + (next.x - p.x) * r / after, p.y + (next.y - p.y) * r / after) };
  });
  const output = [];
  for (let i = 0; i < corners.length; i++) {
    const { a, b, p } = corners[i];
    const bendLength = distance(a, p) + distance(p, b);
    const count = Math.max(1, Math.ceil(bendLength / (step * .65)));
    for (let k = 0; k < count; k++) {
      const t = k / count, s = 1 - t;
      output.push(pt(s * s * a.x + 2 * s * t * p.x + t * t * b.x,
        s * s * a.y + 2 * s * t * p.y + t * t * b.y));
    }
    if (i + 1 < corners.length || closed) {
      const next = corners[(i + 1) % corners.length];
      output.push(...samplesBetween(b, next.a, step));
    } else output.push({ ...b });
  }
  return output.filter((p, i) => !i || distance(p, output[i - 1]) > 1);
}

function pathLength(points, closed = true) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i]);
  if (closed && points.length > 1) length += distance(points.at(-1), points[0]);
  return length;
}

function distanceToSegment(x, y, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const t = clamp(((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return Math.hypot(x - a.x - vx * t, y - a.y - vy * t);
}

function onRoad(roads, x, y, extra = 0) {
  for (const road of roads) {
    const limit = road.width / 2 + extra;
    const count = road.points.length - (road.closed ? 0 : 1);
    for (let i = 0; i < count; i++) {
      if (distanceToSegment(x, y, road.points[i], road.points[(i + 1) % road.points.length]) <= limit) return true;
    }
  }
  return false;
}

export function surfaceAt(world, x, y) {
  return onRoad(world.roads, x, y, 3) ? 1 : .6;
}

function visible(rect, view, margin = 70) {
  if (!view) return true;
  return rect.x + (rect.w || rect.width || 0) >= view.x - margin && rect.y + (rect.h || rect.height || 0) >= view.y - margin &&
    rect.x <= view.x + view.width + margin && rect.y <= view.y + view.height + margin;
}

function spawnFor(path) {
  return { x: path[0].x, y: path[0].y, heading: Math.atan2(path[1].y - path[0].y, path[1].x - path[0].x) };
}

function addBuilding(world, x, y, w, h, style, label = '') {
  world.decorations.buildings.push({ x, y, w, h, style, label, seed: hash(x, y) });
  world.obstacles.push({ x, y, w, h });
}

function addTree(world, x, y, size = 25, variant = 0) {
  world.decorations.trees.push({ x, y, size, variant, seed: hash(x, y) });
}

function emptyDecorations() {
  return { buildings: [], trees: [], parks: [], parking: [], containers: [], labels: [], lamps: [], piers: [], bleachers: [], ponds: [], signs: [] };
}

export function createCity() {
  const world = { id: 'city', name: 'Northline City', width: 3200, height: 2600, trackWidth: 164,
    roads: [], obstacles: [], racePath: [], trafficRoutes: [], jobRoutes: [], decorations: emptyDecorations(),
    seaX: 2835, type: 'city' };
  const xs = [360, 920, 1480, 2040, 2600], ys = [360, 900, 1440, 1980, 2380];
  world.grid = { xs, ys };
  for (const x of xs) world.roads.push({ points: [pt(x, 100), pt(x, 2490)], width: x === 1480 ? 182 : 164 });
  for (const y of ys) world.roads.push({ points: [pt(110, y), pt(2790, y)], width: y === 1440 ? 182 : 164 });

  const styles = ['brick', 'slate', 'sand', 'blue'];
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      const x = xs[col] + 116, y = ys[row] + 116;
      const w = xs[col + 1] - xs[col] - 232, h = ys[row + 1] - ys[row] - 232;
      const seed = hash(col + 2, row + 3);
      if ((col === 0 && row === 0) || (col === 2 && row === 1)) {
        world.decorations.parks.push({ x: x - 8, y: y - 8, w: w + 16, h: h + 16, variant: col });
        for (let n = 0; n < 15; n++) {
          const tx = x + 25 + hash(n + col * 20, row * 7) * (w - 50);
          const ty = y + 25 + hash(n + 29, row * 11) * (h - 50);
          if (Math.abs(tx - x - w / 2) > 24 && Math.abs(ty - y - h / 2) > 20) addTree(world, tx, ty, 22 + hash(n, 7) * 12, n % 4);
        }
        world.decorations.labels.push({ x: x + w / 2, y: y + h / 2 - 16, text: col ? 'FOUNDRY GREEN' : 'NORTH COMMON', size: 15, color: '#d0d3ac' });
        continue;
      }
      if (col === 1 && row === 3) {
        addBuilding(world, x + 16, y + 54, w - 32, 96, 'garage', 'NORTHLINE');
        world.decorations.parking.push({ x, y: y - 10, w, h: 58, angle: 0, garage: true });
        world.decorations.signs.push({ x: x + w / 2, y: y - 48, text: 'MOTOR CLUB', color: '#e9bf58' });
        continue;
      }
      if (col === 3 && row < 3) {
        addBuilding(world, x, y, w, Math.min(155, h * .51), 'warehouse', ['NORTHLINE FREIGHT', 'PIER 04', 'HARBOR WORKS'][row]);
        world.decorations.parking.push({ x, y: y + Math.min(155, h * .51) + 18, w, h: Math.max(50, h * .4), angle: 0 });
        for (let k = 0; k < 3; k++) world.decorations.containers.push({ x: x + k * 100 + 8, y: y + h - 48, w: 84, h: 29, color: ['#ab5c41', '#456b69', '#b39349'][k] });
      } else if (h < 200) {
        addBuilding(world, x, y, w * .56, h, styles[(row + col) % 4], col === 0 ? 'AUTO PARTS' : '');
        world.decorations.parking.push({ x: x + w * .56 + 20, y, w: w * .44 - 20, h, angle: 1 });
      } else if (seed > .48) {
        addBuilding(world, x, y, w * .43, h, styles[(row + col) % 4]);
        addBuilding(world, x + w * .43 + 32, y, w * .57 - 32, h * .55, styles[(row + col + 1) % 4]);
        world.decorations.parking.push({ x: x + w * .43 + 32, y: y + h * .55 + 18, w: w * .57 - 32, h: h * .45 - 18, angle: 0 });
      } else {
        addBuilding(world, x, y, w, h * .42, styles[(row + col) % 4]);
        addBuilding(world, x, y + h * .42 + 35, w * .58, h * .58 - 35, styles[(row + col + 2) % 4]);
        world.decorations.parking.push({ x: x + w * .58 + 20, y: y + h * .42 + 35, w: w * .42 - 20, h: h * .58 - 35, angle: 1 });
      }
      for (let k = 0; k < 3; k++) addTree(world, x + 18 + k * (w - 36) / 2, y - 18, 17 + hash(k + col, row + 1) * 7, (col + row) % 4);
    }
  }

  // Outer neighborhood facades frame the streets instead of ending at blank grass.
  for (let k = 0; k < 8; k++) {
    addBuilding(world, 60, 155 + k * 279, 165, 167, k % 2 ? 'sand' : 'brick');
    addTree(world, 268, 196 + k * 279, 21, k % 4);
  }
  for (let k = 0; k < 7; k++) addBuilding(world, 490 + k * 315, 70, 230, 160, k % 2 ? 'slate' : 'brick');
  for (let k = 0; k < 7; k++) {
    const py = 300 + k * 310;
    world.decorations.piers.push({ x: 2806, y: py, w: 315 - (k % 2) * 80, h: 110 });
    if (k % 2 === 0) world.decorations.containers.push({ x: 2875, y: py + 22, w: 120, h: 36, color: '#927549' });
  }
  for (const x of xs) for (let y = 570; y < 2300; y += 350) {
    if (ys.every(gy => Math.abs(y - gy) > 110)) world.decorations.lamps.push({ x: x + 104, y });
  }
  world.decorations.labels.push(
    { x: 3000, y: 1350, text: 'NORTHLINE HARBOR', size: 27, color: '#709799', rotation: -Math.PI / 2 },
    { x: 1780, y: 2540, text: 'THE WATERFRONT', size: 25, color: '#9ca98a' },
    { x: 690, y: 1290, text: 'OLD NORTH', size: 15, color: '#cfbc9b' },
  );

  const raceCorners = [pt(920, 1980), pt(2600, 1980), pt(2600, 360), pt(1480, 360), pt(1480, 900), pt(360, 900), pt(360, 1440), pt(920, 1440)];
  world.racePath = roundedPath(raceCorners, 78, true, 90);
  world.spawn = spawnFor(world.racePath);
  const job = (id, name, points) => ({ id, name, points: roundedPath([pt(world.spawn.x, world.spawn.y), ...points], 70, false, 95) });
  world.jobRoutes = [
    job('dock-run', 'Dockside delivery', [pt(920, 1980), pt(2040, 1980), pt(2040, 1440), pt(2600, 1440), pt(2600, 900)]),
    job('uptown', 'The uptown run', [pt(920, 1980), pt(360, 1980), pt(360, 900), pt(1480, 900), pt(1480, 360), pt(2040, 360)]),
    job('cross-town', 'Cross-town express', [pt(920, 1980), pt(1480, 1980), pt(1480, 1440), pt(2600, 1440), pt(2600, 360), pt(920, 360), pt(920, 900)]),
  ];
  world.trafficRoutes = [
    roundedPath([pt(360, 360), pt(1480, 360), pt(1480, 1440), pt(360, 1440)], 65, true, 90),
    roundedPath([pt(920, 900), pt(2600, 900), pt(2600, 2380), pt(920, 2380)], 65, true, 90),
    roundedPath([pt(360, 1980), pt(2040, 1980), pt(2040, 360), pt(360, 360)], 65, true, 90),
    roundedPath([pt(1480, 1440), pt(2600, 1440), pt(2600, 360), pt(1480, 360)], 65, true, 90),
  ];
  world.routeLength = pathLength(world.racePath);
  return world;
}

const CIRCUITS = {
  harbor: { name: 'Harbor Ring', width: 3200, height: 2600, roadWidth: 178, radius: 190,
    corners: [[600, 1980], [600, 650], [1100, 650], [1100, 360], [2110, 360], [2580, 800], [2580, 1280], [2180, 1280], [2180, 1900], [1530, 2180], [950, 2180]],
    background: '#687663', seaX: 2860, subtitle: 'DOCKLANDS · DOCKSIDE TURNS', curb: '#c8634c' },
  ridge: { name: 'Pine Ridge', width: 3400, height: 2800, roadWidth: 174, radius: 205,
    corners: [[590, 2200], [450, 1450], [770, 1150], [520, 560], [1180, 390], [1640, 770], [2200, 450], [2860, 740], [2850, 1260], [2360, 1500], [2790, 2080], [2310, 2420], [1680, 2040], [1230, 2450]],
    background: '#4c674e', seaX: null, subtitle: 'WOODLAND CIRCUIT · FOREST SWEEPERS', curb: '#cfc8aa' },
  airfield: { name: 'Westfield Airfield', width: 3600, height: 2800, roadWidth: 192, radius: 235,
    corners: [[610, 2170], [450, 1670], [660, 530], [1310, 350], [1760, 790], [2670, 350], [3090, 710], [3090, 1900], [2620, 2300], [2010, 2300], [1810, 1890], [1300, 1890], [1090, 2320]],
    background: '#777e63', seaX: null, subtitle: 'CLUB RUNWAY · LONG STRAIGHTS', curb: '#c8634c' },
};

export function createCircuit(id = 'harbor') {
  const definition = CIRCUITS[id] || CIRCUITS.harbor;
  const circuitId = CIRCUITS[id] ? id : 'harbor';
  const path = roundedPath(definition.corners.map(([x, y]) => pt(x, y)), definition.radius, true, 74);
  const world = { id: circuitId, type: 'circuit', name: definition.name, width: definition.width, height: definition.height,
    trackWidth: definition.roadWidth, roads: [{ points: path, width: definition.roadWidth, closed: true }],
    obstacles: [], racePath: path, trafficRoutes: [], jobRoutes: [], decorations: emptyDecorations(),
    spawn: spawnFor(path), background: definition.background, seaX: definition.seaX, subtitle: definition.subtitle,
    curb: definition.curb, routeLength: pathLength(path) };

  // Trackside dressing is kept outside the track and runoff. No invisible rail collisions.
  const clear = (x, y, margin = 58) => !onRoad(world.roads, x, y, margin);
  const treeCount = circuitId === 'ridge' ? 440 : circuitId === 'airfield' ? 100 : 110;
  for (let i = 0; i < treeCount; i++) {
    const x = 100 + hash(i + 19, 11) * (world.width - 200);
    const y = 100 + hash(i + 31, 27) * (world.height - 200);
    if (clear(x, y, 75) && (!world.seaX || x < world.seaX - 50) && !(circuitId === 'airfield' && x > 900 && x < 2600 && y > 1000 && y < 1660)) {
      addTree(world, x, y, 20 + hash(i + 88, 42) * 18, circuitId === 'ridge' ? i % 5 : i % 4);
    }
  }
  if (circuitId === 'harbor') {
    world.decorations.parking.push({ x: 850, y: 950, w: 380, h: 290, angle: 1 });
    addBuilding(world, 1450, 930, 400, 150, 'warehouse', 'NORTHLINE RACEWORKS');
    addBuilding(world, 1450, 1100, 400, 120, 'garage', 'PIT GARAGES');
    world.decorations.bleachers.push({ x: 720, y: 1450, w: 58, h: 250, rotation: 0 });
    world.decorations.bleachers.push({ x: 1230, y: 2340, w: 400, h: 60, rotation: 0 });
    for (let i = 0; i < 18; i++) {
      const x = 2870 + (i % 2) * 140, y = 350 + Math.floor(i / 2) * 205;
      world.decorations.piers.push({ x: 2840, y: y - 20, w: 340, h: 170 });
      world.decorations.containers.push({ x, y, w: 110, h: 42, color: ['#ac634c', '#4e7476', '#b29757'][i % 3] });
    }
    world.decorations.labels.push({ x: 1700, y: 1540, text: 'HARBOR RING', size: 43, color: '#d2d0a8' });
  } else if (circuitId === 'ridge') {
    world.decorations.ponds.push({ x: 1440, y: 1120, w: 520, h: 440 });
    addBuilding(world, 900, 1630, 250, 120, 'sand', 'PINE RIDGE CLUB');
    world.decorations.parking.push({ x: 890, y: 1780, w: 330, h: 100, angle: 0 });
    world.decorations.bleachers.push({ x: 3150, y: 900, w: 65, h: 300, rotation: 0 });
    world.decorations.labels.push({ x: 1700, y: 1480, text: 'PINE RIDGE', size: 35, color: '#aab795' });
  } else {
    world.runway = { x: 880, y: 1120, w: 1770, h: 340 };
    world.decorations.parking.push({ x: 2150, y: 1620, w: 420, h: 150, angle: 0 });
    addBuilding(world, 1370, 1540, 400, 170, 'warehouse', 'HANGAR 03');
    addBuilding(world, 970, 1500, 160, 250, 'slate', 'WESTFIELD');
    world.decorations.bleachers.push({ x: 3290, y: 1100, w: 70, h: 400, rotation: 0 });
    world.decorations.labels.push({ x: 1820, y: 1300, text: 'NORTHLINE MOTOR CLUB', size: 37, color: '#9a9d8b' });
  }
  // Keep physical decoration away from the ribbon; a track editor can move it safely.
  world.obstacles = world.obstacles.filter(b => clear(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) / 2 + 15));
  return world;
}

function drawWater(ctx, world, view, time) {
  if (world.seaX == null) return;
  const x = world.seaX;
  ctx.fillStyle = '#143c4a'; ctx.fillRect(x, 0, world.width - x, world.height);
  ctx.fillStyle = '#1c4752'; ctx.fillRect(x, 0, 33, world.height);
  ctx.fillStyle = '#839388'; ctx.fillRect(x - 20, 0, 20, world.height);
  ctx.fillStyle = '#233e41'; ctx.fillRect(x - 5, 0, 5, world.height);
  const start = Math.max(0, Math.floor((view?.y || 0) / 84) * 84 - 84);
  const end = Math.min(world.height, (view?.y || 0) + (view?.height || world.height) + 84);
  ctx.lineWidth = 1.5;
  for (let y = start; y < end; y += 84) {
    for (let k = 0; k < 5; k++) {
      const rx = x + 42 + k * 85 + Math.sin(time * .13 + y) * 9;
      ctx.strokeStyle = k % 2 ? '#235361' : '#25535d';
      ctx.beginPath(); ctx.moveTo(rx, y + hash(k, y) * 38); ctx.lineTo(rx + 23 + hash(y, k) * 31, y + hash(k, y) * 38); ctx.stroke();
    }
  }
}

function drawPark(ctx, park) {
  ctx.fillStyle = '#677b58'; ctx.fillRect(park.x, park.y, park.w, park.h);
  ctx.strokeStyle = '#9f9d79'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(park.x + park.w / 2, park.y + 5); ctx.lineTo(park.x + park.w / 2, park.y + park.h - 5);
  ctx.moveTo(park.x + 5, park.y + park.h / 2); ctx.lineTo(park.x + park.w - 5, park.y + park.h / 2); ctx.stroke();
  ctx.fillStyle = '#a29d7e'; ctx.beginPath(); ctx.arc(park.x + park.w / 2, park.y + park.h / 2, 26, 0, TAU); ctx.fill();
  ctx.fillStyle = '#376675'; ctx.beginPath(); ctx.arc(park.x + park.w / 2, park.y + park.h / 2, 18, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a5b9a4'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#314a42';
  for (const direction of [-1, 1]) { ctx.fillRect(park.x + park.w / 2 - 40, park.y + park.h / 2 + direction * 53, 25, 6); ctx.fillRect(park.x + park.w / 2 + 17, park.y + park.h / 2 + direction * 53, 25, 6); }
}

function drawParking(ctx, lot) {
  const { x, y, w, h } = lot;
  ctx.fillStyle = '#5b625c'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#a6aa8f'; ctx.lineWidth = 1.5;
  const vertical = lot.angle === 1;
  const count = Math.floor((vertical ? h : w) / 28);
  for (let k = 0; k <= count; k++) {
    ctx.beginPath();
    if (vertical) { ctx.moveTo(x + 5, y + 6 + k * 28); ctx.lineTo(x + Math.min(w - 5, 49), y + 6 + k * 28); }
    else { ctx.moveTo(x + 6 + k * 28, y + 5); ctx.lineTo(x + 6 + k * 28, y + Math.min(h - 5, 49)); }
    ctx.stroke();
    if (!lot.garage && k < count && hash(x + k, y) > .43) {
      ctx.save();
      ctx.translate(vertical ? x + 27 : x + 20 + k * 28, vertical ? y + 20 + k * 28 : y + 27);
      if (!vertical) ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#293b39'; ctx.fillRect(-17 + 3, -9 + 3, 34, 18);
      ctx.fillStyle = ['#c3b992', '#7c3d38', '#6b8b8c', '#464c51'][k % 4]; ctx.fillRect(-17, -9, 34, 18);
      ctx.fillStyle = '#283e43'; ctx.fillRect(-5, -7, 15, 14); ctx.restore();
    }
  }
  if (lot.garage) {
    ctx.fillStyle = '#e2be59'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MEMBERS ONLY', x + w / 2, y + h - 9);
  }
}

function drawCityRoads(ctx, world, view) {
  for (const road of world.roads) line(ctx, road.points, road.width + 31, '#9c9e88');
  for (const road of world.roads) line(ctx, road.points, road.width + 5, '#252f31');
  for (const road of world.roads) line(ctx, road.points, road.width, '#3b484b');
  const { xs, ys } = world.grid;
  const intervals = (values, min, max) => {
    const result = []; let cursor = min;
    for (const v of values) { if (v - 96 > cursor) result.push([cursor, v - 96]); cursor = v + 96; }
    if (cursor < max) result.push([cursor, max]); return result;
  };
  ctx.lineCap = 'butt'; ctx.lineWidth = 2;
  ctx.strokeStyle = '#c7b47a';
  for (const y of ys) {
    if (view && (y < view.y - 100 || y > view.y + view.height + 100)) continue;
    for (const [a, b] of intervals(xs, 110, 2790)) {
      for (const off of [-3, 3]) { ctx.beginPath(); ctx.moveTo(a, y + off); ctx.lineTo(b, y + off); ctx.stroke(); }
    }
  }
  for (const x of xs) {
    if (view && (x < view.x - 100 || x > view.x + view.width + 100)) continue;
    for (const [a, b] of intervals(ys, 100, 2490)) {
      for (const off of [-3, 3]) { ctx.beginPath(); ctx.moveTo(x + off, a); ctx.lineTo(x + off, b); ctx.stroke(); }
    }
  }
  for (const x of xs) for (const y of ys) {
    if (!visible({ x: x - 110, y: y - 110, w: 220, h: 220 }, view)) continue;
    ctx.fillStyle = '#bfc5b0';
    for (let k = -4; k <= 4; k++) {
      ctx.fillRect(x + k * 15 - 4, y - 85, 8, 16); ctx.fillRect(x + k * 15 - 4, y + 69, 8, 16);
      ctx.fillRect(x - 85, y + k * 15 - 4, 16, 8); ctx.fillRect(x + 69, y + k * 15 - 4, 16, 8);
    }
    ctx.fillStyle = '#b9bfac';
    ctx.fillRect(x - 68, y - 100, 64, 3); ctx.fillRect(x + 4, y + 97, 64, 3);
    ctx.fillRect(x - 100, y + 4, 3, 64); ctx.fillRect(x + 97, y - 68, 3, 64);
    // Small curb islands and drain grates keep intersections grounded at car scale.
    ctx.fillStyle = '#27383b';
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) { ctx.fillRect(x + dx * 89 - 5, y + dy * 111 - 3, 10, 6); }
  }
  const streetNames = ['ASH STREET', 'FOUNDRY AVE', 'NORTHLINE BLVD', 'DOCK STREET', 'COAST ROAD'];
  ctx.fillStyle = '#84918b'; ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
  for (let i = 0; i < ys.length; i++) {
    const x = 1770, y = ys[i] - 49;
    if (visible({ x: x - 90, y, w: 180, h: 20 }, view)) ctx.fillText(streetNames[i], x, y);
  }
}

function drawCircuitRoad(ctx, world, view) {
  const path = world.racePath, width = world.trackWidth;
  line(ctx, path, width + 86, '#86816a', true);
  line(ctx, path, width + 48, '#596c59', true);
  line(ctx, path, width + 14, '#d3cfaf', true);
  line(ctx, path, width + 8, '#273438', true);
  line(ctx, path, width, '#3b474b', true);
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length], prev = path[(i - 1 + path.length) % path.length];
    if (!visible({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, view, 150)) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const prevAngle = Math.atan2(a.y - prev.y, a.x - prev.x);
    const turn = Math.atan2(Math.sin(angle - prevAngle), Math.cos(angle - prevAngle));
    const nx = -Math.sin(angle), ny = Math.cos(angle), len = distance(a, b);
    if (Math.abs(turn) > .035) {
      const side = turn > 0 ? 1 : -1;
      const n = Math.max(1, Math.ceil(len / 18));
      for (let j = 0; j < n; j++) {
        const p = pt(mix(a.x, b.x, j / n) + nx * (width / 2 - 3) * side,
          mix(a.y, b.y, j / n) + ny * (width / 2 - 3) * side);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(angle);
        ctx.fillStyle = (i + j) % 2 ? world.curb : '#e2d9ba'; ctx.fillRect(0, -6, len / n + 1, 12); ctx.restore();
      }
    }
  }
  // Faint braking rubber is part of the surface, distinct from the optional guide.
  ctx.globalAlpha = .13;
  line(ctx, path, 17, '#142729', true); ctx.globalAlpha = 1;
  const s = world.spawn, angle = s.heading, across = width / 2 - 8;
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(angle);
  for (let row = 0; row < 2; row++) for (let col = 0; col < Math.ceil(across * 2 / 13); col++) {
    ctx.fillStyle = (row + col) % 2 ? '#e4deca' : '#192d31'; ctx.fillRect(row * 13 - 13, -across + col * 13, 13, Math.min(13, across * 2 - col * 13));
  }
  ctx.fillStyle = '#d0cbb5'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
  ctx.rotate(-Math.PI / 2); ctx.fillText('START / FINISH', -across + 4, -29); ctx.restore();
  for (let i = 1; i < 7; i++) {
    const d = i * 52, lane = (i % 2 ? -1 : 1) * 38;
    ctx.save(); ctx.translate(s.x - Math.cos(angle) * d - Math.sin(angle) * lane, s.y - Math.sin(angle) * d + Math.cos(angle) * lane); ctx.rotate(angle);
    ctx.strokeStyle = '#b2b7a5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -16); ctx.lineTo(-17, -16); ctx.lineTo(-17, 16); ctx.lineTo(15, 16); ctx.stroke(); ctx.restore();
  }
}

function drawBuilding(ctx, b) {
  const palettes = {
    brick: ['#9b6756', '#b17b64', '#805346', '#c39976'],
    slate: ['#667579', '#7f8d8e', '#485b61', '#9ba9a0'],
    sand: ['#a59975', '#c0b18b', '#867a5f', '#d1c09b'],
    blue: ['#557b7e', '#739597', '#3e6066', '#94b0aa'],
    warehouse: ['#727a6c', '#a0a08a', '#59665b', '#bbb69b'],
    garage: ['#46736d', '#5d8a7a', '#2d544f', '#c4c299'],
  };
  const [base, roof, wall, trim] = palettes[b.style] || palettes.brick;
  const { x, y, w, h } = b;
  ctx.fillStyle = 'rgba(13,31,34,.32)'; ctx.fillRect(x + 13, y + 17, w + 2, h + 3);
  ctx.fillStyle = wall; ctx.fillRect(x, y + 7, w + 6, h + 6);
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = roof; ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
  ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
  if (b.style === 'warehouse' || b.style === 'garage') {
    ctx.strokeStyle = base; ctx.lineWidth = 2;
    for (let i = 16; i < w - 8; i += 14) { ctx.beginPath(); ctx.moveTo(x + i, y + 10); ctx.lineTo(x + i, y + h - 10); ctx.stroke(); }
    const n = Math.floor(w / 62);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = '#334b48'; ctx.fillRect(x + 17 + i * 62, y + h - 4, 39, 11);
      ctx.fillStyle = b.style === 'garage' ? '#d4b458' : '#8d9681'; ctx.fillRect(x + 17 + i * 62, y + h - 5, 39, 3);
    }
  } else {
    // Roof seams, stairwell and ventilation, then small windows on the exposed facade.
    ctx.strokeStyle = base; ctx.lineWidth = 1;
    for (let cy = 40; cy < h - 15; cy += 44) { ctx.beginPath(); ctx.moveTo(x + 10, y + cy); ctx.lineTo(x + w - 10, y + cy); ctx.stroke(); }
    ctx.fillStyle = base; ctx.fillRect(x + w - 54, y + 20, 32, 38);
    ctx.fillStyle = wall; ctx.fillRect(x + w - 49, y + 25, 22, 28);
    for (let i = 20; i < w - 12; i += 24) { ctx.fillStyle = '#253d43'; ctx.fillRect(x + i, y + h + 3, 10, 4); }
    for (let i = 28; i < h - 12; i += 24) { ctx.fillStyle = '#344d51'; ctx.fillRect(x + w + 1, y + i, 4, 10); }
  }
  const units = Math.max(1, Math.floor(w * h / 28000));
  for (let n = 0; n < units; n++) {
    const hx = x + 26 + hash(n + 7, b.seed) * Math.max(1, w - 90);
    const hy = y + 22 + hash(n + 11, b.seed) * Math.max(1, h - 72);
    ctx.fillStyle = 'rgba(29,44,41,.24)'; ctx.fillRect(hx + 4, hy + 5, 29, 22);
    ctx.fillStyle = '#a7aea0'; ctx.fillRect(hx, hy, 28, 21);
    ctx.fillStyle = '#576c68'; ctx.fillRect(hx + 4, hy + 4, 20, 13);
    ctx.strokeStyle = '#89998a'; ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(hx + 7 + k * 4, hy + 5); ctx.lineTo(hx + 7 + k * 4, hy + 16); ctx.stroke(); }
  }
  if (b.label) {
    ctx.fillStyle = b.style === 'garage' ? '#eee1ae' : '#d4d0b3';
    ctx.font = `800 ${b.label.length > 12 ? 14 : 20}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(b.label, x + w / 2, y + h / 2 + 5, w - 26);
  }
}

function drawTree(ctx, tree, quality) {
  const { x, y, size, variant, seed } = tree;
  ctx.fillStyle = 'rgba(16,36,35,.25)'; ctx.beginPath(); ctx.ellipse(x + size * .5, y + size * .5, size * .96, size * .7, .2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a4c37'; ctx.fillRect(x - 2, y + 3, 4, size * .6);
  const colors = [ ['#365545', '#496e51', '#65815a'], ['#4b6445', '#728055', '#949460'], ['#775c3a', '#a07742', '#b99a58'], ['#2e5147', '#416958', '#5c8167'], ['#385645', '#486c4e', '#63805a'] ][variant % 5];
  ctx.fillStyle = colors[0]; ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
  ctx.fillStyle = colors[1]; ctx.beginPath(); ctx.arc(x - size * .17, y - size * .19, size * .85, 0, TAU); ctx.fill();
  ctx.fillStyle = colors[2];
  if (quality !== 'low') {
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + seed * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * size * .43 - size * .2, y + Math.sin(a) * size * .43 - size * .2, size * .35, 0, TAU); ctx.fill();
    }
  } else { ctx.beginPath(); ctx.arc(x - size * .35, y - size * .35, size * .45, 0, TAU); ctx.fill(); }
}

function drawContainer(ctx, b) {
  ctx.fillStyle = 'rgba(15,31,34,.25)'; ctx.fillRect(b.x + 6, b.y + 7, b.w, b.h);
  ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = 'rgba(236,222,179,.23)'; ctx.lineWidth = 2;
  for (let k = 6; k < b.w - 3; k += 8) { ctx.beginPath(); ctx.moveTo(b.x + k, b.y + 3); ctx.lineTo(b.x + k, b.y + b.h - 3); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(17,38,40,.35)'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
}

function drawBleachers(ctx, b) {
  ctx.fillStyle = '#2d4244'; ctx.fillRect(b.x + 8, b.y + 9, b.w, b.h);
  ctx.fillStyle = '#a8ad9a'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = '#52696a'; ctx.lineWidth = 5;
  const tall = b.h > b.w;
  for (let r = 8; r < (tall ? b.w : b.h); r += 10) {
    ctx.beginPath(); if (tall) { ctx.moveTo(b.x + r, b.y + 5); ctx.lineTo(b.x + r, b.y + b.h - 5); }
    else { ctx.moveTo(b.x + 5, b.y + r); ctx.lineTo(b.x + b.w - 5, b.y + r); } ctx.stroke();
  }
  for (let n = 0; n < 75; n++) {
    ctx.fillStyle = ['#c7b782', '#9c4e39', '#304e67', '#c9cbb7'][n % 4];
    const x = b.x + 6 + hash(n + 1, b.x) * (b.w - 12), y = b.y + 6 + hash(n + 9, b.y) * (b.h - 12);
    ctx.fillRect(x, y, 4, 4);
  }
}

function drawRunway(ctx, r) {
  ctx.fillStyle = '#585e54'; ctx.fillRect(r.x - 35, r.y - 35, r.w + 70, r.h + 70);
  ctx.fillStyle = '#424e4d'; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = '#d5d3bd'; ctx.lineWidth = 4; ctx.strokeRect(r.x + 14, r.y + 14, r.w - 28, r.h - 28);
  ctx.fillStyle = '#d5d3bd';
  for (let x = r.x + 160; x < r.x + r.w - 120; x += 170) ctx.fillRect(x, r.y + r.h / 2 - 4, 80, 8);
  for (let y = r.y + 38; y < r.y + r.h - 35; y += 36) { ctx.fillRect(r.x + 31, y, 92, 14); ctx.fillRect(r.x + r.w - 123, y, 92, 14); }
  ctx.font = 'bold 64px monospace'; ctx.textAlign = 'center'; ctx.save(); ctx.translate(r.x + 170, r.y + r.h / 2); ctx.rotate(Math.PI / 2); ctx.fillText('09', 0, 22); ctx.restore();
  ctx.save(); ctx.translate(r.x + r.w - 175, r.y + r.h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('27', 0, 22); ctx.restore();
}

function drawPond(ctx, p) {
  ctx.fillStyle = '#87927a'; ctx.beginPath(); ctx.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2 + 12, p.h / 2 + 12, -.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#29515a'; ctx.beginPath(); ctx.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2, -.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#527b77'; ctx.lineWidth = 2;
  for (let k = 0; k < 12; k++) { const x = p.x + 90 + hash(k, 7) * (p.w - 180), y = p.y + 65 + hash(k, 22) * (p.h - 130); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 25 + hash(k, 8) * 35, y); ctx.stroke(); }
}

export function renderWorld(ctx, world, view = null, options = {}) {
  const time = options.time || 0, night = Boolean(options.night), quality = options.quality || 'high';
  const rect = view || { x: 0, y: 0, width: world.width, height: world.height };
  ctx.save();
  ctx.fillStyle = world.background || '#60745b'; ctx.fillRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10);
  // Broad ground patches make the off-road areas read as terrain instead of flat UI.
  if (world.type === 'circuit') {
    ctx.fillStyle = world.id === 'ridge' ? '#516b50' : '#7a8063';
    for (let i = 0; i < 27; i++) {
      const x = hash(i + 9, 2) * world.width, y = hash(i + 4, 8) * world.height;
      if (!visible({ x: x - 220, y: y - 160, w: 440, h: 320 }, view)) continue;
      ctx.beginPath(); ctx.ellipse(x, y, 180 + hash(i, 8) * 100, 120 + hash(i, 17) * 80, i, 0, TAU); ctx.fill();
    }
  }
  drawWater(ctx, world, view, time);
  for (const p of world.decorations.parks) if (visible(p, view)) drawPark(ctx, p);
  for (const p of world.decorations.ponds) if (visible(p, view)) drawPond(ctx, p);
  for (const p of world.decorations.piers) if (visible(p, view)) {
    ctx.fillStyle = '#8c8e77'; ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#4a5d59'; ctx.fillRect(p.x, p.y + p.h - 7, p.w, 7);
    ctx.strokeStyle = '#6d7a6a'; ctx.lineWidth = 1;
    for (let x = p.x + 15; x < p.x + p.w; x += 20) { ctx.beginPath(); ctx.moveTo(x, p.y + 3); ctx.lineTo(x, p.y + p.h - 10); ctx.stroke(); }
  }
  if (world.runway && visible(world.runway, view)) drawRunway(ctx, world.runway);
  for (const lot of world.decorations.parking) if (visible(lot, view)) drawParking(ctx, lot);
  if (world.type === 'city') drawCityRoads(ctx, world, view); else drawCircuitRoad(ctx, world, view);
  for (const b of world.decorations.buildings) if (visible(b, view)) drawBuilding(ctx, b);
  for (const b of world.decorations.containers) if (visible(b, view)) drawContainer(ctx, b);
  for (const b of world.decorations.bleachers) if (visible(b, view)) drawBleachers(ctx, b);
  for (const tree of world.decorations.trees) if (visible({ x: tree.x - tree.size, y: tree.y - tree.size, w: tree.size * 2, h: tree.size * 2 }, view)) drawTree(ctx, tree, quality);
  for (const lamp of world.decorations.lamps) if (visible({ x: lamp.x - 8, y: lamp.y - 8, w: 16, h: 16 }, view)) {
    ctx.fillStyle = '#2a4140'; ctx.fillRect(lamp.x - 3, lamp.y - 3, 6, 6);
    ctx.strokeStyle = '#364e48'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y); ctx.lineTo(lamp.x - 16, lamp.y - 12); ctx.stroke();
    ctx.fillStyle = night ? '#f0ce83' : '#bac1a8'; ctx.fillRect(lamp.x - 22, lamp.y - 16, 10, 7);
  }
  for (const label of world.decorations.labels) if (visible({ x: label.x - 300, y: label.y - 60, w: 600, h: 120 }, view)) {
    ctx.save(); ctx.translate(label.x, label.y); ctx.rotate(label.rotation || 0); ctx.fillStyle = label.color;
    ctx.font = `700 ${label.size}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(label.text, 0, 0); ctx.restore();
  }
  for (const sign of world.decorations.signs) if (visible({ x: sign.x - 80, y: sign.y - 14, w: 160, h: 28 }, view)) {
    ctx.fillStyle = '#263f40'; ctx.fillRect(sign.x - 73, sign.y - 14, 146, 28);
    ctx.fillStyle = sign.color; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(sign.text, sign.x, sign.y + 5);
  }
  if (options.route?.length) {
    ctx.globalAlpha = .45; ctx.setLineDash([15, 17]); line(ctx, options.route, 5, '#efc16a', false); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  if (night) {
    ctx.fillStyle = 'rgba(8,19,36,.34)'; ctx.fillRect(rect.x - 5, rect.y - 5, rect.width + 10, rect.height + 10);
    for (const lamp of world.decorations.lamps) if (visible({ x: lamp.x - 90, y: lamp.y - 90, w: 180, h: 180 }, view)) {
      const glow = ctx.createRadialGradient(lamp.x - 16, lamp.y - 12, 2, lamp.x - 16, lamp.y - 12, 82);
      glow.addColorStop(0, 'rgba(249,204,111,.16)'); glow.addColorStop(1, 'rgba(249,204,111,0)'); ctx.fillStyle = glow;
      ctx.fillRect(lamp.x - 98, lamp.y - 94, 164, 164);
    }
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

export function drawCar(ctx, car, { time = 0, headlights = false, selected = false } = {}) {
  const spec = car.spec || {}, kind = spec.kind || spec.class || '';
  const muscle = /muscle/i.test(kind + ' ' + spec.id), roadster = /roadster|light/i.test(kind + ' ' + spec.id);
  const police = car.police || car.role === 'police';
  const length = muscle ? 43 : roadster ? 35 : 39, width = muscle ? 21 : 20;
  const half = length / 2;
  ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.heading || 0);
  if (headlights) {
    const glow = ctx.createLinearGradient(half - 2, 0, half + 150, 0);
    glow.addColorStop(0, 'rgba(255,241,183,.24)'); glow.addColorStop(1, 'rgba(255,241,183,0)'); ctx.fillStyle = glow;
    ctx.beginPath(); ctx.moveTo(half - 1, -7); ctx.lineTo(half + 150, -54); ctx.lineTo(half + 150, 54); ctx.lineTo(half - 1, 7); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(6,23,29,.38)'; roundRect(ctx, -half + 4, -width / 2 + 5, length, width, 4); ctx.fill();
  if (selected) {
    ctx.strokeStyle = '#f2cf6c'; ctx.lineWidth = 1.5; ctx.globalAlpha = .85;
    roundRect(ctx, -half - 4, -width / 2 - 4, length + 8, width + 8, 7); ctx.stroke(); ctx.globalAlpha = 1;
  }
  // Exposed rotating front wheels make steering legible at a glance.
  ctx.fillStyle = '#17282e';
  for (const sign of [-1, 1]) {
    ctx.fillRect(-half + 5, sign * (width / 2 + 1) - 3, 9, 5);
    ctx.save(); ctx.translate(half - 8, sign * (width / 2 + 1)); ctx.rotate((car.steering || 0) * .45); ctx.fillRect(-5, -2.5, 10, 5); ctx.restore();
  }
  const color = car.color || spec.color || '#c9a855';
  ctx.fillStyle = police ? '#d8ddcd' : color; roundRect(ctx, -half, -width / 2, length, width, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(17,40,42,.65)'; ctx.lineWidth = 1; ctx.stroke();
  // Hood and trunk seams, dark glass, curved windshield, roof highlights.
  ctx.fillStyle = police ? '#253b43' : 'rgba(232,231,193,.18)'; ctx.fillRect(6, -width / 2 + 2, half - 10, width - 4);
  ctx.fillStyle = '#193540';
  ctx.beginPath(); ctx.moveTo(7, -8); ctx.lineTo(11, -7); ctx.lineTo(11, 7); ctx.lineTo(7, 8); ctx.lineTo(3, 7); ctx.lineTo(3, -7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3e6570'; ctx.fillRect(5, -6, 3, 12);
  ctx.fillStyle = '#233d47'; ctx.fillRect(-11, -7, 5, 14);
  ctx.fillStyle = roadster ? '#20313a' : police ? '#223842' : color;
  ctx.fillRect(-6, -7, 10, 14);
  ctx.fillStyle = 'rgba(255,245,196,.23)'; ctx.fillRect(-5, -6, 8, 2);
  ctx.fillStyle = '#1e3841'; ctx.fillRect(-4, -width / 2, 6, 2); ctx.fillRect(-4, width / 2 - 2, 6, 2);
  // Mirrors, bumper, front lamps and rear red lenses.
  ctx.fillStyle = color; ctx.fillRect(5, -width / 2 - 2, 4, 3); ctx.fillRect(5, width / 2 - 1, 4, 3);
  ctx.fillStyle = '#243940'; ctx.fillRect(half - 1, -5, 2, 10); ctx.fillRect(-half - 1, -6, 2, 12);
  ctx.fillStyle = headlights ? '#fff4c8' : '#d6debd'; ctx.fillRect(half - 2, -8, 2, 5); ctx.fillRect(half - 2, 3, 2, 5);
  ctx.fillStyle = car.braking ? '#ff7350' : '#b95341'; ctx.fillRect(-half, -8, 2, 5); ctx.fillRect(-half, 3, 2, 5);
  if (/gt|rally/i.test(kind + ' ' + spec.id)) {
    ctx.fillStyle = '#1e3037'; ctx.fillRect(-half + 2, -width / 2 - 1, 3, width + 2);
    if (/rally/i.test(kind + ' ' + spec.id)) { ctx.fillStyle = '#ddd5b2'; ctx.fillRect(-3, -4, 6, 8); ctx.fillStyle = '#2d4146'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('4', 0, 3); }
  }
  if (police) {
    ctx.fillStyle = '#193b43'; ctx.fillRect(-2, -9, 4, 18);
    const phase = Math.sin(time * 18) > 0;
    ctx.fillStyle = phase ? '#ff6959' : '#823c3b'; ctx.fillRect(-2, -7, 4, 6);
    ctx.fillStyle = phase ? '#33577c' : '#67c8ff'; ctx.fillRect(-2, 1, 4, 6);
  }
  if ((car.damage || 0) > 38) {
    ctx.strokeStyle = 'rgba(36,39,35,.65)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(half - 12, -7); ctx.lineTo(half - 5, -3); ctx.lineTo(half - 10, 3); ctx.stroke();
  }
  ctx.restore();
}

export const worldGeometry = Object.freeze({ roundedPath, pathLength, distanceToSegment });
