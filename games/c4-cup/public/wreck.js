// Same local coordinates and deterministic fractures in both renderers.
// X points right, Y up and the nose is at negative Z. Distances in metres.
import * as T from './vendor/three.module.js';
const {min,max,abs,sin,cos}=Math;
const sat=x=>min(1,max(0,x));
const ease=x=>{x=sat(x);return x*x*(3-2*x)};
const tau=Math.PI*2;
const pale='#e0d6be',fibre='#9b8c74',voidColor='#0c1016',darkSteel='#39414b',machined='#959ea3';
const skin=(w,i)=>w.skin?.[i]??[w.front,w.left,w.right,w.left,w.right,w.left,w.right,w.rear][i];
// Once the supports have failed the clip separates from the steel rails.
// The jagged cutting surface is in factory coordinates so the same cut also
// removes the lamps, border trim, wheel wells and underside of the car.
export function clipReach(w,end,x=0,y=.4){
 const c=w?.collapse?.[end]||0;
 if(c<.354)return 2.55;
 const k=sat((c-.354)/.646),j=end?2:0;
 const skew=(w.frame[j]-w.frame[j+1])*.29;
 const torn=.072*sin(13*x+27*y)+.075*cos(x*24-y*4)+.044*sin(x*8-31*y);
 return 2.31-(end?1.49:1.89)*k**.79+skew*x+k*(.12*x+torn);
}
export function buckled(w){
 const a=w?.collapse;
 return a?max(a[0],a[1],a[2],a[3],.76*(w.roof||0)):0;
}
export const loseHub=(w,i)=>max(w.collapse?.[i>>1]||0,w.collapse?.[2+(i&1)]||0)>.49;
function folded(w,x,y,z,X,Y,Z){
 const a=w.collapse,side=x<0?2:3,e=z<0?0:1,f=a[e],s=a[side];
 const lateral=ease((abs(x)-.09)/.74)*ease((1.68-abs(z-.07))/1.24);
 const clip=ease((abs(z)-.19)/1.84);
 const depth=ease((buckled(w)-.46)/.54),roof=ease((y-.55)/.60);
 const bend=clip*f,door=lateral*s,tot=door+bend;
 // A pinned sill kinks the floor. The belt line and A pillars move inboard
 // together, but a distorted cage holds the far side of the opening up.
 const skew=(a[2]-a[3])*(1-ease(abs(z)/1.81));
 const pitch=(a[0]-a[1])*depth;
 const rip=.5*sin(16*z+5*x)+.31*sin(11*x+23*y)+.19*cos(y*41-x*17);
 const zMove=(e?-1:1)*min(.45,bend*.55);
 const cowl=ease((1.42-abs(z-.46))/.79);
 const roll=(.213+.08*cos(4*x+2*z)+.08*x+.087*sin(9*z-5*x))*roof*depth+.066*(w.roof||0)*roof;
 return [
   X-Math.sign(x)*(.69*door+.065*bend)+skew*.14+.099*tot*rip+roof*depth*(.12-.13*x+.17*skew),
   max(.014,Y+tot*(.135*rip+.084*sin(19*z))+.074*door-roll+depth*(.061*x-.048*z)),
   Z+zMove+.128*tot*rip+pitch*cowl*(.125+.036*sin(19*x))+.048*skew*sin(4*z)
 ];
}

export const flatDrop=x=>x>=.98?.164:x>=.6?.072+.047*(x-.6):x*.016;
export const springSag=(w,i)=>min(.095,.051*(w.springs?.[i>>1]||0)+.046*(w.suspension?.[i]||0)**2);
export function wheelPose(w,i){
 const sign=i%2?1:-1,arm=w?.suspension?.[i]||0,set=w?.frame?.[i]||0;
 const lost=w?.wheels[i]>=.98,drop=flatDrop(w?.wheels[i]||0);
 // A bent link changes toe, camber and wheelbase. A puncture alone does not.
 const toe=sign*(.23*arm+.15*set)+(i<2?.09*(w?.rack||0):0);
 return {drop,toe,camber:sign*(arm*.25+set*.105),z:(i<2?-1.235:1.22)+(i<2?1:-1)*(.092*arm+.074*set),lost};
}
export function brokenLight(w,x){
 if(!w)return false;
 const corner=skin(w,x<0?5:6),middle=skin(w,7);
 return abs(x)>.546?corner+.18*middle>.24:middle+.54*corner>.42;
}
// The covers compress over their absorbers. Rail displacement persists,
// but the glass-reinforced panels split instead of accordion-folding.
export function dent(w,x,y,z,hood=false){
 const t=abs(x),u=sat((z+1.23)/2.46),l=sat(.5+.59*x),front=z<0,i=front?0:2;
 const loss=i=>flatDrop(w.wheels[i])+springSag(w,i);
 const drop=(loss(0)*(1-l)+loss(1)*l)*(1-u)+(loss(2)*(1-l)+loss(3)*l)*u;
 const a=w.bumper,rails=w.frame;
 const crush=a?a[i]*(1-l)+a[i+1]*l:front?w.front:w.rear;
 const bend=rails?rails[i]*(1-l)+rails[i+1]*l:0;
 const end=ease((abs(z)-1.64)/.6),clip=ease((abs(z)-.49)/1.48);
 const deflection=(.102*crush*end+.165*bend*clip)*(front?1:-1);
 const corner=skin(w,i*2+(x<0?1:2)),door=skin(w,x<0?3:4);
 const inset=ease((t-.53)/.37)*ease((.82-y)/.27)*(.059*door*ease((.86-abs(z))/.67)+.064*corner*clip);
 // Rear latch release rotates the one-piece hood about its front hinge.
 const lift=hood&&!(w.collapse?.[0]>.365)?ease(((w.hood||0)-.46)/.54):0;
 const rearEdge=sat((z+2.17)/1.68);
 const hoodRise=lift*rearEdge*ease((y-.46)/.16)*(.145+.040*(1-2*l)*(skin(w,1)-skin(w,2)));
 const sag=(.042*crush+.046*bend)*end*(.45+.55*ease((.72-y)/.49));
 const intrusion=ease((door-.46)/.54)*ease((t-.52)/.28)*ease((.43-y)/.19)*ease((.84-abs(z))/.57);
 const sill=intrusion*(1-.21*cos(z*11));
 const X=x-Math.sign(x)*(inset+.116*sill),Y=max(.016,y-drop+hoodRise-sag+.059*sill),Z=z+deflection;
 return w.collapse&&buckled(w)>.012?folded(w,x,y,z,X,Y,Z):[X,Y,Z];
}

// The fracture centre, extent and rib geometry live in panel coordinates.
// Each shell section has a separate load, so a left fender strike can't
// telegraph scratches to the opposite door or windshield.
export function fractures(w){
 const out=[];
 if(!w)return out;
 function site(i,panel,u,v,rx,ry,weight=1){
  const a=w.collapse;
  if(a){
   if((i<3&&a[0]>.365)||(i>=5&&a[1]>.365))return;
   if((i===3||i===4)&&a[i-1]>.47)return;
  }
  const level=skin(w,i)*weight;
  if(level<.064)return;
  const open=level>=.65?.37+.63*ease((level-.65)/.35):0;
  out.push({panel,i,u,v,rx,ry,level,open,seed:i*7.13+panel.length*1.27});
 }
 site(0,'nose',-.032,.352,.657,.178);
 site(0,'hood',-.074,-1.619,.57,.51);
 site(7,'tail',-.018,.399,.61,.242);
 site(7,'deck',.034,1.978,.505,.198);
 for(const s of [-1,1]){
  const left=s<0,side=left?'left':'right',front=left?1:2,rear=left?5:6;
  site(front,'nose',s*.597,.344,.28,.174);
  site(front,'hood',s*.598,-1.719,.332,.433);
  site(front,side,-1.847,.391,.211,.188);
  site(left?3:4,side,left?.075:.144,.408,.506,.221);
  site(rear,side,1.876,.484,.246,.252);
  site(rear,'deck',s*.595,1.947,.254,.224);
  site(rear,'tail',s*.58,.496,.285,.258);
 }
 return out;
}
function edgeRadius(site,angle){
 const seed=site.seed;
 const door=site.i===3||site.i===4;
 // Broadside loading splits along the intrusion bar and peels a diagonal
 // strip down the door toward the sill. The two doors fracture differently.
 const skew=door?.265*sin(2*angle)*(site.i===3?1:-1)+.137*cos(3*angle+seed):.122*cos(3*angle+seed);
 return .913+skew+.134*sin(7*angle+seed)+.099*sin(11*angle-seed)+.071*cos(17*angle+seed);
}
export function splitEdge(site,t,mult=1){
 const r=edgeRadius(site,t)*site.open*mult;
 return [site.u+site.rx*cos(t)*r,site.v+site.ry*sin(t)*r];
}
function margin(site,u,v){
 const x=(u-site.u)/site.rx,y=(v-site.v)/site.ry;
 return Math.hypot(x,y)-site.open*edgeRadius(site,Math.atan2(y,x));
}

