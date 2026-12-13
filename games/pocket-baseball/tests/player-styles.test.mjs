import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_TYPES, BATTING_STANCES, SWING_STYLES, BATTING_ROUTINES, resolvePlayerStyle, resolveBattingRoutine } from '../public/player-styles.mjs';
import { TEAM_ROSTERS, getBatterBody } from '../public/rosters.mjs';
import { BaseballGame, STEP, AIM_AREA } from '../public/engine.mjs';

const catalogs={bodyType:BODY_TYPES,battingStance:BATTING_STANCES,swingStyle:SWING_STYLES};
const bodyFields=['shoulders','chest','waist','hips','upperArm','forearm','thigh','calf'];
const poseFields=['hipY','hipX','hipZ','lean','twist','head','leftHip','rightHip','leftKnee','rightKnee',
  'leftLegOut','rightLegOut','leftLegTurn','rightLegTurn','batHeight','batReach','batTilt','batYaw','batAngle'];
const swingMultipliers=['load','legLift','stride','rotation','lift','wrap','recovery'];
const everyone=TEAM_ROSTERS.flatMap(team=>[...team.lineup,...team.bench,...team.pitchers]);

test('style catalogs offer distinct, named and frozen shapes within the shared rig limits',()=>{
  assert.equal(Object.keys(BODY_TYPES).length,12);
  assert.equal(Object.keys(BATTING_STANCES).length,8);
  assert.equal(Object.keys(SWING_STYLES).length,6);
  for(const id of ['balanced','upright','crouched','open'])assert.ok(Object.hasOwn(BATTING_STANCES,id),'old stance IDs remain readable');
  for(const catalog of Object.values(catalogs)){
    assert.ok(Object.isFrozen(catalog));
    const shapes=new Set();
    for(const [id,style] of Object.entries(catalog)){
      assert.equal(style.id,id);assert.ok(Object.isFrozen(style));
      assert.ok(style.label.length>2&&style.description.length>20);
      const numeric=Object.entries(style).filter(([,value])=>typeof value==='number');
      assert.ok(numeric.every(([,value])=>Number.isFinite(value)),`${id} has an invalid transform`);
      shapes.add(JSON.stringify(numeric));
    }
    assert.equal(shapes.size,Object.keys(catalog).length,'every label needs a distinct visual profile');
  }
  for(const body of Object.values(BODY_TYPES)){
    for(const key of bodyFields)assert.ok(body[key]>=.70&&body[key]<=1.60,`${body.id}.${key} exceeds the verified mesh envelope`);
    assert.ok(body.depth>=.8&&body.depth<=1.25&&body.belly>=0&&body.belly<=.07);
    for(const key of ['height','build','speed','power','contact','arm','legLength','torsoLength'])assert.ok(!Object.hasOwn(body,key),'style must not carry a gameplay rating or change joint length');
  }
  for(const stance of Object.values(BATTING_STANCES)){
    for(const key of poseFields)assert.ok(Math.abs(stance[key])<=.4,`${stance.id}.${key} exceeds a safe pose offset`);
    assert.ok(Math.abs(stance.hipY)<=.12&&Math.abs(stance.lean)<=.2);
    assert.ok(stance.waggle>=0&&stance.waggle<=.08&&stance.waggleRate>0&&stance.waggleRate<=5);
    assert.ok(stance.stride>=.65&&stance.stride<=1.3&&stance.coil>=.65&&stance.coil<=1.3);
  }
  for(const swing of Object.values(SWING_STYLES)){
    for(const key of swingMultipliers)assert.ok(swing[key]>=.5&&swing[key]<=1.4,`${swing.id}.${key} exceeds the animation envelope`);
    assert.ok(Math.abs(swing.finishHeight)<=.2);
    assert.ok([1,2].includes(swing.finishHands));
  }
});

