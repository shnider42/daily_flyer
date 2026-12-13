import test from 'node:test';
import assert from 'node:assert/strict';
import { beginScenarioNavigation, retainScenarioMission, scenarioNavigationTarget, getScenarioNavigationDiagnostics } from '../public/scenario-navigation.mjs';
import { segmentRectEntry } from '../public/sim.mjs';

const DT=.05,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function fixture(walls=[],width=1600,height=1000){
  return{time:0,world:{width,height,walls,streetSolids:[],structuralSolids:[],navigationSolids:[],geometryRevision:0}};
}
const soldier=(id=1,x=100,y=200)=>({id,x,y,radius:13,alive:true,active:true,life:0,human:false,faction:'blue'});
function tick(s,a,goal,options={},move=true,limits={}){
  s.time+=DT;beginScenarioNavigation(s,limits);const before={x:a.x,y:a.y},p=scenarioNavigationTarget(s,a,goal,{arrival:12,...options});
  if(move&&p){const d=dist(a,p),step=Math.min(d,110*DT);a.x+=(p.x-a.x)/d*step;a.y+=(p.y-a.y)/d*step;}
  for(const wall of s.world.walls)assert.equal(Number.isFinite(segmentRectEntry(before,a,wall,a.radius)),false,'navigation crossed solid geometry');
  const diag=getScenarioNavigationDiagnostics(s);assert.ok(diag.tick.work<=diag.budget.work);assert.ok(diag.tick.expanded<=diag.budget.expanded);assert.ok(diag.tick.localChecks<=diag.budget.localChecks);
  return p;
}
function travel(s,a,goal,options={},seconds=25){for(let i=0;i<seconds/DT&&dist(a,goal)>12;i++)tick(s,a,goal,options);return getScenarioNavigationDiagnostics(s,{actors:true});}
const channel=(s,a,name='mission')=>getScenarioNavigationDiagnostics(s,{actors:true}).actors.find(r=>r.id===a.id)?.channels.find(r=>r.channel===name);

test('a useful long route is retained over many seconds instead of being searched on a timer',()=>{
  const s=fixture([{x:600,y:0,w:50,h:650}]),a=soldier(),goal={x:1400,y:200};
  const diag=travel(s,a,goal,{},30);assert.ok(dist(a,goal)<13);assert.equal(diag.totals.started,1);assert.equal(diag.totals.completed,1);assert.ok(diag.totals.reused>200);
  for(let i=0;i<120;i++)tick(s,a,goal);assert.equal(getScenarioNavigationDiagnostics(s).totals.started,1);
});

test('a changed mission goal keeps its safe prefix while queuing a replacement',()=>{
  const s=fixture([{x:600,y:0,w:50,h:650}]),a=soldier(),old={x:1400,y:200},next={x:1400,y:800};
  for(let i=0;i<50;i++)tick(s,a,old);const previous=channel(s,a);assert.ok(previous.remaining>0);
  s.time+=DT;beginScenarioNavigation(s,{expanded:2,work:32});retainScenarioMission(s,a,next,{arrival:12});const p=scenarioNavigationTarget(s,a,next,{arrival:12});
  assert.ok(p,'the valid prefix remains available');assert.equal(channel(s,a).status,'replanning');assert.equal(channel(s,a).searches,2);
  travel(s,a,next,{},25);assert.ok(dist(a,next)<13);
});

test('moving tactical destinations also queue replacements before the old path ends',()=>{
  const s=fixture([{x:600,y:0,w:50,h:650}]),a=soldier(),old={x:1400,y:200},next={x:1400,y:800};
  for(let i=0;i<45;i++)tick(s,a,old,{channel:'tactical',exact:true});const before=channel(s,a,'tactical');assert.ok(before.remaining>0);
  tick(s,a,next,{channel:'tactical',exact:true},false,{expanded:2,work:32});assert.equal(channel(s,a,'tactical').searches,2);
  travel(s,a,next,{channel:'tactical',exact:true},25);assert.ok(dist(a,next)<13);
});

test('an arrived follower wakes for goal drift outside a two-unit arrival hysteresis',()=>{
  const s=fixture(),a=soldier(),goal={x:220,y:200};travel(s,a,goal);assert.ok(dist(a,goal)<13);
  const moved={x:goal.x+10,y:goal.y};travel(s,a,moved);assert.ok(dist(a,moved)<13);
});

