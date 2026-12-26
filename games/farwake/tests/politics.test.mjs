import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { generateSurface } from '../dist/surface.mjs';
import { advanceWorldDirector, eventSpawnDescriptors, syncDirectorWorld } from '../dist/world-director.mjs';
import { politicalContext, politicalSummary, politicalNews } from '../dist/politics.mjs';
import { portProfile } from '../dist/port-traffic.mjs';
import { systemContext } from '../dist/encounter-context.mjs';

function tick(g, seconds) {
  g.state.stats.time = seconds;
  g.state.worldDirector = advanceWorldDirector(g.worldDirector,seconds,{seed:g.state.seed,systems:g.galaxy}).state;
}
function dispatch(g, want) {
  for (let s=910;s<86400;s+=120) {
    tick(g,s);
    const e=g.worldDirector.events.find(e=>e.status==='active'&&want(e));
    if(e)return e;
  }
  assert.fail('No matching incident');
}
function desk(g, {systemId, bodyId}) {
  g._persistRuntime();
  g.state.systemId=systemId;
  g._loadSystem(systemId);
  const body=g.system.bodies.find(b=>b.id===bodyId);
  Object.assign(g.state.ship,{x:body.x+body.radius+60, y:body.y});
  assert.ok(g.dock(bodyId).ok);
  const npc=generateSurface(body,g.state.seed,g.state.flags).entities.find(e=>e.id==='quest:profession-desk:'+bodyId);
  Object.assign(g.state.person,{x:npc.x, y:npc.y});
  return npc.id;
}
const offer = (g,entityId,kind)=>g.professionBoard(entityId).offers.find(o=>o.professionId===kind);

test('seeded patrols use regional claimants, hold the quiet opening and keep hull identities through partial response',()=>{
  const sides=new Set(), sites=new Set();
  for(let i=0;i<8;i++){
    const g=new Game('patrol-mix-'+i);
    const opts={systems:[g.galaxy.find(s=>s.id==='sable')],seed:g.state.seed};
    const start=advanceWorldDirector(null,0,opts).state;
    assert.deepEqual(advanceWorldDirector(start,900,opts).state.events,[]);
    const result=advanceWorldDirector(start,24000,opts).state;
    assert.deepEqual(advanceWorldDirector(JSON.parse(JSON.stringify(start)),24000,opts).state,result);
    for(const event of result.history){
      if(!['clash','raid'].includes(event.type))continue;
      sites.add(event.bodyId);sides.add(event.rivalFactionId);
      assert.equal(event.politics.issue,'refinery shipments');
      const live={...event,status:'active',neutralized:[event.spawnIds[0]]};
      const [remaining]=eventSpawnDescriptors(live);
      assert.equal(remaining.classId,'kestrel');assert.equal(remaining.faction,event.rivalFactionId);
    }
  }
  assert.deepEqual(sides,new Set(['cinder','freewake']));
  assert.deepEqual(sites,new Set(['tallow','checkpoint']));
});

