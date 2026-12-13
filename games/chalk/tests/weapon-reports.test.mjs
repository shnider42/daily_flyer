import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reportProfile } from '../public/acoustics.mjs';
import { fallbackReportData, IMPACT_PROFILES, impactReportData, nearGunfireGain, armorLoopData, armorImpactData } from '../public/weapon-reports.mjs';
import { SQUAD_ROLES } from '../public/squad-roles.mjs';

// Inspect the shipped PCM, including its slot boundaries; a mocked decoder
// cannot catch a delayed attack, clipped source, duplicated take, or extra shot.
function readMonoPCM16(file) {
  const bytes = readFileSync(new URL(`../public/audio/${file}`, import.meta.url));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  let format, payload;
  for (let position = 12; position + 8 <= bytes.length;) {
    const kind = bytes.toString('ascii', position, position + 4), length = bytes.readUInt32LE(position + 4);
    assert.ok(position + 8 + length <= bytes.length, `${file} has a complete ${kind} chunk`);
    const chunk = bytes.subarray(position + 8, position + 8 + length);
    if (kind === 'fmt ') {
      assert.ok(length >= 16);
      format = { encoding: chunk.readUInt16LE(0), channels: chunk.readUInt16LE(2), rate: chunk.readUInt32LE(4), bits: chunk.readUInt16LE(14) };
    }
    if (kind === 'data') payload = chunk;
    position += 8 + length + length % 2;
  }
  assert.ok(format && payload?.length, `${file} has an audio format and PCM data`);
  assert.equal(format.encoding, 1, 'source banks use ordinary PCM');
  assert.equal(format.channels, 1, 'weapon sources remain mono for spatial placement');
  assert.equal(format.bits, 16);
  assert.ok(format.rate >= 22050 && format.rate <= 96000);
  assert.equal(payload.length % 2, 0);
  const data = Float32Array.from({ length: payload.length / 2 }, (_, index) => payload.readInt16LE(index * 2) / 32768);
  return { data, rate: format.rate };
}

const peak = data => data.reduce((largest, value) => Math.max(largest, Math.abs(value)), 0);
const rms = data => Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / Math.max(1, data.length));
const window = (data, rate, from, to) => data.subarray(Math.round(from * rate), Math.round(to * rate));

test('nearby firearm gain has a smooth bounded transition and exactly preserves distant reports', () => {
  assert.equal(nearGunfireGain(0), 2);
  assert.equal(nearGunfireGain(80), 2);
  assert.equal(nearGunfireGain(280), 1.5);
  assert.equal(nearGunfireGain(480), 1);
  for (const level of [.5, 1, 2, 3]) {
    assert.equal(nearGunfireGain(1200, level), 1);
    assert.equal(nearGunfireGain(4000, level), 1);
    assert.equal(nearGunfireGain(2000, level, { own: true }), level, 'controlled shots use their local report');
    const values = Array.from({ length: 401 }, (_, index) => nearGunfireGain(80 + index, level));
    assert.ok(values.every(value => Number.isFinite(value) && value >= Math.min(1, level) && value <= Math.max(1, level)));
    assert.ok(Math.abs(values[1] - values[0]) < .0001 && Math.abs(values.at(-1) - values.at(-2)) < .0001, 'both boundaries ease without gain steps');
  }
  assert.equal(nearGunfireGain(0, 99), 3);
  assert.equal(nearGunfireGain(0, -2), .5);
  assert.equal(nearGunfireGain(0, NaN), 2);
  assert.equal(nearGunfireGain(NaN, 3), 1);
  assert.equal(nearGunfireGain(0, 3, { weapon: 'tank-cannon', own: true }), 1);
  assert.equal(nearGunfireGain(0, 3, { weapon: 'rocket', own: true }), 1);
});

test('armor mechanical beds are distinct cached loops with bounded waveforms and a continuous splice', () => {
  for (const rate of [8000, 48000]) {
    const layers = ['tank', 'apc', 'track', 'turret'].map(layer => armorLoopData(rate, layer));
    for (let index = 0; index < layers.length; index++) {
      const data = layers[index];
      assert.ok(data.length / rate > 1.9 && data.length / rate <= 2);
      assert.deepEqual(data, armorLoopData(rate, ['tank', 'apc', 'track', 'turret'][index]));
      assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) <= .651));
      assert.ok(rms(data) > .035);
      const seamJump = Math.abs(data[0] - data.at(-1));
      const normalJump = Math.max(...Array.from({ length: 64 }, (_, i) => Math.abs(data[i + 1] - data[i])));
      assert.ok(seamJump <= normalJump * 1.2 + .001, 'the loop join is no sharper than the waveform itself');
    }
    assert.notDeepEqual(layers[0], layers[1], 'tank and carrier engines have distinct cached beds');
  }
});

test('hull strikes have short decaying resonances rather than another gunshot or sustained tone', () => {
  for (const rate of [8000, 48000]) for (const variant of [0, 1, 2]) {
    const data = armorImpactData(rate, variant);
    assert.equal(data[0], 0); assert.equal(data.at(-1), 0);
    assert.ok(data.length / rate >= .26 && data.length / rate < .261);
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < .701));
    assert.deepEqual(data, armorImpactData(rate, variant));
    assert.ok(rms(window(data, rate, .22, .26)) < rms(window(data, rate, .01, .05)) * .04);
  }
});
function correlation(a, b) {
  let product = 0, aEnergy = 0, bEnergy = 0;
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    product += a[index] * b[index]; aEnergy += a[index] ** 2; bEnergy += b[index] ** 2;
  }
  return product / Math.sqrt(aEnergy * bEnergy);
}

