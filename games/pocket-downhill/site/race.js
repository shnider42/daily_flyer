// Every rider uses the same 120 Hz board simulation. A rival plans its line
// a few times per second, then holds real steering, kick, tuck and brake inputs.
import {start, step, recover, crash, laneAt, opening, road} from './physics.js';
import {traffic,drive,approach} from './traffic.js';
const H=1/120;
const {abs,sign,min,max,sqrt}=Math;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
const fields=new WeakMap();

const riders=[
  // Name, jersey, suit, deck, stance, wheel, cornering, push speed, slide preference.
  ['Rio',81,'#17bca9','#ffd571','regular','grip',1.01,10,.38],
  ['Jules',34,'#f5bf2c','#344d86','goofy','balanced',.97,12,.16],
  ['Uma',15,'#c27aff','#1d3c59','regular','slide',1.02,9,.86],
  ['Ash',63,'#3484f5','#fcd573','goofy','balanced',1.05,11,.62],
  ['Kit',98,'#ff528b','#fdc158','goofy','grip',.93,10,.23],
  ['Sol',42,'#9bda3e','#38425b','regular','balanced',.99,11,.74]
];
const levels={
  easy: {pace:3.85, reaction:.195, tuck:12, bold:.29},
  sport:{pace:5.35, reaction:.124, tuck:20, bold:.57},
  pro:  {pace:6.46, reaction:.082, tuck:45, bold:.84}
};

export function grid(course,player,settings={}){
  const count=clamp(Math.floor(settings.rivals??4),0,riders.length);
  const level=levels[settings.skill]||levels.sport;
  let seed=settings.seed??Math.floor(Math.random()*4294967296);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const roster=riders.slice(), bots=[], pack=[];
  const stagger=[5,7.2,-4.5,-6.7,10.8,13];
  const hairpins=course.sections.filter(t=>abs(t.curve)>.017);
  for(let n=0;n<count;n++){
    const index=Math.floor(random()*roster.length);
    const [name,number,suit,deck,stance,wheels,pace,kick,slide]=roster.splice(index,1)[0];
    const side=n%2?1:-1;
    const r=Object.assign(start(course),{
      id:n+1,name,number,suit,deck,stance,wheels,assist:.7,trucks:.5,
      x:side*min(1.95,course.width*.21),s:stagger[n],fallTime:0,contact:0,draft:0
    });
    pack.push(r);
    const bias=side*(.65+random()*.75);
    // Some riders try to gain time by carrying speed deeper into a hairpin.
    // Their inputs change, never their grip or the outcome of the attempt.
    const late=hairpins.length&&random()<level.reaction*2.7?
      hairpins[Math.floor(random()*hairpins.length)]:null;
    bots.push({
      bias,kick,slide,phase:random()*6.28,
      pace:level.pace*pace*(.955+.09*random()),tuck:level.tuck*pace*(.93+.14*random()),
      reaction:level.reaction*(.9+.2*random()),
      late,delay:random()*1.3+1,commit:1.26+random()*.94+level.reaction*3.2,launch:random()*.43,
      routes:(course.forks||[]).map((f,i)=>{
        // Split the front pair on the first fork so both routes see action.
        if(n<2&&i===0)return side;
        return random()<level.bold?f.cut:-f.cut;
      }),
      next:0,input:{},remount:2.2+random()*.95,slideUntil:0
    });
  }
  const all=[player,...pack];
  const flow=settings.traffic?traffic(course,all,seed):null;
  fields.set(pack,{all,bots,falls:player.crashes,flow,seed});
  return pack;
}

export function standings(player,pack){
  return [player,...pack].sort((a,b)=>a.finished!==b.finished?(a.finished?-1:1):
    a.finished?a.time-b.time:b.s-a.s);
}

function active(r){
  return !r.finished&&!r.crashed;
}
function sameRoad(a,b){
  return !(a.lane&&b.lane&&a.lane!==b.lane);
}

