import { CHAPTERS, SOURCES, ACTS, CAMPAIGN_META } from './campaign.mjs';
import { CombatGame } from './combat.mjs';
import { InputController, ACTIONS, bindingLabel } from './input.mjs';
import { GameAudio } from './audio.mjs';
import { OpeningScene } from './opening-scene.mjs';
import { NarrativePlayer, narrativeMarkup } from './narrative-player.mjs';
import { InterwarScene } from './interwar-scene.mjs';
import { FIELD_TEST_GROUPS, FIELD_TESTS, getFieldTest } from './field-tests.mjs';
import { WEAPON_PROFILES } from './weapons.mjs';
import { mountSettingsPanel } from './settings-panel.mjs';
import { OPERATIONS, OPERATION_SOURCES, getOperation, availableOperations } from './operation-catalog.mjs';
import { compactObjective, compactFieldMessage, isSpokenOrder, battleCue } from './battle-hud.mjs';
import { CoopLobby } from './coop-lobby.mjs';
import { localCoopSound, coopNetworkInput } from './coop-presentation.mjs';
import { initializeCoopView, applyCoopSnapshot, updateCoopView } from './coop-simulation.mjs';
import { freshCampaign, readSave, writeSave, readSettings, normalizeSettings, recordDecision, completeChapter, leftService, endingAccount, SAVE_KEY, SETTINGS_KEY, readInterwarPreview, writeInterwarPreview } from './state.mjs';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sources=new Map([...SOURCES,...OPERATION_SOURCES].map(s=>[s.id,s]));
let storage;
try{storage=window.localStorage}catch{storage={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable')}}}
let save=readSave(storage,CHAPTERS.length);
let state=save||freshCampaign();
let settings=readSettings(storage);
let interwarPreview=readInterwarPreview(storage);
try{if(!storage.getItem(SETTINGS_KEY)&&matchMedia('(prefers-reduced-motion: reduce)').matches)settings.reducedMotion=true;}catch{if(matchMedia('(prefers-reduced-motion: reduce)').matches)settings.reducedMotion=true;}
let screen='home',chapter=null,previewMode=false,lastResult=null,pendingBinding=null,dialogView='',activityTimers=[],lastFrame=0,hud=null;
let activityFinished=false,activityStep=0,signalIndex=0,signalPlaying=false,toastTimer,fieldTimer;
let narrativePlayer=null;
let interwarScene=null,lastInterwarSave=0;
let fieldTest=null,activeOperation=null,settingsPanel=null,commandPlacement=false,lastOperationIntro=null,settingsReturn=null;
let lastDraw=0,frameSampleTime=0,frameSamples=0;
let battleLayoutKey='';
let recentFieldCue='',lastFieldMessage='';
let coopBattle=false,coopResult=null,coopSpec=null,coopOrderInput={regroup:false,hold:false};
const audio=new GameAudio();
const opening=new OpeningScene($('opening-scene'),{reducedMotion:settings.reducedMotion});
const canvas=$('battlefield');
const game=new CombatGame(canvas,{onHud:updateHud,onComplete:finishCombat,onEvent:fieldMessage,onSound:(kind,volume,detail)=>audio.sound(kind,volume,detail),settings});
const input=new InputController(canvas,{touchRoot:$('touch-controls'),onPause:openPause,onJournal:()=>openJournal(),onMap:openMap,onChangeBindings:(primary,all)=>{if(all){settings.keyBindings=all;applySettings();}updateHints();},onOrders:openSquadOrders,onMoveOrder:beginMoveOrder,onCycleSoldier:()=>switchSoldier(),onSelect1:()=>switchSoldier(0),onSelect2:()=>switchSoldier(1),onSelect3:()=>switchSoldier(2),onAssist:()=>issueSquadOrder('assist'),onFPS:()=>{settings.showFPS=!settings.showFPS;applySettings();}});
const coop=new CoopLobby({openDialog,closeDialog,getDialog:()=>dialogView,getSettings:()=>settings,
  onBattle:startCoopBattle,onSnapshot:(snapshot,actorId)=>{if(coopBattle)applyCoopSnapshot(game,snapshot,actorId);},
  onEvents:playCoopEvents,onFinished:finishCoopBattle,onLobby:resetCoopBattle,
  onLeave:()=>{resetCoopBattle();showHome();},onReturnBattle:()=>closeDialog(),onStatus:updateCoopStatus,toast,unlock});
coop.onOpenSettings=openSettings;

function persist(){if(previewMode||fieldTest||activeOperation||coop.active||coopBattle)return;save=state;if(!writeSave(storage,state))toast('Progress could not be saved on this device. Keep this tab open to continue.');}
function applySettings(){
  settings=normalizeSettings(settings);
  document.documentElement.style.setProperty('--text-scale',settings.textSize);
  document.documentElement.style.setProperty('--touch-scale',settings.touchScale);
  document.body.classList.toggle('reduced-motion',settings.reducedMotion);
  document.body.classList.toggle('force-touch',settings.showTouch);
  const touch=input.touchCapable||matchMedia('(pointer: coarse)').matches||settings.showTouch;
  document.documentElement.style.setProperty('--hud-scale',touch?settings.mobileHudScale:settings.hudScale);
  document.body.classList.toggle('compact-battle-hud',(touch?settings.mobileHudDetail:settings.hudDetail)==='compact');
  $('performance-readout').hidden=!settings.showFPS;
  input.setSettings(settings);game.setSettings(settings);audio.setVolume(settings.volume);audio.setMuted(settings.muted);audio.setMix?.(settings);
  opening.setReducedMotion(settings.reducedMotion);narrativePlayer?.setReducedMotion(settings.reducedMotion);
  interwarScene?.setSettings(settings);
  if(screen==='game')requestAnimationFrame(measureBattleLayout);
  if(screen==='home')requestAnimationFrame(()=>opening.resize());
  try{storage.setItem(SETTINGS_KEY,JSON.stringify(settings))}catch{/* Settings remain usable in memory. */}
}
function clearActivity(){activityTimers.forEach(clearTimeout);activityTimers=[];signalPlaying=false;}
function switchScreen(name){
  clearActivity();audio.stopTransientSounds();screen=name;
  narrativePlayer?.setActive((name==='chapter'||name==='debrief')&&!$('overlay').open);
  for(const id of ['home','chapter','game','debrief','civilian'])$(id+'-screen').hidden=id!==name;
  $('masthead').hidden=['game','home','civilian'].includes(name);document.body.classList.toggle('playing',name==='game'||name==='civilian');
  document.body.classList.toggle('on-title-screen',name==='home');opening.setActive(name==='home');
  input.setEnabled(name==='game'&&!$('overlay').open);game.pause(name!=='game'||$('overlay').open);
  if(name!=='game'){window.scrollTo({top:0,behavior:'instant'});if(name!=='civilian')audio.setAmbience(name==='home'?'menu':'off');}
  interwarScene?.setActive(name==='civilian'&&!$('overlay').open);
  if(name==='game')requestAnimationFrame(()=>{game.resize();measureBattleLayout();canvas.focus({preventScroll:true});});
  if(name==='home')requestAnimationFrame(()=>opening.resize());
}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5000);}
function fieldMessage(message){
  lastFieldMessage=message;recentFieldCue=compactFieldMessage(message);
  $('field-message').textContent=message;$('field-message').classList.add('visible');updateActionCue();
  clearTimeout(fieldTimer);fieldTimer=setTimeout(()=>{$('field-message').classList.remove('visible');recentFieldCue='';updateActionCue();},3800);
}
function updateActionCue(){
  const cue=battleCue(hud,recentFieldCue);
  $('action-cue').hidden=!cue.text;$('action-cue').classList.toggle('is-alert',cue.alert);
  if($('action-cue-text').textContent!==cue.text)$('action-cue-text').textContent=cue.text;
  $('action-progress').hidden=!cue.progress;$('action-progress-fill').style.width=Math.round(100*cue.progress)+'%';
}
function unlock(){audio.pause(false);audio.unlock().catch(()=>{});audio.setVolume(settings.volume);audio.setMuted(settings.muted);}
function showHome(){
  if(coop.active){coop.leave();return;}
  closeDialog(false);unmountNarrative();game.pause(true);cancelMoveOrder();fieldTest=null;activeOperation=null;previewMode=false;state=save||freshCampaign();chapter=null;switchScreen('home');audio.pause(false);
  const next=save?CHAPTERS[save.chapterIndex]:null;
  $('home-actions').innerHTML=save?`<button class="menu-item menu-primary" id="continue-button">${save.finished?'Review your account':'Continue campaign'}</button>`:`<button class="menu-item menu-primary" id="begin-button">Begin campaign</button>`;
  $('save-status').hidden=!save;
  $('save-status').textContent=save?(save.finished?'Campaign complete':next.date+' · '+next.title):'';
  $('new-button').hidden=!save;
  $('begin-button')?.addEventListener('click',()=>newCampaign());
  $('continue-button')?.addEventListener('click',resumeCampaign);
  $('new-button').onclick=confirmNewCampaign;
  $('interwar-preview').textContent=interwarPreview&&interwarPreview.phase!=='complete'?'Continue neighborhood visit':'Walk the neighborhood';
}
function resumeCampaign(){
  unlock();previewMode=false;state=save;
  if(!state){newCampaign();return;}
  const base=CHAPTERS[state.chapterIndex],encounter=state.encounters.find(entry=>entry.chapterId===base?.id);
  if(state.phase==='civilian'&&base?.activity?.type==='neighborhood'){chapter=chapterForState(base);startInterwar();return;}
  if(state.phase==='debrief'&&base?.mission&&encounter){
    closeDialog(false);unmountNarrative();game.pause(true);chapter=chapterForState(base);
    lastResult={success:true,...encounter,reason:encounter.reason||chapter.mission.completionText||'The local action is complete.',objectivesCompleted:encounter.objectivesCompleted||[]};
    renderDebrief(lastResult,true);return;
  }
  startChapter(state.chapterIndex);
}
function newCampaign(){unlock();closeDialog(false);state=freshCampaign();save=state;previewMode=false;persist();startChapter(0);}
function confirmNewCampaign(){openDialog('NEW CAMPAIGN',`<h2 id="dialog-title">Start again in 1918?</h2><p class="dialog-intro">This replaces the campaign saved on this device. You can download your current journal first.</p><div class="dialog-actions"><button class="button secondary" id="export-before-new">Download journal</button><button class="button danger" id="confirm-new">Start new campaign</button><button class="subtle-button" id="cancel-new">Keep current campaign</button></div>`,'new');$('export-before-new').onclick=downloadJournal;$('confirm-new').onclick=newCampaign;$('cancel-new').onclick=()=>closeDialog();}
function chapterForState(base){
  const c={...base};const prefix=state.flags.leaveEarly?'alternate':state.flags.leaveLate?'late':null;
  if(prefix)for(const property of ['scenes','mission','location','summary','debrief','decision','reflection']){const key=prefix+property[0].toUpperCase()+property.slice(1);if(Object.hasOwn(base,key))c[property]=base[key];}
  return c;
}
function startChapter(index,explore=false){
  fieldTest=null;activeOperation=null;unlock();closeDialog(false);game.pause(true);
  if(explore){previewMode=true;state=structuredClone(save||freshCampaign());state.decisions=state.decisions.filter(d=>d.chapterId!==CHAPTERS[index].id);}
  state.chapterIndex=Math.max(0,Math.min(CHAPTERS.length-1,index));state.phase='reading';chapter=chapterForState(CHAPTERS[state.chapterIndex]);
  if(!state.visited.includes(chapter.id))state.visited.push(chapter.id);
  lastResult=null;activityFinished=false;activityStep=0;signalIndex=0;persist();renderChapter();
}
function getAct(c){return ACTS.find(a=>a.id===c.act)?.title||c.act||'Campaign';}
function sourceLinks(ids=[]){return [...new Set(ids)].map(id=>{const s=sources.get(id);return s?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.institution||s.title)}</a>`:'';}).join(' ');}
function historyPanel(c){return `<aside class="history-panel"><p class="eyebrow">DOCUMENTED CONTEXT</p><h3>The historical record</h3>${(c.facts||[]).map(f=>`<div class="history-fact">${esc(f.text)}<div class="source-links">${sourceLinks(f.sourceIds||c.sourceIds)}</div></div>`).join('')}<p class="fiction-note">Karl, his contacts, dialogue and local missions are fictional composites. The sources document the historical context, not his invented biography.</p><button class="source-more" data-journal="sources">Open source archive</button></aside>`;}
function sceneMarkup(scenes){return (scenes||[]).map(s=>`<div class="scene">${s.speaker?`<p class="speaker">${esc(s.speaker)}</p>`:''}<p>${esc(s.text)}</p></div>`).join('');}
function decisionMarkup(c){
  if(!c.decision)return '';
  const chosen=state.decisions.find(d=>d.chapterId===c.id);
  return `<section class="decision" aria-labelledby="decision-heading"><p class="eyebrow">A PERSONAL CHOICE</p><h3 id="decision-heading">${esc(c.decision.prompt)}</h3><div class="decision-options">${c.decision.options.map((o,i)=>`<button class="choice ${chosen?.optionId===o.id?'selected':''}" data-choice="${esc(o.id)}" ${chosen?'disabled':''}><span class="choice-number">0${i+1}</span><span>${esc(o.label)}</span></button>`).join('')}</div>${chosen?`<div class="choice-summary" role="status">${esc(chosen.consequence)}</div>`:''}</section>`;
}
function renderLegacyChapter(){
  switchScreen('chapter');
  const c=chapter,chosen=state.decisions.find(d=>d.chapterId===c.id),needsChoice=c.decision&&!chosen;
  const description=c.kind==='combat'?'COMBAT & STORY':c.kind==='activity'?'INTERACTIVE CHAPTER':c.kind==='ending'?'THE ACCOUNT':'STORY & CHOICE';
  $('chapter-screen').innerHTML=`${previewMode?`<div class="explore-banner">Chapter exploration · Your main campaign save is unchanged. <button class="subtle-button" id="exit-preview">Return home</button></div>`:''}<div class="chapter-topline"><p class="eyebrow">${esc(getAct(c))} · ${String(state.chapterIndex+1).padStart(2,'0')} / ${CHAPTERS.length}</p><p class="eyebrow">${description}</p></div><p class="eyebrow">${esc(c.date)} · ${esc(c.location)}</p><h2 class="chapter-title" tabindex="-1">${esc(c.title)}</h2><p class="chapter-deck">${esc(c.summary)}</p><div class="reading-grid"><div><p class="eyebrow">FICTIONAL SCENE</p>${sceneMarkup(c.scenes)}<div id="decision-area">${decisionMarkup(c)}</div>${c.activity?activityMarkup(c.activity):''}${c.mission?briefMarkup(c,needsChoice):''}${!c.mission&&c.kind!=='ending'?`<section class="chapter-postscript"><p class="eyebrow">WHAT FOLLOWS</p>${(c.debrief||[]).map(p=>`<p>${esc(p)}</p>`).join('')}${c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}</section>`:''}${c.kind==='ending'?`<div class="ending-account">${endingAccount(state).map(p=>`<div class="scene"><p>${esc(p)}</p></div>`).join('')}</div>`:''}</div>${historyPanel(c)}</div><div class="chapter-footer"><p>${c.mission?'Each action is a compressed fictional scenario. You can continue through the story without playing combat.':'Choices save immediately. There is no morality score, and no choice can change the historical events.'}</p>${c.mission?'':`<button class="button primary" id="chapter-next" ${needsChoice?'disabled':''}>${c.kind==='ending'?'Finish the account':'Continue'} <span aria-hidden="true">→</span></button>`}</div>`;
  $('exit-preview')?.addEventListener('click',showHome);
  bindChapterActions();
}
function unmountNarrative(){narrativePlayer?.destroy();narrativePlayer=null;}
function sceneAudio(scene,c){
  audio.stopTransientSounds();
  const ambience=scene.ambience||c.presentation?.ambience||c.presentation?.setting||'off';
  audio.setAmbience(scene.cue==='silence'?'off':ambience);
  if(scene.cue&&scene.cue!=='silence')audio.sound(scene.cue==='radio'?'radio-tune':scene.cue,.6);
}
function openSceneTranscript(scenes){
  openDialog('SCENE TRANSCRIPT',`<h2 id="dialog-title">${esc(chapter.title)}</h2><p class="dialog-intro">Fictional characters and dialogue. The historical record is available separately.</p>${scenes.map(s=>`${s.date?`<p class="eyebrow">${esc(s.date)}</p>`:''}${s.heading?`<h3>${esc(s.heading)}</h3>`:''}${sceneMarkup([s])}`).join('')}`,'transcript');
}
function mountNarrative(root,scenes,mode,label){
  const key=chapter.id+':'+mode;
  narrativePlayer=new NarrativePlayer(root,{chapter,scenes,settings,index:state.storyPositions?.[key]||0,continueLabel:label,
    onIndex:index=>{state.storyPositions||={};state.storyPositions[key]=index;persist();},
    onCue:sceneAudio,
    onHistory:()=>{openDialog('DOCUMENTED CONTEXT',`<h2 id="dialog-title">${esc(chapter.title)} · the record</h2>${historyPanel(chapter)}`,'history');for(const button of document.querySelectorAll('[data-journal]'))button.onclick=()=>openJournal('sources');},
    onTranscript:openSceneTranscript,
  });
}
function renderChapter(forceFull=false){
  unmountNarrative();
  if(settings.storyMode==='brief'&&!forceFull){renderBriefChapter();return;}
  if(!chapter.presentation){renderLegacyChapter();return;}
  switchScreen('chapter');const c=chapter,chosen=state.decisions.find(d=>d.chapterId===c.id),needsChoice=c.decision&&!chosen;
  const label=c.activity?.type==='neighborhood'?'Walk the neighborhood':c.mission?'Field briefing':c.decision?'Your response':c.activity?'Explore the scene':'Continue this chapter';
  const continuation=`${c.activity?.type==='neighborhood'?activityMarkup(c.activity):''}<div id="decision-area">${decisionMarkup(c)}</div>${c.activity&&c.activity.type!=='neighborhood'?activityMarkup(c.activity):''}${c.mission?briefMarkup(c,needsChoice):`<details class="story-postscript"><summary>After this scene</summary>${(c.debrief||[]).map(p=>`<p>${esc(p)}</p>`).join('')}</details>${c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}<div class="chapter-footer"><p>Choices save immediately. The historical record remains available above.</p><button class="button primary" id="chapter-next" ${needsChoice?'disabled':''}>Continue the campaign →</button></div>`}`;
  const preview=previewMode?'<div class="explore-banner">Chapter exploration · Your main campaign save is unchanged. <button class="subtle-button" id="exit-preview">Return home</button></div>':'';
  $('chapter-screen').innerHTML=narrativeMarkup(c,{continueLabel:label,continuation,preview});
  $('exit-preview')?.addEventListener('click',showHome);bindChapterActions();mountNarrative($('chapter-screen'),c.scenes,'intro',label);
}
function bindChapterActions(){
  for(const btn of document.querySelectorAll('[data-choice]'))btn.onclick=()=>choose(btn.dataset.choice);
  for(const btn of document.querySelectorAll('[data-journal]'))btn.onclick=()=>openJournal(btn.dataset.journal);
  $('chapter-next')?.addEventListener('click',()=>advanceChapter());
  $('play-mission')?.addEventListener('click',()=>startCombat());
  $('story-route')?.addEventListener('click',()=>storyRoute());
  $('brief-settings')?.addEventListener('click',openSettings);
  if(chapter.activity&&$('activity'))bindActivity(chapter.activity);
  appendOptionalOperations($('chapter-screen'));
}
function choose(id){
  const option=chapter.decision.options.find(o=>o.id===id);if(!option)return;
  recordDecision(state,chapter,option);persist();audio.sound('click',.6);
  $('decision-area').innerHTML=decisionMarkup(chapter);
  if(chapter.kind==='ending'){const account=document.querySelector('.ending-account');if(account)account.innerHTML=endingAccount(state).map(p=>`<div class="scene"><p>${esc(p)}</p></div>`).join('');}
  for(const key of ['chapter-next','play-mission','story-route'])if($(key))$(key).disabled=false;
  $('chapter-screen').querySelector('.operation-dispatches')?.remove();appendOptionalOperations($('chapter-screen'));
}
function briefMarkup(c,needsChoice){return `<section class="mission-brief"><p class="eyebrow">FIELD BRIEFING · ${esc(settings.difficulty.toUpperCase())} DIFFICULTY</p><h3>${esc(c.mission.title||c.title)}</h3><p>${esc(c.mission.objective||'Complete the field tasks and get your squad out.')}</p><div class="control-legend">${controlLegend()}</div><p>${esc(c.mission.enemyLabel||'Opposing combatants')} are active in this sector. ${c.mission.operation&&c.mission.squadSize===0?'You serve in the occupied line under your NCO’s orders. Nearby infantry have their own assignments. Squad commands are not available yet.':c.mission.mode==='escape'||c.mission.squadSize===0?'You are moving alone.':'Your two squadmates follow unless ordered to hold.'} Stay close to cover, follow the amber marker, and hold Help / Interact at marked tasks. There is no kill quota.</p><div class="brief-actions"><button class="button primary" id="play-mission" ${needsChoice?'disabled':''}>Enter the field <span aria-hidden="true">↗</span></button><button class="button secondary" id="story-route" ${needsChoice?'disabled':''}>Follow the story only</button></div><button class="subtle-button" id="brief-settings">Difficulty & controls</button></section>`;}
function controlLegend(){const b=input.getBindings();if(matchMedia('(pointer: coarse)').matches||settings.showTouch)return `<span>Left stick: move</span><span>Right stick: aim; push to outer ring to fire</span><span>Help: hold to interact</span><span>Smoke: conceal movement</span><span>${settings.crouchMode==='hold'?'Hold Crouch to stay low':'Tap Crouch to stay low; tap Stand to rise'}</span>`;return `<span><kbd>${esc([b.moveUp,b.moveLeft,b.moveDown,b.moveRight].map(bindingLabel).join(''))}</kbd> Move</span><span><kbd>${esc(bindingLabel(b.fire))}</kbd> Fire</span><span><kbd>${esc(bindingLabel(b.interact))}</kbd> Hold to interact</span><span><kbd>${esc(bindingLabel(b.reload))}</kbd> Reload</span><span><kbd>${esc(bindingLabel(b.smoke))}</kbd> Smoke</span><span><kbd>${esc(bindingLabel(b.crouch))}</kbd> ${settings.crouchMode==='hold'?'Hold to crouch':'Toggle crouch'}</span>`;}
function startCombat(){
  if(chapter.decision&&!state.decisions.some(d=>d.chapterId===chapter.id))return;
  closeDialog(false);unmountNarrative();input.clear();unlock();recentFieldCue='';lastFieldMessage='';clearTimeout(fieldTimer);$('field-message').classList.remove('visible');$('orders-unread').hidden=true;hud=null;state.phase='combat';persist();switchScreen('game');
  $('hud-chapter').textContent=chapter.date+' · '+chapter.title;
  game.start(chapter.mission,{difficulty:settings.difficulty,choices:state.flags,year:chapter.year,fieldTest:fieldTest?.options});
  input.setEnabled(true);
  audio.setAmbience(chapter.mission.weather==='rain'?'rain':chapter.mission.weather==='snow'?'snow':'battle');updateHints();
}
function saveInterwar(checkpoint,force=false){
  if(!chapter||!checkpoint)return;
  const previous=state.interwarEpisodes?.[chapter.id];
  const structural=!previous||['phase','dialogueId','repairOpen','deliveryAnswered','deliveryDismissed'].some(key=>previous[key]!==checkpoint[key])||JSON.stringify(previous.repairRotations)!==JSON.stringify(checkpoint.repairRotations);
  state.interwarEpisodes||={};state.interwarEpisodes[chapter.id]=checkpoint;
  if(previewMode)interwarPreview=checkpoint;
  if(force||structural||Date.now()-lastInterwarSave>1200){lastInterwarSave=Date.now();if(previewMode){if(!writeInterwarPreview(storage,checkpoint))toast('This visit could not be saved on this device. Keep the tab open to continue.');}else persist();}
}
function startInterwar(fresh=false){
  if(chapter?.activity?.type!=='neighborhood')return;
  closeDialog(false);unmountNarrative();game.pause(true);input.setEnabled(false);unlock();
  const checkpoint=fresh?null:state.interwarEpisodes?.[chapter.id];
  interwarScene?.destroy();state.phase='civilian';persist();
  interwarScene=new InterwarScene($('civilian-screen'),{settings,bindings:input.getAllBindings(),audio,checkpoint,
    onSave:value=>saveInterwar(value),
    onExit:()=>finishInterwar(false),onComplete:()=>finishInterwar(true),
    onSettings:openSettings,
    onHistory:()=>{openDialog('DOCUMENTED CONTEXT',`<h2 id="dialog-title">The years between · the record</h2>${historyPanel(chapter)}`,'history');for(const button of document.querySelectorAll('[data-journal]'))button.onclick=()=>openJournal('sources');}
  });
  saveInterwar(interwarScene.checkpoint(),true);switchScreen('civilian');
}
function finishInterwar(completed){
  if(interwarScene)saveInterwar(interwarScene.checkpoint(),true);
  activityFinished=completed||state.interwarEpisodes?.[chapter.id]?.phase==='complete';
  interwarScene?.setActive(false);audio.pause(false);state.phase='reading';persist();renderChapter();
}
function storyRoute(){
  closeDialog(false);game.pause(true);finishCombat({success:true,storyOnly:true,reason:'You followed the narrative account of this action.',rescued:null,wounded:null,shotsFired:0,seconds:0,objectivesCompleted:[]});
}
function finishCombat(result){
  if(coopBattle)return;
  if(activeOperation){input.setEnabled(false);game.pause(true);lastResult=result;renderOperationResult(result);return;}
  if(fieldTest){input.setEnabled(false);game.pause(true);lastResult=result;openFieldTestControls(result);return;}
  input.setEnabled(false);game.pause(true);lastResult=result;state.phase='debrief';
  if(result.success){const record={chapterId:chapter.id,storyOnly:!!result.storyOnly,rescued:result.rescued,wounded:result.wounded,civilianDeaths:result.civiliansHarmed||0,seconds:result.seconds,reason:result.reason,objectivesCompleted:result.objectivesCompleted||[]};state.encounters=state.encounters.filter(e=>e.chapterId!==chapter.id);state.encounters.push(record);}
  persist();renderDebrief(result);
}
function renderDebrief(result,restore=false){
  unmountNarrative();
  if(!restore){state.storyPositions||={};state.storyPositions[chapter.id+':aftermath']=0;}
  if(result.success&&chapter.presentation&&settings.storyMode!=='brief'){renderStagedDebrief(result);return;}
  closeDialog(false);switchScreen('debrief');const c=chapter;
  $('debrief-screen').innerHTML=`<div class="chapter-topline"><p class="eyebrow">${esc(c.date)} · ${esc(c.location)}</p><p class="eyebrow">${result.storyOnly?'NARRATIVE ROUTE':result.success?'AFTER THE ACTION':'ACTION INTERRUPTED'}</p></div><h2 class="chapter-title">${result.success?'What remains.':'Take a breath.'}</h2><p class="chapter-deck">${esc(result.success?c.title:'You can retry the action, change its difficulty, or continue through the story.')}</p><div class="debrief-columns"><div class="debrief-copy">${result.success?(c.debrief||[c.summary]).map(p=>`<p>${esc(p)}</p>`).join(''):`<p>${esc(result.reason||'Karl was wounded before reaching the objective.')}</p><p>This failure does not determine the history of the war. It is one local encounter in a fictional life.</p>`}${result.success&&c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}<div class="source-links">${sourceLinks(c.sourceIds)}</div></div><aside class="report"><p class="eyebrow">LOCAL FIELD REPORT</p><dl><div><dt>Outcome</dt><dd>${result.storyOnly?'Read as narrative':result.success?'Field objective reached':'Unable to continue'}</dd></div>${result.storyOnly?'':`<div><dt>Time in the field</dt><dd>${Math.floor(result.seconds/60)}m ${result.seconds%60}s</dd></div><div><dt>People recovered</dt><dd>${result.rescued||0}</dd></div><div><dt>Squad wounded</dt><dd>${result.wounded||0}</dd></div><div><dt>Tasks completed</dt><dd>${result.objectivesCompleted?.length||0}</dd></div><div><dt>Civilian deaths</dt><dd>${result.civiliansHarmed||result.civilianDeaths||0}</dd></div>`}</dl><p class="fiction-note" style="margin-top:20px">A completed military objective does not validate the war it serves. The wider events remain as documented.</p></aside></div><div class="chapter-footer"><p>${previewMode?'Exploring this chapter has not changed your campaign save.':'Your journal retains the decisions made before this action.'}</p><div class="brief-actions">${result.success?`<button class="button primary" id="debrief-next">Continue the campaign →</button>`:`<button class="button primary" id="retry-mission">Retry action</button><button class="button secondary" id="failure-story">Follow the story only</button><button class="subtle-button" id="failure-settings">Change difficulty</button>`}</div></div>`;
  $('debrief-next')?.addEventListener('click',advanceChapter);$('retry-mission')?.addEventListener('click',startCombat);$('failure-story')?.addEventListener('click',storyRoute);$('failure-settings')?.addEventListener('click',openSettings);
}
function renderStagedDebrief(result){
  closeDialog(false);unlock();switchScreen('debrief');const c=chapter;
  const scenes=[...(c.debrief||[c.summary]).map((text,index)=>({speaker:'Narrator',heading:index?'What you carry':'After the action',text,stage:'letter',cue:index?'':'paper'})),...(c.aftermath||[])];
  const continuation=`<div class="story-field-report"><p class="eyebrow">${result.storyOnly?'NARRATIVE ROUTE':'LOCAL FIELD REPORT'}</p><h3>${esc(result.storyOnly?'The action, followed through its story.':result.reason||'Orders completed.')}</h3>${result.storyOnly?'':`<dl><div><dt>Time in the field</dt><dd>${Math.floor(result.seconds/60)}m ${result.seconds%60}s</dd></div><div><dt>People recovered</dt><dd>${result.rescued||0}</dd></div><div><dt>Tasks completed</dt><dd>${result.objectivesCompleted?.length||0}</dd></div><div><dt>Civilian deaths</dt><dd>${result.civiliansHarmed||result.civilianDeaths||0}</dd></div></dl>`}${c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}<p class="fiction-note">These local actions and characters are fictional. A completed objective does not validate the war it serves.</p></div><div class="chapter-footer"><p>${previewMode?'Chapter exploration keeps your campaign save unchanged.':'The campaign remembers your decisions.'}</p><button class="button primary" id="debrief-next">Continue the campaign →</button></div>`;
  $('debrief-screen').innerHTML=narrativeMarkup(c,{mode:'aftermath',continueLabel:'Field report',continuation});
  $('debrief-next').onclick=advanceChapter;mountNarrative($('debrief-screen'),scenes,'aftermath','Field report');
}
function advanceChapter(){
  if(chapter.decision&&!state.decisions.some(d=>d.chapterId===chapter.id)){toast('Choose how Karl responds before continuing.');return;}
  completeChapter(state,chapter);
  if(state.chapterIndex>=CHAPTERS.length-1){state.finished=true;state.phase='ending';persist();showEnding();return;}
  state.chapterIndex++;state.phase='reading';persist();startChapter(state.chapterIndex);
}
function showEnding(){
  unmountNarrative();switchScreen('debrief');$('debrief-screen').innerHTML=`<p class="eyebrow">1945 · THE END OF THIS CAMPAIGN</p><h2 class="chapter-title">An account, not an absolution.</h2><p class="chapter-deck">The war has ended. The people affected by it do not become footnotes to Karl's change of heart.</p><div class="debrief-copy ending-account">${endingAccount(state).map(p=>`<p>${esc(p)}</p>`).join('')}</div><section class="ending-ledger"><h3>Your recorded choices</h3>${ledgerMarkup()}</section><div class="chapter-footer"><p>Historical fiction · ${CHAPTERS.length} chapters · Sources remain available in the journal.</p><div class="brief-actions"><button class="button secondary" id="end-export">Download journal</button><button class="button primary" id="end-home">Return home →</button></div></div>`;$('end-export').onclick=downloadJournal;$('end-home').onclick=showHome;
}
function updateHud(next){
  if(next.order&&next.order!==hud?.order||hud&&next.objective!==hud.objective)$('orders-unread').hidden=false;
  hud=next;$('hud-stance').hidden=next.stance!=='Crouched';$('hud-objective').textContent=next.objective;$('hud-progress').textContent=next.fieldTest?`FIELD TEST · ${next.weaponLabel}`:`${next.operationStage?'ORDER':'TASK'} ${next.progress} · ${next.distance??0} m`;
  $('hud-compact-objective').textContent=compactObjective(next.objective);$('hud-compact-progress').textContent=next.fieldTest?`TEST · ${next.weaponLabel}`:`${next.progress} · ${next.distance??0} m`;
  $('orders-button').setAttribute('aria-label',`Current objective: ${next.objective}. ${coopBattle?'Read orders. The shared battle continues.':'Read orders and pause the action.'}`);
  $('hud-interaction').textContent=next.interaction||'';$('hud-health').textContent=next.health;$('health-fill').style.width=Math.max(0,next.health)+'%';$('health-fill').style.background=next.health<30?'#cf8e6a':'#b9c897';
  $('hud-ammo').textContent=next.ammo;$('hud-reserve').textContent=next.unlimitedReserve?'∞':next.reserve;$('hud-reload').textContent=next.reloading?'RELOADING':next.cycling?'WORKING BOLT':next.weaponLabel||'RIFLE';
  $('bolt-cycle').hidden=!next.cycling&&!next.reloading;$('bolt-fill').style.width=Math.round(100*(next.reloading?next.reloadProgress:next.cycleProgress||0))+'%';$('hud-smoke').textContent=next.smokes;
  const total=Array.isArray(next.squad)?next.squad.length:2;const alive=Array.isArray(next.squad)?next.squad.filter(a=>!a.down).length:2;
  $('hud-squad').textContent=total?`${alive}/${total} · ${({hold:'Holding',follow:'Following',move:'Moving to order',assist:'Assisting'}[next.squadMode]||'Following')}`:next.operationStage?'Under orders':'Moving alone';
  $('hud-squad-count').textContent=`${alive}/${total}${next.squadMode==='hold'?' · Hold':''}`;document.querySelector('.squad-block').dataset.empty=String(!total);
  document.querySelector('.squad-block .status-label').textContent=next.operationStage&&!next.commandAvailable?'POSTING':'SQUAD';
  const commands=next.commandAvailable!==false&&total>0;
  for(const button of $('touch-controls').querySelectorAll('[data-action="regroup"],[data-action="hold"],[data-action="orders"]')){button.hidden=!commands;button.disabled=!commands;}
  $('squad-command-button').hidden=!commands&&!coopBattle;
  $('controlled-soldier').textContent=commands||coopBattle?next.controlledName||'Karl':'';
  $('field-orders').hidden=!next.operationStage;
  if(next.operationStage){
    $('order-officer').textContent=next.commandAvailable?'YOUR SECTION':next.officer||'NCO ORDERS';
    $('order-stage').textContent=String(next.operationStage).replaceAll('-',' ');
    if($('order-text').textContent!==next.order){$('order-text').textContent=next.order||'';$('field-orders').classList.remove('order-new');if(!settings.reducedMotion){void $('field-orders').offsetWidth;$('field-orders').classList.add('order-new');}}
    $('order-pressure').textContent=[next.friendlyCount!==undefined?`${next.friendlyCount} infantry in the line`:'',next.wave?.current?`Wave ${next.wave.current} / ${next.wave.total}`:'',Number.isFinite(next.holdRemaining)&&next.holdRemaining>0?`Hold ${Math.ceil(next.holdRemaining)}s`:''].filter(Boolean).join(' · ');
  }
  updateActionCue();
}
function updateHints(){if(!input)return;interwarScene?.setBindings(input.getAllBindings());const b=input.getBindings(),commands=chapter?.mission?.squadSize!==0;$('desktop-hints').innerHTML=`<kbd>${esc(bindingLabel(b.interact))}</kbd> Hold to help &nbsp; <kbd>${esc(bindingLabel(b.reload))}</kbd> Reload &nbsp; <kbd>${esc(bindingLabel(b.smoke))}</kbd> Smoke<br>${commands?`<kbd>${esc(bindingLabel(b.regroup))}</kbd> Regroup &nbsp; `:''}<kbd>${esc(bindingLabel(b.crouch))}</kbd> ${settings.crouchMode==='hold'?'Hold crouch':'Toggle crouch'} &nbsp; <kbd>${esc(bindingLabel(b.map))}</kbd> Map &nbsp; <kbd>Esc</kbd> Pause`;}
function measureBattleLayout(){
  if(screen!=='game'||!input.enabled)return;
  const rect=canvas.getBoundingClientRect(),touch=$('touch-controls').classList.contains('has-touch');
  if(!touch){const key=`${rect.width}:${rect.height}:desktop`;if(battleLayoutKey&&key!==battleLayoutKey)input.clear({preserveCrouch:true});battleLayoutKey=key;game.setViewLayout({touch:false});return;}
  const top=document.querySelector('.mission-hud').getBoundingClientRect().bottom-rect.top+12;
  const pads=[...$('touch-controls').querySelectorAll('.touch-stick,.touch-actions')].filter(el=>!el.hidden&&el.getBoundingClientRect().height>0);
  if(!pads.length)return;
  const controlTop=pads.length?Math.min(...pads.map(el=>el.getBoundingClientRect().top)):rect.bottom-150;
  const key=[rect.width,rect.height,rect.left,rect.top,...pads.flatMap(el=>{const b=el.getBoundingClientRect();return[b.x,b.y,b.width,b.height];})].map(n=>Math.round(n*10)/10).join(':');
  if(battleLayoutKey&&key!==battleLayoutKey)input.clear({preserveCrouch:true});battleLayoutKey=key;
  game.setViewLayout({touch:true,insets:{top:Math.max(58,Math.min(top,rect.height*.24)),bottom:Math.max(110,rect.bottom-controlTop+12),left:12,right:12}});
}
function frame(now){
  const dt=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;
  const interval=settings.frameLimit?1000/settings.frameLimit:0,draw=!lastDraw||!interval||now-lastDraw>=interval-.8;
  if(!$('overlay').open&&!document.hidden){
    if(screen==='game'){const controls=input.sample(dt);if(coopBattle)updateCoopBattle(dt,controls);else game.update(dt,controls);if(screen==='game'&&draw)game.render();}
    else if(screen==='civilian'){interwarScene?.update(dt);if(draw)interwarScene?.render(dt);}
    else if(draw&&screen==='home')opening.render(now);else if(draw)narrativePlayer?.render(now);
    if(draw){lastDraw=now;frameSamples++;}
  }
  if(settings.showFPS&&now-frameSampleTime>900){const fps=frameSamples*1000/Math.max(1,now-frameSampleTime);$('performance-readout').textContent=`${Math.round(fps)} FPS · Canvas 2D · ${canvas.width} × ${canvas.height}`;frameSampleTime=now;frameSamples=0;}
  requestAnimationFrame(frame);
}

