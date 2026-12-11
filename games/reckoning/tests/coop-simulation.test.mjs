import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, isWalkable } from '../public/combat.mjs';
import { createCoopSimulation, initializeCoopView, applyCoopSnapshot, updateCoopView, COOP_ACTOR_IDS } from '../public/coop-simulation.mjs';
import { getFieldTest } from '../public/field-tests.mjs';
import { CHAPTERS } from '../public/campaign.mjs';
const canvas=()=>({getContext:()=>null,getBoundingClientRect:()=>({width:1000,height:650})});
const quiet=(callbacks={})=>createCoopSimulation(getFieldTest('squad-spacing'),callbacks);
const tick=(sim,seconds,inputs={},humans=COOP_ACTOR_IDS)=>{for(let t=0;t<seconds-1e-7;t+=.05)sim.step(.05,inputs,humans);};
function openGround(game){game.world.obstacles=[];game.world.rubble=[];game.world.enemies=[];game.world.friendlies=[];game.roster.forEach((a,i)=>Object.assign(a,{x:300+i*120,y:400,cooldown:0}));}

test('three claimed soldiers move and aim independently while world time advances once',()=>{
 const sim=quiet();openGround(sim.game);const initial=sim.game.roster.map(a=>({...a}));
 tick(sim,1,{leader:{moveX:1,aimActive:true,aimAngle:.4},'squad-0':{moveY:1,aimActive:true,aimAngle:1.8},'squad-1':{moveX:-1,aimActive:true,aimAngle:-2}});
 assert.ok(Math.abs(sim.game.time-1)<1e-9);assert.equal(sim.game.roster[0].x,initial[0].x+125);assert.equal(sim.game.roster[1].y,initial[1].y+125);assert.equal(sim.game.roster[2].x,initial[2].x-125*.78);
 assert.deepEqual(sim.game.roster.map(a=>a.angle),[.4,1.8,-2]);assert.ok(sim.game.roster.every(a=>a.humanControlled));assert.deepEqual(sim.game.roster.map(a=>a.id),COOP_ACTOR_IDS);
});

test('ownership changes without a tick and a disconnected leader becomes AI around a connected anchor',()=>{
 const sim=quiet();openGround(sim.game);sim.setHumans(['leader','squad-0']);assert.equal(sim.game.time,0);assert.equal(sim.order('leader','hold'),true);
 sim.setHumans(['squad-0']);assert.equal(sim.game.player.id,'squad-0');assert.equal(sim.getActor('leader').humanControlled,false);assert.equal(sim.order('leader','follow'),false);assert.equal(sim.order('squad-0','follow'),true);
 const human=sim.getActor('squad-0'),leader=sim.getActor('leader'),before={x:leader.x,y:leader.y},humanX=human.x;
 tick(sim,1,{'squad-0':{moveX:1,aimActive:true,aimAngle:2.5}},['squad-0']);assert.equal(human.x,humanX+125);assert.equal(human.angle,2.5);assert.ok(Math.hypot(leader.x-before.x,leader.y-before.y)>20);
});

test('a remote soldier spends its own ammunition and deals authoritative damage with a located report',()=>{
 const events=[],sim=quiet({onSound:(kind,volume,detail)=>events.push({kind,volume,detail})});openGround(sim.game);const game=sim.game,shooter=sim.getActor('squad-1');
 Object.assign(shooter,{weapon:'kar98k',ammo:5,x:600,y:400,angle:-Math.PI/2});game.world.rng=()=>.5;
 const target={id:'target',x:600,y:180,r:20,health:100,side:'enemy',weapon:'kar98k',cooldown:10,ammo:5,reload:0,step:0,suppression:0,angle:Math.PI/2};game.world.enemies=[target];const otherAmmo=game.roster.slice(0,2).map(a=>a.ammo);
 sim.step(.05,{'squad-1':{aimActive:true,aimAngle:-Math.PI/2,fire:true}},COOP_ACTOR_IDS);assert.ok(target.health<100);assert.equal(shooter.ammo,4);assert.deepEqual(game.roster.slice(0,2).map(a=>a.ammo),otherAmmo);assert.equal(game.stats.shotsFired,1);
 const shot=events.find(e=>e.kind==='shot');assert.equal(shot.detail.sourceId,'squad-1');assert.equal(shot.detail.sourceX,600);assert.equal(shot.detail.sourceY,400);assert.ok(shot.detail.projectileEnd);
});

