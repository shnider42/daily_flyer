import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, STEP } from '../public/engine.mjs';

function advance(game,predicate,seconds=25) {
  for(let i=0;i<seconds/STEP;i++) { if(predicate(game.state))return;game.update(STEP); }
  assert.fail(`Timed out in ${game.state.phase}/${game.state.play?.stage}`);
}

function putBuntInPlay({seed=31,team='harbor',aimX=0,lead=0,runnerBase=0}={}) {
  const game=new BaseballGame({seed:Math.imul(seed,2654435761)>>>0,team,humanSides:[0],difficulty:'club'}),s=game.state;
  if(runnerBase) {
    s.bases[runnerBase-1]={id:40,number:8,side:0,speed:7.4};game._ready();
    if(lead) assert(game.command({type:'lead',side:0,runnerId:40,amount:lead}));
  }
  game._startPitch('fastball',{x:0,y:1,z:0},1,true);
  advance(game,s=>s.phase==='pitch'&&s.time>=s.pitch.contactAt);
  const leadAtContact=s.runners.find(r=>r.id===40)?.pathPosition;
  assert(game.command({type:'swing',side:0,time:s.pitch.contactAt,aim:{x:aimX,y:0},bunt:true}),game.lastRejection);
  return {game,leadAtContact};
}

test('the wider bunt window accepts early and late input including the local delivery budget, while full swings still miss', () => {
  for(const sign of [-1,1]) for(const bunt of [false,true]) {
    const game=new BaseballGame({seed:91,humanSides:[0,1],difficulty:'club'}),s=game.state;
    game._startPitch('fastball',{x:0,y:1,z:0},1);
    const offset=sign*game.difficulty.timing*game.currentBatter.contact*1.22;
    const at=s.pitch.contactAt+offset;
    advance(game,s=>s.time>=at+.08);
    assert.equal(s.phase,'pitch','The timestamp delivery budget remains open for a late bunt');
    assert(game.command({type:'swing',side:0,time:at,aim:{x:-sign*.9,y:0},bunt}),game.lastRejection);
    advance(game,s=>s.phase==='live'||s.phase==='result');
    if(bunt) { assert.equal(s.phase,'live');assert.equal(s.play.bunt,true);assert.equal(s.play.fair,true); }
    else { assert.equal(s.result.kind,'strike');assert.equal(s.lastContact.exitVelocity,0); }
  }
});

test('well-placed bunts can become hits through actual running, but a fast runner cannot make every bunt safe', () => {
  let hits=0,outs=0,centerOuts=0;
  for(let seed=1;seed<=40;seed++) {
    const {game}=putBuntInPlay({seed,team:'backyard',aimX:-.92});
    advance(game,s=>s.phase==='result');
    if(game.state.result.kind==='hit') {
      hits++;const batter=game.state.runners.find(r=>r.fromBase===0);
      assert(batter.touchedAt[1]>game.state.play.contactAt);assert.equal(game.state.hits[0],1);
    }
    if(game.state.result.kind==='groundout')outs++;
    const center=putBuntInPlay({seed,team:'backyard'}).game;advance(center,s=>s.phase==='result');
    if(center.state.result.kind==='groundout')centerOuts++;
  }
  assert(hits>0&&hits<30,`Expected both beat-out bunts and defensive outs; got ${hits}/40 hits`);
  assert(outs>10);assert(centerOuts>30,`Straight at the pitcher should remain a poor hit attempt: ${centerOuts}/40 outs`);
});

test('runners read a low bunt from their existing lead before its bounce, including an unforced runner on second', () => {
  for(const runnerBase of [1,2]) {
    const {game,leadAtContact}=putBuntInPlay({runnerBase,lead:1,aimX:.92}),s=game.state;
    const contactAt=s.time;
    advance(game,s=>s.time>=contactAt+.15);
    assert.equal(s.ball.groundBounced,false,'This checks the airborne bunt read, not movement after a bounce');
    const runner=s.runners.find(r=>r.id===40);
    assert(runner.pathPosition>leadAtContact,'An obvious ground bunt must not send the runner back to erase his lead');
    assert.equal(runner.targetBase,runnerBase+1);
  }
});

