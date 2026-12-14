import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenarioGame,stepScenario,scenarioView,scenarioCommand,setScenarioHumans,getScenarioInteraction} from '../public/scenario-combat.mjs';
import {personAppearance} from '../public/person-appearance.mjs';
const base={seed:142,mapSeed:221,mapSize:1800,mapType:'rural',playMode:'versus',aiFill:true,alliedSquads:0,enemySquads:0,civilians:false,vehicles:false,dynamicEvents:false,reinforcements:false,fogOfWar:false,gameType:'elimination',timeLimit:120};
function game(config={}){const s=createScenarioGame({config:{...base,...config}});setScenarioHumans(s,s.squad.map(a=>a.id));return s;}
const run=(s,seconds,inputs={})=>{for(let i=0;i<Math.ceil(seconds*30)&&s.status==='playing';i++)stepScenario(s,inputs,1/30);return s;};
function emptyMap(s){s.world.buildings=[];s.world.walls=[];s.world.streetSolids=[];s.world.structuralSolids=[];s.world.navigationSolids=[];s.world.geometryRevision++;for(const [i,a] of s.squad.entries()){a.x=100+i*180;a.y=1300;}}

test('each side sees the same individual appearance before and after a real combat death',()=>{
  const s=game({revives:false});emptyMap(s);
  const source=s.squad[0],target=s.squad[4];
  Object.assign(source,{x:200,y:300,angle:0});Object.assign(target,{x:320,y:300,hp:1,role:'night',commander:true,nightVision:true});
  const before=new Map(['blue','red'].map(team=>{
    const view=scenarioView(s,team);
    const person=[...view.squad,...view.enemies].find(a=>a.id===target.id);
    return[team,personAppearance(person)];
  }));
  run(s,.2,{[source.id]:{fire:true,aimX:target.x,aimY:target.y},[target.id]:{nightVision:true}});
  assert.equal(target.alive,false);
  for(const team of ['blue','red']){
    const body=scenarioView(s,team).bodies.find(b=>b.id===`body:${target.id}:0`);
    assert.ok(body,'the visible body is projected to both teams');
    assert.deepEqual(personAppearance(JSON.parse(JSON.stringify(body))),before.get(team),`${team} keeps the same clothing, skin and build through its team projection`);
    assert.equal(body.commander,true);assert.equal(body.nightVision,true);
  }
});

