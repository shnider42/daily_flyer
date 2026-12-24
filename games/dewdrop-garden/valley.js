import * as T from 'three';

const {sin,cos,PI,hypot,abs,pow}=Math, tau=2*PI;
const cx=-2.95,cz=-4.45;
const shore=a=>1+.052*sin(3*a+.6)+.042*cos(5*a)+.023*sin(8*a);
function radius(x,z){
 const a=(x-cx)/3.6,b=(z-cz)/3.1;
 return hypot(a,b)/shore(Math.atan2(b,a));
}
const polar=(a,r=1)=>[cx+3.6*r*shore(a)*cos(a),cz+3.1*r*shore(a)*sin(a)];
const pond=(x,z)=>radius(x,z)<.981;

// Keep one draw call per independently hidden object. Bake ambient occlusion
// under eaves, canopies, and bushes into the bottom of each coloured volume.
const shapes=new Map();
function form(id,make){
 if(!shapes.has(id))shapes.set(id,make());
 return shapes.get(id);
}
const globe=form('orb',()=>new T.SphereGeometry(1,9,6));
const tiny=form('small',()=>new T.SphereGeometry(1,5,3));
const berry=form('tiny',()=>new T.SphereGeometry(1,7,5));
const stone=form('rock',()=>new T.DodecahedronGeometry(1));
const bean=form('six',()=>new T.SphereGeometry(1,6,4));
const cube=form('cube',()=>new T.BoxGeometry());
const ring=form('ring',()=>new T.TorusGeometry(1,.16,5,20));
const tube=(a,b,n)=>form('c'+[a,b,n],()=>new T.CylinderGeometry(a,b,1,n));
const loc=new T.Vector3(),dir=new T.Vector3(),quat=new T.Quaternion(),mat=new T.Matrix4(),norm=new T.Matrix3(),color=new T.Color();
const up=new T.Vector3(0,1,0);
class Paint {
 constructor(){this.pos=[];this.col=[];this.norm=[];this.idx=[]}
 add(geo,c,x,y,z,sx,sy=sx,sz=sx,rx=0,ry=0,rz=0,ao=.16){
  if(rx instanceof T.Quaternion)quat.copy(rx);
  else quat.setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
  mat.compose(loc.set(x,y,z),quat,dir.set(sx,sy,sz));
  norm.getNormalMatrix(mat);
  color.set(c);
  const {position:p,normal:n}=geo.attributes,base=this.pos.length/3;
  for(let i=0;i<p.count;i++){
   loc.fromBufferAttribute(p,i).applyMatrix4(mat);
   dir.fromBufferAttribute(n,i).applyNormalMatrix(norm);
   const f=1-ao*Math.min(1,Math.max(0,.46-p.getY(i)*.64));
   this.pos.push(loc.x,loc.y,loc.z);this.norm.push(dir.x,dir.y,dir.z);
   this.col.push(color.r*f*f,color.g*f,color.b*(.5+.5*f));
  }
  if(geo.index)for(const i of geo.index.array)this.idx.push(base+i);
  else for(let i=0;i<p.count;i++)this.idx.push(base+i);
 }
 ball(c,x,y,z,w,h=w,d=w,...rot){this.add(w<.127?tiny:w<.29?bean:w<.65?berry:globe,c,x,y,z,w,h,d,...rot)}
 block(c,...args){this.add(cube,c,...args)}
 post(c,x,y,z,r,h,b=r,n=12){this.add(tube(r,b,n),c,x,y,z,1,h,1)}
 beam(c,a,b,w,t=w,n=7){
  const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),h=v.length();
  this.add(tube(t,w,n),c,(b[0]+a[0])*.5,(b[1]+a[1])*.5,(b[2]+a[2])*.5,1,h,1,new T.Quaternion().setFromUnitVectors(up,v.normalize()));
 }
 tri(c,a,b,d){
  const start=this.pos.length/3;
  dir.fromArray(b).sub(loc.fromArray(a)).cross(new T.Vector3().fromArray(d).sub(loc)).normalize();
  color.set(c);
  for(const [j,q] of [a,b,d].entries()){
   const f=j===2?1:.69;
   this.pos.push(...q);this.col.push(color.r*f,color.g*f,color.b*f);this.norm.push(dir.x*.65,.76,dir.z*.65)
  }
  this.idx.push(start,start+1,start+2)
 }
 finish(group,x=0,y=0,z=0,angle=0,scale=1,basic=false){
  const g=new T.BufferGeometry();
  for(const [key,data] of [['position',this.pos],['color',this.col],['normal',this.norm]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
  g.setIndex(this.idx);
  const type=basic?T.MeshBasicMaterial:T.MeshLambertMaterial;
  const m=new T.Mesh(g,new type({vertexColors:true,side:T.DoubleSide}));
  m.position.set(x,y,z);m.rotation.y=angle;m.scale.setScalar(scale);
  group.add(m);return m
 }
}

function floorMap(parent,rand,select,trees){
 const cv=document.createElement('canvas');cv.width=cv.height=1536;
 const g=cv.getContext('2d');g.translate(768,768);g.scale(48,48);
 const spot=(x,z,w,h,c,a=0)=>{
  g.beginPath();g.ellipse(x,z,w,h,a,0,tau);g.fillStyle=c;g.fill()
 };
 g.fillStyle='#8bd751';g.fillRect(-16,-16,32,32);
 function wash(x,z,w,h,c,hard=.56){
  g.save();g.translate(x,z);g.scale(w,h);
  const f=g.createRadialGradient(0,0,0,0,0,1);
  f.addColorStop(0,c);f.addColorStop(hard,c);f.addColorStop(1,c.slice(0,7)+'00');
  spot(0,0,1,1,f);g.restore()
 }
 for(let i=0;i<620;i++)wash(rand()*28-14,rand()*28-14,.45+rand()*1.86,.32+rand()*1.6,select(['#31b77432','#27855b2a','#d5ef5032','#ffe76340','#1fa95534']),.24);
 wash(-.45,1.3,5.6,3.25,'#c4ed5c50');
 for(let i=0;i<2150;i++)spot(rand()*25-12.5,rand()*25-12.5,.045+rand()*.65,.068+rand()*.35,select(['#38955816','#328c4112','#d6ff4e14','#f9fe5e18']),rand()*tau);
 for(let i=0;i<160;i++){
  const a=i*tau/160;
  wash(12*cos(a),12*sin(a),1.6+rand()*.75,1.35+rand(),'#0067562b')
 }
 const path=new Path2D();
 path.moveTo(3.06,-6.35);path.bezierCurveTo(1.18,-2.44,4.6,-1.98,4.46,1.12);
 path.bezierCurveTo(4.28,5.36,-2.92,4.62,-1.5,12.35);
 path.moveTo(4.33,1.99);path.bezierCurveTo(5.1,.74,7.16,2.64,12.2,1.12);
 path.moveTo(2.62,-3.21);path.bezierCurveTo(1.74,-4.31,1.44,-6.12,-.55,-9.42);
 g.lineCap=g.lineJoin='round';
 for(const [width,c] of [[2.23,'#38824228'],[2.08,'#4b99354d'],[1.88,'#d6d863'],[1.76,'#ffef9a'],[1.62,'#edc576'],[1.49,'#f8d683']]){
  g.strokeStyle=c;g.lineWidth=width;g.stroke(path)
 }
 g.beginPath();
 for(let j=0;j<120;j++)g.lineTo(...polar(tau*j/120));
 g.closePath();
 for(const [w,c] of [[.78,'#6cbd4e'],[.59,'#ded56f'],[.4,'#ffe294'],[.19,'#d99762']]){
  g.strokeStyle=c;g.lineWidth=w;g.stroke()
 }
 for(let i=0;i<28500;i++){
  const x=rand()*24-12,z=rand()*24-12;
  spot(x,z,.01+rand()*.065,.012+rand()*.029,select(['#ffffd248','#ffef7739','#6037291c','#4b972823']),rand()*PI)
 }
 for(const {x,z} of trees){
  wash(x+.4,z+.1,2,1.36,'#15594564',.57);wash(x,z,.95,.62,'#183f3da8',.19);
  for(let i=0;i<12;i++){
   const a=i*tau/12;
   wash(x+.43+1.15*cos(a),z+.15+.83*sin(a),.55+rand()*.52,.55+rand()*.4,'#165e4c2d')
  }
 }
 wash(3.28,-6.45,3.1,2.74,'#6e594879');wash(3.15,-6.6,2.51,2.4,'#5238369b',.76);
 wash(-2.8,-8.81,4.91,2.66,'#336149b5');
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const floor=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshLambertMaterial({map}));
 floor.rotation.x=-PI/2;floor.receiveShadow=true;parent.add(floor);
 g.lineWidth=1.96;
 return (x,z)=>g.isPointInStroke(path,x*48+768,z*48+768)
}

