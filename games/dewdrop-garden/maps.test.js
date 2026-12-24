import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {makeValley} from './valley.js';
import {outing} from './outdoors.js';
import {fresh,habitats} from './life.js';
import {resumeTrip} from './trips.js';
import {navigatorFor,worldRadius} from './routes.js';

// Only painting the textures needs a browser. Keep terrain, placement,
// meshes, draw-distance updates, collision and route planning intact.
function createMap(area){
 const brush={
  beginPath(){},closePath(){},lineTo(){},ellipse(){},stroke(){},fill(){},fillRect(){},
  save(){},restore(){},translate(){},scale(){},isPointInStroke(){return false},
  createRadialGradient(){return {addColorStop(){}}}
 };
 const globals={document:{createElement:()=>({getContext:()=>brush})},
  Path2D:class {moveTo(){} lineTo(){} bezierCurveTo(){}}
 };
 const previous=Object.getOwnPropertyDescriptors(globalThis);
 Object.assign(globalThis,globals);
 try{return area<0?makeValley(new Scene()):outing(area)}
 finally{
  for(const key in globals){
   if(previous[key])Object.defineProperty(globalThis,key,previous[key]);
   else delete globalThis[key];
  }
 }
}
const radial=p=>Math.hypot(p.x,p.z);
const point=([x,z])=>({x,z});
const beyond=(points,d)=>points.filter(p=>radial(p)>d).length;

for(const area of [-1,0,1,2])test((habitats[area]||'Garden')+' has reachable trails and distant objectives',()=>{
 const map=createMap(area),nav=navigatorFor(map,area);
 const spawn=area<0?{x:1.54,z:.63}:resumeTrip(fresh(),area,map.things);
 const radius=worldRadius(area),oldRadius=area<0?10.56:10.12;
 // Even subtracting overlapping circles twice and ignoring the portions
 // outside the rim leaves more than 30 times the old disk available.
 const blocked=map.obstacles.reduce((sum,b)=>sum+(b.r+.26)**2,0);
 assert.ok(radius**2-blocked>30*oldRadius**2);
 assert.ok(nav.clear(spawn,spawn));

 function reach(goal,tolerance=1e-6,from=spawn){
  const label=goal.name||[goal.x,goal.z].join(',');
  const path=nav.route(from,goal);
  assert.ok(path.length,'No route to '+label);
  for(const p of path){
   assert.ok(radial(p)<=radius+1e-6);
   assert.ok(Number.isFinite(map.ground(p.x,p.z)));
   assert.ok(nav.clear(from,p),'Blocked leg to '+label);
   from=p;
  }
  assert.ok(Math.hypot(from.x-goal.x,from.z-goal.z)<tolerance,'Out of reach at '+label);
  return from;
 }

 assert.ok(map.paths.length>=12);
 for(const path of map.paths){
  assert.ok(path.length>1);
  const start=reach(point(path[0]));
  reach(point(path.at(-1)),1e-6,start);
 }
 assert.ok(beyond(map.landmarks,35)>=6);
 const camera=new PerspectiveCamera(46,16/9,.06,130);
 for(const landmark of map.landmarks){
  const p=reach(landmark);
  camera.position.set(p.x,4+map.ground(p.x,p.z),p.z+6);
  map.update(1,1/60,camera,p);
 }
 if(area<0){
  reach(map.door);
  assert.ok(beyond(map.trees,40)>=60);
  for(const tree of map.trees)reach(tree,1.82);
  assert.equal(map.pools.length,3);
  assert.ok(beyond(map.pools,35)>=2);
  for(const pool of map.pools){
   const p=reach(pool);
   assert.ok(map.pond(p.x,p.z));
  }
 }else{
  assert.equal(map.things.length,30);
  for(let i=0;i<=4;i++)assert.equal(map.things.filter(o=>o.i===i).length,6);
  assert.ok(beyond(map.things,35)>=18);
  assert.ok(beyond(map.things.filter(o=>o.i===4),50)>=6);
  for(const o of map.things){
   const p=reach(o);
   assert.ok(Math.abs(o.root.position.y-map.ground(o.x,o.z))<1e-6);
   camera.position.set(o.x,o.root.position.y+4,o.z+6);
   map.update(2,1/60,camera,p);
   assert.ok(o.root.visible&&o.shade.visible);
  }
 }
});
