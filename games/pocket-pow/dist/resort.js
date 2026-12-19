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

// Cross sections run nose to tail along local +Z. Each is defined by
// [station, centre height, half width, half height]. Chamfering the corners
// keeps windows, jackets and vehicle bodies legible in the small chase view.
function shell(g,color,...sections){
  const rings=sections.map(([z,y,w,h])=>[
    [.64*w,y-h,z],[w,y-.49*h,z],[w,y+.53*h,z],[.62*w,y+h,z],
    [-.62*w,y+h,z],[-w,y+.53*h,z],[-w,y-.49*h,z],[-.64*w,y-h,z]
  ]);
  const last=rings.length-1;
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    for(let k=0;k<last;k++){
      const a=rings[k],b=rings[k+1];
      g.quad(color,a[i],a[j],b[j],b[i]);
    }
    if(i>0&&j){
      g.tri(color,rings[0][0],rings[0][j],rings[0][i]);
      g.tri(color,rings[last][0],rings[last][i],rings[last][j]);
    }
  }
}

// Static struts and articulated limbs are baked directly into the shared mesh.
function strut(g,col,a,b,width,end=width,n=6){
  const dir=new THREE.Vector3().subVectors(new THREE.Vector3(...b),new THREE.Vector3(...a)).normalize();
  const u=new THREE.Vector3(Math.abs(dir.y)>.95?1:0,Math.abs(dir.y)>.95?0:1,0).cross(dir).normalize();
  const v=new THREE.Vector3().crossVectors(dir,u);
  function ring(p,r){
    return Array.from({length:n},(_,i)=>{
      const t=i*2*Math.PI/n;
      return new THREE.Vector3(...p).addScaledVector(u,r*Math.cos(t)).addScaledVector(v,r*Math.sin(t)).toArray();
    });
  }
  const near=ring(a,width),far=ring(b,end);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    g.quad(col,near[i],near[j],far[j],far[i]);
    g.tri(col,a,near[j],near[i]);g.tri(col,b,far[i],far[j]);
  }
}

const signalRed=0xfa2331,signalBlue=0x177bff,glass=0x136c96,iceGlass=0x79ecff;
function helmet(g,y,z,color){
  const {box}=g;
  shell(g,color,[z-.18,y,.156,.14],[z,y+.012,.217,.215],[z+.192,y,.16,.159]);
  box(black,0,y-.012,z,.445,.075,.265);
  box(black,0,y-.02,z-.166,.399,.161,.105);
  box(gold,0,y-.024,z-.225,.341,.113,.028);
  box(snow,-.081,y+.005,z-.242,.115,.022,.012,.13);
  box(dark,0,y-.046,z+.18,.346,.102,.048);
  box(pale,0,y-.045,z+.212,.179,.043,.028);
}

