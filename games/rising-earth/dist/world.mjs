import * as THREE from './vendor/three.module.js';
import {createDestructibleScenery} from './destruction.mjs';
import {createHubArt,isHubClearing} from './hub-art.mjs';
import {SIDE_OBJECTS} from './side-stories.mjs';

// The landscapes are authored entirely from deterministic geometry. Repeated
// vegetation and rocks share instanced draw calls; no runtime asset requests.
export const WORLD_META = Object.freeze({
  earth: { name: 'Earth', subtitle: 'A quiet world. An extraordinary beginning.', radius: 180, color: '#79c7e7', spawn: {x: 10, z: 60} },
  namek: { name: 'Namek', subtitle: 'Under three suns, something is watching.', radius: 180, color: '#7ac7ab', spawn: {x: 0, z: 65} },
  kaio: { name: "King Kai’s planet", subtitle: 'A small world. Ten times the challenge.', radius: 64, color: '#bd9de0', spawn: {x: 0, z: 20} },
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {const t = clamp((v-a)/(b-a),0,1); return t*t*(3-2*t);};
function hash(x, z) { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123; return v-Math.floor(v); }
function noise(x,z){const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);}
const E_ANCHORS = [[10,60,4.3,19],[0,42,4.4,15],[20,44,4.4,8],[75,35,5,18],[-65,-65,5.5,19],[90,-115,4.6,23],[14,27,4.4,13],[24,22,4.3,13],[32,30,4.5,13],[55,-20,5,15],[-25,-48,5.4,15]];
const N_ANCHORS = [[0,65,5.2,18],[5,50,5.6,16],[0,-65,7.4,22],[45,-20,5.5,16],[-65,-25,5.6,16],[82,-90,4.7,22]];

export function terrainHeight(id,x,z){
  if(id==='kaio') return 5.8-Math.pow(Math.hypot(x,z)/66,2)*9 + Math.sin(x*.07)*.17;
  let h;
  if(id==='namek') {
    h=4.6+noise(x*.018+90,z*.018-40)*4.2+Math.sin(x*.028+z*.014)*1.2;
    const lake=Math.exp(-(((x+90)/28)**2+((z-60)/46)**2)) + Math.exp(-(((x-80)/37)**2+((z+90)/26)**2));
    h-=lake*9;
    h-=smooth(145,210,Math.hypot(x,z))*19;
    for(const [ax,az,ay,r] of N_ANCHORS)h=mix(h,ay,1-smooth(r*.35,r,Math.hypot(x-ax,z-az)));
  } else {
    h=2.8+noise(x*.018,z*.018)*4.3+Math.sin(x*.027)*1.25+Math.cos(z*.025)*.75;
    h+=smooth(-30,-140,z)*1.4;
    const riverX=-105+Math.sin(z*.022)*16;
    h-=Math.exp(-(((x-riverX)/8.5)**2))*6.8;
    h-=smooth(91,137,z)*16;
    h-=smooth(158,212,Math.hypot(x,z*.82))*20;
    for(const [ax,az,ay,r] of E_ANCHORS)h=mix(h,ay,1-smooth(r*.35,r,Math.hypot(x-ax,z-az)));
  }
  return h;
}

function rng(seed=43){let n=seed>>>0;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};}
function lineDistance(x,z,ax,az,bx,bz){const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-ax-dx*t,z-az-dz*t);}
const EARTH_PATHS=[[0,42,24,25],[24,25,75,35],[24,25,5,-20],[5,-20,-65,-65],[5,-20,90,-115]];
const NAMEK_PATHS=[[5,50,0,-65],[5,50,45,-20],[0,-65,-65,-25]];
const ACTIVITY_AREAS=Object.fromEntries(['earth','namek','kaio'].map(id=>[id,SIDE_OBJECTS.filter(p=>p.world===id).map(p=>({...p,r:2.3}))]));
function isActivityArea(id,x,z,padding=0){return ACTIVITY_AREAS[id].some(p=>Math.hypot(x-p.x,z-p.z)<p.r+padding);}
function pathDistance(id,x,z){let d=1000;for(const p of id==='earth'?EARTH_PATHS:NAMEK_PATHS)d=Math.min(d,lineDistance(x,z,...p));return d;}

function gradientMap(){const tex=new THREE.DataTexture(new Uint8Array([95,151,207,255]),4,1,THREE.RedFormat);tex.minFilter=tex.magFilter=THREE.NearestFilter;tex.needsUpdate=true;return tex;}
let materialCache = new Map();
let activeColliders = [];
function mat(color,extra={}){const {flatShading,...options}=extra;const key=color+JSON.stringify(options);if(!materialCache.has(key))materialCache.set(key,new THREE.MeshToonMaterial({color,gradientMap:sharedGradient,...options}));return materialCache.get(key);}
const sharedGradient=gradientMap();
const UP=new THREE.Vector3(0,1,0);

