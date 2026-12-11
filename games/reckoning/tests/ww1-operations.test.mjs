import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, generateMissionWorld, isWalkable, findPath } from '../public/combat.mjs';
import {WEAPON_PROFILES} from '../public/weapons.mjs';
const canvas=()=>({width:1000,height:650,clientWidth:1000,clientHeight:650,getContext:()=>({}),getBoundingClientRect:()=>({width:1000,height:650})});
const make=(operation,extra={},callbacks={})=>new CombatGame(canvas(),callbacks).start({id:operation,operation,weapon:'rifle',boltCycle:1.35,reloadTime:3.6,enemyCount:0,...extra},{difficulty:'story'});
function tick(game,seconds,input={}){for(let t=0;t<seconds;t+=.05)game.update(.05,input);}

test('opening trenches are occupied by independent infantry and have three walkable separated starts',()=>{
  for(const operation of ['trench-defense','trench-assault']){
    const world=generateMissionWorld({operation,seed:1918});
    assert.ok(world.friendlies.length>=30);
    assert.ok(world.friendlies.filter(a=>Math.abs(a.x-world.spawn.x)<500&&Math.abs(a.y-world.spawn.y)<250).length>=14,'the initial camera must see a populated line');
    assert.equal(world.cooperativeSpawns.length,3);
    assert.ok(world.cooperativeSpawns.every(p=>isWalkable(world,p.x,p.y)));
    assert.ok(world.cooperativeSpawns[2].x-world.cooperativeSpawns[0].x>1200);
    for(const a of world.friendlies)assert.ok(isWalkable(world,a.x,a.y,a.r),`${operation}/${a.id} spawned in cover`);
    for(const task of world.tasks)assert.ok(findPath(world,world.spawn,task).length,`${operation}/${task.label} unreachable`);
    assert.equal(new Set(world.friendlies.map(a=>a.stanceOffset)).size,world.friendlies.length);
  }
});

test('squad command is unavailable until the third operation and the rifle cycle is longer',()=>{
  const sounds=[];
  const game=make('trench-defense',{}, {onSound:(kind,volume,detail)=>sounds.push({kind,detail})});
  assert.equal(game.commandAvailable,false);assert.equal(game.squad.length,0);
  tick(game,.05,{hold:true,regroup:true});assert.equal(game.squadMode,'follow');
  tick(game,1.25,{fire:true});assert.equal(game.stats.shotsFired,1);
  tick(game,.2,{fire:true});assert.equal(game.stats.shotsFired,2);
  assert.equal(sounds.find(s=>s.kind==='shot').detail.cycleDuration,1.35);
  const assault=make('trench-assault');assert.equal(assault.squad.length,0);
  const village=make('village-command',{companionNames:['Jakob Stein','Ernst']});
  assert.equal(village.commandAvailable,true);assert.deepEqual(village.squad.map(a=>a.name),['Jakob Stein','Ernst']);
  tick(village,.05,{hold:true});assert.equal(village.squadMode,'hold');
});

test('defense obeys the survival clock and bounded waves; it cannot be completed early',()=>{
  const events=[],sounds=[];const game=make('trench-defense',{enemyCount:6},{onEvent:m=>events.push(m),onSound:k=>sounds.push(k)});
  const hold=game.world.tasks[0];assert.equal(game.completeTask(hold),false);
  // Keep this integration check about phase progression, not marksmanship luck.
  game.player.storyProtected=true;
  tick(game,81,{crouch:true});assert.equal(game.taskIndex,0);assert.equal(game.operation.wave,3);
  assert.equal(game.world.enemies.length,33,'the local attack has three bounded waves');
  assert.ok(game.world.friendlies.some(a=>Number.isFinite(a.lastShot)),'line infantry must actually participate');
  tick(game,1.2,{crouch:true});assert.equal(game.taskIndex,1);assert.equal(game.operation.relieved,true);
  assert.equal(events.filter(s=>s.includes('They are pulling back')).length,1);
  assert.equal(sounds.filter(s=>s==='whistle').length,2);
  Object.assign(game.player,{x:1160,y:932});tick(game,1.5,{interact:true});assert.equal(game.finished,true);
});

