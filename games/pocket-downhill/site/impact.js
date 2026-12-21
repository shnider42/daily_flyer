// Impact coordinates are local to the pavement. -Z is downhill and +Y
// points out of the road. Integrate on fixed ticks even during camera shake.
import {Vector3,Quaternion} from './three.module.min.js';
import {laneAt,road} from './physics.js';
import {terrainFor} from './wreck.js';
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const up=V(0,1,0), sides=[-1,1];
const {min,max,abs,sign}=Math;
const clamp=x=>min(1,max(0,x));
const h=1/120;

// A glancing blow carries the rider along the rail. A square hit redirects
// more momentum across the road. Rider-to-rider contact has more give.
export function launch(state,course) {
  const impact=state.impact||{},jump=impact.jump;
  const events=impact.events||{},terrain=terrainFor(course);
  const {x=0,s=0,lane=0,heading=0,v=0,vx=0,tuck=0,slide=0}=state;
  const speed=max(0,impact.speed??v);
  const kind=impact.kind||'rail',soft=kind==='rider',car=kind==='car';
  const side=(sign(impact.side)||sign(vx)||sign(x)||1)*(events.eject&&(car||soft)?-1:1);
  const normal=abs(impact.normal??vx);
  const heat=clamp((speed*.50+normal*.92-1)/19)*(soft?.83:1);
  const {center,width}=lane?laneAt(course,s,lane):{center:0,width:course.width};
  const edge=width/2+.74;
  const roadSpeed=speed*Math.cos(heading);
  const toEdge=max(0,edge+(center-x)*side);
  const over=max(5.6+heat, min(10.6,4+normal*.47),toEdge*1.7);
  const takeoff={
    speed,normal,kind,heat,side,heading,tuck,slide,events,terrain,
    vx:events.eject?side*over:-side*min(car?8.5:6.5,.25+heat*1.65+normal*(soft?.23:.40))+(soft?vx*.21:0),
    vy:(events.eject?3.4+heat*1.42:car?1.8+heat*3.5:min(4.56,.18+heat*(2.83+1.27*tuck)+normal*.095))+(events.blast?.95:0),
    vz:car?-.54*roadSpeed+.43*min(30,max(0,normal-roadSpeed)):-roadSpeed*(soft?.85:kind==='divider'?.63:.79),
    left:center-x-edge,right:center-x+edge,
    surface:course.sections?distance=>road(course,s+distance):null
  };
  if(jump){
    takeoff.jump=jump;
    takeoff.vx=events.eject?side*max(abs(jump.across),over):jump.across;
    takeoff.vy=jump.lift+(events.blast?.95:0);
    takeoff.vz=-roadSpeed*.94;
  }
  return takeoff;
}

// Wheel contacts, tips and rounded edges describe a single rigid deck.
// Keeping the four wheel patches distinct lets one truck catch and turn
// the whole board over. The deck is free to bank off the opposite rail.
const deck=[
  ['nose',0,.023,-.509,.028], ['tail',0,.023,.509,.028],
  ['left',-.12,0,0,.018], ['right',.12,0,0,.018],
  ['a',-.111,-.038,-.411,.04], ['b',.111,-.038,-.411,.04],
  ['c',-.111,-.038,.411,.04], ['d',.111,-.038,.411,.04]
];
const meanY=deck.reduce((a,r)=>a+r[2],0)/deck.length;
const wheelKeys={a:'wheelFL',b:'wheelFR',c:'wheelRL',d:'wheelRR'};

