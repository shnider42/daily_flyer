// Temporary, UI-only QA. Imported fixtures are explicit; live state is read-only.
import {createNewState,dispatchEvent,getStats} from './progression.mjs';
import {SIDE_OBJECTS,SIDE_JOBS,getSideStories} from './side-stories.mjs';

const $=id=>document.getElementById(id),frame=$('game-frame'),results=$('results');
const win=()=>frame.contentWindow,doc=()=>frame.contentDocument,api=()=>win()?.risingEarth;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const errors=[];
const heldInputs=new Set();
let width=1280,height=720,busy=false,backup=null,settingsBackup=null,observedWindow=null,revision=0;
const row=id=>SIDE_OBJECTS.find(object=>object.id===id);
const job=(state,id)=>getSideStories(state).find(value=>value.id===id);
const visible=element=>!!element&&!element.closest('[hidden]')&&win().getComputedStyle(element).display!=='none';
const fieldObject=id=>api().getFieldActivities?.().objects?.find(object=>object.id===id);

function log(label,ok=true,detail=''){
  const li=document.createElement('li');li.className=ok===null?'info':ok?'pass':'fail';
  const mark=document.createElement('b');mark.textContent=ok===null?'INFO':ok?'PASS':'FAIL';li.append(mark,document.createTextNode(label));
  if(detail){const small=document.createElement('small');small.textContent=detail;li.append(small);}
  results.prepend(li);while(results.children.length>100)results.lastElementChild.remove();
}
function check(condition,label,detail=''){
  log(label,!!condition,detail);if(!condition)throw new Error(label+(detail?': '+detail:''));
}
function reportError(message){errors.push(String(message));if(errors.length>25)errors.shift();$('errors').textContent=errors.join('\n');}
function attachErrors(){
  const child=win();if(child===observedWindow)return;observedWindow=child;
  child.addEventListener('error',event=>reportError(`${event.message} (${event.filename?.split('/').pop()||'game'}:${event.lineno||0})`));
  child.addEventListener('unhandledrejection',event=>reportError('Unhandled promise: '+String(event.reason?.stack||event.reason)));
}
async function waitUntil(predicate,label,timeout=14000){
  const start=performance.now();
  while(performance.now()-start<timeout){if(predicate())return;if(api()?.getMode()==='fault')throw new Error('Game recovery screen: '+doc().getElementById('recovery-detail')?.textContent);await sleep(70);}
  throw new Error(`Timed out waiting for ${label}; mode=${api()?.getMode()}; prompt=${doc()?.getElementById('interact-label')?.textContent||''}; simulation=${api()?.getPlayer()?.simulationTime}; scan=${JSON.stringify(api()?.getFieldActivities?.()?.scan)}`);
}
async function ready(){
  await waitUntil(()=>{try{attachErrors();return !!api();}catch{return false;}},'game diagnostics',20000);
  return api();
}
function click(id){
  const element=doc().getElementById(id);if(!visible(element)||element.disabled)throw new Error('Unavailable game UI control: '+id);element.click();return element;
}
function input(element,value){
  if(!element)throw new Error('Expected settings input is missing.');
  element.value=String(value);element.dispatchEvent(new (win().Event)('input',{bubbles:true}));element.dispatchEvent(new (win().Event)('change',{bubbles:true}));
}
function focusGame(){win().focus();doc().getElementById('scene')?.focus({preventScroll:true});}
async function rendered(){
  await new Promise(resolve=>{let done=false;const finish=()=>{if(!done){done=true;resolve();}};setTimeout(finish,2000);win().requestAnimationFrame(()=>win().requestAnimationFrame(finish));});
}
function dialogueAction(button,label='Dialogue primary action'){
  const panel=doc().getElementById('dialogue'),r=button?.getBoundingClientRect(),p=panel?.getBoundingClientRect();
  const inside=!!r&&!!p&&visible(button)&&!button.disabled&&r.width>0&&r.height>0&&r.left>=Math.max(0,p.left)-1&&r.top>=Math.max(0,p.top)-1&&r.right<=Math.min(win().innerWidth,p.right)+1&&r.bottom<=Math.min(win().innerHeight,p.bottom)+1;
  const hit=inside?doc().elementFromPoint(r.left+r.width/2,r.top+r.height/2):null;
  const reachable=inside&&(hit===button||button.contains(hit));
  check(reachable,`${label} is inside the conversation and receives pointer input`,r?`${win().innerWidth} × ${win().innerHeight}; button ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}; hit ${hit?.id||hit?.tagName||'none'}`:'Button missing');
  return button;
}
function actionCode(action){
  const codes=(api().getSettings().bindings[action]||[]).filter(Boolean),code=codes.find(value=>!value.startsWith('Wheel'))||codes[0];
  if(!code)throw new Error(`Bind ${action} in Settings before running this input test.`);return code;
}
function gameInput(code,down,x=width/2,y=height/2){
  const child=win(),canvas=doc().getElementById('scene');
  if(code.startsWith('Wheel')){if(down)canvas.dispatchEvent(new child.WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:code==='WheelUp'?-80:80,clientX:x,clientY:y}));return;}
  if(code.startsWith('Mouse')){const button=Number(code.slice(5)),buttons=down?([1,4,2,8,16][button]):0;(down?canvas:child).dispatchEvent(new child.MouseEvent(down?'mousedown':'mouseup',{bubbles:true,cancelable:true,button,buttons,clientX:x,clientY:y}));}
  else child.dispatchEvent(new child.KeyboardEvent(down?'keydown':'keyup',{bubbles:true,cancelable:true,code,key:code.startsWith('Key')?code.slice(3).toLowerCase():code==='Space'?' ':code,repeat:false}));
  if(down)heldInputs.add(code);else heldInputs.delete(code);
}
function releaseInputs(){for(const code of [...heldInputs])gameInput(code,false);}
async function tapAction(action){const code=actionCode(action);focusGame();gameInput(code,true);await sleep(30);gameInput(code,false);}
async function aimAtFrame(id){
  const target=fieldObject(id),player=api().getPlayer(),settings=api().getSettings();if(!target)throw new Error('Missing precision frame '+id);
  const dx=target.x-player.x,dz=target.z-player.z,dy=target.y+1.65-(player.y+1.65),yaw=Math.atan2(-dx,-dz),pitch=.12-Math.atan2(dy,Math.hypot(dx,dz));
  const deltaYaw=Math.atan2(Math.sin(yaw-player.yaw),Math.cos(yaw-player.yaw)),mouseX=-deltaYaw/(.004*settings.cameraSensitivity),mouseY=(pitch-player.pitch)/(.003*settings.cameraSensitivity*(settings.invertY?-1:1));
  const code=actionCode('cameraDrag'),x=width/2,y=height/2;focusGame();gameInput(code,true,x,y);
  doc().getElementById('scene').dispatchEvent(new (win().MouseEvent)('mousemove',{bubbles:true,cancelable:true,clientX:x+mouseX,clientY:y+mouseY,movementX:mouseX,movementY:mouseY,buttons:code.startsWith('Mouse')?([1,4,2,8,16][Number(code.slice(5))]):0}));
  gameInput(code,false,x+mouseX,y+mouseY);
  const aimed=api().getPlayer();check(Math.abs(Math.atan2(Math.sin(aimed.yaw-yaw),Math.cos(aimed.yaw-yaw)))<.015&&Math.abs(aimed.pitch-pitch)<.015,'Camera drag input aims at '+id,`yaw ${aimed.yaw.toFixed(3)}, pitch ${aimed.pitch.toFixed(3)}`);
}
function leaveConversation(){
  const button=[...doc().querySelectorAll('#dialogue-actions button')].find(element=>element.textContent.trim()==='Leave');
  if(button)button.click();
}
async function ensurePlay(){
  await ready();
  for(let count=0;count<6&&api().getMode()!=='play';count++){
    const mode=api().getMode();
    if(mode==='dialogue')leaveConversation();
    else if(mode==='menu')click('close-menu');
    else if(mode==='actions')click('close-actions');
    else if(mode==='title'){if(visible(doc().getElementById('continue')))click('continue');else click('begin');}
    else if(mode==='setup')click('start-adventure');
    else throw new Error('Cannot resume from mode '+mode);
  }
  if(api().getMode()!=='play')throw new Error('Game did not resume.');
  focusGame();await sleep(100);
}
async function settingsPanel(){
  await ready();
  if(api().getMode()==='title')click('title-settings');
  else if(api().getMode()!=='menu'){await ensurePlay();click('open-settings');}
  const tab=doc().querySelector('[data-tab="settings"]');if(!tab)throw new Error('Settings tab missing.');tab.click();
}
async function preserveOriginal(){
  await ready();if(backup)return;
  backup=api().getState();const player=api().getPlayer();if(api().getMode()==='play')backup.position={x:player.x,z:player.z};
  const settings=api().getSettings();settingsBackup={cameraMode:settings.cameraMode,touchMode:settings.touchMode};
  $('restore').disabled=false;$('backup-note').textContent=`Original adventure preserved: ${backup.name}, level ${backup.level}, ${backup.world}. Keep this harness open until restored.`;
  await settingsPanel();input(doc().getElementById('setting-cameraMode'),'drag');input(doc().getElementById('setting-touchMode'),'off');
}
async function importAdventure(state){
  await settingsPanel();
  const picker=doc().getElementById('save-file'),transfer=new (win().DataTransfer)();
  transfer.items.add(new (win().File)([JSON.stringify(state)],'rising-earth-v3-qa-fixture.json',{type:'application/json'}));
  picker.files=transfer.files;picker.dispatchEvent(new (win().Event)('change',{bubbles:true}));
  await waitUntil(()=>api().getMode()==='play'&&api().getState().name===state.name&&Math.hypot(api().getPlayer().x-state.position.x,api().getPlayer().z-state.position.z)<.15,'ordinary Import save');
  focusGame();await sleep(220);
}
function apply(state,event){const result=dispatchEvent(state,event);if(!result.success)throw new Error('Fixture event rejected: '+JSON.stringify(event)+' · '+result.notices.join('; '));return result.state;}
function at(state,x,z){return apply(state,{type:'position',x,z});}
function fixtureBase(){return at(createNewState('QA Bulma fieldwork'),75,39);}
function accept(state,id){return apply(state,{type:'side-accept',id});}
function completeObjects(state,id,limit=Infinity){
  for(const object of SIDE_OBJECTS.filter(value=>value.jobId===id).slice(0,limit))state=apply(state,{type:object.kind==='scan'?'side-scan':object.kind==='precision'?'side-hit':object.kind==='checkpoint'?'side-checkpoint':'side-collect',id:object.id,world:object.world,technique:object.kind==='precision'?'disc':undefined});
  return state;
}
function repairedRadar(){return apply(completeObjects(accept(fixtureBase(),'bulma-radar'),'bulma-radar'),{type:'side-turn-in',id:'bulma-radar'});}
function calibratedRadar(){return apply(completeObjects(accept(repairedRadar(),'bulma-calibration'),'bulma-calibration'),{type:'side-turn-in',id:'bulma-calibration'});}
function makeFixture(id){
  let state=fixtureBase();
  if(id==='radar-return')state=completeObjects(accept(state,'bulma-radar'),'bulma-radar');
  else if(id==='radar-ready')state=repairedRadar();
  else if(id==='calibration-return')state=completeObjects(accept(repairedRadar(),'bulma-calibration'),'bulma-calibration');
  else if(id==='workshop')state=calibratedRadar();
  else if(id.startsWith('part-')){
    const index=['part-coil','part-lens','part-cell'].indexOf(id),object=SIDE_OBJECTS.filter(value=>value.jobId==='bulma-radar')[index];
    if(!object)throw new Error('Unknown component fixture.');
    state=completeObjects(accept(state,'bulma-radar'),'bulma-radar',index);state=at(state,object.x,object.z+1.6);
  }else if(id.startsWith('scan-')){
    const index=['scan-coast','scan-forest','scan-valley'].indexOf(id),object=SIDE_OBJECTS.filter(value=>value.jobId==='bulma-calibration')[index];
    if(!object)throw new Error('Unknown scan fixture.');
    state=completeObjects(accept(repairedRadar(),'bulma-calibration'),'bulma-calibration',index);state=at(state,object.x,object.z+1.6);
  }else if(id==='krillin'){
    state=apply(state,{type:'talk',id:'roshi'});
    for(let i=1;i<=3;i++)state=apply(state,{type:'defeat',kind:'dummy',id:`dummy-${i}`});
    state=apply(state,{type:'talk',id:'roshi'});state=apply(state,{type:'talk',id:'krillin'});state=accept(state,'krillin-precision');state=at(state,20,47);
  }else if(id!=='bulma-fresh')throw new Error('Unknown fixture '+id);
  return apply(state,{type:'rename',name:'QA '+id.slice(0,18)});
}
async function loadFixture(id){await preserveOriginal();await importAdventure(makeFixture(id));log('Imported fixture · '+id,null,'Created offline with progression events, then loaded through the game’s normal Import save input.');}
async function repositionCurrent(x,z,label){
  const fixture=apply(at(api().getState(),x,z),{type:'rename',name:'QA fieldwork '+(++revision)});
  await importAdventure(fixture);log('Imported location fixture · '+label,null,`Kept current progress; changed saved position to (${x}, ${z}) through a new save import.`);
}
async function interact(expected=''){
  await ensurePlay();
  await waitUntil(()=>visible(doc().getElementById('interact-prompt'))&&(!expected||doc().getElementById('interact-label').textContent.toLowerCase().includes(expected.toLowerCase())),'Interact prompt '+expected);
  click('interact-button');await sleep(100);
}
function topic(label){
  const button=[...doc().querySelectorAll('#dialogue-topics button')].find(element=>element.textContent.trim().startsWith(label));
  if(!button||button.disabled)throw new Error('Conversation topic unavailable: '+label);button.click();
}
async function primaryUntil(label){
  for(let page=0;page<8;page++){
    await rendered();
    const button=doc().querySelector('[data-dialogue-primary]')||doc().querySelector('#dialogue-actions button');
    if(!button)throw new Error('No primary dialogue button.');
    dialogueAction(button,button.textContent.trim());
    if(button.textContent.trim()===label)return button;
    if(button.textContent.trim()!=='Continue')throw new Error(`Expected ${label}; found ${button.textContent.trim()}`);
    button.click();await sleep(50);
  }
  throw new Error('Conversation pagination did not finish.');
}
async function bulmaConversation(){
  await interact('Bulma');
  check(api().getMode()==='dialogue'&&doc().getElementById('dialogue-name').textContent==='Bulma','Bulma opens her actual named conversation');
  await rendered();dialogueAction(doc().querySelector('[data-dialogue-primary]'),'Bulma opening action');
}
async function jobChoice(id,label){
  const definition=SIDE_JOBS.find(value=>value.id===id);topic(definition.title);
  const button=await primaryUntil(label);button.click();await sleep(100);
}
async function reloadGame(){
  const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));frame.src='./index.html?v3qa='+Date.now();
  await loaded;observedWindow=null;await ready();await ensurePlay();
}
async function restoreOriginal(){
  if(!backup)return;
  releaseInputs();
  const original=backup,settings=settingsBackup;
  await importAdventure(original);
  check(api().getState().name===original.name&&api().getState().questIndex===original.questIndex&&JSON.stringify(api().getState().sideStories)===JSON.stringify(original.sideStories),'Original adventure restored through Import save');
  await settingsPanel();input(doc().getElementById('setting-cameraMode'),settings.cameraMode);input(doc().getElementById('setting-touchMode'),settings.touchMode);click('close-menu');
  backup=null;settingsBackup=null;$('restore').disabled=true;$('backup-note').textContent='Original adventure and camera/touch settings restored.';
}

