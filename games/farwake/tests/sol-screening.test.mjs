import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Game} from '../dist/engine.mjs';
import {markSolExposure} from '../dist/sol-screening.mjs';
import {personalSolClearance} from '../dist/sol-access.mjs';
import {recordSolCordonIncident,solCordonReview} from '../dist/sol-conduct.mjs';
import {findFactionSupercapital} from '../dist/faction-supercapitals.mjs';
import {screeningPresentation,screeningGuidePrompt,custodyGuidePrompt} from '../dist/crew-comms-ui.mjs';

const ok=result=>{assert.equal(result?.ok,true,result?.reason);return result;};
function pilot({cleared=true,seed='departure-inspection'}={}){
 const game=new Game(seed,{startMode:'casual'});game.state.upgrades.fold_3=1;game._updateStats();
 game.state.systemId='witness';game._loadSystem('witness');game.state.pendingEncounter=null;game.state.ship.fuel=game.state.ship.maxFuel;
 if(cleared)for(const flag of ['vault_recovered','homeward_signal','threshold_answered'])game._flag(flag);
 ok(game.travel('sol'));game.state.pendingEncounter=null;return game;
}
function tick(game,seconds){for(let count=0;count<Math.ceil(seconds*10);count++)game.step(.1,{});}
function dock(game,id){const body=game.system.bodies.find(body=>body.id===id);assert.ok(body);Object.assign(game.state.ship,{x:body.x,y:body.y+body.radius+40,vx:0,vy:0});ok(game.dock(id));}
function threshold(game){ok(game.launch());dock(game,'threshold');}
function knowledge(game){return{flags:[...game.state.flags],lore:[...game.state.knownLore],clearance:personalSolClearance(game)};}
function capture(game){for(let count=0;count<500&&!game.state.custody;count++)game.step(.1,{});assert.equal(game.state.custody?.phase,'detained');}

test('Earth contact requires a saved hull inspection; the real Threshold service issues a receipt without personal evidence',()=>{
 let game=pilot();assert.equal(game.solScreeningStatus(),null,'A route permit alone does not create exposure.');
 const id=game.state.ship.id;dock(game,'earth');assert.equal(game.state.ship.solScreening.pending,true);assert.equal(game.state.ship.solScreening.contained,false);
 assert.equal(game.service('sol-screen').ok,false,'Earth has no Threshold inspection desk.');
 game=Game.fromSave(game.save());assert.equal(game.state.ship.id,id);assert.equal(game.state.ship.solScreening.pending,true);
 ok(game.launch());assert.equal(game.travel('witness').code,'sol-screening');dock(game,'threshold');
 const before=knowledge(game),cargo=structuredClone(game.state.cargo),credits=game.state.credits;
 assert.equal(game.serviceQuote('sol-screen').unavailable,false);ok(game.service('sol-screen'));
 assert.equal(game.state.ship.solScreening.pending,false);assert.equal(game.state.ship.solScreening.inspections,1);assert.equal(game.solScreeningStatus(),null);
 assert.deepEqual(knowledge(game),before);assert.deepEqual(game.state.cargo,cargo);assert.equal(game.state.credits,credits);assert.equal(game.state.ship.id,id);
 assert.equal(game.service('sol-screen').ok,false,'A completed inspection is not a repeatable receipt.');
 game=Game.fromSave(game.save());assert.equal(game.state.ship.solScreening.inspections,1);ok(game.launch());ok(game.travel('witness'));
});

test('contained transfers wait at Threshold, survive reload, and need collection after the bounded procedure',()=>{
 let game=pilot({seed:'contained-departure'});dock(game,'earth');markSolExposure(game,{contained:true,reason:'Sealed passenger transfer'});threshold(game);
 const before=knowledge(game);assert.equal(ok(game.service('sol-screen')).processing,true);assert.equal(game.state.ship.solScreening.remainingSeconds,15);
 tick(game,2);assert.ok(Math.abs(game.state.ship.solScreening.remainingSeconds-13)<1e-8);assert.equal(game.service('sol-screen').ok,false);
 ok(game.launch());const paused=game.state.ship.solScreening.remainingSeconds;tick(game,1);assert.equal(game.state.ship.solScreening.remainingSeconds,paused,'Leaving the inspection berth pauses its clock.');
 assert.equal(game.travel('witness').code,'sol-screening');dock(game,'threshold');game=Game.fromSave(game.save());assert.equal(game.state.ship.solScreening.remainingSeconds,paused);
 tick(game,paused+.1);assert.equal(game.state.ship.solScreening.remainingSeconds,0);assert.equal(game.state.ship.solScreening.pending,true,'Elapsed time is not a departure receipt.');
 assert.equal(game.solScreeningStatus().enabled,true);assert.match(game.solScreeningStatus().actionLabel,/Collect/);ok(game.service('sol-screen'));
 assert.equal(game.state.ship.solScreening.inspections,1);assert.equal(game.state.ship.solScreening.pending,false);assert.deepEqual(knowledge(game),before);
});

