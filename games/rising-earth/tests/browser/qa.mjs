// Temporary, UI-only QA harness. Never writes live game state or localStorage.
// The prominently labeled fixture suite uses the normal save-file import UI.
import {createNewState, dispatchEvent} from './progression.mjs';
import {BINDING_ACTIONS} from './bindings.mjs';
const $ = id => document.getElementById(id);
const frame = $('game-frame'), results = $('results'), errors = [];
const primaryIds = ['move-stick', 'look-stick', 'touch-attack', 'touch-tools', 'touch-ki', 'touch-dodge'];
const viewports = [[2560,1440],[1280,720],[390,844],[844,390],[320,568]];
let width=1280,height=720,busy=false,errorWindow=null,heldCodes=new Set(),observedEpoch=0,adventureBackup=null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const win = () => frame.contentWindow;
const doc = () => frame.contentDocument;
const api = () => win()?.risingEarth;
function log(label,ok=true,detail='') {
  const li=document.createElement('li');li.className=ok===null?'info':ok?'pass':'fail';
  const b=document.createElement('b');b.textContent=ok===null?'INFO':ok?'PASS':'FAIL';li.append(b,document.createTextNode(label));
  if(detail){const small=document.createElement('small');small.textContent=detail;li.append(small);}
  results.prepend(li);while(results.children.length>80)results.lastElementChild.remove();
  return !!ok;
}
function assert(condition,label,detail='') {log(label,!!condition,detail);return !!condition;}
function reportError(message){errors.push(String(message));if(errors.length>20)errors.shift();$('errors').textContent=errors.join('\n');}
function fitFrame(){
  const host=$('preview-box'),stage=$('frame-stage');
  const availWidth=Math.max(220,host.clientWidth-16),availHeight=Math.max(240,Math.min(930,innerHeight-215));
  const scale=Math.min(1,availWidth/width,availHeight/height);
  frame.style.width=width+'px';frame.style.height=height+'px';frame.width=width;frame.height=height;frame.style.transform=`scale(${scale})`;
  stage.style.width=Math.ceil(width*scale)+'px';stage.style.height=Math.ceil(height*scale)+'px';
  $('viewport-label').textContent=`${width} × ${height} CSS pixels`;
  $('scale-label').textContent=`Displayed at ${Math.round(scale*100)}% · inner viewport unchanged`;
}
async function setViewport(w,h){
  width=w;height=h;$('viewport').value=w+','+h;fitFrame();
  await new Promise(resolve=>{
    let complete=false;const finish=()=>{if(!complete){complete=true;resolve();}};
    setTimeout(finish,2000);
    win().requestAnimationFrame(()=>win().requestAnimationFrame(finish));
  });
  await sleep(120);refresh();
}
function attachErrors(){
  const w=win();if(w===errorWindow)return;errorWindow=w;
  w.addEventListener('error',e=>reportError(`${e.message} (${e.filename?.split('/').pop()||'game'}:${e.lineno||0})`));
  w.addEventListener('unhandledrejection',e=>reportError(`Unhandled rejection: ${e.reason?.stack||e.reason}`));
}
async function ready(timeout=15000){
  const start=performance.now();
  while(performance.now()-start<timeout){
    try {attachErrors();if(api())return api();const text=doc()?.getElementById('loading-text')?.textContent;if(text?.includes('could not start'))throw new Error(text);} catch(error) {if(error.message.includes('could not start'))throw error;}
    await sleep(100);
  }
  throw new Error('Game diagnostics did not become available. Inspect the game loading message.');
}
function click(id){const element=doc().getElementById(id);if(!element||element.hidden||element.disabled)throw new Error(`Game control unavailable: ${id}`);element.click();return element;}
function input(element,value){element.value=String(value);element.dispatchEvent(new (win().Event)('input',{bubbles:true}));element.dispatchEvent(new (win().Event)('change',{bubbles:true}));}
function focusGame(){win().focus();const button=doc().getElementById('pause-button');if(button&&!button.closest('[hidden]'))button.focus({preventScroll:true});}
async function ensurePlay(){
  await ready();
  for(let attempt=0;attempt<5&&api().getMode()!=='play';attempt++){
    const mode=api().getMode();
    if(mode==='title'){
      if(!doc().getElementById('continue').hidden)click('continue');else click('begin');
    }else if(mode==='setup')click('start-adventure');
    else if(mode==='menu')click('close-menu');
    else if(mode==='actions')click('close-actions');
    else if(mode==='dialogue'){
      const leave=[...doc().querySelectorAll('#dialogue-actions button')].find(b=>b.textContent.trim()==='Leave');if(leave)leave.click();else break;
    }else break;
  }
  if(api().getMode()!=='play')throw new Error(`Expected play, found ${api().getMode()}`);
  focusGame();await sleep(80);
}
async function settingsPanel(){
  await ensurePlay();click('open-settings');
  if(!doc().getElementById('setting-touchMode'))doc().querySelector('[data-tab="settings"]').click();
}
async function showTouch(on=true){
  await settingsPanel();input(doc().getElementById('setting-touchMode'),on?'on':'off');click('close-menu');focusGame();await sleep(100);
}
function center(id){const element=doc().getElementById(id),r=element.getBoundingClientRect();return {element,r,x:r.left+r.width/2,y:r.top+r.height/2};}
function pointer(id,type,pointerId,x,y,extra={}){
  const c=center(id);
  c.element.dispatchEvent(new (win().PointerEvent)(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId,isPrimary:pointerId===101,button:0,buttons:type==='pointerup'||type==='pointercancel'?0:1,clientX:x??c.x,clientY:y??c.y,width:12,height:12,pressure:type==='pointerup'?0:.5,...extra}));
}
function releasePointers(){
  for(const id of primaryIds)for(const pointerId of [101,202,303,404])pointer(id,'pointercancel',pointerId);
}
function key(code,type='keydown'){
  win().dispatchEvent(new (win().KeyboardEvent)(type,{bubbles:true,cancelable:true,code,key:code.startsWith('Key')?code.slice(3).toLowerCase():code==='Space'?' ':code,repeat:false}));
}
function tokensFor(action){const settings=api().getSettings();return Array.isArray(settings.bindings?.[action])?settings.bindings[action].filter(Boolean):[settings.keys?.[action]].filter(Boolean);}
function tokenFor(action){const tokens=tokensFor(action);return tokens.find(code=>!code.startsWith('Mouse')&&!code.startsWith('Wheel'))||tokens[0];}
function desktopInput(code,type='keydown',target=doc().getElementById('scene'),capture=false){
  if(!code)return;
  if(code.startsWith('Mouse')){
    const button=Number(code.slice(5)),element=target||doc().querySelector('canvas'),up=type==='keyup',mouseCodes=new Set([...heldCodes].filter(c=>c.startsWith('Mouse')));
    if(up)mouseCodes.delete(code);else mouseCodes.add(code);
    const buttons=[...mouseCodes].reduce((mask,c)=>mask|[1,4,2,8,16][Number(c.slice(5))],0);
    const init={bubbles:true,cancelable:true,button,buttons,clientX:width/2,clientY:height/2};
    if(capture)element.dispatchEvent(new (win().PointerEvent)(up?'pointerup':'pointerdown',{...init,pointerType:'mouse',pointerId:1,isPrimary:true}));
    else element.dispatchEvent(new (win().MouseEvent)(up?'mouseup':'mousedown',init));
  }else if(code.startsWith('Wheel')){
    if(type==='keyup')return;
    (target||doc().querySelector('canvas')).dispatchEvent(new (win().WheelEvent)('wheel',{bubbles:true,cancelable:true,deltaY:code==='WheelUp'?-100:100,clientX:width/2,clientY:height/2}));
  }else key(code,type);
}
function releaseKeys(){for(const code of heldCodes)desktopInput(code,'keyup');heldCodes.clear();}
function neutral(snapshot){return snapshot.movePointer===null&&snapshot.lookPointer===null&&!snapshot.firing&&snapshot.actions.length===0;}
function refresh(){
  try{
    const d=api();if(!d){$('diagnostics').textContent=doc()?.getElementById('loading-text')?.textContent||'Game is loading…';return;}
    const s=d.getState(),p=d.getPlayer(),q=d.getQuest(),g=d.getGraphicsReport();
    $('position-summary').textContent=`${s.world.toUpperCase()} · ${d.getMode()} · ${s.name} Lv.${s.level} · X ${p.x.toFixed(2)} / Y ${p.y.toFixed(2)} / Z ${p.z.toFixed(2)} · ${q.title}`;
    const settings=d.getSettings();
    $('diagnostics').textContent=JSON.stringify({mode:d.getMode(),world:s.world,position:{x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2)},camera:{yaw:p.yaw,pitch:p.pitch,mode:settings.cameraMode,captured:!!doc().pointerLockElement},player:p,bindings:settings.bindings||settings.keys,quest:{id:q.id,progress:q.progress,target:q.target,objective:q.objective},input:d.getInput(),destruction:d.getDestruction?.(),graphics:g,fixtureLoaded:!!adventureBackup},null,2);
    if(!busy)$('status').textContent=`Ready · ${s.world} · ${d.getMode()} · ${win().innerWidth} × ${win().innerHeight} inner viewport`;
  }catch(error){$('diagnostics').textContent='Inspecting game: '+error.message;}
}
async function task(label,fn){
  if(busy)return;busy=true;$('status').textContent=label+'…';
  try{await fn();$('status').textContent=label+' completed.';}catch(error){log(label,false,error.stack||error.message);$('status').textContent=label+' failed: '+error.message;}
  finally{try{releaseKeys();releasePointers();}catch{}busy=false;refresh();}
}

