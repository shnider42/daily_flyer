import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,getLimbPoints,WEAPONS,REMAINS_LIMITS} from '../public/world.js';

const game=()=>new Game({difficulty:'standard'});
const tick=(g,n,input={})=>{for(let i=0;i<n;i++)g.update(1/60,input);};

test('fallen enemies settle against geometry, persist and only drop loot once',()=>{
  const g=game();g.enemies=[];g.props=[];g.player.x=790;g.player.y=1640;
  const e=g.spawnEnemy('slasher',864,1640,{a:0});
  g.damageEnemy(e,1000,'body',{source:'kinetic'});const drops=g.pickups.length;
  assert.equal(e.dead,true);assert.equal(e.remains.settled,false);assert.ok(e.remains.vx>0);
  tick(g,60);assert.equal(e.remains.settled,true);assert.ok(e.x<875,'the closed airlock stops the corpse center');
  const x=e.x,y=e.y,a=e.a;tick(g,120);
  assert.equal(e.x,x);assert.equal(e.y,y);assert.equal(e.a,a);assert.ok(g.enemies.includes(e));
  g.killEnemy(e);assert.equal(g.stats.kills,1);assert.equal(g.pickups.length,drops);
  assert.equal(g.events.filter(event=>event.name==='bodyfall').length,1);
});

test('detached limbs settle and survive decorative decal pressure within a fixed budget',()=>{
  const g=game();g.enemies=[];g.props=[];
  const e=g.spawnEnemy('brute',540,1680,{a:0});g.damageEnemy(e,90,'armL');
  const limb=g.decals.find(d=>d.kind==='limb');assert.ok(limb);assert.equal(limb.settled,false);
  tick(g,60);assert.equal(limb.settled,true);assert.ok(Number.isFinite(limb.x)&&Number.isFinite(limb.y));
  for(let i=0;i<600;i++)g.addDecal({kind:'blood',x:400+i%100,y:1700,scale:.2,angle:0});
  assert.ok(g.decals.includes(limb));assert.equal(g.decals.length,REMAINS_LIMITS.decals);
  for(let i=0;i<500;i++)g.effect('spray',400,1700,.5);
  assert.equal(g.effects.length,REMAINS_LIMITS.effects);
});

test('corpse stomps have finite aftermath and cannot farm kills or ammunition',()=>{
  const g=game();g.enemies=[];g.props=[];g.player.x=400;g.player.y=1700;
  const e=g.spawnEnemy('slasher',455,1700,{a:0});g.killEnemy(e);const count=g.pickups.length;
  for(let i=0;i<8;i++){g.player.stompCooldown=0;g.stomp();}
  assert.equal(e.remains.crush,2);assert.equal(g.stats.kills,1);assert.equal(g.pickups.length,count);
  assert.equal(g.events.filter(event=>event.name==='body_crush').length,2);
  const saved=g.save(),restored=new Game({saved}),r=restored.enemies.find(enemy=>enemy.id===e.id);
  assert.equal(r.remains.crush,2);assert.equal(r.dead,true);assert.equal(r.remains.settled,true);
});

test('v2 saves gain environmental crew bodies once without changing existing state',()=>{
  const g=game();g.killEnemy(g.enemies[0]);g.pickups[0].collected=true;g.props[0].removed=true;
  const saved=g.save();saved.contentVersion=2;saved.props=saved.props.filter(p=>p.expansion!==3);
  delete saved.enemies[0].remains;
  const loaded=new Game({saved}),again=new Game({saved:loaded.save()});
  assert.equal(loaded.props.filter(p=>p.kind==='body').length,9);
  assert.equal(again.props.filter(p=>p.kind==='body').length,9);
  assert.equal(loaded.enemies[0].dead,true);assert.equal(loaded.enemies[0].remains.settled,true);
  assert.equal(loaded.pickups[0].collected,true);assert.equal(loaded.props[0].removed,true);
  assert.ok(loaded.props.filter(p=>p.kind==='body').every(p=>!p.solid&&loaded.isFloor(p.x,p.y)));
});