function mesh(g,geo,material,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function cylinderBetween(g,a,b,r1,r2,material,segments=9){const mid=a.clone().add(b).multiplyScalar(.5),m=mesh(g,new THREE.CylinderGeometry(r2,r1,a.distanceTo(b),segments),material,mid.x,mid.y,mid.z);m.quaternion.setFromUnitVectors(UP,b.clone().sub(a).normalize());return m;}
function textTexture(text,{color='#51312c',background=null,width=512,height=128,font='900 66px Arial'}={}){const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d');ctx.clearRect(0,0,width,height);if(background){ctx.fillStyle=background;ctx.fillRect(0,0,width,height);}ctx.fillStyle=color;ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,width/2,height/2);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function decal(g,text,x,y,z,w,h,color,ry=0){const m=mesh(g,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTexture(text,{color}),transparent:true,depthWrite:false}),x,y,z);m.rotation.y=ry;m.castShadow=false;return m;}

function makeTerrain(group,id,quality){
  const span=id==='kaio'?138:440, segments=id==='kaio'?100:quality==='low'?128:184;
  const geo=new THREE.PlaneGeometry(span,span,segments,segments);geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,colors=new Float32Array(p.count*3);
  const green=new THREE.Color(id==='namek'?'#4aadb5':id==='kaio'?'#77be4b':'#7ead43');
  const dark=new THREE.Color(id==='namek'?'#287f8e':id==='kaio'?'#58a43d':'#4f8d36');
  const sand=new THREE.Color(id==='namek'?'#b6d9a1':'#e7d09b');
  const ochre=new THREE.Color(id==='namek'?'#599b9f':'#bcb069');
  const path=new THREE.Color(id==='namek'?'#9aca9e':'#d2bf84');
  const c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=terrainHeight(id,x,z);p.setY(i,h);
    const patch=noise(x*.075+4,z*.075-8),fine=hash(x,z)*.06;
    c.copy(green).lerp(dark,clamp(patch*.62+fine,0,1));
    if(id==='earth')c.lerp(ochre,smooth(-15,-100,z)*.75);
    c.lerp(sand,1-smooth(.3,3.2,h));
    if(id!=='kaio')c.lerp(path,(1-smooth(1.2,3.6,pathDistance(id,x,z)))*.82);
    colors.set([c.r,c.g,c.b],i*3);
  }
  if(id==='kaio'){
    const idx=geo.index.array,kept=[];
    for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2];if([a,b,c].every(n=>Math.hypot(p.getX(n),p.getZ(n))<67.6))kept.push(a,b,c);}
    geo.setIndex(kept);
    // A curved rocky underside preserves the small-planet silhouette in flight.
    const body=mesh(group,new THREE.SphereGeometry(67.2,64,32),mat('#99a37b'),0,-19,0,1,.25,1);body.castShadow=false;
    const skirt=mesh(group,new THREE.CylinderGeometry(67.3,60,12,96,1,true),mat('#9da77a'),0,-9.9,0);skirt.castShadow=false;
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.computeVertexNormals();
  const terrain=mesh(group,geo,mat('#ffffff',{vertexColors:true}));terrain.castShadow=false;
  return terrain;
}

function makeWater(group,id,animate){
  if(id==='kaio')return;
  const isNamek=id==='namek';
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uDeep:{value:new THREE.Color(isNamek?'#213f74':'#126a9e')},uShallow:{value:new THREE.Color(isNamek?'#8198d5':'#63d6d0')},uSun:{value:new THREE.Vector3(-.4,.75,.35)}},
    vertexShader:`uniform float uTime; varying vec3 vWorld; varying vec3 vNormal; void main(){vec3 p=position;float wave=sin(p.x*.15+uTime*.7)*.045+sin(p.z*.22-uTime*.56)*.035;p.z+=wave;vec4 world=modelMatrix*vec4(p,1.);vWorld=world.xyz;vNormal=normalize(vec3(-cos(p.x*.15+uTime*.7)*.06,1.,-cos(p.y*.22-uTime*.56)*.06));gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float uTime;uniform vec3 uDeep;uniform vec3 uShallow;uniform vec3 uSun;varying vec3 vWorld;varying vec3 vNormal;void main(){float a=sin(vWorld.x*.21+sin(vWorld.z*.19+uTime*.25)*2.5+uTime*.4);float b=sin(vWorld.z*.32-vWorld.x*.1-uTime*.24);float foam=smoothstep(.91,1.,a*b)*.35;float wave=sin(vWorld.x*.026+vWorld.z*.041)*.13;vec3 c=mix(uDeep,uShallow,.36+wave);c+=vec3(.33,.5,.5)*foam;vec3 viewDir=normalize(cameraPosition-vWorld);float spec=pow(max(dot(reflect(-uSun,vNormal),viewDir),0.),70.);c+=vec3(1.,.94,.71)*spec*.9;float haze=smoothstep(100.,380.,distance(cameraPosition,vWorld));c=mix(c,uShallow,haze*.25);gl_FragColor=vec4(c,.91);}`,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
  });
  const m=mesh(group,new THREE.PlaneGeometry(1500,1500,80,80),material,0,.15,0);m.rotation.x=-Math.PI/2;m.castShadow=false;m.receiveShadow=false;m.renderOrder=1;
  animate.push(t=>{material.uniforms.uTime.value=t;});
}

function makeSky(group,id,animate){
  const top=id==='namek'?'#176e75':id==='kaio'?'#69528b':'#1778b0';
  const low=id==='namek'?'#bde3b3':id==='kaio'?'#e2b6d9':'#c2e5e2';
  const material=new THREE.ShaderMaterial({uniforms:{top:{value:new THREE.Color(top)},bottom:{value:new THREE.Color(low)}},vertexShader:`varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vPos;uniform vec3 top;uniform vec3 bottom;void main(){float h=pow(max(normalize(vPos).y,0.),.57);gl_FragColor=vec4(mix(bottom,top,h),1.);}`,side:THREE.BackSide,depthWrite:false,fog:false});
  const sky=mesh(group,new THREE.SphereGeometry(1400,32,16),material);sky.castShadow=false;sky.receiveShadow=false;sky.renderOrder=-10;
  const cloudMat=new THREE.MeshBasicMaterial({color:id==='namek'?'#d7efce':id==='kaio'?'#f1dceb':'#f8f5dc',transparent:true,opacity:.76,depthWrite:false,fog:true});
  const geo=new THREE.SphereGeometry(1,12,8),r=rng(id==='earth'?42:id==='namek'?157:239);
  const clouds=new THREE.Group();clouds.userData.noBatch=true;group.add(clouds);const cloudTransforms=[];
  const count=id==='kaio'?21:29;
  for(let i=0;i<count;i++){
    const angle=r()*Math.PI*2,dist=175+r()*510,x=Math.sin(angle)*dist,z=Math.cos(angle)*dist,y=82+r()*93;
    const angleY=r()*Math.PI;
    const size=7+r()*14;
    for(let k=0;k<4;k++){const offset=(k-1.5)*size*.78;cloudTransforms.push({x:x+Math.cos(angleY)*offset,y:y+((k===1||k===2)?size*.12:0),z:z-Math.sin(angleY)*offset,sx:size*(1+r()*.25),sy:size*(.18+r()*.16),sz:size*.7,ry:angleY});}
  }
  instanced(clouds,geo,cloudMat,cloudTransforms,{shadow:false});
  animate.push(t=>{clouds.rotation.y=t*.00065;});
  if(id==='namek'){
    const suns=[[-360,390,-700,26,'#fff9cf'],[420,240,-650,16,'#f7d0ad'],[-520,190,490,11,'#e7f3cc']];
    for(const [x,y,z,s,c]of suns){const orb=mesh(group,new THREE.SphereGeometry(s,24,16),new THREE.MeshBasicMaterial({color:c,fog:false}),x,y,z);orb.castShadow=false;}
  }else if(id==='kaio'){
    const line=new THREE.CatmullRomCurve3([new THREE.Vector3(90,-7,-130),new THREE.Vector3(170,9,-220),new THREE.Vector3(135,26,-380),new THREE.Vector3(245,44,-560)]);
    const way=mesh(group,new THREE.TubeGeometry(line,100,5.4,9,false),mat('#edcc90'));way.castShadow=false;
    const rail=mesh(group,new THREE.TubeGeometry(line,100,5.8,8,false),new THREE.MeshBasicMaterial({color:'#ab8277',wireframe:true,transparent:true,opacity:.1}));rail.castShadow=false;
  }
}

