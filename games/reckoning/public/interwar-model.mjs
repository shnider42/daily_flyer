// A local, fictional civilian episode. Nothing here reads or writes campaign decisions.
export const INTERWAR_CHECKPOINT_VERSION = 1;

const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const rect = (id, x, y, w, h, extra = {}) => ({ id, x, y, w, h, ...extra });
const locations = [
  rect('workshop', 100, 300, 460, 380, { label: 'Adler’s workshop' }),
  rect('courtyard', 580, 300, 520, 380, { label: 'Shared courtyard' }),
  rect('customer', 1120, 300, 500, 380, { label: 'Frau Keller’s room' }),
  rect('alley', 740, 664, 180, 96, { label: 'Passage to the street' }),
  rect('street', 60, 740, 1640, 250, { label: 'The district street' }),
];
const doors = [
  rect('workshop-door', 544, 480, 48, 100),
  rect('customer-door', 1088, 480, 48, 100),
];
const walls = [
  rect('workshop-north', 100, 300, 460, 16),
  rect('workshop-west', 100, 300, 16, 380),
  rect('workshop-south', 100, 664, 460, 16),
  rect('workshop-east-upper', 544, 300, 16, 180),
  rect('workshop-east-lower', 544, 580, 16, 100),
  rect('customer-north', 1120, 300, 500, 16),
  rect('customer-east', 1604, 300, 16, 380),
  rect('customer-south', 1120, 664, 500, 16),
  rect('customer-west-upper', 1120, 300, 16, 180),
  rect('customer-west-lower', 1120, 580, 16, 100),
];
const props = [
  rect('workbench', 144, 332, 270, 70),
  rect('toolbox-shelf', 460, 350, 56, 64),
  rect('cupboard', 136, 550, 70, 90),
  rect('stove', 450, 600, 66, 48),
  rect('customer-table', 1370, 490, 120, 92),
  rect('sofa', 1450, 330, 130, 58),
  rect('customer-shelf', 1180, 332, 145, 55),
  rect('lamp-table', 1490, 400, 70, 44),
  rect('courtyard-planter', 640, 330, 100, 48),
  rect('courtyard-pump', 995, 625, 55, 40),
  rect('noticeboard', 952, 770, 56, 24),
].map(value => ({ ...value, solid: true }));
const solids = [...walls, ...props];

export const INTERWAR_MAP = freeze({
  width: 1760, height: 1160,
  locations, doors, walls, props,
  walkable: [...locations, ...doors],
  points: {
    spawn: { x: 250, y: 520 },
    workOrder: { id: 'work-order', x: 185, y: 438 },
    kit: { id: 'kit', x: 486, y: 450 },
    customer: { id: 'customer', x: 1240, y: 485 },
    lamp: { id: 'lamp', x: 1520, y: 474 },
    delivery: { id: 'delivery', x: 1045, y: 535 },
    ledger: { id: 'ledger', x: 320, y: 438 },
    notice: { id: 'notice', x: 980, y: 845 },
  },
});

const BODY_RADIUS = 12;
const MOVE_SPEED = 190;
const INTERACT_RANGE = 70;
const PHASES = ['order', 'kit', 'customer', 'inspect', 'repair', 'return-1926', 'visit-1930', 'return-1930', 'complete'];
const INITIAL_ROTATIONS = [0, 2, 1, 1, 3];
const SOLVED_ROTATIONS = [2, 0, 0, 3, 1];
const TILE_LAYOUT = freeze([
  { id: 'link-a', row: 0, col: 0, kind: 'elbow' },
  { id: 'link-b', row: 1, col: 0, kind: 'elbow' },
  { id: 'link-c', row: 1, col: 1, kind: 'straight' },
  { id: 'link-d', row: 1, col: 2, kind: 'elbow' },
  { id: 'link-e', row: 0, col: 2, kind: 'elbow' },
]);
const DIRECTIONS = ['N', 'E', 'S', 'W'];
const DELTAS = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
const finite = value => typeof value === 'number' && Number.isFinite(value);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const contains = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const normalizeSeed = seed => Number.isSafeInteger(seed) ? seed >>> 0 : 1926;
const phaseAtLeast = (phase, target) => PHASES.indexOf(phase) >= PHASES.indexOf(target);

