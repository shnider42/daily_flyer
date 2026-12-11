/** The Long Reckoning · self-contained tactical simulation and Canvas 2D renderer.
 * Fictional local actions, not reconstructions of particular military engagements.
 * No kill quota: every operation can end by reaching its actual objective.
 */
import { SquadBehavior } from './squad.mjs';
import { WW1_OPERATIONS, generateWW1World, WW1Operation, paintWW1Map } from './ww1-operations.mjs';
import { WW1Bombardment } from './ww1-bombardment.mjs';
import { createBlast, drawBlastGround, drawBlastAir, BLAST_LIMITS } from './blast-effects.mjs';
import { createFieldTestWorld } from './field-tests.mjs';
import { WEAPON_PROFILES, resolveWeapon, missionYear, actorWeapon, weaponSpread, selectActorWeapon } from './weapons.mjs';
import { updateCombatCamera } from './combat-camera.mjs';
import { BattlefieldVisibility } from './visibility.mjs';
import { drawLivingSoldier } from './soldier-art.mjs';
import { paintStructure } from './structure-art.mjs';
import { renderDensity } from './state.mjs';
import { createTheaterWorld } from './theater-worlds.mjs';
import { prepareBattlefield, damageBattlefield, completeBattlefieldTask, updateBattlefield, paintBattlefieldGround, paintBattlefieldObstacle, drawBattlefield, vantageAt, battlefieldSpeed } from './battlefield.mjs';
import { CASUALTY_LIMITS, createCasualty, advanceCasualties, drawCasualtyGround, drawCasualtyBody, drawWoundedSoldier } from './casualties.mjs';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDifference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export function seededRandom(seed = 1) {
  let s = typeof seed === 'string' ? [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) : seed >>> 0;
  return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = dx * dx + dy * dy;
  const t = d ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / d, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
/** First intersection parameter, including a start inside the rectangle. */
export function segmentRectHit(a, b, rect, pad = 0) {
  let lo = 0, hi = 1;
  for (const [start, delta, min, max] of [[a.x, b.x-a.x, rect.x-pad, rect.x+rect.w+pad], [a.y, b.y-a.y, rect.y-pad, rect.y+rect.h+pad]]) {
    if (Math.abs(delta) < 1e-8) { if (start < min || start > max) return null; }
    else { let t0 = (min-start)/delta, t1 = (max-start)/delta; if (t0 > t1) [t0,t1] = [t1,t0]; lo=Math.max(lo,t0); hi=Math.min(hi,t1); if(lo>hi)return null; }
  }
  return lo;
}
export function lineOfSight(world, a, b, { smoke = true, cover = false } = {}) {
  if (world.obstacles.some(o => (cover ? o.blocksShots!==false : o.opaque) && segmentRectHit(a,b,o) !== null)) return false;
  if (smoke && (world.smokes || []).some(s => s.life > 0 && pointSegmentDistance(s,a,b) < s.radius * .78)) return false;
  return true;
}
export function isWalkable(world, x, y, radius = 13) {
  return x >= radius+12 && y >= radius+12 && x <= world.width-radius-12 && y <= world.height-radius-12 && !world.obstacles.some(o => o.blocksMovement!==false&&x > o.x-radius && x < o.x+o.w+radius && y > o.y-radius && y < o.y+o.h+radius);
}
/** Small A* search. Diagonal steps cannot cut through the corner of cover. */
export function findPath(world, from, to, radius = 13) {
  if (!world.obstacles.some(o => o.blocksMovement!==false&&segmentRectHit(from,to,o,radius) !== null) && isWalkable(world,to.x,to.y,radius)) return [{x:to.x,y:to.y}];
  const size=40, cols=Math.ceil(world.width/size), rows=Math.ceil(world.height/size);
  const free=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&isWalkable(world,x*size+size/2,y*size+size/2,radius);
  const center=(x,y)=>({x:x*size+size/2,y:y*size+size/2});
  const clear=(a,b)=>!world.obstacles.some(o=>o.blocksMovement!==false&&segmentRectHit(a,b,o,radius)!==null);
  // CHALK's endpoint attachment rule: a free grid center on the far side of
  // a thin wall is not a usable node for this actor.
  const nearest=p=>{const gx=clamp(Math.floor(p.x/size),0,cols-1),gy=clamp(Math.floor(p.y/size),0,rows-1);if(free(gx,gy)&&clear(p,center(gx,gy)))return[gx,gy];for(let r=1;r<6;r++){const candidates=[];for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if((Math.abs(dx)===r||Math.abs(dy)===r)&&free(gx+dx,gy+dy)&&clear(p,center(gx+dx,gy+dy)))candidates.push([gx+dx,gy+dy]);if(candidates.length)return candidates.sort((a,b)=>distance(p,center(...a))-distance(p,center(...b)))[0];}return null;};
  const start=nearest(from),goal=nearest(to); if(!start||!goal)return [];
  const key=(x,y)=>y*cols+x, target=key(...goal), nodes=new Map(), open=[];
  const first={x:start[0],y:start[1],g:0,f:Math.hypot(goal[0]-start[0],goal[1]-start[1]),parent:null};nodes.set(key(...start),first);open.push(first);
  let done=null, guard=0;
  while(open.length&&guard++<5000){open.sort((a,b)=>b.f-a.f);const n=open.pop();if(n.closed)continue;n.closed=true;if(key(n.x,n.y)===target){done=n;break;}
    for(const[dx,dy]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const x=n.x+dx,y=n.y+dy;if(!free(x,y)||(dx&&dy&&(!free(n.x+dx,n.y)||!free(n.x,n.y+dy)))||!clear(center(n.x,n.y),center(x,y)))continue;const id=key(x,y),g=n.g+(dx&&dy?1.414:1),old=nodes.get(id);if(old&&old.g<=g)continue;const next={x,y,g,f:g+Math.hypot(goal[0]-x,goal[1]-y),parent:n};nodes.set(id,next);open.push(next);}}
  if(!done)return [];
  const path=[];for(let n=done;n;n=n.parent)path.push(center(n.x,n.y));path.reverse();if(path.length&&distance(path[0],from)<1)path.shift();if(isWalkable(world,to.x,to.y,radius)&&clear(path.at(-1)||from,to))path.push({x:to.x,y:to.y});return path;
}
const PALETTES={
 trench:{ground:'#5c5944',light:'#82765a',dark:'#35392f',mud:'#403d32',green:'#5b6446',roof:'#565953',wall:'#8d8976',sky:'#d0c8ae'},
 village:{ground:'#6a7152',light:'#8b9270',dark:'#354536',mud:'#6d6250',green:'#4a6546',roof:'#736457',wall:'#b4aa91',sky:'#dfd2af'},
 forest:{ground:'#4a5a41',light:'#748064',dark:'#263a30',mud:'#514b3d',green:'#3e6343',roof:'#5b6050',wall:'#9a9479',sky:'#b3c6ac'},
 winter:{ground:'#c2c6bd',light:'#e2e0d3',dark:'#5b6765',mud:'#7d857c',green:'#6a7b6d',roof:'#8e9791',wall:'#c6c1ad',sky:'#e5e7df'},
 bocage:{ground:'#68794e',light:'#94a16e',dark:'#344d31',mud:'#817253',green:'#3c6140',roof:'#71645a',wall:'#b6b099',sky:'#d6dcba'},
 ruins:{ground:'#686960',light:'#979481',dark:'#3b403b',mud:'#56594f',green:'#59664e',roof:'#625b54',wall:'#aaa18c',sky:'#cac7b9'},
};
function clearCorridor(rect, route, padding=88) {const mid={x:rect.x+rect.w/2,y:rect.y+rect.h/2};const radius=Math.hypot(rect.w,rect.h)/2+padding;return route.slice(1).every((p,i)=>pointSegmentDistance(mid,route[i],p)>radius);}
const TASKS={
 advance:[['interact','Restore the field telephone',2.2],['interact','Recover the dispatch case',1.8],['extract','Reach the withdrawal route',1.4]],
 rescue:[['rescue','Bring the first wounded soldier out',2.3],['rescue','Find the second wounded soldier',2.3],['extract','Escort the wounded to the aid post',1.7]],
 withdraw:[['rescue','Gather the stranded soldiers',2],['interact','Send the fallback signal',2.2],['extract','Reach the rear assembly point',1.6]],
 sabotage:[['interact','Recover the junction orders',2],['interact','Disable the field radio',3],['extract','Leave through the service lane',1.6]],
 escape:[['reach','Cross the orchard break',.3],['rescue','Help a wounded conscript cross',2.3],['extract','Leave this sector',2]],
};
export function generateMissionWorld(mission={}) {
  const rng=seededRandom(mission.seed??mission.id??'reckoning');
  const fixture=createFieldTestWorld(mission,rng,PALETTES[mission.terrain]||PALETTES.village);
  if(fixture)return fixture;
  if(WW1_OPERATIONS.has(mission.operation))return generateWW1World(mission,rng,PALETTES[mission.operation==='village-command'?'village':'trench']);
  const authored=createTheaterWorld(mission,rng,PALETTES[mission.terrain]||PALETTES.village);if(authored)return authored;
  const terrain=PALETTES[mission.terrain]?mission.terrain:'trench', mode=TASKS[mission.mode]?mission.mode:'advance';
  const routes=[
    [{x:150,y:870},{x:530,y:760},{x:1050,y:440},{x:1500,y:185}],
    [{x:150,y:190},{x:590,y:325},{x:1060,y:780},{x:1510,y:870}],
    [{x:145,y:540},{x:525,y:280},{x:1120,y:760},{x:1510,y:520}],
    [{x:830,y:940},{x:420,y:735},{x:1230,y:450},{x:850,y:140}],
    [{x:150,y:890},{x:640,y:790},{x:990,y:355},{x:1490,y:205}],
    [{x:160,y:865},{x:500,y:620},{x:1130,y:560},{x:1500,y:195}],
  ];
  let route=routes[Math.floor(rng()*routes.length)].map(p=>({...p}));
  if(mode==='withdraw')route.reverse();
  if(rng()>.5)route=route.map(p=>({x:1680-p.x,y:p.y}));
  const world={width:1680,height:1080,terrain,palette:PALETTES[terrain],route,spawn:{...route[0]},obstacles:[],decor:[],smokes:[],enemies:[],tasks:[],rng};
  const supplied=Array.isArray(mission.tasks)&&mission.tasks.length?mission.tasks:null;
  const taskDefs=supplied||TASKS[mode];
  world.tasks=taskDefs.map((def,i)=>{const p=route[Math.min(i+1,route.length-1)];return Array.isArray(def)?{kind:def[0],label:def[1],duration:def[2],...p,progress:0,done:false}:{kind:def.kind||'interact',label:def.label||def.title||'Complete the field task',duration:def.duration||2,x:def.x??p.x,y:def.y??p.y,progress:0,done:false};});
  // Keep supplied tasks and connecting corridors navigable too.
  const safeRoute=[world.spawn,...world.tasks.map(t=>({x:t.x,y:t.y}))];
  for(let i=0;i<115;i++){
    const type=terrain==='forest'?(rng()<.65?'tree':'rock'):terrain==='bocage'?(rng()<.5?'hedge':rng()<.5?'house':'sandbag'):terrain==='trench'?(rng()<.6?'sandbag':'ruin'):(rng()<.55?'house':rng()<.5?'tree':'sandbag');
    const house=type==='house'||type==='ruin';
    const w=house?100+rng()*100:type==='hedge'?100+rng()*90:type==='tree'?35+rng()*22:50+rng()*70;
    const h=house?75+rng()*100:type==='hedge'?30+rng()*30:type==='tree'?35+rng()*22:20+rng()*18;
    const o={x:45+rng()*(world.width-w-90),y:45+rng()*(world.height-h-90),w,h,type,opaque:['house','ruin','tree','hedge'].includes(type),seed:rng(),broken:terrain==='ruins'||type==='ruin'};
    if(!clearCorridor(o,safeRoute,62)||world.obstacles.some(p=>segmentRectHit({x:o.x-24,y:o.y-24},{x:o.x+o.w+24,y:o.y+o.h+24},p)!==null))continue;
    world.obstacles.push(o);
  }
  // Deliberately placed cover edges close to the action, outside the travel lane.
  for(let i=0;i<safeRoute.length-1;i++){const a=safeRoute[i],b=safeRoute[i+1],ang=Math.atan2(b.y-a.y,b.x-a.x);for(const side of[-1,1]){const p={x:(a.x+b.x)/2-Math.sin(ang)*92*side,y:(a.y+b.y)/2+Math.cos(ang)*92*side};const o={x:p.x-40,y:p.y-13,w:80,h:26,type:'sandbag',opaque:false,seed:rng()};if(isWalkable(world,p.x,p.y,60))world.obstacles.push(o);}}
  for(let i=0;i<280;i++)world.decor.push({x:rng()*world.width,y:rng()*world.height,r:3+rng()*25,type:rng(),a:rng()*TAU});
  const count=clamp(Number.isFinite(Number(mission.enemyCount))?Number(mission.enemyCount):6,0,18);
  for(let i=0;i<count;i++){
    let pos=null;
    for(let tries=0;tries<160;tries++){const p={x:250+rng()*1190,y:110+rng()*825};if(distance(p,world.spawn)<430||!isWalkable(world,p.x,p.y,25)||world.tasks.some(t=>distance(t,p)<85)||world.enemies.some(e=>distance(e,p)<80))continue;pos=p;break;}
    if(pos)world.enemies.push({...pos,home:{...pos},id:`enemy-${i}`,health:80,r:12,angle:rng()*TAU,cooldown:1+rng()*1.4,reload:0,ammo:6,alert:0,seen:false,path:[],pathAge:0,suppression:0,side:'enemy',step:rng()*10,down:false});
  }
  return world;
}
function circleHit(a,b,p,r){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(!l)return null;const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l,0,1);return Math.hypot(a.x+dx*t-p.x,a.y+dy*t-p.y)<=r?t:null;}
function makeCanvas(w,h){if(typeof document==='undefined')return null;const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export class CombatGame {
  constructor(canvas,{onHud=()=>{},onComplete=()=>{},onEvent=()=>{},onSound=()=>{},settings={}}={}) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.callbacks={onHud,onComplete,onEvent,onSound};this.settings={...settings};this.active=false;this.paused=false;this.world=null;this.camera={x:150,y:870,scale:1};this.viewport={w:canvas.clientWidth||1000,h:canvas.clientHeight||650,dpr:1};this.lastInput={};this.resize();
  }
  start(mission,context={}) {
    this.mission={...mission};this.context=context;this.coop=!!context.coop;this.networkView=false;this.humanActorIds=new Set();this.coopInputs=new Map();this.coopInteractions={};this.world=generateMissionWorld(mission);this.difficulty=context.difficulty||'standard';this.time=0;this.taskIndex=0;this.finished=false;this.ceasefire=false;this.paused=false;this.active=true;this.hudClock=0;this.artilleryClock=mission.artillery?12:Infinity;this.shake=0;this.lastHit=-20;this.footClock=0;this.zoom=1;this.lastInput={};this.aimPoint=null;this.tracers=[];this.particles=[];this.corpses=[];this.blasts=[];this.shells=[];this.evacuees=[];this.objectivesCompleted=[];this.stats={rescued:0,shotsFired:0,wounded:0};this.squadMode='follow';
    prepareBattlefield(this.world,mission);
    const ww1=WW1_OPERATIONS.has(mission.operation);this.year=missionYear(mission,context);this.fieldTest=mission.fieldTestId?{...context.fieldTest}:null;this.weapon=resolveWeapon(mission,context);
    this.player={...this.world.spawn,id:'leader',name:mission.playerName||'Karl',nation:mission.playerNation||'german',r:13,health:100,angle:-.45,weapon:this.weapon.id,ammo:this.weapon.capacity,reserve:this.weapon.reserve,reload:0,cooldown:0,recoil:0,smokes:3,suppression:0,step:0,side:'player',down:false,path:[],pathAge:0,reviveProgress:0};
    const squadSize=this.coop?2:ww1?(mission.operation==='village-command'?2:0):Number.isFinite(mission.squadSize)?clamp(Math.trunc(mission.squadSize),0,2):(mission.mode==='escape'?0:2);
    this.squad=[-1,1].slice(0,squadSize).map((side,i)=>({...this.world.spawn,x:this.world.spawn.x-26,y:this.world.spawn.y+side*31,r:12,health:100,angle:-.4,cooldown:i*.4+.7,ammo:5,reload:0,path:[],pathAge:0,step:0,side:'ally',id:`squad-${i}`,name:mission.companionNames?.[i]||(this.coop&&this.year<1939?(i?'Ernst':'Jakob'):(i?'Rifleman':'Medic')),down:false,suppression:0,reviveProgress:0}));
    this.squad.forEach((actor,i)=>{actor.nation=mission.playerNation||'german';actor.weapon=mission.squadWeapons?.[i]||selectActorWeapon(actor,{year:this.year,nation:actor.nation,index:i+1,role:i===1&&this.year>=1939?'support':'rifleman'}).id;const profile=actorWeapon(actor);actor.ammo=profile.capacity;actor.reserve=profile.reserve;actor.recoil=0;actor.smokes=2;actor.support=!!profile.support;});
    this.roster=[this.player,...this.squad];this.squadOrder=null;this.orderSerial=0;
    this.world.vehicles.forEach((v,i)=>{v.nation=v.nationality||v.nation||'german';v.gunClock=2+i*1.7;v.engineClock=0;v.travel=0;v.origin={x:v.x,y:v.y};v.weapon=v.nation==='soviet'?'dp27':v.nation==='american'?'bar':this.year>=1943?'mg42':'mg34';v.gunAmmo=50;v.burstRemaining=0;v.gunReload=0;});
    this.visibility=new BattlefieldVisibility(this.world);this.visibility.update(0,[this.player],this.sightRadius(),lineOfSight);
    this.prepareEnemies();
    for(const sample of this.fieldTest?.casualtySamples||[]){const body=createCasualty(sample);body.age=8;this.corpses.push(body);}
    this.operation=ww1?new WW1Operation(this,{isWalkable,findPath,lineOfSight,segmentRectHit}):null;
    this.bombardment=ww1&&mission.artillery?new WW1Bombardment(this,seededRandom(`${mission.seed||mission.id}:bombardment`)):null;
    if(this.bombardment&&Number.isFinite(this.fieldTest?.initialBombardmentDelay)){this.bombardment.phaseRemaining=this.fieldTest.initialBombardmentDelay;this.bombardment.distantClock=.5;this.bombardment.nearClock=this.fieldTest.initialBombardmentDelay+1;}
    this.commandAvailable=this.operation?this.operation.commandAvailable:this.squad.length>0;
    const squadSight=(world,a,b,options)=>lineOfSight(world,a,b,this.operation?{...options,cover:false}:options);
    this.squadBehavior=new SquadBehavior(this,{isWalkable,findPath,lineOfSight:squadSight,segmentRectHit});this.squadBehavior.reset();
    if(this.coop&&this.world.cooperativeSpawns?.length){
      for(const [i,actor] of this.roster.entries()){const spawn=this.world.cooperativeSpawns[i];if(spawn){actor.x=spawn.x;actor.y=spawn.y;actor.coopLane=spawn.x+72;actor.holdPoint={x:spawn.x,y:spawn.y};actor.formationGoal={...actor.holdPoint};actor.angle=-Math.PI/2;}}
      if(!this.commandAvailable)this.world.friendlies=this.world.friendlies.filter(a=>a.role!=='companion'&&!['jakob','ernst'].includes(a.id));
      this.squadBehavior.reset({reposition:false});
    }
    this.camera.x=this.player.x;this.camera.y=this.player.y;this.buildMap();this.resize();this.updateCamera(0,true);this.emitHud();if(this.operation)this.operation.start();else this.callbacks.onEvent(this.fieldTest?(this.coop?'Field test ready. The host can end or restart this action from Room & invitation.':'Field test ready. Pause for reset, equipment and test selection.'):mission.mode==='escape'?'Your objective is to leave. Fighting is not required.':'Stay near cover. Follow the amber field marker.');return this;
  }
  prepareEnemies(){
    this.world.enemies.forEach((actor,i)=>{
      actor.nation||=this.mission.enemyNation||(this.year<1939?'british':/russian|soviet/i.test(this.mission.enemyLabel||'')?'soviet':/american|allied/i.test(this.mission.enemyLabel||'')?'american':'british');
      const profile=actor.weapon?actorWeapon(actor):selectActorWeapon(actor,{year:this.year,nation:actor.nation,index:i,role:actor.role});actor.weapon=profile.id;actor.support=!!profile.support;
      actor.ammo=profile.capacity;actor.reload=0;actor.recoil=0;actor.burstRemaining=0;
    });
  }
  selectSoldier(id){
    if(this.coop||!this.commandAvailable||!this.roster?.length)return false;
    const next=typeof id==='number'?this.roster[id]:this.roster.find(a=>a.id===id);
    if(!next||next===this.player||next.health<=0)return false;
    const old=this.player;old.side='ally';old.path=[];old.pathAge=0;old.moving=false;old.sprinting=false;
    next.side='player';next.following=false;next.path=[];next.pathAge=0;
    this.player=next;this.squad=this.roster.filter(a=>a!==next);this.weapon={...actorWeapon(next)};
    this.lastInput={};this.aimPoint=null;this.squadMode='follow';this.squadOrder=null;
    this.squadBehavior.reset({reposition:false});this.updateCamera(0,true);this.emitHud();
    this.callbacks.onEvent(`Controlling ${next.name} · ${this.weapon.shortLabel}.`);this.sound('squad-select',.45,{name:next.name});return true;
  }
  cycleSoldier(){const start=this.roster?.indexOf(this.player)??0;for(let n=1;n<(this.roster?.length||0);n++)if(this.selectSoldier((start+n)%this.roster.length))return true;return false;}
  issueSquadOrder(type,point){
    if(this.networkView||!this.commandAvailable||!['follow','hold','move','assist'].includes(type))return false;
    let destination=point;
    if(type==='move'){
      if(!destination||!Number.isFinite(destination.x)||!Number.isFinite(destination.y))return false;
      if(!isWalkable(this.world,destination.x,destination.y,16)){
        destination=null;for(const r of[24,48,72,96]){for(let i=0;i<12;i++){const p={x:point.x+Math.cos(i*TAU/12)*r,y:point.y+Math.sin(i*TAU/12)*r};if(isWalkable(this.world,p.x,p.y,16)){destination=p;break;}}if(destination)break;}
      }
      if(!destination||!this.squad.some(a=>a.health>0&&findPath(this.world,a,destination,a.r).length)){this.callbacks.onEvent('That destination has no reachable approach.');return false;}
    }
    let target,helper;
    if(type==='assist'){
      target=this.roster.filter(a=>a.health<=0).sort((a,b)=>distance(a,this.player)-distance(b,this.player))[0];
      helper=target?this.squad.filter(a=>a.health>0&&!a.humanControlled).sort((a,b)=>distance(a,target)-distance(b,target))[0]:null;
      if(!target||!helper){this.callbacks.onEvent(target?'No available squadmate can assist. Hold Help nearby.':'No squadmate needs assistance.');return false;}
    }
    this.squadMode=type;this.squadOrder={type,...destination,serial:++this.orderSerial,targetId:target?.id,helperId:helper?.id};this.squadBehavior.regroup();
    for(const actor of this.squad){actor.holdPoint={x:actor.x,y:actor.y};actor.orderGoal=null;}
    this.callbacks.onEvent(type==='move'?'Squad: move to the marked position.':type==='hold'?'Squad: hold and cover your sectors.':type==='assist'?`${helper.name}: assist ${target.name}.`:'Squad: regroup and follow.');
    this.sound('squad-order',.65,{command:type});this.emitHud();return true;
  }
  setWeapon(id){
    if(this.networkView||!this.fieldTest||!this.fieldTest.weaponChoices?.includes(id)||!WEAPON_PROFILES[id])return false;
    this.weapon={...WEAPON_PROFILES[id]};this.mission.weapon=id;Object.assign(this.player,{weapon:id,ammo:this.weapon.capacity,reserve:this.weapon.reserve,reload:0,cooldown:0,recoil:0});this.emitHud();return true;
  }
  resetPracticeTargets(){
    if(this.networkView||this.fieldTest?.enemyBehavior!=='stationary-targets'||!this.world.testFixture?.initialEnemies)return false;
    this.world.enemies=structuredClone(this.world.testFixture.initialEnemies);this.prepareEnemies();this.corpses=[];this.tracers=[];this.particles=[];this.emitHud();return true;
  }
  setViewLayout({touch=false,insets={}}={}){this.viewLayout={touch:!!touch,insets:{...insets}};this.updateCamera(0,true);}
  updateCamera(dt=0,snap=false){
    const zoom=this.zoom*(this.viewLayout?.touch?(this.settings.mobileCameraZoom||1):(this.settings.cameraZoom||1));
    const focus=!this.viewLayout?.touch&&this.player&&this.settings.cameraLookahead>0?{...this.player,x:this.player.x+Math.cos(this.player.angle)*this.settings.cameraLookahead*60,y:this.player.y+Math.sin(this.player.angle)*this.settings.cameraLookahead*40}:this.player;
    updateCombatCamera(this.camera,{player:focus,world:this.world,viewport:this.viewport,...this.viewLayout,zoom,dt,snap,reducedMotion:!!this.settings.reducedMotion});
  }
  setSettings(settings={}){this.settings={...this.settings,...settings};this.resize();}
  pause(value=true){this.paused=value;}
  destroy(){this.active=false;this.world=null;this.mapCanvas=null;this.fogCanvas=null;}
  resize(){const rect=this.canvas.getBoundingClientRect?.()||{};const w=Math.max(1,rect.width||this.canvas.clientWidth||1000),h=Math.max(1,rect.height||this.canvas.clientHeight||650);const dpr=renderDensity(w,h,typeof devicePixelRatio==='number'?devicePixelRatio:1,this.settings.renderScale,this.settings.graphicsQuality);this.viewport={w,h,dpr};this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.fogCanvas=makeCanvas(this.visibility?.cols||1,this.visibility?.rows||1);}
  sound(kind,volume=1,detail){
    if(this.coop){const source=detail?.sourcePosition;detail={sourceId:this.player?.id,sourceX:source?.x??this.player?.x,sourceY:source?.y??this.player?.y,...detail};if(['artillery-incoming','barrage-rumble','ceasefire','complete'].includes(kind)){delete detail.sourceX;delete detail.sourceY;detail.ambient=true;}}
    this.callbacks.onSound(kind,volume,detail);
  }
  weaponSoundContext(actor,kind){
    const p=this.player,isPlayer=actor===p,dx=actor.x-p.x,d=distance(actor,p);
    return{
      weapon:(isPlayer?this.weapon:actorWeapon(actor,this.weapon)).id,
      action:(isPlayer?this.weapon:actorWeapon(actor,this.weapon)).action,
      sourceId:this.coop?actor.id||kind:isPlayer?'player':actor.id||kind,
      sourceX:actor.x,sourceY:actor.y,
      cycleDuration:isPlayer?this.weapon.interval:actorWeapon(actor,this.weapon).interval,
      isPlayer,
      distanceMeters:isPlayer?0:d/4,
      pan:isPlayer?0:clamp(dx/Math.max(90,d)*.88,-.88,.88),
      // Smoke affects observation, not the acoustic path. Solid cover muffles it.
      occluded:!isPlayer&&!lineOfSight(this.world,actor,p,{smoke:false}),
      environment:this.mission.weather==='snow'?'winter':this.world.terrain,
    };
  }
  edge(input,key){return !!input[key]&&!this.lastInput[key];}
  moveActor(actor,dx,dy){const w=this.world,pace=battlefieldSpeed(w,actor);dx*=pace;dy*=pace;if(isWalkable(w,actor.x+dx,actor.y,actor.r))actor.x+=dx;if(isWalkable(w,actor.x,actor.y+dy,actor.r))actor.y+=dy;actor.step+=Math.hypot(dx,dy)*.07;}
  walkTo(actor,target,speed,dt){if(!target)return;actor.pathAge-=dt;if(actor.pathAge<=0||!actor.path?.length){actor.path=findPath(this.world,actor,target,actor.r);actor.pathAge=.8+this.world.rng()*.4;}const next=actor.path[0]||target;const d=distance(actor,next);if(d<18){actor.path.shift();return;}const step=Math.min(speed*dt,d);this.moveActor(actor,(next.x-actor.x)/d*step,(next.y-actor.y)/d*step);}
  beginReload(){const p=this.player;if(p.reload>0||p.ammo>=this.weapon.capacity||p.reserve<=0)return;p.reload=this.weapon.reloadTime;this.sound('reload',.65,{...this.weaponSoundContext(p,'player'),duration:this.weapon.reloadTime});this.emitHud();}
  throwSmoke(){const p=this.player;if(p.smokes<=0)return;p.smokes--;const end={x:p.x+Math.cos(p.angle)*200,y:p.y+Math.sin(p.angle)*200};let t=1;for(const o of this.world.obstacles){const hit=segmentRectHit(p,end,o);if(hit!==null)t=Math.min(t,Math.max(.15,hit-.06));}this.world.smokes.push({x:p.x+(end.x-p.x)*t,y:p.y+(end.y-p.y)*t,radius:95,life:11,age:0});this.sound('reload',.4);this.callbacks.onEvent('Smoke blocks observation. Use the pause to move.');}
  recordCasualty(actor,cause='bullet',severity=.45){
    if(actor.side==='enemy'||actor.side==='civilian'){
      const body=createCasualty({x:actor.x,y:actor.y,angle:actor.angle,side:actor.side,nation:actor.nation,cause,severity,seed:`${this.mission.seed}:${actor.id}:${Math.round(this.time*100)}`,lethal:true,revivable:false});
      this.corpses.push(body);if(this.corpses.length>CASUALTY_LIMITS.maxBodies)this.corpses.shift();
      if(actor.side==='civilian'){this.stats.civiliansHarmed=(this.stats.civiliansHarmed||0)+1;this.callbacks.onEvent('A civilian has been killed. This is recorded in the field account.');}
    }else if(actor.side==='ally'||actor===this.player){this.stats.wounded++;if(!actor.fieldInfantry)this.callbacks.onEvent(`${actor.name} is wounded. Hold interact nearby to help.`);}
    const d=distance(actor,this.player);if(this.coop||d<380)this.sound('casualty-impact',this.coop?.34:.34*(1-d/430),{cause,sourceId:actor.id,sourceX:actor.x,sourceY:actor.y,pan:clamp((actor.x-this.player.x)/360,-.7,.7),distanceMeters:d/4});
  }
  fire(actor,angle,damage,kind){if(this.networkView)return false;const rng=this.world.rng;const isPlayer=actor===this.player,profile=isPlayer?this.weapon:actorWeapon(actor,this.year>=1939?WEAPON_PROFILES.kar98k:WEAPON_PROFILES.g98);
    const spread=weaponSpread(profile,actor,{crouch:actor.crouch,moving:actor.moving,suppression:actor.suppression})+(isPlayer?0:kind==='ally'?.021:.03);angle+=(rng()-.5)*spread*2;
    actor.recoil=clamp((actor.recoil||0)+profile.recoil,0,profile.maxRecoil);
    const start={x:actor.x+Math.cos(angle)*16,y:actor.y+Math.sin(angle)*16},end={x:start.x+Math.cos(angle)*profile.range,y:start.y+Math.sin(angle)*profile.range};let hitT=1,hitActor=null;
    for(const o of this.world.obstacles){if(o.blocksShots===false||(o.low&&!actor.crouch))continue;const t=segmentRectHit(start,end,o);if(t!==null&&t<hitT)hitT=t;}
    const targets=[...(kind==='enemy'?[this.player,...this.squad,...(this.world.friendlies||[])]:this.world.enemies),...(this.world.civilians||[])];
    for(const target of targets){if(target.health<=0)continue;
      // Standing rifles fire over a low parapet; a crouched person directly
      // behind it stays below that line of fire. Solid walls always stop it.
      if(target.crouch&&this.world.obstacles.some(o=>o.low&&pointSegmentDistance(target,{x:o.x,y:o.y},{x:o.x+o.w,y:o.y+o.h})<85&&segmentRectHit(start,target,o)!==null))continue;
      const t=circleHit(start,end,target,target.r+1);if(t!==null&&t<hitT){hitT=t;hitActor=target;}}
    const impact={x:start.x+(end.x-start.x)*hitT,y:start.y+(end.y-start.y)*hitT};
    this.tracers.push({a:start,b:impact,life:.1,max:.1,enemy:kind==='enemy'});actor.flash=.08;actor.lastShot=this.time;
    const soundDetail=this.weaponSoundContext(actor,kind);
    if(this.coop){soundDetail.projectileStart=start;soundDetail.projectileEnd=impact;soundDetail.hitActorId=hitActor?.id||null;}
    if(!this.coop&&kind==='enemy'&&hitActor!==this.player){
      const dx=impact.x-start.x,dy=impact.y-start.y,lengthSquared=dx*dx+dy*dy;
      const t=lengthSquared?((this.player.x-start.x)*dx+(this.player.y-start.y)*dy)/lengthSquared:-1;
      const missDistance=pointSegmentDistance(this.player,start,impact);
      if(t>0&&t<1&&missDistance>this.player.r+2&&missDistance<65){
        soundDetail.nearMiss={pan:clamp((start.x+dx*t-this.player.x)/65,-.75,.75),intensity:clamp(1-(missDistance-15)/50,0,1)};
      }
    }
    this.sound(kind==='enemy'?'enemy-shot':'shot',isPlayer?1:.92,soundDetail);
    if(hitActor){let amount=damage;if(kind==='enemy'){if(!hitActor.fieldInfantry)amount*=this.difficulty==='story'?.45:this.difficulty==='veteran'?1.2:.78;if(hitActor.crouch)amount*=.75;}hitActor.health=Math.max(hitActor.storyProtected?20:0,hitActor.health-amount);hitActor.lastHit=this.time;hitActor.suppression=clamp((hitActor.suppression||0)+.25,0,1);hitActor.hurt=.18;
      if(hitActor===this.player){this.lastHit=this.time;this.shake=Math.max(this.shake,4);this.sound('hit',.55);}
      else if(hitActor.health<=0&&!hitActor.down){hitActor.down=true;this.recordCasualty(hitActor,'bullet',.5);}else if(hitActor.side==='civilian'){hitActor.status='fleeing';hitActor.wounded=true;hitActor.pathAge=0;}
      for(let i=0;i<4;i++)this.particles.push({x:impact.x,y:impact.y,vx:(rng()-.5)*65,vy:(rng()-.5)*65,life:.25,max:.25,color:'#bca280',r:1.5});
    }else if(hitT<1){for(let i=0;i<5;i++)this.particles.push({x:impact.x,y:impact.y,vx:(rng()-.5)*90,vy:(rng()-.5)*90,life:.35,max:.35,color:'#c5b68d',r:1+rng()*2});}
    if(kind==='enemy')for(const target of this.coop?this.roster:[this.player])if(target.health>0&&pointSegmentDistance(target,start,impact)<65){target.suppression=clamp((target.suppression||0)+.12,0,1);if(target===this.player)this.shake=Math.max(this.shake,1.7);}
    if(isPlayer){this.stats.shotsFired++;this.shake=Math.max(this.shake,1.8);for(const e of this.world.enemies)if(e.health>0&&distance(e,actor)<420){e.alert=Math.max(e.alert,4);if(lineOfSight(this.world,e,actor))e.lastSeen={x:actor.x,y:actor.y};}}
  }
  update(dt,input={}){
    if(this.networkView||!this.active||this.paused||this.finished||!this.world)return;dt=clamp(Number(dt)||0,0,.05);if(!dt)return;this.time+=dt;
    this.updateCamera(dt);
    if(!this.ceasefire&&Number.isFinite(this.mission.ceasefireAt)&&this.time>=this.mission.ceasefireAt){this.ceasefire=true;this.shells=[];this.artilleryClock=Infinity;this.bombardment?.stop();this.sound('ceasefire',0);this.callbacks.onEvent('11:00 — the Armistice is in effect. Weapons fall silent.');}
    const p=this.player,w=this.world;this.shake=Math.max(0,this.shake-dt*12);this.updateControlledActor(dt,input);
    if(this.operation)this.operation.update(dt);else this.updateEnemies(dt);this.updateSquad(dt);this.updateTasks(dt,input);this.updateEffects(dt);
    updateBattlefield(w,dt,{player:this.player,time:this.time,isWalkable,findPath,onEvent:message=>this.callbacks.onEvent(message),onSound:(kind,volume,detail)=>this.sound(kind,volume,detail)});
    this.updateVehicles(dt);
    const vantage=vantageAt(w,this.player);if(vantage?.id!==this.lastVantage){this.lastVantage=vantage?.id;if(vantage)this.callbacks.onEvent(`${vantage.label}: a longer view of the approaches. Walls still block observation.`);}
    if(this.mission.artillery&&!this.ceasefire){if(this.bombardment)this.bombardment.update(dt);else{this.artilleryClock-=dt;if(this.artilleryClock<=0){const a=w.rng()*TAU,d=85+w.rng()*185;this.queueArtillery({x:clamp(p.x+Math.cos(a)*d,70,w.width-70),y:clamp(p.y+Math.sin(a)*d,70,w.height-70)});this.artilleryClock=9+w.rng()*9;}}}
    if(p.health<=0){if(!p.down)this.recordCasualty(p,'bullet',.5);p.down=true;if(!this.cycleSoldier())this.finish(false,'The section cannot continue.');}
    this.updateCamera(0);
    this.visibility?.update(dt,[this.player,...this.squad.filter(a=>distance(a,this.player)<700)],actor=>this.sightRadius(actor),lineOfSight,{revision:this.world.battlefield?.revision||0});
    this.hudClock-=dt;if(this.hudClock<=0){this.hudClock=.12;this.emitHud();}
    this.lastInput={reload:!!input.reload,smoke:!!input.smoke,regroup:!!input.regroup,hold:!!input.hold};
  }
  /** Controls for one soldier. The shared simulation is advanced separately. */
  updateControlledActor(dt,input={}){
    if(this.coop&&this.player.health<=0){this.player.moving=false;this.player.sprinting=false;return;}
    const p=this.player,w=this.world;p.suppression=Math.max(0,p.suppression-dt*.16);p.hurt=Math.max(0,(p.hurt||0)-dt);p.flash=Math.max(0,(p.flash||0)-dt);p.cooldown=Math.max(0,p.cooldown-dt);
    p.recoil=Math.max(0,(p.recoil||0)-dt*this.weapon.recovery);
    if(this.fieldTest?.unlimitedReserve)p.reserve=this.weapon.reserve;
    if(p.reload>0){p.reload-=dt;if(p.reload<=0){const n=Math.min(this.weapon.capacity-p.ammo,p.reserve);p.ammo+=n;p.reserve-=n;p.reload=0;}}
    if(this.edge(input,'reload'))this.beginReload();if(this.edge(input,'smoke'))this.throwSmoke();
    if(this.commandAvailable&&this.edge(input,'regroup'))this.issueSquadOrder('follow');
    if(this.commandAvailable&&this.edge(input,'hold'))this.issueSquadOrder('hold');
    if(input.zoomDelta)this.zoom=clamp(this.zoom-Number(input.zoomDelta)*.001,.7,1.3);
    if(input.aimActive){if(Number.isFinite(input.aimAngle)){p.angle=input.aimAngle;this.aimPoint=null;if(input.fire&&this.settings.aimAssist!==false){const candidate=w.enemies.filter(e=>e.health>0&&distance(e,p)<340&&lineOfSight(w,p,e,{cover:true})&&Math.abs(angleDifference(Math.atan2(e.y-p.y,e.x-p.x),p.angle))<.11).sort((a,b)=>distance(a,p)-distance(b,p))[0];if(candidate)p.angle+=angleDifference(Math.atan2(candidate.y-p.y,candidate.x-p.x),p.angle)*.55;}}else if(Number.isFinite(input.aimX)&&Number.isFinite(input.aimY)){const target=this.screenToWorld(input.aimX*this.viewport.w,input.aimY*this.viewport.h);this.aimPoint=target;p.angle=Math.atan2(target.y-p.y,target.x-p.x);}}
    let mx=clamp(Number(input.moveX)||0,-1,1),my=clamp(Number(input.moveY)||0,-1,1),len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}p.moving=len>.1;p.crouch=!!input.crouch;
    p.sprinting=!!input.sprint&&!input.fire&&!input.interact&&!p.crouch;
    const speed=(p.crouch?76:p.sprinting?178:125)*(1-p.suppression*.17);this.moveActor(p,mx*speed*dt*(this.weapon.support?.78:1),my*speed*dt*(this.weapon.support?.78:1));
    if(p.moving){this.footClock-=dt;if(this.footClock<0){this.sound('step',p.crouch?.08:.15,{sourceId:p.id,sourceX:p.x,sourceY:p.y});this.footClock=p.sprinting?.29:.4;}}
    if(input.fire&&!this.ceasefire&&p.cooldown<=0&&p.reload<=0){if(p.ammo>0){this.fire(p,p.angle,this.weapon.damage,'player');p.ammo--;p.cooldown=this.weapon.interval;}else if(this.settings.autoReload!==false)this.beginReload();}
    if(this.settings.autoReload!==false&&p.ammo===0&&p.reload<=0&&p.reserve>0)this.beginReload();
    if(this.difficulty==='story'&&this.time-(this.coop?p.lastHit??-20:this.lastHit)>8&&p.health<100)p.health=Math.min(100,p.health+dt*4);
  }
  enemyCover(actor,target){
    // Cover choices use the last observed threat, never an unseen player.
    const candidates=[];
    for(const o of this.world.obstacles){if(distance(actor,{x:o.x+o.w/2,y:o.y+o.h/2})>220)continue;
      for(const point of [{x:o.x-30,y:o.y+o.h/2},{x:o.x+o.w+30,y:o.y+o.h/2},{x:o.x+o.w/2,y:o.y-30},{x:o.x+o.w/2,y:o.y+o.h+30}]){
        if(isWalkable(this.world,point.x,point.y,actor.r)&&segmentRectHit(target,point,o)!==null&&this.world.enemies.every(other=>other===actor||other.health<=0||distance(other,point)>35))candidates.push(point);
      }
    }
    return candidates.sort((a,b)=>distance(actor,a)-distance(actor,b))[0]||null;
  }
  updateEnemies(dt){const p=this.player,w=this.world,rng=w.rng;
    for(const e of w.enemies){if(e.health<=0)continue;
      const profile=actorWeapon(e,this.year>=1939?WEAPON_PROFILES.kar98k:WEAPON_PROFILES.g98);
      e.cooldown-=dt;e.flash=Math.max(0,(e.flash||0)-dt);e.hurt=Math.max(0,(e.hurt||0)-dt);e.suppression=Math.max(0,e.suppression-dt*.15);e.recoil=Math.max(0,(e.recoil||0)-dt*profile.recovery);e.seen=distance(e,p)<this.sightRadius()&&lineOfSight(w,p,e);
      if(this.fieldTest?.enemyBehavior==='none'||this.fieldTest?.enemyBehavior==='stationary-targets')continue;
      if(e.reload>0){e.reload=Math.max(0,e.reload-dt);if(!e.reload)e.ammo=profile.capacity;else if(e.coverPoint)this.walkTo(e,e.coverPoint,60,dt);continue;}
      const target=[p,...this.squad].filter(a=>a.health>0&&distance(e,a)<(e.support?690:550)&&lineOfSight(w,e,a)).sort((a,b)=>distance(e,a)-distance(e,b))[0];
      if(target){const d=distance(e,target);e.alert=6;e.lastSeen={x:target.x,y:target.y};e.angle+=angleDifference(Math.atan2(target.y-e.y,target.x-e.x),e.angle)*Math.min(1,dt*4);
        if(!this.ceasefire&&d<Math.min(e.support?630:510,profile.range*.85)&&e.cooldown<=0){
          if(e.ammo<=0){e.reload=profile.reloadTime;e.burstRemaining=0;e.coverPoint=this.enemyCover(e,e.lastSeen);this.sound('reload',.3,{...this.weaponSoundContext(e,'enemy'),duration:e.reload});continue;}
          const aim=Math.atan2(target.y-e.y,target.x-e.x),movePenalty=target.moving?.11:.045,crouchPenalty=target.crouch?.05:0;
          const miss=(rng()-.5)*(movePenalty+crouchPenalty+.05)+(e.suppression*.13)*(rng()-.5);
          this.fire(e,aim+miss,profile.action==='automatic'?9:profile.action==='self-loading'?17:22,'enemy');e.ammo--;
          if(profile.action==='automatic'){
            if(!e.burstRemaining)e.burstRemaining=(profile.support?5:2)+Math.floor(rng()*(profile.support?5:3));e.burstRemaining--;
            e.cooldown=e.burstRemaining?profile.interval:1.2+rng()*.8;
          }else e.cooldown=profile.action==='self-loading'?.55+rng()*.45:profile.interval+.45+rng()*1.1;
          if(this.difficulty==='story'&&!e.burstRemaining)e.cooldown+=.3;
        }
        if(e.suppression>.65){e.coverPoint||=this.enemyCover(e,e.lastSeen);if(e.coverPoint)this.walkTo(e,e.coverPoint,52,dt);}
        else if(!e.stationary&&!e.support&&d>(profile.action==='automatic'?245:380)&&e.suppression<.4)this.walkTo(e,target,this.year>=1939?55:40,dt);
      }else if(e.alert>0){e.alert-=dt;if(e.lastSeen&&!e.stationary&&!e.support)this.walkTo(e,e.lastSeen,this.year>=1939?56:45,dt);}
      else if(!e.stationary&&!e.support&&e.home&&Math.sin(this.time*.23+e.home.x)>.7){const target={x:e.home.x+Math.cos(e.home.y)*45,y:e.home.y+Math.sin(e.home.x)*45};if(isWalkable(w,target.x,target.y,15))this.walkTo(e,target,21,dt);}
    }
  }
  companionFire(actor,target){
    if(this.fieldTest?.squadFire===false||this.ceasefire)return false;
    const profile=actorWeapon(actor,this.weapon);if(distance(actor,target)>profile.range*.84)return false;
    if(actor.ammo<=0){if(actor.reserve<=0)return false;actor.reload=profile.reloadTime;actor.cooldown=profile.reloadTime;actor.burstRemaining=0;this.sound('reload',.25,{...this.weaponSoundContext(actor,'ally'),duration:profile.reloadTime});return false;}
    this.fire(actor,actor.angle,profile.action==='automatic'?22:38,'ally');actor.ammo--;
    if(profile.action==='automatic'){if(!actor.burstRemaining)actor.burstRemaining=profile.support?6:3;actor.burstRemaining--;actor.cooldown=actor.burstRemaining?profile.interval:1.2+this.world.rng()*.8;}
    else actor.cooldown=profile.interval+.45+this.world.rng()*.6;
    return true;
  }
  updateSquad(dt){const p=this.player;
    for(const actor of this.squad){if(actor.humanControlled)continue;const profile=actorWeapon(actor,this.weapon);actor.recoil=Math.max(0,(actor.recoil||0)-dt*profile.recovery);if(actor.reload>0){actor.reload=Math.max(0,actor.reload-dt);if(!actor.reload){const n=Math.min(profile.capacity-actor.ammo,actor.reserve??profile.reserve);actor.ammo+=n;actor.reserve=Math.max(0,(actor.reserve??profile.reserve)-n);}}}
    this.squadBehavior.update(dt);
    this.evacuees.forEach((a,i)=>{const d=distance(a,p),x=a.x,y=a.y;if(d>72+i*16)this.walkTo(a,p,d>210?144:112,dt);if(Math.hypot(a.x-x,a.y-y)>.1)a.angle=Math.atan2(a.y-y,a.x-x);});
  }
  updateVehicles(dt){
    if(this.ceasefire||this.fieldTest?.enemyBehavior==='none'||this.fieldTest?.enemyBehavior==='stationary-targets')return;
    const w=this.world;
    for(const v of w.vehicles){
      if(v.health<=0)continue;v.gunClock-=dt;v.engineClock-=dt;v.flash=Math.max(0,(v.flash||0)-dt);if(v.gunReload>0){v.gunReload=Math.max(0,v.gunReload-dt);if(!v.gunReload)v.gunAmmo=50;}
      // Short, obstruction-checked advances retain readable infantry lanes.
      // They are autonomous support vehicles, not player-driveable tanks.
      if(this.time>12&&this.time<32&&v.travel<180){
        const step=18*dt,nx=v.x+Math.cos(v.angle)*step,ny=v.y+Math.sin(v.angle)*step;
        const area={...w,obstacles:w.obstacles.filter(o=>o!==v.collider)};
        if(isWalkable(area,nx,ny,v.r)&&[this.player,...this.squad,...w.civilians].every(a=>a.health<=0||Math.hypot(a.x-nx,a.y-ny)>v.r+23)){
          const dx=nx-v.x,dy=ny-v.y;v.x=nx;v.y=ny;v.collider.x+=dx;v.collider.y+=dy;v.travel+=step;v.state='moving';
          if(v.engineClock<=0){this.sound('vehicle',.22,{sourceId:v.id,sourceX:v.x,sourceY:v.y,distanceMeters:distance(v,this.player)/4,pan:clamp((v.x-this.player.x)/700,-.7,.7)});v.engineClock=2.5;}
        }else v.state='covering';
      }else if(v.state==='moving')v.state='covering';
      const targets=v.side==='enemy'?[this.player,...this.squad]:w.enemies;
      const area={...w,obstacles:w.obstacles.filter(o=>o!==v.collider)};
      const target=targets.filter(a=>a.health>0&&distance(a,v)<650&&lineOfSight(area,v,a)&&Math.abs(angleDifference(Math.atan2(a.y-v.y,a.x-v.x),v.angle))<1.05).sort((a,b)=>distance(a,v)-distance(b,v))[0];
      if(!target||v.gunClock>0)continue;
      const aim=Math.atan2(target.y-v.y,target.x-v.x),muzzle={x:v.x+Math.cos(aim)*76,y:v.y+Math.sin(aim)*76};v.turretAngle=aim-v.angle;
      if(v.type==='tank'||v.type==='assault-gun'){
        const rng=w.rng,point={x:target.x+(rng()-.5)*130,y:target.y+(rng()-.5)*130};this.shells.push({...point,timer:.45+distance(v,target)/1100,radius:68,source:v.id});
        this.tracers.push({a:muzzle,b:point,life:.12,max:.12,enemy:v.side==='enemy'});this.sound('explosion',.34,{sourceId:v.id,sourceX:v.x,sourceY:v.y,pan:clamp((v.x-this.player.x)/700,-.7,.7)});v.flash=.12;v.gunClock=7.5+w.rng()*3;
      }else if(v.type==='halftrack'){
        if(v.gunReload>0)continue;
        if(v.gunAmmo<=0){v.gunReload=5;v.gunClock=.2;continue;}
        const actor={...muzzle,id:v.id,side:v.side||'ally',nation:v.nation,weapon:v.weapon,health:v.health,recoil:0,suppression:0,r:12};
        this.fire(actor,aim+(w.rng()-.5)*.09,v.side==='enemy'?8:18,v.side==='enemy'?'enemy':'ally');v.gunAmmo--;v.burstRemaining=(v.burstRemaining||5)-1;v.gunClock=v.burstRemaining?.13:2.3+w.rng();v.flash=.08;
      }
    }
  }
  extractionReadiness(task){
    if(!task||task.kind!=='extract')return{ready:true,remaining:[],wait:0};
    const remaining=[...this.evacuees.filter(a=>a.health>0&&distance(a,task)>140),...(this.world.civilians||[]).filter(a=>a.assisted&&a.health>0&&!a.evacuated)];
    const wait=Number.isFinite(this.mission.ceasefireAt)&&!this.ceasefire?Math.max(0,this.mission.ceasefireAt-this.time):0;
    return{ready:remaining.length===0&&wait===0,remaining,wait};
  }
  updateTasks(dt,input){if(this.fieldTest?.noObjectiveCompletion){this.updateFieldHelp(dt,input);return;}if(this.operation)this.operation.updateTasks(dt,input);else this.updateStandardTasks(dt,input);}
  updateFieldHelp(dt,input){
    this.interaction='';this.interactionProgress=0;
    if(this.coopTaskPass)return;
    const actor=this.squad.find(a=>a.health<=0&&distance(a,this.player)<56);
    if(!actor)return;this.interaction=`Help ${actor.name.toLowerCase()}`;
    if(input.interact){actor.reviveProgress+=dt;this.interactionProgress=actor.reviveProgress/2.4;if(actor.reviveProgress>=2.4){actor.health=60;actor.down=false;actor.reviveProgress=0;this.callbacks.onEvent(`${actor.name} is back on their feet.`);}}else actor.reviveProgress=Math.max(0,actor.reviveProgress-dt*.2);
  }
  updateStandardTasks(dt,input){
    const p=this.player,w=this.world,task=w.tasks[this.taskIndex];this.interaction='';this.interactionProgress=0;
    if(task&&distance(p,task)<66){
      const gathering=this.extractionReadiness(task);
      if(gathering.wait>0)this.interaction=`Hold the fallback position — Armistice in ${Math.ceil(gathering.wait)}s`;
      else if(gathering.remaining.length){
        const farthest=Math.max(...gathering.remaining.map(a=>distance(a,task)));
        this.interaction=`Wait for ${gathering.remaining.length} recovered ${gathering.remaining.length===1?'person':'people'} · ${Math.round(farthest/4)} m away`;
      }else{
        this.interaction=task.label;
        if(input.interact||task.kind==='reach'||task.kind==='hold'||task.automatic){
          task.progress=Math.min(task.duration,task.progress+dt);this.interactionProgress=task.progress/task.duration;
          if(task.progress>=task.duration)this.completeTask(task);
        }else task.progress=Math.max(0,task.progress-dt*.35);
      }
    }
    if(!this.interaction&&!this.coopTaskPass){
      const a=this.squad.find(a=>a.health<=0&&distance(a,p)<56);
      if(a){this.interaction=`Help ${a.name.toLowerCase()}`;if(input.interact){a.reviveProgress+=dt;this.interactionProgress=a.reviveProgress/2.4;if(a.reviveProgress>=2.4){a.health=60;a.down=false;a.reviveProgress=0;this.callbacks.onEvent(`${a.name} is back on their feet.`);}}else a.reviveProgress=Math.max(0,a.reviveProgress-dt*.2);}
    }
  }
  completeTask(task){
    if(this.networkView||task.done||!this.extractionReadiness(task).ready||(this.operation&&!this.operation.gate(task)))return false;
    const environment=completeBattlefieldTask(this.world,task,{actors:[this.player,...this.squad,...(this.world.friendlies||[]),...this.world.enemies,...this.world.civilians]});
    if(environment.changed)this.buildMap();
    if(environment.blast){this.addBlast(environment.blast);this.sound('bridge-collapse',.8);this.shake=Math.max(this.shake,7);}
    for(const message of environment.events||[])this.callbacks.onEvent(message);
    task.done=true;this.objectivesCompleted.push(task.label);this.taskIndex++;this.player.health=Math.min(100,this.player.health+18);this.player.reserve+=10;
    if(task.kind==='rescue'){this.stats.rescued++;this.evacuees.push({x:task.x,y:task.y,r:12,angle:0,step:0,path:[],pathAge:0,health:1,side:'evacuee'});}
    this.sound('complete',.6);this.callbacks.onEvent(`Completed: ${task.label}`);
    if(this.taskIndex>=this.world.tasks.length)this.finish(true,this.mission.completionText||(this.mission.mode==='escape'?'You reached the exit from this sector.':'You reached the end of this local action.'));else this.emitHud();
    return true;
  }
  updateEffects(dt){
    advanceCasualties(this.corpses,dt,{paused:this.paused});
    for(const s of this.world.smokes){s.life-=dt;s.age+=dt;}this.world.smokes=this.world.smokes.filter(s=>s.life>0);
    for(const shell of this.shells){shell.timer-=dt;if(shell.timer<=0&&!shell.done){shell.done=true;this.explode(shell);}}this.shells=this.shells.filter(s=>!s.done);
    for(const b of this.blasts)b.life-=dt;this.blasts=this.blasts.filter(b=>b.life>0);
    for(const t of this.tracers)t.life-=dt;this.tracers=this.tracers.filter(t=>t.life>0);
    for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;}this.particles=this.particles.filter(p=>p.life>0);
  }
  queueArtillery(point,{announce=true}={}){this.shells.push({...point,timer:3.2,radius:76});this.sound('artillery-incoming',.7);if(announce)this.callbacks.onEvent('Incoming artillery — take cover.');}
  addBlast(point){
    if(this.blasts.length>=BLAST_LIMITS.maxBlasts){const distant=this.blasts.findIndex(blast=>blast.distant);if(distant>=0)this.blasts.splice(distant,1);else if(point.distant)return;else this.blasts.shift();}
    const seed=Math.round(point.x*31+point.y*17+this.time*1000);this.blasts.push({...createBlast({...point,seed}),seed,radius:point.radius||76});
  }
  distantArtilleryImpact(point){
    this.addBlast({...point,distant:true});const d=distance(point,this.player);
    this.sound('distant-artillery',this.coop?.58:clamp(1-d/1500,.18,.58),{sourceX:point.x,sourceY:point.y,pan:clamp((point.x-this.player.x)/850,-.7,.7)});
    if(d<620)this.shake=Math.max(this.shake,1.5);
  }
  explode(shell){if(this.networkView)return false;const w=this.world,rng=w.rng;this.addBlast({...shell,distant:false});this.sound('explosion',this.coop?1:Math.max(.2,1-distance(shell,this.player)/900),{sourceX:shell.x,sourceY:shell.y,pan:clamp((shell.x-this.player.x)/720,-.7,.7)});if(distance(shell,this.player)<450)this.shake=Math.max(this.shake,8);
    const actors=[this.player,...this.squad,...(w.friendlies||[]),...w.enemies,...w.civilians];
    for(const a of actors){if(a.health<=0)continue;const d=distance(shell,a);if(d<shell.radius&&lineOfSight(w,shell,a)){const severity=1-d/shell.radius;a.health=Math.max(a.storyProtected?20:0,a.health-severity*((a===this.player||this.coop&&a.humanControlled)&&this.difficulty==='story'?40:a.side==='enemy'?150:80));a.hurt=.3;a.lastHit=this.time;if(a===this.player)this.lastHit=this.time;if(a.health<=0&&!a.down){a.down=true;this.recordCasualty(a,'blast',severity);}else if(a.side==='civilian'){a.wounded=a.health<35;a.status='fleeing';}}}
    const environmental=damageBattlefield(w,shell,{actors});if(environmental.changed){this.buildMap();for(const a of [...this.squad,...w.enemies]){a.path=[];a.pathAge=0;}this.sound(environmental.bridges.length?'bridge-collapse':'structure-collapse',.45);}
    for(const message of environmental.events)this.callbacks.onEvent(message);
    for(let i=0;i<8;i++){const angle=rng()*TAU,speed=35+rng()*90;this.particles.push({x:shell.x,y:shell.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:.4+rng()*.6,max:1,color:i<3?'#b6a27c':'#595344',r:2+rng()*3});}
  }
  finish(success,reason){if(this.finished)return;this.finished=true;this.active=false;this.emitHud();this.callbacks.onComplete({success,reason,...this.stats,seconds:Math.round(this.time),objectivesCompleted:[...this.objectivesCompleted]});}
  emitHud(){if(!this.player)return;const p=this.player,t=this.world.tasks[this.taskIndex];this.callbacks.onHud({controlledId:p.id,controlledName:p.name,roster:(this.roster||[]).map(a=>({id:a.id,name:a.name,health:Math.ceil(a.health),weapon:actorWeapon(a).shortLabel,ammo:a.ammo,active:a===p})),health:Math.ceil(p.health),ammo:p.ammo,reserve:p.reserve,reloading:p.reload>0,reloadProgress:p.reload>0?1-p.reload/this.weapon.reloadTime:0,objective:this.fieldTest?this.mission.title:t?.label||'Action complete',progress:this.fieldTest?'TEST':`${Math.min(this.taskIndex+1,this.world.tasks.length)} / ${this.world.tasks.length}`,squad:this.squad.map(a=>({name:a.name,health:Math.ceil(a.health),down:a.health<=0})),interaction:this.interaction||'',interactionProgress:this.interactionProgress||0,suppression:p.suppression,smokes:p.smokes,stance:p.crouch?'Crouched':p.sprinting&&p.moving?'Running':p.moving?'Moving':'Ready',squadMode:this.squadMode,ceasefire:this.ceasefire,enemyLabel:this.mission.enemyLabel||'Opposing combatants',escortsRemaining:this.extractionReadiness(t).remaining.length,distance:t?Math.round(distance(p,t)/4):0,commandAvailable:this.commandAvailable,fieldTest:this.mission.fieldTestId||null,weaponLabel:this.weapon.shortLabel,weaponAction:this.weapon.action,unlimitedReserve:!!this.fieldTest?.unlimitedReserve,cycling:this.weapon.action==='bolt'&&p.cooldown>0&&p.reload<=0,cycleProgress:p.cooldown>0?1-p.cooldown/this.weapon.interval:1,...this.operation?.hud(),...(this.fieldTest?.noObjectiveCompletion?{holdRemaining:null}: {})});}
  sightRadius(actor=this.player){return (this.mission?.weather==='snow'?480:this.year>=1939?620:520)+(actor?vantageAt(this.world,actor)?.sightBonus||0:0);}
  screenToWorld(x,y){return{x:(x-this.viewport.w/2)/this.camera.scale+this.camera.x,y:(y-this.viewport.h/2)/this.camera.scale+this.camera.y};}
  worldToScreen(p){return{x:(p.x-this.camera.x)*this.camera.scale+this.viewport.w/2,y:(p.y-this.camera.y)*this.camera.scale+this.viewport.h/2};}
  getSnapshot(){if(!this.world)return null;return{active:this.active,finished:this.finished,paused:this.paused,ceasefire:this.ceasefire,time:this.time,mission:this.mission.id,player:{...this.player},taskIndex:this.taskIndex,tasks:this.world.tasks.map(t=>({...t})),squad:this.squad.map(a=>({id:a.id,weapon:a.weapon,ammo:a.ammo,reserve:a.reserve,x:a.x,y:a.y,angle:a.angle,name:a.name,health:a.health})),evacuees:this.evacuees.map(a=>({x:a.x,y:a.y,health:a.health})),enemyLabel:this.mission.enemyLabel||'Opposing combatants',enemies:this.world.enemies.map(e=>({x:e.x,y:e.y,health:e.health,visible:e.health>0&&distance(e,this.player)<this.sightRadius()&&lineOfSight(this.world,this.player,e)})),stats:{...this.stats},weapon:{...this.weapon},fieldTest:this.mission.fieldTestId||null,casualties:{count:this.corpses.length,detached:this.corpses.reduce((n,b)=>n+b.detached.length,0)},camera:{...this.camera},commandAvailable:this.commandAvailable,operation:this.operation?{...this.operation.hud(),cooperativeSpawns:this.world.cooperativeSpawns}:null,friendlies:(this.world.friendlies||[]).map(a=>({x:a.x,y:a.y,id:a.id,name:a.name,health:a.health,angle:a.angle})),viewport:{...this.viewport},renderer:'Canvas 2D',buffer:{width:this.canvas.width,height:this.canvas.height}};}
  buildMap(){
    const w=this.world,c=this.mapCanvas=makeCanvas(w.width,w.height);if(!c)return;const g=c.getContext('2d'),p=w.palette,rng=seededRandom(`${this.mission.seed||this.mission.id}:paint`);
    g.fillStyle=p.ground;g.fillRect(0,0,w.width,w.height);
    // Paint the ground once. No per-frame texture allocation.
    for(let i=0;i<5400;i++){g.globalAlpha=.035+rng()*.07;g.fillStyle=rng()<.5?p.light:p.dark;const x=rng()*w.width,y=rng()*w.height;g.fillRect(x,y,2+rng()*24,1+rng()*3);}g.globalAlpha=1;
    // Authored WWI trenches have their own duckboards. Their assault route
    // crosses open ground; it must not inherit the old continuous boardwalk.
    if(!w.authored&&(!this.operation||w.terrain!=='trench')){
    const route=w.route;g.lineJoin='round';g.lineCap='round';g.strokeStyle=p.dark;g.lineWidth=w.terrain==='trench'?85:100;g.globalAlpha=.27;g.beginPath();route.forEach((a,i)=>i?g.lineTo(a.x,a.y):g.moveTo(a.x,a.y));g.stroke();g.globalAlpha=1;g.strokeStyle=p.mud;g.lineWidth=w.terrain==='trench'?65:82;g.stroke();
    if(w.terrain==='trench'){
      g.strokeStyle='#2b302b';g.lineWidth=43;g.stroke();
      for(let i=0;i<route.length-1;i++){const a=route[i],b=route[i+1],d=distance(a,b),ang=Math.atan2(b.y-a.y,b.x-a.x);for(let s=16;s<d;s+=17){const x=a.x+(b.x-a.x)*s/d,y=a.y+(b.y-a.y)*s/d;g.save();g.translate(x,y);g.rotate(ang);g.fillStyle=s%34?'#665c43':'#73674c';g.fillRect(-4,-21,6,42);g.fillStyle='#292e28';g.fillRect(-2,-18,1,36);g.restore();}}
    }else{g.globalAlpha=.22;g.strokeStyle=p.light;g.lineWidth=3;for(const offset of[-14,14]){g.beginPath();route.forEach((a,i)=>i?g.lineTo(a.x,a.y+offset):g.moveTo(a.x,a.y+offset));g.stroke();}g.globalAlpha=1;}
    }
    for(const d of w.decor){
      if(d.type<.16){g.save();g.translate(d.x,d.y);g.scale(1,.6);const gradient=g.createRadialGradient(0,0,1,0,0,d.r+8);gradient.addColorStop(0,'#252e2d');gradient.addColorStop(.5,p.dark);gradient.addColorStop(1,'transparent');g.fillStyle=gradient;g.beginPath();g.arc(0,0,d.r+8,0,TAU);g.fill();g.fillStyle=w.terrain==='winter'?'#8a9998':'#414f4b';g.globalAlpha=.65;g.beginPath();g.ellipse(0,1,d.r*.6,d.r*.35,0,0,TAU);g.fill();g.restore();}
      else if(d.type<.5){g.save();g.translate(d.x,d.y);g.rotate(d.a);g.strokeStyle=p.green;g.globalAlpha=.5;g.lineWidth=1.5;g.beginPath();for(let i=-2;i<=2;i++){g.moveTo(i*3,3);g.lineTo(i*5,-6-Math.abs(i)*2);}g.stroke();g.restore();}
      else if(d.type<.67){g.fillStyle=p.light;g.globalAlpha=.24;g.beginPath();g.ellipse(d.x,d.y,d.r*.23,d.r*.12,d.a,0,TAU);g.fill();g.globalAlpha=1;}
      else if(w.terrain==='ruins'&&d.type>.75){g.save();g.translate(d.x,d.y);g.rotate(d.a);g.fillStyle=d.type>.9?'#938b79':'#494d46';g.fillRect(-7,-3,15,6);g.fillStyle='#b5aa91';g.fillRect(-5,-3,10,1);g.restore();}
    }
    if(this.operation)paintWW1Map(g,w);
    paintBattlefieldGround(g,w);
    for(const o of w.obstacles)this.paintObstacle(g,o);
    // Frayed perimeter landmarks help communicate the edge without UI fences.
    g.strokeStyle=p.dark;g.lineWidth=3;g.globalAlpha=.5;g.strokeRect(18,18,w.width-36,w.height-36);g.globalAlpha=1;
  }
  paintObstacle(g,o){if(paintBattlefieldObstacle(g,this.world,o))return;const p=this.world.palette;if(paintStructure(g,o,p))return;g.save();g.translate(o.x,o.y);
    g.fillStyle='rgba(13,24,22,.28)';g.fillRect(8,11,o.w,o.h);
    if(o.type==='house'||o.type==='ruin'){
      g.fillStyle=p.wall;g.fillRect(0,0,o.w,o.h);g.fillStyle='#353a34';g.fillRect(3,5,o.w-6,o.h-9);
      if(!o.broken){g.fillStyle=p.roof;g.fillRect(4,4,o.w-8,o.h-12);g.fillStyle='rgba(230,217,182,.13)';g.fillRect(4,4,o.w-8,o.h/2-4);g.strokeStyle='rgba(28,32,29,.24)';g.lineWidth=2;for(let y=10;y<o.h-12;y+=10){g.beginPath();g.moveTo(5,y);g.lineTo(o.w-5,y);g.stroke();}g.strokeStyle='rgba(234,222,191,.3)';g.beginPath();g.moveTo(2,o.h/2);g.lineTo(o.w-2,o.h/2);g.stroke();g.fillStyle='#393b35';g.fillRect(o.w*.7,12,14,19);g.fillStyle=p.wall;g.fillRect(o.w*.7-2,9,14,13);}
      else{g.fillStyle=p.mud;g.fillRect(9,10,o.w-18,o.h-20);g.strokeStyle='#514d42';g.lineWidth=4;g.beginPath();g.moveTo(14,13);g.lineTo(o.w-18,o.h-20);g.moveTo(o.w-14,19);g.lineTo(25,o.h-12);g.stroke();g.fillStyle=p.wall;g.fillRect(0,0,o.w,10);g.fillRect(0,0,10,o.h);g.fillRect(o.w-12,o.h*.45,12,o.h*.55);g.fillStyle='#44483f';g.fillRect(4,22,11,17);g.fillStyle='#a59c81';for(let i=0;i<9;i++){g.save();g.translate((i*39+o.seed*20)%o.w,(i*23+8)%o.h);g.rotate(i*.7);g.fillRect(-8,-3,16,6);g.restore();}}
      g.fillStyle='#303a34';g.fillRect(o.w*.32,o.h-4,17,5);g.fillStyle='rgba(236,225,190,.15)';g.fillRect(o.w*.32,o.h-5,17,1);
    }else if(o.type==='wire'){
      g.strokeStyle='#817c66';g.lineWidth=1.4;for(let i=0;i<o.w;i+=15){g.beginPath();g.arc(i+7,o.h/2,11,0,TAU);g.stroke();g.beginPath();g.moveTo(i,-7);g.lineTo(i+5,o.h+8);g.stroke();}
    }else if(o.type==='timber'){
      g.fillStyle='#514933';g.fillRect(0,0,o.w,o.h);g.fillStyle='#8c7956';for(let y=0;y<o.h;y+=12)g.fillRect(2,y,o.w-4,8);
    }else if(o.type==='sandbag'||o.type==='parapet'){
      g.fillStyle='#373e32';g.fillRect(-3,0,o.w+6,o.h+4);for(let row=0;row<2;row++)for(let x=-6+row*7;x<o.w;x+=19){g.fillStyle=row?'#857c60':'#938769';g.beginPath();g.roundRect(x,2+row*10,18,10,4);g.fill();g.strokeStyle='#4c513f';g.lineWidth=1;g.stroke();g.strokeStyle='rgba(210,194,145,.27)';g.beginPath();g.moveTo(x+3,4+row*10);g.lineTo(x+13,4+row*10);g.stroke();}
    }else if(o.type==='tree'||o.type==='hedge'){
      g.fillStyle='#394b36';g.beginPath();g.ellipse(o.w/2+5,o.h/2+9,o.w*.6,o.h*.6,0,0,TAU);g.fill();const count=o.type==='hedge'?7:6;
      for(let i=0;i<count;i++){const x=o.type==='hedge'?o.w*(i+.5)/count:o.w/2+Math.cos(i*1.05)*o.w*.22,y=o.type==='hedge'?o.h/2+(i%2?3:-3):o.h/2+Math.sin(i*1.05)*o.h*.22;g.fillStyle=i%2?p.green:p.dark;g.beginPath();g.arc(x,y,o.type==='hedge'?o.h*.7:o.w*.37,0,TAU);g.fill();g.fillStyle=this.world.terrain==='winter'?'#cad0c4':'rgba(174,187,125,.14)';g.beginPath();g.ellipse(x-5,y-7,o.w*.14,o.h*.12,-.3,0,TAU);g.fill();}
    }else{g.fillStyle='#969984';g.beginPath();g.moveTo(0,o.h*.7);g.lineTo(o.w*.2,3);g.lineTo(o.w*.65,0);g.lineTo(o.w,o.h*.7);g.lineTo(o.w*.7,o.h);g.closePath();g.fill();g.fillStyle='rgba(32,43,36,.25)';g.beginPath();g.moveTo(o.w*.65,0);g.lineTo(o.w*.55,o.h);g.lineTo(o.w*.7,o.h);g.lineTo(o.w,o.h*.7);g.closePath();g.fill();}
    g.restore();
  }
  drawSoldier(g,a,{player=false,down=false,evacuee=false}={}){
    if(down){drawWoundedSoldier(g,a,{time:this.time,reducedMotion:!!this.settings.reducedMotion});return;}
    const profile=a===this.player?this.weapon:actorWeapon(a,this.year>=1939?WEAPON_PROFILES.kar98k:WEAPON_PROFILES.g98);
    drawLivingSoldier(g,a,{profile,time:this.time,year:this.year,player,civilian:evacuee||a.side==='civilian',reducedMotion:!!this.settings.reducedMotion,reducedFlashes:!!this.settings.reducedFlashes});
    if(a.name&&a.fieldInfantry&&!down&&distance(a,this.player)<220){g.save();g.font='600 11px system-ui, sans-serif';g.textAlign='center';g.fillStyle=a.role==='officer'?'#e0c58d':'#bdc5ad';g.fillText(a.name,a.x,a.y-29);g.restore();}
    if(a.hurt>0){g.strokeStyle='#dcc19a';g.lineWidth=2;g.beginPath();g.arc(a.x,a.y,16,0,TAU);g.stroke();}
  }
  drawTask(g,task){if(!task)return;const near=distance(this.player,task)<66,pulse=.75+Math.sin(this.time*3)*.12;
    g.save();g.translate(task.x,task.y);g.strokeStyle=near?'#e6d49a':`rgba(222,194,122,${pulse})`;g.lineWidth=2;g.setLineDash([7,5]);g.beginPath();g.arc(0,0,43,0,TAU);g.stroke();g.setLineDash([]);
    if(task.kind==='rescue'){this.drawSoldier(g,{x:0,y:0,angle:.4,side:'ally'},{down:true});g.fillStyle='#dfd8b5';g.fillRect(-12,-31,24,17);g.fillStyle='#657c68';g.fillRect(-7,-25,14,4);g.fillRect(-2,-30,4,14);}
    else if(['hold','orders','secure','rendezvous'].includes(task.kind)){g.strokeStyle='#ddc38b';g.lineWidth=3;g.beginPath();g.moveTo(-13,11);g.lineTo(-13,-17);g.lineTo(12,-12);g.lineTo(-13,-6);g.stroke();if(task.kind==='rendezvous'){g.fillStyle='#9cad91';g.beginPath();g.arc(10,9,5,0,TAU);g.arc(22,9,5,0,TAU);g.fill();}}
    else if(task.kind==='extract'){g.strokeStyle='#cfbd84';g.lineWidth=3;g.beginPath();g.moveTo(-12,-8);g.lineTo(0,-20);g.lineTo(12,-8);g.moveTo(0,-20);g.lineTo(0,15);g.stroke();}
    else{g.fillStyle='#343d34';g.fillRect(-14,-10,28,22);g.fillStyle='#7e8870';g.fillRect(-12,-10,24,18);g.strokeStyle='#bdb58d';g.lineWidth=2;g.strokeRect(-9,-7,10,8);g.fillStyle='#d0b97e';g.beginPath();g.arc(8,-3,2,0,TAU);g.fill();g.strokeStyle='#394337';g.beginPath();g.moveTo(8,-10);g.lineTo(12,-31);g.stroke();}
    if(near&&task.progress>0){g.strokeStyle='#f1dda2';g.lineWidth=5;g.beginPath();g.arc(0,0,47,-Math.PI/2,-Math.PI/2+TAU*task.progress/task.duration);g.stroke();}g.restore();
  }
  drawFog(g){this.visibility?.draw(g,this.fogCanvas,{camera:this.camera,viewport:this.viewport,density:this.settings.fogDensity});}
  drawDirection(g,task){if(this.operation?.commandAvailable&&this.taskIndex===2){const casualty=this.squad.find(a=>a.health<=0);if(casualty)task={...casualty,kind:'rescue'};}if(!task)return;const p=this.worldToScreen(task),{w,h}=this.viewport,m=this.viewLayout?.touch?20:48,safe=this.viewLayout?.touch?this.camera.safeRect:{left:0,top:0,right:w,bottom:h};const bounds={left:safe.left+m,right:safe.right-m,top:safe.top+28,bottom:safe.bottom-38};const inView=p.x>bounds.left&&p.x<bounds.right&&p.y>safe.top+72&&p.y<bounds.bottom;
    if(inView){g.save();g.font='600 12px system-ui, sans-serif';g.textAlign='center';g.fillStyle='rgba(17,29,26,.88)';const label=task.kind==='extract'?'EXTRACTION':task.kind==='rescue'?'WOUNDED':task.kind==='reach'?'ROUTE':task.kind==='hold'?'HOLD THE LINE':task.kind==='orders'?'NPC ORDERS':task.kind==='secure'?'TRENCH BAY':task.kind==='rendezvous'?'RENDEZVOUS':'FIELD TASK';const width=g.measureText(label).width+18;g.fillRect(p.x-width/2,p.y-64,width,23);g.fillStyle='#e2d2a0';g.fillText(label,p.x,p.y-48);g.restore();return;}
    const playerScreen=this.worldToScreen(this.player),origin={x:clamp(playerScreen.x,bounds.left,bounds.right),y:clamp(playerScreen.y,bounds.top,bounds.bottom)},dx=p.x-origin.x,dy=p.y-origin.y,ang=Math.atan2(dy,dx),tx=Math.abs(dx)<.001?Infinity:((dx>0?bounds.right:bounds.left)-origin.x)/dx,ty=Math.abs(dy)<.001?Infinity:((dy>0?bounds.bottom:bounds.top)-origin.y)/dy,limit=Math.min(tx,ty),t=Number.isFinite(limit)?Math.max(0,limit):0,x=origin.x+dx*t,y=origin.y+dy*t;
    g.save();g.translate(x,y);g.rotate(ang);g.fillStyle='#e7cf8e';g.strokeStyle='#27372f';g.lineWidth=4;g.beginPath();g.moveTo(13,0);g.lineTo(-7,-8);g.lineTo(-3,0);g.lineTo(-7,8);g.closePath();g.stroke();g.fill();g.restore();g.font='600 12px system-ui, sans-serif';g.textAlign='center';g.fillStyle='#eee2bf';g.strokeStyle='#27372f';g.lineWidth=3;const label=`${Math.round(distance(this.player,task)/4)} m`;g.strokeText(label,x,y+25);g.fillText(label,x,y+25);
  }
  drawFieldTestGuides(g){
    if(!this.world.testFixture)return;const kind=this.world.testFixture.kind;g.save();
    g.font=`600 ${11/this.camera.scale}px ui-monospace,monospace`;g.textAlign='center';g.fillStyle='#d7d0b9';
    if(kind==='movement-yard'||kind==='doorway-course'){
      g.strokeStyle='#d0c09a66';g.lineWidth=2;g.setLineDash([7,12]);g.beginPath();this.world.route.forEach((point,i)=>i?g.lineTo(point.x,point.y):g.moveTo(point.x,point.y));g.stroke();g.setLineDash([]);
      for(const [i,point] of this.world.testFixture.checkpoints.entries()){g.beginPath();g.arc(point.x,point.y,17,0,TAU);g.stroke();g.fillText(String(i+1),point.x,point.y+4);}
    }else if(kind==='range'){
      g.strokeStyle='#d7d0b9aa';g.lineWidth=2;g.beginPath();g.moveTo(this.world.spawn.x-60,this.world.spawn.y+20);g.lineTo(this.world.spawn.x+60,this.world.spawn.y+20);g.stroke();
      g.fillText('FIRING LINE',this.world.spawn.x,this.world.spawn.y+43);
      for(const [i,target] of this.world.testFixture.initialEnemies.entries())g.fillText(`0${i+1} · ${Math.round(distance(this.world.spawn,target)/4)} m`,target.x,target.y-34);
    }else if(kind==='casualties'){
      const labels=['RIFLE · A','RIFLE · B','RIFLE · C','BLAST','SEVERE BLAST','WOUNDED · INTACT'];
      (this.fieldTest.casualtySamples||[]).forEach((sample,i)=>g.fillText(labels[i]||'SAMPLE',sample.x,sample.y+(i<3?45:-45)));
    }
    g.restore();
  }
  render(){const g=this.ctx;if(!g)return;const{w:vw,h:vh,dpr}=this.viewport;g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#1a2523';g.fillRect(0,0,vw,vh);if(!this.world||!this.player)return;
    const w=this.world,p=this.player;this.updateCamera(0);const halfW=vw/(2*this.camera.scale),halfH=vh/(2*this.camera.scale);
    let sx=0,sy=0;if(!this.settings.reducedMotion&&!this.settings.reduceMotion&&this.shake>0){sx=Math.sin(this.time*83)*this.shake;sy=Math.cos(this.time*71)*this.shake*.6;}
    g.save();g.translate(vw/2+sx,vh/2+sy);g.scale(this.camera.scale,this.camera.scale);g.translate(-this.camera.x,-this.camera.y);if(this.mapCanvas)g.drawImage(this.mapCanvas,0,0);else{g.fillStyle=w.palette.ground;g.fillRect(0,0,w.width,w.height);}
    const blastOptions={reducedMotion:!!(this.settings.reducedMotion||this.settings.reduceMotion||this.settings.reducedFlashes),lowDetail:this.settings.graphicsQuality==='performance'||vw<750||vh<500};
    const visibleBlasts=this.blasts.filter(blast=>Math.abs(blast.x-this.camera.x)<halfW+300&&Math.abs(blast.y-this.camera.y)<halfH+300);
    for(const blast of visibleBlasts)drawBlastGround(g,blast,blastOptions);
    const casualtyOptions={detail:this.settings.casualtyDetail||'full',reducedMotion:!!this.settings.reducedMotion};
    const bodies=this.corpses.filter(c=>distance(c,p)<this.sightRadius()&&lineOfSight(w,p,c));
    for(const c of bodies)drawCasualtyGround(g,c,casualtyOptions);
    this.drawFieldTestGuides(g);
    for(const c of bodies)drawCasualtyBody(g,c,casualtyOptions);
    drawBattlefield(g,w,{time:this.time,player:p,drawActor:(actor,options)=>this.drawSoldier(g,actor,options),lowDetail:this.settings.graphicsQuality==='performance',visible:actor=>distance(actor,p)<this.sightRadius()+100&&lineOfSight(actor.collider?{...w,obstacles:w.obstacles.filter(o=>o!==actor.collider)}:w,p,actor)});
    // Incoming shells have no visible ground marker. Only the impact creates
    // a blast, debris and a mark on the terrain.
    if(!this.fieldTest?.noObjectiveCompletion)this.drawTask(g,w.tasks[this.taskIndex]);
    const actors=[...this.squad,...(w.friendlies||[]).filter(a=>distance(a,p)<this.sightRadius()+150&&lineOfSight(w,p,a)),...this.evacuees,p,...w.enemies.filter(e=>e.health>0&&distance(e,p)<this.sightRadius()&&lineOfSight(w,p,e))].sort((a,b)=>a.y-b.y);
    for(const a of actors){if(a===p)this.drawSoldier(g,a,{player:true,down:a.health<=0});else if(a.side==='evacuee')this.drawSoldier(g,a,{evacuee:true});else{this.drawSoldier(g,a,{down:a.health<=0});if(a.side==='enemy'&&a.alert>0){g.strokeStyle='#cb9b7b';g.lineWidth=1.5;g.beginPath();g.moveTo(a.x-4,a.y-22);g.lineTo(a.x,a.y-18);g.lineTo(a.x+4,a.y-22);g.stroke();}}}
    for(const t of this.tracers){g.globalAlpha=clamp(t.life/t.max,0,1);g.strokeStyle=t.enemy?'#bd9970':'#f5db9d';g.lineWidth=1.2;g.beginPath();g.moveTo(t.a.x,t.a.y);g.lineTo(t.b.x,t.b.y);g.stroke();}g.globalAlpha=1;
    for(const particle of this.particles){g.globalAlpha=clamp(particle.life/particle.max,0,1);g.fillStyle=particle.color;g.beginPath();g.arc(particle.x,particle.y,particle.r,0,TAU);g.fill();}g.globalAlpha=1;
    for(const blast of visibleBlasts)drawBlastAir(g,blast,blastOptions);
    for(const smoke of w.smokes){const radius=smoke.radius*Math.min(1,smoke.age/.6),alpha=Math.min(.7,smoke.life*.25);for(let i=0;i<9;i++){const a=i*TAU/9+this.time*.04,x=smoke.x+Math.cos(a)*radius*.4,y=smoke.y+Math.sin(a)*radius*.4;const gradient=g.createRadialGradient(x,y,0,x,y,radius*.72);gradient.addColorStop(0,`rgba(168,174,157,${alpha})`);gradient.addColorStop(1,'rgba(168,174,157,0)');g.fillStyle=gradient;g.beginPath();g.arc(x,y,radius*.72,0,TAU);g.fill();}}
    g.restore();this.drawFog(g);if(!this.fieldTest?.noObjectiveCompletion)this.drawDirection(g,w.tasks[this.taskIndex]);
    // Weather crosses the field, never obscuring controls or changing hit geometry.
    if(this.mission.weather==='rain'||this.mission.weather==='snow'){const snow=this.mission.weather==='snow',count=this.settings.graphicsQuality==='performance'?25:60;g.strokeStyle='rgba(201,217,208,.17)';g.fillStyle='rgba(236,239,225,.45)';g.lineWidth=1;for(let i=0;i<count;i++){const x=(i*173.21+this.time*(snow?12:55))%(vw+40)-20,y=(i*97.7+this.time*(snow?27:280))%(vh+40)-20;if(snow){g.beginPath();g.arc(x,y,1+(i%2),0,TAU);g.fill();}else{g.beginPath();g.moveTo(x,y);g.lineTo(x-5,y+13);g.stroke();}}}
    const vignette=g.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.25,vw/2,vh/2,Math.hypot(vw,vh)*.55);vignette.addColorStop(0,'rgba(9,17,16,0)');vignette.addColorStop(1,p.health<30?'rgba(88,39,29,.45)':'rgba(10,20,18,.35)');g.fillStyle=vignette;g.fillRect(0,0,vw,vh);
    if(p.hurt>0&&!this.settings.reducedFlashes&&!this.settings.reducedMotion&&!this.settings.reduceMotion){g.strokeStyle=`rgba(155,75,51,${p.hurt*2})`;g.lineWidth=14;g.strokeRect(0,0,vw,vh);}
    // The cursor and optional aim path share the projectile obstruction geometry.
    const ps=this.worldToScreen(p),aim=this.aimPoint?this.worldToScreen(this.aimPoint):{x:ps.x+Math.cos(p.angle)*90,y:ps.y+Math.sin(p.angle)*90};
    const color=({white:'#e4e9dd',amber:'#e2c17b',teal:'#8bc8bc'}[this.settings.aimColor]||'#e4e9dd'),size=this.settings.crosshairScale||1;
    if(this.settings.aimLine){const end={x:p.x+Math.cos(p.angle)*this.weapon.range,y:p.y+Math.sin(p.angle)*this.weapon.range};let t=1;for(const obstacle of w.obstacles){if(obstacle.blocksShots===false||obstacle.low&&!p.crouch)continue;const hit=segmentRectHit(p,end,obstacle);if(hit!==null)t=Math.min(t,hit);}const stop=this.worldToScreen({x:p.x+(end.x-p.x)*t,y:p.y+(end.y-p.y)*t});g.strokeStyle=color;g.globalAlpha=.25;g.lineWidth=1;g.setLineDash([4,8]);g.beginPath();g.moveTo(ps.x,ps.y);g.lineTo(stop.x,stop.y);g.stroke();g.setLineDash([]);g.globalAlpha=1;}
    g.strokeStyle=color;g.fillStyle=color;g.lineWidth=1;const ax=aim.x,ay=aim.y,style=this.settings.crosshairStyle||'cross';
    if(style==='dot'){g.beginPath();g.arc(ax,ay,2*size,0,TAU);g.fill();}
    else{g.beginPath();g.arc(ax,ay,5*size,0,TAU);if(style==='cross'){g.moveTo(ax-10*size,ay);g.lineTo(ax-7*size,ay);g.moveTo(ax+7*size,ay);g.lineTo(ax+10*size,ay);g.moveTo(ax,ay-10*size);g.lineTo(ax,ay-7*size);g.moveTo(ax,ay+7*size);g.lineTo(ax,ay+10*size);}g.stroke();}
    if(this.squadMode==='move'&&this.squadOrder){const point=this.worldToScreen(this.squadOrder);g.strokeStyle='#a8c1b0';g.lineWidth=1.4;g.setLineDash([4,5]);g.beginPath();g.arc(point.x,point.y,24,0,TAU);g.stroke();g.setLineDash([]);g.font='600 10px ui-monospace,monospace';g.textAlign='center';g.fillStyle='#c1d1bd';g.fillText('SQUAD',point.x,point.y-32);}

  }
}
