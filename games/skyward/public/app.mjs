import {AIRCRAFT,MISSIONS,SPECIAL_MISSIONS,getMission,getAircraft,isJetAircraft} from './campaign.mjs';
import {FlightSimulation,terrainHeight,terrainClearance} from './sim.mjs';
import {NUCLEAR_PAYLOADS,getNuclearPayload,normalizePayload} from './payloads.mjs';
import {lineOfSight} from './terrain.mjs';
import {createArenaMission,normalizeArenaConfig,prepareMissionStarts,spawnForPlayer,carrierCompatibility,isDogfightMode,isArenaMode,usesRoomMap,requiresFourPilots,roomMapMissionId,teamName,arePilotsHostile,teamDogfightStandings} from './arena.mjs';
import {formatRoundTime,scoreboardMarkup,chooseSpectator,spectatorCandidates,aircraftLoadoutNote} from './multiplayer-ui.mjs';
import {FlightRenderer} from './renderer.mjs';
import {SoftwareFlightRenderer} from './software.mjs';
import {SquadronClient} from './network.mjs';
import {FlightControls} from './controls.mjs';
import {CameraInput} from './camera-input.mjs';
import {FlightInstruments} from './flight-instruments.mjs';
import {basis,orientationOf} from './orientation.mjs';
import {GunnerControls} from './gunner-controls.mjs';
import {GUNSHIP_STATIONS,GUNSHIP_AIM_LIMITS,getGunshipStation} from './gunship.mjs';
import {CREW_AIRCRAFT,getCrewAircraft,getCrewSeat,getCrewStations,crewMissionId} from './crew-aircraft.mjs';
import {getCrewMission,createCrewMission} from './crew-missions.mjs';
import {CREW_DIFFICULTIES,CREW_PILOT_STYLES,normalizeCrewOptions,isCrewDifficulty,isCrewPilotStyle} from './crew-config.mjs';
import {crewDutyFor,requestCrewWithdrawal} from './crew-director.mjs';
import {setSharedCrewPilotStyle} from './crew-simulation.mjs';
import {crewAircraftOptions,crewAircraftCards,availableCrewSeats,crewSeatOptions,crewSeatDescription,crewStationList,crewPrimaryLabel,crewOccupancyMarkup,crewDifficultyOptions,crewPilotStyleOptions,crewPilotStyleMarkup,crewPlanMarkup,crewSortieStatusMarkup,crewDebriefMarkup} from './crew-ui.mjs';
import {FixedStepClock,FlightPresentation} from './presentation.mjs';
import {BINDING_ACTIONS,DEFAULT_KEY_BINDINGS,GUNNER_BINDING_ACTIONS,DEFAULT_GUNNER_BINDINGS,formatKeyCode,isBindableKey} from './keybindings.mjs';
import {FlightAudio} from './audio.mjs';
import {CombatFeedback} from './combat-feedback.mjs';
import {NuclearFeedback,NuclearOverlay} from './nuclear-feedback.mjs';
import {crisisBriefMarkup,crisisAlertModel,crisisReadoutMarkup,crisisDebriefMarkup} from './crisis-ui.mjs';
import {DEFAULTS,VERSION,loadSettings,saveSettings,loadProgress,saveProgress,applySettings,normalizeSettings} from './settings.mjs';
import {OPERATIONS,getOperation} from './operations.mjs';
import {loadLogbook,saveLogbook,buildSortieReport,recordSortie,operationRecord} from './logbook.mjs';
import {operationListMarkup,operationBriefMarkup,flightLogMarkup,sortieDetailsMarkup} from './operations-ui.mjs';
import {availableLoadouts,getAircraftSystemStatus,threatPicture,countermeasureChoice} from './aircraft-systems.mjs';
import {operationGroup,loadoutChoiceMarkup,loadoutDescription,systemsReadoutMarkup,theaterReadoutMarkup,theaterBriefMarkup} from './systems-ui.mjs';
import {THEATER_REGIONS} from './theater-regions.mjs';

const $=id=>document.getElementById(id),$$=q=>Array.from(document.querySelectorAll(q));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const setText=(id,value)=>{const el=$(id),text=String(value);if(el.textContent!==text)el.textContent=text;};
const setMarkup=(id,value)=>{const el=$(id);if(el.innerHTML!==value)el.innerHTML=value;};
const touchLayout=matchMedia('(pointer:coarse), (max-width:1000px)');
const isTouchLayout=()=>touchLayout.matches;
const coarsePointer=matchMedia('(pointer:coarse)'),finePointer=matchMedia('(any-pointer:fine)');
const hasCrewMouse=()=>!coarsePointer.matches||finePointer.matches;
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Math.max(0,Math.round(Number.isFinite(n)?n:0));
const dist=(p,q)=>Math.hypot((p.x||0)-(q.x||0),(p.y||0)-(q.y||0),(p.z||0)-(q.z||0));
const impactMarker=document.createElement('div');impactMarker.id='impact-marker';impactMarker.className='impact-marker';impactMarker.hidden=true;impactMarker.setAttribute('aria-hidden','true');impactMarker.innerHTML='<i></i><span>IMPACT</span><small></small>';$('flight-screen').appendChild(impactMarker);
const hasImpactMarker=()=>!!(sim&&sim.player.bombs>0&&!sim.player.onGround&&sim.mission.kind!=='nuclear'&&sim.bombAim&&[sim.bombAim.x,sim.bombAim.y,sim.bombAim.z].every(Number.isFinite));
let settings=loadSettings(),progress=loadProgress();applySettings(settings);
let flightLog=loadLogbook(),selectedOperation=OPERATIONS[0],flightRunId=null,flightRecordResult=null,flightLogSaved=true,initialFlightSettings=null,flightRecordEligible=true;
let screen='home',sim=null,renderer=null,paused=false,remotePaused=false,coop=false,settingsTab=isTouchLayout()?'controls':'keyboard',resumeAfterSettings=false,ready=false;
let bindingCapture=null,settingsSaved=true,crewRole=null,lastCrewSnapshot=0,guideReturnToPause=false,zoomSaveTimer=null;
let crewPointerUIKey='';
let scoreboardOpen=false,spectatedId=null,spectatorView=null,lastLifeId=0,lastCrashNotice=0,activeStart=null;
let lobbyAircraft='f16',lobbyStart='airborne',lobbyPayload='conventional',lobbyLoadout=settings.loadout||'balanced',campaignPayload='atomic';
let soloCrewAircraft='b17',soloCrewSeat='b17-top',lobbyCrewAircraft='b17',lobbyCrewSeat='pilot',lobbyPilotMode='human',localCrewSeat=null;
let lobbyCrewOptions=normalizeCrewOptions(settings);
const isCrewFlight=()=>!!sim?.crew&&(sim.mission.kind==='crew'||coop&&sim.mission.kind==='gunship');
const isSharedCrew=()=>isCrewFlight()&&sim.mission.kind==='crew';
const isGunner=()=>isCrewFlight()&&!!crewRole&&crewRole!=='pilot';
const isCrewReplica=()=>isCrewFlight()&&coop&&!team.isHost;
const localCrewId=()=>coop?team.id:'local';
const currentCrewRoster=()=>coop?team.roster||[]:activeStart?.players||[];
const isArenaFlight=()=>coop&&isArenaMode(activeStart?.mode||team.mode);
const isDescending=()=>sim?.player.bailout?.phase==='descending';
const isSpectating=()=>!!(coop&&!isCrewFlight()&&sim&&(sim.localParticipant?.alive===false||sim.player.crashed||sim.player.health<=0));
const participantList=()=>typeof sim?.participants?.values==='function'?[...sim.participants.values()]:Array.isArray(sim?.participants)?sim.participants:[];
const sharedWorldPaused=()=>!!(coop&&team.isHost&&paused&&!isArenaFlight()&&!isSpectating());
const currentAircraft=()=>sim?.aircraft||aircraftOf(sim?.mission||selectedMission);
const instrumentPlayer=()=>isSpectating()&&spectatorView?spectatorView:sim.player;
const hangarAircraft=Object.values(AIRCRAFT);
let hangarIndex=Math.max(0,hangarAircraft.findIndex(a=>a.id==='avro504')),hangarPreviewOptions,hangarMeasurePending=false;
let selectedMission=MISSIONS.find(m=>m.id===progress.lastMission)||MISSIONS[0],selectedAircraft=hangarAircraft[0],eraFilter='all';
let lastFrame=performance.now(),lastRoundFrame=performance.now(),lastHud=0,lastWorld=0,lastRemoteFire=0,lastCaption=0,toastTimeout=null,hintDismissed=false;
const flightClock=new FixedStepClock(),presentation=new FlightPresentation();
let renderView=null,markerBounds=[],markerBoundsDirty=true;
const flightFrameTimes=[];
let frameSampleSeconds=0,frameSampleWork=0,lastFlightGraphics=null;
let crewShotsSeen={},seenEvents=new Set(),lastStatus='flying',endHandled=false,settingsFromPause=false;
const audio=new FlightAudio(settings);
const combatFeedback=new CombatFeedback();
const nuclearFeedback=new NuclearFeedback();
const nuclearOverlay=new NuclearOverlay($('nuclear-feedback'));
const cameraInput=new CameraInput({getSettings:()=>settings,onZoom:step=>setChaseZoom(settings.chaseZoom+step*5)});
const flightInstruments=new FlightInstruments($('attitude-display'));
const CAMERA_MODES={chase:'Chase',cockpit:'Cockpit',cinematic:'Cinematic'};
let destructionAt=null,debriefAt=null,audioPreviewUntil=0;

function paintCrisisAlert(){
  const state=screen==='flight'&&!paused&&!remotePaused?crisisAlertModel(sim):null;
  $('crisis-alert').hidden=!state;
  if(!state)return;
  $('crisis-alert').dataset.kind=state.kind;
  setText('crisis-alert-title',state.title);setText('crisis-alert-detail',state.detail);
  setText('crisis-alert-time',state.seconds===null?'':state.seconds+'s');
}

function paintCombatFeedback(state){
  const active=screen==='flight'&&state;
  $('combat-feedback').hidden=!active;
  $('hit-vignette').style.opacity=active?state.hit:0;
  $('blast-wash').style.opacity=active?state.blast:0;
  $('damage-bearing').hidden=!active||!state.bearing;
  $('damage-bearing').style.transform=`translate(-50%,-50%) rotate(${active?state.angle:0}deg)`;
  $('damage-notice').hidden=!active||!state.visible;
  if(active&&state.visible){setText('damage-title',state.title);setText('damage-detail',state.detail);}
  $('hud-health').classList.toggle('taking-damage',!!(active&&state.hit>.08));
  $('hud-health').classList.toggle('critical-damage',!!(active&&state.critical));
}

function toast(text,ms=3400){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').hidden=true,ms);}
function showScreen(name){screen=name;document.body.dataset.screen=name;$$('.screen[data-screen]').forEach(el=>el.hidden=el.dataset.screen!==name);$('main-header').hidden=name==='flight'||name==='debrief';$('loading').hidden=true;if(name!=='flight'){impactMarker.hidden=true;paintCombatFeedback(null);nuclearOverlay.paint(null);$('crisis-alert').hidden=true;setAircraftTray(false);setScoreboard(false);setCameraPanel(false);}setFlightInputs(name==='flight'&&!paused&&!remotePaused);audio.setActive(name==='flight'&&!paused&&!remotePaused);window.scrollTo(0,0);measureHangarFrame();}
function refreshHome(){
  setText('game-version',`v${VERSION}`);
  const complete=MISSIONS.filter(m=>progress.completed[m.id]).length,next=MISSIONS.find(m=>!progress.completed[m.id])||MISSIONS[0];
  const label=$('continue-label');if(label)label.textContent=complete?'Continue campaign':'Start campaign';
  $('continue-note').textContent=complete===MISSIONS.length?`${complete}/${MISSIONS.length} complete · Replay ${next.title}`:complete?`${complete}/${MISSIONS.length} complete · Next: ${next.title}`:`${next.title} · ${aircraftOf(next).name}`;
  for(const [id,value] of [['home-aircraft-count',hangarAircraft.length],['home-mission-count',MISSIONS.length]]){const el=$(id);if(el)el.textContent=String(value);}
  refreshHangar();
}
function refreshHangar(){
  const aircraft=hangarAircraft[hangarIndex];
  for(const [id,value] of [['hangar-name',aircraft.name],['hangar-era',aircraft.era],['hangar-role',aircraft.role],['hangar-index',String(hangarIndex+1).padStart(2,'0')],['hangar-total',String(hangarAircraft.length).padStart(2,'0')]]){const el=$(id);if(el)el.textContent=value;}
  $('hangar-fly')?.setAttribute('aria-label',`Fly this aircraft: ${aircraft.name}`);
  $('hangar-prev')?.setAttribute('aria-label',`Previous aircraft: ${hangarAircraft[(hangarIndex-1+hangarAircraft.length)%hangarAircraft.length].name}`);
  $('hangar-next')?.setAttribute('aria-label',`Next aircraft: ${hangarAircraft[(hangarIndex+1)%hangarAircraft.length].name}`);
}
function browseHangar(direction){hangarIndex=(hangarIndex+direction+hangarAircraft.length)%hangarAircraft.length;refreshHangar();scheduleHangarMeasurement();}
function scheduleHangarMeasurement(){
  if(screen!=='home'||hangarMeasurePending)return;
  hangarMeasurePending=true;
  requestAnimationFrame(()=>{hangarMeasurePending=false;if(screen==='home')measureHangarFrame();});
}
function measureHangarFrame(){
  hangarPreviewOptions=undefined;
  const stage=$('hangar-stage');if(screen!=='home'||!stage||stage.hidden||$('home-screen').hidden)return;
  const {x,y,width,height}=stage.getBoundingClientRect();
  if([x,y,width,height].every(Number.isFinite)&&width>1&&height>1)hangarPreviewOptions={frame:{x,y,width,height}};
}
function goHome(){recordFlightResult();stopGunnerFire();coop=false;team.leave();closeDialogs();paused=remotePaused=false;crewRole=null;sim=null;activeStart=null;spectatedId=spectatorView=null;endHandled=false;syncCrewUI();refreshHome();showScreen('home');}
function closeDialogs(){cancelBindingCapture();setAircraftTray(false);setCameraPanel(false);audio.stopEnginePreview?.();settingsFromPause=resumeAfterSettings=guideReturnToPause=false;for(const d of [$('pause-dialog'),$('settings-dialog'),$('controls-dialog')])if(d.open)d.close();}
function setAircraftTray(open){
  const expanded=Boolean(open&&screen==='flight'&&!paused&&!remotePaused);
  setNavigationTray(false);
  $('flight-screen').classList.toggle('aircraft-controls-open',expanded);
  $('aircraft-controls-toggle')?.setAttribute('aria-expanded',String(expanded));
  markerBoundsDirty=true;
}
function setNavigationTray(open){
  const expanded=Boolean(open&&screen==='flight'&&!paused&&!remotePaused);
  $('flight-screen').classList.toggle('flight-nav-open',expanded);
  $('flight-nav-toggle').setAttribute('aria-expanded',String(expanded));
  $('flight-nav-toggle').setAttribute('aria-label',expanded?'Hide navigation and mission details':'Show navigation and mission details');
  markerBoundsDirty=true;
}
function setCameraPanel(open,restoreFocus=false){
  const button=$('camera-button'),panel=$('camera-panel');
  const active=!!open&&screen==='flight'&&!paused&&!remotePaused&&!scoreboardOpen&&!isGunner()&&!isDescending();
  if(active){setAircraftTray(false);refreshCameraPanel();}
  panel.hidden=!active;
  button.setAttribute('aria-expanded',String(active));
  if(restoreFocus)button.focus?.();
}
function refreshCameraPanel(){
  for(const button of $$('[data-camera-mode]'))button.setAttribute('aria-pressed',String(button.dataset.cameraMode===settings.camera));
  const cockpit=settings.camera==='cockpit';
  $('camera-distance').value=String(settings.chaseZoom);
  $('camera-distance').disabled=cockpit;
  setText('camera-distance-value',`${settings.chaseZoom}%`);
  setText('camera-mouse-hint',cockpit?'Drag the scene to look around.':'Drag the scene to look around. Scroll for distance.');
  $('camera-mouse-hint').hidden=isTouchLayout();
}
function setChaseZoom(value){
  const zoom=clamp(value,80,180);
  if(zoom===settings.chaseZoom)return;
  settings.chaseZoom=zoom;
  if(!$('camera-panel').hidden)refreshCameraPanel();
  clearTimeout(zoomSaveTimer);
  zoomSaveTimer=setTimeout(()=>saveSettings(settings),240);
}
function chooseCamera(mode){
  if(!Object.hasOwn(CAMERA_MODES,mode))return;
  settings.camera=mode;
  cameraInput.cancel();
  saveSettings(settings);
  refreshCameraPanel();
}
function payloadOptions(nuclearOnly=false){
  return (nuclearOnly?'':'<option value="conventional">Conventional bomb</option>')+Object.values(NUCLEAR_PAYLOADS).map(p=>`<option value="${p.id}">${escapeHTML(p.label)}</option>`).join('');
}
function payloadNote(value,minimumAltitude=0){
  const payload=getNuclearPayload(value);
  if(!payload)return 'One conventional bomb. Release with DROP or your payload key.';
  const altitude=number(Math.max(payload.minimumAltitude,minimumAltitude)*(settings.units==='aviation'?3.28084:1)),unit=settings.units==='aviation'?'ft':'m';
  return `Release unlocks at ${altitude.toLocaleString()} ${unit} above terrain. This is an arming limit: climb higher and turn away after dropping. Your own blast can destroy you. Arcade blast ranges and altitudes.`;
}
function refreshPayloadChoice(prefix,aircraft,value,{nuclearOnly=false,minimumAltitude=0}={}){
  const field=$(prefix+'-payload-field'),select=$(prefix+'-payload');
  field.hidden=aircraft!=='b2';
  let chosen=normalizePayload(aircraft,value,nuclearOnly?'atomic':'conventional');
  if(nuclearOnly&&aircraft==='b2'&&!getNuclearPayload(chosen))chosen='atomic';
  setMarkup(prefix+'-payload',payloadOptions(nuclearOnly));select.value=chosen;
  setText(prefix+'-payload-note',payloadNote(chosen,minimumAltitude));return chosen;
}
function nuclearFlightWarning(threat){
  if(threat.escaped)return 'OUTSIDE BLAST · KEEP CLEAR';
  if(threat.phase==='falling')return 'PAYLOAD AWAY · TURN CLEAR';
  return 'SHOCKWAVE · KEEP MOVING'+(Number.isFinite(threat.remaining)?' · '+Math.max(0,threat.remaining).toFixed(1)+'s':'');
}
function aircraftOf(m){return getAircraft?.(m.aircraft)||AIRCRAFT[m.aircraft]||Object.values(AIRCRAFT)[0];}
function missionOf(id){return getCrewMission(id)||getOperation(id)||getMission?.(id)||MISSIONS.find(m=>m.id===id)||MISSIONS[0];}

function refreshLoadoutChoice(prefix,aircraft,value=settings.loadout,enabled=true){
  const choices=availableLoadouts(aircraft),chosen=choices.some(c=>c.id===value)?value:choices[0].id;
  $(prefix+'-loadout-field').hidden=!enabled||choices.length<2;
  setMarkup(prefix+'-systems-loadout',loadoutChoiceMarkup(aircraft,chosen));
  $(prefix+'-systems-loadout').value=chosen;
  setText(prefix+'-loadout-note',loadoutDescription(aircraft,chosen));
  return chosen;
}

const controls=new FlightControls({stick:$('flight-stick'),knob:$('stick-knob'),yawStick:$('yaw-thrust-stick'),yawKnob:$('yaw-thrust-knob'),fire:$('fire-button'),throttle:$('throttle'),settings,onAction:handleAction,onPause:pauseFlight,onAnyGesture:()=>audio.unlock()});
const gunnerControls=new GunnerControls({surface:$('gunner-aim-surface'),pad:$('gunner-aim-pad'),knob:$('gunner-aim-knob'),fire:$('gunner-fire'),settings,onPause:pauseFlight,onPointerLockChange:()=>updateCrewPointerUI(),onAnyGesture:()=>audio.unlock(),onRelease:releaseGunnerFire,onCancel:stopGunnerFire,onPress(){if(screen==='flight'&&isGunner()&&!paused&&!remotePaused)submitCrewInput(gunnerControls.read(0));},onAction(name){
  if(name==='target')selectCrewTarget();
  if(name==='secondary')submitCrewAction('mark');
  if(name==='radar'||name==='countermeasure')submitCrewAction(name);
  if(sim)updateCrewHUD();
}});
function setFlightInputs(active){
  const flight=!!active&&screen==='flight'&&sim?.status==='flying'&&!scoreboardOpen&&!(coop&&(team.paused||team.hostStale||!team.connected));
  const pilot=flight&&!isSpectating();
  cameraInput.setEnabled(flight&&!isGunner()&&!isDescending());
  controls.setActive(pilot&&!isGunner()&&!isDescending());
  gunnerControls.setActive(pilot&&isGunner());
  updateCrewPointerUI();
}
function updateCrewPointerUI(){
  const visible=isGunner()&&gunnerControls.active&&hasCrewMouse(),state=gunnerControls.pointerLockState||'unlocked',supported=typeof $('gunner-aim-surface').requestPointerLock==='function';
  const key=[visible,state,supported,localCrewSeat].join(':');if(key===crewPointerUIKey)return;crewPointerUIKey=key;
  $('gunner-interface').dataset.mouseAim=state;
  $('gunner-mouse-prompt').hidden=!visible||state==='locked';
  $('gunner-mouse-status').hidden=!visible||state!=='locked';
  $('gunner-capture').disabled=state==='requesting'||!supported;
  setText('gunner-mouse-title',state==='requesting'?'Activating mouse aim…':state==='unavailable'?'Mouse capture unavailable':'Click to aim');
  setText('gunner-mouse-note',state==='requesting'?'Waiting for the browser to capture the mouse.':state==='unavailable'?'Use your aim keys to aim. You can try mouse capture again when the browser allows it.':'Capture the mouse to keep it in the game. Your first click only activates aiming.');
  setText('gunner-capture',!supported?'Mouse capture unsupported':state==='requesting'?'Capturing…':state==='unavailable'?'Try mouse capture again':'Capture mouse');
  setText('gunner-mouse-status','Mouse captured · Esc for menu');
  const station=isSharedCrew()?getCrewSeat(sim?.mission.aircraft,localCrewSeat):null;
  $('gunner-aim-surface').setAttribute('aria-label',state==='locked'?`Move the mouse to aim; ${station&&station.kind!=='gunner'?'press':'hold'} the primary mouse button to ${station?crewPrimaryLabel(station).toLowerCase():'fire'}. Escape releases the mouse.`:'Click to capture the mouse for aiming. The first click does not fire.');
}
function submitCrewInput(input,options={}){
  if(!isCrewFlight())return false;
  if(coop&&!team.isHost)return team.connected&&team.sendCrewInput(input,options);
  return sim.applyCrewInput(input,localCrewId(),options);
}
function submitCrewAction(action){
  if(!isSharedCrew()||paused||remotePaused||screen!=='flight'||sim.status!=='flying'||coop&&(!team.connected||team.paused||!team.isHost&&team.hostStale))return false;
  const result=coop&&!team.isHost?team.sendCrewAction(action):sim.applyCrewAction(action,localCrewId());
  if(result?.message)toast(result.message);return result;
}
function releaseGunnerFire(){if(isGunner())submitCrewInput({...gunnerControls.read(0),fire:false});}
function stopGunnerFire(allCrew=false){
  if(!isCrewFlight())return;
  if(isSharedCrew()){
    if(isGunner())submitCrewInput({...gunnerControls.read(0),fire:false},{reset:true});
    else submitCrewInput({seat:'pilot',roll:0,pitch:0,yaw:0,throttle:sim.player.throttle,fire:false},{reset:true});
    if(allCrew&&sim.worldAuthority)sim.clearCrewInputs?.();
  }else if(team.isHost)sim.applyCrewInput({...sim.crew,fire:false},sim.crew.gunnerId,{reset:true});
  else if(team.connected)team.sendCrewInput({...gunnerControls.read(0),fire:false},{reset:true});
}
function selectCrewTarget(){
  if(isSharedCrew()){submitCrewAction('target');return;}
  if(!sim)return;const targets=sim.targets.filter(t=>t.health>0&&!t.friendly&&!t.narrative);if(!targets.length)return;
  sim.targetId=targets[(targets.findIndex(t=>t.id===sim.targetId)+1)%targets.length].id;
}
function syncCrewUI(){
  $('flight-screen').dataset.crewRole=isCrewFlight()?(isGunner()?'gunner':'pilot'):'';
  $('flight-screen').dataset.crewKind=isSharedCrew()?'shared':'';
  $('gunner-interface').hidden=!isGunner();$('crew-status').hidden=!isCrewFlight();
  $('crew-task-readout').hidden=!isSharedCrew()||!isGunner();
  if(isGunner()){
    const station=isSharedCrew()?getCrewSeat(sim.mission.aircraft,localCrewSeat):null;
    $('gunner-interface').setAttribute('aria-label',station?.label||'Aircraft gunner station');
  }
  $('camera-button').hidden=isGunner();
  crewPointerUIKey='';updateCrewPointerUI();
}
const team=new SquadronClient({
  onStatus(status,message){$('network-status').textContent=message||status;const offline=['error','disconnected','closed','failed'].includes(status);if(offline&&coop&&screen==='flight')toast(message||'Squadron connection interrupted.');if(status==='error'){setConnectBusy(false);toast(message||'Could not connect.');}if(coop&&screen==='flight'&&(!team.connected||team.paused||team.hostStale))setFlightInputs(false);updateRoom();},
  onRoster(roster){const self=roster.find(p=>p.id===team.id);if(self){ready=!!self.ready;if(self.aircraft)lobbyAircraft=self.aircraft;if(self.startMode)lobbyStart=self.startMode;if(self.payload)lobbyPayload=self.payload;if(self.seat)lobbyCrewSeat=self.seat;lobbyLoadout=self.loadout||'balanced';}sim?.updateRoster?.(roster);if(coop&&screen==='flight'&&(!team.connected||team.paused||team.hostStale))setFlightInputs(false);updateRoom(roster);setConnectBusy(false);},
  onStart(data){closeDialogs();coop=true;const self=(data.players||team.roster||[]).find(p=>p.id===team.id);const mission=usesRoomMap(data.mode)?createArenaMission(data.config||{mode:data.mode,mapId:data.missionId.endsWith('-islands')?'islands':'canyon'},self?.aircraft||'f16'):missionOf(data.missionId);startMission(mission,{cooperative:true,role:data.mode==='crew'?data.role:null,startData:data});},
  onLobby(){stopGunnerFire();closeDialogs();sim=null;activeStart=null;paused=remotePaused=false;crewRole=null;spectatorView=null;syncCrewUI();updateRoom();showScreen('squadron');},
  onWorld(snapshot){
    if(!coop||team.isHost||!sim)return;
    if(isCrewFlight())presentation.capture(sim);
    sim.applySnapshot(snapshot);lastCrewSnapshot=performance.now();syncLifeState();
    const was=remotePaused;remotePaused=!!snapshot.teamPaused;
    if(remotePaused!==was){setFlightInputs(!paused&&!remotePaused);audio.setActive(screen==='flight'&&!paused&&!remotePaused);toast(remotePaused?'Flight lead paused the sortie.':'Flight lead resumed.',remotePaused?5000:3400);}
  },
  onCrewInput(data){if(isCrewFlight()&&team.isHost&&sim&&(data.reset||(!paused&&!remotePaused)))sim.applyCrewInput(data.input,data.playerId,{reset:!!data.reset});},
  onCrewAction(data){if(isSharedCrew()&&team.isHost&&sim&&!paused&&!remotePaused)sim.applyCrewAction(data.action,data.playerId);},
  onAction(data){if(!coop||!team.isHost||!sim)return;sim.applyRemoteAction?.(data.action,{...data.player,id:data.playerId,playerId:data.playerId},data);if(['respawn','crash','bailout'].includes(typeof data.action==='string'?data.action:data.action?.name))team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});},
  onEnd(message){
    if(!coop)return;const crew=isCrewFlight(),arena=isArenaFlight();stopGunnerFire();coop=false;remotePaused=false;crewRole=null;
    if(crew||arena||sim?.participants?.size){closeDialogs();sim=null;activeStart=null;paused=false;syncCrewUI();updateRoom();showScreen('squadron');}
    else if(screen==='flight'){closeDialogs();sim.worldAuthority=true;paused=true;setFlightInputs(false);audio.setActive(false);$('pause-note').textContent=(message||'The squadron sortie ended.')+' You can continue solo or restart the sortie.';if(!$('pause-dialog').open)$('pause-dialog').showModal();}
    else updateRoom();toast(message||'Squadron closed.',5000);
  }
});

