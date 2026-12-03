import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightSimulation, advancePlayer } from '../public/sim.mjs';
import { createCrewMission } from '../public/crew-missions.mjs';
import { crewAIPilotInput, CREW_AI_HANDLING } from '../public/crew-pilot.mjs';
import { terrainHeight } from '../public/terrain.mjs';

const dt=1/30;
function make(aircraft,style='balanced'){
  const sim=new FlightSimulation(createCrewMission(aircraft));
  sim.crew.pilotStyle=style;delete sim.crew.sortie;sim.enemies=[];sim.projectiles=[];
  return sim;
}
function step(sim,seconds,inspect){
  for(let i=0;i<Math.round(seconds/dt);i++){
    sim.time+=dt;
    const input=crewAIPilotInput(sim,dt);
    assert.equal(input.fire,false);
    assert.ok(['roll','pitch','yaw'].every(key=>Number.isFinite(input[key])&&Math.abs(input[key])<=1));
    assert.ok(Number.isFinite(input.throttle)&&input.throttle>=0&&input.throttle<=1);
    advancePlayer(sim.player,input,dt,sim.aircraft,sim.mission,sim.settings);
    inspect?.(sim,input);
  }
}

test('pilot styles change actual cruise, turn response and standoff, with a safe fallback for invalid styles',()=>{
  const cases=Object.keys(CREW_AI_HANDLING).map(style=>{
    const sim=make('ac130',style);step(sim,140);
    return {style,range:Math.hypot(sim.player.x-sim.mission.orbit.x,sim.player.z-sim.mission.orbit.z),speed:sim.player.speed,altitude:sim.player.y};
  });
  const [safe,balanced,reckless]=cases;
  assert.ok(safe.range>balanced.range+100,JSON.stringify(cases));
  assert.ok(balanced.range>reckless.range+100,JSON.stringify(cases));
  assert.ok(safe.speed+8<balanced.speed&&balanced.speed+8<reckless.speed,JSON.stringify(cases));
  assert.ok(safe.altitude>balanced.altitude+100&&balanced.altitude>reckless.altitude+80,JSON.stringify(cases));
  const invalid=make('b17','__proto__');crewAIPilotInput(invalid,dt);
  assert.equal(invalid.crew.ai.style,'balanced');
});

test('all four airframes remain airborne through twelve minutes of every pilot style',()=>{
  for(const aircraft of ['ac130','b17','c47','f14'])for(const style of Object.keys(CREW_AI_HANDLING)){
    const sim=make(aircraft,style);let minClearance=Infinity,maxRoll=0;
    step(sim,720,state=>{
      assert.notEqual(state.player.crashed,true,`${aircraft} ${style} crashed at ${state.time}`);
      assert.ok(['x','y','z','speed','pitch','roll','heading'].every(key=>Number.isFinite(state.player[key])));
      minClearance=Math.min(minClearance,state.player.y-terrainHeight(state.player.x,state.player.z,state.mission));
      maxRoll=Math.max(maxRoll,Math.abs(state.player.roll));
    });
    assert.ok(minClearance>200,`${aircraft} ${style} clearance ${minClearance}`);
    assert.ok(maxRoll<1.1,`${aircraft} ${style} bank ${maxRoll}`);
    assert.ok(sim.player.speed>sim.aircraft.stallSpeed*1.5,`${aircraft} ${style} retained airspeed`);
  }
});

test('all pilot styles give the loadmaster a stable initial drop window, with a shorter reckless window',()=>{
  const windows=[];
  for(const style of Object.keys(CREW_AI_HANDLING)){
    const sim=make('c47',style),goal=sim.mission.goal,zone=sim.targets.find(target=>target.id===goal.zoneId);let window=0;
    sim.crew.sortie={flightMode:'route',nav:{x:0,y:620,z:6200,kind:'drop'}};
    step(sim,70,state=>{
      const p=state.player,range=Math.hypot(p.x-zone.x,p.z-zone.z);
      if(range<=goal.dropRadius&&p.agl>=goal.minimumAltitude&&p.agl<=goal.maximumAltitude&&p.speed<=goal.maximumSpeed&&Math.abs(p.roll)<=.32)window+=dt;
    });
    assert.ok(window>10,`${style} needs a usable release window, got ${window}`);windows.push(window);
  }
  assert.ok(windows[0]>windows[1]&&windows[1]>windows[2],JSON.stringify(windows));
});

test('a balanced B17 still lines its predicted bomb impact up with the initial objective',()=>{
  const sim=make('b17'),target=sim.targets.find(target=>target.id==='fortress-depot');let closest=Infinity;
  sim.crew.sortie={flightMode:'route',nav:{x:0,y:1550,z:6200,kind:'bombing'}};
  step(sim,50,state=>{state._updateBombAim();closest=Math.min(closest,Math.hypot(state.bombAim.x-target.x,state.bombAim.z-target.z));});
  assert.ok(closest<120,`closest predicted impact ${closest}`);
});

test('safe evades a distant threat while reckless retains the firing pass; diversion is bounded',()=>{
  const safe=make('b17','safe'),reckless=make('b17','reckless');
  for(const sim of [safe,reckless]){
    sim.time=10;sim.enemies=[{id:'near-fighter',x:sim.player.x+1600,y:sim.player.y,z:sim.player.z,health:80,alive:true}];
    crewAIPilotInput(sim,dt);
  }
  assert.match(safe.crew.pilotStatus,/breaking the fighter approach/);
  assert.match(reckless.crew.pilotStatus,/lining up the release pass/);
  assert.ok(safe.crew.ai.evasionUntil>safe.time);
  safe.time=17;safe.crew.ai.lastInputTime=17-dt;crewAIPilotInput(safe,dt);
  assert.match(safe.crew.pilotStatus,/lining up the release pass/,'a persistent threat cannot monopolize the flight plan');
});

