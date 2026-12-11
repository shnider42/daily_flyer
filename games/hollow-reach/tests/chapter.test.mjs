import test from 'node:test';
import assert from 'node:assert/strict';
import { Game,getLimbPoints } from '../public/world.js';
import { canSeePoint } from '../public/visibility.js';

// This controller uses ordinary update inputs and a floorplan path. It never
// changes player coordinates, ammunition, health, enemies or objective flags.
// Targets must pass current visibility. Completion is a mechanical regression,
// not a human difficulty or playtime estimate.
for(const difficulty of ['story','standard'])test(`${difficulty}: ordinary inputs finish the chapter and optional crew route`,()=>{
 const g=new Game({difficulty});let path=[],goalKey='',lastProgress=0,frames=0,lastPos={x:0,y:0},stuck=0;const milestones=[];
 const targetFor=()=>{if(!g.terminals.find(t=>t.id==='armory').used&&g.progress===0)return g.terminals.find(t=>t.id==='armory');if(g.progress===2&&!g.flags.coolant)return g.terminals.find(t=>t.id==='coolant');if(g.progress===2&&!g.flags.relay)return g.terminals.find(t=>t.id==='relay');return g.objective;};
 for(;frames<60*600&&g.phase==='playing';frames++){
  const p=g.player,actions=new Set();let target=targetFor();
  const threats=g.enemies.filter(e=>!e.dead&&!e.dormant&&canSeePoint(g,e.x,e.y)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
  const e=threats[0],range=e?Math.hypot(e.x-p.x,e.y-p.y):Infinity;
  if(p.hp<60&&p.medkits>0)actions.add('heal');
  if(p.weapon!==0)actions.add('weapon1');
  if(p.ammo[0]===0||!e&&p.ammo[0]<4)actions.add('reload');
  if(range<220&&p.stasis>=34&&e.stasis<.3)actions.add('stasis');
  if(range<88)actions.add('stomp');
  if(p.reserve[0]<10||p.hp<65&&p.medkits<1){
   const supplies=g.pickups.filter(x=>!x.collected&&((p.reserve[0]<10&&x.kind==='ammo')||(p.hp<65&&p.medkits<1&&x.kind==='medkit'))&&Math.hypot(x.x-p.x,x.y-p.y)<450).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
   if(supplies.length&&g._path(p.x,p.y,supplies[0].x,supplies[0].y,17,{doors:'locked'}).length)target=supplies[0];
  }
  const nextKey=`${target.id||target.title}:${Math.round(target.x)},${Math.round(target.y)}`;
  if(nextKey!==goalKey||frames%30===0||!path.length){goalKey=nextKey;path=g._path(p.x,p.y,target.x,target.y,17,{doors:'locked'});}
  while(path.length&&Math.hypot(path[0].x-p.x,path[0].y-p.y)<7)path.shift();
  const waypoint=path[0]||target;let dx=waypoint.x-p.x,dy=waypoint.y-p.y,length=Math.hypot(dx,dy);let mx=length>4?dx/length:0,my=length>4?dy/length:0;
  let aim=Math.atan2(dy,dx),fire=false;
  if(e){const limbs=getLimbPoints(e).filter(l=>l.hp>0&&canSeePoint(g,l.x,l.y));limbs.sort((a,b)=>Number(b.id.startsWith('leg'))-Number(a.id.startsWith('leg')));const l=limbs[0]||e;aim=Math.atan2(l.y-p.y,l.x-p.x);fire=range<700;
    if(range<130&&g.canOccupy(p.x-Math.cos(aim)*30,p.y-Math.sin(aim)*30,17)){mx=-Math.cos(aim);my=-Math.sin(aim);}else if(range<360&&p.reloading>0){mx*=.4;my*=.4;}
  }
  if(g.tramTimer>0&&!e&&Math.hypot(p.x-target.x,p.y-target.y)<100){mx=0;my=0;}
  const n=g.nearby;if(n?.kind==='door'&&!n.locked)actions.add('interact');
  if(n?.kind==='terminal'&&((n.id===target.id)||Math.hypot(p.x-target.x,p.y-target.y)<85))actions.add('interact');
  g.update(1/60,{moveX:mx,moveY:my,aimAngle:aim,fire,sprint:!e&&length>60,actions});
  if(g.progress!==lastProgress){milestones.push({progress:g.progress,time:g.time,health:p.hp,kills:g.stats.kills,ammo:p.reserve[0]});lastProgress=g.progress;}
  if(frames%120===0){const delta=Math.hypot(p.x-lastPos.x,p.y-lastPos.y);if(delta<4&&g.tramTimer===null&&!e)stuck++;else stuck=0;lastPos={x:p.x,y:p.y};assert.ok(stuck<=8,`Route stalled at ${p.x},${p.y} toward ${target.id||target.title}`);}
  g.events=[];
 }
 assert.equal(g.phase,'complete',`Run ended in ${g.phase} at objective ${g.progress}, health ${g.player.hp}`);
 assert.equal(g.flags.relay,true);
 assert.equal(g.terminals.find(t=>t.id==='armory').used,true);
 assert.ok(g.stats.kills>10);
 assert.ok(g.stats.severed>10);
 assert.ok(g.stats.shots>10);
 assert.equal(g.player.unlocked[1],true);
 assert.deepEqual(milestones.map(m=>m.progress),[1,2,3,4]);
});