/** Shared collision query: the player body must fit the joined floors and avoid furnishings. */
export function isInterwarWalkable(x, y, radius = BODY_RADIUS) {
  if (!finite(x) || !finite(y) || !finite(radius) || radius < 0) return false;
  const samples = [[x, y], [x - radius, y - radius], [x + radius, y - radius], [x - radius, y + radius], [x + radius, y + radius]];
  if (!samples.every(([sx, sy]) => INTERWAR_MAP.walkable.some(r => contains(r, sx, sy)))) return false;
  return !solids.some(r => {
    const nearX = Math.max(r.x, Math.min(x, r.x + r.w));
    const nearY = Math.max(r.y, Math.min(y, r.y + r.h));
    return Math.hypot(x - nearX, y - nearY) < radius - 0.001 || (radius === 0 && contains(r, x, y));
  });
}

function clearSegment(a, b, radius = BODY_RADIUS) {
  const count = Math.max(1, Math.ceil(distance(a, b) / 6));
  for (let i = 0; i <= count; i++) {
    const portion = i / count;
    if (!isInterwarWalkable(a.x + (b.x - a.x) * portion, a.y + (b.y - a.y) * portion, radius)) return false;
  }
  return true;
}

/** Connections are clockwise, with an elbow starting north/east and a straight east/west. */
export function repairConnections(tileOrKind, rotation) {
  const kind = typeof tileOrKind === 'string' ? tileOrKind : tileOrKind?.kind;
  const turn = rotation ?? tileOrKind?.rotation ?? 0;
  if (!['elbow', 'straight'].includes(kind) || !Number.isInteger(turn)) return [];
  return (kind === 'elbow' ? [0, 1] : [1, 3]).map(index => DIRECTIONS[((index + turn) % 4 + 4) % 4]);
}

const tilesFor = rotations => TILE_LAYOUT.map((tile, index) => ({ ...tile, index, rotation: rotations[index], connections: repairConnections(tile.kind, rotations[index]) }));

/** Verify reciprocal contacts in space, including both terminals and every visible link. */
export function repairIsConnected(input) {
  if (!Array.isArray(input) || input.length !== TILE_LAYOUT.length) return false;
  const tiles = typeof input[0] === 'number' ? tilesFor(input) : input;
  if (tiles.some(tile => !tile || !Number.isInteger(tile.row) || !Number.isInteger(tile.col) || !repairConnections(tile).length)) return false;
  const grid = new Map(tiles.map(tile => [`${tile.row},${tile.col}`, tile]));
  if (grid.size !== tiles.length) return false;
  const first = grid.get('0,0');
  if (!first || !repairConnections(first).includes('W')) return false;
  const visited = new Set();
  const queue = [first];
  let reachesSink = false;
  while (queue.length) {
    const tile = queue.shift();
    const key = `${tile.row},${tile.col}`;
    if (visited.has(key)) continue;
    visited.add(key);
    for (const direction of repairConnections(tile)) {
      if (key === '0,0' && direction === 'W') continue;
      if (key === '0,2' && direction === 'E') { reachesSink = true; continue; }
      const [dr, dc] = DELTAS[direction];
      const next = grid.get(`${tile.row + dr},${tile.col + dc}`);
      if (!next || !repairConnections(next).includes(OPPOSITE[direction])) return false;
      queue.push(next);
    }
  }
  return reachesSink && visited.size === tiles.length;
}

const DIALOGUE_PHASES = {
  order: ['order'], customer1926: ['customer'], thanks: ['return-1926'],
  delivery: ['return-1926'], ledger1926: ['return-1926'],
  revisit: ['visit-1930'], customer1930: ['visit-1930'], ledger1930: ['return-1930'],
  notice: PHASES.filter(phase => phase !== 'complete'),
};

