import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../public/campaign.mjs';
import { OPERATIONS, createOperationMission } from '../public/operation-catalog.mjs';
import { createTheaterWorld } from '../public/theater-worlds.mjs';
import { prepareBattlefield, damageBattlefield, completeBattlefieldTask, updateBattlefield, vantageAt } from '../public/battlefield.mjs';
import { seededRandom, isWalkable, findPath, lineOfSight, segmentRectHit } from '../public/combat.mjs';
import { WEAPON_PROFILES } from '../public/weapons.mjs';

const palette={ground:'#68794e',light:'#94a16e',dark:'#344d31',mud:'#817253',green:'#3c6140',roof:'#71645a',wall:'#b6b099',sky:'#d6dcba'};
const build=m=>{const w=createTheaterWorld(m,seededRandom(m.seed||m.id),palette);if(w)prepareBattlefield(w,m);return w;};
const missionList=[...CHAPTERS.flatMap(c=>[c.mission,c.alternateMission,c.lateMission].filter(Boolean).map(m=>({...m,year:c.year}))),...OPERATIONS.map(o=>createOperationMission(o.id))];

test('every WWII campaign route and optional theatre has reachable, distinct authored stages',()=>{
  let checked=0;
  for(const m of missionList){if(m.year<1939)continue;const w=build(m);assert.ok(w,`${m.id}: authored world`);assert.ok(w.width>=2600&&w.height>=1800,`${m.id}: larger layout`);let from=w.spawn;assert.ok(isWalkable(w,from.x,from.y,13),`${m.id}: spawn`);
    for(const t of w.tasks){assert.ok(isWalkable(w,t.x,t.y,13),`${m.id}: ${t.label} is walkable`);assert.ok(Math.hypot(t.x-from.x,t.y-from.y)>55,`${m.id}: distinct stage ${t.label}`);const path=findPath(w,from,t,13);assert.ok(path.length,`${m.id}: reachable ${t.label} from ${from.x},${from.y}`);const end=path.at(-1);assert.ok(Math.hypot(end.x-t.x,end.y-t.y)<1,`${m.id}: path attaches to task`);from=t;}
    for(const e of w.enemies){assert.ok(WEAPON_PROFILES[e.weapon],`${m.id}: actual profile ${e.weapon}`);assert.ok(WEAPON_PROFILES[e.weapon].firstYear<=m.year,`${m.id}: period loadout`);assert.ok(Math.hypot(e.x-w.spawn.x,e.y-w.spawn.y)>=430,`${m.id}: initial safe distance`);}
    for(const road of w.roads)for(let i=1;i<road.points.length;i++)for(const roof of w.obstacles.filter(o=>o.type==='house'))assert.equal(segmentRectHit(road.points[i-1],road.points[i],roof,road.width/2),null,`${m.id}: road avoids roof at ${roof.x},${roof.y}`);
    assert.ok(w.enemies.some(e=>Math.hypot(e.x-w.spawn.x,e.y-w.spawn.y)<550),`${m.id}: initial contact within view distance`);checked++;
  }
  assert.ok(checked>=19);
});

test('opening WWI and isolated fixtures keep their own authored geometry',()=>{
  assert.equal(build({id:'wire-1918',year:1918,operation:'trench-defense'}),null);
  assert.equal(build({id:'field-test:range',year:1944,fieldTestId:'range'}),null);
});

test('France 1940 and Poland 1939 use national defenders, not default American weapons',()=>{
  const france=build({id:'france-relay',year:1940,enemyCount:12});assert.ok(france.enemies.every(e=>e.nation==='french'));assert.ok(france.enemies.every(e=>['berthier','chauchat'].includes(e.weapon)));
  const poland=build({id:'poland-bridge',year:1939,enemyCount:12});assert.ok(poland.enemies.every(e=>e.nation==='polish'));assert.ok(poland.enemies.every(e=>['wz29','wz28'].includes(e.weapon)));
});

test('destroyed masonry opens collision and sight; remains are finite visual debris',()=>{
  const w={width:800,height:600,spawn:{x:80,y:300},palette,rng:seededRandom(1),obstacles:[{id:'wall',x:350,y:100,w:25,h:400,type:'wall',opaque:true,seed:.2}],smokes:[],enemies:[],tasks:[]};prepareBattlefield(w);
  assert.equal(isWalkable(w,362,300,13),false);assert.equal(lineOfSight(w,{x:200,y:300},{x:500,y:300}),false);
  const outcome=damageBattlefield(w,{x:360,y:300,radius:150,power:400});assert.equal(outcome.destroyed,1);assert.equal(isWalkable(w,362,300,13),true);assert.equal(lineOfSight(w,{x:200,y:300},{x:500,y:300}),true);assert.equal(w.rubble.length,1);
});

test('Ardennes bridge demolition changes navigation and preserves a real alternate crossing',()=>{
  const w=build(createOperationMission('ardennes-1944')),bridge=w.bridges.find(b=>b.id==='main-bridge');const across={x:bridge.waterX+bridge.waterW/2,y:bridge.y+bridge.h/2};assert.equal(isWalkable(w,across.x,across.y),true);
  const actor={...across,path:[{x:100,y:100}],health:80};const task=w.tasks.find(t=>t.bridgeAction==='demolish');assert.ok(Math.hypot(task.x-across.x,task.y-across.y)<250,'control is beside its bridge');const result=completeBattlefieldTask(w,task,{actors:[actor]});assert.equal(result.changed,true);assert.equal(bridge.state,'destroyed');assert.equal(isWalkable(w,across.x,across.y),false);assert.equal(isWalkable(w,actor.x,actor.y),true,'no actor stranded in collapsed span');
  const extract=w.tasks.at(-1),path=findPath(w,task,extract,13);assert.ok(path.length,'rear route remains reachable');assert.ok(path.some(p=>p.y>1300),'route uses the southern crossing');assert.equal(completeBattlefieldTask(w,task).changed,false,'demolition is idempotent');
});

test('civilian evacuation is completed only by reaching shelter, not by opening the passage',()=>{
  const w=build(createOperationMission('berlin-1945')),task=w.tasks.find(t=>t.civilianAction);completeBattlefieldTask(w,task);assert.ok(w.civilians.length);assert.ok(w.civilians.every(c=>c.assisted&&!c.evacuated));
  for(let i=0;i<2000;i++)updateBattlefield(w,.1,{time:i*.1,player:{x:30,y:30},isWalkable,findPath});assert.ok(w.civilians.every(c=>c.evacuated),'all residents can reach actual extraction');
});

test('Carentan uses airborne infantry on the ground; June 6 Normandy has a landing event',()=>{
  const carentan=build(createOperationMission('carentan-1944'));assert.equal(carentan.airEvents.some(e=>e.kind==='paratroopers'),false);assert.ok(carentan.vantageZones.length);const z=carentan.vantageZones[0];assert.equal(vantageAt(carentan,z),z);
  const normandy=build({id:'normandy-withdrawal',year:1944,terrain:'bocage',enemyCount:9});assert.ok(normandy.airEvents.some(e=>e.kind==='paratroopers'));const escape=build({id:'western-surrender',year:1944,terrain:'bocage',mode:'escape',enemyCount:6});assert.equal(escape.airEvents.some(e=>e.kind==='paratroopers'),false);
});
