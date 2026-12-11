import { OPPONENTS, createMatch, startRound, stepMatch, recover, drainEvents } from './engine.mjs';
import { createInput, DEFAULT_BINDINGS, DEFAULT_BINDINGS_P2 } from './input.mjs';
import { createAudio } from './audio.mjs';
import { createRenderer } from './renderer.mjs';
import { normalizeSportsSettings } from './dfe-controls/layout.mjs';
import { loadSettings, saveSettings, loadRecord, saveRecord } from './settings.mjs';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const keyLabel = code => ({Space:'Space',Escape:'Esc',ShiftLeft:'L Shift',ShiftRight:'R Shift',ArrowUp:'Up',ArrowDown:'Down',ArrowLeft:'Left',ArrowRight:'Right',NumpadDecimal:'Num .',NumpadEnter:'Num Enter',Enter:'Enter',Pause:'Pause',Backquote:'`',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'}[code] || String(code).replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num '));
const actionNames = {up:'Move up',down:'Move down',left:'Move left',right:'Move right',jab:'Jab',cross:'Cross',hook:'Hook',body:'Body shot',block:'Guard · hold',slip:'Slip',pause:'Pause / resume',recover:'Get up · hold'};
let settings = loadSettings();
let record = loadRecord();
let screen = 'menu', selectedMode = 'quick', selectedOpponent = 0;
let match = null, lastOptions = null, demo = createMatch({opponent:0,difficulty:'club'});
let countdown = 0, callUntil = 0, toastUntil = 0, now = 0, lastFrame = 0, uiAt = 0;
let recordingDone = false, ladderIndex = 0, nextLadder = false, bindingTarget = null;
let touchVisible = false, coachUntil = 0, nextCoach = 0;
const canvas = $('ring');
const renderer = createRenderer(canvas, settings);
const audio = createAudio(settings);
const dialogOpen = () => $('settings-dialog').open || $('help-dialog').open;
const input = createInput({
  canvas, touchRoot:$('touch-controls'), settings,
  activePlayers:() => match?.mode === 'versus' ? 2 : 1,
  isEnabled:() => screen === 'fight' && !dialogOpen() && match && ['fight','knockdown'].includes(match.phase),
  onUnlock:() => audio.unlock(),
  onPause:reason => {
    if (bindingTarget) return;
    if (dialogOpen()) {
      if (reason === 'key') ($('settings-dialog').open ? $('settings-dialog') : $('help-dialog')).close();
      return;
    }
    if (reason === 'key' && screen === 'paused') resumeGame();
    else if (screen === 'fight') pauseGame();
  },
});