function setConnectBusy(busy){$('create-room').disabled=busy;$('join-room').disabled=busy;}
function roomConfig(){const config=normalizeArenaConfig({mode:$('room-mode').value||'dogfight',mapId:$('room-map').value||'canyon',durationSeconds:Number($('room-duration').value)||600,lives:Number($('room-lives').value)||3});return config.mode==='crew'?{...config,crewAircraft:lobbyCrewAircraft,pilotMode:lobbyPilotMode,...lobbyCrewOptions}:config;}
function roomMissionId(config=roomConfig()){return config.mode==='crew'?config.crewAircraft?crewMissionId(config.crewAircraft):'gunship-nightwatch':usesRoomMap(config.mode)?roomMapMissionId(config):$('room-mission').value;}
function roomMission(config=roomConfig()){return config.mode==='crew'&&config.crewAircraft?createCrewMission(config.crewAircraft,config.pilotMode,config):usesRoomMap(config.mode)?createArenaMission(config,lobbyAircraft):missionOf(roomMissionId(config));}
function syncRoomConfiguration(){
  if(team.code&&team.config){const c=team.config;$('room-mode').value=team.mode||c.mode;$('room-map').value=c.mapId;$('room-duration').value=String(c.durationSeconds);$('room-lives').value=String(c.lives);if(team.mode==='squadron')$('room-mission').value=team.missionId;if(c.crewAircraft){lobbyCrewAircraft=c.crewAircraft;lobbyPilotMode=c.pilotMode;lobbyCrewOptions=normalizeCrewOptions(c);}}
  else if(team.code&&team.mode==='crew')$('room-mode').value='crew';
  const editable=!team.code||team.isHost&&team.roomState==='lobby';
  for(const id of ['room-mode','room-map','room-duration','room-lives','room-mission'])$(id).disabled=!editable;
  for(const id of ['room-crew-aircraft','room-crew-pilot','room-crew-difficulty','room-crew-style'])$(id).disabled=!editable;
  const loadoutEditable=!team.code||team.roomState==='lobby';
  $('room-aircraft').disabled=$('room-start').disabled=$('room-payload').disabled=$('room-systems-loadout').disabled=!loadoutEditable;
  $('room-aircraft').value=lobbyAircraft;$('room-start').value=lobbyStart;
  $('room-crew-aircraft').value=lobbyCrewAircraft;$('room-crew-pilot').value=lobbyPilotMode;
  $('room-crew-difficulty').value=lobbyCrewOptions.crewDifficulty;$('room-crew-style').value=lobbyCrewOptions.pilotStyle;
  $('room-crew-seat').disabled=!loadoutEditable;
  $('room-config-note').textContent=team.code&&team.roomState!=='lobby'?'Your flight lead can regroup everyone in this room to change aircraft and stations.':$('room-mode').value==='crew'?'The flight lead chooses the shared aircraft and pilot. Each person chooses an available station.':team.code&&!team.isHost?'Your flight lead sets the flight plan. Choose your aircraft below.':'The flight lead sets the mission. Everyone chooses their own aircraft.';
  previewRoomMission();
}
function updateRoom(roster=team.roster||[]){
  const joined=!!team.code;$('squadron-connect').hidden=joined;$('squadron-room').hidden=!joined;syncRoomConfiguration();if(!joined)return;
  const crew=team.mode==='crew',dogfight=isDogfightMode(team.mode),paired=team.mode==='team-dogfight',mission=roomMission(team.config||roomConfig());
  const profile=crew?getCrewAircraft(team.config?.crewAircraft):null;
  const minimum=profile?1:requiresFourPilots(team.mode)?4:2;
  $('room-code-display').textContent=team.code;
  const ownSeat=profile?getCrewSeat(profile.id,roster.find(p=>p.id===team.id)?.seat):null;
  $('room-role').textContent=profile?`Your station: ${ownSeat?.label||'Choose a station'}. ${team.isHost?'You are flight lead and can launch when everyone is ready.':'Mark yourself ready when your station is chosen.'}`:crew?(team.isHost?'You are the pilot. Invite one gunner, then launch when they are ready.':'You are the gunner. Mark yourself ready to board the shared AC-130.'):(team.isHost?'You are flight lead. Each pilot chooses an aircraft and starting point. Launch when everyone is ready.':'Choose your aircraft and starting point, then mark yourself ready.');
  const crewCapacity=profile?Math.min(profile.maxPlayers,availableCrewSeats(profile,team.config.pilotMode).length):2;
  const rules=profile?`${profile.name} · up to ${crewCapacity} ${crewCapacity===1?'player':'players'}. ${team.config.pilotMode==='ai'?'AI pilot flies the route.':'A player must occupy the pilot seat.'} Stations are reserved before launch; empty stations stay unmanned.`:crew?'Two crew · one AC-130. Pilot keeps targets on the left. Gunner switches stations, aims and fires.':dogfight?`${(team.config?.durationSeconds||600)/60}-minute round · unlimited respawns. ${paired?'Blue vs. Red, two pilots per team. Friendly fire is off.':'Every pilot for themselves.'}`:team.mode==='freeflight'?'Untimed flight together. Terrain and your own blast can still damage your aircraft. Unlimited replacements.':`${team.config?.lives||3} lives per pilot. When your lives run out, watch a wingmate continue the mission.`;
  const waiting=minimum===4?` ${roster.filter(p=>p.connected!==false).length}/4 pilots connected.`:'';
  setMarkup('room-brief',`<strong>${escapeHTML(mission.title)}</strong><p>${escapeHTML(rules+waiting)}</p>${profile?crewOccupancyMarkup(profile.id,roster,team.config.pilotMode):''}`);
  setMarkup('roster',roster.map((p,i)=>{
    const self=p.id===team.id;
    const choose=paired&&team.isHost&&team.roomState==='lobby'&&!self&&p.team==='red'&&p.connected!==false;
    const wingmate=choose?`<button type="button" class="text-button wingmate-button" data-wingmate="${escapeHTML(p.id)}" aria-label="Choose ${escapeHTML(p.name||'Pilot')} as wingmate">Make wingmate</button>`:'';
    const seat=profile?escapeHTML(getCrewSeat(profile.id,p.seat)?.label||'Unassigned'):crew?(p.role==='gunner'?'GUNNER · 25 / 40 / 105 MM':'PILOT · FLIGHT CONTROLS'):escapeHTML(getAircraft(p.aircraft||mission.aircraft).name)+' · '+(p.startMode==='carrier'?'CARRIER':p.startMode==='runway'?'RUNWAY':p.startMode==='high'?'HIGH ALTITUDE':'AIRBORNE');
    const side=paired&&p.team?` · <span class="team-name" data-team="${escapeHTML(p.team)}">${escapeHTML(teamName(p.team))}</span>`:'';
    return `<div class="roster-person"><strong>${String(i+1).padStart(2,'0')} &nbsp; ${escapeHTML(p.name||'Pilot')}${self?' · YOU':''}<span class="crew-seat-label">${seat}${side}</span></strong><div class="roster-state"><small>${p.connected===false?'Reconnecting':p.ready?'✓ Ready':'Preparing'}</small>${wingmate}</div></div>`;
  }).join(''));
  $('start-room').hidden=!team.isHost;
  $('start-room').textContent=profile?'Launch shared aircraft':crew?'Launch AC-130 crew →':paired?'Start 2v2 dogfight →':dogfight?'Start dogfight →':team.mode==='coop'?'Launch co-op operation →':team.mode==='freeflight'?'Open the sky →':'Launch squadron →';
  $('start-room').disabled=roster.length<minimum||roster.some(p=>!p.ready||p.connected===false)||!!(profile&&team.config.pilotMode==='human'&&!roster.some(p=>p.seat==='pilot'&&p.connected!==false));
  $('ready-room').hidden=team.isHost;$('ready-room').disabled=team.roomState!=='lobby';$('ready-room').textContent=ready?'✓ Ready · tap to stand down':crew?'Ready at my station':'Ready to fly';
  if(isCrewFlight())updateCrewHUD();
}
function previewRoomMission(){
  const c=roomConfig(),crew=c.mode==='crew',dogfight=isDogfightMode(c.mode),mission=roomMission(c),a=getAircraft($('room-aircraft').value||lobbyAircraft);
  $('room-map-field').hidden=!usesRoomMap(c.mode);$('room-duration-field').hidden=!dogfight;$('room-lives-field').hidden=!['squadron','coop'].includes(c.mode);$('room-mission-field').hidden=c.mode!=='squadron';$('room-loadout').hidden=crew;$('room-crew-note').hidden=!crew;
  $('room-crew-config').hidden=!crew;
  if(crew){
    const profile=getCrewAircraft(lobbyCrewAircraft),seats=availableCrewSeats(profile,lobbyPilotMode);
    if(!team.code&&!seats.some(seat=>seat.id===lobbyCrewSeat))lobbyCrewSeat=seats[0]?.id||'';
    setMarkup('room-crew-seat',crewSeatOptions(profile,lobbyCrewSeat,team.code?team.roster:[],team.id,lobbyPilotMode));$('room-crew-seat').value=lobbyCrewSeat;
    setText('room-crew-seat-note',crewSeatDescription(lobbyCrewAircraft,lobbyCrewSeat));
    setText('room-crew-difficulty-note',CREW_DIFFICULTIES[c.crewDifficulty].description);setMarkup('room-crew-style-tradeoffs',crewPilotStyleMarkup(c.pilotStyle));
  }
  const preview=crew?mission.description:dogfight?(c.mapId==='canyon'?'Deep ravines and steep ridges break radar tracks and block incoming missiles.':'Open water, mountainous islands and a carrier. Room for fast turns and long pursuits.'):c.mode==='freeflight'?'Untimed flight without damage from other pilots.':mission.description;
  $('room-mission-preview').textContent=preview+(c.mode==='team-dogfight'?' Invite three other pilots for two teams of two.':c.mode==='coop'?' Invite three other pilots to take on the operation together.':'');
  $('room-aircraft-note').textContent=aircraftLoadoutNote(a,c.mode,mission);
  lobbyPayload=refreshPayloadChoice('room',a.id,lobbyPayload,{nuclearOnly:mission.kind==='nuclear',minimumAltitude:mission.goal?.type==='decision'?mission.goal.minimumAltitude||0:0});
  lobbyLoadout=refreshLoadoutChoice('room',a,lobbyLoadout,!crew);
  updateCarrierWarning('room-carrier-warning',a,$('room-start').value==='carrier',mission);
}
function updateCarrierWarning(id,aircraft,visible,mission=null){
  const el=$(id);el.hidden=!visible;if(!visible)return;const carrier=mission?prepareMissionStarts(mission,[{startMode:'carrier'}]).runways.find(r=>r.carrier):undefined;const risk=carrierCompatibility(aircraft,carrier);el.dataset.risk=risk.level;el.textContent=risk.label+'. '+risk.warning;
}
function submitRoomConfiguration(){
  previewRoomMission();if(!team.code||!team.isHost)return;const c=roomConfig();team.configure({...c,missionId:roomMissionId(c)});
}
function setScoreboard(open){
  scoreboardOpen=!!open&&screen==='flight'&&coop&&!isCrewFlight();$('scoreboard-panel').hidden=!scoreboardOpen;$('scoreboard-button').setAttribute('aria-expanded',String(scoreboardOpen));
  if(scoreboardOpen){setCameraPanel(false);controls.clear();updateMultiplayerHUD();}setFlightInputs(screen==='flight'&&!paused&&!remotePaused);
}
function syncLifeState(){
  if(!sim||!coop||isCrewFlight())return;
  const life=sim.player.lifeId||1;
  if(life!==lastLifeId){lastLifeId=life;controls.clear();controls.setThrottle(sim.player.throttle||0);presentation.reset(sim);spectatedId=spectatorView=null;lastCrashNotice=0;}
}
function spectatorPose(remote=[]){
  if(!isSpectating()){spectatorView=null;return null;}
  const person=chooseSpectator(participantList(),team.id,spectatedId);spectatedId=person?.id||null;
  spectatorView=person?{...(remote.find(p=>p.id===person.id)||person.pose||person.spawn),id:person.id,aircraft:person.aircraft,health:person.health,alive:true}:null;
  return spectatorView;
}
function cycleSpectator(step){const person=chooseSpectator(participantList(),team.id,spectatedId,step);spectatedId=person?.id||null;spectatorPose(team.samplePlayers());updateMultiplayerHUD();}
function updateMultiplayerHUD(){
  const active=coop&&!isCrewFlight(),dead=active&&isSpectating(),self=sim?.localParticipant;
  $('flight-screen').dataset.multiplayer=String(active);$('flight-screen').classList.toggle('spectating',dead);
  if(sim)setText('flight-aircraft',(dead&&spectatorView?getAircraft(spectatorView.aircraft).name+' · SPECTATING':currentAircraft().name).toUpperCase());
  $('scoreboard-button').hidden=!active;$('round-readout').hidden=!active;$('spectator-panel').hidden=!dead;
  if(!active){$('scoreboard-panel').hidden=true;return;}
  const pilots=participantList(),dogfight=isDogfightMode(team.mode),paired=team.mode==='team-dogfight';
  const standings=paired?teamDogfightStandings(pilots):null;
  setText('round-mode',paired?`${teamName(self?.team).toUpperCase()} · 2V2`:dogfight?'DOGFIGHT':team.mode==='freeflight'?'FREE FLIGHT':'LIVES');
  setText('round-clock',dogfight?formatRoundTime(sim.round?.remaining??team.config?.durationSeconds??600):team.mode==='freeflight'?'OPEN SKY':String(self?.livesRemaining??team.config?.lives??3));
  setText('round-personal-score',paired?teamScoreLine(standings):number(self?.kills)+' K / '+number(self?.deaths)+' D');
  $('round-readout').dataset.ending=String(dogfight&&(sim.round?.remaining??Infinity)<=60);
  if(scoreboardOpen){setText('scoreboard-title',dogfight?'Live standings':'Squadron log');setMarkup('scoreboard-table',scoreboardMarkup(pilots,team.id));setText('scoreboard-note',scoreboardNote());}
  if(dead){
    const available=self?.livesRemaining===null||(self?.livesRemaining||0)>0,wait=Math.max(0,(self?.respawnAt||0)-sim.time),confirmed=self?.alive===false;
    const person=pilots.find(p=>p.id===spectatedId),watchable=spectatorCandidates(pilots,team.id);
    setText('spectator-status',sim.bailoutStatus?.phase==='landed'?'PILOT RECOVERED':available?'AIRCRAFT LOST':'NO LIVES REMAINING');setText('spectator-title',available?'Take another flight.':'Stay with your squadron.');
    setText('spectator-note',!confirmed?'Confirming your aircraft loss with the flight lead…':available?self?.livesRemaining===null?'Your score stays with you. Choose when to return in a fresh aircraft.':`${self.livesRemaining} ${self.livesRemaining===1?'life':'lives'} remaining. Your squadron keeps flying while you regroup.`:'Your wingmates can finish the mission. Watch any surviving pilot; the shared world keeps running.');
    setText('spectator-name',person?.name||'Waiting for a pilot');setText('spectator-aircraft',person?getAircraft(person.aircraft).name:'No surviving aircraft in view');
    $('spectate-previous').disabled=$('spectate-next').disabled=watchable.length<2;
    $('respawn-button').hidden=!available;$('respawn-button').disabled=!confirmed||wait>0||sim.status!=='flying';
    setText('respawn-button',!confirmed?'Awaiting flight lead':wait>0?'Fresh aircraft in '+Math.ceil(wait)+'s':'Return to the sky →');
  }
}
function scoreboardNote(){
  if(team.mode==='team-dogfight')return 'Team score counts enemy aircraft downed. A tie on kills ends in a draw.';
  if(['squadron','coop'].includes(team.mode))return 'Hostile aircraft count toward individual kills. Destroying ground objectives advances the shared mission.';
  return 'Ranked by kills, then fewer deaths. K/D is kills ÷ deaths. A dash means no deaths yet.';
}
function teamScoreLine(standings){return standings.teams.map(side=>`${side.name} ${side.kills}`).join(' · ');}
function respawnLocal(){
  if(!isSpectating()||!sim||sim.status!=='flying')return;
  if(team.isHost){sim.requestRespawn(team.id);syncLifeState();team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});}
  else team.sendAction({name:'respawn',lifeId:sim.player.lifeId});
  updateMultiplayerHUD();
}