test('a well-placed sacrifice works against automatic defense, while a bunt straight at the pitcher can lose the lead runner', () => {
  let sacrifices=0,leadOuts=0;
  for(let seed=1;seed<=24;seed++) {
    for(const runnerBase of [1,2]) {
      const {game}=putBuntInPlay({seed,runnerBase,lead:1,aimX:.92});
      advance(game,s=>s.phase==='result');
      if(game.state.result.kind==='sacrificeBunt') {
        sacrifices++;assert.equal(game.state.outs,1);assert.equal(game.state.hits[0],0);
        assert.equal(game.state.bases[runnerBase]?.id,40);
        const runner=game.state.runners.find(r=>r.id===40);
        assert(runner.touchedAt[runnerBase+1]>game.state.play.contactAt);
        assert(game.state.play.outs.some(out=>out.base===1&&out.time>game.state.play.contactAt));
      }
    }
    const poor=putBuntInPlay({seed,runnerBase:1,lead:1,aimX:0}).game;
    advance(poor,s=>s.phase==='result');
    if(poor.state.result.kind==='fieldersChoice'&&poor.state.play.outs.some(out=>out.runnerId===40))leadOuts++;
  }
  assert(sacrifices>36,`Good placement should make sacrifices viable: ${sacrifices}/48`);
  assert(leadOuts>12,`A poor sacrifice is not awarded an automatic advance: ${leadOuts}/24 lead-runner outs`);
});

test('CPU bunt plans use game situation and avoid two-strike, two-out, squeeze, and large-deficit sacrifices', () => {
  function plan(seed,{outs=0,strikes=0,runnerBase=1,deficit=0,batterIndex=0}={}) {
    const game=new BaseballGame({seed:Math.imul(seed,2654435761)>>>0,opponentTeam:'backyard',humanSides:[0],difficulty:'club'}),s=game.state;
    s.battingSide=1;s.outs=outs;s.strikes=strikes;s.inning=3;s.score=[deficit,0];s.batterIndex[1]=batterIndex;
    s.bases=[null,null,null];if(runnerBase)s.bases[runnerBase-1]={id:40,speed:7.4};
    return game._cpuBuntPlan();
  }
  let sacrifices=0,dragBunts=0;
  for(let seed=1;seed<=160;seed++) {
    if(plan(seed))sacrifices++;
    if(plan(seed,{runnerBase:0}))dragBunts++;
    for(const situation of [{outs:2},{strikes:2},{runnerBase:3},{deficit:5},{batterIndex:2}])assert.equal(plan(seed,situation),null);
  }
  assert(sacrifices>10&&sacrifices<100,`Situational sacrifices, not a guaranteed call: ${sacrifices}/160`);
  assert(dragBunts>0&&dragBunts<sacrifices,`Fast hitters occasionally try for a hit: ${dragBunts}/160`);
});

test('a CPU bunting hitter uses visible positions and can take a pitch without reading its hidden destination', () => {
  let attempts=0,takes=0;
  for(let seed=1;seed<=40;seed++) {
    const game=new BaseballGame({seed,humanSides:[0],difficulty:'club'}),s=game.state;
    s.battingSide=1;s.phase='pitch';s.time=.7;
    s.pitch={aiRead:{samples:[{time:.59,x:0,y:1,z:6.2},{time:.645,x:0,y:1,z:5.1}],nextAt:.7,committed:false,buntPlan:{sacrifice:true,direction:.72}},aiSwing:null};
    for(const key of ['target','aimTarget','intendedTarget','type','mph','flutter','execution','contactAt','duration'])
      Object.defineProperty(s.pitch,key,{get(){throw new Error(`CPU bunting read hidden ${key}`);}});
    Object.assign(s.ball,{x:0,y:1,z:4,visible:true});game._readCpuPitch();
    assert(s.pitch.aiRead.committed);
    if(s.pitch.aiSwing) { attempts++;assert.equal(s.pitch.aiSwing.bunt,true);assert.equal(s.pitch.aiSwing.power,false);assert.equal(s.pitch.aiSwing.aim.x,.72); }
    else takes++;
  }
  assert(attempts>15);assert(takes>0);
});