function rockGeometry(){const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.86+hash(x*7+3,z*9+y)*.25;p.setXYZ(i,x*k,y*(.8+hash(x,y)*.25),z*k);}g.computeVertexNormals();return g;}
function instanced(group,geo,material,transforms,{shadow=true}={}){
  if(!transforms.length)return null;const out=new THREE.InstancedMesh(geo,material,transforms.length),o=new THREE.Object3D(),c=new THREE.Color();
  for(let i=0;i<transforms.length;i++){const t=transforms[i];o.position.set(t.x,t.y,t.z);o.rotation.set(t.rx||0,t.ry||0,t.rz||0);o.scale.set(t.sx||1,t.sy||1,t.sz||1);o.updateMatrix();out.setMatrixAt(i,o.matrix);if(t.color)out.setColorAt(i,c.set(t.color));}
  out.castShadow=shadow;out.receiveShadow=true;out.instanceMatrix.needsUpdate=true;group.add(out);return out;
}

function makeMesa(group,x,z,radius,height,id,random){
  const sides=12,levels=6,verts=[],cols=[],indices=[];const base=terrainHeight(id,x,z)-.5;
  if(Math.hypot(x,z)<205)activeColliders.push({x,z,r:radius*.92,height:base+height+.5,kind:'rock'});
  const ochre=new THREE.Color(id==='namek'?'#49818f':'#bb9565'),light=new THREE.Color(id==='namek'?'#76adba':'#d8bc87');
  const radii=[];for(let j=0;j<sides;j++)radii.push(.8+random()*.27);
  for(let k=0;k<=levels;k++){
    const t=k/levels,step=k===levels?.84:k%2===0?1:1.045;const col=ochre.clone().lerp(light,(k%2)*.25+t*.3);
    for(let j=0;j<sides;j++){const a=j/sides*Math.PI*2,rr=radius*radii[j]*(1-t*.16)*step;verts.push(x+Math.sin(a)*rr,base+t*height+(j%3)*.14,z+Math.cos(a)*rr);cols.push(col.r,col.g,col.b);}
  }
  for(let k=0;k<levels;k++)for(let j=0;j<sides;j++){const a=k*sides+j,b=k*sides+(j+1)%sides,c=(k+1)*sides+j,d=(k+1)*sides+(j+1)%sides;indices.push(a,b,c,b,d,c);}
  const top=verts.length/3;verts.push(x,base+height,z);cols.push(.47,.58,.26);
  for(let j=0;j<sides;j++)indices.push(levels*sides+j,levels*sides+(j+1)%sides,top);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.setIndex(indices);geo.computeVertexNormals();mesh(group,geo,mat('#ffffff',{vertexColors:true,flatShading:true}));
  const cap=mesh(group,new THREE.CylinderGeometry(radius*.74,radius*.8,.48,sides),mat(id==='namek'?'#70b8aa':'#80a64d'),x,base+height+.1,z);cap.rotation.y=.12;
}

function makeRockscape(group,id,quality){
  const r=rng(id==='earth'?521:348),rocks=[],gro=rockGeometry();
  const count=quality==='low'?80:150;
  for(let i=0;i<count;i++){
    const x=(r()-.5)*340,z=(r()-.5)*330,h=terrainHeight(id,x,z);
    if(h<1||pathDistance(id,x,z)<4||isNearAnchor(id,x,z,12)||isHubClearing(id,x,z,2)||isActivityArea(id,x,z,3.3))continue;
    const s=.5+r()*2.7;
    rocks.push({x,y:h+s*.2,z,sx:s,sy:s*(.6+r()*.45),sz:s*(.65+r()*.7),ry:r()*6.28,color:id==='namek'?(r()>.5?'#74a3ad':'#528e9b'):(r()>.5?'#ab9e78':'#c2b08c')});
  }
  instanced(group,gro,mat('#ffffff',{flatShading:true}),rocks);
  const mesas=id==='earth'?[[128,-67,20,28],[-124,-115,21,37],[-35,-148,17,34],[58,-164,22,44],[145,-145,26,58],[-157,-35,19,33],[133,15,15,22],[-139,55,16,25]]:[[120,-55,24,35],[-125,-95,24,44],[-54,-140,19,30],[70,-151,24,38],[145,48,17,27],[-145,15,14,30]];
  for(const [x,z,rr,h]of mesas)makeMesa(group,x,z,rr,h,id,r);
  // Repeated distant mesas give the skyline a hand-drawn DBZ silhouette.
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2,dist=260+r()*90;makeMesa(group,Math.sin(a)*dist,Math.cos(a)*dist,18+r()*24,30+r()*55,id,r);}
  // Stone gateway on the trail to the wasteland.
  if(id==='earth'){
    const stone=mat('#c6b18c'),x=-26,z=-43,y=terrainHeight(id,x,z);mesh(group,new THREE.BoxGeometry(2.6,8,2.9),stone,x-5,y+3.5,z);mesh(group,new THREE.BoxGeometry(2.8,8.8,3),stone,x+5,y+3.8,z);const lintel=mesh(group,new THREE.BoxGeometry(13.2,2.1,3.4),stone,x,y+7.6,z);lintel.rotation.z=-.035;
    for(let i=0;i<5;i++)mesh(group,gro,stone,x-7+i*3.3,y+.5,z+3+(i%2),1.1,.7,.9);
  }
}

function isNearAnchor(id,x,z,extra=0){const anchors=id==='earth'?E_ANCHORS:id==='namek'?N_ANCHORS:[[0,0,0,12],[0,20,0,8]];return anchors.some(a=>Math.hypot(x-a[0],z-a[1])<extra+(id==='kaio'?a[3]*.7:4));}

