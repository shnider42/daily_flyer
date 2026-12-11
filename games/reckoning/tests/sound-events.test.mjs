import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame } from '../public/combat.mjs';

function fixture(){
  const events=[];
  const canvas={clientWidth:1000,clientHeight:650,getContext:()=>({}),getBoundingClientRect:()=>({width:1000,height:650})};
  const game=new CombatGame(canvas,{onSound:(kind,volume,detail)=>events.push({kind,volume,detail})});
  game.start({id:'sound-events',enemyCount:0,terrain:'ruins',weapon:'rifle'});
  game.world.obstacles=[];game.world.smokes=[];
  Object.assign(game.player,{x:800,y:500});
  game.squad.forEach((a,i)=>Object.assign(a,{x:400,y:750+i*90}));
  return{game,events};
}

test('weapon reports carry each shooter location and solid occlusion, while smoke stays acoustically transparent',()=>{
  const {game,events}=fixture(),ally=game.squad[0];
  Object.assign(ally,{x:400,y:500});
  game.fire(ally,Math.PI,38,'ally');
  let shot=events.findLast(e=>e.kind==='shot');
  assert.equal(shot.detail.sourceId,ally.id);
  assert.ok(shot.detail.pan<-.5);
  assert.equal(shot.detail.distanceMeters,100);
  assert.equal(shot.detail.environment,'ruins');
  assert.equal(shot.detail.occluded,false);
  game.world.smokes=[{x:600,y:500,radius:95,life:5}];
  game.fire(ally,Math.PI,38,'ally');
  assert.equal(events.findLast(e=>e.kind==='shot').detail.occluded,false);
  game.world.obstacles=[{x:590,y:450,w:35,h:100,opaque:true}];
  game.fire(ally,Math.PI,38,'ally');
  assert.equal(events.findLast(e=>e.kind==='shot').detail.occluded,true);
  game.fire(game.player,0,70,'player');
  shot=events.findLast(e=>e.kind==='shot');
  assert.equal(shot.detail.isPlayer,true);
  assert.equal(shot.detail.distanceMeters,0);
  assert.equal(shot.detail.pan,0);
});

test('bullet snaps require a real near pass, and do not play through intervening cover',()=>{
  const {game,events}=fixture();
  game.world.rng=()=>.5;
  const enemy={x:400,y:540,r:12,angle:0,suppression:0,id:'test-enemy',side:'enemy',health:80};
  game.fire(enemy,0,22,'enemy');
  let shot=events.findLast(e=>e.kind==='enemy-shot');
  assert.ok(shot.detail.nearMiss?.intensity>0);
  assert.ok(Number.isFinite(shot.detail.nearMiss.pan));
  game.world.obstacles=[{x:600,y:500,w:30,h:100,opaque:true}];
  game.fire(enemy,0,22,'enemy');
  shot=events.findLast(e=>e.kind==='enemy-shot');
  assert.equal(shot.detail.nearMiss,undefined);
  game.world.obstacles=[];enemy.y=700;
  game.fire(enemy,0,22,'enemy');
  assert.equal(events.findLast(e=>e.kind==='enemy-shot').detail.nearMiss,undefined);
});

test('reload mechanics use weapon timing without turning smoke handling into a gun reload',()=>{
  const {game,events}=fixture();
  game.player.ammo=1;game.beginReload();
  const reload=events.findLast(e=>e.kind==='reload');
  assert.equal(reload.detail.weapon,'g98');
  assert.equal(reload.detail.action,'bolt');
  assert.equal(reload.detail.duration,game.weapon.reloadTime);
  assert.equal(reload.detail.sourceId,'player');
  game.throwSmoke();
  assert.equal(events.findLast(e=>e.kind==='reload').detail,undefined);
});