export function breakaway(rider,opts={}){
  const {vx=0,vy=1,vz=-9,side=-sign(vx)||1,speed=Math.hypot(vx,vz),
    heat=clamp(speed/30),normal=abs(vx),slide=0,tuck=0,kind='rail',
    left=-Infinity,right=Infinity,surface,heading=0,events={},terrain='slope',jump}=opts;
  const points=rider.points, particles=[], links=[],board=[],release=[];
  const add=(name,p,r,v,inverseMass=1,hard=false)=>{
    points[name]=p;
    p.weight=inverseMass;
    const item={name,p,r,prev:p.clone().addScaledVector(v,-h),hard,dx:0,dy:0};
    particles.push(item);
    if(hard)board.push(item);
  };
  const link=(a,b,strength=1,low=0,high=low)=>{
    const p=points[a],q=points[b];
    const distance=p.distanceTo(q);
    if(!low)low=high=distance;
    const constraint={p,q,low,high,strength:strength/(p.weight+q.weight)};
    links.push(constraint);
    // A rider in a deep tuck starts with a flexed ankle. Bring the soft
    // stops in gradually so the first physics tick cannot kick the foot.
    if(distance<low||distance>high){
      release.push({constraint,distance,low,high});
      constraint.low=min(distance,low);
      constraint.high=max(distance,high);
    }
  };

  // Rotate the last animated pose into the road frame before uncoupling the
  // feet from the deck. The side of contact determines the roll direction.
  for(const s of sides){
    points['toe'+s]=V(0,-.025,-.164).applyQuaternion(rider.bones['boot'+s].quaternion).add(points['foot'+s]);
  }
  for(const p of Object.values(points))p.applyAxisAngle(up,-heading);
  const pivot=points.hip.clone().lerp(points.shoulder,.28);
  const impulse=V(vx,min(6,vy),vz);
  const spin=V(-1.16-heat*(6.27+1.2*tuck)+abs(slide)*1.4,
    side*(.65+heat*2.3)+slide*1.55,side*(.6+heat*2.7+min(1.9,normal*.12)));
  if(jump)spin.set(jump.spin*jump.pitch,side*(.8+heat*2.4)+slide*2,
    -side*jump.spin*Math.sqrt(1-jump.pitch**2));
  for(const [name,p] of Object.entries(points)){
    const head=name==='head',core=name==='hip'||name==='shoulder';
    const arm=name.startsWith('hand'),toe=name.startsWith('toe');
    const v=V().crossVectors(spin,p.clone().sub(pivot)).add(impulse);
    if(toe||name.startsWith('foot'))v.y+=.35+1.53*heat;
    if(arm){
      v.x+=Number(name.slice(4))*(.85+3.2*heat);
      v.y+=heat*1.68;
      v.z-=1.4*heat;
    }
    if(head)v.x+=side*min(1.7,normal*.27);
    if(name==='arm'+side)v.x-=side*heat*2.7;
    const radius=head?.183:core?.145:toe?.056:arm?.064:name.startsWith('foot')?.082:.095;
    add(name,p,radius,v,core?.24:head?.5:toe||arm?1.4:1);
  }
  // Rigid shoulder girdle, pelvis and spine. Soft end stops on the neck,
  // elbows and knees keep a thrown limb from folding through the torso.
  const core=['hip','shoulder','hip-1','hip1','arm-1','arm1'];
  core.forEach((a,i)=>{for(let j=0;j<i;j++)link(a,core[j])});
  link('head','shoulder',1,.218,.259);
  link('head','arm-1',.76,.273,.336);
  link('head','arm1',.76,.273,.336);
  link('head','hip',.7,.625,.692);
  for(const s of sides){
    link('hip'+s,'knee'+s);
    link('knee'+s,'foot'+s);
    link('foot'+s,'toe'+s);
    link('knee'+s,'toe'+s,.82,.416,.554);
    link('arm'+s,'elbow'+s);
    link('elbow'+s,'hand'+s);
    link('arm'+s,'hand'+s,.74,.183,.588);
    link('hip'+s,'foot'+s,.77,.281,.874);
    link('knee'+s,'shoulder',.67,.343,.902);
    link('elbow'+s,'hip',.58,.23,.758);
    link('foot'+s,'head',.69,.63,1.56);
    link('hand'+s,'head',.61,.252,.94);
    link('elbow'+s,'head',.66,.28,.624);
    link('hand'+s,'hip',.54,.206,1.08);
    link('knee'+s,'head',.65,.303,1.14);
    link('hand'+s,'shoulder',.54,.22,.789);
    link('knee'+s,'hip'+(-s),.46,.397,.625);
  }
  link('foot1','foot-1',.51,.17,1.34);
  link('knee1','knee-1',.59,.194,.85);
  link('elbow1','elbow-1',.49,.179,.96);
  link('hand1','hand-1',.55,.134,1.66);

  const base=rider.bones.board,angle=base.quaternion;
  const toss=V(-side*(2.6+4.2*heat)-slide*1.5,.74+2.2*heat,vz*(kind==='divider'?.57:.92));
  // A kick sends the deck skipping away under the airborne rider.
  if(jump)toss.set(events.eject?vx*.52:-side*(2.2+heat*2.8),.4+.65*heat,vz*1.055);
  else if(events.eject)toss.set(vx*.91,vy*.88,vz*.94);
  const angular=V(1.5+heat*6,-side*(2.8+heat*5),side*(3+heat*11));
  for(const [name,x,y,z,r] of deck) {
    const p=V(x,y,z).applyQuaternion(angle).applyAxisAngle(up,-heading);
    const v=V().crossVectors(angular,p).add(toss);
    add(name,p.add(base.position),events[wheelKeys[name]]?.012:r,v,1,true);
  }
  // Shift an initially overlapping elbow or wheel clear of the wall before
  // the first tick so pose correction cannot inject a huge launch impulse.
  for(const hard of [true,false]){
    let low=Infinity,high=-Infinity,lift=0;
    for(const q of particles)if(q.hard===hard){
      low=min(low,q.p.x-q.r);high=max(high,q.p.x+q.r);
      lift=max(lift,q.r-q.p.y);
    }
    const dx=max(0,left-low)+min(0,right-high);
    for(const q of particles)if(q.hard===hard){
      q.p.x+=dx;q.prev.x+=dx;
      q.p.y+=lift;q.prev.y+=lift;
    }
  }
  const fall={points,particles,links,release,board,kind,side,speed,heat,left,right,surface,age:0,counter:0,
    terrain,events,gear:{},blastOrigin:base.position.clone(),splashAt:null,splashPoint:null,
    edge:side===1?right:left,normal:V(),scratch:V(),rotation:new Quaternion(),
    center:V(),axisX:V(),axisY:V(),axisZ:V(),delta:V(),strikePoint:V(),strikeKind:'',
    strike:0,boardStrike:0,bodyStrike:0,scrape:0,still:0,sleeping:false};
  rigidDeck(fall);
  fall.ground=(x,z)=>ground(fall,x,z);
  castGear(fall,rider,impulse,heading);
  fall.pieces=Object.values(fall.gear);
  return fall;
}