function renderCampaign(){
  const groups=[['all','ALL SORTIES'],['early','1917–18'],['ww2','1938–44'],['jets','1972–82'],['modern','1991+']];
  $('era-filters').innerHTML=groups.map(([id,label])=>`<button class="${eraFilter===id?'active':''}" data-era="${id}" aria-pressed="${eraFilter===id}">${label}</button>`).join('');
  const group=m=>m.number<=5?'early':m.number<=10?'ww2':m.number<=13?'jets':'modern';
  const list=MISSIONS.filter(m=>eraFilter==='all'||group(m)===eraFilter);
  $('mission-list').innerHTML=list.map(m=>`<button class="mission-card ${m.id===selectedMission.id?'selected':''}" data-mission="${escapeHTML(m.id)}" aria-pressed="${m.id===selectedMission.id}"><span class="num">${String(m.number).padStart(2,'0')}</span><span><strong>${escapeHTML(m.title)}</strong><small>${escapeHTML(m.year)} / ${escapeHTML(aircraftOf(m).shortName||aircraftOf(m).name)}</small></span><span class="mission-state">${progress.completed[m.id]?'✓':'→'}</span></button>`).join('');
  renderBrief();
}
function renderBrief(){const m=selectedMission,a=aircraftOf(m),completed=progress.completed[m.id];$('mission-detail').innerHTML=`<span class="mission-date">SORTIE ${String(m.number).padStart(2,'0')} / ${escapeHTML(m.year)} · ${escapeHTML(m.location)}</span><h2>${escapeHTML(m.title)}</h2><p class="mission-deck">${escapeHTML(m.description)}</p><div class="mission-specs"><span><small>YOUR AIRCRAFT</small>${escapeHTML(a.name)}</span><span><small>FLIGHT TIME</small>${escapeHTML(m.duration||'3–6 minutes')}</span></div><p class="eyebrow">FLIGHT ORDERS</p><ol class="brief-objectives">${(Array.isArray(m.briefing)?m.briefing:[m.briefing||m.description]).map(t=>`<li>${escapeHTML(t)}</li>`).join('')}</ol><p class="mission-lesson">${escapeHTML(m.lesson||a.summary)}</p>${m.kind==='nuclear'?`<div class="payload-config"><label>B-2 payload<select id="campaign-payload">${payloadOptions(true)}</select></label><p id="campaign-payload-note" class="small-note payload-note">${escapeHTML(payloadNote(campaignPayload,m.goal?.minimumAltitude||0))}</p></div>`:''}<button id="launch-mission" class="primary wide">${completed?'Fly this sortie again':'Take the controls'} <span>→</span></button><p class="small-note">${completed?'✓ Logged in your campaign.':'Progress saves on this device.'} ${escapeHTML(settings.assist==='assisted'?'Assisted flight is on. You can change it in Setup.':settings.assist==='expert'?'Expert handling is on.':'Standard handling is on.')}</p><details class="historical-note"><summary>From the historical logbook</summary><p>${escapeHTML(m.historicalNote||'Historical aircraft and settings, with compressed distances and simplified game systems.')}</p>${(m.sources||[]).map((u,i)=>`<a href="${escapeHTML(u)}" target="_blank" rel="noopener noreferrer">Source ${i+1} →</a>`).join('')}<p>Flight performance, weapons and radar are simplified game systems.</p></details>`;if(m.kind==='nuclear'){const select=$('campaign-payload');select.value=campaignPayload;select.onchange=()=>{campaignPayload=select.value;setText('campaign-payload-note',payloadNote(campaignPayload,m.goal?.minimumAltitude||0));};}$('launch-mission').onclick=()=>startMission(m.kind==='nuclear'?{...structuredClone(m),payload:campaignPayload}:m);}
function openCampaign(mission){if(mission)selectedMission=mission;eraFilter='all';renderCampaign();showScreen('campaign');}
function recordFlightResult(outcome){
  if(flightRecordResult||!sim||coop||!flightRunId||sim.status==='flying'&&sim.time<10)return flightRecordResult;
  const result=outcome||(['success','failed'].includes(sim.status)?sim.status:'ended');
  const report=buildSortieReport(sim,{runId:flightRunId,outcome:result,settings:initialFlightSettings||settings,recordEligible:flightRecordEligible});
  if(!report)return null;
  flightRecordResult=recordSortie(flightLog,report);flightLog=flightRecordResult.logbook;
  if(flightRecordResult.added){flightLogSaved=saveLogbook(flightLog);if(!flightLogSaved)toast('Flight recorded for this tab. Browser storage is unavailable.',6500);}
  return flightRecordResult;
}
function renderOperations(){
  const group=operationGroup(selectedOperation),flights=OPERATIONS.filter(m=>operationGroup(m)===group);
  setMarkup('operation-list',operationListMarkup(flights,selectedOperation.id,flightLog,settings));
  setText('operation-count',flights.length+' AVAILABLE');
  $$('[data-operation-group]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.operationGroup===group)));
  setMarkup('operation-brief',operationBriefMarkup(selectedOperation,settings,operationRecord(flightLog,selectedOperation,settings))+crisisBriefMarkup(selectedOperation)+theaterBriefMarkup(selectedOperation));
  refreshLoadoutChoice('operation',aircraftOf(selectedOperation),settings.loadout,!!(selectedOperation.theater||selectedOperation.bossEncounter||selectedOperation.crisis));
  setText('launch-operation','Fly '+selectedOperation.title+' →');
}
function openOperations(){closeDialogs();renderOperations();showScreen('operations');}
function openFlightLog(){
  closeDialogs();setMarkup('flight-log-content',flightLogMarkup(flightLog));
  setText('flight-log-storage',flightLogSaved?'Saved in this browser. Campaign progress is kept separately.':'Browser storage is unavailable. This history is available for the current tab.');
  showScreen('logbook');
}
function renderFree(){const list=Object.values(AIRCRAFT);$('aircraft-list').innerHTML=list.map(a=>`<button class="aircraft-card ${a.id===selectedAircraft.id?'selected':''}" data-aircraft="${escapeHTML(a.id)}" aria-pressed="${a.id===selectedAircraft.id}"><small>${escapeHTML(a.era||a.role||'FLIGHT COLLECTION')}</small><strong>${escapeHTML(a.name)}</strong><span>${escapeHTML(a.role||a.summary?.split('.')[0]||'Aircraft')}</span></button>`).join('');$('free-aircraft-name').textContent=selectedAircraft.name;$('free-aircraft-summary').textContent=selectedAircraft.summary||'Get familiar with the aircraft, and bring it home.';refreshPayloadChoice('free',selectedAircraft.id,$('free-payload').value);refreshLoadoutChoice('free',selectedAircraft,settings.loadout);updateCarrierWarning('free-carrier-warning',selectedAircraft,$('free-start').value==='carrier',$('free-start').value==='carrier'?buildFreeMission():null);}
function buildFreeMission(){
  const a=selectedAircraft,base=MISSIONS.find(m=>m.aircraft===a.id)||MISSIONS[0],startMode=$('free-start').value,landscape=$('free-biome').value,region=THEATER_REGIONS[landscape.replace('region:','')],biome=landscape.startsWith('region:')&&region?region.biome:landscape,w=$('free-weather').value;
  let m=biome==='canyon'?createArenaMission({mode:'freeflight',mapId:'canyon'},a.id):{...structuredClone(base),id:'freeflight',number:0,title:'Open Sky',year:'FREE FLIGHT',location:'Your own horizon',aircraft:a.id,kind:'free',biome,description:'Get to know your aircraft. Fly anywhere, then return to the runway when you feel ready.',briefing:['Explore the landscape.','Practise takeoff, turns and landings.'],lesson:'No timer. No enemies. Just your aircraft.',enemies:[],targets:[],waypoints:[],goal:{},runways:[{x:0,z:0,y:4,length:1600,width:90,heading:0,label:'HOME',carrier:false}],start:{x:0,y:450,z:-1700,heading:0,speed:a.cruise,airborne:true}};
  if(landscape.startsWith('region:')&&region){m.regionId=region.id;m.title=region.label;m.location=region.label;m.runways[0].y=Math.max(4,terrainHeight(0,0,{...m,runways:[]}));}
  if(a.passenger)m.runways=m.runways.map(runway=>runway.carrier?runway:{...runway,airport:true,airfieldType:'airport',y:biome==='mountains'?Math.max(runway.y,terrainHeight(runway.x,runway.z,{...m,runways:[]})):runway.y,length:Math.max(3200,runway.length),width:Math.max(140,runway.width),label:biome==='canyon'?'Razorback Airport':'Home Airport'});
  m.weather={wind:{x:w==='cloudy'?9:2,z:0},cloudBase:w==='cloudy'?480:biome==='canyon'?2800:1400,cloudTop:w==='cloudy'?1100:biome==='canyon'?3800:1900,fog:w==='cloudy'?.00022:.000045,timeOfDay:w==='night'?'night':w==='sunset'?'dusk':'day'};
  m=prepareMissionStarts(m,[{startMode}]);m.start=spawnForPlayer(m,a.id,0,startMode);m.start.cold=startMode==='runway';m.loadout=$('free-systems-loadout').value||'balanced';m.payload=normalizePayload(a.id,$('free-payload').value);return m;
}

function renderCrewSetup(){
  const profile=getCrewAircraft(soloCrewAircraft),mission=createCrewMission(profile.id,'ai',settings),seats=availableCrewSeats(profile,'ai');
  if(!seats.some(seat=>seat.id===soloCrewSeat))soloCrewSeat=seats[0].id;
  setMarkup('crew-aircraft-list',crewAircraftCards(soloCrewAircraft));setText('crew-aircraft-name',profile.name);
  setText('crew-sortie-description',mission.description);setMarkup('crew-solo-seat',crewSeatOptions(profile,soloCrewSeat,[],'local','ai'));
  $('crew-solo-seat').value=soloCrewSeat;setText('crew-solo-seat-note',crewSeatDescription(soloCrewAircraft,soloCrewSeat));setMarkup('crew-station-list',crewStationList(profile));
  setMarkup('crew-difficulty',crewDifficultyOptions(settings.crewDifficulty));$('crew-difficulty').value=settings.crewDifficulty;
  setMarkup('crew-pilot-style',crewPilotStyleOptions(settings.pilotStyle));$('crew-pilot-style').value=settings.pilotStyle;
  setText('crew-difficulty-note',CREW_DIFFICULTIES[settings.crewDifficulty].description);setMarkup('crew-style-tradeoffs',crewPilotStyleMarkup(settings.pilotStyle));
  setText('crew-duration',mission.duration);setMarkup('crew-mission-plan',crewPlanMarkup(mission));updateCrewDutyBrief();
}
function updateCrewDutyBrief(){
  const duty=crewDutyFor(soloCrewAircraft,[soloCrewSeat],settings.crewDifficulty);
  setText('crew-duty-title',duty.label||duty.taskLabel||'Your crew assignment');
  setText('crew-duty-note',duty.description||'Complete the tasks for your occupied station, then bring the aircraft through the withdrawal gate. Empty stations stay unmanned.');
}
function openCrewSetup(){closeDialogs();renderCrewSetup();showScreen('crew');}
function launchSoloCrew(){
  const profile=getCrewAircraft(soloCrewAircraft),seat=getCrewSeat(soloCrewAircraft,soloCrewSeat);
  if(!profile||!seat||seat.role==='pilot')return;
  const players=[{id:'local',name:'You',seat:seat.id,role:seat.role,aircraft:profile.id,isHost:true,ready:true,connected:true}];
  startMission(createCrewMission(profile.id,'ai',settings),{role:seat.role,startData:{mode:'crew',missionId:profile.missionId,hostId:'local',players,seat:seat.id,config:{mode:'crew',crewAircraft:profile.id,pilotMode:'ai',...normalizeCrewOptions(settings)}}});
}

function startMission(m,{cooperative=false,role=null,startData=null}={}){
  recordFlightResult();
  if(!cooperative){coop=false;team.leave();}
  const players=startData?.players||team.roster||[],self=players.find(p=>p.id===(cooperative?team.id:'local')),shared=m.kind==='crew';
  if(shared)m=createCrewMission(m.aircraft,startData?.config?.pilotMode||m.crewPilotMode||'ai',startData?.config||m);
  if(cooperative&&m.kind!=='gunship'&&!shared){m=prepareMissionStarts(m,players);m.aircraft=self?.aircraft||m.aircraft;m.payload=self?.payload||m.payload;m.loadout=self?.loadout||'balanced';}
  audio.unlock();closeDialogs();coop=cooperative;activeStart=cooperative||shared?startData:null;localCrewSeat=shared?self?.seat||startData?.seat:null;crewRole=shared?(self?.role||getCrewSeat(m.aircraft,localCrewSeat)?.role||role):cooperative&&m.kind==='gunship'?(role||team.role):null;paused=remotePaused=false;endHandled=false;hintDismissed=false;crewShotsSeen={};seenEvents.clear();lastStatus='flying';flightClock.reset();lastWorld=0;scoreboardOpen=false;spectatedId=spectatorView=null;lastCrashNotice=0;
  sim=new FlightSimulation(m,{...settings,playerId:cooperative?team.id:'local'});
  flightRunId=globalThis.crypto?.randomUUID?.()||'flight-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);flightRecordResult=null;initialFlightSettings={...settings};flightRecordEligible=true;
  sim.player.id=cooperative?team.id:'local';sim.worldAuthority=!cooperative||team.isHost;
  if(shared)sim.configureCrew({players,playerId:cooperative?team.id:'local',hostId:startData?.hostId||(cooperative?team.hostId:'local'),pilotMode:startData?.config?.pilotMode||'ai'});
  else if(coop&&!isCrewFlight()&&startData)sim.configureMultiplayer({...startData,players,playerId:team.id,hostId:startData.hostId||team.hostId});
  else if(coop&&!isCrewFlight()){const slot=Math.max(0,players.findIndex(p=>p.id===team.id));if(sim.player.onGround){sim.player.x+=(slot%2?1:-1)*Math.ceil(slot/2)*8;sim.player.z+=slot*14;}else{sim.player.x+=(slot%2?1:-1)*slot*23;sim.player.z-=slot*36;}}
  m=sim.mission;lastLifeId=sim.player.lifeId||1;destructionAt=debriefAt=null;combatFeedback.reset(sim);paintCombatFeedback(null);nuclearFeedback.reset(sim);nuclearOverlay.paint(null);
  presentation.reset(sim);renderView=presentation.sample(1);markerBoundsDirty=true;lastCrewSnapshot=performance.now();gunnerControls.configure({seats:shared&&isGunner()?[localCrewSeat]:GUNSHIP_STATIONS.map(station=>station.id),seat:shared&&isGunner()?localCrewSeat:'25mm'});gunnerControls.reset();syncCrewUI();refreshKeyboardHints();
  if(isCrewFlight())sim.targetId=sim.targets.find(t=>t.health>0&&!t.friendly)?.id||null;
  renderer.loadMission(m,currentAircraft());controls.settings=settings;controls.setThrottle(sim.player.throttle||0);cameraInput.cancel();
  $('flight-mission-number').textContent=m.passengerRoute?.flightNumber|| (m.operation?'OPS':isCrewFlight()?'CREW':coop&&isDogfightMode(team.mode)?'VS':coop&&team.mode==='coop'?'CO-OP':m.number?String(m.number).padStart(2,'0')+' / '+MISSIONS.length:'FREE');$('flight-title').textContent=m.title.toUpperCase();$('flight-aircraft').textContent=currentAircraft().name.toUpperCase();$('radio-caption').hidden=true;$('flight-warning').hidden=true;$('flight-network').hidden=!coop;
  if(m.number){progress.lastMission=m.id;saveProgress(progress);}
  showScreen('flight');updateHUD();
  if(coop&&team.isHost)team.sendWorld({...sim.getSnapshot(),teamPaused:false});
  lastFrame=lastRoundFrame=performance.now();lastFlightGraphics=null;resetFrameSample();
  if(window.matchMedia('(pointer:coarse)').matches&&innerHeight>innerWidth)toast('Portrait works. Turn sideways for a wider view.',4000);
}

function handleAction(name){
  if(isGunner()){if(name==='target')selectCrewTarget();return;}
  if(name==='centerView'){cameraInput.cancel();return;}
  if(name==='camera'){if(isDescending())return;chooseCamera(settings.camera==='chase'?'cockpit':settings.camera==='cockpit'?'cinematic':'chase');toast(`${CAMERA_MODES[settings.camera]} view`);return;}
  if(!sim||isSpectating()||scoreboardOpen||paused||remotePaused||(coop&&(!team.connected||team.paused||(!team.isHost&&team.hostStale))))return;
  if(isSharedCrew()){submitCrewAction(name);updateHUD();return;}
  if(coop&&!team.isHost&&sim.mission.kind==='nuclear'&&['payload','abort'].includes(name)){toast('The flight lead makes the final decision for the squadron.');return;}
  audio.unlock();const weapon=['missile','payload','countermeasure','flare','chaff','ecm'].includes(name);
  if(name==='bailout'&&coop&&!team.isHost){
    const state=sim.bailoutStatus;
    if(state?.canBail)team.sendAction({name:'bailout',lifeId:sim.player.lifeId});
    else toast(state?.reason||'Bailout is available after critical damage.');
    return;
  }
  if(coop&&!team.isHost&&weapon){const targetId=sim.targetId;const result=sim.action(name);if(result)team.sendAction({name,targetId});if(result?.message)toast(result.message);}
  else {const result=sim.action(name);if(result?.message)toast(result.message);}
  if(name==='startup'){audio.cue('click');if(sim.player.engine){controls.setThrottle(Math.max(controls.throttleValue,.12));if(isTouchLayout()){setAircraftTray(true);toast('Engine running. Tap BRAKE to release the wheels, then add thrust.',5500);}else toast('Engine running. Release the brake, then add throttle.');}}
  if(name==='hover')controls.setThrottle(sim.player.throttle);
  if(name==='level')toast('Level recovery engaged.');if(['countermeasure','flare','chaff','ecm'].includes(name))audio.cue('missile');updateHUD();
}
function pauseFlight(){
  if(screen!=='flight'||!sim)return;setScoreboard(false);stopGunnerFire(true);paused=true;setAircraftTray(false);setCameraPanel(false);setFlightInputs(false);audio.setActive(false);
  $('pause-note').textContent=isArenaFlight()?'The round keeps running while this menu is open. Your aircraft continues on its current course.':isSpectating()?'Your squadron keeps flying while you spectate or change settings.':isCrewFlight()?(sim.worldAuthority?'The shared aircraft and mission are paused for the whole crew.':crewRole==='pilot'?'Your flight controls are released. AI holds the aircraft while this menu is open.':'Your station is safe. The shared aircraft continues flying.'):coop?(team.isHost?'The squadron mission is paused while you are here.':'Your aircraft is holding. The squadron mission continues.'):'Your flight is paused.';
  $('pause-restart').textContent=coop?(team.isHost?'Restart with squadron':'Return to squadron room'):'Restart sortie';
  $('pause-restart').hidden=coop&&!team.isHost&&!isCrewFlight()&&sim.status==='flying';$('pause-room').hidden=!coop||!team.isHost;$('pause-checkpoint').hidden=coop||!sim.canRestoreCheckpoint;
  updateCrewCommands();
  if(!$('pause-dialog').open)$('pause-dialog').showModal();if(coop&&team.isHost)team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});
}
function resumeFlight(){if($('pause-dialog').open)$('pause-dialog').close();paused=false;setFlightInputs(screen==='flight'&&!remotePaused);audio.unlock();audio.setActive(screen==='flight'&&!remotePaused);lastFrame=performance.now();flightClock.reset();if(sim)presentation.reset(sim);}
function updateCrewCommands(){
  const shared=isSharedCrew();$('crew-command-panel').hidden=!shared;if(!shared)return;
  const crew=sim.crew,editable=!!sim.worldAuthority&&(!coop||team.isHost)&&sim.status==='flying';
  setMarkup('crew-pause-progress',crewSortieStatusMarkup(crew));setText('crew-pause-difficulty',`${CREW_DIFFICULTIES[crew.difficulty]?.label||'Standard'} difficulty · fixed for this sortie`);
  setMarkup('crew-flight-style',crewPilotStyleOptions(crew.pilotStyle));$('crew-flight-style').value=crew.pilotStyle;$('crew-flight-style').disabled=!editable;
  setMarkup('crew-flight-style-tradeoffs',crewPilotStyleMarkup(crew.pilotStyle));
  setText('crew-command-note',!editable?'The flight lead controls the shared AI pilot and withdrawal.':crew.pilotMode==='human'?'Used when the AI holds for your human pilot. Live pilot inputs always take priority.':'Changes apply to this sortie when you resume. Your saved briefing choice stays the same.');
  $('crew-withdraw').disabled=!editable||crew.sortie?.flightMode==='egress';
  setText('crew-withdraw',crew.sortie?.flightMode==='egress'?'Returning through withdrawal gate':'Withdraw from mission');
}


