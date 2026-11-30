import * as THREE from './vendor/three.module.js';
import {CELL,clamp} from './core.mjs';
import {webglResolution,resolutionScale} from './graphics-policy.mjs';
const temp=new THREE.Object3D();
const palettes={
  1:{wall:'#7e8676',floor:'#484d40',trim:0x3e4c43,fog:0x121914,ambient:.8},
  2:{wall:'#b6a56a',floor:'#746642',trim:0x7b6e3d,fog:0x665f3b,ambient:1.9},
  3:{wall:'#4e5556',floor:'#343e3e',trim:0x202929,fog:0x04090a,ambient:.46},
  4:{wall:'#929c91',floor:'#4d6260',trim:0x355452,fog:0x263a39,ambient:1.1,ceiling:'#a4ada4',finish:'tile'},
  5:{wall:'#67767b',floor:'#444b4d',trim:0x354345,fog:0x111e24,ambient:.72,ceiling:'#7b8583',finish:'concrete'},
  6:{wall:'#a19884',floor:'#64594b',trim:0x554b3d,fog:0x2b2721,ambient:.86,ceiling:'#b9ac92',finish:'plaster'}
};

function serviceTexture(kind,color,finish){
  const c=document.createElement('canvas');c.width=c.height=256;
  const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,256,256);
  let seed=kind==='floor'?314:8104;
  const r=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<12000;i++){
    x.fillStyle=r()>.5?'#eee9d60c':'#111b1b10';
    x.fillRect(r()*256,r()*256,1+r()*2,1+r()*2);
  }
  x.strokeStyle='#122b2b38';x.lineWidth=kind==='floor'?2:1;
  if(finish==='tile'||kind==='floor'){
    const unit=kind==='floor'?64:32;
    for(let i=0;i<=256;i+=unit){x.beginPath();x.moveTo(0,i);x.lineTo(256,i);x.moveTo(i,0);x.lineTo(i,256);x.stroke();}
    if(kind==='wall'){
      x.fillStyle='#375b5590';x.fillRect(0,177,256,21);
      x.fillStyle='#cccec53a';x.fillRect(0,175,256,2);
    }
  }else if(finish==='concrete'){
    x.fillStyle='#192c3040';x.fillRect(0,137,256,44);
    x.fillStyle='#c8b07a65';x.fillRect(0,137,256,3);
    x.strokeStyle='#202f3138';x.lineWidth=2;
    x.strokeRect(1,1,254,254);
    for(const a of[12,244])for(const b of[12,244]){x.fillStyle='#263b3d';x.beginPath();x.arc(a,b,2.2,0,Math.PI*2);x.fill();}
  }else{
    x.fillStyle='#544b3d77';x.fillRect(0,171,256,85);
    x.fillStyle='#baa78d88';x.fillRect(0,170,256,3);
    for(let i=0;i<256;i+=42){x.fillStyle='#1b1b1624';x.fillRect(i,174,1,82);}
  }
  // Uneven damp staining is baked once into a small texture, not drawn each frame.
  for(let i=0;i<9;i++){
    x.fillStyle=`rgba(18,30,26,${.015+r()*.045})`;
    x.fillRect(r()*256,185+r()*40,8+r()*26,35+r()*42);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;return t;
}
function texture(kind,color){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,256,256);let rand=1709;const r=()=>{rand=(rand*1664525+1013904223)>>>0;return rand/4294967296;};for(let i=0;i<19000;i++){const a=r()*.085;x.fillStyle=r()>.5?`rgba(255,255,240,${a})`:`rgba(0,0,0,${a})`;x.fillRect(r()*256,r()*256,1+r()*2,1+r()*2);}if(kind==='wall'){x.strokeStyle='rgba(32,30,17,.11)';x.lineWidth=1;for(let i=0;i<256;i+=16){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.stroke();}for(let y=12;y<220;y+=30)for(let i=8;i<256;i+=32){x.strokeStyle='rgba(50,48,17,.12)';x.beginPath();x.ellipse(i,y,4,8,0,0,Math.PI*2);x.stroke();}x.fillStyle='rgba(10,18,12,.38)';x.fillRect(0,231,256,25);x.fillStyle='rgba(255,255,225,.07)';x.fillRect(0,230,256,2);for(let i=0;i<12;i++){x.fillStyle=`rgba(22,19,6,${r()*.06})`;x.fillRect(r()*256,90+r()*120,4+r()*20,r()*50);}}else if(kind==='floor'){x.strokeStyle='rgba(0,0,0,.15)';for(let i=0;i<256;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.stroke();}}else{x.strokeStyle='rgba(0,0,0,.18)';x.lineWidth=3;x.strokeRect(0,0,256,256);x.strokeRect(128,0,128,256);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.anisotropy=2;return t;}
function textMap(lines,bg='#252e28',fg='#d9deca',w=512,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,w,h);x.strokeStyle=fg;x.globalAlpha=.22;x.strokeRect(7,7,w-14,h-14);x.globalAlpha=1;x.textAlign='center';x.textBaseline='middle';const list=lines.split('\n');list.forEach((s,i)=>{x.font=`${i===0?'500':'400'} ${list.length>2?29:42}px ${i===0?'Georgia':'monospace'}`;x.fillStyle=fg;x.fillText(s,w/2,h/2+(i-(list.length-1)/2)*54,w-35);});const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
export class Renderer{
constructor(canvas){this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false});this.q='medium';this.resolutionScale=1;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(73,1,.045,380);this.camera.rotation.order='YXZ';this.scene.add(this.camera);this.world=new THREE.Group();this.scene.add(this.world);this.textures={};this.temporaryTextures=[];for(const [id,pal] of Object.entries(palettes)){const make=pal.finish?(kind,color)=>serviceTexture(kind,color,pal.finish):texture;this.textures[id]={wall:make('wall',pal.wall),floor:make('floor',pal.floor),ceiling:texture('ceiling',pal.ceiling||(Number(id)===2?'#b2af8f':'#72766b'))};}this.ambient=new THREE.HemisphereLight(0xe7ebc4,0x141d18,.8);this.scene.add(this.ambient);this.flashlight=new THREE.SpotLight(0xe4ebda,36,32,.68,.8,1.5);this.flashlight.position.set(.14,-.12,.03);this.camera.add(this.flashlight);this.flashTarget=new THREE.Object3D();this.flashTarget.position.set(0,0,-10);this.camera.add(this.flashTarget);this.flashlight.target=this.flashTarget;this.lamp=new THREE.PointLight(0xe9e2ba,10,18,1.6);this.scene.add(this.lamp);this.entity=null;this.lastRevision=-1;this.resize();}
resize(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
  const size=webglResolution(w,h,globalThis.devicePixelRatio||1,this.q,this.resolutionScale);
  // CSS owns the display dimensions; keep Three's internal pixel ratio at one
  // and set the drawing buffer directly so changing quality resizes only once.
  if(this.canvas.width!==size.width||this.canvas.height!==size.height){
    this.renderer.setSize(size.width,size.height,false);
  }
  this.resolution=size;
  if(this.camera.aspect!==w/h){this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
}
quality(q){this.q=['low','medium','high'].includes(q)?q:'medium';this.resolutionScale=1;this.resize();}
setResolutionScale(value){
  const scale=resolutionScale(value);
  if(scale===this.resolutionScale)return false;
  this.resolutionScale=scale;this.resize();return true;
}
getResolution(){return {...this.resolution};}
getDeviceInfo(){
  if(!this.deviceInfo){
    this.deviceInfo={type:'webgl',label:'WebGL'};
    try{
      const gl=this.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
      const label=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      if(typeof label==='string'&&label)this.deviceInfo.label=label;
    }catch{}
  }
  return {...this.deviceInfo};
}
mat(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.88,...extra});}
box(w,h,d,x,y,z,mat){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);this.world.add(m);return m;}
plane(w,h,x,y,z,mat,yaw=0){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=yaw;this.world.add(m);return m;}
sign(text,x,y,z,yaw=0,bg,fg,w=1.5,h=.65){const t=textMap(text,bg,fg);this.temporaryTextures.push(t);return this.plane(w,h,x,y,z,new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}),yaw);}
clear(){const gs=new Set(),ms=new Set();this.world.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>ms.add(m));}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());this.world.clear();this.temporaryTextures.forEach(t=>t.dispose());this.temporaryTextures=[];this.entity=null;this.glimpse=null;this.gardenWater=null;this.hanging=[];this.rearDoor=null;this.waterMeshes=[];this.signalMeshes=[];this.inspectionMeshes=[];this.disturbance=null;this.ceilingLights=null;}
instances(geo,mat,entries){if(!entries.length){geo.dispose();mat.dispose();return;}const m=new THREE.InstancedMesh(geo,mat,entries.length);entries.forEach((e,i)=>{temp.position.set(e[0],e[1],e[2]);temp.rotation.set(e[3]||0,e[4]||0,0);temp.scale.set(1,1,1);temp.updateMatrix();m.setMatrixAt(i,temp.matrix);});m.computeBoundingSphere();this.world.add(m);return m;}
build(s){this.clear();this.state=s;this.lastRevision=s.revision;this.isGarden=s.phase==='garden';if(this.isGarden){this.garden(s);return;}const pal=palettes[s.level]||palettes[1],H=s.level===3?(s.roomVariant===1?4.8:3.3):3.5;this.height=H;this.scene.background=new THREE.Color(pal.fog);this.scene.fog=new THREE.FogExp2(pal.fog,s.level===2?.024:s.level===3?.048:.026);this.ambient.intensity=pal.ambient;this.ambient.color.set(s.level===2?0xffefbd:0xc8d6ce);this.lamp.position.set(s.player.x,H-.4,s.player.z-2);this.lamp.intensity=s.level===2?14:8;
const walls=[],floors=[],ceilings=[],lights=[];for(let z=0;z<s.map.length;z++)for(let x=0;x<s.map[0].length;x++){const wx=(x+.5)*CELL,wz=(z+.5)*CELL;if(s.map[z][x]===0){if(!(s.level===2&&s.chasing&&Math.hypot(wx-s.hole.x,wz-s.hole.z)<.1))floors.push([wx,0,wz,-Math.PI/2]);ceilings.push([wx,H,wz,Math.PI/2]);if((z%4===2&&x%3===2)||(s.level===2&&z%6===3&&x%6===3))lights.push([wx,H-.025,wz,-Math.PI/2]);}else if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>s.map[z+dz]?.[x+dx]===0))walls.push([wx,H/2,wz]);}
this.instances(new THREE.BoxGeometry(CELL,H,CELL),this.mat(0xffffff,{map:this.textures[s.level].wall}),walls);this.instances(new THREE.PlaneGeometry(CELL,CELL),this.mat(0xffffff,{map:this.textures[s.level].floor}),floors);this.instances(new THREE.PlaneGeometry(CELL,CELL),this.mat(s.level===3?0x6b7673:0xffffff,{map:this.textures[s.level].ceiling}),ceilings);this.ceilingLights=this.instances(new THREE.PlaneGeometry(.65,1.25),new THREE.MeshBasicMaterial({color:s.level===3?0x8b9d96:0xfff8d4}),lights);
for(const d of s.doors)this.door(d,s);for(const item of s.items){if(item.kind==='note'){const mat=this.mat(0xd1cbb1);const m=this.box(.48,.03,.66,item.x,.7,item.z,mat);m.rotation.y=.15;this.box(.7,.68,.8,item.x,.34,item.z,this.mat(0x292f29));this.sign('READ',item.x,1.15,item.z,0,'#c8c2ac','#30372f',.5,.22);}if(item.kind==='tool'){this.box(.65,.75,.65,item.x,.375,item.z,this.mat(0x766c4d));this.box(.3,.18,.5,item.x,.85,item.z,this.mat(0x32433e));this.box(.18,.02,.16,item.x,.95,item.z-.08,new THREE.MeshBasicMaterial({color:0xa8d7a6}));}}
for(const prop of s.props){if(prop.kind==='chair'){this.box(.65,.12,.65,prop.x,.48,prop.z,this.mat(0x795f45));this.box(.65,.7,.12,prop.x,.85,prop.z+.3,this.mat(0x665640));for(const dx of[-.25,.25])for(const dz of[-.25,.25])this.box(.06,.48,.06,prop.x+dx,.24,prop.z+dz,this.mat(0x30362e));}if(prop.kind==='cabinet'){this.box(.7,1.25,.7,prop.x,.625,prop.z,this.mat(0x5b5e4f));for(const y of[.3,.7,1.1])this.box(.3,.035,.03,prop.x,y,prop.z+.36,this.mat(0xc0b799));}if(prop.kind==='closedDoor'){this.rearDoor=this.box(1.4,2.7,.12,prop.x,1.35,prop.z,this.mat(0x252d2b));this.sign('NO HANDLE',prop.x,1.8,prop.z-.08,Math.PI,'#262f2b','#7c8780',.7,.25);}}
if(s.level===1){this.sign('104\nSERVICE ACCESS',11.5*CELL,2.25,18*CELL-.015,0,'#28382f','#c4d2be',1.5,.65);this.sign('EXIT\n↑',11.5*CELL,2.2,8*CELL,0,'#244337','#cfdec4',.75,.6);this.sign(s.loops>1?'YOU WERE HERE':'PLEASE REMEMBER',10*CELL,2.3,18.01*CELL,0,'#aea991','#393c2e',1.4,.55);this.glimpse=this.makeEntity(false);this.glimpse.visible=false;this.world.add(this.glimpse);}
if(s.level===2){this.sign('FIELD EQUIPMENT',4.5*CELL,1.65,27.1*CELL,0,'#ada171','#383b29',1.35,.4);if(s.chasing){const rim=this.mat(0x403b27);for(const dx of[-1,1])this.box(.12,.04,CELL,s.hole.x+dx*CELL/2,.025,s.hole.z,rim);for(const dz of[-1,1])this.box(CELL,.04,.12,s.hole.x,.025,s.hole.z+dz*CELL/2,rim);this.box(CELL,4,.06,s.hole.x,-2,s.hole.z-CELL/2,this.mat(0x151d19));this.box(CELL,.1,CELL,s.hole.x,-4,s.hole.z,new THREE.MeshBasicMaterial({color:0x010202}));const glow=new THREE.PointLight(0x92b9aa,3,7,2);glow.position.set(s.hole.x,-.2,s.hole.z);this.world.add(glow);for(let i=1;i<4;i++){const m=this.plane(.12,.65,s.hole.x+.15*i,.012,s.hole.z+1.4+i*.75,this.mat(0x2e3b2c));m.rotation.x=-Math.PI/2;}}}
if(s.level===3&&s.phase==='doors'){const lines=s.choices<3?'PLEASE DO NOT LEAVE':s.choices===3?'BE STILL':s.choices===4?'LOOK BACK':s.choices>=5?'STAY WITH ME':'104';this.sign(lines,s.player.x,2.05,s.player.z-1.8,0,'#283131','#92a39c',1.4,.38);}
if(s.level>=4)this.serviceDetails(s);
if(s.entity){this.entity=this.makeEntity(s.phase==='ghost');this.world.add(this.entity);}
}
door(d,s){const w=s.level===1?1.4:1.5,h=2.7;const group=new THREE.Group();group.position.set(d.x,0,d.z);group.rotation.y=d.yaw;const frameMat=this.mat(s.level===1?0x586557:0x1c2928),wood=this.mat(s.level===1?0x596658:0x263b3a);const make=(a,b,c,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),mat);m.position.set(x,y,z);group.add(m);return m;};make(w+.2,h+.12,.15,0,h/2,0,frameMat);make(w-.14,h-.12,.12,0,h/2,.09,wood);make(.08,.1,.07,w*.34,1.1,.18,this.mat(0xc0ac73));for(const y of[.6,1.8])make(w-.36,.8,.035,0,y,.16,this.mat(s.level===1?0x687663:0x314441));this.world.add(group);const face=new THREE.Vector3(0,0,.19).applyAxisAngle(new THREE.Vector3(0,1,0),d.yaw);this.sign(d.label||(s.level===1?'•'.repeat(d.id):String(104+s.choices)),d.x+face.x,2.3,d.z+face.z,d.yaw,s.level===1?'#bdb89b':'#293f3d',s.level===1?'#28352a':'#a4b7a8',d.label?1.2:.55,.24);}
serviceDetails(s){
  const lockedGate=(s.gate||[]).filter(cell=>s.map[cell.z]?.[cell.x]!==0);
  if(lockedGate.length){
    const x=lockedGate.reduce((sum,cell)=>sum+(cell.x+.5)*CELL,0)/lockedGate.length;
    const z=(lockedGate[0].z+1)*CELL+.025,width=lockedGate.length*CELL;
    this.plane(width,this.height,x,this.height/2,z,this.mat(0x4c5c56,{metalness:.35}));
    const slat=this.mat(0x2b403b);
    for(let i=0;i<lockedGate.length*5;i++)this.box(.025,this.height,.02,x-width/2+i*width/(lockedGate.length*5),this.height/2,z+.015,slat);
    this.sign('ACCESS LOCKED',x,2,z+.04,0,'#333f37','#c7b98e',1.5,.35);
  }
  for(const area of s.waterAreas||[]){
    const water=this.plane(area.width,area.depth,area.x,.1,area.z,
      this.mat(0x678f86,{metalness:.2,roughness:.22,transparent:true,opacity:.56,depthWrite:false}));
    water.rotation.x=-Math.PI/2;this.waterMeshes.push(water);
    // Reflections are broad and still: motion comes from the player, not a screen effect.
    const reflection=this.plane(area.width*.42,Math.min(1.2,area.depth),area.x,.105,area.z,
      new THREE.MeshBasicMaterial({color:0xbdc9b3,transparent:true,opacity:.09,depthWrite:false}));
    reflection.rotation.x=-Math.PI/2;this.waterMeshes.push(reflection);
  }
  for(const refuge of s.refuges||[]){
    const mat=new THREE.MeshBasicMaterial({color:0xc8bd90});
    this.box(.3,.12,.12,refuge.x,2.45,refuge.z,mat);
    this.sign('STAFF',refuge.x,2.1,refuge.z+.1,0,'#47544a','#c6c6a8',.55,.2);
  }
  for(const field of s.inspections||[]){
    const housing=this.mat(0x514c3b,{metalness:.35});
    this.box(.9,.18,.54,field.x,this.height-.14,field.z,housing);
    const lamp=this.box(.7,.04,.35,field.x,this.height-.25,field.z,
      new THREE.MeshBasicMaterial({color:0xc9ad71}));
    const pool=this.plane(field.width,field.depth,field.x,.025,field.z,
      new THREE.MeshBasicMaterial({color:0xebc37d,transparent:true,opacity:.24,depthWrite:false}));
    pool.rotation.x=-Math.PI/2;
    for(const side of[-1,1]){
      this.box(field.width,.012,.035,field.x,.009,field.z+side*field.depth/2,this.mat(0xa89565));
    }
    this.inspectionMeshes.push({lamp,pool});
  }
  if(s.level===4){
    this.disturbance=this.makeEntity(false);this.disturbance.visible=false;this.world.add(this.disturbance);
  }
  for(const item of s.items){
    if(item.kind==='control')this.control(item,s);
    if(item.kind==='exit'){
      this.door({...item,id:0,label:s.level===4?'NORTH ACCESS':s.level===5?'RECORDS':'LAST SERVICE',yaw:item.yaw||0},s);
      this.sign(item.locked?'LOCKED':'RELEASED',item.x,1.7,item.z+.22,0,
        item.locked?'#423a2b':'#2b4a3f',item.locked?'#d2b78a':'#c6ddbd',.7,.22);
    }
  }
  for(const prop of s.props){
    if(prop.kind==='sign')this.sign(prop.text||'',prop.x,prop.elevation||2.15,prop.z,prop.yaw||0,
      prop.bg||'#b3b6a5',prop.fg||'#293933',prop.width||2.1,prop.height||.62);
    if(prop.kind==='bench'){
      this.box(1.65,.13,.6,prop.x,.49,prop.z,this.mat(0x665c48));
      this.box(1.65,.58,.1,prop.x,.81,prop.z+.25,this.mat(0x75684e));
      for(const dx of[-.66,.66])this.box(.1,.47,.48,prop.x+dx,.235,prop.z,this.mat(0x333e38));
    }
    if(prop.kind==='pipe'){
      const material=this.mat(0x596e68,{metalness:.28});
      const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,2.8,8),material);
      shaft.position.set(prop.x,1.4,prop.z);this.world.add(shaft);
      for(const y of[.45,2.55])this.box(.38,.12,.34,prop.x,y,prop.z,material);
    }
    if(prop.kind==='shelf'){
      const frame=this.mat(0x3c4d4a),paper=this.mat(0x9c9b81);
      for(const dx of[-.65,.65])this.box(.08,2.35,.75,prop.x+dx,1.175,prop.z,frame);
      for(const y of[.45,1.15,1.85]){
        this.box(1.4,.07,.8,prop.x,y,prop.z,frame);
        for(let i=0;i<3;i++)this.box(.36,.41,.55,prop.x-.43+i*.43,y+.24,prop.z,paper);
      }
    }
  }
}