test('the assault starts on a whistle and rendezvous waits for the independently moving companions',()=>{
  const sounds=[];const game=make('trench-assault',{}, {onSound:k=>sounds.push(k)});
  const companions=game.world.friendlies.filter(a=>a.role==='companion');
  const starts=companions.map(a=>({x:a.x,y:a.y}));
  tick(game,9);assert.equal(game.taskIndex,0);assert.equal(game.operation.assaultReleased,false);
  assert.ok(companions.every((a,i)=>Math.hypot(a.x-starts[i].x,a.y-starts[i].y)<20));
  tick(game,1.2);assert.equal(game.taskIndex,1);assert.equal(sounds.filter(s=>s==='whistle').length,1);
  const crossing=game.world.tasks[1];Object.assign(game.player,{x:crossing.x,y:crossing.y});tick(game,.4);
  const bay=game.world.tasks[2];Object.assign(game.player,{x:bay.x,y:bay.y});tick(game,10.2);
  assert.equal(game.taskIndex,3);assert.equal(game.completeTask(game.world.tasks[3]),false);
  Object.assign(game.player,{x:1190,y:390});tick(game,35,{interact:true});
  assert.equal(game.finished,true);assert.ok(companions.every(a=>Math.hypot(a.x-1190,a.y-390)<125));
});

test('standing fire clears a low parapet while a crouched defender behind it is protected',()=>{
  const game=make('trench-defense');game.world.friendlies=[];game.world.rng=()=>.5;
  game.world.obstacles=[{x:850,y:825,w:320,h:26,low:true,opaque:false}];
  Object.assign(game.player,{x:1000,y:875,crouch:false,angle:-Math.PI/2});
  const enemy={id:'front',x:1000,y:735,r:12,health:100,side:'enemy',angle:Math.PI/2,suppression:0};game.world.enemies=[enemy];
  game.fire(game.player,-Math.PI/2,70,'player');assert.equal(enemy.health,30,'a firing step must not be a permanent bullet wall');
  game.player.crouch=true;game.fire(enemy,Math.PI/2,30,'enemy');assert.equal(game.player.health,100);
  game.player.crouch=false;game.fire(enemy,Math.PI/2,30,'enemy');assert.ok(game.player.health<100);
  enemy.health=100;game.world.obstacles[0].low=false;game.world.obstacles[0].opaque=true;
  game.fire(game.player,-Math.PI/2,70,'player');assert.equal(enemy.health,100,'solid masonry still blocks the shot');
});

test('American contact precedes the ordered town withdrawal and pause/ceasefire stop field infantry',()=>{
  const events=[],sounds=[];const game=make('village-command',{enemyCount:6},{onEvent:m=>events.push(m),onSound:k=>sounds.push(k)});
  Object.assign(game.player,{x:1080,y:780,storyProtected:true});tick(game,.5);
  assert.equal(game.taskIndex,1);tick(game,.1);
  assert.ok(events.some(m=>m.includes('American infantry')));assert.ok(game.world.enemies.every(a=>a.nation==='american'));
  const hold=game.world.tasks[1];assert.equal(game.completeTask(hold),false);
  const time=game.time,enemyPosition={...game.world.enemies[0]};game.pause(true);tick(game,3);
  assert.equal(game.time,time);assert.equal(game.world.enemies[0].y,enemyPosition.y);game.pause(false);
  tick(game,68.5,{crouch:true});assert.equal(game.taskIndex,2);assert.equal(game.operation.wave,3);
  assert.ok(events.some(m=>m.includes('Pull the section back')));
  game.ceasefire=true;const before=sounds.filter(k=>k==='shot'||k==='enemy-shot').length;tick(game,3);
  assert.equal(sounds.filter(k=>k==='shot'||k==='enemy-shot').length,before);
});

