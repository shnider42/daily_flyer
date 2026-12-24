import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3} from 'three';
import {fresh, loadGarden, dayOf, tend, care, growth, raceFor, raceStep,
  cheer, results, award, length} from './logic.js';
import {makePet, makeEgg} from './pets.js';
import * as props from './props.js';

function hatched() {
  const garden = fresh();
  for (const pet of garden.pets) pet.born = true;
  return garden;
}

// Use one pace for every lane to isolate training and cheering from luck.
const race = (garden, index = 0) => raceFor(garden, index, () => .5);
const player = r => r.rows[1];
function finish(r, fps = 60) {
  // Bound the loop so a stalled racer causes a failure rather than a hanging test.
  for (let frame = 0; !r.done && frame < 45*fps; frame++) raceStep(r, 1/fps);
  assert.ok(r.done, 'all four racers should finish in 45 seconds');
  for (const lane of r.rows) {
    assert.equal(lane.dist, length);
    assert.ok(lane.finish > 0 && lane.finish <= r.time);
  }
  return results(r);
}

test('the two eggs are independent and cannot consume food or train before hatching', () => {
  const g = loadGarden(null);
  assert.deepEqual(g.pets.map(p => p.born), [false, false]);
  for (const action of ['pet', 'feed', 'ride', 'fetch', 'swim']) {
    assert.equal(care(g, 1, action), false);
  }
  assert.deepEqual(g, fresh());
  g.pets[0].born = true;
  assert.equal(care(g, 0, 'fetch'), true);
  assert.deepEqual(g.pets[1], fresh().pets[1]);
  assert.equal(fresh().pets[0].born, false);
});

test('feeding consumes one berry only when the pet can eat', () => {
  const g = hatched(), p = g.pets[1];
  g.berries = 1;
  p.food = 90;
  const bond = p.bond;
  assert.ok(care(g, 1, 'feed'));
  assert.equal(g.berries, 0);
  assert.equal(p.food, 100);
  assert.ok(p.bond > bond);
  g.berries = 1;
  assert.equal(care(g, 1, 'feed'), false);
  assert.equal(g.berries, 1);
  g.berries = 0;
  p.food = 5;
  assert.equal(care(g, 1, 'feed'), false);
  assert.equal(p.food, 5);
});

test('garden time replenishes fruit, advances the day, and only affects hatched pets', () => {
  const g = fresh(), [fox, egg] = g.pets;
  fox.born = true;
  const berries = g.berries, food = fox.food;
  tend(g, g.nextFruit - .25);
  assert.equal(g.berries, berries);
  tend(g, .25);
  assert.equal(g.berries, berries + 1);
  assert.ok(fox.food < food);
  assert.equal(egg.food, food);
  g.elapsed = 479;
  g.berries = 20;
  assert.equal(dayOf(g), 1);
  tend(g, 1);
  assert.equal(dayOf(g), 2);
  assert.equal(g.berries, 20);
});

test('favorite activities train different skills and care stays bounded', () => {
  const g = hatched(), [fox, bun] = g.pets;
  const previous = structuredClone(g.pets);
  for (let i=0; i<2; i++) {
    for (const key of ['ride', 'fetch', 'swim']) assert.ok(care(g, i, key));
    const p = g.pets[i];
    assert.equal(p.rides, 1);
    assert.equal(p.plays, 1);
    assert.ok(growth(p) > growth(previous[i]));
    assert.ok(p.food < previous[i].food);
  }
  assert.ok(fox.run - previous[0].run > bun.run - previous[1].run);
  assert.ok(bun.swim - previous[1].swim > fox.swim - previous[0].swim);
  for (let i=0; i<30; i++) {
    care(g, 0, 'pet');
    care(g, 0, 'fetch');
    care(g, 0, 'swim');
  }
  assert.equal(growth(fox), 1);
  assert.deepEqual([fox.run, fox.swim, fox.bond, fox.food], [100,100,100,0]);
});

