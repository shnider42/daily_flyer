import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {THEATER_REGIONS,regionOf} from '../public/theater-regions.mjs';
import {terrainHeight,lineOfSight} from '../public/terrain.mjs';
import {buildSceneTerrain,terrainMeshSettings,packTerrainGeometry} from '../public/terrain-visuals.mjs';
import {describeTheater,groundUnitParts,bossHullParts,bossComponentParts,THEATER_VISUAL_BUDGET} from '../public/theater-visuals.mjs';
import {THEATER_OPERATIONS} from '../public/theater-operations.mjs';
import {FlightRenderer} from '../public/renderer.mjs';
import {SoftwareFlightRenderer} from '../public/software.mjs';
import {makeAircraft,animateAircraft} from '../public/models.mjs';
import {orientationOf} from '../public/orientation.mjs';
import {atmosphereFor} from '../public/atmosphere.mjs';

function regionMission(id){return {id:'visual-'+id,regionId:id,biome:THEATER_REGIONS[id].biome,runways:[],weather:{timeOfDay:'day'}};}
function webFixture(){return Object.assign(Object.create(FlightRenderer.prototype),{_bossModels:new Map(),_theaterTracers:[],actorsRoot:new THREE.Group()});}

test('five authored regions have different finite landscapes and coherent palettes',()=>{
  const signatures=new Set(),palettes=new Set();
  for(const [id,region]of Object.entries(THEATER_REGIONS)){
    const mission=regionMission(id);assert.equal(regionOf(mission),region);
    const samples=[];for(let x=-8000;x<=8000;x+=1600)for(let z=-8500;z<=8500;z+=1700){const y=terrainHeight(x,z,mission);assert.ok(Number.isFinite(y));assert.ok(y>-100&&y<4000);samples.push(Math.round(y));}
    signatures.add(JSON.stringify(samples));palettes.add(JSON.stringify(atmosphereFor(mission).ground));
  }
  assert.equal(signatures.size,5);assert.equal(palettes.size,5);assert.equal(regionOf({biome:'countryside'}),null);
  assert.ok(terrainHeight(6500,-7000,regionMission('coastal'))<0,'carrier starts on water');
  assert.ok(terrainHeight(-2500,3000,regionMission('alpine'))<300,'western ground route stays in the valley');
});

test('both regional render budgets retain the exact collision triangles close to the aircraft',()=>{
  for(const id of ['alpine','arctic','industrial'])for(const software of [false,true]){
    const mission=regionMission(id),settings=terrainMeshSettings(mission,'low',software);
    assert.equal(settings.cell,64);
    const mesh=buildSceneTerrain({x:0,z:0,mission,quality:'low',software,radius:12000,sampleHeight:(x,z)=>terrainHeight(x,z,mission)});
    assert.ok(mesh.triangles<24000,'regional terrain has bounded triangles');
    const tile=mesh.tiles.find(t=>t.x===64&&t.z===0&&t.size===64);assert.ok(tile);
    const v=tile.indices.slice(0,3).map(i=>mesh.vertices[i]);
    const center={x:(v[0][0]+v[1][0]+v[2][0])/3,z:(v[0][2]+v[1][2]+v[2][2])/3},sample=terrainHeight(center.x,center.z,mission);
    if(sample>0)assert.ok(Math.abs((v[0][1]+v[1][1]+v[2][1])/3+.12-sample)<1e-8,'visible ground and collision use the same diagonal');
    const packed=packTerrainGeometry(mesh,mission,THEATER_REGIONS[id].ground);
    assert.ok(packed.positions.every(Number.isFinite));assert.ok(packed.colors.every(Number.isFinite));
  }
});

test('authored scenery and roads stay bounded, deterministic and clear about battlefield silhouettes',()=>{
  for(const id of Object.keys(THEATER_REGIONS)){
    const mission=THEATER_OPERATIONS.find(m=>m.regionId===id)||regionMission(id),sample=(x,z)=>terrainHeight(x,z,mission),a=describeTheater(mission,sample),b=describeTheater(mission,sample);
    assert.deepEqual(a,b);assert.ok(a.parts.length>15&&a.parts.length<=THEATER_VISUAL_BUDGET.landmarkParts);assert.ok(a.roads.length<=THEATER_VISUAL_BUDGET.roadTiles);
    for(const p of a.parts)for(const key of ['x','y','z','sx','sy','sz'])assert.ok(Number.isFinite(p[key]),id+' '+key);
  }
  const silhouettes=new Set(['armor','artillery','radar','sam','convoy'].map(role=>JSON.stringify(groundUnitParts({role,friendly:false}))));assert.equal(silhouettes.size,5);
  assert.notDeepEqual(groundUnitParts({role:'armor',friendly:false}),groundUnitParts({role:'armor',friendly:true}));
});