test('all roster roles have explicit style IDs and every club offers the full catalog',()=>{
  assert.equal(everyone.length,240);
  for(const team of TEAM_ROSTERS){
    const actors=[...team.lineup,...team.bench,...team.pitchers];
    for(const [field,catalog] of Object.entries(catalogs)){
      const ids=actors.map(actor=>actor.appearance[field]);
      assert.ok(ids.every(id=>typeof id==='string'&&Object.hasOwn(catalog,id)),`${team.id} has a missing ${field}`);
      const expected=team.id==='backyard'&&field==='bodyType'?['balanced','broad','compact','lean','rangy','solid','stocky','tapered']:Object.keys(catalog);
      assert.deepEqual([...new Set(ids)].sort(),expected.sort(),`${team.id} is missing visible variety`);
    }
    for(const section of [team.lineup,team.bench,team.pitchers]){
      const identities=section.map(actor=>JSON.stringify([...Object.keys(catalogs),'battingRoutine','height','build'].map(key=>actor.appearance[key])));
      assert.equal(new Set(identities).size,section.length,`${team.id} repeats an entire visual personality within a role`);
    }
  }
  const kenny=everyone.find(actor=>actor.name==='Kenny Kawaguchi');
  assert.equal(kenny.appearance.wheelchair,true);assert.equal(kenny.delivery,'seated');
  assert.equal(resolvePlayerStyle(kenny).swing.finishHands,2);
});

test('fictional players have a broad and independent range of stature, build, tone and face',()=>{
  const fictional=everyone.filter(actor=>!actor.id.startsWith('backyard-'));
  assert.equal(new Set(fictional.map(a=>a.appearance.skin)).size,16);
  const heights=fictional.map(a=>a.appearance.height),builds=fictional.map(a=>a.appearance.build);
  assert.ok(Math.max(...heights)/Math.min(...heights)>1.35,'tall and short players must differ visibly');
  assert.ok(Math.max(...builds)/Math.min(...builds)>1.5,'overall build must vary independently of the profile');
  for(const skin of new Set(fictional.map(a=>a.appearance.skin))){
    const people=fictional.filter(a=>a.appearance.skin===skin);
    assert.ok(new Set(people.map(a=>a.appearance.height)).size>=5,'a skin tone was attached to one stature');
    assert.ok(new Set(people.map(a=>a.appearance.build)).size>=5,'a skin tone was attached to one weight');
  }
  for(const field of ['faceWidth','jaw','nose'])assert.ok(new Set(fictional.map(a=>a.appearance[field])).size>=6);
  for(const team of TEAM_ROSTERS.filter(t=>t.id!=='backyard')){
    assert.ok(team.lineup.some(a=>a.appearance.height<=.93));
    assert.ok(team.lineup.some(a=>a.appearance.height>=1.09));
    assert.ok(team.lineup.some(a=>a.appearance.build<=.92));
    assert.ok(team.lineup.some(a=>a.appearance.build>=1.16));
  }
});

test('signature routines are a deliberate minority while the everyday lineup retains variety',()=>{
  const fictional=TEAM_ROSTERS.filter(t=>t.id!=='backyard'),routines=new Set();
  for(const team of fictional){
    assert.equal(team.lineup.filter(a=>resolveBattingRoutine(a).signature).length,2);
    for(const actor of [...team.lineup,...team.bench,...team.pitchers]){
      assert.ok(Object.hasOwn(BATTING_ROUTINES,actor.appearance.battingRoutine));routines.add(actor.appearance.battingRoutine);
    }
    assert.ok([...team.bench,...team.pitchers].every(a=>!resolveBattingRoutine(a).signature));
    assert.ok(new Set(team.lineup.filter(a=>!resolveBattingRoutine(a).signature).map(a=>a.appearance.battingRoutine)).size>=3);
  }
  assert.deepEqual([...routines].sort(),Object.keys(BATTING_ROUTINES).sort());
  for(const id of [null,{},'unknown','constructor','__proto__'])assert.equal(resolveBattingRoutine({appearance:{battingRoutine:id}}),BATTING_ROUTINES.settle);
  assert.equal(resolveBattingRoutine(null),BATTING_ROUTINES.settle);
});

test('appearance tones do not determine body shapes or batting personalities',()=>{
  const fictional=TEAM_ROSTERS.filter(team=>team.id!=='backyard').flatMap(team=>[...team.lineup,...team.bench,...team.pitchers]);
  for(const skin of new Set(fictional.map(actor=>actor.appearance.skin))){
    const actors=fictional.filter(actor=>actor.appearance.skin===skin);
    for(const key of Object.keys(catalogs))assert.ok(new Set(actors.map(actor=>actor.appearance[key])).size>=4,`${skin} is tied to ${key}`);
  }
});