const startupCopy=[['Fuel on.','Open the fuel valve so the engine has something to run on.','Open fuel valve'],['Ignition ready.','Switch on the magnetos. They provide the spark.','Switch on magnetos'],['A little encouragement.','Prime the engine before turning the propeller.','Prime the engine'],['Bring it to life.','Turn the propeller. Listen as the engine catches.','Start the engine']];
const jetStartupCopy=[['Fuel supply.','Open the fuel supply.','Open fuel supply'],['Electrical power.','Power the aircraft systems.','Power on'],['Ignition ready.','Enable the engine starter.','Enable starter'],['Ready for start.','Start the jet engines. Keep the brake set until departure.','Start engines']];
const passengerStartupCopy=[['Fuel supply.','Switch on the fuel pumps for both engines.','Fuel pumps on'],['Flight deck power.','Bring the aircraft systems online.','Systems on'],['Engine start ready.','Prepare both engines for start.','Prepare engines'],['Start the engines.','Start both turbofans. Keep the brake set until you are ready to depart.','Start engines']];
function updateBailoutHUD(aviation){
  const state=sim.bailoutStatus,phase=state?.phase;
  if((phase==='disabled'||phase==='descending')&&!$('camera-panel').hidden)setCameraPanel(false);
  const show=state&&['critical','disabled','descending'].includes(phase)&&!isSpectating();
  $('bailout-panel').hidden=!show;
  if(!show){delete $('flight-screen').dataset.bailout;return;}
  $('flight-screen').dataset.bailout=$('bailout-panel').dataset.phase=phase;
  const descending=phase==='descending',disabled=phase==='disabled';
  const altitude=number(state.altitude*(aviation?3.28084:1))+(aviation?' ft':' m')+' AGL';
  const timer=disabled?`${Math.max(0,state.seconds).toFixed(1)} s to get clear` : '';
  const detail=descending?altitude:!state.canBail?[timer,state.reason||'Bailout unavailable'].filter(Boolean).join(' · '):timer||'You can still fly or bail out.';
  setText('bailout-title',descending?'Parachute deployed':disabled?'Aircraft disabled':'Airframe critical');
  setText('bailout-detail',detail);
  $('bailout-button').hidden=descending||!state.canBail;
}
function updateHUD(){
  if(!sim||screen!=='flight')return;const p=instrumentPlayer(),m=sim.mission,a=isSpectating()&&spectatorView?getAircraft(spectatorView.aircraft):currentAircraft(),aviation=settings.units==='aviation';
  const systems=getAircraftSystemStatus(p,a),cm=systems.countermeasures,defenses=cm.maxFlares>0||cm.maxChaff>0||cm.ecm,threats=threatPicture(p,sim.projectiles||[]);
  const clearance=terrainClearance(p,m),alt=Math.max(0,clearance.agl);
  const danger=!p.onGround&&clearance.pullUp,caution=!p.onGround&&alt<Math.max(70,p.speed*.7);
  document.querySelector('.instrument.altitude').dataset.clearance=danger?'danger':caution?'caution':'clear';$('clearance-fill').style.width=clamp(alt/250*100,0,100)+'%';setText('terrain-clearance-label',danger?'TERRAIN AHEAD':isSpectating()?'WATCHED PILOT AGL':'GROUND CLEARANCE');
  setText('hud-speed',number(p.speed*(aviation?1.94384:3.6)));setText('speed-unit',aviation?'KNOTS':'KM/H');setText('hud-altitude',number(alt*(aviation?3.28084:1)));setText('altitude-unit',aviation?'FEET AGL':'METRES AGL');
  const deg=((-p.heading*180/Math.PI)%360+360)%360;setMarkup('hud-heading',String(Math.round(deg)%360).padStart(3,'0')+'<span>°</span>');setText('hud-compass',['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8]);
  const wind=typeof m.weather?.wind==='number'?m.weather.wind:Math.hypot(m.weather?.wind?.x||0,m.weather?.wind?.z||0);setText('hud-wind','WIND '+number(wind*1.944)+' KT →');
  setText('objective-text',sim.objective||'Follow your flight orders');const percent=number((sim.progress||0)*100);setText('mission-progress',m.operation?formatRoundTime(sim.time):m.kind==='free'?sim.groundService?.active?percent+'%':'FREE':percent+'%');$('objective-progress').style.width=clamp(percent,0,100)+'%';setText('objective-label',(sim.battlefield?.phaseLabel||sim.phase?String(sim.battlefield?.phaseLabel||sim.phase).replace(/_/g,' ').toUpperCase():'FLIGHT ORDERS')+(m.operation?' · ELAPSED':''));
  setMarkup('theater-readout',theaterReadoutMarkup(sim)+crisisReadoutMarkup(sim));
  $('aircraft-systems-panel').hidden=isGunner()||isDescending()||!(a.jet||a.crew||m.theater||m.bossEncounter);
  if(!$('aircraft-systems-panel').hidden)setMarkup('aircraft-systems-panel',systemsReadoutMarkup(p,a));
  setMarkup('hud-health','AIRFRAME <b>'+number(p.health/(a.health||100)*100)+'%</b>');setMarkup('hud-fuel','FUEL <b>'+number(p.fuel)+'%</b>');
  setText('hud-stores',a.passenger?sim.passengerState?number(sim.passengerState.aboard)+' ABOARD'+(sim.passengerState.delivered?' · '+number(sim.passengerState.delivered)+' ARRIVED':''):'PASSENGER JET · EMPTY':m.goal?.task==='courier'?'MAIL '+Math.max(0,(m.goal.stops?.length||0)-(sim.operationState?.leg||0))+' LOADS':a.gun?'GUN '+number(p.ammo)+(p.missiles?' · MSL '+p.missiles:'')+(p.bombs?' · BMB '+p.bombs:''):p.troopers?'TROOPS '+p.troopers:p.bombs?'PAYLOAD '+p.bombs:'UNARMED');
  setText('throttle-output',number(controls.throttleValue*100)+'%');setText('touch-throttle-output',number(controls.throttleValue*100)+'%');$('touch-throttle-fill').style.width=number(controls.throttleValue*100)+'%';setText('gear-state',a.fixedGear?'FIXED':p.gear?'DOWN':'UP');document.querySelector('[data-action=gear]').disabled=!!a.fixedGear;setText('flaps-state',p.flaps?'DOWN':'UP');document.querySelector('[data-action=flaps]').hidden=a.hasFlaps===false;setText('brake-state',p.brake?'ON':'OFF');setText('hover-state',p.hover?'ON':'OFF');
  for(const [act,state] of [['gear',p.gear],['flaps',p.flaps],['brake',p.brake],['hover',p.hover]])$$(`[data-action="${act}"]`).forEach(b=>b.classList.toggle('active',!!state));
  $('hover-action').hidden=!a.vtol;$('fire-button').hidden=!a.gun;$('missile-action').hidden=!a.missiles;$('payload-action').hidden=!(a.bombs||p.troopers||m.kind==='drop'||m.kind==='nuclear');$('countermeasure-action').hidden=!defenses;$('radar-action').hidden=!a.radar;
  const flareReady=cm.flares>0&&cm.flareCooldown<=0,chaffReady=cm.chaff>0&&cm.chaffCooldown<=0,ecmReady=cm.ecm&&cm.ecmCooldown<=0;
  const choice=countermeasureChoice(p,a,sim.projectiles||[]),cmReady=choice.ready,cmText=cm.ecmActive>0?'ECM ACTIVE':!cmReady?choice.remaining>0||choice.type==='ecm'?'RELOADING':'EMPTY':threats.count?choice.type.toUpperCase():'READY';
  for(const id of ['countermeasure-action','countermeasure-quick']){$(id).hidden=!defenses||isGunner()||isDescending();$(id).disabled=!cmReady;$(id).classList.toggle('ready',threats.count>0&&cmReady);}
  setText('countermeasure-state',cmText);setText('countermeasure-quick-state',cmText);
  $('countermeasure-quick').setAttribute('aria-label',`Deploy appropriate countermeasure. ${cm.flares} flares, ${cm.chaff} chaff.${threats.count?' '+threats.label:''}`);
  for(const [id,enabled,ready,state]of [['flare',cm.maxFlares>0,flareReady,cm.flareCooldown>0?cm.flareCooldown.toFixed(1)+'s':String(cm.flares)],['chaff',cm.maxChaff>0,chaffReady,cm.chaffCooldown>0?cm.chaffCooldown.toFixed(1)+'s':String(cm.chaff)],['ecm',cm.ecm,ecmReady,cm.ecmActive>0?'ACTIVE':cm.ecmCooldown>0?Math.ceil(cm.ecmCooldown)+'s':'READY']]){$(id+'-action').hidden=!enabled;$(id+'-action').disabled=!ready;setText(id+'-state',state);}
  if(!(a.gun||a.missiles))$('crosshair').hidden=true;
  $('flight-screen').dataset.guns=String(!!a.gun);
  $('takeoff-brake').hidden=!isTouchLayout()||settings.guidance!=='guided'||!p.engine||!p.onGround||!p.brake||p.everAirborne||isGunner()||isSpectating();
  $('weapon-actions').hidden=!(a.gun||a.bombs||a.missiles||a.radar||p.troopers||defenses);
  const lock=sim.lockProgress||0;setText('lock-state',lock>=1?'LOCKED':lock>0?'LOCKING '+number(lock*100)+'%':sim.lockReason==='Terrain masks the contact'?'TERRAIN MASKED':'NO LOCK');$('missile-action').classList.toggle('ready',lock>=1);setText('radar-state',sim.radarOn?'ON':'OFF');setText('radar-label',a.radar?(sim.radarOn?'RADAR · CONTACTS':'RADAR SILENT'):'NAVIGATION');
  const nuclear=getNuclearPayload(p.payload),minimumRelease=nuclear?Math.max(nuclear.minimumAltitude,m.goal?.type==='decision'?m.goal.minimumAltitude||0:0):0,releaseLocked=!!(nuclear&&(p.onGround||alt<minimumRelease));
  const releaseAltitude=nuclear?number(minimumRelease*(aviation?3.28084:1)).toLocaleString()+' '+(aviation?'FT':'M')+' AGL':'';
  setText('payload-state',p.troopers?'PARATROOPERS':!p.bombs?'EMPTY':nuclear?(releaseLocked?'CLIMB · '+releaseAltitude:nuclear.shortName+' · ARMED'):'BOMB');
  $('payload-quick').hidden=!!a.gun||!(a.bombs||p.troopers);$('payload-quick').disabled=!p.bombs&&!p.troopers;
  setText('payload-quick-state',!p.bombs&&!p.troopers?'EMPTY':releaseLocked?'CLIMB':nuclear?'ARMED':'READY');
  $('payload-quick').setAttribute('aria-label',!p.bombs&&!p.troopers?'Payload empty':nuclear?`Drop ${nuclear.label}${releaseLocked?'; locked below '+releaseAltitude:''}`:'Drop payload');
  $('payload-action').classList.toggle('ready',!!nuclear&&!releaseLocked&&p.bombs>0);
  $('payload-quick').classList.toggle('ready',!!nuclear&&!releaseLocked&&p.bombs>0);
  $('abort-finale').hidden=m.kind!=='nuclear'||sim.status!=='flying'||p.bombs<=0||(coop&&!team.isHost);
  $('startup-panel').hidden=!!p.engine||!p.onGround||m.start?.airborne;
  if(!$('startup-panel').hidden)updateStartupHUD(p,a);
  const hint=flightHint(sim.hint);setText('hint-text',hint);$('flight-hint').hidden=hintDismissed||settings.guidance==='minimal'||(!p.engine&&p.onGround);$('objective-box').hidden=settings.guidance==='minimal'&&m.kind==='free';
  let warning='';if(coop&&(team.paused||team.hostStale||!team.connected))warning='SQUADRON CONNECTION · HOLDING';else if(remotePaused)warning='FLIGHT LEAD PAUSED';else if(danger)warning='PULL UP · TERRAIN AHEAD'+(Number.isFinite(clearance.timeToImpact)?' · '+clearance.timeToImpact.toFixed(1)+'s':'');else if(p.stalled)warning='STALL · LOWER THE NOSE';else if(p.health<(a.health||100)*.25)warning='AIRFRAME CRITICAL';else if(sim.nuclearThreat)warning=nuclearFlightWarning(sim.nuclearThreat);else if(sim.threatWarning)warning=sim.threatWarning;else if(sim.threat)warning=typeof sim.threat==='string'?sim.threat:'THREAT · CHECK RADAR';else if(alt<35&&!p.onGround&&p.speed>a.stallSpeed*1.2)warning='LOW ALTITUDE';else if(releaseLocked&&p.bombs>0)warning='PAYLOAD LOCKED · '+releaseAltitude+' REQUIRED';
  $('flight-warning').hidden=!warning||isDescending();setText('flight-warning',warning);
  if(coop)setText('flight-network',(team.connected?'● ':'○ ')+Math.round(team.latency||0)+' MS'+(team.isHost?' · LEAD':''));
  updateBailoutHUD(aviation);
  if(isCrewFlight())updateCrewHUD();updateMultiplayerHUD();drawRadar();processEvents();
}
function updateStartupHUD(player,aircraft){
  const jet=isJetAircraft(aircraft),step=clamp(player.startupStep||0,0,3);
  const copy=(aircraft.passenger?passengerStartupCopy:jet?jetStartupCopy:startupCopy)[step];
  const labels=jet?['FUEL','SYSTEMS','START','ENGINES']:['FUEL','IGNITION','PRIME','PROP'];
  setText('startup-title',copy[0]);setText('startup-hint',copy[1]);setMarkup('startup-button',copy[2]+' <span>→</span>');
  Array.from($('startup-steps').children).forEach((element,index)=>{
    if(element.textContent!==labels[index])element.textContent=labels[index];
    element.classList.toggle('done',index<step);element.classList.toggle('current',index===step);
  });
}
function updateCrewHUD(){
  if(!isCrewFlight()||!sim.crew)return;
  if(isSharedCrew()){updateSharedCrewHUD();return;}
  $('gunner-fire').disabled=false;$('gunner-fire').querySelector('span').textContent='FIRE';setText('gunner-ammo-unit','ROUNDS');setText('gunner-mount-label','PORT SIDE');
  const input=isGunner()?gunnerControls.read(0):sim.crew,station=getGunshipStation(input.seat),state=sim.crew.stations[station.id];
  const gunner=(team.roster||[]).find(p=>p.role==='gunner'),connected=Boolean(gunner?.connected);
  setText('crew-role-badge',isGunner()?'GUNNER':'PILOT');
  setText('crew-station-status',(isGunner()?'SHARED AIRCRAFT':'GUNNER')+' · '+station.shortLabel);
  setText('crew-contact-status',!connected?(gunner?'Gunner reconnecting · guns safe':'Waiting for a gunner · guns safe'):isGunner()?'Pilot flies · you control the guns':sim.crew.fire?'Gunner firing · hold a steady bank':'Keep the targets to your left');
  setText('flight-network',(team.connected?'● ':'○ ')+Math.round(team.latency||0)+' MS · '+(isGunner()?'GUNNER':'PILOT'));
  if(!isGunner()){setText('hud-stores','CREW · '+GUNSHIP_STATIONS.map(s=>s.shortLabel+' '+number(sim.crew.stations[s.id].ammo)).join(' / '));return;}
  const index=GUNSHIP_STATIONS.findIndex(s=>s.id===station.id),cooldown=Math.max(0,state?.cooldown||0),rounds=state?.ammo||0;
  setText('gunner-seat-number','STATION '+String(index+1).padStart(2,'0'));setText('gunner-weapon-name',station.shortLabel);setText('gunner-weapon-role',station.role.toUpperCase());setText('gunner-ammo',number(rounds));
  setText('gunner-ready',rounds<=0?'EMPTY':cooldown>.1?'RELOAD '+cooldown.toFixed(1)+'s':'READY');
  $('gunner-reload-fill').style.width=clamp((1-cooldown*station.rate)*100,0,100)+'%';
  for(const button of $$('[data-gun-seat]'))button.setAttribute('aria-pressed',String(button.dataset.gunSeat===station.id));
  for(const output of $$('[data-seat-ammo]'))setSeatAmmo(output,sim.crew.stations[output.dataset.seatAmmo]?.ammo||0);
  $('gunner-zoom').setAttribute('aria-pressed',String(input.zoom));$('gunner-zoom').querySelector('span').textContent=input.zoom?(station.fov/station.zoomFov).toFixed(1)+'×':'1×';
  const limits=GUNSHIP_AIM_LIMITS,limited=Math.abs(input.yaw-limits.yawMin)<.004||Math.abs(input.yaw-limits.yawMax)<.004||Math.abs(input.pitch-limits.pitchMin)<.004||Math.abs(input.pitch-limits.pitchMax)<.004;
  setText('gunner-aim-warning',limited?'AIM LIMIT · ASK PILOT TO TURN':rounds<=0?'EMPTY · SWITCH STATION':'');
  $('gunner-reticle').classList.toggle('hit',Number.isFinite(sim.crew.lastHit?.at)&&sim.time-sim.crew.lastHit.at<.25);
}
function updateSharedCrewHUD(){
  const crew=sim.crew,profile=getCrewAircraft(sim.mission.aircraft),seat=getCrewSeat(profile.id,localCrewSeat),roster=currentCrewRoster();
  const pilot=roster.find(member=>member.seat==='pilot'),style=CREW_PILOT_STYLES[crew.pilotStyle]?.label||'Balanced',pilotLabel=crew.pilotMode==='ai'?`${style.toUpperCase()} AI PILOT`:pilot?.connected===false?'PILOT RECONNECTING':pilot?.name||'HUMAN PILOT';
  setText('crew-role-badge',seat?.label?.toUpperCase()||'CREW');setText('crew-station-status',pilotLabel);
  setText('crew-contact-status',crew.pilotStatus||`${roster.filter(member=>member.connected!==false).length} crew aboard · shared aircraft`);
  if(coop)setText('flight-network',Math.round(team.latency||0)+' MS · '+(seat?.shortLabel||'CREW'));
  if(!isGunner()){setText('hud-stores',`${profile.name} · ${roster.length} CREW${crew.mark?.label?' · MARKED '+crew.mark.label:''}`);return;}
  const input=gunnerControls.read(0),station=getGunshipStation(input.seat),state=crew.stations[station.id]||{},kind=station.kind||'gunner';
  const gun=kind==='gunner',bomb=kind==='bombardier',drop=kind==='loadmaster',rio=kind==='rio';
  const rounds=gun?state.ammo||0:bomb?sim.player.bombs:drop?sim.player.troopers:rio?sim.player.missiles:(crew.marks||0);
  const cooldown=Math.max(0,state.cooldown||0),limited=station.aimLimits&&(['yaw','pitch'].some(axis=>Math.abs(input[axis]-station.aimLimits[axis+'Min'])<.004||Math.abs(input[axis]-station.aimLimits[axis+'Max'])<.004));
  const primary=crewPrimaryLabel(station),lock=crew.lockProgress??sim.lockProgress??0;
  const targets=[...(sim.enemies||[]),...(sim.targets||[])],target=targets.find(item=>item.id===(crew.targetId||sim.targetId));
  const mark=crew.mark&&crew.mark.expiresAt>sim.time?crew.mark:null;
  setText('gunner-mount-label',profile.name);setText('gunner-seat-number','CREW STATION');setText('gunner-weapon-name',station.shortLabel);setText('gunner-weapon-role',station.role);
  setText('gunner-ammo',number(rounds));setText('gunner-ammo-unit',gun?'ROUNDS':bomb?'BOMBS':drop?'ABOARD':rio?'MISSILES':'MARKS');
  setText('gunner-ready',(gun||bomb||drop||rio)&&rounds<=0?'EMPTY':rio?lock>=1?'LOCKED':sim.radarOn?'ACQUIRING':'RADAR OFF':drop?crew.releaseReady?'DROP WINDOW':'WAIT FOR ZONE':bomb?crew.releaseReady?'RELEASE READY':'ALIGN IMPACT':cooldown>.1?'RELOAD '+cooldown.toFixed(1)+'s':'READY');
  $('gunner-reload-fill').style.width=rio?clamp(lock*100,0,100)+'%':clamp((1-cooldown*station.rate)*100,0,100)+'%';
  $('gunner-fire').querySelector('span').textContent=primary;$('gunner-fire').setAttribute('aria-label',primary==='MARK'?'Mark the contact under the sight':primary==='MISSILE'?'Launch a missile at the locked contact':primary==='DROP BOMB'?'Release one bomb':primary==='DROP'?'Release paratroopers':'Hold to fire the station guns');
  $('gunner-fire').disabled=(gun||bomb||drop||rio)&&rounds<=0;
  $('gunner-zoom').setAttribute('aria-pressed',String(input.zoom));$('gunner-zoom').querySelector('span').textContent=input.zoom?(station.fov/station.zoomFov).toFixed(1)+'×':'1×';
  setText('gunner-aim-warning',limited?'SIGHT LIMIT · PILOT MUST TURN':rio&&lock<1?'SELECT A CONTACT · WAIT FOR LOCK':'');
  $('gunner-reticle').classList.toggle('hit',Number.isFinite(crew.lastHit?.at)&&sim.time-crew.lastHit.at<.25);
  setText('crew-task-title',crew.sortie?`${crew.sortie.stageTitle} · ${CREW_DIFFICULTIES[crew.difficulty]?.label||'Standard'}`:mark?'MARKED · '+mark.label:target?'CONTACT · '+(target.label||target.name||target.id):sim.mission.title);
  const impact=crew.bombAim||sim.bombAim,impactTime=Number.isFinite(impact?.timeToImpact)?impact.timeToImpact.toFixed(1)+'s to impact. ':'';
  const detail=bomb?impactTime+'The IMPACT cross shows where the bomb will land. '+(crew.releaseReady?'Release window is open.':'Wait for it to cross your target.'):drop?(crew.releaseReady?'Over the drop zone. Release when ready.':'Wait for the pilot to bring the aircraft over the marked zone.'):rio?(sim.radarOn?`Radar on · ${lock>=1?'missile locked':Math.round(lock*100)+'% lock'}. Select a contact, wait for lock, then launch.`:'Radar is off. Switch it on to acquire a missile lock.'):gun?'Defend your firing arc. Marks are shared with everyone aboard.':(crew.sortie?.dutyText||station.description||'Aim at a contact and mark it for the crew.');
  const assignment=crew.sortie?.taskLabel?`${crew.sortie.taskCount}/${crew.sortie.taskGoal} ${crew.sortie.taskLabel}. `:'';
  setText('crew-task-detail',assignment+detail);
  $('crew-secondary-action').hidden=!(rio||bomb||drop);$('crew-radar-action').hidden=$('crew-defense-action').hidden=!rio;
  setText('crew-radar-action',sim.radarOn?'Radar on':'Radar off');$('crew-radar-action').setAttribute('aria-pressed',String(!!sim.radarOn));
  setText('gunner-controls-hint',hasCrewMouse()?`Click view to aim · ${bindingLabel('gunner:fire')} ${primary.toLowerCase()} · ${bindingLabel('gunner:target')} next contact · ${bindingLabel('gunner:zoom')} zoom · Esc releases mouse`:'');
}
function setSeatAmmo(output,value){const text=number(value)+' RDS';if(output.textContent!==text)output.textContent=text;}
function processEvents(){if(!sim)return;for(const [i,e] of (sim.events||[]).entries()){const id=e.id??`${sim.time}:${i}:${e.text}`;if(seenEvents.has(id))continue;seenEvents.add(id);if(e.kind&&!['damage','hit','destroyed','explosion','nuclear'].includes(e.kind))audio.cue(e.kind);if(e.text&&settings.captions&&!['gun','hit','damage'].includes(e.kind)){$('radio-caption').querySelector('p').textContent=e.text;$('radio-caption').hidden=false;lastCaption=performance.now();audio.cue('radio');}}if(seenEvents.size>1000)seenEvents=new Set([...seenEvents].slice(-400));if(performance.now()-lastCaption>6500)$('radio-caption').hidden=true;}
function drawRadar(){
  if(isTouchLayout()&&!$('flight-screen').classList.contains('flight-nav-open'))return;
  const c=$('radar'),ctx=c.getContext('2d'),size=c.width,mid=size/2;ctx.clearRect(0,0,size,size);ctx.save();ctx.translate(mid,mid);
  ctx.strokeStyle='rgba(198,222,190,.24)';ctx.lineWidth=1;for(const r of [36,72,109]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}ctx.beginPath();ctx.moveTo(-108,0);ctx.lineTo(108,0);ctx.moveTo(0,-108);ctx.lineTo(0,108);ctx.stroke();
  const p=instrumentPlayer(),a=isSpectating()&&spectatorView?getAircraft(spectatorView.aircraft):currentAircraft(),range=isCrewFlight()?5200:a.radar?Math.max(3500,a.cruise*24):2100;
  ctx.fillStyle='#f6edcc';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(-5,6);ctx.lineTo(0,3);ctx.lineTo(5,6);ctx.closePath();ctx.fill();
  const pos=t=>{let dx=t.x-p.x,dz=t.z-p.z;return {x:-(dx*Math.cos(p.heading)-dz*Math.sin(p.heading))/range*102,y:-(dx*Math.sin(p.heading)+dz*Math.cos(p.heading))/range*102};};
  const point=(t,type)=>{const q=pos(t),len=Math.hypot(q.x,q.y);if(len>104)return;ctx.fillStyle=type==='friend'?'#97d6e2':type==='enemy'?'#f49a78':type==='ground'?'#e8bc75':'#f1dfac';ctx.strokeStyle=ctx.fillStyle;ctx.beginPath();if(type==='waypoint'){ctx.moveTo(q.x,q.y-5);ctx.lineTo(q.x+4,q.y);ctx.lineTo(q.x,q.y+5);ctx.lineTo(q.x-4,q.y);ctx.closePath();ctx.stroke();}else if(type==='ground'){ctx.rect(q.x-3,q.y-3,6,6);ctx.fill();}else{ctx.arc(q.x,q.y,3.5,0,Math.PI*2);ctx.fill();}};
  const crewOrbit=sim.crew?.sortie?(sim.crew.sortie.flightMode==='orbit'?sim.crew.sortie.orbit||sim.mission.orbit:null):sim.mission.orbit;
  if(isCrewFlight()&&crewOrbit){const orbit=crewOrbit,q=pos(orbit);ctx.save();ctx.beginPath();ctx.arc(0,0,105,0,Math.PI*2);ctx.clip();ctx.strokeStyle='#c9deb04d';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.arc(q.x,q.y,orbit.radius/range*102,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle='#e4c38c';ctx.beginPath();ctx.moveTo(q.x-5,q.y);ctx.lineTo(q.x+5,q.y);ctx.moveTo(q.x,q.y-5);ctx.lineTo(q.x,q.y+5);ctx.stroke();ctx.restore();}
  for(const r of sim.mission.runways||[])point(r,'ground');const wp=sim.navigationTarget||sim.mission.waypoints?.[sim.waypointIndex];if(wp)point(wp,'waypoint');
  if(!a.radar||sim.radarOn){for(const e of sim.enemies||[])if(e.health>0&&e.active!==false&&!e.escaped&&e.detected!==false)point(e,e.friendly?'friend':'enemy');for(const t of sim.targets||[])if(t.health>0&&t.active!==false&&t.detected!==false)point(t,t.friendly?'friend':t.airborne?'enemy':'ground');}
  if(hasImpactMarker()){const q=pos(sim.bombAim);if(Math.hypot(q.x,q.y)<102){ctx.strokeStyle='#d8ffe5';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(q.x,q.y,6,0,Math.PI*2);ctx.moveTo(q.x-9,q.y);ctx.lineTo(q.x+9,q.y);ctx.moveTo(q.x,q.y-9);ctx.lineTo(q.x,q.y+9);ctx.stroke();}}
  const ownTeam=sim.participants?.get?.(p.id)?.team;
  for(const r of sim.remotePlayers||[]){if(r.alive===false||r.health<=0||r.connected===false||r.id===p.id||r.bailout?.phase==='descending')continue;const enemy=coop&&arePilotsHostile(team.mode,ownTeam,sim.participants?.get?.(r.id)?.team||r.team);if(!enemy||(!a.radar||sim.radarOn)&&lineOfSight(p,r,sim.mission))point(r,enemy?'enemy':'friend');}
  ctx.fillStyle='#bccfb8';ctx.font='10px monospace';ctx.textAlign='center';ctx.fillText((range/1000).toFixed(1)+' KM',0,101);ctx.restore();
}
function updateMarkers(view=sim){
  updateGunsight(view);
  if(!sim||screen!=='flight'){impactMarker.hidden=true;return;}if(isSpectating()||isDescending()){$('target-marker').hidden=$('waypoint-pointer').hidden=impactMarker.hidden=true;return;}const target=(view.enemies||[]).find(e=>e.id===sim.targetId&&e.health>0)||(view.targets||[]).find(t=>t.id===sim.targetId&&t.health>0)||(sim.remotePlayers||[]).find(p=>p.id===sim.targetId&&p.alive!==false&&p.health>0&&p.bailout?.phase!=='descending');const marker=$('target-marker');
  let targetMarkerOnscreen=false;
  if(target&&target.detected!==false&&lineOfSight(sim.player,target,sim.mission)){const q=renderer.project(target.x,target.y,target.z);marker.hidden=!q?.visible;if(q?.visible){targetMarkerOnscreen=q.x>=0&&q.x<=innerWidth&&q.y>=0&&q.y<=innerHeight;marker.style.left=q.x+'px';marker.style.top=q.y+'px';$('target-name').textContent=target.label||target.type||'CONTACT';$('target-distance').textContent=(dist(sim.player,target)/1000).toFixed(1)+' KM';marker.classList.toggle('locked',(sim.lockProgress||0)>=1);}}else marker.hidden=true;
  const wp=sim.navigationTarget||sim.mission.waypoints?.[sim.waypointIndex],ptr=$('waypoint-pointer');
  const componentGuidance=targetMarkerOnscreen&&target?.bossId&&['engage','descent'].includes(sim.bossState?.stage)&&wp?.runwayIndex===undefined;
  if(wp&&(settings.guidance!=='minimal'||sim.mission.crisis)&&!componentGuidance){
    const q=renderer.project(wp.x,wp.y,wp.z),distance=dist(sim.player,wp);ptr.hidden=false;const label=(wp.label||'WAYPOINT')+' · '+(distance/1000).toFixed(1)+' KM';
    if(q?.visible&&q.x>35&&q.x<innerWidth-100&&q.y>120&&q.y<innerHeight-200){ptr.style.left=q.x+'px';ptr.style.top=(q.y-40)+'px';ptr.style.transform='translateX(-50%)';ptr.textContent=label;}
    else{const camera=renderer.camera,e=camera?.matrixWorld?.elements,origin=camera?.position||sim.player,dx=wp.x-origin.x,dy=wp.y-origin.y,dz=wp.z-origin.z;const side=e?dx*e[0]+dy*e[1]+dz*e[2]:-(dx*Math.cos(sim.player.heading)-dz*Math.sin(sim.player.heading)),right=side>=0;ptr.style.left=right?'calc(100% - 15px)':'15px';ptr.style.top='45%';ptr.style.transform=right?'translateX(-100%)':'none';ptr.textContent=right?label+' →':'← '+label;}
  }else ptr.hidden=true;
  impactMarker.hidden=true;
  if(hasImpactMarker()){
    const aim=sim.bombAim,q=renderer.project(aim.x,aim.y,aim.z);
    const inFront=Number.isFinite(q?.depth)?q.depth>-1&&q.depth<1:q?.visible;
    if(q&&inFront&&Number.isFinite(q.x)&&Number.isFinite(q.y)){
      const top=Math.min(150,innerHeight*.3);let bottom=innerHeight-105;
      if(markerBoundsDirty){markerBounds=['.flight-actions','.weapon-actions','#flight-hint','#radio-caption','#flight-stick','#yaw-thrust-stick','#fire-button','#payload-quick','#flight-nav-toggle','#aircraft-controls-toggle','#level-quick','#countermeasure-quick','#aircraft-systems-panel'].map(selector=>document.querySelector(selector)).filter(el=>el&&!el.hidden).map(el=>el.getBoundingClientRect());markerBoundsDirty=false;}
      for(const r of markerBounds){if(r.top>innerHeight*.35&&q.x>r.left-42&&q.x<r.right+42)bottom=Math.min(bottom,r.top-70);}
      bottom=Math.max(top+45,bottom);
      const onScreen=q.visible&&q.x>40&&q.x<innerWidth-40&&q.y>top&&q.y<bottom;
      const aligned=(sim.targets||[]).some(t=>t.health>0&&!t.friendly&&!t.narrative&&t.type!=='balloon'&&Math.hypot(t.x-aim.x,t.z-aim.z)<(currentAircraft().bombRadius||300)*.65);
      impactMarker.hidden=false;impactMarker.style.left=clamp(q.x,40,innerWidth-40)+'px';impactMarker.style.top=clamp(q.y,top,bottom)+'px';impactMarker.classList.toggle('offscreen',!onScreen);impactMarker.classList.toggle('ready',aligned);
      impactMarker.querySelector('span').textContent=aligned?'IMPACT · ON TARGET':onScreen?'IMPACT':q.y>bottom?'IMPACT ↓':q.y<top?'IMPACT ↑':q.x<40?'← IMPACT':'IMPACT →';
      impactMarker.querySelector('small').textContent=(onScreen?'':'NAV CROSS · ')+Math.max(0,aim.timeToImpact||0).toFixed(1)+'s';
    }
  }
}
function updateGunsight(view){
  const sight=$('crosshair');
  if(!sim||screen!=='flight'||isGunner()||isSpectating()||isDescending()||!(currentAircraft().gun||currentAircraft().missiles)){sight.hidden=true;return;}
  const p=view.player,{forward}=basis(orientationOf(p));
  const aim=renderer.project(p.x+forward.x*350,p.y+forward.y*350,p.z+forward.z*350);
  sight.hidden=!aim?.visible||aim.x<20||aim.x>innerWidth-20||aim.y<20||aim.y>innerHeight-20;
  if(!sight.hidden){sight.style.left=`${aim.x}px`;sight.style.top=`${aim.y}px`;}
}
function finishFlight(){
  if(endHandled||!sim)return;closeDialogs();if(coop&&team.isHost)team.sendWorld({...sim.getSnapshot(),teamPaused:false});endHandled=true;setFlightInputs(false);audio.cue(sim.status==='success'?'success':'warning');const won=sim.status==='success',m=sim.mission,a=currentAircraft(),dogfight=coop&&isDogfightMode(team.mode),paired=coop&&team.mode==='team-dogfight';const health=number(sim.player.health/(a.health||100)*100),minutes=formatRoundTime(dogfight?sim.round?.elapsed:sim.time);
  debriefAt=performance.now();
  if(won&&m.number){const previous=progress.completed[m.id];progress.completed[m.id]={score:Math.max(sim.score||0,previous?.score||0),time:sim.time,ending:sim.ending||null};progress.totalTime+=sim.time;if(!saveProgress(progress))toast('This browser could not save your logbook. Keep this tab open.',7500);}
  const recorded=recordFlightResult(won?'success':'failed');
  $('debrief-flight-report').hidden=!recorded;setMarkup('debrief-flight-report',recorded?sortieDetailsMarkup(recorded.report,{newBest:recorded.newBest}):'');
  $('debrief-crew-report').hidden=!isSharedCrew()&&(!sim.crisisState||!!recorded);setMarkup('debrief-crew-report',isSharedCrew()?crewDebriefMarkup(sim.crew):crisisDebriefMarkup(sim.crisisState));
  $('debrief-checkpoint').hidden=coop||sim.status==='success'||!sim.canRestoreCheckpoint;$('debrief-operations').hidden=coop||!m.operation;$('debrief-logbook').hidden=coop;
  $('debrief-kicker').textContent=dogfight?'FINAL STANDINGS':won?(m.kind==='gunship'?'OPERATION COMPLETE':'SORTIE LOGGED'):'FLIGHT INTERRUPTED';$('debrief-insignia').textContent=won?'✦':'↺';$('debrief-title').textContent=dogfight?'Round complete.':sim.ending==='abort'?'A different way home.':sim.ending==='strike'?'The sky falls silent.':won?(m.kind==='gunship'?'Crew mission complete.':'One for the logbook.'):'Every pilot learns.';
  $('debrief-description').textContent=dogfight?`${m.title} · ${Math.round((sim.round?.duration||600)/60)} minutes complete. Every aircraft, every kill and every loss is recorded below. Regroup with the same squadron for another flight.`:sim.endingText||(won?`${m.title} complete. ${sim.score?Math.round(sim.score)+' points earned. ':''}${m.kind==='gunship'?'All eight ground objectives cleared. Your crew can launch again.':'Your next aircraft is waiting.'}`:sim.objective||sim.hint||'The flight ended before you completed your orders. Try assisted flight, or restart and take it one step at a time.');
  if(m.operation){setText('debrief-kicker',won?'OPERATION COMPLETE':'OPERATION ENDED');setText('debrief-title',m.title);setText('debrief-description',sim.objective);}
  else if(!dogfight&&!sim.ending){setText('debrief-title',won?'Sortie complete.':sim.player.health<=0?'Aircraft lost.':'Sortie incomplete.');if(won)setText('debrief-description',m.title+' complete. '+(m.kind==='gunship'?'All eight ground objectives cleared.':number(sim.score)+' points.'));}
  if(isSharedCrew()){
    const outcome=sim.crew.sortie?.outcome;
    setText('debrief-kicker','CREW DEBRIEF');setText('debrief-title',sim.player.health<=0?'Aircraft lost.':outcome==='full'?'Crew assignment complete.':outcome==='partial'?'Crew returned · partial completion.':'Crew assignment incomplete.');
    setText('debrief-description',sim.endingText||sim.objective);
  }
  if(sim.bailoutStatus?.phase==='landed'&&!coop){setText('debrief-title','Pilot recovered.');setText('debrief-description','You landed safely under the parachute. The aircraft was lost.');}
  if(paired){const sides=teamDogfightStandings(participantList()),winner=sim.round?.winner??sides.winner?.team;setText('debrief-title',winner?`${teamName(winner)} wins.`:'Round drawn.');setText('debrief-description',`${teamScoreLine(sides)}. Regroup with the same squadron to fly again.`);}
  $('debrief-stats').innerHTML=dogfight?`<span>${minutes}<small>ROUND TIME</small></span><span>${number(sim.localParticipant?.kills)}<small>YOUR KILLS</small></span><span>${number(sim.localParticipant?.deaths)}<small>YOUR DEATHS</small></span>`:`<span>${minutes}<small>FLIGHT TIME</small></span><span>${health}%<small>AIRFRAME</small></span><span>${won?'✓':number((sim.progress||0)*100)+'%'}<small>OBJECTIVE</small></span>`;
  $('debrief-scoreboard').hidden=$('debrief-score-note').hidden=!coop||isCrewFlight();setText('debrief-score-note',scoreboardNote());if(coop&&!isCrewFlight())setMarkup('debrief-scoreboard',scoreboardMarkup(participantList(),team.id));
  $('next-mission').hidden=!won||coop||(!(m.crisis&&m.operation?.nextId)&&(!m.number||m.number>=MISSIONS.length));$('retry-mission').textContent=coop?(team.isHost?'Fly again with squadron':'Return to squadron room'):'Fly again';$('debrief-room').hidden=!coop||!team.isHost;showScreen('debrief');
}

function openSettings(){
  audio.unlock();setAircraftTray(false);setCameraPanel(false);settingsFromPause=$('pause-dialog').open;resumeAfterSettings=screen==='flight'&&!paused;
  if(resumeAfterSettings){stopGunnerFire(true);paused=true;setFlightInputs(false);audio.setActive(false);if(coop&&team.isHost)team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});}
  if(settingsFromPause)$('pause-dialog').close();renderSettings();$('settings-dialog').showModal();
}
function closeSettings(){cancelBindingCapture();audio.stopEnginePreview?.();controls.clear();if($('settings-dialog').open)$('settings-dialog').close();if(settingsFromPause){settingsFromPause=false;$('pause-dialog').showModal();}else if(resumeAfterSettings){resumeAfterSettings=false;resumeFlight();}if(screen==='operations')renderOperations();}
function openControlGuide(){
  guideReturnToPause=$('pause-dialog').open;
  if(screen==='flight'&&!paused)pauseFlight();
  if($('pause-dialog').open)$('pause-dialog').close();
  const sides=touchSides(),rise=settings.touchPitch==='push'?'up':'down';
  const row=(label,detail)=>`<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(detail)}</dd>`;
  const key=id=>bindingLabel(id),gunner=isGunner(),station=isSharedCrew()&&gunner?getGunshipStation(localCrewSeat):null;
  const primary=crewPrimaryLabel(station),hold=station?.kind==='gunner';
  const crewActions=station?[
    ...(station.actions.includes('mark')&&station.kind!=='observer'?[['Mark contact',key('gunner:secondary')]]:[]),
    ...(station.kind==='rio'?[['Radar on / off',key('gunner:radar')],['Countermeasures',key('gunner:countermeasure')]]:[]),
  ]:[];
  const desktop=station?[
    ['Mouse aiming','Click the view to capture the mouse. That first click does not fire. Move to aim; Escape releases the mouse and opens the menu.'],['Aim keys',[key('gunner:aimUp'),key('gunner:aimDown'),key('gunner:aimLeft'),key('gunner:aimRight')].join(' / ')],[primary,`${hold?'Hold':'Press'} the primary mouse button while captured, or ${key('gunner:fire')}`],['Next contact',key('gunner:target')],...crewActions,['Zoom and center',`${key('gunner:zoom')} / ${key('gunner:recenter')}`],['Station selection','Choose your station before launch. Return to crew setup to change it.'],
  ]:gunner?[
    ['Mouse aiming','Click the view to capture the mouse. That first click does not fire. Move to aim; Escape releases the mouse and opens the menu.'],['Fire',`Hold primary mouse button while captured, or ${key('gunner:fire')}`],['Change gun',[25,40,105].map(seat=>key('gunner:seat'+seat)).join(' / ')],['Zoom and center',`${key('gunner:zoom')} / ${key('gunner:recenter')}`],
  ]:[
    ['Pitch',`${key('pitchUp')} nose up · ${key('pitchDown')} nose down`],['Bank',`${key('rollLeft')} / ${key('rollRight')}`],['Rudder',`${key('yawLeft')} / ${key('yawRight')}`],['Throttle',`${key('throttleUp')} more · ${key('throttleDown')} less`],['Takeoff and landing',`${key('brake')} brake · ${key('gear')} gear · ${key('flaps')} flaps`],['Weapons',`Hold ${key('fire')} to fire guns · ${key('target')} next target · ${key('missile')} missile`],['Camera',`Drag to look · scroll for distance · ${key('centerView')} center · ${key('camera')} cycle views`],
  ];
  const touch=station?[[`${sides.power} pad`,'Drag to aim'],[primary,`${hold?'Hold':'Tap'} ${primary.toLowerCase()} on the ${sides.flight.toLowerCase()} side.`],['Station tools',`Tap Next target to select a contact. Use Zoom and Centre to adjust the sight.${station.kind==='rio'?' Mark, Radar and Defend control targeting and countermeasures.':station.actions.includes('mark')&&station.kind!=='observer'?' Tap Mark contact to share a sighted contact.':''}`],['Station selection','Choose your station before launch. Return to crew setup to change it.']]:gunner?[[`${sides.power} pad`,'Drag to aim'],[`${sides.flight} side`,'Hold Fire. Tap a station button to select a gun.']]:[[`${sides.power} pad`,'Up for more thrust, down for less, sideways for rudder.'],[`${sides.flight} pad`,`Drag ${rise} to raise the nose. Drag sideways to bank.`],['Aircraft and weapons','Tap Systems for brake, gear, flaps and weapons. Hold Fire when available.'],['Instruments','Tap Nav to see mission orders, radar and scores.']];
  const touchGuide=gunner?!hasCrewMouse():isTouchLayout();
  setMarkup('control-guide',`<h3>${touchGuide?'Touch':'Mouse and keyboard'}</h3><dl>${(touchGuide?touch:desktop).map(([label,detail])=>row(label,detail)).join('')}</dl>`);
  $('controls-dialog').showModal();
}
function closeControlGuide(){
  $('controls-dialog').close();
  if(guideReturnToPause){guideReturnToPause=false;$('pause-dialog').showModal();}
  else if(screen==='flight')resumeFlight();
}
function bindingInfo(id){const gunner=id.startsWith('gunner:');return {id:gunner?id.slice(7):id,scope:gunner?'gunnerBindings':'keyBindings',actions:gunner?GUNNER_BINDING_ACTIONS:BINDING_ACTIONS};}
function bindingLabel(id){const info=bindingInfo(id);return formatKeyCode(settings[info.scope][info.id]);}
function bindingFeedback(message){const el=$('keybinding-feedback');if(el)el.textContent=message;}
function refreshBindingButtons(){
  for(const button of $$('[data-binding]')){
    const info=bindingInfo(button.dataset.binding),action=info.actions.find(a=>a.id===info.id),listening=bindingCapture===button.dataset.binding;
    button.classList.toggle('listening',listening);button.setAttribute('aria-pressed',String(listening));
    button.textContent=listening?'Press a key…':bindingLabel(button.dataset.binding);
    button.setAttribute('aria-label',listening?`Choose a key for ${action.label}. Escape cancels.`:`${action.label}: ${bindingLabel(button.dataset.binding)}. Change key`);
  }
  if($('cancel-binding'))$('cancel-binding').hidden=!bindingCapture;
}
function cancelBindingCapture(message=''){
  bindingCapture=null;refreshBindingButtons();if(message)bindingFeedback(message);
}
function keyboardSettings(){
  const groups=[...new Set(BINDING_ACTIONS.map(a=>a.group))];
  return `<section class="keyboard-settings"><h3>Desktop flight controls</h3><p class="small-note">Choose a button, then press its new key. A key already in use swaps the two assignments. Escape always pauses your flight.</p><p class="small-note">Default layout: ↓ pitches up; ↑ pitches down. Each direction can be reassigned below.</p><div class="keybinding-feedback" id="keybinding-feedback" role="status" aria-live="polite">${settingsSaved?'Changes save on this device.':'Browser storage is unavailable. Changes apply for this tab.'}</div><button id="cancel-binding" class="secondary" hidden>Cancel key change</button>${groups.map(group=>`<fieldset class="keybinding-group"><legend>${escapeHTML(group)}</legend>${BINDING_ACTIONS.filter(a=>a.group===group).map(a=>`<div class="keybinding-row"><span>${escapeHTML(a.label)}</span><button type="button" class="keybinding-button" data-binding="${a.id}" aria-pressed="false" aria-label="${escapeHTML(a.label)}: ${escapeHTML(bindingLabel(a.id))}. Change key">${escapeHTML(bindingLabel(a.id))}</button></div>`).join('')}</fieldset>`).join('')}<button id="reset-keybindings" class="secondary wide">Restore pilot keys</button><h3 class="gunner-keyboard-heading">Aircraft crew controls</h3><p class="small-note">Mouse motion aims the station; use the primary button for the station action. These keys apply only at a non-pilot station, so they can also be used by your pilot controls.</p>${[...new Set(GUNNER_BINDING_ACTIONS.map(a=>a.group))].map(group=>`<fieldset class="keybinding-group"><legend>${escapeHTML(group)}</legend>${GUNNER_BINDING_ACTIONS.filter(a=>a.group===group).map(a=>`<div class="keybinding-row"><span>${escapeHTML(a.label)}</span><button type="button" class="keybinding-button" data-binding="gunner:${a.id}" aria-pressed="false" aria-label="${escapeHTML(a.label)}: ${escapeHTML(bindingLabel('gunner:'+a.id))}. Change key">${escapeHTML(bindingLabel('gunner:'+a.id))}</button></div>`).join('')}</fieldset>`).join('')}<button id="reset-gunner-bindings" class="secondary wide">Restore gunner keys</button></section>`;
}
function refreshKeyboardHints(){
  const pair=(a,b)=>`${escapeHTML(bindingLabel(a))} / ${escapeHTML(bindingLabel(b))}`;
  setMarkup('desktop-controls',`${escapeHTML(bindingLabel('pitchUp'))} nose up / ${escapeHTML(bindingLabel('pitchDown'))} down · ${pair('rollLeft','rollRight')} bank · ${pair('yawLeft','yawRight')} rudder · ${pair('throttleUp','throttleDown')} thrust · Drag to look`);
  for(const button of $$('[data-action]')){const action=BINDING_ACTIONS.find(a=>a.id===button.dataset.action);if(action)labelFlightButton(button,action.id,action.label);}
  labelFlightButton($('camera-button'),'camera','Camera controls (press key to cycle)');
  labelFlightButton($('center-camera'),'centerView','Center camera view');
  labelFlightButton($('fire-button'),'fire','Hold guns');
  labelFlightButton($('pause-button'),'pause','Pause');
  $('pause-button').title=`Pause · Esc / ${bindingLabel('pause')}`;
  $('startup-button').title=`Next engine-start step · ${bindingLabel('startup')}`;
  const station=isSharedCrew()&&isGunner()?getGunshipStation(localCrewSeat):null;
  $('gunner-fire').title=(station?crewPrimaryLabel(station):'Hold guns')+' · '+bindingLabel('gunner:fire');
  $('gunner-zoom').title='Toggle sight zoom · '+bindingLabel('gunner:zoom');
  $('gunner-centre').title='Centre sight · '+bindingLabel('gunner:recenter');
  $('gunner-target').title=(station?'Next contact':'Mark next target')+' · '+bindingLabel('gunner:target');
  $('crew-secondary-action').title='Mark contact · '+bindingLabel('gunner:secondary');
  $('crew-radar-action').title='Toggle radar · '+bindingLabel('gunner:radar');
  $('crew-defense-action').title='Deploy countermeasures · '+bindingLabel('gunner:countermeasure');
  for(const [index,button] of $$('[data-gun-seat]').entries())button.title=GUNSHIP_STATIONS[index].label+' · '+bindingLabel('gunner:'+['seat25','seat40','seat105'][index]);
  setText('gunner-controls-hint',!hasCrewMouse()?(settings.leftHanded?'RIGHT AIM · LEFT FIRE':'LEFT AIM · RIGHT FIRE'):'Click view to aim · hold click / '+bindingLabel('gunner:fire')+' to fire · '+['seat25','seat40','seat105'].map(id=>bindingLabel('gunner:'+id)).join(' / ')+' stations · Esc releases mouse');
}
function labelFlightButton(button,action,label){
  const key=settings.keyBindings[action],name=bindingLabel(action);
  button.title=key?`${label} · ${name}`:label;
  let hint=button.querySelector('kbd');
  if(!hint){hint=document.createElement('kbd');hint.setAttribute('aria-hidden','true');button.appendChild(hint);}
  hint.hidden=!key;
  hint.textContent=key?name:'';
}
function touchSides(){return {power:settings.leftHanded?'Right':'Left',flight:settings.leftHanded?'Left':'Right'};}
function refreshTouchHints(){
  const sides=touchSides(),pull=settings.touchPitch!=='push';
  $('flight-stick').setAttribute('aria-label',`${sides.flight} thumb: pitch and roll. Drag ${pull?'down':'up'} to raise the nose; ${pull?'up':'down'} to lower it. Drag left or right to roll.`);
  $('yaw-thrust-stick').setAttribute('aria-label',`${sides.power} thumb: yaw and thrust. Drag left or right to yaw; up to add thrust, down to reduce it. Release to hold thrust.`);
  setText('pitch-top-cue',pull?'NOSE DOWN':'NOSE UP');setText('pitch-bottom-cue',pull?'NOSE UP':'NOSE DOWN');
  $('fire-button').setAttribute('aria-label',`Hold to fire guns with your ${sides.power.toLowerCase()} thumb while the other thumb flies.`);
  $('gunner-aim-pad').setAttribute('aria-label',`${settings.leftHanded?'Right':'Left'} thumb: drag to aim; release to hold the sight.`);
  const station=isSharedCrew()&&isGunner()?getGunshipStation(localCrewSeat):null;
  $('gunner-fire').setAttribute('aria-label',station?`${station.kind==='gunner'?'Hold':'Tap'} to ${crewPrimaryLabel(station).toLowerCase()} with your ${sides.flight.toLowerCase()} thumb.`:`Hold to fire selected gun with your ${settings.leftHanded?'left':'right'} thumb.`);
}
function flightHint(hint){
  if(isSharedCrew())return hint||'Fly the crew route and keep a steady platform for the occupied stations.';
  if(sim?.player.onGround&&hint&&(sim.mission.operation||sim.mission.kind==='free'&&sim.player.everAirborne))return hint;
  if(sim?.player.onGround&&sim.player.engine&&!isTouchLayout()){const a=currentAircraft();if(sim.player.brake)return `Release BRAKE (${bindingLabel('brake')}), then add thrust (${bindingLabel('throttleUp')}). ${sim.player.carrierLaunch?'Carrier launch assistance is ready.':''}`;if(sim.mission.runways?.some(r=>r.carrier&&Math.hypot(r.x-sim.player.x,r.z-sim.player.z)<r.length))return a.vtol?`Use HOVER (${bindingLabel('hover')}) and add thrust for a vertical departure.`:`Short deck: watch airspeed and wing clearance. Pull ${bindingLabel('pitchUp')} to raise the nose when you have flying speed.`;}
  if(isCrewFlight()&&!isGunner())return 'Keep the ground targets on your left. Bank gently left around the marked basin while your gunner works the stations.';
  if(isTouchLayout()){
    const sides=touchSides();
    if(sim?.player.stalled&&hint)return hint;
    if(sim?.player.engine&&sim.player.onGround&&sim.player.brake)return `Release the brake in Systems. Then push the ${sides.power.toLowerCase()} pad up to add thrust.`;
    if(sim?.player.hover)return `HOVER · ${sides.power}: yaw + thrust; half thrust holds height when upright. ${sides.flight}: pitch and roll tilt the aircraft to move across the ground.`;
    if(sim?.player.onGround&&hint)return hint;
    if(!hint||sim?.mission.kind==='free')return `${sides.power}: yaw + thrust. ${sides.flight}: pitch + roll. ${settings.touchPitch==='push'?'Push up':'Pull down'} to pitch up. Release the thrust pad to hold power.`;
    return hint;
  }
  if(!hint)return `${bindingLabel('pitchUp')} / ${bindingLabel('pitchDown')}: pitch up / down. ${bindingLabel('yawLeft')} / ${bindingLabel('yawRight')}: yaw. ${bindingLabel('throttleUp')} / ${bindingLabel('throttleDown')}: thrust.`;
  const actions={START:'startup',LEVEL:'level',PAYLOAD:'payload',FIRE:'fire'};
  return hint.replace(/\b(START|LEVEL|PAYLOAD|FIRE)\b/g,label=>`${label} (${bindingLabel(actions[label])})`);
}
function touchSettings(){
  const sides=touchSides();
  return `<div class="controls-diagram"><span class="mini-yaw">${sides.power.toUpperCase()}<small>YAW + THRUST</small></span><p>Two thumbs.<br>All four flight axes.</p><span class="mini-flight">${sides.flight.toUpperCase()}<small>PITCH + ROLL</small></span></div><p class="small-note">${sides.power} thumb: move sideways to yaw, up to add thrust, down to reduce it. Release to hold your thrust setting. ${sides.flight} thumb: pitch and roll. The camera follows your aircraft.</p><p class="small-note">To shoot, lift your ${sides.power.toLowerCase()} thumb and hold FIRE. Your ${sides.flight.toLowerCase()} thumb can keep flying. SYSTEMS opens gear, flaps, brakes and hover controls.</p>`
    +selectSetting('touchPitch','Pitch direction',[['pull','Pull down to pitch up — like the desktop arrows'],['push','Push up to pitch up']],'Changes only the touch pad. Your desktop key assignments keep their named directions.')
    +toggleSetting('leftHanded','Swap the two thumbs','Move pitch and roll to the left; yaw, thrust and FIRE to the right.')
    +rangeSetting('stickSize','Size of both thumb pads',80,152,2,' px')
    +rangeSetting('buttonSize','Action button size',44,76,2,' px')
    +rangeSetting('offsetX','Distance from screen edges',12,80,2,' px','Pads stay inside the usable screen and cannot overlap.')
    +rangeSetting('offsetY','Height above bottom edge',12,90,2,' px')
    +rangeSetting('sensitivity','Pitch, roll & gunner sensitivity',.4,1.8,.1,'×')
    +rangeSetting('deadZone','Thumb-pad dead zone',0,30,1,'%','A larger quiet centre helps avoid unintended yaw or thrust changes.')
    +rangeSetting('controlOpacity','Control visibility',35,100,5,'%')
    +'<p class="small-note">Crew stations: one thumb aims, the other fires, marks, or releases the payload. Station duties are shown before launch. Swap the two thumbs also applies here.</p>'
    +'<button id="reset-touch-controls" class="secondary wide">Restore touch defaults</button>';
}
function rangeSetting(key,label,min,max,step=1,suffix='',help='',value=settings[key]){return `<div class="setting-row"><label><span class="setting-top"><span>${label}</span><output data-output="${key}" data-suffix="${suffix}">${settings[key]===null?'Automatic':settings[key]+suffix}</output></span><input type="range" data-setting="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"${help?` aria-describedby="setting-help-${key}"`:''}></label>${help?`<p id="setting-help-${key}">${help}</p>`:''}</div>`;}
function toggleSetting(key,label,help=''){return `<div class="setting-row"><label class="setting-toggle"><span>${label}</span><input type="checkbox" data-setting="${key}" ${settings[key]?'checked':''} aria-label="${label}"${help?` aria-describedby="setting-help-${key}"`:''}></label>${help?`<p id="setting-help-${key}">${help}</p>`:''}</div>`;}
function selectSetting(key,label,opts,help=''){return `<div class="setting-row"><label>${label}<select data-setting="${key}"${help?` aria-describedby="setting-help-${key}"`:''}>${opts.map(([v,t])=>`<option value="${v}" ${settings[key]===v?'selected':''}>${t}</option>`).join('')}</select></label>${help?`<p id="setting-help-${key}">${help}</p>`:''}</div>`;}
function settingsSection(title,description=''){return `<div class="settings-section-heading"><h3>${title}</h3>${description?`<p>${description}</p>`:''}</div>`;}
function cameraSettings(){
  return settingsSection('View & framing','Choose your flight view and how much of the scene you see.')
    +selectSetting('camera','Default view',Object.entries(CAMERA_MODES))
    +rangeSetting('chaseZoom','Outside camera distance',80,180,5,'%','Also adjustable with the mouse wheel or the in-flight Camera panel.')
    +rangeSetting('fov','Vertical field of view',45,90,1,'°','Applies to chase, cinematic and pilot cockpit views.',settings.fov??(innerWidth<innerHeight?67:59))
    +settingsSection('Look around','Hold the mouse button and drag the scenery. Enable either switch to reverse that axis. Aircraft pitch controls stay separate.')
    +toggleSetting('mouseLookInvertX','Invert horizontal look','Reverse horizontal drag direction.')
    +toggleSetting('mouseLookInvertY','Invert vertical look','Reverse vertical drag direction.')
    +rangeSetting('mouseLookSensitivity','Mouse look sensitivity',25,200,5,'%','Lower values turn the camera less for the same mouse movement.')
    +toggleSetting('keepLookAngle','Keep camera angle when released',`Use ${escapeHTML(bindingLabel('centerView'))} or Center view to reset the angle.`)
    +settingsSection('Camera motion')
    +toggleSetting('reducedMotion','Reduced motion','Steadier cameras and fewer effects.')
    +'<button id="reset-camera" class="secondary wide">Restore camera defaults</button>';
}
function instrumentSettings(){
  return settingsSection('Flight reference','The attitude indicator shows where the nose points and how far the wings are banked, independently of where you look.')
    +toggleSetting('showAttitude','Attitude indicator','A live artificial horizon with pitch and bank angles in cockpit and chase views.')
    +toggleSetting('showPitchLadder','Pitch markings','Degree markings on the artificial horizon help you hold a climb or descent angle.')
    +toggleSetting('showVerticalSpeed','Vertical speed & MSL altitude','Shows your actual climb or descent rate and altitude above sea level. A raised nose does not always mean you are gaining altitude.')
    +settingsSection('Size & readability')
    +rangeSetting('instrumentScale','Instrument size',80,140,5,'%','Resize the attitude and vertical-speed display. It stays within the available screen space.')
    +rangeSetting('instrumentOpacity','Instrument visibility',40,100,5,'%','Increase visibility against bright skies or reduce it for a clearer view of the scene.')
    +toggleSetting('highContrast','High-contrast instruments','Stronger contrast for flight information and warnings.')
    +toggleSetting('largeText','Larger flight guidance','Enlarge mission instructions, hints and flight labels.')
    +settingsSection('Units & altitude')
    +selectSetting('units','Instrument units',[['metric','Metric · km/h, metres and m/s'],['aviation','Aviation · knots, feet and ft/min']])
    +'<div class="settings-explainer"><p><strong>AGL</strong> is clearance above the ground directly below you. <strong>MSL</strong> is altitude above sea level. The terrain warning also checks the ground ahead.</p></div>'
    +'<button id="reset-instruments" class="secondary wide">Restore instrument defaults</button>';
}
function displaySettings(){
  const sample=sim?currentAircraft():screen==='free'?selectedAircraft:hangarAircraft[hangarIndex];
  const choices=hangarAircraft.map(a=>`<option value="${escapeHTML(a.id)}"${a.id===sample.id?' selected':''}>${escapeHTML(a.name)}</option>`).join('');
  return '<h3>Sound</h3>'
    +toggleSetting('sound','Flight audio')
    +rangeSetting('volume','Master volume',0,100,5,'%')
    +rangeSetting('engineVolume','Engine & wind',0,100,5,'%')
    +rangeSetting('effectsVolume','Effects & warnings',0,100,5,'%')
    +`<div class="setting-row engine-preview"><label>Engine preview<select id="engine-preview-aircraft">${choices}</select></label><label>Listening position<select id="engine-preview-view"><option value="chase">Outside</option><option value="cockpit"${settings.camera==='cockpit'?' selected':''}>Cockpit</option></select></label><button id="preview-engine" type="button" class="secondary wide"${settings.sound?'':' disabled'}>Hear engine</button><p id="engine-preview-status" class="small-note" role="status"></p></div>`
    +'<button id="test-audio" class="secondary wide">Test hit &amp; explosion sounds</button>'
    +toggleSetting('captions','Radio captions')
    +rangeSetting('nuclearFlashIntensity','Nuclear flash strength',0,100,5,'%','Sets the bright flash and lingering afterimage. At 0%, exposure warnings and Geiger cues remain available. Reduced motion lowers the peak further.')
    +'<h3>Graphics</h3>'
    +selectSetting('quality','Graphics quality',[['auto','Automatic — adjusts 3D resolution'],['low','Low — smaller 3D buffer'],['high','High — sharper 3D detail']])
    +selectSetting('theme','Interface appearance',[['night','Night'],['day','Day']]);
}
function renderSettings(){
  cancelBindingCapture();
  $$('[data-settings-tab]').forEach(b=>{const active=b.dataset.settingsTab===settingsTab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});let html='';
  if(settingsTab==='keyboard')html=keyboardSettings()+rangeSetting('sensitivity','Control sensitivity',.4,1.8,.1,'×','Applies to pitch, roll and gunner aiming.');
  if(settingsTab==='controls')html=touchSettings();
  if(settingsTab==='flight')html=selectSetting('assist','Flight handling',[['assisted','Assisted — forgiving and coordinated'],['standard','Standard — watch your energy'],['expert','Expert — more demanding handling']],'Start assisted. Each aircraft still has its own speed, inertia and stall limits.')+selectSetting('guidance','On-screen guidance',[['guided','Guided — flight orders and useful hints'],['standard','Standard — objectives with hints'],['minimal','Minimal — fewer overlays']])+toggleSetting('autoLevel','Auto-level when you release flight controls','Acts only with no pitch, roll or yaw input. Turn it off to stop automatic leveling after release. LEVEL remains available for recovery.')+`<div class="setting-row"><p>Pitch, roll and yaw rotate around your aircraft’s own axes, including when banked or inverted. These are approachable flight models with game-scale distances and simplified aircraft systems. The opening sortie teaches startup, takeoff, weather and landing.</p></div>`;
  if(settingsTab==='camera')html=cameraSettings();
  if(settingsTab==='instruments')html=instrumentSettings();
  if(settingsTab==='display')html=displaySettings();
  if(settingsTab==='display')html+=`<div class="setting-row"><p id="graphics-status" class="small-note">${escapeHTML(graphicsStatus())}</p><button id="copy-graphics-status" class="secondary wide">Copy graphics report</button></div>`;
  $('settings-content').innerHTML=html;$('settings-content').scrollTop=0;
  $('settings-content').setAttribute('aria-label',({keyboard:'Keyboard',controls:'Touch',flight:'Flying',camera:'Camera',instruments:'Instruments',display:'Sound and view'}[settingsTab]||'Flight')+' settings');
  document.querySelector(`[data-settings-tab="${settingsTab}"]`)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  $('test-audio')?.addEventListener('click',async()=>{audio.stopEnginePreview?.();await audio.unlock();audioPreviewUntil=performance.now()+2400;audio.setActive(true);audio.cue('hit',{intensity:.9,weapon:'gun',pan:-.35});setTimeout(()=>audio.cue('explosion',{intensity:.9,distance:90,radius:85,pan:.25}),550);setTimeout(()=>audio.setActive(screen==='flight'&&!paused&&!remotePaused),2400);});
  $('preview-engine')?.addEventListener('click',async()=>{
    const id=$('engine-preview-aircraft').value,status=$('engine-preview-status');
    const playing=await audio.previewEngine?.(id,{camera:$('engine-preview-view').value});
    if(status===$('engine-preview-status'))status.textContent=playing?`${getAircraft(id).name} · idle to cruise`:'Engine preview unavailable. Check flight audio and volume.';
  });
  $('copy-graphics-status')?.addEventListener('click',copyGraphicsStatus);
}
function updateSettings(){
  markerBoundsDirty=true;
  if(sim?.status==='flying'&&initialFlightSettings&&(settings.assist!==initialFlightSettings.assist||settings.autoLevel!==initialFlightSettings.autoLevel))flightRecordEligible=false;
  settings=normalizeSettings(settings);applySettings(settings);settingsSaved=saveSettings(settings);controls.settings=settings;gunnerControls.settings=settings;audio.setSettings(settings);renderer?.setSettings(settings);if(sim)sim.settings=settings;
  $('sound-button').querySelector('.sound-label').textContent=settings.sound?'Sound on':'Sound off';$('sound-glyph').textContent=settings.sound?'◖':'⊘';$('sound-button').setAttribute('aria-label',settings.sound?'Mute sound':'Enable sound');
  const night=settings.theme==='night';$('theme-label').textContent=night?'Night':'Day';$('theme-button').setAttribute('aria-pressed',String(night));$('theme-button').setAttribute('aria-label',night?'Switch to day mode':'Switch to night mode');$('theme-button').title=night?'Switch to day mode':'Switch to night mode';
  if($('graphics-status'))setText('graphics-status',graphicsStatus());
  if($('preview-engine'))$('preview-engine').disabled=!settings.sound;
  refreshCameraPanel();
  refreshKeyboardHints();refreshTouchHints();return settingsSaved;
}

$('continue-button').onclick=()=>openCampaign(MISSIONS.find(m=>!progress.completed[m.id])||MISSIONS[0]);$('campaign-button').onclick=()=>openCampaign();$('home-button').onclick=goHome;$$('[data-home]').forEach(b=>b.onclick=goHome);
$('free-button').onclick=()=>{renderFree();showScreen('free');};$('launch-free').onclick=()=>startMission(buildFreeMission());
$('squadron-button').onclick=()=>{updateRoom();showScreen('squadron');};
$('crew-button').onclick=openCrewSetup;
$('crew-aircraft-list').onclick=event=>{const button=event.target.closest('[data-crew-aircraft]');if(!button||!getCrewAircraft(button.dataset.crewAircraft))return;soloCrewAircraft=button.dataset.crewAircraft;soloCrewSeat=availableCrewSeats(soloCrewAircraft,'ai')[0].id;renderCrewSetup();};
$('crew-solo-seat').onchange=()=>{soloCrewSeat=$('crew-solo-seat').value;setText('crew-solo-seat-note',crewSeatDescription(soloCrewAircraft,soloCrewSeat));updateCrewDutyBrief();};
$('crew-difficulty').onchange=()=>{const value=$('crew-difficulty').value;if(!isCrewDifficulty(value))return;settings.crewDifficulty=value;saveSettings(settings);renderCrewSetup();};
$('crew-pilot-style').onchange=()=>{const value=$('crew-pilot-style').value;if(!isCrewPilotStyle(value))return;settings.pilotStyle=value;saveSettings(settings);renderCrewSetup();};
$('launch-crew-solo').onclick=launchSoloCrew;
$('crew-with-friends').onclick=()=>{lobbyCrewAircraft=soloCrewAircraft;lobbyCrewSeat=soloCrewSeat;lobbyPilotMode='ai';lobbyCrewOptions=normalizeCrewOptions(settings);$('room-mode').value='crew';if(team.code&&team.isHost&&team.roomState==='lobby')team.configure({...roomConfig(),missionId:crewMissionId(soloCrewAircraft)});updateRoom();showScreen('squadron');};
$('crew-flight-style').onchange=()=>{if(!isSharedCrew()||!paused||!sim.worldAuthority||coop&&!team.isHost)return;const style=$('crew-flight-style').value;if(setSharedCrewPilotStyle(sim,style,localCrewId())){updateCrewCommands();updateCrewHUD();if(coop)team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});}};
$('crew-withdraw').onclick=()=>{if(!isSharedCrew()||!paused||!sim.worldAuthority||coop&&!team.isHost)return;if(requestCrewWithdrawal(sim)){updateCrewCommands();updateHUD();if(coop)team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});toast('Withdrawal planned. Resume to fly through the return gate.',4500);}};
$('operations-button').onclick=openOperations;$('flight-log-button').onclick=openFlightLog;
$$('[data-operation-group]').forEach(button=>button.onclick=()=>{const group=button.dataset.operationGroup;if(operationGroup(selectedOperation)===group)return;selectedOperation=OPERATIONS.find(m=>operationGroup(m)===group)||selectedOperation;renderOperations();});
$('operation-list').onclick=e=>{const button=e.target.closest('[data-operation]');if(!button)return;const mission=getOperation(button.dataset.operation);if(!mission)return;selectedOperation=mission;renderOperations();if(innerWidth<=760)$('operation-detail').scrollIntoView?.({block:'start'});};
$('launch-operation').onclick=()=>{const mission=structuredClone(selectedOperation);if(mission.theater||mission.bossEncounter||mission.crisis)mission.loadout=$('operation-systems-loadout').value||'balanced';startMission(mission);};
$('flight-log-content').onclick=e=>{if(e.target.closest('[data-log-operations]'))openOperations();};
$('debrief-operations').onclick=openOperations;$('debrief-logbook').onclick=openFlightLog;
for(const [id,direction] of [['hangar-prev',-1],['hangar-next',1]]){const button=$(id);if(button)button.onclick=()=>browseHangar(direction);}
const hangarFly=$('hangar-fly');if(hangarFly)hangarFly.onclick=()=>{selectedAircraft=hangarAircraft[hangarIndex];renderFree();showScreen('free');};
$('era-filters').onclick=e=>{const b=e.target.closest('[data-era]');if(b){eraFilter=b.dataset.era;renderCampaign();}};
$('mission-list').onclick=e=>{const b=e.target.closest('[data-mission]');if(b){selectedMission=missionOf(b.dataset.mission);renderCampaign();}};
$('aircraft-list').onclick=e=>{const b=e.target.closest('[data-aircraft]');if(b){selectedAircraft=AIRCRAFT[b.dataset.aircraft];renderFree();}};
$('room-mission').innerHTML='<optgroup label="Crisis campaign, theaters and boss encounters">'+OPERATIONS.filter(m=>m.theater||m.bossEncounter||m.crisis).map(m=>`<option value="${escapeHTML(m.id)}">${escapeHTML(m.title)}</option>`).join('')+'</optgroup><optgroup label="Campaign">'+MISSIONS.map(m=>`<option value="${escapeHTML(m.id)}">${String(m.number).padStart(2,'0')} · ${escapeHTML(m.title)}</option>`).join('')+'</optgroup>';
$('room-mission').value=MISSIONS[0].id;
$('room-aircraft').innerHTML=Object.values(AIRCRAFT).map(a=>`<option value="${escapeHTML(a.id)}">${escapeHTML(a.name)}${a.id==='ac130'?' · crew guns':!a.gun&&!a.missiles&&!a.bombs?' · unarmed':''}</option>`).join('');
$('room-aircraft').value=lobbyAircraft;$('room-start').value=lobbyStart;
$('room-crew-aircraft').innerHTML=crewAircraftOptions(lobbyCrewAircraft);$('room-crew-pilot').value=lobbyPilotMode;
$('room-crew-difficulty').innerHTML=crewDifficultyOptions(lobbyCrewOptions.crewDifficulty);$('room-crew-style').innerHTML=crewPilotStyleOptions(lobbyCrewOptions.pilotStyle);
$('room-crew-aircraft').onchange=()=>{lobbyCrewAircraft=$('room-crew-aircraft').value;submitRoomConfiguration();};
$('room-crew-pilot').onchange=()=>{lobbyPilotMode=$('room-crew-pilot').value;submitRoomConfiguration();};
$('room-crew-difficulty').onchange=()=>{if(!isCrewDifficulty($('room-crew-difficulty').value))return;lobbyCrewOptions={...lobbyCrewOptions,crewDifficulty:$('room-crew-difficulty').value};submitRoomConfiguration();};
$('room-crew-style').onchange=()=>{if(!isCrewPilotStyle($('room-crew-style').value))return;lobbyCrewOptions={...lobbyCrewOptions,pilotStyle:$('room-crew-style').value};submitRoomConfiguration();};
$('room-crew-seat').onchange=()=>{const chosen=$('room-crew-seat').value;if(team.code){team.selectCrewSeat(chosen);}else lobbyCrewSeat=chosen;setText('room-crew-seat-note',crewSeatDescription(lobbyCrewAircraft,chosen));};
for(const id of ['room-mode','room-map','room-duration','room-lives','room-mission'])$(id).onchange=submitRoomConfiguration;
$('room-aircraft').onchange=()=>{lobbyAircraft=$('room-aircraft').value;previewRoomMission();if(team.code)team.setLoadout(lobbyAircraft,lobbyStart,lobbyPayload,lobbyLoadout);};
$('room-start').onchange=()=>{lobbyStart=$('room-start').value;previewRoomMission();if(team.code)team.setLoadout(lobbyAircraft,lobbyStart,lobbyPayload,lobbyLoadout);};
for(const prefix of ['free','operation'])$(prefix+'-systems-loadout').onchange=()=>{settings.loadout=$(prefix+'-systems-loadout').value;saveSettings(settings);refreshLoadoutChoice(prefix,prefix==='free'?selectedAircraft:aircraftOf(selectedOperation),settings.loadout);};
$('room-systems-loadout').onchange=()=>{lobbyLoadout=$('room-systems-loadout').value;previewRoomMission();if(team.code)team.setLoadout(lobbyAircraft,lobbyStart,lobbyPayload,lobbyLoadout);};
$('free-payload').onchange=()=>refreshPayloadChoice('free',selectedAircraft.id,$('free-payload').value);
$('room-payload').onchange=()=>{lobbyPayload=$('room-payload').value;previewRoomMission();if(team.code)team.setLoadout(lobbyAircraft,lobbyStart,lobbyPayload,lobbyLoadout);};
$('free-start').onchange=()=>updateCarrierWarning('free-carrier-warning',selectedAircraft,$('free-start').value==='carrier',$('free-start').value==='carrier'?buildFreeMission():null);previewRoomMission();
$('create-room').onclick=async()=>{setConnectBusy(true);ready=false;try{const config=roomConfig();await team.create($('callsign').value.trim()||'Pilot',roomMissionId(config),{config,seat:config.mode==='crew'?lobbyCrewSeat:undefined,aircraft:lobbyAircraft,startMode:lobbyStart,payload:lobbyPayload,loadout:lobbyLoadout});updateRoom();}catch(e){toast(e.message||'Could not create squadron.');}finally{setConnectBusy(false);}};
$('join-room').onclick=async()=>{const code=$('room-code').value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code)){toast('Enter the six-character squadron code.');return;}setConnectBusy(true);ready=false;try{await team.join(code,$('callsign').value.trim()||'Pilot',{aircraft:lobbyAircraft,startMode:lobbyStart,payload:lobbyPayload,loadout:lobbyLoadout});updateRoom();}catch(e){toast(e.message||'Could not join squadron.');}finally{setConnectBusy(false);}};
$('ready-room').onclick=()=>{ready=!ready;team.ready(ready);updateRoom();};$('start-room').onclick=()=>team.start(team.missionId||roomMissionId());$('leave-room').onclick=()=>{coop=false;team.leave();ready=false;sim=null;activeStart=null;updateRoom();};
$('roster').onclick=e=>{const button=e.target.closest('[data-wingmate]');if(button&&team.isHost)team.assignWingmate(button.dataset.wingmate);};
$('scoreboard-button').onclick=e=>{if(e?.detail)$('scoreboard-button').blur();setScoreboard(!scoreboardOpen);};$('close-scoreboard').onclick=()=>setScoreboard(false);$('spectate-previous').onclick=()=>cycleSpectator(-1);$('spectate-next').onclick=()=>cycleSpectator(1);$('respawn-button').onclick=e=>{if(e?.detail)$('respawn-button').blur();respawnLocal();};
$('debrief-room').onclick=()=>{if(team.isHost){team.returnToLobby();return;}closeDialogs();paused=false;updateRoom();showScreen('squadron');};
$('copy-room').onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('squadron',team.code);try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)await navigator.share({title:'Fly with me · SKYWARD',url:String(url)});else{await navigator.clipboard.writeText(String(url));toast('Invite link copied.');}}catch{toast('Squadron code: '+team.code,7000);}};
$$('[data-open-settings]').forEach(b=>b.onclick=openSettings);$('close-settings').onclick=closeSettings;$('done-settings').onclick=closeSettings;
$$('[data-open-controls]').forEach(b=>b.onclick=openControlGuide);$('close-controls').onclick=closeControlGuide;
$('controls-dialog').addEventListener('cancel',event=>{event.preventDefault();closeControlGuide();});
$$('[data-settings-tab]').forEach(b=>b.onclick=()=>{audio.stopEnginePreview?.();settingsTab=b.dataset.settingsTab;renderSettings();});
$('settings-content').addEventListener('click',e=>{
  const button=e.target.closest('[data-binding]');
  if(button){bindingCapture=button.dataset.binding;controls.clear();gunnerControls.clear();refreshBindingButtons();const info=bindingInfo(bindingCapture),action=info.actions.find(a=>a.id===info.id);bindingFeedback(`Press a key for ${action.label}. Escape cancels.`);return;}
  if(e.target.closest('#cancel-binding')){cancelBindingCapture('Key change cancelled.');return;}
  if(e.target.closest('#reset-keybindings')){cancelBindingCapture();controls.clear();settings.keyBindings={...DEFAULT_KEY_BINDINGS};updateSettings();refreshBindingButtons();bindingFeedback('Default keyboard controls restored. '+(settingsSaved?'Saved.':'Applied for this tab; this browser could not save the change.'));}
  if(e.target.closest('#reset-gunner-bindings')){cancelBindingCapture();gunnerControls.clear();settings.gunnerBindings={...DEFAULT_GUNNER_BINDINGS};updateSettings();refreshBindingButtons();bindingFeedback('Default gunner keys restored. '+(settingsSaved?'Saved.':'Applied for this tab.'));}
  if(e.target.closest('#reset-touch-controls')){controls.clear();for(const key of ['stickSize','buttonSize','offsetX','offsetY','sensitivity','deadZone','controlOpacity','leftHanded','touchPitch'])settings[key]=DEFAULTS[key];updateSettings();renderSettings();toast('Touch controls restored.');}
  if(e.target.closest('#reset-camera')){for(const key of ['camera','chaseZoom','fov','mouseLookSensitivity','mouseLookInvertX','mouseLookInvertY','keepLookAngle','reducedMotion'])settings[key]=DEFAULTS[key];cameraInput.cancel();updateSettings();renderSettings();toast('Camera preferences restored.');}
  if(e.target.closest('#reset-instruments')){for(const key of ['showAttitude','showVerticalSpeed','showPitchLadder','instrumentScale','instrumentOpacity','highContrast','largeText','units'])settings[key]=DEFAULTS[key];updateSettings();renderSettings();toast('Instrument preferences restored.');}
});
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'&&!$('camera-panel').hidden){e.preventDefault();e.stopImmediatePropagation();setCameraPanel(false,true);return;}
  if(screen==='flight'&&!$('settings-dialog').open&&!$('pause-dialog').open&&!$('controls-dialog').open&&(scoreboardOpen||isSpectating())){if(e.repeat)return;if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(scoreboardOpen)setScoreboard(false);else pauseFlight();return;}if(isSpectating()&&[settings.keyBindings.camera,settings.keyBindings.centerView].includes(e.code)){e.preventDefault();handleAction(e.code===settings.keyBindings.camera?'camera':'centerView');return;}}
  if(!bindingCapture||!$('settings-dialog').open)return;
  if(e.ctrlKey||e.metaKey||e.altKey){cancelBindingCapture('Key change cancelled. Choose a single key without Control, Command or Alt.');return;}
  e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
  if(e.code==='Escape'){cancelBindingCapture('Key change cancelled.');return;}
  if(!isBindableKey(e.code)){bindingFeedback('That key is reserved for the browser. Choose another key, or press Escape to cancel.');return;}
  const info=bindingInfo(bindingCapture),action=info.actions.find(a=>a.id===info.id),previous=settings[info.scope][action.id],bindingId=bindingCapture;
  const conflict=info.actions.find(a=>a.id!==action.id&&settings[info.scope][a.id]===e.code);
  settings[info.scope]={...settings[info.scope],[action.id]:e.code};
  if(conflict)settings[info.scope][conflict.id]=previous;
  controls.clear();gunnerControls.clear();bindingCapture=null;updateSettings();refreshBindingButtons();
  bindingFeedback(`${action.label}: ${bindingLabel(bindingId)}.${conflict?` ${conflict.label} moved to ${formatKeyCode(settings[info.scope][conflict.id])}.`:''} ${settingsSaved?'Saved.':'Applied for this tab; this browser could not save the change.'}`);
},true);
document.addEventListener('pointerdown',e=>{
  if(bindingCapture&&!e.target.closest('[data-binding],#cancel-binding'))cancelBindingCapture('Key change cancelled.');
  if(!$('camera-panel').hidden&&!e.target.closest('#camera-panel,#camera-button'))setCameraPanel(false);
  if($('flight-screen').classList.contains('aircraft-controls-open')&&!e.target.closest('#flight-actions,#weapon-actions,#aircraft-controls-toggle,#aircraft-systems-panel'))setAircraftTray(false);
},true);
window.addEventListener('blur',()=>{cameraInput.cancel();if(bindingCapture)cancelBindingCapture('Key change cancelled.');});
$('settings-content').addEventListener('input',e=>{
  const target=e.target,key=target.dataset.setting;
  if(['engine-preview-aircraft','engine-preview-view'].includes(target.id)){audio.stopEnginePreview?.();setText('engine-preview-status','');}
  if(!key)return;
  settings[key]=target.type==='checkbox'?target.checked:target.type==='range'?Number(target.value):target.value;
  if(key==='camera')cameraInput.cancel();
  updateSettings();
  const output=$('settings-content').querySelector(`[data-output="${key}"]`);
  if(output)output.textContent=`${settings[key]}${output.dataset.suffix||''}`;
  if(key==='sound'&&settings.sound)audio.unlock();
  if(key==='leftHanded'||key==='touchPitch'){controls.clear();renderSettings();}
});
$('reset-settings').onclick=()=>{cancelBindingCapture();controls.clear();settings=normalizeSettings(DEFAULTS);updateSettings();renderSettings();toast('Preferences reset. Your logbook is unchanged.');};
$('settings-dialog').addEventListener('cancel',e=>{e.preventDefault();if(bindingCapture)cancelBindingCapture('Key change cancelled.');else closeSettings();});$('pause-dialog').addEventListener('cancel',e=>{e.preventDefault();resumeFlight();});
$('aircraft-controls-toggle').onclick=()=>{audio.unlock();setAircraftTray(!$('flight-screen').classList.contains('aircraft-controls-open'));};
$('flight-nav-toggle').onclick=()=>{audio.unlock();const open=!$('flight-screen').classList.contains('flight-nav-open');setAircraftTray(false);setNavigationTray(open);};
$('pause-room').onclick=()=>{if(coop&&team.isHost)team.returnToLobby();};
$('pause-checkpoint').onclick=$('debrief-checkpoint').onclick=restoreCheckpoint;
$('pause-button').onclick=pauseFlight;$('resume-button').onclick=resumeFlight;$('pause-home').onclick=goHome;$('pause-restart').onclick=retryFlight;
$('theme-button').onclick=()=>{settings.theme=settings.theme==='night'?'day':'night';updateSettings();};
$('sound-button').onclick=()=>{settings.sound=!settings.sound;updateSettings();audio.unlock();};
function bindFlightButton(button,action){button.onclick=event=>{if(event?.detail)button.blur();handleAction(action);};}
$('camera-button').onclick=event=>{if(event?.detail)$('camera-button').blur();setCameraPanel($('camera-panel').hidden);};
$('close-camera').onclick=event=>setCameraPanel(false,!event?.detail);
$('camera-setup').onclick=()=>{settingsTab='camera';openSettings();};
$('center-camera').onclick=event=>{cameraInput.cancel();setCameraPanel(false,!event?.detail);};
$('camera-distance').addEventListener('input',e=>setChaseZoom(Number(e.target.value)));
for(const button of $$('[data-camera-mode]'))button.onclick=event=>{chooseCamera(button.dataset.cameraMode);if(event?.detail)button.blur();};
bindFlightButton($('startup-button'),'startup');
for(const button of $$('[data-action]'))bindFlightButton(button,button.dataset.action);
$('dismiss-hint').onclick=()=>{hintDismissed=true;$('flight-hint').hidden=true;};$('abort-finale').onclick=()=>handleAction('abort');
$('retry-mission').onclick=retryFlight;$('next-mission').onclick=()=>{const crisisNext=getOperation(sim?.mission.crisis&&sim.mission.operation?.nextId);if(crisisNext){selectedOperation=crisisNext;openOperations();return;}const next=MISSIONS[(sim?.mission.number||1)];if(next)openCampaign(next);else goHome();};
for(const button of $$('[data-gun-seat]'))button.onclick=()=>{if(isGunner()&&!paused&&!remotePaused)gunnerControls.selectSeat(button.dataset.gunSeat);};
$('gunner-capture').onclick=()=>{if(!isGunner()||!gunnerControls.active)return;$('gunner-capture').blur();gunnerControls.requestPointerLock();updateCrewPointerUI();};
$('gunner-zoom').onclick=()=>gunnerControls.toggleZoom();$('gunner-centre').onclick=()=>gunnerControls.recenter();$('gunner-target').onclick=selectCrewTarget;
$('crew-secondary-action').onclick=()=>submitCrewAction('mark');$('crew-radar-action').onclick=()=>submitCrewAction('radar');$('crew-defense-action').onclick=()=>submitCrewAction('countermeasure');
function restoreCheckpoint(){
  if(!sim||coop||!sim.canRestoreCheckpoint||!sim.restoreCheckpoint())return;
  closeDialogs();paused=remotePaused=false;endHandled=false;destructionAt=null;lastStatus='flying';hintDismissed=false;seenEvents.clear();controls.clear();controls.setThrottle(sim.player.throttle||0);cameraInput.cancel();combatFeedback.reset(sim);paintCombatFeedback(null);nuclearFeedback.reset(sim);nuclearOverlay.paint(null);debriefAt=null;flightClock.reset();presentation.reset(sim);renderView=presentation.sample(1);renderer.loadMission(sim.mission,currentAircraft());
  flightRunId=globalThis.crypto?.randomUUID?.()||'checkpoint-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);flightRecordResult=null;flightRecordEligible=false;lastFrame=lastRoundFrame=performance.now();lastFlightGraphics=null;resetFrameSample();showScreen('flight');updateHUD();toast('Checkpoint restored. This recovery flight does not set a medal record.');
}
function retryFlight(){
  if(!sim)return;
  if(coop){
    if(team.isHost){team.start(team.missionId||sim.mission.id);return;}
    if(!isCrewFlight()&&sim.status==='flying'){toast('Your flight lead can regroup the squadron in the room.');return;}
    closeDialogs();paused=false;setFlightInputs(false);updateRoom();showScreen('squadron');return;
  }
  if(isSharedCrew()){startMission(sim.mission,{role:crewRole,startData:activeStart});return;}
  startMission(sim.mission);
}
document.addEventListener('visibilitychange',()=>{resetFrameSample();if(document.hidden){cameraInput.cancel();audio.stopEnginePreview?.();if(bindingCapture)cancelBindingCapture('Key change cancelled.');if(screen==='flight'&&!paused)pauseFlight();}else{lastFrame=performance.now();flightClock.reset();if(sim)presentation.reset(sim);}});
window.addEventListener('resize',()=>{renderer?.resize();resetFrameSample();if($('graphics-status'))setText('graphics-status',graphicsStatus());cameraInput.cancel();setCameraPanel(false);setAircraftTray(false);markerBoundsDirty=true;refreshKeyboardHints();refreshTouchHints();measureHangarFrame();});
window.addEventListener('scroll',scheduleHangarMeasurement,{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(scheduleHangarMeasurement,()=>{});

function currentGraphics(){
  return {backend:renderer?.backend,quality:settings.quality,viewportWidth:innerWidth,viewportHeight:innerHeight,
    devicePixelRatio:globalThis.devicePixelRatio||1,bufferWidth:renderer?.canvas.width||0,bufferHeight:renderer?.canvas.height||0};
}
function graphicsStatus(){
  const current=currentGraphics(),label=current.backend==='software'?'Canvas compatibility (WebGL unavailable)':'WebGL';
  const adapter=renderer?.getGraphicsAdapter?.();
  const size=sample=>`${sample.viewportWidth}×${sample.viewportHeight} viewport at ${sample.devicePixelRatio}× DPR · ${sample.bufferWidth}×${sample.bufferHeight} 3D buffer`;
  const latest=lastFlightGraphics;
  const result=latest?` Last flight (${latest.quality}, ${size(latest)}): ${latest.fps.toFixed(1)} FPS · ${latest.p95.toFixed(1)} ms p95 frame time · ${latest.work.toFixed(1)} ms average app work.`:'';
  return `Skyward v${VERSION} · ${label}${adapter?' · '+adapter:''} · ${current.quality} · ${size(current)}.${result}`;
}
async function copyGraphicsStatus(){
  try { await navigator.clipboard.writeText(graphicsStatus());toast('Graphics report copied.'); }
  catch { toast('Select the graphics report text to copy it.'); }
}
function resetFrameSample(){ flightFrameTimes.length=0;frameSampleSeconds=frameSampleWork=0; }
function recordFrame(elapsed,work,active){
  if(!active||document.hidden||elapsed<=0){resetFrameSample();return;}
  flightFrameTimes.push(elapsed*1000);frameSampleSeconds+=elapsed;frameSampleWork+=work;
  if(frameSampleSeconds<1&&flightFrameTimes.length<240)return;
  const count=flightFrameTimes.length;
  flightFrameTimes.sort((a,b)=>a-b);
  lastFlightGraphics={...currentGraphics(),fps:count/frameSampleSeconds,work:frameSampleWork/count,p95:flightFrameTimes[Math.ceil(count*.95)-1]};
  const canvas=renderer.canvas;
  canvas.dataset.fps=lastFlightGraphics.fps.toFixed(1);
  canvas.dataset.frameWorkMs=lastFlightGraphics.work.toFixed(1);
  canvas.dataset.frameP95Ms=lastFlightGraphics.p95.toFixed(1);
  resetFrameSample();
}

function frame(now){
  requestAnimationFrame(frame);const elapsed=Math.max(0,(now-lastFrame)/1000),roundElapsed=Math.max(0,(now-lastRoundFrame)/1000),dt=Math.min(elapsed,.1);lastFrame=lastRoundFrame=now;
  if(!renderer)return;
  const workStart=performance.now();let running=false;
  if(screen==='flight'&&sim){
    const remote=coop?team.samplePlayers():[];
    if(coop){if(sim.setRemotePlayers)sim.setRemotePlayers(remote);else sim.remotePlayers=remote;}
    const connectionHold=coop&&(team.paused||team.hostStale||!team.connected);
    setFlightInputs(!paused&&!remotePaused&&!connectionHold);
    audio.setActive((!paused&&!remotePaused&&!connectionHold)||now<audioPreviewUntil);
    running=(!paused||isArenaFlight()||isSpectating())&&!remotePaused&&!connectionHold&&sim.status==='flying';
    if(running){
      if(coop&&team.isHost&&isArenaFlight())sim.advanceRoundTime(roundElapsed);
      if(isSharedCrew()){
        const input=isGunner()?gunnerControls.read(dt):{seat:'pilot',...controls.read(dt)};
        submitCrewInput(input);
        if(sim.worldAuthority)flightClock.advance(elapsed,step=>{presentation.capture(sim);sim.step(step,{roll:0,pitch:0,yaw:0,throttle:sim.player.throttle,fire:false});});
      }else if(isGunner()){
        const input=gunnerControls.read(dt);team.sendCrewInput(input);
      }else{
        let input={roll:0,pitch:0,yaw:0,throttle:sim.player.throttle,fire:false};
        flightClock.advance(elapsed,step=>{input=!paused&&!scoreboardOpen&&!isSpectating()?controls.read(step):{roll:0,pitch:0,yaw:0,throttle:sim.player.throttle,fire:false};presentation.capture(sim);sim.step(step,input);});
        if(input.fire&&!sim.player.bailout&&sim.aircraft.gun&&sim.player.ammo>0&&sim.player.gunHeat<1){audio.cue('gun');if(coop&&!team.isHost&&now-lastRemoteFire>110){team.sendAction({name:'fire',targetId:sim.targetId,lifeId:sim.player.lifeId});lastRemoteFire=now;}}
      }
      syncLifeState();
      if(isCrewFlight())for(const station of isSharedCrew()?getCrewStations(sim.mission.aircraft):GUNSHIP_STATIONS){const count=sim.crew.stations[station.id]?.shots||0;if((!station.kind||station.kind==='gunner')&&count>(crewShotsSeen[station.id]||0))audio.cue(station.id==='105mm'?'heavycannon':station.id==='40mm'?'cannon':'gun');crewShotsSeen[station.id]=count;}
    }else {flightClock.reset();if(!isCrewReplica())presentation.capture(sim);}
    if(sim.status!=='flying')setFlightInputs(false);
    if(coop&&team.connected){
      if(isCrewFlight()?team.isHost:!isGunner())team.sendPose(sim.player);
      if(!team.isHost&&!isCrewFlight()&&(sim.player.crashed||sim.player.health<=0)&&sim.localParticipant?.alive!==false&&now-lastCrashNotice>=500){team.sendAction({name:'crash',lifeId:sim.player.lifeId});lastCrashNotice=now;}
      if(team.isHost&&now-lastWorld>=100){team.sendWorld({...sim.getSnapshot(),teamPaused:sharedWorldPaused()});lastWorld=now;}
    }
    renderView=presentation.sample(isCrewReplica()?clamp((now-lastCrewSnapshot)/100,0,1):running&&sim.status==='flying'?flightClock.alpha:1);
    if(isCrewReplica()&&!connectionHold){const pilot=team.samplePilot();if(pilot)Object.assign(renderView.player,pilot);}
    const watch=spectatorPose(remote),visibleRemote=remote.filter(p=>sim.participants?.get?.(p.id)?.alive!==false&&p.health!==0).map(p=>{
      const participant=sim.participants?.get?.(p.id);
      return participant?{...p,team:participant.team,bailout:participant.pose?.bailout}:p;
    });
    const feedback=combatFeedback.update(sim,dt,{listener:watch||sim.player,camera:renderer.camera,reducedMotion:settings.reducedMotion,nuclearFlash:false,suspended:paused||remotePaused||connectionHold,spectating:isSpectating()});
    paintCombatFeedback(feedback);for(const cue of feedback.cues)audio.cue(cue.kind,cue.details);
    const camera=isGunner()?'gunner':isDescending()?'chase':settings.camera;
    audio.update(watch?{player:watch,mission:sim.mission,aircraft:getAircraft(watch.aircraft)}:sim,dt,{camera});
    const destroyed=sim.status==='failed'&&(sim.player.health<=0||sim.player.crashed);
    if(destroyed&&destructionAt===null)destructionAt=now;
    if(destructionAt!==null)for(const effect of renderView.effects||[])effect.age+=Math.max(0,(now-destructionAt)/1000);
    renderer.render(renderView,dt,{camera,gunner:isGunner()?gunnerControls.read(0):null,lookX:cameraInput.x,lookY:cameraInput.y,chaseZoom:settings.chaseZoom/100,combatKick:feedback.kick,remotePlayers:visibleRemote,frameSeconds:running&&!paused&&!document.hidden?elapsed:undefined,...(watch?{player:watch,playerId:watch.id}:{})});
    const nuclearState=nuclearFeedback.update(sim,dt,{listener:watch||sim.player,camera:renderer.camera,settings,suspended:paused||remotePaused||connectionHold,spectating:isSpectating()});
    nuclearOverlay.paint(nuclearState);audio.setRadiation(nuclearState.geigerLevel,dt,{suspended:paused||remotePaused||connectionHold});
    flightInstruments.update(watch||renderView.player,settings,{camera,visible:sim.status==='flying'&&!isGunner()&&!isDescending()&&(!isSpectating()||!!watch)});
    if(now-lastHud>90){updateHUD();paintCrisisAlert();lastHud=now;markerBoundsDirty=true;}
    updateMarkers(renderView);
    if(sim.status!=='flying'&&!endHandled&&(!destroyed||now-destructionAt>=1250))finishFlight();
  }else if(screen==='debrief'&&sim){if(coop&&team.isHost&&team.connected&&now-lastWorld>=100){team.sendWorld({...sim.getSnapshot(),teamPaused:false});lastWorld=now;}renderView=presentation.sample(1);const aftermathStart=destructionAt??debriefAt;if(aftermathStart!==null)for(const effect of renderView.effects||[])effect.age+=Math.max(0,(now-aftermathStart)/1000);renderer.render(renderView,dt,{camera:'cinematic',lookX:0,lookY:0,remotePlayers:[]});}
  else if(screen==='home'){renderer.renderMenu(now/1000,hangarAircraft[hangarIndex],hangarPreviewOptions);}
  else {renderer.renderMenu(now/1000,screen==='free'?selectedAircraft:screen==='crew'?getAircraft(soloCrewAircraft):hangarAircraft[0]);}
  recordFrame(elapsed,performance.now()-workStart,running&&!paused);
}

try{
  try {renderer=new FlightRenderer($('view'),settings);renderer.backend='webgl';}
  catch(graphicsError){console.warn('WebGL unavailable; using software 3D.',graphicsError.message);const view=$('view'),replacement=view.cloneNode(false);view.replaceWith(replacement);renderer=new SoftwareFlightRenderer(replacement,settings);}
  cameraInput.attach(renderer.canvas);
  renderer.canvas.dataset.renderer=renderer.backend;renderer.canvas.dataset.version=VERSION;
  renderer.resize();updateSettings();refreshHome();showScreen('home');
  const invite=new URL(location.href).searchParams.get('squadron');if(invite){$('room-code').value=invite.slice(0,6).toUpperCase();showScreen('squadron');}
  requestAnimationFrame(frame);
}catch(e){console.error('Skyward renderer startup',e);$('loading').hidden=true;$('render-error').hidden=false;$('render-error-text').textContent='The 3D renderer could not start. Reload this page, or open the link directly in Safari or Chrome. '+(e.message||'');}

// Read-only status for diagnostics and automated smoke checks; no gameplay bypass.
globalThis.SKYWARD={version:VERSION,get status(){return {screen,mission:sim?.mission.id,phase:sim?.phase,status:sim?.status,player:sim?{x:sim.player.x,y:sim.player.y,z:sim.player.z,speed:sim.player.speed,engine:sim.player.engine,onGround:sim.player.onGround,health:sim.player.health}:null,renderer:!!renderer,backend:renderer?.backend,fps:lastFlightGraphics?.fps||0,frameWorkMs:lastFlightGraphics?.work||0,frameP95Ms:lastFlightGraphics?.p95||0,graphics:currentGraphics(),lastFlightGraphics:lastFlightGraphics?{...lastFlightGraphics}:null,coop,crewRole,station:isGunner()?gunnerControls.seat:sim?.crew?.seat,paused,completed:Object.keys(progress.completed).length};}};