test('egress and changed pilot preferences take effect without firing or chasing a remaining enemy',()=>{
  const sim=make('f14','reckless');
  sim.enemies=[{id:'raider',x:4000,y:1800,z:1000,health:90,alive:true}];
  sim.crew.sortie={flightMode:'egress',nav:{x:0,y:1800,z:-10000,label:'Exit'}};
  step(sim,12);
  assert.equal(sim.crew.ai.flightMode,'egress');assert.match(sim.crew.pilotStatus,/returning to the exit gate/);
  assert.ok(sim.crew.ai.targetSpeed>sim.aircraft.cruise);
  sim.crew.pilotStyle='safe';step(sim,8);
  assert.equal(sim.crew.ai.style,'safe');assert.ok(sim.crew.ai.targetSpeed<sim.aircraft.cruise);
  assert.equal(sim.enemies[0].health,90,'the pilot never silently operates the RIO weapons');
});

test('returning pilots still evade missiles addressed to their aircraft, without spending crew countermeasures',()=>{
  const sim=make('f14','safe');sim.crew.sortie={flightMode:'egress',nav:{x:0,y:1800,z:-10000}};
  sim.projectiles=[{id:'incoming',type:'missile',owner:'enemy',targetPlayerId:sim.player.id,targetLifeId:sim.player.lifeId,
    x:sim.player.x+2500,y:sim.player.y,z:sim.player.z,life:12}];
  const systems=structuredClone(sim.player.systems),missiles=sim.player.missiles;
  const input=crewAIPilotInput(sim,dt);
  assert.match(sim.crew.pilotStatus,/evading an incoming missile/);
  assert.equal(input.fire,false);assert.equal(sim.player.missiles,missiles);assert.deepEqual(sim.player.systems,systems);
  sim.projectiles[0].targetPlayerId='another-aircraft';sim.crew.ai={};crewAIPilotInput(sim,dt);
  assert.match(sim.crew.pilotStatus,/returning to the exit gate/);
});

test('damaged airframes receive a restrained recovery command and stay airborne',()=>{
  for(const aircraft of ['b17','c47','ac130','f14']){
    const sim=make(aircraft,'reckless');sim.player.health=sim.aircraft.health*.32;
    sim.player.systems.components.engine=.35;sim.player.systems.components.controls=.3;
    step(sim,150,state=>assert.notEqual(state.player.crashed,true,`${aircraft} damaged autopilot crashed`));
    assert.match(sim.crew.pilotStatus,/stabilizing the damaged aircraft/);
    assert.ok(sim.player.y-terrainHeight(sim.player.x,sim.player.z,sim.mission)>200);
  }
});

test('terrain clearance overrides a reckless low route without changing the airframe directly',()=>{
  const sim=make('c47','reckless');
  sim.mission.biome='mountains';sim.player.x=0;sim.player.z=0;sim.player.y=1900;
  sim.crew.sortie={flightMode:'route',nav:{x:2000,y:80,z:5000}};
  const before={x:sim.player.x,y:sim.player.y,z:sim.player.z,health:sim.player.health};
  crewAIPilotInput(sim,dt);
  assert.deepEqual({x:sim.player.x,y:sim.player.y,z:sim.player.z,health:sim.player.health},before);
  assert.ok(sim.crew.ai.targetAltitude>terrainHeight(sim.player.x,sim.player.z,sim.mission)+200);
  step(sim,180,state=>assert.notEqual(state.player.crashed,true));
});

test('a solo bombardier can fly the real diversion and physically extract under every pilot style',()=>{
  for(const pilotStyle of Object.keys(CREW_AI_HANDLING)){
    const sim=new FlightSimulation(createCrewMission('b17','ai',{pilotStyle}));
    sim.configureCrew({players:[{id:'host',seat:'b17-bombardier'}],playerId:'host',hostId:'host',pilotMode:'ai'});
    const releases=new Map(),stages=new Set();
    for(let tick=0;tick<1200*20&&sim.status==='flying';tick++){
      stages.add(sim.crew.sortie.stage);
      if(sim.crew.releaseReady&&sim.bombAim){
        const distance=target=>Math.hypot(target.x-sim.bombAim.x,target.z-sim.bombAim.z);
        const target=sim.targets.filter(target=>target.health>0&&sim.mission.goal.targetIds.includes(target.id)).sort((a,b)=>distance(a)-distance(b))[0];
        // A player uses the actual release cue and reserves two bombs per
        // installation. No kills, pose, health or elapsed time are injected.
        if(target&&distance(target)<200&&(releases.get(target.id)||0)<2&&sim.applyCrewAction('payload','host'))releases.set(target.id,(releases.get(target.id)||0)+1);
      }
      sim.step(.05);
    }
    assert.equal(sim.crew.sortie.outcome,'full',`${pilotStyle}: ${sim.crew.sortie.summary||sim.objective}`);
    assert.equal(sim.status,'success');assert.ok(sim.player.health>0);
    assert.deepEqual([...stages],['approach','raiders','diversion','rally','egress']);
    assert.equal(releases.get('fortress-diversion'),2,'the eastern target had a real release opportunity');
    assert.ok(sim.crew.sortie.distanceToExit<=sim.crew.sortie.nav.radius,'recovery requires crossing the physical exit gate');
    assert.ok(sim.player.bombs>=6,'the test must preserve a payload reserve');
    assert.ok(sim.time>400&&sim.time<900,`${pilotStyle} should finish a substantial but bounded sortie: ${sim.time}`);
  }
});
