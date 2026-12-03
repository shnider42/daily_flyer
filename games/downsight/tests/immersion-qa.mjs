// Run beside public/index.html, or directly from tests/ with a same-origin server.
// No simulator/model/equipment mutation: gameplay is driven through real controls.
const $=id=>document.getElementById(id),frame=$('game-frame'),shell=$('frame-shell');
const query=new URLSearchParams(location.search);
const gameURL=new URL(query.get('game')||(new URL('.',import.meta.url).pathname.endsWith('/tests/')?'../public/index.html':'./index.html'),location.href);
const preferenceKeys=['downsight.settings.v1','downsight.bindings.v1'];
const names={remington700:'Remington 700',glock17:'Glock 17','brown-bess':'Brown Bess Musket',m249:'FN M249'};
const cases=[[1280,720],[2560,1440],[390,844],[844,390]];
const results=[],performanceResults=[];
let busy=false,ready=false,stopping=false,current='',kind='',restored=false,viewport=[390,844],lastLive=0;
const win=()=>frame.contentWindow,doc=()=>frame.contentDocument,state=()=>win()?.downsight?.state;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(value,message)=>{if(!value)throw Error(message);};
class Stopped extends Error{}
function guard(){if(stopping)throw new Stopped('Stopped by the reviewer.');}
function element(id){const e=doc()?.getElementById(id);assert(e,`Missing game #${id}`);return e;}
function visible(e){const r=e.getBoundingClientRect(),css=win().getComputedStyle(e);return !e.hidden&&css.display!=='none'&&css.visibility!=='hidden'&&r.width>0&&r.height>0;}
function setCurrent(value){current=value;$('current-label').textContent=value;showLive(true);}
function showLive(force=false){
  if(!force&&performance.now()-lastLive<240)return;lastLive=performance.now();const s=state();if(!s)return;
  const op=s.firearm.operation||s.equipment.hearingOperation;
  $('live').textContent=JSON.stringify({weapon:s.weapon,playing:s.playing,operation:op?`${op.action} ${Math.round(op.progress*100)}% · ${op.phaseLabel||'equipment'}`:null,chamber:s.firearm.chamber,rounds:s.firearm.rounds,ears:s.equipment.hearingProtection?'on':'off',optics:s.equipment.opticsPhase,breath:`${s.breath.phase} ${Math.round(s.breath.reserve*100)}%`,shots:s.session.shots,backend:s.graphics.backend,viewport:s.graphics.viewport,buffer:s.graphics.buffer},null,2);
}
async function until(predicate,description,timeout=45000){
  const start=performance.now();while(performance.now()-start<timeout){guard();if(predicate())return;showLive();await sleep(65);}
  const s=state();throw Error(`Timed out: ${description}. ${JSON.stringify({weapon:s?.weapon,operation:s?.firearm.operation,equipment:s?.equipment,breath:s?.breath,playing:s?.playing})}`);
}
function fitFrame(){
  document.documentElement.style.setProperty('--header',`${$('toolbar').getBoundingClientRect().height}px`);
  const box=$('viewbox'),[width,height]=viewport,scale=Math.min(1,Math.max(.01,(box.clientWidth-12)/width),Math.max(.01,(box.clientHeight-12)/height));
  shell.style.width=`${width*scale}px`;shell.style.height=`${height*scale}px`;frame.style.transform=`scale(${scale})`;
  $('viewport-label').textContent=`${width} × ${height} game CSS pixels · shown at ${Math.round(scale*100)}%`;
}
function resizeFrame(width,height){viewport=[width,height];frame.width=width;frame.height=height;frame.style.width=`${width}px`;frame.style.height=`${height}px`;fitFrame();}
function frameEvidence(){const r=frame.getBoundingClientRect();return {gameViewport:viewport.join('×'),shownWidth:r.width,shownHeight:r.height,fullyVisible:r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,documentVisible:!document.hidden};}
async function reloadGame(){
  const url=new URL(gameURL);url.searchParams.set('immersionQA',String(Date.now()));frame.src=url.href;
  await until(()=>{try{return doc()?.URL===url.href&&state()?.presentation&&element('loading').hidden&&visible(element('desk'));}catch{return false;}},'visible game readiness',60000);
  fitFrame();assert(frameEvidence().fullyVisible,'QA iframe is partly offscreen');
}
function tab(name){const e=doc().querySelector(`[data-tab="${name}"]`);assert(e,`Missing ${name} tab`);e.click();}
function field(id,value){const e=element(id);if(e.type==='checkbox')e.checked=Boolean(value);else e.value=String(value);e.dispatchEvent(new(win().Event)(e.type==='range'||e.type==='search'?'input':'change',{bubbles:true}));}
function pointer(id,type,pointerId=901,{x=.5,y=.5,clientX,clientY}={}){
  const e=element(id),r=e.getBoundingClientRect();e.dispatchEvent(new(win().PointerEvent)(type,{bubbles:true,cancelable:true,pointerId,pointerType:'touch',isPrimary:pointerId===901,button:0,buttons:['pointerdown','pointermove'].includes(type)?1:0,clientX:clientX??r.left+r.width*x,clientY:clientY??r.top+r.height*y}));
}
function tap(id,pointerId=901){pointer(id,'pointerdown',pointerId);pointer(id,'pointerup',pointerId);}
function key(code,type='keydown'){win().dispatchEvent(new(win().KeyboardEvent)(type,{code,key:code,bubbles:true,cancelable:true,repeat:false}));}
function press(code){key(code);key(code,'keyup');}
function openTools(){if(!state().toolsOpen)tap('touch-tools');assert(state().toolsOpen,'Actions did not open');}
function closeTools(){if(state().toolsOpen)element('touch-sheet-close').click();}
function utility(id){openTools();const e=element(id);e.scrollIntoView({block:'nearest'});assert(visible(e),`${id} is not visible`);e.click();assert(!state().toolsOpen,`${id} did not close Actions`);}
function action(name){openTools();const e=doc().querySelector(`#touch-action-list [data-action="${name}"]`);assert(e,`Missing action ${name}`);e.scrollIntoView({block:'nearest'});e.click();}
function pauseGame(){if(state()?.playing)element('pause-button').click();}
async function resumeGame(){tab('range');element('start-button').click();await until(()=>state().playing&&visible(element('hud')),'range becomes visible');}
async function chooseWeapon(id){
  pauseGame();tab('armory');field('weapon-search','');const e=[...doc().querySelectorAll('.weapon-option')].find(b=>b.querySelector('strong')?.textContent===names[id]);
  assert(e,`Missing rack firearm ${id}`);e.scrollIntoView({block:'nearest'});e.click();assert(state().weapon===id,`Could not equip ${id}`);
}
function configure({performanceSample=false}={}){
  pauseGame();tab('settings');element('reset-touch-settings').click();
  for(const [id,value]of Object.entries({touchMode:true,jams:false,condition:1,quality:performanceSample?'auto':'low',volume:.04,shotVolume:1,handlingVolume:1,impactVolume:.85,ambientVolume:performanceSample?.38:0,ambienceVolume:performanceSample?.25:0,reverbVolume:.35,dynamicRange:'standard',motion:.55}))field(id,value);
  tab('controls');element('reset-bindings').click();tab('range');field('mode-select','practice');field('target-select','paper');field('distance-select',25);field('prepared',true);
}
function snapshotAmmo(s=state()){const f=s.firearm;return {chamber:f.chamber,rounds:f.rounds,feedInserted:f.feedInserted,actionOpen:f.actionOpen,powder:f.powder,projectile:f.projectile,rammed:f.rammed,primed:f.primed};}
const sameAmmo=(a,b)=>JSON.stringify(snapshotAmmo(a))===JSON.stringify(snapshotAmmo(b));
function traceSample(){const s=state(),op=s.firearm.operation;return {progress:op?.progress??1,phase:op?.phase??'complete',chamber:s.firearm.chamber,rounds:s.firearm.rounds,feedInserted:s.firearm.feedInserted,open:s.firearm.actionOpen,casings:s.effects.casings,blend:s.presentation.operationBlend,parts:s.presentation.parts,mechanical:s.audio.playedMechanical,cues:s.audio.playedHandlingCues,lastCue:s.audio.lastHandlingCue};}
function partMoved(samples,name){const poses=samples.map(s=>s.parts[name]).filter(Boolean).map(p=>[...p.position,...p.rotation]);return poses.length>1&&poses.some(p=>p.some((v,i)=>Math.abs(v-poses[0][i])>.0001));}
async function timedAction(name){
  await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,`${name} can start`,60000);
  const before=state(),samples=[traceSample()];action(name);const started=state();
  assert(started.firearm.operation?.action===name,`${name} did not start`);assert(sameAmmo(before,started),`${name} changed ammunition before its contact milestone`);
  assert(started.audio.playedMechanical===before.audio.playedMechanical,`${name} played a full mechanical contact at the start`);
  assert(visible(element('action-progress'))&&element('action-label').textContent&&element('action-phase').textContent&&/s$/.test(element('action-time').textContent),`${name} has no readable timed action status`);
  assert(!started.toolsOpen,`${name} left Actions open`);const duration=started.firearm.operation.duration;
  await until(()=>{samples.push(traceSample());return !state().firearm.operation;},`${name} completes`,Math.max(60000,duration*30000));
  assert(samples.some(s=>s.blend>.2),`${name} has no visible model operation blend`);
  assert(samples.some(s=>s.progress>0&&s.progress<1),`${name} had no observed intermediate phase`);
  return {before,after:state(),samples,duration};
}
function compactTrace(t){return {duration:t.duration,samples:t.samples.filter((s,i,a)=>i===0||i===a.length-1||s.phase!==a[i-1].phase||s.open!==a[i-1].open||s.chamber!==a[i-1].chamber).map(({parts,...s})=>s),handMoved:partMoved(t.samples,'rightHand')||partMoved(t.samples,'leftHand')};}
function addResult(list,name,pass,detail={}){
  const result={name,pass,...detail};list.push(result);const li=document.createElement('li');li.dataset.pass=String(pass);const strong=document.createElement('strong');strong.textContent=`${pass?'PASS':'FAIL'} · ${name}`;const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent=pass?'Evidence':'Failure and retained evidence';pre.textContent=JSON.stringify(detail,null,2);details.open=!pass;details.append(summary,pre);li.append(strong,details);$(list===results?'game-results':'performance-results').append(li);summarize();
}
function summarize(){
  if(results.length)$('game-summary').textContent=`${results.filter(r=>r.pass).length} / ${results.length} checks passed. ${busy&&kind==='integration'?'Still running.':''}\n${results.map(r=>`${r.pass?'PASS':'FAIL'}: ${r.name}`).join('\n')}`;
  if(performanceResults.length)$('performance-summary').textContent=performanceResults.map(r=>r.evidence?.measurement?`${r.name}: ${r.evidence.measurement.fps.toFixed(1)} FPS · ${r.evidence.shots} shots · ${r.evidence.backend} · ${r.evidence.measurement.endBuffer} buffer · workload ${r.evidence.workloadAttained?'met':'NOT met'} · frame target ${r.evidence.frameTargetMet?'met':'NOT met'}`:`${r.name}: ${r.pass?'PASS':'FAIL'} ${r.error||''}`).join('\n');
}
async function check(name,work){setCurrent(name);try{addResult(results,name,true,{evidence:await work()});}catch(error){if(error instanceof Stopped)throw error;addResult(results,name,false,{error:error.stack||String(error)});}}
function controls(){for(const e of document.querySelectorAll('#run,#run-performance,[data-performance]'))e.disabled=busy||!ready;$('stop').disabled=!busy;}
function begin(type){if(busy||!ready)return false;busy=true;kind=type;stopping=false;restored=false;controls();$('restore-status').textContent='Saved settings and bindings held for restoration.';return Object.fromEntries(preferenceKeys.map(k=>[k,win().localStorage.getItem(k)]));}
function restoreRaw(saved){for(const [k,v]of Object.entries(saved))if(v===null)win().localStorage.removeItem(k);else win().localStorage.setItem(k,v);}
async function finish(saved){
  stopping=false;try{pauseGame();restoreRaw(saved);await reloadGame();restoreRaw(saved);restored=preferenceKeys.every(k=>win().localStorage.getItem(k)===saved[k]);assert(restored,'Stored preferences differ after restoration');$('restore-status').textContent='Original settings and bindings restored exactly. Game reloaded with those preferences.';}
  catch(error){try{restoreRaw(saved);}catch{}$('restore-status').textContent=`Restoration warning: ${error.message}`;}
  busy=false;kind='';controls();summarize();setCurrent('Run finished · inspect the evidence');
}

