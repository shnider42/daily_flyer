import * as T from 'three';
import {seedStream} from './yard.js';
import {railDistance} from './rail.js';

const {abs,sin,cos,min,max,PI,floor,hypot}=Math, TAU=PI*2;
const ink='#29333a', rust='#b84723', paint='#ff682b', gold='#ffbe24',
      bone='#f8e5bf', teal='#27737b', steel='#7c8786';
const cargo=['#a63d2e','#237783','#f08b26','#527897','#41786a'];

class GeometryBatch {
  constructor(){this.pos=[];this.shades=[];this.color=new T.Color();}
  tri(a,b,c,col){
    this.pos.push(...a,...b,...c);
    const {r,g,b:blue}=this.color.set(col);
    for(let i=0;i<3;i++)this.shades.push(r,g,blue);
  }
  quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
  box(x,y,z,w,h,d,col,rot=0){
    const p=(u,v,q)=>[x+cos(rot)*u*w*.5-sin(rot)*q*d*.5,y+h*v,z+sin(rot)*u*w*.5+cos(rot)*q*d*.5];
    const a=p(-1,0,-1),b=p(-1,0,1),c=p(1,0,1),e=p(1,0,-1);
    const f=p(-1,1,-1),g=p(-1,1,1),j=p(1,1,1),l=p(1,1,-1);
    this.quad(a,b,c,e,col); this.quad(f,g,j,l,col);
    this.quad(a,b,g,f,col); this.quad(b,c,j,g,col);
    this.quad(c,e,l,j,col); this.quad(e,a,f,l,col);
  }
  tube(x,y,z,r,h,col,n=9,top=r){
    const p=(i,k=0)=>[x+sin(TAU*i/n)*(k?top:r),y+k*h,z+cos(TAU*i/n)*(k?top:r)];
    for(let i=0;i<n;i++){
      this.quad(p(i),p(i+1),p(i+1,1),p(i,1),col);
      if(top) this.tri(p(i,1),p(i+1,1),[x,y+h,z],col);
    }
  }
  rod(a,b,r,col){
    const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u=new T.Vector3().crossVectors(d,abs(d.y)>.95?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize().multiplyScalar(r);
    const v=new T.Vector3().crossVectors(u,d);
    const p=(o,k)=>[o[0]+cos(k)*u.x+sin(k)*v.x,o[1]+cos(k)*u.y+sin(k)*v.y,o[2]+cos(k)*u.z+sin(k)*v.z];
    for(let i=0;i<3;i++){
      const left=TAU*i/3,right=TAU*(i+1)/3;
      this.quad(p(a,left),p(b,left),p(b,right),p(a,right),col);
    }
  }
  mesh(mat){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.shades,3));
    g.computeVertexNormals();
    return new T.Mesh(g,mat);
  }
}