function toast(message) { $('toast').textContent = message; $('toast').classList.add('visible'); toastUntil = now + 3.6; }
function savePreferences() {
  const okay = saveSettings(settings);
  $('save-status').textContent = okay ? '' : '· Storage unavailable; changes last for this visit';
  return okay;
}
function saveProgress() { if (!saveRecord(record)) toast('This browser cannot save your record. You can keep playing.'); updateRecord(); }
function usesTouch() {
  if (settings.touchMode === 'always') return true;
  if (settings.touchMode === 'never') return false;
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}
function updateVisibility() {
  const inFight = screen === 'fight';
  $('menu').hidden = screen !== 'menu';
  $('pause-screen').hidden = screen !== 'paused';
  $('round-screen').hidden = screen !== 'break';
  $('result-screen').hidden = screen !== 'result';
  $('hud').hidden = screen === 'menu';
  $('pause-button').hidden = !inFight && screen !== 'paused';
  $('pause-button').textContent = screen === 'paused' ? 'Resume' : 'Pause';
  touchVisible = usesTouch() && inFight && !dialogOpen();
  $('touch-controls').hidden = !touchVisible || match?.phase === 'knockdown';
  $('keyboard-hints').hidden = !inFight || touchVisible || match?.phase === 'knockdown';
  $('coach').hidden = !inFight || !settings.showHints || match?.phase !== 'fight';
  $('knockdown-panel').hidden = !inFight || match?.phase !== 'knockdown';
  $('coach').style.bottom = '';
  if (touchVisible) {
    const fitted = input.layout();
    if (innerWidth < innerHeight && fitted) {
      const controlsTop = Math.min(fitted.groups.move.top, fitted.groups.actions.top);
      $('coach').style.bottom = `${innerHeight - controlsTop + 14}px`;
      if (controlsTop - 169 < 220) $('coach').hidden = true;
    }
  }
  audio.setCrowd(inFight && !dialogOpen());
  document.body.dataset.screen = screen;
}
function setScreen(next) { screen = next; input.reset(); updateVisibility(); }
function updateRecord() {
  $('record-summary').textContent = `${record.wins} W · ${record.losses} L · ${record.kos} KO`;
  if (selectedMode === 'ladder') updateMenu();
}
function updateMenu() {
  document.querySelectorAll('[data-mode]').forEach(button => {
    const active = button.dataset.mode === selectedMode;
    button.classList.toggle('selected',active); button.setAttribute('aria-pressed',String(active));
  });
  const profile = OPPONENTS[selectedOpponent];
  $('opponent-name').textContent = profile.name;
  $('opponent-style').textContent = `${profile.nickname.toUpperCase()} · ${profile.style.toUpperCase()}`;
  $('opponent-description').textContent = profile.description;
  $('opponent-number').textContent = `${String(selectedOpponent+1).padStart(2,'0')} / 04`;
  $('opponent-section').hidden = selectedMode !== 'quick';
  $('mode-description').hidden = selectedMode === 'quick';
  $('difficulty').disabled = selectedMode === 'training' || selectedMode === 'versus' || (selectedMode === 'ladder' && !!record.ladderRun);
  $('rounds').disabled = selectedMode === 'training' || (selectedMode === 'ladder' && !!record.ladderRun);
  $('round-seconds').disabled = selectedMode === 'training' || (selectedMode === 'ladder' && !!record.ladderRun);
  const shownOptions = selectedMode === 'ladder' && record.ladderRun ? record.ladderRun : settings;
  $('difficulty').value = shownOptions.difficulty;
  $('rounds').value = shownOptions.rounds;
  $('round-seconds').value = shownOptions.roundSeconds;
  let start = 'STEP INTO THE RING';
  if (selectedMode === 'ladder') {
    const current = record.ladderRun?.next ?? 0;
    $('mode-description').textContent = record.ladderRun
      ? `Your run continues: bout ${current+1} of 4 against ${OPPONENTS[current].name}. Best run: ${record.ladderBest}/4. Wins save your place.`
      : `Four styles. Four fights. Work from First Bell to the Main Event. Best run: ${record.ladderBest}/4 · Titles: ${record.ladderTitles}.`;
    start = record.ladderRun ? `CONTINUE LADDER · BOUT ${current+1}` : 'START THE CLUB LADDER';
  }
  if (selectedMode === 'training') { $('mode-description').textContent = 'A quiet ring and a passive sparring partner. Practice range, combinations and recovery with no clock and no record.'; start='ENTER THE TRAINING RING'; }
  if (selectedMode === 'versus') { $('mode-description').textContent = 'Two people, one keyboard. Red: WASD + IJKL. Blue: arrows + number pad. Rebind either player in Settings. Local play on this device.'; start='RED CORNER VS BLUE CORNER'; }
  $('start-button').textContent = start;
  demo = createMatch({opponent:selectedMode==='ladder'?(record.ladderRun?.next??0):selectedOpponent});
  if (selectedMode === 'versus') {demo.fighters[1].name='Blue corner';demo.fighters[1].gloves='#74b8e2';demo.fighters[1].trunks='#365c80';}
}
function startGame(options = null) {
  audio.unlock();
  if (options === null) {
    if (selectedMode === 'ladder' && record.ladderRun) {
      const run=record.ladderRun;
      options={mode:'ladder',opponent:run.next,difficulty:run.difficulty,rounds:run.rounds,roundSeconds:run.roundSeconds};
    } else options={mode:selectedMode,opponent:selectedMode==='ladder'?0:selectedOpponent,difficulty:settings.difficulty,rounds:settings.rounds,roundSeconds:settings.roundSeconds};
  }
  if (options.mode === 'ladder') ladderIndex=options.opponent;
  lastOptions = {...options};
  match = createMatch({...options,seed:Math.floor(Math.random()*4294967296)});
  if (match.mode==='versus') {match.fighters[0].name='Player One';match.fighters[1].name='Player Two';match.fighters[1].gloves='#74b8e2';match.fighters[1].trunks='#365c80';}
  if (match.mode==='training') match.fighters[1].name='Sparring partner';
  recordingDone=false;nextLadder=false;countdown=2.1;coachUntil=now+8;nextCoach=now+12;
  renderer.clear();setScreen('fight');updateHUD();updateKeyHints();
  $('coach-text').textContent=match.mode==='versus'?'Red and blue corners: find your range and protect your stamina.':'You are red. Step in for the jab, then follow with a cross.';
  callText(match.mode==='training'?'TRAINING':`ROUND ${match.round}`,2.1);
}
function pauseGame() {
  if (screen!=='fight') return;
  setScreen('paused');$('fight-call').classList.remove('visible');
  $('resume-button').focus({preventScroll:true});
}
function resumeGame() {
  if (screen!=='paused') return;
  audio.unlock();setScreen('fight');
  if (countdown>0) callText(`ROUND ${match.round}`,countdown);
}
function mainMenu() {
  match=null;countdown=0;renderer.clear();setScreen('menu');
  $('fight-call').classList.remove('visible');updateMenu();
}
function callText(text, duration=1.1) { $('fight-call').textContent=text;$('fight-call').classList.add('visible');callUntil=now+duration; }
function makeStats(stats, names=['RED','BLUE']) {
  const accuracy = s => s.thrown ? `${Math.round(s.landed/s.thrown*100)}%` : '—';
  const rows=[['Landed / thrown',`${stats[0].landed} / ${stats[0].thrown}`,`${stats[1].landed} / ${stats[1].thrown}`],['Accuracy',accuracy(stats[0]),accuracy(stats[1])],['Clean hits',stats[0].clean,stats[1].clean],['Body shots',stats[0].body,stats[1].body],['Counters',stats[0].counters,stats[1].counters],['Knockdowns scored',stats[0].knockdowns,stats[1].knockdowns]];
  return `<table class="stats-table"><thead><tr><th scope="col">Punch stats</th><th scope="col" class="red-text">${escapeHTML(names[0])}</th><th scope="col" class="blue-text">${escapeHTML(names[1])}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table>`;
}
function scorecard() {
  if(!match.roundScores.length)return '<p class="field-note">No completed rounds. The stoppage decides the bout.</p>';
  const total=match.roundScores.reduce((a,r)=>[a[0]+r.scores[0],a[1]+r.scores[1]],[0,0]);
  return `<table class="score-table"><caption>Arcade scorecard</caption><thead><tr><th scope="col">Round</th><th scope="col" class="red-text">Red</th><th scope="col" class="blue-text">Blue</th></tr></thead><tbody>${match.roundScores.map(r=>`<tr><td>${r.round}</td><td>${r.scores[0]}</td><td>${r.scores[1]}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td>${total[0]}</td><td>${total[1]}</td></tr></tfoot></table>`;
}
function showBreak() {
  const round=match.roundScores.at(-1);
  $('break-eyebrow').textContent=`END OF ROUND ${match.round}`;
  $('break-title').textContent=round.winner===0?'Keep your rhythm.':round.winner===1?'Change the rhythm.':'A close round.';
  $('round-summary').innerHTML=`<div class="round-score"><span class="red-text">RED ${round.scores[0]}</span><span> — </span><span class="blue-text">${round.scores[1]} BLUE</span></div>${makeStats(round.stats)}`;
  const p=round.stats[0],o=round.stats[1];
  $('corner-advice').textContent=p.thrown>0&&p.landed/p.thrown<.32?'Too many punches from outside. Close the distance before you commit.':match.fighters[0].stamina<35?'You are spending your stamina too quickly. Throw two or three, then take a breath.':o.body>p.body+2?'They are working under your guard. Use your feet to get out of close range.':p.counters===0?'Time a slip against a head punch, then answer with a cross.':'You are finding openings. Stay patient and protect your lead.';
  $('next-round-button').textContent=`Start round ${match.round+1}`;
  $('fight-call').classList.remove('visible');setScreen('break');$('next-round-button').focus({preventScroll:true});
}
function showResult() {
  if(recordingDone)return;
  recordingDone=true;const result=match.result;
  const won=result.winner===0,drew=result.winner===null,local=match.mode==='versus';
  $('result-method').textContent=result.method==='Draw'?'DRAW':result.method==='Decision'?'ON THE SCORECARDS':result.method==='TKO'?'TECHNICAL KNOCKOUT':'KNOCKOUT';
  $('result-title').textContent=drew?'Honors even.':local?(won?'Red corner wins.':'Blue corner wins.'):(won?'Your hand goes up.':'Back to the gym.');
  $('result-reason').textContent=result.reason;
  $('result-stats').innerHTML=makeStats(match.fighters.map(f=>f.stats));
  $('scorecard').innerHTML=scorecard();
  if(!local && match.mode!=='training'){
    if(won)record.wins++;else if(drew)record.draws++;else record.losses++;
    if(won && ['KO','TKO'].includes(result.method))record.kos++;
  }
  nextLadder=false;
  if(match.mode==='ladder'){
    if(won){
      record.ladderBest=Math.max(record.ladderBest,ladderIndex+1);
      if(ladderIndex===OPPONENTS.length-1){
        record.ladderTitles++;record.ladderRun=null;
        $('result-title').textContent='Club champion.';
        $('result-reason').textContent=`Four opponents beaten. Club title number ${record.ladderTitles} is yours.`;
      }else{
        nextLadder=true;
        record.ladderRun={next:ladderIndex+1,difficulty:match.difficulty,rounds:match.rounds,roundSeconds:match.roundSeconds};
        $('result-reason').textContent=`Bout ${ladderIndex+1} of 4 won. Next up: ${OPPONENTS[ladderIndex+1].name}. Your place is saved.`;
      }
    } else if (!drew) record.ladderRun=null;
    else record.ladderRun={next:ladderIndex,difficulty:match.difficulty,rounds:match.rounds,roundSeconds:match.roundSeconds};
  }
  saveProgress();
  $('result-primary').textContent=nextLadder?'Next opponent':match.mode==='ladder'&&!drew?'New ladder run':'Rematch';
  $('fight-call').classList.remove('visible');setScreen('result');$('result-primary').focus({preventScroll:true});
}
function updateHUD() {
  if(!match)return;
  match.fighters.forEach((f,i)=>{
    const prefix=i?'blue':'red';
    $(prefix+'-name').textContent=f.name;
    $(prefix+'-kd').textContent=`KD ${f.knockdowns}`;
    $(prefix+'-health-value').textContent=Math.ceil(f.hp);
    $(prefix+'-health').style.transform=`scaleX(${clamp(f.hp/100,0,1)})`;
    $(prefix+'-stamina').style.transform=`scaleX(${clamp(f.stamina/100,0,1)})`;
    $(prefix+'-guard').style.transform=`scaleX(${clamp(f.guard/100,0,1)})`;
    $(prefix+'-status').textContent=f.down?'Down':f.guardBroken>0?'Guard broken':f.stamina<20?'Exhausted':f.counter>0?'Counter!':f.blocking?'Guard up':f.slip>0?'Slipping':f.stamina<45?'Recovering':'Ready';
  });
  const seconds=Math.max(0,Math.ceil(match.clock));
  $('clock-value').textContent=match.mode==='training'?'∞':`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  $('clock-value').parentElement.classList.toggle('warning',match.mode!=='training'&&seconds<=10);
  $('round-label').textContent=match.mode==='training'?'OPEN RING':`ROUND ${match.round} / ${match.rounds}`;
  $('match-label').textContent=match.mode==='ladder'?`LADDER ${ladderIndex+1} / 4`:match.mode==='versus'?'LOCAL 2P':match.mode==='training'?'PRACTICE':`${match.difficulty.toUpperCase()} BOUT`;
  if(match.phase==='knockdown'){
    const kd=match.knockdown, f=match.fighters[kd.fighter];
    $('knockdown-name').textContent=`${kd.fighter?'BLUE':'RED'} CORNER DOWN`;
    $('count-number').textContent=Math.min(10,Math.max(1,Math.ceil(kd.elapsed)));
    $('recovery-fill').style.width=`${clamp(kd.progress*100,0,100)}%`;
    const human=kd.fighter===0||match.mode==='versus';
    $('getup-help').textContent=match.mode==='training'?'Resetting for another exchange.':human?(usesTouch()&&kd.fighter===0?'Hold the button below to beat the count.':`Hold ${keyLabel((kd.fighter?settings.bindingsP2:settings.bindings).block)} or ${keyLabel((kd.fighter?settings.bindingsP2:settings.bindings).recover)} to get up.`):`${f.name} is trying to beat the count.`;
    $('touch-recover').hidden=!human||kd.fighter===1||match.mode==='training';
    $('recovery-fill').parentElement.hidden=!human;
  }
}
function updateKeyHints() {
  const b=settings.bindings;
  const hints=[[`${keyLabel(b.up)}${keyLabel(b.left)}${keyLabel(b.down)}${keyLabel(b.right)}`,'Move'],[keyLabel(b.jab),'Jab'],[keyLabel(b.cross),'Cross'],[keyLabel(b.hook),'Hook'],[keyLabel(b.body),'Body'],[keyLabel(b.block),'Guard'],[keyLabel(b.slip),'Slip']];
  $('keyboard-hints').innerHTML=hints.map(([key,text])=>`<span><kbd>${escapeHTML(key)}</kbd>${text}</span>`).join('');
  $('help-keys').innerHTML=`<div class="help-key-table">${hints.map(([key,text])=>`<kbd>${escapeHTML(key)}</kbd> ${text}`).join(' &nbsp; ')}<br><kbd>${escapeHTML(keyLabel(b.pause))}</kbd> Pause · Every key can be changed in Settings.</div>`;
}
function coachTip(text) {if(now>coachUntil){$('coach-text').textContent=text;coachUntil=now+5;}}
function processEvents(events) {
  for(const e of events){
    audio.event(e);renderer.event(e,match);
    if(e.type==='knockdown') {input.reset();updateVisibility();}
    if(e.type==='hit'&&!e.blocked&&e.defender===0&&e.counter)coachTip('That caught your recovery. Give the heavy punches room to breathe.');
    if(e.type==='block'&&e.attacker===0)coachTip('Their guard is high. Work the body, or draw the guard out of position.');
    if(e.type==='slip'&&e.fighter===0&&e.successful)coachTip('There is your opening. Answer the slip with a cross.');
  }
}
function frame(time) {
  now=time/1000;const dt=Math.min(.05,Math.max(0,(time-lastFrame)/1000||0));lastFrame=time;
  if(screen==='fight'&&!dialogOpen()&&match){
    if(countdown>0){countdown-=dt;if(countdown<=0){startRound(match);input.reset();updateVisibility();callText(match.mode==='training'?'FIND YOUR RANGE':'BOX!',.85);processEvents(drainEvents(match));}}
    else {
      const a=input.read(0),b=input.read(1);
      if(a.recover)recover(match,0);if(b.recover)recover(match,1);
      const phase=match.phase;stepMatch(match,[a,b],dt);processEvents(drainEvents(match));
      if(match.phase!==phase){
        input.reset();updateVisibility();
        if(match.phase==='fight'&&phase==='knockdown')callText('BOX!',.8);
        if(match.phase==='break')showBreak();
        if(match.phase==='finished')showResult();
      }
      if(now>nextCoach&&match.phase==='fight'){
        nextCoach=now+12;
        const f=match.fighters[0],o=match.fighters[1],distance=Math.hypot(f.x-o.x,f.y-o.y);
        coachTip(f.stamina<30?'Back off for a moment. Your punches need stamina.':distance>160?'Close the distance. Even the jab has a limit.':f.stats.thrown>4&&f.stats.landed/f.stats.thrown<.3?'You are coming up short. Step in before throwing.':'Jab, cross, then move. Make the next exchange yours.');
      }
    }
    if(now>uiAt){uiAt=now+.08;updateHUD();}
  }
  if(now>callUntil)$('fight-call').classList.remove('visible');
  if(now>toastUntil)$('toast').classList.remove('visible');
  renderer.render(match||demo,{menu:screen==='menu',paused:screen!=='fight'||dialogOpen(),touch:usesTouch(),time:now});
  requestAnimationFrame(frame);
}

