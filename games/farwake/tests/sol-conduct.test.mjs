import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../dist/engine.mjs';
import {personalSolClearance} from '../dist/sol-access.mjs';
import {beginSolVisit,solCordonStatus} from '../dist/sol-cordon.mjs';
import {solCordonReview,completeSolCordonReview,recordSolCordonIncident} from '../dist/sol-conduct.mjs';
import {findFactionSupercapital} from '../dist/faction-supercapitals.mjs';

function pilot(seed='sol-conduct',cleared=true){
 const game=new Game(seed,{startMode:'casual'});game.state.upgrades.fold_3=1;game._updateStats();
 game.state.systemId='witness';game._loadSystem('witness');game.state.pendingEncounter=null;game.state.ship.fuel=game.state.ship.maxFuel;
 if(cleared)for(const flag of ['vault_recovered','homeward_signal','threshold_answered'])game._flag(flag);
 assert.equal(game.travel('sol').ok,true);game.state.pendingEncounter=null;
 Object.assign(game.state.ship,game.system.solCordon.arrival);return game;
}
function hit(game,target,serial=1){
 game._worldGames=[game];game.system.bullets.push({id:`conduct-hit:${serial}`,x:target.x,y:target.y,vx:0,vy:0,ttl:1,radius:4,damage:3,owner:'player',ownerId:game.playerId,vesselId:game.state.ship.id,team:'player'});
 game._updateBullets(.01,[game]);
}
function withdraw(game){
 const earth=game.system.bodies.find(body=>body.id==='earth');Object.assign(game.state.ship,{x:earth.x,y:earth.y-game.system.solCordon.outerRadius-1000,vx:0,vy:0});
 game.stepWorld(.1,[game]);
}

test('a confirmed battery attack survives withdrawal, save and reentry while keeping earned evidence',()=>{
 const game=pilot(),id=game.state.ship.id,guard=game.system.enemies.find(enemy=>enemy.cordonRole==='battery'),flags=[...game.state.flags];
 hit(game,guard);assert.ok(guard.hp<guard.maxHp);assert.equal(solCordonReview(game.system,id).required,true);
 assert.equal(game.system.solCordon.visits[id].aggressive,true);
 withdraw(game);assert.equal(game.system.solCordon.visits[id].aggressive,false);assert.equal(solCordonReview(game.system,id).required,true);
 assert.match(solCordonStatus(game).text,/inspection at Threshold/);assert.equal(solCordonStatus(game).phase,'outside');
 const restored=Game.fromSave(game.save());assert.equal(solCordonReview(restored.system,id).required,true);assert.deepEqual(personalSolClearance(restored),{entry:true,landing:true});
 for(const flag of flags)assert.ok(restored.state.flags.includes(flag),flag);
 restored.state.ship.fuel=restored.state.ship.maxFuel;assert.equal(restored.travel('witness').ok,true);restored.state.ship.fuel=restored.state.ship.maxFuel;
 assert.equal(restored.travel('sol').ok,true);restored.state.pendingEncounter=null;Object.assign(restored.state.ship,restored.system.solCordon.arrival);restored.stepWorld(.1,[restored]);
 assert.equal(solCordonStatus(restored).cleared,false);assert.equal(restored.custodyStatus()?.phase,'locking');
 assert.equal(restored.portAccess(restored.system.bodies.find(body=>body.id==='earth')).ok,false);
});

test('inspection completion preserves the incident history, affects only the checked hull and allows another offense',()=>{
 const game=pilot('resolved-conduct'),id=game.state.ship.id,capital=findFactionSupercapital(game.system,'concord'),guard=game.system.enemies.find(enemy=>enemy.solCordon);
 hit(game,capital);recordSolCordonIncident(game.system,'other-hull',guard.id);capital.supercapitalState.hostileVesselIds.push('other-hull');
 game.system.bullets.push({id:'ours',solCordon:true,targetVesselId:id},{id:'theirs',solCordon:true,targetVesselId:'other-hull'});
 const before=solCordonReview(game.system,id),flags=[...game.state.flags];assert.equal(before.required,true);
 assert.equal(completeSolCordonReview(game.system,id),true);assert.equal(solCordonReview(game.system,id).required,false);
 assert.equal(solCordonReview(game.system,id).attacks,before.attacks);assert.equal(solCordonReview(game.system,'other-hull').required,true);
 assert.deepEqual(capital.supercapitalState.hostileVesselIds,['other-hull']);assert.deepEqual(game.system.bullets.map(b=>b.id),['theirs']);assert.deepEqual(game.state.flags,flags);
 const restored=Game.fromSave(game.save());assert.equal(solCordonReview(restored.system,id).required,false);assert.equal(solCordonReview(restored.system,'other-hull').required,true);
 assert.equal(completeSolCordonReview(restored.system,id),false,'A repeated completion does not invent a second incident.');
 restored.system.bullets=[];hit(restored,restored.system.enemies.find(enemy=>enemy.solCordon),2);assert.equal(solCordonReview(restored.system,id).required,true);
});

test('Last Accord stops pursuit after withdrawal and accepts inspection instead of attacking forever',()=>{
 const game=pilot('flagship-disengage'),capital=findFactionSupercapital(game.system,'concord'),id=game.state.ship.id;
 hit(game,capital);game.stepWorld(.1,[game]);assert.equal(capital.active,true);assert.equal(solCordonReview(game.system,id).required,true);
 withdraw(game);assert.equal(capital.active,false);assert.ok(capital.supercapitalState.hostileVesselIds.includes(id),'The historical attack remains available for review.');
 Object.assign(game.state.ship,game.system.solCordon.arrival);beginSolVisit(game,'witness');game.stepWorld(.1,[game]);
 assert.equal(game.custodyStatus()?.phase,'locking');assert.equal(capital.active,false,'An inspected return is not subject to the old capital volley.');
});

test('legacy current attacks and retained flagship hostility require a bounded review after restore',()=>{
 const game=pilot('legacy-conduct'),id=game.state.ship.id,capital=findFactionSupercapital(game.system,'concord');
 hit(game,capital);withdraw(game);const saved=game.save();delete saved.worlds.sol.solCordon.incidents;
 const restored=Game.fromSave(saved);assert.equal(solCordonReview(restored.system,id).required,true);
 assert.equal(completeSolCordonReview(restored.system,id),true);const again=Game.fromSave(restored.save());assert.equal(solCordonReview(again.system,id).required,false);
 assert.ok(again.system.solCordon.incidents[id].attacks>0,'Review preserves the old incident rather than deleting it.');
});

test('a genuine physical breach still permits landing while an unresolved assault remains recorded',()=>{
 const game=pilot('conduct-breach'),guard=game.system.enemies.find(enemy=>enemy.solCordon);hit(game,guard);
 for(const battery of game.system.enemies.filter(enemy=>enemy.cordonRole==='battery')){battery.hp=0;game._defeat(battery);}
 assert.equal(game.portAccess(game.system.bodies.find(body=>body.id==='earth')).ok,true);
 assert.equal(solCordonReview(game.system,game.state.ship.id).required,true,'A destroyed screen is not a completed legal inspection.');
});