export async function runIntegrationChecks(){
  const saved=begin('integration');if(!saved)return results;results.length=0;$('game-results').replaceChildren();
  try{
    resizeFrame(390,844);await reloadGame();configure();await chooseWeapon('remington700');await resumeGame();
    await check('Fresh visit starts with hearing protection off',async()=>{const s=state();assert(win().downsight.version==='0.3.0','Unexpected app version');assert(!s.equipment.hearingProtection&&!s.audio.hearingProtection.worn,'Protection starts on');assert(s.audio.hearingProtection.worldGain===1,'Initial world mix is attenuated');assert(/OFF/.test(element('hearing-status').textContent),'HUD does not disclose unprotected ears');assert(s.firearm.ready,'Prepared rifle is not ready');return {version:win().downsight.version,hearing:s.audio.hearingProtection,viewport:frameEvidence(),near:s.camera.near};});
    await check('Hearing key applies attenuation at ear contact without changing master',async()=>{
      const before=state(),observed=[];press(before.bindings.hearing);assert(state().equipment.hearingOperation&&!state().equipment.hearingProtection,'Protection did not begin as a delayed action');
      await until(()=>{const s=state(),op=s.equipment.hearingOperation;observed.push({progress:op?.progress??1,worn:s.equipment.hearingProtection,gain:s.audio.hearingProtection.worldGain});return !op;},'ear protection reaches ears',60000);
      const after=state();assert(observed.some(s=>s.progress<.65&&!s.worn),'No unprotected pre-contact phase');assert(observed.every(s=>s.progress>=.64||!s.worn),'Attenuation applied before ear contact');assert(after.equipment.hearingProtection&&after.audio.hearingProtection.worn,'Protection never reached ears');assert(after.audio.hearingProtection.worldGain<.35&&after.audio.hearingProtection.worldCutoffHz<3000,'Protected mix lacks attenuation/filtering');assert(after.settings.volume===before.settings.volume,'Master volume changed');assert(element('hearing-toggle').getAttribute('aria-pressed')==='true'&&element('touch-hearing').getAttribute('aria-pressed')==='true','Equipment states disagree');return {observed,master:after.settings.volume,mix:after.audio.hearingProtection};
    });
    await check('Removing hearing protection restores the open-ear mix after contact',async()=>{
      const volume=state().settings.volume;utility('touch-hearing');assert(state().equipment.hearingProtection,'Removal changed hearing immediately');await until(()=>!state().equipment.hearingOperation,'ear protection removal',60000);const s=state();assert(!s.equipment.hearingProtection&&s.audio.hearingProtection.worldGain===1&&s.audio.hearingProtection.worldCutoffHz>=16000,'Open-ear mix was not restored');assert(s.settings.volume===volume,'Removal changed master');return s.audio.hearingProtection;
    });
    await check('Manual cycle visibly opens, ejects once, then closes and chambers',async()=>{
      await until(()=>state().audio.state==='running','game audio running',25000);tap('touch-fire');await until(()=>state().firearm.chamber==='spent'&&state().firearm.cooldown<=0,'manual shot cooldown',60000);const casesBefore=state().effects.casings,t=await timedAction('cycle');
      assert(t.samples.some(s=>s.open&&s.chamber==='empty'),'No open/extracted phase');assert(t.samples.some(s=>!s.open&&s.chamber==='live'),'No closed/chambered phase');assert(t.after.firearm.ready&&t.after.firearm.rounds===t.before.firearm.rounds-1,'Cycle did not chamber exactly one round');assert(t.after.effects.casings===casesBefore+1,'Manual cycle did not eject exactly one casing');assert(t.after.audio.playedMechanical-t.before.audio.playedMechanical===2,'Cycle did not play exactly extraction and closing contacts');assert(partMoved(t.samples,'bolt')&&partMoved(t.samples,'rightHand'),'Bolt and hand did not visibly move');assert(t.after.audio.playedHandlingCues>t.before.audio.playedHandlingCues,'Timed handling foley absent');return compactTrace(t);
    });
    await check('Magazine removal and insertion wait for contact and move the hand/feed',async()=>{
      await chooseWeapon('glock17');await resumeGame();await timedAction('unload');assert(!state().firearm.feedInserted&&state().firearm.rounds===0,'Magazine not removed');const t=await timedAction('load');assert(t.after.firearm.feedInserted&&t.after.firearm.rounds===t.after.firearm.capacity,'Magazine did not seat at completion');assert(partMoved(t.samples,'leftHand')&&partMoved(t.samples,'magazine'),'Magazine insertion has no moving feed/hand');return compactTrace(t);
    });
    await check('Musket produces a smoke cloud with no cartridge casing',async()=>{
      await chooseWeapon('brown-bess');await resumeGame();const before=state();tap('touch-fire');const s=state();assert(s.session.shots===before.session.shots+1,'Musket did not fire');assert(s.effects.smoke>=12,'Musket cloud is unexpectedly sparse');assert(s.effects.casings===0,'Musket generated a cartridge casing');assert(!s.firearm.powder&&!s.firearm.projectile&&!s.firearm.rammed&&!s.firearm.primed,'Musket charge states not consumed');return {smoke:s.effects.smoke,sparks:s.effects.sparks,casings:s.effects.casings};
    });
    await check('Musket charge, projectile, ram and prime each have their own timed action',async()=>{
      const traces=[];for(const [actionName,flag]of [['powder','powder'],['load','projectile'],['ram','rammed'],['prime','primed']]){setCurrent(`Musket handling · ${actionName}`);assert(!state().firearm[flag],`${flag} already committed`);const t=await timedAction(actionName);assert(t.after.firearm[flag],`${actionName} did not commit`);assert(t.after.effects.casings===0,`${actionName} created a casing`);assert(partMoved(t.samples,'leftHand')||partMoved(t.samples,'rightHand'),`${actionName} did not move a hand`);if(actionName==='ram')assert(partMoved(t.samples,'ramrod'),'Ramrod never moved');traces.push({action:actionName,...compactTrace(t)});}assert(state().firearm.ready,'Completed musket preparation did not make it ready');return traces;
    });
    await check('Held breath settles aim, exhausts, requires release and recovers',async()=>{
      await chooseWeapon('glock17');await resumeGame();tap('touch-aim');const code=state().bindings.steady;key(code);try{
        await until(()=>state().breath.holding&&state().breath.settleProgress>=1,'breath settles',60000);const held=state().breath;assert(held.swayMultiplier<.5&&held.reserve<1,'Holding did not steady and consume reserve');assert(visible(element('breath-status')),'Breath meter is hidden');
        await until(()=>state().breath.requiresRelease&&!state().breath.holding,'finite breath exhausts',170000);const exhausted=state().breath;assert(exhausted.maxHoldSeconds<=12,'Breath limit is unbounded');await until(()=>state().breath.reserve>=.31,'reserve recovers while key remains held',110000);assert(!state().breath.holding&&state().breath.requiresRelease,'Held key automatically started another breath');key(code,'keyup');await until(()=>state().breath.reserve>=.999&&!state().breath.requiresRelease,'breath recovers after release',150000);return {held,exhausted,recovered:state().breath};
      }finally{key(code,'keyup');}
    });
    await check('Binoculars raise visibly, magnify the real scene, scan, zoom and block firing',async()=>{
      await until(()=>state().firearm.ready,'pistol ready');const beforeShot=state().session.shots;tap('touch-fire');await until(()=>state().session.shots===beforeShot+1&&state().firearm.ready,'pistol shot and recovery',60000);const before=state(),samples=[];utility('touch-binoculars');await until(()=>{const s=state();samples.push({phase:s.equipment.opticsPhase,visible:s.presentation.binocularModelVisible,fov:s.camera.fov});return s.equipment.opticsPhase==='raised';},'binocular raise',60000);
      const raised=state();assert(samples.some(s=>s.visible),'No binocular model during raise');assert(raised.presentation.binocularView&&!raised.presentation.gunVisible,'Optical overlay/weapon visibility wrong');assert(raised.camera.fov<before.camera.fov*.3&&raised.camera.near>=.3,'Actual camera did not magnify');const yaw=raised.camera.yaw;pointer('look-pad','pointerdown',921);pointer('look-pad','pointermove',921,{x:.8,y:.45});await until(()=>Math.abs(state().camera.yaw-yaw)>.001,'binocular camera scan',30000);pointer('look-pad','pointerup',921);const beforeFire=state();tap('touch-fire');assert(state().session.shots===beforeFire.session.shots&&sameAmmo(beforeFire,state()),'Firing was allowed through binoculars');
      openTools();element('touch-zoom-in').click();closeTools();await until(()=>state().camera.fov<raised.camera.fov-.1,'binocular zoom changes camera',30000);const zoomed=state();assert(zoomed.equipment.binocularZoom>raised.equipment.binocularZoom,'Zoom did not increase');assert(element('binocular-readout').textContent.includes(`${zoomed.equipment.binocularZoom}×`),'Optics readout stale');press(zoomed.bindings.binoculars);await until(()=>state().equipment.opticsPhase==='lowered'&&state().presentation.gunVisible&&!state().presentation.binocularView,'binocular lowering restores weapon',60000);assert(state().session.impacts.length>=before.session.impacts.length,'Optics lost shot impacts');return {raise:samples,baseFov:before.camera.fov,raisedFov:raised.camera.fov,zoomedFov:zoomed.camera.fov,zoom:zoomed.equipment.binocularZoom,scanDelta:zoomed.camera.yaw-yaw,impacts:state().session.impacts.length};
    });
    await check('Pause clears breath and optics while retaining worn hearing protection',async()=>{
      if(!state().equipment.hearingProtection){utility('touch-hearing');await until(()=>!state().equipment.hearingOperation,'hearing protection worn',60000);}utility('touch-binoculars');await until(()=>state().equipment.opticsPhase==='raised','optics raised',60000);utility('touch-steady');await until(()=>state().breath.holding,'touch breath toggle holds',60000);pauseGame();const s=state();assert(!s.playing&&!s.breath.holding&&!s.breath.requested&&!s.equipment.binoculars&&s.equipment.binocularBlend===0,'Pause retained transient equipment or breath');assert(s.equipment.hearingProtection&&s.audio.hearingProtection.worn,'Pause removed worn hearing protection');assert(!s.input.steadyTouch&&!s.input.fireHeld&&s.input.movePointer===null&&s.input.lookPointer===null,'Pause retained held input');await resumeGame();assert(!state().breath.holding&&!state().equipment.binoculars,'Resume restarted transient modes');return {hearing:state().equipment.hearingProtection,breath:state().breath,input:state().input};
    });
    await chooseWeapon('m249');await resumeGame();
    for(const dimensions of [[390,844],[844,390]])await check(`${dimensions.join(' × ')} touch targets and simultaneous pointer ownership`,()=>checkMobile(dimensions));
    await check('Saved H/Z collisions preserve existing controls and fresh visits reset ears',async()=>{
      pauseGame();win().localStorage.setItem('downsight.bindings.v1',JSON.stringify({cycle:'KeyH',load:'KeyZ',fire:'Mouse0',aim:'Mouse2'}));await reloadGame();const s=state();assert(s.bindings.cycle==='KeyH'&&s.bindings.load==='KeyZ','Existing saved bindings were overwritten');assert(!['KeyH','KeyZ'].includes(s.bindings.hearing)&&!['KeyH','KeyZ'].includes(s.bindings.binoculars),'New actions stole old keys');assert(new Set(Object.values(s.bindings)).size===Object.keys(s.bindings).length,'Migrated bindings collide');tab('controls');const labels=[...doc().querySelectorAll('.binding-row>span')].map(e=>e.textContent);for(const label of ['Hold breath','Hearing protection','Binoculars','Scorecard'])assert(labels.includes(label),`Missing binding ${label}`);assert(!s.equipment.hearingProtection&&!s.audio.hearingProtection.worn,'New visit retained worn ear protection');return {bindings:s.bindings,labels,hearing:s.audio.hearingProtection};
    });
  }catch(error){addResult(results,error instanceof Stopped?'Run stopped':'Harness setup or continuation',false,{error:error.stack||String(error)});}finally{await finish(saved);}
  return results;
}