test('suppression reaches every nearby human and audio carries the trajectory instead of one listener mix',()=>{
 const sounds=[],sim=quiet({onSound:(kind,volume,detail)=>sounds.push({kind,detail})});openGround(sim.game);const game=sim.game;
 Object.assign(sim.getActor('leader'),{x:100,y:650});Object.assign(sim.getActor('squad-0'),{x:500,y:345});Object.assign(sim.getActor('squad-1'),{x:650,y:350});game.world.rng=()=>.5;
 game.fire({id:'gunner',x:300,y:300,r:12,health:100,side:'enemy',weapon:'kar98k',suppression:0,recoil:0},0,20,'enemy');
 assert.equal(sim.getActor('leader').suppression,0);assert.ok(sim.getActor('squad-0').suppression>0);assert.ok(sim.getActor('squad-1').suppression>0);
 const detail=sounds.find(s=>s.kind==='enemy-shot').detail;assert.ok(detail.projectileStart&&detail.projectileEnd);assert.equal(detail.nearMiss,undefined);
 Object.assign(sim.getActor('squad-1'),{health:0,x:1300,y:800});game.recordCasualty(sim.getActor('squad-1'));assert.ok(sounds.some(s=>s.kind==='casualty-impact'&&s.detail.sourceId==='squad-1'));
});

test('remote interaction progresses an objective once per tick and produces one shared result',()=>{
 const results=[],sim=quiet({onComplete:r=>results.push(r)});openGround(sim.game);const game=sim.game;game.fieldTest=null;
 game.world.tasks=[{id:'remote-task',x:650,y:400,kind:'interact',label:'Send the field signal',duration:.5,progress:0,done:false}];Object.assign(sim.getActor('squad-0'),{x:640,y:400});Object.assign(sim.getActor('squad-1'),{x:660,y:400});
 tick(sim,.25,{'squad-0':{interact:true},'squad-1':{interact:true}});assert.ok(Math.abs(game.world.tasks[0].progress-.25)<1e-9);assert.equal(game.finished,false);
 tick(sim,.35,{'squad-0':{interact:true}});assert.equal(game.finished,true);assert.equal(results.length,1);assert.equal(results[0].success,true);assert.equal(sim.snapshot().result.success,true);
});

test('wounded humans cannot move or fire, another human can revive them, and only a full roster wipe fails',()=>{
 const sim=quiet();openGround(sim.game);const game=sim.game,[leader,one,two]=game.roster;Object.assign(leader,{health:0,down:true,x:400,y:400});Object.assign(one,{x:430,y:400});Object.assign(two,{x:400,y:435});const ammo=leader.ammo;
 tick(sim,2.3,{leader:{moveX:1,fire:true},'squad-0':{interact:true},'squad-1':{interact:true}});assert.equal(game.finished,false);assert.equal(leader.health,0);assert.equal(leader.x,400);assert.equal(leader.ammo,ammo);assert.ok(leader.reviveProgress<2.4);
 tick(sim,.2,{'squad-0':{interact:true},'squad-1':{interact:true}});assert.ok(leader.health>0);assert.equal(leader.down,false);
 game.roster.forEach(a=>a.health=0);sim.step(.05,{},COOP_ACTOR_IDS);assert.equal(game.finished,true);assert.equal(sim.snapshot().result.success,false);
});

test('an AI-filled slot can recover the last wounded human instead of ending the battle',()=>{
 const sim=quiet();openGround(sim.game);const [leader,helper,other]=sim.game.roster;Object.assign(leader,{health:0,down:true,x:400,y:400});Object.assign(helper,{x:430,y:400});Object.assign(other,{x:500,y:400});tick(sim,2.7,{},['leader']);assert.ok(leader.health>0);assert.equal(sim.game.finished,false);
});

