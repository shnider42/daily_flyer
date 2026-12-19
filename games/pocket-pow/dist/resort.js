import * as THREE from './vendor/three.module.js';

const navy=0x0b2241, dark=0x183655, steel=0x57748c, pale=0xd2e3ef, snow=0xf9fdff,
  gold=0xffcf33, orange=0xef481e, wood=0x763e2b, timber=0x492832, pine=0xb36a3b;
const colors=new Map();
function tint(hex){
  if(!colors.has(hex)) colors.set(hex,new THREE.Color(hex));
  return colors.get(hex);
}
// All solid pieces for one landmark share a single buffer and draw call.
function batch(){
  const pos=[],rgb=[];
  function tri(col,a,b,c){
    const t=tint(col);
    pos.push(...a,...b,...c);
    for(let i=0;i<3;i++) rgb.push(t.r,t.g,t.b);
  }
  function quad(col,a,b,c,d){tri(col,a,b,c);tri(col,a,c,d)}
  function box(col,x,y,z,w,h,d,roll=0){
    const u=w/2,v=h/2,r=d/2,s=Math.sin(roll),c=Math.cos(roll);
    const p=(i,j,k)=>[x+i*u*c-j*v*s,y+i*u*s+j*v*c,z+k*r];
    const a=p(-1,-1,1),b=p(1,-1,1),f=p(1,1,1),g=p(-1,1,1);
    const A=p(-1,-1,-1),B=p(1,-1,-1),F=p(1,1,-1),G=p(-1,1,-1);
    quad(col,a,b,f,g);quad(col,A,G,F,B);quad(col,a,g,G,A);
    quad(col,b,B,F,f);quad(col,g,f,F,G);quad(col,a,A,B,b);
  }
  function geometry(){
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geom.computeVertexNormals();
    return geom;
  }
  return {tri,quad,box,geometry};
}
const cabins=c=>[
  [99,-1,.98],[.235*c.length,1,1.04],[.526*c.length,-1,1.18],[.824*c.length,1,1],
  [c.length+31,0,1.53]
];
function cabinX(c,s,side,size){
  return c.center(s)+side*(c.width+6+5.3*size);
}
export function resortClearing(c,x,s){
  if(s>c.length+5) return Math.abs(x-c.center(s))<c.width+17;
  if(Math.abs(x-c.center(s))<c.width+3.9) return false;
  if(s>c.length-37) return Math.abs(x-c.center(s))<c.width+12;
  return cabins(c).some(([at,side,size])=>Math.abs(at-s)<10*size&&Math.abs(cabinX(c,at,side,size)-x)<8.5*size);
}

function lodge(g,lit){
  const {tri,box}=g;
  box(steel,0,-1.95,0,10.2,7.9,7.6);
  box(wood,0,4.0,0,10,4.1,7.5);
  for(let i=0;i<8;i++) box(0x603128,0,2.15+.5*i,0,10.04,.052,7.54);
  for(const side of [-1,1]){
    tri(wood,[-5,6,3.75*side],[5,6,3.75*side],[0,9,3.75*side]);
    for(const z of [-3.7,3.7]) box(timber,side*4.9,4,z,.26,4.22,.3);
    const slope=-side*Math.atan(.6);
    box(timber,side*2.83,7.28,0,6.72,.35,9.55,slope);
    box(0x9dbbda,side*2.83,7.48,0,6.68,.12,9.65,slope);
    box(snow,side*2.83,7.71,0,6.68,.41,9.72,slope);
    box(pine,side*2.81,7.17,4.795,6.6,.13,.08,slope);
    box(timber,side*2.14,6,3.85,4.48,.18,.2);
    box(pine,side*2.3,6.69,3.86,.18,1.45,.18);
    for(const z of [-2.3,0,2.3]){
      box(timber,side*5.03,4.47,z,.21,2.14,1.56);
      lit.box(0xffc15b,side*5.148,4.45,z,.045,1.8,1.21);
      box(wood,side*5.18,4.46,z,.08,1.96,.089);
      box(wood,side*5.18,4.51,z,.08,.1,1.46);
      box(snow,side*5.17,3.44,z,.42,.14,1.7);
    }
  }
  for(const x of [-3.7,-1.86,0,1.86,3.7]){
    box(timber,x,4.45,3.78,1.52,2.35,.21);
    lit.box(x===0?0xff803d:0xffd078,x,4.42,3.906,1.26,2,.06);
    box(wood,x,4.4,3.96,.087,2.12,.07);
    box(wood,x,4.59,3.96,1.39,.085,.07);
    box(snow,x,3.33,3.88,1.58,.15,.52);
  }
  box(timber,0,7.28,3.81,1.34,1.34,.16,Math.PI/4);
  lit.box(0xffdc7b,0,7.28,3.935,.98,.98,.09,Math.PI/4);
  box(wood,0,7.27,4,.13,1.5,.05);
  box(wood,0,7.27,4,1.5,.13,.05);
  box(wood,0,2.54,4.24,10.78,.37,1.72);
  box(timber,0,3.69,5,10.78,.18,.2);
  box(snow,0,3.83,5,10.82,.14,.26);
  for(let i=-10;i<=10;i++){
    box(pine,i*.51,3.15,5,.19,1,.12);
    if(i%5===0)box(timber,i*.51,.7,4.82,.25,4.4,.24);
  }
  box(0x784235,2.5,8.3,-1,.96,3.33,1.09);
  box(timber,2.5,9.99,-1,1.23,.24,1.34);
  box(snow,2.5,10.15,-1,1.28,.14,1.38);
}

