import { FrameStats } from './frame-stats.mjs?v=0.16.0';
import { BaseballGame, PITCHES, PITCHERS, PITCHOUT, DEFENSIVE_ALIGNMENTS, STEP, BASES, BALL_RADIUS, PARKS, FIGHT_ACTIONS, AIM_AREA, PITCH_AIM_AREA, getPark, resolveParkId, fieldRadius } from './engine.mjs?v=0.16.0';
import { BallparkRenderer } from './renderer.mjs?v=0.16.0';
import { CompatibilityRenderer } from './fallback-renderer.mjs?v=0.16.0';
import { BallparkAudio } from './audio.mjs?v=0.16.0';
import { OnlineSession } from './online.mjs?v=0.16.0';
import { ONLINE_API_BASE } from './online-config.mjs?v=0.16.0';
import { DELIVERIES, TEAM_ROSTERS, clubStyle, resolveTeamId, getRoster, getLineup, getBatter, getBatterHand, getPitcher } from './rosters.mjs?v=0.16.0';
import { runnerControlState, runnerPositionLabel } from './runner-controls.mjs?v=0.16.0';
import { ReplayRecorder, ReplayController, REPLAY_SPEEDS, closePlayReviewState, homeRunPresentationActive } from './replay.mjs?v=0.16.0';
import { runnerSlideStatus } from './close-play.mjs?v=0.16.0';
import { matchupReport, renderMatchupReport } from './scouting.mjs?v=0.16.0';
import { INPUT_ACTIONS, normalizeInputMode, normalizeMouseAim, normalizeBindings, resolveInputMode, bindingLabel, isBindableCode, rebindAction, actionForKey, keyHeld, keyboardAimVector, aimFromScreen } from './input-settings.mjs?v=0.16.0';
import { resolvePlayerStyle, resolveBattingRoutine } from './player-styles.mjs?v=0.16.0';
import { cadenceStatus } from './cadence.mjs?v=0.16.0';
import { DEFAULT_RUNNER_OPACITY, GRAPHICS_PRESETS, normalizeRunnerOpacity, normalizeRunnerPanelOpacity, normalizeGraphicsQuality, graphicsQualityIndex, graphicsQualityAt, runnerVisibilityLabel } from './graphics-settings.mjs?v=0.16.0';

const BUILD_VERSION = '0.16.0';
const $ = id => document.getElementById(id);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const text = (element, value) => { const next = String(value); if (element.textContent !== next) element.textContent = next; };
const attribute = (element, name, value) => { const next = String(value); if (element.getAttribute(name) !== next) element.setAttribute(name, next); };
const setDisabled = (element, value) => { if (element.disabled !== !!value) element.disabled = !!value; };
const visible = (element, show) => { if (element.hidden === show) element.hidden = !show; };
const defaults = { innings: 3, difficulty: 'rookie', guidance: 'simple', sound: true, quality: 'auto', runnerOpacity: DEFAULT_RUNNER_OPACITY, showPerformance: false, pitcher: 'balanced', opponentPitcher: 'balanced', park: 'fenway', team: 'harbor', opponentTeam: 'foundry' };
// Developer layout fixtures use disposable preferences; ordinary sessions keep
// their existing club, park and accessibility settings on this device.
const inspectionMode = new URLSearchParams(location.search).get('qa') === '1';
let saved = {};
try { if(!inspectionMode)saved = JSON.parse(localStorage.getItem('dfe.baseball.preferences.v1') || '{}') || {}; } catch { /* Private browsing can decline persistence. */ }
const prefs = {
  team: resolveTeamId(saved.team, defaults.team),
  opponentTeam: resolveTeamId(saved.opponentTeam, defaults.opponentTeam),
  park: Object.hasOwn(PARKS, saved.park) ? saved.park : defaults.park,
  innings: [3, 6, 9].includes(+saved.innings) ? +saved.innings : defaults.innings,
  difficulty: ['rookie', 'club', 'pro'].includes(saved.difficulty) ? saved.difficulty : defaults.difficulty,
  guidance: ['simple', 'moderate', 'expert'].includes(saved.guidance) ? saved.guidance : defaults.guidance,
  sound: typeof saved.sound === 'boolean' ? saved.sound : defaults.sound,
  quality: normalizeGraphicsQuality(saved.quality),
  runnerOpacity: normalizeRunnerOpacity(saved.runnerOpacity),
  runnerPanelOpacity: normalizeRunnerPanelOpacity(saved.runnerPanelOpacity),
  showPerformance: saved.showPerformance === true,
  inputMode: normalizeInputMode(saved.inputMode),
  mouseAim: normalizeMouseAim(saved.mouseAim),
  bindings: normalizeBindings(saved.bindings),
  pitcher: PITCHERS[saved.pitcher] ? saved.pitcher : defaults.pitcher,
  opponentPitcher: PITCHERS[saved.opponentPitcher] ? saved.opponentPitcher : defaults.opponentPitcher,
};
function savePrefs() { if(inspectionMode)return;try { localStorage.setItem('dfe.baseball.preferences.v1', JSON.stringify(prefs)); } catch {} }

const refs = Object.fromEntries([
  'cadence-note','cadence-status','cadence-label','cadence-detail','cadence-progress','call-time-button','call-time-label','auto-continue-note',
  'input-dialog','input-title','input-mode','mouse-aim','input-mode-note','key-bindings','binding-status','close-input','home-input','pause-input','reset-bindings','desktop-aim-title','desktop-aim-detail','batter-style',
  'home-version','home-update','pause-update','build-info','performance-summary','show-performance','performance-overlay',
  'scout-dialog','scout-title','scout-content','scout-clubs-tab','scout-pitches-tab','scout-park-tab','close-scout','home-scout','pause-scout','catalog-counts','park-report',
  'park-tour','view-park','close-tour','previous-park','next-park','tour-title','tour-dimensions','tour-description','tour-count',
  'graphics-dialog','graphics-title','graphics-quality-value','graphics-quality-note','runner-opacity','runner-opacity-value','runner-panel-opacity','runner-panel-value','close-graphics','pause-graphics',
  'app','home-screen','game-ui','loading','error-panel','error-message','scorebug','practicebug','inning-label','away-score','home-score','away-bat','home-bat','count','outs',
  'practice-pitches','practice-hits','practice-hr','practice-best','role-banner','role-title','role-detail','pitch-readout','pitch-name','pitch-speed','timing-cue','timing-marker','timing-label',
  'status-tip','status-label','status-detail','controls','aim-label','aim-pad','aim-stick','pitch-picker-toggle','pitch-selection','pitch-meter','meter-marker','meter-label','power-button','bunt-button','bunt-warning','secondary-swings','defensive-tactics','tactics-summary','defense-alignment','defense-description','pitchout-button','pitchout-label','action-button','action-label','action-hint',
  'result-card','result-kicker','result-title','result-detail','contact-feedback','next-button','final-menu','line-score','event-toast','pause-dialog','pause-reason','help-dialog',
  'replay-button','review-actions','challenge-button','close-play-note','close-play-title','close-play-detail','replay-controls','replay-title','replay-play','replay-camera','replay-camera-tag','replay-speed','replay-auto-speed','replay-scrub','replay-event-marker','replay-event','replay-review','replay-review-status','replay-challenge','replay-time','replay-close','home-run-showcase','home-run-title','home-run-detail','home-run-skip',
  'sound-button','pause-sound','pause-button','help-button','innings','difficulty','guidance','pause-guidance','quality','setup-note',
  'pitcher','opponent-pitcher','pitcher-note','opponent-note','team','opponent-team','team-note','matchup-away','matchup-home','away-abbrev','home-abbrev','away-team-name','home-team-name','roster-ratings-note','field-controls','throw-status','field-control-hint',
  'runner-controls','runner-name','runner-position','runner-target','runner-picker','runner-diamond','runner-route','runner-marker','run-hold','run-hold-label','run-return','run-return-label','run-slide','run-slide-label','runner-slide-hint','runner-control-hint',
  'preplay-controls','preplay-toolbar','preplay-toggle','preplay-body','mobile-steal','preplay-title','preplay-state','preplay-runners','lead-actions','lead-back','lead-more','steal-button','steal-label','pickoff-actions','preplay-hint',
  'online-dialog','online-entry','online-lobby','online-status','online-title','create-room','join-room','room-code','room-share-code','room-players','room-ready','room-settings','rejoin-room',
  'connection-strip','connection-label','connection-detail','park','park-note','venue-name','edition-venue','edition-time','park-caption-time','park-caption-note','pause-venue',
  'roster-button','roster-dialog','roster-title','roster-side','roster-lineup-tab','roster-bullpen-tab','roster-lineup','roster-bullpen','roster-lineup-rows','roster-pitchers','roster-context','roster-status','close-roster',
  'roster-bench','mound-choice','mound-choice-detail','charge-mound',
  'fight-score','fight-your-name','fight-other-name','fight-your-health','fight-other-health','fight-clock','fight-stage','fight-controls','fight-hint','fight-energy','fight-energy-label','fight-ready','fight-jab','fight-guard','fight-dodge',
].map(id => [id, $(id)]));
const hudNodes = { outs: [...refs.outs.querySelectorAll('i')], bases: [...document.querySelectorAll('.base-diamond i')], diamond: document.querySelector('.base-diamond'), practiceTitle: refs.practicebug.querySelector('.score-heading span') };
const frameStats = new FrameStats();
const audio = new BallparkAudio(prefs.sound);
let renderer, rendererKind = 'webgl', game = new BaseballGame({ ...prefs, mode: 'exhibition', seed: 2003 });
let screen = 'menu', paused = false, helpOrigin = null, lastFrame = performance.now();
let graphicsOrigin = null;
let inputOrigin = null, bindingCapture = null;
let scoutOrigin = null, scoutReturnFocus = null, scoutSection = 'clubs', scoutSignature = '', tourActive = false, tourView = 'field';
let aim = { x: 0, y: 0 }, aimPointer = null, fieldContextMenuConsumed = false, pitchType = 'fastball', meter = { active: false, startedAt: 0, value: 0 };
let lastPhase = null, lastBattingSide = null, toastUntil = 0, frameError = false;
let selectedRunnerId = null, selectedThrowBase = null, lastRepertoire = '', runnerPickerSignature = '';
let preplayPickerSignature = '', online = null, onlineBusy = false, onlinePauseRequested = false, onlineAttempt = 0;
let rosterOrigin = null, rosterPauseAdded = false, rosterSection = 'lineup', rosterBusy = false, rosterSignature = '';
let fightBusy = false, chargeBusy = false, timeBusy = false, lastHudAt = -Infinity, lastPerformanceAt = -Infinity;
let lastUpdateCheck = -Infinity, updateAvailable = false;
let rosterPreparing = false, onlineRosterKey = '', onlineWarmup = null;
const renderOptions = {};
const replayRecorder = new ReplayRecorder(), replay = new ReplayController();
let skippedHomeRunId = null, handledHomeRunId = null, replayScrubbing = false, resumeAfterScrub = false;
const pressed = new Set();
const pointerMedia=matchMedia('(pointer: coarse)');
let lastInputPointer=null, touchMode=resolveInputMode(prefs.inputMode,pointerMedia.matches)==='touch';
refs.app.classList.toggle('touch-mode', touchMode);
refs.app.classList.toggle('desktop-mode', !touchMode);
refs.app.classList.toggle('field-mouse-aim', !touchMode&&prefs.mouseAim==='field');
refs.app.classList.toggle('pad-mouse-aim', !touchMode&&prefs.mouseAim==='pad');
const compactHUD = matchMedia('(max-width: 700px), (max-height: 530px) and (orientation: landscape)');
let secondaryPanel = null, meterRunning = false;
function setSecondaryPanel(panel = null) {
  secondaryPanel = compactHUD.matches ? panel : null;
  refs.app.classList.toggle('preplay-open', secondaryPanel === 'preplay');
  refs.app.classList.toggle('pitch-picker-open', secondaryPanel === 'pitch');
  attribute(refs['preplay-toggle'], 'aria-expanded', !compactHUD.matches || secondaryPanel === 'preplay');
  attribute(refs['pitch-picker-toggle'], 'aria-expanded', !compactHUD.matches || secondaryPanel === 'pitch');
  if (secondaryPanel !== 'tactics' && refs['defensive-tactics'].open) refs['defensive-tactics'].open = false;
}
function toggleSecondaryPanel(panel) {
  if (!compactHUD.matches || screen !== 'game' || paused || isOnlineBlocked() || meter.active) return;
  if (panel === 'pitch' && (game.isBatting || game.state.phase !== 'ready')) return;
  if (panel === 'preplay' && refs['preplay-controls'].hidden) return;
  setSecondaryPanel(secondaryPanel === panel ? null : panel);
}
compactHUD.addEventListener('change', () => setSecondaryPanel());
setSecondaryPanel();
const guidanceDescriptions = {
  simple: 'Timing cue, strike zone, and a little help between pitches.',
  moderate: 'Aim guide and short tips. Read the timing yourself.',
  expert: 'Just the essentials. Same baseball, fewer overlays.',
};

for (const id of ['innings','difficulty','guidance']) refs[id].value = String(prefs[id]);
function updateCadenceNote() {
  text(refs['cadence-note'],+refs.innings.value===3
    ? '3 innings keeps the quick pace. Choose 6 or 9 for batting routines, step-outs and calling time.'
    : `${refs.innings.value} innings: batters settle in, occasionally step out and can call Time. Balls, strikes and fouls flow into the next pitch.`);
}
updateCadenceNote();
refs['pause-guidance'].value = prefs.guidance;
refs['show-performance'].checked = prefs.showPerformance;
for (const [key, alignment] of Object.entries(DEFENSIVE_ALIGNMENTS)) {
  const option=document.createElement('option');option.value=key;option.textContent=alignment.label;
  refs['defense-alignment'].append(option);
}
text(refs['home-version'],`v${BUILD_VERSION}`);
text(refs['catalog-counts'], `${TEAM_ROSTERS.length} clubs · ${Object.keys(PITCHES).length} pitches · ${Object.keys(PARKS).length} parks`);
const shortName = name => { const parts=String(name||'Player').split(' '); return parts.length>1?`${parts[0][0]}. ${parts.slice(1).join(' ')}`:parts[0]; };
const pitcherPerson = (side, profileId, options = game.options) => getRoster(side, options).pitchers.find(p=>p.profileId===profileId)||getRoster(side, options).pitchers[0];
function fillPitchers() {
 for (const [id,side,key] of [['pitcher',0,'pitcher'],['opponent-pitcher',1,'opponentPitcher']]) {
  refs[id].replaceChildren();
  for (const pitcher of getRoster(side,prefs).pitchers) {
    const profile=PITCHERS[pitcher.profileId];
    if(!profile)continue;
    const option=document.createElement('option'); option.value=pitcher.profileId; option.textContent=`${shortName(pitcher.name)} · ${pitcher.throws} · ${profile.maxMph||Math.max(...profile.pitches.map(p=>profile.velocity[p]||PITCHES[p].mph))}`;
    option.title=`${pitcher.name} · ${profile.label} · ${pitcher.throws}HP`;
    refs[id].append(option);
  }
  refs[id].value=prefs[key];
 }
}
fillPitchers();
for(const [id,key] of [['team','team'],['opponent-team','opponentTeam']]) {
  for(const club of TEAM_ROSTERS){const option=document.createElement('option');option.value=club.id;option.textContent=club.name;refs[id].append(option);}
  refs[id].value=prefs[key];
  refs[id].addEventListener('change',()=>selectTeams().catch(fail));
}
function updateTeamLabels(options = game.options) {
  for(const [side,prefix] of [[0,'away'],[1,'home']]) {
    const club=getRoster(side,options),style=clubStyle(club.id);
    text(refs[`matchup-${prefix}`],club.name.toUpperCase());
    text(refs[`${prefix}-abbrev`],club.abbrev);
    text(refs[`${prefix}-team-name`],style.shortName);
    const rosterOption=refs['roster-side'].querySelector(`option[value="${side}"]`);if(rosterOption)text(rosterOption,club.name);
    const mark=document.querySelector(`.club-mark.${side===0?'harbor':'foundry'}`);
    if(mark){text(mark,style.mark);mark.style.background=style.cap;mark.style.color=style.trim;mark.title=club.name;}
  }
  const kids=[getRoster(0,options),getRoster(1,options)].some(club=>club.id==='backyard');
  const selected=getRoster(0,options);
  text(refs['team-note'],selected.id==='backyard'?'Backyard kids · adapted playable ratings. See Rosters for the original four-ball strengths.':`${clubStyle(selected.id).description}${kids?' Facing the Backyard Kids.':''}`);
}
async function selectTeams() {
  if(screen!=='menu'||rosterPreparing)return;
  prefs.team=resolveTeamId(refs.team.value,'harbor');prefs.opponentTeam=resolveTeamId(refs['opponent-team'].value,'foundry');
  game=new BaseballGame({...prefs,mode:'exhibition',seed:2003});
  fillPitchers();updatePitcherNotes();updateTeamLabels();savePrefs();
  if(!renderer)return;
  rosterPreparing=true;visible(refs.loading,true);
  try{await renderer.prepare?.(game.options);}
  finally{rosterPreparing=false;visible(refs.loading,false);resetFrameClock();}
}
updateTeamLabels();
for (const park of Object.values(PARKS)) {
  const option=document.createElement('option');option.value=park.id;option.textContent=park.label;
  refs.park.append(option);
}
refs.park.value=prefs.park;
function shortDimensions(parkId) {
  return `LF ${Math.round(fieldRadius(-Math.PI/4,parkId)/.3048)} · CF ${Math.round(fieldRadius(0,parkId)/.3048)} · RF ${Math.round(fieldRadius(Math.PI/4,parkId)/.3048)} ft`;
}
function updateParkDisplay(parkId=prefs.park) {
  const park=getPark(parkId),dimensions=shortDimensions(park.id);
  text(refs['venue-name'],park.shortName);text(refs['edition-venue'],park.shortName);
  const light=park.lighting||(['fenway','harbor'].includes(park.id)?'UNDER THE LIGHTS':park.id==='sandlot'?'EVENING GAME':'DAY GAME');
  text(refs['edition-time'],light);text(refs['park-caption-time'],light);
  text(refs['park-caption-note'],dimensions.toUpperCase());
  text(refs['pause-venue'],`${park.label} · ${dimensions}`);
}
function selectPark() {
  prefs.park=resolveParkId(refs.park.value);refs.park.value=prefs.park;
  const park=getPark(prefs.park);
  text(refs['park-note'],`${shortDimensions(park.id)}\n${park.description}`);
  refs.park.title=park.description;
  if(screen==='menu'){
    game.options.park=prefs.park;game.state.options.park=prefs.park;
    renderer?.setPark?.(prefs.park);updateParkDisplay();
  }
  if(tourActive)updateParkTour();
  savePrefs();
}
selectPark();