test('legacy, malformed and inherited-name styles resolve deterministically without altering the actor',()=>{
  const fallback=resolvePlayerStyle();
  assert.equal(fallback.bodyType,'balanced');assert.equal(fallback.battingStance,'balanced');assert.equal(fallback.swingStyle,'level');
  for(const actor of [null,{}, {appearance:null}, {appearance:{}}, ...['constructor','__proto__','missing',9,{},null].map(id=>({appearance:{bodyType:id,battingStance:id,swingStyle:id}}))]){
    const before=structuredClone(actor);
    assert.equal(resolvePlayerStyle(actor),fallback);assert.deepEqual(actor,before);
  }
  const legacy={id:'old-snapshot-player',power:1.12,contact:.94,speed:7.4,appearance:{height:1.08,build:.96,battingStance:'open'}};
  const before=structuredClone(legacy),resolved=resolvePlayerStyle(legacy);
  assert.equal(resolved.stance,BATTING_STANCES.open);
  assert.equal(resolved.body,BODY_TYPES.balanced);assert.equal(resolved.swing,SWING_STYLES.level);
  assert.equal(resolved,resolvePlayerStyle(structuredClone(legacy)));
  assert.ok(Object.isFrozen(resolved));assert.deepEqual(legacy,before);
  assert.throws(()=>{resolved.body.shoulders=100;},TypeError);
});

test('style resolution preserves every player rating and identity through snapshot copies',()=>{
  for(const actor of everyone){
    const copied=structuredClone(actor),before=structuredClone(copied);
    const style=resolvePlayerStyle(copied);
    assert.equal(style,resolvePlayerStyle(actor));
    assert.deepEqual(copied,before,`${actor.name} was mutated during visual resolution`);
    for(const field of Object.keys(catalogs))assert.equal(style[field],copied.appearance[field]);
  }
});

test('cosmetic silhouettes and poses retain the same left/right hit-by-pitch body bounds',()=>{
  for(const hand of ['R','L']){
    const batter={...everyone[0],hand,appearance:{height:1.04,build:1.1}};
    const expected=getBatterBody({pitch:{batter}});
    for(const bodyType of Object.keys(BODY_TYPES))for(const battingStance of Object.keys(BATTING_STANCES))for(const swingStyle of Object.keys(SWING_STYLES)){
      const styled={...batter,appearance:{...batter.appearance,bodyType,battingStance,swingStyle}};
      assert.deepEqual(getBatterBody({pitch:{batter:styled}}),expected,`${bodyType}/${battingStance}/${swingStyle} changed collision physics`);
    }
  }
});

test('distinct visual styles preserve timed contact, outgoing ball physics and replay state',()=>{
  function hit(appearance){
    const game=new BaseballGame({seed:381,mode:'practice',humanSides:[0,1]});
    assert.equal(game.command({type:'pitch',side:1,pitchType:'fastball',quality:1,aim:{x:0,y:0}}),true);
    const pitch=game.state.pitch;
    pitch.batter={...pitch.batter,appearance:{...pitch.batter.appearance,...appearance}};
    while(game.state.time+STEP<pitch.contactAt)game.update(STEP);
    const aim={x:pitch.target.x/AIM_AREA.x,y:(pitch.target.y-AIM_AREA.centerY)/AIM_AREA.y};
    assert.equal(game.command({type:'swing',side:0,time:pitch.contactAt,aim}),true);
    for(let step=0;step<3;step++)game.update(STEP);
    assert.ok(game.state.lastContact.quality>.95,'the reference swing must actually make contact');
    const snapshot=game.snapshot(),restored=new BaseballGame().restore(snapshot);
    assert.deepEqual(restored.snapshot(),snapshot,'style-bearing replay state does not round-trip');
    return {contact:game.state.lastContact,ball:game.state.ball,body:getBatterBody(game.state)};
  }
  const neutral=hit({bodyType:'balanced',battingStance:'balanced',swingStyle:'level'});
  const bodies=Object.keys(BODY_TYPES),stances=Object.keys(BATTING_STANCES),swings=Object.keys(SWING_STYLES);
  for(let index=0;index<Math.max(bodies.length,stances.length,swings.length);index++){
    assert.deepEqual(hit({bodyType:bodies[index%bodies.length],battingStance:stances[index%stances.length],swingStyle:swings[index%swings.length]}),neutral);
  }
});
