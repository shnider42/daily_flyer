import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../dist/engine.mjs';
import {generateSurface} from '../dist/surface.mjs';
import {cabinLayout} from '../dist/interior-layouts.mjs';
import {getPerspectiveAction,getBoardingAction,getLocalPortVessels,getDisembarkAction,getHelmAction} from '../dist/perspective-controls.mjs';
import {placeRaider} from './helpers/combat-fixtures.mjs';

test('Vey uses its physical landing shuttle for departure and shared boarding without an interior exit',()=>{
 const game=new Game('vey-outdoor-controls');
 game.state.systemId='crosswind';game._loadSystem('crosswind');game.state.pendingEncounter=null;
 const body=game.system.bodies.find(body=>body.id==='crosswind-vey');
 Object.assign(game.state.ship,{x:body.x,y:body.y+body.radius+30});ok(game.dock(body.id));
 const surface=generateSurface(game.currentBody,game.state.seed),landing=surface.entities.find(entity=>entity.type==='exit');
 assert.equal(game.state.exploration.outdoor,true);assert.equal(game.state.interior,null);
 assert.ok(landing);assert.equal(surface.entities.some(entity=>entity.type==='siteExit'||entity.type==='siteEntrance'),false);
 Object.assign(game.state.person,{x:landing.x,y:landing.y});
 let current=getPerspectiveAction(game,{surface});assert.equal(current.command,'quickLaunch');assert.equal(current.enabled,true);
 game.state.person.x+=100;current=getPerspectiveAction(game,{surface});assert.equal(current.command,'quickLaunch');assert.equal(current.targetId,landing.id);assert.equal(current.enabled,false);assert.match(current.reason,/landing shuttle/);
 game.state.multiplayer={captainId:'captain',ownedVesselId:game.state.ship.id,portVesselId:game.state.ship.id};
 const parked=vessel(game,{dockedAt:body.id,canBoard:true,availableBerths:2});
 assert.equal(getLocalPortVessels(game,[parked]).length,1);
 current=getPerspectiveAction(game,{shared:true,fleet:[parked],surface});assert.equal(current.command,'boardShip');assert.equal(current.enabled,false);
 Object.assign(game.state.person,{x:landing.x,y:landing.y});
 current=getPerspectiveAction(game,{shared:true,fleet:[parked],surface});assert.equal(current.command,'boardShip');assert.equal(current.enabled,true);assert.equal(current.args.vesselId,parked.id);
});

const ok=result=>assert.equal(result.ok,true,result.reason);
const choice=(game,options)=>getPerspectiveAction(game,{surface:game.state.mode==='person'&&game.currentBody?generateSurface(game.currentBody,game.state.seed):null,...options});
const vessel=(game,overrides={})=>({id:game.state.ship.id,ownerId:'captain',systemId:game.state.systemId,x:game.state.ship.x,y:game.state.ship.y,dockedAt:null,helmOwner:null,hull:100,maxHull:100,grantedRoles:[],...overrides});
function sharedDeck(){
 const game=new Game('perspective-friendly');ok(game.enterCabin());
 game.state.multiplayer={captainId:'captain',ownedVesselId:'original',aboardVesselId:'friend',returnVesselId:'original',crewRole:'passenger'};
 const current=vessel(game,{id:'friend',ownerId:'friend-owner',grantedRoles:['helm']});
 return{game,current,fleet:[current,vessel(game,{id:'original'})]};
}
function assault(){
 const game=new Game('perspective-boarding'),enemy=placeRaider(game,{x:100,y:450,hp:14,maxHp:46,disabled:true,active:false});
 Object.assign(game.state.ship,{x:0,y:450});ok(game.boardEnemy(enemy.id));
 return{game,enemy};
}

test('one persistent action follows the actual solo perspective without mutating the voyage',()=>{
 const game=new Game('perspective-alone'),before=JSON.stringify(game.state);
 assert.equal(choice(game).label,'Walk deck');assert.equal(choice(game).command,'enterCabin');assert.equal(choice(game).enabled,true);
 assert.equal(JSON.stringify(game.state),before);
 ok(game.enterCabin());const aboard=JSON.stringify(game.state),action=choice(game);
 assert.equal(action.label,'Take helm');assert.equal(action.command,'quickHelm');assert.equal(action.enabled,true);
 assert.deepEqual(action.args,{});assert.equal(JSON.stringify(game.state),aboard);
});

