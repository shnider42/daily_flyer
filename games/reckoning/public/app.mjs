import { CHAPTERS, SOURCES, ACTS, CAMPAIGN_META } from './campaign.mjs';
import { CombatGame } from './combat.mjs';
import { InputController, ACTIONS, bindingLabel } from './input.mjs';
import { GameAudio } from './audio.mjs';
import { OpeningScene } from './opening-scene.mjs';
import { NarrativePlayer, narrativeMarkup } from './narrative-player.mjs';
import { InterwarScene } from './interwar-scene.mjs';
import { FIELD_TEST_GROUPS, FIELD_TESTS, getFieldTest } from './field-tests.mjs';
import { WEAPON_PROFILES } from './weapons.mjs';
import { compactObjective, compactFieldMessage, isSpokenOrder, battleCue } from './battle-hud.mjs';
import { freshCampaign, readSave, writeSave, readSettings, normalizeSettings, recordDecision, completeChapter, leftService, endingAccount, SAVE_KEY, SETTINGS_KEY, readInterwarPreview, writeInterwarPreview } from './state.mjs';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sources=new Map(SOURCES.map(s=>[s.id,s]));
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
let fieldTest=null;
let battleLayoutKey='';
let recentFieldCue='',lastFieldMessage='';
const audio=new GameAudio();
const opening=new OpeningScene($('opening-scene'),{reducedMotion:settings.reducedMotion});
const canvas=$('battlefield');
const game=new CombatGame(canvas,{onHud:updateHud,onComplete:finishCombat,onEvent:fieldMessage,onSound:(kind,volume,detail)=>audio.sound(kind,volume,detail),settings});
const input=new InputController(canvas,{touchRoot:$('touch-controls'),onPause:openPause,onJournal:()=>openJournal(),onMap:openMap,onChangeBindings:updateHints});

