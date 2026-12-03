import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { TANK_AUDIO_PROFILES, tankAudioKey, tankDamageAudioData } from '../public/tank-audio.mjs';

test('mechanical faults, fire, cookoff and detonation have distinct deterministic bounded audio buffers', () => {
  const hashes = new Set();
  for (const rate of [8000, 44100, 48000]) for (const [key, profile] of Object.entries(TANK_AUDIO_PROFILES)) {
    const data = tankDamageAudioData(rate, key), other = tankDamageAudioData(rate, key);
    assert.equal(data.length, Math.ceil(rate * profile.duration)); assert.deepEqual(data, other);
    let peak = 0, power = 0;
    for (const sample of data) { assert.ok(Number.isFinite(sample)); peak = Math.max(peak, Math.abs(sample)); power += sample * sample; }
    assert.ok(peak <= .781 && peak >= .77); assert.ok(power / data.length > .0001);
    assert.ok(Math.abs(data[0]) < .001 && Math.abs(data.at(-1)) < .002, 'edge fades avoid buffer clicks');
    if (rate === 8000) hashes.add(createHash('sha256').update(Buffer.from(data.buffer)).digest('hex'));
  }
  assert.equal(hashes.size, Object.keys(TANK_AUDIO_PROFILES).length, 'failure modes do not share a generic explosion report');
  assert.ok(TANK_AUDIO_PROFILES.detonation.duration > TANK_AUDIO_PROFILES.burst.duration * 4);
  assert.ok(TANK_AUDIO_PROFILES.detonation.range > TANK_AUDIO_PROFILES.optics.range * 8);
});

test('each authoritative tank event selects its own sound family and ignores unrelated impacts', () => {
  const components = { leftTrack: 'track', rightTrack: 'track', engine: 'engine', turret: 'turret', gun: 'gun', optics: 'optics', ammoRack: 'stowage' };
  for (const [component, key] of Object.entries(components)) assert.equal(tankAudioKey({ tankEventType: 'component-failed', component }), key);
  for (const [tankEventType, key] of Object.entries({ 'fire-started': 'fire', 'cookoff-started': 'cookoff', 'cookoff-burst': 'burst', 'ammo-detonation': 'detonation', 'hull-destroyed': 'hull', 'fire-out': 'extinguish', 'component-repaired': 'repair' })) assert.equal(tankAudioKey({ tankEventType }), key);
  assert.equal(tankAudioKey({ tankEventType: 'impact' }), null); assert.equal(tankDamageAudioData(0, 'gun').length, 0);
});