// Sparse dark separation joints with a pale strand edge and small forks.
export function fractureLines(site,draw){
 const {u,v,rx,ry,seed,level,open,panel}=site;
 const foil=panel==='tail'||panel==='nose',onSide=panel==='left'||panel==='right';
 const n=level>=.35?(foil?4:6):3;
 if(onSide||foil)for(let j=0;j<4;j++){
  const y=v+ry*.46*sin(seed+j*12),x=u+rx*.24*cos(seed+j);
  if(open&&margin(site,x,y)<0)continue;
  draw(x-rx*min(.54,level+.09),y,x+rx*min(.62,level+.11),y+.012*sin(j*17),.004+j*.001,j===2?pale:'#392f2d');
 }
 if(level<.13)return;
 for(let i=0;i<n;i++){
  const angle=tau*i/n+seed+.18*sin(56*i),a=cos(angle),b=sin(angle);
  const dist=edgeRadius(site,angle)*open;
  let x=u+a*rx*dist,y=v+b*ry*dist;
  const length=(.34+.62*level)*(.71+.22*sin(i*47+seed))*(open?(.87-.54*open):1);
  for(let j=1;j<=5;j++){
   const k=dist+length*j/5,d=.065*sin(seed+j*4+i*43);
   const X=u+rx*(a*k-b*d),Y=v+ry*(b*k+a*d);
   const gap=(level<.35?.005:foil?.013:.016)*(1-j*.145);
   draw(x,y,X,Y,gap+(.002+level*.002),j===1||j===4?pale:fibre);
   if(level>=.35)draw(x,y,X,Y,gap,voidColor);
   if(j===3&&!foil)draw(x,y,X-.11*b*rx,Y+.11*a*ry,.003,pale);
   x=X;y=Y;
  }
 }
}

// These small subassemblies are only drawn inside an open panel. The
// software path clips them to the same opening used to cut WebGL triangles.
export function internals(site,quad,high){
 const {panel,u,v,rx,ry,open}=site;
 const box=(x,y,w,h,col,z=0)=>quad(x-w/2,y-h/2,x+w/2,y+h/2,col,z);
 const width=rx*open,height=ry*open;
 box(u,v,width*2.7,height*2.7,voidColor);
 if(panel==='nose'||panel==='tail'){
  // Recessed steel backing, fractured amber honeycomb ribs and open cells.
  box(u,.357,width*2.5,.224,darkSteel,.008);
  box(u,.37,width*2.48,.158,'#362d24',.01);
  for(let j=-1;j<=1;j++)for(let k=-Math.ceil(width/.069);k<=Math.ceil(width/.069);k++){
   const x=u+.068*k+j*.026,y=.37+.045*j;
   if(abs(x-u)>width+.01||abs(y-v)>height+.02)continue;
   if(sin(k*48+site.seed+j*117)>.59)continue;
   box(x,y,.061,.043,'#c89f62',.019);
   box(x,y-.004,.048,.031,'#443525',.023);
  }
  box(u,.484,width*2.3,.021,machined,.02);
  box(u,.271,width*2.3,.015,'#79828c',.02);
 }else if(panel==='hood'){
  // Support crossmember over the radiator, upper hose and retaining clips.
  box(u,v,width*1.76,height*1.79,'#31363c',.008);
  if(high)for(let k=-8;k<=8;k++)box(u+width*k*.1,v,.013,height*1.69,'#14181f',.014);
  box(u,v+.085,width*2.35,.098,'#565e69',.022);
  box(u,v+.116,width*2.35,.019,'#bdc5bd',.025);
  box(u-.06,v,.061,height*2.3,'#15181c',.033);
  box(u-.06,v+.055,.072,.024,'#98a9b6',.037);
  box(u+.082,v+.084,.061,.054,'#b79362',.027);
 }else{
  const door=panel==='left'||panel==='right';
  box(u,v,width*2.36,.098,darkSteel,.015);
  box(u,v+.035,width*2.39,.019,machined,.023);
  box(u+.062,v,.043,height*2.29,'#464d57',.014);
  box(u+.056,v,.012,height*2.29,'#80868e',.017);
  if(door){
   box(u-.074,v+.104,width*1.4,.018,'#97332c',.022);
   box(u+.13,v+.002,.038,.046,'#acb0ac',.024);
   box(u-.075,v+.002,.026,.031,'#707779',.026);
  }
 }
}

// Laminate hangs together, the glass hatch leaves a dark opening when it goes.
export function cracks(level,left,right,draw){
 if(level<.13)return;
 const s=left>right?-1:1;
 const cx=.42*s,cy=.54;
 for(let i=0;i<5+level*8;i++){
  const a=i*2.4+.2,rx=cos(a),ry=sin(a);
  let x=cx,y=cy;
  const len=(.16+level*.52)*(.78+.18*sin(13*i));
  for(let j=1;j<=4;j++){
   const X=x+rx*len*.25+.046*sin(i*57+j),Y=y+ry*len*.25+.031*sin(i+j*21);
   if(abs(X)>.93||Y>.95||Y<.05)break;
   draw(x,y,X,Y,j===1?.009:.004);
   if(j===2&&level>.36)draw(X,Y,X-.07*ry,Y+.064*rx,.003);
   x=X;y=Y;
  }
 }
}

// Keep the factory vertex attributes untouched. Clip individual skin and trim
// triangles against the tear, interpolating UVs so a door number really splits.
function fracturedGeometry(mesh,stock,w,sites,edge){
 const {position,color,uv}=stock.attributes,S=position.array,C=color.array;
 const groups=stock.userData.panels;
 const violent=buckled(w),a=w.collapse;
 const split=sites.some(site=>site.open)||w.glass?.[1]>=.8||violent>.34;
 // Light impacts need no variable-size index buffer. Keep the normal
 // indexed mesh layout until a skin actually separates.
 const P=split?Array.from(S):S.slice(),K=split?Array.from(C):C.slice(),U=uv?(split?Array.from(uv.array):uv.array.slice()):null;
 const cut=split?new Float32Array(position.count).fill(1):null;
 const clamshell=groups.findIndex(g=>g.panel==='hood');
 const hoodStart=groups[clamshell]?.start*3,hoodEnd=groups[clamshell+1]?.start*3;
 for(let j=0;split&&j<groups.length;j++){
  const {panel,start}=groups[j],end=groups[j+1]?.start??cut.length;
  if(!panel)continue;
  if(panel==='hatch'&&(w.glass?.[1]>=.8||violent>.68)||
    (panel==='windshield'||panel==='visor')&&violent>.69||
    (panel==='doorL'||panel==='doorR')&&(violent>.74||a?.[panel==='doorL'?2:3]>.43)||
    (panel==='mirrorL'||panel==='mirrorR')&&violent>.65||
    panel==='mirrorL'&&skin(w,3)>=.65||panel==='mirrorR'&&skin(w,4)>=.65){
   cut.fill(-1,start,end);continue;
  }
  for(const site of sites){
   if(site.panel!==panel||!site.open)continue;
   const vertical=panel==='left'||panel==='right',top=panel==='hood'||panel==='deck';
   for(let i=start;i<end;i++){
    const u=S[i*3+(vertical?2:0)],v=S[i*3+(top?2:1)];
    if(abs(u-site.u)>site.rx*1.7+.18||abs(v-site.v)>site.ry*1.7+.18)continue;
    cut[i]=min(cut[i],margin(site,u,v));
   }
  }
 }
 for(let i=0;i<S.length;i+=3){
  const x=S[i],y=S[i+1],z=S[i+2],hood=i>=hoodStart&&i<hoodEnd;
  const edge=hood&&w.hood>.46&&!(a?.[0]>.365)?.22*sat(1-(x/.885)**2)*ease((z+.6)/.35):0;
  if(violent>.354){
   const retained=clipReach(w,z<0?0:1,x,y)-abs(z);
   const s=a[x<0?2:3],gap=max(abs(z-.05)-.84*ease((s-.38)/.55),.54-abs(x),y-.73);
   cut[i/3]=min(cut[i/3],retained,s>.47?gap+.044*cos(z*33+x*17-y*31):1);
  }
  const v=dent(w,x,y,z-edge,hood);
  P[i]=v[0];P[i+1]=v[1];P[i+2]=v[2];
  if(violent>.53){
   const depth=max(a[z<0?0:1]*ease(abs(z)/1.33),a[x<0?2:3]*ease(abs(x)/.72),violent*.58);
   const k=1-ease((depth-.25)/.7)*(.72+.13*cos(x*19+y*9-z*15));
   K[i]*=k;K[i+1]*=k;K[i+2]*=k;
  }
  if(split&&cut[i/3]<.21&&cut[i/3]>=0){K[i]*=.52;K[i+1]*=.52;K[i+2]*=.52}
  if(mesh.name==='Lamps'&&abs(x)>.23&&brokenLight(w,x)||
    z<-2.04&&y>.14&&y<.48&&abs(x)>.46&&skin(w,x<0?1:2)+.55*skin(w,0)>.29){
   K[i]*=.026;K[i+1]*=.026;K[i+2]*=.026
  }
 }
 const at=i=>[P[3*i],P[3*i+1],P[3*i+2]];
 const boundary=(a,b)=>{
  const t=cut[a]/(cut[a]-cut[b]),newVertex=P.length/3;
  for(let i=0;i<3;i++){
   P.push(P[3*a+i]*(1-t)+P[3*b+i]*t);
   K.push(.82*(K[3*a+i]*(1-t)+K[3*b+i]*t));
  }
  if(U)for(let i=0;i<2;i++)U.push(U[2*a+i]*(1-t)+U[2*b+i]*t);
  return newVertex;
 };
 const ids=stock.index.array,indices=split?[]:stock.index.clone();
 for(let i=0;split&&i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2];
  if(cut[a]>=0&&cut[b]>=0&&cut[c]>=0){indices.push(a,b,c);continue}
  if(cut[a]<0&&cut[b]<0&&cut[c]<0)continue;
  const keep=[],border=[];
  for(let j=0;j<3;j++){
   const m=ids[i+j],n=ids[i+(j+1)%3];
   if(cut[m]>=0)keep.push(m);
   if((cut[m]<0)!==(cut[n]<0)){
    const intersection=boundary(m,n);keep.push(intersection);border.push(intersection)
   }
  }
  for(let j=2;j<keep.length;j++)indices.push(keep[0],keep[j-1],keep[j]);
  if(mesh.name==='Clamshell'&&border.length===2)edge(at(border[0]),at(border[1]),i);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(P,3));
 g.setAttribute('color',new T.Float32BufferAttribute(K,3));
 if(U)g.setAttribute('uv',new T.Float32BufferAttribute(U,2));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

