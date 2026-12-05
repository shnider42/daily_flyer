import test from 'node:test';
import assert from 'node:assert/strict';
import {WEAPONS,getWeapon} from '../public/content.mjs';
import {WEAPON_ACOUSTIC_DETAILS,createReportDetailLayers} from '../public/acoustic-signatures.mjs';
import {createShotPlan,createMechanicalPlan} from '../public/audio-profiles.mjs';
import {createImpactPlan} from '../public/impact-audio.mjs';
import {WEAPON_SAMPLE_MAP} from '../public/audio-samples.mjs';
import {resolveTargetImpact,createTargetDamage} from '../public/target-response.mjs';

const materials={paper:'tear',cardboard:'tear',steel:'perforate',tin:'split',glass:'shatter',ceramic:'shatter',wood:'split',concrete:'shatter',water:'burst',earth:'thud'};
const contact=(material,outcome,weaponId)=>({material,outcome,weaponId,strength:.68,ring:.3,debris:.73,impulse:.62,remainingIntegrity:.4,thicknessMm:8,grade:'mild'});

test('all 25 gun reports retain a quiet structural body and textured gas or energy decay',()=>{
  assert.deepEqual(Object.keys(WEAPON_ACOUSTIC_DETAILS).sort(),WEAPONS.map(w=>w.id).sort());
  for(const weapon of WEAPONS){
    const details=createReportDetailLayers(weapon),plan=createShotPlan(weapon);
    assert.equal(details.length,2);assert.equal(plan.layers.filter(layer=>layer.role==='signature').length,2);
    assert.ok(Object.isFrozen(WEAPON_ACOUSTIC_DETAILS[weapon.id]));
    assert.ok(details.every(layer=>layer.gain>0&&layer.gain<.1));
    assert.ok(details.every(layer=>layer.attack>0&&layer.hold>0&&layer.attack+layer.hold<layer.duration));
    assert.ok(plan.layers.length<=14);
  }
  assert.equal(new Set(WEAPONS.map(w=>JSON.stringify(createReportDetailLayers(w)))).size,25);
  assert.deepEqual(createReportDetailLayers('no-such-weapon'),[]);
});

test('new authored reports are separate identities, with actual manual charging and reset sounds',()=>{
  const newIds=['lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic'];
  for(const id of newIds){
    assert.equal(WEAPON_SAMPLE_MAP[id].category,'authored');assert.equal(WEAPON_SAMPLE_MAP[id].shot,undefined);
    const plan=createShotPlan(id);assert.ok(plan.layers.length>=10);assert.ok(plan.duration>.4);
    assert.ok(plan.layers.some(layer=>layer.kind==='noise'&&layer.role==='signature'));
    for(const action of ['open','close','cycle','load','unload','single','dryfire']){
      const gesture=createMechanicalPlan(id,action);assert.ok(gesture.layers.length<=14&&gesture.duration<1.5,`${id}/${action}`);
      assert.ok(gesture.layers.every(layer=>layer.role==='mechanism'));
    }
  }
  for(const id of ['kestrel-coil','vesper-sonic'])assert.ok(createShotPlan(id).layers.every(layer=>layer.role!=='mechanism'),'manual mechanism cannot cycle inside its shot');
  assert.ok(createShotPlan('helios-plasma').layers.some(layer=>layer.kind==='noise'&&layer.hold>=.045),'thermal roar has a sustained envelope');
  const sounds=newIds.map(id=>JSON.stringify(createShotPlan(id).layers));assert.equal(new Set(sounds).size,5);
});

for(const[material,outcome]of Object.entries(materials))test(`all 25 ${material} contacts preserve material identity, projectile timbre and bounded aftermath`,()=>{
  const identities=[];
  for(const weapon of WEAPONS){
    const response=Object.freeze(contact(material,outcome,weapon.id));
    const before=JSON.stringify(response),plan=createImpactPlan(material,{response});
    assert.equal(plan.material,material);assert.equal(plan.sourceWeaponId,weapon.id);assert.equal(JSON.stringify(response),before);
    assert.ok(plan.layers.some(layer=>layer.role==='settling'));assert.ok(plan.layers.length<=10,`${weapon.id}/${material}: ${plan.layers.length} layers`);
    assert.ok(plan.duration>0&&plan.duration<1.5);
    for(const layer of plan.layers){
      for(const key of ['at','duration','gain','frequency'])assert.ok(Number.isFinite(layer[key]),`${weapon.id}/${material}/${key}`);
      assert.ok(layer.gain>0&&layer.gain<=.48&&layer.frequency>=20&&layer.frequency<10000);
    }
    identities.push(JSON.stringify(plan.layers));
  }
  assert.equal(new Set(identities).size,25,`${material}: weapon impacts collapsed to the same sound`);
});

