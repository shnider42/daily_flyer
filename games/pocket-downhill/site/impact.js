// Impact coordinates are local to the pavement. -Z is downhill and +Y
// points out of the road. Integrate on fixed ticks even during camera shake.
import {Vector3} from './three.module.min.js';
import {laneAt,road} from './physics.js';
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const up=V(0,1,0), sides=[-1,1];
const {min,max,abs,sign}=Math;
const clamp=x=>min(1,max(0,x));
const h=1/120;

// A glancing blow carries the rider along the rail. A square hit redirects
// more momentum across the road. Rider-to-rider contact has more give.
export function launch(state,course) {
  const impact=state.impact||{};
  const {x=0,s=0,lane=0,heading=0,v=0,vx=0,tuck=0,slide=0}=state;
  const speed=max(0,impact.speed??v);
  const side=sign(impact.side)||sign(vx)||sign(x)||1;
  const kind=impact.kind||'rail',soft=kind==='rider';
  const normal=abs(impact.normal??vx);
  const heat=clamp((speed*.50+normal*.92-1)/19)*(soft?.83:1);
  const {center,width}=lane?laneAt(course,s,lane):{center:0,width:course.width};
  const edge=width/2+.74;
  const roadSpeed=speed*Math.cos(heading);
  return {
    speed,normal,kind,heat,side,heading,tuck,slide,
    vx:-side*min(6.5,.25+heat*1.65+normal*(soft?.23:.40))+(soft?vx*.21:0),
    vy:min(4.56,.18+heat*(2.83+1.27*tuck)+normal*.095),
    vz:-roadSpeed*(soft?.85:kind==='divider'?.63:.79),
    left:center-x-edge,right:center-x+edge,
    surface:course.sections?distance=>road(course,s+distance):null
  };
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

export function breakaway(rider,opts={}){
  const {vx=0,vy=1,vz=-9,side=-sign(vx)||1,speed=Math.hypot(vx,vz),
    heat=clamp(speed/30),normal=abs(vx),slide=0,tuck=0,kind='rail',
    left=-Infinity,right=Infinity,surface,heading=0}=opts;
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
  const impulse=V(vx,min(4.5,vy),vz);
  const spin=V(-1.16-heat*(6.27+1.2*tuck)+abs(slide)*1.4,
    side*(.65+heat*2.3)+slide*1.55,side*(.6+heat*2.7+min(1.9,normal*.12)));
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
  const angular=V(1.5+heat*6,-side*(2.8+heat*5),side*(3+heat*11));
  for(const [name,x,y,z,r] of deck) {
    const p=V(x,y,z).applyQuaternion(angle).applyAxisAngle(up,-heading);
    const v=V().crossVectors(angular,p).add(toss);
    add(name,p.add(base.position),r,v,1,true);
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
  const fall={points,particles,links,release,board,side,speed,heat,left,right,surface,age:0,counter:0,
    center:V(),axisX:V(),axisY:V(),axisZ:V(),delta:V(),strikePoint:V(),strikeKind:'',
    strike:0,boardStrike:0,bodyStrike:0,scrape:0,still:0,sleeping:false};
  rigidDeck(fall);
  return fall;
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

function tick(fall){
  const {particles,links,delta,left,right,surface}=fall;
  // A free deck can reach the runout while the rider is still on a steep
  // pitch. Sample its gravity independently, including the cross slope.
  const body=surface?.(-fall.points.hip.z)||{grade:0,bank:0};
  const loose=surface?.(-fall.center.z)||body;
  const weight=9.81/Math.hypot(1,body.grade,body.bank);
  const deckWeight=9.81/Math.hypot(1,loose.grade,loose.bank);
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
    const {p,prev}=q;
    const {grade,bank}=q.hard?loose:body;
    const gravity=q.hard?deckWeight:weight;
    delta.subVectors(p,prev).multiplyScalar(q.hard?.996:.9967);
    prev.copy(p);
    delta.y-=gravity*h*h;
    delta.z-=gravity*grade*h*h;
    delta.x+=gravity*bank*h*h;
    p.add(delta);
    q.dx=delta.x;q.dy=delta.y;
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
    if(fall.age>.09)nearbyDeck(fall);
    rigidDeck(fall);
    for(const {p,r} of particles){
      p.y=max(r,p.y);
      p.x=max(left+r,min(right-r,p.x));
    }
  }
  // Reconstruct the post-contact velocity once, after all position passes.
  // Reapplying friction inside each pass makes impacts stop dead on contact.
  let fastest=0;
  for(const q of particles){
    const {p,prev,r,hard}=q;
    if(p.y<=r+1e-5){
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
    if(rail){
      const incoming=max(0,q.dx*rail/h);
      prev.x=p.x+rail*(incoming>.34?incoming*h*(hard?.67:.35):0);
      prev.z+=(p.z-prev.z)*min(.32,incoming*.017);
      strike(fall,q,incoming,true);
    }
    fastest=max(fastest,prev.distanceToSquared(p));
  }
  fall.still=fastest<(.085*h)**2?fall.still+h:0;
  if(fall.still>.19)fall.sleeping=true;
}

export function advanceFall(fall,dt){
  fall.strike=fall.bodyStrike=fall.boardStrike=fall.scrape=0;
  fall.counter+=min(.1,max(0,dt));
  while(fall.counter>=h-1e-10&&!fall.sleeping){
    fall.counter-=h;
    tick(fall);
  }
  if(fall.sleeping)fall.counter=0;
}