// Shared wreck hardware. The shell is cut first, then the two renderers
// expose the same folded rails, bulkheads, V8, rear carrier and cage. All
// cross-sections are generated in local metres, including the torn edges.
export function wreckage(w,paint,face,high=false,accent=pale,includeFloor=true){
 const a=w?.collapse,load=buckled(w);
 if(load<.354)return;
 const steel='#555c63',lit='#a5aaac',dark='#272b30',soot='#171a20',rust='#77462e';
 function beam(A,B,r,c=steel,glint=lit){
  const ax=B[0]-A[0],ay=B[1]-A[1],az=B[2]-A[2],l=Math.hypot(ax,az)||1;
  const n=[az/l*r,0,-ax/l*r],q=l>.0001&&abs(ay)<l*2?[0,r,0]:[0,0,r];
  if(abs(ay)>l*2||ax===0&&az===0){n[0]=r;n[2]=0;q[1]=0;q[2]=r}
  const pt=(p,s,t)=>[p[0]+s*n[0]+t*q[0],p[1]+s*n[1]+t*q[1],p[2]+s*n[2]+t*q[2]];
  face(pt(A,-1,-1),pt(B,-1,-1),pt(B,-1,1),pt(A,-1,1),c);
  face(pt(A,1,-1),pt(B,1,-1),pt(B,1,1),pt(A,1,1),c);
  face(pt(A,-1,1),pt(B,-1,1),pt(B,1,1),pt(A,1,1),glint);
  if(high){
   face(pt(A,-1,-1),pt(B,-1,-1),pt(B,1,-1),pt(A,1,-1),dark);
   face(pt(B,-1,1),pt(B,-1,-1),pt(B,1,-1),pt(B,1,1),dark)
  }
 }
 // A canted block with separate faces for the cap, sides and ends.
 function casework(x,y,z,rx,ry,rz,tilt,c,top,front){
  const p=(i,j,k)=>[x+i*rx-j*ry*tilt,y+j*ry+i*rx*tilt,z+rz*k];
  for(const s of [-1,1]){
   face(p(s,-1,-1),p(s,1,-1),p(s,1,1),p(s,-1,1),c);
   face(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),front)
  }
  face(p(-1,1,-1),p(1,1,-1),p(1,1,1),p(-1,1,1),top);
  face(p(-1,-1,-1),p(1,-1,-1),p(1,-1,1),p(-1,-1,1),soot)
 }
 const cell=(x,y,z)=>dent(w,x,y,z);
 // The floor rails and exhaust are revealed when a rollover exposes
 // the underside. Truncate the pipes with the rest of each torn clip.
 if(includeFloor){
  const lower=(x,z)=>{
   const f=cell(x,.107,z);
   f[1]=max(.011,f[1]-.03);
   return f
  };
  const nose=-min(1.68,clipReach(w,0)-.1),tail=min(1.78,clipReach(w,1)-.1);
  for(const s of [-1,1]){
   const f=lower(.58*s,nose),m=lower(.55*s,.13),r=lower(.58*s,tail);
   beam(f,m,.043,darkSteel,steel);beam(m,r,.043,darkSteel,steel);
   const exhaust=(z,j)=>lower((.188+.098*j)*s,z);
   const front=exhaust(nose,1),bend=exhaust(-.21,0),back=exhaust(.65,0);
   beam(front,bend,.029,steel,lit);beam(bend,back,.027,machined,steel);
   beam(back,exhaust(tail,2),.029,steel,machined)
  }
  for(const z of [nose+.115,.53,tail-.112])beam(lower(-.615,z),lower(.615,z),.033,steel,darkSteel);
 }
 if(load>.69){
  // No dark opaque plane in place of the glass. A recessed cockpit and
  // bent tube intersections are visible through the screen and rear light.
  const hoop=(s,t)=>cell(s*.625,1.114,t?.776:.251);
  const low=(s,t)=>cell(s*.72,.59,t?1.023:-.323);
  for(const end of [0,1]){
   const s=end?1:-1;
   const l=low(-1,end),r=low(1,end),u=hoop(-1,end),v=hoop(1,end);
   face(l,r,v,u,'#0c1016');
   const knee=cell(.083*s,1.088,.23+.53*end);
   beam(u,knee,.023);beam(knee,v,.022);
   for(const k of [-1,1]){
    const A=low(k,end),B=hoop(k,end);
    A[2]+=.061*s;B[2]+=.021*s;
    beam(A,B,.028,dark,steel);
    const cross=hoop(-k,end);cross[2]+=.022*s;
    beam(A,cross,.017,steel,lit)
   }
   for(let i=0;i<12;i++){
    const t=i/12,p=(j,f)=>[u[0]+j*(v[0]-u[0]),u[1]+j*(v[1]-u[1])-f,u[2]+j*(v[2]-u[2])+s*(.032+.18*f)];
    const b=p(t+.05,.013+.067*(.5+.5*sin(56*i+s)));
    face(p(t,0),p(t+1/12,0),b,b,i%2?'#a0b5b9':'#465563')
   }
  }
  for(const s of [-1,1]){
   const A=hoop(s,0),B=hoop(s,1);
   beam(A,B,.021,steel);
   // The fiberglass over the B pillar remains wrapped around the hoop.
   const flange=(p,dx,dy,dz)=>[p[0]+dx*s,p[1]+dy,p[2]+dz];
   const C=flange(B,.091,-.2,.122),D=flange(B,.151,-.342,.029);
   const E=flange(A,.048,.07,-.09),F=flange(B,.078,.075,.053);
   face(flange(A,.04,0,0),E,F,flange(B,.044,-.017,.02),paint);
   face(F,flange(B,.035,.013,-.067),C,D,paint);
   beam(F,C,.01,rust,pale);beam(D,C,.011,darkSteel,lit);
   face(flange(B,.062,.061,-.014),flange(B,.067,.079,.015),
    flange(B,.133,-.241,.036),flange(B,.1,-.198,.006),accent);
   face(A,B,low(s,1),low(s,0),voidColor)
  }
 }
 // The wheels and hubs can depart with the outboard ends of the links.
 // The remaining hinged sections are still attached at the sill.
 for(const s of [-1,1]){
  const k=a[s<0?2:3];
  if(k<=.47)continue;
  const p=(x,y,z)=>cell(s*x,y,z);
  const chink=ease((k-.47)/.53);
  for(let j=0;j<8;j++){
   const f=j*.195-.717,g=f+.195;
   face(p(.684,.22,f),p(.684,.22,g),p(.684,.78,g),p(.684,.78,f),j%3?soot:dark);
   const h=.255+(.10*sin(23*f)+.095)*chink;
   face(p(.755,h,f),p(.755,h+.05,g),p(.754,h+.108,g),p(.735,h+.077,f),j%2?steel:rust)
  }
  for(const [l,r] of [[.242,.698],[.701,.255],[.221,.235]]){
   const A=p(.834,l,-.683),B=p(.83,r,.767),C=p(.787,(l+r)/2+.051*chink,.04);
   beam(A,C,.028,steel);beam(C,B,.031,dark,'#7d8788')
  }
  const A=p(.88,.18,-.454),B=p(.89,.266,.323),C=p(.94,.161,.48);
  C[0]+=.18*s;C[1]=.03;
  face(A,B,C,p(.955,.104,-.12),paint);beam(A,C,.009,rust,pale);
  const flap=(t,u)=>{
   const z=-.56+t*.905,skin=p(.892,.578-.161*t+.063*u,z);
   const left=p(.914,.541+.106*u,-.56),right=p(.831,.388+.133*u,.345);
   skin[1]=.27*skin[1]+.73*(left[1]*(1-t)+right[1]*t);
   skin[0]+=s*(.067+.034*sin(t*21)+.069*t*u);
   skin[1]+=.071*sin(8*t+s)+.078*u-.141*t*t*chink;
   skin[2]+=.086*sin(t*6.21+1.6)*chink;
   return skin;
  };
  beam(flap(0,.24),p(.693,.451,-.49),.026,dark,steel);
  face(flap(.02,.128),flap(.204,.12),A,A,paint);
  face(flap(.81,.15),B,flap(1,.04),flap(.956,.91),paint);
  for(let j=0;j<6;j++){
   const f=j/6,g=f+1/6;
   face(flap(f,0),flap(f,1),flap(g,1),flap(g,0),paint);
   const tag=u=>{const h=flap(u,.28);h[0]+=.005*s;return h};
   if(j!==4)beam(tag(f),tag(g),.011,accent,accent);
   if(j%3!==1)beam(flap(f,1),flap(g,1),.007,dark,pale)
  }
 }
 for(const end of [0,1]){
  const c=a[end];if(c<=.365)continue;
  const dir=end?1:-1,t=sat((c-.365)/.635),ripped=ease((t-.015)/.43);
  const extreme=ease((c-.686)/.314);
  const z=dir*(1.89-(end?.52:.675)*t**.7-.156*extreme);
  const base=dir*(end?.8:.335),y=.385-.145*extreme;
  const dx=.183*extreme*(end?-1:1)+.143*(a[2]-a[3]);
  const rear=!!end;
  // A dark, strongly tilted firewall closes the sheared end of the shell.
  const cap=(x,u)=>{
   const h=.122+.58*u;
   return cell(x,h,dir*(clipReach(w,end,x,h)-.005));
  };
  for(let j=0;j<10;j++){
   const x=.17*j-.85,n=x+.17;
   const A=cap(x,.06),B=cap(n,.06),C=cap(n,1),D=cap(x,1);
   face(A,B,C,D,j%3?soot:dark);
   face(A,B,[0,.16,base],[0,.16,base],soot);
   if(j%3!==1){
    const E=[D[0]+.065*sin(j*34),D[1]+.067+.093*sin(37*j),D[2]+dir*.143];
    face(D,C,E,E,j%2?paint:fibre);
    beam(D,E,.006,darkSteel,pale)
   }
  }
  // Longitudinal box sections kink at different stations. End segments
  // diverge instead of telescoping into the centre of the car.
  for(const k of [-1,1]){
   const A=cell(k*.61,.273,base),B=[k*(.482+.084*t)+dx,y-.066+.12*k*t,z*.72];
   const C=[k*(.575+.14*t),max(.087,y-.075+k*.157*t),z+dir*.1*k];
   beam(A,B,.078,dark,'#677179');beam(B,C,.064,'#464b51','#919a9a');
   beam(C,[C[0]+.082*k,C[1]+.09,C[2]-.076*dir],.032,dark,lit);
   const J=[k*.78,y+.125+.106*k*t,z*.77];
   beam(B,J,.022,steel,lit);beam(A,J,.021,dark,steel);
   const outer=cell(.865*k,.645,dir*min(clipReach(w,end,.87*k,.645)-.023,1.49));
   const tip=[J[0]+k*.188*t,J[1]+.165*max(0,sin(5*c+k)),J[2]+.145*dir];
   const trim=[C[0]+k*.122*t,C[1],C[2]-.123*dir];
   face(outer,J,tip,tip,paint);
   face(outer,J,C,trim,k>0?darkSteel:paint);
   beam(outer,tip,.009,steel,pale);
   for(let i=0;i<3;i++){
    const X=[tip[0]-.085*i*k,tip[1]+.043*sin(51*i),tip[2]+.093*cos(27*i)];
    const Y=[C[0]-.129*i*k,C[1]+.083+.11*sin(17*i),C[2]+.097*sin(61*i)];
    face(J,X,Y,J,i%2?paint:'#373435');
   }
  }
  const leg=dir*(abs(z)-.064);
  beam([-.56,y-.14,leg],[.62,y-.12+.14*t,leg+dir*.13],.058,darkSteel,steel);
  if(!ripped)continue;
  if(!rear){
   // Front accessory drive, two angled banks with four exhaust runners per
   // side, the ribbed plenum and a displaced radiator hung on its top hose.
   const mid=z+.308+.12*extreme;
   const A=y-.007+.065*t;
   casework(dx,A,mid,.25,.215,.321,-.08-.23*t,'#3d3935','#4d545c','#24262a');
   for(const k of [-1,1]){
    const x=dx+.244*k-extreme*.087,Y=A+.18-.123*k*t;
    casework(x,Y,mid,.118,.077,.283,-.44*k-.19*t,'#323033','#858789','#494b4e');
    if(high||k<0)for(let j=0;j<3;j++){
     const i=j-1;
     beam([x+.04*k+i*.05,Y+.086-.024*i*k,mid-.269],[x+.04*k+i*.05,Y+.086-.024*i*k,mid+.267],.009,steel,'#b1b0a6')
    }
    for(let j=0;j<4;j++){
     const l=mid+j*.118-.187;
     const u=[x+k*.116,Y-.044,l],v=[x+k*.19,Y-.099,l+.033*sin(j)],q=[x+k*.192,Y-.208,l+.08];
     beam(u,v,.026,rust,'#a2866b');beam(v,q,.023,dark,steel)
    }
   }
   casework(dx+.049,A+.277,mid,.144,.057,.217,-.25*t,darkSteel,'#797c7b',steel);
   for(let j=-3;j<=3;j++){
    const Z=mid+.054*j;
    beam([dx-.089,A+.341+.035*t,Z],[dx+.189,A+.341-.035*t,Z],.009,'#50535a','#a7aaa8')
   }
   for(const [x,h,r] of [[0,-.069,.093],[-.16,.105,.068],[.134,.103,.079]]){
    for(const [rad,f] of [[r,'#111316'],[r*.61,steel],[r*.215,lit]]){
     if(!high&&rad<r*.4)continue;
     const n=high?14:8,pt=i=>[dx+x+rad*cos(i*tau/n),A+h+rad*sin(i*tau/n),mid-.335-r+rad];
     const hub=[dx+x,A+h,mid-.335-r+rad];
     for(let j=0;j<n;j+=2)face(hub,pt(j),pt(j+1),pt(j+2),f)
    }
   }
   // Displaced ignition leads and short, torn pieces of the inner wings.
   for(const k of [-1,1]){
    const P=[dx-.061,A+.322,mid+.063],Q=[dx+k*.216-.054,A+.323-.104*k*t,mid-.067];
    const U=[dx+k*.242-.091,A+.236-.104*k*t,mid-.262];
    beam(P,Q,.014,soot,steel);beam(Q,U,.016,soot,dark);
    for(let j=0;j<(high?3:1);j++){
     const wire=j===1?'#c18547':'#7e231d';
     const G=[dx+k*.206,A+.25-k*.093*t,mid+.22-j*.11],V=[dx+k*.326,A+.278-k*.11*t,mid+.14-j*.138];
     beam(G,V,.009,wire,wire);beam(V,[V[0]+k*.04,V[1]-.177,V[2]-.08],.007,dark,wire)
    }
    const strut=[k*.581,y+.108*k+.059,z+.264],tip=[k*.727,y+.249-k*.085,z+.17];
    const wing=[k*.596,y+.201,z+.553],lip=[k*.87,y+.092,z+.55];
    face(wing,lip,tip,strut,paint);
    face(wing,[wing[0]+.118*k,wing[1]+.075,wing[2]-.124],lip,lip,rust);
    beam(lip,tip,.013,dark,lit);beam(wing,tip,.011,dark,pale);
    beam([k*.51,y-.085,z],strut,.038,darkSteel,lit);
    beam(strut,[dx+.283*k,A+.029,mid+.09],.031,darkSteel,steel)
   }
   const hose=[dx+.024,A+.295,mid-.19],elbow=[dx-.18,A+.354,mid-.38];
   beam(hose,elbow,.029,soot,dark);beam(elbow,[-.391,y+.056,z-.05],.031,soot,dark);
   // Hanging, diagonally torn piece of radiator core.
   const rib=(i,j)=>[-.551+(.605-.301*t)*i,y+.128*i+(.261-.088*t)*j-.167+.083*sin(6*i)*t,
     z-.078+.14*j-.141*i+.21*t*sin(i*3)];
   for(let n=0;n<9;n++){
    const f=n/9,g=f+1/9,lost=t>.56&&n>6;
    if(!lost)face(rib(f,0),rib(g,0),rib(g,1),rib(f,1),darkSteel);
    beam(rib(f,0),rib(f,.94),.008,soot,steel);
    beam(rib(f,1),rib(g,1),.022,steel,lit)
   }
   beam(rib(0,.94),[-.51,y+.011,z+.193],.045,steel,lit);
   beam(rib(1,1),[.45,y+.234*t,z+.058],.024,darkSteel,steel)
  }else{
   // Rear differential, transverse spring, displaced links and exhaust.
   const mid=z-.264;
   casework(dx,y-.051,mid,.196,.127,.235,.16,darkSteel,steel,'#484949');
   for(let j=-3;j<=3;j++)beam([dx+j*.041,y-.14,mid+.246],[dx+j*.041,y+.039,mid+.246],.012,dark,steel);
   for(const k of [-1,1]){
    beam([dx,y-.061,mid],[.615*k,y-.14+.082*k,mid+.104*k],.038,darkSteel,steel);
    beam([dx,y-.108,mid+.077],[.63*k,y-.018,mid+.157*k],.023,rust,'#ad9273');
    const tip=[k*.431,y-.093,z+.095*k];
    beam([.32*k,y-.09,mid-.245],tip,.058,steel,lit);
    beam(tip,[tip[0]+k*.119,tip[1]+.061,tip[2]+.13],.053,darkSteel,steel);
    beam([.714*k,y+.181,base],[.095*k,y+.107,mid],.03,darkSteel,lit)
   }
   casework(dx-.08,y+.13,mid-.08,.29,.096,.16,.12+t*.22,dark,'#474f51',soot);
   for(const k of [-1,1]){
    const strap=(l,h)=>[dx-.109+.187*k,y+.249+.058*k-.106*h,mid+l*.172-.084];
    beam(strap(-1,0),strap(1,0),.021,steel,lit);
    beam(strap(1,0),strap(1,1.79),.019,darkSteel,steel)
   }
   // A twisted corner of the rear fascia still bears a broken lamp bezel.
   const tab=(u,v)=>[.113+.51*u+.128*v,y+.169+.229*v-.137*u+.041*sin(5*u),z-.085-.106*v+.119*sin(u*3)];
   for(let i=0;i<6;i++){
    const l=i/6,h=l+1/6;
    const rim=x=>tab(x,1+.157*sin(x*21));
    face(tab(l,0),tab(h,0),rim(h),rim(l),paint);
    beam(rim(l),rim(h),.009,steel,pale)
   }
   const lens=(i,r,off)=>{
    const t=tau*i/12,p=tab(.6+r*cos(t),.56+2*r*sin(t));
    p[2]+=.038+off;return p
   };
   for(let j=0;j<12;j++){
    face(lens(j,.215,0),lens(j+1,.215,0),lens(j+1,0,0),lens(j,0,0),soot);
    if(j<7)beam(lens(j,.161,.01),lens(j+1,.161,.01),.019,'#9a1e16','#d94224')
   }
   beam(tab(.02,.11),[.047,y-.102,z],.026,darkSteel,lit);
   beam(tab(.99,.19),[.627,y-.089,z],.036,darkSteel,steel);
   const lineA=[dx-.251,y+.152,mid-.11],lineB=[dx-.41,y+.255,mid+.119];
   beam(lineA,lineB,.03,dark,steel);beam(lineB,[-.66,y+.056,mid+.166],.026,dark,lit)
  }
 }
}

