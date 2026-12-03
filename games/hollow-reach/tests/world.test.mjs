import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,getLimbPoints,WEAPONS} from '../public/world.js';

const game=()=>new Game({difficulty:'standard'});
const tick=(g,n,input={})=>{for(let i=0;i<n;i++)g.update(1/60,input);};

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