// The scene and collision solver sample the very same rock shelves.
// Coordinates already include the downhill pitch of the takeoff point.
function ground(f,x,z){
  const d=(x-f.edge)*f.side;
  if(!f.events.eject||d<=0)return 0;
  if(f.terrain==='space')return -Infinity;
  if(f.terrain==='water')return -7;
  return -.69*d+min(1,d*.45)*(.36*Math.sin(d*1.31+z*.48)
    +.23*Math.cos(d*2.54-z*.29)+.19*Math.sin(z*1.27));
}

function castGear(f,rider,impulse,heading){
  const {points,events,heat}=f,b=rider.bones;
  const pose=new Quaternion().setFromAxisAngle(up,-heading);
  function toss(key,source,bone,r,velocity,spin){
    if(!events[key])return;
    const p=points[source].clone(),q=pose.clone().multiply(b[bone].quaternion);
    p.y=max(r,p.y);
    const v=velocity.multiplyScalar(.59+.41*heat+(events.blast?.48:0)).add(impulse);
    f.gear[key]={key,p,q,r,v,spin,strike:0};
  }
  const k=f.side;
  toss('helmet','head','helmet',.172,V(-2.65*k,1.52,2.14),V(6,-5*k,5*k));
  for(const s of sides){
    toss(s<0?'shoeL':'shoeR','foot'+s,'boot'+s,.088,
      V(s*2.33,.76+s*.45,-.85-s*1.65),V(-6*s,3*k,9*s));
  }
  for(const [name,key] of Object.entries(wheelKeys)){
    const axle=key[5]==='F'?-1:1,side=key[6]==='L'?-1:1;
    toss(key,name,'truck'+axle,.04,V(side*(3+axle*.91),1.34+side*.63+axle*.35,axle*3.31),
      V(-min(94,f.speed/.04),11*side,15*axle));
  }
}

