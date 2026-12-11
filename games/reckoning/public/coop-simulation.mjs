/** Battle co-op uses one authoritative world. The browser adapter below only
 * predicts its own movement and interpolates received artwork; it never runs
 * combat, AI, artillery, objectives, damage or revival. */
import { CombatGame, isWalkable, findPath, lineOfSight } from './combat.mjs';
import { resolveWeapon } from './weapons.mjs';
import { updateBattlefield } from './battlefield.mjs';
import { BattlefieldVisibility } from './visibility.mjs';
import { createBlast } from './blast-effects.mjs';
import { advanceCasualties } from './casualties.mjs';

export const COOP_ACTOR_IDS=Object.freeze(['leader','squad-0','squad-1']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const noop=()=>{};
const headlessCanvas=()=>({width:1000,height:650,clientWidth:1000,clientHeight:650,getContext:()=>null,getBoundingClientRect:()=>({width:1000,height:650})});
const inputFor=(inputs,id)=>inputs instanceof Map?inputs.get(id)||{}:inputs?.[id]||{};
const cleanInput=input=>({moveX:clamp(Number(input.moveX)||0,-1,1),moveY:clamp(Number(input.moveY)||0,-1,1),aimAngle:Number.isFinite(input.aimAngle)?Math.atan2(Math.sin(input.aimAngle),Math.cos(input.aimAngle)):undefined,aimActive:!!input.aimActive,fire:!!input.fire,reload:!!input.reload,smoke:!!input.smoke,crouch:!!input.crouch,sprint:!!input.sprint,interact:!!input.interact,autoReload:input.autoReload!==false});

function focusActor(game,actor){
  if(!actor)return;
  game.player=actor;game.squad=game.roster.filter(a=>a!==actor);game.weapon=resolveWeapon({...game.mission,weapon:actor.weapon},{year:game.year});
  for(const a of game.roster)a.side=a===actor?'player':'ally';
}
function withActor(game,actor,callback){
  const previous=game.player,lastInput=game.lastInput,footClock=game.footClock;
  focusActor(game,actor);game.lastInput=game.coopInputs.get(actor.id)||{};game.footClock=actor.footClock||0;
  try{return callback();}finally{actor.footClock=game.footClock;focusActor(game,previous);game.lastInput=lastInput;game.footClock=footClock;}
}

function independentGoal(game,actor){
  if(game.mission.operation!=='trench-assault')return actor.holdPoint;
  if(!game.operation?.assaultReleased)return actor.holdPoint;
  const lane=actor.coopLane||actor.x;
  if(game.taskIndex>=3){const task=game.world.tasks[3];return{x:task.x+(actor.id==='squad-0'?-45:45),y:task.y+18};}
  if(actor.y>895)return{x:lane,y:880};
  if(actor.y>605)return{x:lane,y:575};
  return{x:lane,y:405};
}

/** Each casualty receives at most one human helper's progress per simulation
 * tick; three people holding Help cannot make a 2.4-second revival instant. */
function updateCoopTasks(game,dt,inputs,humans){
  const alive=game.roster.filter(a=>a.health>0),controlled=alive.filter(a=>humans.has(a.id));
  game.coopInteractions=Object.fromEntries(game.roster.map(a=>[a.id,{text:a.health<=0?'Wounded — a squadmate can help you':game.ceasefire?'Armistice in effect':'',progress:0}]));
  const helping=new Set();
  for(const casualty of game.roster.filter(a=>a.health<=0)){
    const nearby=controlled.filter(a=>distance(a,casualty)<56&&!helping.has(a.id)).sort((a,b)=>distance(a,casualty)-distance(b,casualty));
    const helper=nearby.find(a=>inputFor(inputs,a.id).interact);
    const aiHelping=game.squadMode==='assist'&&game.squadOrder?.targetId===casualty.id&&game.squad.some(a=>a.id===game.squadOrder.helperId&&!a.humanControlled&&a.health>0&&distance(a,casualty)<=42);
    if(helper&&!aiHelping){casualty.reviveProgress=(casualty.reviveProgress||0)+dt;helping.add(helper.id);}
    else if(!helper&&!aiHelping)casualty.reviveProgress=Math.max(0,(casualty.reviveProgress||0)-dt*.2);
    for(const a of nearby)game.coopInteractions[a.id]={text:`Help ${casualty.name}`,progress:clamp(casualty.reviveProgress/2.4,0,1)};
    if(casualty.reviveProgress>=2.4){casualty.health=60;casualty.down=false;casualty.reviveProgress=0;game.callbacks.onEvent(`${casualty.name} is back on their feet.`);}
  }
  if(game.finished||!controlled.length)return;
  const task=game.world.tasks[game.taskIndex];
  const available=controlled.filter(a=>!helping.has(a.id));if(!available.length)return;
  const near=a=>task&&(task.kind==='hold'&&game.mission.operation==='trench-defense'?a.y>790&&a.y<1080&&a.x>90&&a.x<2070:distance(a,task)<(task.radius||66));
  const automatic=task&&(['reach','hold','orders','secure'].includes(task.kind)||task.automatic);
  const sorted=[...available].sort((a,b)=>distance(a,task||game.player)-distance(b,task||game.player));
  const operator=sorted.find(a=>near(a)&&(automatic||inputFor(inputs,a.id).interact))||sorted[0];
  game.coopTaskPass=true;
  try{withActor(game,operator,()=>{
    game.updateTasks(dt,inputFor(inputs,operator.id));
    for(const a of available)if(a===operator||near(a))game.coopInteractions[a.id]={text:game.interaction||'',progress:game.interactionProgress||0};
  });}finally{game.coopTaskPass=false;}
  const local=game.coopInteractions[game.player.id];game.interaction=local?.text||'';game.interactionProgress=local?.progress||0;
}

function setHumans(game,ids){
  const humans=new Set([...ids].filter(id=>COOP_ACTOR_IDS.includes(id)));
  const previous=game.player;
  const anchor=game.roster.find(a=>humans.has(a.id)&&a.health>0)||game.roster.find(a=>humans.has(a.id))||game.roster.find(a=>a.health>0);
  focusActor(game,anchor);
  for(const a of game.roster){const claimed=humans.has(a.id);if(a.humanControlled!==claimed){a.path=[];a.pathAge=0;a.following=false;a.targetId=null;game.coopInputs.delete(a.id);}a.humanControlled=claimed;}
  game.humanActorIds=humans;
  if(previous!==anchor)game.squadBehavior.reset({reposition:false});
  return humans;
}

function stepWorld(game,dt,inputs,humans){
  setHumans(game,humans);
  if(!game.active||game.finished||!humans.size)return;
  dt=clamp(Number(dt)||0,0,.05);if(!dt)return;
  game.paused=false;game.time+=dt;game.shake=Math.max(0,game.shake-dt*12);
  if(!game.ceasefire&&Number.isFinite(game.mission.ceasefireAt)&&game.time>=game.mission.ceasefireAt){game.ceasefire=true;game.shells=[];game.artilleryClock=Infinity;game.bombardment?.stop();game.sound('ceasefire',0);game.callbacks.onEvent('11:00 — the Armistice is in effect. Weapons fall silent.');}
  for(const a of game.roster.filter(a=>humans.has(a.id))){
    const input=cleanInput(inputFor(inputs,a.id));
    const previousAutoReload=game.settings.autoReload;game.settings.autoReload=input.autoReload;
    try{withActor(game,a,()=>game.updateControlledActor(dt,input));}finally{game.settings.autoReload=previousAutoReload;}
    game.coopInputs.set(a.id,{reload:input.reload,smoke:input.smoke});
  }
  // An unoccupied soldier can recover a fallen human even when no conscious
  // player remains to issue an order. It still has to reach the casualty.
  if(!game.roster.some(a=>humans.has(a.id)&&a.health>0)){
    const helper=game.squad.find(a=>!a.humanControlled&&a.health>0),casualty=game.roster.find(a=>a.humanControlled&&a.health<=0);
    if(helper&&casualty){game.coopAutoAssist=true;game.squadMode='assist';game.squadOrder={type:'assist',helperId:helper.id,targetId:casualty.id,serial:game.orderSerial};}
  }else if(game.coopAutoAssist){game.coopAutoAssist=false;game.squadMode='follow';game.squadOrder=null;game.squadBehavior.regroup();}
  if(game.operation)game.operation.update(dt);else game.updateEnemies(dt);
  game.updateSquad(dt);updateCoopTasks(game,dt,inputs,humans);game.updateEffects(dt);
  const w=game.world;
  updateBattlefield(w,dt,{player:game.player,players:game.roster,time:game.time,isWalkable,findPath,onEvent:message=>game.callbacks.onEvent(message),onSound:(kind,volume,detail)=>game.sound(kind,volume,detail)});
  game.updateVehicles(dt);
  if(game.mission.artillery&&!game.ceasefire){
    if(game.bombardment)game.bombardment.update(dt);
    else{game.artilleryClock-=dt;if(game.artilleryClock<=0){const a=w.rng()*Math.PI*2,d=85+w.rng()*185;game.queueArtillery({x:clamp(game.player.x+Math.cos(a)*d,70,w.width-70),y:clamp(game.player.y+Math.sin(a)*d,70,w.height-70)});game.artilleryClock=9+w.rng()*9;}}
  }
  for(const a of game.roster)if(a.health<=0){if(!a.down)game.recordCasualty(a,'bullet',.5);a.down=true;a.moving=false;a.sprinting=false;}
  if(game.roster.every(a=>a.health<=0))game.finish(false,'The whole section is incapacitated.');
}

// Only primitive art and gameplay state crosses the wire. In particular the
// actor's AI targetRef, route cache, random generator and Set are never sent.
const ACTOR_KEYS=['id','name','x','y','r','angle','health','nation','weapon','ammo','reserve','reload','cooldown','recoil','smokes','suppression','step','side','down','moving','sprinting','crouch','flash','hurt','lastShot','fieldInfantry','role','alert','stationary','support','storyProtected','reviveProgress','humanControlled','clothing','status','wounded','assisted','evacuated','firingDirection','firingArc'];
const DYNAMIC_WORLD=new Set(['rng','enemies','friendlies','tasks','smokes','civilians','vehicles','battlefield']);
function jsonValue(value,seen=new WeakSet()){
  if(value===null||typeof value==='string'||typeof value==='boolean')return value;
  if(typeof value==='number')return Number.isFinite(value)?Math.round(value*1000)/1000:null;
  if(typeof value!=='object'||seen.has(value))return undefined;
  if(value instanceof Set)return [...value].map(v=>jsonValue(v));
  seen.add(value);
  const out=Array.isArray(value)?value.map(v=>jsonValue(v,seen)).filter(v=>v!==undefined):Object.fromEntries(Object.entries(value).filter(([k])=>!['targetRef','rng','path','pathGoal','goalAnchor'].includes(k)).map(([k,v])=>[k,jsonValue(v,seen)]).filter(([,v])=>v!==undefined));
  seen.delete(value);return out;
}
const actorState=a=>Object.fromEntries(ACTOR_KEYS.filter(k=>a[k]!==undefined).map(k=>[k,jsonValue(a[k])]));

export function createCoopSimulation(spec,{difficulty='standard',onSound=noop,onEvent=noop,onComplete=noop}={}){
  if(!spec?.mission)throw new TypeError('A battle specification with a mission is required.');
  let result=null,lastRevision=-1,lastCorpses='';
  const game=new CombatGame(headlessCanvas(),{settings:{autoReload:true,aimAssist:false},onSound,onEvent,onComplete:value=>{result=value;onComplete(value);}});
  game.start(spec.mission,{year:spec.year,difficulty,fieldTest:spec.options,coop:true});
  game.cooperativeGoal=actor=>independentGoal(game,actor);
  return{
    game,
    getActor:id=>game.roster.find(a=>a.id===id)||null,
    setHumans:ids=>setHumans(game,ids||[]),
    step(dt,inputsByActor={},humanActorIds=[]){const ids=new Set([...humanActorIds].filter(id=>COOP_ACTOR_IDS.includes(id)));stepWorld(game,dt,inputsByActor,ids);},
    order(actorId,type,point){const actor=game.roster.find(a=>a.id===actorId);if(!actor||actor.health<=0||!game.commandAvailable||!game.humanActorIds.has(actorId)||game.finished)return false;return withActor(game,actor,()=>game.issueSquadOrder(type,point));},
    snapshot({full=false}={}){
      const revision=game.world.battlefield?.revision||0,geometry=full||lastRevision!==revision,world={};
      if(geometry)for(const [key,value] of Object.entries(game.world))if(!DYNAMIC_WORLD.has(key))world[key]=jsonValue(value);
      world.enemies=game.world.enemies.map(actorState);world.friendlies=game.world.friendlies.map(actorState);world.tasks=jsonValue(game.world.tasks);world.smokes=jsonValue(game.world.smokes);world.civilians=game.world.civilians.map(actorState);world.vehicles=jsonValue(game.world.vehicles);world.battlefield=jsonValue(game.world.battlefield);
      const effects={tracers:jsonValue(game.tracers),particles:jsonValue(game.particles),blasts:game.blasts.map(b=>({x:b.x,y:b.y,radius:b.radius||76,distant:b.distant,seed:b.seed,life:b.life})),evacuees:game.evacuees.map((a,i)=>({...actorState(a),id:`evacuee-${i}`}))};
      const bodies=game.corpses.map(b=>b.seed).join(',');if(full||bodies!==lastCorpses)effects.corpses=jsonValue(game.corpses);lastCorpses=bodies;
      lastRevision=revision;
      return jsonValue({protocol:1,full:geometry,revision,time:game.time,missionId:game.mission.id,active:game.active,finished:game.finished,result,taskIndex:game.taskIndex,ceasefire:game.ceasefire,commandAvailable:game.commandAvailable,squadMode:game.squadMode,squadOrder:game.squadOrder,roster:game.roster.map(actorState),stats:game.stats,objectivesCompleted:game.objectivesCompleted,operationHud:game.operation?.hud()||null,interactions:game.coopInteractions,world,effects});
    },
  };
}

/** Start the normal renderer, then disable its simulation entry point. The
 * first server snapshot replaces generated geometry before a battle is shown. */
export function initializeCoopView(game,spec,actorId='leader'){
  const callbacks=game.callbacks;
  game.callbacks={...callbacks,onSound:noop,onEvent:noop,onComplete:noop,onHud:noop};
  try{game.start(spec.mission,{year:spec.year,difficulty:spec.difficulty||'standard',fieldTest:spec.options,coop:true});}finally{game.callbacks=callbacks;}
  game.networkView=true;game.paused=false;
  game._coopView={actorId,received:false,revision:-1,targets:new Map(),elapsed:0,interval:.1,lastTime:0,interaction:{},operationHud:null};
  focusActor(game,game.roster.find(a=>a.id===actorId)||game.roster[0]);game.updateCamera(0,true);return game;
}

function mergeActors(game,previous,incoming,key){
  const view=game._coopView,byId=new Map(previous.map((a,i)=>[a.id||`${key}-${i}`,a]));
  return (incoming||[]).map((data,i)=>{
    const id=data.id||`${key}-${i}`,targetKey=`${key}:${id}`,old=byId.get(id),actor=old||{...data};
    const local=key==='roster'&&id===view.actorId,wasAlive=actor.health>0;
    const from={x:actor.x,y:actor.y,angle:actor.angle||0},prior=view.targets.get(targetKey);
    Object.assign(actor,data);actor.id=id;
    const snap=!view.received||!old||distance(from,data)>160||local&&(!wasAlive||data.health<=0);
    if(!snap){actor.x=from.x;actor.y=from.y;actor.angle=from.angle;}
    const vx=prior?(data.x-prior.to.x)/view.interval:0,vy=prior?(data.y-prior.to.y)/view.interval:0;
    view.targets.set(targetKey,{actor,from:snap?{x:data.x,y:data.y,angle:data.angle||0}:from,to:{x:data.x,y:data.y,angle:data.angle||0},vx:clamp(vx,-220,220),vy:clamp(vy,-220,220),local,elapsed:0});
    return actor;
  });
}

export function applyCoopSnapshot(game,snapshot,actorId=game._coopView?.actorId||'leader'){
  if(!snapshot||snapshot.protocol!==1||!game._coopView)return false;
  const view=game._coopView,switched=view.actorId!==actorId,first=!view.received;
  if(snapshot.time<view.lastTime&&!first)return false;
  view.actorId=actorId;view.interval=clamp(snapshot.time-view.lastTime||.1,.04,.2);view.elapsed=0;
  const geometry=first||view.revision!==snapshot.revision,w=game.world;
  for(const [key,value] of Object.entries(snapshot.world||{}))if(!DYNAMIC_WORLD.has(key))w[key]=jsonValue(value);
  for(const key of ['enemies','friendlies','civilians','vehicles'])if(snapshot.world?.[key])w[key]=mergeActors(game,w[key]||[],snapshot.world[key],key);
  if(snapshot.world?.tasks)w.tasks=jsonValue(snapshot.world.tasks);
  if(snapshot.world?.smokes)w.smokes=jsonValue(snapshot.world.smokes);
  if(snapshot.world?.battlefield)w.battlefield=jsonValue(snapshot.world.battlefield);
  // Moving vehicles carry their authoritative collider on every snapshot.
  for(const vehicle of w.vehicles){if(!vehicle.collider)continue;const index=w.obstacles.findIndex(o=>o.vehicleId===vehicle.id);if(index>=0)w.obstacles[index]=vehicle.collider;else w.obstacles.push(vehicle.collider);}
  const oldHealth=game.player?.health;
  game.roster=mergeActors(game,game.roster||[],snapshot.roster||[],'roster');
  focusActor(game,game.roster.find(a=>a.id===actorId)||game.roster[0]);
  for(const key of ['time','active','finished','taskIndex','ceasefire','commandAvailable','squadMode'])game[key]=snapshot[key];
  game.stats=jsonValue(snapshot.stats||{});game.objectivesCompleted=[...(snapshot.objectivesCompleted||[])];game.squadOrder=jsonValue(snapshot.squadOrder);game.coopResult=jsonValue(snapshot.result);game.coopInteractions=jsonValue(snapshot.interactions||{});
  view.operationHud=snapshot.operationHud;view.interaction=game.coopInteractions[game.player.id]||{};
  if(game.operation)game.operation.hud=()=>view.operationHud||{};
  game.interaction=view.interaction.text||'';game.interactionProgress=view.interaction.progress||0;
  game.tracers=jsonValue(snapshot.effects?.tracers||[]);game.particles=jsonValue(snapshot.effects?.particles||[]);
  const oldBlasts=new Set(game.blasts.map(b=>`${b.seed}:${b.x}:${b.y}`));
  game.blasts=(snapshot.effects?.blasts||[]).map(b=>({...createBlast(b),...b}));
  if(!first&&game.blasts.some(b=>!oldBlasts.has(`${b.seed}:${b.x}:${b.y}`)&&!b.distant&&distance(b,game.player)<450))game.shake=Math.max(game.shake,8);
  if(!first&&game.player.health<oldHealth)game.shake=Math.max(game.shake,4);
  if(snapshot.effects?.corpses)game.corpses=jsonValue(snapshot.effects.corpses);
  game.evacuees=mergeActors(game,game.evacuees||[],snapshot.effects?.evacuees||[],'evacuees');game.shells=[];
  if(first||game.visibility?.world!==w||game.visibility.cols!==Math.ceil(w.width/48)||game.visibility.rows!==Math.ceil(w.height/48)){game.visibility=new BattlefieldVisibility(w);game.resize();}
  if(geometry)game.buildMap();
  view.lastTime=snapshot.time;view.revision=snapshot.revision;view.received=true;
  // Old entities do not leave interpolation records accumulating forever.
  const live=new Set([...game.roster,...w.enemies,...w.friendlies,...w.civilians,...w.vehicles,...game.evacuees]);for(const [key,target] of view.targets)if(!live.has(target.actor))view.targets.delete(key);
  if(switched||first)game.updateCamera(0,true);
  game.emitHud();return true;
}

/** Presentation-only frame. There is deliberately no call to game.update,
 * updateEffects, updateTasks, fire, explode, or any autonomous AI routine. */
export function updateCoopView(game,dt,input={}){
  const view=game._coopView;if(!view?.received||!game.world)return;
  dt=clamp(Number(dt)||0,0,.05);if(!dt)return;
  view.elapsed+=dt;game.time=view.lastTime+Math.min(view.elapsed,.25);game.shake=Math.max(0,game.shake-dt*12);
  const p=game.player,healthy=p.health>0&&!game.finished;
  if(healthy&&view.elapsed<.35){
    let mx=clamp(Number(input.moveX)||0,-1,1),my=clamp(Number(input.moveY)||0,-1,1),len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}
    p.crouch=!!input.crouch;p.sprinting=!!input.sprint&&!input.fire&&!input.interact&&!p.crouch;p.moving=len>.1;
    const speed=(p.crouch?76:p.sprinting?178:125)*(1-p.suppression*.17)*(game.weapon.support?.78:1);
    game.moveActor(p,mx*speed*dt,my*speed*dt);
    if(input.aimActive){if(Number.isFinite(input.aimAngle)){p.angle=input.aimAngle;game.aimPoint=null;}else if(Number.isFinite(input.aimX)&&Number.isFinite(input.aimY)){const target=game.screenToWorld(input.aimX*game.viewport.w,input.aimY*game.viewport.h);game.aimPoint=target;p.angle=Math.atan2(target.y-p.y,target.x-p.x);}}
  }
  for(const target of view.targets.values()){
    const a=target.actor;target.elapsed+=dt;
    if(target.local){
      if(!healthy)continue;
      const lead=Math.min(target.elapsed,.12),goal={x:target.to.x+target.vx*lead,y:target.to.y+target.vy*lead};
      const ease=1-Math.exp(-dt*(p.moving?4:14)),dx=(goal.x-a.x)*ease,dy=(goal.y-a.y)*ease;
      if(isWalkable(game.world,a.x+dx,a.y+dy,a.r))a.x+=dx,a.y+=dy;
    }else{
      const t=clamp(target.elapsed/view.interval,0,1);a.x=target.from.x+(target.to.x-target.from.x)*t;a.y=target.from.y+(target.to.y-target.from.y)*t;a.angle=target.from.angle+angleDelta(target.to.angle,target.from.angle)*t;
    }
    a.flash=Math.max(0,(a.flash||0)-dt);a.hurt=Math.max(0,(a.hurt||0)-dt);
  }
  // Effects are already confirmed impacts. Age their artwork only; queued
  // shells are never exposed and cannot cause a local explosion or injury.
  advanceCasualties(game.corpses,dt);
  for(const b of game.blasts)b.life=Math.max(0,b.life-dt);
  for(const t of game.tracers)t.life-=dt;game.tracers=game.tracers.filter(t=>t.life>0);
  for(const particle of game.particles){particle.life-=dt;particle.x+=particle.vx*dt;particle.y+=particle.vy*dt;}game.particles=game.particles.filter(a=>a.life>0);
  for(const smoke of game.world.smokes){smoke.age+=dt;smoke.life=Math.max(0,smoke.life-dt);}
  if(input.zoomDelta)game.zoom=clamp(game.zoom-Number(input.zoomDelta)*.001,.7,1.3);
  game.updateCamera(dt);
  game.visibility?.update(dt,[p,...game.squad.filter(a=>distance(a,p)<700)],a=>game.sightRadius(a),lineOfSight,{revision:view.revision});
  game.hudClock-=dt;if(game.hudClock<=0){game.hudClock=.1;game.emitHud();}
}