function atmosphere(scene,parent,rand,select){
 scene.background=new T.Color(0x7bdaff);scene.fog=new T.Fog(0xaff8ff,14,45);
 const sky=new T.Mesh(new T.SphereGeometry(60,24,12),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying float h;
    void main(){h=position.y/60.; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
  fragmentShader:`varying float h;
    void main(){
      vec3 sky=mix(vec3(.61,.91,1.),vec3(.13,.72,1.),smoothstep(-.11,.15,h));
      sky=mix(sky,vec3(.046,.33,.89),smoothstep(.12,.62,h));
      gl_FragColor=vec4(sky,1.);
    }`
 }));
 sky.renderOrder=-10;parent.add(sky);
 const clouds=new Paint(),ridges=new Paint();
 for(let j=0;j<23;j++){
  const a=tau*(j+.15)/23,x=31*sin(a),z=-31*cos(a),h=4.85+rand()*6,s=.57+rand()*.71;
  for(let k=-2;k<=2;k++){
   const p=x+k*1.14*s*cos(a),q=z+k*1.14*s*sin(a),r=(1.45-.29*abs(k)+rand()*.66)*s;
   clouds.add(bean,0xfffffa,p,h+r*.54,q,r*1.35,r,r,0,0,0,.24)
  }
  clouds.add(bean,0xf1fcff,x,h-.04,z,4.32*s,.39*s,2,0,-a)
 }
 const cloud=clouds.finish(parent,0,0,0,0,1,true);
 cloud.material.fog=false;
 for(let band=0;band<2;band++)for(let i=0;i<27;i++){
  const a=(i+.22*band)*tau/27,r=band?24:31;
  const w=band?3.45+rand()*2.36:4+rand()*3.6;
  const h=(band?2.65+rand()*3:3.3+rand()*4.5)*(cos(a)>.85?.56:1);
  const c=band?select([0x2eaa73,0x48be67,0x40b989,0x65c963]):select([0x379bba,0x588fca,0x239ebd]);
  ridges.add(berry,c,sin(a)*r,-3,-cos(a)*r,w,h+3,w*.84,0,a,(rand()-.5)*.32,.45);
 }
 ridges.finish(parent);
 return cloud
}

