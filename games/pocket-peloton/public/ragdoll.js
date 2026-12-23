// The race owns each center of mass and its contacts with other racers. The
// limbs below carry their own velocity and respond to that moving frame.
// All outputs are in road-local metres, with +X right, +Y up, +Z rearward.
const {abs,min,max,sin,cos,sqrt,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const point=(x=0,y=0,z=0)=>({x,y,z});
function put(p,x,y,z) {p.x=x; p.y=y; p.z=z; return p}
function offset(p,o,u,a,v=u,b=0) {
  return put(p,o.x+u.x*a+v.x*b,o.y+u.y*a+v.y*b,o.z+u.z*a+v.z*b);
}
function basis() {return {right:point(),up:point(),back:point()}}
function rotate(f,pitch,roll,yaw,curl=0) {
  // R_y(-yaw) R_x(pitch) R_z(-roll), followed by local spine flexion.
  const a=cos(yaw),b=-sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(roll),g=-sin(roll);
  const u=cos(curl), v=sin(curl);
  put(f.right,a*e+b*d*g,c*g,-b*e+a*d*g);
  const x=-a*g+b*d*e, y=c*e, z=b*g+a*d*e;
  put(f.up,x*u+b*c*v,y*u-d*v,z*u+a*c*v);
  put(f.back,b*c*u-x*v,-d*u-y*v,a*c*u-z*v);
  return f;
}

const bikes=new WeakMap();
export function bikePose(bike) {
  let pose=bikes.get(bike);
  if(!pose) {
    pose=basis();
    pose.origin=point();
    pose.point=(x,y,z)=>{
      const {right:r,up:u,back:b,origin:o}=pose;
      return point(o.x+x*r.x+y*u.x+z*b.x,o.y+x*r.y+y*u.y+z*b.y,o.z+x*r.z+y*u.z+z*b.z);
    };
    bikes.set(bike,pose);
  }
  rotate(pose,bike.pitch,bike.roll,bike.yaw);
  const {up,back,right}=pose;
  const x=abs(right.y), y=up.y, z=back.y;
  // Support the rotating frame on whichever part hits the road first.
  const wheel=.34*sqrt(y*y+z*z)+.016*x;
  const center=max(.32+bike.y-.097*max(0,1-bike.y/.18),
    wheel+.18*y+max(-.505*z,.525*z), .226*x-.352*y+.565*z,
    .22*x-.235*y+.56*z, .079*x-.438*y-.223*z+.035, .126*x+.244*y-.083*z+.016);
  put(pose.origin,-.52*up.x,center-.52*y,-.52*up.z);
  return pose;
}

function particle(radius) {
  return {x:0,y:0,z:0,px:0,py:0,pz:0,radius};
}
function limb(side) {
  return {side,hip:point(),shoulder:point(),knee:particle(.069),ankle:particle(.101),
    toe:point(),elbow:particle(.051),hand:particle(.046)};
}
function build(r,spin) {
  const w=r.wreck;
  return Object.assign(basis(),{age:w.age,phase:spin,hits:w.body.hits,lastHit:-1,still:0,
    previous:{...w.body},hip:point(),chest:point(),neck:point(),head:particle(.153),
    limbs:[limb(-1),limb(1)],seed:(r.id+1)*7.837+(r.crashes||0)*2.845});
}
function anchors(q,w,pitch,roll,yaw,y,age) {
  const flight=min(1,age*(w.kind==='slide'?4:2.6));
  const flinch=exp(-8*(age-q.lastHit));
  const curl=mix(-.868,-.14+.12*sin(q.seed),flight)-.31*flinch;
  // Let the loaded shoulder settle instead of hovering at the end of a roll.
  const rest=(Math.floor(roll/Math.PI)+.5)*Math.PI;
  q.contact=max(0,1-y/.13)*max(0,1-abs(w.body.vy)*.43);
  roll=mix(roll,rest,q.contact*.87*max(0,1-abs(roll-rest)**2));
  rotate(q,pitch,roll,yaw,curl);
  // When an inverted rider lands, the shoulder or helmet can touch before
  // the pelvis. Shift the whole core to keep the neck above the asphalt.
  const h=max(y+.21+.031*(1-flight),.064+.171*abs(q.right.y)-.492*q.up.y,.087-.6*q.up.y);
  put(q.hip,0,h,.225*(1-flight));
  offset(q.chest,q.hip,q.up,.492);
  offset(q.neck,q.hip,q.up,.594);
  for(const l of q.limbs) {
    offset(l.hip,q.hip,q.right,l.side*.089);
    offset(l.shoulder,q.chest,q.right,l.side*.171);
  }
}
function launch(p,vx,vy,vz) {
  p.y=max(p.radius,p.y);
  p.px=p.x-vx/90;p.py=p.y-vy/90;p.pz=p.z-vz/90;
}
function init(q,w) {
  const b=w.body;
  anchors(q,w,b.pitch,b.roll,b.yaw,b.y,w.age);
  q.h=1/90;
  offset(q.head,q.neck,q.up,.119);
  launch(q.head,0,b.vy,0);
  const push=(.32+1.87*w.severity)*(w.kind==='slide'?.52:1);
  for(const l of q.limbs) {
    const s=l.side, phase=q.seed+s*4.17;
    if(w.age<.16) {
      // Feet begin on opposite pedals and hands at the hoods.
      put(l.ankle,s*.119,q.hip.y-.65+s*.166*cos(q.phase),.14-s*.166*sin(q.phase));
      put(l.knee,s*.135,q.hip.y-.26+.15*s*cos(q.phase),-.097-.09*s*sin(q.phase));
      put(l.hand,s*.2,q.hip.y-.15,-.559);
      put(l.elbow,s*.221,q.hip.y+.037,-.27);
    } else {
      // A late camera cut can reveal an impact already in progress.
      offset(l.knee,l.hip,q.up,-.376,q.back,-.184);
      offset(l.ankle,l.knee,q.up,-.38,q.back,.162);
      offset(l.elbow,l.shoulder,q.right,s*.27,q.up,-.128);
      offset(l.hand,l.elbow,q.back,-.273,q.up,.16);
    }
    const k=w.age<.16?push:0;
    launch(l.ankle,k*(s*1.92-w.side),b.vy+k*(1+s*w.side),k*(1.44+sin(phase)));
    launch(l.knee,k*s,b.vy+.61*k,-k*.59);
    launch(l.hand,k*(s*2.12-w.side*.7),b.vy+1.64*k*cos(phase),-k*(1.34+sin(phase)));
    launch(l.elbow,k*s,b.vy+.52*k,.37*k);
  }
}

// Verlet integration with drag in the translating reference frame. A change
// to the body's horizontal velocity is felt by each free joint as recoil.
function integrate(p,dt,ratio,dvx,dv,slideX,slideZ,kick,phase) {
  let x=(p.x-p.px)*ratio-dvx*dt;
  let y=(p.y-p.py)*ratio-9.81*dt*dt;
  let z=(p.z-p.pz)*ratio+dv*dt;
  if(kick) {
    x+=dt*kick*cos(phase);
    y+=dt*kick*(.38+.74*abs(sin(phase)));
    z+=dt*kick*sin(phase);
  }
  if(p.y<=p.radius+.001) {
    // A planted joint grinds along the road until it loses contact.
    const u=x+slideX*dt, v=z-slideZ*dt;
    const f=min(1,13*dt*dt/sqrt(u*u+v*v+1e-12));
    x-=u*f; z-=v*f;
    if(y<0)y*=-.13;
  }
  p.px=p.x; p.py=p.y; p.pz=p.z;
  const cap=min(1,dt*18/sqrt(x*x+y*y+z*z+1e-12));
  put(p,p.x+x*cap,max(p.radius,p.y+y*cap),p.z+z*cap);
}

// Exact rod from an anchored joint. If the unconstrained solution would
// penetrate the road, project onto the sphere / road intersection circle.
function pin(root,p,length) {
  let x=p.x-root.x,y=p.y-root.y,z=p.z-root.z;
  const norm=sqrt(x*x+y*y+z*z);
  if(norm<1e-9) return put(p,root.x,root.y+length,root.z);
  let f=length/norm;
  y*=f;
  if(y+root.y<p.radius) {
    y=p.radius-root.y;
    if(x*x+z*z<1e-12) z=1;
    f=sqrt(max(0,(length*length-y*y)/(x*x+z*z)));
  }
  put(p,root.x+x*f,root.y+y,root.z+z*f);
}
function separate(p,root,r) {
  const x=p.x-root.x,y=p.y-root.y,z=p.z-root.z,d=x*x+y*y+z*z;
  if(d<r*r && d>0) {
    const f=r/sqrt(d);
    put(p,root.x+x*f,root.y+y*f,root.z+z*f);
  }
}
function axial(p,root,axis) {
  return (p.x-root.x)*axis.x+(p.y-root.y)*axis.y+(p.z-root.z)*axis.z;
}
function clearTrunk(q,p,r) {
  const length=clamp(axial(p,q.hip,q.up),0,.57);
  const x=p.x-q.hip.x-q.up.x*length, y=p.y-q.hip.y-q.up.y*length, z=p.z-q.hip.z-q.up.z*length;
  const d=x*x+y*y+z*z;
  if(d<r*r && d>0) {
    const f=min(.46,r/sqrt(d)-1);
    put(p,p.x+x*f,p.y+y*f,p.z+z*f);
  }
}
function chain(q,root,joint,tip,side,leg) {
  const l1=leg?.433:.309, l2=leg?.429:.347;
  const {back,right}=q;
  // Soft hinge stops. Knees fold forward, elbows back. Maintain some
  // lateral clearance when the upper arms and thighs hit the trunk.
  const dx=joint.x-.5*(tip.x+root.x),dy=joint.y-.5*(tip.y+root.y),dz=joint.z-.5*(tip.z+root.z);
  const bend=dx*back.x+dy*back.y+dz*back.z;
  const stop=leg?min(0,-.018-bend):max(0,.014-bend);
  const out=axial(joint,root,right);
  offset(joint,joint,back,stop*.19,right,side*max(0,.012-side*out)*.36);
  if(leg) {
    // Limit hip flexion independently of the knee. Ground loading extends
    // the trailing leg, but a tumbling rider can tuck both knees.
    const trailing=q.contact*(.5+.5*side*sin(q.seed));
    const kneeLimit=.15-.23*q.contact-.13*trailing;
    const ankleLimit=-.09-.3*q.contact-.24*trailing;
    offset(joint,joint,q.up,clamp((kneeLimit-axial(joint,root,q.up))*.28,-.028,0));
    offset(tip,tip,q.up,clamp((ankleLimit-axial(tip,root,q.up))*.19,-.047,0));
  } else {
    separate(tip,q.head,.202);
    separate(joint,q.head,.203);
    clearTrunk(q,tip,.201);
    clearTrunk(q,joint,.209);
  }
  separate(tip,root,leg?.38:.2);
  // Position-based dynamics, equal-and-opposite correction with a lighter
  // distal mass. The free endpoint pulls the elbow or knee through the arc.
  for(let i=0;i<3;i++) {
    pin(root,joint,l1);
    const x=tip.x-joint.x,y=tip.y-joint.y,z=tip.z-joint.z;
    const d=sqrt(x*x+y*y+z*z);
    const f=d>1e-9?(d-l2)/d:0;
    put(joint,joint.x+x*f*.36,joint.y+y*f*.36,joint.z+z*f*.36);
    put(tip,tip.x-x*f*.64,max(tip.radius,tip.y-y*f*.64),tip.z-z*f*.64);
  }
  pin(root,joint,l1);
  pin(joint,tip,l2);
}
function solve(q,w,dt,age,t,dvx,dv,kick) {
  const a=q.previous,b=w.body;
  const ratio=dt/q.h*exp(-dt*(age<.65?2.1:5.2));
  q.h=dt;
  anchors(q,w,mix(a.pitch,b.pitch,t),mix(a.roll,b.roll,t),mix(a.yaw,b.yaw,t),mix(a.y,b.y,t),age);
  const phase=q.seed+b.hits*3.73;
  integrate(q.head,dt,ratio,dvx,dv,b.vx,b.v,kick*.3,phase);
  // Neck flexion is limited so an impact tucks the chin instead of letting
  // the head pass through the collar.
  const tuck=.061*exp(-7*(age-q.lastHit));
  const f=min(1,dt*dt*2100);
  q.head.x+=f*(q.neck.x+.119*q.up.x-tuck*q.back.x-q.head.x);
  q.head.y+=f*(q.neck.y+.119*q.up.y-tuck*q.back.y-q.head.y);
  q.head.z+=f*(q.neck.z+.119*q.up.z-tuck*q.back.z-q.head.z);
  separate(q.head,q.chest,.202);
  pin(q.neck,q.head,.124);
  for(const l of q.limbs) {
    const s=l.side;
    integrate(l.knee,dt,ratio,dvx,dv,b.vx,b.v,kick*.69,phase+s*1.42);
    integrate(l.ankle,dt,ratio,dvx,dv,b.vx,b.v,kick,phase+s*1.72);
    integrate(l.elbow,dt,ratio,dvx,dv,b.vx,b.v,kick*.72,phase+s*2.81);
    integrate(l.hand,dt,ratio,dvx,dv,b.vx,b.v,kick*1.26,phase+s*2.39);
    chain(q,l.hip,l.knee,l.ankle,s,true);
    chain(q,l.shoulder,l.elbow,l.hand,s,false);
    offset(l.toe,l.ankle,q.back,-.157,q.up,-.06);
    l.toe.y=max(.047,l.toe.y);
  }
}

const bodies=new WeakMap();
// Call from either renderer, once per visible wreck. No wall clock, scene
// dependencies or mutation of race state. A frozen race gives a frozen pose.
export function ragdoll(r,spin=0) {
  const w=r.wreck,b=w.body;
  let q=bodies.get(w);
  const fresh=!q||q.age>w.age||w.age-q.age>.25;
  if(fresh) {
    q=build(r,spin);
    init(q,w);
    bodies.set(w,q);
  } else if(q.age===w.age&&q.hits===b.hits) return q;
  const a=q.previous;
  const hit=b.hits!==q.hits;
  const elapsed=fresh?max(1/90,min(w.age,.12)):max(1e-5,w.age-q.age);
  const resting=!hit && b.y<.015 && abs(b.v)+abs(b.vx)+abs(b.vy)<.14 &&
    abs(a.roll-b.roll)+abs(a.pitch-b.pitch)+abs(a.yaw-b.yaw)<.0005;
  q.still=resting?q.still+elapsed:0;
  if(hit)q.lastHit=w.age;
  if(q.still<1.26) {
    const steps=min(12,Math.ceil(elapsed*90)),dt=elapsed/steps;
    const dvx=clamp(b.vx-a.vx,-9,9)/steps,dv=clamp(b.v-a.v,-9,9)/steps;
    for(let i=1;i<=steps;i++) {
      const impact=hit&&i===1?1.15+b.impulse*4.6:0;
      solve(q,w,dt,w.age-elapsed+i*dt,i/steps,dvx,dv,impact);
    }
  }
  q.age=w.age;q.hits=b.hits;
  Object.assign(a,b);
  return q;
}
