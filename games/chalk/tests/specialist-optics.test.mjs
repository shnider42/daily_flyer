import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_FOCUS, SCOPE_ZOOMS, normalizeScopeZoom, scopeProfile, scopeStatus, opticsBearing } from '../public/specialist-optics.mjs';

test('optics accept only supported numeric magnifications and narrow the farther view', () => {
  for (const raw of [null, undefined, '4', NaN, Infinity, {}, [], -2, 0, 3, 10]) assert.equal(normalizeScopeZoom(raw), 2);
  let previous;
  for (const zoom of SCOPE_ZOOMS) {
    const profile = scopeProfile(zoom);
    assert.equal(normalizeScopeZoom(zoom), zoom);
    assert.equal(profile.cameraMagnification, zoom);
    assert.ok(profile.nightRange < profile.visionRange);
    assert.ok(Object.isFrozen(profile));
    if (previous) {
      assert.ok(profile.visionRange > previous.visionRange);
      assert.ok(profile.halfAngle < previous.halfAngle);
    }
    previous = profile;
  }
  assert.ok(SCOPE_FOCUS.minDistance<SCOPE_FOCUS.defaultDistance&&SCOPE_FOCUS.defaultDistance<SCOPE_FOCUS.maxDistance);
  assert.ok(Object.isFrozen(SCOPE_FOCUS));
});

test('scope status reports simulation stability and never overrides movement or reload', () => {
  assert.equal(scopeStatus({ scopeStability:1 }), 'STEADY');
  assert.equal(scopeStatus({ scopeStability:.6 }), 'SETTLING');
  assert.equal(scopeStatus({ scopeStability:1, moving:true }), 'MOVING');
  assert.equal(scopeStatus({ scopeStability:1, moving:true, reloadTimer:1 }), 'RELOADING');
  assert.equal(scopeStatus(null), 'SETTLING');
});

test('a neutral or malformed optics direction retains its bearing without a camera flip', () => {
  const bearing = 1.27;
  for (const vector of [null, {}, {x:NaN,y:0}, {x:0,y:0}, {x:5,y:5}])
    assert.equal(opticsBearing(vector, bearing, 12), bearing);
  assert.equal(opticsBearing({x:0,y:-20}, bearing, 12), -Math.PI / 2);
  assert.equal(opticsBearing({x:-20,y:0}, bearing, 12), Math.PI);
  assert.equal(opticsBearing(null, NaN), 0);
});
