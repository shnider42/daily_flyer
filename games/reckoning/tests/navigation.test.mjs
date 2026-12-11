import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath, generateMissionWorld, isWalkable, segmentRectHit } from '../public/combat.mjs';
import { getFieldTest } from '../public/field-tests.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

/** A list of free points is insufficient: every connection must also fit the
 * moving soldier, including the attachment from the actor and to the goal. */
function assertReachable(world,from,to,radius=13,label='route'){
  assert.ok(isWalkable(world,from.x,from.y,radius),`${label}: blocked start`);
  assert.ok(isWalkable(world,to.x,to.y,radius),`${label}: blocked destination`);
  const path=findPath(world,from,to,radius);
  assert.ok(path.length,`${label}: no path`);
  assert.ok(distance(path.at(-1),to)<1e-9,`${label}: route did not reach the actual destination`);
  let previous=from,total=0;
  for(const [index,point] of path.entries()){
    assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y),`${label}: invalid point ${index}`);
    assert.ok(isWalkable(world,point.x,point.y,radius),`${label}: waypoint ${index} overlaps cover`);
    for(const obstacle of world.obstacles){
      assert.equal(segmentRectHit(previous,point,obstacle,radius),null,
        `${label}: segment ${index} crosses cover from ${JSON.stringify(previous)} to ${JSON.stringify(point)}`);
    }
    total+=distance(previous,point);previous=point;
  }
  return{path,total};
}

const thinWall=()=>({width:1200,height:1000,obstacles:[{x:611,y:560,w:4,h:80,opaque:true}]});

test('a nearby goal across a thin wall attaches to a grid node on its own side',()=>{
  const world=thinWall(),from={x:600,y:600},to={x:626,y:600};
  assert.notEqual(segmentRectHit(from,to,world.obstacles[0],10),null);
  const {total}=assertReachable(world,from,to,10,'thin wall');
  assert.ok(total>100,'the route must go around an end of the wall');
});

test('reversing the thin-wall route preserves both endpoint attachments',()=>{
  const world=thinWall(),from={x:626,y:600},to={x:600,y:600};
  const {total}=assertReachable(world,from,to,10,'reversed thin wall');
  assert.ok(total>100,'reversing the route must not bypass the wall through its grid attachment');
});

test('a wall between two free neighboring grid centers blocks their connecting edge',()=>{
  const world={width:400,height:400,obstacles:[{x:199,y:160,w:2,h:80,opaque:true}]};
  // Both centers are free for a radius-10 soldier, but their connecting edge
  // crosses the narrow wall. Occupancy-only neighbor checks miss this case.
  const left={x:180,y:180},right={x:220,y:180};
  assert.ok(isWalkable(world,left.x,left.y,10));assert.ok(isWalkable(world,right.x,right.y,10));
  assert.notEqual(segmentRectHit(left,right,world.obstacles[0],10),null);
  for(const [from,to] of [[left,right],[right,left]]){
    const {total}=assertReachable(world,from,to,10,'obstructed grid edge');
    assert.ok(total>distance(left,right)+20,'neighboring cells still need a detour around this wall');
  }
});

test('authored WWI trench gaps and traverses remain reachable with complete clear segments',()=>{
  const assault=generateMissionWorld({operation:'trench-assault',seed:1918,enemyCount:0});
  const captured=assault.tasks.find(task=>task.kind==='secure');
  for(const spawn of assault.cooperativeSpawns){
    assertReachable(assault,spawn,captured,13,`assault lane ${spawn.slot}`);
    assertReachable(assault,captured,spawn,13,`return lane ${spawn.slot}`);
  }
  const defense=generateMissionWorld({operation:'trench-defense',seed:1918,enemyCount:0});
  const left={x:630,y:875},right={x:700,y:875};
  assertReachable(defense,left,right,13,'behind the timber traverse');
  assertReachable(defense,right,left,13,'reverse timber traverse');
});

test('the live doorway field course stays traversable through each entrance and around its outer corner',()=>{
  const world=generateMissionWorld(getFieldTest('doorway-spacing').mission);
  for(const opening of world.testFixture.doorways){
    assertReachable(world,world.spawn,opening,13,`doorway ${opening.x},${opening.y}`);
    assertReachable(world,opening,world.spawn,13,`return through ${opening.x},${opening.y}`);
  }
  let previous=world.spawn;
  for(const [index,checkpoint] of world.testFixture.checkpoints.entries()){
    assertReachable(world,previous,checkpoint,13,`doorway course leg ${index}`);
    assertReachable(world,checkpoint,previous,13,`reverse course leg ${index}`);
    previous=checkpoint;
  }
});
