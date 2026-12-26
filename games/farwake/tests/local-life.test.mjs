import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../dist/engine.mjs';
import {Realm} from '../server/realm.mjs';
import {generateSurface,drawSurface,isWalkable} from '../dist/surface.mjs';
import {localProps} from '../dist/local-life-art.mjs';
import {questThread} from '../dist/quest-content.mjs';
import {peopleEventFor} from '../dist/people-event-rules.mjs';
import {crewTaskDefinition} from '../dist/crew-work.mjs';
import {cabinLayout} from '../dist/interior-layouts.mjs';
import {localLifeSummary,localLifeNews} from '../dist/local-life.mjs';

const ok = value => { assert.equal(value?.ok,true,value?.reason);return value; };
function stand(game,entity) {
  assert.ok(entity);
  Object.assign(game.state.person,{x:entity.x,y:entity.y});
  return entity;
}
function visit(game,system,body) {
  if (game.state.exploration) game._returnFromSite(false);
  game._persistRuntime();
  Object.assign(game.state,{systemId:system,mode:'ship',locationId:null,interior:null});
  game._loadSystem(system);
  game.system.enemies = [];
  const port = game.system.bodies.find(b => b.id===body);
  Object.assign(game.state.ship,{x:port.x,y:port.y+port.radius+40,vx:0,vy:0});
  ok(game.dock(body));
  return generateSurface(port,game.state.seed,game.state.flags);
}
function speaker(game,system,body,id) {
  const surface=visit(game,system,body);
  return stand(game,surface.entities.find(e=>e.id==='quest:'+id));
}
function decide(game,entity,choice) {
  const event=peopleEventFor(game,entity);
  ok(game.triggerEncounter(event.id,{entityId:entity.id}));
  ok(game.applyChoice(event.id,choice));
  return event.id;
}
const at = (game,id) => game.availableJobs().find(o=>o.lifeId===id && o.status==='available');
const freight = game => game.npcContractOffers().find(o=>o.familyId==='freight');
function makeHeater(choice='visitors') {
  const game=new Game('life-3');
  decide(game,speaker(game,'nacre','bastion','earth-sef'),choice);
  return game;
}

test('fresh seeds vary the three ports independently, old saves retain a pending speaker and choice',()=>{
  const samples = new Set();
  for (const i of [0,2,3,5]) {
    const game = new Game('life-'+i);
    const ids=[['hearth','kettle','len-vale'],['hearth','morrow','ada-finch'],['nacre','bastion','earth-sef']].map(row=>{
      const e=speaker(game,...row);
      return peopleEventFor(game,e).id;
    });
    samples.add(ids.join('/'));
  }
  assert.ok(samples.size>2);
  const old = new Game('life-3',{peopleSeedVersion:1}), person=speaker(old,'hearth','kettle','len-vale');
  const event=peopleEventFor(old,person);
  ok(old.triggerEncounter(event.id,{entityId:person.id}));
  const raw=old.save();delete raw.peopleSeedVersion;delete raw.narrative.localLife;
  const restored=Game.fromSave(raw);
  assert.equal(restored.state.pendingEncounter.id,event.id);
  assert.equal(peopleEventFor(restored,person).id,event.id);
  ok(restored.applyChoice(event.id,0));
  assert.equal(peopleEventFor(restored,person),null);
});

test('the unpaid cup and clinic delivery block an introduction until one verified Kettle shift',()=>{
  const g=new Game('life-3');
  const person=speaker(g,'hearth','kettle','silas-voss');
  decide(g,person,'publish');
  ok(g.threadAction({threadId:'salt_debt',action:'accept',entityId:person.id}));
  for (const step of questThread('salt_debt').stages.slice(1)) {
    const {systemId,bodyId,entityId}=step.at;
    const surface=visit(g,systemId,bodyId);
    stand(g,surface.entities.find(e=>e.id===entityId));
    ok(g.threadAction({threadId:'salt_debt',action:step.kind==='choice'?'choose':'advance',choiceId:'clinic',entityId}));
  }
  const silas=g.state.narrative.relations['silas-voss'];
  assert.equal(silas.trust,-5);
  assert.match(localLifeNews(g,person),/tea bill/);
  assert.equal(g.threadAction({threadId:'rusk_ledger',action:'accept',entityId:person.id}).code,'requirements');
  const shift=at(g,'carbon');assert.equal(shift.type,'work');
  ok(g.acceptJob(shift.id));
  assert.equal(g.turnInJob(shift.id).ok,false);
  for (const token of ['a','b','c']) ok(g.recordActivity('work',{token}));
  ok(g.turnInJob(shift.id));
  assert.equal(silas.trust,-4);
  assert.ok(g.hasFlag('people:kettle:unpaid-cup:publish'));
  assert.ok(g.hasFlag('thread:medicine_shared'));
  assert.equal(g.turnInJob(shift.id).ok,false);
  assert.equal(at(g,'carbon'),undefined);
  const reload=Game.fromSave(g.save());
  ok(reload.threadAction({threadId:'rusk_ledger',action:'accept',entityId:person.id}));
});