function makeVegetation(group,id,quality){
  const random=rng(id==='earth'?2026:id==='namek'?107:329),trunks=[],crowns=[],tips=[],rocks=[];
  const treeCount=id==='kaio'?7:id==='namek'?65:115;
  for(let i=0;i<treeCount*2;i++){
    if(trunks.length>=treeCount)break;
    const x=(random()-.5)*(id==='kaio'?100:290),z=(random()-.5)*(id==='kaio'?100:250)+15,y=terrainHeight(id,x,z);
    if(y<2.4||pathDistance(id,x,z)<5||isNearAnchor(id,x,z,9)||isHubClearing(id,x,z,2)||isActivityArea(id,x,z,3.2)||id==='earth'&&z<-45)continue;
    const s=id==='kaio'?4.8+random()*2:id==='namek'?6+random()*4.5:5.3+random()*5.5;
    trunks.push({x,y:y+s*.43,z,sx:id==='namek'?.33:.3+random()*.17,sy:s*.86,sz:.35,color:id==='namek'?'#6496ae':'#857348'});
    activeColliders.push({x,z,r:.52,height:y+s*.88,kind:'tree'});
    if(id==='namek'){
      crowns.push({x,y:y+s,z,sx:s*.42,sy:s*.4,sz:s*.42,color:random()>.5?'#86d2b0':'#a1d5a8'});
      tips.push({x,y:y+s*.83,z,sx:s*.46,sy:.6,sz:s*.46,color:'#598f91'});
    }else{
      for(let k=0;k<4;k++){const a=k*2.4+random(),rr=k===0?0:s*.19;crowns.push({x:x+Math.sin(a)*rr,y:y+s*(k===0?.98:.78),z:z+Math.cos(a)*rr,sx:s*(.28+random()*.1),sy:s*(.23+random()*.1),sz:s*(.28+random()*.1),ry:random()*6.28,color:random()>.5?(id==='kaio'?'#8ec459':'#6eab45'):'#519340'});}
    }
  }
  instanced(group,new THREE.CylinderGeometry(.65,1,1,9),mat('#ffffff'),trunks);
  const crownGeo=new THREE.IcosahedronGeometry(1,2);const cp=crownGeo.attributes.position;for(let i=0;i<cp.count;i++){const k=.91+hash(cp.getX(i)*8,cp.getZ(i)*8)*.12;cp.setXYZ(i,cp.getX(i)*k,cp.getY(i)*k,cp.getZ(i)*k);}crownGeo.computeVertexNormals();
  instanced(group,crownGeo,mat('#ffffff'),crowns);
  if(tips.length)instanced(group,new THREE.TorusGeometry(1,.055,6,24),mat('#ffffff'),tips.map(t=>({...t,rx:Math.PI/2})));

  const grass=[];const n=quality==='low'?2800:6200;
  for(let i=0;i<n;i++){
    const range=id==='kaio'?125:315,x=(random()-.5)*range,z=(random()-.5)*range+10,y=terrainHeight(id,x,z);
    if(y<2.7||id==='kaio'&&Math.hypot(x,z)>58||id==='earth'&&z<-80||pathDistance(id,x,z)<3.8||isNearAnchor(id,x,z,2)||isHubClearing(id,x,z)||isActivityArea(id,x,z,.6))continue;
    const s=.24+random()*.48;
    grass.push({x,y:y-.04,z,sx:s,sy:s*(.7+random()*.8),sz:s,ry:random()*6.28,color:id==='namek'?(random()>.4?'#53a4b0':'#70c5be'):random()>.5?'#8db84c':'#5a9638'});
  }
  const blade=new THREE.BufferGeometry();blade.setAttribute('position',new THREE.Float32BufferAttribute([-.3,0,0,.3,0,0,.12,1.4,.1, 0,0,-.3,0,0,.3,-.13,1.1,.08, -.25,0,-.2,.2,0,.25,-.15,1.2,.18],3));blade.computeVertexNormals();
  instanced(group,blade,mat('#ffffff',{side:THREE.DoubleSide}),grass,{shadow:false});

  const flowers=[];for(let i=0;i<(quality==='low'?160:400);i++){
    const x=(random()-.5)*(id==='kaio'?100:180),z=(random()-.5)*(id==='kaio'?100:125)+35,y=terrainHeight(id,x,z);if(y<3||pathDistance(id,x,z)<3||isNearAnchor(id,x,z,2)||isHubClearing(id,x,z)||isActivityArea(id,x,z,.3)||id==='kaio'&&Math.hypot(x,z)>56)continue;
    const c=id==='namek'?(random()>.5?'#ecd4ee':'#c1e9e7'):(random()>.6?'#ffdf85':random()>.5?'#f7edd1':'#d7c8eb');flowers.push({x,y:y+.26,z,sx:.13,sy:.08,sz:.13,color:c});
  }
  instanced(group,new THREE.IcosahedronGeometry(1,1),mat('#ffffff'),flowers,{shadow:false});
}

function palm(group,x,z,scale=1,id='earth'){
  const y=terrainHeight(id,x,z),trunkMat=mat('#b39a69'),leafMat=mat('#4c9856',{side:THREE.DoubleSide}),s=scale;
  activeColliders.push({x:x+.35*s,z:z+.2*s,r:.65*s,height:y+9*s,kind:'tree'});
  const path=new THREE.CatmullRomCurve3([new THREE.Vector3(x,y,z),new THREE.Vector3(x+.45*s,y+3*s,z),new THREE.Vector3(x+1.1*s,y+6.5*s,z+.25*s),new THREE.Vector3(x+.8*s,y+9*s,z+.5*s)]);
  mesh(group,new THREE.TubeGeometry(path,12,.3*s,7,false),trunkMat);
  const top=path.getPoint(1);const leaves=new THREE.Group();leaves.position.copy(top);group.add(leaves);
  for(let i=0;i<9;i++){
    const points=[],indices=[];const a=i/9*Math.PI*2;
    for(let j=0;j<=8;j++){const t=j/8,d=t*5.7*s,w=Math.sin(t*Math.PI)*.65*s,yy=Math.sin(t*Math.PI)*1.6*s-t*t*1.8*s;points.push(Math.sin(a)*d+Math.cos(a)*w,yy,Math.cos(a)*d-Math.sin(a)*w,Math.sin(a)*d-Math.cos(a)*w,yy-.07,Math.cos(a)*d+Math.sin(a)*w);if(j<8){const b=j*2;indices.push(b,b+1,b+2,b+1,b+3,b+2);}}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geo.setIndex(indices);geo.computeVertexNormals();mesh(leaves,geo,leafMat);
  }
  for(let i=0;i<3;i++)mesh(group,new THREE.SphereGeometry(.38*s,9,7),mat('#6e6950'),top.x+Math.sin(i*2.1)*.55*s,top.y-.4*s,top.z+Math.cos(i*2.1)*.5*s);
}