function damageLayer(w,body,parts,sites){
 const verts=[],cols=[],color=new T.Color();
 const tri=(a,b,c,f)=>{
  color.set(f);verts.push(...a,...b,...c);for(let i=0;i<3;i++)cols.push(color.r,color.g,color.b)
 };
 function face(a,b,c,d,f){tri(a,b,c,f);tri(a,c,d,f)}
 function line(a,b,r,f){
  const u=new T.Vector3(...a),v=new T.Vector3(...b),n=v.clone().sub(u).normalize();
  const q=new T.Vector3(abs(n.y)>.93?1:0,abs(n.y)>.93?0:1,0).cross(n).normalize().multiplyScalar(r);
  const h=q.clone().cross(n);
  for(const k of [q,h])face(u.clone().add(k).toArray(),u.clone().sub(k).toArray(),
    v.clone().sub(k).toArray(),v.clone().add(k).toArray(),f)
 }
 function edge(a,b,i){
  const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=(a[2]+b[2])*.5;
  const a1=[a[0]*.95,a[1]-.037,a[2]*.977],b1=[b[0]*.95,b[1]-.037,b[2]*.977];
  face(a,b,b1,a1,i%4?darkSteel:fibre);
  line(a,b,.004+(i%7)*.00072,i%3?pale:fibre);
  if(i%5===0)tri(a,b,[x+sin(i)*.047,y+.023,z+cos(i)*.034],pale)
 }
 for(const [obj,stock] of parts){
  obj.geometry=fracturedGeometry(obj,stock,w,sites,edge)
 }
 // The clamshell sits on its forward hinges. A popped latch leaves a
 // continuous dark reveal at the cowl and a widening gap above each fender.
 if(w.hood>.46&&!(w.collapse?.[0]>.365)){
  for(const end of [-1,0,1]){
   const at=(t,raised)=>{
    const x=end||t*2-1,z=end?-2.17+t*1.92:-.25-.22*(1-x*x);
    const p=body.top(x,z);
    return dent(w,p[0],p[1]-(raised?0:.028),p[2],raised)
   };
   for(let i=0;i<16;i++){
    const u=i/16,v=(i+1)/16,a=at(u,true),b=at(v,true);
    face(a,b,at(v,false),at(u,false),voidColor);
    line(a,b,.006,darkSteel)
   }
  }
 }
 // Map a two-dimensional cut back onto the exact curves of each panel.
 for(const site of sites){
  const {panel,open}=site;
  const top=panel==='hood'||panel==='deck',vertical=panel==='left'||panel==='right';
  const sign=panel==='left'||panel==='nose'?-1:1;
  function surface(u,v,depth=.012){
   if(top){
    const z=max(-2.18,min(2.23,v)),x=max(-.862,min(.862,u));
    const p=body.top(x/body.profile(z)[0],z);
    return dent(w,p[0],p[1]+depth,p[2],panel==='hood')
   }
   if(vertical){
    const z=max(-2.03,min(2.096,u)),y=max(.129,min(body.profile(z)[1]-.068,v));
    const p=body.face(sign,z,y);return dent(w,p[0]+sign*depth,y,p[2]);
   }
   return dent(w,...body.end(sign,max(-.832,min(.832,u)),max(.122,min(sign<0?.511:.77,v)),depth))
  }
  if((site.i===3||site.i===4)&&site.level>=.5){
   const d=ease((site.level-.5)/.5);
   // Delaminated rocker cover exposes a kicked-up section of metal sill.
   const point=(z,y,depth)=>surface(z,y,depth);
   for(let j=0;j<10;j++){
    const a=j*.143-.645,b=a+.143;
    const seam=z=>.147+d*(.046+.035*sin(9*z+site.seed)+.035*cos(19*z));
    const x=point(a,seam(a),.029),y=point(b,seam(b),.029);
    face(x,y,point(b,.111,.034),point(a,.111,.034),j%3?darkSteel:'#575f69');
    line(x,y,.007,fibre)
   }
   if(d>.23){
    const a=point(-.63,.152,.039),b=point(.086,.176,.069),c=point(.025,.135,.123),e=point(-.592,.135,.036);
    c[1]=.042;e[1]=.113;
    face(a,b,c,e,body.base);line(c,e,.012,darkSteel);line(b,c,.006,pale)
   }
  }
  if(open){
   internals(site,(l,b,r,t,f,off)=>{
    const pt=(x,y)=>surface(x,y,off-.067);
    face(pt(l,b),pt(l,t),pt(r,t),pt(r,b),f);
   },body.detailed);
   // Jagged, tethered lower lip of the flexible fascia.
   if(!vertical&&!top&&open>.54){
    const a=surface(site.u-.22*open,.184,.021),b=surface(site.u+.18*open,.217,.021);
    const c=surface(site.u+.088*open,.126,.118),d=surface(site.u-.14*open,.135,.094);
    c[1]=.027;d[1]=.067;
    face(a,b,c,d,body.base);line(c,d,.008,fibre);line(a,b,.006,pale);
   }
  }
  fractureLines(site,(x,y,X,Y,h,f)=>{
   if(open&&margin(site,(x+X)/2,(y+Y)/2)<-.045)return;
   const offset=f===voidColor?.021:.018;
   line(surface(x,y,offset),surface(X,Y,offset),h,f);
  })
 }
 for(const sign of [-1,1]){
  const front=sign<0;
  const glass=(u,v,offset=.011)=>{
   const p=front?body.near(u,v):body.far(u,v);
   return dent(w,p[0],p[1]+offset,p[2]+max(0,offset)*sign*.6)
  };
  const load=w.glass?.[front?0:1]??(front?w.front:w.rear);
  if((!front&&w.collapse?.[1]>.39)||buckled(w)>.69){
   // The exposed cage and bulkhead below replace the glass.
  }else if(!front&&load>=.8){
   const recess=(u,v)=>glass(u,v,-.115*(1-v)-.008);
   for(let i=0;i<12;i++){
    const a=i/6-1,b=(i+1)/6-1;
    face(recess(a,0),recess(b,0),recess(b,1),recess(a,1),voidColor);
    face(recess(a,0),recess(b,0),glass(b,0,0),glass(a,0,0),darkSteel);
    tri(glass(a,1),glass(b,1),glass(b-.025,.937+.055*cos(i*36)),i%2?'#a6c9d1':'#385568')
   }
   for(const k of [-1,1]){
    face(glass(k,0,0),glass(k,1,0),recess(k,1),recess(k,0),darkSteel);
    const a=glass(k*.76,.066,-.057),b=glass(-k*.76,.91,-.008);
    line(a,b,.022,'#767e85');line(a,b,.008,machined)
   }
  }else cracks(load,w.left,w.right,(x,y,u,v,h)=>line(glass(x,y),glass(u,v),h,'#c2d1d7'));
  // An exposed brake disc remains in the wheel well if the wheel comes off.
  for(let i=sign<0?0:1;i<4;i+=2){
   const pose=wheelPose(w,i);
   if(!pose.lost||loseHub(w,i))continue;
   const z=pose.z,y=.335-flatDrop(1);
   for(const [r,depth,shade] of [[.164,.79,'#303338'],[.144,.801,'#9e9991'],[.08,.812,'#575558'],[.038,.822,'#12141c']]){
    const point=a=>[depth*sign,y+sin(a)*r,z+cos(a)*r];
    for(let j=0;j<20;j++)tri([depth*sign,y,z],point(j*Math.PI/10),point((j+1)*Math.PI/10),shade)
   }
   const part=(p,q)=>[sign*.828,y+p,z+q];
   face(part(-.056,.084),part(.09,.084),part(.08,.146),part(-.064,.141),'#922715');
  }
 }
 wreckage(w,body.base,face,body.detailed,body.accent);
 if(!verts.length)return null;
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));geom.setAttribute('color',new T.Float32BufferAttribute(cols,3));
 const layer=new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 layer.name='Exposed structure';return layer;
}
// Only a flat tire needs a private copy of the rim/tire mesh. Apply the
// contact patch opposite gravity as it rotates and preserve the alloy rim.
function puncture(wheel,stock,drop){
 if(!drop){
  if(wheel.geometry!==stock){wheel.geometry.dispose();wheel.geometry=stock}
  return
 }
 if(wheel.geometry===stock){
  wheel.geometry=stock.clone();
  wheel.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
 }
 const source=stock.attributes.position.array,attr=wheel.geometry.attributes.position;
 const p=attr.array,cs=cos(wheel.rotation.x),sn=sin(wheel.rotation.x),limit=.335-drop;
 p.set(source);
 for(let i=0;i<p.length;i+=3){
  const y=cs*p[i+1]-sn*p[i+2];
  if(y>-.225)continue;
  const offset=max(0,-limit-y);
  p[i]+=Math.sign(p[i])*.035*ease((-.225-y)/.087);
  p[i+1]+=cs*offset;p[i+2]-=sn*offset;
 }
 attr.needsUpdate=true;
}

