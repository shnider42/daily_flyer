import test from 'node:test';
import assert from 'node:assert/strict';
import {navigatorFor,worldRadius} from './routes.js';

const point=(x,z)=>({x,z});
const obstacle=(x,z,r)=>({x,z,r});
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function checkLegs(nav,start,goal){
 const path=nav.route(start,goal);
 assert.ok(path.length,'destination reached');
 assert.ok(length(path.at(-1),nav.restrict({...goal}))<1e-7);
 let last=start;
 for(const p of path){
  assert.ok(nav.clear(last,p),'waypoint segment is clear');
  assert.ok(nav.clear(p,last),'return segment is clear');
  last=p;
 }
 return path;
}

test('garden and all three outing disks have 36 times their previous area at unchanged scale',()=>{
 for(const area of [-1,0,1,2]){
  const nav=navigatorFor({obstacles:[]},area),radius=worldRadius(area);
  const old=area<0?10.56:10.12;
  assert.ok(Math.abs((radius/old)**2-36)<1e-10);
  const a=point(-200,0),b=point(200,0);
  assert.ok(!nav.clear(a,b));
  const start=nav.restrict(a),end=nav.restrict(b);
  assert.equal(length(start,end),2*radius);
  assert.deepEqual(checkLegs(nav,start,end),[end]);
 }
});

test('tree collision includes keeper width, smooth paths clear each leg and keep the original target',()=>{
 const nav=navigatorFor({obstacles:[obstacle(0,0,1)]},-1);
 assert.ok(!nav.clear(point(4,1.2),point(-4,1.2)));
 assert.ok(nav.clear(point(4,1.27),point(-4,1.27)));
 const a=point(-50,0),b=point(50,0);
 const legs=checkLegs(nav,a,b);
 assert.ok(legs.length>1&&legs.length<6);
 checkLegs(nav,b,a);
 const target={...point(0,0),id:2};
 checkLegs(nav,a,target);assert.equal(target.z,0);
 assert.equal(nav.restrict(target),target);
 assert.equal(target.id,2);assert.equal(target.z,1.26);
});

test('overlapping rocks and coastal trees do not trap the keeper inside obstacles',()=>{
 const obstacles=[obstacle(-.6,0,.9),obstacle(.6,0,.9),obstacle(60.3,0,1.2)];
 const nav=navigatorFor({obstacles},1);
 for(const goal of [point(0,0),point(60.72,0),point(100,0),point(-.6,0)]){
  const p=nav.restrict({...goal});
  assert.ok(nav.clear(p,p));
  assert.ok(Math.hypot(p.x,p.z)<=60.72+1e-7);
  for(const b of obstacles)assert.ok(length(p,b)>=b.r+.26-1e-7);
  checkLegs(nav,point(-4,8),goal);
 }
});

test('closed obstacle ring returns no route',()=>{
 const obstacles=Array.from({length:12},(_,i)=>obstacle(3*Math.cos(i*Math.PI/6),3*Math.sin(i*Math.PI/6),.66));
 const nav=navigatorFor({obstacles},0);
 assert.deepEqual(nav.route(point(0,0),point(10,0)),[]);
});

test('long routes through hundreds of trees are reachable in both directions',t=>{
 const obstacles=[];
 for(let x=-56;x<=56;x+=6)for(let z=-54;z<=54;z+=6){
  if(Math.hypot(x,z)<58)obstacles.push(obstacle(x,z,.88));
 }
 const nav=navigatorFor({obstacles},2),start=point(0,0);
 const now=performance.now();
 for(let i=0;i<36;i++){
  const goal=point(60.65*Math.cos(i*.47),60.65*Math.sin(i*.47));
  checkLegs(nav,start,goal);checkLegs(nav,goal,start);
 }
 t.diagnostic('72 routes with '+obstacles.length+' trees in '+(performance.now()-now).toFixed(1)+' ms');
});
