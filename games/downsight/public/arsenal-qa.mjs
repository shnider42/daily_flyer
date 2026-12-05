// Serve beside public/index.html, or from tests/ with a same-origin server.
// All gameplay uses DOM controls. Diagnostics are observed, never mutated.
const $=id=>document.getElementById(id),frame=$('game-frame'),shell=$('frame-shell');
const query=new URLSearchParams(location.search);
const gameURL=new URL(query.get('game')||(new URL('.',import.meta.url).pathname.endsWith('/tests/')?'../public/index.html':'./index.html'),location.href);
const catalog=[['paper','paper',1],['steel','steel',5],['bottles','glass',7],['cardboard','cardboard',1],['cans','tin',5],['clays','ceramic',5],['wood','wood',3],['concrete','concrete',3],['jugs','water',3]];
// Centers and front-face offsets of the central targets authored in range.mjs.
const centers={paper:['paper-main',1.55,.035],steel:['steel-2',1.65,.024],bottles:['bottle-3',1.385,.101],cardboard:['cardboard-main',1.65,.024],cans:['can-2',1.335,.095],clays:['clay-2',1.55,.024],wood:['board-1',1.58,.024],concrete:['block-1',1.38,.024],jugs:['jug-1',1.395,.119]};
const newWeaponIds=['lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic'];
const errors=[];let originalPreferences;
const results=[];
let busy=false,ready=false,stopping=false,restored=false,current='',viewport=[390,844],lastLive=0;
const win=()=>frame.contentWindow,doc=()=>frame.contentDocument,state=()=>win()?.downsight?.state;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(condition,message)=>{if(!condition)throw Error(message);};
class Stopped extends Error{}
function guard(){if(stopping)throw new Stopped('Stopped by the reviewer.');}
function element(id){const e=doc()?.getElementById(id);assert(e,`Missing game #${id}`);return e;}
function visible(e){const r=e.getBoundingClientRect(),css=win().getComputedStyle(e);return !e.hidden&&css.display!=='none'&&css.visibility!=='hidden'&&r.width>0&&r.height>0;}
function evidence(){const s=state();if(!s)return null;return {weapon:s.weapon,playing:s.playing,targetType:s.targetType,distance:s.distance,targetOptions:s.targetOptions,targetStatus:s.targetStatus,session:{shots:s.session.shots,hits:s.session.hits,impacts:s.session.impacts},firearm:{ready:s.firearm.ready,chamber:s.firearm.chamber,safety:s.firearm.safety,operation:s.firearm.operation},camera:s.camera,audio:{state:s.audio.state,playedImpacts:s.audio.playedImpacts,lastImpact:s.audio.lastImpact},equipment:s.equipment};}
function setCurrent(value){current=value;$('current-label').textContent=value;showLive(true);}
function showLive(force=false){if(!force&&performance.now()-lastLive<250)return;lastLive=performance.now();const s=state();if(s)$('live').textContent=JSON.stringify({weapon:s.weapon,playing:s.playing,target:s.targetType,plate:s.targetOptions,damage:s.targetStatus?.totals,shots:s.session.shots,impact:s.audio.lastImpact,optics:s.equipment.binocularZoom,fov:s.camera.fov,backend:s.graphics.backend},null,2);}
async function until(predicate,description,timeout=20000){const start=performance.now();while(performance.now()-start<timeout){guard();if(predicate())return;showLive();await sleep(65);}throw Error(`Timed out: ${description}. ${JSON.stringify(evidence())}`);}
async function renderedFrames(count,description){
  const host=win();let frames=0,id;
  const observed=()=>{frames++;if(frames<count)id=host.requestAnimationFrame(observed);};
  id=host.requestAnimationFrame(observed);
  try{await until(()=>frames>=count,description);assert(!document.hidden&&!doc().hidden,'Aiming frame was not visible');return frames;}
  finally{host.cancelAnimationFrame(id);}
}
function fitFrame(){document.documentElement.style.setProperty('--header',`${$('toolbar').getBoundingClientRect().height}px`);const box=$('viewbox'),[width,height]=viewport,scale=Math.min(1,Math.max(.01,(box.clientWidth-12)/width),Math.max(.01,(box.clientHeight-12)/height));shell.style.width=`${width*scale}px`;shell.style.height=`${height*scale}px`;frame.style.transform=`scale(${scale})`;$('viewport-label').textContent=`${width} × ${height} game CSS pixels · shown at ${Math.round(scale*100)}%`;}
function resizeFrame(width,height){viewport=[width,height];frame.width=width;frame.height=height;frame.style.width=`${width}px`;frame.style.height=`${height}px`;fitFrame();}
function frameEvidence(){const r=frame.getBoundingClientRect();return {gameViewport:viewport.join('×'),shownWidth:r.width,shownHeight:r.height,fullyVisible:r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,documentVisible:!document.hidden};}
async function reloadGame(){const url=new URL(gameURL);url.searchParams.set('arsenalQA',String(Date.now()));frame.src=url.href;await until(()=>{try{return doc()?.URL===url.href&&state()?.targetStatus&&element('loading').hidden&&visible(element('desk'));}catch{return false;}},'visible game readiness',60000);fitFrame();assert(frameEvidence().fullyVisible,'QA iframe is partly offscreen');win().addEventListener('error',event=>errors.push(String(event.message||event.error)));win().addEventListener('unhandledrejection',event=>errors.push(String(event.reason)));}
function tab(name){const e=doc().querySelector(`[data-tab="${name}"]`);assert(e,`Missing ${name} tab`);e.click();if(name==='armory'){const preview=doc().querySelector('.armory-audio');if(preview&&!preview.open)preview.querySelector('summary').click();}}
function field(id,value){const e=element(id);if(e.type==='checkbox')e.checked=Boolean(value);else e.value=String(value);e.dispatchEvent(new(win().Event)(e.type==='range'||e.type==='search'?'input':'change',{bubbles:true}));}
function pointer(id,type,pointerId=901,{clientX,clientY}={}){const e=element(id),r=e.getBoundingClientRect();e.dispatchEvent(new(win().PointerEvent)(type,{bubbles:true,cancelable:true,pointerId,pointerType:'touch',isPrimary:true,button:0,buttons:['pointerdown','pointermove'].includes(type)?1:0,clientX:clientX??r.left+r.width/2,clientY:clientY??r.top+r.height/2}));}
function tap(id){pointer(id,'pointerdown');pointer(id,'pointerup');}
function press(code){if(['INPUT','SELECT','TEXTAREA'].includes(doc().activeElement?.tagName))doc().activeElement.blur();for(const type of ['keydown','keyup'])win().dispatchEvent(new(win().KeyboardEvent)(type,{code,key:code,bubbles:true,cancelable:true,repeat:false}));}
function openTools(){if(!state().toolsOpen)tap('touch-tools');assert(state().toolsOpen,'Actions did not open');}
function closeTools(){if(state().toolsOpen)element('touch-sheet-close').click();}
function utility(id){openTools();const e=element(id);e.scrollIntoView({block:'nearest'});assert(visible(e),`${id} is not visible`);e.click();assert(!state().toolsOpen,`${id} left Actions open`);}
function action(name){openTools();const e=doc().querySelector(`#touch-action-list [data-action="${name}"]`);assert(e,`Missing action ${name}`);e.scrollIntoView({block:'nearest'});e.click();}
function pauseGame(){if(state()?.playing)element('pause-button').click();}
async function resumeGame(){tab('range');element('start-button').click();await until(()=>state().playing&&visible(element('hud'))&&state().audio.state==='running','range and audio become active');}
function configure(){pauseGame();tab('settings');for(const [id,value]of Object.entries({touchMode:true,jams:false,condition:1,quality:'low',motion:0,volume:.04,shotVolume:1,handlingVolume:.35,impactVolume:1,ambientVolume:0,ambienceVolume:0,reverbVolume:.35,dynamicRange:'standard',touchSensitivity:.30}))field(id,value);tab('range');field('mode-select','practice');field('prepared',true);}
async function chooseWeapon(id){pauseGame();tab('armory');field('weapon-search','');const e=[...doc().querySelectorAll('.weapon-option')].find(button=>button.dataset.weaponId===id);assert(e,`Missing firearm ${id}`);e.scrollIntoView({block:'nearest'});e.click();assert(state().weapon===id,`Could not select ${id}`);}
async function readyFirearm(){
  closeTools();if(state().firearm.safety)press(state().bindings.safety);await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,'previous firearm action settles');
  async function handle(name){action(name);await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,`${name} completes`);}
  if(!state().firearm.ready&&state().firearm.rounds===0&&state().firearm.chamber!=='live'){
    assert(state().weaponInfo.feed==='magazine','Unexpected empty fixed feed');
    if(state().firearm.feedInserted)await handle('unload');await handle('load');
    assert(state().firearm.rounds>0,'Replacement magazine remained empty');
  }
  if(!state().firearm.ready){assert(state().firearm.needsCycle||state().firearm.actionOpen||state().firearm.chamber!=='live','Firearm has an unexpected blocked state');await handle('cycle');}
  assert(state().firearm.ready,'Prepared firearm is not ready');
}
async function aimAt(type,offset={}){
  const [targetId,y,depth]=centers[type],s=state(),observed=s.targetStatus.targets.find(row=>row.id===targetId)?.center;
  const target=observed?{...observed}:{x:0,y,z:-s.distance+depth};target.x+=offset.x||0;target.y+=offset.y||0;
  if(s.firearm.aiming)tap('touch-aim');if(!state().firearm.safety)press(s.bindings.safety);
  assert(state().firearm.safety,'Safety is required before using a fire-drag to aim');
  const horizontal=Math.hypot(target.x-s.position.x,target.z-s.position.z),yaw=Math.atan2(s.position.x-target.x,s.position.z-target.z),pitch=Math.atan2(target.y-s.position.y,horizontal);
  const factor=.00165*state().settings.touchSensitivity*1.5,dx=(state().camera.yaw-yaw)/factor,dy=(state().camera.pitch-pitch)/factor;
  const r=element('touch-fire').getBoundingClientRect(),x=r.left+r.width/2,yy=r.top+r.height/2,beforeShots=state().session.shots;
  pointer('touch-fire','pointerdown',911,{clientX:x,clientY:yy});
  try{
    // Cross the control's two-pixel drag threshold before the precise final move.
    pointer('touch-fire','pointermove',911,{clientX:x+4,clientY:yy});
    pointer('touch-fire','pointermove',911,{clientX:x+dx,clientY:yy+dy});
  }finally{pointer('touch-fire','pointerup',911);}
  assert(state().session.shots===beforeShots,'Safety-on aiming produced a shot');
  assert(Math.abs(state().camera.yaw-yaw)<.0001&&Math.abs(state().camera.pitch-pitch)<.0001,'Pointer drag did not reach the observed target bearing');
  press(state().bindings.safety);tap('touch-aim');
  const scoped=Boolean(state().weaponInfo.scope),baseFov=state().settings.fov,expectedFov=scoped?2*Math.atan(Math.tan(baseFov*Math.PI/360)/state().weaponInfo.zoom)*180/Math.PI:baseFov-18;
  // The old binocular FOV can satisfy a loose "zoomed in" predicate before the
  // next game frame updates its aim quaternion and muzzle. Require this weapon's
  // visible sights, full FOV, then two subsequent rendered frames before firing.
  const settled=()=>{const q=state();return q.firearm.aiming&&!q.equipment.firearmBlocked&&q.equipment.opticsPhase==='lowered'&&!q.presentation.binocularView&&q.presentation.scoped===scoped&&Math.abs(q.camera.fov-expectedFov)<.03;};
  await until(settled,'current weapon sights reach their settled field of view');
  const frames=await renderedFrames(2,'settled sights render after the aim gesture');assert(settled(),'Sights moved before the deliberate shot');
  return {targetId,target,yaw,pitch,expectedFov,renderedFov:state().camera.fov,scoped,settledFrames:frames,input:'Actual safety toggle, fire-drag, then visibly settled sights; no camera mutation.'};
}
async function shotCase({weapon='barrett',type='steel',distance=10,thickness=3,grade='mild',keepTarget=false,offset={}}={}){
  pauseGame();tab('settings');field('zero',distance);tab('range');
  if(!keepTarget){field('mode-select','practice');field('distance-select',distance);field('target-select',type);if(type==='steel'){field('steel-thickness',thickness);field('steel-grade',grade);}}
  else assert(state().targetType===type&&state().distance===distance,'Retained target has the wrong setup');
  await chooseWeapon(weapon);await resumeGame();await readyFirearm();const aim=await aimAt(type,offset),before=state();
  const beforeTarget=before.targetStatus.targets.find(target=>target.id===aim.targetId);assert(beforeTarget?.active,'Chosen target is not standing');
  tap('touch-fire');const emitted=structuredClone(state().effects);assert(state().session.shots===before.session.shots+1,'Single Fire gesture did not produce exactly one shot');
  await until(()=>state().targetStatus.targets.find(target=>target.id===aim.targetId)?.hits>beforeTarget.hits||state().audio.playedImpacts>before.audio.playedImpacts,'single projectile reaches a surface');
  const after=state(),target=after.targetStatus.targets.find(row=>row.id===aim.targetId),impact=after.session.impacts.at(-1);
  assert(target.hits===beforeTarget.hits+1,`Shot did not hit ${aim.targetId}; real observed impact ${JSON.stringify(after.audio.lastImpact)}`);
  assert(after.session.hits===before.session.hits+1&&impact,'Target contact was not credited');
  assert(after.audio.playedImpacts===before.audio.playedImpacts+1,'Target contact did not schedule exactly one impact event');
  assert(after.audio.lastImpact?.material===target.material&&after.audio.lastImpact?.outcome===target.lastOutcome,'Damage outcome and audio route disagree');
  return {weapon,type,distance,options:after.targetOptions,aim,beforeTarget,target,impact,audio:after.audio.lastImpact,playedImpacts:after.audio.playedImpacts,shots:after.session.shots,hits:after.session.hits,firearm:after.firearm,reportWeapon:after.audio.lastWeaponId,effects:{emitted,landed:structuredClone(after.effects)},frame:frameEvidence()};
}
function summarize(){$('game-summary').textContent=`${results.filter(row=>row.pass).length} / ${results.length} checks passed. ${busy?'Still running.':''}\n${results.map(row=>`${row.pass?'PASS':'FAIL'}: ${row.name}`).join('\n')}`;}
function addResult(name,pass,detail={}){results.push({name,pass,...detail});const li=document.createElement('li'),strong=document.createElement('strong'),details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');li.dataset.pass=String(pass);strong.textContent=`${pass?'PASS':'FAIL'} · ${name}`;summary.textContent=pass?'Evidence':'Failure and observed state';pre.textContent=JSON.stringify(detail,null,2);details.open=!pass;details.append(summary,pre);li.append(strong,details);$('game-results').append(li);summarize();}
async function check(name,work){setCurrent(name);try{addResult(name,true,{evidence:await work()});}catch(error){if(error instanceof Stopped)throw error;addResult(name,false,{error:error.stack||String(error),observed:evidence()});}}
function controls(){$('run').disabled=busy||!ready;$('run-performance').disabled=busy||!ready;$('restore').disabled=!ready;}
function savePreferences(){const storage=win().localStorage;return Object.fromEntries(Array.from({length:storage.length},(_,index)=>storage.key(index)).filter(key=>key?.startsWith('downsight.')).map(key=>[key,storage.getItem(key)]));}
function restorePreferences(saved){const storage=win().localStorage;for(const key of Object.keys(savePreferences()))if(!Object.hasOwn(saved,key))storage.removeItem(key);for(const [key,value]of Object.entries(saved))storage.setItem(key,value);}
async function finish(saved){stopping=false;try{pauseGame();restorePreferences(saved);await reloadGame();restorePreferences(saved);restored=JSON.stringify(Object.entries(savePreferences()).sort())===JSON.stringify(Object.entries(saved).sort());assert(restored,'DownSight preferences changed after restoration');$('restore-status').textContent='Original DownSight preferences restored exactly. Game reloaded with those preferences.';}catch(error){try{restorePreferences(saved);}catch{}$('restore-status').textContent=`Restoration warning: ${error.message}`;}busy=false;controls();summarize();setCurrent('Run finished · inspect the evidence');}

// These checks observe the real scene's bounded effect adapter. They do not
// substitute synthetic target responses or edit camera/simulation state.
function checkEffectBudgets(snapshot){
  for(const [key,limit]of Object.entries(snapshot.budgets||{}))assert(Number.isFinite(snapshot[key])&&snapshot[key]>=0&&snapshot[key]<=limit,`${key} effect pool exceeded its ${limit} budget: ${snapshot[key]}`);
}
function effectEvidence(hit,kind){
  const {emitted,landed}=hit.effects;
  assert(emitted.lastShot?.weaponId===hit.weapon,'Muzzle effect used another firearm');
  assert(landed.lastImpact?.weaponId===hit.weapon,'Material effect used another firearm');
  assert(landed.lastImpact?.material===hit.target.material,'Rendered material effect disagrees with the struck target');
  assert(landed.lastImpact?.outcome===hit.target.lastOutcome,'Rendered material effect disagrees with damage');
  if(kind)assert(landed.lastImpact?.effectKind===kind,`Wrong material effect family: ${landed.lastImpact?.effectKind}`);
  checkEffectBudgets(emitted);checkEffectBudgets(landed);
  return {weapon:hit.weapon,material:hit.target.material,outcome:hit.target.lastOutcome,emitted,landed,target:hit.target,impact:hit.impact,aim:hit.aim,backend:state().graphics.backend,buffer:state().graphics.buffer,frame:hit.frame};
}
async function integration(){
  configure();
  await check('All 25 firearms remain reachable through cards and the native picker',async()=>{
    pauseGame();tab('armory');field('weapon-search','');
    const cards=[...doc().querySelectorAll('.weapon-option')],picker=element('weapon-picker');
    const cardIds=cards.map(card=>card.dataset.weaponId),pickerIds=[...picker.options].map(option=>option.value);
    assert(cards.length===25&&new Set(cardIds).size===25,'Collection is not 25 distinct firearms');
    assert(JSON.stringify(cardIds)===JSON.stringify(pickerIds),'Native picker and cards expose different firearms');
    assert(element('rack-count').textContent==='25'&&element('firearm-count').textContent==='25','Visible collection count is stale');
    for(const id of newWeaponIds){
      const card=cards.find(card=>card.dataset.weaponId===id),option=[...picker.options].find(option=>option.value===id);
      assert(card&&option,`Missing new firearm ${id}`);const fictional=['kestrel-coil','helios-plasma','vesper-sonic'].includes(id);
      assert(/fictional/i.test(card.textContent)===fictional&&/fictional/i.test(option.textContent)===fictional,`${id} has an incorrect fiction label`);
      field('weapon-picker',id);assert(state().weapon===id,`Native picker failed to select ${id}`);
    }
    return {cards:cardIds,picker:pickerIds,fictional:newWeaponIds.slice(2)};
  });
  const cases=[['lahti-l39','steel','ballistic'],['xm109','concrete','ballistic'],['kestrel-coil','steel','coil'],['helios-plasma','wood','plasma'],['vesper-sonic','bottles','resonance']];
  for(const [id,type,kind]of cases)await check(`${id}: live muzzle, ${type} contact and independent handling`,async()=>{
    const hit=await shotCase({weapon:id,type,distance:10});const observed=effectEvidence(hit,kind);
    assert(hit.reportWeapon===id,'Firing did not reach the selected audio profile');
    assert(hit.effects.emitted.smoke>0||hit.effects.emitted.sparks>0||hit.effects.emitted.rings>0,'No authored muzzle effects were emitted');
    if(['kestrel-coil','vesper-sonic'].includes(id)){
      assert(hit.firearm.chamber==='spent'&&hit.firearm.needsCycle,'Manual fictional mechanism cycled itself');
      await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,'cooldown before independent cycle',12000);
      action('cycle');assert(state().firearm.operation?.action==='cycle','Cycle did not start a deliberate handling operation');
      const operation=structuredClone(state().firearm.operation);await until(()=>!state().firearm.operation&&state().firearm.ready,'manual reset and chambering finish',15000);
      observed.manualCycle={operation,ready:state().firearm.ready,rounds:state().firearm.rounds};
    }else assert(!hit.firearm.needsCycle,'Self-loading new firearm requires an unintended manual cycle');
    return observed;
  });
  await check('Existing BB and Barrett retain contrasting steel impacts in the upgraded effects path',async()=>{
    const bb=await shotCase({weapon:'red-ryder',type:'steel',distance:10,thickness:3,grade:'mild'});
    const heavy=await shotCase({weapon:'barrett',type:'steel',distance:10,thickness:3,grade:'mild'});
    effectEvidence(bb,'ballistic');effectEvidence(heavy,'ballistic');
    assert(bb.target.holes===0&&!bb.impact.perforated,'BB created a heavy-rifle perforation');
    assert(heavy.target.holes>0&&heavy.impact.perforated,'Barrett did not perforate the authored thin mild plate');
    assert(heavy.effects.emitted.smoke>bb.effects.emitted.smoke,'BB and heavy rifle have indistinguishable muzzle emissions');
    return {bb:effectEvidence(bb,'ballistic'),barrett:effectEvidence(heavy,'ballistic')};
  });
  await check('Plasma changes from wood heat damage to a water/steam impact through the target menu',async()=>{
    const hit=await shotCase({weapon:'helios-plasma',type:'jugs',distance:10});
    assert(hit.target.material==='water'&&hit.target.lastOutcome==='steam','Thermal water impact did not produce its authored steam response');
    return effectEvidence(hit,'plasma');
  });
  await check('No uncaught errors during the visible arsenal integration',()=>{
    assert(errors.length===0,`Browser errors: ${errors.join('; ')}`);return {errors:[],version:win().downsight.version,backend:state().graphics.backend,buffer:state().graphics.buffer,conditions:'Visible browser iframe, synthetic touch events routed through actual controls; not physical Safari or hardware GPU evidence.'};
  });
}
async function refillMagazine(){
  await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,'settled firearm before refill',12000);
  for(const name of ['unload','load','cycle']){action(name);await until(()=>!state().firearm.operation&&state().firearm.cooldown<=0,`${name} finishes`,15000);}
  assert(state().firearm.ready&&state().firearm.rounds>=8,'Performance firearm did not receive a full feed');
}
async function performanceSamples(){
  configure();
  for(const [width,height]of [[2560,1440],[1280,720],[390,844],[844,390]])await check(`${width} × ${height}: 30 foreground seconds with heavy reports`,async()=>{
    pauseGame();resizeFrame(width,height);await until(()=>win().innerWidth===width&&win().innerHeight===height,'viewport resize',10000);
    tab('settings');field('quality','auto');field('zero',25);
    tab('range');field('mode-select','practice');field('distance-select',25);field('target-select','steel');field('steel-thickness',16);field('steel-grade','hardened');
    await chooseWeapon('lahti-l39');await resumeGame();await readyFirearm();await refillMagazine();await aimAt('steel');
    const warmup=performance.now();while(performance.now()-warmup<5500){guard();assert(!document.hidden&&!doc().hidden,'Warm-up lost foreground visibility');await sleep(150);}
    pauseGame();tab('settings');element('measure-graphics').click();await until(()=>state().playing,'performance control resumes gameplay',10000);
    const startedAt=performance.now(),before=state(),max={smoke:0,sparks:0,rings:0,trails:0,casings:0,flashes:0,sources:0,voices:0};let nextShot=0;
    while(!state().graphics.measurement&&performance.now()-startedAt<50000){
      guard();assert(!document.hidden&&!doc().hidden&&frameEvidence().fullyVisible,'Frame sample lost foreground visibility');
      const now=performance.now()-startedAt,s=state();
      if(now>=nextShot&&s.firearm.ready){tap('touch-fire');nextShot=now+5000;}
      for(const key of ['smoke','sparks','rings','trails','casings','flashes'])max[key]=Math.max(max[key],state().effects[key]||0);
      max.sources=Math.max(max.sources,s.audio.sources);max.voices=Math.max(max.voices,s.audio.voices);checkEffectBudgets(s.effects);
      $('current-label').textContent=`Sampling ${width} × ${height} · ${(now/1000).toFixed(1)} / 30 foreground seconds`;
      showLive();await sleep(90);
    }
    const after=state(),sample=after.graphics.measurement,shots=after.session.shots-before.session.shots;
    assert(sample?.seconds>=30,'A complete 30-second foreground sample was not recorded');
    assert(shots>0,'No heavy reports occurred during the measured sample');
    assert(max.sources<=after.audio.maxSources&&max.voices<=after.audio.maxVoices,'Audio pool exceeded its budget during the sample');
    const evidence={version:win().downsight.version,conditions:'Current release only; visible same-origin browser iframe scaled for display. Actual drawing buffer recorded. Browser/Canvas or software-rendering evidence, not a physical iPhone, native Safari, display-refresh measurement, before/after comparison or hardware GPU benchmark.',backend:after.graphics.backend,gpu:after.graphics.gpu,dpr:after.graphics.dpr,userAgent:after.graphics.userAgent,quality:after.graphics.quality,workload:'Stationary Lahti L-39 aimed at 25 m hardened steel, one deliberate shot every 5 seconds after 5.5-second warm-up',shots,peakPools:max,...sample};
    pauseGame();return evidence;
  });
  await check('No uncaught errors during frame samples',()=>{assert(errors.length===0,errors.join('; '));return {errors:[]};});
}
async function run(work){
  if(busy||!ready)return;busy=true;stopping=false;restored=false;results.length=0;errors.length=0;$('game-results').replaceChildren();$('restore-status').textContent='Saving current preferences…';controls();
  const saved=savePreferences();
  try{await work();}catch(error){addResult(error instanceof Stopped?'Run stopped':'Harness setup',error instanceof Stopped,{error:error.message});}
  finally{await finish(saved);}
}
$('run').addEventListener('click',()=>run(integration));
$('run-performance').addEventListener('click',()=>run(performanceSamples));
$('restore').addEventListener('click',async()=>{
  if(busy){stopping=true;$('restore-status').textContent='Stopping and restoring saved preferences…';return;}
  if(originalPreferences){busy=true;controls();await finish(originalPreferences);}
});
new ResizeObserver(fitFrame).observe($('viewbox'));resizeFrame(...viewport);
reloadGame().then(()=>{originalPreferences=savePreferences();ready=true;$('ready').textContent=`Ready · DownSight ${win().downsight.version}`;controls();showLive(true);}).catch(error=>{$('ready').textContent=error.message;addResult('Initialization',false,{error:error.stack||String(error)});});
window.arsenalQA={get running(){return busy;},get results(){return structuredClone(results);},get restored(){return restored;},get errors(){return [...errors];}};
