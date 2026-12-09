import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, generateMissionWorld, isWalkable, lineOfSight, segmentRectHit, findPath } from '../public/combat.mjs';

test('walls and smoke obscure soldiers, low cover still stops bullets', () => {
  const world={width:500,height:500,obstacles:[{x:100,y:50,w:30,h:120,opaque:true}],smokes:[]};
  assert.equal(lineOfSight(world,{x:60,y:90},{x:180,y:90}),false);
  assert.equal(lineOfSight(world,{x:60,y:210},{x:180,y:210}),true);
  world.obstacles[0].opaque=false;
  assert.equal(lineOfSight(world,{x:60,y:90},{x:180,y:90}),true);
  assert.equal(lineOfSight(world,{x:60,y:90},{x:180,y:90},{cover:true}),false);
  world.smokes.push({x:180,y:220,radius:50,life:2});
  assert.equal(lineOfSight(world,{x:100,y:220},{x:240,y:220}),false);
  world.smokes[0].life=0;
  assert.equal(lineOfSight(world,{x:100,y:220},{x:240,y:220}),true);
});

test('segment contact handles vertical, horizontal, parallel and inside rays',()=>{
  const r={x:100,y:100,w:30,h:30};
  assert.equal(segmentRectHit({x:110,y:60},{x:110,y:160},r),.4);
  assert.equal(segmentRectHit({x:60,y:110},{x:160,y:110},r),.4);
  assert.equal(segmentRectHit({x:60,y:90},{x:160,y:90},r),null);
  assert.equal(segmentRectHit({x:110,y:110},{x:160,y:110},r),0);
});

test('every terrain and operation has a connected route and safely separated spawn',()=>{
  for(const terrain of ['trench','village','forest','winter','bocage','ruins'])for(const mode of ['advance','rescue','withdraw','sabotage','escape'])for(const seed of [17,73,1984]){
    const world=generateMissionWorld({terrain,mode,seed,enemyCount:9});
    assert.ok(isWalkable(world,world.spawn.x,world.spawn.y),`${terrain}/${mode} spawn`);
    let previous=world.spawn;
    for(const task of world.tasks){
      assert.ok(isWalkable(world,task.x,task.y),`${terrain}/${mode} objective: ${task.label}`);
      const path=findPath(world,previous,task);
      assert.ok(path.length,`${terrain}/${mode}/${seed} no route to ${task.label}`);
      for(const point of path)assert.ok(isWalkable(world,point.x,point.y),`${terrain}/${mode} invalid path point`);
      previous=task;
    }
    assert.ok(world.enemies.every(e=>Math.hypot(e.x-world.spawn.x,e.y-world.spawn.y)>=430));
  }
});

const canvas=()=>({width:1000,height:650,clientWidth:1000,clientHeight:650,getContext:()=>({}),getBoundingClientRect:()=>({width:1000,height:650})});
test('rescue and extraction progress without combat kills, callbacks run once',()=>{
  const results=[];const game=new CombatGame(canvas(),{onComplete:r=>results.push(r)});
  game.start({id:'test-rescue',terrain:'trench',mode:'rescue',seed:7,enemyCount:1},{difficulty:'story'});
  game.world.enemies=[];
  for(const task of game.world.tasks){
    Object.assign(game.player,{x:task.x,y:task.y});
    for(let t=0;t<30&&!task.done;t+=.05)game.update(.05,{interact:true});
  }
  assert.equal(results.length,1);assert.equal(results[0].success,true);assert.equal(results[0].rescued,2);assert.equal(results[0].shotsFired,0);assert.equal(results[0].objectivesCompleted.length,3);
  game.finish(false,'Duplicate');assert.equal(results.length,1);
});

test('held actions do not spend smoke repeatedly and pause freezes the simulation',()=>{
  const game=new CombatGame(canvas());game.start({id:'edge-test',enemyCount:1},{difficulty:'story'});game.world.enemies=[];
  for(let i=0;i<20;i++)game.update(.05,{smoke:true});
  assert.equal(game.player.smokes,2);game.update(.05,{smoke:false});game.update(.05,{smoke:true});assert.equal(game.player.smokes,1);
  const x=game.player.x,time=game.time;game.pause(true);game.update(.05,{moveX:1});assert.equal(game.player.x,x);assert.equal(game.time,time);
});

test('wounded squad members can be revived by interaction',()=>{
  const game=new CombatGame(canvas());game.start({id:'revive',enemyCount:1});game.world.enemies=[];
  game.squad[0].health=0;game.squad[0].down=true;Object.assign(game.player,{x:game.squad[0].x,y:game.squad[0].y});
  for(let i=0;i<50;i++)game.update(.05,{interact:true});
  assert.ok(game.squad[0].health>0);assert.equal(game.squad[0].down,false);
});

test('armistice silences player, squad, enemies and incoming artillery',()=>{
  const events=[],sounds=[];const game=new CombatGame(canvas(),{onEvent:m=>events.push(m),onSound:s=>sounds.push(s)});
  game.start({id:'armistice',enemyCount:2,artillery:true,ceasefireAt:.15});
  game.shells.push({x:game.player.x,y:game.player.y,timer:.2,radius:70});
  for(let i=0;i<5;i++)game.update(.05,{});
  assert.equal(game.ceasefire,true);assert.equal(game.shells.length,0);
  const shots=game.stats.shotsFired,soundCount=sounds.length;
  for(let i=0;i<100;i++)game.update(.05,{fire:true});
  assert.equal(game.stats.shotsFired,shots);assert.equal(sounds.length,soundCount);
  assert.equal(events.filter(s=>s.includes('Armistice')).length,1);
});