// Choose a clear line. With enough road left, tuck into a wake. As the
// closing distance shrinks, reserve space beside the rider for a pass.
function target(course,r,all,bot,near,car){
  const lane=r.lane?laneAt(course,r.s,r.lane):null;
  const center=lane?.center||0;
  const room=max(.15,(lane?.width||course.width)*.5-.96);
  const me=r.x-center;
  let goal=bot.bias+.42*Math.sin(.65*r.time+bot.phase)+clamp(near.curve*31,-.84,.84);
  const choice=course.forks?.findIndex(f=>r.s<f.from && f.from-r.s<max(24,r.v*3.1))??-1;
  if(choice>=0)goal=bot.routes[choice]*course.width*.25;
  else if(lane)goal*=.48;
  let closest=Infinity,leader=null;
  for(const b of all){
    if(b===r||!active(b)||!sameRoad(r,b))continue;
    const gap=b.s-r.s;
    if(gap>0&&gap<closest&&gap<13){leader=b;closest=gap}
  }
  if(leader&&choice<0&&closest>5+max(0,r.v-leader.v)*1.4&&r.v>8)
    goal+=(leader.x-center-goal)*.79;
  goal=clamp(goal,-room,room);
  let best=goal,low=Infinity;
  for(let j=-1;j<=6;j++){
    const line=j<0?goal:(j-3)*room/3;
    if(choice>=0 && line*goal<=0)continue;
    let cost=(line-goal)**2+.32*(line-me)**2;
    if(car){
      cost+=65*max(0,car.clearance-abs(line-car.x))**2;
      if(car.time<1.15&&(me-car.x)*(line-car.x)<0)cost+=26;
    }
    for(const b of all){
      if(r===b||!active(b)||!sameRoad(r,b))continue;
      const gap=b.s-r.s;
      if(gap< -2.2||gap>4+max(0,r.v-b.v)*1.4)continue;
      const x=b.x-center+clamp(b.vx*.3,-.55,.55);
      cost+=16*max(0,1.46-abs(line-x))**2;
      // Don't cross through someone alongside to reach an empty lane.
      if(abs(gap)<2.5 && (me-x)*(line-x)<0)cost+=12;
    }
    if(cost<low){low=cost;best=line}
  }
  return center+best;
}

function plan(course,r,all,bot,cars){
  const {s,v,time}=r;
  const near=road(course,s+max(1.55,v*(.17+.54*bot.reaction)));
  const car=approach(course,r,bot,cars);
  const line=target(course,r,all,bot,near,car);
  const bend=near.curve*v*v/(1-r.x*near.curve)-near.bank*9.81;
  // Invert the board's steering response while damping side-to-side error.
  const demand=.69*bend+clamp((line-r.x)*2.15,-4.3,4.3)-2.4*r.vx;
  const authority=6.8*(1-.16*r.tuck-.3*abs(r.slide));
  const steer=sign(demand)*min(1,(sqrt(.4225+1.4*abs(demand)/authority)-.65)/.7);

  // Inspect the actual upcoming radius, including the easing into a bend.
  // The steep drops also have surveyed braking gates before the bend is visible.
  const attack=bot.late&&s>bot.late.from-v*2&&s<bot.late.from+bot.late.ramp;
  let sharp=0;
  for(let ahead=0;ahead<v*(attack ? .35 : 1.82);ahead+=3){
    sharp=max(sharp,abs(road(course,s+ahead).curve));
  }
  const gate=course.id==='plunge'?opening:course.drops?.find(g=>s>=g.poles-225&&s<g.turn);
  const delay=gate&&gate.turn===bot.late?.from?bot.delay*v:0;
  const zone=gate&&s>=gate.poles+delay&&s<gate.turn;
  const curveLimit=sqrt(bot.pace/max(.0001,sharp));
  const limit=zone?min(curveLimit,gate.entrySpeed):curveLimit;
  const local=r.x-(r.lane?laneAt(course,r.s,r.lane).center:0);
  let blocked=!!car&&car.time<1.25&&abs(local-car.x)<car.clearance-.28;
  // A slower rider blocking a late move gets priority. Lift and brake
  // while moving over instead of ploughing straight through the group.
  for(const b of all){
    if(b===r||!active(b)||!sameRoad(b,r)||abs(b.x-r.x)>1.32)continue;
    const gap=b.s-s;
    if(gap>0&&gap<2.5+(v-b.v)*1.4&&v>b.v+2.2)blocked=true;
  }
  // A late entrant stays tucked through the first part of a turn. The
  // next correction has to fight their existing momentum and wheel grip.
  if(!blocked&&!car&&bot.late&&s<bot.late.from&&bot.late.from-s<.38*v){
    bot.next=time+bot.commit;
    bot.input={steer:clamp(steer,-.16,.16),tuck:true};
    return;
  }
  const stop=blocked||v>limit+(bot.input.brake?-.29:.06);
  if(stop&&zone&&time>bot.slideUntil&&v-limit>8&&bot.slide>.42){
    bot.slideUntil=time+min(3.4,(v-limit)/5+.32);
  }
  const slide=stop&&(time<bot.slideUntil||attack);
  // The occasional short check keeps the wheels rolling through a bend.
  const check=bot.slide>.57&&abs(near.curve)>.013&&v>10&&
    (time+bot.phase)%5.3<.4;
  const targetTuck=gate&&s<gate.poles?45:bot.tuck+(bot.input.tuck ? .85 : -.85);
  bot.input={
    steer,brake:stop&&!slide,slide:slide||(!stop&&check),
    tuck:time>bot.launch&&!stop&&v<targetTuck&&v<limit-.18,
    push:time>bot.launch&&!stop&&v<min(bot.kick,limit-1)
  };
  bot.next=time+bot.reaction;
}

