import test from 'node:test';
import assert from 'node:assert/strict';
import {WEAPONS} from '../public/content.mjs';
import {WEAPON_AUDIO_PROFILES, getWeaponAudioProfile, createShotPlan, createMechanicalPlan, createHandlingCuePlan} from '../public/audio-profiles.mjs';
import {AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP,getSampleDescription} from '../public/audio-samples.mjs';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
function validPlan(plan) {
  assert.ok(plan && plan.layers.length > 0 && plan.layers.length <= 10);
  assert.ok(plan.echo >= 0 && plan.echo <= .4);
  assert.ok(plan.duration > 0 && plan.duration <= 1.5);
  for (const layer of plan.layers) {
    assert.ok(['noise', 'tone'].includes(layer.kind));
    for (const key of ['at', 'duration', 'gain', 'frequency', 'endFrequency']) assert.ok(Number.isFinite(layer[key]), `${plan.weaponId}: ${key}`);
    assert.ok(layer.at >= 0 && layer.duration >= .005 && layer.duration <= 1.5);
    assert.ok(layer.gain > 0 && layer.gain <= 1.8, 'authored layer stays below the scheduler input budget');
    assert.ok(layer.frequency >= 20 && layer.frequency <= 12000);
    assert.ok(layer.endFrequency >= 20 && layer.endFrequency <= 12000);
    assert.ok(layer.at + layer.duration <= plan.duration + 1e-10);
    if (layer.kind === 'noise') {
      assert.ok(['bandpass', 'lowpass', 'highpass'].includes(layer.filter));
      assert.ok(layer.q > 0 && layer.q <= 3);
    } else assert.ok(['sine', 'triangle'].includes(layer.wave));
  }
}

test('every firearm has an explicit, frozen sound identity with no family fallback', () => {
  assert.equal(WEAPONS.length, 20);
  assert.deepEqual(Object.keys(WEAPON_AUDIO_PROFILES).sort(), WEAPONS.map(weapon => weapon.id).sort());
  assert.ok(Object.isFrozen(WEAPON_AUDIO_PROFILES));
  for (const weapon of WEAPONS) {
    const profile = getWeaponAudioProfile(weapon);
    assert.equal(profile, getWeaponAudioProfile(weapon.id));
    assert.equal(profile.mechanical.action, weapon.action);
    assert.equal(profile.mechanical.feed, weapon.feed);
    assert.ok(profile.description.length > 30);
    assert.ok(profile.mechanical.material.length > 5);
    assert.ok(Object.isFrozen(profile.shot) && Object.isFrozen(profile.shot[0]));
  }
  for (const unknown of [null, undefined, 'rifle', 'heavy', 'not-a-gun', 'toString', 'constructor', {sound: 'rifle'}]) {
    assert.equal(getWeaponAudioProfile(unknown), null);
    assert.equal(createShotPlan(unknown), null);
    assert.equal(createMechanicalPlan(unknown, 'cycle'), null);
  }
});

test('all report variants fit the source, time, gain and frequency budget', () => {
  for (const weapon of WEAPONS) for (let variation = 0; variation < 4; variation++) {
    const plan = createShotPlan(weapon, {variation});
    assert.equal(plan.weaponId, weapon.id);
    validPlan(plan);
  }
});

test('same-family reports have separate temporal structures even after removing volume and pitch', () => {
  const structure = plan => JSON.stringify(plan.layers.map(layer => ({
    kind: layer.kind, role: layer.role, filter: layer.filter, wave: layer.wave,
    at: Math.round(layer.at / plan.duration * 1000), duration: Math.round(layer.duration / plan.duration * 1000),
  })));
  const plans = WEAPONS.map(weapon => createShotPlan(weapon));
  assert.equal(new Set(plans.map(structure)).size, WEAPONS.length);
  for (const family of [
    ['ruger-1022', 'cz457'],
    ['glock17', 'glock22', 'm1911'],
    ['remington700', 'winchester94', 'garand'],
    ['barrett', 'boys'],
    ['akm','mp5'],['fal','trg42'],['marlin1895','winchester94'],
  ]) {
    for (let i = 0; i < family.length; i++) for (let j = i + 1; j < family.length; j++) {
      const a = createShotPlan(family[i]), b = createShotPlan(family[j]);
      assert.notEqual(structure(a), structure(b));
      assert.ok(Math.abs(a.duration - b.duration) / Math.min(a.duration, b.duration) > .1, `${family[i]} / ${family[j]} need distinct envelopes`);
    }
  }
});