function carrier(occupied){
  const g=batch(),{box}=g;
  box(steel,0,-.14,0,.18,.38,.52);
  box(dark,0,-.76,-.19,.11,1.26,.1);
  box(steel,0,-1.33,-.19,2.87,.103,.11);
  for(const sign of [-1,1]){
    box(dark,sign*1.38,-2.03,-.19,.09,1.55,.09);
    box(steel,sign*1.38,-2.78,.12,.09,.12,.72);
    box(dark,sign*1.38,-2.32,.14,.08,.08,.72);
    box(steel,sign*1.38,-2.11,.45,.08,.49,.08);
  }
  box(navy,0,-2.8,.04,2.8,.18,.72);
  box(navy,0,-2.31,-.238,2.72,.86,.15);
  box(occupied?orange:gold,0,-2.28,-.321,2.64,.53,.055);
  box(pale,0,-2.33,.45,2.81,.075,.084);
  if(occupied) for(const seat of [-1,0,1]){
    const x=seat*.83;
    const coat=[0xffba18,0xd53329,0x16a7cb][seat+1];
    box(coat,x,-2.34,.073,.54,.68,.43);
    box(navy,x,-1.832,.071,.36,.39,.37);
    box(0xff8b13,x,-1.83,.264,.32,.13,.08);
    for(const sign of [-1,1]){
      box(0x243452,x+sign*.132,-2.59,.3,.192,.22,.83);
      box(dark,x+sign*.132,-2.886,.609,.188,.61,.23);
      box(navy,x+sign*.132,-3.18,.622,.19,.29,.35);
      box(sign===1?gold:orange,x+sign*.132,-3.337,.68,.12,.062,1.79);
    }
  }
  return g.geometry();
}