// Project all contact points onto the same rigid frame. Their average
// position is conserved, so an impulse under one wheel turns the deck.
function rigidDeck(fall){
  const {points:p,board,center,axisX:x,axisY:y,axisZ:z}=fall;
  center.set(0,0,0);
  for(const q of board)center.add(q.p);
  center.multiplyScalar(1/board.length);
  z.subVectors(p.tail,p.nose).add(p.d).add(p.c).sub(p.a).sub(p.b).normalize();
  x.subVectors(p.right,p.left).add(p.b).add(p.d).sub(p.a).sub(p.c);
  y.crossVectors(z,x).normalize();
  x.crossVectors(y,z);
  for(let i=0;i<board.length;i++){
    const local=deck[i];
    board[i].p.copy(center).addScaledVector(x,local[1]).addScaledVector(y,local[2]-meanY).addScaledVector(z,local[3]);
  }
}

// Only solve deck contacts within reach. A tumbling boot or shoulder can
// bat the loose board away, with most displacement going to the light deck.
function nearbyDeck(fall){
  const {particles,board,delta,center}=fall;
  if(center.distanceToSquared(fall.points.hip)>4)return;
  for(const q of particles){
    if(q.hard||center.distanceToSquared(q.p)>.56)continue;
    for(const wheel of board){
      const reach=q.r+wheel.r;
      delta.subVectors(q.p,wheel.p);
      const sq=delta.lengthSq();
      if(sq>=reach*reach||sq<1e-8)continue;
      delta.multiplyScalar(reach/Math.sqrt(sq)-1);
      wheel.p.addScaledVector(delta,-.87);
      q.p.addScaledVector(delta,.13);
    }
  }
}

function strike(fall,q,speed,rail){
  const amount=clamp((speed-.85)/(q.hard?5:6.8));
  if(q.hard)fall.boardStrike=max(fall.boardStrike,amount);
  else fall.bodyStrike=max(fall.bodyStrike,amount);
  const pulse=q.hard?amount*.41:amount;
  if(pulse>fall.strike){
    fall.strike=pulse;
    fall.strikePoint.copy(q.p);
    fall.strikeKind=q.hard?'board':rail?'rail':'road';
  }
}

// Resolve irregular ground along its surface normal. Projecting straight
// up here instead would make a rolling rider stick to the first shelf.
function floorContact(f,p,r){
  const height=f.ground(p.x,p.z),n=f.normal;
  if(p.y-height>2*r+.003)return false;
  if(f.terrain==='slope'&&(p.x-f.edge)*f.side>0){
    n.set(f.ground(p.x-.02,p.z)-f.ground(p.x+.02,p.z),.04,
      f.ground(p.x,p.z-.02)-f.ground(p.x,p.z+.02)).normalize();
  }else n.copy(up);
  const below=r-(p.y-height)*n.y;
  if(below<-.0001)return false;
  if(below>0)p.addScaledVector(n,below);
  return true;
}

