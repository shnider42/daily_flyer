/** Authored opening operations. The people and local actions are fiction.
 * These maps use firing steps, crossing gaps and independent line infantry;
 * the first two operations deliberately grant no player squad authority.
 */
import {actorWeapon,selectActorWeapon,WEAPON_PROFILES} from './weapons.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const TAU=Math.PI*2;
export const WW1_OPERATIONS=new Set(['trench-defense','trench-assault','village-command']);
const LANES=[420,1080,1740];

function soldier(rng,id,x,y,side,extra={}){
  const nation=extra.nation||(side==='enemy'?'british':'german');
  const profile=WEAPON_PROFILES[extra.weapon]||selectActorWeapon({}, {year:1918,nation,role:extra.support?'support':'rifleman'});
  return {id,x,y,home:{x,y},r:12,health:side==='enemy'?105:85,angle:side==='enemy'?Math.PI/2:-Math.PI/2,
    cooldown:.7+rng()*2,ammo:profile.capacity,reserve:profile.reserve,reload:0,recoil:0,burstRemaining:0,alert:0,seen:false,path:[],pathAge:0,suppression:0,
    side,step:rng()*10,down:false,reviveProgress:0,think:rng()*.5,stanceOffset:rng()*TAU,
    nation,year:1918,weapon:profile.id,support:!!profile.support,fieldInfantry:true,...extra};
}
function cover(world,x,y,w,h,extra={}){
  world.obstacles.push({x,y,w,h,type:'sandbag',opaque:false,low:true,seed:world.rng(),...extra});
}
function trench(world,y,facing='north'){
  const band={x:90,y:y-83,w:1980,h:166,center:y,facing};world.trenches.push(band);
  const edges=[90,366,474,1026,1134,1686,1794,2070];
  for(let i=0;i<edges.length-1;i+=2){
    cover(world,edges[i],y-84,edges[i+1]-edges[i],26,{type:'parapet'});
    cover(world,edges[i],y+65,edges[i+1]-edges[i],26,{type:'parapet'});
  }
  // Traverses leave a broad, continuous rear walking lane.
  for(const x of [655,1335])cover(world,x,y-56,24,55,{type:'timber'});
  for(const x of LANES)world.ladders.push({x,y:y+(facing==='north'?-73:74),facing});
}
function task(kind,label,x,y,duration=1,extra={}){return{kind,label,x,y,duration,progress:0,done:false,...extra};}

