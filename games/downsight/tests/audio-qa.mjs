// QA only. Temporarily copy this module and audio-qa.html beside public/index.html
// for the managed preview; remove both public copies before committing a release.
import {RangeAudio, createNoiseBuffer, scheduleAudioPlan, createOutputStage} from './audio.mjs';
import {createShotPlan, createMechanicalPlan} from './audio-profiles.mjs';
import {WEAPONS, getWeapon} from './content.mjs';

const $ = id => document.getElementById(id);
const RATE = 24000, SEED = 0x5d00d;
const results = [], shots = new Map(), mechanisms = new Map();
const gameResults = [];
let busy = false, playbackContext, playingSource;
const assert = (value, message) => { if (!value) throw new Error(message); };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const db = value => value > 0 ? `${(20 * Math.log10(value)).toFixed(1)} dBFS` : 'silent';

function silentRuntime() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  assert(Audio, 'AudioContext is unavailable in this browser.');
  const context = new Audio({latencyHint:'interactive'}), silent = context.createGain();
  silent.gain.value = 0; silent.connect(context.destination);
  // Keep game volume nonzero so _play actually allocates/schedules its sources.
  // Only the QA destination is silent; every game-owned node is a real Web Audio node.
  const wrapped = new Proxy(context, {get(target,key) {
    if (key === 'destination') return silent;
    const value = Reflect.get(target,key,target);
    return typeof value === 'function' ? value.bind(target) : value;
  }});
  return new RangeAudio({volume:.65,ambientVolume:.4},{contextFactory:()=>wrapped});
}

for (const weapon of WEAPONS) {
  const option = document.createElement('option'); option.value = weapon.id; option.textContent = weapon.name; $('weapon').append(option);
}

function log(kind, title, detail = '') {
  results.push({kind, title, detail: String(detail)});
  const item = document.createElement('li'); item.className = kind;
  const heading = document.createElement('strong'); heading.textContent = `${kind.toUpperCase()} · ${title}`; item.append(heading);
  if (detail) { const text = document.createElement('small'); text.textContent = String(detail); item.append(text); }
  $('results').append(item);
}

function metrics(buffer) {
  const data = buffer.getChannelData(0), mono = new Float32Array(data.length);
  let peak = 0, square = 0, finite = true, last = 0;
  for (let i = 0; i < data.length; i++) {
    let value = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const n = buffer.getChannelData(channel)[i]; finite &&= Number.isFinite(n); peak = Math.max(peak, Math.abs(n)); value += n / buffer.numberOfChannels;
    }
    mono[i] = value; square += value * value; if (Math.abs(value) > .00005) last = i;
  }
  const rms = Math.sqrt(square / data.length);
  const envelope = [];
  for (let offset = 0; offset < mono.length; offset += RATE / 100) {
    let energy = 0, n = 0;
    for (let i = offset; i < Math.min(offset + RATE / 100, mono.length); i++) { energy += mono[i] ** 2; n++; }
    envelope.push(Math.sqrt(energy / Math.max(1, n)));
  }
  return {peak, rms, finite, audibleDuration: Math.max(0, last / RATE - .05), mono, envelope};
}

async function render(planOrEvents, {seconds = 2.2, volume = .65} = {}) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  assert(Offline, 'OfflineAudioContext is unavailable in this browser.');
  const context = new Offline(2, Math.ceil(seconds * RATE), RATE);
  const stage = createOutputStage(context, context.destination, {volume});
  const noiseBuffer = createNoiseBuffer(context, SEED);
  const events = Array.isArray(planOrEvents) ? planOrEvents : [{plan: planOrEvents, at: .05}];
  const handles = events.map(({plan, at}) => scheduleAudioPlan(context, stage.input, plan, {at, noiseBuffer}));
  const buffer = await context.startRendering();
  handles.forEach(handle => handle.disconnect()); stage.disconnect();
  return {buffer, ...metrics(buffer)};
}

function normalizedDifference(a, b) {
  const length = Math.max(a.mono.length, b.mono.length), scaleA = 1 / Math.max(a.rms, 1e-9), scaleB = 1 / Math.max(b.rms, 1e-9);
  let difference = 0;
  for (let i = 0; i < length; i++) difference += ((a.mono[i] || 0) * scaleA - (b.mono[i] || 0) * scaleB) ** 2;
  return Math.sqrt(difference / length);
}

