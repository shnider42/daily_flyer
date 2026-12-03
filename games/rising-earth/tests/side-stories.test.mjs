import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNewState,normalizeState,dispatchEvent,getStats,getActiveQuest,getDialogue,
  SIDE_OBJECTS,SIDE_JOBS,getSideStories,getSideStoryObjective,getNpcJobs,
  getWorkshopUpgrades,getSideStoryUnlocks,normalizeSideStories,SAVE_KEY,
} from '../dist/progression.mjs';
import {terrainHeight} from '../dist/world.mjs';

const job=(state,id)=>getSideStories(state).find(value=>value.id===id);
const items=id=>SIDE_OBJECTS.filter(value=>value.jobId===id);
function act(state,event){
  const result=dispatchEvent(state,event);
  assert.equal(result.success,true,`${event.type} ${event.id||''}: ${result.notices.join('; ')}`);
  return result.state;
}
function recordAll(state,id){
  for(const item of items(id))state=act(state,{type:item.kind==='scan'?'side-scan':item.kind==='precision'?'side-technique-hit':item.kind==='checkpoint'?'side-checkpoint':'side-collect',id:item.id,world:item.world,technique:item.kind==='precision'?'disc':undefined});
  return state;
}
function finish(state,id){
  state=act(state,{type:'side-accept',id});
  state=recordAll(state,id);
  return act(state,{type:'side-turn-in',id});
}
function workshopState(){
  let state=finish(createNewState(),'bulma-radar');
  return finish(state,'bulma-calibration');
}
function namekState(){
  const state=workshopState();
  state.unlocks.namek=true;
  return act(state,{type:'travel',world:'namek'});
}

test('legacy saves gain empty optional jobs without changing the campaign or save key',()=>{
  const old=createNewState();delete old.sideStories;
  old.questIndex=5;old.inventory.zeny=213;old.totals.chargeSeconds=2;
  const state=normalizeState(old);
  assert.equal(SAVE_KEY,'dfe:rising-earth:save:v2');
  assert.equal(getActiveQuest(state).id,'quiet-force');
  assert.equal(state.inventory.zeny,213);
  assert.deepEqual(state.sideStories.accepted,[]);
  assert.deepEqual(getSideStoryUnlocks(state),{radarUnlocked:false,workshopUnlocked:false,namekSurveyComplete:false});
  assert.equal(getStats(state).radarRange,0);
  assert.deepEqual(normalizeState(state),state);
});

test('Bulma has her proper identity and the first repair job is immediately available',()=>{
  const state=createNewState();
  assert.equal(getDialogue(state,'capsule').speaker,'Bulma');
  assert.equal(getDialogue(state,'namek-capsule').speaker,'Bulma');
  assert.equal(getDialogue(state,'bulma').npc,'bulma');
  assert.equal(job(state,'bulma-radar').status,'available');
  assert.equal(job(state,'bulma-calibration').status,'locked');
  assert.equal(job(state,'roshi-conditioning').status,'available');
  assert.deepEqual(getNpcJobs(state,'capsule').map(value=>value.id),['bulma-radar','bulma-calibration']);
  const talked=act(state,{type:'talk',id:'capsule'});
  assert.equal(talked.totals.talks.capsule,1);
  assert.equal(act(talked,{type:'talk',id:'namek-capsule'}).totals.talks.bulma,1);
});

