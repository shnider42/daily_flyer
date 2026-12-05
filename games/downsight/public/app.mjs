import * as THREE from './vendor/three.module.js';
import {WEAPONS,MODES,getWeapon} from './content.mjs';
import {Firearm} from './sim.mjs';
import {BreathControl} from './breath.mjs';
import {RangeEquipment,opticalFov} from './equipment.mjs';
import {restoreBindings} from './bindings.mjs';
import {TARGET_TYPES,STEEL_THICKNESSES,STEEL_GRADES,getTargetDefinition} from './target-response.mjs';
import {createWeaponModel,createBinocularModel} from './weapons.mjs';
import {createRange} from './range.mjs';
import {RangeAudio,RecordedSampleBank} from './audio.mjs';
import {getWeaponAudioProfile} from './audio-profiles.mjs';
import {AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP,getSampleDescription} from './audio-samples.mjs';
import {RangeEffects} from './effects.mjs';
import {ShotSimulation,groupSize} from './ballistics.mjs';
import {GraphicsPolicy} from './graphics.mjs';
import {CompatibilityRenderer} from './compat-renderer.mjs';
import {TouchController} from './dfe-controls/input.mjs';
import {fitShooterLayout} from './dfe-controls/layout.mjs';
import {DOWNSIGHT_TOUCH_DEFAULTS,normalizeDownsightTouchSettings,restoreDownsightTouchSettings,cameraLookSensitivity,pageZoomScale,isPageMagnified} from './mobile-settings.mjs';
import {fitMobileOpticsLayout} from './mobile-optics-layout.mjs';

const VERSION='0.7.0';
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const coarse=matchMedia('(pointer: coarse)').matches;
const DEFAULTS={...DOWNSIGHT_TOUCH_DEFAULTS,sensitivity:.85,adsSensitivity:.42,fov:76,motion:.55,hudScale:1,volume:.65,shotVolume:1,handlingVolume:1,impactVolume:.85,ambientVolume:.38,ambienceVolume:.25,reverbVolume:.35,dynamicRange:'standard',condition:.96,zero:50,quality:'auto',steelThickness:8,steelGrade:'hardened',jams:true,showFps:false,touchMode:coarse};
const DEFAULT_KEYS={fire:'Mouse0',aim:'Mouse2',cycle:'KeyR',load:'KeyE',unload:'KeyQ',eject:'KeyX',clear:'KeyJ',inspect:'KeyI',safety:'KeyB',open:'KeyO',close:'KeyC',single:'KeyF',powder:'KeyP',ram:'KeyT',prime:'KeyV',freelook:'AltLeft',steady:'ShiftLeft',hearing:'KeyH',binoculars:'KeyZ',target:'KeyG',reset:'KeyN'};
const LABELS={fire:'Fire',aim:'Aim',cycle:'Cycle',load:'Load',unload:'Unload',eject:'Eject round',clear:'Clear jam',inspect:'Inspect',safety:'Virtual safety',open:'Open action',close:'Close action',single:'Load one',powder:'Charge',ram:'Ram',prime:'Prime',freelook:'Freelook',steady:'Hold breath',hearing:'Hearing protection',binoculars:'Binoculars',target:'Scorecard',reset:'Fresh target'};
function readSaved(key,fallback){try{return {...fallback,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{return {...fallback}}}
const savedSettings=readSaved('downsight.settings.v1',{});
const settings={...DEFAULTS,...savedSettings,...restoreDownsightTouchSettings(savedSettings)},bindings=restoreBindings(DEFAULT_KEYS,readSaved('downsight.bindings.v1',{}));
for(const k of Object.keys(DEFAULTS)){if(typeof DEFAULTS[k]==='number'&&(!Number.isFinite(settings[k])))settings[k]=DEFAULTS[k];}
if(!['auto','low','high'].includes(settings.quality))settings.quality='auto';
if(!['standard','wide','night'].includes(settings.dynamicRange))settings.dynamicRange='standard';
if(!STEEL_THICKNESSES.includes(settings.steelThickness))settings.steelThickness=8;
if(!STEEL_GRADES.some(grade=>grade.id===settings.steelGrade))settings.steelGrade='hardened';
for(const k of ['volume','shotVolume','handlingVolume','impactVolume','ambientVolume','ambienceVolume','reverbVolume'])settings[k]=clamp(settings[k],0,1);
Object.assign(settings,normalizeDownsightTouchSettings(settings));
function save(){try{localStorage.setItem('downsight.settings.v1',JSON.stringify(settings));localStorage.setItem('downsight.bindings.v1',JSON.stringify(bindings));}catch{}}
const canvas=$('scene'),scene=new THREE.Scene(),viewScene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(settings.fov,innerWidth/innerHeight,.12,1500),viewCamera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.012,12);
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});}catch(error){
  renderer=new CompatibilityRenderer({canvas});
  $('loading-message').textContent='Opening the compatibility renderer…';
}
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.autoClear=false;renderer.info.autoReset=false;
const graphics=new GraphicsPolicy(renderer,settings);graphics.resize();
const world=createRange(scene,{quality:settings.quality}),effects=new RangeEffects(scene),audio=new RangeAudio(settings);
audio.setSampleBank(new RecordedSampleBank(AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP));
audio.setListener({...world.spawn,yaw:0});
camera.position.set(world.spawn.x,world.spawn.y,world.spawn.z);
viewScene.add(new THREE.HemisphereLight(0xf8f0d7,0x3e4f4a,2.4));
const keyLight=new THREE.DirectionalLight(0xffdbab,3.2);keyLight.position.set(-3,5,2);viewScene.add(keyLight);
const rimLight=new THREE.DirectionalLight(0x89adb5,1.2);rimLight.position.set(2,1,-2);viewScene.add(rimLight);
const gunRoot=new THREE.Group();viewScene.add(gunRoot);
const equipment=new RangeEquipment(),breath=new BreathControl();
const binocularModel=createBinocularModel(),binocularRoot=new THREE.Group();
binocularRoot.position.copy(binocularModel.suggestedPosition);binocularRoot.add(binocularModel.group);binocularRoot.visible=false;viewScene.add(binocularRoot);
audio.setHearingProtection(false,{immediate:true});
const states=new Map();let weapon=getWeapon('remington700'),firearm,model;
let started=false,deskTab='range',isPlaying=false,recordingBinding=null,fireHeld=false,soundPreviewRequest=0;
let touchInput=null,touchFireHeld=false,toolsOpen=false,touchLayout=null;
const touchLook={x:0,y:0};
let yaw=0,pitch=-.002,freeYaw=0,freePitch=0,aimBlend=0,sightBlend=0,inspectBlend=0,recoil=0,cycleAnimation=0,loadAnimation=0,zoom=weapon.zoom||1;
let time=0,lastFrame=performance.now(),hudClock=0,perfClock=0,toastTimer=0,shotMessageTimer=0,hitTimer=0,pendingLadder=0,simAccumulator=0;
let stepTravel=0,stepPhase=0,operationBlend=0;
const keys=new Set(),move={x:0,y:0},position=new THREE.Vector3(world.spawn.x,world.spawn.y,world.spawn.z),baseQuat=new THREE.Quaternion(),headQuat=new THREE.Quaternion(),relativeQuat=new THREE.Quaternion(),heldQuat=new THREE.Quaternion(),direction=new THREE.Vector3(),muzzle=new THREE.Vector3(),temp=new THREE.Vector3();
const euler=new THREE.Euler(0,0,0,'YXZ');let freeTouch=false,steadyTouch=false;
let distance=50,targetType='paper',mode='practice',session;
const IMPACT_LABELS={plink:'Light strike',dent:'Dented',perforate:'Perforated',puncture:'Punctured',tear:'Torn',crack:'Cracked',shatter:'Shattered',chip:'Chipped',split:'Split',leak:'Leaking',burst:'Burst',thud:'Impact',char:'Charred',scorch:'Scorched',steam:'Steam burst',spall:'Surface spalled',resonate:'Plate resonating',fracture:'Fractured',crumple:'Crumpled','pass-through':'Through existing hole'};
function impactLabel(response){return IMPACT_LABELS[response?.outcome]||'Impact';}
function freshSession(){return {shots:0,hits:0,score:0,elapsed:0,impacts:[],completed:false,closing:false,startedClock:false,ladder:0,stageHits:0,steel:new Set(),lastFlight:0};}
session=freshSession();
const ballistics=new ShotSimulation({onImpact, onComplete:completeShot,onTravel:(start,end,projectileWeapon)=>effects.travel(start,end,projectileWeapon)});

