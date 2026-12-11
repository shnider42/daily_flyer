import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, isWalkable } from '../public/combat.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const canvas = () => ({
  width: 1000, height: 650, clientWidth: 1000, clientHeight: 650,
  getContext: () => ({}),
  getBoundingClientRect: () => ({ width: 1000, height: 650 }),
});

function fixture(callbacks = {}) {
  const game = new CombatGame(canvas(), callbacks);
  game.start({
    id: 'squad-behavior', seed: 7, enemyCount: 0,
    tasks: [{ kind: 'extract', label: 'Leave the test sector', x: 1500, y: 300, duration: 1 }],
  });
  game.world.obstacles = [];
  game.world.enemies = [];
  return game;
}

function advance(game, seconds, input = {}) {
  for (let tick = 0; tick < Math.ceil(seconds / .05); tick++) game.update(.05, input);
}

function assertSpacing(game, minimumLeaderGap = 80) {
  for (const ally of game.squad) {
    assert.ok(distance(ally, game.player) > minimumLeaderGap,
      `${ally.name} is crowding the player at ${distance(ally, game.player).toFixed(1)} pixels`);
    assert.ok(distance(ally, game.player) < 260,
      `${ally.name} did not catch up: ${distance(ally, game.player).toFixed(1)} pixels away`);
  }
  assert.ok(distance(game.squad[0], game.squad[1]) > 65,
    'the two squadmates should spread into separate positions');
}

test('looking around with mouse or touch does not rotate the squad formation', () => {
  const touch = fixture(), mouse = fixture();
  for (const game of [touch, mouse]) {
    Object.assign(game.player, { x: 600, y: 600 });
    game.squad.forEach((ally, i) => Object.assign(ally, { x: 580, y: 585 + i * 30 }));
  }
  let widestWatchAngle = 0;
  for (let tick = 0; tick < 200; tick++) {
    const movement = tick < 60 ? { moveX: 1, moveY: 0 } : {};
    touch.update(.05, { ...movement, aimActive: true, aimAngle: tick * .23 });
    mouse.update(.05, {
      ...movement, aimActive: true,
      aimX: .1 + (tick % 17) / 20,
      aimY: .1 + ((tick * 7) % 17) / 20,
    });
    if (tick > 100) widestWatchAngle = Math.max(widestWatchAngle,
      angleGap(touch.squad[0].angle, touch.squad[1].angle));
  }
  touch.squad.forEach((ally, i) => {
    assert.ok(distance(ally, mouse.squad[i]) < 1,
      'the same movement should produce the same formation despite different aim input');
    assert.ok(angleGap(ally.angle, mouse.squad[i].angle) < .03,
      'idle observation should not copy the player’s aim direction');
  });
  assert.ok(widestWatchAngle > .5, 'idle squadmates should watch distinct sectors');
  assertSpacing(touch);
});

test('squad can file around a narrow corner and spread out after the exit', () => {
  const game = fixture();
  // An 80-pixel lane turns north between two blocks, then opens into clear ground.
  game.world.obstacles = [
    { x: 40, y: 650, w: 670, h: 180, opaque: true },
    { x: 40, y: 910, w: 1120, h: 110, opaque: true },
    { x: 790, y: 650, w: 370, h: 180, opaque: true },
  ];
  Object.assign(game.player, { x: 150, y: 870 });
  game.squad.forEach((ally, i) => Object.assign(ally, { x: 95 - i * 50, y: 870 }));
  const step = input => {
    const previous = game.squad.map(ally => ({ x: ally.x, y: ally.y }));
    game.update(.05, input);
    game.squad.forEach((ally, i) => {
      assert.ok(isWalkable(game.world, ally.x, ally.y, ally.r),
        `${ally.name} entered an obstacle while rounding the corner`);
      assert.ok(distance(ally, previous[i]) < 32, 'catch-up must not teleport a squadmate');
    });
  };
  for (const waypoint of [{ x: 750, y: 870 }, { x: 750, y: 470 }]) {
    for (let tick = 0; tick < 300 && distance(game.player, waypoint) > 3; tick++) {
      const dx = waypoint.x - game.player.x, dy = waypoint.y - game.player.y;
      const d = Math.hypot(dx, dy), strength = Math.min(1, d / 6.25);
      step({ moveX: dx / d * strength, moveY: dy / d * strength });
    }
    assert.ok(distance(game.player, waypoint) <= 3, 'leader could not traverse the fixture');
  }
  for (let tick = 0; tick < 200; tick++) step({});
  assert.ok(game.squad.every(ally => ally.y < 635), 'both squadmates must leave the narrow passage');
  assertSpacing(game, 70);
});

test('hold preserves the squad position and regroup resumes following', () => {
  const game = fixture();
  Object.assign(game.player, { x: 500, y: 550 });
  advance(game, 2, { moveX: 1 });
  advance(game, 5);
  game.update(.05, { hold: true });
  const held = game.squad.map(ally => ({ x: ally.x, y: ally.y }));
  advance(game, 2, { moveX: 1 });
  advance(game, 1);
  game.squad.forEach((ally, i) => assert.ok(distance(ally, held[i]) < 15,
    'a held squadmate should not follow the departing player'));
  game.update(.05, { regroup: true });
  advance(game, 8);
  assertSpacing(game);
  assert.ok(game.squad.some((ally, i) => distance(ally, held[i]) > 100),
    'regroup should move the squad away from the old hold position');
});

