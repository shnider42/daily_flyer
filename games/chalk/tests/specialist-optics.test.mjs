import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_FOCUS, SCOPE_ZOOMS, normalizeScopeZoom, scopeProfile, scopeStatus, opticsBearing, scopeControls, scopeAngleDelta, followScopeAngle, scopeRayTarget } from '../public/specialist-optics.mjs';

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


test('scope controls default to half sensitivity and double the former mobile reach with bounded preferences', () => {
  assert.deepEqual(scopeControls(),{sensitivity:.5,smoothing:.12,distance:1200});
  assert.deepEqual(scopeControls({scopeSensitivity:50,scopeSmoothing:-1,scopeDistance:100000}),{sensitivity:2,smoothing:0,distance:1800});
  assert.deepEqual(scopeControls({scopeSensitivity:NaN,scopeSmoothing:Infinity,scopeDistance:'600'}),scopeControls());
  assert.equal(scopeProfile(2).visionRange,1800);assert.equal(scopeProfile(6).visionRange,2400);
});

test('bounded scope turning is invariant across 30, 60 and 120 fps and takes the short way across angle wrap', () => {
  const trace=(fps,sensitivity)=>{
    let angle=Math.PI-.15;
    for(let i=0;i<fps;i++) angle=followScopeAngle(angle,-Math.PI+.45,1/fps,sensitivity,.12);
    return angle;
  };
  const expected=trace(120,.5);
  for(const fps of [30,60,120]) assert.ok(Math.abs(trace(fps,.5)-expected)<1e-10);
  assert.ok(scopeAngleDelta(Math.PI-.15,expected)>0,'the view crosses the short positive arc rather than spinning backwards');
  assert.ok(Math.abs(scopeAngleDelta(expected,-Math.PI+.45))<.02);
  const slow=followScopeAngle(0,Math.PI/2,.02,.5,0),normal=followScopeAngle(0,Math.PI/2,.02,1,0);
  assert.ok(Math.abs(slow*2-normal)<1e-12,'half sensitivity also halves the maximum touch turn rate without smoothing');
  assert.equal(followScopeAngle(.4,1,-1,.5,.12),.4);
});


test('scope rays stop at district edges without changing their bearing or requested reach', () => {
  const world={width:2400,height:1900};
  for(const [x,y,angle] of [[2300,1800,Math.PI/8],[80,80,-Math.PI*3/4],[1200,950,0],[12,12,Math.PI]]) {
    const target=scopeRayTarget({x,y},angle,1800,world);
    assert.ok(target.x>=1-1e-8&&target.x<=2399+1e-8&&target.y>=1-1e-8&&target.y<=1899+1e-8);
    assert.ok(target.reach>=0&&target.reach<=1800);assert.equal(target.requestedReach,1800);
    assert.ok(Math.abs((target.x-x)*Math.sin(angle)-(target.y-y)*Math.cos(angle))<1e-8);
    assert.ok(Math.abs(Math.hypot(target.x-x,target.y-y)-target.reach)<1e-8);
  }
  const clipped=scopeRayTarget({x:2300,y:1800},Math.PI/8,1800,world);
  assert.equal(clipped.x,2399);
  assert.ok(Math.abs(clipped.y-(1800+99*Math.tan(Math.PI/8)))<1e-8);
  const inland=scopeRayTarget({x:2300,y:1800},-Math.PI*3/4,clipped.requestedReach,world);
  assert.equal(inland.reach,1800,'turning back inland retains the original requested distance');
});
