import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame } from '../public/combat.mjs';
import { getFieldTest } from '../public/field-tests.mjs';
import { WEAPON_PROFILES, resolveWeapon } from '../public/weapons.mjs';
import { CHAPTERS } from '../public/campaign.mjs';
import { normalizeSettings } from '../public/state.mjs';

const canvas=()=>({clientWidth:390,clientHeight:664,getContext:()=>({}),getBoundingClientRect:()=>({width:390,height:664})});
function launch(id){const spec=getFieldTest(id),sounds=[],outcomes=[];const game=new CombatGame(canvas(),{onSound:(kind,volume,detail)=>sounds.push({kind,volume,detail}),onComplete:r=>outcomes.push(r)});game.start(spec.mission,{year:spec.year,fieldTest:spec.options,difficulty:'story'});return{game,spec,sounds,outcomes};}
function step(game,seconds,input={}){for(let t=0;t<seconds-.0001;t+=.025)game.update(.025,input);}

test('manual cycles, self-loading cadence and burst recoil are distinct through actual held-fire input',()=>{
  const records=[];
  for(const [id,weapon] of [['ww1-rifle-range','g98'],['ww2-weapons-range','g43'],['ww2-weapons-range','mp40']]){
    const {game}=launch(id);if(weapon!=='g98')assert.equal(game.setWeapon(weapon),true);
    game.world.enemies=[];step(game,1.1,{fire:true,aimActive:true,aimAngle:Math.PI});
    records.push({weapon,shots:game.stats.shotsFired,recoil:game.player.recoil});
    const shots=game.stats.shotsFired;game.pause(true);step(game,2,{fire:true});assert.equal(game.stats.shotsFired,shots);
  }
  assert.equal(records[0].shots,1);assert.ok(records[1].shots>=3);assert.ok(records[2].shots>=8);
  assert.ok(records[2].recoil>records[1].recoil,'long automatic bursts need more recovery than deliberate semi-auto fire');
});

test('range targets and companions do not steal the test; resets restore the same actors without completing a mission',()=>{
  const {game,spec,sounds,outcomes}=launch('ww2-weapons-range');const initial=game.world.enemies.map(a=>[a.x,a.y,a.health]);
  game.world.enemies[0].health=0;game.world.enemies[0].down=true;game.recordCasualty(game.world.enemies[0],'bullet',.5);
  step(game,10,{interact:true});assert.equal(game.player.health,100);assert.equal(sounds.filter(s=>s.kind==='enemy-shot').length,0);
  assert.equal(outcomes.length,0);assert.equal(game.finished,false);assert.equal(game.world.tasks.length,0);
  assert.equal(game.resetPracticeTargets(),true);assert.deepEqual(game.world.enemies.map(a=>[a.x,a.y,a.health]),initial);assert.equal(game.corpses.length,0);
  assert.equal(game.setWeapon('g98'),false);assert.equal(game.setWeapon('mp40'),true);assert.equal(game.player.ammo,32);
  const location={x:game.player.x,y:game.player.y};assert.deepEqual(location,game.world.spawn);assert.equal(spec.mission.weapon,'g43','switching live equipment must not mutate the launch definition');
});

test('quiet barrage starts promptly with actual impacts and no infantry attack or campaign outcome',()=>{
  const {game,outcomes,sounds}=launch('ww1-rolling-barrage');step(game,20);
  assert.ok(game.world.friendlies.length>=20);assert.equal(game.world.enemies.length,0);assert.equal(game.squad.length,0);
  assert.ok(game.bombardment.bursts>=1);assert.ok(game.bombardment.farImpacts>0);assert.ok(sounds.some(s=>s.kind==='barrage-rumble'));
  assert.equal(sounds.filter(s=>s.kind==='whistle').length,0,'an artillery-only test must not announce fictional infantry attacks');
  assert.equal(outcomes.length,0);assert.equal(game.finished,false);
});

test('gallery samples stay fixed across restart, pause their ages, and preserve intact recoverable wounds',()=>{
  const {game}=launch('casualty-gallery'),other=launch('casualty-gallery').game;
  assert.deepEqual(game.corpses,other.corpses);assert.equal(game.corpses.length,6);
  assert.ok(game.corpses[4].detached.length>0);assert.equal(game.corpses[5].lethal,false);assert.equal(game.corpses[5].detached.length,0);
  const ages=game.corpses.map(b=>b.age);game.pause(true);step(game,2);assert.deepEqual(game.corpses.map(b=>b.age),ages);
  assert.equal(normalizeSettings({casualtyDetail:'reduced'}).casualtyDetail,'reduced');assert.equal(normalizeSettings({casualtyDetail:'unknown'}).casualtyDetail,'full');
});