function cottage(parent){
 const m=new Paint(),cedar=0x9a4825,oak=0x673021,cream=0xffedbb,sill=0xf5b54e;
 const chimneyX=1.03;
 // A whitewashed butter-yellow rotunda on a dressed stone plinth.
 m.post(0x9b6251,0,.165,0,1.875,.33,1.92,32);
 m.post(0xffdf92,0,1.22,0,1.805,2.14,1.84,40);
 m.post(0xebbf6a,0,.38,0,1.855,.12,1.865,40);
 m.post(0xdd8941,0,2.05,0,1.845,.32,1.81,40);
 m.post(oak,0,2.2,0,2.178,.2,2.04,36);
 for(let j=0;j<22;j++){
  const a=tau*j/22;
  m.block(j%3?0xd39062:0xdba275,1.864*sin(a),.176,1.864*cos(a),.48,.284,.12,0,a)
 }
 for(let j=0;j<16;j++){
  const a=tau*j/16;
  m.block(cedar,1.85*sin(a),2.02,1.85*cos(a),.123,.27,.39,.52,a)
 }
 // The round door is built as an arch with recessed planks.
 function arch(c,w,y,z,d){
  m.block(c,0,y*.5,z,w*2,y,d);
  m.add(tube(w,w,32),c,0,y,z,1,d,1,PI*.5);
 }
 for(let i=2;i>=0;i--)m.post(i===0?0xfada9e:0xf1c982,0,.064+i*.085,1.784,.865-.07*i,.132,.92-.07*i,28);
 arch(0x79331f,.675,1.096,1.78,.276);
 arch(cream,.619,1.098,1.855,.214);
 arch(oak,.547,1.084,1.91,.196);
 arch(0x197e88,.482,1.073,1.972,.142);
 for(let j=-3;j<=3;j++){
  const h=1.065+Math.sqrt(.48**2-(j*.131)**2);
  m.block(j%2===0?0x12a59f:0x14aaa7,j*.131,h*.5,2.046,.12,h,.027);
 }
 for(let y of [.48,.973])m.block(0x654036,-.353,y,2.077,.24,.06,.038);
 m.add(ring,0xffd55e,0,1.222,2.105,.196,.196,.196);
 m.ball(0x154157,0,1.22,2.073,.186,.185,.035);
 m.ball(0x5ce0fc,0,1.22,2.08,.158,.16,.032);
 m.block(cream,0,1.221,2.113,.032,.318,.026);m.block(cream,0,1.221,2.115,.318,.032,.027);
 m.ball(oak,.293,.765,2.078,.089);m.ball(0xffbe15,.296,.771,2.138,.078);
 // Leaded windows with flowerboxes on both sides and around the back.
 for(const a of [.863,-.863,1.955,-1.955,PI]){
  const offset=(dx,y,d)=>[sin(a)*d+cos(a)*dx,y,cos(a)*d-sin(a)*dx];
  m.add(ring,cedar,...offset(0,1.26,1.83),.472,.47,.46,0,a);
  m.ball(0x19435e,...offset(0,1.26,1.81),.453,.452,.056,0,a);
  m.ball(0x5fe0f6,...offset(0,1.26,1.849),.388,.383,.043,0,a);
  m.add(ring,cream,...offset(0,1.26,1.886),.394,.391,.255,0,a);
  m.block(cream,...offset(0,1.26,1.91),.805,.059,.05,0,a);
  m.block(cream,...offset(0,1.26,1.91),.059,.8,.05,0,a);
  m.block(cedar,...offset(0,.64,1.84),1.032,.213,.31,0,a);
  m.block(sill,...offset(0,.728,1.859),1.098,.076,.376,0,a);
  for(let j=-3;j<=3;j++){
   m.ball(j%2?0x419934:0x318738,...offset(j*.139,.813,1.978),.135,.105,.135);
   m.ball([0xff5e65,0xffef45,0xfff7d1][(j+3)%3],...offset(j*.138,.855+(j%2?.025:0),2.06),.067,.076,.065)
  }
 }
 // Layered cap of curved terracotta shingles, scalloped at the eave.
 m.post(0xffbc52,0,2.288,0,2.27,.125,2.235,44);
 for(let i=0;i<32;i++){
  const a=tau*(i+.5)/32;
  m.ball(i%2?0xe63a23:0xd32c22,2.105*sin(a),2.363,2.105*cos(a),.242,.146,.237,0,a)
 }
 const roof=[[2.33,2.32,2.68,1.963],[2.61,2.073,3.058,1.587],[2.995,1.697,3.433,1.147],[3.365,1.267,3.791,.673],[3.734,.77,4.059,.19]];
 roof.forEach(([base,b,top,u],j)=>{
  const n=44-4*j;
  m.post(j%2?0xf1452a:0xfa512c,0,(top+base)/2,0,u,top-base,b,n);
  m.post(0xb92922,0,base+.006,0,b,.047,b-.007,n);
  for(let i=0;i<n;i+=2){
   const a=tau*i/n+.025;
   m.beam(j%2?0xdb3224:0xe03c25,[sin(a)*(b+.011),base+.013,cos(a)*(b+.011)],[sin(a)*(u+.005),top,cos(a)*(u+.005)],.022,.015,4)
  }
 });
 m.post(0xf1aa2d,0,4.067,0,.11,.165,.223,18);m.ball(0xffce33,0,4.208,0,.147);
 m.block(0xb45439,chimneyX,3.441,-.37,.436,1.277,.436);
 for(let j=0;j<4;j++)m.block(j===3?cream:0xd36c4c,chimneyX,3.452+j*.207,-.37,j===3?.606:.468,j===3?.154:.063,j===3?.602:.46);
 m.block(oak,chimneyX,4.146,-.37,.395,.028,.401);
 // Porthole dormer set above the entrance with a small sprout crest.
 m.add(tube(.45,.48,28),cream,0,2.814,1.796,1,.67,1,PI*.5);
 m.add(ring,cedar,0,2.814,2.134,.407,.409,.385);
 m.ball(0x145e61,0,2.81,2.137,.36,.36,.033);
 m.beam(0xfdcd46,[0,2.615,2.176],[0,2.867,2.176],.026,.021);
 for(const s of [-1,1])m.ball(s===1?0xddff54:0x9bf349,.112*s,2.89+.033*s,2.184,.158,.076,.041,0,0,s*.61);
 m.finish(parent,3.15,0,-6.6,-.3);
 const smoke=new Paint();
 smoke.ball(0xfffbeb,0,0,0,.226,.17,.196);
 const puff=smoke.finish(parent,0,0,0,0,1,true);
 puff.material.transparent=true;puff.material.depthWrite=false;
 const puffs=[puff,puff.clone(),puff.clone()];parent.add(puffs[1],puffs[2]);
 return t=>puffs.forEach((m,i)=>{
  const f=(t*.25+i/3)%1;
  m.position.set(4.24+f*.485+.137*sin(f*6.4),4.25+f*1.38,-6.625+.02*sin(t));
  m.scale.setScalar(.45+f*1.1);
  if(m.material===puff.material&&i)m.material=m.material.clone();
  m.material.opacity=.67*(1-f*f)
 })
}