function hillside(f,q,gravity){
  const {p,prev,hard,r}=q;
  if(!floorContact(f,p,r))return;
  const n=f.normal,vel=f.scratch.subVectors(p,prev);
  const incoming=max(0,-(q.dx*n.x+q.dy*n.y+q.dz*n.z)/h);
  vel.addScaledVector(n,-vel.dot(n));
  const tangent=vel.length()/h;
  const water=f.terrain==='water'&&p.y<-5;
  if(water){
    if(!hard&&f.splashAt===null){
      f.splashAt=f.age;
      f.splashPoint=p.clone();
      f.splashPoint.y=-7;
    }
    vel.multiplyScalar(hard?.89:.67);
  }else{
    const friction=(hard?.29:.48)+.35*(1-clamp(tangent/.95));
    vel.multiplyScalar(1-clamp(friction*max(incoming,gravity*h)/max(.001,tangent)));
    if(incoming>.93)vel.addScaledVector(n,incoming*h*(hard?.56:.33));
    f.scrape=max(f.scrape,clamp((tangent-.6)/14)*(hard?.46:1));
  }
  prev.copy(p).sub(vel);
  strike(f,q,incoming,false);
}

// Detached pieces have independent linear and angular velocities. Wheel
// friction tends towards the rolling speed, while shoes slide and skid.
function looseGear(f,g,grade,gravity){
  const {p,v,q,r,spin,key}=g;
  const wheel=key.startsWith('wheel'),shoe=key.startsWith('shoe');
  const contact=(n,water=false)=>{
    const speed=max(0,-n.dot(v));
    g.strike=max(g.strike,clamp((speed-.81)/6.4));
    v.addScaledVector(n,speed);
    if(water){
      spin.multiplyScalar(.74);
      v.multiplyScalar(.83);
      return;
    }
    const friction=wheel?.082:shoe?.61:.38;
    v.multiplyScalar(1-clamp(friction*max(speed,h*gravity)/max(.001,v.length())));
    const roll=f.scratch.crossVectors(n,v).multiplyScalar(1/r).clampLength(0,98);
    spin.lerp(roll,wheel?.17:.06);
    if(speed>.74)v.addScaledVector(n,speed*(wheel?.69:shoe?.28:.52));
  };
  const space=f.events.eject&&f.terrain==='space';
  v.multiplyScalar(space?.99922:wheel?.998:.996);
  v.y-=h*gravity;
  v.z-=h*gravity*grade;
  p.addScaledVector(v,h);
  if(!f.events.eject){
    if(p.x<f.left+r){p.x=f.left+r;contact(f.normal.set(1,0,0))}
    if(p.x>f.right-r){p.x=f.right-r;contact(f.normal.set(-1,0,0))}
  }
  const w=spin.length();
  if(w>.01){
    const axis=f.scratch.copy(spin).multiplyScalar(1/w);
    q.premultiply(f.rotation.setFromAxisAngle(axis,h*w)).normalize();
    spin.multiplyScalar(.997);
  }
  // A shoe tumbles about its ankle. Its tip contacts the ground before
  // the heel when its local toe direction (-Z) points down.
  const tilt=shoe?2*(q.y*q.z-q.x*q.w):0;
  const reach=shoe?.073+.128*max(0,tilt)+.026*abs(tilt):r;
  if(floorContact(f,p,reach))contact(f.normal,f.terrain==='water'&&p.y<-5);
  return h*h*v.lengthSq();
}