test('distinct seeds vary route geometry and explicit completion text survives',()=>{
  const routes=new Set(Array.from({length:10},(_,seed)=>JSON.stringify(generateMissionWorld({seed}).route)));
  assert.ok(routes.size>=5);
  let result;const game=new CombatGame(canvas(),{onComplete:r=>{result=r;}});
  game.start({id:'escape',mode:'escape',enemyCount:0,completionText:'You reached the hiding place.'});
  for(const task of game.world.tasks){for(const evacuee of game.evacuees){evacuee.x=task.x;evacuee.y=task.y;}game.completeTask(task);}
  assert.equal(game.world.enemies.length,0);assert.equal(result.reason,'You reached the hiding place.');
});

test('extraction waits for rescued people, never for unrelated squad members',()=>{
  let result;const game=new CombatGame(canvas(),{onComplete:r=>{result=r;}});game.start({id:'escort-gate',mode:'rescue',seed:55,enemyCount:0});
  game.completeTask(game.world.tasks[0]);game.completeTask(game.world.tasks[1]);
  const extraction=game.world.tasks[2];Object.assign(game.player,{x:extraction.x,y:extraction.y});
  game.squadMode='hold';game.squad.forEach(a=>{a.health=0;});
  game.update(.05,{interact:true});
  assert.equal(result,undefined);assert.match(game.interaction,/Wait for/);
  for(let time=0;time<35&&!result;time+=.05)game.update(.05,{interact:true});
  assert.ok(result?.success,'rescued people should find their own way to the waiting player');
  assert.ok(game.evacuees.every(a=>Math.hypot(a.x-extraction.x,a.y-extraction.y)<=140));
});

test('final Armistice task cannot complete before weapons fall silent',()=>{
  const game=new CombatGame(canvas());game.start({id:'armistice-exit',mode:'advance',enemyCount:0,ceasefireAt:3});
  game.completeTask(game.world.tasks[0]);game.completeTask(game.world.tasks[1]);
  const extraction=game.world.tasks[2];Object.assign(game.player,{x:extraction.x,y:extraction.y});
  assert.equal(game.completeTask(extraction),false);
  game.update(.05,{interact:true});assert.match(game.interaction,/Armistice/);assert.equal(game.finished,false);
  for(let time=0;time<6;time+=.05)game.update(.05,{interact:true});
  assert.equal(game.ceasefire,true);assert.equal(game.finished,true);
});

test('campaign mission variants can be walked and escorts reach extraction without teleporting',async()=>{
  const {CHAPTERS}=await import('../public/campaign.mjs');
  const missions=CHAPTERS.flatMap(c=>[c.mission,c.alternateMission,c.lateMission].filter(Boolean));
  for(const mission of missions){
    const game=new CombatGame(canvas());game.start({...mission,enemyCount:0,artillery:false},{difficulty:'story'});
    let path=[],oldIndex=-1;
    for(let tick=0;tick<2600&&!game.finished;tick++){
      const task=game.world.tasks[game.taskIndex];
      if(oldIndex!==game.taskIndex){path=findPath(game.world,game.player,task);oldIndex=game.taskIndex;}
      while(path.length&&Math.hypot(path[0].x-game.player.x,path[0].y-game.player.y)<12)path.shift();
      const next=path[0]||task,dx=next.x-game.player.x,dy=next.y-game.player.y,d=Math.hypot(dx,dy);
      game.update(.05,{moveX:d>12?dx/d:0,moveY:d>12?dy/d:0,interact:true});
    }
    assert.equal(game.finished,true,`${mission.id}: route/escort stuck at task ${game.taskIndex}, ${game.interaction}`);
  }
});

test('mobile run toggle yields to firing and helping instead of blocking those actions',()=>{
  const game=new CombatGame(canvas());game.start({id:'run-fire',enemyCount:0});
  game.update(.05,{sprint:true,moveX:1,fire:true,aimActive:true,aimAngle:0});
  assert.equal(game.stats.shotsFired,1);assert.equal(game.player.sprinting,false);
  game.update(.05,{sprint:true,moveX:1,interact:true});assert.equal(game.player.sprinting,false);
  game.update(.05,{sprint:true,moveX:1});assert.equal(game.player.sprinting,true);
});

test('escape defaults to a lone protagonist and missions can explicitly choose squad size',()=>{
  const game=new CombatGame(canvas());
  game.start({id:'solo-escape',mode:'escape',enemyCount:0});assert.equal(game.squad.length,0);
  game.start({id:'standard-unit',mode:'advance',enemyCount:0});assert.equal(game.squad.length,2);
  game.start({id:'one-companion',mode:'escape',squadSize:1,enemyCount:0});assert.equal(game.squad.length,1);
  game.start({id:'explicit-solo',mode:'advance',squadSize:0,enemyCount:0});assert.equal(game.squad.length,0);
  game.start({id:'bounded-unit',mode:'advance',squadSize:9,enemyCount:0});assert.equal(game.squad.length,2);
});
