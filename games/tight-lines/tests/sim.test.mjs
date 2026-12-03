import test from 'node:test';
import assert from 'node:assert/strict';
import {FishingGame, normalizeSave, scoreCatches} from '../public/sim.mjs';
import {LOCATIONS,RODS,BAITS,SPECIES,COMPETITIONS,ROD_BY_ID,BAIT_BY_ID,METHOD_BY_ID} from '../public/data.mjs';
import {getTerrain,WORLD_WIDTH,WORLD_HEIGHT} from '../public/world.mjs';

const advance=(game,seconds,act=()=>{})=>{
  for(let t=0;t<seconds;t+=.05){act(game,t);game.step(.05);}
};
const cast=game=>{game.beginPrimary();game.step(.2);game.endPrimary();};
function assist(game) {
  const s=game.state;
  if(s.phase==='waiting') {
    if(s.methodId==='spin' && !s.reelHeld)game.beginPrimary();
    if(s.methodId!=='troll')game.technique();
  } else if(s.phase==='bite') {
    game.endPrimary();game.beginPrimary();
  } else if(s.phase==='fighting') {
    if(s.tension>.65)game.endPrimary();
    else if(s.tension<.32 && !s.reelHeld)game.beginPrimary();
    if(s.tension<.55)game.technique();
  }
}
function landOne(game,limit=55) {
  cast(game);
  for(let t=0;t<limit;t+=.05){assist(game);game.step(.05);if(game.state.phase==='landed')return t;}
  assert.fail(`Failed to land at ${game.state.locationId}: ${game.state.phase}, ${game.state.message}, ${game.state.fish?.energy}, tension ${game.state.tension}`);
}

test('content is internally consistent and gives every method starter tackle',()=>{
  assert.equal(LOCATIONS.length,6);assert.equal(RODS.length,12);assert.equal(SPECIES.length,24);assert.equal(COMPETITIONS.length,6);
  for(const location of LOCATIONS){
    assert.ok(ROD_BY_ID[location.starterRod]?.starter);
    assert.equal(ROD_BY_ID[location.starterRod].methodId,location.methodId);
    assert.ok(BAIT_BY_ID[location.starterBait].methods.includes(location.methodId));
  }
  for(const rod of RODS)assert.ok(METHOD_BY_ID[rod.methodId]);
  for(const bait of BAITS)for(const id of bait.targets)assert.ok(SPECIES.some(s=>s.id===id));
});

for(const location of LOCATIONS) {
  test(`${location.name}: starter setup lands and records a first catch within 30 seconds`,()=>{
    const game=new FishingGame({rng:()=>.27});
    assert.equal(game.travel(location.id),true);
    assert.equal(game.state.methodId,location.methodId);
    assert.equal(game.state.castValid,true);
    const time=landOne(game);
    assert.ok(time+.2<30,`Practical first-catch time ${time+.2} seconds`);
    assert.equal(game.save.totalCaught,1);
    assert.equal(game.save.journal.length,1);
    assert.equal(game.state.lastCatch.locationId,location.id);
    assert.ok(game.save.credits>150);
    assert.equal(game.releaseCatch(),true);
    assert.equal(game.state.phase,'ready');
    assert.equal(game.save.totalReleased,1);
    assert.equal(game.releaseCatch(),false);
    assert.equal(game.save.totalReleased,1);
  });
}

test('cancelled cast does not put a line in the water',()=>{
  const game=new FishingGame();
  game.beginPrimary();game.step(.5);game.endPrimary(true);
  assert.equal(game.state.phase,'ready');assert.equal(game.state.bobber,null);
});

test('a landward cast returns a useful error without charging the player',()=>{
  const game=new FishingGame();
  game.aimDirection(-1,1);cast(game);
  assert.equal(game.state.phase,'ready');assert.equal(game.state.bobber,null);
  assert.match(game.state.message,/bank/);
  assert.equal(game.save.credits,150);
});