function updatePitcherNotes() {
  for(const [id,key,note,side] of [['pitcher','pitcher','pitcher-note',0],['opponent-pitcher','opponentPitcher','opponent-note',1]]) {
    const profile=PITCHERS[refs[id].value]||PITCHERS.balanced;
    prefs[key]=profile.id;text(refs[note],`${profile.pitches.length} pitches · ${profile.pitches.map(id=>PITCHES[id].label).join(', ')}.`);
    const person=pitcherPerson(side,profile.id);
    refs[id].title=`${person.name} · ${person.throws}HP · ${DELIVERIES[person.delivery]?.label||'Windup'}. ${profile.description||profile.name}`;
    if(screen==='menu')game.setStartingPitcher?.(side,profile.id);
  }
  savePrefs();
}
updatePitcherNotes();

const tourButtons=Array.from(document.querySelectorAll('.tour-angles button'));
function setTourView(view){
  tourView=view;refs['park-tour'].dataset.camera=view;
  for(const button of tourButtons)attribute(button,'aria-pressed',String(button.dataset.view===view));
}
for(const button of tourButtons)button.addEventListener('click',()=>setTourView(button.dataset.view));
function updateParkTour() {
  const park=getPark(prefs.park),ids=Object.keys(PARKS);
  text(refs['tour-title'],park.shortName);text(refs['tour-dimensions'],shortDimensions(park.id));
  text(refs['tour-description'],park.description);text(refs['tour-count'],`${ids.indexOf(park.id)+1} / ${ids.length}`);
  attribute(refs['tour-count'],'aria-label',`${park.label}, ballpark ${ids.indexOf(park.id)+1} of ${ids.length}`);
}
function openParkTour() {
  if(screen!=='menu'||rosterPreparing||!renderer)return;
  tourActive=true;setTourView('field');updateParkTour();visible(refs['home-screen'],false);visible(refs['park-tour'],true);
  refs.app.classList.add('is-touring');refs['tour-title'].focus({preventScroll:true});
}
function closeParkTour(focus=true) {
  if(!tourActive)return;
  tourActive=false;visible(refs['park-tour'],false);refs.app.classList.remove('is-touring');
  if(screen==='menu'){visible(refs['home-screen'],true);if(focus)refs['view-park'].focus({preventScroll:true});}
}
function browsePark(direction) {
  if(!tourActive)return;
  const ids=Object.keys(PARKS),index=ids.indexOf(prefs.park);
  refs.park.value=ids[(index+direction+ids.length)%ids.length];selectPark();
}
refs['view-park'].addEventListener('click',openParkTour);
refs['close-tour'].addEventListener('click',()=>closeParkTour());
refs['previous-park'].addEventListener('click',()=>browsePark(-1));
refs['next-park'].addEventListener('click',()=>browsePark(1));
function applyGuidance(value) {
  prefs.guidance = ['simple','moderate','expert'].includes(value) ? value : 'simple';
  refs.guidance.value = prefs.guidance; refs['pause-guidance'].value = prefs.guidance;
  for (const level of ['simple','moderate','expert']) refs.app.classList.toggle(`guidance-${level}`, level === prefs.guidance);
  text(refs['setup-note'], guidanceDescriptions[prefs.guidance]);
  if (game) { game.options.guidance = prefs.guidance; game.state.options.guidance = prefs.guidance; }
  savePrefs();
}
applyGuidance(prefs.guidance);
function updateGraphicsControls() {
  const index = graphicsQualityIndex(prefs.quality), preset = GRAPHICS_PRESETS[index];
  refs.quality.value = String(index);
  text(refs['graphics-quality-value'], preset.label);
  text(refs['graphics-quality-note'], preset.description);
  attribute(refs.quality, 'aria-valuetext', preset.label);
  refs['runner-opacity'].value = String(Math.round(prefs.runnerOpacity * 100));
  const runnerLabel = runnerVisibilityLabel(prefs.runnerOpacity);
  text(refs['runner-opacity-value'], runnerLabel);
  attribute(refs['runner-opacity'], 'aria-valuetext', runnerLabel);
  const panelPercent = Math.round(prefs.runnerPanelOpacity * 100);
  refs['runner-panel-opacity'].value = String(panelPercent);
  const panelLabel = panelPercent === 100 ? '100% · solid' : `${panelPercent}% · clear`;
  text(refs['runner-panel-value'], panelLabel);
  attribute(refs['runner-panel-opacity'], 'aria-valuetext', panelLabel);
  refs.app.style.setProperty('--runner-panel-opacity', String(prefs.runnerPanelOpacity));
  refs.app.style.setProperty('--runner-button-opacity', String(Math.min(1, prefs.runnerPanelOpacity + .15)));
  refs.app.style.setProperty('--runner-selected-opacity', String(Math.min(1, prefs.runnerPanelOpacity + .25)));
  text(refs['pause-graphics'], 'Picture & running visibility');
}
updateGraphicsControls();
function updateSoundButton() {
  refs['sound-button'].classList.toggle('muted', !prefs.sound);
  refs['sound-button'].setAttribute('aria-pressed', String(prefs.sound));
  refs['sound-button'].setAttribute('aria-label', prefs.sound ? 'Turn sound off' : 'Turn sound on');
  refs['sound-button'].title = prefs.sound ? 'Sound on' : 'Sound off';
  text(refs['pause-sound'], prefs.sound ? 'Sound on' : 'Sound off');
  attribute(refs['pause-sound'], 'aria-pressed', prefs.sound);
  attribute(refs['pause-sound'], 'aria-label', prefs.sound ? 'Turn sound off' : 'Turn sound on');
}
updateSoundButton();

function unlockAudio() { return audio.unlock(); }

function updatePerformanceInfo(force = false, now = performance.now()) {
  visible(refs['performance-overlay'], screen === 'game' && prefs.showPerformance && !paused);
  if (!force && (!prefs.showPerformance || now - lastPerformanceAt < 1000)) return;
  lastPerformanceAt = now;
  const stats = frameStats.summary(), details = renderer?.getDiagnostics?.() || {};
  const picture = rendererKind === 'webgl' ? '3D' : 'Compatibility picture';
  const width = details.width || renderer?.canvas?.width || 0, height = details.height || renderer?.canvas?.height || 0;
  const resolution = width && height ? ` · ${width} × ${height}` : '';
  text(refs['build-info'], `Pocket Baseball · v${BUILD_VERSION} · ${picture}${resolution}`);
  text(refs['performance-summary'], stats ? `${Math.round(stats.fps)} fps · ${stats.averageMs.toFixed(1)} ms average · ${Math.round(stats.worstMs)} ms longest frame · ${stats.slowFrames} frames over 50 ms in the last ${stats.frames} frames.` : 'Play a few pitches to measure frame timing.');
  text(refs['performance-overlay'], `v${BUILD_VERSION} · ${picture}\n${stats ? `${Math.round(stats.fps)} fps · ${stats.averageMs.toFixed(1)} ms · ${stats.slowFrames} slow` : 'Measuring…'}`);
}
async function checkForUpdate() {
  if (location.protocol === 'file:') return;
  const now = performance.now();
  if (document.hidden || now - lastUpdateCheck < 60_000) return;
  lastUpdateCheck = now;
  try {
    const response = await fetch('./health.json', { cache: 'no-store' });
    if (!response.ok) return;
    const latest = await response.json();
    const version = String(latest.version || '');
    if (!/^\d+\.\d+\.\d+$/.test(version)) return;
    const current = BUILD_VERSION.split('.').map(Number), next = version.split('.').map(Number);
    updateAvailable = next.some((part, i) => part > current[i] && next.slice(0, i).every((p, j) => p === current[j]));
    visible(refs['home-update'], updateAvailable); visible(refs['pause-update'], updateAvailable);
    if (updateAvailable) text(refs['home-update'], `v${version} available · reload`);
  } catch { /* An unavailable update check never interrupts a match. */ }
}

function resetInput() {
  pressed.clear();
  setSecondaryPanel();
  if (aimPointer !== null) { try { refs['aim-pad'].releasePointerCapture(aimPointer); } catch {} }
  aimPointer = null;
}
function resetFrameClock() { lastFrame = performance.now(); game.resetClock?.(); }
function showToast(message, seconds = 2) { text(refs['event-toast'], message); toastUntil = performance.now() + seconds * 1000; visible(refs['event-toast'], true); }

function resetHighlights() {
  replay.stop(); replayRecorder.reset(); skippedHomeRunId=null; handledHomeRunId=null; replayScrubbing=false;
  refs.app.classList.remove('replay-active','highlight-active');
  visible(refs['replay-controls'],false);visible(refs['home-run-showcase'],false);visible(refs['replay-button'],false);visible(refs['challenge-button'],false);visible(refs['review-actions'],false);visible(refs['close-play-note'],false);
}
function startReplay({automatic=false}={}) {
  const clip=replayRecorder.availableFor(game.state);
  if(screen!=='game'||paused||isOnlineBlocked()||!clip||refs['roster-dialog'].open||refs['help-dialog'].open)return false;
  resetInput();meter.active=false;toastUntil=0;visible(refs['event-toast'],false);
  replay.start(clip,{automatic,camera:clip.closePlay?'tag':clip.kind==='homeRun'?'ball':'broadcast'});
  updateHighlightHUD();updateHUD();
  refs['replay-close'].focus({preventScroll:true});
  return true;
}
function closeReplay({focus=true}={}) {
  const wasActive=replay.active;
  replay.stop();replayScrubbing=false;resetInput();lastFrame=performance.now();
  updateHighlightHUD();updateHUD();
  if(wasActive&&focus)refs['replay-button'].focus({preventScroll:true});
}
function skipHomeRun() {
  if(!game.state.homeRun)return;
  skippedHomeRunId=game.state.homeRun.id;handledHomeRunId=skippedHomeRunId;
  updateHighlightHUD();updateHUD();refs['next-button'].focus({preventScroll:true});
}
function updateHighlights(dt=0,wallDt=dt) {
  if(replay.active&&!replay.currentFor(game.state))closeReplay({focus:false});
  if(!replay.active)replayRecorder.observe(game.state);
  const hr=game.state.homeRun;
  if(!replay.active&&!paused&&!isOnlineBlocked()&&hr?.celebrationAllowed&&hr.id!==handledHomeRunId&&hr.id!==skippedHomeRunId&&!homeRunPresentationActive(game.state)&&replayRecorder.availableFor(game.state)) {
    if(startReplay({automatic:true}))handledHomeRunId=hr.id;
  }
  const ended=replay.update(dt,{paused:paused||isOnlineBlocked()||replayScrubbing,wallDt});
  if(ended){updateHUD();refs['replay-button'].focus({preventScroll:true});}
  updateHighlightHUD();
}
function replayTime(seconds) { const total=Math.floor(Math.max(0,seconds));return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`; }
function reviewState() { return closePlayReviewState(game.state,{online:!!online,localSide:online?.side??game.options.localSide}); }
function challengePlay() {
  if(screen!=='game'||paused||isOnlineBlocked()||!reviewState().canChallenge)return false;
  if(replay.active)closeReplay({focus:false});
  if(!dispatch({type:'challenge'})){showToast(game.lastRejection||'That call cannot be challenged.',1.8);return false;}
  replayRecorder.refreshReview(game.state);
  resetInput();resetFrameClock();updateHighlightHUD();updateHUD();
  refs['next-button'].focus({preventScroll:true});
  return true;
}
function updateHighlightHUD() {
  const state=game.state,show=screen==='game'&&homeRunPresentationActive(state,skippedHomeRunId)&&!replay.active;
  refs.app.classList.toggle('replay-active',replay.active);refs.app.classList.toggle('highlight-active',show);
  visible(refs['replay-controls'],screen==='game'&&replay.active);
  visible(refs['home-run-showcase'],show);
  const clip=replayRecorder.availableFor(state),review=reviewState(),hasReplay=state.phase==='result'&&!!clip;
  visible(refs['replay-button'],hasReplay);
  text(refs['replay-button'],clip?.closePlay?clip.closePlay.type==='tag'?'WATCH TAG':'WATCH CLOSE PLAY':'WATCH REPLAY');
  visible(refs['challenge-button'],review.canChallenge);setDisabled(refs['challenge-button'],paused||isOnlineBlocked());
  visible(refs['review-actions'],hasReplay||review.canChallenge);
  visible(refs['close-play-note'],review.show);
  if(review.show){text(refs['close-play-title'],review.title);text(refs['close-play-detail'],review.detail);attribute(refs['close-play-note'],'data-status',state.closePlay.status||'available');}
  if(show){
    const hr=state.homeRun,celebrating=!hr.active;
    text(refs['home-run-title'],celebrating?'TOUCH ’EM ALL':'HOME RUN!');
    const distance=hr.carryDistance??hr.distance??state.result?.distance;
    text(refs['home-run-detail'],[distance?`${Math.round(distance)} FT`:'',celebrating?hr.batter?.name:hr.lastImpact?.label].filter(Boolean).join(' · '));
  }
  if(!replay.active)return;
  const closePlay=replay.clip.closePlay,hasEvent=!!closePlay&&Number.isFinite(replay.clip.eventAt);
  text(refs['replay-title'],closePlay?`${closePlay.type==='force'?'FORCE':'TAG'} AT ${baseName(closePlay.base)}`:replay.clip.title||'The last play');
  text(refs['replay-play'],replay.playing?'PAUSE':'PLAY');attribute(refs['replay-play'],'aria-label',replay.playing?'Pause replay':'Play replay');
  setDisabled(refs['replay-camera-tag'],!closePlay);
  if(refs['replay-camera'].value!==replay.camera)refs['replay-camera'].value=replay.camera;
  const autoSpeed=replay.automatic&&!REPLAY_SPEEDS.includes(replay.speed);
  visible(refs['replay-auto-speed'],autoSpeed);
  if(autoSpeed)text(refs['replay-auto-speed'],`${replay.speed.toFixed(1)}×`);
  refs['replay-speed'].value=autoSpeed?'auto':String(replay.speed);
  if(!replayScrubbing)refs['replay-scrub'].value=String(Math.round(replay.elapsed/replay.clip.duration*1000));
  const position=closePlay?`${replay.elapsed.toFixed(1)} / ${replay.clip.duration.toFixed(1)}s`:`${replayTime(replay.elapsed)} / ${replayTime(replay.clip.duration)}`;
  text(refs['replay-time'],position);attribute(refs['replay-scrub'],'aria-valuetext',position);
  visible(refs['replay-event-marker'],hasEvent);visible(refs['replay-review'],hasEvent);
  if(hasEvent){
    refs['replay-event-marker'].style.left=`${replay.clip.eventAt/replay.clip.duration*100}%`;
    text(refs['replay-review-status'],review.title);
    attribute(refs['replay-event'],'aria-label',`Pause at the ${closePlay.type==='force'?'force':'tag'} call, ${replay.clip.eventAt.toFixed(1)} seconds into the replay`);
    visible(refs['replay-challenge'],review.canChallenge);setDisabled(refs['replay-challenge'],paused||isOnlineBlocked());
  }
}
refs['replay-button'].addEventListener('click',()=>startReplay());
refs['challenge-button'].addEventListener('click',challengePlay);
refs['replay-challenge'].addEventListener('click',challengePlay);
refs['replay-event'].addEventListener('click',()=>{replay.seekEvent();updateHighlightHUD();});
refs['replay-close'].addEventListener('click',()=>closeReplay());
refs['home-run-skip'].addEventListener('click',skipHomeRun);
refs['replay-play'].addEventListener('click',()=>{replay.toggle();updateHighlightHUD();});
refs['replay-camera'].addEventListener('change',event=>{replay.setCamera(event.target.value);updateHighlightHUD();});
refs['replay-speed'].addEventListener('change',event=>{replay.setSpeed(Number(event.target.value));updateHighlightHUD();});
refs['replay-scrub'].addEventListener('input',event=>{if(replay.active){replay.seek(Number(event.target.value)/1000*replay.clip.duration);updateHighlightHUD();}});
refs['replay-scrub'].addEventListener('pointerdown',()=>{if(replay.active){replayScrubbing=true;resumeAfterScrub=replay.playing;replay.playing=false;}});
for(const name of ['pointerup','pointercancel'])window.addEventListener(name,()=>{if(replayScrubbing){replayScrubbing=false;if(replay.active)replay.playing=resumeAfterScrub;updateHighlightHUD();}});

function rosterChangeReason(side) {
  if(screen==='menu')return '';
  if(game.options.mode==='practice')return 'Choose the practice opponent on the home screen.';
  if(side!==(online?.side??game.options.localSide??0))return 'Opponent’s staff · view only.';
  if(online&&(!online.connected||!['playing','paused'].includes(online.room?.status)))return 'A connected match is needed to change pitchers.';
  if(game.state.confrontation?.pitchingSide===side)return 'The hit batter is deciding whether to take first or charge.';
  if(!['ready','result','half'].includes(game.state.phase)||game.state.pending==='final')return 'Pitching changes are available between plays.';
  return '';
}
const rosterNode = (tag,className,value) => {const element=document.createElement(tag);if(className)element.className=className;if(value!==undefined)element.textContent=value;return element;};
const playerRating = value => clamp(Math.round((value||1)*80),1,99);
const rosterTopSpeed = Math.max(...TEAM_ROSTERS.flatMap(club=>[...club.lineup,...club.bench]).map(player=>player.speed));
function rosterPitchers(side) {
  if(game.getBullpen)return game.getBullpen(side);
  const selected=side===0?prefs.pitcher:prefs.opponentPitcher;
  return getRoster(side,game.options).pitchers.map(person=>({...PITCHERS[person.profileId],...person,pitchCount:0,energy:1,active:person.profileId===selected,removed:false,available:person.profileId!==selected}));
}
function renderRoster(force=false) {
  if(!refs['roster-dialog'].open)return;
  const side=+refs['roster-side'].value,club=getRoster(side,game.options),staff=rosterPitchers(side),reason=rosterChangeReason(side);
  const signature=JSON.stringify([side,rosterSection,screen,rosterBusy,reason,game.state.battingSide,game.state.batterIndex,game.state.lineupChanges,game.state.ejections,staff.map(p=>[p.id,p.active,p.removed,p.pitchCount,p.energy])]);
  if(!force&&signature===rosterSignature)return;
  rosterSignature=signature;
  const menu=screen==='menu',own=side===(online?.side??game.options.localSide??0);
  text(refs['roster-ratings-note'],club.ratingsNote||'Ratings describe relative playing strengths. Arm, throw accuracy, glove, and speed affect every defensive play.');
  text(refs['roster-context'],rosterSection==='lineup'?`${club.name}${!menu?(own?' · Your club':' · Opponent'):''} · Nine-player batting order`:(reason|| (menu?'Choose a starter for this club.':'Play is paused. Bring in a fresh arm, then return to the field.')));
  for(const section of ['lineup','bullpen']){
    const active=section===rosterSection,tab=refs[`roster-${section}-tab`];
    tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;visible(refs[`roster-${section}`],active);
  }
  if(rosterSection==='lineup'){
    const rows=getLineup(game.state,side).map((player,index)=>{
      const row=rosterNode('tr'),atBat=!menu&&side===game.state.battingSide&&index===game.state.batterIndex[side];
      row.classList.toggle('at-bat',atBat);
      row.append(rosterNode('td','batting-order',String(index+1)));
      const name=rosterNode('th','roster-player');name.scope='row';name.append(rosterNode('b','',player.name),rosterNode('small','',`#${player.number}${atBat?' · AT BAT':player.replaces?' · REPLACEMENT':''}`));row.append(name);
      const style=resolvePlayerStyle(player),routine=resolveBattingRoutine(player);name.append(rosterNode('small','player-style',`${style.body.label} · ${style.stance.label} · ${style.swing.label}`));
      if(routine.signature)name.append(rosterNode('small','player-routine',routine.label));
      row.append(rosterNode('td','',player.position),rosterNode('td','handedness',player.bats),rosterNode('td','rating',String(playerRating(player.contact))),rosterNode('td','rating',String(playerRating(player.power))),rosterNode('td','rating',String(clamp(Math.round(player.speed/rosterTopSpeed*99),1,99))));
      row.append(rosterNode('td','rating',String(Math.round((player.arm??.65)*99))),rosterNode('td','rating',String(Math.round((player.accuracy??.8)*99))),rosterNode('td','rating',String(Math.round((player.fielding??.8)*99))));
      if(player.classicRatings){const rating=player.classicRatings;name.append(rosterNode('small','classic-ratings',`’97 /4 · Bat ${rating.batting} · Run ${rating.running} · Pitch ${rating.pitching} · Field ${rating.fielding}`));}
      return row;
    });
    refs['roster-lineup-rows'].replaceChildren(...rows);
    const benchHeading=rosterNode('h3','','RESERVES'),benchRows=game.getBench(side).map(player=>{
      const row=rosterNode('p',player.ejected?'ejected':'');row.append(rosterNode('span','',`${player.name} · #${player.number}`),rosterNode('small','',`${player.bats} · ${player.ejected?'EJECTED':player.active?'IN LINEUP':'AVAILABLE'}`));return row;
    });
    const ejected=game.state.ejections[side].map(id=>[...club.lineup,...club.bench,...club.pitchers].find(p=>p.id===id)?.name).filter(Boolean);
    if(ejected.length)benchRows.push(rosterNode('p','ejected',`Ejected: ${ejected.join(', ')}`));
    refs['roster-bench'].replaceChildren(benchHeading,...benchRows);
  }else{
    const cards=staff.map(pitcher=>{
      const card=rosterNode('article','pitcher-card');card.classList.toggle('active',pitcher.active);card.classList.toggle('removed',pitcher.removed);card.dataset.pitcherId=pitcher.id;
      const heading=rosterNode('div','pitcher-card-heading'),name=rosterNode('div');
      name.append(rosterNode('h3','',pitcher.name),rosterNode('small','',`#${pitcher.number} · ${pitcher.throws}HP · ${pitcher.label||'Pitcher'}`));
      heading.append(name,rosterNode('span','pitcher-state',pitcher.active?(menu?'STARTER':'ACTIVE'):pitcher.ejected?'EJECTED':pitcher.removed?'USED':'AVAILABLE'));card.append(heading);
      card.append(rosterNode('p','pitcher-delivery',DELIVERIES[pitcher.delivery]?.label||'Classic windup'));
      if(pitcher.classicRatings)card.append(rosterNode('p','classic-ratings',`’97 Pitching ${pitcher.classicRatings.pitching}/4 · command and endurance adapted for this game`));
      const repertoire=rosterNode('p','pitcher-repertoire',pitcher.pitches.map(p=>PITCHES[p]?.label||p).join(' · '));card.append(repertoire);
      const energy=clamp(pitcher.energy??1,0,1),statistics=rosterNode('div','pitcher-stats');
      const maxMph=pitcher.maxMph||Math.max(...pitcher.pitches.map(p=>pitcher.velocity[p]||PITCHES[p].mph));
      for(const [label,value]of[['TOP SPEED',`${maxMph} mph`],['COMMAND',`${clamp(Math.round((pitcher.control||1)*90),1,99)}`],['PITCHES',`${pitcher.pitchCount||0}`]]){
        const item=rosterNode('span');item.append(rosterNode('b','',value),rosterNode('small','',label));statistics.append(item);
      }
      card.append(statistics);
      const stamina=rosterNode('div','pitcher-stamina');stamina.append(rosterNode('span','',`STAMINA ${Math.round(energy*100)}%`));
      const bar=rosterNode('meter');bar.min=0;bar.max=1;bar.low=.35;bar.high=.65;bar.optimum=1;bar.value=energy;bar.setAttribute('aria-label',`${pitcher.name}, stamina ${Math.round(energy*100)} percent`);stamina.append(bar);card.append(stamina);
      const action=rosterNode('button','pitcher-change',pitcher.active?(menu?'SELECTED STARTER':'CURRENT PITCHER'):pitcher.removed?'ALREADY USED':menu?'SELECT STARTER':reason?'AVAILABLE':'BRING IN');
      action.type='button';action.dataset.changePitcher=pitcher.id;action.disabled=rosterBusy||pitcher.active||pitcher.removed||!!reason;
      action.title=reason|| (pitcher.removed?'Removed pitchers cannot return.':pitcher.description||'');action.setAttribute('aria-label',`${action.textContent}: ${pitcher.name}`);card.append(action);
      return card;
    });
    refs['roster-pitchers'].replaceChildren(...cards);
  }
  refs['close-roster'].disabled=rosterBusy;
}
function openRoster(origin='game',section='lineup') {
  if(refs['roster-dialog'].open)return;
  if(replay.active)closeReplay({focus:false});
  rosterOrigin=screen==='menu'?'menu':(origin==='pause'||paused?'pause':'game');
  rosterPauseAdded=!!online&&!onlinePauseRequested;
  rosterSection=section;rosterBusy=false;rosterSignature='';
  refs['roster-side'].value=String(online?.side??(game.options.mode==='practice'?1:0));
  text(refs['roster-status'],'');
  if(screen==='game')pauseGame('Time is called while you manage the roster.',false);
  if(refs['pause-dialog'].open)refs['pause-dialog'].close();
  refs['roster-dialog'].showModal();renderRoster(true);refs['roster-title'].focus({preventScroll:true});refs['roster-dialog'].scrollTop=0;
}
function closeRoster() {if(!rosterBusy&&refs['roster-dialog'].open)refs['roster-dialog'].close();}
refs['roster-dialog'].addEventListener('close',()=>{
  const origin=rosterOrigin,releaseOwnPause=rosterPauseAdded;rosterOrigin=null;rosterPauseAdded=false;
  if(!origin)return;
  if(screen==='game'){
    if(origin==='game'||releaseOwnPause)resumeGame();
    if(paused&&!refs['pause-dialog'].open)refs['pause-dialog'].showModal();
    else if(origin==='pause'&&!releaseOwnPause){paused=true;if(!refs['pause-dialog'].open)refs['pause-dialog'].showModal();}
  }else $('home-roster').focus({preventScroll:true});
});
refs['roster-dialog'].addEventListener('cancel',event=>{event.preventDefault();closeRoster();});
refs['close-roster'].addEventListener('click',closeRoster);
refs['roster-side'].addEventListener('change',()=>{text(refs['roster-status'],'');renderRoster(true);});
for(const section of ['lineup','bullpen']){
  const tab=refs[`roster-${section}-tab`];
  tab.addEventListener('click',()=>{rosterSection=section;text(refs['roster-status'],'');renderRoster(true);});
  tab.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'lineup':event.key==='End'?'bullpen':section==='lineup'?'bullpen':'lineup';refs[`roster-${next}-tab`].click();refs[`roster-${next}-tab`].focus();}});
}
refs['roster-pitchers'].addEventListener('click',async event=>{
  const button=event.target.closest('[data-change-pitcher]');if(!button||button.disabled||rosterBusy)return;
  const side=+refs['roster-side'].value,pitcher=rosterPitchers(side).find(p=>p.id===button.dataset.changePitcher);
  if(!pitcher||rosterChangeReason(side))return;
  if(screen==='menu'){
    refs[side===0?'pitcher':'opponent-pitcher'].value=pitcher.profileId;updatePitcherNotes();renderRoster(true);
    text(refs['roster-status'],`${pitcher.name} will start for ${getRoster(side,game.options).name}.`);return;
  }
  rosterBusy=true;text(refs['roster-status'],'Making the pitching change…');renderRoster(true);
  try{
    const accepted=online?await online.send({type:'changePitcher',pitcherId:pitcher.id}):{ok:game.command({type:'changePitcher',pitcherId:pitcher.id,side}),error:game.lastRejection};
    if(!accepted.ok)throw new Error(accepted.error||'That pitching change is unavailable.');
    meter.active=false;lastRepertoire='';updatePitchButtons();updateHUD();
    text(refs['roster-status'],`${pitcher.name} is coming in. The count and runners stay as they were.`);
  }catch(error){text(refs['roster-status'],error.message||'The pitching change could not be completed.');}
  finally{rosterBusy=false;renderRoster(true);}
});