/** Return only this optional episode's versioned data; campaign flags are never accepted. */
export function normalizeInterwarCheckpoint(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== INTERWAR_CHECKPOINT_VERSION || !PHASES.includes(raw.phase)) return null;
  const seed = normalizeSeed(raw.seed);
  const player = raw.player && isInterwarWalkable(raw.player.x, raw.player.y)
    ? { x: raw.player.x, y: raw.player.y, facing: finite(raw.player.facing) ? Math.abs(raw.player.facing) <= Math.PI ? raw.player.facing : Math.atan2(Math.sin(raw.player.facing), Math.cos(raw.player.facing)) : 0 }
    : { ...INTERWAR_MAP.points.spawn, facing: 0 };
  const rotations = Array.isArray(raw.repairRotations) && raw.repairRotations.length === 5 && raw.repairRotations.every(n => Number.isInteger(n) && n >= 0 && n < 4)
    ? [...raw.repairRotations] : [...INITIAL_ROTATIONS];
  let dialogueId = typeof raw.dialogueId === 'string' && Object.hasOwn(DIALOGUE_PHASES, raw.dialogueId) && DIALOGUE_PHASES[raw.dialogueId].includes(raw.phase) ? raw.dialogueId : null;
  const deliveryAnswered = raw.deliveryAnswered === true && phaseAtLeast(raw.phase, 'return-1926') && Boolean(seed & 1);
  const deliveryDismissed = raw.deliveryDismissed === true && phaseAtLeast(raw.phase, 'return-1926') && Boolean(seed & 1) && !deliveryAnswered;
  if (dialogueId === 'delivery' && (!(seed & 1) || deliveryAnswered || deliveryDismissed)) dialogueId = null;
  return {
    version: INTERWAR_CHECKPOINT_VERSION, seed, phase: raw.phase, player,
    repairRotations: phaseAtLeast(raw.phase, 'return-1926') ? [...SOLVED_ROTATIONS] : raw.phase === 'repair' ? rotations : [...INITIAL_ROTATIONS],
    deliveryAnswered, deliveryDismissed, dialogueId,
    repairOpen: raw.phase === 'repair' && raw.repairOpen === true && !dialogueId,
  };
}

// The grid is navigation only; collision always uses the same floor, wall and prop geometry.
let navigation = null;
function navigationGrid() {
  if (navigation) return navigation;
  const step = 32;
  const nodes = [];
  const byCell = new Map();
  for (let row = 0; row * step + 16 < INTERWAR_MAP.height; row++) {
    for (let col = 0; col * step + 16 < INTERWAR_MAP.width; col++) {
      const point = { x: col * step + 16, y: row * step + 16, row, col, edges: [] };
      if (!isInterwarWalkable(point.x, point.y)) continue;
      byCell.set(`${row},${col}`, nodes.length);
      nodes.push(point);
    }
  }
  nodes.forEach(node => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const neighbor = byCell.get(`${node.row + dr},${node.col + dc}`);
      if (neighbor === undefined || !clearSegment(node, nodes[neighbor])) continue;
      node.edges.push({ index: neighbor, cost: distance(node, nodes[neighbor]) });
    }
  });
  navigation = nodes;
  return nodes;
}

function findPath(start, destination) {
  if (!isInterwarWalkable(destination.x, destination.y)) return null;
  if (clearSegment(start, destination)) return [{ ...destination }];
  const nodes = navigationGrid();
  const costs = new Map();
  const parents = new Map();
  const open = new Set();
  const finish = new Map();
  nodes.forEach((node, index) => {
    const fromStart = distance(start, node);
    const toFinish = distance(node, destination);
    if (fromStart <= 128 && clearSegment(start, node)) { costs.set(index, fromStart); parents.set(index, -1); open.add(index); }
    if (toFinish <= 128 && clearSegment(node, destination)) finish.set(index, toFinish);
  });
  let end = null;
  while (open.size) {
    let current = null;
    let best = Infinity;
    for (const index of open) {
      const estimate = costs.get(index) + distance(nodes[index], destination);
      if (estimate < best) { best = estimate; current = index; }
    }
    open.delete(current);
    if (finish.has(current)) { end = current; break; }
    for (const edge of nodes[current].edges) {
      const nextCost = costs.get(current) + edge.cost;
      if (nextCost >= (costs.get(edge.index) ?? Infinity)) continue;
      costs.set(edge.index, nextCost); parents.set(edge.index, current); open.add(edge.index);
    }
  }
  if (end === null) return null;
  const path = [{ ...destination }];
  for (let cursor = end; cursor !== -1; cursor = parents.get(cursor)) path.unshift({ x: nodes[cursor].x, y: nodes[cursor].y });
  // Remove redundant grid bends only where the real player body has a clear route.
  const smooth = [];
  let origin = start;
  for (let i = 0; i < path.length;) {
    let furthest = i;
    for (let j = i + 1; j < path.length; j++) if (clearSegment(origin, path[j])) furthest = j;
    smooth.push(path[furthest]); origin = path[furthest]; i = furthest + 1;
  }
  return smooth;
}

