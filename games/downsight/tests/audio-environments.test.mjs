import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RANGE_ACOUSTICS, coveredAmount, rangeEnvironment, sourceSpatial, reverbImpulseData} from '../public/audio-environments.mjs';

test('the acoustic shelter matches the actual roof, and walking to the apron changes its response smoothly', () => {
  assert.equal(rangeEnvironment({x: 0, y: 1.65, z: 3.5}).kind, 'covered-line');
  assert.equal(coveredAmount({x: 0, y: 1.65, z: 3.5}), 1);
  assert.equal(rangeEnvironment({x: 0, y: 1.65, z: 7.7}).kind, 'open-apron');
  assert.equal(coveredAmount({x: 0, y: 1.65, z: 7.7}), 0);
  assert.equal(coveredAmount({x: 15, z: 2}), 0);
  assert.equal(coveredAmount({x: 0, y: 5, z: 2}), 0);
  let previous = 1;
  for (let z = 5.5; z <= 7; z += .01) {
    const current = coveredAmount({x: 0, z});
    assert.ok(current <= previous + 1e-9 && previous - current < .025, 'no abrupt zone jump');
    previous = current;
  }
});

test('spatial math uses listener heading and 3D source distance rather than world-x panning', () => {
  const listener = {x: 0, y: 1.65, z: 0, yaw: 0};
  const east = sourceSpatial({x: 10, y: 1.65, z: 0}, listener);
  assert.equal(east.distance, 10); assert.ok(east.pan > .9);
  assert.equal(sourceSpatial({x: 0, y: 1.65, z: -10}, listener).pan, 0);
  const turned = sourceSpatial({x: 10, y: 1.65, z: 0}, {...listener, yaw: Math.PI});
  assert.ok(turned.pan < -.9);
  assert.ok(Math.abs(east.delay - 10 / RANGE_ACOUSTICS.soundSpeed) < 1e-10);
  const close = sourceSpatial(listener, listener);
  assert.equal(close.distance, 0); assert.equal(close.pan, 0);
  assert.ok(Object.values(sourceSpatial({x: NaN, y: Infinity, z: 'bad'}, {})).every(Number.isFinite));
});

test('stereo impulse kernels are deterministic, finite, non-identical, and have no copied direct transient', () => {
  for (const rate of [24000, 44100, 48000]) {
    for (const kind of ['covered', 'open']) {
      const channels = reverbImpulseData(rate, kind);
      assert.equal(channels.length, 2);
      assert.deepEqual(channels, reverbImpulseData(rate, kind));
      assert.notDeepEqual(channels[0], channels[1]);
      const expectedDuration = kind === 'covered' ? RANGE_ACOUSTICS.coveredDuration : RANGE_ACOUSTICS.openDuration;
      assert.equal(channels[0].length, Math.ceil(rate * expectedDuration));
      for (const channel of channels) {
        assert.ok(channel.every(Number.isFinite));
        assert.ok(channel.slice(0, Math.floor(rate * .009)).every(value => value === 0), 'the source has its own dry path');
        assert.equal(Math.abs(channel.at(-1)), 0);
        const energy = channel.reduce((sum, value) => sum + value * value, 0);
        assert.ok(energy > .001 && energy < .2, `${kind}: bounded kernel energy ${energy}`);
      }
    }
  }
});

test('the landscape has separated distant returns and a bounded rolling tail beyond the canopy',()=>{
  const rate=24000,canopy=reverbImpulseData(rate,'covered')[0],landscape=reverbImpulseData(rate,'open')[0];
  const energy=(data,from,to)=>{let sum=0;for(let i=Math.floor(from*rate);i<Math.min(data.length,Math.ceil(to*rate));i++)sum+=data[i]**2;return sum;};
  assert.ok(RANGE_ACOUSTICS.landscapeAtLine>=.7,'the firing-line roof must not suppress the outdoor returns');
  assert.ok(RANGE_ACOUSTICS.openDuration>2.5&&RANGE_ACOUSTICS.openDuration<=3);
  assert.equal(energy(landscape,0,.12),0,'distant reflections must not impersonate the canopy slap');
  assert.ok(energy(canopy,.009,.12)>.08&&energy(canopy,.8,1.12)<.000001);
  assert.ok(energy(landscape,.35,.85)>.01&&energy(landscape,.85,1.8)>.002,'later returns are too weak to form a distinct sequence');
  assert.ok(energy(landscape,1.8,2.65)>.000005,'rolling landscape tail is missing');
  assert.ok(energy(landscape,1.8,2.65)<energy(landscape,.85,1.8)*.02,'the far tail must decay');
  for(const at of [.176,.295,.462,.672,.941,1.255,1.61]){
    assert.ok(energy(landscape,at,at+.005)>energy(landscape,at-.025,at-.005)*6,`return at ${at}s became featureless wash`);
  }
});
