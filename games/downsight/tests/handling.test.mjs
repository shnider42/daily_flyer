import test from 'node:test';
import assert from 'node:assert/strict';
import {Firearm} from '../public/sim.mjs';
import {WEAPONS} from '../public/content.mjs';
import {getHandlingProfile} from '../public/handling.mjs';

const prepared=id=>new Firearm(id,{prepared:true,jams:false});
const physical=s=>Object.fromEntries(['chamber','rounds','feedInserted','actionOpen','needsCycle','jammed','powder','projectile','rammed','primed','condition','cooldown'].map(k=>[k,s[k]]));
const complete=(gun,action)=>{const start=gun.perform(action);assert.equal(start.ok,true);gun.tick(start.duration??10);return gun.drainEvents();};

test('magazine removal changes the feed at contact, then finishes returning to grip',()=>{
  const gun=prepared('glock17'),before=gun.snapshot;
  const start=gun.perform('unload'),op=gun.snapshot.operation;
  assert.equal(start.type,'actionstart');assert.equal(op.action,'unload');assert.equal(op.progress,0);
  assert.equal(gun.rounds,before.rounds);assert.equal(gun.feedInserted,true);assert.equal(gun.chamber,'live');
  assert.deepEqual(gun.drainEvents().map(e=>e.type),['actionstart','handling']);
  gun.tick(op.duration*(op.commitAt-.01));
  assert.equal(gun.feedInserted,true);assert.equal(gun.rounds,before.rounds);
  assert.ok(gun.drainEvents().every(e=>e.type!=='mechanical'));
  gun.tick(op.duration*.02);
  assert.equal(gun.feedInserted,false);assert.equal(gun.rounds,0);assert.equal(gun.chamber,'live');assert.ok(gun.snapshot.operation);
  assert.deepEqual(gun.drainEvents().filter(e=>e.type==='mechanical').map(e=>e.action),['unload']);
  assert.equal(gun.ready,false);assert.equal(gun.perform('fire').type,'blocked');
  gun.tick(op.duration);assert.equal(gun.snapshot.operation,null);assert.equal(gun.ready,true);
});

test('manual cycle visibly extracts before feeding and has one casing event',()=>{
  const gun=prepared('remington700');gun.perform('fire');gun.tick(1);gun.drainEvents();
  const rounds=gun.rounds,start=gun.perform('cycle'),op=gun.snapshot.operation;
  assert.equal(gun.chamber,'spent');assert.equal(gun.actionOpen,false);
  gun.tick(op.duration*(op.ejectAt+.01));
  assert.equal(gun.chamber,'empty');assert.equal(gun.actionOpen,true);assert.equal(gun.rounds,rounds);
  const extracted=gun.drainEvents().filter(e=>e.type==='mechanical');
  assert.equal(extracted.length,1);assert.equal(extracted[0].action,'open');assert.equal(extracted[0].ejected,'spent');assert.equal(extracted[0].operationAction,'cycle');
  gun.tick(op.duration*(op.closeAt-op.ejectAt));
  assert.equal(gun.actionOpen,false);assert.equal(gun.chamber,'live');assert.equal(gun.rounds,rounds-1);assert.equal(gun.ready,false);
  const closed=gun.drainEvents().filter(e=>e.type==='mechanical');
  assert.equal(closed.length,1);assert.equal(closed[0].action,'close');assert.equal(closed[0].chambered,true);assert.equal(closed[0].ejected,undefined);
  gun.tick(op.duration);assert.equal(gun.ready,true);
  assert.equal(gun.drainEvents().filter(e=>e.type==='actionend'&&e.operationId===start.operationId).length,1);
});

test('explicit ejection leaves the action open until a separate closing gesture',()=>{
  const gun=prepared('remington870'),rounds=gun.rounds,start=gun.perform('eject'),op=gun.snapshot.operation;
  gun.tick(op.duration*(op.commitAt-.01));
  assert.equal(gun.chamber,'live');assert.equal(gun.actionOpen,false);
  gun.tick(op.duration*.02);
  assert.equal(gun.chamber,'empty');assert.equal(gun.actionOpen,true);assert.equal(gun.needsCycle,true);assert.equal(gun.rounds,rounds);
  gun.tick(start.duration);assert.equal(gun.actionOpen,true);assert.equal(gun.perform('fire').reason,'open');
  const events=gun.drainEvents();assert.equal(events.filter(e=>e.type==='mechanical'&&e.ejected==='live').length,1);
  complete(gun,'close');assert.equal(gun.actionOpen,false);assert.equal(gun.chamber,'live');assert.equal(gun.rounds,rounds-1);
});

test('conflicting physical actions cannot overwrite a pending operation',()=>{
  const gun=prepared('barrett'),start=gun.perform('unload');
  for(const action of ['fire','cycle','load','unload','clear','eject','open','close','single','maintain'])assert.equal(gun.perform(action).type,'blocked',action);
  assert.equal(gun.snapshot.operation.id,start.operationId);assert.equal(gun.snapshot.operation.action,'unload');
  assert.equal(gun.perform('aim').aiming,true);assert.equal(gun.perform('inspect').inspecting,true);assert.equal(gun.perform('safety').safety,true);
  gun.tick(10);assert.equal(gun.aiming,true);assert.equal(gun.inspecting,true);assert.equal(gun.safety,true);
  assert.equal(gun.feedInserted,false);assert.equal(gun.chamber,'live');
});

