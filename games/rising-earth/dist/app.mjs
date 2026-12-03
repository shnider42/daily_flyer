import * as THREE from './vendor/three.module.js';
import {createWorld,WORLD_META} from './world.mjs';
import {createActor,createEffects,createAura} from './actors.mjs';
import {createNewState,normalizeState,getStats,getActiveQuest,dispatchEvent,getJournal,getSkills,spendSkill,canTravel,getDialogue,WORLD_DESTINATIONS,SAVE_KEY,calculateDamage} from './progression.mjs';
import {TouchController} from './dfe-controls/input.mjs';
import {normalizeTouchSettings,fitShooterLayout} from './dfe-controls/layout.mjs';
import {GameAudio} from './audio.mjs';
import {segmentCylinderHit,segmentSphereHit} from './physics.mjs';
import {CompatibilityRenderer} from './compat-renderer.mjs';
import {BINDING_ACTIONS,DEFAULT_BINDINGS,normalizeBindings,actionForInput,isActionHeld,inputCode,keyName,rebind,bindingIssue,bindingWarning,isBrowserShortcut} from './bindings.mjs';
import {canonicalNpcId,getCharacterProfile,getCharacterProfiles} from './characters.mjs';
import {SIDE_OBJECTS,getSideStories,getSideStoryObjective,getNpcJobs,getWorkshopUpgrades,getSideStoryUnlocks} from './side-stories.mjs';
import {createFieldActivities} from './field-activities.mjs';

const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const lerp=(a,b,t)=>a+(b-a)*t;
const escapeHTML=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const SETTINGS_KEY='dfe:rising-earth:settings:v1';
const SETTINGS_DEFAULT={quality:'auto',resolution:1,volume:.45,cameraSensitivity:1,cameraDistance:9,cameraShake:.25,invertY:false,showFps:false,touchMode:'auto',hudOpacity:.95,cameraMode:'capture',...normalizeTouchSettings(),bindings:normalizeBindings()};
let saved=null,settings,storageFailed=false;
try{saved=localStorage.getItem(SAVE_KEY);const raw=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}');settings={...SETTINGS_DEFAULT,...raw,...normalizeTouchSettings(raw),bindings:normalizeBindings(raw)};}catch{settings={...SETTINGS_DEFAULT};}
settings.bindings=normalizeBindings(settings.bindings);delete settings.keys;
if(!['capture','drag'].includes(settings.cameraMode))settings.cameraMode='capture';
if(!['auto','high','low'].includes(settings.quality))settings.quality='auto';
for(const [key,low,high] of [['volume',0,1],['cameraSensitivity',.2,2.5],['cameraDistance',5,16],['cameraShake',0,1],['resolution',.5,1.5],['hudOpacity',.3,1]])settings[key]=Number.isFinite(Number(settings[key]))?clamp(Number(settings[key]),low,high):SETTINGS_DEFAULT[key];
let state=normalizeState(saved||createNewState()),stats=getStats(state);
let scene,camera,renderer,world,hero,aura,effects,sun,hemi,clock=0,lastFrame=0,started=false,mode='title',menuTab='journey',menuOrigin='play',touchInput;
let enemies=[],npcs=[],pickups=[],shots=[],floaters=[],target=null,interactable=null,mouseDrag=null,keys=new Set(),look={x:0,y:0},move={x:0,y:0},heldAttack=false;
let fieldActivities=null,conversation=null,scanActivity=null,radarOpen=false,npcBubbleClock=0,workshopNpc=null;
const player={pos:new THREE.Vector3(),motion:new THREE.Vector3(),moveSpeed:0,attackDuration:.43,attackKind:'melee',attackBuffer:0,discTimer:0,discCooldown:0,velocityY:0,face:Math.PI,yaw:.25,pitch:.12,hp:stats.maxHp,ki:stats.maxKi,attackTimer:0,attackCooldown:0,pendingHit:0,combo:0,comboWindow:0,dodge:0,dodgeCooldown:0,dodgeDir:new THREE.Vector3(),hurt:0,invuln:0,charge:false,guard:false,flying:false,flightHeight:18,beamTimer:0,beamCooldown:0,chargingSeconds:0,stepTime:0,combatTime:0};
const FLIGHT_MIN=3,FLIGHT_START=18,FLIGHT_MAX=100;
let pointerLocked=false,lockPending=false,lockError=false,lockErrorDetail='',ignoreUnlock=false,suppressBindingClick=false,pendingMenuAction=null,fault=null,lastSessionIssue=null,pauseReason='',cameraManuallyMoved=0,lastNativeRelease=-Infinity;
const pressedActions=new Map();
let safePosition=new THREE.Vector3(),cameraGoal=new THREE.Vector3(),lookAt=new THREE.Vector3(),temp=new THREE.Vector3(),aim=new THREE.Vector3(),screenVector=new THREE.Vector3();
let hudTick=0,saveTimer=0,chargeSound=0,titleOrbit=0,shake=0,bannerTimer=0,perfFrames=[],perfTimer=0,adaptive=1,frameCount=0,keyCapture=null,touchMode=false,titleWorld='earth',layoutWidth=0,layoutHeight=0;
const audio=new GameAudio();audio.setVolume(settings.volume);
const canvas=$('scene'),labels=$('labels'),labelCtx=labels.getContext('2d'),radar=$('radar'),radarCtx=radar.getContext('2d');
const bulletGeometry=new THREE.SphereGeometry(.2,10,8),bulletMaterial=new THREE.MeshBasicMaterial({color:0x8ceeff}),enemyBulletMaterial=new THREE.MeshBasicMaterial({color:0xffa25e});
const NPC_NAMES={krillin:'Krillin',roshi:'Master Roshi',piccolo:'Piccolo',capsule:'Bulma',dende:'Dende',elder:'Village Elder','king-kai':'King Kai','namek-capsule':'Bulma','kaio-travel':'Snake Way'};
const ENEMY_NAMES={dummy:'Training dummy',saibaman:'Saibaman',piccolo:'Piccolo',raditz:'Raditz',scout:'Frieza force scout',captain:'Scout captain'};
const FAULT_KEY='dfe:rising-earth:last-error:v1';
try{lastSessionIssue=JSON.parse(localStorage.getItem(FAULT_KEY)||'null');}catch{}
const playable=()=>mode==='play'&&(touchMode||settings.cameraMode!=='capture'||pointerLocked);
const actionHeld=action=>isActionHeld(settings.bindings,action,keys);
const actionLabel=action=>(settings.bindings[action]||[]).filter(Boolean).map(keyName).join(' / ')||'Unbound';
const primaryLabel=action=>keyName(settings.bindings[action]?.find(Boolean));
const discMaterial=new THREE.MeshBasicMaterial({color:0xffe45e,side:THREE.DoubleSide});
const discCoreMaterial=new THREE.MeshBasicMaterial({color:0xfff6b2,side:THREE.DoubleSide});
const discRingGeometry=new THREE.RingGeometry(.67,1.06,32),discCoreGeometry=new THREE.CircleGeometry(.67,24);
let discCharge=null;

