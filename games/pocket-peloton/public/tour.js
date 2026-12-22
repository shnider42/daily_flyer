import {stages} from './stages.js';
export function record(race){
  const results=race.results();
  const tally=(field,points)=>{
    const order=race.riders.filter(r=>r[field]!=null).sort((a,b)=>a[field]-b[field]);
    return id=>points[order.findIndex(r=>r.id===id)]||0;
  };
  const intermediate=tally('sprintTime',[10,6,4,2,1]),mountain=tally('komTime',[10,6,4,2,1]);
  return results.map(({id,name,time},i)=>({id,name,time,bonus:[3,2,1][i]||0,
    sprint:intermediate(id)+([15,10,7,5,3,2,1][i]||0),mountain:mountain(id)}));
}
export function totals(tour,key='time'){
  const map=new Map();
  for(const leg of tour)for(const r of leg){
    const row=map.get(r.id)||{id:r.id,name:r.name,time:0,sprint:0,mountain:0};
    row.time+=r.time-r.bonus;
    row.sprint+=r.sprint;row.mountain+=r.mountain;
    map.set(r.id,row);
  }
  return [...map.values()].sort((a,b)=>(key==='time'?0:b[key]-a[key])||a.time-b.time||a.id-b.id);
}
export function clock(t){
  return Math.floor(t/60)+':'+(Math.floor(t%60)).toString().padStart(2,'0')+'.'+Math.floor(t*10%10);
}
export const nextLeg=tour=>tour.length%stages.length;