function keyName(code){return ({Mouse0:'LMB',Mouse1:'MMB',Mouse2:'RMB',AltLeft:'Alt',AltRight:'R Alt',ShiftLeft:'Shift',ShiftRight:'R Shift',Space:'Space',Backquote:'`'})[code]||code.replace(/^Key|^Digit/,'');}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');toastTimer=3.5;}
function shotMessage(message){$('shot-message').textContent=message;$('shot-message').classList.add('show');shotMessageTimer=2.1;}
function isFreelook(){return freeTouch||keys.has(bindings.freelook);}
function isSteady(){return steadyTouch||keys.has(bindings.steady);}
function releasePlayerModes(){
  breath.release();breath.drainEvents();equipment.pause();
  audio.setHearingProtection(equipment.hearingProtection,{immediate:true});
  document.body.classList.remove('is-binoculars');binocularRoot.visible=false;
}
function setPlaying(value){isPlaying=value;fireHeld=false;keys.clear();resetTouch({clearModes:true});if(!value){setToolsOpen(false);releasePlayerModes();}$('touch-controls').hidden=!value||!settings.touchMode;$('touch-optics').hidden=true;simAccumulator=0;stepTravel=0;audio.setActive(value&&!document.hidden);lastFrame=performance.now();updatePageZoomNotice();if(value)refreshTouchLayout();}
function captureMouse(){if(!settings.touchMode&&isPlaying&&document.pointerLockElement!==canvas)canvas.requestPointerLock?.()?.catch?.(()=>toast('Click the range to capture the mouse.'));}
function syncDeskScrolling(){
  const root=document.documentElement,wasOpen=root.classList.contains('touch-desk-open'),open=!$('desk').hidden&&(settings.touchMode||coarse);
  root.classList.toggle('touch-desk-open',open);
  if(wasOpen&&!open)window.scrollTo({top:0,left:0,behavior:'instant'});
}
function toggleDesk(force){
  const open=force??$('desk').hidden;
  if(!open&&!canReturnToRange())return;
  $('desk').hidden=!open;$('hud').hidden=open||!started;$('touch-controls').hidden=open||!started||!settings.touchMode;
  syncDeskScrolling();
  document.body.classList.toggle('is-scoped',false);$('crosshair').style.opacity=0;
  if(open){document.exitPointerLock?.();setPlaying(false);$('close-desk').hidden=!started;$('start-button').textContent=started?'Return to the line':'Step to the line';$('new-session').hidden=!started;updateDesk();}
  else{setPlaying(true);audio.unlock();captureMouse();}
}
function setTab(tab){
  const changed=deskTab!==tab;soundPreviewRequest++;audio.stopPreview();$('sound-preview-status').textContent='';
  if(tab==='settings')requestAnimationFrame(refreshTouchLayout);deskTab=tab;
  for(const name of ['range','armory','controls','settings'])$(name+'-panel').hidden=name!==tab;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  if(changed&&document.documentElement.classList.contains('touch-desk-open'))window.scrollTo({top:Math.max(0,window.scrollY+$(tab+'-panel').getBoundingClientRect().top-$('desk-tabs').getBoundingClientRect().height-12),left:0,behavior:'instant'});
}
function equip(id,{reset=false}={}){
  soundPreviewRequest++;audio.stopPreview();$('sound-preview-status').textContent='';
  firearm?.cancelOperation('Firearm set down.');firearm?.drainEvents();breath.release();equipment.pause();
  const changed=weapon.id!==id;weapon=getWeapon(id);if(model){gunRoot.remove(model.group);model.dispose();}
  if(reset)states.delete(id);
  if(!states.has(id))states.set(id,new Firearm(weapon,{condition:settings.condition,jams:settings.jams,prepared:$('prepared').checked}));
  firearm=states.get(id);firearm.aiming=false;firearm.inspecting=false;model=createWeaponModel(weapon);gunRoot.add(model.group);zoom=weapon.zoom||1;aimBlend=inspectBlend=cycleAnimation=loadAnimation=recoil=0;
  if(changed&&started)resetSession({target:mode!=='practice'});updateDesk();renderArmory();renderActions();updateHud();
}
function updateDesk(){
  $('bench-name').textContent=weapon.name;$('bench-detail').textContent=`${weapon.caliber} · ${weapon.fictional?'Fictional prototype · ':''}${actionName(weapon.action,weapon.feed)}`;
  $('mode-description').textContent=MODES.find(m=>m.id===mode)?.description||'';
  $('mode-select').value=mode;$('distance-select').value=String(distance);$('target-select').value=targetType;
  $('distance-select').disabled=mode==='ladder';$('target-select').disabled=['grouping','ladder','steel'].includes(mode);
  updateTargetDetails();
  const key=`downsight.best.${mode}.${weapon.id}.${distance}`;let best;try{best=localStorage.getItem(key);}catch{}$('best-score').textContent=best?`Personal best at this distance: ${best} points.`:'';
}
function actionName(action,feed){return ({bolt:'Bolt action',lever:'Lever action',semi:'Semi-automatic',auto:feed==='belt'?'Belt-fed automatic':'Automatic',pump:'Pump action',muzzle:'Flintlock'})[action]||action;}
function resetSession({target=true}={}){ballistics.clear();effects.reset();session=freshSession();pendingLadder=0;if(mode==='ladder'){distance=25;world.setDistance(distance);}if(target)world.resetTargets();updateHud();updateDesk();}
function changeMode(value){mode=value;const m=MODES.find(x=>x.id===mode);if(['grouping','ladder','steel'].includes(mode)){targetType=m.targetType;world.setTargetType(targetType);}if(mode==='ladder'){distance=25;world.setDistance(distance);}resetSession();}
function changeDistance(value){distance=Number(value);world.setDistance(distance);resetSession();}
function setTarget(type){targetType=world.setTargetType(type);resetSession();}
function renderTargetChoices(){
  $('target-select').replaceChildren(...TARGET_TYPES.map(target=>{const option=document.createElement('option');option.value=target.id;option.textContent=target.label;return option;}));
  $('steel-grade').replaceChildren(...STEEL_GRADES.map(grade=>{const option=document.createElement('option');option.value=grade.id;option.textContent=grade.label;return option;}));
  $('steel-thickness').replaceChildren(...STEEL_THICKNESSES.map(value=>{const option=document.createElement('option');option.value=String(value);option.textContent=`${value} mm`;return option;}));
}
function targetSetupLabel(){
  const definition=getTargetDefinition(targetType);
  return targetType==='steel'?`${definition.label} · ${settings.steelThickness} mm ${settings.steelGrade}`:definition.label;
}
function updateTargetDetails(){
  const definition=getTargetDefinition(targetType);$('steel-options').hidden=targetType!=='steel';
  $('steel-thickness').value=String(settings.steelThickness);$('steel-grade').value=settings.steelGrade;
  $('target-description').textContent=`${definition.description} ${definition.count} ${definition.count===1?'target':'targets'} on this stand.`;
}
function targetDamageLabel(){
  const status=world.targetStatus;
  const damaged=(status?.targets||[]).filter(target=>target.hits>0);
  if(!damaged.length)return `${targetSetupLabel()} · fresh`;
  const broken=damaged.filter(target=>target.destroyed).length,holes=damaged.reduce((sum,target)=>sum+(typeof target.holes==='number'?target.holes:target.holes?.length||0),0);
  const outcomes=[...new Set(damaged.map(target=>IMPACT_LABELS[target.lastOutcome]).filter(Boolean))].slice(0,2).join(' / ');
  return `${targetSetupLabel()} · ${broken?`${broken} broken`:holes?`${holes} ${holes===1?'hole':'holes'}`:outcomes||'Marked'}`;
}
function start(){
  if(!canReturnToRange())return;
  if(!started){equipment.reset();breath.reset();audio.setHearingProtection(false,{immediate:true});equip(weapon.id,{reset:true});resetSession();started=true;yaw=0;pitch=Math.atan2(1.55-position.y,distance+position.z);}
  toggleDesk(false);
}
function processPlayerEvents(){
  for(const event of equipment.drainEvents()){
    if(event.type==='hearing-start')audio.foley('hearing',weapon,event);
    if(event.type==='hearing-contact')audio.setHearingProtection(event.worn);
    if(event.type==='hearing-end')shotMessage(event.worn?'Hearing protection on.':'Hearing protection off.');
    if(event.type==='binoculars')audio.foley('binoculars',weapon,event);
    if(event.type==='binocular-zoom')audio.foley('binocular-zoom',weapon,event);
  }
  for(const event of breath.drainEvents()){
    audio.foley('breath',weapon,event);
    if(event.phase==='exhausted'){
      steadyTouch=false;updateTouchModes();
      shotMessage('Breath released. Let your breathing settle.');
    }
  }
}
function useEquipment(action){
  if(firearm.operation){shotMessage('Finish the current handling action first.');return;}
  const result=action==='hearing'?equipment.toggleHearingProtection():equipment.setBinoculars(!equipment.binoculars);
  if(result.ok){fireHeld=touchFireHeld=false;keys.delete(bindings.fire);if(action==='binoculars'&&equipment.binoculars){freeTouch=false;keys.delete(bindings.freelook);updateTouchModes();}if(toolsOpen)setToolsOpen(false);processPlayerEvents();}
  shotMessage(result.message);updateHud();
}
function invoke(action){
  if(action==='target'){showScorecard();return;}
  if(settings.touchMode&&isPlaying&&!canReturnToRange())return;
  if(action==='reset'){world.resetTargets();session.impacts=[];toast('Fresh target. Session totals retained.');return;}
  if(['freelook','steady'].includes(action))return;
  if(action==='hearing'||action==='binoculars'){useEquipment(action);return;}
  if(equipment.snapshot.firearmBlocked){
    fireHeld=touchFireHeld=false;
    if(action==='aim'&&equipment.binoculars){equipment.setBinoculars(false);processPlayerEvents();}
    else shotMessage(equipment.hearingOperation?'Finish adjusting hearing protection first.':'Lower the binoculars to use the firearm.');
    return;
  }
  if(action==='fire'&&(session.completed||session.closing)){shotMessage(session.completed?'Session complete. Start a new scorecard at the range desk.':'Time is up. Letting the final shots land.');return;}
  if(action==='fire'&&pendingLadder){shotMessage('Stage complete. Waiting for the range to advance.');return;}
  if(action==='fire'&&mode==='grouping'&&session.shots>=5){shotMessage('Five shots fired. Waiting for the last impact.');return;}
  const result=firearm.perform(action);processEvents();
  if(result.ok&&toolsOpen)setToolsOpen(false);
  if(action==='fire'&&result.type==='blocked')return;
  if(result.type==='actionstart'){shotMessageTimer=0;$('shot-message').classList.remove('show');}
  else if(!['shot','aim','inspect'].includes(result.type))shotMessage(result.message);
  updateHud();
}
function processEvents(){
  for(const event of firearm.drainEvents()){
    if(event.type==='shot'){
      session.shots++;session.startedClock=true;
      camera.updateMatrixWorld();gunRoot.updateMatrixWorld(true);model.muzzle.getWorldPosition(muzzle);muzzle.applyQuaternion(camera.quaternion).add(position);
      direction.set(0,0,-1).applyQuaternion(baseQuat).multiplyScalar(settings.zero).add(position).sub(muzzle).normalize();const snapshot=firearm.snapshot;
      if(inspectBlend>.1){model.group.getWorldQuaternion(headQuat);direction.set(0,0,-1).applyQuaternion(headQuat).applyQuaternion(camera.quaternion).normalize();}
      const breathState=breath.snapshot;
      ballistics.fire(muzzle,direction,weapon,{aimed:snapshot.aiming,steady:breathState.holding&&breathState.settleProgress>.7,zero:inspectBlend>.1?0:settings.zero,heat:snapshot.heat});
      effects.shot(muzzle,direction,weapon);audio.shot(weapon,{event});recoil=Math.min(3,recoil+weapon.recoil);hitTimer=0;
      if(event.ejected)playEjection(event,.025);
    }else if(event.type==='dryfire'||event.type==='jam'){audio.mechanical(event,weapon);shotMessage(event.message);}
    else if(event.type==='mechanical'){audio.mechanical(event,weapon);if(event.ejected&&event.ejected!=='empty')playEjection(event,event.operationId?0:event.action==='clear'?.22:.10);}
    else if(event.type==='handling')audio.handling(event,weapon);
    else if(event.type==='actionstart'){fireHeld=touchFireHeld=false;}
    else if(event.type==='actionend'){
      if(event.action==='maintain'){settings.condition=firearm.condition;$('condition').value=settings.condition;$('condition-value').textContent=`${Math.round(settings.condition*100)}%`;save();}
      if(isPlaying)shotMessage(event.message);else if(event.action==='maintain')toast(event.message);
    }
    else if(event.type==='clip'){audio.mechanical(event,weapon);effects.eject(ejectionPosition(),new THREE.Vector3(0,0,-1).applyQuaternion(baseQuat),weapon,{kind:'clip'});}
    else if(event.type==='inspect')audio.mechanical(event,weapon);
    else if(event.type==='aim')audio.foley('aim',weapon,event);
  }
}
function walkingSurface(){return Math.abs(position.x)<=14.5&&position.z>=-.85&&position.z<=8.65?'concrete':'gravel';}
function playEjection(event,ejectionDelay){
  if(weapon.feed==='reservoir'||weapon.action==='muzzle')return;
  effects.eject(ejectionPosition(),new THREE.Vector3(0,0,-1).applyQuaternion(baseQuat),weapon,{kind:event.ejected==='live'?'live':'spent'});
  audio.foley('casing',weapon,{ejected:event.ejected,ejectionDelay,surface:walkingSurface()});
}
function ejectionPosition(){const p=new THREE.Vector3();if(model.parts.ejection)model.parts.ejection.getWorldPosition(p);else{p.set(.065,.015,-.08);model.group.localToWorld(p);}return p.applyQuaternion(camera.quaternion).add(position);}
function onImpact(hit,shot){
  effects.impact(hit,shot.weapon);
  const hitPosition=hit.point||hit.hitPoint;
  const impactDistance=hitPosition?Math.hypot(hitPosition.x-position.x,(hitPosition.y||0)-position.y,hitPosition.z-position.z):distance;
  audio.impact(hit.material,impactDistance,hit.score||0,{position:hitPosition,response:hit.response,weaponId:shot.weapon.id});
  if(hit.targetHit){hitTimer=.16;session.lastFlight=hit.flightTime;const center=hit.target?.center||hit.center||{x:0,y:1.55};const point=hit.point||hit.hitPoint;session.impacts.push({x:hit.localX??(point.x-center.x),y:hit.localY??(point.y-center.y),score:hit.score||0,caliber:shot.weapon.impact,shotId:shot.id,targetType:hit.target?.type||targetType,outcome:hit.response?.outcome,holeRadius:hit.response?.holeRadius||0,perforated:Boolean(hit.response?.perforated),destroyed:Boolean(hit.response?.destroyed)});if(session.impacts.length>250)session.impacts.shift();if(hit.targetId)session.steel.add(hit.targetId);else if(hit.target?.id)session.steel.add(hit.target.id);}
}
function completeShot(shot){
  if(shot.hit){session.hits++;session.score+=shot.score;session.stageHits++;const response=shot.impacts.at(-1)?.response;shotMessage(`${shot.score} POINTS · ${impactLabel(response)} · ${distance} m · ${(shot.elapsed*1000).toFixed(0)} ms flight`);}
  else shotMessage('Off target');
  if(mode==='grouping'&&session.shots>=5&&ballistics.shots.size===0)finishSession();
  if(mode==='ladder'&&session.stageHits>=3&&!pendingLadder){if(session.ladder>=4)finishSession();else pendingLadder=.8;}
  if(mode==='steel'&&session.steel.size>=5)finishSession();
  updateHud();
}
function finishSession(){
  if(session.completed)return;session.completed=true;fireHeld=false;
  const key=`downsight.best.${mode}.${weapon.id}.${distance}`;try{const old=Number(localStorage.getItem(key)||0);if(session.score>old)localStorage.setItem(key,String(session.score));}catch{}
  shotMessage(`SESSION COMPLETE · ${session.score} POINTS`);showScorecard();
}
function showScorecard(){
  if(!started)return;$('spotting').hidden=false;document.exitPointerLock?.();setPlaying(false);document.body.classList.remove('is-scoped');renderScorecard();
}
function closeScorecard(){
  if($('desk').hidden&&!canReturnToRange())return;
  $('spotting').hidden=true;if($('desk').hidden){setPlaying(true);audio.unlock();captureMouse();}
}
function renderScorecard(){
  const c=$('scorecard'),ctx=c.getContext('2d'),s=c.width;ctx.fillStyle='#e4ddc6';ctx.fillRect(0,0,s,s);
  ctx.fillStyle='#ddd3b9';for(let i=0;i<700;i++){const x=(i*173)%s,y=(i*397)%s;ctx.fillRect(x,y,1,2);}
  const scale=s*.43/.46625;
  for(let ring=10;ring>=1;ring--){ctx.beginPath();ctx.arc(s/2,s/2,s*.43*ring/10,0,Math.PI*2);ctx.fillStyle=ring<=3?'#28362d':'#ece4cc';ctx.fill();ctx.strokeStyle=ring<=3?'#bfc5ac':'#4d5a48';ctx.lineWidth=1.2;ctx.stroke();}
  ctx.beginPath();ctx.arc(s/2,s/2,s*.043,0,Math.PI*2);ctx.fillStyle='#ce7043';ctx.fill();
  ctx.font='17px Arial';ctx.fillStyle='#40513e';ctx.fillText('DOWNSIGHT  /  BLACKPINE RANGE',25,35);ctx.font='14px Arial';ctx.fillText(`${weapon.shortName||weapon.name}   ·   ${distance} m`,25,s-25);
  for(const p of session.impacts){const x=s/2+p.x*scale,y=s/2-p.y*scale;if(x<0||x>s||y<0||y>s)continue;const r=p.holeRadius?clamp(p.holeRadius*scale,1.5,22):2.5;ctx.beginPath();ctx.arc(x,y,r+2.8,0,Math.PI*2);ctx.fillStyle='#b9ab85';ctx.fill();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#1d231c';ctx.fill();}
  if(session.impacts.length){const p=session.impacts.at(-1),x=s/2+p.x*scale,y=s/2-p.y*scale;ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.strokeStyle='#e07642';ctx.lineWidth=2;ctx.stroke();}
  $('card-score').textContent=session.score;$('card-hits').textContent=`${session.hits} / ${session.shots}`;
  $('card-group').textContent=session.impacts.length>1?`${(groupSize(session.impacts)*1000).toFixed(0)} mm`:'—';
  $('card-summary').textContent=`${MODES.find(x=>x.id===mode)?.name} · ${distance} m · ${weapon.name}${session.completed?' · Complete':''}. ${targetType==='paper'?'Latest impact outlined in orange.':`Scorecard plots ${getTargetDefinition(targetType).label.toLowerCase()} contacts relative to each target. ${session.impacts.length?`Last contact: ${IMPACT_LABELS[session.impacts.at(-1).outcome]||'Impact'}.`:''}`}`;
}
function updateHud(){
  if(!firearm)return;const s=firearm.snapshot;
  $('gun-name').textContent=weapon.name;$('gun-caliber').textContent=`${weapon.caliber} · ${actionName(weapon.action,weapon.feed).toUpperCase()}`;
  $('state-status').textContent=s.status.toUpperCase();$('state-status').className=s.jammed?'jammed':s.ready?'':'empty';
  $('chamber-status').textContent=weapon.openBolt?'OPEN-BOLT SYSTEM':weapon.action==='muzzle'?(s.projectile?'PROJECTILE LOADED':'BARREL EMPTY'):`${s.chamber.toUpperCase()} CHAMBER`;
  $('feed-status').textContent=weapon.action==='muzzle'?'SINGLE SHOT':s.feedInserted?`${s.rounds} / ${s.capacity} ${s.feedLabel.toUpperCase()}`:`NO ${s.feedLabel.toUpperCase()}`;
  $('safety-state').textContent=`VIRTUAL SAFETY ${s.safety?'ON':'OFF'}`;$('condition-state').textContent=`CONDITION ${Math.round(s.condition*100)}%`;$('action-state').textContent=weapon.action==='muzzle'?'FLINTLOCK':`ACTION ${s.actionOpen?'OPEN':'CLOSED'}`;
  $('musket-state').hidden=weapon.action!=='muzzle';$('musket-state').textContent=`CHARGE ${s.powder?'●':'○'}  ·  PROJECTILE ${s.projectile?'●':'○'}  ·  SEATED ${s.rammed?'●':'○'}  ·  PRIME ${s.primed?'●':'○'}`;
  $('score-value').textContent=session.score;$('shot-count').textContent=session.shots;$('hit-count').textContent=session.hits;
  $('clock-wrap').hidden=mode!=='timed';$('clock').textContent=Math.max(0,Math.ceil(60-session.elapsed));
  $('session-tag').innerHTML=`${MODES.find(m=>m.id===mode)?.name.toUpperCase()} <span>${distance} m${mode==='ladder'?` · ${session.stageHits}/3`:''}</span>`;
  document.querySelectorAll('.action-button').forEach(b=>b.classList.toggle('active',(b.dataset.action==='aim'&&s.aiming)||(b.dataset.action==='inspect'&&s.inspecting)||(b.dataset.action==='safety'&&s.safety)));
  $('touch-aim').classList.toggle('active',s.aiming);$('touch-aim').setAttribute('aria-pressed',String(s.aiming));
  renderPlayerStatus(s,equipment.snapshot,breath.snapshot);
}
function renderPlayerStatus(s,e,b){
  const worn=e.hearingProtection;
  $('hearing-toggle').firstChild.textContent=worn?'Ears on ':'Ears off ';
  $('hearing-toggle').querySelector('kbd').textContent=keyName(bindings.hearing);
  $('binocular-toggle').querySelector('kbd').textContent=keyName(bindings.binoculars);
  for(const [id,on] of [['hearing-toggle',worn],['touch-hearing',worn],['binocular-toggle',e.binoculars],['touch-binoculars',e.binoculars]]){
    $(id).setAttribute('aria-pressed',String(on));$(id).classList.toggle('active',on);
  }
  $('touch-hearing').querySelector('span').textContent=e.hearingOperation?'Moving':worn?'On':'Off';
  $('touch-binoculars').querySelector('span').textContent=e.binoculars?`${e.binocularZoom}×`:'Down';
  $('hearing-status').textContent=worn?'HEARING PROTECTION ON':`HEARING PROTECTION OFF · ${settings.touchMode?'ACTIONS':keyName(bindings.hearing)}`;
  $('hearing-status').dataset.worn=String(worn);
  const op=e.hearingOperation||s.operation;
  $('action-progress').hidden=!op;
  if(op){
    $('action-label').textContent=op.label;
    $('action-phase').textContent=op.phaseLabel||(op.committed?'Return to grip':'Lift and position');
    $('action-time').textContent=`${Math.max(0,op.duration-op.elapsed).toFixed(1)} s`;
    $('action-fill').style.transform=`scaleX(${op.progress})`;
  }
  const showBreath=isPlaying&&(s.aiming||e.binoculars||b.holding||b.phase==='recovering'||b.phase==='exhausted');
  $('breath-status').hidden=!showBreath;
  $('breath-status').dataset.phase=b.phase;
  $('breath-label').textContent=b.holding?(b.settleProgress<1?'Settling breath':'BREATH HELD'):b.phase==='exhausted'?'Breath released':b.phase==='recovering'?'Recovering breath':'Breathing normally';
  $('breath-hint').textContent=b.holding?`${(b.reserve*b.maxHoldSeconds).toFixed(1)} s reserve`:b.requiresRelease?`Release ${settings.touchMode?'Hold breath':keyName(bindings.steady)} to recover`:b.phase==='recovering'?'Let your breathing settle':settings.touchMode?'Actions → Hold breath':`Hold ${keyName(bindings.steady)} to steady`;
  $('breath-fill').style.transform=`scaleX(${b.reserve})`;
  $('breath-status').querySelector('[role="meter"]').setAttribute('aria-valuenow',String(Math.round(b.reserve*100)));
}
function renderActions(){
  const ids=weapon.action==='muzzle'?['fire','aim','powder','load','ram','prime','unload','clear','inspect','safety']:['fire','aim','cycle','load','unload','eject','single','open','close','clear','inspect','safety'];
  const createAction=action=>{
    const b=document.createElement('button');b.className='action-button';b.dataset.action=action;
    const label=action==='load'?({magazine:'Insert mag',clip:'Insert clip',stripper:'Load clip',belt:'Load belt',muzzle:'Projectile',reservoir:'Load BBs',tube:'Load round'}[weapon.feed]):action==='unload'?({magazine:'Remove mag',clip:'Remove clip',belt:'Remove belt'}[weapon.feed]||'Unload'):LABELS[action];
    b.innerHTML=`<kbd>${keyName(bindings[action])}</kbd><span>${label}</span>`;
    b.addEventListener('click',()=>{if(!isPlaying)return;audio.unlock();invoke(action);});
    return b;
  };
  $('action-dock').replaceChildren(...ids.map(createAction));
  $('touch-action-list').replaceChildren(...ids.map(createAction));
}

function silhouette(w){const pistol=w.category==='Pistol';return `<svg viewBox="0 0 80 42" fill="currentColor" aria-hidden="true">${pistol?'<path d="M9 8h59v10H40l-6 22H19l4-22H9z"/><path d="M40 17v9H28v-3h9v-6z"/>':`<path d="M2 23l15-6h15v-4h12v4h31v4H45l-5 8H24L9 37H2z"/>${w.scope?'<path d="M31 6h26v5H31zM34 9v6h3V9m15 0v6h3V9"/>':''}${w.feed==='belt'?'<path d="M28 26h16v13H28z"/>':''}`}</svg>`;}
function renderArmory(){
  const scrollY=window.scrollY,scrollX=window.scrollX;
  const picker=$('weapon-picker');
  if(!picker.options.length)picker.replaceChildren(...WEAPONS.map(w=>{const option=document.createElement('option');option.value=w.id;option.textContent=`${w.name} · ${w.caliber}${w.fictional?' · Fictional':''}`;return option;}));
  picker.value=weapon.id;
  $('sound-weapon').textContent=weapon.name;
  $('sound-character').textContent=getWeaponAudioProfile(weapon)?.description||'';
  $('sound-source').textContent=getSampleDescription(weapon.id);
  $('preview-shot').setAttribute('aria-label',`Hear ${weapon.name} shot`);
  $('preview-action').setAttribute('aria-label',`Hear ${weapon.name} action`);
  const selected=$('preview-action-select').value;
  const actions=weapon.action==='muzzle'?['prime','powder','load','ram','unload','inspect','aim','dryfire']:['cycle','open','close','load','unload','single','dryfire','clear','inspect','aim',...(weapon.feed!=='reservoir'?['casing']:[]),...(weapon.id==='garand'?['clip']:[])];
  $('preview-action-select').replaceChildren(...actions.map(action=>{const option=document.createElement('option');option.value=action;option.textContent=({cycle:'Full action cycle',open:'Open action',close:'Close action',load:'Load feed / round',unload:'Remove feed / round',single:'Place one round',dryfire:'Empty-action click',clear:'Clear stoppage',inspect:'Inspect / handle',aim:'Raise sights',casing:'Case landing',clip:'Clip ejection',prime:'Prime',powder:'Powder handling',ram:'Ramrod'}[action])||action;return option;}));
  $('preview-action-select').value=actions.includes(selected)?selected:actions[0];
  const term=$('weapon-search').value.toLowerCase();const list=WEAPONS.filter(w=>`${w.name} ${w.caliber} ${w.category} ${w.action} ${w.fictional?'fictional prototype':''}`.toLowerCase().includes(term));
  $('rack-results').textContent=list.length?`${list.length} of ${WEAPONS.length} firearms`:'No firearms match. Clear the search or use Choose directly above.';
  // Preserve the page position when replacing selected cards on a long rack.
  $('weapon-list').replaceChildren(...list.map(w=>{const b=document.createElement('button');b.className=`weapon-option ${w.id===weapon.id?'selected':''}`;b.dataset.weaponId=w.id;b.setAttribute('aria-pressed',String(w.id===weapon.id));b.innerHTML=`${silhouette(w)}<span><strong>${w.name}</strong><small>${w.caliber}</small><em>${w.fictional?'Fictional · ':''}${actionName(w.action,w.feed)}</em></span>`;b.title=w.description;b.addEventListener('click',()=>{equip(w.id);toast(`${w.name} placed on the bench.`)});return b;}));
  if(document.documentElement.classList.contains('touch-desk-open')&&deskTab==='armory')window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
}
function renderBindings(){
  $('binding-list').replaceChildren(...Object.keys(DEFAULT_KEYS).map(action=>{const row=document.createElement('div');row.className='binding-row';const label=document.createElement('span');label.textContent=LABELS[action];const button=document.createElement('button');button.textContent=keyName(bindings[action]);button.classList.toggle('recording',recordingBinding===action);button.addEventListener('click',()=>{recordingBinding=action;renderBindings();toast('Press a key or mouse button. Escape cancels.');});row.append(label,button);return row;}));
  $('control-hint').textContent=`Mouse look · WASD move · ${keyName(bindings.freelook)} freelook · ${keyName(bindings.steady)} hold breath · ${keyName(bindings.hearing)} hearing protection · ${keyName(bindings.binoculars)} binoculars`;
  $('range-equipment-hint').textContent=`Hearing protection starts off. ${keyName(bindings.hearing)} puts it on; hold ${keyName(bindings.steady)} to steady a breath; ${keyName(bindings.binoculars)} raises binoculars. On touch, use Actions. Each control can be reassigned.`;
  $('target-view').querySelector('kbd').textContent=keyName(bindings.target);
  $('target-view').title=`Scorecard (${keyName(bindings.target)})`;
}
function bindKey(code){
  if(!recordingBinding)return false;if(code==='Escape'){recordingBinding=null;renderBindings();return true;}
  if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(code)){toast('That key is reserved for movement or the range desk.');return true;}
  const other=Object.keys(bindings).find(a=>a!==recordingBinding&&bindings[a]===code);if(other)bindings[other]=bindings[recordingBinding];bindings[recordingBinding]=code;recordingBinding=null;save();renderBindings();renderActions();return true;
}
function applySettings(){
  Object.assign(settings,normalizeDownsightTouchSettings(settings));
  const previousTargetOptions=world.targetOptions;
  world.setTargetOptions({steelThickness:settings.steelThickness,steelGrade:settings.steelGrade});
  if(previousTargetOptions.steelThickness!==world.targetOptions.steelThickness||previousTargetOptions.steelGrade!==world.targetOptions.steelGrade)resetSession();
  updateTargetDetails();
  resetTouch();
  document.documentElement.style.setProperty('--control-opacity',settings.opacity);
  document.documentElement.style.setProperty('--dfe-touch-opacity',settings.opacity);
  document.documentElement.style.setProperty('--hud-scale',settings.hudScale);
  document.body.classList.toggle('touch',settings.touchMode);
  syncDeskScrolling();
  if(!settings.touchMode)setToolsOpen(false);
  $('touch-controls').hidden=!settings.touchMode||!isPlaying;$('performance').hidden=!settings.showFps;
  const pixelSettings=['moveSize','lookSize','buttonSize','rightInset','rightLift'];
  for(const k of Object.keys(DEFAULTS)){
    const input=$(k);if(!input)continue;if(input.type==='checkbox')input.checked=settings[k];else input.value=settings[k];
    const out=$(k+'-value');if(out)out.textContent=pixelSettings.includes(k)?`${Math.round(settings[k])} px`:k==='fov'?`${settings[k]}°`:['sensitivity','touchSensitivity'].includes(k)?`${settings[k].toFixed(2)}×`:`${Math.round(settings[k]*100)}%`;
  }
  refreshTouchLayout();updatePageZoomNotice();
  for(const f of states.values())f.jamsEnabled=settings.jams;audio.updateSettings(settings);graphics.resize();save();
}
function refreshTouchLayout(){
  const css=getComputedStyle($('touch-controls'));
  const safe={top:parseFloat(css.paddingTop)||0,right:parseFloat(css.paddingRight)||0,bottom:parseFloat(css.paddingBottom)||0,left:parseFloat(css.paddingLeft)||0};
  touchLayout=fitShooterLayout({width:innerWidth,height:innerHeight,safe,settings});
  const ids={move:'move-pad',look:'look-pad',fire:'touch-fire',aim:'touch-aim',cycle:'touch-cycle',tools:'touch-tools'};
  const actual={moveSize:touchLayout.controls.move.width,lookSize:touchLayout.controls.look.width,buttonSize:touchLayout.controls.aim.width,...touchLayout.applied};
  for(const [key,value] of Object.entries(actual)){
    const fitted=Math.abs(value-settings[key])>.5;
    $(key+'-value').textContent=`${Math.round(value)} px${fitted?' · fit':''}`;
    $(key).setAttribute('aria-valuetext',fitted?`${Math.round(settings[key])} pixels preferred, ${Math.round(value)} pixels fitted to this screen`:`${Math.round(value)} pixels`);
  }

  for(const [key,id] of Object.entries(ids))for(const [property,value] of Object.entries(touchLayout.controls[key]))$(id).style[property]=`${value}px`;
  const obstacles=['target-view','pause-button'].map(id=>{
    const r=$(id).getBoundingClientRect();return {id,left:r.left,top:r.top,width:r.width,height:r.height};
  });
  const optics=fitMobileOpticsLayout({width:innerWidth,height:innerHeight,safe,controls:touchLayout.controls,obstacles});
  $('touch-optics').style.setProperty('--touch-optics-left',`${optics.left+optics.width/2}px`);
  $('touch-optics').style.setProperty('--touch-optics-top',`${optics.top}px`);
  $('touch-optics').style.width=`${optics.width}px`;
  touchLayout.optics=optics;
  const preview=$('touch-preview'), previewControls=$('touch-preview-controls');
  if(preview.clientWidth){
    const previewKeys=['look','fire','tools','cycle','aim'];
    if(!previewControls.children.length)for(const key of previewKeys){
      const clone=$(ids[key]).cloneNode(true);clone.removeAttribute('id');clone.removeAttribute('aria-controls');clone.removeAttribute('aria-expanded');clone.removeAttribute('aria-pressed');clone.tabIndex=-1;clone.dataset.preview=key;previewControls.append(clone);
    }
    const boxes=previewKeys.map(key=>touchLayout.controls[key]);
    const left=Math.min(...boxes.map(b=>b.left)),top=Math.min(...boxes.map(b=>b.top));
    const width=Math.max(...boxes.map(b=>b.left+b.width))-left,height=Math.max(...boxes.map(b=>b.top+b.height))-top;
    const scale=Math.min(1,(preview.clientWidth-24)/width,(preview.clientHeight-24)/height);
    previewControls.style.left=`${(preview.clientWidth-width*scale)/2}px`;previewControls.style.top=`${(preview.clientHeight-height*scale)/2}px`;previewControls.style.transform=`scale(${scale})`;
    for(const clone of previewControls.children){const box=touchLayout.controls[clone.dataset.preview];Object.assign(clone.style,{left:`${box.left-left}px`,top:`${box.top-top}px`,width:`${box.width}px`,height:`${box.height}px`});}
  }

  $('touch-fit-note').textContent=touchLayout.fitted
    ?'Controls are fitted to this screen. Your preferred sizes stay saved for larger viewports. Opacity fades the whole control; pressed controls brighten.'
    :'Opacity fades the whole control; pressed controls brighten. Sizes are measured in screen pixels.';
}
function resetTouch({clearModes=false}={}){
  touchInput?.reset();fireHeld=touchFireHeld=false;keys.clear();move.x=move.y=touchLook.x=touchLook.y=0;
  if(clearModes){freeTouch=false;steadyTouch=false;updateTouchModes();}
}
function updateTouchModes(){
  for(const [id,on] of [['touch-free',freeTouch],['touch-steady',steadyTouch]]){
    $(id).setAttribute('aria-pressed',String(on));$(id).querySelector('span').textContent=on?'On':'Off';
  }
  const modes=[freeTouch?'Freelook':null,steadyTouch?'Holding breath':null].filter(Boolean);
  $('touch-mode-note').hidden=!modes.length;
  $('touch-mode-note').textContent=modes.length?`${modes.join(' · ')} · tap to clear`:'';
}
function pageMagnified(){return settings.touchMode&&isPageMagnified(window.visualViewport);}
function updatePageZoomNotice(){
  const magnified=pageMagnified();
  document.body.classList.toggle('page-zoomed',magnified);
  for(const id of ['page-zoom-notice','actions-page-zoom-notice','scorecard-page-zoom-notice']){
    const notice=$(id);if(!notice)continue;
    notice.hidden=!magnified;
    notice.textContent=magnified?`Page zoom is ${Math.round(pageZoomScale(window.visualViewport)*100)}%. Pinch inward to fit the page before returning to the range. This changes the page, not your sights.`:'';
  }
  return magnified;
}
function canReturnToRange(){
  if(!updatePageZoomNotice())return true;
  resetTouch();
  const notice=!$('spotting').hidden?$('scorecard-page-zoom-notice'):toolsOpen?$('actions-page-zoom-notice'):$('page-zoom-notice');
  notice?.scrollIntoView({block:'nearest',behavior:'instant'});
  toast('Pinch inward to fit the page, then return to the range.');
  return false;
}
function setToolsOpen(value){
  if(!value&&toolsOpen&&isPlaying&&!canReturnToRange())return;
  toolsOpen=Boolean(value&&isPlaying&&settings.touchMode);resetTouch();
  $('touch-sheet').hidden=!toolsOpen;document.body.classList.toggle('actions-open',toolsOpen);
  $('touch-tools').setAttribute('aria-expanded',String(toolsOpen));
  $('touch-optics').hidden=true;updatePageZoomNotice();
  if(toolsOpen){renderActions();updateHud();$('touch-sheet-close').focus({preventScroll:true});}
}
function openTouchSettings(){
  setToolsOpen(false);toggleDesk(true);setTab('settings');
  requestAnimationFrame(()=>$('touch-settings').scrollIntoView({block:'start',behavior:'instant'}));
}