function openDialog(eyebrow,html,view){
  if(coopBattle){coop.client.sendInput({crouch:input.actionActive('crouch')});coop.client.clearInput({preserveCrouch:settings.crouchMode==='toggle'&&!coopResult});coopOrderInput={regroup:false,hold:false};}
  settingsPanel?.destroy();settingsPanel=null;audio.stopTest?.();cancelMoveOrder();
  if(screen==='civilian'&&interwarScene){saveInterwar(interwarScene.checkpoint(),true);interwarScene.setActive(false);}
  input.setEnabled(false,{preserveCrouch:screen==='game'});game.pause(true);narrativePlayer?.setActive(false);pendingBinding=null;dialogView=view;$('dialog-eyebrow').textContent=eyebrow;$('dialog-content').innerHTML=html;
  if(!$('overlay').open)$('overlay').showModal();$('overlay').scrollTop=0;audio.pause(true);
}
function closeDialog(resume=true){
  if(resume&&dialogView==='settings'&&settingsReturn){const back=settingsReturn;settingsReturn=null;back();return;}
  if(resume&&!coopBattle&&coop.active&&['coop-entry','coop-room','coop-invite'].includes(dialogView)){coop.leave();return;}
  if(resume&&coopBattle&&coopResult){renderCoopResult();return;}
  if(resume&&screen==='game'&&activeOperation&&game.finished){renderOperationResult(lastResult);return;}
  if(resume&&screen==='game'&&fieldTest&&game.finished){openFieldTestControls(lastResult);return;}
  settingsPanel?.destroy();settingsPanel=null;audio.stopTest?.();
  pendingBinding=null;dialogView='';if($('overlay').open)$('overlay').close();
  if(resume&&screen==='game'){game.pause(false);input.setEnabled(true);measureBattleLayout();audio.pause(false);canvas.focus({preventScroll:true});}
  else if(resume&&screen==='civilian'){audio.pause(false);interwarScene?.setActive(true);}
  else if(resume){audio.pause(false);narrativePlayer?.setActive(true);}
}
function openPause(){
  if(screen==='civilian'){interwarScene?.openPause();return;}
  if(screen!=='game')return;
  if(coopBattle){openCoopPause();return;}
  if(fieldTest){openFieldTestControls();return;}
  if(activeOperation&&game.finished){renderOperationResult(lastResult);return;}
  openDialog('MISSION PAUSED',`<h2 id="dialog-title">${esc(chapter.title)}</h2><p class="dialog-intro">${esc(chapter.date)} · ${esc(chapter.location)}</p><p class="pause-stats">${esc(hud?.objective||chapter.mission.objective)}<br>Progress saves between chapters. Returning home restarts this action from its briefing.</p><div class="dialog-actions"><button class="button primary" id="resume-mission">Resume</button><button class="button secondary" id="pause-orders">Current orders</button><button class="button secondary" id="pause-map">Field map</button><button class="button secondary" id="pause-settings">Settings</button><button class="button secondary" id="pause-journal">Journal</button></div><div class="dialog-actions"><button class="subtle-button" id="pause-story">Follow this action as story</button><button class="subtle-button" id="pause-retry">Restart action</button><button class="subtle-button" id="pause-home">Return home</button></div>`,'pause');
  $('resume-mission').onclick=()=>closeDialog();$('pause-orders').onclick=openOrders;$('pause-map').onclick=openMap;$('pause-settings').onclick=openSettings;$('pause-journal').onclick=()=>openJournal();$('pause-story').onclick=storyRoute;$('pause-retry').onclick=startCombat;$('pause-home').onclick=showHome;
}
function openOrders(){
  if(screen!=='game'||!hud)return;
  $('orders-unread').hidden=true;
  const pressure=[Number.isFinite(hud.friendlyCount)?`${hud.friendlyCount} infantry in the line`:'',hud.wave?.current?`Wave ${hud.wave.current} / ${hud.wave.total}`:'',hud.holdRemaining>0?`Hold ${Math.ceil(hud.holdRemaining)}s`:''].filter(Boolean).join(' · ');
  openDialog(coopBattle?'CO-OP · ORDERS · BATTLE CONTINUES':'ACTION PAUSED',`<h2 id="dialog-title">Current orders</h2><p class="dialog-intro">${esc(chapter.date)} · ${esc(chapter.title)}</p><h3 class="orders-objective">${esc(hud.objective)}</h3><p class="orders-metadata">${esc(hud.progress)} · ${esc(hud.distance??0)} m${pressure?' · '+esc(pressure):''}</p>${hud.interaction?`<p class="orders-condition">${esc(hud.interaction)}</p>`:''}${hud.order?`<section class="orders-detail"><p class="eyebrow">${esc(hud.officer||'FIELD ORDERS')} · ${esc(String(hud.operationStage||'').replaceAll('-',' '))}</p><p class="order-copy">${esc(hud.order)}</p></section>`:`<p>${esc(chapter.mission.objective||'Follow the amber field marker.')}</p>`}${lastFieldMessage&&!isSpokenOrder(lastFieldMessage)?`<p class="orders-message"><strong>Last field message:</strong> ${esc(lastFieldMessage)}</p>`:''}<p class="orders-message">Condition ${esc(hud.health)} · Ammunition ${esc(hud.ammo)} / ${esc(hud.reserve)} · ${esc($('hud-squad').textContent)}</p><div class="dialog-actions"><button class="button primary" id="orders-resume">Return to field</button><button class="button secondary" id="orders-map">Field map</button><button class="button secondary" id="orders-journal">Journal</button><button class="button secondary" id="orders-menu">Mission menu</button></div>`,'orders');
  $('orders-resume').onclick=()=>closeDialog();$('orders-map').onclick=openMap;$('orders-journal').onclick=()=>openJournal();$('orders-menu').onclick=openPause;
}
function openMap(){
  if(screen==='civilian'){interwarScene?.openMap();return;}
  if(screen!=='game'){openCampaign();return;}
  const snap=game.getSnapshot();if(!snap)return;
  openDialog('FIELD MAP',`<h2 id="dialog-title">The immediate sector</h2><p class="dialog-intro">Amber marks your task. Blue marks your position and squad. Combatants appear only when you can currently see them.</p><canvas id="sector-map" width="760" height="490" style="width:100%;height:auto;border:1px solid #687554" aria-label="Sector sketch with your position and current objective"></canvas><ol>${snap.tasks.map((t,i)=>`<li class="${i<snap.taskIndex?'muted':''}">${esc(t.label)}${t.done?' · complete':''}</li>`).join('')}</ol><button class="button primary" id="map-return">Return to field →</button>`,'map');
  const g=$('sector-map').getContext('2d'),world=game.world,sx=760/world.width,sy=490/world.height;g.drawImage(game.mapCanvas,0,0,760,490);
  for(const o of world.obstacles){g.fillStyle=o.opaque?'#252d25':'#817a5e';g.fillRect(o.x*sx,o.y*sy,o.w*sx,o.h*sy);}
  const dot=(p,color,r)=>{g.fillStyle=color;g.beginPath();g.arc(p.x*sx,p.y*sy,r,0,Math.PI*2);g.fill();};snap.squad.forEach(s=>dot(s,'#9baed0',4));snap.enemies.filter(e=>e.visible).forEach(e=>dot(e,'#c78562',3));dot(snap.player,'#b5d6df',6);
  snap.tasks.forEach((t,i)=>{dot(t,t.done?'#81956e':i===snap.taskIndex?'#f3ca80':'#c0bca6',7);g.fillStyle='#151d14';g.font='bold 10px monospace';g.textAlign='center';g.fillText(i+1,t.x*sx,t.y*sy+3);});$('map-return').onclick=()=>closeDialog();
}
function openFieldTests(){
  if(fieldTest)showHome();
  openDialog('FIELD TESTS',`<h2 id="dialog-title">Go straight to the part you want to test.</h2><p class="dialog-intro">Repeatable scenarios with no story prerequisite. Pause a test to reset it, switch equipment where available, or choose another. Your campaign checkpoint is kept separately.</p>${FIELD_TEST_GROUPS.map(group=>`<section class="field-test-group"><h3>${esc(group.title)}</h3><p>${esc(group.description)}</p><div class="field-test-grid">${FIELD_TESTS.filter(test=>test.group===group.id).map(test=>`<button class="field-test-card" data-field-test="${test.id}"><span class="eyebrow">${esc(test.era)} · ${test.year}</span><strong>${esc(test.title)}</strong><span>${esc(test.description)}</span><small>${test.focus.map(esc).join(' · ')}</small><b>Enter test</b></button>`).join('')}</div></section>`).join('')}`,'field-tests');
  for(const button of document.querySelectorAll('[data-field-test]'))button.onclick=()=>startFieldTest(button.dataset.fieldTest);
}
function openFieldTestIntro(id){
  const test=getFieldTest(id);if(!test)return;
  openDialog('DIRECT FIELD TEST',`<h2 id="dialog-title">${esc(test.title)}</h2><p class="dialog-intro">${esc(test.description)}</p><ul>${test.checks.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><p class="fiction-note">This is an isolated playtest. Starting it does not advance or replace your campaign.</p><div class="dialog-actions"><button class="button primary" id="launch-direct-test">Enter test</button><button class="button secondary" id="choose-field-test">All field tests</button></div>`,'field-test-intro');
  $('launch-direct-test').onclick=()=>startFieldTest(id);$('choose-field-test').onclick=openFieldTests;
}
function startFieldTest(id,weapon){
  const test=getFieldTest(id);if(!test)return;
  if(weapon&&test.options.weaponChoices?.includes(weapon))test.mission.weapon=weapon;
  activeOperation=null;fieldTest=test;previewMode=true;state=structuredClone(save||freshCampaign());lastResult=null;
  chapter={id:'field-test:'+id,year:test.year,date:String(test.year),title:test.title,location:'Isolated field test',mission:test.mission};
  startCombat();
}
function openFieldTestControls(result=null){
  if(!fieldTest)return;
  result||=game.finished?lastResult||{reason:'This test run has ended. Restart to continue.'}:null;
  const test=fieldTest,profile=game.weapon,weaponChoices=test.options.weaponChoices||[];
  openDialog(result?'FIELD TEST INTERRUPTED':'FIELD TEST PAUSED',`<h2 id="dialog-title">${esc(test.title)}</h2><p class="dialog-intro">${esc(result?.reason||test.description)}</p><ul class="field-test-checks">${test.checks.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><dl class="field-test-readout"><div><dt>Equipment</dt><dd id="field-equipment">${esc(profile.label)} · ${profile.capacity} rounds</dd></div><div><dt>Test time</dt><dd>${Math.round(game.time)} s</dd></div><div><dt>Shots fired</dt><dd>${game.stats.shotsFired}</dd></div><div><dt>Squad</dt><dd>${game.squad.filter(a=>a.health>0).length} / ${game.squad.length}</dd></div></dl>${weaponChoices.length>1?`<div class="setting-row"><label for="field-weapon">Weapon comparison<small>Refills this weapon; your position and targets stay in place.</small></label><select id="field-weapon">${weaponChoices.map(id=>`<option value="${id}" ${id===profile.id?'selected':''}>${esc(WEAPON_PROFILES[id].label)}</option>`).join('')}</select></div>`:''}<div class="setting-row"><label for="field-casualty-detail">Casualty detail<small>Full includes blood and severe blast injuries. Reduced keeps complete clothed bodies.</small></label><select id="field-casualty-detail"><option value="full" ${settings.casualtyDetail==='full'?'selected':''}>Full</option><option value="reduced" ${settings.casualtyDetail==='reduced'?'selected':''}>Reduced</option></select></div><div class="dialog-actions">${result?'':'<button class="button primary" id="test-resume">Return to test</button>'}<button class="button secondary" id="test-reset">Restart same test</button>${test.options.enemyBehavior==='stationary-targets'?'<button class="button secondary" id="test-reset-targets">Reset targets</button>':''}${test.options.testCharge?'<button class="button secondary" id="test-charge">Detonate test charge</button>':''}<button class="button secondary" id="test-settings">Settings & controls</button></div><div class="dialog-actions"><button class="subtle-button" id="test-switch">Choose another test</button><button class="subtle-button" id="test-home">Return home</button></div><p class="fiction-note">Reset uses the same layout and starting conditions. This test never writes a campaign outcome.</p>`,'field-test-controls');
  $('test-resume')?.addEventListener('click',()=>closeDialog());
  $('test-reset').onclick=()=>startFieldTest(test.id,game.weapon.id);
  $('test-reset-targets')?.addEventListener('click',()=>{game.resetPracticeTargets();closeDialog();});
  $('test-charge')?.addEventListener('click',()=>{closeDialog();game.explode({...test.options.testCharge});game.render();});
  $('test-switch').onclick=openFieldTests;$('test-home').onclick=showHome;$('test-settings').onclick=openSettings;
  $('field-weapon')?.addEventListener('change',event=>{audio.stopTransientSounds();if(game.setWeapon(event.target.value)){test.mission.weapon=event.target.value;$('field-equipment').textContent=`${game.weapon.label} · ${game.weapon.capacity} rounds`;}});
  $('field-casualty-detail').onchange=event=>{settings.casualtyDetail=event.target.value;applySettings();};
}
function renderBriefChapter(){
  switchScreen('chapter');const c=chapter,chosen=state.decisions.find(d=>d.chapterId===c.id),needsChoice=c.decision&&!chosen;
  $('chapter-screen').innerHTML=`<div class="chapter-topline"><p class="eyebrow">${esc(c.date)} · ${esc(c.location)}</p><span class="eyebrow">BRIEF STORY</span></div><h2 class="chapter-title">${esc(c.title)}</h2><p class="chapter-deck">${esc(c.summary)}</p><div id="decision-area">${decisionMarkup(c)}</div>${c.mission?briefMarkup(c,needsChoice):`${c.kind==='ending'?`<div class="debrief-copy ending-account">${endingAccount(state).map(text=>`<p>${esc(text)}</p>`).join('')}</div>`:''}${c.reflection?`<p class="reflection">${esc(c.reflection)}</p>`:''}<div class="chapter-footer"><p>Personal choices still shape the campaign.</p><button class="button primary" id="chapter-next" ${needsChoice?'disabled':''}>Continue →</button></div>`}<div class="brief-story-more"><button class="subtle-button" id="read-full-chapter">Read the full scene${c.activity?' & optional activity':''}</button><details><summary>Historical context & sources</summary>${historyPanel(c)}</details></div>`;
  $('read-full-chapter').onclick=()=>renderChapter(true);bindChapterActions();
}
function appendOptionalOperations(root){
  if(!chapter||activeOperation||root.querySelector('.operation-dispatches'))return;
  const options=availableOperations(state.flags).filter(o=>o.anchorChapterId===chapter.id);
  if(!options.length)return;
  const section=document.createElement('section');section.className='operation-dispatches';
  section.innerHTML=`<p class="eyebrow">OPTIONAL FIELD DISPATCHES</p><h3>Other field accounts</h3><p>Play these local actions, or continue Karl’s chapter. Separate viewpoints are identified below.</p>${options.map(o=>`<button class="dispatch-link" data-dispatch="${o.id}"><span><strong>${esc(o.theaterLabel)} · ${esc(o.title)}</strong><small>${esc(o.date)} · ${esc(o.viewpoint.name)}${o.viewpoint.kind==='parallel'?' · parallel account':''}</small></span><span>${state.encounters.some(e=>e.chapterId==='operation:'+o.id)?'Revisit':'Play'}</span></button>`).join('')}`;
  root.append(section);for(const button of section.querySelectorAll('[data-dispatch]'))button.onclick=()=>openOperationIntro(button.dataset.dispatch,true);
}
function openOperations(){
  if(screen==='game')showHome();
  openDialog('OPERATIONS · DIRECT PLAY',`<h2 id="dialog-title">Choose the ground.</h2><p class="dialog-intro">Every operation is available immediately. These replays keep your campaign checkpoint and choices separate. Optional dispatches also appear in the campaign where their dates and viewpoints belong.</p><div class="operation-presentation"><label for="operation-story">Campaign presentation</label><select id="operation-story"><option value="full" ${settings.storyMode==='full'?'selected':''}>Full story · scenes and field actions</option><option value="brief" ${settings.storyMode==='brief'?'selected':''}>Brief story · orders and personal choices</option></select></div><h3 class="settings-section">The opening war & Karl’s route</h3><div class="operation-list">${CHAPTERS.map((c,i)=>({c,i})).filter(({c})=>c.mission).map(({c,i})=>`<button class="operation-route" data-quick-chapter="${i}"><span>${esc(c.date)}</span><strong>${esc(c.title)}</strong><small>${esc(c.location)}</small><b>Open action</b></button>`).join('')}</div><h3 class="settings-section">Wider fronts · optional accounts</h3><div class="operation-grid">${OPERATIONS.map(o=>`<button class="operation-card terrain-${esc(o.mission.terrain)}" data-operation="${o.id}"><span class="operation-card-date">${esc(o.date)}</span><span class="operation-theater">${esc(o.theaterLabel)}</span><strong>${esc(o.title)}</strong><span>${esc(o.summary)}</span><small>${esc(o.viewpoint.name)} · ${o.viewpoint.kind==='parallel'?'Parallel account':'Karl’s service route'}</small><b>Field briefing</b></button>`).join('')}</div>`,'operations');
  $('operation-story').onchange=event=>{settings.storyMode=event.target.value;applySettings();};
  for(const button of document.querySelectorAll('[data-operation]'))button.onclick=()=>openOperationIntro(button.dataset.operation);
  for(const button of document.querySelectorAll('[data-quick-chapter]'))button.onclick=()=>{startChapter(Number(button.dataset.quickChapter),true);if(!chapter.decision||state.decisions.some(d=>d.chapterId===chapter.id))startCombat();};
}
function openOperationIntro(id,linked=false){
  const o=getOperation(id);if(!o)return;lastOperationIntro={id,linked};
  if(linked&&!availableOperations(state.flags).some(item=>item.id===id))return;
  const story=settings.storyMode==='full'?sceneMarkup(o.briefing):'';
  openDialog(linked?'OPTIONAL CAMPAIGN DISPATCH':'STANDALONE OPERATION',`<p class="eyebrow">${esc(o.date)} · ${esc(o.theaterLabel)}</p><h2 id="dialog-title">${esc(o.title)}</h2><p class="dialog-intro">${esc(o.summary)}</p><div class="operation-viewpoint"><strong>${esc(o.viewpoint.name)}</strong><span>${esc(o.viewpoint.role)}${o.viewpoint.kind==='parallel'?' · a separate fictional account':''}</span></div>${story}<section class="mission-brief"><p class="eyebrow">FIELD ORDERS</p><h3>${esc(o.mission.objective)}</h3><ol>${o.mission.tasks.map(t=>`<li>${esc(t.label)}</li>`).join('')}</ol><div class="control-legend">${controlLegend()}</div><div class="dialog-actions"><button class="button primary" id="launch-operation">Enter operation</button><button class="button secondary" id="operation-host">Host with friends</button><button class="button secondary" id="operation-settings">Settings</button><button class="subtle-button" id="operation-back">${linked?'Return to chapter':'Choose another operation'}</button></div></section><details class="operation-history"><summary>Historical record & fiction</summary>${o.facts.map(f=>`<p>${esc(f.text)}</p><div class="source-links">${sourceLinks(f.sourceIds)}</div>`).join('')}<p class="fiction-note">${esc(o.fictionNote)}</p></details>`,'operation-brief');
  $('launch-operation').onclick=()=>startOperation(id,{linked});$('operation-host').onclick=()=>openCoop({battleId:id});$('operation-settings').onclick=openSettings;$('operation-back').onclick=()=>linked?closeDialog():openOperations();
}
function startOperation(id,{linked=false,returnContext=null}={}){
  const o=getOperation(id);if(!o)return;
  const context=returnContext||(linked?{state,chapter,previewMode,screen,result:lastResult}:null);
  activeOperation={data:o,returnContext:context,recorded:false};fieldTest=null;previewMode=true;state=structuredClone(context?.state||save||freshCampaign());lastResult=null;
  chapter={id:'operation:'+o.id,year:o.year,date:o.date,title:o.title,location:o.location,mission:o.mission};startCombat();
}
function renderOperationResult(result){
  const active=activeOperation;if(!active)return;const o=active.data;game.finished=true;game.active=false;
  if(result?.success&&active.returnContext&&!active.recorded){
    const original=active.returnContext.state;original.encounters=original.encounters.filter(e=>e.chapterId!=='operation:'+o.id);original.encounters.push({chapterId:'operation:'+o.id,seconds:result.seconds,wounded:result.wounded,rescued:result.rescued,civilianDeaths:result.civiliansHarmed||0,reason:result.reason});active.recorded=true;
    if(!active.returnContext.previewMode){save=original;writeSave(storage,original);}
  }
  openDialog(result?.success?'AFTER THE OPERATION':'OPERATION INTERRUPTED',`<h2 id="dialog-title">${esc(o.title)}</h2><p class="dialog-intro">${esc(result?.reason||'The action has ended.')}</p>${result?.success?o.debrief.map(p=>`<p>${esc(p)}</p>`).join(''):''}<dl class="field-test-readout"><div><dt>Time in the field</dt><dd>${Math.round(result?.seconds||game.time)} s</dd></div><div><dt>Tasks completed</dt><dd>${result?.objectivesCompleted?.length||0} / ${o.mission.tasks.length}</dd></div><div><dt>Civilians in shelter</dt><dd>${game.world.civilians?.filter(c=>c.status==='sheltered').length||0}</dd></div><div><dt>Civilian deaths</dt><dd>${result?.civiliansHarmed||0}</dd></div></dl><div class="dialog-actions"><button class="button primary" id="operation-done">${active.returnContext?'Return to Karl’s chapter':'Choose another operation'} →</button><button class="button secondary" id="operation-retry">Restart operation</button><button class="button secondary" id="result-settings">Settings</button><button class="subtle-button" id="operation-home">Home</button></div><div class="source-links">${sourceLinks(o.sourceIds)}</div>`,'operation-result');
  $('operation-done').onclick=leaveOperation;$('operation-retry').onclick=()=>startOperation(o.id,{returnContext:active.returnContext});$('result-settings').onclick=openSettings;$('operation-home').onclick=showHome;
}
function leaveOperation(){
  const context=activeOperation?.returnContext;activeOperation=null;game.pause(true);closeDialog(false);
  if(!context){showHome();openOperations();return;}
  state=context.state;chapter=context.chapter;previewMode=context.previewMode;lastResult=context.result;
  if(context.screen==='debrief'&&lastResult)renderDebrief(lastResult,true);else renderChapter();
}
function openSquadOrders(){
  if(coopBattle){openCoopSquad();return;}
  if(screen!=='game'||!game.commandAvailable)return;input.clear({preserveCrouch:true});
  openDialog('SQUAD · ACTION PAUSED',`<h2 id="dialog-title">Your section</h2><p class="dialog-intro">Give one clear order, or take control of another soldier. Health, equipment and ammunition stay with that person.</p><div class="squad-roster">${game.roster.map((a,i)=>`<button class="roster-soldier ${a===game.player?'selected':''}" data-soldier="${i}" ${a.health<=0?'disabled':''}><span class="eyebrow">${a===game.player?'CONTROLLING':a.health<=0?'WOUNDED':String(i+1).padStart(2,'0')}</span><strong>${esc(a.name)}</strong><span>${esc(WEAPON_PROFILES[a.weapon]?.shortLabel||a.weapon)} · ${a.ammo} rounds</span><small>Condition ${Math.max(0,Math.ceil(a.health))}</small><i style="--condition:${Math.max(0,a.health)}%"></i></button>`).join('')}</div><div class="squad-orders-grid"><button class="button secondary" data-squad-command="move">Move to a point <small>Select ground for the squad</small></button><button class="button secondary" data-squad-command="follow">Regroup <small>Follow the controlled soldier</small></button><button class="button secondary" data-squad-command="hold">Hold <small>Watch independent sectors</small></button><button class="button secondary" data-squad-command="assist">Assist <small>Send help to the wounded</small></button></div><div class="dialog-actions"><button class="button primary" id="squad-resume">Return to field</button><button class="button secondary" id="squad-map">Field map</button></div>`,'squad');
  for(const button of document.querySelectorAll('[data-soldier]'))button.onclick=()=>switchSoldier(Number(button.dataset.soldier));
  for(const button of document.querySelectorAll('[data-squad-command]'))button.onclick=()=>{if(button.dataset.squadCommand==='move')beginMoveOrder();else{closeDialog();input.clear({preserveCrouch:true});issueSquadOrder(button.dataset.squadCommand);}};
  $('squad-resume').onclick=()=>closeDialog();$('squad-map').onclick=openMap;
}
function switchSoldier(index){
  if(coopBattle){selectCoopSoldier(index);return;}
  if(screen!=='game'||!game.commandAvailable)return;input.clear();audio.stopTransientSounds();
  if($('overlay').open)closeDialog();cancelMoveOrder();
  const changed=index===undefined?game.cycleSoldier():game.selectSoldier(index);
  if(changed){input.clear();measureBattleLayout();game.render();}
}
function beginMoveOrder(point){
  if(screen!=='game'||!game.commandAvailable||game.finished)return;
  if(coopBattle&&!coop.canCommand){toast('The section leader gives AI squad orders. You control your own soldier.');return;}
  input.clear({preserveCrouch:true});if($('overlay').open)closeDialog();
  if(point?.immediate){issueSquadOrder('move',game.screenToWorld(point.x*game.viewport.w,point.y*game.viewport.h));return;}
  if(coopBattle){coop.client.sendInput({crouch:input.actionActive('crouch')});coop.client.clearInput({preserveCrouch:settings.crouchMode==='toggle'});}
  $('command-placement').querySelector('span').textContent=coopBattle?'Choose reachable ground. The shared battle continues.':'Choose reachable ground. The action is paused.';
  commandPlacement=true;input.setEnabled(false,{preserveCrouch:true});game.pause(true);audio.pause(true);$('command-placement').hidden=false;canvas.classList.add('placing-command');
}
function cancelMoveOrder(resume=false){
  const wasPlacing=commandPlacement;commandPlacement=false;$('command-placement').hidden=true;canvas.classList.remove('placing-command');
  if(wasPlacing&&resume&&screen==='game'&&!$('overlay').open){input.clear({preserveCrouch:true});input.setEnabled(true);game.pause(false);audio.pause(false);measureBattleLayout();}
}
canvas.addEventListener('pointerdown',event=>{
  if(!commandPlacement)return;event.preventDefault();event.stopImmediatePropagation();const rect=canvas.getBoundingClientRect(),point=game.screenToWorld(event.clientX-rect.left,event.clientY-rect.top);
  cancelMoveOrder(true);issueSquadOrder('move',point);game.render();
},true);
window.addEventListener('keydown',event=>{if(commandPlacement&&event.code==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancelMoveOrder(true);}},true);