function onlineBase() {
  return ['localhost','127.0.0.1','[::1]'].includes(location.hostname) ? location.origin : (ONLINE_API_BASE || location.origin);
}
function isOnlineBlocked() { return !!online && (!online.connected || online.room?.status !== 'playing'); }
function dispatch(input) { if(replay.active)return false;return online ? (!isOnlineBlocked() && online.command(input)) : game.command(input); }
function onlineError(error) {
  const message=typeof error==='string'?error:error?.message||'The room could not be reached. Try again.';
  text(refs['online-status'],message);
  if(refs['roster-dialog'].open)text(refs['roster-status'],message);
  if(screen==='game')showToast(message,3.5);
}
function disconnectOnline() {
  const previous=online;online=null;onlinePauseRequested=false;onlineBusy=false;onlineAttempt++;
  if(previous)previous.leave().catch(()=>{});
  refs.app.classList.remove('is-online');
  visible(refs['connection-strip'],false);
  if(refs['online-dialog'].open)refs['online-dialog'].close();
  $('resume-button').disabled=false;text($('resume-button'),'BACK TO THE GAME');
  refs['create-room'].disabled=false;refs['join-room'].disabled=false;refs['rejoin-room'].disabled=false;
}
function newOnlineSession() {
  let session;
  session=new OnlineSession({baseUrl:onlineBase(),onChange:()=>{if(online===session)onlineChanged();},onError:error=>{if(online===session)onlineError(error);}});
  online=session;return session;
}
function prepareOnlineRosters(options) {
  const key=[getRoster(0,options).id,getRoster(1,options).id].join('/');
  // A local game can evict a previously prepared online pairing. Consult the
  // renderer's current cache, and never overlap an in-flight local preparation.
  const stillPrepared=key===onlineRosterKey&&(!renderer?.preparedTeams||renderer.preparedTeams.has(key));
  if(!renderer||onlineWarmup||rosterPreparing||stillPrepared)return;
  rosterPreparing=true;
  onlineWarmup=Promise.resolve(renderer.prepare?.(options)).then(()=>{onlineRosterKey=key;}).catch(fail).finally(()=>{rosterPreparing=false;onlineWarmup=null;onlineChanged();});
}
function onlineChanged() {
  if(!online)return;
  const room=online.room,players=room?.players||[];
  const hasRoom=!!online.code&&!!room;
  visible(refs['online-entry'],!hasRoom);visible(refs['online-lobby'],hasRoom);
  if(hasRoom){
    text(refs['room-share-code'],online.code);
    const options=online.game?.options||{};
    prepareOnlineRosters(options);
    text(refs['room-settings'],`${getPark(options.park).label} · ${options.innings||3} innings · ${options.difficulty||'rookie'} difficulty · You play ${`${getRoster(online.side,options).name} (${online.side===0?'visitors':'home'})`}.`);
    for(const side of [0,1]){
      let row=refs['room-players'].querySelector(`[data-side="${side}"]`);
      if(!row){row=document.createElement('div');row.className='room-player';row.dataset.side=String(side);const label=document.createElement('span');label.append(document.createElement('b'),document.createElement('small'));row.append(label,document.createElement('span'));refs['room-players'].append(row);}
      const player=players.find(p=>p?.side===side&&p.pitcher),person=pitcherPerson(side,player?.pitcher,options);
      text(row.querySelector('b'),`${getRoster(side,options).name.toUpperCase()}${side===online.side?' · YOU':''}`);
      text(row.querySelector('small'),player?`${person.name} · ${person.throws}HP`:'Waiting for your friend');
      text(row.lastElementChild,player?(player.connected?(player.ready?'READY':'IN ROOM'):'RECONNECTING'):'OPEN SEAT');
    }
    const me=players.find(p=>p?.side===online.side),both=players.filter(p=>p?.connected).length===2;
    refs['room-ready'].disabled=onlineBusy||rosterPreparing||!online.connected||!!me?.ready;
    text(refs['room-ready'],me?.ready?'READY · WAITING FOR FRIEND':'READY TO PLAY');
    if(!onlineBusy&&room.status==='waiting')text(refs['online-status'],both?'Both players are here. Ready up to begin.':'Give your friend the six-character code above.');
  }
  if(hasRoom&&!rosterPreparing&&['playing','paused','finished'].includes(room.status)&&(online.connected||(screen==='game'&&game===online.game))){
    if(screen!=='game'||game!==online.game)startOnlineGame();
    if(room.status==='playing'&&!onlinePauseRequested&&paused&&!refs['roster-dialog'].open&&!refs['graphics-dialog'].open&&!refs['scout-dialog'].open&&!refs['input-dialog'].open){paused=false;if(refs['pause-dialog'].open)refs['pause-dialog'].close();resetFrameClock();unlockAudio();}
    if(room.status==='paused'){
      if(!paused){audio.suspend();updatePerformanceInfo(true);}
      paused=true;resetInput();
      text(refs['pause-reason'],onlinePauseRequested?'Time is called. Resume when you are ready.':room.reason||'The match is paused while your opponent returns.');
      if(!refs['pause-dialog'].open&&!refs['help-dialog'].open&&!refs['roster-dialog'].open&&!refs['graphics-dialog'].open&&!refs['scout-dialog'].open&&!refs['input-dialog'].open)refs['pause-dialog'].showModal();
    }
    updateOnlineStatus();updateHUD({force:false});renderRoster();refreshScouting();
  }
  if(hasRoom&&room.status==='closed'){
    text(refs['online-status'],room.reason||'This room has closed. Create a new game.');
    refs['room-ready'].disabled=true;
    if(screen==='game'){
      paused=true;resetInput();text(refs['pause-reason'],room.reason||'This room has closed. Return to the ballpark to start a new match.');
      if(refs['help-dialog'].open){helpOrigin=null;refs['help-dialog'].close();}
      if(refs['graphics-dialog'].open){graphicsOrigin=null;refs['graphics-dialog'].close();}
      dismissScouting();dismissInput();
      if(refs['roster-dialog'].open){rosterOrigin=null;rosterPauseAdded=false;rosterBusy=false;refs['roster-dialog'].close();}
      if(!refs['pause-dialog'].open){updatePerformanceInfo(true);refs['pause-dialog'].showModal();}
      updateOnlineStatus();
    }
  }
}
function startOnlineGame() {
  dismissScouting();dismissInput();closeParkTour(false);
  resetHighlights();
  graphicsOrigin=null;if(refs['graphics-dialog'].open)refs['graphics-dialog'].close();
  audio.reset();fightBusy=false;chargeBusy=false;timeBusy=false;
  game=online.game;screen='game';paused=false;helpOrigin=null;lastPhase=null;lastBattingSide=null;
  updateTeamLabels();updateParkDisplay(game.options.park);renderer?.setPark?.(game.options.park);
  onlinePauseRequested=!!online.room?.pauseSides?.includes(online.side);
  aim={x:0,y:0};meter.active=false;selectedRunnerId=null;selectedThrowBase=null;lastRepertoire='';runnerPickerSignature='';preplayPickerSignature='';
  refs.app.classList.remove('is-menu');refs.app.classList.add('is-online');
  visible(refs['home-screen'],false);visible(refs['game-ui'],true);visible(refs['event-toast'],false);
  if(refs['online-dialog'].open)refs['online-dialog'].close();
  if(refs['pause-dialog'].open)refs['pause-dialog'].close();
  if(refs['roster-dialog'].open){rosterOrigin=null;refs['roster-dialog'].close();}
  frameStats.reset();lastHudAt=-Infinity;
  resetInput();resetFrameClock();updatePitchButtons();drawAimStick();
  unlockAudio().then(()=>audio.organ());refs.app.focus({preventScroll:true});
}
function updateOnlineStatus() {
  visible(refs['connection-strip'],!!online);if(!online)return;
  const room=online.room||{},blocked=isOnlineBlocked(),other=room.players?.find(p=>p?.side!==online.side);
  text(refs['connection-label'],`1v1 · ${online.code}`);
  let detail=online.connected?`${getRoster(online.side,online.game.options).abbrev} · ${Math.round(online.latencyMs||0)} ms`:'Reconnecting · play is held';
  if(room.status==='paused')detail=!other?.connected?'Opponent reconnecting · play is held':onlinePauseRequested?'Paused · resume when ready':'Opponent paused the match';
  if(room.status==='finished')detail='Match complete';
  if(room.status==='closed')detail='Room closed · return to ballpark';
  refs['connection-strip'].classList.toggle('waiting',blocked);text(refs['connection-detail'],detail);
  if(refs['pause-dialog'].open){
    const canResume=online.connected&&other?.connected&&(onlinePauseRequested||!room.pauseSides?.length)&&room.status!=='closed';
    $('resume-button').disabled=!canResume;
    text($('resume-button'),room.status==='closed'?'ROOM CLOSED':canResume?'BACK TO THE GAME':online.connected&&other?.connected?'WAITING FOR OPPONENT':'WAITING FOR CONNECTION');
  }
}
function openOnline() {
  unlockAudio();text(refs['online-status'],'');
  visible(refs['online-entry'],true);visible(refs['online-lobby'],false);
  visible(refs['rejoin-room'],Boolean(OnlineSession.hasSavedSession?.(onlineBase())));
  refs['online-dialog'].showModal();refs['online-title'].focus({preventScroll:true});
}
async function enterOnline(kind) {
  if(onlineBusy)return;
  if(kind==='join'&&!/^[A-Z0-9]{6}$/.test(refs['room-code'].value.trim().toUpperCase())){text(refs['online-status'],'Enter the six-character room code from your friend.');return;}
  const attempt=++onlineAttempt;
  onlineBusy=true;refs['create-room'].disabled=true;refs['join-room'].disabled=true;refs['rejoin-room'].disabled=true;
  text(refs['online-status'],'Opening the ballpark. The first connection can take a moment…');
  const session=newOnlineSession();
  try{
    if(kind==='create')await session.create({innings:+refs.innings.value,difficulty:refs.difficulty.value,guidance:refs.guidance.value,pitcher:refs.pitcher.value,park:refs.park.value,team:prefs.team,opponentTeam:prefs.opponentTeam});
    else if(kind==='join')await session.join(refs['room-code'].value.trim().toUpperCase(),{pitcher:refs.pitcher.value,team:prefs.team});
    else await session.rejoin();
  }catch(error){if(attempt===onlineAttempt){if(online===session){online=null;session.dispose().catch(()=>{});}visible(refs['online-entry'],true);visible(refs['online-lobby'],false);visible(refs['rejoin-room'],Boolean(OnlineSession.hasSavedSession?.(onlineBase())));onlineError(error);}}
  finally{if(attempt===onlineAttempt){onlineBusy=false;refs['create-room'].disabled=false;refs['join-room'].disabled=false;refs['rejoin-room'].disabled=false;onlineChanged();}}
}
$('open-online').addEventListener('click',openOnline);
refs['create-room'].addEventListener('click',()=>enterOnline('create'));
$('join-room-form').addEventListener('submit',event=>{event.preventDefault();enterOnline('join');});
refs['room-code'].addEventListener('input',()=>{refs['room-code'].value=refs['room-code'].value.toUpperCase().replace(/[^A-Z0-9]/g,'');});
refs['rejoin-room'].addEventListener('click',()=>enterOnline('rejoin'));
refs['room-ready'].addEventListener('click',async()=>{
  if(!online||onlineBusy)return;
  const session=online,attempt=onlineAttempt;onlineBusy=true;refs['room-ready'].disabled=true;
  try{await session.ready();}catch(error){if(online===session&&attempt===onlineAttempt)onlineError(error);}
  finally{if(online===session&&attempt===onlineAttempt){onlineBusy=false;onlineChanged();}}
});
$('copy-room-code').addEventListener('click',async()=>{if(!online)return;try{await navigator.clipboard.writeText(online.code);text(refs['online-status'],'Room code copied. Send it to your friend.');}catch{text(refs['online-status'],`Your room code is ${online.code}. Select it above to copy.`);}});
$('close-online').addEventListener('click',()=>{if(online)disconnectOnline();else refs['online-dialog'].close();$('game-title').focus({preventScroll:true});});
refs['online-dialog'].addEventListener('cancel',event=>{event.preventDefault();$('close-online').click();});