async function setViewport(w,h){width=w;height=h;$('viewport').value=w+','+h;fitFrame();await rendered();await sleep(120);}
async function conversationLayouts(){
  const previous=[width,height];
  try{
    for(const [w,h] of [[1280,720],[390,844],[844,390]]){
      await setViewport(w,h);topic(SIDE_JOBS.find(value=>value.id==='bulma-radar').title);await primaryUntil('Accept request');
      const leave=[...doc().querySelectorAll('#dialogue-actions button')].find(button=>button.textContent.trim()==='Leave');dialogueAction(leave,'Leave action');
    }
  }finally{await setViewport(...previous);}
}
async function layoutSuite(){
  await preserveOriginal();try{await importAdventure(fixtureBase());await bulmaConversation();await conversationLayouts();}finally{await restoreOriginal();}
}
async function precisionSuite(){
  await preserveOriginal();const errorCount=errors.length;
  log('Beginning actual projectile precision suite',null,'An earned-disc save is imported normally. Camera drag, Ki blast, and Destructo Disc use the current input bindings; the diagnostic API is read-only.');
  try{
    const first=row('precision-east'),second=row('precision-west');await importAdventure(at(makeFixture('krillin'),first.x,first.z+7));
    check(api().getState().unlocks.disc&&job(api().getState(),'krillin-precision').status==='active','Fixture has the earned disc technique and accepted precision request');
    await aimAtFrame(first.id);const kills=JSON.stringify(api().getState().totals.kills);
    await tapAction('blast');await waitUntil(()=>(fieldObject(first.id)?.flash||0)>.05,'actual Ki blast impact on precision frame',20000);
    check(api().getState().sideStories.precision.length===0&&job(api().getState(),'krillin-precision').current===0,'A Ki blast physically hits the frame without earning disc precision credit');
    await waitUntil(()=>(fieldObject(first.id)?.flash||0)<=.01&&api().getPlayer().attackTimer===0,'blast impact and recovery to finish',20000);
    await tapAction('disc');await waitUntil(()=>api().getState().sideStories.precision.includes(first.id),'actual Destructo Disc hit',20000);
    check(fieldObject(first.id)?.done&&job(api().getState(),'krillin-precision').current===1,'An actual disc projectile records the first precision frame');
    await waitUntil(()=>api().getPlayer().discCooldown===0&&(fieldObject(first.id)?.flash||0)<=.01,'disc technique recovery',60000);
    const before=api().getState();await aimAtFrame(first.id);await tapAction('disc');check(api().getPlayer().discTimer>0,'Repeated disc begins after the full cooldown expires');
    await waitUntil(()=>(fieldObject(first.id)?.flash||0)>.05,'repeat disc impact on the same reusable frame',20000);
    const repeated=api().getState();check(JSON.stringify(repeated.sideStories.precision)===JSON.stringify(before.sideStories.precision)&&repeated.xp===before.xp&&repeated.inventory.zeny===before.inventory.zeny,'Hitting the reusable frame again gives no duplicate progress, XP, or Zeny');
    await waitUntil(()=>api().getPlayer().discCooldown===0,'second disc technique recovery',60000);
    await repositionCurrent(second.x,second.z+7,'second precision frame');await aimAtFrame(second.id);await tapAction('disc');check(api().getPlayer().discTimer>0,'Second frame throw enters its real windup');
    await waitUntil(()=>api().getState().sideStories.precision.includes(second.id),'second distinct frame hit',20000);
    check(job(api().getState(),'krillin-precision').status==='ready'&&!api().getState().sideStories.completed.includes('krillin-precision'),'Two different disc impacts prepare the request for an explicit mentor return');
    check(JSON.stringify(api().getState().totals.kills)===kills,'Reusable precision equipment never contributes enemy kills');
    check(errors.length===errorCount,'Projectile precision sequence introduced no observed game errors',errors.slice(errorCount).join('\n'));
  }finally{releaseInputs();await restoreOriginal();}
}

