import {regionOf} from './theater-regions.mjs';
import {describeTheater,groundUnitParts,bossHullParts,bossComponentParts,wingVertices,THEATER_VISUAL_BUDGET} from './theater-visuals.mjs';
import {crisisTargetParts,crisisTargetKey,crisisMissilePose,crisisMissileTrail,crisisHazardViews,CRISIS_VISUAL_BUDGET} from './crisis-visuals.mjs';
import * as THREE from './vendor/three.module.js';
import {terrainHeight,surfaceHeight,carrierIslandParts,carrierLaunchLane} from './terrain.mjs';
import {cockpitView,chaseView,isOutsideAircraft,parachuteView} from './camera-pose.mjs';
import {makeCockpit,fitCockpit,updateCockpit} from './cockpit-models.mjs';
import {gunshipStationPose} from './gunship.mjs';
import {makeGunshipStation,fitGunshipStation,updateGunshipStation} from './gunship-views.mjs';
import {GUNSHIP_SITE_COLORS,GUNSHIP_ROAD_TILES,gunshipTargetParts} from './gunship-scenery.mjs';
import {batchAircraft} from './model-batching.mjs';
import {makeSkyReflection} from './aircraft-lighting.mjs';
import { makeAircraft, animateAircraft, setAircraftPose, aircraftKind, disposeModelCache } from './models.mjs';
import {sampleCombatEffects,sortEffectLayers,EFFECT_BUDGET,DamageSmokeTrails,effectViewAlpha} from './combat-visuals.mjs';
import {applyCombatCameraKick} from './combat-camera.mjs';
import {buildSceneTerrain,terrainMeshSettings,packTerrainGeometry,groundDetails,aircraftGroundShadow,sceneryClearance,terrainDetailTexture,TERRAIN_DETAIL_SPAN} from './terrain-visuals.mjs';
import {TerrainStream} from './terrain-stream.mjs';
import {PixelBudget,renderPixelRatio} from './pixel-budget.mjs';
import {atmosphereFor} from './atmosphere.mjs';
import { arePilotsHostile } from './arena.mjs';
import {frameMenuAircraft} from './menu-framing.mjs';
import {isPassengerAirport} from './airfield-layout.mjs';
import {describeAirfield,AIRFIELD_COLORS,airfieldSurfaceColor,AIRFIELD_BUDGET,roofTriangles,windsockSegments,landingApproach} from './airfield-scenery.mjs';

const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const number=(v,f=0)=>Number.isFinite(v)?v:f;
const scratchV=new THREE.Vector3(), scratchD=new THREE.Vector3();
const tempObject=new THREE.Object3D(), tempColor=new THREE.Color();
const axisY=new THREE.Vector3(0,1,0),axisZ=new THREE.Vector3(0,0,1);
const AUTO_DESKTOP_PIXELS=[230000,360000,540000,800000,1050000,1500000];
const AUTO_TOUCH_PIXELS=[230000,360000,540000,800000,1050000];
const LOW_PIXELS=650000;
const WATER_BIOMES=new Set(['canyon','pacific','south_atlantic','channel','coast']);