function snowmobile(stolen){
  const g=batch(),{box}=g;
  const coat=stolen?orange:signalBlue,paint=stolen?0xfc5c1f:cherry;
  // A single continuous track with exposed traction lugs at the back.
  shell(g,black,[-.42,.29,.32,.19],[.83,.266,.34,.227],[1.32,.334,.32,.157]);
  for(let i=0;i<8;i++)box(dark,0,.063,.022+i*.156,.699,.096,.067);
  for(const y of [.201,.324,.446])box(steel,0,y,1.32,.65,.044,.052);
  box(steel,0,.506,.375,.93,.112,1.89);
  box(black,0,.698,.481,.577,.279,1.51);
  box(navy,0,.834,.53,.583,.111,1.221);
  shell(g,paint,[-1.35,.626,.236,.123],[-.87,.759,.529,.336],[-.22,.714,.436,.261]);
  shell(g,navy,[-1.344,.524,.248,.058],[-.847,.559,.545,.115],[-.196,.53,.433,.071]);
  box(snow,0,.668,-1.36,.398,.112,.055);
  shell(g,glass,[-.875,1.043,.38,.076],[-.56,1.164,.314,.19],[-.521,1.168,.308,.19]);
  box(iceGlass,0,1.351,-.54,.411,.043,.067);
  box(black,0,1.153,-.35,.924,.069,.079);
  // Rear light bar sits just above the cargo box.
  box(navy,0,.855,1.001,.882,.298,.519);
  box(pale,0,1.01,1.001,.918,.062,.455);
  box(cherry,0,.763,1.279,.483,.14,.04);
  box(gold,0,.763,1.303,.235,.062,.025);
  for(const side of [-1,1]){
    const x=.602*side,knee=[side*.285,.827,-.133];
    box(black,x,.067,-.74,.227,.132,1.396);
    strut(g,black,[x,.071,-1.403],[x,.247,-1.621],.105,.073);
    strut(g,paint,[x,.254,-1.613],[x,.316,-1.492],.076,.064);
    strut(g,steel,[x,.14,-.777],[.321*side,.668,-.751],.054);
    strut(g,navy,[x,.14,-.777],[side*.306,.468,-.273],.043);
    box(snow,.522*side,.775,-.825,.04,.085,.284);
    box(stolen?gold:side<0?signalRed:signalBlue,side*.32,1.11,.99,.23,.17,.295);
    box(black,side*.325,.62,.165,.192,.162,.369);
    strut(g,dark,[side*.31,.674,.221],knee,.098,.118);
    strut(g,navy,knee,[side*.161,.991,.359],.132,.159);
    const elbow=[side*.338,1.212,.116];
    strut(g,coat,[side*.202,1.453,.149],elbow,.119,.094);
    strut(g,coat,elbow,[side*.398,1.152,-.254],.094,.081);
    box(black,side*.403,1.152,-.324,.151,.15,.19);
  }
  strut(g,coat,[0,.974,.357],[0,1.505,.138],.245,.301,8);
  box(navy,0,1.273,.445,.398,.432,.176);
  box(stolen?orange:snow,0,1.277,.539,.311,.293,.028);
  if(stolen){
    for(const d of [-1,1])box(snow,d*.06,1.285,.56,.184,.043,.016,-d*.811);
  }else box(cherry,0,1.279,.558,.193,.057,.02);
  box(stolen?gold:cherry,0,1.284,.558,.061,.193,.022);
  helmet(g,1.736,.051,stolen?navy:snow);
  return g.geometry();
}

export const rotorHeight=2.86;
function mainRotor(){
  const g=batch();
  strut(g,steel,[0,-.115,0],[0,.069,0],.185,.139,8);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,s=Math.sin(a),c=Math.cos(a);
    const p=(r,h,w)=>[c*r-s*w,h,s*r+c*w];
    for(const [col,r,t] of [[steel,.12,.59],[black,.59,3.12],[snow,3.12,3.33],[signalRed,3.33,3.65]]){
      g.quad(col,p(r,.022,.123),p(t,.022,.123),p(t,-.021,-.118),p(r,-.021,-.118));
      g.quad(col,p(r,.022,.123),p(r,-.032,.123),p(t,-.032,.123),p(t,.022,.123));
    }
  }
  return g.geometry();
}