test('early component recovery counts, but only an accepted returned job grants the radar once',()=>{
  let state=recordAll(createNewState(),'bulma-radar');
  assert.equal(job(state,'bulma-radar').status,'available');
  assert.equal(job(state,'bulma-radar').current,3);
  assert.equal(state.xp,0);assert.equal(state.inventory.zeny,0);
  assert.equal(dispatchEvent(state,{type:'side-turn-in',id:'bulma-radar'}).success,false);
  state=act(state,{type:'side-accept',id:'bulma-radar'});
  assert.equal(job(state,'bulma-radar').status,'ready');
  state=act(state,{type:'side-turn-in',id:'bulma-radar'});
  assert.equal(job(state,'bulma-radar').status,'complete');
  assert.equal(state.sideStories.radarUnlocked,true);
  assert.equal(getStats(state).radarRange,80);
  assert.equal(state.inventory.zeny,90);assert.equal(state.xp,40);
  assert.equal(state.questIndex,0);
  assert.deepEqual(state.unlocks,{kiBlast:false,flight:false,beam:false,disc:false,kaio:false,namek:false});
  const duplicate=dispatchEvent(state,{type:'side-turn-in',id:'bulma-radar'});
  assert.equal(duplicate.success,false);assert.deepEqual(duplicate.state,state);
  assert.equal(dispatchEvent(state,{type:'side-collect',id:'radar-coil',world:'earth'}).success,false);
});

test('calibration needs a repaired radar and three distinct valid field readings',()=>{
  let state=createNewState();
  assert.equal(dispatchEvent(state,{type:'side-accept',id:'bulma-calibration'}).success,false);
  assert.equal(dispatchEvent(state,{type:'side-scan',id:'earth-scan-coast',world:'earth'}).success,false);
  state=finish(state,'bulma-radar');
  state=act(state,{type:'side-accept',id:'bulma-calibration'});
  state=act(state,{type:'side-scan',id:'earth-scan-coast',world:'earth'});
  assert.equal(dispatchEvent(state,{type:'side-scan',id:'earth-scan-coast',world:'earth'}).success,false);
  assert.equal(dispatchEvent(state,{type:'side-scan',id:'earth-scan-forest',world:'namek'}).success,false);
  assert.equal(dispatchEvent(state,{type:'side-scan',id:'invented',world:'earth'}).success,false);
  assert.equal(dispatchEvent(state,{type:'side-scan',id:'radar-lens',world:'earth'}).success,false);
  assert.equal(job(state,'bulma-calibration').current,1);
  for(const id of ['earth-scan-forest','earth-scan-valley'])state=act(state,{type:'side-scan',id,world:'earth'});
  assert.equal(job(state,'bulma-calibration').status,'ready');
  state=act(state,{type:'side-turn-in',id:'bulma-calibration',npc:'capsule'});
  assert.equal(state.sideStories.workshopUnlocked,true);
  assert.equal(state.questIndex,0);
  assert.equal(getStats(state).workshopUnlocked,true);
});

test('Krillin precision accepts only learned disc hits on two different reusable targets',()=>{
  let state=createNewState();
  assert.equal(dispatchEvent(state,{type:'side-accept',id:'krillin-precision'}).success,false);
  assert.equal(dispatchEvent(state,{type:'side-hit',id:'precision-east',world:'earth',technique:'disc'}).success,false);
  state.unlocks.kiBlast=true;state=act(state,{type:'talk',id:'krillin'});
  assert.equal(state.unlocks.disc,true);
  assert.equal(dispatchEvent(state,{type:'side-hit',id:'precision-east',world:'earth',technique:'blast'}).success,false);
  state=act(state,{type:'side-hit',id:'precision-east',world:'earth',technique:'disc'});
  assert.equal(dispatchEvent(state,{type:'side-hit',id:'precision-east',world:'earth',technique:'disc'}).success,false);
  state=act(state,{type:'side-accept',id:'krillin-precision'});
  assert.equal(job(state,'krillin-precision').status,'active');
  assert.equal(job(state,'krillin-precision').current,1);
  state=act(state,{type:'side-technique-hit',id:'precision-west',world:'earth',technique:'disc'});
  assert.equal(job(state,'krillin-precision').status,'ready');
  state=act(state,{type:'side-turn-in',id:'krillin-precision'});
  assert.equal(state.skillPoints,1);
  assert.equal(state.totals.kills.dummy,0,'training frames must not complete Roshi’s campaign dummy exercise');
  assert.deepEqual(state.defeatedEnemies,[]);
});

