import {regionOf} from './theater-regions.mjs';
import {describeTheater,groundUnitParts,bossHullParts,bossComponentParts,wingVertices,THEATER_VISUAL_BUDGET} from './theater-visuals.mjs';
import {crisisTargetParts,crisisTargetKey,crisisMissilePose,crisisMissileTrail,crisisHazardViews,CRISIS_VISUAL_BUDGET} from './crisis-visuals.mjs';
/* Canvas 2D compatibility renderer. All flight geometry is projected in 3D;
 * gameplay and collision remain the same simulation as the WebGL renderer. */
import * as THREE from './vendor/three.module.js';
import {terrainHeight,surfaceHeight,lineOfSight,carrierIslandParts,carrierLaunchLane} from './terrain.mjs';
import {orientationOf} from './orientation.mjs';
import {cockpitView,chaseView,isOutsideAircraft,parachuteView} from './camera-pose.mjs';
import {makeSoftwareCockpit,drawSoftwareCockpit} from './cockpit-models.mjs';
import {gunshipStationPose} from './gunship.mjs';
import {makeSoftwareGunshipStation,drawSoftwareGunshipStation} from './gunship-views.mjs';
import {GUNSHIP_SITE_COLORS,GUNSHIP_ROAD_TILES,gunshipTargetParts} from './gunship-scenery.mjs';
import {buildSceneTerrain,terrainMeshSettings,colorSoftwareTerrain,groundDetails,aircraftGroundShadow,sceneryClearance} from './terrain-visuals.mjs';
import {TerrainStream} from './terrain-stream.mjs';
import {PixelBudget,renderPixelRatio} from './pixel-budget.mjs';
import {atmosphereFor} from './atmosphere.mjs';
import { arePilotsHostile } from './arena.mjs';
import {sampleCombatEffects,DamageSmokeTrails,effectViewAlpha} from './combat-visuals.mjs';
import {nuclearCloudState} from './nuclear-aftermath.mjs';
import {applyCombatCameraKick} from './combat-camera.mjs';
import {SoftwareAircraftRasterizer} from './software-aircraft.mjs';
import {buildAircraftSilhouette} from './aircraft-silhouettes.mjs';
import { makeAircraft, animateAircraft, setAircraftPose, aircraftKind } from './models.mjs';
import {frameMenuAircraft} from './menu-framing.mjs';
import {isPassengerAirport} from './airfield-layout.mjs';
import {describeAirfield,AIRFIELD_COLORS,airfieldSurfaceColor,airfieldPoint,roofTriangles,windsockSegments,landingApproach} from './airfield-scenery.mjs';