const OBJECTIVES = {
  order: 'Read the repair order on the workshop bench.',
  kit: 'Collect the tool roll from the shelf.',
  customer: 'Cross the courtyard and speak to Frau Keller.',
  inspect: 'Inspect the lamp beside Frau Keller’s table.',
  repair: 'Join the five contact links, then switch the lamp on.',
  'return-1926': 'Return to the workshop and enter the paid repair in the ledger.',
  'visit-1930': '1930 · Visit Frau Keller about the new appointment.',
  'return-1930': 'Return to the workshop and record the postponed appointment.',
  complete: 'The dated visits are complete. Continue to the 1932 conversation.',
};

export class CivilianWorld {
  constructor({ seed = 1926, checkpoint = null, onEvent = null, onChange = null, onComplete = null } = {}) {
    this.state = normalizeInterwarCheckpoint(checkpoint) || {
      version: INTERWAR_CHECKPOINT_VERSION, seed: normalizeSeed(seed), phase: 'order',
      player: { ...INTERWAR_MAP.points.spawn, facing: 0 },
      repairRotations: [...INITIAL_ROTATIONS], deliveryAnswered: false, deliveryDismissed: false, dialogueId: null, repairOpen: false,
    };
    this.onEvent = typeof onEvent === 'function' ? onEvent : () => {};
    this.onChange = typeof onChange === 'function' ? onChange : () => {};
    this.onComplete = typeof onComplete === 'function' ? onComplete : () => {};
    this.paused = false;
    this.elapsed = 0;
    this.moving = false;
    this.route = [];
    this.movementDirty = false;
    this.saveElapsed = 0;
  }

  get year() { return phaseAtLeast(this.state.phase, 'visit-1930') ? 1930 : 1926; }
  get complete() { return this.state.phase === 'complete'; }
  get frozen() { return this.paused || this.complete || Boolean(this.state.dialogueId) || this.state.repairOpen; }
  isWalkable(x, y) { return isInterwarWalkable(x, y); }

  serialize() {
    return {
      version: INTERWAR_CHECKPOINT_VERSION, seed: this.state.seed, phase: this.state.phase,
      player: { ...this.state.player }, repairRotations: [...this.state.repairRotations],
      deliveryAnswered: this.state.deliveryAnswered, deliveryDismissed: this.state.deliveryDismissed, dialogueId: this.state.dialogueId,
      repairOpen: this.state.repairOpen,
    };
  }