// Resolve the normal velocity of an elliptical rider + board footprint.
// A shoulder brush nudges both boards, a fast crossing can take them down.
// Keep forwards momentum from becoming a violent lateral launch on a tap.
function bump(a,b,dx,ds){
  const x=dx/.71,z=ds/1.35;
  if(x*x+z*z>=1 || a.time<(a.clearUntil||0) || b.time<(b.clearUntil||0))return;
  const nx=abs(x)<.015?((a.id||0)<(b.id||0) ? .015 : -.015):x;
  const scale=1/sqrt(nx*nx+z*z),right=nx*scale,forward=z*scale;
  const closing=(a.vx-b.vx)*right+(a.v-b.v)*forward;
  if(closing<=0)return;
  const hit=min(1,.15+closing/8);
  a.contact=max(a.contact,hit);b.contact=max(b.contact,hit);
  const side=sign(right);
  if(closing>9.5&&max(a.v,b.v)>10){
    // A rear-end impact costs the trailing board. Only a major impact
    // or a fast crossing catches the other rider as well.
    const both=(closing>17&&min(a.v,b.v)>6)||abs(forward)<.42;
    if(forward>=0||both)crash(a,'Clipped a rider','rider',side,closing);
    if(forward<0||both)crash(b,'Clipped a rider','rider',-side,closing);
    return;
  }
  const impulse=closing*.58;
  function deflect(r,dir){
    r.v=max(0,r.v+clamp(dir*forward*impulse,-2,1.1)-min(.26,closing*.06));
    r.vx=clamp(r.vx+clamp(dir*right*impulse,-1.55,1.55),-r.v*.75,r.v*.75);
    r.heading=r.v>0?Math.asin(r.vx/r.v):0;
  }
  deflect(a,-1);deflect(b,1);
}

function interactions(all){
  for(const r of all){
    r.contact=max(0,(r.contact||0)-H*1.6);
    r.draft=0;
  }
  for(let i=0;i<all.length;i++){
    const a=all[i];
    for(let j=i+1;j<all.length;j++){
      const b=all[j],ds=b.s-a.s;
      if(abs(ds)>13||!active(a)||!active(b)||!sameRoad(a,b))continue;
      const dx=b.x-a.x;
      if(abs(dx)>.99)continue;
      if(abs(ds)<1.35)bump(a,b,dx,ds);
      else {
        const tail=ds>0?a:b;
        const wake=(1-abs(dx))*(1-abs(ds)/13);
        tail.draft=max(tail.draft,wake*min(1,tail.v/12));
      }
    }
  }
  for(const r of all){
    // Recover part of the drag a tucked rider would normally lose.
    if(r.draft&&active(r))r.v+=.00072*r.v*r.v*r.draft*H;
  }
}

// Preserve sub-tick input latching and exact crossing times in step().
// The player's remaining fraction is the common simulation clock.
export function raceStep(player,pack,course,ctrl,settings,dt){
  if(player.finished||!(dt>0)||!Number.isFinite(dt))return;
  const field=fields.get(pack);
  if(field&&!!settings.traffic!==!!field.flow){
    field.flow=settings.traffic?traffic(course,field.all,field.seed):null;
    if(!field.flow)delete player.cars;
  }
  if(!pack.length&&!field?.flow)return step(player,course,ctrl,settings,dt);
  const {all,bots,flow}=field;
  if(!player.crashed&&player.crashes>field.falls){
    field.falls=player.crashes;
    player.clearUntil=player.time+1.4;
  }
  const count=Math.floor((dt+player.remainder+1e-10)/H);
  if(!count)return step(player,course,ctrl,settings,dt);
  for(let n=0;n<count&&!player.finished;n++){
    interactions(all);
    if(flow)drive(flow,course,all,H);
    const span=n===count-1?dt:H-player.remainder;
    step(player,course,ctrl,settings,span);
    dt-=span;
    for(let i=0;i<pack.length;i++){
      const r=pack[i],bot=bots[i];
      if(r.finished)continue;
      if(r.crashed){
        step(r,course,{},r,H);
        r.fallTime+=H;
        if(r.fallTime>=(r.impact?.events?.eject?5:bot.remount)){
          recover(r,course);
          r.clearUntil=r.time+1.4;
          r.fallTime=0;bot.next=bot.slideUntil=0;
        }
      }else{
        if(r.time>=bot.next)plan(course,r,all,bot,flow?.cars);
        step(r,course,bot.input,r,H);
      }
    }
  }
}