animateService(s){
  const water=clamp(s.puzzle?.water??0,0,1);
  for(let i=0;i<this.waterMeshes.length;i++){
    const mesh=this.waterMeshes[i];mesh.position.y=.018+water*.082+(i%2?.004:0);
    mesh.material.opacity=water*(i%2?.09:.56);mesh.visible=water>.005;
  }
  if(s.level===5){
    const hum=!!s.puzzle?.hum,warning=!!s.puzzle?.warning;
    this.ceilingLights?.material.color.set(warning?0xc5a25c:hum?0xb8cea1:0x3c4943);
    this.ambient.intensity=hum?.82:.55;
    this.lamp.intensity=hum?8:5;
  }
  for(let i=0;i<this.inspectionMeshes.length;i++){
    const {lamp,pool}=this.inspectionMeshes[i],field=s.inspections?.[i];
    if(!field)continue;
    const active=!!field.active,warning=!!field.warning;
    lamp.material.color.set(active?0xffe1a0:warning?0xc9984e:0x6b6757);
    pool.material.opacity=active?.32:warning?.08:0;
    pool.visible=active||warning;
  }
  if(this.disturbance){
    const d=s.disturbance;this.disturbance.visible=!!d&&s.time<d.until;
    if(d)this.disturbance.position.set(d.x,0,d.z);
  }
}