test('WebGL boss component coordinates remain authoritative through attitude, damage and disappearance',()=>{
  const renderer=webFixture(),boss={id:'heavy',type:'fortress',x:120,y:2200,z:450,heading:.8,pitch:.3,roll:-.25,phase:'engage',components:[{id:'engine',role:'engine',hitRadius:25,x:-20,y:2240,z:390,health:100,maxHealth:100}]};
  renderer._updateTheaterCombat({bosses:[boss],targets:[],time:0});
  const model=renderer._bossModels.get('heavy'),piece=model.components.get('engine'),q=orientationOf(boss);
  assert.deepEqual(piece.position.toArray(),[-20,2240,390]);assert.ok(piece.quaternion.angleTo(new THREE.Quaternion(q.x,q.y,q.z,q.w))<1e-7);
  boss.components[0].health=0;renderer._updateTheaterCombat({bosses:[boss],time:.1});assert.equal(piece.userData.disabled,true);piece.traverse(o=>{if(o.isMesh)assert.equal(o.material.color.getHexString(),'303b42');});
  boss.phase='destroyed';renderer._updateTheaterCombat({bosses:[boss],time:.2});assert.equal(model.group.visible,false);
  renderer._updateTheaterCombat({bosses:[],time:.3});assert.equal(renderer.actorsRoot.children.length,0);assert.equal(renderer._bossModels.size,0);
});

test('Canvas boss parts honor the full canonical attitude and use exact regional terrain masking',()=>{
  const renderer=Object.create(SoftwareFlightRenderer.prototype),vertices=[];
  renderer._visibleSphere=()=>true;renderer._worldQuad=(...args)=>vertices.push(...args.slice(0,4));
  const pose={x:150,y:600,z:-200,heading:.9,pitch:.35,roll:-.4},part={kind:'box',x:12,y:5,z:-18,sx:8,sy:10,sz:20,color:'#798b92'};
  renderer._descriptorPart(part,pose);
  const mean=vertices.reduce((a,v)=>a.add(new THREE.Vector3(...v)),new THREE.Vector3()).divideScalar(vertices.length),q=orientationOf(pose),expected=new THREE.Vector3(part.x,part.y,part.z).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w)).add(new THREE.Vector3(pose.x,pose.y,pose.z));
  assert.ok(mean.distanceTo(expected)<1e-8,'weakpoint mesh follows the same transform as its hit center');
  const mission=regionMission('alpine');renderer.mission=mission;renderer.camera={position:{x:-2500,y:450,z:0}};
  const target={x:2600,y:450,z:0};assert.equal(renderer._terrainHides(target.x,target.y,target.z),!lineOfSight(renderer.camera.position,target,mission,.1));
});

test('modeled control surfaces respond to real input and flaps independently in each renderer clone',()=>{
  for(const id of ['f16','f18','a10']){
    const first=makeAircraft(id),second=makeAircraft(id),moving=first.userData.controlSurfaces;
    assert.equal(moving.length,4);assert.ok(first.userData.geometryStats.drawCalls<=30);
    animateAircraft(first,{flaps:true,controlInput:{pitch:.8,roll:0}},.5);
    assert.ok(moving.filter(m=>m.userData.surfaceRole==='flap').every(m=>m.rotation.x<-.4));
    assert.ok(moving.filter(m=>m.userData.surfaceRole==='elevator').every(m=>m.rotation.x>.24));
    assert.ok(second.userData.controlSurfaces.every(m=>m.rotation.x===0),'uncontrolled aircraft stay neutral');
    animateAircraft(first,{flaps:false,controlInput:{pitch:0,roll:1}},.5);
    const flaps=moving.filter(m=>m.userData.surfaceRole==='flap');assert.ok(flaps[0].rotation.x*flaps[1].rotation.x<0,'roll deflects the surfaces in opposite directions');
    assert.ok(bossHullParts({type:'fortress'}).length<30&&bossComponentParts({role:'engine'}).length<8);
  }
});

test('Canvas static scenery masks visible geometry with a bounded fair cache and skips offscreen rays',()=>{
  const renderer=Object.create(SoftwareFlightRenderer.prototype),parts=Array.from({length:19},(_,i)=>({kind:'box',x:i*10,y:50,z:100,sx:10,sy:10,sz:10,color:'#798b92'}));
  parts.push({...parts[0],x:9000});
  let rays=0,draws=0;Object.assign(renderer,{camera:{position:{x:0,y:500,z:0}},time:0,_visibilityFar:10000,_theater:{parts,roads:[]},_visibleSphere:(x)=>x<9000,_terrainHides:()=>{rays++;return false;},_descriptorPart:()=>draws++});
  for(let frame=0;frame<4;frame++){const before=rays;renderer._theaterScenery();renderer.time+=1/60;assert.ok(rays-before<=THEATER_VISUAL_BUDGET.occlusionRays);}
  assert.equal(rays,19,'each visible part is traced once; the offscreen part never is');
  rays=draws=0;renderer.time=2;renderer._theaterScenery();assert.equal(rays,0);assert.equal(draws,19,'a stationary camera keeps an exact result');
  renderer.camera.position.x=2000;renderer.time+=1/60;renderer._theaterScenery();assert.equal(rays,THEATER_VISUAL_BUDGET.occlusionRays,'teleport invalidates visibility without a ray spike');
});
