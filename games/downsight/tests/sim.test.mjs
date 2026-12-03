import test from 'node:test';
import assert from 'node:assert/strict';
import {WEAPONS, MODES, getWeapon} from '../public/content.mjs';
import {Firearm} from '../public/sim.mjs';
const act=(gun,action)=>{
  gun.tick(10);const result=gun.perform(action);
  if(result.type!=='actionstart')return result;
  gun.tick(result.duration);
  return gun.drainEvents().findLast(event=>event.type==='actionend'&&event.operationId===result.operationId);
};
function loadAndReady(gun){
  if(gun.weapon.action==='muzzle'){for(const a of ['powder','load','ram','prime'])assert.equal(act(gun,a).ok,true);}
  else {assert.equal(act(gun,'load').ok,true);assert.equal(act(gun,'cycle').ok,true);}
  gun.tick(10);
}

test('content covers the fifteen requested firearms and all action/feed families',()=>{
  assert.equal(WEAPONS.length,15);assert.equal(new Set(WEAPONS.map(w=>w.id)).size,15);
  assert.deepEqual(new Set(WEAPONS.map(w=>w.action)),new Set(['lever','semi','bolt','auto','muzzle','pump']));
  assert.deepEqual(new Set(WEAPONS.map(w=>w.feed)),new Set(['reservoir','magazine','tube','clip','stripper','belt','muzzle']));
  assert.deepEqual(MODES.map(m=>m.id),['practice','grouping','ladder','steel','timed']);
  for(const w of WEAPONS){assert.ok(w.velocity>0);assert.ok(w.capacity>=1);assert.ok(w.dispersion>0);assert.ok(w.source.startsWith('https://'));}
});
for(const w of WEAPONS){
  test(`${w.name}: starts unloaded, accepts explicit loading, fires, and has valid ammunition state`,()=>{
    const gun=new Firearm(w,{jams:false});
    assert.equal(gun.snapshot.chamber,'empty');assert.equal(gun.snapshot.rounds,0);
    assert.equal(gun.perform('fire').ok,false);assert.equal(gun.shots,0);
    loadAndReady(gun);
    assert.equal(gun.snapshot.ready,true);
    const before=gun.rounds+(gun.chamber==='live'?1:0);
    const event=gun.perform('fire');
    assert.equal(event.ok,true);assert.equal(event.type,'shot');assert.equal(gun.shots,1);
    const after=gun.rounds+(gun.chamber==='live'?1:0);
    assert.equal(after,before-1);
    assert.ok(gun.rounds>=0&&gun.rounds<=w.capacity);
    if(['bolt','lever','pump'].includes(w.action)){
      assert.equal(act(gun,'fire').ok,false);assert.equal(gun.shots,1);
      act(gun,'cycle');gun.tick(10);
      assert.equal(gun.snapshot.needsCycle,false);
    }
  });
}
test('aim and inspect can toggle while empty, jammed or mechanically busy without changing ammunition',()=>{
  const gun=new Firearm('glock17',{jams:false});
  const before=gun.snapshot;
  gun.cooldown=10;gun.jammed=true;
  assert.equal(gun.perform('aim').ok,true);assert.equal(gun.perform('inspect').ok,true);
  assert.equal(gun.snapshot.aiming,true);assert.equal(gun.snapshot.inspecting,true);
  assert.equal(gun.snapshot.chamber,before.chamber);assert.equal(gun.snapshot.rounds,before.rounds);
  assert.equal(gun.perform('aim').aiming,false);assert.equal(gun.perform('inspect').inspecting,false);
});
test('removing and replacing a magazine preserves the chambered round',()=>{
  const gun=new Firearm('glock17',{jams:false,prepared:true});
  assert.equal(gun.rounds,16);assert.equal(gun.chamber,'live');
  assert.equal(act(gun,'unload').ok,true);assert.equal(gun.rounds,0);assert.equal(gun.chamber,'live');
  assert.equal(gun.feedInserted,false);
  assert.equal(act(gun,'load').ok,true);assert.equal(gun.rounds,17);assert.equal(gun.chamber,'live');
  assert.equal(act(gun,'fire').ok,true);assert.equal(gun.rounds,16);assert.equal(gun.chamber,'live');
});
test('a chambered round can fire after removing the magazine',()=>{
  const gun=new Firearm('m1911',{jams:false,prepared:true});
  act(gun,'unload');assert.equal(act(gun,'fire').ok,true);
  assert.equal(gun.shots,1);assert.equal(gun.rounds,0);assert.equal(gun.chamber,'empty');
  assert.equal(act(gun,'fire').ok,false);
});
test('cycling early ejects a live round and advances the feed; it never silently preserves it',()=>{
  const gun=new Firearm('remington700',{jams:false,prepared:true});
  const before=gun.rounds;
  const event=act(gun,'cycle');assert.equal(event.ejected,'live');
  assert.equal(gun.rounds,before-1);assert.equal(gun.chamber,'live');
});
test('eject removes only chamber contents, leaving the feed untouched',()=>{
  const gun=new Firearm('remington870',{jams:false,prepared:true});
  const before=gun.rounds;assert.equal(act(gun,'eject').ejected,'live');
  assert.equal(gun.chamber,'empty');assert.equal(gun.rounds,before);assert.equal(gun.needsCycle,true);
});
test('open action prevents firing; single-round loading and closing preserve one cartridge',()=>{
  const gun=new Firearm('cz457',{jams:false});
  assert.equal(act(gun,'single').ok,false);assert.equal(act(gun,'open').ok,true);
  assert.equal(act(gun,'single').ok,true);assert.equal(gun.chamber,'live');
  assert.equal(act(gun,'fire').ok,false);assert.equal(gun.shots,0);
  assert.equal(act(gun,'close').ok,true);assert.equal(gun.chamber,'live');assert.equal(gun.rounds,0);
  assert.equal(act(gun,'fire').ok,true);
});
test('virtual safety blocks fire but does not block aiming or unloading',()=>{
  const gun=new Firearm('barrett',{jams:false,prepared:true});
  assert.equal(gun.perform('safety').ok,true);assert.equal(act(gun,'fire').ok,false);
  assert.equal(gun.perform('aim').ok,true);assert.equal(act(gun,'unload').ok,true);
  assert.equal(gun.chamber,'live');assert.equal(gun.shots,0);
  gun.perform('safety');assert.equal(act(gun,'fire').ok,true);
});
test('semi-automatic feeds until empty without a manual cycle and locks open',()=>{
  const gun=new Firearm('ruger-1022',{jams:false,prepared:true});
  for(let i=0;i<10;i++)assert.equal(act(gun,'fire').ok,true);
  assert.equal(gun.shots,10);assert.equal(gun.rounds,0);assert.equal(gun.chamber,'empty');
  assert.equal(gun.actionOpen,true);assert.equal(act(gun,'fire').ok,false);
});
test('en-bloc clip is distinct from a magazine and produces the final-round clip event',()=>{
  const gun=new Firearm('garand',{jams:false,prepared:true});
  for(let i=0;i<8;i++)act(gun,'fire');
  assert.equal(gun.feedInserted,false);assert.equal(gun.actionOpen,true);
  assert.equal(gun.drainEvents().filter(e=>e.type==='clip').length,1);
  assert.equal(act(gun,'load').ok,true);assert.equal(act(gun,'close').ok,true);
  assert.equal(act(gun,'fire').ok,true);
});
test('stripper clip fills an internal magazine while individual unload removes one',()=>{
  const gun=new Firearm('mosin',{jams:false});
  assert.equal(act(gun,'load').ok,true);assert.equal(gun.rounds,5);
  assert.equal(gun.feedInserted,true);assert.equal(act(gun,'unload').removed,1);assert.equal(gun.rounds,4);
});
test('tube magazines load and unload individually, without changing the chamber',()=>{
  const gun=new Firearm('winchester94',{jams:false});
  act(gun,'load');assert.equal(gun.rounds,1);act(gun,'load');assert.equal(gun.rounds,2);
  act(gun,'cycle');assert.equal(gun.rounds,1);assert.equal(gun.chamber,'live');
  act(gun,'unload');assert.equal(gun.rounds,0);assert.equal(gun.chamber,'live');
});
test('belt-fed open-bolt abstraction requires cocking, draws directly from the belt and respects cadence',()=>{
  const gun=new Firearm('m249',{jams:false});
  act(gun,'load');assert.equal(act(gun,'fire').ok,false);
  act(gun,'cycle');assert.equal(act(gun,'fire').ok,true);
  assert.equal(gun.rounds,99);assert.equal(gun.chamber,'empty');assert.equal(gun.needsCycle,false);
  assert.equal(gun.perform('fire').ok,false);gun.tick(.2);assert.equal(gun.perform('fire').ok,true);
  assert.equal(gun.rounds,98);
});
test('musket states are independent; out-of-order actions do not auto-complete other states',()=>{
  const gun=new Firearm('brown-bess',{jams:false});
  assert.equal(act(gun,'ram').ok,false);
  assert.equal(act(gun,'prime').ok,true);assert.equal(gun.powder,false);assert.equal(gun.projectile,false);
  assert.equal(act(gun,'load').ok,true);assert.equal(gun.powder,false);assert.equal(gun.rammed,false);
  assert.equal(act(gun,'fire').ok,false);
  assert.equal(act(gun,'ram').ok,true);assert.equal(act(gun,'powder').ok,true);
  assert.equal(act(gun,'fire').ok,true);
  assert.equal(gun.powder,false);assert.equal(gun.projectile,false);assert.equal(gun.rammed,false);assert.equal(gun.primed,false);
});
test('deterministic stoppage is persistent until clear and does not spend ammunition',()=>{
  const gun=new Firearm('glock17',{prepared:true,condition:.2,rng:()=>0});
  const before=gun.rounds;
  assert.equal(gun.perform('fire').type,'jam');assert.equal(gun.jammed,true);assert.equal(gun.shots,0);assert.equal(gun.rounds,before);
  assert.equal(act(gun,'cycle').ok,false);assert.equal(gun.jammed,true);
  assert.equal(act(gun,'clear').ok,true);assert.equal(gun.jammed,false);assert.equal(gun.chamber,'empty');
  assert.equal(act(gun,'fire').ok,false);assert.equal(act(gun,'cycle').ok,true);
  gun.jamsEnabled=false;assert.equal(act(gun,'fire').ok,true);
});
test('jams can be disabled independently of condition',()=>{
  const gun=new Firearm('m249',{prepared:true,condition:0,rng:()=>0,jams:false});
  for(let i=0;i<20;i++)assert.equal(act(gun,'fire').type,'shot');
  assert.equal(gun.jammed,false);assert.equal(gun.shots,20);
});
test('musket clearing retains barrel contents and removes only failed ignition state',()=>{
  const gun=new Firearm('brown-bess',{prepared:true,rng:()=>0});
  assert.equal(act(gun,'fire').type,'jam');assert.equal(act(gun,'clear').ok,true);
  assert.equal(gun.chamber,'live');assert.equal(gun.projectile,true);assert.equal(gun.powder,true);assert.equal(gun.primed,false);
  gun.jamsEnabled=false;act(gun,'prime');assert.equal(act(gun,'fire').ok,true);
});
test('cooldowns prevent duplicate fire, tick ignores invalid input, and events drain once',()=>{
  const gun=new Firearm('glock17',{prepared:true,jams:false});
  assert.equal(gun.perform('fire').ok,true);assert.equal(gun.perform('fire').ok,false);
  const cd=gun.cooldown;gun.tick(-10);gun.tick(NaN);assert.equal(gun.cooldown,cd);
  gun.tick(100);assert.equal(gun.cooldown,0);assert.equal(gun.perform('fire').ok,true);
  assert.equal(gun.drainEvents().filter(e=>e.type==='shot').length,2);assert.equal(gun.drainEvents().length,0);
});
test('bench maintenance requires emptied ammunition state and restores worn condition',()=>{
  const gun=new Firearm('glock17',{prepared:true,condition:.3,jams:false});
  assert.equal(act(gun,'maintain').ok,false);act(gun,'unload');assert.equal(act(gun,'maintain').ok,false);
  act(gun,'eject');assert.equal(act(gun,'maintain').ok,true);assert.equal(gun.condition,1);
});
test('arbitrary out-of-order input never produces negative or overcapacity ammunition',()=>{
  const actions=['fire','aim','cycle','load','unload','eject','clear','inspect','safety','powder','ram','prime','open','close','single','maintain'];
  let random=12345;const rand=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
  for(const w of WEAPONS){
    const gun=new Firearm(w,{seed:42});
    for(let i=0;i<1200;i++){
      gun.tick(rand()*1.2);gun.perform(actions[Math.floor(rand()*actions.length)]);
      const s=gun.snapshot;
      assert.ok(Number.isInteger(s.rounds)&&s.rounds>=0&&s.rounds<=w.capacity,`${w.id}: rounds ${s.rounds}`);
      assert.ok(s.condition>=0&&s.condition<=1);assert.ok(['empty','live','spent'].includes(s.chamber));
      if(!s.feedInserted)assert.equal(s.rounds,0);
      if(s.ready)assert.equal(s.jammed||s.safety||s.actionOpen||s.cooldown>0,false);
    }
  }
});
