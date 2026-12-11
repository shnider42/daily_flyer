/* HOLLOW REACH — deterministic, dependency-free station simulation. */
import { isSightBlockingProp, getSightOccluders, canSeePoint, SIGHT } from './visibility.js?v=0.3.1';
export const MAP_BOUNDS = Object.freeze({x:0,y:0,w:3520,h:2240});
export const WEAPONS = Object.freeze([
  {name:'ARC CUTTER',short:'CUTTER',capacity:10,delay:.38,reload:1.65,damage:42,range:850},
  {name:'SCATTER RIVETER',short:'RIVETER',capacity:6,delay:.78,reload:2.25,damage:30,range:560}
]);
const TILE=40, TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const lerp=(a,b,t)=>a+(b-a)*t;
const rectContains=(r,x,y)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
const key=(x,y)=>`${x},${y}`;
const DIFFICULTY={story:{damage:.55,ammo:1.35,speed:.83},standard:{damage:1,ammo:1,speed:1},nightmare:{damage:1.4,ammo:.78,speed:1.12}};
const KIND={slasher:{hp:100,speed:88,damage:18,r:22,scale:1,limb:30},skitter:{hp:66,speed:165,damage:12,r:15,scale:.76,limb:22},spitter:{hp:88,speed:64,damage:14,r:21,scale:1,limb:26},brute:{hp:320,speed:62,damage:32,r:32,scale:1.45,limb:70}};
export const REMAINS_LIMITS=Object.freeze({decals:192,effects:120,settleSeconds:.7,poolSeconds:6});

export function getLimbPoints(e){
  const scale=KIND[e.type]?.scale||1;
  const a=Number.isFinite(e.a)?e.a:0,c=Math.cos(a),s=Math.sin(a);
  const lean=e.dead?0:Math.sin((e.gait||0)*9+(e.seed||0))*(e.move||0)*4;
  return [['armL',6+lean,-39],['armR',6-lean,39],['legL',-23-lean,-21],['legR',-23+lean,21]].map(([id,x,y])=>({id,x:e.x+(x*c-y*s)*scale,y:e.y+(x*s+y*c)*scale,r:(id.startsWith('arm')?14:13)*scale,hp:e.limbs?.[id]??0}));
}

function rayCircle(x,y,dx,dy,cx,cy,r,max){
  const ox=x-cx,oy=y-cy,b=ox*dx+oy*dy,c=ox*ox+oy*oy-r*r,d=b*b-c;
  if(d<0)return null;
  const n=-b-Math.sqrt(d),far=-b+Math.sqrt(d);
  const t=n>=0?n:far>=0?0:null;
  return t!==null&&t<=max?t:null;
}
function rayRect(x,y,dx,dy,r,max){
  let near=0,far=max;
  for(const [o,d,lo,hi]of[[x,dx,r.x,r.x+r.w],[y,dy,r.y,r.y+r.h]]){
    if(Math.abs(d)<1e-8){if(o<lo||o>hi)return null;continue;}
    let a=(lo-o)/d,b=(hi-o)/d;if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);if(near>far)return null;
  }
  return near<=max&&far>=0?near:null;
}
function circleRect(x,y,r,o){
  return (x-clamp(x,o.x,o.x+o.w))**2+(y-clamp(y,o.y,o.y+o.h))**2<r*r;
}

