import test from 'node:test';
import assert from 'node:assert/strict';
import {freshCampaign,normalizeSave,normalizeSettings,recordDecision,leftService,endingAccount,readInterwarPreview,writeInterwarPreview,SAVE_KEY,INTERWAR_PREVIEW_KEY} from '../public/state.mjs';
import {CivilianWorld,INTERWAR_MAP} from '../public/interwar-model.mjs';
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
test('an optional civilian checkpoint survives without changing authored choices or old saves',()=>{
  const world=new CivilianWorld({seed:1926});
  const raw={...freshCampaign(),chapterIndex:5,phase:'civilian',flags:{verifyNews:false,preserveLetters:true},interwarEpisodes:{'years-between':{...world.serialize(),player:{...INTERWAR_MAP.points.kit,facing:0}},unrelated:{version:1,phase:'complete'}}};
  const loaded=normalizeSave(JSON.parse(JSON.stringify(raw)),22);
  assert.equal(loaded.phase,'civilian');assert.equal(loaded.interwarEpisodes['years-between'].player.x,INTERWAR_MAP.points.kit.x);
  assert.deepEqual(loaded.flags,{verifyNews:false,preserveLetters:true});assert.deepEqual(Object.keys(loaded.interwarEpisodes),['years-between']);
  const old=normalizeSave({version:1,chapterIndex:5,flags:{verifyNews:false}},22);
  assert.deepEqual(old.interwarEpisodes,{});assert.equal(old.flags.verifyNews,false);
});
test('the neighborhood preview resumes from a separate storage key and never replaces campaign progress',()=>{
  const campaign=JSON.stringify({...freshCampaign(),chapterIndex:1,flags:{preserveLetters:true}});
  const values=new Map([[SAVE_KEY,campaign]]),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  const checkpoint=new CivilianWorld({seed:17}).serialize();
  assert.equal(writeInterwarPreview(storage,checkpoint),true);assert.deepEqual(readInterwarPreview(storage),checkpoint);
  assert.equal(values.get(SAVE_KEY),campaign);
  values.set(INTERWAR_PREVIEW_KEY,'corrupt');assert.equal(readInterwarPreview(storage),null);assert.equal(values.get(SAVE_KEY),campaign);
  assert.equal(writeInterwarPreview(storage,{phase:'complete'}),false);assert.equal(values.get(INTERWAR_PREVIEW_KEY),'corrupt');
});
