/** Shared post-fence presentation physics. It never awards runs or consumes RNG. */
import { PARKS, fieldRadius, fenceHeight, getWallSegments, resolveParkId } from './parks.mjs?v=0.11.2';

const BALL_RADIUS = .037;
const GRAVITY = 9.81;
const EPSILON = .0015;
const WALL_THICKNESS = .6; // The visible wall extends outward from its rule boundary.
const PARK_IDS = Object.keys(PARKS);
export const HOME_RUN_MAX_DURATION = 12;
export const HOME_RUN_CELEBRATIONS = Object.freeze(['salute', 'point', 'teammates']);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const length = p => Math.hypot(p.x, p.y, p.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const frozen = object => Object.freeze(object);

/** Unknown modes deliberately do not inherit exhibition celebrations. */
export function canCelebrateHomeRun(options) {
  return (typeof options === 'string' ? options : options?.mode) === 'exhibition';
}

function exteriorPosition(park, angle, offset, width, depth) {
  const direction = { x: Math.sin(angle), z: Math.cos(angle) };
  let radius = fieldRadius(angle, park) + offset;
  // Every corner, including the near corner in an asymmetric park, is outside.
  for (let attempt = 0; attempt < 90; attempt++, radius++) {
    const x = direction.x * radius, z = direction.z * radius;
    const clear = [-1, 1].every(sx => [-1, 1].every(sz => {
      const corner = { x: x + sx * width / 2, z: z + sz * depth / 2 };
      return Math.hypot(corner.x, corner.z) > fieldRadius(Math.atan2(corner.x, corner.z), park) + 2;
    }));
    if (clear) return { x, z };
  }
  return { x: direction.x * radius, z: direction.z * radius };
}

function makeRealParkExterior(park) {
  const props=[], meta=PARKS[park].stadium;
  const box=(name,label,kind,x,y,z,width,height,depth,color,restitution=.40,friction=.70)=>
    props.push(frozen({id:`${park}-${name}`,label,kind,shape:'box',x,y,z,width,height,depth,color,restitution,friction}));
  const sphere=(name,label,kind,x,y,z,radius,color,restitution=.35,friction=.65)=>
    props.push(frozen({id:`${park}-${name}`,label,kind,shape:'sphere',x,y,z,radius,color,restitution,friction}));
  const board=meta.board, boardBottom=board.y-board.height/2;
  box('scoreboard','Scoreboard','scoreboard',board.x,board.y,board.z,board.width,board.height,board.depth,
    park==='shea'?'#254c83':park==='pnc'?'#253e37':'#394941',.50,.78);
  for(const side of[-1,1])box(`scoreboard-leg-${side}`,'Scoreboard support','post',board.x+side*board.width*.36,boardBottom/2,board.z,
    .65,boardBottom,1,'#626c62');
  const facade=park==='shea'?'#b7afa0':park==='pnc'?'#bba884':'#9e6048';
  for(const [i,angle] of(park==='shea'?[]:[-.51,.51]).entries()){
    const width=park==='oracle'?19:22,depth=11,height=park==='shea'?5.6:park==='pnc'?7.0:8.2;
    const p=exteriorPosition(park,angle,11,width+1,depth+1);
    box(`pavilion-${i}`,park==='shea'?'Outfield pavilion':park==='pnc'?'Limestone pavilion':'Brick pavilion','building',
      p.x,height/2,p.z,width,height,depth,facade,.36,.72);
    box(`pavilion-roof-${i}`,'Pavilion roof','roof',p.x,height+.20,p.z,width+1,.4,depth+1,park==='oracle'?'#496257':'#7e8473',.43,.72);
    for(let row=0;row<3;row++)box(`pavilion-seat-${i}-${row}`,'Outfield seating','bleachers',p.x,height+.7+row*.65,p.z-2+row*2,
      width-1,.5,1.8,park==='shea'?'#3f779b':'#56766a',.34,.62);
  }
  // The batter's eye is deliberately away from the live scoreboard, and beyond
  // the actual center-field fence rather than the old shared z=122 location.
  const eyeZ=fieldRadius(0,park)+3.7;
  box('batter-eye','Center-field batter backdrop','backdrop',0,3.5,eyeZ,17,7,.8,'#1b3431',.33,.70);
  if(park==='shea'){
    // Shea had a small left-center bleacher section and a low service concourse,
    // rather than the paired rooftop pavilions used by the other real parks.
    box('outfield-service','Outfield service concourse','building',-46,1.8,146,42,3.6,8,'#66838e');
    box('outfield-service-roof','Concourse roof','roof',-46,3.85,146,43,.5,9,'#a3aa9b');
    box('left-bleacher-base','Left-center bleacher platform','platform',-40,.65,133,26,1.3,11,'#8e9d94');
    for(let row=0;row<6;row++)box(`left-bleachers-${row}`,'Left-center bleachers','bleachers',-40,1.45+row*.5,128.5+row*1.6,25,.6,1.65,'#bb8072',.34,.62);
    box('apple-hat','Home-run apple hat','pedestal',12,1.5,136,6.4,3,6.4,'#283a40');
    box('apple-brim','Home-run apple hat brim','pedestal',12,3.1,136,8,.35,8,'#344b4d');
    sphere('home-run-apple','Home-run apple','apple',12,5.1,136,2.5,'#b84434',.30,.64);
    for(let i=0;i<13;i++){
      const h=[3,5,2.8,6.8,4,8.4,5.7,3.5,7,5,3,6,4][i];
      box(`scoreboard-skyline-${i}`,'Scoreboard skyline','skyline',board.x-board.width/2+2+i*3.45,board.y+board.height/2+h/2,
        board.z,2.9,h,.75,'#285985',.44,.70);
    }
  }else if(park==='pnc'){
    // The real riverwalk and bridge are compressed into the scenic view. The
    // broad deck and piers are also solid landing/impact targets for long shots.
    box('clemente-bridge-deck','Clemente Bridge deck','bridge',70,12.5,205,260,1.5,8,'#c8aa49',.42,.75);
    for(const x of[-21,80,174]){
      box(`bridge-pier-${x}`,'Bridge pier','bridge',x,5.7,205,5.5,11.4,10,'#817e69');
      box(`bridge-tower-${x}`,'Bridge tower','bridge',x,24,205,2.8,24,4,'#d3b548');
    }
  }else{
    // Rounded solids form the bottle and glove; the visible silhouette uses
    // precisely these boxes/spheres, not a larger invisible bounding box.
    for(let i=0;i<3;i++)sphere(`fan-bottle-body-${i}`,'Fan Lot bottle','bottle',-87,10.2+i*3.2,119,3.7,'#699478',.37,.70);
    box('fan-bottle-neck','Fan Lot bottle neck','bottle',-87,22,119,3.2,6,3.2,'#699478');
    box('fan-bottle-cap','Fan Lot bottle cap','bottle',-87,25.25,119,4,.6,4,'#a74738');
    box('fan-bottle-foundation','Bottle terrace','platform',-87,2.875,119,11,5.75,10,'#8a816b');
    box('fan-bottle-plinth','Bottle platform','roof',-87,6.25,119,12,1,11,'#a39b7e');
    sphere('fan-glove-palm','Giant glove palm','glove',-57,13,136,4.6,'#a96f3d');
    sphere('fan-glove-thumb','Giant glove thumb','glove',-62,15,136,2.3,'#b98249');
    for(let i=0;i<4;i++){
      const x=-60+i*2.1,top=[20,22,22.5,21][i];
      box(`fan-glove-finger-${i}`,'Giant glove finger','glove',x,(top+14)/2,137,1.8,top-14,2.6,'#a96f3d');
      sphere(`fan-glove-tip-${i}`,'Giant glove fingertip','glove',x,top,137,1.1,'#b77b44');
    }
    box('fan-glove-foundation','Glove terrace','platform',-57,4.2,136,15,8.4,11,'#8c775c');
    box('fan-glove-plinth','Glove platform','roof',-57,8.9,136,16,1,12,'#b09b79');
    box('fan-lot-terrace','Fan Lot terrace','platform',-73,1.8,128,39,3.6,12,'#a18b6d');
    for(const [i,[x,z]] of[[130,145],[177,190],[-70,238]].entries())
      box(`sailboat-hull-${i}`,'Boat hull','boat',x,.6,z,10,1.2,3,'#d5d6c1',.27,.58);
    for(let i=0;i<4;i++){
      const x=96+i*8,z=114+i%2*9;
      box(`cove-kayak-${i}`,'Cove kayak','boat',x,.23,z,3.4,.45,.7,['#bb6742','#e0bb5b','#708a52','#d3a16b'][i],.23,.52);
      sphere(`cove-kayaker-${i}`,'Kayaker','spectator',x,.7,z,.33,'#405865',.15,.45);
    }
  }
  return frozen(props);
}

function makeExteriorProps(park) {
  if(PARKS[park].stadium)return makeRealParkExterior(park);
  const props = [], neighborhood = ['maple', 'sandlot', 'schoolyard'].includes(park);
  const addBox = (id, label, kind, position, y, width, height, depth, color, restitution = .40, friction = .70) =>
    props.push(frozen({ id, label, kind, shape: 'box', ...position, y, width, height, depth, color, restitution, friction }));
  for (const [index, angle] of [-.49, .46].entries()) {
    const width = neighborhood ? 15 : 18, depth = neighborhood ? 10 : 11;
    const position = exteriorPosition(park, angle, neighborhood ? 10 : 12, width + 1, depth + 1);
    const height = neighborhood ? park === 'maple' ? 4.4 : park === 'sandlot' ? 7.4 : 8.2
      : Math.max(5.4, fenceHeight(angle, park) + 1.3);
    const label = neighborhood ? park === 'maple' ? 'Backyard shed' : park === 'sandlot' ? 'Warehouse' : 'School annex'
      : park === 'wrigley' ? 'Rooftop seats' : park === 'fenway' ? 'Outfield terrace' : 'Grandstand';
    const baseColor = neighborhood ? park === 'maple' ? '#a88c67' : park === 'sandlot' ? '#86664e' : '#9e6954'
      : park === 'wrigley' ? '#986c57' : '#425f55';
    addBox(`${park}-exterior-${index}`, label, 'building', position, height / 2, width, height, depth, baseColor, .35, .70);
    addBox(`${park}-roof-${index}`, `${label} roof`, 'roof', position, height + .20, width + 1, .40, depth + 1,
      neighborhood ? '#59665e' : '#68857b', .45, .72);
  }
  // A center-field terrace provides a broad, visible landing surface beyond the
  // scoreboards. Its three steps are the same volumes used for collision.
  const terrace = exteriorPosition(park, .08, 25, 23, 14);
  const terraceBase = neighborhood ? 1.0 : Math.max(2.0, fenceHeight(.08, park) + .5);
  for (let row = 0; row < 3; row++) {
    const h = terraceBase + row * .75;
    addBox(`${park}-terrace-${row}`, neighborhood ? 'Picnic terrace' : 'Outfield bleachers', 'bleachers',
      { x: terrace.x, z: terrace.z - 4 + row * 4 }, h / 2, 23, h, 4, neighborhood ? '#a18b68' : '#718d80', .35, .62);
  }
  // Tall, narrow signage occupies a separate lane rather than hiding a roof.
  const sign = exteriorPosition(park, -.21, 18, 11, .7), signHeight = Math.max(7, fenceHeight(-.21, park) + 4);
  addBox(`${park}-sign`, neighborhood ? 'Park sign' : 'Outfield sign', 'sign', sign, signHeight, 11, 3.6, .7,
    park === 'wrigley' ? '#344f3e' : '#31525e', .52, .78);
  for (const dx of [-4.5, 4.5]) addBox(`${park}-sign-post-${dx}`, 'Sign support', 'post',
    { x: sign.x + dx, z: sign.z }, (signHeight - 1.8) / 2, .24, signHeight - 1.8, .24, '#686659', .38, .70);
  if (neighborhood) for (const [index, angle] of [-.68, .67].entries()) {
    const position = exteriorPosition(park, angle, 15, 10, 10);
    addBox(`${park}-tree-trunk-${index}`, 'Tree trunk', 'trunk', position, 3.8, .72, 7.6, .72, '#786147', .27, .56);
    props.push(frozen({ id: `${park}-tree-${index}`, label: 'Tree canopy', kind: 'tree', shape: 'sphere',
      ...position, y: 8.1, radius: 4.5, color: '#4c7344', restitution: .16, friction: .39 }));
  }
  return frozen(props);
}

const EXTERIOR_PROPS = frozen(Object.fromEntries(PARK_IDS
  .map(park => [park, makeExteriorProps(park)])));
const FENCE_SURFACES = Object.fromEntries(PARK_IDS.map(park => [park, getWallSegments(park).map((wall, index) => ({
  origin: { x: (wall.a.x + wall.b.x) / 2, z: (wall.a.z + wall.b.z) / 2 }, normal: wall.normal,
  tangent: { x: (wall.b.x - wall.a.x) / wall.length, z: (wall.b.z - wall.a.z) / wall.length },
  prop: { id: `${park}-wall-${index}`, label: 'Outfield wall', kind: 'wall', shape: 'box',
    x: 0, y: wall.height / 2, z: WALL_THICKNESS / 2, width: wall.length, height: wall.height,
    depth: WALL_THICKNESS, restitution: .38, friction: .72 },
}))]));
function wallCoordinates(point, wall) {
  const x = point.x - wall.origin.x, z = point.z - wall.origin.z;
  return { x: x * wall.tangent.x + z * wall.tangent.z, y: point.y, z: x * wall.normal.x + z * wall.normal.z };
}

/** Geometry centers are world coordinates; boxes use full width/height/depth. */
export function getExteriorProps(park = 'harbor') { return EXTERIOR_PROPS[resolveParkId(park)]; }

export function beginHomeRun(state, batter, runs) {
  let identity = state.pitch?.id || state.nextPitchId || 1;
  for (const letter of String(batter.playerId || batter.name || batter.id || '')) identity = (Math.imul(identity, 31) + letter.charCodeAt(0)) >>> 0;
  const maxDistance = Math.max(state.play?.maxDistance || 0, Math.hypot(state.ball.x, state.ball.z));
  return {
    id: `${state.pitch?.id ?? state.nextPitchId}:${state.tick}`, pitchId: state.pitch?.id ?? null,
    startedAt: state.time, active: true, settledAt: null, landedAt: null,
    crossing: { x: state.ball.x, y: state.ball.y, z: state.ball.z }, maxDistance,
    distance: Math.round(maxDistance * 3.28084), carryDistance: null,
    impactCount: 0, lastImpact: null, restingOn: null,
    batter: JSON.parse(JSON.stringify(batter)), battingSide: state.battingSide, runs,
    celebrationAllowed: canCelebrateHomeRun(state.options), celebrationStyle: HOME_RUN_CELEBRATIONS[identity % HOME_RUN_CELEBRATIONS.length],
    celebrationDuration: 3.0,
  };
}

function boxImpact(from, to, prop, radius) {
  const half = { x: prop.width / 2 + radius, y: prop.height / 2 + radius, z: prop.depth / 2 + radius };
  let enter = -Infinity, leave = Infinity, normal = null;
  for (const axis of ['x', 'y', 'z']) {
    const offset = from[axis] - prop[axis], delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-10) { if (Math.abs(offset) > half[axis]) return null; continue; }
    let first = (-half[axis] - offset) / delta, last = (half[axis] - offset) / delta;
    let sign = -1;
    if (first > last) { [first, last] = [last, first]; sign = 1; }
    if (first > enter) { enter = first; normal = { x: 0, y: 0, z: 0, [axis]: sign }; }
    leave = Math.min(leave, last);
    if (enter > leave) return null;
  }
  // A separating ball is already outside the hit surface; no repeat collision.
  if (!normal || enter < -1e-8 || enter > 1 || leave < 0) return null;
  return { time: clamp(enter, 0, 1), normal, prop };
}