test('friendly crew shortcut targets the occupied hull even with an original return vessel',()=>{
 const{game,current,fleet}=sharedDeck();
 const action=choice(game,{shared:true,fleet});
 assert.equal(action.command,'quickHelm');assert.equal(action.enabled,true);assert.equal(action.label,'Take helm');
 current.dockedAt='kettle';assert.equal(choice(game,{shared:true,fleet}).label,'Disembark at Kettle Station');
 assert.equal(getHelmAction(game,{shared:true,fleet}).label,'Launch ship');
 current.grantedRoles=[];assert.equal(choice(game,{shared:true,fleet}).enabled,true);assert.match(getHelmAction(game,{shared:true,fleet}).reason,/not granted.*helm/);
 current.occupation={controllerId:'captain',contested:false};assert.equal(getHelmAction(game,{shared:true,fleet}).enabled,true);
});

test('a docked crew airlock ignores jobs, combat, permissions and a missing old tether',()=>{
 const{game,current,fleet}=sharedDeck();
 Object.assign(current,{dockedAt:'morrow',canBoard:false,grantedRoles:[],occupation:{contested:true},helmOwner:'owner',helmOccupied:true});
 fleet[1].dockedAt='kettle';
 Object.assign(game.state.multiplayer,{returnVesselId:'old-missing-hull',canReturn:false});
 game.state.npcContract={active:true,vesselId:current.id};game.state.boarding={kind:'assault',phase:'active'};game.state.pendingEncounter={id:'old-conversation'};
 const before=JSON.stringify(game.state),action=choice(game,{shared:true,fleet});
 assert.equal(action.label,'Disembark at Morrow');assert.equal(action.command,'disembark');assert.equal(action.enabled,true);assert.deepEqual(action.args,{});
 assert.equal(action.port.bodyId,'morrow','The occupied hull determines the port, never the parked personal hull.');
 assert.equal(JSON.stringify(game.state),before,'The presentation cannot settle a job, clear a story, or move either hull.');
 assert.equal(getHelmAction(game,{shared:true,fleet}).enabled,false,'The helm remains a separate restricted operation.');
});

test('compact dock metadata immediately supersedes stale fleet and cached interior metadata',()=>{
 const{game,current,fleet}=sharedDeck();
 Object.assign(game.state.interior.location,{vesselId:current.id,dockedAt:'morrow',dockedName:'Morrow'});
 current.dockedAt=null;
 Object.assign(game.state.multiplayer,{dockedAt:'kettle',dockedName:'Kettle Station',dockedKind:'station'});
 assert.equal(choice(game,{shared:true,fleet}).label,'Disembark at Kettle Station');
 assert.equal(getHelmAction(game,{shared:true,fleet}).label,'Launch ship');
 current.dockedAt='kettle';game.state.multiplayer.dockedAt=null;
 assert.equal(getDisembarkAction(game,{shared:true,fleet}),null,'An explicit current null defeats both stale full-snapshot sources.');
 assert.equal(choice(game,{shared:true,fleet}).label,'Take helm');
 delete game.state.multiplayer.dockedAt;
 assert.equal(choice(game,{shared:true,fleet}).command,'disembark','Older snapshots can still use their fleet metadata.');
 assert.equal(choice(game,{shared:true,fleet:[]}).port.bodyId,'morrow','Matching interior metadata is the final compatibility fallback.');
 game.state.interior.location.vesselId='unrelated-hull';assert.equal(getDisembarkAction(game,{shared:true,fleet:[]}),null);
});