test('symmetric infantry weapons, damage and finite reloads work for both factions',()=>{
  const s=game({revives:false});emptyMap(s);const b=s.squad[0],r=s.squad[4];Object.assign(b,{x:200,y:300,angle:0});Object.assign(r,{x:400,y:300,angle:Math.PI});
  run(s,.12,{[b.id]:{fire:true,aimX:r.x,aimY:r.y},[r.id]:{fire:true,aimX:b.x,aimY:b.y}});
  assert.equal(b.hp,r.hp);assert.ok(b.hp<b.maxHp);assert.equal(b.ammo,r.ammo);
  b.ammo=0;r.ammo=0;run(s,3,{[b.id]:{reload:true},[r.id]:{reload:true}});assert.equal(b.ammo,b.magSize);assert.equal(r.ammo,r.magSize);assert.ok(b.reserve<180);
});
test('friendly fire applies consistently to guns and frag grenades',()=>{
  for(const enabled of [false,true]){const s=game({friendlyFire:enabled,revives:false});emptyMap(s);const b=s.squad[0],f=s.squad[1];Object.assign(b,{x:200,y:300});Object.assign(f,{x:360,y:300});
    run(s,.4,{[b.id]:{fire:true,aimX:f.x,aimY:f.y}});assert.equal(f.hp<f.maxHp,enabled);f.hp=f.maxHp;
    run(s,.04,{[b.id]:{frag:true,throwTargets:{frag:{x:f.x,y:f.y}}}});run(s,2.5);assert.equal(f.hp<f.maxHp||!f.alive,enabled);
  }
});
test('projectile collision and smoke respect hard visibility boundaries',()=>{
  const s=game({fogOfWar:true});emptyMap(s);const b=s.squad[0],r=s.squad[4];Object.assign(b,{x:200,y:300});Object.assign(r,{x:400,y:300});
  s.world.walls=[{id:'barrier',x:295,y:150,w:10,h:400}];s.world.geometryRevision++;run(s,.3,{[b.id]:{fire:true,aimX:r.x,aimY:r.y}});
  assert.equal(r.hp,r.maxHp);assert.ok(!scenarioView(s,'blue').enemies.some(a=>a.id===r.id));
  s.world.walls=[];s.world.geometryRevision++;s.smokes=[{x:300,y:300,radius:100,ttl:10}];assert.ok(!scenarioView(s,'blue').enemies.some(a=>a.id===r.id));
});
test('a medic can revive a teammate and consumes both kit and shared revive stock',()=>{
  const s=game({revives:true});emptyMap(s);const m=s.squad[2],a=s.squad[1];Object.assign(m,{x:200,y:300});Object.assign(a,{x:225,y:300,hp:0,downed:true});
  const kits=m.medkits;assert.equal(getScenarioInteraction(s,m.id).available,true);run(s,3,{[m.id]:{interact:true}});
  assert.equal(a.downed,false);assert.ok(a.hp>0);assert.equal(m.medkits,kits-1);assert.equal(s.teams.blue.revives,5);
});
test('a finite reserve ticket restores only the lost soldier after its delay',()=>{
  const s=game({tickets:1,revives:false});emptyMap(s);const b=s.squad[0],r=s.squad[4];Object.assign(b,{x:200,y:300});Object.assign(r,{x:320,y:300,hp:1});
  run(s,.2,{[b.id]:{fire:true,aimX:r.x,aimY:r.y}});assert.equal(r.alive,false);assert.equal(s.teams.red.tickets,0);assert.ok(r.respawnAt>0);const id=r.id,ammo=b.ammo;
  run(s,13);assert.equal(r.alive,true);assert.equal(r.id,id);assert.equal(r.life,1);assert.equal(b.ammo,ammo);
});
test('support observes toggles, team sight, finite budgets, delay and radio cooldown',()=>{
  const s=game({artillery:true,artilleryBudget:1,fogOfWar:true}),a=s.squad[0];
  assert.equal(scenarioCommand(s,a.id,{type:'callin',kind:'airstrike',point:a}).ok,false);
  assert.equal(scenarioCommand(s,a.id,{type:'callin',kind:'artillery',point:s.spawns.red[0]}).ok,false);
  assert.equal(scenarioCommand(s,a.id,{type:'callin',kind:'artillery',point:{x:a.x+25,y:a.y}}).ok,true);assert.equal(s.teams.blue.artillery,0);assert.equal(s.pendingSupport.length,3);
  assert.equal(scenarioCommand(s,a.id,{type:'callin',kind:'smoke',point:a}).ok,false);run(s,5.5);assert.equal(s.pendingSupport.length,0);assert.ok(s.soundEvents.some(e=>e.type==='explosion'));
  run(s,7);assert.equal(scenarioCommand(s,a.id,{type:'callin',kind:'artillery',point:a}).ok,false);
});
test('crew ownership is per faction and W/S driving remains hull-relative',()=>{
  const s=game({vehicles:true,vehicleCount:1,vehicleType:'tank'});emptyMap(s);const v=s.vehicles.find(v=>v.faction==='blue'),b=s.squad[0],r=s.squad[4];
  Object.assign(v,{x:450,y:500,angle:Math.PI/2,speed:0,holdPosition:true});Object.assign(b,{x:520,y:500});Object.assign(r,{x:520,y:500});
  assert.equal(scenarioCommand(s,r.id,{type:'vehicle_action',action:'board',vehicleId:v.id,seat:'driver'}).ok,false);
  assert.equal(scenarioCommand(s,b.id,{type:'vehicle_action',action:'board',vehicleId:v.id,seat:'driver'}).ok,true);
  // Profiled heavy armor now starts its engine and builds speed with inertia.
  // The assertion checks hull-relative travel after a real startup interval.
  const before={x:v.x,y:v.y};run(s,1.8,{[b.id]:{moveY:-1}});assert.ok(v.y>before.y+10);assert.ok(Math.abs(v.x-before.x)<1);assert.equal(b.x,v.x);assert.equal(b.y,v.y);
  assert.equal(scenarioCommand(s,b.id,{type:'vehicle_action',action:'exit'}).ok,false);run(s,1.2);assert.equal(scenarioCommand(s,b.id,{type:'vehicle_action',action:'exit'}).ok,true);assert.equal(b.vehicleId,null);
});

test('near misses suppress enemies only when the suppression modifier is on',()=>{
  for(const enabled of [true,false]){const s=game({suppression:enabled});emptyMap(s);const b=s.squad[0],r=s.squad[4];Object.assign(b,{x:200,y:300});Object.assign(r,{x:420,y:325});
    run(s,.12,{[b.id]:{fire:true,aimX:800,aimY:300}});assert.equal(r.hp,r.maxHp);assert.equal(r.suppression>0,enabled);}
});
test('computer-only teams spend enabled finite artillery at seen contacts through dynamic events',()=>{
  const s=createScenarioGame({config:{...base,playMode:'spectate',dynamicEvents:true,artillery:true,artilleryBudget:1,reinforcements:false}});emptyMap(s);
  for(const [i,a] of s.squad.entries()){a.x=a.faction==='blue'?200:650;a.y=200+(i%4)*42;a.cooldown=10;a.aiThink=10;}
  // Staggered observers must actually acquire the relocated opponents before
  // the autonomous commander can request a strike at a seen contact.
  s.nextEventAt=10;run(s,.4);s.nextEventAt=s.time;stepScenario(s,{},1/30);assert.equal(s.pendingSupport.filter(p=>p.kind==='artillery').length,3);assert.equal(s.teams.blue.artillery+s.teams.red.artillery,1);
});

test('sound history ages out and supply crates cannot distribute more than their stock',()=>{
  const s=game();emptyMap(s);s.soundEvents=[{id:990001,time:-10,type:'shot',x:0,y:0},{id:990002,time:0,type:'shot',x:0,y:0}];
  const blue=s.squad.filter(a=>a.faction==='blue');for(const a of blue){a.x=200;a.y=300;a.reserve=0;}
  const crate={id:990003,type:'supply',x:200,y:300,faction:'blue',charges:2};s.world.props.push(crate);
  stepScenario(s,Object.fromEntries(blue.map(a=>[a.id,{interact:true}])),1/30);
  assert.ok(!s.soundEvents.some(e=>e.id===990001));assert.ok(s.soundEvents.some(e=>e.id===990002));assert.equal(crate.charges,0);assert.equal(blue.filter(a=>a.reserve>0).length,2);
});