test('the BB stays light, the automatic stays clipped, and heavy/musket tails remain spacious', () => {
  const power = plan => plan.layers.reduce((sum, layer) => sum + layer.gain ** 2 * layer.duration, 0);
  const bb = createShotPlan('red-ryder'), automatic = createShotPlan('m249');
  assert.ok(power(bb) < power(createShotPlan('ruger-1022')) / 5);
  assert.ok(automatic.duration <= .12, 'an automatic burst must not build a long generic rifle tail');
  for (const id of ['barrett', 'boys', 'brown-bess']) assert.ok(createShotPlan(id).duration >= .5);
  for (const id of ['cz457', 'remington700', 'winchester94', 'mosin', 'boys', 'remington870','trg42','marlin1895']) {
    assert.ok(createShotPlan(id).layers.every(layer => layer.role !== 'mechanism'), `${id}: manual cycling belongs to a separate event`);
  }
  for (const id of ['ruger-1022', 'glock17', 'glock22', 'm1911', 'garand', 'barrett', 'm249','akm','mp5','fal']) {
    assert.ok(createShotPlan(id).layers.some(layer => layer.role === 'mechanism' && layer.at > .02), `${id}: missing action character`);
  }
});

test('rifle reports excite separate canopy and landscape paths without making close mechanics echo like gunfire',()=>{
  const bb=createShotPlan('red-ryder');
  for(const weapon of WEAPONS){
    const profile=getWeaponAudioProfile(weapon),plan=createShotPlan(weapon);
    assert.ok(Object.isFrozen(profile.reflections));
    for(const key of ['canopy','landscape'])assert.ok(Number.isFinite(plan.reflections[key])&&plan.reflections[key]>0&&plan.reflections[key]<=1.25);
    plan.reflections.landscape=0;assert.ok(profile.reflections.landscape>0,'plan reflection edits cannot change a profile');
    assert.equal(createMechanicalPlan(weapon,'dryfire').reflections,undefined,'close handling must not inherit report excitation');
  }
  for(const id of ['boys','barrett','trg42','mosin','fal']){
    const plan=createShotPlan(id);assert.ok(plan.reflections.landscape>=1&&plan.reflections.canopy>=.85);
    assert.ok(plan.reflections.landscape>bb.reflections.landscape*30);
    assert.ok(plan.layers.some(layer=>layer.role==='concussion'&&layer.duration>=.6&&layer.frequency<200));
  }
  assert.ok(createShotPlan('mp5').duration<getWeaponAudioProfile('akm').shot.find(layer=>layer.role==='tail').duration);
});

test('five added firearms have distinct authored reports and mechanisms without claiming nonexistent recordings',()=>{
  const ids=['akm','mp5','fal','trg42','marlin1895'];
  assert.equal(Object.keys(AUDIO_SAMPLE_MANIFEST).length,69,'adding authored guns must not drop or invent a recording');
  const reports=[],mechanisms=[];
  for(const id of ids){
    assert.equal(WEAPON_SAMPLE_MAP[id].category,'authored');assert.equal(WEAPON_SAMPLE_MAP[id].shot,undefined);assert.equal(WEAPON_SAMPLE_MAP[id].mechanical,undefined);
    assert.match(getSampleDescription(id),/authored/i);
    const report=createShotPlan(id),cycle=createMechanicalPlan(id,'cycle');validPlan(report);validPlan(cycle);
    reports.push(JSON.stringify(report.layers.map(({gain,frequency,endFrequency,...shape})=>shape)));
    mechanisms.push(JSON.stringify(cycle.layers.map(({gain,frequency,endFrequency,...shape})=>shape)));
  }
  assert.equal(new Set(reports).size,ids.length);assert.equal(new Set(mechanisms).size,ids.length);
});

test('four variations repeat deterministically and cannot erase the authored identity', () => {
  for (const weapon of WEAPONS) {
    const base = createShotPlan(weapon);
    const variants = Array.from({length: 4}, (_, variation) => createShotPlan(weapon, {variation}));
    assert.equal(new Set(variants.map(plan => JSON.stringify(plan.layers))).size, 4);
    for (let variation = 0; variation < 4; variation++) {
      const varied = variants[variation];
      assert.deepEqual(varied, createShotPlan(weapon, {variation: variation + 4}));
      assert.equal(varied.description, base.description);
      assert.equal(varied.echo, base.echo);
      assert.equal(varied.layers.length, base.layers.length);
      for (let i = 0; i < base.layers.length; i++) {
        const before = base.layers[i], after = varied.layers[i];
        assert.equal(after.kind, before.kind);
        assert.equal(after.role, before.role);
        assert.ok(Math.abs(after.frequency / before.frequency - 1) <= .03);
        assert.ok(Math.abs(after.duration / before.duration - 1) <= .03);
        assert.ok(Math.abs(after.gain / before.gain - 1) <= .05);
      }
    }
    assert.deepEqual(createShotPlan(weapon, {variation: -1}), variants[3]);
    assert.deepEqual(createShotPlan(weapon, {variation: Infinity}), base);
    assert.deepEqual(createShotPlan(weapon, {variation: NaN}), base);
    // A caller may modify a playback plan without corrupting future reports.
    variants[0].layers[0].gain = 0;
    close(createShotPlan(weapon).layers[0].gain, base.layers[0].gain);
  }
});

