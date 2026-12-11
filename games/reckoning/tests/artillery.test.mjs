import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatGame, seededRandom } from '../public/combat.mjs';
import { playSceneCue } from '../public/scene-sound.mjs';
import { WW1Bombardment, BOMBARDMENT_LIMITS } from '../public/ww1-bombardment.mjs';

function fixture(){
  const commands=[],sounds=[],events=[];
  const gradient={addColorStop(){}};
  const context=new Proxy({}, {
    get:(_,key)=>key==='measureText'?text=>({width:String(text).length*6}):key==='createRadialGradient'?()=>gradient:(...args)=>commands.push([key,...args]),
    set:(_,key,value)=>{commands.push(['set',key,value]);return true;},
  });
  const canvas={clientWidth:1000,clientHeight:650,getContext:()=>context,getBoundingClientRect:()=>({width:1000,height:650})};
  const game=new CombatGame(canvas,{onSound:(kind,volume,detail)=>sounds.push({kind,volume,detail}),onEvent:message=>events.push(message)});
  game.start({id:'artillery-check',terrain:'ruins',enemyCount:0,squadSize:0,artillery:true},{difficulty:'standard'});
  game.world.obstacles=[];game.world.enemies=[];game.world.smokes=[];
  Object.assign(game.player,{x:800,y:500});
  return{game,commands,sounds,events};
}

test('incoming artillery gives an unlocated sound cue before the actual blast',()=>{
  const {game,sounds,events}=fixture();
  game.artilleryClock=.01;game.update(.05,{});
  assert.equal(game.shells.length,1);
  assert.equal(game.blasts.length,0);
  assert.equal(sounds.filter(sound=>sound.kind==='artillery-incoming').length,1);
  assert.equal(sounds.find(sound=>sound.kind==='artillery-incoming').detail,undefined,
    'incoming sound must not encode the landing point or a target direction');
  assert.ok(events.includes('Incoming artillery — take cover.'));
  assert.equal(events.some(message=>/marked ground/i.test(message)),false);
  const shell=game.shells[0];Object.assign(game.player,{x:shell.x+20,y:shell.y});
  for(let i=0;i<60;i++)game.update(.05,{});
  assert.equal(game.blasts.length,0);
  assert.equal(game.player.health,100,'the incoming cue does not apply damage');
  for(let i=0;i<6;i++)game.update(.05,{});
  assert.equal(game.shells.length,0);
  assert.equal(game.blasts.length,1);
  assert.ok(game.particles.length>0);
  assert.ok(game.player.health<100,'damage starts at impact');
  assert.ok(sounds.findIndex(sound=>sound.kind==='explosion')>sounds.findIndex(sound=>sound.kind==='artillery-incoming'));
});

test('an incoming shell contributes no drawing until it impacts',()=>{
  const {game,commands}=fixture();
  game.render();commands.length=0;
  game.render();const before=[...commands];commands.length=0;
  game.shells.push({x:890,y:460,timer:3.2,radius:76});
  game.render();
  assert.deepEqual(commands,before,'queued artillery must not add a ring, crosshair, shadow or other location cue');
  commands.length=0;game.updateEffects(3.21);game.render();
  assert.notDeepEqual(commands,before,'the actual impact retains its visible effects');
});

test('the incoming rush is centered and distinct from an officer whistle',()=>{
  const calls=[],audio={noise:options=>calls.push({...options,method:'noise'}),tone:options=>calls.push({...options,method:'tone'})};
  assert.equal(playSceneCue(audio,'artillery-incoming',.7,{pan:.9}),true);
  assert.ok(calls.some(call=>call.method==='noise'));
  assert.ok(calls.some(call=>call.method==='tone'));
  assert.ok(calls.every(call=>call.pan===0),'the sound cannot expose the predicted impact direction');
  assert.ok(Math.max(...calls.map(call=>(call.delay||0)+call.duration))<3.2);
});