function helicopter(stolen){
  const g=batch(),{box}=g;
  const paint=stolen?0xff600a:signalRed,band=stolen?0x0878d2:navy;
  // Sloped canopy, chin lamp and tapered engine fairing.
  shell(g,paint,[-2.48,1.116,.337,.173],[-1.68,1.243,.913,.683],
    [-.69,1.356,1.037,.929],[.58,1.388,.946,.897],[1.446,1.517,.543,.458]);
  shell(g,glass,[-2.391,1.387,.546,.22],[-1.548,1.673,.94,.569],[-.743,1.728,1.051,.552]);
  strut(g,band,[0,1.466,-2.43],[0,2.265,-1.548],.061);
  shell(g,snow,[-2.422,1.095,.48,.098],[-1.711,1.032,.97,.131],
    [-.681,1.061,1.084,.116],[.619,1.089,.974,.121],[1.212,1.248,.579,.079]);
  shell(g,band,[-1.315,.616,.544,.102],[.441,.637,.7,.18],[1.325,1.287,.402,.309]);
  shell(g,navy,[-2.324,.579,.186,.166],[-2.051,.659,.238,.237],[-1.747,.713,.17,.186]);
  box(0xfff082,0,.541,-2.349,.282,.22,.069);
  shell(g,band,[-.84,2.219,.437,.133],[-.13,2.278,.621,.326],[1.167,2.112,.497,.217]);
  strut(g,steel,[0,2.53,0],[0,rotorHeight,0],.092);
  // Tapered tail boom and angled fin, with warning bands.
  shell(g,paint,[.91,1.615,.462,.409],[3.344,1.821,.195,.191],[4.73,1.936,.116,.104]);
  shell(g,snow,[2.681,1.762,.288,.273],[3.083,1.804,.239,.233]);
  shell(g,band,[4.046,1.87,.094,.18],[4.679,2.193,.075,.573],[4.948,2.272,.065,.494]);
  box(snow,0,2.729,4.783,.158,.082,.34);
  box(paint,0,1.779,3.465,2.074,.077,.278);
  box(navy,0,1.946,4.579,.57,.152,.147);
  for(const d of [-1,1]){
    strut(g,black,[.26,1.946,4.579],[.26,1.946+.55*d,4.579+.29*d],.074,.063,4);
    strut(g,snow,[.26,1.946+.55*d,4.579+.29*d],[.26,1.946+.68*d,4.579+.357*d],.068,.067,4);
    box(d<0?signalRed:aqua,d*1.024,1.808,3.462,.118,.121,.205);
    // Cabin doors, windows, runners and foot rails.
    const x=d*.974;
    box(paint,x,1.462,-.292,.142,1.225,1.067);
    box(navy,x*1.064,1.771,-.286,.067,.625,.934);
    box(glass,x*1.09,1.789,-.282,.045,.497,.798);
    box(iceGlass,x*1.12,1.957,-.372,.022,.061,.49);
    box(snow,x*1.077,1.055,-.278,.086,.224,1.102);
    box(band,x*1.087,1.329,.016,.058,.081,.247);
    strut(g,steel,[d*.34,2.126,.974],[d*.34,2.186,1.412],.146,.171,8);
    box(black,d*.34,2.193,1.421,.246,.202,.023);
    strut(g,band,[x,.09,-1.754],[x,.09,1.44],.086);
    strut(g,band,[x,.09,-1.754],[x,.316,-2.143],.086,.077);
    for(const z of [-1.082,.681])strut(g,steel,[x,.083,z],[d*.525,.636,z],.066);
    box(snow,d*.941,1.481,.61,.047,.446,.144);
    box(snow,d*.941,1.481,.61,.048,.147,.456);
  }
  return g.geometry();
}

function rival(){
  const g=batch(),{box}=g,lime=0xc3ff19,violet=0x6630be;
  for(const d of [-1,1]){
    const x=d*.236,knee=[x+.078,.546,-.196];
    box(violet,x,.038,0,.157,.065,1.889);
    box(lime,x,.074,.717,.159,.016,.149);
    box(lime,x,.123,-.929,.155,.156,.107);
    box(black,x,.178,.033,.196,.244,.363);
    box(aqua,x,.247,.048,.221,.046,.34);
    strut(g,dark,[x,.288,.071],knee,.081,.114);
    strut(g,navy,knee,[d*.115,.91,.174],.12,.129);
    const hand=[d*.559,1.027,-.292],elbow=[d*.412,1.112,.032];
    strut(g,lime,[d*.203,1.389,-.029],elbow,.113,.091);
    strut(g,violet,elbow,hand,.091,.068);
    strut(g,steel,hand,[d*.663,.102,.903],.018);
    box(black,d*.659,.166,.823,.09,.044,.092);
    box(black,...hand,.144,.133,.168);
  }
  strut(g,lime,[0,.842,.211],[0,1.419,-.059],.245,.287,8);
  box(violet,0,1.233,.329,.396,.51,.207);
  box(black,0,1.146,.446,.33,.221,.082);
  box(aqua,0,1.354,.446,.356,.061,.064);
  box(lime,0,1.16,.49,.181,.033,.015);
  helmet(g,1.638,-.168,violet);
  return g.geometry();
}