test('opening WWI battles have three separated starts, independent empty lanes and no command authority',()=>{
 for(const operation of ['trench-defense','trench-assault']){
  const sim=createCoopSimulation({id:operation,year:1918,mission:{id:operation,operation,weapon:'g98',enemyCount:0,artillery:0}}),game=sim.game;assert.deepEqual(game.roster.map(a=>a.id),COOP_ACTOR_IDS);assert.equal(game.commandAvailable,false);
  for(const [i,a] of game.roster.entries()){assert.equal(a.x,game.world.cooperativeSpawns[i].x);assert.equal(a.y,game.world.cooperativeSpawns[i].y);assert.ok(isWalkable(game.world,a.x,a.y,a.r));}
  assert.ok(game.roster[2].x-game.roster[0].x>1200);sim.setHumans(['leader']);assert.equal(sim.order('leader','hold'),false);const slots=game.roster.slice(1).map(a=>({x:a.x,y:a.y}));tick(sim,.5,{},['leader']);
  assert.ok(game.roster.slice(1).every((a,i)=>Math.hypot(a.x-slots[i].x,a.y-slots[i].y)<10));
 }
});

test('every base campaign battle keeps the same three stable co-op slots, including escape missions',()=>{
 for(const chapter of CHAPTERS.filter(c=>c.kind==='combat')){const sim=createCoopSimulation({id:chapter.id,year:chapter.year,mission:chapter.mission});assert.deepEqual(sim.game.roster.map(a=>a.id),COOP_ACTOR_IDS,chapter.id);const state=JSON.parse(JSON.stringify(sim.snapshot({full:true})));assert.equal(state.protocol,1);assert.ok(state.world.obstacles);assert.equal(state.world.rng,undefined);}
});

test('snapshots are detached JSON without AI reference graphs and geometry is revision-scoped',()=>{
 const sim=quiet();openGround(sim.game);const [leader,other]=sim.game.roster;leader.targetRef=other;other.targetRef=leader;const initial=sim.snapshot({full:true});assert.equal(initial.full,true);assert.ok(initial.world.obstacles);assert.equal(initial.roster[0].targetRef,undefined);
 initial.roster[0].health=4;initial.world.tasks.push({id:'forged'});assert.equal(leader.health,100);assert.equal(sim.game.world.tasks.length,0);const next=sim.snapshot();assert.equal(next.full,false);assert.equal(next.world.obstacles,undefined);assert.equal(next.world.decor,undefined);assert.doesNotThrow(()=>JSON.stringify(next));
});

test('serialized destruction, civilians, corpses and impacts render without any local damage simulation',()=>{
 const spec=getFieldTest('destruction-yard'),sim=createCoopSimulation(spec),game=sim.game,callbacks=[];
 const view=new CombatGame(canvas(),{onComplete:r=>callbacks.push(r),onEvent:e=>callbacks.push(e),onSound:k=>callbacks.push(k)});initializeCoopView(view,spec,'squad-1');assert.deepEqual(callbacks,[]);applyCoopSnapshot(view,JSON.parse(JSON.stringify(sim.snapshot({full:true}))),'squad-1');
 const before=game.world.obstacles.length;game.explode(spec.options.testCharge);game.explode(spec.options.testCharge);assert.ok(game.world.obstacles.length<before);game.world.civilians.push({id:'resident',x:300,y:350,r:12,health:65,angle:.2,step:0,side:'civilian',status:'fleeing',wounded:true});game.recordCasualty({id:'enemy-casualty',x:500,y:500,health:0,angle:.3,side:'enemy',nation:'german'},'blast',.95);
 applyCoopSnapshot(view,JSON.parse(JSON.stringify(sim.snapshot())),'squad-1');assert.equal(view.world.obstacles.length,game.world.obstacles.length);assert.equal(view.world.civilians[0].status,'fleeing');assert.equal(view.corpses.length,1);assert.equal(view.blasts.length,2);assert.ok(view.blasts[0].clouds.length);assert.deepEqual(view.shells,[]);
 const health=view.player.health,ammo=view.player.ammo,enemyHealth=view.world.enemies.map(a=>a.health),taskProgress=view.world.tasks.map(t=>t.progress),serverX=game.roster[2].x;
 for(let i=0;i<10;i++){view.update(.05,{fire:true,moveX:1,interact:true});updateCoopView(view,.05,{fire:true,moveX:1,interact:true});}
 assert.equal(view.player.health,health);assert.equal(view.player.ammo,ammo);assert.deepEqual(view.world.enemies.map(a=>a.health),enemyHealth);assert.deepEqual(view.world.tasks.map(t=>t.progress),taskProgress);assert.equal(game.roster[2].x,serverX);assert.deepEqual(callbacks,[]);
});

