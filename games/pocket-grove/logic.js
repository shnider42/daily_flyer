import {founder,validHeritage} from './heritage.js';
import {influence,validOutfit,prizes,wildlife,unlock,shape} from './progression.js';
export const cap=(v,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
export const traits=[
 {name:'Pip',type:'Foxkit',trait:'Adventurous',likes:'Skateboard',skill:'run',icon:'fox'},
 {name:'Dew',type:'Brookbun',trait:'Curious',likes:'Pond',skill:'swim',icon:'bun'}
];
export function fresh(){
 return {version:1,friends:[],prizes:[],reserve:[],nextId:2,berries:8,elapsed:0,nextFruit:32,music:true,volume:.36,zoom:1,cycle:true,selected:0,
 pets:traits.map(({name},i)=>({...founder(i),parts:{},prize:null,training:null,nature:0,ringBest:null,name,born:false,run:i?16:28,swim:i?30:15,bond:5,food:68,x:i*2-1,z:3.2,wins:0,races:0,best:null,memory:'',rides:0,fear:0,plays:0}))};
}
export function loadGarden(raw){
 const freshState=fresh();
 if(!raw)return freshState;
 const data=JSON.parse(raw);
 if(data.version!==1||data.pets?.length!==2||!data.pets.every(p=>typeof p.name==='string'&&Number.isFinite(p.x)&&Number.isFinite(p.z)))throw new Error('Save unreadable');
 const s={...freshState,...data,pets:freshState.pets.map((p,i)=>({...p,...data.pets[i]}))};
 const catalog=(list,items)=>Array.isArray(list)&&new Set(list).size===list.length&&list.every(id=>Object.keys(items).includes(id));
 if(!catalog(s.friends,wildlife)||!catalog(s.prizes,prizes)||!Array.isArray(s.reserve)||!Number.isSafeInteger(s.nextId))throw new Error('Invalid collection');
 const all=[...s.pets,...s.reserve];
 if(s.nextId!==all.length||new Set(all.map(p=>p.uid)).size!==all.length||
  all.some(p=>!validHeritage(p)||p.uid<0||p.uid>=s.nextId||!validOutfit(p,s)||typeof p.name!=='string'))throw new Error('Invalid family');
 const valid=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
 if(![0,1].includes(s.selected)||!valid(s.berries,0,20)||!valid(s.volume,0,1)||!valid(s.zoom,.75,1.45)
   ||!valid(s.elapsed,0,1e12)||!valid(s.nextFruit,0,1e12)||all.some(p=>
    !['food','bond','run','swim','fear'].every(k=>valid(p[k],0,100))||
    !['wins','races','rides','plays'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)||
    !valid(p.x,-12,12)||!valid(p.z,-11,11)||typeof p.born!=='boolean'||
    (p.best!==null&&!valid(p.best,.1,1000))||p.name.length>12))throw new Error('Invalid garden values');
 return s;
}
export const growth=p=>cap((p.bond+p.run+p.swim-48)/144,0,1);
export const dayOf=s=>1+Math.floor(s.elapsed/480);
export function tend(s,dt){
 s.elapsed+=dt;
 if(s.elapsed>=s.nextFruit){s.nextFruit=s.elapsed+32;s.berries=cap(s.berries+1,0,20)}
 for(let p of s.pets)if(p.born){p.food=cap(p.food-dt*.118);p.fear=cap(p.fear-dt)}
}
export function care(s,i,key){
 let p=s.pets[i]; if(!p.born)return false;
 switch(key){
 case 'pet':p.bond=cap(p.bond+7);p.fear=0;p.memory='Relaxed in your arms.';break;
 case 'feed':
  if(s.berries<=0||p.food>=100)return false;
  s.berries--;p.food=cap(p.food+29);p.bond=cap(p.bond+3);p.memory='Ate a sweet berry.';break;
 case 'swim':p.swim=cap(p.swim+(p.skill==='swim'?12:9));p.bond=cap(p.bond+3);p.food=cap(p.food-4);p.memory='Swam under the waterfall.';break;
 case 'fetch':p.run=cap(p.run+8);p.food=cap(p.food-3);p.bond=cap(p.bond+4);p.plays++;p.memory='Brought the ball back.';break;
 case 'ride':p.run=cap(p.run+(p.skill==='run'?12:9));p.food=cap(p.food-5);p.rides++;p.memory='Landed a skateboard trick.';break;
 case 'spill':p.fear=35;p.memory='Tumbled off the skateboard. A cuddle will help.';break;
 default:return false;
 }
 const [amount,stat]={pet:[2,'bond'],feed:[1,'bond'],swim:[0,'swim'],fetch:[-1,'run'],ride:[-2,'run'],spill:[0,null]}[key];
 influence(p,amount,stat);
 return true;
}
// All racers use the same distance, water, and hurdle rules, including the player's entry.
export const jumps=[7,26,34],length=40;
export function raceFor(s,index,rng=Math.random){
 const p=s.pets[index],other=s.pets[1-index];
 const rival=(name,id,run,swim)=>({name,id,run,swim,food:78,bond:35});
 const roster=[rival('Fig',2,35,23),{...p,id:index},other.born?{...other,id:1-index}:rival('Clover',1-index,22,36),rival('Lime',3,30,31)];
 return {time:-3,charges:3,done:false,rows:roster.map((a,lane)=>({...a,lane,pace:.95+rng()*.1,dist:0,boost:0,finish:0}))}
}
export function cheer(r){
 const a=r.rows[1];if(r.time<0||r.charges===0||a.boost>0||a.finish)return false;
 r.charges--;a.boost=1.32+.006*a.bond+(shape(a).alignment==='Gentle'?.22:0);return true
}
export function raceStep(r,dt){
 let before=r.time;r.time+=dt;if(r.time<0)return;
 dt=r.time-Math.max(0,before);
 for(let a of r.rows){
  if(a.finish)continue;
  const wet=a.dist>13.5&&a.dist<22.5;
  const v=(wet?1.35+.024*a.swim:2.28+.019*a.run)*a.pace*(.86+.0017*a.food);
  let speed=v*(a.boost>0?1.47:1)*(1+.047*Math.sin(3*r.time+a.lane*6.89));
  a.boost=Math.max(0,a.boost-dt);
  a.dist+=speed*dt;
  if(a.dist>=length){a.finish=r.time-(a.dist-length)/speed;a.dist=length}
 }
 r.done=r.rows.every(a=>a.finish>0);
}
export function results(r){
 return [...r.rows].sort((a,b)=>b.dist-a.dist||a.finish-b.finish||a.lane-b.lane)
}
export function award(s,r){
 if(!r.done||r.reward!=null)return;
 let a=r.rows[1],p=s.pets[a.id],rank=results(r).indexOf(a)+1;
 p.races++;p.wins+=rank===1?1:0;p.best=Math.min(a.finish,p.best||Infinity);
 p.food=cap(p.food-8);p.run=cap(p.run+3);p.swim=cap(p.swim+3);p.bond=cap(p.bond+4);
 p.memory=rank===1?'Won the Brook Dash!':'Finished the Brook Dash in '+a.finish.toFixed(2)+'s.';
 influence(p,-1);
 r.won=[];
 if(unlock(s,'ribbon'))r.won.push('ribbon');
 if(rank===1&&unlock(s,'crown'))r.won.push('crown');
 r.reward=Math.min(5-rank,20-s.berries);s.berries+=r.reward
}