function foliage(m,x,y,z,w,h,d,c,shape=w>.88?globe:berry){
 m.add(shape,c,x,y,z,w,h,d,0,x*.72,0,.51);
}
function fruitTree(parent,{x,z},index,rand){
 const m=new Paint(),s=[.96,1.03,1.22,.94,1.02,1.21,1.04,1.16][index];
 const c=[0x318d43,0x4cb838,0x80d53a,0xaade39],fruit=[0xff4940,0xff9914,0xf84755,0xffbb2a][index%4];
 m.post(0x99532b,0,.83,0,.225,1.71,.343,11);
 for(let j=0;j<5;j++){
  const a=tau*j/5;
  m.beam(0x884421,[sin(a)*.092,.57,cos(a)*.09],[sin(a)*.63,.043,cos(a)*.63],.173,.053);
  m.beam(0x99532b,[0,1.55+.1*sin(j),0],[.796*sin(a),2.344,.784*cos(a)],.156,.085)
 }
 for(let j=0;j<6;j++){
  const a=tau*j/6,r=.71+.1*rand();
  foliage(m,sin(a)*r,2.47+rand()*.24,cos(a)*r,.89+rand()*.152,.58+rand()*.23,.925,j%2===0?c[0]:c[1]);
 }
 for(let j=0;j<5;j++){
  const a=tau*(j+.42)/5;
  foliage(m,.572*sin(a),3.04+rand()*.17,.572*cos(a),.923,.77,.97,j%2===0?c[1]:c[2])
 }
 foliage(m,-.13,3.47,.105,1.04,.795,1.027,c[2]);
 for(let j=0;j<19;j++){
  const a=tau*j/19+.145,r=1.595-.32*rand(),y=2.77+rand()*.47;
  m.ball(j%2===0?c[2]:c[3],r*sin(a),y,r*cos(a),.244,.133,.131,0,a,j%2?.43:-.41);
 }
 for(let j=0;j<10;j++){
  const a=tau*j/10+.22,y=j%2?2.88+rand()*.35:2.12+rand()*.18,r=j%2?1.552:1.414;
  const u=r*sin(a),v=r*cos(a);
  m.ball(fruit,u,y,v,.205,.217,.207);
  m.ball(0xffecac,u+.128*sin(a-.48),y+.126,v+.127*cos(a-.48),.057,.047,.044);
  m.ball(0x375f18,u+.1*cos(a),y+.175,v-.1*sin(a),.161,.06,.062,0,a,.412);
  m.beam(0x6f451d,[u,y+.187,v],[u+.047,y+.287,v+.025],.029,.024)
 }
 return m.finish(parent,x,0,z,index*1.063,s)
}