test('every valid action family has bounded mechanical plans with independent open and close gestures', () => {
  for (const weapon of WEAPONS) {
    for (const action of ['load', 'unload', 'eject', 'single', 'clear', 'dryfire', 'jam', 'blocked', 'maintain', 'inspect', 'safety']) {
      for (let variation = 0; variation < 4; variation++) validPlan(createMechanicalPlan(weapon, action, {variation}));
    }
    if (weapon.action === 'muzzle') {
      for (const action of ['cycle', 'open', 'close']) assert.equal(createMechanicalPlan(weapon, action), null);
      for (const action of ['powder', 'ram', 'prime']) validPlan(createMechanicalPlan(weapon, action));
    } else {
      const cycle = createMechanicalPlan(weapon, 'cycle'), open = createMechanicalPlan(weapon, 'open'), close = createMechanicalPlan(weapon, 'close');
      for (const plan of [cycle, open, close]) validPlan(plan);
      assert.ok(open.duration < cycle.duration && close.duration < cycle.duration);
      assert.notDeepEqual(open.layers, close.layers);
      for (const action of ['powder', 'ram', 'prime']) assert.equal(createMechanicalPlan(weapon, action), null);
    }
    assert.equal(createMechanicalPlan(weapon, 'nonexistent'), null);
    assert.deepEqual(createMechanicalPlan(weapon, {action: 'dryfire'}), createMechanicalPlan(weapon, 'dryfire'));
  }
});

test('loading and dry-fire identities remain weapon-specific', () => {
  for (const type of ['load', 'dryfire']) {
    const plans = WEAPONS.map(weapon => createMechanicalPlan(weapon, type));
    assert.equal(new Set(plans.map(plan => JSON.stringify(plan.layers))).size, WEAPONS.length);
  }
  const pump = createMechanicalPlan('remington870', 'cycle');
  const lever = createMechanicalPlan('winchester94', 'cycle');
  const bolt = createMechanicalPlan('remington700', 'cycle');
  assert.ok(pump.layers.some(layer => layer.kind === 'noise' && layer.duration > .13));
  assert.notEqual(pump.duration, lever.duration);
  assert.ok(bolt.duration > lever.duration);
});

test('the Garand ping is a separate clip event rather than part of every shot', () => {
  const clip = createMechanicalPlan('garand', 'clip');
  validPlan(clip);
  assert.ok(clip.duration > .45);
  assert.ok(clip.layers.filter(layer => layer.kind === 'tone' && layer.frequency > 1700).length >= 3);
  assert.ok(createShotPlan('garand').layers.every(layer => layer.kind !== 'tone' || layer.frequency < 1700));
  for (const weapon of WEAPONS.filter(weapon => weapon.id !== 'garand')) assert.equal(createMechanicalPlan(weapon, 'clip'), null);
});

test('a blocked trigger cannot sound like an empty, cocked action', () => {
  for (const weapon of WEAPONS) {
    const empty = createMechanicalPlan(weapon, 'dryfire', {event: {reason: 'empty'}});
    const energy = plan => plan.layers.reduce((sum, layer) => sum + layer.gain ** 2 * layer.duration, 0);
    for (const reason of ['safety', 'open', 'uncocked', 'jammed', 'incomplete']) {
      const blocked = createMechanicalPlan(weapon, 'dryfire', {event: {reason}});
      validPlan(blocked);
      assert.ok(energy(blocked) < energy(empty) * .15, `${weapon.id}/${reason}: invented full hammer drop`);
    }
  }
});

test('case landings follow ejection, distinguish live rounds and surfaces, and exclude BBs and muskets', () => {
  for (const id of ['red-ryder', 'brown-bess']) assert.equal(createMechanicalPlan(id, 'casing'), null);
  for (const weapon of WEAPONS.filter(w => !['red-ryder', 'brown-bess'].includes(w.id))) {
    assert.equal(createMechanicalPlan(weapon, 'casing', {event: {ejected: 'empty'}}), null);
    const spent = createMechanicalPlan(weapon, 'casing', {event: {ejected: 'spent'}});
    const live = createMechanicalPlan(weapon, 'casing', {event: {ejected: 'live'}});
    const gravel = createMechanicalPlan(weapon, 'casing', {event: {ejected: 'spent', surface: 'gravel'}});
    for (const plan of [spent, live, gravel]) {validPlan(plan);assert.ok(plan.layers.every(layer => layer.at >= .35));}
    assert.notDeepEqual(spent.layers, live.layers);
    assert.notDeepEqual(spent.layers, gravel.layers);
    assert.ok(gravel.layers.every(layer => layer.kind === 'noise'), 'gravel should damp the metal ringing');
  }
});