function sphereImpact(from, to, prop, radius) {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const m = { x: from.x - prop.x, y: from.y - prop.y, z: from.z - prop.z };
  const a = dot(d, d), b = 2 * dot(m, d), c = dot(m, m) - (prop.radius + radius) ** 2;
  if (a < 1e-12 || c < -1e-8) return null;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const time = (-b - Math.sqrt(discriminant)) / (2 * a);
  if (time < 0 || time > 1) return null;
  const normal = { x: m.x + d.x * time, y: m.y + d.y * time, z: m.z + d.z * time }, size = length(normal);
  return { time, normal: { x: normal.x / size, y: normal.y / size, z: normal.z / size }, prop };
}

/** Earliest sphere/box/ground contact, used by the live tail and its tests. */
export function homeRunCollision(from, to, park, radius = BALL_RADIUS) {
  let impact = null;
  if (to.y < radius && from.y >= radius && to.y < from.y) impact = {
    time: (from.y - radius) / (from.y - to.y), normal: { x: 0, y: 1, z: 0 },
    prop: { id: 'ground', label: 'Ground beyond the fence', kind: 'ground', restitution: .34, friction: .68 },
  };
  for (const prop of getExteriorProps(park)) {
    const hit = prop.shape === 'sphere' ? sphereImpact(from, to, prop, radius) : boxImpact(from, to, prop, radius);
    if (hit && (!impact || hit.time < impact.time)) impact = hit;
  }
  // A sign or roof may send the ball back toward the field. The original fence
  // remains a physical surface even though its baseball ruling is already final.
  for (const wall of FENCE_SURFACES[resolveParkId(park)]) {
    if (Math.min(from.y, to.y) > wall.prop.height + radius) continue;
    const hit = boxImpact(wallCoordinates(from, wall), wallCoordinates(to, wall), wall.prop, radius);
    if (hit && (!impact || hit.time < impact.time)) {
      const normal = hit.normal;
      hit.normal = { x: normal.x * wall.tangent.x + normal.z * wall.normal.x, y: normal.y,
        z: normal.x * wall.tangent.z + normal.z * wall.normal.z };
      impact = hit;
    }
  }
  return impact;
}