function surface(parent,pos,uv,idx,time,fragment){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);
 const m=new T.Mesh(g,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{time},
  vertexShader:`varying vec2 v;varying vec3 p;
    void main(){p=position;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec2 v;varying vec3 p;uniform float time;`+fragment
 }));
 parent.add(m);return m
}
function brook(parent,rand,select){
 const time={value:0};
 // Shared radial coordinates for the shore, highlights and swim physics.
 {
  const pos=[cx,.015,cz],uv=[0,0],idx=[];
  for(let j=0;j<=120;j++){
   const [x,z]=polar(j*tau/120);
   pos.push(x,.015,z);uv.push(1,j/120);
   if(j>0)idx.push(0,j,j+1)
  }
  surface(parent,pos,uv,idx,time,`void main(){
   float t=time*1.2;
   float a=p.x*5.+p.z*9.+t,b=p.x*9.-p.z*7.-t*.7;
   float w=sin(a+sin(b*.6))*.6+sin(b)*.4;
   float r=v.x+.009*w;
   vec3 c=mix(vec3(.035,.51,.875),vec3(.064,.809,.868),smoothstep(.02,.89,r));
   c=mix(c,vec3(.36,.937,.84),smoothstep(.66,.95,r));
   float w2=sin(p.x*4.+2.*sin(p.z*8.+t)+t*.5)*cos(5.2*p.z+t);
   c+=vec3(.026,.049,.056)*(w+.6*w2);
   c+=.103*smoothstep(.92,.994,w2)+.12*smoothstep(.882,.992,w);
   float splash=length(vec2((p.x+2.8)*.75,p.z+6.86));
   c=mix(c,vec3(.74,.98,1.),.54*(1.-smoothstep(.014,.066,abs(fract(.795*splash-t*.33+.024*w)-.5)))*(1.-smoothstep(1.,2.7,splash)));
   c=mix(c,vec3(.9,1.,.92),smoothstep(.953,.973,r)*.96);
   c=mix(c,vec3(.78,1.,.98),1.-smoothstep(.15,1.17,splash+.155*w));
   gl_FragColor=vec4(c,1.);
  }`)
 }
 const bank=new Paint();
 // Warm faceted stone faces with grass ledges and split boulders.
 const cliff=[[-6.53,-7.47,1.86,1.08],[-5.51,-8.57,3.07,1.13],[-4.35,-8.87,3.29,1.18],[-2.8,-8.91,3.44,1.444],[-1.38,-8.86,3.21,1.04],[-.36,-8.74,2.69,1.064],[.42,-8.13,1.46,.795]];
 for(const [x,z,h,r] of cliff){
  bank.post(0x7d7771,x,h*.49,z,r*.8,h*.98,r*1.2,8);
  for(let j=0;j<3;j++){
   const y=(.12+.33*j)*h;
   bank.add(stone,[0x827468,0x9a8878,0xb4a18a][j],x+.15*sin(j*x),y,z+.15,r*1.136,h*.292,r*1.162,.079,j+.54,.035,.32)
  }
  if(x!==-2.8){
   foliage(bank,x,h-.06,z,r*1.108,.391,r*1.094,0x61c63b);
   for(let j=0;j<6;j++){
    const a=tau*j/6;
    foliage(bank,x+cos(a)*r*.797,h+.067*rand(),z+sin(a)*r*.771,r*.438,.29+rand()*.14,r*.511,j%2?0x72cc35:0x9ed93c)
   }
  }
 }
 for(let s of [-1,1])for(let i=0;i<5;i++){
  const x=-2.8+s*(1.317+i*.332),z=-7.19-i*.054,h=1.61+rand()*.881-i*.206;
  bank.add(stone,select([0x827670,0x917b78,0x918579]),x,h*.41,z,.638,h*.667,.654,.06,rand()*2,.181);
  if(i>0)foliage(bank,x,h*.979,z-.174,.69,.313,.563,i%2===0?0x68bc36:0x32944a)
 }
 // Rolled lip and falling curtain. Narrow cyan bands slide over a deeper blue core.
 {
  const pos=[],uv=[],idx=[];
  const shape=[[-8.97,3.72],[-7.86,3.73],[-7.57,3.69],[-7.398,3.543],[-7.286,3.223],[-7.21,2.52],[-7.137,1.18],[-6.981,.074]];
  for(let j=0;j<shape.length;j++)for(let k=0;k<=28;k++){
   const i=j*29+k,u=k/28,[z,y]=shape[j];
   const dy=.037*sin(u*24)+.022*cos(u*61);
   pos.push(-2.8+(u-.5)*(2.07+.134*sin(j)),y+dy,z+dy*1.63);
   uv.push(u,1-y/3.72);
   if(j*k>0)idx.push(i-30,i-29,i,i,i-1,i-30)
  }
  surface(parent,pos,uv,idx,time,`void main(){
   float x=v.x,y=v.y,t=time;
   float a=sin(53.*x+sin(4.*y-t))*.56+sin(86.*x+.7)*.39;
   float b=sin(16.*x+sin(y*3.5-t*.45))*.5+.5;
   vec3 c=mix(vec3(.072,.625,.967),vec3(.302,.907,1.),b*.802+.298*a+.18);
   float flow=fract(y*.85-.84*t+floor(x*21.)*.33);
   float streak=(1.-smoothstep(.019,.049,abs(fract(x*21.)-.56)))*(1.-smoothstep(.07,.25,abs(flow-.5)));
   c=mix(c,vec3(.809,1.,1.),.71*smoothstep(.501,.844,a)+.49*streak);
   c=mix(c,vec3(.887,1.,1.),.82*(1.-smoothstep(.009,.112,y+a*.054)));
   c=mix(c,vec3(.85,.99,1.),smoothstep(.781,1.,y+.054*a));
   gl_FragColor=vec4(c,1.);
  }`)
 }
 for(let i=0;i<72;i++){
  const a=tau*i/72;
  if(i%9<4||a>4.02&&a<5.51||i<5||i>67||i>=13&&i<23)continue;
  const [x,z]=polar(a,1.038),s=.12+rand()*.215;
  bank.add(stone,select([0xf2d7a1,0xd5ba91,0xabaaa0,0xb7ac8c]),x,.025,z,s*1.19,s*.748,s*.915,0,rand()*tau)
 }
 for(let a of [.67,2.13,2.64,3.22,3.46,5.804]){
  const [x,z]=polar(a,1.047);
  for(let k=-2;k<=2;k++){
   const h=.324+rand()*.291,dx=x+k*.154;
   bank.beam(0x47a544,[dx,.008,z],[dx+k*.063,h,z-.076],.026,.022,5);
   bank.ball(0x97502b,dx+k*.063,h,z-.076,.047,.154,.05,0,0,-k*.128);
   bank.tri(0x8bdc45,[dx-.037,0,z],[dx+.053,0,z+.035],[dx+k*.115,h*.87,z+.068]);
  }
 }
 for(let a of [2.15,2.275,3.54,3.66,.657,.514,5.803]){
  const [x,z]=polar(a,.77),r=.181+rand()*.112;
  bank.post(0x38aa60,x,.038,z,r,.027,r,15);
  bank.post(0x74d343,x,.051,z,r*.946,.016,r*.946,15);
  if(rand()<.2)continue;
  for(let i=0;i<6;i++){
   const k=i*tau/6;
   bank.ball(0xff9ab9,x+.083*sin(k),.112,z+.083*cos(k),.047,.056,.092,-.438,k)
  }
  bank.ball(0xffed96,x,.144,z,.055,.049,.053)
 }
 bank.finish(parent);
 const foam=new Paint();
 for(let i=0;i<34;i++){
  foam.ball(i<16?0xa7f5ff:0xfbfff9,-2.8+1.175*cos(3.84*i),.123+rand()*.152,-6.879+.314*sin(3.84*i),.182+rand()*.226,.124+rand()*.196,.253)
 }
 const froth=foam.finish(parent,0,0,0,0,1,true);
 const glints=new T.InstancedMesh(tiny,new T.MeshBasicMaterial({color:0xf0ffff}),64);
 glints.frustumCulled=false;parent.add(glints);
 const specks=Array.from({length:64},(_,i)=>[...polar(i*2.376,.142+rand()*.714),rand()]);
 const tmp=new T.Object3D();
 return t=>{
  time.value=t;froth.scale.y=1+.091*sin(t*7.7);
  for(let i=0;i<64;i++){
   const [x,z,k]=specks[i];
   if(i<25){
    const f=(k+t*.961)%1;
    tmp.position.set(-2.8+2.126*(k-.5),3.566-f*f*3.316,-7.318+.506*f+.104*sin(i*6.1));
    tmp.scale.set(.018,.042+.251*f,.021)
   }else if(i<40){
    const f=(k+t*1.259)%1;
    tmp.position.set(-2.8+sin(i*2.04)*(1+.172*f),.265+1.966*f*(1-f),-6.76+f*.56);
    tmp.scale.setScalar(.043+.014*cos(i))
   }else{
    const f=pow(.5+.5*sin(t*(1.64+k)+i),2);
    tmp.position.set(x+.088*sin(t+i),.037,z+.066*cos(t+k));
    tmp.scale.set(.153*f+.009,.009,.029*f+.004);
   }
   tmp.updateMatrix();glints.setMatrixAt(i,tmp.matrix)
  }
  glints.instanceMatrix.needsUpdate=true;
 }
}

