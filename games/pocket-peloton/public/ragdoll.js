// The race owns each center of mass and its contacts with other racers. The
// limbs below carry their own velocity and respond to that moving frame.
// All outputs are in road-local metres, with +X right, +Y up, +Z rearward.
const {abs,min,max,sin,cos,sqrt,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(t) {
  t=clamp(t,0,1);
  return t*t*(3-2*t);
}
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
  const w=r.wreck, sprint=Number(!!w.sprint), beat=sin(spin);
  // Carry the rider's offset from the wheel contact patch into the fall.
  // On a tight corner a leaning cyclist can be half a metre off centre.
  const mount=basis(), seat=point();
  const lean=(w.lean??w.body.roll)-beat*sprint*.082;
  rotate(mount,0,lean,w.steer??w.body.yaw);
  const hx=beat*(.012+sprint*.062), hy=1.029+sprint*.072+cos(spin*2)*(.005+.021*sprint);
  offset(seat,seat,mount.right,hx,mount.up,hy);
  offset(seat,seat,mount.back,.225-.104*sprint);
  const tuck=w.tuck||0;
  return Object.assign(basis(),{age:w.age,phase:spin,hits:w.body.hits,lastHit:-1,still:0,
    mount,seat,lean,launchHeight:w.age===0?w.body.y:.77-.10*tuck,spine:-.868-tuck*.395-sprint*.12,
    previous:{...w.body},hip:point(),chest:point(),neck:point(),head:particle(.153),
    limbs:[limb(-1),limb(1)],seed:(r.id+1)*7.837+(r.crashes||0)*2.845});
}
function anchors(q,w,pitch,roll,yaw,y,age,dt,turn=0) {
  const flight=smooth(age/(w.kind==='slide'?.33:.48));
  // A contact loads the shoulders over several physics ticks. An instant
  // spine rotation on every bounce produces implausible head accelerations.
  const since=max(0,age-q.lastHit);
  const flinch=smooth(since/.081)*exp(-7*since)*w.body.impulse;
  const curl=mix(q.spine,-.14+.12*sin(q.seed),flight)-.22*flinch;
  const load=smooth(1-y/.18);
  q.contact=dt?mix(q.contact,load,1-exp(-dt*15)):load;
  // The loaded shoulder gradually compresses toward the road. A smooth
  // response around both sides avoids a discontinuity at a full roll.
  const compression=.41*sin(2*roll)*q.contact;
  rotate(q,pitch,roll+compression+(q.lean-(w.lean??q.lean))*(1-flight),yaw,curl);
  // Support on the lowest shoulder, back or helmet. Roll stays continuous
  // across the point where vertical velocity changes sign on impact.
  const h=max(y+.21+(q.seat.y-.21-q.launchHeight)*(1-flight),.066+.171*abs(q.right.y)-.492*q.up.y,
              .155-.49*q.up.y,.153-.688*q.up.y);
  const x=q.seat.x*(1-flight), z=q.seat.z*(1-flight), c=cos(turn), s=sin(turn);
  put(q.hip,c*x+s*z,h,c*z-s*x);
  offset(q.chest,q.hip,q.up,.492);
  offset(q.neck,q.hip,q.up,.594);
  for(const l of q.limbs) {
    offset(l.hip,q.hip,q.right,l.side*.089);
    offset(l.shoulder,q.chest,q.right,l.side*.171);
  }
}
function launch(p,vx,vy,vz) {
  p.y=max(p.radius,p.y);
  p.px=p.x-vx/120;p.py=p.y-vy/120;p.pz=p.z-vz/120;
}
// Place the joint on the intersection of two spheres while keeping the
// end on its pedal or hood. Choose the same bend as the pedalling rig.
function mountedJoint(root,joint,end,upper,lower,bend,back) {
  const x=end.x-root.x,y=end.y-root.y,z=end.z-root.z;
  const d=sqrt(x*x+y*y+z*z), t=(upper*upper-lower*lower+d*d)/(2*d*d);
  const offset=t*d, h=sqrt(max(0,upper*upper-offset*offset));
  const dot=(back.x*x+back.y*y+back.z*z)/(d*d);
  const a=back.x-dot*x,b=back.y-dot*y,c=back.z-dot*z;
  const k=bend*h/sqrt(a*a+b*b+c*c+1e-9);
  put(joint,root.x+x*t+a*k,root.y+y*t+b*k,root.z+z*t+c*k);
  pin(root,joint,upper);
  pin(joint,end,lower);
}
function init(q,w) {
  const b=w.body;
  anchors(q,w,b.pitch,b.roll,b.yaw,b.y,w.age,0,b.turn);
  q.h=1/120;
  offset(q.head,q.neck,q.up,.124);
  launch(q.head,0,b.vy,0);
  const push=(.27+1.24*w.severity)*(w.kind==='slide'?.42:1);
  for(const l of q.limbs) {
    const s=l.side, phase=q.seed+s*4.17;
    if(w.age<.16) {
      // The ankle and hand start on the actual tilted pedals and hoods.
      const {right,back,up}=q.mount;
      function mounted(p,x,y,z) {
        put(p,0,0,0);
        offset(p,p,right,x,up,y);
        offset(p,p,back,z);
        p.y+=q.hip.y-q.seat.y;
      }
      mounted(l.ankle,s*.119,.379+s*.166*cos(q.phase),.14-s*.166*sin(q.phase));
      mountedJoint(l.hip,l.knee,l.ankle,.433,.429,-1,back);
      mounted(l.hand,s*.2,.879-.102*(w.tuck||0),-.559);
      mountedJoint(l.shoulder,l.elbow,l.hand,.309,.347,1,back);
    } else {
      // A late camera cut can reveal an impact already in progress.
      offset(l.knee,l.hip,q.up,-.376,q.back,-.184);
      offset(l.ankle,l.knee,q.up,-.38,q.back,.162);
      offset(l.elbow,l.shoulder,q.right,s*.27,q.up,-.128);
      offset(l.hand,l.elbow,q.back,-.273,q.up,.16);
      for(let i=0;i<3;i++) {
        chain(q,l.hip,l.knee,l.ankle,s,true);
        chain(q,l.shoulder,l.elbow,l.hand,s,false);
      }
    }
    offset(l.toe,l.ankle,q.back,-.157,q.up,-.06);
    l.toe.y=max(.047,l.toe.y);
    const k=w.age<.16?push:0;
    launch(l.ankle,k*(s*1.92-w.side),b.vy+k*(1+s*w.side),k*(1.44+sin(phase)));
    launch(l.knee,k*s,b.vy+.61*k,-k*.59);
    launch(l.hand,k*(s*2.12-w.side*.7),b.vy+1.64*k*cos(phase),-k*(1.34+sin(phase)));
    launch(l.elbow,k*s,b.vy+.52*k,.37*k);
  }
}