test('footsteps carry floor material and the reload-ready cue follows the real ammunition transfer',()=>{
  const g=game();g.enemies=[];g.events=[];
  g.update(1/60,{moveX:1});const step=g.events.find(e=>e.name==='footstep');
  assert.equal(step.material,'rubber');assert.equal(step.environment,'medical');
  assert.equal(g.surfaceAt(1300,560),'grate');assert.equal(g.surfaceAt(2200,800),'metal');
  g.player.ammo[0]=0;g.player.reserve[0]=10;g.events=[];g.reload();
  tick(g,80);assert.equal(g.player.ammo[0],0);assert.equal(g.events.some(e=>e.name==='reload_latch'),false);
  tick(g,30);assert.equal(g.player.ammo[0],10);assert.equal(g.events.filter(e=>e.name==='reload_latch').length,1);
});

test('combat confirmations require current sight and never report hidden blast victims',()=>{
  const g=game();g.enemies=[];g.player.x=820;g.player.y=1640;g.player.a=0;g.events=[];
  const e=g.spawnEnemy('brute',1040,1640,{a:Math.PI});
  g.damageEnemy(e,80,'legL',{source:'explosion'});
  assert.equal(g.combatFeedback,null);assert.equal(g.events.some(e=>e.type==='message'&&/That worked/.test(e.text)),false);
  g.damageEnemy(e,1000,'body',{source:'explosion'});
  assert.equal(g.combatFeedback,null);assert.equal(g.events.some(e=>e.type==='message'&&/It is down/.test(e.text)),false);
  g.doors.find(d=>d.id==='medbay').open=true;
  const visible=g.spawnEnemy('slasher',1100,1640,{a:0});g.damageEnemy(visible,42,'legL',{source:'shot'});
  assert.match(g.combatFeedback.text,/LEG SEVERED/);assert.equal(g.combatFeedback.tone,'success');
  g.killEnemy(visible);assert.equal(g.combatFeedback.text,'HOSTILE DOWN');
  tick(g,100);assert.equal(g.combatFeedback,null);
});

test('acid impact identifies itself separately from blood particles',()=>{
  const g=game();g.enemies=[];
  g.projectiles.push({kind:'spit',x:360,y:1380,px:360,py:1380,vx:0,vy:-300,life:2,damage:10});
  tick(g,12);
  const splash=g.effects.find(e=>e.material==='acid');assert.ok(splash);assert.equal(splash.gore,false);
});

test('station movement respects floors and the locked first door',()=>{
  const g=game();g.enemies=[];g.player.x=850;g.player.y=1640;tick(g,120,{moveX:1,moveY:0});
  assert.ok(g.player.x<885);assert.equal(g.nearby?.id,'medbay');g.interact();
  assert.equal(g.doors.find(d=>d.id==='medbay').open,true);tick(g,120,{moveX:1,moveY:0});assert.ok(g.player.x>1050);
  g.player.x=200;g.player.y=1400;tick(g,120,{moveX:0,moveY:-1});assert.ok(g.player.y>=1370);
});

test('limb hit geometry is distinct, severing affects state and is counted once',()=>{
  const g=game(),e=g.enemies[0];e.dormant=false;e.a=0;
  const points=getLimbPoints(e);assert.equal(points.length,4);assert.ok(points[0].y<e.y);assert.ok(points[2].x<e.x);
  g.damageEnemy(e,42,'legL');assert.equal(e.limbs.legL,0);assert.equal(g.stats.severed,1);assert.equal(e.dead,false);
  g.damageEnemy(e,42,'legL');assert.equal(g.stats.severed,1);
  g.damageEnemy(e,42,'armR');assert.equal(e.dead,true);assert.equal(g.stats.kills,1);
});

