import {Game,WEAPONS} from './world.js?v=0.1.1';
import {Renderer} from './render.js?v=0.1.1';
import {Soundscape} from './audio.js?v=0.1.1';
import {ACTIONS,ActionInput,normalizeBindings,keyLabel,isValidBinding} from './input.js?v=0.1.1';
import {TouchController} from './dfe-controls/input.mjs';
import {normalizeTouchSettings,fitShooterLayout} from './dfe-controls/layout.mjs';

const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const safeNumber=(n,f,a,b)=>Number.isFinite(Number(n))&&n!==null?clamp(Number(n),a,b):f;
const SETTINGS_KEY='dfe.hollow-reach.settings.v1',SAVE_KEY='dfe.hollow-reach.checkpoint.v1';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stored=read(SETTINGS_KEY,{});
const safeStored=stored&&typeof stored==='object'?stored:{};
const settings={
  brightness:safeNumber(safeStored.brightness,1.15,.65,1.75),shake:safeNumber(safeStored.shake,.4,0,1),particles:safeNumber(safeStored.particles,1,0,1),
  zoom:safeNumber(safeStored.zoom,1,.65,1.5),volume:safeNumber(safeStored.volume,.55,0,1),sensitivity:safeNumber(safeStored.sensitivity,1,.25,2),
  reducedMotion:typeof safeStored.reducedMotion==='boolean'?safeStored.reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
  highContrast:!!safeStored.highContrast,muted:!!safeStored.muted,capture:safeStored.capture!==false,
  subtitles:safeStored.subtitles!==false,tutorials:safeStored.tutorials!==false,showPerformance:!!safeStored.showPerformance,touchMode:['auto','on','off'].includes(safeStored.touchMode)?safeStored.touchMode:'auto',
  touch:normalizeTouchSettings(safeStored.touch??{}),bindings:normalizeBindings(safeStored.bindings),
};
let checkpoint=read(SAVE_KEY,null);
if(!checkpoint||typeof checkpoint!=='object'||!checkpoint.player)checkpoint=null;
const input=new ActionInput(settings.bindings);
const audio=new Soundscape();audio.setVolume(settings.volume);audio.setEnabled(!settings.muted);
let game=new Game({difficulty:'standard'});
let renderer=new Renderer($('game'),game,settings);
let mode='title',modalKind='',returnTo='title',settingsTab='display',bindingCapture=null,pendingConflict=null;
let mapOpen=false,touchMode=false,lastTime=performance.now(),frameId=0,uiTime=0,toastUntil=0,subtitleUntil=0,tutorialUntil=0,locatorUntil=0;
let mouse={x:innerWidth*.66,y:innerHeight*.5},touchMove={x:0,y:0},touchAim={x:0,y:0},touchFire=false,touchActions=new Set(),sprintToggle=false;
let virtualAim={x:160,y:0},fatal=false,hasStarted=false,ignoreLockLoss=false,menuOrigin=null;
let lastObjective='',lastPhase='playing',hudCache={},fpsSamples=[],perfStamp=performance.now(),perfFrames=0,audioPreviewUntil=0;
const modal=$('modal'),canvas=$('game');
const touch=new TouchController({
  enabled:()=>mode==='playing'&&touchMode&&!modal.open&&!mapOpen&&!document.hidden,
  onMove:(x,y)=>{touchMove={x,y};},
  onLook:(dx,dy)=>{
    const p=renderer.worldToScreen(game.player.x,game.player.y);
    virtualAim.x=clamp(virtualAim.x+dx*settings.touch.touchSensitivity*2,-innerWidth*.45,innerWidth*.45);
    virtualAim.y=clamp(virtualAim.y+dy*settings.touch.touchSensitivity*2,-innerHeight*.45,innerHeight*.45);
    mouse={x:p.x+virtualAim.x,y:p.y+virtualAim.y};
    if(Math.hypot(virtualAim.x,virtualAim.y)>8)game.player.a=Math.atan2(virtualAim.y,virtualAim.x);
  },
  onAction:action=>{if(action==='fire')return;if(action==='tools'){openTools();return;}touchActions.add(action);},
  onHold:(action,held)=>{if(action==='fire'){touchFire=held;if(held){virtualAim={x:Math.cos(game.player.a)*160,y:Math.sin(game.player.a)*160};}}},
  onUnlock:()=>audio.start(),getDeadZone:kind=>kind==='aim'?settings.touch.lookDeadZone:settings.touch.moveDeadZone,getLookThreshold:()=>2,
});
const knob=(id,x,y)=>{const k=$(id).querySelector('.dfe-touch-knob');k.style.transform=`translate(${x*85}%,${y*85}%)`;};
touch.bindMove($('touch-move'),{onPosition:(x,y)=>knob('touch-move',x,y)});
touch.bindAim($('touch-look'),{onVector:(x,y)=>{touchAim={x,y};if(Math.hypot(x,y)>.08){game.player.a=Math.atan2(y,x);virtualAim={x:Math.cos(game.player.a)*160,y:Math.sin(game.player.a)*160};}},onPosition:(x,y)=>knob('touch-look',x,y)});
touch.bindLook($('touch-fire'),{fire:true});
touch.bindAction($('touch-tools'),'tools');touch.bindAction($('touch-cycle'),'reload');touch.bindAction($('touch-aim'),'stasis');