function barricade(){
  const g=batch(),{box}=g;
  for(const d of [-1,1]){
    const x=1.279*d;
    box(black,x,.068,0,.375,.127,.956);
    box(steel,x,.686,0,.167,1.274,.142);
    box(black,x,1.317,0,.312,.087,.247);
    box(brass,x,1.425,0,.197,.151,.183);
    box(gold,x,1.441,0,.213,.064,.198);
  }
  for(const y of [.453,1.011]){
    box(snow,0,y,0,3.548,.429,.173);
    for(let i=-3;i<=3;i++){
      const x=i*.458;
      box(signalRed,x,y,0,.243,.382,.196,-.53);
    }
    box(navy,0,y-.217,0,3.548,.04,.178);
  }
  return g.geometry();
}

function repairBox(){
  const g=batch(),{box}=g,teal=0x008d7a,mint=0x16e6b1;
  box(teal,0,.635,0,1.429,1.224,1.427);
  box(mint,0,.642,0,1.461,1.082,1.461);
  box(navy,0,.087,0,1.494,.159,1.494);
  box(navy,0,1.195,0,1.5,.09,1.5);
  box(mint,0,1.303,0,1.497,.121,1.497);
  for(const side of [-1,1]){
    for(const z of [-1,1])box(teal,side*.633,.658,z*.637,.203,.985,.206);
    box(snow,0,.657,side*.735,.782,.264,.044);
    box(snow,0,.657,side*.735,.266,.769,.046);
    box(snow,side*.735,.657,0,.045,.261,.786);
    box(snow,side*.735,.657,0,.048,.772,.265);
  }
  box(snow,0,1.371,0,.815,.023,.257);
  box(snow,0,1.371,0,.263,.024,.815);
  return g.geometry();
}

function snowball(){
  const g=batch(),shell=new THREE.IcosahedronGeometry(1.3,2),a=shell.attributes.position;
  const p=i=>[a.getX(i),a.getY(i)+1.3,a.getZ(i)];
  for(let i=0;i<a.count;i+=3){
    const tone=[0xe8f6ff,0xc4defa,0xf6fbff,0xeafaff,0xd0efff,0xb6d6f6,0xe6f8ff][(i*11)%7];
    g.tri(tone,p(i),p(i+1),p(i+2));
  }
  shell.dispose();
  // Pieces of a runaway snowman leave a visible reference for the roll.
  for(const d of [-1,1])g.box(black,d*.445,1.627,1.135,.239,.239,.178,d*.2);
  for(let i=-2;i<=2;i++)g.box(navy,i*.248,.748+i*i*.053,1.145,.145,.14,.165);
  strut(g,orange,[0,1.213,1.209],[.159,1.169,1.556],.169,.029);
  return g.geometry();
}

const trafficModels={sled,mascot,snowcat:groomer,patrol:()=>snowmobile(false),ride:()=>snowmobile(true),
  heli:()=>helicopter(false),chopper:()=>helicopter(true),rotor:mainRotor,rival,
  barricade,crate:repairBox,ball:snowball};
export function makeTrafficGeometry(type){return trafficModels[type]()}