async function fieldworkSuite(){
  await preserveOriginal();const errorCount=errors.length;
  log('Beginning UI fieldwork suite',null,'Fixture imports provide position only between steps. Request acceptance, collection, timed scanning, return rewards, and purchases use the actual UI.');
  try{
    await importAdventure(fixtureBase());await bulmaConversation();
    check(doc().querySelectorAll('#dialogue-topics button').length>=5,'Bulma exposes conversation topics and work choices');
    await conversationLayouts();
    await jobChoice('bulma-radar','Accept request');
    check(job(api().getState(),'bulma-radar').status==='active','Bulma request acceptance reaches persistent progression');
    check(api().getState().questIndex===0,'Accepting an optional request preserves the first campaign objective');
    for(const object of SIDE_OBJECTS.filter(value=>value.jobId==='bulma-radar')){
      await repositionCurrent(object.x,object.z+1.6,object.name);await interact(object.name);
      await waitUntil(()=>api().getState().sideStories.collected.includes(object.id),'component recovery '+object.id);
      check(api().getState().sideStories.collected.includes(object.id),'Actual Interact recovers '+object.name);
      const readout=api().getFieldActivities?.(),field=Array.isArray(readout)?readout:readout?.objects;
      if(Array.isArray(field)){const item=field.find(value=>value.id===object.id);if(item)check(item.done===true,'Recovered field equipment updates its live presentation',object.id);}
    }
    check(job(api().getState(),'bulma-radar').status==='ready'&&!api().getState().sideStories.radarUnlocked,'Three components prepare the job without granting its reward remotely');
    await repositionCurrent(75,39,'Bulma return');await bulmaConversation();await jobChoice('bulma-radar','Turn in request');
    check(api().getState().sideStories.radarUnlocked&&job(api().getState(),'bulma-radar').status==='complete','Explicit Bulma turn-in unlocks the Dragon Radar');
    leaveConversation();await ensurePlay();click('open-radar');await sleep(150);
    check(visible(doc().getElementById('dragon-radar-panel')),'Dragon Radar opens through its visible game control');
    check(/80/.test(doc().getElementById('radar-spec').textContent),'Repaired radar displays its initial 80 m range',doc().getElementById('radar-spec').textContent);
    log('Radar readout',null,doc().getElementById('radar-reading').textContent);click('close-radar');
    await bulmaConversation();await jobChoice('bulma-calibration','Accept request');
    for(const object of SIDE_OBJECTS.filter(value=>value.jobId==='bulma-calibration')){
      await repositionCurrent(object.x,object.z+1.6,object.name);await interact('Survey station');
      await waitUntil(()=>visible(doc().getElementById('activity-status'))||api().getState().sideStories.scanned.includes(object.id),'visible survey progress '+object.id);
      await waitUntil(()=>api().getState().sideStories.scanned.includes(object.id),'completed standing survey '+object.id,60000);
      check(api().getState().sideStories.scanned.includes(object.id),'Timed field survey records '+object.name);
    }
    check(job(api().getState(),'bulma-calibration').status==='ready'&&!api().getState().sideStories.workshopUnlocked,'Calibration waits for its explicit return before opening the workshop');
    await repositionCurrent(75,39,'Bulma calibration return');await bulmaConversation();await jobChoice('bulma-calibration','Turn in request');
    check(api().getState().sideStories.workshopUnlocked,'Returning the readings opens the Capsule Workshop');
    topic('Capsule Workshop');await sleep(100);
    check(api().getMode()==='menu'&&doc().getElementById('menu-heading').textContent==='Capsule Workshop','Bulma opens the actual Workshop UI');
    let before=api().getState(),stats=getStats(before),button=doc().querySelector('[data-workshop="vitality"]');
    check(!!button&&!button.disabled,'Earned fieldwork rewards can pay for the first vitality upgrade');button.click();
    check(api().getState().sideStories.upgrades.vitality===1&&getStats(api().getState()).maxHp===stats.maxHp+18,'Workshop installation increases real maximum health by 18');
    check(api().getState().inventory.zeny===before.inventory.zeny-110,'Vitality installation charges exactly 110 Zeny');
    before=api().getState();button=doc().querySelector('[data-workshop="radar"]');
    check(!!button&&!button.disabled,'Remaining earned funds cover a radar amplifier');button.click();
    check(getStats(api().getState()).radarRange===120&&getStats(api().getState()).radarPrecision===1,'Radar amplifier changes range and precision stats');
    check(api().getState().inventory.zeny===before.inventory.zeny-90,'Radar installation charges exactly 90 Zeny');
    const installed=api().getState();await reloadGame();
    check(JSON.stringify(api().getState().sideStories)===JSON.stringify(installed.sideStories)&&api().getState().inventory.zeny===installed.inventory.zeny,'Jobs, collected parts, scans, upgrades, and payment persist across reload');
    click('open-radar');await sleep(120);
    check(/120/.test(doc().getElementById('radar-spec').textContent),'Reloaded radar displays the upgraded 120 m range');click('close-radar');
    check(errors.length===errorCount,'Fieldwork UI sequence introduced no observed game errors',errors.slice(errorCount).join('\n'));
  }finally{await restoreOriginal();}
}