test('severed legs lower enemy movement and torso shots are inefficient',()=>{
  const a=game(),b=game();a.enemies=[];b.enemies=[];
  const ea=a.spawnEnemy('slasher',450,1700,{alert:true}),eb=b.spawnEnemy('slasher',450,1700,{alert:true});
  a.player.x=b.player.x=650;a.player.y=b.player.y=1700;ea.limbs.legL=ea.limbs.legR=0;
  tick(a,30);tick(b,30);assert.ok(ea.x<eb.x-10);
  const c=game(),e=c.enemies[0];const before=e.hp;c.damageEnemy(e,42,'body');assert.ok(before-e.hp<20);
});

test('shot cannot reach enemy through wall and consumes exactly one cell',()=>{
  const g=game();g.enemies=[];const e=g.spawnEnemy('slasher',360,1300,{alert:true});
  g.player.x=360;g.player.y=1450;g.player.a=-Math.PI/2;g.fire();
  assert.equal(e.hp,e.maxHp);assert.equal(g.player.ammo[0],WEAPONS[0].capacity-1);assert.equal(g.stats.shots,1);
});

test('reload is delayed and conserves ammunition',()=>{
  const g=game();g.enemies=[];g.player.ammo[0]=3;g.player.reserve[0]=5;g.reload();
  assert.equal(g.player.ammo[0],3);tick(g,120);assert.equal(g.player.ammo[0],8);assert.equal(g.player.reserve[0],0);
});

test('progress requires power, key and tram; departure has a finite ending',()=>{
  const g=game();g.enemies=[];
  g.player.x=2480;g.player.y=1360;g.interact();assert.equal(g.progress,0);
  g.player.x=1660;g.player.y=250;g.interact();assert.equal(g.power,true);assert.equal(g.progress,1);assert.ok(g.doors.find(d=>d.id==='records').locked===false);
  g.player.x=2480;g.player.y=1360;g.interact();assert.equal(g.progress,2);
  g.player.x=2650;g.player.y=690;g.interact();assert.equal(g.progress,3);assert.equal(g.tramTimer,42);
  g.enemies=[];g.flags.wave1=g.flags.wave2=g.flags.wave3=true;g.player.x=2100;g.player.y=800;tick(g,2600);assert.equal(g.tramTimer,0);assert.ok(g.doors.find(d=>d.id==='tram').open);
  g.player.x=3230;g.player.y=790;g.interact();assert.equal(g.phase,'complete');
});

test('checkpoint serialization preserves progress, damage, loot and ammunition',()=>{
  const g=game();g.player.x=1660;g.player.y=250;g.interact();g.player.hp=64;g.player.ammo[0]=2;g.pickups[0].collected=true;
  const e=g.enemies[0];e.limbs.armL=0;const saved=g.save(),restored=new Game({saved});
  assert.equal(restored.player.hp,64);assert.equal(restored.player.ammo[0],2);assert.equal(restored.progress,1);
  assert.equal(restored.enemies[0].limbs.armL,0);assert.equal(restored.pickups[0].collected,true);
  restored.player.hp=1;assert.equal(saved.player.hp,64);
});

test('kinesis selects a canister and second use launches a projectile',()=>{
  const g=game();g.enemies=[];g.player.x=1400;g.player.y=1600;g.player.a=0;g.kinesis();
  assert.equal(g.player.heldProp?.kind,'canister');g.kinesis();assert.equal(g.player.heldProp,null);assert.ok(g.projectiles.some(p=>p.kind==='kinetic'&&p.explosive));
});

test('stasis respects charge, aim and nearby enemies',()=>{
  const g=game();g.enemies=[];g.player.x=400;g.player.y=1700;g.player.a=0;const e=g.spawnEnemy('slasher',550,1700);
  g.stasis();assert.equal(g.player.stasis,66);assert.ok(e.stasis>5);
});

test('every authored spawn fits the station and terminals are reachable',()=>{
  const g=game();const sizes={slasher:22,skitter:15,spitter:21,brute:26};
  for(const e of g.enemies)assert.ok(g.canOccupy(e.x,e.y,sizes[e.type]),`${e.id} is blocked`);
  for(const d of g.doors)d.open=true;
  for(const t of g.terminals)assert.ok(g._path(360,1660,t.x,t.y).length>0,`${t.id} is unreachable`);
});

