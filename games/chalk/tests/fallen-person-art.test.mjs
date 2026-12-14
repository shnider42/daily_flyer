import test from 'node:test';
import assert from 'node:assert/strict';
import { personAppearance, personAppearanceKey } from '../public/person-appearance.mjs';
import {
  fallenPersonKey, fallenPersonPose, downedPersonPose, casualtyWoundAnchor,
  drawFallenPerson, drawDownedPerson,
} from '../public/fallen-person-art.mjs';
import { drawCasualtyWound } from '../public/casualty-rendering.mjs';

function recorder() {
  const calls = [], properties = { globalAlpha: 1 };
  const ctx = new Proxy(properties, {
    get: (object, key) => key in object ? object[key] : (...args) => calls.push({ method: key, args }),
    set: (object, key, value) => { object[key] = value; calls.push({ property: key, value }); return true; },
  });
  return { ctx, calls };
}
function frozen(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); }
  return value;
}
function assertFinite(value) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `non-finite rendering value: ${value}`);
  else if (value && typeof value === 'object') Object.values(value).forEach(assertFinite);
}
const drawsLowerLeg = (calls, [x,y]) => calls.some(call => ['lineTo','moveTo'].includes(call.method) && Math.hypot(call.args[0]-x,call.args[1]-y) < 3.5);
const drawsBoot = (calls, [x,y]) => calls.some(call => call.method === 'translate' && call.args[0] === x && call.args[1] === y);
const blood = calls => calls.some(call => call.property === 'fillStyle' && ['#542c28','#382925'].includes(call.value));
const actor = extra => ({ id: 'medic-7', team: 'squad', role: 'medic', alive: true, downed: true,
  hp: 0, sidearmAmmo: 0, bleed: 0, bleedDuration: 30, ...extra });

test('the six permanent falls have articulated arms and legs within one bounded sprite', () => {
  const names = new Set();
  for (let pose = 0; pose < 6; pose++) {
    const fall = fallenPersonPose(actor({ pose })); names.add(fall.name);
    assert.ok(Object.isFrozen(fall));
    for (const name of ['leftArm','rightArm','leftLeg','rightLeg']) {
      assert.equal(fall[name].length, 3, `${name} includes its elbow or knee`);
      assert.ok(Object.isFrozen(fall[name]));
      for (const [x,y] of fall[name]) {
        assert.ok(x >= -31 && x <= 25 && y >= -24 && y <= 24, 'joint leaves room for cloth, hands and boots');
      }
      const [hip, joint, end] = fall[name];
      assert.ok(Math.hypot(joint[0]-hip[0],joint[1]-hip[1]) > 3);
      assert.ok(Math.hypot(end[0]-joint[0],end[1]-joint[1]) > 3);
    }
    assertFinite(fall);
  }
  assert.equal(names.size, 6);
  for (const pose of [NaN,Infinity,-Infinity,-1,400.2]) assertFinite(fallenPersonPose(actor({ pose })));
});

test('body materials and cached pose identity survive actor cleanup and co-op snapshot replacement', () => {
  const source = { id: 'civilian-no-kind', team: 'civilian' };
  const body = { id: `body:${source.id}`, actorId: source.id, team: source.team, kind: 'rifleman', role: '', pose: 4,
    appearanceKey: personAppearanceKey(source) };
  assert.deepEqual(personAppearance(body), personAppearance(source), 'retained identity defeats legacy body defaults');
  assert.equal(fallenPersonKey(body), fallenPersonKey(JSON.parse(JSON.stringify(body))));
  assert.equal(fallenPersonKey(body), fallenPersonKey({ ...body, x: 240, y: 510, age: 60, seen: true }));
  assert.notEqual(fallenPersonKey(body), fallenPersonKey({ ...body, pose: 5 }));
  assert.notEqual(fallenPersonKey(body), fallenPersonKey({ ...body, injury: { amputated: true, region: 'leftLeg' } }));
  assert.notEqual(fallenPersonKey(body), fallenPersonKey({ ...body, team: 'enemy' }), 'recipient-relative materials cannot share a bitmap');
  assert.notEqual(fallenPersonKey({ ...body, team: 'squad', commander: true }), fallenPersonKey({ ...body, team: 'squad', commander: false }));
  assert.notEqual(fallenPersonKey({ ...body, role: 'night', nightVision: true }), fallenPersonKey({ ...body, role: 'night', nightVision: false }));
});