test('the view interpolates remote soldiers, predicts local motion and presents the local soldier HUD',()=>{
 const spec=getFieldTest('squad-spacing'),sim=createCoopSimulation(spec);openGround(sim.game);sim.setHumans(COOP_ACTOR_IDS);const hud=[],view=new CombatGame(canvas(),{onHud:h=>hud.push(h)});initializeCoopView(view,spec,'squad-0');applyCoopSnapshot(view,sim.snapshot({full:true}),'squad-0');
 const remote=view.roster[0],oldX=remote.x,localX=view.player.x;tick(sim,.1,{leader:{moveX:1}});applyCoopSnapshot(view,sim.snapshot(),'squad-0');assert.equal(remote.x,oldX);updateCoopView(view,.05,{moveX:1,aimActive:true,aimAngle:-1});assert.ok(remote.x>oldX&&remote.x<sim.game.roster[0].x);assert.ok(view.player.x>localX);assert.equal(view.player.angle,-1);updateCoopView(view,.05,{});assert.ok(Math.abs(remote.x-sim.game.roster[0].x)<.01);assert.equal(hud.at(-1).controlledId,'squad-0');assert.equal(view.player.id,'squad-0');
});

test('a civilian reacts to a distant remote human shot, independent of the host position',()=>{
 const sim=quiet();openGround(sim.game);const game=sim.game;game.world.width=2200;Object.assign(game.roster[0],{x:100,y:400});Object.assign(game.roster[2],{x:1500,y:400});game.world.civilians=[{id:'resident',x:1460,y:450,r:12,health:70,angle:0,step:0,path:[],pathAge:0,shelter:{x:1900,y:650},side:'civilian',status:'calm'}];
 sim.step(.05,{'squad-1':{fire:true,aimActive:true,aimAngle:0}},COOP_ACTOR_IDS);assert.equal(game.world.civilians[0].status,'fleeing');assert.ok(game.world.civilians[0].x>1460);
});

test('the co-op assault rendezvous waits for the whole roster and empty slots can physically reach it',()=>{
 const sim=createCoopSimulation({id:'assault',year:1918,mission:{id:'assault',operation:'trench-assault',weapon:'g98',enemyCount:0,artillery:0}});const game=sim.game;
 assert.equal(game.world.friendlies.some(a=>['jakob','ernst'].includes(a.id)),false);
 const last=game.world.tasks.at(-1);assert.equal(game.operation.gate(last),false);
 for(let i=0;i<1600&&!game.finished;i++){const task=game.world.tasks[game.taskIndex];Object.assign(game.roster[0],{x:task.x,y:task.y});sim.step(.05,{leader:{interact:true}},['leader']);}
 assert.equal(game.finished,true);assert.equal(sim.snapshot().result.success,true);assert.ok(game.roster.every(a=>Math.hypot(a.x-last.x,a.y-last.y)<125));
});

test('automatic reload is an individual preference and cannot leak between human soldiers',()=>{
 const sim=quiet();openGround(sim.game);const [one,two]=sim.game.roster;
 Object.assign(one,{ammo:0,reload:0});Object.assign(two,{ammo:0,reload:0});sim.game.settings.autoReload=false;
 sim.step(.05,{leader:{autoReload:false},'squad-0':{autoReload:true}},COOP_ACTOR_IDS);
 assert.equal(one.reload,0);assert.ok(two.reload>0);assert.equal(one.ammo,0);assert.equal(two.ammo,0);assert.equal(sim.game.settings.autoReload,false);
 one.reload=0;two.reload=0;
 sim.step(.05,{leader:{autoReload:true},'squad-0':{autoReload:false}},COOP_ACTOR_IDS);
 assert.ok(one.reload>0);assert.equal(two.reload,0);assert.equal(sim.game.settings.autoReload,false);
 one.reload=0;two.reload=0;
 sim.step(.05,{},COOP_ACTOR_IDS);
 assert.ok(one.reload>0);assert.ok(two.reload>0,'omitting the preference retains the enabled default');assert.equal(sim.game.settings.autoReload,false);
});
