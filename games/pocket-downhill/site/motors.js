// Uphill traffic. +Z is the front of the vehicle, facing the rider.
// Build once per vehicle, in metres. One draw for the body and rotating
// hubs, one for the soft undercarriage shadow and running lights.
import * as T from './three.module.min.js';
const {sin,cos,PI}=Math;
const tire=0x191822, dark=0x252934, chrome=0xccdeeb, led=0xfffadb;

function makeCar(car,course){
  const pickup=car.type==='pickup',hatch=car.type==='hatch';
  const width=car.width*.5,length=car.length*.5,H=car.height;
  const space=course.id==='prism',night=space||['night','storm','bazaar','glow'].includes(course.id);
  const stripe=space?0x40f8ea:night?0xffbf47:0xece6d3;
  const positions=[],colors=[],indices=[],rotors=[];
  const paint=new T.Color(car.color);
  const trim=paint.clone().multiplyScalar(.6);
  function face(a,b,c,d,tint,bright=1,top=tint){
    const n=positions.length/3,lo=new T.Color(tint).multiplyScalar(bright),hi=new T.Color(top).multiplyScalar(bright);
    positions.push(...a,...b,...c,...d);
    colors.push(lo.r,lo.g,lo.b,lo.r,lo.g,lo.b,hi.r,hi.g,hi.b,hi.r,hi.g,hi.b);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  function box(x,y,z,w,h,d,color){
    const p=(i,j,k)=>[x+w*i/2,y+h*j/2,z+d*k/2];
    for(const s of [-1,1]){
      face(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),color,s>0?.94:.65);
      face(p(s,-1,1),p(s,-1,-1),p(s,1,-1),p(s,1,1),color,s>0?.84:.69);
    }
    face(p(-1,1,-1),p(1,1,-1),p(1,1,1),p(-1,1,1),color,1.22);
  }
  // Rounded sill, waist and shoulder rings with chamfered corners.
  const belt=H*(pickup?.61:.6);
  function ring(y,w,l){
    return [[-.82,1],[.82,1],[1,.9],[1,-.91],[.81,-1],[-.81,-1],[-1,-.91],[-1,.9]].map(([x,z])=>[x*w,y,z*l]);
  }
  const lower=pickup?.29:.185;
  let prev=ring(lower,width*.87,length*.94);
  face(prev[0],prev[1],prev[4],prev[5],dark);
  for(const [y,w,l,tint] of [[lower+.072,.975,.98,tire],[lower+.14,1,1,trim],
    [belt-.128,1,.994,paint],[belt-.074,.99,.991,paint.clone().multiplyScalar(1.18)],[belt,.945,.962,paint]]){
    const next=ring(y,width*w,length*l);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      face(prev[i],prev[j],next[j],next[i],tint,[.86,1.12,1,.78,.66,.5,.55,.73][i]);
    }
    prev=next;
  }
  face(prev[2],prev[3],prev[6],prev[7],paint,1.24);
  for(const [i,j,k,l] of [[0,1,2,7],[3,4,5,6]])face(prev[i],prev[j],prev[k],prev[l],paint,1.24);

  // Four raked glass planes, reflections, pillars, doors and mirrors.
  const rear=length*(pickup?-.23:hatch?-.9:-.73),front=length*(pickup?.39:.48);
  const roofRear=rear+(pickup?.08:hatch?.17:.45),roofFront=front-(pickup?.32:.57);
  const window=(s,h,t)=>[s*width*(.9-.18*h),belt+(H-belt)*h,(1-t)*(rear+h*(roofRear-rear))+t*(front+h*(roofFront-front))];
  const glass=night?0x142141:0x224059, reflection=night?0x9687bf:course.id==='cable'?0xeaa1a1:0x85c8e0;
  for(const t of [0,1]){
    const p=(s,h)=>window(s,h,t);
    face(p(-1,0),p(1,0),p(1,.98),p(-1,.98),trim);
    for(const [a,b,col,top] of [[.035,.28,dark,glass],[.28,.38,glass,glass],[.38,.92,glass,reflection]]){
      const g=(s,h)=>{const m=p(s,h);m[2]+=(t?1:-1)*.011;return m};
      face(g(-.94,a),g(.94,a),g(.94,b),g(-.94,b),col,t?1:.62,top);
    }
  }
  box(0,H-.023,(roofFront+roofRear)/2,width*1.48,.055,roofFront-roofRear+.065,paint);
  if(pickup){
    // Open cargo bed with contrasting side rails.
    const rearCenter=(rear-length*.9)/2;
    box(0,belt+.008,rearCenter,width*1.64,.03,length*.9+rear,dark);
    for(const s of [-1,1])box(width*s*.86,belt+.027,rearCenter,.083,.06,length*.9+rear,trim);
  }
  for(const s of [-1,1]){
    const b=s===1?1:.72;
    const edge=(h,t)=>window(s,h,t);
    face(edge(0,0),edge(0,1),edge(.98,1),edge(.98,0),trim,b);
    for(const [a,z] of [[.038,.475],[.515,.944]]){
      const g=(h,t)=>{const v=edge(h,t);v[0]+=s*.018;return v};
      face(g(.036,a),g(.036,z),g(.9,z),g(.9,a),glass,b,reflection);
      box(s*width, belt-.205,rear+(front-rear)*(a+.05),.013,.035,.16,chrome);
    }
    box(s*width,belt+.06,front-.23,.276,.11,.152,dark);
    box(s*width,belt+.11,front-.23,.27,.062,.148,paint);
    box(s*width,belt-.264,0,.016,.047,length*1.28,space?stripe:trim);
    if(hatch)box(s*width*.57,H+.022,(roofFront+roofRear)/2,.048,.054,roofFront-roofRear,dark);
  }

  // Recessed grille, bumper trim, twin LED strips and tail lights.
  const nose=length*.994,lip=lower+.13;
  box(0,lip,nose,width*1.46,.164,.033,dark);
  box(0,lip-.069,nose+.017,width*1.48,.023,.04,pickup?chrome:stripe);
  const headY=belt-.185;
  box(0,headY,nose,width*(pickup?.91:.75),pickup?.285:.145,.043,dark);
  for(const y of [-.05,0,.05])box(0,headY+y,nose+.026,width*.71,.012,.015,0x758383);
  box(0,headY,nose+.031,.077,.083,.035,chrome);
  box(0,lip+.028,nose+.035,.27,.103,.015,0xffefb2);
  for(const s of [-1,1]){
    const x=width*s*.618;
    box(x,headY,nose,.34,.167,.038,0x4a5b66);
    box(x,headY+.02,nose+.022,.305,.09,.03,led);
    box(x,headY-.045,nose+.022,.29,.027,.03,stripe);
    box(x+s*.151,headY,nose+.019,.036,.125,.033,0xff991e);
    box(x,headY-.012,-nose,.307,.136,.048,0xff4631);
    box(x,headY-.039,-nose-.022,.144,.034,.025,led);
    box(s*width*.628,lip+.009,nose+.023,.104,.043,.013,led);
    if(space)box(s*.22,belt+.007,(front+nose*.93)/2,.073,.014,nose*.93-front,stripe);
  }

  const radius=pickup?.363:.312;
  for(const s of [-1,1])for(const e of [-1,1]){
    const z=length*e*.636;
    const wheel=(a,r,dx)=>[s*(width+dx),radius+cos(a)*r,z+sin(a)*r];
    for(let j=0;j<14;j++){
      const a=j*PI/7,b=(j+1)*PI/7;
      face(wheel(a,radius,.019),wheel(b,radius,.019),wheel(b,radius,-.189),wheel(a,radius,-.189),tire,.78+.15*sin(a));
      face(wheel(a,radius,.019),wheel(b,radius,.019),wheel(b,0,.019),wheel(a,0,.019),0x23232c);
      face(wheel(a,radius*.68,.023),wheel(b,radius*.68,.023),wheel(b,radius*.56,.023),wheel(a,radius*.56,.023),chrome);
    }
    const start=positions.length;
    for(let j=0;j<5;j++){
      const a=j*PI*.4;
      face(wheel(a+.06,radius*.61,.025),wheel(a+.32,radius*.61,.025),wheel(a+.93,radius*.11,.025),wheel(a-.53,radius*.11,.025),0x9cabba);
    }
    rotors.push({start,z});
  }
  const geo=new T.BufferGeometry();
  const attr=new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  const sh=[],rgba=[];
  function spot(x,y,z,w,h,color,alpha){
    const c=new T.Color(color);
    for(let i=0;i<16;i++){
      sh.push(x,y,z);
      rgba.push(c.r,c.g,c.b,alpha);
      for(const j of [i,i+1]){
        const a=j*PI/8;
        sh.push(x+w*cos(a),y,z+h*sin(a));
        rgba.push(c.r,c.g,c.b,0);
      }
    }
  }
  spot(0,.043,0,width*1.68,length*1.43,0x151223,.94);
  for(const s of [-1,1]){
    if(night)spot(s*.65,.044,length+1.65,1.11,2.08,led,.355);
    spot(s*width*.618,headY,nose+.062,.35,.238,led,night?.85:.52);
  }
  const glow=new T.BufferGeometry();
  glow.setAttribute('position',new T.Float32BufferAttribute(sh,3));
  glow.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  mesh.add(new T.Mesh(glow,new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,vertexColors:true,depthWrite:false})));
  mesh.userData.spin=distance=>{
    const a=distance/radius,c=cos(a),s=sin(a);
    for(const {start,z} of rotors)for(let i=start;i<start+60;i+=3){
      const dy=positions[i+1]-radius,dz=positions[i+2]-z;
      attr.array[i+1]=radius+dy*c-dz*s;
      attr.array[i+2]=z+dy*s+dz*c;
    }
    attr.needsUpdate=true;
  };
  return mesh;
}