test('line must be retrieved before travel or tackle changes',()=>{
  const game=new FishingGame();cast(game);
  assert.equal(game.travel('river'),false);assert.equal(game.state.locationId,'lake');
  assert.equal(game.equipBait('soft-shad'),false);assert.equal(game.state.baitId,'spinner');
  game.cancelCast();assert.equal(game.equipBait('soft-shad'),true);assert.equal(game.travel('river'),true);
});

test('holding retrieve before a bite cannot automatically set the hook',()=>{
  const game=new FishingGame({rng:()=>.2});cast(game);game.beginPrimary();
  for(let i=0;i<600 && game.state.phase==='waiting';i++)game.step(.05);
  assert.equal(game.state.phase,'bite');assert.equal(game.state.reelHeld,false);
  game.step(.1);assert.equal(game.state.phase,'bite');
  game.endPrimary();game.beginPrimary();assert.equal(game.state.phase,'fighting');
});

test('missed bites leave the bait available for a second bite',()=>{
  const game=new FishingGame({rng:()=>.2});cast(game);
  for(let i=0;i<600 && game.state.phase==='waiting';i++)game.step(.05);
  assert.equal(game.state.phase,'bite');advance(game,3.2);
  assert.equal(game.state.phase,'waiting');assert.ok(game.state.bobber);
  assert.ok(game.drainEvents().some(e=>e.type==='miss'));
});

test('holding the reel through every run can break the line',()=>{
  const game=new FishingGame({rng:()=>.9});game.travel('offshore');cast(game);
  for(let i=0;i<600 && game.state.phase==='waiting';i++)game.step(.05);
  game.beginPrimary();game.setDrag(.9);
  advance(game,30);
  assert.equal(game.save.totalCaught,0);
  assert.ok(game.drainEvents().some(e=>e.type==='lost' && /broke/.test(e.message)));
});

test('abandoning a competition does not award a prize or allow travel before leaving',()=>{
  const game=new FishingGame({rng:()=>.25});
  assert.equal(game.startCompetition('river-length'),true);
  assert.equal(game.state.locationId,'river');assert.equal(game.state.methodId,'fly');
  assert.equal(game.travel('coast'),false);assert.equal(game.equipRod('creek-spin'),false);
  assert.equal(game.endCompetition(),true);assert.equal(game.save.credits,150);
  assert.equal(game.travel('coast'),true);
});

test('a timed competition counts actual catches and pays its result exactly once',()=>{
  const game=new FishingGame({rng:()=>.27});game.startCompetition('lake-three');
  landOne(game);const weight=game.state.lastCatch.weight;
  assert.equal(game.state.competition.score,weight);
  const beforePrize=game.save.credits;
  advance(game,190);
  assert.equal(game.state.competition.status,'finished');
  assert.ok(game.state.competition.paid);assert.ok(game.state.competition.prize>0);
  assert.equal(game.save.credits,beforePrize+game.state.competition.prize);
  const afterPrize=game.save.credits;advance(game,50);assert.equal(game.save.credits,afterPrize);
  assert.equal(game.save.competitionBests['lake-three'].completed,1);
});

test('empty events award no free credits',()=>{
  const game=new FishingGame({rng:()=>.2});game.startCompetition('marsh-species');advance(game,181);
  assert.equal(game.state.competition.status,'finished');assert.equal(game.state.competition.prize,0);
  assert.equal(game.save.credits,150);
});

test('competition scoring handles largest fish, best three, species, total length, and total weight',()=>{
  const catches=[{speciesId:'a',weight:1,length:10},{speciesId:'b',weight:3,length:20},{speciesId:'a',weight:2,length:15},{speciesId:'c',weight:4,length:25}];
  assert.equal(scoreCatches('biggest',catches),4);assert.equal(scoreCatches('best-three',catches),9);
  assert.equal(scoreCatches('species',catches),3);assert.equal(scoreCatches('length',catches),70);assert.equal(scoreCatches('total',catches),10);
});

