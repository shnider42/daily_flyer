import { crowdMap, deckSection, ivyMap } from './park-surfaces.mjs?v=0.16.0';
import { parkCamera, plateView } from './park-views.mjs?v=0.16.0';
import { drawScoreboard, rightCenterBoard } from './scoreboards.mjs?v=0.16.0';
import { catcherSlot, pastCatcher } from './catcher.mjs?v=0.16.0';
import { tagReach } from './tag-motion.mjs?v=0.16.0';
import { paintDiamond, soil, PLATE } from './diamond.mjs?v=0.16.0';
import { battingElbow, battingFoot, finishingSwing } from './batting-motion.mjs?v=0.16.0';
import { BASES, STRIKE_ZONE, AIM_AREA, PITCH_AIM_AREA, inStrikeZone } from './engine.mjs?v=0.16.0';
import { samplePlayerMotion, playerAppearance, playerJerseyName, playerTorsoRings, playerTorsoRadius, playerTorsoCenter, playerTorsoSurface, presentationBatter, presentationHand, presentationBrawl, presentationBallReturn, pitcherGroundOffset, brawlCamera, outfieldSeatPosition, releaseHandBlend } from './renderer.mjs?v=0.16.0';
import { getPark, resolveParkId, fieldRadius, fenceHeight, getWallSegments } from './parks.mjs?v=0.16.0';
import { getPitcher, getRoster, playerUniformName } from './rosters.mjs?v=0.16.0';
import { getExteriorProps, getLegacyExteriorProps, getOutfieldStandSurfaces } from './exterior-props.mjs?v=0.16.0';
import { broadcastShot, broadcastRevision, presentationCelebration, scoreboardRevision } from './broadcast.mjs?v=0.16.0';
import { getParkScenery, yankeeSpectator } from './park-scenery.mjs?v=0.16.0';
import { normalizeGraphicsQuality, normalizeRunnerOpacity } from './graphics-settings.mjs?v=0.16.0';
import { sheaSpectator } from './stadium-bowl.mjs?v=0.16.0';
import { presentationRunner, tagReplayShot, fieldCues, possessionFielder } from './play-presentation.mjs?v=0.16.0';