for (const [weapon, file] of [['rifle', 'rifle-report-bank.wav'], ['support', 'saw-report-bank.wav']]) {
  test(`${weapon} bank has three distinct prompt attacks, clean ends and silent slot separation`, () => {
    const { data, rate } = readMonoPCM16(file), profile = reportProfile(weapon), takes = [];
    assert.equal(profile.offsets.length, 3);
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < .98), 'the edited source keeps headroom without clipped or nonfinite samples');
    for (let index = 0; index < profile.offsets.length; index++) {
      const start = profile.offsets[index], end = start + profile.duration, next = profile.offsets[index + 1] ?? data.length / rate;
      assert.ok(end + .01 <= next, 'the complete report ends before the next bank slot');
      const take = window(data, rate, start, end), loudest = peak(take);
      assert.ok(loudest > .1, 'the bank contains an audible report');
      const onset = take.findIndex(value => Math.abs(value) >= loudest * .02);
      assert.ok(onset >= 0 && onset / rate < .005, 'the attack is aligned within 5 ms of the selected offset');
      assert.ok(Math.abs(take[0]) <= 1 / 32768 && Math.abs(take.at(-1)) <= 1 / 32768, 'the edited report enters and leaves at silence');
      assert.ok(rms(window(take, rate, profile.duration - .01, profile.duration)) < rms(window(take, rate, 0, .025)) * .03, 'a faded tail prevents an abrupt end click');
      assert.ok(window(data, rate, end, next).every(value => Math.abs(value) <= 1 / 32768), 'no residual shot or noise sits between source slots');
      takes.push(take);
    }
    for (let first = 0; first < takes.length; first++) for (let second = first + 1; second < takes.length; second++) {
      assert.ok(Math.abs(correlation(takes[first], takes[second])) < .98, 'alternation selects different takes rather than copies of one waveform');
    }
  });
}

test('the SAW source decays before its next playable round instead of stacking loud plateaus', () => {
  const { data, rate } = readMonoPCM16('saw-report-bank.wav'), profile = reportProfile('support');
  for (const offset of profile.offsets) {
    const take = window(data, rate, offset, offset + profile.duration), interval = SQUAD_ROLES.support.fireInterval;
    const attack = rms(window(take, rate, 0, .025)), nextRound = rms(window(take, rate, interval - .02, interval));
    assert.ok(nextRound < attack * .5, 'there is at least 6 dB of decay before the next automatic round');
  }
});

test('cached fallback report data stays finite, bounded and decaying at low and common device rates', () => {
  for (const rate of [8000, 44100, 48000]) for (const weapon of ['rifle', 'pistol', 'support', 'hostile', 'hostile_support', 'sniper', 'rocket']) {
    const data = fallbackReportData(rate, weapon), duration = data.length / rate, loudest = peak(data);
    assert.ok(duration > .15 && duration < .5);
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < .98));
    assert.ok(loudest > .1);
    assert.equal(Math.abs(data[0]), 0); assert.equal(Math.abs(data.at(-1)), 0);
    assert.ok(data.findIndex(value => Math.abs(value) > loudest * .02) / rate < .005);
    const attack = rms(window(data, rate, 0, .025)), tail = rms(window(data, rate, duration - .025, duration));
    assert.ok(tail < attack * .1, `${weapon}/${rate} fades instead of sustaining a noise bed`);
  }
});

test('the cached cannon report is a finite low-frequency transient with a longer clean decay', () => {
  for (const rate of [8000, 48000]) {
    const data = fallbackReportData(rate, 'tank-cannon'), duration = data.length / rate;
    assert.ok(duration > .8 && duration < .9);
    assert.deepEqual(data, fallbackReportData(rate, 'tank-cannon'));
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < .9));
    assert.equal(Math.abs(data[0]), 0); assert.equal(Math.abs(data.at(-1)), 0);
    const attack = rms(window(data, rate, 0, .06)), tail = rms(window(data, rate, duration - .04, duration));
    assert.ok(attack > .05 && tail < attack * .01, 'a shot decays instead of turning into a vehicle rumble loop');
    assert.ok(rms(window(data, rate, .1, .2)) > rms(window(fallbackReportData(rate, 'rifle'), rate, .1, .2)) * 3);
  }
});

test('surface foley has distinct, deterministic short takes with clean edges at device sample rates', () => {
  for (const rate of [8000, 48000]) {
    const materials = [];
    for (const material of Object.keys(IMPACT_PROFILES)) {
      const takes = [0, 1, 2].map(variant => impactReportData(rate, material, variant));
      assert.deepEqual(takes[0], impactReportData(rate, material, 0), 'audio unlock can reproduce the cache without random frame work');
      for (const take of takes) {
        assert.ok(take.length <= rate * .18);
        assert.ok(take.every(value => Number.isFinite(value) && Math.abs(value) < .8));
        assert.equal(take[0], 0); assert.equal(take.at(-1), 0);
        assert.ok(peak(take) > .4);
        assert.ok(rms(take.subarray(-Math.round(rate * .01))) < rms(take.subarray(0, Math.round(rate * .02))) * .06,
          'debris and resonances decay rather than sustaining a hiss or a tone');
      }
      assert.ok(Math.abs(correlation(takes[0], takes[1])) < .96, 'different contacts vary the underlying waveform');
      materials.push(takes[0]);
    }
    for (let first = 0; first < materials.length; first++) for (let second = first + 1; second < materials.length; second++) {
      assert.ok(Math.abs(correlation(materials[first], materials[second])) < .96, 'materials do not simply change the gain of one generic click');
    }
  }
});
