import {Matrix4,Quaternion,Vector3} from './vendor/three.module.js';
import {impactPose} from './rider.js';

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const Q=()=>new Quaternion();
const X=V(1),Y=V(0,1),DOWN=V(0,-1);
const {min,max,sqrt,sin,cos,abs}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));

// Verlet in world metres. Project rods and unilateral anatomical stops
// separately, so wrists, knees and ankles can move freely inside their limits.
function constrain(link) {
  const {a,b,low,high,stiffness}=link;
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
  const d2=x*x+y*y+z*z;
  if(d2<1e-12 || (d2>=low*low && d2<=high*high))return;
  const d=sqrt(d2);
  const fix=(1-(d<low?low:high)/d)*stiffness/(a.w+b.w);
  const u=a.w*fix,v=b.w*fix;
  a.x+=x*u; a.y+=y*u; a.z+=z*u;
  b.x-=x*v; b.y-=y*v; b.z-=z*v;
}
function surface(c,p) {
  // A local tangent per contact keeps the normal consistent across solver
  // iterations, including the bank where its normal changes across the trail.
  const h=c.y(p.x,-p.z);
  const dx=(h-c.y(p.x+.06,-p.z))/.06,dz=(h-c.y(p.x,-p.z-.06))/.06;
  const inv=1/sqrt(dx*dx+dz*dz+1);
  p.n.set(dx*inv,inv,dz*inv);
  p.floor=(dx*p.x+h+dz*p.z)*inv+p.radius;
}
function contact(p,near) {
  const depth=p.floor-p.dot(p.n);
  if(depth>0) {
    p.addScaledVector(p.n,depth);
    p.snow=true;
  }
  for(let i=0;i<near.length;i++) {
    const h=near[i],dx=p.x-h.x,dz=p.z+h.s;
    const radius=h.radius+p.radius,dist2=dx*dx+dz*dz;
    if(dist2>=radius*radius||p.y>h.top+p.radius)continue;
    if(h.lodge) {
      // Rotate the point into building space. The porch extends farther
      // uphill (+Z) than the rear wall does downhill.
      const x=dx*h.cos-dz*h.sin,z=dx*h.sin+dz*h.cos;
      const u=h.halfWidth+p.radius-abs(x);
      const v=h.halfDepth+p.radius-abs(z-h.offset);
      if(u<=0||v<=0)continue;
      const sx=x<0?-1:1,sz=z<h.offset?-1:1;
      if(u<v)p.wall.set(h.cos*sx,0,-h.sin*sx);
      else p.wall.set(h.sin*sz,0,h.cos*sz);
      p.addScaledVector(p.wall,min(u,v));
      p.hit=true;
      continue;
    }
    const d=sqrt(dist2);
    const overlap=radius-d;
    if(h.rock&&h.top+p.radius-p.y<overlap){
      p.wall.set(0,1,0); p.y=h.top+p.radius;
    }else{
      if(d>.00001)p.wall.set(dx/d,0,dz/d);
      else p.wall.set(0,0,1);
      p.addScaledVector(p.wall,overlap);
    }
    p.hit=true;
  }
}
function reflect(p,n,delta,bounce,friction,drag) {
  const incoming=min(0,p.incoming.dot(n));
  const vn=delta.dot(n);
  delta.addScaledVector(n,-vn);
  const length=delta.length();
  const impulse=max(-incoming,-vn,0);
  if(length>0)delta.multiplyScalar(max(0,drag-friction*impulse/length));
  // Correcting penetration must not launch a trapped joint out of a rock.
  const outgoing=incoming<-.006?-incoming*bounce:0;
  delta.addScaledVector(n,max(outgoing,min(vn,.002)));
}