function saveSettings(){settings.bindings=input.bindings;write(SETTINGS_KEY,settings);}
function resetInput(){input.clear();touch.reset();touchActions.clear();touchMove={x:0,y:0};touchAim={x:0,y:0};touchFire=false;}
function releaseMouse(){if(document.pointerLockElement){ignoreLockLoss=true;document.exitPointerLock?.();setTimeout(()=>{ignoreLockLoss=false;},200);}}
function requestMouse(){if(settings.capture&&!touchMode&&mode==='playing'&&!modal.open&&!mapOpen){try{const promise=canvas.requestPointerLock?.();promise?.catch?.(()=>{toast('Mouse capture unavailable. Click the game to try again.');});}catch{toast('Click the game to capture the mouse.');}}}
function safeArea(){const s=getComputedStyle($('safe-area'));return {top:parseFloat(s.paddingTop)||0,right:parseFloat(s.paddingRight)||0,bottom:parseFloat(s.paddingBottom)||0,left:parseFloat(s.paddingLeft)||0};}
function applyLayout(){
  const previous=touchMode;
  touchMode=settings.touchMode==='on'||settings.touchMode==='auto'&&(matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<1100);
  document.body.classList.toggle('touch-mode',touchMode);$('touch-controls').hidden=!touchMode;
  document.documentElement.style.setProperty('--dfe-touch-opacity',settings.touch.opacity);
  const fit=fitShooterLayout({width:innerWidth,height:innerHeight,safe:safeArea(),settings:settings.touch});
  for(const [id,rect]of Object.entries(fit.controls)){const el=$('touch-'+id);if(!el)continue;Object.assign(el.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});}
  document.documentElement.style.setProperty('--touch-top',Math.max(innerHeight-fit.rightTop+14,180)+'px');
  if(previous!==touchMode)resetInput();
  if(touchMode&&document.pointerLockElement)releaseMouse();
  updateHints();
}
function resize(){resetInput();renderer.resize(innerWidth,innerHeight,Math.min(devicePixelRatio||1,2));mouse.x=clamp(mouse.x,0,innerWidth);mouse.y=clamp(mouse.y,0,innerHeight);applyLayout();}
function updateHints(){
  const hints=[['interact','INTERACT'],['stasis','STASIS'],['stomp','STOMP'],['kinesis','KINESIS'],['rotate','ROTATE'],['map','MAP']];
  $('desktop-hints').innerHTML=hints.map(([id,label])=>`<span><b>${escapeHtml(input.hint(id))}</b>${label}</span>`).join('');
  $('heal-hint').textContent=`${input.hint('heal')} · MEDKIT`;
}
function showTitle(){
  mode='title';hasStarted=false;resetInput();releaseMouse();if(modal.open)modal.close();modalKind='';mapOpen=false;
  document.body.classList.remove('playing','map-open');$('title-screen').hidden=false;$('hud').hidden=true;$('map-overlay').hidden=true;
  $('continue').hidden=!checkpoint;$('start').classList.toggle('outline',!!checkpoint);$('start').classList.toggle('primary',!checkpoint);
  $('start').innerHTML=checkpoint?'START A NEW RUN':'ENTER THE STATION <span>Chapter 01 · The Wake</span>';
  if(checkpoint)$('save-chapter').textContent='Resume your saved checkpoint';
  $('subtitle').hidden=true;$('tutorial').hidden=true;$('toast').hidden=true;menuOrigin=null;
}
function startGame(fromSave=false){
  try{
    audio.start();game=new Game({difficulty:fromSave?(checkpoint?.difficulty??'standard'):$('difficulty').value,saved:fromSave?checkpoint:null});
    renderer.game=game;renderer.camera.x=game.player.x;renderer.camera.y=game.player.y;
    hudCache={};lastObjective='';lastPhase='playing';mode='playing';hasStarted=true;resetInput();if(modal.open)modal.close();modalKind='';mapOpen=false;
    $('title-screen').hidden=true;$('hud').hidden=false;$('map-overlay').hidden=true;document.body.classList.add('playing');document.body.classList.remove('map-open');
    mouse={x:innerWidth*.65,y:innerHeight*.5};virtualAim={x:160,y:0};requestMouse();canvas.focus();
    if(!fromSave){saveCheckpoint(true);if(settings.tutorials)showTutorial(touchMode?'Move with the left stick. Aim with the right. Hold FIRE and drag to fire while adjusting your aim. Tap Actions for your other equipment.':`${input.hint('forward')}/${input.hint('left')}/${input.hint('backward')}/${input.hint('right')} to move. Mouse to aim. ${input.hint('fire')} to fire. Cut limbs to slow enemies. ${input.hint('interact')} to use doors and terminals.`,14);}
    updateHUD(true);
  }catch(error){showError(error);}
}
function saveCheckpoint(silent=false){
  if(!game?.save)return;
  try{checkpoint=game.save();if(!write(SAVE_KEY,checkpoint)){if(!silent)toast('Checkpoint could not be stored. Browser storage is unavailable.');return;}if(!silent)toast('CHECKPOINT SAVED');}catch(error){toast('Checkpoint could not be saved.');console.warn(error);}
}
function toast(text,duration=3.2){$('toast').textContent=text;$('toast').hidden=false;toastUntil=performance.now()+duration*1000;}
function subtitle(text,speaker='ORA / COMMS',duration){if(!settings.subtitles)return;$('subtitle-speaker').textContent=speaker||'SUIT SYSTEM';$('subtitle-text').textContent=text;$('subtitle').hidden=false;subtitleUntil=performance.now()+(duration??Math.max(5.5,text.length*.055))*1000;}
function showTutorial(text,duration=12){$('tutorial').querySelector('p').textContent=text;$('tutorial').hidden=false;tutorialUntil=performance.now()+duration*1000;}
function openDialog(kind,title,eyebrow='SUIT INTERFACE'){
  resetInput();releaseMouse();modalKind=kind;bindingCapture=null;pendingConflict=null;returnTo=mode==='title'?'title':'playing';
  $('modal-title').textContent=title;$('modal-eyebrow').textContent=eyebrow;$('modal-close').hidden=false;
  if(!modal.open){menuOrigin=document.activeElement;modal.showModal();}document.body.classList.remove('playing');
}
function closeDialog(resume=true){
  if(['dead','complete'].includes(modalKind))return;
  bindingCapture=null;pendingConflict=null;if(modal.open)modal.close();modalKind='';resetInput();
  if(mode==='playing'&&resume){document.body.classList.add('playing');requestMouse();canvas.focus();}else menuOrigin?.focus?.();
}
function pauseGame(){
  if(mode!=='playing')return;if(mapOpen){toggleMap();return;}if(modal.open){closeDialog();return;}
  openDialog('pause','Station link paused');
  const p=game.player;
  $('modal-body').innerHTML=`<div class="pause-grid"><button class="primary" data-pause="resume">RESUME<span>Return to Lacuna Station</span></button><button class="outline" data-pause="settings">SETTINGS & CONTROLS</button><div class="pause-subactions"><button class="outline" data-pause="guide">FIELD GUIDE</button><button class="outline" data-pause="map">STATION MAP</button></div><div class="pause-subactions"><button class="outline" data-pause="checkpoint" ${checkpoint?'':'disabled'}>RESTART CHECKPOINT</button><button class="outline" data-pause="quit">SAVE & QUIT</button></div></div><div class="pause-meta">${escapeHtml(game.objective?.title??'Reach the tram')}<br>SUIT ${Math.ceil(p.hp)}% · ${Math.floor(game.stats?.kills??0)} HOSTILES NEUTRALIZED<br>Progress and settings are saved in this browser.</div>`;
  for(const el of $('modal-body').querySelectorAll('[data-pause]'))el.addEventListener('click',()=>{const a=el.dataset.pause;if(a==='resume')closeDialog();if(a==='settings')openSettings();if(a==='guide')openGuide();if(a==='map'){closeDialog(false);toggleMap();}if(a==='checkpoint')startGame(true);if(a==='quit'){saveCheckpoint(true);showTitle();}});
}
function toggleMap(){
  if(mode!=='playing')return;resetInput();mapOpen=!mapOpen;$('map-overlay').hidden=!mapOpen;document.body.classList.toggle('map-open',mapOpen);
  if(mapOpen){releaseMouse();document.body.classList.remove('playing');$('close-map').focus();}else{document.body.classList.add('playing');requestMouse();canvas.focus();}
}
function openTools(){
  if(mode!=='playing')return;
  openDialog('tools','Equipment','QUICK ACTIONS');
  const p=game.player;
  const items=[['interact','Interact','Open / use / collect'],['stomp','Stomp','Break crates. Finish threats.'],['kinesis',p.heldProp?'Throw canister':'Kinesis','Grab and throw canisters'],['stasis','Stasis pulse','Slow nearby threats'],['heal','Use medkit',`${p.medkits} available`],['rotate','Rotate cutter',p.rotate?'Switch to cross cut':'Switch to precision cut'],['weapon1','Arc cutter','Precise dismemberment'],['weapon2','Scatter riveter','Close-range impact'],['sprintToggle','Sprint',sprintToggle?'On · tap to disable':'Off · tap to enable'],['locator','Locate objective','Show direction'],['map','Station map','Pause and inspect the deck'],['reload','Reload','Change energy cell']];
  $('modal-body').innerHTML=`<div class="equipment-grid">${items.map(([id,title,desc])=>`<button data-equipment="${id}">${escapeHtml(title)}<span>${escapeHtml(desc)}</span></button>`).join('')}</div><p class="setting-note">Actions are deliberate. Closing this panel clears old movement and firing input.</p>`;
  for(const b of $('modal-body').querySelectorAll('[data-equipment]'))b.addEventListener('click',()=>{const a=b.dataset.equipment;closeDialog(false);if(a==='sprintToggle'){sprintToggle=!sprintToggle;toast(sprintToggle?'SPRINT ENABLED':'SPRINT DISABLED');}else if(a==='map')toggleMap();else if(a==='locator'){locatorUntil=performance.now()+7000;toast(game.objective?.title??'Reach the tram');}else game.action(a);if(!mapOpen){document.body.classList.add('playing');requestMouse();canvas.focus();}});
}
function openGuide(){
  openDialog('guide','Know what survives','FIELD GUIDE / READ BEFORE ENTRY');
  const control=touchMode?'Use Actions to rotate the cutter.':`Press ${input.hint('rotate')} to rotate the cutter.`;
  const parts=[['01','Cut the limbs','A torso can absorb several shots. Aim for the pale limbs: sever legs to slow the creature and blade arms to weaken its attack. '+control],['02','Create distance',`Stasis slows nearby threats. ${touchMode?'Use the Stasis button':input.hint('stasis')+' releases a pulse'}. It recharges slowly. Sprint only when you need space.`],['03','Use the station',`Kinesis grabs a canister in front of you, then throws it on a second press. ${touchMode?'Find it in Actions.':input.hint('kinesis')+' grabs / throws.'} Explosive canisters can clear a dangerous room.`],['04','Check the remains',`Stomp breaks supply crates and hurts nearby enemies. ${touchMode?'Use Actions / Stomp.':input.hint('stomp')+' stomps.'} Supplies and recovered equipment matter.`],['05','Follow the power','Restore the reactor, retrieve transit authorization, then reach the tram. Explore the service and cargo areas for more supplies and the scatter riveter.'],['06','Stay alive','Medkits are limited. Use one deliberately when you are hurt. Checkpoints save major progress; you can also Save & Quit from Pause. Saves belong to this browser.']];
  $('modal-body').innerHTML=`<p class="lead">You are Mara Venn, a salvage technician. Your suit can keep you alive. The station won’t.</p><div class="guide-grid">${parts.map(([n,title,text])=>`<article><span class="guide-number">${n}</span><h3>${title}</h3><p>${escapeHtml(text)}</p></article>`).join('')}</div><p class="setting-note">Desktop: the mouse stays inside the game by default. Escape always releases browser capture. All game actions can be rebound in Settings. Mobile: move with the left stick, aim with the right, or hold FIRE and drag to aim while shooting.</p>`;
}
function rangeRow(id,label,value,min,max,step,format='percent'){
  const display=format==='percent'?Math.round(value*100)+'%':format==='integer'?Math.round(value):Number(value).toFixed(2);
  return `<div class="setting-row"><label for="setting-${id}">${label}</label><input id="setting-${id}" data-setting="${id}" data-format="${format}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output for="setting-${id}">${display}</output></div>`;
}
const toggleRow=(id,label,value)=>`<label class="toggle-row" for="setting-${id}"><span>${label}</span><input id="setting-${id}" data-setting="${id}" type="checkbox" ${value?'checked':''}></label>`;
function openSettings(tab=settingsTab){
  openDialog('settings','Settings & controls');settingsTab=tab;renderSettings();
}
function renderSettings(){
  bindingCapture=null;pendingConflict=null;
  let content='';
  if(settingsTab==='display')content=`<h3>Visibility & motion</h3>${rangeRow('brightness','Scene brightness',settings.brightness,.65,1.75,.05)}${rangeRow('zoom','Camera zoom',settings.zoom,.65,1.5,.05)}${rangeRow('shake','Camera shake',settings.shake,0,1,.05)}${rangeRow('particles','Effect density',settings.particles,0,1,.1)}${toggleRow('highContrast','High-contrast character outlines',settings.highContrast)}${toggleRow('reducedMotion','Reduce camera motion & flashes',settings.reducedMotion)}<h3>Help & presentation</h3>${toggleRow('subtitles','Comms subtitles',settings.subtitles)}${toggleRow('tutorials','First-run control hints',settings.tutorials)}${toggleRow('showPerformance','Show performance readout',settings.showPerformance)}<p class="setting-note">Darkness is part of the station. Raise brightness until you can read the floor and the shapes of nearby limbs.</p><button class="outline" id="settings-fullscreen">TOGGLE FULLSCREEN</button>`;
  if(settingsTab==='audio')content=`<h3>Station audio</h3>${rangeRow('volume','Master volume',settings.volume,0,1,.01)}${toggleRow('muted','Mute all audio',settings.muted)}<p class="setting-note">Headphones help locate creatures and impacts. The soundscape uses gradual tension changes, distant machinery, and room reflections.</p><button class="outline" id="audio-test">TEST CUTTER SOUND</button>`;
  if(settingsTab==='keyboard')content=`<h3>Mouse & keyboard</h3>${toggleRow('capture','Keep mouse inside the game',settings.capture)}${rangeRow('sensitivity','Captured mouse sensitivity',settings.sensitivity,.25,2,.05)}<p class="setting-note">Select either slot, then press a key, mouse button, or scroll direction. Conflicts are shown before changing a binding. Delete or Backspace clears a selected slot. Escape cancels rebinding and always releases browser mouse capture.</p><div id="binding-prompt"></div><div id="bindings">${ACTIONS.map((a,i)=>`${i===0||a.group!==ACTIONS[i-1].group?`<h4 class="bind-group">${a.group}</h4>`:''}<div class="bind-row"><span>${a.label}</span>${input.bindings[a.id].map((code,slot)=>`<button class="bind-key" data-bind="${a.id}" data-slot="${slot}" aria-label="Rebind ${a.label}, ${slot===0?'primary':'secondary'}: ${keyLabel(code)}">${escapeHtml(keyLabel(code))}</button>`).join('')}</div>`).join('')}</div><div class="settings-footer"><span>All actions · two slots each</span><button class="outline" id="reset-bindings">RESET BINDINGS</button></div>`;
  if(settingsTab==='touch')content=`<h3>Touch controls</h3><div class="setting-row"><label for="touch-mode">Show controls</label><select id="touch-mode"><option value="auto" ${settings.touchMode==='auto'?'selected':''}>Automatic</option><option value="on" ${settings.touchMode==='on'?'selected':''}>Always</option><option value="off" ${settings.touchMode==='off'?'selected':''}>Never</option></select><span></span></div><div class="touch-preview"><div class="preview-stick preview-move"><em></em><span>MOVE</span></div><div class="preview-fire">FIRE</div><div class="preview-stick preview-look"><em></em><span>AIM</span></div></div>${rangeRow('touch.opacity','Control opacity',settings.touch.opacity,.1,1,.01)}${rangeRow('touch.moveSize','Movement stick size',settings.touch.moveSize,84,160,2,'integer')}${rangeRow('touch.lookSize','Aiming stick size',settings.touch.lookSize,84,168,2,'integer')}${rangeRow('touch.buttonSize','Action button size',settings.touch.buttonSize,44,80,2,'integer')}${rangeRow('touch.rightInset','Distance from edge',settings.touch.rightInset,0,64,2,'integer')}${rangeRow('touch.rightLift','Vertical lift',settings.touch.rightLift,8,120,2,'integer')}${rangeRow('touch.moveDeadZone','Movement dead zone',settings.touch.moveDeadZone,.04,.4,.01)}${rangeRow('touch.lookDeadZone','Aim dead zone',settings.touch.lookDeadZone,.04,.4,.01)}${rangeRow('touch.touchSensitivity','Fire-drag sensitivity',settings.touch.touchSensitivity,.2,2,.05)}<p class="setting-note">Left stick moves. Right stick aims. Hold FIRE and drag to shoot while adjusting aim. The whole control fades at the chosen opacity. Sizes automatically fit the screen; your preferred values stay saved.</p><div class="settings-footer"><span>DFE two-stick controls</span><button class="outline" id="reset-touch">RESET TOUCH</button></div>`;
  $('modal-body').innerHTML=`<nav class="tabbar" aria-label="Settings sections">${[['display','Display'],['audio','Audio'],['keyboard','Bindings'],['touch','Touch controls']].map(([id,label])=>`<button data-tab="${id}" class="${settingsTab===id?'active':''}">${label}</button>`).join('')}</nav><section class="settings-section">${content}</section><p class="setting-note">Changes apply immediately and save automatically.</p>`;
  for(const b of $('modal-body').querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{settingsTab=b.dataset.tab;renderSettings();});
  for(const el of $('modal-body').querySelectorAll('[data-setting]'))el.addEventListener('input',()=>{
    resetInput();const id=el.dataset.setting;const value=el.type==='checkbox'?el.checked:Number(el.value);
    if(id.startsWith('touch.'))settings.touch[id.split('.')[1]]=value;else settings[id]=value;
    const output=el.nextElementSibling;if(output?.tagName==='OUTPUT')output.textContent=el.dataset.format==='percent'?Math.round(value*100)+'%':el.dataset.format==='integer'?Math.round(value):Number(value).toFixed(2);
    audio.setVolume(settings.volume);audio.setEnabled(!settings.muted);if(id==='muted'&&!settings.muted)audio.start();
    if(!settings.subtitles)$('subtitle').hidden=true;if(!settings.tutorials)$('tutorial').hidden=true;
    applyLayout();updateTouchPreview();saveSettings();
  });
  $('touch-mode')?.addEventListener('change',e=>{settings.touchMode=e.target.value;resetInput();applyLayout();saveSettings();});
  $('reset-touch')?.addEventListener('click',()=>{settings.touch=normalizeTouchSettings({});saveSettings();applyLayout();renderSettings();});
  $('reset-bindings')?.addEventListener('click',()=>{input.bindings=normalizeBindings();saveSettings();updateHints();renderSettings();});
  $('settings-fullscreen')?.addEventListener('click',toggleFullscreen);
  $('audio-test')?.addEventListener('click',()=>{audioPreviewUntil=performance.now()+2200;audio.update(0,{paused:false,player:game.player});audio.start().then(()=>audio.play('cutter',game.player.x,game.player.y));});
  for(const b of $('modal-body').querySelectorAll('[data-bind]'))b.addEventListener('click',()=>beginBind(b.dataset.bind,Number(b.dataset.slot)));
  updateTouchPreview();
}
function updateTouchPreview(){const preview=$('modal-body').querySelector('.touch-preview');if(!preview)return;preview.style.setProperty('--preview-opacity',settings.touch.opacity);preview.querySelectorAll('.preview-stick,.preview-fire').forEach(el=>el.style.opacity=settings.touch.opacity);const move=preview.querySelector('.preview-move'),look=preview.querySelector('.preview-look');const m=clamp(settings.touch.moveSize*.65,55,104),l=clamp(settings.touch.lookSize*.65,55,109);move.style.width=move.style.height=m+'px';look.style.width=look.style.height=l+'px';move.querySelector('em').style.width=move.querySelector('em').style.height=settings.touch.moveDeadZone*100+'%';look.querySelector('em').style.width=look.querySelector('em').style.height=settings.touch.lookDeadZone*100+'%';}
function beginBind(id,slot){
  resetInput();bindingCapture={id,slot};pendingConflict=null;
  for(const b of $('modal-body').querySelectorAll('[data-bind]'))b.classList.toggle('waiting',b.dataset.bind===id&&Number(b.dataset.slot)===slot);
  $('binding-prompt').className='binding-prompt';$('binding-prompt').textContent=`Binding ${ACTIONS.find(a=>a.id===id).label}. Press a key, mouse button, or scroll. Escape cancels.`;
}
function bindCode(code){
  if(!bindingCapture)return;
  if(code==='Escape'){bindingCapture=null;renderSettings();return;}
  const {id,slot}=bindingCapture;if(code==='Backspace'||code==='Delete')code=null;
  if(!isValidBinding(code,id)){$('binding-prompt').textContent=String(code).startsWith('Wheel')?'This action must be held. Choose a key or mouse button; scroll directions work with single-press actions.':'This input is not available. Choose another key or mouse button. Escape cancels.';return;}
  const conflicts=code?input.conflicts(code,id,slot):[];
  if(conflicts.length){
    pendingConflict={id,slot,code,conflicts};bindingCapture=null;
    $('binding-prompt').innerHTML=`${escapeHtml(keyLabel(code))} is assigned to ${escapeHtml(conflicts.map(c=>c.label).join(', '))}. Move it to ${escapeHtml(ACTIONS.find(a=>a.id===id).label)}?<br><button id="confirm-bind">MOVE BINDING</button><button id="cancel-bind">CANCEL</button>`;
    $('confirm-bind').addEventListener('click',()=>{const c=pendingConflict;if(!c)return;for(const f of c.conflicts)input.bindings[f.id][f.slot]=null;input.bindings[c.id][c.slot]=c.code;saveSettings();updateHints();renderSettings();});
    $('cancel-bind').addEventListener('click',renderSettings);return;
  }
  input.bindings[id][slot]=code;saveSettings();updateHints();renderSettings();
}
function finishGame(dead=false){
  resetInput();releaseMouse();mode=dead?'dead':'complete';$('tutorial').hidden=true;$('subtitle').hidden=true;
  openDialog(dead?'dead':'complete',dead?'Signal lost.':'You made the tram.',dead?'SUIT INTEGRITY FAILURE':'CHAPTER 01 / COMPLETE');$('modal-close').hidden=true;
  const stats=game.stats??{},seconds=Math.floor(stats.time??game.time??0);const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  $('modal-body').innerHTML=`<p class="lead">${dead?'Your last checkpoint is still here. Use the cutter on limbs, keep your distance, and use stasis before you get surrounded.':'Lacuna falls away into the dark. The receiver is still open. Something on the other end is breathing.'}</p><div class="run-stats"><div><strong>${time}</strong><span>TIME ON STATION</span></div><div><strong>${stats.severed??0}</strong><span>LIMBS SEVERED</span></div><div><strong>${stats.kills??0}</strong><span>HOSTILES STOPPED</span></div></div><div class="pause-grid">${dead?'<button class="primary" id="restart-checkpoint">RESTART CHECKPOINT<span>Fresh attempt. Same objective.</span></button>':'<button class="primary" id="replay">PLAY AGAIN<span>Try another difficulty or explore the side rooms.</span></button>'}<button class="outline" id="end-title">RETURN TO TITLE</button></div>`;
  $('restart-checkpoint')?.addEventListener('click',()=>startGame(true));$('replay')?.addEventListener('click',()=>startGame(false));$('end-title').addEventListener('click',showTitle);
  if(!dead){checkpoint=null;try{localStorage.removeItem(SAVE_KEY);}catch{}}
}
function toggleFullscreen(){if(document.fullscreenElement)document.exitFullscreen?.().catch?.(()=>{});else document.documentElement.requestFullscreen?.().catch?.(()=>toast('Fullscreen is unavailable in this browser.'));}
function doInterfaceActions(actions){
  for(const action of ['pause','map','tools','locator','zoomIn','zoomOut','fullscreen'])if(actions.has(action)){
    actions.delete(action);
    if(action==='pause')pauseGame();if(action==='map'&&!modal.open)toggleMap();if(action==='tools'&&!modal.open&&!mapOpen)openTools();
    if(action==='locator'){locatorUntil=performance.now()+6500;toast(game.objective?.title??'Reach the tram');}
    if(action==='zoomIn'||action==='zoomOut'){settings.zoom=clamp(settings.zoom+(action==='zoomIn'?.05:-.05),.65,1.5);saveSettings();}
    if(action==='fullscreen')toggleFullscreen();
  }
}
function setText(id,text){text=String(text);if(hudCache[id]!==text){$(id).textContent=text;hudCache[id]=text;}}
function updateHUD(force=false){
  const p=game.player;if(!p)return;
  const room=game.rooms.find(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);
  setText('room-name',room?.name?.toUpperCase()??'SERVICE CORRIDOR');
  setText('objective-title',game.objective?.title??'Reach the tram');setText('objective-detail',game.objective?.detail??'');
  setText('health-value',Math.max(0,Math.ceil(p.hp)));$('health-bar').style.width=clamp(p.hp/(p.maxHp||100)*100,0,100)+'%';
  setText('stasis-value',Math.floor(p.stasis??0));$('stasis-bar').style.width=clamp((p.stasis??0)/(p.maxStasis||100)*100,0,100)+'%';
  setText('medkits',p.medkits??0);setText('weapon-slot',String(p.weapon+1).padStart(2,'0'));setText('weapon-name',WEAPONS[p.weapon]?.name?.toUpperCase()??'ARC CUTTER');
  setText('ammo',String(p.ammo[p.weapon]??0).padStart(2,'0'));setText('reserve',String(p.reserve[p.weapon]??0).padStart(2,'0'));
  const status=p.reloading>0?'RELOADING':p.weapon===0?(p.rotate?'PRECISION CUT':'CROSS CUT'):'SCATTER SHOT';
  $('weapon-status').innerHTML=`${status}<span>${escapeHtml(input.hint('reload'))} · RELOAD</span>`;
  $('reload-progress').style.width=p.reloading>0?(1-clamp(p.reloading/(p.reloadDuration??WEAPONS[p.weapon]?.reload??1.7),0,1))*100+'%':'0%';
  document.body.classList.toggle('low-health',p.hp<30);
  const near=game.nearby;
  $('context-prompt').hidden=!near;
  if(near){setText('context-key',input.hint(near.action||'interact'));setText('context-text',near.text);const at=renderer.worldToScreen(p.x,p.y);$('context-prompt').style.left=clamp(at.x,100,innerWidth-100)+'px';$('context-prompt').style.top=clamp(at.y+60,160,innerHeight-(touchMode?220:110))+'px';}
  const objectiveKey=String(game.objective?.title??'').replace(/\d+s/g,'COUNTDOWN');
  if(lastObjective&&lastObjective!==objectiveKey)toast('OBJECTIVE UPDATED\n'+game.objective.title,4);
  lastObjective=objectiveKey;
}
function consumeEvents(){
  const events=game.events.splice(0);
  for(const e of events){
    if(e.type==='sound')audio.play(e.name,e.x??game.player.x,e.y??game.player.y);
    if(e.type==='message')subtitle(e.text,e.speaker,e.duration);
    if(e.type==='toast')toast(e.text);
    if(e.type==='pickup')toast(e.text,2.3);
    if(e.type==='checkpoint')saveCheckpoint();
    if(e.type==='death'||e.type==='complete'){lastPhase=game.phase;finishGame(e.type==='death');}
  }
}
function frame(now){
  if(fatal)return;
  try{
    const elapsed=Math.min(.25,Math.max(.001,(now-lastTime)/1000)),dt=Math.min(.05,elapsed);lastTime=now;uiTime+=elapsed;perfFrames++;
    if(now-perfStamp>1500){$('performance').textContent=`${Math.round(perfFrames*1000/(now-perfStamp))} FPS · ${canvas.width} × ${canvas.height} · Canvas 2D · ${(renderer.stats?.avgFrameMs??0).toFixed(1)}ms draw`;$('performance').hidden=!settings.showPerformance;if(settings.showPerformance)console.debug('HOLLOW render timing',JSON.stringify(renderer.stats??{}));perfStamp=now;perfFrames=0;}
    if(mode==='playing'){
      const actions=input.consume();for(const a of touchActions)actions.add(a);touchActions.clear();doInterfaceActions(actions);
      if(!modal.open&&!mapOpen){
        let mx=(input.held('right')?1:0)-(input.held('left')?1:0)+touchMove.x,my=(input.held('backward')?1:0)-(input.held('forward')?1:0)+touchMove.y;
        const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}
        let angle=game.player.a;
        if(!touchMode){const point=renderer.screenToWorld(mouse.x,mouse.y);angle=Math.atan2(point.y-game.player.y,point.x-game.player.x);}
        else if(Math.hypot(touchAim.x,touchAim.y)>.08)angle=Math.atan2(touchAim.y,touchAim.x);
        const steps=Math.max(1,Math.ceil(elapsed/(1/60))),step=elapsed/steps;
        const controls={moveX:mx,moveY:my,aimAngle:angle,fire:input.held('fire')||touchFire,sprint:input.held('sprint')||sprintToggle,actions};
        for(let i=0;i<steps&&game.phase==='playing';i++){game.update(step,controls);if(i===0)controls.actions=new Set();}
        consumeEvents();
        if(game.phase!=='playing'&&lastPhase!==game.phase){lastPhase=game.phase;finishGame(game.phase==='dead');}
      }
    }
    const danger=game.danger??0;
    const ending=mode==='dead'||mode==='complete';
    audio.update(dt,{danger,health:game.player.hp/(game.player.maxHp||100),power:game.power,paused:document.hidden||(now>audioPreviewUntil&&(mode==='title'||(!ending&&(modal.open||mapOpen)))),player:game.player});
    if(touchMode){const p=renderer.worldToScreen(game.player.x,game.player.y),range=clamp(Math.hypot(virtualAim.x,virtualAim.y),80,Math.min(innerWidth,innerHeight)*.38);mouse={x:p.x+Math.cos(game.player.a)*range,y:p.y+Math.sin(game.player.a)*range};}
    renderer.render(game,dt,{menu:mode==='title',map:mapOpen,aim:mouse,pointerLocked:!!document.pointerLockElement,locator:now<locatorUntil,paused:modal.open,minimap:$('tutorial').hidden&&!touchMode,mapChrome:false});
    if(mode==='playing'&&uiTime>.08){updateHUD();uiTime=0;}
    if(now>toastUntil)$('toast').hidden=true;if(now>subtitleUntil)$('subtitle').hidden=true;if(now>tutorialUntil)$('tutorial').hidden=true;
    frameId=requestAnimationFrame(frame);
  }catch(error){showError(error);}
}
function showError(error){fatal=true;cancelAnimationFrame(frameId);resetInput();releaseMouse();console.error(error);$('loading').hidden=true;$('error-screen').hidden=false;$('error-detail').textContent=error?.message??String(error);}

