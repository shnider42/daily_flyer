import test from 'node:test';
import assert from 'node:assert/strict';
import {appFixture} from './helpers/app-fixture.mjs';
import {CRISIS_OPERATIONS} from '../public/crisis-missions.mjs';
import {LOGBOOK_KEY,loadLogbook} from '../public/logbook.mjs';
import {loadSettings,normalizeSettings} from '../public/settings.mjs';

const settingsKey='dfe.skyward.settings.v1';
const campaignKey='dfe.skyward.logbook.v1';
const storageFor=stored=>({getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)});

function selectCrisis(document,id=CRISIS_OPERATIONS[0].id){
  document.getElementById('operations-button').onclick();
  document.querySelector('[data-operation-group="crisis"]').onclick();
  document.getElementById('operation-list').onclick({target:{closest:selector=>selector==='[data-operation]'?{dataset:{operation:id}}:null}});
}
function launchCrisis(document,id){selectCrisis(document,id);document.getElementById('launch-operation').onclick();}

// Mission simulation outcomes have their own integration suite. Inject only the
// completed result here and let the real app frame, debrief and storage consume it.
function complete(app,frame,{outcome='full',seconds=200,counts={prevented:0,intercepted:0,detonated:0}}={}){
  Object.assign(app.sim.crisisState,{phase:'complete',outcome,counts,summary:`${app.sim.mission.title} · ${outcome} outcome · safe corridor reached`,alert:null});
  app.sim.time=seconds;app.sim.sortieStats.airTime=seconds;app.sim.sortieStats.distance=18000;
  app.sim.status='success';app.sim.objective=app.sim.crisisState.summary;
  frame(120);
}
function changePreference(document,key,value){
  document.getElementById('settings-content').dispatch('input',{target:{dataset:{setting:key},type:'range',value:String(value)}});
}

