// C4 driver on foot and on a steel road bike. The proportions and two-link
// leg solver follow Pocket Peloton. Coordinates in metres, facing local -Z.
// Both renderers use the same component profiles and joint transforms.
import * as T from './vendor/three.module.js';

const TAU=Math.PI*2, ink='#111725', carbon='#293142', white='#fffbee';
const steel='#aebace', chrome='#e4ebf0', rubber='#17171e', gum='#d3a16e';
const Y=new T.Vector3(0,1,0), clamp=x=>Math.max(0,Math.min(1,x));
const cos=Math.cos,sin=Math.sin;
const bb=[0,.276,.083],seat=[0,.79,.20],neck=[0,.817,-.35],crown=[0,.642,-.41];
const contact=[0,.34,-.525],rear=[0,.34,.505],crank=.166;
const steeringPivot=new T.Vector3(...neck);
const kits=new WeakMap();
function kit(livery){
 if(kits.has(livery))return kits.get(livery);
 const {base:b,accent:a,secondary:s}=livery;
 const pieces={};
 let part;
 function section(name){part=pieces[name]=[]}
 // [height, lateral radius, fore/aft radius, colour below ring, z offset]
 const loft=(rows,n=10)=>part.push({rows,n});
 const rod=(p,q,r,c,t=r,n=6)=>part.push({p,q,r,c,t,n});
 const line=(r,c,...pts)=>{for(let i=1;i<pts.length;i++)rod(pts[i-1],pts[i],r,c)};
 section('frame');
 rod(bb,seat,.018,b);rod(seat,neck,.016,b);rod(bb,crown,.021,b);
 rod([0,.442,-.14],[0,.56,-.3],.0215,a);
 rod([0,.763,.194],[0,.96,.246],.014,chrome);
 rod(crown,neck,.021,a);
 rod([0,.952,.336],[0,.952,.113],.023,rubber,.016);
 rod([-.066,.95,.269],[.066,.95,.269],.029,ink);
 for(const i of [-1,1]){
  const end=[i*.044,.34,.505];
  rod(bb,end,.012,b,.008);rod(seat,end,.01,b,.007);
  rod([i*.044,.35,.501],[i*.028,.481,.415],.009,chrome);
 }
 // Brake bridge, bottle, polished chainset, rear derailleur and chain.
 rod([-.043,.70,.26],[.043,.70,.26],.012,steel);
 rod([0,.419,.01],[0,.551,-.149],.035,white);
 rod([0,.447,-.024],[0,.512,-.102],.036,a);
 rod([0,.551,-.149],[0,.569,-.173],.036,b,.018);
 rod([0,.569,-.173],[0,.579,-.187],.014,ink);
 rod([.033,.276,.083],[.05,.276,.083],.102,steel,.102,20);
 rod([.05,.276,.083],[.055,.276,.083],.087,carbon,.087,18);
 rod([.03,.34,.505],[.056,.34,.505],.049,steel,.032,12);
 line(.0045,ink,[.052,.379,.083],[.052,.375,.505],[.052,.324,.552],[.052,.206,.523],[.052,.175,.083]);
 rod([.061,.333,.521],[.061,.206,.523],.011,steel);
 section('bars');
 rod(neck,[0,.867,-.466],.015,chrome);
 rod([-.201,.867,-.466],[.201,.867,-.466],.013,steel);
 for(const i of [-1,1]){
  const x=.202*i;
  line(.015,b,crown,[i*.034,.47,-.476],[i*.036,.365,-.496],[i*.036,.34,-.525]);
  rod([0,.867,-.466],[x*.55,.867,-.466],.013,chrome);
  line(.017,ink,[x*.48,.867,-.466],[x,.867,-.466],[x,.87,-.559],[x,.823,-.605],[x,.775,-.602],[x,.74,-.556],[x,.74,-.462]);
  rod([x,.74,-.496],[x,.74,-.462],.018,a);
  rod([x,.874,-.559],[x,.902,-.58],.021,gum);
  rod([x,.899,-.582],[x,.78,-.634],.009,chrome,.006);
  line(.003,ink,[x,.892,-.578],[x*.7,1,-.557],[x*.4,.996,-.495],[0,.834,-.345]);
 }
 section('cranks');
 for(const i of [-1,1]){
  rod([i*.068,0,0],[i*.069,i*crank,0],.016,chrome,.011);
  rod([i*.068,i*crank,0],[i*.145,i*crank,0],.011,carbon);
 }
 section('wheel');
 part.push({rim:true});
 rod([-.046,0,0],[.046,0,0],.016,chrome);
 for(let i=0;i<20;i++){
  const a=i*TAU/20;
  rod([i%2?.026:-.026,.016*cos(a+.8),.016*sin(a+.8)],[0,.302*cos(a),.302*sin(a)],.0016,steel,.0016,3);
 }
 rod([0,0,.279],[0,0,.308],.003,ink);

 // A continuous fire suit, high collar, contrast yoke, gauntlets and boots.
 section('suit');
 loft([[-.082,.108,.082],[-.042,.153,.107,ink],[.053,.156,.12,carbon],
  [.079,.152,.118,a],[.107,.149,.119,ink],[.178,.142,.117,b],
  [.39,.185,.128,b],[.436,.196,.119,a],[.451,.198,.117,s],
  [.501,.195,.103,b],[.539,.16,.089,b],[.571,.077,.075,b],
  [.599,.074,.068,ink],[.655,.059,.058,carbon]],14);
 line(.005,ink,[0,.103,-.121],[0,.389,-.13],[0,.5,-.105],[0,.571,-.076]);
 for(const i of [-1,1]){
  line(.011,a,[i*.137,.111,.041],[i*.123,.179,.058],[i*.156,.384,.058]);
  rod([i*.129,.509,.065],[i*.129,.509,-.066],.018,a);
 }
 section('helmet');
 loft([[-.133,.083,.075,null,-.024],[-.115,.113,.126,ink,-.026],[-.083,.123,.14,b,-.025],
  [-.057,.13,.146,a,-.015],[-.046,.132,.149,s,-.009],[.023,.138,.15,b],[.052,.133,.147,b],
  [.087,.12,.133,a],[.124,.091,.106,b],[.15,.053,.068,b],[.157,.018,.023,b]],16);
 // A wraparound blue visor, dark gasket, hinge discs and the crown stripe.
 loft([[-.062,.115,.078,null,-.076],[-.048,.129,.084,ink,-.077],[-.016,.137,.083,'#132538',-.078],
  [.022,.137,.084,'#254967',-.073],[.031,.136,.083,'#75c9ee',-.072],[.045,.129,.084,ink,-.068]],14);
 for(const i of [-1,1]){
  const x=i*.026;
  line(.011,a,[x,.046,-.138],[x,.123,-.102],[x,.155,-.023],[x,.149,.055],[x,.104,.115],[x,.071,.137]);
  rod([i*.128,-.004,-.044],[i*.145,-.004,-.044],.021,steel,.017);
 }
 rod([-.052,-.079,.118],[.052,-.079,.118],.01,white);
 section('thigh');
 loft([[-.11,.058,.067],[.07,.081,.089,carbon],[.34,.093,.095,carbon],
  [.53,.087,.09,ink],[.6,.084,.087,a],[.715,.078,.081,b],[.969,.063,.067,carbon],[1.079,.052,.053,ink]]);
 section('shin');
 loft([[-.049,.056,.059],[.08,.06,.063,ink],[.26,.067,.068,carbon],[.54,.055,.057,carbon],
  [.68,.049,.051,b],[.73,.049,.05,a],[.82,.046,.05,white],[1.04,.04,.048,ink]]);
 section('sleeve');
 loft([[-.182,.049,.056],[0,.076,.081,b],[.19,.076,.08,b],[.33,.07,.074,a],
  [.406,.069,.071,s],[.79,.06,.058,b],[1.038,.048,.049,b],[1.09,.036,.04,ink]]);
 section('forearm');
 loft([[-.099,.041,.046],[.12,.054,.055,b],[.29,.055,.056,b],
  [.58,.041,.046,b],[.665,.043,.045,a],[.752,.042,.043,ink],[.934,.039,.041,carbon],[1,.04,.042,ink]]);
 section('hand');
 loft([[-.07,.025,.023],[-.032,.045,.052,ink],[.025,.048,.057,carbon],[.045,.038,.044,a],[.06,.026,.032,ink]],8);
 section('foot');
 loft([[-.097,.049,.128,null,-.051],[-.074,.055,.134,ink,-.051],[-.058,.056,.135,white,-.05],
  [-.018,.054,.119,b,-.042],[.022,.047,.062,b],[.048,.045,.052,ink]]);
 rod([-.04,-.036,.069],[.04,-.036,.069],.011,a);
 rod([-.04,-.019,-.155],[.04,-.019,-.155],.009,white);

 kits.set(livery,pieces);
 return pieces;
}