test('a temporary cover route leaves the mission route intact and resumes ahead from the new position',()=>{
  const s=fixture([{x:600,y:0,w:50,h:650}]),a=soldier(),goal={x:1400,y:200};
  for(let i=0;i<65;i++)tick(s,a,goal);const original=channel(s,a),cover={x:a.x-70,y:a.y+60};
  for(let i=0;i<35;i++){s.time+=DT;beginScenarioNavigation(s);retainScenarioMission(s,a,goal,{arrival:12});const p=scenarioNavigationTarget(s,a,cover,{channel:'tactical',arrival:8,exact:true});if(p){const d=dist(a,p),step=Math.min(d,5.5);a.x+=(p.x-a.x)/d*step;a.y+=(p.y-a.y)/d*step;}}
  assert.equal(channel(s,a).routeId,original.routeId);travel(s,a,goal,{},25);assert.ok(dist(a,goal)<13);
  assert.equal(channel(s,a).routeId,original.routeId);assert.ok(getScenarioNavigationDiagnostics(s).totals.restored>0);
});

test('unrelated geometry preserves the route; a blocked upcoming segment replans safely',()=>{
  const s=fixture(),a=soldier(),goal={x:1400,y:200};for(let i=0;i<25;i++)tick(s,a,goal);
  const before=getScenarioNavigationDiagnostics(s).totals.started;
  s.world.walls=[{x:100,y:850,w:80,h:80}];s.world.geometryRevision++;for(let i=0;i<10;i++)tick(s,a,goal);
  assert.equal(getScenarioNavigationDiagnostics(s).totals.started,before);
  s.world.walls.push({x:600,y:0,w:50,h:650});s.world.geometryRevision++;travel(s,a,goal,{},30);
  assert.ok(dist(a,goal)<13);assert.ok(getScenarioNavigationDiagnostics(s).totals.invalidated>=1);assert.equal(getScenarioNavigationDiagnostics(s).totals.started,before+1);
});

test('an unreachable destination backs off and a new opening releases the failed route',()=>{
  const s=fixture([{x:780,y:0,w:40,h:1000}]),a=soldier(),goal={x:1400,y:200};
  for(let i=0;i<220;i++)tick(s,a,goal);const failed=getScenarioNavigationDiagnostics(s);assert.ok(failed.totals.failed>=3);assert.ok(failed.totals.started<=6);assert.ok(a.x<760);
  s.world.walls=[{x:780,y:0,w:40,h:650}];s.world.geometryRevision++;travel(s,a,goal,{},30);
  assert.ok(dist(a,goal)<13);assert.ok(getScenarioNavigationDiagnostics(s).totals.invalidated>0);
});

test('proven lack of progress invalidates a route, while brief friendly traffic does not',()=>{
  const s=fixture(),a=soldier(),goal={x:1400,y:200};
  for(let i=0;i<80;i++)tick(s,a,goal,{crowded:true},false);assert.equal(getScenarioNavigationDiagnostics(s).totals.stalled,0);
  for(let i=0;i<60;i++)tick(s,a,goal,{},false);assert.ok(getScenarioNavigationDiagnostics(s).totals.stalled>=1);
  travel(s,a,goal,{},20);assert.ok(dist(a,goal)<13);
});

test('one long search and many queued actors obey the same deterministic slice budget',()=>{
  const s=fixture([{x:700,y:0,w:40,h:800}],1800,1200),actors=Array.from({length:9},(_,i)=>soldier(i+1,100,100+i*36)),goal={x:1600,y:150};
  const limits={expanded:8,work:96,quantum:32,initializations:2};let first=null,last=null;
  for(let frame=0;frame<2200;frame++){
    s.time+=DT;beginScenarioNavigation(s,limits);for(const a of actors)scenarioNavigationTarget(s,a,goal,{arrival:12});
    const d=getScenarioNavigationDiagnostics(s);assert.ok(d.tick.expanded<=8);assert.ok(d.tick.work<=96);
    if(d.totals.completed&&!first)first=frame;
    if(d.totals.completed===actors.length){last=frame;break;}
  }
  assert.ok(first>1,'even the first expensive search spans ticks');assert.notEqual(last,null,'late-listed actors also finish');
  assert.equal(getScenarioNavigationDiagnostics(s).totals.completed,actors.length);
});