test('untargeted stasis cannot jump through a wall',()=>{
  const g=game();g.enemies=[];g.player.x=1300;g.player.y=1350;g.player.a=Math.PI;
  const e=g.spawnEnemy('slasher',1010,1350,{alert:true});g.stasis();assert.equal(e.stasis,0);
});

test('real cutter geometry rewards a limb shot over center mass',()=>{
  const make=()=>{const g=game();g.props=[];g.enemies=[];g.player.x=400;g.player.y=1700;const e=g.spawnEnemy('slasher',650,1700,{a:Math.PI});return {g,e};};
  const body=make();body.g.player.a=0;body.g.fire();assert.equal(body.g.stats.severed,0);assert.ok(body.e.hp>80);
  const limb=make();limb.g.player.a=Math.atan2(39,250);limb.g.fire();assert.ok(limb.g.stats.severed>=1);assert.ok(limb.e.hp<50);
});

test('objective path previews the route through unopened airlocks',()=>{
  const g=game();const path=g.navigationPath();assert.ok(path.length>40);assert.ok(path.at(-1).y<400);
});

test('locator respects still-locked shortcuts when finding the archive',()=>{
  const g=game();g.player.x=1660;g.player.y=250;g.interact();
  const path=g.navigationPath();assert.ok(path.some(p=>p.y>1500));assert.ok(!path.some(p=>p.x>1800&&p.x<1900&&p.y>800&&p.y<960));
});

test('an alerted enemy with no evidence cannot track a player behind a closed bulkhead',()=>{
  const g=game();g.enemies=[];g.player.x=1100;g.player.y=1640;
  const e=g.spawnEnemy('slasher',800,1640,{a:0,alert:true});
  tick(g,30);assert.equal(e.lastKnown,null);assert.equal(e.alert,false);assert.equal(e.x,800);
});

test('losing sight pursues the last seen point instead of the current hidden position',()=>{
  const g=game();g.enemies=[];g.player.x=835;g.player.y=1640;
  const e=g.spawnEnemy('slasher',780,1640,{a:0});g._updateEnemies(1/60);
  assert.equal(e.awareness,'pursue');assert.equal(e.lastKnown.x,835);
  g.player.x=1100;g.player.y=1640;g._updateEnemies(1/60);
  assert.equal(e.lastKnown.x,835);assert.notEqual(e.lastKnown.x,g.player.x);
});

test('tall machinery blocks enemy perception while low furniture does not',()=>{
  const g=game();g.enemies=[];g.props=[{kind:'machinery',x:510,y:1700,w:80,h:180,solid:true}];g.player.x=350;g.player.y=1700;
  const e=g.spawnEnemy('slasher',650,1700,{a:Math.PI});g._updateEnemies(1/60);assert.equal(e.alert,false);
  g.props[0].kind='bed';g._updateEnemies(1/60);assert.equal(e.awareness,'pursue');
});

test('quiet walking can pass outside a creature facing away but sprinting is heard',()=>{
  const make=()=>{const g=game();g.enemies=[];g.player.x=350;g.player.y=1700;const e=g.spawnEnemy('slasher',550,1700,{a:0});return {g,e};};
  const walking=make();walking.g.update(1/60,{moveY:1});assert.equal(walking.e.alert,false);
  const running=make();running.g.update(1/60,{moveY:1,sprint:true});assert.equal(running.e.awareness,'investigate');assert.equal(running.e.lastKnown.x,350);
});

test('sound investigation goes to the sound source, then settles without new evidence',()=>{
  const g=game();g.enemies=[];g.player.x=1500;g.player.y=1600;const e=g.spawnEnemy('slasher',450,1700,{a:0});
  g.makeNoise(400,1700,300,'impact');g._updateEnemies(1/60);
  assert.deepEqual(e.lastKnown,{x:400,y:1700});assert.equal(e.awareness,'investigate');
  tick(g,700);assert.equal(e.alert,false);assert.equal(e.lastKnown,null);assert.ok(e.x<470);
});