export function generateWW1World(mission,rng,palette){
  const operation=mission.operation,assault=operation==='trench-assault',town=operation==='village-command';
  const world={width:2160,height:1360,terrain:town?'village':'trench',palette,operation,rng,
    obstacles:[],decor:[],smokes:[],enemies:[],friendlies:[],tasks:[],trenches:[],ladders:[],landmarks:[],
    cooperativeSpawns:town?[{slot:0,x:900,y:1040},{slot:1,x:1080,y:1040},{slot:2,x:1260,y:1040}]:LANES.map((x,slot)=>({slot,x:x-72,y:assault?1030:910})),
    spawn:{x:town?1080:1008,y:town?1040:assault?1030:910},route:[]};
  if(!town){
    const homeY=assault?1030:910;
    trench(world,homeY);
    trench(world,assault?390:250,'south');
    world.landmarks.push({x:190,y:homeY+143,label:'AID POST',type:'aid'},
      {x:1150,y:homeY+119,label:'WEBER',type:'telephone'},
      {x:1980,y:homeY-115,label:'RIGHT TRAVERSE',type:'post'});
    // Sparse damaged wire leaves three readable crossing lanes.
    for(let x=110;x<2050;x+=165)if(LANES.every(l=>Math.abs(x-l)>105)){
      cover(world,x,assault?655:580,86,19,{type:'wire',low:false});
    }
    for(const [x,y] of [[810,assault?720:650],[1260,assault?560:520],[1510,assault?810:690]]){
      cover(world,x,y,90,25);world.landmarks.push({x:x+45,y:y+45,label:'',type:'shellhole'});
    }
    for(let i=0;i<30;i++){
      const support=i===4||i===25;
      const x=148+i*64,y=homeY+(support?-38:[655,1335].some(t=>x>t-15&&x<t+39)?34:i%3===0?32:-20),lane=LANES.reduce((a,b)=>Math.abs(a-x)<Math.abs(b-x)?a:b);
      const named=!assault&&i===6?{id:'jakob',name:'Jakob Stein',storyProtected:true}:!assault&&i===22?{id:'ernst',name:'Ernst',storyProtected:true}:{};
      world.friendlies.push(soldier(rng,`line-${i}`,x,y,'ally',{lane,role:support?'gunner':i%9===0?'runner':'rifleman',...(support?{weapon:'mg0815',support:true,stationary:true,firingDirection:-Math.PI/2,firingArc:1.1}:{}),...named}));
    }
    world.friendlies.push(soldier(rng,'weber',1160,homeY+22,'ally',{name:'Feldwebel Weber',role:'officer',storyProtected:true}));
    if(assault){
      world.friendlies.push(soldier(rng,'jakob',395,homeY+10,'ally',{name:'Jakob Stein',lane:420,storyProtected:true,role:'companion'}));
      world.friendlies.push(soldier(rng,'ernst',1760,homeY+22,'ally',{name:'Ernst',lane:1740,storyProtected:true,role:'companion'}));
      world.tasks=[task('orders','Wait for Weber’s whistle',1080,1030,10,{automatic:true}),
        task('reach','Cross to the shell-hole line',1080,700,.3),
        task('secure','Secure a foothold in the enemy trench',1080,390,10,{radius:190}),
        task('rendezvous','Meet Jakob and Ernst at the captured telephone',1190,390,1.2)];
      world.landmarks.push({x:1190,y:390,label:'RENDEZVOUS',type:'telephone'});
      if(mission.enemyCount!==0)for(let i=0;i<17;i++){
        const x=165+i*112,nation=i%3===0?'british':'french',support=i===4||i===12;
        world.enemies.push(soldier(rng,`defender-${i}`,x,408+(i%2)*20,'enemy',{
          nation,role:'defender',lane:LANES.reduce((a,b)=>Math.abs(a-x)<Math.abs(b-x)?a:b),
          ...(support?{weapon:nation==='british'?'lewis':'chauchat',support:true,stationary:true,firingDirection:Math.PI/2,firingArc:1.1}:{})}));
      }
    }else{
      world.tasks=[task('hold','Hold the trench under Weber’s orders',1008,910,82,{radius:1000}),
        task('interact','Report to Weber after the attack breaks',1160,932,1.4)];
    }
  }else{
    // A square between a damaged school, church, houses and a broad rear road.
    const buildings=[[250,180,290,215],[690,165,255,235],[1250,180,270,210],[1715,200,240,235],
      [285,585,310,220],[1510,585,330,220],[240,1000,350,210],[1525,1020,340,195]];
    for(const [x,y,w,h]of buildings)world.obstacles.push({x,y,w,h,type:'ruin',opaque:true,broken:true,seed:rng()});
    for(const [x,y,w,h]of [[695,685,150,25],[1245,685,150,25],[850,860,110,25],[1210,860,110,25],
      [665,515,80,24],[1415,515,80,24]])cover(world,x,y,w,h);
    world.landmarks.push({x:1080,y:740,label:'VILLAGE SQUARE',type:'fountain'},
      {x:1100,y:1200,label:'REAR ROAD',type:'post'},
      {x:615,y:1020,label:'AID POST',type:'aid'});
    for(let i=0;i<14;i++){
      const x=740+(i%7)*110,y=735+Math.floor(i/7)*90;
      const support=i===1;
      world.friendlies.push(soldier(rng,`village-${i}`,x,y,'ally',{role:support?'gunner':'rifleman',lane:x,
        ...(support?{weapon:'mg0815',support:true,stationary:true,firingDirection:-Math.PI/2,firingArc:1.1}:{})}));
    }
    world.friendlies.push(soldier(rng,'weber',1140,1010,'ally',{name:'Feldwebel Weber',role:'officer',storyProtected:true}));
    world.tasks=[task('reach','Bring Jakob and Ernst to the square',1080,780,.4),
      task('hold','Hold the square until the withdrawal signal',1080,780,68,{radius:320}),
      task('extract','Withdraw with the section through the rear road',1080,1210,1.5)];
  }
  world.route=[world.spawn,...world.tasks.map(t=>({x:t.x,y:t.y}))];
  for(let i=0;i<340;i++)world.decor.push({x:rng()*world.width,y:rng()*world.height,r:3+rng()*25,type:rng(),a:rng()*TAU});
  return world;
}