control(item,s){
  const x=item.x,z=item.z,active=!!item.active;
  const body=this.mat(s.level===4?0x4d6862:0x4a5656,{metalness:.22});
  const brass=this.mat(0x99876b,{metalness:.4,roughness:.6});
  const indicator=new THREE.MeshBasicMaterial({color:active?0xbbce9c:0x807553});
  this.box(.8,1.55,.36,x,.775,z,body);
  this.box(.87,.07,.45,x,1.55,z,brass);
  this.box(.13,.08,.035,x+.25,1.35,z+.2,indicator);
  if(item.controlType==='valve'){
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(.26,.04,5,16),brass);
    wheel.position.set(x,.95,z+.3);wheel.rotation.z=active?Math.PI/3:0;
    this.world.add(wheel);
    for(const angle of[0,Math.PI/2]){
      const bar=this.box(.51,.035,.04,x,.95,z+.3,brass);
      bar.rotation.z=angle+(active?Math.PI/3:0);
    }
    this.box(.13,.13,.16,x,.95,z+.22,body);
  }else{
    this.box(.24,.52,.06,x,1.04,z+.22,this.mat(0x253632));
    const handle=this.box(.29,.09,.2,x,active?1.21:.84,z+.32,brass);
    handle.rotation.x=active?-.35:.35;
  }
  this.sign(item.label||String(item.id||''),x,1.79,z+.2,0,'#b9baa6','#2d3c36',1.2,.32);
  if(item.active)this.sign('SET',x,.38,z+.2,0,'#344d42','#ced6b7',.45,.18);
}