function lift(group,c,first,material,seats){
  // Local X follows the cable, Z spans the two directions of travel.
  const second=first+51;
  const startX=c.center(first)+c.width+7,endX=c.center(second)-c.width-7;
  const dx=endX-startX,ds=second-first,len=Math.hypot(dx,ds),stage=batch();
  const base=c.height(first)+17.85;
  group.position.set(startX,base,-first);
  group.rotation.y=Math.atan2(ds,dx);
  const level=t=>-c.grade*ds*t;
  const rise=level(1);
  const slope=Math.atan2(rise,len);
  const pad=1.58;
  function cable(t){
    const u=t-Math.floor(t);
    return level(t)-pad*4*u*(1-u);
  }
  const {box}=stage;
  for(let i=-1;i<=2;i++){
    const at=i*len,y=level(i);
    const height=y+base-c.y(startX+i*dx,first+ds*i)+3;
    box(steel,at,y-height/2-.25,0,.68,height,.76);
    box(orange,at,y-height+3.65,0,1.15,4.2,1.25);
    box(pale,at,y-height+5.33,0,1.2,.32,1.3);
    box(navy,at,y-.62,0,.68,.55,7.24);
    box(pale,at,y-.34,0,.77,.15,7.31);
    for(const side of [-1,1]){
      const rail=side*2.68;
      box(dark,at,y-.25,rail,4,.21,.28,slope);
      for(const j of [-1.7,-.63,.63,1.7])box(steel,at+j,y-.12+j*rise/len,rail,.42,.34,.39,slope);
      if(i===2) continue;
      for(let q=0;q<10;q++){
        const t=i+q/10,a=cable(t),b=cable(t+.1),l=len*.1;
        box(navy,(t+.05)*len,(a+b)/2,rail,Math.hypot(l,b-a)+.04,.083,.084,Math.atan2(b-a,l));
      }
    }
  }
  group.add(new THREE.Mesh(stage.geometry(),material));
  const count=Math.ceil(len*3/16.4);
  const dummy=new THREE.Object3D();
  const lines=seats.map((seat,i)=>{
    const mesh=new THREE.InstancedMesh(seat,material,count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    group.add(mesh);
    return {mesh,dir:i?-1:1};
  });
  return (time,s)=>{
    group.visible=first-s<205&&first-s>-144;
    if(!group.visible) return;
    for(const {mesh,dir} of lines){
      for(let i=0;i<count;i++){
        const t=((3*(i+.12)/count+dir*time*4.25/len)%3+3)%3-1;
        dummy.position.set(t*len,cable(t),dir*2.68);
        dummy.rotation.set(Math.sin(time*1.6+8*t)*.054,dir*Math.PI/2,0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

// Compact, chamfered letterforms stay sharp for distant and near cameras.
const letters={
 F:[[0,0,67,0,67,23,28,23,28,41,59,41,59,63,28,63,28,100,0,100]],
 I:[[0,0,28,0,28,100,0,100]],
 N:[[0,0,26,0,49,49,49,0,75,0,75,100,50,100,26,51,26,100,0,100]],
 S:[[13,0,59,0,70,12,70,32,43,32,43,21,27,21,27,38,58,38,70,50,70,88,58,100,12,100,0,88,0,68,27,68,27,79,43,79,43,61,12,61,0,49,0,12]],
 H:[[0,0,28,0,28,38,45,38,45,0,73,0,73,100,45,100,45,61,28,61,28,100,0,100]],
 D:[[0,0,56,0,73,17,73,83,56,100,0,100],[28,22,41,22,45,26,45,74,41,78,28,78]],
 E:[[0,0,64,0,64,22,28,22,28,39,59,39,59,60,28,60,28,78,64,78,64,100,0,100]],
 P:[[0,0,58,0,70,12,70,54,58,66,28,66,28,100,0,100],[28,21,43,21,43,45,28,45]],
 O:[[12,0,60,0,72,12,72,88,60,100,12,100,0,88,0,12],[28,22,44,22,44,78,28,78]],
 R:[[0,0,59,0,71,12,71,49,58,60,75,100,45,100,32,63,28,63,28,100,0,100],[28,21,44,21,44,43,28,43]],
 T:[[0,0,72,0,72,23,50,23,50,100,22,100,22,23,0,23]]
};
function word(g,text,x,y,z,height,col){
  const size=height/100;
  const span=ch=>ch===' '?25:11+Math.max(...letters[ch][0].filter((_,i)=>i%2===0));
  let offset=-[...text].reduce((s,ch)=>s+span(ch),-11)*.5;
  for(const ch of text){
    if(ch!==' '){
      const paths=letters[ch].map(points=>{
        const path=[];
        for(let i=0;i<points.length;i+=2){
          const dy=50-points[i+1];
          path.push(new THREE.Vector2(points[i],dy));
        }
        return path;
      });
      const verts=paths.flat().map(v=>[x+size*(offset+v.x+.176*v.y),y+size*v.y,z]);
      for(const tri of THREE.ShapeUtils.triangulateShape(paths[0],paths.slice(1)))g.tri(col,...tri.map(i=>verts[i]));
    }
    offset+=span(ch);
  }
}

function finish(g,l,c){
  const half=c.width+4.5,s=c.length,x=c.center(s),base=c.height(s);
  const {box}=g;
  function stripe(x1,x2,y1,y2,color,z=1.105){
    l.quad(color,[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]);
  }
  for(const sign of [-1,1]){
    const xx=sign*half;
    box(navy,xx,4.82,0,1.92,13.24,2.12);
    box(orange,xx,1.29,0,2.12,5.32,2.36);
    box(gold,xx,3.56,0,2.16,.58,2.38);
    for(let i=0;i<3;i++){
      const top=4.5+i*.95;
      l.quad(gold,[xx-.85,top,1.07],[xx+.85,top+.5,1.07],[xx+.85,top+1.03,1.07],[xx-.85,top+.53,1.07]);
    }
    for(let i=0;i<10;i++)box(steel,sign*(i+.5)*half/10,7.7,.2,.13,half/8,.14,(i%2?1:-1)*.99);
    box(steel,xx/2,7.16,0,half,.16,.69);
    for(let i=0;i<5;i++)for(let j=0;j<4;j++){
      const left=sign*(6+i*.72);
      if((i+j)%2===0)stripe(left,left+sign*.72,8.12+j*.72,8.84+j*.72,snow);
    }
    for(let j=0;j<3;j++) {
      const u=sign*(4+j*.52);
      l.quad(j===0?orange:gold,[u,8.14,1.115],[u+sign*.31,8.14,1.115],
        [u+sign*.73,10.96,1.115],[u+sign*.4,10.96,1.115]);
    }
    const labelX=(half+10)*.5*sign;
    word(l,'DFE',labelX,10.19,1.12,1.23,snow);
    word(l,'SPORTS',labelX,8.96,1.12,.76,gold);
  }
  box(navy,0,9.56,0,half*2+2,3.16,2.2);
  box(orange,0,11.2,0,half*2+2.15,.29,2.24);
  box(gold,0,7.94,0,half*2+2.15,.22,2.26);
  word(l,'FINISH',0,9.56,1.12,1.98,snow);

  // Line and crowd barriers hug the local pitch, even on the steep course.
  const ground=(u,d,h=0)=>[u,c.y(x+u,s+d)-base+h,-d];
  const n=Math.ceil(half/.64);
  for(let i=-n;i<n;i++)for(let j=-1;j<2;j++){
    const a=half*i/n,b=half*(i+1)/n,d=j*.64-.32;
    l.quad((i+j)%2?navy:snow,ground(a,d,.085),ground(b,d,.085),ground(b,d+.64,.085),ground(a,d+.64,.085));
  }
  const coats=[orange,0x00bfc7,0x1e5ed2,gold,0xc14395,0x168878,snow];
  for(const side of [-1,1]){
    const point=(d,offset,h)=>ground(c.center(s+d)-x+side*(c.width+offset),d,h);
    for(let i=-8;i<7;i++){
      const d=i*4;
      const [u,v,z]=point(d,4.52,0);
      box(dark,u,v+.5,z,.13,1.6,.13);
      l.quad(i%2?orange:navy,point(d,4.52,.1),point(d+4,4.52,.1),point(d+4,4.52,1.05),point(d,4.52,1.05));
      l.quad(gold,point(d,4.52,1.05),point(d+4,4.52,1.05),point(d+4,4.52,1.15),point(d,4.52,1.15));
      if(i%3===0&&i!==0){
        box(pale,u,v+2.56,z,.083,5.31,.083);
        l.tri(i%2?gold:orange,[u,v+5.1,z],[u-side*1.96,v+4.52,z+.18],[u,v+3.95,z]);
      }
    }
    for(let i=0;i<33;i++){
      const d=(i-15)*1.05;
      if(Math.abs(d)<1.95)continue;
      const [u,v,z]=point(d,5.4+.49*Math.sin(i*90),0);
      const color=coats[(i*5+side+2)%coats.length];
      const top=v+1.47+.18*Math.sin(70*i);
      box(dark,u,top-1.2,z,.39,1.03,.37);
      box(color,u,top-.44,z,.57,.87,.48);
      box(0xd79470,u,top+.11,z,.32,.33,.31);
      box(coats[(i*2+1)%coats.length],u,top+.34,z,.4,.24,.42);
      const wave=i%3!==0;
      box(color,u-.34*side,top+(wave?.044:-.35),z,.17,.69,.23,(wave?.69:-.24)*side);
      if(wave)box(navy,u-.59*side,top+.32,z,.21,.2,.21);
    }
  }
  const strung=t=>ground(c.center(s+16)-x+half*(t*2-1),16,7.8-6*t*(1-t));
  for(let i=0;i<=26;i++){
    const a=strung(i/26);
    if(i===0||i===26)box(steel,a[0],a[1]-4.1,a[2],.15,8.62,.15);
    if(i===26)break;
    const b=strung((i+1)/26),d=strung((i+.5)/26);
    l.tri([gold,orange,snow,0x0487c7][i%4],a,b,[d[0],d[1]-1,d[2]]);
  }
}
export function addResort(scene,c){
  const material=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  const light=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true});
  const root=new THREE.Group();
  root.name='Alpine resort';
  scene.add(root);
  function landmark(s,normal,signage,x){
    const group=new THREE.Group();
    group.position.set(x,c.y(x,s),-s);
    group.add(new THREE.Mesh(normal.geometry(),material),new THREE.Mesh(signage.geometry(),light));
    root.add(group);
    return group;
  }
  const walls=batch(),windows=batch();
  lodge(walls,windows);
  const chalet=landmark(0,walls,windows,0);
  cabins(c).forEach(([s,side,size],i)=>{
    const cabin=i?chalet.clone():chalet;
    const x=cabinX(c,s,side,size);
    cabin.position.set(x,c.y(x,s)-.6,-s);
    cabin.rotation.y=side*-.69;
    cabin.scale.setScalar(size);
    if(i)root.add(cabin);
  });
  const steelwork=batch(),flags=batch();
  finish(steelwork,flags,c);
  landmark(c.length,steelwork,flags,c.center(c.length));
  const landmarks=root.children.slice();
  const seats=[carrier(false),carrier(true)];
  const lifts=[18,c.length*.35,c.length*.653].map(s=>{
    const group=new THREE.Group();
    root.add(group);
    return lift(group,c,s,material,seats);
  });
  const update=(time,s)=>{
    for(const fn of lifts)fn(time,s);
    for(const marker of landmarks){
      const d=-marker.position.z-s;
      marker.visible=d<225&&d>-31;
    }
  };
  update(0,0);
  return update;
}

// All moving obstacles of a given type share one mesh. Local -Z is downhill.
const cherry=0xdb2228,black=0x0b1324,aqua=0x02d6cb,brass=0xf0961d;
function sled(){
  const g=batch(),{box}=g;
  for(const side of [-1,1]){
    const xx=side*.43;
    box(cherry,xx,.073,0,.117,.14,1.96);
    box(steel,xx,.033,.04,.13,.044,1.84);
    box(cherry,xx,.19,-.926,.12,.32,.14);
    box(cherry,xx,.36,-.838,.13,.12,.31);
    box(snow,xx,.447,-.821,.124,.065,.21);
    for(const z of [-.56,.57])box(cherry,xx,.21,z,.11,.29,.11);
    box(cherry,xx,.41,-.035,.13,.31,1.68);
    box(gold,xx,.46,-.035,.146,.064,1.67);
  }
  box(wood,0,.306,.027,.986,.125,1.69);
  box(cherry,0,.422,.846,1,.24,.092);
  box(gold,0,.432,.9,.61,.088,.025);
  // Mismatched hard-shell suitcases, complete with brass buckles and handles.
  function luggage(x,y,z,w,h,d,col,roll){
    const part=(color,dx,dy,dz,bw,bh,bd)=>box(color,x+dx*Math.cos(roll)-dy*Math.sin(roll),y+dx*Math.sin(roll)+dy*Math.cos(roll),z+dz,bw,bh,bd,roll);
    part(col,0,0,0,w,h,d);
    part(navy,0,0,0,w+.018,.028,d+.02);
    for(const side of [-1,1]){
      part(wood,side*w*.31,0,0,.066,h+.021,d+.035);
      part(gold,side*w*.31,.042,d*.5+.026,.069,.061,.022);
      part(timber,side*.093,.018,d*.5+.047,.032,.041,.079);
    }
    part(timber,0,.018,d*.5+.087,.212,.042,.031);
  }
  luggage(.008,.58,.2,.884,.381,1.05,aqua,.018);
  luggage(.026,.954,.24,.96,.324,.919,brass,-.074);
  luggage(-.079,1.285,.39,.768,.304,.58,cherry,.162);
  // A pair of tips and a bright pennant clear the top of the pile.
  for(const side of [-1,1]){
    const a=side*.19;
    box(dark,side*.16,1.062,-.556,.163,1.55,.099,-a);
    box(gold,side*.283,1.685,-.555,.171,.066,.111,-a);
    box(snow,side*.302,1.76,-.554,.17,.039,.111,-a);
  }
  box(steel,.403,1.28,-.41,.029,1.84,.032);
  g.tri(orange,[.403,2.21,-.41],[.403,1.85,-.41],[.925,1.93,-.16]);
  return g.geometry();
}

function mascot(){
  const g=batch(),{box}=g;
  // Low-poly ellipsoids for a waddling penguin riding short skis.
  function egg(color,x,y,z,w,h,d,roll=0){
    const n=10,rings=7,s=Math.sin(roll),c=Math.cos(roll);
    function p(i,j){
      const a=Math.PI*(j/rings-.5),b=2*Math.PI*i/n;
      const u=Math.sin(b)*w*Math.cos(a),v=Math.sin(a)*h;
      return [x+c*u-s*v,y+s*u+c*v,z+Math.cos(b)*d*Math.cos(a)];
    }
    for(let i=0;i<n;i++)for(let j=0;j<rings;j++){
      if(j===0)g.tri(color,p(i,j),p(i+1,j+1),p(i,j+1));
      else if(j===rings-1)g.tri(color,p(i,j),p(i+1,j),p(i,j+1));
      else g.quad(color,p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1));
    }
  }
  for(const sign of [-1,1]){
    const xx=.21*sign;
    box(aqua,xx,.055,-.02,.189,.074,1.68);
    box(navy,xx,.034,-.022,.197,.041,1.684);
    box(cherry,xx,.137,-.836,.186,.16,.07);
    box(gold,xx,.091,.65,.193,.02,.096);
    box(brass,xx,.158,-.044,.265,.138,.434);
    egg(navy,sign*.551,.863,0,.14,.398,.197,sign*1.025);
  }
  egg(black,0,.694,.003,.523,.626,.476);
  egg(snow,0,.672,-.284,.398,.505,.267);
  egg(navy,0,1.32,0,.452,.43,.408);
  // Looking back uphill with the scarf streaming out behind it.
  for(const sign of [-1,1]){
    egg(snow,.157*sign,1.323,.246,.194,.222,.161);
    egg(black,.149*sign,1.36,.394,.052,.067,.039);
    box(snow,.149*sign+.013,1.386,.43,.022,.027,.015);
  }
  g.tri(gold,[-.151,1.304,.398],[.151,1.304,.398],[0,1.239,.62]);
  for(const side of [-1,1])g.tri(brass,[side*.151,1.304,.398],[0,1.239,.62],[0,1.161,.39]);
  egg(cherry,0,1.045,.033,.505,.12,.445);
  box(cherry,.325,.976,.574,.23,.071,.67);
  box(gold,.325,.976,.811,.235,.077,.076);
  egg(cherry,0,1.607,-.01,.473,.283,.442);
  egg(gold,0,1.543,-.005,.495,.097,.448);
  egg(snow,-.133,1.937,-.027,.145,.135,.136);
  return g.geometry();
}

function groomer(){
  const g=batch(),{box}=g;
  box(steel,0,.57,.065,2.68,.814,3.2);
  box(gold,0,1.07,.13,2.86,.296,3.21);
  box(brass,0,1.349,.907,2.26,.552,1.446);
  // Cab and wrap-around windscreen.
  box(navy,0,1.852,-.594,2.32,1.42,1.814);
  box(0x2f759c,0,2.02,-.594,2.369,.923,1.883);
  box(gold,0,2.574,-.596,2.59,.201,2.035);
  box(snow,0,2.709,-.596,2.56,.099,2.026);
  box(navy,0,2.04,-.602,.086,1.13,1.97);
  box(dark,0,2.813,-.46,.38,.09,.31);
  box(orange,0,2.955,-.46,.256,.236,.255);
  box(gold,0,2.987,-.46,.282,.088,.275);
  for(const side of [-1,1]){
    const xx=1.31*side;
    box(black,xx,.458,.064,.826,.791,3.7);
    for(let i=-7;i<=7;i++){
      const z=i*.251+.065;
      for(const y of [.064,.85])box(dark,xx,y,z,.86,.139,.117);
    }
    for(let i=-2;i<=2;i++)box(steel,side*1.725,.455,.064+i*.666,.056,.469,.475);
    for(const z of [-1.526,.32])box(brass,side*1.16,2.007,z,.111,1.03,.135);
    box(navy,side*1.16,1.995,-.46,.134,1.02,.102);
    box(orange,side*1.055,1.259,1.757,.387,.194,.121);
    box(pale,side*1.016,2.383,-1.577,.294,.162,.144);
    box(steel,side*.72,.496,-1.81,.197,.256,1.095);
    box(brass,side*1.813,.72,-1.989,.104,.775,.407);
  }
  // Rear caution panel and groomer blade.
  box(navy,0,1.086,1.781,2.417,.412,.121);
  for(let i=-3;i<=3;i++)box(gold,.316*i,1.09,1.858,.16,.396,.039,.516);
  for(let i=-3;i<=3;i++)box(dark,i*.204,1.449,1.646,.125,.228,.054);
  box(gold,0,.583,-2.062,3.815,.939,.265);
  box(steel,0,.142,-2.139,3.84,.178,.317);
  box(snow,0,1.074,-2.057,3.826,.101,.283);
  return g.geometry();
}

const trafficModels={sled,mascot,snowcat:groomer};
export function makeTrafficGeometry(type){return trafficModels[type]()}

export function addTraffic(scene,c,clip=null){
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.clippingPlanes=clip;material.clipIntersection=true;
  const meshes={};
  const dummy=new THREE.Object3D();
  let capacity=0,shadow;
  function register(mesh){
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.count=0;
    scene.add(mesh);
    return mesh;
  }
  // Reserve a complete traffic pool, including cases where the actors bunch up.
  function reserve(count){
    capacity=Math.max(8,count*2);
    if(!shadow){
      shadow=register(new THREE.InstancedMesh(new THREE.CircleGeometry(1,10),
        new THREE.MeshBasicMaterial({color:[0x578ab7,0x67467c,0x102041][c.index],opacity:.44,transparent:true,depthWrite:false,side:THREE.DoubleSide}),capacity));
      return;
    }
    function grow(mesh){
      scene.remove(mesh);mesh.dispose();
      return register(new THREE.InstancedMesh(mesh.geometry,mesh.material,capacity));
    }
    shadow=grow(shadow);
    for(const key in meshes)meshes[key]=grow(meshes[key]);
  }
  const reset=m=>{m.count=0;m.visible=false};
  const commit=m=>{if(m.count){m.instanceMatrix.needsUpdate=true;m.visible=true}};
  return r=>{
    const count=r.traffic?.length||0;
    if(count>capacity)reserve(count);
    if(!shadow)return;
    reset(shadow);
    for(const k in meshes)reset(meshes[k]);
    if(!count)return;
    for(const o of r.traffic){
      const d=o.s-r.s;
      if(d < -15||d>175)continue;
      const type=o.type;
      const mesh=meshes[type]||(meshes[type]=register(new THREE.InstancedMesh(makeTrafficGeometry(type),material,capacity)));
      const {x,s}=o,y=c.y(x,s),yaw=-o.angle-o.spin;
      const pitch=Math.atan(c.y(x,s+.5)-c.y(x,s-.5));
      const cant=Math.atan(c.y(x+.5,s)-c.y(x-.5,s));
      const lift=o.air||0,mass=type==='snowcat',bird=type==='mascot';
      const wobble=(mass?.012:bird?.133:.046)*Math.sin(r.time*(bird?8.3:6.3)+x*.4);
      const jolt=o.hit?Math.min(.84,lift*.64):0;
      dummy.scale.setScalar(1);
      dummy.position.set(x,y+.048+lift,-s);
      dummy.rotation.set(pitch+jolt,yaw,cant+wobble,'ZXY');
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++,dummy.matrix);
      const a=mass?1.88:bird?.625:.74,b=mass?2.33:1.03;
      dummy.scale.set(a,b,1);
      const sx=x-.18-.36*lift,ss=s-.106;
      dummy.position.set(sx,c.y(sx,ss)+.072,-ss);
      dummy.rotation.set(pitch-Math.PI/2,0,cant,'ZXY');
      dummy.updateMatrix();
      shadow.setMatrixAt(shadow.count++,dummy.matrix);
    }
    for(const k in meshes)commit(meshes[k]);
    commit(shadow);
  };
}