function signature(w){
 if(!w)return '';
 const fields=[w.skin||[w.front,w.rear,w.left,w.right],w.bumper,w.suspension,w.frame,w.springs,w.glass,w.collapse];
 let key='';
 for(const field of fields)if(field)for(const x of field)key+=String.fromCharCode(Math.round(x*1000));
 // Rolling rub gradually wears a tire. Only rebuild panel meshes when
 // ground clearance changes visibly, or a wheel is removed or replaced.
 for(const x of w.wheels)key+=String.fromCharCode(x>=.98?9:x>=.6?5+Math.floor((x-.6)*10):Math.floor(x*5));
 key+=String.fromCharCode(Math.round((w.hood||0)*100),Math.round((w.roof||0)*100));
 return /[^\0]/.test(key)?key:''
}
export function bodyDamage(car,wheels,body){
 const stock=wheels[0].geometry;
 const parts=car.children.filter(x=>['Clamshell','Trim','Glass','Lamps'].includes(x.name)).map(obj=>[obj,obj.geometry]);
 let last='',layer=null;
 return (w,speed,steer,brake,dt)=>{
  const code=signature(w);
  if(code!==last){
   last=code;
   const length=w?.collapse?1-.188*(w.collapse[0]+w.collapse[1]):1;
   car.userData.shadowLength=length;
   car.userData.contactShadow.scale.y=length;
   if(layer){layer.removeFromParent();layer.geometry.dispose();layer.material.dispose();layer=null}
   for(const [obj,factory] of parts)if(obj.geometry!==factory){obj.geometry.dispose();obj.geometry=factory}
   if(code){layer=damageLayer(w,body,parts,fractures(w));if(layer)car.add(layer)}
  }
  for(let i=0;i<4;i++){
   const wheel=wheels[i],v=w?.wheels[i]||0,sign=i%2?1:-1,pose=wheelPose(w,i);
   wheel.visible=!pose.lost;
   wheel.position.y=.335-pose.drop;wheel.position.z=pose.z;
   wheel.scale.set(sign,1,1);
   wheel.rotation.y=(i<2?-steer*.465:0)-pose.toe;
   wheel.rotation.x=!w&&!speed?0:(wheel.rotation.x-speed*dt/(.335-pose.drop))%(Math.PI*2);
   wheel.rotation.z=pose.camber;
   puncture(wheel,stock,v>=.6&&v<.98?pose.drop:0);
  }
 };
}

