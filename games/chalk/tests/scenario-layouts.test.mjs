import test from 'node:test';
import assert from 'node:assert/strict';
import { generateScenario, normalizeScenarioConfig, SCENARIO_MAP_LAYOUTS,
  isScenarioPointWalkable, scenarioVehicleRoute } from '../public/scenario-generator.mjs';
import { distanceToRoad, roadOverlapsRect, projectPointToRoad } from '../public/scenario-layouts.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { circleIntersectsSolid, segmentSolidEntry } from '../public/terrain-geometry.mjs';
import { initializeVehicleLogistics } from '../public/vehicle-logistics.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ids=SCENARIO_MAP_LAYOUTS.map(layout=>layout.id);
const clearSegment=(solids,a,b,radius)=>!solids.some(solid=>Number.isFinite(segmentSolidEntry(a,b,solid,radius)));

// Independent flood over the same physical geometry used by the simulation.
// Roads are not assumed to be connected just because metadata says they are.
function reachableFrom(world,origin) {
  const solids=getMovementSolids(world),cols=Math.ceil(world.width/40),rows=Math.ceil(world.height/40);
  const free=new Uint8Array(cols*rows),visited=new Uint8Array(cols*rows);
  const at=index=>({x:(index%cols)*40+20,y:Math.floor(index/cols)*40+20});
  for(let i=0;i<free.length;i++)free[i]=Number(isScenarioPointWalkable(world,at(i),13));
  const start=Math.floor(origin.y/40)*cols+Math.floor(origin.x/40);
  assert.ok(free[start],'assembly has an open first navigation cell');
  visited[start]=1;const queue=[start];
  for(let head=0;head<queue.length;head++) {
    const i=queue[head],x=i%cols,y=Math.floor(i/cols),p=at(i);
    for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
      if(nx<0||ny<0||nx>=cols||ny>=rows)continue;
      const next=ny*cols+nx;
      if(visited[next]||!free[next]||!clearSegment(solids,p,at(next),13))continue;
      visited[next]=1;queue.push(next);
    }
  }
  return p=>{
    const x=Math.floor(p.x/40),y=Math.floor(p.y/40);
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++) {
      const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;
      const i=ny*cols+nx;if(visited[i]&&clearSegment(solids,p,at(i),13))return true;
    }
    return false;
  };
}

test('layout is an independent allowlisted setting and old settings resolve without migration',()=>{
  for(const [mapType,expected] of Object.entries({urban:'old-town',rural:'settlements',industrial:'compounds',river:'braided-river'})) {
    const config=normalizeScenarioConfig({version:1,mapType,seed:81});
    assert.equal(config.mapLayout,'auto');
    assert.equal(generateScenario(config).world.layout.id,expected);
  }
  assert.equal(normalizeScenarioConfig({mapLayout:'invented'}).mapLayout,'auto');
  for(const mapLayout of ids) {
    const config={mapLayout,seed:81,mapSize:2600};
    const town=generateScenario({...config,mapType:'urban'}),rural=generateScenario({...config,mapType:'rural'});
    assert.equal(town.config.mapType,'urban');assert.equal(rural.config.mapType,'rural');
    assert.deepEqual(town.world.roads,rural.world.roads,'changing surface style retains selected route topology');
    assert.equal(town.summary.layoutId,mapLayout);
    assert.deepEqual(generateScenario({...config,mapType:'urban'}),town,'seeded layout, dressing and orders reproduce exactly');
  }
});