export class Game{
  constructor({difficulty='standard',saved=null}={}){
    this.difficulty=DIFFICULTY[difficulty]?difficulty:'standard';
    this.tuning=DIFFICULTY[this.difficulty];this.seed=221742;this.time=0;this.phase='playing';
    this.chapter='CHAPTER 01 / THE WAKE';this.progress=0;this.power=false;this.events=[];this.commsLog=[];
    this.enemies=[];this.props=[];this.pickups=[];this.effects=[];this.projectiles=[];this.decals=[];
    this.stats={kills:0,shots:0,severed:0,time:0};this.mapVisited=new Set();this.flags={};
    this.player={x:360,y:1660,a:0,hp:100,maxHp:100,stasis:100,maxStasis:100,stamina:100,maxStamina:100,
      weapon:0,ammo:[10,0],reserve:[30,0],medkits:2,reloading:0,flash:0,stomp:0,hit:0,move:0,rotate:false,
      heldProp:null,unlocked:[true,false],cooldown:0,stompCooldown:0,stasisCooldown:0,healCooldown:0,invulnerable:0};
    this._footstep=0;this._enemyId=0;this._pickupId=0;this._noticeTimers={};this._noise=0;this._noises=[];this._noiseId=0;this._ambienceTimer=8;
    this.pendingBreaches=[];this.blackout=0;this._perceivedDanger=0;this._recentHurt=0;this.combatFeedback=null;
    this.tramTimer=null;this._checkpoint=null;this._paths=new Map();this._buildStation();
    if(saved)this.load(saved);else{
      this._checkpoint=this.save();
      this.message('Mara? Your suit is transmitting. Auxiliary power is in the reactor. Keep moving.','ORA',7);
      this.message('Find the reactor console. The tram is your way off this station.','SUIT',6);
    }
  }
  random(){let n=this.seed|0;n^=n<<13;n^=n>>>17;n^=n<<5;this.seed=n>>>0;return this.seed/4294967296;}
  _buildStation(){
    this.rooms=[
      {id:'medbay',name:'DECONTAMINATION',x:120,y:1360,w:640,h:560,kind:'medical'},
      {id:'triage',name:'MEDICAL ATRIUM',x:1040,y:1240,w:680,h:680,kind:'medical'},
      {id:'service',name:'SERVICE WORKSHOP',x:160,y:560,w:600,h:600,kind:'workshop'},
      {id:'junction',name:'OBSERVATION',x:1040,y:640,w:680,h:400,kind:'observation'},
      {id:'reactor',name:'AUXILIARY REACTOR',x:960,y:80,w:840,h:400,kind:'reactor'},
      {id:'records',name:'ARCHIVE / QUARANTINE',x:2000,y:1240,w:640,h:680,kind:'archive'},
      {id:'cargo',name:'CARGO HOLD',x:2840,y:1200,w:560,h:720,kind:'cargo'},
      {id:'transit',name:'TRANSIT CONTROL',x:2000,y:560,w:840,h:480,kind:'transit'},
      {id:'tram',name:'EVACUATION TRAM',x:3040,y:520,w:360,h:560,kind:'tram'},
      {id:'relay',name:'SIGNAL RELAY',x:2000,y:80,w:640,h:280,kind:'relay'},
      {id:'coolant',name:'COOLANT WORKS',x:2880,y:80,w:520,h:280,kind:'reactor'}
    ];
    this.corridors=[
      {x:760,y:1560,w:280,h:160},{x:1280,y:1040,w:160,h:200},{x:760,y:800,w:280,h:160},
      {x:1280,y:480,w:160,h:160},{x:1720,y:1560,w:280,h:160},{x:2280,y:1040,w:160,h:200},
      {x:1720,y:800,w:280,h:160},{x:2640,y:1560,w:200,h:160},{x:2840,y:720,w:200,h:160},
      {x:2320,y:360,w:160,h:200},{x:2640,y:160,w:240,h:120}
    ];
    this.floors=[...this.rooms,...this.corridors];this._tiles=new Set();
    for(const r of this.floors)for(let x=Math.floor(r.x/TILE);x<(r.x+r.w)/TILE;x++)for(let y=Math.floor(r.y/TILE);y<(r.y+r.h)/TILE;y++)this._tiles.add(key(x,y));
    const edgesH=new Map(),edgesV=new Map();
    const add=(map,line,pos)=>{if(!map.has(line))map.set(line,[]);map.get(line).push(pos);};
    for(const k of this._tiles){const [x,y]=k.split(',').map(Number);if(!this._tiles.has(key(x,y-1)))add(edgesH,y*TILE,x*TILE);if(!this._tiles.has(key(x,y+1)))add(edgesH,(y+1)*TILE,x*TILE);if(!this._tiles.has(key(x-1,y)))add(edgesV,x*TILE,y*TILE);if(!this._tiles.has(key(x+1,y)))add(edgesV,(x+1)*TILE,y*TILE);}
    this.walls=[];
    for(const [horizontal,map]of[[true,edgesH],[false,edgesV]])for(const [line,positions]of map){
      positions.sort((a,b)=>a-b);let start=positions[0],end=start+TILE;
      const flush=()=>this.walls.push(horizontal?{x:start-7,y:line-7,w:end-start+14,h:14}:{x:line-7,y:start-7,w:14,h:end-start+14});
      for(let i=1;i<positions.length;i++){if(positions[i]===end)end+=TILE;else{flush();start=positions[i];end=start+TILE;}}flush();
    }
    this.doors=[
      {id:'medbay',x:884,y:1560,w:24,h:160,open:false,locked:false,label:'Medical airlock'},
      {id:'reactor',x:1280,y:520,w:160,h:22,open:false,locked:false,label:'Reactor access'},
      {id:'records',x:1868,y:1560,w:24,h:160,open:false,locked:true,label:'Archive seal · no power',requires:'power'},
      {id:'shortcut',x:1840,y:800,w:24,h:160,open:false,locked:true,label:'Transit lockdown',requires:'key'},
      {id:'transit',x:2280,y:1120,w:160,h:24,open:false,locked:true,label:'Transit access · key required',requires:'key'},
      {id:'tram',x:2920,y:720,w:24,h:160,open:false,locked:true,label:'Tram docking interlock',requires:'tram'},
      {id:'relay',x:2320,y:432,w:160,h:24,open:false,locked:true,label:'Signal relay · authorization required',requires:'key',expansion:2},
      {id:'coolant',x:2732,y:160,w:24,h:120,open:false,locked:false,label:'Coolant service hatch',expansion:2}
    ];
    this.terminals=[
      {id:'reactor',x:1660,y:250,kind:'power',label:'Restore auxiliary power',used:false},
      {id:'key',x:2480,y:1360,kind:'key',label:'Recover transit authorization',used:false},
      {id:'tram',x:2650,y:690,kind:'tram',label:'Call evacuation tram',used:false},
      {id:'escape',x:3230,y:790,kind:'escape',label:'Depart Lacuna station',used:false},
      {id:'armory',x:320,y:690,kind:'weapon',label:'Workshop weapon locker',used:false},
      {id:'upgrade',x:3220,y:1770,kind:'upgrade',label:'Install suit reinforcement',used:false},
      {id:'save',x:1230,y:1790,kind:'save',label:'Medical station / checkpoint',used:false},
      {id:'log-med',x:230,y:1800,kind:'log',label:'Read medical log',used:false,logId:'med'},
      {id:'log-obs',x:1550,y:720,kind:'log',label:'Read observation log',used:false,logId:'obs'},
      {id:'log-cargo',x:2920,y:1310,kind:'log',label:'Read cargo log',used:false,logId:'cargo'},
      {id:'coolant',x:3290,y:160,kind:'coolant',label:'Stabilize relay coolant',used:false,expansion:2},
      {id:'relay',x:2120,y:170,kind:'relay',label:'Transmit the crew distress archive',used:false,expansion:2},
      {id:'log-relay',x:2540,y:140,kind:'log',label:'Read communications log',used:false,logId:'relay',expansion:2},
      {id:'log-coolant',x:2970,y:120,kind:'log',label:'Read engineering log',used:false,logId:'coolant',expansion:2}
    ];
    this.logs=[
      {id:'med',title:'MEDICAL / PATIENT ZERO',text:'The bodies do not agree on when to stop moving. We severed the motor limbs. They slowed. Nothing else worked. Do not waste cells on the torso.',found:false},
      {id:'obs',title:'OBSERVATION / 03:41',text:'We brought the object aboard eight hours ago. The navigation system has been drawing the same circle ever since. Every time we switch it off, someone hears their own voice in the ventilation.',found:false},
      {id:'cargo',title:'CARGO / FINAL MANIFEST',text:'One container. No return address. Ninety-six kilograms when loaded; ninety-eight when we opened it. Do not take samples. Do not bring anyone back.',found:false},
      {id:'relay',title:'RELAY / THE ROLL CALL',text:'We stopped transmitting voices when the replies started arriving before the questions. Names are still safe. There are eighty-three names in this archive. Get them off the station. Let somebody know we were here.',found:false,expansion:2},
      {id:'coolant',title:'ENGINEERING / TWO CIRCUITS',text:'The relay shares its coolant circuit with the tram accelerator. Keep the blue return line running and both will work. The auxiliary capacitor is still in the service cabinet. Take it. I do not think I will be needing mine.',found:false,expansion:2}
    ];
    const prop=(id,kind,x,y,w,h,extra={})=>this.props.push({id,kind,x,y,w,h,hp:kind==='canister'?20:kind==='crate'?28:999,explosive:kind==='canister',removed:false,angle:0,solid:!['body','vent','pipe'].includes(kind),...extra});
    prop('bed0','bed',230,1480,60,112);prop('bed1','bed',445,1480,60,112);prop('bed2','bed',630,1820,62,112);
    prop('locker0','console',180,1690,46,90);prop('vent0','vent',680,1430,72,46);prop('body0','body',580,1670,70,36,{angle:-.5,pose:0,suit:'medical',seed:11});
    prop('triage0','bed',1140,1380,64,114);prop('triage1','bed',1560,1380,64,114);prop('triage2','bed',1570,1800,64,114);
    prop('triagecan','canister',1500,1600,28,28);prop('triagecrate','crate',1180,1690,54,54);prop('triagevent','vent',1670,1680,50,70);
    prop('service0','machinery',500,720,140,90);prop('service1','machinery',300,990,104,82);prop('servicecan','canister',620,980,30,30);prop('servicecrate','crate',670,640,48,48);
    prop('observation0','console',1130,720,100,42);prop('observation1','console',1550,960,150,48);prop('obscan','canister',1580,850,28,28);
    prop('reactor0','machinery',1210,250,160,170);prop('reactor1','machinery',1475,320,100,70);prop('reactorcan','canister',1060,380,30,30);prop('reactorvent','vent',1710,390,80,40);
    prop('record0','console',2110,1370,70,160);prop('record1','console',2230,1740,70,190);prop('record2','console',2520,1790,70,120);prop('recordcrate','crate',2350,1470,52,52);prop('recordcan','canister',2540,1590,28,28);
    prop('cargo0','crate',3000,1450,100,85);prop('cargo1','crate',3200,1440,90,90);prop('cargo2','crate',3070,1720,90,100);prop('cargocan','canister',3280,1640,28,28);prop('cargovent','vent',3320,1280,70,50);
    prop('transit0','bench',2170,670,160,40);prop('transit1','bench',2170,970,160,40);prop('transit2','console',2650,950,210,50);prop('transitcan0','canister',2550,820,28,28);prop('transitcan1','canister',2380,660,28,28);prop('transitvent','vent',2770,610,80,50);
    prop('tram0','bench',3310,625,50,120);prop('tram1','bench',3120,980,50,120);
    prop('obsvent-west','vent',1080,990,50,38,{expansion:2});prop('obsvent-east','vent',1680,950,36,60,{expansion:2});
    prop('recordvent','vent',2590,1500,36,64,{expansion:2});
    prop('transitvent-west','vent',2035,900,36,70,{expansion:2});prop('transitvent-south','vent',2790,1000,70,32,{expansion:2});
    prop('transitvent-north','vent',2070,585,70,32,{expansion:2});prop('transitvent-entry','vent',2400,1085,36,64,{expansion:2});
    prop('transitbulkhead','vent',2805,800,40,110,{expansion:2});
    prop('relaybank','console',2240,140,130,65,{expansion:2});prop('relaypartition','machinery',2500,280,130,64,{expansion:2});
    prop('relayvent','vent',2060,310,70,32,{expansion:2});prop('relaycan','canister',2550,230,28,28,{expansion:2});
    prop('coolantpump','machinery',3120,150,110,90,{expansion:2});prop('coolantreturn','machinery',3290,270,130,58,{expansion:2});
    prop('coolantvent','vent',3340,100,65,30,{expansion:2});prop('coolantcrate','crate',2980,290,48,48,{expansion:2});
    // Human-scale aftermath gives each compartment a history. These are
    // nonblocking, persistent props; sight and save rules match every other prop.
    for(const [id,x,y,angle,pose,suit]of[
      ['crew-atrium',1320,1790,.8,1,'medical'],['crew-workshop',385,855,2.6,2,'engineering'],
      ['crew-observation',1455,755,-.6,0,'security'],['crew-reactor',1690,330,1.4,1,'engineering'],
      ['crew-archive',2310,1540,2.9,2,'medical'],['crew-cargo',3290,1760,-1.1,0,'engineering'],
      ['crew-relay',2400,215,2.2,1,'security'],['crew-coolant',3200,310,.2,2,'engineering']
    ])prop(id,'body',x,y,72,42,{angle,pose,suit,seed:x*.013+y*.021,expansion:3});
    this.spawnPickup('ammo',625,1510,10);this.spawnPickup('stasis',670,1770,45);this.spawnPickup('medkit',1150,1810,1);
    this.spawnPickup('ammo',1580,1520,10);this.spawnPickup('ammo',630,1080,15);this.spawnPickup('stasis',260,1080,60);
    this.spawnPickup('ammo',1640,990,8);this.spawnPickup('ammo',1040,160,10);this.spawnPickup('medkit',1730,170,1);
    this.spawnPickup('ammo',2540,1300,12);this.spawnPickup('shells',2050,1810,6);this.spawnPickup('stasis',2580,1820,60);
    this.spawnPickup('ammo',3280,1280,20);this.spawnPickup('shells',3310,1810,8);this.spawnPickup('medkit',2910,1810,1);
    this.spawnPickup('ammo',2090,620,10);this.spawnPickup('stasis',2760,980,70);this.spawnPickup('shells',2730,610,6);
    this.spawnEnemy('slasher',1380,1560,{dormant:true,trigger:'first-door'});
    this.spawnEnemy('slasher',1460,1810,{dormant:true,trigger:'triage'});
    this.spawnEnemy('skitter',1320,1160,{dormant:true,trigger:'junction'});
    this.spawnEnemy('slasher',600,850,{dormant:true,trigger:'service'});
    this.spawnEnemy('spitter',360,1080,{dormant:true,trigger:'service'});
    this.spawnEnemy('slasher',1650,860,{dormant:true,trigger:'junction'});
    this.spawnEnemy('slasher',1550,160,{dormant:true,trigger:'reactor'});
    this.spawnEnemy('skitter',1120,410,{dormant:true,trigger:'reactor'});
    this.spawnEnemy('slasher',2230,1420,{dormant:true,trigger:'records'});
    this.spawnEnemy('spitter',2460,1790,{dormant:true,trigger:'records'});
    this.spawnEnemy('skitter',2320,1650,{dormant:true,trigger:'records'});
    this.spawnEnemy('slasher',3240,1550,{dormant:true,trigger:'cargo'});
    this.spawnEnemy('spitter',3020,1810,{dormant:true,trigger:'cargo'});
    this.spawnEnemy('skitter',2160,900,{dormant:true,trigger:'transit'});
    this.spawnEnemy('slasher',2600,880,{dormant:true,trigger:'transit'});
    this.spawnEnemy('slasher',2520,170,{dormant:true,trigger:'relay',expansion:2,id:'exp-relay-slasher'});
    this.spawnEnemy('spitter',3030,290,{dormant:true,trigger:'coolant',expansion:2,id:'exp-coolant-spitter'});
    this.spawnPickup('ammo',2040,260,10).id='exp-relay-ammo';this.pickups.at(-1).expansion=2;
    this.spawnPickup('stasis',3350,210,50).id='exp-coolant-stasis';this.pickups.at(-1).expansion=2;
    this.spawnPickup('medkit',2600,300,1).id='exp-relay-medkit';this.pickups.at(-1).expansion=2;
    this.decals.push({x:580,y:1670,kind:'blood',angle:0,scale:1.8},{x:1510,y:1500,kind:'blood',angle:.7,scale:1.4},{x:2110,y:1640,kind:'blood',angle:1,scale:2},{x:1180,y:850,kind:'scorch',angle:0,scale:1.8});
  }
  spawnEnemy(type,x,y,extra={}){
    const k=KIND[type]||KIND.slasher;
    const e={id:`e${++this._enemyId}`,type,x,y,a:this.random()*TAU,hp:k.hp,maxHp:k.hp,dead:false,
      limbs:{armL:k.limb,armR:k.limb,legL:k.limb,legR:k.limb},stasis:0,attack:0,hit:0,seed:this.random()*100,
      dormant:false,alert:false,path:[],pathTime:this.random(),move:0,gait:0,attackCooldown:1,lunge:0,
      awareness:'idle',lastKnown:null,memory:0,lastNoiseId:0,searchTime:0,heardSoundAt:-100,voiceCooldown:3,stepCooldown:.3,emerging:0,wounds:0,bleedCooldown:0,...extra};
    this.enemies.push(e);return e;
  }
  spawnPickup(kind,x,y,amount){
    const p={id:`p${++this._pickupId}`,kind,x,y,amount:kind==='ammo'||kind==='shells'?Math.max(1,Math.round(amount*this.tuning.ammo)):amount,collected:false};this.pickups.push(p);return p;
  }
  get acousticEnvironment(){return this.rooms.find(r=>rectContains(r,this.player.x,this.player.y))?.kind||'corridor';}
  surfaceAt(x,y){const kind=this.rooms.find(r=>rectContains(r,x,y))?.kind;return kind==='medical'?'rubber':kind==='reactor'||kind==='workshop'||!kind?'grate':'metal';}
  sound(name,x=this.player.x,y=this.player.y,options={}){this.events.push({type:'sound',name,x,y,environment:this.rooms.find(r=>rectContains(r,x,y))?.kind||'corridor',...options});}
  message(text,speaker='SUIT',duration=5,priority='normal'){this.events.push({type:'message',text,speaker,duration,priority});this.commsLog.push({text,speaker,time:this.time});if(this.commsLog.length>40)this.commsLog.shift();}
  notice(id,text,speaker='SUIT',cooldown=3){if((this._noticeTimers[id]||0)>this.time)return;this._noticeTimers[id]=this.time+cooldown;this.message(text,speaker);}
  feedback(text,tone='neutral',point=null){
    // A distant explosion is audible, but its hidden victims are not a hit
    // confirmation. All target-derived feedback requires current direct sight.
    if(point&&!canSeePoint(this,point.x,point.y))return false;
    this.combatFeedback={text,tone,remaining:1.5};return true;
  }
  effect(type,x,y,life=.5,extra={}){this.effects.push({type,x,y,life,maxLife:life,...extra});if(this.effects.length>REMAINS_LIMITS.effects)this.effects.splice(0,this.effects.length-REMAINS_LIMITS.effects);}
  addDecal(decal){
    this.decals.push(decal);
    // Decorative spatters are expendable. Keep detached parts through the
    // finite chapter rather than deleting them behind a recent-particle cap.
    while(this.decals.length>REMAINS_LIMITS.decals){let i=this.decals.findIndex(d=>d.kind!=='limb'&&!d.growFor);if(i<0)i=this.decals.findIndex(d=>d.kind!=='limb');this.decals.splice(Math.max(0,i),1);}
    return decal;
  }
  makeNoise(x,y,radius,kind='impact'){
    this._noises.push({id:++this._noiseId,x,y,radius,kind,life:1.1});
    if(this._noises.length>20)this._noises.shift();
  }
  _setTarget(e,x,y,seconds,awareness){
    if(!e.lastKnown||Math.hypot(e.lastKnown.x-x,e.lastKnown.y-y)>80)e.pathTime=0;
    e.lastKnown={x,y};e.memory=seconds;e.awareness=awareness;e.alert=true;e.searchTime=0;
  }
  get sideObjective(){
    if(this.flags.relay)return {title:'CREW RECORD TRANSMITTED',detail:'Eighty-three names reached the rescue network. Tram approach accelerated.',x:2120,y:170,complete:true};
    if(this.progress<2)return {title:'OPTIONAL · THE ROLL CALL',detail:'Recover transit authorization to reach the Signal Relay north of Transit Control.',x:2120,y:170,complete:false};
    if(!this.flags.coolant)return {title:'OPTIONAL · STABILIZE RELAY COOLANT',detail:'North of Transit, pass through Signal Relay to Coolant Works. Restore the circuit and recover a suit capacitor.',x:3290,y:160,complete:false};
    return {title:'OPTIONAL · TRANSMIT THE CREW RECORD',detail:'Return west to the Signal Relay console. Transmit the names and accelerate the evacuation tram.',x:2120,y:170,complete:false};
  }
  get objective(){
    if(this.phase==='complete')return {title:'YOU MADE IT OFF LACUNA',detail:'Chapter complete. The signal is still following you.',x:3230,y:790};
    if(this.progress===0)return {title:'RESTORE AUXILIARY POWER',detail:'Reach the reactor north of Observation. Interact with its console.',x:1660,y:250};
    if(this.progress===1)return {title:'RECOVER TRANSIT AUTHORIZATION',detail:'Find the authorization core in Archive / Quarantine.',x:2480,y:1360};
    if(this.progress===2)return {title:'CALL THE EVACUATION TRAM',detail:'Get to Transit Control. The archive key opens the lockdown.',x:2650,y:690};
    if(this.tramTimer>0)return {title:`TRAM ARRIVAL · ${Math.ceil(this.tramTimer)}s`,detail:'Stay alive. Use stasis, canisters and the space around you.',x:2650,y:690};
    return {title:'BOARD THE TRAM',detail:'The east airlock is open. Reach the tram console and depart.',x:3230,y:790};
  }
  get nearby(){
    if(this.phase!=='playing')return null;
    const p=this.player,occluders=getSightOccluders(this,p,SIGHT.near);
    const terminals=this.terminals.filter(t=>dist(t,p)<88&&canSeePoint(this,t.x,t.y,{occluders}));
    const t=terminals.sort((a,b)=>dist(a,p)-dist(b,p))[0];
    if(t){
      let text=t.label;
      if(t.id==='reactor'&&this.power)text='Auxiliary power restored';
      if(t.id==='key'&&t.used)text='Authorization recovered';
      if(t.id==='tram'&&this.tramTimer>0)text=`Tram inbound · ${Math.ceil(this.tramTimer)}s`;
      if(t.id==='tram'&&this.progress>=3&&this.tramTimer<=0)text='Tram docked · board through the east airlock';
      if(t.id==='armory'&&t.used)text='Weapon locker empty';if(t.id==='upgrade'&&t.used)text='Reinforcement installed';
      if(t.id==='coolant'&&t.used)text='Coolant circuit stabilized';
      if(t.id==='relay')text=t.used?'Crew archive transmitted':this.flags.coolant?'Transmit the crew distress archive':'Relay offline · stabilize coolant to the east';
      return {text,action:'interact',kind:'terminal',id:t.id};
    }
    const d=this.doors.filter(d=>{
      if(d.open||Math.hypot(p.x-(d.x+d.w/2),p.y-(d.y+d.h/2))>=145)return false;
      const x=clamp(p.x,d.x,d.x+d.w),y=clamp(p.y,d.y,d.y+d.h),length=Math.hypot(p.x-x,p.y-y)||1;
      return canSeePoint(this,x+(p.x-x)/length*.15,y+(p.y-y)/length*.15,{occluders});
    }).sort((a,b)=>dist(p,{x:a.x+a.w/2,y:a.y+a.h/2})-dist(p,{x:b.x+b.w/2,y:b.y+b.h/2}))[0];
    if(d)return {text:d.locked?d.label:`Open ${d.label.toLowerCase()}`,action:'interact',kind:'door',id:d.id,locked:d.locked};
    if(p.heldProp)return {text:'Launch held object',action:'kinesis',kind:'kinesis'};
    return null;
  }
  get danger(){return this._perceivedDanger;}
  _updatePerceivedDanger(dt){
    const occluders=getSightOccluders(this,this.player,SIGHT.range);let perceived=0;
    for(const e of this.enemies)if(!e.dead&&!e.dormant&&canSeePoint(this,e.x,e.y,{occluders}))perceived+=clamp(1-dist(e,this.player)/660,0,1)*(e.type==='brute'?1.2:.6);
    this._recentHurt=Math.max(0,this._recentHurt-dt);
    this._perceivedDanger=clamp(Math.max(perceived,this._recentHurt>0?.75:0,this._perceivedDanger*Math.exp(-dt*.28)),0,1);
  }
  isFloor(x,y){return this._tiles.has(key(Math.floor(x/TILE),Math.floor(y/TILE)));}
  canOccupy(x,y,r=17,{props=true,doors=true,ignore=null}={}){
    for(let i=0;i<8;i++){const a=i*TAU/8;if(!this.isFloor(x+Math.cos(a)*r,y+Math.sin(a)*r))return false;}
    for(const w of this.walls)if(circleRect(x,y,r,w))return false;
    if(doors)for(const d of this.doors)if(!d.open&&(doors!=='locked'||d.locked)&&circleRect(x,y,r,d))return false;
    if(props)for(const o of this.props)if(o!==ignore&&!o.removed&&!o.held&&o.solid&&circleRect(x,y,r,{x:o.x-o.w/2,y:o.y-o.h/2,w:o.w,h:o.h}))return false;
    return true;
  }
  _move(entity,dx,dy,r=17,opts={}){
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/8));
    for(let i=0;i<steps;i++){
      if(this.canOccupy(entity.x+dx/steps,entity.y,r,opts))entity.x+=dx/steps;
      if(this.canOccupy(entity.x,entity.y+dy/steps,r,opts))entity.y+=dy/steps;
    }
  }
  _blockRay(x,y,dx,dy,max,{props=true,ignore=null}={}){
    let hit=max,object=null;
    for(const r of [...this.walls,...this.doors.filter(d=>!d.open)]){const t=rayRect(x,y,dx,dy,r,hit);if(t!==null&&t<hit){hit=t;object=r;}}
    if(props)for(const p of this.props)if(p!==ignore&&!p.removed&&!p.held&&p.solid&&(props!=='vision'||isSightBlockingProp(p))){const t=rayRect(x,y,dx,dy,{x:p.x-p.w/2,y:p.y-p.h/2,w:p.w,h:p.h},hit);if(t!==null&&t<hit){hit=t;object=p;}}
    return {distance:hit,object};
  }
  lineOfSight(x1,y1,x2,y2,opts={}){
    const d=Math.hypot(x2-x1,y2-y1);if(d<1)return true;
    return this._blockRay(x1,y1,(x2-x1)/d,(y2-y1)/d,d,opts).distance>=d-.001;
  }
  _path(sx,sy,tx,ty,r=18,{doors=true}={}){
    const start={x:Math.floor(sx/TILE),y:Math.floor(sy/TILE)},goal={x:Math.floor(tx/TILE),y:Math.floor(ty/TILE)};
    const open=[{...start,g:0,f:0}],seen=new Map([[key(start.x,start.y),0]]),parents=new Map();let found=null,loops=0;
    while(open.length&&loops++<1900){
      let index=0;for(let i=1;i<open.length;i++)if(open[i].f<open[index].f)index=i;
      const c=open.splice(index,1)[0];if(c.x===goal.x&&c.y===goal.y){found=c;break;}
      for(const [dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
        const x=c.x+dx,y=c.y+dy,k=key(x,y),g=c.g+1;
        if(!this._tiles.has(k)||((seen.get(k)??Infinity)<=g)||!this.canOccupy(x*TILE+20,y*TILE+20,Math.min(r,18),{doors}))continue;
        seen.set(k,g);parents.set(k,c);open.push({x,y,g,f:g+Math.abs(x-goal.x)+Math.abs(y-goal.y)});
      }
    }
    if(!found)return [];
    const path=[];let c=found;while(c&&(c.x!==start.x||c.y!==start.y)){path.push({x:c.x*TILE+20,y:c.y*TILE+20});c=parents.get(key(c.x,c.y));}return path.reverse();
  }
  navigationPath(){return this._path(this.player.x,this.player.y,this.objective.x,this.objective.y,17,{doors:'locked'});}
  update(dt,input={}){
    dt=clamp(Number(dt)||0,0,.05);if(this.phase!=='playing'||dt===0)return;
    this.time+=dt;this.stats.time=this.time;const p=this.player;
    if(this.combatFeedback&&(this.combatFeedback.remaining-=dt)<=0)this.combatFeedback=null;
    for(const k of ['flash','stomp','hit','cooldown','stompCooldown','stasisCooldown','healCooldown','invulnerable'])p[k]=Math.max(0,(p[k]||0)-dt);
    if(Number.isFinite(input.aimAngle))p.a=input.aimAngle;
    this._noise=Math.max(0,this._noise-dt);
    this._noises=this._noises.filter(n=>(n.life-=dt)>0);
    if(this.blackout>0){this.blackout=Math.max(0,this.blackout-dt);if(this.blackout===0)this.sound('power_restore');}
    if(p.reloading>0){p.reloading=Math.max(0,p.reloading-dt);if(p.reloading===0){const w=p.weapon,n=Math.min(WEAPONS[w].capacity-p.ammo[w],p.reserve[w]);p.ammo[w]+=n;p.reserve[w]-=n;this.sound('reload_latch',p.x,p.y,{weapon:w,bus:'suit'});}}
    const acts=input.actions instanceof Set?input.actions:new Set(input.actions||[]);
    for(const action of acts)this.action(action);
    let mx=Number(input.moveX)||0,my=Number(input.moveY)||0,m=Math.hypot(mx,my);if(m>1){mx/=m;my/=m;}
    const moving=m>.08,sprinting=moving&&input.sprint&&p.stamina>2&&!input.fire&&!p.heldProp;
    const speed=(sprinting?220:143)*(p.reloading>0?.77:1)*(input.fire?.83:1);
    this._move(p,mx*speed*dt,my*speed*dt,17);p.move=moving?Math.min(m,1)*(sprinting?1.5:1):0;
    p.stamina=clamp(p.stamina+(sprinting?-22:25)*dt,0,p.maxStamina);p.stasis=clamp(p.stasis+(p.stasisCooldown>0?0:2.2)*dt,0,p.maxStasis);
    if(moving){this._footstep-=dt;if(this._footstep<=0){this.sound('footstep',p.x,p.y,{material:this.surfaceAt(p.x,p.y),intensity:sprinting?1:.72});this.makeNoise(p.x,p.y,sprinting?300:85,sprinting?'sprint':'step');this._footstep=sprinting?.24:.38;}}
    if(input.fire)this.fire();
    if(p.heldProp){const o=p.heldProp,tx=p.x+Math.cos(p.a)*65,ty=p.y+Math.sin(p.a)*65;o.x=lerp(o.x,tx,Math.min(1,dt*18));o.y=lerp(o.y,ty,Math.min(1,dt*18));o.angle=(o.angle||0)+dt*1.6;}
    this._collect();this._triggers();this._updateBreaches(dt);this._updateEnemies(dt);this._updateProjectiles(dt);this._updateRemains(dt);this._updateTram(dt);this._updatePerceivedDanger(dt);
    for(const e of this.effects)e.life-=dt;this.effects=this.effects.filter(e=>e.life>0);
    if(this.decals.length>REMAINS_LIMITS.decals)this.decals.splice(0,this.decals.length-REMAINS_LIMITS.decals);
    this._ambienceTimer-=dt;if(this._ambienceTimer<=0){this._ambienceTimer=10+this.random()*12;const a=this.random()*TAU;this.sound('vent',p.x+Math.cos(a)*400,p.y+Math.sin(a)*400);}
    if(p.hp<=0){p.hp=0;this.phase='dead';this.dropHeld();this.sound('death');this.events.push({type:'death'});}
  }
  action(action){
    if(this.phase!=='playing')return;
    if(action==='reload')this.reload();else if(action==='stomp')this.stomp();else if(action==='stasis')this.stasis();
    else if(action==='kinesis')this.kinesis();else if(action==='interact')this.interact();else if(action==='heal')this.heal();
    else if(action==='rotate'){this.player.rotate=!this.player.rotate;this.sound('rotate');this.notice('rotate',this.player.rotate?'Cutter: precision alignment. Aim directly at a limb.':'Cutter: wide alignment. Catch limbs across the beam.', 'SUIT',.2);}
    else if(action==='weapon1'||action==='weapon2')this.switchWeapon(action==='weapon1'?0:1);
  }
  switchWeapon(w){
    const p=this.player;if(!p.unlocked[w]){this.notice('locked','A second weapon is stored in the Service Workshop, west of Observation.');return;}
    p.weapon=w;p.reloading=0;p.cooldown=.2;this.sound('rotate');
  }
  reload(){
    const p=this.player,w=p.weapon;if(p.reloading>0||p.ammo[w]>=WEAPONS[w].capacity)return;
    if(p.reserve[w]<=0){this.notice('noammo','No reserve ammunition. Look for cell packs or use stasis and stomp.');return;}
    p.reloading=WEAPONS[w].reload;this.sound('reload',p.x,p.y,{weapon:w,bus:'suit'});
  }
  fire(){
    const p=this.player,w=WEAPONS[p.weapon];if(p.cooldown>0||p.reloading>0||p.stomp>0)return;
    if(p.heldProp){this.kinesis();return;}
    if(p.ammo[p.weapon]<=0){p.cooldown=.38;this.sound('empty');if(p.reserve[p.weapon]>0)this.reload();else this.notice('noammo','Weapon empty. Use a canister, stomp, or find ammunition.');return;}
    p.ammo[p.weapon]--;p.cooldown=w.delay;p.flash=.09;this.stats.shots++;this._noise=3;this.makeNoise(p.x,p.y,p.weapon===1?850:720,'shot');
    this.sound(p.weapon===0?'cutter':'scatter');
    this.effect('muzzle',p.x+Math.cos(p.a)*34,p.y+Math.sin(p.a)*34,.09,{a:p.a,color:p.weapon===0?'#98f7ff':'#ffd18b',radius:30});
    const hits=new Map(),rays=p.weapon===1?7:p.rotate?1:3;
    for(let i=0;i<rays;i++){
      const spread=p.weapon===1?(i-3)*.062+(this.random()-.5)*.025:0;
      const a=p.a+spread,dx=Math.cos(a),dy=Math.sin(a),side=p.weapon===0&&!p.rotate?(i-1)*12:0;
      const ox=p.x+dx*25-dy*side,oy=p.y+dy*25+dx*side;
      let range=w.range,hitEnemy=null,hitPart=null;
      const block=this._blockRay(ox,oy,dx,dy,range);range=block.distance;
      for(const e of this.enemies){
        if(e.dead||e.dormant)continue;
        for(const l of getLimbPoints(e)){if(l.hp<=0)continue;const t=rayCircle(ox,oy,dx,dy,l.x,l.y,l.r+2,range);if(t!==null&&t<range){range=t;hitEnemy=e;hitPart=l.id;}}
        const t=rayCircle(ox,oy,dx,dy,e.x,e.y,KIND[e.type].r*.73,range);if(t!==null&&t<range){range=t;hitEnemy=e;hitPart='body';}
      }
      const ex=ox+dx*range,ey=oy+dy*range;
      this.projectiles.push({kind:'beam',x:ex,y:ey,px:ox,py:oy,life:p.weapon===0?.11:.07,maxLife:.11,color:p.weapon===0?'#b7f7ff':'#ffd796'});
      if(hitEnemy){
        const id=`${hitEnemy.id}:${hitPart}`;const old=hits.get(id);
        if(!old)hits.set(id,{enemy:hitEnemy,part:hitPart,damage:w.damage*(p.weapon===0&&p.rotate?1.4:1),x:ex,y:ey});
        else if(p.weapon===1&&hitPart!=='body')old.damage+=w.damage*.35;
      }else if(block.object){
        this.effect('spark',ex,ey,.25,{a:a+Math.PI,color:'#fdcb8d',radius:14});
        this.sound('impact',ex,ey,{material:block.object.kind==='crate'?'composite':block.object.kind==='bed'?'rubber':'metal',intensity:p.weapon===1?1:.7});
        if(block.object.hp!==undefined)this.damageProp(block.object,w.damage);
      }
    }
    // One discharge cannot multiply torso damage through several adjacent cutter rails.
    for(const h of hits.values())this.damageEnemy(h.enemy,h.damage,h.part,{x:h.x,y:h.y,source:'shot'});
  }
  damageEnemy(e,amount,part='body',impact={}){
    if(e.dead)return;let damage=amount*.34;e.hit=.16;e.alert=true;e.dormant=false;
    e.wounds=Math.min(8,(e.wounds||0)+1);
    const impactAngle=Math.atan2(e.y-this.player.y,e.x-this.player.x);
    e.lastImpact={a:impactAngle,force:impact.source==='explosion'?118:impact.source==='kinetic'?94:impact.source==='stomp'?50:65,source:impact.source||'shot',part};
    this._setTarget(e,impact.source==='explosion'?(impact.x??e.x):this.player.x,impact.source==='explosion'?(impact.y??e.y):this.player.y,6,'investigate');
    if(part!=='body'&&e.limbs[part]>0){
      e.limbs[part]=Math.max(0,e.limbs[part]-amount);damage=amount*.35;
      if(e.limbs[part]===0){
        damage+=38;this.stats.severed++;
        const limb=getLimbPoints(e).find(l=>l.id===part);
        this.effect('sever',limb?.x??e.x,limb?.y??e.y,.65,{a:e.a,color:'#bb5351',radius:24,part});
        const angle=impactAngle+(part.endsWith('L')?-.65:.65);
        this.addDecal({kind:'limb',x:limb?.x??e.x,y:limb?.y??e.y,angle:e.a+(part.endsWith('L')?-.4:.4),scale:KIND[e.type].scale,part,age:0,settled:false,vx:Math.cos(angle)*83,vy:Math.sin(angle)*83,spin:part.endsWith('L')?-3:3});
        this.sound('sever',e.x,e.y);
        const confirmed=this.feedback(part.startsWith('leg')?'LEG SEVERED · MOVEMENT SLOWED':'ARM SEVERED · ATTACK WEAKENED','success',{x:limb?.x??e.x,y:limb?.y??e.y});
        if(part.startsWith('leg'))e.lunge=0;
        if(this.stats.severed===1&&confirmed)this.message('That worked. Cut the legs to slow them. Arms stop the reach.','ORA');
      }
    }else if(part!=='body'){damage=amount*.15;}
    if(impact.source==='stomp'||impact.source==='explosion'||impact.source==='kinetic')damage=amount;
    e.hp-=damage;this.effect('hit',impact.x??e.x,impact.y??e.y,.25,{a:impactAngle,color:'#b94443',radius:18});this.sound('hit',e.x,e.y,{material:'flesh'});
    if(part==='body'&&impact.source==='shot')this.feedback('TORSO HIT · AIM FOR LIMBS','warning',{x:impact.x??e.x,y:impact.y??e.y});
    if(e.wounds%2===0)this.addDecal({kind:'blood',x:e.x-Math.cos(impactAngle)*6,y:e.y-Math.sin(impactAngle)*6,angle:impactAngle,scale:.4+(e.seed%3)*.09});
    if(e.hp<=0||(e.type!=='brute'&&Object.values(e.limbs).filter(v=>v<=0).length>=3))this.killEnemy(e);
    return damage;
  }
  killEnemy(e){
    if(e.dead)return;e.dead=true;e.hp=0;e.move=0;e.attack=0;e.path=[];this.stats.kills++;
    const impact=e.lastImpact||{a:e.a,force:35,source:'damage'};
    e.remains={age:0,pose:Math.floor(e.seed||0)%3,crush:0,fall:(e.seed||0)%2<1?-1:1,settled:false,vx:Math.cos(impact.a)*impact.force,vy:Math.sin(impact.a)*impact.force,spin:Math.sin(e.seed||0)*1.3,source:impact.source};
    this.addDecal({kind:'blood',x:e.x,y:e.y,angle:e.a,scale:e.type==='brute'?2.3:1.25,age:0,growFor:REMAINS_LIMITS.poolSeconds});
    this.effect('spray',e.x,e.y,.55,{a:e.a,color:'#943f40',radius:35});
    this.sound('creature_death',e.x,e.y,{intensity:e.type==='brute'?1:.7});
    const confirmed=this.feedback('HOSTILE DOWN','success',e);
    if(!e.dropped){e.dropped=true;this.spawnPickup('ammo',e.x+12,e.y+12,e.type==='brute'?14:e.type==='skitter'?2:4);}
    if(e.type==='brute'&&confirmed)this.message('It is down. Tram doors are on the east side. Go.','ORA',6);
  }
  damageProp(o,amount){
    if(o.removed||o.hp>=999)return;o.hp-=amount;
    if(o.hp<=0){o.removed=true;o.held=false;if(this.player.heldProp===o)this.player.heldProp=null;
      if(o.explosive)this.explode(o.x,o.y,165,128);
      else{this.effect('spark',o.x,o.y,.5,{radius:35,color:'#b2c3c9'});this.spawnPickup('ammo',o.x,o.y,6);this.sound('crate_break',o.x,o.y,{material:'composite'});}
    }
  }
  explode(x,y,radius=165,damage=120){
    this.effect('explosion',x,y,.8,{radius,color:'#ffad63'});this.sound('explosion',x,y);this._noise=4;this.makeNoise(x,y,1000,'explosion');
    this.addDecal({kind:'scorch',x,y,angle:this.random()*TAU,scale:2});
    for(const e of this.enemies){const d=Math.hypot(e.x-x,e.y-y);if(e.dead||d>radius||!this.lineOfSight(x,y,e.x,e.y,{props:false}))continue;e.dormant=false;
      const n=damage*(1-d/radius*.55);for(const l of ['legL','armR'])if(e.limbs[l]>0)this.damageEnemy(e,n*.6,l,{source:'explosion',x:e.x,y:e.y});}
    const pd=Math.hypot(this.player.x-x,this.player.y-y);if(pd<radius*.8&&this.lineOfSight(x,y,this.player.x,this.player.y,{props:false}))this.hurt(34*(1-pd/radius),x,y);
    for(const o of this.props)if(!o.removed&&o.hp<999&&Math.hypot(o.x-x,o.y-y)<radius*.7&&this.lineOfSight(x,y,o.x,o.y,{props:false}))this.damageProp(o,80);
  }
  stomp(){
    const p=this.player;if(p.stompCooldown>0||p.reloading>0)return;
    p.stomp=.32;p.stompCooldown=.85;this.sound('stomp',p.x,p.y,{material:this.surfaceAt(p.x,p.y)});this.makeNoise(p.x,p.y,360,'stomp');this.effect('stomp',p.x,p.y,.38,{radius:92,color:'#c5d9dc'});
    let hit=false;
    for(const e of this.enemies){if(e.dead||e.dormant||dist(e,p)>95||!this.lineOfSight(p.x,p.y,e.x,e.y,{props:false}))continue;
      const legs=(e.limbs.legL>0?1:0)+(e.limbs.legR>0?1:0),damage=legs===0?85:legs===1?58:26;
      this.damageEnemy(e,damage,'body',{source:'stomp'});e.attackCooldown=Math.max(e.attackCooldown,.7);const d=dist(e,p)||1;this._move(e,(e.x-p.x)/d*24,(e.y-p.y)/d*24,KIND[e.type].r);hit=true;
    }
    for(const o of this.props)if(!o.removed&&o.kind==='crate'&&dist(o,p)<95&&this.lineOfSight(p.x,p.y,o.x,o.y,{props:'vision'}))this.damageProp(o,35);
    for(const e of this.enemies)if(e.dead&&dist(e,p)<90&&this.lineOfSight(p.x,p.y,e.x,e.y,{props:'vision'})){
      if(!e.remains)e.remains={age:1,settled:true,pose:Math.floor(e.seed||0)%3,crush:0};
      if((e.remains.crush||0)>=2)continue;
      e.remains.crush++;this.sound('body_crush',e.x,e.y,{material:'flesh'});this.effect('spray',e.x,e.y,.4,{a:p.a,radius:25,color:'#8b393c'});
      this.addDecal({kind:'blood',x:e.x,y:e.y,angle:p.a,scale:1.25+e.remains.crush*.25});hit=true;
    }
    if(!hit&&this.stats.kills===0)this.notice('stomphint','Stomp is strongest against a fallen or slowed creature.', 'SUIT',12);
  }
  stasis(){
    const p=this.player;if(p.stasisCooldown>.8)return;if(p.stasis<34){this.notice('nostasis','Stasis is recharging. Find a blue charge pack.');this.feedback('STASIS RECHARGING','warning');this.sound('empty');return;}
    p.stasis-=34;p.stasisCooldown=1.2;this.sound('stasis');
    let target=null,best=Infinity;
    for(const e of this.enemies){if(e.dead||e.dormant)continue;const d=dist(e,p),a=Math.atan2(e.y-p.y,e.x-p.x);const delta=Math.abs(Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a)));
      if(d<560&&delta<.34&&this.lineOfSight(p.x,p.y,e.x,e.y)&&d<best){best=d;target=e;}}
    const beam=this._blockRay(p.x,p.y,Math.cos(p.a),Math.sin(p.a),230);
    const reach=Math.max(0,beam.distance-3);
    const x=target?.x??p.x+Math.cos(p.a)*reach,y=target?.y??p.y+Math.sin(p.a)*reach;
    this.effect('stasis',x,y,.8,{radius:120,color:'#76d7ff'});
    this.projectiles.push({kind:'beam',x,y,px:p.x,py:p.y,life:.22,maxLife:.22,color:'#71d6ff'});
    let count=0;for(const e of this.enemies)if(!e.dead&&!e.dormant&&Math.hypot(e.x-x,e.y-y)<125&&this.lineOfSight(x,y,e.x,e.y,{props:false})){e.stasis=e.type==='brute'?4:5.5;e.alert=true;count++;}
    if(target)this.feedback('STASIS FIELD · TARGET SLOWED','success',target);
    if(count===0)this.notice('stasis-aim','Aim stasis at a creature. It briefly slows everything nearby.', 'SUIT',8);
  }
  kinesis(){
    const p=this.player;
    if(p.heldProp){const o=p.heldProp;p.heldProp=null;o.held=false;o.removed=true;
      this.projectiles.push({kind:'kinetic',x:o.x,y:o.y,px:o.x,py:o.y,vx:Math.cos(p.a)*760,vy:Math.sin(p.a)*760,life:1.5,maxLife:1.5,propKind:o.kind,explosive:o.explosive,sourceId:o.id,radius:15,color:'#a6f3ea'});this.sound('throw');return;}
    let object=null,best=Infinity;
    for(const o of this.props){if(o.removed||!['canister','crate'].includes(o.kind))continue;const d=dist(o,p),a=Math.atan2(o.y-p.y,o.x-p.x),delta=Math.abs(Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a)));
      if(d<290&&delta<.48&&d<best&&this.lineOfSight(p.x,p.y,o.x,o.y,{props:'vision'})){best=d;object=o;}}
    if(!object){this.notice('no-kinesis','Aim at a red canister or a loose crate, then use kinesis.','SUIT',4);return;}
    p.heldProp=object;object.held=true;this.sound('kinesis');this.effect('kinetic',object.x,object.y,.5,{radius:35,color:'#8ff0e4'});
    this.notice('kinesis-tutorial','Object secured. Use kinesis again or fire to launch it.','SUIT',12);
  }
  dropHeld(){const p=this.player;if(p.heldProp){const o=p.heldProp;o.held=false;if(!this.canOccupy(o.x,o.y,18,{ignore:o})){o.x=p.x;o.y=p.y;}p.heldProp=null;}}
  heal(){
    const p=this.player;if(p.hp>=p.maxHp||p.healCooldown>0)return;
    if(p.medkits<1){this.notice('no-med','No medical packs. Search the medical atrium.');return;}
    p.medkits--;p.hp=Math.min(p.maxHp,p.hp+55);p.healCooldown=.7;this.sound('heal');this.effect('heal',p.x,p.y,.8,{radius:50,color:'#9af4cf'});
  }
  hurt(amount,x,y){
    const p=this.player;if(p.invulnerable>0||this.phase!=='playing')return;
    p.hp=Math.max(0,p.hp-amount*this.tuning.damage);p.hit=.45;p.invulnerable=.38;this._recentHurt=3;this.sound('hurt');
    this.effect('hit',p.x,p.y,.3,{radius:28,color:'#ed7269'});
    if(p.hp<35)this.notice('critical',p.medkits>0?'Suit integrity critical. Use a medical pack.':'Suit integrity critical. Keep your distance.','SUIT',12);
  }
  _collect(){
    const p=this.player;
    for(const o of this.pickups){if(o.collected||dist(o,p)>36||!this.lineOfSight(p.x,p.y,o.x,o.y,{props:false}))continue;
      if(o.kind==='stasis'&&p.stasis>p.maxStasis-5)continue;
      o.collected=true;this.sound('pickup',o.x,o.y);this.effect('heal',o.x,o.y,.45,{radius:24,color:o.kind==='ammo'?'#ffd89d':'#96e9ed'});
      if(o.kind==='ammo')p.reserve[0]+=o.amount;else if(o.kind==='shells')p.reserve[1]+=o.amount;else if(o.kind==='medkit')p.medkits+=o.amount;else if(o.kind==='stasis')p.stasis=Math.min(p.maxStasis,p.stasis+o.amount);
      this.events.push({type:'pickup',name:o.kind,value:o.amount,text:o.kind==='ammo'?`+${o.amount} cutter cells`:o.kind==='shells'?`+${o.amount} rivets`:o.kind==='medkit'?'+1 medical pack':'Stasis charge recovered'});
    }
  }
  interact(){
    const n=this.nearby;if(!n)return;
    if(n.kind==='door'){
      const d=this.doors.find(d=>d.id===n.id);if(d.locked){this.notice(d.id,d.requires==='power'?'Restore auxiliary power in the reactor first.':d.requires==='key'?'Transit is locked. Recover authorization from the archive.':'The tram is not docked yet.');this.sound('empty');return;}
      d.open=true;this.sound('door',d.x,d.y);this.makeNoise(d.x+d.w/2,d.y+d.h/2,460,'door');if(d.id==='medbay'){this._wake('first-door');this.message('The airlock is open. Move carefully. I can only see what your suit sees.','ORA',6);}return;
    }
    const t=this.terminals.find(t=>t.id===n.id);if(!t)return;
    if(t.kind==='log'){
      const log=this.logs.find(l=>l.id===t.logId);log.found=true;t.used=true;this.message(log.text,log.title,12);this.events.push({type:'log',name:log.title,text:log.text});this.sound('terminal');return;
    }
    if(t.kind==='save'){
      const occluders=getSightOccluders(this,this.player,SIGHT.range);
      if(this._recentHurt>0||this.enemies.some(e=>!e.dead&&!e.dormant&&dist(e,this.player)<380&&canSeePoint(this,e.x,e.y,{occluders}))){this.notice('unsafe','Suit safety lock. Break contact before using the medical station.');return;}
      if(!t.used){this.player.hp=Math.max(this.player.hp,80);this.player.stasis=this.player.maxStasis;t.used=true;}
      this.checkpoint('Medical station checkpoint saved.');return;
    }
    if(t.used)return;
    if(t.kind==='power'){
      t.used=true;this.power=true;this.progress=1;this.sound('terminal');this.sound('blackout');this.blackout=3.6;
      for(const d of this.doors)if(d.requires==='power'){d.locked=false;d.label='Archive airlock';}
      this.message('The breakers tripped. Your suit light is independent. Keep it on the door.','ORA',5,'urgent');
      this.message('The archive seal has power. Medical atrium, then east for transit authorization.','SUIT',7);
      this._queueBreach('power-west','slasher',1140,960,'obsvent-west',{delay:3.1,target:{x:this.player.x,y:this.player.y}});
      this._queueBreach('power-east','skitter',1680,900,'obsvent-east',{delay:4.4,target:{x:this.player.x,y:this.player.y}});
      this.checkpoint('Auxiliary power restored. Checkpoint saved.');return;
    }
    if(t.kind==='key'){
      if(!this.power){this.notice('no-power','The archive terminal has no power.');return;}
      t.used=true;this.progress=2;this.player.key=true;this.sound('terminal');
      for(const d of this.doors)if(d.requires==='key'){d.locked=false;d.label=d.id==='relay'?'Signal relay access':'Transit airlock';}
      this.message('Authorization accepted. Transit Control is north. There is also an intact crew archive beyond it, in the Signal Relay. Your choice.','ORA',9);
      this._queueBreach('archive-seal','slasher',2530,1500,'recordvent',{delay:3,target:{x:this.player.x,y:this.player.y}});this.checkpoint('Transit authorization recovered. Checkpoint saved.');return;
    }
    if(t.kind==='weapon'){
      t.used=true;this.player.unlocked[1]=true;this.player.ammo[1]=6;this.player.reserve[1]+=12;this.player.weapon=1;this.player.reloading=0;this.sound('pickup');
      this.message('Scatter riveter recovered. A close-range spread cuts multiple limbs. Each shot is expensive.','SUIT',7);return;
    }
    if(t.kind==='upgrade'){
      t.used=true;this.player.maxHp=130;this.player.hp=Math.min(130,this.player.hp+55);this.player.maxStasis=120+(this.flags.coolant?20:0);this.player.stasis=this.player.maxStasis;this.sound('heal');
      this.message('Suit reinforcement installed. Integrity and stasis capacity increased.','SUIT',6);return;
    }
    if(t.kind==='coolant'){
      if(!this.power){this.notice('coolant-power','Auxiliary power is required before the coolant pump can restart.');return;}
      t.used=true;this.flags.coolant=true;this.blackout=0;this.player.maxStasis+=20;this.player.stasis=this.player.maxStasis;this.sound('coolant',t.x,t.y);
      this.message('Coolant return is stable. Capacitor recovered: stasis capacity increased. The relay can transmit now.','SUIT',8);
      this._queueBreach('coolant-restart','skitter',3340,140,'coolantvent',{delay:3.4,target:{x:t.x,y:t.y}});
      this.checkpoint('Coolant stabilized. Checkpoint saved.');return;
    }
    if(t.kind==='relay'){
      if(!this.power||!this.flags.coolant){this.notice('relay-coolant','The transmitter is overheating. Follow the service hatch east into Coolant Works and restart the return pump.','SUIT',6);return;}
      t.used=true;this.flags.relay=true;this.sound('relay_upload',t.x,t.y);
      const log=this.logs.find(l=>l.id==='relay');if(log)log.found=true;
      if(this.tramTimer>0)this.tramTimer=Math.max(3,this.tramTimer-12);
      this.message('Eighty-three names. I have them. Rescue control has them. They will not disappear with this place.','ORA',9);
      this.message('Relay uplink restored. Priority tram approach authorized: twelve seconds faster.','SUIT',6);
      this._queueBreach('relay-send','slasher',2090,280,'relayvent',{delay:3.2,target:{x:t.x,y:t.y}});
      this.checkpoint('Crew record transmitted. Checkpoint saved.');return;
    }
    if(t.kind==='tram'){
      if(this.progress<2){this.notice('no-key','Transit authorization required. Search Archive / Quarantine.');return;}
      t.used=true;this.progress=3;this.tramTimer=this.flags.relay?30:42;this.flags.tramDuration=this.tramTimer;this.flags.wave1=false;this.flags.wave2=false;this.flags.wave3=false;
      this.sound('alarm');this.makeNoise(t.x,t.y,900,'tram');this.message(this.flags.relay?'Priority tram en route. Thirty seconds. Listen for the vents.':'Tram en route. Forty-two seconds. The vibration is bringing them out.','ORA',7);
      this.checkpoint('Tram requested. Checkpoint saved.');return;
    }
    if(t.kind==='escape'){
      if(this.progress<3||this.tramTimer>0){this.notice('tram-wait','Departure interlock is still engaged.');return;}
      t.used=true;this.progress=4;this.phase='complete';this.dropHeld();this.sound('complete');this.events.push({type:'complete'});this.message(this.flags.relay?'We have the crew record. Eighty-three names made it out with you. …Mara, the station just answered the roll call.':'Mara? We are clear of the station. …Mara, why is your beacon still inside?','ORA',10);
    }
  }
  checkpoint(text='Checkpoint saved.'){
    this._checkpoint=this.save();this.events.push({type:'checkpoint',text});this.sound('terminal');
  }
  _wake(trigger){
    for(const e of this.enemies)if(e.trigger===trigger&&e.dormant){e.dormant=false;e.alert=false;e.awareness='idle';e.attackCooldown=1.4;e.emerging=.45;}
  }
  _triggers(){
    const p=this.player;
    for(const r of this.rooms)if(rectContains(r,p.x,p.y)){
      if(!this.mapVisited.has(r.id)){this.mapVisited.add(r.id);this.events.push({type:'room',name:r.name,text:r.name});}
      if(!this.flags[`visit-${r.id}`]){
        this.flags[`visit-${r.id}`]=true;
        if(r.id!=='medbay')this._wake(r.id);
        if(r.id==='junction')this.message('Service Workshop is west. If there is a weapon left, it will be there. The reactor is north.','ORA',7);
        if(r.id==='records')this.message('Do not stand still. The ones against the wall can spit through the dark.','ORA',6);
        if(r.id==='cargo')this.message('An engineering cache. Reinforcement could keep you alive through transit.','SUIT',6);
        if(r.id==='relay')this.message('The archive has no voices in it. Just names. The coolant pump east of here will get it transmitting.','ORA',7);
        if(r.id==='coolant')this.message('Those pipes are still pressurized. The return control is on the east wall.','SUIT',6);
      }
    }
    if(!this.flags.firstCross&&p.x>1060){this.flags.firstCross=true;this._wake('triage');}
  }
  _updateEnemies(dt){
    const p=this.player;
    for(const e of this.enemies){
      e.hit=Math.max(0,e.hit-dt);e.stasis=Math.max(0,e.stasis-dt);e.attack=Math.max(0,e.attack-dt);
      if(e.dead||e.dormant)continue;
      const k=KIND[e.type],d=dist(e,p),slow=e.stasis>0?.13:1;
      e.gait+=dt*slow;e.attackCooldown=Math.max(0,e.attackCooldown-dt*slow);e.pathTime-=dt;e.move=0;
      e.bleedCooldown=Math.max(0,(e.bleedCooldown||0)-dt);
      e.voiceCooldown=Math.max(0,(e.voiceCooldown||0)-dt);e.stepCooldown=Math.max(0,(e.stepCooldown||0)-dt);
      if(e.emerging>0){e.emerging=Math.max(0,e.emerging-dt*slow);continue;}
      const playerAngle=Math.atan2(p.y-e.y,p.x-e.x),facing=Math.abs(Math.atan2(Math.sin(playerAngle-e.a),Math.cos(playerAngle-e.a)));
      const visible=d<(e.alert?660:440)&&(d<125||facing<(e.alert?1.55:1.25))&&this.lineOfSight(e.x,e.y,p.x,p.y,{props:'vision'});
      if(visible){
        if(!e.alert&&e.voiceCooldown<=0){this.sound('monster',e.x,e.y);e.voiceCooldown=7;}
        this._setTarget(e,p.x,p.y,7,'pursue');
      }else{
        let heard=null,loudness=0;
        for(const n of this._noises){
          if(n.id<=(e.lastNoiseId||0))continue;
          const clear=this.lineOfSight(e.x,e.y,n.x,n.y,{props:false}),radius=n.radius*(clear?1:.42),volume=1-Math.hypot(e.x-n.x,e.y-n.y)/radius;
          if(volume>loudness){loudness=volume;heard=n;}
        }
        e.lastNoiseId=this._noiseId;
        if(heard){this._setTarget(e,heard.x,heard.y,7,'investigate');e.heardSoundAt=this.time;}
        else e.memory=Math.max(0,(e.memory||0)-dt);
      }
      if(!e.lastKnown||e.memory<=0){e.alert=false;e.awareness='idle';e.lastKnown=null;e.path=[];continue;}
      if(!visible&&dist(e,e.lastKnown)<32){
        if(e.awareness!=='search'){e.awareness='search';e.searchTime=3.2;e.searchBase=e.a;e.path=[];}
        e.searchTime=Math.max(0,e.searchTime-dt*slow);
        e.a=e.searchBase+Math.sin((3.2-e.searchTime)*2.3)*.9;
        if(e.voiceCooldown<=0){this.sound('creature_search',e.x,e.y);e.voiceCooldown=9;}
        if(e.searchTime===0){e.memory=0;e.alert=false;e.awareness='idle';e.lastKnown=null;}
        continue;
      }
      const target=e.lastKnown,a=Math.atan2(target.y-e.y,target.x-e.x);e.a+=Math.atan2(Math.sin(a-e.a),Math.cos(a-e.a))*Math.min(1,dt*7*slow);
      const legs=(e.limbs.legL>0?1:0)+(e.limbs.legR>0?1:0),arms=(e.limbs.armL>0?1:0)+(e.limbs.armR>0?1:0);
      let speed=k.speed*this.tuning.speed*(legs===0?.26:legs===1?.56:1)*slow*(visible?1:.78);
      if(e.type==='spitter'&&arms>0&&visible&&d>150&&d<510){
        if(e.attackCooldown<=0){e.attack=.5;e.attackCooldown=2.5+this.random()*.5;this.sound('monster',e.x,e.y);
          this.projectiles.push({kind:'spit',x:e.x,y:e.y,px:e.x,py:e.y,vx:Math.cos(a)*265,vy:Math.sin(a)*265,life:2.5,maxLife:2.5,damage:k.damage,radius:9,color:'#cbe18e'});}
        if(d<240)speed=-speed*.65;else speed=0;
      }
      if(e.type==='skitter'&&legs===2&&visible&&d>120&&d<230&&e.attackCooldown<=0){e.lunge=.35;e.attackCooldown=2.4;this.sound('monster',e.x,e.y);}
      if(e.lunge>0){e.lunge=Math.max(0,e.lunge-dt*slow);speed*=2.4;}
      if(d<58+(e.type==='brute'?20:0)&&visible){
        speed=0;
        if(e.attackCooldown<=0){e.attack=.4;e.attackCooldown=e.type==='brute'?1.6:1.15;
          this.hurt(k.damage*(arms===0?.28:arms===1?.65:1),e.x,e.y);this.sound('monster',e.x,e.y);const dd=d||1;this._move(p,(p.x-e.x)/dd*18,(p.y-e.y)/dd*18,17);}
      }
      if(speed!==0){
        let tx=target.x,ty=target.y;
        if(!this.lineOfSight(e.x,e.y,target.x,target.y)||!this.canOccupy(e.x+Math.cos(a)*35,e.y+Math.sin(a)*35,Math.min(k.r,24))){
          if(e.pathTime<=0){e.path=this._path(e.x,e.y,target.x,target.y,k.r);e.pathTime=.9+this.random()*.65;}
          while(e.path.length&&dist(e,e.path[0])<22)e.path.shift();if(e.path.length){tx=e.path[0].x;ty=e.path[0].y;}
        }
        const da=Math.atan2(ty-e.y,tx-e.x);let vx=Math.cos(da)*speed,vy=Math.sin(da)*speed;
        for(const other of this.enemies){if(other===e||other.dead||other.dormant)continue;const dd=dist(e,other),rr=k.r+KIND[other.type].r+12;if(dd>0&&dd<rr){vx+=(e.x-other.x)/dd*(rr-dd)*2.8;vy+=(e.y-other.y)/dd*(rr-dd)*2.8;}}
        const ox=e.x,oy=e.y;this._move(e,vx*dt,vy*dt,Math.min(k.r,26));e.move=Math.hypot(e.x-ox,e.y-oy)>dt*4?1:0;
        if(e.move&&d<600&&e.stepCooldown<=0){this.sound('creature_step',e.x,e.y,{material:this.surfaceAt(e.x,e.y),intensity:legs===0?.6:e.type==='brute'?1:.7});e.stepCooldown=(e.type==='brute'?.72:e.type==='skitter'?.28:.48)/slow;}
        if(e.move&&legs<2&&e.bleedCooldown<=0){this.addDecal({kind:'blood',x:e.x,y:e.y,angle:e.a,scale:legs===0?.34:.2});e.bleedCooldown=1.2;}
      }
    }
  }
  _queueBreach(id,type,x,y,ventId,{delay=2.8,target=null}={}){
    if(this.flags[`breach-${id}`]||this.pendingBreaches.some(b=>b.id===id))return false;
    this.flags[`breach-${id}`]='warning';
    this.pendingBreaches.push({id,type,x,y,ventId,remaining:Math.max(2.2,delay),target:target?{x:target.x,y:target.y}:null});
    const vent=this.props.find(o=>o.id===ventId);if(vent)vent.warning=delay;
    this.sound('vent_warning',vent?.x??x,vent?.y??y);return true;
  }
  _updateBreaches(dt){
    for(const breach of this.pendingBreaches){
      breach.remaining=Math.max(0,breach.remaining-dt);
      const vent=this.props.find(o=>o.id===breach.ventId);if(vent)vent.warning=Math.max(.08,breach.remaining);
      if(breach.remaining>0||Math.hypot(this.player.x-breach.x,this.player.y-breach.y)<120)continue;
      // Warn at an authored vent and only emerge in a clear physical space.
      const radius=Math.min(KIND[breach.type]?.r||22,26);
      if(!this.canOccupy(breach.x,breach.y,radius))continue;
      if(this.enemies.some(e=>!e.dead&&!e.dormant&&Math.hypot(e.x-breach.x,e.y-breach.y)<radius+24))continue;
      const e=this.spawnEnemy(breach.type,breach.x,breach.y,{emerging:.9,attackCooldown:1.4});
      if(breach.target)this._setTarget(e,breach.target.x,breach.target.y,8,'investigate');
      if(vent){vent.warning=0;vent.breached=true;}
      this.flags[`breach-${breach.id}`]='spent';breach.done=true;
      this.sound('vent_breach',breach.x,breach.y);this.effect('spark',breach.x,breach.y,.8,{radius:40,color:'#9bb4b8'});
    }
    this.pendingBreaches=this.pendingBreaches.filter(b=>!b.done);
  }
  _updateProjectiles(dt){
    for(const b of this.projectiles){
      b.life-=dt;
      if(b.life<=0){if(b.kind==='kinetic'&&b.explosive)this.explode(b.x,b.y,175,135);continue;}
      if(b.kind==='beam')continue;
      const ox=b.x,oy=b.y,nx=b.x+(b.vx||0)*dt,ny=b.y+(b.vy||0)*dt;
      const l=Math.hypot(nx-ox,ny-oy)||1,dx=(nx-ox)/l,dy=(ny-oy)/l;
      const block=this._blockRay(ox,oy,dx,dy,l,{ignore:this.props.find(o=>o.id===b.sourceId)});
      let t=block.distance,hit=null;
      if(b.kind==='spit'){
        const v=rayCircle(ox,oy,dx,dy,this.player.x,this.player.y,21,t);if(v!==null){t=v;hit=this.player;}
      }else if(b.kind==='kinetic'){
        for(const e of this.enemies)if(!e.dead&&!e.dormant){const v=rayCircle(ox,oy,dx,dy,e.x,e.y,KIND[e.type].r+14,t);if(v!==null&&v<t){t=v;hit=e;}}
      }
      b.px=ox;b.py=oy;b.x=ox+dx*t;b.y=oy+dy*t;
      if(hit||block.object){
        b.life=0;
        if(b.kind==='spit'){if(hit)this.hurt(b.damage,b.x,b.y);this.effect('hit',b.x,b.y,.4,{color:'#b7ce83',radius:22,material:'acid',gore:false});}
        else if(b.explosive)this.explode(b.x,b.y,175,135);
        else{this.effect('spark',b.x,b.y,.45,{radius:32,color:'#a9dce0'});this.sound('impact',b.x,b.y,{material:hit?'flesh':b.propKind==='crate'?'composite':'metal'});if(hit)this.damageEnemy(hit,100,'body',{source:'kinetic'});if(block.object?.hp!==undefined)this.damageProp(block.object,70);}
      }
    }
    this.projectiles=this.projectiles.filter(b=>b.life>0);
  }
  _updateRemains(dt){
    for(const e of this.enemies){
      const r=e.remains;if(!e.dead||!r||r.settled)continue;
      r.age=(r.age||0)+dt;
      this._move(e,(r.vx||0)*dt,(r.vy||0)*dt,10);
      e.a+=(r.spin||0)*dt;const friction=Math.exp(-dt*7);r.vx*=friction;r.vy*=friction;r.spin*=friction;
      if(!r.landed&&r.age>=.16){r.landed=true;this.sound('bodyfall',e.x,e.y,{material:this.surfaceAt(e.x,e.y),intensity:e.type==='brute'?1:.7});}
      if(r.age>=REMAINS_LIMITS.settleSeconds){r.settled=true;r.vx=r.vy=r.spin=0;}
    }
    for(const d of this.decals){
      if(d.growFor){d.age=Math.min(d.growFor,(d.age||0)+dt);continue;}
      if(d.kind!=='limb'||d.settled!==false)continue;
      d.age=(d.age||0)+dt;const ox=d.x,oy=d.y;
      this._move(d,(d.vx||0)*dt,(d.vy||0)*dt,3);
      if(Math.abs(d.x-ox)<.001)d.vx=0;if(Math.abs(d.y-oy)<.001)d.vy=0;
      d.angle+=(d.spin||0)*dt;const friction=Math.exp(-dt*6);d.vx*=friction;d.vy*=friction;d.spin*=friction;
      if(d.age>=REMAINS_LIMITS.settleSeconds){d.settled=true;d.vx=d.vy=d.spin=0;}
    }
  }
  _updateTram(dt){
    if(this.tramTimer===null||this.tramTimer<=0)return;
    this.tramTimer=Math.max(0,this.tramTimer-dt);
    const duration=this.flags.tramDuration||42,elapsed=duration-this.tramTimer,target={x:2650,y:690};
    if(elapsed>3&&!this.flags.wave1){this.flags.wave1=true;this._queueBreach('tram-west','slasher',2080,900,'transitvent-west',{target});this._queueBreach('tram-south','skitter',2790,980,'transitvent-south',{delay:3.3,target});}
    if(elapsed>duration*.4&&!this.flags.wave2){this.flags.wave2=true;this._queueBreach('tram-north','spitter',2110,620,'transitvent-north',{target});this._queueBreach('tram-entry','slasher',2350,1090,'transitvent-entry',{delay:3.6,target});this.message('The tram is on final approach. Keep an exit at your back.','ORA',5);}
    if(elapsed>duration*.64&&!this.flags.wave3){this.flags.wave3=true;this._queueBreach('tram-brute','brute',2760,800,'transitbulkhead',{delay:3.2,target});this.message('That bulkhead is buckling. Something heavy is pushing through.','ORA',6);}
    if(this.tramTimer===0){for(const d of this.doors)if(d.requires==='tram'){d.locked=false;d.open=true;}this.sound('door',2920,800);this.message('Tram docked. East airlock. You do not have to kill them all.','ORA',7);this.events.push({type:'arrival'});}
  }
  save(){
    const copy=o=>JSON.parse(JSON.stringify(o));
    const p=copy({...this.player,heldProp:null});
    return {version:1,contentVersion:3,difficulty:this.difficulty,time:this.time,seed:this.seed,progress:this.progress,power:this.power,
      player:p,stats:copy(this.stats),flags:copy(this.flags),tramTimer:this.tramTimer,enemies:copy(this.enemies.map(e=>({...e,path:[]}))),
      props:copy(this.props.map(o=>({...o,held:false}))),pickups:copy(this.pickups),doors:copy(this.doors),terminals:copy(this.terminals),
      logs:copy(this.logs),decals:copy(this.decals),mapVisited:[...this.mapVisited],enemyId:this._enemyId,pickupId:this._pickupId,
      pendingBreaches:copy(this.pendingBreaches),blackout:this.blackout,commsLog:copy(this.commsLog),perceivedDanger:this._perceivedDanger};
  }
  load(saved){
    if(!saved||saved.version!==1||typeof saved!=='object')return false;
    try{
      const s=JSON.parse(JSON.stringify(saved));
      if(!s.player||!Number.isFinite(s.player.x)||!Number.isFinite(s.player.y))return false;
      this.difficulty=DIFFICULTY[s.difficulty]?s.difficulty:'standard';this.tuning=DIFFICULTY[this.difficulty];
      this.time=Math.max(0,s.time||0);this.seed=s.seed>>>0||221742;this.progress=clamp(s.progress||0,0,4);this.power=!!s.power;
      this.player={...this.player,...s.player,heldProp:null,flash:0,stomp:0,hit:0,reloading:0,cooldown:.2,invulnerable:1};
      this.player.hp=clamp(this.player.hp||65,1,this.player.maxHp||100);this.player.ammo=this.player.ammo.map((n,i)=>clamp(n||0,0,WEAPONS[i].capacity));
      this.stats={...this.stats,...s.stats};this.flags=s.flags||{};this.tramTimer=s.tramTimer??null;
      for(const name of ['enemies','props','pickups','doors','terminals','logs','decals'])if(Array.isArray(s[name])){
        const additions=this[name].filter(o=>o.expansion>(s.contentVersion||1)&&!s[name].some(old=>old.id===o.id));
        this[name]=[...s[name],...additions];
      }
      for(const e of this.enemies){e.path=[];e.pathTime=0;e.awareness=e.awareness||'idle';e.lastKnown=e.lastKnown||null;e.memory=e.memory||0;e.lastNoiseId=0;e.voiceCooldown=3;e.stepCooldown=.4;e.emerging=e.emerging||0;e.wounds=clamp(e.wounds||0,0,8);e.bleedCooldown=0;
        if(e.dead)e.remains={age:1,pose:Math.floor(e.seed||0)%3,crush:0,...e.remains,settled:true,landed:true,vx:0,vy:0,spin:0};
      }
      this.decals=this.decals.slice(-REMAINS_LIMITS.decals).map(d=>d.kind==='limb'?{...d,settled:true,vx:0,vy:0,spin:0}:d);
      for(const d of this.doors)if(d.expansion===2&&d.requires==='key'&&this.progress>=2){d.locked=false;d.label='Signal relay access';}
      this.mapVisited=new Set(s.mapVisited||[]);
      this._enemyId=Math.max(s.enemyId||0,...this.enemies.map(e=>/^e\d+$/.test(e.id)?Number(e.id.slice(1)):0));
      this._pickupId=Math.max(s.pickupId||0,...this.pickups.map(p=>/^p\d+$/.test(p.id)?Number(p.id.slice(1)):0));
      this.pendingBreaches=Array.isArray(s.pendingBreaches)?s.pendingBreaches.filter(b=>KIND[b.type]&&Number.isFinite(b.x)&&Number.isFinite(b.y)).map(b=>({...b,remaining:Math.max(1.6,b.remaining||0)})):[];
      this.blackout=clamp(s.blackout||0,0,4);this.commsLog=Array.isArray(s.commsLog)?s.commsLog.filter(e=>typeof e.text==='string').slice(-40):[];
      this._noises=[];this._noiseId=0;this._perceivedDanger=clamp(s.perceivedDanger||0,0,1);this._recentHurt=0;
      this.effects=[];this.projectiles=[];this.combatFeedback=null;this.phase=this.progress>=4?'complete':'playing';
      if(!this.canOccupy(this.player.x,this.player.y,17,{props:false})){this.player.x=360;this.player.y=1660;}
      this.events=[];this._checkpoint=this.save();this.message('Suit telemetry restored. Continue to the objective.','SUIT',4);return true;
    }catch{return false;}
  }
  get checkpointSave(){return this._checkpoint?JSON.parse(JSON.stringify(this._checkpoint)):this.save();}
}