// Debris stays in world space. Both renderers share the ballistic bodies,
// including actual tumbling tire/rim assemblies and the broken composite skins.
// A pile-up costs at most two additional WebGL draws.
const CAP=220, HARD_CAP=28, FACES=72;
const rnd=Math.random,centered=()=>2*rnd()-1,tint=new Map();
function rgb(hex){
 if(!tint.has(hex))tint.set(hex,new T.Color(hex));
 return tint.get(hex)
}
function sprites(scene){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
 for(const [stop,alpha] of [[0,1],[.22,.94],[.52,.68],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
 c.fillStyle=g;c.fillRect(0,0,64,64);
 const batch=(count,soft)=>{
  const geo=new T.BufferGeometry(),idx=[];
  for(let i=0;i<count;i++){const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3)}
  geo.setIndex(idx);geo.setDrawRange(0,0);
  const fields=[['position',3],['color',soft?4:3]];
  if(soft)fields.push(['uv',2]);
  for(const [key,n] of fields)geo.setAttribute(key,new T.BufferAttribute(new Float32Array(count*4*n),n).setUsage(T.DynamicDrawUsage));
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:soft,depthWrite:!soft,side:T.DoubleSide,map:soft?new T.CanvasTexture(canvas):null});
  const mesh=new T.Mesh(geo,mat);
  mat.forceSinglePass=true;mesh.frustumCulled=false;mesh.renderOrder=soft?4:1;mesh.visible=false;scene.add(mesh);
  return mesh
 };
 return {mesh:batch(CAP+HARD_CAP,true),solids:batch(HARD_CAP*FACES,false)}
}