function persist(){if(previewMode||fieldTest)return;save=state;if(!writeSave(storage,state))toast('Progress could not be saved on this device. Keep this tab open to continue.');}
function applySettings(){
  settings=normalizeSettings(settings);
  document.documentElement.style.setProperty('--text-scale',settings.textSize);
  document.documentElement.style.setProperty('--touch-scale',settings.touchScale);
  document.body.classList.toggle('reduced-motion',settings.reducedMotion);
  document.body.classList.toggle('force-touch',settings.showTouch);
  input.setSettings(settings);game.setSettings(settings);audio.setVolume(settings.volume);audio.setMuted(settings.muted);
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
  closeDialog(false);unmountNarrative();game.pause(true);fieldTest=null;previewMode=false;state=save||freshCampaign();chapter=null;switchScreen('home');audio.pause(false);
  const next=save?CHAPTERS[save.chapterIndex]:null;
  $('home-actions').innerHTML=save?`<button class="menu-item menu-primary" id="continue-button">${save.finished?'Review your account':'Continue campaign'}</button>`:`<button class="menu-item menu-primary" id="begin-button">Begin campaign</button>`;
  $('save-status').hidden=!save;
  $('save-status').textContent=save?(save.finished?'Campaign complete':next.date+' · '+next.title):'';
  $('new-button').hidden=!save;
  $('begin-button')?.addEventListener('click',()=>newCampaign());
  $('continue-button')?.addEventListener('click',resumeCampaign);
  $('new-button').onclick=confirmNewCampaign;
  $('interwar-preview').textContent=interwarPreview&&interwarPreview.phase!=='complete'?'Continue neighborhood preview':'Walk the neighborhood · preview';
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
  fieldTest=null;unlock();closeDialog(false);game.pause(true);
  if(explore){previewMode=true;state=structuredClone(save||freshCampaign());state.decisions=state.decisions.filter(d=>d.chapterId!==CHAPTERS[index].id);}
  state.chapterIndex=Math.max(0,Math.min(CHAPTERS.length-1,index));state.phase='reading';chapter=chapterForState(CHAPTERS[state.chapterIndex]);
  if(!state.visited.includes(chapter.id))state.visited.push(chapter.id);
  lastResult=null;activityFinished=false;activityStep=0;signalIndex=0;persist();renderChapter();
}
function getAct(c){return ACTS.find(a=>a.id===c.act)?.title||c.act||'Campaign';}
function sourceLinks(ids=[]){return [...new Set(ids)].map(id=>{const s=sources.get(id);return s?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.institution||s.title)} ↗</a>`:'';}).join(' ');}
function historyPanel(c){return `<aside class="history-panel"><p class="eyebrow">DOCUMENTED CONTEXT</p><h3>The historical record</h3>${(c.facts||[]).map(f=>`<div class="history-fact">${esc(f.text)}<div class="source-links">${sourceLinks(f.sourceIds||c.sourceIds)}</div></div>`).join('')}<p class="fiction-note">Karl, his contacts, dialogue and local missions are fictional composites. The sources document the historical context, not his invented biography.</p><button class="source-more" data-journal="sources">Open source archive ↗</button></aside>`;}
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
function renderChapter(){
  unmountNarrative();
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
  if(chapter.activity)bindActivity(chapter.activity);
}
function choose(id){
  const option=chapter.decision.options.find(o=>o.id===id);if(!option)return;
  recordDecision(state,chapter,option);persist();audio.sound('click',.6);
  $('decision-area').innerHTML=decisionMarkup(chapter);
  if(chapter.kind==='ending'){const account=document.querySelector('.ending-account');if(account)account.innerHTML=endingAccount(state).map(p=>`<div class="scene"><p>${esc(p)}</p></div>`).join('');}
  for(const key of ['chapter-next','play-mission','story-route'])if($(key))$(key).disabled=false;
}
function briefMarkup(c,needsChoice){return `<section class="mission-brief"><p class="eyebrow">FIELD BRIEFING · ${esc(settings.difficulty.toUpperCase())} DIFFICULTY</p><h3>${esc(c.mission.title||c.title)}</h3><p>${esc(c.mission.objective||'Complete the field tasks and get your squad out.')}</p><div class="control-legend">${controlLegend()}</div><p>${esc(c.mission.enemyLabel||'Opposing combatants')} are active in this sector. ${c.mission.operation&&c.mission.squadSize===0?'You serve in the occupied line under your NCO’s orders. Nearby infantry have their own assignments. Squad commands are not available yet.':c.mission.mode==='escape'||c.mission.squadSize===0?'You are moving alone.':'Your two squadmates follow unless ordered to hold.'} Stay close to cover, follow the amber marker, and hold Help / Interact at marked tasks. There is no kill quota.</p><div class="brief-actions"><button class="button primary" id="play-mission" ${needsChoice?'disabled':''}>Enter the field <span aria-hidden="true">↗</span></button><button class="button secondary" id="story-route" ${needsChoice?'disabled':''}>Follow the story only</button></div><button class="subtle-button" id="brief-settings">Difficulty & controls</button></section>`;}
function controlLegend(){const b=input.getBindings();if(matchMedia('(pointer: coarse)').matches||settings.showTouch)return '<span>Left stick: move</span><span>Right stick: aim; push to outer ring to fire</span><span>Help: hold to interact</span><span>Smoke: conceal movement</span>';return `<span><kbd>${esc([b.moveUp,b.moveLeft,b.moveDown,b.moveRight].map(bindingLabel).join(''))}</kbd> Move</span><span><kbd>${esc(bindingLabel(b.fire))}</kbd> Fire</span><span><kbd>${esc(bindingLabel(b.interact))}</kbd> Hold to interact</span><span><kbd>${esc(bindingLabel(b.reload))}</kbd> Reload</span><span><kbd>${esc(bindingLabel(b.smoke))}</kbd> Smoke</span>`;}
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
  interwarScene=new InterwarScene($('civilian-screen'),{settings,bindings:input.getBindings(),audio,checkpoint,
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
  if(fieldTest){input.setEnabled(false);game.pause(true);lastResult=result;openFieldTestControls(result);return;}
  input.setEnabled(false);game.pause(true);lastResult=result;state.phase='debrief';
  if(result.success){const record={chapterId:chapter.id,storyOnly:!!result.storyOnly,rescued:result.rescued,wounded:result.wounded,seconds:result.seconds,reason:result.reason,objectivesCompleted:result.objectivesCompleted||[]};state.encounters=state.encounters.filter(e=>e.chapterId!==chapter.id);state.encounters.push(record);}
  persist();renderDebrief(result);
}
function renderDebrief(result,restore=false){
  unmountNarrative();
  if(!restore){state.storyPositions||={};state.storyPositions[chapter.id+':aftermath']=0;}
  if(result.success&&chapter.presentation){renderStagedDebrief(result);return;}
  closeDialog(false);switchScreen('debrief');const c=chapter;
  $('debrief-screen').innerHTML=`<div class="chapter-topline"><p class="eyebrow">${esc(c.date)} · ${esc(c.location)}</p><p class="eyebrow">${result.storyOnly?'NARRATIVE ROUTE':result.success?'AFTER THE ACTION':'ACTION INTERRUPTED'}</p></div><h2 class="chapter-title">${result.success?'What remains.':'Take a breath.'}</h2><p class="chapter-deck">${esc(result.success?c.title:'You can retry the action, change its difficulty, or continue through the story.')}</p><div class="debrief-columns"><div class="debrief-copy">${result.success?(c.debrief||[c.summary]).map(p=>`<p>${esc(p)}</p>`).join(''):`<p>${esc(result.reason||'Karl was wounded before reaching the objective.')}</p><p>This failure does not determine the history of the war. It is one local encounter in a fictional life.</p>`}${result.success&&c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}<div class="source-links">${sourceLinks(c.sourceIds)}</div></div><aside class="report"><p class="eyebrow">LOCAL FIELD REPORT</p><dl><div><dt>Outcome</dt><dd>${result.storyOnly?'Read as narrative':result.success?'Field objective reached':'Unable to continue'}</dd></div>${result.storyOnly?'':`<div><dt>Time in the field</dt><dd>${Math.floor(result.seconds/60)}m ${result.seconds%60}s</dd></div><div><dt>People recovered</dt><dd>${result.rescued||0}</dd></div><div><dt>Squad wounded</dt><dd>${result.wounded||0}</dd></div><div><dt>Tasks completed</dt><dd>${result.objectivesCompleted?.length||0}</dd></div>`}</dl><p class="fiction-note" style="margin-top:20px">A completed military objective does not validate the war it serves. The wider events remain as documented.</p></aside></div><div class="chapter-footer"><p>${previewMode?'Exploring this chapter has not changed your campaign save.':'Your journal retains the decisions made before this action.'}</p><div class="brief-actions">${result.success?`<button class="button primary" id="debrief-next">Continue the campaign →</button>`:`<button class="button primary" id="retry-mission">Retry action ↗</button><button class="button secondary" id="failure-story">Follow the story only</button><button class="subtle-button" id="failure-settings">Change difficulty</button>`}</div></div>`;
  $('debrief-next')?.addEventListener('click',advanceChapter);$('retry-mission')?.addEventListener('click',startCombat);$('failure-story')?.addEventListener('click',storyRoute);$('failure-settings')?.addEventListener('click',openSettings);
}
function renderStagedDebrief(result){
  closeDialog(false);unlock();switchScreen('debrief');const c=chapter;
  const scenes=[...(c.debrief||[c.summary]).map((text,index)=>({speaker:'Narrator',heading:index?'What you carry':'After the action',text,stage:'letter',cue:index?'':'paper'})),...(c.aftermath||[])];
  const continuation=`<div class="story-field-report"><p class="eyebrow">${result.storyOnly?'NARRATIVE ROUTE':'LOCAL FIELD REPORT'}</p><h3>${esc(result.storyOnly?'The action, followed through its story.':result.reason||'Orders completed.')}</h3>${result.storyOnly?'':`<dl><div><dt>Time in the field</dt><dd>${Math.floor(result.seconds/60)}m ${result.seconds%60}s</dd></div><div><dt>People recovered</dt><dd>${result.rescued||0}</dd></div><div><dt>Tasks completed</dt><dd>${result.objectivesCompleted?.length||0}</dd></div></dl>`}${c.reflection?`<div class="reflection">${esc(c.reflection)}</div>`:''}<p class="fiction-note">These local actions and characters are fictional. A completed objective does not validate the war it serves.</p></div><div class="chapter-footer"><p>${previewMode?'Chapter exploration keeps your campaign save unchanged.':'The campaign remembers your decisions.'}</p><button class="button primary" id="debrief-next">Continue the campaign →</button></div>`;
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
  unmountNarrative();switchScreen('debrief');$('debrief-screen').innerHTML=`<p class="eyebrow">1945 · THE END OF THIS CAMPAIGN</p><h2 class="chapter-title">An account, not an absolution.</h2><p class="chapter-deck">The war has ended. The people affected by it do not become footnotes to Karl's change of heart.</p><div class="debrief-copy">${endingAccount(state).map(p=>`<p>${esc(p)}</p>`).join('')}</div><section class="ending-ledger"><h3>Your recorded choices</h3>${ledgerMarkup()}</section><div class="chapter-footer"><p>Historical fiction · ${CHAPTERS.length} chapters · Sources remain available in the journal.</p><div class="brief-actions"><button class="button secondary" id="end-export">Download journal</button><button class="button primary" id="end-home">Return home →</button></div></div>`;$('end-export').onclick=downloadJournal;$('end-home').onclick=showHome;
}
function updateHud(next){
  if(next.order&&next.order!==hud?.order||hud&&next.objective!==hud.objective)$('orders-unread').hidden=false;
  hud=next;$('hud-objective').textContent=next.objective;$('hud-progress').textContent=next.fieldTest?`FIELD TEST · ${next.weaponLabel}`:`${next.operationStage?'ORDER':'TASK'} ${next.progress} · ${next.distance??0} m`;
  $('hud-compact-objective').textContent=compactObjective(next.objective);$('hud-compact-progress').textContent=next.fieldTest?`TEST · ${next.weaponLabel}`:`${next.progress} · ${next.distance??0} m`;
  $('orders-button').setAttribute('aria-label',`Current objective: ${next.objective}. Read orders and pause the action.`);
  $('hud-interaction').textContent=next.interaction||'';$('hud-health').textContent=next.health;$('health-fill').style.width=Math.max(0,next.health)+'%';$('health-fill').style.background=next.health<30?'#cf8e6a':'#b9c897';
  $('hud-ammo').textContent=next.ammo;$('hud-reserve').textContent=next.unlimitedReserve?'∞':next.reserve;$('hud-reload').textContent=next.reloading?'RELOADING':next.cycling?'WORKING BOLT':next.weaponLabel||'RIFLE';
  $('bolt-cycle').hidden=!next.cycling&&!next.reloading;$('bolt-fill').style.width=Math.round(100*(next.reloading?next.reloadProgress:next.cycleProgress||0))+'%';$('hud-smoke').textContent=next.smokes;
  const total=Array.isArray(next.squad)?next.squad.length:2;const alive=Array.isArray(next.squad)?next.squad.filter(a=>!a.down).length:2;
  $('hud-squad').textContent=total?`${alive}/${total} · ${next.squadMode==='hold'?'Holding':'Following'}`:next.operationStage?'Under orders':'Moving alone';
  $('hud-squad-count').textContent=`${alive}/${total}${next.squadMode==='hold'?' · Hold':''}`;document.querySelector('.squad-block').dataset.empty=String(!total);
  document.querySelector('.squad-block .status-label').textContent=next.operationStage&&!next.commandAvailable?'POSTING':'SQUAD';
  const commands=next.commandAvailable!==false&&total>0;
  for(const button of $('touch-controls').querySelectorAll('[data-action="regroup"],[data-action="hold"]')){button.hidden=!commands;button.disabled=!commands;}
  $('field-orders').hidden=!next.operationStage;
  if(next.operationStage){
    $('order-officer').textContent=next.commandAvailable?'YOUR SECTION':next.officer||'NCO ORDERS';
    $('order-stage').textContent=String(next.operationStage).replaceAll('-',' ');
    if($('order-text').textContent!==next.order){$('order-text').textContent=next.order||'';$('field-orders').classList.remove('order-new');if(!settings.reducedMotion){void $('field-orders').offsetWidth;$('field-orders').classList.add('order-new');}}
    $('order-pressure').textContent=[next.friendlyCount!==undefined?`${next.friendlyCount} infantry in the line`:'',next.wave?.current?`Wave ${next.wave.current} / ${next.wave.total}`:'',Number.isFinite(next.holdRemaining)&&next.holdRemaining>0?`Hold ${Math.ceil(next.holdRemaining)}s`:''].filter(Boolean).join(' · ');
  }
  updateActionCue();
}
function updateHints(){if(!input)return;interwarScene?.setBindings(input.getBindings());const b=input.getBindings(),commands=chapter?.mission?.squadSize!==0;$('desktop-hints').innerHTML=`<kbd>${esc(bindingLabel(b.interact))}</kbd> Hold to help &nbsp; <kbd>${esc(bindingLabel(b.reload))}</kbd> Reload &nbsp; <kbd>${esc(bindingLabel(b.smoke))}</kbd> Smoke<br>${commands?`<kbd>${esc(bindingLabel(b.regroup))}</kbd> Regroup &nbsp; `:''}<kbd>${esc(bindingLabel(b.crouch))}</kbd> Crouch &nbsp; <kbd>${esc(bindingLabel(b.map))}</kbd> Map &nbsp; <kbd>Esc</kbd> Pause`;}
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
function frame(now){const dt=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;if(!$('overlay').open&&!document.hidden){if(screen==='game'){game.update(dt,input.sample(dt));if(screen==='game')game.render();}else if(screen==='civilian'){interwarScene?.update(dt);interwarScene?.render(dt);}else if(screen==='home')opening.render(now);else narrativePlayer?.render(now);}requestAnimationFrame(frame);}

