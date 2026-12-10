import test from 'node:test';
import assert from 'node:assert/strict';
import {freshCampaign,normalizeSave,normalizeSettings,recordDecision,leftService,endingAccount} from '../public/state.mjs';
test('malformed saves cannot select absent chapters or inject object flags',()=>{const s=normalizeSave({version:1,chapterIndex:999,flags:{leaveEarly:true,unsafe:{x:1}},completed:['a','a',8]},20);assert.equal(s.chapterIndex,19);assert.deepEqual(s.completed,['a']);assert.deepEqual(s.flags,{leaveEarly:true});assert.equal(normalizeSave({version:2}),null)});
test('a committed choice is idempotent across page reload and continuation',()=>{const s=freshCampaign();const a={id:'leave',label:'Leave',remember:'leaveEarly',value:true};const b={id:'stay',label:'Stay',remember:'stay',value:true};const c={id:'c',title:'East',decision:{options:[a,b]}};recordDecision(s,c,a);recordDecision(s,c,b);assert.equal(s.decisions.length,1);assert.equal(s.flags.stay,undefined);assert.equal(leftService(s),true);assert.match(endingAccount(s)[0],/before its final collapse/)});
test('settings are constrained and invalid numeric inputs stay safe',()=>{const s=normalizeSettings({volume:NaN,touchOpacity:-20,touchScale:500,difficulty:'unknown',muted:'false'});assert.equal(s.volume,.48);assert.equal(s.touchOpacity,.12);assert.equal(s.touchScale,1.35);assert.equal(s.difficulty,'story');assert.equal(s.muted,false)});
test('scene positions survive a save without accepting malformed indexes or replacing choices',()=>{
  const saved={...freshCampaign(),chapterIndex:4,flags:{keepNotebook:true},storyPositions:{'last-offensive:intro':3,'household:aftermath':2,'bad:other':5,'negative:intro':-1,'string:intro':'2','huge:intro':1000}};
  const loaded=normalizeSave(JSON.parse(JSON.stringify(saved)),22);
  assert.deepEqual(loaded.storyPositions,{'last-offensive:intro':3,'household:aftermath':2});
  assert.equal(loaded.chapterIndex,4);assert.equal(loaded.flags.keepNotebook,true);
  const older=normalizeSave({version:1,chapterIndex:9,flags:{shelterNeighbour:true}},22);
  assert.deepEqual(older.storyPositions,{});assert.equal(older.chapterIndex,9);assert.equal(older.flags.shelterNeighbour,true);
});
