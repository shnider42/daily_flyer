import assert from 'node:assert/strict';
import {Course, Run, format, clamp} from '../dist/run.js';
import {resortClearing,addResort,addTraffic} from '../dist/resort.js';
import {makeRider,placeRider} from '../dist/rider.js';
import {Ragdoll} from '../dist/ragdoll.js';
import {Scene,Vector3} from '../dist/vendor/three.module.js';

const dt=1/120,events=new Set(),rigs=[makeRider(false),makeRider(true)];
function start(course,board,initial={}) {
  const log=[];
  const r=new Run(course,board,(type,value)=>{events.add(type);log.push({type,value})});
  return Object.assign(r,{log},initial);
}
function tick(r,n,input={}) {
  for(let i=0;i<n;i++)r.step(dt,input);
}
function inspect(r) {
  const rig=rigs[+r.board],root=rig.root,c=r.c;
  const grade=c.y(r.x,r.s-.5)-c.y(r.x,r.s+.5);
  root.position.set(r.x,c.y(r.x,r.s)+.041+r.lift+r.air,-r.s);
  placeRider(root,r,-Math.atan(grade)+clamp(r.air)*r.vy*.019);
  rig.pose(r);
  root.updateMatrixWorld(true);
  root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),o.name));
  if(r.doll&&(r.crash<.88||r.terminal)){
    const pelvis=root.getObjectByName('Pelvis').getWorldPosition(new Vector3());
    assert(pelvis.distanceTo(r.doll.pelvis)<1e-7,'The skeleton should follow the physical pelvis');
  }
}
function validateScene(scene) {
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    assert(o.matrixWorld.elements.every(Number.isFinite),o.name);
    if(o.isInstancedMesh) {
      assert(o.count<=o.instanceMatrix.count);
      assert(o.instanceMatrix.array.subarray(0,o.count*16).every(Number.isFinite));
    }
  });
}
function raceLine(r) {
  const c=r.c,q=c.gates[r.next]||{x:c.center(c.length),s:c.length};
  return {steer:r.air?0:clamp((q.x-r.x)/Math.max((q.s-r.s)*.4,7),-1,1),tuck:1};
}
function freestyleLine(r,line) {
  // Control approach speed, then point towards the landing before leaving
  // the lip. The airborne stick is for tricks, not for changing trajectory.
  if(r.air)return {jump:true};
  const q=line.find(o=>o.s>r.s)||line.at(-1);
  const remaining=q.s-r.s;
  const approach=(q.x-r.x)/Math.max(remaining*.55,9);
  const exit=clamp((r.c.center(q.s+36)-q.x)/36,-.38,.38);
  return {steer:clamp((approach+exit*clamp(1-remaining/20)*.95)/.82,-1,1),
    tuck:+(r.speed<22),brake:+(r.speed>24)};
}

// All 18 routes use ordinary input from the starting line to the finish.
for(let index=0;index<3;index++)for(const mode of ['Race','Freestyle','Chaos']){
  const free=mode!=='Race',chaos=mode==='Chaos',c=new Course(index,free,chaos);
  assert.equal(c.gates.length,free?0:c.count);
  assert(c.pads.length&&c.ramps.some(o=>o.side));
  for(const o of c.hazards)if(resortClearing(c,o.x,o.s))assert(Math.abs(o.x-c.center(o.s))>c.width+3.8);
  const line=[...c.ramps.filter(o=>!o.side),{x:c.center(c.length),s:c.length}];
  const scene=new Scene(),update=addResort(scene,c),traffic=addTraffic(scene,c);
  for(const board of [false,true]){
    const r=start(c,board),label=[c.name,board?'board':'skis',mode].join(' / ');
    assert.equal(r.traffic.length>0,chaos);
    let sample=0;
    while(!r.done&&r.time<180){
      const input=free?freestyleLine(r,line):raceLine(r);
      if(chaos)input.fire=true;
      r.step(dt,input);
      if(r.time>=sample){
        inspect(r);update(r.time,r.s);traffic(r);validateScene(scene);sample+=1;
      }
    }
    assert(r.done&&!r.terminal,label+' failed at '+r.s+' m: '+r.reason);
    assert.equal(r.s,c.length);
    assert.equal(r.log.filter(e=>e.type==='finish').length,1);
    assert.equal(r.penalty,2*(c.gates.length-r.hits));
    if(free){
      assert.equal(r.trace.length,0);
      assert(r.score>0&&r.bestTrick>0);
      assert(r.log.filter(e=>e.type==='trick').length>=.6*(line.length-1),label);
    }else{
      assert(r.hits>.8*c.count,label);
      assert(Math.abs(r.trace.length-10*r.time)<=1);
      for(const row of r.trace){
        assert.equal(row.length,9);
        assert(row.every(Number.isFinite));
        assert([0,1].includes(row[7])&&[0,1].includes(row[8]));
      }
    }
    console.log(label,format(r.total),free?r.score+' pts':r.hits+'/'+c.count+' gates',r.falls+' falls');

    // Every side pad and kicker must be reachable without a building or tree
    // blocking the approach or takeoff. Traffic is covered separately below.
    for(const q of c.ramps.filter(o=>o.side)){
      const side=start(c,board,{x:q.x,s:q.s-q.len-8,speed:22,traffic:[]});
      while(!side.crash&&side.s<q.s+15&&side.time<5)side.step(dt,{});
      assert(!side.crash&&side.air>1&&side.s>=q.s+15,label+' side ramp at '+q.s);
      assert(side.log.some(e=>e.type==='pad')&&side.log.some(e=>e.type==='jump'&&e.value));
    }
  }
}