// Native settings controls remain mounted while sliders move.
const touchSliders=[['opacity','Control opacity',10,100,1,'%'],['buttonSize','Action button size',44,80,1,'px'],['moveSize','Movement stick size',72,160,1,'px'],['inset','Distance from edges',0,64,1,'px'],['lift','Vertical lift',8,120,1,'px'],['moveDeadZone','Movement dead zone',4,40,1,'%']];
const soundSliders=[['soundVolume','Punches & bell',0,100,1,'%'],['crowdVolume','Crowd ambience',0,100,1,'%']];
function sliderMarkup(def,prefix){const[key,label,min,max,step,suffix]=def;return `<div class="setting-slider"><label for="${prefix}-${key}">${label}<output id="${prefix}-${key}-value"></output></label><input id="${prefix}-${key}" type="range" min="${min}" max="${max}" step="${step}" data-key="${key}" data-suffix="${suffix}"></div>`;}
$('touch-settings').innerHTML=touchSliders.map(d=>sliderMarkup(d,'touch')).join('');
$('audio-settings').innerHTML=soundSliders.map(d=>sliderMarkup(d,'audio')).join('');
function syncSettingsUI() {
  $('touch-mode').value=settings.touchMode;$('left-handed').checked=settings.touch.leftHanded;
  $('muted').checked=settings.muted;$('screen-shake').checked=settings.screenShake;$('extra-effects').checked=settings.extraEffects;$('show-hints').checked=settings.showHints;
  for(const[key,,,,,suffix]of touchSliders){const value=['opacity','moveDeadZone'].includes(key)?Math.round(settings.touch[key]*100):settings.touch[key];$(`touch-${key}`).value=value;$(`touch-${key}-value`).textContent=`${value}${suffix}`;}
  for(const[key,,,,,suffix]of soundSliders){const value=Math.round(settings[key]*100);$(`audio-${key}`).value=value;$(`audio-${key}-value`).textContent=`${value}${suffix}`;}
  $('difficulty').value=settings.difficulty;$('rounds').value=settings.rounds;$('round-seconds').value=settings.roundSeconds;
  $('sound-button').textContent=settings.muted?'Sound off':'Sound on';$('sound-button').setAttribute('aria-label',settings.muted?'Unmute audio':'Mute audio');
  updatePreview();renderBindings();
}
function updatePreview() {
  const preview=document.querySelector('.touch-preview');preview.style.setProperty('--preview-opacity',settings.touch.opacity);
  const stick=preview.querySelector('.preview-stick'),diamond=preview.querySelector('.preview-diamond');
  stick.style.left=settings.touch.leftHanded?'65%':'18%';diamond.style.right=settings.touch.leftHanded?'60%':'14%';
  stick.style.transform=`scale(${settings.touch.moveSize/110})`;diamond.style.transform=`scale(${settings.touch.buttonSize/65})`;
  $('layout-note').textContent=input.geometry?.fitted?'Your preferred size is saved. Controls fit smaller when this screen needs more space.':'Controls fit safely inside your screen.';
}
function applySettings() {
  settings.touch=normalizeSportsSettings(settings.touch);input.setSettings(settings);audio.setSettings(settings);renderer.setSettings(settings);
  document.documentElement.style.setProperty('--control-opacity',settings.touch.opacity);
  savePreferences();updateVisibility();updatePreview();updateKeyHints();
  $('sound-button').textContent=settings.muted?'Sound off':'Sound on';$('sound-button').setAttribute('aria-label',settings.muted?'Unmute audio':'Mute audio');
}
for(const[key,,,,,suffix]of touchSliders)$(`touch-${key}`).addEventListener('input',event=>{const value=Number(event.target.value);settings.touch[key]=['opacity','moveDeadZone'].includes(key)?value/100:value;$(`touch-${key}-value`).textContent=`${value}${suffix}`;applySettings();});
for(const[key,,,,,suffix]of soundSliders)$(`audio-${key}`).addEventListener('input',event=>{const value=Number(event.target.value);settings[key]=value/100;$(`audio-${key}-value`).textContent=`${value}${suffix}`;audio.unlock();applySettings();});
for(const[id,key]of [['muted','muted'],['screen-shake','screenShake'],['extra-effects','extraEffects'],['show-hints','showHints']])$(id).addEventListener('change',event=>{settings[key]=event.target.checked;applySettings();});
$('touch-mode').addEventListener('change',e=>{settings.touchMode=e.target.value;applySettings();});
$('left-handed').addEventListener('change',e=>{settings.touch.leftHanded=e.target.checked;applySettings();});
$('reset-touch').addEventListener('click',()=>{settings.touch=normalizeSportsSettings();settings.touchMode='auto';applySettings();syncSettingsUI();});