test('earned upgrades cannot be equipped without buying and purchases charge once',()=>{
  const game=new FishingGame({save:{credits:500}});
  assert.equal(game.equipRod('lake-spin-pro'),false);
  assert.equal(game.buyRod('lake-spin-pro'),true);assert.equal(game.save.credits,220);
  assert.equal(game.buyRod('lake-spin-pro'),true);assert.equal(game.save.credits,220);
  assert.equal(game.equipRod('lake-spin-pro'),true);assert.equal(game.state.rodId,'lake-spin-pro');
  assert.equal(game.buyRod('ocean-troll-pro'),false);
});

test('travel preserves chosen loadouts and catches survive save and reload',()=>{
  const game=new FishingGame({rng:()=>.27,save:{settings:{opacity:.33,customField:'keep'}}});
  game.equipBait('soft-shad');game.travel('river');game.travel('lake');assert.equal(game.state.baitId,'soft-shad');
  landOne(game);const next=new FishingGame({save:game.serialize()});
  assert.equal(next.save.totalCaught,1);assert.equal(next.save.journal.length,1);
  assert.equal(next.save.settings.opacity,.33);assert.equal(next.save.settings.customField,'keep');
  assert.equal(next.state.phase,'ready');assert.equal(next.state.baitId,'soft-shad');
});

test('fifth and sixth place competition records survive save and reload',()=>{
  const competitionBests={
    'lake-three':{score:2.5,rank:5,wins:0,completed:1},
    'river-length':{score:32,rank:6,wins:0,completed:2},
  };
  const game=new FishingGame({save:{competitionBests}});
  const reloaded=new FishingGame({save:JSON.parse(JSON.stringify(game.serialize()))});
  assert.deepEqual(reloaded.save.competitionBests,competitionBests);
});

test('partly malformed saves recover known values without dropping valid settings',()=>{
  const save=normalizeSave({credits:'oops',ownedRods:['unknown','lake-spin-pro'],journal:[null,{speciesId:'fake',weight:2,length:3}],locationId:'nowhere',settings:{touch:{opacity:.5}},setups:{lake:{rodId:'unknown'}}});
  assert.equal(save.credits,150);assert.equal(save.locationId,'lake');assert.equal(save.journal.length,0);
  assert.ok(save.ownedRods.includes('lake-spin-pro'));assert.equal(save.ownedRods.includes('unknown'),false);
  assert.equal(save.setups.lake.rodId,'creek-spin');assert.equal(save.settings.touch.opacity,.5);
});

test('walkers cannot cross into open water and boats remain inside the world',()=>{
  const game=new FishingGame();game.setMove(Math.cos(game.state.player.angle),Math.sin(game.state.player.angle));advance(game,20);
  assert.equal(getTerrain(game.state.locationId,game.state.player.x,game.state.player.y).walkable,true);
  game.travel('offshore');game.setMove(1,1);advance(game,80);
  assert.ok(game.state.player.x<=WORLD_WIDTH-20 && game.state.player.y<=WORLD_HEIGHT-20);
  assert.equal(getTerrain('offshore',game.state.player.x,game.state.player.y).water,true);
});

test('jig depth, fly mending, and trolling pace change their own mechanics',()=>{
  const game=new FishingGame({rng:()=>.3});game.travel('fjord');cast(game);advance(game,4);
  const depth=game.state.depth;assert.ok(depth>0);game.setTargetDepth(12);assert.equal(game.state.targetDepth,12);
  game.technique();assert.ok(game.state.depth<depth);
  game.cancelCast();game.travel('river');cast(game);advance(game,5);
  assert.ok(game.state.driftQuality<1);game.technique();assert.equal(game.state.driftQuality,1);
  game.cancelCast();game.travel('offshore');cast(game);const pace=game.state.trollSpeed;game.technique();assert.notEqual(game.state.trollSpeed,pace);
});

test('simulation substeps preserve the bite clock across normal and long frames',()=>{
  const a=new FishingGame({rng:()=>.2}),b=new FishingGame({rng:()=>.2});cast(a);cast(b);
  for(let i=0;i<100;i++)a.step(.05);
  for(let i=0;i<20;i++)b.step(.25);
  assert.ok(Math.abs(a.state.attraction-b.state.attraction)<1e-10);
  assert.equal(a.state.phase,b.state.phase);
});