async function startGame(mode = 'exhibition', scenario = null) {
  if(rosterPreparing)return;
  dismissScouting();dismissInput();closeParkTour(false);
  rosterPreparing=true;visible(refs.loading,true);
  try { await renderer?.prepare?.(prefs); } catch(error) { fail(error); return; } finally { rosterPreparing=false;visible(refs.loading,false); }
  disconnectOnline();
  resetHighlights();
  audio.reset();fightBusy=false;chargeBusy=false;timeBusy=false;
  frameStats.reset();lastHudAt=-Infinity;
  const seed = (Date.now() ^ Math.floor(performance.now()*1000)) >>> 0;
  prefs.innings = +refs.innings.value; prefs.difficulty = refs.difficulty.value; prefs.guidance = refs.guidance.value;
  prefs.pitcher=refs.pitcher.value;prefs.opponentPitcher=refs['opponent-pitcher'].value;prefs.park=resolveParkId(refs.park.value);
  savePrefs();
  game = new BaseballGame({ seed, innings: prefs.innings, difficulty: prefs.difficulty, guidance: prefs.guidance, pitcher:prefs.pitcher, opponentPitcher:prefs.opponentPitcher, park:prefs.park, team:prefs.team, opponentTeam:prefs.opponentTeam, mode, scenario });
  aim = { x: 0, y: 0 }; meter.active = false; pitchType = 'fastball';
  screen = 'game'; paused = false; lastPhase = null; lastBattingSide = null; toastUntil = 0;
  selectedRunnerId=null;selectedThrowBase=null;lastRepertoire='';runnerPickerSignature='';preplayPickerSignature='';
  resetInput(); resetFrameClock();
  refs.app.classList.remove('is-menu');
  visible(refs['home-screen'], false); visible(refs['game-ui'], true); visible(refs['event-toast'], false);
  if (refs['pause-dialog'].open) refs['pause-dialog'].close();
  if (refs['help-dialog'].open) refs['help-dialog'].close();
  dismissInput();
  graphicsOrigin = null;
  if (refs['graphics-dialog'].open) refs['graphics-dialog'].close();
  if(refs['roster-dialog'].open){rosterOrigin=null;refs['roster-dialog'].close();}
  applyGuidance(prefs.guidance);updateTeamLabels();updateParkDisplay(prefs.park);renderer?.setPark?.(prefs.park);updatePitchButtons();updateHUD();
  unlockAudio().then(() => audio.organ());
  refs.app.focus({ preventScroll: true });
}
function returnHome() {
  dismissScouting();dismissInput();closeParkTour(false);
  resetHighlights();
  disconnectOnline();
  audio.reset();fightBusy=false;chargeBusy=false;timeBusy=false;
  screen = 'menu'; paused = false; helpOrigin = null; meter.active = false;
  resetInput(); resetFrameClock();
  if (refs['pause-dialog'].open) refs['pause-dialog'].close();
  if (refs['help-dialog'].open) refs['help-dialog'].close();
  dismissInput();
  graphicsOrigin = null;
  if (refs['graphics-dialog'].open) refs['graphics-dialog'].close();
  if(refs['roster-dialog'].open){rosterOrigin=null;rosterPauseAdded=false;rosterBusy=false;refs['roster-dialog'].close();}
  visible(refs['home-screen'], true); visible(refs['game-ui'], false);
  refs.app.classList.add('is-menu'); refs.app.classList.remove('is-playing','is-pitching','is-live','has-preplay','is-online','is-brawl');
  refs.app.classList.remove('meter-running'); meterRunning = false;
  attribute(refs.app, 'data-phase', 'menu');
  game = new BaseballGame({ ...prefs, mode: 'exhibition', seed: 2003 });
  updateTeamLabels();updateParkDisplay(prefs.park);renderer?.setPark?.(prefs.park);
  $('game-title').focus({ preventScroll: true });
  refs['home-screen'].scrollTop=0;
}
function pauseGame(reason = 'Take your time. The next pitch can wait.', showDialog = true) {
  if (screen !== 'game') return;
  audio.suspend();
  paused = true; resetInput(); resetFrameClock();
  if(online&&!onlinePauseRequested){onlinePauseRequested=true;online.pause().catch(onlineError);}
  updatePerformanceInfo(true); checkForUpdate();
  text(refs['pause-reason'], reason);
  if (showDialog && !refs['pause-dialog'].open && !refs['help-dialog'].open && !refs['roster-dialog'].open && !refs['graphics-dialog'].open && !refs['scout-dialog'].open && !refs['input-dialog'].open) refs['pause-dialog'].showModal();
}
function resumeGame() {
  if (screen !== 'game') return;
  if(online){
    const room=online.room,other=room?.players?.find(p=>p?.side!==online.side);
    if(!online.connected||room?.status==='closed'||!other?.connected||(!onlinePauseRequested&&room?.pauseSides?.length))return;
  }
  paused = false; resetInput(); resetFrameClock();
  if(online){onlinePauseRequested=false;online.resume().catch(onlineError);}
  if (refs['pause-dialog'].open) refs['pause-dialog'].close();
  refs.app.focus({ preventScroll: true });
  unlockAudio();
}
function openHelp(origin = 'game') {
  if (refs['help-dialog'].open) return;
  helpOrigin = screen === 'menu' ? 'menu' : (origin === 'pause' || paused ? 'pause' : 'game');
  if (screen === 'game') pauseGame(undefined, false);
  if (refs['pause-dialog'].open) refs['pause-dialog'].close();
  refs['help-dialog'].showModal();
  // Start long guides at their heading, rather than the bottom close button.
  $('help-title').focus({ preventScroll: true });
  refs['help-dialog'].scrollTop = 0;
}
function closeHelp() { if (refs['help-dialog'].open) refs['help-dialog'].close(); }
refs['help-dialog'].addEventListener('close', () => {
  const origin = helpOrigin; helpOrigin = null;
  if (screen === 'game' && origin === 'pause') pauseGame();
  else if (screen === 'game' && origin === 'game') resumeGame();
});
refs['pause-dialog'].addEventListener('cancel', event => { event.preventDefault(); resumeGame(); });

function updateScouting(section=scoutSection,focus=false) {
  scoutSection=['clubs','pitches','park'].includes(section)?section:'clubs';
  for(const id of ['clubs','pitches','park']){
    const tab=refs[`scout-${id}-tab`],selected=id===scoutSection;
    attribute(tab,'aria-selected',selected);tab.tabIndex=selected?0:-1;
  }
  attribute(refs['scout-content'],'aria-labelledby',`scout-${scoutSection}-tab`);
  renderMatchupReport(refs['scout-content'],scoutSection,matchupReport(game));
  scoutSignature=scoutingSignature();
  if(focus)refs[`scout-${scoutSection}-tab`].focus({preventScroll:true});
}
function scoutingSignature() {
  return JSON.stringify([game.options.team,game.options.opponentTeam,game.options.park,
    game.state.pitching?.map(side=>side.activeId),game.state.lineupChanges]);
}
function refreshScouting() {
  if(refs['scout-dialog'].open&&scoutSignature!==scoutingSignature())updateScouting();
}
function openScouting(section='clubs',origin='menu',returnFocus=refs['home-scout']) {
  if(refs['scout-dialog'].open)return;
  scoutOrigin=screen==='menu'?'menu':origin==='pause'||paused?'pause':'game';scoutReturnFocus=returnFocus;
  if(screen==='game')pauseGame(undefined,false);
  if(refs['pause-dialog'].open)refs['pause-dialog'].close();
  updateScouting(section);refs['scout-dialog'].showModal();refs['scout-title'].focus({preventScroll:true});refs['scout-dialog'].scrollTop=0;
}
function dismissScouting() {
  scoutOrigin=null;scoutReturnFocus=null;if(refs['scout-dialog'].open)refs['scout-dialog'].close();
}
refs['scout-dialog'].addEventListener('close',()=>{
  const origin=scoutOrigin,focus=scoutReturnFocus;scoutOrigin=null;scoutReturnFocus=null;resetFrameClock();
  if(screen==='game'&&origin==='pause'){pauseGame();refs['pause-scout'].focus({preventScroll:true});}
  else if(screen==='game'&&origin==='game')resumeGame();
  else if(screen==='menu'&&origin==='menu')focus?.focus({preventScroll:true});
});
refs['close-scout'].addEventListener('click',()=>refs['scout-dialog'].close());
refs['home-scout'].addEventListener('click',()=>openScouting());
refs['park-report'].addEventListener('click',()=>openScouting('park','menu',refs['park-report']));
refs['pause-scout'].addEventListener('click',()=>openScouting('clubs','pause',refs['pause-scout']));
for(const id of ['clubs','pitches','park']){
  const tab=refs[`scout-${id}-tab`];tab.addEventListener('click',()=>updateScouting(id));
  tab.addEventListener('keydown',event=>{
    const ids=['clubs','pitches','park'],index=ids.indexOf(id);
    const target=event.key==='Home'?0:event.key==='End'?2:event.key==='ArrowRight'?(index+1)%3:event.key==='ArrowLeft'?(index+2)%3:null;
    if(target!==null){event.preventDefault();updateScouting(ids[target],true);}
  });
}

function controlKey(action) { return bindingLabel(prefs.bindings,action); }
function updateControlHints() {
  for(const element of document.querySelectorAll('[data-key]'))text(element,controlKey(element.dataset.key));
  const directions=['aimUp','aimLeft','aimDown','aimRight'].map(id=>prefs.bindings[id][0]);
  const hint=refs['aim-pad'].parentElement.querySelector('.keyboard-hint');
  if(hint)text(hint,directions.map(code=>bindingLabel({key:[code]},'key')).join(' / '));
  attribute(refs['aim-pad'],'aria-label',`Aim control. Drag to aim, or use ${['aimUp','aimDown','aimLeft','aimRight'].map(controlKey).join(', ')}.`);
  attribute(refs['bunt-button'],'aria-label',`Bunt, key ${controlKey('bunt')}`);
  attribute(refs['call-time-button'],'aria-label',`Call time before the delivery, once per batter. Key ${controlKey('callTime')}.`);
  attribute(refs['power-button'],'title',`Power swing · ${controlKey('power')}`);
  attribute(refs['pause-button'],'title',`Pause · ${controlKey('pause')}`);
  attribute(refs['roster-button'],'title',`Roster and bullpen · ${controlKey('roster')}`);
  attribute(refs['help-button'],'title',`Field guide · ${controlKey('help')}`);
  updatePitchButtons();
}
function refreshInputMode(pointer=null) {
  if(pointer)lastInputPointer=pointer;
  const next=resolveInputMode(prefs.inputMode,pointerMedia.matches,lastInputPointer)==='touch',changed=next!==touchMode;
  touchMode=next;
  refs.app.classList.toggle('touch-mode',touchMode);refs.app.classList.toggle('desktop-mode',!touchMode);
  refs.app.classList.toggle('field-mouse-aim',!touchMode&&prefs.mouseAim==='field');
  refs.app.classList.toggle('pad-mouse-aim',!touchMode&&prefs.mouseAim==='pad');
  if(changed)resetInput();
  text(refs['input-mode-note'],`${prefs.inputMode==='auto'?'Automatic layout is currently using':'Selected layout:'} ${touchMode?'touch controls':'mouse and keyboard'}.`);
  if(screen==='game'&&changed)updateHUD();
}
function renderBindings() {
  const groups=new Map();
  for(const action of INPUT_ACTIONS){
    let group=groups.get(action.group);
    if(!group){group=document.createElement('section');group.className='key-group';const heading=document.createElement('h3');heading.textContent=action.group;group.append(heading);groups.set(action.group,group);}
    const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');
    row.className='key-row';label.textContent=action.label;button.type='button';button.dataset.bindAction=action.id;
    button.textContent=bindingCapture===action.id?'PRESS A KEY…':controlKey(action.id);
    button.setAttribute('aria-pressed',String(bindingCapture===action.id));button.setAttribute('aria-label',`Change ${action.label.toLowerCase()}, currently ${controlKey(action.id)}`);
    row.append(label,button);group.append(row);
  }
  refs['key-bindings'].replaceChildren(...groups.values());
}
function openInput(origin='menu') {
  if(refs['input-dialog'].open)return;
  inputOrigin=screen==='menu'?'menu':origin==='pause'||paused?'pause':'game';bindingCapture=null;
  if(screen==='game')pauseGame(undefined,false);
  if(refs['pause-dialog'].open)refs['pause-dialog'].close();
  refs['input-mode'].value=prefs.inputMode;refs['mouse-aim'].value=prefs.mouseAim;refreshInputMode();renderBindings();
  text(refs['binding-status'],'');refs['input-dialog'].showModal();refs['input-title'].focus({preventScroll:true});refs['input-dialog'].scrollTop=0;
}
function dismissInput() {inputOrigin=null;bindingCapture=null;if(refs['input-dialog'].open)refs['input-dialog'].close();}
refs['input-dialog'].addEventListener('close',()=>{
  const origin=inputOrigin;inputOrigin=null;bindingCapture=null;resetFrameClock();
  if(screen==='game'&&origin==='pause'){pauseGame();refs['pause-input'].focus({preventScroll:true});}
  else if(screen==='game'&&origin==='game')resumeGame();
  else if(screen==='menu'&&origin==='menu')refs['home-input'].focus({preventScroll:true});
});
refs['close-input'].addEventListener('click',()=>refs['input-dialog'].close());
refs['home-input'].addEventListener('click',()=>openInput());
refs['pause-input'].addEventListener('click',()=>openInput('pause'));
refs['input-mode'].addEventListener('change',()=>{bindingCapture=null;prefs.inputMode=normalizeInputMode(refs['input-mode'].value);refreshInputMode();renderBindings();savePrefs();});
refs['mouse-aim'].addEventListener('change',()=>{bindingCapture=null;prefs.mouseAim=normalizeMouseAim(refs['mouse-aim'].value);refreshInputMode();renderBindings();savePrefs();});
refs['key-bindings'].addEventListener('click',event=>{
  const button=event.target.closest('button[data-bind-action]');if(!button)return;
  bindingCapture=button.dataset.bindAction;renderBindings();
  refs['key-bindings'].querySelector(`[data-bind-action="${bindingCapture}"]`).focus({preventScroll:true});
  text(refs['binding-status'],'Press the new key. Escape cancels.');
});
refs['reset-bindings'].addEventListener('click',()=>{bindingCapture=null;prefs.bindings=normalizeBindings();renderBindings();updateControlHints();savePrefs();text(refs['binding-status'],'Default keyboard controls restored.');});
function captureBinding(event) {
  if(!bindingCapture)return false;
  if(event.ctrlKey||event.metaKey||event.altKey){text(refs['binding-status'],'Browser shortcuts stay available. Choose a key without Ctrl, Command, or Alt.');return true;}
  if(event.code!=='Escape'&&!isBindableCode(event.code,bindingCapture)){
    const action=bindingCapture;bindingCapture=null;renderBindings();refs['key-bindings'].querySelector(`[data-bind-action="${action}"]`).focus({preventScroll:true});
    text(refs['binding-status'],'That key stays with the browser. Key change cancelled.');return true;
  }
  event.preventDefault();event.stopPropagation();if(event.repeat)return true;
  if(event.code==='Escape'){bindingCapture=null;renderBindings();text(refs['binding-status'],'Key change cancelled.');return true;}
  const result=rebindAction(prefs.bindings,bindingCapture,event.code);
  if(!result.ok){text(refs['binding-status'],result.error);return true;}
  const action=bindingCapture;prefs.bindings=result.bindings;bindingCapture=null;renderBindings();updateControlHints();savePrefs();
  text(refs['binding-status'],`${INPUT_ACTIONS.find(a=>a.id===action).label}: ${controlKey(action)}.`);
  refs['key-bindings'].querySelector(`[data-bind-action="${action}"]`).focus({preventScroll:true});return true;
}
pointerMedia.addEventListener('change',()=>refreshInputMode());