document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
$('choose-weapon').addEventListener('click',()=>setTab('armory'));
$('weapon-search').addEventListener('input',renderArmory);
$('weapon-picker').addEventListener('change',event=>{equip(event.target.value);toast(`${weapon.name} placed on the bench.`);});
async function previewSound(action){
  if(isPlaying||deskTab!=='armory')return;
  if(settings.volume===0){toast('Master volume is muted. Turn it up in Settings to hear the firearm.');return;}
  if(settings[action==='shot'?'shotVolume':'handlingVolume']===0){toast(`${action==='shot'?'Your shots':'Handling'} is muted in Sound settings.`);return;}
  $('sound-preview-status').textContent='Preparing sound…';
  const request=++soundPreviewRequest,selected=weapon,played=await audio.preview(selected,{action});
  if(request===soundPreviewRequest)$('sound-preview-status').textContent=played?'Preview ready.':'';
  if(!played&&request===soundPreviewRequest&&!isPlaying&&deskTab==='armory'&&weapon.id===selected.id)toast('Sound could not start. Tap Hear shot to try again.');
}
$('preview-shot').addEventListener('click',()=>previewSound('shot'));
$('preview-action').addEventListener('click',()=>previewSound($('preview-action-select').value));
$('preview-action-select').addEventListener('change',()=>{soundPreviewRequest++;audio.stopPreview();$('sound-preview-status').textContent='';});
$('preview-stop').addEventListener('click',()=>{soundPreviewRequest++;audio.stopPreview();$('sound-preview-status').textContent='Preview stopped.';});
$('reset-audio-settings').addEventListener('click',()=>{for(const key of ['volume','shotVolume','handlingVolume','impactVolume','ambientVolume','ambienceVolume','reverbVolume','dynamicRange'])settings[key]=DEFAULTS[key];applySettings();toast('Sound mix restored.');});
$('start-button').addEventListener('click',start);
$('close-desk').addEventListener('click',()=>toggleDesk(false));
$('pause-button').addEventListener('click',()=>toggleDesk(true));
$('new-session').addEventListener('click',()=>{resetSession();toast('New scorecard. Firearm state retained.');});
$('mode-select').addEventListener('change',e=>changeMode(e.target.value));
$('distance-select').addEventListener('change',e=>changeDistance(e.target.value));
$('target-select').addEventListener('change',e=>setTarget(e.target.value));
$('steel-thickness').addEventListener('change',e=>{settings.steelThickness=Number(e.target.value);applySettings();});
$('steel-grade').addEventListener('change',e=>{settings.steelGrade=e.target.value;applySettings();});
$('prepared').addEventListener('change',()=>{if(!started)equip(weapon.id,{reset:true});});
$('target-view').addEventListener('click',showScorecard);
$('hearing-toggle').addEventListener('click',()=>{audio.unlock();invoke('hearing');});
$('binocular-toggle').addEventListener('click',()=>{audio.unlock();invoke('binoculars');});
$('close-spotting').addEventListener('click',closeScorecard);
$('return-line').addEventListener('click',closeScorecard);
$('fresh-target').addEventListener('click',()=>{resetSession();renderScorecard();});
$('reset-bindings').addEventListener('click',()=>{Object.assign(bindings,DEFAULT_KEYS);recordingBinding=null;save();renderBindings();renderActions();toast('Controls restored.');});
$('reset-settings').addEventListener('click',()=>{Object.assign(settings,DEFAULTS);applySettings();toast('Settings restored.');});
$('reset-touch-settings').addEventListener('click',()=>{Object.assign(settings,DOWNSIGHT_TOUCH_DEFAULTS);applySettings();toast('Touch defaults restored.');});
$('touch-precision-preset').addEventListener('click',()=>{for(const key of ['touchSensitivity','touchAdsSensitivity'])settings[key]=DOWNSIGHT_TOUCH_DEFAULTS[key];applySettings();toast('Slower aiming applied. Your control sizes and positions are unchanged.');});
$('open-touch-settings').addEventListener('click',openTouchSettings);
$('touch-settings-done').addEventListener('click',start);
$('touch-customize').addEventListener('click',openTouchSettings);
$('clean-weapon').addEventListener('click',()=>{const r=firearm.perform('maintain');processEvents();toast(r.message);});
$('measure-graphics').addEventListener('click',()=>{graphics.startMeasurement();settings.showFps=true;applySettings();if(!started)start();else toggleDesk(false);toast('Recording 30 foreground seconds. Play normally.');});
$('copy-report').addEventListener('click',async()=>{const report=graphics.report();const value=JSON.stringify({version:`DownSight ${VERSION}`,...report},null,2);try{await navigator.clipboard.writeText(value);toast('Graphics report copied.');}catch{toast(`${report.backend} · ${report.buffer} buffer · ${report.fps.toFixed(1)} FPS · ${report.p95.toFixed(1)} ms p95`);}});
for(const k of Object.keys(DEFAULTS)){const input=$(k);if(!input)continue;input.addEventListener(input.type==='range'?'input':'change',()=>{settings[k]=input.type==='checkbox'?input.checked:typeof DEFAULTS[k]==='number'?Number(input.value):input.value;if(k==='condition')firearm.setCondition(settings.condition);applySettings();});}