test('the docked top shortcut marks the physical entry and requires its actual 70-unit range',()=>{
 const{game,current,fleet}=sharedDeck();current.dockedAt='kettle';
 const surface=generateSurface(game.currentBody,game.state.seed),airlock=surface.entities.find(entity=>entity.data?.airlock),options={shared:true,fleet,surface};
 Object.assign(game.state.person,{x:airlock.x+70.01,y:airlock.y});
 let action=choice(game,options);assert.equal(action.command,'disembark');assert.equal(action.targetId,airlock.id);assert.equal(action.enabled,false);assert.match(action.reason,/marked entry airlock/);
 game.state.person.x=airlock.x+70;assert.equal(choice(game,options).enabled,true);
 assert.match(choice(game,{...options,connected:false}).reason,/Reconnecting/);
 game.state.person.down=true;assert.match(choice(game,options).reason,/incapacitated/);
 game.state.person.down=false;game.state.person.health=0;assert.match(choice(game,options).reason,/incapacitated/);
});

test('a friendly visitor on a previously captured ship still needs a helm grant',()=>{
 const{game,current,fleet}=sharedDeck();game.state.boarding={kind:'assault',phase:'won'};
 game.state.multiplayer.canTakeHelm=true;game.state.multiplayer.hostileBoarding=false;current.captured=true;
 assert.equal(choice(game,{shared:true,fleet}).enabled,true);
 current.grantedRoles=[];assert.match(choice(game,{shared:true,fleet}).reason,/not granted.*helm/);
});

test('occupied stations, boarders, missing hulls and disconnected captains explain the blocked switch',()=>{
 const{game,current,fleet}=sharedDeck();current.helmOwner='friend-owner';
 let action=choice(game,{shared:true,fleet});assert.equal(action.enabled,false);assert.match(action.reason,/Another captain/);
 current.helmOccupied=false;assert.equal(choice(game,{shared:true,fleet}).enabled,true,'An expired offline helm holder is left to authority to release.');delete current.helmOccupied;
 current.helmOwner=null;game.state.boarding={kind:'defense',phase:'active'};
 action=choice(game,{shared:true,fleet});assert.equal(action.command,'quickHelm');assert.match(action.reason,/hostile boarders/);
 game.state.boarding=null;current.occupation={contested:true};assert.equal(choice(game,{shared:true,fleet}).enabled,false);
 current.occupation=null;current.hull=0;assert.match(choice(game,{shared:true,fleet}).reason,/hull/);
 current.hull=100;assert.match(choice(game,{shared:true,fleet,connected:false}).reason,/Reconnecting/);
 assert.equal(choice(game,{shared:true,fleet:[]}).enabled,false);
});

test('shared port return boards the remembered carrier without taking its helm or launching',()=>{
 const game=new Game('perspective-departure'),body=game.system.bodies.find(body=>body.id==='kettle');
 Object.assign(game.state.ship,{x:body.x,y:body.y+body.radius+30});ok(game.dock(body.id));
 assert.equal(choice(game).command,'quickLaunch','The solo shortcut retains its flight transition.');
 game.state.multiplayer={captainId:'captain',ownedVesselId:'original',portVesselId:'friend'};
 const original=vessel(game,{id:'original',dockedAt:'elsewhere'}),current=vessel(game,{id:'friend',name:'Wayfarer',ownerId:'friend-owner',dockedAt:'kettle',canBoard:true,grantedRoles:[],berths:2,occupants:0}),fleet=[original,current];
 const before=JSON.stringify(game.state),action=choice(game,{shared:true,fleet});
 assert.equal(action.command,'boardShip');assert.equal(action.label,'Board Wayfarer');assert.deepEqual(action.args,{vesselId:'friend'});assert.equal(action.enabled,true);
 current.helmOwner='friend-owner';current.helmOccupied=true;current.helmName='Ari';current.occupants=1;
 assert.equal(choice(game,{shared:true,fleet}).enabled,true,'Passenger boarding does not require piloting or an empty helm.');
 assert.equal(JSON.stringify(game.state),before);assert.equal(current.dockedAt,'kettle');
 current.availableBerths=0;assert.match(choice(game,{shared:true,fleet}).reason,/No free berth/);
 current.availableBerths=1;current.canBoard=false;assert.match(choice(game,{shared:true,fleet}).reason,/allow you aboard/);
 current.canBoard=true;current.dockedAt='morrow';assert.match(choice(game,{shared:true,fleet}).reason,/not parked/);
 current.dockedAt='kettle';current.systemId='afterlight';assert.match(choice(game,{shared:true,fleet}).reason,/same star system/);
 current.systemId='hearth';current.hull=0;assert.match(choice(game,{shared:true,fleet}).reason,/no longer intact/);
 game._hitTimer=1;assert.match(choice(game).reason,/immediate attack/,'Solo departure still refuses an immediate attack.');
});

