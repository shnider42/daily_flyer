import test from 'node:test';
import assert from 'node:assert/strict';
import { battedBallContact } from '../public/batted-ball.mjs';
import { forecastBall } from '../public/defense.mjs';
import { fieldRadius, sweptParkWall } from '../public/parks.mjs';

function contactAt(offset, options = {}) {
  const spatial = Math.abs(offset) / .69;
  return battedBallContact({ quality: .66 + Math.max(0, 1 - spatial / 1.16) * .34,
    timingQuality: 1, spatial, verticalDifference: offset, ...options });
}
function flight(contact, angle = 0, park = 'harbor') {
  const horizontal = contact.speed * Math.cos(contact.launchAngle);
  return forecastBall({ x: 0, y: 1, z: .18, vx: Math.sin(angle) * horizontal,
    vy: Math.sin(contact.launchAngle) * contact.speed, vz: Math.cos(angle) * horizontal, bounced: false },
  (a, b) => sweptParkWall(a, b, park));
}

test('lifting farther below a pitch trades energy for height instead of gifting full-power flies', () => {
  const clean = contactAt(.08, { power: true });
  const undercut = contactAt(.28, { power: true });
  const deepUndercut = contactAt(.46, { power: true });
  assert(clean.speed > undercut.speed + 5);
  assert(undercut.speed > deepUndercut.speed + 5);
  assert(clean.launchAngle < undercut.launchAngle && undercut.launchAngle < deepUndercut.launchAngle);
  assert.equal(deepUndercut.contactType, 'Under it');
  assert(!flight(undercut).at(-1).outOfPlay, 'an average hitter cannot turn a heavy undercut into an automatic deep-center homer');
});

test('power has a meaningful reward for barrel contact and a small reward for a glancing hit', () => {
  const cleanContact = battedBallContact();
  const cleanPower = battedBallContact({ power: true });
  const glanceOptions = { quality: .65, timingQuality: 1, spatial: 1.05 };
  const glance = battedBallContact(glanceOptions), glancePower = battedBallContact({ ...glanceOptions, power: true });
  assert(cleanPower.speed - cleanContact.speed > 4);
  assert(glancePower.speed - glance.speed < .15);
  assert(glancePower.speed < cleanContact.speed - 10);
});

test('the same clean elevated contact respects the power of the hitter and actual park geometry', () => {
  const strong = contactAt(.11, { power: true, batterPower: 1.15 });
  const light = contactAt(.11, { power: true, batterPower: .82 });
  assert(flight(strong, .25, 'maple').at(-1).outOfPlay);
  assert(!flight(light, .25, 'shea').at(-1).outOfPlay);
  const ordinary = contactAt(.08, { power: true, batterPower: 1 });
  const small = flight(ordinary, .3, 'maple'), deep = flight(ordinary, .3, 'shea');
  assert(small.at(-1).outOfPlay && !deep.at(-1).outOfPlay, 'park size remains consequential');
  assert(fieldRadius(.3, 'shea') > fieldRadius(.3, 'maple') + 25);
});

test('contact samples cover grounders, liners and flies continuously and deterministically', () => {
  const angles = new Set(), speeds = new Set();
  for (const offset of [-.22, -.08, 0, .10, .23, .40]) for (const noise of [-.7, 0, .7]) {
    const options = { power: true, launchNoise: noise, speedNoise: -noise };
    const hit = contactAt(offset, options);
    assert.deepEqual(contactAt(offset, options), hit);
    angles.add(Math.round(hit.launchAngle * 180 / Math.PI)); speeds.add(Math.round(hit.speed * 2.236936));
    assert(Number.isFinite(hit.speed) && Number.isFinite(hit.launchAngle));
  }
  assert(angles.size >= 15 && speeds.size >= 12);
  assert(Math.min(...angles) < 0 && Math.max(...angles) > 40);
  const a = contactAt(.17), b = contactAt(.170001);
  assert(Math.abs(a.speed - b.speed) < .001 && Math.abs(a.launchAngle - b.launchAngle) < .00001);
});