function envelopeDifference(a,b) {
  const norm = values => Math.sqrt(values.reduce((sum,value)=>sum+value*value,0));
  const normA = Math.max(norm(a.envelope),1e-9), normB = Math.max(norm(b.envelope),1e-9);
  let squared = 0;
  for(let i=0;i<Math.max(a.envelope.length,b.envelope.length);i++)squared+=((a.envelope[i]||0)/normA-(b.envelope[i]||0)/normB)**2;
  return Math.sqrt(squared);
}

function addReport(weapon, report) {
  const row = document.createElement('tr'), name = document.createElement('td'); name.textContent = weapon.name;
  const note = document.createElement('small'); note.textContent = createShotPlan(weapon).description; name.append(note); row.append(name);
  for (const text of [db(report.peak), db(report.rms), `${report.audibleDuration.toFixed(3)} s`]) { const cell = document.createElement('td'); cell.textContent = text; row.append(cell); }
  $('reports').append(row);
}

async function check(title, work) {
  try { const detail = await work(); log('pass', title, detail || ''); }
  catch (error) { log('fail', title, error?.stack || String(error)); }
}

async function run() {
  if (busy) return;
  busy = true; results.length = 0; shots.clear(); mechanisms.clear(); $('results').replaceChildren(); $('reports').replaceChildren();
  document.querySelectorAll('button:not(#stop)').forEach(button => button.disabled = true);
  $('summary').textContent = 'Rendering the game sound plans…';
  // Start on the direct button gesture, before awaiting offline renders.
  let runtime, unlocked;
  try { runtime = silentRuntime(); unlocked = runtime.unlock(); } catch { /* Report an unavailable real context in its dedicated check. */ }
  try {
    await check('All 20 reports render finite, audible, bounded PCM', async () => {
      for (const weapon of WEAPONS) {
        const report = await render(createShotPlan(weapon, {variation: 0})); shots.set(weapon.id, report); addReport(weapon, report);
        assert(report.finite, `${weapon.id}: non-finite sample`);
        assert(report.rms > .00005, `${weapon.id}: silent or inaudibly low render (${report.rms})`);
        assert(report.peak <= .95, `${weapon.id}: exceeds output ceiling (${report.peak})`);
        assert(report.audibleDuration < 1.9, `${weapon.id}: unexpected long tail`);
      }
      return `${shots.size} reports; same 24 kHz deterministic noise source; peak range ${db(Math.min(...[...shots.values()].map(s => s.peak)))} to ${db(Math.max(...[...shots.values()].map(s => s.peak)))}.`;
    });
    await check('Related firearms have distinct output beyond a volume change', async () => {
      const pairs = [['ruger-1022','cz457'],['glock17','glock22'],['glock22','m1911'],['glock17','m1911'],['remington700','winchester94'],['remington700','garand'],['winchester94','garand'],['barrett','boys']];
      const comparisons=new Map();
      for(const id of new Set(pairs.flat())) {
        const authored=createShotPlan(id,{variation:0}),gainScale=.32/Math.max(...authored.layers.map(layer=>layer.gain));
        // Fix the source-offset seed as well as the noise buffer. Strip overall
        // loudness so merely renaming/reseeding/scaling one preset cannot pass.
        const comparison={...authored,weaponId:'comparison',variation:0,layers:authored.layers.map(layer=>({...layer,gain:layer.gain*gainScale}))};
        comparisons.set(id,await render(comparison));
      }
      return pairs.map(([a,b]) => {
        const difference = normalizedDifference(comparisons.get(a),comparisons.get(b));
        const envelope=envelopeDifference(comparisons.get(a),comparisons.get(b));
        assert(difference > .1, `${a}/${b}: normalized waveforms nearly identical (${difference})`);
        assert(envelope > .03, `${a}/${b}: normalized temporal envelopes nearly identical (${envelope})`);
        return `${getWeapon(a).shortName} / ${getWeapon(b).shortName}: waveform ${difference.toFixed(3)}, envelope ${envelope.toFixed(3)}`;
      }).join('\n');
    });
    await check('Each weapon’s mechanism produces finite, audible feedback', async () => {
      for (const weapon of WEAPONS) {
        const action = weapon.action === 'muzzle' ? 'prime' : 'cycle';
        const rendered = await render(createMechanicalPlan(weapon, action)); mechanisms.set(weapon.id, rendered);
        assert(rendered.finite && rendered.rms > .00001 && rendered.peak <= .95, `${weapon.id}/${action}: invalid or silent mechanism output`);
      }
      return '20 action sounds rendered; the musket uses priming, other weapons use their own action cycle.';
    });
    await check('Garand clip ejection has its own rendered sound', async () => {
      const ping = await render(createMechanicalPlan('garand','clip'));
      assert(ping.finite && ping.rms > .00001 && ping.audibleDuration > .15, 'Clip ping is missing or truncated');
      assert(normalizedDifference(ping, mechanisms.get('garand')) > .1, 'Clip sound duplicates the cycling sound');
      return `Clip tail ${ping.audibleDuration.toFixed(3)} s; peak ${db(ping.peak)}.`;
    });
    await check('Sustained M249 cadence stays finite and below the output ceiling', async () => {
      const events = Array.from({length:96}, (_, i) => ({plan:createShotPlan('m249',{variation:i%4}),at:.05+i*getWeapon('m249').interval}));
      const burst = await render(events,{seconds:11.5,volume:1});
      assert(burst.finite && burst.rms > .0001, 'Automatic burst missing or non-finite');
      assert(burst.peak <= .95, `Automatic burst exceeded ceiling (${burst.peak})`);
      let finalPeak = 0;
      for (let i = Math.floor(11 * RATE); i < burst.mono.length; i++) finalPeak = Math.max(finalPeak, Math.abs(burst.mono[i]));
      assert(finalPeak < .00001, 'Automatic burst leaves a persistent tail');
      return `96 shots at ${(1/getWeapon('m249').interval).toFixed(2)} shots/s; peak ${db(burst.peak)}; RMS ${db(burst.rms)}; final half-second silent.`;
    });
    await check('Master volume gives true silence and scales final output', async () => {
      const plan = createShotPlan('barrett');
      const [mute, low, high] = await Promise.all([render(plan,{volume:0}),render(plan,{volume:.25}),render(plan,{volume:1})]);
      assert(mute.peak < 1e-9, `Mute leaked audio (${mute.peak})`);
      assert(Math.abs(low.peak/high.peak-.25) < .001, 'Final master gain does not scale the limited output');
      return `Mute peak ${mute.peak}; quarter-volume peak ratio ${(low.peak/high.peak).toFixed(4)}.`;
    });
    await check('A real AudioContext respects source limits, pause, preview and disposal', async () => {
      const audio = runtime;
      try {
        assert(audio && await Promise.race([unlocked,delay(3000).then(()=>false)]), 'AudioContext could not unlock from the QA button');
        let maxSources = 0, maxVoices = 0;
        for (let i=0;i<160;i++) {
          audio.shot(getWeapon(i%3?'m249':'barrett'),{npc:i%4===0,distance:i%4===0?10:0});
          const state=audio.snapshot; maxSources=Math.max(maxSources,state.sources);maxVoices=Math.max(maxVoices,state.voices);
          assert(state.sources<=state.maxSources && state.voices<=state.maxVoices,'Audio budget exceeded');
        }
        assert(maxSources>0 && maxVoices>0,'No real audio sources were scheduled');
        audio.setActive(false); await delay(35);
        assert(audio.snapshot.sources===0 && audio.snapshot.voices===0 && !audio.snapshot.active,'Pause left active one-shots');
        assert(audio.shot(getWeapon('m249'))===false,'Paused gameplay can still fire sounds');
        assert(await audio.preview(getWeapon('glock17'),{action:'shot'}),'Rack preview failed');
        assert(!audio.snapshot.active && audio.snapshot.previewing,'Rack preview changed gameplay audio state');
        audio.stopPreview(); await delay(20);
        assert(!audio.snapshot.previewing && audio.snapshot.sources===0,'Cancelled preview left sounds running');
        return `Observed maximum ${maxSources} sources and ${maxVoices} voices; pause/preview cancellation emptied both.`;
      } finally { audio?.dispose(); }
    });
  } finally {
    runtime?.dispose();
    const failures=results.filter(r=>r.kind==='fail').length;
    $('summary').textContent=`${results.length-failures} checks passed; ${failures} failed. ${shots.size} firearm reports rendered.\n${navigator.userAgent}\nPCM checks establish technical output; listen on headphones and a physical phone for the final tonal balance.`;
    document.querySelectorAll('button').forEach(button=>button.disabled=false);busy=false;
  }
}