function edgeOfGrove(parent,rand,select){
 const chunks=Array.from({length:8},()=>new Paint());
 for(let j=0;j<92;j++){
  const a=tau*j/92,r=12.827+rand()*.81;
  const h=(.62+rand()*1.174)*(.74+.25*cos(a*11.));
  const x=sin(a)*r,z=-cos(a)*r;
  const m=chunks[Math.floor(j*8/92)];
  foliage(m,x,h*.399,z,1.07,h*.859,1.057,select([0x0c8158,0x31a950,0x389d42,0x399d50]),bean);
  if(j%5===0&&cos(a)<.78){
   const s=2.192+rand()*2.432;
   foliage(m,x*1.168,s*.17,z*1.168,s*.571,s*.812,s*.556,select([0x126e54,0x359e49,0x2e9d5e]),berry)
  }
 }
 for(let j=0;j<44;j++){
  const a=tau*j/44,b=tau*(j+1)/44,r=11.566;
  const x=sin(a)*r,z=-cos(a)*r;
  if(cos(a)>.779)continue;
  const h=.715+.126*sin(j*6.66),fence=chunks[Math.floor(j*8/44)];
  fence.block(0xd18a44,x,h*.5,z,.194,h,.194,0,-a);
  fence.block(0xffc56b,x,h,z,.206,.069,.213,0,-a);
  if(cos(b)>.779)continue;
  for(let y of [.214,.542]){
   const mid=(a+b)*.5,r2=r*cos((a-b)*.5)+.066;
   fence.block(y<.4?0xbf753d:0xd9904c,sin(mid)*r2,y,-cos(mid)*r2,1.669,.152,.091,0,-mid,j%2?.021:-.018)
  }
 }
 const sectors=chunks.map((chunk,i)=>({
  mesh:chunk.finish(parent),a:tau*(i+.5)/8
 }));
 return (x,z)=>{
  const r=hypot(x,z);
  for(const {mesh,a} of sectors)mesh.visible=r<12||sin(a)*x-cos(a)*z<.819*r
 }
}