function openGraphics(origin = 'menu') {
  if (refs['graphics-dialog'].open) return;
  graphicsOrigin = screen === 'menu' ? 'menu' : origin === 'pause' || paused ? 'pause' : 'game';
  if (screen === 'game') pauseGame(undefined, false);
  if (refs['pause-dialog'].open) refs['pause-dialog'].close();
  updateGraphicsControls();
  text(refs['close-graphics'], graphicsOrigin === 'pause' ? 'BACK TO PAUSE MENU' : graphicsOrigin === 'menu' ? 'DONE' : 'BACK TO THE GAME');
  refs['graphics-dialog'].showModal();
  refs['graphics-title'].focus({ preventScroll: true });
  refs['graphics-dialog'].scrollTop = 0;
}
refs['graphics-dialog'].addEventListener('close', () => {
  const origin = graphicsOrigin; graphicsOrigin = null;
  resetFrameClock();
  if (screen === 'game' && origin === 'pause') { pauseGame(); refs['pause-graphics'].focus({ preventScroll: true }); }
  else if (screen === 'game' && origin === 'game') resumeGame();
  else if (screen === 'menu' && origin === 'menu') $('home-graphics').focus({ preventScroll: true });
});

$('setup').addEventListener('submit', event => { event.preventDefault(); startGame('exhibition'); });
$('start-practice').addEventListener('click', () => startGame('practice'));
$('start-runners').addEventListener('click', () => startGame('practice','runners'));
$('start-mound').addEventListener('click', () => startGame('practice','mound'));
refs.park.addEventListener('change',selectPark);
refs.innings.addEventListener('change', () => { prefs.innings=+refs.innings.value;updateCadenceNote();savePrefs(); });
refs.difficulty.addEventListener('change', () => { prefs.difficulty=refs.difficulty.value;savePrefs(); });
refs.pitcher.addEventListener('change',updatePitcherNotes);
refs['opponent-pitcher'].addEventListener('change',updatePitcherNotes);
refs.guidance.addEventListener('change', () => applyGuidance(refs.guidance.value));
refs['pause-guidance'].addEventListener('change', () => applyGuidance(refs['pause-guidance'].value));
refs.quality.addEventListener('input', () => {
  const next = graphicsQualityAt(refs.quality.value);
  if (next !== prefs.quality) { prefs.quality = next; renderer?.setQuality(next); resetFrameClock(); }
  updateGraphicsControls(); savePrefs(); updatePerformanceInfo(true);
});
refs['runner-opacity'].addEventListener('input', () => {
  prefs.runnerOpacity = normalizeRunnerOpacity(Number(refs['runner-opacity'].value) / 100);
  updateGraphicsControls(); savePrefs();
});
refs['runner-panel-opacity'].addEventListener('input', () => {
  prefs.runnerPanelOpacity = normalizeRunnerPanelOpacity(Number(refs['runner-panel-opacity'].value) / 100);
  updateGraphicsControls(); savePrefs();
});
refs['show-performance'].addEventListener('change',()=>{prefs.showPerformance=refs['show-performance'].checked;savePrefs();updatePerformanceInfo(true);});
refs['home-update'].addEventListener('click',()=>location.reload());
refs['pause-update'].addEventListener('click',returnHome);
function toggleSound() { prefs.sound=!prefs.sound;audio.setEnabled(prefs.sound);updateSoundButton();savePrefs(); }
refs['sound-button'].addEventListener('click', toggleSound);
refs['pause-sound'].addEventListener('click', toggleSound);
refs['pause-button'].addEventListener('click', () => pauseGame());
refs['help-button'].addEventListener('click', () => openHelp());
$('home-help').addEventListener('click', () => openHelp('menu'));
$('home-graphics').addEventListener('click', () => openGraphics('menu'));
refs['pause-graphics'].addEventListener('click', () => openGraphics('pause'));
$('pause-help').addEventListener('click', () => openHelp('pause'));
$('home-roster').addEventListener('click',()=>openRoster('menu'));
refs['roster-button'].addEventListener('click',()=>openRoster('game','bullpen'));
$('pause-roster').addEventListener('click',()=>openRoster('pause','bullpen'));
$('close-help').addEventListener('click', closeHelp);
$('resume-button').addEventListener('click', event => {event.preventDefault();resumeGame();});
$('quit-button').addEventListener('click', returnHome);
refs['final-menu'].addEventListener('click', returnHome);
$('reload-button').addEventListener('click', () => location.reload());
$('fullscreen-button').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else { text($('fullscreen-button'), 'Use landscape for a wider field'); return; }
  } catch { text($('fullscreen-button'), 'Full screen unavailable in this browser'); }
});
document.addEventListener('fullscreenchange', () => {text($('fullscreen-button'),document.fullscreenElement?'Leave full screen':'Full screen');renderer?.resize();});

const pitchLabels = {fastball:'4-SEAM',changeup:'CHANGE',curveball:'CURVE',slider:'SLIDER',sinker:'SINKER',cutter:'CUTTER',splitter:'SPLITTER',knuckleball:'KNUCKLE',twoSeam:'2-SEAM',twoseam:'2-SEAM',sweeper:'SWEEPER',slurve:'SLURVE',screwball:'SCREW',eephus:'EEPHUS',circleChange:'CIRCLE CH',knuckleCurve:'K-CURVE',gyroSlider:'GYRO',forkball:'FORKBALL'};
function updatePitchButtons() {
  const keys=game.availablePitches||game.activePitcher?.pitches||PITCHERS.balanced.pitches;
  const repertoire=`${game.activePitcher?.id||''}:${keys.join('|')}`,signature=`${repertoire}#${keys.map((_,i)=>controlKey(`slot${i+1}`)).join('|')}`;
  if(signature!==lastRepertoire){
    if(lastRepertoire.split('#')[0]!==repertoire)pitchType=keys[0];
    lastRepertoire=signature;
    refs['pitch-selection'].replaceChildren();
    for(const [index,key] of keys.entries()){
      const button=document.createElement('button');button.type='button';button.dataset.pitch=key;
      const label=document.createElement('span');label.textContent=PITCHES[key].shortLabel||pitchLabels[key]||PITCHES[key].label.toUpperCase();
      const hotkey=document.createElement('small');hotkey.dataset.key=`slot${index+1}`;hotkey.textContent=controlKey(`slot${index+1}`);button.append(label,hotkey);
      button.setAttribute('aria-label',`${PITCHES[key].label}, key ${controlKey(`slot${index+1}`)}. ${PITCHES[key].description||''}`);
      button.title=`${PITCHES[key].label} · ${Math.round(game.activePitcher?.velocity?.[key]||PITCHES[key].mph)} mph. ${PITCHES[key].description||''}`;
      refs['pitch-selection'].append(button);
    }
  }
  if(pitchType!=='pitchout'&&!keys.includes(pitchType))pitchType=keys[0];
  for (const button of refs['pitch-selection'].querySelectorAll('button')) {
    const selected = button.dataset.pitch === pitchType;
    button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected));
  }
  const selectedPitch = pitchType === 'pitchout' ? PITCHOUT.label : PITCHES[pitchType].label;
  text(refs['pitch-picker-toggle'], PITCHES[pitchType]?.shortLabel || pitchLabels[pitchType] || selectedPitch.toUpperCase());
  attribute(refs['pitch-picker-toggle'], 'aria-label', `Choose pitch, currently ${selectedPitch}`);
}
refreshInputMode();updateControlHints();
function choosePitch(event) {
  const button=event.target.closest('button[data-pitch]');
  if(!button||screen!=='game'||paused||game.state.phase!=='ready'||game.isBatting)return;
  event.preventDefault();pitchType=button.dataset.pitch;setSecondaryPanel();updatePitchButtons();updateTacticsControls();unlockAudio();
}
refs['pitch-selection'].addEventListener('pointerdown',choosePitch);
refs['pitch-selection'].addEventListener('click',event=>{if(event.detail===0)choosePitch(event);});
bindPress(refs['pitch-picker-toggle'], () => toggleSecondaryPanel('pitch'));
refs['defensive-tactics'].addEventListener('toggle', () => {
  if (!compactHUD.matches) return;
  if (refs['defensive-tactics'].open) {
    if (screen !== 'game' || paused || isOnlineBlocked() || game.isBatting || game.state.phase !== 'ready' || meter.active) { refs['defensive-tactics'].open = false; return; }
    setSecondaryPanel('tactics');
  } else if (secondaryPanel === 'tactics') setSecondaryPanel();
});

function updateTacticsControls() {
  const s=game.state,show=screen==='game'&&!game.isBatting&&s.phase==='ready';
  visible(refs['defensive-tactics'],show);
  if(!show){if(refs['defensive-tactics'].open)refs['defensive-tactics'].open=false;return;}
  const alignment=s.defensiveAlignment?.[1-s.battingSide]||'normal';
  const config=DEFENSIVE_ALIGNMENTS[alignment]||DEFENSIVE_ALIGNMENTS.normal;
  if(refs['defense-alignment'].value!==alignment)refs['defense-alignment'].value=alignment;
  text(refs['defense-description'],config.description);
  text(refs['tactics-summary'],pitchType==='pitchout'?'PITCHOUT':config.label);
  const blocked=paused||isOnlineBlocked()||meter.active;
  setDisabled(refs['defense-alignment'],blocked);setDisabled(refs['pitchout-button'],blocked);
  attribute(refs['pitchout-button'],'aria-pressed',pitchType==='pitchout');
  text(refs['pitchout-label'],pitchType==='pitchout'?'CANCEL PITCHOUT':'PITCHOUT');
  if(meter.active&&refs['defensive-tactics'].open)refs['defensive-tactics'].open=false;
}
function choosePitchout() {
  if(screen!=='game'||paused||isOnlineBlocked()||game.isBatting||game.state.phase!=='ready'||meter.active)return;
  pitchType=pitchType==='pitchout'?(game.availablePitches?.[0]||'fastball'):'pitchout';
  setSecondaryPanel();
  unlockAudio();updatePitchButtons();updateHUD();
  if(pitchType==='pitchout')showToast('PITCHOUT · BALL IF TAKEN · QUICKER THROW',1.8);
}
refs['pitchout-button'].addEventListener('click',choosePitchout);
refs['defense-alignment'].addEventListener('change',()=>{
  if(screen!=='game'||paused||isOnlineBlocked()||game.isBatting||game.state.phase!=='ready'||meter.active){updateTacticsControls();return;}
  const alignment=refs['defense-alignment'].value;
  if(!dispatch({type:'defense',alignment}))showToast(game.lastRejection||'Set the defense before the delivery.',1.8);
  else showToast(`${DEFENSIVE_ALIGNMENTS[alignment].label.toUpperCase()} · FIELDERS SET`,1.2);
  updateHUD();
});


const baseName=base=>({0:'HOME',1:'1ST',2:'2ND',3:'3RD',4:'HOME'})[base]||'BASE';
function liveRunners(){return(game.state.runners||[]).filter(r=>!r.out&&!r.scored&&(r.pathPosition??r.base??0)<4);}
function selectedRunner(){
  const runners=liveRunners();
  let runner=runners.find(r=>String(r.id)===String(selectedRunnerId));
  if(!runner){runner=runners.find(r=>r.id===game.state.play?.batter?.id)||runners.find(r=>(r.fromBase??r.base)===0)||runners[0];selectedRunnerId=runner?.id??null;}
  return runner;
}
function runnerName(r){return r.name?shortName(r.name).toUpperCase():r.id===game.state.play?.batter?.id||(r.fromBase??r.base)===0?'BATTER':`RUNNER ${r.number||r.id}`;}
function runnerControlsFor(runner){
  return runnerControlState(runner,{forcedBase:game._forceBase(runner),blockedBases:[1,2,3,4].filter(base=>game._baseBlocked(runner,base))});
}
function controlRunner(action,base){
  if(screen!=='game'||paused||isOnlineBlocked()||game.state.phase!=='live'||game.state.play?.fair===false||!game.isBatting)return;
  const runner=selectedRunner();if(!runner)return;
  unlockAudio();
  const command={type:'run',runnerId:runner.id,...(Number.isInteger(base)?{base}:{action})};
  if(!dispatch(command))showToast(game.lastRejection||'That runner cannot make this move.',1.6);
  else if(online)showToast(`${runnerName(runner)} · ${Number.isInteger(base)?baseName(base):action==='retreat'?'RETURN':action.toUpperCase()} REQUESTED`,1.1);
  else {
    const state=runnerControlsFor(runner);
    showToast(`${runnerName(runner)} · ${action==='slide'?runnerSlideStatus(runner).label:runner.tagRequired?state.targetLabel:action==='hold'?`HOLD AT ${baseName(state.destination)}`:action==='retreat'?`RETURN TO ${baseName(state.destination)}`:`TO ${baseName(state.destination)}`}`,1.1);
  }
  updateLiveControls();
}
function cycleRunner(){
  if(screen!=='game'||paused||isOnlineBlocked()||!['ready','windup','pitch','live'].includes(game.state.phase)||game.state.play?.fair===false||!game.isBatting)return;
  const runners=liveRunners();if(!runners.length)return;
  const index=runners.findIndex(r=>String(r.id)===String(selectedRunnerId));
  selectedRunnerId=runners[(index+1)%runners.length].id;updateLiveControls();updatePreplayControls();
}
function throwToBase(base){
  if(screen!=='game'||paused||isOnlineBlocked()||game.state.phase!=='live'||game.state.play?.fair===false||game.isBatting)return;
  unlockAudio();
  if(dispatch({type:'throw',base})){selectedThrowBase=base;updateLiveControls();}
  else showToast(game.lastRejection||'Wait for the fielder to get the ball.',1.6);
}
function bindPress(element,handler){
  element.addEventListener('pointerdown',event=>{if(element.disabled)return;event.preventDefault();handler(event);});
  element.addEventListener('click',event=>{if(!element.disabled&&event.detail===0)handler(event);});
}
for(const button of refs['field-controls'].querySelectorAll('[data-throw]'))bindPress(button,()=>throwToBase(+button.dataset.throw));
for(const button of refs['runner-diamond'].querySelectorAll('[data-run-base]'))bindPress(button,()=>{if(!button.disabled)controlRunner(null,+button.dataset.runBase);});
bindPress(refs['run-hold'],()=>controlRunner('hold'));
bindPress(refs['run-return'],()=>controlRunner('retreat'));
bindPress(refs['run-slide'],()=>controlRunner('slide'));
function pickRunner(event){
  const button=event.target.closest('button[data-runner-id]');if(!button||paused||isOnlineBlocked())return;
  event.preventDefault();selectedRunnerId=liveRunners().find(r=>String(r.id)===button.dataset.runnerId)?.id??null;updateLiveControls();
}
refs['runner-picker'].addEventListener('pointerdown',pickRunner);
refs['runner-picker'].addEventListener('click',event=>{if(event.detail===0)pickRunner(event);});

function preplayCommand(type,action){
  if(screen!=='game'||paused||isOnlineBlocked()||!game.isBatting||!['ready','windup','pitch'].includes(game.state.phase))return;
  const runner=selectedRunner();if(!runner)return;
  unlockAudio();
  if(!dispatch({type,runnerId:runner.id,...(action?{action}:{})}))showToast(game.lastRejection||'Wait for the runner to settle.',1.8);
  updatePreplayControls();
}
function pickOff(base){
  if(screen!=='game'||paused||isOnlineBlocked()||game.isBatting||game.state.phase!=='ready')return;
  unlockAudio();meter.active=false;
  if(!dispatch({type:'pickoff',base}))showToast(game.lastRejection||'No runner to pick off there.',1.8);
  updateHUD();
}
bindPress(refs['lead-back'],()=>preplayCommand('lead','shorten'));
bindPress(refs['lead-more'],()=>preplayCommand('lead','extend'));
bindPress(refs['steal-button'],()=>preplayCommand('steal'));
bindPress(refs['mobile-steal'],()=>preplayCommand('steal'));
bindPress(refs['preplay-toggle'],()=>toggleSecondaryPanel('preplay'));
for(const button of refs['pickoff-actions'].querySelectorAll('[data-pickoff]'))bindPress(button,()=>pickOff(+button.dataset.pickoff));
function choosePreplayRunner(event){
  const button=event.target.closest('button[data-runner-id]');if(!button||paused||isOnlineBlocked())return;
  event.preventDefault();selectedRunnerId=liveRunners().find(r=>String(r.id)===button.dataset.runnerId)?.id??null;updatePreplayControls();
}
refs['preplay-runners'].addEventListener('pointerdown',choosePreplayRunner);
refs['preplay-runners'].addEventListener('click',event=>{if(event.detail===0)choosePreplayRunner(event);});
function updatePreplayControls(){
  const s=game.state,batting=game.isBatting,active=screen==='game'&&['ready','windup','pitch'].includes(s.phase),runners=active?liveRunners():[];
  const show=active&&runners.length>0;
  visible(refs['preplay-controls'],show);refs.app.classList.toggle('has-preplay',show);
  if(!show){if(secondaryPanel==='preplay')setSecondaryPanel();return;}
  const ready=s.phase==='ready',blocked=paused||isOnlineBlocked()||(s.cadence?.kind==='timeout'&&cadenceStatus(s).active);
  visible(refs['lead-actions'],batting);visible(refs['preplay-runners'],batting);visible(refs['pickoff-actions'],!batting);
  visible(refs['mobile-steal'],batting);setDisabled(refs['preplay-toggle'],blocked||meter.active);
  text(refs['preplay-title'],batting?'ON BASE':'HOLD THE RUNNERS');
  if(!batting){
    const remaining=Math.max(0,2-(s.pickoffAttempts||0));
    text(refs['preplay-state'],ready?`${remaining} PICKOFF${remaining===1?'':'S'} LEFT`:'WATCH THE RUNNERS');
    text(refs['preplay-toggle'],ready?`PICKOFF · ${remaining} LEFT`:'RUNNERS');
    for(const button of refs['pickoff-actions'].querySelectorAll('[data-pickoff]'))button.disabled=blocked||!ready||!game.canPitch||!remaining||!s.bases[+button.dataset.pickoff-1];
    text(refs['preplay-hint'],ready?(remaining?'Tap a base to throw over. Longer leads are easier to catch.':'Two attempts used. Deliver a pitch to the batter.'):'A steal opens the fielding controls after the pitch.');
    return;
  }
  const runner=selectedRunner();if(!runner)return;
  const bag=clamp(runner.fromBase||runner.base||1,1,3),target=bag+1,lead=clamp(runner.leadLevel||0,0,2);
  text(refs['preplay-state'],runner.stealing?'RUNNER GOING':runner.stealQueued?'STEAL QUEUED':`${baseName(bag)} · ${['ON THE BAG','NORMAL LEAD','LONG LEAD'][lead]}`);
  text(refs['preplay-toggle'],`${baseName(bag)} · ${runner.stealing?'GOING':runner.stealQueued?'QUEUED':['ON BASE','LEAD','LONG LEAD'][lead]}`);
  const signature=runners.map(r=>r.id).join('|');
  if(signature!==preplayPickerSignature){
    preplayPickerSignature=signature;refs['preplay-runners'].replaceChildren();
    for(const r of runners){const button=document.createElement('button');button.type='button';button.dataset.runnerId=String(r.id);refs['preplay-runners'].append(button);}
  }
  for(const button of refs['preplay-runners'].querySelectorAll('button')){
    const r=runners.find(r=>String(r.id)===button.dataset.runnerId);if(!r)continue;
    text(button,`${baseName(r.fromBase||r.base||1)} · #${r.number||r.id}`);
    const selected=String(r.id)===String(selectedRunnerId);button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));button.disabled=blocked;
  }
  refs['lead-back'].disabled=blocked||!ready||lead===0||runner.stealing;
  refs['lead-more'].disabled=blocked||!ready||lead===2||runner.stealing;
  const ahead=target<4?runners.find(r=>r.id!==runner.id&&r.fromBase===target):null;
  const occupied=!!ahead&&!ahead.stealQueued&&!ahead.stealing;
  for(const button of [refs['steal-button'],refs['mobile-steal']]){
    setDisabled(button,blocked||!!runner.stealing||!!occupied);
    button.classList.toggle('queued',!!runner.stealQueued);
    attribute(button,'aria-pressed',!!runner.stealQueued);
  }
  const stealLabel=runner.stealing?'RUNNER GOING':runner.stealQueued?'CANCEL STEAL':`STEAL ${baseName(target)}`;
  text(refs['steal-label'],stealLabel);text(refs['mobile-steal'],stealLabel);
  text(refs['preplay-hint'],runner.stealQueued?'Going on the delivery. Tap again to cancel before the windup.':runner.stealing?'Watch the pitch. The catcher can throw behind the runner.':lead===2?'A longer lead gives a better jump, with more pickoff risk.':'LEAD + takes a bigger lead. STEAL commits on the delivery.');
}