test('a spill is remembered and fear can fade naturally or through a cuddle', () => {
  const g = hatched(), p = g.pets[0];
  care(g, 0, 'spill');
  const memory = p.memory, fear = p.fear;
  assert.ok(memory && fear > 0);
  tend(g, 1);
  assert.ok(p.fear > 0 && p.fear < fear);
  care(g, 0, 'pet');
  assert.equal(p.fear, 0);
  assert.notEqual(p.memory, memory);
  care(g, 0, 'spill');
  tend(g, p.fear + 1);
  assert.equal(p.fear, 0);
});

test('the selected pet gets lane two, with a guest until the other egg hatches', () => {
  const g = fresh();
  g.pets[1].born = true;
  const solo = race(g, 1);
  assert.equal(player(solo).id, 1);
  assert.equal(solo.rows.length, 4);
  assert.ok(!solo.rows.some(a => a.name === g.pets[0].name));
  g.pets[0].born = true;
  const pair = race(g, 1);
  assert.equal(pair.rows[2].name, g.pets[0].name);
  assert.deepEqual(pair.rows.map(a => a.id).sort(), [0,1,2,3]);
  const before = structuredClone(g);
  award(g, pair);
  assert.deepEqual(g, before, 'no rewards for an unfinished race');
});

test('countdown gates movement and cheers cannot stack or exceed three', () => {
  const g = hatched(), r = race(g), control = race(g);
  assert.equal(cheer(r), false);
  raceStep(r, 3);
  raceStep(control, 3);
  assert.ok(r.rows.every(a => !a.dist));
  for (let remaining=2; remaining>=0; remaining--) {
    assert.ok(cheer(r));
    assert.equal(cheer(r), false);
    assert.equal(r.charges, remaining);
    for (let i=0; i<120; i++) {
      raceStep(r, 1/60);
      raceStep(control, 1/60);
    }
  }
  assert.equal(player(r).boost, 0);
  assert.equal(cheer(r), false);
  assert.ok(player(r).dist > player(control).dist);
  assert.equal(r.rows[0].dist, control.rows[0].dist);
  finish(control);
  assert.equal(cheer(control), false);
});

test('land uses running skill, the pond uses swimming skill, and food matters', () => {
  const distance = (start, stats) => {
    const r = race(hatched());
    Object.assign(player(r), {dist:start, run:10, swim:10, food:50}, stats);
    r.time = 0;
    raceStep(r, .1);
    return player(r).dist;
  };
  assert.ok(distance(1, {run:90}) > distance(1));
  assert.equal(distance(1, {swim:90}), distance(1));
  assert.ok(distance(16, {swim:90}) > distance(16));
  assert.equal(distance(16, {run:90}), distance(16));
  assert.ok(distance(26, {food:90}) > distance(26));
});

test('finishing order and times hold across common phone and desktop frame rates', () => {
  const g = hatched();
  Object.assign(g.pets[1], {run:100, swim:100, food:100});
  const mobile = finish(race(g, 1), 30), desktop = finish(race(g, 1), 120);
  assert.deepEqual(mobile.map(a=>a.id), desktop.map(a=>a.id));
  assert.equal(mobile[0].id, 1);
  mobile.forEach((a,i) => assert.ok(Math.abs(a.finish - desktop[i].finish) < .1));
});

test('awards follow rank once, keep the fastest time, and only train the entrant', () => {
  const g = hatched(), [other, p] = g.pets, previous = structuredClone(other);
  Object.assign(p, {run:100, swim:100, food:100});
  const fast = race(g, 1), berries = g.berries;
  const winner = finish(fast)[0];
  assert.equal(winner, player(fast), 'sorting the scoreboard must preserve lane order');
  award(g, fast);
  assert.equal(g.berries, berries+4);
  assert.equal(p.best, winner.finish);
  assert.deepEqual([p.wins, p.races], [1,1]);
  const saved = structuredClone(g);
  award(g, fast);
  assert.deepEqual(g, saved);
  Object.assign(p, {run:0, swim:0, food:0});
  const slow = race(g, 1);
  assert.equal(finish(slow).at(-1), player(slow));
  award(g, slow);
  assert.equal(p.best, winner.finish);
  assert.deepEqual([p.wins, p.races], [1,2]);
  assert.ok(p.run > 0 && p.swim > 0 && p.food >= 0);
  assert.equal(g.berries, berries+5);
  assert.deepEqual(other, previous);
});