test('all six families have distinct topology, diagonal approaches and explicit infantry routes',()=>{
  const signatures=new Set();
  for(const mapLayout of ids) {
    const {world}=generateScenario({mapLayout,mapSize:2600,seed:42});
    const graph=world.roadGraph;
    signatures.add(world.roads.map(road=>`${road.id}:${road.footOnly}:${road.points.length}`).join('|'));
    assert.ok(world.roads.some(road=>road.footOnly),`${mapLayout}: separate infantry passage`);
    assert.ok(world.roads.some(road=>!road.footOnly&&road.points.length>5),`${mapLayout}: continuous curved road`);
    const segments=world.roads.flatMap(road=>road.points.slice(1).map((p,i)=>[road.points[i],p]));
    assert.ok(segments.filter(([a,b])=>Math.abs(a.x-b.x)>1&&Math.abs(a.y-b.y)>1).length>segments.length*.55,`${mapLayout}: no orthogonal street lattice`);
    assert.ok(graph.nodes.length<500&&graph.edges.length<700,'bounded graph and replication size');
    const adjacency=graph.nodes.map(()=>[]);
    for(const edge of graph.edges){adjacency[edge.a].push(edge.b);adjacency[edge.b].push(edge.a);}
    const visited=new Set([0]),queue=[0];
    for(let i=0;i<queue.length;i++)for(const next of adjacency[queue[i]])if(!visited.has(next)){visited.add(next);queue.push(next);}
    assert.equal(visited.size,graph.nodes.length,`${mapLayout}: every sampled centerline joins the network`);
    assert.ok(adjacency.some(neighbors=>neighbors.length>2),`${mapLayout}: real route choices`);
    for(const building of world.buildings)assert.equal(world.roads.some(road=>roadOverlapsRect(road,building,20)),false,`${mapLayout}: a building obstructs a reserved route`);
  }
  assert.equal(signatures.size,6);
});

test('road clearance uses round caps and real segments rather than diagonal bounding boxes',()=>{
  const road={points:[{x:100,y:100},{x:300,y:300}],roadWidth:80,x:60,y:60,w:280,h:280};
  assert.deepEqual(projectPointToRoad({x:150,y:250},road),{x:200,y:200});
  assert.equal(distanceToRoad({x:150,y:250},road),Math.hypot(50,50));
  assert.equal(roadOverlapsRect(road,{x:90,y:260,w:20,h:20}),false,'inside broad bbox, outside the road');
  assert.equal(roadOverlapsRect(road,{x:190,y:190,w:20,h:20}),true);
  assert.equal(roadOverlapsRect(road,{x:55,y:55,w:10,h:10}),false,'outside the rounded start cap');
  assert.equal(roadOverlapsRect(road,{x:70,y:70,w:10,h:10}),true,'inside the rounded start cap');
});

test('all families keep opposing armor, sector objectives and service bays connected at heavy-hull clearance',()=>{
  for(const mapLayout of ids)for(const mapSize of [1800,2600,4200])for(const seed of [0,42,81773]) {
    const label=`${mapLayout}/${mapSize}/${seed}`;
    const s=generateScenario({mapLayout,mapSize,seed,vehicles:true,vehicleCount:2}),solids=getMovementSolids(s.world);
    for(const edge of s.world.roadGraph.edges) {
      const radius=edge.footOnly?13:72,a=s.world.roadGraph.nodes[edge.a],b=s.world.roadGraph.nodes[edge.b];
      assert.ok(clearSegment(solids,a,b,radius),`${label}: ${edge.roadId} has obstructed ${edge.footOnly?'infantry':'vehicle'} clearance`);
    }
    const totals={blue:0,red:0};
    for(const faction of ['blue','red'])for(const start of s.vehicleSpawns[faction])for(const target of s.objectives) {
      const path=scenarioVehicleRoute(s.world,start,target,72);
      assert.ok(path.length,`${label}: ${faction} has no route to ${target.id}`);
      let previous=start,length=0;
      for(const p of path){
        assert.ok(isScenarioPointWalkable(s.world,p,72),`${label}: hull intersects geometry`);
        assert.ok(clearSegment(solids,previous,p,72),`${label}: route cuts across solid terrain`);
        length+=distance(previous,p);previous=p;
      }
      assert.ok(distance(previous,target)<3,`${label}: objective not served by connected vehicle road`);
      if(start===s.vehicleSpawns[faction][0])totals[faction]+=length;
    }
    assert.ok(Math.max(totals.blue,totals.red)/Math.min(totals.blue,totals.red)<1.2,`${label}: unfair combined travel distance to neutral objectives`);
    const state={world:s.world,spawns:s.spawns,vehicles:[]};initializeVehicleLogistics(state);
    assert.equal(state.vehicleLogistics.depots.length,2);
    for(const depot of state.vehicleLogistics.depots) {
      assert.ok(isScenarioPointWalkable(s.world,depot,72),`${label}: service bay lacks hull clearance`);
      assert.ok(distance(depot,s.vehicleSpawns[depot.faction][0])<150,`${label}: starting armor cannot use service bay`);
      const start=s.vehicleSpawns[depot.faction][1],path=scenarioVehicleRoute(s.world,start,depot,72);
      assert.ok(path.length&&distance(path.at(-1),depot)<3,`${label}: service bay inaccessible from road network`);
    }
  }
});

