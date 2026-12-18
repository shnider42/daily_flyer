import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, STEP, BALL_RADIUS, fieldRadius, fenceHeight } from '../public/engine.mjs';
import { beginHomeRun, canCelebrateHomeRun, getExteriorProps, getLegacyExteriorProps, getHomeRunCollisionProps, homeRunCollision, stepHomeRun, HOME_RUN_MAX_DURATION } from '../public/home-run.mjs';
import { PARKS, getWallSegments } from '../public/parks.mjs';
import { OnlineSession } from '../public/online.mjs';

const PARK_IDS = Object.keys(PARKS);
const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
function atFence({ park = 'harbor', angle = 0, occupied = [], mode = 'exhibition', walkoff = false } = {}) {
  const game = new BaseballGame({ park, mode, seed: 7143, humanSides: [0, 1], innings: 3 }), s = game.state;
  s.time = 5; s.tick = 600; s.phase = 'pitch';
  if (walkoff) { s.inning = 3; s.half = 'bottom'; s.battingSide = 1; s.score = [2, 2]; s.lineScore = [[0, 0, 2], [0, 0, 2]]; }
  s.bases = [1, 2, 3].map(base => occupied.includes(base) ? { id: base + 20, number: base, side: s.battingSide, speed: 6.8 } : null);
  s.pitch = { id: 1, type: 'fastball', mph: 94, quality: 1, target: { x: .04, y: 1.04, z: 0 },
    start: { x: -.32, y: 1.88, z: 18.44 }, breakX: .04, breakY: .06,
    duration: 1, releaseAt: 4, contactAt: 5, resolved: false, aiSwing: null };
  assert.equal(game.command({ type: 'swing', side: s.battingSide, time: 5, aim: { x: 0, y: 0 } }), true);
  assert.equal(s.play.fair, true);
  for (const f of s.fielders) Object.assign(f, { x: 0, prevX: 0, z: 15, prevZ: 15, speed: 0 });
  const radius = fieldRadius(angle, park), direction = { x: Math.sin(angle), z: Math.cos(angle) };
  Object.assign(s.ball, { x: direction.x * (radius - .1), z: direction.z * (radius - .1), y: fenceHeight(angle, park) + 6,
    vx: direction.x * 38, vz: direction.z * 38, vy: 2, visible: true, bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null });
  Object.assign(s.ball, { prevX: s.ball.x, prevY: s.ball.y, prevZ: s.ball.z });
  s.play.hitAt = s.time - 3; s.play.age = 3;
  s.play.landing = { x: direction.x * (radius + 30), z: direction.z * (radius + 30), time: 4 };
  return game;
}
function finishTail(game) {
  for (let i = 0; i < (HOME_RUN_MAX_DURATION + 1) / STEP && game.state.homeRun.active; i++) game.update(STEP);
  assert.equal(game.state.homeRun.active, false);
}
function flightFor(ball, park = 'harbor') {
  return beginHomeRun({ options: { mode: 'exhibition', park }, ball, tick: 0, time: 0, battingSide: 0, nextPitchId: 1 }, { name: 'Test Batter', id: 1 }, 1);
}

test('all parks score at the fence and preserve the outgoing velocity for the continued flight', () => {
  for (const park of PARK_IDS) {
    const game = atFence({ park }), s = game.state, initial = { ...s.ball }, drag = .0038 * Math.hypot(initial.vx, initial.vy, initial.vz);
    game.update(STEP);
    assert.equal(s.phase, 'result'); assert.equal(s.result.kind, 'homeRun'); assert.equal(s.score[0], 1);
    near(Math.hypot(s.ball.x, s.ball.z), fieldRadius(0, park), .001);
    near(s.ball.vx, initial.vx * (1 - drag * STEP)); near(s.ball.vz, initial.vz * (1 - drag * STEP));
    near(s.ball.vy, initial.vy - (9.81 + initial.vy * drag) * STEP);
    assert.equal(s.homeRun.active, true); assert.equal(s.homeRun.batter.playerId, s.play.batter.playerId);
    assert.notEqual(s.homeRun.batter.playerId, game.currentBatter.id, 'celebration identity must retain the scoring batter');
    const crossing = { ...s.ball };
    game.update(STEP);
    assert.ok(s.ball.z > crossing.z || s.homeRun.lastImpact, `${park} must continue its flight or visibly strike a nearby solid`);
    if (!s.homeRun.lastImpact) assert.ok(s.ball.vy < crossing.vy);
    assert.equal(s.phase, 'result'); assert.equal(s.result.kind, 'homeRun'); assert.equal(s.score[0], 1);
    near(s.ball.prevZ, crossing.z); assert.equal(s.ball.visible, true);
  }
});

