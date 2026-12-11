import test from 'node:test';
import assert from 'node:assert/strict';
import { compactInteraction, compactFieldMessage, battleCue } from '../public/battle-hud.mjs';
import { InputController } from '../public/input.mjs';

test('compact cues retain critical task conditions without repeating the officer paragraph',()=>{
  assert.match(compactInteraction('The bay is contested — defenders are still inside'),/contested.*defenders/);
  assert.match(compactInteraction('Recover your wounded squadmate before withdrawing'),/Recover.*wounded/);
  assert.match(compactInteraction('Help Jakob Stein'),/Hold Help.*Jakob Stein/);
  assert.match(compactInteraction('Jakob and Ernst are moving along the captured trench'),/Wait.*Jakob.*Ernst/);
  assert.equal(compactFieldMessage('Feldwebel Weber: “Stay below the parapet.”'),'');
  assert.match(compactFieldMessage('Incoming artillery — take cover.'),/Incoming artillery.*take cover/);
});

test('artillery warnings remain visible during a timed hold and do not inherit its progress bar',()=>{
  const hold={interaction:'Hold the line · 55 s',interactionProgress:.4};
  const warning=battleCue(hold,'Artillery barrage — take cover.');
  assert.equal(warning.text,'Artillery barrage — take cover.');assert.equal(warning.alert,true);assert.equal(warning.progress,0);
  assert.equal(battleCue(hold).text,hold.interaction);assert.equal(battleCue(hold).progress,.4);
});

test('reading orders preserves touch crouch while releasing fire, movement and sprint',()=>{
  const canvas={style:{},addEventListener(){},removeEventListener(){},getBoundingClientRect(){return{width:390,height:700,left:0,top:0}}};
  const input=new InputController(canvas);input.setEnabled(true);
  input.touchToggles.add('crouch');input.touchToggles.add('sprint');
  input.held.add('KeyW');input.held.add('Mouse0');input.touchHeld.set(7,'interact');
  input.sticks.move.x=1;input.sticks.aim.id=8;input.sticks.aim.amount=1;
  input.setEnabled(false,{preserveCrouch:true});
  assert.equal(input.sample().fire,false);
  input.setEnabled(true);const resumed=input.sample();
  assert.equal(resumed.crouch,true);assert.equal(resumed.sprint,false);
  assert.equal(resumed.fire,false);assert.equal(resumed.interact,false);assert.equal(resumed.moveX,0);assert.equal(resumed.moveY,0);
  input.clear();assert.equal(input.sample().crouch,false);
  input.destroy();
});