async function checkMobile([width,height]){
  resizeFrame(width,height);await until(()=>win().innerWidth===width&&win().innerHeight===height&&state().graphics.viewport===`${width}×${height}`,'resized game viewport',30000);const boxes=[];
  function target(id){const e=element(id),r=e.getBoundingClientRect(),hit=doc().elementFromPoint(r.left+r.width/2,r.top+r.height/2);assert(r.width>=43.9&&r.height>=43.9,`${id} below 44 CSS pixels`);assert(r.left>=-.5&&r.top>=-.5&&r.right<=width+.5&&r.bottom<=height+.5,`${id} outside viewport`);assert(e===hit||e.contains(hit),`${id} is covered by ${hit?.id||hit?.tagName}`);boxes.push({id,width:r.width,height:r.height,left:r.left,top:r.top});}
  for(const id of ['move-pad','look-pad','touch-fire','touch-aim','touch-cycle','touch-tools'])target(id);
  openTools();for(const id of ['touch-free','touch-steady','touch-hearing','touch-binoculars']){element(id).scrollIntoView({block:'nearest'});target(id);assert(['true','false'].includes(element(id).getAttribute('aria-pressed')),`${id} lacks toggle semantics`);}closeTools();
  const before=state(),yaw=before.camera.yaw;pointer('move-pad','pointerdown',931);pointer('move-pad','pointermove',931,{x:.8,y:.5});pointer('look-pad','pointerdown',932);pointer('look-pad','pointermove',932,{x:.8,y:.5});assert(state().input.movePointer===931&&state().input.lookPointer===932,'Move and look did not retain independent owners');pointer('look-pad','pointerdown',933);pointer('look-pad','pointercancel',933);assert(state().input.lookPointer===932,'Third pointer stole or cancelled look');await until(()=>Math.abs(state().camera.yaw-yaw)>.001,'two-thumb camera moves',30000);const fireRect=element('touch-fire').getBoundingClientRect();pointer('look-pad','pointermove',932,{clientX:fireRect.left+fireRect.width/2,clientY:fireRect.top+fireRect.height/2});assert(state().session.shots===before.session.shots,'Ordinary look crossing fire produced a shot');pointer('look-pad','pointercancel',932);assert(state().input.movePointer===931&&state().input.lookPointer===null,'Look cancellation stopped movement');
  pointer('touch-fire','pointerdown',934);const aim=state().camera.yaw;pointer('touch-fire','pointermove',934,{x:.8,y:.4});assert(state().input.firing&&state().input.fireHeld&&state().input.movePointer===931,'Move plus deliberate fire did not coexist');assert(Math.abs(state().camera.yaw-aim)>.0001,'Dragging held fire did not aim');pointer('touch-fire','pointerup',935);assert(state().input.fireHeld,'Unrelated pointer released firing owner');pointer('touch-fire','pointercancel',934);assert(!state().input.fireHeld&&state().input.movePointer===931,'Fire cancellation failed or cancelled movement');openTools();assert(state().input.movePointer===null&&state().input.lookPointer===null&&!state().input.fireHeld,'Actions did not clear old gestures');closeTools();assert(!state().input.fireHeld&&state().input.move.x===0&&state().input.move.y===0,'Closing Actions restored stale gestures');return {boxes,pointerContract:'Move + look, crossing fire, third pointer, fire + drag, owner cancellation, menu reset',iframe:frameEvidence()};
}