function toast(text,duration=3500){
  const stack=$('toast-stack'),el=document.createElement('div');el.className='toast';el.textContent=text;stack.appendChild(el);
  while(stack.children.length>4)stack.firstElementChild.remove();
  setTimeout(()=>{el.style.opacity='0';el.style.transition='opacity .35s';setTimeout(()=>el.remove(),380);},duration);
}
function banner(title,text='',kicker='A NEW CHAPTER'){
  $('chapter-title').textContent=title;$('chapter-text').textContent=text;$('chapter-kicker').textContent=kicker;$('chapter-banner').hidden=false;bannerTimer=4.6;
}
function applyResult(result,{silent=false}={}){
  const oldLevel=state.level,oldQuest=state.questIndex,oldFlight=state.unlocks.flight,oldWish=state.wishes;
  state=result.state;stats=getStats(state);
  if(state.level>oldLevel){player.hp=stats.maxHp;player.ki=stats.maxKi;audio.play('level');effects?.ring(player.pos,0xffd16e,3);banner('Level '+state.level,'A training point is waiting in Training.','GROWING STRONGER');}
  if(!silent)for(const notice of result.notices||[])toast(notice);
  for(const reward of result.rewards||[]){if(reward.type==='restore'){player.hp=stats.maxHp;player.ki=stats.maxKi;effects?.burst(player.pos.clone().add(new THREE.Vector3(0,1,0)),0x9deaa2,1);}if(reward.type==='restore-ki')player.ki=Math.min(stats.maxKi,player.ki+reward.amount);}
  if(state.questIndex!==oldQuest){const q=getActiveQuest(state);if(state.level===oldLevel&&q.chapter)banner(q.chapter,q.title,'YOUR JOURNEY');audio.play('pickup');}
  if(state.unlocks.flight&&!oldFlight)toast(touchMode?'Flight unlocked. Open Actions to take to the sky.':'Flight unlocked. '+actionLabel('fly')+' to take to the sky.',7000);
  if(state.wishes&&!oldWish){player.hp=stats.maxHp;player.ki=stats.maxKi;banner('A stronger tomorrow','The seven Dragon Balls have granted your wish.','SHENRON HEARS YOU');effects?.ring(player.pos,0xffd774,10);}
  player.hp=Math.min(player.hp,stats.maxHp);player.ki=Math.min(player.ki,stats.maxKi);
  fieldActivities?.sync(state);updateHUD();saveGame();
  return result;
}
function event(ev,opts){return applyResult(dispatchEvent(state,ev),opts);}
function saveGame(){
  if(!started)return;
  if(world?.id===state.world&&Number.isFinite(player.pos.x)&&Number.isFinite(player.pos.z))state.position={x:player.pos.x,z:player.pos.z};
  if(world?.listDestroyed)state.destroyedScenery[world.id]=world.listDestroyed();
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));saved=true;$('save-indicator').style.opacity='.8';setTimeout(()=>$('save-indicator').style.opacity='0',1500);}
  catch{if(!storageFailed){toast('This browser could not save progress. Export your save in Settings.');storageFailed=true;}}
}
function saveSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{}}
function setMode(next){
  resetInput();mode=next;
  if(!['dialogue','menu'].includes(next))conversation=null;
  document.body.classList.toggle('in-conversation',next==='dialogue');
  $('dragon-radar-panel').hidden=next!=='play'||!radarOpen||!stats.radarUnlocked;
  if(hero)hero.group.visible=!(conversation&&['dialogue','menu'].includes(next));
  if(next!=='play'){releaseCamera();}else{pauseReason='';}
  updateCameraPrompt();
  $('hud').hidden=next==='title'||next==='setup';
  $('touch-controls').hidden=!(next==='play'&&touchMode);
  $('title-screen').hidden=next!=='title';
  $('menu').hidden=next!=='menu';$('dialogue').hidden=next!=='dialogue';$('action-sheet').hidden=next!=='actions';$('character-setup').hidden=next!=='setup';
  if(next!=='play'){$('interact-prompt').hidden=true;$('mode-indicator').hidden=true;}
  if(world)updateHUD();
}
function resetInput(){
  scanActivity=null;const scanStatus=$('activity-status');if(scanStatus)scanStatus.hidden=true;
  pendingMenuAction=null;keys.clear();move.x=move.y=look.x=look.y=0;heldAttack=false;mouseDrag=null;touchInput?.reset();player.charge=false;player.guard=false;player.pendingHit=0;player.beamTimer=0;player.discTimer=0;player.attackBuffer=0;player.motion?.set(0,0,0);pressedActions.clear();if(discCharge)discCharge.visible=false;
}
function detectTouch(){return settings.touchMode==='on'||(settings.touchMode==='auto'&&(matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0));}
function applySettings(){
  resetInput();touchMode=detectTouch();if(touchMode||settings.cameraMode!=='capture')releaseCamera();document.body.classList.toggle('touch-mode',touchMode);
  document.documentElement.style.setProperty('--dfe-touch-opacity',settings.opacity);
  $('hud').style.opacity=settings.hudOpacity;audio.setVolume(settings.volume);$('fps-display').hidden=!settings.showFps;
  if(renderer){renderer.shadowMap.enabled=settings.quality!=='low';resize();}
  if(mode==='play')$('touch-controls').hidden=!touchMode;
  updateKeyHints();saveSettings();
}
function resize({preserveInput=false}={}){
  if(!renderer)return;if(!preserveInput)resetInput();
  const w=window.innerWidth,h=window.innerHeight;
  layoutWidth=w;layoutHeight=h;
  const budget=renderer.isCompatibilityRenderer?440000:settings.quality==='high'?4200000:settings.quality==='low'?850000:1800000;
  const scale=Math.min(window.devicePixelRatio||1,Math.sqrt(budget/(w*h)),settings.resolution)*(settings.quality==='auto'?adaptive:1);
  renderer.setPixelRatio(Math.max(.45,scale));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  labels.width=Math.round(w*Math.min(window.devicePixelRatio||1,2));labels.height=Math.round(h*Math.min(window.devicePixelRatio||1,2));labelCtx.setTransform(labels.width/w,0,0,labels.height/h,0,0);
  layoutTouch();if(mode==='menu'&&menuTab==='journey')drawMap();
}
function layoutTouch(){
  const computed=getComputedStyle(document.documentElement),safe={};
  for(const edge of ['left','right','top','bottom'])safe[edge]=parseFloat(computed.getPropertyValue('--safe-'+edge))||0;
  safe.bottom=Math.max(8,safe.bottom);
  const layout=fitShooterLayout({width:innerWidth,height:innerHeight,safe,settings});
  const ids={move:'move-stick',look:'look-stick',fire:'touch-attack',tools:'touch-tools',cycle:'touch-ki',aim:'touch-dodge'};
  for(const [key,r]of Object.entries(layout.controls)){const e=$(ids[key]);e.style.left=r.left+'px';e.style.top=r.top+'px';e.style.width=r.width+'px';e.style.height=r.height+'px';}
}
function makeLighting(){
  hemi=new THREE.HemisphereLight(0xe4f5ff,0x829252,2.4);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffebbd,3.1);sun.position.set(-50,100,40);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-44;sun.shadow.camera.right=44;sun.shadow.camera.top=44;sun.shadow.camera.bottom=-44;sun.shadow.camera.near=1;sun.shadow.camera.far=210;sun.shadow.bias=-.00035;sun.shadow.normalBias=.045;sun.shadow.radius=2;scene.add(sun);scene.add(sun.target);
  const fill=new THREE.DirectionalLight(0x94d8ee,.65);fill.position.set(40,20,-50);scene.add(fill);
}
function clearEntities(){
  fieldActivities?.dispose();fieldActivities=null;conversation=null;scanActivity=null;workshopNpc=null;
  for(const e of enemies){scene.remove(e.actor.group);e.actor.dispose();}
  for(const n of npcs){scene.remove(n.actor.group);n.actor.dispose();}
  for(const p of pickups){scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});}
  for(const s of shots)scene.remove(s.mesh);enemies=[];npcs=[];pickups=[];shots=[];target=null;interactable=null;
}
function buildWorld(id,{fromSave=false}={}){
  clearEntities();world?.dispose();world=createWorld(scene,id,{quality:renderer.isCompatibilityRenderer?'low':settings.quality});world.restoreDestroyed?.(state.destroyedScenery[id]);titleWorld=id;
  if(hero){scene.remove(hero.group);aura?.dispose();hero.dispose();}
  hero=createActor('hero',{outfit:state.outfit});scene.add(hero.group);aura=createAura(hero.group,0x83e3ff);
  const pos=fromSave?state.position:world.spawn;player.pos.set(pos.x,Math.max(world.getHeight(pos.x,pos.z),world.waterLevel+.15),pos.z);safePosition.copy(player.pos);
  player.flying=false;player.velocityY=0;player.yaw=.25;player.pitch=.12;player.face=Math.PI;hero.group.position.copy(player.pos);hero.group.rotation.y=player.face;
  for(const landmark of world.landmarks){
    if(landmark.type==='region'||landmark.type==='boss')continue;
    const kind=canonicalNpcId(landmark.id);
    if(landmark.id==='kaio-travel')continue;
    const actor=createActor(kind),profile=getCharacterProfile(kind);
    actor.group.position.set(landmark.x,world.getHeight(landmark.x,landmark.z),landmark.z);actor.group.rotation.y=landmark.facing??.1;scene.add(actor.group);npcs.push({...landmark,actor,characterId:kind,profile,bubble:null,barkIndex:0});
  }
  for(const spawn of world.enemySpawns){
    if(spawn.type==='piccolo')continue;
    if(state.defeatedEnemies.includes(spawn.id)||state.defeatedBosses.includes(spawn.type))continue;
    addEnemy(spawn);
  }
  for(const p of world.pickups)if(!state.collected.includes(p.id))addPickup(p);
  fieldActivities=createFieldActivities(scene,world,state);
  hemi.color.set(id==='kaio'?0xf0ddff:id==='namek'?0xcff5c2:0xe4f5ff);hemi.groundColor.set(id==='namek'?0x6d9a93:0x829252);
  sun.color.set(id==='kaio'?0xffd4ed:id==='namek'?0xe6f6bd:0xffebbd);
  updateCamera(1,true);updateHUD();
}
function addEnemy(spawn){
  const kind=spawn.type,actor=createActor(kind==='captain'?'scout':kind);scene.add(actor.group);
  const maxHealth={dummy:48,saibaman:90,piccolo:390,raditz:640,scout:220,captain:450}[kind]||100;
  const y=world.getHeight(spawn.x,spawn.z);actor.group.position.set(spawn.x,y,spawn.z);
  const e={...spawn,kind,actor,pos:actor.group.position,home:new THREE.Vector3(spawn.x,y,spawn.z),hp:maxHealth,maxHp:maxHealth,attack:0,cooldown:1+Math.random(),windup:0,windupMax:.7,stagger:0,hurt:0,dead:false,deathTime:0,aggro:false,projectileTimer:2+Math.random()*2};
  enemies.push(e);return e;
}
function addPickup(p){
  const group=new THREE.Group(),isBall=p.type==='dragonball',color=isBall?0xffaf29:p.type==='ki'?0x81e6ff:0xa7df79;
  const material=new THREE.MeshStandardMaterial({color,roughness:.23,metalness:.1,emissive:color,emissiveIntensity:.2});
  const ball=new THREE.Mesh(new THREE.SphereGeometry(isBall?.38:.24,20,14),material);group.add(ball);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(isBall?.55:.4,.018,6,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.5}));ring.rotation.x=Math.PI/2;ring.position.y=-.4;group.add(ring);
  if(isBall){
    for(let i=0;i<(p.stars||1);i++){const a=i/(p.stars||1)*Math.PI*2,r=(p.stars||1)>1?.14:0;const star=new THREE.Mesh(new THREE.OctahedronGeometry(.055),new THREE.MeshBasicMaterial({color:0xc14223}));star.position.set(Math.cos(a)*r,Math.sin(a)*r,.35);star.rotation.z=Math.PI/4;group.add(star);}
  }else{const stalk=new THREE.Mesh(new THREE.ConeGeometry(.15,.5,5),new THREE.MeshBasicMaterial({color:0xc5ef93}));stalk.rotation.z=.8;group.add(stalk);}
  group.position.set(p.x,world.getHeight(p.x,p.z)+.95,p.z);scene.add(group);pickups.push({...p,group,baseY:group.position.y,phase:Math.random()*6.28});
}
function startAdventure(isNew=false){
  if(isNew){state=createNewState($('hero-name').value);state.outfit=$('outfit').value;}
  stats=getStats(state);player.hp=stats.maxHp;player.ki=stats.maxKi;
  started=true;audio.unlock();buildWorld(state.world,{fromSave:!isNew});setMode('play');requestCamera();saveGame();
  banner(isNew?'The Turtle School':WORLD_META[state.world].name,isNew?'Find Master Roshi. Take your first step.':getActiveQuest(state).objective,isNew?'YOUR STORY BEGINS':'WELCOME BACK');
  updateHUD();if(isNew)toast(touchMode?'Left stick to move. Right stick to look. Strike is beside it.':actionLabel('forward')+' to move forward. Mouse looks when captured. '+actionLabel('attack')+' to strike.',7000);
}
function travel(id){
  if(id===state.world){setMode('play');return;}
  if(!canTravel(state,id)){toast('Keep training to unlock this world.');return;}
  const result=dispatchEvent(state,{type:'travel',world:id});
  setMode('travel');$('transition').style.opacity='1';
  setTimeout(()=>{if(fault||mode!=='travel')return;applyResult(result);buildWorld(id);player.hp=stats.maxHp;player.ki=stats.maxKi;$('transition').style.opacity='0';setMode('play');banner(WORLD_META[id].name,WORLD_META[id].subtitle,'A WORLD TO DISCOVER');saveGame();},380);
}
function nearestEnemy(range=35,frontOnly=false){
  let found=null,best=range;
  for(const e of enemies){if(e.dead||e.kind==='piccolo'&&!e.aggro)continue;const d=distance(e.pos,player.pos);if(d>=best)continue;
    if(frontOnly){const a=Math.atan2(e.pos.x-player.pos.x,e.pos.z-player.pos.z);if(Math.cos(a-player.face)<.25)continue;}best=d;found=e;
  }return found;
}
function lockTarget(){target=target?null:nearestEnemy(65);if(target)toast('Locked on · '+ENEMY_NAMES[target.kind],1600);else toast('Target lock released',1200);audio.play('ui');}
function facingToward(e){if(e){player.face=Math.atan2(e.pos.x-player.pos.x,e.pos.z-player.pos.z);}}
function strike(buffer=true){
  if(mode!=='play'||player.beamTimer>0||player.discTimer>0)return;
  if(player.attackCooldown>0){if(buffer)player.attackBuffer=.18;return;}
  player.combo=player.comboWindow>0?(player.combo%3)+1:1;player.attackDuration=[.43,.46,.56][player.combo-1];
  player.charge=false;player.guard=false;player.attackKind='melee';player.attackCooldown=player.attackDuration;player.attackTimer=player.attackDuration;player.pendingHit=player.attackDuration*.38;player.comboWindow=1.05;player.attackBuffer=0;
  const e=target&&!target.dead&&distance(target.pos,player.pos)<7?target:nearestEnemy(5.5);
  if(e){facingToward(e);if(distance(e.pos,player.pos)>2.6){const dir=e.pos.clone().sub(player.pos);dir.y=0;dir.normalize();movePlayer(dir.x*.7,dir.z*.7);}}
  audio.play('swing');player.combatTime=5;
}
function resolveStrike(){
  const e=target&&!target.dead&&distance(target.pos,player.pos)<4.4?target:nearestEnemy(4.4,true);
  if(!e||Math.abs(e.pos.y-player.pos.y)>4.5){
    const from=player.pos.clone().add(new THREE.Vector3(0,1.05,0)),to=from.clone().add(new THREE.Vector3(Math.sin(player.face)*3.6,0,Math.cos(player.face)*3.6));
    damageSceneryRay(from,to,player.combo===3?42:22,'melee',.35);return;
  }
  const strikeFrom=player.pos.clone().add(new THREE.Vector3(0,1.2,0)),strikeTo=e.pos.clone().add(new THREE.Vector3(0,1.2,0));
  if(solidIntersection(strikeFrom,strikeTo)<1){damageSceneryRay(strikeFrom,strikeTo,player.combo===3?42:22,'melee',.1);return;}
  const damage=calculateDamage({base:stats.melee,multiplier:player.combo===3?1.65:1});
  damageEnemy(e,damage,player.combo===3?3.5:1.3,0xffd481);
  effects.ring(e.pos.clone().add(new THREE.Vector3(0,1.2,0)),0xffefb3,player.combo===3?1.4:.7);
  if(player.combo===3)shake=.2*settings.cameraShake;
}
function blast(){
  if(mode!=='play')return;
  if(!state.unlocks.kiBlast){toast('Finish Roshi’s first lesson to learn ki blasts.',2000);return;}
  if(player.attackCooldown>0||player.ki<9||player.beamTimer>0||player.discTimer>0)return;
  player.ki-=9;player.attackCooldown=.45;player.attackDuration=.35;player.attackTimer=.35;player.attackKind='blast';player.charge=false;player.guard=false;
  const from=player.pos.clone().add(new THREE.Vector3(0,1.5,0)),dir=attackDirection(from,45);player.face=Math.atan2(dir.x,dir.z);from.addScaledVector(dir,.7);
  spawnShot(from,dir,false,stats.blast);event({type:'blast'},{silent:true});audio.play('blast');player.combatTime=5;
}
function spawnShot(from,dir,enemy,damage){
  if(shots.length>40){const old=shots.shift();scene.remove(old.mesh);}
  const mesh=new THREE.Mesh(bulletGeometry,enemy?enemyBulletMaterial:bulletMaterial);mesh.position.copy(from);mesh.scale.setScalar(enemy?1.3:1);scene.add(mesh);
  shots.push({mesh,dir:dir.clone(),enemy,damage,life:2.5,speed:enemy?24:45,trail:0});
}
function dodge(){
  if(mode!=='play'||player.dodgeCooldown>0||player.ki<stats.dodgeCost)return;
  player.ki-=stats.dodgeCost;player.dodge=.3;player.dodgeCooldown=.8;player.invuln=.42;player.charge=false;player.guard=false;
  const v=getMoveVector();if(v.length()<.1)v.set(Math.sin(player.face),0,Math.cos(player.face));player.dodgeDir.copy(v.normalize());
  effects.ring(player.pos.clone().add(new THREE.Vector3(0,.6,0)),0xcce7df,.7);audio.play('dodge');
}
function jump(){
  if(mode!=='play')return;
  if(player.flying){player.flightHeight=clamp(player.flightHeight+6,FLIGHT_MIN,FLIGHT_MAX);return;}
  const ground=Math.max(world.getHeight(player.pos.x,player.pos.z),world.waterLevel+.1);if(player.pos.y-ground<.1){player.velocityY=8.5;audio.play('dodge');}
}
function toggleFlight(){
  if(!state.unlocks.flight){toast('Win Piccolo’s trial to learn flight.');return;}
  player.flying=!player.flying;player.flightHeight=Math.max(FLIGHT_START,player.pos.y-world.getHeight(player.pos.x,player.pos.z));player.charge=false;player.velocityY=0;
  effects.ring(player.pos,0xa1e9f6,1.6);audio.play('dodge');toast(player.flying?'Flight · Your ki keeps you aloft.':'Returning to the ground',2000);
}
function beam(){
  if(!state.unlocks.beam){toast('Kamehameha unlocks after Raditz, or at level 5 with Ki rank 2.');return;}
  if(player.beamTimer>0||player.discTimer>0||player.attackCooldown>0)return;
  if(player.beamCooldown>0||player.ki<32){toast(player.ki<32?'Kamehameha needs 32 ki.':'Let the technique settle.',1600);return;}
  player.ki-=32;player.beamTimer=.8;player.beamCooldown=4;player.attackKind='beam';player.attackDuration=.95;player.attackTimer=.95;player.charge=false;player.guard=false;facingToward(target||nearestEnemy(55,true));audio.play('charge');
}
function resolveBeam(){
  const from=player.pos.clone().add(new THREE.Vector3(0,1.3,0)),dir=attackDirection(from,55);player.face=Math.atan2(dir.x,dir.z);
  const far=from.clone().addScaledVector(dir,55),length=55*solidIntersection(from,far),to=from.clone().addScaledVector(dir,length);
  damageSceneryRay(from,far,120,'beam');
  effects.beam(from,to,0x8beeff,.55,.75);effects.ring(from,0xc9ffff,2);audio.play('beam');shake=.45*settings.cameraShake;
  for(const e of enemies){if(e.dead)continue;const delta=e.pos.clone().add(new THREE.Vector3(0,1.2,0)).sub(from),along=delta.dot(dir);if(along>0&&along<length&&delta.addScaledVector(dir,-along).length()<2.6)damageEnemy(e,stats.blast*3,6,0xb1eeff);}
}
function viewDirection(){const pitch=player.pitch-.12;return new THREE.Vector3(-Math.sin(player.yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(player.yaw)*Math.cos(pitch));}
function attackDirection(from,range=60){
  if(target&&!target.dead&&distance(player.pos,target.pos)<range)return target.pos.clone().add(new THREE.Vector3(0,1.25,0)).sub(from).normalize();
  const dir=player.pos.clone().add(new THREE.Vector3(0,1.65,0)).addScaledVector(viewDirection(),40).sub(from).normalize();
  // Modest aim assistance follows the camera, not the last walking direction.
  let best=null,score=.985;
  for(const enemy of enemies){if(enemy.dead)continue;const point=enemy.pos.clone().add(new THREE.Vector3(0,1.25,0)),delta=point.clone().sub(from),length=delta.length();if(length>range||length<.1)continue;const dot=delta.divideScalar(length).dot(dir);if(dot>score&&solidIntersection(from,point)>=1){best=point;score=dot;}}
  return best?best.sub(from).normalize():dir;
}
function terrainIntersection(a,b){
  const steps=Math.min(128,Math.max(1,Math.ceil(a.distanceTo(b)/.7)));
  for(let i=1;i<=steps;i++){const t=i/steps,x=lerp(a.x,b.x,t),z=lerp(a.z,b.z,t);if(lerp(a.y,b.y,t)<=world.getHeight(x,z)+.04){let lo=(i-1)/steps,hi=t;for(let k=0;k<5;k++){const mid=(lo+hi)/2;if(lerp(a.y,b.y,mid)<=world.getHeight(lerp(a.x,b.x,mid),lerp(a.z,b.z,mid))+.04)hi=mid;else lo=mid;}return hi;}}return 1;
}
function firstSolid(a,b,padding=.08){
  const groundT=terrainIntersection(a,b);let result=groundT<1?{t:groundT,collider:null,point:a.clone().lerp(b,groundT)}:null;
  for(const collider of world.colliders||[]){const t=segmentCylinderHit(a,b,collider,world.getHeight(collider.x,collider.z)-.5,padding);if(t<1&&(!result||t<result.t))result={t,collider,point:a.clone().lerp(b,t)};}
  return result;
}
function damageScenery(collider,amount,kind,point,direction){
  if(!collider?.destructibleId)return null;
  const result=world.damageDestructible(collider.destructibleId,amount,{kind,point,direction});
  if(result.hit){effects.burst(point,kind==='disc'?0xffe594:0xdac4a0,result.destroyed?1:.35);audio.play(result.destroyed?'explode':'hit',.4);}
  if(result.destroyed){event({type:'destroy-scenery',id:result.id,world:world.id},{silent:true});}
  return result;
}
function damageSceneryRay(a,b,amount,kind,padding=.08){
  const hit=firstSolid(a,b,padding);if(!hit)return null;
  return damageScenery(hit.collider,amount,kind,hit.point,b.clone().sub(a).normalize());
}
function makeDisc(){
  const disc=new THREE.Group();
  const ring=new THREE.Mesh(discRingGeometry,discMaterial),core=new THREE.Mesh(discCoreGeometry,discCoreMaterial);
  ring.rotation.x=core.rotation.x=-Math.PI/2;core.position.y=.01;disc.add(ring,core);return disc;
}
function disc(){
  if(mode!=='play')return;
  if(!state.unlocks.disc){toast('Learn a basic ki blast, then find Krillin near Kame House.');return;}
  if(player.attackCooldown>0||player.beamTimer>0||player.discTimer>0)return;
  if(player.discCooldown>0||player.ki<24){toast(player.ki<24?'Destructo Disc needs 24 ki.':'Let the disc technique settle.',1600);return;}
  player.ki-=24;player.discTimer=.6;player.discCooldown=3;player.attackCooldown=.85;player.attackKind='disc';player.attackDuration=.8;player.attackTimer=.8;player.charge=false;player.guard=false;player.combatTime=5;
  player.face=Math.atan2(-Math.sin(player.yaw),-Math.cos(player.yaw));facingToward(target);audio.play('disc-charge');
}
function resolveDisc(){
  const from=player.pos.clone().add(new THREE.Vector3(0,1.4,0)),dir=attackDirection(from,58);player.face=Math.atan2(dir.x,dir.z);
  const mesh=makeDisc();mesh.position.copy(from).addScaledVector(dir,.8);scene.add(mesh);
  if(shots.length>=40){scene.remove(shots[0].mesh);shots.shift();}
  shots.push({mesh,dir,enemy:false,kind:'disc',damage:Math.round(stats.blast*1.7),life:2.4,speed:27,trail:0,hitEnemies:new Set(),pierceLeft:2});audio.play('disc');
}
function useSenzu(){event({type:'use-senzu'});}
function damageEnemy(e,amount,knock=0,color=0xffd58a){
  if(e.dead)return;e.hp-=Math.round(amount);e.hurt=.3;e.aggro=true;
  // Bosses absorb light interruptions; finishers and beams create a real opening.
  if(!e.boss||knock>=3){e.stagger=.2;e.windup=0;}
  effects.burst(e.pos.clone().add(new THREE.Vector3(0,1.2,0)),color,e.kind==='dummy'?.7:1);audio.play('hit',.8);
  floaters.push({pos:e.pos.clone().add(new THREE.Vector3(0,2.5,0)),text:String(Math.round(amount)),color:'#ffedaa',life:.85});
  if(knock&&e.kind!=='dummy'){const d=e.pos.clone().sub(player.pos);d.y=0;d.normalize();e.pos.addScaledVector(d,knock*(e.boss?.35:1));pushOutOfSolids(e.pos,.55);if(!(e.boss&&player.flying))e.pos.y=world.getHeight(e.pos.x,e.pos.z);}
  if(e.hp<=0){e.dead=true;e.deathTime=0;audio.play('explode');effects.burst(e.pos.clone().add(new THREE.Vector3(0,1,0)),e.kind==='dummy'?0xd2b07a:0xffcf6e,1.5);if(target===e)target=null;
    const kind=e.kind==='captain'?'scout':e.kind;event({type:'defeat',kind,id:e.id});
    if(e.kind==='piccolo'){banner('Above your limits','You can fly. The sky is part of your world now.','PICCOLO’S TRIAL COMPLETE');setTimeout(()=>{const n=npcs.find(n=>n.id==='piccolo');if(n)n.actor.group.visible=true;},1500);}
    if(e.kind==='raditz')banner('A world beyond Earth','Namek is now reachable from the Worlds menu.','THE SAIYAN CHALLENGE');
    player.ki=Math.min(stats.maxKi,player.ki+9);
  }
}
function damagePlayer(amount,origin){
  if(player.invuln>0||mode!=='play')return;
  if(player.guard&&player.ki<3){player.guard=false;toast('Guard broken · gather your ki.',1400);}
  const dmg=calculateDamage({base:amount,blocking:player.guard,guardReduction:stats.guardReduction});
  player.hp=Math.max(0,player.hp-dmg);player.hurt=.35;player.invuln=.2;player.combatTime=7;
  if(!player.guard&&player.discTimer>0){player.discTimer=0;player.attackTimer=0;if(discCharge)discCharge.visible=false;toast('Disc interrupted · create an opening first.',1600);}
  if(player.guard){player.ki=Math.max(0,player.ki-3);audio.play('block');effects.ring(player.pos.clone().add(new THREE.Vector3(0,1.1,0)),0xa1e1f0,.8);}
  else{audio.play('hit',.5);shake=.16*settings.cameraShake;effects.burst(player.pos.clone().add(new THREE.Vector3(0,1.3,0)),0xffad78,.6);}
  floaters.push({pos:player.pos.clone().add(new THREE.Vector3(0,2.4,0)),text:player.guard?'GUARD '+dmg:'−'+dmg,color:player.guard?'#b8f4ff':'#ffbc9e',life:.85});
  if(player.hp<=0)defeatPlayer();
}
function defeatPlayer(){
  setMode('defeat');$('transition').style.opacity='.85';
  setTimeout(()=>{
    if(fault||mode!=='defeat')return;
    player.pos.set(world.spawn.x,world.getHeight(world.spawn.x,world.spawn.z),world.spawn.z);player.hp=stats.maxHp;player.ki=stats.maxKi;player.flying=false;target=null;
    for(const e of enemies)if(!e.dead){e.pos.copy(e.home);e.hp=e.maxHp;e.aggro=false;e.windup=0;e.cooldown=1;}
    $('transition').style.opacity='0';setMode('play');banner('Back on your feet','Your progress is safe. Guard, dodge, and watch the enemy’s wind-up.','ANOTHER CHANCE');saveGame();updateCamera(1,true);
  },1000);
}
function getMoveVector(){
  let x=move.x+(actionHeld('right')?1:0)-(actionHeld('left')?1:0);
  let y=move.y+(actionHeld('back')?1:0)-(actionHeld('forward')?1:0);
  const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}
  return temp.set(Math.cos(player.yaw)*x+Math.sin(player.yaw)*y,0,-Math.sin(player.yaw)*x+Math.cos(player.yaw)*y);
}
function movePlayer(dx,dz){
  const r=world.radius-3,nx=player.pos.x+dx,nz=player.pos.z+dz,len=Math.hypot(nx,nz);
  let x=len>r?nx/len*r:nx,z=len>r?nz/len*r:nz;
  for(const c of world.colliders||[]){
    if(player.pos.y>c.height+.2)continue;const d=Math.hypot(x-c.x,z-c.z),rr=c.r+.45;if(d<rr&&d>.001){x=c.x+(x-c.x)/d*rr;z=c.z+(z-c.z)/d*rr;}
  }
  player.pos.x=x;player.pos.z=z;
}
function pushOutOfSolids(pos,radius=.5){
  for(const c of world.colliders||[]){
    if(pos.y>c.height+.2)continue;
    const d=Math.hypot(pos.x-c.x,pos.z-c.z),r=c.r+radius;
    if(d<r&&d>.0001){pos.x=c.x+(pos.x-c.x)/d*r;pos.z=c.z+(pos.z-c.z)/d*r;}
  }
  const l=Math.hypot(pos.x,pos.z),r=world.radius-3;if(l>r){pos.x*=r/l;pos.z*=r/l;}
}
function solidIntersection(a,b){
  let first=terrainIntersection(a,b);
  for(const c of world.colliders||[]){
    first=Math.min(first,segmentCylinderHit(a,b,c,world.getHeight(c.x,c.z)-.5));
  }return first;
}
function updatePlayer(dt){
  for(const key of ['attackTimer','attackCooldown','comboWindow','dodge','dodgeCooldown','hurt','invuln','beamCooldown','discCooldown','attackBuffer','combatTime'])player[key]=Math.max(0,player[key]-dt);
  if(player.pendingHit>0){player.pendingHit-=dt;if(player.pendingHit<=0)resolveStrike();}
  if(player.beamTimer>0){player.beamTimer-=dt;if(player.beamTimer<=0)resolveBeam();}
  if(player.discTimer>0){player.discTimer-=dt;if(player.discTimer<=0)resolveDisc();}
  if(heldAttack||actionHeld('attack')||player.attackBuffer>0)strike(false);
  player.yaw-=look.x*dt*2.4*settings.touchSensitivity;player.pitch=clamp(player.pitch+look.y*dt*1.6*settings.touchSensitivity*(settings.invertY?-1:1),-.8,1.15);
  const previousY=player.pos.y,direction=getMoveVector(),mag=direction.length(),running=actionHeld('sprint')||touchMode&&mag>.92;
  const speed=stats.speed*(player.flying?(running?3.5:2.8):running?1.65:1)*(player.guard?.4:1)*((player.beamTimer>0||player.discTimer>0)?.12:1)*(state.world==='kaio'?.75:1);
  player.motion.lerp(direction.clone().multiplyScalar(speed),1-Math.exp(-dt*(mag>.05?15:22)));
  if(player.motion.lengthSq()<.0001)player.motion.set(0,0,0);
  movePlayer(player.motion.x*dt,player.motion.z*dt);player.moveSpeed=player.motion.length();
  if(mag>.05){player.charge=false;
    if(!target)player.face=Math.atan2(direction.x,direction.z);
    player.stepTime+=dt;if(player.stepTime>(running?.27:.38)&&!player.flying){audio.play('step');player.stepTime=0;}
  }
  if(target&&!target.dead){facingToward(target);if(distance(player.pos,target.pos)>75)target=null;}
  if(player.dodge>0)movePlayer(player.dodgeDir.x*24*dt,player.dodgeDir.z*24*dt);
  const land=world.getHeight(player.pos.x,player.pos.z),ground=Math.max(land,world.waterLevel+.12);
  if(player.flying){
    if(actionHeld('jump'))player.flightHeight=clamp(player.flightHeight+(running?18:12)*dt,FLIGHT_MIN,FLIGHT_MAX);
    if(actionHeld('descend'))player.flightHeight=clamp(player.flightHeight-(running?18:12)*dt,FLIGHT_MIN,FLIGHT_MAX);
    player.pos.y=lerp(player.pos.y,ground+player.flightHeight,1-Math.exp(-dt*4));player.ki=Math.max(0,player.ki-dt*(running?2.1:1.1));if(player.ki<=0){player.flying=false;toast('Your ki is empty. Returning to the ground.');}
  }else{player.velocityY-=22*dt;player.pos.y+=player.velocityY*dt;if(player.pos.y<=ground){player.pos.y=ground;player.velocityY=0;}}
  if(land<world.waterLevel-.2&&!player.flying){movePlayer(-direction.x*stats.speed*dt*.6,-direction.z*stats.speed*dt*.6);}
  if(land>world.waterLevel+.2)safePosition.copy(player.pos);
  if(player.charge&&state.unlocks.kiBlast&&mag<.05&&!player.flying){
    player.ki=Math.min(stats.maxKi,player.ki+stats.chargeRate*dt);player.chargingSeconds+=dt;chargeSound-=dt;
    if(chargeSound<=0){audio.play('charge');chargeSound=.65;}
    if(player.chargingSeconds>=.5){event({type:'charge',seconds:player.chargingSeconds},{silent:true});player.chargingSeconds=0;}
  }else if(!player.flying){player.ki=Math.min(stats.maxKi,player.ki+stats.kiRegen*dt);}
  if(player.combatTime<=0&&player.hp<stats.maxHp)player.hp=Math.min(stats.maxHp,player.hp+stats.maxHp*.012*dt);
  hero.group.position.copy(player.pos);hero.group.rotation.y=lerpAngle(hero.group.rotation.y,player.face,1-Math.exp(-dt*18));
  hero.update(dt,{time:clock,moving:Math.min(1,player.moveSpeed/stats.speed),moveSpeed:player.moveSpeed,attacking:player.attackTimer>0?1-player.attackTimer/player.attackDuration:0,attackActive:player.attackTimer>0,attackKind:player.attackKind,combo:player.combo,charging:player.charge,flying:player.flying,blocking:player.guard,hurt:player.hurt,verticalSpeed:(player.pos.y-previousY)/Math.max(.001,dt),dodging:player.dodge/.3});
  if(discCharge){discCharge.visible=player.discTimer>0;discCharge.position.copy(player.pos).add(new THREE.Vector3(Math.cos(player.face)*.5,2.65,-Math.sin(player.face)*.5));discCharge.rotation.y=clock*14;discCharge.scale.setScalar(clamp((.6-player.discTimer)/.4,.05,1));}
  aura.update(dt,clock,player.beamTimer>0?1:player.charge?.85:player.flying?.4:0);
  $('hit-flash').style.opacity=player.hurt*.9;
  for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.group.position.y=p.baseY+Math.sin(clock*2+p.phase)*.14;p.group.rotation.y=clock*.45;
    if(distance(player.pos,p.group.position)<1.6&&Math.abs(player.pos.y+1-p.group.position.y)<2.7){const res=event({type:'collect',id:p.id,kind:p.type,world:state.world});if(res.success){audio.play('pickup');effects.ring(p.group.position,0xffd16a,1);scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});pickups.splice(i,1);}}
  }
}
function lerpAngle(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
function updateEnemies(dt){
  for(const e of enemies){
    if(e.dead){e.deathTime+=dt;e.actor.update(dt,{time:clock,dead:true});if(e.deathTime>1.1)e.actor.group.visible=false;continue;}
    const d=distance(e.pos,player.pos);e.actor.group.visible=d<115;
    if(!e.actor.group.visible)continue;
    e.hurt=Math.max(0,e.hurt-dt);e.stagger=Math.max(0,e.stagger-dt);e.cooldown=Math.max(0,e.cooldown-dt);e.attack=Math.max(0,e.attack-dt);
    if(e.kind==='dummy'){e.actor.update(dt,{time:clock,hurt:e.hurt});continue;}
    if(e.kind==='raditz'&&!state.unlocks.flight&&d>14){e.actor.update(dt,{time:clock});continue;}
    const aggroRange=e.boss?24:16;if(d<aggroRange&&Math.abs(player.pos.y-e.pos.y)<22)e.aggro=true;
    if(d>48&&e.kind!=='piccolo'){e.aggro=false;e.windup=0;}
    let moving=0;
    if(e.aggro&&e.stagger<=0){
      e.actor.group.rotation.y=Math.atan2(player.pos.x-e.pos.x,player.pos.z-e.pos.z);
      if(e.windup>0){
        e.windup-=dt;
        if(e.windup<=0){e.attack=.4;e.cooldown=e.boss?1.1:1.5;if(d<3.4&&Math.abs(e.pos.y-player.pos.y)<3.5&&solidIntersection(e.pos.clone().add(new THREE.Vector3(0,1.2,0)),player.pos.clone().add(new THREE.Vector3(0,1.2,0)))>=1)damagePlayer(e.kind==='raditz'?27:e.kind==='piccolo'?19:e.kind==='captain'?24:e.kind==='scout'?19:11,e.pos);}
      }else if(d>2.7){
        const speed=(e.boss?5.1:e.kind==='scout'?4.3:3.7)*(d>14?1.3:1);const v=player.pos.clone().sub(e.pos);v.y=0;v.normalize();
        for(const other of enemies){if(other===e||other.dead||other.kind==='dummy')continue;const sep=e.pos.clone().sub(other.pos);sep.y=0;const l=sep.length();if(l<2&&l>.01)v.addScaledVector(sep.normalize(),(2-l)*1.4);}
        v.normalize();e.pos.addScaledVector(v,speed*dt);moving=1;
      }else if(e.cooldown<=0){e.windup=e.boss?.62:.8;e.windupMax=e.windup;effects.ring(e.pos.clone().add(new THREE.Vector3(0,.08,0)),0xff7962,1);}
      e.projectileTimer-=dt;
      if(e.projectileTimer<=0&&d>5&&d<36){const from=e.pos.clone().add(new THREE.Vector3(0,1.3,0)),dir=player.pos.clone().add(new THREE.Vector3(0,1.1,0)).sub(from).normalize();spawnShot(from,dir,true,e.boss?22:13);e.projectileTimer=e.boss?2.1:3.7;}
    }else if(!e.aggro&&distance(e.pos,e.home)>1){const v=e.home.clone().sub(e.pos);v.y=0;e.pos.addScaledVector(v.normalize(),dt*2);moving=.5;}
    pushOutOfSolids(e.pos,.5);const floor=world.getHeight(e.pos.x,e.pos.z);e.pos.y=e.boss&&player.flying&&e.aggro?lerp(e.pos.y,player.pos.y,1-Math.exp(-dt*2.5)):Math.max(floor,world.waterLevel+.1);
    e.actor.update(dt,{time:clock,moving,moveSpeed:moving*5,attacking:e.attack>0?1-e.attack/.4:0,attackActive:e.attack>0,attackKind:'melee',combo:1,charging:e.windup>0,flying:e.boss&&player.flying&&e.aggro,hurt:e.hurt});
  }
}
function updateMentors(dt){
  const cinematic=conversation&&['dialogue','menu'].includes(mode);
  for(const npc of npcs){
    const group=npc.actor.group,d=distance(group.position,player.pos);
    group.visible=!(npc.id==='piccolo'&&enemies.some(e=>e.kind==='piccolo'&&!e.dead));
    if(!group.visible)continue;
    const talking=cinematic&&conversation.npc===npc;
    const face=talking?conversation.cameraYaw-.2:d<8?Math.atan2(player.pos.x-npc.x,player.pos.z-npc.z):(npc.facing??group.rotation.y);
    group.rotation.y=lerpAngle(group.rotation.y,face,1-Math.exp(-dt*3.5));
    const head=talking?.2:d<11?Math.atan2(Math.sin(Math.atan2(player.pos.x-npc.x,player.pos.z-npc.z)-group.rotation.y),Math.cos(Math.atan2(player.pos.x-npc.x,player.pos.z-npc.z)-group.rotation.y)):0;
    npc.actor.update(dt,{time:clock,talking,activity:npc.activity&&npc.activity!=='idle'?npc.activity:npc.profile.activity,lookYaw:head,lookPitch:talking?-.035:0});
    if(npc.bubble){npc.bubble.life-=dt;if(npc.bubble.life<=0)npc.bubble=null;}
  }
  if(mode==='play'&&player.combatTime<=0){
    npcBubbleClock-=dt;
    if(npcBubbleClock<=0){
      const near=npcs.filter(n=>n.actor.group.visible&&distance(n.actor.group.position,player.pos)<10&&n.profile.barks?.length).sort((a,b)=>distance(a.actor.group.position,player.pos)-distance(b.actor.group.position,player.pos))[0];
      if(near){near.bubble={text:near.profile.barks[near.barkIndex++%near.profile.barks.length],life:4.8};npcBubbleClock=23;}
      else npcBubbleClock=2;
    }
  }
}
function updateShots(dt){
  for(let i=shots.length-1;i>=0;i--){
    const s=shots[i],prev=s.mesh.position.clone(),next=prev.clone().addScaledVector(s.dir,s.speed*dt),isDisc=s.kind==='disc';s.life-=dt;s.trail+=dt;
    const contacts=[],groundT=terrainIntersection(prev,next);if(groundT<1)contacts.push({kind:'ground',t:groundT});
    for(const collider of world.colliders||[]){const t=segmentCylinderHit(prev,next,collider,world.getHeight(collider.x,collider.z)-.5,isDisc?.55:.12);if(t<1)contacts.push({kind:'solid',t,collider});}
    if(s.enemy){const t=segmentSphereHit(prev,next,player.pos.clone().add(new THREE.Vector3(0,1.2,0)),.9);if(t<1)contacts.push({kind:'player',t});}
    else for(const enemy of enemies){if(enemy.dead||s.hitEnemies?.has(enemy.id))continue;const t=segmentSphereHit(prev,next,enemy.pos.clone().add(new THREE.Vector3(0,1.2,0)),isDisc?1.05:.9);if(t<1)contacts.push({kind:'enemy',t,enemy});}
    if(fieldActivities)contacts.push(...fieldActivities.contacts(prev,next,s));
    contacts.sort((a,b)=>a.t-b.t);let stopped=false,impact=null;
    for(const contact of contacts){
      impact=prev.clone().lerp(next,contact.t);
      if(contact.kind==='ground'){stopped=true;break;}
      if(contact.kind==='solid'){
        const result=damageScenery(contact.collider,isDisc?80:s.enemy?s.damage:28,isDisc?'disc':'blast',impact,s.dir);
        if(isDisc&&result?.destroyed)continue;
        stopped=true;break;
      }
      if(contact.kind==='player'){damagePlayer(s.damage,prev);stopped=true;break;}
      if(contact.kind==='equipment'){
        s.hitEquipment??=new Set();s.hitEquipment.add(contact.object.id);fieldActivities.hit(contact.object);
        if(isDisc){
          const recorded=event({type:'side-technique-hit',id:contact.object.id,world:state.world,technique:'disc'},{silent:contact.object.done});
          if(recorded.success){audio.play('pickup');effects.ring(contact.object.center,0xffe6a6,1.2);}
          s.pierceLeft--;if(s.pierceLeft>0)continue;
        }else if(!contact.object.done)toast('Precision practice: hit the frame with Destructo Disc.',1700);
        stopped=true;break;
      }
      if(contact.enemy.dead)continue;
      damageEnemy(contact.enemy,s.damage,isDisc?2:.8,isDisc?0xffe699:0x9beaff);
      if(isDisc){s.hitEnemies.add(contact.enemy.id);s.pierceLeft--;if(s.pierceLeft>0)continue;}
      stopped=true;break;
    }
    s.mesh.position.copy(stopped&&impact?impact:next);if(isDisc)s.mesh.rotation.y+=dt*18;
    if(s.trail>(isDisc?.1:.08)){effects.ring(s.mesh.position,isDisc?0xffe78f:s.enemy?0xffad5c:0x9cefff,isDisc?.42:.17);s.trail=0;}
    if(s.mesh.position.y<world.getHeight(s.mesh.position.x,s.mesh.position.z)+.05)stopped=true;
    if(stopped||s.life<=0){if(stopped)effects.burst(s.mesh.position,isDisc?0xffe7a2:s.enemy?0xffbe73:0x94e4ff,.6);scene.remove(s.mesh);shots.splice(i,1);}
  }
}
function segmentDistance(p,a,b){const ab=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(ab)/Math.max(.00001,ab.lengthSq()),0,1);return p.distanceTo(a.clone().addScaledVector(ab,t));}
function updateCamera(dt,instant=false){
  if(mode==='title'||mode==='setup'){
    const t=titleOrbit;cameraGoal.set(19+Math.sin(t*.025)*1.2,world.getHeight(10,60)+7,73+Math.cos(t*.025));lookAt.set(-9,world.getHeight(0,42)+2,45);
    if(innerWidth<600){cameraGoal.set(19,world.getHeight(10,60)+5,73);lookAt.set(8,world.getHeight(0,42)+3.6,48);}
  }else if(conversation&&['dialogue','menu'].includes(mode)){
    const n=conversation.npc,base=n.actor.group.position,height=n.actor.height,angle=conversation.cameraYaw;
    const d=innerWidth<600?4.5:3.65;
    cameraGoal.set(base.x+Math.sin(angle)*d,base.y+height*.76,base.z+Math.cos(angle)*d);
    cameraGoal.y=Math.max(cameraGoal.y,world.getHeight(cameraGoal.x,cameraGoal.z)+1.2);
    lookAt.set(base.x,base.y+height*(innerWidth<600?.35:.36),base.z);
  }else{
    if(target&&!target.dead&&cameraManuallyMoved<=0){const desired=Math.atan2(player.pos.x-target.pos.x,player.pos.z-target.pos.z);player.yaw=lerpAngle(player.yaw,desired,1-Math.exp(-dt*3));}
    const d=settings.cameraDistance*(player.flying?1.25:1),cp=Math.cos(player.pitch),shoulder=.65;
    cameraGoal.set(player.pos.x+Math.sin(player.yaw)*d*cp+Math.cos(player.yaw)*shoulder,player.pos.y+2.1+Math.sin(player.pitch)*d,player.pos.z+Math.cos(player.yaw)*d*cp-Math.sin(player.yaw)*shoulder);
    cameraGoal.y=Math.max(cameraGoal.y,world.getHeight(cameraGoal.x,cameraGoal.z)+1.1,world.waterLevel+1);
    lookAt.copy(player.pos).add(new THREE.Vector3(0,1.65,0)).addScaledVector(viewDirection(),40);
  }
  if(instant)camera.position.copy(cameraGoal);else camera.position.lerp(cameraGoal,1-Math.exp(-dt*(mode==='title'?1.3:9)));
  if(shake>0&&settings.cameraShake){camera.position.x+=(Math.random()-.5)*shake;camera.position.y+=(Math.random()-.5)*shake;shake=Math.max(0,shake-dt*1.5);}
  camera.lookAt(lookAt);
  const shadowCenter=mode==='title'?new THREE.Vector3(0,world.getHeight(0,42),40):player.pos;
  sun.position.copy(shadowCenter).add(new THREE.Vector3(-50,95,38));sun.target.position.copy(shadowCenter);sun.target.updateMatrixWorld();
}

