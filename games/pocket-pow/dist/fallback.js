// Canvas fallback. The rider uses the very same skeleton as the WebGL renderer.
// Its small software depth buffer stays independent of screen resolution.
import {makeRider} from './rider.js';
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
class RiderBuffer{
 constructor(board){
  this.rider=makeRider(board);
  this.mesh=this.rider.root.children[0].children[0];
  const attrs=this.mesh.geometry.attributes;
  this.src=attrs.position.array; this.norm=attrs.normal.array;
  this.joints=attrs.skinIndex.array;this.xy=new Float32Array(this.src.length);
  this.colors=new Float32Array(this.src.length);
  for(let i=0;i<this.colors.length;i++)this.colors[i]=255*Math.pow(attrs.color.array[i],.4545);
  this.W=336;this.H=376;
  this.canvas=surface(this.W,this.H);
  this.ctx=this.canvas.getContext('2d');
  this.buf=this.ctx.createImageData(this.W,this.H);
  this.z=new Float32Array(this.W*this.H);
 }
 draw(scene,p,g,ghost=false){
  const {cx,cy,cs,F,C,S,ox,oy,c,cour}=scene;
  const {W,H,colors,xy,z,buf,src,norm,joints,mesh,rider}=this;
  const rgba=buf.data;
  const elev=(p.air||0)+(p.lift||0);
  const height=cour.y(p.x,p.s)+elev;
  const scale=min(1.4,96/g.k);
  const f=F*scale,xc=W/2+(ox-g.x)*scale,yc=H*.68+(oy-g.y)*scale;
  rider.pose(p);
  rider.root.position.set(p.x-cx,height-cy,cs-p.s);
  rider.root.rotation.set(-Math.atan(cour.gradeAt(p.s))+(p.lift?.15:0),-p.angle-(p.spin||0),0,'XYZ');
  rider.root.updateMatrixWorld(true);
  const bones=mesh.skeleton.bones;
  z.fill(Infinity);rgba.fill(0);
  // Each vertex has a single rigid influence and bone-local bind positions.
  for(let i=0,j=0;i<src.length;i+=3,j+=4){
   const m=bones[joints[j]].matrixWorld.elements;
   const a=src[i],b=src[i+1],d=src[i+2];
   const X=m[0]*a+m[4]*b+m[8]*d+m[12];
   const Y=m[1]*a+m[5]*b+m[9]*d+m[13];
   const Z=m[2]*a+m[6]*b+m[10]*d+m[14];
   const D=-C*Z-S*Y;
   xy[i]=xc+X*f/D;
   xy[i+1]=yc-(Y*C-Z*S)*f/D;
   xy[i+2]=D;
  }
  for(let i=0,j=0;i<src.length;i+=9,j+=12){
   const x=xy[i],y=xy[i+1],d=xy[i+2],x2=xy[i+3],y2=xy[i+4],x3=xy[i+6],y3=xy[i+7];
   const dx=x2-x,dy=y2-y,ax=x3-x,ay=y3-y;
   const A=dy*ax-dx*ay;
   if(A<.008)continue;
   const x0=max(0,ceil(min(x,x2,x3))),x1=min(W-1,floor(max(x,x2,x3)));
   const y0=max(0,ceil(min(y,y2,y3))),y1=min(H-1,floor(max(y,y2,y3)));
   if(x0>x1||y0>y1)continue;
   const m=bones[joints[j]].matrixWorld.elements;
   const nx=norm[i],ny=norm[i+1],nz=norm[i+2];
   const sun=.57*(m[0]*nx+m[4]*ny+m[8]*nz)+.77*(m[1]*nx+m[5]*ny+m[9]*nz)+.22*(m[2]*nx+m[6]*ny+m[10]*nz);
   const light=.77+max(0,sun)*.32+sun*.1;
   const R=ghost?82:colors[i]*light;
   const G=ghost?184*light:colors[i+1]*(light+.024);
   const B=ghost?255:colors[i+2]*(light+.086);
   const dz=(xy[i+5]-d)/A,az=(xy[i+8]-d)/A;
   for(let row=y0;row<=y1;row++){
    let v=ax*(row-y)-ay*(x0-x),u=dy*(x0-x)-dx*(row-y);
    for(let col=x0,k=W*row+x0;col<=x1;col++,k++,v-=ay,u+=dy){
     if(u<0||v<0||u+v>A)continue;
     const depth=d+v*dz+u*az;
     if(depth>=z[k])continue;
     z[k]=depth;
     const off=k*4;rgba[off]=R;rgba[off+1]=G;rgba[off+2]=B;rgba[off+3]=255;
    }
   }
  }
  this.ctx.putImageData(buf,0,0);
  if(ghost)c.globalAlpha=.46;
  c.drawImage(this.canvas,g.x-W*.5/scale,g.y-H*.68/scale,W/scale,H/scale);
  c.globalAlpha=1;
 }
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.skeleton.dispose()}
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
  this.resize();
 }
 resize(){
  const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;
  const ratio=min(1.7,globalThis.devicePixelRatio||1,Math.sqrt(1800000/(w*h)));
  this.W=this.canvas.width=Math.round(w*ratio);
  this.H=this.canvas.height=Math.round(h*ratio);
 }
 setCourse(c,board){
  this.cour=c;this.board=board;this.theme=themes[c.index];this.turn=0;this.trail=[];
  this.rider?.dispose();this.rider=new RiderBuffer(board);
  this.pines=Array.from({length:5},(_,i)=>pine(this.theme,4356+i*10278));
  this.rock=boulder(this.theme);
  this.lodge=chalet(this.theme);this.chairs=[chair(false),chair(true)];
  this.lifts=[18,c.length*.35,c.length*.653].map(first=>{
   const second=first+51,ax=c.center(first)+c.width+7,bx=c.center(second)-c.width-7;
   const length=Math.hypot(bx-ax,51);
   return {first,ax,dx:bx-ax,length,base:c.height(first)+17.85};
  });
  const lodges=[[99,-1,.98],[c.length*.235,1,1.04],[c.length*.526,-1,1.18],[c.length*.824,1,1],
    [c.length+31,0,1.53]].map(([s,side,size])=>({
     s,side,x:c.center(s)+side*(c.width+6+size*5.3),size,type:'lodge'
    }));
  const trees=c.trees.filter(o=>!lodges.some(l=>abs(l.s-o.s)<11*l.size&&abs(l.x-o.x)<9*l.size));
  this.scenery=[...new Set([...trees,...c.hazards,...lodges])].sort((a,b)=>b.s-a.s);

 }
 point(x,s,e=0){
  const Y=this.cour.y(x,s)-this.cy+e,D=s-this.cs;
  const k=this.F/max(.1,D*this.C-Y*this.S);
  return {x:this.ox+(x-this.cx)*k,y:this.oy-(Y*this.C+D*this.S)*k,k};
 }
 strip(a,b,half,col){
  fill(this.c,col,[a.x-a.k*half,a.y,a.x+a.k*half,a.y,b.x+b.k*half,b.y,b.x-b.k*half,b.y]);
 }
 snowfield(){
  const {W,H,c,cour:t,theme:m,cs}=this;
  const horizon=this.oy+(t.grade*this.C-this.S)*this.F/(this.C+t.grade*this.S);
  const grad=c.createLinearGradient(0,horizon-18,0,H);
  grad.addColorStop(0,m.fog);grad.addColorStop(.3,m.powder);grad.addColorStop(1,m.edge);
  c.fillStyle=grad;c.fillRect(0,horizon-2,W,H);
  const ground=c.createLinearGradient(0,horizon-3,0,H);
  ground.addColorStop(0,m.fog);ground.addColorStop(.2,m.far);ground.addColorStop(.59,m.piste);ground.addColorStop(1,m.piste);
  const sections=[];
  for(let s=floor(cs);s<cs+240;){
   const center=t.center(s),p=this.point(center,s);
   sections.push({s,center,...p});
   s+=s-cs<32?1:s-cs<80?3:7;
  }
  c.fillStyle=ground;c.beginPath();
  for(const p of sections)c.lineTo(p.x-p.k*t.width,p.y);
  for(let i=sections.length-1;i>=0;i--){const p=sections[i];c.lineTo(p.x+p.k*t.width,p.y)}
  c.closePath();c.fill();
  for(let j=1;j<sections.length;j++){
   const a=sections[j-1],b=sections[j];if(b.y>H&&a.y>H)continue;
   const fade=clamp(1-(a.s-cs)/140);
   for(const side of [-1,1]){
    const x=a.x+side*t.width*a.k,u=b.x+side*t.width*b.k;
    const ww=a.k*side,uu=b.k*side;
    c.globalAlpha=fade*.86;
    fill(c,m.edge,[x,a.y,x+ww*(2+sin(a.s*.4)),a.y,u+uu*(2+sin(b.s*.4)),b.y,u,b.y]);
    c.globalAlpha=fade*.63;
    fill(c,m.shine,[x,a.y,x-ww*.44,a.y,u-uu*.44,b.y,u,b.y]);
    if((a.s%9+9)%9<6){
     c.globalAlpha=fade*.75;
     fill(c,'#3489c9',[x,a.y,x-ww*.17,a.y,u-uu*.17,b.y,u,b.y]);
    }
   }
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
  // World-anchored wind streaks and tiny crystalline patches show forward motion.
  for(let n=floor(cs);n<cs+54;n++){
   const random=rng(n*3523+778);
   for(let j=0;j<3;j++){
    const x=t.center(n)+(random()-.5)*(t.width*2+3),s=n+random(),w=.025+.1*random(),l=.3+3.7*random();
    const a=this.point(x,s),b=this.point(x+.07,s+l);
    if(a.x<-W||a.x>W*2||b.y>H)continue;
    c.globalAlpha=.17+random()*.44;
    fill(c,j%2?m.dub:m.shine,[a.x-a.k*w,a.y,a.x+a.k*w,a.y,b.x,b.y]);
   }
  }
  c.globalAlpha=1;
 }
 terrainProps(){
  const {W,H,c,cour:t,theme:m,cs,scenery}=this;
  for(const item of scenery){
   if(item.s>cs+163)continue;
   if(item.s<cs+2)break;
   const a=this.point(item.x,item.s),rock=item.type==='rock';
   if(item.type==='lodge'){
    const width=a.k*14.5*item.size;
    if(a.x+width*.6<0||a.x-width*.6>W)continue;
    c.save();c.globalAlpha=clamp((163-item.s+cs)/94);
    c.translate(a.x,a.y);
    if(item.side===1)c.scale(-1,1);
    disc(c,0,width*.015,width*.57,width*.065,m.edge);
    c.drawImage(this.lodge,-width*.5,-width*.69,width,width*.715);
    c.restore();continue;
   }
   const w=a.k*item.size*(rock?1.16:.51),h=a.k*item.size*(rock?.68:1.02);
   if(a.x+w*1.7<0||a.x-w*1.7>W||a.y-h>H)continue;
   const fade=clamp(1-(item.s-cs-31)/132);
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
    if(s<cs+7)return null;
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
   for(let j=0;j<=2;j++){
    const high=at(j,0),s=first+51*j,x=ax+dx*j;
    if(!high||high.x+high.k*6<0||high.x-high.k*6>W)continue;
    const low=this.point(x,s),a=at(j,-1),b=at(j,1);
    c.globalAlpha=clamp((189-high.depth)/110);
    line(c,'#465f7a',max(1,low.k*.77),low.x,low.y,high.x,high.y);
    line(c,'#f35420',max(1,low.k*1.12),low.x,low.y,low.x+(high.x-low.x)*.20,low.y+(high.y-low.y)*.20);
    if(a&&b){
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
  const span=t.width*k;
  c.fillStyle='#082749';c.fillRect(p.x-span,p.y-k*1.08,span*2,k*2.16);
  for(const dir of [-1,1]){
   const base=this.point(x+dir*t.width,t.length);
   line(c,'#0e3b6c',k*.67,base.x,base.y,p.x+span*dir,p.y-k*1.08);
   line(c,'#ffb838',k*.92,base.x,base.y,base.x,base.y-k*2.5);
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
  c.fillStyle='#092856';c.fillRect(linePoint.x-t.width*linePoint.k,linePoint.y,2*t.width*linePoint.k,max(1,linePoint.k*.1));
 }
 tracks(p){
  const {c,trail:t,cs,theme:m}=this;
  while(t.length&&t[0].s<cs+1)t.shift();
  if(!t.length||p.s-t.at(-1).s>.18)t.push({x:p.x,s:p.s,clear:p.air>.01||p.lift>.01});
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
  if(p.air>.04||p.speed<4)return;
  const {c}=this,k=g.k,strength=.13+abs(p.steer)*.52+p.brake*.56+p.land*.67+p.powder*.4+(p.crash?.65:0);
  const count=min(98,ceil(strength*82));
  const random=rng(64003);
  const base=p.time*3.1;
  for(let i=0;i<count;i++){
   const u=(random()+base)%1,v=random(),side=random()<.5?-1:1;
   const drift=side*(.16+u*(.15+.88*v)*strength)-p.steer*u*.76;
   const x=g.x+k*drift,y=g.y+k*(.12+.42*u-sin(u*PI)*random()*.75*strength);
   c.globalAlpha=(1-u)*.85;
   disc(c,x,y,k*(.009+v*.035),k*(.011+v*.029),i%5?'white':this.theme.edge);
  }
  c.globalAlpha=1;
 }
 draw(r,dt,ghost){
  const t=this.cour,c=this.c,H=this.H,W=this.W;
  c.clearRect(0,0,W,H);
  if(this.lastStation>r.s+.25){this.trail=[];this.turn=0}
  this.lastStation=r.s;
  const aspect=W/H,back=5.55+r.speed*.015;
  this.turn=damp(this.turn,r.steer,3.5,dt);
  const grade=t.grade*.73+t.gradeAt(r.s)*.27,angle=Math.atan(grade)+.071;
  this.S=sin(angle);this.C=cos(angle);
  this.F=H*clamp(aspect*.72,.675,.92)*(1-.052*r.tuck);
  this.cx=r.x-.49*this.turn;
  this.cs=r.s-back;
  this.cy=t.y(r.x,r.s)+back*grade+2.61+.71*(r.air+r.lift);
  this.ox=W*.5-this.F*(.118*this.turn+clamp((t.center(r.s+24)-r.x)/75,-.09,.09));
  this.oy=H*.5;
  this.sky.style.transform='translateX('+(-50-this.turn*1.4-r.x*.085)+'%)';
  this.snowfield();
  this.tracks(r);
  this.terrainProps();
  this.chairlifts(r.time);
  if(t.length-this.cs<180)this.finish();
  for(let i=t.ramps.length-1;i>=0;i--){
   const o=t.ramps[i];if(o.s>this.cs+155||o.s<r.s-.05)continue;
   this.ramp(o);
  }
  for(let i=t.gates.length-1;i>=0;i--){
   const o=t.gates[i];if(o.s>this.cs+185||o.s<r.s-1)continue;
   this.gate(o,i);
  }
  const g=this.point(r.x,r.s,r.air+r.lift);
  const a=this.point(r.x,r.s,r.lift);
  c.globalAlpha=.38/(1+r.air*.8);
  disc(c,a.x-a.k*.14,a.y,a.k*(.5+r.air*.04),a.k*.145,this.theme.shadow);
  c.globalAlpha=1;
  if(ghost&&ghost.s>r.s-1&&ghost.s<r.s+75&&abs(ghost.s-r.s)+abs(ghost.x-r.x)>.32){
   const gp=this.point(ghost.x,ghost.s,ghost.air);
   this.rider.draw(this,ghost,gp,true);
  }
  this.rider.draw(this,r,g,false);
  this.spray(r,g);
 }
 dispose(){
  this.rider?.dispose();this.rider=null;this.pines=[];this.rock=null;this.lodge=null;this.chairs=[];this.sky.style.transform='';
 }
}