test('rerolling changes settlement positions and route curves within each family',()=>{
  for(const mapLayout of ids) {
    const first=generateScenario({mapLayout,mapSize:2600,mapSeed:0}),second=generateScenario({mapLayout,mapSize:2600,mapSeed:81773});
    // Bridge midpoints remain centered across the channel; bank settlements
    // and the meander carry that family's horizontal geographic variation.
    const moved=first.world.layout.sites.filter(site=>site.kind!=='crossing').map(site=>distance(site,second.world.layout.sites.find(other=>other.id===site.id)));
    assert.ok(moved.reduce((sum,n)=>sum+n,0)/moved.length>25,`${mapLayout}: seeds only changed decorative props`);
    assert.notDeepEqual(first.world.roads,second.world.roads,`${mapLayout}: route curves should follow moved sites`);
  }
});

test('old-town interior blocks and four continuous compound perimeters survive ordinary dressing',()=>{
  for(const seed of [0,42,81773]) {
    const town=generateScenario({mapLayout:'old-town',seed}),{width,height}=town.world;
    const inner=town.world.buildings.filter(b=>b.x>width*.25&&b.x+b.w<width*.76&&b.y>height*.24&&b.y+b.h<height*.77);
    assert.ok(inner.length>=4,'the inner street loops contain actual enterable blocks');
    const {world}=generateScenario({mapLayout:'compounds',seed});
    assert.equal(world.layout.enclosures.length,4);
    for(const enclosure of world.layout.enclosures) {
      const walls=world.structuralSolids.filter(wall=>wall.compoundId===enclosure.id);
      assert.ok(walls.length>=4&&enclosure.gates.some(gate=>gate.vehicle),'each campus has a physical perimeter and vehicle entrance');
      assert.ok(world.buildings.some(b=>b.x>enclosure.x&&b.y>enclosure.y&&b.x+b.w<enclosure.x+enclosure.w&&b.y+b.h<enclosure.y+enclosure.h),'campus has an interior building');
      const points=[];
      for(let t=0;t<=1;t+=.01) {
        points.push({x:enclosure.x+enclosure.w*t,y:enclosure.y+9},{x:enclosure.x+enclosure.w*t,y:enclosure.y+enclosure.h-9},
          {x:enclosure.x+9,y:enclosure.y+enclosure.h*t},{x:enclosure.x+enclosure.w-9,y:enclosure.y+enclosure.h*t});
      }
      for(const p of points) {
        if(enclosure.gates.some(gate=>circleIntersectsSolid(gate,p.x,p.y,0)))continue;
        assert.ok(walls.some(wall=>circleIntersectsSolid(wall,p.x,p.y,0)),`undeclared perimeter gap in ${enclosure.id}`);
      }
      for(const gate of enclosure.gates)assert.ok(gate.roadIds.length&&gate.roadIds.every(id=>world.roads.some(road=>road.id===id)),'every opening belongs to a real route');
    }
  }
});

test('valley shoulders are substantial matching physical rock shapes and stay separate from ballistic walls',()=>{
  for(const seed of [0,42,81773]) {
    const {world}=generateScenario({mapLayout:'valley',seed});
    const rocks=world.terrain.filter(shape=>shape.kind==='rock');
    assert.ok(rocks.length>=6,'the valley has actual rocky shoulders');
    let area=0;
    for(const rock of rocks) {
      const solid=world.navigationSolids.find(solid=>solid.id===rock.id);
      assert.deepEqual(solid.points,rock.points,'rocky slope footprint matches movement');
      assert.equal(isScenarioPointWalkable(world,rock.points[0],13),false);
      assert.equal([...world.walls,...world.structuralSolids].some(wall=>wall.id===rock.id),false,'low slopes do not pretend to be projectile or sight walls');
      area+=Math.abs(rock.points.reduce((sum,a,i)=>{const b=rock.points[(i+1)%rock.points.length];return sum+a.x*b.y-a.y*b.x;},0))/2;
    }
    assert.ok(area>world.width*world.height*.025,'rocky banks materially shape the valley corridor');
  }
});