for(const emergency of [false,true])test(`${emergency?'Emergency evacuation retains':'Completed custody resolves'} pending screening and conduct without granting Earth evidence`,()=>{
 let game=pilot({cleared:false,seed:`screening-release-${emergency}`});
 markSolExposure(game,{contained:true,reason:'Previously sealed transfer'});recordSolCordonIncident(game.system,game.state.ship.id,'sol:cordon:battery:2');
 capture(game);game=Game.fromSave(game.save());const id=game.state.ship.id,lore=[...game.state.knownLore];
 if(emergency){findFactionSupercapital(game.system,'concord').hp=0;tick(game,.1);}else tick(game,game.state.custody.remainingSeconds+.1);
 assert.equal(game.state.custody,null);assert.equal(game.state.locationId,'threshold');assert.equal(game.state.ship.id,id);
 assert.equal(game.state.ship.solScreening.pending,emergency);assert.equal(game.state.ship.solScreening.inspections,emergency?0:1);
 assert.equal(solCordonReview(game.system,id).required,emergency);assert.equal(solCordonReview(game.system,id).attacks,1);
 assert.deepEqual(personalSolClearance(game),{entry:false,landing:false});assert.deepEqual(game.state.knownLore,lore);
 for(const flag of ['vault_recovered','homeward_signal','threshold_answered','landed_earth'])assert.equal(game.hasFlag(flag),false,flag);
 game=Game.fromSave(game.save());assert.equal(game.state.ship.solScreening.pending,emergency);assert.equal(solCordonReview(game.system,id).required,emergency);
 ok(game.launch());const result=game.travel('witness');assert.equal(result.ok,!emergency,result.reason);if(emergency)assert.equal(result.code,'sol-screening');
});

test('destroying the physical battery screen allows an unscreened exit and retains the outstanding record',()=>{
 let game=pilot({cleared:false,seed:'screen-breach-departure'});
 for(const enemy of game.system.enemies.filter(enemy=>enemy.solCordon&&enemy.cordonRole==='battery')){enemy.hp=0;game._defeat(enemy);}
 dock(game,'earth');assert.equal(game.state.ship.solScreening.pending,true);ok(game.launch());
 const info=game.travelInfo('witness');ok(info);assert.equal(info.unscreened,true);assert.match(info.warning,/remain unscreened/);ok(game.travel('witness'));
 game=Game.fromSave(game.save());assert.equal(game.state.ship.solScreening.pending,true);assert.equal(game.state.ship.solScreening.inspections,0);assert.deepEqual(personalSolClearance(game),{entry:false,landing:false});
});

test('an unexposed early visitor may retreat through quarantine fire even with an unresolved conduct record',()=>{
 const game=pilot({cleared:false,seed:'screening-quick-retreat'}),ship=game.state.ship,guard=game.system.enemies.find(enemy=>enemy.solCordon);
 recordSolCordonIncident(game.system,ship.id,guard.id);Object.assign(guard,{active:true,targetVesselId:ship.id,x:ship.x+60,y:ship.y});game._damageShip(1,{sourceId:guard.id,solCordon:true});
 const fuel=ship.fuel;assert.equal(ship.solScreening,undefined);ok(game.travel('witness'));assert.ok(ship.fuel<fuel);assert.equal(game.state.custody,null);
 assert.equal(solCordonReview(game.state.worlds.sol,ship.id).required,true,'Retreat ends pursuit, not the recorded incident.');
});

test('screening presentation exposes each service state while custody and current combat keep guidance priority',()=>{
 const game=pilot({seed:'screening-presentation'});dock(game,'earth');markSolExposure(game,{contained:true});threshold(game);
 const pending=screeningPresentation(game);assert.equal(pending.enabled,true);assert.match(pending.actionLabel,/Begin containment/);assert.equal(screeningGuidePrompt(game).controlTarget,'situationButton');
 ok(game.service('sol-screen'));const processing=screeningPresentation(game);assert.equal(processing.enabled,false);assert.match(processing.compact,/15s/);
 tick(game,15.1);const ready=screeningPresentation(game);assert.equal(ready.enabled,true);assert.match(ready.compact,/Collect the result/);
 const source=readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8'),functions=[...source.matchAll(/^(?:async )?function (\w+)\(/gm)],index=functions.findIndex(match=>match[1]==='chooseGuidancePrompt');assert.ok(index>=0);
 const context=vm.createContext({game,screeningGuidePrompt,custodyGuidePrompt,solCordonStatus:()=>({active:false}),nearbyShipThreat:()=>false,nearby:()=>null,settings:{guidance:'simple'},activeMilitaryCareer:()=>null,touchLayout:false,warzoneGuidePrompt:()=>null});
 vm.runInContext(source.slice(functions[index].index,functions[index+1]?.index??source.length),context);
 assert.equal(context.chooseGuidancePrompt({},null).topicId,'sol-screening');
 const danger={id:'immediate-ground-danger',body:'Protect yourself.'};assert.equal(context.chooseGuidancePrompt({combat:{active:true}},danger),danger,'A pending departure result must not replace immediate ground-combat help.');
 assert.equal(context.chooseGuidancePrompt({ship:{threat:true}},danger),danger,'An immediate ship threat takes priority over the port checklist.');
 game.custodyStatus=()=>({phase:'detained',title:'Quarantine custody',remainingSeconds:10});assert.equal(screeningPresentation(game),null);assert.equal(context.chooseGuidancePrompt({},null).topicId,'custody');
});