export class Ragdoll {
  constructor(run,impact={}) {
    this.c=run.c;
    this.board=!!run.board;
    this.age=0;
    this.dt=1/120;
    this.speed=run.speed;
    this.distance=0;
    this.severity=clamp(impact.severity??run.speed/33,0,1);
    this.reason=impact.reason;
    this.points=[];
    this.links=[];
    this.limbs=[];
    this.near=[];
    this.secondaryHits=0;
    this.lastHit=-1;
    this.bounce=0;
    const body=impactPose(run);
    const pin=(b,mass,r,x=0,y=0,z=0)=>{
      const p=V(x,y,z).applyMatrix4(b.matrixWorld);
      p.w=1/mass; p.radius=r;
      p.prev=V(); p.incoming=V(); p.n=V(); p.wall=V();
      this.points.push(p);
      return p;
    };
    const rod=(a,b,low=a.distanceTo(b),high=low,stiffness=1)=>{
      this.links.push({a,b,low,high,stiffness});
    };
    const rigid=parts=>{
      for(let i=1;i<parts.length;i++)for(let j=0;j<i;j++)rod(parts[j],parts[i]);
    };
    const pelvis=this.pelvis=pin(body.waist,10,.156);
    this.x=pelvis.x; this.s=-pelvis.z;
    const chest=this.chest=pin(body.torso,7,.161,0,.236,.051);
    const head=this.head=pin(body.helmet,4,.165,0,.132);
    // Preserve the initial over-the-shoulder look. The head particle
    // determines the swing, so only the local twist is needed here.
    this.look=body.torso.getWorldQuaternion(Q()).invert().multiply(body.helmet.getWorldQuaternion(Q()));
    this.look.x=this.look.z=0;
    this.look.normalize();
    for(const b of body.limbs){
      const s=b.side;
      const shoulder=pin(b.upper,5,.108), elbow=pin(b.fore,2,.096), hand=pin(b.hand,1,.088);
      const hip=pin(b.thigh,4,.111),knee=pin(b.calf,5,.103),foot=pin(b.shoe,2.8,.106,0,.155,.009);
      const arm={s,shoulder,elbow,hand,hip,knee,foot};
      this.limbs.push(arm);
      rod(shoulder,elbow,.34);rod(elbow,hand,.316);
      rod(hip,knee,.44);rod(knee,foot,.449);
      rod(shoulder,hand,.183,.657,.68);rod(hip,foot,.291,.89,.63);
      // These stops prevent knees, feet and hands collapsing into the jacket.
      for(const a of [elbow,hand,knee,foot]){
        rod(a,chest,.234,Infinity,.59);
        rod(a,pelvis,.216,Infinity,.53);
        rod(a,head,.222,Infinity,.61);
      }
      rod(shoulder,knee,.287,.902,.5);
      rod(hip,shoulder,.36,.515,.64);
      rod(hip,chest,.217,.325,.59);
      rod(hip,pelvis);
      if(!this.board) {
        arm.pole=pin(b.stick,.34,.035,0,-1.159);
        rod(hand,arm.pole,1.159);
        this.ski(arm,b,pin,rod,rigid,run);
      }
    }
    const [l,r]=this.limbs;
    rigid([pelvis,l.shoulder,r.shoulder,chest]);
    rod(head,pelvis,.589,.695,.77);
    rod(head,l.shoulder,.26,.351,.91);rod(head,r.shoulder,.26,.351,.91);
    rod(head,chest,.377,.473,.88);
    rod(l.hip,r.hip,.212);
    rod(l.hip,r.shoulder,.44,.57,.49);
    rod(r.hip,l.shoulder,.44,.57,.49);
    for(const j of ['knee','foot','elbow','hand'])rod(l[j],r[j],.181,Infinity,.75);
    if(this.board){
      // Rigid board triangle and the boot centres form one binding assembly.
      const nose=pin(body.plank,.68,.049,0,.05,-.721);
      const tail=pin(body.plank,.68,.049,0,.05,.721);
      const edge=pin(body.plank,.55,.032,.144,.031);
      const heel=pin(body.plank,.55,.032,-.144,.031);
      this.plank={nose,tail,edge,heel};
      rigid([nose,tail,edge,heel,l.foot,r.foot]);
      for(const a of this.limbs){
        rod(a.knee,heel,.452,.773,.63);
        rod(a.knee,edge,.288,.707,.47);
      }
    }
    // Only solids within reach of this wipeout, then a tight broad phase
    // each tick. The main collision may change the direction of travel.
    const reach=20+run.speed*5;
    this.solids=(run.c.hazards||[]).filter(h=>abs(h.s-run.s)<reach).map(h=>{
      const rock=h.type==='rock', size=h.size??(rock?2:5);
      return {x:h.x,s:h.s,rock,radius:rock?size*.528:clamp(size*.06,.19,.49),
        top:run.c.y(h.x,h.s)+size*(rock?.54:.92)};
    });
    for(const h of run.c.structures||[]) {
      if(abs(h.s-run.s)>reach+12)continue;
      const size=h.size??1,base=this.c.y(h.x,h.s);
      if(h.type==='lodge'){
        this.solids.push({
          x:h.x,s:h.s,lodge:true,radius:7.24*size,top:base+7*size,
          halfWidth:5.1*size,halfDepth:4.45*size,offset:.65*size,
          cos:cos(h.yaw||0),sin:sin(h.yaw||0)
        });
      } else {
        this.solids.push({x:h.x,s:h.s,radius:h.radius??.56,top:base+(h.type==='tower'?10:7)});
      }
    }
    this.launch(run,impact,body);
    this.axis=V();this.front=V();this.flex=V();this.delta=V();
    this.view=makeView();
  }
  ski(a,b,pin,rod,rigid,run) {
    // The binding releases on the loaded side in a severe impact, both in
    // the hardest landings. Boots stay on the rider and poles pivot at wrists.
    const side=Math.sign(run.steer||run.spinV||run.angle||1);
    a.detached=this.severity>(a.s===side ? .765 : .944);
    const nose=pin(b.ski,.59,.047,0,.06,-.917);
    const tail=pin(b.ski,.55,.035,0,.038,.794);
    const sole=pin(b.ski,.57,.026,0,.03);
    const top=a.detached?pin(b.ski,.31,.026,0,.155,.009):a.foot;
    a.deck={nose,tail,sole,top};
    rigid([top,sole,nose,tail]);
    if(a.detached) {
      a.toe=pin(b.shoe,.59,.059,0,.098,-.203);
      rod(a.foot,a.toe);rod(a.toe,a.knee,.34,.573,.8);
    }else{
      rod(a.knee,nose,.716,1.177,.65);
      rod(a.knee,tail,.795,1.189,.65);
      rod(a.knee,sole,.483,.594,.71);
    }
  }
  launch(r,impact,body){
    const hard=this.severity;
    const speed=r.speed,angle=r.angle||0;
    const forward=V(sin(angle),0,-cos(angle));
    const side=V(cos(angle),0,sin(angle));
    const normal=V(impact.nx||0,0,-(impact.ns||0)).normalize();
    const strength=clamp(speed/29,.24,1.28)*(.5+hard*.64);
    const glancing=normal.dot(side);
    const sign=Math.sign(glancing||r.steer||r.spinV||sin(r.s+.56)||1);
    const drift=forward.clone().multiplyScalar(speed*(.81+.11*hard));
    const hit=max(0,-drift.dot(normal));
    drift.addScaledVector(normal,hit*1.19);
    drift.addScaledVector(side,sign*(.76+strength*1.6));
    const grade=this.c.gradeAt?.(r.s)??0;
    drift.y=drift.z*grade+clamp(r.vy||0,-15,9)+strength*(1.68+hit*.089);
    // Carry the trick's instantaneous spin and pitch through the contact.
    const turn=Q().setFromAxisAngle(X,body.pitch);
    const spin=Y.clone().applyQuaternion(turn).multiplyScalar(-(r.spinV||0));
    turn.multiply(Q().setFromAxisAngle(Y,-angle-(r.spin||0)-(r.switched?Math.PI:0)));
    spin.addScaledVector(X.clone().applyQuaternion(turn),-(r.flipV||0));
    const direction=hit>speed*.4?1:-1;
    spin.addScaledVector(side,direction*(2.86+6.97*strength));
    spin.addScaledVector(forward,sign*(1.75+strength*(3.45+abs(glancing)*2.12)));
    spin.y+=sign*strength*2.5;
    spin.clampLength(0,18);
    // A rotated rider can touch snow before the board's virtual centre.
    // Lift the whole configuration once, never just the penetrating joints.
    let sink=0;
    for(const p of this.points)sink=max(sink,this.c.y(p.x,-p.z)+p.radius-p.y);
    for(const p of this.points)p.y+=sink;
    const d=V();
    for(const p of this.points) {
      d.subVectors(p,this.pelvis).cross(spin).negate().add(drift);
      p.prev.copy(p).addScaledVector(d,-this.dt);
    }
    const kick=(p,x,y,z)=>p.prev.addScaledVector(V(x,y,z),-strength*this.dt);
    for(const a of this.limbs){
      kick(a.hand,a.s*2.75,2.3*a.s,-sign*1.82);
      kick(a.foot,a.s*1.31,a.s*1.87,2.24);
      if(a.pole)kick(a.pole,a.s*6.45,3.56,4.75);
      if(a.detached) {
        for(const p of Object.values(a.deck))kick(p,a.s*3.4,3.97,-1.28);
        kick(a.deck.nose,a.s*4.5,2.67,0);
        kick(a.deck.tail,-a.s*3.75,-1,0);
      }
    }
  }
  // A distance limit alone lets a knee fold in either direction. Constrain
  // flexion to the anterior half-space in the moving pelvis frame.
  knees() {
    const [l,r]=this.limbs;
    const {axis,front,flex,delta}=this;
    front.addVectors(l.shoulder,r.shoulder).multiplyScalar(.5).sub(this.pelvis)
      .cross(axis.subVectors(r.hip,l.hip)).normalize();
    for(const {hip,knee,foot} of this.limbs) {
      axis.subVectors(foot,hip).normalize();
      flex.copy(front).addScaledVector(axis,-front.dot(axis));
      if(flex.lengthSq()<.05)continue;
      flex.normalize();
      const extension=-delta.subVectors(knee,hip).dot(flex)-.035;
      if(extension<=0)continue;
      const correction=.33*extension/(knee.w+.25*(hip.w+foot.w));
      knee.addScaledVector(flex,knee.w*correction);
      hip.addScaledVector(flex,-.5*hip.w*correction);
      foot.addScaledVector(flex,-.5*foot.w*correction);
    }
  }
  step(dt) {
    if(!(dt>0))return;
    const {points,links,delta,c,near}=this;
    this.age+=dt;
    const damp=Math.exp(-.175*dt)*dt/this.dt;
    this.dt=dt;
    const outside=(c.center&&c.width)?abs(this.x-c.center(this.s))-c.width:0;
    const drag=Math.exp(-dt*(1.72+clamp(outside,0,4)*.72));
    let lo=Infinity,hi=-Infinity,xlo=Infinity,xhi=-Infinity;
    for(const p of points){
      p.incoming.subVectors(p,p.prev).multiplyScalar(damp);
      p.incoming.y-=11.15*dt*dt;
      p.prev.copy(p);
      p.add(p.incoming);
      p.snow=false;p.hit=false;
      lo=min(lo,-p.z);hi=max(hi,-p.z);xlo=min(xlo,p.x);xhi=max(xhi,p.x);
      surface(c,p);
    }
    near.length=0;
    for(const h of this.solids){
      const pad=h.radius+.51;
      if(h.s>lo-pad&&h.s<hi+pad&&h.x>xlo-pad&&h.x<xhi+pad)near.push(h);
    }
    for(let iteration=0;iteration<7;iteration++){
      if(iteration%2)this.knees();
      if(iteration%2)for(let k=links.length-1;k>=0;k--)constrain(links[k]);
      else for(let k=0;k<links.length;k++)constrain(links[k]);
      for(let k=0;k<points.length;k++)contact(points[k],near);
    }
    this.bounce*=Math.exp(-11*dt);
    for(const p of points) {
      delta.subVectors(p,p.prev);
      if(p.snow) {
        const impact=-p.incoming.dot(p.n)/dt;
        this.bounce=max(this.bounce,impact);
        reflect(p,p.n,delta,.19+.13*this.severity,.48,drag);
      }
      if(p.hit){
        const hit=-p.incoming.dot(p.wall)/dt;
        if(hit>2.5&&this.age>.11&&this.age-this.lastHit>.18) {
          this.secondaryHits++;this.lastHit=this.age;
        }
        reflect(p,p.wall,delta,.305,.23,.971);
      }
      delta.clampLength(0,49*dt);
      p.prev.copy(p).sub(delta);
    }
    const moved=Math.hypot(this.pelvis.x-this.x,-this.pelvis.z-this.s);
    this.distance+=moved;
    this.speed+=(moved/dt-this.speed)*(1-Math.exp(-16*dt));
    this.x=this.pelvis.x;this.s=-this.pelvis.z;
  }
  apply(body,r,recovery) {
    this.view(this,body,r,recovery);
  }
}