async function listen(mechanical=false) {
  try {
    stop();
    const weapon=getWeapon($('weapon').value), cache=mechanical?mechanisms:shots;
    const action=weapon.action==='muzzle'?'prime':'cycle';
    if(!cache.has(weapon.id))cache.set(weapon.id,await render(mechanical?createMechanicalPlan(weapon,action):createShotPlan(weapon)));
    const Audio=window.AudioContext||window.webkitAudioContext;playbackContext??=new Audio();await playbackContext.resume();
    const source=playbackContext.createBufferSource();playingSource=source;source.buffer=cache.get(weapon.id).buffer;source.connect(playbackContext.destination);source.start();
    source.onended=()=>{source.disconnect();if(playingSource===source)playingSource=null;};
  }catch(error){log('fail','Listening preview',error?.message||String(error));}
}
function stop(){if(playingSource){try{playingSource.stop();}catch{}playingSource.disconnect();playingSource=null;}}
$('run-audio').addEventListener('click',run);$('listen-shot').addEventListener('click',()=>listen());$('listen-mechanical').addEventListener('click',()=>listen(true));$('stop').addEventListener('click',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();playbackContext?.suspend();}});
window.addEventListener('pagehide',()=>{stop();playbackContext?.close();});
Object.defineProperty(window,'audioQA',{get:()=>({busy,results:results.map(r=>({...r})),reports:[...shots.entries()].map(([weaponId,r])=>({weaponId,peak:r.peak,rms:r.rms,audibleDuration:r.audibleDuration,finite:r.finite}))})});