// The fixture intentionally does not build a DOM for generated innerHTML.
// Read the actual emitted input/card attributes rather than app source strings.
function markupElements(markup,tag){
  return [...markup.matchAll(new RegExp(`<${tag}\\b([^>]*)>`,'g'))].map(([,attributes])=>
    Object.fromEntries([...attributes.matchAll(/([a-z][\w-]*)(?:="([^"]*)")?/gi)].map(([,key,value])=>[key,value??''])));
}

test('the Crisis operation group exposes the ordered campaign and Next mission advances every chapter without rewriting historical progress',async t=>{
  const {app,document,stored,frame}=await appFixture(t);
  const historical=JSON.stringify({completed:{'first-light':{score:400,time:180}},lastMission:'new-teeth',totalTime:180});
  stored.set(campaignKey,historical);
  selectCrisis(document);
  assert.equal(app.screen,'operations');
  assert.equal(document.querySelector('[data-operation-group="crisis"]').getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelector('[data-operation-group="challenges"]').getAttribute('aria-pressed'),'false');
  const cards=markupElements(document.getElementById('operation-list').innerHTML,'button').filter(attributes=>attributes['data-operation']);
  assert.deepEqual(cards.map(attributes=>attributes['data-operation']),CRISIS_OPERATIONS.map(mission=>mission.id));
  assert.equal(document.getElementById('operation-count').textContent,`${CRISIS_OPERATIONS.length} AVAILABLE`);
  for(let index=0;index<CRISIS_OPERATIONS.length;index++){
    const mission=CRISIS_OPERATIONS[index];
    assert.ok(document.getElementById('launch-operation').textContent.includes(mission.title));
    document.getElementById('launch-operation').onclick();
    assert.equal(app.screen,'flight');assert.equal(app.sim.mission.id,mission.id);assert.equal(app.sim.player.aircraft,mission.aircraft);
    complete(app,frame);
    assert.equal(app.screen,'debrief');assert.equal(app.flightLog.flights[0].crisis.chapter,index+1);
    assert.equal(stored.get(campaignKey),historical,'this operation series keeps historical-campaign progress intact');
    const next=document.getElementById('next-mission');assert.equal(next.hidden,index===CRISIS_OPERATIONS.length-1);
    if(!next.hidden){next.onclick();assert.equal(app.screen,'operations');}
  }
  assert.equal(app.flightLog.totals.sorties,CRISIS_OPERATIONS.length);
  assert.equal(loadLogbook(storageFor(stored)).flights.length,CRISIS_OPERATIONS.length);
});

test('partial crisis outcomes persist as bronze, and even a faster partial sortie cannot replace a full record',async t=>{
  const {app,document,stored,frame}=await appFixture(t),mission=CRISIS_OPERATIONS[4];
  launchCrisis(document,mission.id);
  complete(app,frame,{outcome:'partial',seconds:55,counts:{prevented:1,intercepted:1,detonated:1}});
  const partial=app.flightRecordResult.report;
  assert.equal(partial.medal,'bronze');assert.equal(partial.medalTarget,null);assert.equal(partial.crisis.outcome,'partial');
  assert.equal(partial.crisis.prevented,1);assert.equal(partial.crisis.intercepted,1);assert.equal(partial.crisis.detonated,1);
  assert.ok(document.getElementById('debrief-flight-report').innerHTML.includes('Partial success'));
  assert.equal(document.getElementById('debrief-crew-report').hidden,true,'the app presents a single crisis result rather than duplicate reports');
  const savedPartial=JSON.parse(stored.get(LOGBOOK_KEY)).flights[0];
  assert.equal(savedPartial.medal,'bronze');assert.equal(savedPartial.crisis.detonated,1);

  document.getElementById('retry-mission').onclick();
  complete(app,frame,{outcome:'full',seconds:1200,counts:{prevented:2,intercepted:1,detonated:0}});
  const fullId=app.flightRecordResult.report.id;
  assert.equal(app.flightRecordResult.report.medal,'bronze','a slow full extraction may share the bronze tier');
  assert.equal(app.flightRecordResult.newBest,true,'completing the full objective outranks a quick partial extraction');
  assert.equal(app.flightLog.records[0].id,fullId);

  document.getElementById('retry-mission').onclick();
  complete(app,frame,{outcome:'partial',seconds:25,counts:{prevented:0,intercepted:0,detonated:3}});
  assert.equal(app.flightRecordResult.newBest,false);
  assert.equal(app.flightLog.records[0].id,fullId);
  const reloaded=loadLogbook(storageFor(stored));
  assert.equal(reloaded.records[0].id,fullId);assert.equal(reloaded.records[0].crisis.outcome,'full');assert.equal(reloaded.records[0].duration,1200);
  assert.equal(reloaded.flights.length,3);assert.equal(reloaded.flights.filter(report=>report.crisis.outcome==='partial').length,2);
});

test('the Sound and view flash slider applies, bounds and persists its preference without changing flight handling or record eligibility',async t=>{
  const {app,document,stored,frame}=await appFixture(t);
  launchCrisis(document);
  const initial=normalizeSettings(app.sim.settings);
  document.querySelector('[data-open-settings]').onclick();
  document.querySelector('[data-settings-tab="display"]').onclick();
  const content=document.getElementById('settings-content');
  assert.equal(document.getElementById('settings-dialog').open,true);
  assert.equal(content.getAttribute('aria-label'),'Sound and view settings');
  const slider=markupElements(content.innerHTML,'input').find(attributes=>attributes['data-setting']==='nuclearFlashIntensity');
  assert.ok(slider,'the generated settings panel contains a usable flash control');
  assert.equal(slider.type,'range');assert.equal(Number(slider.min),0);assert.equal(Number(slider.max),100);assert.equal(Number(slider.value),70);

  for(const [requested,expected]of [[35,35],[500,100],[-20,0],['invalid',70],[0,0]]){
    changePreference(document,'nuclearFlashIntensity',requested);
    assert.equal(app.sim.settings.nuclearFlashIntensity,expected);
    assert.equal(loadSettings(storageFor(stored)).nuclearFlashIntensity,expected);
    assert.equal(JSON.parse(stored.get(settingsKey)).nuclearFlashIntensity,expected);
  }
  assert.equal(app.sim.settings.assist,initial.assist);assert.equal(app.sim.settings.autoLevel,initial.autoLevel);
  assert.deepEqual(app.sim.settings.keyBindings,initial.keyBindings);
  document.getElementById('done-settings').onclick();assert.equal(app.paused,false);
  complete(app,frame,{seconds:180});
  assert.equal(app.flightRecordResult.report.recordEligible,true,'a visual accessibility preference cannot invalidate a sortie record');
  assert.equal(app.flightRecordResult.report.medal,'gold');
});

test('urgent crisis orders and nuclear feedback disappear during pause and debrief, then return when flight resumes',async t=>{
  const {app,document,frame}=await appFixture(t);
  launchCrisis(document,CRISIS_OPERATIONS[4].id);
  app.sim.detonateNuclearAt({x:app.sim.player.x,y:app.sim.player.y-400,z:app.sim.player.z,payload:'hydrogen',age:35});
  frame(120);
  const alert=document.getElementById('crisis-alert'),feedback=document.getElementById('nuclear-feedback');
  assert.equal(alert.hidden,false);assert.ok(document.getElementById('crisis-alert-title').textContent.includes('Prevent'));
  assert.ok(Number.parseInt(document.getElementById('crisis-alert-time').textContent)>0);
  assert.equal(feedback.hidden,false);assert.ok(app.audio.radiation>0);
  const elapsed=app.sim.crisisState.elapsed;
  document.getElementById('pause-button').onclick();frame(120);
  assert.equal(app.paused,true);assert.equal(alert.hidden,true);assert.equal(feedback.hidden,true);assert.equal(app.audio.radiation,0);
  assert.equal(app.sim.crisisState.elapsed,elapsed,'the mission countdown is frozen with the pause');
  document.getElementById('resume-button').onclick();frame(120);
  assert.equal(app.paused,false);assert.equal(alert.hidden,false);assert.equal(feedback.hidden,false);assert.ok(app.audio.radiation>0);
  complete(app,frame,{outcome:'partial',seconds:350,counts:{prevented:1,intercepted:1,detonated:1}});
  assert.equal(app.screen,'debrief');assert.equal(alert.hidden,true);assert.equal(feedback.hidden,true);
});
