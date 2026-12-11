import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAPTERS} from '../public/campaign.mjs';
import {OPERATIONS, OPERATION_SOURCES, getOperation, createOperationMission, availableOperations} from '../public/operation-catalog.mjs';
import {WEAPON_PROFILES, selectActorWeapon, actorWeapon, resolveWeapon} from '../public/weapons.mjs';

test('every operation has a valid campaign anchor, documented context and period equipment',()=>{
  const chapters=new Set(CHAPTERS.map(chapter=>chapter.id));
  const sources=new Set(OPERATION_SOURCES.map(source=>source.id));
  assert.equal(new Set(OPERATIONS.map(operation=>operation.id)).size,8);
  for(const operation of OPERATIONS){
    assert.ok(chapters.has(operation.anchorChapterId),operation.anchorChapterId);
    assert.equal(operation.mission.theater,operation.id);
    assert.equal(operation.mission.year,operation.year);
    assert.ok(WEAPON_PROFILES[operation.mission.weapon].firstYear<=operation.year);
    assert.ok(operation.briefing.length>=2);
    assert.ok(operation.debrief.length>=2);
    assert.ok(operation.facts.length>=1);
    for(const fact of operation.facts)for(const id of fact.sourceIds)assert.ok(sources.has(id),id);
    assert.ok(operation.mission.tasks.at(-1).kind==='extract');
  }
  for(const source of OPERATION_SOURCES)assert.ok(source.url.startsWith('https://'));
});

test('desertion removes later Karl service dispatches without erasing parallel viewpoints',()=>{
  const flags={leaveEarly:true,copyRecords:true};
  const early=availableOperations(flags);
  assert.ok(!early.some(operation=>operation.viewpoint.kind==='karl'&&operation.year>=1942));
  assert.equal(early.filter(operation=>operation.viewpoint.kind==='parallel').length,5);
  assert.deepEqual(flags,{leaveEarly:true,copyRecords:true});
  assert.ok(!availableOperations({leaveLate:true}).some(operation=>operation.id==='carentan-1944'));
  assert.equal(availableOperations({leaveEarly:true,leaveLate:true},{standalone:true}).length,8);
});

test('Carentan is offered only after Karl explicitly chooses continued service in Normandy',()=>{
  assert.equal(getOperation('carentan-1944').anchorChapterId,'different-order');
  assert.ok(!availableOperations({}).some(operation=>operation.id==='carentan-1944'));
  assert.ok(availableOperations({leaveLate:false}).some(operation=>operation.id==='carentan-1944'));
  assert.ok(!availableOperations({leaveEarly:true,leaveLate:false}).some(operation=>operation.id==='carentan-1944'));
  assert.ok(availableOperations({}, {standalone:true}).some(operation=>operation.id==='carentan-1944'));
});

test('operation restarts receive independent mission and briefing data',()=>{
  const a=getOperation('ardennes-1944');
  const b=createOperationMission('ardennes-1944');
  a.mission.tasks[0].done=true;
  a.briefing[0].text='changed';
  b.tasks.pop();
  assert.equal(getOperation('ardennes-1944').mission.tasks.length,4);
  assert.equal(getOperation('ardennes-1944').mission.tasks[0].done,undefined);
  assert.notEqual(getOperation('ardennes-1944').briefing[0].text,'changed');
  assert.ok(Object.isFrozen(OPERATIONS[0].mission.tasks));
  assert.equal(getOperation('unknown'),null);
  assert.equal(createOperationMission('unknown'),null);
});

test('bridge demolition follows the covering stage and leaves an extraction stage',()=>{
  const tasks=createOperationMission('ardennes-1944').tasks;
  const demolition=tasks.findIndex(task=>task.bridgeAction==='demolish');
  assert.ok(demolition>0);
  assert.equal(tasks[demolition].bridgeId,'main-bridge');
  assert.ok(tasks.slice(0,demolition).some(task=>task.kind==='hold'&&task.duration>=24));
  assert.ok(tasks.slice(demolition+1).some(task=>task.kind==='extract'));
});