test('a clear immediate cover leg remains available while the long-search queue is busy',()=>{
  const s=fixture([{x:700,y:0,w:40,h:800}],1800,1200),actors=Array.from({length:12},(_,i)=>soldier(i+1,100,100+i*35)),goal={x:1600,y:150};
  s.time=.05;beginScenarioNavigation(s,{expanded:1,work:16});for(const a of actors)retainScenarioMission(s,a,goal);
  s.time+=DT;beginScenarioNavigation(s,{expanded:1,work:16});const a=actors.at(-1),cover={x:a.x+70,y:a.y};
  assert.deepEqual(scenarioNavigationTarget(s,a,cover,{channel:'tactical',arrival:7,exact:true}),cover);assert.ok(getScenarioNavigationDiagnostics(s).queue>0);
});

test('a hazard at the soldier does not put an already-chosen clear escape behind the search backlog',()=>{
  const s=fixture([{x:700,y:0,w:40,h:800}],1800,1200),actors=Array.from({length:12},(_,i)=>soldier(i+1,100,100+i*35)),goal={x:1600,y:150};
  s.time=.05;beginScenarioNavigation(s,{expanded:1,work:16});for(const a of actors)retainScenarioMission(s,a,goal);
  s.time+=DT;beginScenarioNavigation(s,{expanded:1,work:16});const a=actors.at(-1),cover={x:a.x+70,y:a.y},hazards=[{x:a.x,y:a.y,radius:176,weight:3}];
  assert.deepEqual(scenarioNavigationTarget(s,a,cover,{channel:'tactical',arrival:7,exact:true,hazards}),cover);
  assert.ok(getScenarioNavigationDiagnostics(s).queue>0);
});

test('weighted smoothing preserves a useful detour around an observed dangerous lane',()=>{
  const s=fixture([],2200,1200),a=soldier(1,100,500),goal={x:2000,y:500},hazards=Array.from({length:12},(_,i)=>({x:340+i*120,y:500,radius:176,weight:3})),
    profile={strategy:'cautious',sideBias:1,caution:.85,maxMultiplier:1.25,variationSeed:1};
  let maxDeviation=0;
  for(let i=0;i<600&&dist(a,goal)>12;i++){tick(s,a,goal,{profile,hazards,anchor:goal});if(a.x>500&&a.x<1600)maxDeviation=Math.max(maxDeviation,Math.abs(a.y-500));}
  assert.ok(dist(a,goal)<13);assert.ok(maxDeviation>35,`known danger was erased by smoothing: deviation ${maxDeviation}`);
});

test('one new material observed hazard can replace a retained route without replan churn',()=>{
  const s=fixture([],2200,1200),a=soldier(1,100,500),goal={x:2000,y:500};for(let i=0;i<35;i++)tick(s,a,goal);
  const before=getScenarioNavigationDiagnostics(s).totals.started,hazards=[{x:a.x+230,y:500,radius:180,weight:3}];
  for(let i=0;i<50;i++)tick(s,a,goal,{hazards},false);const after=getScenarioNavigationDiagnostics(s).totals.started;
  assert.equal(after,before+1);
  for(let i=0;i<100;i++)tick(s,a,goal,{hazards});assert.equal(getScenarioNavigationDiagnostics(s).totals.started,after);
});

test('diagnostics are copies and actor control changes cannot expose or reuse private routes',()=>{
  const s=fixture([{x:700,y:0,w:40,h:800}],1800,1200),a=soldier(),goal={x:1600,y:150};for(let i=0;i<25;i++)tick(s,a,goal);
  const first=getScenarioNavigationDiagnostics(s,{actors:true});first.totals.started=999;first.actors[0].channels[0].goal.x=-999;
  const current=getScenarioNavigationDiagnostics(s,{actors:true});assert.notEqual(current.totals.started,999);assert.equal(current.actors[0].channels[0].goal.x,goal.x);
  a.human=true;s.time+=DT;beginScenarioNavigation(s);assert.equal(scenarioNavigationTarget(s,a,goal),null);assert.equal(getScenarioNavigationDiagnostics(s,{actors:true}).actors.length,0);
});
