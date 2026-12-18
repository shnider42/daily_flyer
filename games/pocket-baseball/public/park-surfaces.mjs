// Small, reusable surface maps for the parts of a stadium that cover hundreds
// of metres. Built only on park changes, with no simulation RNG or frame work.
import * as THREE from './vendor/three.module.js';
import { getWallSegments } from './parks.mjs?v=0.16.0';

function rng(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// A seat section viewed from the field. Transparent gaps expose the actual
// underlying section colors. The nearer 3D fans still sit on their treads.
export function crowdMap(id){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=320;
  const c=canvas.getContext('2d'),rand=rng(48969);
  const shirts=['#e7e4d9','#d1cfbf','#688296','#354d68','#122f51','#ba554c','#ece3cf','#414c4b',
    ...({shea:['#f47738','#2854a5','#265686'],yankee:['#dce0e3','#19324a','#86a3b6'],wrigley:['#4265ad','#bd3449','#e8e1ce']}[id]||['#963335','#d9d8ca','#172f49'])];
  const skins=['#b07b5d','#7c4f3c','#cc9572','#e4b493','#936348'];
  const random=palette=>palette[Math.floor(rand()*palette.length)];
  for(let row=0;row<20;row++){
    const y=row*16;
    c.fillStyle='rgba(9,20,30,.29)';c.fillRect(0,y+12,512,4);
    c.fillStyle='rgba(222,219,194,.66)';c.fillRect(0,y+2,16,11);
    for(let seat=1;seat<32;seat++){
      const x=seat*16;
      c.fillStyle='rgba(7,20,25,.36)';c.fillRect(x+1,y+6,14,10);
      if(rand()<(id==='shea' ? .46 : .24))continue;
      const h=y+Math.floor(rand()*4);
      c.fillStyle=random(shirts);c.fillRect(x+2,h+7,12,8);
      c.fillStyle=random(skins);c.fillRect(x+5,h+1,6,6);
      c.fillStyle=rand()<.65?random(shirts):'#453936';c.fillRect(x+4,h,8,3);
    }
  }
  return canvas;
}

export function ivyMap(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const c=canvas.getContext('2d'),rand=rng(93199);
  c.fillStyle='#704635';c.fillRect(0,0,1024,256);
  for(let row=0;row<25;row++){
    c.fillStyle='#bc8669';c.fillRect(0,row*11,1024,1.5);
    for(let col=0;col<36;col++)c.fillRect(col*30+row%2*15,row*11,1.5,11);
  }
  const greens=['#1b4125','#204621','#245d2b','#376e32','#588432','#729341','#8fad4c'];
  for(let layer=0;layer<3;layer++){
    const radius=[17,8,4][layer];
    for(let i=0;i<1500*(layer+1);i++){
      const x=rand()*1024,y=rand()*253+8,canopy=Math.sin(x*.027)+Math.cos(y*.042+x*.034);
      if(y<13+canopy*6 || (y<65&&canopy< -1.75))continue;
      const k=Math.max(0,Math.min(6,Math.round(layer+1.25+canopy*.97+rand()*2.2-y/156)));
      c.fillStyle=greens[k];c.beginPath();
      c.ellipse(x,y,radius*(rand()+.45),radius*(.65+.4*rand()),rand()*3,0,Math.PI*2);c.fill();
    }
  }
  return canvas;
}

export function deckSection(item){
  if(item.id.startsWith('shea-horseshoe-deck-'))return [14,12,10,20][Number(item.id.at(-1))];
  if(item.id.startsWith('fenway-upper-bleachers-') && item.id!=='fenway-upper-bleachers-1')return 8;
  if(item.id.startsWith('yankee-upper-deck-'))return 17;
  if(item.id.startsWith('yankee-loge-deck-'))return 12;
  return 0;
}

function surfaceBatch(scene,canvas,quads,transparent=false){
  if(!quads.length)return;
  const xyz=[],uv=[],ix=[];
  for(const {points,sy=1,sx=1,offset=0} of quads){
    const i=xyz.length/3;
    for(const p of points)xyz.push(-p.x,p.y,p.z);
    uv.push(0,offset,sx,offset,sx,offset+sy,0,offset+sy);
    ix.push(i,i+1,i+2,i,i+2,i+3);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;map.anisotropy=4;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ix);
  const mat=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,transparent,depthWrite:!transparent,
    toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.forceSinglePass=true;
  const mesh=new THREE.Mesh(geo,mat);mesh.name=transparent?'crowd sections':'ivy';scene.add(mesh);
}

export function addParkSurfaces(scene,id,scenery,props){
  if(id==='fenway'){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const c=canvas.getContext('2d'),gradient=c.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'rgba(255,245,220,.55)');
    gradient.addColorStop(.42,'rgba(255,241,192,.18)');
    gradient.addColorStop(1,'rgba(255,240,180,0)');
    c.fillStyle=gradient;c.fillRect(0,0,128,128);
    const material=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),blending:THREE.AdditiveBlending,depthWrite:false});
    for(const bank of scenery.items){
      if(!/^fenway-light-tower-\d-light-1$/.test(bank.id))continue;
      const glow=new THREE.Sprite(material);glow.scale.set(35,17,1);
      glow.position.set(-bank.x,bank.y,bank.z-1.9);scene.add(glow);
    }
  }
  if(id==='wrigley'){
    const faces=getWallSegments(id).map(wall=>{
      const at=(p,y)=>({x:p.x-wall.normal.x*.055,y,z:p.z-wall.normal.z*.055});
      return {points:[at(wall.a,0),at(wall.b,0),at(wall.b,wall.height),at(wall.a,wall.height)],sx:Math.round(wall.length/13)};
    });
    surfaceBatch(scene,ivyMap(),faces);
  }
  const decks=[];
  for(const item of scenery.items){
    const rows=deckSection(item);
    if(rows)decks.push({points:item.points,sy:rows/20});
  }
  // Fan strips use the actual front edge of the physical seating. Keep empty
  // the dark backdrop immediately behind the pitcher and the aisle gaps.
  let index=0;
  for(const prop of props){
    if(prop.kind!=='bleachers')continue;
    let a,b;
    if(prop.shape==='polygon'&&prop.id.endsWith('-tread')){
      [a,b]=prop.points;
      if(Math.abs((a.x+b.x)/2)<10)continue;
    }else if(prop.shape==='box'){
      a={x:prop.x-prop.width/2,y:prop.y+prop.height/2,z:prop.z};
      b={...a,x:a.x+prop.width};
    }else continue;
    const top=p=>({...p,y:p.y+.88});
    const width=Math.hypot(b.x-a.x,b.z-a.z);
    decks.push({points:[a,b,top(b),top(a)],sx:Math.max(.18,width/22),sy:.049,offset:(index++*7%20)*.05});
  }
  if(decks.length)surfaceBatch(scene,crowdMap(id),decks,true);
}