async function touchSuite(){
  await showTouch(true);const d=api(),start=d.getPlayer(),move=center('move-stick'),look=center('look-stick'),strike=center('touch-attack');
  pointer('move-stick','pointerdown',101,move.x,move.y);
  pointer('move-stick','pointermove',101,move.x,move.y-move.r.height*.32);
  pointer('look-stick','pointerdown',202,look.x,look.y);
  pointer('look-stick','pointermove',202,look.x+look.r.width*.25,look.y);
  await sleep(350);
  let snapshot=d.getInput(),after=d.getPlayer();
  assert(snapshot.movePointer===101&&snapshot.lookPointer===202&&!snapshot.firing,'Movement + look retain independent owners',JSON.stringify(snapshot));
  assert(Math.hypot(after.x-start.x,after.z-start.z)>.02,'Held movement reaches the actual simulation',`Moved ${Math.hypot(after.x-start.x,after.z-start.z).toFixed(3)} world units`);
  const knob=doc().querySelector('#look-stick .dfe-touch-knob');
  assert(knob.style.transform&&!knob.style.transform.includes('(0%,0%)'),'Look gesture reaches its visible stick feedback',knob.style.transform);
  pointer('move-stick','pointerdown',303,move.x+15,move.y);
  pointer('move-stick','pointercancel',303);
  pointer('touch-attack','pointerdown',303,strike.x,strike.y);
  pointer('touch-attack','pointercancel',303);
  snapshot=d.getInput();
  assert(snapshot.movePointer===101&&snapshot.lookPointer===202&&!snapshot.firing,'Third pointer cannot steal or cancel either thumb',JSON.stringify(snapshot));
  pointer('look-stick','pointermove',202,strike.x,strike.y);
  snapshot=d.getInput();assert(snapshot.lookPointer===202&&!snapshot.firing,'Looking across Strike does not begin firing');
  pointer('look-stick','pointerup',202,strike.x,strike.y);
  snapshot=d.getInput();assert(snapshot.movePointer===101&&snapshot.lookPointer===null,'Releasing look leaves movement held');
  pointer('move-stick','pointerup',101,move.x,move.y);
  assert(neutral(d.getInput()),'Releasing both pointers restores neutral input',JSON.stringify(d.getInput()));

  pointer('move-stick','pointerdown',101,move.x,move.y-move.r.height*.28);
  pointer('touch-attack','pointerdown',202,strike.x,strike.y);
  pointer('touch-attack','pointermove',202,strike.x+22,strike.y+4);
  snapshot=d.getInput();assert(snapshot.movePointer===101&&snapshot.lookPointer===202&&snapshot.firing,'Movement + deliberate Strike drag work together',JSON.stringify(snapshot));
  pointer('touch-attack','lostpointercapture',202);
  snapshot=d.getInput();assert(snapshot.movePointer===101&&snapshot.lookPointer===null&&!snapshot.firing,'Lost Strike capture stops firing without releasing movement');
  pointer('move-stick','pointercancel',101);

  pointer('move-stick','pointerdown',101,move.x,move.y-25);
  pointer('look-stick','pointerdown',202,look.x,look.y);
  click('pause-button');
  assert(d.getMode()==='menu'&&neutral(d.getInput()),'Pause clears pointer ownership and held actions',JSON.stringify(d.getInput()));
  assert(doc().querySelectorAll('#touch-controls .pressed').length===0,'Pause clears pressed control visuals');
  click('close-menu');
  assert(d.getMode()==='play'&&neutral(d.getInput()),'Resume requires a fresh input gesture');
  pointer('touch-tools','pointerdown',303);
  assert(d.getMode()==='actions'&&neutral(d.getInput()),'Actions sheet cancels its initiating held gesture');
  click('close-actions');focusGame();
  assert(neutral(d.getInput()),'Closing Actions does not trigger an attack');
  await inspectLayout();
  log('Touch suite finished',null,'Synthetic multipointer dispatch through the real TouchController; no native capture or device-comfort claim.');
}

