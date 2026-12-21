// Uphill cars measure positive speed along decreasing survey station.
// Their paths and collisions are shared by both rendering backends.
import {laneAt,road,crash} from './physics.js';
const {abs,min,max,sign,sqrt}=Math;
// Both road meshes extend beyond the banner. Start outside the farthest
// camera range so a new vehicle can never pop up on the finish line.
const approachLength=190;
const colors=['#ef4231','#2878ce','#ffb82e','#f5f0e3','#149575','#834ed2'];
const bodies=[
  {type:'hatch', width:1.76,length:4.20,height:1.48},
  {type:'sedan', width:1.84,length:4.68,height:1.43},
  {type:'pickup',width:1.95,length:5.02,height:1.78}
];

// Keep to the rider's left, leaving the right side for downhill traffic.
// Transition smoothly into the blue branch. The green cut stays clear.
function path(c,s,car,out){
  const main=-c.width*.25+car.bias;
  out.lane=0;out.x=main;
  if(!c.forks)return;
  for(const f of c.forks){
    const distance=max(0,s-f.to,f.from-s);
    if(distance>=52)continue;
    const side=-f.cut;
    if(distance===0){
      const {center,width}=laneAt(c,s,side);
      out.lane=side;out.x=center-width*.21+car.bias;
    }else{
      const t=1-distance/52;
      const entry=side*c.width*.25-c.width*.105+car.bias;
      out.x=main+(entry-main)*t*t*(3-2*t);
    }
    return;
  }
}

function spawn(flow,c,s){
  const {random,cars}=flow;
  const id=++flow.serial;
  const shape=bodies[Math.floor(random()*bodies.length)];
  const color=colors[Math.floor(random()*colors.length)];
  // Mix cruisers and quicker drivers even on short runs.
  const cruise=(id%2?9:16)+random()*(id%2?5:7);
  const car={...shape,id,s,v:cruise,cruise,color,yaw:0,
    bias:(random()-.5)*.26,brake:0};
  path(c,s,car,car);
  cars.push(car);
  flow.gap=115+random()*109;
}

export function traffic(c,all,seed){
  let value=seed>>>0;
  const random=()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296);
  const cars=all[0].cars=[];
  const flow={cars,random,serial:0,gap:0};
  // A late switch from pause can find riders spread over the whole hill.
  // Leave two seconds of warning in front of every rider, including the
  // leaders, without leaving a huge empty stretch behind the lead group.
  const field=all.filter(r=>!r.finished).sort((a,b)=>a.s-b.s);
  let s=max(0,field[0]?.s||0)+83+random()*12;
  const entry=c.length+approachLength;
  while(s<entry){
    for(const r of field){
      if(s<r.s-24)break;
      s=max(s,r.s+max(83,2*(r.v+23)));
    }
    if(s>=entry)break;
    spawn(flow,c,s);
    s+=flow.gap;
  }
  return flow;
}

// Estimate the intercept in road coordinates. Convert the car's position
// back to the steering frame of a rider following a diverging branch.
export function approach(c,r,bot,cars){
  if(!cars)return null;
  for(const car of cars){
    const gap=car.s-r.s;
    if(gap< -car.length*.5)continue;
    const time=max(0,gap/(r.v+car.v));
    if(time>2.9)continue;
    const meet=r.s+r.v*time;
    const p={};
    path(c,meet,car,p);
    if(p.lane){
      const side=r.lane||bot.routes[c.forks.findIndex(f=>meet>=f.from&&meet<=f.to)];
      if(side!==p.lane)continue;
    }
    // At a merge the rider keeps their position relative to the centre
    // of their deck until that deck ends.
    if(r.lane){
      const {center}=laneAt(c,r.s,r.lane);
      const offset=p.lane?laneAt(c,meet,r.lane).center:sign(center)*c.width*.25;
      p.x-=offset;
    }else if(p.lane){
      p.x+=p.lane*c.width*.25-laneAt(c,meet,p.lane).center;
    }
    p.clearance=car.width*.5+1.1;
    p.time=time;
    return p;
  }
  return null;
}

// The lab uses one driver and a repeatable line through the same hit box.
export function testCar(course){
  return {...bodies[1],id:0,v:17,cruise:17,x:-course.width*.22,s:0,
    yaw:0,lane:0,brake:0,color:'#ffb82e',bias:0};
}
export function collide(r,car){
  if(r.finished||r.crashed||r.time<(r.clearUntil||0))return;
  const gap=car.s-r.s;
  if(abs(gap)>4.6||r.lane&&car.lane&&r.lane!==car.lane)return;
  const dx=r.x-car.x;
  const sn=Math.sin(car.yaw),cs=Math.cos(car.yaw);
  const front=gap*cs+dx*sn,side=dx*cs-gap*sn;
  const edge=abs(side)-car.width*.5;
  if(front>car.length*.5+.41||front< -car.length*.5||edge>.32)return;
  const away=sign(side)||sign(r.vx)||1;
  const closing=r.v*Math.cos(r.heading+car.yaw)+car.v;
  // Catching a mirror knocks a board off line. Going under the hood or
  // carving hard into a door throws the rider. Don't count one scrape twice.
  const inward=away*(car.v*sn-r.vx);
  if(edge>.12&&inward<2.5){
    if(r.brushed===car)return;
    r.brushed=car;
    r.contact=1;
    r.v*=.89;
    r.vx=away*min(r.v*.8,max(.95,r.vx*away+.72));
    r.heading=r.v>0?Math.asin(r.vx/r.v):0;
    car.brake=max(car.brake,.38);
    return;
  }
  const headOn=front>car.length*.5-.38;
  const normal=headOn?closing:max(inward,closing*.42);
  crash(r,headOn?'Hit an oncoming car':'Clipped a car','car',-away,normal);
  car.brake=1;
}

export function drive(flow,c,all,h){
  const {cars}=flow;
  let last=c.length;
  for(const r of all)if(!r.finished)last=min(last,r.s);
  let lead=null;
  for(const car of cars){
    const {curve,grade}=road(c,car.s);
    const corner=max(abs(curve),abs(road(c,car.s-car.v*.95).curve));
    const cruise=min(car.cruise/(1+.63*grade),sqrt(5/max(.0001,corner)));
    const gap=lead?car.s-lead.s:Infinity;
    let target=car.brake>0?min(4,cruise):cruise;
    if(gap<15+car.v)target=min(target,lead.v+(gap-12-car.v)*.46);
    car.v=max(0,car.v+max(-8*h,min(2.3*h,target-car.v)));
    car.brake=max(0,car.brake-h*.68);
    const ds=min(car.v*h/Math.hypot(1-car.x*curve,grade),gap-8);
    const before=car.x;
    car.s-=ds;
    path(c,car.s,car,car);
    car.yaw=Math.atan2(car.x-before,ds*(1-car.x*curve));
    for(const r of all)collide(r,car);
    lead=car;
  }
  while(cars.length&&cars[0].s<last-100)cars.shift();
  const entry=c.length+approachLength;
  if(last<c.length&&(!lead||lead.s<entry-flow.gap))spawn(flow,c,entry);
}