function updateLiveControls(){
  const s=game.state,live=screen==='game'&&s.phase==='live'&&s.play?.fair!==false,batting=game.isBatting;
  visible(refs['field-controls'],live&&!batting);
  const runners=live?liveRunners():[],runner=live?selectedRunner():null;
  visible(refs['runner-controls'],live&&batting&&!!runner);
  if(!live)return;
  if(!batting){
    const p=s.play||{},queued=p.queuedBase??null,thrown=p.stage==='throw'?p.throwBase:null,preparing=p.stage==='held'&&p.transferUntil?p.throwBase:null;
    const relay=p.relay&&['outbound','received','return'].includes(p.relay.stage)?p.relay:null;
    const cutoffLeg=relay&&(p.throw?.leg==='cutoff'||relay.stage==='received');
    const relayBase=queued||relay?.base;
    text(refs['throw-status'],cutoffLeg?`VIA ${relay.receiver} → ${baseName(relayBase)}`:preparing?`PREPARING: ${baseName(preparing)}`:thrown?`TO ${baseName(thrown)}${queued?` · NEXT: ${baseName(queued)}`:''}`:queued?`QUEUED: ${baseName(queued)}`:p.stage==='held'?'BALL IN HAND':'CHOOSE A BASE');
    for(const button of refs['field-controls'].querySelectorAll('[data-throw]')){
      const base=+button.dataset.throw,selected=base===(queued??preparing??thrown??selectedThrowBase);
      button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));
      button.classList.toggle('recommended',prefs.guidance==='simple'&&base===p.recommendedBase&&!selected);
      button.classList.toggle('in-flight',base===thrown);
    }
    text(refs['field-control-hint'],cutoffLeg?`${relay.receiver} takes the cutoff, then relays to ${baseName(relayBase)}. Tap a base to change that relay.`:preparing?`Preparing ${baseName(preparing)}. Tap another base to change it.`:p.stage==='throw'?(queued?`Next throw queued to ${baseName(queued)}.`:'Choose the next throw while the ball travels.'):queued?'Your choice is queued. Tap another base to change it.':prefs.guidance==='simple'?'Tap a base now. Gold outline suggests a play.':'Tap a base to queue the throw.');
    return;
  }
  if(!runner)return;
  const controls=runnerControlsFor(runner),blocked=paused||isOnlineBlocked();
  text(refs['runner-name'],runnerName(runner));
  text(refs['runner-position'],controls.positionLabel);
  text(refs['runner-target'],controls.targetLabel);
  attribute(refs['runner-route'],'points',controls.route);
  attribute(refs['runner-marker'],'cx',controls.marker[0].toFixed(2));
  attribute(refs['runner-marker'],'cy',controls.marker[1].toFixed(2));
  for(const button of refs['runner-diamond'].querySelectorAll('[data-run-base]')){
    const choice=controls.destinations[+button.dataset.runBase-1];
    setDisabled(button,blocked||!choice.enabled);
    button.classList.toggle('selected',choice.selected);
    attribute(button,'aria-pressed',choice.selected);
    attribute(button,'aria-label',`${baseName(choice.base)}. ${choice.description} Key ${controlKey(`slot${choice.base}`)}.`);
    attribute(button,'title',`${choice.description} · ${controlKey(`slot${choice.base}`)}`);
    text(button.querySelector('span'),choice.label);
  }
  text(refs['run-hold-label'],`AT ${baseName(controls.holdBase)}`);
  setDisabled(refs['run-hold'],blocked||!controls.canHold);
  attribute(refs['run-hold'],'aria-label',`Hold at ${baseName(controls.holdBase)}${runner.tagQueued?', cancel the queued tag-up':''}. Key ${controlKey('hold')}.`);
  text(refs['run-return-label'],`TO ${baseName(controls.returnBase)}`);
  setDisabled(refs['run-return'],blocked||!controls.canReturn);
  attribute(refs['run-return'],'aria-label',`${controls.returnReason} Key ${controlKey('retreat')}.`);
  attribute(refs['run-return'],'title',controls.returnReason);
  const slide=runnerSlideStatus(runner);
  const needsMomentum=slide.window==='unavailable'&&slide.detail==='Build running momentum toward the base first.';
  const momentumLabel=(runner.runVelocity||0)*Math.sign(slide.base-runner.pathPosition)<0?'TURNING':'BUILD SPEED';
  text(refs['run-slide-label'],({ready:'NOW',early:'EARLY',late:'LATE',sliding:'IN MOTION'})[slide.window]||
    (needsMomentum?momentumLabel:runner.safe?'ON THE BAG':slide.base===1&&runner.fromBase===0&&runner.pathPosition<1?'RUN THROUGH':'GET CLOSER'));
  setDisabled(refs['run-slide'],blocked||!slide.enabled);
  attribute(refs['run-slide'],'data-window',slide.window);
  attribute(refs['run-slide'],'aria-label',`Slide. ${slide.detail} Key ${controlKey('slide')}.`);
  attribute(refs['run-slide'],'title',slide.detail);
  visible(refs['runner-slide-hint'],slide.window!=='unavailable'||needsMomentum);
  text(refs['runner-slide-hint'],slide.detail);
  const ids=runners.map(r=>r.id).join('|');
  if(ids!==runnerPickerSignature){
    runnerPickerSignature=ids;refs['runner-picker'].replaceChildren();
    for(const r of runners){
      const button=document.createElement('button');button.type='button';button.dataset.runnerId=String(r.id);
      button.append(document.createElement('b'),document.createElement('span'));refs['runner-picker'].append(button);
    }
  }
  visible(refs['runner-picker'],runners.length>1);
  refs['runner-controls'].classList.toggle('multiple-runners',runners.length>1);
  for(const button of refs['runner-picker'].querySelectorAll('button')){
    const r=runners.find(r=>String(r.id)===button.dataset.runnerId);if(!r)continue;
    const location=runnerPositionLabel(r);
    text(button.querySelector('b'),runnerName(r));text(button.querySelector('span'),location);
    attribute(button,'aria-label',`Select ${r.name||runnerName(r)}, ${location.toLowerCase()}`);
    const selected=String(r.id)===String(selectedRunnerId);button.classList.toggle('selected',selected);attribute(button,'aria-pressed',selected);setDisabled(button,blocked);
  }
  text(refs['runner-control-hint'],controls.hint);
}

function eventSimulationTime(event) {
  const now=performance.now();
  let stamp=Number(event?.timeStamp);
  if (stamp > 1e12) stamp -= performance.timeOrigin;
  const age=Number.isFinite(stamp)&&stamp>0?clamp((now-stamp)/1000,0,.075):0;
  const interpolation=(1-clamp(game.interpolationAlpha??1,0,1))*STEP;
  return Math.max(0,game.state.time-interpolation-age);
}
function triggerAction(event, power = false, bunt = false) {
  if(screen!=='game'||paused||replay.active||isOnlineBlocked()||refs['help-dialog'].open||refs['pause-dialog'].open)return;
  if(homeRunPresentationActive(game.state,skippedHomeRunId)){skipHomeRun();return;}
  unlockAudio();
  const s=game.state;
  if(bunt&&(!game.isBatting||!['windup','pitch'].includes(s.phase)))return;
  if(s.phase==='result'||s.phase==='half'){nextPlay();return;}
  if(s.phase==='final'){if(online)returnHome();else startGame(game.options.mode,game.options.scenario);return;}
  if(s.phase==='live'){
    if(s.play?.fair===false)return;
    if(game.isBatting)controlRunner('advance');
    else if(selectedThrowBase!==null)throwToBase(selectedThrowBase);
    else showToast(`Choose 1ST, 2ND, 3RD, or HOME. Keys ${[1,2,3,4].map(i=>controlKey(`slot${i}`)).join(' / ')}.`,1.8);
    return;
  }
  if(game.isBatting){
    if(['windup','pitch'].includes(s.phase)&&!s.swing){
      const accepted=dispatch({type:'swing',power:bunt?false:power,bunt,aim:{...aim},time:eventSimulationTime(event)});
      if(accepted){if(!bunt)audio.whoosh(power);refs['action-button'].classList.add('pressed');}
    }
  }else if(s.phase==='ready'){
    if(!game.canPitch){meter.active=false;updateHUD();return;}
    if(!meter.active){setSecondaryPanel();meter={active:true,startedAt:s.time,value:0};}
    else{
      meter.value = meterValue(s.time);
      const quality=clamp(1-Math.abs(meter.value-.845)/.47,0,1);
      const accepted=dispatch({type:'pitch',pitchType,aim:{...aim},quality});
      if(accepted){meter.active=false;showToast(quality>.9?'GREAT RELEASE':quality>.68?'GOOD RELEASE':'MISSED THE RELEASE',1.2);}
    }
  }
  updateHUD();
}
function nextPlay() {
  if(screen!=='game'||paused||replay.active||chargeBusy)return;
  if(homeRunPresentationActive(game.state,skippedHomeRunId)){skipHomeRun();return;}
  unlockAudio();
  if(game.state.phase==='final'){if(online)returnHome();else startGame(game.options.mode,game.options.scenario);return;}
  if(isOnlineBlocked())return;
  dispatch({type:'next'});
  // The between-innings card is deliberately kept separate from the third-out call.
  meter.active=false; resetInput(); resetFrameClock(); updateHUD();
}
refs['next-button'].addEventListener('click', nextPlay);
async function callBatterTime() {
  if(screen!=='game'||paused||replay.active||timeBusy||isOnlineBlocked()||!game.isBatting||!game.canCallTime)return;
  unlockAudio();timeBusy=true;updateHUD();
  const currentGame=game,currentSession=online;
  try{
    const result=currentSession?await currentSession.send({type:'callTime'}):{ok:currentGame.command({type:'callTime'}),error:currentGame.lastRejection};
    if(currentGame!==game||currentSession!==online)return;
    if(!result.ok)showToast(result.error||'Time could not be granted before the delivery.',1.8);
    else{meter.active=false;resetInput();}
  }catch(error){if(currentGame===game&&currentSession===online)showToast(error.message||'Time could not reach the field.',1.8);}
  finally{if(currentGame===game&&currentSession===online){timeBusy=false;updateHUD();}}
}
refs['call-time-button'].addEventListener('click',callBatterTime);
async function chargeMound() {
  const s=game.state,side=online?.side??game.options.localSide;
  if(screen!=='game'||paused||chargeBusy||isOnlineBlocked()||s.confrontation?.battingSide!==side||online?.waitingForOpponent)return;
  unlockAudio();chargeBusy=true;updateHUD();
  try{
    const result=online?await online.send({type:'chargeMound'}):{ok:game.command({type:'chargeMound',side}),error:game.lastRejection};
    if(!result.ok)showToast(result.error||'The hitter cannot charge now.',2);
    else{meter.active=false;resetInput();}
  }catch(error){showToast(error.message||'That choice could not reach the field.',2);}
  finally{chargeBusy=false;updateHUD();}
}
async function fightAction(action) {
  const s=game.state,side=online?.side??game.options.localSide,f=s.brawl?.fighters?.[side],move=FIGHT_ACTIONS[action];
  if(screen!=='game'||paused||fightBusy||isOnlineBlocked()||s.phase!=='brawl'||s.brawl.stage!=='fight'||!f||!move||s.time+1e-9<f.cooldownUntil||f.stamina+1e-9<move.cost)return;
  unlockAudio();fightBusy=true;updateFightHUD();
  try{
    const result=online?await online.send({type:'fight',action}):{ok:game.command({type:'fight',action,side}),error:game.lastRejection};
    if(!result.ok)showToast(result.error||'Wait for your next opening.',1);
  }catch(error){showToast(error.message||'The move could not reach the field.',1.5);}
  finally{fightBusy=false;updateFightHUD();}
}
function updateFightHUD() {
  const s=game.state,b=s.brawl,show=screen==='game'&&s.phase==='brawl'&&!!b;
  visible(refs['fight-score'],show);visible(refs['fight-controls'],show);
  refs.app.classList.toggle('is-brawl',show);
  if(!show)return;
  const side=online?.side??game.options.localSide,me=b.fighters[side],opponent=b.fighters[1-side],active=b.stage==='fight';
  text(refs['fight-your-name'],me.name);text(refs['fight-other-name'],opponent.name);
  refs['fight-your-health'].value=clamp(me.health,0,100);refs['fight-other-health'].value=clamp(opponent.health,0,100);
  text(refs['fight-clock'],active?Math.max(0,Math.ceil(b.fightEndsAt-s.time)):b.stage==='charge'?'…':'TIME');
  text(refs['fight-stage'],b.stage==='charge'?'TO THE MOUND':active?'MOUND SHOWDOWN':'BREAK IT UP');
  const incoming=opponent.action==='jab'&&!opponent.impactDone;
  const counter=me.counterUntil>s.time;
  text(refs['fight-hint'],b.stage==='charge'?'Read the jab windup. Defend, then counter.':!active?'The umpire is separating the players.':incoming?'JAB COMING · GUARD OR DODGE':counter?'COUNTER WINDOW · JAB NOW':me.stamina<23?'LET YOUR ENERGY RECOVER':'Guard or dodge a jab, then counter.');
  refs['fight-energy'].value=clamp(me.stamina,0,100);text(refs['fight-energy-label'],`ENERGY ${Math.round(me.stamina)}%`);
  const cooldown=Math.max(0,me.cooldownUntil-s.time);
  text(refs['fight-ready'],!active?'WAIT':fightBusy?'SENDING':cooldown>0?`${cooldown.toFixed(1)}s`:'READY');
  for(const [action,move] of Object.entries(FIGHT_ACTIONS)){
    const button=refs[`fight-${action}`];
    button.disabled=!active||paused||fightBusy||isOnlineBlocked()||cooldown>1e-9||me.stamina+1e-9<move.cost;
    button.classList.toggle('active',me.action===action&&s.time<me.actionUntil);
    button.title=`${move.label} · ${move.cost} energy`;
  }
}
refs['charge-mound'].addEventListener('click',chargeMound);
for(const action of Object.keys(FIGHT_ACTIONS))refs[`fight-${action}`].addEventListener('click',()=>fightAction(action));
refs['action-button'].addEventListener('pointerdown', event => {event.preventDefault();triggerAction(event,false);});
refs['power-button'].addEventListener('pointerdown', event => {event.preventDefault();triggerAction(event,true);});
refs['bunt-button'].addEventListener('pointerdown', event => {event.preventDefault();triggerAction(event,false,true);});
// Native keyboard/assistive clicks have no pointerdown. Pointer clicks are already handled.
refs['action-button'].addEventListener('click', event => {if(event.detail===0)triggerAction(event,false);});
refs['power-button'].addEventListener('click', event => {if(event.detail===0)triggerAction(event,true);});
refs['bunt-button'].addEventListener('click', event => {if(event.detail===0)triggerAction(event,false,true);});

function setAimFromPointer(event) {
  const rect=refs['aim-pad'].getBoundingClientRect();
  const x=(event.clientX-rect.left-rect.width/2)/(rect.width*.38),y=-(event.clientY-rect.top-rect.height/2)/(rect.height*.38);
  aim={x:clamp(x,-1,1),y:clamp(y,-1,1)};
  drawAimStick();
}
function drawAimStick() { refs['aim-stick'].style.transform=`translate(${aim.x*31}px,${-aim.y*31}px)`; }
refs['aim-pad'].addEventListener('pointerdown', event => {
  if(screen!=='game'||paused||aimPointer!==null)return;
  if(event.pointerType&&event.pointerType!==lastInputPointer)refreshInputMode(event.pointerType);
  event.preventDefault();aimPointer=event.pointerId;
  refs['aim-pad'].setPointerCapture(event.pointerId);setAimFromPointer(event);unlockAudio();
});
refs['aim-pad'].addEventListener('pointermove', event => {if(event.pointerId===aimPointer){event.preventDefault();setAimFromPointer(event);}});
function releaseAim(event) {if(event.pointerId===aimPointer){aimPointer=null;try{refs['aim-pad'].releasePointerCapture(event.pointerId);}catch{}}}
for(const name of ['pointerup','pointercancel','lostpointercapture']) window.addEventListener(name,releaseAim);
document.addEventListener('pointerdown',event=>{if(event.pointerType&&event.pointerType!==lastInputPointer)refreshInputMode(event.pointerType);},{passive:true});
refs['aim-pad'].addEventListener('contextmenu', event=>event.preventDefault());