// Loose body sections carry the donor car's paint. Torn edges expose a pale
// laminate and the reverse side keeps its dark backing. Local Y is the normal.
function loosePart(type,paint,accent){
 const vertices=[],faces=[];
 const point=(x,y,z)=>{vertices.push(new T.Vector3(x,y,z));return vertices.length-1};
 const quad=(col,a,b,c,d=c,side=0)=>faces.push({col:rgb(col),ids:[a,b,c,d],side});
 const rect=(col,l,r,a,b,h)=>quad(col,point(l,h,a),point(r,h,a),point(r,h,b),point(l,h,b),1);
 const rubber=0x171a20,alloy=0x939ba6,core=0x2f363f;
 if(type==='wheel'){
  const n=14,ring=(rad,h)=>Array.from({length:n},(_,j)=>point(rad*cos(tau*j/n),h,rad*sin(tau*j/n)));
  const a=ring(.329,-.122),b=ring(.329,.122),r=ring(.223,.127),s=ring(.223,-.127),top=point(0,.129,0),bottom=point(0,-.129,0);
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   quad(i%3?rubber:0x26282d,a[i],b[i],b[j],a[j]);
   quad(0x101218,b[i],r[i],r[j],b[j]);quad(rubber,a[i],s[i],s[j],a[j]);
   quad(i%2?alloy:core,r[i],r[j],top);quad(i%2?core:0x59616b,s[i],s[j],bottom);
  }
 }else{
  const bumper=type==='bumper'||type==='tail',door=type==='door',hood=type==='hood',beam=type==='rail';
  const l=bumper?.84:door?.61:hood?.73:beam?.54:.22+rnd()*.27;
  const d=bumper?.16:door?.278:hood?.64:beam?.065:.13+rnd()*.13;
  const h=beam?.057:bumper?.085:.029;
  const outline=[[-.91,-.94],[.50,-1],[.65,-.75],[.88,-.99],[1,.12],[.91,.8],[.51,.91],[.33,.71],[.18,.93],[-.63,.92],[-1,.54],[-.88,.21],[-1,-.12]];
  const up=[],down=[];
  for(const [u,v] of outline){
   const bow=(u<-.6?-.14:u>.75?.11:.02)*l;
   up.push(point(u*l,h+bow,v*d));down.push(point(u*l,-h+bow,v*d))
  }
  const hub=point(0,h+.02*l,0),inner=point(0,-h+.02*l,0);
  for(let i=0;i<up.length;i++){
   const j=(i+1)%up.length;
   quad(beam?alloy:paint,hub,up[i],up[j],up[j],1);
   quad(core,inner,down[j],down[i],down[i],-1);
   quad(beam||bumper?0x666e75:i%2?0xc0a679:0xe5dcca,down[i],up[i],up[j],down[j]);
  }
  const high=h+.02*l+.006;
  if(hood||door){
   for(const side of [-1,1])rect(accent,side*.04*l,side*.24*l,-.88*d,.80*d,high);
   if(door)rect(rubber,.30,.46,-.14,-.107,high+.017)
  }else if(bumper){
   rect(rubber,-.45,.48,-.108,.10,high);
   for(const side of [-1,1]){
    rect(type==='tail'?0xef2420:0xff952b,side*.29,side*.43,-.045,.012,high+.01);
    rect(accent,side*.034,side*.12,-.11,.1,high+.01)
   }
  }else if(!beam)rect(accent,-l*.29,.05,-d*.84,d*.83,high)
 }
 return {vertices,faces,world:vertices.map(()=>new T.Vector3())}
}
const tumble=new T.Euler(),turnPart=new T.Quaternion(),levelPart=new T.Quaternion(),upPart=new T.Vector3(0,1,0);
function advanceBody(p,dt){
 if(p.asleep)return;
 const wheel=p.kind==='wheel',v=p.vel,a=p.position;
 // Substep very long display frames to keep the small parts above the road.
 for(let left=dt;left>0;left-=1/40){
  const step=min(1/40,left);
  v.y-=step*9.81;v.multiplyScalar(Math.exp(-step*(wheel?.19:.49)));
  a.addScaledVector(v,step);
  p.rot.x+=p.spin.x*step;p.rot.y+=p.spin.y*step;p.rot.z+=p.spin.z*step;
  turnPart.setFromEuler(tumble.set(p.rot.x,p.rot.y,p.rot.z,'YXZ'));
  p.q.copy(p.base).multiply(turnPart);
  if(p.track){
   const track=p.track,prior=track.at(p.s);
   p.s+=(a.x-prior.x)*sin(prior.heading)-(a.z-prior.z)*cos(prior.heading);
   const t=track.at(p.s),x=cos(t.heading),z=sin(t.heading);
   const lateral=(a.x-t.x)*x+(a.z-t.z)*z,side=Math.sign(lateral);
   const edge=track.width*.5+4.5-p.width,depth=abs(lateral)-edge;
   p.ground=t.y+lateral*t.bank+.016;
   const slope=track.at(p.s+1).y-t.y;
   p.normal.set(-x*t.bank-z*slope,1,-z*t.bank+x*slope).normalize();
   if(depth>0&&a.y-p.ground<1.04&&depth<1.6){
    // A flying hood can clear the barrier. Lower debris ricochets back.
    const out=(v.x*x+v.z*z)*side;
    if(out>0){
     a.x-=depth*x*side;a.z-=depth*z*side;
     v.x-=1.52*out*x*side;v.z-=1.52*out*z*side;
     p.spin.z+=side*out*.46
    }
   }
  }
  const tilt=1-abs(upPart.set(0,1,0).applyQuaternion(p.q).dot(p.normal));
  const floor=p.ground+p.pad+p.width*tilt;
  if(a.y<=floor){
   a.y=floor;
   const speed=-v.dot(p.normal);
   if(speed>0){
    v.addScaledVector(p.normal,speed*(1+(speed>.92?(wheel?.59:.31):0)));
    v.multiplyScalar(wheel?.91:.74);
    p.spin.multiplyScalar(wheel?.82:.65);
    if(speed<1.35&&v.lengthSq()<1.65){
     levelPart.setFromUnitVectors(upPart.set(0,1,0),p.normal);
     p.q.copy(levelPart).multiply(turnPart.setFromAxisAngle(upPart,p.rot.y));
     a.y=p.ground+p.pad;p.asleep=true;break
    }
   }
  }
 }
}
function posePart(p){
 if(p.posed)return;
 p.posed=p.asleep;
 const {vertices,world}=p;
 for(let i=0;i<vertices.length;i++)world[i].copy(vertices[i]).applyQuaternion(p.q).add(p.position)
}
function updateBatch(mesh,count){
 mesh.visible=count>0;
 mesh.geometry.setDrawRange(0,count*1.5);
 if(!count)return;
 for(const attr of Object.values(mesh.geometry.attributes)){
  attr.clearUpdateRanges();
  attr.addUpdateRange(0,count*attr.itemSize);
  attr.needsUpdate=true
 }
}
export class WreckFX{
 constructor(scene){
  this.scene=scene;this.particles=[];this.parts=[];this.events=[];this.staticParts=false
 }
 clear(){
  this.particles.length=0;this.parts.length=0;this.events.length=0;this.staticParts=false;
  if(this.draw){this.draw.mesh.visible=false;this.draw.solids.visible=false}
 }
 advance(dt){
  for(let i=this.parts.length-1;i>=0;i--){
   const p=this.parts[i];p.t+=dt;
   if(p.t>=p.life){this.parts.splice(i,1);this.staticParts=false;continue}
   advanceBody(p,dt)
  }
  const particles=this.particles;
  for(let j=particles.length-1;j>=0;j--){
   const p=particles[j];p.t+=dt;
   if(p.t>=p.life){
    const last=particles.pop();if(j<particles.length)particles[j]=last;continue
   }
   p.position.addScaledVector(p.vel,dt);
   const soft=p.kind==='smoke'||p.kind==='flame';
   if(!soft){
    const floor=p.ground+.05;
    p.vel.y-=dt*10;
    if(p.position.y<floor){p.position.y=floor;p.vel.y=abs(p.vel.y)*.4;p.vel.x*=.8;p.vel.z*=.8}
   }
   p.vel.multiplyScalar(Math.exp(-dt*(soft?.81:1.56)));
   if(soft)p.vel.y+=dt*1.9;
  }
 }
 car(c,model,livery,dt,distance,track){
  const w=c.wear;if(!w)return;
  const paint=livery.base??livery,accent=livery.accent??0xffffff;
  const crush=w.collapse||[0,0,0,0],load=max(...crush);
  const fresh=!this.events[c.id];
  const old=this.events[c.id]??={hits:0,hatch:0,missing:0,steam:0,flame:0,spark:0,scrape:0,loss:[0,0,0,0]};
  // Seed a loaded wreck without throwing its parts anew. A later network
  // frame can still deliver a new strike after the feedback pulse has ended.
  const hit=w.hits>old.hits&&dt>0&&(!fresh||c.impact>.01);
  const shattered=old.hatch<.8&&w.glass[1]>=.8;
  const landed=!fresh&&(c.landing||0)>(old.landing||0)+.08;
  old.landing=c.landing||0;
  const previous=old.loss;
  if(w.hits!==old.hits)old.loss=crush.slice();
  old.hits=w.hits;old.hatch=w.glass[1];
  const missing=w.wheels.reduce((m,f,i)=>m|(f>=.98?1<<i:0),0);
  const thrown=hit?missing&~old.missing:0;old.missing=missing;
  const dark=w.fire||w.engine>.62||w.oil>.52;
  const steam=dark||w.radiator>.49||w.temp>.4||w.oilLeak>.54;
  const scraping=(c.lift||0)<.28||landed;
  const scrape=max(...w.frame)>.18&&abs(c.speed)>5&&scraping;
  if(distance>100||dt<=0||(!hit&&!steam&&!missing&&!scrape&&!landed))return;
  const spd=c.speed||0,parts=this.particles;
  const ground=model.userData?.ground,base=ground?.position||model.position;
  const level=ground?.quaternion||model.quaternion;
  const emit=(kind,x,y,z,vx,vy,vz,color,radius,life)=>{
   if(parts.length>=CAP){
    if(kind!=='flame')return;
    parts.shift()
   }
   // Fragments leave the rotating shell. Sparks start at the road contact
   // and smoke keeps rising even when the car lands on its roof.
   const spark=kind==='spark';
   const position=new T.Vector3(x,y,z).applyQuaternion(spark?level:model.quaternion).add(spark?base:model.position);
   const vel=new T.Vector3(vx,vy,vz).applyQuaternion(level);
   position.y=max(base.y+.065,position.y);
   parts.push({kind,position,ground:base.y,vel,color,radius,life,t:0,seed:rnd()*6.28})
  };
  const energy=sat(max(load,(w.mph||0)/140));
  const outgoing=Math.min(1.4,(w.entry||w.mph||0)/140);
  const toss=(kind,x,y,z,vx,vy,vz)=>{
   this.staticParts=false;
   if(this.parts.length>=HARD_CAP){
    const replace=this.parts.findIndex(p=>p.t>3||p.kind==='shard'&&p.owner!==0);
    if(replace<0&&c.id!==0)return;
    this.parts.splice(max(0,replace),1)
   }
   const wheel=kind==='wheel',door=kind==='door',bumper=kind==='bumper'||kind==='tail';
   const q=model.quaternion;
   const position=new T.Vector3(x,y,z).applyQuaternion(q).add(model.position);
   const vel=new T.Vector3(vx+(c.sideSpeed||0)*.57,vy,vz-spd*(wheel?.69:.47)).applyQuaternion(level);
   vel.y=max(vel.y,vy*.75);
   this.parts.push({...loosePart(kind,paint,accent),owner:c.id,kind,position,vel,base:q.clone(),q:q.clone(),track,s:c.s||0,
    t:0,life:13+rnd()*6,ground:base.y,normal:new T.Vector3(0,1,0),asleep:false,
    width:wheel?.205:bumper?.33:kind==='hood'?.65:door?.45:.27,pad:wheel?.124:bumper?.095:.05,
    radius:wheel?.41:kind==='hood'?1:bumper?.73:door?.68:.47,
    rot:new T.Vector3(bumper?1.54:0,0,wheel||door?Math.PI/2:0),
    spin:new T.Vector3(wheel?centered()*2:5+energy*6, wheel?min(58,12+outgoing*48):centered()*7,centered()*(wheel?4:9))});
   // Display the first frame partway through separation, with the wheels
   // still standing on their treads and the doors upright at the hinges.
   advanceBody(this.parts[this.parts.length-1],min(.105,max(.018,c.wreckAge||0)))

  };
  const sparks=(x,z,n)=>{
   for(let j=0;j<n;j++)emit('spark',x,.16,z,centered()*(5+energy*10),1+rnd()*(3+energy*4),
     -spd*.46+centered()*(6+13*energy),rnd()>.5?0xffb823:0xffeb9e,.017+rnd()*.025,.23+rnd()*.43);
  };
  if(hit){
   const zone=w.zone,x=[0,-.77,.77,-.93,.93,-.79,.79,0][zone],z=[-2.14,-1.59,-1.59,0,0,1.55,1.55,2.09][zone];
   const force=min(1,max(w.shock,c.impact*.49)),severity=w.skin[zone];
   const crossed=(i,n)=>crush[i]>=n&&previous[i]<n;
   // Separate major components once, on failure of their own end or sill.
   if(crossed(0,.48))toss('hood',0,.84,-1.15,centered()*4,4.7+4*energy,1+energy*3);
   for(let i=0;i<2;i++){
    const sign=i?1:-1;
    if(crossed(i,.39))toss(i?'tail':'bumper',0,.51,sign*1.96,sign*(2+3*energy),2+energy*4,-sign*2);
    if(crossed(i,.77))toss('rail',0,.32,sign*1.48,-sign*4,2+4*rnd(),-sign*2.1);
    if(crossed(i+2,.49))toss('door',sign*.81,.64,.08,sign*3,3.7+energy*3,centered()*5);
   }
   if(load>.25&&severity>.5){
    const count=Math.ceil(load*(distance>35?2:6));
    for(let j=0;j<count;j++)toss('shard',x+centered()*.47,.52+rnd()*.24,z*.79,
      centered()*(2+energy*5),1.7+rnd()*(3+4*energy),centered()*4-z*1.6);
   }
   if(severity>.38||max(...w.frame)>.05)sparks(x,z,3+Math.round(10*force+28*load));
   if(severity>.095)for(let i=0;i<4+12*force+22*load;i++){
    const col=[paint,0xcabfa6,paint,accent,0x272523][i%5];
    emit('chip',x+centered()*(x?.14:.63),.42+rnd()*.2,z+centered()*.21,x*2+centered()*(6+7*energy),
     1+rnd()*(4+6*energy),-spd*.63+centered()*(5+9*energy),col,.018+rnd()*force*.128,.9+rnd()*1.65)
   }
   if(shattered)for(let i=0;i<30;i++)emit('glass',centered()*.6,1.07,1.16+rnd()*.5,centered()*6,
     1.2+rnd()*5,-spd*.46+centered()*5,i%2?0xd7f8ff:0x86bfca,.022+rnd()*.04,1.2+rnd());
   if(w.radiator>.56||w.oilLeak>.55)for(let j=0;j<14;j++)emit('smoke',centered()*.63,.72,-1.27+centered()*.45,
     centered()*5,1+rnd()*4,centered()*5,w.oilLeak>.55?0x585b5c:0xe0eef5,.21+rnd()*.24,1+rnd()*.7);
   if(w.fire){
    for(let j=0;j<20;j++)emit('flame',centered()*.86,.74+centered()*.26,-1.14+centered()*.66,
     centered()*4,2+rnd()*6,centered()*3,j%3?0xff5012:0xff9b19,.48+rnd()*.54,.34+rnd()*.49);
    for(let j=0;j<5;j++)emit('flame',centered()*.57,.86,-1.11+centered()*.31,centered()*2,1+rnd()*3,centered()*2,
     j===4?0xfff7cb:0xffe75c,.52+rnd()*.42,.24+rnd()*.23)
   }
  }
  if(landed){
   const edge=sin(c.roll||0)>0?-.68:.68;
   sparks(edge,(c.pitch||0)<0?-1.02:1.02,6+Math.round(c.landing*19));
   for(let j=0;j<8;j++)emit('chip',edge*.8,.31,centered()*.71,centered()*5,1+rnd()*3,
      -spd*.6+centered()*4,j%2?paint:0xc3ad88,.04+rnd()*.07,.72+rnd());
   if(shattered)for(let j=0;j<16;j++)emit('glass',centered()*.48,.87,1.11+centered()*.42,
      centered()*5,1+rnd()*3,-spd*.5+centered()*5,0xacd3ec,.027+rnd()*.024,1+rnd())
  }
  if(scrape){
   old.scrape+=dt*min(abs(spd)*.56,28);
   if(old.scrape>=1){
    const k=w.frame.indexOf(max(...w.frame));
    sparks(k%2?.77:-.77,k<2?-1.32:1.48,3);old.scrape%=1
   }
  }
  if(missing){
   old.spark+=dt*20;
   for(let i=0;i<4;i++)if(missing&(1<<i)){
    const sign=i%2?1:-1,axle=i<2?-1.235:1.22;
    if(thrown&(1<<i))toss('wheel',.95*sign,.44,axle,sign*(2+rnd()*3+energy*2),
      2+energy*(2+rnd()*4),centered()*3+Math.sign(axle)*energy*2);
    if(scraping&&old.spark>=1&&abs(spd)>2)sparks(.82*sign,axle,2);
   }
   old.spark%=1
  }
  if(steam&&(!c.serviceTime||w.fire)){
   const side=w.left>w.right?-1:1;
   const bay=-1.24+ease((crush[0]-.42)/.58)*.53;
   old.steam+=dt*(w.fire?16:dark?9:6);
   while(old.steam>=1){
    old.steam--;
    const vx=side*(.6+rnd()*.6);
    emit('smoke',side*.33+centered()*.23,.59+rnd()*.18,bay+centered()*.21,vx,1.7+rnd()*1.5,-spd*.39+centered()*.8,
      dark?(rnd()>.5?0x17191c:0x404248):0xecf4f7,.26+rnd()*.28,w.fire?2.1:dark?1.3:.93)
   }
   if(w.fire){
    old.flame+=dt*39;
    while(old.flame>=1){
     old.flame--;
     emit('flame',centered()*.45,.31+rnd()*.22,bay+centered()*.31,centered()*.7,1.8+rnd()*2.2,centered()*.5,
      rnd()<.5?0xff4510:0xffc127,.24+rnd()*.23,.39+rnd()*.28)
    }
   }
  }
 }
 drawGL(camera){
  if(!this.draw&&!this.particles.length&&!this.parts.length)return;
  const {mesh,solids}=this.draw??=sprites(this.scene);
  if(!this.staticParts){
   const solid=solids.geometry.attributes;
   let end=0,settled=true;
   for(const p of this.parts){
    if(!p.asleep){
     settled=false;
     if(p.position.distanceToSquared(camera.position)<1.12)continue
    }
    posePart(p);
    for(const f of p.faces){
     const {r,g,b}=f.col;
     for(const j of f.ids){
      const {x,y,z}=p.world[j];
      solid.position.setXYZ(end,x,y,z);solid.color.setXYZ(end++,r,g,b)
     }
    }
   }
   this.staticParts=settled;
   updateBatch(solids,end)
  }
  const geom=mesh.geometry,{position,color,uv}=geom.attributes;
  const e=camera.matrixWorld.elements;
  let count=0;
  // One small contact shadow per chunk on the local tangent plane. Keep
  // these in the radial particle batch to avoid a draw per loose component.
  for(const p of this.parts){
   const height=max(0,p.position.y-p.ground),r=p.radius*(1.25+.27*height);
   for(let j=0;j<4;j++){
    const x=j===1||j===2?1:-1,z=j>=2?1:-1,t=count*4+j;
    const slope=(p.normal.x*x+p.normal.z*z)/p.normal.y;
    position.setXYZ(t,p.position.x+x*r,p.ground+.013-r*slope,p.position.z+z*r);
    color.setXYZW(t,.003,.005,.008,.75/(1+height));
    uv.setXY(t,.5+x*.5,.5+z*.5)
   }
   count++
  }
  for(const p of this.particles){
   const pos=p.position;
   if(pos.distanceToSquared(camera.position)<1.12)continue;
   const age=p.t/p.life,cloud=p.kind==='smoke',flame=p.kind==='flame',spark=p.kind==='spark';
   const col=rgb(p.color),r=p.radius*(cloud?1+age*2.4:flame?1-age*.72:1);
   const opacity=(cloud?.53:1)*min(1,(1-age)*2.2);
   const angle=flame?.18*sin(p.seed+p.t*6):p.seed+p.t*(cloud?.4:6);
   const sn=sin(angle),cs=cos(angle);
   for(let j=0;j<4;j++){
    const x=j===1||j===2?1:-1,y=j>=2?1:-1;
    const U=x*r*((p.kind==='chip'||p.kind==='glass')?(j===0?.09:j===2?.58:1):1),V=y*r*(flame?1.67:cloud?1:1.6);
    const u=spark?U*.52:cs*U-sn*V,v=spark?V*.32:sn*U+cs*V;
    const t=count*4+j,tail=spark&&y<0?-.031:0;
    position.setXYZ(t,pos.x+u*e[0]+v*e[4]+p.vel.x*tail,pos.y+u*e[1]+v*e[5]+p.vel.y*tail,pos.z+u*e[2]+v*e[6]+p.vel.z*tail);
    color.setXYZW(t,col.r,col.g,col.b,opacity);
    uv.setXY(t,.5+x*(cloud||flame?.5:.08),.5+y*(cloud||flame?.5:.08))
   }
   count++;
  }
  updateBatch(mesh,count*4)
 }
 drawLite(ctx,project,scale){
  if(!this.particles.length&&!this.parts.length)return;
  ctx.save();
  const faces=[];
  for(const p of this.parts){
   const [cx,cy,dist]=project(p.position.x,p.position.y,p.position.z);
   if(dist<1.12||cx<-150||cx>ctx.canvas.width+150||cy< -150||cy>ctx.canvas.height+150)continue;
   posePart(p);
   const [sx,sy,sd]=project(p.position.x,p.ground,p.position.z);
   if(sd>1){
    const height=max(0,p.position.y-p.ground);
    const radius=p.radius*(.95+.11*height)*scale/sd;
    ctx.save();ctx.translate(sx,sy);ctx.scale(1,.4);
    const shade=ctx.createRadialGradient(0,0,0,0,0,radius);
    shade.addColorStop(0,'#080a0fd9');shade.addColorStop(.54,'#080a0f87');shade.addColorStop(1,'#080a0f00');
    ctx.fillStyle=shade;ctx.globalAlpha=.75/(1+height);
    ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore()
   }
   const xy=p.world.map(v=>project(v.x,v.y,v.z));
   const ax=upPart.set(0,1,0).applyQuaternion(p.q);
   const front=project(p.position.x+ax.x,p.position.y+ax.y,p.position.z+ax.z)[2]<dist;
   for(const f of p.faces){
    if(f.side&&(f.side>0)!==front)continue;
    const [a,b,c,d]=f.ids.map(i=>xy[i]);
    if(min(a[2],b[2],c[2],d[2])<.48)continue;
    faces.push({a,b,c,d,depth:a[2]+b[2]+c[2]+d[2]-(f.side===1&&f.ids[2]!==f.ids[3]?.8:0),col:f.col})
   }
  }
  faces.sort((a,b)=>b.depth-a.depth);
  for(const f of faces){
   const {a,b,c,d}=f;
   ctx.fillStyle='#'+f.col.getHexString();
   ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(d[0],d[1]);ctx.fill()
  }
  for(let p of this.particles){
   const pos=p.position;
   const [x,y,d]=project(pos.x,pos.y,pos.z);
   if(d<1.05||x< -80||x>ctx.canvas.width+80||y>ctx.canvas.height+80||y< -80)continue;
   const age=p.t/p.life,r=p.radius*scale/d,kind=p.kind;
   ctx.globalAlpha=min(1,(1-age)*2.2);
   if(kind==='smoke'||kind==='flame'){
    const cloud=kind==='smoke',s=cloud?r*(1+age*2.25):r*(1-age*.69);
    const c='#'+rgb(p.color).getHexString();
    const g=ctx.createRadialGradient(x,y,0,x,y,s);
    g.addColorStop(0,c);g.addColorStop(.42,c+'bd');g.addColorStop(1,c+'00');
    ctx.globalAlpha*=cloud?.47:1;ctx.fillStyle=g;
    ctx.fillRect(x-s,y-s,s*2,s*2);
   }else if(kind==='spark'){
    const v=p.vel,[tx,ty]=project(pos.x-v.x*.031,pos.y-v.y*.031,pos.z-v.z*.031);
    ctx.lineWidth=max(1,r);ctx.strokeStyle='#'+rgb(p.color).getHexString();
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke()
   }else{
    ctx.save();ctx.translate(x,y);ctx.rotate(p.seed+p.t*5);
    ctx.fillStyle='#'+rgb(p.color).getHexString();
    ctx.beginPath();ctx.moveTo(-r,-r*.4);ctx.lineTo(r,-r*1.65);ctx.lineTo(.55*r,r);ctx.lineTo(-r*.62,r*.78);ctx.fill();
    ctx.restore()
   }
  }
  ctx.restore();
 }
}