function freight(b,o,y,rand,rotors,mat){
  const {x,z,type,h,r}=o;
  const box=(u,v,q,w,a,d,col,angle=0)=>b.box(x+u,y+v,z+q,w,a,d,col,angle);
  const tube=(v,r,h,col,n=10,top=r)=>b.tube(x,y+v,z,r,h,col,n,top);
  const rod=(a,c,r,col)=>b.rod([x+a[0],y+a[1],z+a[2]],[x+c[0],y+c[1],z+c[2]],r,col);
  const col=cargo[floor(rand()*cargo.length)];
  if(type==='crane'){
    for(const s of [-1,1]) {
      box(18*s,-2,0,3.8,4,11,ink);
      for(const q of [-1,1]){
        rod([18*s,1,4*q],[13*s,h-3,1.5*q],1.5,paint);
        box(s*18,2,q*4,2,2,2,gold);
      }
      for(let j=0;j<4;j++)box((18-j*.28)*s,3.8+j*1.6,0,2,1.1,7.8-j*.57,j%2?gold:ink);
      box(0,h-6,s*1.8,50,1.5,.7,rust);
      box(0,h-1,s*1.8,50,1.2,.68,paint);
      for(let i=-5;i<5;i++)rod([i*5,h-5,s*1.8],[(i+1)*5,h-1,s*1.8],.52,paint);
    }
    box(-16,h-9,0,6,6,6,rust);
    box(-16,h-7,0,6.2,2.8,6.2,'#263f4d');
    box(-16,h-4.1,0,7,.58,7,bone);
    box(4,h-6,0,7,2.4,5,gold);
    for(const s of [-1,1])rod([4+2*s,h-6,0],[4,14,0],.15,ink);
    box(4,12.7,0,4,1.7,1.2,gold);
    rod([4,13,0],[4,10,0],.49,ink);
    rod([4,10,0],[5.5,11,0],.43,ink);
  }else if(type==='container'){
    box(0,-1,0,r*2,h+1,r*.48,col);
    for(const s of [-1,1]) {
      box(0,h-.25,0,r*2+.2,.26,r*.5,steel);
      for(let i=-5;i<=5;i++)box(i*1.2,0,s*r*.24,.22,h,.18,col);
      for(const q of [-1,1])box(s*(r+.05),0,q*.92,.1,h,.13,bone);
    }
  }else if(type==='shed'){
    const w=r*2,d=.6*r;
    box(0,-4,0,w,h+3,2*d,col);
    for(const s of [-1,1]){
      b.quad([x-r-1,y+h-1,z+s*(d+1)],[x+r+1,y+h-1,z+s*(d+1)],
        [x+r+1,y+h+3,z],[x-r-1,y+h+3,z],ink);
      b.tri([x+s*r,y+h-1,z-d],[x+s*r,y+h-1,z+d],[x+s*r,y+h+3,z],rust);
      box(0,-2,s*(d+.14),w*.36,h-.35,.23,ink);
      for(const q of [-1,1]){
        box(q*w*.33,h*.49,s*(d+.1),6,2.1,.3,'#96b8b1');
        box(q*w*.33,h*.49,s*(d+.25),.26,2.1,.23,rust);
      }
      box(0,h-1.2,s*d,w+.5,.5,1.7,bone);
    }
  }else if(type==='silo'){
    tube(-4,r,h+4,'#c5b99c',12);
    tube(h,r*1.1,4,steel,12,r*.2);
    for(const v of [h*.19,h*.68,h*.82])tube(v,r*1.02,.72,ink,12);
    tube(h*.7,r*1.02,h*.11,teal,12);
    box(r,0,0,.8,h+3,1.1,ink);
  }else if(type==='chimney'){
    tube(-3,r,13,ink);
    for(let i=0;i<9;i++)tube(8+(h-8)*i/9,r*(.89-i*.036),(h-8)/9,i%2?bone:rust,10,r*(.89-(i+1)*.036));
    tube(h-.7,r*.63,2,ink);
  }else if(type==='tower'){
    const d=h*.125;
    for(let i=0;i<4;i++){
      const v=i*PI*.5,s=sin(v),c=cos(v);
      rod([s*d,-3,c*d],[s*d,h*.7,c*d],.54,ink);
      rod([s*d,h*.13,c*d],[c*d,h*.69,-s*d],.23,steel);
    }
    tube(h*.64,d*.4,h*.14,ink,10,d*1.7);
    tube(h*.78,d*1.7,h*.19,teal); tube(h*.82,d*1.72,1.6,bone);
    tube(h*.97,d*1.81,3,rust,10,.4);
  }else if(type==='pylon'){
    for(const s of [-1,1]){
      rod([s*5,-3,0],[s*.78,h,0],.66,ink);
      for(let i=0;i<5;i++)rod([s*(5-i*.8),i*7,0],[-s*(4-i*.8),i*7+7,0],.36,ink);
    }
    for(const v of [25,32,38]){
      box(0,v,0,19,.66,.8,steel);
      for(const s of [-1,1])box(8*s,v-2,0,.65,2,.65,ink);
    }
  }else if(type==='turbine'){
    tube(-5,2.5,h+5,bone,8,1.15);
    box(0,h-1.55,0,4,3.4,7,'#c6c9b9');
    const blades=new GeometryBatch();
    for(let i=0;i<3;i++){
      const angle=i*TAU/3,p=(u,v)=>[u*cos(angle)-v*sin(angle),u*sin(angle)+v*cos(angle),0];
      blades.quad(p(0,-.7),p(8,-1.7),p(27,.18),p(9,1.2),bone);
      blades.tri(p(22,-.31),p(28,.12),p(22,.43),paint);
    }
    blades.box(0,-1.8,0,3.6,3.6,3.6,teal);
    const mesh=blades.mesh(mat);mesh.position.set(x,y+h,z+4);mesh.rotation.z=rand()*TAU;rotors.push(mesh);
  }else if(type==='tree'){
    tube(-2,r,h*.71,'#504331',5,r*.4);
    tube(h*.25,h*.14,h*.38,'#435e39',7,h*.31);
    tube(h*.63,h*.31,h*.39,'#758849',7,h*.06);
    b.tube(x+h*.22,y+h*.49,z,h*.19,h*.38,'#a1a044',6,h*.09);
  }else if(type==='hay'){
    tube(-1,r,h+1,'#bf8334',9);
    tube(h*.7,r+.1,.19,ink);
    tube(h*.2,r+.1,.18,ink);
  }else{
    tube(-4,r*1.16,h*.7+4,'#796352',7,r*.82);
    tube(h*.7,r*.82,h*.32,'#ae8a67',7,r*.38);
  }
}

