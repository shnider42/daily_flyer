import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { Realm } from '../server/realm.mjs';
import { earthLetter, conversation } from '../dist/npc-dialogue.mjs';
import { stepWatch, grappleFactor, shipmateNews } from '../dist/watch-history.mjs';
import { dispatchNote } from '../dist/port-dispatch.mjs';
import { generateSurface } from '../dist/surface.mjs';

function dock(g,id){
  if(g.state.mode==='person')g.launch();
  const b=g.system.bodies.find(b=>b.id===id);
  Object.assign(g.state.ship,{x:b.x,y:b.y+b.radius+45,vx:0,vy:0});
  const landed=g.dock(id);
  assert.ok(landed.ok,landed.reason);
  return generateSurface(b,g.state.seed,g.state.flags).entities;
}
function watch(){
  const g = new Game('watch-sea-63',{startMode:'casual',startContext:'solo',casualCrewCount:8,starterShip:'osprey'});
  assert.ok(g.travel('crosswind').ok);
  const enemy=g.system.enemies.find(e=>e.faction==='meridian');
  Object.assign(enemy,{x:g.state.ship.x+80,y:g.state.ship.y,targetVesselId:g.state.ship.id,warzoneTargetKind:'player'});
  return {g,enemy};
}
test('an independent watch stays loyal. A rare warning needs an engaged foe and survives a save',()=>{
  const {g,enemy}=watch();
  assert.equal(g.state.crew.length,8);
  stepWatch(g,.1);
  assert.ok(!g.state.ship.watchIncident);
  g.state.warzone.side='freewake';
  enemy.targetVesselId=null;
  stepWatch(g,1);
  assert.ok(!g.state.ship.watchIncident);
  enemy.targetVesselId=g.state.ship.id;
  stepWatch(g,1);
  const incident=g.state.ship.watchIncident;
  assert.equal(incident.phase,'warning');
  assert.equal(incident.faction,'meridian');
  const crew={type:'crew',data:{crewId:incident.memberId}};
  assert.match(shipmateNews(g,crew),/bypass/);
  const restored=Game.fromSave(g.save());
  assert.deepEqual(restored.state.ship.watchIncident,incident);
  const energy=restored.state.ship.energy;
  assert.ok(restored.isolateBypass().ok);
  assert.equal(restored.isolateBypass().ok,false);
  assert.equal(restored.state.ship.energy,energy);
  for(let i=0;i<650;i++)stepWatch(restored,.1);
  assert.equal(restored.state.ship.watchIncident.phase,'isolated');
  assert.ok(!restored.state.crew.some(m=>m.compromised));
});
test('the bypass needs physical access and a live threat. Retreat cancels, staying can cost power once',()=>{
  for(const retreat of [true,false]){
    const {g,enemy}=watch();
    g.state.warzone.side='freewake';
    const h=g.state.ship,energy=h.energy;
    const risk=grappleFactor(g,enemy);
    g.state.crew.find(m=>m.role==='security').down=true;
    assert.ok(grappleFactor(g,enemy)>risk);
    stepWatch(g,.1);
    assert.equal(h.watchIncident.phase,'warning');
    enemy.targetVesselId=null;
    if(retreat)enemy.x+=1800;
    for(let i=0;i<550&&h.watchIncident.phase==='warning';i++)g.stepPilot(.1);
    assert.equal(h.watchIncident.phase,retreat?'aborted':'tripped');
    if(retreat)assert.equal(h.energy,energy);
    else assert.ok(energy-h.energy>=30&&energy-h.energy<=32,'weapon bus discharge before passive recharge');
    if(!retreat)assert.ok(Object.values(h.gunneryCooldowns).some(t=>t>=6));
  }
});
test('the command can only isolate a bypass on the authenticated, occupied ship',async()=>{
  const persistence={kind:'memory',async save(_id,version){return {version:version+1};}};
  const realm=new Realm({id:'CUTBYP',seed:'deck-first-aid',persistence});
  const players=[];
  for (const name of ['Owner','Guest']){
    const {captain}=await realm.createCaptain(name);
    assert.ok(realm.attach(captain,{close(){}}).ok);players.push(captain);
    Object.assign(realm.vessels.get(captain.ownedVesselId).ship,{x:2000+players.length*30,y:2000,vx:0,vy:0});
  }
  const [owner,guest]=players,v=realm.vessels.get(owner.ownedVesselId);
  v.allowCrew=true;
  assert.ok(realm._command(guest,'boardShip',{vesselId:v.id}).ok);
  v.ship.watchIncident={phase:'warning',name:'Sailor',memberId:'casual-1',remaining:10};
  assert.equal(realm._command(guest,'isolateBypass',{captainId:owner.id,vesselId:v.id}).ok,false);
  assert.equal(v.ship.watchIncident.phase,'warning');
  const cut=realm._command(owner,'isolateBypass',{vesselId:guest.ownedVesselId});
  assert.ok(cut.ok,cut.reason);
  assert.equal(realm.snapshotFor(owner).state.ship.watchIncident.phase,'isolated');
});
test('a named referral survives departure, pays once and lowers a real service quote for one shift',()=>{
  const g = new Game('public-rides');
  const visitDesk=port=>{
    const desk=dock(g,port).find(p=>p.id==='quest:passage-desk:'+port);
    Object.assign(g.state.person,{x:desk.x,y:desk.y});
    return desk.id;
  };
  const source=visitDesk('morrow'),[fare]=g.passengerOffers();
  assert.ok(g.acceptPassenger(fare.id,source).ok);
  const destination=visitDesk(fare.targetBody);
  assert.ok(!g.availableJobs().some(j=>j.dispatchKey));
  assert.ok(g.deliverPassenger(destination).ok);
  const job=g.availableJobs().find(j=>j.dispatchKey);
  assert.ok(job.title.includes(fare.name));
  assert.ok(g.acceptJob(job.id).ok);
  const r=Game.fromSave(g.save());
  dock(r,'morrow');
  r.state.ship.hull-=60;
  const before=r.serviceQuote('repair').cost;
  assert.ok(r.turnInJob(job.id).ok);
  assert.ok(r.serviceQuote('repair').cost<before);
  assert.match(dispatchNote(r),/back pay/);
  assert.equal(r.turnInJob(job.id).ok,false);
  assert.ok(!r.hasFlag('delivered_medicine'));
  r.state.stats.time+=1201;
  assert.equal(r.serviceQuote('repair').cost,before);
  dock(r,'kettle');
  assert.ok(!r.availableJobs().some(j=>j.dispatchKey));
});
test('local aftermath can offer relief work and the signed job survives the end of the emergency',()=>{
  const g=new Game('closed-lane');
  dock(g,'morrow');
  const d=g.worldDirector;
  d.conditions['hearth:kettle']={eventId:'medicine',title:'Clinic under strain',text:'Beds needed.',until:d.time+5};
  const job=g.availableJobs().find(j=>j.dispatchKey);
  assert.match(job.description,/field packs/);
  assert.ok(g.acceptJob(job.id).ok);
  d.time+=10;
  assert.equal(g.availableJobs().find(j=>j.dispatchKey).id,job.id);
  dock(g,'kettle');
  assert.ok(g.turnInJob(job.id).ok);
  assert.equal(g.serviceQuote('rest').support,job.title);
});
test('a real dockside voice can hint at Earth without enlisting the captain or adding evidence',()=>{
  let found=false;
  for(let i=0;i<24&&!found;i++){
    const g=new Game('letters-'+i);
    for(const person of dock(g,'kettle')){
      const report=conversation(g,person,{record:false});
      if(!report.rumor?.includes('retired that stamp'))continue;
      found=true;
      assert.equal(g.state.narrative.quests.earth_long_silence,undefined);
      assert.equal(earthLetter(g,person,'medic',2),null);
      g.state.narrative.quests.earth_long_silence={status:'active'};
      assert.equal(earthLetter(g,person,'medic',1),null);
    }
  }
  assert.ok(found);
});
