import {Game,WEAPONS} from './world.js?v=0.3.0';
import {Renderer} from './render.js?v=0.3.0';
import {Soundscape} from './audio.js?v=0.3.0';
import {ACTIONS,ActionInput,normalizeBindings,keyLabel,isValidBinding} from './input.js?v=0.3.0';
import {canSeePoint} from './visibility.js?v=0.3.0';
import {TouchController} from './dfe-controls/input.mjs';
import {fitShooterLayout} from './dfe-controls/layout.mjs';
import {SETTINGS_TABS,SETTINGS_FIELDS,normalizeSettings,resetSettingsSection} from './settings.js?v=0.3.0';
import {renderPreferences,mountPreferenceNavigation,normalizePreference,preferenceValueLabel,setPreference} from './dfe-ui/preferences.mjs?v=0.3.0';
import {frameStepPlan} from './frame-timing.js?v=0.3.0';

const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const SETTINGS_KEY='dfe.hollow-reach.settings.v1',SAVE_KEY='dfe.hollow-reach.checkpoint.v1';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stored=read(SETTINGS_KEY,{});
const settings=normalizeSettings(stored,{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
let checkpoint=read(SAVE_KEY,null);
if(!checkpoint||typeof checkpoint!=='object'||!checkpoint.player)checkpoint=null;
const input=new ActionInput(settings.bindings);
const audio=new Soundscape();audio.setVolume(settings.volume);audio.setEnabled(!settings.muted);audio.configure?.(settings);
let game=new Game({difficulty:'standard'});
let renderer=new Renderer($('game'),game,settings);
let mode='title',modalKind='',returnTo='title',settingsTab='display',bindingCapture=null,pendingConflict=null;
let mapOpen=false,touchMode=false,lastTime=performance.now(),frameId=0,uiTime=0,toastUntil=0,tutorialUntil=0,locatorUntil=0;
let subtitleQueue=[],subtitleRemaining=0,subtitleCurrent=null;
let mouse={x:innerWidth*.66,y:innerHeight*.5},touchMove={x:0,y:0},touchAim={x:0,y:0},touchFire=false,touchActions=new Set(),sprintToggle=false;
let virtualAim={x:160,y:0},fatal=false,hasStarted=false,ignoreLockLoss=false,menuOrigin=null;
let lastObjective='',lastPhase='playing',hudCache={},perfStamp=performance.now(),perfFrames=0,audioPreviewUntil=0,soundCaptionUntil=0,lastCaption='';
let lastRenderTime=0,renderDirty=true;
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

function saveSettings(){settings.bindings=input.bindings;return write(SETTINGS_KEY,settings);}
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
function resize(){renderDirty=true;resetInput();renderer.resize(innerWidth,innerHeight,Math.min(devicePixelRatio||1,2));mouse.x=clamp(mouse.x,0,innerWidth);mouse.y=clamp(mouse.y,0,innerHeight);applyLayout();}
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
  clearSubtitles();$('tutorial').hidden=true;$('toast').hidden=true;menuOrigin=null;
}
function startGame(fromSave=false){
  try{
    audio.start();game=new Game({difficulty:fromSave?(checkpoint?.difficulty??'standard'):$('difficulty').value,saved:fromSave?checkpoint:null});
    renderer.game=game;renderer.camera.x=game.player.x;renderer.camera.y=game.player.y;
    hudCache={};lastObjective='';lastPhase='playing';mode='playing';hasStarted=true;clearSubtitles();lastCaption='';soundCaptionUntil=0;$('sound-caption').hidden=true;resetInput();if(modal.open)modal.close();modalKind='';mapOpen=false;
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
function clearSubtitles(){subtitleQueue=[];subtitleCurrent=null;subtitleRemaining=0;$('subtitle').hidden=true;}
function showSubtitle(item){subtitleCurrent=item;subtitleRemaining=item.duration;$('subtitle-speaker').textContent=item.speaker;$('subtitle-text').textContent=item.text;$('subtitle').hidden=false;}
function subtitle(text,speaker='ORA / COMMS',duration,priority='normal'){
  if(!settings.subtitles||!text)return;
  if(subtitleCurrent?.text===text||subtitleQueue.some(item=>item.text===text))return;
  const item={text,speaker:speaker||'SUIT SYSTEM',duration:clamp(duration??Math.max(5.5,text.length*.055),3,14)};
  // An urgent suit warning interrupts radio chatter; normal transmissions retain their order.
  if(priority==='urgent'||/integrity critical|weapon empty|no reserve ammunition|breaker.*cycl|lights.*fail/i.test(text)){showSubtitle(item);return;}
  if(subtitleCurrent){subtitleQueue.push(item);if(subtitleQueue.length>6)subtitleQueue.shift();}else showSubtitle(item);
}
function advanceSubtitles(dt){
  if(!settings.subtitles){clearSubtitles();return;}
  if(mode!=='playing'||modal.open||mapOpen)return;
  subtitleRemaining-=dt;
  if(subtitleRemaining<=0){if(subtitleQueue.length)showSubtitle(subtitleQueue.shift());else{subtitleCurrent=null;$('subtitle').hidden=true;}}
}
function showTutorial(text,duration=12){$('tutorial').querySelector('p').textContent=text;$('tutorial').hidden=false;tutorialUntil=performance.now()+duration*1000;}
function openDialog(kind,title,eyebrow='SUIT INTERFACE'){
  resetInput();releaseMouse();renderDirty=true;modal.classList.toggle('settings-dialog',kind==='settings');modalKind=kind;bindingCapture=null;pendingConflict=null;returnTo=mode==='title'?'title':'playing';
  $('modal-title').textContent=title;$('modal-eyebrow').textContent=eyebrow;$('modal-close').hidden=false;
  if(!modal.open){menuOrigin=document.activeElement;modal.showModal();}document.body.classList.remove('playing');
}
function closeDialog(resume=true){
  if(['dead','complete'].includes(modalKind))return;
  bindingCapture=null;pendingConflict=null;if(modal.open)modal.close();modalKind='';renderDirty=true;resetInput();
  if(mode==='playing'&&resume){document.body.classList.add('playing');requestMouse();canvas.focus();}else menuOrigin?.focus?.();
}
function pauseGame(){
  if(mode!=='playing')return;if(mapOpen){toggleMap();return;}if(modal.open){closeDialog();return;}
  openDialog('pause','Station link paused');
  const p=game.player;
  $('modal-body').innerHTML=`<div class="pause-grid"><button class="primary" data-pause="resume">RESUME<span>Return to Lacuna Station</span></button><button class="outline" data-pause="settings">SETTINGS & CONTROLS</button><button class="outline" data-pause="journal">STATION JOURNAL · ${escapeHtml(input.hint('journal'))}</button><div class="pause-subactions"><button class="outline" data-pause="guide">FIELD GUIDE</button><button class="outline" data-pause="map">STATION MAP</button></div><div class="pause-subactions"><button class="outline" data-pause="checkpoint" ${checkpoint?'':'disabled'}>RESTART CHECKPOINT</button><button class="outline" data-pause="quit">SAVE & QUIT</button></div></div><div class="pause-meta">${escapeHtml(game.objective?.title??'Reach the tram')}<br>SUIT ${Math.ceil(p.hp)} / ${Math.ceil(p.maxHp)} · ${Math.floor(game.stats?.kills??0)} HOSTILES NEUTRALIZED<br>Progress and settings are saved in this browser.</div>`;
  for(const el of $('modal-body').querySelectorAll('[data-pause]'))el.addEventListener('click',()=>{const a=el.dataset.pause;if(a==='resume')closeDialog();if(a==='settings')openSettings();if(a==='guide')openGuide();if(a==='journal')openJournal();if(a==='map'){closeDialog(false);toggleMap();}if(a==='checkpoint')startGame(true);if(a==='quit'){saveCheckpoint(true);showTitle();}});
}
function toggleMap(){
  if(mode!=='playing')return;resetInput();mapOpen=!mapOpen;$('map-overlay').hidden=!mapOpen;document.body.classList.toggle('map-open',mapOpen);
  if(mapOpen){releaseMouse();document.body.classList.remove('playing');$('close-map').focus();}else{document.body.classList.add('playing');requestMouse();canvas.focus();}
}
function openTools(){
  if(mode!=='playing')return;
  openDialog('tools','Equipment','QUICK ACTIONS');
  const p=game.player;
  const items=[['interact','Interact','Open / use / collect'],['stomp','Stomp','Break crates. Finish threats.'],['kinesis',p.heldProp?'Throw canister':'Kinesis','Grab and throw canisters'],['stasis','Stasis pulse','Slow nearby threats'],['heal','Use medkit',`${p.medkits} available`],['rotate','Rotate cutter',p.rotate?'Switch to cross cut':'Switch to precision cut'],['weapon1','Arc cutter','Precise dismemberment'],['weapon2','Scatter riveter','Close-range impact'],['sprintToggle','Sprint',sprintToggle?'On · tap to disable':'Off · tap to enable'],['locator','Locate objective','Show direction'],['map','Station map','Pause and inspect the deck'],['reload','Reload','Change energy cell'],['journal','Station journal','Objectives, records and radio history']];
  $('modal-body').innerHTML=`<div class="equipment-grid">${items.map(([id,title,desc])=>`<button data-equipment="${id}">${escapeHtml(title)}<span>${escapeHtml(desc)}</span></button>`).join('')}</div><p class="setting-note">Actions are deliberate. Closing this panel clears old movement and firing input.</p>`;
  for(const b of $('modal-body').querySelectorAll('[data-equipment]'))b.addEventListener('click',()=>{const a=b.dataset.equipment;closeDialog(false);if(a==='sprintToggle'){sprintToggle=!sprintToggle;toast(sprintToggle?'SPRINT ENABLED':'SPRINT DISABLED');}else if(a==='map')toggleMap();else if(a==='journal')openJournal();else if(a==='locator'){locatorUntil=performance.now()+7000;toast(game.objective?.title??'Reach the tram');}else game.action(a);if(!mapOpen&&!modal.open){document.body.classList.add('playing');requestMouse();canvas.focus();}});
}
function openJournal(tab='objectives'){
  openDialog('journal','Station journal','MARA VENN / SUIT ARCHIVE');
  const logs=game.logs.filter(log=>log.found),comms=game.commsLog??[];
  const tabs=[['objectives','Objectives'],['logs',`Records · ${logs.length}`],['comms','Radio history']];
  const objective=game.objective,side=game.sideObjective;
  const card=(label,title,detail,complete=false)=>`<article class="journal-objective ${complete?'is-complete':''}"><span class="journal-label">${escapeHtml(label)}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(detail)}</p></article>`;
  let content='';
  if(tab==='objectives')content=card('EVACUATION',objective.title,objective.detail)+(side?card(side.complete?'OPTIONAL / COMPLETE':'OPTIONAL / CREW SIGNAL',side.title,side.detail,side.complete):'')+'<p class="setting-note">The locator follows your evacuation route. Optional rooms can change what you leave behind.</p>';
  if(tab==='logs')content=logs.length?`<div class="journal-records">${logs.map(log=>`<details><summary>${escapeHtml(log.title)}</summary><p>${escapeHtml(log.text)}</p></details>`).join('')}</div>`:'<p class="journal-empty">No records recovered yet. Look for terminals in the rooms you explore. Read records stay here for the rest of your run.</p>';
  if(tab==='comms')content=comms.length?`<ol class="comms-history">${comms.slice().reverse().map(entry=>{const seconds=Math.floor(entry.time??0);return `<li><div><span>${escapeHtml(entry.speaker??'SUIT')}</span><time>${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}</time></div><p>${escapeHtml(entry.text)}</p></li>`;}).join('')}</ol>`:'<p class="journal-empty">Your suit will keep recent transmissions here.</p>';
  $('modal-body').innerHTML=`<nav class="tabbar" aria-label="Journal sections">${tabs.map(([id,label])=>`<button data-journal="${id}" class="${tab===id?'active':''}" aria-pressed="${tab===id}">${escapeHtml(label)}</button>`).join('')}</nav><section class="journal-content">${content}</section>`;
  for(const button of $('modal-body').querySelectorAll('[data-journal]'))button.addEventListener('click',()=>openJournal(button.dataset.journal));
}
function openGuide(){
  openDialog('guide','Know what survives','FIELD GUIDE / READ BEFORE ENTRY');
  const control=touchMode?'Use Actions to rotate the cutter.':`Press ${input.hint('rotate')} to rotate the cutter.`;
  const parts=[
    ['01','Read the dark','Walls, closed doors and tall equipment conceal what is behind them. Turn your aim to sweep the room. A dim memory of the floor tells you where you have been; it does not tell you what is there now.'],
    ['02','Cut the limbs','A torso can absorb several shots. Sever legs to slow a creature and blade arms to weaken its attack. '+control],
    ['03','Break contact','Enemies follow what they can see and hear. Round a corner, move quietly, and keep moving while they search your last known position. Sprinting and gunfire draw attention.'],
    ['04','Listen before entering','A rattling vent gives you time to choose a position. Sound can travel beyond your view; bulkheads muffle and blur it. Keep an escape route instead of standing against a vent.'],
    ['05','Create distance',`Stasis slows threats and recharges gradually. ${touchMode?'Use the Stasis button.':input.hint('stasis')+' releases a pulse.'} Use kinesis to throw red canisters or loose crates. Stomp is strongest against a damaged creature.`],
    ['06','Leave a signal','The Signal Relay and Coolant Works form an optional route north of Transit. Restoring them can improve your suit and help the evacuation. Your journal keeps the current task and recovered records.'],
    ['07','Use what you find','The Service Workshop holds a second weapon; Cargo contains suit reinforcement. Supplies are limited. Break crates and search the rooms you can afford to enter.'],
    ['08','Keep your progress','Major objectives save checkpoints. The medical terminal and Save & Quit also save. '+(touchMode?'Open Actions → Station journal':'Press '+input.hint('journal')+' for the journal')+' to reread transmissions. Saves belong to this browser.'],
  ];
  $('modal-body').innerHTML=`<p class="lead">You are Mara Venn, a salvage technician. Your suit can keep you alive. The station won’t.</p><div class="guide-grid">${parts.map(([n,title,text])=>`<article><span class="guide-number">${n}</span><h3>${title}</h3><p>${escapeHtml(text)}</p></article>`).join('')}</div><p class="setting-note">Desktop: the mouse stays inside the game by default. Escape always releases browser capture. All game actions can be rebound in Settings. Mobile: move with the left stick, aim with the right, or hold FIRE and drag to aim while shooting.</p>`;
}
function applyPresentation(){
  const root=document.documentElement;
  root.style.setProperty('--dfe-ui-scale',settings.textScale);
  document.body.style.setProperty('--hud-scale',settings.hudScale);
  document.body.style.setProperty('--subtitle-scale',settings.subtitleScale);
  document.body.style.setProperty('--hud-panel-bg',`rgba(6,15,20,${settings.hudOpacity})`);
  document.body.classList.toggle('compact-hud',settings.hudDetail==='compact');
  document.body.classList.toggle('expert-guidance',settings.guidance==='expert');
  document.body.classList.toggle('reduced-motion',settings.reducedMotion);
  settings.tutorials=settings.guidance==='simple';
  if(!settings.tutorials)$('tutorial').hidden=true;
  if(!settings.subtitles)clearSubtitles();
  if(!settings.soundCaptions)$('sound-caption').hidden=true;
  audio.setVolume(settings.volume);audio.setEnabled(!settings.muted);audio.configure?.(settings);
  $('performance').hidden=!settings.showPerformance;
  renderDirty=true;
}
function openSettings(tab=settingsTab){
  openDialog('settings','Settings & controls','LACUNA / SUIT PREFERENCES');settingsTab=tab;renderSettings();
}
function renderSettings(){
  const scroll=modal.scrollTop;
  bindingCapture=null;pendingConflict=null;
  const bindings=`<section class="bindings-section"><h4 class="bind-group">Keyboard & mouse bindings</h4><p class="setting-note">Select a slot, then press a key, mouse button, or scroll direction. Delete or Backspace clears it. Escape cancels. Conflicts are shown before a binding moves.</p><div id="binding-prompt" aria-live="polite"></div><div class="binding-head"><span>Action</span><span>Primary</span><span>Alternate</span></div><div id="bindings">${ACTIONS.map((a,i)=>`${i===0||a.group!==ACTIONS[i-1].group?`<h4 class="bind-group">${a.group}</h4>`:''}<div class="bind-row"><span>${a.label}</span>${input.bindings[a.id].map((code,slot)=>`<button class="bind-key" data-bind="${a.id}" data-slot="${slot}" aria-label="Rebind ${a.label}, ${slot===0?'primary':'secondary'}: ${keyLabel(code)}">${escapeHtml(keyLabel(code))}</button>`).join('')}</div>`).join('')}</div></section>`;
  const preview='<div class="hud-preview" aria-label="Passive interface preview"><div><span>SUIT INTEGRITY</span><strong>86</strong><i></i></div><div><span>ARC CUTTER</span><strong>07 <small>/ 30</small></strong><em>PRECISION CUT</em></div></div>';
  const touchPreview='<div class="touch-preview"><div class="preview-stick preview-move"><em></em><span>MOVE</span></div><div class="preview-fire">FIRE</div><div class="preview-stick preview-look"><em></em><span>AIM</span></div></div>';
  const after={display:'<button class="outline settings-secondary" id="settings-fullscreen">TOGGLE FULLSCREEN</button>',keyboard:bindings,
    audio:'<div class="audio-previews"><span>Preview the mix</span><button class="outline" data-audio-test="cutter">CUTTER</button><button class="outline" data-audio-test="vent">STATION</button><button class="outline" data-audio-test="heal">SUIT</button></div><p class="setting-note">A preview uses your saved volume and mix. Pause stops gameplay and leaves these previews available.</p>',
    touch:'<p class="setting-note">Controls automatically fit the screen and stay at least 44 pixels. Your preferred sizes remain saved when the viewport changes.</p>',
    horror:'<p class="setting-note">Injury settings affect presentation only. Severing a leg still slows a creature at every detail level. Dead bodies remain in the world.</p>'};
  $('modal-body').innerHTML=renderPreferences({tabs:SETTINGS_TABS,active:settingsTab,settings,before:{interface:preview,touch:touchPreview},after});
  mountPreferenceNavigation($('modal-body'),tab=>{settingsTab=tab;bindingCapture=null;pendingConflict=null;resetInput();for(const b of $('modal-body').querySelectorAll('.waiting'))b.classList.remove('waiting');const prompt=$('binding-prompt');if(prompt){prompt.className='';prompt.textContent='';}});
  for(const el of $('modal-body').querySelectorAll('[data-setting]'))el.addEventListener('input',()=>{
    const field=SETTINGS_FIELDS.find(field=>field.key===el.dataset.setting);if(!field)return;
    resetInput();const value=normalizePreference(field,field.type==='toggle'?el.checked:el.value);
    setPreference(settings,field.key,value);
    const output=el.parentElement.querySelector('output');if(output)output.textContent=preferenceValueLabel(field,value);
    if(field.key==='muted'&&!settings.muted)audio.start();
    applyPresentation();
    if(field.key.startsWith('touch.')||field.key==='touchMode')applyLayout();
    if(field.key==='quality')renderer.resize(innerWidth,innerHeight,devicePixelRatio||1);
    updateTouchPreview();
    const saved=$('modal-body').querySelector('[data-settings-saved]');if(saved)saved.textContent=saveSettings()?'Saved on this device.':'Storage unavailable. Changes apply for this session.';
  });
  $('modal-body').querySelector('[data-settings-reset]')?.addEventListener('click',()=>{
    const next=resetSettingsSection(settings,settingsTab,{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
    Object.assign(settings,next);input.bindings=normalizeBindings(next.bindings);resetInput();applyPresentation();resize();saveSettings();renderSettings();
    $('modal-body').querySelector('[data-settings-saved]').textContent='Section reset. Your checkpoint is unchanged.';
  });
  $('modal-body').querySelector('[data-settings-done]')?.addEventListener('click',()=>closeDialog());
  $('settings-fullscreen')?.addEventListener('click',toggleFullscreen);
  for(const button of $('modal-body').querySelectorAll('[data-audio-test]'))button.addEventListener('click',()=>{
    audioPreviewUntil=performance.now()+2400;audio.update(0,{paused:false,player:game.player});
    audio.start().then(()=>audio.play(button.dataset.audioTest,game.player.x,game.player.y));
  });
  for(const button of $('modal-body').querySelectorAll('[data-bind]'))button.addEventListener('click',()=>beginBind(button.dataset.bind,Number(button.dataset.slot)));
  updateTouchPreview();modal.scrollTop=scroll;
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
  resetInput();releaseMouse();mode=dead?'dead':'complete';$('tutorial').hidden=true;clearSubtitles();
  openDialog(dead?'dead':'complete',dead?'Signal lost.':'You made the tram.',dead?'SUIT INTEGRITY FAILURE':'CHAPTER 01 / COMPLETE');$('modal-close').hidden=true;
  const stats=game.stats??{},seconds=Math.floor(stats.time??game.time??0);const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const ending=game.flags?.relay?'The crew archive reaches the rescue channel. Their names will leave Lacuna with you. Beneath the confirmation tone, another voice repeats your name.':'Lacuna falls away into the dark. The receiver is still open. Something on the other end is breathing.';
  $('modal-body').innerHTML=`<p class="lead">${dead?'Your last checkpoint is still here. Break line of sight, cut limbs, and use stasis before you get surrounded.':ending}</p>${dead?'':`<div class="ending-record"><span class="journal-label">CREW SIGNAL</span><strong>${game.flags?.relay?'ARCHIVE TRANSMITTED':'RELAY SILENT'}</strong><p>${game.flags?.relay?'The distress archive reached the evacuation network.':'The optional Signal Relay remains aboard the station.'}</p></div>`}<div class="run-stats"><div><strong>${time}</strong><span>TIME ON STATION</span></div><div><strong>${stats.severed??0}</strong><span>LIMBS SEVERED</span></div><div><strong>${stats.kills??0}</strong><span>HOSTILES STOPPED</span></div></div><div class="pause-grid">${dead?'<button class="primary" id="restart-checkpoint">RESTART CHECKPOINT<span>Fresh attempt. Same objective.</span></button>':'<button class="primary" id="replay">PLAY AGAIN<span>Try another difficulty or explore the side rooms.</span></button>'}<button class="outline" id="end-title">RETURN TO TITLE</button></div>`;
  $('restart-checkpoint')?.addEventListener('click',()=>startGame(true));$('replay')?.addEventListener('click',()=>startGame(false));$('end-title').addEventListener('click',showTitle);
  if(!dead){checkpoint=null;try{localStorage.removeItem(SAVE_KEY);}catch{}}
}
function toggleFullscreen(){if(document.fullscreenElement)document.exitFullscreen?.().catch?.(()=>{});else document.documentElement.requestFullscreen?.().catch?.(()=>toast('Fullscreen is unavailable in this browser.'));}
function doInterfaceActions(actions){
  for(const action of ['pause','map','tools','journal','locator','zoomIn','zoomOut','fullscreen'])if(actions.has(action)){
    actions.delete(action);
    if(action==='pause')pauseGame();if(action==='map'&&!modal.open)toggleMap();if(action==='tools'&&!modal.open&&!mapOpen)openTools();if(action==='journal'&&!modal.open&&!mapOpen)openJournal();
    if(action==='locator'){locatorUntil=performance.now()+6500;toast(game.objective?.title??'Reach the tram');}
    if(action==='zoomIn'||action==='zoomOut'){settings.zoom=clamp(settings.zoom+(action==='zoomIn'?.05:-.05),.65,1.5);saveSettings();}
    if(action==='fullscreen')toggleFullscreen();
  }
}
function setText(id,text){text=String(text);if(hudCache[id]!==text){$(id).textContent=text;hudCache[id]=text;}}
function setStyle(id,property,value){const key=id+'.'+property;if(hudCache[key]!==value){$(id).style[property]=value;hudCache[key]=value;}}
function updateHUD(force=false){
  const p=game.player;if(!p)return;
  const room=game.rooms.find(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);
  setText('room-name',room?.name?.toUpperCase()??'SERVICE CORRIDOR');
  setText('objective-title',game.objective?.title??'Reach the tram');setText('objective-detail',game.objective?.detail??'');
  setText('health-value',Math.max(0,Math.ceil(p.hp)));setStyle('health-bar','width',Math.round(clamp(p.hp/(p.maxHp||100)*100,0,100))+'%');
  setText('stasis-value',Math.floor(p.stasis??0));setStyle('stasis-bar','width',Math.round(clamp((p.stasis??0)/(p.maxStasis||100)*100,0,100))+'%');
  setStyle('stamina-bar','width',Math.round(clamp((p.stamina??100)/(p.maxStamina||100)*100,0,100))+'%');
  setText('stamina-state',(p.stamina??100)<18?'RECOVERING':p.move&&input.held('sprint')?'SPRINTING':'STAMINA');
  setText('medkits',p.medkits??0);setText('weapon-slot',String(p.weapon+1).padStart(2,'0'));setText('weapon-name',WEAPONS[p.weapon]?.name?.toUpperCase()??'ARC CUTTER');
  setText('ammo',String(p.ammo[p.weapon]??0).padStart(2,'0'));setText('reserve',String(p.reserve[p.weapon]??0).padStart(2,'0'));
  const status=p.reloading>0?'RELOADING':p.ammo[p.weapon]===0?'EMPTY · RELOAD':p.weapon===0?(p.rotate?'PRECISION CUT':'CROSS CUT'):'SCATTER SHOT';
  setText('weapon-state',status);setText('reload-hint',`${input.hint('reload')} · RELOAD`);
  $('weapon-status').classList.toggle('warning',p.ammo[p.weapon]<=2&&!p.reloading);
  setStyle('reload-progress','width',p.reloading>0?Math.round((1-clamp(p.reloading/(p.reloadDuration??WEAPONS[p.weapon]?.reload??1.7),0,1))*100)+'%':'0%');
  setText('equipment-state',p.heldProp?`${input.hint('kinesis')} · THROW ${p.heldProp.explosive?'CANISTER':'OBJECT'}`:p.stasis<34?'STASIS RECHARGING':'STASIS READY');
  $('equipment-state').classList.toggle('held-object',!!p.heldProp);
  const feedback=game.combatFeedback;
  $('combat-feedback').hidden=!feedback?.remaining||settings.guidance==='expert'||modal.open||mapOpen;
  if(!$('combat-feedback').hidden){setText('combat-feedback',feedback.text);$('combat-feedback').dataset.tone=feedback.tone||'neutral';}
  document.body.classList.toggle('low-health',p.hp<30);
  let near=game.nearby;
  if(near?.kind==='terminal'){
    const target=game.terminals.find(terminal=>terminal.id===near.id);
    if(target&&!canSeePoint(game,target.x,target.y))near=null;
  }else if(near?.kind==='door'){
    const door=game.doors.find(door=>door.id===near.id);
    if(door){const x=clamp(p.x,door.x,door.x+door.w),y=clamp(p.y,door.y,door.y+door.h),distance=Math.hypot(p.x-x,p.y-y)||1;if(!canSeePoint(game,x+(p.x-x)/distance*.1,y+(p.y-y)/distance*.1))near=null;}
  }
  $('context-prompt').hidden=!near;
  if(near){setText('context-key',input.hint(near.action||'interact'));setText('context-text',near.text);const at=renderer.worldToScreen(p.x,p.y);$('context-prompt').style.left=clamp(at.x,100,innerWidth-100)+'px';$('context-prompt').style.top=clamp(at.y+60,160,innerHeight-(touchMode?220:110))+'px';}
  const objectiveKey=String(game.objective?.title??'').replace(/\d+s/g,'COUNTDOWN');
  if(lastObjective&&lastObjective!==objectiveKey)toast('OBJECTIVE UPDATED\n'+game.objective.title,4);
  lastObjective=objectiveKey;
}
function consumeEvents(){
  const events=game.events.splice(0);
  for(const e of events){
    if(e.type==='sound'){
      const p=game.player,x=e.x??p.x,y=e.y??p.y;
      const occluded=Math.hypot(x-p.x,y-p.y)>30&&!game.lineOfSight(p.x,p.y,x,y,{props:false});
      audio.play(e.name,x,y,{occluded,diffuse:!!e.diffuse,intensity:e.intensity??1,material:e.material,bus:e.bus,environment:e.environment,weapon:e.weapon});
      showSoundCaption(e,Math.hypot(x-p.x,y-p.y));
    }
    if(e.type==='message')subtitle(e.text,e.speaker,e.duration,e.priority);
    if(e.type==='toast')toast(e.text);
    if(e.type==='pickup')toast(e.text,2.3);
    if(e.type==='checkpoint')saveCheckpoint();
    if(e.type==='arrival')toast('TRAM DOCKED · Reach the east airlock',5);
    if(e.type==='log')toast('RECORD SAVED · '+(touchMode?'Actions → Journal':input.hint('journal')+' · JOURNAL'),3);
    if(e.type==='death'||e.type==='complete'){lastPhase=game.phase;finishGame(e.type==='death');}
  }
}
const SOUND_CAPTIONS={vent_warning:'Vent rattling',vent_breach:'Vent cover bursting open',vent:'Distant metal creaking',door:'Bulkhead opening',blackout:'Power failing',power_restore:'Power returning',creature_search:'Scraping nearby',creature_step:'Uneven footsteps',monster:'Creature cry',alarm:'Transit alarm',explosion:'Explosion',empty:'Weapon empty'};
function showSoundCaption(event,distance){
  if(!settings.soundCaptions||mode!=='playing'||distance>850)return;
  const text=SOUND_CAPTIONS[event.name];if(!text)return;
  const now=performance.now();if(text===lastCaption&&now<soundCaptionUntil)return;
  lastCaption=text;soundCaptionUntil=now+2300;$('sound-caption').textContent=`[ ${text} ]`;$('sound-caption').hidden=false;
}
function syncAudio(dt,now){
  const ending=mode==='dead'||mode==='complete';
  audio.update(dt,{danger:game.danger??0,health:game.player.hp/(game.player.maxHp||100),power:game.power,blackout:game.blackout>0,paused:document.hidden||(now>audioPreviewUntil&&(mode==='title'||(!ending&&(modal.open||mapOpen)))),player:game.player,stamina:game.player.stamina/(game.player.maxStamina||100),environment:game.acousticEnvironment??game.rooms.find(room=>game.player.x>=room.x&&game.player.x<=room.x+room.w&&game.player.y>=room.y&&game.player.y<=room.y+room.h)?.kind??'corridor'});
}
function frame(now){
  if(fatal)return;
  try{
    const elapsed=Math.min(.16,Math.max(0,(now-lastTime)/1000)),dt=Math.min(.05,elapsed);lastTime=now;uiTime+=elapsed;perfFrames++;
    if(now-perfStamp>1200){const stats=renderer.stats??{};$('performance').textContent=`${Math.round(stats.fps||perfFrames*1000/(now-perfStamp))} FPS · ${canvas.width} × ${canvas.height} · Canvas 2D · ${settings.quality} · ${(stats.avgFrameMs??0).toFixed(1)}ms draw · ${(stats.frameP95Ms??0).toFixed(1)}ms p95`;$('performance').hidden=!settings.showPerformance;perfStamp=now;perfFrames=0;}
    let audioUpdated=false;
    if(mode==='playing'){
      const actions=input.consume();for(const a of touchActions)actions.add(a);touchActions.clear();doInterfaceActions(actions);
      if(!modal.open&&!mapOpen){
        let mx=(input.held('right')?1:0)-(input.held('left')?1:0)+touchMove.x,my=(input.held('backward')?1:0)-(input.held('forward')?1:0)+touchMove.y;
        const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}
        let angle=game.player.a;
        if(!touchMode){const point=renderer.screenToWorld(mouse.x,mouse.y);angle=Math.atan2(point.y-game.player.y,point.x-game.player.x);}
        else if(Math.hypot(touchAim.x,touchAim.y)>.08)angle=Math.atan2(touchAim.y,touchAim.x);
        const {steps,step}=frameStepPlan(elapsed);
        const controls={moveX:mx,moveY:my,aimAngle:angle,fire:input.held('fire')||touchFire,sprint:input.held('sprint')||sprintToggle,actions};
        for(let i=0;i<steps&&game.phase==='playing';i++){game.update(step,controls);if(i===0)controls.actions=new Set();}
        // Resume the mixer before playing queued menu-selected actions and first-frame cues.
        syncAudio(dt,now);audioUpdated=true;consumeEvents();
        if(game.phase!=='playing'&&lastPhase!==game.phase){lastPhase=game.phase;finishGame(game.phase==='dead');}
      }
    }
    if(!audioUpdated)syncAudio(dt,now);
    if(touchMode){const p=renderer.worldToScreen(game.player.x,game.player.y),range=clamp(Math.hypot(virtualAim.x,virtualAim.y),80,Math.min(innerWidth,innerHeight)*.38);mouse={x:p.x+Math.cos(game.player.a)*range,y:p.y+Math.sin(game.player.a)*range};}
    const passive=mode!=='playing'||modal.open||mapOpen;
    if(!document.hidden&&(!passive||renderDirty||now-lastRenderTime>=1000/30)){
      renderer.render(game,passive?Math.min(.05,(now-lastRenderTime)/1000):dt,{menu:mode==='title',map:mapOpen,aim:mouse,pointerLocked:!!document.pointerLockElement,locator:now<locatorUntil,paused:modal.open,minimap:$('tutorial').hidden&&!touchMode,mapChrome:false});
      lastRenderTime=now;renderDirty=false;
    }
    if(mode==='playing'&&uiTime>.08){updateHUD();uiTime=0;}
    advanceSubtitles(elapsed);if(now>soundCaptionUntil)$('sound-caption').hidden=true;if(now>toastUntil)$('toast').hidden=true;if(now>tutorialUntil)$('tutorial').hidden=true;
    frameId=requestAnimationFrame(frame);
  }catch(error){showError(error);}
}
function showError(error){fatal=true;cancelAnimationFrame(frameId);resetInput();releaseMouse();console.error(error);$('loading').hidden=true;$('error-screen').hidden=false;$('error-detail').textContent=error?.message??String(error);}

document.addEventListener('keydown',e=>{
  if(bindingCapture){e.preventDefault();e.stopPropagation();bindCode(e.code);return;}
  if(e.repeat)return;
  if(modal.open){if(e.code==='Escape'||input.bindings.pause.includes(e.code)||modalKind==='journal'&&input.bindings.journal.includes(e.code)){e.preventDefault();closeDialog();}return;}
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
$('map-journal').addEventListener('click',()=>{resetInput();mapOpen=false;$('map-overlay').hidden=true;document.body.classList.remove('map-open');openJournal();});
$('tutorial').querySelector('button').addEventListener('click',()=>{$('tutorial').hidden=true;tutorialUntil=0;});
$('context-prompt').addEventListener('click',()=>{if(mode==='playing'&&!modal.open)touchActions.add(game.nearby?.action||'interact');});
$('error-reload').addEventListener('click',()=>location.reload());
$('difficulty').addEventListener('change',()=>{$('difficulty-note').textContent=({story:'More supplies. Less pressure.',standard:'Every shot matters.',nightmare:'The station is unforgiving.'})[$('difficulty').value];});

// Read-only diagnostics. No game-state mutations or hidden input aliases.
Object.defineProperty(window,'HollowReach',{value:Object.freeze({version:'0.3.0',get phase(){return mode;},get performance(){return{...renderer.stats,backend:'Canvas 2D',backingWidth:canvas.width,backingHeight:canvas.height,requestedQuality:settings.quality};},get preferences(){return JSON.parse(JSON.stringify(settings));},get summary(){return{phase:game.phase,objective:game.objective?.title,health:game.player.hp,position:{x:game.player.x,y:game.player.y},touch:touch.snapshot,map:mapOpen,modal:modalKind,errors:fatal};}})});
applyPresentation();resize();showTitle();$('loading').hidden=true;lastTime=performance.now();frameId=requestAnimationFrame(frame);