function gravel(){
  const el=document.createElement('canvas');el.width=el.height=256;
  const c=el.getContext('2d'),rand=seedStream(679);
  c.fillStyle='#f7f3eb';c.fillRect(0,0,256,256);
  for(let i=0;i<3500;i++){
    c.fillStyle=i%3?'#614a3631':'#806b5049';
    c.fillRect(rand()*256,rand()*256,1+rand()*3,rand()*2);
  }
  const map=new T.CanvasTexture(el);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=2;
  return map;
}

function hillRim(scene){
  const b=new GeometryBatch(),rand=seedStream(2913);
  for(let j=0;j<2;j++){
    const points=[];
    for(let i=0;i<96;i++){
      const a=i*TAU/96,r=691-j*91;
      const h=45+rand()*64+26*sin(a*5)-j*40;
      points.push([[r*sin(a),-250,r*cos(a)],[r*sin(a),h,r*cos(a)]]);
    }
    for(let i=0;i<96;i++){
      const p=points[i],q=points[(i+1)%96];
      b.tri(p[0],q[0],q[1],j?'#be9972':'#e9b585');
      b.tri(p[0],p[1],q[1],j?'#c89b71':'#f3c691');
    }
  }
  const m=b.mesh(new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}));
  m.renderOrder=-1;scene.add(m);return m;
}

function jumpDeck(b,w,r){
  const p=(u,v,h=.075)=>{
    const x=r.x+r.cos*u+r.sin*v,z=r.z+r.sin*u-r.cos*v;
    return [x,w.height(x,z)+h,z];
  };
  const d=r.width;
  for(let k=0;k<18;k++){
    const v=r.run*(k/18-1),q=r.run*((k+1)/18-1);
    b.quad(p(-d,v),p(d,v),p(d,q),p(-d,q),k%2?'#617077':'#586566');
    for(const s of [-1,1]){
      b.quad(p(s*(d-1.4),v,.118),p(s*d,v,.118),p(s*d,q,.118),p(s*(d-1.4),q,.118),k%2?ink:gold);
    }
  }
  for(let i=0;i<3;i++){
    const v=-r.run*(.22+.19*i);
    for(const s of [-1,1]) b.quad(p(0,v,.18),p(s*d*.55,v-2.7,.18),p(s*d*.55,v-4.6,.18),p(0,v-1.9,.18),gold);
  }
}