test('Roshi honors earlier training and route visits without requiring a repeatable enemy',()=>{
  let state=createNewState();state.inventory.zeny=35;
  state=act(state,{type:'train',stat:'body'});
  state=recordAll(state,'roshi-conditioning');
  state=act(state,{type:'side-accept',id:'roshi-conditioning'});
  assert.equal(job(state,'roshi-conditioning').status,'ready');
  const before=state.inventory.senzu;
  state=act(state,{type:'side-turn-in',id:'roshi-conditioning'});
  assert.equal(state.inventory.senzu,before+1);
  assert.equal(state.questIndex,0);
  const old=createNewState();old.training={body:10,ki:10,spirit:10};old.totals.trainingSessions=0;
  const legacy=act(recordAll(old,'roshi-conditioning'),{type:'side-accept',id:'roshi-conditioning'});
  assert.equal(job(legacy,'roshi-conditioning').status,'ready','legacy maxed training cannot strand this optional job');
});

test('Namek supplies support early recovery and unlock a distinct research request',()=>{
  assert.equal(dispatchEvent(createNewState(),{type:'side-collect',id:'namek-supply-1',world:'namek'}).success,false);
  let state=recordAll(namekState(),'dende-supplies');
  assert.equal(job(state,'bulma-namek-survey').status,'locked');
  state=act(state,{type:'side-accept',id:'dende-supplies'});
  assert.equal(job(state,'dende-supplies').status,'ready');
  state=act(state,{type:'side-turn-in',id:'dende-supplies',npc:'dende'});
  assert.equal(job(state,'bulma-namek-survey').status,'available');
  assert.equal(state.totals.talks.dende,0);
  assert.deepEqual(getNpcJobs(state,'namek-capsule').map(value=>value.id),['bulma-namek-survey']);
  state=finish(state,'bulma-namek-survey');
  assert.equal(getSideStoryUnlocks(state).namekSurveyComplete,true);
  assert.equal(state.inventory.namekDragonballs.length,0);
  assert.equal(state.totals.kills.scout,0);
});

test('all six optional requests complete with unique rewards and a cleared tracker',()=>{
  let state=workshopState();
  state=act(state,{type:'train',stat:'spirit'});
  state=finish(state,'roshi-conditioning');
  state.unlocks.kiBlast=true;state=act(state,{type:'talk',id:'krillin'});
  state=finish(state,'krillin-precision');
  state.unlocks.namek=true;state=act(state,{type:'travel',world:'namek'});
  state=finish(state,'dende-supplies');state=finish(state,'bulma-namek-survey');
  assert.equal(state.sideStories.completed.length,6);
  assert.ok(getSideStories(state).every(value=>value.status==='complete'));
  assert.equal(getSideStoryObjective(state),null);
  assert.deepEqual(normalizeState(JSON.stringify(state)),state);
  for(const definition of SIDE_JOBS){
    const before=normalizeState({...state,world:definition.world});
    const result=dispatchEvent(before,{type:'side-turn-in',id:definition.id});
    assert.equal(result.success,false);assert.deepEqual(result.state,before);
  }
});

test('workshop purchases spend the listed cost and change real bounded combat stats',()=>{
  assert.equal(dispatchEvent(createNewState(),{type:'workshop-buy',id:'vitality'}).success,false);
  let state=workshopState();state.inventory.zeny=3000;
  const original=getStats(state);
  for(const id of ['vitality','reservoir','radar','regulator']){
    const upgrade=getWorkshopUpgrades(state).find(value=>value.id===id),before=state.inventory.zeny;
    state=act(state,{type:'workshop-buy',id});
    assert.equal(state.inventory.zeny,before-upgrade.cost);
  }
  const upgraded=getStats(state);
  assert.equal(upgraded.maxHp,original.maxHp+18);
  assert.equal(upgraded.maxKi,original.maxKi+12);
  assert.equal(upgraded.radarRange,120);assert.equal(upgraded.radarPrecision,1);
  assert.equal(upgraded.kiRegen,original.kiRegen+.4);assert.equal(upgraded.chargeRate,original.chargeRate+2);
  state=act(state,{type:'workshop-buy',id:'radar'});
  assert.equal(getStats(state).radarRange,160);
  const maxed=getWorkshopUpgrades(state).find(value=>value.id==='radar');
  assert.equal(maxed.maxed,true);assert.equal(maxed.cost,null);assert.equal(maxed.available,false);
  const rejected=dispatchEvent(state,{type:'workshop-buy',id:'radar'});
  assert.equal(rejected.success,false);assert.deepEqual(rejected.state,state);
  state.inventory.zeny=0;
  assert.equal(dispatchEvent(state,{type:'workshop-buy',id:'vitality'}).success,false);
  assert.equal(dispatchEvent(state,{type:'workshop-buy',id:'invented'}).success,false);
});