function bindingMap() {return $('binding-player').value==='1'?'bindingsP2':'bindings';}
function renderBindings() {
  const map=settings[bindingMap()];
  $('bindings').innerHTML=Object.entries(actionNames).map(([action,label])=>`<div class="binding-row"><span>${label}</span><button type="button" data-bind="${action}" aria-label="Rebind ${label}">${escapeHTML(keyLabel(map[action]))}</button></div>`).join('');
  $('bindings').querySelectorAll('[data-bind]').forEach(button=>button.addEventListener('click',()=>{const action=button.dataset.bind;cancelBinding();bindingTarget=action;const active=$('bindings').querySelector(`[data-bind="${action}"]`);active.classList.add('listening');active.textContent='Press key';active.focus({preventScroll:true});$('binding-message').textContent=`Press a key for ${actionNames[bindingTarget].toLowerCase()}.`;$('cancel-binding').hidden=false;$('settings-dialog').dataset.rebinding='true';input.reset();}));
}
function cancelBinding() {bindingTarget=null;$('settings-dialog').removeAttribute('data-rebinding');$('cancel-binding').hidden=true;$('binding-message').textContent='';renderBindings();}
window.addEventListener('keydown',event=>{
  if(!bindingTarget)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
  const key=event.code;
  if(!/^[A-Za-z][A-Za-z0-9]{1,35}$/.test(key)){toast('That key cannot be assigned. Try another.');return;}
  const map=settings[bindingMap()],other=settings[bindingMap()==='bindings'?'bindingsP2':'bindings'];
  const action=bindingTarget,old=map[action],occupied=Object.keys(map).find(a=>map[a]===key&&a!==action);
  if(occupied)map[occupied]=old;map[action]=key;
  cancelBinding();applySettings();
  if(Object.values(other).includes(key))$('binding-message').textContent='This key is also used by the other player. Change it before local 2P.';
},true);
$('cancel-binding').addEventListener('click',cancelBinding);
$('binding-player').addEventListener('change',cancelBinding);
$('reset-keys').addEventListener('click',()=>{const key=bindingMap();settings[key]={...(key==='bindings'?DEFAULT_BINDINGS:DEFAULT_BINDINGS_P2)};cancelBinding();applySettings();});
document.querySelectorAll('[data-settings-tab]').forEach(button=>button.addEventListener('click',()=>{cancelBinding();document.querySelectorAll('[data-settings-tab]').forEach(b=>b.classList.toggle('selected',b===button));document.querySelectorAll('[data-settings-panel]').forEach(p=>p.hidden=p.dataset.settingsPanel!==button.dataset.settingsTab);}));