function kameHouse(group){
  const x=-8,z=51,y=terrainHeight('earth',x,z),house=new THREE.Group();house.position.set(x,y,z);house.rotation.y=.12;group.add(house);
  activeColliders.push({x,z,r:6.25,height:y+9.8,kind:'building'});
  const pink=mat('#edb0a5'),trim=mat('#f9e6c4'),roofmat=mat('#ad5f59'),dark=mat('#4d746d'),wood=mat('#caad80');
  mesh(house,new THREE.BoxGeometry(11.4,.55,9),wood,0,.1,0);
  mesh(house,new THREE.BoxGeometry(10.2,5.7,8),pink,0,3,0);
  for(const xx of [-5.15,5.15])for(const zz of [-4.05,4.05])mesh(house,new THREE.BoxGeometry(.25,5.8,.25),trim,xx,3,zz);
  const shape=new THREE.Shape();shape.moveTo(-6.1,0);shape.lineTo(0,3.8);shape.lineTo(6.1,0);shape.closePath();
  const roof=mesh(house,new THREE.ExtrudeGeometry(shape,{depth:9.7,bevelEnabled:false}),roofmat,0,5.8,-4.85);
  const rooflines=mat('#bd7166');
  for(let i=0;i<12;i++){
    const zz=-4.8+i*.87;for(const sign of [-1,1]){const m=mesh(house,new THREE.BoxGeometry(7.3,.08,.055),rooflines,sign*3.04,7.72,zz);m.rotation.z=-sign*.558;}
  }
  const door=mesh(house,new THREE.BoxGeometry(1.6,3.3,.13),dark,1.1,1.92,4.08);
  mesh(house,new THREE.BoxGeometry(1.98,3.65,.08),trim,1.1,2.05,4.02);
  door.position.z=4.12;mesh(house,new THREE.SphereGeometry(.085,8,6),mat('#cdb46c'),1.64,1.95,4.25);
  for(const xx of [-3.0,3.75]){
    mesh(house,new THREE.BoxGeometry(1.85,2.15,.1),trim,xx,3.2,4.08);
    mesh(house,new THREE.BoxGeometry(1.5,1.8,.11),dark,xx,3.2,4.16);
    mesh(house,new THREE.BoxGeometry(.08,1.8,.13),trim,xx,3.2,4.24);mesh(house,new THREE.BoxGeometry(1.5,.08,.13),trim,xx,3.2,4.24);
  }
  decal(house,'KAME HOUSE',0,5.12,4.16,8,1.0,'#b25857');
  for(let i=0;i<3;i++)mesh(house,new THREE.BoxGeometry(3.7,.25,1.1),wood,1.1,-.08-i*.16,4.85+i*.7);
  // Beach chair, striped parasol, crate, and clothesline make the island lived-in.
  const chair=new THREE.Group();chair.position.set(6.7,0,3);chair.rotation.y=-.4;house.add(chair);const white=mat('#ebe5ca');mesh(chair,new THREE.BoxGeometry(1.1,.15,1.7),white,0,.7,0);const back=mesh(chair,new THREE.BoxGeometry(1.1,1.6,.12),mat('#68a8ab'),0,1.35,-.7);back.rotation.x=-.22;
  for(const xx of [-.45,.45])for(const zz of [-.6,.6])mesh(chair,new THREE.CylinderGeometry(.05,.05,.7,6),white,xx,.34,zz);
  cylinderBetween(house,new THREE.Vector3(8,0,0),new THREE.Vector3(8,4.5,0),.06,.06,wood);
  const umbrella=mesh(house,new THREE.ConeGeometry(2.7,1.2,12,1,true),mat('#d9775e',{side:THREE.DoubleSide}),8,4.5,0);
  for(const [px,pz,ps] of [[-19,61,1.05],[5,57,.9],[-25,39,.83],[8,84,1.12],[-30,80,.9]])palm(group,px,pz,ps);
}

function capsuleOutpost(group){
  const x=75,z=25,y=terrainHeight('earth',x,z),outpost=new THREE.Group();outpost.position.set(x,y,z);group.add(outpost);
  activeColliders.push({x,z,r:7.8,height:y+6.2,kind:'building'});
  activeColliders.push({x:x+15,z:z-1,r:3.3,height:y+6.8,kind:'building'});
  const shell=mat('#e5e6cb'),blue=mat('#438a97'),metal=mat('#85999d'),dark=mat('#274b60');
  mesh(outpost,new THREE.CylinderGeometry(8,8.6,.6,40),metal,0,.15,0);
  const dome=mesh(outpost,new THREE.SphereGeometry(7.4,32,16,0,Math.PI*2,0,Math.PI*.5),shell,0,.45,0,1,.76,1);
  mesh(outpost,new THREE.CylinderGeometry(7.4,7.4,.7,40),blue,0,2.1,0);
  mesh(outpost,new THREE.BoxGeometry(2.5,3.4,1),dark,0,2,7.05);mesh(outpost,new THREE.BoxGeometry(.1,3.3,1.1),metal,0,2,7.08);
  for(let i=0;i<9;i++){const a=i*Math.PI/9+Math.PI/2;const window=mesh(outpost,new THREE.BoxGeometry(1.25,1.45,.1),dark,Math.sin(a)*6.9,3.3,Math.cos(a)*6.9);window.rotation.y=a;}
  decal(outpost,'CAPSULE',0,4.7,5.2,4.5,.8,'#316675');
  const antenna=mesh(outpost,new THREE.CylinderGeometry(.1,.18,4.5,8),metal,0,7.8,0);mesh(outpost,new THREE.SphereGeometry(.45,10,8),blue,0,10.1,0);
  const dish=mesh(outpost,new THREE.SphereGeometry(2,16,8,0,Math.PI*2,0,Math.PI*.48),shell,0,9,0,1,.45,1);dish.rotation.z=.55;
  // A capsule shuttle, kept compact enough to read as a world-travel point.
  const ship=new THREE.Group();ship.position.set(15,0,-1);ship.rotation.y=-.35;outpost.add(ship);
  mesh(ship,new THREE.CylinderGeometry(3.5,3.8,.3,24),metal,0,.3,0);
  mesh(ship,new THREE.SphereGeometry(3.1,24,16),shell,0,2.9,0,1,1.05,1);
  const window=mesh(ship,new THREE.SphereGeometry(1.2,20,12),new THREE.MeshPhongMaterial({color:'#507f9d',shininess:90}),0,3.5,2.65,1,.9,.18);
  const ring=mesh(ship,new THREE.TorusGeometry(1.25,.18,10,28),blue,0,3.5,2.67);
  for(const s of [-1,1]){const leg=mesh(ship,new THREE.BoxGeometry(.7,2,1),metal,s*2.4,1.1,.4);leg.rotation.z=-s*.28;}
  mesh(ship,new THREE.CylinderGeometry(.5,.8,.5,10),blue,0,6.2,0);
  const sign=mesh(outpost,new THREE.BoxGeometry(4,1.8,.18),blue,11,2.9,8);decal(outpost,'DEPARTURES',11,2.9,8.11,3.6,.65,'#f4eacb');mesh(outpost,new THREE.CylinderGeometry(.12,.12,2,6),metal,11,1,8);
}