// The frame leans about the tire contact line. Front wheel, drops and both
// hands steer around one headset, while the freewheel follows road speed.
const matrices=Array.from({length:32},()=>new T.Matrix4());
const euler=new T.Euler(),dir=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
const start=new T.Vector3(),joint=new T.Vector3(),end=new T.Vector3();
const parts=[];
function pose(r){
 let next=0,used=0;
 function frame(parent,x,y,z,pitch=0,yaw=0,roll=0){
  const m=matrices[next++].makeRotationFromEuler(euler.set(pitch,yaw,roll,'YXZ')).setPosition(x,y,z);
  return parent?m.premultiply(parent):m
 }
 function add(name,m,index=0){
  const p=parts[used++]??={};p.name=name;p.matrix=m;p.index=index;
 }
 function bone(name,parent,p,t,i){
  dir.subVectors(t,p);
  const length=dir.length();
  q.setFromUnitVectors(Y,dir.normalize());
  add(name,matrices[next++].compose(p,q,scale.set(1,length,1)).premultiply(parent),+(i>0))
 }
 // Solve ankle and wrist targets in the plane through their root and the
 // preferred knee/elbow direction. This keeps both feet on the crank circle.
 function connect(parent,i,leg){
  const l1=leg?.44:.313,l2=leg?.441:.342;
  dir.subVectors(end,start);
  const d=Math.max(.01,dir.length()),along=(l1*l1-l2*l2+d*d)/(2*d);
  dir.multiplyScalar(1/d);
  joint.set(i*(leg?.10:.22),0,leg?-1:1);
  joint.addScaledVector(dir,-joint.dot(dir)).normalize();
  joint.multiplyScalar(Math.sqrt(Math.max(0,l1*l1-along*along))).add(start).addScaledVector(dir,along);
  bone(leg?'thigh':'sleeve',parent,start,joint,i);
  bone(leg?'shin':'forearm',parent,joint,end,i)
 }
 const ride=r.mode==='bike',speed=Math.hypot(r.speed||0,r.side||0),walk=clamp(speed/1.45);
 const run=clamp((speed-1.7)/2.3),a=r.cycle||0,beat=sin(a),high=cos(a);
 const sprint=ride?walk*clamp(+r.sprint||0):0,tuck=ride?walk*clamp(+r.tuck||0):0;
 const lean=(r.lean||0)+(ride?-beat*sprint*.085:0);
 const body=frame(null,0,0,0,0,0,-lean);
 const steer=-(r.steer||0)*.42/(1+speed*.21);
 if(ride){
  const yaw=frame(body,...neck,0,steer);
  const fork=frame(yaw,0,-neck[1],-neck[2]);
  const spin=-(r.wheel??a*3.2);
  add('frame',body);add('bars',fork);
  add('wheel',frame(body,...rear,spin));
  add('wheel',frame(fork,...contact,spin),1);
  add('cranks',frame(body,...bb,-a))
 }
 const stopped=ride?1-clamp(speed/.9):0;
 const hx=ride?beat*(.012+sprint*.064)-.05*stopped:walk*.019*beat;
 const hy=ride?1.029+sprint*.064-(.007+sprint*.023)*cos(2*a)-.111*stopped:
    .972+walk*(-.023-.026*cos(2*a)+run*(.006-.024*cos(2*a)));
 const hz=ride?.222-sprint*.105-stopped*.163:.029;
 const slope=ride?-.851-tuck*.39-sprint*.105+stopped*.19:-.026-walk*.045-run*.21;
 const twist=ride?-beat*(.03+.067*sprint):walk*.141*high;
 const chest=frame(null,hx,hy,hz,slope,twist,beat*(ride?.026+.078*sprint:walk*.031));
 const suit=matrices[next++].multiplyMatrices(body,chest);
 add('suit',suit);
 add('bib',frame(suit,0,.296,.128,.047));
 const center=start.set(0,.706,-.004).applyMatrix4(chest);
 add('helmet',frame(body,center.x,center.y+.037*(ride?1:0),center.z,
  ride?-.118-tuck*.21+.022*beat:0,-(r.steer||0)*.24+twist*.57,lean*.29));
 for(const i of [-1,1]){
  start.set(hx+i*.085,hy,hz);
  let footAngle=0;
  if(ride){
   const down=i===-1?stopped:0;
   footAngle=(-.108+.165*beat*i)*(1-down);
   const c=cos(footAngle),s=sin(footAngle);
   end.set(i*(.119+.105*down),(.276+i*crank*high+.097*c-.057*s)*(1-down)+.097*down,
    (.083-i*crank*beat+.057*c+.097*s)*(1-down)+.069*down)
  }else{
   const lift=Math.max(0,-beat*i),stride=walk*(.29+.105*run);
   footAngle=walk*lift*(-.235-.49*run);
   end.set(i*.099,.097+walk*lift*(.113+.19*run),.048-stride*high*i+.114*run*lift*lift)
  }
  connect(body,i,true);
  add('foot',frame(body,end.x,end.y,end.z,footAngle,-.052*i),+(i>0));
  start.set(i*.179,.494,0).applyMatrix4(chest);
  if(ride){
   end.set(.202*i,.898-tuck*.145,-.559+tuck*.042);
   end.sub(steeringPivot).applyAxisAngle(Y,steer).add(steeringPivot);
   connect(body,i,false)
  }else{
   // On foot the shoulders drive the opposite arm through the stride.
   const swing=.114+walk*(.1+i*high*(.41+.4*run));
   const reach=swing-(.45+walk*(.22+.78*run-.15*high*i));
   joint.set(i*.233,start.y-.308*cos(swing),start.z+.308*sin(swing));
   end.set(i*(.242-.065*walk*run*(1-high*i)*.5),joint.y-.34*cos(reach),joint.z+.34*sin(reach));
   bone('sleeve',body,start,joint,i);
   bone('forearm',body,joint,end,i)
  }
  add('hand',frame(body,end.x,end.y,end.z,ride?-.275:0),+(i>0))
 }
 parts.length=used;
 return parts
}

