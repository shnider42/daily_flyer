import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {getWeapon, WEAPONS} from '../public/content.mjs';
import {getHandlingProfile} from '../public/handling.mjs';
import {createWeaponModel, createBinocularModel} from '../public/weapons.mjs';

const operation=(weapon,action,progress,from={})=>({...getHandlingProfile(weapon,action),progress,from:{actionOpen:false,feedInserted:true,...from}});
const pose=(model,weapon,action,progress,from={},state={})=>model.update(1/60,{operation:operation(weapon,action,progress,from),state:{actionOpen:false,feedInserted:true,...state}});

test('manual operation poses move the operating hand and mechanism on the operation clock',()=>{
  for(const [id,handName,partName] of [['remington700','rightHand','bolt'],['mosin','rightHand','bolt'],['remington870','leftHand','pump'],['winchester94','rightHand','lever'],['red-ryder','rightHand','lever'],['glock17','leftHand','bolt'],['akm','rightHand','bolt'],['mp5','leftHand','chargingHandle'],['fal','leftHand','chargingHandle'],['trg42','rightHand','bolt'],['marlin1895','rightHand','lever'],['lahti-l39','leftHand','chargingHandle'],['xm109','rightHand','bolt'],['kestrel-coil','rightHand','bolt'],['helios-plasma','rightHand','bolt'],['vesper-sonic','leftHand','pump']]){
    const weapon=getWeapon(id),model=createWeaponModel(weapon),hand=model.parts[handName],part=model.parts[partName];
    const handRest=hand.position.clone(),partRest=part.position.clone(),rotationRest=part.quaternion.clone();
    pose(model,weapon,'cycle',0);assert.ok(hand.position.distanceTo(handRest)<1e-8,`${id} jumped at start`);
    pose(model,weapon,'cycle',.42,{}, {actionOpen:true});
    assert.ok(hand.position.distanceTo(handRest)>.02,`${id} did not reach operating part`);
    assert.ok(part.position.distanceTo(partRest)>.03||1-Math.abs(part.quaternion.dot(rotationRest))>.04,`${id} mechanism remained static`);
    const middle=part.position.clone();pose(model,weapon,'cycle',.43,{}, {actionOpen:true});
    assert.ok(part.position.distanceTo(middle)<.01,`${id} jumped when action state changed`);
    pose(model,weapon,'cycle',1);assert.ok(hand.position.distanceTo(handRest)<1e-8,`${id} hand did not return`);
    model.dispose();
  }
});

test('magazine transfers stay visible through the state milestone and use the correct insertion side',()=>{
  for(const id of ['glock17','remington700','boys','barrett','garand','m249','akm','mp5','fal','trg42','lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic']){
    const weapon=getWeapon(id),model=createWeaponModel(weapon),mag=model.parts.magazine,rest=mag.position.clone();
    pose(model,weapon,'load',.25,{feedInserted:false},{feedInserted:false});
    assert.equal(mag.visible,true,`${id} held feed missing`);
    assert.ok(id==='boys'||id==='garand'||weapon.feedPosition==='top'?mag.position.y>rest.y:mag.position.y<rest.y,`${id} incorrect insertion side`);
    pose(model,weapon,'load',.619,{feedInserted:false},{feedInserted:false});const before=mag.position.clone();
    pose(model,weapon,'load',.621,{feedInserted:false},{feedInserted:true});
    assert.ok(mag.position.distanceTo(before)<.002,`${id} jumped at feed insertion`);
    pose(model,weapon,'unload',.7,{feedInserted:true},{feedInserted:false});assert.equal(mag.visible,true,`${id} vanished before being carried away`);
    pose(model,weapon,'unload',1,{feedInserted:true},{feedInserted:false});assert.equal(mag.visible,false);
    model.dispose();
  }
});

test('fixed-feed cartridges and musket charge, ramrod and lock have distinct visible gestures',()=>{
  for(const id of ['winchester94','remington870','mosin','marlin1895']){
    const weapon=getWeapon(id),model=createWeaponModel(weapon);
    pose(model,weapon,'load',.42);
    assert.ok(id==='mosin'?model.parts.stripperClip.visible:model.parts.heldRound.visible,`${id} ammunition transfer missing`);
    pose(model,weapon,'unload',.42);assert.ok(model.parts.heldRound.visible,`${id} removal was hidden until the round was already out`);
    model.update(1/60,{state:{actionOpen:false,feedInserted:true}});assert.equal(model.parts.heldRound.visible,false);
    if(model.parts.stripperClip)assert.equal(model.parts.stripperClip.visible,false);
    model.dispose();
  }
  const weapon=getWeapon('brown-bess'),model=createWeaponModel(weapon),rest=model.parts.ramrod.position.clone();
  pose(model,weapon,'powder',.48);assert.equal(model.parts.chargePacket.visible,true);assert.equal(model.parts.heldRound.visible,false);
  pose(model,weapon,'load',.42);assert.equal(model.parts.heldRound.visible,true);assert.equal(model.parts.chargePacket.visible,false);
  pose(model,weapon,'single',.42);assert.equal(model.parts.heldRound.visible,true,'single-projectile action lost its muzzle-loading pose');
  pose(model,weapon,'ram',.42);const first=model.parts.ramrod.position.clone();assert.ok(first.distanceTo(rest)>.3);
  pose(model,weapon,'ram',.54);assert.ok(model.parts.ramrod.position.distanceTo(first)>.05,'ramrod does not stroke');
  pose(model,weapon,'prime',.44);assert.ok(model.parts.frizzen.rotation.x<-.8);assert.ok(model.parts.rightHand.position.y>0);
  model.update(1/60,{state:{actionOpen:false,feedInserted:true}});assert.ok(model.parts.ramrod.position.equals(rest));assert.equal(model.parts.chargePacket.visible,false);
  model.dispose();
});