test('allies turn toward a visible threat before firing and obey ceasefire', () => {
  const shots = [];
  const game = fixture({ onSound: kind => { if (kind === 'shot') shots.push(kind); } });
  Object.assign(game.player, { x: 800, y: 550 });
  Object.assign(game.squad[0], { x: 500, y: 550 });
  game.squad[1].health = 0;
  game.update(.05, { hold: true });
  const ally = game.squad[0];
  Object.assign(ally, { angle: Math.PI, cooldown: 0 });
  const enemy = {
    id: 'nearby-threat', x: 650, y: 550, home: { x: 650, y: 550 },
    r: 12, health: 1000, angle: 0, cooldown: 1e6, reload: 0, ammo: 6,
    alert: 0, seen: false, path: [], pathAge: 0, suppression: 0,
    side: 'enemy', step: 0, down: false,
  };
  game.world.enemies = [enemy];
  game.update(.05, {});
  assert.equal(shots.length, 0, 'an ally must not fire backwards before its rifle turns');
  assert.equal(enemy.health, 1000);
  advance(game, 3);
  assert.ok(shots.length > 0, 'the ally should acquire and engage its own visible threat');
  assert.ok(enemy.health < 1000, 'aimed squad fire should reach the target');
  game.mission.ceasefireAt = game.time + .025;
  game.update(.05, {});
  const shotsAtCeasefire = shots.length, healthAtCeasefire = enemy.health;
  advance(game, 4);
  assert.equal(game.ceasefire, true);
  assert.equal(shots.length, shotsAtCeasefire, 'a nearby threat cannot override the ceasefire');
  assert.equal(enemy.health, healthAtCeasefire);
});

test('a revived squadmate separates when the player is standing on the casualty', () => {
  const game = fixture();
  Object.assign(game.player, { x: 700, y: 600 });
  Object.assign(game.squad[0], { x: 700, y: 600, health: 0, down: true });
  Object.assign(game.squad[1], { x: 520, y: 700 });
  advance(game, 2.5, { interact: true });
  assert.ok(game.squad[0].health > 0, 'the nearby casualty should revive');
  advance(game, 5);
  assert.ok(distance(game.squad[0], game.player) > 50,
    'a revived squadmate must resolve exact overlap instead of remaining inside the player');
  assert.ok(isWalkable(game.world, game.squad[0].x, game.squad[0].y, game.squad[0].r));
});

test('slow analog walking keeps companions moving smoothly with useful spacing', () => {
  const positions=[];
  for(const hz of [30,120]){
    const game=fixture();Object.assign(game.player,{x:600,y:600});game.squadBehavior.reset();
    for(let tick=0;tick<hz*7;tick++){
      const previous=game.squad.map(ally=>({x:ally.x,y:ally.y}));
      game.update(1/hz,{moveX:.25});
      if(tick>hz*3)game.squad.forEach((ally,i)=>{
        const speed=distance(ally,previous[i])*hz;
        assert.ok(speed>20&&speed<45,`${ally.name} stuttered or sprinted at ${speed.toFixed(2)} while the leader walked at 31.25`);
      });
    }
    assertSpacing(game);positions.push(game.squad.map(ally=>({x:ally.x,y:ally.y})));
  }
  positions[0].forEach((ally,i)=>assert.ok(distance(ally,positions[1][i])<2,'low and high frame rates should produce the same broad formation'));
});

test('nearby formation slots across a wall are not treated as reached', () => {
  const game=fixture(),ally=game.squad[0],goal={x:626,y:600};
  game.world.obstacles=[{x:611,y:560,w:4,h:80,opaque:true}];
  Object.assign(ally,{x:600,y:600,r:10,following:false,path:[],pathAge:0});
  assert.ok(isWalkable(game.world,ally.x,ally.y,ally.r));
  assert.ok(isWalkable(game.world,goal.x,goal.y,ally.r));
  const previous={x:ally.x,y:ally.y};
  game.squadBehavior.navigate(ally,goal,125,.05);
  assert.equal(ally.following,true,'a short geometric distance cannot substitute for a reachable route');
  assert.ok(distance(ally,previous)>0,'the companion should start routing toward the opening');
});

test('personal spacing preserves a clear route past a doorway jamb', () => {
  const game=fixture(),ally=game.squad[0];
  game.world.obstacles=[{x:720,y:600,w:100,h:100,opaque:true}];
  Object.assign(ally,{x:706,y:718,r:12,following:true,path:[{x:706,y:580}]});
  Object.assign(game.player,{x:690,y:718});game.squad[1].health=0;
  assert.equal(game.squadBehavior.clearSegment(ally,ally.path[0],ally.r),true);
  game.squadBehavior.separate(ally,0,.05);
  assert.equal(game.squadBehavior.clearSegment(ally,ally.path[0],ally.r),true,
    'spacing must not move the companion behind the corner after navigation has cleared it');
  assert.ok(isWalkable(game.world,ally.x,ally.y,ally.r));
});