test('the tail settles in bounded time without consuming RNG or awarding another hit, run or result', () => {
  for (const park of PARK_IDS) {
    const game = atFence({ park, occupied: [1, 2, 3] }); game.update(STEP);
    const s = game.state, rng = s.rng, score = [...s.score], hits = [...s.hits], batterIndex = [...s.batterIndex];
    finishTail(game);
    assert.equal(s.phase, 'result'); assert.deepEqual(s.score, score); assert.deepEqual(s.hits, hits);
    assert.deepEqual(s.batterIndex, batterIndex); assert.equal(s.rng, rng);
    assert.ok(s.homeRun.settledAt - s.homeRun.startedAt <= HOME_RUN_MAX_DURATION + STEP);
    assert.ok(s.homeRun.impactCount > 0, `${park} flight should reach a physical surface`);
    assert.ok(s.ball.y >= BALL_RADIUS); assert.equal(Math.hypot(s.ball.vx, s.ball.vy, s.ball.vz), 0);
    const events = game.drainEvents();
    assert.equal(events.filter(event => event.type === 'hit' && event.homeRun).length, 1);
    assert.equal(events.filter(event => event.type === 'result').length, 1);
    assert.ok(events.some(event => event.type === 'home-run-impact'));
    const position = { x: s.ball.x, y: s.ball.y, z: s.ball.z };
    game.update(.25); assert.deepEqual({ x: s.ball.x, y: s.ball.y, z: s.ball.z }, position);
  }
});