const size=128, steps=32;
// Share one index buffer across all tiles. Both levels have identical boundary edges.
function grid(step) {
  const indices=[], id=(x,z)=>x+z*(steps+1);
  for(let x=0;x<steps;x+=step) for(let z=0;z<steps;z+=step) {
    const a=id(x,z), b=id(x,z+step), c=id(x+step,z+step), d=id(x+step,z);
    if(step===1 || (x>0&&z>0&&x+step<steps&&z+step<steps)) {
      indices.push(a,b,d,b,c,d); continue;
    }
    const mid=id(x+step/2,z+step/2);
    function edge(start,end,outer) {
      if(!outer) {indices.push(start,end,mid);return;}
      const inc=(end-start)/step;
      for(let j=0;j<step;j++)indices.push(start+j*inc,start+(j+1)*inc,mid);
    }
    edge(a,b,x===0);edge(b,c,z+step===steps);edge(c,d,x+step===steps);edge(d,a,z===0);
  }
  return indices;
}
const coarse=grid(2);
const index=new T.Uint16BufferAttribute(grid(1).concat(coarse),1);
function terrainTile(w,x,z,mat,shadows) {
  const geom=new T.PlaneGeometry(size,size,steps,steps);
  geom.setIndex(index); geom.rotateX(-PI/2);
  const {position,uv}=geom.attributes;
  const colors=new Float32Array(position.count*3);
  const color=new T.Color();
  for(let i=0;i<position.count;i++) {
    const a=x+position.getX(i),c=z+position.getZ(i),y=w.height(a,c);
    position.setXYZ(i,a,y,c);uv.setXY(i,a/12,c/12);
    const d=abs(railDistance(a,c));
    const pit=hypot(a+750,(c+672)*1.15);
    const surface=w.surface(a,c);
    const patch=sin(a*.064+c*.022)*sin(.059*c-.018*a)+.4*sin(.19*c-.14*a);
    if(surface==='mud')color.set('#774334');
    else if(d<9)color.set('#988476');
    else if(pit<239)color.set(y< -20?'#ac6844':'#c67e43');
    else if(surface==='dirt')color.set(abs(a)<12&&c< -995?'#eead69':'#c6864c');
    else if(patch<-.45)color.set('#8f9b49');
    else if(patch>.6)color.set('#c3a74f');
    else color.set('#a5a656');
    const light=max(.49,min(1.23,.97-.18*(w.height(a+2.8,c+1.6)-y)+patch*.066));
    let shade=1;
    for(const p of shadows) {
      const dx=a-p.x,dz=c-p.z;
      const along=-(dx*.86+dz*.5),side=abs(dx*.5-dz*.86);
      const width=p.type==='tree'?p.h*.29:p.type==='crane'?2.2:p.r;
      if(along>=-width&&along<p.h*.75+width && side<width+2) {
        if(p.type==='crane') continue;
        shade=min(shade,.61+.3*side/(width+2));
      }
    }
    color.multiplyScalar(light*shade).toArray(colors,i*3);
  }
  geom.setAttribute('color',new T.BufferAttribute(colors,3));
  return new T.Mesh(geom,mat);
}