async function inspectLayout({prepare=false}={}){
  if(prepare)await showTouch(true);
  const records=primaryIds.map(id=>{const {element,r,x,y}=center(id),hit=doc().elementFromPoint(x,y),style=win().getComputedStyle(element);return{id,element,r,visible:!element.closest('[hidden]')&&style.display!=='none'&&style.visibility!=='hidden',hit:hit===element||element.contains(hit)};});
  let passed=true;
  for(const c of records){
    const fits=c.r.left>=-.5&&c.r.top>=-.5&&c.r.right<=win().innerWidth+.5&&c.r.bottom<=win().innerHeight+.5;
    const ok=c.visible&&c.r.width>=43.9&&c.r.height>=43.9&&fits&&c.hit;
    if(!ok){passed=false;log(`${width}×${height}: ${c.id}`,false,`${c.r.width.toFixed(1)}×${c.r.height.toFixed(1)} at ${c.r.left.toFixed(1)},${c.r.top.toFixed(1)}; visible=${c.visible}, fits=${fits}, centerHit=${c.hit}`);}
  }
  for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){
    const a=records[i],b=records[j],overlapWidth=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left),overlapHeight=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top);
    if(overlapWidth>.5&&overlapHeight>.5){passed=false;log(`${width}×${height}: overlapping controls`,false,`${a.id} / ${b.id}: ${overlapWidth.toFixed(1)}×${overlapHeight.toFixed(1)}px overlap`);}
  }
  if(passed)log(`${width}×${height}: all six primary controls pass`,true,'Targets ≥44px; inside viewport; no overlaps; each center hits its intended control.');
  return passed;
}
async function allLayouts(){
  await showTouch(true);const initial=[width,height];
  for(const [w,h]of viewports){await setViewport(w,h);await ensurePlay();await inspectLayout();}
  await setViewport(...initial);focusGame();
}
async function maximumLayouts(){
  await settingsPanel();const previous={};
  for(const key of ['moveSize','lookSize','buttonSize','rightInset','rightLift']){const element=doc().getElementById('setting-'+key);previous[key]=element.value;input(element,element.max);}
  input(doc().getElementById('setting-touchMode'),'on');click('close-menu');focusGame();
  const initial=[width,height];
  try{for(const [w,h]of viewports){await setViewport(w,h);await ensurePlay();await inspectLayout();}}
  finally{await settingsPanel();for(const [key,value]of Object.entries(previous))input(doc().getElementById('setting-'+key),value);click('close-menu');await setViewport(...initial);focusGame();}
}
async function sliderPersistence(){
  await settingsPanel();const old=Number(doc().getElementById('setting-opacity').value),value=Math.abs(old-.65)<.01?.45:.65;
  const slider=doc().getElementById('setting-opacity');input(slider,value);
  assert(Math.abs(api().getSettings().opacity-value)<.001,'Opacity slider updates the game setting');
  assert(doc().getElementById('setting-opacity')===slider,'Settings slider keeps the same DOM node during input');
  click('close-menu');await settingsPanel();
  assert(Math.abs(Number(doc().getElementById('setting-opacity').value)-value)<.001,'Opacity persists after closing and reopening Settings');
  click('close-menu');
  const prior=api().getState();await reloadFrame();await ensurePlay();await settingsPanel();
  assert(Math.abs(Number(doc().getElementById('setting-opacity').value)-value)<.001,'Opacity persists after a full game reload');
  assert(api().getState().questIndex===prior.questIndex&&api().getState().name===prior.name,'Settings reload retains the saved adventure');
  input(doc().getElementById('setting-opacity'),old);click('close-menu');focusGame();
}
async function bindSlot(action,slot,code){
  const selector=code===null?'data-clearbind':'data-keybind';
  const button=doc().querySelector(`[${selector}="${action}"][data-slot="${slot}"]`);
  if(!button)throw new Error(`Missing ${selector} control: ${action}, slot ${slot}`);
  button.click();
  if(code!==null){desktopInput(code,'keydown',undefined,true);desktopInput(code,'keyup',undefined,true);}
  await sleep(0);
}
async function restoreBindings(original,cameraMode){
  await settingsPanel();
  for(const {id} of BINDING_ACTIONS)for(const slot of [0,1]){
    if(api().getSettings().bindings[id][slot]!==original[id][slot])await bindSlot(id,slot,original[id][slot]);
  }
  assert(JSON.stringify(api().getSettings().bindings)===JSON.stringify(original),'Original bindings restored through the Settings controls');
  if(cameraMode)input(doc().getElementById('setting-cameraMode'),cameraMode);
  click('close-menu');focusGame();
}
async function bindingSuite(){
  await settingsPanel();
  const original=JSON.parse(JSON.stringify(api().getSettings().bindings)),cameraMode=api().getSettings().cameraMode,errorCount=errors.length;
  if(!original)throw new Error('The game is missing complete binding diagnostics.');
  input(doc().getElementById('setting-cameraMode'),'drag');
  try{
    const complete=BINDING_ACTIONS.every(({id})=>[0,1].every(slot=>doc().querySelector(`[data-keybind="${id}"][data-slot="${slot}"]`)&&doc().querySelector(`[data-clearbind="${id}"][data-slot="${slot}"]`)));
    assert(complete,'Every game action exposes two editable and independently clearable bindings',`${BINDING_ACTIONS.length} actions / ${BINDING_ACTIONS.length*2} slots`);
    await bindSlot('attack',0,'KeyU');
    assert(api().getSettings().bindings.attack[0]==='KeyU','Strike primary binding accepts U through key capture');
    click('close-menu');await ensurePlay();
    heldCodes.add('KeyU');key('KeyU');await sleep(45);
    const attack=api().getPlayer();
    assert(attack.attackTimer>0&&attack.attackKind==='melee','The rebound U key starts an actual melee attack',JSON.stringify({attackTimer:attack.attackTimer,attackKind:attack.attackKind}));
    key('KeyU','keyup');heldCodes.delete('KeyU');
    await settingsPanel();
    const oldForward=api().getSettings().bindings.forward[0];
    await bindSlot('forward',0,'KeyU');
    const swapped=api().getSettings().bindings;
    assert(swapped.forward[0]==='KeyU'&&swapped.attack[0]===oldForward,'Conflicting inputs swap their two slots',JSON.stringify({forward:swapped.forward,attack:swapped.attack}));
    await bindSlot('attack',1,null);
    assert(api().getSettings().bindings.attack[1]===null,'The explicit clear button removes only the secondary Strike binding');

    await bindSlot('zoomIn',1,'Mouse1');
    assert(api().getSettings().bindings.zoomIn[1]==='Mouse1','Mouse-button capture saves a secondary binding');
    await bindSlot('beam',1,'WheelDown');
    assert(api().getSettings().bindings.beam[1]==='WheelDown','Mouse-wheel capture saves a secondary binding');
    const beforeCancel=JSON.stringify(api().getSettings().bindings);
    doc().querySelector('[data-keybind="pause"][data-slot="1"]').click();click('cancel-keybind');
    assert(JSON.stringify(api().getSettings().bindings)===beforeCancel,'Cancel leaves all existing bindings intact');

    await bindSlot('attack',0,'Mouse0');await bindSlot('block',0,'Mouse2');
    click('close-menu');await ensurePlay();
    heldCodes.add('Mouse0');desktopInput('Mouse0');heldCodes.add('Mouse2');desktopInput('Mouse2');
    let chord=api().getInput();
    assert(chord.pressed.includes('Mouse0')&&chord.pressed.includes('Mouse2')&&api().getPlayer().guard,'Left attack + rebound right guard both retain held state',JSON.stringify(chord.pressed));
    desktopInput('Mouse0','keyup');heldCodes.delete('Mouse0');chord=api().getInput();
    assert(!chord.pressed.includes('Mouse0')&&chord.pressed.includes('Mouse2')&&api().getPlayer().guard,'Releasing left mouse preserves the held right-mouse guard');
    heldCodes.add('Mouse0');desktopInput('Mouse0');desktopInput('Mouse2','keyup');heldCodes.delete('Mouse2');chord=api().getInput();
    assert(chord.pressed.includes('Mouse0')&&!chord.pressed.includes('Mouse2')&&!api().getPlayer().guard,'Releasing right mouse preserves the held left-mouse attack');
    desktopInput('Mouse0','keyup');heldCodes.delete('Mouse0');
    assert(api().getInput().pressed.length===0,'Releasing both mouse buttons leaves neutral desktop input');
    await settingsPanel();

    const changed=JSON.parse(JSON.stringify(api().getSettings().bindings)),journey=api().getState();
    click('close-menu');await reloadFrame();await ensurePlay();
    assert(JSON.stringify(api().getSettings().bindings)===JSON.stringify(changed),'Both binding slots, conflict swaps and explicit clears survive a reload');
    assert(api().getState().name===journey.name&&api().getState().questIndex===journey.questIndex,'Binding persistence does not reset the adventure');
    log('Complete binding suite finished',null,'Native pointer lock is tested separately; these events exercise the actual binding and gameplay handlers.');
  }finally{await restoreBindings(original,cameraMode);assert(errors.length===errorCount,'Binding and mouse-chord suites introduced no observed game errors',errors.slice(errorCount).join('\n'));}
}
async function waitUntil(predicate,label,timeout=10000){
  const started=performance.now();
  while(performance.now()-started<timeout){if(predicate())return true;await sleep(30);}
  const snapshot=diagnosticSnapshot();log(`Timeout diagnostics: ${label}`,false,JSON.stringify(snapshot));
  throw new Error(`Timed out: ${label}; ${JSON.stringify(snapshot)}`);
}
function diagnosticSnapshot(){
  const d=api(),g=d.getGraphicsReport(),settings=d.getSettings();
  return {mode:d.getMode(),player:d.getPlayer(),input:d.getInput(),cameraMode:settings.cameraMode,pointerLocked:!!doc().pointerLockElement,hidden:doc().hidden,focused:doc().hasFocus(),activeElement:doc().activeElement?.id||doc().activeElement?.tagName,backend:g.backend,buffer:g.buffer,p50:g.p50,p95:g.p95,lastError:g.lastError};
}
async function pressAction(action,milliseconds=45){
  const code=tokenFor(action);if(!code)throw new Error(`Bind ${action} before running its gameplay check.`);
  heldCodes.add(code);desktopInput(code);
  try{await sleep(milliseconds);}finally{desktopInput(code,'keyup');heldCodes.delete(code);}
}
function techniqueFixture(){
  let state=createNewState('QA Technique Fixture');
  const apply=event=>{const result=dispatchEvent(state,event);if(!result.success)throw new Error(`Invalid fixture event: ${event.type}`);state=result.state;};
  apply({type:'talk',id:'roshi'});
  for(let i=1;i<=3;i++)apply({type:'defeat',kind:'dummy',id:`dummy-${i}`});
  apply({type:'talk',id:'roshi'});
  for(let i=1;i<=3;i++)apply({type:'defeat',kind:'saibaman',id:`earth-${i}`});
  apply({type:'talk',id:'piccolo'});apply({type:'charge',seconds:4});
  for(let i=0;i<3;i++)apply({type:'blast'});
  apply({type:'defeat',kind:'piccolo',id:'piccolo-spar'});
  apply({type:'talk',id:'krillin'});
  apply({type:'position',world:'earth',x:10,z:60});
  if(!state.unlocks.flight||!state.unlocks.disc)throw new Error('Fixture progression did not unlock flight and Destructo Disc.');
  return state;
}
async function importAdventure(state){
  await settingsPanel();
  const picker=doc().getElementById('save-file');if(!picker)throw new Error('Import save input is unavailable.');
  const transfer=new (win().DataTransfer)();
  transfer.items.add(new (win().File)([JSON.stringify(state)],'rising-earth-qa-fixture.json',{type:'application/json'}));
  picker.files=transfer.files;
  picker.dispatchEvent(new (win().Event)('change',{bubbles:true}));
  await waitUntil(()=>api().getMode()==='play'&&api().getState().name===state.name,'normal save import',15000);
  focusGame();await sleep(80);
}
async function restoreAdventure(){
  if(!adventureBackup)return;
  releaseKeys();releasePointers();
  const original=adventureBackup;await importAdventure(original);
  const restored=api().getState();
  assert(restored.name===original.name&&restored.questIndex===original.questIndex&&restored.world===original.world,'Original adventure restored through Import save');
  adventureBackup=null;$('restore-adventure').disabled=true;
}
async function techniqueSuite(){
  await settingsPanel();
  if(adventureBackup)throw new Error('Restore the previous adventure before importing another test fixture.');
  const cameraMode=api().getSettings().cameraMode,errorCount=errors.length;
  input(doc().getElementById('setting-cameraMode'),'drag');click('close-menu');await ensurePlay();
  const position=api().getPlayer();adventureBackup=api().getState();adventureBackup.position={x:position.x,z:position.z};
  $('restore-adventure').disabled=false;
  log('Starting imported-fixture flight and technique test',null,'Uses a post-Piccolo save constructed with progression events, then the ordinary Import save control. This does not test playing the campaign.');
  try{
    const fixture=techniqueFixture();await importAdventure(fixture);await ensurePlay();
    assert(api().getState().unlocks.flight&&api().getState().unlocks.disc,'Fixture import preserves earned flight and disc unlocks');
    const origin=api().getPlayer(),ground=origin.ground??origin.y;
    await pressAction('fly');await waitUntil(()=>api().getPlayer().flying,'flight toggle');
    await waitUntil(()=>api().getPlayer().y>ground+12,'higher takeoff height');
    const takeoff=api().getPlayer();
    assert(takeoff.flightHeight>=18&&takeoff.y>ground+12,'Flight rises to the higher starting altitude',JSON.stringify({flightHeight:takeoff.flightHeight,y:takeoff.y,ground}));

    const ascend=tokenFor('jump');heldCodes.add(ascend);desktopInput(ascend);
    try{await waitUntil(()=>api().getPlayer().flightHeight>55,'ascend past the previous 45 m limit',18000);}
    finally{desktopInput(ascend,'keyup');heldCodes.delete(ascend);}
    const high=api().getPlayer();
    assert(high.flightHeight>55&&high.y>takeoff.y+15,'Held ascent reaches beyond the former flight ceiling',JSON.stringify({flightHeight:high.flightHeight,y:high.y}));
    const descend=tokenFor('descend');heldCodes.add(descend);desktopInput(descend);
    try{await waitUntil(()=>api().getPlayer().flightHeight<high.flightHeight-6,'held descent',7000);}
    finally{desktopInput(descend,'keyup');heldCodes.delete(descend);}
    assert(api().getPlayer().flightHeight<high.flightHeight-6,'Rebound descent input lowers the flight target',`Input: ${descend}`);
    const beforeLand=api().getPlayer();await pressAction('fly');const afterToggle=api().getPlayer();
    log('Landing toggle diagnostics',null,JSON.stringify({ground,origin:{x:origin.x,z:origin.z},beforeLand,afterToggle,input:api().getInput(),mode:api().getMode(),cameraMode:api().getSettings().cameraMode}));
    if(!assert(!afterToggle.flying,'Flight toggle switches off before gravity descent',`Flying: ${afterToggle.flying}; binding: ${tokenFor('fly')}`))throw new Error('Flight toggle did not switch off.');
    try{await waitUntil(()=>!api().getPlayer().flying&&api().getPlayer().y<ground+1,'landing',10000);}
    catch(error){const current=api().getPlayer();log('Landing physics evidence',false,JSON.stringify({ground,initialHeight:afterToggle.y,remainingHeight:current.y-ground,simulationSeconds:current.simulationTime-afterToggle.simulationTime,estimatedFallSeconds:Math.sqrt(Math.max(0,afterToggle.y-ground)*2/22),horizontalDrift:Math.hypot(current.x-origin.x,current.z-origin.z),verticalSpeed:current.verticalSpeed,snapshot:diagnosticSnapshot()}));throw error;}
    const landed=api().getPlayer();
    assert(!landed.flying&&landed.y<ground+1,'Gravity returns the fighter to the original ground height',JSON.stringify({ground,y:landed.y,verticalSpeed:landed.verticalSpeed,simulationSeconds:landed.simulationTime-afterToggle.simulationTime}));

    const before=api().getPlayer();await pressAction('disc',30);const windup=api().getPlayer();
    assert(windup.attackKind==='disc'&&windup.discTimer>0,'Destructo Disc begins its actual windup');
    assert(before.ki-windup.ki>21&&before.ki-windup.ki<26,'Disc spends approximately 24 ki once',`Ki ${before.ki.toFixed(2)} → ${windup.ki.toFixed(2)}`);
    await pressAction('disc',30);const repeated=api().getPlayer();
    assert(windup.ki-repeated.ki<1&&repeated.discTimer<=windup.discTimer,'Another press during windup does not charge ki again or restart casting');
    await waitUntil(()=>api().getPlayer().discTimer<=0,'disc release',7000);
    const released=api().getPlayer();
    assert(released.discCooldown>0,'The released disc enters cooldown');
    await pressAction('disc',30);
    assert(released.ki-api().getPlayer().ki<1,'Cooldown prevents a second paid throw');
    log('Fixture suite finished',null,'Exercised ordinary keyboard handlers and Import save. Native pointer capture and full campaign play remain separate checks.');
  }finally{
    try{await restoreAdventure();}
    finally{await settingsPanel();input(doc().getElementById('setting-cameraMode'),cameraMode);click('close-menu');focusGame();assert(errors.length===errorCount,'Imported fixture suite introduced no observed game errors',errors.slice(errorCount).join('\n'));}
  }
}
async function renderSamples(){
  await settingsPanel();
  const settings=api().getSettings(),original={cameraMode:settings.cameraMode,touchMode:settings.touchMode,quality:settings.quality,width,height},errorCount=errors.length;
  input(doc().getElementById('setting-cameraMode'),'drag');input(doc().getElementById('setting-touchMode'),'off');input(doc().getElementById('setting-quality'),'auto');click('close-menu');await ensurePlay();
  releaseKeys();releasePointers();
  const fixed=api().getPlayer(),world=api().getState().world;
  const sample=()=>new Promise((resolve,reject)=>{
    let first=null,last=null,ended=false,lastStatus=-1;const intervals=[],backend=api().getGraphicsReport().backend;
    const fail=error=>{if(ended)return;ended=true;clearTimeout(timer);reject(error);};
    const timer=setTimeout(()=>fail(new Error('Foreground frame sampling stalled. '+JSON.stringify(diagnosticSnapshot()))),35000);
    function frameSample(now){
      if(ended)return;
      if(doc().hidden||api().getMode()!=='play')return fail(new Error('The game paused or became hidden during the render sample. '+JSON.stringify(diagnosticSnapshot())));
      if(first===null)first=now;
      if(last!==null)intervals.push(now-last);last=now;
      const elapsed=now-first;
      const seconds=Math.min(30,Math.floor(elapsed/1000));
      if(seconds!==lastStatus){lastStatus=seconds;$('status').textContent=`Rendering fixed ${width} × ${height} view · ${seconds}/30 s · ${backend}`;}
      if(elapsed<30000){win().requestAnimationFrame(frameSample);return;}
      ended=true;clearTimeout(timer);
      const sorted=[...intervals].sort((a,b)=>a-b),sum=intervals.reduce((a,b)=>a+b,0),at=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]||0;
      resolve({durationSeconds:+(elapsed/1000).toFixed(2),frames:intervals.length,averageFps:+(intervals.length*1000/Math.max(1,sum)).toFixed(1),p50:+at(.5).toFixed(1),p95:+at(.95).toFixed(1),worst:+(sorted.at(-1)||0).toFixed(1)});
    }
    win().requestAnimationFrame(frameSample);
  });
  try{
    log('Fixed-scene foreground rendering samples',null,'30 seconds at each viewport, after 3 seconds of settling; same scene/camera, Auto graphics, no movement input. Child requestAnimationFrame cadence is measured, not GPU timing.');
    for(const [w,h] of [[2560,1440],[1280,720]]){
      await setViewport(w,h);await ensurePlay();$('status').textContent=`Settling ${w} × ${h} fixed scene…`;await sleep(3000);
      const start=api().getGraphicsReport(),timings=await sample(),end=api().getGraphicsReport(),player=api().getPlayer();
      const report={...timings,version:end.game,backend:end.backend,viewport:end.viewport,dpr:end.dpr,bufferStart:start.buffer,bufferEnd:end.buffer,quality:end.quality,world,position:{x:player.x,y:player.y,z:player.z},yaw:player.yaw,pitch:player.pitch,browser:win().navigator.userAgent,measurement:'Cloud-browser requestAnimationFrame cadence; native WebGL and real-device GPU performance are not verified.'};
      assert(api().getState().world===world&&Math.hypot(player.x-fixed.x,player.z-fixed.z)<.05&&Math.abs(player.yaw-fixed.yaw)<.01&&Math.abs(player.pitch-fixed.pitch)<.01,`${w}×${h}: scene and camera held constant`);
      log(`${w}×${h}: 30-second ${end.backend} sample`,null,JSON.stringify(report));
    }
  }finally{
    await settingsPanel();for(const key of ['cameraMode','touchMode','quality'])input(doc().getElementById('setting-'+key),original[key]);click('close-menu');await setViewport(original.width,original.height);focusGame();
    assert(errors.length===errorCount,'Render samples introduced no observed game errors',errors.slice(errorCount).join('\n'));
  }
}
async function reloadFrame(){
  releaseKeys();releasePointers();observedEpoch++;
  const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));frame.src='./index.html?qa='+observedEpoch;
  await loaded;errorWindow=null;await ready();
}
async function hold(actions,duration=Number($('duration').value)){
  await ensurePlay();const codes=actions.map(tokenFor).filter(Boolean),before=api().getPlayer();
  for(const code of codes){heldCodes.add(code);desktopInput(code);}
  try{await sleep(Math.min(1500,Math.max(50,duration)));}finally{releaseKeys();}
  const p=api().getPlayer();log(`Input: ${actions.join(' + ')} for ${duration} ms`,null,`X ${before.x.toFixed(2)} → ${p.x.toFixed(2)}; Z ${before.z.toFixed(2)} → ${p.z.toFixed(2)}`);refresh();
}
async function lookFor(direction){
  await showTouch(true);const c=center('look-stick');
  pointer('look-stick','pointerdown',202,c.x,c.y);pointer('look-stick','pointermove',202,c.x+direction*c.r.width*.28,c.y);
  try{await sleep(Number($('duration').value));}finally{pointer('look-stick','pointerup',202);}
  log(`Camera look ${direction>0?'right':'left'}`,null,'Through the actual right-stick pointer handler.');
}