test('a shipless passenger can board locally without a helm grant, and choose when several ships are available',()=>{
 const game=new Game('perspective-shipless',{startMode:'hardcore'});
 game.state.multiplayer={serverAuthoritative:true,captainId:'visitor',ownedVesselId:null,aboardVesselId:null,portVesselId:'friend'};
 const friend=vessel(game,{id:'friend',name:'Lantern',ownerId:'owner',dockedAt:'morrow',canBoard:true,grantedRoles:[],availableBerths:1}),fleet=[friend];
 assert.equal(choice(game,{shared:true,fleet}).command,'boardShip');assert.equal(choice(game,{shared:true,fleet}).enabled,true);
 assert.deepEqual(getLocalPortVessels(game,fleet).map(v=>v.id),['friend']);
 game.state.multiplayer.portVesselId=null;fleet.push({...friend,id:'second',name:'Second ship'});
 assert.equal(choice(game,{shared:true,fleet}).command,'openPortShips','An unassigned passenger chooses between local ships.');
 assert.equal(choice(game,{shared:true,fleet,connected:false}).enabled,false);
});

test('boarding feedback distinguishes location, permission, capacity and destruction',()=>{
 const game=new Game('boarding-feedback');game.state.multiplayer={captainId:'visitor',aboardVesselId:'own'};
 const own=vessel(game,{id:'own',ownerId:'visitor'}),friend=vessel(game,{id:'friend',ownerId:'owner',canBoard:true,berths:2,occupants:1});
 const check=()=>getBoardingAction(game,friend,{fleet:[own,friend]});
 assert.equal(check().enabled,true);friend.dockedAt='kettle';assert.match(check().reason,/Dock at/);
 friend.dockedAt=null;friend.x=own.x+250;assert.match(check().reason,/220 metres/);
 friend.x=own.x;friend.vx=100;assert.equal(check().enabled,false);friend.vx=0;
 friend.availableBerths=0;assert.match(check().reason,/No free berth/);friend.availableBerths=1;
 friend.canBoard=false;assert.match(check().reason,/allow you aboard/);friend.canBoard=true;
 friend.destroyed=true;assert.match(check().reason,/no longer intact/);friend.destroyed=false;
 game.state.person.health=0;assert.match(check().reason,/incapacitated/);
});

test('an occupied helm names the actual pilot in the perspective action',()=>{
 const{game,current,fleet}=sharedDeck();current.helmOwner='other';current.helmName='Ari';current.helmOccupied=true;
 const action=choice(game,{shared:true,fleet});assert.equal(action.enabled,false);assert.equal(action.label,'Ari at helm');assert.match(action.reason,/Ari is at the helm/);
});

test('active target boarding exposes the real airlock return and never a distant escape',()=>{
 const{game,enemy}=assault(),surface=generateSurface(game.currentBody,game.state.seed),airlock=surface.entities.find(entity=>entity.data?.airlock);
 Object.assign(game.state.person,{x:airlock.x+200,y:airlock.y});
 let action=choice(game,{surface});assert.equal(action.command,'returnToOwnShip');assert.equal(action.enabled,false);assert.equal(action.targetId,airlock.id);
 assert.match(action.reason,/marked entry airlock/);
 Object.assign(game.state.person,airlock);assert.equal(choice(game,{surface}).enabled,true);
 enemy.x=2000;assert.match(choice(game,{surface}).reason,/tether range/);
 game.state.ship.hull=0;assert.match(choice(game,{surface}).reason,/original ship was destroyed/);
});

