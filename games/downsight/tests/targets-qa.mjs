// Serve beside public/index.html, or from tests/ with a same-origin server.
// All gameplay uses DOM controls. Diagnostics are observed, never mutated.
const $=id=>document.getElementById(id),frame=$('game-frame'),shell=$('frame-shell');
const query=new URLSearchParams(location.search);
const gameURL=new URL(query.get('game')||(new URL('.',import.meta.url).pathname.endsWith('/tests/')?'../public/index.html':'./index.html'),location.href);
const catalog=[['paper','paper',1],['steel','steel',5],['bottles','glass',7],['cardboard','cardboard',1],['cans','tin',5],['clays','ceramic',5],['wood','wood',3],['concrete','concrete',3],['jugs','water',3]];
// Centers and front-face offsets of the central targets authored in range.mjs.
const centers={paper:['paper-main',1.55,.035],steel:['steel-2',1.65,.024],bottles:['bottle-3',1.385,.101],cardboard:['cardboard-main',1.65,.024],cans:['can-2',1.335,.095],clays:['clay-2',1.55,.024],wood:['board-1',1.58,.024],concrete:['block-1',1.38,.024],jugs:['jug-1',1.395,.119]};
const newWeaponIds=['akm','mp5','fal','trg42','marlin1895'];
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
async function reloadGame(){const url=new URL(gameURL);url.searchParams.set('targetsQA',String(Date.now()));frame.src=url.href;await until(()=>{try{return doc()?.URL===url.href&&state()?.targetStatus&&element('loading').hidden&&visible(element('desk'));}catch{return false;}},'visible v0.5 game readiness',60000);fitFrame();assert(frameEvidence().fullyVisible,'QA iframe is partly offscreen');}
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
function configure(){pauseGame();tab('settings');for(const [id,value]of Object.entries({touchMode:true,jams:false,condition:1,quality:'low',motion:0,volume:.04,shotVolume:1,handlingVolume:.35,impactVolume:1,ambientVolume:0,ambienceVolume:0,reverbVolume:.35,dynamicRange:'standard',touchSensitivity:.85}))field(id,value);tab('range');field('mode-select','practice');field('prepared',true);}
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
  tap('touch-fire');assert(state().session.shots===before.session.shots+1,'Single Fire gesture did not produce exactly one shot');
  await until(()=>state().targetStatus.targets.find(target=>target.id===aim.targetId)?.hits>beforeTarget.hits||state().audio.playedImpacts>before.audio.playedImpacts,'single projectile reaches a surface');
  const after=state(),target=after.targetStatus.targets.find(row=>row.id===aim.targetId),impact=after.session.impacts.at(-1);
  assert(target.hits===beforeTarget.hits+1,`Shot did not hit ${aim.targetId}; real observed impact ${JSON.stringify(after.audio.lastImpact)}`);
  assert(after.session.hits===before.session.hits+1&&impact,'Target contact was not credited');
  assert(after.audio.playedImpacts===before.audio.playedImpacts+1,'Target contact did not schedule exactly one impact event');
  assert(after.audio.lastImpact?.material===target.material&&after.audio.lastImpact?.outcome===target.lastOutcome,'Damage outcome and audio route disagree');
  return {weapon,type,distance,options:after.targetOptions,aim,beforeTarget,target,impact,audio:after.audio.lastImpact,playedImpacts:after.audio.playedImpacts,shots:after.session.shots,hits:after.session.hits,firearm:after.firearm,reportWeapon:after.audio.lastWeaponId};
}
function summarize(){$('game-summary').textContent=`${results.filter(row=>row.pass).length} / ${results.length} checks passed. ${busy?'Still running.':''}\n${results.map(row=>`${row.pass?'PASS':'FAIL'}: ${row.name}`).join('\n')}`;}
function addResult(name,pass,detail={}){results.push({name,pass,...detail});const li=document.createElement('li'),strong=document.createElement('strong'),details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');li.dataset.pass=String(pass);strong.textContent=`${pass?'PASS':'FAIL'} · ${name}`;summary.textContent=pass?'Evidence':'Failure and observed state';pre.textContent=JSON.stringify(detail,null,2);details.open=!pass;details.append(summary,pre);li.append(strong,details);$('game-results').append(li);summarize();}
async function check(name,work){setCurrent(name);try{addResult(name,true,{evidence:await work()});}catch(error){if(error instanceof Stopped)throw error;addResult(name,false,{error:error.stack||String(error),observed:evidence()});}}
function controls(){$('run').disabled=busy||!ready;$('run-heavy').disabled=busy||!ready;$('stop').disabled=!busy;}
function savePreferences(){const storage=win().localStorage;return Object.fromEntries(Array.from({length:storage.length},(_,index)=>storage.key(index)).filter(key=>key?.startsWith('downsight.')).map(key=>[key,storage.getItem(key)]));}
function restorePreferences(saved){const storage=win().localStorage;for(const key of Object.keys(savePreferences()))if(!Object.hasOwn(saved,key))storage.removeItem(key);for(const [key,value]of Object.entries(saved))storage.setItem(key,value);}
async function finish(saved){stopping=false;try{pauseGame();restorePreferences(saved);await reloadGame();restorePreferences(saved);restored=JSON.stringify(Object.entries(savePreferences()).sort())===JSON.stringify(Object.entries(saved).sort());assert(restored,'DownSight preferences changed after restoration');$('restore-status').textContent='Original DownSight preferences restored exactly. Game reloaded with those preferences.';}catch(error){try{restorePreferences(saved);}catch{}$('restore-status').textContent=`Restoration warning: ${error.message}`;}busy=false;controls();summarize();setCurrent('Run finished · inspect the evidence');}

async function observePlate(targetId,frames=9){
  const rows=[],host=win();let id;
  const capture=()=>{
    const s=state(),target=s.targetStatus.targets.find(row=>row.id===targetId);
    rows.push({motion:target.motion,center:target.center,rattles:s.audio.playedRattles,sources:s.audio.sources,voices:s.audio.voices});
    if(rows.length<frames)id=host.requestAnimationFrame(capture);
  };
  id=host.requestAnimationFrame(capture);
  try{await until(()=>rows.length>=frames,'moving plate renders over multiple frames',35000);}
  finally{host.cancelAnimationFrame(id);}
  assert(rows.every(row=>row.motion&&Object.values(row.motion).filter(value=>typeof value==='number').every(Number.isFinite)),'Plate motion is missing or nonfinite');
  assert(rows.every(row=>row.sources<=state().audio.maxSources&&row.voices<=state().audio.maxVoices),'Moving target exceeded the audio budget');
  return {rows,peakSwing:Math.max(...rows.map(row=>Math.abs(row.motion.swing))),peakTwist:Math.max(...rows.map(row=>Math.abs(row.motion.twist))),peakChatter:Math.max(...rows.map(row=>Math.abs(row.motion.chatter))),rattles:rows.at(-1).rattles};
}

async function runHeavyCases(){
  configure();
  await check('Twenty-firearm rack contains five distinct additions with correct automatic labels',async()=>{
    pauseGame();tab('armory');field('weapon-search','');
    const buttons=[...doc().querySelectorAll('.weapon-option')],ids=buttons.map(button=>button.dataset.weaponId);
    assert(ids.length===20&&new Set(ids).size===20,'Rack is not twenty unique firearms');
    assert(element('rack-count').textContent==='20'&&element('firearm-count').textContent==='20','Visible collection count is stale');
    const additions=[];
    for(const id of newWeaponIds){
      const button=buttons.find(row=>row.dataset.weaponId===id);assert(button,`Missing ${id}`);
      const label=button.querySelector('em').textContent;
      if(['akm','mp5'].includes(id))assert(label==='Automatic',`${id} incorrectly claims a belt feed`);
      assert(button.title.length>45,`${id} lacks a useful description`);
      additions.push({id,name:button.querySelector('strong').textContent,action:label,description:button.title});
    }
    return {count:ids.length,ids,additions};
  });
  for(const id of newWeaponIds)await check(`${id}: rack reports, handling preview and a real shot keep the correct identity`,async()=>{
    await chooseWeapon(id);const before=state();
    for(const actionName of ['shot','cycle']){
      const previous=state().audio.previewCount;
      if(actionName==='cycle')field('preview-action-select','cycle');
      element(actionName==='shot'?'preview-shot':'preview-action').click();
      await until(()=>state().audio.previewCount===previous+1,`${id} ${actionName} preview plays`);
      assert(state().audio.lastWeaponId===id,`${id} preview used another firearm profile`);
      element('preview-stop').click();
    }
    const after=state();assert(after.firearm.rounds===before.firearm.rounds&&after.firearm.chamber===before.firearm.chamber&&after.session.shots===before.session.shots,'Sound preview changed ammunition or score');
    const hit=await shotCase({weapon:id,type:'paper',distance:25});
    assert(hit.reportWeapon===id,'Actual shot used the wrong sound identity');
    if(['trg42','marlin1895'].includes(id))assert(hit.firearm.chamber==='spent'&&hit.firearm.needsCycle,'Manual firearm cycled itself after firing');
    else assert(hit.firearm.chamber==='live'&&!hit.firearm.needsCycle,'Self-loading firearm failed to feed');
    return {previews:2,weapon:state().weaponInfo,hit};
  });
  await check('BB, Barrett and Boys make distinct openings and suspension movement on thin mild steel',async()=>{
    const observations=[];
    for(const weapon of ['red-ryder','barrett','boys']){
      const rattles=state().audio.playedRattles||0;
      const hit=await shotCase({weapon,type:'steel',distance:25,thickness:3,grade:'mild'});
      const motion=await observePlate(hit.aim.targetId);
      observations.push({hit,motion,rattleEvents:motion.rattles-rattles});
    }
    const [bb,barrett,boys]=observations;
    assert(bb.hit.target.holes===0&&bb.rattleEvents===0,'BB strike perforated or rattled the heavy suspension');
    assert(boys.hit.impact.holeRadius>barrett.hit.impact.holeRadius*1.15,'Boys tear is not visibly larger on this thin mild plate');
    assert(boys.motion.peakSwing>.03&&boys.motion.peakSwing>bb.motion.peakSwing*4,'Heavy strike has no visible swing contrast');
    assert(boys.rattleEvents>0&&boys.rattleEvents<=3&&barrett.rattleEvents<=3,'Suspension rattle is missing or unbounded');
    return {observations,holeDiameterRatio:boys.hit.impact.holeRadius/barrett.hit.impact.holeRadius};
  });
  await check('An off-center heavy hit twists the actual plate and moves its reported face center',async()=>{
    const hit=await shotCase({weapon:'boys',type:'steel',distance:25,thickness:3,grade:'mild',offset:{x:.12,y:.035}});
    const motion=await observePlate(hit.aim.targetId);
    assert(motion.peakTwist>.008,'Off-center hit did not twist the suspension');
    const first=motion.rows[0].center;
    assert(motion.rows.some(row=>Math.hypot(row.center.x-first.x,row.center.y-first.y,row.center.z-first.z)>.002),'Plate center did not follow visible suspension motion');
    return {hit,motion};
  });
  await check('Pausing freezes a moving plate and clears its pending sound without resetting damage',async()=>{
    const hit=await shotCase({weapon:'boys',type:'steel',distance:25,thickness:3,grade:'mild'});
    pauseGame();const paused=state(),before=paused.targetStatus.targets.find(row=>row.id===hit.aim.targetId);
    await renderedFrames(3,'paused range renders without stepping target motion');
    const after=state(),target=after.targetStatus.targets.find(row=>row.id===hit.aim.targetId);
    assert(JSON.stringify(before.motion)===JSON.stringify(target.motion)&&JSON.stringify(before.center)===JSON.stringify(target.center),'Paused plate kept moving');
    assert(target.holes===before.holes&&target.hits===before.hits,'Pause reset target damage');
    assert(after.audio.sources===0&&after.audio.voices===0&&after.audio.playedRattles===paused.audio.playedRattles,'Paused target emitted or retained transient sound');
    await resumeGame();await renderedFrames(2,'range resumes the existing plate motion');
    const resumed=state().targetStatus.targets.find(row=>row.id===hit.aim.targetId);
    assert(JSON.stringify(resumed.motion)!==JSON.stringify(target.motion),'Resuming did not continue plate motion');
    return {before,target,resumed,pausedSources:after.audio.sources};
  });
}

export async function runTargetChecks({mode='all'}={}){
  if(busy||!ready)return results;const saved=savePreferences();busy=true;stopping=false;restored=false;results.length=0;$('game-results').replaceChildren();controls();$('restore-status').textContent='Original DownSight preferences held for restoration.';
  try{
    resizeFrame(390,844);await reloadGame();configure();tab('controls');element('reset-bindings').click();tab('range');
    assert(win().downsight.version==='0.5.0','Unexpected app version');
    if(mode!=='heavy'){
    await check('Nine target choices select their own material, count and description',async()=>{
      const options=[...element('target-select').options].map(option=>option.value);assert(options.length===9&&new Set(options).size===9,'Target catalog does not contain nine unique options');const rows=[];
      for(const [id,material,count]of catalog){guard();field('target-select',id);const s=state(),status=s.targetStatus;assert(s.targetType===id&&status.type===id&&status.material===material,`Wrong ${id} material or selection`);assert(status.targets.length===count&&status.totals.targets===count,`Wrong ${id} stand count`);assert(status.targets.every(target=>target.material===material&&target.active&&target.hits===0),`${id} is not a fresh material-specific stand`);assert(element('steel-options').hidden===(id!=='steel'),`Steel options visibility wrong for ${id}`);assert(element('target-description').textContent.length>35,`${id} has no useful description`);rows.push({id,material,count,description:element('target-description').textContent});await sleep(70);}
      return {version:win().downsight.version,options,rows,iframe:frameEvidence()};
    });
    await check('Steel grade and thickness persist, and Reset settings restores the default plate',async()=>{
      pauseGame();tab('range');field('target-select','steel');field('steel-thickness',3);field('steel-grade','mild');const before={...state().targetOptions};await reloadGame();tab('range');field('target-select','steel');const persisted={...state().targetOptions};assert(persisted.steelThickness===3&&persisted.steelGrade==='mild','Selected plate did not persist through reload');assert(element('steel-thickness').value==='3'&&element('steel-grade').value==='mild','Plate controls did not restore');tab('settings');element('reset-settings').click();const reset={...state().targetOptions};assert(reset.steelThickness===8&&reset.steelGrade==='hardened','Reset settings left the previous plate specification');configure();return {before,persisted,reset};
    });
    await check('A BB plink and a .50 perforation affect the same steel plate and reach different audio routes',async()=>{
      const bb=await shotCase({weapon:'red-ryder',type:'steel',distance:25,thickness:3,grade:'mild'});
      assert(bb.target.lastOutcome==='plink'&&bb.target.holes===0,'BB incorrectly perforated the plate');
      const heavy=await shotCase({weapon:'barrett',type:'steel',distance:25,keepTarget:true});
      assert(heavy.beforeTarget.hits===1&&heavy.target.hits===2,'Changing firearms erased the existing BB mark');
      assert(heavy.target.lastOutcome==='perforate'&&heavy.target.holes>0&&heavy.target.perforations>0,'Heavy rifle did not perforate the thin mild plate');
      assert(heavy.audio.strength>bb.audio.strength&&heavy.audio.ring<bb.audio.ring,'Heavy contact lacks strength or damaged-plate damping');return {bb,heavy};
    });
    await check('The same .50 rifle perforates thin mild steel and dents thick hardened steel',async()=>{
      const thin=await shotCase({type:'steel',distance:25,thickness:3,grade:'mild'}),thick=await shotCase({type:'steel',distance:25,thickness:16,grade:'hardened'});
      assert(thin.target.lastOutcome==='perforate'&&thin.target.holes>0,'Thin mild steel was not perforated');assert(thick.target.lastOutcome==='dent'&&thick.target.holes===0&&!thick.audio.perforated,'Thick hardened steel did not stop the shot');assert(thick.audio.ring>thin.audio.ring,'Stopping plate and perforated plate have identical resonance');return {thin,thick};
    });
    const materialCases=[
      ['BB paper puncture','red-ryder','paper','puncture',false],['Cardboard tear','barrett','cardboard','tear',false],['Tin can split','barrett','cans','split',true],['BB glass crack','red-ryder','bottles','crack',false],['Glass shatter','barrett','bottles','shatter',true],['Clay shatter','barrett','clays','shatter',true],['Wood split','barrett','wood','split',true],['Concrete fracture','barrett','concrete','crack',false],['BB water leak','red-ryder','jugs','leak',false],['Water jug burst','barrett','jugs','burst',true],
    ];
    for(const [name,weapon,type,outcome,destroyed]of materialCases)await check(`${name}: real hit, material damage and matching sound`,async()=>{
      const hit=await shotCase({weapon,type,distance:10});assert(hit.target.lastOutcome===outcome,`Expected ${outcome}, observed ${hit.target.lastOutcome}`);assert(hit.target.integrity<1&&hit.target.destroyed===destroyed,`${type} has the wrong surviving damage state`);assert(hit.target.active===!destroyed,'Broken target remains hittable or damaged target vanished');if(outcome==='leak')assert(hit.target.leaks>0&&hit.target.holes>0,'Water leak lacks a puncture');return hit;
    });
    await check('24× to 48× binoculars double actual scene magnification and prevent firing',async()=>{
      const hit=await shotCase({type:'jugs',distance:10});utility('touch-binoculars');await until(()=>state().equipment.opticsPhase==='raised'&&state().presentation.binocularView,'binoculars are fully raised');
      async function setZoom(value){openTools();for(let i=0;i<50&&state().equipment.binocularZoom!==value;i++)element(state().equipment.binocularZoom<value?'touch-zoom-in':'touch-zoom-out').click();closeTools();assert(state().equipment.binocularZoom===value,`Could not set ${value}×`);const expected=2*Math.atan(Math.tan(state().settings.fov*Math.PI/360)/value)*180/Math.PI;await until(()=>Math.abs(state().camera.fov-expected)<.02,`${value}× reaches the real camera`);return state().camera.fov;}
      const fov24=await setZoom(24),fov48=await setZoom(48),ratio=Math.tan(fov24*Math.PI/360)/Math.tan(fov48*Math.PI/360),before=state();tap('touch-fire');const after=state();
      assert(Math.abs(ratio-2)<.03,`Scene magnification ratio is ${ratio}, not 2`);assert(after.session.shots===before.session.shots&&after.firearm.rounds===before.firearm.rounds&&after.firearm.chamber===before.firearm.chamber,'Binoculars allowed a firearm shot');assert(!after.presentation.gunVisible&&after.presentation.binocularView,'Weapon or binocular presentation is wrong');assert(element('binocular-power').textContent.includes('48×'),'48× optics label is stale');assert(/broken/i.test(element('binocular-target-summary').textContent),'Optics does not report the broken jug');const summary=element('binocular-target-summary').textContent;utility('touch-binoculars');await until(()=>state().equipment.opticsPhase==='lowered'&&state().presentation.gunVisible,'binoculars lower');return {hit:hit.target,fov24,fov48,magnificationRatio:ratio,blockedShots:after.session.shots-before.session.shots,summary};
    });
    await check('Fresh target repairs holes and restores the complete selected stand',async()=>{
      const hit=await shotCase({type:'steel',distance:25,thickness:3,grade:'mild'});assert(hit.target.holes>0,'Reset check needs a real perforation');press(state().bindings.target);assert(visible(element('spotting')),'Scorecard did not open');element('fresh-target').click();const s=state();assert(s.targetStatus.targets.every(target=>target.active&&target.integrity===1&&target.hits===0&&target.holes===0&&!target.destroyed),'Fresh target retained damage or missing targets');assert(s.targetStatus.totals.damaged===0&&s.targetStatus.totals.holes===0&&s.targetStatus.totals.destroyed===0,'Target totals did not reset');assert(s.session.impacts.length===0,'Old holes remain on the scorecard');element('return-line').click();return {before:hit.target,after:s.targetStatus,options:s.targetOptions};
    });
    for(const dimensions of [[390,844],[844,390]])await check(`${dimensions.join(' × ')} target and plate selectors fit with 44-pixel touch targets`,async()=>{
      pauseGame();resizeFrame(...dimensions);await until(()=>win().innerWidth===dimensions[0]&&win().innerHeight===dimensions[1],'phone viewport resize');tab('range');field('mode-select','practice');field('target-select','steel');const boxes=[];
      for(const id of ['target-select','steel-grade','steel-thickness']){const e=element(id);e.scrollIntoView({block:'center',inline:'nearest'});await sleep(80);const r=e.getBoundingClientRect(),hit=doc().elementFromPoint(r.left+r.width/2,r.top+r.height/2);assert(r.width>=43.9&&r.height>=43.9,`${id} is smaller than 44 CSS pixels`);assert(r.left>=-.5&&r.top>=-.5&&r.right<=dimensions[0]+.5&&r.bottom<=dimensions[1]+.5,`${id} is outside the viewport`);assert(e===hit||e.contains(hit),`${id} is covered by ${hit?.id||hit?.tagName}`);boxes.push({id,width:r.width,height:r.height,left:r.left,top:r.top});}
      assert(frameEvidence().fullyVisible,'Fitted game iframe is partly offscreen');assert(doc().documentElement.scrollWidth<=dimensions[0]+1,'Phone page overflows horizontally');return {boxes,iframe:frameEvidence()};
    });
    }
    await runHeavyCases();
  }catch(error){addResult(error instanceof Stopped?'Run stopped':'Harness setup or continuation',false,{error:error.stack||String(error),observed:evidence()});}finally{await finish(saved);}
  return results;
}
$('run').addEventListener('click',()=>runTargetChecks());$('run-heavy').addEventListener('click',()=>runTargetChecks({mode:'heavy'}));$('stop').addEventListener('click',()=>{stopping=true;$('current-label').textContent='Stopping after the current browser step…';});
window.addEventListener('resize',fitFrame);new ResizeObserver(fitFrame).observe($('toolbar'));
Object.defineProperty(window,'targetsQA',{get:()=>({busy,ready,current,restored,results,frame:frameEvidence()})});
resizeFrame(...viewport);reloadGame().then(()=>{ready=true;controls();$('ready').textContent=`Game ${win().downsight.version} visibly ready`;$('current-label').textContent='Ready · run the target checks';showLive(true);}).catch(error=>{$('ready').textContent=error.message;});