function project(pos){
  screenVector.copy(pos).project(camera);
  return {x:(screenVector.x*.5+.5)*innerWidth,y:(-.5*screenVector.y+.5)*innerHeight,visible:screenVector.z<1&&screenVector.z>0&&Math.abs(screenVector.x)<1.1&&Math.abs(screenVector.y)<1.1};
}
function renderLabels(dt){
  labelCtx.clearRect(0,0,innerWidth,innerHeight);
  if(mode==='title'||mode==='setup'||mode==='dialogue'||conversation&&mode==='menu')return;
  labelCtx.textAlign='center';labelCtx.textBaseline='middle';
  const drawText=(text,x,y,color='#ffedc5',size=12)=>{
    labelCtx.font='700 '+size+'px Arial';labelCtx.lineWidth=3;labelCtx.strokeStyle='#163b36dd';labelCtx.strokeText(text,x,y);labelCtx.fillStyle=color;labelCtx.fillText(text,x,y);
  };
  for(const n of npcs){
    if(!n.actor.group.visible)continue;const d=distance(player.pos,n.actor.group.position);if(d>35)continue;
    const p=project(n.actor.group.position.clone().add(new THREE.Vector3(0,n.actor.height+.7,0)));if(!p.visible)continue;
    const quest=getActiveQuest(state),isQuest=quest.npc===n.id||quest.x===n.x&&quest.z===n.z;
    const jobs=getNpcJobs(state,n.characterId),ready=jobs.some(j=>j.status==='ready'),available=jobs.some(j=>j.status==='available');
    drawText(isQuest?'◆':ready?'✓':available?'!':'◇',p.x,p.y-17,isQuest?'#ffd17e':ready||available?'#95e8d4':'#d0eee0',19);
    if(d<18)drawText(n.profile.name,p.x,p.y,touchMode?'#fff1cc':'#fff6db',touchMode?11:12);
    if(n.bubble&&d<12&&mode==='play'){
      labelCtx.font='600 12px Arial';const words=n.bubble.text.split(' '),lines=[];let line='';
      for(const word of words){const next=line?line+' '+word:word;if(labelCtx.measureText(next).width>230&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);
      const width=250,height=lines.length*17+18,x=clamp(p.x-width/2,12,innerWidth-width-12),y=Math.max(18,p.y-42-height);
      labelCtx.fillStyle='#132e31ed';labelCtx.fillRect(x,y,width,height);labelCtx.fillStyle=n.profile.color;labelCtx.fillRect(x,y,3,height);labelCtx.textAlign='left';
      lines.forEach((text,i)=>{labelCtx.fillStyle='#f2f0dc';labelCtx.fillText(text,x+12,y+16+i*17);});labelCtx.textAlign='center';
    }
  }
  for(const object of fieldActivities?.objects||[]){
    if(!object.group.visible||object.done||distance(player.pos,object.pos)>16)continue;
    const fp=project(object.center.clone().add(new THREE.Vector3(0,.75,0)));if(!fp.visible)continue;
    drawText(object.kind==='precision'?'◎':object.kind==='checkpoint'?'◇':'◆',fp.x,fp.y,object.kind==='precision'?'#f2c471':'#a4f0df',16);
    if(distance(player.pos,object.pos)<7)drawText(object.name,fp.x,fp.y+17,'#e2fff1',11);
  }
  const request=currentRequest();
  if(request&&request.world===state.world&&Math.hypot(player.pos.x-request.x,player.pos.z-request.z)>7){
    const rp=project(new THREE.Vector3(request.x,world.getHeight(request.x,request.z)+4.6,request.z));
    if(rp.visible){drawText('◇',rp.x,rp.y,'#94ecd7',21);drawText(Math.round(Math.hypot(player.pos.x-request.x,player.pos.z-request.z))+' m',rp.x,rp.y+17,'#c8ffeb',10);}
  }
  for(const e of enemies){
    if(e.dead||!e.actor.group.visible)continue;const d=distance(player.pos,e.pos);if(d>27&&target!==e)continue;
    const p=project(e.pos.clone().add(new THREE.Vector3(0,e.actor.height+.55,0)));if(!p.visible)continue;
    if(e.aggro||target===e||e.kind==='dummy'){
      const width=e.boss?76:48;labelCtx.fillStyle='#193a36cc';labelCtx.fillRect(p.x-width/2,p.y,width,4);labelCtx.fillStyle=e.kind==='dummy'?'#dfc98d':'#ee8c67';labelCtx.fillRect(p.x-width/2,p.y,width*clamp(e.hp/e.maxHp,0,1),4);
      if(target===e||d<10)drawText(ENEMY_NAMES[e.kind],p.x,p.y-12,e.boss?'#ffc37c':'#f0e9d0',10);
    }
    if(e.windup>0){drawText('!',p.x,p.y-32,'#ff8667',27);}
    if(target===e){
      const center=project(e.pos.clone().add(new THREE.Vector3(0,1.2,0)));labelCtx.strokeStyle='#ffe0a1';labelCtx.lineWidth=1.6;const s=25;
      for(const [sx,sy]of [[-1,-1],[1,-1],[-1,1],[1,1]]){labelCtx.beginPath();labelCtx.moveTo(center.x+sx*s,center.y+sy*(s-8));labelCtx.lineTo(center.x+sx*s,center.y+sy*s);labelCtx.lineTo(center.x+sx*(s-8),center.y+sy*s);labelCtx.stroke();}
    }
  }
  const quest=getActiveQuest(state);
  if(!quest.complete&&quest.world===state.world&&Math.hypot(player.pos.x-quest.x,player.pos.z-quest.z)>6){
    const qp=project(new THREE.Vector3(quest.x,world.getHeight(quest.x,quest.z)+7,quest.z));
    if(qp.visible){drawText('◆',qp.x,qp.y,'#ffce6b',23);drawText(Math.round(Math.hypot(player.pos.x-quest.x,player.pos.z-quest.z))+' m',qp.x,qp.y+20,'#fff1b9',10);}
    else{
      const dx=quest.x-player.pos.x,dz=quest.z-player.pos.z,angle=Math.atan2(dx,dz)-player.yaw;
      const sign=Math.sin(angle)>0?-1:1,x=innerWidth/2+sign*(innerWidth*.43);
      drawText(sign>0?'›':'‹',x,innerHeight*.45,'#ffdb93',38);
    }
  }
  for(let i=floaters.length-1;i>=0;i--){const f=floaters[i];f.life-=dt;f.pos.y+=dt*.9;const p=project(f.pos);if(p.visible){labelCtx.globalAlpha=Math.min(1,f.life*2.5);drawText(f.text,p.x,p.y,f.color,17);labelCtx.globalAlpha=1;}if(f.life<=0)floaters.splice(i,1);}
}
function drawRadar(ctx=radarCtx,size=256,full=false){
  if(!world)return;const radius=full?world.radius:68,center=full?{x:0,z:0}:player.pos,half=size/2,scale=(half-12)/radius;
  ctx.clearRect(0,0,size,size);ctx.save();ctx.beginPath();if(full)ctx.rect(0,0,size,size);else ctx.arc(half,half,half,0,Math.PI*2);ctx.clip();
  ctx.fillStyle=state.world==='namek'?'#315668':state.world==='kaio'?'#74678b':'#2b606b';ctx.fillRect(0,0,size,size);
  const step=full?8:6;
  for(let px=0;px<size;px+=step)for(let py=0;py<size;py+=step){
    const x=center.x+(px-half)/scale,z=center.z+(py-half)/scale,h=world.getHeight(x,z);
    if(h>world.waterLevel){const light=clamp(h/30,0,1);ctx.fillStyle=state.world==='namek'?(light>.5?'#8fbbaa':'#619d9c'):state.world==='kaio'?'#8caf68':z<-40?(light>.5?'#a7a177':'#86966b'):(light>.3?'#92ae73':'#6c9b70');ctx.fillRect(px,py,step+.5,step+.5);}
  }
  ctx.strokeStyle='#e3d9a81d';ctx.lineWidth=1;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(half+i*size/5,0);ctx.lineTo(half+i*size/5,size);ctx.stroke();ctx.beginPath();ctx.moveTo(0,half+i*size/5);ctx.lineTo(size,half+i*size/5);ctx.stroke();}
  const point=(x,z)=>({x:half+(x-center.x)*scale,y:half+(z-center.z)*scale});
  for(const landmark of world.landmarks){const p=point(landmark.x,landmark.z);ctx.fillStyle=landmark.type==='region'?'#e5e2bc':'#d0f2e5';ctx.beginPath();ctx.arc(p.x,p.y,full?4:3,0,Math.PI*2);ctx.fill();if(full){ctx.fillStyle='#eef2cf';ctx.strokeStyle='#1c453c';ctx.lineWidth=3;ctx.font='600 10px Arial';ctx.textAlign='center';ctx.strokeText(landmark.name,p.x,p.y-10);ctx.fillText(landmark.name,p.x,p.y-10);}}
  for(const e of enemies){if(e.dead||e.kind==='dummy')continue;const p=point(e.pos.x,e.pos.z);ctx.fillStyle=e.boss?'#ffb079':'#ee917c';ctx.beginPath();ctx.arc(p.x,p.y,e.boss?4:2.5,0,Math.PI*2);ctx.fill();}
  for(const b of pickups){if(b.type!=='dragonball')continue;if(distance(player.pos,b.group.position)>(stats.radarUnlocked?stats.radarRange:20))continue;const p=point(b.x,b.z);ctx.fillStyle='#ffc45f';ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();}
  const quest=getActiveQuest(state);if(!quest.complete&&quest.world===state.world){const q=point(quest.x,quest.z);ctx.strokeStyle='#ffe29d';ctx.lineWidth=2;ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.stroke();}
  const request=currentRequest();if(request&&request.world===state.world){const p=point(request.x,request.z);ctx.strokeStyle='#9af5da';ctx.lineWidth=2;ctx.strokeRect(p.x-5,p.y-5,10,10);}
  if(full)for(const o of fieldActivities?.objects||[]){if(o.done)continue;const p=point(o.x,o.z);ctx.fillStyle=o.kind==='precision'?'#f4ce83':'#a9e7d6';ctx.fillRect(p.x-2,p.y-2,4,4);}
  const p=point(player.pos.x,player.pos.z);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-player.face);ctx.beginPath();ctx.moveTo(0,7);ctx.lineTo(-4,-4);ctx.lineTo(0,-2);ctx.lineTo(4,-4);ctx.closePath();ctx.fillStyle='#fff9d0';ctx.strokeStyle='#173b3a';ctx.lineWidth=1.3;ctx.fill();ctx.stroke();ctx.restore();
  if(!full){ctx.strokeStyle='#f4e8be55';ctx.lineWidth=1;ctx.beginPath();ctx.arc(half,half,half-11,0,Math.PI*2);ctx.stroke();}ctx.restore();
}
function updateHUD(){
  if(!world)return;const quest=getActiveQuest(state);
  $('fighter-name').textContent=state.name.toUpperCase();$('level-badge').textContent=state.level;$('power-label').textContent='POWER '+stats.power.toLocaleString();
  $('hp-fill').style.width=clamp(player.hp/stats.maxHp*100,0,100)+'%';$('ki-fill').style.width=clamp(player.ki/stats.maxKi*100,0,100)+'%';$('xp-fill').style.width=clamp(state.xp/stats.nextXp*100,0,100)+'%';
  $('hp-text').textContent=Math.ceil(player.hp)+' / '+stats.maxHp;$('ki-text').textContent=Math.floor(player.ki)+' / '+stats.maxKi;
  $('fighter-status').textContent=player.flying?'FLIGHT · KI '+Math.floor(player.ki):state.unlocks.flight?'EARTH’S RISING FIGHTER':'TURTLE SCHOOL INITIATE';
  $('world-name').textContent=WORLD_META[state.world].name.toUpperCase();
  let closest=world.landmarks.reduce((best,n)=>!best||Math.hypot(n.x-player.pos.x,n.z-player.pos.z)<Math.hypot(best.x-player.pos.x,best.z-player.pos.z)?n:best,null);
  $('region-name').textContent=closest?.name.toUpperCase()||'WILDERNESS';
  $('quest-title').textContent=quest.title;$('quest-objective').textContent=quest.detail||quest.objective;$('quest-distance').textContent=quest.complete?'':quest.world===state.world?Math.round(Math.hypot(player.pos.x-quest.x,player.pos.z-quest.z))+' m · '+(quest.target>1?Math.floor(quest.progress)+' / '+quest.target:'Track the gold marker'):'On '+(WORLD_META[quest.world]?.name||quest.world);
  const request=currentRequest();$('request-hud').hidden=!request||mode!=='play';
  if(request){$('request-title').textContent=request.title;$('request-objective').textContent=request.ready?'Return to the mentor':request.detail||request.objective;$('request-distance').textContent=request.world===state.world?Math.round(Math.hypot(player.pos.x-request.x,player.pos.z-request.z))+' m · '+(request.ready?'Reward ready':'Track the mint marker'):'On '+WORLD_META[request.world].name;}
  $('disc-ability').classList.toggle('locked',!state.unlocks.disc);
  $('ki-ability').classList.toggle('locked',!state.unlocks.kiBlast);$('flight-ability').classList.toggle('locked',!state.unlocks.flight);
  $('target-hud').hidden=!target||target.dead;
  if(target&&!target.dead){$('target-name').textContent=ENEMY_NAMES[target.kind].toUpperCase();$('target-level').textContent='Lv. '+target.level;$('target-fill').style.width=clamp(target.hp/target.maxHp*100,0,100)+'%';}
  let status=player.discTimer>0?'FORMING DESTRUCTO DISC':player.beamTimer>0?'KAMEHAMEHA':player.charge?'GATHERING KI':player.guard?'GUARDING':player.flying?'FLYING · '+Math.round(player.flightHeight)+' m':'';
  $('mode-indicator').hidden=!status||mode!=='play';$('mode-indicator').textContent=status;
  interactable=null;let best=4.5;
  for(const n of npcs){const d=distance(player.pos,n.actor.group.position);if(n.actor.group.visible&&d<best&&Math.abs(player.pos.y-n.actor.group.position.y)<3){interactable=n;best=d;}}
  const gate=world.landmarks.find(n=>n.id==='kaio-travel'&&Math.hypot(n.x-player.pos.x,n.z-player.pos.z)<4);
  if(gate)interactable=gate;
  for(const object of fieldActivities?.objects||[]){
    if(!object.group.visible||object.done&&['component','supply','checkpoint'].includes(object.kind))continue;
    const d=distance(player.pos,object.pos);
    if(d<Math.min(best,2.9)&&Math.abs(player.pos.y-object.pos.y)<2){interactable={id:object.id,field:true,object};best=d;}
  }
  $('interact-prompt').hidden=!interactable||mode!=='play';
  if(interactable)$('interact-label').textContent=scanActivity?'Cancel survey':interactable.field?(interactable.object.kind==='scan'?'Survey station':interactable.object.kind==='precision'?'Precision practice':interactable.object.kind==='checkpoint'?'Training checkpoint':'Recover '+interactable.object.name):interactable.id==='kaio-travel'?'Return to the worlds':'Talk to '+(NPC_NAMES[interactable.id]||interactable.npc||interactable.name);
  if(mode==='play')for(const n of world.landmarks)if(Math.hypot(player.pos.x-n.x,player.pos.z-n.z)<10&&!state.discoveries.includes(n.id)){
    // Update locally first to avoid recursively re-entering this discovery.
    const res=dispatchEvent(state,{type:'discover',id:n.id,name:n.name});state=res.state;stats=getStats(state);for(const msg of res.notices)toast(msg);if(res.rewards.some(r=>r.type==='level')){player.hp=stats.maxHp;player.ki=stats.maxKi;audio.play('level');}saveGame();
  }
  drawRadar();updateDragonRadar();
}
function currentRequest(){return getSideStoryObjective({...state,position:{x:player.pos.x,z:player.pos.z}});}
function endConversation(){conversation=null;setMode('play');requestCamera();}
function showConversation(npc){
  if(!npc?.actor)return;
  const id=canonicalNpcId(npc.id),profile=getCharacterProfile(id),dialogue=getDialogue(state,id);
  conversation={npc,id,profile,dialogue,lines:dialogue.lines,index:0,kind:'main',topic:'',cameraYaw:npc.actor.group.rotation.y+.2};
  npc.bubble=null;setMode('dialogue');renderConversation();
}
function conversationLines(lines,{kind='topic',title='',jobId=null}={}){
  if(!conversation)return;
  Object.assign(conversation,{lines:lines.filter(Boolean),index:0,kind,topic:title,jobId});renderConversation();
}
function showJobConversation(id){
  const job=getNpcJobs(state,conversation.id).find(j=>j.id===id);if(!job)return;
  const line=job.status==='complete'?job.completeLine:job.status==='ready'?job.readyLine:job.status==='active'?job.progressLine:job.status==='locked'?job.requirement:job.intro;
  conversationLines([line,job.status==='locked'?null:`${job.objective} ${job.status==='active'?job.detail:job.status==='complete'?'Request complete.':job.rewardLabel}`],{kind:'job',title:job.title,jobId:id});
}
function renderConversation(){
  if(!conversation)return;
  const c=conversation,profile=c.profile,final=c.index>=c.lines.length-1;
  $('dialogue').style.setProperty('--speaker-color',profile.color);
  $('dialogue-name').textContent=profile.name;$('dialogue-role').textContent=profile.title;
  $('dialogue-page').textContent=(c.topic?c.topic+' · ':'')+(c.index+1)+' / '+c.lines.length;
  $('dialogue-text').textContent=c.lines[c.index]||'';
  const actions=$('dialogue-actions');actions.replaceChildren();
  const primary=document.createElement('button');primary.className='small-button';primary.dataset.dialoguePrimary='true';
  if(!final){primary.textContent='Continue';primary.onclick=()=>{c.index++;renderConversation();};}
  else if(c.kind==='main'){primary.textContent=c.dialogue.actionLabel||'Continue';primary.onclick=finishMainConversation;}
  else if(c.kind==='job'){
    const job=getNpcJobs(state,c.id).find(j=>j.id===c.jobId);
    primary.textContent=job?.status==='available'?'Accept request':job?.status==='ready'?'Turn in request':job?.status==='active'?'Track request':'Back to conversation';
    primary.onclick=()=>{
      if(!job)return;
      if(['available','ready','active'].includes(job.status)){
        const type=job.status==='available'?'side-accept':job.status==='ready'?'side-turn-in':'side-track';
        const result=event({type,id:job.id,npc:c.id,world:state.world});
        if(result.success){if(type==='side-turn-in'){audio.play('level');conversationLines([job.completeLine,job.rewardLabel],{title:'Request complete'});}else endConversation();}
      }else showConversation(c.npc);
    };
  }else{primary.textContent='Back to conversation';primary.onclick=()=>showConversation(c.npc);}
  actions.append(primary);
  const leave=document.createElement('button');leave.className='subtle';leave.textContent='Leave';leave.onclick=endConversation;actions.append(leave);
  const topics=$('dialogue-topics');topics.innerHTML='<small>ASK ABOUT</small>';
  function topicButton(label,callback,badge=''){
    const b=document.createElement('button');b.textContent=label;
    if(badge){const tag=document.createElement('span');tag.textContent=badge;b.append(tag);}
    b.onclick=callback;topics.append(b);
  }
  for(const topic of profile.topics)topicButton(topic.label,()=>conversationLines(topic.lines,{title:topic.label}));
  for(const job of getNpcJobs(state,c.id))topicButton(job.title,()=>showJobConversation(job.id),{locked:'Later',available:'New request',active:job.detail,ready:'Ready',complete:'Complete'}[job.status]);
  if(c.id==='bulma'){
    topicButton('Capsule Workshop',()=>{workshopNpc=c.npc;openMenu('workshop');},stats.workshopUnlocked?'Open':'Field tests needed');
    topicButton('Travel routes',()=>openMenu('worlds'));
  }
  if(['roshi','kingkai'].includes(c.id))topicButton('Training disciplines',()=>openMenu('training'));
  if(['roshi','dende','bulma'].includes(c.id))topicButton('Buy a Senzu bean',()=>{event({type:'buy-senzu'});renderConversation();},'60 Zeny · '+state.inventory.zeny+' held');
  primary.focus({preventScroll:true});
}
function finishMainConversation(){
  if(!conversation)return;
  const c=conversation,id=c.id,dialogue=c.dialogue,npc=c.npc;
  event({type:'talk',id});
  if(dialogue.action==='spar'){
    endConversation();let e=enemies.find(e=>e.kind==='piccolo'&&!e.dead);if(!e)e=addEnemy({id:'piccolo-trial',type:'piccolo',x:-65,z:-65,level:4,boss:true});e.aggro=true;e.cooldown=2.3;target=e;player.hp=stats.maxHp;player.ki=stats.maxKi;player.pos.add(new THREE.Vector3(0,0,5));toast('Watch for the red wind-up. Dodge or guard, then counter.',5000);
  }else if(dialogue.action==='worlds')openMenu('worlds');
  else if(dialogue.action==='training')openMenu('training');
  else{if(['roshi','dende','kingkai'].includes(id)){player.hp=stats.maxHp;player.ki=stats.maxKi;}endConversation();}
  saveGame();updateHUD();
}
function interact(){
  if(mode!=='play')return;
  if(scanActivity){scanActivity=null;toast('Survey cancelled.',1400);return;}
  if(!interactable)return;
  if(interactable.field){interactWithField(interactable.object);return;}
  if(interactable.id==='kaio-travel'){openMenu('worlds');return;}
  showConversation(interactable);
}
function interactWithField(object){
  if(object.kind==='scan'){
    if(!stats.radarUnlocked){toast('Bulma can repair a Dragon Radar for you at the Capsule Outpost.');return;}
    if(object.done){toast('This station’s reading is already recorded.');return;}
    scanActivity={object,elapsed:0,duration:1.8,origin:player.pos.clone()};player.charge=false;player.guard=false;
    effects.ring(object.center,0x7be9dc,1.5);audio.play('charge');
  }else if(['component','supply'].includes(object.kind)){
    const result=event({type:'side-collect',id:object.id,world:state.world});
    if(result.success){effects.burst(object.center,0x8ce4d2,.65);audio.play('pickup');}
  }else if(object.kind==='precision')toast(object.done?'A clean hit is already recorded. This frame stays available for practice.':'Use Destructo Disc to hit the center of this frame. A blast does not count.');
  else if(object.kind==='checkpoint')toast(object.done?'This training post is recorded.':'Pass between the posts on foot to record this training checkpoint.');
}
function updateFieldActivities(dt){
  if(!fieldActivities)return;
  if(scanActivity){
    const scan=scanActivity;
    if(player.pos.distanceTo(scan.origin)>.65||player.hurt>0||player.attackTimer>0||player.flying){scanActivity=null;toast('Survey interrupted. Stand still beside the station to take a reading.',2400);}
    else{scan.elapsed+=dt;if(scan.elapsed>=scan.duration){scanActivity=null;const result=event({type:'side-scan',id:scan.object.id,world:state.world});if(result.success){effects.ring(scan.object.center,0x9bffe0,2);audio.play('pickup');}}}
  }
  for(const object of fieldActivities.objects){
    if(object.kind!=='checkpoint'||object.done||player.flying)continue;
    if(distance(player.pos,object.pos)<2&&Math.abs(player.pos.y-object.pos.y)<1.3){event({type:'side-checkpoint',id:object.id,world:state.world});audio.play('pickup');effects.ring(object.pos,0xf2c87f,1.4);}
  }
  $('activity-status').hidden=!scanActivity;
  if(scanActivity){$('activity-label').textContent='Surveying '+scanActivity.object.name;$('activity-fill').style.width=Math.min(100,scanActivity.elapsed/scanActivity.duration*100)+'%';$('activity-hint').textContent='Hold still · '+primaryLabel('interact')+' to cancel';}
}
function renderRequests(){
  const jobs=getSideStories(state),active=jobs.filter(j=>['active','ready'].includes(j.status));
  const statusName={locked:'Not yet available',available:'Speak with the mentor',active:'In progress',ready:'Return to the mentor',complete:'Complete'};
  $('menu-content').innerHTML='<div class="requests-intro"><span class="overline">PEOPLE & FIELDWORK</span><h3>There is more to a world than the next fight.</h3><p>Optional requests stay separate from the main journey. Speak with a mentor to accept a request, then return for its reward.</p><div class="request-totals"><strong>'+active.length+' active</strong><span>'+jobs.filter(j=>j.status==='complete').length+' / '+jobs.length+' complete</span></div></div><div class="request-list">'+jobs.map(job=>'<article class="request-row '+job.status+'"><div class="request-person">'+escapeHTML(getCharacterProfile(job.npc).name)+'<small>'+escapeHTML(WORLD_META[job.world].name)+'</small></div><div class="request-copy"><span class="request-state">'+statusName[job.status]+'</span><h3>'+escapeHTML(job.title)+'</h3><p>'+escapeHTML(job.description)+'</p><strong>'+escapeHTML(job.status==='locked'?job.requirement:job.status==='ready'?'Return to '+getCharacterProfile(job.npc).name:job.status==='complete'?'Reward received':job.detail)+'</strong><small>'+escapeHTML(job.rewardLabel)+'</small></div>'+(['active','ready'].includes(job.status)?'<button class="small-button" data-track-job="'+job.id+'">'+(job.tracked?'Tracking':'Track')+'</button>':'')+'</article>').join('')+'</div><h4>THE PEOPLE YOU MEET</h4><div class="people-notes">'+getCharacterProfiles().map(profile=>'<div><strong style="color:'+profile.color+'">'+escapeHTML(profile.name)+'</strong><small>'+escapeHTML(profile.shortRole)+'</small><p>'+escapeHTML(profile.description)+'</p></div>').join('')+'</div>';
  document.querySelectorAll('[data-track-job]').forEach(b=>b.onclick=()=>{event({type:'side-track',id:b.dataset.trackJob});renderRequests();});
}
function renderWorkshop(){
  const upgrades=getWorkshopUpgrades(state),atWorkshop=workshopNpc&&npcs.includes(workshopNpc)&&canonicalNpcId(workshopNpc.id)==='bulma'&&distance(player.pos,workshopNpc.actor.group.position)<7;
  $('menu-content').innerHTML='<div class="workshop-heading"><span class="overline">BULMA’S WORKBENCH</span><h3>Make your equipment keep up.</h3><p>'+(!atWorkshop?'Visit Bulma at the Capsule Outpost or Namek landing camp.':!stats.workshopUnlocked?'Finish Bulma’s radar-repair and Earth calibration requests to open the workshop.':'Capsule upgrades improve the kit you already carry. Installation is immediate; every design has a fixed rank limit.')+'</p><strong>'+state.inventory.zeny+' Zeny available</strong></div><div class="workshop-list">'+upgrades.map(u=>'<article class="workshop-row"><div><span class="overline">RANK '+u.rank+' / '+u.maxRank+'</span><h3>'+escapeHTML(u.name)+'</h3><p>'+escapeHTML(u.description)+'</p><span class="workshop-pips">'+('●'.repeat(u.rank))+('○'.repeat(u.maxRank-u.rank))+'</span></div><button class="small-button" data-workshop="'+u.id+'" '+(!u.available||!atWorkshop?'disabled':'')+'>'+(u.maxed?'Fully upgraded':u.locked?'Complete field tests':'Install · '+u.cost+' Zeny')+'</button></article>').join('')+'</div><p class="control-info">Repairs and upgrades are saved with your adventure. Your flight, techniques, and main journey still come from training.</p>';
  document.querySelectorAll('[data-workshop]').forEach(b=>b.onclick=()=>{if(!atWorkshop)return;const before=getStats(state),result=event({type:'workshop-buy',id:b.dataset.workshop});if(result.success){player.hp=Math.min(stats.maxHp,player.hp+Math.max(0,stats.maxHp-before.maxHp));player.ki=Math.min(stats.maxKi,player.ki+Math.max(0,stats.maxKi-before.maxKi));audio.play('pickup');}renderMenu();});
}
function toggleDragonRadar(){
  if(!stats.radarUnlocked){toast('Help Bulma repair the Dragon Radar at the Capsule Outpost.');return;}
  radarOpen=!radarOpen;updateDragonRadar();
}
function updateDragonRadar(){
  $('open-radar').hidden=!stats.radarUnlocked||mode!=='play';$('dragon-radar-panel').hidden=!radarOpen||!stats.radarUnlocked||mode!=='play';
  if($('dragon-radar-panel').hidden)return;
  const ctx=$('dragon-radar').getContext('2d'),size=280,half=140,range=stats.radarRange||80,scale=126/range;
  ctx.clearRect(0,0,size,size);ctx.fillStyle='#123c2a';ctx.fillRect(0,0,size,size);
  ctx.save();ctx.beginPath();ctx.arc(half,half,130,0,Math.PI*2);ctx.clip();ctx.fillStyle='#417e42';ctx.fillRect(0,0,size,size);
  ctx.strokeStyle='#a9db8a50';ctx.lineWidth=1;
  for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(half+i*35,0);ctx.lineTo(half+i*35,size);ctx.stroke();ctx.beginPath();ctx.moveTo(0,half+i*35);ctx.lineTo(size,half+i*35);ctx.stroke();}
  const pulse=(clock*.45)%1;ctx.beginPath();ctx.arc(half,half,pulse*130,0,Math.PI*2);ctx.strokeStyle='rgba(193,250,151,'+(1-pulse)*.55+')';ctx.stroke();
  const signals=pickups.filter(p=>p.type==='dragonball').map(p=>({p,d:distance(player.pos,p.group.position)})).sort((a,b)=>a.d-b.d),nearby=signals.filter(s=>s.d<=range);
  for(const {p,d} of nearby){const x=half+(p.x-player.pos.x)*scale,y=half+(p.z-player.pos.z)*scale;ctx.fillStyle='#ffe997';ctx.shadowColor='#e9ed83';ctx.shadowBlur=9;ctx.beginPath();ctx.arc(x,y,4.5+Math.sin(clock*4)*.6,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;if(stats.radarPrecision>=2){ctx.font='bold 13px Arial';ctx.fillText(String(p.stars||'?')+'★',x+8,y-6);}}
  ctx.save();ctx.translate(half,half);ctx.rotate(-player.yaw);ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(-5,6);ctx.lineTo(5,6);ctx.closePath();ctx.fillStyle='#efffd6';ctx.fill();ctx.restore();ctx.restore();
  ctx.strokeStyle='#d5e9ba';ctx.lineWidth=3;ctx.beginPath();ctx.arc(half,half,131,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#ecfbd1';ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.fillText('N',half,20);ctx.textAlign='left';
  const nearest=nearby[0];
  if(nearest){const dx=nearest.p.x-player.pos.x,dz=nearest.p.z-player.pos.z,angle=Math.atan2(dx,-dz);const bearing=['N','NE','E','SE','S','SW','W','NW'][((Math.round(angle/(Math.PI/4))%8)+8)%8];$('radar-reading').textContent=stats.radarPrecision>0?Math.round(nearest.d)+' m · '+bearing+' · '+nearby.length+' signal'+(nearby.length===1?'':'s'):'Signal detected · about '+Math.max(10,Math.round(nearest.d/10)*10)+' m';}
  else $('radar-reading').textContent=signals.length?'No signal within '+range+' m.':'All known signals recovered in this world.';
  $('radar-spec').textContent=range+' m receiver · '+['Basic readout','Direction finder','Star identification'][stats.radarPrecision||0]+' · North up';
}
function openMenu(tab='journey'){
  menuOrigin=mode==='title'?'title':mode==='dialogue'&&conversation?'dialogue':'play';menuTab=tab;setMode('menu');renderMenu();saveGame();$('close-menu').focus();
}
function closeMenu(){cancelKeyCapture();setMode(menuOrigin==='title'?'title':menuOrigin==='dialogue'&&conversation?'dialogue':'play');if(mode==='dialogue')renderConversation();if(mode==='play')requestCamera();}
function renderMenu(){
  const title={journey:'Your journey',requests:'People & requests',workshop:'Capsule Workshop',training:'Build your strength',worlds:'Beyond the horizon',settings:'Make it yours'};
  $('menu-heading').textContent=title[menuTab];$('pause-reason').textContent=pauseReason;$('pause-reason').hidden=!pauseReason;
  document.querySelectorAll('#menu-tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.tab===menuTab);b.setAttribute('aria-selected',b.dataset.tab===menuTab);});
  if(!started&&menuTab!=='settings'){$('menu-content').innerHTML='<h3>Your journey is waiting.</h3><p>Start your adventure to discover your training, journal, and worlds.</p>';return;}
  if(menuTab==='journey')renderJourney();if(menuTab==='requests')renderRequests();if(menuTab==='workshop')renderWorkshop();if(menuTab==='training')renderTraining();if(menuTab==='worlds')renderWorlds();if(menuTab==='settings')renderSettings();
  $('menu-save').textContent=started?'Level '+state.level+' · '+state.inventory.zeny+' Zeny · '+state.inventory.senzu+' Senzu beans':'Progress saves on this device.';
}
function renderJourney(){
  const q=getActiveQuest(state),journal=getJournal(state);
  $('menu-content').innerHTML='<div class="journey-grid"><div><div class="current-quest"><span class="overline">'+escapeHTML(q.chapter||'YOUR JOURNEY')+'</span><h3>'+escapeHTML(q.title)+'</h3><p>'+escapeHTML(q.description)+'</p><strong>'+escapeHTML(q.detail||q.objective)+'</strong><div class="quest-progress"><i style="width:'+(q.ratio*100)+'%"></i></div><small>'+(q.target?Math.floor(q.progress)+' / '+q.target:'Free exploration')+'</small></div><h4>THE PATH SO FAR</h4>'+journal.filter(x=>x.status!=='locked').slice(-5).map(j=>'<div class="journal-entry '+j.status+'"><span>'+(j.status==='complete'?'✓':'◆')+'</span><span>'+escapeHTML(j.title)+'</span></div>').join('')+'<h4>THE DRAGON BALLS</h4><p>Earth: '+state.inventory.dragonballs.length+' / 7<br>Namek: '+state.inventory.namekDragonballs.length+' / 3</p><small>Orange signals mark nearby Dragon Balls. Bulma’s repaired radar extends their detection range. Gather all seven on Earth for a permanent wish.</small></div><div><div class="map-frame"><canvas id="world-map" width="480" height="480" aria-label="Map of current world"></canvas></div><div class="map-legend"><span>Journey & Dragon Balls</span><span>Mentors & landmarks</span><span>Enemies</span></div><h4>'+escapeHTML(WORLD_META[state.world].name.toUpperCase())+'</h4><p>'+escapeHTML(WORLD_META[state.world].subtitle)+'</p><small>Explore on foot, learn from the masters, and earn flight. Your map shows the whole current region.</small></div></div>';drawMap();
}
function drawMap(){const c=$('world-map');if(c)drawRadar(c.getContext('2d'),480,true);}
function renderTraining(){
  const skills=getSkills(state);
  $('menu-content').innerHTML='<span class="overline">POWER '+stats.power.toLocaleString()+' · LEVEL '+state.level+'</span><h3>Strength is something you build.</h3><p>'+state.skillPoints+' training '+(state.skillPoints===1?'point':'points')+' available. Each level gives you a point to shape your fighter.</p><div class="stats-row"><div class="stat"><strong>'+stats.maxHp+'</strong><span>Health</span></div><div class="stat"><strong>'+stats.maxKi+'</strong><span>Ki</span></div><div class="stat"><strong>'+stats.melee+'</strong><span>Strike</span></div><div class="stat"><strong>'+stats.blast+'</strong><span>Ki damage</span></div></div>'+skills.map(s=>'<div class="skill-row"><div><h3>'+s.name+' <small>· '+s.subtitle+'</small></h3><div class="pips">'+('●'.repeat(s.rank))+('○'.repeat(s.maxRank-s.rank))+'</div><p>'+s.description+'</p></div><button class="small-button" data-skill="'+s.id+'" '+(!s.available?'disabled':'')+'>'+(s.rank>=5?'Mastered':'Train · 1 pt')+'</button></div>').join('')+'<h4>YOUR TECHNIQUES</h4><div class="technique-list"><span class="technique">Three-strike combo</span><span class="technique">Guard & dodge</span><span class="technique '+(!state.unlocks.kiBlast?'locked':'')+'">Ki blast · '+(state.unlocks.kiBlast?'learned':'Roshi’s lesson')+'</span><span class="technique '+(!state.unlocks.flight?'locked':'')+'">Flight · '+(state.unlocks.flight?'learned':'Piccolo’s trial')+'</span><span class="technique '+(!state.unlocks.beam?'locked':'')+'">Kamehameha · '+(state.unlocks.beam?'learned':'Raditz / Lv.5 + Ki 2')+'</span><span class="technique '+(!state.unlocks.disc?'locked':'')+'">Destructo Disc · '+(state.unlocks.disc?'learned':'Krillin’s lesson')+'</span></div><h4>DAILY DISCIPLINE</h4><p>Spend 35 Zeny for a permanent small improvement. King Kai’s gravity training awards more experience.</p><div class="save-tools"><button data-drill="body">Condition body ('+state.training.body+'/10)</button><button data-drill="ki">Refine ki ('+state.training.ki+'/10)</button><button data-drill="spirit">Focus spirit ('+state.training.spirit+'/10)</button></div><p class="control-info" style="margin-top:16px">Keep an eye on the red enemy wind-up. Dodge to avoid damage, or guard to absorb most of it. Charge ki while you have breathing room.</p>';
  document.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>{applyResult(spendSkill(state,b.dataset.skill));renderMenu();});
  document.querySelectorAll('[data-drill]').forEach(b=>b.onclick=()=>{event({type:'train',stat:b.dataset.drill});renderMenu();});
}
function renderWorlds(){
  $('menu-content').innerHTML='<p>Each world is its own explorable region, with its own landscape, teachers, and encounters. Your fighter and progress travel with you.</p>'+WORLD_DESTINATIONS.map(w=>'<article class="world-card"><div class="planet-icon '+w.id+'"></div><div><span class="overline">'+(state.world===w.id?'YOU ARE HERE':canTravel(state,w.id)?'ROUTE OPEN':'AHEAD IN YOUR JOURNEY')+'</span><h3>'+escapeHTML(w.name)+'</h3><p>'+escapeHTML(w.description)+'</p><small>'+escapeHTML(w.requirement)+'</small></div><button class="small-button" data-world="'+w.id+'" '+(!canTravel(state,w.id)?'disabled':'')+'>'+(state.world===w.id?'Return':canTravel(state,w.id)?'Travel':'Locked')+'</button></article>').join('');
  document.querySelectorAll('[data-world]').forEach(b=>b.onclick=()=>travel(b.dataset.world));
}
function rangeSetting(key,label,min,max,step,hint=''){
  const percent=['opacity','hudOpacity','volume','cameraShake','resolution'].includes(key),value=Number(settings[key]);
  return '<div class="setting"><label for="setting-'+key+'">'+label+(hint?'<small>'+hint+'</small>':'')+'</label><div class="range-wrap"><input type="range" id="setting-'+key+'" data-setting="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output id="out-'+key+'">'+(percent?Math.round(value*100)+'%':value.toFixed(step<1?1:0))+'</output></div></div>';
}
function renderSettings(){
  $('menu-content').innerHTML='<div class="settings-group"><h3>Picture & camera</h3><div class="setting"><label for="setting-cameraMode">Mouse camera<small>Capture gives continuous mouse look. Menus release the cursor.</small></label><select id="setting-cameraMode" data-setting="cameraMode"><option value="capture">Capture mouse · default</option><option value="drag">Drag camera · optional</option></select></div><div class="setting"><label for="setting-quality">Graphics quality<small>Auto adjusts resolution when frames slow down.</small></label><select id="setting-quality" data-setting="quality"><option value="auto">Auto · balanced</option><option value="high">High · maximum detail</option><option value="low">Performance · lighter rendering</option></select></div>'+rangeSetting('resolution','Resolution scale',.5,1.5,.05,'The interface stays sharp at every setting.')+rangeSetting('cameraDistance','Camera distance',5,16,.5)+rangeSetting('cameraSensitivity','Mouse sensitivity',.2,2.5,.05)+rangeSetting('cameraShake','Combat camera shake',0,1,.05)+rangeSetting('hudOpacity','HUD opacity',.3,1,.05)+'<div class="setting"><label for="setting-invertY">Invert vertical camera</label><input type="checkbox" id="setting-invertY" data-setting="invertY" '+(settings.invertY?'checked':'')+'></div><div class="setting"><label for="setting-showFps">Show graphics report</label><input type="checkbox" id="setting-showFps" data-setting="showFps" '+(settings.showFps?'checked':'')+'></div></div><div class="settings-group"><h3>Touch controls</h3><p class="control-info">Move on the left. Look on the right. Strike is a deliberate press beside the look stick; dragging Strike also turns the camera. Ki, Dodge, and Actions stay in the row above.</p><div class="setting"><label for="setting-touchMode">Show touch controls</label><select id="setting-touchMode" data-setting="touchMode"><option value="auto">Automatically</option><option value="on">Always</option><option value="off">Never</option></select></div>'+rangeSetting('opacity','Control opacity',.1,1,.05,'Fades the complete control, including its label.')+rangeSetting('moveSize','Movement stick size',84,160,2)+rangeSetting('lookSize','Look stick size',84,168,2)+rangeSetting('buttonSize','Action button size',44,80,2)+rangeSetting('rightInset','Right edge spacing',0,64,2)+rangeSetting('rightLift','Right control lift',8,120,2)+rangeSetting('moveDeadZone','Movement dead zone',.04,.4,.01)+rangeSetting('lookDeadZone','Look dead zone',.04,.4,.01)+rangeSetting('touchSensitivity','Touch look sensitivity',.2,2,.05)+'<div class="setting-preview" aria-label="Passive control opacity preview"><span class="preview-stick"></span><span class="preview-stick"></span><span class="preview-action">Strike</span></div><div class="save-tools"><button id="reset-touch">Reset touch controls</button></div></div><div class="settings-group"><h3>Sound</h3>'+rangeSetting('volume','Sound effects volume',0,1,.05)+'<p class="control-info">Original synthesized combat sounds. No background music plays.</p></div><div class="settings-group"><h3>Keyboard & mouse</h3><p class="control-info">Every game action has two editable bindings. Choose a slot, then press a key, click a mouse button, or scroll. A conflicting input swaps places. The × clears only that slot. Browser and operating-system shortcuts remain reserved.</p><p class="control-info">Escape always releases a captured mouse through the browser. You can also change the game’s Pause and Capture mouse actions. Descent defaults to X to avoid Ctrl + W.</p><div id="binding-capture" hidden><strong id="binding-capture-label"></strong><button id="cancel-keybind" data-capture-control="true">Cancel</button></div><div class="binding-headings"><span>Action</span><span>Primary / secondary</span></div><div class="key-grid">'+bindingRows()+'</div><div class="save-tools" style="margin-top:14px"><button id="reset-keys">Reset keyboard controls</button></div></div><div class="settings-group"><h3>Your saved adventure</h3><p class="control-info">Progress is saved in this browser. Export a backup to move it to another device.</p><div class="save-tools"><button id="export-save" '+(!started?'disabled':'')+'>Export save</button><button id="import-save">Import save</button><input id="save-file" type="file" accept=".json,application/json" hidden><button id="copy-report">Copy graphics & error report</button></div></div>';
  $('setting-cameraMode').value=settings.cameraMode;$('setting-quality').value=settings.quality;$('setting-touchMode').value=settings.touchMode;
  const passivePreview=()=>document.querySelectorAll('.setting-preview>*').forEach(e=>e.style.opacity=settings.opacity);passivePreview();
  document.querySelectorAll('[data-setting]').forEach(input=>{
    input.addEventListener('input',()=>{
      const key=input.dataset.setting;settings[key]=input.type==='checkbox'?input.checked:input.tagName==='SELECT'?input.value:Number(input.value);
      const output=$('out-'+key);if(output)output.textContent=['opacity','hudOpacity','volume','cameraShake','resolution'].includes(key)?Math.round(settings[key]*100)+'%':Number(settings[key]).toFixed(Number(input.step)<1?1:0);
      applySettings();passivePreview();
    });
  });
  document.querySelectorAll('[data-keybind]').forEach(b=>b.onclick=()=>beginKeyCapture(b.dataset.keybind,Number(b.dataset.slot)));
  document.querySelectorAll('[data-clearbind]').forEach(b=>b.onclick=()=>{const result=rebind(settings.bindings,b.dataset.clearbind,Number(b.dataset.slot),null);settings.bindings=result.bindings;cancelKeyCapture();saveSettings();updateKeyHints();});
  $('cancel-keybind').onclick=cancelKeyCapture;
  $('reset-touch').onclick=()=>{Object.assign(settings,normalizeTouchSettings());applySettings();renderSettings();};
  $('reset-keys').onclick=()=>{settings.bindings=normalizeBindings(DEFAULT_BINDINGS);cancelKeyCapture();applySettings();renderSettings();};
  $('export-save').onclick=exportAdventure;
  $('import-save').onclick=()=>$('save-file').click();
  $('save-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>500000)throw new Error('Save file is too large.');const raw=JSON.parse(await file.text());if(!raw||typeof raw!=='object'||!('level'in raw)||!('questIndex'in raw))throw new Error('That is not a Rising Earth save.');state=normalizeState(raw);started=true;stats=getStats(state);player.hp=stats.maxHp;player.ki=stats.maxKi;buildWorld(state.world,{fromSave:true});saveGame();setMode('play');toast('Adventure imported. Welcome back.');}catch(err){toast(err.message||'Could not read that save.');}};
  $('copy-report').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(graphicsReport(),null,2));toast('Graphics report copied.');}catch{toast(JSON.stringify(graphicsReport()),8000);}};
}
function updateKeyHints(){
  const values=[['attack','#ability-hud>div:nth-child(1) kbd'],['blast','#ki-ability kbd'],['dodge','#ability-hud>div:nth-child(3) kbd'],['fly','#flight-ability kbd'],['disc','#disc-ability kbd']];
  for(const [key,selector]of values){const element=document.querySelector(selector);if(element)element.textContent=primaryLabel(key);}
  const hint=$('desktop-hints');hint.innerHTML='<span><kbd>'+['forward','left','back','right'].map(primaryLabel).map(escapeHTML).join(' ')+'</kbd> Move</span><span><kbd>'+escapeHTML(settings.cameraMode==='capture'?'Mouse':actionLabel('cameraDrag'))+'</kbd> Look</span><span><kbd>'+escapeHTML(primaryLabel('charge'))+'</kbd> Charge</span><span><kbd>'+escapeHTML(primaryLabel('lock'))+'</kbd> Lock</span><span><kbd>'+escapeHTML(primaryLabel('pause'))+'</kbd> Menu</span>';
  $('interact-button').querySelector('kbd').textContent=primaryLabel('interact');$('open-radar').querySelector('kbd').textContent=primaryLabel('radar');
  document.querySelectorAll('#begin>span,#continue>span').forEach(e=>e.textContent=primaryLabel('interact'));
  updateCameraPrompt();
}
function bindingRows(){
  return BINDING_ACTIONS.map(({id,label})=>'<div class="keybind"><span>'+escapeHTML(label)+'</span><div class="binding-slots">'+[0,1].map(slot=>'<div><button data-keybind="'+id+'" data-slot="'+slot+'" aria-label="'+escapeHTML(label)+' '+(slot?'secondary':'primary')+' binding">'+escapeHTML(keyName(settings.bindings[id][slot]))+'</button><button class="clear-binding" data-clearbind="'+id+'" data-slot="'+slot+'" aria-label="Clear '+(slot?'secondary':'primary')+' binding for '+escapeHTML(label)+'">×</button></div>').join('')+'</div></div>').join('');
}
function cancelKeyCapture(){keyCapture=null;const panel=$('binding-capture');if(panel)panel.hidden=true;document.querySelectorAll('[data-keybind]').forEach(button=>{button.classList.remove('listening');button.textContent=keyName(settings.bindings[button.dataset.keybind][Number(button.dataset.slot)]);});}
function beginKeyCapture(action,slot){
  cancelKeyCapture();resetInput();keyCapture={action,slot};
  const button=document.querySelector('[data-keybind="'+action+'"][data-slot="'+slot+'"]');button.classList.add('listening');button.textContent='Listening…';
  $('binding-capture').hidden=false;$('binding-capture-label').textContent='Bind '+(BINDING_ACTIONS.find(x=>x.id===action)?.label||action)+': press a key, mouse button, or scroll.';
}
function captureBinding(event){
  if(!keyCapture)return false;event.preventDefault();event.stopPropagation();
  const code=inputCode(event),issue=bindingIssue(event);if(issue){toast(issue,4500);return true;}
  const {action,slot}=keyCapture,result=rebind(settings.bindings,action,slot,code);
  if(result.error){toast(result.error);return true;}
  settings.bindings=result.bindings;if(code==='Mouse0'){suppressBindingClick={target:event.target};setTimeout(()=>{suppressBindingClick=false;},500);}cancelKeyCapture();saveSettings();updateKeyHints();
  if(result.swapped.length)toast('Binding swapped with '+(BINDING_ACTIONS.find(x=>x.id===result.swapped[0].action)?.label||result.swapped[0].action)+'.');
  const warning=bindingWarning(code);if(warning)toast(warning,7000);
  return true;
}
function updateCameraPrompt(){
  const prompt=$('camera-prompt');if(!prompt)return;
  prompt.hidden=touchMode||mode!=='play'||settings.cameraMode!=='capture'||pointerLocked;
  $('capture-mouse').textContent=lockPending?'Capturing mouse…':lockError?'Click to capture mouse':'Capture mouse & play';
  $('capture-help').textContent=lockError?'Your browser did not capture the mouse. Click again, or choose Drag camera in Settings.':'Mouse movement controls the camera. Escape releases it and pauses.';
  $('aim-reticle').hidden=mode!=='play'||touchMode||(!pointerLocked&&settings.cameraMode==='capture');
  document.body.classList.toggle('mouse-captured',pointerLocked);
}
async function requestCamera(){
  if(mode!=='play'||touchMode||settings.cameraMode!=='capture'||pointerLocked||lockPending)return;
  if(!canvas.requestPointerLock){lockError=true;updateCameraPrompt();return;}
  lockPending=true;updateCameraPrompt();
  try{const result=canvas.requestPointerLock();if(result?.then)await result;}catch(error){lockError=true;lockErrorDetail=String(error?.name||'Error')+': '+String(error?.message||error);}
  finally{lockPending=false;updateCameraPrompt();}
}
function releaseCamera(){
  if(document.pointerLockElement===canvas){ignoreUnlock=true;document.exitPointerLock();}
}
function pauseGame(reason=''){pauseReason=reason;openMenu('journey');saveGame();}
function pressInput(code,{repeat=false}={}){
  const action=actionForInput(settings.bindings,code);if(!action)return false;
  if(repeat&&action!=='zoomIn'&&action!=='zoomOut')return true;
  if(action==='pause'){
    if(mode==='play')pauseGame();else if(mode==='menu')closeMenu();else if(mode==='actions'||mode==='dialogue'){setMode('play');requestCamera();}else if(mode==='setup')setMode('title');return true;
  }
  if(mode==='dialogue'&&action==='interact'){$('dialogue-actions').querySelector('button')?.click();return true;}
  if(mode==='title'&&action==='interact'){if(saved)startAdventure();else{setMode('setup');$('hero-name').focus();}return true;}
  if(mode!=='play')return false;
  if(!playable()&&!['pause','camera','journal','requests','actions'].includes(action)){requestCamera();return true;}
  keys.add(code);pressedActions.set(code,action);audio.unlock();
  if(action==='attack')strike();else if(action==='blast')blast();else if(action==='dodge')dodge();else if(action==='jump')jump();else if(action==='fly')toggleFlight();else if(action==='lock')lockTarget();else if(action==='interact')interact();else if(action==='beam')beam();else if(action==='disc')disc();else if(action==='senzu')useSenzu();else if(action==='journal')openMenu('journey');else if(action==='requests')openMenu('requests');else if(action==='radar')toggleDragonRadar();else if(action==='actions')openActions();
  else if(action==='charge'&&state.unlocks.kiBlast){player.charge=true;player.guard=false;}
  else if(action==='block'){player.guard=true;player.charge=false;}
  else if(action==='zoomIn'||action==='zoomOut'){settings.cameraDistance=clamp(settings.cameraDistance+(action==='zoomIn'?-.75:.75),5,16);saveSettings();}
  else if(action==='camera'){if(pointerLocked){releaseCamera();pauseGame('Mouse released.');}else requestCamera();}
  return true;
}
function releaseInput(code){
  const action=pressedActions.get(code);keys.delete(code);pressedActions.delete(code);
  if(action==='charge'&&!actionHeld('charge'))player.charge=false;
  if(action==='block'&&!actionHeld('block'))player.guard=false;
}
function performMenuAction(action){
  if(!action||!playable())return;
  if(action==='charge'){player.charge=true;player.guard=false;}else if(action==='guard')player.guard=true;else if(action==='fly')toggleFlight();else if(action==='jump')jump();else if(action==='descend')player.flightHeight=Math.max(FLIGHT_MIN,player.flightHeight-6);else if(action==='lock')lockTarget();else if(action==='beam')beam();else if(action==='disc')disc();else if(action==='senzu')useSenzu();else if(action==='radar')toggleDragonRadar();
}
function openActions(){
  setMode('actions');const list=$('action-list');
  const actions=[
    ['charge','Charge ki','Toggle · moving stops charging',!state.unlocks.kiBlast],
    ['guard','Guard','Toggle damage reduction',false],
    ['fly',player.flying?'Land':'Take flight',state.unlocks.flight?'Toggle · costs ki':'Complete Piccolo’s trial',!state.unlocks.flight],
    ['jump',player.flying?'Ascend':'Jump',player.flying?'Climb six meters':'Get off the ground',false],
    ['descend','Descend','Lower flight altitude',!player.flying],
    ['lock',target?'Release target':'Lock target','Face a nearby opponent',false],
    ['beam','Kamehameha',state.unlocks.beam?'32 ki · charged beam':'Learn as your journey grows',!state.unlocks.beam],
    ['disc','Destructo Disc',state.unlocks.disc?'24 ki · precise, piercing throw':'Learn from Krillin near Kame House',!state.unlocks.disc],
    ['senzu','Senzu bean','Restore health & ki · '+state.inventory.senzu+' left',state.inventory.senzu<1],
    ['radar','Dragon Radar',stats.radarUnlocked?'Find nearby Dragon Ball signals':'Repair the receiver with Bulma',!stats.radarUnlocked],
    ['requests','Field requests','Mentor jobs and exploration',false],
    ['journey','Journey & map','Goals, training, and worlds',false],
  ];
  list.innerHTML=actions.map(([id,label,hint,disabled])=>'<button data-action="'+id+'" '+(disabled?'disabled':'')+'>'+label+'<small>'+hint+'</small></button>').join('');
  list.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{
    const action=b.dataset.action;
    if(action==='journey'||action==='requests'){openMenu(action);return;}
    setMode('play');
    if(playable())performMenuAction(action);
    else{pendingMenuAction=action;requestCamera();}
  });
}
function wireInput(){
  touchInput=new TouchController({enabled:()=>mode==='play'&&touchMode&&!document.hidden,onMove:(x,y)=>{move.x=x;move.y=y;},onLook:(dx,dy)=>rotateCamera(dx,dy,true),onAction:action=>{if(action==='fire')strike();if(action==='blast')blast();if(action==='dodge')dodge();if(action==='actions')openActions();},onHold:(action,held)=>{if(action==='fire')heldAttack=held;},onUnlock:()=>audio.unlock(),getDeadZone:kind=>kind==='aim'?settings.lookDeadZone:settings.moveDeadZone,getLookThreshold:()=>2});
  const knob=id=>(x,y)=>{$(id).querySelector('.dfe-touch-knob').style.transform='translate('+(x*70)+'%,'+(y*70)+'%)';};
  touchInput.bindMove($('move-stick'),{onPosition:knob('move-stick')});touchInput.bindAim($('look-stick'),{onVector:(x,y)=>{look.x=x;look.y=y;},onPosition:knob('look-stick')});touchInput.bindLook($('touch-attack'),{fire:true});touchInput.bindAction($('touch-ki'),'blast');touchInput.bindAction($('touch-dodge'),'dodge');touchInput.bindAction($('touch-tools'),'actions');
  document.addEventListener('pointerdown',event=>{
    if(!keyCapture||event.pointerType==='touch'||event.target.closest('[data-keybind],[data-clearbind],[data-capture-control]'))return;
    captureBinding(event);
  },true);
  document.addEventListener('contextmenu',event=>{if(keyCapture||event.target===canvas)event.preventDefault();});
  document.addEventListener('wheel',event=>{if(keyCapture)captureBinding(event);},{passive:false,capture:true});
  document.addEventListener('click',event=>{if(suppressBindingClick&&event.detail>0&&event.target===suppressBindingClick.target){suppressBindingClick=false;event.preventDefault();event.stopPropagation();}},{capture:true});
  document.addEventListener('mousedown',event=>{
    if(event.sourceCapabilities?.firesTouchEvents||keyCapture)return;
    const code=inputCode(event),action=actionForInput(settings.bindings,code);
    if(mode!=='play'){
      if(!event.target.closest('button,a,input,select,textarea')&&action==='pause'){event.preventDefault();pressInput(code);}return;
    }
    if(event.target!==canvas&&!pointerLocked)return;audio.unlock();
    if(settings.cameraMode==='capture'&&!pointerLocked){event.preventDefault();requestCamera();return;}
    event.preventDefault();pressInput(code);
    if(settings.cameraMode==='drag'&&actionHeld('cameraDrag'))mouseDrag={x:event.clientX,y:event.clientY};
  });
  document.addEventListener('mousemove',event=>{
    if(mode!=='play')return;
    if(pointerLocked){rotateCamera(event.movementX,event.movementY);return;}
    if(settings.cameraMode!=='drag'||!actionHeld('cameraDrag'))return;
    rotateCamera(mouseDrag?event.clientX-mouseDrag.x:event.movementX,mouseDrag?event.clientY-mouseDrag.y:event.movementY);
    if(mouseDrag){mouseDrag.x=event.clientX;mouseDrag.y=event.clientY;}
  });
  window.addEventListener('mouseup',event=>{if(event.sourceCapabilities?.firesTouchEvents)return;releaseInput(inputCode(event));if(!actionHeld('cameraDrag'))mouseDrag=null;});
  canvas.addEventListener('wheel',event=>{if(mode==='play'){event.preventDefault();const code=inputCode(event);pressInput(code);setTimeout(()=>releaseInput(code),90);}},{passive:false});
  document.addEventListener('pointerlockchange',()=>{
    const was=pointerLocked;pointerLocked=document.pointerLockElement===canvas;lockPending=false;
    if(pointerLocked){if(mode!=='play'||touchMode||settings.cameraMode!=='capture'){pendingMenuAction=null;releaseCamera();updateCameraPrompt();return;}const action=pendingMenuAction;lockError=false;resetInput();canvas.focus({preventScroll:true});performMenuAction(action);}
    else if(was){resetInput();if(!ignoreUnlock&&mode==='play'){lastNativeRelease=performance.now();pauseGame('Mouse released. Your adventure is paused.');}ignoreUnlock=false;}
    updateCameraPrompt();
  });
  document.addEventListener('pointerlockerror',()=>{lockPending=false;lockError=true;updateCameraPrompt();});
  window.addEventListener('keydown',event=>{
    if(keyCapture){captureBinding(event);return;}
    if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable)return;
    if(mode!=='play'&&document.activeElement?.closest('button,a')&&['Enter','Space'].includes(event.code))return;
    if(isBrowserShortcut(event)){resetInput();if(mode==='play')saveGame();return;}
    if(event.code==='Escape'&&performance.now()-lastNativeRelease<350){event.preventDefault();return;}
    const action=actionForInput(settings.bindings,event.code);if(!action)return;
    if(mode==='play'||['pause','interact'].includes(action))event.preventDefault();
    pressInput(event.code,{repeat:event.repeat});
  });
  window.addEventListener('keyup',event=>releaseInput(event.code));
  window.addEventListener('blur',()=>{resetInput();if(mode==='play')pauseGame('Window focus changed. Your adventure is paused.');});
  document.addEventListener('visibilitychange',()=>{resetInput();lastFrame=performance.now();if(document.hidden&&started){saveGame();if(mode==='play')pauseGame('You left the game. It is paused until you return.');}});
  window.addEventListener('pagehide',()=>{saveGame();resetInput();});
  $('capture-mouse').onclick=()=>requestCamera();
  window.addEventListener('resize',resize);window.addEventListener('orientationchange',()=>{resetInput();setTimeout(resize,180);});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(layoutWidth!==innerWidth||layoutHeight!==innerHeight)resize();}).observe($('game'));
  window.addEventListener('beforeunload',saveGame);
  $('begin').onclick=()=>{audio.unlock();setMode('setup');$('hero-name').focus();};
  $('new-journey').onclick=()=>{setMode('setup');$('hero-name').value='Akira';};
  $('continue').onclick=()=>startAdventure();$('start-adventure').onclick=()=>startAdventure(true);$('cancel-setup').onclick=()=>setMode('title');
  $('title-settings').onclick=()=>openMenu('settings');$('open-journal').onclick=()=>openMenu('journey');$('quest-hud').onclick=()=>openMenu('journey');$('open-settings').onclick=()=>openMenu('settings');$('pause-button').onclick=()=>openMenu('journey');
  $('request-hud').onclick=()=>openMenu('requests');$('open-radar').onclick=toggleDragonRadar;$('close-radar').onclick=toggleDragonRadar;
  $('interact-button').onclick=interact;$('close-menu').onclick=closeMenu;$('close-actions').onclick=()=>{setMode('play');requestCamera();};
  document.querySelectorAll('#menu-tabs button').forEach(b=>b.onclick=()=>{menuTab=b.dataset.tab;renderMenu();});
  $('return-title').onclick=()=>{saveGame();setMode('title');$('continue').hidden=!saved;$('new-journey').hidden=!saved;$('begin').hidden=!!saved;player.charge=false;player.flying=false;};
}
function rotateCamera(dx,dy,touch=false){if(!Number.isFinite(dx)||!Number.isFinite(dy))return;cameraManuallyMoved=1.5;const s=touch?settings.touchSensitivity:settings.cameraSensitivity;player.yaw-=dx*.004*s;player.pitch=clamp(player.pitch+dy*.003*s*(settings.invertY?-1:1),-.8,1.15);}
function graphicsReport(){
  const gl=renderer?.getContext(),debug=gl?.getExtension('WEBGL_debug_renderer_info'),sorted=[...perfFrames].sort((a,b)=>a-b),mean=sorted.reduce((a,b)=>a+b,0)/Math.max(1,sorted.length),pct=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]||0;
  return {game:'Rising Earth v0.3',backend:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)||'unavailable',viewport:innerWidth+'×'+innerHeight,dpr:devicePixelRatio,buffer:canvas.width+'×'+canvas.height,quality:settings.quality,drawCalls:renderer?.info?.render?.calls||0,triangles:renderer?.info?.render?.triangles||0,frames:sorted.length,averageFps:sorted.length?Math.round(1000/Math.max(.01,mean)):0,p50:Math.round(pct(.5)*10)/10,p95:Math.round(pct(.95)*10)/10,worst:Math.round((sorted[sorted.length-1]||0)*10)/10,world:state.world,pointerLocked,pointerLockError:lockErrorDetail,cameraMode:settings.cameraMode,destruction:world?.getDestructionStats?.(),lastError:lastSessionIssue};
}
function tickFrame(now){
  if(document.hidden){lastFrame=now;return;}
  if(layoutWidth!==innerWidth||layoutHeight!==innerHeight)resize();
  const elapsed=lastFrame?(now-lastFrame)/1000:1/60;lastFrame=now;const dt=clamp(elapsed,0,.05);clock+=dt;titleOrbit+=dt;cameraManuallyMoved=Math.max(0,cameraManuallyMoved-dt);
  if(playable()){
    updatePlayer(dt);updateEnemies(dt);updateShots(dt);updateFieldActivities(dt);saveTimer+=dt;hudTick+=dt;
    if(hudTick>.14){hudTick=0;updateHUD();}
    if(saveTimer>5){state.playTime+=saveTimer;saveTimer=0;saveGame();}
    if(elapsed<.5){perfFrames.push(elapsed*1000);if(perfFrames.length>1800)perfFrames.shift();perfTimer+=elapsed;}
    if(perfTimer>4&&settings.quality==='auto'){
      const recent=perfFrames.slice(-120),mean=recent.reduce((a,b)=>a+b,0)/Math.max(1,recent.length),old=adaptive;
      if(mean>35)adaptive=Math.max(.58,adaptive-.08);else if(mean<18)adaptive=Math.min(1,adaptive+.04);perfTimer=0;if(old!==adaptive)resize({preserveInput:true});
    }
  }else if(mode==='title'||mode==='setup'){
    hero.group.position.set(10,world.getHeight(10,60),60);hero.group.rotation.y=-.75;hero.update(dt,{time:clock,moving:0});aura.update(dt,clock,0);
  }
  if(bannerTimer>0){bannerTimer-=dt;if(bannerTimer<=0)$('chapter-banner').hidden=true;}
  updateMentors(dt);fieldActivities?.update(dt,clock,player.pos);world.update(dt,clock);effects.update(dt,clock);updateCamera(dt);renderer.render(scene,camera);renderLabels(playable()?dt:0);
  if(settings.showFps&&frameCount++%20===0){const r=graphicsReport();$('fps-display').textContent=r.averageFps+' FPS · '+r.buffer+' · '+r.drawCalls+' draws · '+r.quality;}
}
function exportAdventure(){
  saveGame();const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='rising-earth-save.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function runtimeFault(error,source='runtime'){
  if(fault)return;
  fault={message:String(error?.message||error||'Unknown error').slice(0,600),source,time:new Date().toISOString(),world:state.world,version:'0.3',stack:String(error?.stack||'').slice(0,1800)};
  lastSessionIssue=fault;try{saveGame();}catch{}try{localStorage.setItem(FAULT_KEY,JSON.stringify(fault));}catch{}
  try{setMode('fault');}catch{mode='fault';try{document.exitPointerLock?.();}catch{}}
  $('loading').hidden=true;$('menu').hidden=true;$('camera-prompt').hidden=true;$('recovery').hidden=false;
  $('recovery-heading').textContent=source==='graphics'?'The graphics context was interrupted':'The game paused unexpectedly';
  $('recovery-message').textContent=storageFailed?'Your latest browser save may not be available. Export the adventure before reloading.':'The game has stopped safely. Reload to continue from your last saved adventure, or export a backup first.';
  $('recovery-detail').textContent=fault.message;
  $('recovery-reload').onclick=()=>location.reload();$('recovery-export').onclick=exportAdventure;
  $('recovery-copy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(fault,null,2));$('recovery-detail').textContent='Error report copied.';}catch{$('recovery-detail').textContent=JSON.stringify(fault);}};
  $('recovery-reload').focus();
}
function frame(now){
  if(fault)return;
  try{tickFrame(now);if(!fault)requestAnimationFrame(frame);}catch(error){console.error(error);runtimeFault(error,'frame');}
}
window.addEventListener('error',event=>{if(event.error)runtimeFault(event.error,'runtime');});
window.addEventListener('unhandledrejection',event=>{runtimeFault(event.reason,'promise');});
async function init(){
  try{
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.1,1900);
    try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});}
    catch{renderer=new CompatibilityRenderer({canvas});$('title-save-note').textContent='Compatibility graphics · progress saves here.';}
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;renderer.shadowMap.enabled=settings.quality!=='low';renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    makeLighting();effects=createEffects(scene);discCharge=makeDisc();discCharge.visible=false;scene.add(discCharge);buildWorld('earth');wireInput();applySettings();setMode('title');$('continue').hidden=!saved;$('new-journey').hidden=!saved;$('begin').hidden=!!saved;
    renderer.compile(scene,camera);$('loading').hidden=true;requestAnimationFrame(frame);
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();runtimeFault(new Error('The browser lost its graphics context. Reload to restore graphics; Performance quality may reduce graphics pressure.'),'graphics');});
    // Read-only diagnostics for verification and for the player's graphics report.
    window.risingEarth={
      getState:()=>JSON.parse(JSON.stringify(state)),
      getPlayer:()=>({x:player.pos.x,y:player.pos.y,z:player.pos.z,hp:player.hp,ki:player.ki,flying:player.flying,flightHeight:player.flightHeight,ground:world?Math.max(world.getHeight(player.pos.x,player.pos.z),world.waterLevel+.12):0,verticalSpeed:player.velocityY,simulationTime:clock,yaw:player.yaw,pitch:player.pitch,attackTimer:player.attackTimer,attackKind:player.attackKind,combo:player.combo,discTimer:player.discTimer,discCooldown:player.discCooldown,beamTimer:player.beamTimer,guard:player.guard,charge:player.charge}),
      getMode:()=>mode,getGraphicsReport:graphicsReport,getInput:()=>({...touchInput.snapshot,pressed:[...keys],pointerLocked,heldAttack}),getSettings:()=>JSON.parse(JSON.stringify(settings)),
      getNPCs:()=>npcs.map(n=>({id:n.id,character:n.characterId,name:n.profile.name,activity:n.activity||n.profile.activity,x:n.x,y:n.actor.group.position.y,z:n.z,height:n.actor.height,visible:n.actor.group.visible})),
      getFieldActivities:()=>({objects:fieldActivities?.objects.map(o=>({id:o.id,kind:o.kind,x:o.x,y:o.pos.y,z:o.z,done:o.done,visible:o.group.visible,flash:o.flash})),scan:scanActivity?{id:scanActivity.object.id,elapsed:scanActivity.elapsed,duration:scanActivity.duration}:null,request:currentRequest(),radarOpen,stats:{maxHp:stats.maxHp,maxKi:stats.maxKi,kiRegen:stats.kiRegen,chargeRate:stats.chargeRate,radarRange:stats.radarRange,radarPrecision:stats.radarPrecision}}),
      getEnemies:()=>enemies.map(e=>({id:e.id,kind:e.kind,hp:e.hp,dead:e.dead,x:e.pos.x,y:e.pos.y,z:e.pos.z})),getQuest:()=>getActiveQuest(state),
      getCombat:()=>({shots:shots.map(s=>({kind:s.kind||'blast',x:s.mesh.position.x,y:s.mesh.position.y,z:s.mesh.position.z,life:s.life,pierceLeft:s.pierceLeft})),destruction:world.getDestructionStats?.(),props:world.destructibles?.map(({id,kind,x,y,z,hp,destroyed})=>({id,kind,x,y,z,hp,destroyed}))}),
    };

  }catch(error){
    console.error(error);runtimeFault(error,'startup');
  }
}
init();
