import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import {CREW_AIRCRAFT,getCrewStations} from '../public/crew-aircraft.mjs';
import {getMission,AIRCRAFT} from '../public/campaign.mjs';
import {gunshipStationPose} from '../public/gunship.mjs';
import {gunshipStationLayout,makeGunshipStation,fitGunshipStation,updateGunshipStation} from '../public/gunship-views.mjs';
import {FlightRenderer} from '../public/renderer.mjs';
import {SoftwareFlightRenderer} from '../public/software.mjs';
import {orientationFromEuler} from '../public/orientation.mjs';
import {aircraftGeometryStats} from '../public/model-batching.mjs';
import {createCrewMission} from '../public/crew-missions.mjs';
import {FlightSimulation} from '../public/sim.mjs';

const stations=Object.keys(CREW_AIRCRAFT).flatMap(aircraft=>getCrewStations(aircraft).map(station=>({aircraft,station})));
const vector=p=>new THREE.Vector3(p.x,p.y,p.z);
const close=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-6,`${label}: ${a} vs ${b}`);
const closeVector=(a,b,label)=>close(a.distanceTo(b),0,label);
function canvas(){const noop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});return {width:1280,height:720,getContext:()=>ctx,getBoundingClientRect:()=>({width:1280,height:720})};}
function renderers(){
  const web=Object.create(FlightRenderer.prototype),mission=getMission('gunship-nightwatch');
  Object.assign(web,{width:1280,height:720,settings:{},time:0,mission,camera:new THREE.PerspectiveCamera(59,16/9,.35,95000),_plane:new THREE.Group(),_cockpit:new THREE.Group(),_visualGearOffset:0,_cameraInitialized:false});
  web._plane.userData.length=29.8;
  const software=new SoftwareFlightRenderer(canvas(),{quality:'medium'});software.loadMission(mission,AIRCRAFT.ac130);
  return {web,software};
}
function dispose(object){object.traverse(part=>{part.geometry?.dispose();for(const mat of Array.isArray(part.material)?part.material:part.material?[part.material]:[]){mat.map?.dispose();mat.dispose();}});}
function inside(point,polygon){let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}

test('all aircraft crew cameras share their station ray in WebGL and compatibility rendering',()=>{
  const {web,software}=renderers();
  for(const {aircraft,station} of stations)for(const orientation of[orientationFromEuler(.4,.3,.6),orientationFromEuler(.8,Math.PI/2,.3),orientationFromEuler(0,0,Math.PI)])for(const zoom of[false,true]){
    const p={x:50,y:1200,z:300,aircraft,orientation,speed:100},gunner={seat:station.id,yaw:station.aimLimits.yawMax*.4,pitch:station.aimLimits.pitchMin*.4,zoom};
    const view=gunshipStationPose(p,station.id,gunner);
    web._updateCamera(p,1/60,{camera:'gunner',gunner});software._camera(p,1/60,{camera:'gunner',gunner});
    for(const renderer of[web,software]){
      closeVector(renderer.camera.position,vector(view.eye),station.id+' eye');
      closeVector(renderer.camera.getWorldDirection(new THREE.Vector3()),vector(view.direction),station.id+' aim direction');
      closeVector(renderer.camera.up,vector(view.up),station.id+' airframe up');
      assert.equal(renderer.camera.fov,zoom?station.zoomFov:station.fov);
    }
    const point=software.project(view.eye.x+view.direction.x*2000,view.eye.y+view.direction.y*2000,view.eye.z+view.direction.z*2000);
    close(point.x,640,station.id+' horizontal reticle alignment');close(point.y,360,station.id+' vertical reticle alignment');
    assert.equal(web._plane.visible,false);assert.equal(web._gunshipStation.userData.layout.kind,station.kind);
  }
  dispose(web._gunshipStation);software.dispose();
});

test('crew interiors remain bounded and leave the aiming area clear at desktop and phone dimensions',()=>{
  for(const [width,height] of [[1280,720],[2560,1440],[390,844],[844,390]])for(const {station} of stations){
    const layout=gunshipStationLayout(station.id,width,height),model=makeGunshipStation(station.id,width,height);
    fitGunshipStation(model,new THREE.PerspectiveCamera(station.fov,width/height,.35,95000));
    assert.ok(Number.isFinite(model.scale.x)&&model.scale.x>0);
    for(const x of[.4,.5,.6])for(const y of[.35,.5,.59]){
      const p=[width*x,height*y];assert.ok(inside(p,layout.opening));
      const weapons=layout.variant==='turret'?[...layout.turretBarrels,...layout.turretBreeches]:[layout.barrel,layout.breech];
      for(const polygon of[...layout.panels,...weapons])assert.equal(inside(p,polygon),false,station.id+' clear sight');
    }
    const stats=aircraftGeometryStats(model);assert.ok(stats.drawCalls<=40,station.id+' bounded station draw calls');assert.ok(stats.triangles<5000,station.id+' bounded station geometry');
    model.traverse(part=>{if(part.geometry)for(const value of part.geometry.attributes.position.array)assert.ok(Number.isFinite(value));});
    dispose(model);
  }
});

test('nonweapon stations have distinct optics or cargo interiors and never show gun recoil',()=>{
  const expected={'b17-top':'turret','b17-tail':'turret','b17-bombardier':'bombsight','b17-observer':'observer','c47-navigator':'observer','c47-loadmaster':'cargo','f14-rio':'observer'};
  for(const [seat,variant] of Object.entries(expected)){
    const model=makeGunshipStation(seat),layout=model.userData.layout;
    assert.equal(layout.variant,variant);
    if(layout.kind!=='gunner'){
      assert.deepEqual(layout.barrel,[]);assert.deepEqual(layout.breech,[]);assert.equal(model.userData.gun.children.length,0);
      updateGunshipStation(model,{stations:{[seat]:{shots:0}}},0);updateGunshipStation(model,{stations:{[seat]:{shots:1}}},.1);assert.equal(model.userData.gun.position.y,0);
    }
    dispose(model);
  }
});

test('shared AC-130 preserves the Nightwatch scene without giving its scenery to other crew aircraft',()=>{
  const {web,software}=renderers(),night=getMission('gunship-nightwatch'),shared=createCrewMission('ac130');
  web.mission=shared;
  for(const target of shared.targets){const model=web._makeTarget(target);assert.equal(model.name,'gunship-target-'+target.id);dispose(model);}
  web.mission=createCrewMission('b17');const depot=web._makeTarget(web.mission.targets[0]);assert.equal(depot.name.startsWith('gunship-target-'),false);dispose(depot);
  const counts=[];
  for(const mission of[night,shared]){
    software.loadMission(mission,AIRCRAFT.ac130);software.render(new FlightSimulation(mission),1/60,{camera:'gunner',gunner:{seat:'25mm'}});
    counts.push(software.stats.triangles);
  }
  assert.ok(counts[1]>=counts[0]*.99&&counts[1]<=counts[0]*1.05,'the same initial Nightwatch scene retains its roads and detailed installations');
  software.dispose();
});