test('a surviving trench defender physically withdraws so capture cannot deadlock on a kill quota',()=>{
  const game=make('trench-assault',{enemyCount:6});
  const defender=game.world.enemies.reduce((a,b)=>Math.abs(a.x-1080)<Math.abs(b.x-1080)?a:b);
  game.world.enemies=[defender];game.world.friendlies=[];
  Object.assign(defender,{x:1080,y:405,health:100000});
  Object.assign(game.player,{x:1080,y:390,storyProtected:true});
  game.taskIndex=2;game.time=91.9;game.operation.assaultReleased=true;
  assert.equal(game.operation.gate(game.world.tasks[2]),false);
  tick(game,16);
  assert.ok(defender.health>0);assert.ok(defender.y<185,'the survivor must walk out of the bay');
  assert.equal(game.taskIndex,3,'taking the trench does not require killing its last defender');
});

test('the first squad withdrawal requires recovering a casualty and waits for the section',()=>{
  const game=make('village-command',{companionNames:['Jakob Stein','Ernst']});
  game.taskIndex=2;game.operation.relieved=true;
  Object.assign(game.player,{x:1080,y:1210});
  Object.assign(game.squad[0],{x:1070,y:1170,health:0,down:true});
  assert.equal(game.completeTask(game.world.tasks[2]),false);
  tick(game,2.5,{interact:true});assert.ok(game.squad[0].health>0);
  tick(game,4,{interact:true});assert.equal(game.finished,true);
});

test('WWI support posts are a small fixed part of the line and preserve the named companions',()=>{
  for(const operation of ['trench-defense','trench-assault']){
    const game=make(operation,{enemyCount:6});
    const support=game.world.friendlies.filter(actor=>actor.support);
    assert.equal(support.length,2);
    assert.ok(support.every(actor=>actor.weapon==='mg0815'&&actor.stationary));
    assert.ok(game.world.friendlies.filter(actor=>WEAPON_PROFILES[actor.weapon].action==='bolt').length>=28);
    assert.ok(['weber','jakob','ernst'].every(id=>game.world.friendlies.some(actor=>actor.id===id&&actor.storyProtected&&!actor.support)));
    const starts=support.map(actor=>({x:actor.x,y:actor.y}));
    tick(game,13,{crouch:true});
    assert.ok(support.every((actor,i)=>Math.hypot(actor.x-starts[i].x,actor.y-starts[i].y)<1));
    assert.equal(game.commandAvailable,false);
  }
  const assault=make('trench-assault',{enemyCount:6});
  assert.deepEqual(new Set(assault.world.enemies.filter(actor=>actor.support).map(actor=>actor.weapon)),new Set(['lewis','chauchat']));
});

test('late spawned WWI waves carry national equipment and one support post per bounded wave',()=>{
  const game=make('trench-defense',{enemyCount:6});
  for(let index=0;index<3;index++)game.operation.spawnWave(index);
  assert.equal(game.world.enemies.length,33);
  assert.equal(game.world.enemies.filter(actor=>actor.support).length,3);
  for(const actor of game.world.enemies){
    const profile=WEAPON_PROFILES[actor.weapon];
    assert.ok(profile&&profile.firstYear<=1918,actor.weapon);
    assert.equal(profile.nation,actor.nation);
    assert.equal(actor.ammo,profile.capacity);
    assert.equal(actor.reserve,profile.reserve);
    if(actor.support)assert.ok(actor.stationary&&actor.home.y<350);
  }
  const town=make('village-command',{enemyCount:6});
  town.operation.spawnWave(0);
  assert.equal(town.world.enemies.filter(actor=>actor.weapon==='bar1918').length,1);
  assert.ok(town.world.enemies.filter(actor=>!actor.support).every(actor=>actor.weapon==='springfield'));
});

