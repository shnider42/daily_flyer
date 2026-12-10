import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, generateMissionWorld, isWalkable, findPath } from '../public/combat.mjs';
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