makeEntity(ghost){const g=new THREE.Group();if(ghost){const mat=new THREE.MeshStandardMaterial({color:0xbccdc5,emissive:0x2e423c,transparent:true,opacity:.66,roughness:1,side:THREE.DoubleSide});const body=new THREE.Mesh(new THREE.ConeGeometry(.62,2.2,13,5,true),mat);body.rotation.z=Math.PI;body.position.y=1.1;body.scale.z=.42;g.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.27,12,10),mat);head.position.set(0,2.35,0);head.scale.set(.8,1.25,.65);g.add(head);const face=new THREE.Mesh(new THREE.PlaneGeometry(.22,.3),new THREE.MeshBasicMaterial({color:0x172a25,side:THREE.DoubleSide,transparent:true,opacity:.7}));face.position.set(0,2.33,.17);g.add(face);for(let i=0;i<7;i++){const strip=new THREE.Mesh(new THREE.PlaneGeometry(.12,.9+i*.08),mat);strip.position.set((i-3)*.13,.38,0);strip.rotation.z=(i-3)*.05;g.add(strip);}}else{const mat=this.mat(0x161c15,{metalness:.75,roughness:.48});const body=new THREE.Mesh(new THREE.CylinderGeometry(.17,.26,1.65,6),mat);body.position.y=1.7;body.rotation.z=.18;g.add(body);const head=new THREE.Mesh(new THREE.IcosahedronGeometry(.28,0),mat);head.scale.set(.7,1.7,1);head.position.set(.18,2.76,0);g.add(head);for(const side of[-1,1]){for(let i=0;i<3;i++){const limb=new THREE.Mesh(new THREE.CylinderGeometry(.035,.06,1.1,5),mat);limb.position.set(side*(.28+i*.22),1.9-i*.55,.12*i);limb.rotation.z=side*(.65-i*.3);g.add(limb);}const leg=new THREE.Mesh(new THREE.CylinderGeometry(.05,.08,1.45,5),mat);leg.position.set(side*.3,.6,0);leg.rotation.z=side*.3;g.add(leg);}const eye=new THREE.Mesh(new THREE.PlaneGeometry(.16,.025),new THREE.MeshBasicMaterial({color:0x899b62,side:THREE.DoubleSide}));eye.position.set(.18,2.75,.25);g.add(eye);}return g;}
garden(s){
const center=22.8;this.scene.background=new THREE.Color(0xb8d3ce);this.scene.fog=new THREE.Fog(0xb8d3ce,45,110);this.ambient.intensity=2.5;this.ambient.color.set(0xffefd1);this.lamp.intensity=40;this.lamp.position.set(center,8,15);
const stone=this.mat(0xc9c2a2),white=this.mat(0xe8ddbe),green=this.mat(0x496f50),leaf=this.mat(0x6d8b60),pink=this.mat(0xeebbc5),cream=this.mat(0xf5ddb0),wood=this.mat(0x6b7050);
this.box(50,.2,55,center,-.1,25,stone);
const sky=document.createElement('canvas');sky.width=64;sky.height=256;const skyctx=sky.getContext('2d'),skygrad=skyctx.createLinearGradient(0,0,0,256);skygrad.addColorStop(0,'#8eb8ba');skygrad.addColorStop(.7,'#d4d9ba');skygrad.addColorStop(1,'#f5dfb4');skyctx.fillStyle=skygrad;skyctx.fillRect(0,0,64,256);const skytex=new THREE.CanvasTexture(sky);skytex.colorSpace=THREE.SRGBColorSpace;this.temporaryTextures.push(skytex);this.plane(110,70,center,25,-11,new THREE.MeshBasicMaterial({map:skytex}));
const glow=document.createElement('canvas');glow.width=glow.height=128;const gx=glow.getContext('2d'),gg=gx.createRadialGradient(64,64,6,64,64,64);gg.addColorStop(0,'#fff5ccdc');gg.addColorStop(.3,'#ffe5ac75');gg.addColorStop(1,'#ffe7b000');gx.fillStyle=gg;gx.fillRect(0,0,128,128);const glowtex=new THREE.CanvasTexture(glow);glowtex.colorSpace=THREE.SRGBColorSpace;this.temporaryTextures.push(glowtex);this.plane(12,12,center,7.2,2,new THREE.MeshBasicMaterial({map:glowtex,transparent:true,depthWrite:false}));const sun=new THREE.Mesh(new THREE.CircleGeometry(1.25,32),new THREE.MeshBasicMaterial({color:0xffedbd}));sun.position.set(center,7.2,1.95);this.world.add(sun);
// The reflecting pool leads directly to an arch visible even in portrait.
this.box(6.3,.16,20.7,center,.02,24.2,white);
const water=document.createElement('canvas');water.width=256;water.height=512;const wc=water.getContext('2d'),wg=wc.createLinearGradient(0,0,256,0);wg.addColorStop(0,'#388e8c');wg.addColorStop(.38,'#6eb9ac');wg.addColorStop(.5,'#c4c7a2');wg.addColorStop(.62,'#6eb9ac');wg.addColorStop(1,'#388e8c');wc.fillStyle=wg;wc.fillRect(0,0,256,512);for(let i=0;i<70;i++){const y=i*7.6;wc.strokeStyle=i%3?'#dce9c631':'#f9e6bc88';wc.lineWidth=i%4?.7:1.5;wc.beginPath();for(let x=0;x<=256;x+=8){const yy=y+Math.sin(x*.052+i)*1.6;x?wc.lineTo(x,yy):wc.moveTo(x,yy);}wc.stroke();}this.gardenWater=new THREE.CanvasTexture(water);this.gardenWater.colorSpace=THREE.SRGBColorSpace;this.gardenWater.wrapT=THREE.RepeatWrapping;this.temporaryTextures.push(this.gardenWater);const pool=this.plane(5.6,20,center,.11,24.2,this.mat(0xffffff,{map:this.gardenWater,metalness:.22,roughness:.22}));pool.rotation.x=-Math.PI/2;
const archZ=12,spring=4.6,radius=4.4;for(const x of[center-radius,center+radius]){this.box(.72,spring,.85,x,spring/2,archZ,white);this.box(1.1,.24,1.1,x,.12,archZ,white);this.box(1.1,.3,1.1,x,spring-.12,archZ,white);}const arch=new THREE.Mesh(new THREE.TorusGeometry(radius,.36,8,32,Math.PI),white);arch.position.set(center,spring,archZ);this.world.add(arch);const inset=new THREE.Mesh(new THREE.TorusGeometry(radius-.43,.055,5,32,Math.PI),stone);inset.position.set(center,spring,archZ+.14);this.world.add(inset);this.box(.68,.8,.92,center,spring+radius-.1,archZ,white);this.box(10,.2,2.1,center,.02,archZ,white);
for(let i=0;i<6;i++){const z=8+i*6;for(const x of[11,35]){this.box(.65,6,.65,x,3,z,white);const sideArch=new THREE.Mesh(new THREE.TorusGeometry(3,.24,6,20,Math.PI),white);sideArch.position.set(x,6,z+3);sideArch.rotation.y=Math.PI/2;this.world.add(sideArch);}}
const foliage=(x,z,tall=false,index=0)=>{const crown=tall?3.5:.9,size=tall?1.45:.8;if(tall){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.09,.16,2.9,6),wood);trunk.position.set(x,1.45,z);this.world.add(trunk);}for(let k=0;k<3;k++){const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(size,1),k===2?leaf:green);bush.position.set(x+Math.sin(k*2.1)*size*.45,crown+(k===2?.32:0),z+Math.cos(k*2.1)*size*.3);bush.scale.set(1,k===2?.8:1,1);this.world.add(bush);}for(let j=0;j<(tall?12:7);j++){const angle=j*2.4+index,flower=new THREE.Mesh(new THREE.IcosahedronGeometry(tall?.18:.12,0),j%3?pink:cream);flower.position.set(x+Math.sin(angle)*size*.95,crown+.25+Math.cos(j*1.4)*size*.62,z+Math.cos(angle)*size*.95);this.world.add(flower);}};
for(let i=0;i<4;i++)for(const x of[17.9,27.7])foliage(x,13+i*4.2,i===1,i);
for(let i=0;i<3;i++)for(const x of[19.5,26.1])foliage(x,27+i*2.6,false,i+4);
this.sign('YOU MADE IT',center,1.8,6,0,'#d4d4b6','#63785a',2.4,.4);
}