test('live close blasts create lethal visual records while squad casualties remain recoverable',()=>{
  const {game}=launch('squad-spacing');game.world.obstacles=[];
  const enemy={id:'close-blast',x:700,y:500,r:12,health:80,angle:.3,side:'enemy',nation:'american',down:false};
  game.world.enemies=[enemy];Object.assign(game.squad[0],{x:700,y:500,health:40});
  game.explode({x:700,y:500,radius:76});
  assert.equal(enemy.health,0);assert.equal(game.corpses.length,1);assert.equal(game.corpses[0].cause,'blast');assert.equal(game.corpses[0].lethal,true);
  assert.equal(game.squad[0].health,0);assert.equal(game.squad[0].down,true);
  assert.equal(game.corpses.filter(body=>body.side==='ally').length,0,'revivable squadmates do not become permanent death records');
  Object.assign(game.player,{x:700,y:500});step(game,2.5,{interact:true});assert.ok(game.squad[0].health>0);
});

test('mobile camera and mouse mapping share the same usable frame after movement and a viewport change',()=>{
  const {game}=launch('squad-spacing');game.setViewLayout({touch:true,insets:{top:70,bottom:220,left:12,right:12}});
  const before=game.worldToScreen(game.player);step(game,1,{moveX:.4,moveY:-.3});const after=game.worldToScreen(game.player);
  assert.ok(Math.hypot(before.x-after.x,before.y-after.y)<.001);assert.ok(after.y>70&&after.y<444);
  const mapped=game.screenToWorld(after.x,after.y);assert.ok(Math.hypot(mapped.x-game.player.x,mapped.y-game.player.y)<.001);
  game.viewport={w:844,h:390,dpr:1};game.setViewLayout({touch:true,insets:{top:60,bottom:150}});const rotated=game.worldToScreen(game.player);
  assert.ok(rotated.y>60&&rotated.y<240);assert.equal(rotated.x,422);
});

test('campaign equipment is explicitly period separated without turning every WWII rifle into an automatic',()=>{
  assert.equal(resolveWeapon({weapon:'carbine',seed:193909}).id,'kar98k');assert.equal(resolveWeapon({operation:'trench-defense'}).id,'g98');
  const later=CHAPTERS.filter(c=>c.year>=1939&&c.mission).map(c=>resolveWeapon(c.mission,{year:c.year}));
  assert.ok(later.some(p=>p.id==='kar98k'));assert.ok(later.some(p=>p.id==='g43'));assert.ok(later.some(p=>p.id==='mp40'));
  assert.equal(WEAPON_PROFILES.kar98k.capacity,5);assert.equal(WEAPON_PROFILES.g43.capacity,10);assert.equal(WEAPON_PROFILES.mp40.capacity,32);
  assert.ok(WEAPON_PROFILES.mp40.range<WEAPON_PROFILES.kar98k.range);
});

test('range targets and gallery bodies are visible immediately above the landscape controls',()=>{
  for(const id of ['ww1-rifle-range','ww2-weapons-range','casualty-gallery']){
    const {game}=launch(id);game.viewport={w:844,h:390,dpr:1};game.setViewLayout({touch:true,insets:{top:60,bottom:150,left:12,right:12}});
    const subjects=id==='casualty-gallery'?game.corpses:game.world.enemies;
    for(const actor of subjects){const point=game.worldToScreen(actor);assert.ok(point.y>=76&&point.y<=224,`${id}: subject starts under controls at ${point.y}`);assert.ok(point.x>40&&point.x<804);}
  }
});

test('WWII opponents fire bounded bursts, exhaust a magazine and pause to reload',()=>{
  const {game,sounds}=launch('ww2-ruins-contact');game.squad=[];game.world.obstacles=[];game.player.health=10000;
  const enemy=game.world.enemies[0];Object.assign(enemy,{x:game.player.x+220,y:game.player.y,weapon:'mp40',weaponClass:'automatic',ammo:2,cooldown:0,burstRemaining:0});game.world.enemies=[enemy];
  step(game,.5);assert.equal(enemy.ammo,0);const shots=sounds.filter(s=>s.kind==='enemy-shot').length;assert.equal(shots,2);
  assert.ok(enemy.reload>0);step(game,1);assert.equal(sounds.filter(s=>s.kind==='enemy-shot').length,shots);
  step(game,4);assert.ok(sounds.filter(s=>s.kind==='enemy-shot').length>shots);assert.ok(enemy.ammo<32);
});