test('vent breaches give a warning, emerge once and do not spawn on the player',()=>{
  const g=game();g.enemies=[];g.player.x=550;g.player.y=1700;g.events=[];
  assert.equal(g._queueBreach('test','slasher',550,1700,'vent0',{delay:2.8}),true);
  tick(g,200);assert.equal(g.enemies.length,0);assert.equal(g.flags['breach-test'],'warning');
  assert.ok(g.events.some(e=>e.type==='sound'&&e.name==='vent_warning'));
  g.player.x=350;g.player.y=1700;g.update(1/60);assert.equal(g.enemies.length,1);assert.ok(g.enemies[0].emerging>0);
  assert.equal(g._queueBreach('test','slasher',550,1700,'vent0'),false);
  tick(g,100);assert.equal(g.enemies.length,1);assert.equal(g.events.filter(e=>e.type==='sound'&&e.name==='vent_breach').length,1);
});

test('every authored breach location fits an enemy and remains inside the walkable station',()=>{
  const g=game();
  for(const [type,x,y] of [['slasher',1140,960],['skitter',1680,900],['slasher',2530,1500],['skitter',3340,140],['slasher',2090,280],['slasher',2080,900],['skitter',2790,980],['spitter',2110,620],['slasher',2350,1090],['brute',2760,800]]){
    const r={slasher:22,skitter:15,spitter:21,brute:26}[type];assert.ok(g.canOccupy(x,y,r),`${type} at ${x},${y} is blocked`);
  }
});

test('optional route needs coolant, rewards once, accelerates tram and changes the ending',()=>{
  const g=game();g.enemies=[];g.player.x=1660;g.player.y=250;g.interact();g.player.x=2480;g.player.y=1360;g.interact();
  g.player.x=2120;g.player.y=170;g.interact();assert.ok(!g.flags.relay);assert.equal(g.sideObjective.x,3290);
  g.player.x=3290;g.player.y=160;g.interact();assert.equal(g.flags.coolant,true);assert.equal(g.player.maxStasis,120);
  g.interact();assert.equal(g.player.maxStasis,120);
  g.player.x=2120;g.player.y=170;g.interact();assert.equal(g.flags.relay,true);assert.equal(g.sideObjective.complete,true);
  g.player.x=2650;g.player.y=690;g.interact();assert.equal(g.tramTimer,30);
  g.tramTimer=0;g.player.x=3230;g.player.y=790;g.interact();assert.equal(g.phase,'complete');assert.match(g.commsLog.at(-1).text,/Eighty-three/);
});

test('coolant capacitor and cargo reinforcement stack in either order',()=>{
  const upgrade=(g,id)=>{const t=g.terminals.find(t=>t.id===id);g.player.x=t.x;g.player.y=t.y;g.interact();};
  for(const order of [['coolant','upgrade'],['upgrade','coolant']]){const g=game();g.enemies=[];g.power=true;for(const id of order)upgrade(g,id);assert.equal(g.player.maxStasis,140);}
});

test('legacy saves gain the optional wing without resurrecting enemies or collected loot',()=>{
  const g=game();g.enemies[0].dead=true;g.enemies[0].hp=0;g.pickups[0].collected=true;g.progress=2;g.power=true;g.player.ammo[0]=3;
  const saved=g.save();delete saved.contentVersion;delete saved.pendingBreaches;delete saved.commsLog;
  for(const key of ['enemies','props','pickups','doors','terminals','logs'])saved[key]=saved[key].filter(o=>o.expansion!==2);
  const loaded=new Game({saved});assert.equal(loaded.progress,2);assert.equal(loaded.player.ammo[0],3);assert.equal(loaded.enemies[0].dead,true);assert.equal(loaded.pickups[0].collected,true);
  assert.equal(loaded.doors.find(d=>d.id==='relay').locked,false);assert.ok(loaded.terminals.some(t=>t.id==='coolant'));assert.ok(loaded.enemies.some(e=>e.id==='exp-relay-slasher'));
  const next=loaded.spawnEnemy('slasher',550,1700);assert.equal(new Set(loaded.enemies.map(e=>e.id)).size,loaded.enemies.length);assert.ok(next.id);
  const twice=new Game({saved:loaded.save()});assert.equal(twice.enemies.length,loaded.enemies.length);assert.equal(twice.pickups.length,loaded.pickups.length);
});

