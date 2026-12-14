import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, houseRevealed, renderMinimap, missionLighting, muzzleOrigin, muzzleProfile, muzzleLightPolygon } from '../public/renderer.mjs';
import { prepareBuildingInteriors } from '../public/building-geometry.mjs';
import { breachAtBlast, createDestructionState, syncBuildingDamage } from '../public/destruction.mjs';
import { projectileStreak } from '../public/gunplay-visuals.mjs';
import { createGame } from '../public/sim.mjs';
import { SCOPE_FOCUS } from '../public/specialist-optics.mjs';

function fixture(ratio=1) {
  const methods = { measureText: text => ({width:String(text).length*6}) };
  const ctx = new Proxy(methods, {get:(target,key)=>key in target ? target[key] : (()=>{})});
  const canvas = {clientWidth:1440,clientHeight:900,width:0,height:0,getContext:()=>ctx};
  const renderer = new Renderer(canvas);
  renderer.resize(1440,900,ratio);
  const actor = {id:1,x:1200,y:950,angle:0,team:'squad',role:'leader',alive:true,hp:100,maxHp:100,suppression:0};
  const state = {world:{width:2400,height:1900,buildings:[],props:[]},seed:17,missionIndex:0,playerId:1,role:'leader',squad:[actor],time:0};
  // The fixture has an already baked district; these tests exercise the frame
  // and coordinate contract rather than the browser's Canvas rasterizer.
  renderer.mapCache = {width:2400,height:1900}; renderer.mapIdentity=state.world; renderer.mapMission=0; renderer.mapSeed=17;
  return {renderer,canvas,state,actor};
}
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} differs from ${expected}`);
const desktopHudObstacles=(width,height)=>[
  {left:0,top:0,right:width,bottom:60},
  {left:22,top:72,right:402,bottom:250},
  {left:22,top:height-340,right:447,bottom:height-180},
  {left:22,top:height-164,right:562,bottom:height-28},
  {left:width-264,top:height-340,right:width-22,bottom:height-28},
];
const desktopZoomSweep=[...Array.from({length:13},(_,i)=>(80+i*5)/100),...Array.from({length:12},(_,i)=>(135-i*5)/100)];

test('independent allies use player sight and never reveal their own or hostile rooms', () => {
  const { renderer, state, actor } = fixture(), drawn = [];
  state.world.walls = [{ id: 'screen', x: 1280, y: 800, w: 10, h: 400 }];
  state.allies = [
    { ...actor, id: 801, team: 'allied', x: 1240, y: 950, visible: true },
    { ...actor, id: 802, team: 'allied', x: 1320, y: 950, visible: true },
    { ...actor, id: 803, team: 'allied', x: 1240, y: 920, visible: false },
  ];
  state.enemies = [{ ...actor, id: 804, team: 'enemy', x: 1350, y: 950, visible: false }];
  renderer.drawActor = (_ctx, unit) => drawn.push(unit.id);
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.ok(drawn.includes(801));
  assert.ok(!drawn.includes(802), 'a stale visible flag cannot see through a wall');
  assert.ok(!drawn.includes(803), 'authority can hide an independent ally');
  assert.ok(!drawn.includes(804), 'a friendly patrol does not expand player sight');
  assert.equal(state.squad.length, 1);
});

test('ambient flames require current squad sight, clip to masonry, and stay beneath fog memory', () => {
  const { renderer, state } = fixture(), drawn = [], order = [];
  state.missionIndex = 2; renderer.mapMission = 2;
  state.world.walls = [{ id: 'screen', x: 1280, y: 800, w: 10, h: 400 }];
  state.world.ambientFires = [
    { id: 'near', x: 1250, y: 950, intensity: .8, phase: 3 },
    { id: 'behind-wall', x: 1320, y: 950, intensity: .8, phase: 1 },
    { id: 'far', x: 2200, y: 150, intensity: .8, phase: 2 },
  ];
  renderer.drawFire = (_ctx, x, y, time) => { drawn.push({ x, y, time }); order.push('fire'); };
  renderer.radialSprite = () => ({});
  renderer.sharedSight.draw = () => order.push('sight');
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.deepEqual(drawn, [{ x: 1250, y: 950, time: 3 }]);
  assert.ok(order.indexOf('fire') < order.indexOf('sight'));
  const mask = renderer.ambientFireMasks.get('near');
  assert.ok(mask.every(point => point.x < 1280.001), 'the glow cannot spill through the nearby solid facade');
  renderer.drawAmbientFires(renderer.ctx, state, 200, { reducedMotion: true });
  assert.deepEqual(drawn[1], drawn[0], 'reduced motion keeps a steady flame and plume');
  assert.equal(renderer.ambientFireMasks.get('near'), mask, 'a stationary fire reuses its visibility fan');
  drawn.length = 0;
  renderer.drawAmbientFires(renderer.ctx, state, 300, { showMap: true });
  renderer.drawAmbientFires(renderer.ctx, state, 300, { menu: true });
  assert.equal(drawn.length, 0, 'ambient decoration never reveals extra intelligence on the map');
  state.world.walls = []; state.world.geometryRevision = 1;
  renderer.drawAmbientFires(renderer.ctx, state, 300, {});
  assert.notEqual(renderer.ambientFireMasks.get('near'), mask, 'a new breach refreshes local fire light geometry');
  assert.equal(drawn.length, 2, 'the former hidden source appears only after its sight obstruction is removed');
});

test('public recon flares add bounded night illumination under fog without admitting hidden actors', () => {
  const { renderer, state, actor } = fixture(), images = [], order = [], actors = [];
  state.mission = { lighting: 'night' }; state.time = 4;
  const flare = { x: actor.x + 50, y: actor.y, radius: 900, createdAt: 1, expiresAt: 12 };
  state.scenarioState = { vehicleRecon: { flares: [
    { ...flare, id: 'expired', expiresAt: 3 }, { ...flare, id: 'future', createdAt: 5 },
    { ...flare, id: 'invalid', x: NaN }, ...Array.from({ length: 8 }, (_, i) => ({ ...flare, id: i, x: flare.x + i })),
  ], contacts: [{ x: 1280, y: 950, unconfirmed: true }] } };
  state.enemies = [{ ...actor, id: 99, team: 'enemy', visible: false }];
  const before = structuredClone(state.scenarioState);
  renderer.radialSprite = key => ({ key });
  renderer.ctx.drawImage = (image, ...args) => { if (image?.key === 'recon-flare-light') { images.push(args); order.push('flare'); } };
  renderer.sharedSight.draw = () => order.push('fog');
  renderer.drawActor = (_ctx, a) => actors.push(a.id);
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.equal(images.length, 6, 'a frame has at most six active public flare pools');
  assert.ok(images.every(args => args.every(Number.isFinite) && args[2] <= 1200 && args[3] <= 1200));
  assert.ok(order.lastIndexOf('flare') < order.indexOf('fog'), 'normal fog remains above the physical ground illumination');
  assert.deepEqual(actors, [actor.id], 'the lighting pass cannot promote an authority-hidden actor');
  assert.deepEqual(state.scenarioState, before, 'flare and anonymous contact data remain unchanged');
  images.length = 0;
  for (const view of [{ showMap: true }, { menu: true }]) renderer.drawVehicleFlareLight(renderer.ctx, state, view);
  state.mission.lighting = 'day'; renderer.drawVehicleFlareLight(renderer.ctx, state);
  assert.equal(images.length, 0, 'daylight, briefing and overview receive no lighting overlay');
});

test('flare light excludes intact interiors and follows the mounted viewing cone, with no passenger glow', () => {
  const { renderer, state, actor } = fixture(), rectangles = [], arcs = [], clips = [], images = [];
  renderer.camera = { x: actor.x, y: actor.y, zoom: 1 };
  state.mission = { lighting: 'night' }; state.time = 4; state.personalVehicleSight = true;
  state.scenarioState = { vehicleRecon: { flares: [{ id: 1, x: actor.x, y: actor.y, radius: 300, createdAt: 1, expiresAt: 12 }] } };
  state.world.buildings = [{ id: 'closed-room', x: 1240, y: 930, w: 90, h: 80 }];
  actor.vehicleId = 90; actor.vehicleSeat = 'driver';
  state.vehicles = [{ id: 90, profileId: 'blue-heavy', kind: 'tank', x: actor.x, y: actor.y, angle: 0, turretAngle: Math.PI,
    operation: { difficulty: 'hardcore', spotterAngle: Math.PI / 2 }, hp: 100 }];
  renderer.radialSprite = () => ({}); renderer.ctx.drawImage = (...args) => images.push(args);
  renderer.ctx.rect = (...args) => rectangles.push(args); renderer.ctx.arc = (...args) => arcs.push(args); renderer.ctx.clip = rule => clips.push(rule);
  renderer.drawVehicleFlareLight(renderer.ctx, state);
  assert.equal(images.length, 1); assert.ok(rectangles.some(rect => rect.join(',') === '1240,930,90,80'));
  assert.equal(clips[0], 'evenodd', 'intact building footprints are cut out of the light');
  const cone = arcs.find(arc => arc[2] > state.world.width);
  assert.ok(cone); near(cone[3], -Math.PI * .31 / 2); near(cone[4], Math.PI * .31 / 2);
  assert.equal(clips.length, 2, 'the exterior pool is also clipped to the actual driver port');
  images.length = 0; actor.vehicleSeat = 'passenger1'; state.vehicles[0].profileId = 'blue-apc'; state.vehicles[0].kind = 'apc';
  renderer.drawVehicleFlareLight(renderer.ctx, state);
  assert.equal(images.length, 0, 'an enclosed Hardcore passenger receives no exterior illumination');
});

test('cursor world mapping uses CSS viewport dimensions at every render resolution', () => {
  let expected;
  for (const ratio of [.5,.75,1,1.5,2]) {
    const {renderer,canvas,state}=fixture(ratio);
    renderer.updateCamera(state,{zoom:1.3,reducedMotion:true});
    const cursor={x:431.5,y:199.25}, point=renderer.screenToWorld(cursor.x,cursor.y);
    const back=renderer.worldToScreen(point.x,point.y);
    near(back.x,cursor.x); near(back.y,cursor.y);
    assert.equal(canvas.width,Math.round(1440*ratio)); assert.equal(canvas.height,Math.round(900*ratio));
    if(expected){near(point.x,expected.x);near(point.y,expected.y);} else expected=point;
  }
});

test('drawing a prepared frame cannot move the camera after cursor input was calculated', () => {
  const {renderer,state,actor}=fixture();
  const view={zoom:1.1,quality:'performance',reducedMotion:true,lookahead:.5,pointer:{x:1100,y:390}};
  renderer.updateCamera(state,view);
  const camera={...renderer.camera}, aim=renderer.screenToWorld(1100,390);
  // Movement occurs in the simulation between camera preparation and drawing.
  actor.x+=80; actor.y-=30;
  renderer.render(state,{...view,cameraPrepared:true});
  assert.deepEqual(renderer.camera,camera);
  assert.deepEqual(renderer.screenToWorld(1100,390),aim);
  renderer.updateCamera(state,view);
  assert.notDeepEqual(renderer.camera,camera,'the next frame can track the moved soldier');
});

test('the Cordon spawn stays clear of the desktop HUD at 1280×720 without camera drift or aim remapping', () => {
  const {renderer,state,actor}=fixture();
  renderer.resize(1280,720,1); actor.x=200; actor.y=1720;
  const desktopObstacles=[
    {left:0,top:0,right:1280,bottom:60},
    {left:24,top:88,right:390,bottom:194},
    {left:24,top:408,right:350,bottom:620},
    {left:24,top:650,right:900,bottom:708},
    {left:1000,top:616,right:1260,bottom:708},
  ];
  renderer.updateCamera(state,{zoom:1});
  const before=renderer.worldToScreen(actor.x,actor.y), panel=desktopObstacles[2];
  assert.ok(before.x>panel.left&&before.x<panel.right&&before.y>panel.top&&before.y<panel.bottom,'fixture reproduces the covered soldier');
  const view={zoom:1,lookahead:0,quality:'performance',desktopObstacles};
  renderer.updateCamera(state,view);
  const clear=renderer.worldToScreen(actor.x,actor.y);
  for(const rect of desktopObstacles) assert.ok(clear.x<=rect.left-32||clear.x>=rect.right+32||clear.y<=rect.top-32||clear.y>=rect.bottom+32,'soldier and ring clear every HUD panel');
  assert.ok(Math.hypot(clear.x-before.x,clear.y-before.y)<100,'framing uses the nearby clear edge');
  const camera={...renderer.camera}, aim=renderer.screenToWorld(800,350);
  for(let i=0;i<12;i++) renderer.updateCamera(state,{...view,pointer:{x:100+i*70,y:220}});
  near(renderer.camera.x,camera.x); near(renderer.camera.y,camera.y);
  renderer.render(state,{...view,cameraPrepared:true});
  assert.deepEqual(renderer.screenToWorld(800,350),aim,'prepared rendering retains the adjusted aim transform');
  const bottomOverscan=(renderer.camera.y+renderer.height/renderer.camera.zoom/2-state.world.height)*renderer.camera.zoom;
  assert.ok(bottomOverscan<=renderer.height*.35,'extra map-edge framing stays bounded');
});

test('the complete Cordon insertion clears desktop HUD panels for every controlled soldier at 720p and 1440p', () => {
  const insertion=createGame({mission:0,seed:17}).squad;
  for(const [width,height] of [[1280,720],[2560,1440]]) for(const selected of insertion) {
    const {renderer,state}=fixture();
    renderer.resize(width,height,1);
    state.squad=insertion.map(actor=>({...actor})); state.playerId=selected.id;
    const desktopObstacles=desktopHudObstacles(width,height);
    const view={zoom:1,lookahead:0,quality:'performance',desktopObstacles};
    renderer.updateCamera(state,view);
    for(const actor of state.squad) {
      const point=renderer.worldToScreen(actor.x,actor.y), context=`${width}×${height}, controlling ${selected.name}, framing ${actor.name}`;
      assert.ok(point.x>=32-1e-7&&point.x<=width-32+1e-7&&point.y>=32-1e-7&&point.y<=height-32+1e-7,`${context}: soldier and ring stay on screen`);
      for(const rect of desktopObstacles) assert.ok(point.x<=rect.left-32+1e-7||point.x>=rect.right+32-1e-7||point.y<=rect.top-32+1e-7||point.y>=rect.bottom+32-1e-7,`${context}: clear every panel`);
    }
    const camera={...renderer.camera};
    for(let i=0;i<12;i++) renderer.updateCamera(state,{...view,pointer:{x:80+i*70,y:220}});
    near(renderer.camera.x,camera.x); near(renderer.camera.y,camera.y);
    const preparedCamera={...renderer.camera}, aim=renderer.screenToWorld(width*.6,height*.45);
    // A follower can move between input preparation and drawing. Rendering
    // must retain the exact transform used to map this frame's mouse aim.
    state.squad.find(actor=>actor.id!==selected.id).x+=80;
    renderer.render(state,{...view,cameraPrepared:true});
    assert.deepEqual(renderer.camera,preparedCamera);
    assert.deepEqual(renderer.screenToWorld(width*.6,height*.45),aim);
    const halfW=width/camera.zoom/2,halfH=height/camera.zoom/2;
    assert.ok(Math.max(0,halfW-camera.x,camera.x+halfW-state.world.width)*camera.zoom<=Math.min(360,width*.35)+1e-7);
    assert.ok(Math.max(0,halfH-camera.y,camera.y+halfH-state.world.height)*camera.zoom<=Math.min(360,height*.35)+1e-7);
  }
});

test('runtime desktop zoom stays on the controlled or followed soldier instead of an off-center mouse', () => {
  for(const followActorId of [null,2]) {
    const {renderer,state,actor}=fixture();
    state.squad.push({...actor,id:2,x:1480,y:1050});
    const target=state.squad.find(soldier=>soldier.id===(followActorId||state.playerId));
    for(const zoom of desktopZoomSweep) {
      const view={zoom,followActorId,lookahead:0,pointer:{x:35,y:renderer.height-25},quality:'performance'};
      for(let frame=0;frame<4;frame++) {
        const previousZoom=renderer.camera.zoom;
        renderer.lastRender=performance.now()-1000/60;
        renderer.updateCamera(state,view);
        const point=renderer.worldToScreen(target.x,target.y), targetZoom=1.2*zoom;
        near(point.x,renderer.width/2); near(point.y,renderer.height/2);
        assert.ok(renderer.camera.zoom>=Math.min(previousZoom,targetZoom)-1e-8&&renderer.camera.zoom<=Math.max(previousZoom,targetZoom)+1e-8,'eased zoom stays between its previous and requested values');
      }
      const camera={...renderer.camera}, aim=renderer.screenToWorld(view.pointer.x,view.pointer.y);
      const projectedAim=renderer.worldToScreen(aim.x,aim.y);
      near(projectedAim.x,view.pointer.x); near(projectedAim.y,view.pointer.y);
      renderer.render(state,{...view,cameraPrepared:true});
      assert.deepEqual(renderer.camera,camera,'drawing preserves the prepared player-centered zoom');
      assert.deepEqual(renderer.screenToWorld(view.pointer.x,view.pointer.y),aim);
    }
  }
});

test('runtime desktop zoom keeps every Cordon soldier clear of corner HUD panels throughout eased 80–140% zoom and back', () => {
  const insertion=createGame({mission:0,seed:17}).squad;
  for(const [width,height] of [[1280,720],[2560,1440]]) for(const selected of insertion) {
    const {renderer,state}=fixture();
    renderer.resize(width,height,1);
    state.squad=insertion.map(actor=>({...actor})); state.playerId=selected.id;
    const desktopObstacles=desktopHudObstacles(width,height);
    for(const zoom of desktopZoomSweep) {
      const view={zoom,lookahead:0,pointer:{x:width-30,y:20},quality:'performance',desktopObstacles};
      for(let frame=0;frame<4;frame++) {
        renderer.lastRender=performance.now()-1000/60;
        renderer.updateCamera(state,view);
        for(const actor of state.squad) {
          const point=renderer.worldToScreen(actor.x,actor.y), context=`${width}×${height}, ${zoom*100}% target, controlling ${selected.name}, framing ${actor.name}`;
          assert.ok(point.x>=32-1e-7&&point.x<=width-32+1e-7&&point.y>=32-1e-7&&point.y<=height-32+1e-7,`${context}: stays on screen`);
          for(const rect of desktopObstacles) assert.ok(point.x<=rect.left-32+1e-7||point.x>=rect.right+32-1e-7||point.y<=rect.top-32+1e-7||point.y>=rect.bottom+32-1e-7,`${context}: clears HUD`);
        }
      }
      const camera={...renderer.camera}, aim=renderer.screenToWorld(view.pointer.x,view.pointer.y);
      renderer.render(state,{...view,cameraPrepared:true});
      assert.deepEqual(renderer.camera,camera,'corner clearance cannot be recomputed after aim mapping');
      assert.deepEqual(renderer.screenToWorld(view.pointer.x,view.pointer.y),aim);
    }
  }
});

test('nearby downed squadmates stay visible while deceased, distant and invalid members cannot pull the desktop camera', () => {
  const {renderer,state,actor}=fixture();
  renderer.resize(1280,720,1); actor.x=200; actor.y=1720;
  const view={zoom:1,reducedMotion:true,desktopObstacles:[{left:24,top:408,right:350,bottom:620}]};
  renderer.updateCamera(state,view);
  const soloCamera={...renderer.camera};
  const casualty={...actor,id:2,x:200,y:1824,downed:true};
  state.squad.push(casualty);
  renderer.updateCamera(state,view);
  assert.notDeepEqual(renderer.camera,soloCamera,'a nearby casualty also receives clearance');
  const point=renderer.worldToScreen(casualty.x,casualty.y), rect=view.desktopObstacles[0];
  assert.ok(point.x<=rect.left-32+1e-7||point.x>=rect.right+32-1e-7||point.y<=rect.top-32+1e-7||point.y>=rect.bottom+32-1e-7);
  const camera={...renderer.camera};
  state.squad.push({...actor,id:3,x:actor.x-179,alive:false},{...actor,id:4,x:actor.x-181},{...actor,id:5,x:NaN});
  renderer.updateCamera(state,view);
  assert.deepEqual(renderer.camera,camera,'only living finite positions within 180 world units affect formation clearance');
});

test('desktop camera prioritizes the controlled soldier when the nearby formation cannot fit between panels', () => {
  const {renderer,state,actor}=fixture();
  renderer.resize(1280,720,1); actor.x=200; actor.y=1720;
  const view={zoom:1,reducedMotion:true,desktopObstacles:[{left:0,top:0,right:250,bottom:720},{left:350,top:0,right:1280,bottom:720}]};
  renderer.updateCamera(state,view);
  const camera={...renderer.camera};
  state.squad.push({...actor,id:2,x:140},{...actor,id:3,x:260});
  for(let i=0;i<12;i++) renderer.updateCamera(state,view);
  near(renderer.camera.x,camera.x); near(renderer.camera.y,camera.y); near(renderer.camera.zoom,camera.zoom);
  const point=renderer.worldToScreen(actor.x,actor.y);
  assert.ok(point.x>=282-1e-7&&point.x<=318+1e-7,'controlled soldier fits the remaining corridor with its full margin');
  assert.ok(Object.values(renderer.camera).every(Number.isFinite));
});

test('desktop HUD obstacles do not change touch, overview-map, or menu framing', () => {
  const desktopObstacles=[{left:0,top:0,right:1440,bottom:900}];
  for(const mode of [{touch:true},{showMap:true},{menu:true}]) {
    const {renderer,state,actor}=fixture();
    state.squad.push({...actor,id:2,x:actor.x-60,y:actor.y+104});
    renderer.updateCamera(state,{...mode,reducedMotion:true});
    const camera={...renderer.camera};
    renderer.updateCamera(state,{...mode,reducedMotion:true,desktopObstacles});
    assert.deepEqual(renderer.camera,camera);
  }
});

test('touch camera accepts its wider zoom range independently of desktop zoom', () => {
  const {renderer,state}=fixture();
  renderer.resize(844,390,1);
  renderer.updateCamera(state,{touch:true,zoom:.75,reducedMotion:true});
  near(renderer.camera.zoom,1.04*.75);
  renderer.resize(390,844,1);
  renderer.updateCamera(state,{touch:true,zoom:.75,reducedMotion:true});
  near(renderer.camera.zoom,1.1*.75);
  renderer.updateCamera(state,{touch:true,zoom:.1,reducedMotion:true});
  near(renderer.camera.zoom,1.1*.45);
  renderer.updateCamera(state,{touch:true,zoom:2,reducedMotion:true});
  near(renderer.camera.zoom,1.1*1.6);
  renderer.resize(1440,900,1);
  renderer.updateCamera(state,{touch:false,zoom:.6,reducedMotion:true});
  near(renderer.camera.zoom,1.2*.6);
});

function indoorFixture() {
  const fixtureState=fixture(), {renderer,state}=fixtureState;
  state.world.buildings=[
    {id:'home',x:1100,y:800,w:240,h:240,tone:.3},
    {id:'neighbor',x:1400,y:800,w:120,h:240,tone:.6},
  ];
  prepareBuildingInteriors(state.world);
  renderer.houseCutaways=state.world.buildings.map(building=>({building,canvas:{width:building.w,height:building.h},amount:0}));
  return {...fixtureState,house:state.world.buildings[0]};
}

test('roofs lift at actual door approaches and for squad occupants, not arbitrary nearby walls', () => {
  const {state,actor,house}=indoorFixture();
  const door=house.doors.find(door=>door.side==='south');
  actor.x=door.x; actor.y=door.y+65;
  assert.equal(houseRevealed(house,state),true,'entrance opens before crossing the threshold');
  actor.x=house.x-22; actor.y=house.y+100;
  assert.equal(houseRevealed(house,state),false,'a solid side wall does not expose the room');
  actor.x=door.x+door.width; actor.y=door.y+25;
  assert.equal(houseRevealed(house,state),false,'being near the front facade is insufficient');
  state.squad.push({id:2,x:house.x+35,y:house.y+35,alive:true,downed:true,team:'squad'});
  assert.equal(houseRevealed(house,state),true,'a downed teammate remains visible for rescue');
  assert.equal(houseRevealed(house,state,{menu:true}),false,'menu panorama retains roofs');
  state.squad[1].alive=false;
  assert.equal(houseRevealed(house,state),false,'a body cannot keep a distant roof open after death');
});

test('hostile and civilian occupants never trigger a roof reveal', () => {
  const {state,actor,house}=indoorFixture();
  actor.x=900; actor.y=1100;
  state.enemies=[{id:20,x:1200,y:900,alive:true,visible:true,team:'enemy'}];
  state.civilians=[{id:30,x:1200,y:900,alive:true,team:'civilian'}];
  assert.equal(houseRevealed(house,state),false);
  state.squad.push({id:2,x:1200,y:900,alive:false,downed:false,team:'squad'});
  assert.equal(houseRevealed(house,state),false,'a removed squad member cannot keep a roof open');
  state.survivors=[{id:40,x:1200,y:900,alive:true,team:'survivor',stabilized:false}];
  assert.equal(houseRevealed(house,state),false,'unrecovered occupants do not open distant houses');
  state.survivors[0].stabilized=true;
  assert.equal(houseRevealed(house,state),true,'recovered crew members remain visible while following the squad');
});

test('cutaways fade, honor reduced motion, and reuse district and room textures on entry and exit', () => {
  const {renderer,state,actor,house}=indoorFixture();
  const map=renderer.mapCache, patch=renderer.houseCutaways[0].canvas;
  actor.x=house.x+40; actor.y=house.y+40;
  renderer.updateHouseCutaways(state,{},10);
  assert.ok(renderer.houseCutaways[0].amount>0&&renderer.houseCutaways[0].amount<1);
  for(const time of [10.08,10.16,10.24]) renderer.updateHouseCutaways(state,{},time);
  assert.equal(renderer.houseCutaways[0].amount,1);
  actor.x=900; actor.y=1100;
  renderer.updateHouseCutaways(state,{},10.32);
  assert.ok(renderer.houseCutaways[0].amount>0&&renderer.houseCutaways[0].amount<1,'roof fades back after leaving');
  renderer.makeMap=()=>assert.fail('entering or leaving must not bake the district again');
  const view={time:11,quality:'performance',reducedMotion:true};
  renderer.render(state,view);
  assert.equal(renderer.houseCutaways[0].amount,0);
  actor.x=house.x+40; actor.y=house.y+40;
  // A fresh co-op snapshot with the same layout must also retain the textures.
  state.world={...state.world};
  renderer.render(state,{...view,time:12});
  assert.equal(renderer.houseCutaways[0].amount,1);
  assert.equal(renderer.mapCache,map);
  assert.equal(renderer.houseCutaways[0].canvas,patch);
});

test('an open roof keeps friendly actors readable without exposing enemies behind partitions', () => {
  const {renderer,state,actor,house}=indoorFixture();
  actor.x=house.x+35; actor.y=house.y+60;
  state.enemies=[
    {id:20,x:house.x+35,y:house.y+180,alive:true,team:'enemy'},
    {id:21,x:house.x+65,y:house.y+60,alive:true,team:'enemy'},
    {id:22,x:house.x+75,y:house.y+60,alive:true,team:'enemy',visible:false},
  ];
  state.civilians=[{id:30,x:1435,y:850,alive:true,team:'civilian'}];
  const drawn=[];
  renderer.drawActor=(_ctx,actor)=>drawn.push(actor.id);
  renderer.render(state,{time:1,quality:'performance',reducedMotion:true});
  assert.equal(renderer.houseCutaways[0].amount,1);
  assert.ok(drawn.includes(1),'controlled soldier is visible inside');
  assert.ok(drawn.includes(21),'enemy with direct squad sight is visible');
  assert.ok(!drawn.includes(20),'partition still blocks enemy sight after the roof lifts');
  assert.ok(!drawn.includes(22),'authoritative hidden state is retained');
  assert.ok(!drawn.includes(30),'closed neighboring roofs suppress actor bodies and labels');
  const muzzleAngles=[];
  renderer.ctx.rotate=angle=>muzzleAngles.push(angle);
  state.effects=[
    {type:'muzzle',team:'enemy',actorId:20,x:1135,y:980,angle:.2,ttl:.05,maxTtl:.075},
    {type:'muzzle',team:'enemy',actorId:21,x:1165,y:860,angle:.7,ttl:.05,maxTtl:.075},
  ];
  renderer.drawEffects(renderer.ctx,state,1);
  assert.deepEqual(muzzleAngles,[.7],'a hidden indoor enemy does not leak its position through a muzzle flash');
});

test('binocular framing widens the view and preserves the prepared input transform', () => {
  const { renderer, state, actor } = fixture();
  renderer.updateCamera(state, { reducedMotion: true, observing: true });
  const ordinary = { ...renderer.camera };
  assert.equal(ordinary.zoom, 1.2, 'other roles cannot activate binocular framing');
  actor.role = 'grenadier'; actor.observing = true;
  const view = { reducedMotion: true, observing: true, quality: 'performance' };
  renderer.updateCamera(state, view);
  assert.ok(renderer.camera.zoom < ordinary.zoom);
  assert.ok(renderer.camera.x > ordinary.x, 'framing looks toward the binocular direction');
  const camera = { ...renderer.camera }, aim = renderer.screenToWorld(1050, 420), labels = [];
  renderer.ctx.fillText = text => labels.push(text);
  actor.angle = .4;
  renderer.render(state, { ...view, cameraPrepared: true });
  assert.deepEqual(renderer.camera, camera);
  assert.deepEqual(renderer.screenToWorld(1050, 420), aim);
  assert.ok(labels.includes('BINOCULARS · SHARED SIGHT'));
  actor.observing = false;
  renderer.updateCamera(state, { reducedMotion: true });
  near(renderer.camera.zoom, ordinary.zoom);
});

test('squad labels identify the four loadouts without adding another panel', () => {
  const { renderer, state, actor } = fixture();
  state.playerId = 'uncontrolled';
  const labels = [];
  renderer.worldLabel = (_x, _y, text) => labels.push(text);
  for (const [name, role] of [['Hale', 'rifleman'], ['Mercer', 'grenadier'], ['Ames', 'medic'], ['Webb', 'support']]) {
    renderer.drawActor(renderer.ctx, { ...actor, name, role, commander: name === 'Hale' }, state, 1, {});
  }
  assert.deepEqual(labels, ['HALE · RIFLE', 'MERCER · GREN', 'AMES · MEDIC', 'WEBB · SAW']);
});

test('quick battlefield orders flash at the supplied point even before the persistent order arrives', () => {
  const { renderer, state } = fixture(), arcs = [];
  state.order = { type: 'follow' };
  renderer.ctx.arc = (x, y, radius) => arcs.push({ x, y, radius });
  renderer.drawOrder(state, 1, { quickOrder: { point: { x: 1400, y: 820 }, active: true }, reducedMotion: true });
  assert.equal(arcs.length, 1);
  assert.equal(arcs[0].x, 1400); assert.equal(arcs[0].y, 820);
  assert.ok(arcs[0].radius > 0);
  renderer.drawOrder(state, 1, { quickOrder: { point: { x: 1400, y: 820 }, active: false } });
  renderer.drawOrder(state, 1, { quickOrder: { point: { x: NaN, y: 820 }, active: true } });
  assert.equal(arcs.length, 1, 'inactive or invalid previews draw nothing');
});

test('a sniper glint and minimap contact both disappear behind a fresh wall or smoke', () => {
  const { renderer, state } = fixture(), arcs = [];
  const sniper = { id: 20, x: 1400, y: 950, angle: Math.PI, alive: true, team: 'enemy', kind: 'sniper', aimCharge: .8, visible: true };
  state.enemies = [sniper];
  renderer.ctx.arc = (x, y, radius) => arcs.push({ x, y, radius });
  const render = () => { arcs.length = 0; renderer.render(state, { quality: 'performance', reducedMotion: true }); };
  render();
  assert.ok(arcs.some(arc => arc.x === 17 && arc.y === -1), 'a sighted charged sniper has the restrained scope cue');
  state.world.walls = [{ x: 1300, y: 0, w: 10, h: 1900 }];
  render();
  assert.ok(!arcs.some(arc => arc.x === 17 && arc.y === -1), 'stale visible flags do not expose the sniper');
  const minimap = { width: 180, height: 144, getContext: () => renderer.ctx };
  arcs.length = 0; renderMinimap(minimap, state);
  assert.ok(!arcs.some(arc => arc.x === sniper.x && arc.y === sniper.y));
  state.world.walls = []; state.smokes = [{ x: 1300, y: 950, radius: 90, ttl: 10 }];
  arcs.length = 0; renderMinimap(minimap, state);
  assert.ok(!arcs.some(arc => arc.x === sniper.x && arc.y === sniper.y), 'smoke uses the same contact gate on the minimap');
});

test('launcher projectiles have a raised arc and a short ground blast without uncached fire textures', () => {
  const { renderer, state } = fixture(), arcs = [];
  renderer.ctx.arc = (x, y, radius) => arcs.push({ x, y, radius });
  renderer.drawFire = () => assert.fail('launcher impact should use its brief ground burst');
  state.grenades = [{ x: 1300, y: 950, px: 1290, py: 950, progress: .5, team: 'squad' }];
  state.effects = [{ x: 1400, y: 950, type: 'explosion', weapon: 'grenade', radius: 76, ttl: .3, maxTtl: .6 }];
  renderer.drawEffects(renderer.ctx, state, 1);
  assert.ok(arcs.some(arc => arc.x === 1300 && arc.y < 950), 'the round lifts above its ground position');
  assert.ok(arcs.some(arc => arc.x > 1300 && arc.x < 1310 && arc.y > 950), 'a small ground shadow gives the arc depth');
  const blast = arcs.find(arc => arc.x === 1400 && arc.y === 950);
  assert.ok(blast.radius > 20 && blast.radius < 76);
  assert.ok(arcs.every(arc => Number.isFinite(arc.radius)));
});

test('flash exposure follows only the controlled soldier and recovers on simulation time even over the map', () => {
  const { renderer, state, actor } = fixture(), veils = [];
  renderer.ctx.fillRect = (x, y, width, height) => veils.push({ alpha: renderer.ctx.globalAlpha, color: renderer.ctx.fillStyle, width, height });
  Object.assign(actor, { flashStartedAt: 10, flashUntil: 13, flashStrength: 1 });
  state.time = 10.1; renderer.drawFlashExposure(state, {});
  assert.equal(veils.length, 1); near(veils[0].alpha, .96);
  assert.equal(veils[0].width, renderer.width); assert.equal(veils[0].height, renderer.height);
  state.time = 11.5; renderer.drawFlashExposure(state, { showMap: true });
  assert.ok(veils[1].alpha > .1 && veils[1].alpha < veils[0].alpha, 'the map does not bypass the recovery veil');
  renderer.drawFlashExposure(state, { reducedMotion: true });
  near(veils[2].alpha, veils[1].alpha); assert.equal(veils[2].color, '#17201f');
  state.time = 13; renderer.drawFlashExposure(state, {}); assert.equal(veils.length, 3);
  state.time = 10.1; state.playerId = 2; state.squad.push({ id: 2, alive: true });
  renderer.drawFlashExposure(state, {}); assert.equal(veils.length, 3, 'a soldier switch does not inherit the prior actor’s flash');
  state.playerId = 1; renderer.drawFlashExposure(state, { menu: true }); assert.equal(veils.length, 3);
});

test('flashbang bloom requires current sight, clips at walls, and has a quiet reduced-motion variant', () => {
  const { renderer, state } = fixture(), images = [], arcs = [];
  renderer.ctx.drawImage = (...args) => images.push(args);
  renderer.ctx.arc = (x, y, radius) => arcs.push({ x, y, radius });
  renderer.radialSprite = () => ({});
  state.world.walls = [{ id: 'screen', x: 1280, y: 800, w: 10, h: 400 }];
  state.effects = [{ type: 'flashbang', x: 1250, y: 950, radius: 240, ttl: .25, maxTtl: .35 }];
  renderer.drawEffects(renderer.ctx, state, 10);
  assert.equal(images.length, 1);
  const mask = [...renderer.flashMasks.values()][0];
  assert.ok(mask.every(point => point.x < 1280.001));
  renderer.drawEffects(renderer.ctx, state, 10.1, { reducedMotion: true });
  assert.equal(images.length, 1, 'reduced motion suppresses the bloom');
  assert.equal(arcs.at(-1).radius, 7);
  assert.equal([...renderer.flashMasks.values()][0], mask, 'an unchanged burst reuses its light mask');
  images.length = 0; arcs.length = 0;
  renderer.drawEffects(renderer.ctx, state, 10.2, { showMap: true });
  state.effects[0].x = 1350; renderer.drawEffects(renderer.ctx, state, 10.2);
  assert.equal(images.length, 0); assert.equal(arcs.length, 0, 'the flash cannot reveal a burst behind a solid wall');
});

test('mobile throw preview stops at a wall and disappears on map or canceled aim', () => {
  const { renderer, state } = fixture(), endpoints = [];
  renderer.updateCamera(state, { touch: true, reducedMotion: true });
  renderer.ctx.quadraticCurveTo = (_cx, _cy, x, y) => endpoints.push({ x, y });
  state.world.walls = [{ x: 1280, y: 800, w: 10, h: 400 }];
  const throwableAim = { x: 1425, y: 950, type: 'frag' };
  renderer.drawThrowableAim(state, { throwableAim });
  const expected = renderer.worldToScreen(1280, 950);
  near(endpoints[0].x, expected.x); near(endpoints[0].y, expected.y);
  renderer.drawThrowableAim(state, { throwableAim, showMap: true });
  renderer.drawThrowableAim(state, { throwableAim: null });
  renderer.drawThrowableAim(state, { throwableAim: { type: 'frag' } });
  assert.equal(endpoints.length, 1);
});

test('persistent remains are culled, honor closed roofs, and render below the sight memory', () => {
  const { renderer, state, actor, house } = indoorFixture(), drawn = [], order = [];
  actor.x = 900; actor.y = 1100;
  state.bodies = [
    { id: 'body:1', x: 950, y: 1100, angle: .3, team: 'enemy', seen: true },
    { id: 'body:2', x: 1000, y: 1100, team: 'enemy', seen: false },
    { id: 'body:3', x: house.x + 40, y: house.y + 40, team: 'squad', seen: true },
    { id: 'body:4', x: 9000, y: 9000, team: 'civilian', seen: true },
  ];
  renderer.bodySprite = body => { drawn.push(body.id); order.push('body'); return {}; };
  renderer.bloodSprite = () => ({});
  renderer.sharedSight.draw = () => order.push('sight');
  renderer.drawActor = () => order.push('living');
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.deepEqual(drawn, ['body:1'], 'unknown, roofed and distant bodies draw nothing');
  assert.ok(order.indexOf('body') < order.indexOf('sight'));
  assert.ok(order.indexOf('sight') < order.indexOf('living'));
  drawn.length = 0;
  renderer.drawBodies(renderer.ctx, state, { showMap: true });
  assert.deepEqual(drawn, ['body:1', 'body:3'], 'the map exposes only already observed remains');
  drawn.length = 0; renderer.drawBodies(renderer.ctx, state, { menu: true });
  assert.deepEqual(drawn, []);
});

test('dead actors cannot retain wounded badges or living squad minimap markers', () => {
  const { renderer, state, actor } = fixture(), badges = [], liveDraws = [], arcs = [];
  const wounded = { ...actor, id: 2, x: 1300, downed: true, hp: 0 };
  const dead = { ...wounded, id: 3, x: 1350, alive: false };
  const civilian = { ...dead, id: 4, x: 1400, team: 'civilian' };
  renderer.screenBadge = (_x, _y, label) => badges.push(label);
  renderer.drawActor(renderer.ctx, wounded, state, 1, {});
  renderer.drawActor(renderer.ctx, dead, state, 1, {});
  renderer.drawActor(renderer.ctx, civilian, state, 1, {});
  assert.deepEqual(badges, ['HELP'], 'only a living casualty asks for aid');
  state.squad.push(wounded, dead); state.civilians = [civilian];
  renderer.drawActor = (_ctx, unit) => liveDraws.push(unit.id);
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.deepEqual(liveDraws.sort(), [1, 2]);
  renderer.ctx.arc = (x, y) => arcs.push({ x, y });
  renderMinimap({ width: 180, height: 144, getContext: () => renderer.ctx }, state);
  assert.ok(arcs.some(arc => arc.x === wounded.x));
  assert.ok(!arcs.some(arc => arc.x === dead.x));
});

test('blood settings hide marks and pools without removing bodies; reduced motion retains static marks', () => {
  const { renderer, state } = fixture(), drawn = [];
  const body = { x: 1250, y: 950, seen: true, team: 'enemy', pose: 1 };
  state.bodies = [body]; state.bloodstains = [{ x: 1300, y: 950, seen: true, amount: .5, seed: 1 }, { x: 1350, y: 950, seen: false }];
  renderer.bloodSprite = () => ({ kind: 'blood' }); renderer.bodySprite = () => ({ kind: 'body' });
  renderer.ctx.drawImage = sprite => drawn.push(sprite.kind);
  renderer.drawBloodstains(renderer.ctx, state, { reducedMotion: true }); renderer.drawBodies(renderer.ctx, state, { reducedMotion: true });
  assert.deepEqual(drawn, ['blood', 'blood', 'body']);
  drawn.length = 0;
  renderer.drawBloodstains(renderer.ctx, state, { bloodEffects: false }); renderer.drawBodies(renderer.ctx, state, { bloodEffects: false });
  assert.deepEqual(drawn, ['body']);
  renderer.houseCutaways = [{ building: { x: 1200, y: 900, w: 200, h: 100 }, amount: 0 }];
  drawn.length = 0; renderer.drawBloodstains(renderer.ctx, state, {}); renderer.drawBodies(renderer.ctx, state, {});
  assert.deepEqual(drawn, [], 'blood and remains cannot paint onto a closed roof');
});

test('brief blood impacts require witnessed and current sight and respect both visual preferences', () => {
  const { renderer, state } = fixture(), droplets = [];
  state.effects = [{ type: 'blood', x: 1300, y: 950, angle: 0, seed: 18, amount: .5, ttl: .18, maxTtl: .24, seen: true }];
  renderer.ctx.arc = (x, y, radius) => droplets.push({ x, y, radius });
  renderer.drawEffects(renderer.ctx, state, 1);
  assert.equal(droplets.length, 5); assert.ok(droplets.every(point => Number.isFinite(point.x) && point.radius < 3));
  for (const view of [{ bloodEffects: false }, { reducedMotion: true }, { menu: true }]) {
    droplets.length = 0; renderer.drawEffects(renderer.ctx, state, 1, view); assert.equal(droplets.length, 0);
  }
  droplets.length = 0;
  state.world.walls = [{ x: 1250, y: 0, w: 10, h: 1900 }];
  renderer.drawEffects(renderer.ctx, state, 1); assert.equal(droplets.length, 0, 'a fresh wall blocks a stale witnessed effect');
  state.world.walls = []; state.smokes = [{ x: 1250, y: 950, radius: 90, ttl: 8 }];
  renderer.drawEffects(renderer.ctx, state, 1); assert.equal(droplets.length, 0, 'fresh smoke also blocks the impact');
  state.smokes = []; state.effects[0].seen = false;
  renderer.drawEffects(renderer.ctx, state, 1); assert.equal(droplets.length, 0, 'unwitnessed impacts do not appear retroactively');
});

test('personal corpse textures survive repeated snapshots and stay within a bounded cache', t => {
  const original = globalThis.OffscreenCanvas, created = [];
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width; this.height = height; created.push(this);
      this.context = new Proxy({}, { get: (target, key) => key in target ? target[key] : (() => {}) });
    }
    getContext() { return this.context; }
  };
  t.after(() => { if (original === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = original; });
  const { renderer } = fixture(), body = { actorId: 42, team: 'squad', role: 'support', pose: 2 };
  const sprite = renderer.bodySprite(body), blood = renderer.bloodSprite(5);
  const count = created.length;
  for (let frame = 0; frame < 100; frame++) {
    assert.equal(renderer.bodySprite(JSON.parse(JSON.stringify(body))), sprite);
    assert.equal(renderer.bloodSprite(5 + frame * 4), blood);
  }
  assert.equal(created.length, count, 'new snapshot objects reuse the existing texture');
  assert.equal(sprite.width, 160); assert.equal(sprite.height, 128);
  assert.notEqual(renderer.bodySprite({ ...body, actorId: 99 }), sprite, 'another person retains their own clothes and skin');
  assert.notEqual(renderer.bodySprite({ ...body, injury: { region: 'leftLeg', amputated: true } }), sprite, 'physical leg loss updates the cached silhouette');
  for (let actorId = 100; actorId < 400; actorId++) renderer.bodySprite({ ...body, actorId });
  assert.ok(renderer.bodySprites.size <= 192, 'long operations cannot grow the body texture cache without limit');
  assert.equal(renderer.bloodSprite(5), blood, 'body eviction never evicts unrelated effect textures');
  const battlefieldBodies = Array.from({ length: 180 }, (_, i) => ({ ...body, actorId: i + 500 }));
  for (const casualty of battlefieldBodies) renderer.bodySprite(casualty);
  const warmCount = created.length;
  for (let frame = 0; frame < 3; frame++) for (const casualty of battlefieldBodies) renderer.bodySprite({ ...casualty });
  assert.equal(created.length, warmCount, 'the maximum Random Operations body count cannot rerasterize on every frame');
  for (const casualty of battlefieldBodies) {
    const native = renderer.bodySprite(casualty, 1);
    assert.equal(native.width, 80); assert.equal(native.height, 64);
  }
  const bothLevels = created.length;
  for (let frame = 0; frame < 3; frame++) for (const casualty of battlefieldBodies) {
    renderer.bodySprite({ ...casualty }, 1); renderer.bodySprite({ ...casualty }, 2);
  }
  assert.equal(created.length, bothLevels, 'zooming between detail levels retains every body without cache thrash');
});

test('field aid markers appear only for revealed unresolved opportunities', () => {
  const { renderer, state } = fixture(), markers = [], labels = [];
  const opportunity = { x: 1250, y: 950, radius: 60, status: 'available', revealed: true, progress: 0 };
  state.story = { opportunities: [opportunity, { ...opportunity, x: 1300, revealed: false }, { ...opportunity, x: 1350, status: 'assisted' }, { ...opportunity, x: 9000 }] };
  renderer.ctx.arc = (x, y, radius) => markers.push(radius);
  renderer.worldLabel = (_x, _y, text) => labels.push(text);
  renderer.drawStoryOpportunities(state);
  assert.equal(markers.length, 1); assert.deepEqual(labels, ['AID']);
  markers.length = 0; renderer.drawStoryOpportunities(state, { menu: true }); assert.equal(markers.length, 0);
  renderer.houseCutaways = [{ building: { x: 1200, y: 900, w: 200, h: 100 }, amount: 0 }];
  renderer.drawStoryOpportunities(state); assert.equal(markers.length, 0);
});

test('a sidewall breach lifts the roof only when approached through its actual opening', () => {
  const { state, actor, house } = indoorFixture();
  actor.x = house.x - 60; actor.y = 860;
  assert.equal(houseRevealed(house, state), false);
  const result = breachAtBlast(state.world, createDestructionState(), { x: house.x - 1, y: 860, wallId: 'home:west' });
  assert.equal(result.changed, true);
  assert.equal(houseRevealed(house, state), true);
  actor.y = 1010;
  assert.equal(houseRevealed(house, state), false, 'an intact stretch beside the breach stays roofed');
  assert.equal(houseRevealed(house, state, { menu: true }), false);
});

function joinedFacadeFixture(side, edge) {
  const f = fixture();
  f.state.world = prepareBuildingInteriors({ width: 2400, height: 1900, buildings: [{ id: 'home', x: 100, y: 100, w: 240, h: 240, tone: .3 }] });
  f.renderer.camera = { x: 220, y: 220, zoom: 1 };
  const house = f.state.world.buildings[0], door = house.doors.find(door => door.side === side);
  const join = door.x + (edge === 'left' ? -1 : 1) * door.width / 2;
  Object.assign(f.actor, { x: join, y: door.y + (side === 'north' ? -38 : 38) });
  const impact = { x: join + (edge === 'left' ? -30 : 30), y: door.y + (side === 'north' ? -1 : 1), wallId: `home:${side}-${edge}` };
  return { ...f, house, door, join, impact };
}

test('door-adjacent breaches form one continuous roof approach and reset restores the intact jamb', () => {
  for (const side of ['north', 'south']) for (const edge of ['left', 'right']) {
    const { state, actor, house, join, impact } = joinedFacadeFixture(side, edge);
    assert.equal(houseRevealed(house, state), false, 'the original doorway edge is still masonry');
    const result = breachAtBlast(state.world, createDestructionState(), impact), opening = result.created[0];
    assert.equal(result.changed, true);
    near(edge === 'left' ? opening.to : opening.from, join);
    for (const offset of [-4, 0, 4]) {
      actor.x = join + offset;
      assert.equal(houseRevealed(house, state), true, `${side}/${edge}: no false post remains at the shared threshold`);
    }
    actor.x = edge === 'left' ? opening.from - 6 : opening.to + 6;
    assert.equal(houseRevealed(house, state), false, 'the surviving outer support still hides the room');
    actor.x = join;
    syncBuildingDamage(state.world, createDestructionState());
    assert.equal(houseRevealed(house, state), false, 'damage reset invalidates the merged opening cache');
  }
});

test('joined doorway artwork removes both old and new posts while retaining the real wall edge and threshold', () => {
  for (const side of ['north', 'south']) for (const edge of ['left', 'right']) {
    const { renderer, state, impact } = joinedFacadeFixture(side, edge), fills = [], strokes = [], sprites = [];
    const opening = breachAtBlast(state.world, createDestructionState(), impact).created[0];
    let path = [];
    renderer.ctx.beginPath = () => { path = []; };
    renderer.ctx.moveTo = (x, y) => path.push([x, y]); renderer.ctx.lineTo = (x, y) => path.push([x, y]);
    renderer.ctx.stroke = () => strokes.push({ style: renderer.ctx.strokeStyle, path: [...path] });
    renderer.ctx.fillRect = (x, y, w, h) => fills.push({ style: renderer.ctx.fillStyle, x, y, w, h });
    renderer.breachSprite = () => ({ kind: 'rubble' }); renderer.ctx.drawImage = sprite => sprites.push(sprite.kind);
    renderer.drawBreaches(renderer.ctx, state);
    const joined = opening.width / 2 * ((side === 'north') === (edge === 'left') ? -1 : 1);
    const jambs = strokes.filter(stroke => stroke.style === '#474b3a'), chips = strokes.filter(stroke => stroke.style === '#b6a680');
    assert.equal(jambs.length, 1); assert.equal(chips.length, 1, 'chips mark only a real surviving wall edge');
    assert.equal(jambs[0].path[0][0], -joined);
    assert.ok(fills.some(fill => fill.style === '#777762' && fill.x < joined - 7 && fill.x + fill.w > joined + 7 && fill.y <= -opening.thickness - 14 && fill.y + fill.h >= 12), 'the patch covers the cached doorway post and folded leaf on both sides of the join');
    assert.ok(fills.some(fill => fill.style === '#a59b7c' && fill.x < joined && fill.x + fill.w > joined), 'the worn threshold continues through the cleared join');
    assert.deepEqual(sprites, ['rubble']);
  }
  const { renderer, state } = fixture(), jambs = [];
  state.world.buildings = [{ breaches: [{ side: 'west', x: 1200, y: 950, width: 48, thickness: 10, angle: Math.PI / 2 }] }];
  renderer.breachSprite = () => ({}); renderer.ctx.stroke = () => { if (renderer.ctx.strokeStyle === '#474b3a') jambs.push(true); };
  renderer.drawBreaches(renderer.ctx, state);
  assert.equal(jambs.length, 2, 'a narrower isolated opening retains both masonry edges');
});

test('geometry changes repaint only the affected room texture and a same-seed restart restores it', () => {
  const { renderer, state } = indoorFixture(), pristine = structuredClone(state.world), map = renderer.mapCache, repainted = [];
  for (const house of renderer.houseCutaways) house.canvas.getContext = () => renderer.ctx;
  const patch = renderer.houseCutaways[0].canvas;
  renderer.drawInterior = (_ctx, building) => repainted.push(building.id);
  renderer.makeMap = () => assert.fail('a breach must not rebuild the district texture');
  renderer.refreshHouseGeometry(state.world);
  assert.deepEqual(repainted, []);
  breachAtBlast(state.world, createDestructionState(), { x: 1099, y: 860, wallId: 'home:west' });
  renderer.refreshHouseGeometry(state.world);
  assert.deepEqual(repainted, ['home']);
  renderer.refreshHouseGeometry(state.world);
  assert.deepEqual(repainted, ['home'], 'unchanged frames do no texture work');
  renderer.refreshHouseGeometry(pristine);
  assert.deepEqual(repainted, ['home', 'home']);
  assert.equal(renderer.houseCutaways[0].building, pristine.buildings[0]);
  assert.equal(renderer.houseCutaways[0].canvas, patch); assert.equal(renderer.mapCache, map);
  assert.equal(renderer.houseCutaways[0].building.breaches.length, 0);
});

test('a stationary aim cue immediately sees a new breach without cursor movement', () => {
  const { renderer, state, actor } = indoorFixture();
  actor.x = 1040; actor.y = 860;
  const view = { pointer: renderer.worldToScreen(1200, 860), aimLine: true, crosshair: 'dot' };
  renderer.drawDesktopAim(state, view);
  const original = renderer.aimTrace;
  assert.equal(original.result.blocked, true);
  renderer.drawDesktopAim(state, view); assert.equal(renderer.aimTrace, original);
  breachAtBlast(state.world, createDestructionState(), { x: 1099, y: 860, wallId: 'home:west' });
  renderer.drawDesktopAim(state, view);
  assert.notEqual(renderer.aimTrace, original);
  assert.equal(renderer.aimTrace.result.blocked, false);
});

test('breach rubble stays local and dust is witnessed, temporary and reduced-motion aware', () => {
  const { renderer, state } = fixture(), draws = [];
  state.world.buildings = [{ breaches: [{ x: 1300, y: 950, width: 80, thickness: 10, from: 910, angle: 0 }, { x: 9000, y: 9000 }] }];
  renderer.breachSprite = () => ({ kind: 'rubble' }); renderer.radialSprite = () => ({ kind: 'dust' });
  renderer.ctx.drawImage = sprite => draws.push(sprite.kind);
  renderer.drawBreaches(renderer.ctx, state, { reducedMotion: true });
  assert.deepEqual(draws, ['rubble']);
  state.effects = [{ type: 'breach', x: 1300, y: 950, angle: 0, ttl: .6, maxTtl: .7, seen: true }];
  renderer.drawEffects(renderer.ctx, state, 1);
  assert.deepEqual(draws, ['rubble', 'dust']);
  draws.length = 0;
  renderer.drawEffects(renderer.ctx, state, 1, { reducedMotion: true }); assert.deepEqual(draws, []);
  state.world.walls = [{ x: 1250, y: 0, w: 10, h: 1900 }];
  renderer.drawEffects(renderer.ctx, state, 1); assert.deepEqual(draws, [], 'fresh cover blocks stale witnessed dust');
});

function shotFixture() {
  const f = fixture();
  f.state.mission = { lighting: 'night' }; f.state.time = 1; f.state.status = 'playing';
  f.state.soundEvents = [{ id: 10, type: 'shot', actorId: 1, team: 'squad', weapon: 'rifle', x: 1220, y: 950, angle: 0, time: 1, sourceTime: 1 }];
  f.renderer.muzzleSprite = weapon => ({ kind: 'core', weapon });
  f.renderer.radialSprite = key => ({ kind: 'light', key });
  return f;
}

test('weapon flashes start at the barrel and stay on the near side of thin cover', () => {
  const source = { x: 500, y: 500, angle: 0, weapon: 'support' };
  const world = { walls: Array.from({ length: 30 }, (_, i) => ({ x: i * 20, y: 10, w: 10, h: 10 })) };
  near(muzzleOrigin(source, world).x, 510);
  world.walls.push({ x: 505, y: 450, w: 4, h: 100 });
  assert.ok(muzzleOrigin(source, world).x < 505, 'longer weapon artwork cannot project the flash through a wall');
  assert.ok(muzzleProfile('support').duration > muzzleProfile('rifle').duration);
  assert.ok(muzzleProfile('sniper').length > muzzleProfile('rifle').length);
  const polygon = muzzleLightPolygon({ walls: [{ x: 530, y: 0, w: 8, h: 1900 }] }, source, 86);
  assert.ok(polygon.length >= 24);
  assert.ok(polygon.every(point => point.x < 530), 'every light ray terminates on this side of the wall');
  assert.ok(polygon.some(point => point.x > 529), 'the light actually reaches the wall instead of disappearing');
});

test('shot-ring flashes survive missed short effects, expire on presentation time, and never replay a repeated packet', () => {
  const { renderer, state } = shotFixture();
  state.effects = []; state.soundEvents[0].sourceTime = .88;
  renderer.updateMuzzleFlashes(state, { time: 10 });
  assert.equal(renderer.muzzleFlashes.length, 1, 'a recently received real shot gets a brief visible presentation');
  const flash = renderer.muzzleFlashes[0], polygon = flash.polygon;
  renderer.updateMuzzleFlashes(state, { time: 10.015 });
  assert.equal(renderer.muzzleFlashes.length, 1); assert.equal(renderer.muzzleFlashes[0], flash);
  renderer.drawMuzzleFlashes(renderer.ctx, state, { time: 10.015 });
  assert.equal(flash.polygon, polygon, 'unchanged frames reuse the local clipping polygon');
  renderer.updateMuzzleFlashes(state, { time: 10.06 });
  assert.equal(renderer.muzzleFlashes.length, 0, 'a stalled network clock cannot freeze a muzzle flash');
  state.soundEvents = structuredClone(state.soundEvents);
  renderer.updateMuzzleFlashes(state, { time: 11 });
  assert.equal(renderer.muzzleFlashes.length, 0, 'a copied snapshot cannot replay the event');
  state.soundEvents.push({ ...state.soundEvents[0], id: 11, sourceTime: .1 });
  renderer.updateMuzzleFlashes(state, { time: 11.1 });
  assert.equal(renderer.muzzleFlashes.length, 0, 'stale history does not become a new flash');
});

test('night muzzle sources need current unobstructed sight but never expose a distant enemy actor', () => {
  const { renderer, state } = shotFixture();
  state.soundEvents[0] = { ...state.soundEvents[0], x: 1750, actorId: 40, weapon: 'sniper', team: 'enemy' };
  const enemy = { id: 40, x: 1730, y: 950, team: 'enemy', kind: 'sniper', alive: true, visible: false };
  state.enemies = [enemy];
  renderer.updateMuzzleFlashes(state, { time: 10 });
  assert.equal(renderer.muzzleFlashes.length, 1, 'an unobstructed distant night source can be momentarily seen');
  assert.equal(renderer.actorVisible(state, enemy), false);
  assert.equal(enemy.visible, false, 'a flash grants neither a silhouette nor lasting contact intelligence');
  const flash = renderer.muzzleFlashes[0];
  state.world.walls = [{ x: 1500, y: 0, w: 10, h: 1900 }];
  assert.equal(renderer.muzzleVisible(state, flash), false);
  state.world.walls = []; state.smokes = [{ x: 1500, y: 950, radius: 100, ttl: 10 }];
  assert.equal(renderer.muzzleVisible(state, flash), false);
  state.smokes = []; renderer.houseCutaways = [{ building: { x: 1700, y: 900, w: 130, h: 150 }, amount: 0 }];
  assert.equal(renderer.muzzleVisible(state, flash), false, 'closed roofs do not carry flashes from rooms underneath');
  renderer.houseCutaways = []; state.mission.lighting = 'day';
  assert.equal(renderer.muzzleVisible(state, flash), false, 'daytime sources retain normal sight range');
});

test('pause, map, epoch changes and same-seed restarts clear obsolete flashes', () => {
  const { renderer, state } = shotFixture();
  renderer.updateMuzzleFlashes(state, { time: 10, effectEpoch: 'room:1' });
  assert.equal(renderer.muzzleFlashes.length, 1);
  renderer.updateMuzzleFlashes(state, { time: 10.01, paused: true, effectEpoch: 'room:1' });
  assert.equal(renderer.muzzleFlashes.length, 0);
  renderer.updateMuzzleFlashes(state, { time: 10.02, effectEpoch: 'room:1' });
  assert.equal(renderer.muzzleFlashes.length, 0);
  state.soundEvents.push({ ...state.soundEvents[0], id: 11 });
  renderer.updateMuzzleFlashes(state, { time: 10.03, showMap: true, effectEpoch: 'room:1' });
  renderer.updateMuzzleFlashes(state, { time: 10.04, effectEpoch: 'room:1' });
  assert.equal(renderer.muzzleFlashes.length, 0, 'closing the map cannot play shots that happened while it was open');
  state.soundEvents.push({ ...state.soundEvents[0], id: 12 });
  renderer.updateMuzzleFlashes(state, { time: 10.05, effectEpoch: 'room:1' });
  assert.equal(renderer.muzzleFlashes.length, 1);
  renderer.updateMuzzleFlashes(state, { time: 10.06, effectEpoch: 'room:2' });
  assert.equal(renderer.muzzleFlashes.length, 0, 'changing co-op role clears the previous presentation without replay');
  state.time = .05; state.soundEvents = [{ ...state.soundEvents[0], id: 2, time: .05, sourceTime: .05 }];
  renderer.updateMuzzleFlashes(state, { time: 11, effectEpoch: 'room:3' });
  assert.equal(renderer.muzzleFlashes.length, 1, 'new low event IDs are valid after a real mission restart');
});

test('night flash light is local, clipped, cached and reduced-motion aware', () => {
  const { renderer, state } = shotFixture(), draws = [], clips = [];
  renderer.ctx.drawImage = (sprite, ...rect) => draws.push({ kind: sprite.kind, rect, alpha: renderer.ctx.globalAlpha });
  renderer.ctx.clip = mode => clips.push(mode);
  renderer.updateMuzzleFlashes(state, { time: 10 });
  renderer.drawMuzzleFlashes(renderer.ctx, state, { time: 10 });
  assert.deepEqual(draws.map(draw => draw.kind), ['light', 'core']);
  assert.ok(draws[0].rect[2] <= 236 && draws[0].rect[3] <= 236, 'the brighter lighting remains a short patch rather than the viewport');
  assert.ok(clips.includes('evenodd'), 'closed roofs are removed from the local light/core clip');
  draws.length = 0;
  renderer.drawMuzzleFlashes(renderer.ctx, state, { time: 10.01, reducedMotion: true });
  assert.deepEqual(draws.map(draw => draw.kind), ['core']);
  assert.ok(draws[0].alpha < .7, 'the basic shot cue survives with a quieter intensity');
  const oldPolygon = renderer.muzzleFlashes[0].polygon;
  state.world.walls = [{ x: 1250, y: 0, w: 8, h: 1900 }]; state.world.geometryRevision = 1;
  renderer.drawMuzzleFlashes(renderer.ctx, state, { time: 10.02 });
  assert.notEqual(renderer.muzzleFlashes[0].polygon, oldPolygon);
  assert.ok(renderer.muzzleFlashes[0].polygon.every(point => point.x < 1250));
});

test('night flashes have a readable peak at desktop and mobile zoom without amplifying day or reduced-motion shots', () => {
  for (const [width, height, touch] of [[1440, 900, false], [390, 844, true], [844, 390, true]]) {
    const { renderer, state } = shotFixture(), draws = [];
    renderer.resize(width, height, 1);
    renderer.updateCamera(state, { touch, zoom: touch ? .75 : 1, reducedMotion: true });
    renderer.ctx.drawImage = (sprite, ...rect) => draws.push({ kind: sprite.kind, rect, alpha: renderer.ctx.globalAlpha });
    renderer.updateMuzzleFlashes(state, { time: 10 });
    const capture = (lighting, elapsed, reducedMotion = false) => {
      state.mission.lighting = lighting; draws.length = 0;
      renderer.drawMuzzleFlashes(renderer.ctx, state, { time: 10 + elapsed, reducedMotion });
      return draws.map(draw => ({ ...draw }));
    };
    const [dayCore] = capture('day', .03);
    near(dayCore.rect[2], muzzleProfile('rifle').length * renderer.muzzleFlashes[0].variation.length * .86 * 1.25);
    const [nightLight, nightCore] = capture('night', .03);
    assert.equal(nightLight.kind, 'light'); assert.equal(nightCore.kind, 'core');
    assert.ok(nightCore.rect[2] > dayCore.rect[2] * 1.8, 'the night flare is materially larger than the unchanged daylight cue');
    // The warm rifle artwork occupies 52 of its cached texture's 96 pixels.
    assert.ok(nightCore.rect[2] * 52 / 96 * renderer.camera.zoom >= 18, 'the visible flare survives 75% mobile zoom');
    assert.ok(nightCore.alpha >= .99 && nightLight.alpha >= .85, 'the early peak survives a normal frame interval');
    assert.ok(nightLight.rect[2] * renderer.camera.zoom >= 130, 'a visible warm light pool surrounds the muzzle at mobile zoom');
    const [reducedCore] = capture('night', .03, true);
    assert.equal(draws.length, 1, 'reduced motion retains only the basic muzzle cue');
    assert.ok(reducedCore.rect[2] < nightCore.rect[2] * .7 && reducedCore.alpha < .65);
    const [lateLight, lateCore] = capture('night', .09);
    assert.ok(lateLight.alpha < nightLight.alpha * .7 && lateCore.alpha < nightCore.alpha * .7, 'both layers decay before the original shot ends');
    assert.deepEqual(capture('night', .111), [], 'stronger night feedback does not prolong a shot');
  }
});

test('night shot feedback is drawn after the tint and overlapping automatic rounds stay bounded', () => {
  const { renderer, state } = shotFixture(), order = [];
  renderer.drawActor = () => order.push('actor'); renderer.drawAtmosphere = () => order.push('night'); renderer.drawMuzzleFlashes = () => order.push('flash');
  renderer.render(state, { time: 10, quality: 'performance', reducedMotion: true });
  assert.ok(order.indexOf('actor') < order.indexOf('night'));
  assert.ok(order.indexOf('night') < order.indexOf('flash'));
  state.soundEvents = Array.from({ length: 40 }, (_, i) => ({ ...state.soundEvents[0], id: 20 + i, actorId: i + 50, x: 1240 + i }));
  renderer.updateMuzzleFlashes(state, { time: 10.01 });
  assert.equal(renderer.muzzleFlashes.length, 24);
  state.soundEvents.push({ ...state.soundEvents.at(-1), id: 61, weapon: 'support' });
  renderer.updateMuzzleFlashes(state, { time: 10.02 });
  assert.equal(renderer.muzzleFlashes.filter(flash => flash.actorId === 89).length, 1, 'automatic fire shares one local pulse per weapon');
  assert.equal(missionLighting({ missionIndex: 4, mission: { lighting: 'night' } }), 'night');
});

test('muzzle textures are small and reused across weapon families and snapshots', t => {
  const original = globalThis.OffscreenCanvas, created = [];
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; created.push(this); this.context = new Proxy({}, { get: (target, key) => key in target ? target[key] : (() => {}) }); }
    getContext() { return this.context; }
  };
  t.after(() => { if (original === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = original; });
  const { renderer } = fixture();
  const rifle = renderer.muzzleSprite('rifle'), support = renderer.muzzleSprite('support'), sniper = renderer.muzzleSprite('sniper');
  for (let i = 0; i < 100; i++) { assert.equal(renderer.muzzleSprite('hostile'), rifle); assert.equal(renderer.muzzleSprite('hostile_support'), support); assert.equal(renderer.muzzleSprite('sniper'), sniper); }
  assert.equal(created.length, 3); assert.ok(created.every(canvas => canvas.width === 96 && canvas.height === 48));
});

test('projectile streaks need current shared sight at both ends and cannot leak through walls, smoke or a closed roof', () => {
  const { renderer, state } = fixture(), streak = projectileStreak({ x: 1260, y: 950, px: 1200, py: 950, weapon: 'support' });
  assert.equal(renderer.drawProjectileStreak(renderer.ctx, state, streak), true);
  state.world.walls = [{ x: 1230, y: 800, w: 8, h: 300 }];
  assert.equal(renderer.drawProjectileStreak(renderer.ctx, state, streak), false);
  state.world.walls = []; state.smokes = [{ x: 1235, y: 950, radius: 110, ttl: 10 }];
  assert.equal(renderer.drawProjectileStreak(renderer.ctx, state, streak), false);
  state.smokes = []; renderer.houseCutaways = [{ building: { x: 1250, y: 900, w: 130, h: 150 }, amount: 0 }];
  assert.equal(renderer.drawProjectileStreak(renderer.ctx, state, streak), false);
  renderer.houseCutaways = [];
  for (const view of [{ showMap: true }, { menu: true }, { paused: true }]) assert.equal(renderer.drawProjectileStreak(renderer.ctx, state, streak, view), false);
});

test('surface impact feedback survives a missed dust effect, clips to its struck face, and disappears with current sight', () => {
  const { renderer, state } = fixture(), clips = [], fills = [];
  state.time = 1; state.status = 'playing'; state.effects = [];
  state.world.walls = [{ id: 'screen', x: 1280, y: 800, w: 10, h: 400 }];
  state.soundEvents = [{ id: 1, type: 'impact', x: 1280, y: 950, angle: 0, normalX: -1, normalY: 0, material: 'metal', time: 1,
    segmentStart: { x: 1210, y: 950 }, segmentEnd: { x: 1280, y: 950 }, weapon: 'rifle' }];
  renderer.ctx.clip = mode => clips.push(mode); renderer.ctx.fill = () => fills.push(renderer.ctx.fillStyle);
  renderer.updateGunplay(state, { time: 10 }); renderer.drawGunplay(renderer.ctx, state, 10.02);
  assert.equal(renderer.gunplay.remnants.length, 1);
  assert.equal(renderer.gunplay.remnants[0].style.kind, 'metal');
  assert.ok(fills.includes('#fff2c7'), 'a metal hit has a short bright contact cue');
  assert.ok(clips.includes('evenodd'), 'closed roofs are also excluded from the local effect');
  assert.ok(renderer.gunplay.remnants[0].polygon.every(point => point.x < 1280));
  const cached = renderer.gunplay.remnants[0].polygon;
  renderer.drawGunplay(renderer.ctx, state, 10.03); assert.equal(renderer.gunplay.remnants[0].polygon, cached);
  fills.length = 0;
  state.world.walls = [{ id: 'fresh', x: 1240, y: 800, w: 10, h: 400 }]; state.world.geometryRevision = 1;
  renderer.drawGunplay(renderer.ctx, state, 10.04); assert.equal(fills.length, 0, 'fresh obstruction suppresses already-admitted effects');
});

test('weapon and hit animation cannot change simulation coordinates, aiming, or prepared camera mapping', () => {
  const { renderer, state, actor } = fixture(), translations = [];
  state.time = 1; state.status = 'playing'; state.soundEvents = [{ id: 1, type: 'shot', x: 1220, y: 950, angle: 0, weapon: 'support', actorId: actor.id, sourceTime: 1 },
    { id: 2, type: 'victim_hit', x: 1200, y: 950, angle: .4, damage: 10, cause: 'bullet', victimId: actor.id, sourceTime: 1 }];
  renderer.updateCamera(state, { reducedMotion: true }); const camera = { ...renderer.camera }, aim = renderer.screenToWorld(600, 400), before = structuredClone(actor);
  renderer.updateGunplay(state, { time: 10 }); renderer.ctx.translate = (x, y) => translations.push({ x, y });
  renderer.drawActor(renderer.ctx, actor, state, 10.03, {});
  assert.ok(translations.some(point => point.x < -1 && point.x > -4 && point.y === 0), 'arms and weapon move briefly into the shoulder');
  assert.deepEqual(actor, before); assert.deepEqual(renderer.camera, camera); assert.deepEqual(renderer.screenToWorld(600, 400), aim);
  translations.length = 0; renderer.drawActor(renderer.ctx, actor, state, 10.03, { reducedMotion: true });
  assert.ok(!translations.some(point => point.x < -1 && point.x > -4 && point.y === 0));
  assert.deepEqual(translations[0], { x: actor.x, y: actor.y });
});

test('stalled snapshot projectile feedback expires instead of leaving stationary bright lines', () => {
  const { renderer, state } = fixture();
  state.time = 1; state.bullets = [{ id: 1, x: 1260, y: 950, px: 1220, py: 950, weapon: 'rifle' }];
  let streaks = 0; renderer.drawProjectileStreak = () => { streaks++; return true; };
  renderer.updateGunplay(state, { time: 10 }); renderer.drawEffects(renderer.ctx, state, 10.02);
  assert.equal(streaks, 1);
  renderer.updateGunplay(state, { time: 10.2 }); renderer.drawEffects(renderer.ctx, state, 10.2);
  assert.equal(streaks, 1, 'the same authority clock cannot freeze a bullet');
  state.time += .1; renderer.updateGunplay(state, { time: 10.21 }); renderer.drawEffects(renderer.ctx, state, 10.21);
  assert.equal(streaks, 2, 'a new authority sample restores its real current segment');
});

test('operation equipment requires sight and contextual objectives use compact action markers', () => {
  const { renderer, state } = fixture(), positions = [], arcs = [];
  state.operation = { objects: [{ id: 'radio', kind: 'radio', x: 1260, y: 950 }, { id: 'hidden', kind: 'medical', x: 1400, y: 950 }], items: [{ id: 'battery', kind: 'battery', status: 'carried', carrierId: 1 }] };
  state.world.walls = [{ x: 1350, y: 0, w: 10, h: 1900 }];
  renderer.ctx.translate = (x, y) => positions.push({ x, y });
  renderer.drawOperationObjects(renderer.ctx, state);
  assert.ok(positions.some(point => point.x === 1260));
  assert.ok(positions.some(point => point.x === 1184), 'carried equipment follows its actual carrier');
  assert.ok(!positions.some(point => point.x === 1400), 'an equipment marker cannot reveal a hidden room');
  renderer.ctx.arc = (x, y, r) => arcs.push(r); renderer.worldLabel = () => {};
  for (const kind of ['interact', 'recon', 'deliver', 'escort']) {
    state.objective = { kind, x: 1260, y: 950, radius: 120, title: 'Action', lookAt: { x: 1500, y: 950 }, progress: .5 };
    renderer.drawObjective(state, 1, {});
  }
  assert.ok(arcs.every(radius => radius <= 55), 'action phases do not inherit the old wide hold circle');
});

test('threatened civilians keep an unarmed bent posture without extra labels', () => {
  const { renderer, state, actor } = fixture(), scales = [], labels = [];
  renderer.ctx.scale = (x, y) => scales.push({ x, y }); renderer.worldLabel = (_x, _y, text) => labels.push(text);
  const civilian = { ...actor, id: 30, team: 'civilian', role: undefined, civilianState: 'cowering' };
  renderer.drawActor(renderer.ctx, civilian, state, 1, {});
  assert.ok(scales.some(scale => scale.x === .88 && scale.y === .86));
  assert.deepEqual(labels, []);
  scales.length = 0; civilian.civilianState = 'idle'; renderer.drawActor(renderer.ctx, civilian, state, 1, {});
  assert.equal(scales.some(scale => scale.x === .88 && scale.y === .86), false, 'build variation never supplies the panic crouch');
  civilian.civilianState = 'fleeing'; civilian.panicked = 0; renderer.drawActor(renderer.ctx, civilian, state, 1, {});
  assert.equal(scales.some(scale => scale.x === .88 && scale.y === .86), false, 'quiet homeward movement does not look like an active panic');
});

test('touch follow fills the usable map at edges while keeping the soldier clear of controls and centering interior movement', () => {
  for (const [width, height, safeInsets] of [
    [390, 844, { top: 176, bottom: 196, left: 16, right: 16 }],
    [844, 390, { top: 86, bottom: 108, left: 14, right: 14 }],
  ]) {
    const { renderer, state, actor } = fixture(); renderer.resize(width, height, 1);
    const view = { touch: true, zoom: .75, safeInsets, lookahead: 1, pointer: { x: width, y: height } };
    const positions = [[13, 13], [2387, 13], [2387, 1887], [13, 1887], [1200, 950]];
    for (const [x, y] of positions) {
      actor.x = x; actor.y = y; renderer.updateCamera(state, view);
      const point = renderer.worldToScreen(actor.x, actor.y);
      const safe = renderer.safeRect;
      assert.ok(point.x >= safe.left + 32 - 1e-8 && point.x <= safe.right - 32 + 1e-8);
      assert.ok(point.y >= safe.top + 32 - 1e-8 && point.y <= safe.bottom - 32 + 1e-8);
      if (x === 1200) { near(point.x, safe.cx); near(point.y, safe.cy); }
      else {
        const mapTopLeft = renderer.worldToScreen(0, 0), mapBottomRight = renderer.worldToScreen(2400, 1900);
        assert.ok(mapTopLeft.x <= safe.left + 32 + 1e-8 && mapTopLeft.y <= safe.top + 32 + 1e-8, 'north/west blank ground is bounded by the soldier clearance');
        assert.ok(mapBottomRight.x >= safe.right - 32 - 1e-8 && mapBottomRight.y >= safe.bottom - 32 - 1e-8, 'south/east blank ground is bounded by the soldier clearance');
      }
      const before = { ...renderer.camera }; actor.x += 3; actor.y += 2;
      renderer.updateCamera(state, view);
      assert.ok(Math.abs(renderer.camera.x - before.x) <= 3 + 1e-8);
      assert.ok(Math.abs(renderer.camera.y - before.y) <= 2 + 1e-8);
      if (x === 1200) { near(renderer.camera.x - before.x, 3); near(renderer.camera.y - before.y, 2); }
    }
    actor.role = 'grenadier'; actor.observing = true;
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      actor.angle = angle;
      renderer.updateCamera(state, { ...view, zoom: 1.15, observing: true });
      const point = renderer.worldToScreen(actor.x, actor.y);
      near(point.x, renderer.safeRect.cx); near(point.y, renderer.safeRect.cy);
    }
    const preparedZoom = renderer.camera.zoom;
    actor.x -= 11; actor.y += 9;
    renderer.render(state, { ...view, quality: 'performance', reducedMotion: true, cameraPrepared: true });
    near(renderer.camera.zoom, preparedZoom);
    const postStep = renderer.worldToScreen(actor.x, actor.y);
    near(postStep.x, renderer.safeRect.cx); near(postStep.y, renderer.safeRect.cy);
    state.squad.push({ ...actor, id: 2, x: 27, y: 1850 }); state.playerId = 2;
    renderer.updateCamera(state, view);
    const selected = renderer.worldToScreen(27, 1850);
    assert.ok(selected.x >= renderer.safeRect.left + 32 - 1e-8 && selected.x <= renderer.safeRect.right - 32 + 1e-8);
    assert.ok(selected.y >= renderer.safeRect.top + 32 - 1e-8 && selected.y <= renderer.safeRect.bottom - 32 + 1e-8);
    renderer.updateCamera(state, { ...view, showMap: true });
    const districtCenter = renderer.worldToScreen(state.world.width / 2, state.world.height / 2);
    near(districtCenter.x, renderer.safeRect.cx); near(districtCenter.y, renderer.safeRect.cy);
  }
});

test('touch corner framing fills the whole viewport with matching ground outside the cropped district', () => {
  for (const [width, height] of [[390, 844], [844, 390]]) for (const [x, y] of [[13, 13], [2387, 13], [2387, 1887], [13, 1887]]) {
    const { renderer, state, actor } = fixture(), fills = []; renderer.resize(width, height, 1);
    actor.x = x; actor.y = y;
    renderer.ctx.fillRect = (x, y, w, h) => { if (renderer.ctx.fillStyle === '#6d6550') fills.push({ x, y, w, h }); };
    const view = { touch: true, zoom: .6, safeInsets: { top: height > width ? 220 : 90, bottom: height > width ? 240 : 115, left: 16, right: 16 }, quality: 'performance', reducedMotion: true };
    renderer.updateCamera(state, view); renderer.render(state, { ...view, cameraPrepared: true });
    assert.equal(fills.length, 1);
    const ground = fills[0], topLeft = renderer.worldToScreen(ground.x, ground.y), bottomRight = renderer.worldToScreen(ground.x + ground.w, ground.y + ground.h);
    assert.ok(topLeft.x <= 0 && topLeft.y <= 0 && bottomRight.x >= width && bottomRight.y >= height, 'the camera margin cannot expose an unpainted or dark background strip');
  }
});

test('transient mobile radio and hint panels do not shift interior framing and only clear an overlapping edge soldier', () => {
  const { renderer, state, actor } = fixture(); renderer.resize(430, 932, 1);
  const safeInsets = { top: 105, bottom: 282, left: 20, right: 20 };
  const view = { touch: true, zoom: .75, safeInsets, reducedMotion: true };
  renderer.updateCamera(state, view);
  const interior = { ...renderer.camera };
  safeInsets.obstacles = [
    { left: 12, right: 418, top: 104, bottom: 146 },
    { left: 49, right: 382, top: 614, bottom: 644 }
  ];
  renderer.updateCamera(state, view);
  assert.deepEqual(renderer.camera, interior, 'a message does not change the persistent playable center');
  actor.x = 1200; actor.y = 13;
  renderer.updateCamera(state, view);
  const north = renderer.worldToScreen(actor.x, actor.y);
  assert.ok(north.y >= 178 - 1e-8, 'the north-edge soldier clears the temporary radio panel');
  const mapTop = renderer.worldToScreen(0, 0).y;
  assert.ok(mapTop < 180, 'only local HUD clearance may create empty top ground, not half the viewport');
  actor.y = 1887;
  renderer.updateCamera(state, view);
  const south = renderer.worldToScreen(actor.x, actor.y);
  assert.ok(south.y <= 582 + 1e-8, 'the south-edge soldier clears the context hint');
  const point = renderer.screenToWorld(150, 400), screen = renderer.worldToScreen(point.x, point.y);
  near(screen.x, 150); near(screen.y, 400);
});

test('Expert touch hides routine world text while retaining action markers and casualty cues; other touch labels avoid the controlled soldier', () => {
  const { renderer, state, actor } = fixture(), labels = []; renderer.resize(390, 844, 1);
  renderer.ctx.fillText = text => labels.push(text);
  const view = { touch: true, zoom: .75, guidance: 'expert', reducedMotion: true };
  renderer.updateCamera(state, view);
  renderer.drawActor(renderer.ctx, { ...actor, id: 2, name: 'Ames', role: 'medic', x: actor.x + 25 }, state, 1, view);
  state.order = { type: 'move', x: actor.x + 15, y: actor.y + 15, label: 'Move to this point' };
  renderer.drawOrder(state, 1, view);
  renderer.worldLabel(actor.x, actor.y - 70, 'CONVOY WAITING');
  state.objective = { kind: 'interact', x: actor.x + 50, y: actor.y, title: 'Repair radio', radius: 120 };
  let strokes = 0; renderer.ctx.stroke = () => strokes++;
  renderer.drawObjective(state, 1, view);
  assert.ok(strokes > 0, 'the actionable target still has its compact visual marker');
  assert.deepEqual(labels, []);
  renderer.drawActor(renderer.ctx, { ...actor, id: 3, x: actor.x, y: actor.y - 70, downed: true }, state, 1, view);
  assert.deepEqual(labels, ['HELP']);
  labels.length = 0; renderer.updateCamera(state, { ...view, guidance: 'moderate' });
  renderer.drawActor(renderer.ctx, { ...actor, id: 4, name: 'Webb', role: 'support', x: actor.x + 30, y: actor.y + 70 }, state, 1, { ...view, guidance: 'moderate' });
  assert.deepEqual(labels, [], 'Moderate touch uses squad HUD cards instead of repeating healthy names over the world');
  renderer.worldLabel(actor.x, actor.y + 10, 'SQUAD MATE');
  renderer.worldLabel(actor.x, actor.y + 70, 'CLEAR OF THE SOLDIER');
  assert.deepEqual(labels, ['CLEAR OF THE SOLDIER']);
});

test('mobile scope lookahead survives camera preparation and rendering while keeping its sight picture inside the safe area', () => {
  for (const [width, height, safeInsets] of [
    [390, 844, { top: 176, bottom: 196, left: 16, right: 16 }],
    [844, 390, { top: 86, bottom: 108, left: 14, right: 14 }],
  ]) {
    const { renderer, state, actor } = fixture();renderer.resize(width, height, 1);
    Object.assign(actor, { role: 'sniper', commander: true, observing: true });
    const view = { touch: true, zoom: .75, safeInsets, observing: true, reducedMotion: true, quality: 'performance' };
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      actor.angle = angle;view.scopeInputEpoch=angle;renderer.updateCamera(state, view);
      const safe = renderer.safeRect, prepared = renderer.worldToScreen(actor.x, actor.y), zoom = renderer.camera.zoom;
      const forwardOffset = (safe.cx - prepared.x) * Math.cos(angle) + (safe.cy - prepared.y) * Math.sin(angle);
      assert.ok(forwardOffset > 10, 'looking through the scope frames more ground ahead');
      const inBounds = point => point.x > safe.left && point.x < safe.right && point.y > safe.top && point.y < safe.bottom;
      assert.ok(inBounds(renderer.worldToScreen(renderer.scopeFrame.x,renderer.scopeFrame.y)));
      actor.x += 9;actor.y -= 5;
      renderer.render(state, { ...view, cameraPrepared: true });
      const drawn = renderer.worldToScreen(actor.x, actor.y);
      near(renderer.camera.zoom, zoom);near(drawn.x-prepared.x,9*zoom);near(drawn.y-prepared.y,-5*zoom);
      assert.ok(inBounds(renderer.worldToScreen(renderer.scopeFrame.x,renderer.scopeFrame.y)), 'post-step touch centering retains the scoped offset and safe framing');
    }
    actor.observing = false;renderer.updateCamera(state, { ...view, observing: false });
    const ordinary = renderer.worldToScreen(actor.x, actor.y);
    near(ordinary.x, renderer.safeRect.cx);near(ordinary.y, renderer.safeRect.cy);
  }
});

test('an unwitnessed cannon blast never replays after a wall clears while its sound report remains intact', () => {
  const { renderer, state, actor } = fixture(), draws = [];
  Object.assign(actor, { x: 100, y: 500 });
  state.world.walls = [{ id: 'opaque-wall', x: 200, y: 0, w: 20, h: 1000 }];
  state.effects = [{ type: 'explosion', weapon: 'tank-cannon', x: 300, y: 500, radius: 112, ttl: .5, maxTtl: .6 }];
  state.soundEvents = [{ id: 91, type: 'explosion', weapon: 'tank-cannon', x: 300, y: 500, time: 0, sourceTime: 0, team: 'enemy', actorId: 900 }];
  const report = structuredClone(state.soundEvents);
  renderer.updateCamera(state, { reducedMotion: true });
  renderer.radialSprite = key => ({ key }); renderer.ctx.drawImage = sprite => draws.push(sprite.key);
  renderer.updateBlasts(state, {});
  renderer.drawEffects(renderer.ctx, state, 0, {});
  assert.equal(draws.length, 0, 'walls hide the blast itself');assert.deepEqual(state.soundEvents, report);
  state.world.walls = [];state.world.geometryRevision = 1;
  renderer.updateBlasts(state, {});
  renderer.drawEffects(renderer.ctx, state, 0, {});
  assert.equal(draws.length, 0, 'opening sight cannot replay a previously unwitnessed detonation');
  assert.deepEqual(state.soundEvents, report, 'rendering never consumes or suppresses the audible event');
  state.soundEvents.push({ ...report[0], id: 92 }); renderer.updateBlasts(state, {});
  renderer.drawEffects(renderer.ctx, state, .04, {});
  assert.ok(draws.includes('blast-heat'), 'a new witnessed detonation has a brief hot core');
});

test('visible blast smoke outlasts the short effect and uses a cached wall-clipped fan with ongoing sight checks', () => {
  const { renderer, state } = fixture(), draws = [];
  const wall = { id: 'face', x: 1480, y: 0, w: 10, h: 1900 };
  state.world.walls = [wall]; state.time = 1;
  state.soundEvents = [{ id: 91, type: 'explosion', weapon: 'grenade', x: 1479.25, y: 950, radius: 76, time: 1, sourceTime: 1,
    impact: { kind: 'wall', material: 'concrete', x: 1480, y: 950, normalX: -1, normalY: 0 } }];
  state.effects = [{ type: 'explosion', eventId: 91, x: 1479.25, y: 950, weapon: 'grenade', radius: 76, ttl: .5, maxTtl: .6 }];
  const before = structuredClone(state), camera = { ...renderer.camera };
  renderer.radialSprite = key => ({ key }); renderer.ctx.drawImage = sprite => draws.push(sprite.key);
  renderer.updateBlasts(state, { time: 10 }); renderer.drawEffects(renderer.ctx, state, 10.04);
  assert.equal(draws.filter(key => key === 'blast-heat').length, 1, 'one authoritative event produces one hot core');
  const effect = renderer.blasts.active[0], polygon = effect.mask.polygon;
  assert.ok(polygon.every(point => point.x < wall.x), 'dust and heat cannot bleed through the impacted facade');
  draws.length = 0; state.effects = []; renderer.drawEffects(renderer.ctx, state, 10.9);
  assert.ok(draws.includes('blast-wall-smoke'), 'bounded dust persists beyond the .6-second simulation effect');
  assert.equal(effect.mask.polygon, polygon, 'a stationary blast does not recast wall rays every frame');
  draws.length = 0; state.world.walls = [wall, { x: 1300, y: 0, w: 10, h: 1900 }]; state.world.geometryRevision = 1;
  renderer.drawEffects(renderer.ctx, state, 11); assert.equal(draws.length, 0, 'new cover immediately hides an admitted plume');
  state.world.walls = [wall]; state.world.geometryRevision = 2; state.smokes = [{ x: 1320, y: 950, radius: 105, ttl: 4 }];
  renderer.drawEffects(renderer.ctx, state, 11.1); assert.equal(draws.length, 0, 'gameplay smoke still conceals cosmetic smoke');
  state.smokes = []; renderer.drawEffects(renderer.ctx, state, 11.2);
  assert.ok(draws.length > 0); assert.notEqual(effect.mask.polygon, polygon, 'real geometry changes invalidate only the local fan');
  assert.deepEqual(state.soundEvents, before.soundEvents); assert.deepEqual(renderer.camera, camera);
});

test('blast strength and reduced motion control visuals while roofs and map views retain concealment', () => {
  const { renderer, state } = fixture(), draws = [], chips = [];
  state.time = 1; state.soundEvents = [{ id: 51, type: 'explosion', weapon: 'tank-cannon', x: 1300, y: 950, radius: 112, time: 1 }];
  renderer.radialSprite = key => ({ key }); renderer.ctx.drawImage = sprite => draws.push(sprite.key);
  renderer.drawBlastChip = chip => chips.push(chip);
  renderer.updateBlasts(state, { time: 10 }); renderer.drawBlasts(renderer.ctx, state, 10.04, { reducedMotion: true });
  assert.ok(draws.includes('blast-dust')); assert.ok(!draws.includes('blast-heat')); assert.equal(chips.length, 0);
  draws.length = 0;
  for (const mode of [{ blastEffects: 0 }, { showMap: true }, { menu: true }, { paused: true }]) renderer.drawBlasts(renderer.ctx, state, 10.05, mode);
  assert.equal(draws.length, 0);
  renderer.houseCutaways = [{ building: { x: 1260, y: 900, w: 200, h: 200 }, amount: 0 }];
  renderer.drawBlasts(renderer.ctx, state, 10.1); assert.equal(draws.length, 0, 'a closed roof hides an earlier admitted effect');
  renderer.houseCutaways[0].amount = 1; renderer.drawBlasts(renderer.ctx, state, 10.2);
  assert.ok(draws.length > 0); assert.ok(chips.length > 0);
});

test('a witnessed wreck can show its own plume but another hull still conceals it', () => {
  const { renderer, state } = fixture(); state.time = 1;
  state.vehicles = [{ id: 800, kind: 'tank', x: 1400, y: 950, hullLength: 94, hullWidth: 56, angle: 0, wreck: true }];
  state.soundEvents = [{ id: 91, actorId: 800, type: 'explosion', weapon: 'tank-cannon', x: 1400, y: 950, radius: 90, time: 1 }];
  renderer.updateBlasts(state, { time: 10 }); assert.equal(renderer.blasts.active.length, 1);
  const effect = renderer.blasts.active[0]; assert.equal(renderer.blastVisible(state, effect), true);
  state.vehicles.push({ id: 801, kind: 'tank', x: 1300, y: 950, hullLength: 94, hullWidth: 56, angle: 0, wreck: true });
  assert.equal(renderer.blastVisible(state, effect), false);
});

test('persistent canonical rubble honors global quality caps and disappears behind current cover', () => {
  const { renderer, state } = fixture(); let count = 0;
  state.world.buildings = [{ breaches: Array.from({ length: 20 }, (_, i) => ({ id: `test:west:${i}`, x: 1300, y: 950, width: 80, thickness: 10, from: 910, angle: 0 })) }];
  renderer.breachSprite = () => ({}); renderer.drawBlastChip = () => count++;
  renderer.drawBreaches(renderer.ctx, state, {}); assert.equal(count, 96);
  count = 0; renderer.drawBreaches(renderer.ctx, state, { quality: 'performance', reducedMotion: true }); assert.equal(count, 40);
  count = 0; renderer.drawBreaches(renderer.ctx, state, { blastEffects: 0 }); assert.equal(count, 0);
  state.world.walls = [{ x: 1250, y: 0, w: 10, h: 1900 }]; renderer.drawBreaches(renderer.ctx, state, {}); assert.equal(count, 0);
});

test('sniper magnification enlarges real world geometry by 2x, 4x and 6x on desktop and touch', () => {
  for (const [width,height,touch,zoom] of [[1440,900,false,1.2],[390,844,true,.75],[844,390,true,.75]]) {
    const {renderer,state,actor}=fixture();renderer.resize(width,height,1);
    Object.assign(actor,{role:'sniper',observing:false,scopeZoom:2,scopeStability:1});
    const baseView={touch,zoom,reducedMotion:true,quality:'performance'};
    renderer.updateCamera(state,baseView);
    const ordinary=renderer.camera.zoom;
    for(const scopeZoom of [2,4,6]) {
      actor.observing=true;actor.scopeZoom=scopeZoom;
      const view={...baseView,observing:true,scopeZoom,scopeDirection:{x:1,y:0},pointer:touch?undefined:{x:width*.7,y:height/2}};
      renderer.updateCamera(state,view);
      near(renderer.camera.zoom,ordinary*scopeZoom);
      const a=renderer.worldToScreen(actor.x,actor.y),b=renderer.worldToScreen(actor.x+10,actor.y);
      near(b.x-a.x,10*ordinary*scopeZoom);
      if(scopeZoom>2) {
        const focus=renderer.worldToScreen(renderer.scopeFrame.x,renderer.scopeFrame.y);
        near(focus.x,renderer.scopeFrame.reticle.x);near(focus.y,renderer.scopeFrame.reticle.y);
        assert.ok(a.x<renderer.safeRect.left,'high power intentionally frames the distant sight picture instead of the soldier');
      }
      const prepared={...renderer.camera},aim=renderer.screenToWorld(width*.7,height/2);
      renderer.render(state,{...view,cameraPrepared:true});
      assert.deepEqual(renderer.camera,prepared);
      assert.deepEqual(renderer.screenToWorld(width*.7,height/2),aim);
    }
    actor.observing=false;renderer.updateCamera(state,baseView);
    near(renderer.camera.zoom,ordinary);
    renderer.updateCamera(state,{...baseView,showMap:true,observing:true,scopeZoom:6});
    assert.equal(renderer.scopeFrame,null,'overview maps never inherit scope magnification');
  }
});

test('scoped desktop bearing cannot chase its own aim transform or flip at a neutral cursor', () => {
  const {renderer,state,actor}=fixture();
  Object.assign(actor,{role:'sniper',observing:true,scopeZoom:6,angle:.4});
  const view={observing:true,scopeZoom:6,reducedMotion:true,quality:'performance',pointer:{x:900,y:500},lookahead:1};
  renderer.updateCamera(state,view);
  const camera={...renderer.camera},bearing=renderer.scopeFrame.bearing;
  for(let i=0;i<30;i++) {
    const aim=renderer.screenToWorld(view.pointer.x,view.pointer.y);
    actor.angle=Math.atan2(aim.y-actor.y,aim.x-actor.x);
    renderer.updateCamera(state,view);
    assert.deepEqual(renderer.camera,camera);
  }
  for(const offset of [0,1,-4,6]) {
    actor.angle=-2;
    renderer.updateCamera(state,{...view,pointer:{x:renderer.width/2+offset,y:renderer.height/2}});
    near(renderer.scopeFrame.bearing,bearing);
    assert.ok(Object.values(renderer.camera).every(Number.isFinite));
  }
});

test('high-power touch rendering retains the world point used by the prepared shot after movement', () => {
  for(const [width,height] of [[390,844],[844,390]]) {
    const {renderer,state,actor}=fixture();renderer.resize(width,height,1);
    Object.assign(actor,{role:'sniper',observing:true,scopeZoom:6,angle:Math.PI/3});
    const direction={x:Math.cos(actor.angle),y:Math.sin(actor.angle)};
    const view={touch:true,zoom:.75,scopeZoom:6,scopeDirection:direction,observing:true,reducedMotion:true,quality:'performance'};
    renderer.updateCamera(state,view);
    const before={...renderer.camera},focus={...renderer.scopeFrame};
    actor.x+=7;actor.y-=3;
    renderer.render(state,{...view,cameraPrepared:true});
    assert.deepEqual(renderer.camera,before);
    near(renderer.scopeFrame.x,focus.x);near(renderer.scopeFrame.y,focus.y);
    const point=renderer.worldToScreen(renderer.scopeFrame.x,renderer.scopeFrame.y);
    near(point.x,renderer.scopeFrame.reticle.x);near(point.y,renderer.scopeFrame.reticle.y);
  }
});

test('scope status and origin cue reflect the controlled soldier without exposing an unseen contact', () => {
  const {renderer,state,actor}=fixture(),labels=[],drawn=[];
  Object.assign(actor,{role:'sniper',observing:true,scopeZoom:6,scopeStability:1});
  state.world.walls=[{id:'opaque',x:1450,y:700,w:20,h:500}];
  state.enemies=[{...actor,id:91,team:'enemy',role:'rifleman',x:1850,y:950,visible:true}];
  const view={observing:true,scopeZoom:6,reducedMotion:true,quality:'performance',pointer:{x:920,y:450}};
  renderer.ctx.fillText=text=>labels.push(text);renderer.drawActor=(_ctx,unit)=>drawn.push(unit.id);
  const before=structuredClone(state);
  renderer.updateCamera(state,view);const camera={...renderer.camera};
  renderer.render(state,{...view,cameraPrepared:true});
  assert.ok(labels.includes('6× SCOPE · STEADY'));assert.ok(labels.includes('YOU'));
  assert.ok(labels.includes('BLOCKED'),'a clear scoped status does not imply the shot can pass the wall');
  assert.ok(!drawn.includes(91),'a stale visible flag cannot bypass the wall at high magnification');
  assert.deepEqual(state,before);assert.deepEqual(renderer.camera,camera);
  labels.length=0;actor.moving=true;renderer.drawObservation(state,view);
  assert.ok(labels.includes('6× SCOPE · MOVING'));
  labels.length=0;actor.reloadTimer=1;renderer.drawObservation(state,view);
  assert.ok(labels.includes('6× SCOPE · RELOADING'));
});

test('night vision gain uses only the operator clipped sight polygon and is absent in daylight, menus and casualties', () => {
  const {renderer,state,actor}=fixture(),fills=[],clips=[];
  Object.assign(actor,{role:'night',nightVision:true});state.missionIndex=2;renderer.mapMission=2;
  state.world.walls=[{id:'opaque',x:1280,y:600,w:20,h:700}];
  const view={nightVision:true,reducedMotion:true,quality:'performance'};
  renderer.updateCamera(state,view);renderer.sharedSight.update(state,0);
  let path=[];
  renderer.ctx.beginPath=()=>{path=[];};renderer.ctx.moveTo=(x,y)=>path.push({x,y});renderer.ctx.lineTo=(x,y)=>path.push({x,y});
  renderer.ctx.clip=()=>clips.push([...path]);
  renderer.ctx.fillRect=(...rect)=>fills.push({rect,operation:renderer.ctx.globalCompositeOperation,color:renderer.ctx.fillStyle});
  renderer.drawNightVision(state,view);
  assert.equal(fills.filter(fill=>fill.operation==='screen').length,1);
  assert.equal(clips.length,2,'both the lens and line-of-sight polygon constrain light gain');
  const wall=renderer.worldToScreen(1280,950).x;
  assert.ok(clips[1].every(point=>point.x<wall+.001),'the gain cannot extend past an intact wall');
  const count=fills.length;
  for(const mode of [{menu:true},{showMap:true},{nightVision:false}]) renderer.drawNightVision(state,{...view,...mode});
  actor.downed=true;renderer.drawNightVision(state,view);actor.downed=false;
  actor.alive=false;renderer.drawNightVision(state,view);actor.alive=true;
  actor.role='rifleman';renderer.drawNightVision(state,view);actor.role='night';
  state.missionIndex=0;renderer.drawNightVision(state,view);
  assert.equal(fills.length,count,'render preferences cannot grant another role NVG or light a day/map/menu scene');
});

test('rocket artwork stays on the actual visible travel segment and cannot cross a hidden obstruction', () => {
  const {renderer,state}=fixture(),segments=[];
  renderer.updateCamera(state,{reducedMotion:true});
  let start;
  renderer.ctx.moveTo=(x,y)=>{start={x,y};};renderer.ctx.lineTo=(x,y)=>segments.push({from:start,to:{x,y}});
  state.bullets=[{x:1260,y:950,px:1220,py:950,weapon:'rocket'}];
  renderer.drawEffects(renderer.ctx,state,0,{});
  assert.ok(segments.length>=3,'the missile has a body and bounded exhaust rather than a rifle core');
  assert.ok(segments.every(segment=>[segment.from.x,segment.to.x].every(x=>x>=1220&&x<=1260)));
  segments.length=0;state.world.walls=[{id:'barrier',x:1240,y:850,w:8,h:200}];
  renderer.drawEffects(renderer.ctx,state,0,{});
  assert.equal(segments.length,0,'the same missile is hidden when its travel segment crosses cover');
});

test('scoped desktop and touch warn about off-screen muzzle cover even when another soldier sees the target', () => {
  for(const touch of [false,true]) {
    const {renderer,state,actor}=fixture(),labels=[],drawn=[],arcs=[];
    if(touch) renderer.resize(844,390,1);
    Object.assign(actor,{role:'sniper',observing:true,scopeZoom:6,scopeStability:1});
    state.squad.push({...actor,id:2,role:'rifleman',x:1810,y:1000,observing:false});
    state.enemies=[{...actor,id:91,team:'enemy',role:'rifleman',x:1855,y:950,visible:true}];
    state.world.walls=[{id:'near-muzzle',x:1230,y:800,w:12,h:300}];
    const view={touch,scopeZoom:6,scopeDistance:600,observing:true,reducedMotion:true,quality:'performance',
      scopeDirection:{x:1,y:0},aim:{x:1800,y:950},pointer:touch?undefined:{x:920,y:450}};
    renderer.ctx.fillText=text=>labels.push(text);renderer.drawActor=(_ctx,unit)=>drawn.push(unit.id);
    renderer.ctx.arc=(x,y,r)=>arcs.push({x,y,r});
    renderer.updateCamera(state,view);
    assert.ok(renderer.worldToScreen(1230,950).x<renderer.safeRect.left,'fixture keeps muzzle cover out of the scoped picture');
    const before=structuredClone(state),camera={...renderer.camera};
    renderer.render(state,{...view,cameraPrepared:true});
    assert.ok(drawn.includes(91),'shared squad sight can expose the downrange target');
    assert.ok(labels.includes('BLOCKED'),'the controlled rifle still has no clear shot');
    assert.ok(!arcs.some(arc=>arc.r===6),'off-screen cover receives a generic warning, not a misplaced surface marker');
    assert.deepEqual(state,before);assert.deepEqual(renderer.camera,camera,'warning never steers aim or blocks input');
    labels.length=0;state.world.walls=[];state.world.geometryRevision=1;
    renderer.drawObservation(state,view);
    assert.ok(!labels.includes('BLOCKED'),'an opened line of fire clears the warning without another gesture');
    assert.ok(labels.some(text=>/^AIM \d+ m$/.test(text)));
  }
});

test('scoped cover cue marks the first visible surface and treats hidden armor as undisclosed', () => {
  const {renderer,state,actor}=fixture(),labels=[],arcs=[];
  Object.assign(actor,{role:'sniper',observing:false,scopeZoom:2,scopeStability:1});
  const view={observing:true,scopeZoom:2,scopeDistance:300,reducedMotion:true,pointer:{x:1100,y:450}};
  state.vehicles=[{id:801,kind:'tank',name:'Hidden armor identity',team:'enemy',x:1320,y:950,angle:Math.PI/2,visible:false}];
  renderer.updateCamera(state,{...view,observing:false});actor.observing=true;
  renderer.updateCamera(state,view);renderer.ctx.fillText=text=>labels.push(text);renderer.ctx.arc=(x,y,r)=>arcs.push({x,y,r});
  renderer.drawObservation(state,view);
  assert.ok(!labels.includes('BLOCKED'),'unseen armor cannot be discovered with a scoped ray scanner');
  state.vehicles[0].team='ally';state.vehicles[0].visible=true;
  renderer.drawObservation(state,view);
  assert.ok(labels.includes('BLOCKED'));
  const first=arcs.findLast(arc=>arc.r===6),expected=renderer.worldToScreen(1320-28,950);
  assert.ok(first);near(first.x,expected.x);near(first.y,expected.y);
  assert.ok(!labels.some(label=>label.includes('armor')||label.includes('tank')),'cover feedback never labels a vehicle identity');
  labels.length=0;arcs.length=0;
  state.world.walls=[{id:'closer-wall',x:1260,y:800,w:10,h:300}];state.world.geometryRevision=1;
  renderer.drawObservation(state,view);
  const wall=arcs.findLast(arc=>arc.r===6),wallPoint=renderer.worldToScreen(1260,950);
  assert.ok(wall);near(wall.x,wallPoint.x);near(wall.y,wallPoint.y);
  labels.length=0;arcs.length=0;state.world.walls=[];state.world.geometryRevision=2;state.vehicles[0].collidable=false;
  renderer.drawObservation(state,view);
  assert.ok(!labels.includes('BLOCKED'),'decorative vehicles cannot block a shot cue');
});

test('desktop scope entry reaches the configured distance and magnification retains its eased aim point', () => {
  for(const [x,y] of [[1200,950],[80,80],[2320,1820]]) {
    const {renderer,state,actor}=fixture();
    Object.assign(actor,{x,y,role:'sniper',observing:false,scopeZoom:2});
    const view={scopeZoom:2,scopeSmoothing:0,reducedMotion:true,quality:'performance',pointer:{x:990,y:495}};
    renderer.updateCamera(state,view);
    const captured=renderer.screenToWorld(view.pointer.x,view.pointer.y), captureRange=Math.hypot(captured.x-x,captured.y-y);
    actor.observing=true;renderer.updateCamera(state,{...view,observing:true});
    const target={x:renderer.scopeFrame.x,y:renderer.scopeFrame.y};
    assert.ok(target.x>=0&&target.x<=state.world.width&&target.y>=0&&target.y<=state.world.height);
    near((target.x-x)*(captured.y-y)-(target.y-y)*(captured.x-x),0);
    near(renderer.scopeFrame.requestedReach,SCOPE_FOCUS.defaultDistance);
    let actual=renderer.screenToWorld(view.pointer.x,view.pointer.y);
    near(actual.x,target.x);near(actual.y,target.y);
    for(const scopeZoom of [4,6,4,2]) for(let i=0;i<20;i++) {
      renderer.lastRender=(globalThis.performance?.now()??Date.now())-16;
      const frame={...view,scopeZoom,observing:true,reducedMotion:false};
      renderer.updateCamera(state,frame);
      actual=renderer.screenToWorld(view.pointer.x,view.pointer.y);
      near(actual.x,target.x);near(actual.y,target.y);
      assert.ok(Object.values(renderer.camera).every(Number.isFinite));
      const prepared={...renderer.camera};renderer.render(state,{...frame,cameraPrepared:true});
      assert.deepEqual(renderer.camera,prepared);
    }
    renderer.updateCamera(state,{...view,scopeZoom:4,observing:true});
    const before=renderer.screenToWorld(view.pointer.x,view.pointer.y),camera={...renderer.camera};
    const radial={x:720+(view.pointer.x-720)*1.1,y:450+(view.pointer.y-450)*1.1};
    renderer.updateCamera(state,{...view,scopeZoom:4,observing:true,pointer:radial});
    const after=renderer.screenToWorld(radial.x,radial.y);
    assert.ok(renderer.scopeFrame.requestedReach>SCOPE_FOCUS.defaultDistance,'radial movement changes requested reach, including when the district edge limits its visible ray');
    renderer.updateCamera(state,{...view,menu:true});
    assert.equal(renderer.scopeAimDistance,null);assert.equal(renderer.scopeFrame,null);
    actor.role='rifleman';renderer.updateCamera(state,{...view,observing:true});
    assert.equal(renderer.scopeFrame,null,'role changes cannot retain the previous sniper framing');
  }
});

test('mobile 2x through 6x magnifies one downrange sight point through eased frames and world edges', () => {
  for(const [width,height,x,y,angle] of [[390,844,1200,950,.4],[844,390,60,60,-Math.PI*.75],[844,390,2340,1840,Math.PI*.25]]) {
    const {renderer,state,actor}=fixture();renderer.resize(width,height,1);
    Object.assign(actor,{x,y,angle,role:'sniper',observing:true,scopeZoom:2});
    const direction={x:Math.cos(angle),y:Math.sin(angle)};
    const view={touch:true,zoom:.75,scopeDirection:direction,observing:true,reducedMotion:true,quality:'performance'};
    renderer.updateCamera(state,{...view,scopeZoom:2});
    const target={x:renderer.scopeFrame.x,y:renderer.scopeFrame.y};
    assert.ok(target.x>=0&&target.x<=state.world.width&&target.y>=0&&target.y<=state.world.height);
    near((target.x-x)*direction.y-(target.y-y)*direction.x,0);
    const reticle={...renderer.scopeFrame.reticle};
    for(const scopeZoom of [4,6,4,2]) for(let i=0;i<20;i++) {
      renderer.lastRender=(globalThis.performance?.now()??Date.now())-16;
      const frame={...view,scopeZoom,reducedMotion:false};
      renderer.updateCamera(state,frame);
      const actual=renderer.screenToWorld(reticle.x,reticle.y);
      near(actual.x,target.x);near(actual.y,target.y);
      assert.ok(Object.values(renderer.camera).every(Number.isFinite));
      const camera={...renderer.camera};renderer.render(state,{...frame,cameraPrepared:true});
      assert.deepEqual(renderer.camera,camera,'post-step preparation does not move the pinned sight point');
    }
  }
});


test('scoped mouse gain is halved by default and radial movement changes useful downrange reach', () => {
  const run=sensitivity=>{
    const {renderer,state,actor}=fixture();Object.assign(actor,{x:500,y:500,role:'sniper',observing:true});
    const view={observing:true,scopeSmoothing:0,scopeSensitivity:sensitivity,pointer:{x:920,y:450},reducedMotion:true};
    renderer.updateCamera(state,view);
    near(renderer.scopeFrame.reach,1200);
    const pointer={x:720+Math.cos(.4)*200,y:450+Math.sin(.4)*200};
    renderer.updateCamera(state,{...view,pointer});
    const angle=renderer.scopeFrame.bearing;
    const out={x:720+Math.cos(.4)*350,y:450+Math.sin(.4)*350};
    renderer.updateCamera(state,{...view,pointer:out});
    assert.ok(renderer.scopeFrame.reach>1200,'outward mouse movement no longer stays at its scope-entry radius');
    const screen=renderer.worldToScreen(renderer.scopeFrame.x,renderer.scopeFrame.y);
    near(screen.x,renderer.scopeFrame.reticle.x);near(screen.y,renderer.scopeFrame.reticle.y);
    renderer.updateCamera(state,{...view,pointer});near(renderer.scopeFrame.reach,1200);
    return angle;
  };
  near(run(undefined),.2);near(run(.5),.2);near(run(1),.4);
});

test('scope smoothing eases the reticle and never advances twice when drawing a prepared touch frame', () => {
  const {renderer,state,actor}=fixture();Object.assign(actor,{role:'sniper',observing:true,angle:0});
  const desktop={observing:true,scopeSmoothing:.12,pointer:{x:920,y:450},reducedMotion:true};
  renderer.updateCamera(state,desktop);
  const frame=renderer.scopeFraming(state,actor,{...desktop,pointer:{x:920,y:550}},renderer.camera.zoom,renderer.camera,1/60);
  assert.ok(frame.reticle.y>450&&frame.reticle.y<550,'the displayed reticle eases with the scope instead of snapping to raw pointer movement');
  assert.ok(frame.bearing>0&&frame.bearing<Math.atan2(100,200)*.5);
  const touch={touch:true,observing:true,scopeSmoothing:.12,scopeDirection:{x:1,y:0},reducedMotion:true};
  renderer.updateCamera(state,touch);
  const moving={...touch,scopeDirection:{x:0,y:1}};
  renderer.lastRender=(globalThis.performance?.now()??Date.now())-16;
  renderer.updateCamera(state,moving);
  const bearing=renderer.scopeFrame.bearing,reach=renderer.scopeFrame.reach;
  assert.ok(bearing>0&&bearing<Math.PI/2);
  actor.x+=7;actor.y-=3;
  renderer.render(state,{...moving,cameraPrepared:true,quality:'performance'});
  near(renderer.scopeFrame.bearing,bearing);near(renderer.scopeFrame.reach,reach);
});

test('scope release holds its eased ray across co-op actor snapshots and clearInput epoch reacquires safely', () => {
  const {renderer,state,actor}=fixture();Object.assign(actor,{role:'sniper',observing:true,angle:0});
  const view={touch:true,observing:true,scopeDirection:{x:1,y:0},scopeInputEpoch:5,reducedMotion:true};
  renderer.updateCamera(state,view);
  renderer.lastRender=(globalThis.performance?.now()??Date.now())-16;
  renderer.updateCamera(state,{...view,scopeDirection:{x:0,y:1}});
  const bearing=renderer.scopeFrame.bearing;
  const next={...actor,angle:-2};state.squad=[next];
  for(let i=0;i<10;i++)renderer.updateCamera(state,{...view,scopeDirection:null});
  near(renderer.scopeFrame.bearing,bearing);
  renderer.updateCamera(state,{...view,scopeDirection:null,scopeInputEpoch:6});
  near(renderer.scopeFrame.bearing,-2);
  renderer.updateCamera(state,{...view,scopeDirection:null,scopeInputEpoch:6,scopeDistance:1800,scopeSmoothing:0});
  near(renderer.scopeFrame.requestedReach,1800);
  const before=structuredClone(state);
  renderer.render(state,{...view,scopeInputEpoch:6,scopeDirection:null,cameraPrepared:true,quality:'performance'});
  assert.deepEqual(state,before,'camera settings and smoothing never mutate authority or contacts');
});

test('expanded desktop zoom limits are actually applied by the camera', () => {
  const {renderer,state}=fixture();
  renderer.updateCamera(state,{zoom:.01,reducedMotion:true});near(renderer.camera.zoom,1.2*.5);
  renderer.updateCamera(state,{zoom:9,reducedMotion:true});near(renderer.camera.zoom,1.2*2);
});

test('scope world-edge clipping preserves requested distance through turning and prepared movement', () => {
  const {renderer,state,actor}=fixture();
  Object.assign(actor,{x:2300,y:1800,role:'sniper',observing:true,angle:Math.PI/8});
  const view={touch:true,observing:true,scopeZoom:6,scopeDistance:1800,scopeSensitivity:2,scopeSmoothing:0,reducedMotion:true,
    scopeDirection:{x:Math.cos(Math.PI/8),y:Math.sin(Math.PI/8)},quality:'performance'};
  renderer.updateCamera(state,view);
  const shot={x:renderer.scopeFrame.x,y:renderer.scopeFrame.y},camera={...renderer.camera};
  near(shot.x,2399);near(renderer.scopeAimDistance,1800);near(renderer.scopeWantedDistance,1800);
  actor.x+=7;actor.y-=3;
  renderer.render(state,{...view,cameraPrepared:true});
  near(renderer.scopeFrame.x,shot.x);near(renderer.scopeFrame.y,shot.y);assert.deepEqual(renderer.camera,camera);
  const point=renderer.worldToScreen(shot.x,shot.y);
  near(point.x,renderer.scopeFrame.reticle.x);near(point.y,renderer.scopeFrame.reticle.y);
  let frame;
  for(let i=0;i<30;i++)frame=renderer.scopeFraming(state,actor,{...view,scopeDirection:{x:-1,y:-1}},renderer.camera.zoom,renderer.camera,1/30);
  near(frame.reach,1800);near(frame.requestedReach,1800);
  assert.ok(frame.x>0&&frame.x<2400&&frame.y>0&&frame.y<1900);
});

test('mounted crew renders the controlled hull without an infantry body or inherited scope and keeps it clear of desktop HUD', () => {
  const {renderer,state,actor}=fixture(),labels=[],bodies=[];
  actor.vehicleId='crew-apc';actor.vehicleSeat='driver';actor.role='sniper';actor.observing=true;
  state.vehicles=[{id:'crew-apc',kind:'apc',team:'ally',crewEnabled:true,crew:{driver:actor.id,gunner:null},x:actor.x,y:actor.y,angle:0,turretAngle:0,hp:220,maxHp:260,hullLength:82,hullWidth:44}];
  assert.equal(renderer.isScoped(actor,{observing:true}),false);
  renderer.worldLabel=(_x,_y,text)=>labels.push(text);
  renderer.ctx.translate=(x,y)=>bodies.push([x,y]);
  renderer.drawActor(renderer.ctx,actor,state,0,{});assert.equal(bodies.length,0,'no infantry silhouette is drawn through the hull');
  const obstacles=desktopHudObstacles(renderer.width,renderer.height);
  renderer.render(state,{quality:'performance',reducedMotion:true,desktopObstacles:obstacles});
  assert.ok(labels.includes('YOU · DRIVER'));
  const focus=renderer.worldToScreen(actor.x,actor.y),margin=renderer.desktopObstacleMargin;
  assert.ok(margin>=50);
  assert.ok(!obstacles.some(r=>focus.x>r.left-margin&&focus.x<r.right+margin&&focus.y>r.top-margin&&focus.y<r.bottom+margin));
  actor.vehicleSeat='gunner';labels.length=0;renderer.render(state,{quality:'performance',reducedMotion:true});
  assert.ok(labels.includes('YOU · GUNNER'));
});