test('raising, lowering and inspecting preserve the direction of the actual event', () => {
  for (const weapon of WEAPONS) {
    const raised = createMechanicalPlan(weapon, {type: 'aim', aiming: true});
    const lowered = createMechanicalPlan(weapon, {type: 'aim', aiming: false});
    const inspect = createMechanicalPlan(weapon, {type: 'inspect', inspecting: true});
    const returned = createMechanicalPlan(weapon, {type: 'inspect', inspecting: false});
    for (const plan of [raised, lowered, inspect, returned]) validPlan(plan);
    assert.notDeepEqual(raised.layers, lowered.layers);
    assert.notDeepEqual(inspect.layers, returned.layers);
  }
});

test('the final Garand ping follows the report and retains a complete audible tail', () => {
  const normal = createMechanicalPlan('garand', 'clip');
  const final = createMechanicalPlan('garand', 'clip', {event: {afterShot: true}});
  validPlan(final);
  close(final.layers[0].at, normal.layers[0].at + .085);
  close(final.duration, normal.duration + .085);
});

test('small movement sounds remain bounded and quieter than firearm handling', () => {
  for (const weapon of WEAPONS) {
    for (const action of ['step', 'steady', 'zoom', 'aim']) {
      const plan = createMechanicalPlan(weapon, action);
      validPlan(plan);
      assert.ok(Math.max(...plan.layers.map(layer => layer.gain)) < .055);
    }
  }
});

test('rimfire has a firm report and heavy guns retain a long low pressure body', () => {
  const energy = plan => plan.layers.reduce((sum,layer)=>sum+layer.gain**2*layer.duration,0);
  const bb = energy(createShotPlan('red-ryder'));
  for (const id of ['ruger-1022','cz457']) assert.ok(energy(createShotPlan(id))>bb*25, `${id} is too close to the BB mix`);
  for (const id of ['barrett','boys','brown-bess']) {
    const plan=createShotPlan(id),body=plan.layers.filter(layer=>layer.role==='concussion');
    assert.equal(body.length,2);
    assert.ok(body.every(layer=>layer.frequency<=360&&layer.duration>.6), `${id}: pressure body must stay below the shot crack`);
    assert.ok(energy(plan)>energy(createShotPlan('ruger-1022'))*3);
  }
});

test('hearing, breath and binocular handling have separate bounded gestures', () => {
  const plans=[];
  for (const [type,event] of [
    ['hearing',{worn:true}],['hearing',{worn:false}],
    ['breath',{phase:'hold'}],['breath',{phase:'release'}],['breath',{phase:'exhausted'}],['breath',{phase:'recovered'}],
    ['binoculars',{raising:true}],['binoculars',{raising:false}],['binocular-zoom',{}],['movement',{}],
  ]) {
    const plan=createMechanicalPlan('remington700',type,{event});validPlan(plan);plans.push(plan);
    assert.ok(plan.layers.every(layer=>layer.gain<.07), `${type}: close gesture overwhelms the report`);
  }
  assert.equal(new Set(plans.map(plan=>JSON.stringify(plan.layers))).size,plans.length);
  const exhausted=createMechanicalPlan('remington700','breath',{event:{phase:'exhausted'}});
  assert.ok(exhausted.layers.every(layer=>layer.kind==='noise'),'recovery is a breath, not a ringing tone');
});

test('timed handling cues describe only the current contact and do not add a whole cycle', () => {
  for (const weapon of WEAPONS) for (const cue of ['grip','reach','align','withdraw','feed']) {
    const plan=createHandlingCuePlan(weapon,{action:'load',cue});validPlan(plan);
    assert.ok(plan.duration<.35&&plan.layers.length<=3);
    assert.ok(plan.layers.every(layer=>layer.role==='foley'));
  }
  for (const cue of ['ram','pour','prime']) {
    validPlan(createHandlingCuePlan('brown-bess',{action:cue,cue}));
    assert.equal(createHandlingCuePlan('glock17',{action:cue,cue}),null);
  }
  assert.equal(createHandlingCuePlan('glock17',{cue:'unknown'}),null);
});