function fitFrame(){
  const scale=Math.min(1,Math.max(220,$('preview-box').clientWidth-16)/width,Math.max(240,innerHeight-210)/height);
  frame.style.width=width+'px';frame.style.height=height+'px';frame.width=width;frame.height=height;frame.style.transform=`scale(${scale})`;
  $('frame-stage').style.width=Math.ceil(width*scale)+'px';$('frame-stage').style.height=Math.ceil(height*scale)+'px';
  $('viewport-label').textContent=`${width} × ${height} CSS pixels`;$('scale-label').textContent=`Displayed at ${Math.round(scale*100)}%`;
}
function refresh(){
  try{
    if(!api())return;
    const state=api().getState(),player=api().getPlayer();
    $('position-summary').textContent=`${state.name} · ${state.world} · ${api().getMode()} · X ${player.x.toFixed(2)} / Y ${player.y.toFixed(2)} / Z ${player.z.toFixed(2)}`;
    $('diagnostics').textContent=JSON.stringify({mode:api().getMode(),player,sideStories:state.sideStories,stats:getStats(state),jobs:getSideStories(state).map(({id,status,current,target})=>({id,status,current,target})),npc:api().getNPCs?.(),field:api().getFieldActivities?.(),dialogue:{name:doc().getElementById('dialogue-name')?.textContent,page:doc().getElementById('dialogue-page')?.textContent},graphics:api().getGraphicsReport()},null,2);
  }catch(error){$('diagnostics').textContent=error.message;}
}
async function task(label,fn){
  if(busy)return;busy=true;$('status').textContent=label+'…';
  try{await fn();$('status').textContent=label+' completed.';}catch(error){log(label,false,error.stack||error.message);$('status').textContent=label+' failed: '+error.message;}
  finally{releaseInputs();busy=false;refresh();}
}