// End-to-end integration: write only through actual controls, read only the
// application's diagnostic snapshot. No mutable game API or direct state edits.
const gameFrame=$('game-frame'), gameWindow=()=>gameFrame.contentWindow, gameDocument=()=>gameFrame.contentDocument;
const gameState=()=>gameWindow()?.downsight?.state;
const gameElement=id=>{const element=gameDocument()?.getElementById(id);assert(element,`Missing game control #${id}`);return element;};
async function untilGame(predicate,description,timeout=3000){
  const start=performance.now();while(performance.now()-start<timeout){try{if(predicate())return;}catch{}await delay(30);}
  const state=gameState(),rect=gameFrame.getBoundingClientRect();
  throw new Error(`Timed out waiting for ${description}. ${JSON.stringify({playing:state?.playing,cooldown:state?.firearm?.cooldown,elapsed:state?.session?.elapsed,audioState:state?.audio?.state,iframeTop:Math.round(rect.top),iframeBottom:Math.round(rect.bottom),viewportHeight:innerHeight})}`);
}
function gameTab(name){const button=gameDocument().querySelector(`[data-tab="${name}"]`);assert(button,`Missing ${name} tab`);button.click();if(name==='armory'){const preview=gameDocument().querySelector('.armory-audio');if(preview&&!preview.open)preview.querySelector('summary').click();}}
function gameField(id,value){
  const input=gameElement(id),win=gameWindow();if(input.type==='checkbox')input.checked=Boolean(value);else input.value=String(value);
  input.dispatchEvent(new win.Event(input.type==='range'||input.type==='search'?'input':'change',{bubbles:true}));
}
function selectGameWeapon(weapon){
  gameTab('armory');
  if(gameElement('weapon-search').value)gameField('weapon-search','');
  const button=[...gameDocument().querySelectorAll('.weapon-option')].find(button=>button.querySelector('strong')?.textContent===weapon.name);
  assert(button,`Missing rack card for ${weapon.name}`);button.click();assert(gameState().weapon===weapon.id,`Rack did not select ${weapon.name}`);
}
function gameFingerprint(){const {weapon,playing,firearm,session}=gameState();return JSON.stringify({weapon,playing,firearm,session});}
function logGame(kind,title,detail=''){
  gameResults.push({kind,title,detail:String(detail)});const row=document.createElement('li');row.className=kind;
  const name=document.createElement('strong');name.textContent=`${kind.toUpperCase()} · ${title}`;row.append(name);
  if(detail){const text=document.createElement('small');text.textContent=detail;text.style.display='block';row.append(text);}$('game-results').append(row);
}
async function checkGame(title,work){try{logGame('pass',title,await work()||'');}catch(error){logGame('fail',title,error?.message||String(error));}}
async function gamePreview(action){
  const before=gameState(),fingerprint=gameFingerprint(),button=gameElement(action==='shot'?'preview-shot':'preview-action');button.click();
  await untilGame(()=>gameState().audio.previewCount===before.audio.previewCount+1,`${before.weapon} ${action} preview`);
  const after=gameState();assert(after.audio.previewing&&!after.audio.active&&!after.playing,'Preview activated gameplay');
  assert(after.audio.lastWeaponId===before.weapon,'Preview used the wrong firearm');
  assert(after.audio.lastAction===action,`Preview routed ${after.audio.lastAction}, expected ${action}`);
  assert(after.audio.playedShots===before.audio.playedShots&&after.audio.playedMechanical===before.audio.playedMechanical,'Preview counted as a gameplay event');
  assert(gameFingerprint()===fingerprint,'Preview changed firearm ammunition or session state');
}
function gameTap(id){
  const element=gameElement(id),rect=element.getBoundingClientRect(),win=gameWindow();
  for(const type of ['pointerdown','pointerup'])element.dispatchEvent(new win.PointerEvent(type,{bubbles:true,cancelable:true,pointerId:901,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerdown'?1:0,clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2}));
}
async function runGame(){
  if(busy)return;busy=true;gameResults.length=0;$('game-results').replaceChildren();$('game-summary').textContent='Checking the real rack and gameplay audio…';
  document.querySelectorAll('button:not(#stop)').forEach(button=>button.disabled=true);
  let originalSettings,originalRaw,originalWeapon,originalPrepared;
  try{
    assert(gameState()?.audio,'Game audio snapshot is not ready.');
    const initial=gameState();originalSettings={...initial.settings};originalRaw=gameWindow().localStorage.getItem('downsight.settings.v1');originalWeapon=initial.weapon;originalPrepared=gameElement('prepared').checked;
    if(initial.playing)gameElement('pause-button').click();
    gameTab('settings');gameField('volume',.25);gameField('ambientVolume',0);gameField('jams',false);gameField('touchMode',true);
    for(const weapon of WEAPONS){
      await checkGame(`${weapon.name}: shot and action previews`,async()=>{
        selectGameWeapon(weapon);assert(!gameState().audio.previewing&&gameState().audio.sources===0,'Selecting a firearm left the previous preview running');
        await gamePreview('shot');await gamePreview(weapon.action==='muzzle'?'prime':'cycle');
        return 'Correct weapon and action; paused; ammunition and scorecard unchanged.';
      });
    }
    await checkGame('Preview buttons fit the 390px rack with 44px targets',async()=>{
      gameTab('armory');gameElement('preview-shot').scrollIntoView({block:'center'});await delay(60);
      assert(gameWindow().innerWidth===390&&gameWindow().innerHeight===844,'Unexpected iframe viewport');
      const boxes=['preview-shot','preview-action'].map(id=>gameElement(id).getBoundingClientRect());
      for(const box of boxes)assert(box.width>=44&&box.height>=44&&box.left>=0&&box.right<=390,`Preview button bounds ${JSON.stringify({x:box.x,y:box.y,width:box.width,height:box.height})}`);
      assert(boxes[0].right<=boxes[1].left||boxes[1].right<=boxes[0].left||boxes[0].bottom<=boxes[1].top||boxes[1].bottom<=boxes[0].top,'Preview buttons overlap');
      return boxes.map(box=>`${Math.round(box.width)}×${Math.round(box.height)}px`).join(' and ');
    });
    await checkGame('Changing desk tabs cancels a running preview',async()=>{
      await gamePreview('shot');gameTab('range');
      assert(!gameState().audio.previewing&&gameState().audio.sources===0,'Tab change did not stop preview');
    });
    await checkGame('Native master-volume slider mutes rack previews',async()=>{
      gameTab('settings');gameField('volume',0);gameTab('armory');const before=gameState().audio.previewCount;
      gameElement('preview-shot').click();await delay(80);
      assert(gameState().audio.previewCount===before&&!gameState().audio.previewing&&gameState().audio.sources===0,'Muted preview scheduled audio');
      assert(gameElement('toast').textContent.includes('muted'),'Muted preview did not explain the master-volume setting');
      gameTab('settings');gameField('volume',.25);
    });
    await checkGame('Gameplay Fire and Cycle reach the selected firearm sounds',async()=>{
      // Earlier results can push the game below the viewport. Bring the actual
      // iframe onscreen so its rAF-driven simulation gets foreground frames.
      gameFrame.scrollIntoView({block:'center',behavior:'instant'});await delay(100);
      const rect=gameFrame.getBoundingClientRect();assert(rect.bottom>0&&rect.top<innerHeight,'Gameplay iframe is outside the visible browser viewport');
      selectGameWeapon(getWeapon('red-ryder'));gameTab('range');gameField('prepared',true);gameElement('start-button').click();
      await untilGame(()=>gameState().playing&&gameState().audio.state==='running','active range audio');
      gameTap('touch-tools');assert(gameState().toolsOpen,'Actions did not open');
      const before=gameState();assert(before.firearm.ready,'Prepared Red Ryder is not ready');
      gameDocument().querySelector('#touch-action-list [data-action="fire"]').click();
      await untilGame(()=>gameState().session.shots===before.session.shots+1&&gameState().audio.playedShots===before.audio.playedShots+1,'gameplay shot audio');
      assert(gameState().audio.lastWeaponId==='red-ryder'&&gameState().audio.lastAction==='shot','Gameplay shot used the wrong sound');
      await untilGame(()=>gameState().playing&&gameState().firearm.cooldown<=0,'shot cooldown on the visible gameplay iframe',8000);
      const mechanical=gameState().audio.playedMechanical;
      gameDocument().querySelector('#touch-action-list [data-action="cycle"]').click();
      await untilGame(()=>gameState().audio.playedMechanical===mechanical+1,'gameplay cycle audio');
      assert(gameState().audio.lastWeaponId==='red-ryder'&&gameState().audio.lastAction==='cycle','Gameplay cycle used the wrong sound');
      gameElement('touch-sheet-close').click();gameElement('pause-button').click();
      assert(gameState().audio.sources===0&&!gameState().audio.active,'Pause left game audio active');
      return 'One real shot and one lever-cycle event; pause cleared held sounds.';
    });
    await checkGame('Returning to the line cancels rack preview',async()=>{
      if(gameState().playing)gameElement('pause-button').click();gameTab('armory');await gamePreview('shot');gameElement('close-desk').click();
      await untilGame(()=>gameState().playing&&gameState().audio.active,'return to range');
      assert(!gameState().audio.previewing,'Rack preview remained active on the line');gameElement('pause-button').click();
    });
  }catch(error){logGame('fail','Game integration setup',error?.message||String(error));}
  finally{
    try{
      if(gameState()?.playing)gameElement('pause-button').click();gameTab('settings');
      if(originalSettings){for(const key of ['volume','ambientVolume','jams','touchMode'])gameField(key,originalSettings[key]);}
      if(originalWeapon)selectGameWeapon(getWeapon(originalWeapon));
      if(originalPrepared!==undefined)gameField('prepared',originalPrepared);
      gameTab('range');
      if(originalRaw===null)gameWindow().localStorage.removeItem('downsight.settings.v1');else if(originalRaw!==undefined)gameWindow().localStorage.setItem('downsight.settings.v1',originalRaw);
    }catch(error){logGame('fail','Restoring settings',error?.message||String(error));}
    const failures=gameResults.filter(row=>row.kind==='fail').length;
    $('game-summary').textContent=`${gameResults.length-failures} game checks passed; ${failures} failed. Settings restored; range desk paused. 390×844 CSS pixels.\n${gameResults.map(row=>`${row.kind.toUpperCase()}: ${row.title}${row.detail?' — '+row.detail:''}`).join('\n')}`;
    $('game-summary').style.whiteSpace='pre-wrap';document.querySelectorAll('button').forEach(button=>button.disabled=false);busy=false;
  }
}
$('run-game').addEventListener('click',runGame);
untilGame(()=>gameState()?.audio,'game initialization',20000).then(()=>{$('run-game').disabled=false;$('game-summary').textContent='Game ready. Check game audio exercises all 20 rack previews, controls and gameplay routes.';}).catch(error=>{$('game-summary').textContent=error.message;});