  _change() { this.movementDirty = false; this.saveElapsed = 0; this.onChange(this.serialize()); }
  _emit(type, extra = {}) { this.onEvent({ type, year: this.year, phase: this.state.phase, x: this.state.player.x, y: this.state.player.y, ...extra }); }
  _stop() { this.route = []; this.moving = false; }
  _open(id) { this._stop(); this.state.dialogueId = id; this._emit('dialogue-open', { id }); this._change(); }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this._stop();
    if (this.movementDirty) this._change();
  }

  setDestination(point) {
    if (this.frozen || !point || !finite(point.x) || !finite(point.y)) return false;
    const route = findPath(this.state.player, { x: point.x, y: point.y });
    if (!route) return false;
    this.route = route;
    return true;
  }

  update(dt, input = {}) {
    this.moving = false;
    if (!finite(dt) || dt <= 0 || this.frozen) return;
    const stepTime = Math.min(dt, 0.1);
    this.elapsed += stepTime;
    let dx = finite(input?.moveX) ? Math.max(-1, Math.min(1, input.moveX)) : 0;
    let dy = finite(input?.moveY) ? Math.max(-1, Math.min(1, input.moveY)) : 0;
    let length = Math.hypot(dx, dy);
    if (length > 0.02) this.route = [];
    else if (this.route.length) {
      while (this.route.length && distance(this.state.player, this.route[0]) < 2) this.route.shift();
      if (this.route.length) {
        dx = this.route[0].x - this.state.player.x; dy = this.route[0].y - this.state.player.y;
        length = Math.hypot(dx, dy);
      }
    }
    if (length <= 0.02) return;
    const amount = this.route.length ? Math.min(MOVE_SPEED * stepTime, length) : MOVE_SPEED * stepTime * Math.min(length, 1);
    dx = dx / length * amount; dy = dy / length * amount;
    const steps = Math.max(1, Math.ceil(amount / 5));
    const player = this.state.player;
    const previous = { x: player.x, y: player.y };
    for (let i = 0; i < steps; i++) {
      if (isInterwarWalkable(player.x + dx / steps, player.y)) player.x += dx / steps;
      if (isInterwarWalkable(player.x, player.y + dy / steps)) player.y += dy / steps;
    }
    this.moving = distance(previous, player) > 0.001;
    if (this.moving) {
      player.facing = Math.atan2(dy, dx);
      this.movementDirty = true; this.saveElapsed += stepTime;
      if (this.saveElapsed >= 0.5) this._change();
    } else if (this.route.length) this.route = [];
  }

  _targets() {
    if (this.complete) return [];
    const target = (key, label, kind = 'task') => ({ ...INTERWAR_MAP.points[key], label, kind });
    const list = [target('notice', 'Read the courtyard notices', 'observation')];
    switch (this.state.phase) {
      case 'order': list.unshift(target('workOrder', 'Read repair order')); break;
      case 'kit': list.unshift(target('kit', 'Collect tool roll')); break;
      case 'customer': list.unshift(target('customer', 'Speak to Frau Keller')); break;
      case 'inspect': case 'repair': list.unshift(target('lamp', this.state.phase === 'inspect' ? 'Inspect the lamp' : 'Return to the contact board')); break;
      case 'return-1926':
        list.unshift(target('ledger', 'Enter the completed repair'));
        if ((this.state.seed & 1) && !this.state.deliveryAnswered && !this.state.deliveryDismissed) list.push(target('delivery', 'Answer the delivery inquiry', 'optional'));
        break;
      case 'visit-1930': list.unshift(target('customer', 'Ask about the appointment')); break;
      case 'return-1930': list.unshift(target('ledger', 'Record the postponed call')); break;
    }
    return list;
  }

  _available(target) { return distance(this.state.player, target) <= INTERACT_RANGE && clearSegment(this.state.player, target, 2); }

  interact(id = null) {
    if (this.frozen) return false;
    const targets = this._targets();
    const target = id ? targets.find(item => item.id === id) : targets.filter(item => this._available(item)).sort((a, b) => distance(this.state.player, a) - distance(this.state.player, b))[0];
    if (!target || !this._available(target)) return false;
    switch (target.id) {
      case 'work-order': this._open('order'); return true;
      case 'kit':
        this._stop(); this.state.phase = 'customer'; this._emit('kit-collected'); this._change(); return true;
      case 'customer': this._open(this.year === 1926 ? 'customer1926' : 'customer1930'); return true;
      case 'lamp':
        this._stop(); this.state.phase = 'repair'; this.state.repairOpen = true; this._emit('repair-open'); this._change(); return true;
      case 'delivery': this._open('delivery'); return true;
      case 'ledger': this._open(this.year === 1926 ? 'ledger1926' : 'ledger1930'); return true;
      case 'notice': this._open('notice'); return true;
      default: return false;
    }
  }

  choose(optionId) {
    if (this.paused || !this.state.dialogueId || !this._dialogue().choices.some(choice => choice.id === optionId)) return false;
    const previous = this.state.dialogueId;
    this.state.dialogueId = null;
    if (previous === 'order') { this.state.phase = 'kit'; this._emit('order-read'); }
    if (previous === 'customer1926') { this.state.phase = 'inspect'; this._emit('appointment-started'); }
    if (previous === 'delivery') {
      if (optionId === 'answer-delivery') { this.state.deliveryAnswered = true; this._emit('delivery-answered'); }
      else { this.state.deliveryDismissed = true; this._emit('delivery-declined'); }
    }
    if (previous === 'ledger1926') {
      this.state.phase = 'visit-1930'; this.state.player = { ...INTERWAR_MAP.points.spawn, facing: 0 };
      this.state.dialogueId = 'revisit'; this.elapsed = 0; this._emit('year-transition');
    }
    if (previous === 'customer1930') { this.state.phase = 'return-1930'; this._emit('visit-postponed'); }
    if (previous === 'ledger1930') {
      this.state.phase = 'complete'; this._stop(); this._emit('episode-complete'); this._change(); this.onComplete(this.serialize()); return true;
    }
    this._change();
    return true;
  }

  rotateRepair(index) {
    if (this.paused || !this.state.repairOpen || this.state.phase !== 'repair' || !Number.isInteger(index) || index < 0 || index >= 5) return false;
    this.state.repairRotations[index] = (this.state.repairRotations[index] + 1) % 4;
    this._emit('repair-turn', { index }); this._change(); return true;
  }

  resetRepair() {
    if (this.paused || !this.state.repairOpen || this.state.phase !== 'repair') return false;
    this.state.repairRotations = [...INITIAL_ROTATIONS]; this._emit('repair-reset'); this._change(); return true;
  }

  closeRepair() {
    if (this.paused || !this.state.repairOpen) return false;
    this.state.repairOpen = false; this._change(); return true;
  }

  finishRepair() {
    if (this.paused || !this.state.repairOpen || this.state.phase !== 'repair' || !repairIsConnected(this.state.repairRotations)) return false;
    this.state.repairOpen = false; this.state.phase = 'return-1926'; this.state.dialogueId = 'thanks';
    this._stop(); this._emit('repair-complete');
    if (this.state.seed & 1) this._emit('knock');
    this._change(); return true;
  }

  _dialogue() {
    const choice = (id, label) => ({ id, label });
    const lines = {
      order: { speaker: 'Repair order', title: '1926 · Lights in the windows', text: 'Frau Keller, across the courtyard: the table lamp no longer lights. An ordinary repair, with the fee agreed. Take the tool roll, call at her room, and bring the completed job back to the ledger.', choices: [choice('take-order', 'Take the repair order')] },
      customer1926: { speaker: 'Frau Keller', title: '1926 · An ordinary afternoon', text: 'Come in, Herr Adler. It stopped yesterday while I was reading. The lamp is beside the table. I have set the payment aside; I would like to use it again this evening.', choices: [choice('inspect-lamp', 'Take a look at the lamp')] },
      thanks: { speaker: 'Frau Keller', title: '1926 · A light that stays on', text: 'There. That is what I wanted. Thank you, Herr Adler. Here is the agreed payment. I can finish my book this evening.' + ((this.state.seed & 1) ? ' A knock comes from the courtyard as Karl puts the tools away.' : ' The courtyard carries on outside the window.'), choices: [choice('leave-customer', 'Pack the tools and return to the workshop')] },
      delivery: { speaker: 'Delivery worker', title: 'A question in the courtyard', text: 'Excuse me—is the workshop through that door? I have a box of fittings for tomorrow. I can leave it with the supplier if no one is there. There is no hurry.', choices: [choice('answer-delivery', 'Point out the workshop entrance'), choice('leave-delivery', 'Let the worker ask at the supplier')] },
      ledger1926: { speaker: 'Karl', title: '1926 · The completed entry', text: 'Lamp repaired. Agreed payment received. The tool roll is back on the bench, and there is another order for tomorrow. The next playable visit returns to this same district four years later.', choices: [choice('visit-1930', '1930 · Return to the familiar district')] },
      revisit: { speaker: 'Karl', title: '1930 · The spaces between entries', text: 'The workshop and the route across the courtyard are familiar. The ledger has fewer new appointments. Frau Keller asked about another small repair; I have come to confirm it.', choices: [choice('begin-revisit', 'Take the appointment note across the courtyard')] },
      customer1930: { speaker: 'Frau Keller', title: '1930 · A postponed appointment', text: 'The lamp you repaired is still working. It is the cupboard fitting this time. But we are putting off what can wait. Please leave this appointment open; I will come to you when I can pay for it.', choices: [choice('leave-appointment-open', 'Acknowledge the postponement and return')] },
      ledger1930: { speaker: 'Karl', title: '1930 · Leave the line open', text: 'Appointment postponed at the customer’s request. No repair, no payment. I leave room beside the entry. The campaign continues with the 1932 veterans’ table, where Ernst’s conversation and Karl’s response still await.', choices: [choice('finish-visit', 'Finish the visit · Continue to 1932')] },
      notice: { speaker: 'Courtyard notices', title: `${this.year} · Ordinary arrangements`, text: this.year === 1926 ? 'A handwritten note asks residents to leave the passage clear for deliveries. Beneath it: a lost scarf, the laundry days, and someone looking for a second-hand table. None of these notes is an assignment.' : 'The note about keeping the passage clear is still here. A resident has crossed out the old laundry day and written a new one. Karl recognizes the handwriting. His appointment is across the courtyard.', choices: [choice('close-notice', 'Step away from the notices')] },
    };
    return lines[this.state.dialogueId] || null;
  }

  snapshot() {
    const phase = this.state.phase;
    const repaired = phaseAtLeast(phase, 'return-1926');
    const targets = this._targets().map(target => ({ ...target, available: this._available(target) }));
    const nearestTarget = !this.frozen ? targets.filter(target => target.available).sort((a, b) => distance(this.state.player, a) - distance(this.state.player, b))[0] || null : null;
    const location = locations.find(r => contains(r, this.state.player.x, this.state.player.y)) || (this.state.player.x < 600 ? locations[0] : locations[1]);
    const npcs = [{ id: 'customer', name: 'Frau Keller', kind: 'customer', x: 1270, y: 443, facing: Math.PI / 2, state: this.year === 1930 ? 'postponed' : repaired ? 'pleased' : 'waiting' }];
    if (phase === 'return-1926' && (this.state.seed & 1) && !this.state.deliveryAnswered && !this.state.deliveryDismissed) npcs.push({ id: 'delivery', name: 'Delivery worker', kind: 'delivery', x: 1045, y: 535, facing: 0, state: 'waiting' });
    const inventory = phaseAtLeast(phase, 'customer') ? ['Tool roll'] : [];
    if (phaseAtLeast(phase, 'kit') && this.year === 1926) inventory.unshift('Repair order');
    if (repaired && this.year === 1926) inventory.push('Paid repair receipt');
    if (this.year === 1930) inventory.push(phaseAtLeast(phase, 'return-1930') ? 'Postponed appointment note' : 'Appointment note');
    return {
      phase, year: this.year, date: this.year === 1926 ? '1926 · An ordinary repair' : '1930 · A postponed call',
      location: location.label, locationId: location.id, objective: OBJECTIVES[phase],
      player: { ...this.state.player, radius: BODY_RADIUS, moving: this.moving }, npcs,
      targets, nearestTarget, actionLabel: nearestTarget?.label || '', inventory,
      repaired, lampOn: repaired, paymentRecorded: repaired, complete: this.complete,
      paused: this.paused, elapsed: this.elapsed,
      destination: this.route.length ? { ...this.route.at(-1) } : null,
      dialogue: this._dialogue(),
      repair: this.state.repairOpen ? {
        cols: 3, rows: 2, tiles: tilesFor(this.state.repairRotations),
        source: { row: 0, col: -1, direction: 'E' }, sink: { row: 0, col: 3, direction: 'W' },
        connected: repairIsConnected(this.state.repairRotations),
        instruction: 'Rotate the five links to make one continuous path between the contacts. Follow the visible ends around the empty space, then switch the lamp on. There is no timer.',
      } : null,
    };
  }
}