document.addEventListener('keydown',e=>{
  if(bindingCapture){e.preventDefault();e.stopPropagation();bindCode(e.code);return;}
  if(e.repeat)return;
  if(modal.open){if(e.code==='Escape'||input.bindings.pause.includes(e.code)){e.preventDefault();closeDialog();}return;}
  if(mode!=='playing')return;
  if(e.metaKey||((e.ctrlKey||e.altKey)&&!/^(Control|Alt)(Left|Right)$/.test(e.code)))return;
  if(e.code==='Escape'&&mapOpen){e.preventDefault();toggleMap();return;}
  if(e.code==='Escape'&&!input.bindings.pause.includes('Escape')){e.preventDefault();pauseGame();return;}
  const matches=ACTIONS.filter(a=>input.bindings[a.id].includes(e.code));if(matches.length){e.preventDefault();input.down(e.code);}
});
document.addEventListener('keyup',e=>input.up(e.code));
document.addEventListener('pointerdown',e=>{
  if(bindingCapture&&e.pointerType!=='touch'){e.preventDefault();bindCode('Mouse'+e.button);return;}
  if(e.target!==canvas||e.pointerType==='touch'||mode!=='playing'||modal.open||mapOpen)return;
  e.preventDefault();audio.start();if(settings.capture&&!document.pointerLockElement)requestMouse();input.down('Mouse'+e.button);
});
document.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')input.up('Mouse'+e.button);});
document.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')input.up('Mouse'+e.button);});
document.addEventListener('mousemove',e=>{
  if(mode!=='playing'||modal.open||mapOpen||touchMode)return;
  if(document.pointerLockElement===canvas){mouse.x=clamp(mouse.x+e.movementX*settings.sensitivity,10,innerWidth-10);mouse.y=clamp(mouse.y+e.movementY*settings.sensitivity,10,innerHeight-10);}
  else{mouse.x=e.clientX;mouse.y=e.clientY;}
});
document.addEventListener('wheel',e=>{
  if(bindingCapture){e.preventDefault();bindCode(e.deltaY<0?'WheelUp':'WheelDown');return;}
  if(mode!=='playing'||modal.open||mapOpen)return;e.preventDefault();const code=e.deltaY<0?'WheelUp':'WheelDown';input.down(code);input.up(code);
},{passive:false});
document.addEventListener('contextmenu',e=>{if(e.target===canvas||bindingCapture){e.preventDefault();}});
document.addEventListener('pointerlockchange',()=>{
  resetInput();if(document.pointerLockElement&&(modal.open||mapOpen||mode!=='playing')){releaseMouse();return;}if(!document.pointerLockElement&&!ignoreLockLoss&&mode==='playing'&&!modal.open&&!mapOpen&&settings.capture&&!touchMode)pauseGame();
});
document.addEventListener('pointerlockerror',()=>{resetInput();});
window.addEventListener('blur',()=>{resetInput();if(mode==='playing'&&!modal.open&&!mapOpen)pauseGame();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(mode==='playing'&&!modal.open&&!mapOpen)pauseGame();}});
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',()=>{resetInput();setTimeout(resize,120);});
window.addEventListener('error',e=>{if(e.error)showError(e.error);});
window.addEventListener('unhandledrejection',e=>{console.warn('Background operation did not finish',e.reason);});
modal.addEventListener('cancel',e=>{e.preventDefault();if(bindingCapture){bindingCapture=null;renderSettings();}else closeDialog();});
$('modal-close').addEventListener('click',()=>closeDialog());
$('start').addEventListener('click',()=>{
  if(checkpoint){openDialog('new','Start a new run?','EXISTING CHECKPOINT');$('modal-body').innerHTML='<p>Your current checkpoint will be replaced. Your settings stay saved.</p><div class="pause-subactions"><button class="outline" id="cancel-new">KEEP CHECKPOINT</button><button class="primary" id="confirm-new">START NEW RUN</button></div>';$('cancel-new').onclick=()=>closeDialog();$('confirm-new').onclick=()=>startGame(false);}else startGame(false);
});
$('continue').addEventListener('click',()=>startGame(true));$('title-settings').addEventListener('click',()=>openSettings());$('title-guide').addEventListener('click',openGuide);
$('pause-button').addEventListener('click',pauseGame);$('map-button').addEventListener('click',toggleMap);$('close-map').addEventListener('click',toggleMap);
$('tutorial').querySelector('button').addEventListener('click',()=>{$('tutorial').hidden=true;tutorialUntil=0;});
$('context-prompt').addEventListener('click',()=>{if(mode==='playing'&&!modal.open)touchActions.add(game.nearby?.action||'interact');});
$('error-reload').addEventListener('click',()=>location.reload());
$('difficulty').addEventListener('change',()=>{$('difficulty-note').textContent=({story:'More supplies. Less pressure.',standard:'Every shot matters.',nightmare:'The station is unforgiving.'})[$('difficulty').value];});

// Read-only diagnostics. No game-state mutations or hidden input aliases.
Object.defineProperty(window,'HollowReach',{value:Object.freeze({version:'0.1.1',get phase(){return mode;},get summary(){return{phase:game.phase,objective:game.objective?.title,health:game.player.hp,position:{x:game.player.x,y:game.player.y},touch:touch.snapshot,map:mapOpen,modal:modalKind,errors:fatal};}})});
resize();showTitle();$('loading').hidden=true;lastTime=performance.now();frameId=requestAnimationFrame(frame);
