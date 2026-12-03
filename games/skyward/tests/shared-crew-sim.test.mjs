import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightSimulation } from '../public/sim.mjs';
import { CREW_AIRCRAFT, getCrewAircraft, getCrewSeat, getCrewStation, validateCrewInput, validateCrewAction } from '../public/crew-aircraft.mjs';
import { createCrewMission } from '../public/crew-missions.mjs';
import { basis, orientationOf } from '../public/orientation.mjs';
import { gunshipStationPose } from '../public/gunship.mjs';

const dt=1/60;
const input=(seat,extra={})=>({seat,yaw:0,pitch:0,fire:false,...extra});
function make(aircraft,players,pilotMode='ai',local='host',host='host'){
  const sim=new FlightSimulation(createCrewMission(aircraft,pilotMode));
  sim.configureCrew({players,playerId:local,hostId:host,pilotMode});return sim;
}
function fly(sim,seconds,callback){for(let i=0;i<seconds*60&&sim.status==='flying';i++){callback?.(sim);sim.step(dt);}}
function aimAt(sim,seat,target){
  const station=getCrewStation(seat),pose=gunshipStationPose(sim.player,seat),frame=basis(orientationOf(sim.player));
  const delta={x:target.x-pose.eye.x,y:target.y-pose.eye.y,z:target.z-pose.eye.z};
  const dot=v=>delta.x*v.x+delta.y*v.y+delta.z*v.z;
  const x=-dot(frame.right),y=dot(frame.up),z=dot(frame.forward);
  let yaw=station.baseAzimuth-Math.atan2(x,z);yaw=((yaw+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
  return input(seat,{yaw,pitch:Math.atan2(y,Math.hypot(x,z))-station.baseElevation});
}

test('four crew profiles validate their actual seats and cannot expand permissions with malformed input',()=>{
  assert.deepEqual(Object.keys(CREW_AIRCRAFT),['ac130','b17','c47','f14']);
  assert.equal(getCrewAircraft('__proto__'),null);assert.equal(getCrewAircraft('constructor'),null);
  assert.equal(getCrewSeat('b17','105mm'),null);
  assert.equal(validateCrewInput(input('b17-tail',{yaw:99}),'b17'),null);
  assert.equal(validateCrewInput(input('b17-tail'),'b17','b17-top'),null);
  assert.equal(validateCrewAction({name:'payload'},'b17','b17-tail'),null);
  assert.equal(validateCrewAction({name:'mark',targetId:'x<script>'},'b17','b17-observer'),null);
  assert.deepEqual(validateCrewInput({...input('b17-tail'),damage:1e9},'b17'),input('b17-tail'));
  assert.equal(getCrewSeat('c47','c47-loadmaster').role,'loadmaster');
});

test('two B17 gunners shoot simultaneously with independent ammunition, timeout and reset',()=>{
  const sim=make('b17',[{id:'host',seat:'b17-top'},{id:'tail',seat:'b17-tail'}]);
  sim.applyCrewInput(input('b17-top',{fire:true}),'host');sim.applyCrewInput(input('b17-tail',{fire:true}),'tail');sim.step(dt);
  assert.equal(sim.crew.stations['b17-top'].shots,1);assert.equal(sim.crew.stations['b17-tail'].shots,1);
  assert.equal(sim.applyCrewInput(input('b17-tail',{fire:true}),'host'),false,'host cannot impersonate tail gunner');
  const top=sim.crew.stations['b17-top'].shots;
  sim.clearCrewInputs('host');
  fly(sim,.5,state=>state.applyCrewInput(input('b17-tail',{fire:true}),'tail'));
  assert.equal(sim.crew.stations['b17-top'].shots,top);assert.ok(sim.crew.stations['b17-tail'].shots>=5);
  fly(sim,.5);const tail=sim.crew.stations['b17-tail'].shots;fly(sim,.5);assert.equal(sim.crew.stations['b17-tail'].shots,tail);
  assert.equal(sim.crew.seats['b17-tail'].fire,false);
});

test('a guest pilot controls the host aircraft while a host gunner has no pilot authority',()=>{
  const players=[{id:'host',seat:'b17-tail'},{id:'pilot',seat:'pilot'}],sim=make('b17',players,'human');
  assert.equal(sim.worldAuthority,true);assert.equal(sim.crew.pilotId,'pilot');
  assert.equal(sim.applyCrewAction('gear','host'),false);assert.equal(sim.applyCrewAction('gear','pilot'),true);
  const first=sim.player.x;
  fly(sim,2,state=>state.applyCrewInput({seat:'pilot',roll:.5,pitch:.05,yaw:0,throttle:.72,fire:false},'pilot'));
  assert.ok(Math.abs(sim.player.roll)>.3);assert.notEqual(sim.player.x,first);
  assert.match(sim.crew.pilotStatus,/piloting/);
  sim.updateRoster([{id:'host',seat:'b17-tail',connected:true},{id:'pilot',seat:'pilot',connected:false}]);
  sim.step(dt);assert.match(sim.crew.pilotStatus,/AI pilot/);
  assert.equal(sim.applyCrewInput({seat:'pilot',roll:1,pitch:1,yaw:1,throttle:1,fire:true},'pilot'),false);
});

test('crew guest snapshots share one aircraft, station stores and marks without prediction or firing authority',()=>{
  const players=[{id:'host',seat:'b17-tail'},{id:'pilot',seat:'pilot'}];
  const host=make('b17',players,'human'),guest=make('b17',players,'human','pilot');
  host.applyCrewInput(input('b17-tail',{fire:true}),'host');host.step(dt);
  assert.equal(guest.applySnapshot(host.getSnapshot()),true);
  assert.equal(guest.worldAuthority,false);assert.deepEqual(guest.crew,host.crew);
  const before=structuredClone(guest.player);guest.step(.05,{roll:1,pitch:1,throttle:1});assert.deepEqual(guest.player,before);
  assert.equal(guest.applyCrewAction('gear','pilot'),false);
  assert.equal(guest.applyCrewInput(input('b17-tail',{fire:true}),'host'),false);
  const bad=host.getSnapshot();delete bad.crew.stations['b17-top'];assert.equal(guest.applySnapshot(bad),false);
});

test('turret shells use swept collision against hostile aircraft as well as ground targets',()=>{
  const sim=make('b17',[{id:'host',seat:'b17-top'}]),target=sim.enemies[0];
  Object.assign(target,{x:100,y:1600,z:0,health:80});
  sim.projectiles.push({id:'turret-test',type:'shell',seat:'b17-top',owner:'crew',x:0,y:1600,z:0,vx:4000,vy:0,vz:0,gravity:0,life:1,damage:14,radius:5});
  sim._advanceProjectiles(.05);assert.equal(target.health,66);assert.equal(sim.crew.lastHit.targetId,target.id);
});

test('observation marks require the sight and visibility, publish a shared mark and award each contact once',()=>{
  const sim=make('ac130',[{id:'host',seat:'ac130-observer'}]),target=sim.targets[0];
  sim.applyCrewInput(aimAt(sim,'ac130-observer',target),'host');
  assert.equal(sim.applyCrewAction('mark','host'),true);assert.equal(sim.crew.mark.targetId,target.id);
  const score=sim.score;assert.equal(sim.applyCrewAction('mark','host'),true);assert.equal(sim.score,score);
  assert.equal(sim.applyCrewAction('payload','host'),false);assert.equal(sim.crew.marks,1);
  sim.applyCrewInput(input('ac130-observer',{pitch:.7}),'host');assert.equal(sim.applyCrewAction('mark','host'),false);
});

test('bombardier owns release and real bombs strike at the predicted impact point',()=>{
  const sim=make('b17',[{id:'host',seat:'b17-bombardier'},{id:'pilot',seat:'pilot'}],'human');sim.enemies=[];
  sim.step(dt);assert.equal(sim.crew.releaseReady,false,'loaded bombs alone do not make a useful release window');
  // AI takes the vacant input stream while the pilot is not sending controls.
  while(sim.time<50&&Math.hypot(sim.bombAim.x,sim.bombAim.z)>120)sim.step(dt);
  assert.ok(sim.time<50,'AI provides a useful straight bombing pass');
  assert.equal(sim.crew.releaseReady,true,'green release cue requires the predicted impact to overlap a living objective');
  assert.equal(sim.applyCrewAction('payload','pilot'),false,'occupied bombardier owns the shared bombs');
  const bombs=sim.player.bombs;
  sim.applyCrewInput(input('b17-bombardier',{fire:true}),'host');sim.step(dt);
  sim.applyCrewInput(input('b17-bombardier'),'host');
  assert.equal(sim.player.bombs,bombs-1);assert.equal(sim.crew.stations['b17-bombardier'].ammo,bombs-1);
  fly(sim,20);assert.ok(sim.targets[0].health<sim.targets[0].initialHealth*.5,'the release creates an actual ballistic bomb at the impact marker');
});

test('loadmaster sees a valid drop window and delivers real parachutes without piloting',()=>{
  const sim=make('c47',[{id:'host',seat:'c47-loadmaster'}]);
  assert.equal(sim.applyCrewAction('payload','host'),false,'cannot release outside the zone');
  while(sim.time<60&&!sim.crew.releaseReady)sim.step(dt);
  assert.ok(sim.time<60);assert.equal(sim.crew.releaseReady,true);
  sim.applyCrewInput(input('c47-loadmaster',{fire:true}),'host');sim.step(dt);sim.applyCrewInput(input('c47-loadmaster'),'host');
  assert.equal(sim.player.troopers,12);assert.equal(sim.paratroopers.length,12);
  fly(sim,35);assert.ok(sim.dropsLanded>=12);assert.equal(sim.status,'flying','the first delivery no longer skips the second zone and return leg');
});

test('radar officer needs a genuine lock and launches from shared missile stores',()=>{
  const sim=make('f14',[{id:'host',seat:'f14-rio'}]);
  assert.equal(sim.applyCrewAction('missile','host'),false);
  const firstTarget=sim.targetId;
  assert.equal(sim.applyCrewAction('target','host'),true);assert.notEqual(sim.targetId,firstTarget);
  while(sim.time<180&&sim.status==='flying'&&sim.lockProgress<.98)sim.step(dt);
  assert.ok(sim.lockProgress>=.98,'AI pilot keeps the intercept within the forward radar cone');
  const missiles=sim.player.missiles;
  sim.applyCrewInput(input('f14-rio',{fire:true}),'host');sim.step(dt);sim.applyCrewInput(input('f14-rio'),'host');
  assert.equal(sim.player.missiles,missiles-1);assert.ok(sim.projectiles.some(p=>p.type==='missile'));
  assert.equal(sim.applyCrewAction('payload','host'),false);
});

test('radar state and release cues remain authoritative in crew guest snapshots',()=>{
  const players=[{id:'host',seat:'pilot'},{id:'rio',seat:'f14-rio'}];
  const host=make('f14',players,'human'),guest=make('f14',players,'human','rio');
  assert.equal(host.applyCrewAction('radar','rio'),true);host.step(dt);
  guest.applySnapshot(host.getSnapshot());assert.equal(guest.radarOn,false);assert.equal(guest.player.radarOn,false);
  assert.equal(host.applyCrewAction('radar','rio'),true);host.step(dt);
  guest.applySnapshot(host.getSnapshot());assert.equal(guest.radarOn,true);
});

test('crew guest derives incoming missile warnings from the shared airframe and clears expired threats',()=>{
  const players=[{id:'host',seat:'pilot'},{id:'rio',seat:'f14-rio'}];
  const host=make('f14',players,'human'),guest=make('f14',players,'human','rio');
  host._enemyMissile(host.enemies[0],host.player,'radar');
  assert.equal(guest.applySnapshot(host.getSnapshot()),true);
  assert.match(guest.threatWarning,/MISSILE INCOMING/);assert.match(guest.threatWarning,/CHAFF/);
  assert.equal(guest.threatPicture.count,1);assert.equal(guest.threat,1);
  assert.equal(guest.player.id,'host','warning addresses the airframe, not the RIO transport identity');
  host.projectiles=[];
  guest.applySnapshot(host.getSnapshot());
  assert.equal(guest.threatWarning,'');assert.equal(guest.threatPicture.count,0);assert.equal(guest.threat,0);
});

test('each AI-piloted airframe continues beyond the old three-minute circuit without idle completion',()=>{
  const seats={ac130:'ac130-observer',b17:'b17-observer',c47:'c47-navigator',f14:'f14-rio'};
  for(const [aircraft,seat] of Object.entries(seats)){
    const sim=make(aircraft,[{id:'host',seat}]);let minimum=Infinity;
    fly(sim,181,state=>{minimum=Math.min(minimum,state.player.agl??Infinity);});
    assert.equal(sim.status,'flying',`${aircraft}: ${sim.objective}, health ${sim.player.health}`);
    assert.ok(minimum>300,`${aircraft} avoids terrain, minimum AGL ${minimum}`);
    assert.ok(sim.player.health>0);assert.ok(sim.sortieStats.distance>8000);assert.ok(sim.player.fuel<100);
    assert.ok(Number.isFinite(sim.player.orientation.w));
  }
});

test('losing a crew aircraft records a failed mission summary for every station',()=>{
  const host=make('b17',[{id:'host',seat:'b17-tail'},{id:'guest',seat:'b17-observer'}]);
  const guest=make('b17',[{id:'host',seat:'b17-tail'},{id:'guest',seat:'b17-observer'}],'ai','guest');
  fly(host,2);host._damagePlayer(1000,'gun',{x:host.player.x,y:host.player.y,z:host.player.z-100});host.step(dt);
  assert.equal(host.status,'failed');assert.equal(host.crew.sortie.outcome,'failed');
  assert.match(host.crew.sortie.summary,/Raiding aircraft destroyed: 0\/3/);
  assert.match(host.crew.sortie.summary,/airframe 0%/);
  assert.equal(guest.applySnapshot(host.getSnapshot()),true);
  assert.equal(guest.crew.sortie.outcome,'failed');assert.equal(guest.crew.sortie.summary,host.crew.sortie.summary);
});