// Reconstruct orthonormal frames from solved positions. The renderer sees
// ordinary bone transforms, even for separated gear in the Canvas rasterizer.
function makeView() {
  const centre=V(),relative=V(),dir=V(),right=V(),up=V(),back=V(),point=V();
  const matrix=new Matrix4(),rot=Q(),slope=Q(),jacket=Q(),cap=Q(),offset=Q();
  const identity=Q();
  function frame(q) {
    matrix.makeBasis(right,up,back);
    return q.setFromRotationMatrix(matrix).normalize();
  }
  function alongBody(q) {
    right.normalize();back.crossVectors(right,up).normalize();up.crossVectors(back,right);
    return frame(q);
  }
  function deck(q,nose,tail) {
    back.subVectors(tail,nose).normalize();
    right.crossVectors(up,back).normalize();up.crossVectors(back,right);
    return frame(q);
  }
  let recovery;
  function set(b,p,q,scale=1) {
    relative.subVectors(p,centre);
    if(recovery) {
      b.position.applyQuaternion(slope).lerp(relative,1-recovery);
      b.quaternion.premultiply(slope).slerp(q,1-recovery);
      b.scale.y+= (scale-b.scale.y)*(1-recovery);
    }else{
      b.position.copy(relative);b.quaternion.copy(q);b.scale.y=scale;
    }
  }
  function limb(b,a,c,length) {
    dir.subVectors(c,a);
    const stretch=clamp(dir.length()/length,.8,1.18);
    set(b,a,rot.setFromUnitVectors(DOWN,dir.normalize()),stretch);
  }
  return (d,body,r,blend)=>{
    recovery=blend;
    const [l,h]=d.limbs;
    centre.set(r.x,d.c.y(r.x,r.s)+.041,-r.s);
    if(blend)slope.setFromAxisAngle(X,-Math.atan(d.c.y(r.x,r.s-.5)-d.c.y(r.x,r.s+.5)));
    right.subVectors(h.shoulder,l.shoulder);
    up.addVectors(h.shoulder,l.shoulder).multiplyScalar(.5).sub(d.pelvis);
    alongBody(jacket);
    set(body.torso,d.pelvis,jacket);
    point.set(0,.536,-.017).applyQuaternion(jacket).add(d.pelvis);
    dir.subVectors(d.head,point).normalize();
    cap.setFromUnitVectors(up,dir).multiply(jacket);
    cap.multiply(offset.copy(d.look).slerp(identity,min(1,d.age*3.6)));
    set(body.helmet,point,cap);
    right.subVectors(h.hip,l.hip);
    set(body.waist,d.pelvis,alongBody(rot));

    if(d.plank) {
      const {nose,tail,edge,heel}=d.plank;
      right.subVectors(edge,heel);
      back.subVectors(tail,nose);
      up.crossVectors(back,right).normalize();
      deck(rot,nose,tail);
      point.addVectors(heel,edge).multiplyScalar(.5).addScaledVector(up,-.031);
      set(body.plank,point,rot);
      for(const b of body.limbs){
        dir.set(-.046,0,.294*b.side).applyQuaternion(rot).add(point);
        set(b.shoe,dir,offset.setFromAxisAngle(Y,-1.496-.272*b.side).premultiply(rot));
      }
    }
    for(let i=0;i<2;i++) {
      const a=d.limbs[i],b=body.limbs[i];
      limb(b.thigh,a.hip,a.knee,.44);
      limb(b.calf,a.knee,a.foot,.449);
      limb(b.upper,a.shoulder,a.elbow,.34);
      limb(b.fore,a.elbow,a.hand,.316);
      if(a.pole)limb(b.stick,a.hand,a.pole,1.159);
      set(b.hand,a.hand,rot);
      if(a.deck){
        const {nose,tail,top,sole}=a.deck;
        up.subVectors(top,sole);
        deck(rot,nose,tail);
        point.copy(sole).addScaledVector(up,-.03);
        if(a.detached){
          b.ski.scale.setScalar(1);
          b.ski.position.subVectors(point,centre);
          b.ski.quaternion.copy(rot);
        } else set(b.ski,point,rot);
        if(a.detached) {
          up.subVectors(a.knee,a.foot);
          deck(rot,a.toe,a.foot);
          point.set(0,-.155,-.009).applyQuaternion(rot).add(a.foot);
        }
        set(b.shoe,point,rot);
      }
    }
  };
}