$('viewport').addEventListener('change',()=>{const [w,h]=$('viewport').value.split(',').map(Number);setViewport(w,h);});
$('start').onclick=()=>task('Start / inspect',async()=>{await ensurePlay();log('Game is playable',true,'Used the existing Begin/Continue and character setup buttons.');});
$('new-game').onclick=()=>task('New QA journey',async()=>{await ready();if(api().getMode()==='menu')click('close-menu');if(api().getMode()!=='title'){await ensurePlay();click('pause-button');click('return-title');}if(!doc().getElementById('new-journey').hidden)click('new-journey');else click('begin');input(doc().getElementById('hero-name'),'QA Fighter');click('start-adventure');focusGame();log('Fresh journey started through the real setup screen',true);});
$('reload').onclick=()=>task('Reload game',reloadFrame);
$('touch-suite').onclick=()=>task('Touch suite',touchSuite);
$('layout-check').onclick=()=>task('Layout inspection',()=>inspectLayout({prepare:true}));
$('all-layouts').onclick=()=>task('All viewport layouts',allLayouts);
$('extreme-layouts').onclick=()=>task('Maximum touch sizes',maximumLayouts);
$('slider-check').onclick=()=>task('Settings persistence',sliderPersistence);
$('binding-suite').onclick=()=>task('Complete binding suite',bindingSuite);
$('render-sample').onclick=()=>task('Desktop render samples',renderSamples);
$('technique-suite').onclick=()=>task('Imported fixture suite',techniqueSuite);
$('restore-adventure').onclick=()=>task('Restore original adventure',restoreAdventure);
$('touch-on').onclick=()=>task('Enable touch controls',()=>showTouch(true));
$('touch-off').onclick=()=>task('Disable touch controls',()=>showTouch(false));
$('inspect').onclick=refresh;
$('clear-results').onclick=()=>{results.replaceChildren();errors.length=0;$('errors').textContent='None observed.';};
$('stop-input').onclick=()=>{releaseKeys();releasePointers();refresh();};
for(const b of document.querySelectorAll('[data-hold]'))b.onclick=()=>task('Gameplay input',()=>hold(b.dataset.hold.split(',')));
for(const b of document.querySelectorAll('[data-tap]'))b.onclick=()=>task('Gameplay action',()=>hold([b.dataset.tap],60));
for(const b of document.querySelectorAll('[data-look]'))b.onclick=()=>task('Camera input',()=>lookFor(Number(b.dataset.look)));
$('dialogue-next').onclick=()=>task('Continue dialogue',async()=>{await ready();const b=doc().querySelector('#dialogue-actions button');if(api().getMode()!=='dialogue'||!b)throw new Error('No conversation is open. Move to a teacher and use E · Talk.');b.click();if(api().getMode()==='play')focusGame();});
$('pause').onclick=()=>task('Pause / resume',async()=>{await ready();if(api().getMode()==='menu')click('close-menu');else if(api().getMode()==='play')click('pause-button');else await ensurePlay();});
$('ki-three').onclick=()=>task('Three deliberate ki presses',async()=>{for(let i=0;i<3;i++){await hold(['blast'],60);if(i<2)await sleep(500);}});
frame.addEventListener('load',()=>{errorWindow=null;attachErrors();ready().then(refresh).catch(error=>reportError(error.message));});
window.addEventListener('resize',fitFrame);
window.addEventListener('beforeunload',()=>{try{releaseKeys();releasePointers();}catch{}});
fitFrame();setInterval(refresh,700);ready().then(refresh).catch(error=>reportError(error.message));