test('captain affiliations never change the shared dispute or authorize a rival military shift',()=>{
  const g=new Game('dispatch-check');
  const e=dispatch(g,e=>e.politics?.kind==='clash');
  assert.equal(systemContext(g.galaxy.find(s=>s.id===e.systemId)).border,true);
  const id=desk(g,e);
  const before=structuredClone(g.worldDirector);
  assert.ok(g.enlistProfession({professionId:'doctor',entityId:id}).ok);
  const neutral=offer(g,id,'doctor');
  assert.equal(neutral.eventId,e.id);assert.equal(neutral.cost,16);
  assert.equal(politicalContext(g).independent,true);
  const resident={id:'clerk',type:'npc'};
  const line=politicalNews(g,resident);assert.ok(line);
  g.state.narrative.pledge=e.rivalFactionId;
  assert.equal(politicalContext(g).alignment,'opponent');
  assert.notEqual(politicalNews(g,resident),line);
  assert.equal(offer(g,id,'doctor').eventId,null);
  assert.equal(g.professionAction(neutral.actions[0]).ok,false,'an expired neutral quote must be rejected');
  const medic=offer(g,id,'paramedic');
  assert.equal(medic.eventId,e.id);assert.equal(medic.cost,18);
  g.state.rep[e.factionId]=18;
  assert.equal(offer(g,id,'paramedic').cost,14,'local standing can finance a care flight');
  g.state.rep[e.factionId]=-16;
  assert.equal(offer(g,id,'paramedic').cost,18);
  g.state.rep[e.factionId]=0;
  Object.assign(g.state.professions.careers.military,{enlisted:true,factionId:e.rivalFactionId});
  assert.equal(offer(g,id,'military').actions[0].available,false);
  g.state.professions.careers.military.factionId=e.factionId;
  assert.equal(politicalContext(g).alignment,'supporter');
  assert.equal(politicalContext(g).source,'military');
  assert.deepEqual(g.worldDirector,before);
  const military=offer(g,id,'military');
  assert.equal(military.eventId,e.id);assert.ok(g.professionAction(military.actions[0]).ok);
  assert.equal(g.state.professions.active.opposingFaction,e.rivalFactionId);
  assert.equal(Game.fromSave(g.save()).state.professions.active.opposingFaction,e.rivalFactionId);
  tick(g,e.expiresAt+10);syncDirectorWorld(g,g.worldDirector);
  assert.equal(politicalContext(g).active,false);
  assert.equal(g.worldDirector.conditions[e.systemId+':'+e.bodyId].serviceMultiplier,1.08);
  assert.equal(g.professionAction({action:'claimRelief',eventId:e.id,entityId:id}).ok,false);
});

test('a treaty is one public noncombat incident with two real clinics and a stable deadline',()=>{
  const g=new Game('dispatch-check');
  const e=dispatch(g,e=>e.politics?.partner);
  const partner=e.politics.partner;
  assert.notEqual(partner.factionId,e.factionId);assert.notEqual(partner.systemId,e.systemId);
  assert.deepEqual(eventSpawnDescriptors(e),[]);
  for (const endpoint of [e,partner]) {
    const system=g.galaxy.find(s=>s.id===endpoint.systemId);
    assert.equal(portProfile(system,system.bodies.find(b=>b.id===endpoint.bodyId)).restricted,false);
  }
  const id=desk(g,partner);
  const neutral=politicalContext(g);
  assert.equal(neutral.kind,'accord');assert.equal(neutral.active,true);assert.equal(neutral.armed,false);
  assert.equal(neutral.eventId,e.id);
  assert.ok(politicalSummary(g).some(t=>t.includes(partner.bodyName)&&t.includes(e.bodyName)));
  const saved=Game.fromSave(g.save());assert.deepEqual(politicalContext(saved),neutral);
  assert.ok(saved.enlistProfession({professionId:'doctor',entityId:id}).ok);
  const offerBefore=offer(saved,id,'doctor');
  assert.equal(offerBefore.eventId,e.id);
  tick(saved,e.expiresAt+6);
  assert.equal(saved.professionAction(offerBefore.actions[0]).ok,false,'expired dispatch must not bill for an unrelated clinical shift');
  assert.equal(saved.worldDirector.conditions[partner.systemId+':'+partner.bodyId],undefined);
});

test('an independent start, law, sponsor, pledge, volunteer and military are distinguishable without a live alert',()=>{
  const g=new Game('public-role');
  assert.equal(politicalContext(g).source,'independent');
  assert.equal(politicalContext(g).allegiance,null);
  g.state.warzone.side='meridian';assert.equal(politicalContext(g).source,'volunteer');
  g.state.alliance='cinder';assert.equal(politicalContext(g).source,'sponsor');
  g.state.narrative.pledge='lantern';assert.equal(politicalContext(g).source,'pledge');
  Object.assign(g.state.professions.careers.law,{enlisted:true,factionId:'concord'});
  assert.equal(politicalContext(g).source,'law');
  Object.assign(g.state.professions.careers.military,{enlisted:true,factionId:'freewake'});
  g.state.militaryCareer.branchId='navy';assert.match(politicalSummary(g)[0],/Freewake Navy/);
  assert.equal(politicalNews(g,{id:'old',data:{techLevel:'preflight'}}),null);
  assert.equal(politicalNews(g,{id:'terminal',data:{automated:true}}),null);
});