$('run-suite').onclick=()=>task('Bulma fieldwork UI suite',fieldworkSuite);
$('precision-suite').onclick=()=>task('Actual projectile precision suite',precisionSuite);
$('layout-suite').onclick=()=>task('Conversation layout suite',layoutSuite);
$('restore').onclick=()=>task('Restore original adventure',restoreOriginal);
for(const button of document.querySelectorAll('[data-fixture]'))button.onclick=()=>task('Import '+button.dataset.fixture,()=>loadFixture(button.dataset.fixture));
$('interact').onclick=()=>task('Use visible Interact',()=>interact());
$('dialogue-next').onclick=()=>task('Primary dialogue action',async()=>{const button=doc().querySelector('[data-dialogue-primary]');if(!button||api().getMode()!=='dialogue')throw new Error('No conversation is open.');await rendered();dialogueAction(button).click();});
$('dialogue-leave').onclick=()=>task('Leave conversation',async()=>{leaveConversation();await ensurePlay();});
$('open-workshop').onclick=()=>task('Open Workshop topic',async()=>topic('Capsule Workshop'));
$('toggle-radar').onclick=()=>task('Toggle Dragon Radar',async()=>{await ensurePlay();click(visible(doc().getElementById('dragon-radar-panel'))?'close-radar':'open-radar');});
$('requests').onclick=()=>task('Open Requests',async()=>{await ensurePlay();click('open-journal');doc().querySelector('[data-tab="requests"]').click();});
$('bulma-view').onclick=()=>task('Bulma conversation view',async()=>{await loadFixture('bulma-fresh');await bulmaConversation();await sleep(700);});
$('reload').onclick=()=>task('Reload saved game',reloadGame);$('refresh').onclick=refresh;
$('clear-results').onclick=()=>{results.replaceChildren();errors.length=0;$('errors').textContent='None observed.';};
$('viewport').onchange=()=>{[width,height]=$('viewport').value.split(',').map(Number);fitFrame();};
frame.addEventListener('load',()=>{observedWindow=null;attachErrors();ready().then(refresh).catch(error=>reportError(error.message));});
window.addEventListener('resize',fitFrame);fitFrame();setInterval(refresh,700);
ready().then(()=>{$('status').textContent='Ready · choose a fixture, screenshot view, or the full UI suite.';refresh();}).catch(error=>reportError(error.message));
