import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../dist/engine.mjs';
import {trafficRadioReply} from '../dist/traffic-dialogue.mjs';
import {findFactionSupercapital,factionSupercapitalPlan} from '../dist/faction-supercapitals.mjs';
import {PEACEKEEPER_ID} from '../dist/peacekeeper.mjs';
import {beginSolVisit} from '../dist/sol-cordon.mjs';
import {recordSolCordonIncident,completeSolCordonReview} from '../dist/sol-conduct.mjs';

function inSol(){
 const game=new Game('situational-radio',{startMode:'casual'});game.state.systemId='sol';game._loadSystem('sol');game.state.mode='ship';game.state.locationId=null;game.state.ship.dockedAt=null;
 Object.assign(game.state.ship,game.system.solCordon.arrival);beginSolVisit(game,'witness');return game;
}

test('each living faction flagship uses its own authored hail and a destroyed contact has no live reply',()=>{
 const game=new Game('distinct-radio',{startMode:'casual'}),messages=new Set();
 for(const spec of factionSupercapitalPlan(game.state.seed)){
  game.state.systemId=spec.systemId;game._loadSystem(spec.systemId);const contact=findFactionSupercapital(game.system,spec.faction);
  const earth=game.system.bodies.find(body=>body.id==='earth');if(earth)Object.assign(game.state.ship,{x:earth.x-5000,y:earth.y});
  Object.assign(game.state.ship,{x:contact.x,y:contact.y});
  const result=game.hailTraffic(contact.id);assert.equal(result.ok,true,result.reason);assert.ok(result.message.includes(contact.hail),spec.name);messages.add(result.message);
  contact.hp=0;contact.destroyed=true;const silent=game.hailTraffic(contact.id);assert.equal(silent.ok,true);assert.equal(silent.radioState,'silent');assert.match(silent.message,/No reply/);assert.doesNotMatch(silent.message,/Safe travels/);
 }
 assert.equal(messages.size,5);
});

test('Sol radio follows the actual hull warning, tow, detention, unresolved attack and recognized route',()=>{
 const game=inSol(),contact=findFactionSupercapital(game.system,'concord'),id=game.state.ship.id,visit=game.system.solCordon.visits[id];
 assert.equal(trafficRadioReply(game,contact).radioState,'warning');
 visit.tractor={sourceId:contact.id,phase:'locking'};assert.equal(trafficRadioReply(game,contact).radioState,'tractor');assert.match(trafficRadioReply(game,contact).message,/acquisition/);
 visit.tractor.phase='towing';assert.match(trafficRadioReply(game,contact).message,/being towed/);
 game.state.custody={phase:'detained',captorId:contact.id};assert.equal(trafficRadioReply(game,contact).radioState,'custody');game.state.custody=null;visit.tractor=null;
 recordSolCordonIncident(game.system,id,'sol:cordon:battery:2');visit.aggressive=true;assert.equal(trafficRadioReply(game,contact).radioState,'hostile');
 visit.aggressive=false;for(const flag of ['vault_recovered','homeward_signal','threshold_answered'])game._flag(flag);
 const record=JSON.stringify(game.state);assert.equal(trafficRadioReply(game,contact).radioState,'review');assert.equal(JSON.stringify(game.state),record,'A radio reply must not grant permission or finish a review.');
 completeSolCordonReview(game.system,id);assert.equal(trafficRadioReply(game,contact).radioState,'cleared');assert.equal(trafficRadioReply(game,contact).clearance,true);
 game.state.flags=game.state.flags.filter(flag=>flag!=='threshold_answered');assert.equal(trafficRadioReply(game,contact).radioState,'approach-cleared');
  game.state.ship.solScreening={version:1,pending:true};assert.equal(trafficRadioReply(game,contact).radioState,'departure-screen');
  Object.assign(game.state.ship.solScreening,{contained:true,phase:'processing',remainingSeconds:8});assert.match(trafficRadioReply(game,contact).message,/8 seconds remaining/);
  game.state.ship.solScreening.remainingSeconds=0;assert.match(trafficRadioReply(game,contact).message,/receipt has not been issued/);
  game.state.ship.solScreening.phase='pending';
  game.system.solCordon.destroyedBatteryIds=Array.from({length:6},(_,index)=>`sol:cordon:battery:${index+2}`);
  assert.equal(trafficRadioReply(game,contact).radioState,'breach');assert.equal(game.state.ship.solScreening.pending,true,'A radio acknowledgement of a physical breach does not complete inspection.');
});

test('a flagship does not accuse a neutral neighbor of another hull’s attack',()=>{
 const game=new Game('radio-attribution',{startMode:'casual'}),spec=factionSupercapitalPlan(game.state.seed).find(entry=>entry.faction==='freewake');
 game.state.systemId=spec.systemId;game._loadSystem(spec.systemId);const contact=findFactionSupercapital(game.system,'freewake');
 contact.active=true;contact.supercapitalState.hostileVesselIds=['another-hull'];contact.supercapitalState.targetVesselId='another-hull';
 assert.equal(trafficRadioReply(game,contact).radioState,'routine');
 contact.supercapitalState.hostileVesselIds.push(game.state.ship.id);assert.equal(trafficRadioReply(game,contact).radioState,'hostile');
});

test('Resolute keeps its permission-specific restricted channel and never grants docking through a hail',()=>{
 const game=new Game('resolute-radio',{startMode:'casual'}),contact=game.system.traffic.find(value=>value.id===PEACEKEEPER_ID);
 const civilian=trafficRadioReply(game,contact);assert.equal(civilian.restricted,true);assert.equal(civilian.clearance,false);assert.match(civilian.message,/No boarding or docking is authorized/);
 const service=trafficRadioReply(game,contact,{peacekeeperPermission:{ok:true}});assert.equal(service.clearance,true);assert.equal(service.restricted,true);assert.match(service.message,/Docking is not authorized/);
 const suspended=trafficRadioReply(game,contact,{peacekeeperPermission:{ok:false,code:'military-standing'}});assert.match(suspended.message,/suspended/);assert.equal(suspended.clearance,false);
});
