import * as THREE from './vendor/three.module.js';
const MAX_SMOKE=56,MAX_SPARKS=24,MAX_CASINGS=10,MAX_FLASHES=6;
const UP=new THREE.Vector3(0,1,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function cloudTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const c=canvas.getContext('2d');
  c.clearRect(0,0,128,128);
  for(let i=0;i<24;i++){
    const angle=i*2.4,r=8+(i%5)*5,x=64+Math.cos(angle)*r,y=64+Math.sin(angle)*r,size=24+(i%4)*4;
    const g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,'rgba(255,255,255,.22)');g.addColorStop(.55,'rgba(245,245,245,.11)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(x-size,y-size,size*2,size*2);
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
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:{map:{value:map},pointScale:{value:700},useMap:{value:map?1:0}},vertexShader:`
    attribute vec3 particleColor;attribute float particleSize;attribute float particleAlpha;attribute float particleRotation;
    uniform float pointScale;varying vec3 vColor;varying float vAlpha;varying float vRotation;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=clamp(particleSize*pointScale/max(.2,-p.z),1.0,240.0);vColor=particleColor;vAlpha=particleAlpha;vRotation=particleRotation;}
  `,fragmentShader:`
    uniform sampler2D map;uniform float useMap;varying vec3 vColor;varying float vAlpha;varying float vRotation;
    void main(){if(vAlpha<.002)discard;vec2 uv=gl_PointCoord-.5;float s=sin(vRotation),c=cos(vRotation);uv=mat2(c,-s,s,c)*uv+.5;
    float a=useMap>.5?texture2D(map,uv).a:smoothstep(.5,.1,length(uv-.5));if(a*vAlpha<.005)discard;gl_FragColor=vec4(vColor,a*vAlpha);}
  `});
  const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.renderOrder=3;
  const bufferSize=new THREE.Vector2();points.onBeforeRender=(renderer,scene,camera)=>{renderer.getDrawingBufferSize(bufferSize);material.uniforms.pointScale.value=bufferSize.y*camera.projectionMatrix.elements[5]*.5;};
  return {count,position,colors,sizes,alphas,rotations,geometry,attributes:Object.values(geometry.attributes),material,points,velocity:new Float32Array(count*3),age:new Float32Array(count),life:new Float32Array(count),initialSize:new Float32Array(count),density:new Float32Array(count),cursor:0};
}
export class RangeEffects{
  constructor(scene){
    this.scene=scene;this.group=new THREE.Group();this.group.name='DownSight bounded effects';scene.add(this.group);
    this.cloud=cloudTexture();this.flashMap=flashTexture();this.smoke=particlePool(MAX_SMOKE,this.cloud);this.sparks=particlePool(MAX_SPARKS,null,true);this.group.add(this.smoke.points,this.sparks.points);
    this.flashes=[];this.flashCursor=0;this.lightTime=0;
    for(let i=0;i<MAX_FLASHES;i++){const material=new THREE.SpriteMaterial({map:this.flashMap,color:0xffd29a,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,toneMapped:false});const mesh=new THREE.Sprite(material);mesh.visible=false;this.group.add(mesh);this.flashes.push({mesh,age:0,life:0,size:0});}
    this.light=new THREE.PointLight(0xffa850,0,3,2);this.group.add(this.light);
    this.brass=new THREE.MeshStandardMaterial({color:0xc19d54,metalness:.85,roughness:.28});this.shell=new THREE.MeshStandardMaterial({color:0x813224,metalness:.05,roughness:.65});
    this.casingGeo=new THREE.CylinderGeometry(.004,.004,.024,7);this.capGeo=new THREE.CylinderGeometry(.0046,.0046,.004,7);
    this.casings=[];this.casingCursor=0;
    for(let i=0;i<MAX_CASINGS;i++){const mesh=new THREE.Group(),body=new THREE.Mesh(this.casingGeo,this.brass),cap=new THREE.Mesh(this.capGeo,this.brass);cap.position.y=-.011;mesh.add(body,cap);mesh.visible=false;this.group.add(mesh);this.casings.push({mesh,body,velocity:new THREE.Vector3(),spin:new THREE.Vector3(),age:0,life:0,bounces:0});}
    this.right=new THREE.Vector3();this.normal=new THREE.Vector3();this.position=new THREE.Vector3();this.direction=new THREE.Vector3();this.disposed=false;
  }
  _puff(position,direction,size,life,density,color,delay=0,speed=1){
    const p=this.smoke,i=p.cursor++%p.count,j=i*3;
    p.position[j]=position.x+(Math.random()-.5)*size*.2;p.position[j+1]=position.y+(Math.random()-.5)*size*.2;p.position[j+2]=position.z+(Math.random()-.5)*size*.2;
    p.velocity[j]=direction.x*speed+(Math.random()-.5)*.15;p.velocity[j+1]=direction.y*speed+.1+Math.random()*.1;p.velocity[j+2]=direction.z*speed+(Math.random()-.5)*.15;
    p.initialSize[i]=size;p.sizes[i]=size;p.life[i]=life;p.age[i]=-delay;p.density[i]=density;p.alphas[i]=0;p.rotations[i]=Math.random()*6.28;
    p.colors[j]=color[0];p.colors[j+1]=color[1];p.colors[j+2]=color[2];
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
    const flash=weapon.flash??1,smoke=weapon.smoke??.4;
    if(flash>0){
      const f=this.flashes[this.flashCursor++%MAX_FLASHES];f.mesh.position.copy(position);f.mesh.material.rotation=Math.random()*Math.PI*2;
      f.size=.1+flash*.1;f.mesh.scale.setScalar(f.size);f.mesh.material.opacity=.9;f.mesh.visible=true;f.life=.032+Math.random()*.026;f.age=0;
      this.light.position.copy(position);this.light.intensity=flash*2.8;this.light.distance=2+flash;this.lightTime=.055;
    }
    if(smoke>=.08){
      const musket=weapon.action==='muzzle',count=musket?19:Math.min(7,Math.ceil(smoke*5));
      for(let i=0;i<count;i++)this._puff(position,direction,musket?.22+Math.random()*.15:.065+smoke*.04,musket?3.5+Math.random()*1.5:.7+smoke*.9,musket?.58:.19,[.73,.75,.73],i*.012,musket?1.2+Math.random()*.8:.4+Math.random()*.5);
    }
  }
  impact(hit,weapon={}){
    if(this.disposed||!hit)return;
    const point=hit.point||hit.position||hit;if(!Number.isFinite(point.x))return;
    const material=typeof hit.material==='string'?hit.material:hit.target?.type||hit.type||'ground';
    this.normal.copy(hit.normal||UP);
    const size=clamp(weapon.impact||1,.3,2.5);
    if(material==='steel'||material==='metal'){
      for(let i=0;i<Math.min(12,Math.ceil(size*5));i++)this._spark(point,this.normal,1.6+Math.random()*size*1.4);
      this._puff(point,this.normal,.055,.45,.18,[.5,.53,.51],0,.1);
    }else if(material==='paper'){
      this._puff(point,this.normal,.035*size,.28,.18,[.62,.58,.46],0,.12);
      for(let i=0;i<3;i++)this._spark(point,this.normal,.35,[.7,.67,.55]);
    }else{
      const wood=material==='wood';for(let i=0;i<Math.ceil(size*3);i++)this._puff(point,this.normal,.08*size,.65+Math.random()*.5,.22,wood?[.47,.35,.2]:[.53,.46,.32],i*.006,.25+Math.random()*.3);
      for(let i=0;i<3;i++)this._spark(point,this.normal,.5,[.38,.3,.18]);
    }
  }
  eject(position,direction,weapon){
    if(this.disposed||weapon.feed==='reservoir'||weapon.action==='muzzle')return;
    const c=this.casings[this.casingCursor++%MAX_CASINGS];c.mesh.position.copy(position);c.mesh.rotation.set(Math.random()*6,Math.random()*6,Math.random()*6);
    c.body.material=weapon.category==='Shotgun'?this.shell:this.brass;
    const size=weapon.id==='boys'?1.6:weapon.id==='barrett'?1.5:weapon.category==='Shotgun'?1.4:weapon.category==='Pistol'?.8:1;c.mesh.scale.setScalar(size);
    this.right.copy(direction).cross(UP).normalize();
    c.velocity.copy(this.right).multiplyScalar(1.5+Math.random());c.velocity.y=1.25+Math.random()*.6;c.velocity.addScaledVector(direction,.2);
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
        const decay=Math.exp(-dt*1.8);p.velocity[j]=p.velocity[j]*decay+.025*dt;p.velocity[j+1]=p.velocity[j+1]*decay+.14*dt;p.velocity[j+2]*=decay;
        p.sizes[i]=p.initialSize[i]*(1+u*3.5);p.alphas[i]=p.density[i]*Math.min(1,u*10)*(1-u);p.rotations[i]+=dt*.08;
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
  dispose(){
    if(this.disposed)return;this.disposed=true;this.scene.remove(this.group);
    this.smoke.geometry.dispose();this.smoke.material.dispose();this.sparks.geometry.dispose();this.sparks.material.dispose();
    for(const f of this.flashes)f.mesh.material.dispose();this.cloud.dispose();this.flashMap.dispose();this.brass.dispose();this.shell.dispose();this.casingGeo.dispose();this.capGeo.dispose();this.group.clear();
  }
}