// Reuse the same pose and metre-scale shadows in the instanced and Canvas
// views. Returned matrices are scratch values, consumed before the next actor.
export function trafficPose(c){
  const dummy=new THREE.Object3D();
  const rotorPivot=new THREE.Matrix4(),rotorSpin=new THREE.Matrix4(),rotorWorld=new THREE.Matrix4();
  const value={body:new THREE.Matrix4(),rotor:null,shadow:dummy.matrix};
  return (r,o)=>{
    const {type,x,s,player}=o;
    const y=c.y(x,s),yaw=-(o.angle||0)-(o.spin||0);
    const pitch=Math.atan(c.y(x,s+.5)-c.y(x,s-.5));
    const cant=Math.atan(c.y(x+.5,s)-c.y(x-.5,s));
    const lift=o.air||0,mass=type==='snowcat',bird=type==='mascot',ski=type==='rival';
    const flying=type==='chopper'||type==='heli',bike=type==='patrol'||type==='ride';
    const barrel=type==='ball',fence=type==='barricade',pickup=type==='crate';
    const wobble=(fence||pickup?0:mass?.012:bird?.133:bike?.019:.046)*Math.sin(r.time*(bird?8.3:6.3)+x*.4);
    const jolt=o.hit?Math.min(.84,lift*.64):0;
    const steer=player?r.steer||0:Math.sin(o.angle||0);
    dummy.scale.setScalar(1);
    dummy.position.set(x,y+.048+lift,-s);
    if(flying){
      dummy.position.y+=.065*Math.sin(r.time*5);
      dummy.rotation.set(-.1+jolt+.02*Math.sin(r.time*3.2),yaw,-.25*steer+wobble,'YXZ');
    }else if(barrel){
      // Roll around the centre of the ball rather than its point on the snow.
      dummy.position.y+=1.3;
      dummy.rotation.set(-s/1.3,yaw,0,'YXZ');
      dummy.translateY(-1.3);
    }else{
      const lean=bike?-.19*steer:ski?-.24*steer:0;
      dummy.rotation.set(pitch+jolt,yaw,cant+lean+wobble,'ZXY');
    }
    dummy.updateMatrix();
    value.body.copy(dummy.matrix);
    value.rotor=null;
    if(flying){
      rotorPivot.makeTranslation(0,rotorHeight,0);
      rotorSpin.makeRotationY(r.time*19.4);
      rotorWorld.multiplyMatrices(dummy.matrix,rotorPivot).multiply(rotorSpin);
      value.rotor=rotorWorld;
    }
    const a=flying?1.63:mass?1.88:fence?1.78:barrel?1.29:bird?.625:.74;
    const b=flying?2.37:mass?2.33:fence?.55:barrel?1.29:bike?1.42:1.03;
    dummy.scale.set(a,b,1);
    const sx=x-.18-.36*lift,ss=s-.106;
    dummy.position.set(sx,c.y(sx,ss)+.072,-ss);
    dummy.rotation.set(pitch-Math.PI/2,0,cant,'ZXY');
    dummy.updateMatrix();
    return value;
  };
}

export function addTraffic(scene,c,clip=null){
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.clippingPlanes=clip;material.clipIntersection=true;
  // Patrol traffic behind the chase camera can be cut away like trees.
  // The pilot's own tail boom and rotor need their full rear clearance.
  const playerMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const meshes={},geometry={};
  const transform=trafficPose(c);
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
  function put(type,player,matrix){
    const key=player?'player-'+type:type;
    const geo=geometry[type]??=makeTrafficGeometry(type);
    const mesh=meshes[key]??=register(new THREE.InstancedMesh(geo,player?playerMaterial:material,capacity));
    mesh.setMatrixAt(mesh.count++,matrix);
  }
  return r=>{
    const count=r.traffic?.length||0;
    if(count>capacity)reserve(count);
    if(!shadow)return;
    reset(shadow);
    for(const k in meshes)reset(meshes[k]);
    if(!count)return;
    for(const o of r.traffic){
      const {s,type,player}=o;
      const d=s-r.s;
      if(o.hidden||d < -15||d>175)continue;
      const pose=transform(r,o);
      // Keep a tumbling vehicle intact while the player jumps clear.
      const full=player||(o.explode>r.time&&d>=-.15);
      put(type,full,pose.body);
      if(pose.rotor)put('rotor',full,pose.rotor);
      shadow.setMatrixAt(shadow.count++,pose.shadow);
    }
    for(const k in meshes)commit(meshes[k]);
    commit(shadow);
  };
}