function namekVillage(group,x,z,large=false){
  const g=new THREE.Group();g.position.set(x,terrainHeight('namek',x,z),z);group.add(g);
  const plaster=mat('#d9d9be'),green=mat('#829e72'),dark=mat('#334e5b');const s=large?1.55:1;
  activeColliders.push({x,z,r:4.8*s,height:terrainHeight('namek',x,z)+8*s,kind:'building'});
  const home=mesh(g,new THREE.SphereGeometry(5*s,24,16),plaster,0,2.2*s,0,1,.92,1);
  mesh(g,new THREE.CylinderGeometry(5.1*s,5.1*s,.7*s,28),green,0,1.6*s,0);
  const door=mesh(g,new THREE.CapsuleGeometry(1.15*s,1.4*s,5,14),dark,0,1.7*s,4.1*s,1,1,.18);
  mesh(g,new THREE.TorusGeometry(1.35*s,.18*s,8,24),green,0,2.1*s,4.3*s,1,1.3,1);
  for(const a of [0,Math.PI*.66,Math.PI*1.33]){
    const hx=Math.sin(a)*2.5*s,hz=Math.cos(a)*2.5*s;const horn=new THREE.CatmullRomCurve3([new THREE.Vector3(hx,5*s,hz),new THREE.Vector3(hx*1.45,7*s,hz*1.4),new THREE.Vector3(hx*1.2,8*s,hz*1.2)]);mesh(g,new THREE.TubeGeometry(horn,8,.28*s,8),plaster);
  }
  for(let i=0;i<4;i++)mesh(g,new THREE.CylinderGeometry(1,.8,.35,14),plaster,0,.1,5*s+i*1.5,1,1,.7);
  // Small cultivation beds and pitcher plants.
  for(const sign of [-1,1])for(let i=0;i<3;i++){mesh(g,new THREE.SphereGeometry(.58,12,8),mat('#c0a7c0'),sign*(6*s+i*.6),.5,1.5+i*2,1,1.35,1);}
}

function kaioHome(group){
  const y=terrainHeight('kaio',-9,-8),g=new THREE.Group();g.position.set(-9,y,-8);group.add(g);
  activeColliders.push({x:-9,z:-8,r:6.1,height:y+8.2,kind:'building'});
  const cream=mat('#ece5c4'),blue=mat('#528d8f'),roof=mat('#bc6b5c'),dark=mat('#4b5860');
  mesh(g,new THREE.BoxGeometry(9,5.5,8),cream,0,2.7,0);
  const cap=mesh(g,new THREE.ConeGeometry(7.8,3,4),roof,0,6.6,0,1,1,.85);cap.rotation.y=Math.PI/4;
  mesh(g,new THREE.BoxGeometry(1.7,3.3,.2),dark,0,1.7,4.1);
  for(const sign of [-1,1]){mesh(g,new THREE.BoxGeometry(2,2,.2),blue,sign*2.8,3,4.1);mesh(g,new THREE.BoxGeometry(.1,2,.22),cream,sign*2.8,3,4.22);}
  decal(g,'界王',0,5,4.13,2.7,1.3,'#534f58');
  for(const [x,z,s]of [[20,-11,.82],[-23,18,.72],[14,28,.68]])palm(group,x,z,s,'kaio');
  // Kai's little car and a paved circular exercise road.
  const car=new THREE.Group();car.position.set(7,terrainHeight('kaio',7,-15)+.35,-15);car.rotation.y=-.7;group.add(car);
  const red=mat('#df6c55'),glass=mat('#9cceca'),black=mat('#374852');mesh(car,new THREE.BoxGeometry(3.8,.8,1.9),red,0,.7,0);mesh(car,new THREE.BoxGeometry(1.9,1,1.7),red,.2,1.5,0);mesh(car,new THREE.BoxGeometry(1.2,.7,1.73),glass,.1,1.55,0);
  for(const x of [-1.2,1.2])for(const z of [-1.02,1.02]){const wheel=mesh(car,new THREE.CylinderGeometry(.5,.5,.28,12),black,x,.45,z);wheel.rotation.x=Math.PI/2;}
  const roadGeo=new THREE.RingGeometry(37,41,96);roadGeo.rotateX(-Math.PI/2);const rp=roadGeo.attributes.position;for(let i=0;i<rp.count;i++)rp.setY(i,terrainHeight('kaio',rp.getX(i),rp.getZ(i))+.035);roadGeo.computeVertexNormals();mesh(group,roadGeo,mat('#9b9d84',{side:THREE.DoubleSide}));
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2,x=Math.sin(a)*39,z=Math.cos(a)*39;const stripe=mesh(group,new THREE.BoxGeometry(.35,.025,1.6),mat('#ece8be'),x,terrainHeight('kaio',x,z)+.06,z);stripe.rotation.y=a;stripe.castShadow=false;}
}