test('large and small ticks produce the same operation state and cue ordering',()=>{
  for(const [id,action] of [['remington700','cycle'],['m249','unload'],['brown-bess','unload'],['glock17','unload'],['akm','unload'],['mp5','cycle'],['fal','cycle'],['trg42','cycle'],['marlin1895','load']]){
    const coarse=prepared(id),fine=prepared(id),duration=coarse.perform(action).duration;fine.perform(action);
    coarse.tick(duration);
    for(let i=0;i<240;i++)fine.tick(duration/240);
    assert.deepEqual(physical(coarse.snapshot),physical(fine.snapshot),id);
    assert.equal(coarse.snapshot.operation,null);assert.equal(fine.snapshot.operation,null);
    const identity=e=>[e.type,e.action,e.cue??null,e.ejected??null,e.phase??null];
    assert.deepEqual(coarse.drainEvents().map(identity),fine.drainEvents().map(identity),id);
  }
});

test('cancelling before contact leaves ammunition in place and no delayed contact follows',()=>{
  const gun=prepared('glock17'),before=physical(gun.snapshot),start=gun.perform('unload');
  gun.tick(start.duration*.2);gun.drainEvents();
  assert.equal(gun.cancelOperation().type,'actioncancel');gun.tick(100);
  assert.deepEqual(physical(gun.snapshot),before);assert.equal(gun.snapshot.operation,null);
  assert.ok(gun.drainEvents().every(e=>e.type==='actioncancel'));
});

test('cancelling after extraction preserves the actual intermediate state',()=>{
  const gun=prepared('mosin'),rounds=gun.rounds,start=gun.perform('cycle');
  gun.tick(start.duration*.45);gun.cancelOperation();gun.drainEvents();gun.tick(50);
  assert.equal(gun.chamber,'empty');assert.equal(gun.actionOpen,true);assert.equal(gun.needsCycle,true);assert.equal(gun.rounds,rounds);
  assert.deepEqual(gun.drainEvents(),[]);
  complete(gun,'close');assert.equal(gun.chamber,'live');assert.equal(gun.rounds,rounds-1);
});

test('prepare cancels queued handling and stale events before setting the prepared state',()=>{
  const gun=prepared('boys'),start=gun.perform('cycle');gun.tick(start.duration*.4);gun.prepare();gun.tick(100);
  assert.equal(gun.snapshot.operation,null);assert.equal(gun.rounds,gun.weapon.capacity-1);assert.equal(gun.chamber,'live');assert.equal(gun.actionOpen,false);
  assert.deepEqual(gun.drainEvents(),[]);
});

test('each musket state changes only during its selected timed action',()=>{
  const gun=new Firearm('brown-bess',{jams:false});
  for(const [action,key] of [['prime','primed'],['load','projectile'],['ram','rammed'],['powder','powder']]){
    const before=physical(gun.snapshot),start=gun.perform(action),op=gun.snapshot.operation;
    assert.equal(start.type,'actionstart');assert.equal(gun[key],false);
    gun.tick(op.duration*(op.commitAt-.01));assert.equal(gun[key],false);
    gun.tick(op.duration*.02);assert.equal(gun[key],true);
    for(const other of ['powder','projectile','rammed','primed'].filter(x=>x!==key))assert.equal(gun[other],before[other],`${action} must not auto-set ${other}`);
    gun.tick(op.duration);assert.equal(gun.snapshot.operation,null);gun.drainEvents();
  }
  assert.equal(gun.ready,true);assert.equal(gun.perform('fire').type,'shot');
});

test('clearing a cartridge stoppage ejects once while musket contents remain in place',()=>{
  const gun=new Firearm('glock17',{prepared:true,rng:()=>0});gun.perform('fire');gun.tick(1);gun.drainEvents();
  const events=complete(gun,'clear');
  assert.equal(events.filter(e=>e.type==='mechanical'&&e.ejected==='live').length,1);
  assert.equal(events.find(e=>e.type==='mechanical'&&e.action==='clear').ejected,null);
  assert.equal(gun.chamber,'empty');assert.equal(gun.jammed,false);
  const muzzle=new Firearm('brown-bess',{prepared:true,rng:()=>0});muzzle.perform('fire');muzzle.tick(1);muzzle.drainEvents();
  const muzzleEvents=complete(muzzle,'clear');
  assert.ok(muzzleEvents.filter(e=>e.type==='mechanical').every(e=>!e.ejected));
  assert.equal(muzzle.projectile,true);assert.equal(muzzle.powder,true);assert.equal(muzzle.primed,false);
});

test('invalid handling requests do not start animations or emit handling cues',()=>{
  const gun=prepared('glock17');
  for(const action of ['load','close','clear','single','powder','ram','prime']){
    assert.equal(gun.perform(action).ok,false);assert.equal(gun.snapshot.operation,null);
    assert.ok(gun.drainEvents().every(e=>e.type==='blocked'));
  }
});

test('all authored timelines are finite and keep actual contacts before completion',()=>{
  for(const weapon of WEAPONS)for(const action of ['cycle','open','close','eject','load','unload','single','clear','powder','ram','prime','maintain']){
    const profile=getHandlingProfile(weapon,action);
    assert.ok(Number.isFinite(profile.duration)&&profile.duration>.4&&profile.duration<8);
    assert.ok(profile.commitAt>0&&profile.commitAt<1);
    assert.ok(profile.cues.every(c=>c.at>0&&c.at<1));
  }
});
