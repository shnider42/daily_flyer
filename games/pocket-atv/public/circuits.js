// New lines share gate generation with the first two circuits. Keep coordinates
// in metres so the server and renderer sample exactly the same landings.
export const circuits = [
  {name:'Midnight Nationals',region:'Nevada',line:'Press Box',
   path:[[0,0],[0,-72],[0,-152],[38,-188],[100,-175],[119,-132],[96,-43],
         [110,5],[160,12],[187,53],[144,111],[79,111],[54,157],[5,199],
         [-58,186],[-79,147],[-69,51],[-121,24],[-165,65],[-206,34],
         [-206,-65],[-166,-128],[-110,-150],[-74,-110],[-82,-46],[-49,-15],
         [-35,50],[-16,93],[12,84],[0,45]]},
  {name:'Breaker Dunes',region:'Pacific coast',line:'Runway 09',
   path:[[0,0],[0,-90],[0,-178],[58,-244],[148,-278],[210,-244],[212,-179],
         [123,-112],[97,-51],[158,-23],[220,-59],[280,-32],[285,65],[256,144],
         [293,217],[268,279],[198,306],[76,284],[-23,221],[-143,245],[-233,205],
         [-277,132],[-222,75],[-137,72],[-98,5],[-127,-75],[-207,-119],[-251,-174],
         [-234,-246],[-153,-266],[-83,-211],[-63,-93],[-47,32],[-18,107],[14,89],[0,46]]},
  {name:'Frostbite Pass',region:'Alaska',line:'Ski Flying',
   path:[[0,0],[0,-84],[0,-166],[-42,-225],[-141,-274],[-229,-242],[-250,-182],
         [-211,-133],[-135,-115],[-121,-63],[-180,-28],[-245,-11],[-283,48],
         [-254,125],[-151,169],[-99,237],[-44,279],[42,258],[103,176],[193,180],
         [239,222],[281,180],[267,90],[214,18],[232,-79],[288,-165],[252,-246],
         [164,-254],[104,-179],[139,-87],[125,4],[60,90],[8,96],[0,50]]}
];
const {sin,cos,abs,max,min,hypot,PI}=Math;
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t);
const blend=(a,b,t)=>a+(b-a)*smooth(t);
const bowl=(u,v)=>17*smooth((hypot(u,v)-232)/45)*(1-smooth((hypot(u,v)-285)/38));

// The routes behind the stadium, at the runway and on the mountainside
// reward preloading with a roof, a deck and a long downslope respectively.
function feature(i,u,v){
  if(i===3){
    const pipe=13*smooth((v-9)/14);
    if(u<64)return pipe;
    if(u<96)return pipe+8*((u-64)/32)**2;
    const floor=blend(8,-4,(u-96)/12);
    const box=14+9*smooth((u-184)/24)-23*smooth((u-224)/56);
    return pipe+blend(floor,box,(u-148)/6)*smooth((15-v)/6);
  }
  if(i===4){
    if(u<64)return 0;
    if(u<96)return 8*((u-64)/32)**2;
    const sea=blend(8,-4,(u-96)/12);
    const deck=10-10*smooth((u-214)/58);
    return blend(sea,deck,(u-154)/6)*smooth((20-v)/8);
  }
  if(u<64)return blend(44,12,(u-4)/60);
  if(u<96)return 12+5*((u-64)/32)**2;
  const bowl=blend(17,-23,(u-96)/28);
  return blend(bowl,16-32*smooth((u-182)/76)+16*smooth((u-276)/40),(u-146)/20);
}