function canUseFieldPointer(event) {
  return event.target?.id==='ballpark'&&!touchMode&&screen==='game'&&!paused&&!replay.active&&!isOnlineBlocked()
    &&(!event.pointerType||['mouse','pen'].includes(event.pointerType))&&!event.ctrlKey&&!event.metaKey&&!event.altKey
    &&['ready','windup','pitch'].includes(game.state.phase);
}
function setAimFromField(event) {
  if(prefs.mouseAim!=='field'||!renderer?.project)return;
  const rect=event.target.getBoundingClientRect();
  const next=aimFromScreen({x:event.clientX-rect.left,y:event.clientY-rect.top},(x,y,z)=>renderer.project(x,y,z),game.isBatting?AIM_AREA:PITCH_AIM_AREA);
  if(next){aim=next;drawAimStick();}
}
refs.app.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse'&&lastInputPointer!=='mouse')refreshInputMode('mouse');
  if(canUseFieldPointer(event))setAimFromField(event);
});
refs.app.addEventListener('pointerdown',event=>{
  if(event.target?.id!=='ballpark')return;
  if(event.button===2)fieldContextMenuConsumed=false;
  if(event.pointerType&&event.pointerType!==lastInputPointer)refreshInputMode(event.pointerType);
  if(!canUseFieldPointer(event)||![0,2].includes(event.button))return;
  event.preventDefault();setAimFromField(event);refs.app.focus({preventScroll:true});unlockAudio();
  if(event.button===2){fieldContextMenuConsumed=true;if(game.isBatting)triggerAction(event,true);}
  else triggerAction(event,keyHeld(pressed,prefs.bindings,'power'));
});
refs.app.addEventListener('contextmenu',event=>{
  if(event.target?.id==='ballpark'&&(fieldContextMenuConsumed||canUseFieldPointer(event))){event.preventDefault();fieldContextMenuConsumed=false;}
});

function isFormTarget(target) {return target instanceof Element && !!target.closest('input,select,textarea,[contenteditable="true"]');}
window.addEventListener('keydown', event => {
  if(refs['input-dialog'].open){captureBinding(event);return;}
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  if (refs['graphics-dialog'].open || refs['scout-dialog'].open || refs['online-dialog'].open) return;
  if(tourActive){
    if(event.code==='Escape'){event.preventDefault();closeParkTour();}
    else if(event.code==='ArrowLeft'||event.code==='ArrowRight'){event.preventDefault();browsePark(event.code==='ArrowRight'?1:-1);}
    return;
  }
  if(replay.active&&!refs['pause-dialog'].open&&!refs['help-dialog'].open&&!refs['roster-dialog'].open){
    if(event.code==='Escape'){event.preventDefault();closeReplay();return;}
    if(isFormTarget(event.target))return;
    if(['Space','Enter'].includes(event.code)&&event.target instanceof Element&&event.target.closest('button'))return;
    if(event.code==='Space'){event.preventDefault();if(!event.repeat){replay.toggle();updateHighlightHUD();}}
    else if(['ArrowLeft','ArrowRight'].includes(event.code)){event.preventDefault();replay.seek(replay.elapsed+(event.code==='ArrowRight'?1:-1));updateHighlightHUD();}
    return;
  }
  if (isFormTarget(event.target)) return;
  if(refs['help-dialog'].open||refs['roster-dialog'].open)return;
  const phase=game.state.phase,context=phase==='brawl'?'fight':['result','half','final'].includes(phase)?'result':phase==='live'?(game.isBatting?'running':'fielding'):game.isBatting?'bat':'pitch';
  const action=event.code==='Escape'?'pause':actionForKey(prefs.bindings,event.code,context);
  if(!action)return;
  if(['pause','controls','help','roster'].includes(action)){
    event.preventDefault();if(event.repeat)return;refreshInputMode('keyboard');
    if(action==='pause'){if(screen==='game')paused?resumeGame():pauseGame();}
    else if(action==='controls')openInput(screen==='menu'?'menu':'game');
    else if(action==='help')openHelp(screen==='menu'?'menu':'game');
    else openRoster(screen==='menu'?'menu':'game');
    return;
  }
  if(screen!=='game'||paused||isOnlineBlocked())return;
  // Let focused buttons and the tactics disclosure retain native activation.
  if(['Space','Enter'].includes(event.code)&&event.target instanceof Element&&event.target.closest('button,summary'))return;
  event.preventDefault();
  if(event.repeat)return;
  refreshInputMode('keyboard');
  pressed.add(event.code);
  if(context==='fight'){if(['jab','guard','dodge'].includes(action))fightAction(action);return;}
  if(action==='primary')triggerAction(event,keyHeld(pressed,prefs.bindings,'power'));
  else if(action==='power'){if(game.isBatting&&['windup','pitch'].includes(phase))triggerAction(event,true);}
  else if(action==='next'&&context==='result')nextPlay();
  else if(action==='bunt'&&game.isBatting)triggerAction(event,false,true);
  else if(action==='callTime'&&game.isBatting)callBatterTime();
  else if(action==='pitchout'&&!game.isBatting)choosePitchout();
  else if(context==='bat'){
    if(action==='leadLess')preplayCommand('lead','shorten');
    else if(action==='leadMore')preplayCommand('lead','extend');
    else if(action==='steal')preplayCommand('steal');
    else if(action==='cycleRunner')cycleRunner();
  }
  else if(context==='running'){
    if(/^slot[1-4]$/.test(action))controlRunner(null,+action.slice(-1));
    else if(['advance','hold','slide'].includes(action))controlRunner(action);
    else if(action==='retreat')controlRunner('retreat');
    else if(action==='cycleRunner')cycleRunner();
  }
  else if(/^slot[1-4]$/.test(action)&&context==='fielding')throwToBase(+action.slice(-1));
  else if(action.startsWith('slot')&&context==='pitch'&&phase==='ready'){
    const key=(game.availablePitches||[])[+action.slice(-1)-1];if(key){pitchType=key;setSecondaryPanel();updatePitchButtons();updateTacticsControls();}
  }
});
window.addEventListener('keyup',event=>pressed.delete(event.code));
window.addEventListener('blur',()=>{if(!touchMode||document.hidden)resetInput();});
document.addEventListener('visibilitychange',()=>{
  resetInput();resetFrameClock();
  if(document.hidden){if(screen==='game'&&!paused)pauseGame('Paused while you were away. Ready when you are.');audio.suspend();}
  else checkForUpdate();
});
window.addEventListener('resize',()=>renderer?.resize());
window.addEventListener('orientationchange',()=>{resetInput();resetFrameClock();requestAnimationFrame(()=>renderer?.resize());});

function meterValue(time) {const phase=((time-meter.startedAt)*1.3)%2;return phase<=1?phase:2-phase;}
function lineScoreHTML(s) {
  const max=Math.max(s.inning,game.options.innings),headers=Array.from({length:max},(_,i)=>`<th scope="col">${i+1}</th>`).join('');
  return `<table aria-label="Final line score"><thead><tr><th>CLUB</th>${headers}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>${[0,1].map(side=>getRoster(side,game.options).abbrev).map((name,side)=>`<tr><th scope="row">${name}</th>${Array.from({length:max},(_,i)=>`<td>${s.lineScore[side][i]??'–'}</td>`).join('')}<td>${s.score[side]}</td><td>${s.hits[side]}</td><td>${s.errors?.[side]||0}</td></tr>`).join('')}</tbody></table>`;
}
function setTips(title,detail) {text(refs['status-label'],title);text(refs['status-detail'],prefs.guidance==='simple'?detail:'');}
function updateImmediateHUD(s, batting, phase) {
  updateFightHUD();
  const active=['ready','windup','pitch'].includes(phase);
  const routineReady=batting&&game.longCadence&&phase==='ready';
  const cadence=cadenceStatus(s),waiting=phase==='ready'&&!game.canPitch;
  // Time can arrive from the other player without a phase change. Do not let
  // a meter charged before the dead ball survive into the next ready window.
  if(waiting)meter.active=false;
  visible(refs['cadence-status'],game.longCadence&&phase==='ready'&&cadence.active);
  if(game.longCadence&&phase==='ready'&&cadence.active){
    text(refs['cadence-label'],cadence.label.toUpperCase());
    text(refs['cadence-detail'],cadence.stage==='set'?'The pitcher comes set.':s.cadence?.kind==='timeout'?'Time granted. The batter is resetting.':cadence.stage==='routine'?resolveBattingRoutine(game.currentBatter).label: s.cadence?.kind==='walkup'?'The next hitter steps into the box.':'The ball returns and both players reset.');
    refs['cadence-progress'].style.transform=`scaleX(${clamp((s.time-s.cadence.startedAt)/Math.max(.01,s.cadence.readyAt-s.cadence.startedAt),0,1)})`;
  }
  visible(refs.controls,active);
  text(refs['aim-label'],batting?'BAT AIM':'AIM LINE');
  visible(refs['secondary-swings'],batting);
  visible(refs['call-time-button'],routineReady);
  visible(refs['power-button'],!routineReady);
  visible(refs['bunt-button'],!routineReady);
  setDisabled(refs['call-time-button'],timeBusy||paused||isOnlineBlocked()||!game.canCallTime);
  text(refs['call-time-label'],timeBusy?'ASKING…':s.batterTimeUsed?'TIME USED':'TIME');
  attribute(refs['call-time-button'],'title',s.batterTimeUsed?'One time-out per plate appearance. Available again for the next batter.':`Step out before the pitcher delivers. Once per plate appearance. ${controlKey('callTime')}.`);
  visible(refs['bunt-warning'],batting&&active&&!routineReady&&!s.swing&&s.strikes===2);
  updateTacticsControls();
  visible(refs['pitch-selection'],!batting&&phase==='ready');
  visible(refs['pitch-picker-toggle'],!batting&&phase==='ready');
  setDisabled(refs['pitch-picker-toggle'],paused||isOnlineBlocked()||meter.active);
  visible(refs['pitch-meter'],!batting&&phase==='ready');
  const running=!batting&&phase==='ready'&&meter.active;
  if(meterRunning!==running){meterRunning=running;refs.app.classList.toggle('meter-running',running);}
  refs['action-button'].classList.toggle('pitching',!batting);
  const canSwing=batting&&['windup','pitch'].includes(phase)&&!s.swing;
  setDisabled(refs['action-button'],paused||isOnlineBlocked()||(batting?!canSwing:phase!=='ready'||!game.canPitch));
  setDisabled(refs['power-button'],isOnlineBlocked()||!canSwing);
  setDisabled(refs['bunt-button'],isOnlineBlocked()||!canSwing);
  attribute(refs['bunt-button'],'title',s.strikes===2?'A foul bunt with two strikes is an out.':'Time the bunt at the plate. Aim to deaden the ball toward either side.');
  text(refs['action-label'],batting?(s.swing?(s.swing.bunt?'BUNTED':'SWUNG'):'SWING'):(waiting?'WAIT':meter.active?'RELEASE':pitchType==='pitchout'?'PITCHOUT':'PITCH'));
  text(refs['action-hint'],controlKey('primary'));
  text(refs['desktop-aim-title'],prefs.mouseAim==='field'?'Point at the plate':'Drag the aim pad');
  text(refs['desktop-aim-detail'],batting?`Click swing · Right-click power · ${controlKey('bunt')} bunt`:`Click pitch, then release · ${controlKey('slot1')}–${controlKey(`slot${game.availablePitches?.length||4}`)} choose pitch`);
  if(!batting&&phase==='ready'){
    meter.value=meter.active?meterValue(s.time):0;
    refs['meter-marker'].style.left=`${meter.value*100}%`;
    text(refs['meter-label'],waiting?cadence.label.toUpperCase():meter.active?(touchMode?'TAP AGAIN IN THE GOLD':`CLICK / ${controlKey('primary')} IN THE GOLD`):pitchType==='pitchout'?'PITCHOUT · BALL IF TAKEN':touchMode?'TAP PITCH TO START':`CLICK / ${controlKey('primary')} TO START`);
  }
  const showTiming=batting&&prefs.guidance==='simple'&&phase==='pitch'&&!s.swing;
  visible(refs['timing-cue'],showTiming);
  if(showTiming){const progress=clamp(s.pitch.elapsed/s.pitch.duration,0,1);refs['timing-marker'].style.left=`${progress*100}%`;text(refs['timing-label'],progress>.96?'SWING':'WATCH IT IN');}
}

