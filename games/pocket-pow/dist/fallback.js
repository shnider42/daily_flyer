// Canvas fallback. The rider uses the very same skeleton as the WebGL renderer.
// Its small software depth buffer stays independent of screen resolution.
import {makeRider,placeRider} from './rider.js';
import {makeTrafficGeometry,trafficPose} from './resort.js';
import {clamp, rng, damp} from './run.js';
const {max,min,abs,sin,cos,floor,ceil,PI}=Math;
const TAU=PI*2;
function surface(w,h){
 const canvas=document.createElement('canvas');
 canvas.width=w; canvas.height=h;
 return canvas;
}
function fill(c,color,vertices){
 c.fillStyle=color;c.beginPath();c.moveTo(vertices[0],vertices[1]);
 for(let i=2;i<vertices.length;i+=2)c.lineTo(vertices[i],vertices[i+1]);
 c.closePath();c.fill();
}
function disc(c,x,y,rx,ry,color){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();
}
function line(c,color,width,x1,y1,x2,y2){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
}
class Raster{
 constructor(attrs,w,h){
  this.src=attrs.position.array;this.norm=attrs.normal.array;
  this.joints=attrs.skinIndex?.array;this.xy=new Float32Array(this.src.length);
  this.colors=new Float32Array(this.src.length);
  for(let i=0;i<this.colors.length;i++)this.colors[i]=255*Math.pow(attrs.color.array[i],.4545);
  this.W=w;this.H=h;
  this.canvas=surface(w,h);
  this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});
  this.buf=this.ctx.createImageData(w,h);
  this.z=new Float32Array(w*h);
 }
 render(bones,ghost=false){
  const {W,H,colors,xy,z,buf,src,norm,joints}=this;
  const rgba=buf.data;
  z.fill(Infinity);rgba.fill(0);
  for(let i=0,j=0;i<src.length;i+=9,j+=12){
   const x=xy[i],y=xy[i+1],d=xy[i+2],x2=xy[i+3],y2=xy[i+4],x3=xy[i+6],y3=xy[i+7];
   const dx=x2-x,dy=y2-y,ax=x3-x,ay=y3-y;
   const A=dy*ax-dx*ay;
   if((joints?A:abs(A))<.008||min(d,xy[i+5],xy[i+8])<.18)continue;
   const x0=max(0,ceil(min(x,x2,x3))),x1=min(W-1,floor(max(x,x2,x3)));
   const y0=max(0,ceil(min(y,y2,y3))),y1=min(H-1,floor(max(y,y2,y3)));
   if(x0>x1||y0>y1)continue;
   const m=joints?bones[joints[j]].matrixWorld.elements:bones;
   const nx=norm[i],ny=norm[i+1],nz=norm[i+2];
   const sun=.57*(m[0]*nx+m[4]*ny+m[8]*nz)+.77*(m[1]*nx+m[5]*ny+m[9]*nz)+.22*(m[2]*nx+m[6]*ny+m[10]*nz);
   const light=.79+max(0,sun)*.35+sun*.11;
   const R=ghost?82:colors[i]*light;
   const G=ghost?184*light:colors[i+1]*(light+.024);
   const B=ghost?255:colors[i+2]*(light+.086);
   const dz=(xy[i+5]-d)/A,az=(xy[i+8]-d)/A;
   for(let row=y0;row<=y1;row++){
    let v=ax*(row-y)-ay*(x0-x),u=dy*(x0-x)-dx*(row-y);
    for(let col=x0,k=W*row+x0;col<=x1;col++,k++,v-=ay,u+=dy){
     if(A>0?(u<0||v<0||u+v>A):(u>0||v>0||u+v<A))continue;
     const depth=d+v*dz+u*az;
     if(depth>=z[k])continue;
     z[k]=depth;
     const off=k*4;rgba[off]=R;rgba[off+1]=G;rgba[off+2]=B;rgba[off+3]=255;
    }
   }
  }
  this.ctx.putImageData(buf,0,0);
 }
}
class RiderBuffer extends Raster{
 constructor(board){
  const rider=makeRider(board),mesh=rider.root.children[0].children[0];
  super(mesh.geometry.attributes,336,376);
  this.rider=rider;this.mesh=mesh;
 }
 draw(scene,p,g,ghost=false){
  const {cx,cy,cs,F,C,S,ox,oy,c,cour}=scene;
  const {W,H,xy,src,joints,mesh,rider}=this;
  const height=cour.y(p.x,p.s)+(p.crash?0:(p.air||0)+(p.lift||0));
  const ramp=p.lift?cour.ramps.find(o=>o.s>=p.s&&o.s-p.s<o.len&&abs(o.x-p.x)<o.w):null;
  const grade=ghost?cour.gradeAt(p.s):cour.y(p.x,p.s-.5)-cour.y(p.x,p.s+.5);
  const pitch=-Math.atan(grade)+(ramp?ramp.h/ramp.len:0)+min(1,p.air||0)*(p.vy||0)*.019;
  rider.root.position.set(p.x-cx,height+.041-cy,cs-p.s);
  placeRider(rider.root,p,pitch);
  rider.pose(p);
  rider.root.updateMatrixWorld(true);
  const bones=mesh.skeleton.bones;
  let scale=min(1.4,93/g.k),left=g.x-W*.5/scale,top=g.y-H*.68/scale;
  // Keep all visible equipment in the raster after it detaches. Clip its
  // bounds to the viewport so an escaped ski never shrinks the entire model.
  let x0=g.x,y0=g.y,x1=g.x,y1=g.y;
  for(let i=0,j=0;i<src.length;i+=3,j+=4){
   const m=bones[joints[j]].matrixWorld.elements;
   const a=src[i],b=src[i+1],d=src[i+2];
   const X=m[0]*a+m[4]*b+m[8]*d+m[12];
   const Y=m[1]*a+m[5]*b+m[9]*d+m[13];
   const Z=m[2]*a+m[6]*b+m[10]*d+m[14];
   const D=-C*Z-S*Y;
   const x=ox+X*F/max(.18,D),y=oy-(Y*C-Z*S)*F/max(.18,D);
   xy[i]=x;xy[i+1]=y;xy[i+2]=D;
   if((p.crash||p.air)&&D>.18){
    x0=min(x0,x);y0=min(y0,y);x1=max(x1,x);y1=max(y1,y);
   }
  }
  if(p.crash||p.air){
   x0=max(0,x0);x1=min(scene.W,x1);y0=max(0,y0);y1=min(scene.H,y1);
   if(x1<=x0||y1<=y0)return;
   scale=min(scale,(W-4)/(x1-x0),(H-4)/(y1-y0));
   left=.5*(x0+x1-W/scale);top=.5*(y0+y1-H/scale);
  }
  for(let i=0;i<src.length;i+=3){xy[i]=(xy[i]-left)*scale;xy[i+1]=(xy[i+1]-top)*scale}
  this.render(bones,ghost);
  if(ghost)c.globalAlpha=.46;
  c.drawImage(this.canvas,left,top,W/scale,H/scale);
  c.globalAlpha=1;
 }
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.skeleton.dispose()}
}
// Rasterize the shared traffic meshes lazily. A cache of 32 directions per
// vehicle avoids paying for thousands of triangles each frame on the CPU.
class TrafficViews extends Raster{
 constructor(type){
  const geo=makeTrafficGeometry(type);
  const width=type==='ride'||type==='chopper'||type==='rotor'?272:176;
  super(geo.attributes,width,width);
  geo.dispose();
  this.frames=[];
  this.size=({snowcat:6.18,patrol:4,ride:4,heli:11,chopper:11,rotor:7.5,rival:3.4,
   barricade:4,crate:2.5,ball:4.3})[type]||3.36;
 }
 // Use the true three-dimensional transform near the camera. This prevents
 // the rotor from turning into a fixed ellipse and keeps the wheels and skids
 // attached to the slope while the rider is piloting a vehicle.
 moving(scene,matrix){
  const {src,xy,W,H}=this,m=matrix.elements;
  const {ox,oy,cx,cy,cs,S,C,F,c}=scene;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<src.length;i+=3){
   const a=src[i],b=src[i+1],d=src[i+2];
   const X=m[0]*a+m[4]*b+m[8]*d+m[12]-cx;
   const Y=m[1]*a+m[5]*b+m[9]*d+m[13]-cy;
   const Z=m[2]*a+m[6]*b+m[10]*d+m[14]+cs;
   const D=-C*Z-S*Y,k=F/max(.18,D);
   const x=ox+X*k,y=oy-(Y*C-Z*S)*k;
   xy[i]=x;xy[i+1]=y;xy[i+2]=D;
   if(D>.18){x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)}
  }
  if(x0>=scene.W||y0>=scene.H||x1<=0||y1<=0)return;
  const scale=min(1.35,(W-3)/(x1-x0),(H-3)/(y1-y0));
  const left=(x0+x1-W/scale)*.5,top=(y0+y1-H/scale)*.5;
  for(let i=0;i<src.length;i+=3){
   xy[i]=(xy[i]-left)*scale;xy[i+1]=(xy[i+1]-top)*scale;
  }
  this.render(m);
  c.drawImage(this.canvas,left,top,W/scale,H/scale);
 }
 frame(yaw){
  const key=(Math.round(yaw*32/TAU)%32+32)%32;
  if(this.frames[key])return this.frames[key];
  const {src,xy,W,H}=this,a=TAU*key/32,u=cos(a),v=sin(a),k=W/this.size;
  for(let i=0;i<src.length;i+=3){
   const x=src[i],y=src[i+1],z=src[i+2];
   const depth=x*v+z*u;
   xy[i]=W*.5+(x*u-z*v)*k;
   xy[i+1]=H*.74-(y*.985-depth*.173)*k;
   xy[i+2]=10-depth*.985-y*.173;
  }
  this.render([u,0,v,0,0,1,0,0,-v,0,u]);
  const tile=surface(W,H);tile.getContext('2d').drawImage(this.canvas,0,0);
  return this.frames[key]=tile;
 }
}
const themes=[
 {piste:'#eefaff',far:'#bdddf3',edge:'#b2d6ef',powder:'#d0e7f7',shine:'#ffffff',dub:'#acd0e9',dark:'#09365b',fir:'#19577a',blue:'#5792b9',snow:'#eaf7ff',shadow:'#437ab0',fog:'#c3e2f6'},
 {piste:'#ffebdd',far:'#f4c5b7',edge:'#b4accf',powder:'#d8c8df',shine:'#fffcf0',dub:'#b8b2d0',dark:'#20234c',fir:'#49416b',blue:'#958bae',snow:'#ffdfc4',shadow:'#654e96',fog:'#f7cfbf'},
 {piste:'#a7cbed',far:'#5776ad',edge:'#6284bd',powder:'#779aca',shine:'#cfedff',dub:'#769bd2',dark:'#07173c',fir:'#0b2c55',blue:'#2e5687',snow:'#98c9eb',shadow:'#142e62',fog:'#6082b0'}
];
function pine(t,seed){
 const tree=surface(196,412),c=tree.getContext('2d'),random=rng(seed);
 c.translate(98,2);
 fill(c,'#312e46',[-8,407,-4,196,4,196,8,407]);
 fill(c,'#685661',[1,406,1,254,4,245,8,406]);
 const n=6+floor(random()*2),ratio=.79+.18*random();
 for(let i=n-1;i>=0;i--){
  const y=i*265/n,w=(29+i*64/n+random()*8)*ratio,h=108+i*60/n;
  const tip=(random()-.5)*6;
  c.save();c.translate(tip,y);
  const a=i===0?0:-16;
  fill(c,t.dark,[0,a,-w*.74,h*.74,-w,h*.93,-w*.57,h*.88,-w*.68,h*.99,-w*.27,h*.94,-w*.31,h*1.05,w*.05,h*.98,w*.2,h*1.02,w*.32,h*.87,w*.65,h*.98,w*.57,h*.82,w,h*.91,w*.68,h*.65]);
  fill(c,t.fir,[0,a, w*.07,h*.63,w*.22,h*.88,w*.44,h*.7,w*.8,h*.88,w*.61,h*.62,w*.9,h*.78]);
  fill(c,t.blue,[0,a,-.47*w,h*.42,-.65*w,h*.66,-.91*w,h*.78,-.51*w,h*.72,-.35*w,h*.79,-.19*w,h*.73,.06*w,h*.88,.37*w,h*.69,.64*w,h*.76,.83*w,h*.7,.61*w,h*.58]);
  fill(c,t.snow,[0,a,-.26*w,h*.34,-.54*w,h*.49,-.58*w,h*.6,-.25*w,h*.53,-.36*w,h*.64,0,h*.52,.29*w,h*.72,.42*w,h*.61,.77*w,h*.7,.48*w,h*.45]);
  fill(c,t.shine,[0,a,.03*w,h*.32,.29*w,h*.42,.42*w,h*.54,.54*w,h*.52,.22*w,h*.24]);
  c.restore();
 }
 // Build a little mip chain once. The majority of trees occupy < 80 pixels.
 const chain=[tree];
 for(let i=0;i<4;i++){
  const previous=chain[i],canvas=surface(previous.width>>1,previous.height>>1);
  canvas.getContext('2d').drawImage(previous,0,0,canvas.width,canvas.height);
  chain.push(canvas);
 }
 return chain;
}
function boulder(t){
 const img=surface(210,130),c=img.getContext('2d');
 fill(c,t.dark,[5,113,18,66,81,13,137,17,192,63,207,109,154,123,44,119]);
 fill(c,t.fir,[5,113,18,66,81,13,120,47,66,67,45,119]);
 fill(c,t.blue,[115,102,120,62,137,17,192,63,207,109,155,112]);
 fill(c,t.edge,[5,110,14,65,64,14,80,9,133,12,182,48,203,92,144,64,105,73,86,62,36,96,30,86]);
 fill(c,t.snow,[13,77,36,36,73,7,131,9,181,40,202,74,174,62,111,51,66,59,40,46]);
 fill(c,t.shine,[52,24,72,8,132,7,182,39,114,30]);
 return img;
}
// Build a chalet and two chair silhouettes once per run. Every instance
// reuses the same atlas pieces with an independently projected world position.
function chalet(t){
 const img=surface(336,240),c=img.getContext('2d');
 const timber='#462638',wood='#8b4833',light='#ffe393';
 function rect(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
 fill(c,'#434e67',[34,110,257,110,314,86,314,205,257,235,34,235]);
 rect('#66758a',34,134,223,101);
 fill(c,wood,[34,189,34,103,146,30,257,103,257,189]);
 fill(c,'#542a31',[257,189,257,103,314,72,314,160]);
 for(let j=0;j<9;j++)rect('#643030',34,109+j*9,223,2);
 for(const x of [34,247])rect(timber,x,102,10,133);
 for(const x of [64,107,149,191,233]){
  rect(timber,x-16,113,30,51);
  rect(x===149?'#ff9846':light,x-13,116,24,45);
  rect('#c86837',x-13,116,24,7);
  rect(timber,x-3,115,4,49);rect(timber,x-14,134,28,4);rect(t.snow,x-17,163,31,4);
 }
 for(let i=0;i<3;i++){
  const x=265+i*16,y=118-i*8;
  fill(c,light,[x,y,x+11,y-5,x+11,y+27,x,y+32]);
 }
 rect(timber,19,175,248,10);rect(timber,19,150,248,5);
 for(let x=23;x<267;x+=13)rect(timber,x,154,4,22);
 rect(t.snow,17,147,250,5);
 rect(timber,34,99,220,7);rect(timber,141,38,9,63);
 fill(c,timber,[136,77,146,64,156,77,146,91]);
 fill(c,light,[131,77,146,62,161,77,146,92]);
 rect(wood,144,60,4,34);rect(wood,130,75,32,4);
 rect(timber,122,188,49,46);rect('#c57342',127,191,39,42);
 for(const x of [57,200]){rect(timber,x,193,34,29);rect(light,x+4,196,26,21);rect(timber,x+15,195,3,22)}
 fill(c,t.blue,[11,104,147,11,202,0,333,80,274,112,146,38,10,124]);
 fill(c,timber,[7,107,146,21,277,99,332,74,330,88,276,118,146,39,12,124]);
 fill(c,t.snow,[4,100,145,17,205,4,334,70,332,80,276,106,146,28,7,113]);
 fill(c,t.shine,[146,17,205,4,334,70,275,96]);
 fill(c,'#693833',[234,59,234,16,254,16,254,70]);
 rect(timber,230,13,28,7);rect(t.snow,229,8,30,6);
 fill(c,t.snow,[0,235,42,227,133,234,214,225,279,228,329,211,291,237,15,240]);
 return img;
}
function chair(occupied){
 const img=surface(192,216),c=img.getContext('2d');
 const dark='#0b2240',steel='#53667b',pale='#d1efff';
 const rect=(col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
 rect(steel,82,0,28,14);rect(dark,92,6,8,62);
 line(c,dark,7,95,42,20,78);line(c,dark,7,96,42,162,78);
 rect(dark,15,75,152,7);rect(steel,15,81,6,85);rect(steel,161,81,6,85);
 rect(dark,16,112,150,48);rect(occupied?'#ea4625':'#ffbe25',21,116,140,25);
 rect(dark,14,155,155,13);
 if(occupied){
  for(let i=0;i<3;i++){
   const x=48+i*44;
   rect(['#ffbc16','#ed441e','#139aae'][i],x-17,117,33,31);
   disc(c,x,106,12,13,dark);
   rect('#ffb334',x-11,105,18,5);
   for(const off of [-8,7]){
    rect(dark,x+off-6,149,11,41);
    line(c,dark,4,x+off-21,194,x+off+23,185);
    line(c,'#f66324',3,x+off-21,193,x+off-30,190);
   }
  }
 }
 rect(pale,14,141,155,4);
 return img;
}
export class Fallback{
 constructor(canvas,sky){
  this.canvas=canvas;this.sky=sky;this.c=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
  this.vehicles={};
  this.setQuality('auto');
 }
 setQuality(name){
  const quality=name==='high'||name==='low'?name:'auto';
  if(this.quality===quality)return;
  this.quality=quality;
  this.budget={high:1800000,low:410000,auto:1100000}[this.quality];
  this.resize();
 }
 stats(){
  return {backend:'Canvas 2D',width:this.W,height:this.H,quality:this.quality,scale:this.W/(this.canvas.clientWidth||innerWidth)};
 }
 resize(){
  const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;
  const ratio=min(1.7,globalThis.devicePixelRatio||1,Math.sqrt(this.budget/(w*h)));
  this.W=max(1,Math.round(w*ratio));this.H=max(1,Math.round(h*ratio));
  if(this.canvas.width!==this.W)this.canvas.width=this.W;
  if(this.canvas.height!==this.H)this.canvas.height=this.H;
  this.frameCount=0;this.elapsed=0;this.stable=0;
 }
 // Sample only foreground frame intervals supplied by the game. The renderer
 // never changes input sensitivity, simulation dt, or the CSS layout.
 sample(interval){
  if(this.quality!=='auto'||!(interval>0&&interval<.16))return;
  this.elapsed+=interval;this.frameCount++;
  if(this.elapsed<1.35)return;
  const mean=this.elapsed/this.frameCount;
  this.elapsed=0;this.frameCount=0;
  if(mean>.022&&this.budget>370000){
   this.budget=max(370000,floor(min(this.W*this.H,this.budget)*(mean>.03?.67:.81)));
   this.resize();
  }else if(mean<.0177&&this.budget<1500000&&this.W*this.H>=this.budget*.99){
   if(++this.stable>=4){this.budget=min(1500000,floor(this.budget*1.12));this.resize()}
  }else this.stable=0;
 }
 setCourse(c,board){
  this.cour=c;this.board=board;this.theme=themes[c.index];this.resetCamera();
  this.movers=[];this.vehiclePose=trafficPose(c);
  this.rider?.dispose();this.rider=new RiderBuffer(board);
  this.pines=Array.from({length:5},(_,i)=>pine(this.theme,4356+i*10278));
  this.rock=boulder(this.theme);
  this.lodge=chalet(this.theme);this.chairs=[chair(false),chair(true)];
  this.lifts=[18,c.length*.35,c.length*.653].map(first=>{
   const second=first+51,ax=c.center(first)+c.width+7,bx=c.center(second)-c.width-7;
   const length=Math.hypot(bx-ax,51);
   return {first,ax,dx:bx-ax,length,base:c.height(first)+17.85};
  });
  const lodges=c.structures.filter(o=>o.type==='lodge');
  const jumps=c.ramps.map(o=>({...o,type:'ramp'}));
  const gates=c.gates.map((o,index)=>({...o,index,type:'gate'}));
  this.scenery=[...new Set([...c.trees,...c.hazards]),...lodges,...jumps,...gates,
    {type:'finish',s:c.length}].sort((a,b)=>b.s-a.s);
 }
 resetCamera(){
  this.flight=this.machine=0;this.turn=0;this.trail=[];this.follow=0;this.wide=0;this.impact=0;this.boost=0;
 }
 point(x,s,e=0){
  const Y=this.cour.y(x,s)-this.cy+e,D=s-this.cs;
  const k=this.F/max(.1,D*this.C-Y*this.S);
  return {x:this.ox+(x-this.cx)*k,y:this.oy-(Y*this.C+D*this.S)*k,k};
 }
 // Same perspective as point(), in the requested overlay buffer. Front-facing
 // positions remain projectable beyond the viewport for cones and trails.
 project(x,s,h=0,W=innerWidth,H=innerHeight){
  const Y=this.cour.y(x,s)-this.cy+h,D=s-this.cs;
  const depth=D*this.C-Y*this.S;
  if(depth<=.15)return null;
  const k=this.F/depth;
  return {x:(this.ox+(x-this.cx)*k)*W/this.W,
   y:(this.oy-(Y*this.C+D*this.S)*k)*H/this.H,k:k*H/this.H};
 }
 strip(a,b,half,col){
  fill(this.c,col,[a.x-a.k*half,a.y,a.x+a.k*half,a.y,b.x+b.k*half,b.y,b.x-b.k*half,b.y]);
 }
 snowfield(){
  const {W,H,c,cour:t,theme:m,cs}=this;
  const horizon=this.oy+(t.grade*this.C-this.S)*this.F/(this.C+t.grade*this.S);
  const haze=H*.056;
  const grad=c.createLinearGradient(0,horizon-haze,0,H);
  grad.addColorStop(0,m.fog+'00');grad.addColorStop(.11,m.fog);
  grad.addColorStop(.35,m.powder);grad.addColorStop(1,m.edge);
  c.fillStyle=grad;c.fillRect(0,horizon-haze,W,H);
  const ground=c.createLinearGradient(0,horizon-3,0,H);
  ground.addColorStop(0,m.fog);ground.addColorStop(.2,m.far);ground.addColorStop(.59,m.piste);ground.addColorStop(1,m.piste);
  const sections=[];
  for(let s=floor(cs/2)*2+2;s<cs+210;){
   const center=t.center(s),p=this.point(center,s);
   sections.push({s,center,x:p.x,y:p.y,k:p.k});
   s+=s-cs<24?2:s-cs<80?4:8;
  }
  // Rim and edge paint are continuous paths. Keeping each strip in a single
  // batch avoids per-segment Canvas state changes at high output resolutions.
  const ribbon=(side,a,b,tone,opacity)=>{
   c.globalAlpha=opacity;c.fillStyle=tone;c.beginPath();
   for(const p of sections)c.lineTo(p.x+p.k*a*side,p.y);
   for(let i=sections.length-1;i>=0;i--){const p=sections[i];c.lineTo(p.x+p.k*b*side,p.y)}
   c.closePath();c.fill();
  };
  ribbon(1,-t.width,t.width,ground,1);
  for(const side of [-1,1]){
   ribbon(side,t.width,t.width+1.34,m.edge,.6);
   ribbon(side,t.width-.51,t.width,m.shine,.51);
   c.globalAlpha=.71;c.fillStyle='#388dcc';c.beginPath();
   for(let s=floor(cs/12)*12;s<cs+120;s+=12){
    const u=max(s,cs+1),v=s+8;
    if(u>=v)continue;
    const a=this.point(t.center(u)+side*t.width,u),b=this.point(t.center(v)+side*t.width,v);
    c.moveTo(a.x,a.y);c.lineTo(a.x-side*a.k*.14,a.y);
    c.lineTo(b.x-side*b.k*.14,b.y);c.lineTo(b.x,b.y);c.closePath();
   }
   c.fill();
  }
  // Three old lines curve across the slope. Batched into a single path per tone.
  for(const shine of [false,true]){
   c.fillStyle=shine?m.shine:m.dub;
   c.globalAlpha=shine?.52:.47;c.beginPath();
   for(const lane of [0,1,2]){
    const width=(shine?.024:lane===0?.11:.054);
    const path=sections.map(p=>{
     const x=lane===0?-.62*t.width*cos(p.s*.045+1)+sin(p.s*.113):.57*t.width*sin(p.s*.037)-sin(p.s*.125)+(lane===1?.192:-.192);
     return p.x+p.k*(x+(shine?.096:0));
    });
    for(let i=0;i<path.length;i++){
     const p=sections[i],x=path[i]-p.k*width;
     if(i)c.lineTo(x,p.y);else c.moveTo(x,p.y)
    }
    for(let i=path.length-1;i>=0;i--){
     const p=sections[i];c.lineTo(path[i]+p.k*width,p.y)
    }
    c.closePath();
   }
   c.fill();
  }
  c.globalAlpha=1;
  // Anchor powder facets to world-space cells around the camera. This also
  // gives a consistent sense of speed more than 40 metres off the marked run.
  const range=this.economy?34:51;
  for(let pass=0;pass<2;pass++){
   c.beginPath();c.fillStyle=pass?m.shine:m.dub;c.globalAlpha=pass?.57:.37;
   for(let n=floor(cs/2)*2+2;n<cs+range;n+=2){
    const center=t.center(n),span=min(45,(n-cs)*W/(2*max(1,this.F))+4);
    const xMid=this.cx+(n-cs)*(W*.5-this.ox)/this.F;
    for(let j=floor((xMid-span)/6);j<=(xMid+span)/6;j++){
     const r=rng(n*8383+j*3291909+351+pass*7919);
     const x=j*6+r()*6,s=n+r()*2;
     const a=this.point(x,s);
     if(a.x<-a.k||a.x>W+a.k)continue;
     const powder=abs(x-center)>t.width;
     const w=(.018+r()*.082)*(powder?1.8:1),l=.21+r()*(powder?3.12:2.9);
     const b=this.point(x+(powder?.23:.12),s+l);
     if(b.y>H)continue;
     c.moveTo(a.x-a.k*w,a.y);c.lineTo(a.x+a.k*w,a.y);c.lineTo(b.x,b.y);c.closePath();
    }
   }
   c.fill();
  }
  c.globalAlpha=1;
 }
 terrainProps(){
  const {W,H,c,cour:t,theme:m,cs,scenery}=this;
  // Static features share painter order, so a distant jump cannot cover
  // a nearby rock, tree trunk, flag, or lodge.
  let lo=0,hi=scenery.length;
  const far=cs+(this.economy?135:163);
  while(lo<hi){
   const mid=(lo+hi)>>1;
   if(scenery[mid].s>far)lo=mid+1;else hi=mid;
  }
  for(let i=lo;i<scenery.length;i++){
   const item=scenery[i];
   if(item.s<this.lastStation-.62)break;
   if(item.type==='ramp'){
    if(item.s>=this.lastStation-.05){c.globalAlpha=1;this.ramp(item)}
    continue;
   }
   if(item.type==='gate'){c.globalAlpha=1;this.gate(item,item.index);continue}
   if(item.type==='finish'){c.globalAlpha=1;this.finish();continue}
   const a=this.point(item.x,item.s),rock=item.type==='rock';
   if(item.type==='lodge'){
    const width=a.k*14.5*item.size;
    if(a.x+width*.6<0||a.x-width*.6>W)continue;
    c.save();c.globalAlpha=clamp((163-item.s+cs)/94);
    c.translate(a.x,a.y);
    if(item.yaw<0)c.scale(-1,1);
    disc(c,0,width*.015,width*.57,width*.065,m.edge);
    c.drawImage(this.lodge,-width*.5,-width*.69,width,width*.715);
    c.restore();continue;
   }
   const w=a.k*item.size*(rock?1.16:.51),h=a.k*item.size*(rock?.68:1.02);
   if(a.x+w*1.7<0||a.x-w*1.7>W||a.y-h>H)continue;
   const fade=clamp(1-(item.s-cs-31)/(this.economy?104:132));
   if(item.s-cs<62){
    c.globalAlpha=fade*.25;
    const dir=rock?.5:1.3;
    fill(c,m.shadow,[a.x-w*.36,a.y-w*.05,a.x+w*.23,a.y,a.x-w*dir,a.y+w*.16,a.x-w*(dir+.33),a.y+w*.08]);
   }
   c.globalAlpha=fade;
   const lod=h<27?4:h<54?3:h<108?2:h<220?1:0;
   c.drawImage(rock?this.rock:this.pines[floor(abs(item.s)*39)%5][lod],a.x-w*.5,a.y-h*.985,w,h);
  }
  c.globalAlpha=1;
  for(let s=ceil((cs+2)/21)*21;s<min(cs+142,t.length);s+=21){
   for(const sign of [-1,1]){
    const a=this.point(t.center(s)+sign*(t.width+.13),s),h=1.5*a.k;
    if(a.x<-h||a.x>W+h)continue;
    c.globalAlpha=clamp(1-(s-cs-27)/156);
    line(c,'#223d61',max(1,.044*h),a.x,a.y,a.x,a.y-h);
    line(c,'#ff6338',max(1.6,.083*h),a.x,a.y-h*.58,a.x,a.y-h*1.17);
    line(c,'#fff9ec',max(1,.09*h),a.x,a.y-h*.95,a.x,a.y-h*1.07);
   }
  }
  c.globalAlpha=1;
 }
 boundary(){
  const {cour:t,c,cs,W}=this;
  if(!t.limit)return;
  for(const side of [-1,1]){
   let last=null;
   for(let s=min(ceil(t.length/3)*3,floor((cs+135)/3)*3);s>=cs+3;s-=3){
    const x=t.center(s)+side*t.limit;
    const a=this.point(x,s,1.14),h=a.k;
    if(last&&max(a.x,last.x)>-h*2&&min(a.x,last.x)<W+2*h){
     c.globalAlpha=clamp((cs+135-s)/75)*.94;
     const v=last.k;
     fill(c,'#152138',[a.x,a.y-h*.14,last.x,last.y-v*.14,last.x,last.y+v*.14,a.x,a.y+h*.14]);
     fill(c,'#ffc925',[a.x,a.y+h*.14,a.x*.64+last.x*.36,a.y*.64+last.y*.36+.14*h,
       a.x*.36+last.x*.64,a.y*.36+last.y*.64-.14*v,a.x*.72+last.x*.28,a.y*.72+last.y*.28-.14*h]);
    }
    last=a;
    if(s%12!==0||a.x< -2*h||a.x>W+2*h)continue;
    c.globalAlpha=clamp((cs+135-s)/75);
    const u=this.point(x,s),b=this.point(x,s,2.27);
    line(c,'#f34627',max(1,h*.138),u.x,u.y,b.x,b.y);
    line(c,'#fff5d3',max(1,h*.145),u.x,u.y,u.x*.5+b.x*.5,u.y*.5+b.y*.5);
    const sign=b.k*.76,dx=b.x-side*sign*.5;
    c.fillStyle='#e83a22';c.fillRect(dx-sign*.5,b.y,sign,sign);
    for(const d of [-1,1])line(c,'#fffaf2',max(.8,.133*sign),dx-.28*sign,b.y+sign*(.5+.28*d),dx+.28*sign,b.y+sign*(.5-.28*d));
   }
  }
  c.globalAlpha=1;
 }
 chairlifts(time){
  const {cour:t,c,cs,W,H}=this;
  for(const lift of this.lifts){
   const {first,ax,dx,base,length}=lift;
   if(first-cs>161||first-cs< -110)continue;
   const dark='#122d4a';
   // The span clears the piste by 16 m at maximum sag. Project the cable
   // in world space, so it stays straight over rollers and chairs never
   // follow the changing height of the ground beneath them.
   const at=(u,dir)=>{
    const s=first+51*u+dir*dx*2.68/length;
    if(s<cs+3)return null;
    const x=ax+dx*u-dir*51*2.68/length,f=u-floor(u);
    const y=base-t.grade*51*u-6.32*f*(1-f);
    const p=this.point(x,s,y-t.y(x,s));
    p.depth=s-cs;
    return p;
   };
   for(const dir of [-1,1]){
    let prev=null;
    for(let j=-12;j<=24;j++){
     const a=at(j/12,dir);
     if(a&&prev){
      c.globalAlpha=clamp((189-a.depth)/110);
      line(c,dark,max(.8,a.k*.078),a.x,a.y,prev.x,prev.y);
     }
     prev=a;
    }
   }
   for(let j=-1;j<=2;j++){
    const high=at(j,0),s=first+51*j,x=ax+dx*j;
    if(!high||s<this.lastStation-.68)continue;
    const low=this.point(x,s),a=at(j,-1),b=at(j,1);
    if(low.x+low.k*6<0||low.x-low.k*6>W)continue;
    c.globalAlpha=clamp((189-high.depth)/110);
    line(c,'#465f7a',max(1,low.k*.77),low.x,low.y,high.x,high.y);
    line(c,'#f35420',max(1,low.k*1.12),low.x,low.y,low.x+(high.x-low.x)*.20,low.y+(high.y-low.y)*.20);
    if(a&&b&&high.y> -high.k){
     const pad=high.k*.35;
     line(c,dark,max(1,high.k*.6),a.x,a.y+pad,b.x,b.y+pad);
     for(const end of [a,b]){
      line(c,dark,max(1,high.k*.24),end.x-high.k*1.45,end.y+pad,end.x+high.k*1.45,end.y-pad);
     }
    }
   }
   const count=ceil(length*3/20.1);
   for(const dir of [-1,1]){
    for(let i=0;i<count;i++){
     const u=((3*(i+(dir===1?.35:.1))/count+dir*time*4.25/length)%3+3)%3-1;
     const a=at(u,dir);
     if(!a||a.y+4*a.k<0||a.y>H||a.x+2*a.k<0||a.x-2*a.k>W)continue;
     c.globalAlpha=clamp((189-a.depth)/110);
     const w=a.k*3.23;
     const sway=.053*sin(time*1.6+8*u)*a.k;
     c.drawImage(this.chairs[dir===1?0:1],a.x-w*.5+sway,a.y-.035*w,w,w*1.125);
    }
   }
   c.globalAlpha=1;
  }
 }
 turbo(o){
  const {c}=this,{s,x,w,len}=o;
  const p=(u,v)=>this.point(x+u*w,s-len*(1-v),.047);
  const shape=(color,...points)=>fill(c,color,points.flatMap(([u,v])=>{
   const a=p(u,v);return [a.x,a.y];
  }));
  shape('#056792',[-1,0],[1,0],[1,1],[-1,1]);
  shape('#00f0e7',[-.96,.03],[.96,.03],[.96,.97],[-.96,.97]);
  shape('#1a69a7',[-.84,.08],[.84,.08],[.84,.92],[-.84,.92]);
  for(const v of [.08,.61]){
   shape('#3afbf6',[-.82,v],[0,v+.13],[.82,v],[.82,v+.14],[0,v+.3],[-.82,v+.14]);
  }
  shape('#ffffff',[.2,.82],[-.38,.45],[-.07,.45],[-.21,.19],[.38,.57],[.06,.57]);
 }
 traffic(r){
  if(!r.traffic?.length)return;
  const {c,cour:t,movers,W,H}=this;
  movers.length=0;
  for(const o of r.traffic)if(!o.hidden&&o.s>=r.s-1.6&&o.s-r.s<=146)movers.push(o);
  movers.sort((a,b)=>(!!a.player-!!b.player)||b.s-a.s);
  for(const o of movers){
   const {x,s,type}=o,h=o.air||0;
   const p=this.point(x,s,h),cat=type==='snowcat',bird=type==='mascot';
   const flying=type==='heli'||type==='chopper',bike=type==='patrol'||type==='ride';
   const fence=type==='barricade',barrel=type==='ball',pickup=type==='crate';
   const extent=(cat?3:flying?5.5:2)*p.k;
   if(p.x+extent<0||p.x-extent>W||p.y+extent<0||p.y-extent>H)continue;
   const tiles=this.vehicles[type]??=new TrafficViews(type);
   const a=this.point(x-.18-.36*h,s-.106),w=p.k*tiles.size;
   const fade=clamp((146+r.s-s)/62);
   c.globalAlpha=.48*fade/(1+h*.16);
   disc(c,a.x,a.y,(cat?1.93:flying?1.6:fence?1.78:barrel?1.29:bird?.59:.82)*a.k,
    (cat||flying?.56:bike||barrel?.35:fence?.14:.23)*a.k,this.theme.shadow);
   c.globalAlpha=fade;
   if(o.player||flying||barrel||((bike||o.hit)&&s-r.s<24)){
    const pose=this.vehiclePose(r,o);
    tiles.moving(this,pose.body);
    if(pose.rotor){
     const blades=this.vehicles.rotor??=new TrafficViews('rotor');
     blades.moving(this,pose.rotor);
    }
    continue;
   }
   const angle=(o.angle||0)+(o.spin||0)-Math.atan2(x-this.cx,s-this.cs);
   const wobble=(fence||pickup?0:cat?.012:bird?.133:.046)*sin(r.time*(bird?8.3:6.3)+x*.4);
   const jolt=o.hit?sin(o.spin)*min(.83,h*.62):0;
   const bank=Math.atan(t.y(x+.5,s)-t.y(x-.5,s));
   c.save();
   c.translate(p.x,p.y-p.k*(cat?1.5:.91));
   c.rotate(jolt-wobble-bank);
   c.drawImage(tiles.frame(angle),-w*.5,-w*.74+p.k*(cat?1.5:.91),w,w);
   c.restore();
  }
  c.globalAlpha=1;
 }
 ramp(o){
  const {c}=this,lip=o.s,x=o.x,w=o.w;
  const p=(a,b)=>this.point(x+a,lip-o.len*(1-b),o.h*b);
  const a=p(-w,0),b=p(w,0),d=p(w,1),e=p(-w,1);
  const bottom1=this.point(x-w,lip),bottom2=this.point(x+w,lip);
  fill(c,'#4177b4',[a.x,a.y,e.x,e.y,d.x,d.y,b.x,b.y,bottom2.x,bottom2.y,bottom1.x,bottom1.y]);
  const grad=c.createLinearGradient(0,e.y,0,a.y);
  grad.addColorStop(0,'#ffffff');grad.addColorStop(1,this.theme.powder);
  fill(c,grad,[a.x,a.y,b.x,b.y,d.x,d.y,e.x,e.y]);
  for(const side of [-1,1]){
   const one=p(side*w,0),two=p(side*(w-.26),0),three=p(side*(w-.26),1),four=p(side*w,1);
   fill(c,'#127edd',[one.x,one.y,two.x,two.y,three.x,three.y,four.x,four.y]);
  }
  for(const i of [.12,.42,.72]){
   const q=[p(-1.66,i),p(0,i+.123),p(1.66,i),p(1.66,i+.084),p(0,i+.207),p(-1.66,i+.084)];
   fill(c,'#ffbd19',q.flatMap(v=>[v.x,v.y]));
  }
  line(c,'#146ac9',max(1,e.k*.11),e.x,e.y,d.x,d.y);
 }
 gate(o,index){
  const c=this.c,tone=index%2?'#0468ea':'#f33037';
  const left=this.point(o.x-o.half,o.s),right=this.point(o.x+o.half,o.s);
  c.globalAlpha=.42;
  line(c,tone,max(1,left.k*.07),left.x,left.y,right.x,right.y);
  c.globalAlpha=1;
  for(const dir of [-1,1]){
   const x=o.x+dir*o.half,s=o.s;
   const a=this.point(x,s),b=this.point(x,s,2.92),w=max(1.1,b.k*.074);
   line(c,'#213754',w*1.45,a.x,a.y,b.x,b.y);
   line(c,tone,w,a.x,a.y,b.x,b.y);
   const banner=(start,end,col)=>{
    const edge=this.point(x,s,start),bottom=this.point(x,s,end);
    const w=dir*edge.k*1.29;
    fill(c,col,[edge.x,edge.y,edge.x+w*.62,edge.y+w*.07,edge.x+w,edge.y,bottom.x+w,bottom.y,bottom.x+w*.62,bottom.y+w*.07,bottom.x,bottom.y]);
   };
   banner(2.9,1.55,tone);banner(2.31,2.12,'#fff');
   disc(c,b.x,b.y,w,w,'#fffaf1');
   const h=.17*a.k;
   fill(c,tone,[a.x-h,a.y,a.x-h*.5,a.y-h*2.25,a.x+h*.5,a.y-h*2.25,a.x+h,a.y]);
  }
 }
 finish(){
  const {c,cour:t}=this,x=t.center(t.length),p=this.point(x,t.length,6.35),k=p.k;
  const half=t.width+4.5,span=half*k;
  c.fillStyle='#082749';c.fillRect(p.x-span,p.y-k*1.08,span*2,k*2.16);
  for(const dir of [-1,1]){
   const base=this.point(x+dir*half,t.length);
   line(c,'#0e3b6c',k*1.76,base.x,base.y,p.x+span*dir,p.y-k*1.08);
   line(c,'#ffb838',k*2.1,base.x,base.y,base.x,base.y-k*2.5);
   for(let j=0;j<10;j++){
    const at=p.x+dir*(4*k+j*(span-4*k)/10);
    for(let l=0;l<2;l++){
     c.fillStyle=(j+l)%2?'#fff':'#15233c';
     c.fillRect(at,p.y-k*.95+l*k*.95,dir*(span-4*k)/10,k*.95);
    }
   }
  }
  c.fillStyle='#fff6e0';c.font='bold '+max(4,k*1.55)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText('FINISH',p.x,p.y+k*.08);
  const linePoint=this.point(x,t.length);
  c.fillStyle='#092856';c.fillRect(linePoint.x-half*linePoint.k,linePoint.y,2*half*linePoint.k,max(1,linePoint.k*.1));
 }
 tracks(p){
  const {c,trail:t,cs,theme:m}=this;
  while(t.length&&t[0].s<cs+1)t.shift();
  if(!t.length||p.s-t.at(-1).s>.18)t.push({x:p.x,s:p.s,clear:p.air>.01||p.lift>.01||p.crash>0||p.wild?.mount});
  const paths=this.board?[0]:[-.193,.193];
  c.globalAlpha=.62;
  for(const e of paths){
   let prev=null;
   for(const mark of t){
    if(mark.clear){prev=null;continue}
    const o=this.point(mark.x+e,mark.s);
    if(prev){
     this.strip(prev,o,this.board?.116:.054,m.dub);
     this.strip({...prev,x:prev.x+prev.k*.06},{...o,x:o.x+o.k*.06},.019,m.shine);
    }
    prev=o;
   }
  }
  c.globalAlpha=1;
 }
 spray(p,g){
  if((p.air>.04||p.speed<4)&&!p.crash)return;
  const {c}=this,k=g.k;
  const impact=p.crash?clamp(1-(p.doll?.age||0)*1.42)+min(.7,p.doll?.bounce||0):0;
  const strength=.13+abs(p.steer)*.52+p.brake*.56+p.land*.67+p.powder*.49+impact*1.12+.29*this.boost;
  const count=min(this.economy?52:88,ceil(strength*76));
  const random=rng(64003);
  const base=p.time*3.1;
  for(let i=0;i<count;i++){
   const u=(random()+base)%1,v=random(),side=random()<.5?-1:1;
   const drift=side*(.16+u*(.15+.88*v)*strength)-p.steer*u*.76;
   const x=g.x+k*drift,y=g.y+k*(.12+.42*u-sin(u*PI)*random()*.88*strength);
   c.globalAlpha=(1-u)*.85;
   disc(c,x,y,k*(.009+v*.052),k*(.011+v*.039),i%5?'white':this.theme.edge);
  }
  c.globalAlpha=1;
 }
 streaks(r){
  const intensity=clamp((r.speed-29)*.017+.83*this.boost);
  if(intensity<.045||r.crash)return;
  const {W,H,c}=this,random=rng(73123);
  const x=W*.5,y=H*.48;
  for(let i=0;i<24;i++){
   const dx=(i%2?1:-1)*W*.58,dy=H*(random()-.5)*1.55;
   const f=.54+((random()+r.time*2.9)%1)*.54;
   const len=.05+random()*.17;
   c.globalAlpha=intensity*(.12+random()*.47);
   fill(c,i%4?'#fff':'#5bfff8',[x+dx*f,y+dy*f,x+dx*(f+len),y+dy*(f+len)-H*.003,
      x+dx*(f+len),y+dy*(f+len)+H*.003]);
  }
  c.globalAlpha=1;
 }
 draw(r,dt,ghost,frameDt=0){
  if(r.time>1)this.sample(frameDt);
  this.economy=this.budget<610000;
  const t=this.cour,c=this.c,H=this.H,W=this.W;
  c.clearRect(0,0,W,H);
  if(!r.time||(this.lastStation>r.s+4&&!r.crash))this.resetCamera();
  this.lastStation=r.s;
  const base=t.y(r.x,r.s),air=r.crash&&r.doll?max(0,r.doll.pelvis.y-base-.45):r.air+r.lift;
  const off=clamp((abs(r.x-t.center(r.s))-.42*t.width)/t.width);
  const aspect=W/H,mount=!r.crash&&r.wild?.mount;
  const flight=this.flight=mount==='chopper'?1:damp(this.flight,0,4,dt);
  const machine=this.machine=mount?1:damp(this.machine,0,5,dt);
  this.turn=damp(this.turn,r.crash?0:r.angle,7,dt);
  this.boost=damp(this.boost,r.boost&&!r.crash?1:0,7,dt);
  this.impact=damp(this.impact,r.crash?1:0,r.crash?9:4,dt);
  this.wide=damp(this.wide,clamp(air*.28),6,dt);
  let gear=0;
  if(r.crash&&r.doll){
   for(const arm of r.doll.limbs){
    if(!arm.detached)continue;
    gear=max(gear,Math.hypot(arm.deck.sole.x-r.x,arm.deck.sole.z+r.s));
   }
  }
  this.follow=damp(this.follow,min(4,.37*gear),4,dt);
  const back=5.55+r.speed*.015+this.impact*2.65+this.follow+this.wide*1.31+this.boost*.71+1.62*machine+flight*(4.36+1.4*clamp(1-aspect));
  const grade=t.grade*.73+t.gradeAt(r.s)*.27,angle=Math.atan(grade)+.071+.198*flight;
  this.S=sin(angle);this.C=cos(angle);
  this.F=H*clamp(aspect*.72,.675,.92)*(1-.035*r.tuck-.062*this.boost-.085*this.impact-.04*machine-.065*flight);
  // Look along the carve even beyond the marked trail, without changing the
  // player's projected steering origin or pulling the view back to centre.
  const lead=clamp(this.turn*(.72+.12*off),-.7,.7);
  this.cx=r.x-back*lead;
  this.cs=r.s-back;
  const rideHeight=2.61+(back-5.9)*.38+flight*3.93;
  const altitude=air*((.71+.095*this.wide)*(1-machine)+machine);
  this.cy=base+back*grade+rideHeight+altitude;
  this.ox=W*.5-this.F*(back*lead/(back*this.C+(back*grade+rideHeight)*this.S)+
    .052*this.turn+(1-off)*clamp((t.center(r.s+24)-r.x)/75,-.07,.07));
  this.oy=H*(.5-.058*this.impact);
  const shoulder=flight*min(4,aspect*4.5);
  this.cx+=shoulder;this.ox+=this.F*shoulder*.017;
  const shake=r.wild?.shake||0;
  if(shake>0){
   this.ox-=H*.009*shake*sin(r.time*86);
   this.oy+=H*.007*shake*sin(r.time*101);
  }
  this.sky.style.transform='translateX('+(-50-clamp(this.turn*4+r.x*.073,-9,9))+'%)';
  this.snowfield();this.tracks(r);this.boundary();
  if(t.pads)for(const o of t.pads)if(o.s>r.s-1&&o.s<this.cs+145)this.turbo(o);
  this.terrainProps();
  this.chairlifts(r.time);
  this.traffic(r);
  if(mount){this.streaks(r);return}
  const g=this.point(r.x,r.s,air);
  const a=this.point(r.x,r.s,r.lift);
  c.globalAlpha=.38/(1+air*.8);
  disc(c,a.x-a.k*.14,a.y,a.k*(.5+air*.04+this.impact*.4),a.k*.145,this.theme.shadow);
  c.globalAlpha=1;
  if(ghost&&ghost.s>r.s-1&&ghost.s<r.s+75&&abs(ghost.s-r.s)+abs(ghost.x-r.x)>.32){
   const gp=this.point(ghost.x,ghost.s,ghost.air);
   this.rider.draw(this,{...ghost,time:r.time,speed:24},gp,true);
  }
  this.rider.draw(this,r,g,false);
  this.spray(r,r.crash?a:g);this.streaks(r);
 }
 dispose(){
  this.rider?.dispose();this.rider=null;this.vehicles={};this.pines=[];this.rock=null;this.lodge=null;this.chairs=[];this.sky.style.transform='';
 }
}