test('doors, objectives, deployment positions and civilian shelters stay connected across representative families and seeds',()=>{
  for(const mapLayout of ids)for(const mapSize of [1800,2600,4200])for(const seed of [42,81773]) {
    const label=`${mapLayout}/${mapSize}/${seed}`;
    const s=generateScenario({mapLayout,mapSize,seed,vehicles:true,vehicleCount:2,civilianCount:24,alliedSquads:3,enemySquads:3});
    const reachable=reachableFrom(s.world,s.spawns.blue[0]);
    const positions=[...s.spawns.blue,...s.spawns.red,...s.fieldSquadSpawns.blue,...s.fieldSquadSpawns.red,...s.objectives,
      ...s.civilianSpawns,...s.civilianSpawns.map(p=>p.shelter),...s.world.buildings.flatMap(b=>b.doors.flatMap(d=>[d.inside,d.outside]))];
    for(const p of positions){
      assert.ok(isScenarioPointWalkable(s.world,p,12),`${label}: placement overlaps geometry at ${p.x},${p.y}`);
      assert.ok(reachable(p),`${label}: disconnected placement at ${p.x},${p.y}`);
    }
    const demolition=generateScenario({mapLayout,mapSize,seed,gameType:'demolition',vehicles:true,vehicleCount:2});
    assert.ok(reachable(demolition.objectives[0]),`${label}: demolition interaction is disconnected`);
    assert.ok(demolition.world.buildings.some(b=>b.id===demolition.objectives[0].buildingId),`${label}: demolition has no real target building`);
    for(const start of [...demolition.vehicleSpawns.blue,...demolition.vehicleSpawns.red]) {
      const path=scenarioVehicleRoute(demolition.world,start,demolition.objectives[0],72);
      assert.ok(distance(path.at(-1)||start,demolition.objectives[0])<300,`${label}: demolition target out of vehicle support range`);
    }
  }
});

test('braided channels have matching visual and collision polygons and exactly three clear vehicle crossings',()=>{
  for(const seed of [0,42,81773]) {
    const s=generateScenario({mapLayout:'braided-river',mapSize:2600,seed}),world=s.world;
    const water=world.terrain.filter(shape=>shape.kind==='river');
    assert.ok(water.length>20&&world.layout.crossings.length===3);
    for(const shape of water){
      const solid=world.navigationSolids.find(solid=>solid.id===shape.id);
      assert.deepEqual(solid.points,shape.points,'water outline is the collision outline');
      const center={x:shape.points.reduce((sum,p)=>sum+p.x,0)/4,y:shape.points.reduce((sum,p)=>sum+p.y,0)/4};
      assert.equal(circleIntersectsSolid(solid,center.x,center.y,0),true);
      assert.equal(isScenarioPointWalkable(world,center,13),false,'water really blocks infantry');
      assert.equal(shape.bankEdges.length,2,'do not paint artificial cross-channel seams');
    }
    for(const crossing of world.layout.crossings) {
      const road=world.roads.find(road=>road.id===crossing.id);
      assert.equal(road.kind,'bridge');assert.ok(road.roadWidth>=180);
      for(let i=1;i<road.points.length;i++)assert.ok(clearSegment(world.navigationSolids,road.points[i-1],road.points[i],72),'heavy hull fits every crossing');
    }
    for(const y of [100,world.height-100])assert.equal(clearSegment(world.navigationSolids,{x:100,y},{x:world.width-100,y},13),false,'cannot cross beyond the bridge gaps');
  }
});

test('legacy authored rectangle-road worlds remain routable and are not mutated',()=>{
  const world={width:1200,height:900,roads:[{x:80,y:320,w:1040,h:180},{x:520,y:100,w:180,h:700}],walls:[],buildings:[]};
  const before=structuredClone(world),from={x:180,y:410},target={x:610,y:720};
  const path=scenarioVehicleRoute(world,from,target,58);
  assert.ok(path.length>=2);assert.ok(distance(path.at(-1),target)<1);
  assert.deepEqual(world,before,'routing cannot rewrite campaign geometry');
});
