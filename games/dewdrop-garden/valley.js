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
 path.moveTo(2.62,-3.21);path.bezierCurveTo(1.15,-4.31,1.59,-6.12,1.55,-10.3);
 path.moveTo(-1.45,6.85);path.bezierCurveTo(-4,3.92,-4.61,2.35,-12.5,1.93);
 path.moveTo(12.2,1.12);path.lineTo(16,-.1);
 path.moveTo(-12.5,1.93);path.lineTo(-16,1.5);
 path.moveTo(1.55,-10.3);path.lineTo(2,-16);
 path.moveTo(-1.5,12.35);path.lineTo(-1.1,16);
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
 // Feather the detailed flower garden into the surrounding fields.
 g.globalCompositeOperation='destination-in';
 const feather=g.createRadialGradient(0,0,12,0,0,14.8);
 feather.addColorStop(0,'white');feather.addColorStop(1,'transparent');
 g.fillStyle=feather;g.fillRect(-16,-16,32,32);
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const floor=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshLambertMaterial({map,transparent:true,depthWrite:false}));
 floor.rotation.x=-PI/2;floor.receiveShadow=true;parent.add(floor);
 g.lineWidth=1.96;
 return (x,z)=>g.isPointInStroke(path,x*48+768,z*48+768)
}

function atmosphere(scene,parent,rand,select){
 scene.background=new T.Color(0x7bdaff);scene.fog=new T.Fog(0xc6f7ff,17,56);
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
 sky.frustumCulled=false;sky.renderOrder=-10;parent.add(sky);
 const clouds=new Paint();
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
 const cloud=atmosphere(scene,scene,rand,select);
 const onPath=floorMap(root,rand,select,trees);
 
 const water=brook(root,rand,select);
 const home=new T.Group();root.add(home);
 const smoke=cottage(home);
 const orchard=trees.map((p,i)=>fruitTree(root,p,i,rand));
 meadow(root,onPath,rand,select);
 const flutter=butterflies(root);
 const outer=hillside(scene,trees,obstacles);
 const view=new T.Vector3();
 function update(t,dt,camera,avatar){
  cloud.rotation.y=t*.00187;
  root.visible=!avatar||hypot(avatar.x,avatar.z)<44;
  if(root.visible){smoke(t);water(t);flutter(t)}
  // Cull near-camera trees only when a canopy covers the line of sight.
  if(!camera?.isCamera)return;
  cloud.position.copy(camera.position);
  camera.getWorldDirection(view);
  const mag=Math.max(.001,hypot(view.x,view.z)),f=view.x/mag,g=view.z/mag;
  const blocks=(x,z,r,h)=>{
   const dx=x-camera.position.x,dz=z-camera.position.z,d=dx*f+dz*g;
   return d>-r*.669&&d<Math.max(4.25,avatar?hypot(avatar.x-camera.position.x,avatar.z-camera.position.z)-.52:0)&&abs(dx*g-dz*f)<r&&camera.position.y+Math.max(0,d)*view.y/mag<h
  };
  orchard.forEach((m,i)=>m.visible=!blocks(trees[i].x,trees[i].z,1.736,4.72));
  home.visible=!blocks(3.15,-6.6,2.08,4.27);
  outer.update(t,camera.position,blocks)
 }
 return {...outer,update,obstacles,trees,door}
}