// One static vertex-colour mesh per moving part. Pose changes only replace
// object matrices. The two wheels and opposite limbs share their geometry.
function geometry(shapes){
 const vertices=[],colors=[],indices=[];
 const v=new T.Vector3(),color=new T.Color();
 function rings(rows,n,at,cap){
  for(let j=1;j<rows.length;j++){
   const first=vertices.length/3;
   color.set(rows[j][3]??rows[j][2]);
   for(const row of [rows[j-1],rows[j]])for(let k=0;k<n;k++){
    at(row,k*TAU/n);
    vertices.push(v.x,v.y,v.z);
    colors.push(color.r,color.g,color.b)
   }
   for(let k=0;k<n;k++){
    const i=first+k,h=first+(k+1)%n;
    indices.push(i,h,h+n,i,h+n,i+n)
   }
   if(cap)for(let k=2;k<n;k++){
    if(j===1)indices.push(first,first+k,first+k-1);
    if(j===rows.length-1)indices.push(first+n,first+n+k-1,first+n+k)
   }
  }
 }
 for(const shape of shapes){
  const {rows,p,r,t,n,c}=shape;
  if(shape.rim){
   rings([[-.009,.30],[-.009,.315,steel],[-.012,.325,gum],[-.01,.337,rubber],[0,.34,rubber],
    [.01,.337,rubber],[.012,.325,rubber],[.009,.315,gum],[.009,.30,steel],[-.009,.30,chrome]],
    36,([x,r],a)=>v.set(x,r*cos(a),r*sin(a)),false)
  }else if(rows)rings(rows,n,([h,x,z,,offset=0],a)=>v.set(x*sin(a),h,z*cos(a)+offset),true);
  else{
   const a=new T.Vector3(...p),delta=new T.Vector3(...shape.q).sub(a);
   const height=delta.length();
   q.setFromUnitVectors(Y,delta.normalize());
   rings([[0,r],[height,t,0,c]],n,([y,width],angle)=>{
    v.set(width*sin(angle),y,width*cos(angle)).applyQuaternion(q).add(a)
   },true)
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(indices);g.computeVertexNormals();
 return g
}
const patches=new WeakMap();
function patch(livery){
 if(patches.has(livery))return patches.get(livery);
 const canvas=document.createElement('canvas');
 canvas.width=192;canvas.height=144;
 const g=canvas.getContext('2d');
 g.fillStyle=white;g.fillRect(0,0,192,144);
 g.fillStyle=ink;g.fillRect(0,0,192,39);
 g.textAlign='center';g.textBaseline='middle';
 g.fillStyle=white;g.font='italic 900 28px Arial, sans-serif';g.fillText(livery.team,96,21,175);
 g.fillStyle=ink;g.font='italic 900 118px Arial, sans-serif';g.fillText(livery.number,93,97,169);
 patches.set(livery,canvas);
 return canvas
}
export function createRider(livery){
 const root=new T.Group(),shapes=kit(livery),meshes={},geometryByName={};
 const cloth=new T.MeshLambertMaterial({vertexColors:true});
 const map=new T.CanvasTexture(patch(livery));map.colorSpace=T.SRGBColorSpace;
 const number=new T.MeshBasicMaterial({map});
 const shade=new T.MeshBasicMaterial({color:0x0b101c,transparent:true,opacity:.35,depthWrite:false});
 const shadow=new T.Mesh(new T.CircleGeometry(1,20).rotateX(-Math.PI/2),shade);
 root.add(shadow);
 for(const [name,list] of Object.entries(shapes))geometryByName[name]=geometry(list);
 geometryByName.bib=new T.PlaneGeometry(.204,.153);
 // Allocate each moving component once even if we enter on foot.
 for(const {name} of pose({mode:'bike'})){
  const part=new T.Mesh(geometryByName[name],name==='bib'?number:cloth);
  part.name=name;part.matrixAutoUpdate=false;root.add(part);
  (meshes[name]??=[]).push(part)
 }
 root.userData.update=r=>{
  const riding=r.mode==='bike';
  shadow.position.set((r.lean||0)*.45,.008,0);
  shadow.scale.set(.246,1,riding?.921:.317);
  for(const part of ['frame','bars','cranks','wheel'])for(const o of meshes[part])o.visible=riding;
  for(const {name,matrix,index} of pose(r)){
   const o=meshes[name][index];
   o.matrix.copy(matrix);o.matrixWorldNeedsUpdate=true;
  }
 };
 root.userData.dispose=()=>{
  for(const g of Object.values(geometryByName))g.dispose();
  shadow.geometry.dispose();shade.dispose();cloth.dispose();number.map.dispose();number.dispose();
  root.clear()
 };
 root.userData.update({mode:'foot'});
 return root
}

// Canvas fallback. Project the same pose, sorting individual bands against
// the bike and limbs. At distance use a single stroke per bone.
const swatches=new Map();
function tones(c){
 if(!swatches.has(c)){
  const n=parseInt(c.slice(1),16);
  const shade=(v,b=0)=>'rgb('+[16,8,0].map(k=>Math.min(255,Math.round(((n>>k)&255)*v+b))).join(',')+')';
  swatches.set(c,[shade(.69),shade(1,12),shade(.53)])
 }
 return swatches.get(c)
}
const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(pts){
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const outline=[];
 for(let i=0;i<2;i++){
  const start=outline.length;
  for(const p of pts){
   while(outline.length>start+1&&turn(outline[outline.length-2],outline[outline.length-1],p)<=0)outline.pop();
   outline.push(p)
  }
  outline.pop();pts.reverse()
 }
 return outline
}
export function drawRider(ctx,project,livery,r){
 const origin=project(0,.8,0),top=project(0,1.8,0);
 if(origin[2]<1.3)return;
 const px=Math.hypot(top[0]-origin[0],top[1]-origin[1]);
 if(px<1.6)return;
 const near=px>39,ride=r.mode==='bike',shapes=kit(livery),items=[];
 function path(pts,close=true){
  ctx.beginPath();
  for(const p of pts)ctx.lineTo(p[0],p[1]);
  if(close)ctx.closePath()
 }
 function stroke(pts,color,width,loop=false){
  path(pts,loop);ctx.strokeStyle=color;ctx.lineWidth=Math.max(.47,width);ctx.stroke()
 }
 ctx.save();
 ctx.lineCap=ctx.lineJoin='round';
 const shade=[];
 for(let i=0;i<18;i++){
  const a=TAU*i/18;
  shade.push(project((r.lean||0)*.45+.246*sin(a),.008,(ride?.921:.317)*cos(a)))
 }
 path(shade);ctx.fillStyle='rgba(11,16,28,.35)';ctx.fill();
 for(const {name,matrix} of pose(r)){
  const e=matrix.elements;
  const P=(x,y,z)=>project(x*e[0]+y*e[4]+z*e[8]+e[12],x*e[1]+y*e[5]+z*e[9]+e[13],x*e[2]+y*e[6]+z*e[10]+e[14]);
  if(name==='bib'){
   if(near){
    const a=P(-.102,.076,0),b=P(.102,.076,0),c=P(-.102,-.076,0);
    if(turn(a,b,c)>0)items.push({depth:P(0,0,0)[2]-.04,bib:[a,b,c]})
   }
   continue
  }
  for(const {rows,rim,p,q,r:radius,t,c} of shapes[name]){
   if(rim){
    const ring=[],n=near?32:14;
    for(let i=0;i<n;i++)ring.push(P(0,.320*cos(i*TAU/n),.320*sin(i*TAU/n)));
    items.push({depth:P(0,0,0)[2],wheel:ring});
   }else if(rows){
    if(!near){
     const [y,x,,,z=0]=rows[0],[h,,,,d=0]=rows[rows.length-1];
     const a=P(0,y,z),b=P(0,h,d);
     items.push({depth:(a[2]+b[2])*.5,line:[a,b],color:rows[2][3],width:x*px*1.94});
     continue
    }
    let previous;
    for(const [y,x,z,color,d=0] of rows){
     const ring=[];let depth=Infinity;
     for(let k=0;k<10;k++){
      const a=TAU*k/10,v=P(x*sin(a),y,z*cos(a)+d);
      ring.push(v);depth=Math.min(v[2],depth)
     }
     const center=P(0,y,d);
     if(previous){
      const pts=hull(previous.ring.concat(ring));
      const [u,v]=previous.center;
      let dx=center[0]-u,dy=center[1]-v,len=Math.hypot(dx,dy);
      if(len<1){dx=0;dy=1;len=1}
      const radius=Math.max(x,z)*px;
      const ax=dy/len*radius,ay=-dx/len*radius;
      const cx=(center[0]+u)/2,cy=(center[1]+v)/2;
      const g=ctx.createLinearGradient(cx-ax,cy-ay,cx+ax,cy+ay),sw=tones(color);
      g.addColorStop(0,sw[0]);g.addColorStop(.57,sw[1]);g.addColorStop(1,sw[2]);
      items.push({depth:(depth+previous.depth)/2,poly:pts,color:g})
     }
     previous={ring,depth,center}
    }
   }else{
    if(!near&&radius<.009)continue;
    const a=P(...p),b=P(...q);
    items.push({depth:(a[2]+b[2])*.5,line:[a,b],color:c,width:px*(radius+t)})
   }
  }
 }
 items.sort((a,b)=>b.depth-a.depth);
 for(const item of items){
  if(item.line)stroke(item.line,item.color,item.width);
  else if(item.wheel){
   stroke(item.wheel,rubber,.041*px,true);
   if(near){
    stroke(item.wheel,gum,.018*px,true);
    stroke(item.wheel,steel,.009*px,true)
   }
  }else if(item.bib){
   const [a,b,c]=item.bib;
   ctx.save();
   ctx.transform(b[0]-a[0],b[1]-a[1],c[0]-a[0],c[1]-a[1],a[0],a[1]);
   ctx.drawImage(patch(livery),0,0,1,1);ctx.restore()
  }else{
   path(item.poly);
   ctx.fillStyle=ctx.strokeStyle=item.color;ctx.lineWidth=.56;ctx.fill();ctx.stroke()
  }
 }
 ctx.restore()
}