function meadow(parent,onPath,rand,select){
 const grass=new Paint(),petals=new Paint();
 function clump(x,z,r){
  for(let j=0;j<6;j++){
   const a=tau*j/6+.46,h=r*(.58+.48*rand()),u=sin(a)*r*.253,v=cos(a)*r*.253;
   grass.tri(j%3===0?0xb4ed45:j%3===1?0x68c632:0x3fac4e,[x-u*.482,.003,z+v*.612],[x+u*.482,.003,z-v*.612],[x+v*2.482,h,z+u*2.482])
  }
 }
 function flower(x,z,r,c,a){
  const h=2.547*r;
  grass.tri(0x2f9039,[x-r*.185,0,z],[x+r*.192,0,z],[x,h+.026,z]);
  for(let s of [-1,1]){
   grass.tri(0x4db342,[x,h*.215,z],[x,h*.492,z+.16*r],[x+s*1.11*r,h*.636,z+s*.35*r])
  }
  // Two fans for each rounded petal and a raised saffron center.
  const vx=cos(a),vz=-sin(a);
  function at(t,sz,lift=0){
   const u=sin(t)*sz*r,v=cos(t)*sz*r;
   return [x+vx*u-vz*(lift-.573*v),h+.81*v+.573*lift,z+vz*u+vx*(lift-.573*v)]
  }
  for(let j=0;j<6;j++){
   const b=tau*j/6,p=at(b,0),q=at(b-.482,.68),w=at(b+.482,.68),s=at(b,1.042,.166*r);
   petals.tri(c,p,q,s);petals.tri(c,p,w,s)
  }
  for(let j=0;j<6;j++){
   const b=tau*j/6;
   petals.tri(c===0xffd727?0xff7621:0xffbe16,at(b,.382,.195*r),at(b+tau/6,.382,.195*r),at(b,0,.336*r))
  }
 }
 const avoid=(x,z)=>radius(x,z)<1.068||onPath(x,z)||hypot(x-3.15,z+6.6)<2.06;
 for(let j=0;j<916;j++){
  const a=tau*rand(),r=Math.sqrt(rand())*11.996,x=r*sin(a),z=r*cos(a);
  if(avoid(x,z)||x*x+(z-1.151)**2<4.5&&rand()<.9)continue;
  clump(x,z,.064+rand()*.133)
 }
 for(let j=0;j<77;j++){
  const a=tau*rand(),r=3.14+rand()*8.344,x=r*sin(a),z=r*cos(a);
  if(avoid(x,z))continue;
  const c=select([0xffffff,0xfff7d5,0xff6a7e,0xffd727,0xff7961,0xff9ecd,0xe4bcff]);
  for(let i=0;i<5;i++){
   const dx=x+sin(i*2.39)*rand()*.626,dz=z+cos(i*2.39)*rand()*.53;
   if(avoid(dx,dz))continue;
   flower(dx,dz,.065+rand()*.049,i===1?0xffffff:c,a+i*.565)
  }
 }
 // Deliberately frame the garden's entrance, the bank and the cottage path.
 for(const [x,z,c] of [[-3.3,2.741,0xffd727],[-2.616,3.119,0xffffff],[2.722,2.321,0xff6681],[1.563,3.268,0xffffff],[-1.222,-1.49,0xffffff],[1.051,-1.586,0xffcf26],[-4.406,-.231,0xfa5278],[-5.31,1.256,0xffba38],[4.755,-4.961,0xff720d],[.822,-5.149,0xff6994]]){
  for(let j=0;j<8;j++){
   const a=j*2.41,dx=x+sin(a)*.458*rand(),dz=z+.384*cos(a);
   if(avoid(dx,dz))continue;
   clump(dx,dz,.154);
   flower(dx,dz,.085+rand()*.063,j%3?c:0xfffef3,.493*sin(j))
  }
 }
 grass.finish(parent);petals.finish(parent,0,0,0,0,1,true)
}