// Beyond the nursery, eight destinations share one walkable landscape.
// The paths drawn on the grass are the same coordinates used on the map.
function hillside(scene,trees,obstacles){
 let seed=237519;
 const rand=()=>(seed=seed*48271%2147483647)/2147483647,choose=a=>a[Math.floor(rand()*a.length)];
 const landmarks=[
  [0,0,'Nursery'],[-45,5,'Apple Rows'],[-36,-31,'Bluebell Pond'],[-7,-48,'Windmill Hill'],
  [39,-28,'Blossom Gate'],[38,17,'Sunfish Lake'],[11,48,'Balloon Field'],[-34,37,'Toadstool Ring']
 ].map(([x,z,name])=>({x,z,name}));
 const lakes=[
  {x:-36,z:-31,rx:6.6,rz:5.4,y:1.4},
  {x:38,z:17,rx:8.9,rz:6.4,y:1.1}
 ];
 const pools=[{x:cx,z:cz},...lakes];
 const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
 function ground(x,z){
  const r=Math.sqrt(x*x+z*z);
  if(r<=15.15)return 0;
  const h=2.08+1.49*sin(.089*x-.061*z)+1.13*cos(.115*z+.028*x)+.45*sin(.15*x+.091*z);
  let y=h*smooth((r-15.15)/14);
  for(const w of lakes){
   const dx=(x-w.x)/w.rx,dz=(z-w.z)/w.rz;
   y=w.y+(y-w.y)*smooth((Math.sqrt(dx*dx+dz*dz)-1.31)/2.07)
  }
  return y+8*smooth((r-64)/13)
 }
 const lagoon=(x,z,w)=>{
  const a=(x-w.x)/w.rx,b=(z-w.z)/w.rz;
  return hypot(a,b)/shore(Math.atan2(b,a))
 };
 const wet=(x,z)=>pond(x,z)||lakes.some(w=>lagoon(x,z,w)<.982);
 const paths=[
  [[4.4,1.2],[9,1.58],[12.2,1.12],[16,-.1],[24,-5],[29,-13],[39,-28],[45,-36],[43,-40]],
  [[-1.45,6.85],[-1.5,12.35],[-1.1,16],[6,25],[4,34],[11,48],[16,56]],
  [[-1.45,6.85],[-5,3.43],[-12.5,1.93],[-16,1.5],[-29,-1],[-38,4],[-45,5],[-57,4]],
  [[2.62,-3.21],[1.55,-10.3],[2,-16],[4,-24],[-3,-34],[-7,-48],[-12,-54]],
  [[-45,5],[-48,-11],[-44,-20],[-37,-23.7],[-26,-27],[-23,-39],[-7,-48],[8,-45],[19,-37],[32,-35],[39,-28]],
  [[39,-28],[48,-19],[53,-5],[49,8],[38,8.5],[27,12],[27,23],[36,26],[48,22],[49,8]],
  [[27,23],[33,34],[22,42],[11,48],[-2,46],[-13,50],[-29,44],[-34,37],[-41,28],[-43,20],[-45,5]],
  [[-34,37],[-27,29],[-25,18],[-13,16],[-1.1,16]],
  [[-29,-1],[-24,-12],[-26,-27]],
  [[4,-24],[15,-18],[29,-13]],
  [[24,-5],[21,3],[27,12]],
  [[6,25],[16,22],[27,23]]
 ].map(line=>new T.CatmullRomCurve3(line.map(([x,z])=>new T.Vector3(x,0,z))).getSpacedPoints(line.length*9).map(v=>[v.x,v.z]));
 const field=document.createElement('canvas');field.width=field.height=1536;
 const g=field.getContext('2d');g.translate(768,768);g.scale(9,9);
 const mark=(x,z,w,d,c,a=0)=>{
  g.beginPath();g.ellipse(x,z,w,d,a,0,tau);g.fillStyle=c;g.fill()
 };
 g.fillStyle='#8bd751';g.fillRect(-86,-86,172,172);
 const patches=[[-45,5,'#60bb39'],[-36,-31,'#48b88a'],[-7,-48,'#cee645'],[39,-28,'#e7d887'],[38,17,'#8dde93'],[11,48,'#d3d65c'],[-34,37,'#48b572']];
 for(const [x,z,c] of patches){
  const wash=g.createRadialGradient(x,z,5,x,z,25);wash.addColorStop(0,c);wash.addColorStop(1,c+'00');
  mark(x,z,25,25,wash)
 }
 for(let i=0;i<9400;i++){
  const x=144*rand()-72,z=144*rand()-72;
  mark(x,z,.49+rand()*2.1,.21+rand()*1.01,choose(['#ffd56c24','#f3ff7521','#31a73523','#2a966b22','#377c5f14']),rand()*PI)
 }
 for(let i=0;i<28000;i++)mark(142*rand()-71,142*rand()-71,.04+.24*rand(),.03+.1*rand(),i%2?'#ffffb847':'#49742e28',rand()*PI);
 const course=new Path2D();
 for(const line of paths){
  course.moveTo(...line[0]);for(const p of line.slice(1))course.lineTo(...p)
 }
 g.lineJoin=g.lineCap='round';
 for(const [width,c] of [[2.28,'#4d963930'],[2.09,'#94b745'],[1.93,'#ffe47a'],[1.73,'#e7bd65'],[1.47,'#fbd788']]){
  g.lineWidth=width;g.strokeStyle=c;g.stroke(course)
 }
 g.lineWidth=3.65;
 // Keep fruit indices identical across engines even if their stroke tests differ.
 const trailBins=new Map(),bin=(x,z)=>Math.floor(x/4)+Math.floor(z/4)*100;
 for(const line of paths)for(const [x,z] of line){
  const here=bin(x,z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const key=here+i+100*j;
   if(!trailBins.has(key))trailBins.set(key,[]);
   trailBins.get(key).push([x,z])
  }
 }
 const onTrail=(x,z)=>trailBins.get(bin(x,z))?.some(([a,b])=>(a-x)**2+(b-z)**2<3.61);
 const shade=(x,z,r)=>{
  mark(x+.4*r,z+.1*r,r*1.15,r*.74,'#07534232');mark(x,z,.78*r,.58*r,'#184e3f41')
 };
 const time={value:0},waters=[];
 for(const w of lakes){
  let pos=[w.x,.034+w.y,w.z],uv=[0,0],idx=[];g.beginPath();
  for(let i=0;i<=80;i++){
   const a=i*tau/80,x=w.x+cos(a)*w.rx*shore(a),z=w.z+sin(a)*w.rz*shore(a);
   pos.push(x,.034+w.y,z);uv.push(1,i/80);g.lineTo(x,z);
   if(i)idx.push(0,i,i+1)
  }
  for(const [size,c] of [[1.4,'#64b485'],[1,'#e8bd6b'],[.73,'#ffeba7']]){
   g.lineWidth=size;g.strokeStyle=c;g.stroke()
  }
  waters.push(surface(scene,pos,uv,idx,time,`void main(){
   float f=sin(4.*p.x+time*1.7+sin(p.z*7.))+cos(7.*p.z-time+sin(p.x*3.));
   float r=v.x+f*.008;
   vec3 c=mix(vec3(.04,.54,.84),vec3(.09,.86,.84),smoothstep(0.,.97,r));
   c+=.018*f+.17*smoothstep(1.52,1.98,f);
   gl_FragColor=vec4(mix(c,vec3(.88,1.,.91),smoothstep(.95,.99,r)),1.);
  }`));
 }
 g.lineWidth=3.65;
 const fixed=[],spinner=[];
 function landmark(m,x,z,r,h,rotation=0,solid=r){
  const y=ground(x,z),mesh=m.finish(scene,x,y,z,rotation);
  fixed.push({x,z,r,h:y+h,mesh});shade(x,z,r);
  if(solid)obstacles.push({x,z,r:solid});
  return mesh
 }
 // The four sails turn high above the north road.
 {
  const m=new Paint(),wood=0x8d3d25,cream=0xffedbf;
  m.post(cream,0,2.72,0,1.42,6.8,2.17,16);
  m.post(wood,0,.45,0,2.13,.3,2.15,16);
  m.post(0xe9502e,0,6.97,0,.1,2.18,2.05,16);
  m.post(wood,0,5.92,0,2.05,.26,1.9,16);
  m.ball(0xffd440,0,8,0,.27);
  for(let k=0;k<8;k++){
   const a=k*PI/4;
   m.block(wood,0+sin(a)*1.89,1.71,cos(a)*1.89,1.12,1.72,.34,0,a);
   m.block(k?0x4cabb6:0x2f9e87,sin(a)*2.061,1.71,cos(a)*2.061,.9,1.54,.13,0,a);
   m.block(cream,sin(a)*2.14,1.71,cos(a)*2.14,.1,1.51,.1,0,a)
  }
  const tower=landmark(m,-10.7,-49.1,2.14,8,.16,2.12);
  const sail=new Paint();
  for(let k=0;k<4;k++){
   const a=k*PI/2;
   sail.block(wood,2.34*cos(a),2.34*sin(a),0,4.7,.17,.15,0,0,a);
   sail.block(0xffd655,3*cos(a)-.46*sin(a),3*sin(a)+.46*cos(a),0,3.3,.93,.13,0,0,a);
   for(let j=0;j<4;j++)sail.block(cream,(1.7+j*.78)*cos(a)-.48*sin(a),(1.7+j*.78)*sin(a)+.48*cos(a),.079,.69,.8,.08,0,0,a)
  }
  sail.ball(wood,0,0,0,.49);sail.ball(0xffca27,0,0,.33,.31);
  spinner.push(sail.finish(tower,0,5.66,2.12));
 }
 // An open red timber arch among flowering cherries.
 {
  const m=new Paint();
  for(const s of [-1,1]){
   m.post(0xe34231,s*2,2,0,.24,5.1,.29);
   m.post(0x6e443a,s*2,.08,0,.36,1.1,.42);
   m.post(0xffbb25,s*2,3.2,0,.33,.27,.33);
   m.ball(0xff8140,s*2.87,3.32,0,.31,.43,.31);
   m.post(0x813427,s*2.87,3.76,0,.12,.52);
   obstacles.push({x:39+s*2,z:-28,r:.37})
  }
  m.block(0xc6392c,0,3.63,0,5.4,.32,.35);
  m.block(0x92342d,0,4.47,0,6.8,.5,.54);
  m.block(0x273d59,0,4.8,0,7.2,.23,.94);
  m.ball(0xffc83e,0,4.15,.34,.48,.48,.12);
  landmark(m,39,-28,3,5,0,0)
 }
 // Picnic balloon tethered beside the south trail.
 {
  const m=new Paint();
  m.post(0xa56a3b,0,.48,0,1.08,1.48,.78,9);
  m.post(0x633623,0,1.18,0,1.13,.18,1.13,9);
  for(let i=0;i<6;i++){
   const a=i*tau/6;
   m.beam(0x784d37,[cos(a),1,sin(a)],[1.55*cos(a),4.97,1.55*sin(a)],.043);
  }
  for(let i=0;i<12;i++){
   const a=i*tau/12;
   m.add(globe,[0xfe5961,0xffe195,0x33c0cf,0xffe195][i%4],sin(a)*1.52,6.23,cos(a)*1.52,1,3.34,1.44,0,a);
  }
  m.post(0xffad21,0,3.16,0,1.73,.41,1.43,16);
  m.ball(0xfb6843,0,9.07,0,1.85,.55,1.85);
  landmark(m,14.8,46.5,2.83,9.7,0,1.08)
 }
 for(let j=0;j<11;j++){
  if([0,3,6,9].includes(j))continue;
  const a=j*tau/11,x=-34+5*cos(a),z=37+5*sin(a),size=.53+rand()*.8;
  const m=new Paint();
  m.post(0xffe6b9,0,.68*size,0,.46*size,2.1*size,.72*size);
  m.ball(0xfff5d2,0,1.74*size,0,1.56*size,.38*size,1.56*size);
  m.ball(j%3?0xf94e42:0xfba234,0,2.11*size,0,1.65*size,.81*size,1.65*size);
  for(let k=0;k<7;k++)m.ball(0xfffadd,1.32*cos(k*.9)*size,size*2.54,1.32*sin(k*.9)*size,.23*size,.19*size,.22*size);
  landmark(m,x,z,1.49*size,3*size,0,.69*size)
 }
 // Use one instance buffer per tree variety and pack only nearby visible trees.
 const grove=[];
 function plant(x,z,k){
  if(hypot(x,z)<16||hypot(x,z)>62.2||onTrail(x,z)||lakes.some(w=>lagoon(x,z,w)<1.17)||
   obstacles.some(o=>hypot(x-o.x,z-o.z)<o.r+2.86)||landmarks.some(o=>hypot(x-o.x,z-o.z)<2.2))return;
  const y=ground(x,z),size=.81+rand()*.47;
  trees.push({x,z});obstacles.push({x,z,r:.5*size});
  shade(x,z,size*1.78);
  grove.push({x,z,y,k,size,m:new T.Matrix4().makeRotationY(rand()*tau).scale(new T.Vector3(size,size,size)).setPosition(x,y,z)})
 }
 for(let ix=0;ix<6;ix++)for(let iz=0;iz<6;iz++)plant(-55+ix*4.15,-7+4.37*iz,ix%2);
 for(let j=0;j<36;j++){
  let a=j*2.4,r=4.3+j*.31;plant(39+r*cos(a),-28+r*sin(a),2)
 }
 for(let i=0;i<47;i++){
  let a=tau*rand(),r=22+rand()*39,x=r*cos(a),z=r*sin(a);
  for(let j=0;j<5&&trees.length<175;j++)plant(x+rand()*10-5,z+rand()*10-5,i%2)
 }
 const varieties=[0xff332d,0xff9914,0xee3683].map((c,k)=>{
  const m=new Paint(),pink=k===2;
  m.post(0x975929,0,.79,0,.23,2.63,.43,8);
  for(let i=0;i<6;i++){
   const a=i*tau/6,x=cos(a),z=sin(a);
   m.beam(0x975929,[0,1.12,0],[x,2.38,z],.145,.1,5);
   foliage(m,x*.84,2.56+.14*cos(3*a),z*.84,1.12,.95,1.1,pink?i%2?0xf99db8:0xffcae3:i%2?0x55bb38:0x379450,bean);
   m.add(bean,c,x*1.77,2.15+.28*sin(i*7),z*1.77,.236,.236,.236);
   m.add(bean,c,x*1.4,3.28,z*1.4,.23,.23,.23);
  }
  foliage(m,0,3.38,0,1.63,1.32,1.62,pink?0xffc9e1:k===1?0x9ed639:0x78d632);
  const src=m.finish(scene);scene.remove(src);
  const mesh=new T.InstancedMesh(src.geometry,src.material,grove.length);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh
 });
 // Chunk distant hedges separately from the fine blades and petals.
 const chunks=[];
 for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
  const x=i*15+7.5,z=j*15+7.5;
  if(hypot(x,z)>78)continue;
  const m=new Paint(),hedge=new Paint();
  for(let k=0;k<85;k++){
   const u=x+rand()*15-7.5,v=z+rand()*15-7.5,r=hypot(u,v);
   if(r<13)continue;
   const y=ground(u,v);
   if(r>64.75){
    if(k%3===0)hedge.add(stone,choose([0x27875b,0x32a56a,0x74bc46]),u,y-.28,v,1.6+rand(),1.8+rand()*4,2.17);
    continue
   }
   if(onTrail(u,v))continue;
   if(wet(u,v)){
    if(k%4===0)m.post(0x47b84e,u,y+.074,v,.27,.022,.27,8);
    continue
   }
   const field=sin(u*.38)+cos(v*.57)+sin((u+v)*.33);
   if(k%13===0&&field>.16){
    hedge.add(stone,field>1?0x359554:0x988871,u,y+.07,v,.84,.55,.74);
    hedge.add(stone,0x72c136,u+.41,y+.044,v+.44,.54,.42,.63);
    shade(u,v,.81)
   }
   const c=v<-18&&u<0?0xa58afa:u>18&&v<0?0xff91b9:v>22?0xffb92d:choose([0xffffff,0xff6267,0xffaf2e,0xfff5a3]);
   for(let q=0;q<5;q++){
    const a=q*2.42,dx=u+.38*cos(a),dz=v+.38*sin(a),h=ground(dx,dz),high=h+.085+rand()*.22;
    m.tri(q%2?0x3f9f43:0x68bc20,[dx-.054,h-.03,dz],[dx+.054,h-.03,dz],[dx+.13*cos(a),high,dz+.15*sin(a)]);
    if(field>.42&&q%2===0){
     m.add(tiny,c,dx+.13*cos(a),high,dz+.15*sin(a),.105,.069,.105);
     m.tri(0xffea51,[dx+.13*cos(a)-.05,high+.043,dz+.15*sin(a)],[dx+.13*cos(a)+.05,high+.043,dz+.15*sin(a)],[dx+.13*cos(a),high+.105,dz+.15*sin(a)])
    }
   }
  }
  if(m.idx.length)chunks.push({x,z,mesh:m.finish(scene),distance:24});
  if(hedge.idx.length)chunks.push({x,z,mesh:hedge.finish(scene),distance:59})
 }
 // Mottled grass and sunken shadows lie on the same surface as the players.
 const map=new T.CanvasTexture(field);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const geo=new T.PlaneGeometry(1536/9,1536/9,216,216);geo.rotateX(-PI/2);
 const pos=geo.attributes.position;
 for(let i=0;i<pos.count;i++)pos.setY(i,ground(pos.getX(i),pos.getZ(i))-.009);
 geo.computeVertexNormals();
 // Split only the index buffer, keeping the same normal and UV data across seams.
 const fieldMaterial=new T.MeshLambertMaterial({map});
 for(let column=0;column<6;column++)for(let row=0;row<6;row++){
  const part=new T.BufferGeometry(),idx=[];
  for(const [name,attr] of Object.entries(geo.attributes))part.setAttribute(name,attr);
  for(let k=0;k<36;k++){
   const start=((row*36+k)*216+column*36)*6;
   idx.push(...geo.index.array.subarray(start,start+216))
  }
  const x=(column-2.5)*1536/54,z=(row-2.5)*1536/54;
  part.setIndex(idx);
  part.boundingSphere=new T.Sphere(new T.Vector3(x,5,z),22.5);
  const mesh=new T.Mesh(part,fieldMaterial);
  scene.add(mesh);chunks.push({x,z,mesh,distance:78});
 }
 function update(t,eye,blocks){
  time.value=t;spinner[0].rotation.z=-t*.64;
  for(const {x,z,mesh,distance} of chunks)mesh.visible=(eye.x-x)**2+(eye.z-z)**2<distance*distance;
  for(const {x,z,r,h,mesh} of fixed)mesh.visible=!blocks(x,z,r,h)&&hypot(eye.x-x,eye.z-z)<54;
  for(let i=0;i<waters.length;i++)waters[i].visible=hypot(lakes[i].x-eye.x,lakes[i].z-eye.z)<43;
  for(const m of varieties)m.count=0;
  for(const {x,z,y,k,size,m} of grove)if((x-eye.x)**2+(z-eye.z)**2<45*45&&!blocks(x,z,1.92*size,y+4.78*size)){
   const group=varieties[k];group.setMatrixAt(group.count++,m)
  }
  for(const m of varieties)m.instanceMatrix.needsUpdate=true
 }
 return {landmarks,paths,ground,pond:wet,pools,update}
}
