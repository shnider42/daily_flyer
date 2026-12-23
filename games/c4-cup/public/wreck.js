// Same local coordinates and deterministic fractures in both renderers.
// X points right, Y up and the nose is at negative Z. Distances in metres.
import * as T from './vendor/three.module.js';
const {min,max,abs,sin,cos}=Math;
const sat=x=>min(1,max(0,x));
const ease=x=>{x=sat(x);return x*x*(3-2*x)};
const tau=Math.PI*2;
const pale='#e0d6be',fibre='#9b8c74',voidColor='#0c1016',darkSteel='#39414b',machined='#959ea3';
const skin=(w,i)=>w.skin?.[i]??[w.front,w.left,w.right,w.left,w.right,w.left,w.right,w.rear][i];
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
 const lift=hood?ease(((w.hood||0)-.46)/.54):0;
 const rearEdge=sat((z+2.17)/1.68);
 const hoodRise=lift*rearEdge*ease((y-.46)/.16)*(.145+.040*(1-2*l)*(skin(w,1)-skin(w,2)));
 const sag=(.042*crush+.046*bend)*end*(.45+.55*ease((.72-y)/.49));
 const intrusion=ease((door-.46)/.54)*ease((t-.52)/.28)*ease((.43-y)/.19)*ease((.84-abs(z))/.57);
 const sill=intrusion*(1-.21*cos(z*11));
 return [x-Math.sign(x)*(inset+.116*sill),max(.016,y-drop+hoodRise-sag+.059*sill),z+deflection];
}