const passive=start(new Course(0),false);
while(!passive.done&&passive.time<180)passive.step(dt,{});
assert(passive.done&&passive.penalty>0);
assert.equal(passive.penalty,2*(passive.next-passive.hits));

// Isolate short collision and input tests from unrelated resort traffic.
function isolated(chaos=false) {
  const c=new Course(0,true,chaos);
  c.hazards=[];c.structures=[];c.ramps=[];c.pads=[];
  return c;
}
function settle(r) {
  assert(r.crash&&r.doll);
  for(let i=0;i<600&&r.crash&&!r.done;i++){
    r.step(dt,{});
    if(i%6===0)inspect(r);
  }
  assert(r.done||!r.crash,'Crash did not resolve');
  inspect(r);
}
function stunt(board,{ramp=false,steer=0,spinTime=0,tilt=0,tiltTime=0,switched=false}={}) {
  const c=new Course(0,true),q=c.ramps.find(o=>!o.side);
  const r=start(c,board,ramp?{x:q.x,s:q.s-1,speed:24}:{switched});
  let airborne=false;
  for(let i=0;i<420;i++){
    const pitch=r.airTime>.04&&r.airTime<tiltTime?tilt:0;
    r.step(dt,{jump:(!ramp&&i===0)||r.air>.01,steer:r.air&&r.airTime<spinTime?steer:0,
      tuck:Math.max(pitch,0),brake:Math.max(-pitch,0)});
    if(i%5===0)inspect(r);
    if(r.air)airborne=true;
    else if(airborne)return r;
  }
  assert.fail('No touchdown');
}
for(const board of [false,true]){
  const turn=stunt(board,{steer:1,spinTime:.49});
  assert(turn.switched&&!turn.crash&&turn.score>0);
  assert.match(turn.log.find(e=>e.type==='trick').value.trick,/180° Tail grab/);
  const reverse=stunt(board,{steer:1,spinTime:.49,switched:true});
  assert(!reverse.switched&&reverse.score>turn.score);
  const full=stunt(board,{ramp:true,steer:-1,spinTime:.94});
  assert(!full.switched&&!full.crash);
  assert.equal(full.log.find(e=>e.type==='trick').value.trick,board?'360° Method':'360° Japan');
  for(const tilt of [-1,1]){
    const flip=stunt(board,{ramp:true,tilt,tiltTime:.91});
    assert(flip.maxAir>1&&!flip.crash);
    assert.equal(flip.log.find(e=>e.type==='trick').value.trick,
      (tilt>0?'Frontflip ':'Backflip ')+(board?'Indy':'Mute'));
  }
  const badFlip=stunt(board,{tilt:1,tiltTime:.35});
  assert.equal(badFlip.reason,'Under-rotated flip');
  assert.equal(badFlip.score,0);settle(badFlip);
  assert(badFlip.invuln>0&&!badFlip.doll);
  const badSpin=stunt(board,{steer:1,spinTime:.27});
  assert.equal(badSpin.reason,'Caught an edge');
  assert(badSpin.crash&&badSpin.gear<100);

  const swap=start(isolated(),board);
  tick(swap,180,{swap:true});
  assert(swap.switched&&swap.switchMetres>0&&!swap.score);
  assert.equal(swap.log.filter(e=>e.type==='switch').length,1);
  tick(swap,1);tick(swap,140,{swap:true});assert(!swap.switched);
  const before=swap.speed;tick(swap,80,{brake:1,boost:true});
  assert(swap.speed<before&&!swap.boost);

  const turbo=start(isolated(),board),normal=start(isolated(),board);
  tick(turbo,120,{boost:true});tick(normal,120);
  assert(turbo.speed>normal.speed&&turbo.boost&&turbo.charge<normal.charge);
  tick(turbo,90,{boost:true});
  assert.equal(turbo.charge,0);assert(!turbo.boost);
  const c=new Course(0,true),pad=c.pads.find(p=>Math.abs(p.x-c.center(p.s))<c.width);
  const boosted=start(c,board,{s:pad.s-pad.len-.01,x:pad.x,speed:12});
  tick(boosted,20);
  assert(boosted.boost&&boosted.charge>40);
  assert.equal(boosted.log.filter(e=>e.type==='pad').length,1);
  const off=start(isolated(),board,{x:c.width+11,speed:21});
  tick(off,90);
  assert(!off.crash&&off.powder>0);
  assert.equal(off.angle,0);assert.equal(off.x,c.width+11);
  const bounds=start(isolated(),board,{x:c.limit+1,speed:21});
  tick(bounds,1);settle(bounds);
  assert(bounds.terminal&&bounds.done&&bounds.reason==='Out of bounds');

  for(const angle of [Math.PI,Math.PI/2]){
    const air=start(isolated(),board,{s:c.length-.1,x:c.center(c.length),speed:20,air:1,spin:angle,tangent:-5,vy:-1});
    tick(air,1);
    assert(!air.done&&air.s>=c.length&&air.air>0);
    tick(air,100);
    if(angle===Math.PI)assert(air.done&&air.switched&&!air.terminal);
    else{settle(air);assert(air.terminal&&air.done&&!air.medal)}
  }
  const missed=start(isolated(),board,{s:c.length-.1,x:c.center(c.length)+c.width+9,speed:24});
  tick(missed,1);settle(missed);
  assert(missed.done&&missed.terminal&&missed.reason==='Missed the arch');

  const near=start(isolated(),board,{s:9.5,speed:20});
  near.c.hazards.push({x:1.25,s:10,radius:.82,size:6,type:'pine'});
  tick(near,16);
  assert.equal(near.near,1);assert(near.charge>40&&!near.crash);

  // Only a boosted impact with a light actor awards a smash and avoids the fall.
  for(const type of ['sled','mascot','snowcat'])for(const boost of [true,false]){
    const r=start(isolated(true),board,{s:9.5,speed:24});
    const actor=r.traffic.find(o=>o.type===type);
    Object.assign(actor,{s:10,x:r.c.center(10),phase:0});r.traffic=[actor];r.x=actor.x;
    r.step(dt,{boost});
    if(boost&&type!=='snowcat'){
      assert(actor.hit&&!r.crash&&r.smashes===1&&r.score===500);
      tick(r,40);assert(actor.s>10&&actor.air>0&&actor.spin!==0);
    }else assert(r.crash&&r.doll&&actor.hit===(type!=='snowcat')&&r.gear<100&&r.smashes===0);
  }
  const yard=start(isolated(true),board,{speed:28,traffic:[]});
  tick(yard,1,{bail:true});settle(yard);
  assert(!yard.done&&yard.longestFall>1&&yard.score>0&&yard.gear<100);
  assert.equal(yard.log.find(e=>e.type==='yard').value.points,yard.score);

  // A hard direct impact breaks the gear. Terminal riders stay where the
  // solver left them, including when stop-motion re-renders the finish.
  const tree={type:'pine',s:12,x:0,radius:.84,size:6};
  const fatal=start(isolated(),board,{speed:42,s:10.9});
  fatal.c.hazards.push(tree);
  tick(fatal,1);
  assert(fatal.terminal&&fatal.gear===0&&fatal.reason==='Tree');
  if(!board)assert(fatal.doll.limbs.every(a=>a.detached));
  settle(fatal);
  assert(fatal.done&&fatal.crash===1&&!fatal.medal);
  const stopped=fatal.time;tick(fatal,3,{jump:true});assert.equal(fatal.time,stopped);

  // Lose gear across separate recoverable falls, then exhaust it.
  const worn=start(isolated(),board);
  for(let i=0;i<5&&!worn.done;i++){
    const gear=worn.gear;
    worn.speed=29;
    worn.fall('Bail');settle(worn);
    assert(worn.gear<gear);
  }
  assert(worn.falls>1&&worn.done&&worn.terminal&&worn.gear===0);

  // Secondary contacts during a slide use the physical ragdoll, separate
  // from normal rider collision checks. Include a rotated chalet.
  for(const type of ['pine','rock','lodge','tower','pylon']){
    const c=isolated(),r=start(c,board,{s:50,speed:30});
    const obstacle={type,x:1.25,s:type==='lodge'?67:60,radius:1,
      size:type==='lodge'?1.2:type==='rock'?2:6,yaw:-.69};
    (type==='pine'||type==='rock'?c.hazards:c.structures).push(obstacle);
    const primary=start(c,board,{x:obstacle.x,s:obstacle.s-(type==='lodge'?6:.9),speed:17});
    primary.step(dt,{});
    assert(primary.crash&&primary.doll&&primary.gear<100,'Primary '+type);
    const d=new Ragdoll(r,{severity:.736});
    for(let i=0;i<400;i++){
      d.step(dt);
      assert(Number.isFinite(d.speed)&&Number.isFinite(d.distance));
      if(i%8===0)for(const p of d.points)assert(p.y>=c.y(p.x,-p.z)-.005);
    }
    assert(d.secondaryHits>0&&d.distance>3,type);
  }
}
for(const e of ['gate','miss','jump','trick','land','grab','crash','finish','switch',
  'stance','spin','impact','boost','pad','yard','smash','near'])assert(events.has(e),e);
assert.equal(format(61.2399),'1:01.23');
console.log('Stances, aerials, traffic, gear, recovery and terminal falls passed.');

await import('./chaos.mjs');