function crater(group,id,x,z,radius=13){
  const geo=new THREE.RingGeometry(radius*.65,radius,40,3);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){const xx=p.getX(i),zz=p.getZ(i),d=Math.hypot(xx,zz),h=terrainHeight(id,x+xx,z+zz)+.04+Math.sin(clamp((d-radius*.65)/(radius*.35),0,1)*Math.PI)*.6;p.setXYZ(i,x+xx,h,z+zz);}geo.computeVertexNormals();mesh(group,geo,mat(id==='namek'?'#47727e':'#9f8b68',{side:THREE.DoubleSide}));
  const pod=new THREE.Group();pod.position.set(x+5,terrainHeight(id,x+5,z-4)+.4,z-4);pod.rotation.set(.15,.6,-.3);group.add(pod);mesh(pod,new THREE.SphereGeometry(2.2,20,14),mat('#e4dfcc'),0,1.5,0,1,1.18,1);mesh(pod,new THREE.SphereGeometry(1.4,16,12),mat('#9c373c'),0,1.6,1.65,1,1.02,.3);mesh(pod,new THREE.TorusGeometry(1.45,.18,8,24),mat('#777976'),0,1.6,1.72);
  activeColliders.push({x:x+5,z:z-4,r:2.3,height:terrainHeight(id,x+5,z-4)+4.8,kind:'building'});
}

function trainingGround(group,id,x,z){
  const y=terrainHeight(id,x,z);const stone=mat(id==='namek'?'#92b5a2':'#b3a478'),wood=mat('#9c825c');
  // The ring is a landmark, not a gameplay boundary.
  const geo=new THREE.RingGeometry(10.7,11.1,72);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,terrainHeight(id,x+p.getX(i),z+p.getZ(i))-y+.04);geo.computeVertexNormals();mesh(group,geo,stone,x,y,z);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2,px=x+Math.sin(a)*12,pz=z+Math.cos(a)*12;mesh(group,new THREE.CylinderGeometry(.3,.4,1.6,8),wood,px,terrainHeight(id,px,pz)+.8,pz);}
}

function ambientMotes(group,id,animate,quality){
  const count=quality==='low'?50:120,positions=new Float32Array(count*3),random=rng(99),base=[];
  for(let i=0;i<count;i++){const x=(random()-.5)*180,z=(random()-.5)*170,y=terrainHeight(id,x,z)+1+random()*7;positions.set([x,y,z],i*3);base.push({x,y,z,phase:random()*6.28});}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const material=new THREE.PointsMaterial({color:id==='namek'?'#d2efcd':'#fff5c2',size:.12,transparent:true,opacity:.7,depthWrite:false});const points=new THREE.Points(geo,material);group.add(points);
  animate.push(t=>{for(let i=0;i<count;i++){positions[i*3]=base[i].x+Math.sin(t*.2+base[i].phase)*2;positions[i*3+1]=base[i].y+Math.sin(t*.37+base[i].phase)*.6;}geo.attributes.position.needsUpdate=true;});
}

// Merge immutable scenery by material. The character and effects remain separate
// and animated; world dressing generally costs one draw per surface palette.
function batchStatic(group){
  group.updateMatrixWorld(true);const buckets=new Map();
  group.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||o.material.isShaderMaterial||o.material.transparent)return;
    let p=o.parent;while(p&&p!==group){if(p.userData.noBatch)return;p=p.parent;}
    const key=o.material.uuid+':'+o.castShadow+':'+o.receiveShadow;
    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(o);
  });
  for(const objects of buckets.values()){
    if(objects.length<2)continue;const useColor=!!objects[0].material.vertexColors;
    const pos=[],normal=[],uv=[],color=[],v=new THREE.Vector3(),n=new THREE.Vector3();
    for(const o of objects){
      const g=o.geometry,a=g.attributes,idx=g.index,m=o.matrixWorld,nm=new THREE.Matrix3().getNormalMatrix(m),count=idx?idx.count:a.position.count;
      for(let j=0;j<count;j++){
        const i=idx?idx.getX(j):j;v.fromBufferAttribute(a.position,i).applyMatrix4(m);pos.push(v.x,v.y,v.z);
        if(a.normal)n.fromBufferAttribute(a.normal,i).applyMatrix3(nm).normalize();else n.set(0,1,0);normal.push(n.x,n.y,n.z);
        uv.push(a.uv?a.uv.getX(i):0,a.uv?a.uv.getY(i):0);
        if(useColor)color.push(a.color?a.color.getX(i):1,a.color?a.color.getY(i):1,a.color?a.color.getZ(i):1);
      }
      o.removeFromParent();
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(useColor)g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.computeBoundingSphere();
    const out=new THREE.Mesh(g,objects[0].material);out.castShadow=objects[0].castShadow;out.receiveShadow=objects[0].receiveShadow;out.name='batched-landscape';group.add(out);
    const kept=new Set();group.traverse(o=>{if(o.geometry)kept.add(o.geometry);});for(const o of objects)if(!kept.has(o.geometry))o.geometry.dispose();
  }
}