export async function runPerformanceChecks(selectedCases=cases){
  const saved=begin('performance');if(!saved)return performanceResults;
  try{
    for(const [width,height]of selectedCases){
      const name=`${width} × ${height} · 30-second foreground sample`;setCurrent(name);let before=null,evidence=null,held=false,maxSources=0,maxVoices=0,startedAt=0;
      try{
        resizeFrame(width,height);await reloadGame();configure({performanceSample:true});await chooseWeapon('m249');await resumeGame();await until(()=>state().audio.state==='running','active range audio',25000);const warm=performance.now();await until(()=>performance.now()-warm>=6500,'renderer warm-up',30000);
        pauseGame();tab('settings');element('measure-graphics').click();before=state();startedAt=performance.now();assert(frameEvidence().fullyVisible,'Measured iframe not fully visible');
        while(!state().graphics.measurement&&performance.now()-startedAt<100000){
          guard();assert(!document.hidden,'Browser tab became hidden');assert(frameEvidence().fullyVisible,'Measured iframe moved offscreen');const s=state();maxSources=Math.max(maxSources,s.audio.sources);maxVoices=Math.max(maxVoices,s.audio.voices);
          if(s.firearm.ready&&s.firearm.rounds>0&&!held){pointer('touch-fire','pointerdown',941);held=true;}
          if(s.firearm.rounds===0&&held){pointer('touch-fire','pointerup',941);held=false;}
          if(!s.firearm.operation&&s.firearm.cooldown<=0&&!held){if(s.firearm.rounds===0&&s.firearm.feedInserted)action('unload');else if(!s.firearm.feedInserted)action('load');else if(s.firearm.needsCycle)action('cycle');}
          showLive();await sleep(85);
        }
        if(held){pointer('touch-fire','pointerup',941);held=false;}const s=state(),m=s.graphics.measurement,shots=s.session.shots-before.session.shots,target=width>1000?60:30;
        evidence={version:win().downsight.version,conditions:'Visible, presentation-scaled same-origin browser iframe; active game controls, recorded reports, effects and timed reloads. Not a physical device benchmark.',backend:s.graphics.backend,gpu:s.graphics.gpu,viewport:s.graphics.viewport,buffer:s.graphics.buffer,dpr:s.graphics.dpr,quality:s.graphics.quality,measurement:m,wallSeconds:(performance.now()-startedAt)/1000,shots,recordedEvents:s.audio.playedRecorded-before.audio.playedRecorded,peakSources:maxSources,peakVoices:maxVoices,sourceBudget:s.audio.maxSources,voiceBudget:s.audio.maxVoices,workloadTarget:150,workloadAttained:shots>=150,frameTarget:target,frameTargetMet:!!m&&m.fps>=target,iframe:frameEvidence(),userAgent:navigator.userAgent};
        const pass=!!m&&m.seconds>=30&&shots>0&&maxSources<=s.audio.maxSources&&maxVoices<=s.audio.maxVoices;
        if(!evidence.workloadAttained)evidence.warning=`Observed ${shots} shots; intended 150-shot stress workload was not attained. These frame metrics describe the retained observed workload.`;
        addResult(performanceResults,name,pass,{evidence,...(!pass?{error:m?'Completed frame metrics retained; no shots or audio budget violation.':'30-second foreground measurement did not complete; observed workload retained.'}:{})});
      }catch(error){
        const s=state();if(before&&s)evidence={...(evidence||{}),backend:s.graphics.backend,viewport:s.graphics.viewport,buffer:s.graphics.buffer,measurement:s.graphics.measurement,wallSeconds:(performance.now()-startedAt)/1000,shots:s.session.shots-before.session.shots,peakSources:maxSources,peakVoices:maxVoices,iframe:frameEvidence()};
        addResult(performanceResults,name,false,{error:error.stack||String(error),evidence});if(error instanceof Stopped)throw error;
      }finally{if(held)try{pointer('touch-fire','pointerup',941);}catch{}pauseGame();}
    }
  }catch(error){if(!(error instanceof Stopped))addResult(performanceResults,'Performance harness',false,{error:error.stack||String(error)});}finally{await finish(saved);}
  return performanceResults;
}

$('run').addEventListener('click',()=>runIntegrationChecks());$('run-performance').addEventListener('click',()=>runPerformanceChecks());
for(const e of document.querySelectorAll('[data-performance]'))e.addEventListener('click',()=>runPerformanceChecks([e.dataset.performance.split(',').map(Number)]));
$('stop').addEventListener('click',()=>{stopping=true;$('current-label').textContent='Stopping after the current browser step…';});
window.addEventListener('resize',fitFrame);new ResizeObserver(fitFrame).observe($('toolbar'));
Object.defineProperty(window,'immersionQA',{get:()=>({busy,ready,current,kind,restored,results,performanceResults,frame:frameEvidence()})});
resizeFrame(...viewport);reloadGame().then(()=>{ready=true;controls();$('ready').textContent=`Game ${win().downsight.version} visibly ready`;$('current-label').textContent='Ready · choose integration or a frame sample';showLive(true);}).catch(error=>{$('ready').textContent=error.message;});