// The fracture centre, extent and rib geometry live in panel coordinates.
// Each shell section has a separate load, so a left fender strike can't
// telegraph scratches to the opposite door or windshield.
export function fractures(w){
 const out=[];
 if(!w)return out;
 function site(i,panel,u,v,rx,ry,weight=1){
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
 const split=sites.some(site=>site.open)||w.glass?.[1]>=.8;
 // Light impacts need no variable-size index buffer. Keep the normal
 // indexed mesh layout until a skin actually separates.
 const P=split?Array.from(S):S.slice(),K=split?Array.from(C):C.slice(),U=uv?(split?Array.from(uv.array):uv.array.slice()):null;
 const cut=split?new Float32Array(position.count).fill(1):null;
 const clamshell=groups.findIndex(g=>g.panel==='hood');
 const hoodStart=groups[clamshell]?.start*3,hoodEnd=groups[clamshell+1]?.start*3;
 for(let j=0;split&&j<groups.length;j++){
  const {panel,start}=groups[j],end=groups[j+1]?.start??cut.length;
  if(!panel)continue;
  if(panel==='hatch'&&w.glass?.[1]>=.8||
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
  const edge=hood&&w.hood>.46?.22*sat(1-(x/.885)**2)*ease((z+.6)/.35):0;
  const v=dent(w,x,y,z-edge,hood);
  P[i]=v[0];P[i+1]=v[1];P[i+2]=v[2];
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
 if(w.hood>.46){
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
  if(!front&&load>=.8){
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
   if(!pose.lost)continue;
   const z=pose.z,y=.335-flatDrop(1);
   for(const [r,depth,shade] of [[.164,.79,'#303338'],[.144,.801,'#9e9991'],[.08,.812,'#575558'],[.038,.822,'#12141c']]){
    const point=a=>[depth*sign,y+sin(a)*r,z+cos(a)*r];
    for(let j=0;j<20;j++)tri([depth*sign,y,z],point(j*Math.PI/10),point((j+1)*Math.PI/10),shade)
   }
   const part=(p,q)=>[sign*.828,y+p,z+q];
   face(part(-.056,.084),part(.09,.084),part(.08,.146),part(-.064,.141),'#922715');
  }
 }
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
 const fields=[w.skin||[w.front,w.rear,w.left,w.right],w.bumper,w.suspension,w.frame,w.springs,w.glass];
 let key='';
 for(const field of fields)if(field)for(const x of field)key+=String.fromCharCode(Math.round(x*1000));
 // Rolling rub gradually wears a tire. Only rebuild panel meshes when
 // ground clearance changes visibly, or a wheel is removed or replaced.
 for(const x of w.wheels)key+=String.fromCharCode(x>=.98?9:x>=.6?5+Math.floor((x-.6)*10):Math.floor(x*5));
 key+=String.fromCharCode(Math.round((w.hood||0)*100));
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

// Debris stays in world space after the car moves on. The same limited set of
// particles feeds one indexed WebGL draw and the Canvas fallback.
const CAP=140, MAX_WHEELS=10;
const tireColor=0x23262d,steel=0xb2bdc9;
const rnd=Math.random;
const centered=()=>2*rnd()-1;
const tint=new Map();
function rgb(hex){
 if(!tint.has(hex))tint.set(hex,new T.Color(hex));
 return tint.get(hex)
}
function sprites(scene){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
 for(const [stop,alpha] of [[0,1],[.22,.94],[.52,.68],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
 c.fillStyle=g;c.fillRect(0,0,64,64);
 const geo=new T.BufferGeometry(),idx=[];
 for(let i=0;i<CAP;i++){const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3)}
 geo.setIndex(idx);geo.setDrawRange(0,0);
 for(const [key,n] of [['position',3],['color',4],['uv',2]])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(CAP*4*n),n).setUsage(T.DynamicDrawUsage));
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,map:new T.CanvasTexture(canvas)}));
 mesh.material.forceSinglePass=true;mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;scene.add(mesh);
 const cyl=new T.CylinderGeometry(.33,.33,.235,16);
 const col=new T.Float32BufferAttribute(new Float32Array(cyl.attributes.position.count*3),3);
 for(let j=0;j<col.count;j++){
  let cap=abs(cyl.attributes.normal.getY(j))>.85;
  const color=rgb(cap?0x70797e:tireColor);col.setXYZ(j,color.r,color.g,color.b)
 }
 cyl.setAttribute('color',col);
 const wheels=new T.InstancedMesh(cyl,new T.MeshBasicMaterial({vertexColors:true}),MAX_WHEELS);
 wheels.frustumCulled=false;wheels.count=0;wheels.visible=false;scene.add(wheels);
 return {mesh,wheels}
}
const spin=new T.Object3D();
export class WreckFX{
 constructor(scene){
  this.scene=scene;this.particles=[];this.events=[]
 }
 clear(){
  this.particles.length=0;this.events.length=0;
  if(this.draw){this.draw.mesh.visible=false;this.draw.wheels.visible=false}
 }
 advance(dt){
  const particles=this.particles;
  for(let j=particles.length-1;j>=0;j--){
   const p=particles[j];p.t+=dt;
   if(p.t>=p.life){
    const last=particles.pop();if(j<particles.length)particles[j]=last;continue
   }
   p.position.addScaledVector(p.vel,dt);
   const soft=p.kind==='smoke'||p.kind==='flame';
   if(!soft){
    const floor=p.ground+(p.kind==='wheel'?.32:.05);
    p.vel.y-=dt*11;
    if(p.position.y<floor){p.position.y=floor;p.vel.y=abs(p.vel.y)*.5;p.vel.x*=.89;p.vel.z*=.89}
   }
   p.vel.multiplyScalar(Math.exp(-dt*(soft?.81:p.kind==='wheel'?.29:1.6)));
   if(soft)p.vel.y+=dt*1.9;
  }
 }
 car(c,model,paint,dt,distance){
  const w=c.wear;if(!w)return;
  let old=this.events[c.id];
  if(!old)this.events[c.id]=old={hits:0,hatch:0,missing:0,steam:0,flame:0,spark:0,scrape:0};
  const hit=w.hits>old.hits&&c.impact>.01;
  const shattered=old.hatch<.8&&w.glass[1]>=.8;
  old.hits=w.hits;old.hatch=w.glass[1];
  const missing=w.wheels.reduce((m,f,i)=>m|(f>=.98?1<<i:0),0);
  const thrown=hit?missing&~old.missing:0;old.missing=missing;
  const dark=w.fire||w.engine>.62||w.oil>.52,steam=dark||w.radiator>.49||w.temp>.4;
  const scrape=max(...w.frame)>.18&&abs(c.speed)>8;
  if(distance>100||(!hit&&!steam&&!missing&&!scrape))return;
  const spd=c.speed||0,parts=this.particles;
  const emit=(kind,x,y,z,vx,vy,vz,color,radius,life)=>{
   if(parts.length>=CAP){
    if(kind!=='wheel'&&kind!=='flame')return;
    parts.shift();
   }
   const position=new T.Vector3(x,y,z).applyQuaternion(model.quaternion).add(model.position);
   const vel=new T.Vector3(vx,vy,vz).applyQuaternion(model.quaternion);
   parts.push({kind,position,ground:model.position.y,vel,color,radius,life,t:0,seed:rnd()*6.28})
  };
  const sparks=(x,z,n)=>{
   for(let j=0;j<n;j++)emit('spark',x,.16,z,centered()*5,1+rnd()*4,-spd*.46+centered()*7,rnd()>.5?0xffb823:0xffeb9e,.017+rnd()*.02,.23+rnd()*.3);
  };
  if(hit&&dt>0){
   // Start fragments on the actual section, including an offset rear impact.
   const zone=w.zone,x=[0,-.77,.77,-.93,.93,-.79,.79,0][zone],z=[-2.14,-1.59,-1.59,0,0,1.55,1.55,2.09][zone];
   const force=min(1,max(w.shock,c.impact*.49)),severity=w.skin[zone];
   if(severity>.38||max(...w.frame)>.05)sparks(x,z,3+Math.round(10*force));
   if(severity>.095)for(let i=0;i<4+12*force;i++){
    const col=[paint,0xcabfa6,paint,0xf5eee0,0x272523][i%5];
    emit('chip',x+centered()*(x?.14:.63),.42+rnd()*.2,z+centered()*.21,x*2+centered()*6,
     1+rnd()*4,-spd*.63+centered()*5,col,.016+rnd()*force*.115,.9+rnd()*1.3)
   }
   if(shattered)for(let i=0;i<24;i++)emit('glass',centered()*.6,1.07,1.16+rnd()*.5,centered()*4,
     1.2+rnd()*4,-spd*.46+centered()*3,i%2?0xd7f8ff:0x86bfca,.018+rnd()*.026,1.2+rnd());
  }
  if(scrape){
   old.scrape+=dt*min(abs(spd)*.26,13);
   if(old.scrape>=1){
    const k=w.frame.indexOf(max(...w.frame));
    sparks(k%2?.77:-.77,k<2?-1.32:1.48,2);old.scrape%=1
   }
  }
  if(missing){
   old.spark+=dt*20;
   for(let i=0;i<4;i++)if(missing&(1<<i)){
    const sign=i%2?1:-1,axle=i<2?-1.235:1.22;
    if(thrown&(1<<i)&&dt>0)emit('wheel',.95*sign,.44,axle,sign*(2+rnd()*3),3.8+rnd()*2,-spd*.78-2,steel,.33,3.4);
    if(old.spark>=1&&abs(spd)>2)sparks(.82*sign,axle,2);
   }
   old.spark%=1
  }
  if(steam&&(!c.serviceTime||w.fire)){
   const side=w.left>w.right?-1:1;
   old.steam+=dt*(dark?9:6);
   if(w.fire&&!old.burning)old.steam+=3;
   while(old.steam>=1){
    old.steam--;
    const vx=side*(.6+rnd()*.6);
    emit('smoke',side*.53+centered()*.18,1+centered()*.12,-1.34+centered()*.21,vx,1.7+rnd()*1.2,-spd*.39+centered()*.8,dark?0x262425:0xecf4f7,.25+rnd()*.22,dark?1.3:.93);
   }
   if(w.fire){
    old.flame+=dt*31+(old.burning?0:11);old.burning=true;
    while(old.flame>=1){
     old.flame--;
     emit('flame',centered()*.52,.87+rnd()*.24,-1.31+centered()*.33,centered()*.7,1.8+rnd()*2.2,centered()*.5,rnd()<.5?0xff5110:0xffcf18,.16+rnd()*.2,.31+rnd()*.22)
    }
   }
  }
 }
 drawGL(camera){
  if(!this.draw&&!this.particles.length)return;
  const {mesh,wheels}=this.draw??=sprites(this.scene);
  const geom=mesh.geometry,{position,color,uv}=geom.attributes;
  const e=camera.matrixWorld.elements;
  let count=0,thrown=0;
  for(const p of this.particles){
   const pos=p.position;
   if(pos.distanceToSquared(camera.position)<1.12)continue;
   if(p.kind==='wheel'){
    if(thrown===MAX_WHEELS)continue;
    spin.position.copy(pos);spin.rotation.set(p.t*7,p.seed+p.t*.4,1.46+.23*sin(p.t*11),'YZX');
    spin.updateMatrix();wheels.setMatrixAt(thrown++,spin.matrix);continue
   }
   const age=p.t/p.life,cloud=p.kind==='smoke',flame=p.kind==='flame',spark=p.kind==='spark';
   const col=rgb(p.color),r=p.radius*(cloud?1+age*2.4:flame?1-age*.72:1);
   const opacity=(cloud?.52:1)*min(1,(1-age)*2.2);
   const angle=spark?p.seed:flame?.18*sin(p.seed+p.t*6):p.seed+p.t*(cloud?.4:6);
   const sn=sin(angle),cs=cos(angle);
   for(let j=0;j<4;j++){
    const x=j===1||j===2?1:-1,y=j>=2?1:-1;
    const U=x*r*((p.kind==='chip'||p.kind==='glass')?(j===0?.09:j===2?.58:1):1),V=y*r*(spark?4:flame?1.67:cloud?1:1.6),u=cs*U-sn*V,v=sn*U+cs*V;
    const t=count*4+j;
    position.setXYZ(t,pos.x+u*e[0]+v*e[4],pos.y+u*e[1]+v*e[5],pos.z+u*e[2]+v*e[6]);
    color.setXYZW(t,col.r,col.g,col.b,opacity);
    uv.setXY(t,.5+x*(cloud||flame?.5:.08),.5+y*(cloud||flame?.5:.08))
   }
   count++;
  }
  wheels.count=thrown;wheels.visible=thrown>0;
  if(thrown)wheels.instanceMatrix.needsUpdate=true;
  mesh.visible=count>0;
  if(count){
   geom.setDrawRange(0,count*6);
   position.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
  }
 }
 drawLite(ctx,project,scale){
  if(!this.particles.length)return;
  ctx.save();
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
   }else if(kind==='wheel'){
    ctx.fillStyle='#171a20';ctx.beginPath();ctx.ellipse(x,y,r*.82,r,p.t*3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#8a929a';ctx.beginPath();ctx.arc(x,y,.49*r,0,Math.PI*2);ctx.fill();
   }else{
    ctx.save();ctx.translate(x,y);ctx.rotate(p.seed+p.t*5);
    ctx.fillStyle='#'+rgb(p.color).getHexString();
    if(kind==='spark')ctx.fillRect(-r*.6,-r,1.2*r,5*r);
    else{ctx.beginPath();ctx.moveTo(-r,-r*.4);ctx.lineTo(r,-r*1.65);ctx.lineTo(.55*r,r);ctx.lineTo(-r*.62,r*.78);ctx.fill()}
    ctx.restore()
   }
  }
  ctx.restore();
 }
}