export class Motors{
  constructor(scene,course){
    this.scene=scene;
    this.course=course;
    this.fleet=new Map();
  }
  draw(cars,station,layout,frame,player){
    const live=new Set();
    for(const car of cars){
      const d=car.s-station;
      if(d>172||d<-9)continue;
      live.add(car);
      let mesh=this.fleet.get(car);
      if(!mesh){
        mesh=makeCar(car,this.course);this.scene.add(mesh);this.fleet.set(car,mesh);
      }
      const f=frame(this.course,layout,car.s,car.x,car.lane);
      mesh.position.copy(layout.point(car.s,car.x,.016));
      mesh.quaternion.copy(f.orient);
      mesh.rotateY((car.yaw||0)+Math.atan2(f.lane.slope,1-f.curve*car.x));
      if(car.brake)mesh.rotateX(.04*car.brake);
      // A passing roof should never occupy the chase camera after a hit.
      mesh.visible=!(d<-.7&&Math.abs(car.x-player.x)<car.width*.7);
      if(mesh.visible&&Math.abs(d)<32)mesh.userData.spin(-car.s);
    }
    for(const [car,mesh] of this.fleet)if(!live.has(car)){
      mesh.removeFromParent();
      mesh.traverse(o=>{o.geometry.dispose();o.material.dispose()});
      this.fleet.delete(car);
    }
  }
}