test('WWI rolling bombardments alternate dense distant impacts with lulls and bounded nearby danger',()=>{
  const {game}=fixture();
  const distant=[],near=[],phases=new Set(),durations=[];let phaseStart=0,previous='lull',maximumShells=0;
  game.distantArtilleryImpact=point=>distant.push({time:game.time,phase:game.bombardment.phase,...point});
  const queue=game.queueArtillery.bind(game);game.queueArtillery=point=>{near.push({...point,time:game.time});queue(point);};
  game.bombardment=new WW1Bombardment(game,seededRandom('rolling-pressure'));
  for(let tick=0;tick<3600;tick++){
    game.time+=.05;game.updateEffects(.05);game.bombardment.update(.05);
    phases.add(game.bombardment.phase);maximumShells=Math.max(maximumShells,game.shells.length);
    if(previous!==game.bombardment.phase){durations.push({phase:previous,duration:game.time-phaseStart});phaseStart=game.time;previous=game.bombardment.phase;}
    assert.ok(game.blasts.length<=10);
    for(let i=0;i<game.shells.length;i++)for(let j=i+1;j<game.shells.length;j++)assert.ok(Math.hypot(game.shells[i].x-game.shells[j].x,game.shells[i].y-game.shells[j].y)>=BOMBARDMENT_LIMITS.nearSeparation);
  }
  assert.deepEqual([...phases].sort(),['lull','rolling']);
  assert.ok(game.bombardment.bursts>=3);
  assert.ok(distant.length>near.length*2,'most of the barrage belongs to the wider battlefield');
  assert.ok(maximumShells<=BOMBARDMENT_LIMITS.nearShells);
  assert.ok(near.every(point=>Math.hypot(point.x-game.player.x,point.y-game.player.y)>=106),'new shells do not select the player’s current position');
  assert.ok(distant.every(point=>Math.hypot(point.x-game.player.x,point.y-game.player.y)>=380));
  assert.ok(durations.filter(entry=>entry.phase==='rolling').every(entry=>entry.duration>=9&&entry.duration<14.1));
  assert.ok(durations.filter(entry=>entry.phase==='lull').slice(1).every(entry=>entry.duration>=18&&entry.duration<30.1));
  assert.ok(distant.some((point,index)=>index&&point.time-distant[index-1].time>5),'artillery leaves real gaps between bursts');
  assert.ok(distant.some((point,index)=>index&&point.time-distant[index-1].time<1),'rolling reports overlap');
});

test('bombardment freezes when paused and stops with the ceasefire while WWII retains its cadence',()=>{
  const {game,sounds}=fixture();
  assert.equal(game.bombardment,null,'ordinary later-war missions retain the normal artillery clock');
  game.start({id:'ww1-ceasefire',operation:'trench-defense',artillery:true,ceasefireAt:.2});
  assert.ok(game.bombardment instanceof WW1Bombardment);
  game.bombardment.phaseRemaining=.01;game.update(.05,{});
  assert.equal(game.bombardment.phase,'rolling');
  game.queueArtillery({x:game.player.x+180,y:game.player.y});
  const remaining=game.bombardment.phaseRemaining,timer=game.shells[0].timer,soundCount=sounds.length;
  game.pause(true);for(let i=0;i<30;i++)game.update(.05,{});
  assert.equal(game.bombardment.phaseRemaining,remaining);assert.equal(game.shells[0].timer,timer);assert.equal(sounds.length,soundCount);
  game.pause(false);for(let i=0;i<6;i++)game.update(.05,{});
  assert.equal(game.bombardment.phase,'silent');assert.equal(game.shells.length,0);
  assert.ok(sounds.some(sound=>sound.kind==='ceasefire'));
  const silentCount=sounds.length;for(let i=0;i<200;i++)game.update(.05,{});
  assert.equal(sounds.length,silentCount);
});

test('distant impacts never damage infantry and the visual budget favors nearby blasts',()=>{
  const {game}=fixture();
  for(let i=0;i<12;i++)game.distantArtilleryImpact({x:game.player.x,y:game.player.y,radius:76});
  assert.equal(game.player.health,100);assert.equal(game.blasts.length,10);
  game.explode({x:game.player.x+180,y:game.player.y,radius:76});
  assert.equal(game.blasts.length,10);assert.equal(game.blasts.filter(blast=>!blast.distant).length,1);
  for(let i=0;i<15;i++)game.distantArtilleryImpact({x:100+i*30,y:100,radius:76});
  assert.equal(game.blasts.length,10);assert.equal(game.blasts.filter(blast=>!blast.distant).length,1);
});