const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const n=(v,f=0)=>Number.isFinite(v)?v:f;
const mix=(a,b,t)=>a+(b-a)*t;
const V=new THREE.Vector3(),Q=new THREE.Quaternion(),M=new THREE.Matrix4(),MV=new THREE.Matrix4(),S=new THREE.Vector3(1,1,1);
const descriptorBody=new THREE.Matrix4(),descriptorLocal=new THREE.Matrix4(),descriptorWorld=new THREE.Matrix4(),descriptorQ=new THREE.Quaternion(),descriptorE=new THREE.Euler();
const materials=new WeakMap(),vertexBuffers=new WeakMap(),simpleCache=new Map(),colorCache=new Map();
const SOFTWARE_PIXELS={low:450000,medium:800000,high:1450000};
const AUTO_PIXELS=[230000,340000,490000,650000,800000];
const skyStars=Array.from({length:180},(_,i)=>{
  const azimuth=((i*173.17)%997)/997*TAU,y=.04+((i*113.43)%641)/641*.94,horizontal=Math.sqrt(1-y*y);
  return {x:Math.sin(azimuth)*horizontal,y,z:Math.cos(azimuth)*horizontal,alpha:.25+(i%4)*.15,size:i%7===0?2:1};
});
function rgb(value){if(!colorCache.has(value)){const c=new THREE.Color(value);c.convertLinearToSRGB();colorCache.set(value,[c.r*255,c.g*255,c.b*255]);}return colorCache.get(value);}
function hash(value){let s=2166136261;for(const c of String(value))s=Math.imul(s^c.charCodeAt(0),16777619);return s>>>0;}
function random(seed){let a=seed;return()=>{a+=0x6d2b79f5;let t=Math.imul(a^a>>>15,a|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function height(x,z,mission){return n(terrainHeight(x,z,mission),-8);}

// A distant aircraft is a silhouette made from closed 3D solids and wing faces.
function simpleModel(profile){
  const kind=aircraftKind(profile);if(simpleCache.has(kind))return simpleCache.get(kind);
  const silhouette=buildAircraftSilhouette(kind);
  if(silhouette){simpleCache.set(kind,silhouette);return silhouette;}
  const jet=/f4|f15|f16|f22|mig|harrier|a10/.test(kind),heavy=/b17|c47|he111|ac130/.test(kind),gunship=kind==='ac130',stealth=kind==='b2';
  const half=stealth?8:gunship?14.9:heavy?11:jet?8:4.2,span=stealth?26:gunship?20.2:heavy?15:jet?6.5:5.4;
  const triangles=[],add=(a,b,c,shade=1)=>triangles.push({p:[...a,...b,...c],shade});
  const quad=(a,b,c,d,shade=1)=>{add(a,b,c,shade);add(a,c,d,shade);};
  if(stealth){
    const p=[[0,.2,8],[-26,0,-4],[-19,0,-6],[-14,0,-4],[-9,0,-6],[-4,0,-4],[0,0,-6],[4,0,-4],[9,0,-6],[14,0,-4],[19,0,-6],[26,0,-4]];
    for(let i=1;i<p.length-1;i++)add(p[0],p[i],p[i+1]);
    add([-3,0,2],[0,1.2,6],[3,0,2],1.18);simpleCache.set(kind,triangles);return triangles;
  }
  const w=heavy?1.2:jet?1.1:.65,h=heavy?1.2:.65;
  const nose=[0,0,half],tail=[0,.1,-half],l=[-w,0,0],r=[w,0,0],t=[0,h,0],b=[0,-h,0];
  for(const [a,c,shade]of[[l,t,1],[t,r,1.1],[r,b,.7],[b,l,.7]]){add(nose,a,c,shade);add(tail,c,a,shade);}
  const sweep=jet?2.8:.5,root=heavy?3:1.5;
  const wing=(yy)=>quad([-span,yy,-sweep],[0,yy,-root],[span,yy,-sweep],[0,yy,root]);
  wing(gunship?2:-.2);if(kind==='avro504'||kind==='camel')wing(1.3);
  quad([-span*.32,.2,-half*.82],[0,.2,-half*.65],[span*.32,.2,-half*.82],[0,.2,-half]);
  add([0,.1,-half*.48],[0,heavy?3:2,-half*.79],[0,.1,-half]);
  if(heavy)for(const side of[-1,1]){
    const x=side*4.8;quad([x-.65,-.6,-1],[x+.65,-.6,-1],[x+.65,.6,4],[x-.65,.6,4],.75);
    if(kind==='b17'||gunship){const xx=side*10;quad([xx-.55,-.5,-1.5],[xx+.55,-.5,-1.5],[xx+.55,.5,2.5],[xx-.55,.5,2.5],.75);}
  }
  simpleCache.set(kind,triangles);return triangles;
}

export class SoftwareFlightRenderer{
  constructor(canvas,settings={}){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw new Error('This browser could not create a canvas renderer.');
    this.backend='software';this.settings={...settings};this.camera=new THREE.PerspectiveCamera(60,1,.6,70000);
    this.width=1;this.height=1;this.time=0;this._mode=null;this._plane=null;this._queue=[];this._drawPool=[];this._poolIndex=0;this._clipBuffer=[];this._pointBuffer=[];this._terrainCache=new Map();this._terrainMesh=null;
    this._cameraReady=false;this._cameraTarget=new THREE.Vector3();this._sunDirection=new THREE.Vector3(-.55,.8,.22).normalize();this._sunView=new THREE.Vector3();this._upView=new THREE.Vector3();
    this.stats={fps:60,triangles:0,drawCalls:0,pixelRatio:1,adaptive:false};
    this._pixelBudget=new PixelBudget(AUTO_PIXELS);this.contextLost=false;this.setSettings(settings);
    this._aircraftRaster=new SoftwareAircraftRasterizer();
  }
  setSettings(settings={}){
    const previous=this._quality;
    this.settings={...this.settings,...settings};this._quality=this.settings.quality||'auto';
    if(previous!==this._quality){this._pixelBudget.reset();this._detailAnchor=null;}
    this.resize();
  }
  resize(){
    const r=this.canvas.getBoundingClientRect(),width=Math.max(1,Math.round(r.width||globalThis.innerWidth||1)),height=Math.max(1,Math.round(r.height||globalThis.innerHeight||1));
    const changed=width!==this.width||height!==this.height;
    if(changed)this._pixelBudget.clearSamples();
    const cap=this._quality==='high'?1.4:1,limit=Math.min(n(globalThis.devicePixelRatio,1),cap);
    this._nativePixels=width*height*limit*limit;
    const desired=renderPixelRatio(width,height,limit,SOFTWARE_PIXELS[this._quality]??this._pixelBudget.maxPixels);
    const backingWidth=Math.max(1,Math.floor(width*desired+1e-7)),backingHeight=Math.max(1,Math.floor(height*desired+1e-7));
    // Assigning either dimension clears the canvas and resets the entire 2D
    // context, even when its value is unchanged (for example a key remap).
    if(this.canvas.width!==backingWidth)this.canvas.width=backingWidth;
    if(this.canvas.height!==backingHeight)this.canvas.height=backingHeight;
    this.width=width;this.height=height;this.pixelRatio=desired;this._scaleX=backingWidth/width;this._scaleY=backingHeight/height;
    this.ctx.setTransform(this._scaleX,0,0,this._scaleY,0,0);
    if(changed&&this.aircraft)this._cockpitPanel=makeSoftwareCockpit(this.aircraft,width,height);
    if(changed&&this._gunshipPanel)this._gunshipPanel=makeSoftwareGunshipStation(this._gunshipPanel.layout.seat,width,height);
    if(changed){this.camera.aspect=width/height;this.camera.fov=width<height?67:59;this.camera.updateProjectionMatrix();}
    this.stats.pixelRatio=this.pixelRatio;
    this.stats.adaptive=this._quality==='auto'&&this.pixelRatio<renderPixelRatio(width,height,limit,AUTO_PIXELS.at(-1));
  }
  _adjustResolution(frameSeconds){
    if(this._quality!=='auto')return;
    if(!Number.isFinite(frameSeconds)){this._pixelBudget.clearSamples();return;}
    if(this._pixelBudget.observe(frameSeconds,this._nativePixels))this.resize();
  }
  loadMission(mission,aircraft){
    this._pixelBudget.clearSamples();
    this._terrainStream?.dispose();this._terrainStream=new TerrainStream();
    this.mission=mission;this.aircraft=typeof aircraft==='string'?{id:aircraft}:aircraft||{id:mission.aircraft};this._mode='flight';this._plane=makeAircraft(this.aircraft);this._planeMeta=this._plane.userData;
    this._cameraReady=false;this._terrainCache.clear();this._terrainMesh=null;this._groundOffset=mission.start?.airborne===false?n(this._planeMeta.groundOffset,1.3):0;this.camera.fov=this.width<this.height?67:59;this.camera.updateProjectionMatrix();
    this._theater=describeTheater(mission,(x,z)=>this._height(x,z));this._theaterUnitParts=new Map();this._theaterBossParts=new Map();this._theaterOcclusion=new Map();this._theaterEye=null;this._crisisParts=new Map();
    this._damageSmoke=new DamageSmokeTrails();this._damagePuffs=[];this._airfields=new Map((mission.runways||[]).map(r=>[r,describeAirfield(r,mission)]));
    this._focusId=null;this._focusAircraftKey=JSON.stringify([aircraftKind(this.aircraft),this.aircraft.color]);this._detailAnchor=null;this._localDetails=[];this._effectLayers=[];
    this._cockpitPanel=makeSoftwareCockpit(this.aircraft,this.width,this.height);
    this._configureAtmosphere(mission);const rand=random(hash(mission.id));this._clouds=[];
    for(let i=0;i<28;i++){const x=(rand()-.5)*27000,z=(rand()-.15)*27000,y=this._cloudBase+rand()*(this._cloudTop-this._cloudBase);for(let k=0;k<3;k++)this._clouds.push({x:x+k*200,y:y+Math.sin(k)*30,z:z+(rand()-.5)*180,r:170+rand()*180});}
    this._scenery=[];
    for(let i=0;i<75;i++){const x=(rand()-.5)*18000,z=(rand()-.15)*21000,y=this._height(x,z);if(y>5&&sceneryClearance(x,z,mission,100))this._scenery.push({x,y,z,size:10+rand()*12,kind:i%7===0?'house':'tree'});}
    this._city=[];if(!mission.arena&&mission.aircraft==='b2'||mission.crisis&&(mission.targets||[]).some(t=>t.type==='city')){const site=mission.targets?.find(t=>t.type==='city')||{x:0,z:15000};for(let i=0;i<65;i++){const x=site.x+(rand()-.5)*1700,z=site.z+(rand()-.5)*1700;this._city.push({x,y:Math.max(0,this._height(x,z)),z,w:25+rand()*75,h:30+rand()*230,d:25+rand()*65});}}
  }
  _configureAtmosphere(mission){
    const palette=atmosphereFor(mission);
    this.palette=palette;this._night=palette.name==='night';this._fogColor=rgb(palette.fog);
    this._sunDirection.set(...palette.direction).normalize();
    const tint=rgb(palette.glow).map(Math.round).join(',');
    this._sunHalo=`rgba(${tint},${this._night?.16:.29})`;this._sunHaloEdge=`rgba(${tint},0)`;
    const fog=n(mission.weather?.fog);this._fogFar=fog>100?clamp(fog,1800,35000):fog>0&&fog<.01?clamp(.55/fog,5000,35000):21000;
    this._cloudBase=n(mission.weather?.cloudBase,850);this._cloudTop=n(mission.weather?.cloudTop,this._cloudBase+450);this._visibilityFar=this._fogFar;
  }
  _height(x,z){const key=x+','+z;if(this._terrainCache.has(key))return this._terrainCache.get(key);const y=height(x,z,this.mission);this._terrainCache.set(key,y);if(this._terrainCache.size>22000)this._terrainCache.delete(this._terrainCache.keys().next().value);return y;}
  _view(){
    this.camera.updateMatrixWorld(true);this._viewElements=this.camera.matrixWorldInverse.elements;this._focal=this.height/(2*Math.tan(this.camera.fov*Math.PI/360));
    this._sunView.copy(this._sunDirection).transformDirection(this.camera.matrixWorldInverse);this._upView.set(0,1,0).transformDirection(this.camera.matrixWorldInverse);
  }
  _toView(x,y,z){const e=this._viewElements;return[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]];}
  _primitive(type){
    let item=this._drawPool[this._poolIndex];if(!item){item={points:[]};this._drawPool[this._poolIndex]=item;}this._poolIndex++;
    item.type=type;item.layer=this._layer||0;item.strata=false;item.groundGradient=false;this._queue.push(item);return item;
  }
  _triangle(a,b,c,base,alpha=1,double=false,unlit=false){this._triangleXYZ(...a,...b,...c,base,alpha,double,unlit);}
  _triangleXYZ(ax,ay,az,bx,by,bz,cx,cy,cz,base,alpha=1,double=false,unlit=false,coverEdges=false){
    const depth=-(az+bz+cz)/3;if(depth>this._visibilityFar*1.1||(az>-.6&&bz>-.6&&cz>-.6))return;
    const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const facing=nx*ax+ny*ay+nz*az;if(!double&&facing>=0)return;
    if(double&&facing>0){nx=-nx;ny=-ny;nz=-nz;}
    const polygon=this._clipBuffer;polygon.length=0;
    if(az<=-.6&&bz<=-.6&&cz<=-.6)polygon.push(ax,ay,az,bx,by,bz,cx,cy,cz);
    else{
      const clip=(px,py,pz,qx,qy,qz)=>{const pin=pz<=-.6,qin=qz<=-.6;if(pin)polygon.push(px,py,pz);if(pin!==qin){const t=(-.6-pz)/(qz-pz);polygon.push(mix(px,qx,t),mix(py,qy,t),-.6);}};
      clip(ax,ay,az,bx,by,bz);clip(bx,by,bz,cx,cy,cz);clip(cx,cy,cz,ax,ay,az);
    }
    if(polygon.length<9)return;
    const points=this._pointBuffer;points.length=0;let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,clippedDepth=0;
    for(let i=0;i<polygon.length;i+=3){const d=-polygon[i+2],x=this.width*.5+polygon[i]*this._focal/d,y=this.height*.5-polygon[i+1]*this._focal/d;points.push(x,y);clippedDepth+=d;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    if(maxX<0||minX>this.width||maxY<0||minY>this.height)return;
    const area=(points[2]-points[0])*(points[5]-points[1])-(points[3]-points[1])*(points[4]-points[0]);if(Math.abs(area)<.035)return;
    // Shading and color strings are only needed for a visible triangle.
    let light=1;
    if(!unlit){
      const len=Math.hypot(nx,ny,nz);if(len<1e-8)return;nx/=len;ny/=len;nz/=len;
      light=(this._night?.7:.65)+Math.max(0,nx*this._sunView.x+ny*this._sunView.y+nz*this._sunView.z)*.38+Math.max(0,nx*this._upView.x+ny*this._upView.y+nz*this._upView.z)*.12;
    }
    const fog=clamp((depth-1200)/Math.max(100,this._visibilityFar-1200),0,.97),f=fog*fog;
    const rr=Math.round(clamp(mix(base[0]*light,this._fogColor[0],f),0,255)),gg=Math.round(clamp(mix(base[1]*light,this._fogColor[1],f),0,255)),bb=Math.round(clamp(mix(base[2]*light,this._fogColor[2],f),0,255));
    const item=this._primitive('triangle');item.points.length=points.length;for(let i=0;i<points.length;i++)item.points[i]=points[i];
    item.depth=clippedDepth/(polygon.length/3);item.fill=`rgb(${rr},${gg},${bb})`;item.red=rr;item.green=gg;item.blue=bb;item.alpha=alpha;item.coverEdges=coverEdges;return item;
  }
  _worldTri(a,b,c,base,alpha=1,double=false,unlit=false,coverEdges=false){
    const e=this._viewElements,ax=a[0],ay=a[1],az=a[2],bx=b[0],by=b[1],bz=b[2],cx=c[0],cy=c[1],cz=c[2];
    this._triangleXYZ(e[0]*ax+e[4]*ay+e[8]*az+e[12],e[1]*ax+e[5]*ay+e[9]*az+e[13],e[2]*ax+e[6]*ay+e[10]*az+e[14],e[0]*bx+e[4]*by+e[8]*bz+e[12],e[1]*bx+e[5]*by+e[9]*bz+e[13],e[2]*bx+e[6]*by+e[10]*bz+e[14],e[0]*cx+e[4]*cy+e[8]*cz+e[12],e[1]*cx+e[5]*cy+e[9]*cz+e[13],e[2]*cx+e[6]*cy+e[10]*cz+e[14],base,alpha,double,unlit,coverEdges);
  }
  _worldQuad(a,b,c,d,base,alpha=1,double=false,unlit=false,coverEdges=false){this._worldTri(a,b,c,base,alpha,double,unlit,coverEdges);this._worldTri(a,c,d,base,alpha,double,unlit,coverEdges);}
  _box(x,y,z,w,h,l,base,heading=0){
    const cs=Math.cos(heading),sn=Math.sin(heading),v=[[-w,-h,-l],[w,-h,-l],[w,h,-l],[-w,h,-l],[-w,-h,l],[w,-h,l],[w,h,l],[-w,h,l]].map(p=>{const xx=p[0]*.5,zz=p[2]*.5;return[x+xx*cs+zz*sn,y+p[1]*.5,z+zz*cs-xx*sn];});
    for(const face of[[4,5,6,7],[1,0,3,2],[5,1,2,6],[0,4,7,3],[3,7,6,2],[0,1,5,4]])this._worldQuad(v[face[0]],v[face[1]],v[face[2]],v[face[3]],base);
  }
  _surface(x,y,z,w,l,base,heading=0,alpha=1){const c=Math.cos(heading),s=Math.sin(heading),p=[[-w/2,-l/2],[-w/2,l/2],[w/2,l/2],[w/2,-l/2]].map(([xx,zz])=>[x+xx*c+zz*s,y,z+zz*c-xx*s]);this._worldQuad(...p,base,alpha,true);}
  _line(a,b,stroke,width=1.5,alpha=1){const av=this._toView(...a),bv=this._toView(...b);if(av[2]>-.6&&bv[2]>-.6)return;let aa=av,bb=bv;if(aa[2]>-.6||bb[2]>-.6){const t=(-.6-aa[2])/(bb[2]-aa[2]),cut=[mix(aa[0],bb[0],t),mix(aa[1],bb[1],t),-.6];if(aa[2]>-.6)aa=cut;else bb=cut;}const p=[this.width*.5+aa[0]*this._focal/-aa[2],this.height*.5-aa[1]*this._focal/-aa[2],this.width*.5+bb[0]*this._focal/-bb[2],this.height*.5-bb[1]*this._focal/-bb[2]];if(Math.max(p[0],p[2])<0||Math.min(p[0],p[2])>this.width||Math.max(p[1],p[3])<0||Math.min(p[1],p[3])>this.height)return;this._queue.push({type:'line',points:p,depth:-(aa[2]+bb[2])*.5,stroke,width,alpha});}
  _disc(x,y,z,r,fill,alpha=1,ratio=1){const p=this._toView(x,y,z),depth=-p[2];if(depth<.6||depth>this._visibilityFar*1.08)return;const sx=this.width*.5+p[0]*this._focal/depth,sy=this.height*.5-p[1]*this._focal/depth,sr=clamp(r*this._focal/depth,.5,this.width*2);if(sx+sr<0||sx-sr>this.width||sy+sr<0||sy-sr>this.height)return;this._queue.push({type:'disc',x:sx,y:sy,r:sr,ratio,depth,fill,alpha});}
  _skyPoint(x,y,z){
    const e=this._viewElements,depth=-(e[2]*x+e[6]*y+e[10]*z);if(depth<=.001)return null;
    return {x:this.width*.5+(e[0]*x+e[4]*y+e[8]*z)*this._focal/depth,y:this.height*.5-(e[1]*x+e[5]*y+e[9]*z)*this._focal/depth};
  }
  _background(){
    const ctx=this.ctx;ctx.globalAlpha=1;ctx.setTransform(this._scaleX,0,0,this._scaleY,0,0);
    // A screen ray's world elevation is linear in its screen coordinates.
    // Project world-up into the camera, so the horizon and sea rotate with a
    // banked cockpit and correctly exchange screen halves when inverted.
    const up=this._upView,length=Math.hypot(up.x,up.y),cx=this.width*.5,cy=this.height*.5;
    const sky=rgb(this.palette.top),horizon=rgb(this.palette.horizon),water=rgb(this.palette.water);
    const high=this._focal*.72,low=this._focal*.43;
    const shade=elevation=>{const end=elevation>=0?sky:water,t=clamp(Math.abs(elevation)/(elevation>=0?high:low),0,1);return `rgb(${horizon.map((v,i)=>Math.round(mix(v,end[i],t))).join(',')})`;};
    if(length<1e-6)ctx.fillStyle=shade(-up.z*this._focal);
    else{
      const nx=up.x/length,ny=-up.y/length,extent=Math.abs(nx)*cx+Math.abs(ny)*cy;
      const top=extent*length-up.z*this._focal,bottom=-extent*length-up.z*this._focal;
      const gradient=ctx.createLinearGradient(cx+nx*extent,cy+ny*extent,cx-nx*extent,cy-ny*extent);
      gradient.addColorStop(0,shade(top));
      for(const elevation of [high,0,-low])if(elevation<top&&elevation>bottom)gradient.addColorStop((top-elevation)/(top-bottom),shade(elevation));
      gradient.addColorStop(1,shade(bottom));ctx.fillStyle=gradient;
    }
    ctx.fillRect(0,0,this.width,this.height);
    // Celestial points live in world directions rather than following a fixed
    // screen position while the aircraft pitches, yaws or rolls around them.
    if(this._night){ctx.fillStyle='#c7d5df';for(const star of skyStars){const point=this._skyPoint(star.x,star.y,star.z);if(point&&point.x>=0&&point.x<this.width&&point.y>=0&&point.y<this.height){ctx.globalAlpha=star.alpha;ctx.fillRect(point.x,point.y,star.size,1);}}ctx.globalAlpha=1;}
    this._celestialDisc();
    if(this._visibilityFar<this._fogFar*.35){ctx.globalAlpha=.82*(1-this._visibilityFar/this._fogFar);ctx.fillStyle=this._night?'#526172':'#dedfce';ctx.fillRect(0,0,this.width,this.height);ctx.globalAlpha=1;}
  }
  _celestialDisc(){
    const {x,y,z}=this._sunDirection,orb=this._skyPoint(x,y,z),radius=this._focal*(this._night?.055:.14);
    if(!orb||orb.x+radius<0||orb.x-radius>this.width||orb.y+radius<0||orb.y-radius>this.height)return;
    const ctx=this.ctx,gradient=ctx.createRadialGradient?.(orb.x,orb.y,0,orb.x,orb.y,radius),core=this._night?.29:.12;
    if(gradient){
      gradient.addColorStop(0,this.palette.disc);gradient.addColorStop(core,this.palette.disc);
      gradient.addColorStop(core+.05,this._sunHalo);gradient.addColorStop(1,this._sunHaloEdge);
    }
    ctx.fillStyle=gradient||this.palette.disc;
    ctx.beginPath();ctx.arc(orb.x,orb.y,radius*(gradient?1:core),0,TAU);ctx.fill();
  }
  _terrain(player){
    this._strataCount=this._groundGradientCount=0;
    const quality=this._sceneQuality();
    const {cell,focusStep}=terrainMeshSettings(this.mission,quality,true),anchorX=Math.round(player.x/focusStep)*focusStep,anchorZ=Math.round(player.z/focusStep)*focusStep;
    const key=anchorX+','+anchorZ+','+quality,ready=this._terrainStream?.take();
    if(ready?.key===key)this._useTerrain(ready.mesh,ready.quality);
    if(!this._terrainMesh||this._terrainMesh.anchorX!==anchorX||this._terrainMesh.anchorZ!==anchorZ||this._terrainMesh.cell!==cell||this._terrainQuality!==quality){
      const job={key,x:anchorX,z:anchorZ,mission:this.mission,quality,software:true,radius:this._fogFar*1.1,palette:this.palette.ground};
      const near=this._terrainMesh&&Math.max(Math.abs(this._terrainMesh.anchorX-anchorX),Math.abs(this._terrainMesh.anchorZ-anchorZ))<1024;
      if(!near||!this._terrainStream?.request(job)){
        const mesh=buildSceneTerrain({...job,sampleHeight:(x,z)=>this._height(x,z)});colorSoftwareTerrain(mesh,this.mission,this.palette.ground);
        this._useTerrain(mesh,quality);
      }
    }
    const mesh=this._terrainMesh,e=this._viewElements,{view,stamps,colors}=mesh,frame=++mesh.frame;
    const transform=i=>{
      if(stamps[i]===frame)return;
      stamps[i]=frame;
      const [x,y,z]=mesh.vertices[i],k=i*3;
      view[k]=e[0]*x+e[4]*y+e[8]*z+e[12];view[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13];view[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
    };
    const canyon=this.mission.biome==='canyon',base=[0,0,0],screenX=this.width/(2*this._focal),screenY=this.height/(2*this._focal);
    for(const tile of mesh.tiles){
      if(tile.water)continue;
      const x=tile.x+tile.size*.5,y=tile.centerY,z=tile.z+tile.size*.5,radius=tile.radius;
      const depth=-(e[2]*x+e[6]*y+e[10]*z+e[14]),far=depth+radius;
      if(far<.6||depth-radius>this._visibilityFar*1.1||Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12])>far*screenX+radius||Math.abs(e[1]*x+e[5]*y+e[9]*z+e[13])>far*screenY+radius)continue;
      const indices=tile.indices;
      for(let i=0;i<indices.length;i+=3){
        const ai=indices[i],bi=indices[i+1],ci=indices[i+2],a=ai*3,b=bi*3,c=ci*3;
        transform(ai);transform(bi);transform(ci);
        for(let k=0;k<3;k++)base[k]=(colors[a+k]+colors[b+k]+colors[c+k])/3;
        const item=this._triangleXYZ(view[a],view[a+1],view[a+2],view[b],view[b+1],view[b+2],view[c],view[c+1],view[c+2],base,1,false,true,true);
        if(!item||view[a+2]>-.6||view[b+2]>-.6||view[c+2]>-.6)continue;
        if(canyon&&(tile.maxY-tile.minY)/tile.size>.3)this._cliffStrata(item,mesh.vertices[ai][1],mesh.vertices[bi][1],mesh.vertices[ci][1]);
        if(!item.strata)this._gradientGround(item,colors,a,b,c,base);
      }
    }
  }
  _useTerrain(mesh,quality){
    mesh.view=new Float64Array(mesh.vertices.length*3);
    mesh.stamps=new Uint32Array(mesh.vertices.length);mesh.frame=0;
    this._terrainMesh=mesh;this._terrainQuality=quality;
  }
  _sceneQuality(){
    return this._quality==='auto'&&this._pixelBudget.maxPixels<=340000?'low':this._quality;
  }
  _gradientGround(item,colors,a,b,c,base){
    const quality=this._sceneQuality();
    const limit=quality==='low'?0:quality==='high'?320:96,p=item.points;
    if(this._groundGradientCount>=limit||p.length!==6)return;
    const area=Math.abs((p[2]-p[0])*(p[5]-p[1])-(p[3]-p[1])*(p[4]-p[0]));
    if(area*this.pixelRatio*this.pixelRatio<360)return;
    // Major tone changes interpolate across the face, so a large aerial
    // triangle cannot read as a single colored cardboard patch.
    const va=colors[a]*.25+colors[a+1]*.6+colors[a+2]*.15;
    const vb=colors[b]*.25+colors[b+1]*.6+colors[b+2]*.15;
    const vc=colors[c]*.25+colors[c+1]*.6+colors[c+2]*.15;
    const low=va<=vb&&va<=vc?0:vb<=vc?1:2,high=va>vb&&va>vc?0:vb>vc?1:2;
    if(Math.max(va,vb,vc)-Math.min(va,vb,vc)<7)return;
    const data=item.groundData||(item.groundData={offsets:[0,0,0],stops:['','','']});
    const dx=p[high*2]-p[low*2],dy=p[high*2+1]-p[low*2+1],len=dx*dx+dy*dy;
    if(len<64)return;
    data.x=p[low*2];data.y=p[low*2+1];data.dx=dx;data.dy=dy;
    const mid=3-low-high,vertices=[a,b,c],original=[item.red,item.green,item.blue];
    const fog=clamp((item.depth-1200)/Math.max(100,this._visibilityFar-1200),0,.97),fade=1-fog*fog;
    data.offsets[1]=clamp(((p[mid*2]-data.x)*dx+(p[mid*2+1]-data.y)*dy)/len,.02,.98);data.offsets[2]=1;
    for(let i=0;i<3;i++){
      const at=vertices[i===0?low:i===1?mid:high];
      data.stops[i]=`rgb(${original.map((v,k)=>Math.round(clamp(v+(colors[at+k]-base[k])*fade,0,255))).join(',')})`;
    }
    item.groundGradient=true;this._groundGradientCount++;
  }
  _cliffStrata(item,a,b,c){
    const quality=this._sceneQuality();
    const limit=quality==='low'?0:quality==='high'?280:72;
    if(item.points.length!==6||this._strataCount>=limit||item.depth>2200)return;const p=item.points,low=Math.min(a,b,c),high=Math.max(a,b,c);if(high-low<20||high<260)return;
    const ux=p[2]-p[0],uy=p[3]-p[1],vx=p[4]-p[0],vy=p[5]-p[1],det=ux*vy-vx*uy;if(Math.abs(det)*this.pixelRatio*this.pixelRatio<430)return;
    const gx=((b-a)*vy-(c-a)*uy)/det,gy=(ux*(c-a)-vx*(b-a))/det,g2=gx*gx+gy*gy;if(g2<1e-6)return;
    const span=(high-low)/Math.sqrt(g2);if(span<7)return;
    const data=item.strataData||(item.strataData={});Object.assign(data,{x0:p[0]+(low-a)*gx/g2,y0:p[1]+(low-a)*gy/g2,x1:p[0]+(high-a)*gx/g2,y1:p[1]+(high-a)*gy/g2,low,high,strength:clamp((span-7)/18,0,1)*clamp((2200-item.depth)/800,0,1)});item.strata=true;this._strataCount++;
  }
  _terrainFill(item){
    if(item.groundGradient){
      const d=item.groundData,gradient=this.ctx.createLinearGradient(d.x,d.y,d.x+d.dx,d.y+d.dy);
      if(!gradient?.addColorStop)return item.fill;
      for(let i=0;i<3;i++)gradient.addColorStop(d.offsets[i],d.stops[i]);
      return gradient;
    }
    if(!item.strata)return item.fill;const d=item.strataData,gradient=this.ctx.createLinearGradient(d.x0,d.y0,d.x1,d.y1);if(!gradient?.addColorStop)return item.fill;
    const steps=Math.min(14,Math.max(2,Math.ceil((d.high-d.low)/22)));
    for(let i=0;i<=steps;i++){const t=i/steps,h=mix(d.low,d.high,t),factor=1+(Math.sin(h*.052)*.13+Math.sin(h*.1404)*.045)*d.strength;gradient.addColorStop(t,`rgb(${Math.round(clamp(item.red*factor,0,255))},${Math.round(clamp(item.green*factor,0,255))},${Math.round(clamp(item.blue*factor,0,255))})`);}
    return gradient;
  }
  _runways(sim){
    const asphalt=rgb(this._night?'#424f50':['avro504','camel'].includes(this.mission.aircraft)?'#687c62':'#69736b'),paint=rgb('#ebe5ce'),shoulder=rgb(this._night?'#344b42':this.mission.biome==='desert'?'#c4a97f':'#8b9c79'),navy=rgb('#586d75');
    for(const r of this.mission.runways||[]){
      const distance=Math.hypot(this.camera.position.x-r.x,this.camera.position.z-r.z);if(distance>14000||this._terrainHides(r.x,n(r.y,12)+12,r.z))continue;const h=n(r.heading),w=n(r.width,r.carrier?40:60),l=n(r.length,r.carrier?310:1000),y=n(r.y,12),c=Math.cos(h),s=Math.sin(h),lane=r.carrier?carrierLaunchLane(r):0;
      const place=(x,z)=>[r.x+x*c+z*s,r.z+z*c-x*s];
      this._layer=1;
      if(r.carrier){
        this._box(r.x,y-7.5,r.z,w*.94,15,l*.95,navy,h);const islandColors={body:'#74878a',bridge:'#809193',glass:'#233e48',mast:'#8c9b98',paint:'#ebe6cf'};
        for(const part of carrierIslandParts(r)){const [x,z]=place(part.x,part.z);this._box(x,y+part.y,z,part.width,part.height,part.length,rgb(islandColors[part.material]),h);}
      }
      else {this._surface(r.x,y-.15,r.z,w+105,l+100,shoulder,h);if(!isPassengerAirport(r)){const [ax,az]=place(w*.86,-l*.2);this._surface(ax,y+.08,az,w*.72,l*.32,asphalt,h);}}
      this._layer=2;this._surface(r.x,y+.08,r.z,w,l,asphalt,h);this._layer=3;
      for(const side of[-1,1]){const [x,z]=place(side*w*.45,0);this._surface(x,y+.15,z,.7,l*.94,paint,h);}
      if(distance<6500){
        for(let zz=-l*.4;zz<l*.42;zz+=r.carrier?23:55){const [x,z]=place(lane,zz);this._surface(x,y+.22,z,1.3,r.carrier?10:24,paint,h);}
        for(const end of[-1,1])for(let i=-3;i<=3;i++){const [x,z]=place(i*w*.087,end*l*.46);this._surface(x,y+.23,z,w*.045,r.carrier?7:24,paint,h);}
        this._layer=4;
        if(r.carrier&&this.mission.aircraft==='harrier'&&!this.mission.arena){const a=place(lane-w*.26,l*.36),b=place(lane-w*.26,l*.5),cc=place(lane+w*.35,l*.5),d=place(lane+w*.35,l*.36);this._worldQuad([a[0],y+.1,a[1]],[b[0],y+4.5,b[1]],[cc[0],y+4.5,cc[1]],[d[0],y+.1,d[1]],asphalt,1,true);}
        if(r.carrier){
          const yellow=rgb('#e5b654');for(const xx of[lane-w*.03,lane+w*.03]){const [x,z]=place(xx,l*.03);this._surface(x,y+.3,z,.25,l*.77,rgb('#263b41'),h);}
          for(const zz of[-l*.18,l*.08,l*.3]){
            const [x,z]=place(lane,zz);this._surface(x,y+.34,z,.7,7,yellow,h);
            for(const side of[-1,1]){const [xx,zz2]=place(lane+side*1.12,zz+2);this._surface(xx,y+.34,zz2,2.9,.55,yellow,h-side*.6);}
          }
          for(let i=0;i<9;i++){const [x,z]=place(-w*.44+i*w*.11,l*.493);this._surface(x,y+.35,z,w*.055,.95,rgb(i%2?'#ebe5ce':'#f47a64'),h);}
          this._layer=0;for(const side of[-1,1]){const [x,z]=place(side*w*.52,-l*.73);this._surface(x,.18,z,w*.2,l*.64,rgb('#c6d7cc'),h-side*.14,.19+Math.sin(this.time*1.3+side)*.035);}
        }
      }
      this._drawAirfield(r,distance);
    }
    const approach=landingApproach(sim,this.mission,this.settings);
    if(approach){this._layer=3;for(const bar of approach.bars)this._surface(bar.x,bar.y,bar.z,bar.width,bar.length,rgb(bar.color),bar.heading);}
    this._layer=0;
  }
  _drawAirfield(runway,distance){
    this._airfields||=new Map();let scene=this._airfields.get(runway);
    if(!scene){scene=describeAirfield(runway,this.mission);this._airfields.set(runway,scene);}
    const point=position=>{const p=airfieldPoint(runway,...position);return [p.x,p.y,p.z];};
    if(!scene.drawParts){
      scene.drawParts=scene.parts.map(part=>({...part,worldPosition:point(part.position),tint:rgb(airfieldSurfaceColor(part.color,this._night)),worldTriangles:(part.triangles||(part.kind==='roof'?roofTriangles(part):null))?.map(triangle=>triangle.map(point)),detail:/parking-space|parked-car|car-roof|stand-|apron-joint|apron-row|crop-row|jetbridge-glass/.test(part.id)}));
      scene.drawLights=scene.lights.map(lamp=>({...lamp,worldPosition:point(lamp.position)}));
    }
    if(distance<6500){
      this._layer=4;
      for(const part of scene.drawParts){
        if(part.detail&&distance>3000)continue;
        this._layer=part.kind==='ground'?2:4;
        if(part.worldTriangles)for(const triangle of part.worldTriangles)this._worldTri(...triangle,part.tint,1,true);
        else this._box(...part.worldPosition,...part.size,part.tint,n(runway.heading));
      }
    }
    this._layer=4;
    for(const lamp of scene.drawLights){const before=this._queue?.length||0;this._disc(...lamp.worldPosition,lamp.radius,AIRFIELD_COLORS[lamp.color],this._night?1:.72);if(this._queue?.length>before)this._queue.at(-1).layer=4;}
    if(scene.windsock&&distance<2400){
      for(const segment of windsockSegments(runway,scene.windsock,this.mission.weather,this.time,this.settings?.reducedMotion)){
        const a=segment.from,b=segment.to,axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
        const side=new THREE.Vector3().crossVectors(axis,new THREE.Vector3(0,1,0));if(side.lengthSq()<.01)side.set(1,0,0);else side.normalize();
        const up=new THREE.Vector3().crossVectors(axis,side).normalize();
        const ring=(origin,radius,k)=>{const angle=k/6*TAU;return point(origin.map((v,i)=>v+(side.getComponent(i)*Math.cos(angle)+up.getComponent(i)*Math.sin(angle))*radius));};
        for(let k=0;k<6;k++)this._worldQuad(ring(a,segment.radiusFrom,k),ring(b,segment.radiusTo,k),ring(b,segment.radiusTo,k+1),ring(a,segment.radiusFrom,k+1),rgb(AIRFIELD_COLORS[segment.color]),1,true);
      }
    }
  }
  _terrainHides(x,y,z,radius=0){
    const eye=this.camera.position,dx=x-eye.x,dz=z-eye.z,distance=Math.hypot(dx,dz);
    if(this.mission.biome==='canyon'||regionOf(this.mission))return !lineOfSight(eye,{x,y:y+radius,z},this.mission,.1);
    if(distance<650)return false;
    const count=clamp(Math.ceil(distance/450),4,24);
    for(let i=1;i<count;i++){const t=i/count;if(height(eye.x+dx*t,eye.z+dz*t,this.mission)>eye.y+(y+radius-eye.y)*t+8)return true;}
    return false;
  }
  _aircraft(model,pose,dt,full=true,enemy=false){
    if(full){
      setAircraftPose(model,pose);if(pose.onGround)model.position.y-=n(model.userData.groundOffset,1.3);animateAircraft(model,pose,dt,this.time);model.updateMatrixWorld(true);
      const raster=this._aircraftRaster?.render(model,{viewMatrix:this.camera.matrixWorldInverse,width:this.width,height:this.height,focal:this._focal,pixelRatio:this.pixelRatio,quality:this._sceneQuality(),sun:this._sunView,up:this._upView,night:this._night,fogFar:this._visibilityFar,fogColor:this._fogColor});
      if(raster!==false&&raster!==undefined){if(raster){const item=this._primitive('aircraft');Object.assign(item,raster);}return;}
      model.traverse(mesh=>{
        if(!mesh.isMesh||!mesh.visible)return;let ancestor=mesh.parent;while(ancestor&&ancestor!==model){if(!ancestor.visible)return;ancestor=ancestor.parent;}
        const geometry=mesh.geometry,material=mesh.material;if(!geometry||!material||Array.isArray(material))return;const position=geometry.attributes.position;
        let buffer=vertexBuffers.get(mesh);if(!buffer||buffer.length!==position.count*3){buffer=new Float32Array(position.count*3);vertexBuffers.set(mesh,buffer);}
        MV.multiplyMatrices(this.camera.matrixWorldInverse,mesh.matrixWorld);const e=MV.elements,p=position.array;
        for(let i=0;i<position.count;i++){const k=i*3,x=p[k],y=p[k+1],z=p[k+2];buffer[k]=e[0]*x+e[4]*y+e[8]*z+e[12];buffer[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13];buffer[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14];}
        if(!materials.has(material)){const c=material.color?.clone()||new THREE.Color('#c8c3a2');c.convertLinearToSRGB();materials.set(material,[c.r*255,c.g*255,c.b*255]);}
        const base=materials.get(material),index=geometry.index?.array,total=index?index.length:position.count,back=material.side===THREE.BackSide;
        // Canvas fills antialias both sides of each shared edge independently.
        // Dense curved skins otherwise expose a pale wireframe of background.
        // Less than one physical pixel closes it without a heavy silhouette;
        // translucent glazing, prop discs and effects keep ordinary coverage.
        const coverage=!material.transparent&&n(material.opacity,1)===1?.8:false;
        for(let j=0;j<total;j+=3){const ia=(index?index[j]:j)*3,ib=(index?index[j+(back?2:1)]:j+(back?2:1))*3,ic=(index?index[j+(back?1:2)]:j+(back?1:2))*3;this._triangleXYZ(buffer[ia],buffer[ia+1],buffer[ia+2],buffer[ib],buffer[ib+1],buffer[ib+2],buffer[ic],buffer[ic+1],buffer[ic+2],base,n(material.opacity,1),material.side===THREE.DoubleSide,material.isMeshBasicMaterial,coverage);}
      });
    }else{
      const q=orientationOf(pose);Q.set(q.x,q.y,q.z,q.w);M.compose(V.set(pose.x,pose.y,pose.z),Q,S);MV.multiplyMatrices(this.camera.matrixWorldInverse,M);const e=MV.elements;
      const base=rgb(enemy?'#8c7964':'#a8b5a8');for(const tri of simpleModel(pose.aircraft||this.aircraft)){const transformed=[];for(let k=0;k<9;k+=3){const x=tri.p[k],y=tri.p[k+1],z=tri.p[k+2];transformed.push([e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]]);}this._triangle(...transformed,base.map(v=>v*tri.shade),1,true);}
    }
  }
  _entities(sim,dt,remote){
    for(const p of sim.enemies||[])if(p.alive!==false&&p.active!==false&&n(p.health,1)>0&&this._visibleSphere(p.x,p.y,p.z,34)&&!this._terrainHides(p.x,p.y,p.z,7))this._aircraft(null,p,dt,false,!p.friendly);
    for(const other of remote||[]){
      const p=other.pose||other.player||other,id=String(other.id||p.id),state=sim.participants?.get(id);
      if(id===this._focusId||!Number.isFinite(p.x)||n(p.health,1)<=0||p.alive===false||isOutsideAircraft(p)||isOutsideAircraft(state?.pose)||!this._visibleSphere(p.x,p.y,p.z,34)||this._terrainHides(p.x,p.y,p.z,7))continue;
      const hostile=arePilotsHostile(sim.multiplayer?.mode||this.mission.arenaConfig?.mode||this.mission.kind,sim.localParticipant?.team||sim.player?.team,other.team||p.team||state?.team);
      this._aircraft(null,p.aircraft?p:{...p,aircraft:other.aircraft||this.aircraft},dt,false,hostile);
    }
    for(const t of sim.targets||[]){
      if(t.bossId)continue;
      if(crisisTargetKey(t)){this._crisisTarget(t);continue;}
      if(t.battlefield){this._battlefieldUnit(t,sim.time);continue;}
      if(t.alive===false||t.active===false||n(t.health,1)<=0)continue;const x=n(t.x),z=n(t.z),y=n(t.y,this._height(x,z)),base=rgb(t.friendly?'#72988c':'#8a8d69');if(this._terrainHides(x,y+15,z))continue;
      if(this.mission.kind==='gunship'||this.mission.kind==='crew'&&this.mission.crewAircraft==='ac130'){this._gunshipTarget(t,x,y,z);continue;}
      if(t.type==='balloon'){this._disc(x,y,z,22,'#b8ae89',1,.7);this._box(x,y-27,z,6,5,6,rgb('#7f674f'));this._line([x,y-10,z],[x,y-27,z],'#6e7060',1);}
      else if(t.type==='dropzone'){this._surface(x,y+.8,z,n(t.radius,600)*1.5,n(t.radius,600)*1.5,rgb('#b9c99a'),0,.25);this._surface(x,y+1,z,200,20,rgb('#ede5ba'));this._surface(x,y+1,z-70,20,140,rgb('#ede5ba'));}
      else if(t.type==='city'){continue;}
      else if(t.type==='depot'||t.type==='practice'){this._box(x,y+10,z,48,20,40,base);this._box(x,y+22,z,51,4,43,rgb('#b1ad87'));}
      else if(t.type==='sam'||t.type==='flak'){this._box(x,y+3,z,9,5,12,base);for(const xx of[-2,0,2])this._line([x+xx,y+5,z],[x+xx,y+14,z+6],'#c5c5a5',3);}
      else{this._box(x,y+2.5,z,6,5,12,base);this._box(x,y+5,z+3.5,6,3,4,rgb('#a9a78a'));}
    }
    for(const b of this._city||[])if(!this._terrainHides(b.x,b.y+b.h*.75,b.z))this._box(b.x,b.y+b.h*.5,b.z,b.w,b.h,b.d,rgb('#667887'));
  }
  _crisisTarget(target){
    const destroyed=target.alive===false||n(target.health,1)<=0;
    if(target.active===false||target.crisisMissile&&destroyed)return;
    const radius=target.crisisRole==='array-gun'?220:target.crisisMissile?80:110;
    if(!this._visibleSphere(target.x,target.y,target.z,radius)||this._terrainHides(target.x,target.y+(target.crisisRole==='array-gun'?100:target.crisisMissile?0:25),target.z,8))return;
    this._crisisParts??=new Map();const key=crisisTargetKey(target);let parts=this._crisisParts.get(key);
    if(!parts){parts=crisisTargetParts(target);this._crisisParts.set(key,parts);}
    const pose=target.crisisMissile?crisisMissilePose(target):target;
    for(const part of parts)this._descriptorPart(part,pose,destroyed||target.hazardDisabled);
  }
  _descriptorPart(p,pose=null,destroyed=false){
    const q=orientationOf(pose||{});descriptorQ.set(q.x,q.y,q.z,q.w);descriptorBody.compose(V.set(n(pose?.x),n(pose?.y),n(pose?.z)),descriptorQ,S);
    descriptorQ.setFromEuler(descriptorE.set(n(p.rx),n(p.heading),n(p.rz),'XYZ'));descriptorLocal.compose(V.set(p.x,p.y,p.z),descriptorQ,S);descriptorWorld.multiplyMatrices(descriptorBody,descriptorLocal);
    const e=descriptorWorld.elements,at=(x,y,z)=>[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]],base=rgb(destroyed?'#303d43':p.color);
    if(!this._visibleSphere(e[12],e[13],e[14],Math.max(p.sx,p.sy,p.sz),Math.min(16000,this._visibilityFar*1.1)))return;
    if(p.kind==='cylinder'){
      const r=p.sx,h=p.sy/2;for(let i=0;i<8;i++){const a=i*TAU/8,b=(i+1)*TAU/8,ax=Math.cos(a)*r,az=Math.sin(a)*r,bx=Math.cos(b)*r,bz=Math.sin(b)*r;this._worldQuad(at(ax,-h,az),at(bx,-h,bz),at(bx,h,bz),at(ax,h,az),base,1,true);this._worldTri(at(0,h,0),at(ax,h,az),at(bx,h,bz),base,1,true);}
    }else if(p.kind==='cone'){
      const r=p.sx,h=p.sy/2;for(let i=0;i<8;i++){const a=i*TAU/8,b=(i+1)*TAU/8,ax=Math.cos(a)*r,az=Math.sin(a)*r,bx=Math.cos(b)*r,bz=Math.sin(b)*r;this._worldTri(at(ax,-h,az),at(bx,-h,bz),at(0,h,0),base,1,true,!!p.glow&&!destroyed);this._worldTri(at(0,-h,0),at(bx,-h,bz),at(ax,-h,az),base,1,true,!!p.glow&&!destroyed);}
    }else if(p.kind==='wing'){
      const v=wingVertices(p).map(v=>at(...v));for(let i=1;i<v.length-1;i++)this._worldTri(v[0],v[i],v[i+1],base,1,true);
    }else if(p.kind==='ellipsoid'){
      const point=(i,j)=>{const a=i*TAU/12,b=j*Math.PI/6;return at(Math.sin(b)*Math.cos(a)*p.sx/2,Math.cos(b)*p.sy/2,Math.sin(b)*Math.sin(a)*p.sz/2);};
      for(let j=0;j<6;j++)for(let i=0;i<12;i++)this._worldQuad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),base,1,true);
    }else{
      const x=p.sx/2,y=p.sy/2,z=p.sz/2,v=[at(-x,-y,-z),at(x,-y,-z),at(x,y,-z),at(-x,y,-z),at(-x,-y,z),at(x,-y,z),at(x,y,z),at(-x,y,z)];
      for(const face of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[1,5,6,2],[0,3,7,4]])this._worldQuad(...face.map(i=>v[i]),base,1,true);
    }
  }
  _theaterScenery(){
    if(!this._theater)return;
    const eye=this.camera.position,cache=this._theaterOcclusion||(this._theaterOcclusion=new Map()),old=this._theaterEye;
    if(old&&Math.hypot(eye.x-old.x,eye.y-old.y,eye.z-old.z)>800)cache.clear();
    this._theaterEye={x:eye.x,y:eye.y,z:eye.z};
    const visible=[];
    for(const p of this._theater.parts||[])if(this._visibleSphere(p.x,p.y,p.z,Math.hypot(p.sx,p.sy,p.sz)*.6))visible.push({part:p,y:p.y+p.sy/2,road:false});
    for(const p of this._theater.roads||[])if(this._visibleSphere(p.x,p.y,p.z,p.length,Math.min(10000,this._visibilityFar)))visible.push({part:p,y:p.y,road:true});
    // Only decorative, static scenery uses this cache. Moving contacts and boss
    // weakpoints still use exact per-frame masking. Stale entries update fairly
    // instead of spending a frame tracing every crane, roof and road tile.
    const pending=visible.filter(({part:p})=>{const last=cache.get(p);return !last||(this.time-last.at>.16&&Math.hypot(eye.x-last.x,eye.y-last.y,eye.z-last.z)>8);});
    pending.sort((a,b)=>(cache.get(a.part)?.at??-Infinity)-(cache.get(b.part)?.at??-Infinity)||Math.hypot(a.part.x-eye.x,a.part.z-eye.z)-Math.hypot(b.part.x-eye.x,b.part.z-eye.z));
    for(const item of pending.slice(0,THEATER_VISUAL_BUDGET.occlusionRays)){const p=item.part;cache.set(p,{at:this.time,x:eye.x,y:eye.y,z:eye.z,visible:!this._terrainHides(p.x,item.y,p.z)});}
    for(const {part:p,road} of visible){if(!cache.get(p)?.visible)continue;if(road)this._surface(p.x,p.y,p.z,p.width,p.length,rgb('#626f6e'),p.heading);else this._descriptorPart(p);}
  }
  _battlefieldUnit(unit,time){
    if(['carrier','base'].includes(unit.role)||unit.active===false||!this._visibleSphere(unit.x,unit.y,unit.z,unit.role==='depot'?65:25)||this._terrainHides(unit.x,unit.y+14,unit.z))return;
    let parts=this._theaterUnitParts.get(unit.id);if(!parts){parts=groundUnitParts(unit);this._theaterUnitParts.set(unit.id,parts);}
    for(const p of parts)this._descriptorPart(p,unit,unit.health<=0);
    const shot=unit.lastShot;if(shot&&time-shot.at<.24&&shot.from&&shot.to)this._line([shot.from.x,shot.from.y+3,shot.from.z],[shot.to.x,shot.to.y+3,shot.to.z],unit.friendly?'#b0e3d2':'#f7b16e',1.6);
  }
  _theaterBosses(sim){
    for(const boss of (sim.bosses||[]).slice(0,THEATER_VISUAL_BUDGET.bosses)){
      if(['escaped','destroyed'].includes(boss.phase)||!this._visibleSphere(boss.x,boss.y,boss.z,520)||this._terrainHides(boss.x,boss.y,boss.z,20))continue;
      let parts=this._theaterBossParts.get(boss.id);if(!parts){parts=bossHullParts(boss);this._theaterBossParts.set(boss.id,parts);}
      for(const p of parts)this._descriptorPart(p,boss);
      for(const component of boss.components||[]){let pieces=this._theaterBossParts.get(component.id);if(!pieces){pieces=bossComponentParts(component);this._theaterBossParts.set(component.id,pieces);}for(const p of pieces)this._descriptorPart(p,{...boss,x:component.x,y:component.y,z:component.z},component.disabled||component.health<=0);}
    }
  }

  _gunshipSite(){
    if(this.mission.kind!=='gunship'&&!(this.mission.kind==='crew'&&this.mission.crewAircraft==='ac130'))return;
    for(const tile of GUNSHIP_ROAD_TILES){
      const c=Math.cos(tile.heading),s=Math.sin(tile.heading),points=[[-tile.width/2,-tile.depth/2],[-tile.width/2,tile.depth/2],[tile.width/2,tile.depth/2],[tile.width/2,-tile.depth/2]].map(([xx,zz])=>{
        const x=tile.x+xx*c+zz*s,z=tile.z+zz*c-xx*s;return[x,this._height(x,z)+.6,z];
      });this._worldQuad(...points,rgb(GUNSHIP_SITE_COLORS.road),1,true,false,.8);
    }
  }
  _gunshipTarget(target,x,y,z){
    const heading=n(target.heading),c=Math.cos(heading),s=Math.sin(heading),at=point=>[x+point[0]*c+point[2]*s,y+point[1],z+point[2]*c-point[0]*s];
    for(const part of gunshipTargetParts(target)){
      const p=at(part.position||[0,0,0]),base=rgb(GUNSHIP_SITE_COLORS[part.color]||'#879b8a');
      if(part.kind==='box')this._box(...p,...part.size,base,heading);
      else if(part.kind==='cylinder'){
        const r=part.radius,top=p[1]+part.height/2,bottom=p[1]-part.height/2;
        for(let i=0;i<10;i++){const a=i/10*TAU,b=(i+1)/10*TAU,ax=p[0]+Math.cos(a)*r,az=p[2]+Math.sin(a)*r,bx=p[0]+Math.cos(b)*r,bz=p[2]+Math.sin(b)*r;
          this._worldQuad([ax,bottom,az],[bx,bottom,bz],[bx,top,bz],[ax,top,az],base,1,true);this._worldTri([p[0],top,p[2]],[ax,top,az],[bx,top,bz],base,1,true);
        }
      }else if(part.kind==='beam'){
        const a=at(part.from),b=at(part.to),distance=Math.max(1,this.camera.position.distanceTo(V.set(...a)));this._line(a,b,GUNSHIP_SITE_COLORS[part.color],Math.max(.65,part.width*this._focal/distance));
      }else if(part.kind==='dish'){
        this._disc(...p,part.radius,GUNSHIP_SITE_COLORS[part.color],1,.6);this._line(p,[p[0],p[1]+6,p[2]],GUNSHIP_SITE_COLORS.dark,1.1);
      }else if(part.kind==='beacon')this._disc(...p,part.radius,GUNSHIP_SITE_COLORS[part.color]);
      else if(part.kind==='lamp'){
        this._line([p[0],y,p[2]],p,GUNSHIP_SITE_COLORS.dark,.8);this._disc(...p,2.2,GUNSHIP_SITE_COLORS.lamp);
        this._surface(p[0],y+.56,p[2],part.radius*1.5,part.radius*1.5,rgb(GUNSHIP_SITE_COLORS.pool),heading,.22);
      }
    }
  }
  _cloudLayer(){
    // Sky clouds precede terrain/deck geometry in the fallback painter. They
    // must never appear pasted over a canyon wall or carrier bridge.
    const wind=this.mission.weather?.wind||{};for(const cloud of this._clouds){const dx=Math.sin(this.time*.0003)*n(wind.x,3)*1800,dz=Math.sin(this.time*.0003)*n(wind.z)*1800,before=this._queue.length;this._disc(cloud.x+dx,cloud.y,cloud.z+dz,cloud.r,this.palette.cloud,.72,.4);if(this._queue.length>before)Object.assign(this._queue.at(-1),{type:'effect',kind:'cloud',angle:0});}
  }
  _environment(){
    for(const s of this._scenery){if(!this._visibleSphere(s.x,s.y,s.z,s.size+20,6500)||this._terrainHides(s.x,s.y+s.size,s.z))continue;if(s.kind==='house'){this._box(s.x,s.y+9,s.z,22,18,30,rgb('#a6a68d'));}else{const base=rgb(regionOf(this.mission)?.id==='arctic'?'#c0d0d4':this.mission.biome==='desert'?'#ab9272':'#4b7057');const r=s.size*.3;this._worldTri([s.x-r,s.y,s.z],[s.x,s.y+s.size,s.z],[s.x+r,s.y,s.z],base,1,true);this._worldTri([s.x,s.y,s.z-r],[s.x,s.y+s.size,s.z],[s.x,s.y,s.z+r],base,1,true);}}
  }
  _groundReadability(p){
    const low=this._sceneQuality()==='low',key=Math.round(p.x/288)+','+Math.round(p.z/288)+','+low;
    if(this._detailAnchor!==key){this._localDetails=groundDetails(p.x,p.z,this.mission,(x,z)=>this._height(x,z),low?80:160);this._detailAnchor=key;}
    const shadow=!isOutsideAircraft(p)&&aircraftGroundShadow(p,this._planeMeta,(x,z)=>surfaceHeight(x,z,this.mission));
    if(shadow)for(let i=0;i<shadow.ring.length;i++)this._worldTri(shadow.center,shadow.ring[i],shadow.ring[(i+1)%shadow.ring.length],rgb('#24302c'),shadow.alpha,true,true);
    for(const d of this._localDetails){
      if(!this._visibleSphere(d.x,d.y,d.z,d.size*1.3)||this._terrainHides(d.x,d.y+d.size,d.z))continue;const color=rgb(d.color),r=d.size*(d.kind==='rock'?.6:.32);
      if(d.kind==='rock'){
        const top=[d.x,d.y+d.size*.65,d.z],points=[[d.x-r,d.y,d.z-r],[d.x-r,d.y,d.z+r],[d.x+r,d.y,d.z+r],[d.x+r,d.y,d.z-r]];
        for(let i=0;i<4;i++)this._worldTri(points[i],points[(i+1)%4],top,color);
      }else{
        this._worldTri([d.x-r,d.y,d.z],[d.x,d.y+d.size,d.z],[d.x+r,d.y,d.z],color,1,true);this._worldTri([d.x,d.y,d.z-r],[d.x,d.y+d.size,d.z],[d.x,d.y,d.z+r],color,1,true);
      }
    }
  }
  _visibleSphere(x,y,z,radius,distance=this._visibilityFar){
    const e=this._viewElements,depth=-(e[2]*x+e[6]*y+e[10]*z+e[14]),far=depth+radius;
    if(far<.6||depth-radius>distance)return false;
    return Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12])<=far*this.width/(2*this._focal)+radius
      && Math.abs(e[1]*x+e[5]*y+e[9]*z+e[13])<=far*this.height/(2*this._focal)+radius;
  }
  _waypoints(sim){
    if(this.settings.guidance==='minimal'||this.settings.gates===false)return;const index=n(sim.waypointIndex),wps=this.mission.waypoints||[],limit=this.settings.guidance==='standard'?1:2;
    for(let i=index;i<Math.min(wps.length,index+limit);i++){
      const wp=wps[i],prev=i?wps[i-1]:(this.mission.start||{x:0,y:0,z:wp.z-100});const normal=new THREE.Vector3(wp.x-n(prev.x),wp.y-n(prev.y),wp.z-n(prev.z)).normalize();const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),normal).normalize();if(right.lengthSq()<.01)right.set(1,0,0);const up=new THREE.Vector3().crossVectors(normal,right).normalize();const r=clamp(n(wp.radius,180),55,700);let last=null;
      for(let k=0;k<=32;k++){const a=k/32*TAU,p=[wp.x+(right.x*Math.cos(a)+up.x*Math.sin(a))*r,wp.y+(right.y*Math.cos(a)+up.y*Math.sin(a))*r,wp.z+(right.z*Math.cos(a)+up.z*Math.sin(a))*r];if(last)this._line(last,p,i===index?'#e9bb72':'#d1dfc5',i===index?2:1,i===index?.85:.3);last=p;}
    }
  }
  _effects(sim,options={}){
    this._crisisEffects(sim);
    for(const p of sim.projectiles||[]){if(p.life<=0||this._terrainHides(p.x,p.y,p.z,2))continue;const missile=p.type==='missile',bomb=p.type==='bomb',heavy=p.type==='shell'&&p.seat==='105mm',medium=p.type==='shell'&&p.seat==='40mm',tail=missile?.16:heavy?.12:medium?.07:.035;if(!bomb)this._line([p.x,p.y,p.z],[p.x-n(p.vx)*tail,p.y-n(p.vy)*tail,p.z-n(p.vz)*tail],missile||heavy?'#ffd894':'#ffe2a5',heavy?3:missile||medium?2.5:1.5,.9);else this._disc(p.x,p.y,p.z,p.payload&&p.payload!=='conventional'?1.8:1.1,'#535c54');}
    this._damageSmoke??=new DamageSmokeTrails();
    const puffs=this._damageSmoke.sample(sim,{time:this.time,remotePlayers:options.remotePlayers,reducedMotion:this.settings.reducedMotion},this._damagePuffs||=[]);
    const effects=[...(sim.effects||[]),...puffs].filter(e=>{
      if(e.type==='nuclear'){
        const cloud=nuclearCloudState(e,this.mission.weather);
        if(!cloud?.active)return false;
        // A mature canopy can rise above terrain or drift away from its source.
        // Two bounded visibility probes keep that visible aftermath in the
        // fallback renderer even when the original detonation site is hidden.
        if(!this._terrainHides(cloud.center.x,cloud.center.y,cloud.center.z,cloud.cap*.45))return true;
      }
      return !this._terrainHides(e.x,e.y,e.z,n(e.radius,12)*.5);
    });
    const low=this._sceneQuality()==='low';
    const layers=sampleCombatEffects(effects,{capacity:low?168:320,reducedMotion:this.settings.reducedMotion,wind:this.mission.weather?.wind},this._effectLayers||=[]);
    for(const layer of layers){
      if(layer.kind==='ground-ring'){
        const segments=low?32:48;let last=null;
        for(let i=0;i<=segments;i++){const a=i/segments*TAU,point=[layer.x+Math.cos(a)*layer.radius,layer.y,layer.z+Math.sin(a)*layer.radius];if(last)this._line(last,point,layer.color,1.6,layer.alpha);last=point;}
        continue;
      }
      if((layer.kind==='ember'||layer.kind==='debris')&&layer.y<surfaceHeight(layer.x,layer.z,this.mission))continue;
      const p=this._toView(layer.x,layer.y,layer.z),depth=-p[2];if(depth<.6||depth>this._visibilityFar)continue;
      const x=this.width*.5+p[0]*this._focal/depth,y=this.height*.5-p[1]*this._focal/depth,r=clamp(layer.radius*this._focal/depth,.6,this.width*1.5);
      if(x+r<0||x-r>this.width||y+r<0||y-r>this.height)continue;
      this._queue.push({type:'effect',kind:layer.kind,x,y,r,ratio:layer.stretch,angle:layer.angle,depth,fill:layer.color,alpha:effectViewAlpha(layer,this.camera.position)});
    }
    for(const p of sim.paratroopers||[]){
      if(p.landed||p.life<=0||this._terrainHides(p.x,p.y,p.z,4))continue;
      this._disc(p.x,p.y+4,p.z,4.5,p.pilotId!=null?'#f1aa64':'#e8e2c6',1,.55);
      this._line([p.x-3,p.y+4,p.z],[p.x,p.y,p.z],'#c8cbb2',1);this._line([p.x+3,p.y+4,p.z],[p.x,p.y,p.z],'#c8cbb2',1);this._disc(p.x,p.y,p.z,.9,'#5b6b51',1,1.4);
    }
  }
  _crisisEffects(sim){
    let trails=0;for(const target of sim.targets||[]){const trail=crisisMissileTrail(target);if(!trail)continue;if(trails++>=CRISIS_VISUAL_BUDGET.missileTrails)break;if(this._terrainHides(target.x,target.y,target.z,2))continue;const a=trail.from,b=trail.to;this._line([a.x,a.y,a.z],[b.x,b.y,b.z],trail.color,trail.width,trail.alpha);}
    const views=crisisHazardViews(sim.crisisState),segments=this._sceneQuality()==='low'?24:CRISIS_VISUAL_BUDGET.ringSegments;
    for(const view of views){
      if(view.alpha<=.01||!this._visibleSphere(view.x,view.y,view.z,view.radius)||this._terrainHides(view.x,view.y,view.z,15))continue;
      // World-space circles keep the warned volume readable from above, below,
      // or side-on. No rapid flashes or screen-sized opaque warning fills.
      for(let axis=0;axis<3;axis++){
        let last=null;
        for(let i=0;i<=segments;i++){
          const a=i/segments*TAU,u=Math.cos(a)*view.radius,v=Math.sin(a)*view.radius;
          const point=axis===0?[view.x+u,view.y+v,view.z]:axis===1?[view.x+u,view.y,view.z+v]:[view.x,view.y+u,view.z+v];
          if(last)this._line(last,point,view.color,view.burst?2:1.5,view.alpha);last=point;
        }
      }
      const matrix=this.camera.matrixWorld.elements,r=view.radius*view.inner;let last=null;
      for(let i=0;i<=segments;i++){const a=i/segments*TAU,u=Math.cos(a)*r,v=Math.sin(a)*r,point=[view.x+matrix[0]*u+matrix[4]*v,view.y+matrix[1]*u+matrix[5]*v,view.z+matrix[2]*u+matrix[6]*v];if(last)this._line(last,point,view.color,2,view.alpha);last=point;}
      if(view.burst){const hazard=(sim.crisisState?.hazards||[]).find(h=>h.id===view.id),source=(sim.targets||[]).find(t=>t.id===hazard?.sourceId);if(source)this._line([source.x,n(source.y)+142,source.z],[view.x,view.y,view.z],'#ffe6ab',2,.7);}
    }
  }
  _groundPath(points){
    const ctx=this.ctx,size=points.length;
    const winding=Math.sign((points[2]-points[0])*(points[5]-points[1])-(points[3]-points[1])*(points[4]-points[0]));
    const bleed=.625/this.pixelRatio;
    // Fill a narrow overlapping band around the shared edges instead of
    // stroking every terrain face after filling it. Limit acute corner miters.
    const normal=(edgeX,edgeY)=>winding/(Math.hypot(edgeX,edgeY)||1);
    let px=points[0]-points[size-2],py=points[1]-points[size-1],previous=normal(px,py);
    for(let i=0;i<size;i+=2){
      const next=(i+2)%size,x=points[i],y=points[i+1],dx=points[next]-x,dy=points[next+1]-y,current=normal(dx,dy);
      const nx=py*previous+dy*current,ny=-(px*previous+dx*current);
      const offset=Math.min(bleed/Math.max(.01,1+(px*dx+py*dy)*previous*current),bleed*2);
      if(i===0)ctx.moveTo(x+nx*offset,y+ny*offset);
      else ctx.lineTo(x+nx*offset,y+ny*offset);
      px=dx;py=dy;previous=current;
    }
  }
  _paint(){
    const ctx=this.ctx;this._queue.sort((a,b)=>(a.layer||0)-(b.layer||0)||b.depth-a.depth);
    let triangles=0,alpha=1;for(const item of this._queue){
      const opacity=item.alpha??1;if(alpha!==opacity)ctx.globalAlpha=alpha=opacity;
      if(item.type==='triangle'){const fill=this._terrainFill(item);ctx.fillStyle=fill;ctx.beginPath();
        if(item.coverEdges===true&&opacity===1)this._groundPath(item.points);
        else{ctx.moveTo(item.points[0],item.points[1]);for(let i=2;i<item.points.length;i+=2)ctx.lineTo(item.points[i],item.points[i+1]);}
        ctx.closePath();ctx.fill();
        if(typeof item.coverEdges==='number'&&opacity===1){ctx.strokeStyle=fill;ctx.lineWidth=item.coverEdges/this.pixelRatio;ctx.lineJoin='round';ctx.stroke();}
        triangles++;}
      else if(item.type==='aircraft'){ctx.drawImage(item.canvas,0,0,item.sourceWidth,item.sourceHeight,item.x,item.y,item.width,item.height);triangles+=item.triangles;}
      else if(item.type==='line'){ctx.strokeStyle=item.stroke;ctx.lineWidth=item.width;ctx.beginPath();ctx.moveTo(item.points[0],item.points[1]);ctx.lineTo(item.points[2],item.points[3]);ctx.stroke();}
      else if(item.type==='effect'){
        if(item.kind==='ring'||item.kind==='wave'){ctx.strokeStyle=item.fill;ctx.lineWidth=Math.max(.65,item.r*(item.kind==='wave'?.005:.02));ctx.beginPath();ctx.ellipse(item.x,item.y,item.r,item.r,0,0,TAU);ctx.stroke();}
        else{
          ctx.save();ctx.translate(item.x,item.y);ctx.rotate(item.angle);ctx.scale(1,item.ratio);
          if(item.kind==='debris'||item.kind==='ember'){
            ctx.fillStyle=item.fill;ctx.beginPath();ctx.moveTo(-item.r*.42,-item.r);ctx.lineTo(item.r*.55,-item.r*.35);ctx.lineTo(item.r*.28,item.r);ctx.lineTo(-item.r*.35,item.r*.7);ctx.closePath();ctx.fill();
          }else{
            const cloud=item.kind==='cloud',dust=item.kind==='dust',gradient=ctx.createRadialGradient?.(cloud?-item.r*.26:0,cloud?-item.r*.3:0,item.r*.08,0,0,item.r),tint=rgb(item.fill).map(Math.round),hot=item.kind==='core'||item.kind==='glow',fire=item.kind==='fire';
            if(gradient?.addColorStop){
              gradient.addColorStop(0,hot?'#fffbe8':item.fill);
              if(cloud){const shade=tint.map(v=>Math.round(v*.79));gradient.addColorStop(.38,`rgba(${tint.join(',')},.98)`);gradient.addColorStop(.75,`rgba(${shade.join(',')},.84)`);gradient.addColorStop(.95,`rgba(${shade.join(',')},.3)`);gradient.addColorStop(1,`rgba(${shade.join(',')},0)`);}
              else if(fire){gradient.addColorStop(.42,`rgba(${tint.join(',')},.97)`);gradient.addColorStop(.73,`rgba(${tint.join(',')},.52)`);gradient.addColorStop(1,`rgba(${tint.join(',')},0)`);}
              else{gradient.addColorStop(hot?.44:dust?.72:.6,`rgba(${tint.join(',')},${hot?.98:dust?.85:.88})`);gradient.addColorStop(1,`rgba(${tint.join(',')},0)`);}
              ctx.fillStyle=gradient;
            }else ctx.fillStyle=item.fill;
            ctx.beginPath();
            if(cloud){for(let j=0;j<=28;j++){const angle=j/28*TAU,radius=item.r*(.94+Math.sin(angle*5+item.angle)*.045+Math.sin(angle*9-item.angle*.6)*.025);if(j===0)ctx.moveTo(Math.cos(angle)*radius,Math.sin(angle)*radius);else ctx.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius);}ctx.closePath();}
            else if(fire){
              let lastX,lastY;
              for(let j=-1;j<=12;j++){
                const angle=j/12*TAU,radius=item.r*(.9+Math.sin(angle*3+item.angle*3)*.11+Math.sin(angle*5-item.angle)*.06);
                const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
                if(j===0)ctx.moveTo((lastX+x)*.5,(lastY+y)*.5);
                else if(j>0)ctx.quadraticCurveTo(lastX,lastY,(lastX+x)*.5,(lastY+y)*.5);
                lastX=x;lastY=y;
              }
              ctx.closePath();
            }
            else ctx.arc(0,0,item.r,0,TAU);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      else{ctx.fillStyle=item.fill;ctx.beginPath();ctx.ellipse(item.x,item.y,item.r,item.r*item.ratio,0,0,TAU);ctx.fill();}
    }
    ctx.globalAlpha=1;this.stats.triangles+=triangles;this.stats.drawCalls+=this._queue.length;this._queue.length=0;
  }
  _cockpit(p){
    if(!this._cockpitPanel)this._cockpitPanel=makeSoftwareCockpit(this.aircraft,this.width,this.height);
    drawSoftwareCockpit(this.ctx,this._cockpitPanel,p);
  }
  _focusPlayer(p,options){
    const id=options.playerId==null?null:String(options.playerId);if(id!==this._focusId){this._focusId=id;this._cameraReady=false;}
    const profile=typeof p.aircraft==='string'?{id:p.aircraft}:p.aircraft||this.aircraft,key=JSON.stringify([aircraftKind(profile),profile?.color]);
    if(key!==this._focusAircraftKey){this.aircraft=profile;this._plane=makeAircraft(profile);this._planeMeta=this._plane.userData;this._cockpitPanel=makeSoftwareCockpit(profile,this.width,this.height);this._focusAircraftKey=key;this._cameraReady=false;}
  }
  _camera(p,dt,options){
    const outside=isOutsideAircraft(p),mode=outside?'parachute':options.camera||'chase';
    const reset=!this._cameraReady||this._cameraMode!==mode;
    const groundOffset=p.onGround?n(this._planeMeta?.groundOffset,1.3):0;
    let fov=clamp(n(this.settings.fov,this.width<this.height?67:59),45,90),view;
    if(mode==='gunner'){
      const aim=options.gunner||{};
      view=gunshipStationPose(p,aim.seat,aim,groundOffset);fov=view.fov;
      if(this._gunshipPanel?.layout.seat!==view.station.id)this._gunshipPanel=makeSoftwareGunshipStation(view.station.id,this.width,this.height);
    }else if(mode==='cockpit'){
      view=cockpitView(p,options,groundOffset);
    }else if(outside){
      view=parachuteView(p,{...options,reducedMotion:this.settings.reducedMotion},this.width<this.height,this._parachuteOrbit??={},dt,reset);
    }else{
      view=chaseView(p,{lookX:options.lookX,lookY:options.lookY,chaseZoom:options.chaseZoom,
        aircraft:this._planeMeta?.kind||p.aircraft,width:this.width,height:this.height,mission:this.mission,
        fov,groundOffset,dt,reset,reducedMotion:this.settings.reducedMotion,cinematic:mode==='cinematic'},this._chaseOrbit??={});
    }
    if(this.camera.fov!==fov){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    this.camera.position.set(view.position.x,view.position.y,view.position.z);
    this._cameraTarget.set(view.target.x,view.target.y,view.target.z);
    if(outside)this.camera.position.y=Math.max(surfaceHeight(this.camera.position.x,this.camera.position.z,this.mission)+3.4,this.camera.position.y);
    if(view.up)this.camera.up.set(view.up.x,view.up.y,view.up.z);else this.camera.up.set(0,1,0);
    this.camera.lookAt(this._cameraTarget);applyCombatCameraKick(this.camera,options.combatKick,this.settings.reducedMotion);this._cameraReady=true;this._cameraMode=mode;this._view();
  }
  _weather(p){let factor=1;if(p.y>this._cloudBase-55&&p.y<this._cloudTop+55){const inside=Math.min(clamp((p.y-this._cloudBase+55)/130,0,1),clamp((this._cloudTop+55-p.y)/130,0,1));factor=1-inside*.92;}this._visibilityFar=mix(850,this._fogFar,factor);}
  render(sim,dt=1/60,options={}){
    if(!sim?.player||!this._plane)return;
    this._adjustResolution(options.frameSeconds);
    dt=clamp(n(dt,1/60),0,.1);this.time+=dt;this._queue.length=0;this._poolIndex=0;this.stats.triangles=this.stats.drawCalls=0;
    const p=options.player||sim.player;this._focusPlayer(p,options);this._camera(p,dt,options);this._weather(p);this._background();this._cloudLayer();this._paint();
    this._terrain(p);this._paint();this._runways(sim);this._gunshipSite();this._paint();
    this._groundReadability(p);this._environment();this._theaterScenery();this._entities(sim,dt,options.remotePlayers||[]);this._theaterBosses(sim);this._waypoints(sim);this._effects(sim,options);
    if(this._cameraMode!=='cockpit'&&this._cameraMode!=='gunner'&&!isOutsideAircraft(p)&&n(p.health,100)>0&&p.alive!==false&&!p.crashed)this._aircraft(this._plane,p,dt,true);
    this._paint();if(this._cameraMode==='cockpit')this._cockpit(p);
    if(this._cameraMode==='gunner')drawSoftwareGunshipStation(this.ctx,this._gunshipPanel,sim.crew,this.time);
    this.stats.fps=mix(this.stats.fps,dt?1/dt:60,.03);
  }
  renderMenu(time=0,aircraft={id:'avro504'},options={}){
    const profile=typeof aircraft==='string'?{id:aircraft}:aircraft,key=JSON.stringify([profile.id,profile.color]);
    if(this._mode!=='menu'||this._menuKey!==key){this.loadMission({id:'skyward-menu',biome:'countryside',aircraft:profile.id||'avro504',weather:{wind:{x:4,z:0},cloudBase:980,cloudTop:1400,timeOfDay:'sunset',fog:.000025},runways:[{x:-1700,z:3600,y:12,length:1100,width:44,heading:.45}],waypoints:[],targets:[],start:{x:0,y:420,z:0,airborne:true}},profile);this._mode='menu';this._menuKey=key;}
    const seconds=n(time),dt=clamp(seconds-n(this._lastMenuTime,seconds-1/60),.001,.06);this._lastMenuTime=seconds;this.time=seconds;const motion=this.settings.reducedMotion?0:1;
    const p={x:70*Math.sin(seconds*.012)*motion,y:440+Math.sin(seconds*.31)*1.5*motion,z:Math.sin(seconds*.008)*1600*motion,heading:-.32,pitch:.025+Math.sin(seconds*.22)*.01*motion,roll:.04+Math.sin(seconds*.27)*.025*motion,throttle:.62,engine:true,gear:/avro|camel/.test(this._planeMeta.kind)};
    const span=this._planeMeta.span||11,distance=Math.max(23,span*2.7),portrait=this.width<this.height;this.camera.fov=portrait?53:46;this.camera.updateProjectionMatrix();
    const framing=frameMenuAircraft({width:this.width,height:this.height,frame:options?.frame,aircraft:profile,pose:p,fov:this.camera.fov});
    this.camera.up.set(0,1,0);
    if(framing){this.camera.position.set(...framing.position);this.camera.lookAt(...framing.target);}
    else{this.camera.position.set(p.x+distance*.68,p.y+distance*.23,p.z+distance*.72);const shift=portrait?0:span*.76;this.camera.lookAt(p.x-.727*shift,p.y+(portrait?-span*.48:span*.05),p.z+.687*shift);}
    this._view();this._visibilityFar=19000;this._queue.length=0;this._poolIndex=0;this.stats.triangles=this.stats.drawCalls=0;this._background();this._cloudLayer();this._paint();this._terrain(p);this._paint();this._runways();this._paint();this._environment();this._aircraft(this._plane,p,dt,true);this._paint();
  }
  project(x,y,z){this.camera.updateMatrixWorld(true);const p=V.set(x,y,z).project(this.camera);return{x:(p.x*.5+.5)*this.width,y:(-.5*p.y+.5)*this.height,visible:p.z>-1&&p.z<1&&Math.abs(p.x)<1.12&&Math.abs(p.y)<1.12,depth:p.z};}
  dispose(){this._queue=[];this._drawPool=[];this._terrainMesh=null;this._terrainStream?.dispose();this._terrainCache.clear();this._plane=null;this._cockpitPanel=null;this._gunshipPanel=null;this._aircraftRaster?.dispose();}
}