export function buildCircuit(w,rand,buckets){
  const {index:i,at,length,roadDistance}=w;
  const stadium=i===3,coast=i===4,snow=i===5;
  const x=-390,z=-364;
  const spot={name:circuits[i-3].line,x,z,d:1,yaw:PI/2,
    point:(u,v=0)=>({x:x+u,z:z+v}),
    contains:(a,b,r=0)=>a>=x-36-r&&a<=x+350+r&&abs(b-z)<37+r};
  const ramps=[],obstacles=[],mud=[];
  const ramp=(x,z,yaw,h,run=21,width=11,ring=false)=>{
    ramps.push({x,z,yaw,h,run,width,ring,sin:sin(yaw),cos:cos(yaw)});
  };
  ramp(0,-76,0,stadium?4.1:3.7);
  // Omit artificial kickers at hairpins. On the arena straights add banks
  // of small rollers that can be doubled by preloading the first one.
  for(let s=188;s<length-94;s+=stadium?75:134){
    const p=at(s),bend=abs(sin(at(s+32).yaw-at(s-18).yaw));
    if(bend>.54)continue;
    ramp(p.x,p.z,p.yaw,stadium?3.1:3.8,20,10);
    if(stadium)for(const d of [24,44]){
      const q=at(s+d);
      ramp(q.x,q.z,q.yaw,1.2,14,10);
    }
  }
  // Put aerial goals on four long, clear runs around the outer edge.
  const offset=coast?32:stadium?0:-24;
  for(const [a,b,yaw] of [
    [-356,280,0],[-358,-56,PI],[350,200,PI],[350,-158,0],
    [-150,372,PI/2],[172,374,-PI/2],[124,-372,PI/2],[302,-372,PI/2]
  ])ramp(a,b+(abs(b)<350?offset:0),yaw,8.4,32,11,true);
  const ringRamps=ramps.filter(o=>o.ring);
  const near=buckets(ramps,70);
  const broad=(a,b)=>{
    if(stadium)return bowl(a,b);
    const fade=smooth((hypot(a,b)-38)/100);
    if(coast){
      const water=smooth((a-312+14*sin(.032*b))/88);
      return blend(fade*(8*sin(.027*a+.011*b)*cos(.018*b)+3*sin(.053*a-.04*b)+7*sin(.008*a-.013*b)),-4,water);
    }
    return fade*(25*sin(.009*a+.004*b)*cos(.011*b)+13*cos(.013*a-.008*b)+4*sin(.035*a+.023*b));
  };
  for(const r of ringRamps)r.base=broad(r.x,r.z);
  function height(a,b){
    let y=broad(a,b);
    if(spot.contains(a,b)){
      const u=a-x,v=abs(b-z);
      y=blend(y,feature(i,u,v),min((u+36)/34,(350-u)/32,(37-v)/15));
    }
    for(const p of near(a,b)){
      const dx=a-p.x,dz=b-p.z,d=dx*p.sin-dz*p.cos,side=abs(dx*p.cos+dz*p.sin);
      if(p.ring&&d>=-68&&d<40&&side<=26)y=blend(y,p.base,min((d+68)/20,(40-d)/26,(26-side)/12));
      if(d< -p.run||d>18||side>p.width+9)continue;
      y+=p.h*(d<0?(1+d/p.run)**2:1-smooth(d/18))*(1-smooth((side-p.width)/9));
    }
    return y;
  }
  function surface(a,b){
    if(spot.contains(a,b))return 'dirt';
    if(coast&&a>383+9*sin(.032*b))return 'mud';
    return roadDistance(a,b)<10||stadium?'dirt':snow?'grass':'sand';
  }
  function add(a,b,r,h,type){
    if(roadDistance(a,b)<r+15||spot.contains(a,b,r)||ramps.some(p=>hypot(a-p.x,b-p.z)<r+(p.ring?63:36)))return;
    if(obstacles.some(p=>hypot(a-p.x,b-p.z)<p.r+r+1))return;
    obstacles.push({x:a,z:b,r,h,type});
  }
  // Flight hardware and lift pylons use shared structure coordinates. Only
  // the support posts obstruct a rider passing under the cable.
  const lifts=[],towers=[],planes=[];
  if(stadium){
    for(let j=0;j<24;j++){
      const t=2*PI*j/24;
      add(229*sin(t),-229*cos(t),1.1,45,'light');
    }
    for(const s of [-1,1])add(37*s,-87,1,33,'light');
  }else if(coast){
    for(const [x,z] of [[-255,-402],[48,-47]]){
      const o={x,z,r:4,h:34,type:'tower'};
      towers.push(o);obstacles.push(o);
    }
    for(const d of [-1,1])for(let j=0;j<3;j++){
      const x=-358+39*j,z=-364+d*25;
      planes.push({x,z});
      for(const t of [-8,0,8]){
        obstacles.push({x:x+t,z,r:4,h:3.8,type:'plane'});
        if(t)obstacles.push({x,z:z+t,r:3.5,h:2.4,type:'plane'});
      }
    }
    add(297,-195,8,61,'beacon');
    add(325,77,7,53,'beacon');
    for(let j=0;j<215;j++){
      const a=rand()*725-420,b=rand()*850-425;
      if(j%4)add(a,b,.5,8+rand()*10,'palm');
      else add(a,b,1+rand()*7,3+rand()*8,'rock');
    }
  }else{
    for(const [z,x0,x1,count] of [[-144,-150,162,3],[-388,-380,-88,4]]){
      const a=height(x0,z)+42,h=height(x1,z)+43;
      const at=u=>a+(h-a)*u-13*sin(u*PI);
      lifts.push({x0,x1,z,count,at});
      for(let j=0;j<=count;j++){
        const x=x0+(x1-x0)*j/count;
        obstacles.push({x,z,r:1.2,h:at(j/count)-height(x,z),type:'pylon'});
      }
    }
    for(let j=0;j<650;j++){
      const a=rand()*860-430,b=rand()*860-430;
      if(j%9)add(a,b,.5,8+rand()*14,'fir');
      else add(a,b,5+rand()*12,12+rand()*27,'bluff');
    }
  }
  return {...w,spots:[spot],height,surface,ramps,obstacles,mud,ringRamps,lifts,towers,planes};
}