export function createWorld(scene,id='earth',{quality='auto',destroyed=[]}={}){
  if(!WORLD_META[id])id='earth';materialCache=new Map();activeColliders=[];const meta=WORLD_META[id],group=new THREE.Group(),animate=[];group.name=`landscape-${id}`;scene.add(group);
  const fogColor=id==='earth'?'#bbdce0':id==='namek'?'#a7d4bc':'#d7b2d9';scene.background=new THREE.Color(meta.color);scene.fog=new THREE.Fog(fogColor,id==='kaio'?85:150,id==='kaio'?630:540);
  makeSky(group,id,animate);makeTerrain(group,id,quality);makeWater(group,id,animate);
  if(id!=='kaio')makeRockscape(group,id,quality);makeVegetation(group,id,quality);ambientMotes(group,id,animate,quality);
  let landmarks=[],enemySpawns=[],pickups=[];
  if(id==='earth'){
    kameHouse(group);capsuleOutpost(group);trainingGround(group,id,23,27);trainingGround(group,id,-65,-65);crater(group,id,90,-115,17);
    landmarks=[
      {id:'roshi',name:'Kame House',x:0,z:42,type:'mentor',npc:'Roshi',role:'Turtle School master',activity:'teaching',facing:2.15,description:'Turtle School • Strength begins with discipline.'},
      {id:'krillin',name:'Krillin’s Training Spot',x:20,z:44,type:'mentor',npc:'Krillin',role:'Turtle School training partner',activity:'relaxed',facing:2.96,description:'Precision beats raw power. Learn the Destructo Disc.'},
      {id:'capsule',name:'Capsule Outpost',x:75,z:35,type:'travel',npc:'Bulma',role:'Capsule engineer and field researcher',activity:'radar',facing:1.28,description:'Bulma’s outdoor workshop • Radar research, capsule upgrades and departures.'},
      {id:'piccolo',name:'Wasteland Dojo',x:-65,z:-65,type:'mentor',npc:'Piccolo',role:'Wasteland mentor',activity:'meditating',facing:.65,description:'A harsher teacher. A deeper control of ki.'},
      {id:'raditz',name:'Impact Crater',x:90,z:-115,type:'boss',npc:'Raditz',description:'Something fell from the sky.'},
      {id:'forest',name:'Paozu Foothills',x:-48,z:18,type:'region',description:'Winding trails and hidden Dragon Balls.'},
      {id:'beach',name:'Turtle Coast',x:12,z:86,type:'region',description:'A quiet stretch of white sand.'},
    ];
    enemySpawns=[
      {id:'dummy-1',type:'dummy',x:14,z:27,level:1},{id:'dummy-2',type:'dummy',x:24,z:22,level:1},{id:'dummy-3',type:'dummy',x:32,z:30,level:1},
      {id:'earth-1',type:'saibaman',x:50,z:-18,level:2},{id:'earth-2',type:'saibaman',x:60,z:-22,level:2},{id:'earth-3',type:'saibaman',x:-24,z:-49,level:2},{id:'earth-4',type:'saibaman',x:-34,z:-57,level:3},
      {id:'earth-5',type:'saibaman',x:47,z:-89,level:3},{id:'earth-6',type:'saibaman',x:61,z:-80,level:3},
      {id:'raditz',type:'raditz',x:90,z:-115,level:6,boss:true},
    ];
    pickups=[[-40,32],[-75,65],[48,72],[110,6],[-76,-95],[36,-127],[117,-110]].map(([x,z],i)=>({id:`earth-ball-${i+1}`,type:'dragonball',x,z,stars:i+1}));
    pickups.push(...[[24,54],[-43,-22],[57,-57],[101,40],[-17,-85]].map(([x,z],i)=>({id:`earth-herb-${i+1}`,type:'herb',x,z})));
  }else if(id==='namek'){
    namekVillage(group,-4,54);namekVillage(group,0,-74,true);namekVillage(group,-71,-18);trainingGround(group,id,44,-20);crater(group,id,84,-87,12);
    landmarks=[{id:'dende',name:'Ajisa Village',x:5,z:50,type:'mentor',npc:'Dende',role:'Village healer',activity:'idle',facing:1.4,description:'A healer watches over the remaining villagers.'},{id:'elder',name:'Elder’s Sanctuary',x:0,z:-65,type:'mentor',npc:'Elder',role:'Keeper of the village',activity:'idle',facing:.1,description:'Discover the strength you have not yet awakened.'},{id:'namek-capsule',name:'Capsule Landing',x:0,z:65,type:'travel',npc:'Bulma',role:'Capsule expedition scientist',activity:'working',facing:-.79,description:'A working science camp beneath three suns. Research the islands or depart.'},{id:'namek-lake',name:'Three-Sun Basin',x:-82,z:40,type:'region',description:'Still violet waters under an unfamiliar sky.'}];
    enemySpawns=[{id:'scout-1',type:'scout',x:42,z:-16,level:6},{id:'scout-2',type:'scout',x:52,z:-25,level:6},{id:'scout-3',type:'scout',x:-62,z:-28,level:7},{id:'scout-4',type:'scout',x:-77,z:-35,level:7},{id:'captain',type:'captain',x:82,z:-90,level:9,boss:true}];
    pickups=[[62,41],[-119,-15],[-53,-112]].map(([x,z],i)=>({id:`namek-ball-${i+1}`,type:'dragonball',x,z,stars:i+1}));
    pickups.push(...[[5,43],[-35,-40],[74,-45]].map(([x,z],i)=>({id:`namek-herb-${i+1}`,type:'herb',x,z})));
  }else{
    kaioHome(group);trainingGround(group,id,18,3);
    landmarks=[{id:'king-kai',name:'King Kai’s Home',x:0,z:0,type:'mentor',npc:'King Kai',description:'Master your body beneath tenfold gravity.'},{id:'kaio-travel',name:'Snake Way Landing',x:0,z:20,type:'travel',description:'Return from the Other World.'}];
    enemySpawns=[{id:'gravity-1',type:'dummy',x:20,z:2,level:4},{id:'gravity-2',type:'dummy',x:12,z:8,level:4},{id:'gravity-3',type:'dummy',x:25,z:12,level:4}];
    pickups=[[25,-23],[-25,-15],[-20,30],[34,25]].map(([x,z],i)=>({id:`kaio-orb-${i+1}`,type:'ki',x,z}));
  }
  const activityAreas=ACTIVITY_AREAS[id];
  const hubs=createHubArt(group,{worldId:id,getHeight:(x,z)=>terrainHeight(id,x,z),colliders:activeColliders,gradientMap:sharedGradient,protectedAreas:[...activityAreas,{...meta.spawn,r:2},...landmarks.map(p=>({...p,r:1.1})),...enemySpawns.map(p=>({...p,r:1.8})),...pickups.map(p=>({...p,r:1.7}))]});
  const scenery=createDestructibleScenery(group,{worldId:id,getHeight:(x,z)=>terrainHeight(id,x,z),colliders:activeColliders,destroyed,protectedAreas:[{...meta.spawn,r:3},...landmarks.map(p=>({...p,r:3})),...enemySpawns.map(p=>({...p,r:2.2})),...pickups.map(p=>({...p,r:1.7})),...activityAreas]});
  batchStatic(group);
  return {group,id,spawn:{...meta.spawn},radius:meta.radius,waterLevel:id==='kaio'?-50:.15,landmarks,enemySpawns,pickups,hubDetails:hubs.details,colliders:activeColliders,getHeight:(x,z)=>terrainHeight(id,x,z),destructibles:scenery.destructibles,damageDestructible:scenery.damageDestructible,hitDestructible:scenery.hitDestructible,restoreDestroyed:scenery.restoreDestroyed,listDestroyed:scenery.listDestroyed,getDestructionStats:scenery.getDestructionStats,update(dt,time){for(const fn of animate)fn(time);hubs.update(dt,time);scenery.update(dt);},dispose(){scene.remove(group);const geos=new Set(),mats=new Set(),textures=new Set();group.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){mats.add(m);if(m.map)textures.add(m.map);}});for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();}};
}
