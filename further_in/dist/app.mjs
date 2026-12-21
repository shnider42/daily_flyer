import {createGame,update,interact,target,pulse,developerAction,TITLES,VERSION,clamp,distance,validLevel,floorNumber} from './core.mjs';
import {serializeGame,restoreGame} from './savegame.mjs';
import {Renderer} from './renderer.mjs';
import {SoftwareRenderer} from './software.mjs';
import {Sound} from './audio.mjs';
import {getTestingLaunch,isAdminUnlocked,progressStore} from './admin-session.mjs';
import {FramePerformance,FramePacer} from './performance.mjs';
const $=id=>document.getElementById(id);
const detectedTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let touch=detectedTouch;
const defaults={sensitivity:1,brightness:1.1,volume:.65,controlSize:1,fov:73,quality:'medium',touchControls:'auto',lamp:true,bob:!matchMedia('(prefers-reduced-motion:reduce)').matches,captions:true,adaptiveQuality:true,showPerformance:false};
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function save(key,val){try{localStorage.setItem(key,JSON.stringify(val));}catch{}}
const settings={...defaults,...read('further-in-settings',{})};
for(const [name,min,max] of [['sensitivity',.3,2.5],['brightness',.7,2],['volume',0,1],['controlSize',.7,1.5],['fov',60,95]]) settings[name]=Number.isFinite(Number(settings[name]))?clamp(Number(settings[name]),min,max):defaults[name];
if(!['low','medium','high'].includes(settings.quality))settings.quality='medium';
if(!['auto','on','off'].includes(settings.touchControls))settings.touchControls='auto';
for(const name of ['bob','captions','lamp','adaptiveQuality','showPerformance'])if(typeof settings[name]!=='boolean')settings[name]=defaults[name];
let adminStorage,normalStorage;
try{adminStorage=window.sessionStorage;}catch{}
try{normalStorage=window.localStorage;}catch{}
const testingLaunch=getTestingLaunch(location.search,adminStorage);
const testingMode=!!testingLaunch;
const progress=progressStore(testingMode,normalStorage,adminStorage);
let launchLevel=testingLaunch?.level||null;
if(!testingMode){
 const cleanUrl=new URL(location.href);
 for(const key of ['test','level','action','telemetry'])cleanUrl.searchParams.delete(key);
 try{history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);}catch{}
}
function checkTestingSession(){
 if(!testingMode||isAdminUnlocked(adminStorage))return true;
 location.replace('./');return false;
}
if(testingMode){
 const link=document.createElement('a');link.id='admin-return';link.href='admin.html';link.textContent='ADMIN / Back to testing';
 document.body.append(link);
}
window.addEventListener('pageshow',checkTestingSession);
window.addEventListener('focus',checkTestingSession);
let state=createGame(1,104),mode='menu',last=performance.now(),renderer,audio=new Sound(),keys=new Set(),pointerLook=null,movePointer=null,stick={forward:0,side:0,run:false},moveOrigin=null,runLatch=false,noteReturn='playing',captionTimer=0,chapterTimer=0,ended=false,fromMenu=false,storage=progress.read();
let metrics={frames:0,errors:0,renderedFrames:0,lastSaveMs:0,worstSaveMs:0,lastRenderMs:0,worstRenderMs:0};
let chapterLoad=0,lastSaveAt=0,retrySave=null;
let framePerformance,framePacer=new FramePacer(),renderDirty=true,lastHudAt=-Infinity,lastDiagnosticsAt=-Infinity,lastDrawAt=null;
const LOCATIONS={1:'SERVICE ACCESS',2:'THE YELLOW ROOMS',4:'DRAINAGE',5:'RECORDS',6:'LAST SERVICE',3:'THE OTHER SIDE'};
function fail(message){resetInput();audio.setPaused(true);$('error-text').textContent=message;$('error').hidden=false;mode='error';metrics.errors++;}
window.addEventListener('error',e=>fail(e.message));window.addEventListener('unhandledrejection',e=>fail(e.reason?.message||'The game could not continue. Reload to try again.'));
try{renderer=new Renderer($('world'));renderer.quality(settings.quality);}catch(e){try{const oldCanvas=$('world'),freshCanvas=oldCanvas.cloneNode(false);oldCanvas.replaceWith(freshCanvas);renderer=new SoftwareRenderer(freshCanvas);renderer.quality(settings.quality);}catch(fallbackError){fail('This browser could not start either graphics renderer. '+fallbackError.message);}}
const softwareRendering=renderer instanceof SoftwareRenderer;
const deviceInfo=renderer?.getDeviceInfo()||{type:'unavailable',label:'Graphics unavailable'};
framePerformance=new FramePerformance({targetFps:softwareRendering?30:60});
function resetFrameTiming({resetScale=false}={}){
 const now=performance.now();last=now;lastDrawAt=null;lastHudAt=-Infinity;renderDirty=true;framePacer.reset();
 framePerformance.reset(now,{scale:resetScale?1:renderer?.getResolution().scale||1});
}
function text(id,value){const el=$(id),next=String(value);if(el.textContent!==next)el.textContent=next;}
function style(id,name,value){const el=$(id),next=String(value);if(el.style[name]!==next)el.style[name]=next;}
function property(id,name,value){const el=$(id);if(el[name]!==value)el[name]=value;}
function resetInput(){keys.clear();for(const id of [pointerLook?.id,movePointer]){try{if(id!=null&&$('world').hasPointerCapture?.(id))$('world').releasePointerCapture(id);}catch{}}pointerLook=null;movePointer=null;moveOrigin=null;stick={forward:0,side:0,run:false};runLatch=false;$('joystick').firstElementChild.style.transform='';$('run').classList.remove('active');}
function screens(name){for(const id of['menu','pause-screen','note-screen','end-screen'])$(id).hidden=id!==name;$('hud').hidden=name==='menu'||name==='end-screen';renderDirty=true;lastDiagnosticsAt=-Infinity;updateDiagnostics(performance.now());}
function caption(text,seconds=4){$('caption').textContent=text;captionTimer=seconds;$('caption').style.opacity=1;}
function checkpoint(){
 const started=performance.now();
 const snapshot=serializeGame(state);
 if(!snapshot)return;
 storage.floor=state.level;storage.tool=!!state.tool;storage.snapshot=snapshot;
 storage.completed=false;storage.savedAt=Date.now();progress.save(storage);lastSaveAt=state.time;
 metrics.lastSaveMs=performance.now()-started;metrics.worstSaveMs=Math.max(metrics.worstSaveMs,metrics.lastSaveMs);
}
function updateMenu(){
 const floor=launchLevel||(!storage.completed&&validLevel(storage.floor)?storage.floor:null);
 $('continue').hidden=!floor;
 $('continue').textContent=testingMode?'Continue test':'Continue';
 $('begin').textContent=floor?'New descent':'Begin';
 $('save-status').textContent=floor&&!testingMode?`Floor ${String(floorNumber(floor)).padStart(2,'0')} · progress saved in this browser`:'';
 if(launchLevel)$('continue').hidden=true;
 if(testingMode)$('begin').textContent=`Enter floor ${String(floorNumber(testingLaunch.level)).padStart(2,'0')}`;
 $('medal-home').textContent=storage.medal?'✶ BAD IDEA. GOOD FORM.':'';
 $('version-label').textContent=`v${VERSION}`;
}
function start(level,keepTool=false,{snapshot=null,seed=null}={}){
 if(!checkTestingSession()||!validLevel(level)||!renderer)return;
 chapterLoad++;
 resetInput();
 let restored=restoreGame(snapshot);
 if(restored?.level!==level)restored=null;
 state=restored||createGame(level,seed??((Date.now()^Math.floor(Math.random()*1e8))>>>0));
 state.tool=!!(state.tool||keepTool);
 if(state.tool)state.items=state.items.filter(item=>item.kind!=='tool');
 if(!restored&&testingMode&&testingLaunch.action&&level===testingLaunch.level)developerAction(state,testingLaunch.action);
 audio.reset?.(state);
 audio.unlock().catch(()=>{});
 ended=false;retrySave=null;fromMenu=false;mode='playing';launchLevel=null;last=performance.now();
 screens('none');$('hud').hidden=false;$('blackout').style.opacity=0;
 $('pause-title').textContent='Still here.';$('pause-eyebrow').textContent='TAKE A BREATH';
 audio.setPaused(false);audio.setVolume(settings.volume);checkpoint();updateMenu();
 $('floor-label').textContent=`${String(floorNumber(level)).padStart(2,'0')} / ${LOCATIONS[level]}`;
 $('chapter').textContent=restored?'':TITLES[level];chapterTimer=restored?0:5;captionTimer=0;$('caption').textContent='';
 $('controls-tip').textContent=touch?'LEFT TO MOVE · RIGHT TO LOOK · USE NEAR OBJECTS':'WASD move · mouse / drag look · E interact · Shift run';
 if(!restored&&level===1)caption('There was a door here.',4);
 if(!restored&&level===2)caption('The lights are still on.',4);
 if(restored)caption('Still here.',2);
 resetFrameTiming();
 $('world').focus({preventScroll:true});
 if(!touch)lockMouse();
}
function lockMouse(){if(mode==='playing'&&document.pointerLockElement!==$('world')){try{const p=$('world').requestPointerLock?.();p?.catch?.(()=>{});}catch{}}}
function pause(isMenu=false){if(!['playing','menu'].includes(mode))return;if(mode==='playing')checkpoint();fromMenu=isMenu;$('pause-title').textContent=isMenu?'Settings & controls':'Paused';$('pause-eyebrow').textContent='FURTHER IN';resetInput();mode='paused';audio.setPaused(true);document.exitPointerLock?.();screens('pause-screen');$('resume').textContent=isMenu?'Back':'Resume';$('restart').hidden=isMenu;}
function resume(){if(!checkTestingSession())return;resetInput();if(fromMenu){home();return;}mode='playing';screens('none');audio.unlock().catch(()=>{});audio.setPaused(false);if(!touch)lockMouse();resetFrameTiming();}
function home(){if(['playing','paused','note'].includes(mode)&&!fromMenu)checkpoint();resetInput();mode='menu';screens('menu');audio.reset?.();audio.setPaused(true);document.exitPointerLock?.();state=createGame(1,104);$('blackout').style.opacity=0;updateMenu();}
function note(text){noteReturn=mode;mode='note';resetInput();audio.setPaused(true);document.exitPointerLock?.();$('note-text').textContent=text;screens('note-screen');}
function closeNote(){mode='playing';screens('none');resetInput();audio.unlock().catch(()=>{});audio.setPaused(false);if(!touch)lockMouse();resetFrameTiming();}
function use(){if(mode!=='playing')return;interact(state);}
function tool(){if(mode==='playing')pulse(state);}
function turn(){if(mode==='playing')state.player.yaw+=Math.PI;}
function end(){
 if(ended)return;
 ended=true;mode='end';resetInput();document.exitPointerLock?.();screens('end-screen');audio.setPaused(true);$('blackout').style.opacity=0;
 const win=state.status==='won';
 if(!win){
  retrySave=state.level===3&&state.phase==='ghost'
   ?serializeGame({...state,status:'playing',transition:null})
   :storage.snapshot?.level===state.level?storage.snapshot:null;
  if(retrySave){storage.snapshot=retrySave;storage.floor=state.level;storage.tool=state.tool;progress.save(storage);}
 }
 $('end-kicker').textContent=win?'END OF DESCENT':state.medal?'A SMALL CONSOLATION':'FLOOR '+String(floorNumber(state.level)).padStart(2,'0');
 $('end-title').textContent=win?'You stayed.':state.medal?'Brave. Not helpful.':'Still inside.';
 $('end-copy').textContent=win?'It stopped when you did. A door opens somewhere behind you. You no longer feel the need to run.':state.medal?'You ran toward it. The building seems impressed. It is letting you try again.':state.level===3?'The hallway was never going to end. There is another way to face this.':'You hear the lights before you open your eyes.';
 $('medal').hidden=!state.medal;$('retry').hidden=win;
 $('retry').textContent=state.phase==='ghost'?'Try the encounter again':'Return to checkpoint';
 if(state.medal){storage.medal=true;progress.save(storage);}
 if(win){storage.completed=true;storage.floor=1;delete storage.snapshot;delete storage.tool;progress.save(storage);}
 updateMenu();
}
$('begin').onclick=()=>start(testingLaunch?.level||1);
$('continue').onclick=()=>start(storage.floor||testingLaunch?.level||1,!!storage.tool,{snapshot:storage.snapshot});
$('pause').onclick=()=>pause();
$('menu-settings').onclick=()=>pause(true);
$('resume').onclick=resume;
$('restart').onclick=()=>start(state.level,state.tool,{seed:state.seed});
$('home').onclick=home;
$('end-home').onclick=home;
$('retry').onclick=()=>start(state.level,state.tool,{snapshot:retrySave,seed:state.seed});
$('close-note').onclick=closeNote;
$('use').onclick=use;
$('tool').onclick=tool;
$('turn-back').onclick=turn;
$('run').onclick=()=>{runLatch=!runLatch;$('run').classList.toggle('active',runLatch);};
document.querySelector('.brand').onclick=e=>{e.preventDefault();home();};
$('sound-toggle').onclick=()=>{audio.unlock().catch(()=>{});settings.volume=settings.volume?0:.65;audio.setVolume(settings.volume);syncSettings();save('further-in-settings',settings);};
function syncSettings(){touch=settings.touchControls==='on'||(settings.touchControls==='auto'&&detectedTouch);document.body.classList.toggle('touch',touch);for(const name of Object.keys(defaults)){const el=$(name);if(typeof settings[name]==='boolean')el.checked=settings[name];else el.value=settings[name];const out=$(name+'-value');if(out)out.textContent=name==='volume'||name==='controlSize'?Math.round(settings[name]*100)+'%':name==='fov'?settings[name]+'°':Number(settings[name]).toFixed(1);}document.documentElement.style.setProperty('--scale',settings.controlSize);$('controls-tip').textContent=touch?'LEFT TO MOVE · RIGHT TO LOOK · USE NEAR OBJECTS':'WASD move · mouse / drag look · E interact · Shift run';$('sound-toggle').textContent=settings.volume?'SOUND ON':'SOUND OFF';audio.setVolume(settings.volume);}
for(const name of Object.keys(defaults))$(name).addEventListener('input',()=>{
 settings[name]=$(name).type==='checkbox'?$(name).checked:$(name).type==='range'?Number($(name).value):$(name).value;
 syncSettings();
 if(name==='quality'||name==='adaptiveQuality'){
  renderer?.quality(settings.quality);resetFrameTiming({resetScale:true});
 }
 renderDirty=true;lastDiagnosticsAt=-Infinity;save('further-in-settings',settings);
});syncSettings();
$('copy-performance').onclick=async()=>{
 const report=performanceReport();
 try{
  await navigator.clipboard.writeText(report);
  text('performance-copy-status','Copied. Paste these details with your bug report.');
 }catch{
  $('performance-report').value=report;$('performance-report').hidden=false;$('performance-report').focus();$('performance-report').select();
  text('performance-copy-status','Select and copy the details below.');
 }
};
window.addEventListener('keydown',e=>{
 if(e.code==='Escape'){
  if(mode==='playing')pause();else if(mode==='paused')resume();else if(mode==='note')closeNote();
  return;
 }
 if(['INPUT','SELECT','TEXTAREA','BUTTON','SUMMARY'].includes(document.activeElement?.tagName)&&mode!=='playing')return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 if(mode!=='playing')return;
 keys.add(e.code);if(e.repeat)return;
 if(e.code==='KeyE')use();if(e.code==='Space')tool();if(e.code==='KeyX')turn();
 if(e.code==='KeyF'){settings.lamp=!settings.lamp;syncSettings();save('further-in-settings',settings);}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
// Foreground Safari focus churn must not cancel another finger's movement.
window.addEventListener('blur',()=>{if(!touch||document.hidden)resetInput();});
window.addEventListener('pagehide',()=>{if(mode==='playing'||mode==='note')checkpoint();});
document.addEventListener('visibilitychange',()=>{resetInput();if(!document.hidden)checkTestingSession();if(document.hidden&&mode==='playing')pause();});
// Pointer lock changes deliberately do not pause: Safari and overlays can release it.
window.addEventListener('mousemove',e=>{if(mode==='playing'&&document.pointerLockElement===$('world')){state.player.yaw+=e.movementX*.0023*settings.sensitivity;state.player.pitch=clamp(state.player.pitch-e.movementY*.002*settings.sensitivity,-.8,.8);}});
function ignorePointer(e){return !!e.target.closest('button,input,select,details,a,.screen');}
window.addEventListener('pointerdown',e=>{if(mode!=='playing'||ignorePointer(e))return;audio.unlock().catch(()=>{});if(e.pointerType==='mouse'){if(document.pointerLockElement!==$('world')){pointerLook={id:e.pointerId,x:e.clientX,y:e.clientY};lockMouse();}return;}e.preventDefault();try{$('world').setPointerCapture(e.pointerId);}catch{}if(e.clientX<innerWidth*.44&&movePointer===null){movePointer=e.pointerId;moveOrigin={x:e.clientX,y:e.clientY};}else if(!pointerLook)pointerLook={id:e.pointerId,x:e.clientX,y:e.clientY};},{passive:false});
window.addEventListener('pointermove',e=>{if(mode!=='playing')return;if(e.pointerId===movePointer){e.preventDefault();const radius=48*settings.controlSize;let x=(e.clientX-moveOrigin.x)/radius,y=(e.clientY-moveOrigin.y)/radius,len=Math.hypot(x,y);if(len>1){x/=len;y/=len;}stick.side=Math.abs(x)<.08?0:x;stick.forward=Math.abs(y)<.08?0:-y;stick.run=len>.95;$('joystick').firstElementChild.style.transform=`translate(${x*28}px,${y*28}px)`;}else if(pointerLook?.id===e.pointerId&&document.pointerLockElement!==$('world')){e.preventDefault();const dx=e.clientX-pointerLook.x,dy=e.clientY-pointerLook.y;state.player.yaw+=dx*.004*settings.sensitivity;state.player.pitch=clamp(state.player.pitch-dy*.003*settings.sensitivity,-.8,.8);pointerLook.x=e.clientX;pointerLook.y=e.clientY;}},{passive:false});
function releasePointer(e){if(e.pointerId===movePointer){movePointer=null;moveOrigin=null;stick={forward:0,side:0,run:false};$('joystick').firstElementChild.style.transform='';}if(pointerLook?.id===e.pointerId)pointerLook=null;}
window.addEventListener('pointerup',releasePointer);window.addEventListener('pointercancel',releasePointer);$('world').addEventListener('lostpointercapture',releasePointer);document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>{if(!(window.visualViewport?.scale>1.01))e.preventDefault()},{passive:false});window.addEventListener('resize',()=>{renderer?.resize();resetFrameTiming();lastDiagnosticsAt=-Infinity;});
function events(){
 for(const e of state.events.splice(0)){
  audio.event(e.type,state);
  if(['checkpoint','pickup','room','ghost'].includes(e.type))checkpoint();
  if(e.type==='note'||e.type==='pickup')note(e.text);
  // Puzzle feedback remains legible with the sound captions setting disabled.
  if(e.type==='caption'&&(settings.captions||!e.text.startsWith('[')))caption(e.text,e.text.startsWith('[The generator')?1.8:4);
  if(e.type==='distant'&&settings.captions)caption('[Something moves, far beyond the walls.]',3);
  if(e.type==='screech'&&settings.captions)caption('[A mechanical scream. Then footsteps that are not yours.]',4);
  if(e.type==='ghost'&&settings.captions)caption('[The whispers are behind you now.]',3);
  if(e.type==='room'&&e.count>=3&&settings.captions)caption(['','','','[A whisper, almost too quiet to hear.]','[Several whispers. Closer.]','[“You keep leaving.”]','[“Stay.”]','[“Look at me.”]'][e.count]||'[The whispers fill the hallway.]',3);
 }
}
function targetText(t){
 if(!t)return '';
 if(t.kind==='control')return t.active?t.label+' / latched':t.label;
 if(t.kind==='exit')return t.locked?'Service door / locked':t.label;
 return {door:'Open door',note:'Read note',tool:'Take resonator',hole:'Drop down'}[t.kind]||'Use';
}
function updateHud(){
 const t=target(state),cooldown=Math.ceil(state.cooldown);
 text('interact-hint',t?(touch?'':'E / ')+targetText(t):'');
 text('use',t?({door:'OPEN',note:'READ',tool:'TAKE',hole:'DROP',control:'USE',exit:'OPEN'})[t.kind]||'USE':'USE');
 property('use','disabled',!t);style('use','opacity',t?1:.3);
 property('tool','hidden',!state.tool);property('tool','disabled',state.cooldown>0);
 text('tool',state.cooldown>0?cooldown+'s':'PULSE');
 text('tool-status',state.tool?(state.cooldown>0?'RESONATOR / '+cooldown+'s':'RESONATOR / READY'):'');
 const stamina=Math.round(state.stamina*100)+'%';
 if($('stamina').firstElementChild.style.width!==stamina)$('stamina').firstElementChild.style.width=stamina;
}
function performanceReport(){
 const info=framePerformance.summary(),size=renderer?.getResolution(),fixed=value=>Number(value||0).toFixed(1);
 return [
  `FURTHER IN ${VERSION}`,
  `Renderer: ${softwareRendering?'Canvas compatibility':'WebGL'}`,
  `Graphics: ${deviceInfo.label}`,
  `Window: ${innerWidth} x ${innerHeight}; device scale ${devicePixelRatio||1}`,
  `Render: ${size?.width||0} x ${size?.height||0}; ${settings.quality}; resolution scale ${Math.round((size?.scale||1)*100)}%; automatic ${settings.adaptiveQuality?'on':'off'}`,
  `Rendered FPS: ${info.samples?fixed(info.fps):'waiting for gameplay'}${softwareRendering?' (30 FPS limit)':''}`,
  `Frame p95: ${fixed(info.p95Ms)} ms`,
  `Worst foreground frame since resume: ${fixed(info.worstMs)} ms; frames over 50 ms: ${info.longFrames}; gaps over 250 ms: ${info.gaps}`,
  `CPU draw last / worst this visit: ${fixed(metrics.lastRenderMs)} / ${fixed(metrics.worstRenderMs)} ms`,
  `Save last / worst this visit: ${fixed(metrics.lastSaveMs)} / ${fixed(metrics.worstSaveMs)} ms`,
  `Browser: ${navigator.userAgent}`
 ].join('\n');
}
function updateDiagnostics(now){
 if(now-lastDiagnosticsAt<500)return;
 lastDiagnosticsAt=now;
 const info=framePerformance.summary(),size=renderer?.getResolution(),label=softwareRendering?'Compatibility':'WebGL';
 const fps=info.samples?`${Math.round(info.fps)} FPS`:'Play to measure FPS';
 const resolution=size?`${size.width} × ${size.height}`:'';
 property('performance-hud','hidden',!settings.showPerformance||mode!=='playing');
 if(settings.showPerformance)text('performance-hud',`${fps} · ${label}\n${resolution} · worst frame ${Math.round(info.worstMs)} ms`);
 if(mode==='paused'){
  text('performance-summary',`${label} · ${fps}${softwareRendering?' (30 FPS limit)':''} · ${resolution}\nResolution ${Math.round((size?.scale||1)*100)}% · worst frame ${Math.round(info.worstMs)} ms · last save ${metrics.lastSaveMs.toFixed(1)} ms`);
  text('graphics-device',deviceInfo.label);
  property('compatibility-note','hidden',!softwareRendering);
 }
 const telemetry=testingMode&&testingLaunch.telemetry&&isAdminUnlocked(adminStorage);
 property('debug-info','hidden',!telemetry);
 if(telemetry)text('debug-info',`FURTHER IN ${VERSION}\nSeed ${state.seed}\nFloor ${floorNumber(state.level)} · ${state.phase}\nPosition ${state.player.x.toFixed(1)}, ${state.player.z.toFixed(1)}\nTime ${state.time.toFixed(1)} · Doors ${state.choices}/${state.ghostDoor}\nPattern ${state.pattern}/4 · Still ${Number(state.stare||0).toFixed(1)}\nDraw calls ${renderer.renderer.info.render.calls} · ${fps}\n${state.entity?'Entity distance '+distance(state.entity,state.player).toFixed(1):'No pursuer'}`);
}
function loop(now){
 requestAnimationFrame(loop);
 if(!renderer||mode==='error'||document.hidden)return;
 const rawElapsed=Math.max(0,(now-last)/1000),elapsed=Math.min(.05,rawElapsed);last=now;metrics.frames++;
 if(mode==='playing'){
  const input={
   forward:(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+stick.forward,
   side:(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+stick.side,
   turn:(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyQ')?1:0),
   run:keys.has('ShiftLeft')||keys.has('ShiftRight')||stick.run||runLatch
  };
  // Simulation and input still run on every frame, independently of drawing.
  update(state,input,elapsed);events();audio.update(state,elapsed);
  if(state.time-lastSaveAt>=8)checkpoint();
  if(state.status==='next'){const tool=state.tool;start(state.nextLevel,tool);return;}
  if(['lost','won'].includes(state.status))end();
  captionTimer=Math.max(0,captionTimer-elapsed);chapterTimer=Math.max(0,chapterTimer-elapsed);
  style('caption','opacity',captionTimer>0?1:0);
  style('chapter','opacity',chapterTimer>0?Math.min(chapterTimer,1):0);
  style('controls-tip','opacity',state.time<12?.65:0);
  if(now-lastHudAt>=50){lastHudAt=now;updateHud();}
  let black=state.phase==='blackout'?1:0;
  if(state.transition){const t=state.transition.time/state.transition.duration;black=Math.sin(Math.PI*t);if(['level','reset'].includes(state.transition.kind))black=t;}
  if(state.status==='lost')black=1;
  style('blackout','opacity',black);style('pulse-flash','opacity',state.flash>0?.13:0);
 }
 const animated=mode==='playing'||mode==='menu';
 const fpsLimit=mode==='menu'||softwareRendering?30:0;
 const drawDue=animated&&framePacer.shouldRender(now,fpsLimit);
 if(renderDirty||drawDue){
  renderDirty=false;
  if(mode==='playing'){
   const scale=framePerformance.sample(now,{adaptive:settings.adaptiveQuality});
   renderer.setResolutionScale(scale);
  }
  const drawElapsed=lastDrawAt===null?0:Math.min(.05,(now-lastDrawAt)/1000);lastDrawAt=now;
  const started=performance.now();
  renderer.render(state,drawElapsed,settings,mode==='menu'||fromMenu&&mode==='paused');
  metrics.lastRenderMs=performance.now()-started;metrics.worstRenderMs=Math.max(metrics.worstRenderMs,metrics.lastRenderMs);metrics.renderedFrames++;
 }
 updateDiagnostics(now);
}
updateMenu();
// Read-only simulation snapshot makes QA possible without relying on rendered pixels.
if(testingMode)window.furtherIn={snapshot:()=>({version:VERSION,mode,level:state.level,phase:state.phase,status:state.status,seed:state.seed,time:state.time,position:{...state.player},choices:state.choices,ghostDoor:state.ghostDoor,pattern:state.pattern,puzzle:state.puzzle?{...state.puzzle}:null,checkpointIndex:state.checkpointIndex,floorNumber:floorNumber(state.level),tool:state.tool,stare:state.stare||0,chasing:state.chasing,entity:state.entity?{...state.entity}:null,renderer:{calls:renderer?.renderer.info.render.calls,geometries:renderer?.renderer.info.memory.geometries,textures:renderer?.renderer.info.memory.textures},metrics:{...metrics,chapterLoad,performance:framePerformance.summary()},rendererType:renderer?.constructor.name,touch})};
requestAnimationFrame(loop);