test('casualty artwork is deterministic, balanced and pure without consuming simulation randomness', () => {
  const random = Math.random;
  try {
    Math.random = () => { throw new Error('art must not roll gameplay randomness'); };
    for (const team of ['squad','allied','enemy','civilian','survivor']) {
      const person = frozen(actor({ team, pose: 3, injury: { region: 'rightLeg', amputated: true, stabilized: true } }));
      const before = structuredClone(person), first = recorder(), second = recorder();
      for (const result of [first,second]) {
        drawFallenPerson(result.ctx, person, { bloodEffects: false });
        drawDownedPerson(result.ctx, person, { time: 12, reducedMotion: true, bloodEffects: false });
        drawCasualtyWound(result.ctx, person, { body: true, bloodEffects: false });
      }
      assert.deepEqual(first.calls, second.calls); assert.deepEqual(person, before); assertFinite(first.calls);
      assert.equal(first.calls.filter(call => call.method === 'save').length, first.calls.filter(call => call.method === 'restore').length);
      assert.equal(first.calls.some(call => call.method === 'fillText'), false, 'physical artwork never paints HUD labels');
      assert.equal(blood(first.calls), false);
    }
  } finally { Math.random = random; }
});

test('only the authoritative missing leg loses its lower section, in every permanent fall and the aid posture', () => {
  for (let pose = 0; pose < 6; pose++) for (const body of [true,false]) for (const missing of ['leftLeg','rightLeg']) {
    const person = actor({ pose, alive: !body, injury: { region: missing, amputated: true } });
    const fall = body ? fallenPersonPose(person) : downedPersonPose(person);
    const intact = missing === 'leftLeg' ? 'rightLeg' : 'leftLeg';
    const result = recorder();
    (body ? drawFallenPerson : drawDownedPerson)(result.ctx, person, { reducedMotion: true, bloodEffects: false });
    assert.equal(drawsLowerLeg(result.calls, fall[missing][2]), false, `${fall.name}: missing calf is absent`);
    assert.equal(drawsBoot(result.calls, fall[missing][2]), false, `${fall.name}: missing foot has no boot`);
    assert.equal(drawsLowerLeg(result.calls, fall[intact][2]), true, `${fall.name}: other lower leg is intact`);
    assert.equal(drawsBoot(result.calls, fall[intact][2]), true, `${fall.name}: other foot retains its boot`);
    const anchor = casualtyWoundAnchor(person, { body });
    assert.ok(drawsLowerLeg(result.calls, [anchor.x,anchor.y]), 'cloth encloses the remaining thigh and wound anchor');
  }
});

test('turning blood off removes fresh wounds without hiding treatment or restoring amputated anatomy', () => {
  for (const body of [true,false]) {
    const person = actor({ alive: !body, pose: 2, injury: { region: 'leftLeg', amputated: true } });
    const hidden = recorder(), visible = recorder(), bandage = recorder();
    drawCasualtyWound(hidden.ctx, person, { bloodEffects: false, body });
    drawCasualtyWound(visible.ctx, person, { bloodEffects: true, body });
    drawCasualtyWound(bandage.ctx, { ...person, injury: { ...person.injury, stabilized: true } }, { bloodEffects: false, body });
    assert.equal(hidden.calls.length, 0); assert.equal(blood(visible.calls), true); assert.equal(blood(bandage.calls), false);
    assert.ok(bandage.calls.some(call => call.method === 'stroke'), 'a real treatment wrap remains visible');
    const anchor = casualtyWoundAnchor(person, { body });
    assert.ok(visible.calls.some(call => call.method === 'translate' && call.args[0] === anchor.x && call.args[1] === anchor.y));
    assert.equal(person.injury.amputated, true);
  }
});

test('the aid posture respects sidearm capacity and reduced motion without changing physical state', () => {
  const armed = actor({ sidearmAmmo: 7 }), posed = downedPersonPose(armed);
  assert.equal(posed.name, 'guarded-sidearm');
  for (const person of [actor(), actor({ team: 'civilian', sidearmAmmo: 7 }), actor({ sidearmAmmo: 7, draggedById: 2 }), actor({ sidearmAmmo: 7, bleed: 29 })]) {
    assert.equal(downedPersonPose(person).name, 'guarded');
  }
  const early = recorder(), late = recorder();
  drawDownedPerson(early.ctx, armed, { time: .1, reducedMotion: true });
  drawDownedPerson(late.ctx, armed, { time: 13.2, reducedMotion: true });
  assert.deepEqual(early.calls,late.calls, 'reduced motion removes breathing without an animation clock in the actor');
  assert.equal(armed.sidearmAmmo, 7); assert.equal(armed.hp, 0);
});

test('night equipment survives the fall with muted glass, while a living casualty retains active goggles', () => {
  const person = actor({ role: 'night', nightVision: true, pose: 1 }), fallen = recorder(), downed = recorder();
  drawFallenPerson(fallen.ctx, { ...person, alive: false });
  drawDownedPerson(downed.ctx, person, { reducedMotion: true });
  const lit = calls => calls.some(call => call.property === 'strokeStyle' && call.value === '#b4c9a0');
  assert.equal(lit(fallen.calls), false);
  assert.equal(lit(downed.calls), true);
  const fall = fallenPersonPose(person);
  assert.ok(fallen.calls.some(call => call.method === 'translate' && call.args[0] === fall.helmet[0] && call.args[1] === fall.helmet[1]), 'night hardware follows the dropped helmet');
});