test('fictional material reactions retain physical target sound and add the matching energy texture',()=>{
  for(const[material,outcome]of Object.entries(materials)){
    const coil=createImpactPlan(material,{response:contact(material,outcome,'kestrel-coil')});
    const plasma=createImpactPlan(material,{response:contact(material,outcome,'helios-plasma')});
    const sonic=createImpactPlan(material,{response:contact(material,outcome,'vesper-sonic')});
    for(const plan of [coil,plasma,sonic])assert.ok(plan.layers.some(l=>l.role==='contact'));
    assert.ok(coil.layers.some(l=>l.role==='induction-contact'));
    assert.ok(plasma.layers.some(l=>['steam','metal-sizzle','thermal-spall','scorch'].includes(l.role)));
    assert.ok(sonic.layers.some(l=>l.role==='pressure-rebound'));
  }
  const wet=createImpactPlan('water',{response:contact('water','burst','helios-plasma')});
  const steel=createImpactPlan('steel',{response:contact('steel','perforate','helios-plasma')});
  assert.ok(wet.layers.some(l=>l.role==='steam'));assert.ok(steel.layers.some(l=>l.role==='metal-sizzle'));
});

test('none of the expanded effects invents impact audio through an existing hole or zero contact',()=>{
  for(const weapon of WEAPONS)for(const[material,outcome]of Object.entries(materials)){
    const response=contact(material,outcome,weapon.id);
    assert.equal(createImpactPlan(material,{response:{...response,outcome:'pass-through'}}),null);
    assert.equal(createImpactPlan(material,{response:{...response,strength:0}}),null);
    assert.equal(createImpactPlan(material,{response:{...response,contact:false}}),null);
  }
});

test('an explicit resolved effect mode survives ID lookup while unknown input remains bounded',()=>{
  const plan=createImpactPlan('wood',{response:{...contact('wood','split','future-model'),effectKind:'plasma',heat:.7}});
  assert.equal(plan.effectKind,'plasma');assert.ok(plan.layers.some(layer=>layer.role==='scorch'));
  for(const value of [NaN,Infinity,-100,1000]){
    const p=createImpactPlan('water',{response:{...contact('water','burst',getWeapon('helios-plasma').id),heat:value,strength:value}});
    if(p)assert.ok(p.layers.every(layer=>Number.isFinite(layer.gain)&&layer.gain<=.48));
  }
});

test('real energy outcomes survive target resolution into material audio without inventing a puncture',()=>{
  const cases=[
    ['helios-plasma','paper','char'],['helios-plasma','cardboard','char'],
    ['helios-plasma','wood','scorch'],['helios-plasma','steel','scorch'],
    ['helios-plasma','water','steam'],['helios-plasma','concrete','spall'],
    ['vesper-sonic','steel','resonate'],['vesper-sonic','tin','crumple'],
    ['vesper-sonic','wood','fracture'],['vesper-sonic','concrete','fracture'],
  ];
  for(const[id,material,expected]of cases){
    const weapon=getWeapon(id),response=resolveTargetImpact(weapon,{material,width:1,height:1,thicknessMm:material==='wood'?25:material==='concrete'?100:8,grade:'mild'},{velocity:{x:0,y:0,z:-weapon.velocity},normal:{x:0,y:0,z:1}},createTargetDamage());
    assert.equal(response.outcome,expected,`${id}/${material}: changed fixture`);
    const plan=createImpactPlan(material,{response});
    assert.equal(plan.outcome,response.outcome,`${id}/${material}: audio replaced the actual outcome`);
    assert.equal(plan.effectKind,response.effectKind);assert.equal(plan.perforated,response.perforated);
    assert.ok(plan.layers.length<=10&&plan.duration<1.5);
    if(expected==='scorch'||expected==='resonate')assert.ok(!plan.layers.some(l=>l.role==='rupture'),'surface energy must not sound like a punched hole');
    if(expected==='char'||expected==='spall'||expected==='crumple'||expected==='fracture')assert.ok(plan.layers.some(l=>l.role===expected));
    if(expected==='steam')assert.ok(plan.layers.some(l=>l.role==='steam')&&plan.layers.some(l=>l.role==='fluid'));
  }
});

test('all 250 actual resolved material contacts preserve their outcome in the audio plan',()=>{
  for(const weapon of WEAPONS)for(const material of Object.keys(materials)){
    const response=resolveTargetImpact(weapon,{material,width:1,height:1,thicknessMm:8,grade:'mild'},{velocity:{x:0,y:0,z:-weapon.velocity},normal:{x:0,y:0,z:1}},createTargetDamage());
    const plan=createImpactPlan(material,{response});
    assert.ok(plan,`${weapon.id}/${material}: missing audio`);
    assert.equal(plan.outcome,response.outcome,`${weapon.id}/${material}: discarded ${response.outcome}`);
    assert.ok(plan.layers.length<=10&&plan.duration<1.5);
  }
});

test('a destroyed steaming jug retains its steam outcome and gains the resolved rupture splash within budget',()=>{
  const response=resolveTargetImpact(getWeapon('helios-plasma'),{material:'water',width:1,height:1},{},{...createTargetDamage(),integrity:.02});
  assert.equal(response.outcome,'steam');assert.equal(response.destroyed,true);
  const plan=createImpactPlan('water',{response});
  assert.equal(plan.outcome,'steam');assert.ok(plan.layers.some(l=>l.role==='splash'));assert.ok(plan.layers.some(l=>l.role==='steam'));
  assert.ok(plan.layers.length<=10);
});