test('saved warnings resume with reaction time and comms history stays bounded',()=>{
  const g=game();g.enemies=[];g._queueBreach('save-test','slasher',550,1700,'vent0',{delay:2.8});g.pendingBreaches[0].remaining=.01;
  for(let i=0;i<50;i++)g.message(`record ${i}`,'ORA');assert.equal(g.commsLog.length,40);
  const restored=new Game({saved:g.save()});assert.ok(restored.pendingBreaches[0].remaining>=1.6);assert.equal(restored.commsLog.length,40);assert.ok(restored.commsLog.some(e=>e.text==='record 49'));
  tick(restored,30);assert.equal(restored.enemies.length,0);tick(restored,80);assert.equal(restored.enemies.length,1);
});

test('danger responds to confirmed sight and recent harm, not hidden alert state',()=>{
  const g=game();g.enemies=[];g.player.x=800;g.player.y=1640;g.player.a=0;const e=g.spawnEnemy('slasher',1100,1640,{alert:true,a:Math.PI});
  g._updatePerceivedDanger(.1);assert.equal(g.danger,0);
  g.doors.find(d=>d.id==='medbay').open=true;g._updatePerceivedDanger(.1);assert.ok(g.danger>0);
  const before=g.danger;g.doors.find(d=>d.id==='medbay').open=false;g._updatePerceivedDanger(.1);assert.ok(g.danger>0&&g.danger<before);
  g._perceivedDanger=0;g.hurt(5,e.x,e.y);g._updatePerceivedDanger(.1);assert.ok(g.danger>=.75);
});

test('medical save does not disclose an alerted enemy hidden behind a tall partition',()=>{
  const g=game();g.enemies=[];g.player.x=1230;g.player.y=1790;
  g.props.push({id:'test-partition',kind:'machinery',x:1340,y:1790,w:40,h:220,solid:true});
  g.spawnEnemy('slasher',1430,1790,{alert:true});g.events=[];g.interact();
  assert.ok(g.events.some(e=>e.type==='checkpoint'));assert.ok(!g.events.some(e=>e.text?.includes('safety lock')));
});

test('nearby terminal and door prompts require a clear physical view',()=>{
  const g=game();g.enemies=[];g.player.x=1200;g.player.y=1790;
  g.props.push({id:'test-partition',kind:'machinery',x:1217,y:1790,w:8,h:90,solid:true});
  assert.notEqual(g.nearby?.id,'save');
  g.props.pop();assert.equal(g.nearby?.id,'save');
  g.player.x=850;g.player.y=1640;g.props.push({id:'test-door-screen',kind:'machinery',x:870,y:1640,w:8,h:160,solid:true});
  assert.notEqual(g.nearby?.id,'medbay');g.props.pop();assert.equal(g.nearby?.id,'medbay');
});

test('the optional wing is reachable after authorization and remains optional for escape',()=>{
  const g=game();g.enemies=[];g.player.x=1660;g.player.y=250;g.interact();g.player.x=2480;g.player.y=1360;g.interact();
  const path=g._path(2380,800,3290,160,17,{doors:'locked'});assert.ok(path.length>0);assert.ok(path.some(p=>p.y<300&&p.x>2900));
  assert.equal(g.progress,2);assert.equal(g.objective.x,2650);assert.equal(g.flags.relay,undefined);
});

test('airlock interaction cannot reach around the corner of its approach corridor',()=>{
  const g=game();for(const [x,y,id] of [[1250,441,'reactor'],[2280,1012,'transit'],[2812,720,'tram'],[2320,324,'relay'],[2614,280,'coolant']]){
    g.player.x=x;g.player.y=y;assert.notEqual(g.nearby?.id,id,`${id} prompt reached around a corner`);
  }
});