function tick(fall){
  const {particles,links,delta,left,right,surface}=fall;
  const {eject,blast}=fall.events,space=eject&&fall.terrain==='space';
  // A free deck can reach the runout while the rider is still on a steep
  // pitch. Sample its gravity independently, including the cross slope.
  const body=surface?.(-fall.points.hip.z)||{grade:0,bank:0};
  const loose=surface?.(-fall.center.z)||body;
  const weight=space?.7:9.81/Math.hypot(1,body.grade,body.bank);
  const deckWeight=space?.7:9.81/Math.hypot(1,loose.grade,loose.bank);
  fall.age+=h;
  if(fall.release.length){
    const t=clamp(fall.age/.12);
    for(const {constraint,distance,low,high} of fall.release){
      constraint.low=low+min(0,distance-low)*(1-t);
      constraint.high=high+max(0,distance-high)*(1-t);
    }
    if(t===1)fall.release.length=0;
  }
  for(const q of particles){
    if(blast&&q.hard)continue;
    const {p,prev}=q;
    const {grade,bank}=q.hard?loose:body;
    const gravity=q.hard?deckWeight:weight;
    delta.subVectors(p,prev).multiplyScalar(space?.99922:q.hard?.996:.9967);
    prev.copy(p);
    delta.y-=gravity*h*h;
    delta.z-=gravity*grade*h*h;
    delta.x+=gravity*bank*h*h;
    p.add(delta);
    q.dx=delta.x;q.dy=delta.y;q.dz=delta.z;
  }
  for(let i=0;i<6;i++){
    for(const {p,q,low,high,strength} of links){
      delta.subVectors(p,q);
      const d=delta.length();
      if(d<.00001||(d>=low&&d<=high))continue;
      delta.multiplyScalar((min(high,max(low,d))/d-1)*strength);
      p.addScaledVector(delta,p.weight);
      q.addScaledVector(delta,-q.weight);
    }
    if(!blast){
      if(fall.age>.09)nearbyDeck(fall);
      rigidDeck(fall);
    }
    for(const {p,r} of particles){
      if(eject)floorContact(fall,p,r);
      else {
        p.y=max(r,p.y);
        p.x=max(left+r,min(right-r,p.x));
      }
    }
  }
  // Reconstruct the post-contact velocity once, after all position passes.
  // Reapplying friction inside each pass makes impacts stop dead on contact.
  let fastest=0;
  for(const q of particles){
    const {p,prev,r,hard}=q;
    if(hard&&blast)continue;
    if(eject)hillside(fall,q,hard?deckWeight:weight);
    else if(p.y<=r+1e-5){
      const incoming=max(0,-q.dy/h);
      const tangential=Math.hypot(p.x-prev.x,p.z-prev.z)/h;
      const wheels=hard&&q.name.length===1;
      const mu=(wheels?.32:hard?.57:.82)+.52*(1-clamp(tangential/.9));
      const gravity=hard?deckWeight:weight;
      const friction=clamp(mu*max(incoming,gravity*h)/max(.001,tangential));
      prev.x+=(p.x-prev.x)*friction;
      prev.z+=(p.z-prev.z)*friction;
      prev.y=p.y-(incoming>.9?incoming*h*(hard?.49:.23):0);
      strike(fall,q,incoming,false);
      fall.scrape=max(fall.scrape,clamp((tangential-.6)/14)*(hard?.46:1));
    }
    const rail=p.x<=left+r+1e-5?-1:p.x>=right-r-1e-5?1:0;
    if(rail&&!eject){
      const incoming=max(0,q.dx*rail/h);
      prev.x=p.x+rail*(incoming>.34?incoming*h*(hard?.67:.35):0);
      prev.z+=(p.z-prev.z)*min(.32,incoming*.017);
      strike(fall,q,incoming,true);
    }
    fastest=max(fastest,prev.distanceToSquared(p));
  }
  for(const item of fall.pieces)fastest=max(fastest,looseGear(fall,item,body.grade,weight));
  fall.still=fastest<(.085*h)**2?fall.still+h:0;
  if(fall.still>.19||fall.age>=6.25&&eject)fall.sleeping=true;
}

export function advanceFall(fall,dt){
  fall.strike=fall.bodyStrike=fall.boardStrike=fall.scrape=0;
  for(const item of fall.pieces)item.strike=0;
  fall.counter+=min(.1,max(0,dt));
  while(fall.counter>=h-1e-10&&!fall.sleeping){
    fall.counter-=h;
    tick(fall);
  }
  if(fall.sleeping)fall.counter=0;
}