function seedOf(text){let a=2166136261;for(const c of String(text))a=Math.imul(a^c.charCodeAt(0),16777619);return a>>>0;}
function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function lerp(a,b,t){return a+(b-a)*t;}
function color(value){return new THREE.Color(value);}
function worldMaterial(value,more={}){return new THREE.MeshStandardMaterial({color:value,roughness:.94,metalness:0,flatShading:true,...more});}
function basic(value,more={}){return new THREE.MeshBasicMaterial({color:value,...more});}
function box(parent,x,y,z,sx,sy,sz,material){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);m.position.set(x,y,z);parent.add(m);return m;}
function sphere(parent,x,y,z,r,material,detail=1){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(r,detail),material);m.position.set(x,y,z);parent.add(m);return m;}
function cylinder(parent,x,y,z,r,h,material,sides=8){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,sides),material);m.position.set(x,y,z);parent.add(m);return m;}
function height(x,z,mission){try{return number(terrainHeight(x,z,mission),-8);}catch{return 0;}}
function fadingEffectMaterial(soft=true){
  const material=basic('#ffffff',{transparent:true,opacity:1,depthWrite:false,side:soft?THREE.FrontSide:THREE.DoubleSide});
  material.onBeforeCompile=shader=>{
    const shade=soft?'attribute float effectShade;\nvarying float vEffectShade;\n':'';
    shader.vertexShader=shade+'attribute float effectOpacity;\nvarying float vEffectOpacity;\nvarying vec3 vEffectLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvEffectOpacity=effectOpacity;vEffectLocal=position;'+(soft?'vEffectShade=effectShade;':''));
    const lighting=soft?'diffuseColor.rgb*=mix(1.0,.63+.45*max(0.0,dot(normalize(vEffectLocal),normalize(vec3(-.35,.7,.65)))),vEffectShade);\n':'';
    shader.fragmentShader=(soft?'varying float vEffectShade;\n':'')+'varying float vEffectOpacity;\nvarying vec3 vEffectLocal;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',lighting+`diffuseColor.a*=vEffectOpacity${soft?'*(1.0-smoothstep(mix(.35,.87,vEffectShade),1.0,dot(vEffectLocal.xy,vEffectLocal.xy)))':''};\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'skyward-effect-opacity-v3-'+soft;return material;
}

export class FlightRenderer {
  constructor(canvas,settings={}){
    this.canvas=canvas;this.settings={...settings};this.time=0;this._cameraInitialized=false;this._mode=null;this._world=null;
    this._bossModels=new Map();this._theaterTracers=[];this._plane=null;this._actors=new Map();this._targets=new Map();this._remote=new Map();this._rings=[];this._sceneryAnimations=[];
    this.width=1;this.height=1;this.contextLost=false;this.stats={fps:60,drawCalls:0,triangles:0,pixelRatio:1,bufferWidth:1,bufferHeight:1};
    this._touchDevice=globalThis.matchMedia?.('(pointer: coarse)').matches??false;
    this._pixelBudget=new PixelBudget(this._touchDevice?AUTO_TOUCH_PIXELS:AUTO_DESKTOP_PIXELS);
    // The world spans tens of kilometres, while runway paint and cockpit details
    // are centimetres apart. Linear depth loses that separation during approach.
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',logarithmicDepthBuffer:true});
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
    this.renderer.setClearColor('#cdd4c6',1);
    this.scene=new THREE.Scene();this.scene.fog=new THREE.Fog('#c8d2c5',1000,19000);
    this.camera=new THREE.PerspectiveCamera(62,1,.35,95000);this.scene.add(this.camera);
    this.hemi=new THREE.HemisphereLight('#f1f2e0','#4a5954',2.0);this.scene.add(this.hemi);
    this.sun=new THREE.DirectionalLight('#ffe9c6',2.5);this.sun.position.set(-8000,6500,3000);this.scene.add(this.sun);
    this.actorsRoot=new THREE.Group();this.scene.add(this.actorsRoot);
    this.effectsRoot=new THREE.Group();this.scene.add(this.effectsRoot);
    this._buildSky();this._buildPools();this._buildCockpit();
    this._lost=e=>{e.preventDefault();this.contextLost=true;};this._restored=()=>{this.contextLost=false;this._cameraInitialized=false;};
    canvas.addEventListener('webglcontextlost',this._lost,false);canvas.addEventListener('webglcontextrestored',this._restored,false);
    this.setSettings(settings);
  }

  setSettings(settings={}){
    const oldQuality=this._quality();
    this.settings={...this.settings,...settings};
    const quality=this._quality();
    if(quality!==oldQuality)this._pixelBudget?.reset();
    this.resize();
    this.renderer.toneMappingExposure=number(this.settings.brightness,1)>2?1.12:number(this.settings.brightness,1)*1.12;
    if(this._clouds)this._clouds.count=Math.min(this._cloudCapacity||225,quality==='low'?140:this._cloudCapacity||225);
  }

  _quality(){return this.settings.quality||this.settings.graphics||'auto';}

  getGraphicsAdapter(){
    const gl=this.renderer.getContext();
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL)||'':'';
  }

  _ratioLimit(){
    const quality=this._quality(),cap=quality==='low'?1:quality==='high'?1.8:quality==='medium'?1.3:this._touchDevice?1.25:1.5;
    return Math.min(number(globalThis.devicePixelRatio,1),cap);
  }

  _adjustAutoResolution(frameSeconds){
    if(this._quality()!=='auto'||Number.isFinite(this.settings.resolution)||!this._pixelBudget)return;
    const nativePixels=this.width*this.height*this._ratioLimit()**2;
    if(this._pixelBudget.observe(frameSeconds,nativePixels))this._resizeDrawingBuffer(this.width,this.height);
  }

  _resizeDrawingBuffer(width,height){
    const quality=this._quality();
    const cap=quality==='low'?LOW_PIXELS:quality==='auto'?(this._pixelBudget?.maxPixels??AUTO_DESKTOP_PIXELS.at(-1)):Infinity;
    const ratio=Number.isFinite(this.settings.resolution)?clamp(this.settings.resolution,.65,2):renderPixelRatio(width,height,this._ratioLimit(),cap);
    // The world and the HUD have independent resolution. Keep CSS coordinates
    // for the flight camera and targets while capping the 3D framebuffer.
    const bufferWidth=Math.max(1,Math.floor(width*ratio)),bufferHeight=Math.max(1,Math.floor(height*ratio));
    this.pixelRatio=ratio;
    if(this._bufferWidth!==bufferWidth||this._bufferHeight!==bufferHeight){
      this.renderer.setDrawingBufferSize(width,height,ratio);
      this._bufferWidth=bufferWidth;this._bufferHeight=bufferHeight;
    }
    Object.assign(this.stats,{pixelRatio:ratio,bufferWidth,bufferHeight});
  }

  resize(){
    const rect=this.canvas.getBoundingClientRect(),width=Math.max(1,Math.round(rect.width||globalThis.innerWidth||1)),height=Math.max(1,Math.round(rect.height||globalThis.innerHeight||1));
    // Three r160 resets the canvas even when setSize/setPixelRatio receive the
    // current values. A key binding or theme change must not reallocate it.
    if(this.width!==width||this.height!==height)this._pixelBudget?.clearSamples();
    this._resizeDrawingBuffer(width,height);
    this.width=width;this.height=height;
    if(this._cockpit&&(!this._cockpit.userData.layout||this._cockpit.userData.layout.w!==width||this._cockpit.userData.layout.h!==height))this._buildCockpit(this.aircraft);
    if(this._gunshipStation&&(this._gunshipStation.userData.layout.w!==width||this._gunshipStation.userData.layout.h!==height))this._buildGunshipStation(this._gunshipStation.userData.layout.seat);
    this._setProjection(this._mode==='menu'?(width<height?53:46):clamp(number(this.settings.fov,width<height?67:59),45,90));
  }

  _setProjection(fov){
    const aspect=this.width/this.height;
    if(this.camera.aspect!==aspect||this.camera.fov!==fov){this.camera.aspect=aspect;this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    fitCockpit(this._cockpit,this.camera);
    fitGunshipStation(this._gunshipStation,this.camera);
  }

  _buildSky(){
    this.skyMaterial=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:true,toneMapped:false,
      uniforms:{top:{value:color('#84aeb8')},horizon:{value:color('#e0d8be')},haze:{value:color('#c8d2c5')},sunColor:{value:color('#ffe6b6')},sunDirection:{value:new THREE.Vector3(-.7,.36,-.4).normalize()},sunStrength:{value:1},night:{value:0}},
      vertexShader:`
        varying vec3 vDirection;
        void main(){
          vDirection=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          gl_Position.z=gl_Position.w;
        }
      `,
      fragmentShader:`
        uniform vec3 top;
        uniform vec3 horizon;
        uniform vec3 haze;
        uniform vec3 sunColor;
        uniform vec3 sunDirection;
        uniform float sunStrength;
        uniform float night;
        varying vec3 vDirection;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          vec3 d=normalize(vDirection);
          vec3 c=mix(haze,mix(horizon,top,smoothstep(-.01,.66,d.y)),smoothstep(-.17,.015,d.y));
          float s=max(0.0,dot(d,sunDirection));
          c+=sunColor*(pow(s,40.0)*.15+pow(s,1800.0)*.76)*sunStrength;
          if(night>.5 && d.y>.05){
            vec2 starCell=floor(vec2(atan(d.z,d.x)*220.0,asin(d.y)*280.0));
            c+=step(.9971,hash(starCell))*smoothstep(.05,.4,d.y)*.9;
          }
          gl_FragColor=vec4(c,1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    // Opaque scenery fills depth first. The sky shades only uncovered pixels,
    // and remains behind translucent clouds, effects and cockpit glass.
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(82000,24,16),this.skyMaterial);this.sky.renderOrder=100;this.sky.frustumCulled=false;this.scene.add(this.sky);
  }

  _setAtmosphere(mission,menu=false){
    const palette=atmosphereFor(mission,menu),night=palette.name==='night',sky=this.skyMaterial.uniforms;
    this.palette=palette;this._night=night;
    sky.top.value.set(palette.top);sky.horizon.value.set(palette.horizon);sky.night.value=night?1:0;
    sky.sunColor.value.set(palette.glow);sky.sunDirection.value.set(...palette.direction).normalize();sky.sunStrength.value=palette.sunStrength;
    this.scene.fog.color.set(palette.fog);sky.haze.value.copy(this.scene.fog.color);
    this.sun.color.set(palette.light);this.sun.intensity=palette.sunIntensity;
    this.sun.position.copy(sky.sunDirection.value).multiplyScalar(12000);
    this.hemi.color.set(palette.ambientColor);this.hemi.groundColor.set(palette.ambientGround);this.hemi.intensity=palette.ambientIntensity;
    this._reflection?.dispose();
    this._reflection=makeSkyReflection({top:sky.top.value,horizon:sky.horizon.value,ground:palette.ground[0],sun:sky.sunColor.value,sunDirection:sky.sunDirection.value,night});
    this.scene.environment=this._reflection;
    let fog=number(mission.weather?.fog,0);
    this._fogFar=fog>100?clamp(fog,1700,35000):fog>0&&fog<.01?clamp(.55/fog,5000,35000):lerp(21000,6000,clamp(fog,0,1));
    if(menu)this._fogFar=19000;
    this._fogNear=Math.min(1300,this._fogFar*.09);
    this.scene.fog.near=this._fogNear;this.scene.fog.far=this._fogFar;
  }

  _clearWorld(){
    this._damageSmoke?.reset();
    for(const warning of this._crisisWarnings||[])warning.group.visible=false;
    this._terrainStream?.dispose();this._terrainStream=null;
    this._terrainTexture?.dispose();this._terrainTexture=null;
    if(this._world){
      this.scene.remove(this._world);const geometries=new Set(),materials=new Set(),textures=new Set();
      this._world.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of(Array.isArray(o.material)?o.material:[o.material])){materials.add(m);if(m.map)textures.add(m.map);}});
      for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
    }
    for(const target of this._targets.values())this._disposeUnique(target);
    for(const model of this._bossModels.values())this._disposeUnique(model.group);this._bossModels.clear();this._theaterTracers=[];
    this.actorsRoot.clear();this._actors.clear();this._targets.clear();this._remote.clear();this._plane=null;this._rings=[];this._sceneryAnimations=[];this._clouds=null;
    this._world=new THREE.Group();this.scene.add(this._world);this.waterMaterial=null;this._terrainSceneMesh=null;this._terrainData=null;this._localRocks=null;this._localTrees=null;this._groundShadow=null;this._detailAnchor=null;this._focusId=null;
    this._cameraInitialized=false;this._approachCue=null;
  }

  loadMission(mission,aircraft){
    this._clearWorld();this.mission=mission;this.aircraft=aircraft||{id:mission.aircraft};this._mode='flight';
    this._setAtmosphere(mission);
    this._buildWorld(mission);
    this._plane=makeAircraft(this.aircraft);this.actorsRoot.add(this._plane);
    const start=mission.start||{x:0,y:14,z:0,heading:0};setAircraftPose(this._plane,start);
    this._targetProfile=aircraftKind(this.aircraft);this._focusAircraftKey=JSON.stringify([this._targetProfile,this.aircraft.color]);
    this._buildCockpit(this.aircraft);
    if(this._gunshipStation)this._gunshipStation.visible=false;
    this._cockpit.visible=false;this._visualGearOffset=start.airborne===false?number(this._plane.userData.groundOffset,1.3):0;
    this.camera.up.set(0,1,0);this._setProjection(clamp(number(this.settings.fov,this.width<this.height?67:59),45,90));
  }

  _buildWorld(mission){
    const points=[...(mission.runways||[]),...(mission.waypoints||[]),...(mission.targets||[]),mission.start||{}];
    let minX=-6000,maxX=6000,minZ=-6000,maxZ=16000;
    for(const p of points){minX=Math.min(minX,number(p.x));maxX=Math.max(maxX,number(p.x));minZ=Math.min(minZ,number(p.z));maxZ=Math.max(maxZ,number(p.z));}
    this.worldCenter={x:(minX+maxX)*.5,z:(minZ+maxZ)*.5};
    this.worldSize=Math.max(52000,maxX-minX+18000,maxZ-minZ+18000);
    this._buildTerrain(mission);this._buildWater(mission);this._buildClouds(mission);this._buildScenery(mission);this._buildGroundReadability();this._buildTheater(mission);
    if(mission.kind==='gunship'||mission.kind==='crew'&&mission.crewAircraft==='ac130')this._buildGunshipSite(mission);
    for(const r of mission.runways||[])this._buildRunway(r,mission);
    this._buildWaypoints(mission);
  }

  _buildTerrain(mission){
    this._terrainStream=new TerrainStream();
    const rugged=['canyon','mountains','desert'].includes(mission.biome)||!!regionOf(mission),dry=mission.biome==='desert'||mission.biome==='canyon';
    const {data,size}=terrainDetailTexture();
    this._terrainTexture=new THREE.DataTexture(data,size,size);
    this._terrainTexture.wrapS=this._terrainTexture.wrapT=THREE.RepeatWrapping;
    this._terrainTexture.magFilter=THREE.LinearFilter;this._terrainTexture.minFilter=THREE.LinearMipmapLinearFilter;
    this._terrainTexture.generateMipmaps=true;this._terrainTexture.needsUpdate=true;
    // Ground is matte. Lambert keeps the normal-based light and blast flashes
    // while omitting environment reflections and specular BRDF work per pixel.
    const material=new THREE.MeshLambertMaterial({vertexColors:true});material.extensions={derivatives:true};
    const shore=['pacific','south_atlantic','channel','coast'].includes(mission.biome)||mission.carrierWater;
    // Smooth geometry lighting reveals landforms. Two mipmapped world-space
    // scales add ground cover and wider shadows with no extra terrain faces.
    material.onBeforeCompile=shader=>{
      shader.uniforms.skywardTerrainCover={value:this._terrainTexture};
      shader.vertexShader='varying vec3 vTerrainWorld;\nvarying float vTerrainSlope;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvTerrainWorld=(modelMatrix*vec4(transformed,1.0)).xyz;vTerrainSlope=1.0-clamp(normal.y,0.0,1.0);');
      shader.fragmentShader='uniform sampler2D skywardTerrainCover;\nvarying vec3 vTerrainWorld;\nvarying float vTerrainSlope;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 groundUV=vTerrainWorld.xz/${TERRAIN_DETAIL_SPAN.toFixed(1)};
        vec3 groundCover=texture2D(skywardTerrainCover,groundUV).rgb;
        vec2 grainUV=vec2(groundUV.x*.67+groundUV.y*.74,groundUV.y*.67-groundUV.x*.74)*2.2;
        vec3 groundFine=texture2D(skywardTerrainCover,grainUV).rgb;
        float cover=mix(groundCover.${rugged?'g':'r'},groundFine.${rugged?'g':'r'},.3);
        float grain=(groundFine.b-.5)*.18;
        diffuseColor.rgb*=1.0+(cover-.47)*${rugged?'.57':'.46'}+grain;
        diffuseColor.rgb*=mix(vec3(${dry?'.93,.87,.8':'.87,.93,.89'}),vec3(1.12,1.08,${dry?'1.04':'.94'}),smoothstep(.26,.71,cover));
        vec2 terrainPhase=vTerrainWorld.xz*vec2(.075,.092);
        float terrainFilter=1.0-smoothstep(.25,1.1,max(fwidth(terrainPhase.x),fwidth(terrainPhase.y)));
        float terrainGrain=sin(terrainPhase.x+sin(terrainPhase.y*.41))*sin(terrainPhase.y);
        diffuseColor.rgb*=1.0+terrainGrain*.065*terrainFilter;
        ${shore?`float shoreTint=(1.0-smoothstep(3.0,23.0,vTerrainWorld.y))*smoothstep(0.0,.5,1.0-vTerrainSlope);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.34,1.21,1.02),shoreTint*.73);`:''}
        ${mission.biome==='canyon'?`float rockPhase=vTerrainWorld.y*.052+sin(vTerrainWorld.x*.003+vTerrainWorld.z*.001)*.4;
        float rockFilter=1.0-smoothstep(.25,1.1,fwidth(rockPhase)*2.7);
        float rockBand=sin(rockPhase)*.13+sin(rockPhase*2.7)*.045;
        diffuseColor.rgb*=1.0+rockBand*rockFilter*smoothstep(.15,.55,vTerrainSlope);`:''}
      `);
    };
    material.customProgramCacheKey=()=> 'skyward-terrain-v3-'+mission.biome+'-'+!!shore;
    this._terrainSceneMesh=new THREE.Mesh(new THREE.BufferGeometry(),material);this._terrainSceneMesh.frustumCulled=false;this._world.add(this._terrainSceneMesh);
    this._updateTerrain(mission.start||{x:0,z:0});
  }

  _updateTerrain(p){
    if(!this._terrainSceneMesh)return;
    const mission=this.mission,quality=this.settings.quality||this.settings.graphics||'medium',config=terrainMeshSettings(mission,quality),ax=Math.round(p.x/config.focusStep)*config.focusStep,az=Math.round(p.z/config.focusStep)*config.focusStep;
    const key=ax+','+az+','+quality,ready=this._terrainStream?.take();
    if(ready?.key===key)this._applyTerrain(ready.mesh,ready.geometry,ready.quality);
    if(this._terrainData?.anchorX===ax&&this._terrainData?.anchorZ===az&&this._terrainQuality===quality)return;
    const job={key,x:ax,z:az,mission,quality,radius:Math.min(26000,this._fogFar*1.12),palette:this.palette.ground};
    const near=this._terrainData&&Math.max(Math.abs(this._terrainData.anchorX-ax),Math.abs(this._terrainData.anchorZ-az))<Math.max(1024,config.near*.75);
    if(near&&this._terrainStream?.request(job))return;
    const mesh=buildSceneTerrain({...job,sampleHeight:(x,z)=>height(x,z,mission)});this._applyTerrain(mesh,packTerrainGeometry(mesh,mission,this.palette.ground),quality);
  }

  _applyTerrain(mesh,buffers,quality){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(buffers.positions,3));geometry.setAttribute('normal',new THREE.BufferAttribute(buffers.normals,3));geometry.setAttribute('color',new THREE.BufferAttribute(buffers.colors,3));geometry.setIndex(new THREE.BufferAttribute(buffers.indices,1));geometry.computeBoundingSphere();
    this._terrainSceneMesh.geometry.dispose();this._terrainSceneMesh.geometry=geometry;this._terrainData=mesh;this._terrainQuality=quality;
  }

  _buildGroundReadability(){
    this._localRocks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),worldMaterial(regionOf(this.mission)?.id==='arctic'?'#b7cbd0':'#918775'),384);
    this._localTrees=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),worldMaterial('#496d54'),384);
    for(const pool of[this._localRocks,this._localTrees]){pool.count=0;pool.frustumCulled=false;pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this._world.add(pool);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(180),3).setUsage(THREE.DynamicDrawUsage));geometry.setDrawRange(0,0);
    this._groundShadow=new THREE.Mesh(geometry,basic('#24302c',{transparent:true,opacity:.2,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:THREE.DoubleSide}));this._groundShadow.frustumCulled=false;this._world.add(this._groundShadow);
  }

  _updateGroundReadability(p){
    if(!this._localRocks)return;
    const ax=Math.round(p.x/288),az=Math.round(p.z/288),key=ax+','+az;
    if(this._detailAnchor!==key){
      const details=groundDetails(p.x,p.z,this.mission,(x,z)=>height(x,z,this.mission),this.settings.quality==='low'?160:300);let rocks=0,trees=0;
      for(const d of details){const rock=d.kind==='rock',pool=rock?this._localRocks:this._localTrees,index=rock?rocks++:trees++;
        tempObject.position.set(d.x,d.y+d.size*(rock?.32:.5),d.z);tempObject.scale.set(d.size*(rock?.8:.34),d.size*(rock?.45:1),d.size*(rock?.65:.34));tempObject.rotation.set(rock?d.angle*.2:0,d.angle,rock?.15:0);tempObject.updateMatrix();pool.setMatrixAt(index,tempObject.matrix);
      }
      this._localRocks.count=rocks;this._localTrees.count=trees;for(const pool of[this._localRocks,this._localTrees])pool.instanceMatrix.needsUpdate=true;this._detailAnchor=key;
    }
    const sample=(x,z)=>surfaceHeight(x,z,this.mission);
    const shadow=!isOutsideAircraft(p)&&aircraftGroundShadow(p,this._plane.userData,sample);this._groundShadow.visible=!!shadow;
    if(shadow){const positions=this._groundShadow.geometry.attributes.position;let index=0;for(let i=0;i<shadow.ring.length;i++)for(const v of[shadow.center,shadow.ring[i],shadow.ring[(i+1)%shadow.ring.length]])positions.setXYZ(index++,...v);positions.needsUpdate=true;this._groundShadow.geometry.setDrawRange(0,index);this._groundShadow.material.opacity=shadow.alpha;}
  }

  _buildWater(mission){
    if(mission&&!WATER_BIOMES.has(mission.biome)&&!['coastal','industrial','arctic'].includes(regionOf(mission)?.id)&&!mission.carrierWater&&!mission.runways?.some(runway=>runway.carrier))return;
    this.waterMaterial=new THREE.ShaderMaterial({
      extensions:{derivatives:true},
      uniforms:{time:{value:0},waterColor:{value:color(this.palette.water)},fogColor:{value:this.scene.fog.color.clone()},fogNear:{value:this._fogNear},fogFar:{value:this._fogFar},night:{value:this._night?1:0}},
      // Custom shaders must use the same depth encoding as the built-in terrain
      // materials. Omitting these chunks would put the ocean in front of land.
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vWorld;
        void main(){
          vWorld=(modelMatrix*vec4(position,1.0)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        uniform float time;
        uniform vec3 waterColor;
        uniform vec3 fogColor;
        uniform float fogNear;
        uniform float fogFar;
        uniform float night;
        varying vec3 vWorld;
        void main(){
          #include <logdepthbuf_fragment>
          float distanceToWater=length(cameraPosition-vWorld);
          vec2 phase=vec2(vWorld.x*.018+vWorld.z*.011+time*.85,vWorld.z*.031-time*.55);
          float detailPhase=vWorld.z*.16+vWorld.x*.07+time*1.7;
          // Evaluate derivatives outside divergent flow so a quad that
          // straddles the fog boundary still returns valid wave filtering.
          float waveFilter=1.0-smoothstep(.3,1.5,max(fwidth(phase.x),fwidth(phase.y)));
          float detailFilter=1.0-smoothstep(.25,1.0,fwidth(detailPhase));
          vec3 c=fogColor;
          if(distanceToWater<fogFar){
            float wave=sin(phase.x)*sin(phase.y)*waveFilter;
            float small=sin(detailPhase)*detailFilter;
            float glint=pow(max(0.0,wave*.7+small*.3),9.0)*waveFilter;
            vec3 surface=waterColor*(.96+wave*.045)+vec3(.26,.31,.28)*glint*(1.0-night*.7);
            c=mix(surface,fogColor,smoothstep(fogNear,fogFar,distanceToWater));
          }
          gl_FragColor=vec4(c,1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const ocean=new THREE.Mesh(new THREE.PlaneGeometry(160000,160000),this.waterMaterial);ocean.rotation.x=-Math.PI/2;ocean.position.y=-.65;ocean.renderOrder=25;this._world.add(ocean);
  }

  _buildClouds(mission){
    const random=rng(seedOf(mission.id||'skyward')+761);const count=(this.settings.quality==='low'?28:45)*5;
    const base=number(mission.weather?.cloudBase,1050),top=Math.max(base+120,number(mission.weather?.cloudTop,base+450));
    // An InstancedMesh is sorted as one object, not as individual cloud lobes.
    // Opaque, fog-softened clouds keep stable self-occlusion without alpha overdraw.
    const material=worldMaterial(this.palette.cloud||'#e9ede2',{roughness:1});
    const clouds=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2),material,count);
    this._cloudBase=base;this._cloudTop=top;
    for(let i=0;i<count;i+=5){
      const cx=this.worldCenter.x+(random()-.5)*this.worldSize*.76,cz=this.worldCenter.z+(random()-.5)*this.worldSize*.8,cy=lerp(base,top,random());
      const size=140+random()*200;
      for(let j=0;j<5;j++){
        tempObject.position.set(cx+(j-2)*size*.66,cy+Math.sin(j*.8)*size*.12,cz+(random()-.5)*size);
        tempObject.scale.set(size*(.8+random()*.6),size*(.28+random()*.22),size*(.65+random()*.45));tempObject.rotation.set(0,random()*TAU,0);tempObject.updateMatrix();clouds.setMatrixAt(i+j,tempObject.matrix);
      }
    }
    clouds.instanceMatrix.needsUpdate=true;clouds.computeBoundingSphere();this._world.add(clouds);this._clouds=clouds;this._cloudCapacity=count;
  }

  _clearOfRunways(x,z,padding=150){return sceneryClearance(x,z,this.mission||{},padding);}

  _buildScenery(mission){
    const random=rng(seedOf(mission.id||'menu')+338);const frozen=regionOf(mission)?.id==='arctic',desert=mission.biome==='desert'||mission.biome==='canyon'||frozen;const count=this.settings.quality==='low'?180:480;
    const trees=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,desert?5:7),worldMaterial(frozen?'#becdd1':desert?'#a78d6c':'#3c6655'),count);
    let written=0;
    for(let i=0;i<count*5&&written<count;i++){
      const x=this.worldCenter.x+(random()-.5)*23000,z=this.worldCenter.z+(random()-.5)*26000,y=height(x,z,mission);
      if(y<5||y>1800||!this._clearOfRunways(x,z,100)||(mission.biome==='canyon'||regionOf(mission))&&Math.max(Math.abs(height(x+16,z,mission)-y),Math.abs(height(x,z+16,mission)-y))>8)continue;
      const size=desert?8+random()*20:10+random()*13;
      tempObject.position.set(x,y+size*.5,z);tempObject.scale.set(size*.38,size,size*.38);tempObject.rotation.set(0,random()*TAU,0);tempObject.updateMatrix();trees.setMatrixAt(written,tempObject.matrix);
      tempColor.set(frozen?'#c6d8db':desert?'#a38b6b':'#3d6755').multiplyScalar(.8+random()*.36);trees.setColorAt(written,tempColor);written++;
    }
    trees.count=written;trees.instanceMatrix.needsUpdate=true;trees.frustumCulled=false;this._world.add(trees);
    const buildingMaterial=worldMaterial(this._night?'#4c5860':'#b8b69d');const roofMaterial=worldMaterial(this._night?'#354651':'#7b8173');
    const towns=mission.biome==='pacific'||mission.biome==='south_atlantic'?3:7;
    const maxBuildings=towns*22;const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),buildingMaterial,maxBuildings);
    const roofs=new THREE.InstancedMesh(new THREE.ConeGeometry(.72,1,4),roofMaterial,maxBuildings);
    written=0;
    for(let t=0;t<towns;t++){
      let tx=this.worldCenter.x+(random()-.5)*11000,tz=this.worldCenter.z+(random()-.5)*16000;
      const target=(mission.targets||[])[t];if(target){tx=target.x+600;tz=target.z+450;}
      for(let b=0;b<22;b++){
        const x=tx+(b%5)*52+(random()-.5)*12,z=tz+Math.floor(b/5)*64+(random()-.5)*14,y=height(x,z,mission);
        if(y<4||!this._clearOfRunways(x,z,170)||mission.biome==='canyon'&&Math.max(Math.abs(height(x+24,z,mission)-y),Math.abs(height(x,z+24,mission)-y))>6)continue;
        const sx=14+random()*15,sz=18+random()*18,sy=8+random()*14;
        tempObject.position.set(x,y+sy*.5,z);tempObject.scale.set(sx,sy,sz);tempObject.rotation.set(0,.1,0);tempObject.updateMatrix();blocks.setMatrixAt(written,tempObject.matrix);
        tempColor.set(this._night?'#64707a':'#b8b19a').multiplyScalar(.75+random()*.4);blocks.setColorAt(written,tempColor);
        tempObject.position.y=y+sy+sy*.14;tempObject.scale.set(sx*1.08,sy*.33,sz*1.08);tempObject.rotation.y=Math.PI/4+.1;tempObject.updateMatrix();roofs.setMatrixAt(written,tempObject.matrix);written++;
      }
    }
    blocks.count=written;roofs.count=written;blocks.instanceMatrix.needsUpdate=true;roofs.instanceMatrix.needsUpdate=true;this._world.add(blocks,roofs);
    if(mission.kind==='nuclear'||!mission.arena&&mission.aircraft==='b2'||mission.crisis&&(mission.targets||[]).some(target=>target.type==='city'))this._buildCity(mission);
  }

  _buildCity(mission){
    const waypoint=(mission.targets||[]).find(target=>target.type==='city')||(mission.targets||[])[0]||(mission.waypoints||[]).at(-1)||{x:0,y:0,z:10000};const random=rng(884281);const n=115;
    const buildings=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),worldMaterial('#60707b'),n);
    const windows=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),basic('#c9b68b',{transparent:true,opacity:.75,depthWrite:false}),n);
    for(let i=0;i<n;i++){
      const x=waypoint.x+(random()-.5)*1900,z=waypoint.z+(random()-.5)*1900,y=Math.max(0,height(x,z,mission));
      const sx=35+random()*75,sz=30+random()*70,sy=35+Math.pow(random(),2)*330;
      tempObject.position.set(x,y+sy*.5,z);tempObject.scale.set(sx,sy,sz);tempObject.rotation.set(0,0,0);tempObject.updateMatrix();buildings.setMatrixAt(i,tempObject.matrix);
      tempColor.set('#667784').multiplyScalar(.65+random()*.55);buildings.setColorAt(i,tempColor);
      tempObject.position.set(x,y+sy*.6,z+sz*.501);tempObject.scale.set(sx*.7,3,1);tempObject.updateMatrix();windows.setMatrixAt(i,tempObject.matrix);
    }
    this._world.add(buildings,windows);
  }

  _buildRunway(runway,mission){
    const carrier=!!runway.carrier;const group=new THREE.Group();group.position.set(runway.x||0,number(runway.y,12),runway.z||0);group.rotation.y=runway.heading||0;this._world.add(group);
    const length=number(runway.length,carrier?310:1100),width=number(runway.width,carrier?40:48),lane=carrier?carrierLaunchLane(runway):0;
    const asphalt=worldMaterial(carrier?'#566b70':this._night?'#394449':['avro504','camel'].includes(mission.aircraft)?'#687c62':'#626c65');const paint=basic('#ebe6cf');const amber=basic('#d28c50');
    if(carrier){
      box(group,0,-7.5,0,width*.95,15,length*.91,worldMaterial('#43565d'));
      const bow=new THREE.Mesh(new THREE.ConeGeometry(width*.48,length*.19,4),worldMaterial('#4d6269'));bow.rotation.x=Math.PI/2;bow.rotation.z=Math.PI/4;bow.scale.z=.45;bow.position.set(0,-4,length*.43);group.add(bow);
      box(group,0,-.25,0,width,.5,length,asphalt);
      const islandMaterials={body:worldMaterial('#74878a'),bridge:worldMaterial('#809193'),glass:worldMaterial('#233e48',{roughness:.3}),mast:worldMaterial('#8c9b98'),paint};
      for(const part of carrierIslandParts(runway))box(group,part.x,part.y,part.z,part.width,part.height,part.length,islandMaterials[part.material]);
      if(mission.aircraft==='harrier'&&!mission.arena){
        const ramp=box(group,lane,1.35,length*.43,width*.61,.4,length*.13,asphalt);ramp.rotation.x=-.17;
        for(const s of[-1,1]){const edge=box(group,lane+s*width*.295,1.7,length*.43,.45,.3,length*.13,paint);edge.rotation.x=-.17;}
      }
      for(let i=0;i<4;i++)box(group,0,.12,-length*.28+i*7,width*.72,.14,.4,paint);
      const track=worldMaterial('#263b41'),yellow=basic('#e5b654'),red=basic('#f47a64');
      for(const x of[lane-width*.03,lane+width*.03])box(group,x,.19,length*.03,.23,.08,length*.77,track);
      for(const z of[-length*.18,length*.08,length*.3]){
        box(group,lane,.22,z,.65,.08,7,yellow);
        for(const side of[-1,1]){const arrow=box(group,lane+side*1.12,.22,z+2,2.9,.08,.55,yellow);arrow.rotation.y=-side*.6;}
      }
      // Scale cues remain visible on the deck at night and from a low cockpit.
      for(let i=0;i<9;i++)box(group,-width*.44+i*width*.11,.27,length*.493,width*.055,.12,.95,i%2?paint:red);
      for(const side of[-1,1]){
        const wake=box(group,side*width*.52,-number(runway.y,12)+.18,-length*.73,width*.2,.1,length*.64,basic('#c6d7cc',{transparent:true,opacity:.25,depthWrite:false}));
        wake.rotation.y=side*-.14;wake.userData.animated=true;this._sceneryAnimations.push({type:'wake',object:wake,offset:side});
      }
    }else{
      box(group,0,-.65,0,width+110,1.1,length+110,worldMaterial(this._night?'#344b42':mission.biome==='desert'?'#c0a37b':'#7b8b6d'));
      box(group,0,-.12,0,width,.24,length,asphalt);
      // Join the apron at the runway edge. The previous .82 offset overlapped
      // two identical top planes, so no depth-buffer precision could fix it.
      if(!isPassengerAirport(runway))box(group,width*.86,-.1,-length*.2,width*.72,.2,length*.32,asphalt);

    }
    const inset=carrier?width*.15:width*.07;
    for(const s of[-1,1])box(group,s*(width*.5-inset),.13,0,.55,.12,length*.95,paint);
    for(let z=-length*.4;z<=length*.4;z+=carrier?23:52)box(group,lane,.15,z,carrier?.7:1.2,.12,carrier?9:22,paint);
    for(const end of[-1,1])for(let i=-3;i<=3;i++)box(group,i*width*.087,.16,end*(length*.46),width*.045,.12,carrier?7:25,paint);
    if(!carrier){
      this._runwayNumber(group,runway.heading||0,length,width);
    }
    const label=this._label(runway.label|| (carrier?'CARRIER':'AIRFIELD'),carrier?'#d5d9c9':'#f0e7cb');label.position.set(width*.7,carrier?45:35,-length*.4);label.scale.set(150,24,1);group.add(label);
    if(carrier||isPassengerAirport(runway)){group.name=carrier?'carrier-deck':'airport-runway';batchAircraft(group);}
    this._buildAirfieldScenery(group,runway,mission);
  }

  _runwayNumber(group,heading,length,width){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d');if(!ctx)return;
    ctx.fillStyle='#e6e2cc';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 155px sans-serif';const n=((Math.round(heading*180/Math.PI/10)%36)+36)%36||36;ctx.fillText(String(n).padStart(2,'0'),128,128);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const marking=new THREE.Mesh(new THREE.PlaneGeometry(width*.55,width*.55),basic('#ffffff',{map:texture,alphaTest:.25,alphaToCoverage:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));marking.rotation.x=-Math.PI/2;marking.position.set(0,.29,-length*.39);group.add(marking);
  }

  _buildAirfieldScenery(parent,runway,mission){
    const scene=describeAirfield(runway,mission),staticRoot=new THREE.Group(),materials=new Map();
    staticRoot.name='airfield-'+scene.profile;parent.add(staticRoot);
    const materialFor=(name,double=false)=>{const key=name+(double?'-double':'');if(!materials.has(key))materials.set(key,worldMaterial(airfieldSurfaceColor(name,this._night),double?{side:THREE.DoubleSide}:{}));return materials.get(key);};
    for(const part of scene.parts){
      if(part.kind==='roof'||part.triangles){
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute((part.triangles||roofTriangles(part)).flat(2),3));geometry.computeVertexNormals();
        staticRoot.add(new THREE.Mesh(geometry,materialFor(part.color,part.kind==='airliner')));
      }else box(staticRoot,...part.position,...part.size,materialFor(part.color));
    }
    // All static fittings merge by material; dozens of parts stay a handful of draws.
    batchAircraft(staticRoot);
    const lights=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),basic('#ffffff'),scene.lights.length);
    lights.name='airfield-lights';
    scene.lights.forEach((lamp,i)=>{
      tempObject.position.set(...lamp.position);tempObject.scale.set(lamp.radius*1.4,lamp.radius,lamp.radius*1.4);tempObject.rotation.set(0,0,0);tempObject.updateMatrix();
      lights.setMatrixAt(i,tempObject.matrix);lights.setColorAt(i,tempColor.set(AIRFIELD_COLORS[lamp.color]));
    });lights.computeBoundingSphere();parent.add(lights);
    if(scene.windsock){
      const root=new THREE.Group();parent.add(root);
      const segments=windsockSegments(runway,scene.windsock,mission.weather,this.time,this.settings.reducedMotion);
      const meshes=segments.map(segment=>{const mesh=new THREE.Mesh(new THREE.CylinderGeometry(segment.radiusTo,segment.radiusFrom,1,6,1,true),materialFor(segment.color));root.add(mesh);return mesh;});
      const item={type:'airfield-windsock',runway,sock:scene.windsock,meshes};this._sceneryAnimations.push(item);this._updateWindsock(item);
    }
  }

  _updateWindsock(item){
    const segments=windsockSegments(item.runway,item.sock,this.mission?.weather,this.time,this.settings.reducedMotion);
    segments.forEach((segment,i)=>{
      const mesh=item.meshes[i],a=scratchV.set(...segment.from),b=scratchD.set(...segment.to);
      mesh.position.copy(a).add(b).multiplyScalar(.5);b.sub(a);mesh.scale.set(1,b.length(),1);mesh.quaternion.setFromUnitVectors(axisY,b.normalize());
    });
  }

  _updateApproach(sim){
    const cue=landingApproach(sim,this.mission,this.settings);
    if(!cue){if(this._approachCue)this._approachCue.visible=false;return;}
    if(!this._approachCue){
      this._approachCue=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.12,1),basic('#c6dfb8'),AIRFIELD_BUDGET.approachBars);
      this._approachCue.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this._world.add(this._approachCue);
    }
    const mesh=this._approachCue;mesh.visible=true;mesh.count=cue.bars.length;
    cue.bars.forEach((bar,i)=>{tempObject.position.set(bar.x,bar.y,bar.z);tempObject.scale.set(bar.width,1,bar.length);tempObject.rotation.set(0,bar.heading,0);tempObject.updateMatrix();mesh.setMatrixAt(i,tempObject.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  }

  _label(text,fill='#f1e7cf'){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=80;const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,512,80);ctx.fillStyle='rgba(24,39,42,.68)';ctx.fillRect(0,3,512,70);ctx.fillStyle=fill;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 29px monospace';ctx.fillText(String(text).slice(0,28).toUpperCase(),256,39);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true,depthWrite:false}));return sprite;
  }

  _buildWaypoints(mission){
    const waypoints=mission.waypoints||[];let prev=mission.start||{x:0,y:20,z:-100};
    for(let i=0;i<waypoints.length;i++){
      const wp=waypoints[i],r=clamp(number(wp.radius,180),55,700);const group=new THREE.Group();group.position.set(wp.x,wp.y,wp.z);
      const material=basic('#e5b36a',{transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true});
      const ring=new THREE.Mesh(new THREE.RingGeometry(r-2.0,r+2.0,64),material);group.add(ring);
      const direction=new THREE.Vector3(wp.x-number(prev.x),wp.y-number(prev.y),wp.z-number(prev.z)).normalize();if(direction.lengthSq()>.1)ring.quaternion.setFromUnitVectors(axisZ,direction);
      const label=this._label(String(i+1).padStart(2,'0')+'  '+(wp.label||'WAYPOINT'));label.position.y=r+40;label.scale.set(220,34,1);group.add(label);
      this._world.add(group);this._rings.push({group,ring,label,radius:r,index:i});prev=wp;
    }
    if(mission.kind==='airdrop'||mission.kind==='paratroopers'||mission.aircraft==='c47'){
      const wp=(mission.targets||[]).find(t=>t.type==='dropzone')||waypoints.at(-1)||(mission.targets||[])[0];if(wp){
        const ground=height(wp.x,wp.z,mission)+.6;const marker=new THREE.Mesh(new THREE.PlaneGeometry(480,600),basic('#afbd79',{transparent:true,opacity:.3,depthWrite:false}));marker.rotation.x=-Math.PI/2;marker.position.set(wp.x,ground,wp.z);this._world.add(marker);
        box(this._world,wp.x,ground+.3,wp.z,190,.2,17,basic('#e7deae'));box(this._world,wp.x,ground+.3,wp.z-70,17,.2,140,basic('#e7deae'));
      }
    }
  }

  _makeDescriptorGroup(parts){
    const group=new THREE.Group(),materials=new Map(),rotating=[];
    const material=p=>{const key=p.color+Boolean(p.glow);if(!materials.has(key)){const m=worldMaterial(p.color,{roughness:p.glow?.45:.73,metalness:.12,...(p.glow?{emissive:p.color,emissiveIntensity:.65}:{})});m.userData.originalColor=p.color;materials.set(key,m);}return materials.get(key);};
    for(const p of parts){
      let geometry;
      if(p.kind==='cylinder')geometry=new THREE.CylinderGeometry(p.sx,p.sx,p.sy,12);
      else if(p.kind==='cone')geometry=new THREE.ConeGeometry(p.sx,p.sy,12);
      else if(p.kind==='ellipsoid')geometry=new THREE.SphereGeometry(.5,24,12);
      else if(p.kind==='wing'){
        const v=wingVertices(p),pos=[];
        for(const side of[-1,1])for(let i=1;i<v.length-1;i++){
          const ids=side>0?[0,i,i+1]:[0,i+1,i];for(const id of ids)pos.push(v[id][0],side*p.sy/2,v[id][2]);
        }
        for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length];pos.push(a[0],-p.sy/2,a[2],b[0],-p.sy/2,b[2],b[0],p.sy/2,b[2],a[0],-p.sy/2,a[2],b[0],p.sy/2,b[2],a[0],p.sy/2,a[2]);}
        geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.computeVertexNormals();
      }else geometry=new THREE.BoxGeometry(p.sx,p.sy,p.sz);
      const mesh=new THREE.Mesh(geometry,material(p));mesh.position.set(p.x,p.y,p.z);mesh.rotation.set(p.rx||0,p.heading||0,p.rz||0);if(p.kind==='ellipsoid')mesh.scale.set(p.sx,p.sy,p.sz);
      if(p.animated){mesh.userData.animated=true;rotating.push(mesh);}group.add(mesh);
    }
    batchAircraft(group);group.userData.rotating=rotating;return group;
  }

  _buildTheater(mission){
    this._theater=describeTheater(mission,(x,z)=>height(x,z,mission));
    if(this._theater.parts.length)this._world.add(this._makeDescriptorGroup(this._theater.parts));
    if(this._theater.roads.length){
      const positions=[];
      for(const road of this._theater.roads){const c=Math.cos(road.heading),s=Math.sin(road.heading);
        // Recompute independently to keep local X out of the transformed Z.
        const q=[[-road.width/2,-road.length/2],[-road.width/2,road.length/2],[road.width/2,road.length/2],[road.width/2,-road.length/2]].map(([dx,dz])=>{const x=road.x+dx*c+dz*s,z=road.z+dz*c-dx*s;return[x,Math.max(0,height(x,z,mission))+.85,z];});for(const i of[0,1,2,0,2,3])positions.push(...q[i]);
      }
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();this._world.add(new THREE.Mesh(geometry,worldMaterial('#626f6e')));
    }
    if(mission.theater)for(let i=0;i<THEATER_VISUAL_BUDGET.groundTracers;i++){const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,1)]),line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#ffcf8a',transparent:true,opacity:.8}));line.visible=false;this._world.add(line);this._theaterTracers.push(line);}
  }

  _updateTheaterCombat(sim){
    if(!this._theaterTracers)this._theaterTracers=[];
    if(!this._bossModels)this._bossModels=new Map();
    let tracerIndex=0;
    for(const unit of sim.targets||[]){const shot=unit.lastShot;if(!shot||sim.time-shot.at>.24||tracerIndex>=this._theaterTracers.length)continue;const line=this._theaterTracers[tracerIndex++],a=shot.from,b=shot.to;if(!a||!b)continue;line.position.set(a.x,a.y+3,a.z);scratchD.set(b.x-a.x,b.y-a.y,b.z-a.z);line.quaternion.setFromUnitVectors(axisZ,scratchD.clone().normalize());line.scale.set(1,1,scratchD.length());line.material.color.set(unit.friendly?'#b0e3d2':'#f7b16e');line.visible=true;}
    for(let i=tracerIndex;i<this._theaterTracers.length;i++)this._theaterTracers[i].visible=false;
    const seen=new Set();
    for(const boss of (sim.bosses||[]).slice(0,THEATER_VISUAL_BUDGET.bosses)){
      seen.add(boss.id);let model=this._bossModels.get(boss.id);
      if(!model){const group=new THREE.Group(),hull=this._makeDescriptorGroup(bossHullParts(boss));group.add(hull);model={group,hull,components:new Map()};this._bossModels.set(boss.id,model);this.actorsRoot.add(group);}
      setAircraftPose(model.hull,boss);model.group.visible=!['escaped','destroyed'].includes(boss.phase);
      for(const c of boss.components||[]){let piece=model.components.get(c.id);if(!piece){piece=this._makeDescriptorGroup(bossComponentParts(c));model.components.set(c.id,piece);model.group.add(piece);}
        piece.position.set(c.x,c.y,c.z);piece.quaternion.copy(model.hull.quaternion);
        const disabled=c.disabled||c.health<=0;if(piece.userData.disabled!==disabled){piece.userData.disabled=disabled;piece.traverse(o=>{if(o.isMesh){o.material.color.set(disabled?'#303b42':o.material.userData.originalColor);o.material.emissiveIntensity=disabled?0:.45;}});}
      }
    }
    for(const[id,model]of this._bossModels)if(!seen.has(id)){model.group.removeFromParent();this._disposeUnique(model.group);this._bossModels.delete(id);}
  }

  _makeTarget(target){
    if(crisisTargetKey(target)){const parts=crisisTargetParts(target);if(parts.length){const group=this._makeDescriptorGroup(parts);group.userData.crisisKey=crisisTargetKey(target);return group;}}
    if(target.battlefield)return this._makeDescriptorGroup(groundUnitParts(target));
    if(this.mission?.kind==='gunship'||this.mission?.kind==='crew'&&this.mission.crewAircraft==='ac130')return this._makeGunshipTarget(target);
    const group=new THREE.Group(),type=String(target.type||'truck');const olive=worldMaterial('#68755c'),dark=worldMaterial('#374842'),light=worldMaterial('#b5af89');
    if(type==='balloon'){
      const balloon=sphere(group,0,0,0,15,worldMaterial('#b6a883'),2);balloon.scale.set(.8,1.2,2.2);
      box(group,0,-22,0,5,4,5,worldMaterial('#795c43'));
      for(const s of[-1,1]){const wire=box(group,s*2,-14,0,.15,15,.15,dark);wire.rotation.z=s*.1;}
      const fin=box(group,0,0,-26,.8,16,10,light);fin.rotation.x=.4;
    }else if(type==='dropzone'){
      // The broad landing zone is rendered in the terrain layer; its actor is a beacon.
      cylinder(group,0,1,0,2.5,2,light,8);
    }else if(type==='flak'){
      cylinder(group,0,.7,0,4.5,1.4,dark,8);cylinder(group,0,2,0,2,3,olive,8);
      for(const s of[-1,1]){const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.27,.4,8,7),olive);barrel.position.set(s*.65,5,1.5);barrel.rotation.x=.65;group.add(barrel);}
      box(group,0,3,-1,4,2,2,light);
    }else if(type==='sam'){
      box(group,0,2,0,8,3,12,olive);box(group,0,4.1,-1,6,2,7,dark);
      for(const x of[-2,0,2]){const rocket=new THREE.Mesh(new THREE.CylinderGeometry(.38,.5,9,7),light);rocket.position.set(x,7,0);rocket.rotation.x=.7;group.add(rocket);}
      for(const s of[-1,1])box(group,s*4,1.3,0,1.3,2.5,10,dark);
    }else if(type==='depot'||type==='city'||type==='practice'){
      box(group,0,8,0,type==='practice'?16:52,16,type==='practice'?16:42,olive);
      const roof=new THREE.Mesh(new THREE.ConeGeometry(type==='practice'?14:37,12,4),light);roof.rotation.y=Math.PI/4;roof.position.y=21;group.add(roof);
      if(type!=='practice')for(let i=0;i<3;i++)cylinder(group,34,7,(i-1)*14,6,14,worldMaterial('#8b9281'));
      else{const aim=new THREE.Mesh(new THREE.RingGeometry(3,6,20),basic('#e6c391',{side:THREE.DoubleSide}));aim.position.set(0,9,-8.1);group.add(aim);}
    }else if(/ship|boat/.test(type)){
      box(group,0,1.5,0,18,7,68,dark);box(group,0,7,0,12,7,29,olive);box(group,0,14,-6,5,10,8,light);
    }else{
      box(group,0,2,0,5.8,3.2,11,olive);box(group,0,4.1,3.4,5.5,3,3.7,light);box(group,0,4.1,-2,5.2,2.7,6.0,worldMaterial('#8c8d6e'));
      for(const s of[-1,1])for(const z of[-3.2,3.2]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,.8,8),dark);wheel.rotation.z=Math.PI/2;wheel.position.set(s*3,1.2,z);group.add(wheel);}
    }
    return group;
  }

  _buildGunshipSite(mission){
    const group=new THREE.Group();group.name='gunship-service-roads';const road=worldMaterial(GUNSHIP_SITE_COLORS.road);
    const positions=[];
    for(const tile of GUNSHIP_ROAD_TILES){
      const c=Math.cos(tile.heading),s=Math.sin(tile.heading),points=[[-tile.width/2,-tile.depth/2],[-tile.width/2,tile.depth/2],[tile.width/2,tile.depth/2],[tile.width/2,-tile.depth/2]].map(([xx,zz])=>{
        const x=tile.x+xx*c+zz*s,z=tile.z+zz*c-xx*s;return[x,height(x,z,mission)+.6,z];
      });
      for(const index of[0,1,2,0,2,3])positions.push(...points[index]);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry,road));this._world.add(group);
  }

  _makeGunshipTarget(target){
    const group=new THREE.Group();group.name='gunship-target-'+target.id;const materials=new Map();
    const mat=key=>{if(!materials.has(key))materials.set(key,key==='lamp'||key==='red'?basic(GUNSHIP_SITE_COLORS[key]):worldMaterial(GUNSHIP_SITE_COLORS[key],{emissive:GUNSHIP_SITE_COLORS[key],emissiveIntensity:.13}));return materials.get(key);};
    const pool=basic(GUNSHIP_SITE_COLORS.pool,{transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
    for(const part of gunshipTargetParts(target)){
      const [x,y,z]=part.position||[0,0,0];
      if(part.kind==='box')box(group,x,y,z,...part.size,mat(part.color));
      else if(part.kind==='cylinder')cylinder(group,x,y,z,part.radius,part.height,mat(part.color),12);
      else if(part.kind==='beam'){
        const a=new THREE.Vector3(...part.from),b=new THREE.Vector3(...part.to),d=b.clone().sub(a),object=box(group,0,0,0,part.width,d.length(),part.width,mat(part.color));object.position.copy(a.add(b).multiplyScalar(.5));object.quaternion.setFromUnitVectors(axisY,d.normalize());
      }else if(part.kind==='dish'){
        const dish=new THREE.Mesh(new THREE.SphereGeometry(part.radius,16,8,0,TAU,0,Math.PI/2),mat(part.color));dish.position.set(x,y,z);dish.scale.y=.32;group.add(dish);
        cylinder(group,x,y+2,z,.4,8,mat('dark'),8);
      }else if(part.kind==='beacon')sphere(group,x,y,z,part.radius,mat(part.color),0);
      else if(part.kind==='lamp'){
        cylinder(group,x,y/2,z,.45,y,mat('dark'),6);box(group,x,y,z,3.8,1.6,2.5,mat('lamp'));
        const lightPool=new THREE.Mesh(new THREE.CircleGeometry(part.radius,24),pool);lightPool.rotation.x=-Math.PI/2;lightPool.position.set(x,.56,z);group.add(lightPool);
      }
    }
    batchAircraft(group);return group;
  }

  _updateEntities(sim,dt,remotePlayers){
    const seen=new Set();
    for(const enemy of sim.enemies||[]){
      const id=String(enemy.id);seen.add(id);let actor=this._actors.get(id);
      if(!actor){
        const special=/^he111/.test(id)?'he111':/^bf109/.test(id)?'bf109':/^mig-/.test(id)?'mig21':null;
        actor=makeAircraft(special||enemy.aircraft||(/bomber/.test(enemy.type)?'b17':this._targetProfile),enemy.friendly?'ally':'enemy');this._actors.set(id,actor);this.actorsRoot.add(actor);
      }
      actor.visible=enemy.alive!==false&&number(enemy.health,1)>0&&enemy.active!==false;
      if(actor.visible){setAircraftPose(actor,enemy);animateAircraft(actor,{...enemy,gear:false},dt,this.time);}
    }
    for(const[id,actor]of this._actors)if(!seen.has(id)){actor.removeFromParent();this._actors.delete(id);}
    const targetSeen=new Set();
    for(const target of sim.targets||[]){
      if(target.bossId||target.battlefield&&['carrier','base'].includes(target.role))continue;
      const id=String(target.id);targetSeen.add(id);let model=this._targets.get(id);
      const crisisKey=crisisTargetKey(target);
      if(model&&crisisKey&&model.userData.crisisKey!==crisisKey){model.removeFromParent();this._disposeUnique(model);this._targets.delete(id);model=null;}
      if(!model){model=this._makeTarget(target);this._targets.set(id,model);this.actorsRoot.add(model);}
      const destroyed=target.alive===false||number(target.health,1)<=0;
      model.visible=target.active!==false&&(!destroyed||target.battlefield||crisisKey&&!target.crisisMissile);
      const disabled=destroyed||!!target.hazardDisabled;
      if((target.battlefield||crisisKey)&&model.userData.destroyed!==disabled){model.userData.destroyed=disabled;model.traverse(o=>{if(o.isMesh&&o.material){o.material.color.set(disabled?'#30383a':o.material.userData.originalColor||'#7d8b8a');o.material.emissiveIntensity=disabled?0:o.material.emissive?.getHex()? .65:0;}});}
      for(const dish of model.userData.rotating||[])dish.rotation.y=this.time*.8;
      const yy=number(target.y,height(target.x,target.z,this.mission));
      if(target.crisisMissile)setAircraftPose(model,crisisMissilePose(target));
      else{model.position.set(number(target.x),yy,number(target.z));model.rotation.y=number(target.heading);}
      if(target.type==='balloon')model.position.y+=Math.sin(this.time*.4+number(target.x))*.8;
    }
    for(const[id,model]of this._targets)if(!targetSeen.has(id)){model.removeFromParent();this._disposeUnique(model);this._targets.delete(id);}
    const remoteSeen=new Set();
    for(const remote of remotePlayers||[]){
      const pose=remote.pose||remote.player||remote,id=String(remote.id||pose.id);if(!Number.isFinite(pose.x))continue;remoteSeen.add(id);
      const profile=pose.aircraft||remote.aircraft||this.aircraft,kind=aircraftKind(profile);
      const state=sim.participants?.get(id),hostile=arePilotsHostile(sim.multiplayer?.mode||this.mission.arenaConfig?.mode||this.mission.kind,sim.localParticipant?.team||sim.player?.team,remote.team||pose.team||state?.team);
      let model=this._remote.get(id);
      if(model&&(model.userData.kind!==kind||model.userData.remoteHostile!==hostile)){model.removeFromParent();this._remote.delete(id);model=null;}
      if(!model){model=makeAircraft(profile,hostile?'enemy':'ally');model.userData.remoteHostile=hostile;this._remote.set(id,model);this.actorsRoot.add(model);}
      model.visible=number(pose.health,100)>0&&pose.alive!==false&&id!==this._focusId&&!isOutsideAircraft(pose)&&!isOutsideAircraft(state?.pose);
      if(model.visible){setAircraftPose(model,pose);animateAircraft(model,pose,dt,this.time);}
    }
    for(const[id,model]of this._remote)if(!remoteSeen.has(id)){model.removeFromParent();this._remote.delete(id);}
  }

  _updateCrisisVisuals(sim){
    const views=crisisHazardViews(sim.crisisState);
    this._crisisWarnings??=[];
    // Two preallocated warning volumes survive successive salvos. Their fixed
    // outer boundary is the actual danger radius; the inner ring fills smoothly.
    if(views.length&&!this._crisisWarnings.length&&this.effectsRoot){
      for(let i=0;i<CRISIS_VISUAL_BUDGET.hazards;i++){
        const group=new THREE.Group(),points=[];
        for(let j=0;j<CRISIS_VISUAL_BUDGET.ringSegments;j++){const a=j/CRISIS_VISUAL_BUDGET.ringSegments*TAU;points.push(new THREE.Vector3(Math.cos(a),Math.sin(a),0));}
        const geometry=new THREE.BufferGeometry().setFromPoints(points),material=new THREE.LineBasicMaterial({color:'#f5c66d',transparent:true,opacity:.5,depthWrite:false});
        const circles=[0,1,2].map(axis=>{const ring=new THREE.LineLoop(geometry,material);if(axis===1)ring.rotation.x=Math.PI/2;if(axis===2)ring.rotation.y=Math.PI/2;group.add(ring);return ring;});
        const inner=new THREE.LineLoop(geometry,material);group.add(inner);
        const fillMaterial=basic('#f5c66d',{transparent:true,opacity:.02,depthWrite:false,side:THREE.DoubleSide});
        const fill=new THREE.Mesh(new THREE.SphereGeometry(1,16,8),fillMaterial);group.add(fill);
        const beamGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),beam=new THREE.Line(beamGeometry,new THREE.LineBasicMaterial({color:'#ffe6ab',transparent:true,opacity:.75,depthWrite:false}));group.add(beam);
        group.visible=false;this.effectsRoot.add(group);this._crisisWarnings.push({group,circles,inner,material,fillMaterial,beam});
      }
    }
    for(let i=0;i<this._crisisWarnings.length;i++){
      const warning=this._crisisWarnings[i],view=views[i];warning.group.visible=!!view&&view.alpha>.01;
      if(!view)continue;
      warning.group.position.set(view.x,view.y,view.z);warning.group.scale.setScalar(view.radius);
      warning.group.userData.hazardId=view.id;warning.group.userData.radius=view.radius;
      warning.material.color.set(view.color);warning.material.opacity=view.alpha;
      warning.fillMaterial.color.set(view.color);warning.fillMaterial.opacity=(.012+.023*view.progress)*(view.burst?.6:1);
      warning.inner.scale.setScalar(view.inner);warning.inner.quaternion.copy(this.camera.quaternion);
      const hazard=(sim.crisisState?.hazards||[]).find(h=>h.id===view.id),source=(sim.targets||[]).find(t=>t.id===hazard?.sourceId);
      warning.beam.visible=!!(view.burst&&source);
      if(warning.beam.visible){const a=warning.beam.geometry.attributes.position;a.setXYZ(0,(source.x-view.x)/view.radius,(number(source.y)+142-view.y)/view.radius,(source.z-view.z)/view.radius);a.setXYZ(1,0,0,0);a.needsUpdate=true;warning.beam.geometry.computeBoundingSphere();}
    }
  }

  _buildPools(){
    this._linePositions=new Float32Array(320*6);this._lineColors=new Float32Array(320*6);
    const linesGeometry=new THREE.BufferGeometry();linesGeometry.setAttribute('position',new THREE.BufferAttribute(this._linePositions,3).setUsage(THREE.DynamicDrawUsage));linesGeometry.setAttribute('color',new THREE.BufferAttribute(this._lineColors,3).setUsage(THREE.DynamicDrawUsage));
    this._tracers=new THREE.LineSegments(linesGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthWrite:false}));this._tracers.frustumCulled=false;this.effectsRoot.add(this._tracers);
    this._tips=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),basic('#f8d68a'),160);this._tips.frustumCulled=false;this.effectsRoot.add(this._tips);
    const burstGeometry=new THREE.IcosahedronGeometry(1,1);burstGeometry.setAttribute('effectOpacity',new THREE.InstancedBufferAttribute(new Float32Array(EFFECT_BUDGET.layers),1).setUsage(THREE.DynamicDrawUsage));burstGeometry.setAttribute('effectShade',new THREE.InstancedBufferAttribute(new Float32Array(EFFECT_BUDGET.layers),1).setUsage(THREE.DynamicDrawUsage));
    this._explosions=new THREE.InstancedMesh(burstGeometry,fadingEffectMaterial(),EFFECT_BUDGET.layers);this._explosions.frustumCulled=false;this.effectsRoot.add(this._explosions);
    const ringGeometry=new THREE.RingGeometry(.988,1,48);ringGeometry.setAttribute('effectOpacity',new THREE.InstancedBufferAttribute(new Float32Array(EFFECT_BUDGET.layers),1).setUsage(THREE.DynamicDrawUsage));
    this._shockwaves=new THREE.InstancedMesh(ringGeometry,fadingEffectMaterial(false),EFFECT_BUDGET.layers);this._shockwaves.frustumCulled=false;this.effectsRoot.add(this._shockwaves);
    this._canopies=new THREE.InstancedMesh(new THREE.SphereGeometry(4.1,10,5,0,TAU,0,Math.PI*.56),worldMaterial('#ffffff',{side:THREE.DoubleSide}),80);this._canopies.frustumCulled=false;this.effectsRoot.add(this._canopies);
    this._troopers=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.45,1.5,2,5),worldMaterial('#606c50'),80);this._troopers.frustumCulled=false;this.effectsRoot.add(this._troopers);
    for(const pool of[this._tips,this._explosions,this._shockwaves,this._canopies,this._troopers])pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for(const pool of[this._tips,this._explosions,this._shockwaves]){pool.setColorAt(0,tempColor.set('#ffffff'));pool.instanceColor.setUsage(THREE.DynamicDrawUsage);}
    this._effectSort=[];this._damageSmoke=new DamageSmokeTrails();this._damagePuffs=[];
    this._blastLights=Array.from({length:2},()=>{const light=new THREE.PointLight('#ffc278',0,600,2);this.effectsRoot.add(light);return light;});
    this._tips.count=this._explosions.count=this._shockwaves.count=this._canopies.count=this._troopers.count=0;linesGeometry.setDrawRange(0,0);
  }

  _updatePools(sim,options={}){
    let lineCount=0,tips=0;const writeLine=(ax,ay,az,bx,by,bz,r1,g1,b1,r2,g2,b2)=>{
      if(lineCount>=320)return;const o=lineCount*6,p=this._linePositions,c=this._lineColors;
      p[o]=ax;p[o+1]=ay;p[o+2]=az;p[o+3]=bx;p[o+4]=by;p[o+5]=bz;
      c[o]=r1;c[o+1]=g1;c[o+2]=b1;c[o+3]=r2;c[o+4]=g2;c[o+5]=b2;lineCount++;
    };
    for(const p of sim.projectiles||[]){
      if(p.life<=0||tips>=160)continue;const missile=p.type==='missile',bomb=p.type==='bomb',shell=p.type==='shell',heavy=shell&&p.seat==='105mm',medium=shell&&p.seat==='40mm',tail=missile?.18:bomb?.025:heavy?.12:medium?.07:.035;
      if(!bomb)writeLine(p.x,p.y,p.z,p.x-number(p.vx)*tail,p.y-number(p.vy)*tail,p.z-number(p.vz)*tail,1,missile?.78:.9,missile?.42:.55,missile?.65:.6,missile?.75:.36,missile?.75:.12);
      tempObject.position.set(p.x,p.y,p.z);const r=bomb?(p.payload&&p.payload!=='conventional'?1.7:1.0):missile?1.2:heavy?1.1:medium?.65:.3;tempObject.scale.set(r,r,r);tempObject.rotation.set(0,0,0);tempObject.updateMatrix();this._tips.setMatrixAt(tips,tempObject.matrix);this._tips.setColorAt(tips,tempColor.set(bomb?'#525a51':missile||heavy?'#ffd58a':'#fff1bc'));tips++;
    }
    let missileTrails=0;for(const target of sim.targets||[]){const trail=crisisMissileTrail(target);if(!trail)continue;if(missileTrails++>=CRISIS_VISUAL_BUDGET.missileTrails)break;const a=trail.from,b=trail.to;tempColor.set(trail.color);writeLine(a.x,a.y,a.z,b.x,b.y,b.z,tempColor.r,tempColor.g,tempColor.b,tempColor.r*.45,tempColor.g*.45,tempColor.b*.45);}
    // Sort the derived layers, never simulation effects. Every transparent
    // instance receives its own fading opacity, including the last smoke puff.
    const puffs=this._damageSmoke.sample(sim,{time:this.time,remotePlayers:options.remotePlayers,reducedMotion:this.settings.reducedMotion},this._damagePuffs);
    const sorted=sampleCombatEffects([...(sim.effects||[]),...puffs],{reducedMotion:this.settings.reducedMotion,wind:this.mission?.weather?.wind,capacity:this.settings.quality==='low'?288:EFFECT_BUDGET.layers},this._effectSort);
    // Two unshadowed lights give nearby metal and terrain the same short blast
    // flash. Fixed light count avoids shader recompilation during combat.
    const flashes=(sim.effects||[]).filter(e=>e.type==='nuclear'?number(e.age)<3.8:(e.type==='explosion'||e.type==='impact')&&number(e.age)<.55).sort((a,b)=>{const strength=e=>number(e.radius,20)**2/(this.camera.position.distanceToSquared(e)+100);return strength(b)-strength(a);});
    for(let i=0;i<this._blastLights.length;i++){
      const light=this._blastLights[i],e=flashes[i];if(!e){light.intensity=0;continue;}
      const nuclear=e.type==='nuclear',r=clamp(number(e.radius,20),5,nuclear?12000:180),age=number(e.age);
      const fade=nuclear?Math.exp(-age*1.6)*.8+Math.pow(clamp(1-age/3.8,0,1),2)*.12:Math.pow(clamp(1-age/.55,0,1),1.7);
      light.position.set(e.x,e.y+(nuclear?r*.05:0),e.z);light.color.set(nuclear&&age<.3?'#fff5db':'#ffc278');
      light.distance=r*(nuclear?2.5:7);light.intensity=r*r*(nuclear?1.1:6)*fade*(this.settings.reducedMotion?.18:1)*(nuclear?clamp(number(this.settings.nuclearFlashIntensity,70),0,100)/100:1);
    }
    scratchV.set(0,0,-1).applyQuaternion(this.camera.quaternion);sortEffectLayers(sorted,this.camera.position,scratchV);
    let ecount=0,rings=0;
    for(const layer of sorted){
      const ring=layer.kind==='ring'||layer.kind==='wave'||layer.kind==='ground-ring',pool=ring?this._shockwaves:this._explosions,index=ring?rings++:ecount++,r=layer.radius;
      tempObject.position.set(layer.x,layer.y,layer.z);tempObject.scale.set(r,r*layer.stretch,r);tempObject.quaternion.copy(this.camera.quaternion);
      if(layer.kind==='ground-ring')tempObject.rotation.set(-Math.PI/2,0,0);else if(!ring)tempObject.rotateZ(layer.angle);
      tempObject.updateMatrix();pool.setMatrixAt(index,tempObject.matrix);pool.setColorAt(index,tempColor.set(layer.color));pool.geometry.attributes.effectOpacity.setX(index,effectViewAlpha(layer,this.camera.position));if(!ring)pool.geometry.attributes.effectShade.setX(index,layer.kind==='cloud'?1:layer.kind==='dust'?.6:0);
    }
    let troopCount=0;
    for(const p of sim.paratroopers||[]){
      if(troopCount>=80||p.life<=0||p.landed)continue;
      tempObject.position.set(p.x,p.y+4.1,p.z);tempObject.scale.set(1,1,1);tempObject.rotation.set(.03*Math.sin(this.time+p.x),.1*Math.sin(this.time*.4+p.z),.03*Math.cos(this.time+p.z));tempObject.updateMatrix();this._canopies.setMatrixAt(troopCount,tempObject.matrix);
      this._canopies.setColorAt(troopCount,tempColor.set(p.pilotId!=null?'#f1aa64':'#e3dec3'));
      tempObject.position.set(p.x,p.y,p.z);tempObject.rotation.set(0,0,0);tempObject.updateMatrix();this._troopers.setMatrixAt(troopCount,tempObject.matrix);
      for(const s of[-1,1])writeLine(p.x+s*.4,p.y+.5,p.z,p.x+s*3.6,p.y+4,p.z,.65,.67,.55,.65,.67,.55);troopCount++;
    }
    this._tips.count=tips;this._explosions.count=ecount;this._shockwaves.count=rings;this._canopies.count=troopCount;this._troopers.count=troopCount;
    for(const m of[this._tips,this._explosions,this._shockwaves,this._canopies,this._troopers])if(m.count){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;if(m.geometry.attributes.effectOpacity)m.geometry.attributes.effectOpacity.needsUpdate=true;if(m.geometry.attributes.effectShade)m.geometry.attributes.effectShade.needsUpdate=true;}
    this._tracers.geometry.setDrawRange(0,lineCount*2);
    if(lineCount){this._tracers.geometry.attributes.position.needsUpdate=true;this._tracers.geometry.attributes.color.needsUpdate=true;}
  }

  _buildCockpit(profile=this.aircraft){
    const visible=this._cockpit?.visible||false;
    if(this._cockpit){this._cockpit.removeFromParent();this._disposeUnique(this._cockpit);}
    this._cockpit=makeCockpit(profile||'avro504',this.width,this.height);this._cockpit.visible=visible;this.camera.add(this._cockpit);
    this._needles=this._cockpit.userData.needles.map(item=>item.object);fitCockpit(this._cockpit,this.camera);
  }

  _buildGunshipStation(seat='25mm'){
    const visible=this._gunshipStation?.visible||false;
    if(this._gunshipStation){this._gunshipStation.removeFromParent();this._disposeUnique(this._gunshipStation);}
    this._gunshipStation=makeGunshipStation(seat,this.width,this.height);this._gunshipStation.visible=visible;
    this.camera.add(this._gunshipStation);fitGunshipStation(this._gunshipStation,this.camera);
  }

  _focusPlayer(p,options){
    const focusId=options.playerId==null?null:String(options.playerId),profile=p.aircraft||this.aircraft;
    if(focusId!==this._focusId){this._cameraInitialized=false;this._focusId=focusId;}
    if(!profile)return;
    const normalized=typeof profile==='string'?{id:profile}:profile,key=JSON.stringify([aircraftKind(normalized),normalized.color]);
    if(this._focusAircraftKey!==undefined&&key!==this._focusAircraftKey){
      this._plane.removeFromParent();this.aircraft=normalized;this._plane=makeAircraft(normalized);this.actorsRoot.add(this._plane);this._buildCockpit(normalized);this._cameraInitialized=false;
      this._visualGearOffset=p.onGround?number(this._plane.userData.groundOffset,1.3):0;
    }
    this._focusAircraftKey=key;
  }

  _updateCamera(p,dt,options){
    const outside=isOutsideAircraft(p),mode=outside?'parachute':options.camera||'chase';
    const cockpit=mode==='cockpit',gunner=mode==='gunner',firstPerson=cockpit||gunner;
    this._cockpit.visible=cockpit;this._plane.visible=!firstPerson&&!outside&&number(p.health,100)>0&&p.alive!==false&&!p.crashed;
    if(this._gunshipStation)this._gunshipStation.visible=gunner;
    const groundOffset=number(this._visualGearOffset),reset=!this._cameraInitialized||this._cameraMode!==mode;
    let fov=clamp(number(this.settings.fov,this.width<this.height?67:59),45,90),view;
    if(gunner){
      const aim=options.gunner||{};
      view=gunshipStationPose(p,aim.seat,aim,groundOffset);
      if(this._gunshipStation?.userData.layout.seat!==view.station.id)this._buildGunshipStation(view.station.id);
      this._gunshipStation.visible=true;fov=view.fov;
    }else if(cockpit){
      view=cockpitView(p,options,groundOffset);
    }else if(outside){
      view=parachuteView(p,{...options,reducedMotion:this.settings.reducedMotion},this.width<this.height,this._parachuteOrbit??={},dt,reset);
    }else{
      view=chaseView(p,{lookX:options.lookX,lookY:options.lookY,chaseZoom:options.chaseZoom,
        aircraft:this._plane.userData.kind||p.aircraft,width:this.width,height:this.height,mission:this.mission,
        fov,groundOffset,dt,reset,reducedMotion:this.settings.reducedMotion,cinematic:mode==='cinematic'},this._chaseOrbit??={});
    }
    this._setProjection(fov);
    this._cameraTarget??=new THREE.Vector3();
    this.camera.position.set(view.position.x,view.position.y,view.position.z);
    this._cameraTarget.set(view.target.x,view.target.y,view.target.z);
    if(outside)this.camera.position.y=Math.max(surfaceHeight(this.camera.position.x,this.camera.position.z,this.mission)+3.4,this.camera.position.y);
    if(view.up)this.camera.up.set(view.up.x,view.up.y,view.up.z);else this.camera.up.set(0,1,0);
    this.camera.lookAt(this._cameraTarget);applyCombatCameraKick(this.camera,options.combatKick,this.settings.reducedMotion);this._cameraInitialized=true;this._cameraMode=mode;
    if(cockpit)updateCockpit(this._cockpit,p,this.time);
  }

  _updateWeather(p,dt){
    this.sky.position.copy(this.camera.position);
    let visibility=1;const base=this._cloudBase,top=this._cloudTop;
    if(p.y>base-55&&p.y<top+55){const inside=Math.min(clamp((p.y-base+55)/130,0,1),clamp((top+55-p.y)/130,0,1));visibility=1-inside*.92;}
    this.scene.fog.far=lerp(750,this._fogFar,visibility)*(p.y>3500?Math.min(2.1,1+(p.y-3500)/10000):1);this.scene.fog.near=Math.min(this._fogNear,this.scene.fog.far*.08);
    if(this.waterMaterial){this.waterMaterial.uniforms.time.value=this.time;this.waterMaterial.uniforms.fogColor.value.copy(this.scene.fog.color);this.waterMaterial.uniforms.fogNear.value=this.scene.fog.near;this.waterMaterial.uniforms.fogFar.value=this.scene.fog.far;}
    if(this._clouds){const wind=this.mission.weather?.wind;const wx=typeof wind==='number'?wind:number(wind?.x,4),wz=typeof wind==='number'?0:number(wind?.z,0);this._clouds.position.set(Math.sin(this.time*.0003)*wx*1800,0,Math.sin(this.time*.0003)*wz*1800);}
    for(const item of this._sceneryAnimations){
      if(item.type==='airfield-windsock')this._updateWindsock(item);
      else if(item.type==='wake'){item.object.material.opacity=.19+Math.sin(this.time*1.3+item.offset)*.035;item.object.scale.z=1+Math.sin(this.time*.6+item.offset)*.045;}
    }
  }

  render(sim,dt=1/60,options={}){
    if(this.contextLost||!sim?.player||!this._plane)return;
    dt=clamp(number(dt,1/60),0,.1);this.time+=dt;
    const p=options.player||sim.player;this._focusPlayer(p,options);
    if(!isOutsideAircraft(p)){setAircraftPose(this._plane,p);this._visualGearOffset=lerp(number(this._visualGearOffset),p.onGround?number(this._plane.userData.groundOffset,1.3):0,1-Math.exp(-dt*8));this._plane.position.y-=this._visualGearOffset;animateAircraft(this._plane,p,dt,this.time);}
    this._updateTerrain(p);this._updateGroundReadability(p);this._updateEntities(sim,dt,options.remotePlayers||[]);this._updateTheaterCombat(sim);this._updateCamera(p,dt,options);this._updateCrisisVisuals(sim);this._updatePools(sim,options);this._updateWeather(p,dt);this._updateApproach(sim);
    if(this._gunshipStation?.visible)updateGunshipStation(this._gunshipStation,sim.crew,this.time);
    const active=number(sim.waypointIndex);const guidance=this.settings.guidance||this.settings.assist;
    for(const wp of this._rings){
      const delta=wp.index-active;wp.group.visible=guidance!=='expert'&&guidance!=='minimal'&&this.settings.gates!==false&&delta>=0&&delta<(guidance==='standard'?1:3);
      wp.ring.material.opacity=delta===0?.8:.2;wp.ring.material.color.set(delta===0?'#e2ad60':'#d0dbbe');
      wp.label.visible=delta===0;const distance=this.camera.position.distanceTo(wp.group.position);const scale=clamp(distance*.13,170,520);wp.label.scale.set(scale,scale*.156,1);
    }
    this._adjustAutoResolution(options.frameSeconds);
    this.renderer.render(this.scene,this.camera);
    this.stats.fps=lerp(this.stats.fps,dt>0?1/dt:60,.025);this.stats.drawCalls=this.renderer.info.render.calls;this.stats.triangles=this.renderer.info.render.triangles;
  }

  renderMenu(time=0,aircraft={id:'avro504'},options={}){
    const profile=typeof aircraft==='string'?{id:aircraft}:aircraft;const key=JSON.stringify([profile?.id,profile?.model,profile?.color]);
    if(this._mode!=='menu'||this._menuAircraftKey!==key){
      const menu={id:'skyward-menu',biome:'countryside',aircraft:profile.id||'avro504',weather:{wind:4,cloudBase:980,cloudTop:1400,timeOfDay:'sunset',fog:.08},runways:[{x:-1700,z:3600,y:12,length:1100,width:44,heading:.45,label:'THE BEGINNING'}],waypoints:[],targets:[],start:{x:0,y:420,z:0}};
      this.loadMission(menu,profile);this._mode='menu';this._menuAircraftKey=key;this._setAtmosphere(menu,true);this._cockpit.visible=false;
    }
    const seconds=number(time);const dt=clamp(seconds-number(this._lastMenuTime,seconds-1/60),.001,.06);this._lastMenuTime=seconds;this.time=seconds;
    const motion=this.settings.reducedMotion?0:1;const p={x:70*Math.sin(seconds*.012)*motion,y:440+Math.sin(seconds*.31)*1.5*motion,z:Math.sin(seconds*.008)*1600*motion,heading:-.32,pitch:.025+Math.sin(seconds*.22)*.01*motion,roll:.04+Math.sin(seconds*.27)*.025*motion,throttle:.62,engine:true,gear:true};
    if(this._plane.userData.kind!=='avro504'&&this._plane.userData.kind!=='camel')p.gear=false;
    setAircraftPose(this._plane,p);animateAircraft(this._plane,p,dt,seconds);this._plane.visible=true;
    const span=this._plane.userData.span||11;const distance=Math.max(23,span*2.7);const portrait=this.width<this.height;
    this._setProjection(portrait?53:46);
    const framing=frameMenuAircraft({width:this.width,height:this.height,frame:options?.frame,aircraft:profile,pose:p,fov:this.camera.fov});
    this.camera.up.set(0,1,0);
    if(framing){this.camera.position.set(...framing.position);this.camera.lookAt(...framing.target);}
    else{
      this.camera.position.set(p.x+distance*.68,p.y+distance*.23,p.z+distance*.72);
      const right=scratchV.set(.72,0,-.68).normalize(),shift=portrait?0:span*.76;
      this.camera.lookAt(p.x-right.x*shift,p.y+(portrait?-span*.48:span*.05),p.z-right.z*shift);
    }
    this.sky.position.copy(this.camera.position);
    this.scene.fog.near=1200;this.scene.fog.far=19000;
    if(this.waterMaterial){this.waterMaterial.uniforms.time.value=seconds;this.waterMaterial.uniforms.fogNear.value=this.scene.fog.near;this.waterMaterial.uniforms.fogFar.value=this.scene.fog.far;}
    if(this._clouds)this._clouds.position.x=Math.sin(seconds*.002)*100;
    this._tips.count=this._explosions.count=this._canopies.count=this._troopers.count=0;this._tracers.geometry.setDrawRange(0,0);
    if(!this.contextLost)this.renderer.render(this.scene,this.camera);
  }

  project(x,y,z){
    this.camera.updateMatrixWorld();scratchV.set(x,y,z).project(this.camera);
    return{x:(scratchV.x*.5+.5)*this.width,y:(-.5*scratchV.y+.5)*this.height,visible:scratchV.z>-1&&scratchV.z<1&&Math.abs(scratchV.x)<1.12&&Math.abs(scratchV.y)<1.12,depth:scratchV.z};
  }

  _disposeUnique(root){const geo=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geo.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});for(const g of geo)g.dispose();for(const m of materials){m.map?.dispose();m.dispose();}}

  dispose(){
    this.canvas.removeEventListener('webglcontextlost',this._lost);this.canvas.removeEventListener('webglcontextrestored',this._restored);
    this._clearWorld();this._disposeUnique(this.effectsRoot);this._disposeUnique(this._cockpit);if(this._gunshipStation)this._disposeUnique(this._gunshipStation);this._disposeUnique(this.sky);this._reflection?.dispose();disposeModelCache();this.renderer.dispose();
  }
}