test('WWI machine guns spend ammunition, pause to reload, stop when empty and retain their position',()=>{
  const shots=[],reloads=[];
  const game=make('trench-defense',{}, {onSound:(kind,volume,detail)=>{if(detail?.sourceId==='line-4'){if(kind==='shot')shots.push(detail);if(kind==='reload')reloads.push(detail);}}});
  const gunner=game.world.friendlies.find(actor=>actor.id==='line-4');
  Object.assign(gunner,{x:450,y:500,home:{x:450,y:500},angle:-Math.PI/2,ammo:2,reserve:3,cooldown:0,think:0,targetRef:null});
  game.world.friendlies=[gunner];game.world.obstacles=[];game.world.rng=()=>.5;
  game.world.enemies=[{id:'target',x:450,y:200,home:{x:450,y:200},r:12,health:100000,side:'enemy',nation:'british',weapon:'leeEnfield',role:'defender',stationary:true,angle:Math.PI/2,cooldown:999,ammo:10,reserve:0,think:0,step:0,suppression:0,stanceOffset:0,path:[],pathAge:0}];
  tick(game,.05);
  assert.equal(shots.length,1);assert.ok(gunner.recoil>0);
  tick(game,.5);
  assert.equal(shots.length,2);assert.equal(gunner.ammo,0);assert.equal(gunner.reserve,3);assert.ok(gunner.reload>0);
  assert.equal(reloads.length,1);assert.equal(reloads[0].weapon,'mg0815');
  tick(game,4.5);assert.equal(shots.length,2,'no rounds may be fired during a belt change');
  tick(game,4);
  assert.equal(shots.length,5);assert.equal(gunner.ammo,0);assert.equal(gunner.reserve,0);assert.equal(gunner.reload,0);
  tick(game,3);assert.equal(shots.length,5,'an exhausted gun does not obtain free ammunition');
  assert.deepEqual({x:gunner.x,y:gunner.y},{x:450,y:500});
});

test('WWI support fires bounded bursts with a perceptible pause rather than a continuous beam',()=>{
  const times=[];let game;
  game=make('trench-defense',{}, {onSound:(kind,volume,detail)=>{if(kind==='shot'&&detail?.sourceId==='line-4')times.push(game.time);}});
  const gunner=game.world.friendlies.find(actor=>actor.id==='line-4');
  Object.assign(gunner,{x:450,y:500,home:{x:450,y:500},angle:-Math.PI/2,cooldown:0,think:0,targetRef:null});
  game.world.friendlies=[gunner];game.world.obstacles=[];game.world.rng=()=>.5;
  game.world.enemies=[{id:'target',x:450,y:200,home:{x:450,y:200},r:12,health:100000,side:'enemy',nation:'british',weapon:'leeEnfield',role:'defender',stationary:true,angle:Math.PI/2,cooldown:999,ammo:10,reserve:0,think:0,step:0,suppression:0,stanceOffset:0,path:[],pathAge:0}];
  tick(game,5);
  assert.ok(times.length>=7&&times.length<20);
  assert.ok(times.slice(1).some((time,i)=>time-times[i]>1.8));
  assert.ok(times.slice(1).some((time,i)=>time-times[i]<.21));
});

test('quiet and stationary-target fixtures cannot acquire hostile WWI fire or scheduled waves',()=>{
  for(const behavior of ['none','stationary-targets']){
    const shots=[];
    const game=make('trench-assault',{enemyCount:6},{onSound:kind=>{if(kind==='shot'||kind==='enemy-shot')shots.push(kind);}});
    game.fieldTest={enemyBehavior:behavior,noObjectiveCompletion:true};
    const initialEnemies=game.world.enemies.length;
    const initialAmmo=game.world.friendlies.map(actor=>actor.ammo);
    tick(game,15);
    assert.equal(shots.length,0);assert.equal(game.world.enemies.length,initialEnemies);
    assert.equal(game.operation.assaultReleased,false);
    assert.deepEqual(game.world.friendlies.map(actor=>actor.ammo),initialAmmo);
  }
});
