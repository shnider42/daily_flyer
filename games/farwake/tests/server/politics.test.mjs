import test from 'node:test';
import assert from 'node:assert/strict';
import { Realm } from '../../server/realm.mjs';
import { politicalContext } from '../../dist/politics.mjs';

function order(puzzle) {
  const names = /unstable cells/.test(puzzle.clues[0]) ? ['Aster','Celia','Bram'] :
    /violet/.test(puzzle.clues[0]) ? ['Eli','Fenn','Daro'] : ['Iris','Gita','Holl'];
  return names.map(name=>puzzle.inputs[0].options.find(o=>o.label===name).id);
}

test('two real clinics resolve one agreement, with personal quotes and no remote credit after restart',async t=>{
  let now = 1_800_000_000_000;
  t.mock.method(Date,'now',()=>now);
  const persistence={async save(id,version,snapshot){this.data=structuredClone(snapshot);this.version=version+1;return {version:this.version};}};
  const realm=new Realm({id:'CLINICS1',seed:'dispatch-check',persistence});
  const captains=[];
  for (const name of ['A','B','Observer']) {
    const {captain}=await realm.createCaptain(name);
    assert.ok(realm.attach(captain,{close(){}}).ok);captains.push(captain);
  }
  function tick(seconds){now+=seconds*1000;realm.step(1/30,realm.tick+1,now);}
  let event;
  for(let round=0;round<720&&!event;round++){
    tick(120);
    event=realm.director.events.find(e=>e.status==='active'&&e.type==='rescue'&&e.politics?.partner);
  }
  assert.ok(event);
  const stops=[event,event.politics.partner];
  for(const [index,stop] of stops.entries()){
    const c=captains[index],v=realm.vessels.get(c.ownedVesselId);
    v.systemId=c.game.state.systemId=stop.systemId;realm._bindCaptain(c);
    const b=realm._room(stop.systemId).runtime.bodies.find(b=>b.id===stop.bodyId);
    Object.assign(v.ship,{x:b.x,y:b.y+b.radius+60,vx:0,vy:0});
    const dock=await realm.command(c,'dock',{id:b.id});
    assert.equal(dock.ok,true,dock.reason);
    const desk=realm._surface(c).entities.find(e=>e.id==='quest:profession-desk:'+b.id);
    Object.assign(c.game.state.person,{x:desk.x,y:desk.y});
    assert.ok((await realm.command(c,'enlistProfession',{professionId:'doctor',entityId:desk.id})).ok);
    if(index)c.game.state.rep[stop.factionId]=-20;
    const view=c.game.professionBoard(desk.id).offers.find(o=>o.professionId==='doctor');
    assert.equal(view.eventId,event.id);assert.equal(politicalContext(c.game).armed,false);
    const before=c.game.state.credits;
    const action={...view.actions[0],cost:0,reward:99999,progress:99999};
    assert.equal((await realm.command(c,'professionAction',{...action,eventId:'another-dispatch'})).ok,false);
    assert.equal((await realm.command(c,'professionAction',action)).ok,true);
    assert.equal(before-c.game.state.credits,index?20:16);
    assert.equal(event.progress,index);
    let command;
    for(let round=0;round<3;round++){
      const stage=c.game.professionBoard(desk.id).active;
      command={action:'triage',entityId:desk.id,jobId:view.id,solution:order(stage.puzzle)};
      if(!round)assert.equal((await realm.command(captains[2],'professionAction',command)).ok,false);
      assert.ok((await realm.command(c,'professionAction',command)).ok);
    }
    assert.equal((await realm.command(c,'professionAction',command)).ok,false);
    assert.equal(event.progress,index+1);
    assert.equal(event.contributors[c.id].aid,1);
  }
  tick(6);
  for(const endpoint of stops)assert.equal(realm.director.conditions[endpoint.systemId+':'+endpoint.bodyId].serviceMultiplier,.96);
  const claim={action:'claimRelief',eventId:event.id,entityId:'quest:profession-desk:'+event.bodyId};
  assert.equal((await realm.command(captains[1],'professionAction',claim)).ok,false);
  assert.equal((await realm.command(captains[2],'professionAction',claim)).ok,false);
  assert.equal((await realm.command(captains[0],'professionAction',claim)).paid,45);
  await realm.flush();
  const restored=new Realm({id:realm.id,persistence,version:persistence.version,snapshot:persistence.data});
  const saved=restored.director.history.find(e=>e.id===event.id);
  assert.equal(saved.outcome,'stabilized');
  assert.deepEqual(saved.politics.partner,stops[1]);
  assert.equal(saved.contributors[captains[0].id].claimed,true);
  assert.equal(saved.contributors[captains[1].id].claimed,false);
  assert.equal(saved.contributors[captains[2].id],undefined);
});