test('national role selection gives Americans a self-loading rifle and distinct automatic weapons',()=>{
  assert.equal(selectActorWeapon({}, {year:1944,nation:'american',role:'rifleman'}).id,'garand');
  assert.equal(selectActorWeapon({}, {year:1944,nation:'american',role:'support'}).id,'bar');
  assert.equal(selectActorWeapon({}, {year:1944,nation:'american',role:'assault'}).id,'thompson');
  assert.equal(WEAPON_PROFILES.garand.action,'self-loading');
  assert.equal(WEAPON_PROFILES.garand.capacity,8);
  assert.equal(WEAPON_PROFILES.bar.capacity,20);
  assert.equal(selectActorWeapon({}, {year:1943,nation:'canadian',role:'support'}).id,'bren');
  assert.equal(selectActorWeapon({}, {year:1942,nation:'soviet',role:'support'}).id,'dp27');
  assert.equal(selectActorWeapon({}, {year:1942,nation:'soviet',role:'assault'}).id,'ppsh');
});

test('WWI machine guns coexist with deliberate bolt actions and do not use WWII models',()=>{
  assert.equal(selectActorWeapon({}, {year:1918,nation:'german',role:'gunner'}).id,'mg08');
  assert.equal(selectActorWeapon({}, {year:1918,nation:'german',role:'support'}).id,'mg0815');
  assert.equal(selectActorWeapon({}, {year:1918,nation:'british',role:'support'}).id,'lewis');
  assert.equal(selectActorWeapon({}, {year:1918,nation:'french',role:'support'}).id,'chauchat');
  assert.equal(selectActorWeapon({}, {year:1918,nation:'american',role:'support'}).id,'bar1918');
  for(const nation of ['german','british','french','american']){
    const rifle=selectActorWeapon({}, {year:1918,nation,role:'rifleman'});
    assert.equal(rifle.action,'bolt');
    assert.ok(rifle.interval>=1);
    assert.ok(rifle.firstYear<=1918);
  }
  assert.equal(resolveWeapon({year:1918,weapon:'mg42'}).id,'g98');
});

test('mixed national groups preserve rifle, close-range and support roles deterministically',()=>{
  for(const nation of ['german','american','british','soviet','polish']){
    const year=nation==='polish'?1939:1944;
    const group=Array.from({length:8},(_,index)=>selectActorWeapon({}, {year,nation,index}));
    const again=Array.from({length:8},(_,index)=>selectActorWeapon({}, {year,nation,index}));
    assert.deepEqual(group,again);
    assert.ok(group.some(profile=>profile.support),nation);
    assert.ok(group.some(profile=>profile.action!=='automatic'),nation);
    assert.ok(group.every(profile=>profile.firstYear<=year),nation);
    assert.ok(group.every(profile=>profile.nation===nation||(nation==='british'&&profile.id==='thompson')),nation);
  }
  assert.equal(selectActorWeapon({}, {year:1941,nation:'german',role:'support'}).id,'mg34');
  assert.equal(selectActorWeapon({}, {year:1944,nation:'german',role:'support'}).id,'mg42');
});

test('explicit equipment survives role changes and weapon profiles remain immutable',()=>{
  assert.equal(actorWeapon({weapon:'bren',nation:'german'}).id,'bren');
  assert.equal(selectActorWeapon({weapon:'mp40'}, {year:1944,nation:'german',role:'support'}).id,'mp40');
  for(const profile of Object.values(WEAPON_PROFILES)){
    assert.ok(Object.isFrozen(profile));
    for(const key of ['capacity','reserve','reloadTime','interval','damage','range','spread','movingSpread','recoil','recovery','maxRecoil','barrel'])assert.ok(Number.isFinite(profile[key])&&profile[key]>0,`${profile.id}.${key}`);
    if(profile.support)assert.ok(profile.burstMin>=3&&profile.burstMax>=profile.burstMin&&profile.burstPause>0,profile.id);
  }
});