test('tracker follows an explicit optional job and points home when it is ready',()=>{
  let state=act(createNewState(),{type:'side-accept',id:'bulma-radar'});
  state=act(state,{type:'side-accept',id:'roshi-conditioning'});
  assert.equal(getSideStoryObjective(state).id,'roshi-conditioning');
  state=act(state,{type:'side-track',id:'bulma-radar'});
  assert.equal(getSideStoryObjective(state).id,'bulma-radar');
  state=recordAll(state,'bulma-radar');
  const objective=getSideStoryObjective(state);
  assert.equal(objective.ready,true);assert.equal(objective.world,'earth');
  assert.equal(objective.x,75);assert.equal(objective.z,35);
  state=act(state,{type:'side-turn-in',id:'bulma-radar'});
  assert.equal(getSideStoryObjective(state).id,'roshi-conditioning');
  assert.equal(dispatchEvent(state,{type:'side-track',id:'bulma-radar'}).success,false);
});

test('normalization contains malformed optional data and reducers never mutate input',()=>{
  const raw={accepted:['bulma-radar','bulma-radar','bogus'],completed:[],collected:['radar-coil','radar-coil','namek-scan-reeds'],scanned:['radar-lens'],precision:null,checkpoints:['roshi-coast',null],radarUnlocked:true,workshopUnlocked:true,upgrades:{vitality:99},tracked:'bogus'};
  const side=normalizeSideStories(raw);
  assert.deepEqual(side.accepted,['bulma-radar']);assert.deepEqual(side.collected,['radar-coil']);
  assert.deepEqual(side.scanned,[]);assert.equal(side.radarUnlocked,false);assert.equal(side.workshopUnlocked,false);
  assert.equal(side.upgrades.vitality,0);assert.equal(side.tracked,null);
  assert.deepEqual(normalizeSideStories(side),side);
  const capped=normalizeSideStories({completed:['bulma-radar','bulma-calibration'],upgrades:{vitality:100,reservoir:-5,radar:Infinity,regulator:'2'}});
  assert.deepEqual(capped.upgrades,{vitality:3,reservoir:0,radar:0,regulator:2});
  const state=workshopState(),snapshot=JSON.stringify(state);
  dispatchEvent(state,{type:'workshop-buy',id:'radar'});
  dispatchEvent(state,{type:'side-accept',id:'roshi-conditioning'});
  getSideStories(state);getSideStoryObjective(state);getWorkshopUpgrades(state);
  assert.equal(JSON.stringify(state),snapshot);
});

test('all authored optional activities have distinct usable in-world locations',()=>{
  const ids=new Set();
  for(const item of SIDE_OBJECTS){
    assert.ok(!ids.has(item.id));ids.add(item.id);
    assert.ok(SIDE_JOBS.some(value=>value.id===item.jobId));
    assert.ok(Number.isFinite(item.x)&&Number.isFinite(item.z));
    assert.ok(Math.hypot(item.x,item.z)<170);
    assert.ok(terrainHeight(item.world,item.x,item.z)>.8,`${item.id} must be above water`);
    for(const other of SIDE_OBJECTS)if(other!==item&&other.world===item.world)assert.ok(Math.hypot(item.x-other.x,item.z-other.z)>3,`${item.id} overlaps ${other.id}`);
  }
});