window.addEventListener('keydown',event=>{
  if(bindKey(event.code)){event.preventDefault();return;}
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)&&event.code!=='Escape')return;
  if(event.code==='Escape'){
    if(toolsOpen){event.preventDefault();setToolsOpen(false);return;}
    if(isPlaying&&equipment.binoculars){event.preventDefault();equipment.setBinoculars(false);processPlayerEvents();return;}
    if(!$('spotting').hidden){event.preventDefault();closeScorecard();return;}
    if(started){event.preventDefault();toggleDesk($('desk').hidden);}return;
  }
  if(event.code==='Tab'&&started){event.preventDefault();toggleDesk($('desk').hidden);return;}
  if(!isPlaying||toolsOpen)return;keys.add(event.code);
  const action=Object.keys(bindings).find(key=>bindings[key]===event.code);
  if(action){event.preventDefault();if(event.repeat)return;if(action==='fire')fireHeld=true;invoke(action);}
  if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code===bindings.fire)fireHeld=false;});
window.addEventListener('blur',()=>{keys.clear();fireHeld=false;resetTouch({clearModes:true});releasePlayerModes();if(isPlaying)toggleDesk(true);});
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();keys.clear();fireHeld=false;resetTouch({clearModes:true});if(document.hidden){releasePlayerModes();if(isPlaying)toggleDesk(true);}audio.setActive(isPlaying&&!document.hidden);});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&isPlaying&&!settings.touchMode)toggleDesk(true);});
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerdown',e=>{if(recordingBinding){e.preventDefault();e.stopPropagation();bindKey(`Mouse${e.button}`);}},true);
canvas.addEventListener('pointerdown',event=>{
  if(!isPlaying||event.pointerType==='touch')return;
  if(document.pointerLockElement!==canvas){captureMouse();return;}
  keys.add(`Mouse${event.button}`);const action=Object.keys(bindings).find(key=>bindings[key]===`Mouse${event.button}`);
  if(action){event.preventDefault();if(action==='fire')fireHeld=true;invoke(action);}
});
window.addEventListener('pointerup',event=>{if(event.pointerType==='touch')return;keys.delete(`Mouse${event.button}`);if(bindings.fire===`Mouse${event.button}`)fireHeld=false;});
document.addEventListener('mousemove',event=>{if(isPlaying&&document.pointerLockElement===canvas)look(event.movementX,event.movementY);});
function changeZoom(amount){if(equipment.binoculars){equipment.changeZoom(amount*2);processPlayerEvents();return;}if(!model.scoped)return;const next=clamp(zoom+amount,2,12);if(next!==zoom){zoom=next;audio.foley('zoom',weapon);}}
canvas.addEventListener('wheel',event=>{if(!isPlaying)return;event.preventDefault();if(model.scoped||equipment.binoculars){changeZoom(event.deltaY>0?-.5:.5);shotMessage(`${(equipment.binoculars?equipment.binocularZoom:zoom).toFixed(1)}× magnification`);}}, {passive:false});
function look(dx,dy,touch=false){
  if(!isPlaying||toolsOpen||pageMagnified())return;
  const s=cameraLookSensitivity(settings,{touch,binoculars:equipment.binoculars,binocularZoom:equipment.binocularZoom,aiming:firearm.aiming,freelook:isFreelook(),scoped:model.scoped,zoom});
  if(isFreelook()){freeYaw=clamp(freeYaw-dx*s,-1.55,1.55);freePitch=clamp(freePitch-dy*s,-.95,1.0);}
  else{yaw-=dx*s;pitch=clamp(pitch-dy*s,-1.18,1.18);}
}
touchInput=new TouchController({
  enabled:()=>isPlaying&&settings.touchMode&&!toolsOpen&&!document.hidden&&!pageMagnified(),
  onMove:(x,y)=>{move.x=x;move.y=y;},
  onLook:(dx,dy)=>look(dx*1.5,dy*1.5,true),
  onAction:action=>{
    if(action==='tools')setToolsOpen(true);
    else if(action==='optics-in')changeZoom(.5);
    else if(action==='optics-out')changeZoom(-.5);
    else if(action==='optics-close')lowerOptics();
    else invoke(action);
  },
  onHold:(action,on)=>{if(action==='fire')touchFireHeld=on;},
  onUnlock:()=>audio.unlock(),
  getDeadZone:kind=>kind==='aim'?settings.lookDeadZone:settings.moveDeadZone,
  getLookThreshold:()=>2,
});
function positionKnob(id,x,y){const el=$(id),knob=el.querySelector('.dfe-touch-knob');knob.style.transform=`translate(${x*el.clientWidth*.28}px,${y*el.clientHeight*.28}px)`;}
touchInput.bindMove($('move-pad'),{onPosition:(x,y)=>positionKnob('move-pad',x,y)});
touchInput.bindAim($('look-pad'),{onVector:(x,y)=>{touchLook.x=x;touchLook.y=y;},onPosition:(x,y)=>positionKnob('look-pad',x,y)});
touchInput.bindLook($('touch-fire'),{fire:true});
touchInput.bindAction($('touch-aim'),'aim');touchInput.bindAction($('touch-cycle'),'cycle');touchInput.bindAction($('touch-tools'),'tools');
touchInput.bindAction($('touch-optics-in'),'optics-in');touchInput.bindAction($('touch-optics-out'),'optics-out');touchInput.bindAction($('touch-optics-close'),'optics-close');
// Keyboard/assistive activation has no pointerdown. Touch and mouse pointers
// already use the shared controller and must not activate again via click.
for(const [id,action] of [['touch-optics-in',()=>changeZoom(.5)],['touch-optics-out',()=>changeZoom(-.5)],['touch-optics-close',lowerOptics]]){
  $(id).addEventListener('click',event=>{if(event.detail===0&&isPlaying&&!toolsOpen&&canReturnToRange())action();});
}
function lowerOptics(){
  resetTouch();
  if(equipment.binoculars){equipment.setBinoculars(false);processPlayerEvents();}
  else if(firearm.aiming)invoke('aim');
  updateHud();
}
$('touch-sheet-close').addEventListener('click',()=>setToolsOpen(false));
$('touch-sheet-backdrop').addEventListener('click',()=>setToolsOpen(false));
$('touch-free').addEventListener('click',()=>{freeTouch=!freeTouch;updateTouchModes();});
$('touch-steady').addEventListener('click',()=>{steadyTouch=!steadyTouch;updateTouchModes();setToolsOpen(false);});
$('touch-hearing').addEventListener('click',()=>{audio.unlock();invoke('hearing');});
$('touch-binoculars').addEventListener('click',()=>{audio.unlock();invoke('binoculars');});
$('touch-mode-note').addEventListener('click',()=>{freeTouch=steadyTouch=false;updateTouchModes();});
$('touch-zoom-in').addEventListener('click',()=>changeZoom(.5));
$('touch-zoom-out').addEventListener('click',()=>changeZoom(-.5));
window.addEventListener('resize',()=>{resetTouch({clearModes:true});refreshTouchLayout();camera.aspect=innerWidth/innerHeight;viewCamera.aspect=camera.aspect;camera.updateProjectionMatrix();viewCamera.updateProjectionMatrix();graphics.resize();});
window.visualViewport?.addEventListener('resize',()=>{
  if(updatePageZoomNotice()){
    resetTouch();
    // Browser accessibility zoom can still override the game surface. Leave a
    // zoomable menu available instead of trapping enlarged controls offscreen.
    if(isPlaying&&!toolsOpen)toggleDesk(true);
  }
  audio.setActive(isPlaying&&!document.hidden&&!pageMagnified());
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setPlaying(false);$('loading').hidden=false;$('loading-message').textContent='Graphics context interrupted. Reload the page to return to the range.';});