test('a secured target offers its own helm even when the original ship was destroyed',()=>{
 const{game,enemy}=assault();game.state.boarding.phase='won';enemy.deck.cleared=true;
 game.state.ship.hull=0;game.state.ship.destroyed=true;
 const action=choice(game);assert.equal(action.command,'quickHelm');assert.equal(action.enabled,true);
 assert.notDeepEqual(game.state.person,cabinLayout(game.state.boarding.shipClass).stations.helm,'Reading the shortcut does not move the captain.');
 enemy.hp=0;assert.equal(choice(game).enabled,false);
});

test('shared captured hulls retain boarder and return-vessel restrictions',()=>{
 const{game,current,fleet}=sharedDeck();game.state.multiplayer.hostileBoarding=true;game.state.multiplayer.canReturn=true;
 game.state.boarding={kind:'assault',phase:'active',shipClass:'sparrow'};
 Object.assign(game.state.person,cabinLayout('sparrow').spawn);
 assert.equal(choice(game,{shared:true,fleet}).command,'returnToOwnShip');assert.equal(choice(game,{shared:true,fleet}).enabled,true);
 game.state.multiplayer.canReturn=false;assert.match(choice(game,{shared:true,fleet}).reason,/within tether range/);
 game.state.boarding.phase='won';game.state.multiplayer.canTakeHelm=true;current.grantedRoles=[];
 assert.equal(choice(game,{shared:true,fleet}).command,'quickHelm');assert.equal(choice(game,{shared:true,fleet}).enabled,true);
 current.helmOwner='other';assert.equal(choice(game,{shared:true,fleet}).enabled,false);
 current.helmOccupied=false;assert.equal(choice(game,{shared:true,fleet}).enabled,false,'Capturing a helm does not release another station holder.');
});

test('site shortcut points to the actual entrance and leaves only when in reach',()=>{
 const game=new Game('perspective-site');game.state.mode='person';game.state.locationId='morrow:site:cave';game.state.interior={kind:'site',location:{id:game.state.locationId}};
 game.state.exploration={bodyId:'morrow'};game.state.person.x=200;game.state.person.y=200;
 const exit={id:'cave:exit',type:'siteExit',x:100,y:100},surface={entities:[exit]};
 let action=getPerspectiveAction(game,{surface});assert.equal(action.label,'Exit site');assert.equal(action.command,'exitSite');assert.equal(action.enabled,false);assert.equal(action.targetId,exit.id);
 Object.assign(game.state.person,{x:exit.x+46,y:exit.y});assert.equal(getPerspectiveAction(game,{surface}).enabled,true);
 game.state.person.x+=1;assert.equal(getPerspectiveAction(game,{surface}).enabled,false);
});

test('stories and incapacitation still block perspective changes while exterior attacks permit walking the occupied deck',()=>{
 const game=new Game('perspective-guards');game.state.pendingEncounter={id:'waiting'};
 assert.match(choice(game).reason,/current conversation/);assert.equal(game.enterCabin().code,'encounter');game.state.pendingEncounter=null;
 game.state.person.health=0;assert.match(choice(game).reason,/incapacitated/);game.state.person.health=100;
 game.state.person.down=true;assert.match(choice(game).reason,/incapacitated/);game.state.person.down=false;
 const enemy=placeRaider(game,{x:game.state.ship.x+100,y:game.state.ship.y,active:true});
 assert.equal(choice(game).enabled,true,'Solo captains can walk their own deck during an attack.');assert.equal(choice(game).command,'enterCabin');
 assert.equal(choice(game,{shared:true}).enabled,true,'Shared captains can leave the helm while their actual hull stays exposed.');
 ok(game.enterCabin());assert.equal(enemy.active,true);assert.equal(choice(game).enabled,true,'Outside fire never prevents taking the helm on a clear deck.');
 game.state.boarding={kind:'defense',phase:'active'};assert.match(choice(game).reason,/hostile boarders/,'An occupied deck still blocks taking the helm.');
});

