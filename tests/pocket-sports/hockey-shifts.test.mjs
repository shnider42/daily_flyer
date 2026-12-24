import test from "node:test";
import { GOAL_LINE } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-geometry.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Match } from "../../daily_flyer/themes/pocket_sports_assets/core/engine.js";
import { movePlayer } from "../../daily_flyer/themes/pocket_sports_assets/core/movement.js";
import { HockeyClubs } from "../../daily_flyer/themes/pocket_sports_assets/data/clubs.js";
import { addHockeyPenalty } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey.js";
import { benchGate, slotFor } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-lines.js";
import { SportsCamera } from "../../daily_flyer/themes/pocket_sports_assets/core/sports-camera.js";
const {teams} = JSON.parse(readFileSync(new URL("../../daily_flyer/themes/pocket_sports_assets/data/teams-hockey.json",import.meta.url)));
const team = id=>teams.find(t=>t.short===id);
function make(starter = null) {
  const g = new Match({home:team("BOS"),away:team("TOR"),starter,practice:true,seed:22});
  g.setControllers([{id:"me",side:0,mode:starter==null ? "team":"skater",playerId:starter==null ? 5 : slotFor(starter)}],"me");
  return g;
}
function step(g,n) {
  for (let i=0;i<n;i++) g.step(1/60);
}
test("all 32 clubs dress 12 forwards, six defenders and two goalies, with distinct people and individual skills",()=>{
  assert.equal(Object.keys(HockeyClubs).length,32);
  for (const id of ["BOS","CGY","CAR","NSH","NYI","NYR","SJS","NJD","EDM","TOR"]) assert.ok(HockeyClubs[id]);
  for (const t of teams) {
    const roster=HockeyClubs[t.short].players.slice(0,20);
    assert.equal(new Set(roster.map(r=>r.id)).size,20);
    assert.ok(roster.slice(12,18).every(r=>r.pos==="D"));
    assert.ok(roster.slice(18).every(r=>r.pos==="G"));
    assert.ok(new Set(roster.map(r=>r.pass)).size > 2);
    for (const r of roster) {
      assert.ok(["speed","shot","pass","defense","physical","overall"].every(k=>r[k]>=50&&r[k]<=99));
    }
  }
});
test("every dressed player can start solo in a fixed slot, including both goalies",()=>{
  for (let i=0;i<20;i++) {
    const g=make(i);
    assert.equal(g.user.rosterIndex,i);
    assert.equal(g.user.name.split(" ")[0],HockeyClubs.BOS.players[i].first);
    assert.equal(g.user.keeper,i>=18);
    assert.equal(new Set(g.players.slice(0,6).map(p=>p.rosterIndex)).size,6);
  }
});
test("a tired skater accelerates more slowly and spends energy under load",()=>{
  const g=make(),p=g.user,q={...p,stamina:.1};
  for (let i=0;i<45;i++) for(const skater of [p,q]) movePlayer(skater,g.rules,1/60,{x:1,y:0,sprint:true});
  assert.ok(p.vx>q.vx+50);
  assert.ok(p.stamina<1 && q.stamina<.1);
});
test("forward exchange waits for possession to end and leaves the defense alone",()=>{
  const g=make(), carrier=g.user;
  assert.ok(g.action("hockey-lines-f"));
  step(g,5);
  assert.equal(carrier.changing,false);
  assert.equal(carrier.rosterIndex,0);
  assert.ok(g.action("hockey-pass",{x:0,y:1}));
  for(const p of g.players.slice(3,6)) Object.assign(p,benchGate(g,p),{vx:0,vy:0});
  g.ball.lock=2;
  step(g,43);
  assert.deepEqual(g.players.slice(0,6).map(p=>p.line),[0,0,0,1,1,1]);
  assert.equal(g.players.length,12);
});
test("locked shift uses a real replacement, blocks actions while resting and returns the same person",()=>{
  const g=make(5), who=g.user.name, owner=g.user.id;
  Object.assign(g.user,benchGate(g,g.user),{stamina:.19});
  assert.ok(g.action("hockey-lines-d"));
  step(g,1);
  assert.equal(g.controllers[0].benched,true);
  assert.notEqual(g.user.name,who);
  assert.equal(g.action("hockey-hit"),false);
  assert.equal(g.action("switch"),false);
  assert.ok(g.user.stamina>.95);
  step(g,110);
  assert.ok(g.controllers[0].energy>.3);
  assert.ok(g.action("hockey-lines-f"));
  g.ball.owner=null; g.ball.lock=2;
  Object.assign(g.user,benchGate(g,g.user),{stun:0});
  step(g,1);
  assert.equal(g.user.id,owner);
  assert.equal(g.user.name,who);
  assert.equal(g.controllers[0].benched,false);
  assert.ok(g.user.stamina>.3 && g.user.stamina<.5);
  assert.equal(g.ledger.rows[0][5].shifts,1);
});
test("changing a line cannot erase a minor or take over another person's seat",()=>{
  const g=make();
  g.setControllers([{id:"me",side:0,mode:"team",playerId:5},{id:"friend",side:0,mode:"skater",playerId:3}],"me");
  addHockeyPenalty(g,g.players[4],"Delay of game");
  g.action("hockey-lines-f");
  step(g,60);
  assert.equal(g.players[3].nextIndex,undefined);
  assert.ok(g.players[4].offIce);
  assert.equal(g.manpower[0],4);
  assert.equal(g.controllers[1].playerId,3);
});
test("the goalie can drop into butterfly, save and make an outlet with the same lock",()=>{
  const g=make(18), p=g.user;
  Object.assign(p,{x:440,y:g.rules.height-GOAL_LINE-35});
  Object.assign(g.ball,{owner:null,lock:0,x:475,y:p.y-18,vx:0,vy:800,shot:true,shooter:1});
  assert.ok(g.action("hockey-block"));
  step(g,2);
  assert.equal(g.stats[0].saves,1);
  assert.equal(g.owner,p);
  assert.ok(g.action("hockey-pass",{x:1,y:-1}));
  assert.equal(g.ball.owner,null);
  assert.equal(g.user.id,0);
  assert.equal(g.stats[0].passes,1);
});
test("a locked goalie stays in frame when the play crosses center ice",()=>{
  const g=make(18);
  g.ball.y=10;
  for (const [width,height] of [[390,788],[844,342]]) {
    const camera=new SportsCamera();
    camera.resize(width,height,g.rules);
    camera.update({game:g,settings:{mode:"follow",focus:"play",zoom:1.45}});
    const y=camera.rotated ? camera.x-g.user.y*camera.scale : camera.y+g.user.y*camera.scale;
    const fraction=y/(camera.rotated ? width : height);
    assert.ok(fraction>.16 && fraction<.81);
  }
});
test("final scorecard credits the releasing shooter even after changing and stays out of live snapshots",()=>{
  const g=make();
  step(g,5);
  assert.equal(JSON.parse(JSON.stringify(g)).ledger,undefined);
  assert.ok(g.action("hockey-shot",{x:0,y:-1},.5));
  g.players[5].rosterIndex=3;
  g.goal(0);g.finish();
  assert.equal(g.scorecard.rows[0][0].goals,1);
  assert.equal(g.scorecard.rows[0][0].attempts,1);
  assert.equal(g.scorecard.rows[0][3].goals,0);
  assert.equal(g.scorecard.goals[0].name,"Fraser Minten");
});
test("full CPU matches cycle all four forward lines without ever adding an extra player",()=>{
  const g=new Match({home:team("EDM"),away:team("NYR"),autoplay:true,seconds:90,seed:5});
  const lines=new Set();
  for (let i=0;i<23000 && g.phase!=="finished";i++) {
    g.step(1/60);
    lines.add(g.players[5].line);
    if(i%60===0) {
      assert.deepEqual(g.manpower,[5,5]);
      assert.ok(g.players.every(p=>Number.isFinite(p.x)&&p.stamina>=0&&p.stamina<=1));
    }
  }
  assert.equal(lines.size,4);
  assert.equal(g.phase,"finished");
  assert.equal(g.scorecard.goals.length,g.score[0]+g.score[1]);
});