test('heater has one reservation across both boards, survives an overdue flight, and never grants medicine or Earth flags',()=>{
  let game=makeHeater();
  const before=game.state.narrative.relations['earth-sef'].trust;
  visit(game,'nacre','ward');
  const signed=at(game,'heater'), stale=freight(game);
  assert.match(stale.cargo,/heater/);
  assert.equal(stale.destinationId,'bastion');
  ok(game.acceptJob(signed.id));
  assert.equal(game.acceptNpcContract('cargo',{offerId:stale.offerId}).ok,false);
  assert.equal(game.turnInJob(signed.id).ok,false);
  game.state.stats.time+=1300;
  game=Game.fromSave(game.save());
  const entity=speaker(game,'nacre','bastion','earth-sef');
  assert.equal(at(game,'heater'),undefined);
  ok(game.turnInJob(signed.id));
  assert.equal(game.hasFlag('medicine_delivered'),false);
  assert.equal(game.state.narrative.relations['earth-sef'].trust,before+1);
  assert.match(localLifeNews(game,entity),/night crew/i);
  assert.equal(game.serviceQuote('rest').support,'Bastion night shift');
  assert.deepEqual(game.state.narrative.quests,{});
  assert.equal(game.turnInJob(signed.id).ok,false);
  visit(game,'nacre','ward');
  assert.equal(freight(game).lifeId,undefined);
});

test('the hospital fills an unclaimed order on its own and charges nobody twice for a pre-purchased heater',()=>{
  const game=makeHeater('staff'), balance=game.state.credits;
  const before=structuredClone(game.state.narrative);
  for(let i=0;i<8;i++){localLifeSummary(game);game.availableJobs();game.npcContractOffers();}
  assert.deepEqual(game.state.narrative,before);
  game.state.stats.time+=1201;
  const reload=Game.fromSave(game.save());
  assert.match(localLifeSummary(reload).join(' '),/carrier brought/);
  assert.equal(reload.state.credits,balance);
  assert.equal(reload.serviceQuote('rest').support,undefined);
  for (const finished of [reload,makeHeater('second')]) {
    visit(finished,'nacre','ward');
    assert.equal(at(finished,'heater'),undefined);assert.equal(freight(finished).lifeId,undefined);
  }
});

test('the engineer reduces real ore costs, accepted invoices stay fixed and the bracket changes a repair quote',()=>{
  const g=new Game('life-3');
  const ada=speaker(g,'hearth','morrow','ada-finch');
  decide(g,ada,'return');
  const raw=at(g,'bracket');
  g.state.crew.push({id:'shop',name:'Bea',role:'engineer',health:80,status:'active'});
  const shop=at(g,'bracket');
  assert.equal(shop.oreCost,raw.oreCost-1);
  assert.equal(g.acceptJob(raw.id).ok,false);
  ok(g.acceptJob(shop.id));
  g.state.crew=[];
  assert.equal(g.turnInJob(shop.id).ok,false);
  g.state.cargo.ore=shop.oreCost;
  ok(g.turnInJob(shop.id));
  assert.equal(g.state.cargo.ore,0);
  assert.match(localLifeNews(g,ada),/label/);
  assert.equal(g.serviceQuote('repair').support,'Morrow workshop');
});

function enter(game,body,site) {
  const outside=visit(game,'crosswind',body);
  stand(game,outside.entities.find(e=>e.data?.siteId===site));
  ok(game.enterSite(site));return game._expeditionSurface();
}
function dispatch(game,id) {
  const room=enter(game,'crosswind-lorn','fuel-dispatch');
  const ledger=stand(game,room.entities.find(e=>e.data?.choiceId==='fuel-dispatch'));
  ok(game.siteAction(ledger.id,'choose',id));
}
test('the second dispatch repairs the unpaid side without rewriting the first choice or ending the war',()=>{
  for (const vote of ['relief','hauler']) {
    let game=new Game('local-crosswind-'+vote);
    dispatch(game,vote);
    const heat=vote==='hauler';
    visit(game,'crosswind',heat?'crosswind-lorn':'crosswind-third-light');
    const load=at(game,heat?'heat':'hauler');
    assert.equal(load.targetBody,heat?'crosswind-orsa':'crosswind-lorn');
    const base=load.reward;
    ok(game.warzoneAction({action:'join',factionId:load.faction}));
    const signed=at(game,load.lifeId);
    assert.ok(signed.reward>base);
    ok(game.acceptJob(signed.id));
    visit(game,'crosswind',signed.targetBody);
    ok(game.turnInJob(signed.id));
    game=Game.fromSave(game.save());
    assert.equal(game.state.warzoneStories.dispatch.decision,vote);
    assert.equal(game.state.warzone.mission.status,'active');
    const hall=enter(game,'crosswind-orsa','thawline-reception');
    assert.match(hall.entities.find(e=>e.data?.crosswindResident==='heating').text,/all on|All sleeping bays/);
    const depot=enter(game,'crosswind-lorn','fuel-dispatch');
    assert.match(depot.entities.find(e=>e.data?.crosswindResident==='driver').text,heat?/night we left them cold/:/lost the first run/);
  }
});