test('a saved garden resumes with names, activities, settings and race records intact', () => {
  const g = hatched();
  Object.assign(g, {selected:1, music:false, volume:.25, cycle:false});
  Object.assign(g.pets[1], {name:'Juniper', x:2.2, z:1});
  tend(g, 19);
  care(g, 1, 'swim');
  const r = race(g, 1);
  finish(r);
  award(g, r);
  care(g, 0, 'spill');
  const restored = loadGarden(JSON.stringify(g));
  assert.deepEqual(restored, g);
  care(restored, 0, 'pet');
  assert.ok(g.pets[0].fear > 0 && !restored.pets[0].fear);
});

test('missing optional fields use defaults and damaged or incompatible saves fail', () => {
  const old = fresh();
  delete old.pets[0].rides;
  delete old.music;
  assert.deepEqual(loadGarden(JSON.stringify(old)), fresh());
  for (const invalid of ['{', '{"version":1,"pets":[]}', JSON.stringify({...fresh(), version:99})]) {
    assert.throws(() => loadGarden(invalid));
  }
  old.pets[0].x = 'bad';
  assert.throws(() => loadGarden(JSON.stringify(old)));
});

function checkModel(root) {
  assert.ok(root.isGroup);
  root.updateMatrixWorld();
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  assert.ok(size.toArray().every(n=>Number.isFinite(n) && n>0));
  root.traverse(node => {
    assert.ok(node.matrixWorld.elements.every(Number.isFinite));
    if (!node.isMesh) return;
    const {attributes, index} = node.geometry;
    assert.ok(attributes.position.count >= 3 && node.material);
    for (const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite));
    if (index) assert.ok(index.array.every(i => i < attributes.position.count));
  });
}

test('eggs and all four racers have valid geometry and every pose preserves world placement', () => {
  for (let i=0; i<4; i++) {
    if (i<2) checkModel(makeEgg(i));
    const {root,update} = makePet(i);
    checkModel(root);
    root.position.set(-2,1,4);
    root.rotation.y = .87;
    root.scale.setScalar(1.2);
    root.updateMatrix();
    const start = root.matrix.clone();
    let t = 0;
    for (const pose of ['idle','run','sleep','happy','eat','swim','ride','sad','jump','pet']) {
      for (let frame=0; frame<=12; frame++) {
        update(t+=1/30, 1/30, pose, frame/12, frame/12);
        root.updateMatrixWorld();
        assert.ok(root.matrix.equals(start));
        root.traverseVisible(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)));
      }
    }
  }
});

test('garden props, race gate, and the animated windmill rotor exist without a browser', () => {
  const mill = props.windmill();
  assert.ok(mill.getObjectByName('rotor'));
  for (const root of [mill, props.cottage(), props.fence(), props.gate(), props.board(),
    props.ball(), props.berry(), props.nest(0), props.nest(1), ...[0,1,2].map(props.tree)]) {
    checkModel(root);
  }
});

test('a bad saved selection, training value or race time cannot enter the simulation',()=>{
 for(const patch of [{run:'broken'},{swim:102},{best:'yesterday'}]){
  const s=fresh();Object.assign(s.pets[0],patch);assert.throws(()=>loadGarden(JSON.stringify(s)));
 }
 assert.throws(()=>loadGarden(JSON.stringify({...fresh(),selected:99})));
});