function issueSquadOrder(type,point){
  if(!coopBattle)return game.issueSquadOrder(type,point);
  if(!game.commandAvailable){toast('Follow the NCO’s orders. Section command is not available in this action.');return false;}
  if(!coop.canCommand){toast('The section leader commands AI companions. Your soldier stays under your control.');return false;}
  coop.run(()=>coop.client.order(type,point));return true;
}
function openCoop(options={}){
  if(!coop.active&&screen==='game')showHome();
  coop.open(options);
}
function startCoopBattle(spec,actorId,difficulty){
  coopBattle=true;coopSpec=spec;coopResult=null;fieldTest=null;activeOperation=null;previewMode=true;
  state=structuredClone(save||freshCampaign());chapter={id:'coop:'+spec.id,title:spec.title,date:spec.date||String(spec.year),year:spec.year,location:spec.location||'Field action',mission:spec.mission};
  closeDialog(false);unmountNarrative();settingsReturn=null;input.clear();coopOrderInput={regroup:false,hold:false};unlock();
  recentFieldCue='';lastFieldMessage='';clearTimeout(fieldTimer);$('field-message').classList.remove('visible');$('orders-unread').hidden=true;hud=null;
  document.body.classList.add('coop-active');switchScreen('game');
  $('hud-chapter').textContent=chapter.date+' · '+chapter.title;
  initializeCoopView(game,{...spec,difficulty},actorId);
  input.setEnabled(true);game.pause(false);audio.setAmbience(spec.mission.weather==='rain'?'rain':spec.mission.weather==='snow'?'snow':'battle');
  updateHints();updateCoopStatus(coop.connection,coop.room);
  $('pause-button').setAttribute('aria-label','Open session menu. The shared battle continues.');$('pause-button').querySelector('span').textContent='Menu';
}
function resetCoopBattle(){
  coopBattle=false;coopResult=null;coopSpec=null;fieldTest=null;activeOperation=null;previewMode=false;state=save||freshCampaign();chapter=null;
  input.clear();game.pause(true);game.active=false;document.body.classList.remove('coop-active');
  $('pause-button').setAttribute('aria-label','Pause mission');$('pause-button').querySelector('span').textContent='Pause';$('coop-status-button').hidden=true;
  closeDialog(false);switchScreen('home');audio.pause(false);
}
function updateCoopBattle(dt,controls){
  if(commandPlacement||!input.enabled){coop.client.update(dt);updateCoopView(game,dt,{crouch:input.actionActive('crouch')});return;}
  if(!coop.connected||coopResult)controls={};
  const networkInput=coopNetworkInput(controls,game,settings);
  if(controls.regroup&&!coopOrderInput.regroup)issueSquadOrder('follow');
  if(controls.hold&&!coopOrderInput.hold)issueSquadOrder('hold');
  coopOrderInput={regroup:!!controls.regroup,hold:!!controls.hold};
  coop.client.update(dt,networkInput);updateCoopView(game,dt,Number.isFinite(controls.aimAngle)?{...controls,aimAngle:networkInput.aimAngle}:controls);
}
function updateCoopStatus(connection,room){
  const button=$('coop-status-button');if(!button)return;
  button.hidden=!coopBattle;
  const connected=room?.players?.filter(p=>p.connected).length||0;
  button.textContent=connection?.status==='reconnecting'?'Reconnecting…':connection?.status==='connected'?`Co-op · ${connected}/3`:'Co-op · connecting';
  button.title=room?`Room ${room.code} · ${connection?.rtt?Math.round(connection.rtt)+' ms · ':''}Open session`:'Open session';
}
function playCoopEvents(events){
  if(!coopBattle)return;
  for(const event of events){
    if(event.type==='event'){if(!$('overlay').open)fieldMessage(event.text);continue;}
    if(event.type!=='sound'||document.hidden||$('overlay').open)continue;
    const sound=localCoopSound(event,game);audio.sound(sound.kind,sound.volume,sound.detail);
  }
}
function finishCoopBattle(result){coopResult=result;lastResult=result;coop.client.clearInput();input.setEnabled(false);game.pause(true);renderCoopResult();}
function renderCoopResult(){
  if(!coopResult)return;const result=coopResult;
  const aftermath=settings.storyMode==='full'?(coopSpec?.debrief||[]).map(p=>`<p>${esc(typeof p==='string'?p:p.text||'')}</p>`).join(''):'';
  openDialog(result.success?'CO-OP · AFTER THE ACTION':'CO-OP · ACTION ENDED',`<h2 id="dialog-title">${esc(coopSpec?.title||'Field report')}</h2><p class="dialog-intro">${esc(result.reason||'The action has ended.')}</p>${aftermath}<dl class="coop-result-stats"><div><dt>Time in the field</dt><dd>${Math.floor((result.seconds||0)/60)}m ${(result.seconds||0)%60}s</dd></div><div><dt>Tasks completed</dt><dd>${result.objectivesCompleted?.length||0}</dd></div><div><dt>People recovered</dt><dd>${result.rescued||0}</dd></div><div><dt>Civilian deaths</dt><dd>${result.civiliansHarmed||0}</dd></div></dl><p class="fiction-note">A completed military objective does not validate the war it serves. This standalone session does not change anyone’s campaign choices.</p><div class="dialog-actions">${coop.isHost?'<button class="button primary" id="coop-next-action">Choose the next battle</button><button class="button secondary" id="coop-retry-action">Retry this battle</button>':'<button class="button primary" id="coop-wait-host">Return to the room</button>'}<button class="subtle-button" id="coop-result-leave">Leave room</button></div>`,'coop-result');
  if($('coop-next-action'))$('coop-next-action').onclick=()=>coop.run(()=>coop.client.returnToLobby());
  if($('coop-retry-action'))$('coop-retry-action').onclick=()=>coop.run(()=>coop.client.restartBattle());
  if($('coop-wait-host'))$('coop-wait-host').onclick=()=>coop.openRoom();
  $('coop-result-leave').onclick=()=>coop.leave();
}
function openCoopPause(){
  if(coopResult){renderCoopResult();return;}
  openDialog('CO-OP · SESSION MENU',`<h2 id="dialog-title">${esc(chapter.title)}</h2><p class="dialog-intro">Room ${esc(coop.room?.code)} · ${esc(coop.client.localPlayer?.name||'Soldier')}</p><p class="coop-ongoing">The shared battle continues while this menu is open. Your controls are released; use cover before opening a menu.</p><p>${esc(hud?.objective||chapter.mission.objective)}</p><div class="dialog-actions"><button class="button primary" id="coop-resume">Return to the field</button><button class="button secondary" id="coop-section">Your section</button><button class="button secondary" id="coop-session-room">Room & invitation</button><button class="button secondary" id="coop-session-map">Field map</button><button class="button secondary" id="coop-session-settings">Settings</button><button class="button secondary" id="coop-session-journal">Journal</button><button class="subtle-button" id="coop-session-leave">Leave room</button></div>`,'coop-pause');
  $('coop-resume').onclick=()=>closeDialog();$('coop-section').onclick=openCoopSquad;$('coop-session-room').onclick=()=>coop.openRoom();$('coop-session-map').onclick=openMap;$('coop-session-settings').onclick=openSettings;$('coop-session-journal').onclick=()=>openJournal();$('coop-session-leave').onclick=()=>coop.leave();
}
function openCoopSquad(){
  if(!coopBattle)return;
  openDialog('CO-OP · YOUR SECTION',`<h2 id="dialog-title">Three positions. One action.</h2><p class="dialog-intro">Each player controls one soldier. You can take an available AI position; injury, ammunition and equipment stay with the soldier.</p><div class="squad-roster">${game.roster.map((actor,index)=>{const owner=coop.owner(actor.id),mine=actor.id===coop.actorId,claimed=owner&&!mine;return `<button class="roster-soldier coop-roster-button ${mine?'selected':''}" data-coop-actor="${index}" ${claimed||actor.health<=0?'disabled':''}><span class="eyebrow">${mine?'YOU':owner?owner.connected?'PLAYER':'RESERVED':'AI · AVAILABLE'}</span><strong>${esc(actor.name)}</strong><span class="coop-person-state">${esc(owner?.name||'AI soldier')}</span><span>${esc(WEAPON_PROFILES[actor.weapon]?.shortLabel||actor.weapon)} · ${actor.ammo} rounds</span><small>${actor.health<=0?'Wounded · needs help':'Condition '+Math.max(0,Math.ceil(actor.health))}</small><i style="--condition:${Math.max(0,actor.health)}%"></i></button>`;}).join('')}</div>${game.commandAvailable&&coop.canCommand?'<div class="squad-orders-grid"><button class="button secondary" data-coop-order="move">Move to a point</button><button class="button secondary" data-coop-order="follow">Regroup AI</button><button class="button secondary" data-coop-order="hold">Hold AI positions</button><button class="button secondary" data-coop-order="assist">Assist the wounded</button></div>':`<p class="coop-caption">${game.commandAvailable?'The section leader gives orders to AI companions. Human players keep independent controls.':'You are under NPC orders in this action. Squad command begins in the third 1918 mission.'}</p>`}<p class="coop-ongoing">The shared battle continues. Close this panel to move or defend yourself.</p><div class="dialog-actions"><button class="button primary" id="coop-squad-close">Return to the field</button><button class="button secondary" id="coop-squad-room">Room & invitation</button></div>`,'coop-squad');
  for(const button of document.querySelectorAll('[data-coop-actor]'))button.onclick=()=>selectCoopSoldier(Number(button.dataset.coopActor));
  for(const button of document.querySelectorAll('[data-coop-order]'))button.onclick=()=>{const type=button.dataset.coopOrder;if(type==='move')beginMoveOrder();else{closeDialog();issueSquadOrder(type);}};
  $('coop-squad-close').onclick=()=>closeDialog();$('coop-squad-room').onclick=()=>coop.openRoom();
}
function selectCoopSoldier(index){
  if(!coopBattle||coopResult)return;
  let target=Number.isInteger(index)?game.roster[index]:null;
  if(index===undefined){const current=game.roster.findIndex(a=>a.id===coop.actorId);for(let step=1;step<game.roster.length;step++){const candidate=game.roster[(current+step)%game.roster.length];if(candidate.health>0&&!coop.owner(candidate.id)){target=candidate;break;}}}
  if(!target||target.id===coop.actorId){if(index===undefined)toast('Every standing soldier is already controlled by a player.');return;}
  if(coop.owner(target.id)){toast('That soldier belongs to another player.');return;}
  if(target.health<=0){toast('That soldier needs help before they can be controlled.');return;}
  input.clear();coop.client.clearInput();coop.run(async()=>{await coop.client.selectActor(target.id);closeDialog();});
}
function openCampaign(){
  openDialog('1918—1945',`<h2 id="dialog-title">A life in chapters.</h2><p class="dialog-intro">${CHAPTERS.length} chapters. ${CHAPTERS.filter(c=>c.mission).length} field actions. Explore any chapter here; your main campaign save stays where you left it. Earlier decisions from your saved campaign shape exploration.</p>${ACTS.map(a=>`<section class="campaign-act"><h3>${esc(a.title)} <small class="muted">${esc(a.years||'')}</small></h3>${CHAPTERS.map((c,i)=>({c,i})).filter(({c})=>c.act===a.id).map(({c,i})=>`<button class="chapter-link" data-chapter="${i}"><span class="date">${esc(c.year||c.date)}</span><span><strong>${esc(c.title)}</strong><small>${esc(c.location)} · ${c.mission?'Field action':c.activity?'Activity & story':'Story'}</small></span><span class="complete-mark">${save?.completed.includes(c.id)?'✓':'↗'}</span></button>`).join('')}</section>`).join('')}`,'campaign');
  for(const btn of document.querySelectorAll('[data-chapter]'))btn.onclick=()=>startChapter(Number(btn.dataset.chapter),true);
}
function openAbout(){
  openDialog('ABOUT THIS STORY',`<h2 id="dialog-title">The Long Reckoning</h2><div class="about-copy"><p>You play Karl Adler, a fictional German recruit in 1918. His life continues through the years between the wars and into the dictatorship, invasions and destruction that follow.</p><p>Top-down field actions sit between conversations, personal choices and historical notes. You can follow every action through the story without playing combat. Progress saves on this device at each chapter.</p><p>The people, dialogue and local missions are fictional. Documented context is presented separately, with sources available throughout the campaign and in the journal.</p><p class="about-warning"><strong>Content:</strong> war, antisemitism, persecution and complicity. This story addresses Nazi crimes and the choices of people who served the regime. Combat depicts blood, fallen soldiers and occasional severe blast injuries. Casualty detail can be reduced in Settings. There are no graphic atrocity scenes.</p></div><div class="dialog-actions"><button class="button secondary" id="about-sources">Historical sources</button><button class="button primary" id="about-return">Return to menu</button></div><p class="about-credits">A Daily Flyer game. Title lettering uses Open Sans Condensed. <a href="./fonts/LICENSE.txt" target="_blank" rel="noopener">Font credits & license</a>. Rifle and action recordings by moosegravy and AugustSandberg (CC0). <a href="./audio/SOURCES.md" target="_blank" rel="noopener">Sound credits & sources</a>.</p>`,'about');
  $('about-sources').onclick=()=>openJournal('sources');$('about-return').onclick=()=>closeDialog();
}
function ledgerMarkup(){return state.decisions.length?state.decisions.map(d=>`<article class="ledger-row"><p class="eyebrow">${esc(d.date)} · ${esc(d.chapterTitle)}</p><h3>${esc(d.label)}</h3><p>${esc(d.consequence)}</p></article>`).join(''):'<p class="empty-note">Your decisions will appear here as the campaign unfolds.</p>';}
function openJournal(tab='choices'){
  const visited=CHAPTERS.filter(c=>state.visited.includes(c.id));
  let body='';
  if(tab==='sources')body=`<p class="dialog-intro">These institutions document the history behind the fictional campaign. No historical source is presented as evidence that Karl or his invented contacts existed.</p>${[...sources.values()].map(s=>`<article class="source-entry"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a><p>${esc(s.institution)}</p></article>`).join('')}`;
  else if(tab==='history')body=visited.length?visited.map(c=>`<section class="campaign-act"><h3>${esc(c.date)} · ${esc(c.title)}</h3>${c.facts.map(f=>`<div class="history-fact">${esc(f.text)}<div class="source-links">${sourceLinks(f.sourceIds||c.sourceIds)}</div></div>`).join('')}</section>`).join(''):'<p class="empty-note">Historical notes from chapters you visit collect here. The full source archive is always available.</p>';
  else body=`<p class="dialog-intro">What Karl chose, and what followed. There is no score that can turn these choices into innocence.</p>${ledgerMarkup()}`;
  openDialog('FIELD JOURNAL',`<h2 id="dialog-title">What you carried.</h2><div class="journal-tabs" role="tablist" aria-label="Journal sections">${[['choices','Your choices'],['history','Historical notes'],['sources','Source archive']].map(([id,label])=>`<button role="tab" aria-selected="${tab===id}" class="${tab===id?'active':''}" data-tab="${id}">${label}</button>`).join('')}</div>${body}<div class="dialog-actions"><button class="button secondary" id="download-journal">Download journal</button><button class="button primary" id="journal-close">${screen==='game'?'Return to field':'Return'} →</button></div>`,'journal');
  for(const btn of document.querySelectorAll('[data-tab]'))btn.onclick=()=>openJournal(btn.dataset.tab);$('download-journal').onclick=downloadJournal;$('journal-close').onclick=()=>closeDialog();
}
function downloadJournal(){
  const body=['THE LONG RECKONING — FIELD JOURNAL','Fictional protagonist and personal events. Historical context is sourced separately.','',...state.decisions.flatMap(d=>[`${d.date} — ${d.chapterTitle}`,d.label,d.consequence,'']),'HISTORICAL SOURCES',...[...sources.values()].map(s=>`${s.institution}: ${s.title}\n${s.url}`)].join('\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='the-long-reckoning-journal.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Your journal is ready to download.');
}
function openSettings(){
  const returnIntro=dialogView==='operation-brief'?lastOperationIntro:null,returnCoop=dialogView==='coop-room'||dialogView==='coop-entry';settingsReturn=returnCoop?()=>coop.open():returnIntro?()=>openOperationIntro(returnIntro.id,returnIntro.linked):null;
  openDialog('FIELD PREFERENCES','<h2 id="dialog-title">Settings</h2>','settings');
  settingsPanel=mountSettingsPanel($('dialog-content'),{getSettings:()=>settings,
    onChange:next=>{const keepStance=next.crouchMode===settings.crouchMode;settings=next;input.clear({preserveCrouch:keepStance});if(coopBattle&&!keepStance)coop.client.clearInput();applySettings();updateHints();},
    onClose:()=>{const returning=!!settingsReturn;closeDialog();if(!returning&&screen==='chapter')renderChapter();},
    onTestAudio:bus=>audio.testBus?.(bus)});
}
function activityMarkup(a){if(a.type==='neighborhood')return `<section class="interwar-entry" id="activity"><p class="eyebrow">A PLAYABLE CIVILIAN CHAPTER · 1926 / 1930</p><h3>${esc(a.title)}</h3><p>${esc(a.instructions)}</p><div class="interwar-entry-actions"><button class="button primary" id="start-neighborhood">${state.interwarEpisodes?.[chapter.id]?.phase==='complete'?'Walk the visits again':state.interwarEpisodes?.[chapter.id]?'Return to your visit':'Step into the district'} →</button><button class="subtle-button" id="skip-activity">Read on without the walk</button></div><p class="activity-status" id="activity-status" role="status">${state.interwarEpisodes?.[chapter.id]?.phase==='complete'?'Both visits are recorded. Your personal choice below remains separate.':''}</p></section>`;return `<section class="activity" id="activity"><p class="eyebrow">OPTIONAL HANDS-ON CHAPTER</p><h3>${esc(a.title)}</h3><p>${esc(a.instructions)}</p><div id="activity-content"></div><p class="activity-status" id="activity-status" role="status"></p><button class="subtle-button" id="skip-activity">Read on without the activity</button></section>`;}
function bindActivity(a){
  if(a.type==='neighborhood'){$('start-neighborhood').onclick=()=>startInterwar(state.interwarEpisodes?.[chapter.id]?.phase==='complete');$('skip-activity').onclick=()=>{activityFinished=true;$('activity-status').textContent='Continue through the chapter at your own pace. The walk remains available.';document.getElementById('decision-area')?.scrollIntoView({block:'start',behavior:settings.reducedMotion?'instant':'smooth'});};return;}
  if(activityFinished){$('activity-content').innerHTML='<p>The activity is complete. You can continue when ready.</p>';return;}
  $('skip-activity').onclick=()=>{clearActivity();activityFinished=true;$('activity-content').innerHTML='<p>The story and historical notes remain available in full.</p>';$('activity-status').textContent='Activity set aside.';$('skip-activity').hidden=true;};
  if(a.type==='signal')renderSignal(a);else if(a.type==='press')renderPress(a);else if(a.type==='ration')renderRation(a);else{$('activity-content').textContent='Take your time with the evidence, then continue.';}
}
function renderSignal(a){
  const pattern=a.pattern||[1,2,3,2,1],keys=[...new Set(pattern)].sort();
  $('activity-content').innerHTML=`<p class="activity-step">Relay the sequence. There is no time limit.</p><button class="button secondary compact" id="play-signal">Show the incoming signal</button><div class="signal-keys">${keys.map(n=>`<button class="signal-key" data-signal="${n}" aria-label="Signal ${n}">${n}</button>`).join('')}</div><p class="activity-step" id="signal-progress">0 / ${pattern.length} relayed</p>`;
  $('play-signal').onclick=()=>{clearActivity();signalIndex=0;signalPlaying=true;$('activity-status').textContent='Watch the numbered keys. The sequence is also shown here.';document.querySelectorAll('[data-signal]').forEach(b=>b.disabled=true);pattern.forEach((n,i)=>{activityTimers.push(setTimeout(()=>{const btn=document.querySelector(`[data-signal="${n}"]`);if(!btn)return;btn.classList.add('lit');$('activity-status').textContent=`Incoming: ${pattern.slice(0,i+1).join(' · ')}`;audio.sound('radio',.35);activityTimers.push(setTimeout(()=>btn.classList.remove('lit'),420));},i*700));});activityTimers.push(setTimeout(()=>{signalPlaying=false;document.querySelectorAll('[data-signal]').forEach(b=>b.disabled=false);$('activity-status').textContent=`Relay: ${pattern.join(' · ')}`;},pattern.length*700));};
  for(const btn of document.querySelectorAll('[data-signal]'))btn.onclick=()=>{if(signalPlaying||activityFinished)return;const n=Number(btn.dataset.signal);if(n===pattern[signalIndex]){signalIndex++;audio.sound('radio',.25);$('signal-progress').textContent=signalIndex+' / '+pattern.length+' relayed';if(signalIndex===pattern.length){activityFinished=true;$('activity-status').textContent=a.completion||'Connection restored. A message can now get through. The technical task says nothing about whether its orders deserve obedience.';$('skip-activity').hidden=true;}}else{signalIndex=0;$('signal-progress').textContent='0 / '+pattern.length+' relayed';$('activity-status').textContent='Start the sequence again. You can replay it as often as you like.';}};
}
function renderPress(a){
  const items=a.items||[];if(activityStep>=items.length){activityFinished=true;$('activity-content').innerHTML='<p>You have compared each claim with its evidence.</p>';$('activity-status').textContent=a.completion||'A claim is not evidence simply because it is repeated confidently.';$('skip-activity').hidden=true;return;}
  const item=items[activityStep];$('activity-content').innerHTML=`<p class="activity-step">CLAIM ${activityStep+1} / ${items.length} · FICTIONAL EXERCISE</p><div class="press-claim">${esc(item.claim)}</div><p><strong>Available evidence:</strong> ${esc(item.evidence)}</p><div class="activity-answers">${[['supported','Supported'],['unsupported','Not established'],['contradicted','Contradicted']].map(([value,label])=>`<button data-answer="${value}">${label}</button>`).join('')}</div>`;$('activity-status').textContent='Choose how the evidence relates to this claim.';
  for(const btn of document.querySelectorAll('[data-answer]'))btn.onclick=()=>{for(const b of document.querySelectorAll('[data-answer]'))b.disabled=true;$('activity-status').textContent=(btn.dataset.answer===item.answer?'Yes. ':'Consider the distinction. ')+item.explanation;const next=document.createElement('button');next.className='button secondary compact';next.textContent=activityStep===items.length-1?'Finish comparison':'Next claim';next.style.marginTop='16px';next.onclick=()=>{activityStep++;renderPress(a);};$('activity-content').append(next);};
}
function renderRation(a){
  const items=a.items||[],budget=a.budget??10;$('activity-content').innerHTML=`<p class="ration-budget" id="ration-budget">Household budget: ${budget}</p><div class="ration-list">${items.map(i=>`<div class="ration-item"><label><input type="checkbox" data-ration="${esc(i.id)}">${esc(i.label)}</label><span>${i.cost}</span></div>`).join('')}</div><button class="button secondary compact" id="finish-ration" style="margin-top:20px">Consider these choices</button>`;
  const total=()=>[...document.querySelectorAll('[data-ration]:checked')].reduce((sum,el)=>sum+(items.find(i=>i.id===el.dataset.ration)?.cost||0),0);
  for(const el of document.querySelectorAll('[data-ration]'))el.onchange=()=>{if(total()>budget){el.checked=false;$('activity-status').textContent='That exceeds this household’s fictional budget. Something else would have to be left out.';}else $('activity-status').textContent='';$('ration-budget').textContent=`Household budget: ${budget-total()} remaining of ${budget}`;};
  $('finish-ration').onclick=()=>{activityFinished=true;$('activity-status').textContent=a.completion||'There is no winning basket. This exercise shows pressure on an ordinary household; it does not make dictatorship an inevitable or justified response.';document.querySelectorAll('[data-ration]').forEach(el=>el.disabled=true);$('finish-ration').disabled=true;$('skip-activity').hidden=true;};
}

$('home-link').onclick=e=>{e.preventDefault();showHome();};
$('interwar-preview').onclick=()=>{startChapter(CHAPTERS.findIndex(c=>c.id==='years-between'),true);state.interwarEpisodes||={};if(interwarPreview&&interwarPreview.phase!=='complete')state.interwarEpisodes[chapter.id]=interwarPreview;else delete state.interwarEpisodes[chapter.id];startInterwar();};
$('field-tests').onclick=()=>{unlock();openFieldTests();};
$('operations-button').onclick=()=>{unlock();openOperations();};
$('coop-button').onclick=()=>openCoop();
$('coop-status-button').onclick=()=>coop.openRoom();
$('squad-command-button').onclick=openSquadOrders;
$('cancel-command').onclick=()=>cancelMoveOrder(true);
$('about-story').onclick=()=>{unlock();openAbout();};
for(const btn of document.querySelectorAll('[data-open]'))btn.onclick=()=>{unlock();if(btn.dataset.open==='campaign')openCampaign();else if(btn.dataset.open==='journal')openJournal();else openSettings();};
$('pause-button').onclick=openPause;$('orders-button').onclick=()=>fieldTest?openFieldTestControls():openOrders();$('journal-button').onclick=()=>openJournal();$('close-dialog').onclick=()=>closeDialog();
$('overlay').addEventListener('cancel',event=>{event.preventDefault();closeDialog();});

window.addEventListener('keydown',event=>{
  if(screen!=='home'||$('overlay').open||event.ctrlKey||event.altKey||event.metaKey)return;
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  const buttons=[...$('title-menu').querySelectorAll('button')].filter(b=>!b.hidden&&!b.disabled);
  const index=buttons.indexOf(document.activeElement);let next;
  if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;
  else if(index<0)next=event.key==='ArrowUp'?buttons.length-1:0;
  else next=(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
  event.preventDefault();buttons[next]?.focus();
});
window.addEventListener('resize',()=>{if(screen==='game'){game.resize();measureBattleLayout();game.render();}else if(screen==='civilian')interwarScene?.resize();else if(screen==='home')opening.resize();else narrativePlayer?.resize();});
if(typeof ResizeObserver!=='undefined'){
  new ResizeObserver(()=>{if(screen==='home')opening.resize();}).observe($('home-screen'));
  new ResizeObserver(()=>{if(screen==='game'){game.resize();measureBattleLayout();game.render();}}).observe($('game-screen'));
  new ResizeObserver(()=>{if(screen==='civilian')interwarScene?.resize();}).observe($('civilian-screen'));
}
window.visualViewport?.addEventListener('resize',()=>{if(screen==='game'){game.resize();measureBattleLayout();game.render();}else if(screen==='civilian')interwarScene?.resize();});
document.fonts?.ready.then(()=>{if(screen==='home')opening.resize();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(coopBattle)coop.client.clearInput();audio.pause(true);if(screen==='civilian'&&interwarScene)saveInterwar(interwarScene.checkpoint(),true);if(['game','civilian'].includes(screen)&&!$('overlay').open)openPause();}else if(!$('overlay').open){if(screen==='civilian')interwarScene?.setActive(true);else audio.pause(false);}});
window.addEventListener('blur',()=>{if(coopBattle)coop.client.clearInput();if(['game','civilian'].includes(screen)&&!$('overlay').open)openPause();});
window.addEventListener('error',event=>{console.error('Reckoning runtime error:',event.error||event.message);if(screen==='game'){input.setEnabled(false);game.pause(true);if(coopBattle)coop.client.clearInput();}else if(screen==='civilian')interwarScene?.setActive(false);toast(coopBattle?'An error interrupted the battle view. Reload and use Reconnect to return to your soldier.':'An error interrupted this view. Your chapter checkpoint is saved; reload to resume.');});
applySettings();showHome();
const directParams=new URL(window.location.href).searchParams,directTest=directParams.get('test'),directOperation=directParams.get('operation'),directRoom=directParams.get('room');if(directRoom)openCoop({code:directRoom});else if(directOperation&&getOperation(directOperation))openOperationIntro(directOperation);else if(directTest&&getFieldTest(directTest))openFieldTestIntro(directTest);
requestAnimationFrame(frame);
// Read-only diagnostics for smoke checks; no campaign or combat mutation API is exposed.
window.__reckoning=Object.freeze({version:CAMPAIGN_META.version||'1.0.0',getSnapshot:()=>({screen,chapterId:chapter?.id||null,chapterIndex:state.chapterIndex,previewMode,fieldTest:fieldTest?.id||null,operation:activeOperation?.data.id||null,coop:coop.room?{code:coop.room.code,status:coop.room.status,actorId:coop.actorId,connection:coop.connection.status,players:coop.room.players.map(p=>({name:p.name,actorId:p.actorId,connected:p.connected,ready:p.ready}))}:null,dialog:dialogView,flags:{...state.flags},decisionCount:state.decisions.length,completed:[...state.completed],settings:{...settings},combat:game.getSnapshot()})});
