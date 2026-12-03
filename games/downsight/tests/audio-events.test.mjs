import test from 'node:test';
import assert from 'node:assert/strict';
import {Firearm} from '../public/sim.mjs';

const act=(gun,action)=>{
  gun.tick(10);gun.drainEvents();let result=gun.perform(action);
  if(result.type==='actionstart')gun.tick(result.duration);
  const events=gun.drainEvents();
  if(result.type==='actionstart')result=events.findLast(event=>event.type==='actionend'&&event.operationId===result.operationId);
  return {result,events};
};
const prepared=id=>new Firearm(id,{prepared:true,jams:false});

test('Garand final report precedes its one and only clip-ejection cue',()=>{
  const gun=prepared('garand');
  for(let i=0;i<7;i++){
    const {events}=act(gun,'fire');
    assert.deepEqual(events.map(e=>e.type),['shot']);
    assert.equal(events[0].lastRound,false);
  }
  const {result,events}=act(gun,'fire');
  assert.equal(result.type,'shot');
  assert.deepEqual(events.map(e=>e.type),['shot','clip']);
  assert.equal(events[0].lastRound,true);
  assert.equal(events[0].ejected,'spent');
  assert.equal(events[1].afterShot,true);
  assert.deepEqual(gun.drainEvents(),[],'audio consumption must not replay the clip');
  assert.ok(act(gun,'fire').events.every(e=>e.type!=='shot'&&e.type!=='clip'));
});

test('manual firearms retain a spent case until the actual operating gesture',()=>{
  for(const id of ['cz457','remington700','winchester94','mosin','boys','remington870','trg42','marlin1895']){
    const gun=prepared(id);
    const shot=act(gun,'fire');
    assert.equal(shot.result.ejected,null,`${id}: shot must not invent ejection`);
    assert.equal(gun.snapshot.chamber,'spent');
    assert.equal(act(gun,'fire').result.type,'dryfire');
    const cycle=act(gun,'cycle');
    assert.equal(cycle.result.ejected,'spent');
    assert.equal(cycle.result.chambered,true);
    assert.deepEqual(cycle.events.filter(e=>e.type==='mechanical').map(e=>e.action),['open','close']);
    assert.equal(cycle.events.filter(e=>e.type==='mechanical'&&e.ejected==='spent').length,1);
  }
});

test('automatic operating events describe spent ejection and empty last-round state',()=>{
  for(const id of ['ruger-1022','glock17','m1911','glock22','barrett','m249','akm','mp5','fal']){
    const gun=prepared(id);let event;
    for(let i=0;i<gun.weapon.capacity;i++){
      event=act(gun,'fire').result;
      assert.equal(event.type,'shot');assert.equal(event.ejected,'spent');
      assert.equal(event.lastRound,i===gun.weapon.capacity-1);
    }
    assert.equal(event.lastRound,true);
    assert.equal(gun.snapshot.chamber,'empty');
    assert.equal(gun.snapshot.rounds,0);
  }
});

test('early cycling and explicit ejection retain live-round metadata for the audio layer',()=>{
  for(const action of ['cycle','open','eject']){
    const gun=prepared('remington700');
    const {result}=act(gun,action);
    assert.equal(result.ejected,'live',action);
    const follow=act(gun,'eject');
    if(action==='cycle')assert.equal(follow.result.ejected,'live');
    else assert.equal(follow.result.type,'blocked','an empty chamber must not create another landing');
  }
});

test('an empty operating gesture cannot imply a falling cartridge',()=>{
  const gun=new Firearm('remington700',{jams:false});
  const cycle=act(gun,'cycle').result;
  assert.equal(cycle.ejected,'empty');assert.equal(cycle.chambered,false);
  const open=act(gun,'open').result;
  assert.equal(open.ejected,'empty');
  const close=act(gun,'close').result;
  assert.equal(close.chambered,false);
});

test('BB and muzzle-loading shots do not claim cartridge ejection',()=>{
  for(const id of ['red-ryder','brown-bess']){
    const gun=prepared(id),shot=act(gun,'fire').result;
    assert.equal(shot.type,'shot');assert.equal(shot.ejected,null);
    assert.equal(gun.snapshot.chamber,'empty');
    if(id==='red-ryder')assert.equal(act(gun,'cycle').result.ejected,'empty');
  }
});

test('trigger reasons separate a blocked mechanism from an empty trigger event',()=>{
  const gun=prepared('glock17');
  assert.equal(gun.perform('safety').virtual,true);
  assert.equal(act(gun,'fire').result.reason,'safety');
  gun.perform('safety');
  act(gun,'open');assert.equal(act(gun,'fire').result.reason,'open');
  act(gun,'close');gun.jammed=true;
  assert.equal(act(gun,'fire').result.reason,'jammed');
  const empty=new Firearm('glock17',{jams:false});
  assert.equal(act(empty,'fire').result.reason,'uncocked');
  act(empty,'cycle');assert.equal(act(empty,'fire').result.reason,'empty');
  const muzzle=new Firearm('brown-bess',{jams:false});
  assert.equal(act(muzzle,'fire').result.reason,'incomplete');
});

test('cooldown input cannot create duplicate report or handling audio events',()=>{
  const gun=prepared('glock17');
  gun.perform('fire');gun.drainEvents();
  for(const action of ['fire','cycle','load','open','close']){
    const result=gun.perform(action);
    assert.equal(result.type,'blocked');assert.equal(result.ok,false);
  }
  assert.ok(gun.drainEvents().every(e=>e.type==='blocked'));
});

test('view and virtual-safety transitions preserve state direction without changing ammunition',()=>{
  const gun=prepared('glock17'),before=gun.snapshot;
  for(const [action,key] of [['aim','aiming'],['inspect','inspecting'],['safety','safety']]){
    const on=gun.perform(action),off=gun.perform(action);
    assert.equal(on[key],true);assert.equal(off[key],false);
    assert.equal(gun.snapshot.chamber,before.chamber);assert.equal(gun.snapshot.rounds,before.rounds);
  }
});

test('clear emits retained cartridge metadata but a musket stoppage does not eject its projectile',()=>{
  const gun=new Firearm('glock17',{prepared:true,rng:()=>0});
  assert.equal(act(gun,'fire').result.type,'jam');
  assert.equal(act(gun,'clear').result.ejected,'live');
  const muzzle=new Firearm('brown-bess',{prepared:true,rng:()=>0});
  assert.equal(act(muzzle,'fire').result.type,'jam');
  const clear=act(muzzle,'clear').result;
  assert.equal(clear.ejected,null);assert.equal(muzzle.snapshot.projectile,true);
});