test('the combat deck shortcut keeps one exposed hull and hands its helm to the real navigator before human return',()=>{
 const game=new Game('perspective-combat-relief');ok(game._activateClass('frigate'));
 for(const key of ['enemies','bullets','asteroids','pickups','signals','traffic','bodies'])game.system[key]=[];
 const ship=game.state.ship,layout=cabinLayout(ship.classId);Object.assign(ship,{x:1800,y:1800,vx:12,vy:0,angle:0,angularVelocity:0});
 const navigator={...layout.stations.navigation,id:'relief-navigator',name:'Jules',role:'navigator',health:100,maxHealth:100,status:'active'};
 game.state.crew=[navigator];game._updateStats(false);
 const enemy=placeRaider(game,{x:ship.x,y:ship.y+400,active:true,speed:0,damage:0,cooldown:999,boardingCooldown:999,hp:1000,maxHp:1000,targetId:game.playerId,targetVesselId:ship.id});
 const before=JSON.stringify(game.state),walk=choice(game);assert.equal(walk.enabled,true);assert.equal(walk.command,'enterCabin');assert.equal(JSON.stringify(game.state),before);
 ok(game[walk.command]());assert.equal(game.state.mode,'person');assert.equal(game.state.ship,ship);assert.equal(game.state.interior.location.vesselId,ship.id);
 const start={x:navigator.x,y:navigator.y},shield=ship.shield;
 game.system.bullets.push({id:'deck-handoff-hit',x:ship.x-10,y:ship.y,vx:200,vy:0,ttl:1,damage:5,radius:4,owner:enemy.id,ownerId:enemy.id,team:'hostile',targetId:game.playerId,targetVesselId:ship.id});
 game.step(.1,{});assert.ok(ship.shield<shield,'Walking the deck does not protect the physical hull from incoming fire.');
 assert.ok(Math.hypot(navigator.x-start.x,navigator.y-start.y)<=4.5,'The navigator must walk to the helm.');
 for(let step=0;step<300;step++)game.step(.1,{});
 assert.equal(game.state.ship,ship);assert.equal(game.state.mode,'person');assert.equal(ship.crewWatch.npcHelm,true);
 assert.ok(Math.abs(ship.angle)>.1,'The NPC uses the physical helm to face the known attacker.');
 const helm=choice(game);assert.equal(helm.enabled,true);assert.equal(helm.command,'quickHelm');ok(game[helm.command]());
 game.step(.1,{brake:1});assert.equal(game.state.ship,ship);assert.equal(game.state.mode,'ship');assert.equal(ship.crewWatch.npcHelm,false);
});

test('derelict return uses its tether and never the multiplayer recovery-shuttle operation',()=>{
 const game=new Game('perspective-derelict');game.state.mode='person';game.state.interior={kind:'derelict',location:{id:'derelict'}};
 const action=getPerspectiveAction(game);assert.equal(action.label,'Return to ship');assert.equal(action.command,'leaveDerelict');assert.equal(action.enabled,true);
});

test('the EVA shortcut follows the exterior airlock and does not offer the ship helm',()=>{
 const game=new Game('perspective-eva');
 game.state.mode='person';game.state.interior={kind:'eva'};game.state.npcContract={active:true};
 const airlock={id:'eva:airlock',type:'evaAirlock',x:100,y:100},surface={entities:[airlock]};
 Object.assign(game.state.person,{x:200,y:100});
 let action=getPerspectiveAction(game,{surface});
 assert.equal(action.command,'npcContractAction');assert.equal(action.label,'Return inside');assert.deepEqual(action.args,{action:'exitEva'});
 assert.equal(action.enabled,false);assert.equal(action.targetId,airlock.id);assert.match(action.reason,/airlock/);
 game.state.person.x=156;assert.equal(getPerspectiveAction(game,{surface}).enabled,true);
 game.state.person.x=156.01;assert.equal(getPerspectiveAction(game,{surface}).enabled,false);
 game.state.person.x=100;
 assert.match(getPerspectiveAction(game,{surface,shared:true,connected:false}).reason,/Reconnecting/);
 game.state.person.health=0;assert.match(getPerspectiveAction(game,{surface}).reason,/incapacitated/);
});