// Perspective software renderer. Geometry uses the same metres and boundaries
// as the simulation; only presentation is simplified when WebGL is unavailable.
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const mix = (a,b,t) => a+(b-a)*t;
const vec = (x=0,y=0,z=0) => ({x,y,z});
const sub = (a,b) => vec(a.x-b.x,a.y-b.y,a.z-b.z);
const dot = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
const norm = v => {const d=Math.hypot(v.x,v.y,v.z)||1;return vec(v.x/d,v.y/d,v.z/d);};
const cross = (a,b) => vec(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const TAU = Math.PI*2;
const shades = new Map();
const shade = (hex,light) => {
  let colors=shades.get(hex);if(!colors){colors=new Map();shades.set(hex,colors);}
  let color=colors.get(light);if(color)return color;
  const n=parseInt(hex.slice(1),16);color=`rgb(${Math.round(clamp(((n>>16)&255)*light,0,255))},${Math.round(clamp(((n>>8)&255)*light,0,255))},${Math.round(clamp((n&255)*light,0,255))})`;
  colors.set(light,color);return color;
};

export class CompatibilityRenderer {
  constructor(canvas,{onContextLost}={}) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
    if(!this.ctx)throw new Error('Canvas graphics are unavailable.');
    this.width=this.height=0;this.quality='auto';this.time=0;this.wasMenu=true;
    this.eye=vec(46,42,-42);this.look=vec(-4,2,40);this.fov=52;
    this.static=[];this.trail=[];this.lastTick=-1;this.crowd=[];this.frameAverage=1/60;
    this.stats={renderer:'software',drawCalls:0,triangles:0,pixelRatio:1,backgroundBuilds:0,backgroundReused:false};
    this.backgroundCanvas=null;this.backgroundContext=null;this.backgroundView=null;this.backgroundDirty=true;
    this.parkId='harbor';this.rebuildPark();this.resize();this.cameraBasis();
  }
  setPark(id){
    const parkId=resolveParkId(id);if(parkId===this.parkId)return false;
    this.parkId=parkId;this.rebuildPark();return true;
  }
  rebuildPark(){
    this.static=[];this.crowd=[];this.wallLabels=[];this.wallSurfaces=[];this.sceneryLabels=[];
    this.lastBoard='';this.boardCanvas=null;this.boardSurface=null;this.videoBoard=null;this.backgroundDirty=true;this.buildPark();
  }
  standRadius(a){
    if(Math.abs(a)<=Math.PI/4)return fieldRadius(a,this.parkId)+5;
    const corner=this.parkId!=='harbor'?fieldRadius(Math.sign(a)*Math.PI/4,this.parkId)+5:110;
    return mix(corner,this.parkId!=='harbor'?31:36,clamp((Math.abs(a)-Math.PI/4)/(Math.PI*.53),0,1));
  }
  standBase(a){return ['fenway','wrigley'].includes(this.parkId)&&Math.abs(a)<=Math.PI/4?fenceHeight(a,this.parkId)+.25:Math.abs(a)<=Math.PI/4?1.6:1.7;}
  standRows(a){if(this.parkId==='shea'||getPark(this.parkId).stadium?.openOutfield&&Math.abs(a)<=Math.PI/4+.02)return 0;return this.parkId==='fenway'&&a<=-8*Math.PI/180&&a>=-Math.PI/4?3:Math.abs(a)<=Math.PI/4?12:8;}
  setQuality(quality){
    const next=normalizeGraphicsQuality(quality),changed=next!==this.quality;this.quality=next;
    if(changed)this.rebuildPark();this.resize();return changed;
  }
  resize(){
    const w=Math.max(1,this.canvas.clientWidth||globalThis.innerWidth||800),h=Math.max(1,this.canvas.clientHeight||globalThis.innerHeight||600);
    this.deviceDpr=globalThis.devicePixelRatio||1;
    const ratio=Math.min(this.deviceDpr,this.quality==='low'?.8:this.quality==='high'?1.5:1.15);
    if(w!==this.width||h!==this.height||ratio!==this.dpr){this.width=w;this.height=h;this.dpr=ratio;this.canvas.width=Math.round(w*ratio);this.canvas.height=Math.round(h*ratio);this.ctx.setTransform(ratio,0,0,ratio,0,0);this.backgroundDirty=true;this.runnerCanvas=null;this.runnerContext=null;}
    this.stats.pixelRatio=ratio;
  }
  getDiagnostics(){return {...this.stats,width:this.canvas.width,height:this.canvas.height,backgroundCached:!!this.backgroundCanvas&&!this.backgroundDirty,sceneryItems:this.scenery?.items.length||0,runnerLayerBytes:this.runnerCanvas?this.runnerCanvas.width*this.runnerCanvas.height*4:0};}
  cameraBasis(){
    this.forward=norm(sub(this.look,this.eye));this.right=norm(cross(this.forward,vec(0,1,0)));this.up=cross(this.right,this.forward);
    this.focal=this.height/(2*Math.tan(this.fov*Math.PI/360));
  }
  cameraPoint(p){const x=-p.x-this.eye.x,y=p.y-this.eye.y,z=p.z-this.eye.z;return vec(x*this.right.x+y*this.right.y+z*this.right.z,x*this.up.x+y*this.up.y+z*this.up.z,x*this.forward.x+y*this.forward.y+z*this.forward.z);}
  screen(p){return{x:this.width/2+p.x*this.focal/p.z,y:this.height/2-p.y*this.focal/p.z,depth:p.z};}
  project(x,y,z){
    const dx=-x-this.eye.x,dy=y-this.eye.y,dz=z-this.eye.z,depth=dx*this.forward.x+dy*this.forward.y+dz*this.forward.z;
    const sx=this.width/2+(dx*this.right.x+dy*this.right.y+dz*this.right.z)*this.focal/depth,sy=this.height/2-(dx*this.up.x+dy*this.up.y+dz*this.up.z)*this.focal/depth;
    return {x:sx,y:sy,depth,visible:depth>.15&&sx>-30&&sx<this.width+30&&sy>-30&&sy<this.height+30};
  }
  polygon(points,color,stroke=null){this.static.push({points,color,stroke});}
  ground(points,color,y=.01){this.static.push({points:points.map(([x,z])=>vec(x,y,z)),color,ground:true});}
  disc(x,z,r,color,y=.02,n=20){this.ground(Array.from({length:n},(_,i)=>[x+Math.cos(i/n*TAU)*r,z+Math.sin(i/n*TAU)*r]),color,y);}
  box(x,y,z,w,h,d,color,side='#344a43'){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
    this.polygon([vec(a,y,c),vec(b,y,c),vec(b,y+h,c),vec(a,y+h,c)],color);
    this.polygon([vec(b,y,e),vec(a,y,e),vec(a,y+h,e),vec(b,y+h,e)],color);
    this.polygon([vec(a,y,e),vec(a,y,c),vec(a,y+h,c),vec(a,y+h,e)],side);
    this.polygon([vec(b,y,c),vec(b,y,e),vec(b,y+h,e),vec(b,y+h,c)],side);
    this.polygon([vec(a,y+h,c),vec(b,y+h,c),vec(b,y+h,e),vec(a,y+h,e)],color);
  }
  buildPark(){
    const park=getPark(this.parkId),palette=park.palette,stadium=park.stadium;
    this.boardPosition={x:0,y:12,z:122,width:27};
    const walls=getWallSegments(this.parkId);
    paintDiamond(this.parkId,(...args)=>this.ground(...args),(...args)=>this.disc(...args),(x,z,a,b,width,color)=>{
      const k=width/(2*Math.hypot(a-x,b-z)),dx=(b-z)*k,dz=(x-a)*k;
      this.ground([[x+dx,z+dz],[a+dx,b+dz],[a-dx,b-dz],[x-dx,z-dz]],color,.035);
    });
    this.disc(0,18.44,2.4,soil(this.parkId),.08);this.disc(0,18.44,1.1,soil(this.parkId),.21);
    for(const p of BASES.slice(1,4)){this.disc(p.x,p.z,2.3,'#bc8d65');this.ground([[p.x-.31,p.z],[p.x,p.z+.31],[p.x+.31,p.z],[p.x,p.z-.31]],'#fff0cc',.08);}
    this.ground(PLATE,'#fffae9',.04);
    this.ground([[-.31,18.36],[.31,18.36],[.31,18.52],[-.31,18.52]],'#fff2d2',.24);
    this.parkLines=[];
    const line=(a,b,color,width=1)=>this.parkLines.push({a,b,color,width});
    for(const sign of[-1,1]){
      this.box(sign*29,0,12,14,2,1,'#294c3f','#1a382e');this.box(sign*29,2.0,11,15,.22,3,'#1c3d34','#152e2b');
      this.box(sign*29,.4,10.8,13.5,.18,.65,'#8c7552','#645a41');
      for(const dx of[-6.8,6.8])this.box(sign*29+dx,0,9.6,.15,2.1,.15,'#7b8a77');
      this.box(sign*29,.85,9.6,14,.08,.08,'#89947d');
      this.box(sign*29+5,.5,10.2,.6,.6,.6,'#c16b3e','#945438');this.box(sign*29+5,1.1,10.2,.66,.05,.65,'#e5d8b8');
    }
    this.wallSurfaces=[];
    for(const [i,wall] of walls.entries()){
      this.wallSurfaces.push({segment:wall,points:[vec(wall.a.x,0,wall.a.z),vec(wall.b.x,0,wall.b.z),vec(wall.b.x,wall.height,wall.b.z),vec(wall.a.x,wall.height,wall.a.z)]});
      const pieces=Math.max(1,Math.ceil(wall.length/5));
      for(let j=0;j<pieces;j++){
        const a=vec(mix(wall.a.x,wall.b.x,j/pieces),0,mix(wall.a.z,wall.b.z,j/pieces));
        const b=vec(mix(wall.a.x,wall.b.x,(j+1)/pieces),0,mix(wall.a.z,wall.b.z,(j+1)/pieces));
        this.polygon([a,b,vec(b.x,wall.height,b.z),vec(a.x,wall.height,a.z)],wall.zone==='monster'?'#285b49':palette?.wall||(i%2?'#1f4b39':'#24553e'));
      }
      line(vec(wall.a.x,wall.height+.035,wall.a.z),vec(wall.b.x,wall.height+.035,wall.b.z),'#c5a664',1.5);
    }
    if(park.neighborhood){this.buildNeighborhood();this.buildExteriorProps();this.buildScenery();this.finalizePark();return;}
    const standRadius=a=>this.standRadius(a);
    const sharedOutfield=getOutfieldStandSurfaces(this.parkId).length>0;
    let outfieldCrowd=0;
    for(let j=0;j<(this.parkId==='shea'?0:64);j++){
      const a=-Math.PI+j/64*TAU,b=a+TAU/64,mid=(a+b)/2;
      for(let row=0;row<this.standRows(mid);row++){
        const outfield=sharedOutfield&&Math.abs(mid)<=Math.PI/4,spacing=outfield?1.15:1.7,r=standRadius(a)+row*spacing,s=standRadius(b)+row*spacing,y=this.standBase(mid)+row*(outfield?.58:.8);
        if(!outfield){
          this.polygon([vec(Math.sin(a)*r,y,Math.cos(a)*r),vec(Math.sin(b)*s,y,Math.cos(b)*s),vec(Math.sin(b)*(s+1.7),y,Math.cos(b)*(s+1.7)),vec(Math.sin(a)*(r+1.7),y,Math.cos(a)*(r+1.7))],stadium?.rowColors?.[Math.min(stadium.rowColors.length-1,Math.floor(row/2))]||(row%2?'#42584f':'#354d43'));
          this.polygon([vec(Math.sin(a)*r,y-.7,Math.cos(a)*r),vec(Math.sin(b)*s,y-.7,Math.cos(b)*s),vec(Math.sin(b)*s,y,Math.cos(b)*s),vec(Math.sin(a)*r,y,Math.cos(a)*r)],stadium?.deck||'#2b443b');
        }
        for(let k=0;k<3;k++){const angle=mix(a,b,(k+.5)/3),radius=standRadius(angle)+row*spacing+.6;this.crowd.push({...(outfield?outfieldSeatPosition(this.parkId,outfieldCrowd++):{x:Math.sin(angle)*radius,y:y+.45,z:Math.cos(angle)*radius}),color:['#c5b697','#657f8b','#a14c41','#bdb398','#31485c'][(j+row+k)%5],skin:['#cfa57e','#ad815e','#987051'][(j+k)%3]});}
      }
      if(Math.abs(mid)>Math.PI/4){
        const r=standRadius(mid)-1;
        this.polygon([vec(Math.sin(a)*r,0,Math.cos(a)*r),vec(Math.sin(b)*r,0,Math.cos(b)*r),vec(Math.sin(b)*r,1.55,Math.cos(b)*r),vec(Math.sin(a)*r,1.55,Math.cos(a)*r)],stadium?.deck||(j%3?'#795340':'#855b45'));
        line(vec(Math.sin(a)*r,1.56,Math.cos(a)*r),vec(Math.sin(b)*r,1.56,Math.cos(b)*r),'#b4ab90',2);
        if(j%4===0)this.box(Math.sin(mid)*(r+5),3,Math.cos(mid)*(r+5),2.3,3,1,'#122e28','#102821');
        if(this.parkId!=='yankee'&&Math.abs(mid)>(this.parkId==='fenway'?1.25:1.8)){const q=standRadius(mid)+8;this.polygon([vec(Math.sin(a)*(q-6),11.7,Math.cos(a)*(q-6)),vec(Math.sin(b)*(q-6),11.7,Math.cos(b)*(q-6)),vec(Math.sin(b)*(q+6),11.7,Math.cos(b)*(q+6)),vec(Math.sin(a)*(q+6),11.7,Math.cos(a)*(q+6))],'#294640');if(j%3===0)this.box(Math.sin(mid)*(q-6),1.7,Math.cos(mid)*(q-6),.2,10,.2,'#7b8b79');}
      }
    }
    if(this.parkId==='shea')for(let i=0,count=this.quality==='low'?850:this.quality==='high'?2300:1600;i<count;i++){
      this.crowd.push({...sheaSpectator(i),color:['#c5b697','#657f8b','#a14c41','#bdb398','#31485c'][i%5],skin:['#cfa57e','#ad815e','#987051'][i%3]});
    }
    if(this.parkId==='yankee')for(let i=0,count=this.quality==='low'?300:this.quality==='high'?760:530;i<count;i++){
      this.crowd.push({...yankeeSpectator(i),color:['#c5b697','#657f8b','#e6ebf1','#bdb398','#31485c'][i%5],skin:['#cfa57e','#ad815e','#987051'][i%3]});
    }
    this.skyWindows=[];
    // Harbor's water and Wrigley's rooftops own their horizons. The old generic
    // high-rise skyline belongs only to Fenway's city setting.
    for(let i=0;i<(this.parkId==='fenway'?25:0);i++){
      const x=-180+i*15,z=176+(i%4)*11,height=12+(i*13)%34;
      this.box(x,0,z,11,height,15,i%3?'#2a3d4b':'#354654','#223541');
      if(i%4===0)this.box(x+2,height,z,2,7,2,'#263d49');
      for(let row=0;row<Math.floor(height/3);row++)for(let column=0;column<3;column++)if((row*7+column+i)%3!==0){
        const a=x-3.4+column*3,y=3+row*2.6;
        this.polygon([vec(a,y,z-7.6),vec(a+.65,y,z-7.6),vec(a+.65,y+.9,z-7.6),vec(a,y+.9,z-7.6)],(i+row)%3?'#a58b5c':'#d7b574');
      }
    }
    this.floodlights=[];
    for(const [x,z]of stadium?.lights===false?[]:['fenway','wrigley'].includes(this.parkId)?[[-68,-9],[68,-9]]:[[-90,84],[90,84],[-68,-9],[68,-9]]){
      this.box(x,0,z,.5,34,.5,'#7b8178','#475950');this.box(x,33,z,8,2.5,.5,'#495b54');
      for(let row=0;row<2;row++)for(let k=0;k<5;k++){const a=x-3.3+k*1.5,y=33.3+row*1.2;this.polygon([vec(a,y,z-.28),vec(a+.9,y,z-.28),vec(a+.9,y+.8,z-.28),vec(a,y+.8,z-.28)],'#fff1c7');}
      this.floodlights.push(vec(x,34.2,z-.6));
    }
    for(const sign of[-1,1]){const a=sign*Math.PI/4,r=fieldRadius(a,this.parkId),height=this.parkId==='fenway'?(sign<0?23:18):16;this.box(Math.sin(a)*r,0,Math.cos(a)*r,.20,height,.20,stadium?.foulPole||'#e1c14f');}
    const eyeZ=this.parkId!=='harbor'?Math.max(...walls.flatMap(s=>[s.a.z,s.b.z]))+2:117;
    if(stadium&&stadium.batterEye!==false)this.box(0,.6,eyeZ,25,8.2,.8,'#142d29','#112821');
    if(this.parkId==='fenway')this.buildFenwayDetails();else if(stadium?.board){
      const b=stadium.board,w=(b.width-1.4)/2,h=(b.height-1.4)/2,z=b.z-b.depth/2-.05;
      this.boardSurface=[vec(b.x-w,b.y+h,z),vec(b.x+w,b.y+h,z),vec(b.x+w,b.y-h,z),vec(b.x-w,b.y-h,z)];
      this.boardPosition={...b,z};
      this.boardCanvas=document.createElement('canvas');this.boardCanvas.width=1024;this.boardCanvas.height=400;
      this.wallLabels=park.dimensions.map(marker=>{
        const wall=walls.find(w=>marker.angle<=Math.atan2(w.b.x,w.b.z)+1e-7)||walls.at(-1),r=fieldRadius(marker.angle,this.parkId);
        return {text:String(marker.feet),position:vec(Math.sin(marker.angle)*r-wall.normal.x*.17,Math.min(wall.height*.52,2.0),Math.cos(marker.angle)*r-wall.normal.z*.17),height:Math.min(1.1,wall.height*.55),wall};
      });
    }else{
      this.boardPosition={x:0,y:12,z:120.95,width:28.7};
    }
    if(this.parkId==='wrigley')this.buildIvyDetails();
    for(const x of stadium||['wrigley','fenway'].includes(this.parkId)?[]:[-23,0,23]){this.box(x,13,139,.13,15,.13,'#9eaa9b');this.polygon([vec(x,25,139),vec(x+3.5,24.9,139),vec(x+3.5,26.6,139),vec(x,26.7,139)],x<0?'#a94a42':x>0?'#375a76':'#e0d2ab');}
    for(let x=-17;x<=17;x+=2)line(vec(x,1.5,-16.5),vec(x,7.8,-16.5),'rgba(171,187,168,.23)',.7);
    for(let y=1.5;y<=7.8;y+=.9)line(vec(-17,y,-16.5),vec(17,y,-16.5),'rgba(171,187,168,.23)',.7);
    // The park never deforms. Reuse its paint lists and sort records when the
    // camera moves, instead of cloning every polygon on every animation frame.
    this.buildExteriorProps();this.buildScenery();this.finalizePark();
  }
  buildScenery(){
    this.scenery=getParkScenery(this.parkId,this.quality);
    const panel=rightCenterBoard(this.scenery);
    if(panel){
      const {x,y,z}=panel,w=panel.width/2,h=panel.height/2;
      const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=400;
      this.videoBoard={canvas,points:[vec(x-w,y+h,z),vec(x+w,y+h,z),vec(x+w,y-h,z),vec(x-w,y-h,z)]};
    }
    const fans=['shea','yankee','fenway'].includes(this.parkId)?crowdMap(this.parkId):null;
    const sides=this.quality==='low'?6:this.quality==='high'?10:8;
    for(const item of this.scenery.items){
      if(/^fenway-light-tower-\d-light-1$/.test(item.id))this.floodlights.push(vec(item.x,item.y,item.z-1.5));
      // The painter sorts by face center. Paint flush lettering with the
      // distance markers so a broad wall panel cannot hide part of the name.
      if(item.id==='fenway-monster-lettering'){
        this.wallLabels.push({text:item.text,position:vec(item.x,item.y,item.z),height:item.height*.9,wall:getWallSegments(this.parkId)[0]});
        continue;
      }
      const rotation=item.rotation||0,cos=Math.cos(rotation),sin=Math.sin(rotation);
      const at=(x,y,z)=>vec(item.x+x*cos+z*sin,item.y+y,item.z+z*cos-x*sin);
      const face=(points,color=item.color)=>{this.polygon(points,color);this.static.at(-1).sceneryId=item.id;};
      if(item.kind==='box'){
        const x=item.width/2,y=item.height/2,z=item.depth/2;
        face([at(-x,-y,-z),at(x,-y,-z),at(x,y,-z),at(-x,y,-z)]);
        face([at(x,-y,z),at(-x,-y,z),at(-x,y,z),at(x,y,z)],shade(item.color,.88));
        face([at(-x,-y,z),at(-x,-y,-z),at(-x,y,-z),at(-x,y,z)],shade(item.color,.76));
        face([at(x,-y,-z),at(x,-y,z),at(x,y,z),at(x,y,-z)],shade(item.color,.84));
        face([at(-x,y,-z),at(x,y,-z),at(x,y,z),at(-x,y,z)],shade(item.color,1.08));
      }else if(item.kind==='cylinder'){
        const ring=(a,y)=>at(Math.cos(a)*item.radius,y,Math.sin(a)*item.radius),top=[];
        for(let i=0;i<sides;i++){
          const a=i/sides*TAU,b=(i+1)/sides*TAU;
          face([ring(a,-item.height/2),ring(b,-item.height/2),ring(b,item.height/2),ring(a,item.height/2)],shade(item.color,.76+.23*Math.max(0,Math.cos((a+b)/2))));top.push(ring(a,item.height/2));
        }
        face(top,shade(item.color,1.08));
      }else if(item.kind==='sphere'){
        const rows=this.quality==='high'?5:4,point=(a,b)=>at(Math.cos(a)*Math.sin(b)*item.radius,Math.sin(a)*item.radius,Math.cos(a)*Math.cos(b)*item.radius);
        for(let row=0;row<rows;row++)for(let col=0;col<sides;col++){
          const a=-Math.PI/2+row*Math.PI/rows,b=a+Math.PI/rows,c=col*TAU/sides,d=c+TAU/sides;
          face([point(a,c),point(a,d),point(b,d),point(b,c)],shade(item.color,.78+row/rows*.27));
        }
      }else if(item.kind==='line'){
        // Sort narrow rails and cables with their architecture rather than
        // painting them over every nearer roof after the scene is complete.
        this.static.push({kind:'line',points:[item.a,item.b],color:item.color,radius:item.radius||.05,sceneryId:item.id});
      }else if(item.kind==='polygon'){
        this.static.push({points:item.points,color:item.color,ground:!!item.ground,sceneryId:item.id});
        if(fans&&deckSection(item))this.static.at(-1).crowdMap=fans;
      }else if(item.kind==='label'){
        const image=document.createElement('canvas');image.width=512;image.height=Math.round(clamp(512*item.height/item.width,64,256));
        const c=image.getContext('2d'),lines=String(item.text).split('\n');
        c.fillStyle=item.bg||item.color||'#254239';c.fillRect(0,0,image.width,image.height);
        c.fillStyle=item.ink||'#f1e6be';c.textAlign='center';c.textBaseline='middle';
        c.font=`bold ${Math.min(image.height/(lines.length+1),image.width/Math.max(...lines.map(line=>line.length))*.95)}px Georgia`;
        for(const [index,line] of lines.entries())c.fillText(line,image.width/2,image.height*(index+1)/(lines.length+1),image.width*.91);
        const x=item.width/2,y=item.height/2,points=[at(-x,y,0),at(x,y,0),at(x,-y,0),at(-x,-y,0)];
        this.static.push({kind:'label',points,image,color:item.bg||item.color,sceneryId:item.id});this.sceneryLabels.push(image);
      }
    }
  }
  buildExteriorProps(){
    this.exteriorProps=[...getExteriorProps(this.parkId),...getLegacyExteriorProps(this.parkId),...getOutfieldStandSurfaces(this.parkId)];
    for(const p of this.exteriorProps){
      if(p.shape==='polygon'){this.polygon(p.points,p.color);this.static.at(-1).colliderId=p.id;continue;}
      if(p.shape==='sphere'||p.shape==='ellipsoid'){
        const point=(lat,lon)=>vec(p.x+Math.cos(lat)*Math.sin(lon)*(p.radiusX??p.radius),p.y+Math.sin(lat)*(p.radiusY??p.radius),p.z+Math.cos(lat)*Math.cos(lon)*(p.radiusZ??p.radius));
        for(let row=0;row<6;row++)for(let col=0;col<10;col++){
          const a=-Math.PI/2+row*Math.PI/6,b=a+Math.PI/6,c=col*TAU/10,d=c+TAU/10;
          this.polygon([point(a,c),point(a,d),point(b,d),point(b,c)],shade(p.color,.78+row*.05));
        }
        continue;
      }
      if(p.shape==='cylinder'){
        const top=[],bottom=p.y-p.height/2,upper=p.y+p.height/2,at=(angle,y)=>vec(p.x+Math.cos(angle)*p.radius,y,p.z+Math.sin(angle)*p.radius);
        for(let i=0;i<8;i++){const a=i*TAU/8,b=(i+1)*TAU/8;this.polygon([at(a,bottom),at(b,bottom),at(b,upper),at(a,upper)],shade(p.color,.76+.23*Math.max(0,Math.cos((a+b)/2))));top.push(at(a,upper));}
        this.polygon(top,shade(p.color,1.08));continue;
      }
      const bottom=p.y-p.height/2,front=p.z-p.depth/2-.025;
      this.box(p.x,bottom,p.z,p.width,p.height,p.depth,p.color,shade(p.color,.78));
      if(p.kind==='building'){
        for(let row=0;row<Math.max(1,Math.floor(p.height/2.7));row++)for(let col=-2;col<=2;col++){
          const x=p.x+col*p.width/6,y=bottom+.94+row*2.5;
          this.polygon([vec(x-.425,y,front),vec(x+.425,y,front),vec(x+.425,y+1.12,front),vec(x-.425,y+1.12,front)],'#d0b783');
        }
        this.box(p.x,bottom,front,1.1,1.1,.04,'#525f55');
      }
      if(p.kind==='bleachers')for(let col=0,count=Math.max(1,Math.floor(p.width/1.9));col<count;col++)this.box(p.x+((col+.5)/count-.5)*p.width,p.y+p.height/2,p.z,Math.min(1.55,p.width/count-.1),.025,Math.min(1.4,p.depth-.1),'#b5b6a1');
      if(p.kind==='sign')for(const y of[-.8,.8])this.box(p.x,p.y+y,front,p.width*.88,.05,.025,'#eaddb9');
    }
  }
  finalizePark(){
    this.groundPolygons=this.static.filter(p=>p.ground);
    this.sortedPolygons=this.static.filter(p=>!p.ground);
    for(const p of this.sortedPolygons){const center=vec();for(const v of p.points){center.x+=v.x;center.y+=v.y;center.z+=v.z;}center.x/=p.points.length;center.y/=p.points.length;center.z/=p.points.length;p.center=center;p.depth=0;}
    this.backgroundDirty=true;
  }
  buildIvyDetails(){
    const image=ivyMap();
    for(const wall of getWallSegments(this.parkId)){
      const n=Math.ceil(wall.length/14);
      const at=(u,y)=>vec(mix(wall.a.x,wall.b.x,u)-wall.normal.x*.22,y,mix(wall.a.z,wall.b.z,u)-wall.normal.z*.22);
      for(let i=0;i<n;i++)this.static.push({kind:'label',image,points:[at(i/n,wall.height),at((i+1)/n,wall.height),at((i+1)/n,0),at(i/n,0)]});
    }
    for(const side of[-1,1])for(let i=0;i<5;i++){
      const x=side*(42+i*12),z=125-i*8,h=8+i%3*1.3;
      for(let col=0;col<3;col++)this.box(x-3+col*3,h-3,z-6.1,1.2,1.7,.08,'#304544');
    }
    this.boardSurface=[vec(-14.35,17.6,120.95),vec(14.35,17.6,120.95),vec(14.35,6.4,120.95),vec(-14.35,6.4,120.95)];
    this.boardCanvas=document.createElement('canvas');this.boardCanvas.width=1024;this.boardCanvas.height=400;
    this.wallLabels=getPark(this.parkId).dimensions.map(marker=>{
      const wall=getWallSegments(this.parkId).find(w=>marker.angle<=Math.atan2(w.b.x,w.b.z)+1e-7);
      const r=fieldRadius(marker.angle,this.parkId);
      return {text:String(marker.feet),position:vec(Math.sin(marker.angle)*r,1.3,Math.cos(marker.angle)*r),height:1.1,wall};
    });
  }
  buildNeighborhood(){
    const park=getPark(this.parkId),style=park.style;this.floodlights=[];this.wallLabels=[];
    for(const wall of getWallSegments(this.parkId)){
      const count=Math.ceil(wall.length/(style==='backyard'?.8:4));
      for(let i=0;i<=count;i++){const t=i/count,x=mix(wall.a.x,wall.b.x,t),z=mix(wall.a.z,wall.b.z,t);this.box(x,0,z,.1,wall.height+.3,.12,style==='backyard'?'#c2af86':'#899285');}
      if(style==='schoolyard'&&wall.height>3)for(let y=.5;y<wall.height;y+=.5)this.parkLines.push({a:vec(wall.a.x,y,wall.a.z-.05),b:vec(wall.b.x,y,wall.b.z-.05),color:'#c79577',width:.8});
    }
    for(const side of[-1,1])for(let row=0;row<3;row++){
      this.box(side*(39+row),.5+row*.48,4,1.1,.15,9,'#879789');
      for(let i=0;i<4;i++)this.crowd.push({x:side*(39+row),y:1.1+row*.48,z:1+i*2,color:['#aa6557','#7393a3','#d4be88'][i%3],skin:'#bf916e'});
    }
    if(style==='backyard'){
      for(let i=0;i<5;i++){
        const x=-70+i*34,z=108+i%2*9;for(const dx of[-6,6])this.box(x+dx,1.8,z-6.6,2.4,2.1,.12,'#4c6268');
      }
      for(const x of[57,72])this.box(x,0,90,.12,5,.12,'#8c8d78');this.parkLines.push({a:vec(57,4.4,90),b:vec(72,4.4,90),color:'#d0c7ad',width:1});
      for(let i=0;i<5;i++)this.box(59+i*2.6,2.8,90,.95,1.6,.035,['#d5c18e','#7393a3','#ab6657'][i%3]);
    }else if(style==='sandlot'){
      for(let i=0;i<4;i++)this.box(40+i*10,1,109.9,6,8,.15,'#4c5b57');
      for(const z of[125,130])this.box(-25,.10,z,105,.16,.16,'#4d5148');for(let x=-78;x<27;x+=2)this.box(x,0,127.5,.35,.15,7,'#776957');
    }else{
      for(let i=0;i<12;i++)for(const y of[2.6,7.6])this.box(10-i*5.6,y,104.9,2.5,2.7,.15,'#547277');
      this.ground([[50,29],[76,29],[76,61],[50,61]],'#696f6b',.02);
      for(const z of[33,57]){this.box(63,0,z,.2,4.6,.2,'#84938b');this.box(63,3.4,z,2.8,1.8,.12,'#d2d4ba');this.box(63,3.6,z-.5,.9,.07,.8,'#a65c3d');}
      for(const x of[-62,-75])this.box(x,0,68,.2,4.2,.2,'#5b7974');this.box(-68.5,4.2,68,13.4,.16,.16,'#607e75');
      for(const x of[-65,-71]){this.box(x,1.1,68,2,.15,.7,'#867451');for(const dx of[-.8,.8])this.box(x+dx,1.1,68,.035,3.1,.035,'#9aab9e');}
    }
    const z=fieldRadius(0,this.parkId)+7;this.boardPosition={x:0,y:6.2,z:z-.3,width:16};
    for(const sign of[-1,1]){const a=sign*Math.PI/4,r=fieldRadius(a,this.parkId);this.box(Math.sin(a)*r,0,Math.cos(a)*r,.15,8,.15,'#e1c14f');}
  }
  buildFenwayDetails(){
    const walls=getWallSegments(this.parkId),monster=walls[0];
    const at=(wall,t,y,offset=0)=>vec(mix(wall.a.x,wall.b.x,t)+wall.normal.x*offset,y,mix(wall.a.z,wall.b.z,t)+wall.normal.z*offset);
    const line=(a,b,color,width=1)=>this.parkLines.push({a,b,color,width});
    for(let i=0;i<=25;i++)line(at(monster,i/25,.10,-.03),at(monster,i/25,monster.height-.05,-.03),'#1c4638',.7);
    for(const y of[6.1,9.65])line(at(monster,0,y,-.04),at(monster,1,y,-.04),'#3d715a',.8);
    line(at(monster,0,monster.height+.5,1.6),at(monster,1,monster.height+.5,1.6),'#b2b89a',1);
    for(let i=0;i<=22;i++)line(at(monster,i/22,monster.height,1.6),at(monster,i/22,monster.height+.6,1.6),'#81997d',.8);
    const urban=[at(monster,0,.005,10),at(monster,1,.005,10),at(monster,1,.005,37),at(monster,0,.005,37)];this.polygon(urban,'#4e5548');
    for(let i=0;i<5;i++){
      const p=at(monster,.10+i*.18,0,17),h=8.4+(i%2)*2.1;
      for(let j=0;j<3;j++)this.box(p.x-4+j*4,h-3.4,p.z-5.6,1.2,1.8,.12,'#263a32');
    }
    for(const wall of walls.filter(w=>w.zone==='bullpen')){
      const a=at(wall,.10,.04,1.3),b=at(wall,.90,.04,1.3),c=at(wall,.90,.04,5.4),d=at(wall,.10,.04,5.4);this.polygon([a,b,c,d],'#a58d68');
      for(const[p,q]of[[a,b],[b,c],[c,d],[d,a]])line(vec(p.x,1.55,p.z),vec(q.x,1.55,q.z),'#85a186',1);
      for(const t of[.14,.86]){const p=at(wall,t,.1,3.3);this.disc(p.x,p.z,.8,'#b49369',.15);}
      const p=at(wall,.5,.55,5);this.box(p.x,.55,p.z,5,.17,.55,'#2a503f');
    }
    this.wallLabels=getPark(this.parkId).dimensions.map(marker=>{
      const wall=walls.find(w=>marker.angle<=Math.atan2(w.b.x,w.b.z)+1e-7)||walls.at(-1),r=fieldRadius(marker.angle,this.parkId);
      return {text:String(marker.feet),position:vec(Math.sin(marker.angle)*r-wall.normal.x*.15,Math.min(wall.height*.55,2),Math.cos(marker.angle)*r-wall.normal.z*.15),height:Math.min(1.2,wall.height*.65),wall};
    });
    this.wallLabels.push({text:'FENWAY PARK',position:at(monster,.73,8.2,-.15),height:1.8,wall:monster});
    const center=.46,half=13/monster.length,top=5.5,bottom=.8;
    this.boardSurface=[at(monster,center-half,top,-.2),at(monster,center+half,top,-.2),at(monster,center+half,bottom,-.2),at(monster,center-half,bottom,-.2)];
    this.boardCanvas ||= document.createElement('canvas');this.boardCanvas.width=1024;this.boardCanvas.height=400;this.lastBoard='';
  }
  updateManualBoard(state){
    const key=scoreboardRevision(state);
    if(this.lastBoard===key)return;this.lastBoard=key;
    drawScoreboard(this.boardCanvas.getContext('2d'),this.parkId,state);
    if(this.videoBoard)drawScoreboard(this.videoBoard.canvas.getContext('2d'),this.parkId,state,true);
  }
  drawSurface(image,points){
    const p=points.map(v=>this.project(v.x,v.y,v.z));if(p.some(v=>v.depth<=.15))return;
    // In portrait the Monster scoreboard can sit wholly to the left of the
    // picture. Do not rasterize two large, transformed images for an invisible sign.
    if(p.every(v=>v.x<0)||p.every(v=>v.x>this.width)||p.every(v=>v.y<0)||p.every(v=>v.y>this.height))return;
    const c=this.ctx,w=image.width,h=image.height,uv=[[0,0],[w,0],[w,h],[0,h]];
    for(const indices of[[0,1,2],[0,2,3]]){
      const a=p[indices[0]],b=p[indices[1]],d=p[indices[2]],[u0,v0]=uv[indices[0]],[u1,v1]=uv[indices[1]],[u2,v2]=uv[indices[2]];
      const denominator=(u1-u0)*(v2-v0)-(u2-u0)*(v1-v0);
      const m11=((b.x-a.x)*(v2-v0)-(d.x-a.x)*(v1-v0))/denominator,m12=((b.y-a.y)*(v2-v0)-(d.y-a.y)*(v1-v0))/denominator;
      const m21=((d.x-a.x)*(u1-u0)-(b.x-a.x)*(u2-u0))/denominator,m22=((d.y-a.y)*(u1-u0)-(b.y-a.y)*(u2-u0))/denominator;
      c.save();c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(d.x,d.y);c.closePath();c.clip();
      c.transform(m11,m12,m21,m22,a.x-m11*u0-m21*v0,a.y-m12*u0-m22*v0);c.drawImage(image,0,0);c.restore();
    }
  }
  drawParkSigns(state){
    if(!this.boardSurface||!this.boardCanvas)return;
    this.updateManualBoard(state);
    if(this.eye.z>this.boardSurface[0].z)return;
    this.drawSurface(this.boardCanvas,this.boardSurface);
    if(this.videoBoard)this.drawSurface(this.videoBoard.canvas,this.videoBoard.points);
    const c=this.ctx;
    for(const label of this.wallLabels){
      const p=label.position,q=this.project(p.x,p.y,p.z);if(!q.visible)continue;
      const edge=this.project(p.x+label.wall.b.x-label.wall.a.x,p.y,p.z+label.wall.b.z-label.wall.a.z),size=clamp(this.focal/q.depth*label.height,3,26);
      c.save();c.translate(q.x,q.y);c.rotate(Math.atan2(edge.y-q.y,edge.x-q.x));c.font=`bold ${size}px ${label.text.length>4?'Georgia':'Arial'}`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#e5e4bd';c.fillText(label.text,0,0);c.restore();
    }
  }
  clip(points){
    const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],insideA=a.z>=.15,insideB=b.z>=.15;if(insideA)out.push(a);if(insideA!==insideB){const t=(.15-a.z)/(b.z-a.z);out.push(vec(mix(a.x,b.x,t),mix(a.y,b.y,t),.15));}}
    return out;
  }
  drawPolygon(points,color,stroke){
    const p=this.clip(points.map(v=>this.cameraPoint(v)));if(p.length<3)return;
    const q=p.map(v=>this.screen(v));
    if(q.every(v=>v.x<0)||q.every(v=>v.x>this.width)||q.every(v=>v.y<0)||q.every(v=>v.y>this.height))return;
    const c=this.ctx;c.beginPath();q.forEach((v,i)=>i?c.lineTo(v.x,v.y):c.moveTo(v.x,v.y));c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.6;c.stroke();}
  }
  line(a,b,color,width=1){const A=this.cameraPoint(a),B=this.cameraPoint(b);if(A.z<.15||B.z<.15)return;const p=this.screen(A),q=this.screen(B),c=this.ctx;c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}
  paintEnvironment(state){
    const c=this.ctx,w=this.width,h=this.height,palette=getPark(this.parkId).palette,sky=c.createLinearGradient(0,0,0,h*.7);sky.addColorStop(0,palette?.sky||'#14243e');sky.addColorStop(.48,palette?.sky||'#49566b');sky.addColorStop(.83,palette?.horizon||'#b3958a');sky.addColorStop(1,palette?.horizon||'#d1ac93');c.fillStyle=sky;c.fillRect(0,0,w,h);
    const stars=['fenway','harbor'].includes(this.parkId)?this.quality==='low'?20:55:0;
    for(let i=0;i<stars;i++){const a=i*2.399963,q=this.project(Math.sin(a)*380,85+(i*47)%180,Math.cos(a)*380);if(q.visible){c.fillStyle='rgba(229,235,238,.48)';c.fillRect(q.x,q.y,i%6===0?1.5:1,i%6===0?1.5:1);}}
    // Coplanar paint follows construction order: grass, dirt, then chalk/bases.
    // Sorting a grass strip by its centre could otherwise erase the infield.
    for(const p of this.groundPolygons)this.drawPolygon(p.points,p.color,p.stroke);
    const all=this.sortedPolygons;
    for(const p of all)p.depth=this.cameraPoint(p.center).z;
    all.sort((a,b)=>b.depth-a.depth);
    for(const p of all)if(p.depth>0){
      if(p.kind==='label')this.drawSurface(p.image,p.points);
      else if(p.kind==='line')this.line(p.points[0],p.points[1],p.color,clamp(this.focal/p.depth*p.radius*2,.55,10));
      else {
        this.drawPolygon(p.points,p.color,p.stroke);
        if(p.crowdMap)this.drawSurface(p.crowdMap,[p.points[3],p.points[2],p.points[1],p.points[0]]);
      }
    }
    for(const p of this.parkLines)this.line(p.a,p.b,p.color,p.width);
    // Separate crowd sprites have no depth buffer. Intersect the sight line
    // with the Monster before placing a distant spectator on its face.
    const monster=this.parkId==='fenway'?getWallSegments(this.parkId)[0]:null;
    const eye=this.eye,ex=-eye.x;
    const toWall=monster && ((monster.a.x-ex)*monster.normal.x+(monster.a.z-eye.z)*monster.normal.z);
    for(const p of this.crowd){
      const q=this.project(p.x,p.y,p.z);if(!q.visible)continue;
      if(monster && p.x<0){
        const dx=p.x-ex,dz=p.z-eye.z;
        const t=toWall/(dx*monster.normal.x+dz*monster.normal.z);
        if(t>0 && t<1 && eye.y+t*(p.y-eye.y)<monster.height){
          const x=ex+dx*t;
          if(x>=monster.a.x && x<=monster.b.x)continue;
        }
      }
      const r=clamp(this.focal/q.depth*.28,.45,3.5);c.fillStyle=p.seatColor||'#23473f';c.fillRect(q.x-r*1.3,q.y-r*1.1,r*2.6,r*2.2);c.fillStyle=p.color;c.fillRect(q.x-r,q.y-r*1.4,r*2,r*2.5);c.fillStyle=p.skin;c.beginPath();c.arc(q.x,q.y-r*1.8,Math.max(.45,r*.60),0,TAU);c.fill();}
    for(const light of this.floodlights){const q=this.project(light.x,light.y,light.z);if(!q.visible)continue;const r=clamp(this.focal/q.depth*5,6,75),glow=c.createRadialGradient(q.x,q.y,0,q.x,q.y,r);glow.addColorStop(0,'rgba(255,239,194,.25)');glow.addColorStop(1,'rgba(255,239,194,0)');c.fillStyle=glow;c.fillRect(q.x-r,q.y-r,r*2,r*2);}
    this.drawParkSigns(state);
    const position=this.boardPosition||{x:0,y:12,z:122,width:27},board=this.project(position.x,position.y,position.z),boardWidth=this.focal*position.width/board.depth;
    if(!this.boardSurface&&board.visible&&boardWidth>14){c.fillStyle='#0f3027';c.fillRect(board.x-boardWidth/2,board.y-boardWidth*.19,boardWidth,boardWidth*.38);c.textAlign='center';c.fillStyle='#f1dfae';c.font=`bold ${Math.max(4,boardWidth*.085)}px Georgia`;c.fillText(getPark(this.parkId).shortName,board.x,board.y-boardWidth*.065);c.font=`${Math.max(4,boardWidth*.07)}px monospace`;c.fillText(state?`${getRoster(0,state).abbrev} ${state.score[0]}   ${getRoster(1,state).abbrev} ${state.score[1]}`:'GOOD EVENING, BASEBALL',board.x,board.y+boardWidth*.065);}
  }
  drawEnvironment(state){
    const view=[this.eye.x,this.eye.y,this.eye.z,this.look.x,this.look.y,this.look.z,this.fov,this.width,this.height,this.dpr];
    const boardKey=scoreboardRevision(state);
    const moved=!!this.backgroundView&&view.some((value,index)=>value!==this.backgroundView[index]);
    if(moved){
      // Moving cameras draw directly. Copying a freshly repainted full-size
      // layer every frame would add a needless bitmap resolve during fielding.
      this.paintEnvironment(state);this.backgroundView=view;this.backgroundDirty=true;
      this.stats.backgroundBuilds++;this.stats.backgroundReused=false;return;
    }
    const changed=this.backgroundDirty||!this.backgroundView||boardKey!==this.backgroundBoard;
    this.stats.backgroundReused=!changed;
    if(changed){
      if(!this.backgroundCanvas){this.backgroundCanvas=document.createElement('canvas');this.backgroundContext=this.backgroundCanvas.getContext('2d',{alpha:false});}
      const layer=this.backgroundCanvas;
      if(layer.width!==this.canvas.width||layer.height!==this.canvas.height){layer.width=this.canvas.width;layer.height=this.canvas.height;this.backgroundContext.setTransform(this.dpr,0,0,this.dpr,0,0);}
      const front=this.ctx;
      try{this.ctx=this.backgroundContext;this.paintEnvironment(state);}finally{this.ctx=front;}
      this.backgroundView=view;this.backgroundBoard=boardKey;this.backgroundDirty=false;this.stats.backgroundBuilds++;
    }
    this.ctx.drawImage(this.backgroundCanvas,0,0,this.width,this.height);
  }
  drawRunner(actor,state,home,facing,opacity){
    if(opacity>=1)return this.person(actor,state,home,'runner',facing);
    const foot=this.project(actor.x,0,actor.z);if(foot.depth<.15)return;
    const scale=this.focal/Math.max(.2,foot.depth),left=Math.max(0,Math.floor(foot.x-scale*2.2-4)),top=Math.max(0,Math.floor(foot.y-scale*3.2-4));
    const right=Math.min(this.width,Math.ceil(foot.x+scale*2.2+4)),bottom=Math.min(this.height,Math.ceil(foot.y+scale*.8+4));
    const width=right-left,height=bottom-top;if(width<=0||height<=0)return;
    // Composite the completed person once. Per-limb alpha would make the many
    // overlapping jersey/head surfaces progressively opaque again.
    if(!this.runnerCanvas){this.runnerCanvas=document.createElement('canvas');this.runnerCanvas.width=this.runnerCanvas.height=1;this.runnerContext=this.runnerCanvas.getContext('2d');}
    const layer=this.runnerCanvas,context=this.runnerContext,ratio=this.dpr||1;
    const pixelWidth=Math.ceil(width*ratio),pixelHeight=Math.ceil(height*ratio);
    if(layer.width<pixelWidth)layer.width=Math.min(this.canvas.width,Math.ceil(pixelWidth/32)*32);
    if(layer.height<pixelHeight)layer.height=Math.min(this.canvas.height,Math.ceil(pixelHeight/32)*32);
    context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,layer.width,layer.height);
    context.setTransform(ratio,0,0,ratio,-left*ratio,-top*ratio);
    const front=this.ctx;let hands;
    try{this.ctx=context;hands=this.person(actor,state,home,'runner',facing);}finally{this.ctx=front;}
    const alpha=Number.isFinite(front.globalAlpha)?front.globalAlpha:1;
    front.save();front.globalAlpha=alpha*opacity;
    try{front.drawImage(layer,0,0,width*ratio,height*ratio,left,top,width,height);}finally{front.restore();front.globalAlpha=alpha;}
    return hands;
  }
  person(actor,state,home,role='fielder',facing=0){
    const ground=pitcherGroundOffset(state,role,actor),returning=role==='pitcher'||role==='catcher'?presentationBallReturn(state):null;
    const swipe=tagReach(state,actor);
    const originX=actor.x+(swipe?.plantX||0),originZ=actor.z+(swipe?.plantZ||0);
    const c=this.ctx,foot=this.project(originX,ground?.228:0,originZ);if(foot.depth<.15)return;
    const projectedScale=this.focal/Math.max(.2,foot.depth),scale=clamp(projectedScale,0,180);
    // Include the whole animated body/bat, not just the feet, in the cull.
    if(foot.depth>2&&(foot.x+projectedScale*1.8<0||foot.x-projectedScale*1.8>this.width||foot.y+projectedScale*.5<0||foot.y-projectedScale*3.1>this.height))return;
    const moving=!!actor.moving||Math.hypot(actor.x-(actor.prevX??actor.x),actor.z-(actor.prevZ??actor.z))>.001;
    const p=samplePlayerMotion(state,role,{moving,actor,index:actor.number||0,facing});
    const hand=presentationHand(state,role,actor),lefty=hand==='L',throwingHand=lefty?'left':'right',gloveHand=lefty?'right':'left';
    const appearance=playerAppearance(actor),physique=appearance.physique,jersey=role==='umpire'?'#38454b':appearance.jersey||(home?'#eee3c8':'#b74a46'),cap=role==='umpire'?'#263239':appearance.cap||(home?'#234c3b':'#233c55'),skin=appearance.skin,pants=appearance.pants||(home?'#e6dfcc':'#d4d6d0');
    const rotateX=(v,a)=>vec(v.x,v.y*Math.cos(a)-v.z*Math.sin(a),v.y*Math.sin(a)+v.z*Math.cos(a));
    const rotateY=(v,a)=>vec(v.x*Math.cos(a)+v.z*Math.sin(a),v.y,v.z*Math.cos(a)-v.x*Math.sin(a));
    const rotateZ=(v,a)=>vec(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a),v.z);
    const add=(a,b)=>vec(a.x+b.x,a.y+b.y,a.z+b.z);
    const world=v=>{v=rotateY(v,facing);return vec(originX-v.x,v.y+ground,originZ+v.z);};
    const body=v=>world(add(rotateX(rotateZ(vec(v.x*appearance.build,v.y*appearance.height,v.z*appearance.build),p.roll||0),p.lean),vec(p.hipX||0,(.93+p.hipY)*appearance.height,p.hipZ||0)));
    const torso=v=>body(rotateY(v,p.twist));
    const toTorso=point=>{
      let local=rotateY(vec(originX-point.x,point.y-ground,point.z-originZ),-facing);
      local=rotateZ(rotateX(sub(local,vec(p.hipX||0,(.93+p.hipY)*appearance.height,p.hipZ||0)),-p.lean),-(p.roll||0));
      return rotateY(vec(local.x/appearance.build,local.y/appearance.height,local.z/appearance.build),-p.twist);
    };
    const tagTarget=swipe?toTorso(swipe):null;
    const pieces=[],stroke=(a,b,color,width,endWidth=width)=>pieces.push({kind:'line',a,b,color,width,endWidth,depth:(this.cameraPoint(a).z+this.cameraPoint(b).z)/2});
    const poly=(points,color)=>pieces.push({kind:'poly',points,color,depth:points.reduce((v,q)=>v+this.cameraPoint(q).z,0)/points.length});
    const shadowRadius=Math.max(2,scale*(p.slide?.70:.40));c.save();c.translate(foot.x,foot.y);c.scale(1,.32);const shadow=c.createRadialGradient(0,0,0,0,0,shadowRadius);shadow.addColorStop(0,'rgba(10,25,18,.31)');shadow.addColorStop(1,'rgba(10,25,18,0)');c.fillStyle=shadow;c.beginPath();c.arc(0,0,shadowRadius,0,TAU);c.fill();c.restore();
    if((role==='runner'||actor.brawlSide!==undefined)&&(p.slide||moving)){for(let i=0;i<(p.slide?7:3);i++){const age=((state?.time||0)*2.5+i*.29+(actor.number||1)*.37)%1,a=i*2.39996,q=this.project(actor.x+Math.sin(a)*age*(p.slide?.8:.22),.06+Math.sin(age*Math.PI)*.17,actor.z+Math.cos(a)*age*(p.slide?.8:.22)),radius=Math.max(1,scale*(.05+age*.11));c.fillStyle=`rgba(201,165,123,${(1-age)*.19})`;c.beginPath();c.ellipse(q.x,q.y,radius,radius*.55,0,0,TAU);c.fill();}}
    if(appearance.wheelchair){
      // The chair frame is fixed to the ground while the torso can wind up.
      for(const side of[-1,1]){
        const wheel=world(vec(side*.38,.41,.05)),q=this.project(wheel.x,wheel.y,wheel.z);
        c.strokeStyle='#263539';c.lineWidth=Math.max(2,scale*.07);c.beginPath();c.ellipse(q.x,q.y,Math.max(2,scale*.19),Math.max(2,scale*.38),0,0,TAU);c.stroke();
        c.strokeStyle='#a9b7ae';c.lineWidth=Math.max(.7,scale*.018);c.beginPath();c.ellipse(q.x,q.y,Math.max(1,scale*.14),Math.max(1,scale*.29),0,0,TAU);c.stroke();
        this.line(world(vec(side*.29,.65,-.10)),world(vec(side*.29,.95,-.1)),'#7c919a',Math.max(1,scale*.05));
      }
      this.line(world(vec(-.28,.58,0)),world(vec(.28,.58,0)),'#305f8a',Math.max(2,scale*.13));
      this.line(world(vec(-.28,.80,-.20)),world(vec(.28,.80,-.20)),'#305f8a',Math.max(2,scale*.32));
    }
    const hands={},elbows={};
    const batting=role==='batter' && p.batVisible;
    const batPoint=length=>add(vec(p.batX,p.batHeight,p.batReach),
      rotateX(rotateY(rotateZ(vec(0,length,0),p.bat[2]),p.bat[1]),p.bat[0]));
    if(batting){
      for(const [from,to,a,b,color] of [[0,.02,.066,.066,'#c5a374'],[.018,.205,.042,.042,'#45322b'],[.205,.55,.043,.069,'#d9ac72'],[.55,.58,.070,.072,cap],[.58,.92,.072,.075,'#d9ac72']]){
        stroke(torso(batPoint(from)),torso(batPoint(to)),color,a,b);
      }
    }
    for(const side of[-1,1]){
      const name=side<0?'right':'left',hip=vec(side*.125,0,role==='batter'?side*.06*(lefty?-1:1):0);
      const leg=v=>rotateX(rotateY(rotateZ(v,p[name+'LegOut']),p[name+'LegTurn']),p[name+'Hip']);
      const lowerLeg=v=>leg(rotateX(v,p[name+'Knee']));
      const foot=batting&&!appearance.wheelchair ? battingFoot(p,appearance,side,lefty) : null;
      const knee=foot?.knee??add(hip,leg(vec(0,-.43,0))),ankle=foot?.ankle??add(knee,lowerLeg(vec(0,-.40,0)));
      const toe=add(ankle,foot?rotateZ(rotateX(rotateY(rotateX(vec(0,-.055,.16),foot.pitch),foot.turn),-p.lean),-p.roll):lowerLeg(vec(0,-.055,.16)));
      stroke(body(hip),body(knee),pants,.226*physique.thigh,.18*physique.thigh);
      stroke(body(knee),body(ankle),appearance.highSocks?appearance.sockColor||cap:pants,.18*physique.calf,.125*physique.calf);
      if(appearance.highSocks)for(const t of[.16,.25]){
        const stripe=vec(mix(knee.x,ankle.x,t),mix(knee.y,ankle.y,t),mix(knee.z,ankle.z,t)+.07*physique.calf);
        stroke(body(add(stripe,vec(-.073*physique.calf,0,0))),body(add(stripe,vec(.073*physique.calf,0,0))),appearance.trim||pants,.017);
      }
      stroke(body(ankle),body(toe),'#27332f',.13,.155);
      stroke(body(add(ankle,vec(0,-.045,0))),body(add(toe,vec(0,-.025,0))),'#17221f',.13,.15);
      if(role==='catcher')stroke(body(add(knee,vec(0,-.04,.08*physique.calf))),body(add(ankle,vec(0,.04,.08*physique.calf))),cap,.17*physique.calf);
      const shoulder=vec(side*.255,.46,0),armTransform=v=>rotateX(rotateZ(v,p[name+'Spread']),p[name+'Arm']);
      let elbow=add(shoulder,armTransform(vec(0,-.29,0)));
      let hand=add(elbow,armTransform(rotateX(vec(0,-.285,0),p[name+'Elbow'])));
      const taggingHand=tagTarget&&name===gloveHand;
      const receivingHand=p.pocket?.weight>0&&name===gloveHand;
      const releaseAge=role==='pitcher'&&state?.pitch?state.time-state.pitch.releaseAt:-100;
      const releaseWeight=name===throwingHand&&releaseAge>-.15&&releaseAge<.14?releaseHandBlend(releaseAge):0;
      const throwing=name===throwingHand&&actor.id===state?.play?.fielder&&state?.play?.stage==='throw'&&state.play.throw?.kind!=='carry'&&state.time-(state.play.throw.startedAt??state.time)<.05;
      const returnWeight=returning?(role==='pitcher'&&name===gloveHand&&returning.progress>.62?smooth((returning.progress-.62)/.38):role==='catcher'&&name===throwingHand&&returning.progress<.12?1-smooth(returning.progress/.12):0):0;
      const topHand=name===throwingHand,gripWeight=topHand?p.batTopGripWeight:1;
      if(role==='batter'&&p.batVisible&&gripWeight>0||taggingHand||receivingHand||releaseWeight>0||throwing||returnWeight>0){
        if(taggingHand)hand=vec(mix(hand.x,tagTarget.x,swipe.weight),mix(hand.y,tagTarget.y,swipe.weight),mix(hand.z,tagTarget.z,swipe.weight));
        else if(receivingHand){
          const target=toTorso(p.pocket),w=p.pocket.weight;
          hand=vec(mix(hand.x,target.x,w),mix(hand.y,target.y,w),mix(hand.z,target.z,w));
        }
        else if(returnWeight>0){const target=toTorso(role==='pitcher'?returning.end:returning.start);hand=vec(mix(hand.x,target.x,returnWeight),mix(hand.y,target.y,returnWeight),mix(hand.z,target.z,returnWeight));}
        else if(releaseWeight>0){
          const current=torso(hand),start=state.pitch.start;
          hand=toTorso({x:mix(current.x,start.x,releaseWeight),y:mix(current.y,start.y,releaseWeight),z:mix(current.z,start.z,releaseWeight)});
        }else if(throwing)hand=toTorso(state.play.throw.from);
        else{
          const target=batPoint(topHand?p.batTopGrip:.055);
          hand=vec(mix(hand.x,target.x,gripWeight),mix(hand.y,target.y,gripWeight),mix(hand.z,target.z,gripWeight));
          if(p.routineHand&&topHand)hand=vec(mix(hand.x,p.routineHand[0],p.routineHandWeight),mix(hand.y,p.routineHand[1],p.routineHandWeight),mix(hand.z,p.routineHand[2],p.routineHandWeight));
        }
        const delta=sub(hand,shoulder),length=Math.hypot(delta.x,delta.y,delta.z),stretch=clamp(length/.572,1,1.65),upper=.29*stretch,lower=.285*stretch,distance=clamp(length,.04,.572*stretch),direction=norm(delta),plane=batting?vec(...battingElbow(p,topHand,side)):vec(side,.15,-.25),along=dot(plane,direction),bend=norm(sub(plane,vec(direction.x*along,direction.y*along,direction.z*along))),cos=clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1),sin=Math.sqrt(1-cos*cos);
        elbow=add(shoulder,vec(upper*(direction.x*cos+bend.x*sin),upper*(direction.y*cos+bend.y*sin),upper*(direction.z*cos+bend.z*sin)));
        if(taggingHand||receivingHand){const reach=norm(sub(hand,elbow));hand=add(elbow,vec(reach.x*lower,reach.y*lower,reach.z*lower));}
      }
      hands[name]=torso(hand);
      elbows[name]=torso(elbow);
      if(releaseWeight===1)hands[name]={...state.pitch.start};
      if(throwing)hands[name]={...state.play.throw.from};
      const sleeve=vec(mix(shoulder.x,elbow.x,.17/.29),mix(shoulder.y,elbow.y,.17/.29),mix(shoulder.z,elbow.z,.17/.29));
      const sleeveSkin=appearance.sleeveSide===name?appearance.sleeveColor||cap:skin;
      stroke(torso(shoulder),torso(sleeve),jersey,.205*physique.upperArm,.166*physique.upperArm);stroke(torso(sleeve),torso(elbow),sleeveSkin,.115*physique.upperArm,.105*physique.upperArm);stroke(torso(elbow),hands[name],sleeveSkin,.125*physique.forearm,.088*physique.forearm);
      if(!actor.celebration&&(role==='batter'||role==='runner'))stroke(torso(add(hand,vec(0,.025,0))),torso(hand),'#eeeadd',.095,.10);
    }
    const frontDepth=this.cameraPoint(torso(vec(0,.3,playerTorsoSurface(physique,0,.3)))).z,backDepth=this.cameraPoint(torso(vec(0,.3,playerTorsoSurface(physique,0,.3,-1)))).z,faceFront=frontDepth<backDepth,faceZ=playerTorsoSurface(physique,0,.3,faceFront?1:-1);
    const rings=playerTorsoRings(physique);
    const ringPoints=rings.map(([y,r])=>Array.from({length:10},(_,j)=>{const a=j/10*TAU;return torso(vec(Math.cos(a)*r,y,Math.sin(a)*r*.67*physique.depth+playerTorsoCenter(physique,y)));}));
    for(let row=0;row<rings.length-1;row++)for(let j=0;j<10;j++){
      const a=j/10*TAU,b=(j+1)/10*TAU,next=(j+1)%10,light=.79+.21*Math.cos((a+b)/2+.7);
      poly([ringPoints[row][j],ringPoints[row][next],ringPoints[row+1][next],ringPoints[row+1][j]],shade(jersey,light));
    }
    // A separate hip contour makes a full lower body distinct from a tapered
    // chest even when the two players have the same legacy height/build.
    const hipRings=[[-.085,.165],[.055,.193]].map(([y,r])=>Array.from({length:10},(_,i)=>{const a=i/10*TAU;return body(vec(Math.cos(a)*r*physique.hips,y,Math.sin(a)*r*.71*physique.hips));}));
    for(let i=0;i<10;i++){const next=(i+1)%10;poly([hipRings[0][i],hipRings[0][next],hipRings[1][next],hipRings[1][i]],shade(pants,.9+.1*Math.cos(i/10*TAU)));}
    stroke(body(vec(-.18*physique.waist,.07,.14*physique.waist)),body(vec(.18*physique.waist,.07,.14*physique.waist)),cap,.035);
    stroke(torso(vec(0,.53,.004)),torso(vec(0,.65,.004)),skin,.118,.112);
    const headWorld=v=>torso(add(vec(0,.76,.015),rotateX(rotateY(v,p.head),p.headPitch||0))),headPoint=headWorld(vec(0,0,0)),head=this.project(headPoint.x,headPoint.y,headPoint.z);
    pieces.sort((a,b)=>b.depth-a.depth);
    // The near forearm crosses the jersey and the barrel can pass in
    // front of the helmet. Paint those layers at their projected depths.
    let painted=0;
    const drawThrough=depth=>{
      while(painted<pieces.length && pieces[painted].depth>=depth){
        const item=pieces[painted++];
        if(item.kind==='poly'){this.drawPolygon(item.points,item.color);continue;}
        const a=this.project(item.a.x,item.a.y,item.a.z),b=this.project(item.b.x,item.b.y,item.b.z),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
        const nx=-dy/d,ny=dx/d,ra=Math.max(.6,item.width*scale/2),rb=Math.max(.6,item.endWidth*scale/2);
        c.fillStyle=item.color;c.strokeStyle='rgba(21,32,28,.25)';c.lineWidth=Math.max(.6,scale*.006);
        c.beginPath();c.moveTo(a.x+nx*ra,a.y+ny*ra);c.lineTo(b.x+nx*rb,b.y+ny*rb);
        c.quadraticCurveTo(b.x+dx/d*rb*1.45,b.y+dy/d*rb*1.45,b.x-nx*rb,b.y-ny*rb);
        c.lineTo(a.x-nx*ra,a.y-ny*ra);c.quadraticCurveTo(a.x-dx/d*ra*1.45,a.y-dy/d*ra*1.45,a.x+nx*ra,a.y+ny*ra);c.closePath();c.fill();c.stroke();
        if(scale>16&&item.width>.10)this.line(item.a,item.b,shade(item.color,1.07),Math.max(.8,Math.min(item.width,item.endWidth)*scale*.34));
      }
    };
    drawThrough(batting ? Math.min(frontDepth,backDepth)-.02 : -Infinity);
    const label=this.project(...Object.values(torso(vec(0,.31,faceZ*1.08))));
    if(scale>15&&role!=='umpire'){
      const uniformInk=appearance.trim||cap,z=faceZ*1.09,front=(x,y)=>playerTorsoSurface(physique,x,y,faceFront?1:-1);
      if(appearance.uniformStyle==='pinstripes')for(const x of[-.14,-.075,.075,.14])for(let i=0;i<4;i++){
        const atX=x*physique.waist,a=.10+i*.095,b=a+.095;this.line(torso(vec(atX,a,front(atX,a))),torso(vec(atX,b,front(atX,b))),appearance.pinstripe||cap,Math.max(.6,scale*.005));
      }
      if(appearance.uniformStyle==='chestband')this.line(torso(vec(-.185*physique.chest,.37,z)),torso(vec(.185*physique.chest,.37,z)),uniformInk,Math.max(1,scale*.045));
      if(appearance.uniformStyle==='shoulders')for(const side of[-1,1])this.line(torso(vec(side*.115*physique.shoulders,.48,z*.8)),torso(vec(side*.23*physique.shoulders,.43,z*.65)),uniformInk,Math.max(1,scale*.030));
      if(appearance.uniformStyle==='piping'&&faceFront)for(let i=0;i<4;i++){const a=.10+i*.095,b=a+.095;this.line(torso(vec(0,a,front(0,a))),torso(vec(0,b,front(0,b))),uniformInk,Math.max(.6,scale*.014));}
    }
    if(scale>22&&role!=='catcher'&&role!=='umpire'&&Math.abs(frontDepth-backDepth)>.13){
      const club=playerUniformName(actor,home);
      c.textAlign='center';c.fillStyle=appearance.trim||(home?'#244939':'#f3e7cc');c.font=`bold ${Math.max(4,scale*(faceFront?.071:.060))}px ${faceFront?'Georgia':'Arial'}`;c.fillText(faceFront?club:playerJerseyName(actor)||club,label.x,label.y-scale*.075,Math.max(12,scale*.32*physique.chest));
      c.font=`bold ${Math.max(5,scale*.18)}px Arial`;c.fillText(String(actor.number||1),label.x,label.y+scale*.11);
      if(faceFront){const button=this.project(...Object.values(torso(vec(.018,.47,faceZ*1.08))));c.fillStyle=home?'#b0a98e':'#eadcc2';c.fillRect(button.x,button.y,Math.max(1,scale*.014),Math.max(1,scale*.014));}
    }
    if(role==='catcher'){
      const trim=appearance.trim||'#e9dcc4',dark='#202932';
      const protect=(a,b,color,width)=>this.line(torso(a),torso(b),color,Math.max(.5,width*scale));
      if(faceFront){
        for(let i=0;i<6;i++){
          const y=.13+i*.065,w=(.17-i*.006)*physique.chest,z=playerTorsoSurface(physique,0,y)+.025;
          protect(vec(-w,y,z),vec(w,y,z),i%2?cap:dark,.056);
        }
      }else{
        const back=(x,y)=>vec(x,y,playerTorsoSurface(physique,x,y,-1)-.022);
        for(const side of [-1,1]){
          const x=side*.157*physique.shoulders;
          protect(back(x,.455),back(x,.51),cap,.095);
          protect(back(x,.51),back(0,.302),dark,.044);
          protect(back(x,.46),back(x*.56,.38),trim,.012);
          protect(back(0,.302),back(-x,.148),dark,.044);
          protect(back(x,.148),back(0,.148),dark,.044);
        }
        protect(back(0,.29),back(0,.318),cap,.09);
        protect(back(-.018,.30),back(.018,.30),trim,.019);
      }
      const mitt=hands[gloveHand],q=this.project(mitt.x,mitt.y,mitt.z),r=clamp(this.focal/Math.max(.1,q.depth)*.148,1,38);
      if(q.visible){
        c.save();c.translate(q.x,q.y);c.fillStyle='#77452a';c.beginPath();c.arc(0,0,r,0,TAU);c.fill();
        c.fillStyle='#b77941';c.beginPath();c.arc(0,0,r*.85,0,TAU);c.fill();
        if(r>4){
          c.strokeStyle='#543423';c.lineWidth=Math.max(.7,.085*r);
          for(let i=0;i<12;i++){
            const a=i*TAU/12;
            c.beginPath();c.moveTo(Math.cos(a)*r*.72,Math.sin(a)*r*.72);
            c.lineTo(Math.cos(a+.13)*r,Math.sin(a+.13)*r);c.stroke();
          }
          if(!faceFront){
            c.fillStyle='#593326';c.fillRect(-r*.55,r*.16,r*1.1,r*.27);
            c.fillStyle='#e8bf81';c.fillRect(-r*.14,r*.19,r*.28,r*.18);
          }
        }
        c.restore();
      }
    }
    if(batting)drawThrough(head.depth-.075);
    const headFront=this.cameraPoint(headWorld(vec(0,0,.12))).z<this.cameraPoint(headWorld(vec(0,0,-.12))).z;
    if(head.visible){
      const face=c.createRadialGradient(head.x-.045*scale,head.y-.04*scale,.015*scale,head.x,head.y,.18*scale);face.addColorStop(0,shade(skin,1.12));face.addColorStop(1,shade(skin,.79));c.fillStyle=face;
      const fw=.119*scale*appearance.faceWidth,jw=.071*scale*appearance.jaw;
      c.beginPath();c.moveTo(head.x,head.y-.143*scale);
      c.bezierCurveTo(head.x+fw*.95,head.y-.142*scale,head.x+fw*1.08,head.y-.045*scale,head.x+fw,head.y+.02*scale);
      c.bezierCurveTo(head.x+fw*.94,head.y+.08*scale,head.x+jw,head.y+.136*scale,head.x,head.y+.143*scale);
      c.bezierCurveTo(head.x-jw,head.y+.136*scale,head.x-fw*.94,head.y+.08*scale,head.x-fw,head.y+.02*scale);
      c.bezierCurveTo(head.x-fw*1.08,head.y-.045*scale,head.x-fw*.95,head.y-.142*scale,head.x,head.y-.143*scale);c.fill();
      if(!headFront){c.fillStyle=appearance.hair;c.beginPath();c.ellipse(head.x,head.y-.025*scale,Math.max(1,fw*.95),Math.max(1,.102*scale),0,0,TAU);c.fill();}
      const nose=headWorld(vec(0,-.018,.140)),n=this.project(nose.x,nose.y,nose.z);
      if(batting)n.x=clamp(n.x,head.x-fw,head.x+fw);
      if(headFront&&scale>15){
        c.fillStyle=shade(skin,.96);c.beginPath();c.ellipse(n.x,n.y,.020*scale*appearance.nose,.031*scale,0,0,TAU);c.fill();
        for(const side of[-1,1]){const x=side*.047*appearance.eyes,eye=headWorld(vec(x,.023,.110)),q=this.project(eye.x,eye.y,eye.z);c.fillStyle='#302923';c.beginPath();c.ellipse(q.x,q.y,Math.max(.6,.010*scale),Math.max(.5,.0065*scale),0,0,TAU);c.fill();this.line(headWorld(vec(x-.015*appearance.brow,.048,.104)),headWorld(vec(x+.015*appearance.brow,.048,.104)),appearance.hair,Math.max(.5,scale*.006));}
        this.line(headWorld(vec(-.021,-.076,.103)),headWorld(vec(.021,-.076,.103)),'#785240',Math.max(.6,scale*.006));
        if(['beard','stubble','goatee'].includes(appearance.facialHair)){
          const full=appearance.facialHair!=='goatee',a=headWorld(vec(0,-.104,.106)),q=this.project(a.x,a.y,a.z);
          c.fillStyle=appearance.hair;c.beginPath();c.ellipse(q.x,q.y,scale*(full?.074:.034),scale*(appearance.facialHair==='beard'?.034:.020),0,0,TAU);c.fill();
          if(full)for(const side of[-1,1])this.line(headWorld(vec(side*.10,-.015,.065)),headWorld(vec(side*.085,-.086,.095)),appearance.hair,Math.max(.6,scale*.023));
        }
        if(['beard','goatee','mustache'].includes(appearance.facialHair))this.line(headWorld(vec(-.036,-.055,.130)),headWorld(vec(.036,-.055,.130)),appearance.hair,Math.max(.6,scale*.013));
        if(appearance.eyeBlack)for(const side of[-1,1])this.line(headWorld(vec(side*.04,-.004,.12)),headWorld(vec(side*.078,-.004,.12)),'#28302c',Math.max(.6,scale*.011));
      }
      const headwear=!appearance.noCap||role==='catcher',cover=headwear?cap:appearance.hair;
      const helmet=c.createLinearGradient(head.x-.14*scale,head.y-.18*scale,head.x+.14*scale,head.y);helmet.addColorStop(0,shade(cover,1.30));helmet.addColorStop(.45,cover);helmet.addColorStop(1,shade(cover,.73));c.fillStyle=helmet;
      c.beginPath();c.moveTo(head.x-.126*scale,head.y-.055*scale);c.bezierCurveTo(head.x-.15*scale,head.y-.145*scale,head.x-.07*scale,head.y-.181*scale,head.x,head.y-.181*scale);c.bezierCurveTo(head.x+.07*scale,head.y-.181*scale,head.x+.15*scale,head.y-.145*scale,head.x+.126*scale,head.y-.055*scale);c.quadraticCurveTo(head.x,head.y-.043*scale,head.x-.126*scale,head.y-.055*scale);c.fill();
      if(headwear&&role!=='catcher')this.drawPolygon([[-.117,.068],[-.132,.13],[-.105,.203],[0,.235],[.105,.203],[.132,.13],[.117,.068]].map(([x,z])=>headWorld(vec(x,.083,z))),appearance.capTrim||cap);
      if(headwear&&role==='batter'){
        const ear=headWorld(vec(lefty?-.123:.123,-.012,-.01)),guard=this.project(ear.x,ear.y,ear.z);
        if(guard.depth<head.depth+.055){
          c.fillStyle=cap;c.beginPath();c.ellipse(guard.x,guard.y,scale*(.026+Math.max(0,head.depth-guard.depth)*.44),.085*scale,0,0,TAU);c.fill();
        }
      }else if(headwear&&(role==='runner'||role==='catcher')){c.fillStyle=cap;c.beginPath();c.ellipse(head.x-.123*scale,head.y+.012*scale,.026*scale,.085*scale,0,0,TAU);c.fill();}
      if(role!=='catcher'&&(appearance.hairStyle==='curly'||appearance.hairBuns)){
        c.fillStyle=appearance.hair;
        for(let i=0;i<(appearance.hairBuns?2:7);i++){const a=appearance.hairBuns?i*Math.PI:i/7*TAU;c.beginPath();c.arc(head.x+Math.cos(a)*scale*.12,head.y-.08*scale+Math.sin(a)*scale*.065,Math.max(1,scale*(appearance.hairBuns?.08:.055)),0,TAU);c.fill();}
      }
      if(role!=='catcher'&&appearance.hairStyle==='long')for(const side of[-1,1])this.line(torso(vec(side*.12,.74,-.06)),torso(vec(side*.12,.52,-.06)),appearance.hair,Math.max(1,scale*.065));
      if(appearance.hairStyle==='braids')for(const side of[-1,1])for(let knot=0;knot<5;knot++){
        const a=headWorld(vec(side*(.12+knot*.003),-.01-knot*.043,-.065)),q=this.project(a.x,a.y,a.z);
        c.fillStyle=appearance.hair;c.beginPath();c.ellipse(q.x,q.y,Math.max(.8,scale*.027),Math.max(.8,scale*.031),0,0,TAU);c.fill();
      }
      if(role!=='catcher'&&appearance.pompadour){c.fillStyle=appearance.hair;c.beginPath();c.ellipse(head.x,head.y-.16*scale,.14*scale,.07*scale,0,0,TAU);c.fill();}
      if(role!=='catcher'&&appearance.accessory==='headphones'){
        for(const side of[-1,1]){c.fillStyle='#b73b32';c.beginPath();c.ellipse(head.x+side*.15*scale,head.y,.045*scale,.09*scale,0,0,TAU);c.fill();}
        c.strokeStyle='#b73b32';c.lineWidth=Math.max(1,scale*.03);c.beginPath();c.arc(head.x,head.y-.025*scale,.17*scale,Math.PI,TAU);c.stroke();
      }
      if(appearance.glasses&&headFront){c.strokeStyle='#263238';c.lineWidth=Math.max(.8,scale*.012);for(const side of[-1,1])c.strokeRect(head.x+side*.052*scale-.032*scale,head.y-.025*scale,.064*scale,.041*scale);this.line(headWorld(vec(-.02,.03,.125)),headWorld(vec(.02,.03,.125)),'#263238',Math.max(.8,scale*.012));}
      if(appearance.freckles&&headFront&&scale>22){c.fillStyle='#a56f49';for(const side of[-1,1])for(let i=0;i<3;i++)c.fillRect(head.x+side*(.05+i*.016)*scale,head.y+.01*scale+(i%2)*.012*scale,Math.max(.6,scale*.009),Math.max(.6,scale*.009));}
      if(role==='catcher'){
        const cage=(a,b,color='#bfc1af',width=.012)=>this.line(headWorld(a),headWorld(b),color,Math.max(.6,width*scale));
        if(headFront){
          for(const y of [-.108,-.062,-.025,.073,.101])cage(vec(-.12,y,.18),vec(.12,y,.18));
          for(const x of [-.11,.11])cage(vec(x,-.11,.17),vec(x,.1,.17));
          for(const x of [-.047,.047])cage(vec(x,-.11,.18),vec(x,-.02,.18));
          cage(vec(-.075,-.13,.13),vec(.075,-.13,.13),cap,.045);
        }else{
          const radius=Math.max(1,scale*.151);
          c.fillStyle=helmet;
          c.beginPath();c.ellipse(head.x,head.y-scale*.025,radius,radius*1.07,0,0,TAU);c.fill();
          for(const side of [-1,1]){
            cage(vec(side*.032,.167,-.083),vec(side*.034,-.034,-.16),appearance.trim||'#e9dcc4',.017);
            for(const y of [.035,.069])cage(vec(side*.055,y,-.158),vec(side*.086,y,-.14),'#171f25',.014);
          }
          cage(vec(-.104,-.055,-.127),vec(.104,-.055,-.127),'#1e2429',.023);
          cage(vec(-.016,-.051,-.145),vec(.016,-.051,-.145),appearance.trim||'#e9dcc4',.015);
        }
      }
    }
    if(batting)drawThrough(-Infinity);
    if(!actor.celebration&&role!=='catcher'&&role!=='batter'&&role!=='runner'&&role!=='umpire'){
      const glove=hands[gloveHand],q=this.project(glove.x,glove.y,glove.z),elbow=elbows[gloveHand],e=this.project(elbow.x,elbow.y,elbow.z);
      c.save();c.translate(q.x,q.y);c.rotate(Math.atan2(q.y-e.y,q.x-e.x)+Math.PI/2);
      c.fillStyle='#86552f';c.beginPath();c.ellipse(0,0,Math.max(1,.102*scale),Math.max(1,.125*scale),0,0,TAU);c.fill();
      c.fillStyle='#9d693c';for(let i=0;i<4;i++){c.beginPath();c.ellipse((-.074+i*.044)*scale,(-.102+Math.abs(i-1.5)*.010)*scale,Math.max(.6,.028*scale),Math.max(1,.084*scale),0,0,TAU);c.fill();}
      c.beginPath();c.ellipse((lefty?-1:1)*.104*scale,.015*scale,Math.max(1,.041*scale),Math.max(1,.08*scale),(lefty?-.5:.5),0,TAU);c.fill();
      c.fillStyle='#b7804b';c.beginPath();c.ellipse(0,0,Math.max(1,.072*scale),Math.max(1,.087*scale),0,0,TAU);c.fill();
      if(scale>15){c.strokeStyle='#64452b';c.lineWidth=Math.max(.5,scale*.009);for(let i=0;i<4;i++){c.beginPath();c.moveTo((-.074+i*.044)*scale,-.155*scale);c.lineTo((-.074+i*.044)*scale,-.055*scale);c.stroke();}}
      c.restore();
    }
    if(role==='pitcher'&&['ready','windup'].includes(state?.phase)&&!state?.ball?.visible){const holding=hands[throwingHand],q=this.project(holding.x,holding.y,holding.z);if(q.visible){c.fillStyle='#fff3d9';c.beginPath();c.arc(q.x,q.y,Math.max(1.2,.041*scale),0,TAU);c.fill();}}
    return {...hands,throwingHand,gloveHand};
  }

  render(state,dt=1/60,options={}){
    this.setPark(state?.options?.park??options.park??this.parkId);
    // Resize is driven by viewport/fullscreen/orientation changes. Reading
    // clientWidth here after the HUD writes would force a browser layout per frame.
    if((globalThis.devicePixelRatio||1)!==this.deviceDpr)this.resize();
    dt=clamp(dt||0,0,.1);this.time+=dt;
    const menu=!!options.menu||!state,phase=state?.phase||'ready',fielding=!menu&&(phase==='live'||(phase==='result'&&state?.play));
    const ball=presentationBallReturn(state)||state?.ball,portrait=this.width<this.height,brawl=!menu&&presentationBrawl(state);
    const celebration=menu?null:presentationCelebration(state,options),replay=!!options.replay?.active;
    const shot=!menu&&(tagReplayShot(state,portrait,options)||broadcastShot(state,portrait,options));
    const overview=parkCamera(this.parkId,state,options,this.width/this.height,this.time);
    const revision=overview?'park/'+this.parkId+'/'+(menu?options.tourView||'aerial':'half'):broadcastRevision(state,options,shot);
    const cut=this.broadcastKey!==revision&&(!!overview||this.broadcastKey!=null);
    if(cut){this.trail=[];this.lastTick=-1;}this.broadcastKey=revision;
    let eye,look;
    if(overview){eye=overview.eye;look=overview.look;}
    else if(shot){eye=vec(shot.eye.x,shot.eye.y,shot.eye.z);look=vec(shot.look.x,shot.look.y,shot.look.z);}
    else if(brawl){const shot=brawlCamera(state,portrait);eye=vec(shot.eye.x,shot.eye.y,shot.eye.z);look=vec(shot.look.x,shot.look.y,shot.look.z);}
    else if(fielding){eye=vec(-(ball?.x||0)*.24,25+clamp((ball?.y||0)*.25,0,13),-18+clamp((ball?.z||0)*.18,0,20));look=vec(-(ball?.x||0)*.65,Math.max(2,(ball?.y||0)*.38),Math.max(27,(ball?.z||0)*.68));}
    else{({eye,look}=plateView(this.width/this.height));}
    const ease=cut||this.wasMenu&&!menu?1:1-Math.exp(-dt*(menu?1.5:fielding?5.5:7));
    for(const k of['x','y','z']){this.eye[k]=ease===1||Math.abs(this.eye[k]-eye[k])<.00005?eye[k]:mix(this.eye[k],eye[k],ease);this.look[k]=ease===1||Math.abs(this.look[k]-look[k])<.00005?look[k]:mix(this.look[k],look[k],ease);}
    const targetFov=overview?overview.fov:shot?shot.fov:brawl?brawlCamera(state,portrait).fov:fielding?(portrait?71:58):plateView(this.width/this.height).fov;
    this.fov=ease===1||Math.abs(this.fov-targetFov)<.00005?targetFov:mix(this.fov,targetFov,ease);this.wasMenu=menu;this.cameraBasis();
    this.drawEnvironment(state);
    const c=this.ctx,runnerOpacity=normalizeRunnerOpacity(options.runnerOpacity);
    const fallback=[{id:'P',x:0,z:18.44},{id:'1B',x:19,z:22},{id:'2B',x:12,z:34},{id:'SS',x:-12,z:34},{id:'3B',x:-22,z:19},{id:'LF',x:-43,z:66},{id:'CF',x:0,z:79},{id:'RF',x:43,z:66}];
    const homeDefense=!state||state.battingSide===0,people=(state?.fielders||fallback).filter(p=>p.id!=='C'||fielding).map(p=>({...p,...(p.id==='P'?(brawl?brawl.fighters[1]:getPitcher(state)):{}),id:p.id,home:homeDefense,role:p.id==='P'?'pitcher':p.id==='C'?'catcher':'fielder'}));
    const followThrough=finishingSwing(state);
    for(const original of state?.runners||[]){const r=presentationRunner(state,original);if(!menu&&!celebration&&r&&!(followThrough&&r.id===state.play.batter.id)&&(!brawl||r.playerId!==state.brawl.batter.id))people.push({...r,home:!homeDefense,role:'runner'});}
    if(celebration){for(let i=people.length-1;i>=0;i--)if(people[i].role==='catcher')people.splice(i,1);for(const actor of celebration.actors)people.push({...actor,home:!homeDefense});}
    if(brawl){
      people.push({...brawl.fighters[0],home:!homeDefense,role:'batter'});
      people.push({x:mix(0,1.65-brawl.separate*.55,brawl.charge),z:mix(-2.1,17.1,brawl.charge),number:state.fielders?.find(p=>p.id==='C')?.number||2,home:homeDefense,role:'catcher',displayFacing:.35,moving:brawl.stage==='charge'});
      people.push({x:-.35,z:mix(-2.75,19.4-brawl.separate*1.3,brawl.charge),number:0,home:true,role:'umpire',displayFacing:Math.PI,moving:brawl.stage==='charge'});
    }
    people.sort((a,b)=>this.cameraPoint(vec(b.x,0,b.z)).z-this.cameraPoint(vec(a.x,0,a.z)).z);
    let heldHands=null;const possession=possessionFielder(state);
    for(const p of people){
      const dx=-(p.x-(p.prevX??p.x)),dz=p.z-(p.prevZ??p.z),moving=Math.hypot(dx,dz)>.001;
      let facing=moving?Math.atan2(dx,dz):Math.atan2(p.x,-p.z);
      if(p.role==='pitcher'&&!fielding)facing=Math.PI;
      if(brawl)facing=p.displayFacing??Math.atan2(p.x,18.1-p.z);
      if(p.role==='runner'&&!moving){const target=BASES[p.targetBase??Math.min(4,(p.fromBase||0)+1)]||BASES[1];facing=Math.atan2(p.x-target.x,target.z-p.z);}
      if(p.id!=null&&p.id===state?.play?.fielder&&['held','throw'].includes(state.play.stage)){const target=state.play.throw?.to||BASES[state.play.throwBase??state.play.queuedBase??1]||BASES[1];facing=Math.atan2(p.x-target.x,target.z-p.z);}
      const swipe=tagReach(state,p);if(swipe)facing=swipe.facing;
      if(Number.isFinite(p.displayFacing))facing=p.displayFacing;
      const hands=p.role==='runner'&&!p.celebration&&!menu
        ?this.drawRunner(p,state,p.home,facing,runnerOpacity*(p.presentationOpacity??1)):this.person(p,state,p.home,p.role,facing);
      if(p.id!=null&&p.id===possession?.id)heldHands=hands;
      if(p.id===options.selectedRunnerId&&p.role==='runner'&&!p.out&&!p.scored&&!menu&&!brawl&&!replay&&!celebration){const q=this.project(p.x,.04,p.z);if(q.visible){c.strokeStyle='#8bdbdf';c.lineWidth=2;c.beginPath();c.ellipse(q.x,q.y,Math.max(4,this.focal/q.depth*.48),Math.max(2,this.focal/q.depth*.16),0,0,TAU);c.stroke();}}
    }
    if((!fielding||followThrough)&&!brawl&&!celebration){
      const batter=presentationBatter(state),lefty=batter.hand==='L';
      this.person({...batter,x:lefty?1.02:-1.02,z:-.04},state,!homeDefense,'batter',(lefty?1:-1)*Math.PI/2);
      if((!menu||options.tourView==='plate')&&!fielding){
        const catcher=state?.fielders?.find(p=>p.id==='C'),x=catcherSlot(catcher);
        this.person({...catcher,x,prevX:x,z:-2.1,prevZ:-2.1,number:catcher?.number||2},state,homeDefense,'catcher',0);
      }
    }

    const ballInMotion=['pitch','live'].includes(phase)||!!state?.homeRun?.active;
    if(ball?.visible&&!menu&&!brawl&&!celebration&&!pastCatcher(state)){
      const alpha=clamp(options.interpolationAlpha??1,0,1);let p=vec(mix(ball.prevX??ball.x,ball.x,alpha),mix(ball.prevY??ball.y,ball.y,alpha),mix(ball.prevZ??ball.z,ball.z,alpha));
      if(fielding&&heldHands){const tagging=tagReach(state,possession);p=heldHands[state.time-(state.play.heldAt??state.time)<.14||tagging?heldHands.gloveHand:heldHands.throwingHand];}
      if(fielding&&heldHands)this.trail.length=0;else if(this.lastTick!==state.tick&&ballInMotion){this.trail.unshift(p);this.trail.length=Math.min(10,this.trail.length);}this.lastTick=state.tick;
      for(let i=1;i<this.trail.length;i++)this.line(this.trail[i-1],this.trail[i],`rgba(255,239,189,${.28*(1-i/this.trail.length)})`,1.4);
      const shadow=this.project(p.x,.04,p.z);if(shadow.visible){c.fillStyle='rgba(15,35,22,.37)';c.beginPath();c.ellipse(shadow.x,shadow.y,Math.max(2,this.focal/shadow.depth*.17),1.3,0,0,TAU);c.fill();}
      const q=this.project(p.x,p.y,p.z);if(q.visible){const radius=clamp(this.focal/q.depth*(fielding?.20:.10),2,10);c.fillStyle='#fff9e7';c.shadowColor='rgba(255,241,184,.5)';c.shadowBlur=5;c.beginPath();c.arc(q.x,q.y,radius,0,TAU);c.fill();c.shadowBlur=0;c.strokeStyle='#ba5748';c.lineWidth=.6;c.beginPath();const flutter=state?.pitch?.flutter,spin=phase==='pitch'&&Number.isFinite(flutter?.spinRps)?(state.time-state.pitch.releaseAt)*TAU*flutter.spinRps:state.time*16;c.arc(q.x-radius*.2,q.y,radius*.6,spin-1.4,spin+1.4);c.stroke();}
    }
    if(!ballInMotion)this.trail=[];
    if(!menu&&!brawl&&!fielding&&!replay&&!['half','final'].includes(phase)){
      const z=STRIKE_ZONE;
      if(options.guidance!=='expert'){
        for(const [x,sx]of[[z.left,1],[z.right,-1]])for(const[y,sy]of[[z.bottom,1],[z.top,-1]]){this.line(vec(x,y,-.025),vec(x+sx*.095,y,-.025),'rgba(255,243,214,.80)',1.6);this.line(vec(x,y,-.025),vec(x,y+sy*.13,-.025),'rgba(255,243,214,.80)',1.6);}
        for(const f of[1/3,2/3]){const x=z.left+(z.right-z.left)*f,y=z.bottom+(z.top-z.bottom)*f;this.line(vec(x,z.bottom,-.025),vec(x,z.top,-.025),'rgba(255,240,204,.20)',.7);this.line(vec(z.left,y,-.025),vec(z.right,y,-.025),'rgba(255,240,204,.20)',.7);}
      }
      if(phase!=='result'){const aim=options.aim||{},area=options.batting===false?PITCH_AIM_AREA:AIM_AREA,q=this.project((aim.x||0)*area.x,area.centerY+(aim.y||0)*area.y,-.04);if(q.visible){const radius=Math.max(5,this.focal/q.depth*.082);c.strokeStyle='#f4d486';c.lineWidth=1.5;c.beginPath();c.arc(q.x,q.y,radius,0,TAU);c.stroke();for(const[a,b]of[[[-radius-4,0],[-radius-1,0]],[[radius+1,0],[radius+4,0]],[[0,-radius-4],[0,-radius-1]],[[0,radius+1],[0,radius+4]]]){c.beginPath();c.moveTo(q.x+a[0],q.y+a[1]);c.lineTo(q.x+b[0],q.y+b[1]);c.stroke();}}}
    }
    // Review only after resolution: never reveal the active pitch's endpoint.
    if(!menu&&!replay&&!state?.homeRun&&phase==='result'&&state?.pitch?.resolved&&!state.pitch.hitByPitch&&options.guidance!=='expert'){
      const target=state.pitch.target,q=this.project(target.x,target.y,-.04);
      if(q.visible){c.strokeStyle=inStrikeZone(target)?'#efbf77':'#88d0d7';c.lineWidth=1.8;c.beginPath();c.arc(q.x,q.y,clamp(this.focal/q.depth*.053,3,7),0,TAU);c.stroke();}
    }
    const impact=state?.pitch?.hitByPitch,impactAge=impact?state.time-impact.at:-1;
    if(!menu&&!brawl&&!state?.swing&&impactAge>=0&&impactAge<.22){const q=this.project(impact.point.x,impact.point.y,impact.point.z);if(q.visible){c.strokeStyle=`rgba(240,205,139,${.75*(1-impactAge/.22)})`;c.lineWidth=1.4;c.beginPath();c.arc(q.x,q.y,Math.max(4,this.focal/q.depth*(.06+impactAge*.4)),0,TAU);c.stroke();}}

    if(brawl){
      const struck=brawl.fighters.find(actor=>{const hit=state.brawl.fighters[actor.brawlSide]?.hitAt;return hit!=null&&state.time-hit>=0&&state.time-hit<.18;});
      if(struck){const age=state.time-state.brawl.fighters[struck.brawlSide].hitAt,q=this.project(struck.x,1.25,struck.z);if(q.visible){c.strokeStyle=`rgba(240,205,139,${.65*(1-age/.18)})`;c.lineWidth=1.5;c.beginPath();c.arc(q.x,q.y,Math.max(4,this.focal/q.depth*(.055+age*.48)),0,TAU);c.stroke();}}
    }
    this.drawPlayCues(state,options);
    this.stats.drawCalls=this.stats.backgroundReused?1:this.sortedPolygons.length;this.stats.triangles=this.stats.backgroundReused?2:this.sortedPolygons.length*2;
  }
  drawPlayCues(state,options){
    const cues=fieldCues(state,options);if(!cues)return;const c=this.ctx;
    const ring=(point,radius,color,opacity=1)=>{const q=this.project(point.x,.07,point.z);if(!q.visible)return;c.globalAlpha=opacity;c.strokeStyle=color;c.lineWidth=1.7;c.beginPath();c.ellipse(q.x,q.y,Math.max(4,this.focal/q.depth*radius),Math.max(2,this.focal/q.depth*radius*.38),0,0,TAU);c.stroke();};
    c.save();
    if(cues.holder&&!options.replay?.active)ring(cues.holder,.72,'#e9c672',.9);
    if(cues.guidance&&cues.route){const {from,to}=cues.route;c.globalAlpha=.40;this.line(vec(from.x,.055,from.z),vec(to.x,.055,to.z),'#e7c887',1.25);}
    if(cues.guidance&&cues.target)ring(cues.target,.86*(1+Math.sin(state.time*7)*.08),'#f2cd83',.75);
    for(const arrival of cues.arrivals)ring(arrival.point,.45*(1+arrival.age*1.5),'#9ce0cf',.8*(1-arrival.age/.6));
    const call=cues.outcome;
    if(call){
      const point=call.point||BASES[call.base],safe=call.call==='safe',ink=safe?'#afe4d4':'#f1cb91';
      if(point){
        ring(point,.56*(1+Math.min(call.age,.45)*1.1),ink,Math.max(0,.75*(1-call.age/1.4)));
        const q=this.project(point.x,options.replay?.camera==='tag'?2.38:1.95,point.z);
        if(q.visible){
          c.globalAlpha=call.opacity;c.fillStyle='rgba(14,29,27,.86)';c.fillRect(q.x-46,q.y-13,92,26);
          c.fillStyle=ink;c.fillRect(q.x-46,q.y-13,2,26);c.font='bold 11px sans-serif';c.textAlign='center';c.textBaseline='middle';
          c.fillText(`${call.type==='tag'?'TAG · ':call.type==='force'?'FORCE · ':''}${safe?'SAFE':'OUT'}`,q.x+1,q.y+1,86);
        }
      }
    }
    c.restore();
  }
  dispose(){this.backgroundCanvas=null;this.backgroundContext=null;this.backgroundView=null;this.runnerCanvas=null;this.runnerContext=null;this.groundPolygons=[];this.sortedPolygons=[];this.static=[];this.crowd=[];this.trail=[];this.parkLines=[];this.wallSurfaces=[];this.wallLabels=[];this.boardCanvas=null;this.sceneryLabels=[];this.scenery=null;}
}