function openDialog(id) {
  if(screen==='fight')pauseGame();
  input.reset();if(id==='settings-dialog')syncSettingsUI();
  $(id).showModal();updateVisibility();
}
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
for(const id of ['settings-dialog','help-dialog'])$(id).addEventListener('close',()=>{cancelBinding();input.reset();updateVisibility();});
$('settings-button').addEventListener('click',()=>openDialog('settings-dialog'));
$('pause-settings').addEventListener('click',()=>openDialog('settings-dialog'));
$('how-button').addEventListener('click',()=>openDialog('help-dialog'));
$('help-training').addEventListener('click',()=>{$('help-dialog').close();selectedMode='training';startGame();});
$('sound-button').addEventListener('click',()=>{settings.muted=!settings.muted;audio.unlock();applySettings();});
$('fullscreen-button').addEventListener('click',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('game').requestFullscreen();}
  catch{toast('Full screen is not available in this browser.');}
});
document.addEventListener('fullscreenchange',()=>{$('fullscreen-button').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
$('pause-button').addEventListener('click',()=>screen==='paused'?resumeGame():pauseGame());
$('resume-button').addEventListener('click',resumeGame);
$('home-button').addEventListener('click',()=>{if(screen==='fight')pauseGame();else if(screen!=='menu')mainMenu();});
$('quit-button').addEventListener('click',mainMenu);
$('break-menu-button').addEventListener('click',mainMenu);
$('result-menu').addEventListener('click',mainMenu);
$('restart-button').addEventListener('click',()=>startGame(lastOptions));
$('start-button').addEventListener('click',()=>startGame());
$('next-round-button').addEventListener('click',()=>{startRound(match);processEvents(drainEvents(match));setScreen('fight');callText(`ROUND ${match.round}`,1.1);updateHUD();});
$('result-primary').addEventListener('click',()=>{
  if(nextLadder){startGame({...lastOptions,opponent:ladderIndex+1});}
  else if(match.mode==='ladder'&&match.result.winner!==null){startGame({...lastOptions,opponent:0});}
  else startGame(lastOptions);
});
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{selectedMode=button.dataset.mode;updateMenu();}));
$('previous-opponent').addEventListener('click',()=>{selectedOpponent=(selectedOpponent+OPPONENTS.length-1)%OPPONENTS.length;updateMenu();});
$('next-opponent').addEventListener('click',()=>{selectedOpponent=(selectedOpponent+1)%OPPONENTS.length;updateMenu();});
for(const[id,key]of [['difficulty','difficulty'],['rounds','rounds'],['round-seconds','roundSeconds']])$(id).addEventListener('change',e=>{settings[key]=key==='difficulty'?e.target.value:Number(e.target.value);savePreferences();});
window.addEventListener('resize',()=>{renderer.resize();input.layout();if(screen==='fight')pauseGame();});
window.addEventListener('blur',()=>{if(screen==='fight')pauseGame();});
window.addEventListener('pagehide',()=>{input.reset();audio.setCrowd(false);});
window.addEventListener('error',()=>toast('The game hit an error. Return to the menu or reload to recover.'));
window.addEventListener('unhandledrejection',()=>toast('Something did not finish. Return to the menu or reload to recover.'));

syncSettingsUI();updateRecord();updateMenu();updateKeyHints();applySettings();
requestAnimationFrame(frame);
