import test from 'node:test';
import assert from 'node:assert/strict';
import {CombatGame,lineOfSight} from '../public/combat.mjs';
import {getFieldTest} from '../public/field-tests.mjs';
import {BattlefieldVisibility} from '../public/visibility.mjs';
import {getOperation} from '../public/operation-catalog.mjs';
const canvas=()=>({getContext:()=>({}),getBoundingClientRect:()=>({width:1000,height:650})});
function launch(id='squad-spacing',settings={}){const spec=getFieldTest(id),g=new CombatGame(canvas(),{settings});g.start(spec.mission,{year:spec.year,fieldTest:spec.options});return g;}
function step(g,seconds,input={}){for(let t=0;t<seconds-.001;t+=.025)g.update(.025,input);}
test('taking control preserves each existing soldier, weapon, injury, magazine and reload',()=>{
  const g=launch(),leader=g.player,second=g.squad[0],third=g.squad[1];
  Object.assign(leader,{health:78,ammo:2,reserve:23,smokes:1});Object.assign(second,{health:61,ammo:3,reserve:16,reload:1.2,cooldown:.7,smokes:0});
  const locations=g.roster.map(a=>({x:a.x,y:a.y}));
  assert.equal(g.selectSoldier(second.id),true);assert.equal(g.player,second);assert.equal(g.weapon.id,second.weapon);
  assert.equal(second.health,61);assert.equal(second.ammo,3);assert.equal(second.reserve,16);assert.equal(second.reload,1.2);
  assert.deepEqual(g.roster.map(a=>({x:a.x,y:a.y})),locations);assert.ok(g.squad.includes(leader));assert.ok(g.squad.includes(third));
  assert.equal(g.selectSoldier(leader.id),true);assert.equal(g.player.health,78);assert.equal(g.player.ammo,2);assert.equal(g.player.reserve,23);
  third.health=0;third.down=true;assert.equal(g.selectSoldier(third.id),false);
});
test('squad movement uses reachable destinations, then hold and assist keep separate roles',()=>{
  const g=launch();g.world.obstacles=[];Object.assign(g.player,{x:300,y:700});
  assert.equal(g.issueSquadOrder('move',{x:760,y:640}),true);step(g,6);
  assert.ok(g.squad.every(a=>Math.hypot(a.x-760,a.y-640)<85));assert.ok(Math.hypot(g.squad[0].x-g.squad[1].x,g.squad[0].y-g.squad[1].y)>50);
  g.issueSquadOrder('hold');const positions=g.squad.map(a=>({x:a.x,y:a.y}));step(g,2);assert.deepEqual(g.squad.map(a=>({x:a.x,y:a.y})),positions);
  const casualty=g.squad[0];casualty.health=0;casualty.down=true;assert.equal(g.issueSquadOrder('assist'),true);step(g,6);assert.ok(casualty.health>0);assert.equal(g.squadMode,'follow');
  assert.equal(g.issueSquadOrder('move',{x:NaN,y:22}),false);
});
test('opening infantry cannot give squad orders or switch; auto reload can be disabled',()=>{
  const opening=launch('ww1-occupied-trench');assert.equal(opening.issueSquadOrder('hold'),false);assert.equal(opening.cycleSoldier(),false);
  const range=launch('ww2-weapons-range',{autoReload:false});range.player.ammo=0;step(range,1,{fire:true});assert.equal(range.player.reload,0);assert.equal(range.player.ammo,0);
  range.update(.025,{reload:true});assert.ok(range.player.reload>0);
});
test('opposing armor retains its authored nationality when the battle starts',()=>{
  const operation=getOperation('kursk-1943'),g=new CombatGame(canvas());g.start(operation.mission,{year:1943});
  const soviet=g.world.vehicles.find(v=>v.model==='T-34'||v.nation==='soviet');
  assert.ok(soviet,'the opposing Soviet vehicle remains present');assert.equal(soviet.nation,'soviet');assert.equal(soviet.side,'enemy');
  assert.notEqual(soviet.weapon,'mg42');assert.ok(g.world.vehicles.some(v=>v.nation==='german'&&v.side==='ally'));
});
test('world anchored fog remembers only observed terrain and fades without revealing through a new wall',()=>{
  const world={width:960,height:720,obstacles:[],smokes:[]},observer={x:180,y:300,health:100},fog=new BattlefieldVisibility(world,{cellSize:40});
  fog.update(.02,[observer],450,lineOfSight);const tile=7*fog.cols+10;
  assert.equal(fog.explored[tile],1);const old=fog.level[tile];assert.ok(old>.5);
  world.obstacles=[{x:300,y:20,w:40,h:660,opaque:true}];fog.update(.02,[observer],450,lineOfSight,{revision:1});
  assert.equal(fog.target[tile],0);assert.ok(fog.level[tile]>0&&fog.level[tile]<old,'the old shading eases out rather than snapping');
  assert.equal(lineOfSight(world,observer,{x:420,y:300}),false,'current actor visibility is still blocked immediately');
  const hidden=new BattlefieldVisibility(world,{cellSize:40});hidden.update(.02,[observer],450,lineOfSight);assert.equal(hidden.explored[tile],0);
  assert.ok(fog.opacity(tile,.68)<hidden.opacity(tile,.68),'remembered ground remains legible');
  const count=fog.sampleCount;fog.update(.01,[observer],450,lineOfSight,{revision:1});assert.equal(fog.sampleCount,count,'a render frame does not force all visibility rays to be recomputed');
});
test('a live demolition task closes the bridge and a civilian evacuation cannot finish before its group arrives',()=>{
  const ardennes=getOperation('ardennes-1944'),g=new CombatGame(canvas());g.start({...ardennes.mission,enemyCount:0,artillery:0},{year:1944});
  for(const task of g.world.tasks.slice(0,3)){Object.assign(g.player,{x:task.x,y:task.y});assert.equal(g.completeTask(task),true);}
  assert.equal(g.world.bridges.find(b=>b.id==='main-bridge').state,'destroyed');assert.ok(g.world.obstacles.some(o=>o.id==='collapsed-main-bridge'));
  const berlin=getOperation('berlin-1945'),c=new CombatGame(canvas());c.start({...berlin.mission,enemyCount:0,artillery:0},{year:1945});
  for(const task of c.world.tasks.slice(0,2)){Object.assign(c.player,{x:task.x,y:task.y});assert.equal(c.completeTask(task),true);}
  const extract=c.world.tasks.at(-1);Object.assign(c.player,{x:extract.x,y:extract.y});
  assert.ok(c.world.civilians.every(person=>person.assisted));assert.equal(c.completeTask(extract),false);
  for(let t=0;t<110&&!c.finished;t+=.05)c.update(.05,{interact:true});
  assert.ok(c.world.civilians.every(person=>person.evacuated));assert.equal(c.finished,true);
});