function mask(mat,range){
  mat.onBeforeCompile=shader=>{
    shader.uniforms.range=range;
    shader.vertexShader='varying vec4 ray;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nray=vec4(mvPosition.xy,position.xz-cameraPosition.xz);');
    shader.fragmentShader='varying vec4 ray;uniform float range;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if(dot(ray.zw,ray.zw)<range*range && dot(ray.xy,ray.xy)<12.25){
        float edge=max(length(ray.zw)-range,length(ray.xy)-3.5);
        if(edge<-.84*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;
      }`);
  };
  return mat;
}

export function buildYard(scene,w) {
  const range={value:0}, rim=hillRim(scene);
  const terrainMat=new T.MeshBasicMaterial({map:gravel(),vertexColors:true});
  const steelMat=mask(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),range);
  const plainMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const batches=new Map(),rotors=[];
  // Tire scuffs and heavy-duty concrete expansion joints in the launch yard.
  const pad=new GeometryBatch();
  for(let j=0;j<11;j++) {
    const z=-1052-j*10;
    for(const side of [-1,1]){
      const x=side*9.7;
      pad.box(x,.015,z,.28,.025,5.9,bone);
      pad.box(x+side*.43,.015,z,.32,.024,5.9,'#764123');
      pad.box(side*4.4,.016,z,.18,.022,9.9,'#a96644');
      pad.box(side*5.6,.016,z,.18,.022,9.9,'#a96644');
    }
  }
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=side*(55+i*10);
    pad.box(x,0,-1082,1.1,7.2,1.1,ink);
    pad.box(x,7,-1082,4.5,.64,1.4,ink);
    pad.box(x,6.77,-1081.9,4.3,.29,1.6,bone);
  }
  scene.add(pad.mesh(plainMat));
  function group(x,z){
    const ix=floor(x/size),iz=floor(z/size),key=ix+iz*64;
    if(!batches.has(key))batches.set(key,{x:(ix+.5)*size,z:(iz+.5)*size,props:[],jumps:[]});
    return batches.get(key);
  }
  for(const o of w.structures) group(o.x,o.z).props.push(o);
  for(const r of w.ramps) if(r.steel)group(r.x,r.z).jumps.push(r);
  const tiles=[];
  for(let i=-11;i<11;i++)for(let j=-11;j<11;j++)tiles.push(group(i*size,j*size));
  function build(tile) {
    const {x,z}=tile;
    const b=new GeometryBatch(),rand=seedStream((x*83+z*997)*123);
    for(const o of tile.props)freight(b,o,w.height(o.x,o.z),rand,rotors,plainMat);
    if(tile.jumps.length) {
      const ramps=new GeometryBatch();
      for(const r of tile.jumps)jumpDeck(ramps,w,r);
      tile.decks=ramps.mesh(plainMat);
      scene.add(tile.decks);
    }
    for(let i=0;i<42;i++){
      const a=x+size*(rand()-.5),c=z+size*(rand()-.5),h=.35+rand()*1.2;
      if(w.surface(a,c)!=='grass'||abs(railDistance(a,c))<24)continue;
      const y=w.height(a,c);
      for(let j=0;j<5;j++){
        const d=j*1.256;
        b.tri([a-.35,y-.5,c+.19],[a+.35,y-.5,c-.22],[a+sin(d)*.94,y+h*(.64+rand()*.48),c+cos(d)*.94],j%2?'#7b853c':'#d0aa49');
      }
    }
    if(b.pos.length){
      tile.propsMesh=b.mesh(steelMat);
      scene.add(tile.propsMesh);
    }
    tile.ground=terrainTile(w,x,z,terrainMat,w.structures.filter(o=>abs(o.x-x)<130&&abs(o.z-z)<120));
    scene.add(tile.ground);
    for(const m of rotors)if(!m.parent)scene.add(m);
  }
  let lastX=-1e4,lastZ=-1e4;
  function update(x,z,gate,camera){
    range.value=camera?hypot(camera.x-x,camera.z-z)+1:0;
    rim.position.set(x,0,z);
    for(const m of rotors)m.rotation.z=performance.now()*.00037+m.position.x;
    if(abs(lastX-x)+abs(lastZ-z)<22)return;
    lastX=x;lastZ=z;
    for(const tile of tiles){
      const d=(tile.x-x)**2+(tile.z-z)**2;
      if(d<648*648&&!tile.ground)build(tile);
      if(tile.ground) {
        tile.ground.visible=d<648*648;
        if(tile.propsMesh)tile.propsMesh.visible=d<648*648;
        if(tile.decks)tile.decks.visible=d<648*648;
        const fine=d<236*236;
        tile.ground.geometry.setDrawRange(fine?0:6144,fine?6144:coarse.length);
      }
    }
  }
  update(0,-1060);
  return {update};
}
