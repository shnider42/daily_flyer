import * as THREE from './vendor/three.module.js';
const MAX_SMOKE=96,MAX_SPARKS=32,MAX_CASINGS=16,MAX_FLASHES=8;
export const EFFECT_BUDGETS=Object.freeze({smoke:MAX_SMOKE,sparks:MAX_SPARKS,casings:MAX_CASINGS,flashes:MAX_FLASHES});
const DEFAULT_PUFF=Object.freeze({growth:3.6,drag:1.8,buoyancy:.14,curl:.08});
const MUSKET_PUFF=Object.freeze({growth:6.8,drag:1.15,buoyancy:.20,curl:.19});
const HEAVY_PUFF=Object.freeze({growth:5.0,drag:1.9,buoyancy:.16,curl:.13});
export function getShotVisualProfile(weapon={}){
  if(weapon.feed==='reservoir'||(weapon.smoke??.4)<.08)return {kind:'air',count:0,life:0,size:0,density:0};
  if(weapon.action==='muzzle')return {kind:'black-powder',count:34,life:5.2,size:.17,density:.57};
  if(weapon.id==='boys'||weapon.id==='barrett')return {kind:'heavy',count:16,life:2.4,size:.12,density:.38};
  if(weapon.id==='trg42')return {kind:'heavy',count:12,life:1.85,size:.10,density:.33};
  if(weapon.id==='marlin1895')return {kind:'rifle',count:12,life:1.7,size:.105,density:.31};
  if(weapon.id==='mp5')return {kind:'pistol',count:7,life:1.2,size:.076,density:.27};
  if(weapon.category==='Rimfire')return {kind:'rimfire',count:4,life:.9,size:.058,density:.24};
  return {kind:weapon.category==='Pistol'?'pistol':'rifle',count:weapon.category==='Pistol'?6:9,life:1.25+(weapon.smoke??.4)*.45,size:.072+(weapon.smoke??.4)*.035,density:.28};
}
const UP=new THREE.Vector3(0,1,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function cloudTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');
  c.clearRect(0,0,256,256);
  for(let i=0;i<31;i++){
    const angle=i*2.399963,r=12+(i%7)*9,x=128+Math.cos(angle)*r,y=128+Math.sin(angle)*r,size=34+(i%5)*8;
    const g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,'rgba(245,247,237,.31)');g.addColorStop(.43,'rgba(226,231,222,.17)');g.addColorStop(.78,'rgba(219,226,218,.045)');g.addColorStop(1,'rgba(219,226,218,0)');c.fillStyle=g;c.fillRect(x-size,y-size,size*2,size*2);
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function flashTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const c=canvas.getContext('2d');c.translate(64,64);
  const g=c.createRadialGradient(0,0,0,0,0,60);g.addColorStop(0,'rgba(255,255,240,1)');g.addColorStop(.1,'rgba(255,242,173,1)');g.addColorStop(.3,'rgba(255,159,38,.7)');g.addColorStop(.65,'rgba(255,95,4,.12)');g.addColorStop(1,'rgba(255,40,0,0)');c.fillStyle=g;c.fillRect(-64,-64,128,128);
  for(let i=0;i<7;i++){
    c.rotate(Math.PI*2/7);const spike=c.createLinearGradient(0,0,58,0);spike.addColorStop(0,'rgba(255,255,245,1)');spike.addColorStop(.3,'rgba(255,213,115,.85)');spike.addColorStop(1,'rgba(255,140,30,0)');c.fillStyle=spike;c.beginPath();c.moveTo(-3,-4);c.lineTo(58,0);c.lineTo(-3,4);c.closePath();c.fill();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function particlePool(count,map,additive=false){
  const position=new Float32Array(count*3),colors=new Float32Array(count*3),sizes=new Float32Array(count),alphas=new Float32Array(count),rotations=new Float32Array(count);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('particleColor',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('particleSize',new THREE.BufferAttribute(sizes,1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('particleAlpha',new THREE.BufferAttribute(alphas,1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('particleRotation',new THREE.BufferAttribute(rotations,1).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:{map:{value:map},pointScale:{value:700},maxPointSize:{value:additive?12:240},useMap:{value:map?1:0}},vertexShader:`
    attribute vec3 particleColor;attribute float particleSize;attribute float particleAlpha;attribute float particleRotation;
    uniform float pointScale;uniform float maxPointSize;varying vec3 vColor;varying float vAlpha;varying float vRotation;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=clamp(particleSize*pointScale/max(.2,-p.z),1.0,maxPointSize);vColor=particleColor;vAlpha=particleAlpha*smoothstep(.10,.48,-p.z);vRotation=particleRotation;}
  `,fragmentShader:`
    uniform sampler2D map;uniform float useMap;varying vec3 vColor;varying float vAlpha;varying float vRotation;
    void main(){if(vAlpha<.002)discard;vec2 uv=gl_PointCoord-.5;float s=sin(vRotation),c=cos(vRotation);uv=mat2(c,-s,s,c)*uv+.5;
    float a=useMap>.5?texture2D(map,uv).a:smoothstep(.5,.1,length(uv-.5));if(a*vAlpha<.005)discard;gl_FragColor=vec4(vColor,a*vAlpha);}
  `});
  const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.renderOrder=3;
  points.userData.rangeParticles={kind:additive?'sparks':'smoke',map,additive,maxPixels:additive?12:240};
  const bufferSize=new THREE.Vector2();points.onBeforeRender=(renderer,scene,camera)=>{renderer.getDrawingBufferSize(bufferSize);material.uniforms.pointScale.value=bufferSize.y*camera.projectionMatrix.elements[5]*.5;};
  return {count,position,colors,sizes,alphas,rotations,geometry,attributes:Object.values(geometry.attributes),material,points,velocity:new Float32Array(count*3),age:new Float32Array(count),life:new Float32Array(count),initialSize:new Float32Array(count),density:new Float32Array(count),growth:new Float32Array(count),drag:new Float32Array(count),buoyancy:new Float32Array(count),curl:new Float32Array(count),cursor:0};
}
export class RangeEffects{
  constructor(scene){
    this.scene=scene;this.group=new THREE.Group();this.group.name='DownSight bounded effects';scene.add(this.group);
    this.cloud=cloudTexture();this.flashMap=flashTexture();this.smoke=particlePool(MAX_SMOKE,this.cloud);this.sparks=particlePool(MAX_SPARKS,null,true);this.group.add(this.smoke.points,this.sparks.points);
    this.flashes=[];this.flashCursor=0;this.lightTime=0;
    for(let i=0;i<MAX_FLASHES;i++){const material=new THREE.SpriteMaterial({map:this.flashMap,color:0xffd29a,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,toneMapped:false});const mesh=new THREE.Sprite(material);mesh.visible=false;this.group.add(mesh);this.flashes.push({mesh,age:0,life:0,size:0});}
    this.light=new THREE.PointLight(0xffa850,0,3,2);this.group.add(this.light);
    this.brass=new THREE.MeshStandardMaterial({color:0xc19d54,metalness:.85,roughness:.28});this.shell=new THREE.MeshStandardMaterial({color:0x813224,metalness:.05,roughness:.65});
    this.casingGeo=new THREE.CylinderGeometry(.004,.004,.024,7);this.capGeo=new THREE.CylinderGeometry(.0046,.0046,.004,7);this.tipGeo=new THREE.ConeGeometry(.0038,.014,7);this.copper=new THREE.MeshStandardMaterial({color:0xba7953,metalness:.65,roughness:.35});
    this.clipGeo=new THREE.BoxGeometry(1,1,1);this.clipSteel=new THREE.MeshStandardMaterial({color:0x424a48,metalness:.72,roughness:.46});
    this.casings=[];this.casingCursor=0;
    for(let i=0;i<MAX_CASINGS;i++){
      const mesh=new THREE.Group(),body=new THREE.Mesh(this.casingGeo,this.brass),cap=new THREE.Mesh(this.capGeo,this.brass),tip=new THREE.Mesh(this.tipGeo,this.copper),clip=new THREE.Group();
      cap.position.y=-.011;tip.position.y=.018;tip.visible=false;clip.visible=false;
      for(const side of [-1,0,1]){const wall=new THREE.Mesh(this.clipGeo,this.clipSteel);wall.position.x=side*.023;wall.scale.set(side?.004:.046,.035,side?.055:.004);if(!side)wall.position.z=.027;clip.add(wall);}
      mesh.add(body,cap,tip,clip);mesh.visible=false;this.group.add(mesh);this.casings.push({mesh,body,cap,tip,clip,velocity:new THREE.Vector3(),spin:new THREE.Vector3(),age:0,life:0,bounces:0});
    }
    this.right=new THREE.Vector3();this.normal=new THREE.Vector3();this.position=new THREE.Vector3();this.direction=new THREE.Vector3();this.sideJet=new THREE.Vector3();this.disposed=false;
  }
  _puff(position,direction,size,life,density,color,delay=0,speed=1,profile=DEFAULT_PUFF){
    const p=this.smoke,i=p.cursor++%p.count,j=i*3;
    p.position[j]=position.x+(Math.random()-.5)*size*.2;p.position[j+1]=position.y+(Math.random()-.5)*size*.2;p.position[j+2]=position.z+(Math.random()-.5)*size*.2;
    p.velocity[j]=direction.x*speed+(Math.random()-.5)*.15;p.velocity[j+1]=direction.y*speed+.1+Math.random()*.1;p.velocity[j+2]=direction.z*speed+(Math.random()-.5)*.15;
    p.initialSize[i]=size;p.sizes[i]=size;p.life[i]=life;p.age[i]=-delay;p.density[i]=density;p.alphas[i]=0;p.rotations[i]=Math.random()*6.28;
    p.colors[j]=color[0];p.colors[j+1]=color[1];p.colors[j+2]=color[2];
    p.growth[i]=profile.growth;p.drag[i]=profile.drag;p.buoyancy[i]=profile.buoyancy;p.curl[i]=profile.curl;
  }
  _spark(position,direction,strength=1,color=[1,.54,.12]){
    const p=this.sparks,i=p.cursor++%p.count,j=i*3;
    p.position[j]=position.x;p.position[j+1]=position.y;p.position[j+2]=position.z;
    p.velocity[j]=(direction.x+Math.random()-.5)*strength;p.velocity[j+1]=(direction.y+Math.random()*.8)*strength;p.velocity[j+2]=(direction.z+Math.random()-.5)*strength;
    p.life[i]=.12+Math.random()*.2;p.age[i]=0;p.sizes[i]=.012+Math.random()*.014;p.alphas[i]=.8;p.rotations[i]=0;
    p.colors[j]=color[0];p.colors[j+1]=color[1];p.colors[j+2]=color[2];
  }
  shot(position,direction,weapon){
    if(this.disposed)return;
    const flash=weapon.flash??1,profile=getShotVisualProfile(weapon),musket=profile.kind==='black-powder',heavy=profile.kind==='heavy';
    if(flash>0){
      const f=this.flashes[this.flashCursor++%MAX_FLASHES];f.mesh.position.copy(position);f.mesh.material.rotation=Math.random()*Math.PI*2;
      f.size=.10+flash*.145;f.mesh.scale.setScalar(f.size);f.mesh.material.opacity=.94;f.mesh.visible=true;f.life=musket?.085:heavy?.065:.045;f.age=0;
      this.light.position.copy(position);this.light.intensity=flash*3.6;this.light.distance=2.4+flash*1.1;this.lightTime=f.life;
    }
    const motion=musket?MUSKET_PUFF:heavy?HEAVY_PUFF:DEFAULT_PUFF,color=musket?[.87,.88,.81]:heavy?[.77,.80,.76]:[.73,.77,.75];
    this.right.copy(direction).cross(UP).normalize();
    for(let i=0;i<profile.count;i++){
      this.sideJet.copy(direction);
      // Brake ports throw two short side plumes; the main cloud still travels
      // downrange. Staggered sizes/ages avoid a single expanding white disc.
      if(heavy&&i<6)this.sideJet.addScaledVector(this.right,i%2?-1.8:1.8).normalize();
      else this.sideJet.addScaledVector(this.right,(Math.random()-.5)*(musket?1.1:.45)).normalize();
      const core=i<Math.ceil(profile.count*.35),speed=(core?(musket?3.2:heavy?3.8:1.7):musket?1.1:.45)*( .72+Math.random()*.55);
      this._puff(position,this.sideJet,profile.size*(.65+Math.random()*.8),profile.life*(.78+Math.random()*.43),profile.density*(.72+Math.random()*.43),color,i*(musket?.008:.004),speed,motion);
    }
    if(musket)for(let i=0;i<5;i++)this._spark(position,direction,1.1+Math.random(),[1,.66,.25]);
  }

  impact(hit,weapon={}){
    if(this.disposed||!hit)return;
    const point=hit.point||hit.position||hit;if(!Number.isFinite(point.x))return;
    const material=typeof hit.material==='string'?hit.material:hit.target?.type||hit.type||'ground';
    const response=hit.response;
    if(response&&(response.contact===false||response.outcome==='pass-through'||response.strength<=0))return;
    this.normal.copy(hit.normal||UP);
    const strength=clamp(response?.strength??(weapon.impact||1)*.3,0,1),debris=clamp(response?.debris??strength,0,1);
    const size=.25+strength*1.75,perforated=Boolean(response?.perforated);
    if(material==='steel'||material==='metal'||material==='tin'){
      // Surface scuffs are small. A punch-through throws a short, sharper spray;
      // the range's persistent artwork carries the dent or torn opening.
      const count=material==='tin'?Math.floor(debris*3):Math.min(12,Math.floor(debris*(perforated?14:7)));
      for(let i=0;i<count;i++)this._spark(point,this.normal,.4+strength*2.6);
      if(debris>.08)this._puff(point,this.normal,.025+.055*debris,.25+debris*.3,.08+debris*.16,[.52,.55,.53],0,.1+debris*.2);
    }else if(material==='paper'||material==='cardboard'){
      if(debris>.05)this._puff(point,this.normal,.018+.045*debris,.22+debris*.25,.08+debris*.12,material==='cardboard'?[.58,.43,.27]:[.77,.74,.63],0,.12);
    }else if(material==='glass'||material==='ceramic'){
      const color=material==='glass'?[.58,.72,.65]:[.76,.43,.25];
      if(debris>.1)this._puff(point,this.normal,.025+.06*debris,.22+debris*.35,.08+debris*.12,color,0,.18+debris*.3);
    }else if(material==='water'){
      // Pale mist supplements the range's bounded blue droplets, never dirt.
      if(debris>.1)for(let i=0;i<Math.ceil(debris*4);i++)this._puff(point,this.normal,.025+.085*debris,.32+debris*.45,.09+debris*.14,[.64,.79,.86],i*.012,.25+debris*.7);
    }else{
      const color=material==='wood'?[.55,.40,.24]:material==='concrete'?[.63,.62,.57]:[.53,.46,.32];
      const count=Math.ceil(debris*(material==='concrete'?8:5));
      for(let i=0;i<count;i++)this._puff(point,this.normal,.025+.065*size,.4+debris*.65,.09+debris*.18,color,i*.006,.15+debris*.55);
    }
  }
  eject(position,direction,weapon,{kind='spent'}={}){
    if(this.disposed||weapon.feed==='reservoir'||weapon.action==='muzzle')return;
    const c=this.casings[this.casingCursor++%MAX_CASINGS];c.mesh.position.copy(position);c.mesh.rotation.set(Math.random()*6,Math.random()*6,Math.random()*6);
    const clip=kind==='clip';c.body.visible=c.cap.visible=!clip;c.clip.visible=clip;
    c.body.material=weapon.category==='Shotgun'?this.shell:this.brass;c.tip.visible=kind==='live'&&weapon.category!=='Shotgun';
    const size=weapon.id==='boys'?1.6:weapon.id==='barrett'?1.5:weapon.id==='trg42'?1.22:weapon.id==='marlin1895'?1.2:weapon.category==='Shotgun'?1.4:weapon.category==='Pistol'||weapon.id==='mp5'?.8:1;c.mesh.scale.setScalar(size);
    this.right.copy(direction).cross(UP).normalize();
    c.velocity.copy(this.right).multiplyScalar(clip?.35+Math.random()*.25:1.5+Math.random());c.velocity.y=clip?2.3+Math.random()*.5:1.25+Math.random()*.6;c.velocity.addScaledVector(direction,clip?-.15:.2);
    c.spin.set((Math.random()-.5)*22,(Math.random()-.5)*22,(Math.random()-.5)*22);
    c.mesh.visible=true;c.age=0;c.life=9;c.bounces=0;
  }
  _updateParticles(p,dt,smoke){
    let any=false;
    for(let i=0;i<p.count;i++){
      if(p.life[i]<=0)continue;any=true;const j=i*3;p.age[i]+=dt;
      if(p.age[i]<0){p.alphas[i]=0;continue;}
      const u=p.age[i]/p.life[i];
      if(u>=1){p.life[i]=0;p.alphas[i]=0;continue;}
      p.position[j]+=p.velocity[j]*dt;p.position[j+1]+=p.velocity[j+1]*dt;p.position[j+2]+=p.velocity[j+2]*dt;
      if(smoke){
        const decay=Math.exp(-dt*p.drag[i]),curl=p.curl[i],turn=p.age[i]*1.8+i*2.39996;
        p.velocity[j]=p.velocity[j]*decay+(.055+Math.sin(turn)*curl)*dt;p.velocity[j+1]=p.velocity[j+1]*decay+p.buoyancy[i]*dt;p.velocity[j+2]=p.velocity[j+2]*decay+Math.cos(turn*.81)*curl*.45*dt;
        p.sizes[i]=p.initialSize[i]*(1+u*p.growth[i]);p.alphas[i]=p.density[i]*(1-Math.exp(-p.age[i]*32))*Math.pow(1-u,1.25);p.rotations[i]+=dt*(i%2?curl:-curl);
      }else{p.velocity[j+1]-=5*dt;p.alphas[i]=(1-u)*.85;}
    }
    if(any){for(const attr of p.attributes)attr.needsUpdate=true;}
  }
  update(delta){
    if(this.disposed)return;const dt=clamp(Number.isFinite(delta)?delta:0,0,.05);
    this._updateParticles(this.smoke,dt,true);this._updateParticles(this.sparks,dt,false);
    for(const f of this.flashes){if(!f.mesh.visible)continue;f.age+=dt;if(f.age>=f.life){f.mesh.visible=false;continue;}f.mesh.material.opacity=.9*(1-f.age/f.life);f.mesh.scale.setScalar(f.size*(1+f.age/f.life*.3));}
    if(this.lightTime>0){this.lightTime-=dt;this.light.intensity*=Math.exp(-dt*45);if(this.lightTime<=0)this.light.intensity=0;}
    for(const c of this.casings){
      if(!c.mesh.visible)continue;c.age+=dt;if(c.age>c.life){c.mesh.visible=false;continue;}
      if(c.bounces>2)continue;
      c.velocity.y-=9.81*dt;c.mesh.position.addScaledVector(c.velocity,dt);
      c.mesh.rotation.x+=c.spin.x*dt;c.mesh.rotation.y+=c.spin.y*dt;c.mesh.rotation.z+=c.spin.z*dt;
      if(c.mesh.position.y<.016){c.mesh.position.y=.016;c.velocity.y=Math.abs(c.velocity.y)*.28;c.velocity.x*=.55;c.velocity.z*=.55;c.spin.multiplyScalar(.42);c.bounces++;if(c.bounces>2){c.mesh.rotation.x=Math.PI/2;c.mesh.rotation.z=0;}}
    }
  }
  get snapshot(){
    let smoke=0,sparks=0;for(const life of this.smoke.life)if(life>0)smoke++;for(const life of this.sparks.life)if(life>0)sparks++;
    return {smoke,sparks,casings:this.casings.filter(c=>c.mesh.visible).length,flashes:this.flashes.filter(f=>f.mesh.visible).length,budgets:EFFECT_BUDGETS};
  }
  reset(){
    for(const p of [this.smoke,this.sparks]){p.life.fill(0);p.alphas.fill(0);p.geometry.attributes.particleAlpha.needsUpdate=true;}
    for(const c of this.casings)c.mesh.visible=false;for(const f of this.flashes)f.mesh.visible=false;this.light.intensity=0;this.lightTime=0;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;this.scene.remove(this.group);
    this.smoke.geometry.dispose();this.smoke.material.dispose();this.sparks.geometry.dispose();this.sparks.material.dispose();
    for(const f of this.flashes)f.mesh.material.dispose();this.cloud.dispose();this.flashMap.dispose();this.brass.dispose();this.shell.dispose();this.casingGeo.dispose();this.capGeo.dispose();this.tipGeo.dispose();this.copper.dispose();this.clipGeo.dispose();this.clipSteel.dispose();this.group.clear();
  }
}