function butterflies(parent){
 const wings=[];
 for(let i=0;i<4;i++){
  const m=new Paint(),c=[0xffb52a,0xff89a6,0x78dfff,0xff9539][i];
  m.ball(0x7b4438,0,0,0,.018,.017,.091);
  m.ball(0x442c3a,.08,0,.043,.087,.011,.071);
  m.ball(c,.077,.009,.045,.073,.016,.061);
  m.ball(c,.061,.002,-.056,.056,.017,.047);
  const a=m.finish(parent),b=a.clone();
  parent.add(b);b.scale.x=-1;wings.push([a,b])
 }
 return t=>wings.forEach(([a,b],i)=>{
  const u=t*.553+i*4.43;
  a.position.set(-3.926+2.654*i+.993*cos(u),.679+.276*sin(3.48*u)+.132*i,-1.796+2.517*cos(.78*u+i*.744));
  b.position.copy(a.position);
  const f=.429+.693*sin(t*22.7+i);
  a.rotation.set(.123*sin(u),u,f,'YXZ');b.rotation.set(.123*sin(u),u,-f,'YXZ')
 })
}

export function makeValley(scene){
 let seed=94341;
 const rand=()=>((seed=seed*48271%2147483647)/2147483647),select=a=>a[Math.floor(rand()*a.length)];
 const trees=[[-5.5,.65],[6.6,-.7],[8.15,-4.8],[-8.6,-4.4],[-7.3,5.25],[7,5.6],[-4.5,8.8],[5.1,8.5]].map(([x,z])=>({x,z}));
 const door={x:2.45,z:-4.32};
 const obstacles=[...trees.map(({x,z})=>({x,z,r:.593})),
  {x:3.15,z:-6.6,r:2.034},
  {x:-2.884,z:-9.033,r:2.231},
  {x:-5.326,z:-8.62,r:1.702},
  {x:-6.62,z:-7.438,r:1.087},
  {x:-.689,z:-8.54,r:1.661},
  {x:.36,z:-8.08,r:1.003},
  {x:-4.664,z:-7.255,r:.881},
  {x:-.937,z:-7.25,r:.82}];
 const root=new T.Group();root.name='Valley';scene.add(root);
 const cloud=atmosphere(scene,root,rand,select);
 const onPath=floorMap(root,rand,select,trees);
 const edge=edgeOfGrove(root,rand,select);
 const water=brook(root,rand,select);
 const home=new T.Group();root.add(home);
 const smoke=cottage(home);
 const orchard=trees.map((p,i)=>fruitTree(root,p,i,rand));
 meadow(root,onPath,rand,select);
 const flutter=butterflies(root);
 const view=new T.Vector3();
 function update(t,dt,camera){
  cloud.rotation.y=t*.00187;
  smoke(t);water(t);flutter(t);
  // Cull near-camera trees only when a canopy covers the line of sight.
  if(!camera?.isCamera)return;
  edge(camera.position.x,camera.position.z);
  camera.getWorldDirection(view);
  const mag=Math.max(.001,hypot(view.x,view.z)),f=view.x/mag,g=view.z/mag;
  const blocks=(x,z,r,h)=>{
   const dx=x-camera.position.x,dz=z-camera.position.z,d=dx*f+dz*g;
   return d>-r*.669&&d<4.25&&abs(dx*g-dz*f)<r&&camera.position.y+Math.max(0,d)*view.y/mag<h
  };
  orchard.forEach((m,i)=>m.visible=!blocks(trees[i].x,trees[i].z,1.736,4.72));
  home.visible=!blocks(3.15,-6.6,2.08,4.27)
 }
 return {update,pond,obstacles,trees,door}
}