test('every shared exterior collider is immutable, finite and outside the playing field', () => {
  for (const park of PARK_IDS) {
    const props = getExteriorProps(park);
    assert.equal(Object.isFrozen(props), true); assert.ok(props.length >= 10);
    assert.equal(new Set(props.map(prop => prop.id)).size, props.length);
    for (const prop of props) {
      assert.equal(Object.isFrozen(prop), true);
      for (const key of ['x', 'y', 'z', 'restitution', 'friction']) assert.equal(Number.isFinite(prop[key]), true, `${prop.id}.${key}`);
      const width = prop.width ?? prop.radius * 2, depth = prop.depth ?? prop.radius * 2;
      for (const sx of [-.5, -.25, 0, .25, .5]) for (const sz of [-.5, -.25, 0, .25, .5]) {
        const x = prop.x + sx * width, z = prop.z + sz * depth;
        assert.ok(Math.hypot(x, z) > fieldRadius(Math.atan2(x, z), park), `${prop.id} cannot overlap the playable field`);
      }
      assert.match(prop.color, /^#[0-9a-f]{6}$/i);
    }
  }
});

test('a falling ball strikes the drawn rooftop surface and loses energy on the rebound', () => {
  for (const park of PARK_IDS) {
    const roof = getExteriorProps(park).find(prop => prop.kind === 'roof'), top = roof.y + roof.height / 2;
    const ball = { x: roof.x, y: top + .1, z: roof.z, vx: 0, vy: -12, vz: 0 }, flight = flightFor(ball, park);
    const events = stepHomeRun(ball, flight, park, STEP, STEP);
    assert.equal(events.length, 1); assert.equal(events[0].id, roof.id);
    assert.deepEqual(events[0].normal, { x: 0, y: 1, z: 0 });
    assert.ok(ball.y >= top + BALL_RADIUS); assert.ok(ball.vy > 0 && ball.vy < 12);
    assert.ok(flight.landedAt > 0 && flight.landedAt < STEP);
  }
});

test('swept collision catches a thin scoreboard even when both sampled endpoints miss it', () => {
  const sign = getExteriorProps('harbor').find(prop => prop.kind === 'sign');
  const y = sign.y + sign.height * .4; // Clear the newly physical seat rows in front.
  const hit = homeRunCollision({ x: sign.x, y, z: sign.z - 8 }, { x: sign.x, y, z: sign.z + 8 }, 'harbor');
  assert.equal(hit.prop.id, sign.id); assert.ok(hit.time > 0 && hit.time < 1);
  assert.deepEqual(hit.normal, { x: 0, y: 0, z: -1 });
  const ball = { x: sign.x, y, z: sign.z - 1, vx: 0, vy: 0, vz: 220 }, flight = flightFor(ball);
  stepHomeRun(ball, flight, 'harbor', STEP, STEP);
  assert.ok(ball.vz < 0); assert.ok(ball.z < sign.z - sign.depth / 2);
  assert.equal(flight.lastImpact.kind, 'sign');
});

test('new park scoreboards use their exact metadata box as a physical impact surface',()=>{
  for(const id of['shea','yankee','pnc','oracle','cascade','mesa','tidewater']){
    const board=PARKS[id].stadium.board,prop=getExteriorProps(id).find(p=>p.kind==='scoreboard');
    for(const key of['x','y','z','width','height','depth'])assert.equal(prop[key],board[key]);
    const hit=homeRunCollision({x:board.x,y:board.y,z:board.z-4},{x:board.x,y:board.y,z:board.z+4},id);
    assert.equal(hit.prop.id,prop.id);assert.deepEqual(hit.normal,{x:0,y:0,z:-1});
    const ball={x:board.x,y:board.y,z:board.z-1,vx:0,vy:0,vz:180},flight=flightFor(ball,id);
    stepHomeRun(ball,flight,id,STEP,STEP);
    assert(ball.vz<0);assert.equal(flight.lastImpact.id,prop.id);
  }
});

test('new stadium canopies and the wave sculpture use their visible polygon faces for ball contact',()=>{
  for(const [park,name] of[['cascade','open-canopy-roof-1-0'],['mesa','copper-canopy-roof-0'],['tidewater','wave-crest-3']]){
    const id=`${park}-${name}`,surface=getHomeRunCollisionProps(park).find(p=>p.id===id);
    assert(surface&&surface.shape==='polygon');
    const center={x:0,y:0,z:0};for(const p of surface.points)for(const axis of['x','y','z'])center[axis]+=p[axis]/surface.points.length;
    const before=Object.fromEntries(['x','y','z'].map(axis=>[axis,center[axis]+surface.normal[axis]*.5]));
    const after=Object.fromEntries(['x','y','z'].map(axis=>[axis,center[axis]-surface.normal[axis]*.5]));
    const hit=homeRunCollision(before,after,park);
    assert.equal(hit?.prop.id,id);assert(hit.time>0&&hit.time<1);
    near(Math.hypot(hit.normal.x,hit.normal.y,hit.normal.z),1);
  }
  const deck=getHomeRunCollisionProps('cascade').find(p=>p.id==='cascade-rail-viaduct-deck');
  const hit=homeRunCollision({x:120,y:deck.y+1,z:deck.z},{x:120,y:deck.y,z:deck.z},'cascade');
  assert.equal(hit?.prop.id,deck.id);assert.equal(hit.normal.y,1);
});

test('Shea apple and Oracle glove, bottle and cove boats are tangible post-fence targets',()=>{
  for(const [id,name] of[['shea','home-run-apple'],['oracle','fan-glove-tip-1'],['oracle','fan-bottle-cap'],['oracle','cove-kayak-0']]){
    const prop=getExteriorProps(id).find(p=>p.id===`${id}-${name}`),top=prop.y+(prop.radius||prop.height/2);
    const hit=homeRunCollision({x:prop.x,y:top+.2,z:prop.z},{x:prop.x,y:top-.1,z:prop.z},id);
    assert.equal(hit.prop.id,prop.id);assert(hit.normal.y>.99);
  }
  for(const [landmark,foundation,plinth] of[
    ['fan-glove-palm','fan-glove-foundation','fan-glove-plinth'],
    ['fan-bottle-body-0','fan-bottle-foundation','fan-bottle-plinth'],
  ]){
    const props=getExteriorProps('oracle'),find=name=>props.find(p=>p.id===`oracle-${name}`);
    const figure=find(landmark),base=find(foundation),cap=find(plinth);
    assert.equal(base.y-base.height/2,0);
    assert(base.y+base.height/2>=cap.y-cap.height/2-1e-8);
    assert(cap.y+cap.height/2>=figure.y-figure.radius,'landmark must be supported by its visible terrace');
  }
});

test('tree canopy uses its visible sphere and a softer rebound than a hard rooftop', () => {
  const tree = getExteriorProps('maple').find(prop => prop.kind === 'tree');
  const ball = { x: tree.x, y: tree.y + tree.radius + .1, z: tree.z, vx: 0, vy: -12, vz: 0 }, flight = flightFor(ball, 'maple');
  stepHomeRun(ball, flight, 'maple', STEP, STEP);
  assert.equal(flight.lastImpact.id, tree.id); assert.ok(ball.vy > 0 && ball.vy < 3);
  const miss = homeRunCollision({ x: tree.x + tree.radius + 1, y: tree.y + tree.radius + 2, z: tree.z },
    { x: tree.x + tree.radius + 1, y: tree.y + tree.radius - 2, z: tree.z }, 'maple');
  assert.equal(miss, null, 'there must not be a rectangular invisible box around the canopy');
});

test('a rebound returning toward the field strikes the back of the visible fence in every park', () => {
  for (const park of PARK_IDS) {
    const walls = getWallSegments(park), wall = walls[Math.floor(walls.length / 2)], n = wall.normal;
    const middle = { x: (wall.a.x + wall.b.x) / 2, z: (wall.a.z + wall.b.z) / 2 };
    const ball = { x: middle.x + n.x * .8, y: .6, z: middle.z + n.z * .8, vx: -n.x * 40, vy: 0, vz: -n.z * 40 };
    const flight = flightFor(ball, park);
    stepHomeRun(ball, flight, park, STEP, STEP);
    assert.equal(flight.lastImpact.kind, 'wall'); assert.ok(ball.vx * n.x + ball.vz * n.z > 0);
    assert.ok((ball.x - middle.x) * n.x + (ball.z - middle.z) * n.z >= .6 + BALL_RADIUS);
  }
});

test('low roof bounces settle on the roof without sinking through it or jittering indefinitely', () => {
  const roof = getExteriorProps('maple').find(prop => prop.kind === 'roof'), top = roof.y + roof.height / 2;
  const ball = { x: roof.x, y: top + .08, z: roof.z, vx: 0, vy: -.8, vz: 0 }, flight = flightFor(ball, 'maple');
  for (let tick = 1; tick < 600 && flight.active; tick++) stepHomeRun(ball, flight, 'maple', STEP, tick * STEP);
  assert.equal(flight.active, false); assert.equal(flight.restingOn, roof.id);
  near(ball.y, top + BALL_RADIUS, .005); assert.ok(flight.settledAt < 2);
});

test('a walkoff grand slam scores every runner immediately and next can explicitly skip the tail', () => {
  const game = atFence({ walkoff: true, occupied: [1, 2, 3] }); game.update(STEP);
  assert.deepEqual(game.state.score, [2, 6]); assert.deepEqual(game.state.bases, [null, null, null]);
  assert.equal(game.state.homeRun.runs, 4); assert.equal(game.state.homeRun.active, true);
  assert.equal(game.state.pending, 'final'); assert.equal(game.state.phase, 'result');
  assert.equal(game.command({ type: 'next' }), true);
  assert.equal(game.state.homeRun, null); assert.equal(game.state.phase, 'final'); assert.equal(game.state.result.winner, 1);
  const ordinary = atFence(); ordinary.update(STEP); ordinary.command({ type: 'next' });
  assert.equal(ordinary.state.homeRun, null); assert.equal(ordinary.state.phase, 'ready'); assert.equal(ordinary.state.ball.visible, false);
});

test('practice keeps the physical flight and its hit statistics but never celebrates or scores', () => {
  const game = atFence({ mode: 'practice', occupied: [1, 2, 3] }); game.update(STEP);
  assert.equal(game.state.homeRun.active, true); assert.equal(game.state.homeRun.celebrationAllowed, false);
  const wallDistance = game.state.practice.bestDistance;
  finishTail(game);
  assert.deepEqual(game.state.score, [0, 0]); assert.equal(game.state.practice.hits, 1); assert.equal(game.state.practice.homeRuns, 1);
  assert.ok(game.state.practice.bestDistance > wallDistance);
  assert.equal(Math.round(game.state.practice.bestDistance * 3.28084), game.state.homeRun.carryDistance);
  assert.equal(game.state.homeRun.celebrationAllowed, false);
  for (const mode of ['practice', 'derby', 'homeRunDerby', 'home-run-derby', undefined]) assert.equal(canCelebrateHomeRun({ mode }), false);
  assert.equal(canCelebrateHomeRun({ mode: 'exhibition' }), true);
});

test('restoring midflight replays the same physical tail and preserves compact snapshots', () => {
  const original = atFence({ park: 'sandlot', angle: -.49 }); original.update(STEP); original.update(.25);
  const restored = new BaseballGame().restore(original.snapshot());
  while (original.state.homeRun.active) { original.update(STEP); restored.update(STEP); }
  assert.deepEqual(restored.snapshot(), original.snapshot());
  assert.ok(JSON.stringify(original.state.homeRun).length < 2200, 'metadata must not retain a growing per-tick trajectory');
  assert.notEqual(original.state.homeRun.batter, original.state.play.batter);
  const legacy = new BaseballGame().snapshot(); delete legacy.state.homeRun;
  assert.equal(new BaseballGame().restore(legacy).state.homeRun, null);
});

test('online prediction cannot create an early home run or publish duplicate exterior impacts', () => {
  const park = 'fenway', angle = -.49, game = atFence({ park, angle });
  Object.assign(game.state.ball, { y: fenceHeight(angle, park) + 5, vx: Math.sin(angle) * 35, vz: Math.cos(angle) * 35, vy: -8 });
  const announcements = [], session = new OnlineSession({ storageEnabled: false, onEvent: event => announcements.push(event) });
  session.side = 0; session.generation = 'home-run-test'; session.code = 'HRTEST'; session._closed = false; session.connected = true;
  const packet = (revision, events = []) => ({ room: { generation: session.generation, status: 'playing', readySides: [] },
    snapshot: game.snapshot(), revision, ack: 0, sentAt: Date.now(), events, eventCursor: events.at(-1)?.eventId || 0 });
  session._packet(packet(1));
  session._predict(.2);
  assert.equal(session.game.state.phase, 'live'); assert.equal(session.game.state.homeRun, null);
  assert.deepEqual(session.game.state.score, [0, 0]); assert.equal(session.game.state.result, null);
  assert.equal(session.game.drainEvents().length, 0);

  game.update(STEP); game.drainEvents(); session._packet(packet(2));
  const crossing = { ...session.game.state.ball }, score = [...game.state.score], rng = game.state.rng;
  session._predict(.2);
  assert.ok(Math.hypot(session.game.state.ball.x, session.game.state.ball.z) > Math.hypot(crossing.x, crossing.z));
  assert.deepEqual(session.game.state.score, score); assert.equal(session.game.state.rng, rng);
  assert.equal(session.game.drainEvents().length, 0);

  game.update(.2); session._packet(packet(3)); session._predict(.2);
  assert.equal(session.game.state.homeRun.lastImpact.kind, 'roof');
  assert.equal(game.state.homeRun.lastImpact, null, 'the local display may extrapolate a surface contact');
  assert.equal(session.game.drainEvents().length, 0); assert.equal(announcements.length, 0);
  game.update(.2);
  const events = game.drainEvents().map((event, index) => ({ ...event, eventId: index + 1 })), official = packet(4, events);
  session._packet(official);
  assert.deepEqual(session.game.state.homeRun, game.state.homeRun); assert.deepEqual(session.game.state.score, score);
  assert.equal(session.game.drainEvents().filter(event => event.type === 'home-run-impact').length, 1);
  session._packet(official);
  assert.equal(session.game.drainEvents().length, 0);
  assert.equal(announcements.filter(event => event.type === 'home-run-impact').length, 1);
});

test('legacy warehouse, school and house solids now stop long balls at the visible structure', () => {
  for (const [park, id, xOffset] of [
    ['sandlot', 'warehouse', 0], ['schoolyard', 'school', 18], ['maple', 'house-2', 4],
    ['fenway', 'lansdowne-1', 0], ['wrigley', 'rooftop-1-3', 0],
  ]) {
    const prop = getLegacyExteriorProps(park).find(p => p.id === `${park}-legacy-${id}`);
    assert(prop, `${park} missing the shared visible solid`);
    const from = { x: prop.x + xOffset, y: prop.y, z: prop.z - prop.depth / 2 - .4 };
    const to = { ...from, z: from.z + .8 };
    const hit = homeRunCollision(from, to, park);
    assert(hit, `${prop.id} must no longer let a ball pass through its front`);
    assert(hit.time >= 0 && hit.time <= 1);
    assert(hit.normal.z < -.95, `${hit.prop.id} should face the ball`);
  }
});

test('a sloping house roof uses its actual polygon rather than a large invisible roof box', () => {
  const roof = getHomeRunCollisionProps('maple').find(p => p.id === 'maple-house-roof-2-left');
  assert.equal(roof.shape, 'polygon');
  const center = { x: 0, y: 0, z: 0 };
  for (const point of roof.points) for (const axis of ['x', 'y', 'z']) center[axis] += point[axis] / roof.points.length;
  const from = { ...center, y: center.y + .25 }, to = { ...center, y: center.y - .25 };
  const hit = homeRunCollision(from, to, 'maple');
  assert.equal(hit.prop.id, roof.id); assert(hit.normal.y > .8 && Math.abs(hit.normal.x) > .1);
  const ball = { ...from, vx: 0, vy: -18, vz: 0 }, flight = flightFor(ball, 'maple');
  stepHomeRun(ball, flight, 'maple', 1 / 30, 1 / 30);
  assert.equal(flight.lastImpact.id, roof.id);
  assert(Math.abs(ball.vx) > 1, 'the roof slope redirects the bounce sideways');
});

test('a ball slightly embedded in a visible roof rebounds instead of tunneling through', () => {
  const roof = getExteriorProps('maple').find(p => p.kind === 'roof'), top = roof.y + roof.height / 2;
  const ball = { x: roof.x, y: top + BALL_RADIUS - .002, z: roof.z, vx: 0, vy: -12, vz: 0 };
  const flight = flightFor(ball, 'maple');
  stepHomeRun(ball, flight, 'maple', STEP, STEP);
  assert.equal(flight.lastImpact.id, roof.id);
  assert(ball.y > top + BALL_RADIUS && ball.vy > 0);
  const leaving = homeRunCollision({ x: roof.x, y: top + BALL_RADIUS - .002, z: roof.z },
    { x: roof.x, y: top + .3, z: roof.z }, 'maple');
  assert(!leaving || leaving.prop.id !== roof.id, 'an outward ball must be allowed to separate');
});

test('legacy tree crowns match their ellipsoid height and remain softer than masonry', () => {
  const tree = getLegacyExteriorProps('maple').find(p => p.id === 'maple-legacy-yard-tree-1-crown-0');
  assert.equal(tree.shape, 'ellipsoid');
  const top = tree.y + tree.radiusY;
  const from = { x: tree.x, y: top + .2, z: tree.z }, to = { ...from, y: top - .15 };
  const hit = homeRunCollision(from, to, 'maple');
  assert(hit && hit.prop.kind === 'tree'); assert(hit.normal.y > .5);
  assert(hit.prop.restitution < .25);
});

test('post-fence collision candidates are cached and never include quality-dependent hidden trim', () => {
  for (const park of PARK_IDS) {
    const props = getHomeRunCollisionProps(park);
    assert.equal(getHomeRunCollisionProps(park), props);
    assert(Object.isFrozen(props));
    assert(props.length < 850, 'collision work must stay bounded per park');
    for (const prop of props) {
      assert(Object.isFrozen(prop));
      assert(!prop.detail && !prop.surfaceOf, `${prop.id} should not create an invisible optional collider`);
      for (const [low, high] of Object.values(prop.bounds)) assert(Number.isFinite(low) && Number.isFinite(high) && low <= high);
    }
  }
});

test('home runs land on the shared outfield seat treads rather than dropping through the grandstand', () => {
  for (const park of ['harbor', 'fenway', 'wrigley']) {
    const tread = getHomeRunCollisionProps(park).find(p => p.id === `${park}-outfield-stand-45-0-tread`);
    assert(tread && tread.shape === 'polygon');
    const center = { x: 0, y: 0, z: 0 };
    for (const point of tread.points) for (const axis of ['x', 'y', 'z']) center[axis] += point[axis] / 4;
    const from = { ...center, y: center.y + .3 }, to = { ...center, y: center.y - .2 };
    const collision = homeRunCollision(from, to, park);
    assert.equal(collision.prop.id, tread.id); assert(collision.normal.y > .999);
    const ball = { ...from, vx: 0, vy: -15, vz: 0 }, tail = flightFor(ball, park);
    stepHomeRun(ball, tail, park, 1 / 30, 1 / 30);
    assert.equal(tail.lastImpact.id, tread.id); assert(ball.vy > 0);
    assert(ball.y > center.y + BALL_RADIUS);
  }
});
