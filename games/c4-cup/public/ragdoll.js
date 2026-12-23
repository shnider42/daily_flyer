// The race sim owns the rider trajectory. Joint constraints use a frame
// translating with the rider, while separated equipment uses world space.
// Both renderers advance the same fixed steps, even for a late observer.
import {Vector3,Quaternion,Matrix4} from './vendor/three.module.js';
import {release,advance,scrub,bikeShadow} from './loose.js';
const dt=1/90, V=(x,y,z)=>new Vector3(x,y,z);
const tmp=V(),dir=V(),axis=V(),dy=V(),spin=new Quaternion(),origin=V(0,.49,0);
const headset=V(0,.817,-.35),up=V(0,1,0);
function bicycle(f,side,rand){
 const steer=side*.59;
 const fork=(x,y,z)=>V(x,y,z).sub(headset).applyAxisAngle(up,steer).add(headset);
 const contacts=[fork(-.208,.88,-.575),fork(.208,.88,-.575),V(0,.97,.27),
  V(.14,.276,.083),V(-.14,.276,.083),V(0,.34,.505),fork(0,.34,-.525)];
 return {p:origin.clone(),rotation:new Quaternion(),matrix:new Matrix4(),steer,contacts,
  frontAxle:V(1,0,0).applyAxisAngle(up,steer),
  velocity:V(-side*(1.57+rand()*.79),f.lift*(.42+rand()*.35),rand()*.65+1.18),
  angular:V(3+rand()*5,side*(rand()*6-3),side*(2+rand()*5))}
}
const falls=new Map();
const hips=V(),back=V(),line=V(),forward=V(),mid=V();
function create(r,bind){
 const f=r.fall,ride=r.mode==='bike',speed=Math.abs(f.speed);
 const impact=Math.max(speed,(f.mph||0)*.44704),power=Math.min(1,impact/26);
 let seed=(f.seed^0xd5a00a5b)>>>0;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const side=Math.sign(f.side)||(rand()>.5?1:-1);
 const released=bind({mode:r.mode,cycle:r.cycle||0,speed:Math.max(.5,speed),side:0});
 const at=(name,index=0,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(
  released.find(o=>o.name===name&&o.index===index).matrix);
 // A braced torso with a raised sternum keeps its handedness during flips.
 const nodes=[],links=[];
 function node(p,radius,mass){
  p.radius=radius;p.inv=1/mass;p.vel=V();p.old=V();nodes.push(p);return p
 }
 function pin(a,b,len=a.distanceTo(b),low=len,stiff=1){
  links.push({a,b,low,len,stiff:stiff/(a.inv+b.inv)})
 }
 const legs=[0,1].map(i=>({
  hip:node(at('thigh',i),.109,6),knee:node(at('shin',i),.076,5),
  ankle:node(at('foot',i),.091,1.8),shoulder:node(at('sleeve',i),.084,6),
  elbow:node(at('forearm',i),.058,2.8),hand:node(at('hand',i),.053,1.1)
 }));
 const head=node(at('helmet'),.15,5.6),chest=node(at('suit',0,0,.28,-.09),.075,7);
 const [a,b]=legs;
 const core=[a.hip,b.hip,a.shoulder,b.shoulder,chest];
 for(const [i,p] of core.entries())for(let j=0;j<i;j++)pin(p,core[j]);
 for(const {hip,knee,ankle,shoulder,elbow,hand} of legs){
  pin(hip,knee,.44);pin(knee,ankle,.441);pin(shoulder,elbow,.313);pin(elbow,hand,.342);
  pin(shoulder,head,.30,.256);pin(hip,head,.758,.657,.48);
  // Limit knee, elbow and hip travel. Loose bend stops allow the limbs to
  // extend on release and fold up under the mass of the falling torso.
  pin(hip,ankle,.872,.314,.72);pin(shoulder,hand,.649,.205,.66);
  pin(shoulder,knee,.959,.432,.82);pin(chest,knee,1,.205);
  pin(hip,hand,1.3,.177);pin(chest,elbow,1.3,.18);pin(head,hand,1.1,.201);
  pin(hip,elbow,1.25,.163);
 }
 pin(a.knee,b.knee,1,.156);pin(a.ankle,b.ankle,1.48,.175);
 pin(head,chest,.5,.377,.45);
 const center=V();
 for(const p of nodes)center.addScaledVector(p,1/p.inv);
 center.multiplyScalar(1/nodes.reduce((s,p)=>s+1/p.inv,0));
 const pitch=f.kind==='traffic'||f.speed<0?1:-1;
 const omega=V(pitch*(2.15+power*4.4+rand()*1.8),side*(rand()*3+.5),
   -side*(1.8+rand()*2.4+Math.min(2,Math.abs(f.side)*.3)));
 for(const p of nodes){
  p.vel.crossVectors(omega,tmp.subVectors(p,center));
  p.vel.y+=f.flight?4.905*f.flight:f.lift
 }
 for(const [i,l] of legs.entries()){
  const sign=i?1:-1;
  l.hand.vel.add(V(sign*(1.7+2.8*rand()),1.5+2.2*rand(),rand()*4-2));
  l.ankle.vel.add(V(sign*(.8+rand()*1.7),rand()*2-1,rand()*3-1))
 }
 // Bike and rider travel at different velocities after separation. A lost
 // bottle has its own ballistic path on hard releases.
 const bike=ride?bicycle(f,side,rand):null;
 const bottle=ride&&impact>16?{p:V(0,.487,-.073),v:V(side*(.55+rand()*1.15),f.lift+.5,rand()*2-1),
  tilt:rand()*8+8,matrix:new Matrix4().makeTranslation(0,.487,-.073)}:null;
 if(bike){
  release(bike,r);bikeMatrix(bike);
  if(bottle){release(bottle,r);bottleMatrix(bottle)}
 }
 return {nodes,links,legs,head,core,bike,bottle,tick:0,power,side}
}

// Constrain knee flexion against each thigh's local forward direction.
// The hip line travels with the torso, even during a full end-over-end roll.
function hinge(legs){
 const [left,right]=legs;
 hips.subVectors(right.hip,left.hip).normalize();
 back.crossVectors(hips,line.subVectors(left.shoulder,left.hip)).normalize();
 for(const {hip,knee,ankle} of legs){
  const reach=line.subVectors(knee,hip).dot(back);
  if(reach>.29){
   const delta=Math.min(.018,reach-.29);
   knee.addScaledVector(back,-.5*delta);hip.addScaledVector(back,.38*delta);
   ankle.addScaledVector(back,-.12*delta)
  }
  forward.crossVectors(hips,line.subVectors(ankle,hip)).normalize();
  const bend=mid.lerpVectors(hip,ankle,.5).sub(knee).dot(forward);
  if(bend>-.012){
   const travel=Math.min(.019,(bend+.012)*.58);
   knee.addScaledVector(forward,travel);
   ankle.addScaledVector(forward,-travel*.86);
   hip.addScaledVector(forward,-travel*.22)
  }
 }
}

function bodyStep(state){
 const {nodes,links,core,tick,power}=state;
 for(const p of nodes){
  p.old.copy(p);
  p.vel.y-=9.81*dt;
  p.addScaledVector(p.vel,dt)
 }
 for(let n=0;n<6;n++){
  if(n===0||n===2)hinge(state.legs);
  for(const {a,b,len,low,stiff} of links){
   dir.subVectors(b,a);
   const d=dir.length();
   if(d<1e-6||d<=len&&d>=low)continue;
   const correction=(d-(d>len?len:low))*stiff/d;
   a.addScaledVector(dir,correction*a.inv);b.addScaledVector(dir,-correction*b.inv)
  }
  for(const p of nodes)if(p.y<p.radius)p.y=p.radius
 }
 // Friction at ground contacts wrenches limbs backwards during the slide.
 // Remove the common horizontal drift already handled by the race sim.
 let x=0,z=0;
 for(const p of core){x+=p.x;z+=p.z}
 const slide=power*Math.max(0,1-tick*dt/2.6);
 for(const p of nodes){
  const impact=p.vel.y;
  p.vel.subVectors(p,p.old).multiplyScalar(.998/dt);
  if(p.y<=p.radius+.00001){
   if(impact< -1.12)p.vel.y=-impact*.24;
   p.vel.x*=.72;p.vel.z=p.vel.z*.72+.31*slide;
  }
  p.x-=x*.2;p.z-=z*.2
 }
}

// A free, rotating rigid body with impulses at the handlebar, pedals, seat
// and tire contact patches. Wheel normals follow the axle as the bike rolls.
function bikeMatrix(b){
 b.matrix.makeRotationFromQuaternion(b.rotation).setPosition(tmp.copy(origin).applyQuaternion(b.rotation).negate().add(b.p));
 bikeShadow(b)
}
function rigidStep(b,tick){
 if(b.asleep)return;
 const {p,velocity:v,angular:w,rotation:q,contacts,normal:n}=b;
 advance(b,v,dt);
 w.multiplyScalar(.998);
 spin.setFromAxisAngle(axis.copy(w).normalize(),dt*w.length());
 q.premultiply(spin).normalize();
 const drag=tick*dt>2.6?.78:.935;
 let total=0;
 for(let i=0;i<contacts.length;i++){
  const a=dir.subVectors(contacts[i],origin).applyQuaternion(q);
  if(i>=5){
   if(i===5)axis.set(1,0,0);else axis.copy(b.frontAxle);
   axis.applyQuaternion(q);
   dy.copy(n).negate().addScaledVector(axis,axis.dot(n)).normalize().multiplyScalar(.319);
   a.add(dy)
  }
  const depth=.021-(p.y-b.floor)*n.y-a.dot(n);
  if(depth<0)continue;
  p.y+=depth/n.y;
  const lever=tmp.crossVectors(a,n);
  const vn=v.dot(n)+w.dot(lever);
  if(vn>=0)continue;
  const impulse=-vn*(vn< -1.3?1.37:1)/(1+6*lever.lengthSq());
  v.addScaledVector(n,impulse);
  w.addScaledVector(lever,6*impulse);
  w.multiplyScalar(drag);total+=impulse;
  if(!b.track){v.x*=drag;v.z*=drag}
 }
 if(total>0)scrub(b,v,dt,total);
 bikeMatrix(b);
 // Avoid contact jitter once the bike has come to rest.
 if(total>0&&tick*dt>2.7&&v.lengthSq()<.03&&w.lengthSq()<.12){b.asleep=true;v.set(0,0,0);w.set(0,0,0)}
}
function bottleMatrix(b){
 b.matrix.makeRotationX(b.rotation||0);
 if(b.initial)b.matrix.premultiply(tmpRotation.makeRotationFromQuaternion(b.initial));
 b.matrix.setPosition(b.p)
}
const tmpRotation=new Matrix4();
function bikeStep({bike,bottle,tick}){
 rigidStep(bike,tick);
 if(!bottle||bottle.asleep)return;
 const {p,v,normal:n}=bottle;
 advance(bottle,v,dt);
 bottle.rotation=(bottle.rotation||0)+bottle.tilt*dt;
 // Length of the bottle axis projected onto the current floor normal.
 axis.set(0,Math.cos(bottle.rotation-.865),Math.sin(bottle.rotation-.865));
 if(bottle.initial)axis.applyQuaternion(bottle.initial);
 const radius=.036+.085*Math.abs(n.dot(axis));
 const depth=radius-(p.y-bottle.floor)*n.y;
 if(depth>0){
  p.y+=depth/n.y;
  const impulse=Math.max(0,-v.dot(n)*1.41);
  v.addScaledVector(n,impulse);bottle.tilt*=.8;
  if(bottle.track)scrub(bottle,v,dt,impulse);
  else{v.x*=.81;v.z*=.81}
  if(Math.abs(v.dot(n))<.16){
   // Roll onto the side nearest the ground.
   const local=axis.copy(n);
   if(bottle.initial)local.applyQuaternion(spin.copy(bottle.initial).invert());
   const flat=.865+Math.PI*.5+Math.atan2(local.z,local.y);
   bottle.rotation+=.2*(flat+Math.PI*Math.round((bottle.rotation-flat)/Math.PI)-bottle.rotation)
  }
  if(tick*dt>2.7&&v.lengthSq()<.01&&Math.abs(bottle.tilt)<.03){bottle.asleep=true;v.set(0,0,0);bottle.tilt=0}
 }
 bottleMatrix(bottle)
}

export function sampleFall(r,bind){
 const f=r.fall,key=[r.mode,f.seed,f.kind,f.lift,f.speed,f.side,f.mph,f.originS,f.originD,f.flight,f.heading,f.vx0,f.vz0,r.track?.id].join(':');
 const tick=Math.round(Math.min(5,Math.max(0,f.age))/dt);
 let sim=falls.get(key);
 if(!sim||sim.tick>tick||sim.track!==r.track){
  if(falls.size>=12)falls.delete(falls.keys().next().value);
  sim=create(r,bind);sim.track=r.track;falls.set(key,sim)
 }
 while(sim.tick<tick){
  bodyStep(sim);if(sim.bike)bikeStep(sim);
  sim.tick++
 }
 return sim
}