test('a shared paid watch actually carries one heater and only its worker receives the personal outcome',async()=>{
  const persistence={kind:'test-memory',async save(_id,version){return {version:version+1};}};
  const realm=new Realm({id:'LOCAL123',seed:'life-3',persistence});
  const make=async name=>{
    const {captain:c}=await realm.createCaptain(name,{startMode:'casual',startSystemId:'nacre'});
    ok(realm.attach(c,{send(){},close(){}}));
    const room=realm._room('nacre'),port=room.runtime.bodies.find(b=>b.id==='bastion');
    room.runtime.enemies=[];
    Object.assign(realm.vessels.get(c.ownedVesselId).ship,{x:port.x,y:port.y+port.radius+40,vx:0,vy:0});
    ok(realm._command(c,'dock',{id:port.id}));return c;
  };
  const c=await make('Freight captain'),peer=await make('Neighbour'),g=c.game;
  const entity=stand(g,realm._surface(c).entities.find(e=>e.id==='quest:earth-sef'));
  const event=peopleEventFor(g,entity);
  ok(realm._command(c,'triggerEncounter',{id:event.id,entityId:entity.id}));
  ok(realm._command(c,'applyChoice',{encounterId:event.id,choice:'visitors'}));
  ok(realm._command(c,'takePassengerTransit',{bodyId:'ward'}));
  const offer=freight(g);
  assert.equal(offer.lifeId,'heater');
  ok(realm._command(c,'acceptNpcContract',{roleId:'cargo',offerId:offer.offerId}));
  const until=phase=>{
    for(let tick=0;tick<4800 && g.state.npcContract.phase!==phase;tick++)realm.step(.1,realm.tick+1,Date.now(),Date.now());
    assert.equal(g.state.npcContract.phase,phase);
  };
  for (const phase of ['working','docked']) {
    const contract=g.state.npcContract,task=crewTaskDefinition(contract);
    stand(g,cabinLayout(contract.classId).stations[task.station]);
    ok(realm._command(c,'npcContractAction',{action:'task',taskId:task.id,solution:task.solution}));
    until(phase);
  }
  ok(realm._command(c,'completeNpcContract',{}));
  assert.equal(realm._command(c,'completeNpcContract',{}).ok,false);
  const saved=new Realm({id:realm.id,seed:realm.seed,persistence,snapshot:realm.document()});
  const after=saved.captains.get(c.id).game.state, other=saved.captains.get(peer.id).game.state;
  assert.equal(after.narrative.localLife.heater.via,'crew');
  assert.equal(other.narrative.localLife.heater,undefined);
  assert.equal(after.peopleSeedVersion,other.peopleSeedVersion);
});

test('personal heaters and the rescued cat occupy clear floor without changing shared geometry, including reduced motion',()=>{
  function rendered(game,surface,prop,marker){
    assert.ok(isWalkable(surface,prop.x+prop.w/2,prop.y+prop.h/2,8));
    const before=JSON.stringify(surface), frames=[];
    for(const time of [0,1]){
      const calls=[], ctx={canvas:{width:320,height:260},fillRect(...args){if(this.fillStyle===marker)calls.push(args);},
        save(){},restore(){},translate(){},strokeRect(){},fillText(){},scale(){},setLineDash(){},measureText(){return {width:8};}};
      drawSurface(ctx,surface,{width:320,height:260,zoom:1,time,reduceMotion:true,lifeState:game.state,
        person:{...game.state.person,x:prop.x+64,y:prop.y+50},cameraX:prop.x-120,cameraY:prop.y-120,labels:[]});
      assert.ok(calls.length);frames.push(calls);
    }
    assert.deepEqual(frames[0],frames[1]);
    assert.equal(JSON.stringify(surface),before);
  }
  for(const choice of ['staff','visitors','second']){
    const g=makeHeater(choice), room=generateSurface(g.currentBody,g.state.seed,g.state.flags);
    const props=localProps(room,g.state);
    assert.equal(props.length,choice==='second'?2:1);
    for(const p of props)rendered(g,room,p,'#ffca69');
    g.state.stats.time+=1300;
    assert.equal(localProps(room,g.state).length,2);
  }
  const g=new Game('life-5');
  const alt=speaker(g,'nacre','bastion','earth-sef');
  decide(g,alt,'caption');
  assert.equal(localProps(generateSurface(g.currentBody,g.state.seed,g.state.flags),g.state).length,0);
  assert.equal(at(g,'copies').type,'work');
  let hall=enter(g,'crosswind-orsa','thawline-reception');
  assert.deepEqual(localProps(hall,g.state),[]);
  g.state.warzoneStories.evacuation.stage='done';
  visit(g,'crosswind','crosswind-orsa');
  const shift=at(g,'carrier');ok(g.acceptJob(shift.id));
  for(const token of ['bay-a','bay-b','bay-c'])ok(g.recordActivity('work',{token}));
  ok(g.turnInJob(shift.id));
  const restored=Game.fromSave(g.save());
  hall=enter(restored,'crosswind-orsa','thawline-reception');
  const props=localProps(hall,restored.state);assert.equal(props.length,1);
  rendered(restored,hall,props[0],'#c57b72');
});