test('left charging handles stay still during shots while the independent bolts reciprocate',()=>{
  for(const id of ['mp5','fal']){
    const weapon=getWeapon(id),model=createWeaponModel(weapon),handle=model.parts.chargingHandle,bolt=model.parts.bolt;
    const handleRest=handle.position.clone(),boltRest=bolt.position.clone(),rightRest=model.parts.rightHand.position.clone();
    model.update(1/60,{recoil:1,state:{actionOpen:false,feedInserted:true}});
    assert.ok(handle.position.equals(handleRest),`${id} charging handle reciprocated on firing`);
    assert.ok(bolt.position.z>boltRest.z+.05,`${id} internal bolt remained still`);
    pose(model,weapon,'cycle',.43,{}, {actionOpen:true});
    assert.ok(handle.position.z>handleRest.z+.08,`${id} handle did not draw back`);
    assert.ok(model.parts.leftHand.position.x<-.05,`${id} operating hand reached the wrong side`);
    assert.ok(model.parts.rightHand.position.equals(rightRest),`${id} trigger hand was unnecessarily displaced`);
    pose(model,weapon,'cycle',1);
    assert.ok(handle.position.equals(handleRest));assert.ok(bolt.position.equals(boltRest));model.dispose();
  }
});

test('rocking rifle magazines rotate into their seats without losing the retained cartridge',()=>{
  for(const id of ['akm','fal']){
    const weapon=getWeapon(id),model=createWeaponModel(weapon),mag=model.parts.magazine,rest=mag.userData.restRotation.clone();
    pose(model,weapon,'load',.22,{feedInserted:false},{feedInserted:false,chamber:'live'});
    const tilted=mag.rotation.x;assert.ok(Math.abs(tilted-rest.x)>.20,`${id} magazine did not rock`);
    pose(model,weapon,'load',.62,{feedInserted:false},{feedInserted:true,chamber:'live'});
    assert.ok(Math.abs(mag.rotation.x-rest.x)<1e-8,`${id} magazine did not seat at contact`);
    assert.equal(model.parts.heldRound.visible,false,`${id} loaded chamber rendered a floating round`);model.dispose();
  }
});

test('hearing-protection reach and binoculars are visible independent equipment gestures',()=>{
  const model=createWeaponModel(getWeapon('ruger-1022')),rest=model.parts.leftHand.position.clone();
  model.update(1/60,{hearingEquip:1});assert.ok(model.parts.leftHand.position.y>.20);assert.ok(model.parts.leftHand.position.z>.3);
  model.update(1/60,{hearingEquip:0});assert.ok(model.parts.leftHand.position.equals(rest));model.dispose();
  const binoculars=createBinocularModel();binoculars.group.position.copy(binoculars.suggestedPosition);const root=binoculars.group.position.clone();
  binoculars.update(1/60,{raise:0});assert.equal(binoculars.group.visible,false);
  binoculars.update(1/60,{raise:.5});const y=binoculars.group.children[0].position.y;assert.equal(binoculars.group.visible,true);
  binoculars.update(1/60,{raise:1});assert.ok(binoculars.group.children[0].position.y>y);assert.ok(binoculars.group.position.equals(root));
  binoculars.dispose();binoculars.dispose();
});

test('all firearm handling transforms stay finite and the authored root remains untouched',()=>{
  for(const weapon of WEAPONS){
    const model=createWeaponModel(weapon);model.group.position.set(.2,-.3,-.4);const root=model.group.position.clone();
    const actions=weapon.action==='muzzle'?['powder','load','ram','prime','unload','clear']:['cycle','open','close','eject','load','unload','single','clear'];
    for(const action of actions)for(const progress of [0,.15,.35,.62,.76,.91,1]){
      pose(model,weapon,action,progress);
      model.group.traverse(object=>{for(const value of [...object.position.toArray(),...object.quaternion.toArray(),...object.scale.toArray()])assert.ok(Number.isFinite(value),`${weapon.id} ${action} ${progress}`);});
      assert.ok(model.group.position.equals(root));
    }
    model.dispose();
  }
});