export class WW1Operation {
  constructor(game,geometry){
    this.game=game;Object.assign(this,geometry);this.kind=game.mission.operation;
    this.officer='Feldwebel Weber';this.order='';this.stage='stand-to';this.phase=-1;this.wave=0;
    this.totalWaves=this.kind==='trench-assault'?1:3;this.startedHold=null;this.events=new Set();this.relieved=false;
    this.disabledEnemies=game.mission.enemyCount===0;this.assaultReleased=false;
  }
  get commandAvailable(){return this.kind==='village-command';}
  say(key,text,{whistle=false,enemy=false}={}){
    if(this.events.has(key))return;this.events.add(key);this.order=text;
    const game=this.game,officer=game.world.friendlies.find(a=>a.id==='weber')||game.player;
    const detail=game.weaponSoundContext(officer,'officer');
    game.callbacks.onEvent(`${this.officer}: “${text}”`);game.sound('order',.55,{...detail,sourceId:'weber-order'});
    if(whistle){
      const caller=enemy?(game.world.enemies.find(a=>a.wave===this.wave-1)||{...officer,y:officer.y-450}):officer;
      game.sound('whistle',enemy?.48:.7,{...game.weaponSoundContext(caller,'whistle'),sourceId:key,enemy});
    }
  }
  start(){
    if(this.kind==='trench-defense')this.say('start','Adler, stay in the trench. Stand to fire; crouch below the parapet while you work the bolt.');
    else if(this.kind==='trench-assault')this.say('start','Three crossing lanes. Keep your assigned place. Nobody climbs out before the whistle.');
    else this.say('start','Adler, you take the section. Jakob and Ernst are yours. Hold the square until I send word.');
  }
  spawnWave(index){
    this.wave=index+1;if(this.disabledEnemies)return;
    const {world:w}=this.game,town=this.kind==='village-command',count=town?9:11;
    for(let i=0;i<count;i++){
      let x,y;
      if(town){x=index===1?(i%2?1390:770):875+i*47;y=index===1?470+(i%3)*40:410-(i%2)*50;}
      else{x=210+i*171+(index%2?35:0);y=440-(i%3)*65;}
      const nation=town?'american':index===1?'french':'british',support=i===(town?4:5);
      // A gun covers an attack from a fixed local position; its whole crew does
      // not sprint toward the player with the same trigger held down.
      if(support&&!town)y=w.trenches[1].center+30;
      const lane=LANES.reduce((a,b)=>Math.abs(a-x)<Math.abs(b-x)?a:b);
      w.enemies.push(soldier(w.rng,`wave-${index}-${i}`,x,y,'enemy',{role:support?'gunner':'attacker',lane,nation,wave:index,
        ...(support?{weapon:town?'bar1918':nation==='british'?'lewis':'chauchat',support:true,stationary:true,firingDirection:Math.PI/2,firingArc:1.15}:{})}));
    }
  }
  phaseAt(time,boundaries){return boundaries.reduce((phase,at)=>phase+(time>=at?1:0),-1);}
  update(dt){
    const g=this.game,w=g.world;
    if(g.ceasefire)return;
    if(['none','stationary-targets'].includes(g.fieldTest?.enemyBehavior)){this.stage=g.fieldTest.enemyBehavior==='none'?'artillery observation':'range';this.updateInfantry(dt);return;}
    if(this.kind==='trench-defense'){
      const phase=this.phaseAt(g.time,[0,7,30,55,82]);
      if(phase!==this.phase){this.phase=phase;
        if(phase===1){this.stage='first wave';this.spawnWave(0);this.say('wave-one','Infantry beyond the wire. Pick your shot. Keep the trench!',{whistle:true,enemy:true});}
        if(phase===2){this.stage='left traverse';this.spawnWave(1);this.say('wave-two','French infantry on the left. Pass the word down the line — watch the crossing gaps.');}
        if(phase===3){this.stage='last push';this.spawnWave(2);this.say('wave-three','Another push. Keep your head down between shots. We hold until the relief arrives.',{whistle:true,enemy:true});}
        if(phase===4){this.stage='attack broken';this.relieved=true;this.say('relief','They are pulling back. Stay in the trench. Adler, report to me.');}
      }
    }else if(this.kind==='trench-assault'){
      if(g.time>=10&&!this.assaultReleased){
        this.assaultReleased=true;this.stage='over the top';this.wave=1;
        this.say('advance','Over the top! Use the crossing gaps. Keep moving to the shell holes!',{whistle:true});
      }
      if(g.taskIndex>=2)this.say('foothold','Into the firing trench. Hold the central bay; the flanks are still fighting.');
      if(g.taskIndex>=3){this.stage='rendezvous';this.relieved=true;this.say('assembly','The bay is taken. Jakob, Ernst, Adler — assemble at the telephone. Do not chase the retreat.');}
      // The scripted local defenders can withdraw; there is no kill quota.
      if(g.time>92&&g.taskIndex>=2)this.relieved=true;
    }else{
      if(g.taskIndex>=1&&this.startedHold===null){this.startedHold=g.time;this.stage='hold the square';this.spawnWave(0);
        this.say('americans','American infantry in the north street. Keep the section together. Hold this crossing.');}
      if(this.startedHold!==null){const elapsed=g.time-this.startedHold;
        if(elapsed>=22&&!this.events.has('town-two')){this.spawnWave(1);this.say('town-two','They are coming down the side streets. Use the walls. Do not bunch in the square.');}
        if(elapsed>=44&&!this.events.has('town-three')){this.spawnWave(2);this.say('town-three','The rear road is nearly clear. Keep a route open for the wounded.');}
        if(elapsed>=68&&!this.relieved){this.relieved=true;this.stage='ordered withdrawal';g.squadMode='follow';g.squadBehavior.regroup();this.say('town-withdraw','The road is clear. Pull the section back now. This square is no longer worth another life.',{whistle:true});}
      }
    }
    this.updateInfantry(dt);
  }
  lineClear(a,b){return this.lineOfSight(this.game.world,a,b,{cover:false});}
  moveTo(actor,target,speed,dt){
    const g=this.game,w=g.world,d=distance(actor,target);if(d<15)return;
    const x=actor.x,y=actor.y;
    if(!w.obstacles.some(o=>this.segmentRectHit(actor,target,o,actor.r)!==null))g.moveActor(actor,(target.x-actor.x)/d*speed*dt,(target.y-actor.y)/d*speed*dt);
    else g.walkTo(actor,target,speed,dt);
    actor.moving=Math.hypot(actor.x-x,actor.y-y)>.2;
    if(actor.moving&&!actor.targetRef)actor.angle+=angleDifference(Math.atan2(actor.y-y,actor.x-x),actor.angle)*Math.min(1,dt*3);
  }
  friendlyGoal(actor){
    const g=this.game;
    if(actor.role==='officer')return actor.home;
    if(actor.stationary&&!this.relieved&&g.taskIndex<3)return actor.home;
    if(this.kind==='trench-assault'&&this.assaultReleased){
      if(g.taskIndex>=3||this.relieved){
        if(actor.role==='companion')return{x:actor.id==='jakob'?1150:1240,y:405};
        return{x:clamp(actor.home.x,150,2010),y:398+(Number(actor.id.split('-').at(-1))%2)*20};
      }
      if(actor.y>895)return{x:actor.lane,y:885};
      if(actor.y>605)return{x:actor.lane,y:575};
      return{x:actor.lane+(actor.home.x-actor.lane)*.62,y:403};
    }
    if(this.kind==='village-command'&&this.relieved)return{x:clamp(actor.home.x,830,1330),y:1225};
    if(actor.role==='runner')return{x:clamp(actor.home.x+Math.sin(g.time*.14+actor.stanceOffset)*85,130,2020),y:actor.home.y+16};
    return actor.home;
  }
  enemyGoal(actor){
    const town=this.kind==='village-command';
    if(this.relieved&&this.kind!=='village-command')return{x:actor.lane,y:town?100:150};
    if(actor.stationary)return actor.home;
    if(actor.role==='defender')return actor.home;
    if(town)return{x:clamp(actor.x,800,1360),y:actor.y<620?650:795};
    return{x:actor.lane,y:actor.y<780?785:880};
  }
  updateInfantry(dt){
    const g=this.game,w=g.world,friendlies=w.friendlies,targets=[g.player,...g.squad,...friendlies];
    if(g.ceasefire||g.paused)return;
    const quiet=['none','stationary-targets'].includes(g.fieldTest?.enemyBehavior);
    for(const actor of [...friendlies,...w.enemies]){
      if(actor.health<=0)continue;
      const profile=actorWeapon(actor,WEAPON_PROFILES.g98),support=!!profile.support;
      actor.flash=Math.max(0,(actor.flash||0)-dt);actor.hurt=Math.max(0,(actor.hurt||0)-dt);
      actor.cooldown=Math.max(0,(actor.cooldown||0)-dt);actor.suppression=Math.max(0,actor.suppression-dt*.14);actor.think-=dt;actor.moving=false;
      actor.recoil=Math.max(0,(actor.recoil||0)-dt*profile.recovery);
      if(!Number.isFinite(actor.ammo))actor.ammo=profile.capacity;
      if(!Number.isFinite(actor.reserve))actor.reserve=profile.reserve;
      if(actor.reload>0){
        actor.reload=Math.max(0,actor.reload-dt);
        if(!actor.reload){const loaded=Math.min(profile.capacity-actor.ammo,actor.reserve);actor.ammo+=loaded;actor.reserve-=loaded;}
      }
      if(!quiet&&actor.ammo<=0&&actor.reload<=0&&actor.reserve>0){
        actor.reload=profile.reloadTime;actor.burstRemaining=0;
        g.sound('reload',.28,{...g.weaponSoundContext(actor,actor.side),duration:profile.reloadTime});
      }
      const enemy=actor.side==='enemy',retreat=this.relieved&&(this.kind!=='village-command'||!enemy);
      const mayFire=!quiet&&!retreat&&(this.kind!=='trench-assault'||this.assaultReleased||enemy);
      if(actor.think<=0){
        actor.think=.27+w.rng()*.22;
        const pool=enemy?targets:w.enemies;
        const range=support?Math.min(690,profile.range*.88):(enemy?540:485);
        actor.targetRef=mayFire?pool.filter(t=>t.health>0&&distance(t,actor)<range&&this.lineClear(actor,t)&&
          (!actor.stationary||Math.abs(angleDifference(Math.atan2(t.y-actor.y,t.x-actor.x),actor.firingDirection??actor.angle))<(actor.firingArc||1.15)))
          .sort((a,b)=>distance(a,actor)-distance(b,actor))[0]:null;
      }
      const target=mayFire&&actor.targetRef?.health>0?actor.targetRef:null;
      const goal=enemy?this.enemyGoal(actor):this.friendlyGoal(actor);
      const fixed=actor.stationary&&!retreat&&!(this.kind==='trench-assault'&&!enemy&&g.taskIndex>=3);
      const mustMove=retreat||(!enemy&&this.kind==='trench-assault'&&this.assaultReleased)||(enemy&&actor.role==='attacker'&&actor.suppression<.65&&actor.cooldown>.75);
      if(!fixed&&distance(actor,goal)>20&&(mustMove||!target||distance(actor,target)>350))this.moveTo(actor,goal,retreat?85:enemy?42:actor.role==='runner'?65:74,dt);
      // Yield a little personal space instead of merging the entire line.
      let sx=0,sy=0;
      for(const other of enemy?w.enemies:friendlies){if(other===actor||other.health<=0)continue;const d=distance(actor,other);if(d>0&&d<27){sx+=(actor.x-other.x)/d*(27-d)*1.4;sy+=(actor.y-other.y)/d*(27-d)*1.4;}}
      if(!fixed)g.moveActor(actor,clamp(sx,-35,35)*dt,clamp(sy,-35,35)*dt);
      actor.crouch=!actor.moving&&(actor.reload>0||actor.ammo===0||(actor.cooldown>.55&&Math.sin(g.time*.63+actor.stanceOffset)>.15));
      if(target){
        const aim=Math.atan2(target.y-actor.y,target.x-actor.x),traverse=support?1.65:3.1;actor.angle+=clamp(angleDifference(aim,actor.angle),-traverse*dt,traverse*dt);
        if(actor.cooldown<=0&&actor.reload<=0&&actor.ammo>0&&actor.suppression<.88&&Math.abs(angleDifference(aim,actor.angle))<.17){
          actor.crouch=false;
          const miss=(w.rng()-.5)*(support?.15:enemy?.09:.075);
          g.fire(actor,actor.angle+miss,support?(enemy?12:15):enemy?24:27,enemy?'enemy':'ally');
          actor.ammo--;
          if(support){
            if(!(actor.burstRemaining>0))actor.burstRemaining=profile.burstMin+Math.floor(w.rng()*(profile.burstMax-profile.burstMin+1));
            actor.burstRemaining--;
            actor.cooldown=actor.burstRemaining>0?profile.interval:(profile.burstPause+1.05+w.rng()*.65+actor.suppression*.8);
          }else actor.cooldown=Math.max(profile.interval,g.mission.boltCycle||1.35)+(enemy?.8:.5)+w.rng()*1.2;
        }
      }else if(!actor.moving){const base=enemy?Math.PI/2:-Math.PI/2;actor.angle+=clamp(angleDifference(base+Math.sin(g.time*.31+actor.stanceOffset)*.3,actor.angle),-dt,dt);}
      if(enemy){actor.seen=distance(actor,g.player)<g.sightRadius()&&this.lineClear(g.player,actor);actor.alert=target?5:0;}
    }
  }
  gate(task){
    const g=this.game;
    if(task.kind==='orders')return g.time>=10;
    if(task.kind==='hold')return this.kind==='trench-defense'?g.time>=82:this.relieved;
    if(task.kind==='secure')return !g.world.enemies.some(e=>e.health>0&&distance(e,task)<210);
    if(task.kind==='rendezvous')return g.coop?g.roster.every(a=>a.health>0&&distance(a,task)<125):g.world.friendlies.filter(a=>a.role==='companion').every(a=>distance(a,task)<125);
    if(task.kind==='extract'&&this.commandAvailable)return g.squad.every(a=>a.health>0&&distance(a,task)<210);
    return true;
  }
  updateTasks(dt,input){
    const g=this.game,p=g.player,task=g.world.tasks[g.taskIndex];g.interaction='';g.interactionProgress=0;if(!task)return;
    const casualty=!g.coopTaskPass&&g.squad.find(a=>a.health<=0&&distance(a,p)<56);
    if(casualty){
      g.interaction=`Help ${casualty.name}`;
      if(input.interact){casualty.reviveProgress+=dt;g.interactionProgress=casualty.reviveProgress/2.4;if(casualty.reviveProgress>=2.4){casualty.health=60;casualty.down=false;casualty.reviveProgress=0;g.callbacks.onEvent(`${casualty.name} is back on their feet.`);}}
      else casualty.reviveProgress=Math.max(0,casualty.reviveProgress-dt*.2);
      return;
    }
    if(task.kind==='extract'&&this.commandAvailable&&!this.gate(task)){
      g.interaction=g.squad.some(a=>a.health<=0)?'Recover your wounded squadmate before withdrawing':'Bring Jakob and Ernst to the rear road';
      return;
    }
    if(task.kind==='orders'){
      task.progress=Math.min(task.duration,g.time);g.interaction='Wait for the whistle — stay below the parapet';
      if(this.gate(task))g.completeTask(task);return;
    }
    if(task.kind==='hold'){
      const elapsed=this.kind==='trench-defense'?g.time:this.startedHold===null?0:g.time-this.startedHold;
      task.progress=Math.min(task.duration,elapsed);g.interactionProgress=task.progress/task.duration;
      const inPosition=this.kind==='trench-defense'?p.y>790&&p.y<1080&&p.x>90&&p.x<2070:distance(p,task)<task.radius;
      g.interaction=inPosition?`Hold the line · ${Math.max(0,Math.ceil(task.duration-elapsed))} s`:'Return to the ordered position';
      if(inPosition&&this.gate(task))g.completeTask(task);return;
    }
    if(task.kind==='secure'){
      const near=distance(p,task)<task.radius;
      g.interaction=near?(this.gate(task)?'Hold the captured bay':'The bay is contested — defenders are still inside'):'Reach the enemy firing trench';
      if(near&&this.gate(task)){task.progress=Math.min(task.duration,task.progress+dt);if(task.progress>=task.duration)g.completeTask(task);}
      else task.progress=Math.max(0,task.progress-dt*.2);
      g.interactionProgress=task.progress/task.duration;return;
    }
    if(task.kind==='rendezvous'&&!this.gate(task)){g.interaction=g.coop?'Assemble all three soldiers at the telephone':'Jakob and Ernst are moving along the captured trench';return;}
    g.updateStandardTasks(dt,input);
  }
  hud(){
    const g=this.game,task=g.world.tasks[g.taskIndex];
    return{commandAvailable:this.commandAvailable,officer:this.officer,order:this.order,operationStage:this.stage,
      holdRemaining:task?.kind==='hold'?Math.max(0,Math.ceil(task.duration-task.progress)):null,
      wave:{current:this.wave,total:this.totalWaves},friendlyCount:g.world.friendlies.filter(a=>a.health>0).length};
  }
}