function updateCamera(dt,movementDt=dt){
  const previousX=position.x,previousZ=position.z;
  const moving=Math.abs(move.x)+Math.abs(move.y)+Number(keys.has('KeyW')||keys.has('KeyS')||keys.has('KeyA')||keys.has('KeyD'));
  if(isPlaying){
    if(settings.touchMode&&!toolsOpen){
      const curve=v=>v*(.3+.7*v*v);
      look(curve(touchLook.x)*movementDt*900,curve(touchLook.y)*movementDt*900,true);
    }
    let mx=move.x+(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0),mz=move.y+(keys.has('KeyS')?1:0)-(keys.has('KeyW')?1:0);const len=Math.hypot(mx,mz);if(len>1){mx/=len;mz/=len;}
    position.x=clamp(position.x+(mx*Math.cos(yaw)+mz*Math.sin(yaw))*movementDt*1.6,-1.9,1.9);
    position.z=clamp(position.z+(-mx*Math.sin(yaw)+mz*Math.cos(yaw))*movementDt*1.6,1.25,7.7);
    const turn=movementDt*(equipment.binoculars?.32/Math.max(1,equipment.binocularZoom*.25):firearm.aiming?.23:.8);yaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*turn;pitch=clamp(pitch+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*turn,-1.18,1.18);
    // Distance, not keyboard state, drives steps: pushing into a bay boundary
    // or holding a menu never produces walking sounds.
    const travelled=Math.hypot(position.x-previousX,position.z-previousZ);
    if(travelled>.0001){stepTravel+=travelled;if(stepTravel>=.68){stepTravel%=.68;audio.foley('step',weapon,{surface:walkingSurface(),phase:stepPhase++%2});}}else stepTravel=0;
  }
  if(!isFreelook()){freeYaw=lerp(freeYaw,0,1-Math.exp(-dt*13));freePitch=lerp(freePitch,0,1-Math.exp(-dt*13));}
  const s=firearm.snapshot,e=equipment.snapshot,b=breath.snapshot,op=s.operation;
  const handsBusy=Boolean(op||e.firearmBlocked);
  aimBlend=lerp(aimBlend,isPlaying&&s.aiming&&!handsBusy?1:0,1-Math.exp(-dt*11));inspectBlend=lerp(inspectBlend,isPlaying&&s.inspecting&&!handsBusy?1:0,1-Math.exp(-dt*8));
  const headAligned=!isFreelook()&&Math.abs(freeYaw)+Math.abs(freePitch)<.025;sightBlend=lerp(sightBlend,isPlaying&&s.aiming&&headAligned&&!s.inspecting&&!handsBusy?1:0,1-Math.exp(-dt*10));
  const sway=(isPlaying?1:0)*.0009*b.swayMultiplier*(aimBlend>.8||e.binoculars?1:.3)*settings.motion;
  const swayY=(Math.sin(time*1.35)+Math.sin(time*4.2)*.12)*sway,swayX=(Math.sin(time*.86)+Math.cos(time*3.7)*.14)*sway;
  euler.set(pitch+swayY,yaw+swayX,0);baseQuat.setFromEuler(euler);
  const viewPitch=pitch+freePitch+swayY+recoil*.012*settings.motion;
  euler.set(viewPitch,yaw+freeYaw+swayX,0);camera.quaternion.setFromEuler(euler);camera.position.copy(position);camera.position.y+=moving&&isPlaying?Math.sin(time*9)*.012*settings.motion:0;
  audio.setListener({x:position.x,y:position.y,z:position.z,yaw:yaw+freeYaw});
  const firearmFov=settings.fov+(model.scoped?(opticalFov(settings.fov,zoom)-settings.fov)*sightBlend:-18*sightBlend);
  const desiredFov=lerp(firearmFov,opticalFov(settings.fov,e.binocularZoom),e.binocularBlend),desiredNear=e.binocularBlend>.5||(model.scoped&&sightBlend>.8)?.35:.12;
  if(Math.abs(camera.fov-desiredFov)>.015||camera.near!==desiredNear){camera.fov=desiredFov;camera.near=desiredNear;camera.updateProjectionMatrix();}
  const smooth=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
  operationBlend=op?Math.min(smooth(op.progress/.18),smooth((1-op.progress)/.14)):0;
  const muzzleWork=Boolean(op&&weapon.action==='muzzle'&&['powder','load','single','ram','unload'].includes(op.action));
  const lockWork=Boolean(op&&weapon.action==='muzzle'&&['prime','clear'].includes(op.action));
  document.body.classList.toggle('is-musket',weapon.action==='muzzle');
  document.body.classList.toggle('is-muzzle-handling',isPlaying&&(muzzleWork||lockWork));
  const hearingEquip=e.hearingOperation?Math.sin(Math.PI*e.hearingOperation.progress):0;
  const narrow=innerWidth/innerHeight<.8,ads=model.adsOffset||new THREE.Vector3(0,-model.sightHeight,-.24),hipX=narrow?(model.pistol?.07:.09):(model.pistol?.22:.28),hipY=narrow?-.20:(model.pistol?-.25:-.29);
  gunRoot.position.set(lerp(hipX,ads.x,aimBlend),lerp(hipY,ads.y,aimBlend),lerp(narrow?-.62:-.43,ads.z,aimBlend));
  gunRoot.position.x+=inspectBlend*.03+operationBlend*.035;gunRoot.position.y+=inspectBlend*.08-(muzzleWork?.07:.025)*operationBlend-hearingEquip*.16-e.binocularBlend*.65;gunRoot.position.z+=recoil*.045*settings.motion+inspectBlend*.1-operationBlend*(muzzleWork?.32:.04);
  if(lockWork){gunRoot.position.x-=operationBlend*.04;gunRoot.position.y+=operationBlend*.05;gunRoot.position.z-=operationBlend*.10;}
  relativeQuat.copy(camera.quaternion).invert().multiply(baseQuat);gunRoot.position.applyQuaternion(relativeQuat);
  euler.set(-recoil*.065*settings.motion+inspectBlend*.15+operationBlend*(muzzleWork?.82:.06)+hearingEquip*.08,inspectBlend*.73+operationBlend*.10,inspectBlend*-.48-operationBlend*.18);heldQuat.setFromEuler(euler);gunRoot.quaternion.copy(relativeQuat).multiply(heldQuat);
  if(!started){gunRoot.position.set(.34,-.23,-.55);gunRoot.rotation.set(.08,-.30,-.10);}
  else if(!isPlaying&&$('desk').hidden===false){gunRoot.position.set(.34,-.23,-.55);gunRoot.rotation.set(.08,-.30,-.10);}
  if(moving&&isPlaying){gunRoot.position.y+=Math.sin(time*9)*.008*settings.motion;gunRoot.position.x+=Math.cos(time*4.5)*.006*settings.motion;}
  model.update(dt,{time,recoil:clamp(recoil,0,1),aiming:sightBlend,inspecting:inspectBlend,cycle:cycleAnimation,loading:loadAnimation,operation:op,state:s,hearingEquip,jammed:s.jammed,condition:s.condition*100,actionOpen:s.actionOpen,feedAttached:s.feedInserted});
  binocularModel.update(dt,{raise:e.binocularBlend});binocularRoot.visible=isPlaying&&e.binocularBlend>.001&&e.binocularBlend<.97;
  recoil=Math.max(0,recoil-dt*6);cycleAnimation=Math.max(0,cycleAnimation-dt*1.7);loadAnimation=Math.max(0,loadAnimation-dt*1.65);
  const scoped=isPlaying&&sightBlend>.92&&model.scoped&&headAligned&&inspectBlend<.1&&!handsBusy;
  const binocularView=isPlaying&&e.binocularBlend>.82;
  document.body.classList.toggle('is-scoped',scoped);document.body.classList.toggle('is-binoculars',binocularView);gunRoot.visible=!scoped&&e.binocularBlend<.97;
  $('binocular-view').style.opacity=clamp((e.binocularBlend-.82)/.14,0,1);
  $('binocular-power').textContent=`BINOCULARS · ${e.binocularZoom}× · ${distance} m`;
  if(binocularView)$('binocular-target-summary').textContent=targetDamageLabel();
  $('binocular-help').textContent=settings.touchMode?'Look stick to scan · + / − to magnify · Lower to put away':`Wheel to magnify · ${keyName(bindings.binoculars)} or Esc to lower · ${keyName(bindings.target)} scorecard`;
  $('crosshair').style.opacity=isPlaying&&!scoped&&!e.firearmBlocked&&!isFreelook()&&inspectBlend<.1?(aimBlend>.5?.22:.65):0;
  $('freelook-indicator').hidden=!isPlaying||!isFreelook();$('freelook-indicator').querySelector('span').textContent=settings.touchMode?'Tap the mode indicator below to return to your sights.':'Release to return to your sights';$('scope-readout').textContent=`${zoom.toFixed(1)}× · ${settings.zero} m zero${b.holding?' · BREATH HELD':''}`;
  $('touch-zoom-value').textContent=e.binoculars?`${e.binocularZoom}×`:model.scoped?`${zoom.toFixed(1)}×`:'IRON';$('touch-zoom-in').hidden=$('touch-zoom-out').hidden=!model.scoped&&!e.binoculars;
  const opticsVisible=isPlaying&&settings.touchMode&&!toolsOpen&&!pageMagnified()&&(e.binoculars||scoped);
  $('touch-optics').hidden=!opticsVisible;
  if(opticsVisible){
    const power=e.binoculars?e.binocularZoom:zoom;
    $('touch-optics-label').textContent=e.binoculars?'Binoculars':`Scope\n${settings.zero} m`;
    $('touch-optics-value').textContent=`${Number(power.toFixed(1))}×`;
    $('touch-optics-out').disabled=power<=(e.binoculars?6:2);
    $('touch-optics-in').disabled=power>=(e.binoculars?48:12);
    $('touch-optics-close').setAttribute('aria-label',e.binoculars?'Lower binoculars':'Lower sights');
  }
  renderPlayerStatus(s,e,b);
}
function frame(now){
  requestAnimationFrame(frame);const frameMs=now-lastFrame;lastFrame=now;if(document.hidden)return;
  const activeRange=isPlaying&&!pageMagnified();
  const realDt=frameMs/1000,dt=Math.min(.05,realDt),simDt=Math.min(.2,realDt);time+=simDt;graphics.sample(frameMs,activeRange);hudClock+=dt;perfClock+=dt;
  if(activeRange){
    if(session.startedClock&&!session.completed&&!session.closing)session.elapsed+=realDt;
    if(mode==='timed'&&session.elapsed>=60&&!session.completed){session.elapsed=60;session.closing=true;fireHeld=touchFireHeld=false;}
    simAccumulator+=simDt;
    while(simAccumulator>=1/120&&isPlaying){
      equipment.tick(1/120);breath.setRequested(isSteady());breath.tick(1/120,{moving:Math.hypot(move.x,move.y)>.1||['KeyW','KeyA','KeyS','KeyD'].some(key=>keys.has(key)),aiming:firearm.aiming||equipment.binoculars});processPlayerEvents();
      firearm.tick(1/120);processEvents();if((fireHeld||touchFireHeld)&&weapon.action==='auto'&&firearm.cooldown<=0&&!firearm.operation&&!equipment.snapshot.firearmBlocked&&!session.completed&&!session.closing&&!pendingLadder){if(mode==='grouping'&&session.shots>=5)fireHeld=touchFireHeld=false;else{const r=firearm.perform('fire');processEvents();if(!r.ok){fireHeld=touchFireHeld=false;shotMessage(r.message);}}}
      ballistics.step(1/120,world);simAccumulator-=1/120;
    }
    if(session.closing&&ballistics.shots.size===0&&!session.completed)finishSession();
    if(pendingLadder){pendingLadder=Math.max(.001,pendingLadder-dt);if(pendingLadder<=.001&&ballistics.shots.size===0){pendingLadder=0;session.ladder++;session.stageHits=0;session.impacts=[];distance=[25,50,100,200,300][session.ladder];world.setDistance(distance);world.resetTargets();shotMessage(`NEXT DISTANCE · ${distance} m`);updateDesk();}}
  }else if(firearm.operation?.action==='maintain'){firearm.tick(simDt);processEvents();}
  world.update(activeRange?simDt:0,time);effects.update(activeRange?simDt:0);updateCamera(dt,simDt);
  for(const event of world.drainEvents()){
    if(!activeRange)continue;
    if(event.type==='npc-shot')audio.shot(getWeapon(event.weaponId),{position:event.position,npc:true});
    if(event.type==='target-rattle')audio.targetRattle(event.strength,{position:event.position,distance:event.distance});
  }
  if(hudClock>.1){hudClock=0;updateHud();}
  if(perfClock>1){perfClock=0;if(graphics.lastMeasurement){const m=graphics.lastMeasurement;$('graphics-summary').textContent=`30-second sample · ${m.viewport} CSS · ${m.endBuffer} buffer · ${m.fps.toFixed(1)} FPS · ${m.p50.toFixed(1)} ms p50 · ${m.p95.toFixed(1)} ms p95 · ${m.max.toFixed(1)} ms largest stall`;}if(settings.showFps){const report=graphics.report();$('performance').textContent=`${report.backend} · ${report.buffer} · ${report.fps.toFixed(0)} FPS · ${report.p95.toFixed(1)} ms p95`;}}
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').classList.remove('show');}if(shotMessageTimer>0){shotMessageTimer-=dt;if(shotMessageTimer<=0)$('shot-message').classList.remove('show');}hitTimer=Math.max(0,hitTimer-dt);$('hitmarker').style.opacity=hitTimer>0?.8:0;
  renderer.info.reset();renderer.clear();renderer.render(scene,camera);if(gunRoot.visible||binocularRoot.visible){renderer.clearDepth();renderer.render(viewScene,viewCamera);}
}
$('rack-count').textContent=String(WEAPONS.length);$('firearm-count').textContent=String(WEAPONS.length);
renderTargetChoices();equip('remington700');renderBindings();applySettings();updateDesk();setTab('range');toggleDesk(true);
if(renderer.isCompatibilityRenderer)toast('Compatibility graphics active. WebGL adds detailed materials, shadows, and richer effects.');
$('loading').hidden=true;requestAnimationFrame(frame);
// Read-only QA report: useful for diagnostics without changing game state.
window.downsight={get state(){return {weapon:weapon.id,weaponInfo:{name:weapon.name,action:weapon.action,feed:weapon.feed,scope:weapon.scope,zoom:weapon.zoom,velocity:weapon.velocity},firearm:firearm.snapshot,playing:isPlaying,mode,distance,targetType,targetOptions:world.targetOptions,targetStatus:world.targetStatus,session:{...session,steel:[...session.steel]},graphics:graphics.report(),audio:audio.snapshot,equipment:equipment.snapshot,breath:breath.snapshot,effects:effects.snapshot,bindings:{...bindings},camera:{yaw,pitch,freeYaw,fov:camera.fov,near:camera.near},presentation:{gunVisible:gunRoot.visible,binocularModelVisible:binocularRoot.visible,scoped:document.body.classList.contains('is-scoped'),binocularView:document.body.classList.contains('is-binoculars'),operationBlend,parts:Object.fromEntries(['leftHand','rightHand','bolt','slide','pump','lever','magazine','ramrod'].filter(name=>model.parts[name]).map(name=>[name,{visible:model.parts[name].visible,position:model.parts[name].position.toArray(),rotation:model.parts[name].rotation.toArray().slice(0,3)}]))},position:{x:position.x,y:position.y,z:position.z},input:{...touchInput.snapshot,move:{...move},look:{...touchLook},fireHeld:touchFireHeld,freeTouch,steadyTouch},settings:{...settings},touchLayout:structuredClone(touchLayout),toolsOpen,pageZoom:{scale:pageZoomScale(window.visualViewport),magnified:pageMagnified()}};},version:VERSION};