function supportAt(ball, homeRun, park) {
  if (ball.y <= BALL_RADIUS + EPSILON * 2 && Math.abs(ball.vy) < .45) return { id: 'ground', top: BALL_RADIUS };
  if (!homeRun.restingOn || Math.abs(ball.vy) >= .45) return null;
  const wall = FENCE_SURFACES[resolveParkId(park)].find(item => item.prop.id === homeRun.restingOn);
  const prop = wall?.prop || getExteriorProps(park).find(item => item.id === homeRun.restingOn);
  if (prop?.shape !== 'box') return null;
  const point = wall ? wallCoordinates(ball, wall) : ball;
  const top = prop.y + prop.height / 2 + BALL_RADIUS;
  return Math.abs(point.y - top) < EPSILON * 3 && Math.abs(point.x - prop.x) < prop.width / 2 + BALL_RADIUS &&
    Math.abs(point.z - prop.z) < prop.depth / 2 + BALL_RADIUS ? { id: prop.id, top } : null;
}

/** Advance one fixed step; returns only presentation impacts, never game calls. */
export function stepHomeRun(ball, homeRun, park, dt, now) {
  if (!homeRun?.active || !(dt > 0)) return [];
  const events = [], support = supportAt(ball, homeRun, park), speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (support) {
    const horizontal = Math.hypot(ball.vx, ball.vz), fraction = Math.max(0, horizontal - 4.8 * dt) / Math.max(1e-9, horizontal);
    ball.vx *= fraction; ball.vz *= fraction; ball.vy = 0; ball.y = support.top;
  } else {
    homeRun.restingOn = null;
    const drag = .0038 * speed;
    ball.vx -= ball.vx * drag * dt; ball.vz -= ball.vz * drag * dt;
    ball.vy -= (GRAVITY + ball.vy * drag) * dt;
  }
  let remaining = dt;
  for (let iteration = 0; iteration < 4 && remaining > 1e-6; iteration++) {
    const from = { x: ball.x, y: ball.y, z: ball.z };
    const to = { x: from.x + ball.vx * remaining, y: from.y + ball.vy * remaining, z: from.z + ball.vz * remaining };
    const hit = homeRunCollision(from, to, park);
    if (!hit) { Object.assign(ball, to); break; }
    ball.x = from.x + (to.x - from.x) * hit.time + hit.normal.x * EPSILON;
    ball.y = from.y + (to.y - from.y) * hit.time + hit.normal.y * EPSILON;
    ball.z = from.z + (to.z - from.z) * hit.time + hit.normal.z * EPSILON;
    const velocity = { x: ball.vx, y: ball.vy, z: ball.vz }, normalSpeed = dot(velocity, hit.normal);
    if (normalSpeed >= 0) { Object.assign(ball, to); break; }
    const rebound = -normalSpeed * hit.prop.restitution;
    for (const axis of ['x', 'y', 'z']) ball[`v${axis}`] = (velocity[axis] - hit.normal[axis] * normalSpeed) * hit.prop.friction + hit.normal[axis] * rebound;
    const impactAt = now - remaining + hit.time * remaining;
    if (hit.normal.y > .5) {
      if (homeRun.landedAt === null) homeRun.landedAt = impactAt;
      if (Math.abs(ball.vy) < .55) { ball.vy = 0; homeRun.restingOn = hit.prop.id; }
    }
    if (homeRun.carryDistance === null) homeRun.carryDistance = Math.round(Math.hypot(ball.x, ball.z) * 3.28084);
    if (-normalSpeed > .9) {
      homeRun.impactCount++;
      homeRun.lastImpact = { id: hit.prop.id, label: hit.prop.label, kind: hit.prop.kind,
        x: ball.x, y: ball.y, z: ball.z, time: impactAt, normal: hit.normal, speed: -normalSpeed };
      events.push({ ...homeRun.lastImpact });
    }
    ball.bounced = true;
    if (hit.prop.kind === 'ground') ball.groundBounced = true;
    remaining *= 1 - hit.time;
  }
  homeRun.maxDistance = Math.max(homeRun.maxDistance, Math.hypot(ball.x, ball.z));
  homeRun.distance = Math.round(homeRun.maxDistance * 3.28084);
  const resting = supportAt(ball, homeRun, park);
  if (resting && Math.hypot(ball.vx, ball.vy, ball.vz) < .35 || now - homeRun.startedAt >= HOME_RUN_MAX_DURATION) {
    homeRun.active = false; homeRun.settledAt = now;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
  }
  return events;
}