/** Cached authored detail; paint once, then draw the same map each frame. */
export function paintWW1Map(g,world){
  if(!world.operation)return;
  for(const t of world.trenches){
    g.fillStyle='#38392e';g.fillRect(t.x-12,t.y-10,t.w+24,t.h+20);
    g.fillStyle='#292f29';g.fillRect(t.x,t.y,t.w,t.h);
    g.fillStyle='#4a4433';g.fillRect(t.x+5,t.y+12,t.w-10,t.h-24);
    g.fillStyle='#30372f';g.fillRect(t.x+7,t.y+24,t.w-14,t.h-48);
    for(let x=t.x+8;x<t.x+t.w-8;x+=22){
      g.fillStyle=(Math.floor(x/22)%3)?'#6b6047':'#796b4d';g.fillRect(x,t.center-21,16,44);
      g.fillStyle='#242b25';g.fillRect(x+4,t.center-17,2,36);
    }
    g.strokeStyle='#211f19';g.lineWidth=3;g.beginPath();g.moveTo(t.x,t.center+29);g.lineTo(t.x+t.w,t.center+29);g.stroke();
    for(let x=t.x+16;x<t.x+t.w-15;x+=76){g.fillStyle='#514936';g.fillRect(x,t.facing==='north'?t.y+24:t.y+t.h-49,48,25);g.fillStyle='#8d7952';g.fillRect(x,t.facing==='north'?t.y+24:t.y+t.h-49,48,4);}
    for(let x=t.x+20;x<t.x+t.w;x+=205){g.fillStyle='#242d2a';g.beginPath();g.ellipse(x,t.center+45,27,8,0,0,TAU);g.fill();}
  }
  for(const ladder of world.ladders){
    const y=ladder.y;g.strokeStyle='#b39b6d';g.lineWidth=5;g.beginPath();g.moveTo(ladder.x-20,y-32);g.lineTo(ladder.x-20,y+32);g.moveTo(ladder.x+20,y-32);g.lineTo(ladder.x+20,y+32);g.stroke();
    g.lineWidth=4;for(let z=-26;z<=26;z+=13){g.beginPath();g.moveTo(ladder.x-21,y+z);g.lineTo(ladder.x+21,y+z);g.stroke();}
  }
  for(const item of world.landmarks){
    g.save();g.translate(item.x,item.y);
    if(item.type==='telephone'){g.fillStyle='#64533c';g.fillRect(-22,-17,44,34);g.strokeStyle='#a18a5e';g.lineWidth=2;g.strokeRect(-22,-17,44,34);g.fillStyle='#252e29';g.fillRect(-12,-9,24,18);g.strokeStyle='#958d71';g.lineWidth=4;g.beginPath();g.moveTo(-12,-13);g.lineTo(12,-13);g.stroke();g.strokeStyle='#252e27';g.lineWidth=2;g.beginPath();g.moveTo(20,0);g.bezierCurveTo(55,9,22,55,68,45);g.stroke();}
    if(item.type==='aid'){g.fillStyle='#82785c';g.beginPath();g.moveTo(-45,24);g.lineTo(-34,-26);g.lineTo(36,-26);g.lineTo(48,24);g.closePath();g.fill();g.fillStyle='#d3c9a8';g.fillRect(-12,-19,24,24);g.fillStyle='#925646';g.fillRect(-8,-10,16,6);g.fillRect(-3,-15,6,16);}
    if(item.type==='fountain'){g.fillStyle='#3d4138';g.beginPath();g.ellipse(0,0,43,34,0,0,TAU);g.fill();g.strokeStyle='#9d9b85';g.lineWidth=8;g.stroke();g.fillStyle='#777766';g.fillRect(-8,-17,16,34);}
    if(item.type==='shellhole'){g.fillStyle='#363d33';g.beginPath();g.ellipse(0,0,62,37,-.15,0,TAU);g.fill();g.fillStyle='#454d40';g.beginPath();g.ellipse(-4,4,39,19,-.15,0,TAU);g.fill();}
    if(item.type==='post'){g.fillStyle='#a49570';g.fillRect(-20,-15,40,22);g.fillStyle='#4a4330';g.fillRect(-3,7,6,25);}
    if(item.label){g.font='600 11px system-ui, sans-serif';g.textAlign='center';g.fillStyle='#c5bb94';g.fillText(item.label,0,-31);}
    g.restore();
  }
}