// Verlet integration with drag in the translating reference frame. A change
// to the body's horizontal velocity is felt by each free joint as recoil.
function rebase(p,c,s) {
  const x=p.x,px=p.px;
  p.x=c*x+s*p.z; p.z=c*p.z-s*x;
  p.px=c*px+s*p.pz; p.pz=c*p.pz-s*px;
}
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
// As the near shoulder drops, the rider reaches toward the road. Once
// the hand touches down, friction can pull the arm back beneath the rider.
function brace(l,q,b,age,dt,descent) {
  const h=l.hand, s=l.shoulder;
  if(age<.07||age>1.3||descent<.1||h.y<=h.radius+.01)return;
  const reach=smooth((.66+.12*descent-s.y)/.44)*smooth((age-.07)/.12);
  if(!reach)return;
  const k=reach*dt*dt*140, forward=.22/max(2,sqrt(b.v*b.v+b.vx*b.vx));
  h.x+=k*(s.x+l.side*q.right.x*.22+b.vx*forward-h.x);
  h.z+=k*(s.z+l.side*q.right.z*.22-b.v*forward-h.z);
  h.y+=k*(max(h.radius,s.y-.58)-h.y);
}
// A pair of boots or hands should not pass through each other. Resolve
// both sides before the limb constraints restore their exact rod lengths.
function uncross(a,b,d) {
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  const r=x*x+y*y+z*z;
  if(r>=d*d||r<1e-12)return;
  const f=.48*(d/sqrt(r)-1);
  a.x+=f*x;a.y+=f*y;a.z+=f*z;
  b.x-=f*x;b.y-=f*y;b.z-=f*z;
}
function solve(q,w,dt,age,t,dvx,dv,kick) {
  const a=q.previous,b=w.body;
  const ratio=dt/q.h*exp(-dt*(age<.65?2.1:5.2));
  q.h=dt;
  anchors(q,w,mix(a.pitch,b.pitch,t),mix(a.roll,b.roll,t),mix(a.yaw,b.yaw,t),mix(a.y,b.y,t),age,dt,mix(a.turn||0,b.turn||0,t));
  const phase=q.seed+b.hits*3.73;
  integrate(q.head,dt,ratio,dvx,dv,b.vx,b.v,kick*.3,phase);
  // Neck flexion is limited so an impact tucks the chin instead of letting
  // the head pass through the collar.
  const tuck=.052*exp(-7*max(0,age-q.lastHit))*smooth((age-q.lastHit)/.065);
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
    brace(l,q,b,age,dt,-mix(a.vy,b.vy,t));
  }
  const [left,right]=q.limbs;
  uncross(left.ankle,right.ankle,.17);
  uncross(left.knee,right.knee,.15);
  uncross(left.hand,right.hand,.105);
  uncross(left.elbow,right.elbow,.108);
  for(const l of q.limbs) {
    chain(q,l.hip,l.knee,l.ankle,l.side,true);
    chain(q,l.shoulder,l.elbow,l.hand,l.side,false);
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
    if(!w.age)return q;
  } else if(q.age===w.age&&q.hits===b.hits) return q;
  const a=q.previous;
  const hit=b.hits!==q.hits;
  const elapsed=fresh?max(1e-5,min(w.age,.12)):max(1e-5,w.age-q.age);
  const resting=!hit && b.y<.015 && abs(b.v)+abs(b.vx)+abs(b.vy)<.14 &&
    abs(a.roll-b.roll)+abs(a.pitch-b.pitch)+abs(a.yaw-b.yaw)<.0005;
  q.still=resting?q.still+elapsed:0;
  if(hit)q.lastHit=clamp(b.lastHit??w.age,q.age,w.age);
  if(q.still<1.26) {
    // The race advances at 60 Hz. Keep two joint solves per race step
    // at any normal frame rate, including a skipped display frame.
    const steps=min(24,max(1,Math.round(elapsed*120))),dt=elapsed/steps;
    const turn=(b.turn||0)-(a.turn||0);
    const c=cos(turn),s=sin(turn);
    const dvx=clamp(b.vx-(c*a.vx-s*a.v),-9,9)/steps;
    const dv=clamp(b.v-(c*a.v+s*a.vx),-9,9)/steps;
    const co=cos(turn/steps),sn=sin(turn/steps);
    const touch=hit?clamp(Math.ceil((q.lastHit-q.age)/dt),1,steps):0;
    for(let i=1;i<=steps;i++) {
      // Both particle positions and their velocities must rotate into
      // the new road coordinates. A bend alone cannot kick an airborne arm.
      if(turn) {
        rebase(q.head,co,sn);
        for(const l of q.limbs) {
          rebase(l.knee,co,sn);rebase(l.ankle,co,sn);
          rebase(l.elbow,co,sn);rebase(l.hand,co,sn);
        }
      }
      const impact=i===touch?b.impulse*3.75:0;
      solve(q,w,dt,w.age-elapsed+i*dt,i/steps,dvx,dv,impact);
    }
  }
  q.age=w.age;q.hits=b.hits;
  Object.assign(a,b);
  return q;
}