function updateHUD({force=true,now=performance.now()}={}) {
  if(screen!=='game')return;
  refs.app.classList.add('is-playing');
  const s=game.state,batting=game.isBatting,practice=game.options.mode==='practice',phase=s.phase;
  const phaseChanged=lastPhase!==phase,sideChanged=lastBattingSide!==s.battingSide;
  if(phaseChanged){
    attribute(refs.app,'data-phase',phase);setSecondaryPanel();
    lastPhase=phase;refs['action-button'].classList.remove('pressed');
    if(phase==='ready'){meter.active=false;selectedRunnerId=null;selectedThrowBase=null;preplayPickerSignature='';visible(refs['event-toast'],false);toastUntil=0;}
    if(phase==='live'){
      meter.active=false;selectedThrowBase=null;runnerPickerSignature='';
      if(s.play?.kind==='pickoff')selectedRunnerId=s.runners.find(r=>r.fromBase===s.play.throwBase)?.id??selectedRunnerId;
      else if(s.play?.kind==='steal')selectedRunnerId=s.runners.find(r=>r.id===selectedRunnerId&&r.stealing)?.id??s.runners.find(r=>r.stealing&&!r.out&&!r.scored)?.id??selectedRunnerId;
      else selectedRunnerId=null;
    }
  }
  if(sideChanged){lastBattingSide=s.battingSide;aim={x:0,y:0};meter.active=false;drawAimStick();}
  if(sideChanged||phaseChanged&&phase==='ready')updatePitchButtons();
  updateImmediateHUD(s,batting,phase);
  if(toastUntil&&now>toastUntil){visible(refs['event-toast'],false);toastUntil=0;}
  // Score/roster labels are not animation. Keep them out of most paint frames.
  if(!force&&!phaseChanged&&!sideChanged&&now-lastHudAt<1000/15)return;
  lastHudAt=now;
  refs.app.classList.toggle('is-pitching',!batting);
  refs.app.classList.toggle('is-live',phase==='live');
  visible(refs.scorebug,!practice);visible(refs.practicebug,practice);
  text(refs['inning-label'],`${s.half==='top'?'TOP':'BOT'} ${s.inning}`);
  text(refs['away-score'],s.score[0]);text(refs['home-score'],s.score[1]);text(refs.count,`${s.balls}–${s.strikes}`);
  refs['away-bat'].classList.toggle('active',s.battingSide===0);refs['home-bat'].classList.toggle('active',s.battingSide===1);
  attribute(refs.outs,'aria-label',`${s.outs} outs`);
  hudNodes.outs.forEach((dot,i)=>dot.classList.toggle('on',s.outs>i));
  const occupied=[];
  for(const base of hudNodes.bases){const i=+base.dataset.base-1;const on=!!s.bases[i];base.classList.toggle('occupied',on);if(on)occupied.push(i+1);}
  attribute(hudNodes.diamond,'aria-label',occupied.length?`Runners on base ${occupied.join(' and ')}`:'Bases empty');
  text(refs['practice-pitches'],`${s.practice.swings} SWING${s.practice.swings===1?'':'S'}`);text(refs['practice-hits'],s.practice.hits);text(refs['practice-hr'],s.practice.homeRuns);text(refs['practice-best'],Math.round(s.practice.bestDistance*3.28084));
  text(hudNodes.practiceTitle,game.options.scenario==='mound'?'MOUND SHOWDOWN':game.options.scenario==='runners'?'BASERUNNING PRACTICE':'BATTING PRACTICE');
  const pitcher=game.activePitcher||PITCHERS.balanced;
  const batter=game.currentBatter||getBatter(s),batHand=getBatterHand(s),person=getPitcher(s);
  const pitchCount=s.pitching[1-s.battingSide]?.pitchCounts?.[person.id]||0;
  const stamina=Math.round((practice?1:Math.max(0,1-pitchCount/pitcher.stamina))*100);
  text(refs['role-title'],phase==='live'?(s.play?.fair===false?'FOUL BALL':batting?'RUN THE BASES':'YOU’RE FIELDING'):batting?`AT BAT · ${batter.name} · ${batHand}HB`:`PITCHING · ${person.name} · ${person.throws}HP`);
  text(refs['role-detail'],phase==='live'?`${getRoster(s.battingSide,game.options).name} · ${shortName(batter.name)}`:`${batting?'Facing':'vs'} ${shortName(batting?person.name:batter.name)} · ${batting?`${person.throws}HP`:`${batHand}HB`} · ${pitchCount} P · ${stamina}% stamina`);
  const batterStyle=resolvePlayerStyle(batter);
  const routine=resolveBattingRoutine(batter);
  text(refs['batter-style'],`${batterStyle.stance.label} · ${batterStyle.swing.label}${game.longCadence&&routine.signature?` · ${routine.label}`:''}`);
  visible(refs['batter-style'],phase==='ready');
  refs['role-detail'].title=`${person.name} · ${person.throws}HP · ${DELIVERIES[person.delivery]?.label||'Windup'} · ${pitchCount} pitches · ${stamina}% stamina`;
  visible(refs['role-banner'],!['result','half','final','brawl'].includes(phase));
  const pitchRead=!!s.pitch&&['live','result'].includes(phase);
  visible(refs['pitch-readout'],pitchRead);
  if(pitchRead){text(refs['pitch-name'],(s.pitch.type==='pitchout'?PITCHOUT.label:PITCHES[s.pitch.type]?.label)?.toUpperCase()||s.pitch.type.toUpperCase());text(refs['pitch-speed'],`${Math.round(s.pitch.mph)} MPH`);}
  updateLiveControls();
  updatePreplayControls();updateOnlineStatus();
  visible(refs['status-tip'],!['result','half','final','brawl'].includes(phase)&&!(game.longCadence&&phase==='ready'&&cadenceStatus(s).active));
  if(phase==='ready'){
    if(game.longCadence&&!game.canPitch)setTips(cadenceStatus(s).label.toUpperCase(),'The next pitch follows once the batter and pitcher are ready.');
    else if(batting)setTips('WATCH THE PITCHER',touchMode?'Aim with your left thumb. Swing as the ball reaches the plate.':`Aim ${prefs.mouseAim==='field'?'at the plate with your mouse':'with the pad or your aim keys'}. Click or press ${controlKey('primary')} as the ball arrives.`);
    else setTips(meter.active?'HIT THE GOLD':'PICK YOUR PITCH',meter.active?(touchMode?'Tap RELEASE as the marker crosses the gold target.':`Click or press ${controlKey('primary')} as the marker crosses the gold target.`):'Aim where it starts. Movement carries it away from the marker.');
  }else if(phase==='windup')setTips(batting?'HERE COMES THE PITCH':'DELIVERING',batting?'Stay patient. Let the ball come to the plate.':'Watch the hitter. Your fielders are ready.');
  else if(phase==='pitch'){
    if(batting)setTips(s.swing?'SWING COMMITTED':'READ IT IN',s.swing?'Watch the contact.':'Timing and location both matter. You can let a ball go.');
    else setTips('PITCH ON THE WAY','Your fielders handle the ball once it is in play.');
  }else if(phase==='live'){
    if(s.play?.fair===false)setTips('FOUL BALL','Runners return. Watch the call.');
    else if(batting&&s.play?.caught){
      const runner=selectedRunner();
      setTips(runner?.tagRequired?'BACK TO TAG UP':'CATCH MADE',runner?.tagRequired?'Touch your original base. Tap a destination to queue the tag-up.':'Select a runner, then tap a base to challenge the throw.');
    }else if(batting){
      const runner=selectedRunner(),target=runner?.targetBase||1;
      setTips(target===1?'STRETCH THE HIT':`DESTINATION: ${baseName(target)}`,target===1?'Tap 2ND on the diamond while heading to first to risk a double.':'HOLD stops at the next reachable bag. RETURN goes back when legal.');
    }else setTips(s.play?.stage==='throw'?'THROW IN FLIGHT':s.play?.stage==='held'?'BALL IN HAND':'CHOOSE YOUR PLAY',s.play?.stage==='throw'?'You can queue another base for the next throw.':'Tap a base now to queue the throw. Your fielder will collect the ball.');
  }

  const showResult=['result','half','final'].includes(phase);
  visible(refs['auto-continue-note'],phase==='result'&&Number.isFinite(game.autoContinueAt));
  visible(refs['result-card'],showResult&&!replay.active&&!homeRunPresentationActive(s,skippedHomeRunId));
  const offer=phase==='result'?s.confrontation:null,canChoose=offer?.battingSide===(online?.side??game.options.localSide);
  visible(refs['mound-choice'],!!offer);visible(refs['charge-mound'],!!offer&&canChoose);
  refs['result-card'].classList.toggle('has-mound-choice',!!offer);
  if(offer){
    text(refs['mound-choice-detail'],canChoose?`${offer.hitCount} hit batters. Take the base, or charge: ${shortName(offer.batter.name)} and ${shortName(offer.pitcher.name)} will both be ejected.`:`${offer.hitCount} hit batters. ${shortName(offer.batter.name)} is deciding whether to take first or charge. Both players are ejected if he charges.`);
    refs['charge-mound'].disabled=chargeBusy||paused||isOnlineBlocked()||!!online?.waitingForOpponent;
  }
  if(showResult){
    let title=s.result?.title||'',detail=s.result?.detail||'',kicker='THE CALL',next='NEXT PITCH';
    if(phase==='half'){
      const bottomNext=s.half==='top',nextSide=bottomNext?1:0,willBat=nextSide===(online?.side??0);
      title=willBat?'BACK TO THE PLATE':'TAKE THE FIELD';
      detail=`${bottomNext?'Bottom':'Top'} of inning ${s.inning+(bottomNext?0:1)}. ${willBat?'Read the pitch and find your timing.':'Choose a pitch and work the corners.'}`;
      kicker='THREE OUTS';next=willBat?'STEP IN':'START PITCHING';
    }else if(phase==='final'){
      title=`${clubStyle(getRoster(s.result?.winner===0?0:1,s).id).shortName} WINS`;
      kicker='FINAL SCORE';next=online?'BACK TO BALLPARK':'PLAY AGAIN';
    }else if(s.pending==='half')next=s.half==='top'?'CHANGE SIDES':'END THE INNING';
    else if(s.pending==='final')next='FINAL SCORE';
    else if(!batting)next='NEXT BATTER / PITCH';
    if(game.options.scenario==='mound'&&!offer)next='TRY SHOWDOWN AGAIN';
    if(offer&&canChoose)next='TAKE FIRST · KEEP PLAYING';
    if(offer&&canChoose&&game.options.scenario==='mound')next='TAKE FIRST · RESET DRILL';
    text(refs['result-title'],String(title).toUpperCase());text(refs['result-detail'],detail);text(refs['result-kicker'],kicker);
    const waiting=online&&online.room?.readySides?.includes(online.side)&&phase!=='final';
    if(waiting)next='WAITING FOR OPPONENT';
    if(Number.isFinite(game.autoContinueAt)&&!waiting)next='CONTINUE NOW';
    const cpuChoosing=!!offer&&!online&&!canChoose;
    if(cpuChoosing)next='BATTER IS DECIDING…';
    refs['next-button'].disabled=!!waiting||chargeBusy||cpuChoosing||(isOnlineBlocked()&&phase!=='final');
    const labelNode=refs['next-button'].firstChild;if(labelNode.textContent!==`${next} `)labelNode.textContent=`${next} `;
    const c=s.lastContact;
    const feedback=phase==='result'&&!!s.swing&&!!c;
    visible(refs['contact-feedback'],feedback);
    if(feedback){const parts=[c.timingLabel||''];if(c.exitVelocity>0)parts.push(`${c.exitVelocity} MPH EXIT`);if(c.distance>1)parts.push(`${Math.round(c.distance*3.28084)} FT`);text(refs['contact-feedback'],parts.filter(Boolean).join(' · ').toUpperCase());}
    visible(refs['line-score'],phase==='final');visible(refs['final-menu'],phase==='final');
    if(phase==='final'&&phaseChanged)refs['line-score'].innerHTML=lineScoreHTML(s);
  }
  if(toastUntil&&performance.now()>toastUntil){visible(refs['event-toast'],false);toastUntil=0;}
}

function processEvents() {
  for(const event of game.drainEvents()){
    // The authority stays current online; historical display frames never enter this path.
    if(replay.active)continue;
    audio.event(event,game.state);
    if(event.type==='run')showToast(`${clubStyle(getRoster(event.side,game.state).id).shortName} SCORES`,1.8);
    if(event.type==='contact'&&event.bunt)showToast('BUNT IN PLAY · WATCH THE RUNNERS',1.1);
    else if(event.type==='contact'&&event.quality>.9)showToast('ON THE BARREL',1.1);
    if(event.type==='out'&&event.base)showToast(`OUT AT ${baseName(event.base)}${event.kind==='tag'?' · TAG':event.kind==='force'?' · FORCE':event.kind==='retouch'?' · RETOUCH':''}`,1.5);
    if(event.type==='tag-call'&&event.call==='safe')showToast(`SAFE AT ${baseName(event.base)} · ${event.close?'CLOSE TAG':'TAG'}`,1.5);
    if(event.type==='fielding-error')showToast('FIELDING ERROR · BALL LIVE',1.5);
    if(event.type==='throwing-error')showToast(`OFFLINE THROW · ${baseName(event.base)}`,1.5);
    if(event.type==='relay')showToast(`CUTOFF CAUGHT · TO ${baseName(event.base)}`,1.1);
    if(event.type==='wall'&&game.state.phase==='live')showToast('OFF THE WALL · BALL LIVE',1.2);
    if(event.type==='pickoff')showToast('PICKOFF ATTEMPT',1.3);
    if(event.type==='steal')showToast('RUNNER GOING',1.3);
    if(event.type==='batter-time'){meter.active=false;resetInput();showToast('TIME GRANTED',1.2);}
    if(event.type==='hit-by-pitch')showToast(event.award?'HIT BY PITCH · TAKE FIRST':'DEAD BALL · NO FREE BASE',2);
    if(event.type==='mound-warning')showToast('TEMPERS RISING · FIRST HIT BATTER',2);
    if(event.type==='mound-charge'){resetInput();meter.active=false;showToast('CHARGING THE MOUND',1.4);}
    if(event.type==='fight-hit'&&event.targetSide===(online?.side??game.options.localSide))showToast(event.dodged?'DODGED · COUNTER':event.blocked?'GUARDED · COUNTER':'JAB LANDED',.65);
    if(event.type==='pitching-change'){
      meter.active=false;lastRepertoire='';updatePitchButtons();
      showToast(`${event.name||'RELIEVER'} · ${event.throws||'R'}HP ENTERS`,2.4);
    }
    if(event.type==='catch'&&game.state.runners.some(r=>!r.out&&!r.scored))showToast(game.isBatting?'CATCH MADE · TAG UP?':'CATCH MADE · CHECK THE RUNNERS',1.8);
    if(event.type==='safe'&&game.isBatting&&event.runnerId===selectedRunnerId){
      const runner=game.state.runners.find(r=>r.id===event.runnerId);
      showToast(`${runner?.targetBase>event.base?'ROUNDING':'SAFE AT'} ${baseName(event.base)}`,1.1);
    }
  }
}
function fail(error) {
  frameError=true;visible(refs.loading,false);visible(refs['error-panel'],true);
  text(refs['error-message'],'The game could not finish loading. Refresh to try again. If this keeps happening, try another browser.');
  console.error('Pocket Baseball:',error);
}

function createCompatibilityRenderer() {
  // A canvas that attempted WebGL cannot reliably be reused for a 2D context.
  const oldCanvas=$('ballpark'),canvas=oldCanvas.cloneNode(false);
  oldCanvas.replaceWith(canvas);
  rendererKind='compatibility';
  visible($('renderer-note'),true);
  return new CompatibilityRenderer(canvas);
}
try {
  if(new URLSearchParams(location.search).get('software')==='1')renderer=createCompatibilityRenderer();
  else {
    try {
      renderer=new BallparkRenderer($('ballpark'),{onContextLost:()=>pauseGame('Graphics paused. Wait a moment, then resume the game.')});
    } catch {
      console.info('Pocket Baseball: WebGL unavailable; using the compatibility renderer.');
      renderer=createCompatibilityRenderer();
    }
  }
  renderer.setPark?.(prefs.park);renderer.setQuality(prefs.quality);renderer.resize();
  await renderer.prepare?.(game.options);
  updatePerformanceInfo(true);
  visible(refs.loading,false);
  resetFrameClock();checkForUpdate();
}catch(error){fail(error);}

function frame(now){
  requestAnimationFrame(frame);
  if(frameError||!renderer)return;
  if(document.hidden)return;
  const intervalMs=now-lastFrame,dt=clamp(intervalMs/1000,0,.10);lastFrame=now;
  const workStarted=performance.now();
  try{
    if(screen==='game'&&!paused&&!isOnlineBlocked()){
      if(!replay.active&&aimPointer===null&&['ready','windup','pitch'].includes(game.state.phase)){
        const {x:dx,y:dy}=keyboardAimVector(pressed,prefs.bindings);
        if(dx||dy){aim.x=clamp(aim.x+dx*dt*1.8,-1,1);aim.y=clamp(aim.y+dy*dt*1.8,-1,1);drawAimStick();}
      }
      if(online)online.update(dt);else if(!replay.active)game.update(dt);
      updateHighlights(dt,intervalMs/1000);processEvents();updateHUD({force:false,now});
    }
    if(screen==='game'&&online&&(paused||isOnlineBlocked())){online.update(0);updateHighlights(0);processEvents();updateHUD({force:false,now});}
    audio.update(game.state,{active:screen==='game',paused:paused||isOnlineBlocked()||replay.active});
    const displayState=replay.sample()||game.state;
    Object.assign(renderOptions,{menu:screen==='menu',tourView:tourActive?tourView:screen==='menu'?'field':null,paused:paused||isOnlineBlocked()||replay.active&&!replay.playing,guidance:prefs.guidance,aim,quality:prefs.quality,runnerOpacity:replay.active&&replay.camera==='tag'?1:prefs.runnerOpacity,interpolationAlpha:replay.active?1:game.interpolationAlpha,batting:game.isBatting,selectedRunnerId:replay.active?null:selectedRunnerId,replay:replay.options,homeRunPresentation:replay.active||game.state.homeRun?.id!==skippedHomeRunId});
    renderer.render(displayState,dt,renderOptions);
    if(screen==='game'&&!paused&&!isOnlineBlocked())frameStats.record(intervalMs,performance.now()-workStarted);
    updatePerformanceInfo(false,now);
  }catch(error){fail(error);}
}
requestAnimationFrame(frame);

// Explicit local inspection hook; it is absent in an ordinary player session.
if(new URLSearchParams(location.search).has('debug'))window.__baseball={
  get game(){return game;},get renderer(){return renderer;},get rendererKind(){return rendererKind;},get paused(){return paused;},get screen(){return screen;},get aim(){return {...aim};},get selectedRunnerId(){return selectedRunnerId;},
  get replay(){return {active:replay.active,playing:replay.playing,automatic:replay.automatic,time:replay.elapsed,camera:replay.camera,frames:replayRecorder.clip?.frames.length||0,clip:replayRecorder.clip?.kind||null};},
  startGame,pauseGame,resumeGame,returnHome,updateHUD,triggerAction,controlRunner,throwToBase,startReplay,challengePlay,
  async loadClosePlayDemo(){
    await startGame('exhibition');
    game=new BaseballGame({...game.options,seed:2003,localSide:0,humanSides:[0]});
    // A deterministic inspection setup, never a fabricated result: make real
    // contact, run the last leg, then let possession/touch ordering make the call.
    game.state.nextRunnerId=3;
    resetHighlights();lastPhase=null;lastBattingSide=null;
    const advance=predicate=>{for(let i=0;i<3600&&!predicate(game.state);i++){game.update(STEP);replayRecorder.observe(game.state);}};
    advance(s=>s.phase==='pitch');
    Object.assign(game.state.pitch,{target:{x:0,y:1,z:0},aimTarget:null,aiSwing:null,aiRead:null});
    advance(s=>s.time>=s.pitch.contactAt-.01);
    game.command({type:'swing',aim:{x:0,y:0},time:game.state.time});
    advance(s=>s.phase==='live'||s.phase==='result');
    const s=game.state,runner=s.runners.find(r=>r.fromBase===0),receiver=s.fielders.find(f=>f.id==='2B'),path=1.67;
    if(!runner||s.phase!=='live')throw new Error('Close-play inspection could not reach live contact.');
    for(const fielder of s.fielders)fielder.speed=0;
    Object.assign(receiver,{x:BASES[2].x,z:BASES[2].z,prevX:BASES[2].x,prevZ:BASES[2].z});
    Object.assign(runner,{base:1,highestBase:1,targetBase:2,pathPosition:path,prevPathPosition:path,manual:true,safe:false,runVelocity:8,reactionAt:0,touchedAt:{1:s.time-.5},
      x:BASES[1].x*(2-path),z:BASES[1].z+(BASES[2].z-BASES[1].z)*(path-1)});
    runner.prevX=runner.x;runner.prevZ=runner.z;
    Object.assign(s.ball,{x:0,y:BALL_RADIUS,z:90,vx:0,vy:0,vz:0,bounced:true,groundBounced:true});
    Object.assign(s.play,{stage:'flight',ballKind:'batted',fielder:null,maxDistance:90});
    advance(()=>runner.base===2||s.phase==='result');
    game._fieldBall(receiver);game._resolvePossession(receiver,s.time);replayRecorder.observe(s);
    game._finishLive();replayRecorder.observe(s);
    for(let i=0;i<96;i++){game.update(STEP);replayRecorder.observe(game.state);}
    game.drainEvents();resetInput();resetFrameClock();updateHighlights(0);updateHUD();
    return {phase:s.phase,call:s.closePlay?.call,reviewable:s.closePlay?.reviewable,hasReplay:!!replayRecorder.availableFor(s)};
  },
  async loadPitchingDemo(profile='movement'){
    await startGame('exhibition');
    game=new BaseballGame({...game.options,seed:2011,localSide:1,humanSides:[1],opponentPitcher:Object.hasOwn(PITCHERS,profile)?profile:'movement'});
    resetHighlights();lastPhase=null;lastBattingSide=null;lastRepertoire='';
    game.drainEvents();resetInput();resetFrameClock();updatePitchButtons();updateHUD();
  },
  stepHighlight(){if(paused){game.update(1/30);updateHighlights(0);processEvents();updateHUD();}},
  async loadHighlightDemo(kind='homeRun'){
    await startGame(kind==='practiceHomeRun'?'practice':'exhibition');
    // Fixture preparation only: normal commands make contact, then a known launch
    // reaches a real exterior roof. Every subsequent bounce and call is simulated.
    game=new BaseballGame({...game.options,seed:2003,park:'fenway'});
    resetHighlights();lastPhase=null;lastBattingSide=null;
    renderer?.setPark?.('fenway');updateParkDisplay('fenway');
    const advance=predicate=>{for(let i=0;i<3600&&!predicate(game.state);i++){game.update(STEP);replayRecorder.observe(game.state);}};
    advance(s=>s.phase==='pitch');
    Object.assign(game.state.pitch,{target:{x:0,y:1,z:0},aimTarget:null,aiSwing:null,aiRead:null});
    advance(s=>s.time>=s.pitch.contactAt-.01);
    game.command({type:'swing',aim:{x:0,y:0},time:game.state.time});
    advance(s=>s.phase==='live'||s.phase==='result');
    if(kind!=='fielding'){
      Object.assign(game.state.ball,{vx:Math.sin(-.49)*40,vy:24,vz:Math.cos(-.49)*40});
      game.state.lastContact.exitVelocity=104;game.state.lastContact.launchAngle=31;
    }
    if(kind==='fielding')advance(s=>s.phase==='result');
    if(kind==='homeRunResult')advance(s=>s.phase==='result'&&s.homeRun&&!homeRunPresentationActive(s));
    if(kind==='celebration'){advance(s=>s.phase==='result'&&s.homeRun&&!s.homeRun.active&&s.time>=s.homeRun.settledAt+1.1);pauseGame('Reviewing the home run celebration.',false);}
    game.drainEvents();resetInput();resetFrameClock();updateHighlights(0);updateHUD();
    return {kind,phase:game.state.phase};
  },
};
