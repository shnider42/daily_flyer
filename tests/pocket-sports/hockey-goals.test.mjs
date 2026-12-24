import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Match } from "../../daily_flyer/themes/pocket_sports_assets/core/engine.js";
import { movePlayer } from "../../daily_flyer/themes/pocket_sports_assets/core/movement.js";
import { GOAL_LINE, CAGE_DEPTH, cageSweep, goalY, boardNormal } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-geometry.js";

const {teams} = JSON.parse(readFileSync(new URL("../../daily_flyer/themes/pocket_sports_assets/data/teams-hockey.json", import.meta.url)));
function make(autoplay = false) {
  const g = new Match({home:teams[0], away:teams[1], practice:true, seed:43, autoplay});
  for (const p of g.players) p.stun = 10;
  Object.assign(g.ball,{ owner:null, lock:0, shot:true });
  return g;
}

for (const side of [0,1]) {
  const line = goalY(side), forward = side ? 1 : -1;
  const back = line - forward*CAGE_DEPTH;
  const end = side ? "upper" : "lower";
  test(end + " net only counts front crossings and stops fast shots from the back and sides", () => {
    const g = make(), b = g.ball;
    Object.assign(b,{ x:440, y:back-forward*30, vy:forward*1200 });
    g.step(.1);
    assert.ok((b.y-back)*forward < 0 && b.vy*forward < 0);
    for (const wing of [-1,1]) {
      Object.assign(b,{ x:440+wing*90, y:(line+back)/2, vx:-wing*1200, vy:0 });
      g.step(.1);
      assert.ok((b.x-440)*wing >= 69 && b.vx*wing > 0);
    }
    Object.assign(b,{ x:509, y:line+forward*30, vx:0, vy:-forward*1200 });
    g.step(.1);
    assert.ok(b.vy*forward > 0, "post hit");
    Object.assign(b,{ x:440, y:side ? 14 : g.rules.height-14, vx:0, vy:-forward*900 });
    g.step(1/60);
    assert.ok(b.vy*forward > 0, "a shot from behind banks off the end board");
    assert.deepEqual(g.score,[0,0]);
    Object.assign(b,{ x:440, y:line+forward*30, vy:-forward*1200 });
    g.step(.1);
    assert.equal(g.score[1-side],1);
    assert.equal(g.phase,"goal");
  });

  test(end + " net supports a continuous wraparound carry and finish", () => {
    const g = make(), p = g.players.find(q => !q.keeper && q.side !== side);
    g.controlled = g.ball.owner = p.id;
    Object.assign(p, { x:328, y:back-forward*48, vx:210, vy:0, stun:0 });
    const glide = (x,y,condition) => {
      for (let i=0;i<100 && !condition();i++) {
        g.step(1/60,{ x,y });
        assert.equal(g.owner,p);
        assert.ok(!cageSweep(p,g.ball),"stick and skater remain outside the cage");
      }
      assert.ok(condition());
    };
    glide(1,0,()=>p.x>540);
    glide(-.22,forward,()=>forward*(p.y-line)>43);
    assert.ok(g.action("hockey-shot",{ x:0, y:-forward }));
    for (let i=0;i<30 && g.phase==="play";i++) g.step(1/60);
    assert.equal(g.score[1-side],1);
  });

  test(end + " net forces a CPU puck carrier around the post before a shot", () => {
    const g = make(true);
    const p = g.players.find(q => q.slot===5 && q.side!==side);
    Object.assign(p,{ x:440, y:back-forward*48, stun:0 });
    Object.assign(g.ball,{ x:p.x, y:p.y, owner:p.id });
    let rounded = false;
    for (let i=0;i<180 && g.owner===p;i++) {
      g.step(1/60);
      if (Math.abs(p.x-440)>85) rounded=true;
      assert.ok(!cageSweep(p,p));
    }
    assert.ok(rounded && (p.y-line)*forward > 0);
    assert.equal(g.stats[1-side].shots,1);
  });
}

test("early glove contact stops a shot but a goalie behind the cage cannot make a phantom save",()=>{
  for (const behind of [true,false]) {
    const g=make(), keeper=g.players[6];
    Object.assign(keeper,{ x:440, y:GOAL_LINE+(behind ? -78 : 31), stun:0 });
    Object.assign(g.ball,{ x:440, y:GOAL_LINE+45, vy:-1200, shooter:0 });
    g.step(.1);
    assert.equal(g.stats[1].saves,behind ? 0 : 1);
    assert.equal(g.score[0],behind ? 1 : 0);
  }
});

test("movement glides along a rail and a bad-angle release cannot spawn inside the cage",()=>{
  const g=make(), p=g.user;
  Object.assign(p,{ x:440, y:GOAL_LINE+22, vx:30, vy:-2000, stun:0 });
  movePlayer(p,g.rules,.1,{x:1,y:-1});
  assert.ok(p.y>=GOAL_LINE+18 && p.x>440);
  g.ball.owner=p.id;
  assert.ok(g.action("hockey-shot",{x:0,y:-1}));
  assert.ok(g.ball.y>GOAL_LINE);
  g.step(1/60);
  assert.equal(g.score[0],1);
});

test("a falling lob skips off the roof without entering through the mesh",()=>{
  const g=make();
  Object.assign(g.ball,{ x:440, y:GOAL_LINE-20, z:48, vz:-120, vy:0 });
  g.step(.05);
  assert.ok(g.ball.vz>0 && g.ball.z>46);
  for(let i=0;i<60;i++) g.step(1/60);
  assert.deepEqual(g.score,[0,0]);
  assert.ok(g.ball.y < GOAL_LINE-CAGE_DEPTH);
});

test("rounded corner boards keep puck and skater on the visible ice",()=>{
  const g=make(), p=g.user;
  Object.assign(p,{ x:80, y:80, vx:-400, vy:-400, stun:0 });
  for(let i=0;i<30;i++) movePlayer(p,g.rules,1/60,{x:-.7,y:-.7});
  assert.ok(!boardNormal(p.x,p.y,17.99));
  p.stun=10;
  Object.assign(g.ball,{ x:55,y:55,vx:-650,vy:-650 });
  g.step(.05);
  assert.ok(g.ball.vx>0 && g.ball.vy>0);
  assert.ok(!boardNormal(g.ball.x,g.ball.y,7.99));
});

test("skaters pressed against either side wall can still glide around the post",()=>{
  const g=make();
  for (const sign of [-1,1]) {
    const p=g.user;
    Object.assign(p,{ x:440+sign*(g.rules.goal/2+18), y:50, vx:0, vy:175, stun:0 });
    for(let i=0;i<50;i++) movePlayer(p,g.rules,1/60,{x:0,y:1});
    assert.ok(p.y>GOAL_LINE+20);
  }
});

test("an AI forward can make a line change from behind the goal",()=>{
  const g=make(), p=g.players[3], index=p.rosterIndex;
  Object.assign(p,{x:440,y:50,stun:0});
  g.ball.owner=g.user.id;
  assert.ok(g.action("hockey-lines-f"));
  for(let i=0;i<60*8&&p.rosterIndex===index;i++) {
    g.step(1/60);
    assert.ok(!cageSweep(p,p));
  }
  assert.notEqual(p.rosterIndex,index);
});