function openDialog(eyebrow,html,view){
  if(screen==='civilian'&&interwarScene){saveInterwar(interwarScene.checkpoint(),true);interwarScene.setActive(false);}
  input.setEnabled(false,{preserveCrouch:screen==='game'});game.pause(true);narrativePlayer?.setActive(false);pendingBinding=null;dialogView=view;$('dialog-eyebrow').textContent=eyebrow;$('dialog-content').innerHTML=html;
  if(!$('overlay').open)$('overlay').showModal();$('overlay').scrollTop=0;audio.pause(true);
}
function closeDialog(resume=true){
  if(resume&&screen==='game'&&fieldTest&&game.finished){openFieldTestControls(lastResult);return;}
  pendingBinding=null;dialogView='';if($('overlay').open)$('overlay').close();
  if(resume&&screen==='game'){game.pause(false);input.setEnabled(true);measureBattleLayout();audio.pause(false);canvas.focus({preventScroll:true});}
  else if(resume&&screen==='civilian'){audio.pause(false);interwarScene?.setActive(true);}
  else if(resume){audio.pause(false);narrativePlayer?.setActive(true);}
}
function openPause(){
  if(screen==='civilian'){interwarScene?.openPause();return;}
  if(screen!=='game')return;
  if(fieldTest){openFieldTestControls();return;}
  openDialog('MISSION PAUSED',`<h2 id="dialog-title">${esc(chapter.title)}</h2><p class="dialog-intro">${esc(chapter.date)} · ${esc(chapter.location)}</p><p class="pause-stats">${esc(hud?.objective||chapter.mission.objective)}<br>Progress saves between chapters. Returning home restarts this action from its briefing.</p><div class="dialog-actions"><button class="button primary" id="resume-mission">Resume ↗</button><button class="button secondary" id="pause-orders">Current orders</button><button class="button secondary" id="pause-map">Field map</button><button class="button secondary" id="pause-settings">Settings</button><button class="button secondary" id="pause-journal">Journal</button></div><div class="dialog-actions"><button class="subtle-button" id="pause-story">Follow this action as story</button><button class="subtle-button" id="pause-retry">Restart action</button><button class="subtle-button" id="pause-home">Return home</button></div>`,'pause');
  $('resume-mission').onclick=()=>closeDialog();$('pause-orders').onclick=openOrders;$('pause-map').onclick=openMap;$('pause-settings').onclick=openSettings;$('pause-journal').onclick=()=>openJournal();$('pause-story').onclick=storyRoute;$('pause-retry').onclick=startCombat;$('pause-home').onclick=showHome;
}
function openOrders(){
  if(screen!=='game'||!hud)return;
  $('orders-unread').hidden=true;
  const pressure=[Number.isFinite(hud.friendlyCount)?`${hud.friendlyCount} infantry in the line`:'',hud.wave?.current?`Wave ${hud.wave.current} / ${hud.wave.total}`:'',hud.holdRemaining>0?`Hold ${Math.ceil(hud.holdRemaining)}s`:''].filter(Boolean).join(' · ');
  openDialog('ACTION PAUSED',`<h2 id="dialog-title">Current orders</h2><p class="dialog-intro">${esc(chapter.date)} · ${esc(chapter.title)}</p><h3 class="orders-objective">${esc(hud.objective)}</h3><p class="orders-metadata">${esc(hud.progress)} · ${esc(hud.distance??0)} m${pressure?' · '+esc(pressure):''}</p>${hud.interaction?`<p class="orders-condition">${esc(hud.interaction)}</p>`:''}${hud.order?`<section class="orders-detail"><p class="eyebrow">${esc(hud.officer||'FIELD ORDERS')} · ${esc(String(hud.operationStage||'').replaceAll('-',' '))}</p><p class="order-copy">${esc(hud.order)}</p></section>`:`<p>${esc(chapter.mission.objective||'Follow the amber field marker.')}</p>`}${lastFieldMessage&&!isSpokenOrder(lastFieldMessage)?`<p class="orders-message"><strong>Last field message:</strong> ${esc(lastFieldMessage)}</p>`:''}<p class="orders-message">Condition ${esc(hud.health)} · Ammunition ${esc(hud.ammo)} / ${esc(hud.reserve)} · ${esc($('hud-squad').textContent)}</p><div class="dialog-actions"><button class="button primary" id="orders-resume">Return to field</button><button class="button secondary" id="orders-map">Field map</button><button class="button secondary" id="orders-journal">Journal</button><button class="button secondary" id="orders-menu">Mission menu</button></div>`,'orders');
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
  openDialog('FIELD TESTS · PREVIEW',`<h2 id="dialog-title">Go straight to the part you want to test.</h2><p class="dialog-intro">Repeatable scenarios with no story prerequisite. Pause a test to reset it, switch equipment where available, or choose another. Your campaign checkpoint is kept separately.</p>${FIELD_TEST_GROUPS.map(group=>`<section class="field-test-group"><h3>${esc(group.title)}</h3><p>${esc(group.description)}</p><div class="field-test-grid">${FIELD_TESTS.filter(test=>test.group===group.id).map(test=>`<button class="field-test-card" data-field-test="${test.id}"><span class="eyebrow">${esc(test.era)} · ${test.year}</span><strong>${esc(test.title)}</strong><span>${esc(test.description)}</span><small>${test.focus.map(esc).join(' · ')}</small><b>Enter test ↗</b></button>`).join('')}</div></section>`).join('')}`,'field-tests');
  for(const button of document.querySelectorAll('[data-field-test]'))button.onclick=()=>startFieldTest(button.dataset.fieldTest);
}
function openFieldTestIntro(id){
  const test=getFieldTest(id);if(!test)return;
  openDialog('DIRECT FIELD TEST',`<h2 id="dialog-title">${esc(test.title)}</h2><p class="dialog-intro">${esc(test.description)}</p><ul>${test.checks.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><p class="fiction-note">This is an isolated playtest. Starting it does not advance or replace your campaign.</p><div class="dialog-actions"><button class="button primary" id="launch-direct-test">Enter test ↗</button><button class="button secondary" id="choose-field-test">All field tests</button></div>`,'field-test-intro');
  $('launch-direct-test').onclick=()=>startFieldTest(id);$('choose-field-test').onclick=openFieldTests;
}
function startFieldTest(id,weapon){
  const test=getFieldTest(id);if(!test)return;
  if(weapon&&test.options.weaponChoices?.includes(weapon))test.mission.weapon=weapon;
  fieldTest=test;previewMode=true;state=structuredClone(save||freshCampaign());lastResult=null;
  chapter={id:'field-test:'+id,year:test.year,date:String(test.year),title:test.title,location:'Isolated field test',mission:test.mission};
  startCombat();
}
function openFieldTestControls(result=null){
  if(!fieldTest)return;
  result||=game.finished?lastResult||{reason:'This test run has ended. Restart to continue.'}:null;
  const test=fieldTest,profile=game.weapon,weaponChoices=test.options.weaponChoices||[];
  openDialog(result?'FIELD TEST INTERRUPTED':'FIELD TEST PAUSED',`<h2 id="dialog-title">${esc(test.title)}</h2><p class="dialog-intro">${esc(result?.reason||test.description)}</p><ul class="field-test-checks">${test.checks.map(item=>`<li>${esc(item)}</li>`).join('')}</ul><dl class="field-test-readout"><div><dt>Equipment</dt><dd id="field-equipment">${esc(profile.label)} · ${profile.capacity} rounds</dd></div><div><dt>Test time</dt><dd>${Math.round(game.time)} s</dd></div><div><dt>Shots fired</dt><dd>${game.stats.shotsFired}</dd></div><div><dt>Squad</dt><dd>${game.squad.filter(a=>a.health>0).length} / ${game.squad.length}</dd></div></dl>${weaponChoices.length>1?`<div class="setting-row"><label for="field-weapon">Weapon comparison<small>Refills this weapon; your position and targets stay in place.</small></label><select id="field-weapon">${weaponChoices.map(id=>`<option value="${id}" ${id===profile.id?'selected':''}>${esc(WEAPON_PROFILES[id].label)}</option>`).join('')}</select></div>`:''}<div class="setting-row"><label for="field-casualty-detail">Casualty detail<small>Full includes blood and severe blast injuries. Reduced keeps complete clothed bodies.</small></label><select id="field-casualty-detail"><option value="full" ${settings.casualtyDetail==='full'?'selected':''}>Full</option><option value="reduced" ${settings.casualtyDetail==='reduced'?'selected':''}>Reduced</option></select></div><div class="dialog-actions">${result?'':'<button class="button primary" id="test-resume">Return to test ↗</button>'}<button class="button secondary" id="test-reset">Restart same test</button>${test.options.enemyBehavior==='stationary-targets'?'<button class="button secondary" id="test-reset-targets">Reset targets</button>':''}<button class="button secondary" id="test-settings">Settings & controls</button></div><div class="dialog-actions"><button class="subtle-button" id="test-switch">Choose another test</button><button class="subtle-button" id="test-home">Return home</button></div><p class="fiction-note">Reset uses the same layout and starting conditions. This test never writes a campaign outcome.</p>`,'field-test-controls');
  $('test-resume')?.addEventListener('click',()=>closeDialog());
  $('test-reset').onclick=()=>startFieldTest(test.id,game.weapon.id);
  $('test-reset-targets')?.addEventListener('click',()=>{game.resetPracticeTargets();closeDialog();});
  $('test-switch').onclick=openFieldTests;$('test-home').onclick=showHome;$('test-settings').onclick=openSettings;
  $('field-weapon')?.addEventListener('change',event=>{audio.stopTransientSounds();if(game.setWeapon(event.target.value)){test.mission.weapon=event.target.value;$('field-equipment').textContent=`${game.weapon.label} · ${game.weapon.capacity} rounds`;}});
  $('field-casualty-detail').onchange=event=>{settings.casualtyDetail=event.target.value;applySettings();};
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
  if(tab==='sources')body=`<p class="dialog-intro">These institutions document the history behind the fictional campaign. No historical source is presented as evidence that Karl or his invented contacts existed.</p>${SOURCES.map(s=>`<article class="source-entry"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a><p>${esc(s.institution)}</p></article>`).join('')}`;
  else if(tab==='history')body=visited.length?visited.map(c=>`<section class="campaign-act"><h3>${esc(c.date)} · ${esc(c.title)}</h3>${c.facts.map(f=>`<div class="history-fact">${esc(f.text)}<div class="source-links">${sourceLinks(f.sourceIds||c.sourceIds)}</div></div>`).join('')}</section>`).join(''):'<p class="empty-note">Historical notes from chapters you visit collect here. The full source archive is always available.</p>';
  else body=`<p class="dialog-intro">What Karl chose, and what followed. There is no score that can turn these choices into innocence.</p>${ledgerMarkup()}`;
  openDialog('FIELD JOURNAL',`<h2 id="dialog-title">What you carried.</h2><div class="journal-tabs" role="tablist" aria-label="Journal sections">${[['choices','Your choices'],['history','Historical notes'],['sources','Source archive']].map(([id,label])=>`<button role="tab" aria-selected="${tab===id}" class="${tab===id?'active':''}" data-tab="${id}">${label}</button>`).join('')}</div>${body}<div class="dialog-actions"><button class="button secondary" id="download-journal">Download journal</button><button class="button primary" id="journal-close">${screen==='game'?'Return to field':'Return'} →</button></div>`,'journal');
  for(const btn of document.querySelectorAll('[data-tab]'))btn.onclick=()=>openJournal(btn.dataset.tab);$('download-journal').onclick=downloadJournal;$('journal-close').onclick=()=>closeDialog();
}
function downloadJournal(){
  const body=['THE LONG RECKONING — FIELD JOURNAL','Fictional protagonist and personal events. Historical context is sourced separately.','',...state.decisions.flatMap(d=>[`${d.date} — ${d.chapterTitle}`,d.label,d.consequence,'']),'HISTORICAL SOURCES',...SOURCES.map(s=>`${s.institution}: ${s.title}\n${s.url}`)].join('\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='the-long-reckoning-journal.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Your journal is ready to download.');
}
function openSettings(){
  const range=(id,label,note,min,max,step)=>`<div class="setting-row"><label for="setting-${id}">${label}<small>${note}</small></label><div><input id="setting-${id}" data-setting="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${settings[id]}"><output id="output-${id}" class="eyebrow">${Math.round(settings[id]*100)}%</output></div></div>`;
  const check=(id,label,note)=>`<div class="setting-row"><label for="setting-${id}">${label}<small>${note}</small></label><input id="setting-${id}" data-setting="${id}" type="checkbox" ${settings[id]?'checked':''}></div>`;
  openDialog('SETTINGS & CONTROLS',`<h2 id="dialog-title">Make it comfortable.</h2><p class="dialog-intro">Changes save on this device. Difficulty applies when a field action starts. Every chapter can also be followed through its story.</p><div class="setting-row"><label for="setting-difficulty">Combat difficulty<small>Story is forgiving. Standard adds pressure. Veteran gives less room for mistakes.</small></label><select id="setting-difficulty" data-setting="difficulty">${['story','standard','veteran'].map(v=>`<option value="${v}" ${settings.difficulty===v?'selected':''}>${v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></div>${range('volume','Sound volume','Recorded rifles, field ambience and distant shellfire.',0,1,.05)}${check('muted','Mute all sound','Text communicates objectives and field messages.')}${range('textSize','Reading text size','Adjust story and interface text.',.9,1.25,.05)}${check('reducedMotion','Reduce motion & flashes','Disables camera shake and hit flashes.')}<div class="setting-row"><label for="setting-casualtyDetail">Casualty detail<small>Full includes blood and severe blast injuries. Reduced keeps complete clothed bodies.</small></label><select id="setting-casualtyDetail" data-setting="casualtyDetail"><option value="full" ${settings.casualtyDetail==='full'?'selected':''}>Full</option><option value="reduced" ${settings.casualtyDetail==='reduced'?'selected':''}>Reduced</option></select></div><h3 class="settings-section">Mobile controls</h3>${range('touchOpacity','Control visibility','Low opacity keeps the battlefield visible.',.12,.9,.02)}${range('touchScale','Joystick size','Floating sticks begin wherever your thumb lands.',.7,1.35,.05)}${range('aimSensitivity','Aim response','Lower values make changes of aim more gradual.',.3,1.5,.05)}${check('leftHanded','Swap joystick sides','Movement on the right; aim and fire on the left.')}${check('showTouch','Always show touch controls','Useful for tablets and touchscreen laptops.')}<h3 class="settings-section">Keyboard & mouse</h3><p class="dialog-intro">Select a binding, then press a key or mouse button. Backspace clears it. Escape cancels and always remains available to pause. Existing assignments are not overwritten.</p><div class="bindings-grid">${ACTIONS.map(a=>`<div class="binding-row"><span>${esc(a.label)}</span><button data-binding="${a.id}">${esc(bindingLabel(input.getBindings()[a.id]))}</button></div>`).join('')}</div><p id="binding-status" class="activity-status" role="status"></p><div class="dialog-actions"><button class="button secondary" id="reset-bindings">Reset controls</button><button class="button primary" id="settings-close">Done →</button></div>`,'settings');
  for(const el of document.querySelectorAll('[data-setting]'))el.addEventListener('input',()=>{const key=el.dataset.setting;settings[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;applySettings();if($('output-'+key))$('output-'+key).textContent=Math.round(settings[key]*100)+'%';});
  for(const btn of document.querySelectorAll('[data-binding]'))btn.onclick=()=>{pendingBinding=btn.dataset.binding;for(const other of document.querySelectorAll('[data-binding]'))other.textContent=bindingLabel(input.getBindings()[other.dataset.binding]);btn.textContent='Press a key…';$('binding-status').textContent='Waiting for '+ACTIONS.find(a=>a.id===pendingBinding).label.toLowerCase()+'.';};
  $('reset-bindings').onclick=()=>{input.resetBindings();openSettings();};$('settings-close').onclick=()=>{closeDialog();if(screen==='chapter')renderChapter();};
}
function captureBinding(event){
  if(!pendingBinding||dialogView!=='settings')return;
  if(event.type==='pointerdown'&&(event.pointerType==='touch'||event.target.closest('#settings-close, #close-dialog, #reset-bindings')))return;
  if(event.type==='pointerdown'&&event.target.closest('[data-binding]'))return;
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  const code=event.type==='keydown'?event.code:'Mouse'+event.button;
  event.preventDefault();event.stopImmediatePropagation();
  if(code==='Escape'){pendingBinding=null;openSettings();return;}
  const result=input.rebind(pendingBinding,code==='Backspace'?null:code);
  if(!result.ok){$('binding-status').textContent=result.reason;return;}
  const btn=document.querySelector(`[data-binding="${pendingBinding}"]`);if(btn)btn.textContent=bindingLabel(input.getBindings()[pendingBinding]);$('binding-status').textContent='Binding saved.';pendingBinding=null;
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
$('about-story').onclick=()=>{unlock();openAbout();};
for(const btn of document.querySelectorAll('[data-open]'))btn.onclick=()=>{unlock();if(btn.dataset.open==='campaign')openCampaign();else if(btn.dataset.open==='journal')openJournal();else openSettings();};
$('pause-button').onclick=openPause;$('orders-button').onclick=()=>fieldTest?openFieldTestControls():openOrders();$('journal-button').onclick=()=>openJournal();$('close-dialog').onclick=()=>closeDialog();
$('overlay').addEventListener('cancel',event=>{event.preventDefault();closeDialog();});
window.addEventListener('keydown',captureBinding,true);$('overlay').addEventListener('pointerdown',captureBinding,true);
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
document.addEventListener('visibilitychange',()=>{if(document.hidden){audio.pause(true);if(screen==='civilian'&&interwarScene)saveInterwar(interwarScene.checkpoint(),true);if(['game','civilian'].includes(screen)&&!$('overlay').open)openPause();}else if(!$('overlay').open){if(screen==='civilian')interwarScene?.setActive(true);else audio.pause(false);}});
window.addEventListener('blur',()=>{if(['game','civilian'].includes(screen)&&!$('overlay').open)openPause();});
window.addEventListener('error',event=>{console.error('Reckoning runtime error:',event.error||event.message);if(screen==='game'){input.setEnabled(false);game.pause(true);}else if(screen==='civilian')interwarScene?.setActive(false);toast('An error interrupted this view. Your chapter checkpoint is saved; reload to resume.');});
applySettings();showHome();
const directTest=new URL(window.location.href).searchParams.get('test');if(directTest&&getFieldTest(directTest))openFieldTestIntro(directTest);
requestAnimationFrame(frame);
// Read-only diagnostics for smoke checks; no campaign or combat mutation API is exposed.
window.__reckoning=Object.freeze({version:CAMPAIGN_META.version||'1.0.0',getSnapshot:()=>({screen,chapterId:chapter?.id||null,chapterIndex:state.chapterIndex,previewMode,fieldTest:fieldTest?.id||null,dialog:dialogView,flags:{...state.flags},decisionCount:state.decisions.length,completed:[...state.completed],settings:{...settings},combat:game.getSnapshot()})});