render(s,dt,settings={},menu=false){if(this.state!==s||this.lastRevision!==s.revision)this.build(s);const p=s.player,bob=settings.bob===false?0:Math.sin(s.step*3.3)*.025*Math.min(1,s.moving/2.8);this.camera.position.set(p.x,1.58+bob,p.z);this.camera.rotation.y=-p.yaw;this.camera.rotation.x=p.pitch||0;if(this.camera.fov!==(settings.fov||73)){this.camera.fov=settings.fov||73;this.camera.updateProjectionMatrix();}this.renderer.toneMappingExposure=settings.brightness||1.1;this.flashlight.visible=!this.isGarden&&settings.lamp!==false;this.flashlight.intensity=s.level===2?18:42;this.lamp.position.x=p.x;this.lamp.position.z=p.z-2;if(menu){this.camera.position.set(11.5*CELL,1.65,16*CELL);const menuYaw=-.1+(settings.bob===false?0:Math.sin(performance.now()*.00006)*.035);this.camera.rotation.set(0,-menuYaw,0);this.flashlight.intensity=28;}
if(this.isGarden&&this.gardenWater)this.gardenWater.offset.y=s.time*.012;
if(this.entity&&s.entity){const e=s.entity;this.entity.position.set(e.x,s.phase==='ghost'?.1+Math.sin(s.time*1.2)*.12:Math.sin(s.time*17)*.035,e.z);this.entity.rotation.y=Math.atan2(p.x-e.x,p.z-e.z);if(s.phase==='ghost'){const opacity=.68*(1-clamp(s.stare/4.5,0,.94));this.entity.traverse(o=>{if(o.material)o.material.opacity=opacity;});}else{this.entity.rotation.z=e.stunned>0?.25:Math.sin(s.time*7)*.06;}}
if(this.glimpse){this.glimpse.visible=s.time<s.glimpseUntil;this.glimpse.position.set(11.5*CELL+(s.glimpseUntil-s.time-.19)*11,0,6.5*CELL);this.glimpse.rotation.y=Math.PI/2;}
if(this.rearDoor)this.rearDoor.rotation.y=Math.max(0,(s.closedDoorTimer||0)-.4)*1.2;
if(s.level>=4)this.animateService(s);
this.renderer.render(this.scene,this.camera);}
}
